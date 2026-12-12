import { code, defineQuestions } from '@/content/define'

export default defineQuestions('concurrency', 'memory-model', [
  {
    id: 'concurrency-jmm-001',
    tags: ['double-checked-locking', 'volatile', 'safe-publication', 'happens-before'],
    difficulty: 'advanced',
    format: 'concurrency-issue',
    interaction: 'line-select',
    title: 'Lazy initialisation with double-checked locking',
    prompt:
      '`RateTableHolder.get()` is called from many threads. Occasionally a thread receives a `RateTable` whose `rates` field is `null`, although the constructor always assigns it.\n\nSelect the **one line** that must change to make this class correct.',
    snippet: {
      language: 'java',
      code: code`
        public final class RateTableHolder {
            private static RateTable instance;

            public static RateTable get() {
                RateTable local = instance;
                if (local == null) {
                    synchronized (RateTableHolder.class) {
                        local = instance;
                        if (local == null) {
                            instance = local = new RateTable(loadRates());
                        }
                    }
                }
                return local;
            }
        }

        class RateTable {
            private Map<String, BigDecimal> rates;   // not final

            RateTable(Map<String, BigDecimal> rates) {
                this.rates = rates;
            }
        }
      `,
    },
    answer: [2],
    lineNotes: {
      '5': 'This unsynchronized read is the point of the idiom. It is only broken because the field it reads is not volatile.',
      '7': 'The lock is correct and necessary: it guarantees that only one thread constructs the instance.',
      '10': 'The assignment is where the reference is published. The fix is not here but in how the field is declared.',
      '19': 'Making `rates` final would also make this particular class safe through final-field semantics, but the question asks for the fix to the holder, and the idiom should not depend on the published type.',
    },
    explanation:
      'The field must be declared `private static volatile RateTable instance;`.\n\nThe first read of `instance` (line 5) happens **without the lock**. Without `volatile` there is no happens-before relationship between the writing thread\'s assignment and that read, so the reading thread is allowed to see the reference **before** it can see the writes made by the constructor. It then returns an object whose non-final fields still hold their default values.\n\n`volatile` fixes this: a write to a volatile field happens-before every subsequent read of it, and everything the writing thread did before that write, including the constructor\'s field assignments, becomes visible to the reader.\n\nThe local variable is a deliberate optimisation: it limits the fast path to a single volatile read.',
    productionImplications:
      'This bug is close to impossible to reproduce in tests and depends on the JIT compiler, the CPU architecture and timing, which is why it survives for years and then appears as a rare `NullPointerException` under load on new hardware. Prefer idioms that need no reasoning: the initialisation-on-demand holder class for static singletons, or `ConcurrentHashMap.computeIfAbsent` and memoizing suppliers for keyed lazy values. In Spring applications a singleton bean usually removes the need for hand-written lazy initialisation altogether.',
    misconceptions: [
      {
        claim: 'The `synchronized` block makes the whole method thread-safe.',
        correction: 'It protects only the code inside it. The first check deliberately runs outside the lock, and that read needs its own visibility guarantee.',
      },
      {
        claim: 'A reference is assigned only after the constructor has finished, so another thread cannot see a half-built object.',
        correction:
          'Within one thread, yes. Across threads without a happens-before edge, the Java Memory Model allows the reference to be observed before the constructor\'s writes.',
      },
    ],
    modelAnswer:
      'The field has to be volatile. The first null check runs outside the lock, so without volatile there is no happens-before edge between the thread that assigns the instance and the thread that reads it. The reader can see a non-null reference and still not see the constructor\'s writes, which is the null rates field. Declaring the field volatile makes the write happen-before later reads, and that carries the constructor\'s writes with it. Honestly, I would not write this by hand: for a static singleton I would use the holder-class idiom, which gets lazy and safe initialisation from class loading.',
    followUps: [
      {
        prompt: 'Rewrite this without `volatile` or explicit locking.',
        difficulty: 'intermediate',
        keyPoints: [
          'Initialisation-on-demand holder: a private static nested class with a static final field',
          'Class initialisation is lazy and guarded by the JVM, giving safe publication',
          'An enum singleton is an alternative when lazy loading is not required',
        ],
      },
      {
        prompt: 'Why does making all fields of `RateTable` final also remove the symptom, and why is that a weaker fix?',
        difficulty: 'expert',
        keyPoints: [
          'Final-field semantics: a thread that obtains a reference to a properly constructed object sees its final fields initialised, even through a data race',
          'It depends on the published class, which the holder does not control',
          'Threads may still see null and take the lock more often than necessary, though correctness holds',
          'The guarantee covers only what is reachable through final fields as of the end of construction',
        ],
      },
    ],
    prerequisites: ['synchronized', 'Happens-before', 'volatile semantics'],
    versions: [{ tech: 'Java', range: '5+', note: 'The JSR-133 memory model made volatile double-checked locking correct.' }],
    references: [
      { title: 'Java Language Specification, section 17.4: Memory Model', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4', kind: 'spec' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 16.2.4, Double-checked locking' },
      { title: 'Aleksey Shipilëv: Safe Publication and Safe Initialization in Java', url: 'https://shipilev.net/blog/2014/safe-public-construction/', kind: 'article' },
    ],
    hints: ['Which read of `instance` happens without holding the lock?', 'What does the Java Memory Model guarantee about a plain field read in another thread?'],
    estimatedSeconds: 120,
    review: { status: 'verified', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'concurrency-jmm-002',
    tags: ['volatile', 'atomicity', 'visibility', 'lost-update'],
    difficulty: 'intermediate',
    format: 'concurrency-issue',
    interaction: 'line-select',
    title: 'A request counter that comes up short after a load test',
    prompt:
      'A load test sends exactly 2,000,000 requests through 64 threads. Statistics stay enabled for the whole run and nothing calls `reconfigure`. Afterwards `requests()` returns 1,987,344.\n\nSelect the **one line** where the missing updates are lost.',
    snippet: {
      language: 'java',
      code: code`
        public class GatewayStats {
            private volatile boolean enabled = true;
            private volatile long requests;
            private final AtomicLong errors = new AtomicLong();
            private volatile Limits limits = Limits.defaults();

            public void onRequest() {
                if (!enabled) {
                    return;
                }
                requests++;
            }

            public void onError() {
                errors.incrementAndGet();
            }

            public void reconfigure(Limits newLimits) {
                limits = newLimits;        // Limits is immutable
            }

            public long requests() {
                return requests;
            }
        }
      `,
    },
    answer: [11],
    lineNotes: {
      '3': 'The declaration will change as part of the fix, but nothing is lost here. `volatile` does what it promises: every read sees the latest completed write.',
      '8': 'Reading a volatile flag that another thread sets is the textbook correct use of `volatile`: one write that does not depend on the current value.',
      '15': '`incrementAndGet` is a single atomic read-modify-write, implemented with compare-and-swap. This counter is exact.',
      '19': 'Replacing a reference to an immutable object is one write. Readers see either the old or the new `Limits`, never a mixture.',
      '23': 'A single volatile read is atomic and returns the latest written value. The value it reads is already short.',
    },
    explanation:
      '`requests++` is not one action. It is a **read**, an **addition** and a **write**. `volatile` makes each individual read and write visible to other threads, but it does not make the three steps indivisible.\n\nTwo threads can both read 41, both compute 42 and both write 42. Two requests were handled and the counter moved by one. With 64 threads this happens thousands of times in a run, which is exactly the shortfall observed.\n\nThe distinction is **visibility versus atomicity**. `volatile` solves visibility (and ordering). A compound action that depends on the current value needs atomicity: `AtomicLong.incrementAndGet()`, a `LongAdder`, or a lock around the update.\n\n`volatile` alone is sufficient when a write does not depend on the previous value (the `enabled` flag, the `limits` snapshot) or when only one thread ever writes.',
    productionImplications:
      'Lost updates on counters are silent: nothing throws, the numbers are just a little low, and the error grows with concurrency, so it shows up in production and not in a single-threaded unit test. When the counter feeds billing, quotas or rate limits the drift becomes a correctness problem. Static analysis catches the simple cases (Error Prone and SpotBugs both flag non-atomic operations on volatile fields). For metrics, prefer the counter types of a metrics library, which are built on `LongAdder`.',
    misconceptions: [
      {
        claim: '`volatile` makes operations on the field thread-safe.',
        correction:
          'It makes single reads and single writes visible and ordered. Any operation that reads and then writes based on what it read (`++`, `+=`, check-then-set) can still interleave with another thread.',
      },
      {
        claim: 'A lost update needs a visibility problem, so it cannot happen on a volatile field.',
        correction:
          'Both threads can see perfectly fresh values and still overwrite each other. The loss comes from the gap between the read and the write, not from stale data.',
      },
    ],
    modelAnswer:
      'The increment on the volatile field is where the updates go missing. Plus-plus is a read, an add and a write, and volatile only guarantees that each read and write is visible, not that the three happen as a unit. Two threads read the same value, both add one, both write, and one increment is gone. I would make the field an AtomicLong, or a LongAdder since this is a write-heavy statistic that is read rarely. The other volatile fields are fine: the enabled flag and the limits reference are plain overwrites that do not depend on the previous value, which is exactly the case volatile is meant for.',
    followUps: [
      {
        prompt: 'What are the options for fixing the counter, and how do you choose between them?',
        difficulty: 'intermediate',
        keyPoints: [
          'AtomicLong: exact, lock-free, also gives an atomic incrementAndGet result',
          'LongAdder: better throughput under heavy write contention, sum() is not an atomic snapshot',
          'synchronized or a lock: needed when several fields must change together',
          'Choose by what must be atomic and by the read/write ratio, not by habit',
        ],
      },
      {
        prompt: 'A reviewer suggests keeping `volatile long requests` because only one thread, a single event-loop thread, ever calls `onRequest`. Is that correct?',
        difficulty: 'advanced',
        keyPoints: [
          'Yes: with a single writer there is no competing read-modify-write to interleave with',
          'volatile is still needed so that reader threads see the value',
          'The single-writer assumption must be enforced or documented, because the code breaks silently when a second writer appears',
        ],
      },
      {
        prompt: 'If `requests` were a plain `long` (not volatile), what additional problem does the Java Language Specification allow besides stale reads?',
        difficulty: 'expert',
        keyPoints: [
          'JLS 17.7: a write to a non-volatile long or double may be treated as two separate 32-bit writes',
          'A reader could then observe a value made of halves of two different writes',
          'Reads and writes of volatile long and double are always atomic',
          'Common 64-bit JVMs do not tear in practice, but the specification permits it',
        ],
      },
    ],
    prerequisites: ['volatile semantics', 'Race conditions', 'Atomic classes'],
    versions: [{ tech: 'Java', range: '5+', note: 'Semantics of volatile as defined by the JSR-133 memory model.' }],
    references: [
      { title: 'Java Language Specification, section 17.4.5: Happens-before Order', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4.5', kind: 'spec' },
      { title: 'Java Language Specification, section 17.7: Non-Atomic Treatment of double and long', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.7', kind: 'spec' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 3.1.4, Volatile variables' },
    ],
    hints: ['Which statement both reads and writes the same shared field?', 'How many separate memory actions does `x++` perform?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'concurrency-jmm-003',
    tags: ['happens-before', 'thread-start', 'thread-join', 'data-race'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Three threads sharing plain fields without locks or volatile',
    prompt:
      'Three threads read and write the plain field `stage` and append to the same `StringBuilder`. There is no `volatile`, no lock and no atomic class anywhere.\n\nWhat does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Relay {
              static int stage;                                        // plain field
              static final StringBuilder log = new StringBuilder();    // not thread-safe

              public static void main(String[] args) throws InterruptedException {
                  stage = 1;
                  log.append("main:").append(stage);

                  Thread first = new Thread(() -> {
                      stage++;
                      log.append(" first:").append(stage);

                      Thread second = new Thread(() -> {
                          stage++;
                          log.append(" second:").append(stage);
                      });
                      second.start();
                      try {
                          second.join();
                      } catch (InterruptedException e) {
                          throw new IllegalStateException(e);
                      }
                      stage++;
                  });

                  first.start();
                  first.join();
                  System.out.println(log + " end:" + stage);
              }
          }
        `,
        expectedOutput: 'main:1 first:2 second:3 end:4\n',
      },
    ],
    options: [
      {
        id: 'guaranteed',
        text: '`main:1 first:2 second:3 end:4` on every run',
        rationale:
          'Correct. `start()` and `join()` create happens-before edges, and together with program order inside each thread they order every access to `stage` and `log`. There is no data race, so the program behaves as if it were sequential.',
      },
      {
        id: 'stale-end',
        text: 'Usually that line, but `end:` can be 1, 2 or 3 because `main` may read a stale `stage`',
        rationale:
          'All actions of a thread happen-before another thread returns from `join()` on it. `main` reads `stage` after `first.join()`, so it is guaranteed to see the final write, without `volatile`.',
      },
      {
        id: 'stale-start',
        text: 'Usually that line, but `second:` can be 1 or 2 because a new thread may not see earlier writes',
        rationale:
          'A call to `start()` happens-before every action of the started thread. Everything `first` wrote before `second.start()` is visible to `second`.',
      },
      {
        id: 'corrupt',
        text: 'Unpredictable text or an exception, because `StringBuilder` is not thread-safe',
        rationale:
          '`StringBuilder` is unsafe under *concurrent* access. Here the three threads never touch it at the same time: each use is separated from the next by a `start()` or `join()` edge.',
      },
    ],
    answer: 'guaranteed',
    explanation:
      'The Java Memory Model defines when one action is guaranteed to see the effects of another: when the first **happens-before** the second. Besides locks and `volatile`, the specification lists these edges:\n\n- Within one thread, each action happens-before the actions that follow it in program order.\n- A call to `Thread.start()` happens-before every action in the started thread.\n- Every action in a thread happens-before another thread successfully returns from `join()` on it.\n- Happens-before is transitive.\n\nFollow the chain: `main` writes, then starts `first`; `first` writes, then starts `second`; `second` writes and terminates; `first` returns from `second.join()`, writes, and terminates; `main` returns from `first.join()` and reads. Every pair of conflicting accesses is ordered, so there is **no data race**, and a program without data races is guaranteed to behave as if its actions ran one after another in a single order.\n\nThread safety is therefore a property of how an object is *used*. A non-thread-safe object can be handed from thread to thread, as long as each handoff goes through a happens-before edge.',
    productionImplications:
      'This is why a task can fill a plain `ArrayList` and the submitting thread can read it after `Future.get()`: the `java.util.concurrent` documentation extends the same guarantee to executors, futures, latches and queues. The guarantee belongs to the edge, though. Read the field before the join, use a timed `join(100)` that returns because the timeout expired, or poll a non-volatile "done" flag instead, and the edge is gone and the read is a data race. In reviews, look for the handoff point and ask which rule makes it safe.',
    misconceptions: [
      {
        claim: 'Any field touched by more than one thread has to be volatile, atomic or guarded by a lock.',
        correction:
          'It has to be accessed with a happens-before edge between conflicting accesses. `start()`, `join()`, executor submission and `Future.get()` provide such edges and are enough for handoff-style sharing.',
      },
      {
        claim: 'A class that is not thread-safe cannot be used by more than one thread.',
        correction:
          'It cannot be used by more than one thread *at the same time*. Confining it to one thread at a time and handing it over safely is a standard and cheap technique.',
      },
    ],
    modelAnswer:
      'It prints main one, first two, second three, end four, every time, and the reason is the memory model rather than luck. Starting a thread happens-before everything that thread does, and everything a thread does happens-before another thread returns from join on it. Combined with program order inside each thread and transitivity, every write to the field and every append is ordered before the next one. So there is no data race, and without data races the program is guaranteed to look sequential. The moment I read the field before the join, or replace the join with a sleep, that guarantee disappears and I would need volatile or a lock.',
    followUps: [
      {
        prompt: 'Which constructs in `java.util.concurrent` give the same kind of guarantee as `start()` and `join()`?',
        difficulty: 'advanced',
        keyPoints: [
          'Actions before submitting a Runnable or Callable to an Executor happen-before its execution begins',
          'Actions of the asynchronous computation happen-before actions following Future.get() in another thread',
          'Putting an object into a concurrent collection happens-before accessing or removing it in another thread',
          'Releasing a synchronizer (CountDownLatch.countDown, Semaphore.release, Lock.unlock) happens-before a successful acquire or await',
        ],
      },
      {
        prompt: '`main` is changed to call `first.join(50)` and then read `stage`. What can it print now, and why?',
        difficulty: 'advanced',
        keyPoints: [
          'A timed join can return because the timeout elapsed while the thread is still running',
          'In that case there is no happens-before edge to the later writes, and the read races with them',
          'Any of the written values may be observed, and the unsynchronized StringBuilder may be read mid-update',
          'Check isAlive() after the timed join, or publish the result through a safe mechanism',
        ],
      },
      {
        prompt: 'Define "data race" precisely, and explain how it differs from "race condition".',
        difficulty: 'expert',
        keyPoints: [
          'Data race: two accesses to the same variable from different threads, at least one a write, not ordered by happens-before',
          'Race condition: correctness depends on timing or interleaving, a design-level flaw',
          'You can have a race condition with no data race (check-then-act on a synchronized map)',
          'And a data race that is benign in effect, though it still forfeits the sequential-consistency guarantee',
        ],
      },
    ],
    prerequisites: ['Thread lifecycle', 'Happens-before', 'Data race'],
    versions: [{ tech: 'Java', range: '5+', note: 'Happens-before rules of the JSR-133 memory model.' }],
    references: [
      { title: 'Java Language Specification, section 17.4.5: Happens-before Order', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4.5', kind: 'spec' },
      {
        title: 'java.util.concurrent package summary: Memory Consistency Properties (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html',
        kind: 'official',
      },
    ],
    hints: ['Are any two accesses to `stage` able to run at the same time?', 'What does the specification promise about `Thread.start()` and `Thread.join()`?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'concurrency-jmm-004',
    tags: ['safe-publication', 'this-escape', 'final-fields', 'listeners'],
    difficulty: 'advanced',
    format: 'concurrency-issue',
    interaction: 'line-select',
    title: 'A listener that fails just after startup',
    prompt:
      'The quote feed delivers callbacks on its own thread. A few times a week, right after a deployment, that thread throws `NullPointerException` inside `onQuote`, although `prices` is final and is assigned in the constructor.\n\nSelect the **one line** that makes this possible.',
    snippet: {
      language: 'java',
      code: code`
        public class PriceCache implements QuoteListener {
            private final Map<String, BigDecimal> prices;
            private final Clock clock;

            public PriceCache(QuoteFeed feed, Clock clock) {
                feed.subscribe(this);
                this.prices = new ConcurrentHashMap<>();
                this.clock = clock;
            }

            @Override
            public void onQuote(String symbol, BigDecimal price) {   // runs on the feed's thread
                prices.put(symbol, price);
            }

            public Optional<BigDecimal> latest(String symbol) {
                return Optional.ofNullable(prices.get(symbol));
            }
        }
      `,
    },
    answer: [6],
    lineNotes: {
      '2': '`final` is the right declaration and is part of what makes a properly constructed object safe to share. It cannot help an object that is shared before its constructor has finished.',
      '7': 'The assignment itself is fine. The problem is that another thread can already reach the object before this line has run.',
      '13': 'This is where the exception surfaces, not where the defect is. The method is correct for a fully constructed object.',
    },
    explanation:
      'Line 6 hands `this` to another thread **from inside the constructor**. From that moment the feed thread may call `onQuote` on an object whose constructor is still running. If a quote arrives before line 7 executes, `prices` is still `null`.\n\nThis is called letting `this` **escape** during construction, and it defeats every publication guarantee:\n\n- Trivially, fields assigned after the escape may not be assigned yet.\n- More subtly, the special guarantee for `final` fields (any thread sees them initialised, even without synchronisation) only holds for an object whose reference did not escape before the constructor **completed**. Moving `subscribe` to the last line of the constructor therefore narrows the window but does not restore the guarantee, and it breaks again as soon as a subclass adds its own fields.\n\nThe fix is to separate construction from registration: a private constructor and a static factory that builds the object completely and only then calls `feed.subscribe(cache)`. In a Spring application the equivalent is to register in a lifecycle callback that runs after construction, not in the constructor.',
    productionImplications:
      'The usual carriers of this bug are constructors that register listeners, start threads, schedule tasks on an executor or put `this` into a static registry. It fails only when an event arrives within microseconds of construction, so it appears as a rare startup error under production traffic and never on a developer machine. Since JDK 21, `javac -Xlint:this-escape` warns about some cases involving subclassable classes, but it cannot see all of them. Make "constructors do not publish `this`" a review rule.',
    misconceptions: [
      {
        claim: 'A final field can never be observed as null once it is assigned in the constructor.',
        correction:
          'That guarantee is conditional on the object being properly constructed, meaning `this` did not escape during construction. If it escaped, another thread may see the default value.',
      },
      {
        claim: 'Publishing `this` as the last statement of the constructor is safe.',
        correction:
          'Final fields are frozen when the constructor completes, not when its last assignment runs, and a subclass constructor may still have work to do. Publish after the `new` expression has returned.',
      },
    ],
    modelAnswer:
      'The subscribe call in the constructor is the problem. It gives the feed thread a reference to the object while the constructor is still running, so a callback can arrive before prices has been assigned, and that is the null pointer. Even if I moved the registration to the end of the constructor it would not be properly fixed, because the final-field guarantee only applies when the reference does not escape before the constructor completes, and a subclass would reopen the gap. I would make the constructor private and add a static factory that constructs the cache and then subscribes it, or in Spring do the subscription in a post-construct or lifecycle callback.',
    followUps: [
      {
        prompt: 'Besides registering a listener, which other constructor actions let `this` escape?',
        difficulty: 'advanced',
        keyPoints: [
          'Starting a thread or submitting a task whose lambda or inner class captures this',
          'Storing this in a static field or shared registry',
          'Calling an overridable method, which runs subclass code before the subclass is initialised',
          'Passing this, or an inner-class instance that holds it, to any external code',
        ],
      },
      {
        prompt: 'What are the standard ways to publish an object safely to other threads?',
        difficulty: 'advanced',
        keyPoints: [
          'Initialise it from a static initialiser',
          'Store the reference in a volatile field or an AtomicReference',
          'Store it in a final field of a properly constructed object',
          'Store it in a field guarded by a lock, or hand it over through a thread-safe collection or queue',
        ],
      },
      {
        prompt: 'What exactly does the final-field guarantee cover, and where does it stop?',
        difficulty: 'expert',
        keyPoints: [
          'A thread that sees the object only after construction completed sees final fields as set by the constructor',
          'It extends to objects reachable through those final fields, as they were when the constructor finished',
          'Later mutations of those reachable objects need their own synchronisation',
          'It does not apply if this escaped during construction, or to non-final fields of the same object',
        ],
      },
    ],
    prerequisites: ['Object construction order', 'final fields', 'Safe publication'],
    versions: [{ tech: 'Java', range: '5+', note: 'Final-field semantics come from the JSR-133 memory model. The this-escape lint category was added in JDK 21.' }],
    references: [
      { title: 'Java Language Specification, section 17.5: final Field Semantics', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.5', kind: 'spec' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 3.2.1, Safe construction practices' },
    ],
    hints: ['Which line makes the object reachable from another thread?', 'Has the constructor finished at that point?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'concurrency-jmm-005',
    tags: ['synchronized', 'happens-before', 'visibility', 'monitors'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Visibility through two different monitors',
    prompt:
      'Thread A assigns `price = 42` (a plain, non-volatile field) inside `synchronized (lockA) { ... }` and leaves the block. Some time later thread B enters `synchronized (lockB) { ... }`, where `lockB` is a **different** object, and reads `price`.\n\nTrue or false: the Java Memory Model guarantees that B reads 42.',
    answer: false,
    explanation:
      'False. `synchronized` gives visibility only **between threads that use the same monitor**. The rule in JLS 17.4.4 is that an unlock of monitor *m* synchronizes-with every subsequent lock of *m*. That edge, combined with program order, is what makes everything A wrote before releasing the lock visible to the next thread that acquires it.\n\nAn unlock of `lockA` and a lock of `lockB` are actions on different monitors, so no synchronizes-with edge connects them, and no happens-before path runs from A\'s write to B\'s read. The two accesses form a **data race**, and B may read the old value. "Some time later" in wall-clock time does not create an edge.\n\nThe practical rule: a piece of shared state is guarded by **one** lock, and every read and every write of it goes through that same lock. When two code paths "both synchronize" but on different objects, they are not coordinated at all.',
    productionImplications:
      'This bug usually appears when code synchronizes on `this` in one place and on a private lock object, a class literal or a collection in another, or when a refactoring introduces a second lock for "the same" data. Each path looks synchronized in review. Document the guarding lock next to each field (`@GuardedBy("lock")` from JCIP-style annotations, checked by Error Prone), and treat a field accessed under two different locks as a defect even when it seems to work in tests.',
    misconceptions: [
      {
        claim: 'Entering any synchronized block flushes all writes from all threads, so every lock acquisition gives full visibility.',
        correction:
          'The JMM is not defined in terms of flushing caches. It defines happens-before edges, and a monitor creates an edge only from its own unlock to a later lock of the same monitor.',
      },
      {
        claim: 'If the read happens later in real time than the write, it sees the write.',
        correction:
          'Without a happens-before edge, timing gives no guarantee. The compiler may keep the value in a register or hoist the read, and the hardware may delay or reorder memory operations.',
      },
    ],
    modelAnswer:
      'False. Synchronized only creates a happens-before edge between an unlock and a later lock of the same monitor. Thread A released lockA and thread B acquired lockB, so nothing connects A\'s write to B\'s read, and that is a data race: B may see a stale value however much later it runs. The rule I apply is that each piece of shared state has exactly one guarding lock, and every read and write goes through it. Two different locks around the same field give no coordination at all.',
    followUps: [
      {
        prompt: 'B is changed to read `price` without any lock, but after reading a volatile field that A wrote after leaving the synchronized block. Is 42 now guaranteed?',
        difficulty: 'intermediate',
        keyPoints: [
          'Yes, if B reads the value that A wrote to the volatile field',
          'Program order in A places the write of price before the volatile write; the volatile write synchronizes-with the read that sees it',
          'Transitivity carries the earlier plain write to B',
          'If B reads an older value of the volatile field, there is no guarantee',
        ],
      },
      {
        prompt: 'A class protects its `balance` field with `synchronized` methods, but `toString()` reads `balance` without synchronization "because it is only for logging". What can go wrong?',
        difficulty: 'advanced',
        keyPoints: [
          'The read races with writers, so the log can show stale values',
          'If the class has several related fields, toString can print a combination that never existed',
          'For a long or double field, a non-volatile read may in principle be torn (JLS 17.7)',
          'Usually acceptable for diagnostics only if stated explicitly; otherwise synchronize the read as well',
        ],
      },
    ],
    prerequisites: ['Intrinsic locks', 'Happens-before'],
    versions: [{ tech: 'Java', range: '5+', note: 'Monitor semantics of the JSR-133 memory model.' }],
    references: [
      { title: 'Java Language Specification, section 17.4.4: Synchronization Order', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4.4', kind: 'spec' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 3.1.3, Locking and visibility' },
    ],
    hints: ['Which pairs of actions does a monitor connect with a happens-before edge?'],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-jmm-006',
    tags: ['happens-before', 'safe-publication', 'java-util-concurrent', 'final-fields'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Which rule makes each cross-thread read safe',
    prompt:
      'In each situation, one thread writes ordinary (non-volatile) data and another thread later reads it correctly. Match each situation to the rule that **guarantees** the reader sees the data. Two rules are not used.',
    left: [
      { id: 'submit', text: 'The main thread fills a plain `ArrayList`, then passes it to a task with `executor.submit(task)`. The task reads the list.' },
      { id: 'latch', text: 'A worker writes `result`, then calls `done.countDown()`. The main thread returns from `done.await()` and reads `result`.' },
      { id: 'flag', text: 'A thread fills a buffer, then sets `volatile boolean ready = true`. Another thread reads `ready` as `true` and then reads the buffer.' },
      { id: 'final', text: 'A constructor assigns a `final int[] limits` field and fills the array; the reference to the finished object is then stored in a plain field and read by another thread without any synchronization.' },
      { id: 'chm', text: 'Thread A creates an object and stores it with `map.put(key, obj)` in a `ConcurrentHashMap`. Thread B obtains it with `map.get(key)` and reads its fields.' },
    ],
    right: [
      { id: 'r-executor', text: 'Actions before handing a task to an `Executor` happen-before the task starts.' },
      { id: 'r-sync', text: 'Releasing a synchronizer happens-before a successful acquire or return from waiting on it in another thread.' },
      { id: 'r-volatile', text: 'A write to a volatile variable happens-before every later read that sees the written value.' },
      { id: 'r-final', text: 'Final-field semantics: a thread that obtains a reference to a properly constructed object sees its final fields, and what they reference, as of the end of the constructor.' },
      { id: 'r-collection', text: 'Placing an object into a concurrent collection happens-before accessing or removing it in another thread.' },
      { id: 'r-start', text: 'A call to `Thread.start()` happens-before every action of the started thread.' },
      { id: 'r-monitor', text: 'Unlocking a monitor happens-before every later lock of the same monitor.' },
    ],
    pairs: { submit: 'r-executor', latch: 'r-sync', flag: 'r-volatile', final: 'r-final', chm: 'r-collection' },
    explanation:
      'All five situations are correct code, and each relies on a different guarantee:\n\n- **Executor submission.** The `java.util.concurrent` package documentation promises that actions prior to submitting a `Runnable` or `Callable` to an `Executor` happen-before its execution begins. The executor may reuse an existing pool thread, so `Thread.start()` is not the rule that applies.\n- **Latch.** `countDown()` is a release; returning from `await()` is the matching acquire. Actions before `countDown()` happen-before actions after a successful `await()` in another thread. The same holds for `Semaphore.release()`/`acquire()` and for `Lock.unlock()`/`lock()`.\n- **Volatile flag.** The volatile write synchronizes-with any read that observes it. The buffer writes come before the volatile write in program order, so by transitivity they are visible after the read.\n- **Final field.** This is the only case with a data race on the reference itself. Final-field semantics (JLS 17.5) still guarantee that the reader sees `limits` and the array contents as they were when the constructor finished, provided `this` did not escape during construction. This is not a happens-before rule; it is a separate guarantee for final fields.\n- **Concurrent collection.** Inserting into a `ConcurrentHashMap`, `BlockingQueue` or other concurrent collection happens-before the access or removal in another thread, so B sees the object fully initialised.\n\nThe monitor rule and the `start()` rule are real but describe none of these handoffs.',
    productionImplications:
      'Most production code is thread-safe through these library guarantees rather than through `volatile` or `synchronized` written by hand: a request object built on one thread and processed on another is safe because it went through an executor or a queue. That is also why bypassing the library breaks things: a "done" flag polled in a loop instead of a latch, or a reference stashed in a plain static field instead of a concurrent map, silently removes the edge. When reviewing a handoff, name the rule that makes it safe; if you cannot, it probably is not.',
    misconceptions: [
      {
        claim: 'A task submitted to an executor is safe only because the executor starts a new thread for it.',
        correction:
          'Pool threads are reused and already running. The guarantee comes from the executor\'s documented memory-consistency property, which uses the internal queue as the handoff.',
      },
      {
        claim: 'Final fields are safe because they are published with a happens-before edge.',
        correction:
          'Final-field semantics work even when the reference is published through a data race. They are a separate guarantee, and they cover only final fields and what is reachable through them.',
      },
    ],
    modelAnswer:
      'Each one rests on a different guarantee. Submitting to an executor gives a happens-before edge to the start of the task, even on a reused pool thread. A latch countdown happens-before the return from await, like any synchronizer release and acquire. The volatile flag works by the volatile rule plus program order and transitivity. The final field is the odd one out: the reference is shared through a data race, and it is final-field semantics, not happens-before, that guarantee the reader sees the array as the constructor left it. And putting an object into a concurrent map happens-before getting it out in another thread. In reviews I ask which of these rules a handoff relies on.',
    followUps: [
      {
        prompt: 'In the final-field case, the constructor fills the array, and a later method call on the same object changes `limits[0]`. Does the reader see that change?',
        difficulty: 'advanced',
        keyPoints: [
          'No guarantee: the final-field guarantee freezes what is reachable as of the end of the constructor',
          'Later writes to the referenced array need their own synchronization or a safe republication',
          'Effectively immutable objects are safe through final fields; mutable state behind them is not',
        ],
      },
      {
        prompt: 'A worker sets a plain `boolean done = true` after writing `result`, and the main thread loops `while (!done) {}` and then reads `result`. What can happen?',
        difficulty: 'advanced',
        keyPoints: [
          'Without volatile there is no edge: the JIT may hoist the read of done out of the loop and spin forever',
          'Even if the loop exits, result may be read stale',
          'Declare done volatile, or replace the flag with a latch or a Future',
          'Busy-waiting also wastes a CPU; a blocking synchronizer is usually better',
        ],
      },
    ],
    prerequisites: ['Happens-before', 'Executors', 'final fields'],
    versions: [{ tech: 'Java', range: '5+', note: 'Memory-consistency properties of java.util.concurrent and JSR-133 final-field semantics.' }],
    references: [
      {
        title: 'java.util.concurrent package summary: Memory Consistency Properties (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html',
        kind: 'official',
      },
      { title: 'Java Language Specification, section 17.5: final Field Semantics', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.5', kind: 'spec' },
      { title: 'Java Language Specification, section 17.4.5: Happens-before Order', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4.5', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-jmm-007',
    tags: ['check-then-act', 'race-condition', 'concurrent-hash-map', 'compute-if-absent'],
    difficulty: 'foundational',
    format: 'concurrency-issue',
    interaction: 'single',
    title: 'Opening a session through a concurrent map',
    prompt:
      'Each `Session` opens a socket to a push gateway in its constructor. Two requests for the same user call `open` at the same moment.\n\nWhich statement describes what can happen and how to fix it?',
    exhibits: [
      {
        id: 'registry',
        kind: 'code',
        language: 'java',
        code: code`
          public class SessionRegistry {
              private final Map<String, Session> sessions = new ConcurrentHashMap<>();

              public Session open(String userId) {
                  if (!sessions.containsKey(userId)) {
                      sessions.put(userId, new Session(userId));
                  }
                  return sessions.get(userId);
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'two-sessions',
        text: 'Both threads can create a `Session` and one replaces the other, orphaning a socket. Use `computeIfAbsent`.',
        rationale:
          'Correct. Both threads can find no entry and create a session; the callers may then hold different sessions, and the replaced one leaves a socket orphaned. The fix is `sessions.computeIfAbsent(userId, Session::new)`. Each map call is atomic, but the gap between `containsKey` and `put` is not. `computeIfAbsent` performs the check and the insertion as one atomic operation and runs the factory at most once per key.',
      },
      {
        id: 'safe',
        text: 'Nothing goes wrong: `ConcurrentHashMap` is thread-safe, so a method that only calls its methods is thread-safe too.',
        rationale:
          'Thread-safe building blocks do not compose automatically. Two individually atomic calls with a decision in between form a check-then-act race.',
      },
      {
        id: 'cme',
        text: 'The second `put` for the same key throws `ConcurrentModificationException`, so one of the two requests fails. Catch the exception and retry the lookup.',
        rationale:
          '`ConcurrentHashMap` never throws `ConcurrentModificationException`. Concurrent puts for the same key are allowed; the later one simply replaces the value.',
      },
      {
        id: 'duplicate-keys',
        text: 'The map can end up holding two entries for the same user. Add a `synchronized` block around `put` only.',
        rationale:
          'The map\'s own invariant, one value per key, always holds. Synchronizing only the `put` still leaves the check outside the lock, so both threads can still decide to create a session.',
      },
      {
        id: 'volatile',
        text: 'The second thread may not see the first thread\'s entry because the field is not volatile. Declare `sessions` as `volatile`.',
        rationale:
          'The field is final and never reassigned, and the map itself guarantees visibility of completed puts. The problem is the interleaving of two correct operations, not visibility.',
      },
    ],
    answer: 'two-sessions',
    explanation:
      'This is a **check-then-act** race condition. The method makes a decision ("no session yet") based on one observation and acts on it later, and another thread can change the state in between:\n\n1. Thread 1: `containsKey` returns `false`.\n2. Thread 2: `containsKey` returns `false`.\n3. Both construct a `Session`, opening two sockets.\n4. Both `put`; the second replaces the first.\n5. Depending on timing, thread 1\'s `get` returns either session.\n\nNo data race is involved: `ConcurrentHashMap` makes every individual call atomic and visible. What is missing is **atomicity of the compound action**. The fix is to let the map do the whole thing in one operation:\n\n```java\nreturn sessions.computeIfAbsent(userId, Session::new);\n```\n\n`computeIfAbsent` on `ConcurrentHashMap` is atomic and applies the mapping function at most once per key. `putIfAbsent` is also atomic but needs the value constructed beforehand, which would still open an extra socket in the losing thread.',
    productionImplications:
      'Check-then-act on concurrent collections is one of the most common races in service code: lazy caches, connection registries, "create the account if missing". It survives tests because the window is tiny. The `ConcurrentHashMap` documentation asks that the function given to `computeIfAbsent` be short and simple, because other updates to the same part of the map may block while it runs, and it must not modify the map itself. If construction is slow (here, a network connection), store a cheap holder, such as a `CompletableFuture<Session>` or a lazily initialised wrapper, and do the slow work outside the map operation.',
    misconceptions: [
      {
        claim: 'Using only thread-safe classes makes the code thread-safe.',
        correction: 'Each call is atomic on its own. Any sequence of calls that depends on an earlier result needs its own atomicity, through an atomic compound method or a lock.',
      },
      {
        claim: 'A race condition always involves a visibility problem.',
        correction:
          'Here every thread sees fresh data. The failure comes from the interleaving of two correct operations, which `volatile` cannot fix.',
      },
    ],
    modelAnswer:
      'It is a check-then-act race. Each map call is atomic, but between containsKey and put another thread can make the same decision, so both create a session, one overwrites the other, a socket leaks, and the two callers may hold different sessions. There is no visibility problem here, so volatile would not help. I would replace the three calls with computeIfAbsent, which checks and inserts atomically and runs the factory at most once per key. Because the factory opens a socket, I would keep that slow work out of the mapping function, for example by storing a future or a lazy holder.',
    followUps: [
      {
        prompt: 'Why is `putIfAbsent(userId, new Session(userId))` a weaker fix than `computeIfAbsent` here?',
        difficulty: 'intermediate',
        keyPoints: [
          'The argument is evaluated before the call, so every caller constructs a Session',
          'The map stays consistent, but the losing thread\'s Session still opened a socket and must be closed',
          'computeIfAbsent constructs the value only when the key is absent, at most once',
        ],
      },
      {
        prompt: 'The `Session` constructor takes two seconds to connect. What happens to other threads if it runs inside `computeIfAbsent`, and how would you restructure it?',
        difficulty: 'advanced',
        keyPoints: [
          'The mapping function runs while part of the map is locked, so updates to other keys in the same bin can block',
          'Concurrent callers for the same key wait for the whole two seconds',
          'Store a CompletableFuture<Session> via computeIfAbsent and complete it outside, so the map operation is instant',
          'Remove failed futures so a connection error is not cached forever',
        ],
      },
    ],
    prerequisites: ['Race conditions', 'ConcurrentHashMap basics'],
    versions: [{ tech: 'Java', range: '8+', note: 'Atomic computeIfAbsent on ConcurrentHashMap since Java 8.' }],
    references: [
      {
        title: 'ConcurrentHashMap (Java SE 21 API): computeIfAbsent',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html',
        kind: 'official',
      },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 2.2.1, Race conditions (check-then-act)' },
    ],
    hints: ['Is each map call atomic? Is the whole method?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'concurrency-jmm-008',
    tags: ['volatile', 'visibility', 'volatile-arrays', 'reordering'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a volatile field does and does not cover',
    prompt:
      'A service publishes configuration through `private volatile Config config;`. `Config` has ordinary, non-final fields. Another class keeps `private volatile int[] buckets;` and a `private volatile long lastUpdated;`.\n\nWhich statements are guaranteed by the Java Memory Model? Select all that apply.',
    options: [
      {
        id: 'publish',
        text: 'A thread that reads `config` and sees a newly assigned `Config` also sees the field values the writer set before assigning it.',
        rationale:
          'Correct. The writes to the fields come before the volatile write in program order, and the volatile write happens-before the read that sees it. Transitivity makes the field values visible.',
      },
      {
        id: 'mutate-later',
        text: 'If the writer later changes a field of the already published `Config`, a reader holding the reference has no guarantee of seeing the change.',
        rationale:
          'Correct. Only the write to the volatile field itself creates an edge. A plain write to a field of the referenced object, after publication, races with readers. Treat published objects as immutable and publish a new one instead.',
      },
      {
        id: 'long-atomic',
        text: 'Every read of `lastUpdated` returns a value that some thread actually wrote, never a mixture of two writes.',
        rationale:
          'Correct. JLS 17.7 permits splitting non-volatile `long` and `double` writes into two 32-bit halves, but writes and reads of volatile `long` and `double` values are always atomic.',
      },
      {
        id: 'array-elements',
        text: '`buckets[i] = v` is a volatile write because the array reference is volatile, so another thread that reads `buckets[i]` sees the new value.',
        rationale:
          'Only reads and writes of the `buckets` reference are volatile. Element accesses are ordinary array accesses. Use `AtomicIntegerArray` or `VarHandle` access modes for per-element volatile semantics.',
      },
      {
        id: 'order-for-all',
        text: 'Two plain writes that precede a volatile write become visible to every other thread in program order, including threads that never read the volatile field.',
        rationale:
          'The ordering guarantee is only for threads that synchronize through the volatile variable, by reading the value that was written. A thread that never reads it has no happens-before edge and may observe the two plain writes in either order.',
      },
      {
        id: 'compound',
        text: 'Because `config` is volatile, `if (config.quota() > 0) config = config.withQuota(config.quota() - 1);` is atomic.',
        rationale:
          'Each read and the final write are individually volatile, but another thread can assign `config` between them, and one of the two updates is lost. A compound update needs `AtomicReference.updateAndGet` or a lock.',
      },
    ],
    answer: ['publish', 'mutate-later', 'long-atomic'],
    explanation:
      '`volatile` attaches guarantees to accesses of **one variable**:\n\n- A write to it happens-before every later read that sees that write. Together with program order and transitivity, this makes everything the writer did **before** the volatile write visible to the reader **after** the read. That is why publishing a fully built object through a volatile reference works.\n- Reads and writes of the variable are atomic, including `long` and `double` (JLS 17.7).\n\nWhat it does not cover:\n\n- **Later mutations** of the referenced object. The edge is created by the volatile write; field writes made after it are plain writes again.\n- **Array elements.** A `volatile int[]` makes the reference volatile, not the elements. `AtomicIntegerArray`, `AtomicLongArray`, `AtomicReferenceArray` or `VarHandle` element access provide per-element semantics.\n- **Threads that do not read the variable.** The memory model only orders actions for threads connected by happens-before. There is no global "fence" visible to everyone.\n- **Compound actions.** Read, decide and write are separate actions that other threads can interleave.\n\nThe pattern that uses `volatile` best is therefore an immutable object replaced as a whole: build a new `Config`, assign it once, never modify it.',
    productionImplications:
      'Configuration reloading, feature flags and routing tables are usually implemented exactly this way, and the common bugs are the uncovered cases: a reload that mutates the live map in place instead of swapping a new one, or a "volatile array" of counters that silently loses updates. If an object published through a volatile field has setters, it is a smell. For read-modify-write on a reference, use `AtomicReference` with `updateAndGet`, keeping the update function free of side effects because it may be retried.',
    misconceptions: [
      {
        claim: 'Declaring an array field volatile makes its elements volatile.',
        correction: 'Only the reference is volatile. Element accesses are plain unless performed through an atomic array class or `VarHandle`.',
      },
      {
        claim: 'A volatile write acts as a global barrier, after which all threads see all earlier writes.',
        correction:
          'The guarantee is relational: it applies to a thread that reads the value written. Other threads gain nothing from it.',
      },
    ],
    modelAnswer:
      'Three are guaranteed. Publishing a new Config through the volatile field makes the values set before the assignment visible to a reader that sees the new reference. But if someone mutates the published object afterwards, readers have no guarantee of seeing it, because only the volatile write creates the edge. And volatile long reads and writes are atomic. The others are wrong: a volatile array makes only the reference volatile, ordering is promised only to threads that actually read the volatile field, and a read-decide-write on a volatile is not atomic. So I use volatile to swap immutable snapshots, and atomic classes for anything compound or per-element.',
    followUps: [
      {
        prompt: 'How would you make increments of individual elements of a shared counter array both visible and atomic?',
        difficulty: 'advanced',
        keyPoints: [
          'AtomicIntegerArray or AtomicLongArray with incrementAndGet(i)',
          'Or a VarHandle obtained with MethodHandles.arrayElementVarHandle and getAndAdd',
          'A LongAdder per slot if contention on each slot is high and reads are rare',
          'A volatile array reference alone provides neither visibility nor atomicity for elements',
        ],
      },
      {
        prompt: 'Explain the difference between the plain, opaque, acquire/release and volatile access modes of `VarHandle`, and when acquire/release is enough.',
        difficulty: 'expert',
        keyPoints: [
          'Plain: no ordering guarantees beyond the single thread; opaque: coherent per variable, no ordering of other accesses',
          'Release write and acquire read form a one-way handoff: writes before the release are visible after the acquire that sees it',
          'Volatile additionally gives a single total order over all volatile accesses (sequential consistency for them)',
          'Acquire/release suffices for single-producer publication patterns; Dekker-style mutual exclusion needs full volatile',
        ],
      },
    ],
    prerequisites: ['volatile semantics', 'Happens-before', 'Safe publication'],
    versions: [
      { tech: 'Java', range: '5+', note: 'volatile semantics of the JSR-133 memory model.' },
      { tech: 'Java', range: '9+', note: 'VarHandle access modes, mentioned in the follow-ups.' },
    ],
    references: [
      { title: 'Java Language Specification, section 17.4.5: Happens-before Order', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4.5', kind: 'spec' },
      { title: 'Java Language Specification, section 17.7: Non-Atomic Treatment of double and long', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.7', kind: 'spec' },
      {
        title: 'AtomicIntegerArray (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/AtomicIntegerArray.html',
        kind: 'official',
      },
    ],
    hints: ['Which accesses are actually accesses of the volatile variable itself?', 'Who is the ordering guarantee given to?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '7d3e49e93b288ae5', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against JLS SE 21 sections 17.4.1, 17.4.5 and 17.7.' },
  },
  {
    id: 'concurrency-jmm-009',
    tags: ['thread-lifecycle', 'thread-start', 'thread-states', 'threads'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Calling run, start and start again on one thread object',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class RunOrStart {
              public static void main(String[] args) throws InterruptedException {
                  Thread worker = new Thread(
                          () -> System.out.println("task on " + Thread.currentThread().getName()),
                          "worker-1");

                  worker.run();
                  System.out.println("after run: " + worker.getState());

                  worker.start();
                  worker.join();
                  System.out.println("after join: " + worker.getState());

                  try {
                      worker.start();
                  } catch (IllegalThreadStateException e) {
                      System.out.println("second start: " + e.getClass().getSimpleName());
                  }
              }
          }
        `,
        expectedOutput: 'task on main\nafter run: NEW\ntask on worker-1\nafter join: TERMINATED\nsecond start: IllegalThreadStateException\n',
      },
    ],
    options: [
      {
        id: 'run-is-a-call',
        text: '`task on main`, `after run: NEW`, `task on worker-1`, `after join: TERMINATED`, `second start: IllegalThreadStateException`',
        rationale:
          'Correct. `run()` is an ordinary method call on the current thread and does not change the thread\'s state. `start()` creates the new thread. A terminated thread cannot be started again.',
      },
      {
        id: 'run-starts',
        text: '`task on worker-1`, `after run: TERMINATED`, then `second start: IllegalThreadStateException` twice',
        rationale:
          '`run()` does not create a thread. It executes the `Runnable` synchronously in the caller, here `main`, and leaves the `Thread` object in state `NEW`.',
      },
      {
        id: 'restart',
        text: '`task on main`, `after run: NEW`, `task on worker-1`, `after join: TERMINATED`, `task on worker-1`',
        rationale:
          'A thread object can be started at most once. Calling `start()` on a thread that has already been started, including a terminated one, throws `IllegalThreadStateException`.',
      },
      {
        id: 'run-blocks-start',
        text: '`task on main`, `after run: TERMINATED`, then `IllegalThreadStateException` from the first `start()` call',
        rationale:
          'Calling `run()` does not change the thread state, so the first `start()` succeeds. The state is `NEW` until `start()` is called.',
      },
    ],
    answer: 'run-is-a-call',
    explanation:
      'A `Thread` object and the operating-system thread it represents are different things:\n\n- `run()` is just a method. Calling it directly executes the `Runnable` **in the calling thread**, so `Thread.currentThread().getName()` is `main`. The `Thread` object is untouched and stays in state `NEW`.\n- `start()` asks the JVM to create a new thread of execution, which then calls `run()`. Only then does the task print `worker-1`. After `join()` returns, the thread has finished and its state is `TERMINATED`.\n- A thread can be started **once**. The documentation of `start()` says it is never legal to start a thread more than once, and a second call throws `IllegalThreadStateException`, whether the thread is still running or has terminated.\n\nThe thread states are `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING` and `TERMINATED`; `getState()` is meant for monitoring, not for synchronization.',
    productionImplications:
      'Calling `run()` instead of `start()` is a real and quiet bug: the code works, but everything runs sequentially on the caller, so a "parallel" job is as slow as a loop and the request thread does the background work. The re-start rule matters when code keeps a `Thread` field and tries to restart a worker after a crash. In service code, avoid raw `Thread` management: submit tasks to an `ExecutorService`, which handles thread creation, reuse and replacement of threads that die.',
    misconceptions: [
      {
        claim: 'Calling `run()` on a `Thread` runs the task on that thread.',
        correction: '`run()` executes in whichever thread calls it. Only `start()` creates a new thread of execution.',
      },
      {
        claim: 'A finished thread can be started again to rerun its task.',
        correction: 'A `Thread` object can be started only once. Create a new `Thread`, or submit the task again to an executor.',
      },
    ],
    modelAnswer:
      'It prints task on main, after run NEW, task on worker-1, after join TERMINATED, and then the IllegalThreadStateException line. Calling run directly is just a method call, so the task executes on the main thread and the thread object is still new. Start is what creates the thread, and after join it is terminated. A thread object can only be started once, so the second start throws. In practice I almost never manage threads by hand; I submit tasks to an executor, which also replaces threads that die.',
    followUps: [
      {
        prompt: 'What is the practical difference between a process and a thread for a Java service, in terms of memory and failure isolation?',
        difficulty: 'intermediate',
        keyPoints: [
          'Threads of one JVM share the heap, so they can share objects directly and need synchronization',
          'Processes have separate address spaces and communicate through IPC or the network',
          'A thread that throws an uncaught exception dies alone, but an OutOfMemoryError or a crash affects the whole JVM',
          'Each platform thread has its own stack, reserved outside the heap',
        ],
      },
      {
        prompt: 'A worker thread dies with an uncaught exception. What happens by default, and how would you make sure it is noticed?',
        difficulty: 'intermediate',
        keyPoints: [
          'The thread terminates; the default handler prints the stack trace to standard error',
          'Set an UncaughtExceptionHandler on the thread or as the default handler, and log through the logging system',
          'In a ThreadPoolExecutor, execute() lets the exception reach the handler and the pool replaces the thread; submit() captures it in the Future instead',
          'Unobserved futures hide failures, so check them or attach a completion handler',
        ],
      },
    ],
    prerequisites: ['Thread lifecycle'],
    versions: [{ tech: 'Java', range: '5+', note: 'Thread.getState and the Thread.State enum since Java 5.' }],
    references: [
      { title: 'Thread (Java SE 21 API): start, run and getState', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.html', kind: 'official' },
      { title: 'Thread.State (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html', kind: 'official' },
    ],
    hints: ['Which thread executes the body of `run()` when you call it yourself?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'concurrency-jmm-041',
    tags: ['happens-before', 'safe-publication', 'volatile', 'final-fields', 'data-race'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Which edge makes a reloaded settings object safe to read?',
    prompt: [
      'In the exhibit, a scheduler thread calls `reload` every 30 seconds and request threads call `read()` and then use `values` and `version` of the returned object.',
      '',
      '1. Can a request thread obtain the **new** `Settings` reference and still see `values` empty or `version` with its old value? Explain with the Java Memory Model, not with CPU caches.',
      '2. Give a change that makes the publication safe and name the **happens-before edge** it creates, step by step from the writes in `reload` to the reads in a request thread.',
      '3. What does your change still not guarantee?',
    ].join('\n'),
    exhibits: [
      {
        id: 'holder',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.HashMap;
          import java.util.Map;

          class Settings {
              Map<String, String> values = new HashMap<>();
              int version;
          }

          final class SettingsHolder {
              private Settings current = new Settings();

              void reload(Map<String, String> source) {      // scheduler thread
                  Settings next = new Settings();
                  next.values.putAll(source);
                  next.version = current.version + 1;
                  current = next;
              }

              Settings read() {                               // request threads
                  return current;
              }
          }
        `,
      },
    ],
    rubric: [
      { id: 'data-race', text: 'Identifies that the write and the read of current are a data race: no happens-before edge orders them, so the reader may see the new reference without the writes made before it', weight: 3, level: 'must' },
      { id: 'edge-named', text: 'Names a concrete fix and its edge: a volatile write of current happens-before every later volatile read that sees it (or unlock happens-before a later lock of the same monitor)', weight: 3, level: 'must' },
      { id: 'transitivity', text: 'Builds the chain: program order puts the putAll and version writes before the volatile write in the scheduler thread, and program order puts the uses after the volatile read in the reader, so transitivity orders them', weight: 2, level: 'must' },
      { id: 'no-later-mutation', text: 'States that the object must not be modified after publication, because later writes to values are again unordered with readers', weight: 2, level: 'senior' },
      { id: 'final-fields', text: 'Discusses final fields correctly: final fields set in the constructor, with this not escaping, are seen initialised together with what they reference at the time, even through a racy reference, but final alone does not make a reader see the newest reference', weight: 2, level: 'senior' },
      { id: 'still-not', text: 'Says what remains: a reader may still get the previous version (no freshness bound), and two calls to read() can return different versions, so read once per request', weight: 2, level: 'senior' },
      { id: 'testing', text: 'Notes that tests on x86 rarely show this failure, so the argument comes from the memory model, and tools such as jcstress explore it', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Explains the bug only as "CPU caches are not flushed" without naming the missing ordering',
      'Proposes making values a ConcurrentHashMap and leaving current a plain field',
      'Claims volatile makes the object deeply immutable or protects later mutations of the map',
      'Says the code is safe because reference assignment is atomic',
    ],
    explanation: [
      '**1. Yes.** The scheduler\'s write `current = next` and a request thread\'s read of `current` are conflicting accesses to a plain field with no happens-before order between them: a data race (JLS 17.4.5). In a racy program the reader may see the new reference without the writes the scheduler made before it, because nothing orders those writes with the reader\'s reads. It may find `version` at 0 or the map without the entries; with a `HashMap` the internal arrays can even be observed partly built. Reference assignment being atomic only means the reader never sees half a pointer.',
      '',
      '**2. Make `current` volatile** (or use an `AtomicReference`). The chain is:',
      '',
      '- In the scheduler thread, `putAll` and `next.version = ...` come before `current = next` in program order, so they happen-before the volatile write.',
      '- A volatile write happens-before every subsequent volatile read of the same field that sees it.',
      '- In the request thread, the volatile read comes before the uses of `values` and `version` in program order.',
      '- Happens-before is transitive, so the writes in `reload` happen-before the reads in the request, and the reader must see them.',
      '',
      'Equivalent edges: `synchronized` on both `reload` and `read` (unlock happens-before a later lock of the same monitor), or making `Settings` immutable with `final` fields and an unmodifiable map copied in the constructor. Final-field semantics (JLS 17.5) guarantee that a thread that sees a reference to the object after its constructor finished sees the final fields, and objects reached through them, at least as initialised then, even through a racy read. Final fields alone do not make the reader see the **newest** reference promptly; the volatile field does that.',
      '',
      '**3. Still not guaranteed.** The object must never be mutated after publication; a later `put` would race again. A reader can still get the previous version, and two `read()` calls in one request can return two versions, so read once and keep the reference. The verification run in `docs/verification/part7d/SafePublication.java` exercises the volatile and final version on JDK 21; a passing run supports it but the argument above is the proof.',
    ].join('\n'),
    productionImplications:
      'Configuration reloads, feature-flag snapshots and routing tables are all this pattern. Publish immutable objects through one volatile or AtomicReference field, read it once per request, and log the version used. The racy form usually works on x86 hardware and in tests, which is why it survives code review; review it by finding the happens-before edge, not by running it.',
    misconceptions: [
      {
        claim: 'Assigning a reference is atomic, so publishing an object through a plain field is safe.',
        correction:
          'Atomicity of the reference write prevents a torn pointer. It does not order the writes that initialised the object before the reader\'s reads. That ordering needs a happens-before edge.',
      },
      {
        claim: 'Marking the field volatile also protects later changes to the published object.',
        correction:
          'The edge covers writes made before the volatile write. Writes made to the object after it was published are ordinary racy writes again.',
      },
    ],
    modelAnswer:
      'Yes, it can. The write of current in reload and the read in read() are a data race: nothing gives them a happens-before order, so a request can see the new reference without the putAll and the version write that preceded it. Atomic reference assignment only rules out a torn pointer. I would make current volatile and keep Settings immutable after publication. The chain is: in the scheduler thread, putAll and the version write come before the volatile write in program order; the volatile write happens-before any later volatile read that sees it; in the request thread the uses come after that read in program order; transitivity orders the writes before the uses. Better still, Settings gets final fields and an unmodifiable copy of the map, so even a racy read would see it initialised. What it does not give is freshness: a request may still read the previous version, and calling read twice may give two versions, so I read it once per request.',
    followUps: [
      {
        prompt: 'A colleague removes `volatile` again because `Settings` now has only `final` fields. What changes, and is it acceptable?',
        difficulty: 'advanced',
        keyPoints: [
          'Final-field semantics still make any reader that sees the reference see a fully initialised object',
          'Without volatile, the reader has no guarantee of ever seeing a newer reference; a loop could keep reading the old one',
          'The JIT may hoist a plain read out of a loop',
          'For a reload that must become visible, keep volatile or AtomicReference; the cost of a volatile read is small',
        ],
        modelAnswer:
          'Initialisation safety stays: whoever sees a new Settings sees its final fields, and the map they point to, as constructed. What is lost is visibility of the update itself. Without a happens-before edge nothing obliges a request thread to ever see the newer reference, and a JIT may hoist a plain read out of a loop. For a reload that operators expect to take effect, I keep the field volatile; a volatile read is cheap next to the risk.',
      },
      {
        prompt: 'Could a reader of the original code see a `HashMap` in a state that throws or loops? Why is that worse than seeing stale data?',
        difficulty: 'expert',
        keyPoints: [
          'Without happens-before, the reader can observe the map\'s internal fields in any combination the model allows, for example a size and a table that do not match',
          'HashMap is not designed for racy reads; anomalies are not limited to missing entries',
          'Stale data is a correctness issue with a bound; a corrupted view can produce exceptions or wrong answers that are hard to reproduce',
          'This is why publication must be safe even for objects that are only read afterwards',
        ],
        modelAnswer:
          'In principle, yes. Under a data race the reader can see the map\'s internal fields in combinations that never existed together in the writer, for example an updated size with an older table. HashMap makes no promise for that state, so the result is not just a missing entry but possibly an exception or a wrong lookup. Stale data is a known, bounded effect; a half-seen data structure is not, which is why I insist on safe publication even for objects that are never modified afterwards.',
      },
    ],
    prerequisites: ['Happens-before', 'volatile', 'final field semantics'],
    versions: [],
    references: [
      { title: 'Java Language Specification, Java SE 21: 17.4.5 Happens-before Order', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4.5', kind: 'official' },
      { title: 'Java Language Specification, Java SE 21: 17.5 final Field Semantics', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.5', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 3.5, Safe Publication; Section 16.1, What is a memory model' },
    ],
    estimatedSeconds: 480,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '46f91eb3c24487e1',
    },
  },
])
