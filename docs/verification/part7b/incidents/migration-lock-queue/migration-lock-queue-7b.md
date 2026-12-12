# Part 7B experiment: lock queue behind a waiting migration (extension of Part 7.0)

Date: 2026-12-12. Incident: `incident-migration-lock-queue` (P7B.5). Kind of evidence: **Executed**.

## Environment

| Item     | Value                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| Database | `PostgreSQL 17.2 (Debian 17.2-1.pgdg120+1)`, Docker image `postgres:17` (digest in the output), default settings |
| Host     | Windows 11, Docker 29.8.2, Git Bash; containers `p7b-mlq-pg`, `p7b-mlq-client`, `p7b-mlq-client2`, removed after |
| Data     | Synthetic: `orders` and `payment_captures`, 1,000 rows each                                                      |
| Script   | `lockqueue_7b.sh`; output `lockqueue_7b.out.txt` (this folder)                                                   |

The Part 7.0 run (`docs/verification/part7/lockqueue.sh`, `migration-lock-queue.md`) is reused as is. This run adds what the incident needs beyond it.

## What was run, expected and observed

| Part | Setup                                                                                                                                                                                                                                                     | Expected                                                                      | Observed                                                                                                                                                                                                                                                                                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A    | A REPEATABLE READ transaction reads `orders`, then runs a 40 s statement on `payment_captures`; then `ALTER TABLE orders ADD COLUMN substitution_pref text NOT NULL DEFAULT 'allow'`; then a SELECT, an INSERT and an `EXPLAIN` (with `lock_timeout` 3 s) | All three queue behind the ALTER; `pg_cancel_backend` on the ALTER frees them | `blocked_by` of all three is the ALTER's pid, the ALTER's is the export's. Modes: AccessShareLock granted (export), AccessExclusiveLock waiting, AccessShareLock and RowExclusiveLock waiting. The EXPLAIN hit its lock timeout. After the cancel, the SELECT and the INSERT completed in the same second; the column was not added |
| B    | Same queue; `pg_terminate_backend` on the export instead                                                                                                                                                                                                  | The ALTER gets its lock and finishes without a rewrite                        | Export: `FATAL: terminating connection due to administrator command`. The ALTER finished (4.6 s total, all of it waiting); relfilenode 16397 before and after; `atthasmissing = t`, `attmissingval = {allow}`. The same ALTER on an idle copy took 1.5 ms                                                                           |
| C    | The ALTER runs in an explicit transaction from a separate client container, which is removed while the ALTER waits                                                                                                                                        | Unknown before the run                                                        | 3 s after the client was removed, the backend was still `active`, `Lock`/`relation`, blocked by the export; a reader queued behind it waited 16 s, until the export committed. Afterwards the backend was gone and the column did not exist (the transaction was rolled back)                                                       |
| C2   | As C, with `client_connection_check_interval = '1s'` on the migration session                                                                                                                                                                             | Unknown before the run                                                        | 4 s after the client was removed, the backend was gone                                                                                                                                                                                                                                                                              |
| D    | `transaction_timeout = '3s'`, a transaction that reads and then sleeps 6 s                                                                                                                                                                                | The session is terminated                                                     | `FATAL: terminating connection due to transaction timeout`                                                                                                                                                                                                                                                                          |

## Sources consulted

- PostgreSQL 17, Explicit Locking (13.3.1, Table 13.2): https://www.postgresql.org/docs/17/explicit-locking.html
- PostgreSQL 17, ALTER TABLE (default lock level; non-volatile DEFAULT needs no rewrite): https://www.postgresql.org/docs/17/sql-altertable.html
- PostgreSQL 17, System Information Functions (`pg_blocking_pids`: hard and soft blocks): https://www.postgresql.org/docs/17/functions-info.html
- PostgreSQL 17, System Administration Functions (`pg_cancel_backend`, `pg_terminate_backend`): https://www.postgresql.org/docs/17/functions-admin.html
- PostgreSQL 17, Client Connection Defaults (`lock_timeout`, `transaction_timeout`, `idle_in_transaction_session_timeout`): https://www.postgresql.org/docs/17/runtime-config-client.html
- PostgreSQL 17, Connections and Authentication (`client_connection_check_interval`): https://www.postgresql.org/docs/17/runtime-config-connection.html

## Limits

- **One run of each part,** with default settings on a small table. Timings come from sleeps in the script and whole-second `date` stamps; they are not performance measurements.
- **No application.** No Flyway, HikariCP or Kubernetes was involved. The removed container in part C stands in for a deleted pod, and `begin; alter ...` stands in for Flyway's transaction per migration.
- **C2 is one Linux run.** The setting relies on kernel support, which the documentation lists as Linux, macOS, illumos and the BSDs.
- **Part 7.0 record.** `docs/verification/part7/migration-lock-queue.md` calls its output "unedited", but its lock-timeout lines are condensed: `[C2] count = 1000` is not the table psql prints. The incident quotes only that run's error line and the script's timing line.
- **Production-scale figures** in the incident (pools, rates, money) are synthetic. They come from `../incident-migration-lock-queue-consistency.py`.
