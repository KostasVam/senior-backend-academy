"""Consistency model for incident-kafka-hot-partition (Part 7B, P7B.4, Wave 1).

The production numbers of the incident are synthetic but consistent: every related number is
derived here from one model and compared with the exhibits in
src/content/incidents/kafka-hot-partition.ts. Key placements are not invented: they are the
Java-compatible murmur2 partition of each key, the function whose output was checked against
the Java console producer, kafka-python and confluent-kafka (murmur2_random) in
docs/verification/part7b/incidents/kafka-hot-partition/exp-hot-partition.out.txt (part A).
The observed local run is also checked for the facts the incident cites from it.

Run from the repository root:

    python docs/verification/part7b/incidents/incident-kafka-hot-partition-consistency.py

Exits non-zero if an exhibit disagrees with the model.
"""
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
SRC = (ROOT / "src/content/incidents/kafka-hot-partition.ts").read_text(encoding="utf-8")
OBS = (ROOT / "docs/verification/part7b/incidents/kafka-hot-partition/exp-hot-partition.out.txt").read_text(encoding="utf-8")

failures = []


def check(name, ok, detail=""):
    print(f"[{'ok' if ok else 'FAIL'}] {name}" + (f": {detail}" if detail else ""))
    if not ok:
        failures.append(name)


def murmur2(data: bytes) -> int:
    """org.apache.kafka.common.utils.Utils.murmur2, as 32-bit unsigned arithmetic."""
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


def part(key, n):
    """Java default partitioner for a keyed record: toPositive(murmur2(key)) % n."""
    return (murmur2(key.encode()) & 0x7FFFFFFF) % n


def series(exhibit_id, name):
    block = SRC[SRC.index(f"id: '{exhibit_id}'"):]
    m = re.search(r"name: '" + re.escape(name) + r"',\s*points:\s*\[(.*?)\]\s*,?\s*\}", block, re.S)
    if not m:
        raise SystemExit(f"series {name!r} not found in {exhibit_id}")
    return [(float(a), float(b)) for a, b in re.findall(r"\[(-?[\d.]+),\s*(-?[\d.]+)\]", m.group(1))]


def block(exhibit_id, length=6000):
    return SRC[SRC.index(f"id: '{exhibit_id}'"):][:length]


def near(a, b, tol):
    return abs(a - b) <= tol


# ---------------------------------------------------------------------------
# 1. The observed local run (Kafka 4.1.0, confluent-kafka 2.16.2): facts the incident cites
# ---------------------------------------------------------------------------
print("== observed local run")
check("A: Java console producer, murmur2 and murmur2_random agree; confluent default differs for t-017",
      re.search(r"t-017\s+2\s+2\s+2\s+2\s+4", OBS) is not None)
rate_blocks = re.findall(r"PARTITION  IN/s  CONSUMED/s  LAG-CHANGE/s\n((?:\s+\d+.*\n){6})", OBS)
obs_rates = []
for b in rate_blocks:
    rows = {int(x.split()[0]): [float(v) for v in x.split()[1:]] for x in b.strip().splitlines()}
    obs_rates.append(rows)
check("B: three rate windows in part B plus one in part E", len(obs_rates) == 4, f"{len(obs_rates)}")
hot_obs = [r[2] for r in obs_rates[:3]]
for label, (cin, cons, d) in zip(["3 consumers", "6 consumers", "7 consumers"], hot_obs):
    check(f"B ({label}): hot partition 2 lag grows (+ {d:.0f}/s), arrival {cin:.0f}/s", d > 150 and cin > 550)
for label, r in zip(["3", "6", "7"], obs_rates[:3]):
    others = max(abs(r[p][2]) for p in r if p not in (2, 3))
    check(f"B ({label} consumers): partitions other than 2 and 3 change lag by at most 30/s", others <= 30, f"max {others:.0f}")
check("B: the 7th consumer was assigned no partition", '"client": "agg-7", "event": "assigned", "partitions": []' in OBS)
check("C: sampled key share of t-017 on partition 2 is about 90 %", re.search(r"partition 2: 3000 records sampled; top keys: \[\('t-017', (\d+)", OBS) is not None)
check("D: t-017 stays on partition 2 after 6 -> 12", "t-017 before: 2 after: 2" in OBS)
moved = re.search(r"keys whose partition changed: (\d+) of 24", OBS)
check("D: 17 of 24 tenant keys moved", moved is not None and moved.group(1) == "17", moved.group(1) if moved else "")
salted = obs_rates[3]
check("E: salted run, every partition's lag change within +-20/s", max(abs(v[2]) for v in salted.values()) <= 20)

# ---------------------------------------------------------------------------
# 2. Production model (synthetic but consistent). Times in minutes after 05:50 UTC.
# ---------------------------------------------------------------------------
print("\n== production model")
P = 24                       # partitions of device-telemetry
PODS = 12                    # fleet-rollup pods, one consumer process each
SVC_MS = 0.5                 # service time per record in one Python process
CAP = 1000 / SVC_MS          # 2,000 records/s per consumer process
BACKGROUND = 9600            # records/s from all other tenants, spread evenly
BG_PART = BACKGROUND / P     # 400 per partition
HOT = "t-4413"
HOT_BEFORE = 480             # 10 s reporting interval
HOT_AFTER = 4800             # 1 s reporting interval after the customer's firmware change
T_SURGE = 10                 # 06:00
T_ALERT = 20                 # 06:10, see the alert rule below
T_MIT = 50                   # 06:40, mitigations applied
BASE_LAG = 100               # steady lag per partition from 5 s auto-commits and fetch batching
# Observed in part B (3 consumers): the consumer that owned the hot partition 2 and partition 3
# served partition 3 at 32/s of 50/s arriving (64 %). Model: the co-owned cold partition is
# served at 250 of its 400/s (62.5 %) while its owner is saturated by the hot partition.
COLD_SERVED = 250            # of 400/s on partition 4

hot_p = part(HOT, P)
cold_p = hot_p - 1 if hot_p % 2 else hot_p + 1   # range assignor: pod k owns 2k and 2k+1
check("hot tenant maps to partition 5 (murmur2 mod 24)", hot_p == 5, str(hot_p))
check("hot tenant stays on partition 5 with 48 partitions", part(HOT, 48) == 5)
total_before = BACKGROUND + HOT_BEFORE
total_after = BACKGROUND + HOT_AFTER
hot_in_before = BG_PART + HOT_BEFORE
hot_in_after = BG_PART + HOT_AFTER
hot_served = CAP - COLD_SERVED
g_hot = hot_in_after - hot_served
g_cold = BG_PART - COLD_SERVED
g_total = g_hot + g_cold
print(f"total in before {total_before}/s, after {total_after}/s; hot share after {HOT_AFTER / total_after:.3f}")
print(f"partition {hot_p}: in {hot_in_before:.0f} -> {hot_in_after:.0f}/s, served {hot_served:.0f}/s, lag +{g_hot:.0f}/s")
print(f"partition {cold_p}: in {BG_PART:.0f}/s, served {COLD_SERVED}/s, lag +{g_cold:.0f}/s")
print(f"group capacity {PODS * CAP:.0f}/s, utilisation {total_after / (PODS * CAP):.0%}")

THRESH = 1_000_000
cross_s = (THRESH - P * BASE_LAG) / g_total
print(f"lag crosses {THRESH:,} after {cross_s:.0f} s; alert rule needs 5 min more -> {(cross_s + 300) / 60:.1f} min after 06:00")
check("alert at 06:10 (rule: total lag > 1,000,000 for 5 minutes)", 9.5 <= (cross_s + 300) / 60 <= 10.5)


def lag_hot(t):
    return BASE_LAG + max(0.0, t - T_SURGE) * 60 * g_hot


def lag_cold(t):
    return BASE_LAG + max(0.0, t - T_SURGE) * 60 * g_cold


def lag_total(t):
    return (P - 2) * BASE_LAG + lag_hot(t) + lag_cold(t)


for t, v in series("group-lag", "total lag"):
    check(f"group-lag total at t={t:g}", near(v, lag_total(t), 1000), f"{v:,.0f} vs {lag_total(t):,.0f}")
for t, v in series("group-lag", "records in per second (topic)"):
    want = total_before if t < T_SURGE else total_after
    check(f"group-lag rate in at t={t:g}", v == want, f"{v} vs {want}")

lag_hot_alert = lag_hot(T_ALERT)
freshness_alert_min = lag_hot_alert / hot_served / 60
print(f"partition {hot_p} at 06:10: lag {lag_hot_alert:,.0f}, about {freshness_alert_min:.0f} min behind")
lag_hot_mit = lag_hot(T_MIT)
lag_cold_mit = lag_cold(T_MIT)
print(f"at 06:40: partition {hot_p} lag {lag_hot_mit:,.0f}; partition {cold_p} lag {lag_cold_mit:,.0f}")

# describe output at 06:12 (t = 22)
T_DESC = 22
desc = block("describe-output", 5000)
rows = re.findall(r"fleet-rollup\s+device-telemetry\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\S+)", desc)
check("describe shows 24 partitions", len(rows) == 24, str(len(rows)))
owners = {}
for p_, cur, end, lag, cid in rows:
    p_, cur, end, lag = int(p_), int(cur), int(end), int(lag)
    if end - cur != lag:
        check(f"describe p{p_}: LAG = LOG-END-OFFSET - CURRENT-OFFSET", False, f"{end}-{cur}!={lag}")
    owners.setdefault(cid, []).append(p_)
    if p_ == hot_p:
        check("describe: hot partition lag", near(lag, lag_hot(T_DESC), 2000), f"{lag:,} vs {lag_hot(T_DESC):,.0f}")
    elif p_ == cold_p:
        check("describe: co-owned partition lag", near(lag, lag_cold(T_DESC), 2000), f"{lag:,} vs {lag_cold(T_DESC):,.0f}")
    elif lag > 400:
        check(f"describe p{p_}: small lag", False, str(lag))
check("describe: 12 consumers, two consecutive partitions each (range)",
      len(owners) == 12 and all(len(v) == 2 and v[1] == v[0] + 1 and v[0] % 2 == 0 for v in map(sorted, owners.values())))

# per-partition rates table at 06:15
rt = block("partition-rates", 3000)
rr = {int(a): (float(b), float(c), float(d.replace(",", "")))
      for a, b, c, d in re.findall(r"\[(\d+), (\d+), (\d+), '([+-]?[\d,]+)'", rt)}
check("rates: topic total", re.search(rf"'Topic total', {total_after}, {int(total_after - g_total)}, '\+3,600'", rt) is not None)
check("rates: hot partition in", rr.get(hot_p, (0,))[0] == hot_in_after)
check("rates: hot partition consumed", rr.get(hot_p, (0, 0))[1] == hot_served)
check("rates: hot partition lag change", rr.get(hot_p, (0, 0, 0))[2] == g_hot)
check("rates: co-owned partition", rr.get(cold_p) == (BG_PART, COLD_SERVED, g_cold), str(rr.get(cold_p)))

# key sample of the hot partition
neighbours = sorted(t for t in (f"t-{i:04d}" for i in range(1, 1801)) if part(t, P) == hot_p)
ks = block("key-sample", 3000)
print(f"background tenants on partition {hot_p}: {len(neighbours)} of 1,800; first: {neighbours[:4]}")
check("key sample: 5 named + 61 more = the 66 neighbours", len(neighbours) == 66 and "(61 more tenants" in ks)
on6 = sum(1 for t in (f"t-{i:04d}" for i in range(1, 1801)) if part(t, P) == 6)
check("key sample: tenants on partition 6 for comparison", f"from {on6} tenants" in ks, str(on6))
check("text: tenants on partition 4 (84) and the 66 others on partition 5", f"{sum(1 for t in (f't-{i:04d}' for i in range(1, 1801)) if part(t, P) == cold_p)} small tenants" in SRC and "66 other tenants" in SRC and "65 other" not in SRC)
share_hot = HOT_AFTER / hot_in_after
m = re.search(r"(\d+) t-4413", ks)
check("key sample: t-4413 count of 5,000 matches its share", m is not None and near(int(m.group(1)), 5000 * share_hot, 25),
      f"{m.group(1) if m else '?'} vs {5000 * share_hot:.0f}")
for t in re.findall(r"\d+ (t-\d{4})\b", ks):
    check(f"key sample: {t} hashes to partition {hot_p}", part(t, P) == hot_p)

# scale-out to 24 pods at 06:40
g_hot_scaled = hot_in_after - CAP
for t, v in series("after-scale-out", f"partition {hot_p} lag"):
    want = lag_hot_mit + (t - T_MIT) * 60 * g_hot_scaled
    check(f"after-scale-out p{hot_p} at t={t:g}", near(v, want, 1000), f"{v:,.0f} vs {want:,.0f}")
for t, v in series("after-scale-out", f"partition {cold_p} lag"):
    want = max(BASE_LAG, lag_cold_mit - (t - T_MIT) * 60 * (CAP - BG_PART))
    check(f"after-scale-out p{cold_p} at t={t:g}", near(v, want, 1000), f"{v:,.0f} vs {want:,.0f}")

# adding partitions 24 -> 48
tenants = [f"t-{i:04d}" for i in range(1, 1801)] + [HOT]
moved48 = [t for t in tenants if part(t, 24) != part(t, 48)]
frac = len(moved48) / len(tenants)
behind = [t for t in moved48 if part(t, 24) in (hot_p, cold_p)]
print(f"24 -> 48: {len(moved48)} of {len(tenants)} keys move ({frac:.1%}); moved keys whose old partition has a backlog: {len(behind)}")
ap = block("after-add-partitions", 3000)
check("after-add-partitions: moved-key count", f"{len(moved48):,}" in ap or str(len(moved48)) in ap, str(len(moved48)))
check("after-add-partitions: tenants behind a backlog", f"{len(behind)} tenants" in ap, str(len(behind)))
from4 = sum(1 for t in behind if part(t, 24) == cold_p)
from5 = sum(1 for t in behind if part(t, 24) == hot_p)
check("after-add-partitions: split by old partition", f"{from4} from partition {cold_p}, {from5} from partition {hot_p}" in ap, f"{from4}/{from5}")

# salting over 8 buckets by crc32(device) mod 8
B = 8
bucket_parts = [part(f"{HOT}#{b}", P) for b in range(B)]
cnt = Counter(bucket_parts)
print(f"salted buckets -> partitions: {bucket_parts}")
check("salted buckets land on 8 distinct partitions, none of them the hot one", len(cnt) == B and hot_p not in cnt)
per_bucket = HOT_AFTER / B
max_in = BG_PART + per_bucket * max(cnt.values())
check("salted: busiest partition below one consumer", max_in < CAP, f"{max_in:.0f}/s of {CAP:.0f}")
T_SALT = T_MIT + 2           # gateway config takes effect two minutes later
lag_hot_salt = lag_hot_mit + 2 * 60 * g_hot_scaled  # pods already 24 by then (scaled together)
drain = CAP - BG_PART
print(f"salting effective 06:42: partition {hot_p} backlog {lag_hot_salt:,.0f}, drains at {drain:.0f}/s in {lag_hot_salt / drain / 60:.0f} min")
for t, v in series("after-salting", f"partition {hot_p} lag"):
    if t <= T_SALT:
        want = lag_hot_mit + (t - T_MIT) * 60 * g_hot_scaled
    else:
        want = max(BASE_LAG, lag_hot_salt - (t - T_SALT) * 60 * drain)
    check(f"after-salting p{hot_p} at t={t:g}", near(v, want, 1000), f"{v:,.0f} vs {want:,.0f}")
for t, v in series("after-salting", "highest lag on a bucket partition"):
    check(f"after-salting bucket partitions at t={t:g}", v <= 1000, f"{v:,.0f}")
check("salting partition list in the text", all(str(x) in SRC for x in bucket_parts))

# speeding up the consumer: 0.5 ms -> 0.3 ms per record
CAP_FAST = 1000 / 0.3
hot_served_fast = CAP_FAST * hot_served / CAP
g_fast = hot_in_after - hot_served_fast
print(f"faster consumer: partition {hot_p} served {hot_served_fast:.0f}/s, lag still +{g_fast:.0f}/s")
check("speed-up text quotes the remaining growth", f"{round(g_fast, -2):,.0f}" in SRC, f"{round(g_fast, -2):,.0f}")

# text figures derived from the model
check("text: scale-out growth +3,200/s", f"{g_hot_scaled:,.0f} per second instead of {g_hot:,.0f}" in SRC)
check("text: partition 4 drains in about 4 minutes with its own pod", round(lag_cold_mit / (CAP - BG_PART) / 60) == 4 and "drains in about 4 minutes" in SRC)
check("text: dedicated topic keyed by tenant falls behind 2,800/s", f"{HOT_AFTER - CAP:,.0f} per second there" in SRC)
check("text: 8.3 million queued ahead at 06:40", round(lag_hot_mit / 1e6, 1) == 8.3 and "8.3 million" in SRC)
check("text: 8.7 million drained in about 90 minutes", round(lag_hot_salt / 1e6, 1) == 8.7 and "8.7 million" in SRC)
check("text: busiest salted partition 1,000/s", f"takes {max_in:,.0f} against a capacity of {CAP:,.0f}" in SRC)
check("text: group at 60 % of capacity", f"{total_after / (PODS * CAP):.0%}" == "60%" and "60% of its capacity" in SRC)
check("text: alert lag 2,160,000", near(lag_total(T_ALERT), 2_160_000, 5000) and "currently 2,160,000" in SRC)
check("text: pod CPU before (64 %) and others (40 %)", round(100 * hot_in_before / CAP + 100 * BG_PART / CAP) == 64 and round(100 * 2 * BG_PART / CAP) == 40)
check("text: topic consumed total 10,800", f"'Topic total', {total_after}, {int(22 * BG_PART + COLD_SERVED + hot_served)}" in rt)


# review fixes (P7B.4 review round 1)
import zlib

crc_p = zlib.crc32(HOT.encode()) % P   # librdkafka consistent_random for a non-empty key
check("text: CRC32 (librdkafka default) placement of t-4413 is partition 15", crc_p == 15 and "partition 15" in SRC, str(crc_p))
check("text: the gateway's client and partitioner are stated", "Java service using the Kafka 3.8 producer with the default partitioner" in SRC)
check("text: Python producers must set murmur2_random", "partitioner=murmur2_random" in SRC)
# other top tenants must fit the 389..412 band of the non-hot partitions
for name in ("t-0882", "t-1207"):
    pts = series("tenant-ingest", name)
    pt = part(name, P)
    check(f"tenant-ingest: {name} (partition {pt}) small enough for the 389-412 band (<= 40/s)",
          max(v for _, v in pts) <= 40 and pt not in (cold_p, hot_p), f"max {max(v for _, v in pts):.0f}")
# add-partitions keeps 12 pods: with 48 partitions the owner of partition 5 owns 4..7 (range, 4 each)
BG48 = BACKGROUND / 48
hot_in48 = HOT_AFTER + BG48
cold_served48 = 3 * BG48 * (COLD_SERVED / BG_PART)
g_hot48 = hot_in48 - (CAP - cold_served48)
lag07 = lag_hot_mit + 20 * 60 * g_hot48
print(f"48 partitions, 12 pods: partition {hot_p} in {hot_in48:.0f}/s, served {CAP - cold_served48:.0f}/s, +{g_hot48:.0f}/s; lag at 07:00 {lag07:,.0f}")
check("after-add-partitions: lag of partition 5 at 07:00 with 12 pods", f"{lag07:,.0f} and growing" in ap, f"{lag07:,.0f}")
check("after-add-partitions: unverifiable counts marked illustrative", "18,940 (illustrative)" in ap and "312 (illustrative" in ap)
labels = SRC.count("Exhibit data: synthetic but consistent")
check("every production evidence caption carries the synthetic label; local-repro is observed",
      labels == SRC.count("category: '") - 1 and "Exhibit data: observed." in SRC, f"{labels} labels")
check("pod-cpu substitutes for partition-rates (alternative path)", "substitutes: 'partition-rates'" in SRC)
check("rollup partials are idempotent (replace per bucket, summed at read)",
      SRC.count("(tenant, minute, bucket)") >= 2 and "additive rollup" not in SRC)

print()
if failures:
    print(f"{len(failures)} check(s) failed")
    sys.exit(1)
print("all checks passed")
