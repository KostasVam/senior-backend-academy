# Verification: incident-stale-reads-after-failover

Part 7B, P7B.5 (Wave 2). Incident file: `src/content/incidents/stale-reads-after-failover.ts` (`rev: 1`, written as a draft; since reviewed, see its `review` block). Run on 2026-12-12. Kind of evidence: **Executed**.

## Evidence reused from Part 7.0

`docs/verification/part7/failover.sh`, recorded in `docs/verification/part7/failover-and-fk.md` (PostgreSQL 17.2, Docker image `postgres:17`, 2026-12-11). The incident quotes it as **observed** in exhibit `local-repro`:

- `sync_state = async` with `synchronous_standby_names` empty;
- `primary reports commit of id 3: 1`, and row 3 absent on the promoted standby;
- row 4 accepted by both servers with different contents (split brain without fencing);
- old primary on timeline 1, new primary on timeline 2.

The 7.0 run did not record WAL positions, the timeline history file, the lost commits in the old primary's WAL, a forensic copy, `pg_rewind` or synchronous replication. The re-run below adds them.

## What was run

| Item    | Value                                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------------- |
| Server  | PostgreSQL 17.2 (Debian 17.2-1.pgdg120+1), Docker image `postgres:17` (`4bc6cc20ca7a`)                |
| Host    | Windows 11, Docker server 29.8.2, Git Bash                                                            |
| Data    | Synthetic only: a `tickets` table with three rows                                                     |
| Names   | Containers `p7b-srf-primary`, `p7b-srf-standby`, `p7b-srf-forensic`; volume and network `p7b-srf-*`   |
| Script  | `failover_lsn.sh` in this folder; full output of the recorded run in `failover_lsn.out.txt`           |
| Cleanup | The script removes every container, the volume and the network; `docker ps -a` showed none afterwards |

```
bash docs/verification/part7b/incidents/stale-reads-after-failover/failover_lsn.sh \
  > docs/verification/part7b/incidents/stale-reads-after-failover/failover_lsn.out.txt 2>&1
```

Primary settings: `wal_level=replica`, `wal_log_hints=on` (so that `pg_rewind` can run), `track_commit_timestamp=on`, `wal_keep_size=256MB`, `wal_sender_timeout=5s`. The standby was built with `pg_basebackup -R -X stream`, as in 7.0.

## Steps, expected and observed

| #   | Step                                                                                                                    | Expected                                       | Observed                                                                                                                                                                                                                                                                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Replication state                                                                                                       | asynchronous, standby caught up                | `walreceiver streaming async`, all positions `0/30001D0`; standby `receive 0/30001D0 replay 0/30001D0`                                                                                                                                                                                                                                  |
| 2   | Cut the primary off the network; resolve tickets 101 and 102, create 103                                                | the primary acknowledges all three             | `commit acknowledged` three times; primary at `0/3000420`; standby still at `0/30001D0`                                                                                                                                                                                                                                                 |
| 3   | `pg_promote(wait => true)` on the standby                                                                               | new timeline from the last received position   | log: `received promote request`, `redo done at 0/3000198`, `last completed transaction was at log time …`, `selected new timeline ID: 2`, `archive recovery complete`; `00000002.history` = `1	0/30001D0	no recovery target specified`; new primary shows 101 `open`, 102 `in progress`, no 103                                           |
| 4   | Fence: `docker stop` of the old primary                                                                                 | clean shutdown                                 | `Exited (0)`; `pg_controldata`: `shut down`, timeline 1, checkpoint `0/3000420`                                                                                                                                                                                                                                                         |
| 5   | `pg_waldump --timeline=1 -s <switch point> -r Transaction` on the old primary's `pg_wal`                                | the three lost commits, after the switch point | `tx 744 lsn 0/03000238`, `tx 745 lsn 0/030002D0`, `tx 746 lsn 0/030003F8`, each a `COMMIT` with its timestamp                                                                                                                                                                                                                           |
| 6   | Copy the old data directory to a new volume; start it with `--network none` and `default_transaction_read_only=on`      | the lost rows are readable in isolation        | `in_recovery false, read_only on`; 101 `resolved`, 102 `resolved`, 103 `open`, with commit timestamps after the new primary's last replayed commit                                                                                                                                                                                      |
| 7   | `pg_rewind --dry-run` of the old primary against the new one                                                            | names the divergence point; changes nothing    | `servers diverged at WAL location 0/30001D0 on timeline 1`; `rewinding from last common checkpoint at 0/2000080`; `need to copy 52 MB (total source directory size is 77 MB)`                                                                                                                                                           |
| 8   | On the new primary, `synchronous_standby_names = 'walreceiver'` with no standby connected, then an UPDATE of ticket 101 | the commit waits                               | `wait_event_type IPC`, `wait_event SyncRep`; another session reads `open`; after `pg_cancel_backend`: `WARNING:  canceling wait for synchronous replication due to user request` / `DETAIL:  The transaction has already committed locally, but might not have been replicated to the standby.`; afterwards ticket 101 reads `resolved` |

## Earlier attempts (discarded)

- **First run.** `docker stop -t 30` ended in `Exited (137)`. The walsender to the disconnected standby held up the shutdown, so the container was killed. `pg_rewind` then failed: it could not find WAL segment `000000010000000000000002`, which was needed to go back to the last common checkpoint. The fix was `wal_sender_timeout=5s` and `wal_keep_size=256MB`, with `docker stop -t 60`.
- **Step 8.** The waiting session was first started as a background job inside `docker exec`, and it died with that exec. It now runs under `docker exec -d`. The step was also first labelled as if the other session saw the change, but the observed output showed that it does not. The label was corrected.
- The run was repeated three more times to add log lines. The mechanism and the positions (`0/30001D0`, `0/3000420`, the three commit LSNs) were identical each time; only timestamps differ. `failover_lsn.out.txt` is the last run.

## Production numbers: synthetic but consistent

Every production number in the incident is derived in `../incident-stale-reads-after-failover-consistency.py`. The script checks each exhibit and text figure against one model. It also checks that the quoted observed lines exist in `failover_lsn.out.txt` and in `failover-and-fk.md`. Its output, 215 checks, is in `../incident-stale-reads-after-failover-consistency.out.txt`.

- **WAL burst.** 3.1 MB/s, then 26.0 MB/s from 03:12:30, against 20 MB/s to pg-b. That gives 582,620,000 bytes and 22.4 s of lag at the failure at 03:14:07.
- **Lost work.** 41 user transactions per second over that window gives 919 transactions, plus 11 batches of the job.
- **Failover.** dbwatch timings give an RTO of 38 s.
- **Split brain.** email-ingest has 8 connections recycled over 30 minutes and receives 5 emails per minute. That gives 187 emails on pg-a at 04:45 and 252 at the 04:58 fence.
- **Ticket ids.** The id sequences of both timelines give the collisions.

## Limits

- A Docker network disconnect stands in for a host failure. The old primary in the run was not crashed, so crash recovery on reboot was not exercised; the incident's journal lines for it are illustrative.
- Not exercised: a failover manager (Patroni or similar), BMC or IPMI fencing, libpq `target_session_attrs` against two primaries, quorum synchronous replication, and the latency cost of synchronous commit over a real inter-site link. The latency figures in the incident are synthetic.
- `pg_rewind` was run with `--dry-run` only. That it overwrites the diverged blocks follows from the PostgreSQL 17 documentation, not from this run.
- Each scale-up to production numbers is a model, not a measurement.
