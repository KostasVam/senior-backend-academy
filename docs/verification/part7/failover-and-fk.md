# Part 7.0 experiments: foreign-key locks, and an asynchronous failover

Date: 2026-12-11. Gaps: `GAP-DB-MIGRATION-PRACTICE` and `GAP-DB-FAILOVER-PROMOTION`. Kind of evidence: **Executed**.

Environment for both experiments:

| Item | Value |
| --- | --- |
| Database | PostgreSQL 17.2 (Docker image `postgres:17`, throwaway containers) |
| Host | Windows 11 with Docker 27.4.1 |
| Data | Synthetic only |
| Scripts | `fk-locks.sh` and `failover.sh` in this folder |

## 1. Adding a foreign key (`fk-locks.sh`)

### Setup

| Table | Rows |
| --- | --- |
| `orders(id)` | 1,000 |
| `order_line(id, order_id)` | 5,000 |

### Steps

1. **Session A** updates one `orders` row and keeps its transaction open for 15 s.
2. **Session B** runs `ALTER TABLE order_line ADD CONSTRAINT ... FOREIGN KEY (order_id) REFERENCES orders(id)`.
3. While B waits, three more sessions arrive:
   - a reader of `orders`;
   - a reader of `order_line`;
   - a writer to `order_line`.

### Observed locks while waiting

```
 application_name |    rel     |         mode          | granted
------------------+------------+-----------------------+---------
 add-fk           | orders     | ShareRowExclusiveLock | f
 add-fk           | order_line | ShareRowExclusiveLock | t
 psql             | orders     | RowExclusiveLock      | t
 writer-lines     | order_line | RowExclusiveLock      | f
```

`pg_blocking_pids`:
- `add-fk` was blocked by session A.
- `writer-lines` was blocked by `add-fk`.

Both readers completed at once, returning `1000` and `5000`. The writer completed only after A committed and the constraint was added.

### `NOT VALID` followed by `VALIDATE CONSTRAINT`

Locks held during `VALIDATE`:

```
 validate | orders     | AccessShareLock          | t
 validate | orders     | RowShareLock             | t
 validate | order_line | AccessShareLock          | t
 validate | order_line | ShareUpdateExclusiveLock | t
```

An insert into `order_line` made during the validation completed while it ran.

### What it shows

**Adding a foreign key:**
- It takes `SHARE ROW EXCLUSIVE` on **both** tables. It waits for writers on the referenced table.
- While it waits or scans, it blocks writes to the table that holds the constraint.
- It does not block reads.

**Validating it separately:**
- It holds only `SHARE UPDATE EXCLUSIVE` on the constrained table and `ROW SHARE` on the referenced one, so writes continue.
- Adding the constraint as `NOT VALID` still needs the brief `SHARE ROW EXCLUSIVE` lock, so `lock_timeout` still applies.

This matches the PostgreSQL 17 `ALTER TABLE` documentation: "Adding a foreign key constraint requires a SHARE ROW EXCLUSIVE lock on the referenced table, in addition to the lock on the table on which the constraint is declared."

## 2. Asynchronous replication and promotion (`failover.sh`)

### Setup

- A primary and a streaming standby, built with `pg_basebackup -R -X stream`, on a private Docker network.
- `pg_stat_replication` reported `state = streaming`, `sync_state = async`.
- `synchronous_commit` was `on` and `synchronous_standby_names` was empty. With no synchronous standby named, `on` waits only for the local WAL flush.

### Sequence and observed output

1. Row 2 is inserted on the primary and is visible on the standby: `2|replicated|t`, where `t` is `pg_is_in_recovery()`.
2. The primary is disconnected from the network with `docker network disconnect`. Row 3 is committed on the primary, which reports it: `primary reports commit of id 3: 1`.
3. The standby is promoted with `pg_promote(wait => true)`, which returns `t`. `pg_is_in_recovery()` is then `false`.
4. The new primary contains rows 1 and 2 only. **Row 3, acknowledged to the client by the old primary, is absent.**
5. Both servers accept an insert of row 4 with different contents:

   ```
   old primary: 1, 2, 3, 4 'written to the OLD primary after failover'
   new primary: 1, 2,    4 'written to the NEW primary after failover'
   ```

6. Timelines: the old primary is on timeline 1, the new primary on timeline 2.

### What it shows

- **Data loss on promotion.** With asynchronous replication, a commit acknowledged by the primary can be missing after a promotion. The loss window is whatever the standby had not received.
- **Split brain without fencing.** If the old primary is still reachable by some clients and is not fenced, both servers accept writes. Their histories diverge: the same key now has two different rows.
- **Rejoining.** The old primary cannot simply rejoin as a standby of the new timeline. It needs `pg_rewind` or a fresh base backup. That was **not run** here and is documented, not executed.

### Sources

| # | Source | Section | Version |
| --- | --- | --- | --- |
| S1 | PostgreSQL docs, High Availability: Failover (https://www.postgresql.org/docs/17/warm-standby-failover.html) | 26.3: the old primary must be prevented from acting as primary (STONITH) | 17 |
| S2 | PostgreSQL docs, Synchronous Replication (https://www.postgresql.org/docs/17/warm-standby.html#SYNCHRONOUS-REPLICATION) | 26.2.8 | 17 |
| S3 | PostgreSQL docs, `synchronous_commit` (https://www.postgresql.org/docs/17/runtime-config-wal.html) | 19.5.1 | 17 |
| S4 | PostgreSQL docs, `pg_rewind` (https://www.postgresql.org/docs/17/app-pgrewind.html) | Description | 17 |
| S5 | PostgreSQL docs, `ALTER TABLE` (https://www.postgresql.org/docs/17/sql-altertable.html) | Notes on locks for `ADD FOREIGN KEY` and `VALIDATE CONSTRAINT` | 17 |

## Limits

- **How the partition was simulated.** A Docker network disconnect stands in for a real partition.
- **Not exercised:**
  - failover managers such as Patroni or managed services;
  - client reconnect behaviour;
  - synchronous replication.
- **Single run, no measurements.** Each experiment ran once, and no timings are claimed.
