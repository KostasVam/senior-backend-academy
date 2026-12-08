# Transactional outbox against real PostgreSQL

Versions: PostgreSQL 17.2 (x86_64-windows, msvc-19.41), throwaway instance (`initdb --auth=trust`, port 55432, deleted afterwards), psql 17.2, Git Bash.
Run: `PGPORT=55432 PGUSER=sba ./run.sh` (schema in `schema.sql`, captured output in `output.txt`). The "broker" is an append-only file written outside any DB transaction, so a rollback cannot recall a publish.

| Visualizer claim | Result |
|---|---|
| Order row and outbox row commit or roll back together | Matched. A CHECK failure on the second statement removed the outbox row inserted by the first; a backend killed with `pg_terminate_backend` after both INSERTs left neither row. |
| Crash right after commit loses nothing (outbox-happy) | Matched by construction: committed outbox row stays `published=false` and is found by the next poll. |
| Relay publishes, crashes before marking, republishes (at least once) | Matched. `output.txt` shows `relay-1 o1-created` then `relay-2 o1-created`. The row lock taken by `FOR UPDATE SKIP LOCKED` died with the crashed session, so the restart saw the row. |
| Consumer that records the id atomically with its effect gives one effect | Matched: 2 deliveries, 1 effect (`processed_events` insert + effect in one tx, `ON CONFLICT DO NOTHING`). |
| Two relays with `FOR UPDATE SKIP LOCKED` do not take the same row | Matched: A took e1,e2; B took e3,e4; 4 distinct of 4. (Not modelled by the visualizer; it has one relay.) |
| Ordering | The visualizer models one relay and claims no multi-relay ordering (listed as not modelled). Confirmed that this matters: with two relays and a slow one holding o7-v1, the broker received v2,v3,v4,v1. A single relay with `ORDER BY seq` published v1..v4 in order. |

Limits: no crash of a real relay process or broker, no network partition, no CDC (logical decoding) relay, single machine, timings are sleeps.
