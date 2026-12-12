"""Skewed telemetry producer used by exp-hot-partition.py (confluent-kafka).

Usage: python producer.py <topic> <records-per-second> <seconds> <hot-share> [salt-buckets]

Keys are tenant ids. One tenant (t-017) sends <hot-share> of all readings; 23 other tenants
share the rest equally. With salt-buckets > 0 the hot tenant's key becomes
"t-017#<crc32(device) mod buckets>", so each device stays in one bucket.
The producer uses partitioner=murmur2_random, which places keyed records like the Java
client's default partitioner (librdkafka's own default, consistent_random, uses CRC32).
At the end it prints the records sent per key and per partition (from delivery reports).
"""

import json
import random
import sys
import time
import zlib
from collections import Counter

from confluent_kafka import Producer

topic, rate, seconds, hot_share = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4])
buckets = int(sys.argv[5]) if len(sys.argv) > 5 else 0
HOT = "t-017"
OTHERS = [f"t-{i:03d}" for i in range(1, 25) if i != 17]
rng = random.Random(7)
seq = Counter()
by_key = Counter()
by_partition = Counter()
key_partition = {}


def delivered(err, msg):
    if err is None:
        by_partition[msg.partition()] += 1
        key_partition[msg.key().decode()] = msg.partition()


p = Producer({"bootstrap.servers": "localhost:29092", "partitioner": "murmur2_random", "linger.ms": 5})
start = time.time()
sent = 0
total = int(rate * seconds)
while sent < total:
    due = start + sent / rate
    if time.time() < due:
        time.sleep(max(0.0, due - time.time()))
    if rng.random() < hot_share:
        tenant, device = HOT, f"{HOT}-d{rng.randrange(5000):04d}"
    else:
        tenant = rng.choice(OTHERS)
        device = f"{tenant}-d{rng.randrange(200):03d}"
    key = tenant
    if tenant == HOT and buckets:
        key = f"{HOT}#{zlib.crc32(device.encode()) % buckets}"
    seq[device] += 1
    value = {"tenant": tenant, "device": device, "seq": seq[device], "ts": int(time.time()), "temp_c": round(rng.uniform(-5, 40), 1)}
    p.produce(topic, key=key, value=json.dumps(value), on_delivery=delivered)
    by_key[key] += 1
    sent += 1
    if sent % 200 == 0:
        p.poll(0)
p.flush(30)
elapsed = time.time() - start
print(json.dumps({"event": "producer-done", "sent": sent, "seconds": round(elapsed, 1)}))
print(json.dumps({"event": "per-partition", "records": {str(k): v for k, v in sorted(by_partition.items())}}))
top = by_key.most_common(6)
print(json.dumps({"event": "top-keys", "keys": [[k, v, round(v / sent, 3), key_partition.get(k)] for k, v in top]}))
print(json.dumps({"event": "key-partition", "map": dict(sorted(key_partition.items()))}))
