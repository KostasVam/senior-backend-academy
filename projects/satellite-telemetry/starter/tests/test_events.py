"""The event schema: what is accepted, what is refused and why, and version compatibility."""

import json
import uuid

import pytest

from telemetry.events import InvalidEvent, parse_event

VALID = {
    "schema_version": 1,
    "event_id": "6f1c2a8e-0b5e-4d3c-9a43-1e2f3a4b5c6d",
    "device_id": "sat-01",
    "sensor_id": "temp-1",
    "sequence": 17,
    "event_time": "2030-01-01T00:00:17+00:00",
    "value": 21.5,
    "unit": "degC",
    "quality": "GOOD",
}


def encode(body: dict) -> bytes:
    return json.dumps(body).encode()


def reason(raw: bytes) -> str:
    with pytest.raises(InvalidEvent) as e:
        parse_event(raw)
    return e.value.reason


def test_accepts_a_valid_version_1_event():
    e = parse_event(encode(VALID))
    assert e.event_id == uuid.UUID(VALID["event_id"])
    assert (e.device_id, e.sensor_id, e.sequence, e.value, e.unit, e.quality) == ("sat-01", "temp-1", 17, 21.5, "degC", "GOOD")
    assert e.event_time.isoformat() == "2030-01-01T00:00:17+00:00"
    assert e.firmware is None


def test_accepts_version_2_and_ignores_unknown_fields():
    e = parse_event(encode({**VALID, "schema_version": 2, "firmware": "1.4.2", "antenna": "B"}))
    assert e.schema_version == 2
    assert e.firmware == "1.4.2"
    assert parse_event(encode({**VALID, "antenna": "B"})).sequence == 17, "a version 1 reader ignores new fields"


def test_rejects_a_version_it_does_not_know():
    assert reason(encode({**VALID, "schema_version": 3})) == "unsupported-version"


def test_rejects_invalid_measurements_with_a_reason():
    cases = {
        "not json": (b'{"schema_version": 1, "event_id": ', "malformed-json"),
        "not an object": (b"[1, 2]", "malformed-json"),
        "missing value": (encode({k: v for k, v in VALID.items() if k != "value"}), "missing-field"),
        "NaN": (encode(VALID).replace(b"21.5", b"NaN"), "invalid-value"),
        "Infinity": (encode(VALID).replace(b"21.5", b"Infinity"), "invalid-value"),
        "value as text": (encode({**VALID, "value": "21.5"}), "invalid-value"),
        "value as boolean": (encode({**VALID, "value": True}), "invalid-value"),
        "negative sequence": (encode({**VALID, "sequence": -1}), "invalid-field"),
        "fractional sequence": (encode({**VALID, "sequence": 1.5}), "invalid-field"),
        "no UTC offset": (encode({**VALID, "event_time": "2030-01-01T00:00:17"}), "invalid-field"),
        "not a time": (encode({**VALID, "event_time": "yesterday"}), "invalid-field"),
        "unknown quality": (encode({**VALID, "quality": "EXCELLENT"}), "invalid-field"),
        "unknown unit": (encode({**VALID, "unit": "furlongs"}), "invalid-field"),
        "bad event id": (encode({**VALID, "event_id": "42"}), "invalid-field"),
        "empty device": (encode({**VALID, "device_id": ""}), "invalid-field"),
        "NUL in a name": (encode({**VALID, "device_id": "sat\u000001"}), "invalid-field"),
        "sequence beyond bigint": (encode({**VALID, "sequence": 2**63}), "invalid-field"),
        "value beyond a float": (encode(VALID).replace(b"21.5", b"1" + b"0" * 400), "invalid-value"),
    }
    for name, (raw, expected) in cases.items():
        assert reason(raw) == expected, name
