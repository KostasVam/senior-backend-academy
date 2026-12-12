"""Checks the numbers used in the Part 7D performance exhibits (java-runtime-019, the
performance-latency-attribution lesson, sre-observability-010 and sre-observability-011).

Run: python docs/verification/part7d/exhibit_checks.py
"""
import statistics as st
from math import sqrt

# --- java-runtime-019: five forks per build, average time per operation in microseconds ---
main = [41.8, 44.9, 42.3, 47.1, 43.0]
pr = [46.8, 43.4, 48.3, 45.0, 46.6]
aa = [45.9, 42.6, 44.1, 46.7, 42.9]  # main rebuilt and re-run: an A/A comparison


def describe(name, xs):
    m, s = st.mean(xs), st.stdev(xs)
    print(f"{name}: n={len(xs)} mean={m:.2f} sd={s:.2f} min={min(xs)} max={max(xs)} range={max(xs) - min(xs):.1f} cv={100 * s / m:.1f}%")
    return m, s


m1, s1 = describe("main", main)
m2, s2 = describe("pr", pr)
m3, s3 = describe("main again (A/A)", aa)
print(f"pr vs main: diff={m2 - m1:.2f} us ({100 * (m2 - m1) / m1:.1f}%)")
print(f"A/A vs main: diff={m3 - m1:.2f} us ({100 * (m3 - m1) / m1:.1f}%)")
se = sqrt(s1 ** 2 / len(main) + s2 ** 2 / len(pr))
t = (m2 - m1) / se
df = (s1 ** 2 / 5 + s2 ** 2 / 5) ** 2 / ((s1 ** 2 / 5) ** 2 / 4 + (s2 ** 2 / 5) ** 2 / 4)
print(f"Welch: se={se:.2f} t={t:.2f} df={df:.1f}")
# two-sided 95% t critical values for the df range we get (from a t table)
T95 = {7: 2.365, 8: 2.306}
tc = T95[round(df)] if round(df) in T95 else None
if tc:
    print(f"95% CI of the difference (t={tc}, df~{round(df)}): {m2 - m1 - tc * se:.2f} .. {m2 - m1 + tc * se:.2f} us")
print("forks of pr slower than slowest main fork:", sum(x > max(main) for x in pr))
print("forks of pr faster than mean of main:", sum(x < m1 for x in pr))
print()

# --- Lesson trace (checkout), times in ms from the start of the gateway span ---
spans = {
    "A gateway client": (0, 850),
    "B checkout server": (120, 842),
    "C auth.verify": (124, 164),
    "D pricing.quote": (166, 376),
    "E inventory.reserve": (166, 261),
    "F loyalty.points": (166, 506),
    "G connection acquire": (508, 798),
    "H INSERT orders": (798, 822),
    "I send order-placed": (824, 830),
}
for k, (s, e) in spans.items():
    print(f"{k}: start={s} dur={e - s} end={e}")
children = ["C auth.verify", "D pricing.quote", "E inventory.reserve", "F loyalty.points", "G connection acquire", "H INSERT orders", "I send order-placed"]
dur = lambda k: spans[k][1] - spans[k][0]
print("sum of child spans of B:", sum(dur(k) for k in children))
critical = ["C auth.verify", "F loyalty.points", "G connection acquire", "H INSERT orders", "I send order-placed"]
crit_sum = sum(dur(k) for k in critical)
b = dur("B checkout server")
print("critical-path child spans:", crit_sum, "; B duration:", b, "; B time outside children:", b - crit_sum)
print("before B starts (queueing):", spans["B checkout server"][0] - spans["A gateway client"][0])
print("after B ends:", spans["A gateway client"][1] - spans["B checkout server"][1])
total = dur("A gateway client")
for k, v in [("queueing", 120), ("loyalty", 340), ("pool wait", 290), ("INSERT", 24)]:
    print(f"  {k}: {v} ms = {100 * v / total:.1f}% of {total}")
print("loyalty cut to 0 -> parallel group becomes pricing 210, saving", 340 - 210)
print()

# --- sre-observability-011: search trace ---
group = {"index.query": 400, "ads.fetch": 250, "personalization": 320}
before = 2 + 10 + 2 + max(group.values()) + 2 + 200 + 4
group2 = dict(group, **{"index.query": 100})
after = 2 + 10 + 2 + max(group2.values()) + 2 + 200 + 4
print("search trace total before:", before, "after caching index.query:", after, "saving:", before - after)
print()

# --- sre-observability-010: curl timings (seconds, cumulative from the start) ---
c = dict(namelookup=0.312, connect=0.334, appconnect=0.402, pretransfer=0.403, starttransfer=0.951, total=0.958)
print("DNS", round(1000 * c["namelookup"]), "ms")
print("TCP connect", round(1000 * (c["connect"] - c["namelookup"])), "ms")
print("TLS", round(1000 * (c["appconnect"] - c["connect"])), "ms")
print("pretransfer", round(1000 * (c["pretransfer"] - c["appconnect"])), "ms")
print("wait for first byte", round(1000 * (c["starttransfer"] - c["pretransfer"])), "ms")
print("body", round(1000 * (c["total"] - c["starttransfer"])), "ms")
srv = {
    "ingress-proxy server": (0, 541),
    "proxy upstream request": (170, 539),
    "statements-service server": (176, 534),
    "SELECT statements": (182, 223),
    "accounts.get": (225, 313),
    "fx-rates.get": (225, 289),
    "render statement": (315, 530),
}
for k, (s, e) in srv.items():
    print(f"{k}: start={s} dur={e - s} end={e}")
svc = 534 - 176
inside = (223 - 182) + (313 - 225) + (530 - 315)
print("service span", svc, "critical children", inside, "uninstrumented in service", svc - inside)
print("proxy before upstream request", 170, "; network+proxy overhead in TTFB", round(1000 * (c['starttransfer'] - c['pretransfer'])) - 541)
print()

# --- performance-investigation-method: bottleneck-shift worked example (fictional load test) ---
for label, pool, rate, hold_ms in [("before", 10, 400, 25), ("after", 20, 610, 31)]:
    busy = rate * hold_ms / 1000  # Little's law: connections in use = arrival rate x hold time
    cpu = rate * 6 / 1000  # 6 ms of database CPU per request, 4 cores
    print(f"{label}: pool={pool} rate={rate}/s hold={hold_ms} ms busy={busy:.1f} ({100 * busy / pool:.0f}% of pool) db cpu={cpu:.2f} cores ({100 * cpu / 4:.1f}% of 4)")
print("db cpu ceiling at 100%:", round(4 / 0.006), "req/s")
