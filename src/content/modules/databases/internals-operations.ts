import { code, defineQuestions } from '@/content/define'

export default defineQuestions('databases', 'internals-operations', [
  {
    id: 'databases-ops-001',
    tags: ['vacuum', 'bloat', 'mvcc', 'long-transactions', 'autovacuum', 'postgresql'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A table that keeps growing while autovacuum keeps running',
    prompt:
      'PostgreSQL 16. The `cart_item` table receives a steady stream of updates and deletes. Its row count is stable at about 17 million, but its size grew from 3 GB to 19 GB during the last nine hours and queries on it are getting slower. Autovacuum processes the table every few minutes.\n\nBased on the two exhibits, what explains the growth, and which action addresses it?',
    exhibits: [
      {
        id: 'vacuum-log',
        kind: 'code',
        language: 'plaintext',
        title: 'Server log, 14:02 UTC (excerpt)',
        code: code`
          2026-11-18 14:02:11 UTC LOG:  automatic vacuum of table "shop.public.cart_item": index scans: 0
              pages: 0 removed, 2488320 remain, 2488320 scanned (100.00% of total)
              tuples: 0 removed, 121604377 remain, 104918265 are dead but not yet removable
              removable cutoff: 918223741, which was 48211034 XIDs old when operation ended
              system usage: CPU: user: 21.84 s, system: 9.02 s, elapsed: 96.41 s
        `,
      },
      {
        id: 'activity',
        kind: 'table',
        title: 'pg_stat_activity at 14:02 UTC (selected columns)',
        columns: ['pid', 'state', 'xact_start', 'backend_xid', 'backend_xmin', 'query'],
        rows: [
          [48213, 'idle in transaction', '05:03:27', '918223741', '(null)', "UPDATE promo_batch SET status = 'RUNNING' WHERE id = 311"],
          [51877, 'active', '14:02:09', '966434120', '918223741', 'UPDATE cart_item SET quantity = $1 WHERE id = $2'],
          [51902, 'active', '14:02:10', '(null)', '918223741', 'SELECT ... FROM cart_item WHERE cart_id = $1'],
        ],
        caption: 'For an idle session, query shows the last statement it ran.',
      },
    ],
    options: [
      {
        id: 'throttled',
        text: 'Autovacuum is throttled too hard to keep up. Lower `autovacuum_vacuum_cost_delay` and add autovacuum workers.',
        rationale:
          'The run scanned 100% of the table in 96 seconds and removed nothing. A faster vacuum would reach the same result sooner: zero removable tuples.',
      },
      {
        id: 'open-transaction',
        text: 'Session 48213 has had a transaction open since 05:03, and its transaction id is the removable cutoff. End that transaction and set `idle_in_transaction_session_timeout`.',
        rationale:
          'Correct. VACUUM may only remove row versions that no current or future snapshot could need. The oldest open transaction (xid 918223741) fixes that horizon, so every version that died after 05:03, in any table, has to be kept.',
      },
      {
        id: 'vacuum-full',
        text: 'Ordinary vacuum cannot shrink this table. Run `VACUUM FULL cart_item` to rewrite it without the dead rows.',
        rationale:
          '`VACUUM FULL` applies the same removable cutoff, so it would copy the 105 million dead-but-not-removable tuples into the new file, while holding an `ACCESS EXCLUSIVE` lock that blocks all reads and writes.',
      },
      {
        id: 'threshold',
        text: 'The autovacuum scale factor is too high for a table of this size, so vacuum starts too late. Lower `autovacuum_vacuum_scale_factor` for `cart_item`.',
        rationale:
          'Triggering is not the problem: the log shows vacuum running, and the prompt says it does so every few minutes. Each run is unable to remove anything.',
      },
      {
        id: 'reindex',
        text: 'The growth is index bloat. Run `REINDEX TABLE CONCURRENTLY cart_item`.',
        rationale:
          'The log reports the heap itself: 2,488,320 pages of 8 kB, about 19 GB, mostly dead tuples. Rebuilding indexes does not touch the heap, and the new indexes would still have to point at the dead tuples.',
      },
    ],
    answer: 'open-transaction',
    explanation:
      'In PostgreSQL an `UPDATE` or `DELETE` leaves the old row version in the table. `VACUUM` removes a dead version only when **no transaction that is still running could see it**. That boundary is the *xmin horizon*; the log calls it the **removable cutoff**.\n\nReading the evidence:\n\n- `tuples: 0 removed ... 104918265 are dead but not yet removable`: vacuum sees the dead versions and is not allowed to remove them.\n- `removable cutoff: 918223741, which was 48211034 XIDs old`: the horizon is stuck 48 million transactions in the past.\n- `pg_stat_activity`: pid 48213 is `idle in transaction` since 05:03 with `backend_xid = 918223741`, exactly the cutoff. It ran one `UPDATE` on an unrelated table and never committed.\n- The two active sessions also show 918223741 as `backend_xmin`, but they started seconds ago. A snapshot records the oldest transaction that was still running when it was taken, so they inherit the value from pid 48213 and are not the cause.\n\nThe horizon applies to the whole database, so one forgotten transaction on `promo_batch` stops cleanup on `cart_item`. Meanwhile each update adds a row version, and index scans have to step over all the dead ones.\n\nAfter the transaction ends, the next vacuum can remove the dead tuples. The file will not shrink much, because plain `VACUUM` only makes space reusable; that is acceptable here, since the table will refill it.\n\nThe same symptom has three other causes worth checking: an abandoned replication slot (`pg_replication_slots.xmin`), a forgotten prepared transaction (`pg_prepared_xacts`), and a standby with `hot_standby_feedback = on` running a long query.',
    productionImplications:
      'Alert on the age of the oldest transaction (`max(age(backend_xid))`, `max(age(backend_xmin))` and `now() - xact_start` in `pg_stat_activity`), not only on table size. Set `idle_in_transaction_session_timeout` for application roles; common culprits are code that opens a transaction and then calls a remote service, a debugger or console session left open, and connection pool leaks. If the horizon stays stuck long enough, the consequence is worse than bloat: tuples cannot be frozen, the database approaches transaction id wraparound, and PostgreSQL eventually refuses to assign new transaction ids until a vacuum succeeds. To return disk space afterwards without a long exclusive lock, use a tool such as `pg_repack` instead of `VACUUM FULL`.',
    misconceptions: [
      {
        claim: 'If autovacuum is running regularly, dead rows are being cleaned up.',
        correction: 'Running is not the same as removing. Check "tuples removed" against "dead but not yet removable" and the age of the removable cutoff.',
      },
      {
        claim: 'A long transaction only affects the tables it touched.',
        correction: 'Its transaction id or snapshot holds back the cleanup horizon for every table in the database.',
      },
      {
        claim: 'VACUUM FULL is the stronger version of VACUUM and fixes whatever VACUUM could not.',
        correction: 'It follows the same visibility rules. It only differs in rewriting the table to return space to the operating system, at the price of an exclusive lock.',
      },
    ],
    modelAnswer:
      'The vacuum log says zero tuples removed and a hundred and five million dead but not yet removable, with a removable cutoff forty-eight million transactions old. So vacuum is running fine but is not allowed to clean. Something is holding the xmin horizon, and the activity view shows it: a session idle in transaction since five in the morning whose transaction id equals the cutoff. It touched a different table, but the horizon is database-wide. I would terminate that session, confirm the next vacuum removes tuples, and then prevent a repeat with an idle in transaction session timeout and an alert on oldest transaction age. I would also check replication slots and prepared transactions, because they cause the same picture. I would not run vacuum full: it obeys the same cutoff and locks the table.',
    followUps: [
      {
        prompt: 'The offending transaction is gone and vacuum now removes the dead tuples, but the table is still 19 GB. Why, and does it matter?',
        difficulty: 'advanced',
        keyPoints: [
          'Plain VACUUM marks space as reusable inside the file; it returns space to the operating system only by truncating empty pages at the end',
          'New row versions will reuse the free space, so the file stops growing',
          'Sequential scans and cache footprint still pay for the sparse pages',
          'To reclaim: pg_repack or VACUUM FULL in a maintenance window, weighing the lock and the rewrite cost',
        ],
      },
      {
        prompt: 'Explain transaction id wraparound and how this incident relates to it.',
        difficulty: 'expert',
        keyPoints: [
          'Transaction ids are 32 bits and compared modulo 2^32, so about 2 billion ids are "in the past" for any given id',
          'VACUUM freezes old tuples so that they stay visible regardless of id reuse; autovacuum forces this when a table reaches autovacuum_freeze_max_age (200 million by default)',
          'A stuck horizon prevents freezing as well as cleanup, so the oldest unfrozen id keeps ageing',
          'PostgreSQL logs warnings and finally refuses to assign new transaction ids until a vacuum completes; recovery starts with removing whatever holds the horizon',
        ],
      },
    ],
    prerequisites: ['MVCC and dead tuples', 'Autovacuum basics', 'pg_stat_activity'],
    versions: [
      { tech: 'PostgreSQL', range: '15 to 17', note: 'The log wording ("removable cutoff") is from 15 and later; the mechanism applies to all versions.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Routine Vacuuming', url: 'https://www.postgresql.org/docs/current/routine-vacuuming.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Client Connection Defaults (idle_in_transaction_session_timeout)', url: 'https://www.postgresql.org/docs/current/runtime-config-client.html', kind: 'official' },
      { title: 'PostgreSQL documentation: The Cumulative Statistics System (pg_stat_activity)', url: 'https://www.postgresql.org/docs/current/monitoring-stats.html', kind: 'official' },
    ],
    hints: ['How many tuples did the vacuum run remove, and how many did it find dead?', 'Look for the number 918223741 in both exhibits.'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-ops-002',
    tags: ['replication-lag', 'read-your-writes', 'read-replicas', 'streaming-replication', 'consistency'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Stale reads after a write with asynchronous read replicas',
    prompt:
      'Your service runs on a PostgreSQL 16 primary with two asynchronous streaming replicas. A routing layer sends read-only transactions to the replicas and everything else to the primary.\n\nUsers report that after saving a change, the next page sometimes shows the old value. Support has also seen "payment not found" errors when a confirmation page loads immediately after a payment was created. Both happen more often during the nightly batch window.\n\nExplain what is going on, how you would confirm and measure it, which solutions you would consider, and which you would choose.',
    rubric: [
      { id: 'mechanism', text: 'Explains that with asynchronous replication the primary acknowledges a commit before replicas have replayed it, so a read routed to a replica can miss a write the same user just made', weight: 3, level: 'must' },
      { id: 'guarantee', text: 'Names the guarantee that is missing as read-your-writes (per user or session), rather than demanding that all reads be strongly consistent', weight: 2, level: 'must' },
      { id: 'measure', text: 'Measures lag concretely: pg_stat_replication (replay_lsn, replay_lag) on the primary, replay LSN or replay timestamp on the replica, in bytes and in time', weight: 2, level: 'must' },
      { id: 'options', text: 'Lists several solutions with costs: read from the primary for a window after a write, read critical flows from the primary, wait for a commit LSN on the replica, synchronous replication', weight: 3, level: 'must' },
      { id: 'lsn-token', text: 'Describes causal reads with a token: capture the commit LSN, and serve a later read from a replica only if its replay LSN has reached it, else wait briefly or fall back to the primary', weight: 2, level: 'senior' },
      { id: 'sync-cost', text: 'Knows that synchronous_commit = remote_apply would give read-your-writes on the synchronous standby, at the cost of commit latency and of commits blocking when the standby is unavailable', weight: 2, level: 'senior' },
      { id: 'batch', text: 'Links the nightly batch to lag (bursts of WAL, large transactions, single-process replay, or long queries on a replica delaying replay) and proposes batching or throttling', weight: 2, level: 'senior' },
      { id: 'routing-health', text: 'Adds lag-aware routing and alerting: remove a replica from rotation above a lag threshold, and decide what happens when all replicas lag', weight: 1, level: 'senior' },
      { id: 'primary-capacity', text: 'Considers the load shifted back to the primary by each option and keeps the fallback from overloading it', weight: 2, level: 'staff' },
      { id: 'product', text: 'Classifies reads by required freshness with the product owner and makes the choice visible in the API or data-access layer, instead of one global setting', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Assumes replicas are always up to date, or blames a cache without checking replication',
      'Proposes a fixed sleep after the write',
      'Switches everything to synchronous replication without discussing latency or availability',
      'Sends all reads to the primary without considering why the replicas were introduced',
    ],
    explanation:
      '**Mechanism.** With asynchronous streaming replication the primary confirms a commit as soon as its own WAL is flushed. The replica receives and replays that WAL a little later. Normally "later" is milliseconds; under a write burst it can be seconds or minutes. A read that reaches a replica inside that gap does not see the write. The two symptoms are the same defect: a stale value in one case, a missing row in the other.\n\n**Confirming it.** On the primary, `pg_stat_replication` shows per replica the `sent_lsn`, `flush_lsn` and `replay_lsn` and the corresponding `write_lag`, `flush_lag` and `replay_lag`. On a replica, compare `pg_last_wal_receive_lsn()` with `pg_last_wal_replay_lsn()`: received but not replayed means replay is the bottleneck, not the network. `now() - pg_last_xact_replay_timestamp()` gives lag as time, but it also grows when the primary is simply idle. Correlate the lag series with the error reports and the batch schedule.\n\n**What is needed.** Not global strong consistency, only **read-your-writes**: a user must see their own changes. Other users seeing them a moment later is acceptable.\n\n**Options.**\n\n- *Read critical paths from the primary.* The confirmation page that follows a payment is part of the write flow and belongs on the primary. Simple and precise.\n- *Stick to the primary after a write.* For a few seconds after a user writes, route that user\'s reads to the primary (cookie or session flag). Easy, but the window is a guess: too short under heavy lag, wasteful otherwise.\n- *Causal token.* After the commit, read the WAL position (`pg_current_wal_lsn()`), hand it to the client or keep it in the session, and on the next read use a replica only if `pg_last_wal_replay_lsn()` has reached it; otherwise wait briefly or fall back to the primary. Exact, at the cost of plumbing.\n- *Synchronous replication with `synchronous_commit = remote_apply`.* The commit returns only when the synchronous standby has applied it. Every commit pays the round trip and the replay, and commits wait if no synchronous standby is available.\n\n**Reducing lag itself.** Split the nightly batch into smaller transactions and throttle it on observed lag; check for long queries on the replicas, which can pause replay (`max_standby_streaming_delay`).\n\nA sound choice here: primary reads for write-adjacent flows now, a causal token in the data-access layer for the general case, lag-aware routing and alerting, and batch throttling.',
    productionImplications:
      'Read replicas change the consistency model of the application, and that must be a conscious decision per query, not a transparent routing trick. Routing by "read-only transaction" is the usual trap: the confirmation page is read-only but must be consistent with the write before it. Every fallback to the primary moves load back to it, so cap it and watch primary headroom, otherwise a lag spike turns into a primary overload. Monitor lag in time and in bytes per replica, alert on it, and take lagging replicas out of rotation automatically. Remember that asynchronous replicas also mean a failover can lose the most recent commits; the lag you measure is roughly your data-loss window.',
    misconceptions: [
      {
        claim: 'Streaming replication is near real time, so replicas can be treated as copies of the primary.',
        correction: 'Asynchronous replicas are behind by a small but unbounded amount. Under WAL bursts or replay conflicts the gap can reach minutes.',
      },
      {
        claim: 'Synchronous replication means replicas show committed data immediately.',
        correction:
          'With the default `synchronous_commit = on`, the standby has flushed the WAL but may not have applied it. Only `remote_apply` waits for visibility on the standby, and only for the standbys that are synchronous.',
      },
      {
        claim: 'A short sleep after the write solves it.',
        correction: 'Lag is variable. A sleep is too long on a normal day and too short during the batch window, which is when the problem occurs.',
      },
    ],
    modelAnswer:
      'This is replication lag. The replicas are asynchronous, so the primary acknowledges the commit before the replicas have replayed it, and a read routed to a replica straight after the write can miss it. A stale profile and a payment not found are the same thing. The batch window makes it worse because it produces a lot of WAL and replay falls behind.\n\nI would confirm it with pg_stat_replication on the primary, looking at replay lag per replica, and on the replicas by comparing received and replayed positions, then line that up with the error times.\n\nWhat we need is read-your-writes, not strong consistency everywhere. Short term, flows that directly follow a write, like the payment confirmation, read from the primary. For the general case I prefer a causal token: after a commit I capture the WAL position, and the next read from that user goes to a replica only if the replica has replayed up to it, otherwise it waits a few milliseconds or falls back to the primary. A sticky-primary window is a simpler version of the same idea but it relies on guessing the lag.\n\nSynchronous replication with remote apply would also solve it, but every commit then waits for a standby to apply, and commits stall if that standby is down, so I would keep it for cases that also need zero data loss.\n\nSeparately I would cut the lag at the source: smaller batch transactions, throttled on lag, and lag-aware routing with alerts so a replica that falls behind leaves the pool, while watching that the fallback does not overload the primary.',
    followUps: [
      {
        prompt: 'You decide to use synchronous_commit = remote_apply with one synchronous standby. What does it cost, and what happens when that standby goes down?',
        difficulty: 'advanced',
        keyPoints: [
          'Every commit waits for network round trip plus WAL flush and replay on the standby, so commit latency rises and follows the standby\'s health',
          'If the only synchronous standby is unavailable, commits wait indefinitely; they do not fail',
          'Use a quorum such as ANY 1 (replica_a, replica_b) in synchronous_standby_names so that one standby can be lost',
          'Only synchronous standbys are covered: a read from another replica can still be stale',
          'The setting can be chosen per transaction, so only critical writes pay for it',
        ],
        modelAnswer:
          'Every commit now waits until the standby has received, flushed and replayed the WAL, so commit latency includes a network round trip and the standby\'s replay speed. If the standby is slow, my writes are slow. If it is down and it is the only synchronous standby, commits hang until it comes back or someone changes the configuration; PostgreSQL does not quietly fall back to asynchronous. So I would configure a quorum, any one of two standbys, to survive losing one. The guarantee also only applies to reads from a standby that was part of the quorum for that commit, so the routing still needs care. Because synchronous commit can be set per transaction, I would enable remote apply only for the writes that need it.',
      },
      {
        prompt: 'Replay lag on one replica climbs to several minutes every night while the other replica stays near zero. Both receive the same WAL. What do you investigate?',
        difficulty: 'expert',
        keyPoints: [
          'Compare receive LSN and replay LSN on the slow replica: WAL arriving but not being applied points at replay, not the network',
          'Long-running queries on that replica conflict with replay; with max_standby_streaming_delay raised (or -1), replay waits for them',
          'pg_stat_database_conflicts shows cancelled queries when the delay is exceeded instead',
          'hot_standby_feedback avoids the conflicts but makes the primary keep dead rows for the replica\'s queries, causing bloat there',
          'Also check I/O capacity and that replay is a single process, so a replica with slower disks falls behind under write bursts',
          'Option: dedicate one replica to long analytical queries and keep it out of the low-lag pool',
        ],
        modelAnswer:
          'Since both replicas get the same WAL, I look at what differs on the slow one. First I compare its receive position with its replay position. If WAL is arriving and not being applied, replay is blocked or slow. The usual cause at night is a long reporting query on that replica: replay needs to remove rows or take a lock that the query still depends on, and if max standby streaming delay is high or unlimited, replay waits for the query. If the delay were low I would see cancelled queries in the conflicts statistics instead. Hot standby feedback removes those conflicts but shifts the cost to the primary as bloat. I would also check disk throughput, because WAL replay is single-process and a weaker machine falls behind on bursts. The clean fix is usually to separate roles: one replica for long analytical queries where lag is accepted, and the others kept short-query-only for fresh reads.',
      },
    ],
    prerequisites: ['Streaming replication', 'Write-ahead log', 'Consistency guarantees'],
    versions: [
      { tech: 'PostgreSQL', range: '10+', note: 'Lag columns in pg_stat_replication and quorum synchronous replication exist since 10; remote_apply since 9.6.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Log-Shipping Standby Servers (streaming and synchronous replication)', url: 'https://www.postgresql.org/docs/current/warm-standby.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Hot Standby (query conflicts)', url: 'https://www.postgresql.org/docs/current/hot-standby.html', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 5, Problems with Replication Lag' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-ops-003',
    tags: ['wal', 'durability', 'synchronous-replication', 'commit', 'postgresql'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'From UPDATE to acknowledged COMMIT with a synchronous standby',
    prompt:
      'A PostgreSQL 16 primary has `synchronous_commit = on` and one standby listed in `synchronous_standby_names`. A session runs a single `UPDATE` followed by `COMMIT`.\n\nPut the events in the order in which they happen for this transaction.',
    items: [
      { id: 'change', text: 'The `UPDATE` modifies the page in shared buffers and adds a WAL record describing the change to the WAL buffers.' },
      { id: 'commit-record', text: '`COMMIT` adds a commit record for the transaction to the WAL buffers.' },
      { id: 'local-flush', text: 'The primary writes the WAL up to the commit record to its WAL file and forces it to disk.' },
      { id: 'ship', text: 'The WAL sender streams the WAL containing the commit record to the standby.' },
      { id: 'standby-flush', text: 'The standby forces the received WAL to its own disk and reports its flush position to the primary.' },
      { id: 'ack', text: 'The session on the primary stops waiting, and the client receives the `COMMIT` confirmation.' },
    ],
    order: ['change', 'commit-record', 'local-flush', 'ship', 'standby-flush', 'ack'],
    explanation:
      'The order follows from two rules.\n\n**Write-ahead logging.** A change is described in the WAL before it counts as durable. The `UPDATE` changes the page only in memory and appends a WAL record. Nothing has to reach the table\'s data file at commit time; the changed page is written later by the background writer or a checkpoint, and after a crash it is rebuilt by replaying WAL.\n\n**Commit means the commit record is safe.** `COMMIT` appends a commit record and the backend flushes the WAL up to that record to disk. One sequential write makes the whole transaction durable on the primary.\n\nWith a synchronous standby, two more steps come before the acknowledgement. The WAL sender streams WAL only after it has been flushed locally, so shipping follows the local flush. With `synchronous_commit = on` the primary then waits until the standby reports that it has **flushed** the commit record to its disk; it does not wait for the standby to replay it. Only then does the session return.\n\nThe other settings move the waiting point: `remote_write` waits only for the standby to write the WAL to its operating system, `remote_apply` additionally waits for replay so the change is visible to queries on the standby, `local` waits only for the primary\'s own flush, and `off` does not wait even for that.',
    productionImplications:
      'Commit latency is the sum of a local WAL fsync, a network round trip and the standby\'s fsync, which is why WAL belongs on low-latency storage and the synchronous standby close by. If the synchronous standby is unreachable, commits wait rather than fail, so a single synchronous standby lowers availability; use a quorum of two candidates. A subtle point for incident handling: a commit that is waiting for the standby is already durable on the primary. If the client gives up or the wait is cancelled, the transaction is still committed locally, so "timeout on commit" must be treated as an unknown outcome, not as a rollback. `synchronous_commit = off` trades a bounded loss of the latest commits after a crash (not corruption) for speed and can be set per transaction for low-value writes.',
    misconceptions: [
      {
        claim: 'COMMIT writes the changed table pages to disk.',
        correction: 'COMMIT forces the WAL to disk. Data pages are written later; crash recovery replays the WAL to reconstruct them.',
      },
      {
        claim: 'With synchronous replication, a committed change is immediately visible on the standby.',
        correction: 'At `synchronous_commit = on` the standby has the WAL on disk but may not have replayed it. Visibility on the standby needs `remote_apply`.',
      },
      {
        claim: 'synchronous_commit = off risks a corrupted database after a crash.',
        correction: 'The database stays consistent. The most recent transactions that were reported as committed may be missing, which is a durability loss, not corruption.',
      },
    ],
    modelAnswer:
      'The update changes the page in shared buffers and writes a WAL record into the WAL buffers. Commit appends the commit record, and the backend flushes WAL up to that record to disk on the primary. That flush is what makes it durable locally; the data page itself is written later by a checkpoint. Then the WAL sender ships the flushed WAL to the standby. With synchronous commit on, the primary waits until the standby reports it has flushed that WAL to its own disk, not until it has replayed it. Then the backend returns and the client sees the commit. If I needed the change to be visible to reads on the standby I would use remote apply, and I would remember that if the standby is down the commit waits.',
    followUps: [
      {
        prompt: 'What exactly can be lost with `synchronous_commit = off`, and when is that an acceptable trade?',
        difficulty: 'advanced',
        keyPoints: [
          'The commit returns before the WAL is flushed; the WAL writer flushes shortly afterwards',
          'A crash can lose the last few hundred milliseconds of acknowledged commits (up to about three times wal_writer_delay)',
          'No inconsistency: surviving transactions are complete, unlike fsync = off',
          'Acceptable for data that can be re-derived or re-sent, and it can be set per transaction or per role',
        ],
      },
      {
        prompt: 'A client\'s COMMIT is waiting for the synchronous standby and the client times out and disconnects. What is the state of the transaction?',
        difficulty: 'expert',
        keyPoints: [
          'The commit record is already flushed on the primary, so the transaction is committed locally and will survive a primary restart',
          'Cancelling the wait produces a warning that the transaction may not have been replicated; it does not roll back',
          'After a failover to the standby the transaction may be absent',
          'The application must treat the outcome as unknown and reconcile, for example with an idempotency key or by re-reading',
        ],
      },
    ],
    prerequisites: ['Write-ahead logging', 'Streaming replication'],
    versions: [{ tech: 'PostgreSQL', range: '9.6+', note: 'The remote_apply level was added in 9.6; the order shown applies to synchronous_commit = on.' }],
    references: [
      { title: 'PostgreSQL documentation: Write-Ahead Logging (WAL)', url: 'https://www.postgresql.org/docs/current/wal-intro.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Synchronous Replication', url: 'https://www.postgresql.org/docs/current/warm-standby.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Asynchronous Commit', url: 'https://www.postgresql.org/docs/current/wal-async-commit.html', kind: 'official' },
    ],
    hints: ['Which has to be on disk at commit: the data page or the WAL?', 'With `synchronous_commit = on`, does the primary wait for the standby to flush or to replay?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
