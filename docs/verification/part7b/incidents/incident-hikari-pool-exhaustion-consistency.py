"""Part 7B, P7B.3: exhibit consistency for incident-hikari-pool-exhaustion.

The incident's exhibits are synthetic, except the jstack excerpt inside the thread-dump exhibit,
which is quoted from docs/verification/part7b/thread-dumps/observed/pool-exhaustion-1-jstack.txt
(JDK 21.0.5, HikariCP 7.1.0). This script states one model of the incident (inputs below),
derives every related number from it, and checks that the incident file shows exactly those
numbers. It also checks that the observed excerpt matches the recorded dump line for line.

Run: python incident-hikari-pool-exhaustion-consistency.py
"""
import ast
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
TS = (ROOT / 'src/content/incidents/hikari-pool-exhaustion.ts').read_text(encoding='utf-8')
OBSERVED = ROOT / 'docs/verification/part7b/thread-dumps/observed'
checks = 0


def half_up(x: float, step: float = 1) -> float:
    return math.floor(x / step + 0.5) * step


def block(exhibit_id: str) -> str:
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
PODS, POOL, THREADS = 6, 20, 200            # pods, maximum-pool-size (= minimum-idle), Tomcat threads
CONN_TIMEOUT_S, READ_TIMEOUT_S, GATEWAY_TIMEOUT_S = 30, 60, 30
MAX_CONN, RESERVED, OTHER_CLIENTS = 400, 3, 25
READS, CHECKOUTS, PROMO_SHARE = 60, 8, 0.5  # per pod per second
HOLD_READ, HOLD_DB = 0.05, 0.04             # s a read holds a connection; s of database work per checkout
PARTNER_NORMAL = 0.08                       # s per partner call before 14:12
TRACE_TX_MS, TRACE_CONN_MS = 42290, 310     # from the trace: transaction span, wait for the connection
BUSY_NON_WAITING = 2                        # request threads momentarily doing something else (dump)
SERVED_WAIT_S = 15                          # mean wait of a waiter that does get a connection (uniform)
SATURATED_AT_S = 15 * 60 + 32               # 14:15:32: first timeout logged at 14:16:02, minus 30 s
SHORT_TIMEOUT = 1.0
EXEC_S = 0.0015                             # mean execution time of one statement (p99 3.1 ms)
STMTS_READ, STMTS_PLAIN, STMTS_PROMO = 2, 4, 5   # statements per read, plain checkout, promo checkout
STMTS_PROMO_FAILED = 3                      # select, insert, rollback when the partner call times out
BIG_POOL = 100

promo = CHECKOUTS * PROMO_SHARE
plain = CHECKOUTS - promo
arrivals = READS + CHECKOUTS
short_load = READS * HOLD_READ + plain * HOLD_DB      # connections busy with short borrows, per pod
hold_slow = (TRACE_TX_MS - TRACE_CONN_MS) / 1000      # s a promo checkout holds its connection now
non_superuser = MAX_CONN - RESERVED

# ---------------------------------------------------------------- before the partner slowed
print("normal operation, Little's law per pod")
normal_active = short_load + promo * (PARTNER_NORMAL + HOLD_DB)
active = points('hikari-metrics', 'active')
idle = points('hikari-metrics', 'idle')
pending = points('hikari-metrics', 'pending (threads waiting)')
for x in (0, 5, 10):
    assert abs(active[x] - normal_active) <= 1.5, (x, active[x], normal_active)
    eq(f'14:{x:02d} idle = pool - active', idle[x], POOL - active[x])
print(f'  ok  active 4 to 5 against the model {normal_active:.2f}')
# pg_stat_activity: 'active' = a statement is executing (statements/s x execution time);
# the rest of every borrow is 'idle in transaction' (all access runs in Spring transactions);
# connections in the pool and not lent out are 'idle'.
has('pg-activity', "['  state = active (executing a query)', 0, '0 to 3'],",
    "['  state = idle in transaction', 116, '17 to 25'],", "['  state = idle', 4, '95 to 103'],",
    "'120 (fixed pool of 20 per pod)'],")
in_use_fleet = normal_active * PODS
executing = PODS * (READS * STMTS_READ + plain * STMTS_PLAIN + promo * STMTS_PROMO) * EXEC_S
assert 0 <= executing <= 3, executing
assert 17 <= in_use_fleet - executing <= 25, in_use_fleet - executing
assert 95 <= PODS * POOL - in_use_fleet <= 103
print(f'  ok  normal: {in_use_fleet:.1f} of 120 lent out = {executing:.1f} executing + {in_use_fleet - executing:.1f} idle in transaction; '
      f'{PODS * POOL - in_use_fleet:.1f} idle')
eq('outbox events per second at 14:00 = 6 pods x 8 checkouts', PODS * CHECKOUTS, 48)

# ---------------------------------------------------------------- the ramp: implied partner latency
print('ramp: partner latency implied by the active gauge')
threshold = (POOL - short_load) / promo - HOLD_DB
for x in (12, 14):
    implied = (active[x] - short_load) / promo - HOLD_DB
    assert implied < threshold, (x, implied)
    eq(f'14:{x} idle = pool - active', idle[x], POOL - active[x])
    print(f'      14:{x}: active {active[x]} -> partner {implied:.2f} s (saturation needs {threshold:.2f} s)')
assert pending[14] <= 5, 'momentary waits only, before saturation'

# ---------------------------------------------------------------- saturated
print('saturated (14:16 onwards)')
waiting = THREADS - POOL - BUSY_NON_WAITING
fill_s = (THREADS - POOL) / arrivals
for x in (16, 20, 24, 30):
    assert waiting - 2 <= pending[x] <= THREADS - POOL, (x, pending[x])
    eq(f'14:{x} active', active.get(x, active.get(25)), POOL)
eq('pending at 14:24 = 200 threads - 20 holders - 2 busy', pending[24], waiting)
print(f'  ok  waiting threads refill in {fill_s:.1f} s after a timeout frees them (68 requests/s per pod)')
has('app-log', f'(total={POOL}, active={POOL}, idle=0, waiting={waiting})', 'request timed out after 30001ms (total=20', 'after 30002ms (total=20, active=20, idle=0, waiting=177)')
for ms in re.findall(r'timed out after (\d+)ms', block('app-log')):
    assert CONN_TIMEOUT_S * 1000 < int(ms) <= CONN_TIMEOUT_S * 1000 + 5, ms
    checks += 1
assert block('app-log').count('Connection is not available') == block('app-log').count('(total=20, active=20, idle=0, waiting=')
has('thread-dump', f'{THREADS} threads "http-nio-8080-exec-*"', f' {POOL} threads  RUNNABLE (socket read)',
    f'{waiting} threads  TIMED_WAITING (parking)', f'  {BUSY_NON_WAITING} threads  RUNNABLE')
eq('dump threads add up', POOL + waiting + BUSY_NON_WAITING, THREADS)
eq('log time of the first timeout = saturation + 30 s', SATURATED_AT_S + CONN_TIMEOUT_S, 16 * 60 + 2)

promo_done = PODS * POOL / hold_slow                    # promo checkouts completing per second, fleet
chain = (READS + plain) / promo                         # short borrows between two promo borrows
plain_done = promo_done * plain / promo
commits = promo_done + plain_done
print(f'  hold {hold_slow:.2f} s; promo commits {promo_done:.2f}/s; {chain:.0f} short borrows per promo borrow')
transition = (SATURATED_AT_S - 15 * 60) / 60
commits_1415 = transition * PODS * CHECKOUTS + (1 - transition) * commits
has('kafka-metrics', f"['Produce rate (records/s)', {PODS * CHECKOUTS}, {half_up(commits_1415):.0f}, {half_up(commits):.0f}],")
print(f'  ok  outbox events: 48 at 14:00, {commits_1415:.1f} in the 14:15 minute, {commits:.2f} at 14:30')

served = promo_done / PODS * (1 + chain)                 # waiters served per second, per pod
cycle_rate = (waiting + SERVED_WAIT_S * served) / CONN_TIMEOUT_S
timeouts_min = (cycle_rate - served) * PODS * 60
gateway_ok = plain_done / (PODS * CHECKOUTS)             # promo commits take 42 s > the 30 s gateway timeout
print(f'  connection timeouts {timeouts_min:.0f} per minute (fleet); POST /orders ok at the gateway {gateway_ok:.1%}')
assert promo_done / (PODS * arrivals) < 0.01, 'the 42 s successes are under 1% of requests: p99 is the timeout'
assert GATEWAY_TIMEOUT_S <= 30.4 <= GATEWAY_TIMEOUT_S + 1
has('pg-activity', f"['max_connections (3 reserved for superusers)', {MAX_CONN}, {MAX_CONN}],",
    f"monitoring)', {OTHER_CLIENTS}, '20 to 30'],", "['Connections from order-service', '120 of 120',",
    "'47 s', '< 0.2 s'],")
eq('order-service sessions: active + idle in transaction + idle', 0 + 116 + 4, PODS * POOL)
exec_incident = PODS * served * STMTS_READ * EXEC_S
assert exec_incident < 0.5, exec_incident
print(f'  ok  executing during saturation {exec_incident:.2f} on average: a snapshot with 0 active is the norm')
assert hold_slow < 47 <= READ_TIMEOUT_S, 'the oldest transaction lies between the typical hold and the read timeout'
has('trace-order', f'durMs: {TRACE_TX_MS} }}', f'durMs: {TRACE_CONN_MS} }}', 'durMs: 41873 }')
assert 41873 / 1000 < READ_TIMEOUT_S

# ---------------------------------------------------------------- arithmetic in the texts
print('connection budget and pool arithmetic quoted in the texts')
need_per_pod = promo * hold_slow + short_load
eq('connections a pod would need (about 170)', half_up(need_per_pod, 10), 170)
assert PODS * need_per_pod > 2 * MAX_CONN
eq('non-superuser slots', non_superuser, 397)
eq('slots in use at 14:24', PODS * POOL + OTHER_CLIENTS, 145)
eq('slots free after scale-out to 12 pods', non_superuser - OTHER_CLIENTS - 12 * POOL, 132)
assert 15 * POOL + OTHER_CLIENTS <= non_superuser, 'even a 25% rollout surge of 12 pods (15) fits: scale-out is neutral'
assert PODS * BIG_POOL > non_superuser - OTHER_CLIENTS, 'six pools of 100 cannot all open: bigger-pool is harmful'
refill = (POOL - short_load) / promo
assert 3 <= refill <= 6, refill  # 'About 5 s after it starts'
big_fill = (BIG_POOL - short_load) / promo
assert 20 <= big_fill <= 30, big_fill
eq('leak report: returned 42 s after borrow, 37 s after the 5 s warning', round(hold_slow) - 5, 37)
for t in ['about 170 connections', 'more than twice the server\\\'s 400', 'about 37 s later', 'within about 25 s',
          'About 5 s after it starts', 'leaving 132 of the 397 non-superuser slots free', '372 connections from order-service and 25',
          'about 3 of 20 connections per pod', 'about 7 of 20 are in use per pod', 'about 24 per second', 'about 48 per second',
          'climbs back to about 178', 'climbs back to about 116', 'four times today\\\'s promo checkout rate',
          'waiting=178', '14:15:30', '37 s later']:
    assert t in TS, f'text not found: {t}'
    checks += 1

# ---------------------------------------------------------------- after the mitigations
print('after the mitigations')
flag_active = READS * HOLD_READ + CHECKOUTS * HOLD_DB
has('after-disable-feature', f"(pool 20)', {POOL}, {half_up(flag_active):.0f}],", f"per pod', {waiting}, 0],",
    f"all pods', {half_up(timeouts_min):.0f}, 0],", f"(outbox events)', {half_up(commits):.0f}, {PODS * CHECKOUTS}],",
    f"'{100 - half_up(gateway_ok * 100):.0f}%', '0%'],", f"'30.4 s', '{PARTNER_NORMAL + 0.02:.1f} s'],")
flag_exec = PODS * (READS * STMTS_READ + CHECKOUTS * STMTS_PLAIN) * EXEC_S
has('after-disable-feature', f"idle in transaction', 116, {half_up(PODS * flag_active - flag_exec):.0f}],")
print(f'  ok  flag off: active {flag_active:.2f} per pod, 48 commits/s, {PODS * flag_active - flag_exec:.1f} idle in transaction')

st_active = short_load + promo * (SHORT_TIMEOUT + HOLD_DB)
st_idle_tx = PODS * st_active - PODS * (READS * STMTS_READ + plain * STMTS_PLAIN + promo * STMTS_PROMO_FAILED) * EXEC_S
st_limit = (POOL - short_load) / (SHORT_TIMEOUT + HOLD_DB)
has('after-short-timeout', f"(pool 20)', {POOL}, {half_up(st_active):.0f}],", f"per pod', {waiting}, 0],",
    f"in transaction', 116, {half_up(st_idle_tx):.0f}],", f"'47 s', '{SHORT_TIMEOUT + 0.1:.1f} s'],",
    f"(outbox events)', {half_up(commits):.0f}, {half_up(PODS * plain):.0f}],",
    f"'94%', '{PROMO_SHARE:.0%}'],", f"'94%', '{half_up(100 * PODS * promo / (PODS * arrivals)):.0f}%'],")
assert half_up(st_limit / promo) == 4, 'pool saturates again at about four times the promo rate'
print(f'  ok  1 s timeout: active {st_active:.2f}; saturates again at {st_limit:.1f} promo checkouts/s per pod')

big_open = non_superuser - OTHER_CLIENTS
big_promo_done = big_open / hold_slow
big_commits = big_promo_done * (1 + plain / promo)
big_ok = big_promo_done * plain / promo / (PODS * CHECKOUTS)
has('after-bigger-pool', f"'{PODS * POOL + OTHER_CLIENTS} of {non_superuser}', '{non_superuser} of {non_superuser}'],",
    f"(6 pods)', {PODS * POOL}, {big_open}],", f"other clients', {OTHER_CLIENTS}, {OTHER_CLIENTS}],",
    f"full pool', {waiting}, {THREADS - BIG_POOL - BUSY_NON_WAITING}],",
    f"(outbox events)', {half_up(commits):.0f}, {half_up(big_commits):.0f}],",
    f"'94%', '{100 - half_up(big_ok * 100, 1):.0f}%'],")
assert half_up(100 * (1 - big_ok)) == 82
print(f'  ok  pool 100: {big_open} connections open of 600 configured, {big_commits:.1f} commits/s, error {1 - big_ok:.1%}')

# ---------------------------------------------------------------- the observed excerpt
print('observed jstack excerpt against the recorded dump')
dump = (OBSERVED / 'pool-exhaustion-1-jstack.txt').read_text(encoding='utf-8')
stdout = (OBSERVED / 'pool-exhaustion-stdout.txt').read_text(encoding='utf-8')
excerpt = block('thread-dump').split('---- For comparison')[1]
flat = dump.replace('\t', '')

for line in excerpt.splitlines():
    s = line.strip()
    if s.startswith('"'):
        head = s.split(' ... ')[0]
        assert head in dump, f'thread header not in the observed dump: {head}'
        checks += 1
        start = flat.index(head)
        stanza = flat[start:flat.index('Locked ownable synchronizers', start)].splitlines()
        stanza = [x.strip() for x in stanza]
        pos, gap = 0, False
    elif s == '...':
        gap = True                      # marker for omitted frames: the next line must skip at least one
    elif s.startswith('at ') or s.startswith('- parking') or s.startswith('java.lang.Thread.State'):
        assert s in stanza, f'not in the observed stanza: {s}'
        i = stanza.index(s)
        assert i >= pos, f'out of order: {s}'
        assert (i > pos) == gap or pos == 0, f'omission marker {"missing" if i > pos else "superfluous"} before: {s}'
        pos, gap = i + 1, False
        checks += 1
    elif s.startswith('Locked ownable'):
        assert not gap or pos < len(stanza), 'trailing marker without omitted frames'
assert all(f't={t}s active=2 idle=0 total=2 awaiting=3' in stdout for t in (2, 4, 6, 8))
checks += 1
print('  ok  every frame, state and header line occurs in the recorded dump, in order, with ... markers exactly where frames are omitted; MXBean line matches stdout')

# ---------------------------------------------------------------- labels
ids = re.findall(r"\n      exhibit: \{\n        id: '([\w-]+)'", TS)
for i in ids:
    b = block(i)
    assert 'Exhibit data:' in b and ('synthetic but consistent' in b or 'illustrative' in b), f'{i} has no label'
    checks += 1
print(f'labels: all {len(ids)} exhibits are labelled (observed parts named in the thread-dump caption)')
print(f'all {checks} checks passed')
