"""Command line for running the pipeline by hand and for the experiments.

    python -m telemetry init-db
    python -m telemetry produce --devices 10 --readings 600 --rate 200 --key device
    python -m telemetry consume --group processor-1 --processing-delay-ms 5
    python -m telemetry status --group processor-1

Defaults match compose.yaml (Kafka on 127.0.0.1:9092, PostgreSQL on 127.0.0.1:5432). The
generator is bounded: ``produce`` sends a fixed number of readings and stops.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timedelta, timezone

import psycopg
from confluent_kafka import Consumer, KafkaError, KafkaException, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic

from telemetry.consumer import TelemetryConsumer
from telemetry.generator import GeneratorConfig, generate
from telemetry.ingest import KEY_STRATEGIES, producer, publish
from telemetry.processor import Processor, ProcessorConfig
from telemetry.queries import counts, create_schema

DSN = "postgresql://telemetry:telemetry@127.0.0.1:5432/telemetry"
THRESHOLDS = {"temp": (-10.0, 45.0), "bus-voltage": (26.5, 29.5)}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m telemetry")
    ap.add_argument("--bootstrap", default="127.0.0.1:9092")
    ap.add_argument("--topic", default="telemetry")
    ap.add_argument("--dsn", default=DSN)
    sub = ap.add_subparsers(dest="command", required=True)

    sub.add_parser("init-db", help="create the tables and the topic (3 partitions)")

    p = sub.add_parser("produce", help="generate readings and publish them at a fixed rate")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--devices", type=int, default=3)
    p.add_argument("--readings", type=int, default=100, help="readings per sensor")
    p.add_argument("--rate", type=_positive, default=100.0, help="messages per second")
    p.add_argument("--key", choices=KEY_STRATEGIES, default="device")
    p.add_argument("--duplicates", type=int, default=0)
    p.add_argument("--gaps", type=int, default=0, help="readings never sent")
    p.add_argument("--anomalies", type=int, default=0, help="readings far outside their range")
    p.add_argument("--invalid", type=int, default=0, help="invalid messages (refused at ingest)")

    c = sub.add_parser("consume", help="consume until idle, printing metrics every 500 messages")
    c.add_argument("--group", default="telemetry-processor")
    c.add_argument("--processing-delay-ms", type=float, default=0.0)
    # Generous by default: a consumer restarted after a crash may wait for the broker to drop the
    # dead member (session.timeout.ms, 45 s) before it gets any partition.
    c.add_argument("--idle-timeout-s", type=float, default=120.0, help="stop after this long without records")

    s = sub.add_parser("status", help="consumer lag per partition and stored counts")
    s.add_argument("--group", default="telemetry-processor")

    args = ap.parse_args(argv)
    if args.command == "init-db":
        with psycopg.connect(args.dsn, autocommit=True) as conn:
            create_schema(conn)
        # Keep the client referenced until the result arrives: a client that is garbage-collected
        # first cancels the request.
        admin = AdminClient({"bootstrap.servers": args.bootstrap})
        for name, f in admin.create_topics([NewTopic(args.topic, num_partitions=3, replication_factor=1)]).items():
            try:
                f.result(timeout=30)
                print(f"topic {name} created with 3 partitions")
            except KafkaException as e:
                if e.args[0].code() != KafkaError.TOPIC_ALREADY_EXISTS:
                    raise
                print(f"topic {name} already exists with {len(admin.list_topics(name, timeout=10).topics[name].partitions)} partition(s)")
        return 0
    if args.command == "produce":
        return _produce(args)
    if args.command == "consume":
        return _consume(args)
    return _status(args)


def _positive(text: str) -> float:
    x = float(text)
    if x <= 0:
        raise argparse.ArgumentTypeError("must be greater than 0")
    return x


def _produce(args) -> int:
    # Live mode: measurement times start now and advance one interval per reading per sensor, and
    # each message is ingested when it is actually sent. Delayed readings are left out: their
    # 10-minute delay would need a 10-minute run (the tests cover lateness with simulated time).
    sensors = ("temp-1", "bus-voltage-1", "current-1")
    per_second = args.rate / (args.devices * len(sensors))
    cfg = GeneratorConfig(seed=args.seed, devices=args.devices, readings_per_sensor=args.readings,
                          start=datetime.now(timezone.utc), interval=timedelta(seconds=1 / per_second),
                          duplicates=args.duplicates, gaps=args.gaps, invalid=args.invalid,
                          anomalies=args.anomalies)
    emissions = generate(cfg)
    p = producer(args.bootstrap)
    started = time.monotonic()
    total = undelivered = 0
    rejected: list[str] = []
    for i in range(0, len(emissions), 50):
        batch = emissions[i : i + 50]
        # Live mode: the ingestion time is the real time of sending, not the simulated arrival.
        now = datetime.now(timezone.utc)
        batch = [type(e)(e.payload, now, e.kind, e.event) for e in batch]
        r = publish(p, args.topic, batch, key_strategy=args.key, flush_timeout_s=30)
        total += r.published
        undelivered += r.undelivered
        rejected += r.rejected
        wait = started + (i + len(batch)) / args.rate - time.monotonic()
        if wait > 0:
            time.sleep(wait)
    elapsed = time.monotonic() - started
    print(json.dumps({"published": total, "undelivered": undelivered, "rejected_at_ingest": len(rejected),
                      "seconds": round(elapsed, 2), "messages_per_s": round(total / elapsed, 1)}))
    return 0


def _consume(args) -> int:
    proc = Processor(args.dsn, ProcessorConfig(thresholds=THRESHOLDS))
    c = TelemetryConsumer(args.bootstrap, args.topic, args.group, proc, db_attempts=None,
                          processing_delay_s=args.processing_delay_ms / 1000)
    started = last_record = time.monotonic()
    handled = 0
    try:
        while True:
            n = c.run(max_messages=500, idle_timeout_s=5)
            handled += n
            if n:
                last_record = time.monotonic()
            e2e = sorted(c.end_to_end_s)
            try:
                lag = sum(c.lag().values())
            except KafkaException:
                lag = None  # the broker cannot answer during a rebalance; report, don't stop
            line = {"t_s": round(time.monotonic() - started, 1), "handled": handled,
                    "lag": lag, "db_retries": c.db_retries_total,
                    "end_to_end_s_p50": e2e[len(e2e) // 2] if e2e else None,
                    "end_to_end_s_p99": e2e[(len(e2e) * 99) // 100] if e2e else None,
                    **proc.metrics.snapshot()}
            print(json.dumps(line), flush=True)
            if n == 0 and time.monotonic() - last_record > args.idle_timeout_s:
                return 0
    except KeyboardInterrupt:
        return 0
    finally:
        c.close()
        proc.close()


def _status(args) -> int:
    c = Consumer({"bootstrap.servers": args.bootstrap, "group.id": args.group, "enable.auto.commit": False})
    meta = c.list_topics(args.topic, timeout=10)
    if args.topic not in meta.topics or meta.topics[args.topic].error is not None:
        c.close()
        print(f"topic {args.topic} does not exist: run init-db first", file=sys.stderr)
        return 1
    parts = [TopicPartition(args.topic, p) for p in meta.topics[args.topic].partitions]
    lag = {}
    for tp in c.committed(parts, timeout=10):
        low, high = c.get_watermark_offsets(tp, timeout=10)
        lag[tp.partition] = high - (tp.offset if tp.offset >= 0 else low)
    c.close()
    with psycopg.connect(args.dsn) as conn:
        stored = counts(conn)
    print(json.dumps({"lag_by_partition": lag, "lag": sum(lag.values()), **stored}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
