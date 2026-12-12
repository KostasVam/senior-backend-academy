# Schema evolution experiment (Part 7B, P7B.1)

Source: [`schema-evolution/schema_evolution.py`](schema-evolution/schema_evolution.py). Used by the lesson
`messaging-schema-evolution` (diagram `resolution-table`, worked example `worked-replay` and the
explanation of semantic compatibility) and by the question `kafka-operations-009`.

## Question

1. With JSON and with Avro schema resolution, which schema changes let a new reader read old events
   (backward) and an old reader read new events (forward)?
2. Can every event deserialize without error while a business total computed from them is wrong?

## Program

- Representative fictional `OrderPlaced` events. v1: `order_id`, `amount` (int, cents), `currency`.
- Schema variants: `v2` adds `channel` with default `"web"`; `v2-nodefault` adds `channel` without a
  default; `v2-dropcur` removes `currency`; `v2-long` promotes `amount` from `int` to `long`.
- JSON: a tolerant reader (ignores unknown keys, `d.get('channel', 'web')`) and a strict reader
  (`d['channel']`).
- Avro: `fastavro.schemaless_writer` with the writer schema, `fastavro.schemaless_reader` with the
  writer schema and a reader schema, so fastavro applies Avro schema resolution. One extra case decodes
  bytes with the wrong writer schema.
- Semantic break: a v3 producer keeps schema v2 byte for byte but writes `amount` in micros (millionths
  of a euro). The log holds 2 v1 events, 1 v2 event and 2 v3 events. A consumer sums `amount` as cents.
- No schema registry was run. The Confluent compatibility checker was not exercised; the rows below
  show what Avro resolution itself does, which is what the registry's modes are defined against.

## Environment

- Windows 11 Pro 10.0.22000; CPython 3.11.2 (`platform.release()` prints `10`).
- `fastavro` 1.14.0, installed with pip into a temporary venv outside the repository. It installed
  without errors, so the Avro part was run. The repository has no dependency on fastavro.
- Run on 2026-12-12.

## Commands

```bash
python -m venv "$SCRATCH/avro-venv"
"$SCRATCH/avro-venv/Scripts/python" -m pip install fastavro      # fastavro 1.14.0
cd docs/verification/part7b/schema-evolution
"$SCRATCH/avro-venv/Scripts/python" -I schema_evolution.py      # JSON + Avro
python -I schema_evolution.py                                     # system Python, no fastavro: JSON only
```

## Observed output (venv with fastavro)

```text
Python 3.11.2 on Windows 10

== JSON (json module, Python 3.11.2)
v1 bytes: {"amount": 1250, "currency": "EUR", "order_id": "o-1"}
v2 bytes: {"amount": 4000, "channel": "app", "currency": "EUR", "order_id": "o-3"}
new reader, old event  -> {'order_id': 'o-1', 'amount': 1250, 'currency': 'EUR', 'channel': 'web'}
old reader, new event  -> {'order_id': 'o-3', 'amount': 4000, 'currency': 'EUR'}
strict new reader, old event -> KeyError 'channel'

== Avro (fastavro 1.14.0, Python 3.11.2)
v1 event encoded: 10 bytes 066f2d31c41306455552
v2 event encoded: 14 bytes 066f2d33c03e0645555206617070
reader v2, writer v1 (backward)                -> {'order_id': 'o-1', 'amount': 1250, 'currency': 'EUR', 'channel': 'web'}
reader v1, writer v2 (forward)                 -> {'order_id': 'o-3', 'amount': 4000, 'currency': 'EUR'}
reader v2-nodefault, writer v1                 -> SchemaResolutionError: No default value for field channel in shop.OrderPlaced
reader v1, writer v2-nodefault                 -> {'order_id': 'o-3', 'amount': 4000, 'currency': 'EUR'}
reader v1, writer v2-dropcur                   -> SchemaResolutionError: No default value for field currency in shop.OrderPlaced
reader v2-dropcur, writer v1                   -> {'order_id': 'o-1', 'amount': 1250, 'channel': 'web'}
reader v2-long, writer v1 (int -> long)        -> {'order_id': 'o-1', 'amount': 1250, 'currency': 'EUR'}
reader v1, writer v2-long (long -> int)        -> SchemaResolutionError: Schema mismatch: long is not int
v2-dropcur bytes decoded as if writer were v1  -> {'order_id': 'o-3', 'amount': 4000, 'currency': 'app'}

== Semantic break: amount changes from cents to micros, schema unchanged
Avro: decoded 5 of 5 events with reader v2, 0 errors
JSON: decoded 5 of 5 events with the new reader, 0 errors
consumer total (assumes cents): 32506240 cents = 325062.40 EUR
true total:                     9490 cents = 94.90 EUR
consumer upgraded to micros, replaying from offset 0: 32.506240 EUR
```

The run with the system Python (no fastavro) printed the same JSON and semantic sections, with
`== Avro skipped: fastavro is not importable in this interpreter` in place of the Avro section and
without the `Avro: decoded` line.

## Findings

| Change                          | New reader, old data (backward) | Old reader, new data (forward) |
| ------------------------------- | ------------------------------- | ------------------------------ |
| Add field with default          | reads, default `web` filled in  | reads, new field ignored       |
| Add field without default       | `SchemaResolutionError`         | reads, new field ignored       |
| Remove field old reader needs   | reads                           | `SchemaResolutionError`        |
| Promote `int` to `long`         | reads                           | `SchemaResolutionError`        |
| Same schema, `amount` in micros | reads, total wrong              | reads, total wrong             |

1. These rows match the Avro specification's resolution rules: a writer field missing from the reader
   is ignored, a reader field missing from the writer takes the reader's default or is an error, and
   `int` is promotable to `long` but not the reverse.
2. Avro binary has no field names or tags. Decoding with the wrong writer schema was not detected: the
   `channel` value `app` was returned as `currency`. Correct resolution depends on knowing the exact
   writer schema (in Kafka usually through a registry schema id in each message).
3. JSON is tolerant only if the reader is written to be: the strict reader raised `KeyError` on an old
   event that the tolerant reader handled.
4. The semantic break passes every representation check: 5 of 5 events decode with both formats, yet
   the consumer reports 325,062.40 EUR instead of 94.90 EUR. Replaying the whole topic through a
   consumer that was updated to micros gives 32.506240 EUR, wrong in the other direction, because the
   historical events are still in cents.

## Limits

- One machine, one fastavro version. Other Avro libraries implement the same specification but their
  error texts differ.
- No Kafka broker and no schema registry were used. Retention, offset resets and registry modes in the
  lesson are taken from the Kafka 4.2 and Confluent documentation, not from this run.
- Fictional data; the sizes of encoded events are for these values only.
