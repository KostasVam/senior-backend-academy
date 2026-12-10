"""A deterministic generator of synthetic telemetry, with the faults a pipeline must survive.

Everything comes from one ``random.Random(seed)``; nothing reads the wall clock or the global
random state, so the same configuration gives the same emissions, byte for byte, on every
machine and every run.

Each emission has the time it reaches the ingest service (``arrives_at``). Normally that is the
measurement time plus a short transmission delay; the configured faults change it:

- ``gaps``: readings that are never sent (their sequence numbers are missing);
- ``delayed``: readings that arrive ``delay`` after they were measured, after newer ones;
- ``duplicates``: readings sent a second time, with the same event id, shortly after the first;
- ``invalid``: extra messages that can never be processed, of four kinds in turn;
- ``anomalies``: readings far outside their sensor's normal range.

The emissions are returned in arrival order.
"""

from __future__ import annotations

import json
import math
import random
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from telemetry.events import TelemetryEvent

# Sensor kind -> (unit, normal low, normal high). Invented ranges.
SENSOR_KINDS = {
    "temp": ("degC", -10.0, 45.0),
    "bus-voltage": ("V", 26.5, 29.5),
    "current": ("A", 0.2, 4.5),
}


@dataclass(frozen=True)
class GeneratorConfig:
    seed: int = 42
    devices: int = 3
    sensors: tuple[str, ...] = ("temp-1", "bus-voltage-1", "current-1")
    readings_per_sensor: int = 20
    start: datetime = datetime(2030, 1, 1, tzinfo=timezone.utc)
    interval: timedelta = timedelta(seconds=1)
    transmission_delay: timedelta = timedelta(milliseconds=200)
    gaps: int = 0
    delayed: int = 0
    delay: timedelta = timedelta(minutes=10)
    duplicates: int = 0
    invalid: int = 0
    anomalies: int = 0
    schema_version: int = 1


@dataclass(frozen=True)
class Emission:
    payload: bytes
    arrives_at: datetime
    kind: str  # normal, delayed, duplicate or invalid
    event: TelemetryEvent | None = field(default=None, compare=False)


def device_id(n: int) -> str:
    return f"sat-{n:02d}"


def sensor_kind(sensor_id: str) -> str:
    """'bus-voltage-1' -> 'bus-voltage'."""
    return sensor_id.rsplit("-", 1)[0]


def generate(config: GeneratorConfig) -> list[Emission]:
    rng = random.Random(config.seed)
    readings: list[TelemetryEvent] = []
    for d in range(1, config.devices + 1):
        for s in config.sensors:
            unit, low, high = SENSOR_KINDS[sensor_kind(s)]
            mid, span = (low + high) / 2, (high - low) / 2
            for seq in range(config.readings_per_sensor):
                value = mid + 0.5 * span * math.sin(seq / 5 + d) + rng.uniform(-0.1, 0.1) * span
                quality = "SUSPECT" if rng.random() < 0.02 else "GOOD"
                readings.append(
                    TelemetryEvent(
                        schema_version=config.schema_version,
                        event_id=uuid.UUID(int=rng.getrandbits(128), version=4),
                        device_id=device_id(d),
                        sensor_id=s,
                        sequence=seq,
                        event_time=config.start + seq * config.interval,
                        value=round(value, 3),
                        unit=unit,
                        quality=quality,
                        firmware="1.4.2" if config.schema_version >= 2 else None,
                    )
                )

    total = len(readings)
    wanted = config.gaps + config.delayed + config.duplicates + config.anomalies
    if wanted > total:
        raise ValueError(f"{wanted} faults asked for {total} readings")
    # Disjoint sets of readings for each fault, chosen by the seeded generator.
    chosen = rng.sample(range(total), wanted)
    gaps = set(chosen[: config.gaps])
    delayed = set(chosen[config.gaps : config.gaps + config.delayed])
    duplicated = chosen[config.gaps + config.delayed : config.gaps + config.delayed + config.duplicates]
    anomalous = set(chosen[config.gaps + config.delayed + config.duplicates :])

    emissions: list[Emission] = []
    for i, r in enumerate(readings):
        if i in anomalous:
            _, low, high = SENSOR_KINDS[sensor_kind(r.sensor_id)]
            r = _replace(r, value=round(high + (high - low), 3))
            readings[i] = r
        if i in gaps:
            continue
        if i in delayed:
            emissions.append(Emission(r.to_json(), r.event_time + config.delay, "delayed", r))
        else:
            emissions.append(Emission(r.to_json(), r.event_time + config.transmission_delay, "normal", r))
    for i in duplicated:
        r = readings[i]
        emissions.append(Emission(r.to_json(), r.event_time + config.transmission_delay + timedelta(seconds=2), "duplicate", r))
    for k in range(config.invalid):
        at = config.start + rng.randrange(max(1, config.readings_per_sensor)) * config.interval + config.transmission_delay
        emissions.append(Emission(_invalid_payload(k, rng), at, "invalid"))

    # Arrival order; ties keep the order above, so the result is fully determined.
    emissions.sort(key=lambda e: e.arrives_at)
    return emissions


def _replace(r: TelemetryEvent, **changes: object) -> TelemetryEvent:
    fields = {f: getattr(r, f) for f in r.__dataclass_fields__}
    fields.update(changes)
    return TelemetryEvent(**fields)  # type: ignore[arg-type]


def _invalid_payload(k: int, rng: random.Random) -> bytes:
    base = {
        "schema_version": 1,
        "event_id": str(uuid.UUID(int=rng.getrandbits(128), version=4)),
        "device_id": "sat-99",
        "sensor_id": "temp-1",
        "sequence": k,
        "event_time": "2030-01-01T00:00:00+00:00",
        "value": 1.0,
        "unit": "degC",
        "quality": "GOOD",
    }
    kind = k % 4
    if kind == 0:
        return b'{"schema_version": 1, "event_id": '  # truncated
    if kind == 1:
        del base["value"]
    elif kind == 2:
        base["quality"] = "EXCELLENT"
    else:
        return json.dumps(base).replace('"value": 1.0', '"value": NaN').encode()
    return json.dumps(base).encode()
