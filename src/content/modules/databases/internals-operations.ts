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
  {
    id: 'databases-ops-004',
    tags: ['partitioning', 'unique-constraints', 'global-index', 'oracle', 'postgresql'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Primary keys on a partitioned table',
    prompt:
      'Statement: in PostgreSQL 16, a `PRIMARY KEY` or `UNIQUE` constraint on a table partitioned with declarative partitioning (for example `PARTITION BY RANGE (booked_on)`) must include all of the partition key columns.',
    answer: true,
    explanation:
      'The statement is true. `CREATE TABLE payment (id bigint PRIMARY KEY, booked_on date, ...) PARTITION BY RANGE (booked_on)` fails with `unique constraint on partitioned table must include all partitioning columns`; `PRIMARY KEY (id, booked_on)` is accepted.\n\nThe reason is that PostgreSQL has **no global indexes**. An index on a partitioned table is a set of separate indexes, one per partition, and each can only check uniqueness inside its own partition. If the constraint contains the partition key, two rows with equal key values always land in the same partition, so local checks are enough. The partition key must also consist of plain columns, not expressions, for such a constraint.\n\nOracle differs: besides **local** indexes (one per partition, which can be unique only if the partitioning columns are part of the key), it supports **global** indexes, nonpartitioned or partitioned independently of the table. A global unique index can enforce `id` alone across all partitions, at the price of maintenance work when partitions are dropped or truncated (the global index must be updated or is marked unusable).\n\nPartitioning, in both databases, splits one table into pieces inside one database instance. Sharding spreads data over several independent databases; neither engine enforces uniqueness across shards.',
    productionImplications:
      'When partitioning an existing PostgreSQL table, the primary key usually has to become composite, which ripples into foreign keys that reference it (they must reference the whole key) and into ORM mappings. If `id` alone must stay globally unique, rely on how ids are generated (a sequence or UUIDs) or maintain a separate lookup table with a unique constraint. On Oracle, plan for global index maintenance (`UPDATE INDEXES` or asynchronous global index maintenance) when dropping old partitions.',
    misconceptions: [
      {
        claim: 'Partitioning is transparent: any schema can be partitioned without changing its constraints.',
        correction:
          'In PostgreSQL unique and primary key constraints must include the partition key, and foreign keys referencing the table must then use that composite key.',
      },
      {
        claim: 'A unique index on a PostgreSQL partitioned table checks all partitions.',
        correction:
          'It is a set of per-partition indexes. That is exactly why the partition key must be part of the unique key.',
      },
    ],
    modelAnswer:
      'True. PostgreSQL has no global indexes: an index on a partitioned table is one index per partition, and each can only enforce uniqueness within its partition. Including the partition key guarantees that duplicates would fall into the same partition, so the local checks are sufficient. In practice the primary key becomes, say, id plus booked on, and foreign keys must reference both columns. Oracle can enforce uniqueness on id alone with a global index, but then has to maintain that index when partitions are dropped.',
    followUps: [
      {
        prompt: 'Your `payment` table is referenced by `refund.payment_id`. What changes when you partition `payment` by `booked_on` in PostgreSQL?',
        difficulty: 'intermediate',
        keyPoints: [
          'The primary key becomes (id, booked_on), so refund needs a payment_booked_on column to reference it',
          'Foreign keys referencing partitioned tables are supported since PostgreSQL 12',
          'Alternatives: keep a non-partitioned lookup table of payment ids, or drop the database-level foreign key and validate in the application',
        ],
      },
      {
        prompt: 'What does partition pruning need from the queries, and what happens to a query that filters only by `id` on the partitioned table?',
        difficulty: 'advanced',
        keyPoints: [
          'Pruning needs a condition on the partition key, at planning time or, for parameters, at execution time',
          'A query by id alone must probe the index of every partition, which grows with the number of partitions',
          'Choose the partition key from the dominant access paths, or include the key (for example booked_on) in lookups',
        ],
      },
    ],
    prerequisites: ['Declarative partitioning', 'Unique constraints'],
    versions: [
      { tech: 'PostgreSQL', range: '11+', note: 'Primary keys and unique constraints on partitioned tables exist since 11, with this restriction.' },
      { tech: 'Oracle Database', range: '19c and later', note: 'Global indexes can enforce uniqueness without the partitioning columns.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Table Partitioning, Limitations', url: 'https://www.postgresql.org/docs/current/ddl-partitioning.html', kind: 'official' },
      { title: 'Oracle Database 19c VLDB and Partitioning Guide: Index Partitioning', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/vldbg/index-partitioning.html', kind: 'official' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-ops-005',
    tags: ['connection-pooling', 'littles-law', 'hikaricp', 'capacity-planning'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Connections held by a request that calls a remote service',
    prompt:
      'At peak, a payment service handles **1,200 requests per second** across all its instances. Every request runs one `@Transactional` method, which holds a pooled database connection for **40 ms** on average: about 10 ms of SQL and 30 ms waiting for an HTTP call to a fraud-scoring service made inside the transaction.\n\nOn average, how many database connections are checked out across the whole fleet at peak?',
    unit: 'connections',
    expected: 48,
    fullWithinPct: 5,
    partialWithinFactor: 2,
    explanation:
      'This is **Little\'s law**: the average number of items in a system equals the arrival rate times the average time each item spends in it, `L = λ × W`.\n\nHere the "items" are checked-out connections:\n\n```\nL = 1,200 requests/s × 0.040 s = 48 connections\n```\n\nThe split of the 40 ms matters for the fix. Only 10 ms is database work; for 30 ms the connection sits idle inside an open transaction. Moving the HTTP call out of the transaction (call first, then open a short transaction, or use an outbox) cuts the holding time to 10 ms:\n\n```\nL = 1,200 × 0.010 = 12 connections\n```\n\nThe average is a floor, not a pool size. Real traffic is bursty and latencies have long tails: if the fraud service slows to 300 ms, the same arrival rate needs 1,200 × 0.31 ≈ 372 connections, the pools are exhausted, and requests queue for a connection even though the database is idle. That is how a slow third party becomes a database outage.',
    productionImplications:
      'Size pools from measured holding time and arrival rate, then add headroom, and remember that the database\'s capacity is bounded by its cores and disks, not by `max_connections`. Never keep a transaction open across remote calls: it inflates connection demand, keeps row locks longer and, in PostgreSQL, holds back VACUUM while the session is idle in transaction. Monitor pool usage and wait time (HikariCP exposes active, idle and pending connection metrics), and set `idle_in_transaction_session_timeout` as a guard.',
    misconceptions: [
      {
        claim: 'Connection pool size should match the number of concurrent requests the service accepts.',
        correction:
          'It should match the average number of connections in use (arrival rate times holding time) plus headroom. Requests that do not hold a connection do not need one.',
      },
      {
        claim: 'A connection waiting on a remote call inside a transaction costs the database nothing.',
        correction:
          'It occupies a backend process and a pool slot, may hold row locks, and in PostgreSQL keeps a snapshot or transaction id that holds back cleanup.',
      },
    ],
    modelAnswer:
      'By Little\'s law, connections in use equals arrival rate times holding time: twelve hundred per second times forty milliseconds is forty-eight connections on average. Three quarters of that is idle time waiting for the fraud service inside the transaction. If I move the call outside the transaction, the holding time drops to ten milliseconds and the demand to twelve connections. And because holding time follows the remote service, a slowdown there to three hundred milliseconds would push demand to over three hundred and seventy connections and exhaust the pools, so that change also removes a failure mode.',
    followUps: [
      {
        prompt: 'The service runs 12 instances with HikariCP `maximumPoolSize = 10`. What happens when the fraud service latency rises to 300 ms, and what would you change?',
        difficulty: 'intermediate',
        keyPoints: [
          'Demand becomes about 1,200 × 0.31 ≈ 372 connections, but only 120 exist',
          'Requests wait for connectionTimeout and then fail, although the database itself is idle',
          'Move the remote call out of the transaction; add a timeout and circuit breaker on the call',
          'Do not respond by raising pool sizes far beyond what the database can execute',
        ],
      },
      {
        prompt: 'How do you decide how many connections the PostgreSQL server should accept in total, and where does PgBouncer fit?',
        difficulty: 'advanced',
        keyPoints: [
          'Active queries beyond a small multiple of CPU cores add contention rather than throughput',
          'Each PostgreSQL connection is a process with memory overhead; thousands of mostly idle connections waste resources and slow snapshot computation',
          'A transaction-mode pooler multiplexes many client connections onto few server connections, at the cost of session state (prepared statements, SET, advisory locks)',
          'Measure: active sessions over time, CPU, lock waits, pool wait times',
        ],
      },
    ],
    prerequisites: ['Connection pools', 'Little\'s law', 'Transactions'],
    versions: [],
    references: [
      { title: 'HikariCP wiki: About Pool Sizing', url: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 1, Describing Performance' },
    ],
    hints: ['Use Little\'s law: items in the system equal arrival rate times time in the system.'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'databases-ops-006',
    tags: ['pgbouncer', 'prepared-statements', 'connection-pooling', 'pgjdbc', 'postgresql'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Intermittent errors after putting a pooler in front of PostgreSQL',
    prompt:
      'A Spring Boot service using pgJDBC with default driver settings used to connect directly to PostgreSQL 16. The team put PgBouncer (version 1.21 or later) in front of the database with the configuration shown, to cut the number of server connections. Since then a small share of requests fail with the error below, mostly on the busiest endpoints.\n\nWhat causes the errors, and which change fixes them while keeping transaction pooling?',
    exhibits: [
      {
        id: 'log',
        kind: 'code',
        language: 'plaintext',
        title: 'Application log (excerpt)',
        code: code`
          2026-12-04 10:15:02.118 WARN  [exec-17] o.h.e.j.s.SqlExceptionHelper : SQL Error: 0, SQLState: 26000
          2026-12-04 10:15:02.118 ERROR [exec-17] o.h.e.j.s.SqlExceptionHelper : ERROR: prepared statement "S_7" does not exist
        `,
      },
      {
        id: 'config',
        kind: 'code',
        language: 'properties',
        title: 'pgbouncer.ini (excerpt)',
        code: code`
          pool_mode = transaction
          default_pool_size = 20
          max_prepared_statements = 0
        `,
      },
    ],
    options: [
      {
        id: 'server-side-prepare',
        text: 'The driver uses named server-side prepared statements, which exist only on the server connection that prepared them. Set `max_prepared_statements` above 0.',
        rationale:
          'Correct. Named prepared statements belong to one server session, and transaction pooling assigns a server connection per transaction. With `max_prepared_statements` above 0, PgBouncer tracks protocol-level prepared statements and prepares them on whichever server connection runs the transaction.',
      },
      {
        id: 'discard-all',
        text: 'PgBouncer runs `DISCARD ALL` on the server connection after every transaction, which drops prepared statements. Set `server_reset_query` to an empty string.',
        rationale:
          'In transaction pooling, `server_reset_query` is not run between transactions unless `server_reset_query_always` is enabled. The statement is missing because the transaction runs on a different server connection.',
      },
      {
        id: 'hikari-cache',
        text: 'HikariCP\'s prepared statement cache is too small and evicts statements that the driver still uses. Increase the pool\'s statement cache size.',
        rationale:
          'HikariCP does not cache prepared statements; it leaves that to the driver. The error comes from the server, which does not know the statement name.',
      },
      {
        id: 'plan-cache',
        text: 'PostgreSQL discards prepared statements and their cached plans under memory pressure. Set `plan_cache_mode = force_custom_plan` to keep them.',
        rationale:
          'PostgreSQL does not drop prepared statements on its own; they live until deallocated or the session ends. `plan_cache_mode` only chooses between generic and custom plans for statements that exist.',
      },
      {
        id: 'pool-size',
        text: 'A pool of 20 is too small, so PgBouncer keeps closing server connections that still hold prepared statements. Raise `default_pool_size` to 100.',
        rationale:
          'Closing connections would cause occasional errors too, but the main cause is the routing of consecutive transactions to different server connections, which happens at any pool size.',
      },
    ],
    answer: 'server-side-prepare',
    explanation:
      'pgJDBC sends statements through the extended query protocol. By default (`prepareThreshold = 5`), once the same `PreparedStatement` has been executed five times, the driver switches to a **named server-side prepared statement** (`S_1`, `S_2`, ...) and afterwards only sends "execute S_7 with these parameters". A named prepared statement exists only in the server session where it was created.\n\nIn **transaction pooling**, PgBouncer assigns a server connection to a client for one transaction and gives it back afterwards. The next transaction of the same client may run on another server connection. If the driver then executes `S_7`, that server answers `prepared statement "S_7" does not exist` (SQLSTATE `26000`). The busiest endpoints are hit most, because their statements reach the threshold first.\n\nFixes that keep transaction pooling:\n\n- PgBouncer 1.21 and later can track protocol-level named prepared statements: with `max_prepared_statements` above 0 it renames them internally and prepares them on whichever server connection runs the transaction. SQL-level `PREPARE`/`EXECUTE` is still not supported.\n- Or set `prepareThreshold=0` in the JDBC URL so the driver never uses named server-side statements, giving up their parsing and planning savings.\n\nSession pooling would also remove the error, but it gives up the connection multiplexing that was the reason for adding PgBouncer.',
    productionImplications:
      'Transaction pooling breaks every feature that relies on session state: named prepared statements (unless the pooler tracks them), session-level `SET`, session advisory locks, `LISTEN`, temporary tables and `WITH HOLD` cursors. Before introducing a pooler, inventory those uses, and test under load, because errors like this one appear only after statements cross the prepare threshold and connections are shared. Watch the PgBouncer `SHOW POOLS` and `SHOW STATS` output for client wait time, which shows whether the pool is now the bottleneck.',
    misconceptions: [
      {
        claim: 'A connection pooler is transparent to the application.',
        correction:
          'In transaction mode consecutive transactions of one client may use different server sessions, so session state is not preserved.',
      },
      {
        claim: 'pgJDBC uses server-side prepared statements from the first execution.',
        correction:
          'By default it switches after five executions of the same PreparedStatement object (`prepareThreshold`), which is why such errors appear only for frequently run statements.',
      },
    ],
    modelAnswer:
      'The driver turns a statement into a named server-side prepared statement after five executions, here S_7, and from then on only sends execute by name. That name exists only in the server session where it was prepared. With transaction pooling, the next transaction can land on another server connection, which does not know S_7, hence SQLSTATE twenty-six thousand on the busiest endpoints. Since PgBouncer 1.21 I can set max prepared statements above zero, and PgBouncer prepares the statement on whichever server connection it uses. The alternative is prepare threshold zero in the JDBC URL, which gives up server-side preparation.',
    followUps: [
      {
        prompt: 'Which other features break or change behaviour behind a transaction-mode pooler, and how would you replace each?',
        difficulty: 'intermediate',
        keyPoints: [
          'Session SET commands: use SET LOCAL inside the transaction or role-level settings',
          'Session advisory locks: use transaction-level pg_advisory_xact_lock',
          'LISTEN/NOTIFY and temporary tables: use a direct connection for those components',
          'WITH HOLD cursors and long-lived session state: avoid or use session pooling for that client',
        ],
      },
      {
        prompt: 'After enabling prepared statement tracking, CPU on PostgreSQL drops but memory per server connection rises. Why, and how do you tune it?',
        difficulty: 'advanced',
        keyPoints: [
          'Each server connection keeps up to max_prepared_statements statements prepared, each with its parse tree and possibly cached plans',
          'More distinct statements times more server connections means more memory',
          'Set the value just above the number of frequently used statements; rarely used ones are evicted from the LRU cache',
          'Watch prepared statement counters in PgBouncer and memory on the server',
        ],
      },
    ],
    prerequisites: ['Connection pooling', 'Prepared statements', 'JDBC'],
    versions: [
      { tech: 'PgBouncer', range: '1.21+', note: 'Protocol-level prepared statement tracking with max_prepared_statements was added in 1.21.' },
      { tech: 'pgJDBC', range: '42.x', note: 'prepareThreshold defaults to 5.' },
    ],
    references: [
      { title: 'PgBouncer documentation: Configuration, max_prepared_statements', url: 'https://www.pgbouncer.org/config.html', kind: 'official' },
      { title: 'PgBouncer documentation: Features (pooling modes and their limits)', url: 'https://www.pgbouncer.org/features.html', kind: 'official' },
      { title: 'pgJDBC documentation: Connection parameters (prepareThreshold)', url: 'https://jdbc.postgresql.org/documentation/use/', kind: 'official' },
    ],
    hints: ['Where does a named prepared statement live?', 'In transaction pooling, which server connection does the next transaction use?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-ops-007',
    tags: ['undo', 'snapshot-too-old', 'read-consistency', 'batch-processing', 'oracle'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A nightly export job that fails after 47 minutes',
    prompt:
      'Oracle Database 19c. A nightly PL/SQL job marks about 30 million `payment` rows as exported. Little else runs at night. `UNDO_RETENTION` is 900 seconds and the undo tablespace has a fixed size. The job fails after 47 minutes with the error shown, at a different row each night.\n\nWhy does the job fail, and which change fixes the cause?',
    exhibits: [
      {
        id: 'job',
        kind: 'code',
        language: 'sql',
        title: 'Export job',
        code: code`
          DECLARE
            CURSOR c IS SELECT id FROM payment WHERE status = 'NEW';
            n PLS_INTEGER := 0;
          BEGIN
            FOR r IN c LOOP
              UPDATE payment
                 SET status = 'EXPORTED', exported_at = SYSTIMESTAMP
               WHERE id = r.id;
              n := n + 1;
              IF MOD(n, 1000) = 0 THEN
                COMMIT;
              END IF;
            END LOOP;
            COMMIT;
          END;
        `,
      },
      {
        id: 'error',
        kind: 'code',
        language: 'plaintext',
        title: 'Error',
        code: code`
          ORA-01555: snapshot too old: rollback segment number 14 with name "_SYSSMU14_2876116337$" too small
          ORA-06512: at line 5
        `,
      },
    ],
    options: [
      {
        id: 'fetch-across-commit',
        text: 'The open cursor needs undo for blocks the job itself changes, and each commit lets that undo be overwritten. Process key-range batches, each with a new query.',
        rationale:
          'Correct. The cursor\'s read-consistent view needs undo for every block changed since it opened, including changes made by the job itself. Committing frees that undo for reuse, and with a fixed-size undo tablespace it is overwritten before the cursor reaches those blocks.',
      },
      {
        id: 'commit-more',
        text: 'Each transaction of 1,000 updates holds too much undo at once. Commit every 100 rows so that undo is released sooner and fits the tablespace.',
        rationale:
          'Committing more often makes the problem worse: undo becomes reusable sooner, while the long-running cursor still needs it. The failing query is the cursor, not the updates.',
      },
      {
        id: 'redo',
        text: 'The online redo logs are too small for the volume of updates, so old block versions are lost. Add larger redo log groups.',
        rationale:
          'Undersized redo logs cause frequent log switches and checkpoint waits, not ORA-01555. Read consistency is built from undo, not from redo.',
      },
      {
        id: 'temp',
        text: 'The cursor\'s result set of 30 million ids does not fit in the temporary tablespace. Enlarge the temporary tablespace.',
        rationale:
          'A cursor that runs out of temporary space fails with ORA-01652 (unable to extend temp segment). This query needs no sort, and the error names an undo segment.',
      },
      {
        id: 'index',
        text: 'The cursor scans the whole table and runs too long. An index on `status` would let it finish before the undo it needs is reused.',
        rationale:
          'Wherever the rows are found, each block the job changed after the cursor opened still has to be reconstructed from undo when the cursor reaches it. Speed alone does not remove the self-inflicted dependency.',
      },
    ],
    answer: 'fetch-across-commit',
    explanation:
      'Oracle queries are **read consistent**: a cursor returns data as of the moment it was opened. When it reads a block that was changed after that moment, Oracle rebuilds the old version of the block from **undo**. Undo of committed transactions is kept only as long as space and `UNDO_RETENTION` allow; undo segments are reused in a circular way.\n\nThis job is the classic "fetch across commit":\n\n1. The cursor opens at time T and starts reading `payment`.\n2. The loop updates rows in blocks that the cursor will read again later (the cursor fetches row by row, and many rows share blocks), and the updates generate undo.\n3. Every 1,000 rows the job commits, so that undo belongs to committed transactions and may be overwritten.\n4. Minutes later, the cursor reaches a block the job changed earlier. To show it as of time T it needs the undo, which has been reused: ORA-01555.\n\nThe job is both the reader and the writer that destroys the reader\'s undo, so it fails at a different row each night, depending on how undo was reused.\n\nThe structural fix is to stop holding one cursor open across commits: process in batches where each batch is a fresh, short query, for example `UPDATE payment SET ... WHERE status = \'NEW\' AND id BETWEEN :lo AND :hi` per key range, or a single set-based `UPDATE` if undo can hold it. Making undo large enough and setting `UNDO_RETENTION` above the job duration (with autoextend or `RETENTION GUARANTEE`) also avoids the error, but it costs undo space and still leaves a fragile design.',
    productionImplications:
      'Row-by-row loops with periodic commits are common in batch jobs ported from other databases or written for "smaller transactions". In Oracle they combine the worst of both: slow per-row processing and a long-running cursor that depends on undo the job itself releases. Prefer set-based statements per key range, keep queries shorter than the undo retention you can guarantee, and monitor `V$UNDOSTAT` (for example `MAXQUERYLEN` and the count of snapshot-too-old errors) to size undo for the longest legitimate query.',
    misconceptions: [
      {
        claim: 'Committing more often prevents ORA-01555.',
        correction:
          'Frequent commits inside an open cursor loop make undo reusable sooner and cause ORA-01555. They protect the writer, not the long-running reader.',
      },
      {
        claim: 'ORA-01555 is caused by other sessions\' activity.',
        correction:
          'It is caused by any change to blocks the query needs, including changes made by the same session, combined with undo that is no longer available.',
      },
    ],
    modelAnswer:
      'The cursor is read consistent as of the moment it opened. The job then updates rows in blocks the cursor will read later, and commits every thousand rows, which makes that undo reusable. With a fixed undo tablespace, the undo is overwritten before the cursor gets to those blocks, so Oracle cannot rebuild the old version and raises snapshot too old. It is fetch across commit: the job destroys the undo its own cursor needs. I would rewrite it as set-based updates per key range, each a fresh short query, or one update if undo allows. Sizing undo and retention above the job\'s runtime would also work, but it treats the symptom.',
    followUps: [
      {
        prompt: 'Rewrite the job so that it is restartable after a failure and generates bounded undo per transaction.',
        difficulty: 'advanced',
        keyPoints: [
          'Loop over id ranges or chunks (DBMS_PARALLEL_EXECUTE can create them), one UPDATE ... WHERE status = \'NEW\' AND id BETWEEN :lo AND :hi per chunk, commit per chunk',
          'Each chunk is a fresh statement, so no query outlives the undo it needs',
          'Restartable because the status predicate skips rows already exported',
          'Bounded undo per transaction through the chunk size',
        ],
      },
      {
        prompt: 'How would the same job behave in PostgreSQL, and what operational problem would it cause there instead?',
        difficulty: 'expert',
        keyPoints: [
          'PostgreSQL keeps old row versions in the table, so the cursor never loses them and no snapshot-too-old error occurs',
          'A cursor held across commits needs a WITH HOLD cursor or must stay inside one transaction; either way a long-lived snapshot holds back the xmin horizon',
          'Every update creates a dead tuple that VACUUM cannot remove while the snapshot exists, so the table and its indexes bloat',
          'The same chunked, set-based rewrite is the right design on both databases',
        ],
      },
    ],
    prerequisites: ['Oracle read consistency', 'Undo segments', 'Cursors'],
    versions: [{ tech: 'Oracle Database', range: '19c and later', note: 'Automatic undo management.' }],
    references: [
      { title: 'Oracle Database 19c Administrator\'s Guide: Managing Undo', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/admin/managing-undo.html', kind: 'official' },
      { title: 'Oracle Database 19c Concepts: Data Concurrency and Consistency', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html', kind: 'official' },
      { title: 'Expert Oracle Database Architecture (Kyte, Kuhn)', kind: 'book', locator: 'Chapter 9, Redo and Undo: ORA-01555: Snapshot Too Old Error' },
    ],
    hints: ['Which statement in the job is the long-running reader?', 'What does a commit do to the undo of the rows the job has just updated?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-ops-008',
    tags: ['hot-updates', 'fillfactor', 'mvcc', 'indexes', 'page-pruning', 'postgresql'],
    difficulty: 'expert',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Which updates can avoid touching the indexes',
    prompt:
      'PostgreSQL 16. The update-heavy table `session_state(id, user_id, last_seen_at, flags, created_at, payload)` has these indexes: the primary key on `id`; `(user_id) INCLUDE (last_seen_at)`; a partial index on `(user_id) WHERE flags > 0`; and a BRIN index on `created_at`. No index references `payload`.\n\nWhich statements about heap-only tuple (HOT) updates on this table are correct? Select all that apply.',
    options: [
      {
        id: 'include',
        text: 'Updating only `last_seen_at` can be a HOT update, because columns listed in `INCLUDE` are not index keys.',
        rationale:
          'Wrong. Included columns are stored in the index entries, so a changed value needs a new index entry. Any column referenced by a non-summarizing index blocks HOT, whether as key, included column or predicate.',
      },
      {
        id: 'predicate',
        text: 'Updating only `flags` can be a HOT update, because `flags` appears only in the partial index\'s `WHERE` clause.',
        rationale:
          'Wrong. A change to `flags` can move the row into or out of the partial index, so columns used in index predicates count as referenced and prevent HOT.',
      },
      {
        id: 'brin',
        text: 'Updating only `created_at` can be a HOT update, because BRIN is a summarizing index.',
        rationale:
          'Correct. Since PostgreSQL 16, columns referenced only by summarizing indexes (BRIN in core) do not prevent HOT. The BRIN summary may still need updating.',
      },
      {
        id: 'same-value',
        text: '`UPDATE session_state SET user_id = user_id, payload = $1 WHERE id = $2` can be a HOT update.',
        rationale:
          'Correct. PostgreSQL compares the old and new values of indexed columns; it does not look at which columns the `SET` list mentions. An indexed column set to its current value does not block HOT.',
      },
      {
        id: 'always',
        text: 'An update that changes only `payload` is always a HOT update, because no index references `payload`.',
        rationale:
          'Wrong. HOT also requires room for the new row version on the same heap page. If the page is full, the new version goes to another page and all indexes get new entries.',
      },
      {
        id: 'pruning',
        text: 'Dead versions in HOT chains can be removed by ordinary queries that access the page, without waiting for VACUUM.',
        rationale:
          'Correct. Page pruning runs opportunistically when a page is accessed and is nearly full, and removes dead HOT versions, reclaiming space for later HOT updates.',
      },
    ],
    answer: ['brin', 'same-value', 'pruning'],
    explanation:
      'Normally an `UPDATE` in PostgreSQL writes a new row version, possibly on another page, and inserts a new entry into **every** index of the table, even indexes whose columns did not change. A **HOT update** avoids that. It is possible when:\n\n1. the update does not modify any column referenced by the table\'s indexes, not counting summarizing indexes (BRIN), and\n2. the new version fits on the same heap page as the old one.\n\nThe new version is then chained from the old one inside the page, and existing index entries keep pointing to the head of the chain.\n\n"Referenced" includes key columns, `INCLUDE` columns, columns in index expressions and columns in partial-index predicates. So on this table updates of `last_seen_at` or `flags` are never HOT, while `payload` and `created_at` updates can be. The check compares values: setting an indexed column to the value it already has does not block HOT.\n\nDead versions in a HOT chain can be cleaned up by **page pruning**, which any backend may do when it accesses the page, so update-heavy tables with HOT do not depend on VACUUM to reuse space within a page.\n\nTo raise the HOT ratio: keep frequently updated columns out of indexes (here, reconsider including `last_seen_at`), and leave free space on each page with a lower `fillfactor` (for example 80 to 90) so the new version fits.',
    productionImplications:
      'Track `n_tup_hot_upd` against `n_tup_upd` in `pg_stat_user_tables` for update-heavy tables. A low HOT ratio means every update writes into every index, which multiplies WAL, I/O and index bloat. Adding a frequently updated column to an index (as a key, `INCLUDE` column or partial predicate) to speed up one query can silently turn all updates of that column into non-HOT updates. Lowering `fillfactor` costs some table size and affects only pages written afterwards, so it takes effect gradually or after a rewrite.',
    misconceptions: [
      {
        claim: 'INCLUDE columns are free to add because they are not part of the index key.',
        correction:
          'They are stored in the index and count as referenced columns, so updating them prevents HOT and requires new index entries.',
      },
      {
        claim: 'If an update does not change any indexed column, it is a HOT update.',
        correction:
          'It also needs free space on the same page. Without it, the update is a normal one that inserts into every index.',
      },
    ],
    modelAnswer:
      'HOT needs two things: no change to any column referenced by a non-summarizing index, and room on the same page. Referenced includes include-list columns and partial-index predicate columns, so last seen at and flags block HOT. Since version sixteen, BRIN is summarizing and does not block it, so created at updates can be HOT. The check is on values, so setting user id to itself is fine. Payload-only updates are not always HOT, because the page may be full; that is what a lower fillfactor addresses. And yes, dead HOT versions are pruned during normal page access, without vacuum.',
    followUps: [
      {
        prompt: 'The HOT ratio of `session_state` is 4%. Walk through how you would raise it and how you would verify the effect.',
        difficulty: 'expert',
        keyPoints: [
          'Identify which updated columns are referenced by indexes; remove last_seen_at from the INCLUDE list if the query can live without it',
          'Lower fillfactor so new versions fit on the same page; it applies to newly written pages, so a rewrite (pg_repack or VACUUM FULL) applies it at once',
          'Measure n_tup_hot_upd / n_tup_upd before and after, and watch WAL volume and index growth',
          'Weigh the read benefit of each index against the write cost it now imposes',
        ],
      },
      {
        prompt: 'Why does a non-HOT update cost more than one extra index write, even for indexes on columns that did not change?',
        difficulty: 'expert',
        keyPoints: [
          'Index entries point to physical row locations, so a version on a new location needs a new entry in every index',
          'Each index insert generates WAL and can split pages',
          'Old entries remain until VACUUM removes them, so all indexes bloat',
          'Index-only scans suffer because changed pages lose their all-visible bit',
        ],
      },
    ],
    prerequisites: ['MVCC and row versions', 'B-tree and BRIN indexes', 'VACUUM'],
    versions: [
      { tech: 'PostgreSQL', range: '16+', note: 'Columns referenced only by summarizing (BRIN) indexes stopped blocking HOT updates in 16.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Heap-Only Tuples (HOT)', url: 'https://www.postgresql.org/docs/current/storage-hot.html', kind: 'official' },
      { title: 'PostgreSQL 16 release notes', url: 'https://www.postgresql.org/docs/16/release-16.html', kind: 'official' },
      { title: 'PostgreSQL documentation: CREATE TABLE, Storage Parameters (fillfactor)', url: 'https://www.postgresql.org/docs/current/sql-createtable.html', kind: 'official' },
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: 'c8b7ab2b116c6f2d', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against PostgreSQL current documentation, section 66.7 Heap-Only Tuples (HOT conditions, pruning, BRIN).' },
  },
  {
    id: 'databases-ops-009',
    tags: ['mvcc', 'row-versions', 'vacuum', 'undo', 'snapshot', 'oracle', 'postgresql'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Where old row versions live in PostgreSQL and Oracle',
    prompt:
      'Both PostgreSQL 16 and Oracle Database 19c let a reader see a consistent snapshot while writers change the same rows. Which of the following statements are **correct**? Select all that apply.',
    options: [
      {
        id: 'pg-table',
        text: 'In PostgreSQL, an `UPDATE` does not remove the old version of the row; it stays in the table until `VACUUM` reclaims it once no transaction can still see it.',
        rationale:
          'Correct. The row version must not be deleted while it is still potentially visible to other transactions. Once no transaction is interested in it, `VACUUM` marks its space for reuse.',
      },
      {
        id: 'oracle-undo',
        text: 'In Oracle, old versions are kept in undo segments, and a query rebuilds an older copy of a block by applying undo data to a copy of the current block.',
        rationale:
          'Correct. Oracle achieves read consistency through undo data: it copies the current block into a buffer and rolls the changes back to the point in time the query started.',
      },
      {
        id: 'snapshot-point',
        text: 'A snapshot is a point in time. A reader sees the changes of transactions that had committed at that point and none made later, so an uncommitted change is not visible.',
        rationale:
          'Correct. Oracle describes this point as an SCN, and a query only sees data committed with respect to it. In PostgreSQL each statement (or, at higher levels, each transaction) sees the database as it was at its snapshot.',
      },
      {
        id: 'pg-undo',
        text: 'PostgreSQL copies the old row into a separate undo area and overwrites the row in the table, so `VACUUM` is needed only to shrink the undo area.',
        rationale:
          'Wrong. That describes the Oracle design. PostgreSQL leaves the old version in the table next to the new one, and `VACUUM` reclaims dead row versions in tables and indexes.',
      },
      {
        id: 'oracle-heap',
        text: 'In Oracle, old versions stay in the table until a background purge removes them, which is why Oracle needs a `VACUUM` equivalent.',
        rationale:
          'Wrong. Oracle keeps the old values in undo segments, and a query rebuilds an older copy of a block from them. Its operational limit is how long undo is retained, not dead rows in the table.',
      },
      {
        id: 'copy',
        text: 'A snapshot is a full copy of the data made when the transaction starts, which is why long transactions consume a lot of disk space in both databases.',
        rationale:
          'Wrong. Nothing is copied up front. A snapshot only fixes a point in time. PostgreSQL keeps old row versions while some snapshot may still need them; Oracle keeps undo for roughly the retention period and may overwrite it, which is how a long query ends in snapshot too old.',
      },
    ],
    answer: ['pg-table', 'oracle-undo', 'snapshot-point'],
    explanation:
      'Under MVCC a writer does not overwrite what a reader may still need, so a **second version** of the data has to live somewhere. The two databases put it in different places:\n\n- **PostgreSQL** writes the new version of the row into the table and leaves the old one there. The old version stays because it may still be visible to another transaction. When no transaction can see it any more, `VACUUM` removes dead row versions from tables and indexes and marks their space for reuse.\n- **Oracle** writes the old values of changed data to **undo segments**. A reader that needs an older state copies the current block and applies undo to rebuild a consistent copy.\n\n**Visibility** is decided by the snapshot, which is a point in time: the reader sees what had committed at that point and ignores later or uncommitted changes. At `READ COMMITTED` the point is the start of each statement; at `SERIALIZABLE` in Oracle, and at `REPEATABLE READ` in PostgreSQL, it is the start of the transaction\'s first query (the first statement that is not a transaction-control command).\n\nEach design has its own price. PostgreSQL tables and indexes grow with dead row versions until `VACUUM` catches up. Oracle can run out of undo history for a long query, which then fails with a `snapshot too old` error.',
    productionImplications:
      'In PostgreSQL, watch for long-running transactions and abandoned sessions that keep old snapshots alive: because a row version must not be deleted while it may still be visible to a transaction, they can stop `VACUUM` from reclaiming row versions, and tables bloat. In Oracle, size undo retention for the longest query you run, or long reports fail with snapshot too old. The same symptom, a slow report next to heavy writes, therefore has a different cause and a different fix in each database.',
    misconceptions: [
      {
        claim: 'PostgreSQL keeps old row versions in an undo log, like Oracle.',
        correction:
          'PostgreSQL keeps them in the table itself, and VACUUM removes them. Oracle keeps them in undo segments.',
      },
      {
        claim: 'A snapshot is a copy of the data.',
        correction:
          'A snapshot is a point in time that decides which versions a reader may see. The versions already exist because writers did not overwrite them.',
      },
    ],
    modelAnswer:
      'MVCC needs old versions to live somewhere. PostgreSQL leaves the old row version in the table when you update, and VACUUM reclaims it once no snapshot can still see it, so long transactions cause bloat. Oracle updates the block in place and puts the old values in undo segments; a reader rebuilds an older copy of the block from undo, so a long query can hit snapshot too old if undo was overwritten. The snapshot itself is just a point in time: the reader sees what had committed by then and nothing newer, per statement at read committed and per transaction at the stricter levels.',
    followUps: [
      {
        prompt:
          'A nightly report on PostgreSQL makes a heavily updated table grow. Explain the mechanism and name a fix.',
        difficulty: 'intermediate',
        keyPoints: [
          'The report keeps an old snapshot, so VACUUM cannot remove row versions that the snapshot might still need',
          'Dead versions accumulate in the table and its indexes',
          'Shorten the transaction, split the report, or run it elsewhere; monitor the age of the oldest open transaction',
        ],
      },
    ],
    prerequisites: ['MVCC basics', 'READ COMMITTED and REPEATABLE READ'],
    versions: [
      { tech: 'PostgreSQL', range: 'all supported versions' },
      { tech: 'Oracle Database', range: '19c', note: 'Read consistency through undo data.' },
    ],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Routine Vacuuming, Recovering Disk Space',
        url: 'https://www.postgresql.org/docs/16/routine-vacuuming.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Concurrency Control, Introduction',
        url: 'https://www.postgresql.org/docs/16/mvcc-intro.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Transaction Isolation, Repeatable Read Isolation Level',
        url: 'https://www.postgresql.org/docs/16/transaction-iso.html',
        kind: 'official',
      },
      {
        title: 'Oracle Database 19c Concepts: Data Concurrency and Consistency',
        url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'c6d2832f211c90e6',
      limitations:
        'Checked against the PostgreSQL 16 pages on routine vacuuming, MVCC and transaction isolation, and the Oracle Database 19c Concepts chapter on data concurrency and consistency. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-ops-010',
    tags: ['failover', 'promotion', 'asynchronous-replication', 'split-brain', 'fencing', 'rpo', 'postgresql'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'What the application sees when an asynchronous standby is promoted',
    prompt:
      'A payments service writes to a PostgreSQL 17 primary with one streaming standby. `pg_stat_replication` shows `sync_state = async`; `synchronous_commit` is `on` and `synchronous_standby_names` is empty. At 14:02 the primary\'s host loses network connectivity to the standby and to the monitoring system, but some application instances in the same rack can still reach it. The failover tooling promotes the standby at 14:03 and moves the service\'s DNS name to it.\n\nDescribe what can happen to commits acknowledged shortly before 14:02 and between 14:02 and 14:03, what the application instances will observe, and what must be in place so that the old primary cannot keep accepting writes. How do you bring the old primary back?',
    rubric: [
      { id: 'async', text: 'Recognises that with synchronous_standby_names empty, synchronous_commit = on waits only for the local WAL flush, so replication is asynchronous', weight: 2, level: 'must' },
      { id: 'loss', text: 'Explains that commits acknowledged by the old primary but not yet received by the standby are missing from the new primary after promotion, including everything written to the old primary after 14:02; they survive only on the old primary and must be reconciled by hand', weight: 3, level: 'must' },
      { id: 'split-brain', text: 'Identifies split brain: instances that still reach the old primary keep writing to it, so two diverging histories exist (for example the same key with different rows)', weight: 3, level: 'must' },
      { id: 'fence', text: 'Requires fencing the old primary before or as part of promotion (power off or isolate it, revoke its network path, or make it refuse writes), and not relying only on DNS, which clients cache', weight: 3, level: 'must' },
      { id: 'clients', text: 'Describes what clients see: broken connections and errors, pools that must reconnect, transactions in flight whose outcome is unknown and must be checked or retried idempotently', weight: 2, level: 'senior' },
      { id: 'rejoin', text: 'Brings the old primary back as a standby on the new timeline with pg_rewind (which needs wal_log_hints or data checksums configured beforehand) or a new base backup, after extracting its divergent transactions for reconciliation', weight: 2, level: 'senior' },
      { id: 'tradeoff', text: 'Weighs synchronous replication (a standby named in synchronous_standby_names, possibly with a quorum, with synchronous_commit on or remote_apply and promotion of a standby that has the commit) against latency and availability if the standby is down, and states the RPO of each choice', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Claims synchronous_commit = on guarantees the standby has the commit',
      'Says no data is lost because the standby streams continuously',
      'Treats a DNS change as sufficient to stop writes to the old primary',
    ],
    explanation:
      '**The replication is asynchronous.** With `synchronous_standby_names` empty, no standby is synchronous; `synchronous_commit = on` then only waits for the primary\'s own WAL flush. A commit is acknowledged before the standby has it.\n\n**Before 14:02.** Commits acknowledged in the last moments before the link failed may not have reached the standby. Usually that is under a second of work, but it is not zero.\n\n**Between 14:02 and 14:03.** The old primary keeps accepting writes from the instances that still reach it. None of it reaches the standby. After promotion, the new primary starts a new timeline without those transactions. They were acknowledged to users and are missing from the database the service now uses; they exist only on the old primary.\n\n**After 14:03: split brain.** Unless the old primary is fenced, the instances in its rack keep writing to it (their connections are open and DNS answers are cached), while others write to the new primary. A local reproduction showed exactly this: after promotion both servers accepted an insert of the same key with different contents, and the row committed on the old primary during the partition was missing on the new one.\n\n**Fencing.** Promotion must be paired with making the old primary unable to serve writes: power it off or isolate it through the infrastructure (STONITH), remove its network path, or have the failover manager make it demote itself when it loses its lease. A DNS switch alone is not fencing.\n\n**Clients.** Connections break; pools must detect and reconnect; transactions in flight at the moment of failure have an unknown outcome, so retries must be idempotent and some outcomes must be checked against the new primary.\n\n**Rejoin.** The old primary has diverged from the new timeline. Extract its extra transactions for reconciliation (for payments, this is a business process), then resynchronise it with `pg_rewind` (possible only if it ran with `wal_log_hints = on` or data checksums, both off by default in PostgreSQL 17) or a new base backup and attach it as a standby.\n\n**The trade-off.** A synchronous standby (named in `synchronous_standby_names`, or a quorum `ANY 1 (...)` over several) makes acknowledged commits survive the loss of the primary, provided `synchronous_commit` is `on` or `remote_apply` for those transactions and the failover promotes a standby that has them, at the cost of a network round trip per commit and of blocked commits when no synchronous standby is available.',
    productionImplications:
      'Most managed PostgreSQL services and failover managers (for example Patroni) handle fencing and leader leases, but their RPO still depends on the replication mode you chose. Write the RPO down per database, test failover regularly, and make writes idempotent so that clients can retry safely after a failover.',
    misconceptions: [
      {
        claim: 'synchronous_commit = on means the standby has the data.',
        correction: 'Only if a synchronous standby is configured. With synchronous_standby_names empty it waits for the local flush only.',
      },
      {
        claim: 'Pointing DNS at the new primary stops writes to the old one.',
        correction: 'Clients with open connections or cached answers keep using the old primary until it is fenced.',
      },
    ],
    modelAnswer:
      'First, this setup is asynchronous. With no synchronous standby names, synchronous commit on only waits for the primary\'s own disk, so a commit is acknowledged before the standby has it.\n\nCommits acknowledged just before 14:02 may never have reached the standby, and everything written to the old primary between 14:02 and the promotion certainly did not. After promotion the new primary is on a new timeline without those transactions, although users were told they succeeded.\n\nWorse, the instances in the same rack can still reach the old primary, they have open connections and cached DNS, so they keep writing there. Now two primaries accept writes and the histories diverge. To prevent that, failover has to fence the old primary: power it off or cut it off through the infrastructure, or use a failover manager whose leader lease makes it demote itself. Changing DNS is not fencing.\n\nThe application sees dropped connections and errors, the pool reconnects, and transactions in flight have an unknown outcome, so retries must be idempotent and some need checking.\n\nTo bring the old primary back, I extract its divergent transactions for reconciliation, which for payments is a business process, then resynchronise it with pg rewind, if it was set up for that with wal log hints or checksums, or a new base backup, and attach it as a standby. If losing acknowledged payments is unacceptable, I would configure a synchronous standby or a quorum of two, and accept the extra commit latency and the risk that commits block when no synchronous standby is available.',
    followUps: [
      {
        prompt: 'The team proposes to fix the loss window by setting synchronous_standby_names to the only standby. What new failure mode does that introduce, and how is it usually handled?',
        difficulty: 'advanced',
        keyPoints: [
          'If the only synchronous standby is down or slow, commits on the primary wait, so a standby failure becomes a write outage',
          'Use at least two standbys with a quorum such as ANY 1 (s1, s2), so one can fail',
          'Commit latency now includes a network round trip to the standby',
          'Decide per workload: synchronous_commit can be lowered per transaction for data that can be lost',
        ],
        modelAnswer:
          'With a single synchronous standby, every commit waits for it, so when that standby is down or slow, writes on the primary hang: we traded data loss for an availability problem. The usual answer is two standbys with a quorum of one, so either can fail, and accepting the extra round trip on every commit. For data that may be lost, synchronous commit can be lowered per transaction.',
      },
    ],
    prerequisites: ['Leader-follower replication', 'PostgreSQL write-ahead log'],
    references: [
      { title: 'PostgreSQL documentation: Failover', url: 'https://www.postgresql.org/docs/17/warm-standby-failover.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Synchronous Replication', url: 'https://www.postgresql.org/docs/17/warm-standby.html#SYNCHRONOUS-REPLICATION', kind: 'official' },
      { title: 'PostgreSQL documentation: Write Ahead Log settings (synchronous_commit)', url: 'https://www.postgresql.org/docs/17/runtime-config-wal.html', kind: 'official' },
      { title: 'PostgreSQL documentation: pg_rewind', url: 'https://www.postgresql.org/docs/17/app-pgrewind.html', kind: 'official' },
    ],
    versions: [{ tech: 'PostgreSQL', range: '12+', note: 'pg_promote() exists from 12. The loss and split-brain behaviour was reproduced on 17.2 (docs/verification/part7/failover-and-fk.md).' }],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims', 'versions'],
      limitations: 'Checked by an independent model against the PostgreSQL 17 documentation on standby servers, failover, synchronous_commit and pg_rewind; consistent with the local failover reproduction. No human expert review.',
      fingerprint: 'd0e27c0821266d5c',
    },
  },
  {
    id: 'databases-ops-011',
    tags: ['rpo', 'asynchronous-replication', 'replication-lag', 'estimation'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Acknowledged commits at risk with an asynchronous standby',
    prompt:
      'A primary commits **900 transactions per second** at peak. Its only standby is asynchronous. Monitoring shows that, at peak, the standby has received WAL up to a point that is at most **1.8 seconds** behind the primary\'s latest commit.\n\nIf the primary is lost at peak and the standby is promoted, at most how many transactions that clients saw as committed can be missing? Assume commits are spread evenly and the standby is promoted with everything it has received.',
    unit: 'transactions',
    expected: 1620,
    fullWithinPct: 5,
    partialWithinFactor: 1.25,
    explanation:
      'Everything committed in the last 1.8 seconds may be missing: 900 × 1.8 = **1,620** transactions.\n\nThe recovery point objective for this setup at peak is the 1.8-second window; 1,620 is the number of acknowledged commits in it. In PostgreSQL, `write_lag` or `flush_lag` in `pg_stat_replication` approximate the received lag. Three remarks:\n\n- The window is the lag of the WAL **received** by the standby, not the replay lag. On promotion, the standby first replays everything it has received, so replay lag affects recovery time, not data loss.\n- Lag is not constant. It grows with write bursts, large transactions, network problems and a slow standby, so the RPO must be stated for the worst observed lag, not the average.\n- With a synchronous standby, the RPO becomes zero for transactions committed with `synchronous_commit` `on` or `remote_apply`, if the promoted standby is one that confirmed them, at the cost of commit latency.',
    productionImplications:
      'Turn the replication mode into a number the business can judge: "at peak we may lose about 1,600 acknowledged payments if the primary fails" is a decision, "replication is async" is not. Alert on receive lag, and reconcile with upstream systems after any failover.',
    modelAnswer:
      'Up to 900 times 1.8, so about 1,620 transactions: everything committed in the window the standby had not yet received. Replay lag does not add to it, because promotion replays what was received first. I would state it for the worst lag we observe, since bursts make it larger.',
    misconceptions: [
      {
        claim: 'Replay lag is the amount of data that would be lost.',
        correction: 'Promotion replays everything already received. What is lost is what the standby had not received.',
      },
    ],
    followUps: [
      {
        prompt: 'Why is the average lag the wrong number to quote as the RPO?',
        difficulty: 'intermediate',
        keyPoints: [
          'Failures are not timed to the average: lag peaks during bursts and incidents, which is when failures are likely',
          'Quote the worst observed lag, or a high percentile with the period it covers',
        ],
        modelAnswer:
          'Because the loss depends on the lag at the moment of failure, and lag peaks during bursts, large transactions and network trouble, which are also when failures happen. I would quote the worst lag we observe over a representative period.',
      },
    ],
    prerequisites: ['Asynchronous replication'],
    versions: [{ tech: 'PostgreSQL', range: '10+', note: 'write_lag, flush_lag and replay_lag in pg_stat_replication exist from 10.' }],
    references: [
      { title: 'PostgreSQL documentation: Log-Shipping Standby Servers (asynchronous replication and data loss)', url: 'https://www.postgresql.org/docs/17/warm-standby.html', kind: 'official' },
      { title: 'PostgreSQL documentation: pg_stat_replication (write_lag, flush_lag, replay_lag)', url: 'https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-PG-STAT-REPLICATION-VIEW', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims', 'versions'],
      limitations: 'Arithmetic and tolerance recomputed by an independent model; lag columns checked against the PostgreSQL 17 monitoring documentation. No human expert review.',
      fingerprint: '4d8d5c4f41261461',
    },
  },
  {
    id: 'databases-ops-012',
    tags: ['failover', 'asynchronous-replication', 'promotion', 'rpo', 'idempotency', 'postgresql'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'What clients saw across an asynchronous failover',
    prompt:
      'An order service writes to a PostgreSQL 17 primary with one asynchronous standby. The PostgreSQL server process on the primary crashes at 09:13:59.4 and does not restart. The standby\'s last received WAL corresponds to commits up to about 09:13:58.8; it is promoted at 09:14:20 and the service reconnects to it.\n\nThe next morning a customer shows an order confirmation sent at 09:13:59.1. The order is not in the database. The application log is shown.\n\nWhich statement correctly describes what happened and what follows from it?',
    exhibits: [
      {
        id: 'log',
        kind: 'code',
        language: 'plaintext',
        title: 'Order service log (excerpt)',
        code: code`
          09:13:59.103 INFO  order 88412 committed, confirmation sent
          09:13:59.388 INFO  order 88413 committed, confirmation sent
          09:13:59.402 ERROR order 88414 commit failed: An I/O error occurred while sending to the backend
          09:13:59.405 ERROR order 88415 insert failed: Connection refused
          09:14:20.911 INFO  connection pool reconnected to db-standby-1 (now primary)
        `,
      },
    ],
    options: [
      {
        id: 'window-and-unknown',
        text: 'Orders 88412 and 88413 were acknowledged but never reached the standby, so they are missing after promotion. Order 88414 may or may not have committed, so a retry needs an idempotency key and a reconciliation check.',
        rationale:
          'Correct. With asynchronous replication a commit is acknowledged before the standby has it, so the commits in the last ~0.6 s are missing after promotion. A failure during COMMIT leaves the outcome unknown: the commit may have succeeded before the connection broke.',
      },
      {
        id: 'promotion-replays',
        text: 'Promotion replays the old primary\'s remaining WAL, so no acknowledged commit is lost. The missing order points to a bug in the service that sent a confirmation for an order it never wrote.',
        rationale:
          'Promotion replays only the WAL the standby has (received or archived). WAL the standby never received is not available to it.',
      },
      {
        id: 'only-in-flight',
        text: 'Only transactions in flight at the crash, such as 88414 and 88415, are lost; acknowledged commits are durable because synchronous_commit is on by default.',
        rationale:
          'synchronous_commit = on without a synchronous standby named in synchronous_standby_names waits only for the local WAL flush. The standby can still be behind.',
      },
      {
        id: 'replay-lag',
        text: 'What is missing is decided by the standby\'s replay lag. If replay had caught up before promotion, nothing acknowledged would be missing, so the team should alert on replay lag.',
        rationale:
          'Replay lag affects how long promotion takes, not what is lost. What is missing is what the standby had not received.',
      },
      {
        id: 'safe-retry',
        text: 'Order 88414 certainly rolled back because the client saw an error, so the service can retry it without any check.',
        rationale:
          'An error during COMMIT does not tell the client whether the commit happened on the old primary. The new primary certainly lacks it, so a blind retry succeeds there, but it creates a duplicate once the old primary\'s transactions are reconciled if the original commit had succeeded.',
      },
    ],
    answer: 'window-and-unknown',
    explanation:
      'With an asynchronous standby, the primary acknowledges a commit after flushing its own WAL; the standby receives it a little later. When the primary is lost, everything it acknowledged but had not yet sent is missing from the standby. Here that is the window from about 09:13:58.8 to the crash, which contains orders 88412 and 88413. They were confirmed to customers and are not in the database the service now uses; they exist only on the old primary\'s disk, if it can be recovered, and otherwise must be rebuilt from upstream records such as payment or e-mail logs.\n\nRequests in flight at the crash fall into two groups. Order 88415 failed before reaching the database, so it was not committed. Order 88414 failed during COMMIT: the client cannot know whether the old primary committed it before the connection broke. It was sent after the standby\'s last received WAL, so it is certainly absent from the new primary; the question is whether it also exists on the old one. A retry against the new primary will succeed, and if the original commit had succeeded, reconciling the old primary\'s transactions later produces a duplicate. That ambiguity exists in any database failure, and the safe handling is an idempotency key on the retry plus a check during reconciliation.\n\nOnly a synchronous standby (with synchronous_commit on or remote_apply, and promotion of a standby that has the commit) removes the loss window, at the cost of commit latency.',
    productionImplications:
      'After every asynchronous failover, run a reconciliation for the loss window: compare the new primary with upstream evidence (payments, messages sent, logs) for the minutes before the failure. Design writes that may be retried after an ambiguous error to be idempotent.',
    modelAnswer:
      'The orders confirmed in the last ~0.6 s before the crash were committed on the old primary but never reached the standby, so they are missing after promotion and must be recovered from the old primary or upstream records. The order whose COMMIT failed has an unknown outcome, so it needs an idempotent retry and a reconciliation check.',
    misconceptions: [
      {
        claim: 'A client error during COMMIT means the transaction rolled back.',
        correction: 'The commit may have completed before the connection broke; the outcome is unknown to the client.',
      },
      {
        claim: 'Promotion recovers everything the old primary wrote.',
        correction: 'Promotion replays only the WAL the standby has; anything it had not received is missing.',
      },
    ],
    followUps: [
      {
        prompt: 'How would you find which orders fall into the loss window?',
        difficulty: 'advanced',
        keyPoints: [
          'Bound the window from the last WAL the standby received (or its replication lag before the crash) and the crash time',
          'Compare upstream evidence for that window, such as payment records, messages and confirmation logs, with the new primary',
          'If the old primary\'s disk is readable, extract its transactions after the divergence point',
        ],
        modelAnswer:
          'I would bound the window by the standby\'s last received position and the crash time, then compare upstream records for that period, such as payment confirmations and sent e-mails, with the new primary. If the old primary\'s data can be started read-only, I would extract the transactions it has beyond the point where the timelines diverged.',
      },
    ],
    prerequisites: ['Asynchronous replication'],
    versions: [{ tech: 'PostgreSQL', range: '10+', note: 'Behaviour of asynchronous streaming replication and promotion; the loss window was reproduced on 17.2 (docs/verification/part7/failover-and-fk.md).' }],
    references: [
      { title: 'PostgreSQL documentation: Log-Shipping Standby Servers (asynchronous replication and data loss)', url: 'https://www.postgresql.org/docs/17/warm-standby.html', kind: 'official' },
      { title: 'PostgreSQL documentation: synchronous_commit', url: 'https://www.postgresql.org/docs/17/runtime-config-wal.html#GUC-SYNCHRONOUS-COMMIT', kind: 'official' },
    ],
    estimatedSeconds: 240,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'Key and distractor rationales checked by an independent model against the PostgreSQL 17 documentation; the scenario is consistent with the local failover reproduction but the log is illustrative. No human expert review. The last corrections (round 2) were applied by the coordinator as the reviewer specified and were not re-read by the reviewer.',
      fingerprint: '56a03a39396f061d',
    },
  },
  {
    id: 'databases-ops-013',
    tags: ['backup', 'pitr', 'wal-archiving', 'restore-verification', 'rpo-rto', 'postgresql'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Recovering rows that a mistaken DELETE removed everywhere',
    prompt:
      'A billing service runs on PostgreSQL 17 with one primary and two streaming replicas. Backups: a `pg_basebackup` every night at 02:00 to object storage, and continuous WAL archiving with `archive_timeout = 60s`. Base backups and WAL are kept for 7 days. The database is 400 GB.\n\nAt 10:42:15 an operator runs a maintenance script whose `DELETE FROM invoice_line WHERE ...` has a broken condition and removes 1.2 million rows. Both replicas applied it within a second. The service keeps taking new invoices; the mistake is noticed at 11:05.\n\nIn the last restore drill the team measured about 250 MB/s to restore a base backup and about 100 MB/s of WAL replay. About 30 GB of WAL has been written since 02:00.\n\nDescribe how you would get the deleted rows back, how long it will take, how you will know the result is right, and what you would change afterwards.',
    rubric: [
      { id: 'not-replicas', text: 'Rules out the replicas and failover as a source: they applied the DELETE too, so promoting one changes nothing', weight: 2, level: 'must' },
      { id: 'pitr', text: 'Restores the 02:00 base backup and replays archived WAL through restore_command to a target just before the DELETE (recovery_target_time before 10:42:15, or a recovery_target_lsn or recovery_target_xid found for the DELETE), with recovery.signal, and expects the restored server to start a new timeline', weight: 3, level: 'must' },
      { id: 'separate', text: 'Restores into a separate environment while production keeps running, and makes sure the restored server cannot archive into the production WAL archive or be reached by the application', weight: 3, level: 'must' },
      { id: 'merge', text: 'Does not roll production back, because it took writes after 10:42; copies the deleted rows from the restored copy (a pg_dump of the table or a filtered COPY) and reconciles them with what changed since, including foreign keys, rows legitimately changed after 10:42, and sequences: a data-only restore carries a setval that can move the production sequence backwards, so reset it to greatest(the production value recorded before the load, max(id)) or leave the sequence out of the restore', weight: 2, level: 'must' },
      { id: 'verify', text: 'Verifies with business checks rather than "the server starts": counts against known totals, invariants such as invoice totals equal to the sum of their lines, referential checks, and the time of the latest commit present in the copy', weight: 3, level: 'must' },
      { id: 'estimate', text: 'Estimates the time: about 400,000 MB / 250 MB/s = 1,600 s (27 min) to restore the base backup plus 30,000 MB / 100 MB/s = 300 s (5 min) of replay, before verification and the copy back; and notes that the loss window for the deleted rows is close to zero because the WAL up to the DELETE reaches the archive within 60 s', weight: 2, level: 'senior' },
      { id: 'improve', text: 'Proposes changes: more frequent or incremental base backups to cut replay time, a delayed replica (recovery_min_apply_delay) for fast recovery from operator mistakes, guarded destructive scripts (expected row counts checked inside a transaction), and timed restore drills', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Proposes promoting a replica or failing over to undo the DELETE',
      'Restores over the production server and loses the invoices written since 10:42',
      'Declares success once the restored server accepts connections',
      'Lets a restored server with archiving enabled write into the production WAL archive',
    ],
    explanation:
      '**Replication is not a backup.** Streaming replicas apply every change the primary makes, the mistake included. Within a second all three servers had lost the rows. Failover protects against losing a server, not against a wrong change.\n\n**Point-in-time recovery.** A base backup is a physical copy of the data directory; archived WAL is the record of every change since. Restoring the 02:00 base backup and replaying the WAL rebuilds the database as it was at any later moment the archive covers. In PostgreSQL 17: copy the base backup into an empty data directory, set `restore_command` (for example `cp /archive/%f %p`, or the tool that fetches from object storage), set a recovery target, create `recovery.signal`, and start the server. With `recovery_target_time` just before 10:42:15 the server replays up to the target and stops before the first commit after it. If the exact transaction is known (from the script log, or by inspecting the WAL with `pg_waldump`), `recovery_target_xid` or `recovery_target_lsn` is more precise than a clock time. With `recovery_target_action = \'promote\'` the copy then leaves recovery on a new timeline: its history diverges from production at the target.\n\n**A separate environment.** The restore runs on another server. It must not archive into the production archive (leave `archive_mode` off or point it elsewhere, and mount the archive read-only), and the application must not be able to reach it.\n\n**Getting the rows back.** Production took new invoices for twenty minutes after the mistake. Rolling production back to 10:42 would lose them, so the usual repair is to copy only the deleted rows from the copy into production: `pg_dump --data-only --table=invoice_line` or a `COPY` of the affected rows, then a reconciliation of anything that changed since (rows re-created by the service, foreign keys to invoices created later, and sequences, because the setval in a data-only dump can move the production sequence backwards; afterwards set it to the greater of its value before the load and max(id)).\n\n**Verifying.** A server that starts proves nothing about the data. Check what the business knows: the number of invoice lines per day around the target, invoice totals that equal the sum of their lines, no orphaned rows, and the latest commit time in the copy just before 10:42:15. A local drill on PostgreSQL 17.2 (docs/verification/part7b/backup-pitr.md) checked exactly this: 700 orders, a balance total of 10,000.00, no orphans, and no row from after the target.\n\n**Time.** 400,000 MB / 250 MB/s = 1,600 s, about 27 minutes, for the base backup; 30,000 MB / 100 MB/s = 300 s, 5 minutes, of replay. Add fetching the archive, verification and the copy back: under an hour if the drill numbers hold. The rows themselves are recoverable to within seconds of the mistake, because the WAL that contains them is archived within `archive_timeout`.\n\n**Afterwards.** Take base backups more often (or incremental backups, available from PostgreSQL 17) so that less WAL must be replayed; consider a delayed replica (`recovery_min_apply_delay`) that gives a window to stop replay before a mistake is applied; run destructive scripts inside a transaction that checks the affected row count before committing; time restore drills regularly.',
    productionImplications:
      'Write the recovery runbook before it is needed: where the base backups and WAL are, how to fetch them, which restore_command to use, who decides the target, and which invariant queries prove the copy is right. Time it in drills; the restore time measured in a drill is the only honest RTO. Keep the restored copy away from production writes and from the production archive.',
    misconceptions: [
      {
        claim: 'Two replicas mean the data is backed up.',
        correction: 'Replicas copy every change, including a mistaken DELETE or DROP TABLE, within seconds. Only a backup with history, such as a base backup plus archived WAL, can return to the moment before the mistake.',
      },
      {
        claim: 'The restore succeeded because the server came up.',
        correction: 'A server can start from a backup that is missing data. Success is shown by checks against known business facts: counts, totals and invariants, and the time of the latest commit present.',
      },
    ],
    modelAnswer:
      'The replicas are no help: they applied the DELETE within a second, so promoting one changes nothing. What I need is point-in-time recovery from the 02:00 base backup plus the archived WAL.\n\nI would restore on a separate server: copy the base backup into an empty data directory, set restore_command to fetch WAL from the archive, set the recovery target just before 10:42:15, or better the transaction id or LSN of the DELETE if I can find it in the script log or with pg_waldump, create recovery.signal and start it. It replays up to the target, stops before the DELETE commits and, once promoted, runs on a new timeline. It must not archive into the production archive, and nothing in production should be able to connect to it.\n\nTiming: about 400 GB at 250 MB per second is 1,600 seconds, roughly 27 minutes, plus 30 GB of WAL at 100 MB per second, five minutes. With fetching and checks, under an hour.\n\nI would not roll production back, because it has taken twenty minutes of new invoices. Instead I copy the deleted invoice lines out of the restored copy with pg_dump of that table or a filtered COPY, load them into production and reconcile anything changed since. Before that I verify the copy against business facts: lines per day, invoice totals equal to their lines, no orphans, and a latest commit just before the target.\n\nAfterwards: more frequent or incremental base backups to cut replay time, perhaps a delayed replica for operator mistakes, destructive scripts that check the affected row count before committing, and regular timed restore drills.',
    followUps: [
      {
        prompt: 'The script log does not show the exact time of the DELETE, only "about 10:42". How do you pick a safe recovery target?',
        difficulty: 'advanced',
        keyPoints: [
          'Inspect the WAL around 10:42 with pg_waldump to find the transaction that deleted many invoice_line rows, then use recovery_target_xid (or its LSN) with recovery_target_inclusive = false',
          'Or restore with a conservative earlier time and pause (recovery_target_action = pause), inspect, and move the target forward if needed',
          'Each attempt needs a fresh copy of the base backup, because a promoted copy has left recovery',
        ],
        modelAnswer:
          'I would find the transaction rather than guess the time: pg_waldump over the WAL segments around 10:42 shows the transaction with a large number of deletes on invoice_line, and its transaction id or LSN becomes the target, excluding it. Without that, I would recover with recovery_target_action set to pause at a conservative time, inspect the data read-only, and if the target is too early, start again from a fresh copy of the base backup with a later target. Once a copy has been promoted it cannot continue recovery, so I keep the base backup untouched.',
      },
    ],
    prerequisites: ['Write-ahead log', 'Streaming replication', 'RPO and RTO'],
    versions: [
      { tech: 'PostgreSQL', range: '12+', note: 'recovery.signal and recovery settings in postgresql.conf since 12; incremental base backups (pg_basebackup --incremental, pg_combinebackup) since 17. The restore drill ran on 17.2.' },
    ],
    references: [
      { title: 'PostgreSQL 17 documentation: Continuous Archiving and Point-in-Time Recovery (PITR)', url: 'https://www.postgresql.org/docs/17/continuous-archiving.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: Recovery Target settings', url: 'https://www.postgresql.org/docs/17/runtime-config-wal.html#RUNTIME-CONFIG-WAL-RECOVERY-TARGET', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: pg_dump', url: 'https://www.postgresql.org/docs/17/app-pgdump.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: Standby server settings (recovery_min_apply_delay)', url: 'https://www.postgresql.org/docs/17/runtime-config-replication.html#RUNTIME-CONFIG-REPLICATION-STANDBY', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: pg_waldump', url: 'https://www.postgresql.org/docs/17/pgwaldump.html', kind: 'official' },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '8e84635ef86900b6',
    },
  },
  {
    id: 'databases-ops-014',
    tags: ['pitr', 'recovery-target', 'timelines', 'restore-verification', 'postgresql'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Reading the log of a point-in-time recovery',
    prompt:
      'In a local PostgreSQL 17.2 drill a base backup was taken, then 3 transfers and 200 orders were committed. The time 09:22:34.203743 UTC was recorded, and two seconds later `DELETE FROM orders;` ran by mistake. One more order (id 701, amount 99.00) was inserted after that.\n\nThe base backup was restored into a second container with `restore_command = \'cp /archive/%f %p\'`, `recovery_target_time = \'2026-12-12 09:22:34.203743+00\'`, `recovery_target_action = \'promote\'` and a `recovery.signal` file. The exhibits show the restore server\'s log and the verification queries.\n\nWhich statement is correct?',
    exhibits: [
      {
        id: 'restore-log',
        kind: 'code',
        language: 'plaintext',
        title: 'Restore server log, observed in the local run (docs/verification/part7b/backup-pitr.md)',
        code: code`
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
        `,
      },
      {
        id: 'checks',
        kind: 'table',
        title: 'Verification queries on the restored server, observed in the same run',
        columns: ['Check', 'Observed'],
        rows: [
          ['pg_is_in_recovery()', 'f'],
          ['timeline of the latest checkpoint', '2'],
          ['orders: count, sum(amount), max(id)', '700, 9000.00, 700'],
          ['every orders.created_at <= the target', 't'],
          ['sum(account.balance), 10 accounts (invariant: 10000.00)', '10000.00'],
          ['orders with amount 99.00 (order 701)', '0'],
          ['orders whose account does not exist', '0'],
        ],
        caption: 'The base backup itself held 500 orders and unchanged balances; production held 700 orders just before the mistake.',
      },
    ],
    options: [
      {
        id: 'stops-before-delete',
        text: 'Recovery replayed archived WAL and stopped before the commit of transaction 748, the DELETE, then promoted onto timeline 2. Order 701, committed after the target, is missing too and must come from production.',
        rationale:
          'Correct. Recovery stops before the first commit after the target, so neither the DELETE nor anything later is applied. The 700 orders and changed balances show that WAL after the base backup was replayed, and the new timeline marks a history that diverges from production at the target.',
      },
      {
        id: 'applied-then-undone',
        text: 'Transaction 748 was replayed and then undone, which is why the orders are back; every transaction after the target, including order 701, is replayed as well.',
        rationale:
          'Recovery does not undo a transaction it has applied, and it applies nothing after the target. "Stopping before commit" means the DELETE never became visible, and the check for order 701 returns 0.',
      },
      {
        id: 'base-only',
        text: 'Only the base backup was needed: it already contained the 700 orders, and the archive played no part in the result.',
        rationale:
          'The base backup was taken before the last 200 orders and the transfers. They are present because segment 000000010000000000000004 was restored from the archive and replayed.',
      },
      {
        id: 'ready-early',
        text: 'The line "ready to accept read-only connections" shows that the restore was already complete at that point, so the application could safely have been switched over to the copy from then on.',
        rationale:
          'At that point the server was still in recovery and only allowed read-only queries; recovery stopped and the server was promoted later. And no copy should receive traffic before the verification queries have been run.',
      },
      {
        id: 'timeline-continues',
        text: 'Timeline 2 means the copy continues the history of the production primary, so it can archive into the same WAL archive and take over from the primary.',
        rationale:
          'A new timeline marks a history that diverges at the target: production went on to commit the DELETE and order 701. The copy must not archive into the production archive; in the drill archive_mode was off and the archive was mounted read-only.',
      },
    ],
    answer: 'stops-before-delete',
    explanation:
      'The log shows the steps of point-in-time recovery in PostgreSQL 17. The server fetched segment `...03` (where the base backup starts) and `...04` from the archive through `restore_command`, and replayed them. When it reached the commit record of transaction 748, whose commit time 09:22:36.5 is after the target 09:22:34.2, it stopped before applying it. That transaction was the mistaken DELETE. Nothing after it, including order 701, was applied. With `recovery_target_action = \'promote\'` the server then selected a new timeline, 2, and left recovery, which removes `recovery.signal`.\n\nThe verification table shows why the result can be trusted: 700 orders as just before the mistake (the base backup alone had 500), the balance total equal to the invariant 10,000.00, no orphaned orders, every order created before the target, and no trace of order 701.\n\nTwo consequences. Order 701 is a legitimate write that this copy does not have, so the repair is to copy the deleted orders from the copy into production, not to replace production with the copy. And the copy must not write into the production archive: its timeline 2 history is a different history from production\'s.',
    productionImplications:
      'Keep the recovery log of every drill and incident restore: the "recovery stopping before commit" line tells you exactly which transaction was the boundary. Verify with business invariants before any data from the copy reaches production.',
    modelAnswer:
      'Recovery replayed the WAL from the archive up to the target and stopped before the commit of transaction 748, the DELETE, because it committed after the target. Nothing later was applied, so order 701 is missing too and has to stay in production. The copy then promoted onto timeline 2, a history that diverges from production at the target, and the checks show 700 orders and the balance invariant intact.',
    misconceptions: [
      {
        claim: 'Recovery to a target time replays everything and then reverts the bad transaction.',
        correction: 'Recovery applies WAL in order and stops at the target; transactions after it are never applied.',
      },
    ],
    followUps: [
      {
        prompt: 'Why would recovery_target_xid = 748 with recovery_target_inclusive = false give the same result here, and when is it better than a time?',
        difficulty: 'advanced',
        keyPoints: [
          'It stops just before transaction 748 commits, which is the DELETE',
          'Commit times can tie or be uncertain; a transaction id or LSN names the boundary exactly',
          'The id or LSN is found in logs or with pg_waldump',
        ],
        modelAnswer:
          'Excluding transaction 748 stops recovery just before the DELETE commits, which is the same point. A transaction id or an LSN is better when the clock time is uncertain or several commits share it, because it names the boundary exactly; I would find it in the application or script log or by reading the WAL with pg_waldump.',
      },
    ],
    prerequisites: ['Write-ahead log', 'Base backups'],
    versions: [{ tech: 'PostgreSQL', range: '12+', note: 'recovery.signal since 12. Log lines observed on 17.2 (docs/verification/part7b/backup-pitr.md).' }],
    references: [
      { title: 'PostgreSQL 17 documentation: Continuous Archiving and Point-in-Time Recovery (PITR)', url: 'https://www.postgresql.org/docs/17/continuous-archiving.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: Recovery Target settings', url: 'https://www.postgresql.org/docs/17/runtime-config-wal.html#RUNTIME-CONFIG-WAL-RECOVERY-TARGET', kind: 'official' },
    ],
    estimatedSeconds: 240,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '32a3c6f4bd2fd5f9',
    },
  },
  {
    id: 'databases-ops-015',
    tags: ['connection-pool', 'pgbouncer', 'max-connections', 'idle-timeout', 'nat', 'capacity'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Connection budgets across pods, PgBouncer and a NAT gateway',
    prompt:
      '`order-service` runs 6 pods today, each with a HikariCP pool of `maximumPoolSize = 20` and `minimumIdle = 20`. The team plans to run 10 pods, with a horizontal autoscaler allowed to reach 16. Rolling updates use `maxSurge: 25%` (rounded up).\n\nPostgreSQL has `max_connections = 200` and `superuser_reserved_connections = 3`. Other clients hold 28 connections: reporting (2 pods × 10), migrations and admin (5), monitoring (3). At peak the service runs about 3,000 transactions per second, each holding a connection for about 12 ms.\n\nTraffic to the database passes through a NAT gateway that drops flows idle for more than 350 s. Hikari is configured with `idleTimeout = 600000`, `maxLifetime = 1800000` and `keepaliveTime = 0` (disabled). Someone proposes PgBouncer in transaction mode with `default_pool_size = 50`, `reserve_pool_size = 10` and `max_client_conn = 1000`.\n\nWork out whether the plan fits, what you would set, what PgBouncer changes, and what will happen to idle connections at night. Show the arithmetic.',
    rubric: [
      { id: 'multiply', text: 'Multiplies pods by pool size in every state, including rollouts and the autoscaler maximum: 10 × 20 = 200, 13 × 20 = 260 during a rollout, up to 20 × 20 = 400 at 16 pods plus surge, against 200 − 3 − 28 = 169 usable connections', weight: 3, level: 'must' },
      { id: 'per-pod', text: 'Derives a per-pod cap from the worst case (169 // 20 = 8) and checks it against demand with Little\'s law: 3,000 × 0.012 ≈ 36 busy connections, about 3.6 per pod at 10 pods', weight: 2, level: 'must' },
      { id: 'pgbouncer', text: 'Explains that PgBouncer in transaction mode separates client connections (400 ≤ 1,000) from server connections (at most 50 + 10 = 60, so 91 of 200 in total), and names the costs: session state (SET, session advisory locks, LISTEN, temporary tables) does not survive between transactions, prepared statements need explicit support, and the wait moves into PgBouncer, which must be monitored', weight: 3, level: 'must' },
      { id: 'idle', text: 'Sees that with minimumIdle equal to maximumPoolSize, idleTimeout never applies, so a connection can stay idle up to maxLifetime (1,800 s), far beyond the NAT gateway\'s 350 s; the gateway drops the flow silently. Accepts either consequence with its mechanism: HikariCP checks a connection idle for more than 500 ms before lending it (isValid, bounded by validationTimeout, 5 s by default) and evicts a dead one, so the usual symptom is borrow delays of seconds or connectionTimeout errors after quiet periods; a long hang until a socket timeout or TCP retransmission gives up applies to a connection that dies mid-query or a pool without a borrow check', weight: 3, level: 'must' },
      { id: 'idle-fix', text: 'Keeps every idle period below the shortest idle timeout on the path: a keepalive on pooled connections under 350 s (Hikari keepaliveTime or TCP keepalive), a maxLifetime a few seconds shorter than any limit the database or network imposes, and socket or statement timeouts so that a dead flow fails fast', weight: 2, level: 'senior' },
      { id: 'placement', text: 'Places PgBouncer next to the database (or accounts for the NAT still sitting between the pods and PgBouncer), aligns server_idle_timeout and server_lifetime with the same limits, and makes the connection budget part of autoscaler limits and capacity reviews', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Raises max_connections to 500 as the fix without considering memory and contention on the database',
      'Sizes the pool from the normal pod count only, ignoring rollouts and autoscaling',
      'Treats PgBouncer in transaction mode as transparent to the application',
      'Assumes idleTimeout retires idle connections in a fixed-size pool',
    ],
    explanation:
      '**The budget.** Usable connections for the service: 200 − 3 reserved − 28 for other clients = **169**. Pods multiply pools: 10 × 20 = 200 already exceeds it; a rollout adds ceil(10 × 0.25) = 3 pods, so 13 × 20 = 260; at the autoscaler maximum, 16 + 4 = 20 pods × 20 = 400. Today\'s 6 pods (120, or 160 during a rollout) fit, which is why the problem has not been seen.\n\n**Per-pod size.** To fit the worst case without a pooler, each pod gets at most 169 // 20 = **8**. Is that enough? By Little\'s law, connections in use = arrival rate × holding time = 3,000/s × 0.012 s ≈ **36** across the fleet, 3.6 per pod at 10 pods, so 8 per pod leaves about twice the average. Bursts and slow queries eat that headroom, so watch pool wait time.\n\n**PgBouncer in transaction mode.** Each pod keeps its pool of 20 client connections to PgBouncer (400 in the worst case, under `max_client_conn = 1000`), and PgBouncer multiplexes them onto at most 50 + 10 = 60 server connections, so the database sees 60 + 28 + 3 = 91 of 200. A server connection is lent to a client only for one transaction, which is the gain and the cost: session state does not survive between transactions. `SET`, session-level advisory locks, `LISTEN`, `WITH HOLD` cursors and temporary tables that outlive a transaction break; protocol-level prepared statements need PgBouncer support to be enabled. Queueing moves from Hikari into PgBouncer (`cl_waiting` in `SHOW POOLS`), which then needs its own alerts. With a pool of 50 against 36 busy on average, the headroom is about 1.4×.\n\n**Idle connections and the NAT.** With `minimumIdle = maximumPoolSize`, Hikari\'s `idleTimeout` never applies: its documentation says it only applies when `minimumIdle` is less than `maximumPoolSize`. At night a connection can stay idle until `maxLifetime`, 1,800 s, more than five times the gateway\'s 350 s. The gateway forgets the flow without telling either end. What happens next depends on when the dead connection is used. HikariCP validates a connection that has been idle for more than 500 ms before handing it out, with `isValid()` bounded by `validationTimeout` (5 s by default), and evicts it if the check fails. So after a quiet night the typical symptom is borrow delays of seconds, or `connectionTimeout` errors when many connections are dead at once and new ones must be opened. A long hang is the exception: when a flow is dropped while a query is running, or in a pool with no check on borrow, packets go into nothing, and without a socket or statement timeout the client waits for TCP to give up, which on Linux with the default `tcp_retries2 = 15` takes about 15 minutes. The fix is to keep traffic on idle connections more often than the shortest idle timeout on the path, for example `keepaliveTime = 120000`, and to set timeouts so that a dead connection fails quickly. The default Linux `tcp_keepalive_time` of 7,200 s is far too long to help on its own. The same applies between PgBouncer and the database if a NAT sits there, through `server_idle_timeout` and `server_lifetime`.\n\nThe arithmetic is checked in docs/verification/part7b/pool-sizing.py.',
    productionImplications:
      'Keep a written connection budget per database: every client, its pods at maximum scale and during rollouts, its pool size, and what is left. Review it whenever an autoscaler limit or pool size changes. Find the shortest idle timeout on every network path (NAT gateways, load balancers, firewalls) and keep pooled connections busier than that.',
    misconceptions: [
      {
        claim: 'A bigger pool is always safer.',
        correction: 'Pools multiply by pods and rollouts; past the database limit, new connections fail, and past the useful concurrency, the database slows down for everyone.',
      },
      {
        claim: 'idleTimeout closes idle connections before the network drops them.',
        correction: 'In HikariCP it only applies when minimumIdle is below maximumPoolSize. A fixed-size pool keeps idle connections until maxLifetime, so a keepalive is needed to survive NAT and load balancer idle timeouts.',
      },
    ],
    modelAnswer:
      'First the budget: 200 connections minus 3 reserved minus 28 for the other clients leaves 169 for this service. Ten pods with 20 each is already 200; a rollout with 25 percent surge adds three pods, so 260; at the autoscaler maximum of 16, plus four surge pods, it is 400. Six pods work today only because 160 fits.\n\nWithout a pooler, the worst case of 20 pods allows 8 connections per pod. Little\'s law says 3,000 transactions per second times 12 ms is about 36 connections in use, 3.6 per pod at 10 pods, so 8 per pod is about twice the average; I would watch pool wait time.\n\nPgBouncer in transaction mode lets each pod keep 20 client connections, 400 at most, under the 1,000 limit, while the database sees at most 60 from PgBouncer, 91 in total. The cost is that a server connection belongs to a client only for one transaction, so session settings, session advisory locks, LISTEN and temporary tables break, prepared statements need support, and queueing moves into PgBouncer, which needs monitoring.\n\nThe night problem: with minimum idle equal to the maximum, idle timeout never applies, so connections sit idle up to 30 minutes while the NAT gateway forgets flows after 350 seconds. Hikari checks a connection that has been idle before lending it and throws a dead one away, so in the morning I would expect borrow delays of a few seconds or connection timeouts while the pool reconnects; a connection that dies in the middle of a query can hang much longer, around 15 minutes on Linux, without a socket timeout. I would set a keepalive well under 350 seconds, socket and statement timeouts, and the same limits on PgBouncer\'s server connections if a NAT sits there, and I would put the connection budget into the autoscaler limits.',
    followUps: [
      {
        prompt: 'After adding PgBouncer, p99 latency rises at peak although the database is not busy. What do you look at?',
        difficulty: 'advanced',
        keyPoints: [
          'SHOW POOLS: cl_waiting and maxwait show clients queueing for a server connection',
          'default_pool_size may be too small for the concurrency, or long transactions hold server connections',
          'Transactions that stay open across remote calls hold a server connection just as they held a Hikari connection',
        ],
        modelAnswer:
          'I would check whether clients wait inside PgBouncer: SHOW POOLS gives the number of waiting clients and the longest wait. If they wait while the database is idle, either the server pool is too small for the concurrency, or transactions hold server connections for too long, for example by staying open during a remote call. The fix is shorter transactions first, then pool size within the database budget.',
      },
    ],
    prerequisites: ['Connection pools', "Little's law", 'NAT'],
    versions: [
      { tech: 'HikariCP', range: '4.0+', note: 'keepaliveTime exists from 4.0.1; idleTimeout applies only when minimumIdle < maximumPoolSize; a connection idle for more than 500 ms is validated before handout, bounded by validationTimeout (default 5 s).' },
      { tech: 'Linux', range: 'current kernels', note: 'tcp_retries2 = 15 gives a hypothetical timeout of about 924.6 s; tcp_keepalive_time defaults to 7200 s.' },
    ],
    references: [
      { title: 'HikariCP README: configuration (idleTimeout, maxLifetime, keepaliveTime)', url: 'https://github.com/brettwooldridge/HikariCP#gear-configuration-knobs-baby', kind: 'official' },
      { title: 'PgBouncer documentation: Features (what works in transaction pooling)', url: 'https://www.pgbouncer.org/features.html', kind: 'official' },
      { title: 'PgBouncer documentation: Configuration (default_pool_size, server_idle_timeout)', url: 'https://www.pgbouncer.org/config.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: Connection settings (max_connections, superuser_reserved_connections)', url: 'https://www.postgresql.org/docs/17/runtime-config-connection.html', kind: 'official' },
      { title: 'Linux kernel documentation: IP Sysctl (tcp_retries2, tcp_keepalive_time)', url: 'https://docs.kernel.org/networking/ip-sysctl.html', kind: 'official' },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '2b292cfc6f473476',
    },
  },
  {
    id: 'databases-ops-016',
    tags: ['backup', 'pg-dump', 'pg-basebackup', 'wal-archiving', 'replication', 'synchronous-commit', 'postgresql'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Which copy brings back the rows from before a mistaken update?',
    prompt:
      'A PostgreSQL 17 primary has two streaming standbys: one synchronous (named in `synchronous_standby_names`, with `synchronous_commit = on`) and one asynchronous. There are two kinds of backup: a nightly `pg_dump` of the application database at 01:00, and a nightly `pg_basebackup` of the cluster at 02:00 with continuous WAL archiving. At 14:05 a migration ran `UPDATE account SET status = \'closed\'` without a `WHERE` clause. It was noticed at 14:20; by then `pg_stat_replication` on the primary showed both standbys with a `replay_lsn` past that commit, and legitimate writes, some to `account`, had committed since.\n\nWhich statement is correct?',
    options: [
      {
        id: 'base-plus-wal',
        text: 'Restore the 02:00 base backup on a separate server, recover to just before the update, and use that copy to reconcile the affected rows.',
        rationale:
          'Correct. A physical base backup plus archived WAL can be recovered to a point after the backup, here just before the update. The dump is a snapshot of 01:00 and cannot be rolled forward, and both standbys have replayed the update. The recovered copy is evidence for a repair, not a replacement: rows changed legitimately after 14:05 must be reconciled, not overwritten.',
      },
      {
        id: 'dump-plus-wal',
        text: 'Restore the 01:00 dump on a separate server, then replay the archived WAL from 01:00 up to just before the update.',
        rationale:
          'The documentation\'s chapter on continuous archiving states that dumps "are logical and do not contain enough information to be used by WAL replay". WAL records changes to the original cluster\'s files; rolling forward needs a file-system-level base backup of that cluster.',
      },
      {
        id: 'promote-async',
        text: 'Promote the asynchronous standby: because the primary does not wait for it, it is behind and does not have the 14:05 update yet.',
        rationale:
          'Asynchronous means the primary does not wait for the standby; it says nothing about how far behind it is at a given moment. Lag is measured, not assumed, and here `replay_lsn` shows the standby replayed the update.',
      },
      {
        id: 'sync-replica',
        text: 'Promote the synchronous standby: with `synchronous_commit = on` the primary waits only for the standby to flush the commit record, not to replay it, so its tables are still as before the update.',
        rationale:
          'The premise about `on` is right: it waits for durable receipt (the commit record flushed on the standby), and only `remote_apply` waits for replay. But the standby keeps replaying what it received, `replay_lsn` shows it has replayed the update, and promotion first restores the WAL available to it. Replication copies the mistake; no level of `synchronous_commit` filters transactions.',
      },
      {
        id: 'base-alone',
        text: 'Restore the 02:00 base backup on a separate server without WAL: a physical copy holds every change up to the moment it is restored.',
        rationale:
          'A base backup holds the cluster as it was while the backup ran, plus the WAL needed to make it consistent. Changes after 02:00 come only from replaying the archived WAL.',
      },
    ],
    answer: 'base-plus-wal',
    explanation:
      'PostgreSQL has two kinds of backup. `pg_dump` writes a **logical** copy of one database, a snapshot as of when it began; it can be loaded into another server or a newer major version, but only as of that moment. `pg_basebackup` copies the cluster\'s **physical** files; with a continuous sequence of archived WAL from the start of the backup, recovery can replay the log and stop at a chosen target, such as just before a mistake: `recovery_target_time` or `recovery_target_xid`, with `recovery_target_inclusive = off` to stop just before the target rather than just after it (the default). Recovery then starts a new timeline.\n\nReplication protects against losing a server, not against a wrong change. The `synchronous_commit` levels say what the primary waits for before reporting a commit: `remote_write`, the standby has written the record to its file system, not yet flushed; `on`, it has flushed the record to durable storage; `remote_apply`, it has also replayed it, so it is visible to queries there. Even `on` does not mean the change is visible on the standby, and an asynchronous standby may be anywhere behind; that is why the scenario reads `replay_lsn`. Here both standbys have replayed the update, so promoting either keeps it.\n\nThe recovered copy shows each row as it was just before 14:05. Production is still the system of record: compare the two, restore only the values the update changed, and check every row that changed legitimately after 14:05 before touching it.',
    productionImplications:
      'Keep a physical backup with continuous WAL archiving if you need point-in-time recovery; nightly dumps alone can lose a day. Treat standbys as availability, not as backups. Read `pg_stat_replication` (`flush_lsn`, `replay_lsn`) rather than assuming a lag. Recover on a separate server whose archiving cannot write into the production archive. Repair by reconciliation: a reviewed set of changes, applied in a transaction, with business checks before and after. A delayed standby (`recovery_min_apply_delay`) gives time to act before a bad commit is applied, but promoting it ends the delay, so it is not a backup.',
    misconceptions: [
      {
        claim: 'A standby is a backup.',
        correction: 'A standby replays every committed change, the mistaken one included. Only a copy with history, such as a base backup with archived WAL, can show the state from before the error.',
      },
      {
        claim: 'Any backup plus the WAL archive can reach any point in time.',
        correction: 'WAL replay needs a file-system-level base backup of the whole cluster, from the same server version. A logical dump restores the moment it was taken.',
      },
      {
        claim: 'With synchronous replication the standby has applied every committed transaction.',
        correction: 'With `synchronous_commit = on` the primary waits for the standby to flush the commit record; only `remote_apply` waits until it has been replayed and is visible to queries.',
      },
      {
        claim: 'After a point-in-time recovery, copy the old rows back over production.',
        correction: 'Rows may have changed legitimately after the mistake. Reconcile: restore only what the mistake changed, and check later changes before overwriting anything.',
      },
    ],
    modelAnswer:
      'Restore the 02:00 base backup on a separate server and replay the archived WAL to a target just before the update. The dump only gives the 01:00 state and cannot be rolled forward, and `replay_lsn` shows that both standbys replayed the update, so promoting one would keep it. Then compare the recovered rows with production, restore only the statuses the update changed, and check the rows changed legitimately since 14:05 before writing anything.',
    followUps: [
      {
        prompt: 'When is the logical dump the better tool, despite not reaching a point in time?',
        difficulty: 'intermediate',
        keyPoints: [
          'Moving one database or a few tables to another server, or to a newer major version, which a file-level copy cannot do',
          'Restoring a single table from a custom- or directory-format dump without recovering a whole cluster',
          'A second, independent kind of backup if the physical chain or the archive is damaged',
        ],
      },
    ],
    prerequisites: ['Write-ahead log', 'Streaming replication'],
    versions: [{ tech: 'PostgreSQL', range: '17', note: 'Checked against the PostgreSQL 17 documentation only.' }],
    references: [
      { title: 'PostgreSQL 17 documentation: SQL Dump (pg_dump)', url: 'https://www.postgresql.org/docs/17/backup-dump.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: Continuous Archiving and Point-in-Time Recovery (PITR)', url: 'https://www.postgresql.org/docs/17/continuous-archiving.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: Write Ahead Log settings (synchronous_commit, recovery targets)', url: 'https://www.postgresql.org/docs/17/runtime-config-wal.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: Log-Shipping Standby Servers (synchronous replication)', url: 'https://www.postgresql.org/docs/17/warm-standby.html', kind: 'official' },
      { title: 'PostgreSQL 17 documentation: The Cumulative Statistics System (pg_stat_replication)', url: 'https://www.postgresql.org/docs/17/monitoring-stats.html', kind: 'official' },
    ],
    hints: ['Which copy holds the history between its backup and 14:05, and what does `replay_lsn` say about the standbys?'],
    estimatedSeconds: 150,
    review: {
      status: 'draft',
      method: 'docs',
      on: '2026-12-19',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'references'],
      limitations:
        'Stays draft. Written in Part 9A. An additional AI review found three precision issues (synchronous levels, assumed lag, reconciliation); after the fix, a separate AI model checked every claim against the cited PostgreSQL 17 pages and its findings were applied. No human review.',
    },
  },
])
