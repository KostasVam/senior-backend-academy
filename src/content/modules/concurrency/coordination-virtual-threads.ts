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
  {
    id: 'concurrency-coordination-004',
    tags: ['count-down-latch', 'semaphore', 'synchronizers', 'permits'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'A latch and a semaphore pushed past their initial counts',
    prompt: 'A single thread counts a latch down more often than its initial count, and releases a semaphore more often than it acquired it. What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.concurrent.CountDownLatch;
          import java.util.concurrent.Semaphore;
          import java.util.concurrent.TimeUnit;

          public class PastTheCount {
              public static void main(String[] args) throws InterruptedException {
                  CountDownLatch latch = new CountDownLatch(2);
                  latch.countDown();
                  latch.countDown();
                  latch.countDown();
                  System.out.println("latch count: " + latch.getCount());
                  System.out.println("latch await: " + latch.await(1, TimeUnit.SECONDS));

                  Semaphore permits = new Semaphore(2);
                  permits.acquire();
                  permits.release();
                  permits.release();
                  permits.release();
                  System.out.println("permits: " + permits.availablePermits());
                  System.out.println("tryAcquire(4): " + permits.tryAcquire(4));
                  System.out.println("permits: " + permits.availablePermits());
              }
          }
        `,
        expectedOutput: 'latch count: 0\nlatch await: true\npermits: 4\ntryAcquire(4): true\npermits: 0\n',
      },
    ],
    options: [
      {
        id: 'floor-and-no-ceiling',
        text: '`latch count: 0`, `latch await: true`, `permits: 4`, `tryAcquire(4): true`, `permits: 0`',
        rationale:
          'Correct. A latch stops at zero, and `await` returns at once when the count is already zero. A semaphore has no upper bound and no notion of ownership: each `release()` adds a permit, so the count grows to 4.',
      },
      {
        id: 'negative-latch',
        text: '`latch count: -1`, `latch await: true`, `permits: 4`, `tryAcquire(4): true`, `permits: 0`',
        rationale:
          'The documentation of `countDown` says that if the count is already zero, nothing happens. The count never goes negative.',
      },
      {
        id: 'await-times-out',
        text: '`latch count: 0`, `latch await: false`, `permits: 4`, `tryAcquire(4): true`, `permits: 0`',
        rationale:
          '`await` does not wait for the next transition to zero. If the current count is zero it returns immediately, and the timed version returns `true`. A latch, once open, stays open.',
      },
      {
        id: 'capped-permits',
        text: '`latch count: 0`, `latch await: true`, `permits: 2`, `tryAcquire(4): false`, `permits: 2`',
        rationale:
          'The initial value is not a maximum. `Semaphore` does not remember how many permits it started with, so releases beyond that number raise the count.',
      },
      {
        id: 'release-throws',
        text: '`latch count: 0` and `latch await: true`, then the third `release()` throws because the thread no longer holds a permit',
        rationale:
          'Unlike a lock, a semaphore does not track which thread holds permits. Any thread may call `release()` at any time; the documentation leaves correct usage to the application.',
      },
    ],
    answer: 'floor-and-no-ceiling',
    explanation:
      'Both classes are counters with blocking behaviour, but with different rules at the edges.\n\n**`CountDownLatch`** is a one-shot gate:\n\n- `countDown()` decrements the count; at zero it does nothing more. The count cannot go negative and cannot be reset.\n- `await()` blocks until the count reaches zero, and returns immediately if it already is zero. The timed form returns `true` in that case.\n- For a reusable barrier, use `CyclicBarrier` or `Phaser`.\n\n**`Semaphore`** is a permit counter without ownership:\n\n- `acquire()` takes a permit, blocking if none is available. `release()` adds a permit.\n- The documentation states that a thread releasing a permit need not have acquired it. Nothing caps the count at its initial value. Here 2 − 1 + 3 = 4 permits are available, so `tryAcquire(4)` succeeds and leaves 0.\n\nThe absence of ownership is deliberate, since it allows one thread to acquire and another to release, but it means an extra `release()` silently raises the concurrency limit.',
    productionImplications:
      'Permit inflation is a real failure mode: a semaphore that limits calls to a dependency drifts upward each time a code path releases without having acquired, typically in a `finally` block that also runs when the acquire failed or timed out. Over days the limit becomes meaningless and the dependency is overloaded. Export `availablePermits()` as a metric and alert if it ever exceeds the configured maximum. For latches, remember they are single use: a latch kept in a field and "reused" for a second phase lets every later `await` pass immediately.',
    misconceptions: [
      {
        claim: 'A semaphore initialised with N permits can never hand out more than N.',
        correction: 'N is only the starting value. Every `release()` adds a permit, whether or not the releasing thread acquired one.',
      },
      {
        claim: 'Calling `countDown()` too often makes later `await()` calls wait again.',
        correction: 'Once the count is zero the latch is permanently open. Extra countdowns are ignored and every `await()` returns immediately.',
      },
    ],
    modelAnswer:
      'It prints latch count zero, await true, permits four, tryAcquire true and permits zero. A latch bottoms out at zero, extra countdowns do nothing, and await returns immediately once it is open; it can never be reset. A semaphore has no ceiling and no owner, so every release adds a permit, even ones that were never acquired, and two minus one plus three gives four. That is why I always pair a release with a successful acquire, and why I watch available permits as a metric on any semaphore that protects a dependency.',
    followUps: [
      {
        prompt: 'Five worker threads must all finish phase 1 before any starts phase 2, and the same happens for ten phases. Why is a `CountDownLatch` awkward here, and what fits better?',
        difficulty: 'intermediate',
        keyPoints: [
          'A latch cannot be reset, so one latch per phase would be needed',
          'CyclicBarrier with five parties trips each time all five arrive and resets automatically',
          'An optional barrier action can run between phases',
          'Phaser handles a changing number of parties',
        ],
      },
      {
        prompt: 'How would you guarantee that a semaphore protecting a partner API can never exceed its configured limit, even with buggy callers?',
        difficulty: 'advanced',
        keyPoints: [
          'Encapsulate acquire and release in one method that takes the work as a lambda, so callers cannot release on their own',
          'Release only if the acquire succeeded, typically by acquiring before the try block',
          'Monitor availablePermits against the configured maximum',
          'A bulkhead from a resilience library provides the same encapsulation with metrics',
        ],
      },
    ],
    prerequisites: ['Synchronizers'],
    versions: [{ tech: 'Java', range: '5+' }],
    references: [
      { title: 'CountDownLatch (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CountDownLatch.html', kind: 'official' },
      { title: 'Semaphore (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html', kind: 'official' },
    ],
    hints: ['Can a latch\'s count go below zero?', 'Does a semaphore remember its initial number of permits?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'concurrency-coordination-005',
    tags: ['semaphore', 'concurrency-limits', 'try-finally', 'bulkhead'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A partner concurrency limit that drifts upward',
    prompt:
      'This gate should keep at most 50 calls to the partner in flight. After an afternoon with many `PartnerBusyException` responses, monitoring shows 70 to 80 concurrent partner calls, and `availablePermits()` reports more than 50.\n\nSelect the **one line** whose execution makes the limit drift upward.',
    snippet: {
      language: 'java',
      code: code`
        public class PartnerGate {
            private final Semaphore permits = new Semaphore(50);
            private final PartnerClient client;

            public PartnerGate(PartnerClient client) {
                this.client = client;
            }

            public Quote quote(QuoteRequest request) throws InterruptedException {
                try {
                    if (!permits.tryAcquire(200, TimeUnit.MILLISECONDS)) {
                        throw new PartnerBusyException();
                    }
                    return client.fetch(request);
                } finally {
                    permits.release();
                }
            }
        }
      `,
    },
    answer: [16],
    lineNotes: {
      '2': 'Fifty permits is the intended limit. The declaration is fine; the count changes later.',
      '10': 'The `try` starts too early, which is the structural cause, but nothing is executed on this line. The permit is added by the `release()` that the `finally` runs.',
      '11': 'A timed `tryAcquire` is the right call for a request path: overload becomes a fast failure. When it returns `false`, no permit was taken.',
      '12': 'Throwing a dedicated overload exception is correct. The trouble is that the `finally` block still runs afterwards.',
    },
    explanation:
      'The `finally` block releases a permit **every time** the method exits, including the exits where no permit was acquired:\n\n- `tryAcquire` times out and returns `false`, and the method throws `PartnerBusyException`;\n- `tryAcquire` is interrupted and throws `InterruptedException`.\n\nIn both cases line 16 adds a permit that was never taken. Because a `Semaphore` has no ownership and no upper bound, the count simply grows. Each overload episode raises the limit further, which is exactly when the limit matters most.\n\nThe fix is to release only after a successful acquire:\n\n```java\nif (!permits.tryAcquire(200, TimeUnit.MILLISECONDS)) {\n    throw new PartnerBusyException();\n}\ntry {\n    return client.fetch(request);\n} finally {\n    permits.release();\n}\n```\n\nThe same rule applies to locks: `lock()` or a successful `tryLock()` comes **before** the `try`, and the `finally` releases only what was acquired. A lock at least fails loudly (`IllegalMonitorStateException`) when released by a non-owner; a semaphore does not.',
    productionImplications:
      'This bug is self-reinforcing: overload causes failed acquires, failed acquires inflate the limit, the inflated limit sends more traffic to the struggling partner. It is invisible in tests that never hit the timeout. Expose `availablePermits()` and the number of in-flight calls as metrics; a permit count above the configured maximum is proof of the bug. Prefer a bulkhead from a resilience library or a small helper that takes the call as a lambda, so that acquire and release live in one place and callers cannot get the pairing wrong.',
    misconceptions: [
      {
        claim: 'Releasing in `finally` is always the safe pattern.',
        correction: 'It is safe only when the `try` starts after a successful acquire. A `finally` that covers the acquire also runs when the acquire failed.',
      },
      {
        claim: 'An extra `release()` on a semaphore throws, like unlocking a lock you do not hold.',
        correction: 'Semaphores have no owner. An extra release silently adds a permit and permanently raises the limit.',
      },
    ],
    modelAnswer:
      'The release in the finally block. The try starts before the acquire, so when tryAcquire times out or is interrupted, the method exits through finally and releases a permit it never took. Semaphores have no ownership or ceiling, so each failed acquire raises the limit by one, and an afternoon of overload pushes it well past fifty. I would acquire before the try, throw immediately if that fails, and only then enter a try-finally around the call. And I would export available permits as a metric, because a value above the configured limit proves exactly this bug.',
    followUps: [
      {
        prompt: 'Write a small reusable helper that makes this mistake impossible for callers.',
        difficulty: 'intermediate',
        keyPoints: [
          'A method such as <T> T withPermit(Duration timeout, Callable<T> work) that owns acquire, try, finally and release',
          'Throws an overload exception when no permit is available within the timeout',
          'Callers never see the semaphore',
          'Can record wait time, rejections and in-flight count as metrics',
        ],
      },
      {
        prompt: 'The gate is used from virtual threads on JDK 21. Is a `Semaphore` still the right tool, and does waiting in `tryAcquire` pin the carrier?',
        difficulty: 'advanced',
        keyPoints: [
          'Yes: with one virtual thread per request, a semaphore is the recommended way to limit concurrency to a resource',
          'Semaphore is built on java.util.concurrent locks (AbstractQueuedSynchronizer), so waiting unmounts the virtual thread instead of pinning it',
          'Waiting virtual threads are cheap, so the timeout is what bounds latency',
          'Pinning would occur only if the wait happened inside a synchronized block on JDK 21 to 23',
        ],
      },
    ],
    prerequisites: ['Semaphores', 'try/finally'],
    versions: [],
    references: [
      { title: 'Semaphore (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 5.5.3, Semaphores' },
    ],
    hints: ['Which exits from the method run the `finally` block?', 'Does a semaphore know whether the releasing thread holds a permit?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-coordination-006',
    tags: ['virtual-threads', 'scheduler', 'cpu-bound', 'time-sharing'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'A long CPU-bound loop on a virtual thread',
    prompt:
      'True or false: on JDK 21, the virtual-thread scheduler periodically preempts a virtual thread that runs a long CPU-bound loop without ever blocking, so that other virtual threads waiting for a carrier thread get a turn.',
    answer: false,
    explanation:
      'False. JEP 444 states that the scheduler does not currently implement **time sharing**, meaning the forceful preemption of a thread after it has used a quantum of CPU time.\n\nA virtual thread gives up its carrier only when it **blocks** in an operation the JDK can unmount from (socket I/O, `java.util.concurrent` locks and queues, `Thread.sleep` and similar), or when it finishes. A virtual thread that computes for ten seconds without blocking keeps its carrier for ten seconds.\n\nThe operating system still time-slices the **carrier** platform threads among all OS threads, so the process as a whole is not frozen. But within the virtual-thread scheduler, if as many virtual threads as there are carriers (by default one per core) are busy computing, every other virtual thread waits for one of them to finish or block, however short its own work is.\n\nThis is why the JDK documentation describes virtual threads as suited to tasks that spend most of their time blocked, and not to long-running CPU-intensive work.',
    productionImplications:
      'A few CPU-heavy requests (large JSON or PDF rendering, cryptography, compression, big in-memory sorts) on virtual threads can add latency to every other request in the process, because they occupy all carriers. Move such work to a bounded platform-thread pool sized to the cores, and keep virtual threads for the blocking, I/O-bound part of the request. When latency spikes coincide with CPU-heavy requests, a thread dump that shows carriers busy in computation, rather than in blocking calls, points to this cause.',
    misconceptions: [
      {
        claim: 'Virtual threads are scheduled like platform threads, with the same preemption.',
        correction:
          'Platform threads are preempted by the operating system. Virtual threads are scheduled by the JDK, which switches them only at blocking points; it does not preempt a running virtual thread.',
      },
      {
        claim: 'Because virtual threads are cheap, CPU-bound work runs faster on them.',
        correction: 'CPU-bound work is limited by cores. Virtual threads add no compute capacity and, without time sharing, can make other work wait longer.',
      },
    ],
    modelAnswer:
      'False. The virtual-thread scheduler does not do time sharing. A virtual thread only gives up its carrier when it blocks on something the JDK can unmount from, or when it completes. So a long computation keeps its carrier, and if as many virtual threads as there are cores are all computing, everything else waits behind them. The OS still time-slices the carrier threads, but that does not help the queued virtual threads. That is why I keep CPU-heavy work on a bounded platform pool and use virtual threads for the parts of a request that wait on I/O.',
    followUps: [
      {
        prompt: 'A service on virtual threads renders large reports with about 2 seconds of CPU each. How would you structure request handling?',
        difficulty: 'advanced',
        keyPoints: [
          'Keep the I/O parts of the request on virtual threads',
          'Submit rendering to a fixed platform-thread pool sized to roughly the number of cores, with a bounded queue',
          'The virtual thread waits on the result future cheaply while rendering runs elsewhere',
          'Reject or queue rendering explicitly when the pool is saturated, instead of letting it occupy carriers',
        ],
      },
      {
        prompt: 'Could you increase `jdk.virtualThreadScheduler.parallelism` instead? What would that cost?',
        difficulty: 'advanced',
        keyPoints: [
          'More carriers let more virtual threads run at once, but there are still only as many cores',
          'CPU-bound virtual threads would then compete for cores through OS time-slicing, like a large platform pool',
          'It hides the problem and changes the behaviour of the whole scheduler for every workload in the JVM',
          'Isolating CPU work in its own bounded pool is more predictable',
        ],
      },
    ],
    prerequisites: ['Virtual threads and carrier threads', 'CPU-bound versus I/O-bound work'],
    versions: [{ tech: 'Java', range: '21', note: 'JEP 444, which made virtual threads final in JDK 21, states that the scheduler does not implement time sharing.' }],
    references: [
      { title: 'JEP 444: Virtual Threads (section "Scheduling virtual threads")', url: 'https://openjdk.org/jeps/444', kind: 'spec' },
      { title: 'Java SE 21 Core Libraries guide: Virtual Threads', url: 'https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html', kind: 'official' },
    ],
    hints: ['At which points does a virtual thread leave its carrier?'],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-coordination-007',
    tags: ['synchronizers', 'cyclic-barrier', 'count-down-latch', 'synchronous-queue'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing a coordination tool for five situations',
    prompt: 'Match each coordination problem to the JDK construct that fits it best. Two constructs are not used.',
    left: [
      { id: 'startup', text: 'At startup, three loader threads are already running. Each signals once when its cache is warm and then carries on with other work. The main thread must block until all three have signalled.' },
      { id: 'phases', text: 'Eight worker threads each compute one slice of a simulation step. None may start step *k + 1* until all eight have finished step *k*. This repeats for 10,000 steps.' },
      { id: 'limit', text: 'At most 20 calls to a licence-limited service may be in progress at any time, across all request threads.' },
      { id: 'handoff', text: 'A producer hands each item directly to a consumer and must block until a consumer has taken it. No item may ever be buffered.' },
      { id: 'combine', text: 'A response is built from the results of five asynchronous calls once all of them have completed, without blocking any thread while waiting.' },
    ],
    right: [
      { id: 'latch', text: '`CountDownLatch`' },
      { id: 'barrier', text: '`CyclicBarrier`' },
      { id: 'semaphore', text: '`Semaphore`' },
      { id: 'sync-queue', text: '`SynchronousQueue`' },
      { id: 'all-of', text: '`CompletableFuture.allOf`' },
      { id: 'exchanger', text: '`Exchanger`' },
      { id: 'rw-lock', text: '`ReentrantReadWriteLock`' },
    ],
    pairs: { startup: 'latch', phases: 'barrier', limit: 'semaphore', handoff: 'sync-queue', combine: 'all-of' },
    explanation:
      '- **`CountDownLatch`** for startup: a one-shot gate. Each loader calls `countDown()` and continues without waiting; the main thread blocks in `await()` until the count reaches zero. A barrier would force the loaders to wait for each other, which the requirement rules out.\n- **`CyclicBarrier`** for the simulation: a fixed number of parties wait for each other at a barrier point, and the barrier resets automatically after each trip, which suits 10,000 repeated phases. A latch cannot be reset.\n- **`Semaphore`** for the licence limit: 20 permits, acquired before each call and released afterwards in a `finally` block.\n- **`SynchronousQueue`** for the direct handoff: it has no capacity, so each `put` waits for a matching `take`. It is the queue `Executors.newCachedThreadPool` uses to hand tasks directly to threads.\n- **`CompletableFuture.allOf`** to combine five asynchronous results: it returns a future that completes when all inputs have completed, and further stages are attached without blocking any thread.\n\n`Exchanger` swaps objects between exactly two threads at a meeting point, for example a filling buffer and a draining buffer, and `ReentrantReadWriteLock` protects shared data with shared reads and exclusive writes. Neither matches a problem here.',
    productionImplications:
      'Choosing the construct that matches the shape of the problem removes most hand-written coordination code, and with it a class of bugs: lost notifications, missing `finally` blocks, incorrect counters. Every blocking construct also needs a timeout story in server code: `await(timeout)`, `tryAcquire(timeout)`, `offer(timeout)`. A barrier also has a failure mode a latch lacks: if one party throws or times out, the barrier is broken and every other waiting party gets `BrokenBarrierException`, which must be handled.',
    misconceptions: [
      {
        claim: 'A `CountDownLatch` and a `CyclicBarrier` are interchangeable.',
        correction: 'A latch lets signalling threads continue and cannot be reused. A barrier makes the parties wait for each other and resets after each trip.',
      },
      {
        claim: 'A `SynchronousQueue` is a queue with capacity one.',
        correction: 'It has capacity zero. An element is never stored; a `put` completes only when another thread takes the element.',
      },
    ],
    modelAnswer:
      'Startup is a countdown latch: the loaders count down and keep going, and main waits for zero. The simulation phases are a cyclic barrier, because the eight workers must wait for each other and the barrier resets after every step. The licence limit is a semaphore with twenty permits. The direct handoff with no buffering is a synchronous queue, which has zero capacity, so put waits for a take. And combining five async results without blocking is CompletableFuture allOf. Exchanger and the read-write lock are the leftovers: one swaps objects between exactly two threads, the other separates readers and writers of shared data.',
    followUps: [
      {
        prompt: 'In the simulation, one worker throws an exception during step 512. What happens to the other seven, and how should the code respond?',
        difficulty: 'advanced',
        keyPoints: [
          'If the failing worker never reaches await, the others wait until a timeout or interruption breaks the barrier',
          'When the barrier is broken, waiting parties receive BrokenBarrierException',
          'Use await with a timeout, catch the exception, and stop or reset the computation consistently',
          'Reset is only safe when all parties agree on the restart point',
        ],
      },
      {
        prompt: 'When would you use a `Phaser` instead of a `CyclicBarrier`?',
        difficulty: 'advanced',
        keyPoints: [
          'When the number of parties changes over time: parties can register and deregister between phases',
          'When some threads only need to signal arrival without waiting (arrive versus arriveAndAwaitAdvance)',
          'Phasers can be tiered to reduce contention with many parties',
          'For a fixed set of parties, CyclicBarrier is simpler',
        ],
      },
    ],
    prerequisites: ['Synchronizers', 'Blocking queues', 'CompletableFuture basics'],
    versions: [{ tech: 'Java', range: '8+', note: 'CompletableFuture requires Java 8; the other constructs exist since Java 5.' }],
    references: [
      { title: 'CyclicBarrier (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html', kind: 'official' },
      { title: 'SynchronousQueue (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/SynchronousQueue.html', kind: 'official' },
      { title: 'CountDownLatch (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CountDownLatch.html', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 5.5, Synchronizers' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-coordination-008',
    tags: ['virtual-threads', 'daemon-threads', 'thread-priority', 'thread-local'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Side effects of moving a batch tool onto virtual threads',
    prompt:
      'A command-line batch tool used to run its tasks on a fixed pool of platform threads created by `Executors.newFixedThreadPool`. On JDK 21 it is changed to start one virtual thread per task with `Thread.ofVirtual().start(task)`, and nothing else is changed.\n\nWhich consequences should the team expect? Select all that apply.',
    options: [
      {
        id: 'daemon',
        text: 'If `main` returns after starting the tasks without waiting for them, the JVM can exit while tasks are still running.',
        rationale:
          'Correct. Virtual threads are always daemon threads, so they do not keep the JVM alive. The old pool\'s worker threads were non-daemon and did. The tool must now join the threads or use an executor and wait for it.',
      },
      {
        id: 'priority',
        text: 'Calls to `setPriority(Thread.MAX_PRIORITY)` that were used to favour urgent tasks no longer have any effect.',
        rationale:
          'Correct. The priority of a virtual thread is always `NORM_PRIORITY`, and `setPriority` ignores the argument. Urgency has to be expressed differently, for example with separate limits or queues.',
      },
      {
        id: 'thread-local',
        text: 'A value one task leaves in a `ThreadLocal` is never visible to a later task, even if the task forgets to call `remove()`.',
        rationale:
          'Correct. Every task runs on a new virtual thread that is never reused, so thread-local values cannot leak from one task to the next. (They still cost memory for as long as each thread lives.)',
      },
      {
        id: 'take-pins',
        text: 'A task blocked in `BlockingQueue.take()` keeps its carrier thread occupied, so only as many tasks as there are cores can wait at the same time.',
        rationale:
          '`BlockingQueue` implementations are built on `java.util.concurrent` locks and conditions. A virtual thread blocked in `take()` unmounts and frees its carrier, which is the main point of virtual threads.',
      },
      {
        id: 'set-daemon',
        text: 'A task can make the JVM wait for it by calling `Thread.currentThread().setDaemon(false)` at its start.',
        rationale:
          'The daemon status of a virtual thread cannot be changed to `false`; `setDaemon(false)` throws `IllegalArgumentException`.',
      },
      {
        id: 'no-limits',
        text: 'Tasks that each use a database connection no longer need any limit on how many run at once, because virtual threads are cheap.',
        rationale:
          'Thread cost was never the constraint the old pool size protected. The fixed pool also limited concurrent database use; without it, thousands of tasks compete for the connection pool and time out. Use a semaphore or keep a bounded number of tasks in flight.',
      },
    ],
    answer: ['daemon', 'priority', 'thread-local'],
    explanation:
      'Moving from a pool of platform threads to a thread per task changes several properties that code may have relied on implicitly:\n\n- **Daemon status.** `Executors.newFixedThreadPool` uses a thread factory that creates non-daemon threads, so the JVM waited for the pool. Virtual threads are always daemon threads; `isDaemon()` returns `true` and `setDaemon(false)` throws `IllegalArgumentException`. A `main` method that used to "just end" now needs to wait, for example with `try (var executor = Executors.newVirtualThreadPerTaskExecutor()) { ... }`, whose `close()` waits for submitted tasks.\n- **Priority.** Virtual threads have a fixed priority of `NORM_PRIORITY`; `setPriority` is ignored.\n- **Thread-locals.** They are fully supported, but because virtual threads are not pooled, each task starts with fresh values. That removes the leak from one task to the next that pooled threads suffer from, and it also defeats thread-locals used as per-thread caches.\n- **Blocking.** Blocking in `java.util.concurrent` constructs, sockets and sleep unmounts the virtual thread; that is unchanged good news.\n- **Limits.** The pool size was also a concurrency limit for every resource the tasks use. Removing it requires an explicit limit for scarce resources.',
    productionImplications:
      'The daemon change causes the most surprising incident: a batch tool that exits with status 0 after doing part of its work, with no error. Code reviews of a migration should search for `setPriority`, `setDaemon`, thread-local caches and any assumption that the pool size bounds resource use. Use `Executors.newVirtualThreadPerTaskExecutor()` in a try-with-resources block rather than starting raw threads, so that waiting for completion and propagating failures stay structured.',
    misconceptions: [
      {
        claim: 'A virtual thread is a platform thread with a smaller stack, so all thread properties carry over.',
        correction: 'Virtual threads differ in observable ways: always daemon, fixed priority, never pooled, scheduled by the JDK rather than the operating system.',
      },
      {
        claim: 'Blocking a virtual thread on a queue blocks the underlying OS thread.',
        correction: 'Blocking in `java.util.concurrent` and most JDK I/O unmounts the virtual thread and frees the carrier. The exceptions are pinning cases and some file I/O, for which the scheduler compensates.',
      },
    ],
    modelAnswer:
      'Three of these will bite. Virtual threads are always daemon threads, so if main returns without waiting, the JVM can exit mid-batch, whereas the old pool threads were non-daemon and kept it alive. Thread priorities are ignored on virtual threads, so any priority-based scheduling is gone. And since every task gets a brand-new thread, leftover thread-local values cannot leak into the next task. The others are wrong: blocking on a queue unmounts the virtual thread, setDaemon false throws, and the old pool size was silently limiting database concurrency, so I would add a semaphore. I would also wrap the work in a virtual-thread-per-task executor in try-with-resources, so main waits for completion.',
    followUps: [
      {
        prompt: 'How do you wait for all tasks and propagate the first failure, using only APIs that are final in JDK 21?',
        difficulty: 'advanced',
        keyPoints: [
          'Submit tasks to Executors.newVirtualThreadPerTaskExecutor() inside try-with-resources; close() waits for all tasks',
          'Keep the returned futures and call get() on each to surface exceptions',
          'For fail-fast behaviour, cancel the remaining futures when one fails, or use invokeAll and inspect results',
          'Structured concurrency (StructuredTaskScope) targets this but was still a preview API in JDK 21',
        ],
      },
      {
        prompt: 'Some of the tasks are urgent. Without thread priorities, how can the tool make sure urgent tasks are not delayed by thousands of ordinary ones?',
        difficulty: 'expert',
        keyPoints: [
          'Priorities only affect CPU scheduling anyway; for I/O-bound tasks the contention is on downstream resources',
          'Give urgent tasks their own permit pool (separate semaphore) so they never queue behind ordinary tasks for connections',
          'Or schedule work from a PriorityBlockingQueue consumed by a bounded number of workers',
          'Bound the number of ordinary tasks in flight so urgent ones always find capacity',
        ],
      },
    ],
    prerequisites: ['Virtual threads and carrier threads', 'Daemon threads', 'ThreadLocal'],
    versions: [
      { tech: 'Java', range: '21+', note: 'Virtual threads are final from JDK 21 (JEP 444). Daemon status and fixed priority are specified in the Thread API.' },
    ],
    references: [
      { title: 'Thread (Java SE 21 API): virtual threads, setDaemon and setPriority', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.html', kind: 'official' },
      { title: 'Java SE 21 Core Libraries guide: Virtual Threads', url: 'https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html', kind: 'official' },
      { title: 'JEP 444: Virtual Threads', url: 'https://openjdk.org/jeps/444', kind: 'spec' },
    ],
    hints: ['What kept the JVM alive while the old pool was working?', 'Are virtual threads ever reused for another task?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-coordination-009',
    tags: ['thread-dumps', 'diagnostics', 'jfr', 'contention', 'concurrent-code-analysis'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Diagnosing a service that stops responding with idle CPUs',
    prompt:
      'You are on call for a Spring Boot service on Java 21 that uses a servlet container with 200 platform threads, a HikariCP pool of 30 connections and two application executors. Several times a week the service stops responding for a few minutes: health checks time out, CPU usage drops to almost nothing, and then it recovers by itself or is restarted by Kubernetes.\n\nHow do you find out whether this is a concurrency problem, and which one? Describe what evidence you capture, how you read it, which hypotheses each pattern supports or rules out, and what you would change so that the next occurrence is diagnosable within minutes.',
    rubric: [
      { id: 'capture-first', text: 'Captures evidence before restarting: several thread dumps a few seconds apart (jcmd Thread.print or jstack), plus pool and GC metrics for the window', weight: 3, level: 'must' },
      { id: 'read-states', text: 'Reads thread states correctly: BLOCKED on a monitor, WAITING or TIMED_WAITING parked on a lock, condition or future, and RUNNABLE inside a socket read', weight: 3, level: 'must' },
      { id: 'owner', text: 'Follows contention to its source: finds the thread holding the lock or resource that the others wait for, and what that thread is itself doing', weight: 3, level: 'must' },
      { id: 'hypotheses', text: 'Distinguishes the main hypotheses: lock deadlock, a slow lock holder, connection-pool exhaustion, thread-starvation deadlock in an executor, a downstream call without timeout, and a long GC or safepoint pause', weight: 2, level: 'senior' },
      { id: 'compare-dumps', text: 'Compares successive dumps: threads stuck on the same frame indicate a hang, changing frames indicate slow progress', weight: 2, level: 'senior' },
      { id: 'jfr', text: 'Uses JFR to measure waiting over time: monitor-enter, thread-park and socket-read events, with durations and stacks', weight: 2, level: 'senior' },
      { id: 'prepare', text: 'Prepares for next time: automatic thread dump on failed health check before restart, continuous JFR, pool metrics (active, pending, wait time), timeouts everywhere', weight: 2, level: 'staff' },
      { id: 'liveness', text: 'Notes that an aggressive liveness probe destroys the evidence and can turn a recoverable stall into restarts, and adjusts probe design', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Restarts first and looks for the cause afterwards',
      'Takes a single thread dump and draws conclusions from it',
      'Assumes the JVM deadlock detector would report every kind of hang',
      'Proposes increasing thread or connection pool sizes before identifying the bottleneck',
      'Ignores the low CPU and suspects a CPU-bound hot loop',
    ],
    explanation:
      '**Low CPU plus no responses means threads are waiting.** The question is on what. A thread dump answers it, but only if captured during the stall, which is why automation matters.\n\n**Capture.** Take three to five dumps a few seconds apart with `jcmd <pid> Thread.print` (or `jstack -l`, which adds owned `java.util.concurrent` locks). At the same time record HikariCP metrics (active and idle connections and threads awaiting a connection from `HikariPoolMXBean`, plus acquisition time from its metrics integration), executor queue depth and active count, and the GC log.\n\n**Read.**\n\n- Many threads `BLOCKED (on object monitor)` waiting for the same monitor: find the thread that owns it ("locked <0x…>") and look at what *it* is doing. Often it holds a lock while making a remote call.\n- A "Found one Java-level deadlock" section: a lock-ordering deadlock. That would not recover by itself, so it does not fit episodes that end on their own.\n- Request threads `TIMED_WAITING` in the connection pool\'s borrow method (HikariCP polls a hand-off queue with the acquisition timeout): pool exhaustion. Then look at what the 30 connection holders are doing, typically a slow query, a lock in the database, or a transaction held open across an HTTP call.\n- Threads `WAITING` in `FutureTask.get` or `CompletableFuture.join` while the executor\'s own threads also wait: a thread-starvation deadlock, which the deadlock detector does not report.\n- Threads `RUNNABLE` in a native socket read (on JDK 21 the frames are `sun.nio.ch.SocketDispatcher.read0` under `NioSocketImpl.read`): a downstream call without a read timeout; `RUNNABLE` here does not mean using CPU.\n- All threads at a safepoint with a long GC pause in the log: not a concurrency problem at all.\n\n**Compare dumps.** Identical stacks across dumps mean a real hang; changing frames mean slow progress under contention.\n\n**Measure over time.** A JFR recording shows `jdk.JavaMonitorEnter`, `jdk.ThreadPark` and `jdk.SocketRead` events with durations and stack traces, which turns "who waits on what" into a ranked list.\n\n**Prepare for next time.** Dump threads automatically when the health check fails, before Kubernetes restarts the pod; run continuous JFR with a ring buffer; export pool metrics; set timeouts on every pool acquisition and remote call, so a stall turns into errors that point at the cause.',
    productionImplications:
      'The most common outcome of such an investigation is mundane: a remote call or slow query without a timeout, made while holding a lock or a connection, so that one slow dependency drains a shared pool and every other request queues behind it. Liveness probes that restart the pod after a few seconds of unresponsiveness destroy the evidence and can amplify the problem by dropping in-flight work; keep liveness checks cheap and lenient, and use readiness to shed traffic. Virtual threads change the tooling slightly: `jcmd <pid> Thread.dump_to_file -format=json` is needed to see them, because `Thread.print` lists platform threads only.',
    misconceptions: [
      {
        claim: 'If the JVM had a deadlock, the thread dump would say so.',
        correction:
          'The detector finds cycles of threads waiting for monitors or ownable synchronizers held by each other. Pool exhaustion, starvation deadlocks and waits on remote calls are not reported.',
      },
      {
        claim: 'A thread in state RUNNABLE is using CPU.',
        correction: 'Threads blocked in native socket reads are reported as RUNNABLE. Low CPU with many RUNNABLE threads in I/O frames points to slow or hung downstream calls.',
      },
    ],
    modelAnswer:
      'Low CPU with no responses tells me threads are waiting rather than working, so the job is to find out what they wait for, and that needs evidence from inside the stall. First I would capture several thread dumps a few seconds apart with jcmd, together with connection-pool and executor metrics and the GC log, before anything restarts the pod.\n\nThen I read the dumps by pattern. Lots of threads blocked on one monitor: I find the owner and look at what it is doing, often a remote call under a lock. A reported Java-level deadlock would not recover by itself, so it is unlikely given the symptoms. Request threads waiting in the Hikari borrow method mean pool exhaustion, and then the question is what the thirty connection holders are doing. Threads waiting on futures while the executor\'s own threads wait too is starvation inside a pool, which the deadlock detector does not catch. Threads that are runnable in socket reads are calls without read timeouts. And a long GC pause in the log would rule out concurrency entirely. Comparing dumps tells me whether it is a true hang or slow progress, and a JFR recording quantifies monitor, park and socket waits.\n\nFor next time I would add an automatic thread dump when the health check fails, continuous JFR, pool wait-time metrics, timeouts on every acquisition and call, and a more lenient liveness probe so we stop destroying the evidence.',
    followUps: [
      {
        prompt: 'The dumps show 180 request threads in `TIMED_WAITING` inside the connection pool, and all 30 connection holders `RUNNABLE` in a socket read from a partner HTTP API. What happened, and what do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'Requests hold a database connection, and probably an open transaction, across a slow partner call',
          'The partner slowed down, the 30 connections stayed checked out, and every other request queued for a connection',
          'Move the remote call outside the transaction and connection scope',
          'Set connect and read timeouts on the HTTP client, and a sensible connection-acquisition timeout on the pool',
          'Consider a bulkhead for the partner so its slowness cannot occupy shared resources',
        ],
        modelAnswer:
          'The requests are holding database connections while they wait for the partner. Most likely a transactional method makes the HTTP call in the middle, so when the partner slowed down, all thirty connections stayed checked out waiting on sockets, and the other hundred and eighty requests queued for a connection. The database itself is probably idle. I would restructure so the remote call happens outside the transaction, put connect and read timeouts on the HTTP client, keep the pool\'s acquisition timeout short so overload fails fast, and give the partner its own bulkhead. Raising the pool to a hundred connections would only move the queue.',
      },
      {
        prompt: 'The service is moved to virtual threads. Which parts of your diagnostic approach change?',
        difficulty: 'expert',
        keyPoints: [
          'jcmd Thread.print shows platform threads only; use jcmd <pid> Thread.dump_to_file -format=json (or plain text) to include virtual threads',
          'There may be hundreds of thousands of threads, so dumps must be analysed with tooling, grouped by stack',
          'Thread-pool saturation metrics lose meaning; semaphore waits, connection-pool pending counts and in-flight gauges replace them',
          'On JDK 21 to 23, check jdk.VirtualThreadPinned events for synchronized blocks around blocking calls; JDK 24 removed that cause',
          'A ceiling of throughput at the number of carriers with idle CPU suggests pinning',
        ],
        modelAnswer:
          'Mostly the tooling. The classic thread print only shows platform threads, so I would use jcmd with Thread.dump_to_file, which writes all virtual threads, in JSON if I want to process it. There can be a huge number of them, so I group by stack rather than reading. Pool-based signals change too: there is no busy-thread count any more, so I rely on connection-pool pending counts, semaphore wait times and in-flight gauges. And on JDK 21 to 23 I add pinning to the hypotheses, checking the virtual-thread-pinned events in JFR, because a synchronized block around I/O can cap the service at the number of carriers while the CPU sits idle. On JDK 24 and later that particular cause is gone.',
      },
      {
        prompt: 'How would you make the system capture the right evidence automatically, without hurting availability?',
        difficulty: 'expert',
        keyPoints: [
          'Continuous JFR with a bounded ring buffer and a dump on demand or on exit',
          'A watchdog or the failing health check triggers a thread dump and a JFR dump before the restart',
          'Store artefacts outside the pod (volume or upload) so they survive the restart',
          'Separate liveness from readiness: readiness removes the instance from traffic, liveness restarts only after a longer grace period',
          'Rate-limit dumps so a flapping instance does not spend its time dumping',
        ],
        modelAnswer:
          'I would run JFR continuously with a size- or age-limited ring buffer, which costs very little. Then I attach evidence capture to the failure signal: when readiness fails for, say, thirty seconds, a small watchdog takes a thread dump and dumps the JFR buffer to a volume or uploads it, before the liveness probe is allowed to restart the pod. Liveness gets a longer grace period than readiness, so traffic is shed first and the process is only killed if it does not recover. I would rate-limit the capture so a flapping instance does not spend all its time writing dumps. The result is that the next stall comes with dumps and a recording from the exact minute it happened.',
      },
    ],
    prerequisites: ['Thread states', 'Reading a thread dump', 'Connection pooling', 'Deadlock'],
    versions: [
      { tech: 'Java', range: '21+', note: 'jcmd Thread.dump_to_file lists virtual threads; traditional dumps from jstack and jcmd Thread.print do not (JEP 444).' },
      { tech: 'Java', range: '24+', note: 'JEP 491 removes pinning caused by synchronized, mentioned in a follow-up.' },
    ],
    references: [
      { title: 'The jcmd Command (Java SE 21 tool reference)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html', kind: 'official' },
      { title: 'The jstack Command (Java SE 21 tool reference)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jstack.html', kind: 'official' },
      { title: 'JEP 444: Virtual Threads (section "Observing virtual threads")', url: 'https://openjdk.org/jeps/444', kind: 'spec' },
      { title: 'JEP 491: Synchronize Virtual Threads without Pinning', url: 'https://openjdk.org/jeps/491', kind: 'spec' },
      { title: 'Kubernetes: Liveness, Readiness and Startup Probes', url: 'https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/', kind: 'official' },
      {
        title: 'ThreadMXBean (Java SE 21 API): findDeadlockedThreads',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'claims', 'references', 'versions'],
      fingerprint: '48062341960a7a3e',
      limitations: 'Thread-dump and JFR facts were checked against docs and by running JDK 21.0.5. Hikari pool facts come from its source. The diagnostic strategy and the probe design are judgement.',
    },
  },
])
