#!/usr/bin/env python3
"""Local reproduction for incident-event-schema-semantic-break (Part 7B, P7B.5).

A parcel carrier publishes `ParcelDelivered` events in Avro. The field `delay` (type long) has
always meant "seconds after the end of the promised delivery window, 0 if on time". Producer
delivery-tracking 4.2.0 starts writing it in milliseconds, with the schema unchanged. The
consumer sla-ledger reads `delay` as seconds and books an SLA credit per late parcel:
  delay > 900 s (15 min grace)  -> 2.00 EUR
  delay > 14,400 s (4 h)        -> 5.00 EUR
  delay > 86,400 s (24 h)       -> 10.00 EUR
It upserts one credit row per parcel (idempotent) and adds the credit to a per-merchant daily
aggregate (not idempotent).

The script shows, with fastavro when it is importable (JSON otherwise):
  1. compatibility passes: the 4.1.3 and 4.2.0 producers use byte-identical schemas (same
     canonical form and CRC-64-AVRO fingerprint, so a registry returns the same schema id and
     registers no new version), and Avro schema resolution succeeds between v4, v5 and the
     fixed v6 in both directions;
  2. every event of both producer versions deserializes, 0 errors;
  3. the downstream aggregates come out wrong;
  4. a naive replay double-applies (and a consumer switched to milliseconds is wrong the other
     way), while an idempotent replay corrects them and gives the same result when run twice.
It also shows the attribution problem: events from the rolling deploy carry no version header,
and their unit can be inferred from the magnitude only for part of them.

Run:  python -I semantic_break_repro.py   (Python 3.10+; fastavro optional)
All data is fictional. The output is deterministic.
"""

import io
import json
import platform
import sys

try:
    import fastavro
    from fastavro import parse_schema, schemaless_reader, schemaless_writer
    from fastavro.schema import fingerprint, to_parsing_canonical_form
except ImportError:  # documented fallback: JSON only
    fastavro = None

GRACE_S = 900
TIERS = [(86_400, 1000), (14_400, 500), (GRACE_S, 200)]  # (threshold in s, credit in cents)
PLAUSIBLE_MAX_S = 604_800  # parcels later than 7 days are declared lost and leave this flow


def header(text):
    print()
    print('== ' + text)


def credit_cents(delay_s):
    for threshold, cents in TIERS:
        if delay_s > threshold:
            return cents
    return 0


# --------------------------------------------------------------------------------------------
# Schemas. v4: before scan_source. v5: scan_source added with a default (registered 15 days
# before the incident, BACKWARD_TRANSITIVE). Both producer versions 4.1.3 and 4.2.0 use v5.
# v6 (the fix): delay keeps seconds; delay_ms is a new optional field; units are documented.
# --------------------------------------------------------------------------------------------

def record(fields):
    return {'type': 'record', 'name': 'ParcelDelivered', 'namespace': 'carrier.tracking', 'fields': fields}


F_PARCEL = {'name': 'parcel_id', 'type': 'string'}
F_MERCHANT = {'name': 'merchant_id', 'type': 'string'}
F_AT = {'name': 'delivered_at', 'type': {'type': 'long', 'logicalType': 'timestamp-millis'}}
F_DELAY = {'name': 'delay', 'type': 'long', 'doc': 'Delay after the end of the delivery window'}
F_SOURCE = {'name': 'scan_source', 'type': 'string', 'default': 'handheld'}
F_DELAY_V6 = {'name': 'delay', 'type': 'long', 'doc': 'Seconds after the end of the delivery window; 0 if on time'}
F_DELAY_MS = {
    'name': 'delay_ms',
    'type': ['null', 'long'],
    'default': None,
    'doc': 'Milliseconds after the end of the delivery window; null from producers before 4.2.1',
}

SCHEMA_V4 = record([F_PARCEL, F_MERCHANT, F_AT, F_DELAY])
SCHEMA_V5_413 = record([F_PARCEL, F_MERCHANT, F_AT, F_DELAY, F_SOURCE])  # as built by 4.1.3
SCHEMA_V5_420 = json.loads(json.dumps(SCHEMA_V5_413))  # as built by 4.2.0: the same text
SCHEMA_V6 = record([F_PARCEL, F_MERCHANT, F_AT, F_DELAY_V6, F_SOURCE, F_DELAY_MS])

# --------------------------------------------------------------------------------------------
# Events. Times are minutes after 12:00 on the day of the deploy. The rolling deploy of 4.2.0
# runs from 13:02 to 13:41 (minutes 62 to 101); before it every pod runs 4.1.3, after it every
# pod runs 4.2.0. Inside the window each event comes from one of six pods, unknown to the
# consumer. `real_ms` is the true delay, known only to the independent source (booking-db
# window_end and scan-db delivered_at).
# --------------------------------------------------------------------------------------------

WINDOW = (62, 101)
#          parcel   merchant minute  real delay in ms  pod version (hidden)
PARCELS = [
    ('p-01', 'm-1', 20, 0, '4.1.3'),
    ('p-02', 'm-1', 31, 412_000, '4.1.3'),  # 6 min 52 s late: inside the grace
    ('p-03', 'm-2', 40, 2_710_000, '4.1.3'),  # 45 min late
    ('p-04', 'm-3', 52, 19_800_000, '4.1.3'),  # 5 h 30 min late
    ('p-05', 'm-2', 58, 95_000_000, '4.1.3'),  # 26 h 23 min late
    ('p-06', 'm-1', 64, 1_250_000, '4.1.3'),  # window: old pod, 20 min 50 s late
    ('p-07', 'm-3', 70, 7_420_000, '4.2.0'),  # window: new pod, 2 h 3 min late
    ('p-08', 'm-2', 77, 388_000, '4.2.0'),  # window: new pod, 6 min 28 s late
    ('p-09', 'm-1', 85, 0, '4.2.0'),  # window: new pod, on time
    ('p-10', 'm-3', 93, 300_000, '4.1.3'),  # window: old pod, 5 min late
    ('p-11', 'm-2', 99, 51_000, '4.2.0'),  # window: new pod, 51 s late
    ('p-12', 'm-1', 110, 3_605_000, '4.2.0'),
    ('p-13', 'm-2', 118, 640_000, '4.2.0'),  # inside the grace
    ('p-14', 'm-3', 126, 0, '4.2.0'),
    ('p-15', 'm-1', 133, 16_900_000, '4.2.0'),
    ('p-16', 'm-2', 141, 1_020_000, '4.2.0'),
]


def produced_value(real_ms, version):
    """What the producer writes into `delay`. 4.1.3: Duration.getSeconds(); 4.2.0: toMillis()."""
    return real_ms if version == '4.2.0' else real_ms // 1000


def events():
    out = []
    for i, (pid, merchant, minute, real_ms, version) in enumerate(PARCELS):
        out.append(
            {
                'offset': i,
                'minute': minute,
                'event': {
                    'parcel_id': pid,
                    'merchant_id': merchant,
                    'delivered_at': 1_796_817_600_000 + minute * 60_000,  # 2026-12-09 12:00 UTC + minute
                    'delay': produced_value(real_ms, version),
                    'scan_source': 'handheld',
                },
                'headers': {'traceparent': '00-%032x-%016x-01' % (i + 1, i + 1)},  # no version header
                'version': version,  # hidden: not on the record
                'real_ms': real_ms,  # hidden: only the independent source knows it
            }
        )
    return out


# --------------------------------------------------------------------------------------------
# Serialization
# --------------------------------------------------------------------------------------------

def avro_encode(schema, event):
    buf = io.BytesIO()
    schemaless_writer(buf, parse_schema(schema), event)
    return buf.getvalue()


def avro_decode(data, writer, reader):
    return schemaless_reader(io.BytesIO(data), parse_schema(writer), parse_schema(reader))


def encode_all(evs):
    if fastavro:
        return [avro_encode(SCHEMA_V5_420 if e['version'] == '4.2.0' else SCHEMA_V5_413, e['event']) for e in evs]
    return [json.dumps(e['event'], sort_keys=True).encode() for e in evs]


def decode_all(blobs):
    if fastavro:
        return [avro_decode(b, SCHEMA_V5_413, SCHEMA_V5_413) for b in blobs]  # one schema id for all
    return [json.loads(b) for b in blobs]


# --------------------------------------------------------------------------------------------
# 1. Compatibility
# --------------------------------------------------------------------------------------------

def run_compatibility(evs):
    if not fastavro:
        header('1. Compatibility: skipped (fastavro is not importable; JSON has no schema to compare)')
        return
    header('1. Compatibility (fastavro %s, Python %s)' % (fastavro.__version__, platform.python_version()))
    fp413 = fingerprint(to_parsing_canonical_form(parse_schema(SCHEMA_V5_413)), 'CRC-64-AVRO')
    fp420 = fingerprint(to_parsing_canonical_form(parse_schema(SCHEMA_V5_420)), 'CRC-64-AVRO')
    print('schema of producer 4.1.3, CRC-64-AVRO fingerprint:', fp413)
    print('schema of producer 4.2.0, CRC-64-AVRO fingerprint:', fp420)
    print('identical canonical form:', to_parsing_canonical_form(parse_schema(SCHEMA_V5_413)) == to_parsing_canonical_form(parse_schema(SCHEMA_V5_420)))
    pairs = [
        ('writer v4, reader v5 (backward)', SCHEMA_V4, SCHEMA_V5_413),
        ('writer v5, reader v4 (forward)', SCHEMA_V5_413, SCHEMA_V4),
        ('writer v5, reader v6 (backward)', SCHEMA_V5_413, SCHEMA_V6),
        ('writer v6, reader v5 (forward)', SCHEMA_V6, SCHEMA_V5_413),
        ('writer v4, reader v6 (backward, transitive)', SCHEMA_V4, SCHEMA_V6),
    ]
    for label, writer, reader in pairs:
        ok = 0
        for e in evs:
            ev = dict(e['event'])
            if writer is SCHEMA_V4:
                ev.pop('scan_source')
            if writer is SCHEMA_V6:
                ev['delay_ms'] = None
            try:
                avro_decode(avro_encode(writer, ev), writer, reader)
                ok += 1
            except Exception as exc:  # report the library's own error text
                print('%-46s -> %s: %s' % (label, type(exc).__name__, exc))
                break
        else:
            print('%-46s -> resolved %d of %d events' % (label, ok, len(evs)))
    sample = dict(evs[0]['event'])
    sample.pop('scan_source')
    print('example, v4 event read with v6:', avro_decode(avro_encode(SCHEMA_V4, sample), SCHEMA_V4, SCHEMA_V6))


# --------------------------------------------------------------------------------------------
# 2. Both producer versions deserialize
# --------------------------------------------------------------------------------------------

def run_deserialize(evs, decoded):
    fmt = 'Avro, reader schema v5' if fastavro else 'JSON'
    header('2. Deserialization (%s)' % fmt)
    by_version = {'4.1.3': 0, '4.2.0': 0}
    for e in evs:
        by_version[e['version']] += 1
    print('decoded %d of %d events, 0 errors (%d written by 4.1.3, %d by 4.2.0)' % (len(decoded), len(evs), by_version['4.1.3'], by_version['4.2.0']))
    print('  offset  minute  parcel  delay (as written)  header keys')
    for e, d in zip(evs, decoded):
        hh, mm = divmod(12 * 60 + e['minute'], 60)
        print('  %6d  %02d:%02d   %-6s  %18d  %s' % (e['offset'], hh, mm, d['parcel_id'], d['delay'], ','.join(sorted(e['headers']))))


# --------------------------------------------------------------------------------------------
# The ledger: per-parcel credit rows (upsert) and per-merchant aggregates.
# --------------------------------------------------------------------------------------------

class Ledger:
    def __init__(self):
        self.rows = {}  # parcel_id -> (merchant, credit cents): upsert, idempotent
        self.aggregate = {}  # merchant -> cents: incremented by the live handler

    def live_apply(self, merchant, parcel, delay_s):
        """The live handler of sla-ledger: upsert the row, then total = total + credit."""
        c = credit_cents(delay_s)
        self.rows[parcel] = (merchant, c)
        self.aggregate[merchant] = self.aggregate.get(merchant, 0) + c

    def idempotent_apply(self, merchant, parcel, delay_s):
        """Replay mode: upsert the row only; aggregates are recomputed from rows afterwards."""
        self.rows[parcel] = (merchant, credit_cents(delay_s))

    def recompute(self):
        self.aggregate = {}
        for merchant, c in self.rows.values():
            self.aggregate[merchant] = self.aggregate.get(merchant, 0) + c

    def total(self):
        return sum(self.aggregate.values())

    def rows_total(self):
        return sum(c for _, c in self.rows.values())


def eur(cents):
    return '%.2f EUR' % (cents / 100)


def fmt_aggs(aggs):
    return ', '.join('%s %s' % (m, eur(aggs.get(m, 0))) for m in ('m-1', 'm-2', 'm-3'))


def true_ledger(evs):
    led = Ledger()
    for e in evs:
        led.live_apply(e['event']['merchant_id'], e['event']['parcel_id'], e['real_ms'] // 1000)
    return led


# --------------------------------------------------------------------------------------------
# Attribution: which events did the new producer write? No version header on the record.
# --------------------------------------------------------------------------------------------

def classify(e, decoded_delay):
    minute = e['minute']
    if minute < WINDOW[0]:
        return 'seconds', 'before the deploy window'
    if minute >= WINDOW[1]:
        return 'ms', 'after the deploy window'
    if decoded_delay == 0:
        return 'either', 'value 0: the unit does not matter'
    if decoded_delay > PLAUSIBLE_MAX_S:
        return 'ms', 'in the window, value above 604800: only plausible as ms'
    return 'unknown', 'in the window, value plausible in both units'


def run_attribution(evs, decoded):
    header('Attribution: deploy window 13:02 to 13:41, no version header on any record')
    unknown = []
    for e, d in zip(evs, decoded):
        if WINDOW[0] <= e['minute'] < WINDOW[1]:
            unit, why = classify(e, d['delay'])
            print('  %-5s delay=%-9d -> %-7s (%s)' % (d['parcel_id'], d['delay'], unit, why))
            if unit == 'unknown':
                unknown.append(e)
    print('in the window: %d events, %d unknown without an independent source' % (sum(WINDOW[0] <= e['minute'] < WINDOW[1] for e in evs), len(unknown)))
    print('independent source (booking-db window_end, scan-db delivered_at) for the unknown ones:')
    for e in unknown:
        written = e['event']['delay']
        real_s = e['real_ms'] // 1000
        unit = 'seconds' if written == real_s else 'ms'
        print('  %-5s written %-7d true delay %d s -> written in %s' % (e['event']['parcel_id'], written, real_s, unit))
    return {e['event']['parcel_id']: e['real_ms'] // 1000 for e in unknown}


def delay_seconds(e, decoded_delay, overrides):
    unit, _ = classify(e, decoded_delay)
    if unit == 'unknown':
        return overrides[e['event']['parcel_id']]
    return decoded_delay // 1000 if unit == 'ms' else decoded_delay


# --------------------------------------------------------------------------------------------
# 3 and 4. Aggregates, naive replays, idempotent replay
# --------------------------------------------------------------------------------------------

def run_ledger(evs, decoded, overrides):
    truth = true_ledger(evs)
    header('3. Downstream aggregates after the semantic break (consumer reads delay as seconds)')
    live = Ledger()
    for e, d in zip(evs, decoded):
        live.live_apply(d['merchant_id'], d['parcel_id'], d['delay'])
    print('live ledger:   %s | total %s' % (fmt_aggs(live.aggregate), eur(live.total())))
    print('true credits:  %s | total %s' % (fmt_aggs(truth.aggregate), eur(truth.total())))
    over = [d['parcel_id'] for e, d in zip(evs, decoded) if credit_cents(d['delay']) != credit_cents(e['real_ms'] // 1000)]
    print('parcels with a wrong credit: %d of %d (%s)' % (len(over), len(evs), ' '.join(over)))

    header('4a. Naive replay: correct unit logic, live handler (total = total + credit), from offset 0')
    naive = Ledger()
    naive.rows, naive.aggregate = dict(live.rows), dict(live.aggregate)
    for e, d in zip(evs, decoded):
        naive.live_apply(d['merchant_id'], d['parcel_id'], delay_seconds(e, d['delay'], overrides))
    print('aggregates:    %s | total %s' % (fmt_aggs(naive.aggregate), eur(naive.total())))
    print('rows:          total %s (rows were upserted, so they are right)' % eur(naive.rows_total()))
    print('aggregate minus true total: %s = the live (wrong) total applied a second time' % eur(naive.total() - truth.total()))

    header('4b. Naive replay: consumer switched to milliseconds for every event, from offset 0')
    ms_all = Ledger()
    for e, d in zip(evs, decoded):
        ms_all.idempotent_apply(d['merchant_id'], d['parcel_id'], d['delay'] // 1000)
    ms_all.recompute()
    print('aggregates:    %s | total %s' % (fmt_aggs(ms_all.aggregate), eur(ms_all.total())))
    lost = [e['event']['parcel_id'] for e in evs if e['version'] == '4.1.3' and credit_cents(e['real_ms'] // 1000) > 0]
    print('late parcels written in seconds that lose their credit: %s' % ' '.join(lost))

    header('4c. Idempotent replay: unit per event (window, magnitude, independent source), upsert rows, recompute aggregates')
    fixed = Ledger()
    fixed.rows, fixed.aggregate = dict(live.rows), dict(live.aggregate)
    for run in (1, 2):
        for e, d in zip(evs, decoded):
            fixed.idempotent_apply(d['merchant_id'], d['parcel_id'], delay_seconds(e, d['delay'], overrides))
        fixed.recompute()
        print('after replay run %d: %s | total %s | equals true credits: %s' % (run, fmt_aggs(fixed.aggregate), eur(fixed.total()), fixed.aggregate == truth.aggregate))


if __name__ == '__main__':
    print('Python', sys.version.split()[0], 'on', platform.system(), platform.release())
    print('fastavro', fastavro.__version__ if fastavro else 'not importable: JSON only')
    evs = events()
    blobs = encode_all(evs)
    decoded = decode_all(blobs)
    run_compatibility(evs)
    run_deserialize(evs, decoded)
    overrides = run_attribution(evs, decoded)
    run_ledger(evs, decoded, overrides)
