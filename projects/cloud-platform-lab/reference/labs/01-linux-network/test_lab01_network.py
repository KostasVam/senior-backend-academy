"""Lab 01 checks. They start the lab's own Compose project, observe it, and remove it afterwards."""
from __future__ import annotations

import re
from pathlib import Path

import pytest
import yaml

from labkit.docker import Compose

LAB = Path(__file__).resolve().parent
PROJECT = 'sba-linux-network'

# The faults in the original configuration: what each client really suffered from.
TRUTH = {'client-orders': 'dns-failure', 'client-health': 'connection-refused', 'client-report': 'slow-response'}
ORIGINAL_REPORT_DELAY_S = 2.5


@pytest.fixture(scope='module')
def stack():
    compose = Compose(PROJECT, LAB / 'compose.yaml')
    compose.down()
    up = compose.up('api', build=True, timeout=300)
    try:
        assert up.ok, f'the API did not become healthy:\n{up.text[-2000:]}\n{compose.logs("api")}'
        yield compose
    finally:
        compose.down(volumes=True)


@pytest.fixture(scope='module')
def diagnosis():
    return yaml.safe_load((LAB / 'diagnosis.yaml').read_text(encoding='utf-8')) or {}


def run_client(stack: Compose, name: str):
    return stack('--profile', 'clients', 'run', '--rm', '--no-deps', name, check=False, timeout=120)


@pytest.mark.parametrize('client', sorted(TRUTH))
def test_every_client_reaches_the_api(stack, client):
    r = run_client(stack, client)
    assert r.ok and r.out.strip().startswith('200'), f'{client} failed (curl exit {r.code}): {r.text[-500:]}'


def test_report_answers_within_half_a_second(stack):
    r = run_client(stack, 'client-report')
    total = float(re.search(r'total=([\d.]+)', r.out).group(1)) if r.ok else 99.0
    assert total < 0.5, f'/report took {total} s: {r.text[-300:]}'


def test_api_port_is_published_on_loopback_only(stack):
    r = stack('port', 'api', '8080', check=False)
    bindings = r.out.split()
    assert bindings, f'port 8080 of the API is not published: {r.text}'
    assert all(b.startswith('127.0.0.1:') for b in bindings), f'published beyond loopback: {bindings}'


def debug(stack: Compose, *command: str):
    return stack('--profile', 'debug', 'run', '--rm', '--no-deps', 'debug', *command, check=False, timeout=300)


def test_debug_container_sees_the_api_sockets_and_processes(stack):
    ss = debug(stack, 'ss', '-ltnH')
    assert ss.ok and re.search(r':8080\b', ss.out), f'ss in the debug container does not show the API listener: {ss.text}'
    ps = debug(stack, 'ps', '-o', 'pid=,args=')
    assert re.search(r'^\s*1\s+python /app/server\.py', ps.out, re.M), f'PID 1 is not the API process: {ps.text}'


def test_diagnosis_classifies_each_fault(diagnosis):
    clients = diagnosis.get('clients') or {}
    got = {name: (clients.get(name) or {}).get('classification') for name in TRUTH}
    assert got == TRUTH


def test_diagnosis_quotes_the_decisive_evidence(diagnosis):
    clients = diagnosis.get('clients') or {}
    ev = {name: str((clients.get(name) or {}).get('evidence') or '') for name in TRUTH}
    assert re.search(r'NXDOMAIN|resolve', ev['client-orders'], re.I), 'quote the resolver answer for client-orders'
    assert re.search(r'refused|RST', ev['client-health'], re.I), 'quote the refusal for client-health'
    assert re.search(r'\d+\.\d+', ev['client-report']), 'quote a measured time for client-report'


def test_measurements_match_the_running_system(stack, diagnosis):
    measured = diagnosis.get('measured') or {}
    resolv = stack('--profile', 'debug', 'run', '--rm', '--no-deps', 'toolbox', 'cat', '/etc/resolv.conf',
                   check=False, timeout=300)
    nameserver = re.search(r'^nameserver\s+(\S+)', resolv.out, re.M)
    assert nameserver and str(measured.get('resolver')) == nameserver.group(1)

    ss = debug(stack, 'ss', '-ltnH')
    local = [line.split()[3] for line in ss.out.splitlines() if len(line.split()) >= 4]
    api_ports = sorted({int(a.rsplit(':', 1)[1]) for a in local if not a.startswith('127.0.0.11:')})
    assert sorted(measured.get('listening_ports') or []) == api_ports
    others = sorted({a.rsplit(':', 1)[0] for a in local if a.startswith('127.0.0.11:')})
    assert others == [str(measured.get('other_listener_address'))], f'listeners besides the API: {local}'
    assert re.search(r'DNS', str(measured.get('other_listener_is') or ''), re.I)

    # Read inside the API container: the debug container shares its network and PID namespaces, not its cgroup.
    cg = stack.exec('api', 'sh', '-c', 'cat /sys/fs/cgroup/memory.max 2>/dev/null || cat /sys/fs/cgroup/memory/memory.limit_in_bytes')
    assert str(measured.get('memory_max_bytes')) == cg.out.strip().splitlines()[0]

    ps = debug(stack, 'ps', '-o', 'args=', '-p', '1')
    assert str(measured.get('pid1_command', '')).strip() == ps.out.strip()

    wait = float(measured.get('report_server_wait_seconds') or 0)
    assert abs(wait - ORIGINAL_REPORT_DELAY_S) <= 0.4, 'measure the original /report delay with a long --max-time'
