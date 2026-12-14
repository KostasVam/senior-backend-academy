"""The orders service used by the pipeline lab: a tiny HTTP API with synthetic data. Standard library only."""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = os.environ.get('APP_VERSION', 'dev')
ORDERS = [{'id': i, 'sku': f'SKU-{i:04d}', 'quantity': i % 5 + 1} for i in range(1, 11)]


def total_units(orders):
    return sum(o['quantity'] for o in orders)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        routes = {'/health': {'status': 'ok'}, '/version': {'version': VERSION},
                  '/orders': ORDERS, '/summary': {'orders': len(ORDERS), 'units': total_units(ORDERS)}}
        body = routes.get(self.path)
        data = json.dumps(body if body is not None else {'error': 'not found'}).encode()
        self.send_response(200 if body is not None else 404)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', int(os.environ.get('PORT', '8080'))), Handler).serve_forever()
