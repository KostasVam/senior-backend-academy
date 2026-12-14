"""Lab 8 (capstone) checks. The ferry application and PostgreSQL from lab 3 run on the lab cluster with this lab's
production additions; then a real backup is taken, the database volume is destroyed, the backup is restored into a
new volume, and the result is checked for correctness and reconciled with the payment provider's records.

Everything is synthetic: fictional passengers, the simulated payment gateway, and a provider export written by these
checks from the charges they made.
"""
from __future__ import annotations

import datetime as dt
import json
import secrets
import urllib.error
import urllib.request
from pathlib import Path

import pytest

from labkit import cluster, k8s, sh
from labkit.docker import docker

LAB = Path(__file__).resolve().parent
KUBERNETES_LAB = LAB.parent / '03-kubernetes'
IMAGE = 'sba-lab/kubernetes-ferry:1'
POSTGRES = 'postgres:17.6@sha256:00bc86618629af00d2937fdc5a5d63db3ff8450acf52f0636ec813c7f4902929'
STATE: dict = {}


@pytest.fixture(scope='module')
def ns():
    cluster.up()
    r = docker('build', '--build-arg', 'APP_VERSION=1', '-t', IMAGE, str(sh.ROOT / 'app'), check=False, timeout=1800)
    assert r.ok, r.text[-3000:]
    cluster.load_image(IMAGE)
    with k8s.namespace('ferry-production') as name:
        cluster.kubectl('create', 'secret', 'generic', 'ferry-db', '-n', name,
                        f'--from-literal=password={secrets.token_urlsafe(18)}')
        k8s.apply(KUBERNETES_LAB / 'manifests', name)
        k8s.apply(LAB / 'manifests', name)
        sts = k8s.rollout('statefulset/postgres', name, 240)
        dep = k8s.rollout('deployment/ferry', name, 300)
        assert sts.ok and dep.ok, f'{sts.text}\n{dep.text}'
        yield name


def api(ns: str, method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
    with k8s.port_forward('service/ferry', ns, 80) as port:
        req = urllib.request.Request(f'http://127.0.0.1:{port}{path}', method=method,
                                     data=json.dumps(body).encode() if body is not None else None,
                                     headers={'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                raw = r.read()
                return r.status, json.loads(raw) if raw[:1] in (b'{', b'[') else {'text': raw.decode()}
        except urllib.error.HTTPError as e:
            raw = e.read()
            return e.code, json.loads(raw) if raw[:1] == b'{' else {}


def psql(ns: str, script: str) -> sh.Result:
    return cluster.kubectl('exec', '-i', '-n', ns, 'postgres-0', '--', 'psql', '-U', 'ferry', '-d', 'ferry', '-v',
                           'ON_ERROR_STOP=1', '-At', '-f', '-', stdin=script, check=False, timeout=120)


def run_job(ns: str, path: Path, name: str, timeout_s: int = 240) -> tuple[bool, str]:
    cluster.kubectl('delete', 'job', name, '-n', ns, '--ignore-not-found', '--wait=true', timeout=120)
    k8s.apply(path, ns)
    done = k8s.wait_for(lambda: _job_state(ns, name), timeout_s, 3, f'job {name}')
    logs = cluster.kubectl('logs', f'job/{name}', '-n', ns, check=False).text
    return done == 'Complete', logs


def _job_state(ns: str, name: str) -> str | None:
    job = k8s.get('job', ns, name)
    for c in job.get('status', {}).get('conditions', []) or []:
        if c['type'] in ('Complete', 'Failed') and c['status'] == 'True':
            return c['type']
    return None


def book(ns: str, sailing: str, passengers: int) -> dict:
    status, held = api(ns, 'POST', '/reservations', {
        'sailingId': sailing, 'category': 'SEAT', 'passengers': [f'Passenger {secrets.token_hex(3)}'
                                                                 for _ in range(passengers)]})
    assert status == 201, (status, held)
    status, confirmed = api(ns, 'POST', f'/reservations/{held["id"]}/confirm', {'paymentMethod': 'pm-card-lab'})
    assert status == 200 and confirmed['status'] == 'CONFIRMED', (status, confirmed)
    # What the payment provider's export would show for this charge: its idempotency key and amount.
    return {'id': confirmed['id'], 'key': f'reservation-{confirmed["id"]}', 'amount': confirmed['amountCents']}


def test_two_replicas_and_a_disruption_budget(ns):
    dep = k8s.get('deployment', ns, 'ferry')
    assert dep['status'].get('readyReplicas') == 2
    pdb = json.loads(cluster.kubectl('get', 'poddisruptionbudgets', '-n', ns, '-o', 'json').out)['items']
    covering = [p for p in pdb if p['spec'].get('selector', {}).get('matchLabels', {}).get('app.kubernetes.io/name')
                == 'ferry']
    assert covering, 'no PodDisruptionBudget selects the ferry Pods'


def test_evictions_stop_at_the_budget(ns):
    k8s.wait_for(lambda: (json.loads(cluster.kubectl('get', 'pdb', '-n', ns, '-o', 'json').out)['items'] or [{}])[0]
                 .get('status', {}).get('disruptionsAllowed') == 1, 60, 2, 'the budget to allow one disruption')
    pods = [p['metadata']['name'] for p in k8s.get('pods', ns, selector='app.kubernetes.io/name=ferry')['items']]
    results = []
    for pod in pods[:2]:
        eviction = json.dumps({'apiVersion': 'policy/v1', 'kind': 'Eviction',
                               'metadata': {'name': pod, 'namespace': ns}})
        r = cluster.kubectl('create', '--raw', f'/api/v1/namespaces/{ns}/pods/{pod}/eviction', '-f', '-',
                            stdin=eviction, check=False)
        results.append(r)
    assert results[0].ok, f'the first eviction should be allowed: {results[0].text}'
    assert not results[1].ok and ('429' in results[1].text or 'disruption budget' in results[1].text.lower()), \
        f'a second eviction must be refused while only one Pod is ready: {results[1].text}'
    assert k8s.rollout('deployment/ferry', ns, 300).ok


def test_only_clients_reach_the_database(ns):
    def probe(labels: str) -> int:
        name = f'sba-dbprobe-{secrets.token_hex(3)}'
        r = cluster.kubectl('run', name, '-n', ns, '--rm', '-i', '--restart=Never', '--quiet', f'--image={POSTGRES}',
                            f'--labels={labels}', '--pod-running-timeout=120s', '--command', '--', 'sh', '-c',
                            'pg_isready -h postgres -p 5432 -t 4; echo "exit=$?"', check=False, timeout=180)
        marker = [l for l in r.out.splitlines() if l.startswith('exit=')]
        assert marker, r.text
        return int(marker[-1].split('=')[1])
    assert probe('academy.lab/role=db-client') == 0, 'a backup job must reach the database'
    assert probe('app.kubernetes.io/name=debug') != 0, 'any other Pod must not reach the database'


def test_metrics_are_exposed(ns):
    api(ns, 'GET', '/sailings?from=PIR&to=HER&date=' + (dt.date.today() + dt.timedelta(days=2)).isoformat())
    status, page = api(ns, 'GET', '/actuator/prometheus')
    assert status == 200 and 'http_server_requests_seconds_count' in page.get('text', '')


def test_backup_is_taken(ns):
    date = (dt.date.today() + dt.timedelta(days=3)).isoformat()
    status, offers = api(ns, 'GET', f'/sailings?from=PIR&to=HER&date={date}')
    assert status == 200 and offers, offers
    sailing = offers[0]['sailingId']
    STATE['sailing'] = sailing
    STATE['before'] = [book(ns, sailing, n) for n in (1, 2, 1, 3, 1, 2)]
    ok, logs = run_job(ns, LAB / 'backup' / 'backup-job.yaml', 'ferry-backup')
    assert ok, f'the backup job failed:\n{logs}'
    # Bookings after the backup: paid for, and not in it.
    STATE['after'] = [book(ns, sailing, n) for n in (2, 1, 1, 2)]


def test_restore_refuses_a_live_database(ns):
    assert 'after' in STATE, 'needs the backup test'
    before = psql(ns, 'select count(*) from reservation;').out.strip()
    ok, logs = run_job(ns, LAB / 'restore' / 'restore-job.yaml', 'ferry-restore', 180)
    after = psql(ns, 'select count(*) from reservation;').out.strip()
    assert after == before, f'running the restore against the live database changed it ({before} -> {after} rows)'
    assert not ok, f'the restore job must refuse a database that already has data:\n{logs}'


def test_restore_after_losing_the_volume(ns):
    assert 'after' in STATE, 'needs the backup test'
    # The disaster: the database and its volume are gone. (Deleting a Pod is not one: its volume would survive.)
    cluster.kubectl('delete', 'statefulset', 'postgres', '-n', ns, '--wait=true', timeout=180)
    cluster.kubectl('delete', 'pvc', 'data-postgres-0', '-n', ns, '--wait=true', timeout=180)
    k8s.apply(KUBERNETES_LAB / 'manifests' / 'postgres.yaml', ns)
    assert k8s.rollout('statefulset/postgres', ns, 240).ok
    ok, logs = run_job(ns, LAB / 'restore' / 'restore-job.yaml', 'ferry-restore')
    assert ok, f'the restore failed:\n{logs}'
    cluster.kubectl('rollout', 'restart', 'deployment/ferry', '-n', ns)
    assert k8s.rollout('deployment/ferry', ns, 300).ok
    for b in STATE['before']:
        status, r = api(ns, 'GET', f'/reservations/{b["id"]}')
        assert status == 200 and r['status'] == 'CONFIRMED', f'a booking taken before the backup is missing: {b}'
    lost = [b for b in STATE['after'] if api(ns, 'GET', f'/reservations/{b["id"]}')[0] != 404]
    assert not lost, 'bookings made after the backup cannot be in it; the restore is not what it seems'
    STATE['restored'] = True


def test_the_correctness_check_passes_on_the_restore_and_catches_drift(ns):
    assert STATE.get('restored'), 'needs the restore test'
    check = (LAB / 'checks' / 'invariants.sql').read_text(encoding='utf-8')
    clean = psql(ns, check)
    assert clean.ok, clean.text
    assert clean.out.strip() == '', f'the restored database violates its invariants:\n{clean.out}'
    drift = psql(ns, f"""begin;
update sailing_inventory set confirmed = confirmed + 1
 where sailing_id = '{STATE['sailing']}' and category = 'SEAT';
{check}
rollback;""")
    assert drift.ok, drift.text
    rows = [l for l in drift.out.splitlines() if l and l not in ('BEGIN', 'UPDATE 1', 'ROLLBACK')]
    assert rows, 'a confirmed count that no longer matches the bookings must be reported by your check'


def test_reconciliation_finds_every_paid_booking_the_restore_lost(ns):
    assert STATE.get('restored'), 'needs the restore test'
    charges = STATE['before'] + STATE['after']
    values = ',\n'.join(f"('{c['key']}', {c['amount']})" for c in charges)
    script = (f'create temp table provider_charge (idempotency_key text primary key, amount_cents bigint not null);\n'
              f'insert into provider_charge values\n{values};\n'
              + (LAB / 'checks' / 'reconcile.sql').read_text(encoding='utf-8'))
    r = psql(ns, script)
    assert r.ok, r.text
    rows = [l.split('|')[0] for l in r.out.splitlines() if l.startswith('reservation-')]
    expected = sorted(c['key'] for c in STATE['after'])
    assert sorted(rows) == expected, f'the reconciliation returned {rows}, the lost paid bookings are {expected}'


SECTIONS = ('## What was verified', '## What a restore loses', '## What this deployment is not', '## Before production')


def test_the_readiness_note_is_written():
    text = (LAB / 'READINESS.md').read_text(encoding='utf-8')
    for heading in SECTIONS:
        assert heading in text, f'READINESS.md needs the section "{heading}"'
    parts = text.split('\n## ')
    for part in parts[1:]:
        body = part.split('\n', 1)[1] if '\n' in part else ''
        assert len(body.split()) >= 30 and 'TODO' not in body, f'"{part.splitlines()[0]}": write at least 30 words'
