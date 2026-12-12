#!/usr/bin/env python3
"""Consistency model for incident-lease-expiry-stale-writer (Part 7B, P7B.4).

This is a MODEL, not a measurement. Every related number in the incident's synthetic exhibits
is derived here from one description of the reconciler, the lease, the stale batch and the
order flow, and the script asserts that the incident file contains exactly those numbers.

Exhibit labels used in the incident captions:
  observed                  - printed by a real local run: lease-expiry/lease_expiry_repro.py
                              (Python, virtual clock) and lease-expiry/pg_conditional_write.sh
                              (PostgreSQL 17.6 in Docker); this script checks that the incident
                              quotes their recorded output
  synthetic but consistent  - invented for the exercise, numbers derived from this model
  illustrative              - code, configuration, change history: realistic, not quantitative

Model
  lease     TTL 6 s (30 s until 21 days ago), renewal every 2 s, rec-b polls every 1 s;
            rec-a renewed last at 10:15:39.880 and paused from 10:15:40.214 to 10:15:52.731
  batches   the 10:15 movement file F1015 has 18,317 lines, one per SKU, in batches of 500
            (37 batches); one batch every 1.25 s; batch 7 is the one rec-a had computed when
            it paused; rec-b reapplied it from the progress table and rec-a's copy landed later
  stale     batch 7 = 500 SKUs, each delta applied twice: 296 positive (receipts, count-ups),
            204 negative (write-offs, count-downs); magnitudes and stock from a seeded generator
  orders    order-service confirms an order line (1 unit) only if `available >= 1` on the
            primary; each affected SKU sells at a constant rate (units/hour) from 10:16; a
            phantom-stock SKU oversells once its real units are gone, up to its delta; a
            phantom-shortage SKU shows sold out once the displayed count reaches 0; each SKU's
            first sale falls at a seeded phase within its first sale interval
  picking   DC-2 picks a confirmed line 35 minutes after confirmation; an oversold line is
            a short pick when it is picked
Run: python incident-lease-expiry-stale-writer-consistency.py  (Python 3.10+, no dependencies)
"""
import math
import random
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
TS_PATH = ROOT / 'src/content/incidents/lease-expiry-stale-writer.ts'
TS = TS_PATH.read_text(encoding='utf-8') if TS_PATH.exists() else None  # None only while drafting
REPRO = (HERE / 'lease-expiry/lease_expiry_repro.out.txt').read_text(encoding='utf-8')
PG = (HERE / 'lease-expiry/pg_conditional_write.out.txt').read_text(encoding='utf-8')
GCFMT = (HERE / 'lease-expiry/gc_log_format.out.txt').read_text(encoding='utf-8')
checks = 0


def check(cond, what):
    global checks
    checks += 1
    if not cond:
        raise SystemExit(f'FAIL: {what}')
    print(f'ok   {what}')


def has(text, what=None):
    if TS is None:
        print(f'TODO {text!r}')
        return
    check(text in TS, what or f'incident contains {text!r}')


def fmt(n):
    return f'{n:,}'


def clock(t):
    ms = round(t * 1000)
    m, rem = divmod(ms, 60_000)
    s, ms = divmod(rem, 1000)
    return f'10:{15 + m:02d}:{s:02d}.{ms:03d}'


# ---------------------------------------------------------------- lease timeline (s after 10:15:00)
TTL, OLD_TTL, RENEW, POLL = 6.0, 30.0, 2.0, 1.0
LAST_RENEW, PAUSE_START, PAUSE_END = 39.880, 40.214, 52.731
EXPIRY = LAST_RENEW + TTL
TAKEOVER = math.ceil(EXPIRY - 0.400) + 0.400          # rec-b polls at x.400
PAUSE = PAUSE_END - PAUSE_START
HEARTBEAT_GAP = PAUSE_END - LAST_RENEW
check(abs(PAUSE - 12.517) < 1e-9, 'pause 10:15:40.214 to 10:15:52.731 = 12.517 s')
check(round(PAUSE / TTL, 2) == 2.09, 'pause is 2.09 x the 6 s TTL')
check(clock(EXPIRY) == '10:15:45.880', 'lease expires 10:15:45.880 (last renewal + 6 s)')
check(clock(TAKEOVER) == '10:15:46.400', 'rec-b acquires at its first poll after expiry, 10:15:46.400')
check(abs(HEARTBEAT_GAP - 12.851) < 1e-9, 'heartbeat gap 10:15:39.880 to 10:15:52.731 = 12.851 s')
check(LAST_RENEW + OLD_TTL > PAUSE_END, 'with the old 30 s TTL the lease would still have been valid at 10:15:52.731')
SURVIVABLE_OLD = LAST_RENEW + OLD_TTL - PAUSE_START
check(round(SURVIVABLE_OLD, 1) == 29.7, 'with the old TTL a pause starting at 10:15:40.214 had to exceed 29.7 s')
SURVIVABLE_NEW = EXPIRY - PAUSE_START
check(round(SURVIVABLE_NEW, 1) == 5.7, 'with the 6 s TTL a pause starting at 10:15:40.214 had to exceed 5.7 s')
for t, label in ((PAUSE_START, '10:15:40.214'), (PAUSE_END, '10:15:52.731'), (EXPIRY, '10:15:45.880'),
                 (TAKEOVER, '10:15:46.400'), (47.180, '10:15:47.180'), (52.911, '10:15:52.911'),
                 (53.681, '10:15:53.681'), (LAST_RENEW, '10:15:39.880')):
    check(clock(t) in REPRO, f'reproduction output contains {label}')
    has(label[3:] if False else label)
has('12.517 s')
has('12.851 s')
has('29.7 s')
has('5.7 s')

# The reproduction's recorded verdicts.
for line in ('10:15:52.911  store  applied batch 7 from rec-a (epoch 417): 3 of 3 rows',
             '10:15:52.911  store  REJECT batch 7 from rec-a: epoch 417 < highest accepted 418',
             '10:15:53.681  rec-a  lease check before batch 8: holder rec-b epoch 418; stopping run',
             '10:15:52.731  rec-a  lease renewal FAILED (epoch 417 no longer current)',
             'A no fencing:            3 SKUs wrong', 'B fencing:               0 SKUs wrong',
             'C restart, next run:     6 SKUs wrong', 'D fencing + idempotency: 0 SKUs wrong'):
    check(line in REPRO, f'reproduction output contains {line!r}')
    has(line)
for line in ('PostgreSQL 17.6', ' rows_applied \n--------------\n            0', 'UPDATE 0',
             '   417 |            0 |'):
    check(line in PG, f'PostgreSQL output contains {line!r}')
has('            0', 'incident quotes rows_applied 0 from the PostgreSQL run')
check('Pause Full (G1 Compaction Pause)' in GCFMT and '[info][gc] GC(' in GCFMT,
      'JDK 21 GC log line format observed locally')

# ---------------------------------------------------------------- batches of the 10:15 file
LINES, BATCH = 18317, 500
NBATCH = math.ceil(LINES / BATCH)
check(NBATCH == 37, '18,317 lines in batches of 500 = 37 batches')
RUN_START, PERIOD, APPLY = 32.600, 1.250, 0.480
check(clock(RUN_START + 6 * PERIOD) == '10:15:40.100', 'batch 7 check at 10:15:40.100')
REC_B_FIRST = TAKEOVER + 0.300
REC_B_DONE = REC_B_FIRST + (NBATCH - 7) * PERIOD + APPLY
check(clock(REC_B_DONE) == '10:16:24.680', 'rec-b applies batch 37 at 10:16:24.680')
has('10:16:24.680')
has('18,317')

# ---------------------------------------------------------------- batch 7: the stale SKUs
rng = random.Random(20261211)
POS, NEG = 296, 204
signs = [1] * POS + [-1] * NEG
rng.shuffle(signs)
PRICE = [9.90, 14.50, 19.90, 24.90, 29.90, 39.90, 49.00, 59.00, 79.00, 119.00]
RATES = [0.25, 0.5, 0.5, 1, 1, 1.5, 2, 3, 4, 6]   # units per hour
skus = []
for i, s in enumerate(signs):
    mag = rng.choice([1, 1, 2, 2, 3, 4, 5, 6, 8, 12, 18, 24]) if s > 0 else rng.choice([1, 1, 2, 2, 3, 4, 6, 8, 12])
    real = rng.choice([0, 0, 1, 1, 2, 3, 4, 6, 9, 14, 22, 35])
    skus.append({'sku': f'SKU-{40000 + i * 7}', 'delta': s * mag, 'real': real,
                 'rate': rng.choice(RATES), 'price': rng.choice(PRICE), 'phase': rng.random()})
UP = sum(x['delta'] for x in skus if x['delta'] > 0)
DOWN = -sum(x['delta'] for x in skus if x['delta'] < 0)
print(f'model: phantom units {UP}, missing units {DOWN}')
has(f"'296 SKUs higher than the bin count, by {fmt(UP)} units in total'")
has(f"'204 SKUs lower than the bin count, by {fmt(DOWN)} units in total'")

T0 = 53.0 / 3600            # 10:15:53, hours after 10:15:00


def h(hhmm):
    hh, mm = hhmm.split(':')
    return (int(hh) - 10) + (int(mm) - 15) / 60


def sold(x, t):
    return math.floor(x['rate'] * (t - T0) + x['phase']) if t > T0 else 0


def oversold(x, t):
    if x['delta'] <= 0:
        return 0
    return min(x['delta'], max(0, sold(x, t) - x['real']))


def oversold_at(t):
    lines = sum(oversold(x, t) for x in skus)
    n = sum(1 for x in skus if oversold(x, t) > 0)
    value = sum(oversold(x, t) * x['price'] for x in skus)
    return lines, n, value


def shown_out(x, t):
    """Phantom-shortage SKU displayed at 0 while real units remain."""
    if x['delta'] >= 0:
        return False
    real_left = x['real'] - sold_capped(x, t)
    shown = x['real'] + x['delta'] - sold_capped(x, t)
    return shown <= 0 < real_left


def sold_capped(x, t):
    # A phantom-shortage SKU can sell only while its displayed count is above zero.
    if x['delta'] >= 0:
        return sold(x, t)
    return min(sold(x, t), max(0, x['real'] + x['delta']))


def lost_units(x, t):
    """Units of demand turned away while the SKU showed sold out with real stock (minute steps)."""
    if x['delta'] >= 0:
        return 0.0
    lost, m = 0.0, T0
    while m < t:
        if shown_out(x, m):
            lost += x['rate'] / 60
        m += 1 / 60
    return lost


L_1120, N_1120, V_1120 = oversold_at(h('11:20'))
L_1134, N_1134, V_1134 = oversold_at(h('11:34'))
L_1150, N_1150, V_1150 = oversold_at(h('11:50'))
print(f'model: oversold 11:20 {L_1120} lines on {N_1120} SKUs EUR {V_1120:.2f}; 11:34 {L_1134}/{N_1134}; 11:50 {L_1150}/{N_1150}')
OUT_1120 = sum(1 for x in skus if shown_out(x, h('11:20')))
OUT_AT_START = sum(1 for x in skus if shown_out(x, T0 + 1e-9))
LOST_1120 = sum(lost_units(x, h('11:20')) for x in skus)
print(f'model: shown sold out with stock at 11:20 {OUT_1120} (at 10:16 {OUT_AT_START}); lost units to 11:20 {LOST_1120:.1f}')
RATE_NEW = (L_1134 - L_1120) / (14 / 60)
print(f'model: oversell rate 11:20-11:34 {RATE_NEW:.1f} lines/h')

has(f"'{L_1120} order lines on {N_1120} SKUs'")
has(f"'EUR {V_1120:,.2f}'")
has(f"value: {L_1120},")
has(f"value: {N_1120},")
has(f"value: {OUT_1120},")
has(f"value: {UP},")
has(f"value: {DOWN},")

# ---------------------------------------------------------------- short picks per 15 minutes
PICK_DELAY = 35 / 60
BASE_SHORT = [1, 0, 1, 1, 0, 1]             # normal short picks per quarter hour, 10:00 to 11:15


def confirm_times(x):
    """Times (hours) at which this SKU's oversold lines were confirmed."""
    out = []
    k = x['real'] + 1
    while x['delta'] > 0 and k <= x['real'] + x['delta']:
        t = T0 + (k - x['phase']) / x['rate']
        out.append(t)
        k += 1
    return out


# Buckets: five quarter hours from 10:00, then 11:15 to 11:20 (the exhibit is read at 11:20).
buckets = [(h('10:00') + i * 0.25, h('10:00') + (i + 1) * 0.25) for i in range(5)] + [(h('11:15'), h('11:20'))]
short = []
for i, (q0, q1) in enumerate(buckets):
    n = sum(1 for x in skus for c in confirm_times(x) if q0 <= c + PICK_DELAY < q1)
    short.append(BASE_SHORT[i] + n)
print('model: short picks per bucket 10:00..11:20', short)
for i, q in enumerate(('10:00', '10:15', '10:30', '10:45', '11:00', '11:15')):
    has(f"['{q}', {short[i]},", f'short picks from {q} = {short[i]}')
picks = sorted(c + PICK_DELAY for x in skus for c in confirm_times(x))
FIRST_CONFIRM = min(c for x in skus for c in confirm_times(x))
ALERT = next(t for i, t in enumerate(picks) if i >= 9 and t - picks[i - 9] <= 0.25)
def hm(t):
    m = round((t) * 60 * 60)
    return f'{10 + (15 * 60 + m) // 3600:02d}:{((15 * 60 + m) // 60) % 60:02d}:{(15 * 60 + m) % 60:02d}'
print(f'model: first oversold line confirmed {hm(FIRST_CONFIRM)}; 10 oversold short picks within 15 min by {hm(ALERT)}')
check(hm(ALERT) == '10:54:48', 'the tenth oversold short pick within 15 minutes is at 10:54:48')
has('10:55', 'the alert fires at 10:55')
PICKED_SHORT_1120 = sum(1 for x in skus for c in confirm_times(x) if c + PICK_DELAY < h('11:20'))
print(f'model: oversold lines already picked short by 11:20: {PICKED_SHORT_1120}')

# ---------------------------------------------------------------- leadership arithmetic
has(f'{L_1120} oversold lines')
LOW_ORDERS = L_1134
HIGH_ORDERS = L_1134 + math.ceil(RATE_NEW * 0.25)
print(f'model: oversold lines by the hold at 11:34 {L_1134}; if the hold slips 15 min, about {HIGH_ORDERS}')
has(f"'{L_1134} order lines on {N_1134} SKUs'", f'after the hold at 11:34: {L_1134} oversold lines on {N_1134} SKUs')
FROM_DC1, CANCELLED = 121, 66
check(FROM_DC1 + CANCELLED == L_1134, f'{FROM_DC1} lines shipped from DC-1 + {CANCELLED} cancelled = {L_1134}')
has(f"'{FROM_DC1} shipped from DC-1, {CANCELLED} cancelled with a refund'")
AVG_PRICE = V_1120 / L_1120
print(f'model: average price of an oversold line EUR {AVG_PRICE:.2f}')

L_1105, _, _ = oversold_at(h('11:05'))
R15 = L_1120 - L_1105
print(f'model: oversold lines confirmed 11:05 to 11:20: {R15}')
has(f"'{R15} in the last 15 minutes'")
EST_LOW = L_1120 + math.ceil(R15 * 14 / 15)
EST_HIGH = L_1120 + math.ceil(R15 * 29 / 15)
print(f'model: estimate of oversold lines at the hold: {EST_LOW} (11:34) to {EST_HIGH} (11:49); model truth {L_1134}')
has(f'low: {EST_LOW},')
has(f'high: {EST_HIGH},')
VAL_LOW, VAL_HIGH = round(EST_LOW * AVG_PRICE, -2), round(EST_HIGH * AVG_PRICE, -2)
print(f'model: value of oversold lines EUR {EST_LOW * AVG_PRICE:.0f} to {EST_HIGH * AVG_PRICE:.0f}, rounded {VAL_LOW:.0f} to {VAL_HIGH:.0f}')
has(f'low: {VAL_LOW:.0f},')
has(f'high: {VAL_HIGH:.0f},')
OUT_SKUS_START = [x for x in skus if shown_out(x, T0 + 1e-9)]
OUT_SKUS_1120 = [x for x in skus if shown_out(x, h('11:20'))]
RATE_OUT_START = sum(x['rate'] for x in OUT_SKUS_START)
RATE_OUT_1120 = sum(x['rate'] for x in OUT_SKUS_1120)
print(f'model: normal sales of SKUs shown sold out: {RATE_OUT_START} units/h (76 at 10:16), {RATE_OUT_1120} units/h ({len(OUT_SKUS_1120)} at 11:20)')
HOURS_TO_HOLD = h('11:34') - T0
LOST_LOW, LOST_HIGH = math.floor(RATE_OUT_START * HOURS_TO_HOLD), math.ceil(RATE_OUT_1120 * HOURS_TO_HOLD)
print(f'model: lost unit sales to 11:34 {LOST_LOW} to {LOST_HIGH} over {HOURS_TO_HOLD:.2f} h')
has(f'low: {LOST_LOW},')
has(f'high: {LOST_HIGH},')
SHORT_SINCE_1045 = sum(short[3:])
has(f'value: {SHORT_SINCE_1045},')
CUST_LOW = math.floor(EST_LOW / 1.25)
print(f'model: customers with an oversold order at the hold: {CUST_LOW} to {EST_HIGH}')
has(f'low: {CUST_LOW},')

# Restart path: the 11:30 file, batch 2 replayed
REPLAY = 412
has(f'{REPLAY} more SKUs')
has(f"'{L_1150} order lines on {N_1150} SKUs'", f'restart path at 11:50: {L_1150} oversold lines on {N_1150} SKUs')

# ---------------------------------------------------------------- other cross-checks
SILENT = PAUSE_END - (RUN_START + 6 * PERIOD)
check(round(SILENT, 1) == 12.6, f'rec-a silent from its batch 7 check at 10:15:40.100 to 10:15:52.731: {SILENT:.3f} s')
has('12.6 s')
ROWS = 6 * BATCH + BATCH + (LINES - 7 * BATCH) + BATCH
check(ROWS == 18817 and LINES - 7 * BATCH == 14817, 'audit rows 3,000 + 500 + 14,817 + 500 = 18,817')
has("['8 to 37', 'rec-b', 418, 14817,")
has('18,817 rows')
check(LINES - 36 * BATCH == 317, 'batch 37 holds 317 lines')
has('batch 37/37 applied: 317 adjustments')
RUNS = 11 * 4 + 2
check(RUNS == 46, 'DC-2 runs from 00:00 to 11:15 every 15 minutes = 46')
has('46 of 46 succeeded')
PICKS = [1214, 1188, 1231, 1196, 1242, 405]
for (q, n, total) in zip(('10:00', '10:15', '10:30', '10:45', '11:00', '11:15'), short, PICKS):
    rate = 100 * n / total
    txt = '0%' if n == 0 else f'{rate:.2f}%'
    has(f"['{q}', {n}, {total}, '{txt}']", f'short-pick rate from {q}: {n}/{total} = {txt}')
check(PICKED_SHORT_1120 == 56 and sum(a - b for a, b in zip(short, BASE_SHORT)) == 56,
      'oversold lines already picked short by 11:20 = 56 = short picks above the base rate')
has("['  already picked, as short picks', 56]")
has("['  normal sales of the 100', '222 units per hour']")
has("['  normal sales of the 76', '147 units per hour']")
check(round(RATE_OUT_1120) == 222 and round(RATE_OUT_START) == 147, 'sales rates of the sold-out SKUs round to 222 and 147')
check(len(OUT_SKUS_START) == 76 and len(OUT_SKUS_1120) == OUT_1120 == 100, '76 sold out from 10:16, 100 at 11:20')
check(round(V_1120 / L_1120, 2) == 41.97, 'average oversold line EUR 41.97')
has('41.97')
check(N_1134 == 86 and 500 - N_1134 == 414, 'after the repair 86 SKUs negative, 414 match')
has("'414 match; 86 negative, by 187 units in total'")
# GC log: uptime and GC ids
JVM_START = 9 * 86400 + (10 * 3600 + 44 * 60 + 12.508) - (9 * 3600 + 12 * 60 + 5.0)
check(abs(JVM_START - 783127.508) < 1e-6, 'uptime 783127.508 s at 10:44:12.508 = JVM started 09:12:05 nine days ago (the 5.12.0 deploy)')
check(abs((784526.402 - 783127.508) - ((11 * 3600 + 7 * 60 + 31.402) - (10 * 3600 + 44 * 60 + 12.508))) < 1e-6,
      'uptime and wall clock advance equally between the two GC log lines')
GC_RATE = (1916183 - 1912406) / 1398.894
check(2.6 < GC_RATE < 2.8, f'{GC_RATE:.2f} collections per second in the retained window')
BYTES_PER_GC = 2600       # gc* output per young collection, from the local run (about 160 KB for about 60 collections)
# filecount=3 keeps the current file plus 3 rotated files: 15 MB (current file just rotated) to 20 MB.
RETAIN_MIN = 3 * 5 * 1024 * 1024 / (GC_RATE * BYTES_PER_GC)
RETAIN_MAX = 4 * 5 * 1024 * 1024 / (GC_RATE * BYTES_PER_GC)
check(36 * 60 < RETAIN_MIN < 38 * 60 and 48 * 60 < RETAIN_MAX < 51 * 60,
      f'filecount=3, filesize=5m hold {RETAIN_MIN / 60:.0f} to {RETAIN_MAX / 60:.0f} minutes of gc* output (about 37 to 50)')
SPAN = (11 * 3600 + 22 * 60 + 5) - (10 * 3600 + 44 * 60 + 12.508)
check(RETAIN_MIN <= SPAN <= RETAIN_MAX, f'retained span 10:44:12 to 11:22:05 = {SPAN / 60:.1f} min lies within that range')
check(SPAN < (11 * 3600 + 22 * 60 + 5) - (10 * 3600 + 15 * 60 + 40), 'the 10:15 pause is older than the retained span')
has('filecount=3,filesize=5m')
has('15 to 20 MB, about 37 to 50 minutes')
check(round(7061 / 1024, 1) == 6.9, 'heap after the 11:07 full GC, 7061M = 6.9 GB = rec-a daily minimum today')
has('8103M->7061M(8192M) 10904.337ms')
has('[0, 6.9],')
FULL_END = 11 * 3600 + 7 * 60 + 31.402
FULL_START = FULL_END - 10.904337
check(FULL_START < 11 * 3600 + 7 * 60 + 28 < FULL_END, 'liveness probe failure at 11:07:28 falls inside the 11:07 full GC')
check(PAUSE_START < 50.0 < PAUSE_END, 'liveness probe failure at 10:15:50 falls inside the inferred pause')
has('10:15:50  Warning  Unhealthy')
has('event exporter')
has('11:07:28  Warning  Unhealthy')
check(round(10.904337, 1) == 10.9, 'the retained full GC lasted 10.9 s')
has('10.9 s')
# restart path epochs: rec-b held 418 until the restart, the new grant is 419
has("'824: epoch 418 at 11:30:20.6 and epoch 419 at 11:30:28.4'")
check(824 == 2 * REPLAY, 'batch 2 of F1130 written twice: 2 x 412 = 824 audit rows')
FIRST_TO_ALERT = h('10:55') - FIRST_CONFIRM
check(38 <= FIRST_TO_ALERT * 60 <= 40, f'alert {FIRST_TO_ALERT * 60:.0f} minutes after the first oversold confirmation (about 40)')
has('about 40 minutes after the first oversold line was confirmed')
check(TS is not None, 'incident file present')

print(f'\nall {checks} checks passed')
