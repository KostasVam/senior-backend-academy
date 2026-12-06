import { code, defineQuestions } from '@/content/define'

export default defineQuestions('concurrency', 'coordination-virtual-threads', [
  {
    id: 'concurrency-coordination-001',
    tags: ['thread-local', 'thread-pool', 'context-leak', 'multi-tenancy'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'single',
    title: 'A public endpoint that sometimes returns tenant data',
    prompt:
      'The service runs on a servlet container with a pool of 200 platform threads and handles requests synchronously. Repositories read `TenantFilter.TENANT` to scope their queries; when it is empty they return only public data.\n\nOccasionally a request to a public endpoint, sent **without** an `X-Tenant` header, returns rows belonging to some tenant. What is the cause?',
    exhibits: [
      {
        id: 'filter',
        kind: 'code',
        language: 'java',
        code: code`
          public class TenantFilter implements Filter {
              static final ThreadLocal<String> TENANT = new ThreadLocal<>();

              @Override
              public void doFilter(ServletRequest req, ServletResponse res, FilterChain chain)
                      throws IOException, ServletException {
                  String header = ((HttpServletRequest) req).getHeader("X-Tenant");
                  if (header != null) {
                      TENANT.set(header);
                  }
                  chain.doFilter(req, res);
                  TENANT.remove();
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'no-finally',
        text: 'When `chain.doFilter` throws, `TENANT.remove()` is skipped, and the value stays on the pooled thread for the next request it serves.',
        rationale:
          'Correct. Pool threads outlive requests. A value left behind by a failed request is still there when the thread picks up a later request, and a request without the header never overwrites it.',
      },
      {
        id: 'static-shared',
        text: 'The `ThreadLocal` is `static`, so all threads share one value and concurrent requests overwrite each other.',
        rationale:
          'The static field holds the *key*. Each thread has its own value for that key, stored in the thread itself. Declaring a `ThreadLocal` static is the normal, recommended form.',
      },
      {
        id: 'thread-switch',
        text: 'The container moves a synchronous request between pool threads while it is being processed, so the repository reads another thread\'s value.',
        rationale:
          'A synchronously processed servlet request stays on one thread from the first filter to the response. Thread changes happen with asynchronous dispatch or when work is handed to another executor, neither of which is the case here.',
      },
      {
        id: 'needs-inheritable',
        text: 'A plain `ThreadLocal` is not visible to code deeper in the call stack; it should be an `InheritableThreadLocal`.',
        rationale:
          'Any code running on the same thread sees the value, however deep in the stack. `InheritableThreadLocal` is about copying values to *child threads* at creation, which is unrelated to this symptom.',
      },
    ],
    answer: 'no-finally',
    explanation:
      'A `ThreadLocal` value belongs to the **thread**, and in a pool the thread lives far longer than a request. Whatever one request leaves in it is inherited by whichever request that thread serves next.\n\nHere the clean-up is on the normal path only. If a controller throws, `chain.doFilter` propagates the exception and `TENANT.remove()` never runs. The thread returns to the pool still carrying, say, `tenant-42`. The next request on it that has no header skips the `set`, and its queries are scoped to tenant 42.\n\nTwo changes make the filter robust, and either one alone already closes this particular hole:\n\n```java\nTENANT.remove();                 // start clean, whatever happened before\ntry {\n    if (header != null) TENANT.set(header);\n    chain.doFilter(req, res);\n} finally {\n    TENANT.remove();             // always clean up\n}\n```\n\nThe rule: every `set` on a pooled thread is paired with a `remove` in a `finally` block.',
    productionImplications:
      'A leaked thread-local is a data-isolation incident when it holds a tenant, user or security context, and it is nearly impossible to reproduce: it needs a failing request followed by a header-less request on the same one of 200 threads. The same mechanism causes memory leaks. Values stay strongly reachable for as long as the thread lives, so a large object or anything that references an application class loader can be pinned for the lifetime of the pool. The mechanism also fails in the other direction: the value does **not** follow work that is handed to another executor, `@Async` method or `CompletableFuture` stage unless it is propagated explicitly.',
    misconceptions: [
      {
        claim: 'Thread-local values are cleared automatically when the request ends.',
        correction:
          'Nothing in the JDK or the servlet specification knows about request boundaries. The value stays until it is removed or overwritten, or until the thread dies, which in a pool may be never.',
      },
      {
        claim: 'A `static` ThreadLocal is one shared variable.',
        correction: 'The `ThreadLocal` object is a shared key; each thread keeps its own value for that key in a map that belongs to the thread.',
      },
    ],
    modelAnswer:
      'The remove call is not in a finally block. Thread-local values live on the thread, and pool threads are reused, so when a request throws, the tenant stays on that thread. The next request that lands on it without a tenant header does not overwrite the value, and its queries run with the previous tenant. I would clear the value at the start of the filter and set and remove inside try-finally, so a thread can neither start dirty nor be returned dirty. I would also check everywhere we hand work to another executor, because there the opposite problem appears: the context is missing unless we propagate it.',
    followUps: [
      {
        prompt: 'How can thread-locals cause memory leaks in long-running servers, even when the `ThreadLocal` object itself becomes unreachable?',
        difficulty: 'advanced',
        keyPoints: [
          'Each thread has a map from ThreadLocal to value; the key is weakly referenced, the value strongly',
          'When the key is collected the entry becomes stale, but the value is freed only when later map operations on that thread happen to expunge it',
          'On a pool thread that rarely touches thread-locals the value can live as long as the thread',
          'Values referencing classes of a redeployed application pin its class loader',
        ],
      },
      {
        prompt: 'The handler now offloads part of its work with `CompletableFuture.supplyAsync(..., executor)`. What happens to the tenant context, and how do you fix it?',
        difficulty: 'advanced',
        keyPoints: [
          'The task runs on another thread, whose thread-local is empty or, worse, stale from earlier work',
          'Capture the value on the submitting thread and set and remove it around the task on the worker thread',
          'Centralise this in a decorating executor or task decorator instead of at each call site',
          'Passing the context explicitly as a parameter avoids the problem entirely for critical values',
        ],
      },
      {
        prompt: 'What do scoped values offer as an alternative, and since which Java version are they a final feature?',
        difficulty: 'expert',
        keyPoints: [
          'ScopedValue binds an immutable value for the duration of a bounded call; the binding ends automatically when the call returns',
          'There is no set and no remove, so a value cannot leak into later work on the same thread',
          'Finalised in JDK 25 (JEP 506) after several preview rounds starting in JDK 21',
          'Designed with virtual threads in mind: cheap to inherit and no per-thread mutable copy',
        ],
      },
    ],
    prerequisites: ['Thread pools', 'Servlet filters', 'try/finally'],
    versions: [{ tech: 'Java', range: '8+', note: 'Applies to platform-thread pools on every Java version. Scoped values, mentioned in a follow-up, are final from JDK 25.' }],
    references: [
      { title: 'ThreadLocal (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ThreadLocal.html', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 3.3.3, ThreadLocal' },
      { title: 'JEP 506: Scoped Values', url: 'https://openjdk.org/jeps/506', kind: 'spec' },
    ],
    hints: ['How long does a pool thread live compared with a request?', 'Which statement is skipped when the handler throws?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'concurrency-coordination-002',
    tags: ['virtual-threads', 'pinning', 'synchronized', 'jep-491', 'carrier-thread'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Virtual threads stalling around a synchronized block',
    prompt:
      'A service runs on **JDK 21** with one virtual thread per request, on a host with 8 cores and default JVM settings. During a burst of requests for 150 different, uncached currencies, only about 8 partner calls are in flight at any time, and endpoints that have nothing to do with rates stop responding as well.\n\nWhich explanation and remedy are correct?',
    exhibits: [
      {
        id: 'client',
        kind: 'code',
        language: 'java',
        code: code`
          public class RateClient {
              private final Map<String, Object> locks = new ConcurrentHashMap<>();
              private final Map<String, BigDecimal> cache = new ConcurrentHashMap<>();
              private final HttpClient http = HttpClient.newHttpClient();

              BigDecimal rate(String currency) throws IOException, InterruptedException {
                  synchronized (locks.computeIfAbsent(currency, c -> new Object())) {
                      BigDecimal cached = cache.get(currency);
                      if (cached != null) {
                          return cached;
                      }
                      HttpResponse<String> response =
                              http.send(requestFor(currency), BodyHandlers.ofString());   // about 300 ms
                      BigDecimal rate = new BigDecimal(response.body());
                      cache.put(currency, rate);
                      return rate;
                  }
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'pinning',
        text: 'On JDK 21 a virtual thread that blocks inside `synchronized` stays pinned to its carrier thread, and there are only 8 carriers. Guard the call with a `ReentrantLock` instead, or run on JDK 24 or later.',
        rationale:
          'Correct. Through JDK 23, blocking inside a synchronized block or method blocks the carrier as well. With all 8 carriers captured, no other virtual thread can run. `java.util.concurrent` locks never had this limitation, and JEP 491 removed it for `synchronized` in JDK 24.',
      },
      {
        id: 'common-pool',
        text: 'Virtual threads are scheduled on `ForkJoinPool.commonPool()`, which is too small. Run the requests on `Executors.newFixedThreadPool(200, Thread.ofVirtual().factory())`.',
        rationale:
          'The virtual-thread scheduler is a dedicated ForkJoinPool, separate from the common pool. Pooling virtual threads does not add carriers; it only caps the number of virtual threads, and the pinned ones would still capture every carrier.',
      },
      {
        id: 'http-blocking',
        text: '`HttpClient.send` is a blocking call, and blocking calls always hold the carrier thread. Switch to `sendAsync` and compose futures.',
        rationale:
          'Blocking operations in the JDK normally *unmount* the virtual thread and free the carrier; that is the whole point of virtual threads. `send` holds the carrier here only because it is called inside a synchronized block.',
      },
      {
        id: 'compensation',
        text: 'The scheduler adds carrier threads automatically when carriers are blocked, so pinning cannot be the cause. The HTTP client\'s connection pool must be exhausted.',
        rationale:
          'JEP 444 states that the scheduler does not compensate for pinning by expanding its parallelism. The number of carriers stays at the configured parallelism, by default the number of processors.',
      },
      {
        id: 'fixed-in-21',
        text: 'Pinning by `synchronized` existed only in the preview releases and was removed when virtual threads became final in JDK 21. The bin locks of `ConcurrentHashMap.computeIfAbsent` are the bottleneck.',
        rationale:
          'JDK 21 finalised virtual threads *with* this limitation. It was lifted three releases later, in JDK 24. The `computeIfAbsent` call here is short and does no blocking work.',
      },
    ],
    answer: 'pinning',
    explanation:
      'A virtual thread runs by being **mounted** on a platform thread, its *carrier*. When it blocks, for example on socket I/O or on a `java.util.concurrent` lock, it normally **unmounts**, and the carrier is free to run another virtual thread. The scheduler has as many carriers as there are processors by default.\n\nIn JDK 21, 22 and 23 there are situations in which a virtual thread cannot unmount; it is then **pinned**. The important one was `synchronized`: the JVM tracked monitor ownership by platform thread, so a virtual thread that blocked while inside a synchronized block or method kept its carrier blocked too. In this code every cold currency blocks for 300 ms inside `synchronized`. Eight such calls capture all eight carriers, and every other virtual thread in the process, whatever it is doing, has nothing to run on.\n\n**JDK 24** changed this with JEP 491 ("Synchronize Virtual Threads without Pinning"): virtual threads now acquire, hold and wait on monitors independently of their carriers, so this code unmounts normally. Pinning that remains from JDK 24 on involves native frames (a native method or foreign function that calls back into Java code which blocks) and a few class-loading and class-initialisation cases.\n\nOn JDK 21 the remedies are to guard the section with a `ReentrantLock`, or better, not to hold any lock across a network call.',
    productionImplications:
      'On JDK 21 to 23, find pinning with the JFR event `jdk.VirtualThreadPinned` or with `-Djdk.tracePinnedThreads=full`; the system property was removed in JDK 24, while the JFR event was kept and extended for the remaining cases. Check libraries as well as your own code: older JDBC drivers, connection pools and HTTP clients used `synchronized` around I/O, and many were changed to `ReentrantLock` for this reason. JDK 25 is the first long-term-support release that contains JEP 491. Independently of pinning, holding a lock during a 300 ms remote call serialises all callers of that key; a per-key future that later callers wait on is a better de-duplication structure.',
    misconceptions: [
      {
        claim: '`synchronized` is incompatible with virtual threads and must be replaced everywhere.',
        correction:
          'Even on JDK 21 only *blocking while inside* a synchronized region was a problem; short in-memory critical sections were fine. From JDK 24 the limitation is gone and the choice between `synchronized` and `ReentrantLock` is again made on features.',
      },
      {
        claim: 'A pinned virtual thread is a correctness bug.',
        correction:
          'Pinning does not make a program incorrect. It reduces scalability, and in the worst case, when every carrier is captured, the application stops making progress.',
      },
    ],
    modelAnswer:
      'This is pinning. On JDK 21, when a virtual thread blocks inside a synchronized block it cannot unmount, so it keeps its carrier thread blocked, and by default there are only as many carriers as cores, eight here. Eight slow rate lookups capture all of them and then nothing else in the process can run, which is why unrelated endpoints stall too. The scheduler does not add carriers to compensate. On 21 I would replace the synchronized block with a ReentrantLock, or restructure so that no lock is held across the HTTP call. The proper fix on the platform side came in JDK 24 with JEP 491, which lets virtual threads block in synchronized code without pinning, so on 24 or the 25 LTS this code scales as written. I would confirm the diagnosis with the virtual-thread-pinned event in Flight Recorder.',
    followUps: [
      {
        prompt: 'How do you confirm on JDK 21 that pinning is the cause, and how does that differ on JDK 24 and later?',
        difficulty: 'advanced',
        keyPoints: [
          'JFR event jdk.VirtualThreadPinned, recorded when a virtual thread blocks while pinned',
          'On 21 to 23: -Djdk.tracePinnedThreads=full or short prints the stack trace of the pinned thread',
          'JDK 24 removed that system property; the JFR event remains and reports the reason for pinning and the carrier',
          'A thread dump taken with jcmd Thread.dump_to_file shows virtual threads; carriers blocked in application frames are a hint',
        ],
      },
      {
        prompt: 'Which situations can still pin a virtual thread on JDK 24 and later?',
        difficulty: 'expert',
        keyPoints: [
          'Blocking while a native frame is on the stack: a native method or foreign function that calls back into Java code which blocks',
          'Blocking while loading a class during symbolic reference resolution, and blocking inside a class initialiser',
          'Waiting for a class that another thread is initialising',
          'These are expected to be rare; the JEP lists them as future work',
        ],
      },
      {
        prompt: 'Ignoring pinning, what is still wrong with holding a per-currency lock during the remote call, and what would you use instead?',
        difficulty: 'expert',
        keyPoints: [
          'All callers for the same currency queue behind one 300 ms call, and a slow or failing partner blocks them for the full timeout each, one after another',
          'The locks map grows without bound',
          'Store a CompletableFuture per key (computeIfAbsent on a map of futures) so later callers wait on the same in-flight call',
          'Remove failed futures so errors are not cached, and add a timeout; a caching library with an async loader does this for you',
        ],
      },
    ],
    prerequisites: ['Virtual threads and carrier threads', 'Intrinsic locks', 'ReentrantLock'],
    versions: [
      { tech: 'Java', range: '21 to 23', note: 'Virtual threads are final (JEP 444). Blocking inside synchronized pins the carrier.' },
      { tech: 'Java', range: '24+', note: 'JEP 491 removes pinning caused by synchronized and Object.wait. JDK 25 is the first LTS release that includes it.' },
    ],
    references: [
      { title: 'JEP 444: Virtual Threads', url: 'https://openjdk.org/jeps/444', kind: 'spec' },
      { title: 'JEP 491: Synchronize Virtual Threads without Pinning', url: 'https://openjdk.org/jeps/491', kind: 'spec' },
    ],
    hints: ['What happens to the platform thread underneath a virtual thread that blocks inside `synchronized` on JDK 21?', 'How many carrier threads does the scheduler have by default?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'concurrency-coordination-003',
    tags: ['virtual-threads', 'semaphore', 'concurrency-limits', 'migration', 'capacity'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Evaluating a proposal to switch a service to virtual threads',
    prompt:
      'Your team runs a Spring Boot service on Java 21. It uses a servlet container with 200 platform threads. A typical request spends about 5 ms on CPU and about 400 ms waiting: one JDBC query through a connection pool of 20, and two HTTP calls to partner systems. During peaks all 200 threads are busy and requests queue.\n\nA colleague proposes to "turn on virtual threads, which makes the service faster and lets us handle ten times the load". How do you evaluate the proposal? Say what virtual threads will and will not change, what you would change in code and configuration, and what you would verify before and after rollout.',
    rubric: [
      { id: 'what-they-are', text: 'Explains the mechanism: cheap JDK-scheduled threads that release their carrier while blocked, so the number of concurrent blocked requests is no longer limited by a thread pool', weight: 3, level: 'must' },
      { id: 'throughput-not-speed', text: 'States that they raise concurrency and throughput for blocking workloads; they do not make a request or CPU-bound code faster', weight: 3, level: 'must' },
      { id: 'limits-move', text: 'Recognises that the thread pool was an implicit concurrency limit, and that removing it moves the bottleneck to the connection pool and the partners', weight: 3, level: 'must' },
      { id: 'no-pooling', text: 'Uses one new virtual thread per task and does not pool them; limits concurrency with semaphores or bulkheads instead', weight: 2, level: 'must' },
      { id: 'pinning-versions', text: 'Addresses pinning with correct versions: synchronized around blocking calls pins on JDK 21 to 23, resolved by JEP 491 in JDK 24; checks drivers and libraries', weight: 2, level: 'senior' },
      { id: 'thread-locals', text: 'Reviews thread-local usage: per-thread caches of expensive objects stop being caches when every request has its own thread', weight: 2, level: 'senior' },
      { id: 'cpu-work', text: 'Keeps CPU-heavy work off virtual threads or bounded, noting that the scheduler does not time-slice them', weight: 1, level: 'senior' },
      { id: 'timeouts-overload', text: 'Adds or reviews timeouts and load shedding, because nothing queues at the front door any more', weight: 2, level: 'senior' },
      { id: 'evidence', text: 'Plans evidence: a load test with realistic downstream limits, a canary rollout behind a flag, and comparison of throughput, tail latency, pool wait times and memory', weight: 2, level: 'staff' },
      { id: 'framing', text: 'Frames the decision: quantifies what the real ceiling is (20 connections, partner limits) and what gain is plausible, rather than accepting or rejecting the "ten times" claim', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Says virtual threads make code run faster',
      'Proposes a fixed pool of virtual threads, for example 10,000 of them',
      'Concludes that no concurrency limits are needed any more',
      'Describes synchronized as pinning on every Java version, or is unaware of pinning on Java 21',
      'Plans to enable it everywhere at once without a load test',
    ],
    explanation:
      '**What changes.** A virtual thread is scheduled by the JDK onto a small set of carrier threads and unmounts while it waits for I/O. A request that waits 400 ms no longer holds an operating-system thread for 400 ms. This workload, 5 ms of CPU per 400 ms of waiting, is the ideal case: the limit of 200 concurrent requests disappears, and with it the queueing at the container.\n\n**What does not change.** Each request still takes about 405 ms. Virtual threads provide scale, not speed. And the downstream capacity is what it was: 20 connections serving queries that take, say, 50 ms each can run about 400 queries per second, and the partners have their own limits. "Ten times the load" is only possible if those resources have ten times the headroom.\n\n**The hidden role of the thread pool.** The 200 threads were also a concurrency limit protecting everything behind the service. Without it, a burst of 5,000 requests becomes 5,000 threads waiting for 20 connections, and the first symptom is connection-acquisition timeouts. So the limits must become explicit: a `Semaphore` or bulkhead per downstream dependency, a timeout on every wait, and load shedding at the edge.\n\n**Code review items.**\n\n- **No pooling.** Virtual threads are created per task (`Executors.newVirtualThreadPerTaskExecutor()`, or the framework switch). A pool of them brings back the limit without any benefit.\n- **Pinning.** On JDK 21 to 23, blocking inside `synchronized` pins the carrier. Audit drivers and clients, test with the `jdk.VirtualThreadPinned` JFR event, or move to JDK 24 or later, where JEP 491 removed this.\n- **Thread-locals.** They work, but "one expensive object per thread" patterns now create one per request.\n- **CPU-bound work.** Virtual threads are not time-sliced. Long computations occupy carriers and belong on a bounded platform pool.\n\n**Evidence.** Load-test with realistic downstream latencies and limits, compare throughput and p99, watch connection-pool wait time and heap, and roll out behind a flag on a canary.',
    productionImplications:
      'The typical post-migration incident is not in the JVM but downstream: the service now forwards every burst at full width to a database or partner that used to be shielded by the thread pool. Decide the concurrency limits first, then remove the pool. Observability shifts too: thread-pool metrics such as "busy threads" lose their meaning, per-dependency in-flight counts and semaphore wait times replace them, and thread dumps of many virtual threads are taken with `jcmd <pid> Thread.dump_to_file`. Memory moves from thread stacks outside the heap to stack chunks on the heap, so heap sizing and GC behaviour deserve a look under load.',
    misconceptions: [
      {
        claim: 'Virtual threads make an I/O-bound service respond faster.',
        correction:
          'Response time per request is unchanged. What improves is how many requests can be in progress at once, which removes queueing when the thread pool was the bottleneck.',
      },
      {
        claim: 'With virtual threads you no longer need to think about limits.',
        correction:
          'You need to think about them more, because the implicit one is gone. Limits move from "number of threads" to explicit permits per scarce resource.',
      },
    ],
    modelAnswer:
      'I would start by agreeing with half of it. This service is a very good fit: requests are almost all waiting, and we are visibly thread-limited at peak, so virtual threads will remove that queue. What they will not do is make any request faster, and they will not give us ten times the load unless the things behind us can take it. We have twenty database connections and two partners with their own limits, and today the two hundred threads quietly protect them.\n\nSo my plan is: first make the limits explicit. A semaphore or bulkhead per dependency, sized to what it can handle, timeouts on every acquire and every call, and a clear overload response at the edge. Then enable one virtual thread per request through the framework switch, with no pooling of virtual threads anywhere. In the code I would look for synchronized blocks around I/O, in our code and in drivers, because on Java 21 those pin the carrier thread; I would test for that with the pinned-thread event in Flight Recorder, and note that moving to JDK 24 or 25 removes the problem. I would look for thread-locals used as per-thread caches, and keep any CPU-heavy work on a normal bounded pool.\n\nThen I want evidence: a load test with realistic downstream latency, comparing throughput, p99 and connection-pool wait time, and a canary behind a flag. My expectation is a real gain at peak, bounded by the database, and I would rather present that number than the ten-times claim.',
    followUps: [
      {
        prompt: 'Every request now has its own virtual thread. How do you make sure at most 50 calls to the pricing partner are in flight?',
        difficulty: 'advanced',
        keyPoints: [
          'A Semaphore with 50 permits around the call: acquire before, release in finally',
          'Use tryAcquire with a timeout so that waiting is bounded and overload turns into a fast failure',
          'Acquire outside the try block, so that a failed acquire does not lead to a release of a permit that was never taken',
          'Do not use a fixed thread pool as the limiter; a blocked virtual thread waiting for a permit is cheap',
        ],
        modelAnswer:
          'With a semaphore of fifty permits around the partner call. I acquire with a timeout before the try block, and release in finally, so a permit is returned exactly once for each successful acquire. If I cannot get a permit within the request\'s budget I fail fast with an overload response. A virtual thread waiting on a semaphore costs almost nothing, so this replaces the old trick of sizing a thread pool to limit concurrency. A resilience library\'s bulkhead is the same thing with metrics attached, which I would prefer in production.',
      },
      {
        prompt: 'In the load test on JDK 21, throughput flattens at a level that corresponds to the number of CPU cores, although CPU usage is low. How do you investigate?',
        difficulty: 'expert',
        keyPoints: [
          'Low CPU with a ceiling at the carrier count suggests carriers blocked by pinned virtual threads',
          'Record with JFR and look for jdk.VirtualThreadPinned events, or run with -Djdk.tracePinnedThreads=full',
          'Identify the synchronized frame in the reported stack: often a driver, a connection pool or a client library',
          'Fix by upgrading the library, replacing synchronized with ReentrantLock in own code, or running on JDK 24 or later',
          'Raising scheduler parallelism only hides the problem',
        ],
        modelAnswer:
          'A ceiling that matches the core count with idle CPUs smells like pinning: virtual threads blocking inside synchronized and holding their carriers, of which there is one per core. I would record a Flight Recorder session and look at the virtual-thread-pinned events, or start the JVM with the trace-pinned-threads property, which prints the stack of each pinned thread. The stack shows the synchronized frame, and usually it is in a driver or client library rather than our code. Then it is an upgrade of that library, a switch to ReentrantLock where the code is ours, or a move to JDK 24 or later where synchronized no longer pins. I would not just raise the scheduler\'s parallelism, because that turns carriers back into a platform thread pool and hides the cause.',
      },
      {
        prompt: 'A colleague concludes that `ThreadLocal` must be banned once virtual threads are enabled. Do you agree?',
        difficulty: 'expert',
        keyPoints: [
          'No: virtual threads fully support thread-locals, and context such as MDC or security context keeps working',
          'The problem is the caching idiom: one expensive object per thread assumed few, long-lived threads',
          'With a thread per request such objects are created per request and discarded; use a shared pool or a thread-safe instance instead',
          'Memory: many threads times per-thread data adds up',
          'Scoped values, final in JDK 25, are the purpose-built alternative for immutable request context',
        ],
        modelAnswer:
          'No, a ban is too strong. Virtual threads support thread-locals, and request context like the logging MDC or the security context works as before, since each request has its own thread. What breaks is the use of a thread-local as a cache, for example one formatter or one buffer per thread, because that assumed a few hundred long-lived threads. With a new thread per request the object is created for every request and thrown away, which is slower than not caching. I would replace those with a thread-safe shared instance or a small object pool. For passing immutable context down the call stack, scoped values, which are final from JDK 25, are the better long-term tool.',
      },
    ],
    prerequisites: ['Thread pools as concurrency limits', 'Connection pooling', 'Semaphores', 'Throughput versus latency'],
    versions: [
      { tech: 'Java', range: '21+', note: 'Virtual threads are a final feature from JDK 21 (JEP 444).' },
      { tech: 'Java', range: '24+', note: 'JEP 491 removes pinning caused by synchronized.' },
      { tech: 'Spring Boot', range: '3.2+', note: 'spring.threads.virtual.enabled switches request handling to virtual threads on Java 21 or later.' },
    ],
    references: [
      { title: 'JEP 444: Virtual Threads', url: 'https://openjdk.org/jeps/444', kind: 'spec' },
      { title: 'JEP 491: Synchronize Virtual Threads without Pinning', url: 'https://openjdk.org/jeps/491', kind: 'spec' },
      { title: 'Java SE 21 Core Libraries guide: Virtual Threads', url: 'https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html', kind: 'official' },
      { title: 'Semaphore (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html', kind: 'official' },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
