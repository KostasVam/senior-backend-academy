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
        text: 'Hand out an increasing number with each lock grant and have the storage refuse writes numbered lower than one it already accepted.',
        rationale:
          'Correct. Each worker sends its number with every write. `worker-a` would write with a lower number than `worker-b` and be refused. The check is made by the resource at the moment of the write, so it does not depend on the paused worker knowing that its lease has expired.',
      },
      {
        id: 'longer-ttl',
        text: 'Raise the lock TTL from 10 seconds to 60 seconds, which is comfortably above the longest pause observed so far.',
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
  {
    id: 'redis-locks-004',
    tags: ['rate-limiting', 'token-bucket', 'lazy-refill', 'bursts'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Counting the requests a lazily refilled bucket admits',
    prompt:
      'The class below is the arithmetic of a token-bucket limiter, the same logic a Redis Lua script would run per client, written as plain Python with explicit timestamps so it can run without a server. What does the program print?',
    exhibits: [
      {
        id: 'bucket',
        kind: 'code',
        language: 'python',
        title: 'bucket.py',
        code: code`
          class TokenBucket:
              def __init__(self, capacity, refill_per_sec):
                  self.capacity = capacity
                  self.rate = refill_per_sec
                  self.tokens = capacity
                  self.updated = 0.0

              def allow(self, now):
                  elapsed = now - self.updated
                  self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
                  self.updated = now
                  if self.tokens >= 1:
                      self.tokens -= 1
                      return True
                  return False


          bucket = TokenBucket(capacity=4, refill_per_sec=0.5)
          arrivals = [0.0] * 6 + [1.0, 2.0, 3.0, 4.0] + [14.0] * 5
          accepted = [t for t in arrivals if bucket.allow(t)]
          print(len(accepted), accepted)
        `,
        expectedOutput: '10 [0.0, 0.0, 0.0, 0.0, 2.0, 4.0, 14.0, 14.0, 14.0, 14.0]\n',
      },
    ],
    options: [
      {
        id: 'ten',
        text: '`10 [0.0, 0.0, 0.0, 0.0, 2.0, 4.0, 14.0, 14.0, 14.0, 14.0]`',
        rationale:
          'Correct. Four requests drain the full bucket at 0. Half a token accrues per second, so the calls at 1 and 3 see 0.5 and are rejected, while those at 2 and 4 see 1.0 and pass. By 14 the bucket would hold 5 tokens but is capped at 4, so four of the five pass.',
      },
      {
        id: 'eleven',
        text: '`11 [0.0, 0.0, 0.0, 0.0, 2.0, 4.0, 14.0, 14.0, 14.0, 14.0, 14.0]`',
        rationale: 'This ignores the `min(self.capacity, ...)` cap. Ten idle seconds at 0.5 per second would give 5 tokens, but the bucket never holds more than 4.',
      },
      {
        id: 'eight',
        text: '`8 [0.0, 0.0, 0.0, 0.0, 14.0, 14.0, 14.0, 14.0]`',
        rationale:
          'This assumes a rejected call throws away its half token. The code keeps fractional tokens: the call at 1 stores 0.5 and updates the timestamp, so at 2 the bucket holds 1.0.',
      },
      {
        id: 'twelve',
        text: '`12 [0.0, 0.0, 0.0, 0.0, 1.0, 2.0, 3.0, 4.0, 14.0, 14.0, 14.0, 14.0]`',
        rationale: 'This reads `refill_per_sec=0.5` as one token every half second, that is 2 per second. The rate is half a token per second.',
      },
    ],
    answer: 'ten',
    explanation:
      'A lazily refilled bucket does not run a timer. On each request it adds `elapsed × rate` tokens, caps the result at the capacity, records the time, and spends a token if at least one is available.\n\n- **t = 0** (six calls): the bucket starts full with 4 tokens. Four calls pass, two are rejected. Tokens: 0.\n- **t = 1**: +0.5, tokens 0.5: rejected. The fractional token is kept.\n- **t = 2**: +0.5, tokens 1.0: accepted. Tokens: 0.\n- **t = 3**: 0.5: rejected. **t = 4**: 1.0: accepted.\n- **t = 14** (five calls): ten seconds × 0.5 = 5 tokens, capped at **4**. Four pass, one is rejected.\n\nTotal: 4 + 1 + 1 + 4 = **10**.\n\nThe example shows the two parameters at work: the capacity bounds the burst (4 at once, even after a long idle period) and the rate bounds the sustained throughput (one request every two seconds).',
    productionImplications:
      'In Redis this logic runs as one Lua script per request, storing `tokens` and `updated` in a hash per client with a TTL so idle clients cost nothing. Take the time from one source (the Redis server time inside the script, or a single clock) because application servers disagree by milliseconds to seconds, and a client whose clock runs behind gets negative elapsed time. Keep fractional tokens, as here; implementations that round down on every call silently lower the rate for clients that poll often. Choose the capacity from the burst you are willing to absorb and the rate from the sustained load.',
    misconceptions: [
      {
        claim: 'A token bucket refills to capacity after any idle period, plus whatever accrued.',
        correction: 'Refill is capped at the capacity; a long idle period never allows more than one full burst.',
      },
      {
        claim: 'Lazy refill loses the partial tokens of rejected requests.',
        correction: 'Only if the implementation rounds or resets them. This one keeps fractions, so the accrual continues across rejected calls.',
      },
    ],
    modelAnswer:
      'The bucket starts with four tokens, so four of the six requests at time zero pass. It refills half a token per second, kept as a fraction: at one second there is half a token, rejected; at two there is one, accepted; same pattern at three and four. At fourteen, ten seconds would give five tokens but the cap is four, so four of the five pass. That is ten accepted, and it prints 10 followed by the list of those timestamps.',
    followUps: [
      {
        prompt: 'How would you implement this bucket in Redis so that concurrent requests from many API servers cannot both spend the last token?',
        difficulty: 'intermediate',
        keyPoints: [
          'Keep tokens and the last update time in a hash per client',
          'Run read, refill, check and decrement in one Lua script, which executes atomically',
          'Use the server time (TIME) inside the script, or pass one trusted clock, to avoid skew between servers',
          'Set a TTL of about capacity divided by rate so idle clients disappear',
        ],
      },
    ],
    prerequisites: ['Token bucket algorithm', 'Floating-point arithmetic in Python'],
    versions: [{ tech: 'Python', range: '3.11+', note: 'The snippet uses only the standard language.' }],
    references: [
      { title: 'Redis documentation: Scripting with Lua', url: 'https://redis.io/docs/latest/develop/programmability/eval-intro/', kind: 'official' },
      { title: 'Site Reliability Engineering, chapter 21: Handling Overload', url: 'https://sre.google/sre-book/handling-overload/', kind: 'book' },
    ],
    hints: ['Track the token count after every call, keeping fractions.', 'What does `min` do after the ten-second gap?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'redis-locks-005',
    tags: ['idempotency-keys', 'set-nx', 'payments', 'request-fingerprint', 'retries'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'The life of a payment request carrying an idempotency key',
    prompt:
      'A payments API supports client-supplied idempotency keys. Redis is the fast path; the payments database is the authority. A client sends a payment request, the server completes it, but the response is lost on the network and the client retries.\n\nPut the steps in order.',
    items: [
      { id: 'client-key', text: 'The client generates one idempotency key for this logical payment, before its first attempt.' },
      { id: 'fingerprint', text: 'The server receives the request and computes a hash of its significant fields (amount, currency, payee).' },
      { id: 'claim', text: 'The server runs `SET idem:<key> <in-progress, hash> NX EX 86400`, and the command succeeds.' },
      { id: 'commit', text: 'The server charges the payment, committing the payment row and the idempotency key (under a unique constraint) in one database transaction.' },
      { id: 'store-response', text: 'The server overwrites the Redis entry with the final status code and body, then sends the response.' },
      { id: 'retry', text: 'The response is lost on the way back; after its timeout the client retries with the same key and body.' },
      { id: 'replay', text: 'The server\'s `SET ... NX` fails; it reads the entry, checks that the stored hash matches the new request, and returns the stored response without charging again.' },
    ],
    order: ['client-key', 'fingerprint', 'claim', 'commit', 'store-response', 'retry', 'replay'],
    explanation:
      'Each step depends on the one before it.\n\n1. **The key belongs to the logical operation**, so it is created once before the first attempt and reused on every retry. A key generated per attempt would make every retry look new.\n2. **The fingerprint is computed first**, because it is stored with the claim. It lets the server detect a client that reuses a key for a *different* request, which should be rejected (typically with 422), not answered with an unrelated stored response.\n3. **Claim before acting.** `SET ... NX` is atomic, so of two concurrent requests with the same key only one proceeds; the other sees "in progress" and gets a retryable conflict. Claiming *after* charging would let two concurrent requests both charge.\n4. **The database is the authority.** Redis replication is asynchronous and keys can be lost in a failover or evicted. Committing the key with the payment, under a unique constraint, guarantees that even if Redis forgets, a second charge cannot commit.\n5. **Store the response before sending it**, so that any retry arriving afterwards can be answered.\n6. **The lost response** is the case idempotency keys exist for.\n7. **Replay**: the claim fails, the hash matches, and the stored response is returned. No second charge.',
    productionImplications:
      'Decide what happens to the "in progress" marker if the server crashes after the claim: with a TTL of a day, the client would be blocked for a day, so many designs use a short TTL for the in-progress state and extend it when the final response is stored, or fall back to the database record. Retain keys for longer than clients retry (a day is common). Return a distinct, retryable status for "in progress". Monitor key reuse with mismatched fingerprints; it usually reveals a client bug. And never let Redis be the only record: an evicted or lost key must not turn into a duplicate charge.',
    misconceptions: [
      {
        claim: 'Checking whether the key exists and then setting it is equivalent to `SET ... NX`.',
        correction: 'Two concurrent requests can both see "absent" before either sets it. `SET ... NX` makes check and set one atomic step.',
      },
      {
        claim: 'If Redis holds the idempotency keys, the database does not need a unique constraint.',
        correction: 'Redis can lose keys through eviction or asynchronous failover. The database constraint is what finally prevents a duplicate charge.',
      },
    ],
    modelAnswer:
      'The client creates the key once for the payment and reuses it on every retry. On the server I hash the significant fields first, because I store that hash with the claim. Then I claim the key atomically with SET NX and an expiry, so concurrent duplicates cannot both proceed. I charge the payment and commit the idempotency key in the same database transaction with a unique constraint, because Redis can lose keys and the database is the real guard. I write the final response into Redis and only then reply. When the reply is lost and the client retries, the SET NX fails, I check the hash matches, and I return the stored response without charging again.',
    followUps: [
      {
        prompt: 'The server crashes right after the `SET ... NX` succeeds and before the database transaction starts. What does the client experience on retry, and how would you improve it?',
        difficulty: 'advanced',
        keyPoints: [
          'The Redis entry says "in progress" and nothing happened in the database',
          'With a 24-hour TTL, every retry gets "in progress" for a day',
          'Use a short TTL for the in-progress state (seconds to minutes) and extend it when storing the final response',
          'On a stale in-progress entry, check the database: no payment means it is safe to proceed after re-claiming',
        ],
      },
    ],
    prerequisites: ['Redis SET NX', 'Database unique constraints', 'At-least-once retries'],
    versions: [{ tech: 'Redis', range: '2.6.12+', note: 'SET with NX and EX options.' }],
    references: [
      { title: 'Redis documentation: SET', url: 'https://redis.io/docs/latest/commands/set/', kind: 'official' },
      { title: 'IETF draft: The Idempotency-Key HTTP Header Field', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'redis-locks-006',
    tags: ['distributed-sessions', 'session-store', 'jwt', 'session-revocation', 'eviction'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Moving web sessions out of the application servers',
    prompt:
      'A web application keeps HTTP sessions in the memory of its servers, behind a load balancer with sticky sessions. It is being moved to 12 stateless instances that scale automatically. Today a session holds the user id, roles, a CSRF token and the shopping cart (up to 50 KB). Two new requirements arrive with the move:\n\n- a user can "log out everywhere", and an administrator can revoke a user\'s access, effective within one minute;\n- a deployment or the loss of one instance must not log users out.\n\nThe team proposes either a Redis session store or signed JWTs in a cookie with no server-side state. Evaluate both and describe the design you would choose, including how it fails.',
    rubric: [
      { id: 'jwt-revocation', text: 'Explains that stateless JWTs cannot be revoked before expiry without server-side state, so the one-minute revocation requires short-lived tokens plus a server-side check or denylist', weight: 3, level: 'must' },
      { id: 'redis-store', text: 'Describes a Redis session store: random session id in a cookie, session data under a key with a TTL refreshed on activity, any instance can serve any request', weight: 2, level: 'must' },
      { id: 'logout-everywhere', text: 'Implements "log out everywhere" with a per-user index of session ids (a set) so all of a user\'s sessions can be deleted, or a per-user session version checked on each request', weight: 2, level: 'must' },
      { id: 'cart-out', text: 'Moves the cart out of the session into a durable store, since it is business data that should survive logout and session loss, and keeps sessions small', weight: 2, level: 'senior' },
      { id: 'eviction-ha', text: 'Configures the session store as a store: noeviction with sized memory, TTL on every key, persistence and replication chosen knowing that a failover can lose recent sessions', weight: 2, level: 'senior' },
      { id: 'concurrency', text: 'Addresses concurrent requests of one user writing the same session (last write wins on the whole blob versus per-attribute writes in a hash)', weight: 1, level: 'senior' },
      { id: 'security', text: 'Covers session security: new session id at login (fixation), HttpOnly, Secure and SameSite cookies, TLS and authentication to Redis, no secrets in the session', weight: 2, level: 'senior' },
      { id: 'failure-mode', text: 'States the behaviour when Redis is unavailable (everyone appears logged out or requests fail) and how to limit the blast radius', weight: 1, level: 'staff' },
      { id: 'capacity', text: 'Sizes the store: concurrent sessions times session size and the refresh write rate, and the cost of sliding expiry writes', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Claims JWTs can be revoked instantly without any server-side state',
      'Keeps the 50 KB cart in a JWT cookie',
      'Puts sessions in a Redis instance shared with a cache under an allkeys eviction policy',
      'Ignores what happens to users when Redis fails over or becomes unavailable',
    ],
    explanation:
      '**Stateless JWTs.** A signed token carries the claims, and any instance can verify it without a lookup, which is attractive for scaling. Its weakness is exactly the first requirement: a valid token stays valid until it expires. Revocation within a minute needs either access tokens that live at most about a minute (with refresh tokens that *are* checked server-side) or a denylist checked on every request, which is server-side state again. A 50 KB cart also cannot live in a cookie: user agents are only required to support about 4 KB per cookie, and browsers enforce limits of about that size.\n\n**Redis session store.** The cookie holds only a random session id; the session lives in Redis under that id with a TTL that is extended on activity. Any instance can serve any request, so deployments and instance loss do not log anyone out. For "log out everywhere", keep a set of session ids per user and delete them all; an administrator\'s revocation is the same operation, effective at once.\n\n**Design details that decide whether it works.**\n\n- Move the **cart** to a durable store keyed by user: it is business data, users expect it after logging in on another device, and it keeps sessions small (a few hundred bytes).\n- Treat the instance as a **store**: `noeviction`, every key with a TTL, memory sized for peak sessions, alerts well below the limit. Under an eviction policy, sessions disappear under memory pressure and users are logged out at random.\n- **Replication and failover:** replication is asynchronous, so a failover can lose sessions created or extended in the last moments; for sessions that is usually acceptable (the user logs in again), and it should be stated.\n- **Concurrency:** two parallel requests that each read, modify and write the whole session overwrite each other; storing attributes as hash fields and writing only changed fields avoids most of it.\n- **Security:** issue a new session id at login, set `HttpOnly`, `Secure` and `SameSite` on the cookie, use TLS and authentication (ACL users) to Redis, and keep no secrets in the session.\n- **Unavailability:** if Redis is down, nobody can be authenticated. Decide whether to fail closed (errors) and keep the session store separate from caches so that cache incidents cannot cause it.\n\nA common hybrid is short-lived JWT access tokens for stateless verification plus a Redis-backed refresh token or session record that enforces revocation.',
    productionImplications:
      'Sessions in Redis turn "the cache is having a bad day" into "everyone is logged out", so give the session store its own instance, policy and alerts. Sliding expiration means a write on many requests; refresh the TTL only when a meaningful part of it has elapsed to cut write load. Monitor session count, memory, evictions (which should be zero), and failover events correlated with login spikes. Rehearse an instance loss and a Redis failover in staging and measure how many users must log in again.',
    misconceptions: [
      {
        claim: 'JWTs remove the need for any server-side session state.',
        correction: 'They remove the lookup for verification. Revocation before expiry, logout everywhere and refresh still need state on the server.',
      },
      {
        claim: 'A Redis session store with replicas never loses sessions.',
        correction: 'Replication is asynchronous, so a failover can lose recent session writes. That is usually acceptable for sessions, but it should be a conscious decision.',
      },
    ],
    modelAnswer:
      'The revocation requirement decides it. A stateless JWT is valid until it expires, so revoking within a minute means either one-minute tokens with a server-checked refresh, or a denylist on every request, and both are server-side state. A 50 KB cart cannot go in a cookie anyway. So I would use a Redis session store: the cookie carries a random id, the session is a small hash in Redis with a TTL extended on activity, and any instance can serve the user, so deployments do not log anyone out. For log out everywhere I keep a set of session ids per user and delete them all, which also serves admin revocation instantly.\n\nI would take the cart out of the session into the database, keyed by user. The Redis instance is dedicated to sessions, with noeviction, a TTL on every key, memory sized for peak sessions, and alerts well below the limit. Replication is asynchronous, so a failover may log out a few users who just signed in; I would state that and accept it. Security basics: new session id at login, HttpOnly, Secure and SameSite cookies, TLS and ACLs to Redis. And if Redis is down, authentication fails, so it needs its own HA and must not share fate with the cache.',
    followUps: [
      {
        prompt: 'With sliding expiration, every request extends the session TTL. At 30,000 requests per second, what does that cost, and how would you reduce it?',
        difficulty: 'expert',
        keyPoints: [
          'Each request adds a write (EXPIRE or a hash write) to Redis and to its replication stream and AOF',
          'Refresh only when the remaining TTL has dropped below a threshold, for example half, which cuts writes by orders of magnitude',
          'Read the session and refresh in one round trip, or pipeline them',
          'Accept that the effective idle timeout then varies between half and the full TTL, and document it',
        ],
        modelAnswer:
          'Naively it doubles the Redis traffic: thirty thousand reads plus thirty thousand writes a second, and every write also goes into the replication stream and the AOF. Most of those writes change nothing useful, because the session was extended a second ago. I would refresh only when the remaining TTL has fallen below some threshold, say half of a thirty-minute timeout, which means at most one write per session every fifteen minutes. The trade-off is that the effective idle timeout becomes somewhere between fifteen and thirty minutes, which I would document and agree with security.',
      },
    ],
    prerequisites: ['HTTP sessions and cookies', 'JWT basics', 'Redis eviction and replication'],
    versions: [{ tech: 'Redis', range: '6.0+', note: 'ACL users and TLS support are available from 6.0.' }],
    references: [
      { title: 'OWASP Session Management Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html', kind: 'article', locator: 'Renew the Session ID After Any Privilege Level Change; Cookies (Secure, HttpOnly, SameSite)' },
      { title: 'RFC 7519: JSON Web Token (JWT)', url: 'https://www.rfc-editor.org/rfc/rfc7519', kind: 'spec', locator: 'Section 1 (Introduction) and 4.1.4 (exp claim)' },
      { title: 'RFC 6265: HTTP State Management Mechanism', url: 'https://www.rfc-editor.org/rfc/rfc6265', kind: 'spec', locator: 'Section 6.1 (Limits)' },
      { title: 'Redis documentation: Key eviction', url: 'https://redis.io/docs/latest/develop/reference/eviction/', kind: 'official', locator: 'Eviction policies' },
      { title: 'Redis documentation: Replication', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/replication/', kind: 'official', locator: 'Important facts about Redis replication' },
      { title: 'Spring Session reference documentation', url: 'https://docs.spring.io/spring-session/reference/', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions', 'explanation', 'rubric'], limitations: 'Redis, cookie, JWT and OWASP statements checked against sources. The JWT-versus-session trade-off and sizing advice is judgement, read for balance, not verified.', fingerprint: '870cbc0cbf6164c4' },
  },
])
