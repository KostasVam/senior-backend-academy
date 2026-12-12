#!/usr/bin/env python3
"""Consistency model for incident-stale-reads-after-failover (Part 7B, P7B.5).

This is a MODEL, not a measurement. Every related number in the incident's synthetic exhibits
is derived here from one description of the cluster, the WAL burst, the failover, the split
brain and the recovery, and the script asserts that the incident file contains those numbers.

Exhibit labels used in the incident captions:
  observed                  - printed by real local runs on PostgreSQL 17.2 (Docker postgres:17):
                              docs/verification/part7/failover.sh (Part 7.0, recorded in
                              failover-and-fk.md) and stale-reads-after-failover/failover_lsn.sh
                              (Part 7B re-run, output failover_lsn.out.txt); this script checks
                              that the incident quotes their recorded output
  synthetic but consistent  - invented for the exercise, numbers derived from this model
  illustrative              - configuration, routing, hardware log, change history

Model (all times UTC, today)
  WAL       pg-a generates 3.1 MB/s until 03:12:30, then 26.0 MB/s (sla-recompute phase 2);
            the link carries 20 MB/s to pg-b and 18 MB/s to pg-c; both standbys were 0.2 s
            behind before the burst (MB = 10^6 bytes)
  failure   db-host-a halts at 03:14:07.0; the switch point is the position pg-b had received
  users     41 user transactions per second, evenly spread; sla-recompute commits a batch of
            5,000 rows every 2 s from 03:12:32
  failover  dbwatch: checks every 5 s, timeout 2 s, 6 failures; first failed check starts
            03:14:07.112; promotion done 03:14:36; write pool moved, writes ok 03:14:45.010
  pg-c      stuck after the failure until pointed at pg-b at 03:21:30, caught up at 03:22:10
  cache     ticket views cached 300 s
  split     pg-a back at 03:52:40 on timeline 1; email-ingest has 8 connections with a 30 min
            lifetime, staggered, so the share on pg-a grows linearly to 1 at 04:22:40;
            5 inbound emails per minute, 40% create a ticket; fenced at 04:58
  ids       pg-a's last ticket id before the switch 4,812,207; window A issued 9 more;
            pg-b's sequence resumed at 4,812,229 and issues 0.4 ids per second from 03:14:45;
            pg-a's sequence resumed at 4,812,241 after its crash recovery. Window A's ids were
            never reissued: PostgreSQL WAL-logs a sequence 32 values ahead of the last value
            handed out, and a checkpoint inside window A made the next nextval log a fresh prefetch,
            so pg-b's replayed sequence state already lay beyond 4,812,216 (it resumed at 4,812,229)
            and pg-a's own state lay beyond its window A ids (it resumed at 4,812,241)
  tenants   window A transactions come from 171 tenants (counted in the pg-a copy at 05:40);
            the 252 stranded emails from 64 tenants, 21 of them also in window A
Run: python incident-stale-reads-after-failover-consistency.py  (Python 3.10+, no dependencies)
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
TS_PATH = ROOT / 'src/content/incidents/stale-reads-after-failover.ts'
TS = TS_PATH.read_text(encoding='utf-8') if TS_PATH.exists() else None
RUN = (HERE / 'stale-reads-after-failover/failover_lsn.out.txt').read_text(encoding='utf-8')
P70 = (ROOT / 'docs/verification/part7/failover-and-fk.md').read_text(encoding='utf-8')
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


def t(h, m, s=0.0):
    return h * 3600 + m * 60 + s


def clock(x, ms=True):
    h, r = divmod(x, 3600)
    m, s = divmod(r, 60)
    return f'{int(h):02d}:{int(m):02d}:{s:06.3f}' if ms else f'{int(h):02d}:{int(m):02d}:{int(s):02d}'


def lsn(v):
    return f'{v >> 32:X}/{v & 0xFFFFFFFF:08X}'


def fmt(n):
    return f'{n:,}'


# ---------------------------------------------------------------- WAL burst and lag
BASE, BURST, LINK_B, LINK_C = 3.1e6, 26.0e6, 20e6, 18e6
P2, FAIL = t(3, 12, 30), t(3, 14, 7.0)
PRE = BASE * 0.2


def lag_bytes(x, link):
    return PRE if x <= P2 else PRE + (BURST - link) * (x - P2)


def lag_seconds(x, link):
    return 0.2 if x <= P2 else lag_bytes(x, link) / BURST


LAG_B = lag_bytes(FAIL, LINK_B)
check(LAG_B == 582_620_000, 'WAL pg-b had not received at the failure = 582,620,000 bytes')
has('582620000')
has('582,620,000 bytes')
LAG_T = lag_seconds(FAIL, LINK_B)
check(round(LAG_T, 1) == 22.4, f'pg-b time lag at the failure {LAG_T:.3f} s = 22.4 s')
has('lagged 22 s behind')
has('the lag grew from 0.2 s to 22.4 s in 97 s')
check(FAIL - P2 == 97, 'burst lasted 97 s before the failure')
has("progress 150,000 rows; pg-a WAL generation 26.0 MB/s (before phase 2: 3.1 MB/s)")
has('about 20 MB/s sustained to pg-b, 18 MB/s to pg-c')
has('grew by about 3.5 s every 15 s')
check(round((BURST - LINK_B) / BURST * 15, 1) == 3.5, 'lag growth per 15 s sample = 3.5 s')
ABOVE_RPO = next(x / 10 for x in range(int(P2 * 10), int(FAIL * 10)) if lag_seconds(x / 10, LINK_B) > 5)
check(FAIL - ABOVE_RPO > 60, f'lag above the 5 s RPO from {clock(ABOVE_RPO)} for {FAIL - ABOVE_RPO:.0f} s (more than a minute)')
has('above the 5 s RPO for more than a minute')
for minute, val in [(12.5, 0.2), (12.75, 3.5), (13, 6.9), (13.25, 10.4), (13.5, 13.9), (13.75, 17.3), (14, 20.8)]:
    got = round(lag_seconds(t(3, 0) + minute * 60, LINK_B), 1)
    check(got == val, f'pg-b write lag at 03:{minute:05.2f} min = {val} s')
    has(f'[{minute}, {val}],')
check(lag_seconds(t(3, 14), LINK_B) < 30, 'last lag sample stays under the 30 s alert')

# ---------------------------------------------------------------- switch point and lost window
SWITCH = (0x1C4 << 32) | 0x9D3E2A10
END = SWITCH + int(LAG_B)
check(lsn(SWITCH) == '1C4/9D3E2A10' and lsn(END) == '1C4/BFF83D70', f'switch {lsn(SWITCH)}, end of WAL {lsn(END)}')
has('1\t1C4/9D3E2A10\tno recovery target specified', 'history file line with the switch point')
has('-s 1C4/9D3E2A10 -e 1C4/BFF83D70')
has('end of WAL 1C4/BFF83D70 before the crash')
RECV_T = FAIL - LAG_T
check(clock(RECV_T) == '03:13:44.592', f'pg-b received position corresponds to {clock(RECV_T)}')
LAST_REPLAY, FIRST_LOST, LAST_LOST = t(3, 13, 44.580), t(3, 13, 44.604), t(3, 14, 6.981)
check(LAST_REPLAY < RECV_T < FIRST_LOST < LAST_LOST < FAIL, 'last replayed < received point < first lost < last lost < failure')
check(abs((FIRST_LOST - LAST_REPLAY) - 1 / 41) < 0.001, 'first lost commit follows the last replayed one by one user interval (24 ms)')
has('last completed transaction was at log time 2026-12-12 03:13:44.580117+00')
has('last_replay=03:13:44.580')
has('COMMIT 2026-12-12 03:13:44.604331 UTC')
has('COMMIT 2026-12-12 03:14:06.981207 UTC')
RPO = LAST_LOST - LAST_REPLAY
check(round(RPO, 1) == 22.4, f'RPO incurred {RPO:.3f} s = 22.4 s (stated 5 s, more than 4 times)')
check(RPO / 5 > 4, 'missed the RPO by more than four times')
has('missed its RPO by more than four times')
has('value: 22.4,')
has("unit: 's (stated RPO 5 s)'")
USER_TX = round(41 * LAG_T)
check(USER_TX == 919, f'user transactions lost: 41/s x {LAG_T:.3f} s = {USER_TX}')
JOB_COMMITS = [P2 + 2 * k for k in range(1, 100) if P2 + 2 * k <= FAIL]
JOB_LOST = [c for c in JOB_COMMITS if c > RECV_T]
check(len(JOB_COMMITS) == 48, 'sla-recompute committed 48 batches before the failure')
check(len(JOB_LOST) == 11, 'of which 11 after the switch point')
check(len([c for c in JOB_COMMITS if c <= t(3, 13, 30)]) * 5000 == 150_000, '150,000 rows by 03:13:30')
has('after 48 committed batches (240,000 rows)')
check(USER_TX + len(JOB_LOST) == 930, '919 + 11 = 930 commits after the switch point')
has('          930\n', 'pg_waldump commit count 930')
has('of these, sla-recompute batches (xids recorded in the job log): 11')
has('value: 919,')
has("unit: 'transactions'")
has('919 user transactions from 171 tenants (and 11 sla-recompute batches, left out)')
# breakdown and reconciliation
check(735 + 129 + 55 == USER_TX, 'reconciliation 735 + 129 + 55 = 919')
has('735 re-applied through ticket-api; 129 already redone by users; 55 conflicts sent to tenant admins')

# ---------------------------------------------------------------- failover timing
FIRST_CHECK = t(3, 14, 7.112)
check(clock(FIRST_CHECK + 2) == '03:14:09.112', 'first failed check (2 s timeout) logged at 03:14:09.112')
check(clock(FIRST_CHECK + 2 + 5 * 5 + 0.006) == '03:14:34.118', 'sixth failure 25 s later, 03:14:34.118')
WRITES_OK = t(3, 14, 45.010)
check(round(WRITES_OK - FIRST_CHECK, 1) == 37.9, 'dbwatch reports failover complete in 37.9 s')
has('failover complete in 37.9 s')
check(round(WRITES_OK - FAIL) == 38, 'RTO incurred 38 s (stated 5 min)')
has('value: 38,')
has("unit: 's (stated RTO 5 min)'")
has('Computes the RPO incurred (22.4 s) and RTO (38 s)')
check(round(t(3, 14, 34.118) - FAIL) == 27, 'failure detected in 27 s')
has('The failover was detected in 27 s and completed in 38 s.')
check(round((t(4, 40) - FAIL) / 60) == 86, 'incident opened about 86 minutes after the loss')
has('about 86 minutes after the loss')

# ---------------------------------------------------------------- pg-c
LAG_C = lag_bytes(FAIL, LINK_C)
PGC_LSN = SWITCH - int(LAG_C - LAG_B)
check(lsn(PGC_LSN) == '1C4/91ADF590' and PGC_LSN < SWITCH, 'pg-c received 1C4/91ADF590, before the switch point, so it can follow timeline 2')
has('pg-c receive_lsn=1C4/91ADF590 replay_lsn=1C4/91ADF590 last_replay=03:13:37.118')
PGC_RECV_T = FAIL - LAG_C / BURST
PGC_LAST = t(3, 13, 37.118)
check(clock(PGC_RECV_T) == '03:13:37.130' and PGC_LAST < PGC_RECV_T, 'pg-c last replayed commit 03:13:37.118, just before its received point')
for minute, val in [(13, 9.3), (13.5, 18.5), (14, 27.7)]:
    got = round(lag_seconds(t(3, 0) + minute * 60, LINK_C), 1)
    check(got == val, f'pg-c lag at minute {minute} = {val} s')
    has(f'[{minute}, {val}],')
check(lag_seconds(t(3, 14), LINK_C) < 30, 'pg-c lag also stays under the 30 s alert')
for minute, val in [(15, 82.9), (18, 262.9), (21.5, 472.9)]:
    got = round(t(3, 0) + minute * 60 - PGC_LAST, 1)
    check(got == val, f'pg-c lag while stuck, minute {minute} = {val} s')
    has(f'[{minute}, {val}],')
has('climbed to 473 s')
check(round((t(3, 22, 10) - t(3, 21, 30))) == 40 and round(22 + 10 / 60, 2) == 22.17, 'caught up 40 s after re-pointing (minute 22.17)')
has('[22.17, 0.4],')
PGC_NOW = SWITCH + int(BASE * (t(4, 41) - t(3, 14, 45)))
check(lsn(PGC_NOW) == '1C8/597349B0', 'pg-c replay position at 04:41 after 3.1 MB/s since 03:14:45')
has('t|1C8/597349B0|2')
check(1301 + 17 == 1318, 'router: 1,301 + 17 = 1,318 requests')
has('requests 1,318   served by pg-b 1,301   served by pg-c 17')

# ---------------------------------------------------------------- cache
TTL = 300
MISS_AT = t(3, 14, 1.007)
check(int(t(3, 16, 40.215) - MISS_AT) == 159 and int(t(3, 18, 59.870) - MISS_AT) == 298, 'Age 159 and 298 on the HITs')
has('x-cache=HIT  age=159')
has('x-cache=HIT  age=298')
check(MISS_AT + TTL < t(3, 19, 3.114), 'entry expired before the 03:19:03 MISS')
has('until 03:19:01')
check(clock(FAIL + TTL, ms=False) == '03:19:07', 'every pre-failure entry expired by 03:19:07')
has('expired by 03:19:07')
has('cache-control: private, max-age=300')

# ---------------------------------------------------------------- support reports
rows = [[3, 1, 0, 0], [5, 3, 1, 0], [4, 4, 2, 0], [3, 3, 1, 1], [3, 2, 1, 1], [1, 1, 0, 1]]
cols = [sum(c) for c in zip(*rows)]
check(cols == [19, 14, 5, 3] and sum(cols) == 41, 'reports: 19 reopened, 14 replies, 5 tickets, 3 emails = 41')
for r, start in zip(rows, ['03:15', '03:30', '03:45', '04:00', '04:15', '04:30']):
    has(f"['{start}', {r[0]}, {r[1]}, {r[2]}, {r[3]}, {sum(r)}],")
has('Automation audit for the 19 reopened tickets')

# ---------------------------------------------------------------- split brain
BACK = t(3, 52, 40)
RATE = 5 / 60  # emails per second


def emails(x):
    d = x - BACK
    ramp = 30 * 60
    return RATE * d * d / (2 * ramp) if d <= ramp else RATE * ramp / 2 + RATE * (d - ramp)


E0445, E0458 = round(emails(t(4, 45))), round(emails(t(4, 58)))
check(E0445 == 187 and E0458 == 252, f'emails on pg-a: {E0445} at 04:45, {E0458} at the 04:58 fence')
check(round(E0445 * 0.4) == 75 and E0445 - 75 == 112, '187 = 75 new tickets + 112 replies')
check(round(E0458 * 0.4) == 101 and E0458 - 101 == 151, '252 = 101 new tickets + 151 replies')
has('187|2026-12-12 03:53:21+00|2026-12-12 04:44:52+00')
has('75|112')
has('value: 187,')
has("unit: 'emails (75 new tickets, 112 replies)'")
has("'252: 101 new tickets, 151 replies'")
has('          187\n', 'pg_waldump commit count after the restart, 187')
has('In hindsight, fencing at 04:58 left 252')
check(round((t(4, 58) - BACK) / 60) == 65, 'split brain ran 65 minutes before the fence')
has('the split brain ran for 65 minutes')
check(emails(t(4, 52)) <= 187 + 5 * 7 + 1, 'reference low: 187 + 5 x 7 = 222 (linear from 04:45, all connections on pg-a)')
check(187 + 5 * 7 == 222 and 187 + 5 * 25 == 312, 'stranded estimate 222 to 312')
has('low: 222,')
has('high: 312,')
check(-(-222 * 4 // 10) == 89 and -(-312 * 4 // 10) == 125, 'collisions 0.4 x 222 -> 89, 0.4 x 312 -> 125')
has('low: 89,')
has('high: 125,')
has('low: 171,')
has('Notices to the 214 affected tenants')
check(171 + 64 - 21 == 214, 'tenants notified: 171 window A + 64 email tenants - 21 in both = 214')
has('919 user transactions from 171 tenants')
has('from 64 tenants (21 of them also in window A)')
check(171 + 125 + (312 - 125) == 483 and 312 - 125 == 187, 'tenant upper bound at 05:10: 171 + 125 new + 187 replies = 483')
check(171 + 101 + 151 == 423, 'at the 04:58 fence: 171 + 101 + 151 = 423')
has('high: 483,')
has('125 new tickets (the high end of the collision estimate) + 187 replies = 312, so 171 + 312 = 483')
has('101 + 151 = 252 gives 423')
check(TS is None or 'across about 171 tenants' not in TS, '05:00 update no longer cites an unknown tenant count')
# ids
PGA_LAST, PGB_RESUME, PGA_RESUME = 4_812_207, 4_812_229, 4_812_241
WIN_A_IDS = list(range(PGA_LAST + 1, PGA_LAST + 10))
check(WIN_A_IDS[0] == 4_812_208 and WIN_A_IDS[-1] == 4_812_216 and max(WIN_A_IDS) < PGB_RESUME, 'window A ids 4,812,208 to 4,812,216, never issued by pg-b')
has('#4,812,208 to #4,812,216')
has("['#4,812,212', 'created it in the portal', '03:13:55.204', 'pg-a', 'no ticket with this number', 'n/a'],")
check(PGA_RESUME + 75 - 1 == 4_812_315, 'pg-a email tickets by 04:45: 4,812,241 to 4,812,315')
has('4812241|4812315')
check(PGA_RESUME + 101 - 1 == 4_812_341, 'pg-a email tickets by the fence: 4,812,241 to 4,812,341 (the void range)')
has('#4,812,241 to #4,812,341')
# quarantine, 04:58 to 07:30: an open ticket gets 0.2 customer replies per hour; 17% of mail
# clients drop In-Reply-To. Replies to the 101 stranded tickets are held until re-ingestion at
# 06:25; replies to pg-b's own 101 tickets in the range are held only without In-Reply-To.
REPLY_RATE, NO_THREAD = 0.2, 0.17
HELD_STRANDED = 101 * REPLY_RATE * (t(6, 25) - t(4, 58)) / 3600
HELD_PGB = 101 * REPLY_RATE * (t(7, 30) - t(4, 58)) / 3600 * NO_THREAD
# after 06:25 replies to re-ingested stranded tickets that quote the void number without In-Reply-To
HELD_AFTER = 101 * REPLY_RATE * (t(7, 30) - t(6, 25)) / 3600 * NO_THREAD
check(round(HELD_STRANDED) == 29 and round(HELD_AFTER) == 4 and round(HELD_PGB) == 9
      and round(HELD_STRANDED + HELD_AFTER + HELD_PGB) == 42,
      f'held mail by 07:30: {HELD_STRANDED:.1f} + {HELD_AFTER:.1f} + {HELD_PGB:.1f} = 42')
has('42 held by 07:30 (29 replies to stranded tickets before their re-ingestion at 06:25, 4 after it without In-Reply-To, 9 replies to pg-b tickets')
has('routed by its thread, never by the number')
has('An open ticket gets 0.2 customer replies per hour')
has('17% of customers’ mail clients drop the In-Reply-To header')
has('a 2 hour review deadline')
has('Ticket numbers #4,812,241 to #4,812,341 in automatic replies sent between 03:52 and 04:58 UTC are void')
has('POOL_SIZE=4                  # per instance; 2 instances, 8 connections in all')
PGB_ISSUED = lambda i: t(3, 14, 45) + (i - PGB_RESUME) / 0.4
check(clock(PGB_ISSUED(4_812_315), ms=False) <= '03:18:20', 'pg-b had issued 4,812,315 by 03:18:20, so all of them collide')
check(clock(PGB_ISSUED(PGA_RESUME), ms=False) == '03:15:15', 'pg-b passed 4,812,241 at 03:15:15 ("about 03:15")')
has('pg-b passed that at about 03:15')
check(int(PGB_ISSUED(4_812_288) + 0.5) == t(3, 17, 13), 'pg-b ticket #4,812,288 created 03:17:12.5, shown as 03:17:13')
has('a different tenant’s ticket, created 03:17:13')
has('above #4,812,240')
# failback
TL2_0445 = 41 * (t(4, 45) - t(3, 14, 45))
TL2_0506 = 41 * (t(5, 6) - t(3, 14, 45))
check(round(TL2_0445, -3) == 222_000 and round(TL2_0506, -3) == 274_000, 'timeline 2 transactions: 222,000 by 04:45, 274,000 by the 05:06 failback')
has('about 222,000 transactions by 04:45')
has("value: 222000")
has("'about 274,000'")

# ---------------------------------------------------------------- synchronous replication cost
RTT, FLUSH, COMMITS, P95 = 3.6, 0.4, 3, 138
has('standby WAL flush (pg-b, pg-c): p50 0.4 ms')
check(round(COMMITS * (RTT + FLUSH)) == 12, 'about 12 ms per 3-commit ticket update')
has('roughly 12 ms on a 3-commit request against a 138 ms p95')
has('round trip p50 3.6 ms')
has('ticket-api p95 138 ms')

# ---------------------------------------------------------------- observed output quoted
for line in [
    'primary reports commit of id 3: 1',
    "written to the OLD primary after failover",
    "written to the NEW primary after failover",
]:
    check(line in P70, f'Part 7.0 record contains {line!r}')
    has(line)
for line in [
    'standby receive 0/30001D0 replay 0/30001D0',
    'commit acknowledged: ticket 101 resolved',
    'commit acknowledged: ticket 103 created',
    'old primary pg_current_wal_lsn: 0/3000420',
    'LOG:  selected new timeline ID: 2',
    'LOG:  received promote request',
    'LOG:  last completed transaction was at log time',
    'LOG:  archive recovery complete',
    '1\t0/30001D0\tno recovery target specified',
    '101|open|printer on floor 3',
    '102|in progress|VPN drops every hour',
    'tx:        744, lsn: 0/03000238',
    'tx:        745, lsn: 0/030002D0',
    'tx:        746, lsn: 0/030003F8',
    'servers diverged at WAL location 0/30001D0 on timeline 1',
    'need to copy 52 MB (total source directory size is 77 MB)',
    'SyncRep',
    'ticket 101 as another session reads it: open',
    'WARNING:  canceling wait for synchronous replication due to user request',
    'DETAIL:  The transaction has already committed locally, but might not have been replicated to the standby.',
    'ticket 101 after the wait was cancelled: resolved',
    'forensic copy: in_recovery false, read_only on',
    'PostgreSQL 17.2',
]:
    check(line in RUN, f'Part 7B run output contains {line!r}')
for quoted in [
    'standby receive 0/30001D0 replay 0/30001D0',
    'commit acknowledged: ticket 101 resolved / ticket 102 resolved / ticket 103 created',
    'pg_current_wal_lsn 0/3000420',
    'LOG:  selected new timeline ID: 2',
    '00000002.history 1\t0/30001D0\tno recovery target specified',
    '101|open|printer on floor 3',
    '102|in progress|VPN drops every hour',
    'tx 744 lsn 0/03000238 COMMIT, tx 745 lsn 0/030002D0 COMMIT, tx 746 lsn 0/030003F8 COMMIT',
    'servers diverged at WAL location 0/30001D0 on timeline 1',
    'need to copy 52 MB (total source directory size is 77 MB)',
    'WARNING:  canceling wait for synchronous replication due to user request',
    'DETAIL:  The transaction has already committed locally, but might not have been replicated to the standby.',
    'ticket 101 after the wait was cancelled: resolved',
]:
    has(quoted)
check('tickets 101 resolved, 102 resolved, 103 open' in (TS or 'tickets 101 resolved, 102 resolved, 103 open'), 'forensic copy contents quoted')
for row in ['101 | resolved | replaced toner', '102 | resolved | new VPN profile pushed', '103 | open     | laptop will not boot']:
    check(row in RUN, f'forensic copy row {row!r} observed')
check(TS is not None, 'incident file present')

print(f'\nall {checks} checks passed')
