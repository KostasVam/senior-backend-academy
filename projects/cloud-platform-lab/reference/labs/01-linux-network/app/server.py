"""A tiny synthetic orders API for the network lab. Standard library only; no real data."""
import json
import os
import signal
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get('PORT', '8080'))
REPORT_DELAY_MS = int(os.environ.get('REPORT_DELAY_MS', '50'))
ORDERS = [{'id': i, 'sku': f'SKU-{i:04d}', 'quantity': i % 5 + 1} for i in range(1, 21)]


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: object) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:  # noqa: N802
        if self.path == '/health':
            self._send(200, {'status': 'ok'})
        elif self.path == '/orders':
            self._send(200, ORDERS)
        elif self.path == '/report':
            time.sleep(REPORT_DELAY_MS / 1000)
            self._send(200, {'orders': len(ORDERS), 'units': sum(o['quantity'] for o in ORDERS)})
        else:
            self._send(404, {'error': 'not found'})

    def log_message(self, fmt: str, *args: object) -> None:
        sys.stdout.write(json.dumps({'msg': fmt % args, 'client': self.client_address[0]}) + '\n')
        sys.stdout.flush()


def main() -> None:
    server = ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    signal.signal(signal.SIGTERM, lambda *_: (server.shutdown(), sys.exit(0)))
    print(json.dumps({'msg': f'listening on {PORT}', 'report_delay_ms': REPORT_DELAY_MS}), flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
