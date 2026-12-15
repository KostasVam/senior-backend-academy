"""The orders service and its inventory dependency (one image, two roles), with synthetic data. Supplied: change
telemetry.py, not this file. Orders calls inventory for every order, through a proxy that the lab can slow down."""
from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from time import perf_counter

import telemetry
import tracing

ROLE = os.environ.get('ROLE', 'orders')
INVENTORY = os.environ.get('INVENTORY_URL', 'http://inventory:8080')
ORDER = re.compile(r'^/orders/(\d{1,9})$')
STOCK = re.compile(r'^/stock/(SKU-\d{4})$')


def customer_email(order_id: int) -> str:
    return f'customer{order_id % 997}@example.invalid'  # synthetic, yet still personal data in a real system


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def reply(self, status: int, body: object, content_type: str = 'application/json') -> None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):  # noqa: N802
        if self.path == '/metrics':
            data, content_type = telemetry.metrics_page()
            return self.reply(200, data, content_type)
        if self.path == '/health':
            return self.reply(200, {'status': 'ok'})
        started = perf_counter()
        status, route = 500, telemetry.UNMATCHED
        telemetry.request_started()
        with tracing.span(f'GET {self.path}', kind=2, traceparent=self.headers.get('traceparent')) as s:
            try:
                status, route, body = self.route()
                s.set('http.request.method', 'GET')
                s.set('http.route', route)
                s.set('http.response.status_code', status)
                self.reply(status, body)
            finally:
                seconds = perf_counter() - started
                telemetry.request_finished(route=route, path=self.path, method='GET', status=status, seconds=seconds)
                telemetry.log('request', method='GET', path=self.path, status=status,
                              duration_ms=round(seconds * 1000, 1))

    def route(self) -> tuple[int, str, object]:
        if ROLE == 'inventory':
            m = STOCK.match(self.path)
            if not m:
                return 404, telemetry.UNMATCHED, {'error': 'not found'}
            return 200, '/stock/{sku}', {'sku': m.group(1), 'available': int(m.group(1)[-2:]) + 5}
        m = ORDER.match(self.path)
        if not m:
            return 404, telemetry.UNMATCHED, {'error': 'not found'}
        order_id = int(m.group(1))
        sku = f'SKU-{order_id % 10000:04d}'
        tracing.current.get().set('customer.email', customer_email(order_id))
        try:
            stock = self.inventory(sku)
        except (OSError, ValueError) as e:
            telemetry.log('inventory unavailable', level='error', sku=sku, error=type(e).__name__)
            return 502, '/orders/{id}', {'error': 'inventory unavailable'}
        return 200, '/orders/{id}', {'id': order_id, 'sku': sku, 'available': stock['available']}

    def inventory(self, sku: str) -> dict:
        with tracing.span(f'GET /stock/{{sku}}', kind=3) as s:
            s.set('peer.service', 'inventory')
            started = perf_counter()
            outcome = 'error'
            try:
                req = urllib.request.Request(f'{INVENTORY}/stock/{sku}', headers={'traceparent': s.traceparent()})
                with urllib.request.urlopen(req, timeout=1.0) as r:
                    data = json.loads(r.read())
                outcome = 'ok'
                return data
            finally:
                telemetry.dependency_finished('inventory', outcome, perf_counter() - started)

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    telemetry.log('starting', role=ROLE)
    ThreadingHTTPServer(('0.0.0.0', 8080), Handler).serve_forever()
