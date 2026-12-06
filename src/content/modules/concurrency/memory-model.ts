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
])
