#!/usr/bin/env python3
"""Consistency model for incident-k8s-oomkilled (Part 7B, P7B.3).

Every related number in the incident's exhibits is derived here from one memory
model of the statement-export container, and the script asserts that the
incident file contains exactly those numbers.

Exhibit labels used in the incident captions:
  observed                  - real local run (docker-repro; commands lightly edited, output verbatim),
                              see incident-k8s-oomkilled-repro.txt
  synthetic but consistent  - invented for the exercise, numbers derived from this model
  derived                   - post-mitigation exhibits computed by this model
  illustrative              - manifests, change history: realistic, not quantitative

Model (all values MiB unless stated; NMT "scale=MB" prints units of 1,048,576 bytes):
  working set WS(t) = heap (fully pre-touched) + NMT non-heap(t) + untracked(t) + KERNEL
  NMT non-heap moves from its 10-minute value to its plateau in two groups:
    fast group (class, metaspace, threads, GC, direct buffers, ...): time constant TAU_FAST
    slow group (code cache, untracked allocator memory):              time constant TAU_SLOW
  TAU_SLOW is fixed by the NMT snapshot at 215 min (code cache 84 of 96 MB).
  Before minute 10 the JVM is starting: linear from WS(1) to WS(10).
  A kill happens when WS plus a short direct-buffer burst reaches the limit.

Run: python3 incident-k8s-oomkilled-consistency.py  (Python 3.10+, no dependencies)
"""
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
TS = (ROOT / 'src/content/incidents/k8s-oomkilled.ts').read_text(encoding='utf-8')
checks = 0


def check(cond, what):
    global checks
    checks += 1
    if not cond:
        raise SystemExit(f'FAIL: {what}')
    print(f'ok   {what}')


def has(text, what=None):
    check(text in TS, what or f'incident contains {text!r}')


# ---------------------------------------------------------------- inputs
LIMIT = 4096                 # 4Gi
HEAP = 3584                  # -Xms3584m -Xmx3584m, AlwaysPreTouch
KERNEL = 8                   # working set above RSS: page tables and kernel memory charged to the cgroup
# NMT committed MB per category: (10 min after start, 215 min after start, 5.1.4 after 11 days)
NMT = {
    'Class': (16, 19, 18), 'Metaspace': (88, 104, 99), 'Thread': (20, 31, 22), 'Code': (36, 84, 96),
    'GC': (116, 121, 121), 'GCCardSet': (3, 7, 7), 'Compiler': (2, 3, 2), 'Internal': (2, 3, 3),
    'Other': (14, 44, 9), 'Symbol': (20, 23, 22), 'Native Memory Tracking': (6, 9, 8),
    'Shared class space': (13, 13, 13), 'Remaining categories': (2, 3, 3),
}
UNTRACKED = (19, 35, 39)     # RSS minus NMT total committed
SLOW = {'Code'}
CODE_PLATEAU = 96            # 5.2.0 reaches the same code cache size as 5.1.4
UNTRACKED_PLATEAU = 39
WS_1MIN = 3790

# ---------------------------------------------------------------- NMT table
cols = [sum(v[i] for v in NMT.values()) for i in range(3)]
check(cols == [338, 464, 423], f'NMT non-heap totals {cols} = 338, 464, 423')
for c, total in zip(cols, ('3,922', '4,048', '4,007')):
    check(f'{HEAP + c:,}' == total, f'NMT total committed {HEAP}+{c} = {total}')
has("['Total committed', '3,922', '4,048', '4,007']")
has("['Total without Java Heap', 338, 464, 423]")
rss = [HEAP + c + u for c, u in zip(cols, UNTRACKED)]
check(rss == [3941, 4083, 4046], f'RSS = heap + NMT + untracked = {rss}')
has("['Process resident set size (from /proc/1/status)', '3,941', '4,083', '4,046']")
ws_cols = [r + KERNEL for r in rss]
check(ws_cols == [3949, 4091, 4054], f'working set = RSS + {KERNEL} = {ws_cols}')
has("['Container working set', '3,949', '4,091', '4,054']")
check(LIMIT - ws_cols[2] == 42, '5.1.4 settled 42 MiB below the limit')
check(round(100 * ws_cols[2] / LIMIT) == 99, '5.1.4 at 99% of the limit (an alert at 90% would have fired)')
check(LIMIT - HEAP == 512, 'headroom above the pre-touched heap is 512 MiB')
check(cols[1] + UNTRACKED[1] == 499, 'non-heap + untracked at 13:33 = 499 MB ("about 500 MB")')

# ---------------------------------------------------------------- plateau and curve
plateau_nmt = sum((CODE_PLATEAU if k in SLOW else v[1]) for k, v in NMT.items())
check(plateau_nmt == 476, f'5.2.0 NMT non-heap plateau {plateau_nmt} MB')
check(plateau_nmt - cols[2] == 53, '5.2.0 adds 53 MB of tracked native memory over 5.1.4 ("about 50 MB")')
WS_PLATEAU = HEAP + plateau_nmt + UNTRACKED_PLATEAU + KERNEL
check(WS_PLATEAU == 4107, f'5.2.0 working-set plateau {WS_PLATEAU} MiB, 11 above the limit')
FAST_RISE = sum(v[1] - v[0] for k, v in NMT.items() if k not in SLOW)        # 78
SLOW_RISE = (CODE_PLATEAU - NMT['Code'][0]) + (UNTRACKED_PLATEAU - UNTRACKED[0])  # 80
SLOW_LEFT_215 = (CODE_PLATEAU - NMT['Code'][1]) + (UNTRACKED_PLATEAU - UNTRACKED[1])  # 16
TAU_SLOW = 205 / math.log(SLOW_RISE / SLOW_LEFT_215)
TAU_FAST = 30.0
check(abs(TAU_SLOW - 127.4) < 0.1, f'slow time constant {TAU_SLOW:.1f} min from code cache 84 of 96 at 215 min')
check(math.isclose(ws_cols[0] + FAST_RISE + SLOW_RISE, WS_PLATEAU), 'curve rises 78 + 80 MiB from 3,949 to the plateau')


def ws(t, heap=HEAP, plateau=WS_PLATEAU):
    """Working set t minutes after container start, for a given heap size."""
    shift = heap - HEAP
    if t < 10:
        return WS_1MIN + (ws_cols[0] - WS_1MIN) * (t - 1) / 9 + shift
    fast = FAST_RISE * math.exp(-(t - 10) / TAU_FAST)
    slow = SLOW_RISE * (plateau - ws_cols[0] - FAST_RISE) / SLOW_RISE * math.exp(-(t - 10) / TAU_SLOW)
    return plateau - fast - slow + shift


check(round(ws(215)) == 4091, 'model WS(215 min) = 4,091 (NMT snapshot at 13:33)')
check(FAST_RISE * math.exp(-205 / TAU_FAST) < 0.5, 'fast group has reached its plateau by 215 min (NMT column 2)')

series = {t: round(ws(t)) for t in (10, 30, 60, 90, 120, 150, 180, 215)}
pts = ', '.join(f'[{t}, {v}]' for t, v in series.items())
has(f'[[1, {WS_1MIN}], {pts}, [223, 4096]]', f'memory-series working set points = model {series}')

# kill: base WS plus a direct-buffer burst reaches the limit
kill_t = 223 + 43 / 60 + 0  # 09:58:07 -> 13:41:50 = 223 min 43 s
burst = LIMIT - ws(kill_t)
check(3 <= burst <= 5, f'kill at {kill_t:.1f} min needs a {burst:.1f} MiB burst (about one 4 MiB Netty chunk)')
has('Tue, 17 Nov 2026 09:58:07')
has('Tue, 17 Nov 2026 13:41:50')

# lifetimes of the other pods: burst needed at that age stays within 2 to 8 MiB
for pod, life in (('m2xkp', 3 * 60 + 43), ('9tq4c', 3 * 60 + 39), ('hv7zd', 4 * 60 + 2), ('w5n2r', 3 * 60 + 51), ('c8kfl', 3 * 60 + 47)):
    b = LIMIT - ws(life)
    check(1.5 <= b <= 8, f'pod {pod} killed after {life} min needs a {b:.1f} MiB burst')
restarts = [5, 5, 4, 5, 4]
check(sum(restarts) == 23, 'restarts across pods sum to 23 (alert text)')
for peak, pct in ((2302, 64), (2311, 64), (2296, 64), (2318, 65), (2289, 64)):
    check(round(100 * peak / HEAP) == pct, f'heap peak {peak} = {pct}% of {HEAP}')

# ---------------------------------------------------------------- kernel log and cgroup files
check(LIMIT * 1024 == 4194304, 'dmesg usage and limit 4194304 kB = 4,096 MiB')
anon_kb, file_kb, pgt_kb = 4169216, 15104, 8580
check(anon_kb + file_kb + pgt_kb <= LIMIT * 1024, 'anon + file + page tables fit inside the limit')
check(anon_kb / (anon_kb + file_kb) > 0.99, 'more than 99% of the killed process memory is anonymous')
has('memory.max\n          4294967296', 'cgroup memory.max = 4294967296 bytes')
age_at_4439 = (13 * 60 + 44 + 39 / 60) - (13 * 60 + 41 + 52 / 60)
cg_ws = round(ws(age_at_4439))
INACTIVE_FILE, ACTIVE_FILE, CG_KERNEL = 21, 16, 9
cg_current = cg_ws + INACTIVE_FILE
cg_anon = cg_current - INACTIVE_FILE - ACTIVE_FILE - CG_KERNEL
check(cg_ws == 3822, f'new container at 13:44:39 (age {age_at_4439:.2f} min) has working set {cg_ws} MiB')
has(f'memory.current\n          {cg_current * 2**20}', f'memory.current = {cg_current} MiB')
has(f'anon {cg_anon * 2**20}', f'memory.stat anon = {cg_anon} MiB')
has(f'file {(INACTIVE_FILE + ACTIVE_FILE) * 2**20}', 'memory.stat file = 37 MiB')
has(f'inactive_file {INACTIVE_FILE * 2**20}')
has('oom 5\n          oom_kill 5', 'memory.events oom_kill = 5 = Restart Count of the pod')
has('max 2391', 'memory.events max equals the dmesg failcnt (same pod cgroup)')
has('Restart Count:  5')

# ---------------------------------------------------------------- node arithmetic (kubectl floors percentages)
alloc_mi = 31731564 / 1024
check(math.floor(100 * 22272 / alloc_mi) == 71 and math.floor(100 * 26 * 1024 / alloc_mi) == 85, 'node memory requests 71%, limits 85%')
check(math.floor(100 * 5350 / 7910) == 67 and math.floor(100 * 7000 / 7910) == 88, 'node cpu requests 67%, limits 88%')
check(math.floor(100 * 17946 / alloc_mi) == 57 and math.floor(100 * 3120 / 7910) == 39, 'kubectl top 57% memory, 39% cpu')
check(round(100 * (22272 + 1024) / alloc_mi) == 75, 'node-b-07 requests rise to 75% after the 5Gi change: it still fits')

# ---------------------------------------------------------------- APM leak alert (misleading)
growth = ws_cols[1] - ws_cols[0]
check(growth == 142 and round(100 * growth / ws_cols[0], 1) == 3.6, 'APM alert: +142 MiB = 3.6% over 3 h 25 min')
has('+142 MiB (+3.6%)')

# ---------------------------------------------------------------- mitigations
# raise-limit: 5Gi, same curve
hours = (0.5, 1, 2, 4, 6, 8, 12)
rl = [(h, round(ws(h * 60))) for h in hours]
check(round(ws(720)) == 4107 and 5120 - 4107 == 1013, 'raise-limit: plateau 4,107 MiB, 1,013 MiB below 5,120')
has(', '.join(f'[{h}, {v}]' for h, v in rl), f'after-raise-limit points {rl}')
# rollback: 5.1.4 curve, same shape, plateau 4,054
rb = [(h, round(ws(h * 60, plateau=ws_cols[2]))) for h in hours]
has(', '.join(f'[{h}, {v}]' for h, v in rb), f'after-rollback points {rb}')
# lower-heap: heap 2,560, G1 GC structures scale with the heap
LOW = 2560
gc_now = NMT['GC'][1]
gc_low = round(gc_now * LOW / HEAP)
low_plateau = WS_PLATEAU - (HEAP - LOW) - (gc_now - gc_low)
check(gc_low == 86 and low_plateau == 3048, f'lower-heap: GC structures {gc_low} MB, plateau {low_plateau} MiB')
check(LIMIT - low_plateau == 1048, 'lower-heap leaves 1,048 MiB headroom')
ALLOC_RATE = (2274 - 921) / (3557.930 - 3541.208)   # MiB/s between two young GCs in the GC log
check(round(ALLOC_RATE) == 81, f'allocation rate {ALLOC_RATE:.1f} MiB/s from the GC log')
EDEN_LOW = 1180   # assumption: G1 sizes eden smaller in a 2,560 MiB heap (illustrative)
check(round(1353 / ALLOC_RATE, 1) == 16.7 and round(EDEN_LOW / ALLOC_RATE, 1) == 14.6, 'young GC every 16.7 s now, 14.6 s with 2,560 MiB')
for h in (1, 4, 12):
    v = round(ws(h * 60) - (HEAP - LOW) - (gc_now - gc_low))
    has(f"'{h} h', '{v:,}'", f'after-lower-heap working set at {h} h = {v}')
# raise-xmx: heap 3,840 pre-touched; crosses the limit within minutes
XMX = 3840
t = 1.0
while ws(t, heap=XMX) < LIMIT:
    t += 0.01
check(3.7 < t < 3.9, f'raise-xmx: killed {t:.2f} min after each start')
check(XMX + cols[0] > LIMIT, '3,840 + 338 MiB > 4,096 (hypothesis text)')
run = t
backoff = [10, 20, 40, 80, 160, 300, 300]
starts = [0, 1.2, 2.4, 3.6, 4.8]   # rolling update, one pod every 1.2 min
SNAP = 30.0
PODS = ['4kq2m', 'b7xwd', 'n9c5t', 'r2hvl', 'z6pfj']
lines = []
for name, s in zip(PODS, starts):
    clock, n, last_end = s, 0, None
    while True:
        end = clock + run
        if end > SNAP:
            status = 'Running'
            ready = '1/1' if SNAP - clock > 70 / 60 else '0/1'
            break
        n += 1
        last_end = end
        nxt = end + backoff[min(n - 1, len(backoff) - 1)] / 60
        if nxt > SNAP:
            status, ready = 'CrashLoopBackOff', '0/1'
            break
        clock = nxt
    ago = round((SNAP - last_end) * 60)
    ago_s = f'{ago}s' if ago < 120 else f'{ago // 60}m{ago % 60}s'  # kubectl HumanDuration
    restarts_col = f'{n} ({ago_s} ago)'
    lines.append(f'statement-export-5f8c6b7d94-{name}   {ready:<7} {status:<18} {restarts_col:<15} {round(SNAP - s)}m')
print(chr(10).join(lines))
check([l.split()[3] for l in lines] == ['6', '6', '5', '5', '5'], 'raise-xmx: 6 or 5 restarts per pod 30 min into the rollout')
for line in lines:
    has(line, f'after-raise-xmx row: {line}')
# describe excerpt of pod 4kq2m: last run lasted the modelled run length and ended 108 s before the snapshot
run_s = (14 * 3600 + 36 * 60 + 33) - (14 * 3600 + 32 * 60 + 43)
check(abs(run_s - run * 60) < 1, f'4kq2m last run {run_s} s = modelled {run * 60:.0f} s')
has('Started:      Tue, 17 Nov 2026 14:32:43 +0000')
has('Finished:     Tue, 17 Nov 2026 14:36:33 +0000')
# MaxRAMPercentage=95 leaves 5% of 4,096
check(round(LIMIT * 0.05) == 205, 'MaxRAMPercentage=95 leaves about 205 MiB')
check(HEAP / LIMIT == 0.875, 'current heap is 87.5% of the limit; a 60-75% start point gives 2,458-3,072 MiB')

# ---------------------------------------------------------------- restart alert and the observed reproduction
has('the restart alert needs 23 restarts in 24 hours')
check(sum(restarts) == 23, 'restart alert threshold (23 in 24 h) is the count at which it fired')
REPRO = Path(__file__).with_name('incident-k8s-oomkilled-repro.txt').read_text(encoding='utf-8')
block = TS[TS.index("id: 'docker-repro'"):]
block = block[block.index('code`') + 5:block.index('`,')]
outputs = [l.strip() for l in block.splitlines() if l.strip() and not l.strip().startswith('$')]
for line in outputs:
    check(line in REPRO, f'docker-repro output line is in the recorded transcript: {line}')
caps = {'UseSerialGC': 371, 'UseG1GC': 384, 'UseParallelGC': 341}
for gc, cap in caps.items():
    check(f'-XX:+{gc} -Xmx384m' in REPRO and f'VM.maxDirectMemory={cap} MiB' in REPRO, f'observed default direct-memory cap with {gc}: {cap} MiB')
check(caps['UseG1GC'] == 384, 'with G1 the default direct-memory cap equals -Xmx (384 MiB); the incident runs G1 with -Xmx3584m')
has('with G1, as here, that equals -Xmx, 3,584 MiB')

print(f'\nall {checks} checks passed')
