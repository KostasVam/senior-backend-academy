"""Processing one telemetry message: validate, deduplicate, store, flag lateness, raise alerts.

Policies (each one is a decision you should be able to defend):

- **Identity.** An event is identified by ``event_id``. A second message with a stored id is a
  duplicate: nothing changes, and it is counted.
- **Invalid messages** are recorded in ``rejected_event`` with a reason code and counted; they
  never stop the pipeline.
- **Event time, not arrival time.** Readings are stored and queried by ``event_time``; an
  out-of-order arrival is stored like any other.
- **Late events.** A reading accepted more than ``allowed_lateness`` after it was measured is
  stored with ``late = true`` and counted, and raises no alert: an alert is for acting on now,
  and a reading from ten minutes ago is history.
- **Threshold alerts.** A GOOD, on-time reading outside its sensor kind's configured range raises
  one alert. This is a fixed threshold, not anomaly detection: it knows nothing about trends,
  seasonality or what is normal for one device.

Each message is processed in one database transaction, so a crash leaves either everything or
nothing of it.
"""

from __future__ import annotations

import time
from collections import Counter, deque
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum

import psycopg

from telemetry.events import InvalidEvent, TelemetryEvent, parse_event
from telemetry.generator import sensor_kind


class Outcome(str, Enum):
    STORED = "stored"
    LATE = "late"
    DUPLICATE = "duplicate"
    REJECTED = "rejected"


@dataclass(frozen=True)
class Result:
    outcome: Outcome
    event: TelemetryEvent | None = None
    reason: str | None = None  # why a message was rejected
    alerted: bool = False


@dataclass(frozen=True)
class ProcessorConfig:
    # Sensor kind -> (low, high). A kind without an entry raises no alerts.
    thresholds: Mapping[str, tuple[float, float]] = field(default_factory=dict)
    allowed_lateness: timedelta = timedelta(minutes=5)


@dataclass
class Metrics:
    """Counters since the processor started, and recent latencies.

    - ``stored_total``, ``late_total``, ``duplicates_total``, ``rejected_total``: messages, by
      outcome; ``stored_total`` includes the late ones, which are stored too.
    - ``alerts_total``: alerts raised (at most one per message).
    - ``processing_ms``: wall-clock milliseconds from the start of ``process`` to its commit.
    - ``event_delay_s``: seconds from ``event_time`` to ``ingested_at`` (how old the reading was
      when it entered the pipeline); stored and late readings only.
    """

    stored_total: int = 0
    late_total: int = 0
    duplicates_total: int = 0
    rejected_total: int = 0
    alerts_total: int = 0
    rejected_by_reason: Counter = field(default_factory=Counter)
    processing_ms: deque = field(default_factory=lambda: deque(maxlen=10_000))
    event_delay_s: deque = field(default_factory=lambda: deque(maxlen=10_000))

    def snapshot(self) -> dict:
        return {
            "stored_total": self.stored_total,
            "late_total": self.late_total,
            "duplicates_total": self.duplicates_total,
            "rejected_total": self.rejected_total,
            "alerts_total": self.alerts_total,
            "rejected_by_reason": dict(self.rejected_by_reason),
            "processing_ms_p50": _percentile(self.processing_ms, 50),
            "processing_ms_p99": _percentile(self.processing_ms, 99),
            "event_delay_s_max": max(self.event_delay_s, default=None),
        }


def _percentile(values, p: int):
    if not values:
        return None
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, (len(ordered) * p) // 100)]


class Processor:
    """Processes messages through one database connection, reopened after a failure."""

    def __init__(self, dsn: str, config: ProcessorConfig, metrics: Metrics | None = None,
                 connect: Callable[[str], psycopg.Connection] | None = None) -> None:
        self.dsn = dsn
        self.config = config
        self.metrics = metrics or Metrics()
        self._connect = connect or (lambda dsn: psycopg.connect(dsn, autocommit=True, connect_timeout=5))
        self._conn: psycopg.Connection | None = None

    def close(self) -> None:
        if self._conn is not None:
            self._conn.close()
            self._conn = None

    def process(self, raw: bytes, ingested_at: datetime) -> Outcome:
        """Processes one message. Raises psycopg.OperationalError if the database is unavailable;
        then nothing of the message was stored and it may be processed again."""
        started = time.perf_counter()
        try:
            if self._conn is None or self._conn.closed:
                self._conn = self._connect(self.dsn)
            with self._conn.transaction():
                result = self._process(self._conn, raw, ingested_at)
        except psycopg.OperationalError:
            self.close()
            raise
        self._count(result, ingested_at, (time.perf_counter() - started) * 1000)
        return result.outcome

    def _process(self, conn: psycopg.Connection, raw: bytes, ingested_at: datetime) -> Result:
        try:
            event = parse_event(raw)
        except InvalidEvent as e:
            conn.execute(
                "insert into rejected_event (received_at, reason, payload) values (%s, %s, %s)",
                # Any bytes may arrive; text cannot hold NUL, so it is replaced like undecodable bytes.
                (ingested_at, e.reason, raw.decode("utf-8", errors="replace").replace("\x00", "\ufffd")),
            )
            return Result(Outcome.REJECTED, reason=e.reason)

        newest = conn.execute(
            "select max(sequence) from reading where device_id = %s and sensor_id = %s",
            (event.device_id, event.sensor_id),
        ).fetchone()[0]
        if newest is not None and event.sequence < newest:
            # MISTAKE: an older reading is treated as stale and dropped.
            return Result(Outcome.DUPLICATE, event)
        late = ingested_at - event.event_time > self.config.allowed_lateness
        inserted = conn.execute(
            """insert into reading (event_id, device_id, sensor_id, sequence, event_time, ingested_at,
                                    value, unit, quality, schema_version, late)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               on conflict (event_id) do nothing""",
            (event.event_id, event.device_id, event.sensor_id, event.sequence, event.event_time,
             ingested_at, event.value, event.unit, event.quality, event.schema_version, late),
        ).rowcount
        if inserted == 0:
            return Result(Outcome.DUPLICATE, event)
        if late:
            return Result(Outcome.LATE, event)

        limits = self.config.thresholds.get(sensor_kind(event.sensor_id))
        if limits and event.quality == "GOOD" and not (limits[0] <= event.value <= limits[1]):
            conn.execute(
                """insert into alert (event_id, device_id, sensor_id, event_time, value, low, high)
                   values (%s, %s, %s, %s, %s, %s, %s)""",
                (event.event_id, event.device_id, event.sensor_id, event.event_time, event.value, limits[0], limits[1]),
            )
            return Result(Outcome.STORED, event, alerted=True)
        return Result(Outcome.STORED, event)

    def _count(self, r: Result, ingested_at: datetime, ms: float) -> None:
        m = self.metrics
        m.processing_ms.append(ms)
        if r.outcome is Outcome.REJECTED:
            m.rejected_total += 1
            m.rejected_by_reason[r.reason or "unknown"] += 1
        elif r.outcome is Outcome.DUPLICATE:
            m.duplicates_total += 1
        else:
            m.stored_total += 1
            if r.outcome is Outcome.LATE:
                m.late_total += 1
            if r.event is not None:
                m.event_delay_s.append((ingested_at - r.event.event_time).total_seconds())
            if r.alerted:
                m.alerts_total += 1
