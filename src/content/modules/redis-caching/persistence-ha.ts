import { code, defineQuestions } from '@/content/define'

export default defineQuestions('redis-caching', 'persistence-ha', [
  {
    id: 'redis-ha-001',
    tags: ['replication', 'sentinel', 'failover', 'data-loss', 'asynchronous-replication'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'How an acknowledged write disappears during a Sentinel failover',
    prompt:
      'A Redis master with two replicas is monitored by three Sentinels. Replication uses the default configuration. A client writes `SET order:981 paid`, receives `OK`, and after a failover the key does not exist.\n\nPut the events that lead to this outcome in order.',
    items: [
      { id: 'ack', text: 'The master applies the `SET` in memory and replies `OK` to the client.' },
      { id: 'isolate', text: 'The master\'s host drops off the network before the write has reached any replica.' },
      { id: 'sdown', text: 'Each Sentinel, having had no valid reply from the master for `down-after-milliseconds`, flags it as subjectively down.' },
      { id: 'odown', text: 'The number of Sentinels that agree reaches the configured `quorum`, and the master is flagged as objectively down.' },
      { id: 'elect', text: 'One Sentinel obtains the votes of a majority of all Sentinels and is authorised to carry out the failover.' },
      { id: 'promote', text: 'That Sentinel selects a replica and sends it `REPLICAOF NO ONE`. The replica, which never received the write, becomes the master.' },
      { id: 'rejoin', text: 'The old master becomes reachable again, is reconfigured as a replica of the new master and discards its own data set.' },
    ],
    order: ['ack', 'isolate', 'sdown', 'odown', 'elect', 'promote', 'rejoin'],
    explanation:
      'Redis replication is **asynchronous by default**. `OK` means "applied in the memory of the master". It says nothing about replicas or disk. The master sends the command to its replicas after executing it and does not wait for them.\n\n1. **Acknowledge.** The client has its `OK`.\n2. **Isolate.** The write exists only on the master.\n3. **Subjectively down.** Each Sentinel decides on its own that the master is unreachable.\n4. **Objectively down.** Enough Sentinels agree to meet `quorum`. This only *detects* the failure.\n5. **Authorise.** Starting the failover needs more: one Sentinel must be elected by a **majority of all Sentinels**, whatever the quorum value. That is what prevents two failovers in a partition.\n6. **Promote.** Sentinel filters out replicas that have been disconnected for too long, then sorts by `replica-priority`, then by replication offset. The best available replica is still missing the write, because no replica has it.\n7. **Rejoin.** When the old master returns, Sentinel reconfigures it as a replica of the new master. It resynchronises and its divergent data, including the acknowledged write, is discarded.\n\nNo step is a malfunction. The loss is the designed behaviour of asynchronous replication with automatic failover.',
    productionImplications:
      'Size this risk before using Redis for anything whose loss changes behaviour: idempotency keys, locks, counters that feed billing. The window is normally milliseconds but grows with replica lag, so monitor the offset gap between master and replicas. `min-replicas-to-write` with `min-replicas-max-lag` makes a master stop accepting writes when it has not heard from enough replicas recently, which bounds how long an isolated master keeps accepting writes that will be thrown away. `WAIT` lets a client learn how many replicas have received its writes. Neither turns Redis into a consensus system. If acknowledged writes must survive failover, keep the authoritative record in a store that replicates synchronously to a quorum.',
    misconceptions: [
      {
        claim: 'With replicas and Sentinel, a write that returned OK is safe.',
        correction:
          'Replication is asynchronous. A failover promotes a replica with whatever it had received, and the old master discards the rest when it rejoins.',
      },
      {
        claim: 'The Sentinel `quorum` setting is the number of Sentinels needed to perform a failover.',
        correction:
          'Quorum is the number needed to agree that the master is down. Performing the failover always requires authorisation from a majority of all Sentinels.',
      },
      {
        claim: 'When the old master comes back, its extra writes are merged into the new master.',
        correction: 'There is no merge. The old master becomes a replica and its divergent history is dropped.',
      },
    ],
    modelAnswer:
      'The key point is that replication is asynchronous. The master applies the write and answers OK before any replica has it. If the master then drops off the network, each Sentinel marks it subjectively down after the timeout, enough of them agree to reach quorum and mark it objectively down, and one Sentinel gets a majority vote to run the failover. It promotes the best replica it can find, by priority and then replication offset, but no replica has the write. When the old master returns it is turned into a replica of the new one and throws away its own data, so the acknowledged write is gone. I can narrow the window with min-replicas-to-write and with WAIT on critical writes, but I cannot close it, so anything that must not be lost has its source of truth elsewhere.',
    followUps: [
      {
        prompt: 'The client now sends `WAIT 1 100` after each critical write and treats a result of 0 as a failure. What has changed, and what has not?',
        difficulty: 'advanced',
        keyPoints: [
          'WAIT blocks until the given number of replicas acknowledge the writes of this connection or the timeout passes, and returns the number that did',
          'A result of 0 does not undo the write: it is applied on the master and may still replicate later, so the outcome is unknown rather than failed',
          'A replica acknowledgement means received, not fsynced to disk (WAITAOF, from Redis 7.2, covers the AOF fsync)',
          'Sentinel sorts candidates by replica-priority before replication offset, and the replica holding the write can fail too, so loss is less likely but still possible',
          'The documentation states that WAIT does not make Redis a strongly consistent store',
        ],
      },
      {
        prompt: 'In a partition, clients stay connected to the isolated old master and keep writing. How do `min-replicas-to-write 1` and `min-replicas-max-lag 10` change the outcome?',
        difficulty: 'advanced',
        keyPoints: [
          'The master refuses writes once it has had no acknowledgement from at least one replica for more than 10 seconds',
          'The divergent writes that will be discarded are limited to roughly that lag window instead of the whole partition',
          'The cost is availability: with all replicas down or lagging, the master rejects writes',
          'Replication is still asynchronous; this bounds the loss and does not prevent it',
        ],
      },
    ],
    prerequisites: ['Master and replica roles', 'Asynchronous versus synchronous replication'],
    versions: [
      { tech: 'Redis', range: '5.0+', note: 'REPLICAOF and the min-replicas-* settings replaced SLAVEOF and min-slaves-* in 5.0.' },
      { tech: 'Redis', range: '7.2+', note: 'WAITAOF is available from 7.2.' },
    ],
    references: [
      { title: 'Redis documentation: High availability with Redis Sentinel', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/sentinel/', kind: 'official' },
      { title: 'Redis documentation: Redis replication', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/replication/', kind: 'official' },
      { title: 'Redis documentation: WAIT', url: 'https://redis.io/docs/latest/commands/wait/', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-ha-002',
    tags: ['redis-cluster', 'hash-slots', 'hash-tags', 'multi-key', 'lua'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'A two-key script after migrating to Redis Cluster',
    prompt:
      'A basket service ran on a single Redis instance. For each user it updates two keys in one Lua script, for example `basket:42` (a hash) and `basket-total:42` (a string), so that readers never see one without the other. Both keys are passed in `KEYS`.\n\nAfter the migration to Redis Cluster with three masters the script fails for most users with `CROSSSLOT Keys in request don\'t hash to the same slot`.\n\nWhich change fixes this and keeps the update atomic?',
    options: [
      {
        id: 'hash-tag',
        text: 'Rename the keys to `basket:{42}` and `basket-total:{42}`.',
        rationale:
          'Correct. When a key contains `{...}` with at least one character inside, only that substring is hashed. Both keys now hash `42`, land in the same slot and therefore on the same master, and the script is allowed.',
      },
      {
        id: 'smart-client',
        text: 'Use a cluster-aware client that follows `MOVED` and `ASK` redirections.',
        rationale:
          'Redirections route a command to the node that owns its slot. A command whose keys are in two slots has no single owner, and the server rejects it before any routing question arises.',
      },
      {
        id: 'multi-exec',
        text: 'Replace the script with `MULTI`/`EXEC`, which may span slots.',
        rationale: 'Transactions have the same restriction as scripts and multi-key commands: every key must hash to the same slot.',
      },
      {
        id: 'same-node',
        text: 'Reshard so that the two slots involved are served by the same master.',
        rationale:
          'The check is on the slot, not on the node. Keys in different slots are rejected even when one master owns both, and the arrangement would break at the next rebalance and for every other user.',
      },
      {
        id: 'pipeline',
        text: 'Send the two writes in one pipeline and let the client split it by node.',
        rationale: 'A pipeline only batches network round trips. The two writes become independent commands on possibly different nodes, and a reader can observe one without the other.',
      },
    ],
    answer: 'hash-tag',
    explanation:
      'Redis Cluster divides the key space into **16,384 hash slots**: `slot = CRC16(key) mod 16384`. Each master owns a set of slots. There are no cross-node transactions, so any operation on several keys, whether a multi-key command, `MULTI`/`EXEC` or a script, is accepted only when **all keys hash to the same slot**.\n\n`basket:42` and `basket-total:42` are different strings and hash to unrelated slots. **Hash tags** exist for this: if the key contains a `{`, and a `}` after it with at least one character between them, only the text between the first such pair is hashed. `basket:{42}` and `basket-total:{42}` both hash `42`.\n\nThe design decision is what to put in the tag. It should be the unit that needs atomicity, here the user. A tag with few distinct values, such as `{basket}`, puts everything in one slot and removes the benefit of the cluster.',
    productionImplications:
      'Plan key names before migrating to Cluster, since renaming keys in a live system is a data migration. Audit scripts, transactions, `MGET`/`MSET`, set operations and `RENAME` for keys that will not share a slot. Watch for skew: a tenant-level hash tag can turn one large tenant into a hot shard that resharding cannot split, because a slot is the smallest unit that moves. Scripts must also declare every key in `KEYS` so that the cluster can check and route them.',
    misconceptions: [
      {
        claim: 'A cluster-aware client makes multi-key operations work across the cluster.',
        correction:
          'Some clients split commands such as `MGET` into per-node calls, but the result is not atomic. Atomic multi-key operations require a single slot.',
      },
      {
        claim: 'Keys only need to be on the same node for a transaction or script.',
        correction: 'They must be in the same slot. Slots move between nodes during resharding, so co-location on a node is not a property the server relies on.',
      },
    ],
    modelAnswer:
      'Cluster maps each key to one of 16,384 slots by CRC16, and anything that touches several keys atomically, a script, a transaction or a multi-key command, requires all of them in the same slot. Those two key names hash independently, hence CROSSSLOT. The fix is a hash tag: I put the user id in braces in both key names so that only the id is hashed and both keys share a slot. I choose the tag to match the unit that needs atomicity, the user here, and I check that it does not create a skewed slot, because a slot cannot be split across nodes.',
    followUps: [
      {
        prompt: 'What are the risks of using a tenant id as the hash tag for all of a tenant\'s keys?',
        difficulty: 'intermediate',
        keyPoints: [
          'All of a tenant\'s keys share one slot and therefore one master',
          'A large or busy tenant becomes a hot shard in memory, CPU and network',
          'Resharding moves whole slots, so it cannot split that tenant',
          'Prefer the smallest unit that needs atomic multi-key operations',
        ],
      },
      {
        prompt: 'Compared with Sentinel, what does Redis Cluster add, and which guarantee stays the same?',
        difficulty: 'advanced',
        keyPoints: [
          'Cluster adds horizontal partitioning of data and writes across masters, with failover built into the nodes',
          'Sentinel provides failover for a single unpartitioned data set',
          'Replication is asynchronous in both, so a failover can lose acknowledged writes in both',
          'Cluster restricts multi-key operations to one slot and supports only database 0',
        ],
      },
    ],
    prerequisites: ['Sharding by key hash', 'Atomicity of Lua scripts in Redis'],
    versions: [{ tech: 'Redis', range: '3.0+', note: 'Redis Cluster and hash tags are available from 3.0.' }],
    references: [
      { title: 'Redis documentation: Redis cluster specification', url: 'https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/', kind: 'official' },
      { title: 'Redis documentation: Scale with Redis Cluster', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/scaling/', kind: 'official' },
    ],
    hints: ['What decides which slot a key belongs to, and can you control which part of the key is hashed?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-ha-003',
    tags: ['persistence', 'rdb', 'aof', 'eviction', 'cache-versus-store', 'durability'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Reviewing a cache that has quietly become a data store',
    prompt:
      'Your team runs one Redis deployment: a master with two replicas managed by Sentinel, `maxmemory 8gb`, `maxmemory-policy allkeys-lru`, an RDB snapshot every 15 minutes and AOF switched off. It was introduced as a cache for product pages.\n\nOver two years it has also come to hold idempotency keys for the payments API, rate-limit counters and distributed locks. Memory usage is at 7.6 GB.\n\nYou are asked to review whether this is safe. What do you examine, and what do you recommend?',
    rubric: [
      { id: 'classify', text: 'Separates reconstructible cache data from state whose loss changes behaviour (idempotency keys, locks), and judges each use separately', weight: 3, level: 'must' },
      { id: 'eviction', text: 'Explains that `allkeys-lru` can evict idempotency keys and locks under memory pressure, without any error, and that the instance is close to its limit', weight: 3, level: 'must' },
      { id: 'persistence', text: 'States what a restart loses: up to 15 minutes with RDB only, about a second with AOF `everysec`, and that `always` fsyncs before replying at a throughput cost', weight: 2, level: 'must' },
      { id: 'async-replication', text: 'States that replication is asynchronous, so a failover can lose acknowledged writes; WAIT and min-replicas settings reduce but do not remove this', weight: 2, level: 'must' },
      { id: 'split', text: 'Recommends separate instances with different configurations: an evicting cache, and a `noeviction` state store with persistence and memory alerts', weight: 2, level: 'senior' },
      { id: 'volatile-trap', text: 'Notes that `volatile-*` policies would not protect these keys, because locks and idempotency keys carry TTLs', weight: 2, level: 'senior' },
      { id: 'per-use', text: 'Gives a per-use verdict: rate-limit counters tolerate loss; locks need fencing if correctness depends on them; payment idempotency needs a durable authority such as a unique constraint in the payments database', weight: 3, level: 'senior' },
      { id: 'restart-resync', text: 'Considers a fast master restart: it reloads an old snapshot and the replicas resynchronise to that older state', weight: 1, level: 'staff' },
      { id: 'operate', text: 'Names what to monitor (evicted keys, memory, last snapshot status, replication offsets, fork latency) and proposes a failover or restart test', weight: 2, level: 'staff' },
      { id: 'blast-radius', text: 'Raises blast radius and ownership: one deployment whose cache load can break payments, and no recorded decision about durability', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Says Redis loses everything on restart, ignoring RDB and AOF',
      'Says replicas make acknowledged writes durable',
      'Says enabling AOF makes Redis as safe as a relational database',
      'Believes an LRU policy only removes cache entries',
      'Gives one verdict for all four uses instead of judging them separately',
    ],
    explanation:
      'The configuration is reasonable for a cache and wrong for the other three uses. The review should go through three mechanisms and then give a verdict per use.\n\n**Eviction.** With `allkeys-lru`, when memory reaches `maxmemory` Redis removes approximately least-recently-used keys of any kind. An idempotency key written once and read only on a retry is a prime candidate, and so is a lock. At 7.6 of 8 GB eviction is probably already happening: check `evicted_keys`. The `volatile-*` policies do not help, because they evict among keys that have a TTL, and locks and idempotency keys have TTLs. Only `noeviction` protects them, and it makes writes fail when memory is full, which is the right behaviour for a store and the wrong one for a cache. The two roles therefore need **separate instances**.\n\n**Persistence.** RDB every 15 minutes means a restart of the master loses up to 15 minutes. AOF with `appendfsync everysec` reduces that to about a second. `always` fsyncs before replying and costs a great deal of throughput.\n\n**Replication.** It is asynchronous. A failover can drop acknowledged writes. A fast restart is worse than a failover: if the master process comes back before Sentinel reacts, it reloads the old snapshot and the replicas resynchronise to that older state.\n\n**Per use.**\n- *Product-page cache*: fine as it is.\n- *Rate-limit counters*: losing them resets limits briefly. Usually acceptable; say so explicitly.\n- *Locks*: a lost or evicted lock means two holders. Acceptable if the lock only avoids duplicate work. If correctness depends on it, the protected resource needs fencing tokens.\n- *Payment idempotency keys*: a lost key means a retried payment is executed twice. The authority must be durable, for example a unique constraint on the idempotency key in the payments database, with Redis at most a fast path in front of it.',
    productionImplications:
      'This drift is common because Redis is already there and every new use looks small. The symptoms arrive late and look unrelated: a duplicate payment during a traffic peak (eviction), two workers processing the same job after a failover (lost lock), limits that reset after a restart. Make the role of each Redis deployment explicit, give stores `noeviction` with alerts well below `maxmemory`, and monitor `evicted_keys`, `used_memory`, `rdb_last_bgsave_status` and the replication offsets of master and replicas. Then test what the configuration promises by killing the master in a staging environment and counting what was lost.',
    misconceptions: [
      {
        claim: 'Switching to `volatile-lru` protects the important keys.',
        correction: 'It protects keys without a TTL. Locks and idempotency keys have TTLs by design, so they remain candidates for eviction.',
      },
      {
        claim: 'Two replicas mean the data is stored three times and cannot be lost.',
        correction: 'Replicas receive writes asynchronously. Whatever had not arrived at the promoted replica is lost on failover.',
      },
      {
        claim: 'Eviction would show up as errors in the application.',
        correction: 'Evicted keys simply stop existing. A missing idempotency key looks exactly like a first request.',
      },
    ],
    modelAnswer:
      'I would judge the four uses separately, because the configuration is a cache configuration. Three things matter. Eviction: allkeys-lru removes any key under memory pressure, and at 7.6 of 8 gigabytes it is probably already evicting. An idempotency key that is only read on a retry is exactly what LRU throws out, and nothing errors. Volatile policies would not help, since these keys all have TTLs. Persistence: with a 15-minute snapshot a restart loses up to 15 minutes. Replication: it is asynchronous, so a failover can lose acknowledged writes.\n\nSo the cache is fine. Rate-limit counters can live with loss if we accept limits resetting. Locks are fine for avoiding duplicate work, but where correctness depends on them the resource needs fencing. Payment idempotency is the real problem: losing a key means charging twice, so the authority moves to the payments database as a unique constraint, with Redis as a fast path at most.\n\nOperationally I would split into two deployments: the cache with LRU and little or no persistence, and a state instance with noeviction, AOF everysec, memory alerts and its own capacity. And I would prove it with a failover test that counts lost writes.',
    followUps: [
      {
        prompt: 'For the state instance you choose `noeviction`. What happens when it fills up, and how do you keep that from becoming an outage?',
        difficulty: 'advanced',
        keyPoints: [
          'Commands that would add data fail with an out-of-memory error, while reads and deletes still work',
          'Every key must have a TTL sized to its purpose so that the data set is bounded by rate times retention',
          'Alert on used memory well below maxmemory and on growth rate, and plan capacity from peak write rate',
          'Decide per caller what a write failure means: reject the payment request, fail open on rate limiting',
        ],
        modelAnswer:
          'With noeviction, writes that need memory are rejected with an out-of-memory error while reads and deletes continue. That is what I want for a store, since silently dropping an idempotency key is worse than refusing a request, but it has to be engineered so it never happens in normal operation. Every key gets a TTL, so the data set is bounded by write rate times retention and I can calculate the size at peak. I alert at something like 70% of maxmemory and on growth rate. And each caller has a defined reaction: the payments API returns a retryable error, the rate limiter fails open to a local limit.',
      },
      {
        prompt: 'An engineer suggests `appendfsync always` plus `WAIT 2 50` on every payment write, to keep idempotency keys in Redis alone. How do you assess that?',
        difficulty: 'expert',
        keyPoints: [
          'appendfsync always makes the master fsync before replying, so a crash of the master alone loses nothing that was acknowledged, at a high latency and throughput cost',
          'WAIT reports how many replicas received the write; it cannot roll back the write when it returns fewer, so the client is left with an unknown outcome',
          'Replica acknowledgement is not a replica fsync, and failover is best effort: Sentinel orders candidates by priority before offset',
          'The documentation says WAIT does not make Redis strongly consistent; there is no quorum commit protocol',
          'The payment and its idempotency record should commit atomically, which only the payments database can provide',
        ],
        modelAnswer:
          'It narrows the window a lot but it does not give me what I need. With appendfsync always the master fsyncs before it replies, so losing only the master process does not lose acknowledged keys, and I pay for an fsync on every write. WAIT 2 tells me two replicas received the write, in memory, not on disk. If it returns fewer than two, the write is still applied on the master and I cannot undo it, so the client has an unknown outcome. And failover remains best effort: the documentation says explicitly that WAIT does not make Redis strongly consistent. The deeper issue is atomicity. I want "this payment was executed" and "this key was used" to commit together, and that is a unique constraint in the same database transaction as the payment. Redis can sit in front as a quick duplicate check, but it should not be the authority.',
      },
    ],
    prerequisites: ['Redis eviction policies', 'RDB snapshots and AOF', 'Asynchronous replication'],
    versions: [{ tech: 'Redis', range: '6.x to 8.x', note: 'Policy names and persistence options are stable across these versions.' }],
    references: [
      { title: 'Redis documentation: Redis persistence', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/', kind: 'official' },
      { title: 'Redis documentation: Key eviction', url: 'https://redis.io/docs/latest/develop/reference/eviction/', kind: 'official' },
      { title: 'Redis documentation: Redis replication', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/replication/', kind: 'official' },
      { title: 'Redis documentation: WAIT', url: 'https://redis.io/docs/latest/commands/wait/', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-ha-004',
    tags: ['persistence', 'rdb', 'aof', 'appendfsync', 'durability'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'What each persistence setting loses when the power fails',
    prompt:
      'A single Redis 7 instance with no replicas receives a steady stream of writes. Its host **loses power** without warning, and Redis is restarted from its files on disk. Match each persistence configuration with the writes that can be missing after the restart. Two outcomes are not used.',
    left: [
      { id: 'rdb', text: 'RDB snapshots with `save 900 1`; AOF disabled' },
      { id: 'everysec', text: '`appendonly yes`, `appendfsync everysec`' },
      { id: 'always', text: '`appendonly yes`, `appendfsync always`' },
      { id: 'no', text: '`appendonly yes`, `appendfsync no`' },
    ],
    right: [
      { id: 'since-snapshot', text: 'Everything written since the last completed snapshot, which can be many minutes of writes' },
      { id: 'one-second', text: 'About the last second of writes' },
      { id: 'none', text: 'No acknowledged write, provided the disk honours `fsync`' },
      { id: 'kernel', text: 'Whatever the kernel had not yet flushed, typically up to about 30 seconds on Linux' },
      { id: 'everything', text: 'The whole data set: Redis starts empty' },
      { id: 'last-command', text: 'Only the single command that was executing at the moment of the failure' },
    ],
    pairs: {
      rdb: 'since-snapshot',
      everysec: 'one-second',
      always: 'none',
      no: 'kernel',
    },
    explanation:
      'The question is what had reached stable storage when the power went.\n\n- **RDB only.** A snapshot is a point-in-time copy written by a forked child. `save 900 1` takes one if at least one key changed in 900 seconds. Everything after the last completed snapshot is lost, often minutes of writes, and more if snapshots have been failing.\n- **AOF, `everysec`.** Every write is appended to the file, and a background thread calls `fsync` once a second. The documentation states that about one second of data can be lost.\n- **AOF, `always`.** Redis fsyncs the appended commands before it replies to the clients (grouping concurrent writes into one fsync). A write that was acknowledged is on disk, assuming the disk does not lie about completed flushes. It is by far the slowest setting.\n- **AOF, `no`.** Redis writes to the file but never fsyncs; the operating system decides when to flush. The documentation notes that Linux normally flushes about every 30 seconds.\n\nThe scenario specifies power loss on purpose. If only the Redis **process** crashes, data already written to the kernel survives, so AOF with `everysec` or `no` loses much less. Persistence settings are about the whole machine failing.',
    productionImplications:
      'Choose persistence from the loss you can accept on a host failure, not on a process crash, and remember that replicas change the picture: with asynchronous replication, a failover can lose acknowledged writes regardless of `appendfsync`. A master configured without persistence that restarts automatically comes back empty, and its replicas then synchronise to the empty data set, which is a documented way to lose everything. Monitor `rdb_last_bgsave_status`, `aof_last_write_status` and fsync latency, and test a restore from the files you actually back up.',
    misconceptions: [
      {
        claim: 'With AOF enabled, Redis never loses acknowledged writes.',
        correction: 'Only `appendfsync always` fsyncs before replying. The default `everysec` can lose about a second on a power failure.',
      },
      {
        claim: 'RDB snapshots lose at most the configured interval.',
        correction: 'They lose everything since the last *successful* snapshot. If snapshots fail, for example because a fork fails, the loss keeps growing.',
      },
    ],
    modelAnswer:
      'It comes down to what was fsynced when the power went. With RDB only, I lose everything since the last completed snapshot, potentially many minutes. AOF with everysec loses about the last second, because the fsync runs once a second in the background. AOF with always fsyncs before replying, so no acknowledged write is lost if the disk honours fsync, at a big throughput cost. AOF with no leaves flushing to the kernel, typically up to about thirty seconds on Linux. And all of this is per instance: with asynchronous replicas, a failover can still lose acknowledged writes.',
    followUps: [
      {
        prompt: 'Why would you often run both RDB and AOF on the same instance, and which file is used on restart?',
        difficulty: 'intermediate',
        keyPoints: [
          'AOF gives a small loss window; RDB files are compact, good for backups and faster to load',
          'When both are enabled, Redis restarts from the AOF because it is the most complete',
          'Since 7.0 the AOF is multi-part, with a base file that can be in RDB format plus incremental files',
          'Backups should copy RDB files or the AOF directory consistently',
        ],
      },
    ],
    prerequisites: ['RDB snapshots and AOF', 'fsync and the page cache'],
    versions: [{ tech: 'Redis', range: '7.0+', note: 'Multi-part AOF; appendfsync semantics unchanged.' }],
    references: [
      { title: 'Redis documentation: Redis persistence', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/', kind: 'official' },
      { title: 'Redis documentation: Redis replication (safety of replication when master has persistence turned off)', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/replication/', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'redis-ha-005',
    tags: ['rdb', 'fork', 'copy-on-write', 'memory', 'misconf'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A nightly snapshot followed by rejected writes',
    prompt:
      'A Redis instance with no replicas runs on a 16 GB host that also runs a 3 GB sidecar process. Redis uses about 9.8 GB, has `maxmemory 10gb`, RDB snapshots enabled and default settings otherwise. Write traffic is heavy around 03:00, when a batch job rewrites most keys. The disk has 200 GB free.\n\nSince 03:00 the application receives errors on every write, while reads still work. Based on the evidence, what happened?',
    exhibits: [
      {
        id: 'logs',
        kind: 'code',
        language: 'plaintext',
        title: 'Redis log and kernel log, merged',
        code: code`
          03:00:01.112 redis  * 10000 changes in 60 seconds. Saving...
          03:00:01.398 redis  * Background saving started by pid 4121
          03:01:12.904 kernel Out of memory: Killed process 4121 (redis-rdb-bgsav)
          03:01:12.951 redis  # Background saving terminated by signal 9
          03:01:13.020 app    ERR MISCONF Redis is configured to save RDB snapshots, but it's currently unable to persist to disk. Commands that may modify the data set are disabled...
        `,
      },
      {
        id: 'metrics',
        kind: 'table',
        title: 'Selected metrics',
        columns: ['Metric', 'Value'],
        rows: [
          ['used_memory (Redis, before 03:00)', '9.8 GB'],
          ['Copy-on-write memory reported by the previous night\'s successful save', '2.9 GB'],
          ['Host memory in use at 03:01:10', '15.9 of 16 GB'],
          ['rdb_last_bgsave_status (now)', 'err'],
          ['stop-writes-on-bgsave-error', 'yes'],
        ],
      },
    ],
    options: [
      {
        id: 'cow',
        text: 'Pages the batch job modified during the save were duplicated by copy-on-write, the host ran out of memory and the kernel killed the snapshot child; because the last save failed, Redis refuses writes.',
        rationale:
          'Correct. Parent and child share memory after `fork`, and every page the parent modifies is copied. With most keys rewritten during a 70-second save, the copies plus Redis plus the sidecar filled the host. The failed save sets `rdb_last_bgsave_status:err`, and with `stop-writes-on-bgsave-error yes` Redis rejects writes with `MISCONF`.',
      },
      {
        id: 'fork-copies',
        text: '`fork` copied the whole 9.8 GB data set into the child before saving, which doubled memory at once; writes now fail because Redis has reached `maxmemory`.',
        rationale:
          '`fork` copies page tables, not data; memory is duplicated page by page only as pages are modified. And reaching `maxmemory` produces `OOM` errors or evictions, not `MISCONF`.',
      },
      {
        id: 'buffer-in-memory',
        text: 'The child builds the whole RDB file in memory before writing it, so a 9.8 GB data set needs another 9.8 GB; Redis rejects writes until there is space for the next snapshot.',
        rationale:
          'The child streams the snapshot to a temporary file on disk and renames it when complete. The error refers to the failed save, not to space reserved for the next one.',
      },
      {
        id: 'disk',
        text: 'The snapshot could not be written because the disk was too slow, and `MISCONF` reports that the data directory is misconfigured.',
        rationale:
          'The kernel log shows the child was killed for lack of memory, and the disk has ample space. `MISCONF` is the generic response when writes are stopped after a failed background save.',
      },
      {
        id: 'maxmemory-child',
        text: 'Redis killed its own child because the child\'s memory counted against `maxmemory`, then switched to read-only mode to protect the data.',
        rationale:
          'The kill came from the kernel out-of-memory killer, not from Redis, and `maxmemory` covers the data set of the main process, not the child\'s copy-on-write pages.',
      },
    ],
    answer: 'cow',
    explanation:
      'Read the evidence in order.\n\n1. At 03:00:01 a save point triggers and Redis **forks** a child to write the snapshot. Right after `fork`, parent and child share all memory pages.\n2. The batch job keeps rewriting keys. Each page the parent modifies while the child is alive must be **copied** so that the child keeps seeing the snapshot (copy-on-write). The previous night already needed 2.9 GB of copies; tonight the job touches more pages for longer.\n3. Redis (9.8 GB) plus the sidecar (3 GB) plus the growing copies reach the 16 GB of the host. The kernel **out-of-memory killer** kills process 4121, the child (its name truncated to 15 characters).\n4. Redis records the failed save (`rdb_last_bgsave_status:err`). With the default `stop-writes-on-bgsave-error yes`, it rejects commands that modify data with **`MISCONF`**, so that the operator notices that persistence is broken instead of silently losing durability. Reads are unaffected.\n\nWrites resume after a successful save, or if the setting is changed. The underlying fix is memory headroom: Redis needs room for its data **plus** copy-on-write during saves, which can approach the size of the data set when most pages are written during a snapshot. Also make sure transparent huge pages are disabled, since with huge pages a small write copies a much larger page, and set `vm.overcommit_memory=1` as the Redis documentation recommends so that `fork` itself does not fail.',
    productionImplications:
      'Size hosts for peak copy-on-write, not for `used_memory`: the rule of thumb of keeping `maxmemory` well below physical memory exists because of fork-based persistence and replication full syncs, which also fork. Schedule batch rewrites away from save points, or trigger the snapshot from a replica instead of the master. Alert on `rdb_last_bgsave_status`, `latest_fork_usec` and host memory. Turning off `stop-writes-on-bgsave-error` restores availability but hides failed persistence; do it only with monitoring that catches failed saves.',
    misconceptions: [
      {
        claim: '`fork` doubles Redis memory immediately.',
        correction: 'It copies page tables. Data pages are copied lazily, only when the parent modifies them while the child runs.',
      },
      {
        claim: 'A `MISCONF` error means the configuration file is wrong.',
        correction: 'It means a background save failed and Redis is configured to stop accepting writes until persistence works again.',
      },
    ],
    modelAnswer:
      'The snapshot forks a child, and parent and child share pages until the parent modifies them. The batch job rewrites most keys during the save, so copy-on-write duplicates a large part of the 9.8 GB; with the 3 GB sidecar the host runs out of memory and the kernel kills the child, which is pid 4121 in the kernel log. The save fails, and with stop-writes-on-bgsave-error at its default of yes, Redis refuses writes with MISCONF while reads continue. The fix is headroom for copy-on-write, moving the batch away from save points or snapshotting from a replica, and alerting on the bgsave status.',
    followUps: [
      {
        prompt: 'What would change if this instance had a replica and you moved RDB snapshots to the replica?',
        difficulty: 'advanced',
        keyPoints: [
          'The master no longer forks for snapshots, so its copy-on-write and fork latency disappear in normal operation',
          'The master still forks for a full resynchronisation of a replica (unless diskless replication is used, which still forks)',
          'The replica needs the same memory headroom for its own snapshots',
          'Persistence now depends on replication lag: the replica\'s snapshot may miss the most recent writes',
        ],
      },
    ],
    prerequisites: ['RDB snapshots', 'fork and copy-on-write', 'Linux OOM killer'],
    versions: [{ tech: 'Redis', range: '6.x to 8.x', note: 'stop-writes-on-bgsave-error defaults to yes.' }],
    references: [
      { title: 'Redis documentation: Redis persistence (snapshotting, how it works)', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/', kind: 'official' },
      { title: 'Redis documentation: Diagnosing latency issues (fork and transparent huge pages)', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/', kind: 'official' },
      { title: 'Redis documentation: Redis administration', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/admin/', kind: 'official' },
    ],
    hints: ['Which process did the kernel kill, and why would it need more memory as the night went on?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'redis-ha-006',
    tags: ['redis-cluster', 'network-partition', 'failover', 'data-loss', 'node-timeout'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Redis Cluster when one availability zone is cut off',
    prompt:
      'A Redis Cluster has three masters (M1, M2, M3) and three replicas, spread over three availability zones: zone A holds M1 and the replica of M3, zone B holds M2 and the replica of M1, zone C holds M3 and the replica of M2. `cluster-node-timeout` is 15 seconds. Application instances run in all three zones and use Redis for shopping carts.\n\nZone C is cut off from zones A and B for **two minutes**; application instances inside zone C keep serving users. Explain what happens on each side of the partition, during and after it, which writes are lost, and what you would change.',
    rubric: [
      { id: 'majority-side', text: 'Majority side (A and B, two of three masters): after the node timeout plus an election, M3\'s replica in zone A is promoted, and M3\'s slots become writable again there', weight: 3, level: 'must' },
      { id: 'minority-side', text: 'Minority side: M3 keeps accepting writes from zone C clients until it has been cut off from the majority for the node timeout, then refuses writes; zone C clients cannot reach M1 or M2 at all', weight: 3, level: 'must' },
      { id: 'lost-writes', text: 'Identifies the lost writes: those accepted by M3 in the first seconds of the partition, which are discarded when M3 rejoins as a replica of the promoted node (last failover wins)', weight: 3, level: 'must' },
      { id: 'async', text: 'Explains the cause: asynchronous replication, with no quorum commit, so the cluster gives best-effort write safety', weight: 2, level: 'must' },
      { id: 'unavailability', text: 'Describes unavailability during the partition: M3\'s slots unwritable on the majority side until promotion, and most of the key space unavailable to zone C clients for the whole two minutes', weight: 2, level: 'senior' },
      { id: 'replica-placement', text: 'Checks replica placement: each master\'s replica is in another zone, which is what makes failover possible; notes that after the failover zone C holds no master (M3 returns as a replica) and zone A holds two (M1 and the promoted replica of M3)', weight: 1, level: 'senior' },
      { id: 'mitigations', text: 'Proposes mitigations with their costs: `WAIT` for important writes, `min-replicas-to-write`, a shorter node timeout, routing zone-C traffic away during the partition, keeping carts in a durable store if loss matters', weight: 2, level: 'senior' },
      { id: 'coverage', text: 'Mentions `cluster-require-full-coverage` (and `cluster-allow-reads-when-down`) as the choice between serving the covered part of the key space and stopping entirely when slots have no master', weight: 1, level: 'staff' },
      { id: 'business', text: 'Translates into business impact and decides whether losing seconds of cart updates is acceptable, versus the cost of a consensus-backed store', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Claims Redis Cluster never loses acknowledged writes because every master has a replica',
      'Believes both sides keep accepting writes for the whole partition and merge afterwards',
      'Believes the minority master is failed over immediately when the partition starts',
      'Ignores the clients inside the isolated zone',
    ],
    explanation:
      'Redis Cluster uses asynchronous replication and failover by a majority of masters, with "last failover wins" as the only merge rule. The cluster specification describes exactly this case.\n\n**Majority side (zones A and B).** M1 and M2 are reachable, so their slots keep working. M3 is unreachable; after `cluster-node-timeout` (15 s) it is flagged as failing by a majority of masters, and its replica in zone A wins an election (usually a second or two). M3\'s slots are then served by the new master in zone A. Between the start of the partition and the promotion, writes for M3\'s slots from zones A and B fail.\n\n**Minority side (zone C).** M3 still receives writes from application instances in zone C and acknowledges them. The specification says a master that cannot reach the majority for the node timeout **stops accepting writes**, so after about 15 seconds M3 refuses them. Zone C clients cannot reach M1 or M2 at all, so most of the key space is unavailable there for the whole two minutes.\n\n**After the partition.** M3 learns of the newer configuration and rejoins as a **replica** of the promoted node. Its data set is replaced, so every write it accepted in the first ~15 seconds of the partition, and anything it had not replicated before the cut, is lost. The specification calls this window larger for clients on the minority side, and says a master that has just rejoined keeps refusing writes for a short time while the other nodes learn the new configuration.\n\n**What to change, with costs.**\n\n- `WAIT 1 <timeout>` after important writes reduces loss of writes that did not reach a replica, but cannot help a minority master whose replica is on the other side.\n- `min-replicas-to-write 1` with a small `min-replicas-max-lag` makes M3 stop accepting writes within seconds when it loses its replica, shrinking the minority window at the price of availability.\n- A shorter node timeout shortens both the unavailability and the loss window, at the risk of failovers during brief network blips.\n- Route users away from an isolated zone at the load balancer, so fewer writes go to the minority master.\n- If losing seconds of cart updates is unacceptable, keep the cart in a store with synchronous quorum replication and use Redis as a cache in front of it.',
    productionImplications:
      'Test the partition, not just a node crash: crashes lose writes only within the replication lag, but partitions with clients on the minority side lose everything accepted until the node timeout. Watch topology after recovery, since failovers leave masters unevenly spread over zones and a second zone failure then hurts more; rebalance with manual failovers. Make the decision about carts explicit: for many shops a few seconds of lost cart edits are acceptable, for payment state they are not.',
    misconceptions: [
      {
        claim: 'A master on the minority side stops accepting writes as soon as the partition begins.',
        correction: 'It keeps accepting them until it has been unable to reach the majority for the node timeout; those writes are lost if it is failed over.',
      },
      {
        claim: 'When the partition heals, Redis Cluster merges writes made on both sides.',
        correction: 'There is no merge. The last elected master\'s data set wins and the old master\'s divergent writes are discarded.',
      },
      {
        claim: '`WAIT` makes Redis Cluster strongly consistent.',
        correction: 'It reports how many replicas received a write, and a failover can still lose it; the cluster specification describes write safety as best effort.',
      },
    ],
    modelAnswer:
      'Zone A and B hold two of the three masters, so they are the majority. M1 and M2 keep working. M3 is unreachable from there; after the fifteen second node timeout the majority marks it as failed and its replica in zone A is elected, a second or two later. Until then, writes for M3\'s slots fail on that side.\n\nIn zone C, M3 is still alive and the local app instances keep writing to it, and it acknowledges them, but only for its own slots; M1 and M2 are unreachable from there. After fifteen seconds without the majority, M3 stops accepting writes. When the partition heals, M3 sees the newer configuration and rejoins as a replica of the promoted node, which discards everything it accepted in those first fifteen seconds. That is the loss: there is no merge, last failover wins, because replication is asynchronous and there is no quorum commit.\n\nTo reduce it, I can make M3 stop earlier with min-replicas-to-write, use WAIT on important writes, shorten the node timeout if the network is stable, and drain an isolated zone at the load balancer. If losing a few seconds of cart edits is unacceptable, the cart belongs in a store with quorum replication and Redis becomes a cache in front of it. After the incident I would also rebalance, since zone A now holds two masters.',
    followUps: [
      {
        prompt: 'The team sets `min-replicas-to-write 1` and `min-replicas-max-lag 5`. Walk through the same partition again. What changes, and what new failure mode appears?',
        difficulty: 'expert',
        keyPoints: [
          'M3 loses contact with its replica in zone A at the start of the partition and stops accepting writes after about 5 seconds instead of 15',
          'The window of writes that will be discarded shrinks to roughly the lag limit',
          'New failure mode: any master whose replica is down or lagging rejects writes even without a partition, for example during replica maintenance',
          'It still does not protect writes that reached the master but not the replica within the lag window',
        ],
        modelAnswer:
          'At the start of the partition M3 can no longer hear from its replica, which is in zone A. With a maximum lag of five seconds it stops accepting writes after about five seconds rather than waiting for the fifteen-second node timeout, so the writes that will later be thrown away shrink to roughly five seconds\' worth. The cost is availability in normal operation: whenever a master\'s only replica is down for maintenance, lagging or being resynchronised, that master rejects writes for its slots even though nothing is partitioned. And it is still not synchronous replication; writes inside the lag window can still be lost. I would accept it if bounded loss matters more than write availability during replica problems, and I would run two replicas per master so that one replica\'s maintenance does not stop writes.',
      },
    ],
    prerequisites: ['Redis Cluster slots and failover', 'Asynchronous replication', 'Network partitions'],
    versions: [{ tech: 'Redis', range: '3.0+', note: 'Redis Cluster failure detection, failover and write safety as described in the cluster specification.' }],
    references: [
      { title: 'Redis documentation: Redis cluster specification (write safety, availability, failure detection)', url: 'https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/', kind: 'official' },
      { title: 'Redis documentation: Scale with Redis Cluster', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/scaling/', kind: 'official' },
      { title: 'Redis documentation: WAIT', url: 'https://redis.io/docs/latest/commands/wait/', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions', 'explanation', 'rubric'], limitations: 'Cluster behaviour checked against the cluster specification and replication documentation. Mitigation and business advice is judgement, read for balance, not verified.', fingerprint: '60bda824e5fa3042' },
  },
])
