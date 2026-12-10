"""Test fixtures: PostgreSQL and one Kafka broker in containers, started once per run.

Every test gets empty tables and its own topic and consumer group, so tests never see each
other's records. Docker (or another Testcontainers-compatible runtime) must be running;
Testcontainers removes the containers when the run ends and touches no other container.

Failures are simulated at exact points: a processor that raises a database error a set number of
times, a consumer closed without committing, a paused broker. See each test.
"""

from __future__ import annotations

import socket
import uuid
from collections.abc import Callable, Iterator
from datetime import timedelta

import psycopg
import pytest
from confluent_kafka.admin import AdminClient, NewTopic
from testcontainers.core.container import DockerContainer
from testcontainers.core.wait_strategies import LogMessageWaitStrategy
from testcontainers.postgres import PostgresContainer

from telemetry.processor import Processor, ProcessorConfig
from telemetry.queries import create_schema

THRESHOLDS = {"temp": (-10.0, 45.0), "bus-voltage": (26.5, 29.5)}


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="session")
def postgres() -> Iterator[PostgresContainer]:
    with PostgresContainer("postgres:17.6", driver=None) as pg:
        with psycopg.connect(pg.get_connection_url(), autocommit=True) as conn:
            create_schema(conn)
        yield pg


@pytest.fixture(scope="session")
def kafka() -> Iterator[DockerContainer]:
    """apache/kafka:4.4.0 in KRaft mode, advertised on a free local port."""
    port = _free_port()
    container = (
        DockerContainer("apache/kafka:4.4.0")
        .with_bind_ports(9092, port)
        .with_env("KAFKA_NODE_ID", "1")
        .with_env("KAFKA_PROCESS_ROLES", "broker,controller")
        .with_env("KAFKA_LISTENERS", "PLAINTEXT://:9092,CONTROLLER://:9093")
        .with_env("KAFKA_ADVERTISED_LISTENERS", f"PLAINTEXT://localhost:{port}")
        .with_env("KAFKA_CONTROLLER_LISTENER_NAMES", "CONTROLLER")
        .with_env("KAFKA_LISTENER_SECURITY_PROTOCOL_MAP", "CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT")
        .with_env("KAFKA_CONTROLLER_QUORUM_VOTERS", "1@localhost:9093")
        .with_env("KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR", "1")
        .with_env("KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR", "1")
        .with_env("KAFKA_TRANSACTION_STATE_LOG_MIN_ISR", "1")
        .with_env("KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS", "0")
        .waiting_for(LogMessageWaitStrategy("Kafka Server started"))
    )
    with container:
        container.bootstrap = f"localhost:{port}"  # type: ignore[attr-defined]
        yield container


@pytest.fixture(scope="session")
def bootstrap(kafka: DockerContainer) -> str:
    return kafka.bootstrap  # type: ignore[attr-defined]


@pytest.fixture
def dsn(postgres: PostgresContainer) -> str:
    url = postgres.get_connection_url()
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute("truncate alert, reading, rejected_event restart identity")
    return url


@pytest.fixture
def db(dsn: str) -> Iterator[psycopg.Connection]:
    with psycopg.connect(dsn, autocommit=True) as conn:
        yield conn


@pytest.fixture
def config() -> ProcessorConfig:
    return ProcessorConfig(thresholds=THRESHOLDS, allowed_lateness=timedelta(minutes=5))


@pytest.fixture
def processor(dsn: str, config: ProcessorConfig) -> Iterator[Processor]:
    p = Processor(dsn, config)
    yield p
    p.close()


@pytest.fixture
def topic(bootstrap: str) -> str:
    """A new topic with three partitions for this test."""
    name = f"telemetry-{uuid.uuid4().hex[:12]}"
    admin = AdminClient({"bootstrap.servers": bootstrap})
    for f in admin.create_topics([NewTopic(name, num_partitions=3, replication_factor=1)]).values():
        f.result(timeout=30)
    return name


@pytest.fixture
def group() -> Callable[[], str]:
    return lambda: f"group-{uuid.uuid4().hex[:12]}"


class FlakyDatabase(Processor):
    """A processor whose database is unavailable for the next ``failures`` calls: each raises
    psycopg.OperationalError before anything is written, as a dropped connection would."""

    def __init__(self, *args, failures: int = 0, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        self.failures = failures
        self.calls = 0

    def process(self, raw, ingested_at):
        self.calls += 1
        if self.failures > 0:
            self.failures -= 1
            raise psycopg.OperationalError("simulated: database unavailable")
        return super().process(raw, ingested_at)


class SimulatedCrash(BaseException):
    """Stands for the process dying: not an exception the code under test may handle."""
