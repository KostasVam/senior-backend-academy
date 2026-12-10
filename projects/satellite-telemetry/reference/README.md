# Satellite telemetry pipeline: reference implementation

One way to build the project's pipeline, for comparison after you have built your own; it is not
the only correct design. A fictional telemetry pipeline in Python: a deterministic generator of
synthetic readings, validation at the edge, Kafka, and a consumer that stores each reading once in
PostgreSQL, by the time it was measured, with threshold alerts and metrics. The project page in Senior Backend
Academy describes each stage, its acceptance criteria and hints.

The events are synthetic and the schema is invented for teaching: this is not a real spacecraft
packet format, ground-station protocol or mission system. The alerts are fixed thresholds, not
anomaly detection.

## Requirements

- Python 3.11 or newer (`python --version`)
- Docker, or another container runtime that Testcontainers supports: the tests start their own
  PostgreSQL (`postgres:17.6`) and Kafka (`apache/kafka:4.4.0`) containers and remove them
  afterwards
- About 1 GB of disk for the images and packages

## Set up and run the tests

```
python -m venv .venv
.venv/bin/pip install -r requirements-dev.txt      # Windows: .venv\Scripts\pip
.venv/bin/python -m pytest                          # Windows: .venv\Scripts\python
```

The first run downloads the images. All 28 tests pass; a full run takes about a minute.

| Stage | Where | Tests |
| --- | --- | --- |
| contract | `events.parse_event` | `tests/test_events.py`, `tests/test_generator.py` |
| store | `Processor._process`, `queries.missing_sequences` | `tests/test_processor.py` |
| pipeline | `ingest.partition_key`, `ingest.publish`, `TelemetryConsumer.handle` | `tests/test_pipeline.py`, except the failure tests |
| failures | retries, broker failures, backpressure | the rest of `tests/test_pipeline.py` |

Run one file with `pytest tests/test_events.py`, or one test with `pytest -k duplicate`.

## Layout

- `telemetry/events.py`: the event schema, its compatibility policy and validation
- `telemetry/generator.py`: the seeded generator and the faults it injects
- `telemetry/processor.py`: processing one message in one transaction, and the metrics
- `telemetry/consumer.py`: the Kafka consumer, offset commits, retries and lag
- `telemetry/ingest.py`: the ingest service: validation, partition key, backpressure
- `telemetry/queries.py`, `telemetry/schema.sql`: storage and queries
- `telemetry/__main__.py`: the command line for the experiments
- `tests/`: the specification

## Run it by hand

`docker compose up -d` starts PostgreSQL on 127.0.0.1:5432 and Kafka on 127.0.0.1:9092 (set
`POSTGRES_PORT=5433` if 5432 is taken, `$env:POSTGRES_PORT=5433` in PowerShell, and pass `--dsn
postgresql://telemetry:telemetry@localhost:5433/telemetry` to every command). Then:

```
python -m telemetry init-db
python -m telemetry consume --group processor-1 &
python -m telemetry produce --devices 10 --readings 200 --rate 300
python -m telemetry status --group processor-1
```

`docker compose down` removes this project's containers and their data.
