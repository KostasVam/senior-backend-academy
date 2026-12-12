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
  {
    id: 'concurrency-locks-005',
    tags: ['synchronized', 'intrinsic-locks', 'static-fields', 'lost-update'],
    difficulty: 'foundational',
    format: 'concurrency-issue',
    interaction: 'single',
    title: 'A shared posting count behind synchronized methods',
    prompt:
      'Many threads call `post` concurrently, each on a different `Ledger` instance. Every balance is correct, but `totalPostings()` reports fewer postings than were made.\n\nWhat is the cause?',
    exhibits: [
      {
        id: 'ledger',
        kind: 'code',
        language: 'java',
        code: code`
          public class Ledger {
              private static long totalPostings;
              private long balance;

              public synchronized void post(long amount) {
                  balance += amount;
                  totalPostings++;
              }

              public static synchronized long totalPostings() {
                  return totalPostings;
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'different-locks',
        text: '`post` locks the individual `Ledger` instance, so threads posting to different ledgers hold different locks and their `totalPostings++` operations interleave.',
        rationale:
          'Correct. A synchronized instance method locks `this`. The static field is shared by all instances, so it needs one lock common to all of them, such as `Ledger.class`, or an atomic counter.',
      },
      {
        id: 'one-lock',
        text: 'Instance and static synchronized methods share one lock per class, so the count is exact; the shortfall must come from reading it while posts are still running.',
        rationale:
          'They use two different locks: `this` for instance methods and the `Class` object for static ones. A snapshot taken during posting would be at most a few postings behind, not permanently short after all posts have finished.',
      },
      {
        id: 'needs-volatile',
        text: 'The static field is not `volatile`, so increments made by one thread stay invisible to the others. Declaring it `volatile` makes the count exact.',
        rationale:
          'Volatile would add visibility, but `++` would still be a read, an add and a write that two threads can interleave. The missing piece is mutual exclusion over one shared lock.',
      },
      {
        id: 'lock-elision',
        text: 'The JIT removes the lock in `post` because `balance` is private, so neither field is protected under load.',
        rationale:
          'Lock elision applies only when escape analysis proves that the lock object is never visible to another thread. A `Ledger` shared between threads is not such an object, and the balances being correct shows that the instance lock works.',
      },
    ],
    answer: 'different-locks',
    explanation:
      'Every `synchronized` method locks some object:\n\n- an **instance** method locks `this`;\n- a **static** method locks the `Class` object, here `Ledger.class`.\n\n`balance` belongs to one instance, so the instance lock protects it: two threads posting to the *same* ledger exclude each other. `totalPostings` is static and belongs to all instances. Threads posting to *different* ledgers hold *different* locks, so nothing stops two of them from running `totalPostings++` at the same time, and the read-add-write sequences interleave.\n\nThe static reader method uses yet another lock, the class lock, which no writer ever takes.\n\nFixes, in order of preference:\n\n- a `private static final LongAdder` (or `AtomicLong`) for the shared count, outside the instance lock;\n- or increment inside `synchronized (Ledger.class) { ... }`, so readers and writers of the static field agree on one lock.\n\nThe rule behind it: each piece of state has one guarding lock, and the scope of the lock must match the scope of the state.',
    productionImplications:
      'Mixing instance-level locks with class-level state is a frequent source of "the totals are slightly off" bugs in services that keep global counters, caches or registries in static fields. Static mutable state is shared by every instance and every thread in the class loader, so it deserves an explicit concurrency design. Prefer atomic classes or metrics library counters for global counts, and avoid locking on the `Class` object in library code, because any other code can lock it too.',
    misconceptions: [
      {
        claim: 'A class whose methods are all `synchronized` is thread-safe.',
        correction: 'Only if every piece of state is guarded by the lock its methods actually take. Static state accessed from instance methods is guarded by nothing shared.',
      },
      {
        claim: '`static synchronized` and `synchronized` methods of a class exclude each other.',
        correction: 'They lock different objects: the `Class` object and the instance. A static and an instance synchronized method can run at the same time.',
      },
    ],
    modelAnswer:
      'The instance method locks this, but the counter is static, so it is shared by all ledgers while each thread holds the lock of its own ledger. Two threads posting to different ledgers increment the static field at the same time and lose updates. The static getter locks the class object, which no writer ever takes, so it does not help either. I would move the global count to a static LongAdder or AtomicLong, or increment it under the class lock, so the lock matches the scope of the data.',
    followUps: [
      {
        prompt: 'Why is a `private final Object lock = new Object()` often preferred to `synchronized` methods or `synchronized (this)`?',
        difficulty: 'intermediate',
        keyPoints: [
          'synchronized methods lock this, which is visible to any code that holds a reference',
          'Outside code can lock the same object and cause contention or deadlock',
          'A private lock object keeps the locking policy encapsulated',
          'Locking on a Class object or interned string has the same exposure problem, globally',
        ],
      },
      {
        prompt: 'A `post` call now also writes an audit record to a database while holding the instance lock. What is the risk?',
        difficulty: 'advanced',
        keyPoints: [
          'Every other post to the same ledger waits for the database round trip',
          'A slow or hung database turns into blocked request threads',
          'Holding a lock while calling out invites deadlock if the callee needs another lock',
          'Keep critical sections to in-memory state; do I/O outside the lock',
        ],
      },
    ],
    prerequisites: ['Intrinsic locks', 'Static and instance members'],
    versions: [],
    references: [
      { title: 'The Java Tutorials: Intrinsic Locks and Synchronization', url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/locksync.html', kind: 'official' },
      { title: 'Java Language Specification, section 8.4.3.6: synchronized Methods', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.4.3.6', kind: 'spec' },
    ],
    hints: ['Which object does each synchronized method lock?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-locks-006',
    tags: ['condition-variables', 'reentrant-lock', 'spurious-wakeup', 'bounded-buffer'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A hand-written bounded buffer that occasionally loses items',
    prompt:
      'Eight producer threads and eight consumer threads share this buffer. Under load, a few items are never consumed, and a debugging assertion once observed `count == 65`.\n\nSelect the **one line** that must change.',
    snippet: {
      language: 'java',
      code: code`
        public class BoundedBuffer<T> {
            private final Object[] items = new Object[64];
            private int putIndex, takeIndex, count;
            private final ReentrantLock lock = new ReentrantLock();
            private final Condition notFull = lock.newCondition();
            private final Condition notEmpty = lock.newCondition();

            public void put(T item) throws InterruptedException {
                lock.lock();
                try {
                    if (count == items.length) {
                        notFull.await();
                    }
                    items[putIndex] = item;
                    putIndex = (putIndex + 1) % items.length;
                    count++;
                    notEmpty.signal();
                } finally {
                    lock.unlock();
                }
            }

            @SuppressWarnings("unchecked")
            public T take() throws InterruptedException {
                lock.lock();
                try {
                    while (count == 0) {
                        notEmpty.await();
                    }
                    T item = (T) items[takeIndex];
                    items[takeIndex] = null;
                    takeIndex = (takeIndex + 1) % items.length;
                    count--;
                    notFull.signal();
                    return item;
                } finally {
                    lock.unlock();
                }
            }
        }
      `,
    },
    answer: [11],
    lineNotes: {
      '9': '`lock()` is correctly placed before the `try`: if it threw, the `finally` would otherwise try to unlock a lock that was never acquired.',
      '12': '`await()` atomically releases the lock and suspends the thread, which is correct. The problem is what happens after it returns.',
      '17': '`signal()` rather than `signalAll()` is sufficient here, because there are separate conditions for "not full" and "not empty" and any one waiting consumer can take the item.',
      '27': 'This is the correct form: the condition is re-tested in a loop every time `await()` returns.',
    },
    explanation:
      'The producer waits with `if` instead of `while`. When `await()` returns, the producer assumes the buffer has room, but nothing guarantees that:\n\n- **Another thread may get in first.** `signal()` moves a waiting producer back to competing for the lock; it does not hand the lock over. Between the consumer\'s `unlock()` and the woken producer re-acquiring the lock, a newly arriving producer can call `lock()`, see `count == 63`, and fill the free slot. The woken producer then writes into a full buffer.\n- **Spurious wakeups.** The `Condition` documentation allows `await()` to return without any signal, and tells callers to wait in a loop.\n\nIn a full buffer `putIndex == takeIndex`, so the extra write overwrites the oldest unconsumed item, which is lost, and `count` becomes 65. From then on the indexes and the count disagree.\n\nThe fix is `while (count == items.length)`. The general rule for every condition wait, with `Condition.await()` or `Object.wait()`: **re-check the predicate in a loop after waking up**, while holding the lock.',
    productionImplications:
      'This bug passes most tests: it needs a full buffer, several producers and an unlucky interleaving, so it shows up as rare data loss under production load. Hand-written condition-variable code should be the exception. `ArrayBlockingQueue` implements exactly this structure correctly, and `LinkedBlockingQueue`, `put`/`take` and `offer`/`poll` with timeouts cover almost every producer-consumer need. If you do write it yourself, the loop around every wait is non-negotiable, and static analysis tools flag `wait()` or `await()` that is not inside a loop.',
    misconceptions: [
      {
        claim: 'After `signal()`, the woken thread runs next and finds the state exactly as the signalling thread left it.',
        correction:
          'The woken thread must re-acquire the lock and competes with every other thread that wants it. By the time it holds the lock again, the state may have changed.',
      },
      {
        claim: 'Spurious wakeups are a theoretical concern that modern JVMs never exhibit.',
        correction:
          'The specification permits them, and the barging scenario breaks `if`-based waiting even without them. The loop handles both.',
      },
    ],
    modelAnswer:
      'The producer checks for a full buffer with if instead of while. When await returns, the producer just assumes there is room. But signal only makes the producer eligible to re-acquire the lock; another producer can grab the lock first and fill the slot, and spurious wakeups are allowed as well. The woken producer then writes into a full buffer, which overwrites the oldest unconsumed item, because put and take indexes are equal when it is full, and count goes to 65. Changing the if to a while fixes it. Honestly, I would replace the class with an ArrayBlockingQueue, which is exactly this design, implemented correctly.',
    followUps: [
      {
        prompt: 'Would changing `signal()` to `signalAll()` on both conditions fix the bug while keeping the `if`?',
        difficulty: 'advanced',
        keyPoints: [
          'No: it wakes more producers, which makes the overfill more likely, not less',
          'Several producers woken by one free slot would all write',
          'signalAll is needed when waiters wait for different predicates on one condition; it never replaces the loop',
        ],
      },
      {
        prompt: 'The buffer is implemented with `synchronized`, `wait()` and `notify()` and a single monitor for both "not full" and "not empty". Why is `notify()` dangerous there?',
        difficulty: 'expert',
        keyPoints: [
          'Producers and consumers wait in the same wait set',
          'notify may wake a thread of the wrong kind, for example a producer when an item was added, which re-checks and waits again',
          'The signal is then lost and the right thread may wait forever: a missed-notification hang',
          'Use notifyAll with a loop, or separate Condition objects as in this class',
        ],
      },
    ],
    prerequisites: ['ReentrantLock', 'Condition variables', 'Producer-consumer'],
    versions: [],
    references: [
      { title: 'Condition (Java SE 21 API): spurious wakeups and waiting in a loop', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/Condition.html', kind: 'official' },
      { title: 'ArrayBlockingQueue (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ArrayBlockingQueue.html', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 14.2, Using condition queues' },
    ],
    hints: ['When `await()` returns, what does the producer know about the buffer?', 'Compare how `put` and `take` wait.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-locks-007',
    tags: ['wait-notify', 'intrinsic-locks', 'wait-set', 'condition-predicate'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'A consumer waiting on a monitor until an item arrives',
    prompt:
      'A consumer thread runs `synchronized (queue) { while (queue.isEmpty()) queue.wait(); return queue.remove(); }`. A producer runs `synchronized (queue) { queue.add(item); queue.notifyAll(); }`.\n\nThe consumer arrives first, while the queue is empty. Put the events in the order in which they happen.',
    items: [
      { id: 'enter', text: 'The consumer acquires the monitor of `queue` and finds the queue empty.' },
      { id: 'wait', text: 'The consumer calls `queue.wait()`, which releases the monitor and places the consumer in the wait set.' },
      { id: 'produce', text: 'The producer acquires the monitor, adds the item and calls `notifyAll()`.' },
      { id: 'release', text: 'The producer leaves its synchronized block and releases the monitor.' },
      { id: 'reacquire', text: 'The consumer re-acquires the monitor and returns from `wait()`.' },
      { id: 'recheck', text: 'The consumer evaluates `queue.isEmpty()` again, finds an item and removes it.' },
    ],
    order: ['enter', 'wait', 'produce', 'release', 'reacquire', 'recheck'],
    explanation:
      'The sequence follows from three rules of the monitor and wait-set mechanism (JLS 17.2):\n\n1. `wait()` may be called only while holding the monitor. It **releases** the monitor, fully even if held reentrantly, and adds the thread to the object\'s wait set. That release is what allows the producer to enter at all.\n2. `notify()`/`notifyAll()` also require the monitor. They remove waiting threads from the wait set, but those threads **cannot continue yet**: the notifier still holds the monitor.\n3. A notified thread must **re-acquire the monitor** before `wait()` returns, so it can resume only after the producer leaves its synchronized block, and it competes with any other thread that wants the monitor.\n\nAfter returning from `wait()`, the consumer goes round the `while` loop and checks the predicate again. That re-check is essential: another consumer may have taken the item first, or the wakeup may have been spurious.',
    productionImplications:
      'Calling `wait()` or `notify()` without holding the monitor throws `IllegalMonitorStateException`, which is how many people first meet these rules. Because a notified thread re-competes for the lock, notification is a hint that the state may have changed, never a guarantee. In application code, `BlockingQueue`, `CountDownLatch` and `CompletableFuture` hide this mechanism and are much harder to misuse. Reading thread dumps also depends on it: a thread in `WAITING (on object monitor)` is inside `wait()`, while one in `BLOCKED` is trying to (re-)enter a monitor.',
    misconceptions: [
      {
        claim: 'A thread inside `wait()` still holds the monitor, so nobody else can enter the synchronized block.',
        correction: '`wait()` releases the monitor while waiting and re-acquires it before returning. Otherwise no producer could ever add an item.',
      },
      {
        claim: '`notifyAll()` immediately transfers control to the waiting thread.',
        correction: 'The notifier keeps the monitor until it leaves the synchronized block. The waiter then competes to re-acquire it like any other thread.',
      },
    ],
    modelAnswer:
      'The consumer takes the monitor, sees the queue empty and calls wait, which releases the monitor and parks it in the wait set. That release is what lets the producer in. The producer adds the item and calls notifyAll, which makes the consumer eligible to continue, but the producer still holds the monitor, so the consumer only proceeds after the producer leaves its block. The consumer then re-acquires the monitor, returns from wait and re-checks the condition in the loop before removing the item, because another consumer could have taken it first or the wakeup could have been spurious.',
    followUps: [
      {
        prompt: 'In a thread dump taken at the moment between the producer\'s `notifyAll()` and the end of its synchronized block, what state is the consumer in?',
        difficulty: 'advanced',
        keyPoints: [
          'It has been removed from the wait set and is waiting to re-enter the monitor',
          'Thread dumps then typically show it as BLOCKED on the queue\'s monitor',
          'Before the notification it was WAITING (on object monitor) inside Object.wait',
          'The producer is RUNNABLE and holds the monitor',
        ],
      },
      {
        prompt: 'What happens if the producer calls `notifyAll()` before the consumer has called `wait()`, and why does the `while` loop protect against it?',
        difficulty: 'advanced',
        keyPoints: [
          'Notifications are not remembered: a notify with an empty wait set does nothing',
          'With the predicate check, the late consumer sees the item and does not wait at all',
          'Code that waits without checking a predicate can wait forever for a notification that already happened (missed signal)',
          'The state, not the notification, carries the information',
        ],
      },
    ],
    prerequisites: ['Intrinsic locks', 'Thread states'],
    versions: [],
    references: [
      { title: 'Java Language Specification, section 17.2: Wait Sets and Notification', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.2', kind: 'spec' },
      { title: 'Object (Java SE 21 API): wait, notify and notifyAll', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html', kind: 'official' },
    ],
    hints: ['Can the producer enter its synchronized block while the consumer holds the monitor?', 'When can a notified thread actually continue?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-locks-008',
    tags: ['lock-contention', 'lock-striping', 'throughput', 'amdahl'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    unit: 'requests per second',
    expected: 800,
    fullWithinPct: 5,
    partialWithinFactor: 1.5,
    title: 'Throughput ceiling after splitting a global lock',
    prompt:
      'A service runs on a host with 8 cores and 64 request threads. Each request needs **10 ms of CPU time**, of which **2 ms** are spent inside a critical section that, today, is guarded by **one global lock**. The rest of the work runs without locks. There is no I/O.\n\nThe team replaces the global lock with **16 lock stripes**, chosen by key; keys are spread evenly across the stripes. Ignoring the cost of locking itself and of context switches, what is the **maximum throughput** of the service after the change, in requests per second?',
    explanation:
      'Two independent ceilings apply, and throughput is limited by the lower one.\n\n**Lock ceiling.** A critical section can be executed by only one thread at a time per lock. One lock held for 2 ms per request allows at most 1 / 0.002 s = **500 requests per second**, however many cores or threads there are.\n\n**CPU ceiling.** 8 cores provide 8 CPU-seconds per second. At 10 ms per request that is 8 / 0.010 = **800 requests per second**.\n\n**Before the change** the lock ceiling, 500, is the lower one: the service tops out at 500 requests per second with cores partly idle (500 × 10 ms = 5 CPU-seconds per second, about 62% of the host).\n\n**After the change** each of 16 stripes can serve 500 requests per second, so the lock ceiling rises to 16 × 500 = 8,000 per second. The CPU ceiling does not move. The maximum throughput is therefore min(8,000, 800) = **800 requests per second**: a 1.6× improvement, not 16×.\n\nThis is Amdahl\'s law in practice: removing a serial bottleneck helps only until the next resource saturates.',
    productionImplications:
      'Lock contention shows up as low CPU utilisation with throughput that does not rise when threads are added, and as threads in `BLOCKED` or parked in `ReentrantLock` in thread dumps. JFR events such as `jdk.JavaMonitorEnter` and `jdk.ThreadPark` measure where threads wait. Before splitting a lock, estimate both ceilings: if the CPU ceiling is close, striping buys little and adds complexity, including the need to lock stripes in a fixed order whenever an operation spans several keys. Striping also assumes an even key distribution; a single hot key still serialises on its stripe.',
    misconceptions: [
      {
        claim: 'Splitting one lock into N stripes multiplies throughput by N.',
        correction: 'It multiplies the lock ceiling by N. Actual throughput rises only until another resource, here the CPU, becomes the bottleneck.',
      },
      {
        claim: 'Adding threads raises the throughput of a lock-bound service.',
        correction: 'Above the lock ceiling, extra threads only queue for the lock and add context switches and latency.',
      },
    ],
    modelAnswer:
      'I would compute two ceilings. The global lock is held two milliseconds per request, so it can never pass five hundred requests per second, regardless of cores. The CPU gives eight cores divided by ten milliseconds, so eight hundred per second. Today we are lock-bound at five hundred with the CPU only about sixty percent used. With sixteen stripes the lock ceiling becomes eight thousand, so the CPU becomes the limit, and the answer is eight hundred requests per second: a 1.6 times gain, not sixteen times. I would confirm with a profile that the lock really is the bottleneck before paying for the extra complexity.',
    followUps: [
      {
        prompt: 'After the change, the measured throughput is only 560 requests per second, and profiling shows one stripe is far busier than the others. What is happening, and what are the options?',
        difficulty: 'advanced',
        keyPoints: [
          'A hot key or skewed hash maps a large share of requests to one stripe, which has its own 500 per second ceiling',
          'Verify the distribution of keys to stripes, not just the number of stripes',
          'Options: shorten the critical section, split the hot key\'s state, use a lock-free structure for that path, or batch updates',
          'More stripes do not help a single hot key',
        ],
      },
      {
        prompt: 'Instead of striping, the team wants to shrink the critical section from 2 ms to 0.5 ms by moving work out of the lock. With the global lock kept, what is the ceiling now, and what must they check to keep it correct?',
        difficulty: 'expert',
        keyPoints: [
          'Lock ceiling becomes 2,000 per second, so the CPU ceiling of 800 binds',
          'Only work that touches the shared invariant must stay inside the lock',
          'Work moved out must operate on thread-confined or immutable data, or on a snapshot taken under the lock',
          'Check-then-act sequences split across the boundary reintroduce races',
        ],
      },
    ],
    prerequisites: ['Mutual exclusion', 'Throughput and utilisation', 'Lock striping'],
    versions: [],
    references: [
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Chapter 11, Performance and Scalability (11.2 Amdahl\'s law, 11.4 Reducing lock contention)' },
    ],
    hints: ['How many requests per second can pass through one lock that is held 2 ms each time?', 'What does the CPU allow, independently of locks?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'concurrency-locks-009',
    tags: ['stamped-lock', 'optimistic-read', 'validation', 'inconsistent-reads'],
    difficulty: 'expert',
    format: 'concurrency-issue',
    interaction: 'single',
    title: 'Sporadic exceptions from an optimistic read',
    prompt:
      '`append` is always called at least once before any reader starts, and `compact` runs every few minutes. Readers call `latest()` constantly. Rarely, `latest()` throws `ArrayIndexOutOfBoundsException`.\n\nWhich explanation is correct?',
    exhibits: [
      {
        id: 'history',
        kind: 'code',
        language: 'java',
        code: code`
          public class PriceHistory {
              private final StampedLock lock = new StampedLock();
              private long[] prices = new long[1024];
              private int size;

              public void append(long price) {
                  long stamp = lock.writeLock();
                  try {
                      if (size == prices.length) {
                          prices = Arrays.copyOf(prices, size * 2);
                      }
                      prices[size++] = price;
                  } finally {
                      lock.unlockWrite(stamp);
                  }
              }

              public void compact() {                          // keeps the last 8 prices
                  long stamp = lock.writeLock();
                  try {
                      if (size > 8) {
                          prices = Arrays.copyOfRange(prices, size - 8, size);
                          size = 8;
                      }
                  } finally {
                      lock.unlockWrite(stamp);
                  }
              }

              public long latest() {
                  long stamp = lock.tryOptimisticRead();
                  long[] snapshot = prices;
                  int n = size;
                  long value = snapshot[n - 1];
                  if (!lock.validate(stamp)) {
                      stamp = lock.readLock();
                      try {
                          value = prices[size - 1];
                      } finally {
                          lock.unlockRead(stamp);
                      }
                  }
                  return value;
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'use-before-validate',
        text: '`latest()` uses optimistically read values before `validate`: it can pair the new 8-element array from `compact` with the old `size` and throw.',
        rationale:
          'Correct. The exception escapes before validation can detect the conflict. Values read in optimistic mode may be mutually inconsistent until `validate` succeeds. Indexing with them can fail before the check runs. Copy the fields into locals, validate, and only then use them.',
      },
      {
        id: 'zero-stamp',
        text: '`tryOptimisticRead` returns 0 while a writer holds the lock, and `validate(0)` returns `true`, so readers proceed in the middle of a write.',
        rationale:
          'It does return 0 when the lock is held exclusively, but the documentation states that `validate` always returns `false` for a zero stamp. The reader would fall back to the read lock, provided it got that far.',
      },
      {
        id: 'reentrancy',
        text: 'The fallback calls `readLock()` while the optimistic stamp is still held. `StampedLock` is not reentrant, so this occasionally fails when a writer is waiting.',
        rationale:
          'An optimistic read acquires nothing, so there is nothing to re-enter. Non-reentrancy matters when a thread holding a real read or write lock tries to acquire the lock again, and it shows up as a hang, not an index exception.',
      },
      {
        id: 'needs-volatile',
        text: '`prices` and `size` are not volatile, so even after `validate` returns `true` the reader may use stale values. Both fields must be declared volatile for optimistic reads to work.',
        rationale:
          'The documentation guarantees that if `validate` returns `true`, the writes before the most recent write unlock happen-before the reads after `tryOptimisticRead`. The fields need no `volatile`; they need to be validated before use.',
      },
      {
        id: 'copy-under-lock',
        text: '`Arrays.copyOf` in `append` runs under the write lock and blocks optimistic readers, which time out with an exception.',
        rationale:
          'Optimistic reads never block and have no timeout. Writers do not wait for optimistic readers either; that is what makes the mode cheap.',
      },
    ],
    answer: 'use-before-validate',
    explanation:
      'An optimistic read is a bet that no writer intervenes. `tryOptimisticRead()` returns a stamp without acquiring anything, the reader copies fields into locals, and `validate(stamp)` then reports whether a write lock was acquired in the meantime. Only after a successful `validate` are the locals guaranteed to be a consistent snapshot.\n\nThe `StampedLock` documentation is explicit that fields read in optimistic mode "may be wildly inconsistent", and gives this exact case: reading an array or object reference and then accessing its elements or fields needs validation in between.\n\nHere is one failing interleaving. `compact` assigns the new 8-element array, then sets `size = 8`. A reader between those two writes reads the **new** `prices` and the **old** `size`, say 1,000. `snapshot[999]` throws immediately, before the code reaches `validate`. Without a happens-before edge, the reader may also see the two fields in other combinations.\n\nThe fix keeps the optimistic section to plain field copies:\n\n```java\nlong stamp = lock.tryOptimisticRead();\nlong[] snapshot = prices;\nint n = size;\nif (!lock.validate(stamp)) {\n    stamp = lock.readLock();\n    try { snapshot = prices; n = size; } finally { lock.unlockRead(stamp); }\n}\nreturn snapshot[n - 1];\n```\n\nIndexing the array after the snapshot has been validated is safe here, because writers never change a slot below `size` in an existing array, and a replaced array is never written again.',
    productionImplications:
      '`StampedLock` optimistic reads can make read-mostly structures fast, but they are an expert tool with sharp edges: code in the optimistic section must tolerate arbitrary garbage, must not loop on inconsistent values, must not throw, and must not call methods with side effects. The lock is also not reentrant and has no `Condition` support for read mode. Unless profiling shows that a read-write lock is the bottleneck, an immutable snapshot published through a `volatile` field or an `AtomicReference` is simpler and usually as fast for readers.',
    misconceptions: [
      {
        claim: 'If the result is validated afterwards, anything may be done with optimistically read values.',
        correction:
          'Validation can only reject a result that was produced. Operations that throw, loop forever or cause side effects on inconsistent data do their damage before validation runs.',
      },
      {
        claim: 'An optimistic read holds a lightweight read lock.',
        correction: 'It holds nothing. Writers proceed freely, and the stamp is merely a version number checked later.',
      },
    ],
    modelAnswer:
      'The bug is that latest uses the optimistically read values before validating them. An optimistic read takes no lock, so between reading prices and reading size a compaction can run, and the reader can get the new eight-element array with the old size of a thousand. Indexing with that throws, before validate ever gets the chance to say the read was inconsistent. The rule from the StampedLock documentation is to only copy fields into locals in the optimistic section, validate, fall back to the read lock if that fails, and then compute. The fields do not need to be volatile, a successful validate provides the ordering, and the zero-stamp case is already handled because validate of zero returns false.',
    followUps: [
      {
        prompt: 'Rewrite `latest()` without `StampedLock`, using an immutable snapshot. What changes for writers?',
        difficulty: 'expert',
        keyPoints: [
          'Keep prices and size together in an immutable record behind a volatile field or AtomicReference',
          'Readers do one volatile read and index into a consistent snapshot',
          'Writers build a new snapshot and publish it; with several writers use a lock or a CAS loop',
          'Appending then copies data, so it suits read-mostly workloads with small or chunked snapshots',
        ],
      },
      {
        prompt: 'When is `tryConvertToWriteLock` useful, and what does it return when the conversion is not possible?',
        difficulty: 'expert',
        keyPoints: [
          'It upgrades a read or optimistic stamp to a write stamp when that can be done immediately, avoiding a release-then-acquire gap',
          'From an optimistic read it succeeds only if the write lock is immediately available',
          'It returns 0 on failure; the caller must then release any held read lock and acquire the write lock normally',
          'Unlike ReentrantReadWriteLock, StampedLock supports this upgrade attempt',
        ],
      },
    ],
    prerequisites: ['Read-write locks', 'Happens-before', 'Optimistic concurrency'],
    versions: [{ tech: 'Java', range: '8+', note: 'StampedLock was added in Java 8; the documented semantics are unchanged through Java 25.' }],
    references: [
      {
        title: 'StampedLock (Java SE 21 API): optimistic reads and memory synchronization',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/StampedLock.html',
        kind: 'official',
      },
    ],
    hints: ['What can happen between reading `prices` and reading `size`?', 'Where does the exception occur relative to `validate`?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-locks-041',
    tags: ['locking-design', 'lock-granularity', 'shared-state', 'immutability'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Protecting a route registry shared by requests and a refresh job',
    prompt: [
      'A fictional gateway keeps a registry of routes: a map from path prefix to a `Route` (target pool, weight, health flag). Two kinds of thread use it:',
      '',
      '- **Request threads**, about 20,000 lookups per second, find the route for a path and read its target and health.',
      '- **A scheduler thread** runs every 10 seconds. It calls a configuration service over HTTP (50 to 500 ms), then adds, removes and updates routes, and marks routes unhealthy from a health-check result.',
      '',
      'Today every method of the registry is `synchronized`, including the scheduler\'s `refresh()`, which holds the lock while it calls the configuration service. Latency spikes line up with the refresh.',
      '',
      'Design the protection for this registry. State the invariants a request must be able to rely on, what is guarded and by what, what must not run under any lock, and why your design is safe. Compare it with at least one alternative.',
    ].join('\n'),
    rubric: [
      { id: 'invariant', text: 'States the invariant a request relies on, for example that a lookup sees one consistent version of the routing table and a route\'s fields from the same update, not a half-applied refresh', weight: 3, level: 'must' },
      { id: 'no-io-under-lock', text: 'Moves the remote call out of the critical section: fetch and build the new table first, then hold a lock, if any, only for the swap', weight: 3, level: 'must' },
      { id: 'mechanism-justified', text: 'Chooses a mechanism and explains why it preserves the invariant: an immutable snapshot published through a volatile or AtomicReference field, or a lock used by every reader and writer of the guarded state', weight: 3, level: 'must' },
      { id: 'visibility', text: 'Explains how readers are guaranteed to see the new table (the happens-before edge of the volatile write and read, or of unlock and lock), not only that the update is atomic', weight: 2, level: 'senior' },
      { id: 'writers', text: 'Handles several writers (refresh and health marking): serialises them with one writer lock or a compare-and-set retry loop, so one update cannot overwrite another', weight: 2, level: 'senior' },
      { id: 'alternative', text: 'Compares with a fine-grained alternative such as ConcurrentHashMap with per-entry updates and says what it loses (no consistent view across entries) and when it is still the better fit', weight: 2, level: 'senior' },
      { id: 'cost', text: 'Quantifies the cost of the choice, for example copying a table of a few thousand entries every 10 seconds against 20,000 lock-free reads per second', weight: 1, level: 'staff' },
      { id: 'verify', text: 'Says how the design would be tested or observed: a forced interleaving between swap and lookup, lock-wait or refresh-duration metrics', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Keeps the HTTP call inside the lock and only shortens it with a timeout',
      'Replaces synchronized with volatile on the map field while still mutating the map in place',
      'Uses ConcurrentHashMap and claims a refresh of many entries becomes atomic',
      'Names a lock type without stating which state it guards or which invariant it protects',
      'Proposes a read-write lock without noticing that the writer would still hold it across the remote call',
    ],
    explanation: [
      '**The problem is the lock scope, not the lock.** Every request waits for the refresh because the refresh holds the registry\'s monitor during a remote call of up to 500 ms. At 20,000 lookups per second, half a second of blocking queues about 10,000 requests. Any design that keeps I/O inside the critical section keeps the spikes.',
      '',
      '**Start from the invariant.** A request should see one consistent routing table: either the old one or the new one, never a table where half the routes are updated, and never a `Route` whose target is new and whose health is old. Two tools give that:',
      '',
      '- **Immutable snapshot, copy on write.** The scheduler fetches the configuration without any lock, builds a new immutable map of immutable `Route` values, and publishes it with one write to a `volatile` field or an `AtomicReference`. Readers read the field once and use that snapshot for the whole lookup. Nothing a reader touches is ever mutated, so no reader lock is needed. The volatile write happens-before every read that sees it, so readers see the fully built table. Health marking is a second writer; serialise the writers with one small lock around "read current, copy, modify, publish", or use `AtomicReference.updateAndGet` with a pure update function, so that a health update and a refresh cannot overwrite each other.',
      '- **A lock used correctly.** Keep the lock but build the new table outside it and hold the lock only for the assignment; readers still take the lock. This is correct but makes every read pay for the lock, which the snapshot avoids.',
      '',
      '**Alternatives.** A `ConcurrentHashMap` updated entry by entry is safe per entry and scales well, but a refresh of many entries is not atomic: a request can see some routes from the new configuration and some from the old. That is acceptable when entries are independent, not when a refresh must be applied as a unit. A `ReentrantReadWriteLock` helps only if the write section is short; holding the write lock across the HTTP call blocks all readers exactly as before.',
      '',
      '**Cost.** Copying a few thousand entries every 10 seconds is negligible next to 20,000 reads per second that take no lock. The snapshot design is wrong when writes are frequent and the table is large, because every write copies everything.',
    ].join('\n'),
    productionImplications:
      'Measure lock wait time and refresh duration separately; a profile that shows request threads BLOCKED on the registry monitor during refresh confirms the diagnosis. After the change, refresh duration can grow without affecting request latency, so alert on refresh staleness (age of the current snapshot) instead. Make the snapshot version visible in logs so that a request can be tied to the table it used.',
    misconceptions: [
      {
        claim: 'Making the map field volatile makes the registry thread-safe.',
        correction:
          'volatile makes the reference visible. If the scheduler mutates the map that readers already hold, readers still race with those mutations. volatile is safe here only when the published object is never modified afterwards.',
      },
      {
        claim: 'A ConcurrentHashMap makes a bulk refresh atomic.',
        correction:
          'Each operation is atomic on its own entry. A sequence of puts and removes is visible to readers part way through. Atomic replacement of the whole table needs a new map published as one reference.',
      },
    ],
    modelAnswer:
      'The spikes come from the refresh holding the registry lock across an HTTP call of up to half a second, so every lookup queues behind it. First I state the invariant: a request sees one complete version of the routing table, and each route\'s fields come from the same update. Then I separate the slow part from the shared state. The scheduler fetches the configuration with no lock held and builds a new immutable map of immutable routes. It publishes it with a single write to a volatile field. Readers read that field once and use the snapshot for the whole lookup, with no lock. That is safe because nothing a reader can reach is ever modified, and the volatile write happens-before any read that sees the new reference, so the reader sees the table fully built. Health marking is a second writer, so the writers share one small lock, or use AtomicReference.updateAndGet, to avoid lost updates between them. I would not use a ConcurrentHashMap updated in place, because a refresh would become visible half applied. Copying a few thousand entries every ten seconds costs nothing next to twenty thousand lock-free reads a second.',
    followUps: [
      {
        prompt: 'Health checks now mark routes unhealthy 200 times per second instead of every 10 seconds. Does your design still hold?',
        difficulty: 'advanced',
        keyPoints: [
          'Copy on write now copies the whole table 200 times a second; the cost grows with table size times write rate',
          'Writers contend on the writer lock or retry their compare-and-set more often',
          'Separate the frequently changing health state from the rarely changing topology: for example a ConcurrentHashMap or atomic flags per route for health, the snapshot for routes',
          'Restate which invariant spans both: if health and target must be consistent with each other, they must change together',
        ],
        modelAnswer:
          'Not unchanged. With 200 writes a second, copying the whole table each time becomes the cost, and writers contend. I would split the state by rate of change: topology stays an immutable snapshot replaced every ten seconds, and health becomes per-route state, for example an atomic flag or a ConcurrentHashMap keyed by route id, updated in place. That is safe only if no invariant ties a route\'s health to its other fields; if one does, they have to change together, and I would rather batch health changes into the snapshot every second.',
      },
      {
        prompt: 'A colleague proposes a `StampedLock` with optimistic reads instead of the snapshot. What would you check before agreeing?',
        difficulty: 'expert',
        keyPoints: [
          'Optimistic reads must copy fields into locals, then validate, and use the values only after a successful validate',
          'Code between tryOptimisticRead and validate can see inconsistent state and must not throw or loop on it',
          'StampedLock is not reentrant and has no conditions; the writer still must not hold it across I/O',
          'It mutates in place, so it gives a consistent read only per validated section, not a stable snapshot for a whole request',
        ],
        modelAnswer:
          'StampedLock can be fast, but the optimistic read is easy to get wrong: the reader copies the fields into locals, validates the stamp, and uses the copies only if validation succeeded, otherwise it retries or falls back to a read lock. Anything between the read and the validate can see a half-written state, so it must not dereference something that may be null or index into something that may have shrunk. It is not reentrant, and the writer still must not hold it across the HTTP call. And it protects one read section, while the snapshot gives the request one stable table for its whole lifetime. Unless measurements show the snapshot is too expensive, I would keep it because it is simpler to prove correct.',
      },
    ],
    prerequisites: ['Critical sections', 'Happens-before and volatile', 'Immutable objects'],
    versions: [],
    references: [
      { title: 'Java Language Specification, Java SE 21: chapter 17, Threads and Locks (happens-before)', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html', kind: 'official' },
      { title: 'java.util.concurrent package summary (Java SE 21): memory consistency properties', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Chapter 3, Sharing Objects; Chapter 11, Performance and Scalability' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '80c1cd04724aa1b6',
    },
  },
  {
    id: 'concurrency-locks-042',
    tags: ['locking-design', 'read-write-lock', 'stamped-lock', 'immutable-snapshot', 'read-mostly'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'Choosing the protection for a read-mostly cache',
    prompt: [
      'A fictional pricing service keeps an in-memory cache of about 5,000 currency conversion rates. It is read about 50,000 times per second by request threads on a 16-core host. A single updater thread replaces the rates in one batch every 60 seconds; building the new batch takes about 30 ms. Each read needs one rate and, for cross rates, two rates from the **same** batch.',
      '',
      'Choose between `synchronized`, `ReentrantReadWriteLock`, `StampedLock` and an immutable snapshot published through a `volatile` field. Justify the choice with the numbers given (assume a lookup inside any lock takes well under a microsecond), state the invariant it preserves, and say under what change in the numbers you would choose differently.',
    ].join('\n'),
    rubric: [
      { id: 'invariant', text: 'States the invariant: a cross rate uses two rates from the same batch, so a reader needs a consistent view, not just each rate atomically', weight: 3, level: 'must' },
      { id: 'ratio', text: 'Uses the read and write rates: 50,000 reads per second against one write per minute is about three million reads per write, so the read path matters and the write may be expensive', weight: 2, level: 'must' },
      { id: 'choice-justified', text: 'Chooses a mechanism that preserves the invariant and justifies it with correctness and simplicity, for example the immutable snapshot: one copy of 5,000 entries per minute, no lock on reads, and the two rates of a cross rate come from one batch by construction', weight: 3, level: 'must' },
      { id: 'utilisation', text: 'Estimates lock utilisation as hold time times rate (well under 1 microsecond times 50,000 per second is at most about 5 percent) and concludes that contention does not decide the choice at this rate', weight: 2, level: 'senior' },
      { id: 'when-contention', text: 'Says when contention would start to matter: at hundreds of thousands to millions of reads per second, or with long critical sections, synchronized serialises readers and the shared state of a read-write lock becomes a hot cache line', weight: 1, level: 'senior' },
      { id: 'stamped', text: 'Treats StampedLock optimistic reads accurately: no write to shared state on the read path, but copy then validate, retry on failure, not reentrant', weight: 2, level: 'senior' },
      { id: 'when-else', text: 'Names when the answer changes: frequent small writes or a very large map make copying expensive, favouring ConcurrentHashMap per entry or a lock', weight: 2, level: 'staff' },
      { id: 'measure', text: 'Proposes to confirm with a measurement (a JMH benchmark or lock contention profile) rather than relying on the argument alone', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Claims heavy lock contention at 50,000 reads per second without estimating how long the lock is held',
      'Uses ConcurrentHashMap and updates entries one by one without noticing that a cross rate can mix two batches',
      'Picks volatile on a mutable HashMap that the updater keeps modifying',
      'Gives no numbers at all',
    ],
    explanation: [
      '**What the numbers say.** 50,000 reads per second and one write per minute is about 3,000,000 reads per write. Whatever the write costs, it is paid once a minute. A lookup inside a lock takes well under a microsecond, so even a single exclusive lock is held at most about 50,000 × 1 µs = 5% of each second: contention is not what decides here. Every option is fast enough; the choice rests on the invariant, on how easy each option is to get right, and on headroom.',
      '',
      '**The invariant decides the shape.** A cross rate reads two entries and must not mix two batches. Per-entry thread safety (ConcurrentHashMap updated entry by entry) does not give that; a consistent view of the whole batch does.',
      '',
      '**Options.**',
      '',
      '- **Immutable snapshot behind a volatile field.** The updater builds a new unmodifiable map outside any lock (30 ms, on its own thread) and assigns it once. A reader reads the field once and takes both rates from that map. Reads take no lock and write no shared state, so there is nothing to forget and nothing to contend on if the rate grows. The volatile write happens-before every read that sees it, so a reader sees the batch fully built, and both rates of a cross rate come from one batch by construction. Cost: one map of 5,000 entries per minute and a short period where the old and new maps both exist. This is the best fit here.',
      '- **ReentrantReadWriteLock.** Correct if both reads of a cross rate happen under one read lock and the batch is swapped under the write lock. Every acquire and release updates the lock\'s shared state with atomic operations; at 50,000 per second that costs little, but at millions per second across 16 cores that cache line becomes contended. It also adds a rule to remember on every read path.',
      '- **synchronized.** Correct and simple, and at about 5% utilisation readers rarely wait for each other. It stops scaling once the read rate or the hold time grows by one or two orders of magnitude, because every read excludes every other.',
      '- **StampedLock optimistic read.** The read path writes no shared state, so it scales, but the code must copy both rates into locals, call `validate`, and retry or fall back to a read lock on failure. It is not reentrant. It earns its complexity when data is mutated in place and copying is too expensive, which is not the case at one write per minute.',
      '',
      '**When the answer changes.** With frequent small updates or a very large map, copying the whole map per write becomes the cost: per-entry structures (ConcurrentHashMap) or a lock become better, and the cross-rate invariant then needs a version number or a lock across both reads.',
    ].join('\n'),
    productionImplications:
      'Expose the age of the current snapshot as a metric, because the failure mode of the snapshot design is staleness when the updater dies, not contention. If the batch can be invalid, validate it before publishing; a published snapshot is visible to everyone at once. Confirm contention claims with a JMH benchmark or a lock profile (for example JFR lock events) before switching mechanisms.',
    misconceptions: [
      {
        claim: 'A read-write lock costs readers nothing as long as there is no writer.',
        correction:
          'Acquiring and releasing the read lock updates shared lock state. That is cheap at moderate rates, but with many cores and a very high read rate the shared state becomes a point of contention even when no writer exists.',
      },
      {
        claim: 'If every entry is read and written atomically, a computation over two entries is consistent.',
        correction:
          'Two atomic reads can come from different versions. A consistent view of several entries needs one snapshot, a lock over both reads, or a version check.',
      },
    ],
    modelAnswer:
      'I start from the numbers: fifty thousand reads a second against one write a minute, so about three million reads per write. A lookup takes well under a microsecond, so even one exclusive lock would be busy at most about five percent of the time; contention does not decide this. The write can be expensive, and the read path should be simple and hard to get wrong. I also need an invariant beyond per-entry safety: a cross rate must use two rates from the same batch. So I would publish an immutable snapshot. The updater builds a new unmodifiable map outside any lock and assigns it to a volatile field; a reader reads the field once and takes both rates from that one map. Readers take no lock, both rates come from one map by construction, and the volatile write happens-before any read that sees the new map, so readers see it fully built. synchronized or a read-write lock would also work at this rate, provided both reads of a cross rate sit inside one locked section; they become a bottleneck only at hundreds of thousands to millions of reads a second. StampedLock needs copy, validate and retry logic for no benefit here. If writes became frequent or the map very large, copying would dominate and I would reconsider, and I would confirm any of this with a benchmark rather than argue it.',
    followUps: [
      {
        prompt: 'How would you find out, rather than argue, at what read rate a read-write lock would start to cost more than the snapshot on this host?',
        difficulty: 'advanced',
        keyPoints: [
          'A JMH benchmark with readers on several threads and the realistic write rate, including a warm-up',
          'Measure throughput and tail latency at 1, 4 and 16 reader threads to see scaling',
          'Avoid dead-code elimination by consuming results (Blackhole)',
          'Corroborate in production-like runs with lock contention events from JFR',
        ],
        modelAnswer:
          'I would write a JMH benchmark with both implementations behind the same interface, readers on 1, 4 and 16 threads and a background writer at the real rate, with warm-up iterations and results consumed by a Blackhole so the JIT cannot remove the reads. I would raise the read rate until the read-write lock\'s throughput flattens while the snapshot keeps scaling; that rate is the headroom. At fifty thousand reads a second I expect no visible difference. Then I would check a production-like run with JFR lock events to see whether the lock shows up at all.',
      },
      {
        prompt: 'The updater now changes single rates 500 times per second as quotes arrive, and the map has grown to 200,000 entries. What do you change, and what happens to the cross-rate invariant?',
        difficulty: 'expert',
        keyPoints: [
          'Copying 200,000 entries 500 times per second is about 100 million entry copies per second: copy on write no longer fits',
          'Per-entry updates in a ConcurrentHashMap fit the write pattern',
          'The cross rate can then mix versions; decide whether that is acceptable or add a version per entry and retry, or a lock or StampedLock around paired reads',
          'State which staleness or mixing the business can tolerate rather than assuming perfect consistency',
        ],
        modelAnswer:
          'Copy on write no longer fits: 200,000 entries times 500 updates a second is about a hundred million copies a second. I would move to a ConcurrentHashMap updated per entry. That loses the batch-level consistency, so I have to decide whether a cross rate may combine two quotes received milliseconds apart. If it may, per-entry reads are fine. If not, I would store a version or timestamp with each quote and have the reader check that the pair is acceptable and retry otherwise, or protect paired reads with a StampedLock optimistic read with validation.',
      },
    ],
    prerequisites: ['ReentrantReadWriteLock', 'StampedLock', 'volatile and safe publication'],
    versions: [{ tech: 'Java', range: '8+', note: 'StampedLock was added in Java 8.' }],
    references: [
      { title: 'ReentrantReadWriteLock (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantReadWriteLock.html', kind: 'official' },
      { title: 'StampedLock (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/StampedLock.html', kind: 'official' },
      { title: 'Java Language Specification, Java SE 21: 17.4.5 Happens-before Order', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4.5', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'fd9acf82dce3ac89',
    },
  },
])
