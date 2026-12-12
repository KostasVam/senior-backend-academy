"""Part 7B, P7B.3: exhibit consistency for incident-hibernate-n-plus-one.

Every exhibit of this incident is synthetic: no real system produced it. This script states one
model of the incident (inputs below), derives every related number from it, and checks that the
incident file shows exactly those numbers. It reads the incident source and fails on a mismatch.

Run: python incident-hibernate-n-plus-one-consistency.py
"""
import ast
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
TS = (ROOT / 'src/content/incidents/hibernate-n-plus-one.ts').read_text(encoding='utf-8')
checks = 0


def half_up(x: float, step: float = 1) -> float:
    return math.floor(x / step + 0.5) * step


def block(exhibit_id: str) -> str:
    """Source text of the evidence entry that holds the exhibit."""
    i = TS.index(f"id: '{exhibit_id}',")
    start = TS.rindex('\n    {\n      category:', 0, i)
    nxt = TS.find('\n    {\n      category:', i)
    end = TS.index('\n  ],\n\n  initialEvidence', i) if nxt == -1 else nxt
    return TS[start:end]


def has(exhibit_id: str, *texts: str) -> None:
    global checks
    b = block(exhibit_id)
    for t in texts:
        assert t in b, f'{exhibit_id}: expected {t!r}'
        checks += 1


def points(exhibit_id: str, name: str) -> dict:
    m = re.search(r"\{ name: '" + re.escape(name) + r"', points: (\[.*?\]) \}", block(exhibit_id))
    assert m, f'{exhibit_id}: series {name!r} not found'
    return dict(ast.literal_eval(m.group(1)))


def eq(label: str, got, want) -> None:
    global checks
    assert got == want, f'{label}: exhibit {got}, model {want}'
    checks += 1
    print(f'  ok  {label}: {got}')


# ---------------------------------------------------------------- model inputs (assumptions)
R_TODAY, R_MON = 40, 38                 # order list requests per second, all pods, 13:10-14:10
PODS = 6
A_TODAY, A_MON = 136, 71                # mean orders per response
ITEMS_PER_ORDER = 3.1
DETAIL_CALLS_TODAY, DETAIL_CALLS_MON = 22_400, 21_300   # order_items calls/hour from GET /orders/{id}
MEAN_ITEMS_MS, MEAN_PARENT_MS = 0.05, 3.1
TRACE_ORDERS = 412
TRACE_FIRST_ITEM_START, TRACE_LAST_ITEM_END = 14.0, 489.2 + 1.1
K_LAZY = (TRACE_LAST_ITEM_END - TRACE_FIRST_ITEM_START) / TRACE_ORDERS   # ms per lazy select, from the trace
K_OLD = (190 - 18) / (1323.5 - 24)      # ms per order on 3.26.4, from the size buckets (parent rows, JSON)
P50_BASE, P50_REF_N = 21, 27            # 3.26.4 p50 and the median orders per response it was measured at
P99_BASE, P99_REF_N = 238, 680          # 3.26.4 p99 and the p99 orders per response it was measured at
# Per day after the 3.27.0 deploy (day -6): mean, median and p99 orders per response.
DAYS = [-6, -5, -4, -3, -2, -1, 0]
A = {-6: 71, -5: 72, -4: 70, -3: 73, -2: 100, -1: 118, 0: 136}
N50 = {-6: 27, -5: 28, -4: 26, -3: 29, -2: 35, -1: 39, 0: 44}
N99 = {-6: 675, -5: 700, -4: 670, -3: 725, -2: 900, -1: 1005, 0: 1385}
CAMPAIGN_DAYS = {-2, -1, 0}
DB_BASE = {False: 27, True: 28}         # PostgreSQL CPU % without the lazy selects (campaign adds writes)
APP_BASE = {False: 31, True: 32}
DB_PER_QPS = (64 - 28) / (40 * 136)     # CPU % per lazy select per second, calibrated on today
APP_PER_QPS = (58 - 32) / (40 * 136)
HOLD_MON_MS = 14                        # connection hold of one order list request on 3.26.4, Monday
OTHER_ACTIVE = 1.0                      # connections per pod used by the other endpoints
BUCKETS = [  # (label, share today, p50 on 3.26.4 ms, median orders in the bucket)
    ('1 to 50', 0.58, 18, 24), ('51 to 200', 0.27, 31, 111.5),
    ('201 to 800', 0.12, 68, 391), ('801 to 2,000', 0.03, 190, 1323.5)]
BATCH = 100                             # default_batch_fetch_size
BATCH_STMT_MS = 2.7                     # one batch select: a round trip plus ~1.5 ms of index lookups
BATCH_CPU_WEIGHT = 5                    # CPU of one batch select relative to one single-key select
ROLLOUT_FAILOVER_S = 38
PEAK_ACTIVE, ACQUIRE_P99_MS = 9, 0.4       # inputs: hour peak of active per pod; acquire p99 (no waits)
SAMPLES_PER_HOUR = 3600                    # active sampled once per second for the peak

print(f'model: {K_LAZY:.3f} ms per lazy select (trace), {K_OLD:.3f} ms per order on 3.26.4')

# ---------------------------------------------------------------- statements and pg_stat_statements
print('statements per request and database calls')
eq('statements per request today (1 + N)', 137, 1 + A_TODAY)
has('app-metrics', "['Hibernate statistics: prepared statements per request on this endpoint, mean', 1, 137],",
    f"['Requests per second on the order list endpoint (all pods)', {R_MON}, {R_TODAY}],")
parent_calls = R_TODAY * 3600
parent_rows = parent_calls * A_TODAY
items_calls = parent_rows + DETAIL_CALLS_TODAY
eq('parent calls per hour = 40/s x 3600', parent_calls, 144_000)
eq('parent rows = calls x 136', parent_rows, 19_584_000)
has('pg-stat-statements',
    f"order by o1_0.created_at desc', {parent_calls}, {half_up(parent_calls * MEAN_PARENT_MS):.0f}, {MEAN_PARENT_MS}, {parent_rows}],",
    f"where i1_0.order_id=$1', {items_calls}, {half_up(items_calls * MEAN_ITEMS_MS):.0f}, {MEAN_ITEMS_MS}, {half_up(items_calls * ITEMS_PER_ORDER):.0f}],",
    f"{DETAIL_CALLS_TODAY:,} of today", f"{DETAIL_CALLS_MON:,} calls")
items_qps = R_TODAY * A_TODAY + DETAIL_CALLS_TODAY / 3600
eq('lazy selects per second from the list (debrief: about 5,400)', R_TODAY * A_TODAY, 5440)
print(f'  order_items statements per second incl. detail page: {items_qps:.1f}')

# ---------------------------------------------------------------- the traced request and its log
print('traced request (412 orders) and its log')
b = block('trace-orders')
spans = re.findall(r"\{ id: '(\w+)'", b)
eq('spans in the trace = root + tx + conn + parent + 412 + json', 417, 4 + TRACE_ORDERS + 1)
eq('collapsed + shown item spans', 401 + sum(1 for s in spans if re.fullmatch(r'q\d+', s) and s != 'q0'), TRACE_ORDERS)
has('trace-orders', '417 spans', '401 consecutive', 'Jackson: write response (412 elements)')
eq('ms per item select in the trace, rounded', round(K_LAZY, 2), 1.16)
has('sql-log', 'preparing 413 JDBC statements', 'executing 413 JDBC statements', '... 406 more lines')
eq('item lines shown in the log + elided', 6 + 406, TRACE_ORDERS)
has('explain-plans', 'rows=412 loops=1')

# ---------------------------------------------------------------- latency by size
print('latency by response size (p50 on 3.27.0 = p50 on 3.26.4 + 1.156 ms x median orders)')
for label, share, old, med in BUCKETS:
    new = half_up(old + K_LAZY * med)
    lo, hi = (float(x.replace(',', '')) for x in label.split(' to '))
    assert lo <= med <= hi, label
    has('latency-by-rows', f"['{label}', '{share:.0%}', '{old} ms', '{new:,.0f} ms'],")
    print(f'  ok  {label}: {old} ms -> {new:.0f} ms (median {med} orders)')
weighted_median = sum(s * m for _, s, _, m in BUCKETS)
assert weighted_median <= A_TODAY <= 1.1 * weighted_median, (weighted_median, A_TODAY)
print(f'  ok  share-weighted bucket medians {weighted_median:.0f} <= mean orders {A_TODAY} (right-skewed)')
assert sum(s for _, s, _, _ in BUCKETS) == 1.0
assert N50[0] <= 50, 'overall median falls in the first bucket, which holds 58% of requests'
has('latency-by-rows', f'Average orders per response: {A_MON} on Monday 9 November, {A_TODAY} today.')

# ---------------------------------------------------------------- daily series
print('daily latency and CPU, per day after the deploy')
p50 = points('latency-series', 'p50')
p99 = points('latency-series', 'p99')
db = points('cpu-series', 'PostgreSQL primary (2 vCPU)')
app = points('cpu-series', 'merchant-portal-api pods (average)')
for d in DAYS:
    m50 = half_up(P50_BASE + K_OLD * (N50[d] - P50_REF_N) + K_LAZY * N50[d])
    m99 = half_up(P99_BASE + K_OLD * (N99[d] - P99_REF_N) + K_LAZY * N99[d], 10)
    camp = d in CAMPAIGN_DAYS
    mdb = half_up(DB_BASE[camp] + DB_PER_QPS * R_TODAY * A[d])
    mapp = half_up(APP_BASE[camp] + APP_PER_QPS * R_TODAY * A[d])
    eq(f'day {d:+d} p50', p50[d], m50)
    eq(f'day {d:+d} p99', p99[d], m99)
    eq(f'day {d:+d} PostgreSQL CPU %', db[d], mdb)
    eq(f'day {d:+d} pod CPU %', app[d], mapp)
for d in range(-10, -6):
    assert abs(p99[d] - P99_BASE) <= 10 and abs(p50[d] - P50_BASE) <= 1 and abs(db[d] - DB_BASE[False]) <= 1
print('  ok  days -10 to -7 (3.26.4) vary within 10 ms, 1 ms and 1 point of the baselines')
for series in (A, N50, N99):
    assert all(series[a] <= series[b] for a, b in zip([-3, -2, -1], [-2, -1, 0])), 'campaign days grow'
assert p99[-1] < 1500 <= p99[0], 'the 1.5 s threshold is crossed today, not before (timeline)'
print('  ok  p99 crosses 1,500 ms only on day 0, as the timeline says')
eq('debrief: added latency at 71 orders, ms (about 80)', half_up(K_LAZY * 71), 82)

# ---------------------------------------------------------------- connection pool (Little's law)
print("connection pool, Little's law per pod")
hold_today = HOLD_MON_MS + K_OLD * (A_TODAY - A_MON) + K_LAZY * A_TODAY
act_mon = R_MON / PODS * HOLD_MON_MS / 1000 + OTHER_ACTIVE
act_today = R_TODAY / PODS * hold_today / 1000 + OTHER_ACTIVE
eq('hold time today, ms', half_up(hold_today), 180)
has('app-metrics', f"'{HOLD_MON_MS} ms', '{half_up(hold_today):.0f} ms'],",
    f"['hikaricp_connections_active, average per pod', {half_up(act_mon, 0.1):.1f}, {half_up(act_today, 0.1):.1f}],",
    "maximum per pod (pool size 20)', 4, 9],", "['hikaricp_connections_pending, maximum per pod', 0, 0],")
def poisson_tail(k: int, mean: float) -> float:
    return 1 - sum(math.exp(-mean) * mean ** i / math.factorial(i) for i in range(k))


# Concurrency per pod is close to Poisson around its mean; one sample per second for an hour.
seen_peak = SAMPLES_PER_HOUR * poisson_tail(PEAK_ACTIVE, act_today)
above_peak = SAMPLES_PER_HOUR * poisson_tail(PEAK_ACTIVE + 2, act_today)
full_pool = SAMPLES_PER_HOUR * PODS * poisson_tail(20, act_today)
assert seen_peak >= 0.5 and above_peak < 0.5, (seen_peak, above_peak)
assert full_pool < 1e-3, full_pool
has('app-metrics', f"'0.3 ms', '{ACQUIRE_P99_MS} ms'],")
print(f'  ok  Poisson(mean {act_today:.2f}): {seen_peak:.2f} samples/hour at >= {PEAK_ACTIVE}, '
      f'{above_peak:.3f} at >= {PEAK_ACTIVE + 2}, {full_pool:.1e} with all 20 busy (so pending 0 and acquire p99 {ACQUIRE_P99_MS} ms)')

# ---------------------------------------------------------------- after the mitigations
print('after the mitigations (14:40 to 15:10, same traffic)')
rb_p50 = half_up(P50_BASE + K_OLD * (N50[0] - P50_REF_N))
rb_p99 = half_up(P99_BASE + K_OLD * (N99[0] - P99_REF_N), 10)
rb_hold = HOLD_MON_MS + K_OLD * (A_TODAY - A_MON)
detail_qps = DETAIL_CALLS_TODAY / 3600
rb_db = half_up(DB_BASE[True] + DB_PER_QPS * detail_qps)
has('after-rollback',
    f"['Statements per order list request, mean (Hibernate statistics)', {1 + A_TODAY}, 1],",
    f"['order_items statements per second, all pods', {half_up(items_qps):.0f}, {half_up(detail_qps):.0f}],",
    f"'{half_up(P50_BASE + K_OLD * (N50[0] - P50_REF_N) + K_LAZY * N50[0]):.0f} ms', '{rb_p50:.0f} ms'],",
    f"'{p99[0]:,} ms', '{rb_p99:.0f} ms'],", f"'64%', '{rb_db:.0f}%'],",
    f"'{half_up(hold_today):.0f} ms', '{half_up(rb_hold):.0f} ms'],")
print(f'  ok  rollback: p50 {rb_p50:.0f} ms, p99 {rb_p99:.0f} ms, CPU {rb_db:.0f}%, hold {rb_hold:.1f} ms')

batches = {med: math.ceil(med / BATCH) for _, _, _, med in BUCKETS}
bf_stmts = 1 + sum(s * batches[m] for _, s, _, m in BUCKETS)
bf_items_qps = R_TODAY * (bf_stmts - 1) + detail_qps
bf_p50 = half_up(P50_BASE + K_OLD * (N50[0] - P50_REF_N) + BATCH_STMT_MS * math.ceil(N50[0] / BATCH))
bf_p99 = half_up(P99_BASE + K_OLD * (N99[0] - P99_REF_N) + BATCH_STMT_MS * math.ceil(N99[0] / BATCH), 10)
bf_db = half_up(DB_BASE[True] + DB_PER_QPS * (BATCH_CPU_WEIGHT * R_TODAY * (bf_stmts - 1) + detail_qps))
bf_hold = rb_hold + BATCH_STMT_MS * (bf_stmts - 1)
has('after-batch-fetch',
    f"(Hibernate statistics)', 137, {half_up(bf_stmts, 0.1):.1f}],",
    f"(412 open orders)', 413, {1 + math.ceil(TRACE_ORDERS / BATCH)}],",
    f"per second, all pods', {half_up(items_qps):.0f}, {half_up(bf_items_qps):.0f}],",
    f"'74 ms', '{bf_p50:.0f} ms'],", f"'1,930 ms', '{bf_p99:.0f} ms'],", f"'64%', '{bf_db:.0f}%'],",
    f"'180 ms', '{half_up(bf_hold):.0f} ms'],")
print(f'  ok  batch fetch: {bf_stmts:.2f} statements, {bf_items_qps:.0f}/s, p50 {bf_p50:.0f}, p99 {bf_p99:.0f}, CPU {bf_db:.0f}%')

sd_cpu = half_up(64 * 2 / 4)
sd_p99 = half_up(P99_BASE + K_OLD * (N99[0] - P99_REF_N) + (K_LAZY - 0.01) * N99[0], 10)
sd_p50 = half_up(P50_BASE + K_OLD * (N50[0] - P50_REF_N) + (K_LAZY - 0.01) * N50[0])
has('after-scale-db', f"'64% of 2 vCPU', '{sd_cpu:.0f}% of 4 vCPU'],", f"'0.05 ms', '{MEAN_ITEMS_MS - 0.01:.2f} ms'],",
    "request, mean', 137, 137],", f"'74 ms', '{sd_p50:.0f} ms'],", f"'1,930 ms', '{sd_p99:,.0f} ms'],",
    f"'none', '{ROLLOUT_FAILOVER_S} s'],")
print(f'  ok  resize: CPU {sd_cpu:.0f}% of 4 vCPU, p99 {sd_p99:.0f} ms (execution time saves 0.01 ms per select)')

# ---------------------------------------------------------------- texts that quote the model
print('numbers quoted in the hypotheses, steps, mitigations and lab')
for t in ['19,606,400 times in an hour; less the 22,400 calls', '19,584,000, exactly the number of rows',
          'p99 across the hour is 0.4 ms', '180 ms mean instead of 14 ms', 'about 5,400 additional trivial queries per second',
          'CPU is at 64%', 'p99 falls to about 330 ms and database CPU to about 28%',
          'p99 falls to about 370 ms and database CPU to about 31%', 'a response of 412 orders costs 6 statements',
          f'the largest bucket still issues about {batches[1323.5]} batch selects',
          'about 32% of the larger instance', 'about 38 s of connection errors', 'at most 9 of 20 connections per pod',
          'Six pods × 100 is three times the server\\\'s `max_connections = 200`', '479 ms of the request is spent executing 413 statements']:
    assert t in TS, f'text not found: {t}'
    checks += 1
assert half_up(6 * 100 / 200) == 3
assert half_up(478.9123) == 479

# ---------------------------------------------------------------- every exhibit is labelled
ids = re.findall(r"\n      exhibit: \{\n        id: '([\w-]+)'", TS)
for i in ids:
    b = block(i)
    assert 'Exhibit data: synthetic but consistent' in b or 'Exhibit data: illustrative' in b, f'{i} has no label'
    checks += 1
print(f'labels: all {len(ids)} exhibits are labelled synthetic but consistent or illustrative')
print(f'all {checks} checks passed')
