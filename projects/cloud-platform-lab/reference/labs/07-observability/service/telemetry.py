"""The service's metrics and logs. This file is yours (lab 7): app.py calls these functions; decide what they record.

Metrics are exposed in the Prometheus text format at /metrics (prometheus-client). Logs are JSON lines on stdout,
which Docker collects. Spans are created and exported by tracing.py (supplied).
"""
from __future__ import annotations

import json
import sys
import time

from prometheus_client import CONTENT_TYPE_LATEST, CollectorRegistry, Counter, Gauge, Histogram, generate_latest

import tracing

# The route for requests no route matched (404s): one label value for all of them, never the raw path.
UNMATCHED = 'unmatched'

REGISTRY = CollectorRegistry()

# Buckets chosen around what the service is expected to do: most requests well under 100 ms, the SLO threshold
# at 250 ms, and enough resolution above it to see a slow dependency.
BUCKETS = (0.005, 0.01, 0.025, 0.05, 0.1, 0.15, 0.25, 0.4, 0.6, 1.0, 2.5)

REQUEST_SECONDS = Histogram(
    'orders_request_duration_seconds', 'Time to answer an HTTP request.',
    # route is the template (/orders/{id}), never the path: a label value per order id would create a new time
    # series for every order, and Prometheus' memory and queries grow with every one of them.
    ['route', 'method', 'code'], buckets=BUCKETS, registry=REGISTRY)
INFLIGHT = Gauge('orders_inflight_requests', 'Requests being handled now.', registry=REGISTRY)
DEPENDENCY_SECONDS = Histogram(
    'orders_dependency_duration_seconds', 'Time spent calling a dependency.',
    ['dependency', 'outcome'], buckets=BUCKETS, registry=REGISTRY)
DEPENDENCY_ERRORS = Counter('orders_dependency_errors_total', 'Failed dependency calls.', ['dependency'],
                            registry=REGISTRY)


def request_started() -> None:
    INFLIGHT.inc()


def request_finished(*, route: str, path: str, method: str, status: int, seconds: float) -> None:
    INFLIGHT.dec()
    REQUEST_SECONDS.labels(route=route, method=method, code=str(status)).observe(seconds)


def dependency_finished(dependency: str, outcome: str, seconds: float) -> None:
    DEPENDENCY_SECONDS.labels(dependency=dependency, outcome=outcome).observe(seconds)
    if outcome != 'ok':
        DEPENDENCY_ERRORS.labels(dependency=dependency).inc()


def metrics_page() -> tuple[bytes, str]:
    return generate_latest(REGISTRY), CONTENT_TYPE_LATEST


def log(message: str, level: str = 'info', **fields: object) -> None:
    """One JSON line per event. Inside a request, the trace and span ids tie the line to its trace."""
    entry = {'ts': time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime()), 'level': level, 'service': tracing.SERVICE,
             'msg': message, **fields}
    span = tracing.current.get()
    if span is not None:
        entry['trace_id'] = span.trace_id
        entry['span_id'] = span.span_id
    print(json.dumps(entry), file=sys.stdout, flush=True)
