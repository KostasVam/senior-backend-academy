"""The generator is deterministic and injects exactly the faults it is asked for."""

from collections import Counter
from datetime import timedelta

from telemetry.events import parse_event
from telemetry.generator import SENSOR_KINDS, GeneratorConfig, generate, sensor_kind

FAULTS = GeneratorConfig(seed=7, devices=2, readings_per_sensor=30, gaps=3, delayed=4, duplicates=5, invalid=4, anomalies=2)


def test_the_same_seed_gives_the_same_emissions():
    assert generate(FAULTS) == generate(FAULTS)


def test_another_seed_gives_other_emissions():
    other = GeneratorConfig(**{**FAULTS.__dict__, "seed": 8})
    assert [e.payload for e in generate(FAULTS)] != [e.payload for e in generate(other)]


def test_injects_exactly_the_configured_faults():
    emissions = generate(FAULTS)
    kinds = Counter(e.kind for e in emissions)
    readings = 2 * 3 * 30
    assert kinds == {"normal": readings - 3 - 4, "delayed": 4, "duplicate": 5, "invalid": 4}
    ids = Counter(e.event.event_id for e in emissions if e.event is not None)
    assert len(ids) == readings - 3, "every reading but the gaps is sent"
    assert sum(1 for n in ids.values() if n == 2) == 5, "five readings are sent twice"
    out_of_range = {e.event.event_id for e in emissions if e.event is not None
                    and not SENSOR_KINDS[sensor_kind(e.event.sensor_id)][1] <= e.event.value <= SENSOR_KINDS[sensor_kind(e.event.sensor_id)][2]}
    assert len(out_of_range) == 2, "two readings far outside their normal range (unless never sent)"


def test_delayed_readings_arrive_after_newer_ones_and_keep_their_event_time():
    emissions = generate(FAULTS)
    for i, e in enumerate(emissions):
        if e.kind != "delayed":
            continue
        assert e.arrives_at - e.event.event_time == FAULTS.delay
        assert parse_event(e.payload).event_time == e.event.event_time
        if e.event.sequence < FAULTS.readings_per_sensor - 1:
            newer = [x for x in emissions[:i] if x.event is not None and x.event.device_id == e.event.device_id
                     and x.event.sensor_id == e.event.sensor_id and x.event.sequence > e.event.sequence]
            assert newer, "a delayed reading arrives after the newer readings of its sensor"
    assert [e.arrives_at for e in emissions] == sorted(e.arrives_at for e in emissions)
    assert all(e.arrives_at - e.event.event_time <= timedelta(seconds=3) for e in emissions if e.kind == "normal")
