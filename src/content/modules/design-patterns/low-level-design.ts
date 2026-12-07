import { code, defineQuestions } from '@/content/define'

/** Wraps a code sketch in a fenced block inside a Markdown string. */
const java = (body: string): string => '\n\n```java\n' + body + '\n```\n\n'


const creationalStructural = defineQuestions('design-patterns', 'creational-structural', [
  {
    id: 'patterns-creational-010',
    tags: ['low-level-design', 'decorator', 'resilience', 'circuit-breaker', 'retry', 'timeout'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Retry, circuit breaker and timeout around one client',
    prompt:
      'A service calls a downstream `InventoryClient` (a synchronous Java interface with three methods) over HTTP. The calls sometimes hang and sometimes fail with transient errors, and an outage downstream has twice exhausted the caller\'s thread pool. You are asked to build a small in-house resilience library, not to adopt one, with these requirements:\n\n- a per-call timeout, bounded retries with backoff for transient failures only, and a circuit breaker that stops calls to an unhealthy dependency;\n- the policies must be composable and reusable across clients, and configurable per client;\n- the business code must not change when a policy is added or removed;\n- the time-dependent parts must be testable without sleeping.\n\nDesign the classes for the library. Cover the main types and their responsibilities, the key signatures, the order in which the policies are composed and why, how the design behaves under concurrent callers and under failure, and what you would change if the client became asynchronous (`CompletableFuture`).',
    rubric: [
      { id: 'decorators', text: 'Models each policy as a wrapper with one responsibility around a common call abstraction, so policies compose and the business code depends only on the client interface', weight: 3, level: 'must' },
      { id: 'order', text: 'Chooses and justifies the order, for example retry outside the breaker and timeout innermost, so that every attempt is timed and counted by the breaker, and explains the effect of reversing it', weight: 3, level: 'must' },
      { id: 'retry-safety', text: 'Retries only transient failures and idempotent operations, with capped exponential backoff and jitter and a bounded total budget', weight: 2, level: 'must' },
      { id: 'breaker-state', text: 'Implements the breaker as a small state machine (closed, open, half-open) with an atomic transition and a limited number of trial calls, and treats rejection by an open breaker as a non-retryable result', weight: 3, level: 'senior' },
      { id: 'concurrency', text: 'Keeps the breaker state thread-safe and lock-free on the hot path, and notes that a timeout needs a way to cancel or abandon the underlying call', weight: 2, level: 'senior' },
      { id: 'testability', text: 'Injects a clock and the sleeper or scheduler so that open-to-half-open and backoff behaviour are tested without real time', weight: 2, level: 'senior' },
      { id: 'proxy-boundary', text: 'Explains how the decorators attach to a typed client (a hand-written wrapper or a dynamic proxy), and the cost of each', weight: 1, level: 'senior' },
      { id: 'async', text: 'Describes what changes for a `CompletableFuture` client: timeouts become scheduled completions, retries must not block threads, and the bulkhead and cancellation semantics are different', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Retries every exception, including non-idempotent writes and validation errors',
      'Orders the policies arbitrarily, for example wrapping the retry loop in the breaker so that a call that succeeds on its third attempt hides two failures from it, without reasoning about the choice',
      'Uses `Thread.sleep` and `System.currentTimeMillis()` directly in the policies, so they can only be tested slowly',
      'Guards the breaker state with a `synchronized` block around the remote call itself',
      'Lets every retry run with the full original timeout and no overall deadline',
    ],
    explanation:
      'The structure is the Decorator pattern in its most justified use: several independent behaviours added around the same operation, composed in different combinations per client, without the client knowing. The judgement is in the details.\n\n- **What is wrapped.** A policy needs the operation as a value. A small `Call<T>` functional interface (`T execute() throws Exception`) lets one policy implementation serve every method of every client. The typed client interface is then rebuilt with a thin hand-written wrapper per client or a `java.lang.reflect.Proxy` that routes each method through a policy chain.\n- **Order.** Timeout is the innermost policy so that each attempt is bounded. The circuit breaker sits outside the timeout so that a timeout counts as a failure. Retry is outermost so that each attempt is a separate call through the breaker: once the breaker opens, the next attempt fails fast with a "circuit open" error that retry must not retry. If the breaker wrapped the retry loop instead, one logical call with three failed attempts would count as one failure, and the breaker would open up to three times more slowly while the dependency is being hammered. The opposite order has a case: with the breaker outside the retry loop, the breaker sees one outcome per logical call, which suits a dependency whose individual attempts are expected to fail now and then. Resilience4j\'s documented default aspect order is retry outside circuit breaker, outside time limiter.\n- **Retry rules.** Only failures classified as transient, only for operations that are safe to repeat, with exponential backoff, jitter and a total deadline. Without jitter, many callers retry in step and keep the dependency overloaded. A breaker is a choice, not a given: the AWS Builders\' Library article on retries notes that breakers add modal behaviour that is hard to test, and prefers to limit retries locally with a token bucket.\n- **Breaker state.** The state machine is a handful of fields. Transitions must be atomic (a compare-and-set on an immutable state object) and the hot path must not take a lock held during the remote call. Half-open admits a small number of trial calls.\n- **Time.** Policies take a clock and a sleeper (or a scheduler). Tests advance a fake clock past the open duration and assert the half-open transition, with no sleeping.\n\nThe design stays small on purpose. A bulkhead (a bound on concurrent calls, which is what protects the thread pool) is a fourth decorator of the same shape and is added when the incident analysis calls for it.',
    productionImplications:
      'The outage that exhausted the thread pool is not solved by the retry and breaker alone: while the breaker is closed, hung calls still occupy threads until the timeout, so the timeout value and a concurrency bound (bulkhead) determine the blast radius. Retries multiply load on a struggling dependency, so retry budgets and jitter matter, and the breaker must expose its state as metrics and logs because an open breaker is an incident signal. Retrying a non-idempotent call without an idempotency key can duplicate a side effect. Tune the failure classification carefully: counting 4xx validation errors as breaker failures opens the circuit for the wrong reason.',
    misconceptions: [
      {
        claim: 'The order of retry, circuit breaker and timeout does not matter as long as all three are present.',
        correction:
          'The order changes behaviour. Timeout inside the breaker means timeouts are counted as failures; retry outside the breaker means each attempt is counted and an open breaker stops further attempts. Reversing them hides failures from the breaker or lets retries ignore it.',
      },
      {
        claim: 'A circuit breaker protects the caller\'s threads from a slow dependency.',
        correction:
          'It stops new calls after enough failures have been observed. Until then every slow call holds a thread for the full timeout. A short timeout and a bulkhead limit the damage before the breaker opens.',
      },
      {
        claim: 'Retries are free, because a failed call that succeeds the second time is a better result.',
        correction:
          'Retries add load exactly when the dependency is weakest and can repeat side effects. They need idempotent operations, backoff with jitter, and a budget.',
      },
    ],
    modelAnswer:
      'I would make each policy a decorator around a tiny functional abstraction, `Call<T>`, so one implementation serves every client method, and keep the business code on the plain client interface.\n\nThe composition order is deliberate: timeout innermost so each attempt is bounded, circuit breaker around that so timeouts count as failures, and retry outermost so every attempt goes through the breaker and an open breaker ends the retries immediately. Retry only classifies transient failures, only for idempotent operations, with capped exponential backoff, jitter and an overall deadline.\n\nThe breaker holds an immutable state object in an `AtomicReference` and moves it with compare-and-set, so there is no lock on the hot path and half-open lets a limited number of trial calls through (one in the sketch). Clock and sleeper are injected, so tests move a fake clock instead of sleeping. The listing is a sketch of the breaker and of the composition; it compiled with small stubs for `Retry`, `Backoff`, `Timeout`, `ResilientProxy` and `CircuitOpenException`, which are not shown.' +
      java(code`
        @FunctionalInterface
        public interface Call<T> { T execute() throws Exception; }

        public interface Policy {
            <T> T execute(Call<T> call) throws Exception;

            default Policy andThen(Policy inner) {            // this is the outer policy
                return new Policy() {
                    public <T> T execute(Call<T> c) throws Exception {
                        return Policy.this.execute(() -> inner.execute(c));
                    }
                };
            }
        }

        public final class CircuitBreaker implements Policy {
            private sealed interface State permits Closed, Open, HalfOpen {}
            private record Closed(int consecutiveFailures) implements State {}
            private record Open(long reopenAtNanos) implements State {}
            private record HalfOpen() implements State {}

            private final AtomicReference<State> state = new AtomicReference<>(new Closed(0));
            private final int failureThreshold;
            private final long openNanos;
            private final LongSupplier nanoClock;               // injected, fake in tests

            public CircuitBreaker(int failureThreshold, Duration open, LongSupplier nanoClock) {
                this.failureThreshold = failureThreshold;
                this.openNanos = open.toNanos();
                this.nanoClock = nanoClock;
            }

            public <T> T execute(Call<T> call) throws Exception {
                admit();
                try {
                    T result = call.execute();
                    recordSuccess();
                    return result;
                } catch (Exception e) {
                    recordFailure();                            // sketch: counts every exception
                    throw e;
                }
            }

            private void admit() {
                State s = state.get();
                if (s instanceof Open o) {
                    if (nanoClock.getAsLong() - o.reopenAtNanos() < 0
                            || !state.compareAndSet(s, new HalfOpen())) {
                        throw new CircuitOpenException();       // not retryable
                    }
                } else if (s instanceof HalfOpen) {
                    throw new CircuitOpenException();           // sketch: one trial call at a time
                }
            }

            private void recordSuccess() {
                // A late success from a call started before the breaker opened must not close it.
                state.updateAndGet(s -> s instanceof Open ? s : new Closed(0));
            }

            private void recordFailure() {
                state.updateAndGet(s -> {
                    if (s instanceof Open) return s;            // late failure: keep the existing deadline
                    if (s instanceof Closed c && c.consecutiveFailures() + 1 < failureThreshold) {
                        return new Closed(c.consecutiveFailures() + 1);
                    }
                    return new Open(nanoClock.getAsLong() + openNanos);
                });
            }
        }

        // Composition per client, outermost first.
        Policy policy = Retry.transientOnly(3, Backoff.exponentialWithJitter(), deadline)
                .andThen(breaker)
                .andThen(Timeout.of(Duration.ofMillis(800), executor));
        InventoryClient resilient = ResilientProxy.wrap(InventoryClient.class, rawClient, policy);
      `) +
      'The trade-off is a small library I must now own. For production I would first check whether Resilience4j or the platform already provides this. If the client becomes asynchronous, the timeout becomes a scheduled completion, retry schedules the next attempt instead of blocking, and the bulkhead becomes a permit counter released in the completion callback.',
    followUps: [
      {
        prompt: 'Why can the retry policy not simply catch the circuit-open exception and try again after a backoff?',
        difficulty: 'advanced',
        keyPoints: [
          'An open breaker means the dependency is considered unhealthy; retrying defeats fail-fast and adds delay',
          'Classify the circuit-open error as non-retryable, or let the caller fall back immediately',
          'Retry only transient, dependency-originated failures, not local protective rejections',
          'The retry deadline must still be bounded so a half-open probe does not extend latency indefinitely',
        ],
        modelAnswer:
          'The breaker rejecting a call is the library telling us to stop, so retrying it with a backoff just turns a fast failure into a slow one and delays any fallback. I classify the circuit-open exception as non-retryable and let it propagate, and retry only handles failures that came from the dependency itself and that are known to be transient. The overall deadline still applies, so even a long run of half-open probes cannot extend the caller\'s latency without bound.',
      },
      {
        prompt: 'The same dependency is called from 200 service instances and the breaker is per instance. What goes wrong, and what are your options?',
        difficulty: 'expert',
        keyPoints: [
          'Per-instance breakers react independently, so a partial outage is detected at different times and half-open probes from 200 instances can themselves overload the dependency',
          'Sharing breaker state across instances needs a store and adds a new dependency and latency, which is usually not worth it',
          'Prefer jittered open durations, small probe counts, adaptive concurrency limits and server-side load shedding',
          'Use the dependency\'s own signals (429, 503 with Retry-After) as inputs',
        ],
        modelAnswer:
          'Each instance learns about the outage on its own, and when they all go half-open at about the same moment the probes become a small thundering herd against a dependency that is trying to recover. I would not share breaker state through a store: it adds a dependency that has to be more reliable than the thing it protects. Instead I jitter the open duration, keep the number of trial calls per instance small, honour `Retry-After` and 429 or 503 responses as inputs, and add an adaptive concurrency limit so each instance backs off proportionally. Load shedding on the server side is the real protection; the client side only behaves politely.',
      },
    ],
    prerequisites: ['Decorator pattern', 'Idempotency of operations', 'AtomicReference and compare-and-set', 'Exponential backoff with jitter'],
    versions: [],
    references: [
      { title: 'Resilience4j: CircuitBreaker (states, recorded exceptions)', url: 'https://resilience4j.readme.io/docs/circuitbreaker', kind: 'official' },
      { title: 'Resilience4j: Getting started, Spring Boot (aspect order)', url: 'https://resilience4j.readme.io/docs/getting-started-3', kind: 'official', locator: 'Aspect order' },
      { title: 'AWS Builders Library: Timeouts, retries and backoff with jitter', url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/', kind: 'article' },
      { title: 'Release It! 2nd edition (Nygard)', kind: 'book', locator: 'Chapter 5, Stability Patterns: Circuit Breaker, Timeouts, Bulkheads' },
    ],
    estimatedSeconds: 1800,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: '6eb49414904ec58a' },
  },
  {
    id: 'patterns-creational-011',
    tags: ['low-level-design', 'cache', 'ttl', 'eviction', 'strategy', 'thundering-herd'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'Designing an in-memory cache with expiry and a size bound',
    prompt:
      'Design the classes of a small in-process cache library for a Java service with these requirements:\n\n- entries expire a fixed time after being written (TTL), and the cache holds at most N entries;\n- when full, an entry is evicted according to a policy; the first policy is least recently used, and the team expects to try others;\n- a miss is filled by a caller-supplied loader (for example a database read);\n- many threads read concurrently, and a popular key that has just expired must not cause hundreds of simultaneous loads;\n- expiry must be testable without waiting.\n\nDescribe the main types and what each owns, the key method signatures, how you make it thread-safe and how you prevent duplicate loads, what happens when the loader fails, and what you would change if the requirement became "refresh entries in the background before they expire".',
    rubric: [
      { id: 'responsibilities', text: 'Separates storage and lookup, expiry, eviction ordering and loading into distinct responsibilities, and says which type owns the state', weight: 3, level: 'must' },
      { id: 'eviction-strategy', text: 'Makes eviction policy an interface with a small contract (access, insert, remove, choose victim) and says why that is the one extension point that is actually needed', weight: 2, level: 'must' },
      { id: 'clock', text: 'Injects a time source and uses a monotonic clock for expiry', weight: 2, level: 'must' },
      { id: 'herd', text: 'Coalesces concurrent loads of the same key (one in-flight load shared by waiters) and does not run the loader while holding a global lock', weight: 3, level: 'senior' },
      { id: 'failure', text: 'Defines loader failure behaviour: the failure is propagated to waiters, nothing is cached (or a short negative entry by explicit choice), and the in-flight record is always cleared', weight: 2, level: 'senior' },
      { id: 'thread-safety', text: 'Explains the locking approach and its limits, for example a single lock for policy bookkeeping versus striping or buffering, and what a read costs', weight: 2, level: 'senior' },
      { id: 'build-vs-buy', text: 'Recognises that a mature library such as Caffeine already solves this, and states when writing one is justified', weight: 1, level: 'staff' },
      { id: 'refresh', text: 'Describes refresh-ahead: serve the stale value while one background load runs, bound staleness, and avoid synchronised refresh storms', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Holds one lock while the loader runs, so every key waits for any slow load',
      'Uses `System.currentTimeMillis()` for expiry and tests with `Thread.sleep`',
      'Removes expired entries only on a timer thread and never checks expiry on read',
      'Caches a loader exception permanently, or leaves the in-flight entry behind after a failure',
      'Builds a class hierarchy of cache types for each combination of TTL and eviction policy',
    ],
    explanation:
      'A cache looks simple and hides three separate concerns that should not be tangled.\n\n- **Lookup and storage** is a map from key to an entry that carries the value and an expiry instant. Checking expiry on read is what makes the TTL correct; a background sweeper only reclaims memory.\n- **Eviction ordering** is the part that varies. A policy object that is told about accesses, inserts and removals, and picks a victim when the bound is exceeded, is a real Strategy: the cache does not care whether it is LRU, FIFO or a frequency-based policy. Everything else in the cache is better kept concrete.\n- **Loading** needs the single-flight rule: when a key is missing, the first thread registers a `CompletableFuture` for that key and runs the loader; later threads for the same key wait on the same future. The loader must run outside any lock that other keys need. The in-flight record is removed in a `finally`, so a failure does not strand waiters or poison the key.\n\nTime is injected through a clock so that tests advance time directly. A monotonic source (`System.nanoTime`) is the right base for expiry because wall-clock time can jump.\n\nThe simplest correct locking is one lock around the map and the policy bookkeeping, with the loader outside it. That serialises reads on the hot path, which is acceptable for modest read rates and is the point where a production design moves to buffered access recording, as Caffeine does with striped, lossy read buffers that are drained in batches. Refresh-ahead changes the model: an entry past a soft deadline is still served, and exactly one background load is started for it, which reuses the same single-flight mechanism.',
    productionImplications:
      'The most common production failure is not wrong eviction but the stampede: a hot key expires, hundreds of requests hit the database together, and the database slows, which makes loads slower and the stampede longer. Single-flight loading and jittered TTLs address this. Unbounded loader latency also matters: set a timeout on the loader, or waiters pile up. Monitor hit rate, load time, eviction count and the age of served entries; a hit-rate collapse after a deploy usually means a changed key function. Remember that an in-process cache is per instance, so instances can serve different values for up to a TTL.',
    misconceptions: [
      {
        claim: 'Using `ConcurrentHashMap.computeIfAbsent` with the loader inside makes the cache safe and efficient.',
        correction:
          'It does coalesce loads for one key, but the loader runs inside the map operation. The Javadoc warns that other updates to the map may be blocked meanwhile, so the computation should be short, and that it must not modify the map (a detected recursive update throws `IllegalStateException`). A future-per-key keeps the loader outside the map operation.',
      },
      {
        claim: 'A scheduled cleaner thread that deletes expired entries is enough to make expiry correct.',
        correction:
          'Between sweeps expired entries would still be served. Expiry must be checked on read; the sweeper only frees memory.',
      },
    ],
    modelAnswer:
      'I would keep the cache class concrete and make only the eviction policy pluggable, because that is what the team will actually vary. The cache owns a map of entries with an expiry instant, a clock, the policy and the single-flight table.\n\nOn `get`, it checks the entry and its expiry under a short lock and returns a hit. On a miss it registers a future for the key; the first thread runs the loader outside the lock, the rest wait on that future. On failure, the exception goes to everyone waiting, nothing is stored, and the in-flight entry is removed in a `finally`.' +
      java(code`
        public interface EvictionPolicy<K> {
            void onInsert(K key);
            void onAccess(K key);
            void onRemove(K key);
            Optional<K> victim();               // key to evict when over capacity
        }

        public final class TtlCache<K, V> {
            private record Entry<V>(V value, long expiresAtNanos) {}

            private final Map<K, Entry<V>> entries = new HashMap<>();
            private final ConcurrentMap<K, CompletableFuture<V>> inFlight = new ConcurrentHashMap<>();
            private final ReentrantLock lock = new ReentrantLock();   // guards entries and policy
            private final int maxSize;
            private final long ttlNanos;
            private final LongSupplier nanoClock;
            private final EvictionPolicy<K> policy;

            public TtlCache(int maxSize, Duration ttl, LongSupplier nanoClock, EvictionPolicy<K> policy) {
                this.maxSize = maxSize;
                this.ttlNanos = ttl.toNanos();
                this.nanoClock = nanoClock;
                this.policy = policy;
            }

            public V get(K key, Function<K, V> loader) {
                V cached = lookup(key);
                if (cached != null) return cached;

                CompletableFuture<V> mine = new CompletableFuture<>();
                CompletableFuture<V> existing = inFlight.putIfAbsent(key, mine);
                if (existing != null) return existing.join();      // wait for the one load

                try {
                    V again = lookup(key);                           // a load may have finished just before
                    if (again != null) {
                        mine.complete(again);
                        return again;
                    }
                    V loaded = loader.apply(key);                    // outside the lock
                    store(key, loaded);
                    mine.complete(loaded);
                    return loaded;
                } catch (Throwable t) {
                    mine.completeExceptionally(t);                   // waiters see the failure
                    throw t;
                } finally {
                    inFlight.remove(key, mine);
                }
            }

            private V lookup(K key) {
                lock.lock();
                try {
                    Entry<V> e = entries.get(key);
                    if (e == null) return null;
                    if (nanoClock.getAsLong() - e.expiresAtNanos() >= 0) {
                        entries.remove(key);
                        policy.onRemove(key);
                        return null;
                    }
                    policy.onAccess(key);
                    return e.value();
                } finally {
                    lock.unlock();
                }
            }

            private void store(K key, V value) {
                lock.lock();
                try {
                    entries.put(key, new Entry<>(value, nanoClock.getAsLong() + ttlNanos));
                    policy.onInsert(key);
                    while (entries.size() > maxSize) {
                        K victim = policy.victim().orElseThrow();
                        entries.remove(victim);
                        policy.onRemove(victim);
                    }
                } finally {
                    lock.unlock();
                }
            }
        }
      `) +
      'A second thread can miss just after the first finished and removed its future; the re-check after registering closes that window, so a second load is rare. Waiters receive a `CompletionException` that wraps the loader\'s exception. The listing is a complete class (it compiled with a small LRU policy, a fake clock and a test `main`, none of them shown); it is a sketch of the design, not a replacement for Caffeine. For refresh-ahead I would keep a soft deadline per entry and use the same single-flight table to start one background load, serving the old value meanwhile. And in production I would use Caffeine unless there is a reason not to.',
    followUps: [
      {
        prompt: 'The loader fails for a key that is requested 500 times per second. What should the cache do?',
        difficulty: 'advanced',
        keyPoints: [
          'Without protection each request retries the loader and amplifies the problem',
          'Options: short negative caching of the failure, serving a stale value if one exists, a backoff per key, or a breaker around the loader',
          'Distinguish a "not found" result (cacheable) from an infrastructure error (usually not cached for long)',
          'Make the choice explicit and configurable per cache, and monitor it',
        ],
        modelAnswer:
          'If every request reruns a failing loader, the cache amplifies the outage, so I would add one of two behaviours. If a stale value exists, serve it for a bounded grace period and retry in the background. If not, remember the failure for a short time so that the loader is called at most once per interval per key, with a breaker if the failure is systemic. I would separate "the record does not exist", which can be cached like any value, from "the database is unavailable", which should only be remembered briefly. And I would expose both behaviours as configuration and metrics.',
      },
      {
        prompt: 'Profiling shows the single lock is a bottleneck at 200,000 reads per second. How do you reduce contention without breaking the policy?',
        difficulty: 'expert',
        keyPoints: [
          'Reads that only update recency do not need to be applied immediately: record them in a lossy buffer and replay them in batches',
          'Stripe the map and give each stripe its own bound, or use a concurrent map for lookups and a single drain thread for policy updates',
          'Accept approximate recency, which does not change correctness, only hit rate',
          'Measure before rebuilding; use an existing implementation such as Caffeine if possible',
        ],
        modelAnswer:
          'The policy bookkeeping does not have to be exact on every read. I would let readers hit a concurrent map without the lock and write the access into a small lossy ring buffer, and have one drain step apply the buffered accesses to the policy in a batch under the lock. If a buffer is full, dropping some accesses only slightly degrades the hit rate, never correctness. That is essentially how Caffeine works, so before building it I would measure whether using it directly is the better choice.',
      },
    ],
    prerequisites: ['Strategy pattern', 'CompletableFuture', 'ConcurrentHashMap semantics', 'Monotonic versus wall-clock time'],
    versions: [],
    references: [
      { title: 'Caffeine wiki: Design (read and write buffers, lock amortization)', url: 'https://github.com/ben-manes/caffeine/wiki/Design', kind: 'official' },
      { title: 'Caffeine wiki: Population (atomic Cache.get with a mapping function)', url: 'https://github.com/ben-manes/caffeine/wiki/Population', kind: 'official' },
      { title: 'ConcurrentHashMap (Java SE 21 API): compute and computeIfAbsent', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html', kind: 'official' },
      { title: 'System.nanoTime (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/System.html', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz)', kind: 'book', locator: 'Section 5.6, Building an efficient, scalable result cache' },
    ],
    estimatedSeconds: 1500,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: '651d1e0683e69bd7' },
  },
])

const behavioral = defineQuestions('design-patterns', 'behavioral', [
  {
    id: 'patterns-behavioral-010',
    tags: ['low-level-design', 'rate-limiting', 'strategy', 'token-bucket', 'concurrency', 'clock'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'An in-process rate limiter library with swappable algorithms',
    prompt:
      'Design the classes of an in-process rate limiter library for Java services. Teams will use it to limit requests per API key, per user or per tenant, inside one JVM. Requirements:\n\n- the caller asks `tryAcquire(key)` and learns whether the call is allowed and, if not, how long to wait;\n- the algorithm must be swappable (token bucket first, with fixed or sliding window expected later);\n- state is kept per key, there can be millions of keys over time, and many threads call concurrently;\n- limits are configurable per key class (for example free and paid tiers);\n- tests must not sleep.\n\nDescribe the main types and responsibilities, the key signatures, how per-key state is stored and updated safely, how memory is bounded, and what would change if the limit had to hold across 20 service instances.',
    rubric: [
      { id: 'separation', text: 'Separates the algorithm (pure decision logic), the per-key state store, the configuration lookup, and the clock', weight: 3, level: 'must' },
      { id: 'strategy-justified', text: 'Makes the algorithm a Strategy because fixed and sliding windows are real, named alternatives, and keeps everything else concrete', weight: 2, level: 'must' },
      { id: 'atomic', text: 'Updates per-key state atomically (compute on a concurrent map, CAS on immutable state, or a per-key lock) and avoids a global lock', weight: 3, level: 'must' },
      { id: 'clock', text: 'Injects a monotonic time source and computes refill from elapsed time, so there is no timer thread per key and tests move a fake clock', weight: 2, level: 'senior' },
      { id: 'decision-result', text: 'Returns a decision object (allowed, retry-after, remaining) rather than a boolean, and supports acquiring more than one permit', weight: 2, level: 'senior' },
      { id: 'memory', text: 'Bounds memory by evicting idle keys, and notes that an evicted bucket would refill anyway so eviction after a full refill is safe', weight: 2, level: 'senior' },
      { id: 'distributed', text: 'Explains the distributed variant: a shared store with an atomic script or approximations with local allowances, the cost in latency and failure mode (fail open or closed)', weight: 2, level: 'staff' },
      { id: 'semantics', text: 'Raises burst behaviour, window-edge effects of fixed windows, and what clients are told (429 and Retry-After)', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Starts a scheduler thread per key, or one global thread that refills every bucket',
      'Uses a `synchronized` method on the limiter so all keys serialise',
      'Reads the check and the decrement as two separate steps, allowing a race that admits too many calls',
      'Keeps keys forever, so memory grows with the number of distinct callers',
      'Introduces factories, builders and abstract classes before stating what varies',
    ],
    explanation:
      'The central design decision is the boundary between **algorithm** and **state**. A rate limiting algorithm is a function: given the previous state for a key, the current time and the number of permits requested, it returns a decision and the next state. If the algorithm is written that way (state as an immutable value, no clock access, no map), it is trivial to test, it is a genuine Strategy, and the concurrency lives in one place.\n\nThe limiter class owns the map from key to state and the clock. `ConcurrentHashMap.compute` runs the algorithm step atomically for that key. The Javadoc says other updates to the map may wait while it runs, so the step must be short; because the algorithm step is pure and short, that is fine and different keys still proceed in parallel in practice. A lock-free alternative stores an immutable state in an `AtomicReference` and retries a CAS; it matters only under extreme contention on a single key.\n\n**Token bucket without timers.** Store the token count and the time of the last update. On each call, add `elapsed * rate` tokens, capped at the capacity, then try to take the permits. No background refill is needed. This is also why time must be injected: the algorithm is a pure function of the nanosecond value, so a test passes any value it likes.\n\n**Configuration** is a separate concern: a `LimitPolicy` maps a key (or a key class) to a `Rate`. The limiter asks for it when it creates state.\n\n**Memory.** Idle keys are removed by a periodic sweep or by a size-bounded map. A bucket that has been idle long enough to be full carries no information, so removing it changes nothing.\n\n**Across 20 instances** each local limiter allows the full rate, so the global rate is up to twenty times larger. Options: divide the rate by the instance count (simple, wrong when load is uneven), keep state in a shared store updated atomically (Redis with a Lua script, with a network round trip per call and a decision on whether to fail open or closed), or a hybrid in which instances take batches of permits from the shared store.',
    productionImplications:
      'Rate limiters sit on the hot path of every request, so their cost and failure mode matter. A limiter that throws or blocks becomes an outage; decide explicitly whether a failure of a shared store lets requests through (fail open) or rejects them (fail closed). Return `429` with a `Retry-After` header so well-behaved clients back off instead of retrying immediately. Monitor rejections per tier and key class, and cap the number of tracked keys because an attacker rotating keys can otherwise exhaust memory. Time must be monotonic: using wall-clock time lets a clock adjustment refill or freeze a bucket.',
    misconceptions: [
      {
        claim: 'A token bucket needs a background thread to add tokens at the configured rate.',
        correction:
          'Tokens can be computed lazily from the time elapsed since the last update, which needs no thread and no per-key timer.',
      },
      {
        claim: 'A fixed-window counter limits to exactly N requests in any one-minute period.',
        correction:
          'A client can send N at the end of one window and N at the start of the next, so up to 2N requests fit in a short span. Sliding windows or token buckets avoid that edge effect.',
      },
      {
        claim: 'Putting `synchronized` on `tryAcquire` is the simplest correct design and is good enough.',
        correction:
          'It is correct but serialises all keys. Per-key atomicity gives the same correctness without the contention.',
      },
    ],
    modelAnswer:
      'I would split the library into four things: a pure algorithm, a state store, a configuration lookup and a clock. The algorithm is a Strategy with an immutable state type and one method that takes the current state, the time and the permits, and returns a decision plus the next state. It never reads the clock or touches the map, so it is trivially testable.\n\nThe limiter owns a `ConcurrentHashMap` from key to state and calls the algorithm inside `compute`, which makes the update atomic per key without blocking other keys. Time comes from an injected monotonic nanosecond supplier, and the token bucket refills lazily from elapsed time, so there are no timers.' +
      java(code`
        public record Rate(long permits, Duration per) {}

        public record Decision(boolean allowed, long remaining, Duration retryAfter) {}

        public interface Algorithm<S> {
            S initial(Rate rate, long nowNanos);
            Step<S> step(S state, Rate rate, int permits, long nowNanos);

            record Step<S>(Decision decision, S next) {}
        }

        public final class TokenBucket implements Algorithm<TokenBucket.Bucket> {
            public record Bucket(double tokens, long lastNanos) {}

            public Bucket initial(Rate rate, long now) { return new Bucket(rate.permits(), now); }

            public Step<Bucket> step(Bucket b, Rate rate, int permits, long now) {
                if (permits > rate.permits()) throw new IllegalArgumentException("more than the burst capacity");
                double perNano = (double) rate.permits() / rate.per().toNanos();
                double tokens = Math.min(rate.permits(), b.tokens() + (now - b.lastNanos()) * perNano);
                if (tokens >= permits) {
                    double left = tokens - permits;
                    return new Step<>(new Decision(true, (long) left, Duration.ZERO), new Bucket(left, now));
                }
                long waitNanos = (long) Math.ceil((permits - tokens) / perNano);
                return new Step<>(new Decision(false, (long) tokens, Duration.ofNanos(waitNanos)),
                        new Bucket(tokens, now));
            }
        }

        public interface RateLimiter {
            Decision tryAcquire(String key, int permits);
        }

        public final class KeyedRateLimiter<S> implements RateLimiter {
            private final ConcurrentHashMap<String, S> states = new ConcurrentHashMap<>();
            private final Algorithm<S> algorithm;
            private final Function<String, Rate> rates;        // tier lookup
            private final LongSupplier nanoClock;               // injected

            public KeyedRateLimiter(Algorithm<S> algorithm, Function<String, Rate> rates, LongSupplier nanoClock) {
                this.algorithm = algorithm;
                this.rates = rates;
                this.nanoClock = nanoClock;
            }

            public Decision tryAcquire(String key, int permits) {
                Rate rate = rates.apply(key);
                var result = new AtomicReference<Decision>();
                states.compute(key, (k, current) -> {
                    long now = nanoClock.getAsLong();            // read inside compute: never older than the stored state
                    S s = current != null ? current : algorithm.initial(rate, now);
                    var step = algorithm.step(s, rate, permits, now);
                    result.set(step.decision());
                    return step.next();
                });
                return result.get();
            }
        }
      `) +
      'The listing compiled with a fake clock and a test `main` (not shown); the idle-key sweep is not in it, so it is a sketch of the core. I would bound memory by sweeping keys idle for longer than a full refill, which loses nothing. A per-key `compute` is one reasonable shape; the alternative is an immutable state in an `AtomicReference` per key with a compare-and-set loop, which avoids the bin lock and pays in retries under heavy contention on one key. Before writing the library I would also check whether an existing one or the gateway\'s limiter already fits. For 20 instances, local limiters would allow up to twenty times the rate, so I would use a shared store with an atomic script, or local batches of permits from it, and decide up front whether to fail open or closed when the store is down.',
    followUps: [
      {
        prompt: 'You must add a sliding-window-log limiter that stores timestamps. What does this do to your design, and what is the cost?',
        difficulty: 'advanced',
        keyPoints: [
          'The Strategy interface already allows a different state type; the new state holds a deque of timestamps',
          'Memory per key grows with the limit, so it is expensive for high limits and many keys',
          'Compare with sliding-window counter, which approximates with two counters and constant memory',
          'The `compute` step remains short only if the log is trimmed incrementally',
        ],
        modelAnswer:
          'The generic state parameter means the new algorithm slots in without touching the limiter: its state is a deque of timestamps, trimmed of entries older than the window on each call. The cost is memory proportional to the limit per key, which hurts with high limits and millions of keys. So I would ask whether exactness is really required; a sliding-window counter with two adjacent window counts is an approximation with constant memory and is usually enough.',
      },
      {
        prompt: 'The shared store is Redis and it is briefly unreachable. Walk through the behaviour you choose and how callers and operators find out.',
        difficulty: 'expert',
        keyPoints: [
          'Decide fail open versus fail closed per use case: protecting a dependency favours closed or a local fallback, protecting user experience favours open',
          'Fall back to a conservative local limiter instead of nothing',
          'Put a short timeout on the store call so the limiter cannot add latency during an outage',
          'Emit a metric and log when running degraded, and alert on it',
        ],
        modelAnswer:
          'It depends on what the limit protects. For a limit that protects a fragile downstream I would fail to a conservative local limiter, which keeps some protection without the store. For a fairness limit on a public API, failing open for a short time is usually acceptable. In both cases the call to the store gets a very short timeout so the limiter never adds latency during the outage, and the library records a metric and a log line whenever it is in degraded mode so that operators see it and can alert.',
      },
    ],
    prerequisites: ['Strategy pattern', 'ConcurrentHashMap.compute', 'Token bucket algorithm', 'Monotonic clocks'],
    versions: [],
    references: [
      { title: 'Guava RateLimiter API documentation', url: 'https://guava.dev/releases/snapshot-jre/api/docs/com/google/common/util/concurrent/RateLimiter.html', kind: 'official' },
      { title: 'RFC 6585: Additional HTTP Status Codes (429 Too Many Requests)', url: 'https://www.rfc-editor.org/rfc/rfc6585.html', kind: 'spec' },
      { title: 'ConcurrentHashMap.compute (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html', kind: 'official' },
      { title: 'Redis documentation: Scripting with Lua (atomic execution)', url: 'https://redis.io/docs/latest/develop/programmability/eval-intro/', kind: 'official' },
    ],
    estimatedSeconds: 1800,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: 'a2bb766e77607b88' },
  },
  {
    id: 'patterns-behavioral-011',
    tags: ['low-level-design', 'state-machine', 'domain-model', 'outbox', 'optimistic-locking', 'audit'],
    difficulty: 'intermediate',
    format: 'case-study',
    interaction: 'open',
    title: 'Legal transitions, guards and side effects for an order lifecycle',
    prompt:
      'An online shop\'s order moves through `NEW`, `PAID`, `PACKED`, `SHIPPED`, `DELIVERED` and `CANCELLED`. Rules: payment is only possible from `NEW`; an order can be cancelled until it is shipped, but only when no refund is pending; shipping needs a tracking number; every change must be recorded in an audit trail; and after a successful change other systems must be told (an email, a stock update, an invoice). Several requests can touch the same order at once, and clients retry on timeouts.\n\nDesign the classes. Cover the types and what each owns, the transition API, where legality and guard rules live, how you apply side effects safely, how you handle concurrent and repeated requests, and what you would change if an operations team wanted to add a new state without a deployment.',
    rubric: [
      { id: 'state-ownership', text: 'Keeps the state and its transition rules in the order aggregate (or a table it owns), so no caller can set the state field directly', weight: 3, level: 'must' },
      { id: 'transition-table', text: 'Represents legal transitions as data or a small explicit structure, with guards as separate predicates, rather than scattered `if` checks or a class per state without behaviour', weight: 2, level: 'must' },
      { id: 'after-commit', text: 'Applies external side effects after the state change is durable, for example with a transactional outbox, and does not call email or stock services inside the transaction', weight: 3, level: 'must' },
      { id: 'audit', text: 'Writes the audit record in the same transaction as the state change, with who, when, from, to and the reason or command id', weight: 2, level: 'senior' },
      { id: 'concurrency', text: 'Uses optimistic locking (a version column) or a conditional update so two concurrent transitions cannot both succeed from the same state', weight: 3, level: 'senior' },
      { id: 'idempotency', text: 'Handles client retries with a command id or by defining a repeated transition into the same state as a no-op, and distinguishes that from an illegal transition', weight: 2, level: 'senior' },
      { id: 'when-state-pattern', text: 'States when the GoF State pattern (a class per state) is warranted and when a transition table is simpler', weight: 1, level: 'staff' },
      { id: 'dynamic-config', text: 'Discusses configurable workflows: the cost of making transitions data-driven, versioning of definitions, and validation', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Exposes `setStatus` and lets services enforce the rules by convention',
      'Sends the email or calls the stock service inside the database transaction',
      'Reads the order, checks the state, then writes it without a version check',
      'Creates one subclass per state with no behaviour that differs between them',
      'Treats a retried `pay` request on an already paid order as a server error with no further thought',
    ],
    explanation:
      'The rules about what may happen are the core of the order, so they belong with it. If any service can set a status, the rules are enforced by discipline, and the first bug breaks them.\n\n- **Legality and guards.** A transition table maps `(state, event)` to a target state and an optional guard. The table is the whole specification in one readable place, and it is easy to test exhaustively. Guards are predicates over the order (`noRefundPending`, `hasTracking`). A class per state (the GoF State pattern) pays off when each state has substantial, different behaviour. Here the states differ in what is allowed, which a table expresses more directly.\n- **State change and audit** happen in one local transaction: update the order row with `WHERE id = ? AND version = ?`, insert the audit row, and insert the outgoing event rows into an outbox table.\n- **Side effects after commit.** The email, stock update and invoice are driven from the outbox by a relay that publishes the events after the commit. Calling them inside the transaction either holds the transaction open on a slow system or sends an email for a change that later rolls back. Consumers must be idempotent because the relay delivers at least once.\n- **Concurrency.** The version check turns a lost update into a failure the caller can retry: two simultaneous `CANCEL` and `SHIP` commands cannot both succeed, because the second sees a changed version.\n- **Retries.** A command carries an id. If that id was already applied, return the earlier result. A unique constraint on the command id in the audit table closes the race between two concurrent copies of the same command. A different request that asks for a transition not legal from the current state is an error, and that is distinguishable from a replay.\n\nMaking transitions editable at run time moves correctness checks from the compiler and tests into configuration, which then needs validation, versioning of in-flight orders, and its own tests.',
    productionImplications:
      'Order lifecycles live for weeks and are touched by humans, payment webhooks and batch jobs, so concurrent and repeated commands are normal, not exceptional. The transactional outbox removes the dual-write problem (database commit and message publish cannot be made atomic by hand) and gives a durable record to replay when a downstream consumer was down. Keep the audit trail append-only and index it by order id, because it will be used in support cases. When a state is added, existing orders and in-flight outbox events must remain valid, so version the event schemas. Watch for orders stuck in an intermediate state, which usually reveals a failed or lost side effect.',
    misconceptions: [
      {
        claim: 'A state machine means one class per state, as in the GoF State pattern.',
        correction:
          'State classes are one implementation, suited to states with distinct behaviour. When states differ mainly in which transitions are allowed, a table of transitions and guards is smaller and easier to verify.',
      },
      {
        claim: 'Calling downstream services at the end of the transactional method is safe because the code runs after the save.',
        correction:
          'The commit has not happened yet, so a later failure rolls back a change that downstream systems already saw, and a slow downstream call keeps the transaction open. Use an outbox or an after-commit hook.',
      },
    ],
    modelAnswer:
      'I would make `Order` the owner of its state and expose behaviour instead of a setter: `order.apply(event, command)`. Legal transitions are a table from state and event to target state with a guard, so the whole lifecycle is readable in one place and tested exhaustively.\n\nThe service loads the order with its version, calls `apply`, and saves the order, one audit row and the outbox rows in a single transaction, with the update conditional on the version. Email, stock and invoice are sent from the outbox after commit by a relay, and the consumers are idempotent. A command id lets a retry return the earlier result instead of failing.' +
      java(code`
        public enum OrderState { NEW, PAID, PACKED, SHIPPED, DELIVERED, CANCELLED }
        public enum OrderEvent { PAY, PACK, SHIP, DELIVER, CANCEL }

        public record Transition(OrderState from, OrderEvent event, OrderState to,
                                 Predicate<Order> guard, String guardName) {}

        public final class OrderLifecycle {
            private static final List<Transition> TABLE = List.of(
                new Transition(NEW,     PAY,     PAID,      o -> true, "none"),
                new Transition(PAID,    PACK,    PACKED,    o -> true, "none"),
                new Transition(PACKED,  SHIP,    SHIPPED,   o -> o.trackingNumber() != null, "hasTracking"),
                new Transition(SHIPPED, DELIVER, DELIVERED, o -> true, "none"),
                new Transition(NEW,     CANCEL,  CANCELLED, o -> !o.refundPending(), "noRefundPending"),
                new Transition(PAID,    CANCEL,  CANCELLED, o -> !o.refundPending(), "noRefundPending"),
                new Transition(PACKED,  CANCEL,  CANCELLED, o -> !o.refundPending(), "noRefundPending"));

            static Transition find(OrderState from, OrderEvent event) {
                return TABLE.stream()
                        .filter(t -> t.from() == from && t.event() == event)
                        .findFirst()
                        .orElseThrow(() -> new IllegalTransitionException(from, event));
            }
        }

        public final class Order {
            private final String id;
            private OrderState state = OrderState.NEW;
            private long version;                              // loaded and checked by the repository
            private String trackingNumber;
            private boolean refundPending;
            private final List<DomainEvent> pendingEvents = new ArrayList<>();

            public Order(String id) { this.id = id; }

            public void apply(OrderEvent event, CommandContext ctx) {
                Transition t = OrderLifecycle.find(state, event);
                if (!t.guard().test(this)) throw new GuardFailedException(t.guardName());
                OrderState previous = state;
                state = t.to();
                pendingEvents.add(new OrderStateChanged(id, previous, state, ctx.commandId()));
            }

            public List<DomainEvent> drainEvents() {
                List<DomainEvent> out = List.copyOf(pendingEvents);
                pendingEvents.clear();
                return out;
            }

            public void assignTracking(String number) { trackingNumber = number; }
            public void markRefundPending(boolean pending) { refundPending = pending; }
            public OrderState state() { return state; }
            public long version() { return version; }
            boolean refundPending() { return refundPending; }
            String trackingNumber() { return trackingNumber; }
        }

        public class OrderService {
            private final OrderRepository orders;               // collaborators, not shown
            private final AuditLog audit;
            private final Outbox outbox;

            public OrderService(OrderRepository orders, AuditLog audit, Outbox outbox) {
                this.orders = orders;
                this.audit = audit;
                this.outbox = outbox;
            }

            @Transactional
            public void handle(String orderId, OrderEvent event, CommandContext ctx) {
                if (audit.alreadyApplied(ctx.commandId())) return;       // retry of a done command
                Order order = orders.load(orderId);                       // includes version
                order.apply(event, ctx);
                orders.saveIfVersionMatches(order);                       // throws on conflict
                audit.append(orderId, ctx, order);                        // same transaction
                outbox.append(order.drainEvents());                       // relayed after commit
            }
        }
      `) +
      '`Order` and the lifecycle table compiled and ran in a test `main`; `OrderService` is a sketch that compiled only against stub interfaces for the repository, audit log and outbox (a real one needs a transaction manager). If operations want new states without a deployment, I would push back on making the whole table editable. I would allow adding states and transitions through versioned configuration with validation, and keep the guards as named code, because a guard is logic, not data.',
    followUps: [
      {
        prompt: 'A `PAY` command arrives twice because the first response timed out. The second request has a different command id. What does your design do?',
        difficulty: 'advanced',
        keyPoints: [
          'The second request is a distinct command and `PAID` has no `PAY` transition, so it fails as an illegal transition',
          'For payments, the real idempotency belongs at the payment boundary with the client-supplied key, not the order',
          'Client-supplied idempotency keys make the retry carry the same command id',
          'Return a clear, non-retryable conflict that the caller can map to "already paid"',
        ],
        modelAnswer:
          'With a different command id it is a different command, and since `PAID` has no `PAY` transition the order rejects it as an illegal transition. That is the right result for the order, but the cause is that the retry was not recognised. So the fix is on the API: the client sends one idempotency key for the payment attempt and the server uses it as the command id, so the retry is a replay and returns the earlier success. The conflict I return for the genuine duplicate should be explicit and not retryable.',
      },
      {
        prompt: 'The outbox relay publishes an `OrderStateChanged` event and crashes before marking it sent. What happens downstream, and how do consumers cope?',
        difficulty: 'expert',
        keyPoints: [
          'The relay will publish again after restart, so delivery is at least once and duplicates occur',
          'Consumers must be idempotent, using the event id or the pair of order id and version to detect a repeat',
          'Ordering per order matters: consume by order id and ignore events older than the stored version',
          'Monitor outbox age and size to detect a stuck relay',
        ],
        modelAnswer:
          'The event will be published again after the restart, so downstream sees a duplicate, and that is by design: the outbox gives at-least-once delivery, not exactly once. Each event carries a unique id and the order version, and consumers record what they have processed or compare the version with the last one they applied, so a repeat is ignored. I also want per-order ordering so a late duplicate of an older event cannot overwrite newer state, and I alert on the age of the oldest unsent outbox row.',
      },
    ],
    prerequisites: ['Optimistic locking', 'Transactional outbox', 'Aggregates', 'State pattern'],
    versions: [],
    references: [
      { title: 'microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
      { title: 'Refactoring.Guru: State', url: 'https://refactoring.guru/design-patterns/state', kind: 'article' },
      { title: 'Patterns of Enterprise Application Architecture (Fowler)', kind: 'book', locator: 'Chapter 16, Optimistic Offline Lock' },
    ],
    estimatedSeconds: 1500,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: 'acc8146e51b5f606' },
  },
  {
    id: 'patterns-behavioral-012',
    tags: ['low-level-design', 'notifications', 'strategy', 'idempotency', 'retry', 'templates'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A notification dispatcher with pluggable delivery channels',
    prompt:
      'A platform team is building an internal notification library used by many services. A service submits a notification request (a recipient, a template name, parameters and a type such as `PAYMENT_RECEIVED`). The library delivers it over one or more channels: email, SMS and push, with webhooks planned.\n\nRequirements: each channel has its own provider limits (for example 50 SMS per second) and its own failure modes; transient provider failures are retried, permanent ones are not; the same request submitted twice (a caller retry) must not send two messages; message text comes from versioned templates; users can opt out per channel; and a slow provider must not delay the others.\n\nDescribe the main types and responsibilities, the channel interface, how retries, rate limits and idempotency fit in, how a failure on one channel is handled, and what changes if a regulator requires proof of what was sent to whom.',
    rubric: [
      { id: 'channel-seam', text: 'Defines a narrow `Channel` interface that takes an already rendered message and returns a classified result (sent, transient failure, permanent failure), and keeps channel-specific concerns inside the implementation', weight: 3, level: 'must' },
      { id: 'pipeline-split', text: 'Separates request intake, preference and template resolution, delivery per channel, and recording, rather than one dispatcher class doing all', weight: 2, level: 'must' },
      { id: 'idempotency', text: 'Deduplicates with a stable key (request id plus channel) stored before sending, and states that provider-level duplicates remain possible if a send succeeds and the acknowledgement is lost', weight: 3, level: 'senior' },
      { id: 'isolation', text: 'Isolates channels so a slow or failing provider has its own queue, workers and limits (bulkhead), and one channel failing does not fail the request for the others', weight: 3, level: 'senior' },
      { id: 'retry-policy', text: 'Retries transient failures with backoff and a maximum age, moves exhausted messages to a dead-letter store, and does not retry permanent failures', weight: 2, level: 'senior' },
      { id: 'rate-limit', text: 'Applies a per-channel rate limiter around the provider call and treats provider 429 responses as a signal to slow down', weight: 2, level: 'senior' },
      { id: 'durability', text: 'Persists the request before acknowledging it (outbox or queue) so that a crash does not lose notifications', weight: 2, level: 'senior' },
      { id: 'audit-trail', text: 'For proof of delivery, stores the rendered content or its hash with template version, provider message id and status transitions, and discusses retention and privacy', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Sends synchronously inside the caller\'s request thread across all channels',
      'Retries on any exception, including invalid phone numbers',
      'Deduplicates with an in-memory set that is lost on restart or not shared between instances',
      'Puts template rendering and user-preference lookup inside each channel implementation',
      'Fails the whole request when one channel fails, or silently drops the failure',
    ],
    explanation:
      'The design question is where each kind of variation lives. Channels vary in how they send, in provider limits and in failure semantics. Templates and preferences do not vary by channel implementation; they are resolved before delivery.\n\n- **Channel as a Strategy.** `Channel.send(RenderedMessage)` returns a classified `SendResult`. The classification is the important part: the retry logic must not know about SMTP codes or HTTP statuses, only whether a failure is transient or permanent.\n- **Pipeline.** Accept and persist the request, expand it into one delivery per allowed channel (after preferences), render each, and deliver. Each delivery is a row with a state: pending, sent, failed, dead-lettered.\n- **Idempotency.** A unique constraint on `(request_id, channel)` makes duplicate submission harmless: the second insert fails and the caller receives the first result. This protects against caller retries. It cannot make the provider call exactly-once: if the provider accepted a message and the acknowledgement was lost, the retry sends a second one unless the provider supports its own idempotency key. State this limit honestly.\n- **Isolation.** Each channel has its own queue, worker pool and rate limiter, so a slow SMS provider cannot starve email. Failure of one channel is recorded on its delivery row and does not fail the others.\n- **Retries** use backoff with jitter, a maximum number of attempts or age, and a dead-letter state that humans or a replay job can inspect.\n- **Proof of delivery** extends the delivery row: template name and version, rendered content or a hash, provider message id, timestamps of each status change, and data-retention rules, since the content can contain personal data.\n\nThe extension point worth having is the channel. A generic "notification strategy" hierarchy, per-type subclasses or a plugin system for templates would be speculative.',
    productionImplications:
      'Notifications are a classic source of duplicate and lost messages. Duplicates come from caller retries, at-least-once queues and lost acknowledgements; losses come from crashes between accepting a request and sending it. Persisting before acknowledging and making deliveries idempotent addresses both within the limits of the provider. Provider outages are routine, so bulkheads, backoff and dead-letter queues are part of the design. Operators need the delivery table to answer "was this sent?" quickly. Respect opt-outs and quiet hours at delivery time, not only at submission, because both can change while a message waits in a queue.',
    misconceptions: [
      {
        claim: 'Idempotency on our side guarantees the user receives exactly one message.',
        correction:
          'It guarantees that we do not initiate a second delivery for the same request. If a send succeeded but the acknowledgement was lost, the retry sends again unless the provider offers its own idempotency key.',
      },
      {
        claim: 'A single global retry setting is enough for all channels.',
        correction:
          'Channels fail differently and have different costs. An SMS retry costs money and may reach a user twice; an email retry is cheap. Retry policy and limits are per channel.',
      },
    ],
    modelAnswer:
      'I would put the variation in one narrow seam, the channel, and keep everything else as a pipeline of concrete steps. A request is persisted first, then expanded into one delivery per channel that the user allows, with a unique key on request id and channel so a caller retry cannot create a second delivery.\n\nEach channel has its own queue, worker pool and rate limiter, so a slow provider affects only itself. The channel returns a classified result, and the retry component only understands transient and permanent: transient failures are retried with backoff and a maximum age, exhausted ones are dead-lettered, and permanent ones stop at once.' +
      java(code`
        public record NotificationRequest(String requestId, String recipientId, String type,
                                          String template, Map<String, String> params) {}

        public record RenderedMessage(String deliveryId, String address, String subject, String body) {}

        public sealed interface SendResult {
            record Sent(String providerMessageId) implements SendResult {}
            record Transient(String reason, Duration retryAfter) implements SendResult {}
            record Permanent(String reason) implements SendResult {}
        }

        public interface Channel {
            String name();
            SendResult send(RenderedMessage message);          // never throws for provider errors
        }

        public interface TemplateRenderer {
            RenderedMessage render(String template, int version, Map<String, String> params, String address);
        }

        public interface PreferenceStore {
            Set<String> allowedChannels(String recipientId, String type);
        }

        public interface DeliveryStore {
            // Insert-if-absent on (requestId, channel); false means it already exists.
            boolean createIfAbsent(String requestId, String channel, String deliveryId);
            void markSent(String deliveryId, String providerMessageId, Instant at);
            void scheduleRetry(String deliveryId, Instant nextAttempt, int attempt, String reason);
            void markFailed(String deliveryId, String reason);
        }

        public final class ChannelWorker {
            private final Channel channel;
            private final RateLimiter limiter;                  // per channel
            private final RetryPolicy retry;                    // attempts, backoff, max age
            private final DeliveryStore deliveries;
            private final Clock clock;

            ChannelWorker(Channel channel, RateLimiter limiter, RetryPolicy retry,
                          DeliveryStore deliveries, Clock clock) {
                this.channel = channel;
                this.limiter = limiter;
                this.retry = retry;
                this.deliveries = deliveries;
                this.clock = clock;
            }

            void deliver(PendingDelivery d) throws InterruptedException {
                limiter.acquire();                              // blocks within the channel's own pool
                SendResult r;
                try {
                    r = channel.send(d.message());
                } catch (RuntimeException e) {                  // a buggy channel must not kill the worker
                    r = new SendResult.Transient(e.toString(), Duration.ZERO);
                }
                if (r instanceof SendResult.Sent s) {
                    deliveries.markSent(d.id(), s.providerMessageId(), clock.instant());
                } else if (r instanceof SendResult.Permanent p) {
                    deliveries.markFailed(d.id(), p.reason());
                } else if (r instanceof SendResult.Transient t) {
                    retry.next(d.attempt(), d.firstAttemptAt(), clock.instant())
                            .ifPresentOrElse(
                                at -> deliveries.scheduleRetry(d.id(), at, d.attempt() + 1, t.reason()),
                                () -> deliveries.markFailed(d.id(), "retries exhausted: " + t.reason()));
                }
            }
        }
      `) +
      'The listing compiled against stubs for the rate limiter, retry policy and pending-delivery types and ran in a test `main`; it covers only the worker step, so it is a sketch of one part of the design. For regulatory proof, each delivery row also stores the template version, a hash of the rendered content, the provider message id and every status change with timestamps, with retention rules because the content may contain personal data.',
    followUps: [
      {
        prompt: 'The SMS provider is down for 30 minutes and your SMS queue grows. How does the system behave, and what would you add?',
        difficulty: 'advanced',
        keyPoints: [
          'Bulkhead isolation means email and push are unaffected',
          'Backoff avoids hammering the provider; a circuit breaker per channel stops attempts and holds messages',
          'Message expiry: a one-time code that is 30 minutes old should be dropped, not delivered',
          'Optional failover to a second provider with the same channel interface, and alerts on queue age',
        ],
        modelAnswer:
          'Because each channel has its own queue and workers, only SMS backs up. A breaker on the SMS channel stops attempts while the provider is down so we are not burning retries. Messages need an expiry that depends on type: a login code from 30 minutes ago should be discarded and not delivered late, while a receipt can wait. If the business needs it, a second SMS provider behind the same `Channel` interface gives failover. I would alert on the age of the oldest queued message rather than only on errors.',
      },
      {
        prompt: 'A product team asks for "send an SMS only if the push notification was not opened within 10 minutes". How do you extend the design without turning it into a workflow engine?',
        difficulty: 'expert',
        keyPoints: [
          'Model it as a delayed delivery with a cancellation condition rather than a general workflow language',
          'Create the fallback delivery row with a scheduled time and cancel it when an open event arrives',
          'The check must be atomic with the send decision to avoid a race with a late open event',
          'Resist generalising until a second such rule exists; document the limit',
        ],
        modelAnswer:
          'I would add one concept, a delivery that is scheduled for later and can be cancelled. When the push is sent I create the SMS delivery row with a send time ten minutes ahead. An open event cancels the row, and the sender claims due rows with a conditional update, so a late open and the send cannot both win. That covers this rule without building a workflow engine. If product keeps asking for chains of conditions I would then discuss a real orchestrator, but I would not generalise on the first case.',
      },
    ],
    prerequisites: ['Strategy pattern', 'Bulkhead isolation', 'Idempotent consumers', 'Transactional outbox'],
    versions: [],
    references: [
      { title: 'AWS Builders Library: Timeouts, retries and backoff with jitter', url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/', kind: 'article' },
      { title: 'microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
      { title: 'Enterprise Integration Patterns (Hohpe, Woolf)', kind: 'book', locator: 'Dead Letter Channel (Messaging Channels) and Idempotent Receiver (Messaging Endpoints)' },
    ],
    estimatedSeconds: 1800,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: '37bd151bf7414578' },
  },
  {
    id: 'patterns-behavioral-013',
    tags: ['low-level-design', 'scheduler', 'leases', 'at-least-once', 'misfire', 'recurring-jobs'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'A job scheduler API with leases and misfire handling',
    prompt:
      'Design the core classes and API of a job scheduler embedded in a Java service that runs on 6 instances sharing one PostgreSQL database. Callers can schedule a one-off job at a time, a delayed job, or a recurring job (a cron expression or a fixed interval). Jobs are identified by a type and a JSON payload and are executed by registered handlers.\n\nRequirements: every job runs at least once and normally close to once; no two instances should normally run the same job at the same moment; if an instance dies mid-job, the job is picked up by another; if the whole system was down when a recurring job was due, the schedule defines what happens (run once now, skip, or run every missed occurrence); handlers can take from a second to 30 minutes; and tests must run without waiting.\n\nDescribe the main types and responsibilities, the store contract, how claiming and leases work, how recurring schedules and misfires are modelled, what handlers must do about duplicates, and what you would change if one job type needed strictly sequential execution per customer.',
    rubric: [
      { id: 'model', text: 'Separates the schedule (when), the job definition and payload (what), the handler registry (how), the store (durable state and claiming), and the executor loop', weight: 3, level: 'must' },
      { id: 'claiming', text: 'Claims due jobs atomically in the database (for example `FOR UPDATE SKIP LOCKED` or a conditional update that sets the owner and lease expiry), not by reading and then writing in two steps', weight: 3, level: 'must' },
      { id: 'lease', text: 'Uses a time-limited lease that the worker renews while running, and reclaims jobs whose lease expired, accepting that a slow worker can still be running when the lease is taken', weight: 3, level: 'senior' },
      { id: 'at-least-once', text: 'States that this is at-least-once and requires idempotent handlers, with a job id or fencing token available to the handler', weight: 3, level: 'senior' },
      { id: 'misfire', text: 'Models misfire policy explicitly per schedule and computes the next fire time from the schedule, not from the completion time, unless the semantics are fixed delay', weight: 2, level: 'senior' },
      { id: 'clock', text: 'Treats the database clock as the single source of time for claims, injects a clock for schedule calculation, and discusses clock skew between instances', weight: 2, level: 'senior' },
      { id: 'failure-handling', text: 'Defines retry with backoff, a maximum attempt count, a terminal failed state and a way to inspect and re-run', weight: 2, level: 'senior' },
      { id: 'ordering', text: 'For per-customer sequential execution, adds a serialisation key and claims only one job per key at a time, and notes the head-of-line blocking trade-off', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Selects due jobs with a plain `SELECT` and then updates them, so two instances take the same job',
      'Claims exactly-once execution without idempotent handlers',
      'Uses instance wall clocks to decide whether a lease has expired',
      'Computes the next occurrence of a cron job when the job finishes, so long handlers drift the schedule',
      'Runs every missed occurrence after a long outage with no policy, flooding the system',
      'Uses an in-memory `ScheduledExecutorService` as the only source of truth',
    ],
    explanation:
      'Schedulers combine three problems that should be kept apart: deciding *when* something is due, *claiming* it so that one worker normally runs it, and *recovering* when the worker dies.\n\n- **Claiming.** With the state in PostgreSQL, a claim is one atomic statement: select due rows with `FOR UPDATE SKIP LOCKED` ordered by due time and limited to a batch, and update them in the same statement to set `owner`, `lease_expires_at` and `attempt`. Skipping locked rows lets six instances poll without blocking each other. Use the database `now()` for `due` comparisons and lease expiry so instance clocks do not matter.\n- **Leases.** A lease is a time-limited claim. The worker renews it (a heartbeat update conditional on `owner`) while the handler runs. If the instance dies, the lease expires and another instance claims the job. A worker that is merely slow, or paused by a long garbage collection, can still be running when the lease is reclaimed, so two executions can overlap. That is why the guarantee is at least once: handlers must be idempotent, and a monotonically increasing token (the attempt number) lets a handler or a downstream store reject writes from a superseded attempt (fencing).\n- **Recurring schedules.** The job row holds the schedule. After a run, the next fire time is computed from the previous *scheduled* time, not from when the run finished, so that a 20-minute handler does not push an hourly job by 20 minutes. A fixed-delay schedule is a different, explicit semantic.\n- **Misfires.** If the scheduler was down, `next_fire` is in the past by several periods. A policy decides: `FIRE_ONCE_NOW` (collapse all missed into one), `SKIP` (advance to the next future time) or `FIRE_ALL` (run each, rarely wanted). Quartz uses the same idea with misfire instructions.\n- **Per-customer ordering.** Add a `serial_key` and claim only a job whose key has no other running job, for example by claiming the oldest due job per key. It serialises correctly at the cost of head-of-line blocking when one customer\'s job is slow.\n\nInterfaces stay small: the store is the one seam that needs to be faked or replaced, and the schedule is a value object with a `nextAfter(Instant)` method.',
    productionImplications:
      'The failure modes are operational. A lease too short causes duplicate executions of slow jobs; too long delays recovery after a crash, so use heartbeats and a lease of a few multiples of the heartbeat interval. A poll loop on every instance adds database load, so use a poll interval with jitter and a batch size. Index the table on due time and state, and delete or archive finished one-off rows. Expose queue depth, oldest due age, attempts and lease expirations as metrics: a rising count of expired leases points to overloaded workers or too-short leases. Retries without a maximum can turn a poison job into an infinite loop, so cap attempts and move jobs to a terminal failed state that someone investigates.',
    misconceptions: [
      {
        claim: 'A database lock or lease makes sure a job runs exactly once.',
        correction:
          'A lease reduces concurrent duplicates but cannot prevent them: a paused or slow worker may continue after its lease was reclaimed, and a worker may finish the work but die before recording completion. Handlers must be idempotent.',
      },
      {
        claim: 'Computing the next run time after the job finishes is the natural way to schedule recurring jobs.',
        correction:
          'That implements a fixed delay and makes the schedule drift by the run time. A fixed-rate or cron schedule derives the next time from the previous scheduled time.',
      },
      {
        claim: 'Comparing lease expiry against each instance\'s local clock is fine because clocks are synchronised.',
        correction:
          'Clocks differ by some amount. Use one source (the database clock) for claim and expiry decisions, and make lease durations large compared with expected skew.',
      },
    ],
    modelAnswer:
      'I would keep four concepts apart: a `Schedule` value object that knows how to compute the next fire time and its misfire policy, the job row with type and payload, a handler registry, and a `JobStore` that owns durable state and atomic claiming. An executor loop polls the store, runs handlers on a bounded pool, and renews leases.\n\nClaiming is one SQL statement using `FOR UPDATE SKIP LOCKED` that selects due jobs and sets owner, lease expiry and attempt, using the database clock. A heartbeat extends the lease while the handler runs, and a reaper path simply treats expired leases as due again. That gives at-least-once execution, so handlers get the job id and attempt number and must be idempotent; the attempt acts as a fencing token.' +
      java(code`
        public enum MisfirePolicy { FIRE_ONCE_NOW, SKIP, FIRE_ALL }

        public sealed interface Schedule permits Once, FixedRate, Cron {
            Optional<Instant> nextAfter(Instant previousScheduled);
            MisfirePolicy misfire();
        }

        public record JobId(UUID value) {}

        public record ClaimedJob(JobId id, String type, String payload, Instant scheduledFor,
                                 int attempt, String owner, Schedule schedule) {}

        public interface JobStore {
            JobId schedule(String type, String payload, Schedule schedule, String serialKey);

            // Atomic: selects due or lease-expired jobs (database clock) and sets owner and lease.
            List<ClaimedJob> claimDue(String workerId, int limit, Duration lease);

            // Conditional on owner and attempt; false means the lease was lost.
            boolean renewLease(JobId id, String workerId, int attempt, Duration lease);

            // Conditional on owner and attempt; stores the next fire time for recurring jobs.
            boolean complete(JobId id, String workerId, int attempt, Optional<Instant> nextFire);

            boolean fail(JobId id, String workerId, int attempt, Instant retryAt, boolean terminal);
        }

        @FunctionalInterface
        public interface JobHandler {
            void handle(ClaimedJob job) throws Exception;     // must be idempotent
        }

        public final class Executor {
            private final JobStore store;
            private final Map<String, JobHandler> handlers;
            private final ExecutorService pool;
            private final Clock clock;                          // schedule maths only
            private final ScheduledExecutorService scheduler;   // heartbeats
            private final String workerId;
            private static final int MAX_ATTEMPTS = 5;

            Executor(JobStore store, Map<String, JobHandler> handlers, ExecutorService pool,
                     Clock clock, ScheduledExecutorService scheduler, String workerId) {
                this.store = store;
                this.handlers = handlers;
                this.pool = pool;
                this.clock = clock;
                this.scheduler = scheduler;
                this.workerId = workerId;
            }

            void pollOnce() {
                for (ClaimedJob job : store.claimDue(workerId, 10, Duration.ofSeconds(60))) {
                    pool.submit(() -> run(job));
                }
            }

            private void run(ClaimedJob job) {
                var heartbeat = scheduler.scheduleAtFixedRate(
                        () -> store.renewLease(job.id(), job.owner(), job.attempt(), Duration.ofSeconds(60)),
                        20, 20, TimeUnit.SECONDS);
                try {
                    handlers.get(job.type()).handle(job);
                    store.complete(job.id(), job.owner(), job.attempt(), nextFire(job));
                } catch (Exception e) {
                    store.fail(job.id(), job.owner(), job.attempt(), backoff(job), job.attempt() >= MAX_ATTEMPTS);
                } finally {
                    heartbeat.cancel(false);
                }
            }

            private Optional<Instant> nextFire(ClaimedJob job) {
                Schedule s = job.schedule();
                Optional<Instant> next = s.nextAfter(job.scheduledFor());   // from the scheduled time, not from now
                if (s.misfire() != MisfirePolicy.FIRE_ALL) {                // collapse occurrences missed meanwhile
                    Instant now = clock.instant();
                    while (next.isPresent() && !next.get().isAfter(now)) next = s.nextAfter(next.get());
                }
                return next;
            }

            private Instant backoff(ClaimedJob job) {
                return clock.instant().plusSeconds(30L << Math.min(job.attempt(), 6));
            }
        }
      `) +
      'The listing compiled against stubs for the schedule implementations and an in-memory store, and ran in a test `main`; the SQL below was read against the PostgreSQL documentation but not run on a database, so treat both as sketches. How a `SKIP` occurrence is completed without running is not shown. The claim SQL is roughly an `UPDATE ... WHERE id IN (SELECT id ... WHERE next_fire <= now() AND (owner IS NULL OR lease_expires_at < now()) ORDER BY next_fire LIMIT ? FOR UPDATE SKIP LOCKED) RETURNING ...`. For per-customer ordering I would add a serial key and allow only one running job per key, accepting that one slow customer blocks its own later jobs.',
    followUps: [
      {
        prompt: 'A handler is paused by a 40-second stop-the-world pause while holding a 30-second lease. Another instance takes the job. What happens when the first handler resumes, and how do you protect the data?',
        difficulty: 'expert',
        keyPoints: [
          'Both executions may proceed; the lease cannot stop the paused worker from continuing',
          'Its `complete` call fails because it is conditional on owner and attempt, which signals the lost lease',
          'The side effects already performed must be idempotent, or guarded by a fencing token that downstream writes check',
          'Reduce the risk with heartbeats and a lease that is long compared with expected pauses; it cannot be eliminated',
        ],
        modelAnswer:
          'The paused handler wakes up and keeps running because nothing in the JVM tells it that it lost the lease. Its final `complete` fails, since it is conditional on owner and attempt, so at least the bookkeeping is protected. The side effects are the problem. They have to be idempotent, or each write to a downstream store should carry the attempt number as a fencing token so the store rejects a write from the older attempt. I cannot remove the overlap, only make it harmless, and a longer lease with regular heartbeats makes it less frequent.',
      },
      {
        prompt: 'The scheduler was down for 3 hours. Hourly report jobs, a per-minute cache refresh and a monthly billing run were all due. How should the policies differ, and how do you stop a recovery stampede?',
        difficulty: 'expert',
        keyPoints: [
          'Per-minute refresh: skip missed occurrences and run once, since only the latest matters',
          'Hourly report: run once now if the report covers "latest data", but run each missed one if each covers a distinct period, which needs the period as a parameter',
          'Billing: never silently skip; run, with idempotency per billing period, and alert',
          'Limit recovery concurrency by batch size, per-type concurrency caps and jittered next-fire times',
        ],
        modelAnswer:
          'The policy is per job type. For the per-minute refresh only the latest run has value, so a missed run is collapsed into one run now. The hourly report depends on what it covers: if it always reports the latest data, one run is enough, but if each run covers its own hour, the scheduled time must be a parameter and all missed hours need to run. Billing is never silently skipped; it runs, is idempotent per billing period, and raises an alert. To avoid a stampede on recovery, the claim batch size and per-type concurrency limits throttle the catch-up, and jitter spreads the next fire times.',
      },
    ],
    prerequisites: ['PostgreSQL SKIP LOCKED', 'Leases and fencing tokens', 'At-least-once delivery', 'Cron schedules'],
    versions: [{ tech: 'PostgreSQL', range: '9.5 and later', note: 'FOR UPDATE SKIP LOCKED is available in all versions in the supported range' }],
    references: [
      { title: 'PostgreSQL 16: The locking clause (FOR UPDATE, SKIP LOCKED)', url: 'https://www.postgresql.org/docs/16/sql-select.html', kind: 'official' },
      { title: 'Quartz scheduler: What a misfire is (tutorial lesson 4)', url: 'https://www.quartz-scheduler.org/documentation/quartz-2.3.0/tutorials/tutorial-lesson-04.html', kind: 'official' },
      { title: 'Quartz 2.3.0 API: CronTrigger misfire instructions', url: 'https://www.quartz-scheduler.org/api/2.3.0/org/quartz/CronTrigger.html', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 8, Distributed locks and fencing tokens' },
    ],
    estimatedSeconds: 1800,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: '00b13f66121bf07a' },
  },
])

const appliedJudgement = defineQuestions('design-patterns', 'applied-judgement', [
  {
    id: 'patterns-applied-008',
    tags: ['low-level-design', 'ledger', 'double-entry', 'immutability', 'idempotency', 'invariants'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A double-entry ledger posting module that cannot be unbalanced',
    prompt:
      'A payments platform needs a ledger module inside its Java backend. Money movements are recorded as double-entry transactions: each transaction has two or more entries, each entry debits or credits one account, and the total debits must equal the total credits per currency. Requirements:\n\n- entries are never updated or deleted; mistakes are corrected by new transactions;\n- posting must be idempotent, because callers retry after timeouts;\n- an account balance must be available quickly, and an account must not go negative for certain account types;\n- many transactions touching the same hot accounts are posted concurrently;\n- amounts must never suffer from rounding errors.\n\nDescribe the main types and responsibilities, where the balanced-transaction invariant is enforced, the posting API, how idempotency and concurrency work, how balances are computed, and what you would change if the ledger had to be split across two databases.',
    rubric: [
      { id: 'money-type', text: 'Represents amounts as integer minor units with a currency (or `BigDecimal` with explicit scale), never as floating point, and prevents mixing currencies', weight: 2, level: 'must' },
      { id: 'invariant', text: 'Enforces the balanced invariant in the constructor of an immutable transaction type, and again at the database level where practical, so an unbalanced transaction cannot exist', weight: 3, level: 'must' },
      { id: 'append-only', text: 'Makes entries append-only and models correction as a reversing transaction that references the original', weight: 3, level: 'must' },
      { id: 'idempotent-posting', text: 'Makes posting idempotent with a unique idempotency key and returns the original result on replay; also detects reuse of a key with a different payload', weight: 3, level: 'senior' },
      { id: 'atomic-write', text: 'Writes the transaction header and all its entries in one database transaction, and uses a constraint or a lock to enforce the non-negative balance rule under concurrency', weight: 3, level: 'senior' },
      { id: 'balances', text: 'Explains balance computation: sum of entries versus a maintained balance row updated in the same transaction, with the trade-offs and a reconciliation check', weight: 2, level: 'senior' },
      { id: 'hot-account', text: 'Addresses contention on hot accounts (sharded sub-accounts, batching, deferred balance updates) without breaking correctness', weight: 2, level: 'staff' },
      { id: 'cross-db', text: 'Explains that a transaction across two databases cannot be atomic, and describes pending and confirmed postings or a saga with compensations and reconciliation', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Stores amounts as `double`',
      'Updates or deletes an entry to fix a mistake',
      'Checks the balance in the service and then writes, with no protection against concurrent postings',
      'Posts the two sides of a transfer in separate transactions',
      'Treats the idempotency key as optional or implements it with an in-memory set',
    ],
    explanation:
      'A ledger is a place where invariants matter more than flexibility, so the design pushes correctness into types and constraints.\n\n- **Money.** An amount is a `long` of minor units plus a currency code. Floating point cannot represent most decimal fractions and accumulates error. Operations between different currencies are rejected by the type.\n- **The balanced invariant** is true for every transaction that exists. The immutable `LedgerTransaction` computes the sum of signed amounts per currency in its constructor and refuses to be created if any is non-zero. The database should enforce the same rule too, because a bug in another code path or a manual script must not be able to break it. A plain `CHECK` constraint cannot do it in PostgreSQL, since it may only look at the row being written; the usual tool is a deferrable constraint trigger that sums the entries of a transaction at commit.\n- **Append-only.** Entries have no update or delete. A mistake is corrected by a new transaction that reverses the original and carries a reference to it. The audit trail is therefore complete, and balances at any past time can be recomputed.\n- **Idempotent posting.** The caller supplies an idempotency key; a unique constraint on it makes a second post fail at the database. The service then loads the first result and returns it. It also compares a hash of the request with the stored one, because the same key with different content is a caller bug that must be an error, not a silent success.\n- **Atomicity and concurrency.** Header and entries are written in one database transaction. The "must not go negative" rule is a check against the current balance, so two concurrent debits must not both pass. Options are to update a balance row with a conditional statement (`UPDATE ... SET balance = balance - ? WHERE id = ? AND balance >= ?`), to lock the account row, or to use serializable isolation with retries.\n- **Balances.** Summing entries is always correct but slow for large accounts. A maintained balance row in the same transaction is fast and can drift if code is wrong, so run a reconciliation job that compares the two.\n- **Two databases.** Atomicity across stores is not available without distributed commit. Use a two-step approach: record a pending posting on each side, confirm both, and reconcile differences, so the system is correct eventually and every gap is visible.',
    productionImplications:
      'Most ledger incidents are data-integrity incidents, which are slow and costly to fix, so the module must make wrong states unrepresentable and detect the rest. Run reconciliation: total debits equal total credits across the ledger, maintained balances equal entry sums, and the ledger agrees with the payment provider\'s statements. Hot accounts such as a platform fee account become contention points because every posting updates the same row; split them into sub-accounts and aggregate on read. Never "fix" production data by editing entries; post a correction. Retain entries according to regulation and protect them from direct manual writes, with changes made through the posting API only.',
    misconceptions: [
      {
        claim: 'It is fine to correct a wrong entry by updating it as long as we log the change.',
        correction:
          'Mutable entries make past balances unreproducible and weaken the audit trail. Post a reversing transaction and a corrected one, both linked to the original.',
      },
      {
        claim: 'Checking the balance in application code before posting is sufficient to prevent overdrafts.',
        correction:
          'Two concurrent postings can both read the same balance and both pass the check. The rule must be enforced atomically in the database, by a conditional update, a lock, or serialisable isolation with retry.',
      },
      {
        claim: '`BigDecimal` makes every money calculation safe.',
        correction:
          'It avoids binary floating-point error but does not prevent mixing currencies or unrounded intermediate values. Integer minor units with a currency type make the invariant easier to enforce.',
      },
    ],
    modelAnswer:
      'I would use three small immutable types and one service. `Money` is minor units plus a currency, `Entry` is an account, a direction and a `Money`, and `LedgerTransaction` is an id, an idempotency key and a list of entries. The transaction constructor checks that debits equal credits per currency, so an unbalanced one cannot exist, and the database has a matching constraint as a second line of defence.\n\nPosting writes the header and all entries in one database transaction with a unique constraint on the idempotency key. A replay returns the original result, and a replay with a different payload hash is an error. Balance rules are enforced atomically with a conditional update on a balance row inside the same transaction.' +
      java(code`
        public record Money(long minorUnits, String currency) {
            public Money {
                Objects.requireNonNull(currency);
            }
            public Money negate() { return new Money(-minorUnits, currency); }
        }

        public enum Side { DEBIT, CREDIT }

        public record Entry(String accountId, Side side, Money amount) {
            public Entry {
                if (amount.minorUnits() <= 0) throw new IllegalArgumentException("amount must be positive");
            }
            long signed() { return side == Side.DEBIT ? amount.minorUnits() : -amount.minorUnits(); }
        }

        public record LedgerTransaction(UUID id, String idempotencyKey, Instant effectiveAt,
                                        List<Entry> entries, UUID reverses) {
            public LedgerTransaction {
                entries = List.copyOf(entries);
                if (entries.size() < 2) throw new IllegalArgumentException("at least two entries");
                Map<String, Long> net = new HashMap<>();
                for (Entry e : entries) net.merge(e.amount().currency(), e.signed(), Long::sum);
                if (net.values().stream().anyMatch(v -> v != 0)) {
                    throw new UnbalancedTransactionException(net);
                }
            }

            public LedgerTransaction reversal(UUID newId, String key, Instant at) {
                List<Entry> flipped = entries.stream()
                        .map(e -> new Entry(e.accountId(), e.side() == Side.DEBIT ? Side.CREDIT : Side.DEBIT, e.amount()))
                        .toList();
                return new LedgerTransaction(newId, key, at, flipped, id);
            }
        }

        public sealed interface PostResult {
            record Posted(UUID transactionId) implements PostResult {}
            record Replayed(UUID transactionId) implements PostResult {}
            record Rejected(String reason) implements PostResult {}      // e.g. insufficient funds
        }

        public interface Ledger {
            PostResult post(LedgerTransaction tx, String requestHash);
            Money balance(String accountId, String currency);
        }
      `) +
      'The types in the listing compiled and ran in a test `main` (balanced and unbalanced transactions, per-currency checks, reversal); the `Ledger` interface is only a contract, so the posting, locking and SQL parts of the answer are a design sketch and were not run. For two databases I would not pretend that one transaction spans them. I would record a pending posting on each side, confirm both, and run reconciliation to expose any difference.',
    followUps: [
      {
        prompt: 'A platform fee account is credited by every payment, and posting throughput is limited by row locks on that account\'s balance. How do you fix it?',
        difficulty: 'advanced',
        keyPoints: [
          'The contention comes from updating one balance row per posting',
          'Split the account into N sub-accounts chosen by hash or round-robin and sum them on read',
          'Credit-only accounts have no overdraft rule, so deferring balance maintenance is safe',
          'Keep entries as the source of truth and reconcile the aggregate balance',
        ],
        modelAnswer:
          'Every payment locks the same row, so I would split that account into a number of sub-accounts and spread postings over them by a hash of the transaction id, and sum them when reading the balance. Because the fee account only receives credits there is no overdraft rule to protect, so I could even skip the maintained balance and aggregate asynchronously from entries. Entries stay the source of truth, and a reconciliation job checks the aggregate.',
      },
      {
        prompt: 'A support engineer proposes a script that fixes 400 wrong entries by editing the amounts directly. How do you respond, and what do you offer instead?',
        difficulty: 'expert',
        keyPoints: [
          'Direct edits destroy the audit trail and break reproducibility of past balances and reports',
          'Use reversing and corrected transactions, generated by a reviewed script through the posting API',
          'Use idempotency keys derived from the original transaction ids so the script is safe to rerun',
          'Dry run with expected balance changes, approval, and reconciliation afterwards',
        ],
        modelAnswer:
          'I would decline the direct edit because it makes past balances and already issued reports impossible to reproduce, and it removes the evidence of what happened. Instead the script goes through the posting API: for each wrong transaction it posts a reversal and a corrected transaction, linked to the original. The idempotency key is derived from the original id, so rerunning the script cannot double-correct. I would do a dry run that prints the expected balance change per account, get it approved, and run reconciliation afterwards.',
      },
    ],
    prerequisites: ['Double-entry bookkeeping', 'Value objects and immutability', 'Database constraints and isolation levels', 'Idempotency keys'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Accounting Patterns', url: 'https://martinfowler.com/apsupp/accounting.pdf', kind: 'article' },
      { title: 'PostgreSQL 16: Transaction isolation', url: 'https://www.postgresql.org/docs/16/transaction-iso.html', kind: 'official' },
      { title: 'PostgreSQL 16: Check constraints (limited to the row being written)', url: 'https://www.postgresql.org/docs/16/ddl-constraints.html', kind: 'official', locator: '5.4.1 Check Constraints' },
      { title: 'PostgreSQL 16: CREATE TRIGGER (constraint triggers, deferrable)', url: 'https://www.postgresql.org/docs/16/sql-createtrigger.html', kind: 'official' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 5, Value Objects' },
    ],
    estimatedSeconds: 1800,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: 'eb12873c02680a38' },
  },
  {
    id: 'patterns-applied-009',
    tags: ['low-level-design', 'rules-engine', 'pricing', 'specification', 'explainability', 'composition'],
    difficulty: 'intermediate',
    format: 'case-study',
    interaction: 'open',
    title: 'A composable discount rules engine whose results can be explained',
    prompt:
      'An online shop applies promotions at checkout: percentage off a category, "buy three, pay for two", a voucher code, free shipping above a threshold, and a loyalty discount. Marketing adds or changes about two promotions a month. Rules must be applied in a defined order (for example item discounts before voucher, voucher before shipping), some rules exclude each other, and the customer service team needs to answer "why did this order cost X?" for any past order.\n\nDesign the classes for the pricing module in Java. Describe the main types and responsibilities, the rule interface, how ordering and exclusions are expressed, how money and rounding are handled, how you make a result explainable, how you test it, and when you would stop writing rules in code and adopt a rules engine product.',
    rubric: [
      { id: 'rule-contract', text: 'Defines a small rule contract that takes a read-only pricing context and returns adjustments (not mutates shared state), so rules are independent and testable', weight: 3, level: 'must' },
      { id: 'ordering', text: 'Makes ordering explicit through phases or priorities that are data on the rule, not an accident of list order, and keeps the sequence deterministic', weight: 2, level: 'must' },
      { id: 'exclusions', text: 'Models exclusivity or stacking limits as a separate concept (a group or a resolver) rather than coupling rules to each other', weight: 2, level: 'senior' },
      { id: 'explanation', text: 'Returns a result that records every rule applied, its inputs and its amount, plus rules considered but not applied and why, and persists it with the order', weight: 3, level: 'senior' },
      { id: 'money', text: 'Uses exact decimal or minor-unit money with one explicit rounding point and rounding mode, and allocates discounts across lines so that the parts sum to the total', weight: 2, level: 'senior' },
      { id: 'testing', text: 'Tests each rule alone, tests combinations and the ordering with a few property-style invariants (the total never negative, idempotent evaluation), and replays past orders when rules change', weight: 2, level: 'senior' },
      { id: 'versioning', text: 'Handles changing rules over time: the rule set has a version or effective dates, the evaluation uses the order timestamp from an injected clock, and an order stores the rule version', weight: 2, level: 'staff' },
      { id: 'build-or-buy', text: 'States when a rules engine or a configuration-driven DSL is justified (non-engineers editing rules, hundreds of rules) and the cost of one (opaque behaviour, testing, performance)', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Implements the rules as a chain of `if` statements in one `calculatePrice` method that grows with each promotion',
      'Lets each rule mutate the basket directly so the result depends on hidden ordering',
      'Rounds after every rule and every line so totals drift by cents',
      'Can only report the final price and not the reasons',
      'Adopts a rules engine product first, before the number of rules and who edits them is known',
    ],
    explanation:
      'This is a place where a modest amount of structure pays: the rules are many, change often, and must be explained. The structure should come from what actually varies, which is the rule, and from what must be controlled, which is order and the audit trail.\n\n- **Rule contract.** A rule is a function from a context (basket, customer, voucher, evaluation time) to zero or more `Adjustment` values (a named amount, the scope it applies to, and the reason). Because rules read a context and return adjustments, they are independent of each other. They are tested one at a time and composed by the engine.\n- **Ordering.** Each rule declares a phase (`ITEM`, `BASKET`, `SHIPPING`) and a priority within it. The engine sorts by these, never by registration order. When rule B depends on the price after rule A, that is expressed by phases and by a running price in the context passed forward, not by rule B calling rule A.\n- **Exclusions and stacking.** A group concept (for example "voucher group, best one wins" or "at most one percentage discount per line") is applied by a resolver, not by the rules. The simplest resolver lets the first applicable rule in order take the group; a best-offer group needs the resolver to see every candidate before it chooses. Putting exclusivity inside each rule couples the rules to each other.\n- **Explainability.** The engine returns a `PricingResult` that contains the lines, the applied adjustments in order with their inputs, and rejected candidates with the reason (excluded by group, below threshold, expired). The result is stored with the order together with the rule set version, so "why did this cost X" is a lookup, not a reconstruction.\n- **Money.** Compute in minor units or `BigDecimal` with a defined scale. Round at one point with one mode, and when a basket-level discount is spread over lines, allocate the remainder so the parts sum to the whole.\n- **Time and versions.** Evaluation takes the instant from an injected clock, so promotions with date ranges are testable and replays use the original order time.\n\nA rules engine product is justified when non-developers must edit rules or when the count and interaction of rules exceeds what a team can reason about in code. The costs are real: behaviour is harder to test and debug, and performance and versioning become the product\'s problems.',
    productionImplications:
      'Pricing errors are customer-visible and often legal. Store the full explanation and rule version with each order so disputes and refunds can be handled without re-running possibly changed rules. Changing a rule must not change past orders, and replaying a sample of historical orders against a new rule set before release shows unintended effects. Be careful with concurrency on limited-use vouchers: the check and the redemption must be atomic, which is a database concern rather than a rule concern. Evaluate pricing in the same way at cart display and at checkout, otherwise customers see different totals.',
    misconceptions: [
      {
        claim: 'Each promotion should be a class in a Strategy hierarchy that the checkout selects with a switch.',
        correction:
          'Promotions are not alternatives: several apply to one order, in an order, subject to exclusions. They are composable rules evaluated by an engine, not one strategy chosen at run time.',
      },
      {
        claim: 'Rounding each discount to cents as it is applied is the safest approach.',
        correction:
          'Repeated rounding accumulates error and makes the total depend on the order of rules. Keep exact values and round once at a defined point, with allocation of remainders across lines.',
      },
    ],
    modelAnswer:
      'I would make the rule the unit of variation and keep the engine small and deterministic. A rule reads a read-only context and returns adjustments; it never mutates the basket or calls another rule. Each rule carries a phase and a priority as data, and the engine sorts by them.\n\nExclusions are handled by a small resolver that tracks which groups are already used, so rules stay independent; in the listing the first applicable rule in order wins a group, and a "best offer wins" group needs the resolver to see all candidates before choosing. The engine returns a result that records applied adjustments in order, with amounts and reasons, and the rejected candidates with why they were rejected. I store that result and the rule set version with the order, so customer service can answer "why" by reading it.' +
      java(code`
        public record PricingContext(Basket basket, Customer customer, Optional<Voucher> voucher,
                                     Instant evaluatedAt, Money runningTotal) {}

        public record Adjustment(String ruleId, Scope scope, Money amount, String reason) {}

        public enum Phase { ITEM, BASKET, SHIPPING }

        public interface PricingRule {
            String id();
            Phase phase();
            int priority();
            Optional<String> exclusiveGroup();                 // e.g. "voucher", empty if stackable
            List<Adjustment> propose(PricingContext ctx);      // pure: no mutation, no clock access
        }

        public record Rejected(String ruleId, String reason) {}

        public record PricingResult(Money total, List<LineResult> lines,
                                    List<Adjustment> applied, List<Rejected> rejected,
                                    String ruleSetVersion) {}

        public final class PricingEngine {
            private final List<PricingRule> rules;             // sorted by phase, then priority
            private final String version;

            public PricingEngine(Collection<PricingRule> rules, String version) {
                this.rules = rules.stream()
                        .sorted(Comparator.comparing(PricingRule::phase).thenComparingInt(PricingRule::priority)
                                .thenComparing(PricingRule::id))
                        .toList();
                this.version = version;
            }

            public PricingResult price(Basket basket, Customer customer, Optional<Voucher> voucher, Instant now) {
                var applied = new ArrayList<Adjustment>();
                var rejected = new ArrayList<Rejected>();
                var exclusions = new ExclusionResolver();          // remembers which groups are used up
                var running = basket.subtotal();
                for (PricingRule rule : rules) {
                    if (exclusions.blocks(rule)) {
                        rejected.add(new Rejected(rule.id(), "excluded by group " + rule.exclusiveGroup().orElse("")));
                        continue;
                    }
                    var ctx = new PricingContext(basket, customer, voucher, now, running);
                    List<Adjustment> proposed = rule.propose(ctx);
                    if (proposed.isEmpty()) continue;              // did not apply: the group stays free
                    for (Adjustment a : proposed) {
                        applied.add(a);
                        running = running.plus(a.amount());        // adjustments are negative for discounts
                    }
                    exclusions.record(rule);
                }
                return Allocator.toResult(basket, applied, rejected, version);
            }
        }
      `) +
      'The listing compiled against small stubs for the domain types and ran in a test `main` that checked ordering and exclusion; it is a sketch of the engine loop, and it records only exclusions as rejected candidates (reasons such as "below threshold" would have to come from the rules). Money is minor units, rounded once in the allocator, which spreads basket-level discounts over lines so the parts add up. I would test each rule alone, then ordering and exclusions, and replay recent orders against a new rule set before releasing it. I would consider a rules engine only if non-developers need to edit rules or the number of interacting rules gets beyond what the team can reason about.',
    followUps: [
      {
        prompt: 'Marketing wants a "best of" rule: apply either 20 percent off a category or a 10 euro voucher, whichever is cheaper for the customer. How does this fit?',
        difficulty: 'advanced',
        keyPoints: [
          'This is a selection among candidates, so it belongs in the group resolver, not inside one rule',
          'Rules in the same exclusive group propose adjustments; the resolver evaluates each and keeps the best for the customer',
          'The comparison needs the effect on the same running total, so it must be deterministic and tie-broken',
          'The rejected candidate is recorded with the reason "a better offer was applied"',
        ],
        modelAnswer:
          'I would put it in the group resolver. Both promotions are rules in one exclusive group; they propose their adjustments against the same running total, and the resolver keeps the one that gives the customer the lower price, with a fixed tie-break such as rule id. The losing candidate goes into the rejected list with the reason that a better offer applied, so the explanation shows it. Neither rule needs to know about the other.',
      },
      {
        prompt: 'Two weeks after a promotion change, finance finds that some old orders show a different explanation when re-priced. What went wrong, and how do you prevent it?',
        difficulty: 'expert',
        keyPoints: [
          'Re-pricing used the current rule set and the current time instead of the original ones',
          'Store the result and the rule set version with the order; do not recompute for history',
          'If re-pricing is needed, the engine takes the version and the original timestamp and loads that rule set',
          'Test by replaying a corpus of historical orders against the new version before release',
        ],
        modelAnswer:
          'The explanation was recomputed with today\'s rules and today\'s clock, so it no longer matches what the customer was charged. History should be read from the stored result, which includes the rule set version, rather than recomputed. If we ever need to recompute, the engine must load the rule set of that version and use the original order time. To catch such drift before release, I replay a corpus of past orders against the new version and review any differences.',
      },
    ],
    prerequisites: ['Specification and Strategy patterns', 'BigDecimal and rounding modes', 'Value allocation across lines', 'Deterministic ordering'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Specification (with Eric Evans)', url: 'https://martinfowler.com/apsupp/spec.pdf', kind: 'paper' },
      { title: 'Martin Fowler: Rules Engine', url: 'https://martinfowler.com/bliki/RulesEngine.html', kind: 'article' },
      { title: 'Patterns of Enterprise Application Architecture (Fowler)', kind: 'book', locator: 'Chapter 18, Money (value allocation)' },
    ],
    estimatedSeconds: 1500,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: 'd5a64d2194e0c77e' },
  },
  {
    id: 'patterns-applied-010',
    tags: ['low-level-design', 'idempotency', 'http-api', 'request-fingerprint', 'replay', 'concurrency'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'An idempotency-key store for a payment-creating HTTP endpoint',
    prompt:
      'An HTTP endpoint `POST /payments` creates a payment. Clients send an `Idempotency-Key` header and retry on timeouts and network errors, sometimes while the first request is still running. Design the idempotency component, a Java library used by many endpoints, with these requirements:\n\n- the same key with the same request returns the original response, status code and body, without creating a second payment;\n- the same key with a different request is rejected;\n- a second request that arrives while the first is still in progress must not run the operation concurrently;\n- if the server crashes midway, the key must not be stuck forever;\n- keys expire after 24 hours;\n- the store is a shared relational database, and the business write is in the same database.\n\nDescribe the types and their responsibilities, the store contract, the states and transitions, what a request fingerprint contains, how the component integrates with the handler, how crashes and concurrency are handled, and what changes if the business operation calls an external payment provider.',
    rubric: [
      { id: 'atomic-claim', text: 'Claims a key with an atomic insert-if-absent (unique constraint), so exactly one request owns it and others see an existing record', weight: 3, level: 'must' },
      { id: 'states', text: 'Defines states (in progress, completed) with the stored response, and the outcomes for a repeat request: replay, conflict because in progress, or mismatch', weight: 3, level: 'must' },
      { id: 'fingerprint', text: 'Stores a fingerprint of the request (method, path, relevant headers and a hash of the canonical body) and compares it on reuse, returning an error for a different request', weight: 2, level: 'must' },
      { id: 'same-transaction', text: 'When the business write is in the same database, commits the business change and the completed record in one transaction, so there is no state where one exists without the other', weight: 3, level: 'senior' },
      { id: 'crash-recovery', text: 'Uses a lock timeout or lease on in-progress records so a crashed request can be retaken, and explains how the retry stays safe (transaction rollback or business-level idempotency)', weight: 3, level: 'senior' },
      { id: 'replay', text: 'Replays the stored status, body and relevant headers, marks the response as a replay, and decides what to do with failed responses (cache deterministic errors, not transient failures)', weight: 2, level: 'senior' },
      { id: 'external-call', text: 'For an external provider, passes a derived idempotency key to the provider, records progress between steps, and explains why a local transaction cannot make the remote call atomic', weight: 3, level: 'staff' },
      { id: 'expiry', text: 'Expires keys with a cleanup job and explains the scope of a key (per client or tenant) so one client cannot read or collide with another\'s', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Checks whether the key exists with a `SELECT` and inserts afterwards, allowing two requests to both proceed',
      'Stores the key only after the operation succeeded, so concurrent duplicates both run',
      'Ignores the request body and returns the first response for the same key regardless of content',
      'Leaves in-progress records with no timeout, so a crash blocks the key until expiry',
      'Uses a global key namespace across all clients',
      'Claims the component makes an external provider call exactly once',
    ],
    explanation:
      'Idempotency keys let clients retry safely. The component is a small state machine over a table, and its correctness depends on atomic claiming.\n\n- **Atomic claim.** A table keyed by `(client_id, key)` with columns for the fingerprint, state, response, lock expiry and creation time. The first step of a request is `INSERT ... ON CONFLICT DO NOTHING`. If one row was inserted, this request owns the key. Otherwise it reads the existing row. A check-then-insert has a race where two requests both see no row.\n- **Outcomes for an existing row.** If the fingerprints differ, return a 422 style error: the client reused a key for a different request. If the state is completed, replay the stored response. If it is in progress and the lock has not expired, return a 409 conflict, optionally with `Retry-After`; the second request must not run concurrently. If the lock has expired, the owner presumably crashed and the request may take over.\n- **Fingerprint.** Method, path and a hash of the canonical request body, plus any headers that change the meaning. Hashing a canonical form (sorted keys, no insignificant whitespace) avoids false mismatches from formatting.\n- **Same-database case.** The handler runs inside one database transaction that includes the claim, the business write and the update to `completed` with the response. Either all of it is committed or none, and a crash leaves no in-progress record behind because the transaction rolled back. A concurrent duplicate blocks on the unique index until the first transaction finishes, then sees the result. This is the simplest correct form, assuming PostgreSQL\'s default READ COMMITTED isolation. In this form another transaction never sees an in-progress row, so the `InProgress` outcome and the lock expiry only matter in the variant where the claim is committed on its own first. The cost is a long transaction when the business write is slow.\n- **External provider.** A local transaction cannot make a remote call atomic. If the process crashes after the provider charged but before the local commit, a retry must not charge again. So the key is passed to the provider (a derived key, stable per payment attempt), progress is recorded in steps (`provider_called` with the provider reference) and a retry resumes from the last recorded step. The guarantee depends on the provider honouring its own idempotency key.\n- **Replay of errors.** Deterministic errors (a validation failure) can be replayed. Transient server failures should release the key so that the client can retry for real.\n\nThe IETF Internet-Draft for the `Idempotency-Key` header (a draft, not a standard) describes the same semantics: 422 for a key reused with a different payload and 409 for a request that arrives while the first is still being processed.',
    productionImplications:
      'The unique index is the actual concurrency control, so the design depends on a database that enforces it. Scope keys per client or tenant: global keys allow one client to collide with or learn about another\'s requests. Retention of 24 hours means a cleanup job and an index on creation time. Stored responses can contain personal data, so apply the same retention and access rules as the primary data. Monitor the rate of replays, conflicts and mismatches: a rising conflict rate suggests clients retrying too aggressively or handlers that are too slow, and mismatches point to client bugs. Choose the in-progress lock timeout greater than the longest legitimate request, otherwise a slow request is taken over while still running.',
    misconceptions: [
      {
        claim: 'Looking the key up first and inserting it if it does not exist is enough.',
        correction:
          'Two concurrent requests can both find nothing and both proceed. The claim must be a single atomic operation backed by a unique constraint.',
      },
      {
        claim: 'A repeated request with the same key should always return the stored response.',
        correction:
          'Only if the request is the same. A different payload under the same key is a client error and must be rejected, otherwise the client silently believes a different operation happened.',
      },
      {
        claim: 'Idempotency keys make an external payment provider call exactly-once.',
        correction:
          'They make the local side repeat-safe. The remote call can still run twice unless the provider also honours an idempotency key that we pass on and keep stable across retries.',
      },
    ],
    modelAnswer:
      'I would build it around one table keyed by client and key, with the fingerprint, state, stored response and a lock expiry, and a store whose first operation is an atomic insert-if-absent. That insert is the concurrency control: exactly one request owns the key.\n\nFor an existing record there are three outcomes. Different fingerprint is a mismatch error. Completed is a replay of the stored status and body. In progress with a valid lock is a conflict, so the duplicate never runs concurrently, and an expired lock lets a new request take over. When the business write is in the same database, the claim, the write and the completion record are one transaction, so a crash leaves nothing half done.' +
      java(code`
        public record IdempotencyKey(String clientId, String key) {}

        public record Fingerprint(String value) {
            public static Fingerprint of(String method, String path, byte[] canonicalBody) {
                MessageDigest d = sha256();
                d.update((method + "\n" + path + "\n").getBytes(StandardCharsets.UTF_8));
                d.update(canonicalBody);
                return new Fingerprint(HexFormat.of().formatHex(d.digest()));
            }

            private static MessageDigest sha256() {
                try { return MessageDigest.getInstance("SHA-256"); }
                catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
            }
        }

        public record StoredResponse(int status, Map<String, String> headers, byte[] body) {
            StoredResponse withHeader(String name, String value) {
                Map<String, String> h = new HashMap<>(headers);
                h.put(name, value);
                return new StoredResponse(status, h, body);
            }
            static StoredResponse conflict(Duration retryAfter) {
                return new StoredResponse(409, Map.of("Retry-After", String.valueOf(retryAfter.toSeconds())), new byte[0]);
            }
            static StoredResponse unprocessable(String message) {
                return new StoredResponse(422, Map.of(), message.getBytes(StandardCharsets.UTF_8));
            }
        }

        public sealed interface Claim {
            record Owned() implements Claim {}                              // this request runs the operation
            record Replay(StoredResponse response) implements Claim {}      // finished earlier
            record InProgress(Duration retryAfter) implements Claim {}      // someone else is running it
            record Mismatch() implements Claim {}                           // same key, different request
        }

        public interface IdempotencyStore {
            // INSERT ... ON CONFLICT DO NOTHING, then inspect the existing row if nothing was inserted.
            Claim claim(IdempotencyKey key, Fingerprint fp, Duration lockFor);
            void complete(IdempotencyKey key, StoredResponse response);     // same transaction as the business write
            void release(IdempotencyKey key);                               // transient failure: let a retry run
            int deleteExpired(Instant olderThan);
        }

        public final class IdempotencyFilter {
            private final IdempotencyStore store;
            private final TransactionTemplate tx;

            public IdempotencyFilter(IdempotencyStore store, TransactionTemplate tx) {
                this.store = store;
                this.tx = tx;
            }

            public StoredResponse handle(IdempotencyKey key, Fingerprint fp, Supplier<StoredResponse> operation) {
                return tx.execute(status -> {
                    Claim c = store.claim(key, fp, Duration.ofSeconds(60));
                    if (c instanceof Claim.Replay r) {
                        return r.response().withHeader("Idempotent-Replayed", "true");
                    } else if (c instanceof Claim.InProgress p) {
                        return StoredResponse.conflict(p.retryAfter());
                    } else if (c instanceof Claim.Mismatch) {
                        return StoredResponse.unprocessable("key reused with a different request");
                    }
                    StoredResponse response = operation.get();          // Owned: business write, same transaction
                    store.complete(key, response);
                    return response;
                });
            }
        }
      `) +
      'The listing compiled against a stub for Spring\'s `TransactionTemplate` and ran in a test `main` against an in-memory store that mimics the contract (replay, mismatch, in-progress); no database was involved, so the SQL behaviour is from the PostgreSQL documentation and not from a run. If the operation calls an external provider, the single transaction no longer covers it, so I would pass a derived idempotency key to the provider, record progress after the provider call, and let a retry resume from the recorded step. Expiry is a periodic delete, and keys are always scoped by client.',
    followUps: [
      {
        prompt: 'The first request is slow and the client\'s retry arrives while it is still running. With the single-transaction design, what does the second request experience, and what would you tune?',
        difficulty: 'advanced',
        keyPoints: [
          'The second insert blocks on the unique index until the first transaction commits or rolls back',
          'After the first commits it sees the existing completed row and replays; after a rollback it can claim the key',
          'A bounded lock timeout turns an indefinite wait into a conflict response',
          'Long transactions hold connections, so keep the business write short and consider the in-progress record committed separately for slow operations',
        ],
        modelAnswer:
          'The database makes the second insert wait on the unique index until the first transaction finishes. If the first commits, the second sees a completed record and replays the response, and if it rolls back, the second claims the key and runs. I would set a lock timeout so that the wait becomes a 409 with `Retry-After` rather than holding a connection indefinitely. For genuinely slow operations I would commit the in-progress record in its own short transaction and use the lease, because holding one transaction open for a long time is expensive.',
      },
      {
        prompt: 'The operation calls a payment provider. The process crashes after the provider returned success but before your database commit. Walk through what the client and your system see on retry, and how you keep the customer from being charged twice.',
        difficulty: 'expert',
        keyPoints: [
          'The local transaction rolled back, so there is no completed record and no business record; the provider has a charge',
          'The retry claims the key and calls the provider with the same derived idempotency key, so the provider returns the original result',
          'Record a "provider called" step in its own transaction with the provider reference before the final commit, so recovery can resume',
          'A reconciliation job comparing provider charges with local payments detects any case that slipped through, for example after the provider\'s key expiry',
        ],
        modelAnswer:
          'After the crash my database has nothing for that payment, but the provider has a charge. The client retries, my component claims the key as new, and calls the provider with the same derived idempotency key, so the provider returns the original charge instead of a new one, and I commit the business write and the completed record. To make recovery more robust I record the provider reference in its own transaction right after the call, so a retry can resume from there. I still run a reconciliation job against the provider, because their idempotency window is limited and I want to find anything that slipped through.',
      },
    ],
    prerequisites: ['Unique constraints and INSERT ON CONFLICT', 'HTTP semantics of POST and retries', 'Database transactions', 'Request canonicalisation'],
    versions: [{ tech: 'PostgreSQL', range: '9.5 and later', note: 'INSERT ... ON CONFLICT DO NOTHING is available in all versions in the supported range' }],
    references: [
      { title: 'IETF Internet-Draft (draft-ietf-httpapi-idempotency-key-header-09, not an RFC): The Idempotency-Key HTTP Header Field', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/', kind: 'spec', locator: 'Sections 2.4, 2.6, 2.7' },
      { title: 'RFC 9110: HTTP Semantics (idempotent methods)', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#name-idempotent-methods', kind: 'spec' },
      { title: 'PostgreSQL 16: INSERT ... ON CONFLICT', url: 'https://www.postgresql.org/docs/16/sql-insert.html', kind: 'official' },
    ],
    estimatedSeconds: 1800,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: 'ba22ed067fd2b935' },
  },
  {
    id: 'patterns-applied-011',
    tags: ['low-level-design', 'feature-flags', 'rollout', 'hashing', 'kill-switch', 'caching'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A feature-flag evaluation library with percentage rollout',
    prompt:
      'Design the client-side evaluation library of a feature-flag system for Java services. Flag definitions are authored elsewhere and delivered as JSON by a configuration service. The library must:\n\n- evaluate a flag for a context (a user id, a tenant, a country and other attributes) with targeting rules such as "tenant in this list" or "country equals DE";\n- support a percentage rollout (for example 20 percent of users) that is stable: the same user always gets the same result for a flag, and raising 20 to 30 percent only adds users;\n- keep serving evaluations if the configuration service is down;\n- support a kill switch that turns a flag off for everyone quickly;\n- add almost no latency to a request, and be testable.\n\nDescribe the main types and responsibilities, the evaluation algorithm and its order, how stable bucketing works, how the local cache is updated, what happens when a flag is missing or the data is stale, and what you would change to support experiments with several variants.',
    rubric: [
      { id: 'pure-evaluator', text: 'Makes evaluation a pure function of an immutable flag snapshot and a context, with no I/O on the evaluation path', weight: 3, level: 'must' },
      { id: 'order', text: 'Defines a fixed evaluation order: kill switch or disabled flag first, then individual overrides, then rules in order, then the rollout, then the default', weight: 3, level: 'must' },
      { id: 'stable-hash', text: 'Buckets with a stable hash of the flag key (or a salt) and the user id, mapped to a fixed range, so results are deterministic and raising the percentage is monotonic; and avoids correlated buckets across flags', weight: 3, level: 'senior' },
      { id: 'snapshot', text: 'Holds the whole configuration in an atomically swapped immutable snapshot (for example an `AtomicReference`) updated by a background poller or stream, so readers never see a partial update', weight: 3, level: 'senior' },
      { id: 'resilience', text: 'Serves the last known good snapshot when the service is unavailable, defines a default for missing flags, and reports staleness as a metric', weight: 2, level: 'senior' },
      { id: 'testability', text: 'Needs no clock or network in the evaluator; tests use fixed snapshots and contexts, including a distribution test of the hash', weight: 2, level: 'senior' },
      { id: 'kill-switch-latency', text: 'Treats the kill switch as time-critical: faster propagation (streaming or short poll), and explains the residual delay and what bounds it', weight: 2, level: 'staff' },
      { id: 'variants', text: 'For multivariate experiments, extends bucketing to weighted variants over the same hash range, keeps assignment stable, and discusses logging exposures and sample-ratio problems', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Calls the configuration service on every evaluation',
      'Uses `Math.random()` for the rollout, so a user flips between on and off',
      'Uses the user id alone for the hash, so the same users fall into the low buckets of every flag',
      'Uses `String.hashCode()` modulo 100 and does not realise it is weakly distributed and not guaranteed identical across other language clients',
      'Replaces flag objects in the map one by one, so a request can see a mix of old and new flags',
      'Throws an exception to the business code when a flag is missing',
    ],
    explanation:
      'A flag library has a narrow job on the hot path and a more demanding one in the background. Keeping these separate is the main design decision.\n\n- **Evaluation is pure.** `Evaluator.evaluate(snapshot, flagKey, context)` reads an immutable snapshot and returns a value with a reason. It performs no network or disk access, takes no locks, and does not read the clock, so it adds microseconds and is trivial to test with fixed inputs.\n- **Order.** A defined order makes behaviour predictable and the kill switch dependable: (1) if the flag is off or killed, return the off value; (2) explicit per-user or per-tenant overrides; (3) targeting rules in the authored order, first match wins; (4) percentage rollout; (5) the default. The result carries a reason such as `KILL_SWITCH`, `RULE:3`, `ROLLOUT` or `DEFAULT`, which is the explainability developers need when debugging.\n- **Stable bucketing.** Compute a hash of `flagKey + ":" + salt + ":" + userId` with a hash function that has good distribution and is specified (for example MurmurHash3 or the first bytes of SHA-256), map it to `[0, 10000)`, and the user is in the rollout if their bucket is below `percentage * 100`. The same input always gives the same bucket, and raising the percentage only admits more users. Including the flag key (or a per-flag salt) means different flags use different user orderings, otherwise the same 20 percent of users would be the guinea pigs for every flag. `String.hashCode()` is specified in Java but weak, and it does not match other languages unless every client implements it.\n- **Snapshot.** The poller or stream builds a complete new immutable snapshot and swaps it into an `AtomicReference`. Readers get the old or the new snapshot in full, never a mixture. On failure, keep serving the previous one.\n- **Missing and stale.** The caller passes a default, so a missing flag returns it. Emit the age of the snapshot as a metric so staleness is visible.\n- **Kill switch.** It is only as fast as propagation. With a 60 second poll the worst case is about a minute; a streaming connection reduces it to seconds, and the residual delay should be documented.\n\nMultivariate experiments extend the same idea: weights partition the bucket range into variants, and the library logs an exposure event so that analysis can match assignments with outcomes.',
    productionImplications:
      'Flags are production configuration that can take a service down, so the safe-failure behaviour is part of the contract: the last known good snapshot and explicit defaults mean that an outage of the flag service degrades to the previous configuration rather than an error. Rollout changes need audit and a way to see which users are affected. A hash change (a different salt or function) reshuffles every user, so treat it as a migration. Remove flags when a rollout finishes; stale flags accumulate as dead code paths. Cardinality matters for exposure logging: logging every evaluation is expensive, so log on assignment or sample.',
    misconceptions: [
      {
        claim: 'Random assignment per request is a valid percentage rollout.',
        correction:
          'It gives the right proportion of requests but the same user flips between variants, which breaks session consistency and makes experiments unusable. Rollouts need deterministic per-user bucketing.',
      },
      {
        claim: 'Hashing only the user id is enough for bucketing.',
        correction:
          'Then every flag selects the same users for low percentages. Include the flag key or a salt so that bucket assignments are independent across flags.',
      },
      {
        claim: 'A cache with a TTL is the right way to keep flags fresh.',
        correction:
          'A background refresh that swaps a complete snapshot avoids evaluations ever waiting on the network and avoids partial states. TTL expiry on individual entries causes misses on the request path.',
      },
    ],
    modelAnswer:
      'I would keep the request path completely free of I/O. Evaluation is a pure function of an immutable snapshot and a context: it returns the value and a reason. A background component fetches the full configuration, builds a new snapshot and swaps it in an `AtomicReference`, so readers never see a partial update, and on failure the library keeps serving the last good snapshot and reports its age.\n\nThe order is fixed: kill switch or disabled flag, explicit overrides, targeting rules in authored order, percentage rollout, then the default. For stable bucketing I hash the flag key, a salt and the user id with a specified hash, map it to a number from 0 to 9999, and compare it with the rollout percentage, so raising the percentage only adds users and different flags pick different users.' +
      java(code`
        public record Context(String userId, String tenantId, Map<String, String> attributes) {}

        public record Evaluation<T>(T value, String reason) {}

        public sealed interface Condition permits AttributeEquals, InSet {
            boolean matches(Context ctx);
        }
        public record AttributeEquals(String attribute, String expected) implements Condition {
            public boolean matches(Context ctx) { return expected.equals(ctx.attributes().get(attribute)); }
        }
        public record InSet(String attribute, Set<String> allowed) implements Condition {
            public boolean matches(Context ctx) {
                String value = ctx.attributes().get(attribute);
                return value != null && allowed.contains(value);   // Set.of(...).contains(null) throws
            }
        }

        public record Rule(List<Condition> allOf, boolean value) {}

        public record Flag(String key, boolean enabled, boolean killed, String salt,
                           Map<String, Boolean> userOverrides, List<Rule> rules,
                           int rolloutBasisPoints, boolean defaultValue) {}

        public record Snapshot(long version, Instant fetchedAt, Map<String, Flag> flags) {}

        public final class Evaluator {
            public static Evaluation<Boolean> evaluate(Snapshot snap, String key, Context ctx, boolean fallback) {
                Flag f = snap.flags().get(key);
                if (f == null) return new Evaluation<>(fallback, "MISSING");
                if (f.killed() || !f.enabled()) return new Evaluation<>(false, "KILL_SWITCH_OR_OFF");
                Boolean override = ctx.userId() == null ? null : f.userOverrides().get(ctx.userId());
                if (override != null) return new Evaluation<>(override, "OVERRIDE");
                for (int i = 0; i < f.rules().size(); i++) {
                    Rule r = f.rules().get(i);
                    if (r.allOf().stream().allMatch(c -> c.matches(ctx))) return new Evaluation<>(r.value(), "RULE:" + i);
                }
                if (ctx.userId() != null && bucket(f, ctx.userId()) < f.rolloutBasisPoints()) {
                    return new Evaluation<>(true, "ROLLOUT");
                }
                return new Evaluation<>(f.defaultValue(), "DEFAULT");
            }

            static int bucket(Flag f, String userId) {
                try {
                    byte[] d = MessageDigest.getInstance("SHA-256")
                            .digest((f.key() + ":" + f.salt() + ":" + userId).getBytes(StandardCharsets.UTF_8));
                    long first = Integer.toUnsignedLong(ByteBuffer.wrap(d).getInt());
                    return (int) (first % 10_000);
                } catch (NoSuchAlgorithmException e) {
                    throw new IllegalStateException(e);
                }
            }
        }

        public final class FlagClient {
            private final AtomicReference<Snapshot> current;
            private final SnapshotSource source;                // HTTP or stream, used by the poller only

            public FlagClient(Snapshot initial, SnapshotSource source) {
                this.current = new AtomicReference<>(initial);
                this.source = source;
            }

            public boolean isEnabled(String key, Context ctx, boolean fallback) {
                return Evaluator.evaluate(current.get(), key, ctx, fallback).value();
            }

            void refresh() {                                    // runs on a background thread
                try { current.set(source.fetchAll()); }
                catch (Exception e) { /* keep the last good snapshot, count the failure */ }
            }
        }
      `) +
      'The listing compiled against a stub `SnapshotSource` and ran in a test `main` (evaluation order, stable and monotonic bucketing, a distribution check, snapshot swap and a failed refresh); it is a sketch of the evaluator, not a complete SDK. A hand-rolled library is one option; adopting an OpenFeature-compatible SDK and writing only a provider is the alternative when the organisation already has a flag service. The kill switch is only as fast as propagation, so I would use a streaming connection or a short poll for it and document the worst-case delay. For several variants I would split the same hash range by weights and log an exposure event on first assignment.',
    followUps: [
      {
        prompt: 'The flag service is down for 20 minutes during a rollout from 20 to 50 percent, and a bad deploy needs the kill switch. What happens, and what could you have designed differently?',
        difficulty: 'advanced',
        keyPoints: [
          'Services keep serving the last good snapshot, so the 50 percent change does not arrive, and neither does the kill switch',
          'The kill switch cannot reach clients while the control plane is down',
          'Mitigations: a secondary distribution path (CDN or object store snapshot), a local override mechanism through environment or admin endpoint, and the ability to roll back by deploying',
          'Alert on snapshot age so the situation is known immediately',
        ],
        modelAnswer:
          'Clients keep using the last good snapshot, so the rollout stays at 20 percent, which is safe, but a kill switch also cannot reach them, which is the real weakness. I would make the control plane less of a single point of failure by publishing snapshots through a second path such as an object store behind a CDN that clients can poll, and by giving each service a local override, an admin endpoint or config, that operators can use in an emergency. A snapshot age alert would have told us within a minute that updates were not arriving.',
      },
      {
        prompt: 'Product wants to run a 50/50 experiment and keep users in their assigned variant even when the rollout percentage of the surrounding feature changes. How do you keep assignments stable, and what can still go wrong?',
        difficulty: 'expert',
        keyPoints: [
          'Use a separate hash range or salt for the experiment so assignment does not depend on the rollout percentage',
          'Assign by weighted ranges over the same stable hash, and never change the salt or weights of a running experiment',
          'Log exposure at first evaluation, with the variant and the flag version',
          'Risks: changing weights mid-experiment, users with several identifiers, and sample-ratio mismatch from filtering or logging loss',
        ],
        modelAnswer:
          'I would give the experiment its own salt and assign variants by weighted ranges over the stable hash of that salt and the user id, independent of the feature rollout percentage, so changing the rollout does not move users between variants. A running experiment must never change its salt or weights, since that reassigns users. I log an exposure event with the variant and the flag version when a user first evaluates it. What can still go wrong is users with several identifiers, such as logged out and logged in, and loss in the exposure logging, which shows up as a sample ratio mismatch between the planned 50/50 and the observed split.',
      },
    ],
    prerequisites: ['Hash functions and distribution', 'Immutable snapshots and AtomicReference', 'Strategy and Specification patterns', 'Graceful degradation'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Feature Toggles', url: 'https://martinfowler.com/articles/feature-toggles.html', kind: 'article' },
      { title: 'OpenFeature specification: Flag evaluation API', url: 'https://openfeature.dev/specification/sections/flag-evaluation', kind: 'spec', locator: 'Requirements 1.4.3 to 1.4.10 (evaluation details, default value on error)' },
      { title: 'MessageDigest (Java SE 17 API)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/security/MessageDigest.html', kind: 'official' },
    ],
    estimatedSeconds: 1800,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['compiled', 'executed', 'output', 'explanation', 'rubric', 'claims'], limitations: 'The design advice (responsibilities, coupling, alternatives, trade-offs) is judgement and was read for balance, not verified. Database behaviour and SQL come from the PostgreSQL documentation, not from a run against a database.', fingerprint: 'c2d52affe89e9489' },
  },
])

export default [...creationalStructural, ...behavioral, ...appliedJudgement]
