"""Part 7B, P7B.4: exhibit consistency for incident-thread-pool-starvation.

Most exhibits of this incident are observed: they come from QuoteStarvation.java, run on
JDK 21.0.5 with HikariCP 7.1.0 and H2 2.5.252 (records in thread-pool-starvation/observed/, method
in thread-pool-starvation/thread-pool-starvation.md). This script

1. reads the observed runs and dumps and checks that every observed exhibit shows exactly those
   numbers and lines;
2. states one model of the incident (inputs below) and derives the derived and synthetic numbers
   (fleet size, projection to 09:12, CPU as a share of the pod limit, connection totals, ratios)
   from it and from the observed run, and checks the incident file shows them.

Run: python incident-thread-pool-starvation-consistency.py
"""
import ast
import re
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
TS = (ROOT / 'src/content/incidents/thread-pool-starvation.ts').read_text(encoding='utf-8')
OBS = Path(__file__).resolve().parent / 'thread-pool-starvation' / 'observed'
JAVA = (Path(__file__).resolve().parent / 'thread-pool-starvation' / 'QuoteStarvation.java').read_text(encoding='utf-8')
checks = 0

# ---------------------------------------------------------------- model inputs (assumptions)
PODS = 6                 # quote-service pods; every pod is taken to behave like the observed one
WORKERS = 8              # quoteExecutor threads (QuoteStarvation: same-pool mode, 8 workers)
LINES = 4                # tariff lookups per quote
BASE, BURST = 4, 80      # quotes per second per pod: normal, and during the batch burst
BURST_START, BURST_END = 8, 16   # seconds after 09:00:00
CALLER_TIMEOUT_S = 2
DB_POOL = 10             # HikariCP maximum-pool-size per pod
BOOKING_CONNECTIONS, MAX_CONNECTIONS = 20, 200   # tariff-db (synthetic)
RAISED_HIKARI, HUGE_POOL = 30, 200
HOST_CPUS, POD_CPU_LIMIT = 6, 2  # the reproduction host; the scenario's pod limit in cores
DIAGNOSIS_AT_S = 12 * 60          # 09:12:00 in seconds after 09:00:00
BIGGER_POOL = 32
THROTTLE = 10


def ok(label: str, got, want) -> None:
    global checks
    assert got == want, f'{label}: incident {got!r}, expected {want!r}'
    checks += 1
    print(f'  ok  {label}: {got!r}')


def has(text: str, label: str, where: str | None = None) -> None:
    global checks
    hay = block(where) if where else TS
    assert text in hay, f'{label}: {text!r} not found' + (f' in {where}' if where else '')
    checks += 1
    print(f'  ok  {label}')


def block(exhibit_id: str) -> str:
    i = TS.index(f"id: '{exhibit_id}',")
    start = TS.rindex('\n    {\n      category:', 0, i)
    nxt = TS.find('\n    {\n      category:', i)
    end = TS.index('\n  initialEvidence', i) if nxt == -1 else nxt
    return TS[start:end]


def series(exhibit_id: str, name: str) -> list[tuple[float, float]]:
    b = block(exhibit_id)
    i = b.index(f"name: '{name}',")
    j = b.index('points: [', i) + len('points: ')
    depth, k = 0, j
    while True:
        depth += {'[': 1, ']': -1}.get(b[k], 0)
        k += 1
        if depth == 0:
            break
    return [tuple(p) for p in ast.literal_eval(b[j:k])]


def table_rows(exhibit_id: str) -> list[list]:
    b = block(exhibit_id)
    j = b.index('rows: [') + len('rows: ')
    depth, k = 0, j
    while True:
        depth += {'[': 1, ']': -1}.get(b[k], 0)
        k += 1
        if depth == 0:
            break
    return ast.literal_eval(b[j:k])


LINE = re.compile(
    r'(\d\d:\d\d:\d\d) t=(\d+)s arr=(\d+) ok=(\d+) 504=(\d+) \| active=(\d+)/(\d+) queue=(\d+) completed=(\d+)'
    r' \| lookups=(\d+) \| timer=(\S+)/(\S+) \| db=(\S+)/(\S+) \| okp99=(\S+) \| hikari=(\d+) (\d+) (\d+) \| cpu=(\S+)'
)


def run(name: str) -> dict[int, dict]:
    rows = {}
    for line in (OBS / f'{name}-stdout.txt').read_text(encoding='utf-8').splitlines():
        m = LINE.search(line)
        if not m:
            continue
        g = m.groups()
        num = lambda v: None if v == '-' else float(v)
        rows[int(g[1])] = dict(
            clock=g[0], arr=int(g[2]), ok=int(g[3]), to=int(g[4]), active=int(g[5]), max=int(g[6]),
            queue=int(g[7]), completed=int(g[8]), lookups=int(g[9]), tp50=num(g[10]), tp99=num(g[11]),
            dp50=num(g[12]), dp99=num(g[13]), okp99=num(g[14]), hact=int(g[15]), hidle=int(g[16]),
            hwait=int(g[17]), cpu=float(g[18]),
        )
    assert sorted(rows) == list(range(1, 31)), f'{name}: expected 30 one-second lines'
    return rows


def thousands(n: int) -> str:
    return f'{n:,}'


# =========================================================================== 1. observed exhibits
inc = run('incident-same-pool-8-burst-80')
print('Observed run incident-same-pool-8-burst-80 (same-pool, 8 workers, 4/s, burst 80/s)')
ok('program configuration matches the model', ('same-pool', WORKERS, BASE, BURST),
   ('same-pool', inc[1]['max'], 4, 80))

# traffic: every second, three series
for name, key in (('requests arriving', 'arr'), ('answered (200)', 'ok'), ('timed out (504)', 'to')):
    ok(f'traffic "{name}"', series('traffic', name), [(t, inc[t][key]) for t in range(1, 31)])

# lookup-latency: seconds with samples only
for name, key in (('pricing.tariff.lookup p99', 'tp99'), ('pricing.tariff.lookup p50', 'tp50'),
                  ('connection time p99', 'dp99'), ('connection time p50', 'dp50')):
    want = [(t, inc[t][key]) for t in range(1, 31) if inc[t][key] is not None]
    ok(f'lookup-latency "{name}"', series('lookup-latency', name), want)
ok('no lookup samples after 09:00:10', max(t for t in inc if inc[t]['tp99'] is not None), 10)

# executor-metrics: observed rows
clock = lambda t: f'09:00:{t:02d}'
rows = table_rows('executor-metrics')
for r in rows[:-1]:
    t = int(r[0][-2:])
    o = inc[t]
    ok(f'executor-metrics {r[0]}', r[1:], [f"{o['active']} / {o['max']}", o['queue'], o['completed'], o['ok'], o['to']])

# when the pool filled and when it stopped completing
first_full = min(t for t in inc if inc[t]['active'] == WORKERS)
frozen_from = min(t for t in inc if all(inc[u]['completed'] == inc[t]['completed'] for u in range(t, 31)))
ok('all 8 threads active from 09:00:09 on', (first_full, all(inc[t]['active'] == WORKERS for t in range(first_full, 31))), (9, True))
ok('completed frozen at 305 from 09:00:10 on', (frozen_from, inc[30]['completed']), (10, 305))
ok('queue grows every second after the pool froze',
   all(inc[t + 1]['queue'] >= inc[t]['queue'] for t in range(frozen_from, 30)), True)
has('All 8 threads have been active since 09:00:09', 'step text: active since 09:00:09')
has('has not moved from 305 since 09:00:10', 'step text: completed frozen since 09:00:10')

# conservation: every arrival is answered, timed out, or still inside its 2-second window
pending = sum(inc[t]['arr'] for t in (29, 30))
ok('arrivals = answered + 504 + the last 2 s of arrivals',
   sum(o['arr'] for o in inc.values()), sum(o['ok'] for o in inc.values()) + sum(o['to'] for o in inc.values()) + pending)

# db-pool
for r in table_rows('db-pool'):
    t = int(r[0][-2:])
    o = inc[t]
    usage = 'no samples' if o['dp50'] is None else f"{o['dp50']} / {o['dp99']} ms"
    ok(f'db-pool {r[0]}', r[1:], [o['hact'], o['hidle'], o['hwait'], usage])
ok('HikariCP never had a waiting thread in the incident run', max(o['hwait'] for o in inc.values()), 0)
ok('HikariCP total = maximum-pool-size', {o['hact'] + o['hidle'] for o in inc.values()}, {DB_POOL})

# thread dumps
dumps = [OBS / 'incident-same-pool-8-burst-80-dump1-jstack.txt', OBS / 'incident-same-pool-8-burst-80-dump2-jcmd.txt',
         OBS / 'incident-same-pool-8-burst-80-dump3-jstack.txt']
texts = [d.read_text(encoding='utf-8') for d in dumps]
# untrimmed dumps, as the tools printed them: the source for anything trimming drops (the deadlock section)
raws = [d.with_name(d.stem + '-raw.txt').read_text(encoding='utf-8') for d in dumps]
for n, (text, raw) in enumerate(zip(texts, raws), start=1):
    ok(f'dump {n}: untrimmed copy is a full dump (header and JNI refs line)',
       (any(l.startswith('Full thread dump') for l in raw.split('\n')[:4]), 'JNI global refs' in raw), (True, True))
    kept = [b.rstrip() for b in re.split(r'\n(?=")', text)[1:]]
    ok(f'dump {n}: every trimmed worker block occurs verbatim in the untrimmed dump', all(b in raw for b in kept), True)
    ok(f'dump {n}: the untrimmed dump has exactly the {len(kept)} quote-worker threads of the trimmed copy',
       raw.count('\n"quote-worker-'), len(kept))
norm = [re.sub(r'cpu=[0-9.]+ms elapsed=[0-9.]+s', '', t) for t in texts]
ok('three dumps identical apart from cpu=/elapsed=', norm[0] == norm[1] == norm[2], True)
stdout = (OBS / 'incident-same-pool-8-burst-80-stdout.txt').read_text(encoding='utf-8').splitlines()
to_s = lambda hms: int(hms[:2]) * 3600 + int(hms[3:5]) * 60 + int(hms[6:8])
ready = to_s(next(l for l in stdout if ' ready pid=' in l)[:8])
taken, last_t = [], 0
for l in stdout:
    m = re.search(r' t=(\d+)s ', l)
    if m:
        last_t = int(m.group(1))
    if '[capture] dump' in l:
        taken.append(last_t)  # the dump falls between counter lines last_t and last_t + 1
cmp_rows = table_rows('dump-comparison')
for n, (text, r) in enumerate(zip(texts, cmp_rows), start=1):
    blocks = re.split(r'\n(?=")', text)[1:]
    waiting = sum('WAITING (parking)' in b and 'CompletableFuture.join' in b and 'QuoteStarvation.java:118' in b
                  and 'ThreadPoolExecutor.runWorker' in b for b in blocks)
    cpus = {m for m in re.findall(r'cpu=([0-9.]+ms)', text)}
    deadlock = 'absent' if 'Found one Java-level deadlock' not in raws[n - 1] else 'present'
    after = inc[taken[n - 1] + 1]
    tool = 'jcmd Thread.print -l' if n == 2 else 'jstack -l'
    ok(f'dump-comparison row {n}', r,
       [n, clock(taken[n - 1]), tool, f'{waiting} of {len(blocks)}', '0.00ms' if cpus == {'0.00ms'} else sorted(cpus),
        deadlock, f"{after['queue']} / {after['completed']}"])
ok('line 118 of QuoteStarvation.java is the same-pool join',
   'join(); // waits on the same pool' in JAVA.splitlines()[117], True)

# the dump excerpt in the incident is dump 1, quote-worker-1, unchanged apart from tabs shown as 4 spaces
excerpt_src = re.split(r'\n(?=")', texts[0])[1].rstrip().replace('\t', '    ').splitlines()
b = block('thread-dump')
code_start = b.index('code: code`') + len('code: code`')
excerpt = [l[10:] if l.startswith(' ' * 10) else l.strip() for l in b[code_start:b.index('`', code_start)].splitlines()]
ok('thread-dump header line', excerpt[1], texts[0].splitlines()[0])
k = excerpt.index(excerpt_src[0])
ok('thread-dump quote-worker-1 block, line for line', excerpt[k:k + len(excerpt_src)], excerpt_src)

# after-restart: the observed run from 09:30:01 on
for name, key in (('requests arriving', 'arr'), ('answered (200)', 'ok'), ('timed out (504)', 'to')):
    pts = series('after-restart', name)
    ok(f'after-restart "{name}" from 09:30:01 = observed run', [p for p in pts if p[0] >= 1], [(t, inc[t][key]) for t in range(1, 31)])
    pre = [p for p in pts if p[0] < 1]
    want_pre = {'arr': [BASE] * 4, 'ok': [0, 0, BASE, BASE], 'to': [BASE, BASE, 0, 0]}[key]
    ok(f'after-restart "{name}" before 09:30 (model: {BASE}/s, all failing before the restart)', [p[1] for p in pre], want_pre)

# bigger pool and separate executor runs
print('Observed runs for the mitigations')


def summary(name: str) -> dict:
    r = run(name)
    return dict(
        arr=sum(o['arr'] for o in r.values()), ok=sum(o['ok'] for o in r.values()), to=sum(o['to'] for o in r.values()),
        end_active=f"{r[30]['active']} / {r[30]['max']}", end_queue=r[30]['queue'], peak_queue=max(o['queue'] for o in r.values()),
        peak_wait=max(o['hwait'] for o in r.values()), peak_hact=max(o['hact'] for o in r.values()),
        okp99max=max(o['okp99'] for o in r.values() if o['okp99'] is not None), rows=r,
    )


fmt = lambda n: thousands(n) if n >= 1000 else n
b80, b200 = summary('bigger-pool-32-burst-80'), summary('bigger-pool-32-burst-200')
rows = table_rows('bigger-pool-results')
for r, s in zip(rows, (b80, b200)):
    ok(f'bigger-pool-results {r[0]}', r[1:], [fmt(s['arr']), fmt(s['ok']), fmt(s['to']), s['end_active'], fmt(s['end_queue']), s['peak_wait']])
ok('32-thread run at 200/s: completed frozen at 1035 from 11 s',
   (b200['rows'][11]['completed'], all(b200['rows'][t]['completed'] == 1035 for t in range(11, 31))), (1035, True))
has('executor.completed stays at 1,035 from 11 s to the end', 'bigger-pool caption: frozen count', 'bigger-pool-results')
d = (OBS / 'bigger-pool-32-burst-200-dump1-jstack.txt').read_text(encoding='utf-8')
d_raw = (OBS / 'bigger-pool-32-burst-200-dump1-jstack-raw.txt').read_text(encoding='utf-8')
ok('32-thread run: untrimmed dump has no deadlock section', 'Found one Java-level deadlock' in d_raw, False)
ok('32-thread run: dump at 20 s has all 32 workers in join at line 118',
   (d.count('"quote-worker-'), d.count('QuoteStarvation.java:118')), (BIGGER_POOL, BIGGER_POOL))
has('a thread dump at 20 s shows all 32 quote-worker threads WAITING', 'bigger-pool caption: dump at 20 s', 'bigger-pool-results')

s80, s200 = summary('separate-pools-burst-80'), summary('separate-pools-burst-200')
rows = table_rows('separate-executor-results')
for r, s in zip(rows, (s80, s200)):
    ok(f'separate-executor-results {r[0]}', r[1:], [fmt(s['arr']), fmt(s['ok']), fmt(s['to']), s['peak_queue'], s['end_queue'], s['peak_hact']])
drained = min(t for t in range(BURST_END + 1, 31) if s200['rows'][t]['queue'] == 0)
ok('separate pools at 200/s: queue empty 3 s after the burst ends', drained - BURST_END, 3)
ok('separate pools at 200/s: slowest answers up to 2 s', s200['okp99max'], CALLER_TIMEOUT_S * 1000.0)
has(f"{s200['to']} requests time out", 'separate-executor caption: timeouts', 'separate-executor-results')

a80 = summary('async-burst-80')
ok('async composition, 8 threads, burst 80/s: every request answered', (a80['ok'], a80['to']), (a80['arr'], 0))
has('every request was answered', 'fix async-composition cites the async run')
w40 = summary('same-pool-8-burst-40')
print(f"  info same-pool, 8 threads, burst 40/s: {w40['ok']} of {w40['arr']} answered, {w40['to']} timeouts (no wedge in this run)")

# =========================================================================== 2. derived and synthetic
print('Derived and synthetic numbers')
batch = PODS * BURST * (BURST_END - BURST_START)
ok('batch size 6 pods x 80/s x 8 s', batch, 3840)
has('about 3,800 requests in 8 s', 'deploy history: about 3,800 requests in 8 s', 'deploy-history')
ok('burst is twenty times the normal rate', BURST // BASE, 20)
has('twenty times the normal rate', 'traffic step: twenty times')

projected = inc[30]['queue'] + BASE * (DIAGNOSIS_AT_S - 30)
proj_row = table_rows('executor-metrics')[-1]
ok('projected 09:12:00 row', proj_row, ['09:12:00 (projected)', f'{WORKERS} / {WORKERS}', thousands(projected), inc[30]['completed'], 0, f'about {BASE}'])

wedged_cpu = statistics.median(o['cpu'] for t, o in inc.items() if t > frozen_from)
cpu_pct = round(wedged_cpu * HOST_CPUS / POD_CPU_LIMIT)
overview = {r[0]: r for r in table_rows('service-overview')}
ok('quote-service CPU, % of the 2-core limit (observed host share x 6 / 2)', overview['quote-service'][4], f'{cpu_pct}%')
normal_p99 = statistics.median(inc[t]['okp99'] for t in range(1, BURST_START + 1))
ok('quote-service normal p99, rounded to 10 ms', overview['quote-service'][5], f'{round(normal_p99 / 10) * 10:.0f} ms')
ok('quote-service p99 = quote timeout', overview['quote-service'][3], f'{CALLER_TIMEOUT_S:.1f} s (quote timeout)')
ok('quote-service pods ready', overview['quote-service'][1], f'{PODS} of {PODS}')

normal_lookup_p99 = statistics.mean(inc[t]['tp99'] for t in range(1, BURST_START + 1))
ratio = inc[10]['tp99'] / normal_lookup_p99
ok('lookup p99 at 09:00:10 is about eight times its usual value', round(ratio), 8)
has('about eight times its usual value', 'misleading explanation: about eight times')

lookup_ms = statistics.median(inc[t]['dp50'] for t in range(1, BURST_START + 1))
ok('connection time about 16 ms', round(lookup_ms), 16)
has('about 16 ms', 'text: about 16 ms')
ok('staging latency before 2.14.0: 4 sequential lookups, about 65 ms', round(LINES * lookup_ms / 5) * 5, 65)
has('from about 65 ms to about 20 ms', 'deploy history: 65 to 20 ms', 'deploy-history')

db = {r[0]: r for r in table_rows('db-sessions')}
ok('tariff-db connections from quote-service', db['Connections from quote-service'][1], f'{PODS * DB_POOL} ({PODS} pods x {DB_POOL})')
ok('tariff-db connections from booking-service', db['Connections from booking-service'][1], BOOKING_CONNECTIONS)
ok('tariff-db max_connections', db['max_connections'][1], MAX_CONNECTIONS)
ok('raised HikariCP pool: 6 x 30 + 20 = the whole limit', PODS * RAISED_HIKARI + BOOKING_CONNECTIONS, MAX_CONNECTIONS)
has(f'up to {PODS * RAISED_HIKARI} connections by quote-service', 'raise-hikari consequence: 180')
has(f'adds {PODS * (RAISED_HIKARI - DB_POOL)} connections', 'raise-hikari why: adds 120')
ok('huge pools: 6 x 200 connections', PODS * HUGE_POOL, 1200)
has(f'would need {thousands(PODS * HUGE_POOL)} connections', 'harmful fix: 1,200 connections')
has(f'limited to {THROTTLE} per second', 'throttle consequence')

# onset after a fresh start: last answer in second 10, first 504 in second 12, burst from second 8
last_ok = max(t for t in inc if inc[t]['ok'] > 0)
ok('pods stop answering about three seconds after the burst begins', last_ok + 1 - BURST_START, 3)
has('within about three seconds the pods stop answering again', 'restart consequence: about three seconds')

# capacity arithmetic for the wedges (lookup time from the observed connection time)
lookup_s = round(lookup_ms) / 1000
db_capacity = DB_POOL / lookup_s
ok('10 connections at about 16 ms serve about 625 lookups per second', round(db_capacity), 625)
ok('a burst of 200 quotes per second needs 800 lookups per second', 200 * LINES, 800)
has('That burst needs 800 lookups per second, while 10 connections at about 16 ms each serve about 625', 'raise-executor why: capacity arithmetic')
utilisation = BURST * (LINES + 1) * lookup_s / WORKERS
ok('8 threads at 80 quotes per second: about 0.8 utilised (5 tasks of 16 ms per quote)', round(utilisation, 1), 0.8)
has('about 0.8 of its capacity', 'raise-executor why: 0.8')
has('its 8 threads were about 0.8 utilised', 'narrative: 0.8')

failed_per_pod = sum(o['to'] for o in inc.values()) + pending + BASE * (DIAGNOSIS_AT_S - 30)
print(f'  info failed quote requests by 09:12, model: {failed_per_pod} per pod, about {PODS * failed_per_pod:,} for {PODS} pods')

print(f'\nall {checks} checks passed')
