"""The telemetry consumer: process each record, then commit its offset.

At least once: the offset is committed only after the record's database transaction committed.
A crash in between redelivers the record, and the processor's deduplication makes that harmless.

A database failure is retried with exponential backoff while the record waits; consumption of
the partition stops meanwhile (nothing behind it is processed, nothing is committed). If the
retries run out, the consumer raises and stops, and a restarted consumer begins again at the last
committed offset. With ``db_attempts=None`` it retries without limit, which is what a long-running
service usually wants: it waits out an outage and resumes. One limit remains: while it retries it
does not poll, and after ``max.poll.interval.ms`` (5 minutes by default) the broker removes it
from the group; its next commit then fails and it stops, with nothing lost. A production consumer
would pause its partitions and keep polling while it waits.
"""

from __future__ import annotations

import time
from collections import deque
from collections.abc import Callable
from datetime import datetime, timezone

import psycopg
from confluent_kafka import TIMESTAMP_NOT_AVAILABLE, Consumer, KafkaError, Message, TopicPartition

from telemetry.ingest import INGESTED_AT
from telemetry.processor import Outcome, Processor


def ingestion_time(msg: Message) -> datetime:
    """The ``ingested-at`` header set by the ingest service; for a record without one (published
    by something else), the Kafka record timestamp. The same record always gets the same time,
    so a redelivery is judged late or on time exactly as the first delivery was."""
    for name, value in msg.headers() or []:
        if name == INGESTED_AT and value is not None:
            try:
                t = datetime.fromisoformat(value.decode())
                if t.tzinfo is not None:
                    return t
            except ValueError:
                pass
    kind, ts = msg.timestamp()
    if kind == TIMESTAMP_NOT_AVAILABLE:
        raise ValueError("record has neither an ingested-at header nor a timestamp")
    return datetime.fromtimestamp(ts / 1000, tz=timezone.utc)


class TelemetryConsumer:
    def __init__(self, bootstrap: str, topic: str, group_id: str, processor: Processor, *,
                 db_attempts: int | None = 5, db_backoff_s: float = 0.2, max_backoff_s: float = 5.0,
                 processing_delay_s: float = 0.0, sleep: Callable[[float], None] = time.sleep,
                 **overrides: object) -> None:
        conf = {
            "bootstrap.servers": bootstrap,
            "group.id": group_id,
            "auto.offset.reset": "earliest",
            "enable.auto.commit": False,
            "enable.auto.offset.store": False,
        }
        conf.update(overrides)
        self.consumer = Consumer(conf)
        self.consumer.subscribe([topic])
        self.topic = topic
        self.processor = processor
        self.db_attempts = db_attempts
        self.db_backoff_s = db_backoff_s
        self.max_backoff_s = max_backoff_s
        self.processing_delay_s = processing_delay_s
        self.sleep = sleep
        self.consumer_errors_total = 0
        self.db_retries_total = 0
        self._received_any = False
        # Seconds from a record's ingestion time to the end of its handling (commit included):
        # how long a reading took through Kafka and the backlog. Recent records only.
        self.end_to_end_s: deque[float] = deque(maxlen=10_000)

    def run(self, max_messages: int | None = None, idle_timeout_s: float = 10.0) -> int:
        """Processes records until ``max_messages`` were handled or none arrived for
        ``idle_timeout_s``. Until this consumer has received its first record, it waits at least
        30 s, which joining the group and getting partitions assigned can take. Returns how
        many were handled."""
        handled = 0
        idle_since = time.monotonic()
        while max_messages is None or handled < max_messages:
            msg = self.consumer.poll(0.5)
            if msg is None:
                limit = idle_timeout_s if self._received_any else max(idle_timeout_s, 30.0)
                if time.monotonic() - idle_since > limit:
                    break
                continue
            if msg.error():
                # Broker or network trouble: the client reconnects by itself; count and go on.
                if msg.error().code() != KafkaError._PARTITION_EOF:
                    self.consumer_errors_total += 1
                continue
            self._received_any = True
            self.handle(msg)
            self.end_to_end_s.append((datetime.now(timezone.utc) - ingestion_time(msg)).total_seconds())
            handled += 1
            idle_since = time.monotonic()
        return handled

    def handle(self, msg: Message) -> Outcome:
        ingested_at = ingestion_time(msg)
        if self.processing_delay_s:
            self.sleep(self.processing_delay_s)
        self.consumer.commit(message=msg, asynchronous=False)  # MISTAKE: committed before processing
        attempt = 0
        while True:
            try:
                outcome = self.processor.process(msg.value(), ingested_at)
                break
            except psycopg.OperationalError:
                attempt += 1
                if self.db_attempts is not None and attempt >= self.db_attempts:
                    raise
                self.db_retries_total += 1
                self.sleep(min(self.max_backoff_s, self.db_backoff_s * 2 ** (attempt - 1)))
        return outcome

    def lag(self) -> dict[int, int]:
        """Per partition: records not yet committed by this group (end offset - committed)."""
        meta = self.consumer.list_topics(self.topic, timeout=10)
        parts = [TopicPartition(self.topic, p) for p in meta.topics[self.topic].partitions]
        committed = {tp.partition: tp.offset for tp in self.consumer.committed(parts, timeout=10)}
        out = {}
        for tp in parts:
            low, high = self.consumer.get_watermark_offsets(tp, timeout=10)
            done = committed[tp.partition] if committed[tp.partition] >= 0 else low
            out[tp.partition] = high - done
        return out

    def close(self) -> None:
        self.consumer.close()
