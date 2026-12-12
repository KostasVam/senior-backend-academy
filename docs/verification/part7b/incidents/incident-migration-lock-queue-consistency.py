"""Part 7B, P7B.5: exhibit consistency for incident-migration-lock-queue.

The production-scale exhibits of the incident are synthetic. This script states one model of the
incident (inputs below), derives every related number from it, and checks that the incident file
shows exactly those numbers, in the exhibits, the mitigation evidence, the leadership impact facts
and the reference impact arithmetic. It also checks that every line of the observed reproduction
exhibit occurs, in order, in the recorded PostgreSQL 17.2 runs:
  docs/verification/part7/migration-lock-queue.md                       (Part 7.0)
  docs/verification/part7b/incidents/migration-lock-queue/lockqueue_7b.out.txt  (Part 7B)
and that every exhibit caption carries an "Exhibit data:" label.

Run: python incident-migration-lock-queue-consistency.py
"""
import ast
import math
import re
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
TS = (ROOT / 'src/content/incidents/migration-lock-queue.ts').read_text(encoding='utf-8')
RUN70 = (ROOT / 'docs/verification/part7/migration-lock-queue.md').read_text(encoding='utf-8')
RUN7B = (ROOT / 'docs/verification/part7b/incidents/migration-lock-queue/lockqueue_7b.out.txt').read_text(
    encoding='utf-8'
)
checks = 0


def norm(text: str) -> str:
    """Collapse whitespace and Prettier's line breaks inside arrays."""
    text = re.sub(r'\s+', ' ', text)
    text = re.sub(r'\[ ', '[', text)
    return re.sub(r',? \]', ']', text)


EVIDENCE = TS[TS.index('evidence: ['):TS.index('initialEvidence:')]
CHUNKS = EVIDENCE.split('category:')[1:]


def block(exhibit_id: str) -> str:
    found = [c for c in CHUNKS if f"id: '{exhibit_id}'," in c]
    assert len(found) == 1, f'exhibit {exhibit_id!r} not found once'
    return found[0]


def has(where: str, *texts: str) -> None:
    """Text occurs in an exhibit (by id) or, with where='*', anywhere in the incident."""
    global checks
    hay = norm(TS if where == '*' else block(where))
    for t in texts:
        assert norm(t) in hay, f'{where}: expected {t!r}'
        checks += 1


def eq(label: str, got, want) -> None:
    global checks
    assert got == want, f'{label}: incident {got}, model {want}'
    checks += 1
    print(f'  ok  {label}: {got}')


def half_up(x: float, step: float = 1) -> float:
    return math.floor(x / step + 0.5) * step


def series(exhibit_id: str, name: str) -> dict:
    b = block(exhibit_id)
    i = b.index(f"name: '{name}'")
    j = b.index('points:', i)
    depth, end = 0, None
    for pos in range(b.index('[', j), len(b)):
        if b[pos] == '[':
            depth += 1
        elif b[pos] == ']':
            depth -= 1
            if depth == 0:
                end = pos
                break
    return dict(ast.literal_eval(b[b.index('[', j):end + 1]))


def impact_fact(fact_id: str) -> float:
    lead = TS[TS.index('impactData:'):TS.index('priorities:')]
    m = re.search(r"id: '" + re.escape(fact_id) + r"',.*?value: ([0-9.]+),", lead, re.S)
    assert m, fact_id
    return float(m.group(1))


def estimate(est_id: str) -> tuple[float, float]:
    ref = TS[TS.index('referenceImpact:'):]
    m = re.search(r"id: '" + re.escape(est_id) + r"',.*?low: (-?[0-9.]+),\s*high: (-?[0-9.]+),", ref, re.S)
    assert m, est_id
    return float(m.group(1)), float(m.group(2))


def t(hms: str) -> datetime:
    return datetime.strptime(hms, '%H:%M:%S')


def hm(d: datetime) -> str:
    return d.strftime('%H:%M')


def hms(d: datetime) -> str:
    return d.strftime('%H:%M:%S')


# ---------------------------------------------------------------- model inputs (assumptions)
BASE = 2.5                 # checkout sessions per second at the lunchtime peak (forecast)
RETRY = 0.7                # extra requests per failed session (customers retrying)
BASKET = 64.80             # EUR, average basket
FULFIL_RATE = 9.0          # courier status updates per second
R_POD = 3.6                # requests per second per checkout pod that borrow a connection
PODS, POOL, CONN_TIMEOUT_S = 12, 10, 5
FULFIL_PODS, FULFIL_POOL = 6, 8
CATALOG_CONN, CATALOG_ACTIVE, MON_CONN = 80, 6, 6
MAX_CONN, RESERVED = 300, 3
GATEWAY_S = 20
POOL_FILL_S = 3            # seconds for every pool to fill once the queue starts
VCPU = 16
SCALE_TO = 24
SURGE_RATE, SURGE_S = 3.6, 600   # completed checkouts per second for 10 min after recovery
T_EXPORT = t('13:31:07')
EXPORT_MEDIAN, EXPORT_MAX, UPLOAD_MIN = 52, 56, 4
CUTOFF = t('15:30:00')
T_DEPLOY = t('14:02:10')
T_STARTED = t('14:02:31')  # container start of the 7.4.0 pod
T0 = t('14:02:44')         # Flyway starts V87; the queue starts
T_ALERT = t('14:05:00')
T_DEC = t('14:12:00')      # decision time; impact facts measured here
T_CANCEL = t('14:15:20')
T_FIX = t('14:15:21')      # queue drained
BACKOFF_S = 10
EXIT_AFTER_CANCEL_S = 4
NOT_RETURNING_LOW = 0.15

print('timeline and dashboard')
x_deploy = round((T_DEPLOY - t('13:50:00')).total_seconds() / 60, 2)
has('checkout-dashboard', f'x: {x_deploy}', 'x: 15,')
eq('alert marker at 14:05 = 15 min after 13:50', (T_ALERT - t('13:50:00')).total_seconds() / 60, 15)
failed_rate = BASE * (1 + RETRY)
fail = series('checkout-dashboard', 'failed')
done = series('checkout-dashboard', 'completed')
eq('failed per second during the outage', fail[13], round(failed_rate, 2))
eq('completed per second during the outage', done[22], 0)
eq('completed per second before (forecast)', done[12], BASE)
has('*', 'after 2 minutes 16 seconds of zero checkouts')
eq('alert delay after the queue started (s)', (T_ALERT - T0).total_seconds(), 136)

print('impact at the decision time')
dec_s = (T_DEC - T0).total_seconds()
sessions_dec = BASE * dec_s
attempts_dec = failed_rate * dec_s
eq('minutes without a checkout at 14:12', impact_fact('minutes-down'), round(dec_s / 60, 1))
eq('failed sessions at 14:12', impact_fact('sessions-failed'), half_up(sessions_dec))
eq('failed requests at 14:12', impact_fact('attempts-failed'), half_up(attempts_dec))
eq('checkouts per minute', impact_fact('checkout-rate'), BASE * 60)
eq('basket EUR', impact_fact('basket'), BASKET)
value_dec = half_up(sessions_dec * BASKET)
eq('value of failed sessions at 14:12', impact_fact('value-failed'), value_dec)
eq('failed courier updates at 14:12', impact_fact('courier-failed'), half_up(FULFIL_RATE * dec_s))
has(
    'checkout-impact',
    "'Minutes without a completed checkout at 14:12:00', 9.3",
    "'Checkout sessions that failed (distinct baskets)', 1390",
    "'Failed checkout requests, retries included', 2363",
    "'Checkouts expected per minute at this hour (forecast)', 150",
    "'EUR 64.80'",
    "'EUR 90,072'",
    "'Failed courier status updates', 5004",
)
per_min_value = BASE * 60 * BASKET
eq('basket value lost per minute', per_min_value, 9720)
has('*', 'about EUR 9,700 of baskets a minute', 'about 150 orders and EUR 9,700 a minute')

print('pools and connections')
pending = R_POD * CONN_TIMEOUT_S - 1
eq('pending threads per pod', series('hikari-metrics', 'pending')[13], pending)
eq('active per pod during the outage', series('hikari-metrics', 'active')[22], POOL)
has('checkout-log', f'request timed out after {CONN_TIMEOUT_S * 1000}ms (total={POOL}, active={POOL}, idle=0, waiting={int(pending)})')
has('checkout-log', f"at: '{hms(T0 + timedelta(seconds=POOL_FILL_S + CONN_TIMEOUT_S))}.304'")
has('checkout-log', f"at: '{hms(T0 + timedelta(seconds=GATEWAY_S))}.551'", f'upstream timeout after {GATEWAY_S * 1000} ms')
checkout_conn, fulfil_conn = PODS * POOL, FULFIL_PODS * FULFIL_POOL
sessions_total = checkout_conn + fulfil_conn + CATALOG_CONN + MON_CONN + 2
non_superuser = MAX_CONN - RESERVED
eq('client sessions (120 + 48 + 80 + 6 + export + flyway)', sessions_total, 256)
has('pg-activity', f'{sessions_total} client sessions in total; {checkout_conn + fulfil_conn + 1} of them wait')
has('status-1409', f"'{sessions_total} of {non_superuser} non-superuser slots'")
free = non_superuser - sessions_total
has('*', f'orders-db has {free} free connection slots')
has('pg-activity', f'[{checkout_conn}, ', f'[{fulfil_conn}, ', f'[{CATALOG_CONN}, ', f'[{MON_CONN}, ')
behind = checkout_conn + fulfil_conn
has('*', f'{behind} application sessions blocked by pid 51877')
lk = norm(block('pg-locks'))
nums = [int(n) for n in re.findall(r"'[tf]', (\d+)\]", lk)]
eq('pg_locks rows: 1 + 1 + 43 + 77 + 41 + 7', nums, [1, 1, 43, 77, 41, 7])
eq('checkout locks waiting', nums[2] + nums[3], checkout_conn)
eq('fulfilment locks waiting', nums[4] + nums[5], fulfil_conn)
requests_0000_0009 = round(R_POD * PODS * 540)
has('version-traffic', f"['7.3.2', 12, 12, {requests_0000_0009}, '100%']")
cpu = series('db-resources', 'CPU')
eq('CPU during the outage = one core of 16, rounded', cpu[22], round(100 / VCPU))

print('settlement export')
expected_end = T_EXPORT + timedelta(minutes=EXPORT_MEDIAN)
has('settlement-job', f"'about {hm(expected_end)}'", '48 to 56 minutes, median 52', '15:30; upload takes about 4 minutes')
progress = (t('14:11:00') - T_EXPORT).total_seconds() / 60 / EXPORT_MEDIAN
has('settlement-job', f'about {round(progress * 100)}% by elapsed time')
lost_min = int((T_CANCEL - T_EXPORT).total_seconds() // 60)
eq('export work lost if terminated at 14:15:20 (whole minutes)', lost_min, 44)
has('after-terminate', f'run failed after {lost_min} minutes')
rerun = t('14:25:00')
rerun_end = rerun + timedelta(minutes=EXPORT_MEDIAN)
upload = rerun_end + timedelta(minutes=UPLOAD_MIN)
slack = (CUTOFF - upload).total_seconds() / 60
has('after-terminate', f'expected end {hm(rerun_end)}, upload by {hm(upload)}', f"'{int(slack)} minutes, if the rerun")
has('*', f'{int((CUTOFF - rerun).total_seconds() / 60)} minutes before the cutoff')
lo, hi = estimate('payout-slack')
slack_at = lambda start: (CUTOFF - (t(start) + timedelta(minutes=EXPORT_MEDIAN + UPLOAD_MIN))).total_seconds() / 60
slack_slow = lambda start: (CUTOFF - (t(start) + timedelta(minutes=EXPORT_MAX + UPLOAD_MIN))).total_seconds() / 60
eq('payout slack, rerun at 14:35 at the slowest runtime (low)', lo, slack_slow('14:35:00'))
has('*', f'15:31, 1 minute late', f'15:35, {int(-slack_slow("14:35:00"))} minutes late')
eq('payout slack, rerun at 14:20 (high)', hi, slack_at('14:20:00'))
has('*', 'leave 9 minutes of slack', 'leaves 9 minutes of slack')

print('mitigation evidence')
exit_at = T_CANCEL + timedelta(seconds=EXIT_AFTER_CANCEL_S)
restart_at = exit_at + timedelta(seconds=BACKOFF_S)
rerun_ddl = restart_at + (T0 - T_STARTED)
full_again = rerun_ddl + timedelta(seconds=POOL_FILL_S)
has('after-cancel-only', f"'{hms(exit_at)}'", f"'{hms(restart_at)}'", f"'{hms(rerun_ddl)}'", f"'{hms(full_again)}'")
relief = int((rerun_ddl - T_FIX).total_seconds())
has('*', f'Checkouts completed for {relief} seconds.', f'Checkouts complete for {relief} seconds. At {hms(rerun_ddl)}')
scale_new = (SCALE_TO - PODS) * POOL
opened, refused = free, scale_new - free
has('after-scale-out', f"'{sessions_total} of {non_superuser}'", f"'{non_superuser} of {non_superuser}'")
has('after-scale-out', f', 0, {refused}]', f', {behind}, {behind + opened}]')
has('*', f'{refused} new connections are refused', f'{opened} more sessions wait behind the ALTER')
has('after-rollback', f"'Sessions waiting behind pid 51877', {behind}")
has('after-undo-cancel', f'{SURGE_RATE} per second on average (forecast {BASE})')
extra = round((SURGE_RATE - BASE) * SURGE_S)
has('after-undo-cancel', f"'{extra}'")

print('reference impact arithmetic')
fix_s = (T_FIX - T0).total_seconds()
sessions_fix = BASE * fix_s
eq('outage seconds 14:02:44 to 14:15:21', fix_s, 757)
has('*', f'757 s × 2.5 = {sessions_fix:,.1f}, about {half_up(sessions_fix):,.0f}')
lo_s = BASE * (t('14:15:00') - T0).total_seconds()
hi_s = BASE * (t('14:22:00') - T0).total_seconds()
eq('sessions estimate', estimate('sessions-total'), (lo_s, hi_s))
has('*', f'736 s × 2.5 = {lo_s:,.0f}', f'1,156 s × 2.5 = {hi_s:,.0f}')
v_lo, v_hi = lo_s * BASKET, hi_s * BASKET
eq('value estimate (rounded to 100)', estimate('value-total'), (half_up(v_lo, 100), half_up(v_hi, 100)))
has('*', f'= {v_lo:,.0f}, rounded to', f'= {v_hi:,.0f}, rounded to')
back = extra / half_up(sessions_fix)
not_back_hi = 1 - round(back, 2)
eq('share back within 10 min (rounded)', round(back * 100), 35)
l_lo, l_hi = lo_s * NOT_RETURNING_LOW * BASKET, hi_s * not_back_hi * BASKET
eq('value not recovered (rounded to 100)', estimate('value-lost'), (half_up(l_lo, 100), half_up(l_hi, 100)))
has('*', f'= {l_lo:,.0f}, rounded to 17,900', f'= {l_hi:,.0f}, rounded to 121,700', f'({extra} extra checkouts of 1,893, 35% back)')
wait_lo = round((expected_end - T_DEC).total_seconds() / 60)
wait_hi = round(((T_EXPORT + timedelta(minutes=EXPORT_MAX)) - T_DEC).total_seconds() / 60)
eq('cost of waiting (sessions)', estimate('cost-of-waiting'), (wait_lo * BASE * 60, wait_hi * BASE * 60))
has('*', f'about EUR {half_up(wait_lo * BASE * 60 * BASKET, 1000):,.0f})', f'about EUR {half_up(wait_hi * BASE * 60 * BASKET, 100):,.0f})')
has('*', f'about {wait_lo} more minutes without checkout, about {wait_lo * BASE * 60:,.0f} baskets and EUR {half_up(wait_lo * BASE * 60 * BASKET, 1000):,.0f}')
has('*', 'about 1,840 to 2,890 failed baskets, EUR 119,000 to 187,000')
has('*', 'About 1,890 baskets failed across all stores')

print('observed reproduction lines against the recorded runs')
repro = block('repro-observed')
code_body = repro[repro.index('code: code`') + len('code: code`'):repro.index('`', repro.index('code: code`') + 11)]
lines = [ln.strip() for ln in code_body.splitlines() if ln.strip() and not ln.strip().startswith('##')]
src_lines = {
    '70': [ln.strip() for ln in RUN70.splitlines()],
    '7b': [ln.strip() for ln in RUN7B.splitlines()],
}
pos = {'70': 0, '7b': 0}
section = None
for raw in code_body.splitlines():
    s = raw.strip()
    if s.startswith('## Part 7.0'):
        section = '70'
        continue
    if s.startswith('## Part 7B'):
        section = '7b'
        continue
    if not s:
        continue
    assert section, s
    src = src_lines[section]
    try:
        i = src.index(s, pos[section])
    except ValueError:
        raise AssertionError(f'observed line not found in order in run {section}: {s!r}')
    pos[section] = i + 1
    checks += 1
print(f'  ok  {len(lines)} observed lines occur in order in the recorded runs')
assert 'PostgreSQL 17.2 (Debian 17.2-1.pgdg120+1)' in RUN70 and 'PostgreSQL 17.2 (Debian 17.2-1.pgdg120+1)' in RUN7B
checks += 1
print('  ok  both runs report PostgreSQL 17.2')

print('labels')
captions = re.findall(r"category: '[a-z-]+',\s*caption:\s*'((?:[^'\\]|\\.)*)'", EVIDENCE)
captions += re.findall(r"category: '[a-z-]+',\s*caption:\s*\"((?:[^\"\\]|\\.)*)\"", EVIDENCE)
eq('exhibits found', len(CHUNKS), 22)
eq('captions found', len(captions), len(CHUNKS))
for c in captions:
    assert 'Exhibit data:' in c, c
    assert any(k in c for k in ('observed', 'synthetic but consistent', 'illustrative')), c
    checks += 1
print(f'  ok  all {len(captions)} exhibits carry an "Exhibit data:" label')

print(f'all {checks} checks passed')
