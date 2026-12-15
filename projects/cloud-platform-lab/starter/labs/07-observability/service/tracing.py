"""Minimal tracing, supplied: W3C trace context in and out, spans exported to an OpenTelemetry Collector as OTLP/HTTP
JSON (an encoding the OTLP specification defines). Standard library only, so that the lab's image stays small; in a
real service, use the OpenTelemetry SDK, which does this and much more (sampling, batching, retries, resources)."""
from __future__ import annotations

import contextvars
import json
import os
import queue
import re
import secrets
import threading
import time
import urllib.request
from contextlib import contextmanager

SERVICE = os.environ.get('SERVICE_NAME', 'orders')
ENDPOINT = os.environ.get('OTEL_EXPORTER_OTLP_ENDPOINT', '')  # for example http://collector:4318
TRACEPARENT = re.compile(r'^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$')

current = contextvars.ContextVar('current_span', default=None)
_outbox: queue.Queue = queue.Queue(maxsize=10_000)


class Span:
    def __init__(self, name: str, kind: int, trace_id: str, parent_id: str | None):
        self.name, self.kind, self.trace_id, self.parent_id = name, kind, trace_id, parent_id
        self.span_id = secrets.token_hex(8)
        self.start = time.time_ns()
        self.attributes: dict[str, object] = {}
        self.error = False

    def set(self, key: str, value: object) -> None:
        self.attributes[key] = value

    def traceparent(self) -> str:
        return f'00-{self.trace_id}-{self.span_id}-01'


@contextmanager
def span(name: str, *, kind: int = 1, traceparent: str | None = None):
    """kind: 1 internal, 2 server, 3 client. A server span continues the caller's trace when given its traceparent."""
    parent = current.get()
    m = TRACEPARENT.match(traceparent or '')
    if parent is not None:
        trace_id, parent_id = parent.trace_id, parent.span_id
    elif m and m.group(1) != '0' * 32:
        trace_id, parent_id = m.group(1), m.group(2)
    else:
        trace_id, parent_id = secrets.token_hex(16), None
    s = Span(name, kind, trace_id, parent_id)
    token = current.set(s)
    try:
        yield s
    except Exception:
        s.error = True
        raise
    finally:
        current.reset(token)
        end = time.time_ns()
        try:
            _outbox.put_nowait((s, end))
        except queue.Full:
            pass  # drop rather than block requests; the SDK's batch processor behaves the same way


def _value(v: object) -> dict:
    if isinstance(v, bool):
        return {'boolValue': v}
    if isinstance(v, int):
        return {'intValue': str(v)}
    if isinstance(v, float):
        return {'doubleValue': v}
    return {'stringValue': str(v)}


def _encode(batch: list) -> bytes:
    spans = [{
        'traceId': s.trace_id, 'spanId': s.span_id, **({'parentSpanId': s.parent_id} if s.parent_id else {}),
        'name': s.name, 'kind': s.kind, 'startTimeUnixNano': str(s.start), 'endTimeUnixNano': str(end),
        'attributes': [{'key': k, 'value': _value(v)} for k, v in s.attributes.items()],
        'status': {'code': 2 if s.error else 1},
    } for s, end in batch]
    return json.dumps({'resourceSpans': [{
        'resource': {'attributes': [{'key': 'service.name', 'value': {'stringValue': SERVICE}}]},
        'scopeSpans': [{'scope': {'name': 'sba-lab-tracing'}, 'spans': spans}],
    }]}).encode()


def _export_loop() -> None:
    while True:
        batch = [_outbox.get()]
        deadline = time.monotonic() + 1.0
        while len(batch) < 256 and time.monotonic() < deadline:
            try:
                batch.append(_outbox.get(timeout=max(0.0, deadline - time.monotonic())))
            except queue.Empty:
                break
        if not ENDPOINT:
            continue
        req = urllib.request.Request(f'{ENDPOINT}/v1/traces', data=_encode(batch), method='POST',
                                     headers={'Content-Type': 'application/json'})
        try:
            urllib.request.urlopen(req, timeout=5).close()
        except OSError:
            pass  # telemetry must never take the service down


threading.Thread(target=_export_loop, daemon=True, name='otlp-exporter').start()
