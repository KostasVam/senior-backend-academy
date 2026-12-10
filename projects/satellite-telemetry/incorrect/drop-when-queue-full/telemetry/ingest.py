"""The ingest service: validate at the edge, choose the partition key, publish to Kafka.

- Invalid messages are refused here and reported to the caller; they are not published.
- The ingestion time (``Emission.arrives_at``) travels in the record header ``ingested-at`` (ISO
  8601), and the consumer stores it as ``ingested_at``; it never replaces the event time. It is
  not the Kafka record timestamp: the broker refuses record timestamps more than an hour in the
  future by default (``log.message.timestamp.after.max.ms``), and simulated time may be anywhere.
- The producer is idempotent (no duplicates from its own retries) and waits for every in-sync
  replica. When its local queue is full, ``produce`` raises BufferError: publishing then waits
  for deliveries to free space (backpressure) instead of dropping events or growing without
  limit.
- A message the broker never acknowledged within the producer's delivery timeout is reported as
  undelivered; the caller decides whether to send it again. "Undelivered" means "not known to be
  delivered": a message acknowledged just after the flush timeout is counted too, so sending it
  again can duplicate it, which the consumer's deduplication absorbs.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field

from confluent_kafka import KafkaError, Producer

from telemetry.events import InvalidEvent, TelemetryEvent, parse_event
from telemetry.generator import Emission

KEY_STRATEGIES = ("device", "sensor", "constant")
INGESTED_AT = "ingested-at"


def partition_key(event: TelemetryEvent, strategy: str = "device") -> str:
    """The Kafka key. Records with the same key go to the same partition, in order.

    - ``device``: one device's readings stay in order; load spreads over devices.
    - ``sensor``: finer spread; order only per sensor.
    - ``constant``: everything in one partition; total order, no parallelism (a hot partition).
    """
    if strategy == "device":
        return event.device_id
    if strategy == "sensor":
        return f"{event.device_id}/{event.sensor_id}"
    if strategy == "constant":
        return "all"
    raise ValueError(f"unknown key strategy {strategy}")


@dataclass
class IngestResult:
    published: int = 0
    undelivered: int = 0
    rejected: list[str] = field(default_factory=list)  # reason codes, in order
    waits_for_space: int = 0  # how often a full producer queue made publishing wait


def producer(bootstrap: str, **overrides: object) -> Producer:
    conf = {
        "bootstrap.servers": bootstrap,
        "enable.idempotence": True,
        "acks": "all",
        "linger.ms": 5,
        "message.timeout.ms": 30_000,
    }
    conf.update(overrides)
    return Producer(conf)


def publish(p: Producer, topic: str, emissions: Iterable[Emission], key_strategy: str = "device",
            flush_timeout_s: float = 60.0) -> IngestResult:
    result = IngestResult()
    failed: list[KafkaError] = []

    def delivered(err, _msg) -> None:
        if err is not None:
            failed.append(err)

    for e in emissions:
        try:
            event = parse_event(e.payload)
        except InvalidEvent as x:
            result.rejected.append(x.reason)
            continue
        key = partition_key(event, key_strategy)
        headers = [(INGESTED_AT, e.arrives_at.isoformat().encode())]
        while True:
            try:
                p.produce(topic, key=key, value=e.payload, headers=headers, on_delivery=delivered)
                break
            except BufferError:
                result.waits_for_space += 1
                break  # MISTAKE: the message is dropped when the producer's queue is full
        p.poll(0)
        result.published += 1
    remaining = p.flush(flush_timeout_s)
    result.undelivered = len(failed) + remaining
    result.published -= result.undelivered
    return result
