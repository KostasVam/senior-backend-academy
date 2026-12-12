# Semantic schema break: local reproduction (Part 7B, P7B.5)

Used by `incident-event-schema-semantic-break` (exhibits `local-repro` and `reset-semantics`, both labelled
observed). The production-scale numbers of the incident are synthetic but consistent and come from
[`../incident-event-schema-semantic-break-consistency.py`](../incident-event-schema-semantic-break-consistency.py)
(output: [`../incident-event-schema-semantic-break-consistency.out.txt`](../incident-event-schema-semantic-break-consistency.out.txt)),
which also asserts that the incident quotes the observed lines below.

## Questions

1. Can a producer change the meaning of a field (seconds to milliseconds) so that every compatibility check passes
   and every event decodes?
2. Does a consumer that books credits from that field produce wrong aggregates?
3. Does a naive replay double-apply, and does an idempotent replay correct the aggregates?
4. What does an offset reset do when the target time is older than the oldest retained record?

## Environment

- Windows 11 Pro 10.0.22000; CPython 3.11.2.
- `fastavro` 1.14.0, installed with pip into a temporary venv outside the repository (the repository has no
  dependency on it).
- Docker 29.8.2, image `apache/kafka:4.1.0` (single-node KRaft, the image used by `experiments/kafka`).
- Run on 2026-12-12.

## Commands

```bash
python -m venv "$SCRATCH/esb_avro_venv"
"$SCRATCH/esb_avro_venv/Scripts/python" -m pip install fastavro==1.14.0
cd docs/verification/part7b/incidents/event-schema-semantic-break
"$SCRATCH/esb_avro_venv/Scripts/python" -I semantic_break_repro.py > semantic_break_repro.out.txt
python -I semantic_break_repro.py > semantic_break_repro.json-only.out.txt     # system Python, no fastavro

docker run -d --name esb-kafka apache/kafka:4.1.0
MSYS_NO_PATHCONV=1 docker exec -i esb-kafka sh < retention_reset.sh > retention_reset.out.txt 2>&1
docker rm -f esb-kafka

cd .. && PYTHONIOENCODING=utf-8 python incident-event-schema-semantic-break-consistency.py \
  > incident-event-schema-semantic-break-consistency.out.txt
```

## Programs

- [`semantic_break_repro.py`](semantic_break_repro.py): fictional `ParcelDelivered` events. Schema v4 (without
  `scan_source`), v5 (adds `scan_source` with a default; used by both producer versions) and v6 (the fix: adds
  `delay_ms` as `["null", "long"]` with default null and documents units). Producer 4.1.3 writes `delay` as
  `floor(ms / 1000)`, 4.2.0 writes milliseconds. Sixteen events: five before a rollout window, six inside it from a
  mix of old and new pods, five after it. The consumer books EUR 2 / 5 / 10 above 900 / 14,400 / 86,400 seconds,
  upserts one row per parcel and increments a per-merchant total. Falls back to JSON when fastavro is missing.
- [`retention_reset.sh`](retention_reset.sh): run inside the Kafka container. Three batches of five records, a group
  that reads and commits all of them, a reset preview to a time between batch 1 and 2, a reset attempt while a group
  member is running, `kafka-delete-records.sh` to move the log start to offset 10 (what time-based retention does to
  old segments), a reset preview to a time before every retained record, and a new group with
  `auto.offset.reset=earliest`.

## Observed (excerpts; full output in the `.out.txt` files)

```text
schema of producer 4.1.3, CRC-64-AVRO fingerprint: 30059ec4b1a6d228
schema of producer 4.2.0, CRC-64-AVRO fingerprint: 30059ec4b1a6d228
writer v4, reader v5 (backward)                -> resolved 16 of 16 events
writer v5, reader v4 (forward)                 -> resolved 16 of 16 events
writer v5, reader v6 (backward)                -> resolved 16 of 16 events
writer v6, reader v5 (forward)                 -> resolved 16 of 16 events
decoded 16 of 16 events, 0 errors (7 written by 4.1.3, 9 by 4.2.0)
in the window: 6 events, 4 unknown without an independent source
live ledger:   m-1 22.00 EUR, m-2 47.00 EUR, m-3 15.00 EUR | total 84.00 EUR
true credits:  m-1 9.00 EUR, m-2 14.00 EUR, m-3 7.00 EUR | total 30.00 EUR
4a naive replay, live handler:   total 114.00 EUR (84.00 applied a second time on top of 30.00)
4b naive replay, all as ms:      total 11.00 EUR (late parcels written in seconds lose their credit)
4c idempotent replay, run 1 and run 2: total 30.00 EUR, equals true credits: True
```

```text
## 3. preview: reset to a time between batch 1 and 2      -> NEW-OFFSET 5
## 4. reset while a member is running                     -> Error: Assignments can only be reset if the group
                                                             'sla-ledger-repro' is inactive, but the current state is Stable.
## 5. delete records below offset 10                      -> low_watermark: 10
## 6. preview: reset to a time before every retained record -> NEW-OFFSET 10, no warning
## 7. new group, auto.offset.reset=earliest               -> first record Offset:10
```

The JSON-only run printed the same deserialization, attribution and ledger sections, with the compatibility section
replaced by `skipped (fastavro is not importable; JSON has no schema to compare)`.

## Findings

1. Both producer versions use byte-identical schemas: same parsing canonical form and the same CRC-64-AVRO
   fingerprint. A registry returns the same schema id and registers nothing new, so its compatibility check has
   nothing to reject. Avro schema resolution also succeeds between v4, v5 and v6 in both directions.
2. Every event of both versions decodes with 0 errors; the values written by 4.2.0 are 1,000 times larger.
3. The consumer's totals are 84.00 EUR instead of 30.00 EUR: reading milliseconds as seconds can only raise a
   credit.
4. Inside the rollout window, values above 604,800 can only be milliseconds and 0 is the same in both units; 4 of 6
   window events stay ambiguous and are resolved here from the true delay (the role of booking-db and scan-db in the
   incident).
5. Replaying through the live handler adds the replayed credits to the existing totals (114.00 EUR). Switching the
   consumer to milliseconds for every event is wrong the other way (11.00 EUR). Upserting rows and recomputing totals
   from rows gives 30.00 EUR, and the same after a second run.
6. On Kafka 4.1.0 a reset is refused while the group has an active member, and a reset to a time older than the log
   start returns the log start offset without an error; a new group with `earliest` also starts there. Records
   between the intended time and the log start are skipped silently.

## Limits

- One machine, one fastavro version. No Schema Registry was run; "the registry registers nothing new" follows from the
  identical canonical form and from the Confluent documentation on compatibility checks, not from a registry run.
- The Kafka run deletes records with `kafka-delete-records.sh` instead of waiting for time-based retention; both move
  the log start offset, which is what the reset depends on. Segment rolling and the retention check interval were not
  exercised.
- Sixteen fictional events. The production-scale numbers of the incident are a model (synthetic but consistent), not
  a measurement.
