"""Schema evolution experiment (Part 7B, P7B.1).

Serializes a few representative order events with JSON and, when fastavro is importable, with
Avro (schemaless binary encoding plus writer/reader schema resolution). Then:

1. reads old events with the new reader (backward direction);
2. reads new events with the old reader (forward direction);
3. shows changes that break one direction (a field added without a default, a field removed
   that the old reader needs);
4. shows a semantic break: the `amount` field keeps its name and type but the producer starts
   writing micros instead of cents. Every event deserializes, and the business total is wrong.

Run:  python schema_evolution.py          (JSON only if fastavro is missing)
All data is fictional. The output is deterministic.
"""

import io
import json
import platform
import sys

try:
    import fastavro
    from fastavro import parse_schema, schemaless_reader, schemaless_writer
except ImportError:  # documented fallback: JSON only
    fastavro = None


def header(text):
    print()
    print('== ' + text)


# --------------------------------------------------------------------------------------------
# Events. v1 producer: amount in cents. v2 producer: adds `channel` (with a default).
# v3 producer: same schema as v2, but `amount` now holds micros (millionths of the currency
# unit). The schema text does not change at all.
# --------------------------------------------------------------------------------------------

V1_EVENTS = [
    {'order_id': 'o-1', 'amount': 1250, 'currency': 'EUR'},
    {'order_id': 'o-2', 'amount': 990, 'currency': 'EUR'},
]
V2_EVENTS = [
    {'order_id': 'o-3', 'amount': 4000, 'currency': 'EUR', 'channel': 'app'},
]
V3_EVENTS = [  # 25.00 EUR and 7.50 EUR, written in micros by the new producer
    {'order_id': 'o-4', 'amount': 25_000_000, 'currency': 'EUR', 'channel': 'web'},
    {'order_id': 'o-5', 'amount': 7_500_000, 'currency': 'EUR', 'channel': 'app'},
]
TRUE_TOTAL_CENTS = 1250 + 990 + 4000 + 2500 + 750


# --------------------------------------------------------------------------------------------
# JSON: a tolerant reader ignores unknown fields and fills missing ones with a default.
# --------------------------------------------------------------------------------------------

def json_old_reader(raw):
    """v1 consumer: knows order_id, amount (cents), currency. Ignores anything else."""
    d = json.loads(raw)
    return {'order_id': d['order_id'], 'amount': d['amount'], 'currency': d['currency']}


def json_new_reader(raw):
    """v2 consumer: also reads channel, defaulting to 'web' when it is missing."""
    d = json.loads(raw)
    return {'order_id': d['order_id'], 'amount': d['amount'], 'currency': d['currency'], 'channel': d.get('channel', 'web')}


def json_strict_new_reader(raw):
    """A v2 consumer written without a default: d['channel'] raises on old events."""
    d = json.loads(raw)
    return {'order_id': d['order_id'], 'amount': d['amount'], 'currency': d['currency'], 'channel': d['channel']}


def run_json():
    header('JSON (json module, Python %s)' % platform.python_version())
    old_bytes = [json.dumps(e, sort_keys=True) for e in V1_EVENTS]
    new_bytes = [json.dumps(e, sort_keys=True) for e in V2_EVENTS]
    print('v1 bytes:', old_bytes[0])
    print('v2 bytes:', new_bytes[0])
    print('new reader, old event  ->', json_new_reader(old_bytes[0]))
    print('old reader, new event  ->', json_old_reader(new_bytes[0]))
    try:
        json_strict_new_reader(old_bytes[0])
        print('strict new reader, old event -> ok')
    except KeyError as e:
        print('strict new reader, old event -> KeyError', e)


# --------------------------------------------------------------------------------------------
# Avro: binary data cannot be read without the writer's schema; the reader resolves the
# writer schema against its own schema (Avro specification, Schema Resolution).
# --------------------------------------------------------------------------------------------

def record(fields):
    return {'type': 'record', 'name': 'OrderPlaced', 'namespace': 'shop', 'fields': fields}


F_ID = {'name': 'order_id', 'type': 'string'}
F_AMOUNT_INT = {'name': 'amount', 'type': 'int', 'doc': 'cents'}
F_AMOUNT_LONG = {'name': 'amount', 'type': 'long', 'doc': 'cents'}
F_CUR = {'name': 'currency', 'type': 'string'}
F_CHANNEL_DEFAULT = {'name': 'channel', 'type': 'string', 'default': 'web'}
F_CHANNEL_NO_DEFAULT = {'name': 'channel', 'type': 'string'}

SCHEMAS = {
    'v1': record([F_ID, F_AMOUNT_INT, F_CUR]),
    # v2: channel added with a default.
    'v2': record([F_ID, F_AMOUNT_INT, F_CUR, F_CHANNEL_DEFAULT]),
    # v2-nodefault: channel added WITHOUT a default.
    'v2-nodefault': record([F_ID, F_AMOUNT_INT, F_CUR, F_CHANNEL_NO_DEFAULT]),
    # v2-dropcur: currency removed (it had no default in v1).
    'v2-dropcur': record([F_ID, F_AMOUNT_INT, F_CHANNEL_DEFAULT]),
    # v2-long: amount promoted from int to long (a promotion the specification allows).
    'v2-long': record([F_ID, F_AMOUNT_LONG, F_CUR]),
}


def avro_encode(schema_name, event):
    buf = io.BytesIO()
    schemaless_writer(buf, parse_schema(SCHEMAS[schema_name]), event)
    return buf.getvalue()


def avro_decode(data, writer_name, reader_name):
    return schemaless_reader(io.BytesIO(data), parse_schema(SCHEMAS[writer_name]), parse_schema(SCHEMAS[reader_name]))


def attempt(label, data, writer_name, reader_name):
    try:
        print('%-46s -> %s' % (label, avro_decode(data, writer_name, reader_name)))
    except Exception as e:  # report the library's own error text
        print('%-46s -> %s: %s' % (label, type(e).__name__, e))


def run_avro():
    header('Avro (fastavro %s, Python %s)' % (fastavro.__version__, platform.python_version()))
    v1 = avro_encode('v1', V1_EVENTS[0])
    v2 = avro_encode('v2', V2_EVENTS[0])
    print('v1 event encoded: %d bytes %s' % (len(v1), v1.hex()))
    print('v2 event encoded: %d bytes %s' % (len(v2), v2.hex()))
    attempt('reader v2, writer v1 (backward)', v1, 'v1', 'v2')
    attempt('reader v1, writer v2 (forward)', v2, 'v2', 'v1')
    attempt('reader v2-nodefault, writer v1', v1, 'v1', 'v2-nodefault')
    v2n = avro_encode('v2-nodefault', V2_EVENTS[0])
    attempt('reader v1, writer v2-nodefault', v2n, 'v2-nodefault', 'v1')
    v2d = avro_encode('v2-dropcur', {'order_id': 'o-3', 'amount': 4000, 'channel': 'app'})
    attempt('reader v1, writer v2-dropcur', v2d, 'v2-dropcur', 'v1')
    attempt('reader v2-dropcur, writer v1', v1, 'v1', 'v2-dropcur')
    v2l = avro_encode('v2-long', V1_EVENTS[0])
    attempt('reader v2-long, writer v1 (int -> long)', v1, 'v1', 'v2-long')
    attempt('reader v1, writer v2-long (long -> int)', v2l, 'v2-long', 'v1')
    # Avro binary carries no field names or tags: decoding with the wrong writer schema is
    # not detected. Here the v2-dropcur bytes are decoded as if v1 had written them.
    attempt('v2-dropcur bytes decoded as if writer were v1', v2d, 'v1', 'v1')


# --------------------------------------------------------------------------------------------
# The semantic break: same field, same type, new meaning.
# --------------------------------------------------------------------------------------------

def total_cents(events):
    return sum(e['amount'] for e in events)


def run_semantic():
    header('Semantic break: amount changes from cents to micros, schema unchanged')
    log = V1_EVENTS + V2_EVENTS + V3_EVENTS
    if fastavro:
        # The v3 producer still registers schema v2 (byte-for-byte the same schema).
        encoded = [('v1', avro_encode('v1', e)) for e in V1_EVENTS] + [('v2', avro_encode('v2', e)) for e in V2_EVENTS + V3_EVENTS]
        decoded = [avro_decode(b, w, 'v2') for w, b in encoded]
        print('Avro: decoded %d of %d events with reader v2, 0 errors' % (len(decoded), len(encoded)))
    else:
        decoded = [json_new_reader(json.dumps(e)) for e in log]
    decoded_json = [json_new_reader(json.dumps(e)) for e in log]
    print('JSON: decoded %d of %d events with the new reader, 0 errors' % (len(decoded_json), len(log)))
    print('consumer total (assumes cents): %d cents = %.2f EUR' % (total_cents(decoded), total_cents(decoded) / 100))
    print('true total:                     %d cents = %.2f EUR' % (TRUE_TOTAL_CENTS, TRUE_TOTAL_CENTS / 100))
    # A consumer upgraded to micros, replaying the whole topic from the beginning.
    micros_view = sum(e['amount'] for e in decoded) / 1_000_000
    print('consumer upgraded to micros, replaying from offset 0: %.6f EUR' % micros_view)


if __name__ == '__main__':
    print('Python', sys.version.split()[0], 'on', platform.system(), platform.release())
    run_json()
    if fastavro:
        run_avro()
    else:
        header('Avro skipped: fastavro is not importable in this interpreter')
    run_semantic()
