"""Processing against PostgreSQL: storage, duplicates, order, gaps, lateness, alerts, metrics."""

import uuid
from datetime import datetime, timedelta, timezone

from telemetry.events import TelemetryEvent
from telemetry.generator import GeneratorConfig, generate
from telemetry.processor import Outcome
from telemetry.queries import alerts, counts, missing_sequences, readings

T0 = datetime(2030, 1, 1, tzinfo=timezone.utc)
SOON = timedelta(milliseconds=200)


def reading(seq: int, value: float = 20.0, sensor: str = "temp-1", quality: str = "GOOD", device: str = "sat-01") -> TelemetryEvent:
    unit = {"temp": "degC", "bus-voltage": "V", "current": "A"}[sensor.rsplit("-", 1)[0]]
    return TelemetryEvent(1, uuid.uuid4(), device, sensor, seq, T0 + timedelta(seconds=seq), value, unit, quality)


def test_stores_a_valid_event_with_its_event_time_and_ingestion_time(processor, db):
    e = reading(3, 21.5)
    assert processor.process(e.to_json(), e.event_time + SOON) is Outcome.STORED
    row = db.execute("select sequence, event_time, ingested_at, value, unit, quality, schema_version, late from reading").fetchone()
    assert row == (3, e.event_time, e.event_time + SOON, 21.5, "degC", "GOOD", 1, False)


def test_a_duplicate_event_is_skipped_and_counted(processor, db):
    e = reading(1)
    processor.process(e.to_json(), e.event_time + SOON)
    assert processor.process(e.to_json(), e.event_time + timedelta(seconds=5)) is Outcome.DUPLICATE
    assert counts(db)["readings"] == 1
    assert db.execute("select ingested_at from reading").fetchone()[0] == e.event_time + SOON, "the first copy is kept"
    assert processor.metrics.duplicates_total == 1


def test_reprocessing_everything_changes_nothing(processor, db):
    emissions = generate(GeneratorConfig(seed=3, devices=2, readings_per_sensor=10, duplicates=4, delayed=2, anomalies=2, invalid=2))
    for e in emissions:
        processor.process(e.payload, e.arrives_at)
    before = counts(db)
    assert before["alerts"] >= 1, "the run raises alerts, so the comparison below means something"
    stored = db.execute("select event_id, ingested_at, late from reading order by event_id").fetchall()
    for e in emissions:
        processor.process(e.payload, e.arrives_at)
    after = counts(db)
    assert after["readings"] == before["readings"] == 2 * 3 * 10
    assert after["alerts"] == before["alerts"]
    assert db.execute("select event_id, ingested_at, late from reading order by event_id").fetchall() == stored
    # Rejected messages are recorded again: each delivery of an invalid message is an observation.
    assert after["rejected"] == 2 * before["rejected"] == 4


def test_out_of_order_arrivals_are_stored_and_queried_in_event_time_order(processor, db):
    for seq in (4, 1, 3, 0, 2):
        e = reading(seq, value=float(seq))
        processor.process(e.to_json(), T0 + timedelta(seconds=5))
    rows = readings(db, "sat-01", "temp-1")
    assert [r[0] for r in rows] == [0, 1, 2, 3, 4]
    assert [r[1] for r in rows] == [T0 + timedelta(seconds=s) for s in range(5)]
    window = readings(db, "sat-01", "temp-1", T0 + timedelta(seconds=1), T0 + timedelta(seconds=3))
    assert [r[0] for r in window] == [1, 2]


def test_missing_sequence_numbers_are_reported_until_they_arrive(processor, db):
    for seq in (0, 1, 4, 6):
        e = reading(seq)
        processor.process(e.to_json(), e.event_time + SOON)
    assert missing_sequences(db, "sat-01", "temp-1") == [2, 3, 5]
    late = reading(3)
    processor.process(late.to_json(), T0 + timedelta(minutes=20))
    assert missing_sequences(db, "sat-01", "temp-1") == [2, 5]
    assert missing_sequences(db, "sat-01", "current-1") == [], "a sensor with no readings has no gaps"


def test_a_late_event_is_stored_flagged_and_raises_no_alert(processor, db):
    hot = reading(2, value=90.0)
    assert processor.process(hot.to_json(), hot.event_time + timedelta(minutes=10)) is Outcome.LATE
    edge = reading(3, value=91.0)
    assert processor.process(edge.to_json(), edge.event_time + timedelta(minutes=5)) is Outcome.STORED, "exactly the allowed lateness is on time"
    rows = readings(db, "sat-01", "temp-1")
    assert [(r[0], r[4]) for r in rows] == [(2, True), (3, False)]
    assert [a[3] for a in alerts(db)] == [91.0], "only the on-time reading alerts"
    assert processor.metrics.late_total == 1


def test_lateness_depends_on_the_ingestion_time_not_on_when_it_is_processed(processor, db):
    # Measured an hour ago and ingested a second later, processed only now (a backlog, a replay):
    # it was on time when it entered the pipeline, and stays so however late it is processed.
    measured = datetime.now(timezone.utc) - timedelta(hours=1)
    e = TelemetryEvent(1, uuid.uuid4(), "sat-01", "temp-1", 0, measured, 99.0, "degC", "GOOD")
    assert processor.process(e.to_json(), measured + timedelta(seconds=1)) is Outcome.STORED
    assert db.execute("select late from reading").fetchone()[0] is False
    assert len(alerts(db)) == 1


def test_threshold_alerts_fire_once_for_good_readings_outside_the_range(processor, db):
    cases = [
        reading(0, 44.9),                          # inside
        reading(1, 45.1),                          # above: alert
        reading(2, -12.0),                         # below: alert
        reading(3, 80.0, quality="SUSPECT"),       # outside but not trustworthy: no alert
        reading(4, 2.0, sensor="bus-voltage-1"),   # far below 26.5 V: alert
        reading(5, 99.0, sensor="current-1"),      # no threshold configured: no alert
    ]
    for e in cases:
        processor.process(e.to_json(), e.event_time + SOON)
    processor.process(cases[1].to_json(), cases[1].event_time + SOON)  # a duplicate does not alert twice
    got = [(a[1], a[3], a[4], a[5]) for a in alerts(db)]
    assert got == [("temp-1", 45.1, -10.0, 45.0), ("temp-1", -12.0, -10.0, 45.0), ("bus-voltage-1", 2.0, 26.5, 29.5)]
    assert processor.metrics.alerts_total == 3


def test_an_invalid_message_is_recorded_with_its_reason_and_nothing_else(processor, db):
    assert processor.process(b'{"schema_version": 1}', T0) is Outcome.REJECTED
    assert processor.process(b"\xff\xfe not text", T0) is Outcome.REJECTED
    assert processor.process(b"\x00 a NUL byte, which PostgreSQL text cannot hold", T0) is Outcome.REJECTED
    assert db.execute("select reason from rejected_event order by id").fetchall() == [("missing-field",), ("malformed-json",), ("malformed-json",)]
    assert counts(db)["readings"] == 0
    assert processor.metrics.rejected_by_reason == {"missing-field": 1, "malformed-json": 2}


def test_metrics_are_counts_and_durations_with_declared_units(processor):
    a, b = reading(0), reading(1)
    processor.process(a.to_json(), a.event_time + timedelta(seconds=2))
    processor.process(b.to_json(), b.event_time + timedelta(minutes=6))
    processor.process(a.to_json(), a.event_time + timedelta(seconds=3))
    processor.process(b"nonsense", T0)
    m = processor.metrics.snapshot()
    assert (m["stored_total"], m["late_total"], m["duplicates_total"], m["rejected_total"]) == (2, 1, 1, 1)
    assert m["event_delay_s_max"] == 360.0, "seconds from event time to ingestion, stored readings only"
    assert 0 < m["processing_ms_p50"] <= m["processing_ms_p99"] < 10_000, "milliseconds per message"
