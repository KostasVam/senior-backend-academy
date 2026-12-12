#!/usr/bin/env python3
"""Consistency model for incident-event-schema-semantic-break (Part 7B, P7B.5).

This is a MODEL, not a measurement. Every related number in the incident's synthetic exhibits
is derived here from one description of the parcel flow, the producer rollout and the SLA
credit consumer, and the script asserts that the incident file contains exactly those numbers.

Exhibit labels used in the incident captions:
  observed                  - printed by a real local run: event-schema-semantic-break/
                              semantic_break_repro.py (fastavro 1.14.0, Python 3.11.2) and
                              event-schema-semantic-break/retention_reset.sh (apache/kafka:4.1.0);
                              this script checks that the incident quotes their recorded output
  synthetic but consistent  - invented for the exercise, numbers derived from this model
  illustrative              - code, configuration, change history: realistic, not quantitative

Model
  parcels   premium-contract deliveries: 14,000 per hour from 08:00 to 21:00 UTC (182,000 a day),
            at uniformly random times; merchants drawn from 1,240 premium merchants with Zipf
            weights (s = 1.1); 12 partitions, keyed by parcel id (uniform); 6 producer pods
  delay     true delay after the end of the delivery window, in ms: 0 with p 0.934; uniform in
            (0, 15 min] p 0.026; (15 min, 4 h] p 0.028; (4 h, 24 h] p 0.009; (24 h, 72 h] p 0.003
  producer  4.1.3 writes floor(ms / 1000) (Duration.getSeconds); 4.2.0 writes ms (toMillis);
            4.2.1 writes seconds again plus delay_ms and a producer-version header. Rolling
            deploy of 4.2.0 on Wed 2026-12-09, one pod at a time, 13:02:10 to 13:41:20; 4.2.1
            on Fri 2026-12-11, 12:10:00 to 12:46:00; an event's version is its pod's version
  consumer  sla-ledger reads `delay` as seconds: credit EUR 2.00 if > 900 s, 5.00 if > 14,400 s,
            10.00 if > 86,400 s; on time if <= 900 s. One row per parcel (upsert); per-merchant
            daily aggregate incremented by each credit. A billing job posts the previous day's
            aggregates as credit notes at 02:00
  topic     parcel-delivered, retention.ms 3 days, segment.ms 1 hour; the earliest retained
            record at a given time is the first one at or after (that time - 3 days), rounded down
            to the hour
  window    unit attribution in the deploy window: value 0 -> unit irrelevant; value > 604,800
            (7 days in seconds, beyond which a parcel is declared lost) -> only plausible as ms;
            1 to 604,800 -> unknown without the independent source (booking-db, scan-db)
Run: python incident-event-schema-semantic-break-consistency.py  (Python 3.10+, no dependencies)
"""
import bisect
import random
from datetime import datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
TS_PATH = ROOT / 'src/content/incidents/event-schema-semantic-break.ts'
TS = TS_PATH.read_text(encoding='utf-8') if TS_PATH.exists() else None  # None only while drafting
REPRO = (HERE / 'event-schema-semantic-break/semantic_break_repro.out.txt').read_text(encoding='utf-8')
KAFKA = (HERE / 'event-schema-semantic-break/retention_reset.out.txt').read_text(encoding='utf-8')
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


def n(x):
    return f'{x:,}'


def eur(cents):
    return f'EUR {cents / 100:,.2f}'


def eur0(cents):
    return f'EUR {round(cents / 100):,}'


def pct(a, b, digits=1):
    return f'{100 * a / b:.{digits}f}%'


# --------------------------------------------------------------------------------------------
# Model constants
# --------------------------------------------------------------------------------------------
D = lambda s: datetime.strptime(s, '%Y-%m-%d %H:%M:%S')  # noqa: E731
TUE, WED, THU, FRI = (D(f'2026-12-{d:02d} 00:00:00') for d in (8, 9, 10, 11))
PER_HOUR = 14_000
HOURS = range(8, 21)
MERCHANTS = 1240
PARTITIONS = 12
PODS = 6
SWITCH_420 = [D('2026-12-09 ' + t) for t in ('13:02:10', '13:09:40', '13:17:05', '13:24:30', '13:33:15', '13:41:20')]
SWITCH_421 = [D('2026-12-11 ' + t) for t in ('12:10:00', '12:17:00', '12:24:00', '12:31:00', '12:38:00', '12:46:00')]
WINDOW = (SWITCH_420[0], SWITCH_420[-1])
PAUSE = D('2026-12-11 11:20:00')  # sla-ledger paused
CAUGHT_UP = D('2026-12-11 15:20:00')  # end of the replay in the recovery
BANDS = [  # (probability, low ms exclusive, high ms inclusive)
    (0.026, 0, 900_000),
    (0.028, 900_000, 14_400_000),
    (0.009, 14_400_000, 86_400_000),
    (0.003, 86_400_000, 259_200_000),
]
PLAUSIBLE_MAX_S = 604_800
RETENTION = timedelta(days=3)
BASE_OFFSET = [40_118_000 + 137_911 * p for p in range(PARTITIONS)]  # offsets at Tue 00:00


def credit(delay_s):
    if delay_s > 86_400:
        return 1000
    if delay_s > 14_400:
        return 500
    if delay_s > 900:
        return 200
    return 0


rng = random.Random(20261209)
weights = [1 / (k ** 1.1) for k in range(1, MERCHANTS + 1)]
cum = []
acc = 0.0
for w in weights:
    acc += w
    cum.append(acc)


def merchant():
    return bisect.bisect_left(cum, rng.random() * acc) + 1


def real_delay_ms():
    u = rng.random()
    for p, lo, hi in BANDS:
        if u < p:
            return rng.randint(lo + 1, hi)
        u -= p
    return 0


def version_at(t, pod):
    if t >= SWITCH_421[pod]:
        return '4.2.1'
    if t >= SWITCH_420[pod]:
        return '4.2.0'
    return '4.1.3'


def written(ms, version):
    return ms if version == '4.2.0' else ms // 1000


# --------------------------------------------------------------------------------------------
# Generate the parcel flow Tue 08:00 to Fri 15:20, in time order
# --------------------------------------------------------------------------------------------
events = []
for day in (TUE, WED, THU, FRI):
    for h in HOURS:
        start = day + timedelta(hours=h)
        times = sorted(rng.random() * 3600 for _ in range(PER_HOUR))
        for s in times:
            t = start + timedelta(seconds=s)
            if t >= CAUGHT_UP:
                break
            pod = rng.randrange(PODS)
            v = version_at(t, pod)
            ms = real_delay_ms()
            events.append(
                {
                    't': t,
                    'pod': pod,
                    'v': v,
                    'ms': ms,
                    'w': written(ms, v),
                    'm': merchant(),
                    'p': rng.randrange(PARTITIONS),
                }
            )
counter = [0] * PARTITIONS
for i, e in enumerate(events):
    e['id'] = f'PD{70_000_000 + i}'
    e['off'] = BASE_OFFSET[e['p']] + counter[e['p']]
    counter[e['p']] += 1
    e['true_s'] = e['ms'] // 1000
    e['live'] = credit(e['w'])  # what the live consumer books (reads as seconds)
    e['true'] = credit(e['true_s'])


def day_of(e):
    return e['t'].replace(hour=0, minute=0, second=0, microsecond=0)


def select(lo, hi):
    return [e for e in events if lo <= e['t'] < hi]


# --------------------------------------------------------------------------------------------
# 30-day baseline (all 4.1.3), separate seed
# --------------------------------------------------------------------------------------------
brng = random.Random(30)
base_days = []
for _ in range(30):
    total = 0
    for _ in range(PER_HOUR * len(HOURS)):
        u = brng.random()
        ms = 0
        for p, lo, hi in BANDS:
            if u < p:
                ms = brng.randint(lo + 1, hi)
                break
            u -= p
        total += credit(ms // 1000)
    base_days.append(total)
BASELINE = sum(base_days) / len(base_days)
print(f'30-day baseline: {eur0(BASELINE)} per day (min {eur0(min(base_days))}, max {eur0(max(base_days))})')

# --------------------------------------------------------------------------------------------
# Daily table: what the ledger booked, the truth, on-time
# --------------------------------------------------------------------------------------------
print('\n== Daily: premium deliveries, credits booked by sla-ledger, true credits')
DAILY = {}
for name, day, end in (
    ('Tue', TUE, TUE + timedelta(days=1)),
    ('Wed', WED, WED + timedelta(days=1)),
    ('Thu', THU, THU + timedelta(days=1)),
    ('Fri to 11:20', FRI, PAUSE),
):
    evs = select(day, end)
    booked = sum(e['live'] for e in evs)
    true = sum(e['true'] for e in evs)
    cred_live = sum(1 for e in evs if e['live'])
    cred_true = sum(1 for e in evs if e['true'])
    on_live = sum(1 for e in evs if e['w'] <= 900)
    on_true = sum(1 for e in evs if e['true_s'] <= 900)
    top = sum(1 for e in evs if e['live'] == 1000)
    DAILY[name] = dict(
        n=len(evs), booked=booked, true=true, cl=cred_live, ct=cred_true, onl=on_live, ont=on_true, top=top
    )
    print(
        f'{name:13} parcels {n(len(evs)):>8}  credited {n(cred_live):>6} (true {n(cred_true):>6})  '
        f'booked {eur(booked):>14}  true {eur(true):>13}  on-time {pct(on_live, len(evs))} (true {pct(on_true, len(evs))})  '
        f'EUR 10 tier {pct(top, cred_live)} of credited'
    )
tue_top_share = pct(DAILY['Tue']['top'], DAILY['Tue']['cl'])
thu_top_share = pct(DAILY['Thu']['top'], DAILY['Thu']['cl'])
ratio_thu = DAILY['Thu']['booked'] / BASELINE
print(f'Thu booked / baseline = {ratio_thu:.1f}x')

# --------------------------------------------------------------------------------------------
# Hourly on Wednesday: credits booked per hour and percentiles of non-zero delay values
# --------------------------------------------------------------------------------------------
print('\n== Wednesday by hour: credits booked (EUR), true, p50 and p90 of non-zero delay values')
HOURLY = []
for h in range(8, 21):
    evs = select(WED + timedelta(hours=h), WED + timedelta(hours=h + 1))
    nz = sorted(e['w'] for e in evs if e['w'] > 0)
    p50 = nz[len(nz) // 2]
    p90 = nz[int(len(nz) * 0.9)]
    booked = round(sum(e['live'] for e in evs) / 100)
    true = round(sum(e['true'] for e in evs) / 100)
    HOURLY.append((h, booked, true, p50, p90))
    print(f'{h:02d}:00  booked {booked:>6}  true {true:>5}  p50 {p50:>10}  p90 {p90:>10}')

# --------------------------------------------------------------------------------------------
# The deploy window: attribution
# --------------------------------------------------------------------------------------------
print('\n== Deploy window 13:02:10 to 13:41:20 (no version header)')
win = select(*WINDOW)
nz = [e for e in win if e['w'] > 0]
sure_ms = [e for e in nz if e['w'] > PLAUSIBLE_MAX_S]
unknown = [e for e in nz if e['w'] <= PLAUSIBLE_MAX_S]
unknown_new = [e for e in unknown if e['v'] == '4.2.0']
new_share = sum(1 for e in win if e['v'] == '4.2.0') / len(win)
exp_share = sum(
    (SWITCH_420[k + 1] - SWITCH_420[k]).total_seconds() * (k + 1) / PODS for k in range(PODS - 1)
) / (WINDOW[1] - WINDOW[0]).total_seconds()
wrong_in_window = sum(e['live'] - e['true'] for e in win)
print(f'events {n(len(win))}, value 0: {n(len(win) - len(nz))}, non-zero {n(len(nz))}')
print(f'  > 604,800 (only plausible as ms): {n(len(sure_ms))}')
print(f'  1 to 604,800 (unknown): {n(len(unknown))}, of which written by 4.2.0 (hidden): {n(len(unknown_new))}')
print(f'expected share from 4.2.0 by pod switch times {exp_share:.1%}; actual {new_share:.1%}')
print(f'overstatement inside the window: {eur(wrong_in_window)}')

# --------------------------------------------------------------------------------------------
# Sample records around the window, for the console-consumer exhibit
# --------------------------------------------------------------------------------------------
print('\n== Sample records (first non-zero event at or after each time)')
SAMPLES = []
for hhmm in ('12:58', '13:05', '13:12', '13:19', '13:27', '13:36', '13:44', '13:52'):
    t0 = D('2026-12-09 ' + hhmm + ':00')
    e = next(x for x in events if x['t'] >= t0 and x['w'] > 0)
    SAMPLES.append(e)
    print(
        f"{e['t'].strftime('%H:%M:%S.%f')[:12]}  p{e['p']:<2} off {e['off']}  {e['id']}  delay={e['w']:<9}  "
        f"version(hidden)={e['v']}  true {e['true_s']} s"
    )

# --------------------------------------------------------------------------------------------
# Posted credit notes and merchants
# --------------------------------------------------------------------------------------------
print('\n== Credit notes posted at 02:00 (Wed posted Thu, Thu posted Fri)')
posted = [e for e in events if WED <= e['t'] < FRI]
over_by_m = {}
for e in posted:
    over_by_m[e['m']] = over_by_m.get(e['m'], 0) + e['live'] - e['true']
over_total = sum(over_by_m.values())
over_merchants = sum(1 for v in over_by_m.values() if v > 0)
big = max(over_by_m, key=over_by_m.get)
big_true = sum(e['true'] for e in posted if e['m'] == big)
big_booked = sum(e['live'] for e in posted if e['m'] == big)
top10 = sorted(over_by_m.values(), reverse=True)[:10]
under_100 = sum(1 for v in over_by_m.values() if 0 < v < 10_000)
under_100_sum = sum(v for v in over_by_m.values() if 0 < v < 10_000)
print(f'posted overstatement Wed {eur(DAILY["Wed"]["booked"] - DAILY["Wed"]["true"])}, Thu {eur(DAILY["Thu"]["booked"] - DAILY["Thu"]["true"])}, total {eur(over_total)}')
print(f'merchants with an overstated credit note: {n(over_merchants)} of {n(MERCHANTS)}')
print(f'largest: merchant {big}: booked {eur(big_booked)}, true {eur(big_true)}, over {eur(over_by_m[big])}')
print(f'top 10 merchants carry {eur(sum(top10))} ({pct(sum(top10), over_total)}) of the overstatement')
print(f'merchants overstated by less than EUR 100: {n(under_100)}, together {eur(under_100_sum)}')
fri_pre = DAILY['Fri to 11:20']
print(f'Fri 08:00-11:20 not yet posted: booked {eur(fri_pre["booked"])}, true {eur(fri_pre["true"])}')
fri_rate = (fri_pre['booked'] - fri_pre['true']) / ((PAUSE - (FRI + timedelta(hours=8))).total_seconds() / 3600)
print(f'Fri overstatement rate: {eur(fri_rate)} per hour')

# --------------------------------------------------------------------------------------------
# Retention
# --------------------------------------------------------------------------------------------
print('\n== Retention (3 days, hourly segments)')


def log_start(at):
    cut = (at - RETENTION).replace(minute=0, second=0, microsecond=0)
    starts = {}
    for e in events:
        if e['t'] >= cut and e['p'] not in starts:
            starts[e['p']] = e
        if len(starts) == PARTITIONS:
            break
    return cut, starts


cut_fri, starts_fri = log_start(D('2026-12-11 11:00:00'))
print(f'at Fri 11:00 the earliest retained hour starts {cut_fri:%a %H:%M}')
for p in (0, 1, 2):
    e = starts_fri[p]
    print(f'  partition {p}: log start offset {e["off"]} at {e["t"]:%a %H:%M:%S}')
replay_from = D('2026-12-09 12:55:00')
seg_end = replay_from.replace(minute=0, second=0) + timedelta(hours=1)
deletable = seg_end + RETENTION
hours_left = (deletable - D('2026-12-11 11:00:00')).total_seconds() / 3600
print(f'replay start {replay_from:%a %H:%M}; its segment ends {seg_end:%H:%M} and is deletable {deletable:%a %H:%M} to {deletable + timedelta(minutes=5):%H:%M}; {hours_left:.1f} to {hours_left + 5 / 60:.1f} h from Fri 11:00')
MON = D('2026-12-14 10:00:00')
cut_mon = (MON - RETENTION).replace(minute=0, second=0, microsecond=0)
first_after = {}
target = {}
for e in events:
    if e['t'] >= cut_mon and e['p'] not in first_after:
        first_after[e['p']] = e
    if e['t'] >= replay_from and e['p'] not in target:
        target[e['p']] = e
print(f'Monday 10:00: earliest retained hour starts {cut_mon:%a %H:%M}')
for p in (0, 1, 2):
    print(f'  partition {p}: wanted offset {target[p]["off"]} (Wed 12:55), log start {first_after[p]["off"]} at {first_after[p]["t"]:%a %H:%M:%S}')
lost = [e for e in events if WINDOW[0] <= e['t'] < cut_mon]
lost_wrong = sum(e['live'] - e['true'] for e in lost)
lost_parcels = sum(1 for e in lost if e['live'] != e['true'])
print(f'not replayable on Monday: {n(len(lost))} events, {n(lost_parcels)} parcels with a wrong credit, {eur(lost_wrong)} overstated')

# --------------------------------------------------------------------------------------------
# Recovery: idempotent replay from Wed 12:55 (unit by window, magnitude, overrides, header)
# --------------------------------------------------------------------------------------------
print('\n== Recovery replay, Wed 12:55 to Fri 15:20')
rep = select(replay_from, CAUGHT_UP)
changed = sum(1 for e in rep if e['live'] != e['true'] and e['t'] < PAUSE)
fri_corr = sum(e['true'] for e in select(FRI, CAUGHT_UP))
v421 = sum(1 for e in rep if e['v'] == '4.2.1')
print(f'events replayed {n(len(rep))}; credit rows changed {n(changed)}; overrides from booking/scan {n(len(unknown))}')
print(f'events with a producer-version header (4.2.1): {n(v421)}')
print(f'corrected Wed {eur(DAILY["Wed"]["true"])}, Thu {eur(DAILY["Thu"]["true"])}, Fri to 15:20 {eur(fri_corr)}')
print(f'credit notes to correct: Wed {eur(DAILY["Wed"]["booked"] - DAILY["Wed"]["true"])}, Thu {eur(DAILY["Thu"]["booked"] - DAILY["Thu"]["true"])}')

# --------------------------------------------------------------------------------------------
# Naive replay: ms for every event, new group from earliest (log start Tue 11:00) at 11:40,
# live handler (aggregate += credit). The live group was stopped at 11:40. Read at 13:10.
# The producer stays on 4.2.0 in this scenario (no 4.2.1).
# --------------------------------------------------------------------------------------------
print('\n== Naive replay: new group from earliest, every value read as ms, aggregate += credit')
NAIVE_START = D('2026-12-11 11:40:00')
NAIVE_AT = D('2026-12-11 13:10:00')
naive_from = cut_fri
NAIVE = {}
for name, day, end in (
    ('Tue', TUE, TUE + timedelta(days=1)),
    ('Wed', WED, WED + timedelta(days=1)),
    ('Thu', THU, THU + timedelta(days=1)),
    ('Fri', FRI, NAIVE_AT),
):
    evs = select(day, end)
    agg = 0
    rows = 0
    true = 0
    for e in evs:
        live_seen = e['t'] < NAIVE_START
        naive_seen = e['t'] >= naive_from
        w_cf = e['ms'] if e['v'] == '4.2.1' else e['w']  # in this scenario 4.2.1 is never deployed
        nv = credit(w_cf // 1000)
        agg += (e['live'] if live_seen else 0) + (nv if naive_seen else 0)
        rows += nv if naive_seen else e['live']
        true += e['true']
    NAIVE[name] = (agg, rows, true)
    print(f'{name}: aggregate {eur(agg):>14}  rows {eur(rows):>13}  true {eur(true):>13}')
naive_tue_lost = sum(1 for e in select(naive_from, TUE + timedelta(days=1)) if e['true'] > 0)
print(f'Tue late parcels after 11:00 whose rows were zeroed: {n(naive_tue_lost)}')

# --------------------------------------------------------------------------------------------
# Further figures for the exhibits (separate RNGs, so the flow above is unchanged)
# --------------------------------------------------------------------------------------------
print('\n== Tiers by day (credits booked by sla-ledger)')
TIERS = {}
for name, day, end in (
    ('Tue', TUE, TUE + timedelta(days=1)),
    ('Wed', WED, WED + timedelta(days=1)),
    ('Thu', THU, THU + timedelta(days=1)),
    ('Fri to 11:20', FRI, PAUSE),
):
    evs = select(day, end)
    t2 = sum(1 for e in evs if e['live'] == 200)
    t5 = sum(1 for e in evs if e['live'] == 500)
    t10 = sum(1 for e in evs if e['live'] == 1000)
    TIERS[name] = (t2, t5, t10)
    print(f'{name:13} EUR 2: {n(t2):>6}  EUR 5: {n(t5):>6}  EUR 10: {n(t10):>6}  EUR 10 share {pct(t10, t2 + t5 + t10)}')

print('\n== Credits booked per hour, Tue and Wed (EUR)')
TUE_H = []
for h in range(8, 21):
    tb = round(sum(e['live'] for e in select(TUE + timedelta(hours=h), TUE + timedelta(hours=h + 1))) / 100)
    TUE_H.append(tb)
    print(f'{h:02d}:00  Tue {tb:>6}  Wed {HOURLY[h - 8][1]:>6}')

print('\n== Non-zero delay values per hour')
NZ = {}
for label, lo in (
    ('Wed 11:00', WED + timedelta(hours=11)),
    ('Wed 12:00', WED + timedelta(hours=12)),
    ('Wed 13:00', WED + timedelta(hours=13)),
    ('Wed 14:00', WED + timedelta(hours=14)),
    ('Wed 15:00', WED + timedelta(hours=15)),
    ('Thu 10:00', THU + timedelta(hours=10)),
):
    evs = select(lo, lo + timedelta(hours=1))
    nzv = sorted(e['w'] for e in evs if e['w'] > 0)
    NZ[label] = (len(evs), len(nzv), nzv[len(nzv) // 2], nzv[int(len(nzv) * 0.9)])
    print(f'{label}  events {n(len(evs))}  non-zero {n(len(nzv))}  p50 {n(NZ[label][2])}  p90 {n(NZ[label][3])}')

print('\n== Regions on Thursday (reported on-time by sla-ledger, and from depot scans)')
rrng = random.Random(4)
REGIONS = [('North', 0.22), ('East', 0.26), ('South', 0.27), ('West', 0.25)]
for e in events:
    u = rrng.random()
    for r, w in REGIONS:
        if u < w:
            e['r'] = r
            break
        u -= w
    else:
        e['r'] = 'West'
REG = {}
thu = select(THU, THU + timedelta(days=1))
for r, _ in REGIONS:
    evs = [e for e in thu if e['r'] == r]
    onl = sum(1 for e in evs if e['w'] <= 900)
    ont = sum(1 for e in evs if e['true_s'] <= 900)
    REG[r] = (len(evs), pct(onl, len(evs)), pct(ont, len(evs)))
    print(f'{r:6} deliveries {n(len(evs)):>7}  sla-ledger {REG[r][1]}  scans {REG[r][2]}')

print('\n== Independent check: 2,000 random credited parcels per day against booking-db and scan-db')
srng = random.Random(2000)
IND = {}
for name, day in (('Tue', TUE), ('Wed', WED), ('Thu', THU)):
    cand = [e for e in select(day, day + timedelta(days=1)) if e['live'] > 0]
    sample = srng.sample(cand, 2000)
    same = sum(1 for e in sample if e['w'] * 1000 == e['ms'] - e['ms'] % 1000 and e['v'] != '4.2.0')
    thousand = sum(1 for e in sample if e['w'] == e['ms'] and e['ms'] > 0 and e['v'] == '4.2.0')
    IND[name] = (same, thousand)
    print(f'{name}: delay field = true seconds: {n(same)}; delay field = true milliseconds: {n(thousand)}')
for name in ('Tue', 'Wed', 'Thu'):
    check(sum(IND[name]) == 2000, f'{name}: every sampled parcel is explained by one of the two units')

print('\n== Merchant impact')
m1_share = sum(1 for e in posted if e['m'] == 1) / len(posted)
m1_thu = sum(e['live'] for e in select(THU, THU + timedelta(days=1)) if e['m'] == 1)
m1_thu_true = sum(e['true'] for e in select(THU, THU + timedelta(days=1)) if e['m'] == 1)
reverse_n = over_merchants - under_100
reverse_sum = over_total - under_100_sum
fri_over = fri_pre['booked'] - fri_pre['true']
credited_wed_thu = DAILY['Wed']['cl'] + DAILY['Thu']['cl']
print(f'merchant 1 (Larkfield Home) share of premium parcels {m1_share:.1%}; Thu booked {eur(m1_thu)}, true {eur(m1_thu_true)}')
print(f'reverse only >= EUR 100: {n(reverse_n)} merchants, {eur(reverse_sum)}; waived {eur(under_100_sum)}')
print(f'Fri 08:00-11:20 overstated, not posted: {eur(fri_over)}')
print(f'parcels credited Wed and Thu, recomputed from booking-db and scan-db: {n(credited_wed_thu)}')

# --------------------------------------------------------------------------------------------
# Observed runs quoted by the incident
# --------------------------------------------------------------------------------------------
print('\n== Observed runs')
for line in (
    'schema of producer 4.1.3, CRC-64-AVRO fingerprint: 30059ec4b1a6d228',
    'schema of producer 4.2.0, CRC-64-AVRO fingerprint: 30059ec4b1a6d228',
    'decoded 16 of 16 events, 0 errors (7 written by 4.1.3, 9 by 4.2.0)',
    'live ledger:   m-1 22.00 EUR, m-2 47.00 EUR, m-3 15.00 EUR | total 84.00 EUR',
    'true credits:  m-1 9.00 EUR, m-2 14.00 EUR, m-3 7.00 EUR | total 30.00 EUR',
    'aggregates:    m-1 31.00 EUR, m-2 61.00 EUR, m-3 22.00 EUR | total 114.00 EUR',
    'aggregates:    m-1 7.00 EUR, m-2 2.00 EUR, m-3 2.00 EUR | total 11.00 EUR',
    'after replay run 2: m-1 9.00 EUR, m-2 14.00 EUR, m-3 7.00 EUR | total 30.00 EUR | equals true credits: True',
    'in the window: 6 events, 4 unknown without an independent source',
):
    check(line in REPRO, f'repro output contains {line!r}')
for line in (
    "Error: Assignments can only be reset if the group 'sla-ledger-repro' is inactive, but the current state is Stable.",
    'partition: parcel-delivered-repro-0\tlow_watermark: 10',
    'sla-ledger-repro               parcel-delivered-repro         0          10',
    'Offset:10\tbatch3-record1',
):
    check(line in KAFKA, f'kafka output contains {line!r}')

# --------------------------------------------------------------------------------------------
# The incident quotes exactly these numbers
# --------------------------------------------------------------------------------------------
print('\n== Incident file')
q = lambda x: f"'{x}'"  # noqa: E731  a table cell as written in the incident
dn = {'Tue': 'Tuesday', 'Wed': 'Wednesday', 'Thu': 'Thursday', 'Fri to 11:20': 'Friday to 11:20'}
# alert and credit notes
has(f'4.9 times the 30-day daily average of {eur0(BASELINE)}')
has(f'(lowest {round(min(base_days) / 100):,}, highest {round(max(base_days) / 100):,})')
for name in ('Tue', 'Wed', 'Thu'):
    d = DAILY[name]
    has(f"['{dn[name]}', ", f'credit notes row for {name}')
    has(f"{q(n(d['n']))}, {q(n(d['cl']))}, {q(eur(d['booked']))}]", f'credit notes values for {name}')
has(f'about {eur(m1_thu)} of credits for a single day'.replace('about ', ''))
check(abs(ratio_thu - 4.9) < 0.05, 'Thursday is 4.9 times the baseline')
check(round(DAILY['Wed']['booked'] / BASELINE, 1) == 3.3, 'Wednesday is 3.3 times the baseline')
has('Wednesday’s credits were 3.3 times and Thursday’s 4.9 times the 30-day average')
# tiers
for name in ('Tue', 'Wed', 'Thu', 'Fri to 11:20'):
    t2, t5, t10 = TIERS[name]
    d = DAILY[name]
    row = f"['{dn[name]}', {q(n(d['cl']))}, {q(n(t2))}, {q(n(t5))}, {q(n(t10))}, {q(pct(t10, d['cl']))}, {q(pct(d['onl'], d['n']))}]"
    has(row, f'tier row for {name}')
has(f'normally {float(tue_top_share[:-1]):g}% of credited parcels, is {thu_top_share} on Thursday')
# hourly series
for h, tb in zip(range(8, 21), TUE_H):
    has(f'[{h}, {tb}]', f'Tuesday {h:02d}:00 = {tb}')
for h, booked, *_ in HOURLY:
    has(f'[{h}, {booked}]', f'Wednesday {h:02d}:00 = {booked}')
check(round(HOURLY[5][1] / TUE_H[5]) == 3 and round(HOURLY[6][1] / TUE_H[6]) == 5, 'Wed 13:00 about 3x and 14:00 about 5x Tuesday')
# delay values
for label, (evs, nzc, p50, p90) in NZ.items():
    has(f"['{label}', {q(n(evs))}, {q(n(nzc))}, {q(n(p50))}, {q(n(p90))}]", f'delay values row {label}')
check(min(v[1] for v in NZ.values()) >= 890 and max(v[1] for v in NZ.values()) <= 955, 'non-zero delays per hour about 900 to 950')
check(round(NZ['Wed 14:00'][2] / NZ['Wed 12:00'][2] / 100) * 100 == 1000, 'median grows by about 1,000')
# rollout times and the window
for t in SWITCH_420:
    has(f"at: '{t:%H:%M:%S}'", f'rollout entry at {t:%H:%M:%S}')
has(f"['In the window, all', {q(n(len(win)))}, 'mixed']")
has(f"['  delay 0', {q(n(len(win) - len(nz)))}")
has(f"['  delay above 604,800', {q(n(len(sure_ms)))}")
has(f"['  delay 1 to 604,800', {q(n(len(unknown)))}")
has(f'{exp_share:.1%} of the window’s events would come from 4.2.0 pods')
has(f'Of the {n(len(nz))} non-zero delays in that window, {n(len(sure_ms))} could only be milliseconds and {n(len(unknown))} were plausible either way')
has(f'{n(len(unknown_new))} written in milliseconds, {n(len(unknown) - len(unknown_new))} in seconds')
has(f'The {n(len(unknown))} unknown window events resolved from booking-db and scan-db')
# raw records
for e in SAMPLES:
    has(f"['{e['t'].strftime('%H:%M:%S.%f')[:12]}', {e['p']}, {e['off']}, '1047 (v5)', 'traceparent', '{e['id']}', '{e['w']}']", f"raw record {e['id']}")
# independent check and regions
for name in ('Tue', 'Wed', 'Thu'):
    same, thousand = IND[name]
    d = DAILY[name]
    has(f"['{dn[name]}', {q(n(same))}, {q(n(thousand))}, {q(pct(d['ont'], d['n']))}, {q(pct(d['onl'], d['n']))}]", f'independent check row {name}')
for r, (cnt, onl, _ont) in REG.items():
    has(f"{q(n(cnt))}, {q(onl)}]", f'region {r}')
# merchant impact
has(f"'{eur(DAILY['Wed']['booked'])} / {eur(DAILY['Wed']['true'])}'")
has(f"'{eur(DAILY['Thu']['booked'])} / {eur(DAILY['Thu']['true'])}'")
has(f"'Overstated in posted credit notes', '{eur(over_total)}'")
has(f"'{n(over_merchants)} of {n(MERCHANTS)}'")
has(f'Larkfield Home ({m1_share:.1%} of premium parcels)')
has(f"{eur(over_by_m[big])} over (booked {big_booked / 100:,.2f}, recomputed {big_true / 100:,.2f})")
has(f"'{eur(sum(top10))}, {pct(sum(top10), over_total)} of the overstatement'")
has(f"'{n(under_100)}, together {eur(under_100_sum)}'")
has(f"'{eur(fri_pre['booked'])} / {eur(fri_pre['true'])}'")
has(f"about {eur0(fri_rate)} per delivery hour")
has(f"the {n(credited_wed_thu)} parcels credited on Wednesday and Thursday and the {n(fri_pre['cl'])} credited on Friday to 11:20")
check(big == 1, 'the largest overstatement is the largest merchant')
# leadership figures
for v in (round(over_total / 100), over_merchants, round(over_by_m[big] / 100), under_100, round(fri_rate / 100)):
    has(f'value: {v},', f'impact value {v}')
has(f"value: {float(pct(sum(top10), over_total)[:-1])},")
has(f'1,116 - 948 = {reverse_n}')
has(f'({reverse_n} notes, {eur(under_100_sum)} waived)')
check(round(reverse_sum) == over_total - under_100_sum, 'reverse plus waived equals the total')
has(f'{eur(DAILY["Thu"]["booked"])[4:]} - {DAILY["Thu"]["true"] / 100:,.2f} = {round((DAILY["Thu"]["booked"] - DAILY["Thu"]["true"]) / 100):,}')
has(f'{eur(fri_rate)} per delivery hour (EUR {round(fri_over / 100):,} from 08:00 to 11:20, 3.33 hours) × 13 delivery hours = {round(fri_rate * 13 / 100):,}')
check(round(fri_rate / 100) == 7265 and round(fri_rate * 13 / 100) == 94442, 'Friday rate 7,265 per hour, 94,442 for 13 hours')
# retention
for p in (0, 1, 2):
    e = starts_fri[p]
    has(f'parcel-delivered:{p}:{e["off"]}', f'earliest offset of partition {p}')
    has(f'{first_after[p]["off"]}', f'Monday log start of partition {p}')
has(f'{target[0]["off"]}, {target[1]["off"]} and {target[2]["off"]}')
has(f'{n(len(lost))} events from Wed 13:02:10 to Fri 10:00')
has(f'with {n(lost_parcels)} wrong credits, {eur(lost_wrong)} overstated')
# recovery
has(f"'Replay caught up: {n(len(rep))} events'")
has(f"'{n(changed)} credit rows changed; Wed {eur(DAILY['Wed']['true'])}, Thu {eur(DAILY['Thu']['true'])}, Fri to 15:20 {eur(fri_corr)}; on time 96.0% both days'")
has(f"Corrections for finance: Wed {eur(DAILY['Wed']['booked'] - DAILY['Wed']['true'])}, Thu {eur(DAILY['Thu']['booked'] - DAILY['Thu']['true'])}")
check(pct(DAILY['Wed']['ont'], DAILY['Wed']['n']) == '96.0%' and pct(DAILY['Thu']['ont'], DAILY['Thu']['n']) == '96.0%', 'true on-time 96.0% on Wed and Thu')
# naive replay
for name, label in (('Tue', 'Tuesday'), ('Wed', 'Wednesday'), ('Thu', 'Thursday'), ('Fri', 'Friday to 13:10')):
    agg, rows, true = NAIVE[name]
    has(f"['{label}', {q(eur(agg))}, {q(eur(rows))}, {q(eur(true))}]", f'naive replay row {name}')
has(f'{n(naive_tue_lost)} parcels delivered late on Tuesday after 11:00 now have a credit row of EUR 0')
# consumer health
has(f"'{n(DAILY['Wed']['n'] + DAILY['Thu']['n'])} / {n(DAILY['Wed']['n'] + DAILY['Thu']['n'])}'")
has(f"'{n(2 * MERCHANTS)} of {n(2 * MERCHANTS)} merchant-days'")
# retention deadline
has(f'becomes deletable on Saturday between {deletable:%H:%M} and {deletable + timedelta(minutes=5):%H:%M}, about {round(hours_left)} hours from now')
has(f'From Friday 11:00 that is {hours_left:.1f} to {hours_left + 5 / 60:.1f} hours')
has(f'high: {hours_left + 5 / 60:.1f},')
check(all(starts_fri[p]['t'].strftime('%H:%M') == '11:00' for p in range(PARTITIONS)), 'every partition starts at Tue 11:00 (segments on the hour)')
# observed exhibits quoted in the incident
for line in (
    'schema of producer 4.2.0, CRC-64-AVRO fingerprint: 30059ec4b1a6d228',
    'decoded 16 of 16 events, 0 errors (7 written by 4.1.3, 9 by 4.2.0)',
    'aggregates:    m-1 31.00 EUR, m-2 61.00 EUR, m-3 22.00 EUR | total 114.00 EUR',
    'after replay run 2: m-1 9.00 EUR, m-2 14.00 EUR, m-3 7.00 EUR | total 30.00 EUR | equals true credits: True',
    "Error: Assignments can only be reset if the group 'sla-ledger-repro' is inactive, but the current state is Stable.",
    'sla-ledger-repro               parcel-delivered-repro         0          10',
):
    has(line, f'incident quotes observed line {line[:50]!r}')

print(f'\n{checks} checks passed' + ('' if TS else ' (incident file not written yet)'))
