# Part 7.0 experiment: a migration queued behind an open transaction

Date: 2026-12-11. Gap: `GAP-DB-MIGRATION-PRACTICE`. Kind of evidence: **Executed**.

## Environment

| Item | Value |
| --- | --- |
| Database | `PostgreSQL 17.2 (Debian 17.2-1.pgdg120+1) on x86_64-pc-linux-gnu` (Docker image `postgres:17`, throwaway container) |
| Host | Windows 11, Docker 27.4.1, Git Bash `psql` sessions through `docker exec` |
| Data | Synthetic: table `orders(id bigint primary key, status text not null)` with 1,000 rows |
| Script | `docs/verification/part7/lockqueue.sh` (this folder) |

## What was run

1. **Session A** begins a transaction, reads `orders` (taking `AccessShareLock`), and then sleeps 25 s inside the transaction. This stands in for an application connection left idle in a transaction.
2. **Session B** runs `ALTER TABLE orders ADD COLUMN note text`, which needs `AccessExclusiveLock`.
3. **Sessions C and D** run ordinary `SELECT`s on `orders` after B has started waiting.
4. Snapshots of `pg_stat_activity` (with `pg_blocking_pids`) and of `pg_locks` are taken while everyone waits.
5. **Repeat with a timeout:** the same setup, but B first sets `lock_timeout = '2s'`, and a reader arrives one second after B.

## Observed output (copied from the run, unedited apart from trimming blank lines)

`pg_stat_activity` while waiting:

```
 pid | application_name | state  | wait_event_type | wait_event |                            query                             | blocked_by
-----+------------------+--------+-----------------+------------+--------------------------------------------------------------+------------
 108 | psql             | active | Timeout         | PgSleep    | begin; select count(*) from orders; select pg_sleep(25); com | {}
 115 | migration        | active | Lock            | relation   | set application_name='migration'; alter table orders add col | {108}
 122 | reader-1         | active | Lock            | relation   | set application_name='reader-1'; select count(*) from orders | {115}
 129 | reader-2         | active | Lock            | relation   | set application_name='reader-2'; select count(*) from orders | {115}
```

`pg_locks` on `orders`:

```
 pid | application_name |        mode         | granted
-----+------------------+---------------------+---------
 108 | psql             | AccessShareLock     | t
 115 | migration        | AccessExclusiveLock | f
 122 | reader-1         | AccessShareLock     | f
 129 | reader-2         | AccessShareLock     | f
```

When session A committed, B, C and D all completed: C returned `1000` and D returned `9`.

With `lock_timeout = '2s'`:

```
[B2] ERROR:  canceling statement due to lock timeout
[C2] count = 1000
[C2] reader finished after 2s from migration start
```

## What the run shows

- The readers were blocked by the **migration** (pid 115), not by the open transaction (pid 108). Their `AccessShareLock` is compatible with A's `AccessShareLock`, but a lock request waits behind an earlier conflicting request in the queue.
- So a quick `ALTER TABLE` behind one long transaction stops all later reads of the table for as long as that transaction stays open.
- With `lock_timeout`, the migration fails after 2 s and releases its place in the queue. The waiting reader then completes. The migration must be retried. The script shows that the reader finished about 2 s after the migration started, measured in whole seconds by `date +%s`.

## Sources consulted

| # | Source | Section | Version |
| --- | --- | --- | --- |
| S1 | PostgreSQL documentation, Explicit Locking (https://www.postgresql.org/docs/17/explicit-locking.html) | 13.3.1 Table-Level Locks: `ACCESS EXCLUSIVE` conflicts with all modes; `ALTER TABLE` acquires it unless stated otherwise | 17 |
| S2 | PostgreSQL documentation, Client Connection Defaults (https://www.postgresql.org/docs/17/runtime-config-client.html) | `lock_timeout`; `idle_in_transaction_session_timeout` | 17 |
| S3 | PostgreSQL documentation, System Administration Functions (https://www.postgresql.org/docs/17/functions-info.html) | `pg_blocking_pids` | 17 |

## Limits

- **One configuration.** It is a single local run with default settings.
- **Timing.** Timings depend on the sleeps in the script and are not performance measurements.
- **No pool or application.** Connection pools and application timeouts were not part of the run.
