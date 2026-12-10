"""The whole pipeline through Kafka: ingest, partitioning, consumption, restarts and failures."""

from collections import defaultdict
import psycopg
import pytest
from confluent_kafka import Consumer, TopicPartition

from conftest import FlakyDatabase, SimulatedCrash
from telemetry.consumer import TelemetryConsumer
from telemetry.generator import GeneratorConfig, generate
from telemetry.ingest import partition_key, producer, publish
from telemetry.processor import Processor
from telemetry.queries import counts, missing_sequences

SMALL = GeneratorConfig(seed=11, devices=3, readings_per_sensor=8)


def read_all(bootstrap: str, topic: str) -> list:
    """Every record of the topic, read from the start without a group."""
    c = Consumer({"bootstrap.servers": bootstrap, "group.id": "reader", "enable.auto.commit": False})
    parts = [TopicPartition(topic, p) for p in c.list_topics(topic, timeout=10).topics[topic].partitions]
    ends = {tp.partition: c.get_watermark_offsets(tp, timeout=10)[1] for tp in parts}
    c.assign([TopicPartition(topic, tp.partition, 0) for tp in parts])
    out = []
    while sum(ends.values()) > len(out):
        m = c.poll(5)
        assert m is not None, "could not read the topic to its end"
        if not m.error():
            out.append(m)
    c.close()
    return out


def consumer(bootstrap, topic, group_id, proc, **kw) -> TelemetryConsumer:
    return TelemetryConsumer(bootstrap, topic, group_id, proc, sleep=lambda s: None, **kw)


def test_ingest_validates_at_the_edge_and_keys_records_by_device(bootstrap, topic):
    emissions = generate(GeneratorConfig(seed=5, devices=3, readings_per_sensor=5, invalid=3))
    result = publish(producer(bootstrap), topic, emissions)
    assert result.published == 3 * 3 * 5
    assert sorted(result.rejected) == ["invalid-field", "malformed-json", "missing-field"]
    assert result.undelivered == 0
    records = read_all(bootstrap, topic)
    assert len(records) == 45, "invalid messages are not published"
    partitions = defaultdict(set)
    for r in records:
        partitions[r.key().decode()].add(r.partition())
    assert sorted(partitions) == ["sat-01", "sat-02", "sat-03"]
    assert all(len(p) == 1 for p in partitions.values()), "one device, one partition"
    sent = {e.payload: e.arrives_at.isoformat().encode() for e in emissions}
    assert all(dict(r.headers())["ingested-at"] == sent[r.value()] for r in records), "each record carries its ingestion time"


def test_the_pipeline_stores_each_event_once_despite_faults(bootstrap, topic, group, dsn, config, db):
    cfg = GeneratorConfig(seed=21, devices=3, readings_per_sensor=12, gaps=4, delayed=5, duplicates=6, anomalies=2)
    emissions = generate(cfg)
    publish(producer(bootstrap), topic, emissions)
    proc = Processor(dsn, config)
    c = consumer(bootstrap, topic, group(), proc)
    try:
        assert c.run(max_messages=len(emissions)) == len(emissions)
        assert sum(c.lag().values()) == 0
    finally:
        c.close()
        proc.close()
    total = 3 * 3 * 12
    assert counts(db)["readings"] == total - 4
    assert counts(db)["late"] == 5
    assert proc.metrics.duplicates_total == 6
    sent = defaultdict(set)
    for e in emissions:
        sent[(e.event.device_id, e.event.sensor_id)].add(e.event.sequence)
    # A reading never sent is a visible gap unless it is the first or last of its sensor.
    expected = {k: [s for s in range(min(v), max(v)) if s not in v] for k, v in sent.items()}
    assert {k: missing_sequences(db, *k) for k in sent} == expected
    assert sum(len(v) for v in expected.values()) >= 1, "the run has visible gaps"


def test_an_invalid_record_is_set_aside_and_the_partition_keeps_going(bootstrap, topic, group, dsn, config, db):
    good = generate(GeneratorConfig(seed=2, devices=1, readings_per_sensor=1, sensors=("temp-1",)))[0]
    p = producer(bootstrap)
    # Records that bypassed validation (an old producer, a bug): same key, ahead of a valid one.
    for raw in (b"not json at all", b'{"schema_version": 9}'):
        p.produce(topic, key="sat-01", value=raw)
    p.produce(topic, key="sat-01", value=good.payload)
    assert p.flush(10) == 0
    proc = Processor(dsn, config)
    c = consumer(bootstrap, topic, group(), proc)
    try:
        assert c.run(max_messages=3) == 3
        assert sum(c.lag().values()) == 0
    finally:
        c.close()
        proc.close()
    assert db.execute("select reason from rejected_event order by id").fetchall() == [("malformed-json",), ("missing-field",)]
    assert counts(db)["readings"] == 1


def test_a_consumer_restart_loses_nothing_and_stores_nothing_twice(bootstrap, topic, group, dsn, config, db):
    emissions = generate(SMALL)
    publish(producer(bootstrap), topic, emissions)
    group_id = group()

    class CrashAfterStoring(Processor):
        """Stores the fifth record it sees and then dies, before the consumer commits its offset."""

        seen = 0

        def process(self, raw, ingested_at):
            outcome = super().process(raw, ingested_at)
            CrashAfterStoring.seen += 1
            if CrashAfterStoring.seen == 5:
                raise SimulatedCrash()
            return outcome

    first = CrashAfterStoring(dsn, config)
    c1 = consumer(bootstrap, topic, group_id, first)
    with pytest.raises(SimulatedCrash):
        c1.run()
    c1.close()
    first.close()
    assert counts(db)["readings"] == 5

    second = Processor(dsn, config)
    c2 = consumer(bootstrap, topic, group_id, second)
    try:
        c2.run(idle_timeout_s=5)
        assert sum(c2.lag().values()) == 0
    finally:
        c2.close()
        second.close()
    assert counts(db)["readings"] == len(emissions)
    assert second.metrics.duplicates_total >= 1, "the record stored before the crash came again"


def test_a_temporary_database_failure_is_retried_without_losing_the_record(bootstrap, topic, group, dsn, config, db):
    publish(producer(bootstrap), topic, generate(SMALL))
    proc = FlakyDatabase(dsn, config, failures=3)
    c = consumer(bootstrap, topic, group(), proc, db_attempts=5)
    try:
        c.run(idle_timeout_s=5)
        assert c.db_retries_total == 3
        assert sum(c.lag().values()) == 0
    finally:
        c.close()
        proc.close()
    assert counts(db)["readings"] == len(generate(SMALL))


def test_a_database_that_stays_down_stops_the_consumer_without_committing(bootstrap, topic, group, dsn, config, db):
    emissions = generate(SMALL)
    publish(producer(bootstrap), topic, emissions)
    group_id = group()
    down = FlakyDatabase(dsn, config, failures=10)
    c1 = consumer(bootstrap, topic, group_id, down, db_attempts=3)
    with pytest.raises(psycopg.OperationalError):
        c1.run()
    lag = sum(c1.lag().values())
    c1.close()
    down.close()
    assert lag == len(emissions), "nothing was committed"
    assert counts(db)["readings"] == 0

    up = Processor(dsn, config)
    c2 = consumer(bootstrap, topic, group_id, up)
    try:
        c2.run(idle_timeout_s=5)
    finally:
        c2.close()
        up.close()
    assert counts(db)["readings"] == len(emissions)


def test_lag_measures_the_backlog_per_partition(bootstrap, topic, group, dsn, config):
    emissions = generate(SMALL)
    publish(producer(bootstrap), topic, emissions)
    proc = Processor(dsn, config)
    c = consumer(bootstrap, topic, group(), proc)
    try:
        before = c.lag()
        assert sum(before.values()) == len(emissions)
        assert len(before) == 3
        c.run(max_messages=10)
        assert sum(c.lag().values()) == len(emissions) - 10
        c.run(idle_timeout_s=5)
        assert c.lag() == {0: 0, 1: 0, 2: 0}
    finally:
        c.close()
        proc.close()


def test_a_full_producer_queue_makes_ingest_wait_instead_of_dropping(bootstrap, topic):
    emissions = generate(GeneratorConfig(seed=9, devices=4, readings_per_sensor=50))
    small = producer(bootstrap, **{"queue.buffering.max.messages": 10, "linger.ms": 50})
    result = publish(small, topic, emissions)
    assert result.waits_for_space > 0, "the queue filled up"
    assert result.published == len(emissions)
    assert len(read_all(bootstrap, topic)) == len(emissions)


def test_an_unavailable_broker_is_reported_not_silently_lost(kafka, bootstrap, topic):
    emissions = generate(GeneratorConfig(seed=4, devices=1, readings_per_sensor=3, sensors=("temp-1",)))
    p = producer(bootstrap, **{"message.timeout.ms": 3000})
    kafka.get_wrapped_container().pause()
    try:
        result = publish(p, topic, emissions, flush_timeout_s=15)
    finally:
        kafka.get_wrapped_container().unpause()
    assert result.published == 0
    assert result.undelivered == 3
    again = publish(producer(bootstrap), topic, emissions)
    assert again.published == 3, "sent again once the broker is back"


def test_the_partition_key_maps_each_strategy_to_its_key():
    e = generate(GeneratorConfig(seed=1, devices=1, readings_per_sensor=1, sensors=("temp-1",)))[0].event
    assert partition_key(e, "device") == "sat-01"
    assert partition_key(e, "sensor") == "sat-01/temp-1"
    assert partition_key(e, "constant") == "all"
    with pytest.raises(ValueError):
        partition_key(e, "random")
