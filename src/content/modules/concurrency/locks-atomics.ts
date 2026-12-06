import { code, defineQuestions } from '@/content/define'

export default defineQuestions('concurrency', 'locks-atomics', [
  {
    id: 'concurrency-locks-001',
    tags: ['deadlock', 'lock-ordering', 'synchronized', 'thread-dump'],
    difficulty: 'intermediate',
    format: 'concurrency-issue',
    interaction: 'single',
    title: 'Two transfers that block each other forever',
    prompt:
      'Under load the transfer service stops making progress. A thread dump shows two threads in state `BLOCKED`, each waiting for a monitor the other one holds: one is executing `transfer(A, B, …)`, the other `transfer(B, A, …)`.\n\nWhich change removes the deadlock, keeps debit and credit atomic with respect to other threads, and still lets transfers between unrelated account pairs run in parallel?',
    exhibits: [
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        code: code`
          public class TransferService {

              public void transfer(Account from, Account to, BigDecimal amount) {
                  synchronized (from) {
                      synchronized (to) {
                          from.debit(amount);
                          to.credit(amount);
                      }
                  }
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'order',
        text: 'Always lock the account with the smaller id first, whatever the direction of the transfer.',
        rationale:
          'Correct. With one global acquisition order no thread can hold the "later" lock while waiting for the "earlier" one, so a cycle cannot form. Both locks are still held during debit and credit, and unrelated pairs do not contend.',
      },
      {
        id: 'fair-lock',
        text: 'Give each account a fair `ReentrantLock` and call `lock()` on `from`, then on `to`.',
        rationale:
          'Fairness decides who gets a lock next when several threads wait for it. It does nothing about two threads each holding one lock and waiting for the other. The acquisition order is unchanged, so the cycle is unchanged.',
      },
      {
        id: 'global',
        text: 'Declare `transfer` as a `synchronized` method of the singleton service.',
        rationale:
          'This does remove the deadlock, but by serialising every transfer in the system behind one lock. Transfers between unrelated accounts can no longer run in parallel, which the question requires.',
      },
      {
        id: 'sequential',
        text: 'Lock `from`, debit and release it; then lock `to`, credit and release it.',
        rationale:
          'No thread ever holds two locks, so there is no deadlock, but the operation is no longer atomic: between the two steps other threads see money that has left one account and not arrived in the other, and a failure in between needs compensation.',
      },
      {
        id: 'atomic-balances',
        text: 'Remove the locks and keep each balance in an `AtomicReference<BigDecimal>` updated with compare-and-swap.',
        rationale:
          'Each balance update becomes atomic on its own, but nothing ties the two updates together. The invariant spans two objects, and a single-variable CAS cannot protect a two-variable invariant.',
      },
    ],
    answer: 'order',
    explanation:
      'A deadlock needs a **cycle** in the "holds one lock, waits for another" relation. Here the acquisition order is decided by the caller\'s arguments: `transfer(A, B)` takes A then B, `transfer(B, A)` takes B then A. If each thread gets its first lock before the other gets its second, both wait forever. Intrinsic locks have no timeout and cannot be interrupted while waiting, so the threads never recover.\n\nThe standard remedy is a **global lock order**: decide the order from a property of the objects themselves (here the account id), not from parameter position.\n\n```java\nAccount first  = from.id() < to.id() ? from : to;\nAccount second = first == from ? to : from;\nsynchronized (first) {\n    synchronized (second) { ... }\n}\n```\n\nEvery thread now climbs the locks in the same direction, so no thread can hold a higher lock while waiting for a lower one, and the cycle is impossible. A transfer from an account to itself must be rejected or handled separately.',
    productionImplications:
      'The JVM reports intrinsic-lock deadlocks explicitly: `jstack` or `jcmd <pid> Thread.print` ends with "Found one Java-level deadlock", and `ThreadMXBean.findDeadlockedThreads()` can back a health check. The only cure for a deadlocked JVM is a restart, so prevention matters. The same pattern exists one level down: two database transactions that update the same two rows in opposite order deadlock too, and the database resolves it by aborting one of them. Sorting the rows by key before locking (`SELECT ... FOR UPDATE` in id order) is the same fix.',
    misconceptions: [
      {
        claim: 'Deadlocks need many threads and heavy load, so they are a scaling problem.',
        correction:
          'Two threads and two locks are enough. Load only raises the chance that the two unlucky interleavings meet.',
      },
      {
        claim: 'Switching from `synchronized` to `ReentrantLock` fixes deadlocks.',
        correction:
          '`lock()` deadlocks exactly as `synchronized` does. What `ReentrantLock` adds is `tryLock` with a timeout, which lets a thread give up, release what it holds and retry. That turns a deadlock into a retry, and needs backoff to avoid livelock.',
      },
    ],
    modelAnswer:
      'The dump shows the classic lock-ordering deadlock: the order in which the two monitors are taken depends on the argument order, so a transfer from A to B and one from B to A can each grab their first lock and wait for the second forever. I would impose a global order, always locking the account with the lower id first, so a cycle cannot form, and I keep both locks for the debit and the credit so the transfer stays atomic. A single global lock would also work but kills parallelism, and locking the accounts one after the other gives up atomicity. I would also reject a transfer where both accounts are the same, and add a deadlock check on the thread MX bean to our health diagnostics.',
    followUps: [
      {
        prompt: 'The objects to lock have no natural ordering key. How do you still impose an order?',
        difficulty: 'advanced',
        keyPoints: [
          'Use System.identityHashCode as the ordering key',
          'Identity hash codes can collide, so add a global tie-breaker lock that is taken only in that rare case',
          'Or restructure so that one coarser lock (per shard or per stripe) covers both objects',
        ],
      },
      {
        prompt: 'How would `tryLock` with a timeout change the failure mode, and what new problem does it introduce?',
        difficulty: 'advanced',
        keyPoints: [
          'A thread that cannot get the second lock releases the first and retries, so nothing waits forever',
          'Two threads can repeatedly back off and collide again: livelock',
          'Randomised backoff and a retry limit are needed, and the caller must handle failure',
          'The unlock calls must be in finally blocks, which synchronized gives for free',
        ],
      },
      {
        prompt: 'The accounts are rows in PostgreSQL and the service runs on six instances. Does lock ordering in the JVM still help?',
        difficulty: 'expert',
        keyPoints: [
          'JVM locks are per process and give no protection across instances',
          'Apply the same idea in SQL: lock the rows in a fixed key order, for example SELECT ... FOR UPDATE ordered by id',
          'The database detects deadlocks and aborts one transaction, so the application also needs a bounded retry for that error',
          'Alternatives: a single atomic UPDATE per row with a check constraint, or optimistic locking with version columns',
        ],
      },
    ],
    prerequisites: ['Intrinsic locks', 'Thread states', 'Reading a thread dump'],
    versions: [],
    references: [
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 10.1, Deadlock (lock-ordering and dynamic lock order deadlocks)' },
      { title: 'The Java Tutorials: Deadlock', url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/deadlock.html', kind: 'official' },
      {
        title: 'ThreadMXBean.findDeadlockedThreads (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html',
        kind: 'official',
      },
    ],
    hints: ['In which order does each of the two threads acquire the two monitors?', 'What would have to be true for a cycle of waiting threads to be impossible?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'concurrency-locks-002',
    tags: ['compare-and-swap', 'atomic-long', 'lock-free', 'aba'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Tracking a high-water mark with compare-and-swap',
    prompt:
      'Many request threads call `record` with the latency they measured. Complete the method so that `maxLatencyNanos` always ends up holding the **largest** value ever recorded, without using a lock.',
    template: {
      language: 'java',
      code: code`
        private final AtomicLong maxLatencyNanos = new AtomicLong();

        void record(long latencyNanos) {
            long current;
            do {
                current = {{read}};
                if ({{guard}}) {
                    return;                 // nothing to do
                }
            } while (!maxLatencyNanos.{{update}});
        }
      `,
    },
    blanks: [
      {
        id: 'read',
        options: [
          {
            id: 'get',
            text: '`maxLatencyNanos.get()`',
            rationale: 'Correct. Each attempt starts from a fresh snapshot of the shared value, which is then used both for the decision and as the expected value of the swap.',
          },
          {
            id: 'get-and-set',
            text: '`maxLatencyNanos.getAndSet(latencyNanos)`',
            rationale:
              'This writes unconditionally before any comparison has been made. A small latency overwrites a larger maximum, and other threads can observe the wrong value.',
          },
          {
            id: 'get-and-increment',
            text: '`maxLatencyNanos.getAndIncrement()`',
            rationale: 'This changes the shared value as a side effect of reading it, so the stored maximum drifts upward by one on every call.',
          },
        ],
        answer: 'get',
      },
      {
        id: 'guard',
        options: [
          {
            id: 'not-larger',
            text: '`latencyNanos <= current`',
            rationale: 'Correct. If the new value does not beat the current maximum there is nothing to write, and the method must not loop.',
          },
          {
            id: 'larger',
            text: '`latencyNanos > current`',
            rationale: 'Inverted. The method would return exactly when it has a new maximum, and would try to store values that are not larger.',
          },
          {
            id: 'equal',
            text: '`latencyNanos == current`',
            rationale: 'Only an equal value stops the loop. A smaller latency would go on to replace a larger maximum.',
          },
        ],
        answer: 'not-larger',
      },
      {
        id: 'update',
        options: [
          {
            id: 'cas',
            text: '`compareAndSet(current, latencyNanos)`',
            rationale:
              'Correct. The write succeeds only if the value is still the one the decision was based on. If another thread changed it, the swap fails and the loop re-reads and re-decides.',
          },
          {
            id: 'cas-swapped',
            text: '`compareAndSet(latencyNanos, current)`',
            rationale: 'The arguments are (expected, new). This asks: "if the value equals my latency, replace it with the old maximum", which almost never matches and loops forever when it does not.',
          },
          {
            id: 'cas-reread',
            text: '`compareAndSet(maxLatencyNanos.get(), latencyNanos)`',
            rationale:
              'The expected value is re-read *after* the comparison. If another thread stored a larger maximum in between, this swap still succeeds and replaces it with the smaller value. The decision and the swap must use the same snapshot.',
          },
        ],
        answer: 'cas',
      },
    ],
    explanation:
      'This is the canonical **CAS retry loop**:\n\n1. Read a snapshot of the shared value.\n2. Decide, from that snapshot alone, what the new value should be (or that nothing needs to change).\n3. `compareAndSet(snapshot, newValue)`: write only if nobody changed the value since step 1. On failure, start again.\n\nThe essential rule is that the value used for the decision and the expected value of the swap are **the same snapshot**. Re-reading in between reintroduces the check-then-act race the loop exists to remove.\n\nThe loop is *lock-free*: a failed swap means some other thread succeeded, so the system as a whole always makes progress. Since Java 8 the JDK writes this loop for you: `maxLatencyNanos.accumulateAndGet(latencyNanos, Math::max)`.\n\n**ABA.** CAS compares values, not histories. If the value goes A → B → A between the read and the swap, the swap succeeds although the state changed. For a maximum that is harmless, because the decision depends only on the value. It becomes a real defect when equal values do not imply equal state, typically in linked structures that reuse nodes. `AtomicStampedReference` pairs the reference with a version stamp for those cases.',
    productionImplications:
      'Hand-written CAS loops are easy to get subtly wrong and hard to test, because the faulty interleavings are rare. Prefer `updateAndGet`, `accumulateAndGet`, or `LongAccumulator` when many threads contend. The function passed to these methods may be applied several times when swaps fail, so it must be free of side effects: no logging, no metrics, no I/O inside it. Under heavy contention a CAS loop burns CPU on retries and cache-line transfers, at which point a striped structure or a lock performs better.',
    misconceptions: [
      {
        claim: 'Using an atomic class makes any sequence of calls on it atomic.',
        correction:
          'Each method call is atomic. A `get()` followed by a `set()` is two calls with a gap between them, which is why the conditional update must go through `compareAndSet`.',
      },
      {
        claim: 'Lock-free code cannot make a thread wait, so it is always faster than a lock.',
        correction:
          'Lock-free guarantees that *some* thread progresses. An individual thread may retry many times, and under high contention the retries can cost more than a short critical section.',
      },
    ],
    modelAnswer:
      'I read the current maximum into a local, return immediately if my value is not larger, and otherwise try a compare-and-set from that same local to my value. If the swap fails, someone else changed the maximum, so I loop, re-read and decide again. The point is that the comparison and the expected value of the swap use one snapshot. In real code I would not write the loop at all: accumulateAndGet with Math max does exactly this. ABA is not an issue here because only the value matters, but I would think about it for anything pointer-based, where the same reference can come back with different contents.',
    followUps: [
      {
        prompt: 'Which JDK methods replace the hand-written loop, and what constraint do they put on the function you pass?',
        difficulty: 'intermediate',
        keyPoints: [
          'updateAndGet / getAndUpdate and accumulateAndGet / getAndAccumulate (Java 8+)',
          'The function may be re-applied when a swap fails because of contention',
          'So it must be side-effect-free and cheap',
        ],
      },
      {
        prompt: 'Describe a situation in Java where ABA causes a real bug, and how to prevent it.',
        difficulty: 'advanced',
        keyPoints: [
          'A lock-free stack or free list that recycles node objects: head is A, another thread pops A and B and pushes A back, and the first thread\'s CAS on A succeeds with a stale next pointer',
          'Garbage collection prevents address reuse while a reference is held, so the problem appears mainly with pooled or recycled objects',
          'AtomicStampedReference or AtomicMarkableReference add a version to the comparison',
          'Or never reuse nodes: allocate a fresh node per push',
        ],
      },
      {
        prompt: 'Is this method lock-free, wait-free, or neither? What is the practical difference?',
        difficulty: 'expert',
        keyPoints: [
          'Lock-free: whenever a CAS fails, another thread has succeeded, so system-wide progress is guaranteed',
          'Not wait-free: a particular thread has no bound on its number of retries',
          'Here the loop also ends as soon as a larger value is stored, which bounds retries in practice',
          'Wait-freedom matters for hard latency bounds; lock-freedom is usually enough to avoid deadlock and priority inversion',
        ],
      },
    ],
    prerequisites: ['Atomic classes', 'Check-then-act races'],
    versions: [{ tech: 'Java', range: '8+', note: 'accumulateAndGet and updateAndGet were added in Java 8.' }],
    references: [
      { title: 'AtomicLong (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/AtomicLong.html', kind: 'official' },
      {
        title: 'AtomicStampedReference (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/AtomicStampedReference.html',
        kind: 'official',
      },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Chapter 15, Atomic Variables and Nonblocking Synchronization' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'concurrency-locks-003',
    tags: ['long-adder', 'atomic-long', 'contention', 'metrics'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Choosing counters for a hot statistic and for a sequence',
    prompt:
      'A gateway on a 64-core host has two counters, both updated by about 200 request threads:\n\n1. **Requests per route.** Incremented on every request, several hundred thousand times per second. Read once every 15 seconds by a metrics scraper. A profiler shows this increment as the most contended operation in the process.\n2. **Outgoing message sequence.** Every outgoing message must carry a number that is unique and strictly increasing in the order the numbers are handed out.\n\nWhich pairing fits these two requirements?',
    options: [
      {
        id: 'adder-atomic',
        text: '`LongAdder` for the request counter, `AtomicLong` for the sequence',
        rationale:
          'Correct. The statistic is written constantly and read rarely, which is what `LongAdder` is designed for. The sequence needs "increment and tell me my value" as one atomic step, which `AtomicLong.incrementAndGet()` provides and `LongAdder` does not.',
      },
      {
        id: 'adder-both',
        text: '`LongAdder` for both',
        rationale:
          '`LongAdder` has no atomic increment-and-read. `increment()` followed by `sum()` lets two threads observe the same sum, and `sum()` is not even an atomic snapshot while updates are running. Sequence numbers would repeat.',
      },
      {
        id: 'atomic-both',
        text: '`AtomicLong` for both',
        rationale:
          'Both counters would be correct, but the profile says the request counter is the contention hot spot. All 200 threads compete for one memory location: failed CAS attempts and cache-line transfers between cores are exactly the cost `LongAdder` removes.',
      },
      {
        id: 'atomic-adder',
        text: '`AtomicLong` for the request counter, `LongAdder` for the sequence',
        rationale: 'Backwards on both counts: it keeps the contention where it hurts and uses a type that cannot hand out unique values for the sequence.',
      },
      {
        id: 'volatile',
        text: 'A `volatile long` with `++` for the request counter, `AtomicLong` for the sequence',
        rationale:
          'A volatile increment loses updates under concurrency, and the loss grows with the load being measured. It is not a statistical approximation. It also still makes every core write the same cache line.',
      },
    ],
    answer: 'adder-atomic',
    explanation:
      '`AtomicLong` keeps one value. Every increment is a compare-and-swap on the same memory location, so under heavy write contention threads repeatedly fail and retry, and the cache line holding the value bounces between cores.\n\n`LongAdder` spreads the writes. It keeps a base value plus an array of cells; when threads collide they are steered to different cells, each padded to sit on its own cache line. An increment usually touches a cell no other thread is using. `sum()` adds the base and all cells.\n\nThe trade-offs follow directly from that design:\n\n- Writes scale with cores; reads are slower, because they walk the cells.\n- `sum()` is **not an atomic snapshot**. Updates that happen during the summation may or may not be included.\n- There is no `incrementAndGet`, `compareAndSet` or any operation that reads and writes as a unit.\n- It uses more memory, up to roughly one padded cell per CPU for each adder.\n\nSo `LongAdder` is for statistics: many writers, occasional readers, and a slightly stale total is acceptable. Anything that makes a decision from the value it just produced (sequences, limits, ids) needs `AtomicLong` or a lock.',
    productionImplications:
      'With thousands of counters (per route, per tenant, per status code) the memory cost of `LongAdder` cells becomes visible, so do not use it for everything by default. Under low contention the two types perform alike. Metrics libraries such as Micrometer already use adder-style counters internally, so application code rarely needs to choose by hand. For a sequence that is a real bottleneck, the usual technique is to reduce the sharing instead: let each thread or instance reserve a block of numbers.',
    misconceptions: [
      {
        claim: '`LongAdder` is simply a faster `AtomicLong` and can replace it everywhere.',
        correction:
          'It trades away atomic read-modify-write and snapshot reads to get write scalability. It cannot implement a sequence, a limit check or a compare-and-set.',
      },
      {
        claim: '`sum()` returns the exact count at the moment it is called.',
        correction:
          'It returns a value that was correct at some combination of moments during the call. It is exact only when no updates are in flight.',
      },
    ],
    modelAnswer:
      'LongAdder for the request counter and AtomicLong for the sequence. The request counter is the textbook LongAdder case: written by every thread on every request, read every fifteen seconds, and a total that is a few increments stale is fine. It stripes the writes across padded cells so the cores stop fighting over one cache line. The sequence is different in kind: each caller needs to increment and get its own value back atomically, and LongAdder has no such operation, because its sum is not a snapshot. So that one stays an AtomicLong, and if it ever becomes the bottleneck I would hand out blocks of numbers per thread rather than change the counter type.',
    followUps: [
      {
        prompt: 'Why does contention on one `AtomicLong` slow down threads on different cores even though no lock is involved?',
        difficulty: 'advanced',
        keyPoints: [
          'A write needs the cache line in exclusive state on the writing core',
          'Each increment by another core invalidates the line and forces a transfer',
          'Failed CAS attempts are retried, adding wasted work',
          'Throughput can go down as cores are added',
        ],
      },
      {
        prompt: 'What is false sharing, and how does `LongAdder` avoid it between its cells?',
        difficulty: 'advanced',
        keyPoints: [
          'Independent variables on the same cache line invalidate each other when written by different cores',
          'The cells are padded (the JDK-internal @Contended annotation) so each occupies its own line',
          'That padding is the reason for the higher memory footprint',
        ],
      },
      {
        prompt: 'You must enforce "at most 10,000 requests per tenant per minute" on this path. Can the `LongAdder` count be used for the decision?',
        difficulty: 'expert',
        keyPoints: [
          'Not for an exact limit: increment then sum is not atomic, so concurrent threads can all pass the check',
          'An exact limit needs an atomic check-and-increment: a CAS loop on an AtomicLong, or a semaphore-style permit count',
          'If a small overshoot is acceptable, an approximate check on the adder may be a deliberate trade-off, stated as such',
          'Across several instances the limit needs a shared store or per-instance quotas anyway',
        ],
      },
    ],
    prerequisites: ['Compare-and-swap', 'CPU caches and cache lines'],
    versions: [{ tech: 'Java', range: '8+', note: 'LongAdder and LongAccumulator were added in Java 8.' }],
    references: [
      { title: 'LongAdder (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/LongAdder.html', kind: 'official' },
      { title: 'AtomicLong (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/AtomicLong.html', kind: 'official' },
    ],
    hints: ['Which of the two counters needs the value it just produced?', 'What does `LongAdder.sum()` promise while other threads are incrementing?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'concurrency-locks-004',
    tags: ['read-write-lock', 'lock-downgrade', 'reentrancy', 'try-lock'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Read and write locks taken by the same thread',
    prompt: 'A single thread acquires the two locks of a `ReentrantReadWriteLock` in different combinations. What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.concurrent.locks.ReentrantReadWriteLock;

          public class LockModes {
              public static void main(String[] args) {
                  ReentrantReadWriteLock rw = new ReentrantReadWriteLock();

                  rw.readLock().lock();
                  System.out.println("upgrade: " + rw.writeLock().tryLock());
                  rw.readLock().unlock();

                  rw.writeLock().lock();
                  System.out.println("downgrade: " + rw.readLock().tryLock());
                  System.out.println("reentrant: " + rw.writeLock().tryLock());
                  System.out.println("holds: write=" + rw.getWriteHoldCount() + " read=" + rw.getReadHoldCount());
              }
          }
        `,
        expectedOutput: 'upgrade: false\ndowngrade: true\nreentrant: true\nholds: write=2 read=1\n',
      },
    ],
    options: [
      {
        id: 'no-upgrade',
        text: '`upgrade: false`, `downgrade: true`, `reentrant: true`, `holds: write=2 read=1`',
        rationale:
          'Correct. A thread holding the read lock cannot obtain the write lock, even if it is the only reader. A thread holding the write lock may also take the read lock, and may take the write lock again.',
      },
      {
        id: 'all-true',
        text: '`upgrade: true`, `downgrade: true`, `reentrant: true`, `holds: write=2 read=1`',
        rationale:
          'Reentrancy does not extend from read to write. The write lock requires that no thread holds the read lock, and the implementation makes no exception for the requesting thread itself.',
      },
      {
        id: 'exclusive',
        text: '`upgrade: false`, `downgrade: false`, `reentrant: true`, `holds: write=2 read=0`',
        rationale:
          'Readers are excluded by *another* thread\'s write lock. The writer itself is allowed to acquire the read lock, which is what makes lock downgrading possible.',
      },
      {
        id: 'no-reentry',
        text: '`upgrade: false`, `downgrade: true`, `reentrant: false`, `holds: write=1 read=1`',
        rationale: 'The write lock is reentrant, as the class name says. `tryLock` by the owning thread succeeds and raises the hold count to 2.',
      },
    ],
    answer: 'no-upgrade',
    explanation:
      '`ReentrantReadWriteLock` has an asymmetric rule that its documentation states directly:\n\n- **Downgrading is allowed.** A thread holding the write lock can acquire the read lock and then release the write lock. It keeps reading without a gap in which another writer could get in.\n- **Upgrading is not possible.** A thread holding the read lock cannot acquire the write lock. `tryLock()` returns `false`; a plain `lock()` would block forever, because the thread waits for all read locks to be released and one of them is its own.\n\nThe reason for the asymmetry: if two readers both tried to upgrade, each would wait for the other to release its read lock. Refusing upgrades avoids that deadlock by design.\n\nBoth locks are reentrant, and hold counts are tracked per thread, hence `write=2 read=1` at the end.',
    productionImplications:
      'The upgrade attempt is a common way to freeze a service: a cache method takes the read lock, finds the entry stale and calls `writeLock().lock()` without releasing the read lock first. One thread is enough; it deadlocks with itself, and every later writer queues behind it. The correct sequence is: release the read lock, acquire the write lock, **re-check** the condition (another thread may have refreshed in between), update, optionally downgrade. Also measure before reaching for a read-write lock: its bookkeeping costs more than a plain lock, and it only pays off when reads dominate and hold the lock long enough to overlap.',
    misconceptions: [
      {
        claim: 'A reentrant lock lets the owning thread acquire any related lock again.',
        correction:
          'Reentrancy applies per lock mode: read after read, write after write, and read after write. Write after read is refused.',
      },
      {
        claim: 'A read-write lock is always faster than a mutex for read-mostly data.',
        correction:
          'Acquiring the read lock still writes shared state, so short critical sections on many cores can be slower than with a plain lock. Immutable snapshots behind a volatile reference, or `StampedLock` optimistic reads, often serve read-mostly data better.',
      },
    ],
    modelAnswer:
      'It prints upgrade false, downgrade true, reentrant true, and hold counts of two for write and one for read. A reentrant read-write lock supports downgrading, so the writer can take the read lock and then let go of the write lock, but it does not support upgrading: a reader asking for the write lock is refused by tryLock and would block forever with lock, because it waits for all readers to leave and it is one of them. In cache code I therefore release the read lock, take the write lock, check the condition again because someone may have beaten me to it, and only then update.',
    followUps: [
      {
        prompt: 'Write out the correct lock sequence for "read a cached value, and refresh it if it is stale".',
        difficulty: 'intermediate',
        keyPoints: [
          'Take the read lock, check; if fresh, read and unlock',
          'If stale: release the read lock, then acquire the write lock',
          'Re-check staleness under the write lock, refresh only if still needed',
          'Optionally acquire the read lock before releasing the write lock (downgrade), and release everything in finally blocks',
        ],
      },
      {
        prompt: 'When does a `ReentrantReadWriteLock` perform worse than a plain `ReentrantLock`?',
        difficulty: 'advanced',
        keyPoints: [
          'Short critical sections: the cost of maintaining reader counts dominates',
          'Readers still contend on the shared lock state, so read scalability is limited',
          'A significant share of writes removes most of the benefit',
          'Measure with realistic read/write ratios before choosing',
        ],
      },
      {
        prompt: 'How does `StampedLock` differ, and what do you give up by using it?',
        difficulty: 'expert',
        keyPoints: [
          'Optimistic read: read without blocking writers, then validate the stamp and fall back to a read lock if a write intervened',
          'Not reentrant: re-acquiring in the same thread can deadlock',
          'No Condition support for read locks and no ownership tracking, so misuse is harder to diagnose',
          'Code inside an optimistic read can see inconsistent state and must not act on it before validation',
        ],
      },
    ],
    prerequisites: ['Reentrant locks', 'Readers-writer locking'],
    versions: [{ tech: 'Java', range: '5+', note: 'Behaviour documented for ReentrantReadWriteLock; StampedLock was added in Java 8.' }],
    references: [
      {
        title: 'ReentrantReadWriteLock (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantReadWriteLock.html',
        kind: 'official',
      },
      {
        title: 'StampedLock (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/StampedLock.html',
        kind: 'official',
      },
    ],
    hints: ['What would happen if two readers both waited to become the writer?', '`tryLock()` never blocks: it reports whether the lock could be taken right now.'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
])
