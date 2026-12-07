import { code, defineQuestions } from '@/content/define'

export default defineQuestions('redis-caching', 'caching-patterns', [
  {
    id: 'redis-patterns-001',
    tags: ['cache-aside', 'invalidation', 'race-condition', 'write-path'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A cached price that disagrees with the database after two updates',
    prompt:
      '`ProductPriceService` keeps prices in Redis in front of the database. Two back-office requests change the price of the same product within a few milliseconds of each other: first to 19.99, then to 21.99. The database correctly ends at 21.99, yet the API serves 19.99 for the next 30 minutes. No `getPrice` call for that product was in flight at the time.\n\nSelect the **one line** that makes this outcome possible.',
    snippet: {
      language: 'java',
      code: code`
        public class ProductPriceService {
            private static final Duration TTL = Duration.ofMinutes(30);

            public Price getPrice(long productId) {
                String key = "price:" + productId;
                Price cached = cache.get(key);
                if (cached != null) {
                    return cached;
                }
                Price fromDb = priceRepository.findById(productId);
                cache.set(key, fromDb, TTL);
                return fromDb;
            }

            public void updatePrice(long productId, BigDecimal amount) {
                Price updated = priceRepository.update(productId, amount);  // commits
                cache.set("price:" + productId, updated, TTL);
            }
        }
      `,
    },
    answer: [17],
    lineNotes: {
      '2': 'A shorter TTL shortens the time the wrong price is served. It does not remove the interleaving that puts the wrong price there.',
      '11': 'Populating on a miss can also race with a writer, but the prompt rules it out: no read was in flight. This line is the residual risk after the fix, not the cause here.',
      '16': 'The database update is correct, and the database ends with the right value. The problem is what happens to the cache afterwards.',
    },
    explanation:
      'Line 17 writes the new value into the cache after the database commit. The database orders the two updates, but nothing orders the two cache writes the same way:\n\n1. Request 1 commits 19.99.\n2. Request 2 commits 21.99.\n3. Request 2 runs `cache.set(..., 21.99)`.\n4. Request 1, delayed by a few milliseconds (thread scheduling, a GC pause, a slower connection), runs `cache.set(..., 19.99)`.\n\nThe cache now holds the value of the earlier commit and keeps it until the TTL expires. The database and the cache are two systems without a shared transaction, so "the last writer" can be a different request in each of them.\n\nThe usual fix is to **invalidate instead of update**: replace line 17 with a delete of the key. Deletes commute. Whichever order the two deletes arrive in, the key is gone and the next read reloads the committed value. A delete also avoids caching values that nobody reads.\n\nDelete-after-write is not perfect either. A reader that missed the cache and read the old row just before the commit can write that old value back after the delete (line 11). That needs a miss, a database read and a cache write to straddle the commit and the delete, which is far rarer than two overlapping writers, and the TTL bounds how long it lasts.',
    productionImplications:
      'This defect passes every single-threaded test and appears only when the same key is written concurrently: bulk price imports, retried admin requests, two instances consuming the same change event. Nothing errors, so customers find it. When reviewing cache code, read the write path first: a `set` after a database write is a warning sign unless the value carries a version and the cache write is conditional on it. Choose the TTL as the answer to "how long may this be wrong if invalidation fails", not as the main freshness mechanism, and compare a sample of cached entries with the database to measure real staleness.',
    misconceptions: [
      {
        claim: 'Writing the new value into the cache on update is safer than deleting, because the cache is never empty.',
        correction:
          'It is faster on the happy path, but the order of two cache writes is not tied to the order of the two commits, so the older value can win. A delete gives the same result in either order.',
      },
      {
        claim: 'A TTL makes cache-aside eventually consistent, so write races do not matter.',
        correction:
          'The TTL only bounds how long the wrong value is served. Thirty minutes of a wrong price is an incident. The TTL is the backstop for failed or raced invalidation, not a substitute for it.',
      },
    ],
    modelAnswer:
      'The bug is the set on the update path. The two requests commit in one order, but their cache writes can land in the other order, because nothing ties the cache write to the commit. So the database ends at 21.99 and the cache at 19.99 until the TTL runs out. I would delete the key after the commit instead of setting it: deletes are idempotent and order does not matter, and the next read reloads the committed value. That still leaves a narrow race with a reader that loaded the old row just before the commit, so I keep a TTL as a backstop, and for data where even that is too much I would version the entries or drive invalidation from the change log.',
    followUps: [
      {
        prompt: 'After switching to delete-after-write, which interleaving can still leave a stale value in the cache, and why is it much less likely?',
        difficulty: 'intermediate',
        keyPoints: [
          'A reader misses, reads the old row, then the writer commits and deletes, then the reader sets the old value',
          'It requires a cache miss at the moment of a write, and the read path to be slower than the write path',
          'Reads normally take less time than a write plus a delete, and hot keys are rarely missing',
          'The TTL bounds the damage; versioned or leased sets remove it',
        ],
      },
      {
        prompt: 'The database commit succeeds but the cache delete fails because Redis is briefly unreachable. What are the options?',
        difficulty: 'advanced',
        keyPoints: [
          'The two operations cannot be made atomic; rolling back the commit is not possible once it has happened',
          'Retry the delete with backoff, from a durable place if the process may die (outbox row or change data capture feeding an invalidator)',
          'A TTL sized to the tolerated staleness is the last line of defence',
          'Deleting before the write does not help: a concurrent reader re-caches the old value immediately',
        ],
      },
    ],
    prerequisites: ['Cache-aside read path', 'Race conditions between two systems'],
    versions: [],
    references: [
      {
        title: 'Scaling Memcache at Facebook (Nishtala et al., NSDI 2013)',
        url: 'https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala',
        kind: 'paper',
        locator: 'Section 3.1, invalidation by delete and leases',
      },
      {
        title: 'AWS Builders\' Library: Caching challenges and strategies',
        url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/',
        kind: 'article',
      },
    ],
    hints: ['The database ordered the two updates correctly. What orders the two cache writes?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-patterns-002',
    tags: ['cache-penetration', 'cache-avalanche', 'cache-stampede', 'hot-key', 'negative-caching'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Four ways a cache stops protecting the database',
    prompt:
      'A catalogue service uses cache-aside with Redis Cluster in front of a relational database. Each situation on the left overloads something in a different way. Match it with the mitigation that **most directly** addresses its cause. Two mitigations are not used.',
    left: [
      {
        id: 'penetration',
        text: 'A crawler requests product ids that do not exist. Each request misses the cache and queries the database, which finds no row, so nothing is cached and the next request does the same.',
      },
      {
        id: 'avalanche',
        text: 'A nightly job loads two million keys, each with a TTL of exactly 6 hours. At 06:00 the hit ratio collapses for several minutes and the database saturates.',
      },
      {
        id: 'stampede',
        text: 'One very popular key holds a home-page aggregate that takes 2 seconds to compute. When it expires, hundreds of concurrent requests miss together and all start the same computation.',
      },
      {
        id: 'hot-key',
        text: 'One key that never expires is read so often that the single shard owning it is saturated on CPU and network, while the other shards are nearly idle.',
      },
    ],
    right: [
      { id: 'negative', text: 'Cache the "not found" result with a short TTL, or reject impossible ids with a Bloom filter' },
      { id: 'ttl-jitter', text: 'Add a random spread to each key\'s TTL' },
      { id: 'single-flight', text: 'Let one caller per key recompute while the others wait or are served the previous value' },
      { id: 'local-copy', text: 'Serve the key from a short-lived in-process cache, or spread reads over replicas or several copies of the key' },
      { id: 'lfu', text: 'Change `maxmemory-policy` to `allkeys-lfu`' },
      { id: 'aof', text: 'Enable AOF persistence with `appendfsync always`' },
    ],
    pairs: {
      penetration: 'negative',
      avalanche: 'ttl-jitter',
      stampede: 'single-flight',
      'hot-key': 'local-copy',
    },
    explanation:
      'The four problems look alike on a dashboard (database load rises) but have different causes.\n\n- **Penetration**: the requested data does not exist, so a plain cache-aside read never has anything to store and every request reaches the database. Caching the negative result, with a short TTL so that a later insert becomes visible, or filtering impossible keys before the lookup, closes the hole.\n- **Avalanche**: many *different* keys expire in the same instant because they were written together with the same TTL. Randomising the TTL (for example 6 hours plus or minus 10%) spreads the reloads over time.\n- **Stampede** (also called dogpile): *one* expensive key expires and many callers recompute it concurrently. The fix is to make recomputation exclusive per key: a single-flight in the process, a short lock in Redis, or refreshing shortly before expiry while still serving the old value.\n- **Hot key**: nothing expires. The key is simply read more often than one shard can serve, and sharding cannot help because one key lives in one slot. A small in-process cache with a TTL of a second or two, replica reads, or several suffixed copies of the key spread the load.\n\nAn eviction policy decides what is removed under memory pressure and persistence decides what survives a restart. Neither changes any of these four dynamics.',
    productionImplications:
      'Diagnose before mitigating, because the fixes do not transfer. TTL jitter does nothing for a single hot key that expires; a per-key lock does little when two million distinct keys expire together; negative caching without a short TTL hides newly created records. Useful signals: hit ratio split by key prefix, the ratio of misses that find no row, per-shard CPU and network, and `redis-cli --hotkeys` (which needs an LFU policy). Negative caching and Bloom filters also need an answer for unbounded key spaces, since an attacker can fill the cache with negative entries.',
    misconceptions: [
      {
        claim: 'Penetration, avalanche and stampede are three names for the same thing.',
        correction:
          'They differ in what misses: keys that can never be cached, many keys that expire together, or one expensive key requested by many callers. Each needs a different mitigation.',
      },
      {
        claim: 'Adding shards to Redis Cluster relieves a hot key.',
        correction: 'A key maps to exactly one slot and therefore one master. More shards spread other keys, not the hot one.',
      },
    ],
    modelAnswer:
      'I separate them by what is missing. Penetration is requests for data that does not exist, so nothing is ever cached; I cache the negative result briefly or filter with a Bloom filter. Avalanche is many keys expiring at once, typically after a bulk load with one TTL, so I add jitter to the TTL. A stampede is one expensive key expiring under high concurrency, so I make the recomputation single-flight and serve the stale value meanwhile. A hot key is not an expiry problem at all: one key is beyond what a shard can serve, so I put a very short local cache in front of it or spread reads over replicas or key copies.',
    followUps: [
      {
        prompt: 'What can go wrong with a Redis lock used to protect recomputation of an expensive key, and what would you use instead or in addition?',
        difficulty: 'advanced',
        keyPoints: [
          'If the lock holder dies or is slow, waiters either pile up or all time out; the lock needs a TTL and waiters need a fallback',
          'Serving the previous value while one caller refreshes (stale-while-revalidate) avoids making anyone wait',
          'Probabilistic early refresh recomputes shortly before expiry without any lock',
          'An in-process single-flight removes duplicate work inside each instance at no network cost',
        ],
      },
      {
        prompt: 'Negative caching is in place. A product is created and customers get "not found" for it. What happened and how do you prevent it?',
        difficulty: 'advanced',
        keyPoints: [
          'A negative entry for that id was cached before the product existed and is still within its TTL',
          'Keep negative TTLs short, and delete the key on create just as on update',
          'A Bloom filter must be updated on create; false positives are harmless, missing entries are not',
        ],
      },
    ],
    prerequisites: ['Cache-aside', 'TTL and expiry', 'Redis Cluster sharding'],
    versions: [],
    references: [
      {
        title: 'AWS Builders\' Library: Caching challenges and strategies',
        url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/',
        kind: 'article',
      },
      {
        title: 'Optimal Probabilistic Cache Stampede Prevention (Vattani, Chierichetti, Lowenstein)',
        kind: 'paper',
        locator: 'Proceedings of the VLDB Endowment, volume 8, number 8, 2015',
      },
      { title: 'Redis documentation: Key eviction', url: 'https://redis.io/docs/latest/develop/reference/eviction/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-patterns-003',
    tags: ['write-through', 'write-behind', 'durability', 'trade-offs'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Write-through or write-behind for a points balance',
    prompt:
      'A loyalty service keeps each member\'s points balance in PostgreSQL, the system of record, with Redis in front. Database writes take up to 40 ms at the 99th percentile and the team wants faster acknowledgements.\n\n- **Option A, write-through:** the service writes to PostgreSQL, then updates Redis, then acknowledges the caller.\n- **Option B, write-behind:** the service updates Redis and acknowledges at once. A background flusher writes the accumulated changes to PostgreSQL every 5 seconds.\n\nWhich statement correctly describes what the team accepts by choosing B instead of A?',
    options: [
      {
        id: 'lose-acked',
        text: 'An acknowledged change can be lost for good if Redis fails before the flush, and a flush that PostgreSQL rejects can no longer be reported to the caller.',
        rationale:
          'Correct. For up to a flush interval the change exists only in Redis, which acknowledges from memory and replicates asynchronously. Any failure in that window, or a constraint violation at flush time, happens after the caller was told the write succeeded.',
      },
      {
        id: 'stale-reads',
        text: 'Readers of the cache see balances up to 5 seconds old, because Redis is refreshed only when the flusher runs.',
        rationale:
          'It is the other way round. In write-behind the cache is written first and is the freshest copy. PostgreSQL is the copy that lags by up to a flush interval.',
      },
      {
        id: 'slower-writes',
        text: 'Callers wait longer on average, because each write is held until the batch it belongs to has been flushed.',
        rationale: 'Callers are acknowledged before the flush; that is the purpose of the pattern. Write latency drops to one Redis round trip.',
      },
      {
        id: 'aof-enough',
        text: 'Nothing material, provided Redis runs with AOF `appendfsync everysec` and a replica, which together make the buffered changes durable.',
        rationale:
          '`everysec` can lose about a second of writes on a crash, and replication is asynchronous, so a failover can discard acknowledged writes. These settings narrow the window; they do not close it, and they do nothing about a flush that the database rejects.',
      },
      {
        id: 'more-db-load',
        text: 'PostgreSQL receives more write transactions than before, because every buffered change is flushed as its own transaction.',
        rationale:
          'Write-behind normally reduces database load: changes are batched, and several changes to one key within an interval can be coalesced into one write.',
      },
    ],
    answer: 'lose-acked',
    explanation:
      'In **write-behind** (also called write-back) the cache is the first and, for a few seconds, the only place that holds a change. That buys low write latency and fewer, batched database writes. It costs three things:\n\n- **Durability.** Redis acknowledges from memory. With AOF `everysec` about a second of writes can be lost in a crash, and replication is asynchronous, so a failover can drop writes that were acknowledged. A points change may never reach PostgreSQL.\n- **Late failure.** The flush can be rejected (constraint violation, deadlock, schema mismatch) after the caller was told the write succeeded. Nobody is left to tell.\n- **A lagging system of record.** Everything that reads PostgreSQL directly, such as reports, other services or a cache rebuild, sees balances up to a flush interval old, and the flusher has to apply concurrent changes in the right order.\n\n**Write-through** keeps the database authoritative: the caller is acknowledged only after the durable write, and pays both write latencies. It keeps the cache warm but does nothing for the latency goal. Written in application code as "write the database, then set the cache", it also has the ordering race of any update-on-write unless writes per key are serialised.\n\nFor a balance that members can spend, the durability window of write-behind is usually unacceptable. The pattern fits data where losing a few seconds is tolerable: view counters, last-seen timestamps, analytics.',
    productionImplications:
      'Write-behind turns the cache into a database without telling anyone. If it is chosen, treat the buffer as primary data: persistence and replication configured deliberately, a flusher that is idempotent and ordered per key, alerts on flush lag and flush failures, a dead-letter path for rejected changes, and a documented answer to "what do we tell the member whose points vanished". If the real problem is a 40 ms write, look first at the write itself (indexes, synchronous replication settings, batching inside the database) before moving the system of record into memory.',
    misconceptions: [
      {
        claim: 'Write-behind makes reads stale.',
        correction: 'Cache reads are fresh. The database is stale, and the risk is loss of acknowledged writes, not stale reads.',
      },
      {
        claim: 'Redis with AOF and a replica is durable enough to buffer writes.',
        correction:
          'With `appendfsync everysec` a crash can lose about a second, and with asynchronous replication a failover can lose acknowledged writes. Only `appendfsync always` fsyncs before replying, at a large throughput cost, and it still does not cover a rejected flush.',
      },
    ],
    modelAnswer:
      'With write-behind the caller is acknowledged when Redis has the change, and PostgreSQL gets it up to five seconds later. So the team accepts that an acknowledged change can be lost if Redis fails in that window, because Redis acknowledges from memory and replicates asynchronously, and that a flush failure can no longer be reported to the caller. The database also stops being current, which matters for anything reading it directly. For a spendable balance I would not accept that. Write-through keeps the database authoritative but does not make writes faster, so I would rather find out why the write takes 40 milliseconds, and keep write-behind for counters where losing a few seconds is fine.',
    followUps: [
      {
        prompt: 'The team insists on write-behind for a page-view counter. What must the flusher get right?',
        difficulty: 'advanced',
        keyPoints: [
          'Flush increments (deltas), not absolute values, or make absolute writes conditional on a version',
          'Idempotent flush: a retry after a partial failure must not apply a batch twice',
          'Read-and-reset atomically in Redis (for example GETDEL, or a rename inside a script) so increments arriving during the flush are not lost',
          'Monitor flush lag and failures; bound the buffer so a database outage cannot exhaust memory',
        ],
      },
      {
        prompt: 'When would write-through be preferable to cache-aside with delete-after-write?',
        difficulty: 'advanced',
        keyPoints: [
          'When data is read soon after it is written, so that a miss after every write would be costly',
          'When a caching layer or library owns both writes and can serialise them per key',
          'It caches data that may never be read, so it needs TTLs and enough memory',
          'It does not remove the need to think about a failed second write',
        ],
      },
    ],
    prerequisites: ['Cache-aside', 'Redis persistence and replication basics'],
    versions: [],
    references: [
      { title: 'Redis documentation: Redis persistence', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/', kind: 'official' },
      { title: 'Redis documentation: Redis replication', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/replication/', kind: 'official' },
      {
        title: 'AWS Builders\' Library: Caching challenges and strategies',
        url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/',
        kind: 'article',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-patterns-004',
    tags: ['cache-aside', 'invalidation', 'replication-lag', 'stale-data', 'consistency'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Stale profile data that survives delete-after-write',
    prompt:
      'An account-profile service uses cache-aside with Redis in front of PostgreSQL. The database has one primary and two asynchronous read replicas, and cache misses are loaded from a replica. On update, the service commits to the primary and then deletes the cache key. Keys have a 24-hour TTL.\n\nA few times a day a customer changes their email address and keeps seeing the old one for hours.\n\nExplain every way stale data can end up in the cache in this design, which one you suspect first, and what you would change.',
    rubric: [
      { id: 'replica-lag', text: 'Identifies that a miss right after the delete can reload the old row from a lagging replica and cache it', weight: 3, level: 'must' },
      { id: 'read-write-race', text: 'Describes the read/write race: a reader loads the old row before the commit and sets it after the delete', weight: 2, level: 'must' },
      { id: 'lost-delete', text: 'Recognises that commit and delete are a dual write: the delete can fail or the process can die between them', weight: 2, level: 'must' },
      { id: 'ttl-backstop', text: 'Treats the TTL as the bound on staleness and says 24 hours is far too long for this data', weight: 2, level: 'must' },
      { id: 'primary-reload', text: 'Proposes loading from the primary (or a replica known to have caught up) when repopulating after a recent write', weight: 2, level: 'senior' },
      { id: 'versioned', text: 'Proposes versioned or leased cache writes so an older value cannot overwrite or follow a newer invalidation', weight: 2, level: 'senior' },
      { id: 'reliable-invalidation', text: 'Proposes reliable invalidation from the change log (outbox or CDC) with retries, and notes it must still not reload from a stale replica', weight: 2, level: 'senior' },
      { id: 'ryw', text: 'Separates the user\'s own read-your-writes need from general freshness and gives it a targeted answer', weight: 2, level: 'staff' },
      { id: 'measure', text: 'Proposes measuring staleness (sampled comparison with the primary, age metrics) to confirm the hypothesis and verify the fix', weight: 1, level: 'staff' },
      { id: 'redis-failover', text: 'Mentions that a Redis failover can lose a delete, since Redis replication is asynchronous', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Claims delete-after-write makes the cache consistent with the database',
      'Proposes only shortening the TTL without explaining how the stale value got there',
      'Proposes a distributed transaction between PostgreSQL and Redis',
      'Suggests updating the cache with the new value on write as the fix',
      'Never mentions the read replicas',
    ],
    explanation:
      'Delete-after-write removes one race (two writers setting values in the wrong order) but leaves several ways for an old value to be cached. In this design there are four.\n\n**1. Reload from a lagging replica (most likely here).** The writer commits on the primary and deletes the key. The very next read misses and loads from a replica that has not applied the commit yet. The old row is cached for 24 hours. The window is the whole replication lag, typically milliseconds to seconds, and the customer who just pressed "save" is exactly the person who reads next.\n\n**2. The read/write race.** A reader misses and reads the old row, the writer commits and deletes, then the reader sets the old value. The window is narrow but real.\n\n**3. A lost delete.** Commit and delete are two writes to two systems. If the process dies or Redis is unreachable between them, the old value stays.\n\n**4. A Redis failover.** Redis replication is asynchronous. A delete applied on the old master may never reach the replica that is promoted, which then serves the key again.\n\nFixes, from cheapest to most thorough:\n\n- **Shorten the TTL** to the staleness the business tolerates. It is the only mechanism that covers all four causes.\n- **Do not repopulate from a stale source.** After a recent write, load from the primary, or wait until the replica has replayed past the commit position.\n- **Make cache writes conditional on a version.** Store a row version with the value and set only if newer, in a Lua script, or use leases: a miss hands out a token, a delete invalidates it, and a set with an invalidated token is refused.\n- **Make invalidation reliable.** Drive it from the database change log (outbox or CDC) with retries, so that a failed delete is retried rather than forgotten.\n- **Give the editing user read-your-writes.** Return the new value from the update call, or bypass the cache and replicas for that user for a short time.\n\nThen measure: sample cached entries against the primary and export the age of mismatches.',
    productionImplications:
      'Caches in front of replicated databases combine two sources of staleness, and the combination is worse than either: replication lag of a second becomes a cached error of a day. Three rules follow. Never let the TTL be longer than the staleness you are prepared to defend to a customer. Never populate a cache from a source that may be behind the event that invalidated it. And treat "commit, then delete" as a dual write that needs either a retry path or a backstop. Track replication lag, cache-entry age and a sampled mismatch rate, since nothing in this failure mode throws an exception.',
    misconceptions: [
      {
        claim: 'Delete-after-write keeps the cache consistent with the database.',
        correction:
          'It makes concurrent writers safe. A reader can still repopulate the key with an old value, from a lagging replica or from a read that started before the commit.',
      },
      {
        claim: 'Reading from replicas is harmless for a cache, because the cache will be refreshed soon anyway.',
        correction: 'A value read from a lagging replica is cached for the full TTL. The cache preserves the lag long after the replica has caught up.',
      },
      {
        claim: 'Delaying the delete by a fixed time (delayed double delete) solves the problem.',
        correction:
          'It helps only when the delay exceeds the replication lag and the slowest read. It is a heuristic: lag has no upper bound, so the guarantee is still the TTL or a version check.',
      },
    ],
    modelAnswer:
      'Delete-after-write only protects against two writers. I see four ways an old value gets cached here. First, and my main suspect: the writer commits and deletes, the next read misses and loads from a replica that has not replayed the commit, and that old row is cached for a day. The person most likely to trigger it is the customer who just saved. Second, the classic race: a reader loaded the old row before the commit and writes it after the delete. Third, the delete never happens, because commit and delete are a dual write. Fourth, a Redis failover loses the delete.\n\nI would confirm the first by correlating incidents with replication lag and by sampling cache entries against the primary. Then I would change three things. Cut the TTL to what we can defend, minutes rather than a day. Stop repopulating from a possibly stale source: after a write, load from the primary, or store a row version with the entry and only set if it is newer. And make invalidation reliable by driving it from the change log with retries. Separately, the editing user gets read-your-writes: the update call returns the new profile and their reads skip the cache for a short time.',
    followUps: [
      {
        prompt: 'A colleague proposes "delayed double delete": delete the key, and delete it again 500 ms later. What does it fix and what does it not?',
        difficulty: 'advanced',
        keyPoints: [
          'The second delete removes a stale value that was written back during the delay, covering the replica-lag and read/write races when they are shorter than the delay',
          'It fails when replication lag or a slow read exceeds the delay, and lag is unbounded',
          'The second delete is itself an unreliable write, and it needs a timer that survives a crash',
          'It costs an extra miss per write; it is a mitigation, the TTL or a version check remains the guarantee',
        ],
        modelAnswer:
          'It covers the cases where the stale value is written back within the delay: a read from a replica that was a few hundred milliseconds behind, or a slow reader. The second delete clears that value and the next read sees current data. It does not give a guarantee, because lag has no upper bound: during a lag spike of several seconds the stale value is written after the second delete. The second delete can also be lost like the first, and if it runs from an in-memory timer a restart forgets it. I would accept it as a cheap improvement, but I would still shorten the TTL and prefer a version check or loading from the primary.',
      },
      {
        prompt: 'Design a cache write that cannot replace a newer value with an older one. What do you store and how do you handle deletes?',
        difficulty: 'expert',
        keyPoints: [
          'Store a monotonically increasing version with the value (row version column or commit position), not a wall-clock time',
          'Compare and set atomically in a Lua script: write only if the incoming version is greater than the stored one',
          'A plain delete loses the version, so invalidation writes a tombstone carrying the new version with a short TTL, or the writer sets the new versioned value directly',
          'Readers treat a tombstone as a miss and load from a source at least as new as the tombstone version',
          'Alternative: leases as in memcached at Facebook, where a delete invalidates outstanding miss tokens',
        ],
        modelAnswer:
          'I store the value together with a version that the database orders, such as a version column incremented on every update or the commit position, never a client timestamp. Every cache write goes through a small Lua script that reads the stored version and writes only if the new one is greater, so the comparison and the write are atomic. The subtle part is deletion: if I simply delete the key, the version is gone and an old value can be set afterwards. So invalidation writes a tombstone holding the new version with a short TTL. A reader that finds a tombstone treats it as a miss, loads the row, and its set succeeds only if the row is at least as new as the tombstone. With versions, writing the new value on update also becomes safe, because order no longer depends on arrival time. The alternative with the same effect is leases: a miss returns a token, a delete invalidates outstanding tokens, and a set with an invalid token is rejected.',
      },
    ],
    prerequisites: ['Cache-aside', 'Asynchronous replication and replication lag', 'Dual writes'],
    versions: [],
    references: [
      {
        title: 'Scaling Memcache at Facebook (Nishtala et al., NSDI 2013)',
        url: 'https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala',
        kind: 'paper',
        locator: 'Section 3.1 (leases) and section 5 (invalidation across regions with replication lag)',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 5, Problems with Replication Lag; Chapter 11, Keeping Systems in Sync' },
      { title: 'Redis documentation: Redis replication', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/replication/', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-patterns-005',
    tags: ['hit-ratio', 'cache-aside', 'capacity-planning', 'database-load'],
    difficulty: 'foundational',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Database load when the hit ratio slips by five points',
    prompt:
      'A product API serves **20,000 reads per second** through cache-aside: every cache miss causes exactly one database query, and hits cause none. For months the hit ratio has been **95%**. After a change to the cache key format it settles at **90%**; traffic is unchanged.\n\nHow many database queries per second does the product API now send?',
    unit: 'queries per second',
    expected: 2000,
    fullWithinPct: 2,
    partialWithinFactor: 2,
    explanation:
      'Database load is driven by the **miss** ratio, not the hit ratio.\n\n- Before: miss ratio 5%, so 20,000 × 0.05 = **1,000** queries per second.\n- After: miss ratio 10%, so 20,000 × 0.10 = **2,000** queries per second.\n\nA drop of five points in the hit ratio looks small on a dashboard, but it doubles the miss ratio and therefore doubles the load on the database. The same arithmetic explains why going from 99% to 98% also doubles database load, and why a cache that "only" loses a few points during an incident can tip a database sized for the old miss rate into overload.',
    productionImplications:
      'Size the database for the miss rate you can realistically see, including cold starts and after deployments that change key formats, not for the steady-state hit ratio. Alert on the miss rate or on misses per second rather than on the hit ratio, because the miss side is what the database feels. When a change touches key formats, serialisation or TTLs, compare misses per second before and after the rollout.',
    misconceptions: [
      {
        claim: 'A hit ratio going from 95% to 90% increases database load by about 5%.',
        correction: 'Load follows the miss ratio, which doubles from 5% to 10%, so database load doubles.',
      },
    ],
    modelAnswer:
      'I look at misses, because they are what reach the database. At 95% the miss ratio is 5%, so a thousand queries a second. At 90% it is 10%, so two thousand. Five points of hit ratio doubled the database load, which is why I alert on misses per second rather than the hit ratio.',
    followUps: [
      {
        prompt: 'The database can safely handle 3,000 queries per second. During a deployment the cache is flushed and the hit ratio starts at 0%. What happens, and how do you avoid it?',
        difficulty: 'intermediate',
        keyPoints: [
          'At 0% hits all 20,000 reads reach the database, almost seven times its safe capacity',
          'Latency rises, connection pools exhaust, and the cache refills slowly because loads time out',
          'Avoid flushing; roll out key format changes gradually or warm the new keys before switching',
          'Add request coalescing and load shedding so a cold cache degrades instead of collapsing',
        ],
      },
    ],
    prerequisites: ['Cache-aside', 'Hit and miss ratios'],
    versions: [],
    references: [
      { title: 'AWS Builders\' Library: Caching challenges and strategies', url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/', kind: 'article' },
      { title: 'Redis documentation: Key eviction (using the INFO command)', url: 'https://redis.io/docs/latest/develop/reference/eviction/', kind: 'official' },
    ],
    hints: ['Which requests reach the database?'],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'redis-patterns-006',
    tags: ['cache-aside', 'negative-caching', 'ttl-jitter', 'invalidation', 'cache-penetration'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a defensive cache-aside read and write path',
    prompt:
      'Complete this Python (redis-py) cache-aside code for a product catalogue. Requirements:\n\n- an id that does not exist must not cost a database query more than about once a minute; products are created by an import job that never touches the cache;\n- a nightly warm-up writes every product at once, and the resulting reloads must not all happen in the same minute;\n- after `update_product` returns, the next read must not be served the old value from the cache.',
    template: {
      language: 'python',
      code: code`
        NOT_FOUND = "__not_found__"
        BASE_TTL = 3600

        def get_product(product_id):
            key = f"product:{product_id}"
            cached = r.get(key)
            if cached == NOT_FOUND:
                return None
            if cached is not None:
                return deserialize(cached)
            row = db.find_product(product_id)
            if row is None:
                {{negative}}
                return None
            {{positive}}
            return row

        def update_product(product_id, fields):
            db.update_product(product_id, fields)  # commits
            {{invalidate}}
      `,
    },
    blanks: [
      {
        id: 'negative',
        options: [
          { id: 'sentinel-short', text: '`r.set(key, NOT_FOUND, ex=60)`', rationale: 'Correct. The miss is remembered for a minute, which bounds database queries for that id, and a product imported later becomes visible within a minute.' },
          { id: 'sentinel-forever', text: '`r.set(key, NOT_FOUND)`', rationale: 'Without a TTL the sentinel stays until evicted. Because the import job does not touch the cache, a product created later stays "not found" indefinitely.' },
          { id: 'sentinel-hour', text: '`r.set(key, NOT_FOUND, ex=BASE_TTL)`', rationale: 'This protects the database, but a newly imported product would be reported missing for up to an hour.' },
          { id: 'nothing', text: '`pass`', rationale: 'Nothing is cached, so every request for a missing id queries the database: cache penetration.' },
        ],
        answer: 'sentinel-short',
      },
      {
        id: 'positive',
        options: [
          { id: 'jitter', text: '`r.set(key, serialize(row), ex=BASE_TTL + random.randint(0, 600))`', rationale: 'Correct. The random spread of up to ten minutes keeps entries written together from expiring together.' },
          { id: 'fixed', text: '`r.set(key, serialize(row), ex=BASE_TTL)`', rationale: 'Entries written by the warm-up in the same minute all expire in the same minute an hour later: an avalanche.' },
          { id: 'no-ttl', text: '`r.set(key, serialize(row))`', rationale: 'No reload storm, but entries never expire, so any missed invalidation is permanent and memory only shrinks through eviction.' },
          { id: 'setnx', text: '`r.setnx(key, serialize(row))`', rationale: '`SETNX` sets no expiry at all, so it has the same problem as a plain `SET` without a TTL.' },
        ],
        answer: 'jitter',
      },
      {
        id: 'invalidate',
        options: [
          { id: 'delete', text: '`r.delete(f"product:{product_id}")`', rationale: 'Correct. Deleting after the commit makes the next read load the committed row. Deletes from concurrent writers commute.' },
          { id: 'set-new', text: '`r.set(f"product:{product_id}", serialize(db.find_product(product_id)), ex=BASE_TTL)`', rationale: 'Writing the value back works for one writer, but two concurrent updates can land their cache writes in the opposite order to their commits, leaving the older value cached.' },
          { id: 'rely-ttl', text: '`pass  # the TTL will refresh it`', rationale: 'Readers would see the old value for up to an hour and ten minutes, which violates the third requirement.' },
          { id: 'persist', text: '`r.persist(f"product:{product_id}")`', rationale: '`PERSIST` removes the TTL and keeps the old value, the opposite of what is needed.' },
        ],
        answer: 'delete',
      },
    ],
    explanation:
      'Each blank closes a different hole in plain cache-aside.\n\n**Negative caching.** If nothing is stored when the database has no row, every request for that id goes to the database (cache penetration). Storing a sentinel fixes that, and the TTL decides how long a later insert stays invisible. Since the import job does not invalidate, the TTL is the only thing that ends the "not found" answer, so it must be short: a minute satisfies both requirements.\n\n**Jittered TTL.** Keys written together with the same TTL expire together, and the database takes all their reloads at once (cache avalanche). Adding a random component spreads them out.\n\n**Invalidate by deleting after the commit.** Deleting forces the next reader to load the committed row. Writing the new value instead is vulnerable to two concurrent writers whose cache writes arrive in the opposite order to their commits. A narrow race remains with a reader that loaded the old row just before the commit and writes it after the delete; the TTL bounds it.',
    productionImplications:
      'Negative caching needs a bound on how many sentinels an attacker can create: requests for random ids fill the cache with entries that are never useful, so pair it with input validation or a Bloom filter for large id spaces. Jitter is cheap and should be the default in any client helper that sets TTLs. Track the share of reads answered by the sentinel; a sudden rise usually means a crawler, a broken client or a deleted catalogue section. And keep the delete after the commit; deleting before it lets a concurrent reader re-cache the old row immediately.',
    misconceptions: [
      {
        claim: 'Caching "not found" results is dangerous, so missing ids should always go to the database.',
        correction: 'With a short TTL, negative caching bounds database load for missing ids while keeping new records visible within the TTL.',
      },
      {
        claim: 'TTL jitter only matters for very large caches.',
        correction: 'It matters whenever many keys are written at the same time, such as after a warm-up, a deployment or a bulk import.',
      },
    ],
    modelAnswer:
      'For a missing product I cache a sentinel with a short TTL, a minute here, so a missing id costs at most one query a minute and a newly imported product shows up within a minute, since nothing else will invalidate that sentinel. For a found product I add random jitter to the hour TTL, so the entries written by the nightly warm-up do not all expire in the same minute. On update I delete the key after the commit rather than writing the new value, because deletes from concurrent writers cannot land in the wrong order.',
    followUps: [
      {
        prompt: 'A bot requests millions of random product ids. What does the negative cache do to Redis memory, and what would you add?',
        difficulty: 'advanced',
        keyPoints: [
          'Every random id creates a sentinel entry for a minute, so memory grows with the request rate times the TTL',
          'Under an allkeys policy the sentinels evict useful entries and the hit ratio falls',
          'Validate id format and range before the lookup, and rate-limit per client',
          'A Bloom filter of existing ids rejects most impossible ids without a cache or database lookup; it must be updated on import',
        ],
      },
    ],
    prerequisites: ['Cache-aside', 'TTL and expiry'],
    versions: [],
    references: [
      { title: 'AWS Builders\' Library: Caching challenges and strategies', url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/', kind: 'article' },
      { title: 'Redis documentation: SET', url: 'https://redis.io/docs/latest/commands/set/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'redis-patterns-007',
    tags: ['invalidation', 'versioned-keys', 'bulk-invalidation', 'redis-cluster'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Invalidating 300,000 price entries at one instant',
    prompt:
      'A shop caches computed prices in Redis Cluster (6 masters) under keys such as `price:{store-17}:sku-88412`; about 300,000 keys exist per store. When a store\'s pricing rules change, all its cached prices must be invalidated. Requirements:\n\n- a page must never mix prices computed under the old and the new rules;\n- Redis must not be blocked, and other stores and other data must be unaffected;\n- the change should take effect within a second.\n\nWhich approach fits best?',
    options: [
      {
        id: 'version-namespace',
        text: 'Keep a per-store rules version in its own key, include it in each price key, and increment it on a rules change.',
        rationale:
          'Correct. Each page reads the version once before looking up its prices. Incrementing the version is one atomic command, after which every reader computes new key names, so the switch is instantaneous and a page that read the version once uses one rule set throughout. Old entries are never read again and disappear through their TTLs or eviction.',
      },
      {
        id: 'scan-unlink',
        text: 'Run `SCAN` with the pattern `price:{store-17}:*` on the owning master and `UNLINK` the keys it returns in batches.',
        rationale:
          'It does not block Redis, but the sweep takes time. During it some prices are gone and reloaded under the new rules while others are still old, so pages mix rule sets.',
      },
      {
        id: 'keys-del',
        text: 'Run `KEYS price:{store-17}:*` on the owning master and delete the result in a single `DEL` call.',
        rationale:
          '`KEYS` walks the whole key space of the node in one call and blocks it, and a single `DEL` of 300,000 keys blocks again. This is the pattern the Redis documentation warns against in production.',
      },
      {
        id: 'flushdb',
        text: 'Run `FLUSHDB ASYNC` on the master that owns the store\'s hash slot to clear its prices without blocking.',
        rationale:
          'It is fast and non-blocking, but it deletes every key on that master, including other stores that share its slots and unrelated data, and causes a cold-cache spike.',
      },
      {
        id: 'short-ttl',
        text: 'Lower the TTL of all price keys to one minute permanently, so rule changes take effect within a minute.',
        rationale:
          'This misses the one-second target, and entries expire at different times, so pages still mix old and new prices during the minute. It also raises the steady-state miss rate for every store.',
      },
    ],
    answer: 'version-namespace',
    explanation:
      'Deleting many keys and switching atomically are hard to combine: any deletion approach takes time proportional to the number of keys, and during that time the cache holds a mixture.\n\n**Versioned keys** change the question. Instead of removing old entries, make them unreachable:\n\n1. `price-rules-version:{store-17}` holds a number, say 41. Price keys include it: `price:{store-17}:v41:sku-88412`.\n2. A request reads the version once and uses it for every price on the page.\n3. A rules change runs `INCR price-rules-version:{store-17}`. From that moment every reader builds `v42` keys, misses, and computes prices under the new rules.\n4. The `v41` entries are never read again and are removed by their TTL or by eviction.\n\nThe switch is one atomic command, so it is instantaneous and affects only that store. Because a page reads the version once, it cannot mix rule sets.\n\nThe costs: one extra `GET` per page (which can be cached in-process for a very short time if a slightly delayed switch is acceptable), memory for orphaned entries until they expire, and a cold start for the store after each change. The last one can be softened by computing and writing popular `v42` entries **before** incrementing the version.\n\nThe hash tag `{store-17}` keeps the version key and the store\'s price keys in one slot, which is convenient but means one store\'s cache lives on one master.',
    productionImplications:
      'Namespace versioning is the standard answer to "invalidate a group of keys", and it needs TTLs on every entry, or an eviction policy that can remove them, otherwise orphaned versions accumulate. Watch the miss spike after each version bump and pre-warm hot entries when it matters. Keep the version key on the same failure domain as the entries: if it is lost in a failover and reset to an older number, readers could find stale entries from an earlier version, so start new versions from a value that cannot repeat, for example a timestamp or a value stored durably elsewhere.',
    misconceptions: [
      {
        claim: 'Bulk invalidation requires finding and deleting every affected key.',
        correction: 'Changing a version that is part of the key name makes all old entries unreachable at once; their memory is reclaimed later by TTL or eviction.',
      },
      {
        claim: '`SCAN` with `UNLINK` is equivalent to an atomic invalidation, only slower.',
        correction: 'It does not block Redis, but the cache is in a mixed state for the whole duration of the sweep.',
      },
    ],
    modelAnswer:
      'Any approach that deletes keys takes time proportional to the number of keys, and during that time the cache holds a mix of old and new prices. So I would not delete; I would version. Each store has a rules-version key, and price keys contain the version. A page reads the version once and looks up all prices under it. A rules change increments the version, which is a single atomic command, so from that instant everyone reads new keys and pages cannot mix rule sets. The old entries are simply never read again and expire. The costs are an extra GET per page, orphaned memory until TTLs run out, and a cold start for that store, which I can soften by pre-computing popular prices under the new version before flipping it.',
    followUps: [
      {
        prompt: 'The version key is lost in a Redis failover and recreated starting from 1. What can go wrong, and how do you prevent it?',
        difficulty: 'advanced',
        keyPoints: [
          'Readers build keys for version 1, 2, and so on again, and may hit old entries written under those versions before the failover if they have not expired',
          'Those entries were computed under earlier rules, so stale prices are served',
          'Use versions that cannot repeat, such as a timestamp or a counter stored durably in the database, or include a random epoch in the key',
          'Keep TTLs on price entries short enough that collisions with old versions are unlikely to find live data',
        ],
      },
    ],
    prerequisites: ['Cache invalidation', 'Redis Cluster hash tags', 'SCAN and KEYS'],
    versions: [{ tech: 'Redis', range: '4.0+', note: 'UNLINK and FLUSHDB ASYNC are available from 4.0.' }],
    references: [
      { title: 'Redis documentation: KEYS (warning about production use)', url: 'https://redis.io/docs/latest/commands/keys/', kind: 'official' },
      { title: 'Redis documentation: SCAN', url: 'https://redis.io/docs/latest/commands/scan/', kind: 'official' },
      { title: 'AWS Builders\' Library: Caching challenges and strategies', url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/', kind: 'article' },
    ],
    hints: ['Can the cache be switched without removing anything from it?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
])
