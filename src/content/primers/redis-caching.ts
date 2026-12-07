import { definePrimers } from '@/content/define'

export default definePrimers('redis-caching', [
  {
    subtopic: 'data-structures-expiry',
    summary:
      'Redis is an in-memory server of typed data structures, not just a string cache. The type determines the commands, the memory cost and the complexity, and choosing the right one (a sorted set for a leaderboard, a hash for an object, a stream for a log) is most of the design.\n\nCommands execute one at a time on the main thread, which makes each command atomic and makes one slow command a latency event for every client. Memory is finite, so **expiry** and **eviction** decide what happens when data outlives its welcome.',
    keyPoints: [
      'The core types: strings, hashes, lists, sets, sorted sets, streams, plus bitmaps, HyperLogLog (approximate distinct count) and geospatial indexes. Sorted sets give rank and range queries in O(log N), plus the number of elements returned for a range.',
      'Single command execution is atomic. `MULTI`/`EXEC` queues commands and runs them without interleaving, but it has no rollback, and `WATCH` provides optimistic checks. A Lua script (`EVAL`) is atomic as a whole and lets you read, decide and write without a race.',
      'A long Lua script or an O(N) command such as `KEYS *`, `SMEMBERS` on a huge set or `DEL` of a huge key blocks the server. Use `SCAN` and its relatives for iteration and `UNLINK` for asynchronous deletion.',
      '**Expiry** is lazy (checked on access) plus an active cycle that samples keys with a TTL. Expired keys can therefore occupy memory briefly. `SET` without an expiry option removes an existing TTL unless `KEEPTTL` is given.',
      '**Eviction** applies when `maxmemory` is reached, per `maxmemory-policy`: `noeviction` (writes that add data fail; the default), `allkeys-lru`, `allkeys-lfu`, `allkeys-random`, and `volatile-*` variants that only touch keys with a TTL, including `volatile-ttl`. LRU and LFU are approximations based on sampling. `maxmemory` itself defaults to 0 (no limit) on 64-bit builds.',
      'In Redis Cluster every key a script or transaction touches must be in the same hash slot, so scripts must receive keys through `KEYS` and related keys need a hash tag such as `{user:1}`.',
      'Big keys hurt: one huge hash or list is slow to read, delete and replicate, and it makes memory use and latency uneven across a cluster.',
    ],
    pitfalls: [
      'Running a cache with `volatile-lru` while writing keys without TTLs. Nothing is eligible for eviction, and the instance starts returning out-of-memory errors.',
      'Using `KEYS` or an unbounded `HGETALL` in production code. It works on a test dataset and stalls the server on the real one.',
      'Doing check-then-set with separate commands from the client. Another client interleaves between them. Use an atomic command, `SET ... NX`, or a script.',
      'Believing `MULTI` rolls back on error. A failing command inside it does not undo the others that already ran.',
      'Setting `EXPIRE` in a separate command after `SET`. A crash in between leaves a key that never expires. Use `SET key value EX seconds`.',
    ],
    interviewAngle:
      'Interviewers give a feature (leaderboard, session store, unique visitors, job queue) and ask which structure fits and what it costs. A strong answer maps the need to a type with its complexity, uses atomic primitives instead of client-side read-modify-write, and states the eviction policy and TTL strategy. Staff-level answers consider the single-threaded model, big-key risk and how the design behaves under Cluster slot rules.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Redis documentation (8.x pages). The big-key remark rests on command complexity, not on a documentation sentence. Interview advice was read for balance, not verified.', fingerprint: '6e6b919e5c070f8e' },
  },
  {
    subtopic: 'caching-patterns',
    summary:
      'A cache trades freshness for latency and load, and each pattern defines who is responsible for filling it and keeping it correct. **Cache-aside** (the application reads the cache, falls back to the database and populates the cache) is the common default; read-through, write-through and write-behind move that responsibility into the cache layer.\n\nThe hard part is not the happy path. It is **invalidation** and the three load failure modes: stampede, penetration and avalanche.',
    keyPoints: [
      'Cache-aside: read the cache, on a miss read the source and set the cache. On a write, update the database and then **delete** the key. Deleting is safer than updating the cache: a delete is idempotent, and the next read repopulates the key from the source.',
      'Write-through writes to cache and store together, so reads are fresh at the cost of write latency. **Write-behind** acknowledges after the cache and flushes to the store later: fast, but data can be lost if the cache fails before the flush.',
      'A race remains even with delete-on-write: a reader that missed before the write can set an old value after the delete. A TTL is the backstop that bounds how long such a value lives.',
      'A **stampede** (thundering herd) is many requests missing one hot key at once and hitting the database. Mitigate with a per-key lock or single-flight, serving stale while one caller refreshes, or probabilistic early refresh.',
      '**Penetration** is repeated requests for keys that do not exist, which always miss. Cache the negative result with a short TTL, or reject impossible keys with a Bloom filter.',
      'An **avalanche** is many keys expiring together, or the cache going down, so the database takes the whole load. Add jitter to TTLs, warm the cache, and protect the database with limits and load shedding.',
      'A **hot key** concentrates load on one shard. Mitigate with a small local in-process cache, or by splitting the value across several keys and picking one at random.',
    ],
    pitfalls: [
      'Updating the cache and the database separately and assuming they stay equal. A failure between the two, or a concurrent writer, leaves them different with no repair other than the TTL.',
      'Giving every key the same fixed TTL, set at deploy time. They all expire together and produce an avalanche.',
      'Caching without a plan for the cache being unavailable. If every request falls through to the database, the cache failure becomes a database outage.',
      'Caching user-specific or permission-sensitive data under a key that does not include the user or tenant, which serves one person\'s data to another.',
      'Treating the cache as a source of truth in write-behind without durability, then losing acknowledged writes.',
    ],
    interviewAngle:
      'Interviewers ask which pattern you would use for a given read/write ratio and staleness tolerance, then ask what breaks. A strong answer picks cache-aside by default, explains delete-versus-update and the remaining race, and names stampede, penetration and avalanche with a specific mitigation for each. It also quantifies the acceptable staleness and says what the system does when the cache is cold or down.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions'], limitations: 'Cache-aside, write-through, TTL, leases and early refresh checked against sources. Write-behind semantics, avalanche and hot-key mitigations are practice with no primary source read; read for balance, not verified.', fingerprint: '82b4a3b90235bdc0' },
  },
  {
    subtopic: 'persistence-ha',
    summary:
      'Redis keeps its dataset in memory and offers two persistence mechanisms and several availability topologies, each with a different failure profile. None of them makes it a strongly consistent store: replication is asynchronous, so a failover can lose writes that the client was told succeeded.\n\nKnowing what is lost and when is the point. The answer differs between a cache, where loss is tolerable, and a store holding state that cannot be rebuilt.',
    keyPoints: [
      '**RDB** takes point-in-time snapshots by forking the process. Restart is fast and the file is compact, but everything since the last snapshot is lost. The fork uses copy-on-write and can cause a latency spike and memory growth on a large, write-heavy instance.',
      '**AOF** logs every write command. The `appendfsync` setting decides durability: `always` (safest, slowest), `everysec` (the default; can lose about a second of writes) or `no` (the operating system decides). The log is periodically rewritten to compact it.',
      'Running RDB and AOF together is common: AOF for durability, RDB for backups and fast restores. On restart, AOF is preferred when enabled, since it is the more complete record.',
      'Replication is asynchronous: a replica receives a stream of writes from its primary after they are acknowledged. A failover can lose the writes the replica had not yet received. `WAIT` can make a client wait for replicas but does not make the system consistent.',
      '**Sentinel** monitors a primary and its replicas, a quorum of sentinels agrees the primary is down, a majority of sentinels authorizes a failover, and clients ask sentinels for the current primary. Use at least three, in independent failure domains. It gives availability, not sharding.',
      '**Cluster** shards the keyspace into 16384 hash slots (`CRC16(key) mod 16384`) across primaries, each with replicas. Clients follow `MOVED` and `ASK` redirections. Multi-key operations work only for keys in the same slot.',
      'A partitioned old primary may keep accepting writes that are discarded when it rejoins as a replica. `min-replicas-to-write` limits that window by refusing writes when too few replicas are in contact.',
    ],
    pitfalls: [
      'Treating Redis with `appendfsync everysec` and replicas as a durable, consistent database. Acknowledged writes can still disappear on a crash or failover.',
      'Running persistence on a primary with no memory headroom. The fork and copy-on-write during a snapshot or rewrite can push the host into swapping or an out-of-memory kill.',
      'Deploying fewer than three Sentinels, or placing all of them in one failure domain. Failover needs a majority of Sentinels to be reachable, so two Sentinels or one shared failure domain defeat the purpose.',
      'Using multi-key commands, transactions or scripts across keys in Cluster without hash tags, then meeting `CROSSSLOT` errors in production.',
      'Never testing restore. A backup that was never loaded is a hope, and a restart after a long uptime can take far longer than assumed.',
    ],
    interviewAngle:
      'Interviewers ask what happens to your data when the primary dies, and whether you can lose a write. A strong answer separates durability (RDB, AOF, fsync policy) from availability (replication, Sentinel, Cluster) and says plainly that asynchronous replication can lose acknowledged writes. It matches the setup to the use: cache, session store or primary data store, and notes the Cluster constraints on multi-key operations. Staff-level answers include the fork and memory headroom risk.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Redis persistence, replication, Sentinel and cluster documentation (8.x pages). Interview angle and pitfalls were read for balance, not verified.', fingerprint: 'f4ab678e29d9fa82' },
  },
  {
    subtopic: 'locks-limits-idempotency',
    summary:
      'Redis is often used for coordination: locks between instances, rate limits across a fleet, idempotency records and shared sessions. It is good at this because its commands are atomic and fast, but each use has a sharp edge, usually involving time: a lease that expires while the holder is still working, a window boundary, or a TTL shorter than the retry.\n\nThe discipline is to be explicit about what the mechanism guarantees. A Redis lock is an efficiency tool unless the protected resource also checks a fencing token.',
    keyPoints: [
      'A simple lock is `SET key token NX PX ttl`. The token is unique per holder, and release must be atomic and conditional (a Lua script that deletes only if the value matches, or `DELEX key IFEQ token` from Redis 8.4), otherwise a holder can delete a lock that now belongs to someone else.',
      'A lease expires after its TTL even if the holder is paused (a long GC pause, a slow call). Then two processes believe they hold the lock. Renewing helps but cannot rule it out.',
      '**Fencing tokens**: the lock service issues a monotonically increasing number with each grant and the protected resource rejects writes with a lower number than it has seen. This is what makes a lock safe for correctness. Redis alone does not give it.',
      'Redlock acquires locks on several independent Redis nodes and relies on bounded clock drift and timing assumptions. It is debated for correctness use; for mutual exclusion that must never fail, use a consensus-backed system or a database constraint.',
      'Rate limiting algorithms: fixed window (cheap, allows up to double the limit across a boundary), sliding window log (exact, memory per request), sliding window counter (approximate, cheap), **token bucket** (allows bursts, controls average rate) and leaky bucket (smooths output).',
      'A rate limiter\'s check and update must be atomic: a Lua script, or `MULTI` with `INCR` and `EXPIRE`. An `INCR` followed by a separate client-side `EXPIRE` can leave a counter without a TTL if the client fails in between, and read-then-write lets concurrent requests all pass.',
      '**Idempotency keys**: store the key with `SET NX`, with a state of in-progress or completed and the stored response, scoped to the client and operation. A retry with the same key returns the stored result. A TTL must outlast any plausible retry window.',
    ],
    pitfalls: [
      'Using a Redis lock for correctness, for example to prevent double payment, with no fencing or database check behind it. A paused holder resumes and writes after its lease expired.',
      'Releasing a lock with a plain `DEL`. After expiry it removes a lock held by another process.',
      'Picking a fixed-window limit and being surprised by a burst of twice the limit at the window edge.',
      'Idempotency records that are written only after the work finishes. Two concurrent retries both pass the check. Record the key as in progress first.',
      'Failing open on Redis outage for rate limiting without deciding it on purpose. The choice between fail-open and fail-closed belongs to the product, not to a default exception handler.',
    ],
    interviewAngle:
      'The probe is "is this lock safe", usually with a paused process or a failover in the story. A strong answer shows the token check on release, explains lease expiry, introduces fencing tokens and says where the final check must live. For limits it compares algorithms by burst behaviour and memory, and keeps the check atomic. For idempotency it covers in-progress state, scope, TTL and what the retry returns.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Locks, release script, INCR rate-limit pattern and idempotency keys checked against sources. Rate-limit algorithm comparison is derived from definitions, not sourced; fail-open advice is guidance, not verified.', fingerprint: 'b984d1544c7850bf' },
  },
])
