"""Lab 7 checks: rules (promtool), the Collector's configuration, and the live stack under synthetic load: bounded
metric labels, traces across both services without personal data, logs that carry the trace id, a dashboard whose
every query returns data, and alerts that fire when the dependency is slowed down or fails (toxiproxy)."""
from __future__ import annotations

import json
import random
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import pytest
import yaml

from labkit import docker, k8s, sh

LAB = Path(__file__).resolve().parent
PROJECT = 'sba-observability'
COLLECTOR_IMAGE = 'otel/opentelemetry-collector-contrib:0.167.0@sha256:f563e1c93442c64c14b6922c9ec92ef611b74af509987e17014e685d64f2b8d0'
TOXIC_LATENCY_MS = 300


def promtool(*args: str) -> sh.Result:
    return sh.run([sh.tool('promtool'), *args], check=False, timeout=120)


def test_rules_are_valid_and_pass_their_unit_tests():
    check = promtool('check', 'rules', str(LAB / 'prometheus' / 'rules.yml'))
    assert check.ok, check.text
    tests = promtool('test', 'rules', str(LAB / 'prometheus' / 'rules.test.yml'))
    assert tests.ok, tests.text


def test_the_collector_configuration_is_valid():
    r = docker.docker('run', '--rm', '-v', f'{LAB / "otel"}:/etc/otelcol:ro', COLLECTOR_IMAGE, 'validate',
                      '--config=/etc/otelcol/collector.yaml', check=False, timeout=300)
    assert r.ok, r.text[-3000:]


# --- The live stack ---------------------------------------------------------------------------------------------

class Stack:
    def __init__(self, compose: docker.Compose):
        self.compose = compose
        self.ports = {s: self._port(s, p) for s, p in
                      (('orders', 8080), ('prometheus', 9090), ('grafana', 3000), ('jaeger', 16686), ('toxiproxy', 8474))}

    def _port(self, service: str, port: int) -> int:
        out = self.compose('port', service, str(port)).out.strip()
        host, _, number = out.rpartition(':')
        assert host in ('127.0.0.1', '[::1]'), f'{service} is published on {host}, not on loopback only'
        return int(number)

    def url(self, service: str, path: str) -> str:
        return f'http://127.0.0.1:{self.ports[service]}{path}'

    def get(self, service: str, path: str, headers: dict | None = None, timeout: float = 10):
        req = urllib.request.Request(self.url(service, path), headers=headers or {})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()

    def query(self, expr: str) -> list:
        _, body = self.get('prometheus', '/api/v1/query?' + urllib.parse.urlencode({'query': expr}))
        return json.loads(body)['data']['result']

    def value(self, expr: str) -> float | None:
        result = self.query(expr)
        return float(result[0]['value'][1]) if result else None

    def firing(self, alert: str) -> bool:
        return bool(self.query(f'ALERTS{{alertname="{alert}", alertstate="firing"}}'))

    def toxic(self, kind: str, attributes: dict) -> None:
        body = json.dumps({'name': f'lab-{kind}', 'type': kind, 'stream': 'downstream', 'attributes': attributes})
        req = urllib.request.Request(self.url('toxiproxy', '/proxies/inventory/toxics'), data=body.encode(),
                                     method='POST', headers={'Content-Type': 'application/json'})
        urllib.request.urlopen(req, timeout=10).close()

    def clear_toxics(self) -> None:
        _, body = self.get('toxiproxy', '/proxies/inventory/toxics')
        for t in json.loads(body):
            req = urllib.request.Request(self.url('toxiproxy', f'/proxies/inventory/toxics/{t["name"]}'),
                                         method='DELETE')
            urllib.request.urlopen(req, timeout=10).close()


class Load:
    """Synthetic traffic: a few clients requesting random orders, as fast as about 20 requests per second."""

    def __init__(self, stack: Stack, clients: int = 4):
        self.stack, self.stop, self.sent = stack, threading.Event(), 0
        self.threads = [threading.Thread(target=self.run, daemon=True) for _ in range(clients)]

    def run(self) -> None:
        while not self.stop.is_set():
            try:
                self.stack.get('orders', f'/orders/{random.randint(1, 999)}', timeout=5)
            except (OSError, urllib.error.HTTPError):
                pass
            self.sent += 1
            self.stop.wait(0.2)

    def __enter__(self):
        for t in self.threads:
            t.start()
        return self

    def __exit__(self, *exc):
        self.stop.set()
        for t in self.threads:
            t.join(10)


@pytest.fixture(scope='module')
def stack():
    compose = docker.Compose(PROJECT, LAB / 'compose.yaml')
    compose.down(volumes=True)
    up = compose.up(build=True, wait=True, timeout=600)
    try:
        assert up.ok, up.text[-4000:]
        s = Stack(compose)
        k8s.wait_for(lambda: _ready(s), 120, 2, 'Prometheus, Grafana and Jaeger')
        with Load(s):
            # Enough traffic for the 1-minute and 5-minute rates to mean something.
            k8s.wait_for(lambda: (s.value('sum(rate(orders_request_duration_seconds_count{job="orders"}[1m]))') or 0) > 5,
                         150, 5, 'request rate in Prometheus')
            yield s
    finally:
        compose.down(volumes=True)
        docker.remove_image('sba-lab/observability-orders:1')


def _ready(s: Stack) -> bool:
    try:
        return all(s.get(svc, path)[0] == 200 for svc, path in
                   (('prometheus', '/-/ready'), ('grafana', '/api/health'), ('jaeger', '/')))
    except OSError:
        return False


def test_metric_labels_stay_bounded(stack):
    # 300 different orders and 50 unknown paths: neither may create a time series each.
    for i in range(300):
        stack.get('orders', f'/orders/{100000 + i}', timeout=10)
    for i in range(50):
        try:
            stack.get('orders', f'/no-such-page/{secrets.token_hex(4)}', timeout=10)
        except urllib.error.HTTPError:
            pass
    time.sleep(12)  # two scrapes
    routes = stack.value('count(count by (route) (orders_request_duration_seconds_count{job="orders"}))')
    series = stack.value('count(orders_request_duration_seconds_bucket{job="orders"})')
    assert routes is not None and routes <= 3, f'{routes:.0f} route label values: label by route template, not by path'
    assert series is not None and series <= 150, f'{series:.0f} bucket series for one endpoint: unbounded labels'


def _trace(stack: Stack, trace_id: str) -> dict | None:
    try:
        _, body = stack.get('jaeger', f'/api/traces/{trace_id}')
    except urllib.error.HTTPError:
        return None
    data = json.loads(body).get('data') or []
    return data[0] if data else None


@pytest.fixture(scope='module')
def traced_request(stack):
    trace_id, parent = secrets.token_hex(16), secrets.token_hex(8)
    status, _ = stack.get('orders', '/orders/4242', headers={'traceparent': f'00-{trace_id}-{parent}-01'})
    assert status == 200
    found = k8s.wait_for(lambda: (lambda t: t if t and len(t['spans']) >= 3 else None)(_trace(stack, trace_id)), 60,
                         2, f'trace {trace_id} in Jaeger')
    return trace_id, found


def test_traces_cross_both_services_without_personal_data(traced_request):
    trace_id, trace = traced_request
    services = {p['serviceName'] for p in trace['processes'].values()}
    assert {'orders', 'inventory'} <= services, f'the trace has spans from {services} only'
    tags = [{t['key']: t['value'] for t in s.get('tags', [])} for s in trace['spans']]
    assert any(t.get('http.route') == '/orders/{id}' for t in tags), 'the server span carries http.route'
    leaked = [t['customer.email'] for t in tags if 'customer.email' in t]
    assert not leaked, f'personal data reached the tracing backend: {leaked[:2]}'


def test_logs_carry_the_trace_id(stack, traced_request):
    trace_id, _ = traced_request
    logs = stack.compose.logs('orders', tail=2000)
    lines = []
    for raw in logs.splitlines():
        start = raw.find('{')
        if start >= 0:
            try:
                lines.append(json.loads(raw[start:]))
            except json.JSONDecodeError:
                pass
    assert lines, 'the service logs one JSON object per line'
    mine = [l for l in lines if l.get('trace_id') == trace_id]
    assert mine, f'no log line of the traced request carries trace_id {trace_id}: logs and traces cannot be joined'
    assert any(l.get('path') == '/orders/4242' for l in mine)


def test_the_dashboard_answers_with_data(stack):
    _, body = stack.get('grafana', '/api/dashboards/uid/orders')
    dash = json.loads(body)['dashboard']
    assert len(str(dash.get('description') or '').split()) >= 8, 'state the question the dashboard answers'
    exprs = [t['expr'] for p in dash.get('panels', []) for t in p.get('targets', []) if t.get('expr')]
    assert len(exprs) >= 4, 'at least four panels with queries'
    joined = '\n'.join(exprs)
    for needed, why in (('error', 'an error ratio'), ('p95', 'a latency percentile'),
                        ('orders_dependency', 'the dependency'), ('inflight', 'saturation')):
        assert needed in joined, f'the dashboard needs {why}'
    empty = [e for e in exprs if not stack.query(e)]
    assert not empty, f'queries that return no data under load: {empty}'


def test_a_slow_dependency_pages_and_shows_where_the_time_goes(stack):
    p95 = 'route:orders_request_duration_seconds:p95_1m{route="/orders/{id}"}'
    baseline = stack.value(p95)
    print(f'observed: baseline p95 {baseline}')
    assert baseline is not None and baseline < 0.25, f'baseline p95 {baseline}'
    stack.toxic('latency', {'latency': TOXIC_LATENCY_MS, 'jitter': 0})
    try:
        k8s.wait_for(lambda: stack.firing('OrdersLatencyHigh'), 240, 5, 'OrdersLatencyHigh firing')
        print(f'observed: degraded p95 {stack.value(p95)}')
        dependency = stack.value('histogram_quantile(0.95, sum by (le) (rate('
                                 'orders_dependency_duration_seconds_bucket{dependency="inventory"}[1m])))')
        assert dependency is not None and dependency >= 0.25, f'inventory p95 {dependency}: where did the time go?'
        assert not stack.firing('OrdersErrorBudgetBurn'), 'slow is not failing: the error alert must stay quiet'
    finally:
        stack.clear_toxics()


def test_a_failing_dependency_burns_the_error_budget(stack):
    k8s.wait_for(lambda: not stack.firing('OrdersLatencyHigh'), 240, 5, 'the latency alert to resolve')
    # The proxy accepts connections and never answers: orders gives up after 1 s and answers 502.
    stack.toxic('timeout', {'timeout': 0})
    try:
        k8s.wait_for(lambda: stack.firing('OrdersErrorBudgetBurn'), 240, 5, 'OrdersErrorBudgetBurn firing')
    finally:
        stack.clear_toxics()
    k8s.wait_for(lambda: not stack.firing('OrdersErrorBudgetBurn'), 180, 5, 'the error alert to resolve after the fix')


def test_findings_record_what_was_observed():
    f = yaml.safe_load((LAB / 'findings.yaml').read_text(encoding='utf-8')) or {}
    base, degraded = f.get('baseline_p95_ms'), f.get('degraded_p95_ms')
    assert isinstance(base, (int, float)) and isinstance(degraded, (int, float)), 'record both p95 values, in ms'
    assert 0 < base < 250, f'a baseline p95 of {base} ms is not what the stack shows under the lab\'s load'
    assert degraded - base >= TOXIC_LATENCY_MS * 0.6, \
        f'{TOXIC_LATENCY_MS} ms were added to every inventory call; a p95 rise of {degraded - base} ms is implausible'
    assert f.get('latency_alert') == 'OrdersLatencyHigh' and f.get('error_alert') == 'OrdersErrorBudgetBurn'
    assert 'inventory' in str(f.get('where_the_time_went') or '').lower(), 'name the signal that pointed at inventory'
