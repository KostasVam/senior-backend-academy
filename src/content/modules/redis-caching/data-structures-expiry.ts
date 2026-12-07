import { code, defineQuestions } from '@/content/define'

export default defineQuestions('redis-caching', 'data-structures-expiry', [
  {
    id: 'redis-data-001',
    tags: ['data-structures', 'sorted-sets', 'hyperloglog', 'hashes', 'streams', 'bitmaps'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing a Redis data type for five requirements',
    prompt:
      'Match each requirement with the Redis data type that serves it most directly. Two types on the right are not used.',
    left: [
      { id: 'leaderboard', text: 'A game leaderboard: scores change constantly, and the API must return the top 10 and the rank of any given player.' },
      { id: 'distinct', text: 'Count distinct visitors per page per day for millions of pages. An error of about 1% is acceptable; memory per counter must stay around 12 KB at most.' },
      { id: 'profile', text: 'A user profile with about 20 fields, where a request often updates one field and should not rewrite the whole object.' },
      { id: 'work-log', text: 'Events processed by a group of workers: each entry is acknowledged when done, and entries a crashed worker never acknowledged can be claimed by another worker.' },
      { id: 'flags', text: 'Record which of 50 million numeric user ids logged in today, in roughly 6 MB, and count them.' },
    ],
    right: [
      { id: 'zset', text: 'Sorted set' },
      { id: 'hll', text: 'HyperLogLog' },
      { id: 'hash', text: 'Hash' },
      { id: 'stream', text: 'Stream with a consumer group' },
      { id: 'bitmap', text: 'Bitmap (string with `SETBIT` / `BITCOUNT`)' },
      { id: 'list', text: 'List used with `LPUSH` and `BRPOP`' },
      { id: 'pubsub', text: 'Pub/Sub channel' },
    ],
    pairs: {
      leaderboard: 'zset',
      distinct: 'hll',
      profile: 'hash',
      'work-log': 'stream',
      flags: 'bitmap',
    },
    explanation:
      'Each type is chosen for the operation the requirement needs to be cheap.\n\n- **Sorted set**: members ordered by score. `ZADD` updates a score in O(log N), `ZREVRANGE` (or `ZRANGE ... REV`) returns the top N and `ZREVRANK` returns a member\'s rank, all without scanning.\n- **HyperLogLog**: a probabilistic cardinality estimator. `PFADD` and `PFCOUNT` use at most about 12 KB per key with a standard error of 0.81%, whatever the number of distinct elements.\n- **Hash**: field-value pairs under one key. `HSET` and `HGET` touch single fields, so updating one field does not rewrite the object, and small hashes are stored compactly.\n- **Stream with consumer group**: an append-only log in which a group tracks a pending entries list per consumer. `XACK` acknowledges; `XPENDING` and `XCLAIM`/`XAUTOCLAIM` let another consumer take over entries that were delivered but never acknowledged.\n- **Bitmap**: one bit per id at offset = id. 50 million bits is 6.25 MB, and `BITCOUNT` counts the set bits.\n\nA list with `BRPOP` hands each item to one worker but removes it at pop time, so a crashed worker loses it and nothing can be claimed. Pub/Sub delivers only to subscribers connected at that moment and keeps nothing.',
    productionImplications:
      'The wrong type usually works in development and fails at scale: a leaderboard stored as JSON blobs and sorted in the application, exact distinct counts in sets that grow to gigabytes, or a job queue on lists that loses work when a worker dies. Watch for big keys (a sorted set or hash with millions of members is a single unit for memory, replication and deletion; delete large keys with `UNLINK`) and remember that in Redis Cluster a key lives on one shard, so one huge leaderboard is one hot shard. Bitmaps need dense numeric ids; with sparse or huge ids they waste memory.',
    misconceptions: [
      {
        claim: 'Pub/Sub can be used as a durable work queue.',
        correction: 'Pub/Sub keeps nothing: a message published while a subscriber is disconnected is lost. Streams retain entries and track acknowledgements.',
      },
      {
        claim: 'Counting distinct elements in Redis requires a set holding every element.',
        correction: 'If an approximate count is acceptable, a HyperLogLog does it in at most about 12 KB with a standard error of 0.81%.',
      },
    ],
    modelAnswer:
      'Leaderboard is a sorted set: score updates are logarithmic and top-N and rank are direct commands. Approximate distinct visitors in fixed small memory is a HyperLogLog, about 12 KB with under one percent error. A profile updated field by field is a hash. Work that must be acknowledged and reclaimed after a crash is a stream with a consumer group, because the pending entries list lets another worker claim unacknowledged entries; a list loses the item at pop time. And one flag per dense numeric id is a bitmap: 50 million bits is about 6 MB, and BITCOUNT counts them.',
    followUps: [
      {
        prompt: 'The leaderboard must show the top 10 per country and globally, for 30 million players. How would you lay out the keys, and what are the risks?',
        difficulty: 'intermediate',
        keyPoints: [
          'One sorted set per country plus one global sorted set; each score update writes to two keys, ideally in one script or transaction',
          'The global key is a single large key on one shard: memory, replication of updates and hot reads concentrate there',
          'In Cluster the per-country and global keys hash to different slots unless tagged, so a multi-key script would need a common hash tag, which concentrates everything on one shard',
          'Consider caching the top 10 for a second or two in the application, since it is read far more often than it changes',
        ],
      },
    ],
    prerequisites: ['Basic Redis commands'],
    versions: [{ tech: 'Redis', range: '5.0+', note: 'Streams and consumer groups; XAUTOCLAIM from 6.2.' }],
    references: [
      { title: 'Redis documentation: Understand Redis data types', url: 'https://redis.io/docs/latest/develop/data-types/', kind: 'official' },
      { title: 'Redis documentation: HyperLogLog', url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/', kind: 'official' },
      { title: 'Redis documentation: Redis Streams', url: 'https://redis.io/docs/latest/develop/data-types/streams/', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'redis-data-002',
    tags: ['ttl', 'expiry', 'set-command', 'keepttl'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Overwriting a key that has a time to live',
    prompt:
      'A key was created with `SET session:42 "{...}" EX 60`. Twenty seconds later the application overwrites it with a plain `SET session:42 "{...new...}"`, without `EX`, `PX`, `EXAT`, `PXAT` or `KEEPTTL`.\n\nStatement: **after the second `SET`, the key still expires about 40 seconds later.**',
    answer: false,
    explanation:
      'The statement is false. A successful `SET` replaces the key, and the documentation states that any previous time to live is discarded. After the second command `TTL session:42` returns `-1`: the key no longer expires at all.\n\nThe rule is general. Commands that **replace** the value (`SET`, `GETSET`, the `*STORE` commands) or delete the key clear the timeout. Commands that **alter** the value in place leave it untouched: `INCR`, `LPUSH`, `HSET`, `APPEND` and similar.\n\nTo overwrite and keep the remaining time, use `SET ... KEEPTTL` (Redis 6.0 and later). To overwrite and restart the timer, pass `EX` again.',
    productionImplications:
      'This is a classic slow memory leak and a security issue at once: sessions or tokens that should expire become permanent after the first update, and caches stop refreshing. It is easy to introduce when a refactoring changes a write from `SETEX`/`SET ... EX` to a plain `SET`, or when a client library\'s "update" helper does not pass the TTL. Audit write paths for keys that must expire, monitor the number of keys without TTL (`INFO keyspace` shows `keys` and `expires` per database), and remember that under a `volatile-*` eviction policy such keys can no longer be evicted.',
    misconceptions: [
      {
        claim: 'Updating a key never changes its expiry.',
        correction: 'Commands that replace the value, such as `SET`, discard the TTL. Only commands that modify the value in place, such as `INCR` or `HSET`, keep it.',
      },
      {
        claim: 'To keep the TTL you must read it with `TTL` and pass it to the next `SET`.',
        correction: 'That is racy and imprecise. `SET ... KEEPTTL` keeps the remaining time atomically.',
      },
    ],
    modelAnswer:
      'False. A plain SET replaces the key and discards the old TTL, so the key becomes persistent and TTL returns minus one. Commands that change the value in place, like INCR or HSET, keep the TTL, but SET, GETSET and the STORE commands do not. If I want to overwrite and keep the remaining time I use SET with KEEPTTL; if I want a fresh timer I pass EX again.',
    followUps: [
      {
        prompt: 'Which of these keep an existing TTL: `INCR`, `HSET` on one field of a hash, `RENAME` to a new name, `SET ... XX`?',
        difficulty: 'intermediate',
        keyPoints: [
          'INCR keeps it: it alters the value in place',
          'HSET keeps the key\'s TTL',
          'RENAME transfers the TTL to the new key name',
          'SET ... XX still replaces the value and discards the TTL unless KEEPTTL is also given',
        ],
      },
    ],
    prerequisites: ['Redis key expiry'],
    versions: [{ tech: 'Redis', range: '6.0+', note: 'SET accepts KEEPTTL from 6.0; EXAT and PXAT from 6.2.' }],
    references: [
      { title: 'Redis documentation: SET', url: 'https://redis.io/docs/latest/commands/set/', kind: 'official' },
      { title: 'Redis documentation: EXPIRE', url: 'https://redis.io/docs/latest/commands/expire/', kind: 'official' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'redis-data-003',
    tags: ['eviction', 'maxmemory', 'volatile-lru', 'noeviction', 'sessions'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Cache entries written without a TTL under volatile-lru',
    prompt:
      'One Redis instance holds both login sessions and product-page cache entries. It runs with `maxmemory 4gb` and `maxmemory-policy volatile-lru`. Sessions are always written with a 30-minute TTL.\n\nA refactoring of the cache client accidentally stops setting a TTL on cache entries. Over the following days memory climbs to the limit while traffic stays normal.\n\nWhat happens once the instance reaches `maxmemory`?',
    options: [
      {
        id: 'sessions-evicted',
        text: 'Redis evicts sessions, the only keys with a TTL, so users are logged out early; once none is left, writes that need memory fail.',
        rationale:
          'Correct. The failure is an out-of-memory error. `volatile-lru` chooses victims only among keys with an expiry. The cache entries are no longer candidates, so sessions are evicted. If no candidate remains, the policy behaves like `noeviction` and rejects commands that add data.',
      },
      {
        id: 'cache-evicted',
        text: 'Redis evicts the least recently used cache entries, because they are the oldest and largest keys, and sessions are untouched.',
        rationale:
          'Keys without a TTL are never candidates under a `volatile-*` policy, however old or large they are. Only `allkeys-*` policies would consider them.',
      },
      {
        id: 'oom-immediately',
        text: 'Every write is rejected with an out-of-memory error as soon as the limit is reached, because some keys have no TTL and the policy cannot evict them.',
        rationale:
          'While keys with a TTL exist, Redis evicts among them to make room. Writes fail only when there is nothing left that the policy may evict.',
      },
      {
        id: 'falls-back-allkeys',
        text: 'Finding too few volatile keys, Redis falls back to `allkeys-lru` and evicts any key by recency.',
        rationale:
          'There is no fallback to an `allkeys-*` policy. The documented behaviour is that `volatile-*` policies act like `noeviction` when no keys with an expiry remain.',
      },
      {
        id: 'grows-past',
        text: 'Keys without a TTL are not counted against `maxmemory`, so memory keeps growing until the operating system kills Redis.',
        rationale:
          'All data counts against `maxmemory`, whether or not it has a TTL. (What is excluded is the replication and AOF buffer memory.)',
      },
    ],
    answer: 'sessions-evicted',
    explanation:
      '`maxmemory-policy` decides **which keys are candidates** for eviction when memory reaches the limit and a command needs more.\n\n- `allkeys-lru` / `allkeys-lfu` / `allkeys-random`: every key is a candidate.\n- `volatile-lru` / `volatile-lfu` / `volatile-random` / `volatile-ttl`: only keys that have an expiry are candidates.\n- `noeviction`: nothing is evicted; commands that would add data fail.\n\nThe documentation adds that the `volatile-*` policies behave like `noeviction` if no keys with an expiry are available.\n\nIn the scenario the cache entries have silently become non-evictable and keep accumulating. When memory is full, Redis evicts the only candidates, the sessions, in approximately least-recently-used order. Users who were idle for a few minutes are logged out long before their 30 minutes. As cache entries keep displacing sessions, eventually few or no sessions remain to evict, and commands that need memory start failing with an `OOM command not allowed when used memory > \'maxmemory\'` error. Reads still work.\n\nThe symptom that reaches the support desk first ("users are logged out at random") points nowhere near the cause (a missing TTL in the cache client).',
    productionImplications:
      'Mixing a cache and data that must not be evicted in one instance is fragile, and the documentation itself recommends separate instances. If they must share one, monitor `evicted_keys`, the ratio of keys with an expiry (`INFO keyspace`), and rejected commands in `INFO commandstats`. Make TTLs mandatory in the cache client so that a refactoring cannot drop them, and alert well below `maxmemory`. Recent Redis releases also add per-key eviction protection, but separating the roles remains the simpler design.',
    misconceptions: [
      {
        claim: 'Under `volatile-lru`, Redis evicts the least recently used keys.',
        correction: 'It evicts the least recently used keys **that have an expiry**. Keys without a TTL are never evicted under that policy.',
      },
      {
        claim: 'When no key has a TTL, `volatile-lru` behaves like `allkeys-lru`.',
        correction: 'It behaves like `noeviction`: commands that need more memory are rejected.',
      },
    ],
    modelAnswer:
      'Volatile LRU only evicts keys that have an expiry. After the refactoring the cache entries have none, so they pile up and cannot be evicted, and when memory is full Redis evicts the only candidates it has, the sessions. Users get logged out early. Once there is nothing with a TTL left to evict, the policy behaves like noeviction and writes that need memory fail with an OOM error, while reads still work. The fix is to restore TTLs on cache entries, and better, to put sessions and cache on separate instances with policies that fit each.',
    followUps: [
      {
        prompt: 'You decide to split the instance in two. Which policy and settings would you give each, and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'Cache: allkeys-lru or allkeys-lfu, so any entry can be evicted and a missing TTL cannot block eviction',
          'Sessions: noeviction with TTLs on every key, sized for peak sessions times session size, with alerts well below maxmemory',
          'Sessions may also want persistence and replication; the cache usually does not',
          'Each instance gets its own capacity plan and dashboards',
        ],
      },
    ],
    prerequisites: ['Redis maxmemory and eviction policies', 'TTL and expiry'],
    versions: [{ tech: 'Redis', range: '4.0+', note: 'LFU policies from 4.0; the volatile-* behaviour described is unchanged in 7.x and 8.x.' }],
    references: [
      { title: 'Redis documentation: Key eviction', url: 'https://redis.io/docs/latest/develop/reference/eviction/', kind: 'official' },
    ],
    hints: ['Under this policy, which keys may Redis remove at all?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'redis-data-004',
    tags: ['ttl', 'expiry', 'counters', 'login-throttling', 'atomicity'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A login throttle that locks out a slow, persistent client',
    prompt:
      'The policy is: *lock an account after 5 failed logins counted in a 15-minute window that starts at the first failure; the counter resets when the window ends or on a successful login.*\n\nA monitoring script with a stale password retries once every **10 minutes**. Its account is locked 40 minutes after the first failure, although no 15-minute interval contained more than two of its failures.\n\nSelect the **one line** responsible.',
    snippet: {
      language: 'java',
      code: code`
        public class LoginThrottle {
            private static final int MAX_FAILURES = 5;
            private static final long WINDOW_SECONDS = 900;

            private final JedisPooled redis;

            public LoginThrottle(JedisPooled redis) {
                this.redis = redis;
            }

            public boolean recordFailureAndCheckLocked(String userId) {
                String key = "login-failures:" + userId;
                long failures = redis.incr(key);
                redis.expire(key, WINDOW_SECONDS);
                return failures >= MAX_FAILURES;
            }

            public void recordSuccess(String userId) {
                redis.del("login-failures:" + userId);
            }
        }
      `,
    },
    answer: [14],
    lineNotes: {
      '13': '`INCR` is atomic and creates the key with value 1 if it does not exist. Concurrent failures are counted correctly.',
      '15': 'Locking on the fifth failure matches the policy. Changing the comparison would not explain a lockout after failures spaced 10 minutes apart.',
      '19': 'Resetting on success is part of the policy.',
    },
    explanation:
      'Line 14 sets the expiry **on every failure**, so every failure restarts the 15-minute timer. The window no longer starts at the first failure; it ends 15 minutes after the **last** one. A client that fails at least once every 15 minutes keeps the key alive for ever:\n\n- 0 min: count 1, expires at 15.\n- 10 min: count 2, expires at 25.\n- 20, 30 min: counts 3 and 4.\n- 40 min: count 5: locked.\n\nThe fix is to set the expiry only when the window starts. Two options:\n\n- `EXPIRE key 900 NX` (Redis 7.0 and later) sets the expiry only if the key has none. Sending it after every `INCR`, in the same `MULTI`/`EXEC` or script, is correct and also self-healing: if a crash ever left the key without a TTL, the next call adds one.\n- `if (failures == 1) expire(...)` works too, but if the process dies between `INCR` and `EXPIRE`, the key never gets a TTL and the user stays locked out for ever. It needs a transaction or a Lua script to be safe.\n\nThe general lesson: `INCR` keeps an existing TTL, so the counter needs a TTL set exactly once per window.',
    productionImplications:
      'Refreshing a TTL on every write turns a fixed window into "idle timeout", which is right for sessions and wrong for counters. In throttling this produces lockouts for slow automated clients and support tickets that are hard to reproduce. Keep counter updates and their expiry atomic (a short Lua script, or `MULTI` with `INCR` and `EXPIRE ... NX`), monitor keys without TTL in throttling key spaces, and write a test that advances time between failures rather than firing them in a burst.',
    misconceptions: [
      {
        claim: 'Calling `EXPIRE` after each `INCR` keeps the window fixed.',
        correction: 'Each call resets the remaining time to the full value, so the key expires only after a quiet period of the full window.',
      },
      {
        claim: 'Setting the expiry only when the counter is 1 is always safe.',
        correction: 'Not as two separate commands: a crash between `INCR` and `EXPIRE` leaves a counter that never expires. Use a transaction, a script or `EXPIRE ... NX`.',
      },
    ],
    modelAnswer:
      'The bug is the expire on line 14: it runs on every failure, so every failure pushes the expiry out to fifteen minutes after the latest attempt. A client failing every ten minutes never lets the key expire, so the count reaches five after forty minutes. The window should start at the first failure. With Redis 7 I would send EXPIRE with NX after INCR in one transaction, which only sets the TTL when there is none and also repairs a key that somehow lost it. Setting the TTL only when the count is one also works, but only inside a transaction or a script, otherwise a crash between the two commands leaves a permanent lockout.',
    followUps: [
      {
        prompt: 'Write the throttle as a single Lua script and explain why that is preferable to two commands from the client.',
        difficulty: 'intermediate',
        keyPoints: [
          'local n = redis.call("INCR", KEYS[1]); if n == 1 then redis.call("EXPIRE", KEYS[1], ARGV[1]) end; return n',
          'The script runs atomically, so no client crash or concurrent call can separate INCR and EXPIRE',
          'One round trip instead of two',
          'In Cluster the key is declared in KEYS so it is routed correctly',
        ],
      },
    ],
    prerequisites: ['Redis INCR and EXPIRE', 'Fixed-window counters'],
    versions: [{ tech: 'Redis', range: '7.0+', note: 'EXPIRE accepts the NX, XX, GT and LT options from 7.0.' }],
    references: [
      { title: 'Redis documentation: EXPIRE', url: 'https://redis.io/docs/latest/commands/expire/', kind: 'official' },
      { title: 'Redis documentation: INCR', url: 'https://redis.io/docs/latest/commands/incr/', kind: 'official' },
    ],
    hints: ['Write down when the key expires after each of the five failures.'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'redis-data-005',
    tags: ['expiry', 'active-expiry', 'replication', 'hash-field-expiration', 'clocks'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'How Redis actually removes expired keys',
    prompt:
      'A team relies on TTLs for sessions, rate-limit counters and cached objects on a Redis master with two replicas. Which statements about expiry are true? Select all that apply.',
    options: [
      {
        id: 'active-cycle',
        text: 'An expired key that is never accessed again is still removed, by a periodic cycle that samples keys with a TTL.',
        rationale:
          'True. Besides passive expiry on access, Redis runs an active cycle that samples keys with a TTL and deletes those that have expired, repeating while many of the sample are expired.',
      },
      {
        id: 'replica-own-clock',
        text: 'Each replica deletes expired keys on its own schedule, using its own clock, independently of the master.',
        rationale:
          'False. Replicas do not expire keys independently. They wait for the `DEL` that the master generates, which keeps the data set consistent. A replica promoted to master starts expiring keys itself.',
      },
      {
        id: 'del-propagated',
        text: 'When a key expires on the master, a `DEL` is written to the AOF and sent to the replicas.',
        rationale: 'True. Expiry is centralised in the master, which synthesises a `DEL` for the AOF and the replication stream.',
      },
      {
        id: 'absolute-time',
        text: 'Expiry times are stored as absolute Unix timestamps, so moving the server clock forward can make keys expire early.',
        rationale:
          'True. The documentation gives the example of a key with a 1000-second TTL that expires immediately when the clock is set 2000 seconds ahead, and warns about loading an RDB file on a machine with a very different clock.',
      },
      {
        id: 'hash-fields',
        text: 'Since Redis 7.4, individual fields of a hash can have their own TTL, set with `HEXPIRE`.',
        rationale: 'True. `HEXPIRE` and related commands, available since 7.4, expire single fields while the rest of the hash remains.',
      },
      {
        id: 'exact-reclaim',
        text: 'Memory used by a key is reclaimed at the exact millisecond its TTL elapses, because Redis keeps a timer for each key.',
        rationale:
          'False. The expiry *time* is precise, and an expired key is never returned to clients, but removal happens on access or in the sampling cycle, so memory can be held for a while after expiry.',
      },
      {
        id: 'noeviction-waits',
        text: 'With `maxmemory-policy noeviction`, expired keys are kept until memory runs out, and only then removed.',
        rationale:
          'False. Expiry and eviction are separate mechanisms. Expired keys are removed by passive and active expiry under every eviction policy.',
      },
    ],
    answer: ['active-cycle', 'del-propagated', 'absolute-time', 'hash-fields'],
    explanation:
      '**Two ways to expire.** A key is expired *passively* when a command touches it and finds it past its time, and *actively* by a background cycle that runs about ten times a second, samples keys that have a TTL, deletes the expired ones and repeats while more than about a quarter of a sample was expired. So keys that nobody reads again are still reclaimed, but not at the exact moment they expire.\n\n**Expiry is centralised in the master.** When the master expires a key it synthesises a `DEL` into the AOF and the replication stream. Replicas do not expire keys on their own; they keep the expiry metadata so that a replica promoted to master can take over expiring.\n\n**Absolute timestamps.** Expiry is stored as a Unix time in milliseconds. A clock jump on the server moves every expiry with it, and an RDB file loaded on a machine whose clock is far ahead can see its keys expire at load time.\n\n**Field expiry.** Before 7.4 only whole keys could expire, which pushed designs towards one key per item. `HEXPIRE` and the related `HPEXPIRE`, `HTTL` and `HPERSIST` give individual hash fields their own TTL.\n\n**Expiry is not eviction.** Eviction policies decide what to remove when memory is full; expiry removes keys whose time has passed, whatever the policy.',
    productionImplications:
      'Plan memory for expired-but-not-yet-reclaimed keys, especially after bulk loads with identical TTLs: when a large share of keys expires in the same second, the active cycle can run longer and add latency. Keep server clocks disciplined with NTP and avoid large manual corrections on Redis hosts. Do not read from replicas to decide whether a security token is still valid if that decision must be exact; the master is the authority for expiry. Where many small items share a lifecycle, hash-field expiry (7.4 and later) can replace thousands of tiny keys.',
    misconceptions: [
      {
        claim: 'An expired key disappears from memory exactly when its TTL reaches zero.',
        correction: 'It is no longer visible, but it is removed on the next access or by the sampling cycle, so memory is reclaimed somewhat later.',
      },
      {
        claim: 'Replicas expire keys themselves, so they never hold expired data.',
        correction: 'Replicas wait for the master\'s `DEL`. Expiry is centralised in the master to keep replicas consistent.',
      },
      {
        claim: 'Only whole keys can have a TTL in Redis.',
        correction: 'Since Redis 7.4, hash fields can have their own TTL with `HEXPIRE`.',
      },
    ],
    modelAnswer:
      'Redis expires keys two ways: passively when a command touches an expired key, and actively with a cycle that samples keys with a TTL about ten times a second and deletes expired ones, so untouched keys are reclaimed eventually but not at the exact millisecond. Expiry is centralised in the master, which writes a DEL to the AOF and the replication stream; replicas do not expire on their own. Expiry times are absolute Unix timestamps, so a clock jump forward expires keys early. And since 7.4 hash fields can have their own TTL with HEXPIRE. Expiry is also independent of the eviction policy: noeviction does not keep expired keys around.',
    followUps: [
      {
        prompt: 'A nightly job writes 20 million keys with `EXPIREAT` set to the same second. What happens at that second, and how would you change the job?',
        difficulty: 'advanced',
        keyPoints: [
          'The active expiry cycle finds most of its samples expired and keeps looping, which can block the server and add latency',
          'At the same time every cache entry disappears at once, an avalanche for the backing store',
          'Spread expiry times with random jitter over a window',
          'Or refresh entries before they expire instead of letting them all lapse',
        ],
      },
    ],
    prerequisites: ['TTL and expiry', 'Master and replica replication'],
    versions: [
      { tech: 'Redis', range: '2.6+', note: 'Expiry precision of 0 to 1 ms and millisecond timestamps.' },
      { tech: 'Redis', range: '7.4+', note: 'HEXPIRE and related hash-field expiration commands.' },
    ],
    references: [
      { title: 'Redis documentation: EXPIRE (appendix: Redis expires)', url: 'https://redis.io/docs/latest/commands/expire/', kind: 'official' },
      { title: 'Redis documentation: HEXPIRE', url: 'https://redis.io/docs/latest/commands/hexpire/', kind: 'official' },
      { title: 'Redis documentation: Diagnosing latency issues (latency generated by expires)', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '51abefd2327d26fa', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Redis EXPIRE documentation (how Redis expires keys, replication, absolute times).' },
  },
])
