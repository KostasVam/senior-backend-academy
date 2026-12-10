"""The synthetic telemetry event and its validation.

The event is JSON, one object per Kafka record. It is invented for this project and is not a
real spacecraft packet format.

    {"schema_version": 1, "event_id": "6f1c…", "device_id": "sat-01", "sensor_id": "temp-1",
     "sequence": 17, "event_time": "2030-01-01T00:00:17+00:00", "value": 21.5,
     "unit": "degC", "quality": "GOOD"}

Compatibility policy:

- Version 1 is the base. Version 2 adds the optional field ``firmware`` (a string).
- Readers accept versions 1 and 2, and ignore fields they do not know, so a producer may add an
  optional field without breaking them.
- A version newer than the reader knows is rejected (``unsupported-version``): it may change the
  meaning of a field the reader would otherwise misread.
"""

from __future__ import annotations

import json
import math
import uuid
from dataclasses import dataclass
from datetime import datetime

SUPPORTED_VERSIONS = (1, 2)
QUALITIES = ("GOOD", "SUSPECT", "BAD")
UNITS = ("degC", "V", "A")
MAX_BIGINT = 2**63 - 1  # the sequence column is a PostgreSQL bigint
REQUIRED = ("schema_version", "event_id", "device_id", "sensor_id", "sequence", "event_time", "value", "unit", "quality")


class InvalidEvent(Exception):
    """A message that can never be processed. ``reason`` is a short, stable code."""

    def __init__(self, reason: str, detail: str = "") -> None:
        super().__init__(f"{reason}: {detail}" if detail else reason)
        self.reason = reason


@dataclass(frozen=True)
class TelemetryEvent:
    schema_version: int
    event_id: uuid.UUID
    device_id: str
    sensor_id: str
    sequence: int
    event_time: datetime
    value: float
    unit: str
    quality: str
    firmware: str | None = None

    def to_json(self) -> bytes:
        body = {
            "schema_version": self.schema_version,
            "event_id": str(self.event_id),
            "device_id": self.device_id,
            "sensor_id": self.sensor_id,
            "sequence": self.sequence,
            "event_time": self.event_time.isoformat(),
            "value": self.value,
            "unit": self.unit,
            "quality": self.quality,
        }
        if self.firmware is not None:
            body["firmware"] = self.firmware
        return json.dumps(body, allow_nan=False).encode()


def _reject_constant(name: str) -> float:
    # json.loads accepts NaN, Infinity and -Infinity by default; they are not valid measurements.
    raise InvalidEvent("invalid-value", f"{name} is not a number")


def parse_event(raw: bytes) -> TelemetryEvent:
    """Parses and validates one message, or raises InvalidEvent with a reason code."""
    try:
        body = json.loads(raw, parse_constant=_reject_constant)
    except InvalidEvent:
        raise
    except (ValueError, UnicodeDecodeError) as e:
        raise InvalidEvent("malformed-json", str(e)) from None
    if not isinstance(body, dict):
        raise InvalidEvent("malformed-json", "not an object")
    missing = [f for f in REQUIRED if f not in body]
    if missing:
        raise InvalidEvent("missing-field", ", ".join(missing))

    version = body["schema_version"]
    if not _is_int(version):
        raise InvalidEvent("invalid-field", "schema_version")
    if version not in SUPPORTED_VERSIONS:
        raise InvalidEvent("unsupported-version", str(version))

    try:
        event_id = uuid.UUID(str(body["event_id"]))
    except ValueError:
        raise InvalidEvent("invalid-field", "event_id") from None
    for name in ("device_id", "sensor_id"):
        if not _is_name(body[name]):
            raise InvalidEvent("invalid-field", name)
    sequence = body["sequence"]
    if not _is_int(sequence) or not 0 <= sequence <= MAX_BIGINT:
        raise InvalidEvent("invalid-field", "sequence")
    event_time = _timestamp(body["event_time"])
    value = body["value"]
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise InvalidEvent("invalid-value", repr(value)[:40])
    try:
        value = float(value)  # an integer too large for a float raises OverflowError
    except OverflowError:
        raise InvalidEvent("invalid-value", "too large") from None
    if not math.isfinite(value):
        raise InvalidEvent("invalid-value", repr(value))
    if body["unit"] not in UNITS:
        raise InvalidEvent("invalid-field", "unit")
    if body["quality"] not in QUALITIES:
        raise InvalidEvent("invalid-field", "quality")
    firmware = body.get("firmware") if version >= 2 else None
    if firmware is not None and not _is_name(firmware):
        raise InvalidEvent("invalid-field", "firmware")
    return TelemetryEvent(
        schema_version=version,
        event_id=event_id,
        device_id=body["device_id"],
        sensor_id=body["sensor_id"],
        sequence=sequence,
        event_time=event_time,
        value=value,
        unit=body["unit"],
        quality=body["quality"],
        firmware=firmware,
    )


def _is_name(x: object) -> bool:
    # PostgreSQL text cannot hold NUL: a value it cannot store must be refused here, or it would
    # fail the insert and stop the consumer on every redelivery.
    return isinstance(x, str) and 0 < len(x) <= 64 and "\x00" not in x


def _is_int(x: object) -> bool:
    return isinstance(x, int) and not isinstance(x, bool)


def _timestamp(text: object) -> datetime:
    if not isinstance(text, str):
        raise InvalidEvent("invalid-field", "event_time")
    try:
        t = datetime.fromisoformat(text)
    except ValueError:
        raise InvalidEvent("invalid-field", "event_time") from None
    if t.tzinfo is None:
        # Without an offset the instant is ambiguous: refuse rather than guess the zone.
        raise InvalidEvent("invalid-field", "event_time has no UTC offset")
    return t
