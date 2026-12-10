"""Queries over stored telemetry. Everything is ordered and filtered by event time."""

from __future__ import annotations

from datetime import datetime

import psycopg


def readings(conn: psycopg.Connection, device_id: str, sensor_id: str,
             start: datetime | None = None, end: datetime | None = None) -> list[tuple]:
    """(sequence, event_time, value, quality, late) in event-time order, optionally within
    [start, end)."""
    return conn.execute(
        """select sequence, event_time, value, quality, late from reading
           where device_id = %s and sensor_id = %s
             and (%s::timestamptz is null or event_time >= %s)
             and (%s::timestamptz is null or event_time < %s)
           order by event_time, sequence""",
        (device_id, sensor_id, start, start, end, end),
    ).fetchall()


def missing_sequences(conn: psycopg.Connection, device_id: str, sensor_id: str) -> list[int]:
    """Sequence numbers between the lowest and highest stored that have not arrived (yet). A gap
    closes by itself when a delayed reading arrives."""
    rows = conn.execute(
        """select s from generate_series(
               (select min(sequence) from reading where device_id = %s and sensor_id = %s),
               (select max(sequence) from reading where device_id = %s and sensor_id = %s)) as s
           where not exists (select 1 from reading
                             where device_id = %s and sensor_id = %s and sequence = s)
           order by s""",
        (device_id, sensor_id, device_id, sensor_id, device_id, sensor_id),
    ).fetchall()
    return [r[0] for r in rows]


def alerts(conn: psycopg.Connection, device_id: str | None = None) -> list[tuple]:
    """(device_id, sensor_id, event_time, value, low, high), in event-time order."""
    return conn.execute(
        """select device_id, sensor_id, event_time, value, low, high from alert
           where %s::text is null or device_id = %s order by event_time, device_id, sensor_id""",
        (device_id, device_id),
    ).fetchall()


def counts(conn: psycopg.Connection) -> dict[str, int]:
    row = conn.execute(
        """select (select count(*) from reading), (select count(*) from reading where late),
                  (select count(*) from rejected_event), (select count(*) from alert)"""
    ).fetchone()
    return {"readings": row[0], "late": row[1], "rejected": row[2], "alerts": row[3]}


def create_schema(conn: psycopg.Connection) -> None:
    from importlib.resources import files

    conn.execute(files("telemetry").joinpath("schema.sql").read_text(encoding="utf-8"))
