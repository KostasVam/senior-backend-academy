"""Consistency model for incident-outbox-publishing-stall (Part 7B, P7B.3).

Every related number in the incident is derived here from one model and compared with the
exhibits in src/content/incidents/outbox-publishing-stall.ts. Run from the repository root:

    python docs/verification/part7b/incidents/incident-outbox-publishing-stall-consistency.py

Exits non-zero if an exhibit disagrees with the model.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
SRC = (ROOT / "src/content/incidents/outbox-publishing-stall.ts").read_text(encoding="utf-8")
EXP = ROOT / "docs/verification/part7b/incidents/outbox-publishing-stall-exp"
OUTBOX_EXP = (ROOT / "experiments/outbox/output.txt").read_bytes().decode("utf-8").replace(chr(13), "")  # psql wrote CR before ";"

failures = []


def check(name, ok, detail=""):
    print(f"[{'ok' if ok else 'FAIL'}] {name}" + (f": {detail}" if detail else ""))
    if not ok:
        failures.append(name)


def series(exhibit_id, name):
    block = SRC[SRC.index(f"id: '{exhibit_id}'"):]
    block = block[: block.index("\n    },\n")]
    m = re.search(r"name: '" + re.escape(name) + r"',\s*points:\s*\[(.*?)\]\s*\}", block, re.S)
    if not m:
        raise SystemExit(f"series {name!r} not found in {exhibit_id}")
    return [(float(a), float(b)) for a, b in re.findall(r"\[(-?[\d.]+),\s*(-?[\d.]+)\]", m.group(1))]


def clock(hms):
    """Seconds after 13:30:00 for HH:MM:SS[.mmm]."""
    h, m, s = hms.split(":")
    return (int(h) - 13) * 3600 + (int(m) - 30) * 60 + float(s)


# ---------------------------------------------------------------------------
# The model (seconds after 13:30:00 unless stated)
# ---------------------------------------------------------------------------
INSERT_RATE = 12.0          # outbox rows per second (720 per minute)
T_STALL = clock("13:42:07")  # row 5512884 created; nothing published after it
POLL_DELAY = 0.5            # @Scheduled(fixedDelay = 500)
RUN_FAILING = 0.0164        # trace of one failing run: 16.4 ms
BATCH = 100
SELECT_S = 0.014            # SELECT ... LIMIT 100 (trace: 13.8 ms)
# ASSUMPTION, not measured: fitted so that a 100-row run plus the 500 ms delay takes 0.914 s, the interval
# between the two 'Published 100' lines in exhibit after-raise-limits (14:24:11.402 -> 14:24:12.318).
PER_ROW_S = 0.004           # FITTED to the observed 0.914 s per 100-row run (14:24:11.402 -> 14:24:12.318); not an independent measurement
PAYLOAD = 1_872_275         # octet_length(payload) of row 5512884
KEY = len("ord-90417332")
OVERHEAD_OBSERVED = 100     # "bytes when serialized" minus value, kafka-clients 3.7.0 and 4.1.0 (observed)
MAX_REQUEST_SIZE = 1_048_576
QUARANTINED = 2             # row 5512884 and the one later row of ord-90417332
T_QUARANTINE = clock("14:20:00")
T_RAISED = clock("14:24:11.402")

throughput = BATCH / (SELECT_S + BATCH * PER_ROW_S + POLL_DELAY)
net_drain = throughput - INSERT_RATE


def unpublished(t):
    return round(INSERT_RATE * (t - T_STALL)) if t > T_STALL else None


def oldest_age(t):
    return t - T_STALL


print("== Model")
print(f"insert {INSERT_RATE}/s = {INSERT_RATE * 60:.0f}/min; relay throughput when healthy {throughput:.1f}/s; net drain {net_drain:.1f}/s")

print("\n== Exhibit event-flow (synthetic but consistent)")
for t, v in series("event-flow", "outbox rows inserted"):
    check(f"inserted t={t:g} within 1% of 720/min", abs(v - 720) <= 7.2, f"{v:g}")
for t, v in series("event-flow", "events published to order-events"):
    start, end = t * 60, t * 60 + 60   # per-minute bucket starting at minute t
    expect = round(INSERT_RATE * max(0, min(end, T_STALL) - start)) if start < T_STALL else 0
    tol = 7.2 if expect > 100 else 1
    check(f"published bucket t={t:g}", abs(v - expect) <= tol, f"exhibit {v:g}, model {expect}")

print("\n== Exhibit outbox-backlog and outbox-head (derived)")
for t, v in series("outbox-backlog", "unpublished rows"):
    expect = unpublished(t * 60)
    if expect is None:
        check(f"unpublished t={t:g} pre-stall below 10", v < 10, f"{v:g}")
    else:
        check(f"unpublished t={t:g}", v == expect, f"exhibit {v:g}, model {expect}")
for t, v in series("outbox-backlog", "age of oldest unpublished row (s)"):
    if t * 60 <= T_STALL:
        check(f"age t={t:g} pre-stall below 1 s", v < 1)
    else:
        check(f"age t={t:g}", abs(v - oldest_age(t * 60)) < 0.5, f"exhibit {v:g}, model {oldest_age(t * 60):.1f}")
check("psql 14:06:00 unpublished 17196", "17196 |   5512884" in SRC and unpublished(clock("14:06:00")) == 17196)
check("psql oldest_age 00:23:53 = 1433 s", "00:23:53" in SRC and int(oldest_age(clock("14:06:00"))) == 1433)
check("broker: log end offsets advanced by 12/s x 727 s between 13:30 and 13:42:07",
      412888836 - 412880112 == round(INSERT_RATE * T_STALL), f"{412888836 - 412880112}")
check("relay published ~6 events per run before the stall (12/s x 0.516 s)",
      round(INSERT_RATE * (POLL_DELAY + RUN_FAILING)) == 6 and "Published 6 outbox events" in SRC)

print("\n== Exhibit relay-log: retry count")
first, last_pod1 = clock("13:42:07.655"), clock("14:03:58.904")
first_pod2, log_end = clock("14:04:21.907"), clock("14:05:59.0")
period = (last_pod1 - first) / round((last_pod1 - first) / 0.516)  # 'repeats about every 516 ms'
check("retry period is fixedDelay 500 ms + a 16 ms run", abs(period - (POLL_DELAY + RUN_FAILING)) < 0.001, f"{period * 1000:.2f} ms")
attempts = round((last_pod1 - first) / period) + 1 + int((log_end - first_pod2) / period) + 1
check("2,731 failures of row 5512884 in the log 13:42 to 14:06", attempts == 2731 and "2731 Failed to publish outbox event 5512884" in SRC,
      f"model {attempts}")

print("\n== Size check (observed with kafka-clients 3.7.0 and 4.1.0)")
serialized = PAYLOAD + OVERHEAD_OBSERVED
size_out = (EXP / "exp-size-by-client.out.txt").read_text(encoding="utf-8")
check(f"exhibit quotes the observed serialized size {serialized}",
      f"The message is {serialized} bytes when serialized" in SRC and "1872369" not in SRC)
check("kafka-clients 3.7.0 reports the same size", f"client 3.7.0, value {PAYLOAD} bytes, compression lz4\norg.apache.kafka.common.errors.RecordTooLargeException: The message is {serialized} bytes" in size_out)
check("size check uses the uncompressed size (lz4 and none report the same)", size_out.count(f"The message is {serialized} bytes") == 4)
rtl = (EXP / "exp-record-too-large.out.txt").read_text(encoding="utf-8")
cmp_out = (EXP / "exp-compressed-size.out.txt").read_text(encoding="utf-8")
check("broker-side rejection has a different message", "The request included a message larger than the max message size the server will accept." in rtl)
json_size = int(re.search(r'json .*?"size":(\d+)', cmp_out).group(1))
rand_size = int(re.search(r'rand .*?"size":(\d+)', cmp_out).group(1))
check("compressible JSON of the same size compresses below the 1,048,588-byte topic limit (lz4)", json_size < 1_048_588, f"{json_size}")
check("incompressible payload does not", rand_size > 1_048_588, f"{rand_size}")
check("text: whether the broker rejects depends on compression", "depends on how well the payload compresses" in SRC)
check("payload 1,872,275 bytes > 1,048,576", PAYLOAD > MAX_REQUEST_SIZE)
check("trace: SELECT of 100 rows about 2.1 MB", abs((PAYLOAD + 99 * 2_200) / 1e6 - 2.1) < 0.1)

print("\n== Post-mitigation exhibit drain-after-quarantine (derived)")
backlog_q = round(INSERT_RATE * (T_QUARANTINE - T_STALL)) - QUARANTINED
drain_s = backlog_q / net_drain


def unpub_q(t):
    if t <= T_QUARANTINE:
        return round(INSERT_RATE * (t - T_STALL))
    return max(round(backlog_q - net_drain * (t - T_QUARANTINE)), 0)


def age_q(t):
    if t <= T_QUARANTINE:
        return round(t - T_STALL)
    return max(round((t - T_STALL) - throughput * (t - T_QUARANTINE) / INSERT_RATE), 0)


def published_until(t):
    tau = t - T_QUARANTINE
    if tau <= 0:
        return 0
    if tau <= drain_s:
        return throughput * tau
    return throughput * drain_s + INSERT_RATE * (tau - drain_s)


print(f"backlog after quarantine {backlog_q}, drained in {drain_s:.0f} s")
check("drain takes 'a few minutes'", 3 * 60 <= drain_s <= 6 * 60, f"{drain_s / 60:.1f} min")
BASE = clock("14:15:00")
for t, v in series("drain-after-quarantine", "unpublished rows"):
    e = unpub_q(BASE + t * 60)
    check(f"quarantine unpublished t={t:g}", (v == e) if e > 0 else v < 10, f"exhibit {v:g}, model {e}")
for t, v in series("drain-after-quarantine", "age of oldest unpublished row (s)"):
    e = age_q(BASE + t * 60)
    check(f"quarantine age t={t:g}", (abs(v - e) <= 1) if e > 0 else v < 1, f"exhibit {v:g}, model {e}")
for t, v in series("drain-after-quarantine", "events published per minute"):
    a = BASE + t * 60
    e = round(published_until(a + 60) - published_until(a))
    check(f"quarantine published bucket t={t:g}", abs(v - e) <= max(8, 0.01 * e), f"exhibit {v:g}, model {e}")

print("\n== Post-mitigation exhibit after-raise-limits (derived)")
backlog_r = INSERT_RATE * (T_RAISED - T_STALL)
done_r = T_RAISED + backlog_r / net_drain
m, sec = divmod(done_r - clock("14:00:00"), 60)
print(f"backlog when the relay restarts {backlog_r:.0f}, drained at 14:{int(m):02d}:{int(sec):02d}")
check("raise-limits: backlog drained before the 14:30 query", done_r < clock("14:30:00"))
check("raise-limits exhibit shows the relay restart at 14:24:11.402", "14:24:11.402" in SRC)
last_id = int(re.search(r"(\d\d:\d\d:\d\d\.\d+) INFO .*Published 7 outbox events \(last id (\d+)\)", SRC).group(2))
expect_id = 5512884 + INSERT_RATE * (done_r - T_STALL)
check("raise-limits: last id at the end of the drain matches 12 ids per second since row 5512884", abs(last_id - expect_id) < 15,
      f"exhibit {last_id}, model {expect_id:.0f}")
check("raise-limits: calibration only (PER_ROW_S was fitted to this gap), not an independent check",
      abs((clock("14:24:12.318") - T_RAISED) - (SELECT_S + BATCH * PER_ROW_S + POLL_DELAY)) < 0.01)
check("delete-row: backlog drains by 14:24:41",
      abs(T_QUARANTINE + (round(INSERT_RATE * (T_QUARANTINE - T_STALL)) - 1) / net_drain - clock("14:24:41")) < 2)
check("skip-locked: oldest age at 14:40 is 00:57:53", "00:57:53" in SRC and int(clock("14:40:00") - T_STALL) == 57 * 60 + 53)

print("\n== Observed outbox experiment (PostgreSQL 17.2, experiments/outbox)")
check("two relays with SKIP LOCKED reordered one aggregate: v2, v3, v4, v1", "B o7-v2;B o7-v3;B o7-v4;A o7-v1;" in OUTBOX_EXP)
check("a single relay with ORDER BY seq kept v1..v4 in order", "C o7-v1;C o7-v2;C o7-v3;C o7-v4;" in OUTBOX_EXP)
check("relay crash after publish and before mark republishes (at least once)", "relay-1 o1-created\nrelay-2 o1-created" in OUTBOX_EXP)
check("text cites the reordering observation", "v2, v3, v4, v1" in SRC)

print("\n== Quarantine keeps the aggregate out of the relay")
check("quarantine-row names the relay filter on quarantined aggregates",
      SRC.count("aggregate_id NOT IN (SELECT aggregate_id FROM outbox_quarantine)") >= 2)

print("\n== Exhibit labels")
LABELS = [
    ("event-flow", "synthetic but consistent", "720/min, stall at 13:42:07"),
    ("relay-resources", "illustrative", ""),
    ("relay-log", "synthetic but consistent", "exception text observed with kafka-clients 3.7.0; retry count derived"),
    ("outbox-backlog", "derived", "12/s x time since 13:42:07"),
    ("outbox-head", "synthetic but consistent", "counts derived; payload sizes invented"),
    ("relay-code", "illustrative", "not executed"),
    ("kafka-config", "synthetic but consistent", "defaults match the fetched 3.7 docs; topic default observed on 4.1.0"),
    ("relay-trace", "synthetic but consistent", "16.4 ms run, 2.1 MB select"),
    ("deploy-history", "illustrative", ""),
    ("broker-health", "synthetic but consistent", "log end offset delta derived"),
    ("drain-after-quarantine", "derived", "model above"),
    ("after-raise-limits", "synthetic but consistent", "timing derived"),
    ("after-delete-row", "illustrative", ""),
    ("after-skip-locked", "illustrative", "mechanism observed in experiments/outbox section 4; 100 rows, 41 orders and the timing are not derived"),
]
for ex, label, note in LABELS:
    check(f"{ex}: {label}" + (f" ({note})" if note else ""), f"id: '{ex}'" in SRC)
ids = set(re.findall(r"exhibit: \{\s*id: '([a-z0-9-]+)'", SRC))
check("every exhibit has a label", ids == {x for x, _, _ in LABELS}, f"unlabelled {ids - {x for x, _, _ in LABELS}}")

print(f"\n{len(failures)} failure(s)")
sys.exit(1 if failures else 0)
