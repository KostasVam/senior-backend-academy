import { code, defineQuestions } from '@/content/define'

export default defineQuestions('concurrency', 'executors-async', [
  {
    id: 'concurrency-executors-001',
    tags: ['thread-pool-executor', 'core-pool-size', 'maximum-pool-size', 'work-queue', 'rejection'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Ten blocking tasks submitted to a small bounded pool',
    prompt:
      'The pool has `corePoolSize` 2, `maximumPoolSize` 4 and a bounded queue of capacity 3. The main thread submits ten tasks, and every task blocks until the latch is released at the end.\n\nWhat does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.concurrent.ArrayBlockingQueue;
          import java.util.concurrent.CountDownLatch;
          import java.util.concurrent.RejectedExecutionException;
          import java.util.concurrent.ThreadPoolExecutor;
          import java.util.concurrent.TimeUnit;

          public class PoolGrowth {
              public static void main(String[] args) throws InterruptedException {
                  ThreadPoolExecutor pool = new ThreadPoolExecutor(
                          2, 4, 60, TimeUnit.SECONDS, new ArrayBlockingQueue<>(3));
                  CountDownLatch release = new CountDownLatch(1);
                  int rejected = 0;

                  for (int i = 1; i <= 10; i++) {
                      try {
                          pool.execute(() -> {
                              try {
                                  release.await();
                              } catch (InterruptedException e) {
                                  Thread.currentThread().interrupt();
                              }
                          });
                      } catch (RejectedExecutionException e) {
                          rejected++;
                      }
                      if (i == 5 || i == 10) {
                          System.out.println("after " + i + ": threads=" + pool.getPoolSize()
                                  + " queued=" + pool.getQueue().size() + " rejected=" + rejected);
                      }
                  }

                  release.countDown();
                  pool.shutdown();
                  pool.awaitTermination(10, TimeUnit.SECONDS);
                  System.out.println("completed=" + pool.getCompletedTaskCount());
              }
          }
        `,
        expectedOutput: 'after 5: threads=2 queued=3 rejected=0\nafter 10: threads=4 queued=3 rejected=3\ncompleted=7\n',
      },
    ],
    options: [
      {
        id: 'queue-first',
        text: '`after 5: threads=2 queued=3 rejected=0`, then `after 10: threads=4 queued=3 rejected=3`, then `completed=7`',
        rationale:
          'Correct. Tasks 1 and 2 start the core threads, 3 to 5 fill the queue, 6 and 7 find the queue full and start threads up to the maximum, and 8 to 10 are rejected. Seven tasks were accepted and all seven complete.',
      },
      {
        id: 'threads-first',
        text: '`after 5: threads=4 queued=1 rejected=0`, then `after 10: threads=4 queued=3 rejected=3`, then `completed=7`',
        rationale:
          'This assumes the pool grows to `maximumPoolSize` before it starts queueing. It is the other way round: above the core size a new thread is created only when the queue refuses a task.',
      },
      {
        id: 'max-unused',
        text: '`after 5: threads=2 queued=3 rejected=0`, then `after 10: threads=2 queued=3 rejected=5`, then `completed=5`',
        rationale:
          'The maximum is ignored only when the queue never fills, as with an unbounded `LinkedBlockingQueue`. Here the queue is bounded, so a full queue triggers the extra threads.',
      },
      {
        id: 'no-reject',
        text: '`after 5: threads=2 queued=3 rejected=0`, then `after 10: threads=4 queued=3 rejected=0`, then `completed=10`',
        rationale:
          '`execute` never waits for space. When the queue is full and the pool is at its maximum, the default handler (`AbortPolicy`) throws `RejectedExecutionException` at once.',
      },
    ],
    answer: 'queue-first',
    explanation:
      '`ThreadPoolExecutor.execute` makes three decisions in a fixed order:\n\n1. Fewer than `corePoolSize` threads running: **start a new thread** for the task, even if other threads are idle.\n2. Otherwise **offer the task to the queue**.\n3. If the queue refuses it: start a new thread, unless that would exceed `maximumPoolSize`, in which case the task is **rejected**.\n\nApplied here: tasks 1 and 2 create the two core threads. Tasks 3, 4 and 5 go into the queue. Task 6 finds the queue full, so a third thread is created to run it; task 7 creates the fourth. Tasks 8, 9 and 10 find the queue full and the pool at its maximum, and the default `AbortPolicy` throws.\n\nTwo consequences surprise people. First, the extra threads appear only **after the queue is full**, so with an unbounded queue `maximumPoolSize` has no effect at all. Second, tasks 6 and 7 start running **before** the older tasks 3 to 5, because a newly created thread runs the task that caused its creation.',
    productionImplications:
      '`Executors.newFixedThreadPool` uses an unbounded `LinkedBlockingQueue`, so it never rejects and never grows; overload shows up as memory growth and queueing latency instead. A pool configured as "core 10, max 100, queue 1000" behaves as a pool of 10 until a thousand tasks are waiting, which is usually not what its author intended. If the goal is "add threads first, queue as a last resort", set core equal to max and allow core threads to time out, or use a `SynchronousQueue`. Monitor active threads, queue depth and the rejection count together.',
    misconceptions: [
      {
        claim: 'A thread pool grows to its maximum size as load increases and queues only after that.',
        correction:
          'Above the core size it queues first. Threads beyond the core are created only when the queue is full.',
      },
      {
        claim: 'A thread pool executes tasks in submission order.',
        correction:
          'Queued tasks are taken in queue order, but a task that triggers the creation of a thread runs immediately, ahead of older tasks still waiting in the queue.',
      },
    ],
    modelAnswer:
      'After five submissions there are two threads and three queued tasks; after ten there are four threads, three queued and three rejected; and seven tasks complete. The executor fills the core threads first, then the queue, and only when the queue refuses a task does it add threads up to the maximum. After that the rejection handler runs, and the default one throws. The practical lessons are that with an unbounded queue the maximum is never used, and that the tasks which arrived at a full queue jump ahead of the ones already queued. So I size core and queue deliberately and treat rejection as a designed outcome, not an accident.',
    followUps: [
      {
        prompt: 'You want a pool that adds threads up to 50 under load and queues only when all 50 are busy. How do you configure it?',
        difficulty: 'advanced',
        keyPoints: [
          'Set corePoolSize = maximumPoolSize = 50 with a bounded queue, and allowCoreThreadTimeOut(true) so idle threads still go away',
          'Or use a SynchronousQueue with max 50, which hands tasks directly to threads and rejects when none is free',
          'Explain that the standard executor cannot do "grow first, then queue" with a normal bounded queue',
          'Some servers ship a custom queue that refuses offers while the pool can still grow',
        ],
      },
      {
        prompt: 'When does a thread created beyond the core size go away again, and what happens to core threads?',
        difficulty: 'advanced',
        keyPoints: [
          'Threads above the core size terminate after being idle for keepAliveTime',
          'Core threads stay alive by default even when idle',
          'allowCoreThreadTimeOut(true) applies the keep-alive to core threads too',
          'Core threads are created lazily on submission unless prestartAllCoreThreads() is called',
        ],
      },
    ],
    prerequisites: ['Thread pools', 'Blocking queues'],
    versions: [{ tech: 'Java', range: '5+' }],
    references: [
      {
        title: 'ThreadPoolExecutor (Java SE 21 API): Core and maximum pool sizes, Queuing, Rejected tasks',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html',
        kind: 'official',
      },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 8.3, Configuring ThreadPoolExecutor' },
    ],
    hints: ['What does the executor try after the core threads are busy: a new thread or the queue?', 'What does `execute` do when neither a thread nor a queue slot is available?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'concurrency-executors-002',
    tags: ['backpressure', 'bounded-queue', 'rejection-policy', 'overload', 'bulkhead'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A fixed thread pool that turned a slow partner into an outage',
    prompt:
      'A quote service calls a pricing partner for every request. The calls are submitted to `Executors.newFixedThreadPool(50)` and the request thread waits for the result.\n\nOne afternoon the partner slowed from 50 ms to 5 seconds per call for twenty minutes. Your service\'s latency climbed to several minutes, heap usage grew until an instance died with `OutOfMemoryError`, and the service stayed slow for a long time **after** the partner had recovered.\n\nExplain what happened, and redesign the way this work is executed so that overload is handled deliberately.',
    rubric: [
      { id: 'unbounded-queue', text: 'Identifies the unbounded queue behind newFixedThreadPool: tasks accumulate without limit, which explains both the memory growth and the latency', weight: 3, level: 'must' },
      { id: 'bounded-and-reject', text: 'Proposes a bounded queue with an explicit rejection behaviour, so that excess work fails fast instead of waiting', weight: 3, level: 'must' },
      { id: 'timeouts', text: 'Adds timeouts: on the partner call itself and on how long a caller waits for a result', weight: 2, level: 'must' },
      { id: 'policies', text: 'Compares rejection policies (abort, caller-runs, discard, discard-oldest) and chooses one for this workload with a reason', weight: 2, level: 'senior' },
      { id: 'stale-work', text: 'Explains the slow recovery: the backlog consists of requests whose callers have already given up, and proposes dropping expired work', weight: 2, level: 'senior' },
      { id: 'isolation-metrics', text: 'Isolates this dependency in its own pool or concurrency limit and exposes queue depth, active threads, wait time and rejections as metrics', weight: 2, level: 'senior' },
      { id: 'sizing', text: 'Derives pool and queue sizes from the latency budget and the partner\'s capacity rather than picking round numbers', weight: 2, level: 'staff' },
      { id: 'end-to-end', text: 'Carries the overload signal to the edge: fast 429 or 503 responses, a circuit breaker, and no retry amplification from clients', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Proposes a larger pool or a larger heap as the fix',
      'Suggests an unbounded cached thread pool so that no task has to wait',
      'Recommends CallerRunsPolicy without asking which thread the caller is',
      'Does not mention timeouts anywhere',
      'Treats a rejected task as an error to be retried immediately',
    ],
    explanation:
      '**What happened.** `newFixedThreadPool(50)` is a `ThreadPoolExecutor` with 50 threads and an **unbounded** `LinkedBlockingQueue`. At 50 ms per call the pool completes about 1,000 calls per second. At 5 seconds per call it completes 10 per second. Everything that arrives above that rate is queued. Each queued task holds its request data, and each has a request thread waiting for it, so memory grows with the backlog and latency equals the time spent in the queue. Nothing ever pushes back.\n\n**Why recovery was slow.** When the partner recovered, the pool still had to work through the backlog, oldest first. Most of those requests had long been abandoned by their clients, who had timed out and often retried, adding more work. The service spent its capacity on answers nobody was waiting for.\n\n**The redesign.**\n\n- **Bound the queue**, and keep it short. A queue is a buffer for bursts, not a place to store overload. Its length should be what the pool can drain within the caller\'s latency budget.\n- **Choose the rejection behaviour.** `AbortPolicy` fails fast and lets the request return 503 or 429 immediately; that is usually right for interactive requests. `CallerRunsPolicy` slows the submitter down, which is good backpressure for a batch producer and dangerous when the submitter is a request or event-loop thread. The discard policies are only for work that may be dropped silently.\n- **Time out everything.** A connect and read timeout on the partner call frees pool threads. A deadline on the caller\'s wait frees request threads. Tasks should check their deadline when they start and skip work that is already too late.\n- **Isolate.** This dependency gets its own pool (a bulkhead), so its slowness cannot starve unrelated endpoints, and a circuit breaker stops sending calls once it is clearly failing.\n- **Measure.** Queue depth, active threads, time spent waiting in the queue and the rejection count are the signals that would have shown this within a minute.',
    productionImplications:
      'Every queue in a system needs an answer to "what happens when it is full?", and "it cannot be full" is the answer that causes outages. Rejections are a feature: they convert an overload that would take the service down into errors for a fraction of requests, and they give callers a signal they can act on. Size the limits from measurements: the concurrency the partner tolerates sets the thread count, and the latency budget sets the queue length. Load-test the failure case (slow dependency), not only the happy path, and verify that the service recovers within seconds of the dependency recovering.',
    misconceptions: [
      {
        claim: 'A bigger queue makes a service more resilient to slow dependencies.',
        correction:
          'A bigger queue only delays the moment the problem becomes visible, and adds latency and memory use in the meantime. Sustained overload must be rejected, not stored.',
      },
      {
        claim: 'A fixed thread pool protects the service because the number of threads is bounded.',
        correction:
          'The threads are bounded but the queue in front of them is not. The pool limits concurrency against the dependency while accepting unlimited pending work.',
      },
    ],
    modelAnswer:
      'The fixed thread pool has fifty threads but an unbounded queue. When the partner went from fifty milliseconds to five seconds, the pool\'s throughput dropped a hundredfold, from about a thousand calls a second to ten, and everything above that piled up in the queue. That backlog is the memory growth, and the time spent waiting in it is the latency. After the partner recovered we still had to drain a queue full of requests whose callers had already timed out, which is why we stayed slow.\n\nI would replace it with an explicitly constructed executor: a thread count that matches the concurrency the partner can take, a short bounded queue sized from our latency budget, and an abort policy so that excess requests fail in milliseconds with a 503 and a retry-after. I would put timeouts on the partner call and on the caller\'s wait, and have each task check its deadline before starting, so stale work is dropped instead of executed. This dependency gets its own pool so it cannot starve other endpoints, with a circuit breaker in front. And I would export queue depth, queue wait time, active threads and rejections, and alert on them, because those metrics describe this incident from its first minute.',
    followUps: [
      {
        prompt: 'Suppose you choose `CallerRunsPolicy`. Which thread runs a rejected task in a Tomcat-based service, and which in a Netty or WebFlux service? Why does the difference matter?',
        difficulty: 'advanced',
        keyPoints: [
          'The thread that called execute or submit runs the task itself',
          'On Tomcat that is a request worker thread: it blocks for the duration, which slows intake and is a form of backpressure',
          'On an event loop it blocks a thread that serves thousands of connections, stalling unrelated requests',
          'Caller-runs also bypasses the pool\'s concurrency limit towards the partner',
        ],
        modelAnswer:
          'Caller-runs executes the task on whichever thread submitted it. In a servlet container that is one request thread, so the effect is that this request does the slow call itself and the container accepts new work more slowly, which is crude but real backpressure. On an event loop it is a disaster: the thread that multiplexes thousands of connections is now stuck in a five-second blocking call. In both cases the call to the partner happens outside the pool, so the concurrency limit I meant to enforce is exceeded. For request-driven work I prefer to abort and return an error quickly; caller-runs fits a batch producer that I actually want to slow down.',
      },
      {
        prompt: 'How do you decide the queue capacity?',
        difficulty: 'advanced',
        keyPoints: [
          'Start from the latency budget: time in queue plus service time must fit inside the caller\'s timeout',
          'Capacity is roughly drain rate multiplied by the acceptable wait',
          'A queue absorbs short bursts; it cannot fix a sustained arrival rate above the service rate',
          'Validate with a load test and watch queue wait time, not only depth',
        ],
        modelAnswer:
          'I work backwards from the deadline. If callers wait at most one second and a call normally takes fifty milliseconds, a queued task may wait a few hundred milliseconds at most. Fifty threads drain about a thousand tasks per second, so a queue of one or two hundred is the most that can be useful; anything deeper only holds requests that will time out before they are served. Then I check it under load, and I watch the time tasks spend in the queue, because that is the number that tells me whether queued work is still worth doing.',
      },
      {
        prompt: 'Even with a bounded queue, the service recovers slowly when clients retry timed-out requests. What is going on, and how do you break the loop?',
        difficulty: 'expert',
        keyPoints: [
          'Retries multiply the arrival rate exactly when capacity is lowest, which can keep the system overloaded after the trigger is gone (a metastable state)',
          'Shed load early and cheaply, and reject requests whose deadline has already passed',
          'Bound retries: budgets, exponential backoff with jitter, and honouring Retry-After',
          'Propagate deadlines so downstream work stops when the caller has given up',
          'Consider serving the newest requests first under overload, since the oldest are the most likely to be abandoned',
        ],
        modelAnswer:
          'That is a feedback loop. Requests time out, clients retry, the retries add load, more requests time out. The original cause can disappear and the overload sustains itself. To break it I make rejection cheap and early, so we do not spend capacity on requests we will not finish, and I drop anything whose deadline has already passed. On the client side I want retry budgets and backoff with jitter rather than immediate retries, and I return a retry-after. I also propagate the deadline with the request so that we and our downstreams stop working for callers who have left. Under overload it can even make sense to serve the newest requests first, because the oldest ones in the queue are the ones most likely to have been abandoned.',
      },
    ],
    prerequisites: ['ThreadPoolExecutor queueing rules', 'Timeouts', 'Throughput versus latency'],
    versions: [],
    references: [
      {
        title: 'ThreadPoolExecutor (Java SE 21 API): Queuing and Rejected tasks',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html',
        kind: 'official',
      },
      { title: 'Site Reliability Engineering, chapter 21: Handling Overload', url: 'https://sre.google/sre-book/handling-overload/', kind: 'book' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 8.3.3, Saturation policies' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'concurrency-executors-003',
    tags: ['completable-future', 'async-stages', 'executor-selection', 'thread-affinity'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Where a dependent CompletableFuture stage executes',
    prompt:
      '`handle` is called on an HTTP worker thread. The load runs on `dbPool`. On which thread does `renderer.render` run?',
    exhibits: [
      {
        id: 'handler',
        kind: 'code',
        language: 'java',
        code: code`
          private final ExecutorService dbPool = Executors.newFixedThreadPool(16);

          CompletableFuture<Page> handle(String id) {
              return CompletableFuture
                      .supplyAsync(() -> repository.load(id), dbPool)
                      .thenApply(row -> renderer.render(row));   // CPU-heavy, about 40 ms
          }
        `,
      },
    ],
    options: [
      {
        id: 'inherits',
        text: 'Always on a `dbPool` thread, because a dependent stage inherits the executor of the stage before it',
        rationale:
          'There is no inheritance of executors. It often does run on a `dbPool` thread, but only because that thread happens to be the one completing the previous stage.',
      },
      {
        id: 'completer-or-caller',
        text: 'On the `dbPool` thread that completed the load, or on the calling thread if the load had already finished',
        rationale:
          'Correct. A non-async stage is run by whichever thread completes the stage it depends on. If that stage is already complete when `thenApply` is called, the function runs right there, in the thread calling `thenApply`.',
      },
      {
        id: 'common-pool',
        text: 'On a `ForkJoinPool.commonPool()` thread, the default executor for stages without an explicit one',
        rationale:
          'The common pool is the default for the `...Async` variants called without an executor, such as `thenApplyAsync(fn)`. Plain `thenApply` does not submit to any executor.',
      },
      {
        id: 'caller',
        text: 'Always on the HTTP worker thread that called `handle`, because non-async stages run in the caller',
        rationale:
          'That happens only when the previous stage has already completed at the moment `thenApply` is invoked. Normally the load is still running, and the function is executed later by the completing thread.',
      },
    ],
    answer: 'completer-or-caller',
    explanation:
      '`CompletableFuture` has three flavours of every composition method:\n\n- `thenApply(fn)`: **no executor involved.** The function is run by the thread that completes the previous stage. If the previous stage is *already* complete when `thenApply` is called, the function runs immediately in the calling thread.\n- `thenApplyAsync(fn)`: submitted to the default asynchronous executor, which is `ForkJoinPool.commonPool()` (unless the common pool has a parallelism below two, in which case a new thread is created per task).\n- `thenApplyAsync(fn, executor)`: submitted to the executor you name.\n\nSo in this code the 40 ms of rendering normally runs on a `dbPool` thread, immediately after the load, and occasionally (a cache hit, a very fast query) on the HTTP worker thread. Which one is a race between the load finishing and `thenApply` being attached.\n\nIf it matters where work runs, say so: `.thenApplyAsync(row -> renderer.render(row), cpuPool)`.',
    productionImplications:
      'Unintended thread choice is a capacity bug. Here, CPU-heavy rendering occupies threads of a pool sized for database I/O, so the effective database concurrency drops under load. In reactive or Netty-based stacks the same mistake runs blocking or slow code on an event-loop thread and stalls unrelated connections. The reverse mistake, `...Async` without an executor, puts blocking work on the common pool, which is small (by default one thread fewer than the number of processors) and shared with parallel streams across the whole JVM. Adopt a rule: every stage that blocks or burns CPU names its executor.',
    misconceptions: [
      {
        claim: 'A stage attached to a future runs on the same executor as the future it is attached to.',
        correction:
          'Only by coincidence. Non-async stages run on whichever thread completes the previous stage, and that can also be the thread that attaches the stage.',
      },
      {
        claim: '`thenApplyAsync` without an executor reuses the executor passed to `supplyAsync`.',
        correction: 'It uses the default asynchronous executor, normally the common ForkJoinPool, regardless of where earlier stages ran.',
      },
    ],
    modelAnswer:
      'It depends on timing, which is the problem. Plain thenApply has no executor: the function is run by the thread that completes the previous stage, so normally a database pool thread right after the load. But if the load has already completed when thenApply is attached, it runs synchronously on the caller, here the HTTP worker. The common pool only comes into play with the Async variants without an executor. Since rendering is forty milliseconds of CPU, I would not leave that to chance: I would use thenApplyAsync with a dedicated CPU pool, so the database pool stays available for database work.',
    followUps: [
      {
        prompt: 'A team wraps blocking JDBC calls in `CompletableFuture.supplyAsync(...)` without an executor. What happens under load?',
        difficulty: 'advanced',
        keyPoints: [
          'The tasks run on ForkJoinPool.commonPool(), sized by default to available processors minus one',
          'Blocking calls occupy those few threads, so concurrency is capped at a handful of queries',
          'Parallel streams and other libraries share the same pool and stall with it',
          'Fix: pass a dedicated executor sized for the blocking workload, in line with the connection pool',
        ],
      },
      {
        prompt: 'How does `thenCompose` differ from `thenApply`, and where does the function you pass to `thenCompose` run?',
        difficulty: 'advanced',
        keyPoints: [
          'thenCompose takes a function returning a CompletionStage and flattens it, avoiding a nested future',
          'The function itself follows the same threading rule as thenApply: completing thread, or caller if already complete',
          'The work inside the returned stage runs wherever that stage was scheduled',
          'Use thenCompose for dependent asynchronous calls, thenCombine for independent ones',
        ],
      },
      {
        prompt: 'A context value (tenant id, trace id) stored in a `ThreadLocal` is missing inside some stages but present in others. Explain.',
        difficulty: 'expert',
        keyPoints: [
          'Stages hop between threads, and thread-locals do not follow the work',
          'Whether a stage sees the value depends on which thread happens to run it, which is timing-dependent for non-async stages',
          'Capture the context when the stage is created and restore it inside, usually through a wrapping executor or task decorator',
          'Tracing and logging libraries provide context-propagating executors for this reason',
        ],
      },
    ],
    prerequisites: ['CompletableFuture basics', 'Executors'],
    versions: [{ tech: 'Java', range: '8+', note: 'CompletableFuture was added in Java 8; the threading rules are unchanged through Java 21.' }],
    references: [
      {
        title: 'CompletableFuture (Java SE 21 API): policies for dependent completions and async methods',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html',
        kind: 'official',
      },
      {
        title: 'CompletionStage (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletionStage.html',
        kind: 'official',
      },
    ],
    hints: ['Does `thenApply` take an executor, or have a default one?', 'What if the future is already complete when the stage is attached?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'concurrency-executors-004',
    tags: ['completable-future', 'exception-handling', 'completion-exception', 'when-complete'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Following a failure through a CompletableFuture pipeline',
    prompt:
      '`pricing.fetch(sku)` throws `IllegalStateException("pricing down")`. Which statements about this pipeline are correct? Select all that apply.',
    exhibits: [
      {
        id: 'pipeline',
        kind: 'code',
        language: 'java',
        code: code`
          CompletableFuture<String> price = CompletableFuture
                  .supplyAsync(() -> pricing.fetch(sku))
                  .thenApply(p -> p.multiply(TAX).toPlainString())
                  .whenComplete((value, ex) -> metrics.record(ex == null))
                  .exceptionally(ex -> {
                      log.warn("pricing failed: {}", ex.getClass().getSimpleName());
                      return "n/a";
                  });
        `,
      },
    ],
    options: [
      {
        id: 'skips',
        text: 'The function passed to `thenApply` is never invoked.',
        rationale:
          'Correct. A stage that depends on a failed stage completes exceptionally without running its function. Only handlers that accept an exception (`whenComplete`, `handle`, `exceptionally`) are called.',
      },
      {
        id: 'wrapped',
        text: 'The log line reports `CompletionException`, not `IllegalStateException`.',
        rationale:
          'Correct. The exception thrown by the supplier is wrapped in a `CompletionException` when it propagates, with the original as its cause. The handler receives the wrapper.',
      },
      {
        id: 'recovers',
        text: '`price.join()` returns `"n/a"` and throws nothing.',
        rationale: 'Correct. `exceptionally` turns the failure into a normal result, so the final future completes normally with the fallback value.',
      },
      {
        id: 'when-complete-swallows',
        text: 'Because `whenComplete` received the exception, the stage it returns completes normally with `null`.',
        rationale:
          '`whenComplete` observes the outcome and passes it on unchanged. Its stage fails with the same exception, which is why `exceptionally` further down is still invoked. `handle` is the method that can replace the outcome.',
      },
      {
        id: 'get-raw',
        text: 'If the `exceptionally` stage were removed, `price.get()` would throw the `IllegalStateException` itself.',
        rationale:
          '`get()` throws the checked `ExecutionException` with the original exception as its cause. `join()` throws the unchecked `CompletionException`. Neither throws the original directly.',
      },
      {
        id: 'uncaught-handler',
        text: 'If the `exceptionally` stage were removed and nobody called `join()` or `get()`, the JVM would print the stack trace through the uncaught exception handler.',
        rationale:
          'The exception is stored in the future and nothing else happens. A failed future that nobody inspects fails silently, which is a common source of "the task just never did anything" bugs.',
      },
    ],
    answer: ['skips', 'wrapped', 'recovers'],
    explanation:
      'A failure travels down a pipeline like this:\n\n- `supplyAsync` catches the exception and completes its future exceptionally.\n- `thenApply`, `thenAccept`, `thenCompose` and the other "normal path" stages are **skipped**; their futures fail with a `CompletionException` whose cause is the original exception.\n- `whenComplete((value, ex) -> ...)` is called with `value == null` and the exception. It is an observer: the stage it returns has the **same outcome** as the one before.\n- `exceptionally(ex -> fallback)` is called only on failure and **recovers**: its stage completes normally with the returned value. `handle((value, ex) -> ...)` does the same for both paths.\n\nBecause handlers typically receive the `CompletionException` wrapper, code that inspects the exception type must look at `getCause()`. The exception to this is a handler attached directly to a future that was failed explicitly with `completeExceptionally(ex)`: that one sees `ex` itself. Robust code unwraps defensively.\n\nAt the end of the chain, `join()` throws unchecked `CompletionException`, and `get()` throws checked `ExecutionException`, each wrapping the original.',
    productionImplications:
      'Two failure patterns come from this. First, the silent failure: a fire-and-forget future with no terminal handler swallows its exception completely, with no log line and no metric. Every pipeline needs a terminal `whenComplete` or `handle` that at least logs. Second, the mis-typed check: `if (ex instanceof TimeoutException)` inside `exceptionally` is false when the exception arrives wrapped, so the fallback or retry logic never triggers. Unwrap with a small helper that follows `getCause()` for `CompletionException` and `ExecutionException`.',
    misconceptions: [
      {
        claim: '`whenComplete` handles the exception, like a catch block.',
        correction: 'It is closer to `finally`: it sees the outcome and lets it continue. To convert a failure into a value use `exceptionally` or `handle`.',
      },
      {
        claim: 'The exception passed to `exceptionally` is the one my code threw.',
        correction:
          'After passing through a dependent stage it is a `CompletionException` wrapping the original. Check the cause before deciding how to react.',
      },
    ],
    modelAnswer:
      'Three of them are true. The thenApply function is skipped, because normal-path stages do not run after a failure. The handler in exceptionally sees a CompletionException wrapping my IllegalStateException, so the log prints the wrapper type, and that is why I always unwrap the cause before I branch on the exception type. And join returns the fallback, because exceptionally recovers. The others are wrong: whenComplete only observes and passes the failure on, get would throw ExecutionException rather than the raw exception, and a failed future nobody looks at is completely silent, which is why I end every pipeline with a handler that logs.',
    followUps: [
      {
        prompt: 'When would you use `handle`, when `whenComplete`, and when `exceptionally`?',
        difficulty: 'intermediate',
        keyPoints: [
          'exceptionally: supply a fallback value on failure only',
          'handle: transform both outcomes into a new value, for example into a result type',
          'whenComplete: side effects such as logging, metrics or releasing resources, without changing the outcome',
          'If the whenComplete action itself throws while the stage succeeded, the returned stage fails with that exception',
        ],
      },
      {
        prompt: 'Write the logic of a helper that reliably extracts the original exception inside a handler.',
        difficulty: 'advanced',
        keyPoints: [
          'While the throwable is a CompletionException or ExecutionException and has a non-null cause, replace it with the cause',
          'Apply it at the start of every handler before any instanceof check',
          'Keep the wrapper for logging the full stack trace if needed',
        ],
      },
      {
        prompt: 'You add `.orTimeout(2, TimeUnit.SECONDS)` after `supplyAsync`. What happens to the pricing call when the timeout fires?',
        difficulty: 'expert',
        keyPoints: [
          'The future completes exceptionally with TimeoutException and dependants see it (wrapped)',
          'The supplier keeps running on its thread: completing a CompletableFuture does not stop the computation',
          'cancel(true) does not interrupt either; the documentation states that mayInterruptIfRunning has no effect',
          'Real cancellation needs a timeout in the underlying client call, or a design in which the task checks for cancellation',
          'orTimeout and completeOnTimeout exist since Java 9',
        ],
      },
    ],
    prerequisites: ['CompletableFuture composition', 'Checked and unchecked exceptions'],
    versions: [{ tech: 'Java', range: '8+', note: 'orTimeout and completeOnTimeout, mentioned in a follow-up, require Java 9.' }],
    references: [
      {
        title: 'CompletableFuture (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html',
        kind: 'official',
      },
      {
        title: 'CompletionStage (Java SE 21 API): exceptional completion rules',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletionStage.html',
        kind: 'official',
      },
    ],
    hints: ['Which stage types are invoked when the previous stage failed?', 'Does `whenComplete` return a value that could replace the failure?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
])
