# Part 7B.1: base backup, WAL archiving and point-in-time recovery

Date: 2026-12-12. Gap: `GAP-DB-BACKUP-RECOVERY-TEACHING`. Kind of evidence: **Executed**.

Used by:

- lesson `databases-backup-and-pitr` (diagram `restore-run`, worked example `worked-restore`);
- question `databases-ops-014` (exhibits);
- question `databases-ops-013` (the verification approach);
- concept `database-backup-recovery`.

## Environment

| Item     | Value                                                                                                                      |
| -------- | -------------------------------------------------------------------------------------------------------------------------- |
| Database | PostgreSQL 17.2 (Debian 17.2-1.pgdg120+1), local Docker image `postgres:17` (`sha256:4bc6cc20ca7a…`), throwaway containers |
| Host     | Windows 11, Docker server 29.8.2                                                                                           |
| Data     | Synthetic only: 10 accounts, 700 orders                                                                                    |
| Script   | `backup-pitr.sh` in this folder; full output of the recorded run in `backup-pitr.out.txt`                                  |
| Names    | Containers, volumes and network named `p7b-pitr-*`, all removed by the script                                              |

No external host was contacted: the run uses only the local `postgres:17` image.

## Setup

- **Primary `p7b-pitr-primary`.** Started with `wal_level=replica`, `archive_mode=on` and `archive_command='test ! -f /archive/%f && cp %p /archive/%f'`. The archive is a Docker volume mounted at `/archive`.
- **Invariant.** The 10 accounts start at 1000.00 each, so the balances always total 10000.00. Transfers move money between accounts and keep the total.

## Steps and observed output

1. **Seed and back up.** 500 orders. Then:

   ```
   pg_basebackup -U postgres -D /base/data -X stream -c fast -l p7b-base --verbose
   ```

   `backup_label` showed `START WAL LOCATION: 0/3000028 (file 000000010000000000000003)` and `START TIME: 2026-12-12 09:22:30 UTC`. `pg_verifybackup /base/data` printed `backup successfully verified`. The size was 46M.

2. **Work after the backup.** 3 transfers and 200 more orders. On the primary:

   ```
   orders | order_total | max_order_id
   700    | 9000.00     | 700
   total_balance 10000.00, changed_accounts 6
   ```

3. **Target recorded.** `2026-12-12 09:22:34.203743+00`, at WAL position `0/400A128`.

4. **The mistake, two seconds later.** `delete from orders;` left 0 orders. A legitimate order was then inserted: id 701, amount 99.00.

5. **Archive.** `pg_switch_wal()`, then:

   ```
   archived_count | last_archived_wal        | failed_count
   5              | 000000010000000000000004 | 0
   ```

   The archive held segments `…01` to `…04`, plus `000000010000000000000003.00000028.backup`: 65M.

6. **Restore into a separate container `p7b-pitr-restore`.**
   - The base backup was copied into a fresh volume.
   - These lines were appended to `postgresql.auto.conf`:

     ```
     restore_command = 'cp /archive/%f %p'
     recovery_target_time = '2026-12-12 09:22:34.203743+00'
     recovery_target_action = 'promote'
     archive_mode = off
     ```

   - `recovery.signal` was created, and the archive was mounted **read-only**.
   - The server reached read-write in about 2 s.

   Its log:

   ```
   LOG:  restored log file "000000010000000000000003" from archive
   LOG:  starting point-in-time recovery to 2026-12-12 09:22:34.203743+00
   LOG:  redo starts at 0/3000028
   LOG:  restored log file "000000010000000000000004" from archive
   LOG:  database system is ready to accept read-only connections
   LOG:  recovery stopping before commit of transaction 748, time 2026-12-12 09:22:36.547949+00
   LOG:  redo done at 0/4019AF0 system usage: CPU: user: 0.00 s, system: 0.00 s, elapsed: 0.02 s
   LOG:  restored log file "000000010000000000000004" from archive
   LOG:  selected new timeline ID: 2
   LOG:  archive recovery complete
   LOG:  database system is ready to accept connections
   ```

7. **Verification on the restored server.**

   | Check                             | Observed                                          |
   | --------------------------------- | ------------------------------------------------- |
   | `pg_is_in_recovery()`             | `f`                                               |
   | timeline of the latest checkpoint | `2`                                               |
   | orders: count, sum, max(id)       | `700`, `9000.00`, `700`                           |
   | every `created_at` ≤ target       | `t`                                               |
   | `sum(balance)`                    | `10000.00`                                        |
   | balances of accounts 1 to 6       | 750.00, 1250.00, 900.00, 1100.00, 960.00, 1040.00 |
   | orders without an account         | `0`                                               |
   | order 701 (amount 99.00)          | `0`                                               |
   | `recovery.signal` after promotion | absent; `pg_wal/00000002.history` present         |

8. **Repair production without rolling it back.**
   - On the copy: `pg_dump --data-only --table=orders --format=custom`.
   - On the primary: `pg_restore --data-only`.
   - The primary then had 701 orders, total 9099.00, and the balance total was still 10000.00.
   - The dump's `setval` set production's `orders_id_seq.last_value` to the copy's value, **731** (PostgreSQL WAL-logs sequence values ahead of use). That avoided a collision only because production had used ids up to 701; had production gone past 731, later inserts would have collided. The safe pattern is `setval(seq, greatest(<value before the load>, max(id)))` after the load, or leaving the sequence out of the restore.
   - The next insert succeeded. The script then reset the sequence with `setval(..., max(id))` and inserted again, and that insert returned id 733.

## What it shows

- **Recovery stops before the mistake.** It applied archived WAL up to the target and stopped before the first commit after it, which was the DELETE (transaction 748). It applied nothing later, so order 701 is absent from the copy. After `promote` it ran on a new timeline.
- **The archive matters.** The base backup alone had 500 orders. The 200 orders and 3 transfers committed after it came from segment `…04` in the archive.
- **Verification uses business facts.** It used counts against known values, the balance invariant, a referential check and the latest timestamp, not only that the server started.
- **Repair copies rows back.** Copying the lost rows back keeps writes made after the mistake. Restoring the copy over production would have lost order 701.
- **Replication is not a backup.** A streaming replica was not part of this run. That it applies a DELETE like any other WAL record follows from the replication mechanism, and the PostgreSQL documentation says so; it is not separately demonstrated here.

## Sources

| #   | Source                                                                                                                                                                     | Section                                                         | Version |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------- |
| S1  | PostgreSQL docs, Continuous Archiving and Point-in-Time Recovery (https://www.postgresql.org/docs/17/continuous-archiving.html)                                            | 25.3: archiving, base backup, recovery, timelines               | 17      |
| S2  | PostgreSQL docs, Recovery Target (https://www.postgresql.org/docs/17/runtime-config-wal.html#RUNTIME-CONFIG-WAL-RECOVERY-TARGET)                                           | `recovery_target_time`, `_lsn`, `_xid`, `_inclusive`, `_action` | 17      |
| S3  | PostgreSQL docs, pg_basebackup (https://www.postgresql.org/docs/17/app-pgbasebackup.html) and pg_verifybackup (https://www.postgresql.org/docs/17/app-pgverifybackup.html) | options `-X stream`, `-c fast`; manifest checks                 | 17      |
| S4  | PostgreSQL docs, pg_dump (https://www.postgresql.org/docs/17/app-pgdump.html)                                                                                              | `--data-only`, `--table`                                        | 17      |
| S5  | PostgreSQL docs, Standby Server settings (https://www.postgresql.org/docs/17/runtime-config-replication.html#RUNTIME-CONFIG-REPLICATION-STANDBY)                           | `recovery_min_apply_delay`                                      | 17      |

The sources were cited from the documentation structure. They were not fetched during this run, because the task allowed no external access; a reviewer should check them.

## Limits

- **Scale.** The database was 46 MB, so the 2 s restore says nothing about real RTO. The lesson's 400 GB example uses stated drill numbers, not measurements.
- **Archive.** It was a local volume with `cp`, not object storage. Archive tooling (pgBackRest, WAL-G, pg_receivewal) was not exercised.
- **Not exercised:**
  - `recovery_target_lsn` and `recovery_target_xid`. The LSN before the mistake was recorded but only the time target was run.
  - incremental backups (`pg_combinebackup`);
  - `pg_amcheck`;
  - restoring across a missing WAL segment.
- **Replicas.** None were running in this run.
