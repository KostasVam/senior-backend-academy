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


def parse_event(raw: bytes) -> TelemetryEvent:
    """Parses and validates one message, or raises InvalidEvent with a reason code."""
    # TODO: decode the JSON (refusing NaN and Infinity), check that every REQUIRED field is present,
    # accept only SUPPORTED_VERSIONS, validate each field (see the module docstring and the tests in
    # tests/test_events.py) and return a TelemetryEvent. Whatever passes must also be storable:
    # PostgreSQL text cannot hold a NUL character, and a bigint ends at MAX_BIGINT. Raise
    # InvalidEvent(reason) with one of the reason codes malformed-json, missing-field,
    # unsupported-version, invalid-field, invalid-value.
    raise NotImplementedError("parse_event")
