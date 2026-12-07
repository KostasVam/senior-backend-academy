import { definePrimers } from '@/content/define'

export default definePrimers('concurrency', [
  {
    subtopic: 'memory-model',
    summary:
      'Concurrent bugs come from three separate properties that are easy to conflate: **atomicity** (an operation cannot be observed half done), **visibility** (a write by one thread becomes visible to another) and **ordering** (the order in which actions appear to happen). The Java Memory Model (JMM) defines when each is guaranteed.\n\nWithout a guarantee, the compiler, the JIT and the CPU are all free to reorder and cache. A program that passes every test on a laptop can therefore be wrong, and the fix is to establish a **happens-before** edge, not to add sleeps.',
    keyPoints: [
      '**Happens-before** is the JMM guarantee: if action A happens-before B, A\'s writes are visible to B. Edges come from program order within a thread, unlock then lock of the same monitor, a `volatile` write then a read of that variable, `Thread.start`, and `Thread.join`.',
      'A `volatile` write happens-before every later read of that field, so it publishes the writes made before it, and reads and writes of `volatile` `long` and `double` are atomic. It does not make `count++` atomic, because that is a read, an add and a write.',
      'A **data race** is two threads accessing a variable, at least one writing, with no happens-before between them. The result is not just a stale value: the JMM allows outcomes that no sequential interleaving explains, while a program without data races behaves as if sequentially consistent.',
      '**Safe publication** makes an object visible to other threads together with its fully constructed state: store it in a `volatile` field, publish through a lock, or hand it over through a concurrent collection. Final fields are the exception: a thread that sees the object sees them fully initialized even if it was published through a race, provided `this` does not escape during construction.',
      '**Double-checked locking** works only if the instance field is `volatile`: the unsynchronized first read races with the write, so without it another thread can see a non-null reference to a partly constructed object. A holder class, which relies on class initialization, or an enum avoids the problem.',
      'Thread-confined and immutable state needs no synchronization, and is the cheapest form of thread safety. Prefer it before reaching for locks.',
    ],
    pitfalls: [
      'Using a plain `boolean` flag to stop a loop. The JLS lets the compiler keep the value in a register, so the loop may never end; the flag must be `volatile` or checked through a synchronized or atomic mechanism.',
      'Assuming `volatile` makes a compound check-then-act safe, such as lazy initialization or `if (x < max) x++`.',
      'Believing "it worked in testing" shows correctness. Reordering depends on the CPU, the JIT state and load, so races can hide for months.',
      'Letting `this` escape in a constructor by registering a listener or starting a thread, which exposes a partly built object.',
    ],
    interviewAngle:
      'Interviewers show a small racy class and ask what can go wrong and how to repair it with the least machinery. A strong answer separates atomicity from visibility, names the happens-before edge that is missing, and chooses between `volatile`, a lock, an atomic or an immutable design. Staff candidates push back on shared mutable state altogether and prefer confinement, message passing or immutable snapshots.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: '3a5d3f0812578057',
      limitations: 'JLS 17 was read for happens-before, races, final fields and long/double. Double-checked locking was derived from those rules and the umd.edu declaration, not from the JLS text. Design advice is judgement.',
    },
  },
  {
    subtopic: 'locks-atomics',
    summary:
      'Mutual exclusion and lock-free updates are the two tools for protecting shared state. `synchronized` and `ReentrantLock` serialize access with a lock; atomics use hardware compare-and-swap (CAS) and retry on conflict. Each has a cost profile and a failure mode.\n\nThe senior-level concern is less the API than the failure analysis: how a design deadlocks, what contention does to throughput, and why a lock-free structure is not automatically faster.',
    keyPoints: [
      '`synchronized` acquires an intrinsic **monitor** on an object (or the `Class` for static methods). It is reentrant, releases automatically on exit including by exception, and provides mutual exclusion plus a happens-before edge from each unlock to the next lock of the same monitor.',
      '`ReentrantLock` adds `tryLock` with timeout, interruptible acquisition, optional fairness, and multiple `Condition` queues. The price is that you must call `unlock` in a `finally` block.',
      '`ReadWriteLock` (`ReentrantReadWriteLock`) allows concurrent readers and one writer. It helps only when reads dominate and the critical section is not tiny; it does not allow upgrading a read lock to a write lock, and `StampedLock` offers optimistic reads at the price of complexity.',
      '**CAS** atomically sets a value if it still equals an expected one. A typical update reads, computes and retries `compareAndSet` until it succeeds. Under heavy contention many retries are wasted, and `LongAdder` spreads updates over cells and sums them on read, so `sum()` is not an atomic snapshot but throughput is higher.',
      'The **ABA problem**: a value changes from A to B and back to A, so CAS succeeds although state changed. It matters for lock-free structures with pointers; `AtomicStampedReference` adds a version.',
      'A **deadlock** is a cycle of threads, each waiting for a monitor or lock that another in the cycle holds. Common preventions are acquiring locks in one global order and `tryLock` with a timeout. **Livelock** is threads reacting to each other without progress; **starvation** is a thread that never gets the lock.',
    ],
    pitfalls: [
      'Synchronizing on a public object, a `String` literal, or a boxed value. Literals are interned, so unrelated code can lock the same monitor, and boxing need not return the same object, so the lock may differ between calls.',
      'Calling alien code, such as a callback or a remote service, while holding a lock. It lengthens the critical section and creates deadlocks that no local review will find.',
      'Forgetting that two atomics are not atomic together. Updating two `AtomicInteger` fields that must stay consistent needs a lock or a single immutable state object swapped atomically.',
      'Using fair locks by default. The `ReentrantLock` documentation warns that fair locks can lower overall throughput, and fairness rarely addresses the real cause of starvation.',
    ],
    interviewAngle:
      'Interviewers ask you to make a counter, a cache or a bank transfer thread safe, and then to explain the deadlock in a two-account transfer. A strong answer states the invariant being protected, minimizes the critical section, and orders locks or uses a single lock. Senior answers measure contention rather than guessing, and know when `LongAdder`, striping or immutable snapshots beat one hot lock.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: 'e60c60161c4967de',
      limitations: 'Lock and atomic APIs were checked in the Java SE 21 docs and by running probes. ABA and the CAS retry loop were not checked against a source beyond the AtomicStampedReference docs.',
    },
  },
  {
    subtopic: 'executors-async',
    summary:
      'Threads are expensive and unbounded creation is a production hazard, so work is submitted to **executors** that manage a pool. Pool size, queue type and rejection policy together define how a service behaves under overload, which is the part interviewers care about.\n\n`CompletableFuture` composes asynchronous steps without blocking, and blocking queues provide the hand-off and **backpressure** between producers and consumers.',
    keyPoints: [
      '`ThreadPoolExecutor` takes core size, maximum size, a work queue, and a rejection handler. A new thread beyond the core size is created only when the **queue is full**, so with an unbounded queue the maximum size is never used.',
      '`Executors.newFixedThreadPool` uses an unbounded `LinkedBlockingQueue`, so overload turns into growing memory and latency. `newCachedThreadPool` has no thread limit and can exhaust memory or the OS. Production pools are usually built explicitly with a bounded queue.',
      'Rejection policies: `AbortPolicy` (throws `RejectedExecutionException`, default), `CallerRunsPolicy` (the submitter runs the task, which slows the producer and so applies backpressure), `DiscardPolicy` and `DiscardOldestPolicy`, which lose work silently.',
      'Sizing is a judgement, not a documented rule: CPU-bound work wants about the core count; I/O-bound work wants more, estimated from the ratio of wait to compute time. Separate pools (bulkheads) stop a slow dependency from consuming every thread.',
      '`CompletableFuture` chains with `thenApply`, `thenCompose` (flat-maps another future), `thenCombine` and `allOf`. Without an executor argument, the `*Async` variants run on the common `ForkJoinPool` (or on a new thread per task if its parallelism is below two), and blocking calls there starve other users of the pool.',
      'Exceptions in a stage complete it exceptionally and propagate to later stages; handle them with `exceptionally`, `handle` or `whenComplete`. `join` wraps them in `CompletionException`, and `get` in `ExecutionException`.',
      '**Backpressure** needs a bound somewhere: a bounded `ArrayBlockingQueue`, `put` blocking the producer, or `offer` with a timeout and an explicit overload response.',
    ],
    pitfalls: [
      'Submitting a task that waits on another task of the same bounded pool. All threads can end up waiting for work that cannot start, a deadlock called thread-pool starvation.',
      'Swallowing exceptions with `submit`. The exception is stored in the `Future`, and nobody sees it unless `get` is called.',
      'Forgetting `shutdown`. The default thread factory creates non-daemon threads, so the JVM does not exit and a redeploy leaks threads.',
      'Running blocking I/O in `supplyAsync` without a dedicated executor, which drains the common pool.',
    ],
    interviewAngle:
      'Interviewers ask what happens when a pool receives more work than it can handle, step by step through the core size, queue, maximum and rejection policy. A strong answer picks a bounded queue and a deliberate rejection policy, sizes pools from workload type, and describes how overload surfaces to callers. Staff-level answers cover timeouts, cancellation, isolation between dependencies and observability of queue depth.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: '89ecb547aa006441',
      limitations: 'ThreadPoolExecutor, Executors and CompletableFuture behaviour was checked in the docs and by running JDK 21.0.5. Pool sizing advice is judgement, not a documented rule.',
    },
  },
  {
    subtopic: 'coordination-virtual-threads',
    summary:
      'Beyond protecting data, concurrent code has to coordinate: limit how many threads enter a section, wait for a set of tasks, and carry context across a call. This subtopic covers `Semaphore`, `CountDownLatch`, `ThreadLocal`, and virtual threads, which changed the cost model for blocking code in Java 21.\n\nIt also trains the skill that interviews test directly: reading a short piece of concurrent code and finding what is wrong with it.',
    keyPoints: [
      '`Semaphore` holds a number of permits and limits concurrent access to a resource such as a connection or a downstream call. Acquire and release are not tied to a thread, so a release in a `finally` block is essential.',
      '`CountDownLatch` is single-use: threads wait in `await` until the count reaches zero through `countDown`. `CyclicBarrier` is reusable for a fixed number of parties, and `Phaser` is the flexible variant.',
      '`ThreadLocal` gives each thread its own value. On pooled threads the value outlives the task, so it leaks data between requests unless removed in a `finally`. A child thread receives the value of its parent only through `InheritableThreadLocal`.',
      '**Virtual threads** (final in Java 21) are lightweight threads scheduled by the JVM onto a small pool of carrier threads. A blocking call parks the virtual thread and frees its carrier, so a thread-per-request style scales to very many concurrent blocked tasks.',
      'Virtual threads help with **blocking I/O** concurrency, not CPU-bound work: more threads than cores cannot add CPU throughput. Do not pool them; create one per task, and bound concurrency with a `Semaphore` when a downstream is limited.',
      '**Pinning**: in Java 21 a virtual thread blocked inside a `synchronized` block or a native or foreign call keeps its carrier thread. Java 24 (JEP 491) removed the `synchronized` case; blocking inside native frames can still pin. Long blocking inside `synchronized` was previously a reason to prefer `ReentrantLock`.',
      '`ThreadLocal` works with virtual threads, but millions of threads mean millions of copies. Scoped values were designed for immutable, bounded-lifetime context in that setting; they are a preview API in Java 21 and final in Java 25 (JEP 506).',
    ],
    pitfalls: [
      'Using a `ThreadLocal` for request context in a thread pool and never clearing it, leaking one user\'s data into another request.',
      'Assuming virtual threads make code faster. They raise concurrency for waiting work; CPU-bound loops and contended locks are unchanged.',
      'Putting a pool in front of virtual threads, or sizing a connection pool by the number of virtual threads, so the database becomes the bottleneck and fails.',
      'Forgetting `countDown` on an exception path, so `await` blocks forever.',
    ],
    interviewAngle:
      'Interviewers hand you a snippet with a latch, a pool and a shared field, and ask what fails and under which interleaving. Strong answers read it systematically: shared state, lock scope, visibility, cleanup on failure. On virtual threads, expect the question "when would you not use them", and the right answer covers CPU-bound work, pinning, resource limits downstream and unbounded concurrency.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: 'b6f891e180e1a496',
      limitations: 'Virtual-thread claims were checked against JEP 444, 491 and 506 and by running JDK 21.0.5. ThreadLocal memory-cost advice is from JEP 444, not measured. Only JDK 21 was run.',
    },
  },
])
