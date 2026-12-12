#!/usr/bin/env python3
"""Consistency model for incident-redis-cache-stampede (Part 7B, P7B.3).

This is a MODEL, not a measurement. Every related number in the incident's
exhibits is derived here from one description of the catalog-api traffic, the
cache and the database, and the script asserts that the incident file contains
exactly those numbers.

Exhibit labels used in the incident captions:
  synthetic but consistent  - invented for the exercise, numbers derived from this model
  derived                   - post-mitigation exhibits computed by this model
  illustrative              - code, schedules, change history: realistic, not quantitative
No exhibit of this incident is observed; no local reproduction was run.

Model
  traffic   gateway requests/s G(t), piecewise linear through the values in the
            spike table and the request-rate series; 900 of 1,400 are listings,
            500 product details (both cached in Redis with a one-hour TTL)
  hot keys  the 40 hottest listing keys carry 549 req/s at 1,420 req/s (61% of listings);
            top five 92, 61, 44, 38, 21, the rest a power law that sums to 549
  misses    outside spikes a constant share of listing and product lookups misses;
            the listing share is fixed by the 23,140 statement executions 12:07-13:02;
            1% of listing loads are concurrent duplicates (assumption)
  keys      every key lives exactly one TTL (3,600 s), no eviction: live keys are the
            keys created in the last hour; the product miss share is fixed by the
            214,873 live keys at 13:05
  stampede  240 connections (8 pods x 30) start the same 440 ms statement at once;
            on 16 vCPU a batch takes 0.44 * 240/16 * K s, K = 1.97 calibrated to the
            13 s batches at 13:02; waiters do not re-check the cache and give up after
            30 s (HikariCP connectionTimeout), so a spike runs 3 batches; each
            duplicate rewrites the key, so the TTL restarts at the end of batch 3
Run: python3 incident-redis-cache-stampede-consistency.py  (Python 3.10+, no dependencies)
"""
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
TS = (ROOT / 'src/content/incidents/redis-cache-stampede.ts').read_text(encoding='utf-8')
checks = 0


def check(cond, what):
    global checks
    checks += 1
    if not cond:
        raise SystemExit(f'FAIL: {what}')
    print(f'ok   {what}')


def has(text, what=None):
    check(text in TS, what or f'incident contains {text!r}')


def hms(s):
    s = round(s)
    return f'{s // 3600:02d}:{s // 60 % 60:02d}:{s % 60:02d}'


def sec(t):
    parts = [int(x) for x in t.split(':')] + [0]
    return parts[0] * 3600 + parts[1] * 60 + parts[2]


def half_up(x):
    return math.floor(x + 0.5)


# ---------------------------------------------------------------- traffic
PROFILE = [('05:59:38', 300), ('06:59:50', 410), ('07:59:56', 760), ('09:00:09', 1190), ('09:30', 1244),
           ('10:00:35', 1290), ('10:30', 1344), ('11:00', 1387), ('11:01:10', 1380), ('11:30', 1416),
           ('12:01:49', 1430), ('12:30', 1430), ('13:02:30', 1420), ('13:05', 1420), ('15:30', 1400)]
PROFILE = [(sec(t), v) for t, v in PROFILE]


def G(t):
    for (t0, v0), (t1, v1) in zip(PROFILE, PROFILE[1:]):
        if t0 <= t <= t1:
            return v0 + (v1 - v0) * (t - t0) / (t1 - t0)
    raise ValueError(t)


def integrate(f, a, b, step=1.0):
    n = max(1, int((b - a) / step))
    h = (b - a) / n
    return sum(f(a + (i + 0.5) * h) for i in range(n)) * h


S_L, S_P = 900 / 1400, 500 / 1400
PEAK = 1430
series_pct = {0: 87, 30: 90, 31: 90, 60: 94, 90: 97, 91: 97, 92: 97, 120: 99, 152: 100, 153: 100, 180: 100, 212: 99, 213: 99, 225: 99}
for x, pct in series_pct.items():
    check(half_up(100 * G(sec('09:30') + 60 * x) / PEAK) == pct, f'request-rate series at x={x}: {pct}% of the 1,430 peak')

has('[0, 87], [30, 90], [31, 90], [60, 94], [91, 97], [92, 97], [120, 99], [152, 100], [153, 100], [180, 100],')

# ---------------------------------------------------------------- hot keys
TOP = [92, 61, 44, 38, 21]
lo, hi = 0.0, 5.0
for _ in range(80):
    b = (lo + hi) / 2
    if sum(21 * (i / 5) ** -b for i in range(6, 41)) > 549 - sum(TOP):
        lo = b
    else:
        hi = b
HOT = TOP + [21 * (i / 5) ** -b for i in range(6, 41)]
HOT_RPS = sum(HOT)
check(round(HOT_RPS) == 549 and round(100 * HOT_RPS / 900) == 61, 'the 40 hottest keys carry 549 req/s = 61% of 900 listing req/s')
has("'549 in total (61% of listing requests)'")
check(round(92 * 0.44) == 40, 'hottest key: 92 req/s x 0.44 s = about 40 concurrent duplicates per expiry')

# ---------------------------------------------------------------- normal misses and the statement log
w0, w1 = sec('12:07:00'), sec('13:02:30')
listing_lookups_window = integrate(lambda t: S_L * G(t), w0, w1)
EXEC_WINDOW = 23140
M_L = EXEC_WINDOW / listing_lookups_window
check(round(100 * (1 - M_L), 1) == 99.2, f'listing hit ratio between spikes {100 * (1 - M_L):.2f}% (99.2%)')
check(round(EXEC_WINDOW / (w1 - w0)) == 7, 'listing statement runs about 7 times per second between spikes')
DUP = 0.01
distinct_window = round(EXEC_WINDOW * (1 - DUP))
has(f"12:07:00 to 13:02:29        23,140                    {distinct_window:,}   0.39 s to 0.52 s", f'distinct parameter sets 12:07-13:02 = {distinct_window:,}')
cpu_listing = 100 * (EXEC_WINDOW / (w1 - w0)) * 0.44 / 16
check(18 < cpu_listing < 20, f'listing loads use {cpu_listing:.1f}% of 16 vCPU; with other queries the primary sits at about 22%')

# ---------------------------------------------------------------- stampede batches at 13:02
POOL, CORES, BASE, THREADS, TIMEOUT = 240, 16, 0.44, 200, 30.0
D = 13.0
K = D / (BASE * POOL / CORES)
check(round(K, 2) == 1.97, f'contention factor K = {K:.2f} (13 s for 240 concurrent 0.44 s statements on 16 vCPU)')
batches = 1 + int((TIMEOUT + 0.5) // D)        # waiters arrived about 0.5 s after the first expiry
check(batches == 3, 'waiters give up after 30 s, so a spike runs 3 batches of 13 s')
OTHER = 9                                       # connections taken by other endpoints before batch 3
execs = [POOL, POOL, POOL - OTHER]
check(sum(execs) == 711, 'executions 240 + 240 + 231 = 711')
p = [r / HOT_RPS for r in HOT]
distinct = [round(sum(1 - (1 - pi) ** n for pi in p)) for n in execs]
has(f"13:02:30                       240                        {distinct[0]}   12.6 s to 13.4 s", f'batch 1 distinct parameter sets {distinct[0]}')
has(f"13:02:43 to 13:02:45           240                        {distinct[1]}   12.9 s to 13.6 s", f'batch 2 distinct parameter sets {distinct[1]}')
has(f"13:02:56 to 13:02:58           231                        {distinct[2]}   9.8 s to 13.3 s", f'batch 3 distinct parameter sets {distinct[2]}')
for key, r, n in (("'17'", 92, 119), ("'4'", 61, 79), ("'112'", 44, 57), ("'9'", 38, 49)):
    check(round(711 * r / HOT_RPS) == n, f'parameter set $1 = {key}: 711 x {r}/549 = {n}')
check(THREADS - 30 == 170, 'HikariCP waiting is bounded by 200 Tomcat threads - 30 connections = 170 (log: 169, 167)')
check(sec('13:02:43') + 0.118 - 12.894 - sec('13:02:30') < 1, 'first slow statement started at 13:02:30.2 (batch 1)')
check(abs((0.640 + 12.560) - D) < 0.3, 'traced request (arrived +0.64 s) got a connection after 12.56 s: batch 2')
check(abs((12.564 + 13.020) - 2 * D) < 0.5, 'traced statement ended at +25.6 s: end of batch 2')
OFFSET = batches * D                            # last SET of each hot key after the first expiry
check(OFFSET == 39, 'hot keys are rewritten 39 s after the spike starts')

# ---------------------------------------------------------------- spike table, TTL table
spikes = [('06:59:50', 8, 0, 6.4), ('07:59:56', 15, 0, 13.8), ('09:00:09', 29, 0, 27.1), ('10:00:35', 38, 4.8, 30.1),
          ('11:01:10', 42, 7.9, 30.1), ('12:01:49', 44, 8.8, 30.1), ('13:02:30', 45, 9.2, 30.1)]
starts = [sec(s[0]) for s in spikes] + [sec('14:03:09')]
for (start, dur, err, p99), nxt in zip(spikes, starts[1:]):
    off = nxt - sec(start) - 3600
    check(2 <= dur - off <= 6, f'spike {start}: next spike {hms(nxt)} = start + 3,600 s + {off} s (latency above 1 s for {dur} s)')
    check((err > 0) == (dur > TIMEOUT), f'spike {start}: 5xx only when the spike outlasts the 30 s connection timeout')
    check(p99 <= min(dur, 30.1), f'spike {start}: p99 {p99} s within the spike and the timeout')
check(starts[-1] - sec('13:02:30') - 3600 == OFFSET, '13:02:30 + 3,600 + 39 s = 14:03:09')
for key, ttl, exp in (('17:p1', 2591, '14:03:11'), ('4:p1', 2589, '14:03:09'), ('112:p1', 2590, '14:03:10'), ('9:p1', 2590, '14:03:10'),
                      ('17:p2', 2591, '14:03:11'), ('230:p1', 1204, '13:40:04'), ('455:p1', 512, '13:28:32'), ('871:p3', 3377, '14:16:17')):
    check(hms(sec('13:20:00') + ttl) == exp, f'TTL table {key}: 13:20:00 + {ttl} s = {exp}')
has("'2,589 to 2,591', '14:03:09 to 14:03:11'")
batch3_end_first = sec('13:02:56') + 9.8
batch3_end_last = sec('13:02:58') + 13.3
check(batch3_end_first <= sec('14:03:09') - 3600 and sec('14:03:11') - 3600 <= batch3_end_last,
      'hot keys last written 13:03:09-13:03:11, inside the end of batch 3 (13:03:05.8-13:03:11.3)')

# ---------------------------------------------------------------- hit ratio during spikes
hit_min = 100 * (1 - HOT_RPS / 900 - M_L * (1 - HOT_RPS / 900))
check(round(hit_min) == 39, f'hit ratio floor during a spike {hit_min:.1f}% (the hot keys miss)')
for x in ('30.7', '91.3', '151.9', '212.6'):
    has(f'[{x}, 39]', f'hit-ratio series minimum at x={x} is 39%')
has('falls from 99.2% to about 39%')
has("nil replies 0.8% -> 61% of calls")

# ---------------------------------------------------------------- Redis INFO at 13:05:00
T0, T = sec('05:59:38'), sec('13:05:00')
check(T - T0 == 25522, 'uptime_in_seconds 25,522 = restart at 05:59:38')
has('uptime_in_seconds:25522')
TTL = 3600
live_listing = integrate(lambda t: M_L * (1 - DUP) * S_L * G(t), T - TTL, T) + 40
LIVE_KEYS = 214873
live_product = LIVE_KEYS - live_listing
M_P = live_product / integrate(lambda t: S_P * G(t), T - TTL, T)
check(0.05 < M_P < 0.15, f'product lookups miss {100 * M_P:.1f}% (long-tail catalogue, 3 ms primary-key query)')
lookups = integrate(lambda t: (S_L + S_P) * G(t), T0, T)
listing_loads = integrate(lambda t: M_L * S_L * G(t), T0, T)
product_loads = integrate(lambda t: M_P * S_P * G(t), T0, T)
spike_misses = sum(min(HOT_RPS * G(sec(s)) / 1420 * min(D, dur), 8 * THREADS) for s, dur, *_ in spikes)
misses = listing_loads + product_loads + spike_misses + 40
creations = listing_loads * (1 - DUP) + product_loads + 40 * (len(spikes) + 1)
expired = creations - LIVE_KEYS
hits = lookups - misses
num = integrate(lambda t: (M_L * (1 - DUP) * S_L + M_P * S_P) * G(t) * (t + TTL - T), T - TTL, T)
den = integrate(lambda t: (M_L * (1 - DUP) * S_L + M_P * S_P) * G(t), T - TTL, T)
avg_ttl_ms = round(1000 * num / den)
ops = (S_L + S_P) * G(T) + (M_L * S_L + M_P * S_P) * G(T)
LISTING_VALUE, PRODUCT_VALUE, KEY_OVERHEAD = 24 * 1024, 14 * 1024, 120
used = live_listing * (LISTING_VALUE + KEY_OVERHEAD) + live_product * (PRODUCT_VALUE + KEY_OVERHEAD)
check(abs(used / 2**30 - 3.12) < 0.05, f'used memory {used / 2**30:.2f}G from 24 KiB listings and 14 KiB products')
for field, value in (('keyspace_hits', round(hits)), ('keyspace_misses', round(misses)), ('expired_keys', round(expired)),
                     ('instantaneous_ops_per_sec', round(ops))):
    has(f'{field}:{value}', f'INFO {field}:{value}')
has(f'db0:keys={LIVE_KEYS},expires={LIVE_KEYS},avg_ttl={avg_ttl_ms}', f'INFO avg_ttl {avg_ttl_ms} ms')
has('used_memory_human:3.12G')
check(round(100 * 3.12 / 8) == 39, 'memory at 39% of maxmemory')

# ---------------------------------------------------------------- APM insight (misleading)
check(round(100 * HOT_RPS / 900) == 61 and round(100 * M_L, 1) == 0.8, 'APM counts nil replies as error-like: 0.8% normally, 61% in a spike')

# ---------------------------------------------------------------- mitigations
# stop-gap refresher: 40 sequential loads on one connection
run_s = 40 * BASE
cpu_run = 22 + 100 * 1 / 16
check(round(run_s, 1) == 17.6 and round(cpu_run) == 28, 'refresher run: 40 x 0.44 s = 17.6 s on one vCPU, primary CPU 22% -> 28%')
for t in ('13:40:00', '14:10:00', '14:40:00', '15:10:00'):
    has(f"'{t}', 'refresher run'", f'refresher run at {t}')
has("'14:03:09', 'no expiry of hot keys'")
# spread TTL: EXPIRE with a random TTL of 30-60 min at 13:25:00; each hot key stampedes alone
rng = random.Random(7)
spread = []
for name, r in (('listing:cat:17:p1:popular', 92), ('listing:cat:4:p1:popular', 61), ('listing:cat:112:p1:popular', 44), ('listing:cat:9:p1:popular', 38)):
    at = sec('13:25:00') + rng.randint(1800, 3600)
    dups = round(r * BASE)
    cpu = round(22 + 100 * dups * BASE / (16 * 10))
    spread.append((name, hms(at), dups, cpu))
    has(f"['{name}', '{hms(at)}', {dups}, '{cpu}%', '0%']", f'spread-ttl: {name} expires {hms(at)}, {dups} duplicate loads, CPU {cpu}% in that 10 s window')
# raise TTL to 6 h: the 14:03 spike still happens (keys still carry the old TTL), then keys move to 6 h
nxt6 = sec('14:03:09') + OFFSET + 6 * 3600
check(hms(nxt6) == '20:03:48', 'next synchronised expiry with a 6 h TTL: 20:03:48')
has("'20:03:48'")
CATALOGUE, CHANGES_15MIN, PAGE = 240_000, 3000, 24   # illustrative assumptions
lam = PAGE * -math.log(1 - CHANGES_15MIN / CATALOGUE) / 15          # per minute, per listing page


def stale_share(ttl_min):
    x = lam * ttl_min
    return 1 - (1 - math.exp(-x)) / x


s1, s6 = round(100 * stale_share(60)), round(100 * stale_share(360))
check((s1, s6) == (42, 86), f'listing views with at least one outdated price: {s1}% with 1 h, {s6}% with 6 h')
has(f"'{s1}%'"); has(f"'{s6}%'")
# scale to 16 pods: 480 concurrent statements per batch
D16 = BASE * 480 / CORES * K
b16 = 1 + int((TIMEOUT + 0.5) // D16)
check(round(D16) == 26 and b16 == 2, f'16 pods: batches of 480 take {D16:.1f} s; waiters give up before batch 3')
ex16 = 480 + 480 - OTHER
to8 = 8 * (THREADS - 30) - (execs[1] + execs[2])
to16 = 16 * (THREADS - 30) - (480 - OTHER)
nxt16 = sec('14:03:09') + 3600 + b16 * round(D16)
check((ex16, to8, to16) == (951, 889, 2249), f'executions {ex16}, requests timed out waiting: 8 pods {to8}, 16 pods {to16}')
for v in ('951', '889', '2,249', hms(nxt16)):
    has(f"'{v}'", f'scale-pods table contains {v}')
has("'52 s'")
check(hms(nxt16) == '15:04:01', 'next spike with 16 pods at 15:04:01')

# ---------------------------------------------------------------- 5xx at the peak (10-second window)
# Two sources: HikariCP timeouts (503 from catalog-api) and gateway 504s (30 s upstream timeout) for
# requests held in the Tomcat accept queues while every request thread is busy. The first is modelled;
# the second is the remainder and is only bounded (assumption: acceptCount 100 per pod).
window_requests = 1420 * 10
hikari_share = 100 * to8 / window_requests
gateway_504 = round(0.092 * window_requests) - to8
check(round(hikari_share, 1) == 6.3, f'HikariCP timeouts: {to8} of {window_requests:,} requests in the peak 10 s = {hikari_share:.1f}%')
check(0 < gateway_504 <= 8 * 100, f'gateway 504s make up the rest of 9.2%: {gateway_504} requests, within 8 pods x acceptCount 100')
has('catalog-api errors (its handler maps a pool timeout to 503) plus 504 responses from the gateway (30 s upstream timeout)')
errs = [(G(sec(st)), e) for st, dur, e, _ in spikes if dur > TIMEOUT]
check(all(a[1] < b[1] for a, b in zip(errs, errs[1:])), 'peak 5xx grows across the four paged spikes')

print(f'\nall {checks} checks passed')
