-- Stored telemetry. One row per event identity (event_id); a duplicate delivery adds nothing.
create table if not exists reading (
    event_id uuid primary key,
    device_id text not null,
    sensor_id text not null,
    sequence bigint not null check (sequence >= 0),
    event_time timestamptz not null,   -- when the device measured it
    ingested_at timestamptz not null,  -- when the ingest service accepted it (ingested-at header)
    value double precision not null,
    unit text not null,
    quality text not null check (quality in ('GOOD', 'SUSPECT', 'BAD')),
    schema_version int not null,
    late boolean not null              -- accepted more than the allowed lateness after event_time
);

create index if not exists reading_by_sensor_and_time on reading (device_id, sensor_id, event_time);

-- Messages that could never be processed, with the reason, kept for an operator.
create table if not exists rejected_event (
    id bigserial primary key,
    received_at timestamptz not null,
    reason text not null,
    payload text not null
);

-- Threshold alerts: a reading outside a configured range. Not anomaly detection.
create table if not exists alert (
    event_id uuid primary key references reading,
    device_id text not null,
    sensor_id text not null,
    event_time timestamptz not null,
    value double precision not null,
    low double precision not null,
    high double precision not null
);
