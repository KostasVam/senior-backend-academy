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
        prompt: 'Why does making all fields of `RateTable` final also remove the symptom, and why is that a weaker fix?',
        difficulty: 'expert',
        keyPoints: [
          'Final-field semantics: a thread that obtains a reference to a properly constructed object sees its final fields initialised, even through a data race',
          'It depends on the published class, which the holder does not control',
          'Threads may still see null and take the lock more often than necessary, though correctness holds',
          'The guarantee covers only what is reachable through final fields as of the end of construction',
        ],
      },
      {
        prompt: 'Rewrite this without `volatile` or explicit locking.',
        difficulty: 'intermediate',
        keyPoints: [
          'Initialisation-on-demand holder: a private static nested class with a static final field',
          'Class initialisation is lazy and guarded by the JVM, giving safe publication',
          'An enum singleton is an alternative when lazy loading is not required',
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
])
