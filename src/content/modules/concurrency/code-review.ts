import { code, defineQuestions } from '@/content/define'

export default [
  ...defineQuestions('concurrency', 'locks-atomics', [
  {
    id: 'concurrency-locks-040',
    tags: ['code-review', 'check-then-act', 'volatile', 'reentrant-lock', 'concurrent-hash-map'],
    difficulty: 'advanced',
    format: 'concurrency-issue',
    interaction: 'line-select',
    title: 'Review: shared profile cache with statistics',
    prompt:
      'A pull request adds an in-memory profile cache that is shared by all request threads of a Java 21 service. `ProfileLoader.load` reads from a database, can be slow, and can throw an unchecked exception. `reloadAll` is called by a scheduler thread while requests keep calling `get`.\n\nSelect every line that contains a concurrency defect that must be fixed before merge.',
    snippet: {
      language: 'java',
      code: code`
        public class ProfileCache {

            private final Map<String, Profile> cache = new ConcurrentHashMap<>();
            private final ReentrantLock reloadLock = new ReentrantLock();
            private final ProfileLoader loader;
            private volatile long lookups;

            public ProfileCache(ProfileLoader loader) {
                this.loader = loader;
            }

            public Profile get(String userId) {
                lookups++;
                if (!cache.containsKey(userId)) cache.put(userId, loader.load(userId));
                return cache.get(userId);
            }

            public void reloadAll() {
                reloadLock.lock();
                for (String userId : cache.keySet()) {
                    cache.put(userId, loader.load(userId));
                }
                reloadLock.unlock();
            }

            public long lookupCount() {
                return lookups;
            }

            public int size() {
                return cache.size();
            }
        }
      `,
    },
    answer: [13, 14, 23],
    lineNotes: {
      '3': '`ConcurrentHashMap` is the right container for concurrent access. The defect is how `get` uses it with two separate calls.',
      '15': 'Nothing in this class removes entries, so the key put or already present on the previous line is still there; the read is safe.',
      '20': 'Iterating a `ConcurrentHashMap` while putting into it is allowed: iterators are weakly consistent and never throw `ConcurrentModificationException`.',
      '27': 'A volatile read is enough for visibility of a counter that is only read for reporting. The problem is the write on line 13.',
    },
    explanation:
      'There are three defects.\n\n**1. Non-atomic increment on a `volatile` (line 13).** `lookups++` is a read, an add and a write. `volatile` gives visibility, not atomicity, so concurrent threads overwrite each other and increments are lost; the counter under-reports under load. Fix: `LongAdder` (best for write-heavy counters) or `AtomicLong`.\n\n**2. Check-then-act on a concurrent map (line 14).** `containsKey` followed by `put` is two independent operations. Two threads can both see the key missing and both call the slow `loader.load`, duplicating database work (a stampede on a cold key), and the later `put` overwrites the earlier one. Each call is thread-safe, the sequence is not. Fix: `cache.computeIfAbsent(userId, loader::load)`, which is atomic per key and runs the loader once.\n\n**3. `unlock` outside `finally` (line 23).** `loader.load` can throw. The exception skips `unlock`, the lock stays held forever by that thread, and every later `reloadAll` blocks permanently. Fix: acquire the lock, then `try { ... } finally { reloadLock.unlock(); }`.\n\nCorrected code:\n\n```java\nprivate final LongAdder lookups = new LongAdder();\n\npublic Profile get(String userId) {\n    lookups.increment();\n    return cache.computeIfAbsent(userId, loader::load);\n}\n\npublic void reloadAll() {\n    reloadLock.lock();\n    try {\n        for (String userId : cache.keySet()) {\n            cache.put(userId, loader.load(userId));\n        }\n    } finally {\n        reloadLock.unlock();\n    }\n}\n```\n\nThe mapping function of `computeIfAbsent` must be short and must not modify the map; a slow loader holds a bin lock, so for very slow loads a `CompletableFuture` value is the usual refinement.',
    productionImplications:
      'Lost updates on counters show up as metrics that do not add up. Check-then-act races on caches show up as duplicate database queries during traffic spikes and occasional stale overwrites. A lock that is not released on an exception shows up as a scheduler that silently stops working while the service looks healthy. Review every `lock()` for a matching `finally`, and prefer the atomic compound methods of `ConcurrentMap`.',
    misconceptions: [
      {
        claim: '`volatile` makes `x++` thread-safe.',
        correction:
          '`volatile` guarantees visibility and ordering of single reads and writes. `x++` is a compound read-modify-write and needs an atomic class or a lock.',
      },
      {
        claim: 'A `ConcurrentHashMap` makes code that uses it thread-safe.',
        correction:
          'Individual operations are atomic. A sequence such as `containsKey` then `put` is not, unless you use one of the atomic compound operations such as `computeIfAbsent`, `merge` or `putIfAbsent`.',
      },
    ],
    modelAnswer:
      'Three defects. `lookups++` on a volatile long is not atomic, so increments are lost; I would use a `LongAdder`. The `containsKey` then `put` is check-then-act: two threads can both load the same key, which wastes database calls and overwrites; `computeIfAbsent` does it atomically. And `reloadLock.unlock()` is not in a `finally`, so if the loader throws the lock is never released and later reloads block forever. The `ConcurrentHashMap` and iterating its key set while putting are fine.',
    followUps: [
      {
        prompt: '`loader.load` takes two seconds. What is the problem with doing it inside `computeIfAbsent`, and what do you do instead?',
        difficulty: 'expert',
        keyPoints: [
          'The mapping function runs while holding a lock on the hash bin, so other keys in the same bin are blocked and the function must not update the map',
          'Store a `CompletableFuture<Profile>` (or `Future`) as the value: `computeIfAbsent` is quick, the load runs outside the bin lock, and waiters share one in-flight load',
          'Remove the entry if the future fails so failures are not cached forever',
        ],
      },
    ],
    prerequisites: ['Java memory model', 'ConcurrentHashMap', 'ReentrantLock'],
    versions: [{ tech: 'Java', range: '17 to 25' }],
    references: [
      {
        title: 'Java SE 21 API: ConcurrentHashMap',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: ReentrantLock',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: LongAdder',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/LongAdder.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 240,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
  ...defineQuestions('concurrency', 'executors-async', [
  {
    id: 'concurrency-executors-040',
    tags: ['code-review', 'executor-leak', 'future-get-timeout', 'interrupt-handling'],
    difficulty: 'advanced',
    format: 'concurrency-issue',
    interaction: 'line-select',
    title: 'Review: price aggregator that fans out to suppliers',
    prompt:
      'A pull request adds a service that asks every supplier client for a price in parallel and returns whatever answers (Java 21, Spring Boot 3). `lookup` is called from a servlet thread for each customer request, around 200 times per second. Supplier calls normally take 50 ms but can hang for minutes when a supplier is unhealthy. `PriceClient.fetch` is blocking and has no timeout of its own.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'java',
      code: code`
        @Service
        public class PriceAggregator {

            private static final Logger log = LoggerFactory.getLogger(PriceAggregator.class);

            private final List<PriceClient> clients;

            public PriceAggregator(List<PriceClient> clients) {
                this.clients = clients;
            }

            public List<Price> lookup(String sku) {
                ExecutorService pool = Executors.newFixedThreadPool(clients.size());
                List<Future<Price>> futures = new ArrayList<>();
                for (PriceClient client : clients) {
                    futures.add(pool.submit(() -> client.fetch(sku)));
                }
                List<Price> prices = new ArrayList<>();
                for (Future<Price> future : futures) {
                    try {
                        prices.add(future.get());
                    } catch (ExecutionException e) {
                        log.warn("Price client failed for {}", sku, e.getCause());
                    } catch (InterruptedException ignored) { }
                }
                return prices;
            }

            public Optional<Price> cheapest(String sku) {
                return lookup(sku).stream().min(Comparator.comparing(Price::amount));
            }
        }
      `,
    },
    answer: [13, 21, 24],
    lineNotes: {
      '16': 'Submitting each fetch as its own task is the intended fan-out. The lambda captures `sku`, which is effectively final.',
      '22': 'Logging the cause and continuing with the other suppliers is the intended partial-result behaviour, and the cause is kept in the log.',
      '30': 'Reusing `lookup` and taking the minimum by amount is correct; an empty result gives an empty `Optional`.',
    },
    explanation:
      'There are three defects.\n\n**1. An executor created per call and never shut down (line 13).** Every `lookup` creates a new fixed pool. The core threads of a `ThreadPoolExecutor` never time out by default, and the pool is never shut down, so each call leaks `clients.size()` threads that live until the JVM exits. At 200 calls per second the process runs out of native threads or memory within minutes. If the list is empty, `newFixedThreadPool(0)` also throws `IllegalArgumentException`. Fix: create one shared, bounded executor as a bean (and shut it down with the application), or use virtual threads with a structured scope.\n\n**2. `future.get()` without a timeout (line 21).** A hung supplier blocks the servlet thread forever, and because all suppliers are awaited in sequence one bad supplier stalls the whole request. Fix: a per-request deadline, `future.get(remaining, TimeUnit.MILLISECONDS)`, and `future.cancel(true)` on timeout; the underlying client also needs its own timeout, otherwise cancelled tasks keep a thread busy.\n\n**3. Swallowed interrupt (line 24).** Catching `InterruptedException` and ignoring it clears the interrupt flag, so the thread no longer reacts to shutdown or cancellation and the loop keeps waiting. Fix: restore the flag with `Thread.currentThread().interrupt()` and stop waiting, cancelling the outstanding futures.\n\nCorrected code (shared executor injected as `executor`):\n\n```java\nlong deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);\nfor (Future<Price> future : futures) {\n    try {\n        long left = Math.max(0, deadline - System.nanoTime());\n        prices.add(future.get(left, TimeUnit.NANOSECONDS));\n    } catch (ExecutionException e) {\n        log.warn("Price client failed for {}", sku, e.getCause());\n    } catch (TimeoutException e) {\n        future.cancel(true);\n    } catch (InterruptedException e) {\n        Thread.currentThread().interrupt();\n        futures.forEach(f -> f.cancel(true));\n        break;\n    }\n}\n```',
    productionImplications:
      'Thread leaks grow slowly and then kill the process, usually with `OutOfMemoryError: unable to create native thread`, often hours after the deploy. Missing timeouts on `Future.get` make one slow dependency hold every request thread. Swallowed interrupts make graceful shutdown hang until the orchestrator kills the pod. Monitor live thread counts and executor queue sizes, and give every blocking wait a deadline.',
    misconceptions: [
      {
        claim: 'An `ExecutorService` is garbage collected like any other object once it is unreachable.',
        correction:
          'Live worker threads are GC roots. A pool that is not shut down keeps its core threads, and everything they reference, alive even when the pool object is unreachable.',
      },
      {
        claim: 'Ignoring `InterruptedException` is harmless when the code cannot do anything about it.',
        correction:
          'Swallowing it discards the cancellation signal. Either propagate it or restore the interrupt flag so callers up the stack can react.',
      },
    ],
    modelAnswer:
      'Three defects. A new fixed thread pool is created on every call and never shut down, so each request leaks threads and the process eventually cannot create more; I would use one shared bounded executor or virtual threads. `future.get()` has no timeout, so a hung supplier blocks the request thread forever; I would use a shared deadline and cancel on timeout. And the empty `InterruptedException` catch clears the interrupt status and keeps waiting; I would restore the flag and stop. The partial-result handling of `ExecutionException` is fine.',
    followUps: [
      {
        prompt: 'You use `CompletableFuture.supplyAsync(..)` without an executor argument to avoid creating a pool. Why is that unsafe for these blocking supplier calls?',
        difficulty: 'advanced',
        keyPoints: [
          'It runs on the common `ForkJoinPool`, which is sized to the CPU count and shared by the whole JVM, including parallel streams',
          'A few hanging blocking calls can occupy all of its workers and stall unrelated work',
          'Pass a dedicated executor for blocking I/O, or use virtual threads',
        ],
      },
    ],
    prerequisites: ['ExecutorService lifecycle', 'Future.get', 'Thread interruption'],
    versions: [{ tech: 'Java', range: '17 to 25' }],
    references: [
      {
        title: 'Java SE 21 API: ExecutorService',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: Future',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Future.html',
        kind: 'official',
      },
      {
        title: 'Java Concurrency in Practice',
        kind: 'book',
        locator: 'Chapter 7 Cancellation and Shutdown; Chapter 8 Applying Thread Pools',
      },
    ],
    estimatedSeconds: 240,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
]
