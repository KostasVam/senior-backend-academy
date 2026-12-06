import { code, defineQuestions } from '@/content/define'

export default defineQuestions('redis-caching', 'locks-limits-idempotency', [
  {
    id: 'redis-locks-001',
    tags: ['distributed-lock', 'set-nx-px', 'lua', 'ownership-token', 'atomicity'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Acquiring and releasing a single-instance Redis lock',
    prompt:
      'Workers use one Redis instance to make sure that only one of them processes invoice 7731 at a time. Each worker generates a fresh random `<token>` for every attempt.\n\nComplete the acquire command and the release script so that:\n\n- a lock whose holder crashed frees itself after 30 seconds,\n- acquiring never takes the lock away from another holder,\n- a worker can only release a lock that it still holds.',
    template: {
      language: 'plaintext',
      code: code`
        -- acquire: one command sent by the client
        SET lock:invoice:7731 <token> {{acquire}}

        -- release.lua: KEYS[1] = lock key, ARGV[1] = the token this worker stored
        if {{check}} then
          return {{action}}
        else
          return 0
        end
      `,
    },
    blanks: [
      {
        id: 'acquire',
        options: [
          {
            id: 'nx-px',
            text: '`NX PX 30000`',
            rationale: 'Correct. `NX` sets the key only if it does not exist, and `PX 30000` gives it a 30-second expiry, both in the same atomic command.',
          },
          {
            id: 'xx-px',
            text: '`XX PX 30000`',
            rationale: '`XX` sets the key only if it already exists. A free lock could never be taken, and a held lock would be overwritten with the caller\'s token.',
          },
          {
            id: 'nx-only',
            text: '`NX`',
            rationale: 'Mutual exclusion holds, but without an expiry a holder that crashes leaves the lock in place for ever.',
          },
          {
            id: 'px-only',
            text: '`PX 30000`',
            rationale: 'Without `NX` the command overwrites unconditionally, so every caller "acquires" the lock and replaces the previous holder\'s token.',
          },
        ],
        answer: 'nx-px',
      },
      {
        id: 'check',
        options: [
          {
            id: 'token-match',
            text: '`redis.call(\'GET\', KEYS[1]) == ARGV[1]`',
            rationale: 'Correct. The lock is released only if the stored value is still this worker\'s token, which means it is still this worker\'s lock.',
          },
          {
            id: 'exists',
            text: '`redis.call(\'EXISTS\', KEYS[1]) == 1`',
            rationale: 'This is true whoever holds the lock. A worker whose lease expired would delete the lock of the worker that acquired it afterwards.',
          },
          {
            id: 'ttl',
            text: '`redis.call(\'TTL\', KEYS[1]) > 0`',
            rationale: 'A positive TTL shows that some lock exists and will expire. It says nothing about who owns it.',
          },
          {
            id: 'key-equals',
            text: '`KEYS[1] == ARGV[1]`',
            rationale: 'This compares the name of the key with the token, which is never equal. The lock would never be released and would always run to expiry.',
          },
        ],
        answer: 'token-match',
      },
      {
        id: 'action',
        options: [
          {
            id: 'del',
            text: '`redis.call(\'DEL\', KEYS[1])`',
            rationale: 'Correct. Deleting the key frees the lock, and the script returns 1 so the caller knows the release took effect.',
          },
          {
            id: 'persist',
            text: '`redis.call(\'PERSIST\', KEYS[1])`',
            rationale: '`PERSIST` removes the expiry and keeps the key. The lock would then be held for ever.',
          },
          {
            id: 'set-empty',
            text: '`redis.call(\'SET\', KEYS[1], \'\')`',
            rationale: 'The key still exists, now without an expiry, so every later `SET ... NX` fails. The lock is never free again.',
          },
          {
            id: 'del-token',
            text: '`redis.call(\'DEL\', ARGV[1])`',
            rationale: 'This deletes a key named after the token, which does not exist. The lock key stays until it expires.',
          },
        ],
        answer: 'del',
      },
    ],
    explanation:
      'Three properties come from three details.\n\n- **Acquire atomically with an expiry.** `SET key token NX PX 30000` creates the key only if it is absent and attaches the expiry in the same command. The older `SETNX` followed by `EXPIRE` is two commands: a client that dies between them leaves a lock that never expires.\n- **Store a unique token.** The value identifies the holder. Without it nobody can tell their own lock from someone else\'s.\n- **Release with compare-and-delete in one script.** A lease can expire while its holder is still working. Another worker then acquires the lock, and a plain `DEL` from the first worker would remove the second worker\'s lock. Checking with `GET` and then calling `DEL` from the client does not fix it, because the lock can change hands between the two commands. A Lua script runs atomically on the server, so the comparison and the delete cannot be separated.\n\nWhat this lock still does **not** give: a guarantee that the holder stops working when its lease expires. A paused or slow holder can act after another worker has taken the lock. Safe release only prevents it from *unlocking* the other worker. Protecting the resource itself needs a fencing token checked by the resource.',
    productionImplications:
      'Decide what the lock is for. If it avoids duplicate work (two workers rendering the same report), this pattern on one Redis instance is adequate, and an occasional double execution is tolerable. If correctness depends on mutual exclusion, the lock alone is insufficient whatever the TTL, because the lease can outlive the holder\'s awareness of it, and because a Redis failover can lose the key. Size the TTL well above the normal duration of the work, log releases that return 0 (they show that a lease expired during the work) and prefer a maintained client library over hand-written scripts.',
    misconceptions: [
      {
        claim: '`SETNX` followed by `EXPIRE` is equivalent to `SET ... NX PX`.',
        correction: 'They are two commands. A crash between them leaves a lock without an expiry. The single `SET` with options is atomic.',
      },
      {
        claim: 'Releasing with a plain `DEL` is fine because only the holder calls it.',
        correction: 'The caller may no longer be the holder: its lease may have expired and another worker may own the key. Compare the token and delete in one script.',
      },
      {
        claim: 'A worker that successfully released its lock held it for the whole critical section.',
        correction: 'A release that returns 1 shows the lock was held at that moment. A release that returns 0 shows it was lost at some point, possibly long before.',
      },
    ],
    modelAnswer:
      'I acquire with a single SET with NX and PX: NX gives mutual exclusion, PX gives an expiry so a crashed holder cannot block for ever, and doing it in one command avoids a lock without a TTL. The value is a random token per attempt. I release with a small Lua script that deletes the key only if it still contains my token, because my lease might have expired and someone else might hold the lock, and a client-side get followed by del is not atomic. I would add that this only makes the lock itself well behaved. If my process pauses past the TTL I can still write to the resource after someone else has taken over, so where correctness matters the resource has to check a fencing token.',
    followUps: [
      {
        prompt: 'The work sometimes takes longer than the TTL. What are the options, and what does each leave open?',
        difficulty: 'advanced',
        keyPoints: [
          'A longer TTL delays recovery after a crash and still has no upper bound that covers every pause',
          'Renewal from a background thread (watchdog) must itself be compare-and-extend in a script, and stops working during a process pause or partition',
          'Renewal failure must abort the work, which the work has to support',
          'None of these removes the need for fencing when correctness depends on exclusivity',
        ],
      },
      {
        prompt: 'What happens to this lock when the Redis master fails over to a replica?',
        difficulty: 'advanced',
        keyPoints: [
          'Replication is asynchronous, so the promoted replica may not have the lock key',
          'A second worker can then acquire the lock while the first still believes it holds it',
          'Redlock addresses this by acquiring on a majority of independent masters, with assumptions about timing that have been criticised',
          'For correctness use a consensus-based lock service together with fencing tokens',
        ],
      },
    ],
    prerequisites: ['Redis SET options', 'Atomicity of Lua scripts in Redis'],
    versions: [{ tech: 'Redis', range: '2.6.12+', note: 'SET accepts the NX, XX, EX and PX options from 2.6.12.' }],
    references: [
      { title: 'Redis documentation: Distributed Locks with Redis', url: 'https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/', kind: 'official' },
      { title: 'Redis documentation: SET', url: 'https://redis.io/docs/latest/commands/set/', kind: 'official' },
      {
        title: 'Martin Kleppmann: How to do distributed locking',
        url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html',
        kind: 'article',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-locks-002',
    tags: ['distributed-lock', 'lease-expiration', 'fencing-token', 'gc-pause', 'redlock'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Two workers, one lock, and a report overwritten',
    prompt:
      'Workers build a monthly report under a Redis lock taken with `SET key token NX PX 10000` and released with a token-checking Lua script. Both workers logged the lines below. The stored report is the one from `worker-a`, which was computed from older data than the report of `worker-b`.\n\nWhich change prevents the late write of `worker-a` from taking effect?',
    exhibits: [
      {
        id: 'worker-logs',
        kind: 'code',
        language: 'plaintext',
        title: 'Merged worker logs',
        code: code`
          12:00:00.004 worker-a  lock acquired key=lock:report:2026-11 token=7f3a ttl=10000ms
          12:00:00.010 worker-a  aggregating ledger rows, batch 1/2
          12:00:02.871 worker-a  aggregating ledger rows, batch 2/2
          12:00:10.031 worker-b  lock acquired key=lock:report:2026-11 token=c9d1 ttl=10000ms
          12:00:12.411 worker-b  PUT reports/2026-11.csv rows=18230 status=200
          12:00:12.415 worker-b  lock released token=c9d1 result=1
          12:00:14.502 worker-a  resumed after stop-the-world GC pause of 11.6 s
          12:00:14.509 worker-a  PUT reports/2026-11.csv rows=18164 status=200
          12:00:14.512 worker-a  lock released token=7f3a result=0
        `,
      },
    ],
    options: [
      {
        id: 'fencing',
        text: 'Hand out an increasing number with every lock grant, send it with each write, and have the storage refuse a write whose number is lower than one it has already accepted.',
        rationale:
          'Correct. `worker-a` would write with a lower number than `worker-b` and be refused. The check is made by the resource at the moment of the write, so it does not depend on the paused worker knowing that its lease has expired.',
      },
      {
        id: 'longer-ttl',
        text: 'Raise the lock TTL from 10 seconds to 60 seconds, comfortably above the longest pause observed so far.',
        rationale:
          'This makes the event rarer, not impossible: pauses, slow I/O and network delays have no upper bound. It also means that after a real crash nobody can take the lock for a minute.',
      },
      {
        id: 'check-before-write',
        text: 'Have each worker read the lock key and confirm that it still contains its own token immediately before the PUT.',
        rationale:
          'The pause can fall between the check and the PUT. This is check-then-act across two systems, and the check can be arbitrarily old by the time the write arrives.',
      },
      {
        id: 'watchdog',
        text: 'Start a background thread in each worker that extends the TTL every 3 seconds for as long as the job is running.',
        rationale:
          'A stop-the-world pause stops the renewal thread too. The lease expires at 12:00:10 regardless, and the worker resumes without knowing.',
      },
      {
        id: 'redlock',
        text: 'Take the lock on a majority of five independent Redis masters with the Redlock algorithm in place of the single instance.',
        rationale:
          'Redlock addresses the loss of a lock when one Redis node fails. Here Redis behaved correctly: the lease expired during the pause. Redlock does not produce a fencing token and would allow the same sequence.',
      },
    ],
    answer: 'fencing',
    explanation:
      'Read the timestamps:\n\n- `worker-a` acquires at 12:00:00.004 with a 10-second lease, so the lease ends at 12:00:10.004.\n- Its GC pause of 11.6 s ends at 12:00:14.502, so it was frozen from about 12:00:02.9.\n- `worker-b` acquires at 12:00:10.031, **after** the lease expired. Redis did nothing wrong.\n- `worker-a` resumes, still believing it holds the lock, and overwrites the newer report. Its release returns 0: the token check protected the *lock*, but the damage was already done to the *resource*.\n\nA lease gives exclusivity only for as long as the holder\'s idea of time matches the lock service\'s, and a process cannot know that it was paused. No client-side measure closes this gap, because any check the client performs can be followed by another pause.\n\nThe remedy is to let the resource decide. Each grant carries a **fencing token**, a number that only increases. The storage keeps the highest token it has accepted and rejects lower ones. `worker-a` holds token 33, `worker-b` holds 34 and has written; the late write with 33 is refused.\n\nThis needs two things: a lock service that can issue monotonically increasing tokens, and a resource that supports a conditional write.',
    productionImplications:
      'Stop-the-world garbage collection is only one cause. Container CPU throttling, VM live migration, a slow disk, a long network stall between check and write, and clock jumps on the client all have the same effect. If a double execution only wastes work, accept it and make the work idempotent. If it corrupts data, the storage must enforce the order: a conditional update on a version or token column in a database, or a conditional write in an object store. A counter in the same Redis instance can serve as the token source only as long as it cannot go backwards, which a failover with asynchronous replication does not ensure; coordination services such as ZooKeeper or etcd expose a suitable increasing number with each lock.',
    misconceptions: [
      {
        claim: 'A lock with a correct ownership check on release guarantees mutual exclusion over the resource.',
        correction: 'It guarantees that a worker cannot release a lock that is no longer its own. It does not stop that worker from writing to the resource after its lease has expired.',
      },
      {
        claim: 'Redlock removes the need for fencing tokens.',
        correction:
          'Redlock is about surviving the failure of Redis nodes. A client paused beyond its lease behaves the same way against one node or five, and Redlock has no mechanism for generating fencing tokens.',
      },
      {
        claim: 'A sufficiently long TTL makes lease expiry during the work a theoretical concern.',
        correction: 'It trades the probability of this incident against the recovery time after a crash, and no finite TTL bounds every pause.',
      },
    ],
    modelAnswer:
      'The logs show the lease expired while worker-a was frozen in an 11.6-second GC pause. Worker-b acquired the lock legitimately 27 milliseconds after expiry, wrote and released. Worker-a woke up, could not know it had been paused, and overwrote the newer file; its release returned zero, which shows it had lost the lock. Longer TTLs, a watchdog or checking the lock just before writing only narrow the window, because a pause can always fall after the check. The fix is a fencing token: every grant gets a higher number, the writer sends it, and the storage rejects anything lower than what it has already accepted. That moves the decision to the resource, which is the only place that can enforce it.',
    followUps: [
      {
        prompt: 'The report is stored in a relational database instead of an object store. How would you implement the fencing check?',
        difficulty: 'advanced',
        keyPoints: [
          'Keep the highest accepted token in the row or in a companion row',
          'Write with a conditional update: `UPDATE ... SET ..., token = :t WHERE id = :id AND token <= :t` and treat zero affected rows as rejection',
          'The comparison and the write happen in one statement, so they are atomic',
          'If the database enforces the order anyway, ask whether optimistic locking alone would do without the Redis lock',
        ],
      },
      {
        prompt: 'What is Kleppmann\'s core objection to Redlock, and where does Redlock remain a reasonable choice?',
        difficulty: 'expert',
        keyPoints: [
          'It depends on timing assumptions: bounded network delay, bounded process pauses and clocks that advance at roughly the same rate',
          'Violating them (a pause, a clock jump on a Redis node) can let two clients hold the lock',
          'It offers no fencing token, so the resource cannot defend itself',
          'For efficiency locks a single instance is simpler and sufficient; for correctness use a consensus system with fencing',
          'Redlock is defensible only for the middle ground where an occasional double holder is tolerable but a single Redis node is not available enough',
        ],
      },
    ],
    prerequisites: ['Leases and TTLs', 'Stop-the-world pauses', 'Conditional writes'],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann: How to do distributed locking',
        url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html',
        kind: 'article',
      },
      { title: 'Redis documentation: Distributed Locks with Redis', url: 'https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 8, Process Pauses; The leader and the lock; Fencing tokens' },
    ],
    hints: ['When did the lease of worker-a end, and where was worker-a at that moment?', 'Which component is in a position to refuse the late write?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'redis-locks-003',
    tags: ['rate-limiting', 'fixed-window', 'sliding-window', 'token-bucket', 'accuracy'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Which limiter enforces a strict rolling-window bound',
    prompt:
      'A partner contract states: *no client may have more than 100 requests accepted in any 60-second interval*, wherever that interval starts. Four limiters are proposed. Each is implemented atomically per client in Redis, using one clock.\n\nWhich one enforces the contract as written?',
    options: [
      {
        id: 'fixed',
        text: 'Fixed window: increment a counter keyed by client and calendar minute; reject once the counter exceeds 100.',
        rationale:
          'A client can send 100 requests in the last second of one minute and 100 in the first second of the next: 200 accepted within two seconds, each window individually within its limit.',
      },
      {
        id: 'sliding-counter',
        text: 'Sliding window counter: reject when the current minute\'s count plus the previous minute\'s count, weighted by how much of that minute still lies within the last 60 seconds, exceeds 100.',
        rationale:
          'The weighting assumes the previous minute\'s requests were spread evenly. If they all arrived in its last seconds, the estimate is far below the true count and extra requests are accepted.',
      },
      {
        id: 'token-bucket',
        text: 'Token bucket: capacity 100 tokens, refilled steadily at 100 tokens per 60 seconds; each request takes one token.',
        rationale:
          'A full bucket allows a burst of 100 at once, and the refill admits close to another 100 over the following 60 seconds: about 200 in one interval. The bound over an interval is capacity plus refill, not the refill rate alone.',
      },
      {
        id: 'sliding-log',
        text: 'Sliding window log: keep the timestamps of accepted requests in a sorted set, drop those older than 60 seconds, and accept only if fewer than 100 remain.',
        rationale:
          'Correct. The decision uses the exact set of requests accepted in the 60 seconds ending now, so no interval can contain more than 100.',
      },
    ],
    answer: 'sliding-log',
    explanation:
      'Test each algorithm against its worst case.\n\n- **Fixed window** counts per calendar window. Bursts on either side of a boundary add up: up to **200** in any interval that straddles it.\n- **Sliding window counter** estimates the rolling count as `current + previous × overlap`. Example: 100 requests in the last 5 seconds of the previous minute. Thirty seconds into the current minute the overlap is 0.5, the estimate is 50, and 50 more are accepted. The true count for the last 60 seconds is **150**. The estimate is cheap (two counters) and usually close, but it is not a bound.\n- **Token bucket** with capacity *B* and refill rate *r* admits at most *B + r·t* in an interval of length *t*. With B = 100 and r = 100 per minute that is about **200** per 60 seconds. It is designed to allow bursts. It could meet this contract only with a smaller configuration, such as capacity 50 and 50 per minute.\n- **Sliding window log** stores one entry per accepted request and counts exactly. It is the only one of the four that enforces the statement as written.\n\nThe log\'s price is memory and work proportional to the limit: up to 100 entries per client, and a trim, a count and an insert per request, which must run in one script to be atomic.',
    productionImplications:
      'Most limits are not contractual to the request, and the cheaper algorithms are the right default: a token bucket when bursts are welcome, a sliding window counter when a smooth approximation is enough. The mistake is to promise one thing and build another. Write the requirement precisely (per calendar window, rolling window, or sustained rate with a burst allowance) and pick the algorithm from that. For an exact log in Redis use a sorted set per client with a TTL, take the time from one source to avoid skew between application servers, and remember that memory grows with limit times active clients.',
    misconceptions: [
      {
        claim: 'A token bucket refilled at 100 per minute limits a client to 100 requests per minute.',
        correction: 'It limits the long-run average to that rate. Over one minute it admits up to the bucket capacity in addition to the refill.',
      },
      {
        claim: 'A fixed window of 100 per minute never admits more than 100 requests in a minute.',
        correction: 'It never admits more than 100 in one *calendar* minute. An interval that crosses a boundary can contain up to 200.',
      },
      {
        claim: 'The sliding window counter is exact, only cheaper.',
        correction: 'It interpolates, assuming an even spread in the previous window. Bursty traffic makes it both over- and under-count.',
      },
    ],
    modelAnswer:
      'Only the sliding window log enforces it exactly, because it counts the actual requests accepted in the 60 seconds ending now. A fixed window lets through 200 around a boundary. The sliding counter interpolates the previous window and assumes its requests were evenly spread, so a burst at the end of the previous minute is undercounted. A token bucket with capacity 100 and that refill rate allows the full burst plus the refill, roughly 200 in a minute; it bounds the average, not the window. The log costs memory proportional to the limit per client, so I would use it where the bound is contractual and a token bucket or sliding counter elsewhere.',
    followUps: [
      {
        prompt: 'How would you implement the sliding window log atomically in Redis?',
        difficulty: 'advanced',
        keyPoints: [
          'One sorted set per client with the timestamp as score and a unique member per request',
          'In one Lua script: remove entries with a score older than now minus 60 seconds, count, and add the new entry only if the count is below the limit',
          'Set a TTL on the key so idle clients cost nothing',
          'Use a single time source for scores; clocks of different application servers disagree',
        ],
      },
      {
        prompt: 'The limiter runs against Redis Cluster and Redis becomes unreachable. What should the API do, and what does that imply for the contract?',
        difficulty: 'expert',
        keyPoints: [
          'Fail open or fail closed is a business decision: protecting partners\' access versus protecting the backend and the contract',
          'A common compromise is failing open to a conservative local in-process limit',
          'After a failover counters or log entries may be missing, so the limit can be exceeded briefly; an exact contractual bound cannot be promised across failures',
          'Make the degraded mode observable and time-limited',
        ],
      },
    ],
    prerequisites: ['Rate limiting goals', 'Redis sorted sets and counters'],
    versions: [],
    references: [
      { title: 'Redis documentation: INCR, Pattern: Rate limiter', url: 'https://redis.io/docs/latest/commands/incr/', kind: 'official' },
      { title: 'Site Reliability Engineering, chapter 21: Handling Overload', url: 'https://sre.google/sre-book/handling-overload/', kind: 'book' },
    ],
    hints: ['For each algorithm, construct the worst arrival pattern and count what is accepted in the busiest 60 seconds.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
