import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'databases-backup-and-pitr',
    title: 'Backups and point-in-time recovery: restoring to just before a mistake',
    objectives: [
      { concept: 'database-backup-recovery', objective: 'dbr-kinds' },
      { concept: 'database-backup-recovery', objective: 'dbr-pitr' },
      { concept: 'database-backup-recovery', objective: 'dbr-rpo-rto' },
      { concept: 'database-backup-recovery', objective: 'dbr-verify' },
    ],
    level: 3,
    prerequisites: ['transaction-acid', 'replication'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['transaction-acid', 'replication'],
      },
      {
        id: 'backup-kinds',
        type: 'explanation',
        title: 'Logical and physical backups, and why a replica is not one',
        depths: {
          refresher: [
            '- **Replication is not a backup.** A replica applies every change, including `DELETE FROM orders;` or `DROP TABLE`, within seconds. Failover protects against losing a server, not against a wrong change.',
            '- **Logical backup** (`pg_dump`): SQL definitions and rows of one database, consistent as of the start of the dump. Portable across major versions and can restore one table. Restores only to the moment of the dump; slow for large databases because indexes are rebuilt.',
            '- **Physical backup** (`pg_basebackup`): a copy of the data directory of the whole cluster. Same major version only. With **archived WAL** it can be rolled forward to any moment the archive covers: **point-in-time recovery**.',
          ].join('\n'),
          foundational: [
            '**What a backup must do.** Rebuild the data as it was at an earlier moment, after something has gone wrong: a disk lost, a server destroyed, or, most often, a wrong change made by a person or a program. The last case decides most designs.',
            '',
            "**Why replicas do not count.** A streaming replica receives the primary's write-ahead log (WAL) and applies it. A mistaken `DELETE` is WAL like any other: the replicas apply it within a second. Promoting one of them gives you a server that has also lost the rows. Replicas and failover reduce downtime when a server fails; they do nothing for a bad change. A **delayed** replica (`recovery_min_apply_delay`) is a partial exception: it gives you a window, say an hour, to stop it before the mistake is applied.",
            '',
            '**Logical backups.** `pg_dump` reads one database inside a single transaction and writes the schema and rows as SQL or in its custom format, consistent as of the moment it started. It can be restored into a newer major version, and `pg_restore` can restore a single table. It cannot go to any moment other than when it ran, and on a large database both the dump and the restore (which rebuilds every index) take a long time.',
            '',
            '**Physical backups.** `pg_basebackup` copies the data directory of the whole cluster while it runs, plus the WAL needed to make the copy consistent. On its own it restores the moment the backup finished. Combined with an archive of every WAL segment written since, it can be rolled forward to **any** later moment: that is point-in-time recovery (PITR). It restores only into the same major version.',
            '',
            '**In practice** teams keep both: base backups with continuous WAL archiving for recovery to a point in time, and logical dumps of selected data for long retention, migrations and restoring single tables.',
          ].join('\n'),
        },
        simplifications: [
          'Managed services hide base backups and WAL archiving behind a "restore to time" button; the mechanism and the limits are the same.',
          'File-system snapshots are a third kind of physical backup and are not covered.',
        ],
      },
      {
        id: 'pitr-mechanics',
        type: 'explanation',
        title: 'How point-in-time recovery works in PostgreSQL 17',
        depths: {
          refresher: [
            '- **Archive:** `wal_level = replica`, `archive_mode = on`, an `archive_command` (or `archive_library`) that copies each finished WAL segment to durable storage. `archive_timeout` forces a segment switch so a quiet server still archives.',
            '- **Restore:** copy a base backup into an empty data directory, set `restore_command`, a target (`recovery_target_time`, `recovery_target_lsn`, `recovery_target_xid` or `recovery_target_name`) and `recovery_target_action`, create `recovery.signal`, start.',
            '- Recovery replays WAL in order and **stops before the first commit after the target** (with `recovery_target_inclusive` deciding commits exactly at it). After promotion the server starts a **new timeline**.',
            '- **WAL retention** must reach back to the oldest base backup you might restore from: the restore window is limited by the oldest base backup that still has a complete WAL chain after it.',
          ].join('\n'),
          mechanism: [
            '**Archiving.** PostgreSQL writes WAL in 16 MB segment files. With `archive_mode = on`, each completed segment is handed to `archive_command`, for example `test ! -f /archive/%f && cp %p /archive/%f`, which must return success only when the file is durably stored; failed segments are retried and kept in `pg_wal` until they succeed, so a broken archive fills the disk. `pg_stat_archiver` shows `archived_count`, `last_archived_wal` and `failed_count`. A segment is archived only when it is full or switched, so `archive_timeout` bounds how much recent WAL exists only on the primary.',
            '',
            '**Base backup.** `pg_basebackup -D <dir> -X stream -c fast` copies the cluster and streams the WAL generated during the copy into the backup. The backup records where replay must start (`backup_label`) and a `backup_manifest` with a checksum of every file, which `pg_verifybackup` checks.',
            '',
            '**Restore.** Into an empty data directory on a **separate** server: copy the base backup, then set in `postgresql.conf` (or `postgresql.auto.conf`):',
            '',
            '```',
            "restore_command = 'cp /archive/%f %p'",
            "recovery_target_time = '2026-12-12 09:22:34.203743+00'",
            "recovery_target_action = 'promote'",
            '```',
            '',
            "and create an empty `recovery.signal` file, which tells the server to perform targeted recovery. (Before PostgreSQL 12 these settings lived in `recovery.conf`.) On start the server replays from the base backup's start point, fetching each segment through `restore_command`. When it meets the first commit record after the target it stops before applying it, then acts on `recovery_target_action`: `pause` (the default, for inspection), `promote` or `shutdown`.",
            '',
            '**Choosing the target.** A time is easy to say but imprecise: commits close to it are included or excluded by their commit timestamps. When the bad transaction is known, `recovery_target_xid` or `recovery_target_lsn` (found with `pg_waldump`, or recorded beforehand with `pg_current_wal_lsn()`) names the boundary exactly. `pg_create_restore_point()` lets an operator mark a named point before risky work.',
            '',
            "**Timelines.** On promotion the restored server picks a new timeline ID and writes a `.history` file. Its history now diverges from the original at the target: the original went on to commit the mistake, the copy did not. Timelines keep the two histories' WAL files apart (the timeline is part of every segment name) so a later recovery can follow the right one. They do not make it safe for the copy to archive into the production archive.",
            '',
            '**Retention.** You can recover to any moment between the end of the oldest base backup you keep and the last archived segment, provided the WAL chain between them is complete. Keeping base backups for 7 days but WAL for only 3 makes the older backups useless for PITR. Delete WAL only up to the start of the oldest base backup you still keep.',
          ].join('\n'),
        },
      },
      {
        id: 'rpo-rto',
        type: 'explanation',
        title: 'RPO and RTO as arithmetic',
        depths: {
          refresher: [
            '- **RPO** (data you can lose) for losing the primary = WAL not yet archived: up to `archive_timeout`, or one partly filled segment. Streaming WAL to the archive (`pg_receivewal`) cuts it to seconds.',
            '- **RPO for a bad change** is near zero if the WAL up to the mistake is archived: you can stop just before it. What you lose is everything legitimately written **after** the target, unless you copy the lost rows back instead of rolling back.',
            '- **RTO** ≈ fetch + restore base backup (size ÷ throughput) + replay WAL since that backup (volume ÷ replay rate) + verification + switch-over. Only a timed drill gives honest numbers.',
          ].join('\n'),
          production: [
            "**Recovery point.** If the primary's disk is lost, everything not yet in the archive is lost. With `archive_timeout = 60s` that is at most about a minute of commits on a quiet server, or, on a busy one, the part of the current 16 MB segment already written but not yet archived. Streaming WAL to the backup host with `pg_receivewal` (or a replica in another location) narrows it to seconds. For a mistaken change the question is different: the WAL up to the mistake is normally archived, so the target can sit just before it, but everything written after the target is missing from the copy.",
            '',
            '**Recovery time, worked.** A 400 GB database, a base backup taken at 02:00, a mistake at 10:42 with 30 GB of WAL written since 02:00. A drill measured 250 MB/s to restore a base backup and 100 MB/s of WAL replay:',
            '',
            '- restore the base backup: 400,000 MB ÷ 250 MB/s = 1,600 s ≈ 27 min',
            '- replay the WAL: 30,000 MB ÷ 100 MB/s = 300 s = 5 min',
            '- plus fetching from object storage, verification, copying the data back and switching clients.',
            '',
            'The replay term grows with the age of the base backup: a mistake at 23:00 is 21 hours after the base backup instead of 8.7, so at the same write rate it needs about 2.4 times as much WAL (about 72 GB, about 12 minutes of replay at 100 MB/s). More frequent base backups, or incremental ones (PostgreSQL 17: `pg_basebackup --incremental` and `pg_combinebackup`), keep it small.',
            '',
            '**Common misconceptions.** "Our RPO is zero because we have synchronous replicas": synchronous replication protects against losing a server, and copies a mistake instantly. "The backup job succeeded, so we can restore": only a restore shows the WAL chain is complete and the time fits.',
          ].join('\n'),
        },
      },
      {
        id: 'restore-run',
        type: 'diagram',
        title: 'A restore to just before a bad DELETE, as observed on PostgreSQL 17.2',
        purpose:
          'Follow the orders column. The base backup alone has 500 orders; replaying archived WAL brings back the 200 committed after it; the target stops before the DELETE, and the order written after the mistake is not in the copy either.',
        exhibit: {
          id: 'run',
          kind: 'table',
          title: 'Observed in a local run on PostgreSQL 17.2 (docs/verification/part7b/backup-pitr.md)',
          columns: ['Time (UTC)', 'Step on the primary', 'Orders on the primary', 'Restored copy'],
          rows: [
            ['09:22:30', 'pg_basebackup -X stream -c fast; pg_verifybackup: "backup successfully verified"', '500', ''],
            ['after the backup', '3 transfers and 200 more orders committed', '700', ''],
            ['09:22:34.203743', 'Target time recorded (WAL position 0/400A128)', '700', ''],
            ['09:22:36.547949', 'DELETE FROM orders; committed (transaction 748)', '0', ''],
            [
              'after',
              'Order 701 inserted; pg_switch_wal(); archived_count 5 (4 WAL segments and the .backup history file), failed_count 0',
              '1',
              '',
            ],
            [
              'restore',
              'Second container: base backup + restore_command + recovery_target_time + recovery.signal',
              '',
              'stops before commit of 748; timeline 2; 700 orders, no order 701',
            ],
          ],
          caption:
            'The restored copy reached read-write in about 2 s here; the database was 46 MB. Real restore times come from drills on real sizes.',
        },
        alt: 'A table of six steps. A base backup is taken with 500 orders and verified. Three transfers and 200 orders are committed, giving 700. The target time is recorded. A DELETE removes all orders as transaction 748. One more order, 701, is inserted and the WAL is archived. A second container restores the base backup with the archived WAL to the target time: recovery stops before transaction 748 commits, selects timeline 2, and the copy holds 700 orders and not order 701.',
      },
      {
        id: 'worked-restore',
        type: 'worked-example',
        title: 'Worked example: restore to just before the DELETE, then repair',
        problem:
          'On a PostgreSQL 17 primary with WAL archiving to a volume, someone ran `DELETE FROM orders;` at 09:22:36. The time 09:22:34.203743 UTC, before the mistake, is known. Production has already taken a new order since. Get the deleted orders back without losing the new one, and prove the result is right.',
        assumptions: [
          'A base backup from before the mistake exists and every WAL segment since is in the archive.',
          'A second server (here a second container) is available for the restore.',
          'The business invariant: the 10 accounts always total 10,000.00.',
        ],
        steps: [
          {
            text: 'Check the archive before anything else: `pg_stat_archiver` shows `failed_count = 0` and the last archived segment; force out the current segment with `pg_switch_wal()` so the WAL containing the mistake is archived too.',
            why: 'Recovery can only replay what the archive holds. A gap in the WAL chain ends recovery early, at the gap.',
            state: 'Observed: archived_count 5, last_archived_wal 000000010000000000000004, failed_count 0.',
          },
          {
            text: 'On the second server, copy the base backup into an empty data directory, append the restore settings, create `recovery.signal`, and mount the archive read-only.',
            why: 'The copy must never write into the production archive or be reachable by the application: it is a different history from the moment it is promoted.',
            code: {
              language: 'bash',
              code: "cp -a /base/data/. /restore/\ncat >> /restore/postgresql.auto.conf <<EOF\nrestore_command = 'cp /archive/%f %p'\nrecovery_target_time = '2026-12-12 09:22:34.203743+00'\nrecovery_target_action = 'promote'\narchive_mode = off\nEOF\ntouch /restore/recovery.signal",
            },
          },
          {
            text: 'Start the server and read its log until recovery ends.',
            why: 'The log names the exact boundary: the transaction it stopped before, and the new timeline.',
            code: {
              language: 'plaintext',
              code: 'LOG:  starting point-in-time recovery to 2026-12-12 09:22:34.203743+00\nLOG:  restored log file "000000010000000000000004" from archive\nLOG:  recovery stopping before commit of transaction 748, time 2026-12-12 09:22:36.547949+00\nLOG:  selected new timeline ID: 2\nLOG:  archive recovery complete',
            },
            state: 'Observed in the local run.',
          },
          {
            text: 'Verify against business facts, not just that the server started: counts, the invariant, referential integrity, and that nothing after the target is present.',
            why: 'A server can start from an incomplete restore. Known facts are the only proof that the data is the data you wanted.',
            learnerCompletes: true,
            code: {
              language: 'sql',
              code: "select count(*), sum(amount), max(id), max(created_at) <= '2026-12-12 09:22:34.203743+00' from orders;  -- 700 | 9000.00 | 700 | t\nselect sum(balance) from account;                                          -- 10000.00\nselect count(*) from orders o left join account a on a.id = o.account_id where a.id is null;  -- 0\nselect count(*) from orders where amount = 99.00;                           -- 0 (order 701 is not here)",
            },
          },
          {
            text: 'Repair production by copying only the lost rows from the copy: `pg_dump --data-only --table=orders` on the copy, `pg_restore --data-only` into production, then check the totals and the sequence.',
            why: 'Rolling production back to the target would lose order 701 and anything else written since. Copying the rows back keeps both.',
            state:
              "Observed: production then had 701 orders totalling 9099.00, and the balance total was still 10000.00. The dump's setval also set production's orders_id_seq to the copy's value, 731 (sequences are WAL-logged ahead of use). That avoided collisions only by luck: production had used ids up to 701, and had it gone past 731, later inserts would have collided. After such a load run setval('orders_id_seq', greatest(<production value before the load>, (select max(id) from orders))), or leave the SEQUENCE SET entry out of the restore (pg_restore --use-list).",
          },
        ],
        result:
          'The 700 orders that existed at 09:22:34 are back in production, alongside order 701 written after the mistake, and every check matches the known totals. The copy stays isolated on its own timeline until it is discarded.',
        incorrectApproach: {
          approach: 'Fail over to a replica, or restore the copy over production and point the application at it.',
          whyItFails:
            'The replicas applied the DELETE within a second, so a failover changes nothing. Replacing production with the copy loses every legitimate write since the target, here order 701, and a copy that keeps archiving into the production archive mixes two histories in one place.',
        },
      },
      {
        id: 'verify-restore',
        type: 'explanation',
        title: 'Restore verification and restore drills',
        depths: {
          production: [
            '**What to check after any restore.**',
            '',
            '- *It is the moment you wanted*: the latest commit time in the copy, and the recovery log line naming where it stopped.',
            "- *Counts against known facts*: rows per day or per tenant compared with an independent source such as the application's metrics, a ledger or the payment provider.",
            '- *Business invariants*: balances that must sum to a total, invoices equal to the sum of their lines, no orphaned rows, no negative stock.',
            '- *Integrity*: `pg_verifybackup` on the base backup before you start; `pg_amcheck` on the restored copy if you suspect corruption.',
            '',
            '**A separate environment.** Restore onto a different host, with `archive_mode` off or pointed elsewhere, the archive mounted read-only, and no route from the application. The copy is a different history from the moment it is promoted.',
            '',
            '**Drills.** Restore on a schedule, time each phase, and run the verification queries. Drills find what the backup job cannot: a missing WAL segment, a key or credential nobody can find, a restore that takes three times the RTO.',
          ].join('\n'),
        },
      },
      {
        id: 'recall-log',
        type: 'recall',
        title: 'Check: reading a recovery log',
        item: { kind: 'question', id: 'databases-ops-014' },
      },
      {
        id: 'apply-recovery',
        type: 'application',
        title: 'Application: a DELETE that every replica applied',
        item: { kind: 'question', id: 'databases-ops-013' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Replication is not a backup: a dropped table or a mistaken DELETE replicates within seconds.',
          'pg_dump gives a logical copy as of one moment; pg_basebackup plus archived WAL can recover to any moment the archive covers.',
          'PITR: base backup, restore_command, a target (time, LSN or xid), recovery.signal; recovery stops before the first commit after the target and promotes onto a new timeline.',
          'Keep WAL back to the oldest base backup you keep; RTO is restore plus replay plus verification, measured in drills.',
          'Verify with business invariants and known counts, restore into an isolated environment, and copy lost rows back instead of rolling production back.',
        ],
      },
    ],
    completion: { attempt: ['recall-log', 'apply-recovery'] },
    resources: [{ kind: 'primer', id: 'sre/incident-recovery' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '4b78c4d38ff39a11',
    },
  },
])
