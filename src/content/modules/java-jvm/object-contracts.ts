import { code, defineQuestions } from '@/content/define'

export default defineQuestions('java-jvm', 'object-contracts', [
  {
    id: 'java-contracts-001',
    tags: ['equals', 'hashcode', 'overloading', 'hash-collections'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A value class that hash collections cannot find',
    prompt:
      'The unit test `assertTrue(new Money(500, "EUR").equals(new Money(500, "EUR")))` passes. In production, however, a `HashSet<Money>` keeps two entries for the same amount and currency, and `List<Money>.contains(...)` returns `false` for a value that is clearly in the list.\n\nSelect the **one line** that causes this.',
    snippet: {
      language: 'java',
      code: code`
        public final class Money {
            private final long minorUnits;
            private final String currency;

            public Money(long minorUnits, String currency) {
                this.minorUnits = minorUnits;
                this.currency = currency;
            }

            public boolean equals(Money other) {
                return other != null
                        && minorUnits == other.minorUnits
                        && currency.equals(other.currency);
            }

            @Override
            public int hashCode() {
                return Objects.hash(minorUnits, currency);
            }
        }
      `,
    },
    answer: [10],
    lineNotes: {
      '1': 'Declaring a value class `final` is good practice. It removes the subclass symmetry problems of `equals`; it does not cause this defect.',
      '12': 'The comparison logic is right. The problem is that collections never reach it.',
      '16': '`@Override` is correct here, and it is exactly what is missing six lines above: with it, the compiler would have rejected the `equals` declaration.',
      '18': '`Objects.hash` over the same two fields is consistent with the intended equality. It boxes and allocates an array, which is a performance detail, not a correctness bug.',
    },
    explanation:
      'Line 10 declares `equals(Money)`. That does not override `Object.equals(Object)`; it **overloads** it. The class now has two `equals` methods, and the inherited one still compares references.\n\nWhich one runs is decided at **compile time** from the static type of the argument:\n\n- In the unit test the argument has static type `Money`, so the compiler picks `equals(Money)` and the test passes.\n- `HashSet`, `HashMap`, `ArrayList.contains`, `Objects.equals` and every other library method call `equals(Object)`. They get the inherited identity comparison, so two separately created but equal `Money` objects are never considered equal.\n\n`hashCode` is fine, so both objects land in the same bucket and are then judged different by `equals(Object)`.\n\nThe fix is the correct signature, guarded by `@Override`:\n\n```java\n@Override\npublic boolean equals(Object o) {\n    return o instanceof Money other\n            && minorUnits == other.minorUnits\n            && currency.equals(other.currency);\n}\n```',
    productionImplications:
      'The defect is invisible to tests that call `equals` directly and shows up only through collections: duplicate entries in sets, cache misses on every lookup, `distinct()` that removes nothing, `Map` aggregations with one entry per object. Make `@Override` on `equals` and `hashCode` non-negotiable (most static analysers flag its absence), test value types through a `HashSet` rather than through `equals` alone, or use a contract-testing library such as EqualsVerifier. For plain value carriers, a record removes the whole class of mistakes.',
    misconceptions: [
      {
        claim: 'If `a.equals(b)` returns true in my test, collections will treat `a` and `b` as equal.',
        correction:
          'Only if the method the test called is `equals(Object)`. Overload resolution is static, so a test with typed arguments can exercise a different method from the one collections call.',
      },
      {
        claim: '`@Override` is documentation and has no effect on behaviour.',
        correction:
          'It makes the compiler verify that a method really overrides one. Here it would have turned a silent production bug into a compile error.',
      },
    ],
    modelAnswer:
      'The bug is the signature on line ten. Equals takes a Money, so it overloads Object.equals instead of overriding it. Overloads are chosen at compile time from the static type, so the unit test, which passes a Money, calls the new method and passes. HashSet and List.contains call equals with an Object parameter, which is still the inherited identity comparison, so equal values are never matched even though hashCode puts them in the same bucket. I would change the parameter to Object, use an instanceof pattern, and add the Override annotation, which would have caught this at compile time. For a pure value type like this I would simply use a record.',
    followUps: [
      {
        prompt: 'Suppose `equals(Object)` were correct but `hashCode` were not overridden. What would you observe?',
        difficulty: 'intermediate',
        keyPoints: [
          'Equal objects get different identity hash codes and usually land in different buckets',
          'HashSet and HashMap lookups fail almost always, while List.contains still works and a TreeSet with a Comparator is unaffected, since it uses neither method',
          'The behaviour looks random because it depends on bucket placement',
          'The contract: equal objects must have equal hash codes; the reverse is not required',
        ],
      },
      {
        prompt: 'For a JPA entity, what should `equals` and `hashCode` be based on, and what goes wrong with the obvious choices?',
        difficulty: 'expert',
        keyPoints: [
          'A generated id is null before persist, so an id-based hash changes while the entity sits in a HashSet',
          'All-field equality breaks with lazy associations and with state changes during a transaction',
          'Prefer an immutable business key, or id equality with a constant hashCode per class',
          'Use instanceof (or Hibernate.getClass) rather than getClass, because a lazy proxy is a subclass',
        ],
      },
    ],
    prerequisites: ['Method overloading versus overriding', 'How HashSet locates an element'],
    versions: [{ tech: 'Java', range: '8+', note: 'The `instanceof` pattern in the fix needs Java 16 or later.' }],
    references: [
      {
        title: 'Object.equals (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html#equals(java.lang.Object)',
        kind: 'official',
      },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 10: Obey the general contract when overriding equals' },
    ],
    hints: ['Which `equals` method does `HashSet` call?', 'Compare the parameter type with `Object.equals`.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'java-contracts-002',
    tags: ['immutability', 'defensive-copy', 'unmodifiable-view', 'encapsulation'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Finding the holes in an "immutable" class',
    prompt:
      '`Tariff` is documented as immutable and is shared between threads without synchronization.\n\nWhich of the following actions change what a `Tariff` instance reports **after** it has been constructed? Select all that apply.',
    exhibits: [
      {
        id: 'tariff',
        kind: 'code',
        language: 'java',
        code: code`
          public final class Tariff {
              private final Date validFrom;
              private final List<BigDecimal> bands;
              private final Map<String, String> labels;

              public Tariff(Date validFrom, List<BigDecimal> bands, Map<String, String> labels) {
                  this.validFrom = validFrom;
                  this.bands = Collections.unmodifiableList(bands);
                  this.labels = Map.copyOf(labels);
              }

              public Date validFrom() { return new Date(validFrom.getTime()); }
              public List<BigDecimal> bands() { return bands; }
              public Map<String, String> labels() { return labels; }
          }
        `,
      },
    ],
    options: [
      {
        id: 'date-in',
        text: 'The caller keeps the `Date` it passed in and later calls `setTime` on it.',
        rationale:
          'Correct. The constructor stores the caller\'s reference. `final` fixes which object the field points to, not the state of that object. Only the getter makes a copy.',
      },
      {
        id: 'list-in',
        text: 'The caller keeps the `ArrayList` it passed as `bands` and later adds an element.',
        rationale:
          'Correct. `Collections.unmodifiableList` returns a read-only **view** of the same list. Changes made through the original reference are visible through the view.',
      },
      {
        id: 'map-in',
        text: 'The caller keeps the `HashMap` it passed as `labels` and later puts a new entry into it, which `labels()` then reports.',
        rationale:
          '`Map.copyOf` copies the entries into a new unmodifiable map (or returns the argument only if it is already such a map), so later changes to the original are not seen.',
      },
      {
        id: 'date-out',
        text: 'A client calls `tariff.validFrom().setTime(0)`, which changes the date that the next call reports.',
        rationale: 'The getter returns a fresh `Date` on every call, so the client mutates its own copy.',
      },
      {
        id: 'list-out',
        text: 'A client calls `tariff.bands().add(BigDecimal.ZERO)`, which appends to the list that the next call returns.',
        rationale: 'The unmodifiable view rejects modification through itself with `UnsupportedOperationException`.',
      },
      {
        id: 'element',
        text: 'A client calls `tariff.bands().get(0).setScale(2)`, which rescales the element stored in the list.',
        rationale: '`BigDecimal` is immutable: `setScale` returns a new object and leaves the element in the list untouched.',
      },
    ],
    answer: ['date-in', 'list-in'],
    explanation:
      'A class is immutable only if nobody outside can reach its mutable state. That requires care in **both** directions:\n\n- **On the way in**, copy every mutable argument. `Tariff` copies only the map. The `Date` is stored as given, and the list is merely wrapped.\n- **On the way out**, return copies, unmodifiable views of private data, or immutable objects. `Tariff` does this correctly for all three fields.\n\nThe difference between the two collection calls is the heart of it:\n\n- `Collections.unmodifiableList(list)` is a **view**: it blocks writes through itself but reflects every change to the backing list.\n- `List.copyOf(list)` and `Map.copyOf(map)` create an **independent** unmodifiable collection (and reject null elements).\n\nThe fix is `this.validFrom = new Date(validFrom.getTime())` and `this.bands = List.copyOf(bands)`, or better, `Instant` or `LocalDate` instead of `Date`.',
    productionImplications:
      'Leaked mutable state in a "value object" produces defects far from the cause: a cached tariff that changes after the request that built it, hash-based collections that lose entries because a key\'s state moved, and data races, since the class is shared without locks on the assumption that it cannot change. `final` fields also give safe publication under the Java Memory Model only for state that is not modified after construction. Use `java.time` types and `List.copyOf` / `Map.copyOf` in constructors, including record compact constructors, because records do not copy their components.',
    misconceptions: [
      {
        claim: 'A `final` class with only `private final` fields is immutable.',
        correction: '`final` fields cannot be reassigned, but the objects they refer to can still change if any other reference to them exists.',
      },
      {
        claim: '`Collections.unmodifiableList` makes a list immutable.',
        correction:
          'It makes one reference read-only. Whoever holds the original list can still change it, and the wrapper shows the change.',
      },
    ],
    modelAnswer:
      'Two of them: mutating the Date that was passed in, and adding to the list that was passed in. The constructor stores the Date reference as is, and it wraps the list with unmodifiableList, which is only a read-only view over the caller\'s list. The map is safe because Map.copyOf makes an independent copy. On the way out the class is fine: the getter copies the date, the list view rejects writes, and BigDecimal is immutable. The rule I apply is defensive copies on the way in as well as on the way out, and I would replace Date with Instant and use List.copyOf, which also covers records, because a record does not copy its components for you.',
    followUps: [
      {
        prompt: 'A record has a `List<String>` component. How do you make it properly immutable?',
        difficulty: 'intermediate',
        keyPoints: [
          'Add a compact canonical constructor that assigns `items = List.copyOf(items)`',
          'The generated accessor then returns an unmodifiable list, so no accessor override is needed',
          'copyOf rejects null elements and avoids a copy when the argument is already an unmodifiable List.copyOf result',
        ],
      },
      {
        prompt: 'Why does immutability help with thread safety, in Java Memory Model terms?',
        difficulty: 'advanced',
        keyPoints: [
          'No writes after construction means there are no data races on the state',
          'Final-field semantics: a thread that obtains a reference to a properly constructed object sees its final fields and what they reach as of the end of the constructor',
          'This holds only if `this` does not escape during construction and the reachable state is never modified afterwards',
          'So an "immutable" class with a leaked mutable component loses both guarantees',
        ],
      },
    ],
    prerequisites: ['Reference semantics', 'final fields', 'Unmodifiable collections'],
    versions: [{ tech: 'Java', range: '10+', note: '`List.copyOf` and `Map.copyOf` were added in Java 10.' }],
    references: [
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 17: Minimize mutability; Item 50: Make defensive copies when needed' },
      {
        title: 'Collections.unmodifiableList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html#unmodifiableList(java.util.List)',
        kind: 'official',
      },
      {
        title: 'List: Unmodifiable Lists (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#unmodifiable',
        kind: 'official',
      },
    ],
    hints: ['Check the constructor and the getters separately.', 'Which of the collection factory calls creates a copy, and which creates a view?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06', fingerprint: '856e6354d4adf485', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Java SE 21 Javadoc for Collections.unmodifiableList, Map.copyOf and BigDecimal.setScale, with the exhibit code.' },
  },
  {
    id: 'java-contracts-003',
    tags: ['try-with-resources', 'suppressed-exceptions', 'finally', 'exception-handling'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Exceptions from the body and from close()',
    prompt: 'The program first prints `open a` and `open b`. Which lines follow, in order?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Closing {

              static class Res implements AutoCloseable {
                  private final String name;

                  Res(String name) {
                      this.name = name;
                      System.out.println("open " + name);
                  }

                  @Override
                  public void close() {
                      System.out.println("close " + name);
                      throw new IllegalStateException("close " + name + " failed");
                  }
              }

              public static void main(String[] args) {
                  try (Res a = new Res("a"); Res b = new Res("b")) {
                      System.out.println("body");
                      throw new IllegalArgumentException("body failed");
                  } catch (RuntimeException e) {
                      System.out.println("caught " + e.getMessage());
                      for (Throwable s : e.getSuppressed()) {
                          System.out.println("suppressed " + s.getMessage());
                      }
                  } finally {
                      System.out.println("finally");
                  }
              }
          }
        `,
        expectedOutput:
          'open a\nopen b\nbody\nclose b\nclose a\ncaught body failed\nsuppressed close b failed\nsuppressed close a failed\nfinally\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`body`, `close b`, `close a`, `caught body failed`, `suppressed close b failed`, `suppressed close a failed`, `finally`',
        rationale:
          'Correct. Resources are closed in reverse order before the `catch` block runs. The exception from the body stays the primary one, and both `close` failures are attached to it as suppressed exceptions, in the order they occurred.',
      },
      {
        id: 'b',
        text: '`body`, `close a`, `close b`, `caught body failed`, `suppressed close a failed`, `suppressed close b failed`, `finally`',
        rationale:
          'Resources are closed in the **reverse** of their declaration order, so that a resource is released before the one it may depend on.',
      },
      {
        id: 'c',
        text: '`body`, `caught body failed`, `close b`, `close a`, `finally`',
        rationale:
          'This is how a hand-written `try`/`catch`/`finally` behaves. In try-with-resources the resources are already closed when a `catch` or `finally` clause of the same statement runs.',
      },
      {
        id: 'd',
        text: '`body`, `close b`, `close a`, `caught close a failed`, `finally`',
        rationale:
          'This is what a manual `finally { a.close(); }` would do: the last exception thrown replaces the earlier one. Try-with-resources was designed to prevent exactly this loss.',
      },
      {
        id: 'e',
        text: '`body`, `close b`, `caught body failed`, `suppressed close b failed`, `finally`',
        rationale:
          'A failing `close` does not stop the remaining resources from being closed. `a` is still closed, and its failure is recorded as a second suppressed exception.',
      },
    ],
    answer: 'a',
    explanation:
      'Try-with-resources expands into nested `try`/`finally` logic with three rules:\n\n1. **Reverse order.** Resources are closed in the opposite order of their declaration: `b`, then `a`.\n2. **The primary exception wins.** If the body throws and `close()` also throws, the exception from the body propagates. Each exception from `close()` is added to it with `addSuppressed`. Only if the body completes normally does an exception from `close()` propagate itself.\n3. **Closing comes first.** A `catch` or `finally` clause written on the try-with-resources statement runs after all resources have been closed.\n\nSo the body prints `body` and throws. `b` and `a` are closed, each failing; both failures are attached to the `IllegalArgumentException`. The `catch` block then sees the original exception with two suppressed ones, and `finally` runs last.',
    productionImplications:
      'With a hand-written `finally { resource.close(); }`, a failure in `close` replaces the exception that explains what went wrong, and the incident report shows "connection already closed" instead of the constraint violation that caused it. Try-with-resources preserves the root cause, but only if the logging shows suppressed exceptions: printing just `e.getMessage()` hides them, while a full stack trace lists them under "Suppressed:". Note also the ordering consequence: inside the `catch` block the resource is already closed, so it cannot be used for a rollback or a compensating write there.',
    misconceptions: [
      {
        claim: 'If `close()` throws, that exception replaces the one from the try block.',
        correction:
          'That is the behaviour of a manual `finally`. In try-with-resources the body\'s exception is kept and the `close` failure is attached as a suppressed exception.',
      },
      {
        claim: 'The `catch` block of a try-with-resources statement can still use the resource.',
        correction: 'The resource variable is out of scope there, and the resource has already been closed.',
      },
    ],
    modelAnswer:
      'After the two opens it prints body, then close b and close a, because resources are closed in reverse declaration order and before any catch clause runs. Then the catch block prints caught body failed: the exception from the body remains the primary one, and the two failures from close are attached to it as suppressed exceptions, b first and then a. Finally runs last. The practical points are that try-with-resources keeps the root cause where a manual finally would lose it, that the logging must print suppressed exceptions, and that the resource is already closed by the time the catch block runs.',
    followUps: [
      {
        prompt: 'What does a method return if its `finally` block contains a `return` statement while an exception is propagating?',
        difficulty: 'advanced',
        keyPoints: [
          'The return in finally completes the method normally and the in-flight exception is discarded without a trace',
          'A return in finally also overrides a value returned from the try block',
          'Compilers and linters warn about it ("finally clause cannot complete normally"); never return or throw from finally',
        ],
      },
      {
        prompt: 'A transaction is committed in the try block and the connection is a resource of the same statement. `close()` throws after a successful commit. What should the caller conclude?',
        difficulty: 'expert',
        keyPoints: [
          'The body completed normally, so the close exception propagates as the primary exception',
          'The commit has already happened: the operation succeeded although the method threw',
          'Treating it as a failure and retrying can apply the business effect twice unless the operation is idempotent',
          'Separate "outcome of the work" from "cleanup failed": log cleanup failures, or commit in an outer scope',
        ],
      },
    ],
    prerequisites: ['AutoCloseable', 'try/catch/finally control flow'],
    versions: [{ tech: 'Java', range: '7+', note: 'Try-with-resources and suppressed exceptions were introduced in Java 7.' }],
    references: [
      {
        title: 'Java Language Specification, section 14.20.3: try-with-resources',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.20.3',
        kind: 'spec',
      },
      {
        title: 'The Java Tutorials: The try-with-resources Statement',
        url: 'https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html',
        kind: 'official',
      },
    ],
    hints: ['In which order are several resources closed?', 'Are the resources closed before or after the `catch` block runs?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'java-contracts-004',
    tags: ['finally', 'return-semantics', 'exception-handling', 'control-flow'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Return values and exceptions passing through finally',
    prompt: 'What does this program print? The four values appear one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Finally {
              static int counter() {
                  int x = 1;
                  try {
                      return x;
                  } finally {
                      x = 2;
                  }
              }

              static StringBuilder builder() {
                  StringBuilder sb = new StringBuilder("a");
                  try {
                      return sb;
                  } finally {
                      sb.append("b");
                  }
              }

              @SuppressWarnings("finally")
              static String swallow() {
                  try {
                      throw new IllegalStateException("ledger offline");
                  } finally {
                      return "ok";
                  }
              }

              static String nested() {
                  try {
                      try {
                          throw new IllegalStateException("first");
                      } finally {
                          throw new IllegalArgumentException("second");
                      }
                  } catch (RuntimeException e) {
                      return e.getMessage() + " suppressed=" + e.getSuppressed().length;
                  }
              }

              public static void main(String[] args) {
                  System.out.println(counter());
                  System.out.println(builder());
                  System.out.println(swallow());
                  System.out.println(nested());
              }
          }
        `,
        expectedOutput: '1\nab\nok\nsecond suppressed=0\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`1`, `ab`, `ok`, `second suppressed=0`',
        rationale:
          'Correct. The return value is evaluated before `finally` runs, but for a reference it is the reference, so later mutation shows. A `return` or `throw` in `finally` replaces whatever was in flight, and nothing is attached as suppressed.',
      },
      {
        id: 'b',
        text: '`2`, `ab`, `ok`, `second suppressed=0`',
        rationale:
          'The value of `x` was already evaluated and saved when `return x` executed. Assigning to the local variable afterwards does not change the saved value.',
      },
      {
        id: 'c',
        text: '`1`, `a`, `ok`, `second suppressed=0`',
        rationale:
          'What is saved is the reference to the `StringBuilder`, not a snapshot of its contents. `append` in `finally` mutates the same object the caller receives.',
      },
      {
        id: 'd',
        text: '`1`, `ab`, then the program ends with `IllegalStateException: ledger offline`',
        rationale:
          'A `return` in `finally` completes the method normally and discards the exception that was propagating. That is why the compiler can warn about it.',
      },
      {
        id: 'e',
        text: '`1`, `ab`, `ok`, `second suppressed=1`',
        rationale:
          'Automatic suppression is a feature of try-with-resources only. A plain `finally` that throws simply replaces the earlier exception, which is lost.',
      },
    ],
    answer: 'a',
    explanation:
      'The JLS describes `try`/`finally` in terms of **abrupt completion** (JLS 14.20.2). A `return`, a `throw`, `break` or `continue` completes the `try` block abruptly with a reason. Then `finally` runs:\n\n- If `finally` completes **normally**, the original reason stands: the saved return value is returned, or the saved exception continues to propagate.\n- If `finally` itself completes **abruptly**, its reason **replaces** the original one.\n\nApplied to the four methods:\n\n- `counter`: `return x` evaluates `x` (1) and saves it. `x = 2` changes only the local variable. Result `1`.\n- `builder`: the saved value is a reference. `append` mutates the object behind it, so the caller sees `ab`.\n- `swallow`: the `try` block throws, then `return "ok"` in `finally` replaces the exception, which disappears without a trace.\n- `nested`: the inner `finally` throws `second`, which replaces `first`. Unlike try-with-resources, nothing calls `addSuppressed`, so the suppressed array is empty.',
    productionImplications:
      'A `return` or `throw` inside `finally` is a classic way to lose the exception that explains an incident: a cleanup step that throws ("connection already closed") hides the constraint violation that caused the rollback. Keep `finally` blocks free of `return` and of code that can throw, or wrap their risky calls in their own try/catch that logs or uses `addSuppressed`. Prefer try-with-resources for cleanup, because it preserves the primary exception. Enable the `-Xlint:finally` warning or the equivalent static-analysis rule in the build.',
    misconceptions: [
      {
        claim: 'Code in `finally` cannot change what a method returns.',
        correction:
          'It cannot change a saved primitive value, but it can mutate an object whose reference is being returned, and a `return` in `finally` replaces the result entirely.',
      },
      {
        claim: 'If `finally` throws, the original exception is kept as a suppressed exception.',
        correction: 'Only try-with-resources adds suppressed exceptions automatically. With a plain `finally` the original exception is lost.',
      },
    ],
    modelAnswer:
      'It prints one, ab, ok, and second suppressed equals zero. When the try block returns, the return value is evaluated and saved before finally runs. For the int that is the value one, so changing x afterwards does nothing; for the StringBuilder it is the reference, so the append is visible. If finally itself returns or throws, that replaces whatever was in flight: the return in finally swallows the exception completely, and the exception thrown from the inner finally replaces the first one without recording it as suppressed. Suppression only happens automatically in try-with-resources, which is why I never return or throw from finally.',
    followUps: [
      {
        prompt: 'A `finally` block calls `connection.rollback()`, which can throw `SQLException`. How do you write it so that the original failure is never lost?',
        difficulty: 'intermediate',
        keyPoints: [
          'Catch the exception from the cleanup call inside `finally` and attach it with `original.addSuppressed(...)`, or log it',
          'Keep a reference to the primary exception from the catch block to do so',
          'Better: let try-with-resources or a framework transaction template do the cleanup',
          'Never let a cleanup failure replace the business exception',
        ],
      },
      {
        prompt: 'Does `finally` run if the thread calls `System.exit(0)` in the `try` block, or if the process receives `SIGKILL`? What does run?',
        difficulty: 'advanced',
        keyPoints: [
          '`System.exit` does not return, so the `finally` block of the calling thread does not run',
          'Shutdown hooks registered with `Runtime.addShutdownHook` run on `System.exit` and on SIGTERM',
          'Nothing runs on SIGKILL, for example a container OOM kill',
          'So durable cleanup must not depend on finally or hooks; design for crash recovery',
        ],
      },
    ],
    prerequisites: ['try/catch/finally', 'Reference semantics'],
    versions: [{ tech: 'Java', range: '1.0+' }],
    references: [
      {
        title: 'Java Language Specification, section 14.20.2: Execution of try-finally and try-catch-finally',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.20.2',
        kind: 'spec',
      },
      {
        title: 'The Java Tutorials: The finally Block',
        url: 'https://docs.oracle.com/javase/tutorial/essential/exceptions/finally.html',
        kind: 'official',
      },
    ],
    hints: ['When is the value of a `return` expression evaluated, before or after `finally`?', 'Which exception survives when `finally` throws?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-contracts-005',
    tags: ['records', 'equals', 'arrays', 'value-objects'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Equality of records with an array component',
    prompt:
      'Given `record Digest(String algorithm, byte[] value) {}`, two `Digest` instances created from **separate** arrays with identical contents, for example `new Digest("SHA-256", bytesA)` and `new Digest("SHA-256", bytesB)` where `Arrays.equals(bytesA, bytesB)` is true, are equal according to `equals`.',
    answer: false,
    explanation:
      'The generated `equals` of a record compares each reference-type component with `Objects.equals`, which calls the component\'s own `equals`. Arrays do not override `equals`, so `byte[].equals` is the identity comparison inherited from `Object`. Two different array objects are never equal, whatever they contain, and the two records are not equal either. The generated `hashCode` uses the array\'s identity hash, so the hash codes also differ.\n\nThe same applies to any component type with identity equality. A component of type `List<Byte>` would compare by content, because `List.equals` is defined by elements.\n\nThe fix is to override `equals` and `hashCode` (and `toString`, which otherwise prints something like `[B@1b6d3586`) using `Arrays.equals`, `Arrays.hashCode` and `Arrays.toString`, and to copy the array in the compact constructor and in the accessor, because an array component also makes the record mutable.',
    productionImplications:
      'Records with array components look like value objects but behave like identities: deduplication by `HashSet` keeps duplicates, caches keyed by them never hit, and tests comparing expected and actual records fail with two identical-looking `toString` outputs that differ only in the array hash. The array is also shared and mutable, so a caller can change a "value" after it was used as a map key. Prefer an immutable wrapper (`List.copyOf`, a `ByteBuffer` read-only view, or a small class with content equality) for binary data in value types, and let static analysis flag array components in records.',
    misconceptions: [
      {
        claim: 'Records compare their components by value, so any record is a value object.',
        correction: 'They delegate to each component\'s `equals`. For arrays, and for any class without its own `equals`, that is identity comparison.',
      },
      {
        claim: 'Record components are immutable because the fields are final.',
        correction: 'The reference is final; an array or mutable collection behind it can still be modified unless the record copies it.',
      },
    ],
    modelAnswer:
      'False. The record\'s generated equals compares components with Objects.equals, and arrays do not override equals, so two separate arrays are only equal if they are the same object. The records are therefore not equal, and their hash codes differ too. If I need a record with binary content I override equals, hashCode and toString with the Arrays helpers and copy the array in and out, or I use an immutable type with content equality instead of a raw array.',
    followUps: [
      {
        prompt: 'Write down what a correct `Digest` record needs beyond the header, and why each part is necessary.',
        difficulty: 'intermediate',
        keyPoints: [
          'A compact constructor that clones the array, so the caller cannot mutate it afterwards',
          'An accessor override that returns a clone, so readers cannot mutate it either',
          '`equals` with `Arrays.equals` and `hashCode` with `Arrays.hashCode`, kept consistent',
          '`toString` with a readable form such as hex, never the default array identity',
        ],
      },
      {
        prompt: 'Comparing two digests for an authentication check, why is `Arrays.equals` not the right method?',
        difficulty: 'advanced',
        keyPoints: [
          '`Arrays.equals` returns at the first differing byte, so its running time leaks how many leading bytes match',
          'An attacker can use the timing difference to guess a MAC byte by byte',
          'Use `MessageDigest.isEqual`, whose running time is documented not to depend on where the arrays differ',
          'The general rule: secrets are compared in constant time',
        ],
      },
    ],
    prerequisites: ['Records', 'equals and hashCode', 'Arrays'],
    versions: [{ tech: 'Java', range: '16+', note: 'Records are final since Java 16 (JEP 395).' }],
    references: [
      {
        title: 'Record.equals (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Record.html#equals(java.lang.Object)',
        kind: 'official',
      },
      { title: 'JEP 395: Records', url: 'https://openjdk.org/jeps/395', kind: 'spec' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-contracts-006',
    tags: ['exception-translation', 'exception-chaining', 'error-handling', 'logging'],
    difficulty: 'foundational',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A repository exception that hides what went wrong',
    prompt:
      'The global exception handler logs every unhandled exception with its full stack trace. During an incident, the error log shows `RepositoryException: Could not load account 42` with a stack trace that ends in this repository method. Nothing in the logged trace tells the team which database error occurred.\n\nSelect the **one line** that causes this.',
    snippet: {
      language: 'java',
      code: code`
        public Account load(String id) {
            try (Connection c = dataSource.getConnection();
                 PreparedStatement ps = c.prepareStatement(SELECT_ACCOUNT)) {
                ps.setString(1, id);
                try (ResultSet rs = ps.executeQuery()) {
                    if (!rs.next()) {
                        throw new AccountNotFoundException(id);
                    }
                    return map(rs);
                }
            } catch (SQLException e) {
                log.warn("Loading account {} failed: {}", id, e.getMessage());
                throw new RepositoryException("Could not load account " + id);
            }
        }
      `,
    },
    answer: [13],
    lineNotes: {
      '7': 'An unchecked domain exception for a missing row is a reasonable choice; it is not a `SQLException`, so the catch block does not touch it.',
      '11': 'Catching `SQLException` and translating it into an exception of the repository layer is good practice. The problem is how the translation is done.',
      '12': 'Logging only the message is a weakness, and logging here as well as in the global handler duplicates the report. But this line does not affect the stack trace the global handler prints.',
    },
    explanation:
      'Line 13 performs **exception translation** without **chaining**: the new `RepositoryException` is created without the caught `SQLException` as its cause. The original exception, with its SQL state, vendor error code, message and stack trace, becomes garbage at that point. The global handler can only print what it receives, and a trace with no `Caused by:` section.\n\nThe fix is to pass the cause:\n\n```java\nthrow new RepositoryException("Could not load account " + id, e);\n```\n\nThis requires `RepositoryException` to offer a constructor that takes a `Throwable` and passes it to `super(message, cause)`; every custom exception should have one. The logged trace then contains `Caused by: java.sql.SQLException: ...` with the original frames. Translating at layer boundaries is right (callers should not depend on JDBC types), but the cause must travel with the new exception.',
    productionImplications:
      'Lost causes are one of the most expensive logging defects, because they are discovered during an incident, when the evidence is already gone. Typical variants are `new XException(e.getMessage())`, wrapping in a retry library that drops the last failure, and `catch (Exception e) { return null; }`. Make a cause-taking constructor mandatory for custom exceptions, flag `throw new ...` inside a catch block without the caught variable in static analysis, and log each exception once, at the boundary that handles it, with the full trace.',
    misconceptions: [
      {
        claim: 'Including `e.getMessage()` in the new exception\'s message is enough to keep the root cause.',
        correction:
          'The message is often empty or generic, and it drops the exception type, the stack trace, the SQL state and any nested causes. Pass the exception itself as the cause.',
      },
      {
        claim: 'Logging the exception before rethrowing is the safe way to keep the information.',
        correction:
          'It produces duplicate log entries for one failure and separates the cause from the exception that is finally handled. Chain the cause and log once.',
      },
    ],
    modelAnswer:
      'Line thirteen. The catch block translates the SQLException into a RepositoryException, which is the right idea, but it does not pass the caught exception as the cause. So the original SQL state, vendor code and stack trace are dropped, and the global handler can only print the new exception without a caused-by section. I would add a constructor that takes the cause and throw new RepositoryException with the message and e. I would also remove the warn log on line twelve, because the handler already logs the failure once with the full chain.',
    followUps: [
      {
        prompt: 'Should `RepositoryException` be checked or unchecked, and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'Callers usually cannot recover from an infrastructure failure at the call site, which argues for unchecked',
          'Checked exceptions force handling in every layer and leak into lambda-based code',
          'Checked exceptions are reasonable for expected outcomes the immediate caller must decide on',
          'Spring translates SQL exceptions into an unchecked `DataAccessException` hierarchy for this reason',
        ],
      },
      {
        prompt: 'The same failure appears five times in the logs at different layers. What policy fixes this without losing information?',
        difficulty: 'advanced',
        keyPoints: [
          'Log an exception where it is handled, not where it is translated or rethrown',
          'Lower layers add context by wrapping with a cause or by adding fields to the exception, not by logging',
          'A boundary handler (HTTP, message listener, scheduler) logs once with the full chain and a correlation id',
          'Expected business outcomes are logged at a lower level or counted as metrics, not as errors with stack traces',
        ],
      },
    ],
    prerequisites: ['Checked and unchecked exceptions', 'try-with-resources'],
    versions: [{ tech: 'Java', range: '1.4+', note: 'Exception chaining with a cause was added in Java 1.4.' }],
    references: [
      {
        title: 'Throwable (Java SE 21 API): cause and chained exceptions',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Throwable.html',
        kind: 'official',
      },
      {
        title: 'The Java Tutorials: Chained Exceptions',
        url: 'https://docs.oracle.com/javase/tutorial/essential/exceptions/chained.html',
        kind: 'official',
      },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 73: Throw exceptions appropriate to the abstraction' },
    ],
    hints: ['What happens to the caught `SQLException` object after the catch block?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'java-contracts-007',
    tags: ['comparable', 'compareto', 'hashcode', 'consistent-with-equals'],
    difficulty: 'foundational',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Ordering and hashing a money value',
    prompt:
      '`Money` objects are used as keys in `HashMap` and in `TreeMap`, and both maps must always contain exactly the same keys. `minorUnits` can take any `long` value, including large negative adjustments.\n\nComplete the three blanks.',
    template: {
      language: 'java',
      code: code`
        public final class Money implements Comparable<Money> {
            private final long minorUnits;
            private final String currency;

            public Money(long minorUnits, String currency) {
                this.minorUnits = minorUnits;
                this.currency = Objects.requireNonNull(currency);
            }

            @Override
            public boolean equals(Object o) {
                return o instanceof Money m
                        && minorUnits == m.minorUnits
                        && currency.equals(m.currency);
            }

            @Override
            public int hashCode() {
                return {{hash}};
            }

            @Override
            public int compareTo(Money o) {
                int byCurrency = {{first}};
                return byCurrency != 0 ? byCurrency : {{second}};
            }
        }
      `,
    },
    blanks: [
      {
        id: 'hash',
        options: [
          {
            id: 'objects-hash',
            text: '`Objects.hash(minorUnits, currency)`',
            rationale: 'Correct. It is computed from exactly the fields `equals` compares, so equal objects always have equal hash codes.',
          },
          {
            id: 'super',
            text: '`super.hashCode()`',
            rationale: '`Object.hashCode` is an identity hash. Two equal `Money` objects would usually get different hash codes, so `HashMap` lookups with an equal key fail.',
          },
          {
            id: 'identity',
            text: '`System.identityHashCode(this)`',
            rationale: 'This is the same identity hash as `Object.hashCode`, and it breaks the rule that equal objects must have equal hash codes.',
          },
          {
            id: 'recursive',
            text: '`Objects.hashCode(this)`',
            rationale: '`Objects.hashCode(o)` calls `o.hashCode()`, so this method calls itself until `StackOverflowError`.',
          },
        ],
        answer: 'objects-hash',
      },
      {
        id: 'first',
        options: [
          {
            id: 'currency-compare',
            text: '`currency.compareTo(o.currency)`',
            rationale:
              'Correct. Ordering by currency first, then by amount, gives a total order in which `compareTo` returns 0 exactly when `equals` is true.',
          },
          {
            id: 'zero',
            text: '`0`',
            rationale:
              'Ignoring the currency makes 100 EUR and 100 USD compare as equal. The `TreeMap` would treat them as one key while the `HashMap` keeps two: the ordering is inconsistent with `equals`.',
          },
          {
            id: 'equals-one',
            text: '`currency.equals(o.currency) ? 0 : 1`',
            rationale:
              'For two different currencies both `a.compareTo(b)` and `b.compareTo(a)` return 1, violating the requirement that the signs be opposite. Sorting can then throw "Comparison method violates its general contract!".',
          },
        ],
        answer: 'currency-compare',
      },
      {
        id: 'second',
        options: [
          {
            id: 'long-compare',
            text: '`Long.compare(minorUnits, o.minorUnits)`',
            rationale: 'Correct. It returns a negative, zero or positive result without any arithmetic, so it cannot overflow.',
          },
          {
            id: 'subtract',
            text: '`(int) (minorUnits - o.minorUnits)`',
            rationale:
              'The subtraction can overflow `long` for extreme values, and the cast to `int` keeps only the low 32 bits, so a difference of exactly 2^32 becomes 0 and large differences can change sign.',
          },
          {
            id: 'never-zero',
            text: '`minorUnits < o.minorUnits ? -1 : 1`',
            rationale:
              'It never returns 0, so an object does not even compare equal to itself. `TreeMap.get` with an equal key misses and `put` adds duplicates.',
          },
          {
            id: 'exact',
            text: '`Math.toIntExact(minorUnits - o.minorUnits)`',
            rationale: 'It detects the narrowing overflow by throwing `ArithmeticException`, which turns ordinary comparisons of large amounts into failures.',
          },
        ],
        answer: 'long-compare',
      },
    ],
    explanation:
      'Three contracts meet in this class:\n\n- **`hashCode` and `equals`**: equal objects must have equal hash codes. The hash must therefore be built only from fields that `equals` uses (using fewer is legal but weaker; using identity is wrong).\n- **`compareTo` itself**: the sign must be antisymmetric, the relation transitive, and `x.compareTo(x)` must be 0.\n- **`compareTo` and `equals`**: the `Comparable` documentation strongly recommends that `compareTo` return 0 exactly when `equals` is true. Sorted collections such as `TreeMap` and `TreeSet` use only `compareTo` to decide whether two keys are the same, while hash-based collections use `equals`. If the two disagree, the same set of objects yields different collections.\n\n`Long.compare` is the safe way to compare numbers: subtraction overflows for values far apart, and narrowing a `long` difference to `int` discards the high bits. The same applies to `Comparator.comparingLong(...).thenComparing(...)`, which is an equally good way to write it.',
    productionImplications:
      'Inconsistent `compareTo` and broken comparators fail rarely and expensively: a `TreeMap` that merges two currencies into one balance, a sort that throws `IllegalArgumentException: Comparison method violates its general contract!` only for certain input orders, or a ranking that flips for amounts beyond 2^31. Test comparison methods with property-based tests (antisymmetry, transitivity, consistency with `equals`) and with extreme values, and prefer the `Comparator` combinators to hand-written arithmetic.',
    misconceptions: [
      {
        claim: '`a - b` is a fine implementation of a numeric comparison.',
        correction: 'It overflows when the values are far apart, and for `long` fields the cast to `int` truncates. Use `Integer.compare` or `Long.compare`.',
      },
      {
        claim: 'A `TreeSet` decides membership with `equals`, like every other `Set`.',
        correction: 'It uses `compareTo` or its comparator only. That is why an ordering inconsistent with `equals` makes a `TreeSet` disagree with a `HashSet` on the same elements.',
      },
    ],
    modelAnswer:
      'For hashCode I use Objects.hash over the same two fields equals compares, so equal values always hash the same. For compareTo I compare the currency first and then the amount with Long.compare. Comparing the currency matters because TreeMap uses only compareTo to decide whether two keys are the same: if I ignored it, a hundred euros and a hundred dollars would collapse into one key in the TreeMap but stay separate in the HashMap. And I use Long.compare instead of subtracting, because subtraction can overflow and the cast to int throws away the high bits.',
    followUps: [
      {
        prompt: 'Name a JDK class whose natural ordering is inconsistent with `equals`, and the bug it causes.',
        difficulty: 'intermediate',
        keyPoints: [
          '`BigDecimal`: `2.0` and `2.00` compare as equal but are not `equals` because the scale differs',
          'A `HashSet` keeps both, a `TreeSet` keeps one',
          'Map keys loaded from a database with a different scale miss in hash-based maps',
          'Normalise the scale at the boundary or compare with `compareTo` deliberately',
        ],
      },
      {
        prompt: 'A comparator is `Comparator.comparing(Trade::price)` and is used for a `TreeSet<Trade>` of open trades. What goes wrong, and how do you fix it?',
        difficulty: 'advanced',
        keyPoints: [
          'Two different trades with the same price compare as equal, so the second is silently not added',
          'The comparator must break ties with a unique key, for example `thenComparing(Trade::id)`',
          'The same issue affects `TreeMap` keys and `PriorityQueue` is unaffected because it allows duplicates',
          'A comparator used for a sorted set must be consistent with equality of the elements',
        ],
      },
    ],
    prerequisites: ['equals and hashCode', 'Comparable', 'Integer overflow'],
    versions: [{ tech: 'Java', range: '16+', note: 'The `instanceof` pattern in `equals` needs Java 16 or later.' }],
    references: [
      {
        title: 'Comparable (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Comparable.html',
        kind: 'official',
      },
      {
        title: 'Object.hashCode (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html#hashCode()',
        kind: 'official',
      },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 11: Always override hashCode when you override equals; Item 14: Consider implementing Comparable' },
    ],
    hints: ['Which method does a `TreeMap` use to decide that two keys are the same?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'java-contracts-008',
    tags: ['equals', 'symmetry', 'inheritance', 'liskov'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Equality between a class and its subclass',
    prompt:
      'Consider the two classes in the exhibit and `Price p = new Price(500); DiscountedPrice d = new DiscountedPrice(500, "spring");`.\n\nWhich statements are true? Select all that apply.',
    exhibits: [
      {
        id: 'classes',
        kind: 'code',
        language: 'java',
        code: code`
          public class Price {
              protected final long minor;

              public Price(long minor) { this.minor = minor; }

              @Override
              public boolean equals(Object o) {
                  return o instanceof Price p && minor == p.minor;
              }

              @Override
              public int hashCode() { return Long.hashCode(minor); }
          }

          public class DiscountedPrice extends Price {
              private final String campaign;

              public DiscountedPrice(long minor, String campaign) {
                  super(minor);
                  this.campaign = campaign;
              }

              @Override
              public boolean equals(Object o) {
                  return o instanceof DiscountedPrice d
                          && super.equals(d)
                          && campaign.equals(d.campaign);
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'symmetry',
        text: '`p.equals(d)` is true while `d.equals(p)` is false, so `equals` is not symmetric.',
        rationale:
          'Correct. `Price.equals` accepts any `Price`, including a subclass instance, and compares only `minor`. `DiscountedPrice.equals` rejects anything that is not a `DiscountedPrice`.',
      },
      {
        id: 'hashset',
        text: 'A `HashSet<Price>` containing only `d` reports `contains(p)` as true, while one containing only `p` reports `contains(d)` as false.',
        rationale:
          'Correct. Both have the same hash code, so the lookup reaches `equals`, and `HashMap` calls it on the argument: `p.equals(d)` in the first case, `d.equals(p)` in the second.',
      },
      {
        id: 'getclass',
        text: 'Using `getClass() == o.getClass()` in `Price.equals` makes the relation symmetric, but a subclass adding no state can never equal a plain `Price`.',
        rationale:
          'Correct. Then neither `p.equals(d)` nor `d.equals(p)` holds. The price is a violation of substitutability: for example a framework proxy subclass is never equal to the real object.',
      },
      {
        id: 'hashcode',
        text: 'The `hashCode` contract is broken because `DiscountedPrice` has a stricter `equals` but does not override `hashCode` to include `campaign`.',
        rationale:
          'Objects that `DiscountedPrice.equals` considers equal have the same `minor`, so the inherited hash is equal too. Using fewer fields than `equals` is allowed.',
      },
      {
        id: 'lenient',
        text: 'Letting `DiscountedPrice.equals` accept a plain `Price` and compare only `minor` in that case fixes every contract problem.',
        rationale:
          'It restores symmetry but breaks transitivity: `new DiscountedPrice(500, "spring")` equals `p`, `p` equals `new DiscountedPrice(500, "summer")`, yet the two discounted prices are not equal.',
      },
      {
        id: 'reflexive',
        text: '`d.equals(d)` returns false, because the `instanceof DiscountedPrice` pattern fails when the argument is the receiver itself, so reflexivity is violated as well.',
        rationale: '`d` is a `DiscountedPrice` with the same `minor` and the same campaign as itself, so the method returns true.',
      },
    ],
    answer: ['symmetry', 'hashset', 'getclass'],
    explanation:
      'The `equals` contract requires reflexivity, symmetry, transitivity and consistency. Adding a value field in a subclass of an instantiable class with value equality cannot satisfy all of them while keeping substitutability; this is the classic result explained in *Effective Java*.\n\n- With `instanceof` in the base and a stricter check in the subclass, **symmetry** breaks: the base class compares a `DiscountedPrice` as a `Price`, the subclass refuses the comparison.\n- The asymmetry leaks into collections in an **order-dependent** way. `HashMap` (and so `HashSet`) evaluates `key.equals(existingKey)` with the argument as the receiver, so the answer depends on which object is in the set and which is being looked up. `ArrayList.contains` does the same.\n- Making the subclass lenient towards plain prices fixes symmetry and breaks **transitivity** instead.\n- `getClass()` comparison gives a correct equivalence relation by refusing cross-class equality entirely, but then a subclass that only adds behaviour, or a proxy generated by a framework, is never equal to the base instance.\n\nThe usual way out is **composition**: `DiscountedPrice` holds a `Price` and a campaign instead of extending `Price`, or the hierarchy is sealed and only leaf classes, such as records, define equality.',
    productionImplications:
      'Asymmetric `equals` causes bugs that depend on insertion order: deduplication that keeps or drops elements depending on which arrived first, `List.remove(Object)` removing a different element than expected, and caches that hit for some lookups and miss for others. JPA entities are a common place for this, because proxies are subclasses: there `getClass()` breaks equality with proxies, so equality is usually based on an id with `instanceof` and declared `final` in the base entity. For value types, avoid inheritance altogether and use records or final classes.',
    misconceptions: [
      {
        claim: 'A subclass that adds a field just needs to override `equals` to compare that field as well.',
        correction:
          'If the superclass is instantiable and uses `instanceof`, the subclass cannot add a value component without breaking symmetry or transitivity. Prefer composition.',
      },
      {
        claim: '`getClass()`-based `equals` is always the safer choice.',
        correction:
          'It gives a correct equivalence relation but breaks substitutability: proxies and stateless subclasses are never equal to base instances, which hurts with ORMs and mocking libraries.',
      },
    ],
    modelAnswer:
      'The first three are true. Price.equals accepts any Price including a subclass, while DiscountedPrice.equals only accepts DiscountedPrice, so p equals d but d does not equal p. That shows up in a HashSet in an order-dependent way, because the set calls equals on the object being looked up. Switching the base to getClass makes it symmetric but means no subclass, not even a proxy, can equal a plain Price. The hashCode is fine, since equal objects still share minor, and making the subclass lenient would trade the symmetry problem for a transitivity problem. My fix is composition, or final value classes and records, instead of extending a class that defines value equality.',
    followUps: [
      {
        prompt: 'How do records and sealed hierarchies avoid this problem?',
        difficulty: 'advanced',
        keyPoints: [
          'Records are implicitly final, so no subclass can add state and break their generated `equals`',
          'A record\'s `equals` requires the argument to be of the same record class',
          'In a sealed hierarchy, only the final leaf types define equality; the interface defines none',
          'Cross-type comparisons are then expressed explicitly, for example by comparing extracted values',
        ],
      },
      {
        prompt: 'A JPA entity base class uses `getClass()` in `equals`. Which failure would you expect, and what is the usual fix?',
        difficulty: 'expert',
        keyPoints: [
          'A lazy-loaded reference is a proxy subclass, so `entity.equals(proxyOfSameRow)` is false',
          'Sets of entities can then contain the same row twice, and `contains` misses',
          'Use `instanceof` with the entity type (or the provider\'s unproxy utility) and compare a stable identifier',
          'Make `equals` and `hashCode` final in the base so subclasses cannot reintroduce asymmetry; keep `hashCode` constant per class if the id is assigned late',
        ],
      },
    ],
    prerequisites: ['The equals contract', 'Inheritance', 'How HashSet looks up elements'],
    versions: [{ tech: 'Java', range: '16+', note: 'The `instanceof` pattern syntax needs Java 16 or later; the contract issue applies to all versions.' }],
    references: [
      {
        title: 'Object.equals (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html#equals(java.lang.Object)',
        kind: 'official',
      },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 10: Obey the general contract when overriding equals' },
    ],
    hints: ['Evaluate `p.equals(d)` and `d.equals(p)` separately.', 'Which object does `HashSet.contains` call `equals` on?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: 'c15c15e30ce950ae', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against an executed run of the exhibit classes on JDK 17.0.15 (p.equals(d) true, d.equals(p) false, d.equals(d) true, equal hash codes, HashSet results as stated).' },
  },
  {
    id: 'java-contracts-009',
    tags: ['error-handling', 'exception-design', 'logging', 'api-errors'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'Setting an error-handling policy for a service',
    prompt:
      'You join a team that owns a Java payment service. Error handling is inconsistent: some layers declare checked exceptions, others return `null` or error codes, controllers catch `Exception` and return HTTP 500 for everything including validation failures, and a single failure often appears five times in the logs at different layers.\n\nDescribe the error-handling approach you would establish, and how you would introduce it.',
    rubric: [
      { id: 'classify', text: 'Classifies failures: expected business outcomes, invalid input, infrastructure failures (transient or not), and programming errors', weight: 3, level: 'must' },
      { id: 'mapping', text: 'Maps each class to behaviour and HTTP status: 4xx with a structured body for client errors, 409 or a domain status for business rejections, 5xx or 503 for infrastructure failures', weight: 3, level: 'must' },
      { id: 'translate', text: 'Translates exceptions at layer boundaries while chaining the cause, so lower-level types do not leak and no root cause is lost', weight: 2, level: 'must' },
      { id: 'log-once', text: 'Logs once, where the exception is handled, with the full chain and a correlation id; no log-and-rethrow', weight: 2, level: 'must' },
      { id: 'checked', text: 'Gives a reasoned position on checked versus unchecked exceptions, or result types for expected outcomes', weight: 2, level: 'senior' },
      { id: 'retry', text: 'Separates retryable from non-retryable failures, with idempotency for retried payment operations', weight: 2, level: 'senior' },
      { id: 'no-swallow', text: 'Bans swallowing and `null` as an error signal; programming errors fail fast and are alerted on', weight: 2, level: 'senior' },
      { id: 'rollout', text: 'Introduces it incrementally: a central handler, a small exception hierarchy, a written guideline, static-analysis rules, and fixing hot spots first', weight: 2, level: 'staff' },
      { id: 'observability', text: 'Connects errors to metrics and alerts by class, so business rejections do not page anyone and infrastructure errors do', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Proposes catching `Exception` everywhere to keep the service up',
      'Treats all failures the same, for example everything as HTTP 500 or everything as a logged error',
      'Wraps exceptions without passing the cause',
      'Retries every failure, including non-idempotent payment operations and validation errors',
    ],
    explanation:
      'A good error-handling policy starts by separating kinds of failure, because each needs different handling:\n\n- **Expected business outcomes** (insufficient funds, duplicate request, limit exceeded) are part of the domain. They are returned or thrown as specific domain types, mapped to a meaningful response, counted as metrics, and not logged as errors.\n- **Invalid input** is rejected at the boundary with a 400-class response and a structured body (for example RFC 9457 problem details) that tells the client what to fix.\n- **Infrastructure failures** (timeouts, connection errors, deadlocks) are translated into the service\'s own exception types with the cause chained. They may be retried if the operation is idempotent, and they surface as 503 or 500.\n- **Programming errors** (null dereferences, illegal states) are not caught locally. They fail the request, are logged once with the full trace, and alert.\n\nOn checked exceptions, a common modern position is: unchecked for infrastructure and programming errors, which callers cannot handle locally; checked exceptions or result types (a sealed interface of outcomes) for expected outcomes that the immediate caller must decide on.\n\nFor logging, the rule is **log where you handle**, not where you translate or rethrow. Lower layers add context by wrapping with a cause, and a central handler (controller advice, message listener error handler) logs once with a correlation id.\n\nIntroducing it works best incrementally: a central exception handler and a small exception hierarchy first, a one-page guideline, static-analysis rules for swallowed exceptions and missing causes, and then fixing the noisiest paths found in the logs.',
    productionImplications:
      'The cost of inconsistent error handling is paid during incidents and by clients. A 500 for a validation error makes clients retry requests that will never succeed, a swallowed exception turns a failed payment into a silent `null`, and five log entries per failure hide the real error rate. Alerting should distinguish classes: a spike in business rejections is a product signal, a spike in infrastructure errors is a page. Retrying requires idempotency keys for payment operations, otherwise a timeout followed by a retry can charge twice.',
    misconceptions: [
      {
        claim: 'Catching `Exception` at every layer makes a service more robust.',
        correction:
          'It hides programming errors, loses causes and leaves the system in unknown states. Catch what you can handle, translate at boundaries, and let the rest reach one central handler.',
      },
      {
        claim: 'Checked exceptions are the only honest way to signal failures in Java.',
        correction:
          'They work for expected outcomes the immediate caller handles, but for infrastructure failures they force every layer to declare or wrap them. Result types and unchecked exceptions are common, deliberate alternatives.',
      },
    ],
    modelAnswer:
      'I would start by agreeing on four kinds of failure, because each one needs different handling. Business outcomes like insufficient funds are part of the domain: specific types, a clear response such as 409 or 422, a metric, and no error log. Invalid input is rejected at the edge with a 400 and a problem-details body. Infrastructure failures get translated into our own exception types with the cause chained, retried only when the operation is idempotent, and returned as 503. Programming errors are not caught at all locally; they reach the central handler, which logs them once with the trace and alerts.\n\nOn checked versus unchecked, I use unchecked exceptions for infrastructure and bugs, and either checked exceptions or a sealed result type for outcomes the caller has to decide on. The logging rule is to log where the exception is handled, never log and rethrow.\n\nTo introduce it I would add the central handler and a small hierarchy first, write a one-page guideline, add static-analysis rules for swallowed exceptions and missing causes, and fix the paths that produce the most log noise first, so the team sees the benefit early.',
    followUps: [
      {
        prompt: 'A call to the card processor times out. Should the service retry, and what must be true for that to be safe?',
        difficulty: 'advanced',
        keyPoints: [
          'A timeout means the outcome is unknown: the charge may or may not have happened',
          'Retry only with an idempotency key the processor honours, so a repeat cannot charge twice',
          'Otherwise query the status before deciding, or mark the payment as pending and reconcile',
          'Bound retries with backoff and a deadline; surface the unknown state to the client honestly',
        ],
        modelAnswer:
          'A timeout is not a failure, it is an unknown outcome: the processor may have charged the card. So I only retry if the request carries an idempotency key that the processor deduplicates on; then a retry either performs the charge once or returns the original result. Without that I would query the payment status first, or record the payment as pending and let reconciliation settle it. Retries are bounded, with backoff and an overall deadline, and the client gets a pending status rather than a false failure.',
      },
      {
        prompt: 'How would you represent expected outcomes such as "insufficient funds" and "limit exceeded": exceptions or return values? Defend your choice.',
        difficulty: 'advanced',
        keyPoints: [
          'Exceptions for expected outcomes are invisible in signatures (if unchecked) and costly if they build stack traces',
          'A sealed result type makes outcomes explicit and lets the compiler enforce handling with exhaustive switches',
          'Exceptions remain reasonable when the outcome must abort a deep call stack or a transaction',
          'Whatever the choice, the API boundary maps outcomes to stable error codes clients can rely on',
        ],
        modelAnswer:
          'For outcomes that are part of normal business, I prefer a sealed result type, for example Approved, InsufficientFunds and LimitExceeded as records. The signature then tells the caller what can happen, and an exhaustive switch forces them to handle it. Exceptions are still fine when the outcome must abort a transaction several layers down, and in that case I use specific unchecked domain exceptions without relying on their stack traces. Either way, the API layer maps each outcome to a stable error code and status, because clients build logic on those, not on our exception classes.',
      },
    ],
    prerequisites: ['Checked and unchecked exceptions', 'HTTP status codes', 'Idempotency'],
    versions: [],
    references: [
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Chapter 10: Exceptions (Items 69 to 77)' },
      { title: 'RFC 9457: Problem Details for HTTP APIs', url: 'https://www.rfc-editor.org/rfc/rfc9457', kind: 'spec' },
      { title: 'RFC 9110: HTTP Semantics, sections 15.5.10 (409 Conflict), 15.5.21 (422 Unprocessable Content), 15.6.4 (503 Service Unavailable)', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec' },
      {
        title: 'The Java Tutorials: Unchecked Exceptions, The Controversy',
        url: 'https://docs.oracle.com/javase/tutorial/essential/exceptions/runtime.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 420,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'claims', 'references', 'versions'],
      fingerprint: '01e5bd5e9444c183',
      limitations: 'RFC 9457 and 9110 sections were read. The error-handling policy is guidance, not verified fact. Effective Java items were not consulted.',
    },
  },
  {
    id: 'java-contracts-010',
    tags: ['records', 'equals', 'floating-point', 'nan'],
    difficulty: 'expert',
    format: 'predict-output',
    interaction: 'single',
    title: 'Records with a double component compared in five ways',
    prompt: 'What does this program print? The five values appear one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class RecordEquality {
              record Rate(double value) {}

              public static void main(String[] args) {
                  double nan = Double.NaN;
                  System.out.println(nan == nan);
                  System.out.println(new Rate(nan).equals(new Rate(nan)));
                  System.out.println(0.0 == -0.0);
                  System.out.println(new Rate(0.0).equals(new Rate(-0.0)));
                  System.out.println(new Rate(0.1 + 0.2).equals(new Rate(0.3)));
              }
          }
        `,
        expectedOutput: 'false\ntrue\ntrue\nfalse\nfalse\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`false`, `true`, `true`, `false`, `false`',
        rationale:
          'Correct. Primitive `==` follows IEEE 754: NaN is unequal to itself and the two zeros are equal. A record compares a `double` component as `Double.compare` does, which treats NaN as equal to NaN and 0.0 as different from -0.0.',
      },
      {
        id: 'b',
        text: '`false`, `false`, `true`, `true`, `false`',
        rationale:
          'This assumes the generated `equals` uses `==` on primitive components. The specification says it compares them with the wrapper class\'s `compare` method, which inverts both special cases.',
      },
      {
        id: 'c',
        text: '`true`, `true`, `true`, `true`, `false`',
        rationale: 'Primitive `==` on doubles is IEEE 754 comparison, under which NaN is not equal to anything, including itself.',
      },
      {
        id: 'd',
        text: '`false`, `true`, `true`, `false`, `true`',
        rationale:
          '`0.1 + 0.2` is `0.30000000000000004` in binary floating point, a different `double` from `0.3`. Records do not compare with a tolerance.',
      },
      {
        id: 'e',
        text: '`false`, `false`, `true`, `false`, `false`',
        rationale:
          'The two NaN values have identical bits and `Double.compare(NaN, NaN)` is 0, so the record comparison is true, unlike primitive `==`.',
      },
    ],
    answer: 'a',
    explanation:
      'There are two notions of floating-point equality in Java:\n\n- **Primitive `==`** follows IEEE 754 arithmetic comparison: `NaN == NaN` is false, and `0.0 == -0.0` is true.\n- **`Double.equals` and `Double.compare`** define a total order suitable for collections: NaN equals itself (so a NaN key can be found in a `HashMap`), and `-0.0` is smaller than `0.0`, so they are different.\n\nThe `Record.equals` specification says that a primitive component is compared as if by the corresponding wrapper class\'s `compare` method returning 0. So records follow the second notion: `new Rate(NaN)` equals another `new Rate(NaN)`, and `Rate(0.0)` does not equal `Rate(-0.0)`. The generated `hashCode` is consistent with this.\n\nThe last line is ordinary binary floating point: `0.1 + 0.2` produces `0.30000000000000004`, which is a different `double` from `0.3`, and neither form of equality uses a tolerance.',
    productionImplications:
      'Records holding `double` values (rates, prices, coordinates) behave differently from the arithmetic code around them: a value computed as `-0.0` (for example `-1 * 0.0` or rounding a small negative number) is a different map key from `0.0`, and records with NaN are equal while the fields compare unequal with `==`. Equality on computed doubles is fragile anyway. For money use `long` minor units or `BigDecimal`; for measurements compare with an explicit tolerance and do not use such records as map keys or for deduplication.',
    misconceptions: [
      {
        claim: 'A record\'s `equals` compares primitive components with `==`.',
        correction:
          'It compares them as the wrapper\'s `compare` method would. For `float` and `double` this differs from `==` for NaN and for signed zeros.',
      },
      {
        claim: '`0.0` and `-0.0` are the same value.',
        correction:
          'They compare equal with `==`, but they have different bits, `Double.equals` distinguishes them, and `1 / 0.0` and `1 / -0.0` give infinities of opposite sign.',
      },
    ],
    modelAnswer:
      'It prints false, true, true, false, false. Primitive double equals follows IEEE 754, so NaN is not equal to itself and positive and negative zero are equal. A record\'s equals is specified to compare primitive components like Double.compare, which is a total order: NaN equals NaN and minus zero is less than zero. So the records give the opposite answers for both special cases. The last line is plain binary floating point: point one plus point two is not exactly point three. This is one reason I keep money out of doubles and avoid records with computed doubles as map keys.',
    followUps: [
      {
        prompt: 'Why does `Double.equals` deliberately differ from `==`?',
        difficulty: 'advanced',
        keyPoints: [
          'Collections need an equivalence relation: reflexive, symmetric, transitive',
          'With IEEE semantics NaN would not be equal to itself, so a NaN key could never be found in a HashMap',
          'Distinguishing the zeros keeps `equals` consistent with `hashCode` and with the bit representation used by `Double.compare`',
          'Arithmetic code keeps IEEE semantics through the primitive operators',
        ],
      },
      {
        prompt: 'A `TreeSet<Double>` and a `HashSet<Double>` are filled with the same computed values, which include `0.0`, `-0.0` and several NaNs. What do they contain?',
        difficulty: 'expert',
        keyPoints: [
          'Both use the total order or equality of `Double`, so `0.0` and `-0.0` are two elements in each',
          'All NaN values collapse into one element in each set, because `Double.equals` and `compare` treat NaN as equal (canonical NaN via `doubleToLongBits`)',
          'So the two sets agree with each other, but disagree with any code that deduplicates with primitive `==`',
          'Sorting puts -0.0 before 0.0 and NaN after positive infinity',
        ],
      },
    ],
    prerequisites: ['Records', 'IEEE 754 floating point', 'equals and hashCode'],
    versions: [{ tech: 'Java', range: '16+', note: 'Records are final since Java 16 (JEP 395).' }],
    references: [
      {
        title: 'Record.equals (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Record.html#equals(java.lang.Object)',
        kind: 'official',
      },
      {
        title: 'Double.equals (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Double.html#equals(java.lang.Object)',
        kind: 'official',
      },
    ],
    hints: ['Which method does the generated `equals` use for a `double` component?', 'Is `0.1 + 0.2` exactly representable?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
])
