"""Lab 03 checks: the ferry service and PostgreSQL on the lab cluster, observed through the API and real traffic."""
from __future__ import annotations

import json
import secrets
import time
import urllib.request
from pathlib import Path

import pytest

from labkit import cluster, k8s, sh
from labkit.docker import docker

LAB = Path(__file__).resolve().parent
NS = 'sba-kubernetes'
IMAGE_V1 = 'sba-lab/kubernetes-ferry:1'
IMAGE_V2 = 'sba-lab/kubernetes-ferry:2'
CURL = 'curlimages/curl:8.17.0@sha256:935d9100e9ba842cdb060de42472c7ca90cfe9a7c96e4dacb55e79e560b3ff40'
TOMORROW_PLUS = lambda days: time.strftime('%Y-%m-%d', time.gmtime(time.time() + days * 86400))  # noqa: E731


@pytest.fixture(scope='module')
def deployed():
    cluster.up()
    for tag, version in ((IMAGE_V1, '1'), (IMAGE_V2, '2')):
        r = docker('build', '--build-arg', f'APP_VERSION={version}', '-t', tag, str(sh.ROOT / 'app'), check=False,
                   timeout=1800)
        assert r.ok, r.text[-3000:]
        cluster.load_image(tag)
    with k8s.namespace('kubernetes') as ns:
        cluster.kubectl('create', 'secret', 'generic', 'ferry-db', '-n', ns,
                        f'--from-literal=password={secrets.token_urlsafe(18)}')
        k8s.apply(LAB / 'manifests', ns)
        sts = k8s.rollout('statefulset/postgres', ns, 240)
        dep = k8s.rollout('deployment/ferry', ns, 300)
        assert sts.ok and dep.ok, f'{sts.text}\n{dep.text}\n{describe(ns)}'
        yield ns


def describe(ns: str) -> str:
    pods = cluster.kubectl('get', 'pods', '-n', ns, '-o', 'wide', check=False).text
    events = '\n'.join(f"{e.get('reason')}: {e.get('message')}" for e in k8s.events(ns)[-25:])
    logs = cluster.kubectl('logs', '-n', ns, '-l', 'app.kubernetes.io/name=ferry', '--all-containers', '--prefix',
                           '--tail=20', check=False).text
    return f'{pods}\n{events}\n{logs}'


def in_cluster(ns: str, url: str) -> tuple[int, str]:
    r = k8s.probe_pod(ns, ['curl', '-sS', '--max-time', '10', '-w', '\n%{http_code}', url], image=CURL)
    body, _, code = r.out.rpartition('\n')
    return int(code) if code.strip().isdigit() else 0, body


def ready_pods(ns: str, selector: str = 'app.kubernetes.io/name=ferry') -> list[dict]:
    pods = k8s.get('pods', ns, selector=selector)['items']
    return [p for p in pods if p['metadata'].get('deletionTimestamp') is None and any(
        c['type'] == 'Ready' and c['status'] == 'True' for c in p['status'].get('conditions', []))]


def endpoint_count(ns: str) -> int:
    slices = k8s.get('endpointslices', ns, selector='kubernetes.io/service-name=ferry')['items']
    return sum(1 for s in slices for e in s.get('endpoints') or [] if (e.get('conditions') or {}).get('ready'))


def test_service_routes_to_the_service_and_the_database(deployed):
    code, body = in_cluster(deployed, f'http://ferry.{deployed}.svc.cluster.local/sailings?from=PIR&to=HER&date={TOMORROW_PLUS(2)}')
    assert code == 200 and len(json.loads(body)) >= 1, f'{code} {body[:300]}\n{describe(deployed)}'


def test_two_ready_replicas_are_the_service_endpoints(deployed):
    assert len(ready_pods(deployed)) == 2
    assert endpoint_count(deployed) == 2


def test_pods_started_without_restarts_and_run_as_non_root(deployed):
    for pod in k8s.get('pods', deployed, selector='app.kubernetes.io/name=ferry')['items']:
        for c in pod['status']['containerStatuses']:
            assert c['restartCount'] == 0, f'{pod["metadata"]["name"]} restarted: {c.get("lastState")}'
        uid = cluster.kubectl('exec', '-n', deployed, pod['metadata']['name'], '--', 'id', '-u').out.strip()
        assert uid != '0'


def test_resources_give_a_burstable_or_guaranteed_pod(deployed):
    for pod in k8s.get('pods', deployed, selector='app.kubernetes.io/name=ferry')['items']:
        assert pod['status'].get('qosClass') in ('Burstable', 'Guaranteed'), 'without requests the Pod is BestEffort'
        limits = pod['spec']['containers'][0].get('resources', {}).get('limits', {})
        assert 'memory' in limits, 'a memory limit bounds what one Pod can take from the node'


def test_password_is_not_in_the_pod_spec_or_environment(deployed):
    pod = k8s.get('pods', deployed, selector='app.kubernetes.io/name=ferry')['items'][0]
    env = cluster.kubectl('exec', '-n', deployed, pod['metadata']['name'], '--', 'env').out
    assert 'PASSWORD' not in env.upper(), 'the password reaches the process as an environment variable'
    assert 'password' not in json.dumps(pod['spec']['containers'][0].get('env', [])).lower()


def create_hold(ns: str) -> str:
    with k8s.port_forward('service/ferry', ns, 80) as port:
        base = f'http://127.0.0.1:{port}'
        with urllib.request.urlopen(f'{base}/sailings?from=PIR&to=JTR&date={TOMORROW_PLUS(3)}', timeout=10) as r:
            sailing = json.loads(r.read())[0]
        req = urllib.request.Request(f'{base}/reservations', method='POST', headers={'Content-Type': 'application/json'},
                                     data=json.dumps({'sailingId': sailing['sailingId'], 'category': 'SEAT',
                                                      'passengers': ['Synthetic Passenger']}).encode())
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.loads(r.read())['id']


def test_reconciliation_replaces_a_deleted_pod(deployed):
    before = {p['metadata']['name'] for p in ready_pods(deployed)}
    victim = sorted(before)[0]
    cluster.kubectl('delete', 'pod', victim, '-n', deployed, '--wait=false')
    k8s.wait_for(lambda: len(ready_pods(deployed)) == 2 and victim not in {p['metadata']['name'] for p in ready_pods(deployed)},
                 240, what='a replacement Pod ready')


def test_database_state_survives_pod_replacement(deployed):
    hold = create_hold(deployed)
    cluster.kubectl('delete', 'pod', 'postgres-0', '-n', deployed, '--wait=true', timeout=180)
    k8s.wait_for(lambda: ready_pods(deployed, 'app.kubernetes.io/name=postgres'), 240, what='postgres-0 ready again')
    k8s.wait_for(lambda: in_cluster(deployed, f'http://ferry/reservations/{hold}')[0] == 200, 120,
                 interval=5, what='the reservation readable after the database Pod was replaced')


def test_scaling_to_three_adds_an_endpoint(deployed):
    cluster.kubectl('scale', 'deployment/ferry', '--replicas=3', '-n', deployed)
    try:
        k8s.wait_for(lambda: endpoint_count(deployed) == 3, 300, what='three ready endpoints')
    finally:
        cluster.kubectl('scale', 'deployment/ferry', '--replicas=2', '-n', deployed)
        k8s.wait_for(lambda: endpoint_count(deployed) == 2, 120, what='back to two endpoints')


def test_rolling_update_serves_every_request(deployed):
    """Requests run against the Service for the whole rollout to v2; none may fail."""
    script = ('ok=0; bad=0; end=$(( $(date +%s) + 150 )); '
              'while [ $(date +%s) -lt $end ]; do '
              f'c=$(curl -s -o /dev/null -w "%{{http_code}}" --max-time 3 http://ferry.{deployed}.svc.cluster.local/actuator/health/readiness); '
              'if [ "$c" = 200 ]; then ok=$((ok+1)); else bad=$((bad+1)); echo "fail $c"; fi; '
              'v=$(curl -s --max-time 3 http://ferry/actuator/info); case "$v" in *\'"version":"2"\'*) [ $ok -gt 20 ] && break;; esac; '
              'sleep 0.2; done; echo "ok=$ok bad=$bad"')
    cluster.kubectl('delete', 'pod', 'sba-load', '-n', deployed, '--ignore-not-found')
    cluster.kubectl('run', 'sba-load', '-n', deployed, '--restart=Never', f'--image={CURL}', f'--labels={k8s.LABEL}=probe',
                    '--command', '--', 'sh', '-c', script)
    k8s.wait_for(lambda: k8s.get('pods', deployed, 'sba-load')['status'].get('phase') == 'Running', 120,
                 what='the load Pod running')
    cluster.kubectl('set', 'image', 'deployment/ferry', f'ferry={IMAGE_V2}', '-n', deployed)
    assert k8s.rollout('deployment/ferry', deployed, 300).ok, describe(deployed)
    k8s.wait_for(lambda: k8s.get('pods', deployed, 'sba-load')['status'].get('phase') in ('Succeeded', 'Failed'), 240,
                 what='the load Pod finished')
    log = cluster.kubectl('logs', 'sba-load', '-n', deployed).out
    summary = log.strip().splitlines()[-1]
    ok, bad = (int(x.split('=')[1]) for x in summary.split())
    assert ok > 20 and bad == 0, f'{bad} failed requests during the rollout:\n{log[-1500:]}'
    code, info = in_cluster(deployed, 'http://ferry/actuator/info')
    assert code == 200 and '"version":"2"' in info.replace(' ', '')
