"""Lab 04 checks: six repaired workloads, the diagnosis compared with reproduced failures, NetworkPolicy enforcement,
an autoscaling decision, and RBAC. Every namespace is sba-troubleshooting-… and is deleted afterwards."""
from __future__ import annotations

import re
import time
from pathlib import Path

import pytest
import yaml

from labkit import cluster, k8s

LAB = Path(__file__).resolve().parent
LABEL = 'kubernetes-troubleshooting'
CURL = 'curlimages/curl:8.17.0@sha256:935d9100e9ba842cdb060de42472c7ca90cfe9a7c96e4dacb55e79e560b3ff40'
BUSYBOX = 'busybox:1.37@sha256:a7dbc319b1438115a207e11930dc4bb3e643dcb3ec0bdd694bb36cd8fad289ec'
SCENARIOS = ['01-readiness', '02-scheduling', '03-service-port', '04-memory', '05-rollout', '06-configuration']


def ns_for(kind: str, scenario: str) -> str:
    return f'sba-troubleshooting-{kind}{scenario[:2]}'


def pods(ns: str) -> list[dict]:
    return k8s.get('pods', ns)['items']


def ready_endpoints(ns: str, service: str) -> int:
    slices = k8s.get('endpointslices', ns, selector=f'kubernetes.io/service-name={service}')['items']
    return sum(1 for s in slices for e in s.get('endpoints') or [] if (e.get('conditions') or {}).get('ready'))


def curl(ns: str, url: str, timeout: int = 5) -> tuple[int, str]:
    """curl from a short-lived Pod in the namespace: (curl's exit code, HTTP status)."""
    r = k8s.probe_pod(ns, ['sh', '-c', f'curl -s -o /dev/null -w "%{{http_code}}" --max-time {timeout} {url}; echo " exit=$?"'],
                      image=CURL)
    m = re.search(r'(\d{3}) exit=(\d+)', r.out)
    assert m, f'no result from the probe Pod: {r.text[-500:]}'
    return int(m.group(2)), m.group(1)


@pytest.fixture(scope='module')
def lab():
    cluster.up()
    created: list[str] = []

    def make(name: str) -> str:
        k8s.delete_namespace(name)
        k8s.create_namespace(name, LABEL)
        created.append(name)
        return name

    # A ClusterRoleBinding outlives its namespace: remove any this lab left, before and after, so one run's
    # cluster-wide grant cannot change the next run's access checks.
    k8s.delete_cluster_objects(LABEL)
    yield make
    for name in created:
        k8s.delete_namespace(name, wait=False)
    k8s.delete_cluster_objects(LABEL)


@pytest.fixture(scope='module')
def broken(lab):
    """Every broken scenario, reproduced in its own namespace."""
    out = {}
    for s in SCENARIOS:
        ns = lab(ns_for('b', s))
        if s == '05-rollout':
            k8s.apply(LAB / 'broken' / '05-rollout-release-1.yaml', ns)
            assert k8s.rollout('deployment/shop', ns, 180).ok
        k8s.apply(LAB / 'broken' / f'{s}.yaml', ns)
        out[s] = ns
    time.sleep(60)  # long enough for every failure to show: probes, scheduling, OOM, crash loop, the 45 s deadline
    return out


@pytest.fixture(scope='module')
def fixed(lab):
    out = {}
    for s in SCENARIOS:
        ns = lab(ns_for('f', s))
        if s == '05-rollout':
            k8s.apply(LAB / 'broken' / '05-rollout-release-1.yaml', ns)
            assert k8s.rollout('deployment/shop', ns, 180).ok
        k8s.apply(LAB / 'scenarios' / f'{s}.yaml', ns)
        out[s] = ns
    return out


@pytest.fixture(scope='module')
def diagnosis():
    return yaml.safe_load((LAB / 'diagnosis.yaml').read_text(encoding='utf-8')) or {}


def deployment_ok(ns: str, name: str, timeout: int = 180) -> bool:
    return k8s.rollout(f'deployment/{name}', ns, timeout).ok


# --- the repaired scenarios ------------------------------------------------------------------------------------------

def test_readiness_repaired_service_has_ready_endpoints(fixed):
    ns = fixed['01-readiness']
    assert deployment_ok(ns, 'web')
    assert ready_endpoints(ns, 'web') == 2
    assert curl(ns, 'http://web/')[1] == '200'


def test_scheduling_repaired_pod_runs(fixed):
    ns = fixed['02-scheduling']
    assert deployment_ok(ns, 'batch'), 'the Pod is still not scheduled'


def test_service_port_repaired_connections_succeed(fixed):
    ns = fixed['03-service-port']
    assert deployment_ok(ns, 'api')
    assert curl(ns, 'http://api/')[1] == '200'


def test_memory_repaired_container_stays_up(fixed):
    ns = fixed['04-memory']
    assert deployment_ok(ns, 'cruncher')
    time.sleep(20)
    for p in pods(ns):
        status = p['status']['containerStatuses'][0]
        assert status['restartCount'] == 0, status.get('lastState')


def test_rollout_repaired_release_2_completes(fixed):
    ns = fixed['05-rollout']
    assert deployment_ok(ns, 'shop', 120), 'release 2 did not roll out'
    conds = {c['type']: c for c in k8s.get('deployment', ns, 'shop')['status']['conditions']}
    assert conds['Progressing'].get('reason') == 'NewReplicaSetAvailable'


def test_configuration_repaired_worker_runs(fixed):
    ns = fixed['06-configuration']
    assert deployment_ok(ns, 'worker')
    time.sleep(10)
    assert all(p['status']['containerStatuses'][0]['restartCount'] == 0 for p in pods(ns))


# --- the diagnosis, compared with the reproduced failures ----------------------------------------------------------------

def test_diagnosis_matches_the_reproduced_failures(broken, diagnosis):
    d = diagnosis.get('scenarios') or {}
    ns = broken['01-readiness']
    messages = ' '.join(e.get('message', '') for e in k8s.events(ns))
    status = re.search(r'statuscode: (\d+)', messages)
    assert status and str(d['01-readiness']['probe_status_code']) == status.group(1)
    assert int(d['01-readiness']['ready_endpoints']) == ready_endpoints(ns, 'web')

    ns = broken['02-scheduling']
    sched = [e for e in k8s.events(ns) if e.get('involvedObject', {}).get('kind') == 'Pod' and e.get('type') == 'Warning']
    assert sched, 'no scheduling event'
    assert d['02-scheduling']['event_reason'] == sched[-1]['reason']
    assert f"Insufficient {d['02-scheduling']['insufficient_resource']}" in sched[-1]['message']

    ns = broken['03-service-port']
    assert deployment_ok(ns, 'api', 120)
    code, _ = curl(ns, 'http://api/')
    assert int(d['03-service-port']['curl_exit_code']) == code
    slices = k8s.get('endpointslices', ns, selector='kubernetes.io/service-name=api')['items']
    assert int(d['03-service-port']['endpoint_port']) == slices[0]['ports'][0]['port']

    ns = broken['04-memory']
    st = pods(ns)[0]['status']['containerStatuses'][0]
    term = (st.get('lastState') or {}).get('terminated') or (st.get('state') or {}).get('terminated') or {}
    assert d['04-memory']['last_state_reason'] == term.get('reason')
    assert int(d['04-memory']['exit_code']) == term.get('exitCode')

    ns = broken['05-rollout']
    conds = {c['type']: c for c in k8s.get('deployment', ns, 'shop')['status']['conditions']}
    assert d['05-rollout']['progressing_reason'] == conds['Progressing'].get('reason')
    serving = curl(ns, 'http://shop/')[1] == '200'
    assert bool(d['05-rollout']['release_1_kept_serving']) == serving

    ns = broken['06-configuration']

    # Wait until the container has restarted and the kubelet holds it in back-off. The status shows that as the
    # waiting reason CrashLoopBackOff, but the kubelet may keep reporting the last exit ('terminated') through the
    # whole back-off (seen in CI with restartCount 5 for over 120 s). Its BackOff event for the Pod is the same
    # back-off, and is the kubelet's record of it whatever the status shows. The wait does not choose the reason.
    seen: list = []

    def in_back_off():
        found = pods(ns)
        st = found[0]['status'].get('containerStatuses', [{}])[0] if found else {}
        seen[:] = [found[0]['status'] if found else 'no Pod']
        if not found or st.get('restartCount', 0) < 1:
            return None
        reason = ((st.get('state') or {}).get('waiting') or {}).get('reason')
        if not reason and any(e.get('reason') == 'BackOff'
                              and (e.get('involvedObject') or {}).get('name') == found[0]['metadata']['name']
                              for e in k8s.events(ns)):
            reason = 'CrashLoopBackOff'
        return (found[0], st, reason) if reason else None
    try:
        pod, st, reason = k8s.wait_for(in_back_off, 120, what='the worker in restart back-off')
    except TimeoutError as e:
        events = '\n'.join(f"{x.get('reason')}: {x.get('message')}" for x in k8s.events(ns)[-15:])
        raise AssertionError(f'{e}\nlast Pod status: {seen}\nevents:\n{events}') from None
    assert d['06-configuration']['waiting_reason'] == reason
    last_exit = ((st.get('state') or {}).get('terminated') or (st.get('lastState') or {}).get('terminated') or {})
    assert int(d['06-configuration']['exit_code']) == last_exit.get('exitCode')
    # The exception is in the log of the last run that exited. Which container that is depends on the state the
    # kubelet reports (the current one if 'terminated', the previous one if 'waiting'), and the kubelet keeps only the
    # most recent exited container, so read both.
    name = pod['metadata']['name']
    log = (cluster.kubectl('logs', name, '-n', ns, check=False).text
           + cluster.kubectl('logs', name, '-n', ns, '--previous', check=False).text)
    assert str(d['06-configuration']['log_error']) in log


TRUTH = {
    'container-restart': dict(new_pod_name=False, new_pod_ip=False, emptydir_kept=True, new_process=True,
                              honours_disruption_budget=False),
    'pod-deleted-and-replaced': dict(new_pod_name=True, new_pod_ip=True, emptydir_kept=False, new_process=True,
                                     honours_disruption_budget=False),
    'removed-from-endpoints': dict(new_pod_name=False, new_pod_ip=False, emptydir_kept=True, new_process=False,
                                   honours_disruption_budget=False),
    'evicted': dict(new_pod_name=True, new_pod_ip=True, emptydir_kept=False, new_process=True,
                    honours_disruption_budget=True),
}


def test_actions_are_told_apart(diagnosis):
    actions = diagnosis.get('actions') or {}
    for name, truth in TRUTH.items():
        assert {k: bool(v) for k, v in (actions.get(name) or {}).items()} == truth, name
    assert diagnosis.get('rescheduling_moves_the_same_pod') is False


# --- advanced: NetworkPolicy, autoscaling, RBAC --------------------------------------------------------------------------

def exec_curl(ns: str, pod: str, url: str) -> int:
    r = cluster.kubectl('exec', '-n', ns, pod, '--', 'curl', '-sS', '-o', '/dev/null', '--max-time', '4', url,
                        check=False, timeout=60)
    return r.code


def test_network_policy_is_enforced(lab):
    ns = lab('sba-troubleshooting-netpol')
    k8s.apply(LAB / 'networkpolicy' / 'workload.yaml', ns)
    assert deployment_ok(ns, 'ledger')
    cluster.kubectl('wait', '--for=condition=Ready', 'pod/frontend', 'pod/intruder', '-n', ns, '--timeout=120s',
                    timeout=150)
    # A ready Pod is routed through the Service only once kube-proxy has programmed its endpoint; until then the
    # Service IP refuses connections (curl exit 7). Wait for that, with no policy in place, before testing the policy.
    k8s.wait_for(lambda: exec_curl(ns, 'intruder', 'http://ledger/') == 0, 60, 2,
                 'without a policy every Pod reaches the ledger')
    k8s.apply(LAB / 'networkpolicy' / 'policy.yaml', ns)
    k8s.wait_for(lambda: exec_curl(ns, 'intruder', 'http://ledger/') != 0, 60, 3,
                 'the intruder blocked (if this never happens, the cluster network does not enforce NetworkPolicy)')
    assert exec_curl(ns, 'frontend', 'http://ledger/') == 0, 'the frontend must still reach the ledger'


def ensure_metrics_server() -> None:
    cluster.kubectl('apply', '-f', str(LAB / 'addons' / 'metrics-server.yaml'))
    cluster.kubectl('rollout', 'status', 'deployment/metrics-server', '-n', 'kube-system', '--timeout=180s',
                    timeout=210)
    k8s.wait_for(lambda: cluster.kubectl('top', 'nodes', check=False).ok, 180, 5, 'node metrics available')


def test_autoscaler_scales_out_under_load(lab):
    ensure_metrics_server()
    ns = lab('sba-troubleshooting-hpa')
    k8s.apply(LAB / 'autoscaling' / 'workload.yaml', ns)
    assert deployment_ok(ns, 'php-apache')
    k8s.apply(LAB / 'autoscaling' / 'hpa.yaml', ns)
    load = 'while true; do wget -q -O- http://php-apache >/dev/null; done'
    for i in range(2):
        cluster.kubectl('run', f'load-{i}', '-n', ns, '--restart=Never', f'--image={BUSYBOX}',
                        f'--labels={k8s.LABEL}=probe', '--', 'sh', '-c', load)
    try:
        def scaled() -> int:
            hpa = k8s.get('hpa', ns, 'php-apache')
            return hpa.get('status', {}).get('desiredReplicas', 0) >= 2 and \
                k8s.get('deployment', ns, 'php-apache')['spec']['replicas'] >= 2
        k8s.wait_for(scaled, 300, 10, 'the autoscaler deciding on more than one replica')
        events = ' '.join(e.get('message', '') for e in k8s.events(ns) if e.get('reason') == 'SuccessfulRescale')
        assert 'New size' in events, events
    finally:
        cluster.kubectl('delete', 'pod', 'load-0', 'load-1', '-n', ns, '--ignore-not-found', '--wait=false')


@pytest.mark.parametrize('verb,resource,namespace,allowed', [
    ('get', 'pods', None, True), ('list', 'pods', None, True), ('get', 'pods/log', None, True),
    ('delete', 'pods', None, False), ('get', 'secrets', None, False), ('create', 'deployments', None, False),
    ('list', 'pods', 'kube-system', False),
])
def test_reporter_identity_has_only_read_access(lab, verb, resource, namespace, allowed):
    ns = 'sba-troubleshooting-rbac'
    existing = cluster.kubectl('get', 'namespace', ns, check=False)
    if not existing.ok:
        lab(ns)
        k8s.apply(LAB / 'rbac' / 'rbac.yaml', ns)
    who = f'system:serviceaccount:{ns}:reporter'
    r = cluster.kubectl('auth', 'can-i', verb, resource, '-n', namespace or ns, f'--as={who}', check=False)
    assert r.out.strip() == ('yes' if allowed else 'no'), f'{who} {verb} {resource}: {r.text}'
