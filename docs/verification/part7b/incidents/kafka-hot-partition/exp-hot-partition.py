"""Hot-partition reproduction for incident-kafka-hot-partition.

Runs on the host against the broker container p7b-hot-kafka (apache/kafka:4.1.0, single-node
KRaft, listener localhost:29092 published to the host). Python clients come from a temporary
venv (confluent-kafka, kafka-python). Usage, from the repository root:

    <venv>/python docs/verification/part7b/incidents/kafka-hot-partition/exp-hot-partition.py

Parts:
  A. Key placement: Java console producer (default partitioner) vs murmur2 computed in Python,
     kafka-python's murmur2, confluent-kafka murmur2_random, and confluent-kafka's default.
  B. Main run: 6 partitions, 1,000 readings/s, tenant t-017 sends 60 %. Consumers have a fixed
     service time of 2.5 ms (at most 400 records/s each). 3 consumers, then 6, then 7.
     kafka-consumer-groups --describe every ~25 s; consumer-side counts per partition.
  C. Key frequency of the hot partition, sampled with kafka-console-consumer.
  D. Adding partitions (6 -> 12) on a separate topic: where each key goes before and after.
  E. Salting the hot tenant's key over 12 buckets (crc32(device) mod 12), 6 consumers.
"""

import json
import os
import re
import subprocess
import sys
import threading
import time
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable
C = "p7b-hot-kafka"
BS = "localhost:29092"
K = "/opt/kafka/bin"


def sh(args, timeout=120, inp=None):
    r = subprocess.run(args, capture_output=True, text=True, timeout=timeout, input=inp)
    return (r.stdout + r.stderr).strip()


def kexec(tool, *args, timeout=120, inp=None):
    flags = ["-i"] if inp is not None else []
    return sh(["docker", "exec", *flags, C, f"{K}/{tool}", "--bootstrap-server", BS, *args], timeout, inp)


def mk(topic, partitions):
    print(kexec("kafka-topics.sh", "--create", "--topic", topic, "--partitions", str(partitions)))


def murmur2(data: bytes) -> int:
    """Java-compatible murmur2 as in org.apache.kafka.common.utils.Utils.murmur2."""
    m, r = 0x5BD1E995, 24
    length = len(data)
    h = (0x9747B28C ^ length) & 0xFFFFFFFF
    for i in range(length // 4):
        k = data[4 * i] | (data[4 * i + 1] << 8) | (data[4 * i + 2] << 16) | (data[4 * i + 3] << 24)
        k = (k * m) & 0xFFFFFFFF
        k ^= k >> r
        k = (k * m) & 0xFFFFFFFF
        h = (h * m) & 0xFFFFFFFF
        h ^= k
    extra, idx = length % 4, length & ~3
    if extra >= 3:
        h ^= data[idx + 2] << 16
    if extra >= 2:
        h ^= data[idx + 1] << 8
    if extra >= 1:
        h ^= data[idx]
        h = (h * m) & 0xFFFFFFFF
    h ^= h >> 13
    h = (h * m) & 0xFFFFFFFF
    h ^= h >> 15
    return h


def part_of(key, n):
    return (murmur2(key.encode()) & 0x7FFFFFFF) % n


def section(title):
    print(f"\n##### {title}", flush=True)


def describe(group, t0, label):
    out = kexec("kafka-consumer-groups.sh", "--describe", "--group", group)
    t = round(time.time() - t0, 1)
    print(f"--- describe at t={t}s ({label})")
    rows = {}
    for line in out.splitlines():
        if not line.strip():
            continue
        cols = line.split()
        # shorten the long consumer ids for readability
        print(re.sub(r"-([0-9a-f]{4})[0-9a-f]{4}-[0-9a-f-]{27}", r"-\1..", line))
        if cols[0] == group and cols[2].isdigit():
            cur = int(cols[3]) if cols[3].isdigit() else None
            rows[int(cols[2])] = (cur, int(cols[4]), cols[6] if len(cols) > 6 else "-")
    return t, rows


def rates(prev, cur):
    (t1, a), (t2, b) = prev, cur
    dt = t2 - t1
    print(f"--- per-partition rates between t={t1}s and t={t2}s ({dt:.1f} s), from offset deltas")
    print("PARTITION  IN/s  CONSUMED/s  LAG-CHANGE/s")
    for p in sorted(b):
        cin = (b[p][1] - a[p][1]) / dt
        cc = ((b[p][0] or 0) - (a[p][0] or 0)) / dt
        print(f"{p:>9} {cin:>5.0f} {cc:>11.0f} {cin - cc:>+13.0f}")


def start_consumer(name, group, topic, run_s, t0, log):
    f = open(log, "w")
    return subprocess.Popen([PY, os.path.join(HERE, "consumer.py"), name, group, topic, "2.5", str(run_s), str(t0)], stdout=f, stderr=subprocess.STDOUT), f


def wait_until(t0, at):
    d = t0 + at - time.time()
    if d > 0:
        time.sleep(d)


def versions():
    section("Versions")
    print("python", sys.version.split()[0])
    import confluent_kafka
    import kafka

    print("confluent-kafka", confluent_kafka.__version__, "librdkafka", confluent_kafka.libversion()[0])
    print("kafka-python", kafka.__version__)
    print("broker image apache/kafka:4.1.0, kafka-topics --version:", sh(["docker", "exec", C, f"{K}/kafka-topics.sh", "--version"]))


def part_a():
    section("A. Key placement on a 6-partition topic: Java default partitioner vs murmur2")
    keys = ["t-017", "t-003", "t-008", "t-021", "t-017#0", "t-017#5"]
    mk("hash-check", 6)
    lines = "\n".join(f"{k}:x" for k in keys) + "\n"
    kexec("kafka-console-producer.sh", "--topic", "hash-check", "--property", "parse.key=true", "--property", "key.separator=:", inp=lines)
    out = kexec("kafka-console-consumer.sh", "--topic", "hash-check", "--from-beginning", "--max-messages", str(len(keys)), "--property", "print.key=true", "--property", "print.partition=true", "--timeout-ms", "15000")
    java = {}
    for line in out.splitlines():
        m = re.match(r"Partition:(\d+)\s+(\S+)\s+x", line)
        if m:
            java[m.group(2)] = int(m.group(1))
    try:
        from kafka.partitioner.default import murmur2 as kp_murmur2
    except ImportError:  # moved in some versions
        from kafka.partitioner import murmur2 as kp_murmur2
    from confluent_kafka import Producer

    got = {"murmur2_random": {}, "default": {}}
    for mode in got:
        conf = {"bootstrap.servers": BS}
        if mode != "default":
            conf["partitioner"] = mode
        p = Producer(conf)
        for k in keys:
            p.produce("hash-check", key=k, value="y", on_delivery=lambda e, m, d=got[mode]: d.__setitem__(m.key().decode(), m.partition()))
        p.flush(15)
    print("KEY      java-console  murmur2(py)  kafka-python  confluent murmur2_random  confluent default")
    for k in keys:
        kp = (kp_murmur2(k.encode()) & 0x7FFFFFFF) % 6
        print(f"{k:<8} {java.get(k, '?'):>12} {part_of(k, 6):>12} {kp:>13} {got['murmur2_random'].get(k, '?'):>25} {got['default'].get(k, '?'):>18}")


def part_b():
    section("B. Main run: telemetry-readings, 6 partitions, 1,000 readings/s, t-017 = 60 %, 2.5 ms per record")
    mk("telemetry-readings", 6)
    print("expected partition of t-017 (murmur2 mod 6):", part_of("t-017", 6))
    bg = Counter(part_of(f"t-{i:03d}", 6) for i in range(1, 25) if i != 17)
    print("background tenants per partition (23 tenants, murmur2 mod 6):", dict(sorted(bg.items())))
    t0 = time.time()
    procs = []
    for i in (1, 2, 3):
        procs.append(start_consumer(f"agg-{i}", "telemetry-agg", "telemetry-readings", 175, t0, os.path.join(HERE, f".c{i}.log")))
    time.sleep(8)  # let the group form before records arrive
    t0p = time.time()
    prod_out = []
    pt = threading.Thread(target=lambda: prod_out.append(sh([PY, os.path.join(HERE, "producer.py"), "telemetry-readings", "1000", "150", "0.60"], timeout=400)))
    pt.start()
    snaps = []
    plan = [(25, "3 consumers"), (48, "3 consumers")]
    for at, label in plan:
        wait_until(t0p, at)
        snaps.append(describe("telemetry-agg", t0p, label))
    rates(snaps[0], snaps[1])
    print(">>> t=50s: scaling out to 6 consumers")
    wait_until(t0p, 50)
    for i in (4, 5, 6):
        procs.append(start_consumer(f"agg-{i}", "telemetry-agg", "telemetry-readings", 125, t0, os.path.join(HERE, f".c{i}.log")))
    for at, label in [(75, "6 consumers"), (98, "6 consumers")]:
        wait_until(t0p, at)
        snaps.append(describe("telemetry-agg", t0p, label))
    rates(snaps[2], snaps[3])
    print(">>> t=100s: scaling out to 7 consumers")
    wait_until(t0p, 100)
    procs.append(start_consumer("agg-7", "telemetry-agg", "telemetry-readings", 75, t0, os.path.join(HERE, ".c7.log")))
    for at, label in [(123, "7 consumers"), (147, "7 consumers")]:
        wait_until(t0p, at)
        snaps.append(describe("telemetry-agg", t0p, label))
    rates(snaps[4], snaps[5])
    pt.join()
    print("--- producer summary")
    print(prod_out[0])
    for p, f in procs:
        p.wait(timeout=120)
        f.close()
    print("--- consumer events (t is seconds since the consumers started; the producer started about 8 s later)")
    for i in range(1, 8):
        with open(os.path.join(HERE, f".c{i}.log")) as f:
            for line in f:
                ev = json.loads(line) if line.startswith("{") else {"raw": line.strip()}
                if ev.get("event") in ("assigned", "revoked", "closed") or "raw" in ev:
                    print(line.strip())
        # processed counts: summarise as records/s per partition per 25 s window
    print("--- consumer-side records processed per second, per partition and consumer (mean over each phase)")
    phases = [("3 consumers", 8 + 10, 8 + 48), ("6 consumers", 8 + 60, 8 + 98), ("7 consumers", 8 + 110, 8 + 147)]
    for name, a, b in phases:
        tot = Counter()
        owner = {}
        for i in range(1, 8):
            with open(os.path.join(HERE, f".c{i}.log")) as f:
                for line in f:
                    ev = json.loads(line)
                    if ev["event"] == "processed" and a <= ev["t"] <= b:
                        for p, n in ev["per_partition"].items():
                            tot[int(p)] += n
                            owner[int(p)] = ev["client"]
        dur = b - a
        cells = ", ".join(f"p{p}={tot[p] / dur:.0f}/s ({owner[p]})" for p in sorted(tot))
        print(f"{name} (t={a}..{b}): {cells}")
    for i in range(1, 8):
        os.remove(os.path.join(HERE, f".c{i}.log"))
    return part_of("t-017", 6)


def part_c(hot):
    section(f"C. Key frequency: sample of 3,000 records from partition {hot} and from partition {(hot + 1) % 6}")
    for p in (hot, (hot + 1) % 6):
        out = kexec("kafka-console-consumer.sh", "--topic", "telemetry-readings", "--partition", str(p), "--offset", "20000" if p == hot else "0", "--max-messages", "3000", "--property", "print.key=true", "--property", "print.value=false", "--timeout-ms", "20000")
        keys = Counter(l.strip() for l in out.splitlines() if l.startswith("t-"))
        n = sum(keys.values())
        print(f"partition {p}: {n} records sampled; top keys:", [(k, v, f"{v / n:.1%}") for k, v in keys.most_common(4)])


def part_d():
    section("D. Adding partitions: telemetry-alter, 6 -> 12; partition of each key before and after")
    mk("telemetry-alter", 6)
    from confluent_kafka import Producer

    tenants = [f"t-{i:03d}" for i in range(1, 25)]

    def place():
        got = {}
        p = Producer({"bootstrap.servers": BS, "partitioner": "murmur2_random"})
        for k in tenants:
            p.produce("telemetry-alter", key=k, value="z", on_delivery=lambda e, m: got.__setitem__(m.key().decode(), m.partition()))
        p.flush(15)
        return got

    before = place()
    print(kexec("kafka-topics.sh", "--alter", "--topic", "telemetry-alter", "--partitions", "12") or "altered to 12 partitions")
    time.sleep(3)
    after = place()
    moved = [k for k in tenants if before[k] != after[k]]
    print("t-017 before:", before["t-017"], "after:", after["t-017"])
    print(f"keys whose partition changed: {len(moved)} of {len(tenants)}:", ", ".join(f"{k} {before[k]}->{after[k]}" for k in moved))
    print("records of t-017 per partition after the change: all on", after["t-017"], "(one key, one partition)")
    print(kexec("kafka-topics.sh", "--describe", "--topic", "telemetry-alter").splitlines()[0])


def part_e():
    section("E. Salting: telemetry-salted, 6 partitions, t-017 keyed as t-017#<crc32(device) mod 12>, 6 consumers")
    mk("telemetry-salted", 6)
    print("bucket -> partition (murmur2 mod 6):", {b: part_of(f"t-017#{b}", 6) for b in range(12)})
    t0 = time.time()
    procs = [start_consumer(f"salt-{i}", "telemetry-agg-salted", "telemetry-salted", 95, t0, os.path.join(HERE, f".s{i}.log")) for i in range(1, 7)]
    time.sleep(10)
    t0p = time.time()
    prod_out = []
    pt = threading.Thread(target=lambda: prod_out.append(sh([PY, os.path.join(HERE, "producer.py"), "telemetry-salted", "1000", "75", "0.60", "12"], timeout=300)))
    pt.start()
    snaps = []
    for at in (30, 72):
        wait_until(t0p, at)
        snaps.append(describe("telemetry-agg-salted", t0p, "6 consumers, salted"))
    rates(snaps[0], snaps[1])
    pt.join()
    print("--- producer summary")
    print(prod_out[0])
    for p, f in procs:
        p.wait(timeout=120)
        f.close()
        os.remove(f.name)


if __name__ == "__main__":
    versions()
    part_a()
    hot = part_b()
    part_c(hot)
    part_d()
    part_e()
    section("done")
