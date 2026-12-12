"""Telemetry aggregator consumer used by exp-hot-partition.py (confluent-kafka).

Usage: python consumer.py <client-id> <group> <topic> <service-ms> <run-seconds>

Each record is a JSON reading {"tenant", "device", "seq", "ts", "temp_c"}. The consumer
parses it and folds it into a per-(tenant, device, minute) aggregate, then waits until a
fixed service time per record has elapsed (pacing), so one consumer process handles at
most 1000 / service-ms records per second, as a CPU-bound Python worker would. It prints
one JSON line per event: assignment changes and, every 5 s, records processed per partition.
"""

import json
import sys
import time

from confluent_kafka import Consumer

client, group, topic, service_ms, run_s = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5])
service = service_ms / 1000.0
T0 = float(sys.argv[6]) if len(sys.argv) > 6 else time.time()


def emit(event, **kw):
    print(json.dumps({"t": round(time.time() - T0, 1), "client": client, "event": event, **kw}), flush=True)


def on_assign(c, parts):
    emit("assigned", partitions=sorted(p.partition for p in parts))


def on_revoke(c, parts):
    emit("revoked", partitions=sorted(p.partition for p in parts))


c = Consumer(
    {
        "bootstrap.servers": "localhost:29092",
        "group.id": group,
        "client.id": client,
        "auto.offset.reset": "earliest",
        "enable.auto.commit": True,
        "auto.commit.interval.ms": 5000,
    }
)
c.subscribe([topic], on_assign=on_assign, on_revoke=on_revoke)

aggregates = {}
counts = {}
next_free = time.time()
last_report = time.time()
end = time.time() + run_s
while time.time() < end:
    msg = c.poll(0.2)
    now = time.time()
    if now - last_report >= 5:
        emit("processed", per_partition={str(k): v for k, v in sorted(counts.items())}, seconds=round(now - last_report, 1))
        counts = {}
        last_report = now
    if msg is None or msg.error():
        next_free = max(next_free, time.time())  # idle: do not bank unused time
        continue
    r = json.loads(msg.value())
    k = (r["tenant"], r["device"], r["ts"] // 60)
    a = aggregates.setdefault(k, [0, 0.0, -1e9])
    a[0] += 1
    a[1] += r["temp_c"]
    a[2] = max(a[2], r["temp_c"])
    counts[msg.partition()] = counts.get(msg.partition(), 0) + 1
    # pacing: a backlogged consumer averages exactly 1 / service records per second, even
    # when a single sleep overshoots (Windows timers), because the schedule is not reset
    next_free = max(next_free, now - 0.05) + service  # at most 50 ms of banked time
    delay = next_free - time.time()
    if delay > 0:
        time.sleep(delay)
c.close()
emit("closed")
