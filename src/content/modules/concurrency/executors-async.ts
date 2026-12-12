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
        text: 'The function passed to `thenApply` is never invoked, because the stage it depends on has failed.',
        rationale:
          'Correct. A stage that depends on a failed stage completes exceptionally without running its function. Only handlers that accept an exception (`whenComplete`, `handle`, `exceptionally`) are called.',
      },
      {
        id: 'wrapped',
        text: 'The log line reports `CompletionException`, and the `IllegalStateException` is only its cause.',
        rationale:
          'Correct. The exception thrown by the supplier is wrapped in a `CompletionException` when it propagates, with the original as its cause. The handler receives the wrapper.',
      },
      {
        id: 'recovers',
        text: '`price.join()` returns `"n/a"` and throws nothing, because `exceptionally` converts the failure into a result.',
        rationale: 'Correct. `exceptionally` turns the failure into a normal result, so the final future completes normally with the fallback value.',
      },
      {
        id: 'when-complete-swallows',
        text: 'Because `whenComplete` received the exception, its stage completes normally with `null`.',
        rationale:
          '`whenComplete` observes the outcome and passes it on unchanged. Its stage fails with the same exception, which is why `exceptionally` further down is still invoked. `handle` is the method that can replace the outcome.',
      },
      {
        id: 'get-raw',
        text: 'Without the `exceptionally` stage, `price.get()` would throw the `IllegalStateException` itself.',
        rationale:
          '`get()` throws the checked `ExecutionException` with the original exception as its cause. `join()` throws the unchecked `CompletionException`. Neither throws the original directly.',
      },
      {
        id: 'uncaught-handler',
        text: 'Without the `exceptionally` stage and without a `join()` or `get()` call, the uncaught exception handler would print the stack trace.',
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
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06', fingerprint: '736613d5362f385d', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Java SE 21 CompletionStage and CompletableFuture Javadoc (exceptional completion, whenComplete, exceptionally, get, join) and an executed run of the pipeline on JDK 17.0.15.' },
  },
  {
    id: 'concurrency-executors-005',
    tags: ['executor-service', 'shutdown', 'interruption', 'rejection'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Stopping a single-thread executor with work still queued',
    prompt:
      'The first task is running (it has counted down the latch and is sleeping) when the main thread calls `shutdownNow()`. Two more tasks are waiting in the queue.\n\nWhat does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.List;
          import java.util.concurrent.CountDownLatch;
          import java.util.concurrent.ExecutorService;
          import java.util.concurrent.Executors;
          import java.util.concurrent.RejectedExecutionException;
          import java.util.concurrent.TimeUnit;

          public class ShutdownNow {
              public static void main(String[] args) throws InterruptedException {
                  ExecutorService pool = Executors.newSingleThreadExecutor();
                  CountDownLatch started = new CountDownLatch(1);

                  pool.execute(() -> {
                      started.countDown();
                      try {
                          Thread.sleep(10_000);
                          System.out.println("first finished");
                      } catch (InterruptedException e) {
                          System.out.println("first interrupted");
                      }
                  });
                  pool.execute(() -> System.out.println("second ran"));
                  pool.execute(() -> System.out.println("third ran"));

                  started.await();
                  List<Runnable> neverStarted = pool.shutdownNow();
                  pool.awaitTermination(5, TimeUnit.SECONDS);
                  System.out.println("never started: " + neverStarted.size());

                  try {
                      pool.execute(() -> System.out.println("fourth ran"));
                  } catch (RejectedExecutionException e) {
                      System.out.println("fourth: rejected");
                  }
                  System.out.println("terminated: " + pool.isTerminated());
              }
          }
        `,
        expectedOutput: 'first interrupted\nnever started: 2\nfourth: rejected\nterminated: true\n',
      },
    ],
    options: [
      {
        id: 'interrupt-and-drain',
        text: '`first interrupted`, `never started: 2`, `fourth: rejected`, `terminated: true`',
        rationale:
          'Correct. `shutdownNow()` interrupts the running task, removes the two queued tasks without running them and returns them. A terminated executor rejects new tasks.',
      },
      {
        id: 'run-queued',
        text: '`first interrupted`, `second ran`, `third ran`, `never started: 0`, `fourth: rejected`, `terminated: true`',
        rationale:
          'That is closer to `shutdown()`, which lets queued tasks run (though it would not interrupt the first one). `shutdownNow()` drains the queue and hands the tasks back instead of executing them.',
      },
      {
        id: 'no-interrupt',
        text: '`first finished`, `never started: 2`, `fourth: rejected`, `terminated: true`',
        rationale:
          '`shutdownNow()` interrupts running workers, and `Thread.sleep` responds to interruption by throwing `InterruptedException`. The task never reaches the "finished" line. (If it ignored the interrupt, `awaitTermination` would also give up after 5 seconds, before the 10-second sleep ended.)',
      },
      {
        id: 'restart',
        text: '`first interrupted`, `never started: 2`, `fourth ran`, `terminated: false`',
        rationale:
          'An executor cannot be restarted after shutdown. Any task submitted afterwards is passed to the rejection handler, which for this executor throws `RejectedExecutionException`.',
      },
    ],
    answer: 'interrupt-and-drain',
    explanation:
      '`ExecutorService` has two ways to stop:\n\n- `shutdown()`: stop accepting new tasks, but **run** every task already submitted, including the queued ones. Running tasks are not interrupted.\n- `shutdownNow()`: stop accepting new tasks, **remove** the queued tasks and return them as a list, and attempt to stop running tasks by **interrupting** their threads.\n\nHere the first task is in `Thread.sleep`, which reacts to the interrupt by throwing `InterruptedException`, so it prints `first interrupted` and ends. The second and third tasks never start; they are the two elements of the returned list. `awaitTermination` returns once the worker has exited, so the line from the worker is printed before `never started: 2`.\n\nAfter shutdown, `execute` hands new tasks to the rejection handler, which by default throws `RejectedExecutionException`. Finally `isTerminated()` is `true`: shutdown was requested and all tasks have completed.\n\nInterruption is cooperative. A task that neither blocks in an interruptible method nor checks `Thread.interrupted()` keeps running after `shutdownNow()`, and `awaitTermination` would time out.',
    productionImplications:
      'Graceful shutdown of a service is usually: `shutdown()`, `awaitTermination` with a bounded grace period, then `shutdownNow()` for what remains, and logging or persisting the tasks it returns, because they will never run. Tasks must respond to interruption, which means not swallowing `InterruptedException` (restore the flag with `Thread.currentThread().interrupt()` if you cannot rethrow) and using I/O clients with timeouts, since classic blocking socket reads do not respond to interrupts. Frameworks such as Spring manage executor shutdown for their own beans, but executors created by hand need it explicitly; otherwise their non-daemon threads can keep the JVM alive.',
    misconceptions: [
      {
        claim: '`shutdownNow()` forcibly stops running threads.',
        correction: 'It only interrupts them. A task that ignores interruption keeps running; there is no safe way to kill a Java thread.',
      },
      {
        claim: '`shutdown()` discards the tasks that are still in the queue.',
        correction: '`shutdown()` runs them all. Only `shutdownNow()` drains the queue, and it returns the drained tasks so the caller can decide what to do with them.',
      },
    ],
    modelAnswer:
      'It prints first interrupted, never started two, fourth rejected and terminated true. shutdownNow interrupts the worker, and since the first task is sleeping it gets an InterruptedException. The two queued tasks are removed and returned without running, and once an executor is shut down it rejects new work. The contrast is with shutdown, which runs everything already queued and does not interrupt. For a real service I combine them: shutdown, wait for a grace period, then shutdownNow and log or persist whatever it returns, and I make sure tasks actually respond to interruption.',
    followUps: [
      {
        prompt: 'A task catches `InterruptedException`, logs it and continues its loop. What does that do to shutdown, and what should it do instead?',
        difficulty: 'intermediate',
        keyPoints: [
          'Catching the exception clears the interrupt status, so later checks and blocking calls no longer see it',
          'The task keeps running, and awaitTermination times out',
          'Either propagate the exception or restore the flag with Thread.currentThread().interrupt() and exit the loop',
          'Long-running loops should also check Thread.currentThread().isInterrupted()',
        ],
      },
      {
        prompt: 'The tasks returned by `shutdownNow()` were submitted with `submit()`, not `execute()`. What do the callers holding their `Future` objects observe?',
        difficulty: 'advanced',
        keyPoints: [
          'The returned Runnables are the FutureTask wrappers, which were never run',
          'Their futures are not completed or cancelled automatically, so get() without a timeout blocks forever',
          'The shutting-down code should cancel them, for example by casting to Future and calling cancel',
          'This is a common cause of hangs during shutdown',
        ],
      },
    ],
    prerequisites: ['ExecutorService lifecycle', 'Thread interruption'],
    versions: [{ tech: 'Java', range: '5+' }],
    references: [
      {
        title: 'ExecutorService (Java SE 21 API): shutdown, shutdownNow and awaitTermination',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html',
        kind: 'official',
      },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 7.2, Stopping a thread-based service' },
    ],
    hints: ['What does `shutdownNow()` do with tasks that have not started yet?', 'How does `Thread.sleep` react to an interrupt?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'concurrency-executors-006',
    tags: ['completable-future', 'fan-out', 'timeouts', 'all-of'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Collecting quotes from several partners with a deadline',
    prompt:
      'Complete `bestQuotes` so that:\n\n- each partner call runs on `ioPool`;\n- a partner that fails or does not answer within 800 ms appears in the result as `Quote.unavailable(p)`;\n- the returned future completes once every partner has answered or timed out, and no thread blocks while waiting.\n\nThe code targets Java 17.',
    template: {
      language: 'java',
      code: code`
        CompletableFuture<List<Quote>> bestQuotes(List<Partner> partners, String sku) {
            List<CompletableFuture<Quote>> futures = partners.stream()
                    .map(p -> CompletableFuture.{{start}}
                            .{{deadline}}
                            .exceptionally(ex -> Quote.unavailable(p)))
                    .toList();

            return CompletableFuture.{{combine}}(futures.toArray(new CompletableFuture[0]))
                    .thenApply(ignored -> futures.stream()
                            .map(CompletableFuture::{{collect}})
                            .toList());
        }
      `,
    },
    blanks: [
      {
        id: 'start',
        options: [
          {
            id: 'supply-pool',
            text: '`supplyAsync(() -> p.quote(sku), ioPool)`',
            rationale: 'Correct. The call runs asynchronously on the named I/O pool, and the future carries its result.',
          },
          {
            id: 'supply-default',
            text: '`supplyAsync(() -> p.quote(sku))`',
            rationale:
              'Without an executor the call runs on `ForkJoinPool.commonPool()`, which is small and shared by the whole JVM. Blocking partner calls there starve parallel streams and other async work, and the requirement names `ioPool`.',
          },
          {
            id: 'completed',
            text: '`completedFuture(p.quote(sku))`',
            rationale:
              'The call runs synchronously on the calling thread while the stream is evaluated, so the partners are queried one after another and the timeout can never fire: the future is already complete when `orTimeout` is attached.',
          },
        ],
        answer: 'supply-pool',
      },
      {
        id: 'deadline',
        options: [
          {
            id: 'or-timeout',
            text: '`orTimeout(800, TimeUnit.MILLISECONDS)`',
            rationale: 'Correct. If the call has not completed after 800 ms, the future completes exceptionally with a `TimeoutException`, and `exceptionally` maps that to `Quote.unavailable(p)`.',
          },
          {
            id: 'complete-on-timeout',
            text: '`completeOnTimeout(null, 800, TimeUnit.MILLISECONDS)`',
            rationale:
              'This completes the future *normally* with `null` on timeout. `exceptionally` is not invoked, so the list contains `null` instead of `Quote.unavailable(p)`. Passing `Quote.unavailable(p)` as the value would have worked.',
          },
          {
            id: 'get-timeout',
            text: '`get(800, TimeUnit.MILLISECONDS)`',
            rationale:
              '`get` blocks the calling thread and returns a `Quote`, not a future, so the chain does not compile; it also throws checked exceptions that a lambda for `map` cannot propagate.',
          },
        ],
        answer: 'or-timeout',
      },
      {
        id: 'combine',
        options: [
          {
            id: 'all-of',
            text: '`allOf`',
            rationale: 'Correct. `allOf` returns a future that completes when all given futures have completed, without blocking any thread.',
          },
          {
            id: 'any-of',
            text: '`anyOf`',
            rationale:
              '`anyOf` completes as soon as the first future completes. The `thenApply` function would then call `join` on futures that are still running and block the thread executing the stage, which violates the requirement.',
          },
          {
            id: 'then-combine',
            text: '`thenCombine`',
            rationale: '`thenCombine` is an instance method that combines exactly two stages. It is not a static method taking an array, so this does not compile.',
          },
        ],
        answer: 'all-of',
      },
      {
        id: 'collect',
        options: [
          {
            id: 'join',
            text: '`join`',
            rationale:
              'Correct. After `allOf` completes, every future is done, so `join` returns immediately. It throws only unchecked exceptions, so it can be used as a method reference in `map`.',
          },
          {
            id: 'get',
            text: '`get`',
            rationale:
              '`get` declares the checked `InterruptedException` and `ExecutionException`. A method reference to it cannot be used as a `Function`, so the code does not compile.',
          },
        ],
        answer: 'join',
      },
    ],
    explanation:
      'This is the standard **fan-out with a deadline** in `CompletableFuture`:\n\n1. `supplyAsync(supplier, executor)` starts each call on a pool chosen for blocking I/O.\n2. `orTimeout` (Java 9+) bounds each call: after the deadline the future completes exceptionally with `TimeoutException`.\n3. `exceptionally` turns any failure, a timeout or an exception from the partner, into a fallback value, so one bad partner cannot fail the whole result.\n4. `allOf` gives a future that completes when all of them have completed. Its type is `CompletableFuture<Void>`; the results are collected from the original futures.\n5. Inside `thenApply`, `join` is safe and non-blocking because every future is already complete.\n\nTwo details matter in practice. `orTimeout` completes the future but **does not stop the underlying call**: the partner request keeps running on its `ioPool` thread until it returns, so the HTTP client still needs its own timeout. And `completeOnTimeout(value, ...)` is the alternative when you want a fallback value rather than an exception.',
    productionImplications:
      'Because timed-out calls keep occupying `ioPool` threads, a partner that hangs can still exhaust the pool even though every response is produced on time; configure connect and read timeouts on the client, ideally slightly below the composite deadline. Size `ioPool` from the expected concurrency (requests per second times partners times call latency) and bound its queue. Record which partners timed out, because the fallback hides the failure from the caller. On Java 21 or later, a virtual-thread-per-task executor is a natural choice for `ioPool`, since the work is blocking I/O.',
    misconceptions: [
      {
        claim: '`orTimeout` cancels the slow operation.',
        correction: 'It only completes the future exceptionally. The supplier keeps running on its thread; cancellation of the real work needs a timeout or cancellation mechanism in the client being called.',
      },
      {
        claim: '`allOf` returns the list of results.',
        correction: 'It returns `CompletableFuture<Void>`. Results are read from the original futures, typically with `join` after `allOf` has completed.',
      },
    ],
    modelAnswer:
      'I start each call with supplyAsync on the I/O pool, put orTimeout of eight hundred milliseconds on it, and map any failure, including the timeout, to an unavailable quote with exceptionally. Then allOf gives me a future that completes when every call is done, and in thenApply I collect with join, which cannot block at that point and does not throw checked exceptions. The caveat I would mention is that orTimeout does not stop the partner call, it only completes the future, so the HTTP client needs its own timeout or the pool fills up with abandoned calls.',
    followUps: [
      {
        prompt: 'The product owner wants the response as soon as **three** partners have answered successfully, or after 800 ms with whatever has arrived. How would you implement that?',
        difficulty: 'advanced',
        keyPoints: [
          'anyOf does not count; use a result future completed by a counter (AtomicInteger) when the third success arrives',
          'Collect successful quotes in a concurrent collection as each future completes',
          'Use completeOnTimeout on the result future with a snapshot of what has arrived',
          'Remaining calls keep running; cancel or ignore them, and make sure their client timeouts free the threads',
        ],
      },
      {
        prompt: 'With 200 incoming requests per second, 5 partners and a typical partner latency of 150 ms, how many `ioPool` threads are in use on average, and how does a partner that hangs change that?',
        difficulty: 'advanced',
        keyPoints: [
          'Little\'s law: 200 × 5 × 0.15 s = 150 concurrent calls on average',
          'A hanging partner holds a thread until the client timeout, not the 800 ms future timeout',
          'Without a client timeout, threads for that partner accumulate without bound',
          'Per-partner bulkheads keep one bad partner from consuming the whole pool',
        ],
      },
    ],
    prerequisites: ['CompletableFuture composition', 'Executors', 'Timeouts'],
    versions: [{ tech: 'Java', range: '9+', note: 'orTimeout and completeOnTimeout were added in Java 9; Stream.toList in Java 16.' }],
    references: [
      {
        title: 'CompletableFuture (Java SE 21 API): allOf, orTimeout, completeOnTimeout',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html',
        kind: 'official',
      },
    ],
    hints: ['Which timeout method completes the future exceptionally?', 'Which combinator waits for every future?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'concurrency-executors-007',
    tags: ['thread-starvation-deadlock', 'nested-tasks', 'fixed-thread-pool', 'future-get'],
    difficulty: 'advanced',
    format: 'concurrency-issue',
    interaction: 'single',
    title: 'A statement service that stops under month-end load',
    prompt:
      'The service works at normal traffic. At month-end, when a few dozen statements are requested at once, it stops responding. CPU is idle; a thread dump shows all 8 pool threads in state `WAITING` inside `FutureTask.get`; the pool queue holds hundreds of tasks; `jstack` reports no deadlock.\n\nWhat is happening, and which change removes the problem?',
    exhibits: [
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        code: code`
          public class StatementService {
              private final ExecutorService pool = Executors.newFixedThreadPool(8);

              public Future<Statement> build(String accountId) {
                  return pool.submit(() -> {
                      Future<Profile> profile = pool.submit(() -> profiles.load(accountId));
                      Future<List<Trade>> trades = pool.submit(() -> tradeStore.load(accountId));
                      return Statement.of(profile.get(), trades.get());
                  });
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'starvation',
        text: 'The outer tasks hold all 8 threads while waiting for inner tasks queued behind them. Run the loads on a separate executor.',
        rationale:
          'Correct. Composing the loads with `CompletableFuture` is the other remedy, because then no pool thread waits for work in its own pool. This is a thread-starvation deadlock: the threads that would run the inner tasks are exactly the ones blocked waiting for them. Removing the dependency of a pool\'s tasks on other tasks of the same pool removes the cycle.',
      },
      {
        id: 'bigger-pool',
        text: 'Eight threads are too few for month-end volume. Raise the pool to 64 threads, which removes the hang.',
        rationale:
          'It raises the threshold, not the cause. As soon as 64 outer tasks are running at once, all threads wait again for queued inner tasks. The hang becomes rarer and harder to diagnose.',
      },
      {
        id: 'lock-order',
        text: '`profiles` and `tradeStore` lock shared rows in opposite order. Make both loads acquire their locks in the same order.',
        rationale:
          'Nothing in the evidence involves locks: the threads are `WAITING` on futures, not `BLOCKED` on monitors. That is also why `jstack` finds no deadlock: its detector looks for cycles of monitors and ownable synchronizers, not for tasks waiting on queued work.',
      },
      {
        id: 'max-pool',
        text: 'Replace the factory call with `new ThreadPoolExecutor(8, 64, 60, SECONDS, new LinkedBlockingQueue<>())` so that the pool can grow under load.',
        rationale:
          'With an unbounded queue the queue never refuses a task, so the pool never grows beyond its core size of 8. This configuration behaves exactly like the original.',
      },
      {
        id: 'swallowed',
        text: 'One of the loads throws, `submit` swallows the exception, and its future never completes. Wrap the loads in try-catch.',
        rationale:
          'An exception thrown by a submitted task completes its future exceptionally, and `get()` then throws `ExecutionException`. It cannot leave the future incomplete, and the inner tasks here have not even started.',
      },
    ],
    answer: 'starvation',
    explanation:
      'Each outer task submits two inner tasks to the **same** bounded pool and then blocks until they finish. That is safe only while there are free threads to run the inner tasks.\n\nAt month-end, eight `build` calls arrive together. Their eight outer tasks take all eight threads. Each submits two inner tasks, which go into the queue, and calls `profile.get()`. Now every thread is waiting for a task that can only run on one of those same threads. Nothing progresses, the CPU is idle, and more requests pile up in the queue. This is a **thread-starvation deadlock** (Goetz et al., section 8.1.1). Thread-dump deadlock detection does not report it, because no thread is waiting for a lock held by another thread.\n\nRemedies, in order of preference:\n\n- **Do not block on work in your own pool.** Compose instead: `supplyAsync(() -> profiles.load(id), ioPool).thenCombine(supplyAsync(() -> tradeStore.load(id), ioPool), Statement::of)`. The waiting is done by the future, not by a thread.\n- **Separate pools for dependent levels.** If the outer task must block, run the inner tasks on a different executor so the two levels cannot starve each other.\n- On Java 21 or later, a virtual-thread-per-task executor has no fixed number of threads to exhaust, though downstream limits still apply.',
    productionImplications:
      'The bug is invisible at low load and absolute at high load, which makes it a classic month-end or Black-Friday outage. Watch for any `Future.get()` or `join()` executed inside a task of the same executor, including indirectly through library code, and for `@Async` methods that call other `@Async` methods on the same executor and wait. A useful alert is "pool fully active, queue growing, CPU low". Bounded queues with rejection would turn the silent hang into visible errors, but they do not remove the dependency; the structure must change.',
    misconceptions: [
      {
        claim: 'A deadlock always shows up in the thread dump\'s deadlock detection.',
        correction:
          'The detector finds cycles of threads waiting for locks held by each other. Threads waiting for tasks stuck in a queue form a resource deadlock that it cannot see.',
      },
      {
        claim: 'A larger thread pool fixes pool deadlocks.',
        correction: 'It only raises the load at which the deadlock happens. Any bound on threads combined with tasks that wait for other tasks in the same pool can deadlock.',
      },
    ],
    modelAnswer:
      'It is a thread-starvation deadlock. Each outer task blocks on two inner tasks it submitted to the same eight-thread pool. When eight outer tasks run at once, every thread is waiting for inner tasks that sit in the queue behind them, and there is no thread left to run them. No locks are involved, so jstack reports nothing, and the CPU is idle. A bigger pool only moves the threshold, and adding a maximum size does nothing with an unbounded queue. I would compose the two loads asynchronously with thenCombine so no thread waits, or at least run them on a separate executor, and add an alert for a saturated pool with a growing queue and low CPU.',
    followUps: [
      {
        prompt: 'Rewrite `build` so that it returns a `CompletableFuture<Statement>` and no thread blocks while waiting for the two loads.',
        difficulty: 'advanced',
        keyPoints: [
          'Start both loads with supplyAsync on an I/O executor',
          'Combine with thenCombine(other, Statement::of)',
          'Return the resulting future; callers compose further or join at the edge',
          'Add timeouts and exceptionally or handle for failures of either load',
        ],
      },
      {
        prompt: '`ForkJoinPool` tasks routinely wait for subtasks with `join()`. Why does that usually not deadlock in the same way?',
        difficulty: 'expert',
        keyPoints: [
          'A ForkJoinTask.join on a worker thread can execute pending tasks itself (work stealing and helping) instead of only blocking',
          'Subtasks are usually pushed to the worker\'s own deque, so the joining thread can run them directly',
          'For blocking that is not a ForkJoinTask join, the pool may add compensation threads, for example through ManagedBlocker',
          'Blocking on unrelated futures or I/O inside fork-join tasks can still exhaust the pool',
        ],
      },
    ],
    prerequisites: ['Thread pools', 'Futures', 'Deadlock'],
    versions: [{ tech: 'Java', range: '5+', note: 'The virtual-thread executor mentioned in the explanation requires Java 21.' }],
    references: [
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 8.1.1, Thread starvation deadlock' },
      {
        title: 'ThreadPoolExecutor (Java SE 21 API): Queuing',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html',
        kind: 'official',
      },
      {
        title: 'CompletableFuture (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html',
        kind: 'official',
      },
    ],
    hints: ['Which threads are supposed to run the inner tasks?', 'What are the eight pool threads doing?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'concurrency-executors-008',
    tags: ['producer-consumer', 'blocking-queue', 'backpressure', 'rate-limiting', 'batch-processing'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Designing a concurrent import job with a rate-limited dependency',
    prompt:
      'A nightly job must import a 20 GB CSV file of about 50 million rows into PostgreSQL. Each row must be enriched by calling an internal pricing API that allows at most **200 requests per second** and **32 concurrent connections**; a call typically takes 80 ms. The job runs in one JVM on Java 21 with a 4 GB heap.\n\nThe first version read the whole file into a list and called the API from `parallelStream()`; it ran out of memory. Design the concurrent structure of the job: threads or tasks, queues, backpressure, rate limiting, error handling, and how the job knows it has finished. Estimate how long it will take.',
    rubric: [
      { id: 'streaming', text: 'Streams the file instead of loading it: one reader feeding a bounded queue, so memory is bounded by queue capacity, not file size', weight: 3, level: 'must' },
      { id: 'backpressure', text: 'Uses blocking put on a bounded queue (or an equivalent) so the reader slows down to the speed of the workers', weight: 3, level: 'must' },
      { id: 'rate-limit', text: 'Enforces both limits explicitly: a rate limiter for 200 per second and a concurrency limit at or below 32 connections', weight: 3, level: 'must' },
      { id: 'estimate', text: 'Does the arithmetic: 50 million rows at 200 per second is 250,000 seconds, about 69 hours, so the job cannot finish overnight as specified', weight: 3, level: 'must' },
      { id: 'littles-law', text: 'Uses Little\'s law to size the workers: 200 per second times 0.08 s is about 16 calls in flight, well within 32', weight: 2, level: 'senior' },
      { id: 'batching', text: 'Batches database writes (JDBC batch or COPY) through a separate writer stage, with its own bounded queue', weight: 2, level: 'senior' },
      { id: 'errors', text: 'Handles failures per row: retries with backoff for transient errors, a dead-letter file for bad rows, and a failure threshold that aborts the job', weight: 2, level: 'senior' },
      { id: 'completion', text: 'Detects completion and shutdown correctly: poison pills or a latch per stage, and orderly draining before closing resources', weight: 2, level: 'senior' },
      { id: 'restart', text: 'Makes the job restartable and idempotent: checkpoints by file offset or row number and idempotent upserts', weight: 2, level: 'staff' },
      { id: 'reframe', text: 'Challenges the requirement: a batch pricing endpoint, caching or deduplicating price lookups by key, or a negotiated higher limit for the nightly window', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Keeps parallelStream for blocking network calls',
      'Proposes an unbounded queue or a larger heap as the memory fix',
      'Uses a thread pool of 32 as the only rate control, ignoring the 200 per second limit',
      'Never computes the total duration',
      'Has no answer for how the consumers know the input is exhausted',
    ],
    explanation:
      '**Why the first version failed.** Reading 20 GB into a list cannot fit a 4 GB heap. `parallelStream()` adds a second problem: it runs blocking HTTP calls on the common `ForkJoinPool`, whose parallelism is by default one less than the number of processors (5 on the 6-processor machine used to check this), and has no notion of a rate limit.\n\n**A sound structure** is a pipeline of stages connected by bounded queues:\n\n1. **Reader**: one thread parses the file sequentially and `put`s rows into a bounded `ArrayBlockingQueue` (say 10,000 rows). When the queue is full, `put` blocks, so the reader runs exactly as fast as the rest of the pipeline. Memory is bounded by queue capacities.\n2. **Enrichers**: a fixed number of workers, or on Java 21 virtual threads guarded by a `Semaphore`, take rows, acquire a rate-limiter permit, call the API and put the result on the next queue. **Little\'s law** sizes the concurrency: 200 requests per second × 0.08 s ≈ 16 calls in flight, comfortably under the 32-connection cap. The rate limiter enforces 200 per second; the concurrency cap protects the API when it slows down.\n3. **Writer**: one or two threads drain results in batches of a few thousand and write them with JDBC batching or `COPY`, committing per batch.\n\n**Completion.** The reader puts one poison-pill marker per enricher after the last row; each enricher forwards a marker to the writer stage and exits; the writer finishes when it has seen all markers, flushes and commits. A `CountDownLatch` or `ExecutorService.awaitTermination` per stage works too.\n\n**Errors.** Transient API errors are retried with exponential backoff and jitter, counted against the same rate limit. Rows that fail permanently go to a dead-letter file with the reason. A failure-rate threshold aborts the job instead of producing a mostly empty import. Checkpointing the last committed row makes a rerun resume rather than start over, and an idempotent upsert makes replays harmless.\n\n**The estimate changes the design.** 50,000,000 rows / 200 per second = 250,000 seconds ≈ **69 hours**. No amount of threading fixes that; the rate limit, not the JVM, is the bottleneck. The real conversation is about a batch pricing endpoint, deduplicating lookups when many rows share a price key, caching, or a higher limit for the nightly window.',
    productionImplications:
      'Batch jobs fail in the middle, so restartability matters more than raw speed: checkpoints, idempotent writes and a clear report of which rows were rejected. Expose progress metrics (rows read, enriched, written, failed, queue depths, API latency and rate-limit waits) so an operator can tell a slow job from a stuck one. Coordinate the rate limit with the API owners: if other clients share the same 200 requests per second, the job must use only its agreed share, and a nightly job that saturates a shared dependency becomes someone else\'s incident.',
    misconceptions: [
      {
        claim: 'More threads make an I/O-bound job proportionally faster.',
        correction: 'Throughput is capped by the scarcest resource, here 200 requests per second. Beyond about 16 concurrent calls, extra threads only wait for permits.',
      },
      {
        claim: 'A fixed pool of N threads is a rate limit.',
        correction: 'It limits concurrency, not rate. With 32 threads and 80 ms calls the pool would issue about 400 requests per second, double the limit.',
      },
    ],
    modelAnswer:
      'I would build it as a pipeline with bounded queues. One reader thread streams the file and puts rows into a bounded blocking queue, so when the workers are slower the put blocks and memory stays flat. A group of enrichers takes rows, acquires a rate-limiter permit for two hundred a second, makes the call under a concurrency cap below thirty-two, and passes results to a writer that batches inserts with JDBC batching or COPY. By Little\'s law, two hundred a second at eighty milliseconds is about sixteen calls in flight, so sixteen to twenty workers is plenty.\n\nFor completion, the reader sends one poison pill per enricher, the enrichers forward them, and the writer flushes and commits when it has seen them all. Transient errors get retries with backoff inside the same rate budget, bad rows go to a dead-letter file, and a failure threshold aborts the run. I would checkpoint committed row numbers and use upserts so a rerun resumes safely.\n\nBut before building any of it I would point out the arithmetic: fifty million rows at two hundred a second is two hundred and fifty thousand seconds, nearly seventy hours. The rate limit is the bottleneck, so I would go to the pricing team about a batch endpoint, or deduplicate the lookups by price key, because that is the only thing that makes this a nightly job.',
    followUps: [
      {
        prompt: 'How do you implement the 200-requests-per-second limit inside one JVM, and what changes if the job is split across four instances?',
        difficulty: 'advanced',
        keyPoints: [
          'In one JVM: a token-bucket limiter (for example from a resilience library) or a scheduled task refilling a Semaphore each interval',
          'Combine with a separate concurrency limit, because rate and in-flight count are different constraints',
          'Across instances: a static split of 50 per second each, or a shared limiter in a store such as Redis',
          'Static splits waste capacity when instances are uneven; shared limiters add a dependency and latency',
        ],
        modelAnswer:
          'Inside one JVM I would use a token-bucket limiter, either from a resilience library or a small one of my own, and acquire a token before each call, plus a semaphore for the connection cap, because rate and concurrency are different limits. If the job runs on four instances, the simplest correct answer is a static split, fifty per second each, which wastes some capacity when partitions are uneven. The alternative is a shared limiter in something like Redis, which uses the full budget but adds a dependency on the hot path. For a nightly batch I would take the static split unless the numbers say otherwise.',
      },
      {
        prompt: 'An enricher thread throws an unexpected `RuntimeException` and dies. What happens to the pipeline, and how do you make it robust?',
        difficulty: 'advanced',
        keyPoints: [
          'If the dead worker held the only path for its poison pill, the writer waits forever for a marker that never comes',
          'Catch per row inside the loop, so one bad row is recorded as a failure instead of killing the worker',
          'Run workers in an executor and observe their futures; on unexpected death, abort the whole job cleanly',
          'Use timeouts on queue operations in the writer so a stuck pipeline is detected',
        ],
        modelAnswer:
          'The worst case is a hang. The worker never forwards its poison pill, so the writer waits forever for the last marker, and the job neither finishes nor fails. I make each worker catch exceptions per row and record the row as failed, so one bad row cannot kill a thread. I also run the workers as tasks in an executor and watch their futures: if one ends unexpectedly, I cancel the others, flush what is safe and fail the job with a clear error. And the writer uses timed polls, so a pipeline that stops moving is reported instead of waiting silently.',
      },
      {
        prompt: 'The job is moved to virtual threads, one per row, with no other change. What happens?',
        difficulty: 'expert',
        keyPoints: [
          'Spawning 50 million virtual threads without bounding intake recreates the memory problem: every pending row lives in a thread',
          'Backpressure must still come from somewhere: a bounded queue or a semaphore acquired before reading the next row',
          'The rate limiter and the connection cap are still required; virtual threads remove only the thread-count limit',
          'Virtual threads fit the enrichment stage well once intake is bounded',
        ],
        modelAnswer:
          'If the reader starts a virtual thread per row as fast as it can parse, it will create millions of threads, each holding its row, almost all waiting on the rate limiter. That brings back the out-of-memory problem in a new form, because the backpressure that the bounded queue provided is gone. Virtual threads are a good fit for the enrichment calls, but intake must still be bounded, for example by acquiring a semaphore permit before reading the next row and releasing it when the row is written. The rate limiter and the connection cap stay exactly as they were.',
      },
    ],
    prerequisites: ['Blocking queues', 'Producer-consumer', 'Little\'s law', 'Rate limiting'],
    versions: [{ tech: 'Java', range: '21+', note: 'Virtual threads, discussed in a follow-up, are final from Java 21.' }],
    references: [
      { title: 'BlockingQueue (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/BlockingQueue.html', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 5.3, Blocking queues and the producer-consumer pattern; section 7.2.3, Poison pills' },
      { title: 'Semaphore (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Populating a Database, Use COPY', url: 'https://www.postgresql.org/docs/current/populate.html', kind: 'official' },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'claims', 'references', 'versions'],
      fingerprint: '1619f3078287b264',
      limitations: 'Arithmetic was recomputed; BlockingQueue, Semaphore and COPY were read in docs. Book locators (JCIP) were not checked. The pipeline design and rate-limiter options are judgement.',
    },
  },
  {
    id: 'concurrency-executors-041',
    tags: ['graceful-shutdown', 'interruption', 'deadline', 'await-termination', 'cancellation'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Designing the shutdown of a worker with in-flight jobs and a consumer',
    prompt: [
      'A fictional `invoice-worker` runs in a container. It has:',
      '',
      '- a message consumer thread that polls a queue and submits each message as a job to an `ExecutorService` of 8 threads with a bounded queue of 100;',
      '- jobs that call a tax service over HTTP (usually 200 ms, at most 5 s with the client timeout) and then write to a database;',
      '- a message is acknowledged only after its job has written to the database.',
      '',
      'The platform sends SIGTERM and kills the process 30 seconds later. Today the JVM simply exits on SIGTERM; some invoices are processed twice and some jobs leave half-written state.',
      '',
      'Design the shutdown: what stops in which order, how long each step may take, what happens to running and queued jobs, how jobs notice cancellation, and what you do with work that does not finish.',
    ].join('\n'),
    rubric: [
      { id: 'order', text: 'Stops intake first (the consumer stops polling and no new jobs are submitted), then drains the executor, then closes the clients and connections the jobs use', weight: 3, level: 'must' },
      { id: 'budget', text: 'Splits the 30 s into explicit budgets that leave a margin, for example a few seconds to stop the consumer, about 20 s for awaitTermination, then shutdownNow and a short final wait', weight: 3, level: 'must' },
      { id: 'interruption', text: 'Explains that shutdownNow only interrupts: jobs must respond, by blocking in interruptible calls or checking the interrupt flag, and must restore the flag when they catch InterruptedException', weight: 3, level: 'must' },
      { id: 'queued', text: 'Decides what happens to queued jobs: shutdown runs them, shutdownNow returns them unstarted; their messages must stay unacknowledged so they are redelivered', weight: 2, level: 'must' },
      { id: 'idempotency', text: 'Accepts that some work will be redone after a forced stop and makes the job idempotent (an idempotency key or a unique constraint on the invoice) so that a redelivery is harmless', weight: 2, level: 'senior' },
      { id: 'deadline-propagation', text: 'Propagates the remaining budget into jobs: HTTP timeouts and database statement timeouts no longer than the time left, and no new attempts or retries once shutdown began', weight: 2, level: 'senior' },
      { id: 'cleanup', text: 'Keeps a job\'s cleanup in finally blocks or a transaction so an interrupted job leaves no half-written state', weight: 2, level: 'senior' },
      { id: 'hook-limits', text: 'Knows where shutdown runs: a JVM shutdown hook or the framework\'s lifecycle, that hooks run concurrently and must be bounded, and that SIGKILL after the grace period runs nothing', weight: 1, level: 'staff' },
      { id: 'observe', text: 'Logs and measures shutdown: how many jobs were drained, interrupted and returned, and how long each phase took', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Calls shutdownNow first and assumes running jobs stop at once',
      'Acknowledges messages before the job completes so that nothing is redelivered',
      'Uses awaitTermination without a timeout, or a timeout longer than the grace period',
      'Catches InterruptedException in the job and continues without restoring the flag',
      'Relies on System.exit inside a shutdown hook',
    ],
    explanation: [
      '**Order.** Work flows consumer to executor to clients, so shutdown runs in that order: stop taking work, finish or abandon the work taken, then close what the work used. Closing the HTTP client or connection pool first would make every running job fail.',
      '',
      '**Budgets.** With 30 s before SIGKILL, an example plan: stop the consumer within 2 s (it finishes its current poll and submits nothing more); call `shutdown()` so queued jobs still run and new submissions are rejected; `awaitTermination(20, SECONDS)`; if that returns `false`, `shutdownNow()` and `awaitTermination(3, SECONDS)`; log what is left. The rest is margin for closing clients and logging. A job takes at most about 5 s plus the write, so 8 running and 100 queued jobs at 200 ms each fit easily in 20 s; at the 5 s worst case they do not, which is why the forced step exists.',
      '',
      '**Interruption.** `shutdownNow()` does not stop anything by itself: it returns the jobs that never started and, in typical implementations, interrupts the running threads. A job notices if it is blocked in an interruptible call (`sleep`, `BlockingQueue.take`, I/O on an interruptible channel) or checks `Thread.currentThread().isInterrupted()` between steps. A blocking socket read in many HTTP clients is not interruptible, so the client timeout must be short enough to end it. Code that catches `InterruptedException` and cannot rethrow it calls `Thread.currentThread().interrupt()`.',
      '',
      '**Unfinished work.** Jobs returned by `shutdownNow()` and jobs that were interrupted have not been acknowledged, so the broker redelivers them. That is at-least-once processing; make the job idempotent so that a redelivery after a forced stop is harmless. Keep the database write in one transaction so an interrupted job leaves no half-written state.',
      '',
      '**Deadline budget.** Once shutdown starts, each job should know how much time is left: HTTP and statement timeouts no longer than the remaining budget, and no retries. Work that cannot finish before the deadline is better not started.',
    ].join('\n'),
    productionImplications:
      'Test shutdown under load in a staging environment by sending SIGTERM during a burst and counting duplicates and partial writes. Set the platform grace period from measured drain time, not the other way round. Expose shutdown phase durations and the count of returned and interrupted jobs in logs, because a shutdown that silently hits SIGKILL looks like a crash.',
    misconceptions: [
      {
        claim: 'shutdownNow stops running tasks immediately.',
        correction:
          'It attempts to stop them, typically by interruption. A task that does not block in an interruptible call or check its interrupt status keeps running until it finishes.',
      },
      {
        claim: 'shutdown discards the tasks still waiting in the queue.',
        correction:
          'shutdown stops accepting new tasks but still executes those already submitted. shutdownNow is the call that removes waiting tasks and returns them.',
      },
    ],
    modelAnswer:
      'I shut down in the direction work flows. First the consumer stops polling, so nothing new enters, and I give that two seconds. Then I call shutdown on the executor, which rejects new submissions but still runs the queued jobs, and wait up to twenty seconds with awaitTermination. If it does not terminate, I call shutdownNow, which returns the jobs that never started and interrupts the running ones, and wait three more seconds. Only then do I close the HTTP client and the connection pool, so running jobs are not broken by their own dependencies. Interruption is cooperative, so jobs block only in interruptible calls or check the flag between steps, restore it when they catch InterruptedException, and use timeouts no longer than the time left. Because a message is acknowledged only after the database write, anything returned or interrupted is redelivered, and the job is idempotent on the invoice id, so a redelivery does no harm. The database write is one transaction, so an interrupted job leaves nothing half done. And I log each phase, so I know when we are cutting it close to the thirty seconds.',
    followUps: [
      {
        prompt: 'Some jobs block in a third-party SDK call that ignores interruption and has no timeout. What can you still do?',
        difficulty: 'advanced',
        keyPoints: [
          'Interruption will not end it; only the call returning or the process dying will',
          'Wrap the call with a timeout at a level that can enforce it, for example closing the underlying connection or running it in a separate process',
          'Bound the damage: idempotent processing and no acknowledgement before completion',
          'Account for it in the budget and make the forced-stop limit explicit: after the final wait, exit and let redelivery handle it',
        ],
        modelAnswer:
          'Interrupting that thread does nothing, so the job ends only when the call returns or the process dies. I would look for a lever the SDK does respect, such as closing its connection from another thread, configuring a socket timeout, or isolating it in its own process I can kill. If none exists, I accept a forced stop: after the final wait the process exits, the message is redelivered because it was never acknowledged, and idempotency makes the second run safe. What I avoid is waiting for it past the grace period, because SIGKILL will end it anyway, without any of my logging.',
      },
      {
        prompt: 'The same service is rewritten with Python asyncio. What corresponds to interruption and to awaitTermination, and what is different?',
        difficulty: 'expert',
        keyPoints: [
          'Task.cancel throws CancelledError into the coroutine at its next await; it is also cooperative',
          'A TaskGroup or gather of the tasks, with asyncio.timeout, plays the role of awaitTermination with a limit',
          'CPU-bound or blocking code that never awaits cannot be cancelled, like Java code that ignores interrupts',
          'CancelledError must propagate after cleanup in finally; swallowing it breaks timeouts and TaskGroup',
        ],
        modelAnswer:
          'Task.cancel is the counterpart of interruption: it delivers CancelledError at the coroutine\'s next await, so it is cooperative too, and a coroutine that blocks the thread or computes without awaiting cannot be cancelled until it yields. Waiting for termination with a limit is awaiting the tasks, for example in a TaskGroup or with gather, inside asyncio.timeout. Cleanup goes in finally, and CancelledError must be re-raised after it, otherwise TaskGroup and timeout stop working. The difference is where cancellation can land: in Java only in interruptible calls or where the code checks the flag; in asyncio at any await.',
      },
    ],
    prerequisites: ['ExecutorService shutdown', 'Thread interruption', 'At-least-once delivery and idempotency'],
    versions: [{ tech: 'Java', range: '19+', note: 'ExecutorService.close() exists from Java 19; it waits without a timeout, so a bounded shutdown still uses shutdown and awaitTermination.' }],
    references: [
      { title: 'ExecutorService (Java SE 21 API): shutdown, shutdownNow, awaitTermination', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html', kind: 'official' },
      { title: 'Thread.interrupt (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.html#interrupt()', kind: 'official' },
      { title: 'Runtime.addShutdownHook (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Runtime.html#addShutdownHook(java.lang.Thread)', kind: 'official' },
      { title: 'Python: Coroutines and Tasks, task cancellation', url: 'https://docs.python.org/3/library/asyncio-task.html#task-cancellation', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '750872c15d82af36',
    },
  },
])
