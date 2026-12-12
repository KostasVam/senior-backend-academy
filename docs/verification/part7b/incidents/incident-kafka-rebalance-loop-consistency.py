"""Consistency model for incident-kafka-rebalance-loop (Part 7B, P7B.3).

Every related number in the incident is derived here from one model and compared with the
exhibits in src/content/incidents/kafka-rebalance-loop.ts. Run from the repository root:

    python docs/verification/part7b/incidents/incident-kafka-rebalance-loop-consistency.py

Exits non-zero if an exhibit disagrees with the model.
"""
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
SRC = (ROOT / "src/content/incidents/kafka-rebalance-loop.ts").read_text(encoding="utf-8")
EXP = ROOT / "docs/verification/part7b/incidents/kafka-rebalance-loop-exp/exp-poll-timeout.out.txt"

failures = []


def check(name, ok, detail=""):
    print(f"[{'ok' if ok else 'FAIL'}] {name}" + (f": {detail}" if detail else ""))
    if not ok:
        failures.append(name)


def series(exhibit_id, name):
    """Points of one named series inside a series exhibit."""
    block = SRC[SRC.index(f"id: '{exhibit_id}'"):]
    block = block[: block.index("],\n        markers") if "markers" in block[:4000] else 4000]
    m = re.search(r"name: '" + re.escape(name) + r"',\s*points:\s*\[(.*?)\]\s*\}", block, re.S)
    if not m:
        raise SystemExit(f"series {name!r} not found in {exhibit_id}")
    return [(float(a), float(b)) for a, b in re.findall(r"\[(-?[\d.]+),\s*(-?[\d.]+)\]", m.group(1))]


# ---------------------------------------------------------------------------
# The model (all times in minutes after 09:30 unless stated)
# ---------------------------------------------------------------------------
PARTITIONS = 12
PODS = 4
RATE_IN = 14.0                      # records per second into shipment-requests
MAX_POLL_RECORDS = 500              # Kafka 3.7 default (consumer configs page, fetched)
MAX_POLL_INTERVAL_S = 300           # Kafka 3.7 default
SESSION_TIMEOUT_S = 45              # Kafka 3.7 default
HEARTBEAT_S = 3                     # Kafka 3.7 default
T_FAST = 0.15                       # s per record with route-optimizer 3.1.x
T_SLOW = 0.90                       # s per record with 3.2.0 (p50 ~900 ms, trace 921 ms)
T_SLOWDOWN = 8                      # route-optimizer 3.2.0 rollout complete (09:38)
T_LAST_COMMIT = 12                  # committed offsets last moved (09:42)
LAG_BEFORE = 14                     # lag sample at t=8, before the slowdown bites

cap_fast = PODS / T_FAST            # records/s, sequential processing per pod
cap_slow = PODS / T_SLOW
batch_fast = MAX_POLL_RECORDS * T_FAST
batch_slow = MAX_POLL_RECORDS * T_SLOW


def lag(t):
    """Total lag at minute t (the main investigation window)."""
    if t <= T_SLOWDOWN:
        return None  # pre-incident noise, not modelled
    slow_end = min(t, T_LAST_COMMIT)
    value = LAG_BEFORE + (RATE_IN - cap_slow) * 60 * (slow_end - T_SLOWDOWN)
    if t > T_LAST_COMMIT:
        value += RATE_IN * 60 * (t - T_LAST_COMMIT)
    return round(value)


print("== Model")
print(f"capacity fast {cap_fast:.2f}/s, slow {cap_slow:.2f}/s, arriving {RATE_IN}/s")
print(f"full batch fast {batch_fast:.0f} s, slow {batch_slow:.0f} s, poll interval {MAX_POLL_INTERVAL_S} s")

print("\n== Arithmetic quoted in the text")
check("defaults: heartbeat <= session/3", HEARTBEAT_S <= SESSION_TIMEOUT_S / 3)
check("500 x 0.9 s = 450 s > 300 s", batch_slow == 450 and batch_slow > MAX_POLL_INTERVAL_S)
check("500 x 0.15 s = 75 s < 300 s", batch_fast == 75)
check("capacity 'about 27' records/s at 150 ms", round(cap_fast) == 27, f"{cap_fast:.2f}")
check("capacity 'about 4.4' records/s at 900 ms", round(cap_slow, 1) == 4.4, f"{cap_slow:.2f}")
check("100 records x 0.9 s = 90 s (lower-max-poll-records)", 100 * T_SLOW == 90)
check("50 records x 2 s timeout = 100 s (bound-batch fix)", 50 * 2 == 100)
check("30 min interval moves the cliff to 3.6 s per record", 1800 / MAX_POLL_RECORDS == 3.6)
drain_min = lag(52) / ((cap_fast - RATE_IN) * 60)   # backlog at the first commit after the rollback
check("backlog 'about 36,000' drains in 'about 47 minutes'",
      round(lag(52), -3) == 36000 and round(drain_min) == 47 and "about 36,000" in SRC and "about 47 minutes" in SRC,
      f"{lag(52)} records, {drain_min:.1f} min")
alert_s = 9 * 3600 + 42 * 60 + 20.611 + 120   # last poll 09:42:20.611 plus 120 s
alert_clock = f"{int(alert_s // 3600):02d}:{int(alert_s % 3600 // 60):02d}"
check(f"last-poll alert > 120 s fires at {alert_clock}", alert_clock == "09:44" and "would have fired at 09:44" in SRC)
static_removed = MAX_POLL_INTERVAL_S + SESSION_TIMEOUT_S
check("static member still removed (300 s + 45 s = 345 s < 450 s batch)", static_removed < batch_slow,
      f"{static_removed} s")

print("\n== Exhibit lag-series (derived from the model)")
for t, v in series("lag-series", "total lag"):
    expect = lag(t)
    if expect is None:
        check(f"lag t={t:g} pre-incident noise below 20", v < 20, f"{v:g}")
    else:
        check(f"lag t={t:g}", v == expect, f"exhibit {v:g}, model {expect}")
commits = dict(series("lag-series", "offsets committed in the last minute"))
for t, v in commits.items():
    if t <= T_SLOWDOWN:
        check(f"commits t={t:g} equal production (840/min) within 1%", abs(v - 840) <= 8.4, f"{v:g}")
    elif t <= T_LAST_COMMIT:
        check(f"commits t={t:g} equal slow capacity (267/min) within 3%", abs(v - cap_slow * 60) <= 8, f"{v:g}")
    else:
        check(f"commits t={t:g} zero", v == 0)
first_over = next(m for m in range(9, 60) if lag(m) > 10000)
check("first per-minute lag sample above 10,000 is 09:52 (timeline)", first_over == 22, f"t={first_over}")
check("alert at 10:02 says 'currently 19,000'", abs(lag(32) - 19000) < 250, f"{lag(32)}")

print("\n== Exhibit consumer-log: timer arithmetic")
def secs(hms):
    h, m, s = hms.split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)
pairs = [("09:42:20.611", "09:47:20.618", "09:49:50.704"), ("09:54:38.915", "09:59:38.921", "10:02:09.018")]
for poll, warn, fail in pairs:
    check(f"poll {poll} -> poll-timeout warning after 300 s", abs(secs(warn) - secs(poll) - 300) < 0.1)
    check(f"poll {poll} -> CommitFailedException after ~450 s", abs(secs(fail) - secs(poll) - batch_slow) < 1)
    check(f"log lines present ({poll})", all(x in SRC for x in (poll, warn, fail)))
check("re-fetch from the same committed offset 1841207", SRC.count("1841207") >= 3)
check("route-optimizer trace 921 ms consistent with 0.9 s per record", abs(0.921 - T_SLOW) < 0.03)

print("\n== Post-mitigation exhibit recovery-after-rollback (derived)")
T_ROLLBACK = 50          # route-optimizer 3.1.4 rollout complete, 10:20
T_STABLE = 52            # group stable, first successful commit, 10:22
drain_rate = (cap_fast - RATE_IN) * 60
backlog_at_stable = lag(T_STABLE)
t_drained = T_STABLE + backlog_at_stable / drain_rate


def lag_rollback(t):
    if t <= T_STABLE:
        return lag(t)
    return max(round(backlog_at_stable - drain_rate * (t - T_STABLE)), 0)


print(f"backlog at first commit {backlog_at_stable}, drain {drain_rate:.0f}/min, drained at t={t_drained:.1f}")
for t, v in series("recovery-after-rollback", "total lag"):
    expect = lag_rollback(t) if t < t_drained else None
    if expect is None:
        check(f"rollback lag t={t:g} back to single digits", v < 20, f"{v:g}")
    else:
        check(f"rollback lag t={t:g}", v == expect, f"exhibit {v:g}, model {expect}")
for t, v in series("recovery-after-rollback", "offsets committed in the last minute"):
    if t <= T_STABLE:
        expect = 0
    elif t <= t_drained:
        expect = round(cap_fast * 60)
    else:
        expect = round(RATE_IN * 60)
    check(f"rollback commits t={t:g}", abs(v - expect) <= 0.01 * max(expect, 1) + 1, f"exhibit {v:g}, model {expect}")
check("drain of the ~35,000 backlog ends within 40 to 50 min of the first commit", 40 <= t_drained - T_STABLE <= 50,
      f"{t_drained - T_STABLE:.1f} min")

print("\n== Post-mitigation exhibit lag-after-smaller-batches (derived)")
T_REDEPLOY = 50
T_FIRST_SMALL_COMMIT = 52
for t, v in series("lag-after-smaller-batches", "total lag"):
    if t <= T_FIRST_SMALL_COMMIT:
        expect = lag(t)
    else:
        expect = round(lag(T_FIRST_SMALL_COMMIT) + (RATE_IN - cap_slow) * 60 * (t - T_FIRST_SMALL_COMMIT))
    check(f"smaller-batch lag t={t:g}", v == expect, f"exhibit {v:g}, model {expect}")
for t, v in series("lag-after-smaller-batches", "offsets committed in the last minute"):
    expect = 0 if t <= T_FIRST_SMALL_COMMIT else round(cap_slow * 60)
    check(f"smaller-batch commits t={t:g}", v == expect, f"exhibit {v:g}, model {expect}")

print("\n== Post-mitigation exhibit after-offset-reset (derived by simulation)")
T_RESET = 50
lag_at_reset = lag(T_RESET)
# ASSUMPTION: only each pod's evicted batch (<= 500 records, re-planned every cycle) has plans, so at most
# PODS x 500 = 2,000 of the skipped records were planned. The exhibit says 'about 32,000' and 'a few thousand'.
planned_in_flight = PODS * MAX_POLL_RECORDS
never_planned = lag_at_reset - planned_in_flight
per_pod_rate = RATE_IN / PODS


def simulate_after_reset():
    """One pod after the reset: polls return what arrived since the previous poll, capped at 500."""
    t, committed, events = 1.0, 0, []
    while True:
        batch = min(MAX_POLL_RECORDS, round(per_pod_rate * t if not events else per_pod_rate * (t - events[-1][0])))
        duration = batch * T_SLOW
        if duration > MAX_POLL_INTERVAL_S:
            return events, t, t + MAX_POLL_INTERVAL_S, committed, batch
        events.append((t, batch))
        t += duration
        committed += batch


events, last_poll, evicted_at, committed_per_pod, last_batch = simulate_after_reset()
print("batches per pod after the reset:", [b for _, b in events], f"then {last_batch} at t={last_poll:.0f}s")
print(f"first eviction {evicted_at:.0f} s after the reset; committed per pod {committed_per_pod}")


def lag_after_reset(seconds):
    """Total lag (all pods) at a time after the reset."""
    produced = RATE_IN * seconds
    done = 0
    for start, batch in events:
        if start + batch * T_SLOW <= seconds:
            done += batch
    return round(produced - PODS * done)


rows = re.findall(r"\['(10:\d\d(?::\d\d)?)[^']*',\s*([\d]+),\s*([\d]+),", SRC[SRC.index("id: 'after-offset-reset'"):])
for hhmm, lag_v, committed_v in rows:
    parts = [int(x) for x in hhmm.split(":")]
    seconds = (parts[0] * 60 + parts[1] - (10 * 60 + 20)) * 60 + (parts[2] if len(parts) == 3 else 0)
    check(f"after reset {hhmm}: lag", int(lag_v) == lag_after_reset(seconds), f"exhibit {lag_v}, model {lag_after_reset(seconds)}")
    done = sum(b for s, b in events if s + b * T_SLOW <= seconds) * PODS
    check(f"after reset {hhmm}: committed since 10:20", int(committed_v) == done, f"exhibit {committed_v}, model {done}")
ev_min, ev_sec = divmod(round(evicted_at), 60)
evict_clock = f"10:{20 + ev_min:02d}:{ev_sec:02d}"
check(f"first poll timeout after the reset at {evict_clock}", evict_clock in SRC)
check(f"records skipped by the reset = lag at 10:20 = {lag_at_reset:,}", f"{lag_at_reset:,}" in SRC)
check(f"shipments never planned about {round(never_planned, -3):,} (assumption above)",
      f"about {round(never_planned, -3):,}" in SRC and "a few thousand" in SRC)

print("\n== Observed local reproduction (Kafka 4.1.0) quoted in exhibit local-repro")
out = EXP.read_text(encoding="utf-8")
quoted = re.search(r"id: 'local-repro'.*?code: code`(.*?)`", SRC, re.S).group(1)
for line in [l.strip() for l in quoted.splitlines() if l.strip().startswith(("KAFKA", "APP"))]:
    core = line.replace("[…]", "").rstrip()
    check(f"quoted line is in the captured output: {core[:70]}…", core in out)
check("observed: 5 x 3 s = 15 s > 10 s, poll timeout, COMMIT FAILED", "COMMIT FAILED after 5 records" in out)
check("observed: static member sends no LeaveGroup on poll timeout",
      "instanceId=planner-0" in out and not re.search(r"instanceId=planner-0.*sending LeaveGroup.*poll timeout", out))
check("observed: 2 x 3 s = 6 s < 10 s commits", "COMMITTED after 2 records" in out)

print("\n== Exhibit labels")
LABELS = [
    ("lag-series", "synthetic but consistent", "derived from the model above (rate in, capacity, last commit)"),
    ("pod-resources", "illustrative", "CPU and heap levels are not derived; only the drop at the slowdown is meaningful"),
    ("consumer-log", "synthetic but consistent", "message texts match Kafka 4.1.0 observed lines (exp-poll-timeout) and the 3.7 source; timestamps from the model"),
    ("coordinator-log", "synthetic but consistent", "3.7 GroupCoordinator wording, not executed; departures fit the 300 s timer"),
    ("consumer-config", "synthetic but consistent", "values are the Kafka 3.7 defaults (fetched consumer configs page; exp5-defaults.out for 4.1.0)"),
    ("consumer-code", "illustrative", "code shape, not executed"),
    ("optimizer-latency", "synthetic but consistent", "p50 ~0.9 s is the model's per-record time"),
    ("trace-record", "synthetic but consistent", "921 ms per record matches T_SLOW"),
    ("deploy-history", "illustrative", ""),
    ("broker-health", "synthetic but consistent", "fetch p99 ~500 ms equals fetch.max.wait.ms; messages in 14/s = RATE_IN"),
    ("local-repro", "observed", "apache/kafka:4.1.0, exp-poll-timeout.out.txt, scaled-down limits"),
    ("recovery-after-rollback", "derived", "model above"),
    ("lag-after-smaller-batches", "derived", "model above"),
    ("after-offset-reset", "derived", "simulation above"),
]
for ex, label, note in LABELS:
    check(f"{ex}: {label}" + (f" ({note})" if note else ""), f"id: '{ex}'" in SRC)
ids = set(re.findall(r"exhibit: \{\s*id: '([a-z0-9-]+)'", SRC))
check("every exhibit has a label", ids == {x for x, _, _ in LABELS}, f"unlabelled {ids - {x for x, _, _ in LABELS}}")

print(f"\n{len(failures)} failure(s)")
sys.exit(1 if failures else 0)
