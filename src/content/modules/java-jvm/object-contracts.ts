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
  {
    id: 'java-contracts-011',
    tags: ['scope', 'shadowing', 'local-variables', 'parameters'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Which variable does each name refer to',
    prompt: 'What does this program print? Think about which declaration each name in `run` resolves to at each point.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Scopes {
              static int count = 10;
              int total = 100;

              void run(int total) {
                  total = total + 1;
                  this.total = this.total + total;
                  int count = 5;
                  {
                      int inner = count * 3;
                      count = inner;
                  }
                  System.out.println(count + " " + Scopes.count + " " + total + " " + this.total);
              }

              public static void main(String[] args) {
                  new Scopes().run(7);
              }
          }
        `,
        expectedOutput: '15 10 8 108\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`15 10 8 108`',
        rationale:
          'Correct. The parameter `total` shadows the field, so `total = total + 1` makes the parameter 8 and `this.total` becomes 100 + 8. The local `count` shadows the static field, which stays 10. The block assigns to the enclosing local `count`, which is still in scope there, so it ends as 15.',
      },
      {
        id: 'b',
        text: '`5 10 8 108`',
        rationale:
          'This treats the braces as a scope for `count` too. Only `inner` ends at the closing brace. `count = inner` assigns to the local declared before the block, so the change stays.',
      },
      {
        id: 'c',
        text: '`15 15 8 108`',
        rationale:
          'The local `int count` is a new variable that hides the static field inside `run`. Assigning to it never touches `Scopes.count`.',
      },
      {
        id: 'd',
        text: '`15 10 108 108`',
        rationale:
          'An unqualified name resolves to the innermost declaration in scope. In `run` that is the parameter, not the field, so the last `total` printed is the parameter 8, not the field.',
      },
      {
        id: 'e',
        text: '`15 10 8 107`',
        rationale:
          'A parameter is an ordinary local variable of the method, so `total = total + 1` changes it before the next statement reads it. The field receives 100 + 8, not 100 + 7.',
      },
    ],
    answer: 'a',
    explanation:
      'Scope is the part of the program in which a name refers to a declaration (JLS 6.3). A declaration of a local variable or parameter **shadows** a field with the same name for the rest of its scope (JLS 6.4.1), and a name written without a qualifier always means the innermost declaration in scope.\n\nTrace `run(7)`:\n\n1. `total` is the parameter: 7 becomes 8.\n2. `this.total` names the field explicitly: 100 + 8 = 108.\n3. `int count = 5` declares a local that hides the static field for the rest of the method body. The static `Scopes.count` is untouched and still 10.\n4. Inside the block, `inner` is 5 * 3 = 15, and `count = inner` assigns to the local `count`. `inner` goes out of scope at the closing brace; the local `count` lives until the method returns.\n5. The line prints local `count` (15), the static (10), the parameter (8) and the field (108).\n\nScope is about *names*, lifetime about *variables*: each variable here lives from its declaration until its scope ends, while the object that `this` refers to outlives the call.',
    productionImplications:
      'Shadowing is a frequent source of silent bugs: a constructor parameter named like a field, assigned without `this.`, leaves the field at its default value and compiles without error. IDE inspections and static analysers can flag it. Name parameters distinctively or always qualify fields, and keep methods short enough that a reader can see every declaration in scope.',
    misconceptions: [
      {
        claim: 'Curly braces always create a separate copy of every variable used inside them.',
        correction:
          'Braces limit the scope of variables *declared* inside them. A variable declared outside the block is the same variable inside it, and assignments to it persist after the block.',
      },
      {
        claim: 'A local variable with the same name as a field replaces the field.',
        correction: 'It only hides the name within its scope. The field still exists and can be reached with `this.name` or `ClassName.name`.',
      },
    ],
    modelAnswer:
      'It prints 15 10 8 108. The parameter total hides the field, so the increment applies to the parameter and the field gets 100 plus 8 through this.total. The local count hides the static field, so the static stays 10, while the block just assigns to the local, which is still in scope there, so it ends at 15. The general rule is that an unqualified name means the innermost declaration, and braces only end the scope of what was declared inside them.',
    followUps: [
      {
        prompt: 'A constructor `Account(String id) { id = id; }` compiles. What happens, and how do you prevent it?',
        difficulty: 'foundational',
        keyPoints: [
          'Both sides refer to the parameter, so the field is never assigned and keeps its default (null)',
          'Qualify the field with `this.id`, or give the parameter another name',
          'Declare the field `final`: the compiler then reports that it may not have been initialised',
        ],
      },
      {
        prompt: 'How does scope differ from lifetime for a local variable captured by a lambda?',
        difficulty: 'intermediate',
        keyPoints: [
          'The name is in scope only inside the method, but the lambda keeps the captured value after the method returns',
          'Java captures the value, so the variable must be effectively final',
          'The object that the captured reference points to stays reachable as long as the lambda is',
        ],
      },
    ],
    prerequisites: ['Local variables', 'Fields and parameters'],
    versions: [{ tech: 'Java', range: '1.0+' }],
    references: [
      { title: 'Java Language Specification, section 6.3: Scope of a Declaration', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-6.html#jls-6.3', kind: 'spec' },
      { title: 'Java Language Specification, section 6.4.1: Shadowing', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-6.html#jls-6.4.1', kind: 'spec' },
    ],
    hints: ['Which declaration does `total` mean on the first line of `run`?', 'Does the closing brace end the scope of `count`?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Output reproduced on JDK 17.0.15 (snippet check). JLS 6.3, 6.4 and 6.4.1 read: scope, shadowing and the rule against redeclaring a parameter are as stated. Not verified: the IDE and static-analyser remark in productionImplications.', fingerprint: 'ddb5befbd6ce3b4e' },
  },
  {
    id: 'java-contracts-012',
    tags: ['static-typing', 'compile-time', 'conversions', 'types'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What the compiler decides from declared types',
    prompt:
      'Java is statically typed: the compiler checks every expression against the **declared** type of the variables involved. Assume Java 17 and that each statement is the body of `main`. Select **all** statements that are correct.',
    options: [
      {
        id: 'object-length',
        text: 'With `Object o = "abc";` the call `o.length()` does not compile, even though `o` refers to a `String` at run time.',
        rationale:
          'Correct. Member access is checked against the static type, `Object`, which has no `length()` method. A cast, `((String) o).length()`, is needed.',
      },
      {
        id: 'int-literal',
        text: '`int x = 3_000_000_000;` does not compile, because the literal does not fit the type `int`.',
        rationale: 'Correct. An `int` literal must be in the range of `int` (JLS 3.10.1). `3_000_000_000L` would be a `long` literal.',
      },
      {
        id: 'int-overflow',
        text: '`long big = Integer.MAX_VALUE + 1;` compiles and stores -2147483648, because the addition is done in `int` before the result is widened.',
        rationale:
          'Correct. Both operands are `int`, so the sum is computed in 32 bits and wraps. Only afterwards is the result converted to `long`. Writing `Integer.MAX_VALUE + 1L` gives 2147483648.',
      },
      {
        id: 'object-plus',
        text: '`Object o = 5; int n = o + 1;` compiles, because `o` holds an `Integer` at run time and `Integer` unboxes to `int`.',
        rationale: 'Incorrect. The operator `+` is checked against the static type `Object`, for which it is not defined, so the compiler reports bad operand types.',
      },
      {
        id: 'list-invariance',
        text: '`List<Object> l = new ArrayList<String>();` compiles, because every `String` is an `Object`.',
        rationale:
          'Incorrect. Generic types are invariant: `ArrayList<String>` is not a subtype of `List<Object>`. Otherwise `l.add(42)` would put an `Integer` in a list of strings.',
      },
      {
        id: 'cast-unchecked',
        text: 'A cast such as `(String) o` is verified only by the compiler, so a wrong cast never fails when the program runs.',
        rationale: 'Incorrect. For a reference cast the compiler checks that it is plausible; the JVM checks the actual object and throws `ClassCastException` if it is not a `String`.',
      },
    ],
    answer: ['object-length', 'int-literal', 'int-overflow'],
    explanation:
      'A **type** says which values a variable may hold and which operations are allowed on them. In a statically typed language the compiler decides this from declarations, before the program runs:\n\n- **Member access** uses the declared type. `Object o` only exposes `Object` members, whatever it refers to. The *run-time* class matters later, when an overridable method is called, but not for deciding whether the code compiles.\n- **Literals and arithmetic** are typed. A literal that does not fit its type is an error; an expression of two `int`s is an `int` and wraps on overflow, with no warning, even if it is assigned to a `long`.\n- **Generic types are invariant**, so `ArrayList<String>` cannot be assigned to `List<Object>`.\n- **Casts** have a compile-time check (is the cast possible?) and a run-time check (is the object an instance?). The second is what raises `ClassCastException`.\n\nCompare with a dynamically typed language such as Python, where the same `o.length()` is looked up on the actual object when it runs and fails then, not before.',
    productionImplications:
      'Static types remove a class of failures before deployment, but they do not remove overflow or wrong casts. Arithmetic on money, counters and timestamps should be done in a wide enough type from the first operand (`1000L * seconds`), or with `Math.addExact` and friends where overflow must fail loudly. Heavy use of `Object` and casts gives away the compiler help and moves failures to run time.',
    misconceptions: [
      {
        claim: 'The compiler looks at the object a variable refers to, so a String stored in an Object variable can use String methods.',
        correction: 'Only the declared type counts for compile-time checks. The object is consulted at run time, for overridden method dispatch and cast checks.',
      },
      {
        claim: 'Assigning an int expression to a long variable avoids overflow.',
        correction: 'The expression is evaluated first, in its own type. Widening happens afterwards and cannot restore bits that were lost.',
      },
    ],
    modelAnswer:
      'Three are correct. The compiler checks member access against the declared type, so o.length() on an Object variable does not compile. An int literal has to fit int, so three billion is rejected. And Integer.MAX_VALUE plus 1 is computed in int, wraps to minus 2147483648, and only then widens to long. The Object plus 1 case does not compile because the operator is checked against Object, generics are invariant so the List of Object assignment is rejected, and a wrong cast does fail at run time with ClassCastException.',
    followUps: [
      {
        prompt: 'How would you make a time calculation `days * 86_400_000` safe for large `days`?',
        difficulty: 'intermediate',
        keyPoints: [
          'If `days` is an `int`, the product is computed in `int` and overflows after about 24 days',
          'Make one operand `long`, for example `86_400_000L`, so the multiplication is done in 64 bits',
          '`Math.multiplyExact` throws `ArithmeticException` on overflow instead of wrapping',
        ],
      },
    ],
    prerequisites: ['Primitive types', 'Static versus dynamic typing'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      { title: 'Java Language Specification, chapter 4: Types, Values, and Variables', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html', kind: 'spec' },
      { title: 'Java Language Specification, section 3.10.1: Integer Literals', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-3.html#jls-3.10.1', kind: 'spec' },
      { title: 'Java Language Specification, section 4.2.2: Integer Operations', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html#jls-4.2.2', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Each statement compiled or run on JDK 17.0.15 (javac messages for o.length(), 3_000_000_000, o + 1 and List<Object>; wrap to -2147483648; ClassCastException). JLS 3.10.1 read. Not verified: the Math.addExact advice and the Python comparison, which are general knowledge.', fingerprint: '7eee6125c68af1ab' },
  },
  {
    id: 'java-contracts-013',
    tags: ['pass-by-value', 'references', 'parameters', 'immutability'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'What a caller sees after calling methods that change their parameters',
    prompt: 'What does this program print? The three values appear one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class PassBy {
              static class Account {
                  String owner;
                  Account(String owner) { this.owner = owner; }
              }

              static void rename(Account a) {
                  a.owner = "Bob";
                  a = new Account("Carol");
                  a.owner = "Dave";
              }

              static void bump(int n) {
                  n++;
              }

              static void shout(String s) {
                  s = s.toUpperCase();
              }

              public static void main(String[] args) {
                  Account acc = new Account("Ann");
                  int n = 1;
                  String s = "x";
                  rename(acc);
                  bump(n);
                  shout(s);
                  System.out.println(acc.owner);
                  System.out.println(n);
                  System.out.println(s);
              }
          }
        `,
        expectedOutput: 'Bob\n1\nx\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`Bob`, `1`, `x`',
        rationale:
          'Correct. Java passes a copy of each argument value. For `acc` that value is a reference, so `a.owner = "Bob"` changes the shared object, while `a = new Account(...)` only changes the method-local copy of the reference. `n` and `s` cannot be changed through their copies.',
      },
      {
        id: 'b',
        text: '`Dave`, `2`, `X`',
        rationale:
          'This is pass by reference for everything: the method would act on the caller variables themselves. Java never does that; the parameters are separate variables initialised from the arguments.',
      },
      {
        id: 'c',
        text: '`Ann`, `1`, `x`',
        rationale:
          'This assumes the object is copied when it is passed. Only the reference is copied, so both the caller and the method reach the same `Account` and the first assignment is visible.',
      },
      {
        id: 'd',
        text: '`Dave`, `1`, `x`',
        rationale:
          'This assumes that assigning to the parameter `a` rebinds the caller variable `acc`. The assignment changes only the local copy of the reference, so the new `Account("Carol")` and its owner `Dave` are invisible to the caller.',
      },
      {
        id: 'e',
        text: '`Bob`, `1`, `X`',
        rationale:
          '`toUpperCase` returns a new `String` and a `String` can never be modified in place. The result is assigned to the local parameter `s` and is lost when the method returns.',
      },
    ],
    answer: 'a',
    explanation:
      'Java is **pass by value**, always (JLS 8.4.1 and 15.12.4.5: the parameter variables are initialised with the values of the argument expressions). What differs is what the *value* is:\n\n- for a primitive such as `int`, the value is the number, so `bump` increments its own copy;\n- for an object, the value is a **reference**. The copy and the original reference point to the same object, so a change made *through* the reference (`a.owner = "Bob"`) is visible to the caller, but *reassigning* the parameter (`a = new Account(...)`) only redirects the copy.\n\nThe string case combines the two: the reference is copied, but `String` has no way to change its content, so the only thing `shout` can do is build a new string and bind it to its own variable.\n\nA method therefore communicates results to its caller through its return value, through mutation of an object that the caller supplied, or through an exception, never by reassigning a parameter.',
    productionImplications:
      'Methods that mutate a collection or entity passed to them are a source of hard-to-trace changes, because the caller sees them without any sign in its code. Prefer returning a new value, document mutation in the method name or contract, and copy defensively where a method stores an argument. Code that "swaps" two arguments or tries to return results by assigning to parameters does nothing in Java.',
    misconceptions: [
      {
        claim: 'Java passes primitives by value and objects by reference.',
        correction: 'Java passes everything by value. For an object the value copied is the reference, which is why mutation is visible but reassignment is not.',
      },
      {
        claim: 'Strings are passed differently from other objects.',
        correction: 'They are passed like any other reference. They only seem to behave differently because a `String` has no mutating methods.',
      },
    ],
    modelAnswer:
      'It prints Bob, 1 and x. Java always passes a copy of the argument value. For the Account that value is a reference, so setting the owner to Bob changes the shared object, but reassigning the parameter only changes the method local copy, so Carol and Dave are lost. The int is copied, so the increment is lost, and a String cannot be modified, so uppercasing just creates another string that is thrown away.',
    followUps: [
      {
        prompt: 'A colleague says Java uses pass by reference for objects. Give a short experiment that shows otherwise.',
        difficulty: 'intermediate',
        keyPoints: [
          'Write a `swap(Account a, Account b)` that exchanges the two parameters and show that the caller variables are unchanged',
          'With real pass by reference the swap would be visible to the caller',
          'What *is* shared is the object the two references point to, which is why mutation is visible',
        ],
      },
    ],
    prerequisites: ['Variables', 'Methods and parameters'],
    versions: [{ tech: 'Java', range: '1.0+' }],
    references: [
      { title: 'Java Language Specification, section 8.4.1: Formal Parameters', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.4.1', kind: 'spec' },
      { title: 'Java Language Specification, section 4.3.1: Objects', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html#jls-4.3.1', kind: 'spec' },
    ],
    hints: ['What exactly is copied into the parameter `a` when `rename(acc)` is called?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Output reproduced on JDK 17.0.15. JLS 8.4.1 and 15.12.4.5 read: argument values initialise the parameter variables (the explanation cited 15.12.4.2, corrected to 15.12.4.5). Not verified: the defensive-copy advice in productionImplications is judgement.', fingerprint: '7e10408587b62b25' },
  },
  {
    id: 'java-contracts-014',
    tags: ['control-flow', 'short-circuit', 'switch-fallthrough', 'labeled-break'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Counting evaluations, falling through and leaving nested loops',
    prompt: 'What does this program print? The three values appear one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Flow {
              static int calls = 0;

              static boolean check(boolean result) {
                  calls++;
                  return result;
              }

              public static void main(String[] args) {
                  boolean a = check(false) && check(true);
                  boolean b = check(true) || check(false);
                  boolean c = check(false) & check(true);
                  System.out.println(calls);

                  int level = 2;
                  StringBuilder sb = new StringBuilder();
                  switch (level) {
                      case 1: sb.append("A");
                      case 2: sb.append("B");
                      case 3: sb.append("C"); break;
                      default: sb.append("D");
                  }
                  System.out.println(sb);

                  int i = 0;
                  outer:
                  for (; i < 5; i++) {
                      for (int j = 0; j < 3; j++) {
                          if (j == 1) continue;
                          if (i == 2) break outer;
                      }
                  }
                  System.out.println(i);
              }
          }
        `,
        expectedOutput: '4\nBC\n2\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`4`, `BC`, `2`',
        rationale:
          'Correct. `&&` skips its right side after `false` (1 call) and `||` skips it after `true` (1 call), while the non-short-circuit `&` evaluates both sides (2 calls). The switch enters at `case 2` and falls through `case 3` until `break`. `break outer` leaves both loops without running `i++`.',
      },
      {
        id: 'b',
        text: '`3`, `BC`, `2`',
        rationale:
          'This treats `&` like `&&`. On booleans `&` is a logical operator that always evaluates both operands, so `check(true)` runs in the third statement.',
      },
      {
        id: 'c',
        text: '`4`, `B`, `2`',
        rationale:
          'A `switch` with old-style `case x:` labels does not stop at the end of a case. Execution continues into the next case until a `break`, so `C` is appended as well.',
      },
      {
        id: 'd',
        text: '`5`, `BC`, `2`',
        rationale: 'This counts the right operand of `||` as evaluated. When the left side of `||` is `true` the result is already known and the right side is skipped.',
      },
      {
        id: 'e',
        text: '`4`, `BC`, `5`',
        rationale:
          'This assumes `break outer` only ends the inner loop. A labelled `break` leaves the labelled statement, here the outer loop, and the update `i++` is not executed, so `i` stays 2.',
      },
    ],
    answer: 'a',
    explanation:
      'Three rules of control flow are tested.\n\n**Short-circuit operators (JLS 15.23, 15.24).** `a && b` evaluates `b` only if `a` is true, and `a || b` only if `a` is false. This is not just an optimisation: it lets `x != null && x.isEmpty()` be safe. The single-character `&` and `|` on booleans always evaluate both operands. Calls: `check(false) && ...` 1, `check(true) || ...` 1, `check(false) & check(true)` 2, total 4.\n\n**Switch fall-through (JLS 14.11).** With `case x:` labels, execution enters at the matching label and continues through the following statements until a `break` or the end of the switch. Level 2 appends `B`, falls into `case 3` and appends `C`, then `break` leaves. The arrow form (`case 2 ->`) never falls through.\n\n**Labelled break and continue (JLS 14.15, 14.16).** `continue` ends only the current iteration of the innermost loop. `break outer` terminates the labelled outer loop immediately. For `i = 2` the first iteration of the inner loop (`j = 0`) reaches the `break`, so the loop is left with `i == 2`.',
    productionImplications:
      'Side effects in the right operand of `&&`, `||` or `?:` run conditionally, so metrics, logging or state changes placed there appear and disappear with the data. Accidental fall-through is a classic defect (compilers can warn with `-Xlint:fallthrough`), and the arrow-form `switch` of recent Java versions avoids it. Labelled breaks are rarely needed: extracting the loop into a method and using `return` is usually clearer.',
    misconceptions: [
      {
        claim: '`&` and `&&` are the same for booleans.',
        correction: 'They give the same result, but `&` evaluates both operands, which matters when the right operand has a side effect or can throw.',
      },
      {
        claim: 'A switch executes only the matching case.',
        correction: 'With colon-style cases it continues into the following cases until it meets `break`. Arrow-style cases do not fall through.',
      },
    ],
    modelAnswer:
      'It prints 4, BC and 2. And and or short-circuit, so the first two statements make one call each, but the single ampersand evaluates both operands, which makes four calls in total. The switch jumps to case 2, appends B, falls through into case 3, appends C and breaks, so the output is BC. The labelled break leaves the outer loop on the first inner iteration for i equal to 2, before the increment, so i is 2.',
    followUps: [
      {
        prompt: 'Why is `if (user != null && user.isActive())` safe but `if (user != null & user.isActive())` is not?',
        difficulty: 'foundational',
        keyPoints: [
          'The short-circuit `&&` does not evaluate `user.isActive()` when `user` is null',
          'The non-short-circuit `&` evaluates both sides, so a null `user` throws NullPointerException',
        ],
      },
    ],
    prerequisites: ['Boolean operators', 'Loops and switch'],
    versions: [{ tech: 'Java', range: '8+', note: 'Arrow-form switch (no fall-through) is final since Java 14.' }],
    references: [
      { title: 'Java Language Specification, section 15.23: Conditional-And Operator &&', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.23', kind: 'spec' },
      { title: 'Java Language Specification, section 14.11: The switch Statement', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-14.html#jls-14.11', kind: 'spec' },
      { title: 'Java Language Specification, section 14.15: The break Statement', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-14.html#jls-14.15', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Output reproduced on JDK 17.0.15; javac -Xlint:fallthrough warning reproduced. JLS 15.23, 15.24, 14.11 and 14.15 read. Not verified: the arrow-form switch version note (Java 14) rests on the JEP, not re-read.', fingerprint: '1414c2eb984871df' },
  },
  {
    id: 'java-contracts-015',
    tags: ['access-modifiers', 'encapsulation', 'protected', 'packages'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Who may touch a private, package-private or protected member',
    prompt:
      'The classes in the exhibit are compiled together. `Same` is in the package of `Ledger`; `SubLedger` is in another package and extends `Ledger`. Select **all** statements that are correct.',
    exhibits: [
      {
        id: 'classes',
        kind: 'code',
        language: 'java',
        code: code`
          package com.shop.pay;

          public class Ledger {
              private long balance;
              long peek() { return balance; }
              protected void audit() { }
              public void post() { }
              public boolean sameBalance(Ledger other) { return balance == other.balance; }
          }

          class Same {
              void f(Ledger l) { l.peek(); l.audit(); l.post(); }
          }

          package com.shop.other;

          import com.shop.pay.Ledger;

          public class SubLedger extends Ledger {
              void ok() { audit(); this.audit(); new SubLedger().audit(); }
              void bad(Ledger l) { l.audit(); }
          }
        `,
      },
    ],
    options: [
      {
        id: 'package-private',
        text: '`Same` may call `peek()`, which has no modifier, but `SubLedger` may not: package-private members are visible only inside their own package, even to subclasses.',
        rationale: 'Correct. Default (package-private) access is a package boundary. Inheritance does not cross it for such members; `SubLedger` does not even inherit `peek()`.',
      },
      {
        id: 'protected-rule',
        text: 'In `SubLedger`, `audit()` can be called on `this` and on other `SubLedger` references, but `l.audit()` on a plain `Ledger` reference does not compile.',
        rationale:
          'Correct. Outside the package, a protected member is accessible only through a reference whose type is the subclass (or a subclass of it), which is why `bad` is rejected (JLS 6.6.2.1).',
      },
      {
        id: 'per-class',
        text: '`sameBalance` can read `other.balance` although `balance` is private, because private restricts access to the class body, not to the instance.',
        rationale: 'Correct. Any code inside `Ledger` (including nested classes) may use the private members of any `Ledger` instance.',
      },
      {
        id: 'private-enough',
        text: 'Declaring a field `private` guarantees that no other code can change the object that the field refers to.',
        rationale:
          'Incorrect. `private` protects the *variable*. If a public method returns the object, for example a mutable list, callers can modify it freely. Encapsulation also needs defensive copies or immutable types.',
      },
      {
        id: 'default-subclass',
        text: 'A member without a modifier is visible to subclasses in other packages in the same way as a `protected` member.',
        rationale: 'Incorrect. Package-private is narrower than protected: `protected` adds access for subclasses in other packages, package-private does not.',
      },
      {
        id: 'protected-anywhere',
        text: 'A `protected` member can be used by any class that imports the declaring class, whatever the package.',
        rationale: 'Incorrect. An import only lets a class use a name. Access to a protected member needs the same package or a subclass relationship, as the `bad` method shows.',
      },
    ],
    answer: ['package-private', 'protected-rule', 'per-class'],
    explanation:
      'Java has four access levels (JLS 6.6): `private` (the declaring top-level class body, including nested classes), package-private (no modifier: the same package), `protected` (the same package, plus subclasses, with the extra rule that outside the package access must go through the subclass type) and `public` (everywhere, subject to module exports).\n\nAccess is checked per **class**, not per object, so a method of `Ledger` can read `other.balance`. Access modifiers are what an interface to a class is made of: they decide which members are part of the contract that other code may rely on and which can change freely.\n\nAccess modifiers do not make an object immutable or safe. They control who can *name* a member, not what a returned reference allows.',
    productionImplications:
      'Keep members as private as the design allows: every public or protected member is a promise that outside code, including subclasses written by others, will depend on. Package-private is useful for testing and for splitting a module into collaborating classes without widening its public API. Since Java 9, modules add another level: a public class in a package that its module does not export is not accessible from other modules.',
    misconceptions: [
      {
        claim: 'Private means private to the object.',
        correction: 'It means private to the class. Two instances of the same class can read each other private fields.',
      },
      {
        claim: 'A private field makes a class encapsulated.',
        correction: 'Encapsulation means the class controls every way its state can change. A getter returning the internal mutable list defeats a private field.',
      },
    ],
    modelAnswer:
      'Three statements are right. Package-private members are visible only in the same package, so Same can call peek but the subclass in the other package cannot. Protected members outside the package can only be used through a reference of the subclass type, so audit works on this but not on a plain Ledger. And private is per class, so sameBalance can read other.balance. Private does not guarantee that the referenced object cannot change, package-private is not like protected, and importing a class gives no access to its protected members.',
    followUps: [
      {
        prompt: 'Which access level would you choose for a helper that only the classes of one package should call, and why not public?',
        difficulty: 'foundational',
        keyPoints: [
          'Package-private: it limits the dependency to the package that owns the helper',
          'Public would make it part of the API that other modules can depend on and that cannot change freely',
          'Tests in the same package can still reach it',
        ],
      },
    ],
    prerequisites: ['Classes and packages'],
    versions: [{ tech: 'Java', range: '9+', note: 'Module exports add a further limit on public types.' }],
    references: [
      { title: 'Java Language Specification, section 6.6: Access Control', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-6.html#jls-6.6', kind: 'spec' },
      { title: 'Java Language Specification, section 6.6.2.1: Access to a protected Member', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-6.html#jls-6.6.2.1', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'compiled'], limitations: 'Cross-package rules compiled with javac 17 in two packages (audit() on a plain Ledger rejected, peek() not inherited, protected via this and subclass type accepted). JLS 6.6.1 and 6.6.2.1 read. Not verified: the module-export remark in productionImplications (no module experiment).', fingerprint: 'b988c52e72606450' },
  },
  {
    id: 'java-contracts-016',
    tags: ['polymorphism', 'dynamic-dispatch', 'overloading', 'field-hiding'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Which method, field and overload a superclass-typed variable reaches',
    prompt: 'What does this program print? The four values appear one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Dispatch {
              static class Shape {
                  String name = "shape";
                  String describe() { return "Shape"; }
                  static String kind() { return "S"; }
                  String show(Shape s) { return "Shape.show(Shape)"; }
              }

              static class Circle extends Shape {
                  String name = "circle";
                  @Override String describe() { return "Circle"; }
                  static String kind() { return "C"; }
                  String show(Circle c) { return "Circle.show(Circle)"; }
                  @Override String show(Shape s) { return "Circle.show(Shape)"; }
              }

              public static void main(String[] args) {
                  Shape s = new Circle();
                  System.out.println(s.describe());
                  System.out.println(s.name);
                  System.out.println(s.kind());
                  System.out.println(s.show(new Circle()));
              }
          }
        `,
        expectedOutput: 'Circle\nshape\nS\nCircle.show(Shape)\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`Circle`, `shape`, `S`, `Circle.show(Shape)`',
        rationale:
          'Correct. Only instance methods are chosen by the run-time class. Fields and static methods use the declared type `Shape`. For `show`, the compiler selects the signature from the static types (`show(Shape)`), and at run time the `Circle` override of that signature runs.',
      },
      {
        id: 'b',
        text: '`Circle`, `circle`, `C`, `Circle.show(Circle)`',
        rationale: 'This lets the run-time class decide everything. Only overridden instance methods dispatch on it; fields and static methods are resolved from the declared type, and overloads from the static argument types.',
      },
      {
        id: 'c',
        text: '`Shape`, `shape`, `S`, `Shape.show(Shape)`',
        rationale: 'This lets the declared type decide everything. An overridden instance method runs the overriding version, `Circle.describe`, whatever the variable type is.',
      },
      {
        id: 'd',
        text: '`Circle`, `circle`, `S`, `Circle.show(Shape)`',
        rationale: 'Fields are not polymorphic. `Circle` declares a second field also called `name` that *hides* the one in `Shape`; the expression `s.name` uses the declared type `Shape`.',
      },
      {
        id: 'e',
        text: '`Circle`, `shape`, `S`, `Circle.show(Circle)`',
        rationale: 'The overload is chosen at compile time from the static type of the argument expression and the receiver. `Shape` has no `show(Circle)`, so only `show(Shape)` is a candidate, even though the object is a `Circle`.',
      },
    ],
    answer: 'a',
    explanation:
      'A call `s.m(arg)` is resolved in two steps (JLS 15.12):\n\n1. **At compile time** the compiler looks in the declared type of `s`, `Shape`, for the applicable method signatures and picks the most specific one using the *static* types of the arguments. Here `new Circle()` has static type `Circle`, but `Shape` only has `show(Shape)`.\n2. **At run time**, for an instance method, the JVM runs the version of that signature found in the actual class of the object (**dynamic dispatch**, or overriding). `Circle` overrides `show(Shape)`, so its version runs.\n\n`Circle.show(Circle)` is an **overload**, a different method that `Shape` references cannot see. Fields and static methods do not take part in dispatch at all (JLS 8.3, 8.4.8): they are looked up from the declared type, which is why `s.name` and `s.kind()` give the `Shape` values. Calling a static method through an instance expression is legal but misleading.\n\nPolymorphism is the practical use of step 2: code written against `Shape` works with every subclass, and behaviour is added by new subclasses instead of by editing a `switch`.',
    productionImplications:
      'Dynamic dispatch is what makes strategy-style designs and frameworks work, and `@Override` is what keeps an intended override from silently becoming an unrelated overload. Hidden fields and statics called through instances are traps in code review; avoid redeclaring a superclass field and call statics through the class name. Dispatch also has a cost profile: calls with one implementation at run time are inlined by the JIT, calls with many are slower.',
    misconceptions: [
      {
        claim: 'The object decides which overload of a method runs.',
        correction: 'Overloads are chosen at compile time from the static types. Only the choice among overriding versions of the chosen signature happens at run time.',
      },
      {
        claim: 'Fields are overridden like methods.',
        correction: 'A field with the same name in a subclass hides the superclass field. Which one an expression uses depends on the declared type of the expression.',
      },
    ],
    modelAnswer:
      'It prints Circle, shape, S and Circle.show(Shape). The describe call dispatches on the run-time class, so Circle runs. Fields and static methods are resolved from the declared type Shape, so I get shape and S. For show, the compiler picks the signature from the static types, and Shape only has show of Shape, so the Circle override of that signature runs, not the Circle overload that takes a Circle.',
    followUps: [
      {
        prompt: 'Why can a call to an overridable method inside a constructor surprise you?',
        difficulty: 'intermediate',
        keyPoints: [
          'Dispatch uses the run-time class even while the superclass constructor is running',
          'The subclass override can run before the subclass fields are initialised and see default values',
          'Keep constructors free of calls to overridable methods, or make those methods private or final',
        ],
      },
    ],
    prerequisites: ['Classes and inheritance', 'Method overriding'],
    versions: [{ tech: 'Java', range: '1.0+' }],
    references: [
      { title: 'Java Language Specification, section 15.12.4: Run-Time Evaluation of Method Invocation', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.12.4', kind: 'spec' },
      { title: 'Java Language Specification, section 15.12.2: Compile-Time Step 2: Determine Method Signature', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.12.2', kind: 'spec' },
      { title: 'Java Language Specification, section 8.4.8: Inheritance, Overriding, and Hiding', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.4.8', kind: 'spec' },
    ],
    hints: ['Which of the four results depend on the declared type of `s`, and which on the object?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Output reproduced on JDK 17.0.15. JLS 8.3 (field hiding), 8.4.8 and 15.12.4 read; reference title corrected to 15.12.4 and 15.12.2 added. Not verified: the JIT inlining remark in productionImplications.', fingerprint: 'd76788b6a7aefb5f' },
  },
  {
    id: 'java-contracts-017',
    tags: ['interfaces', 'abstract-classes', 'default-methods', 'contracts'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Interface or abstract class: what each can hold',
    prompt: 'Assume Java 17. Select **all** statements about interfaces and abstract classes that are correct.',
    options: [
      {
        id: 'many-interfaces',
        text: 'A class can implement any number of interfaces but extend only one class, so interfaces are how one type can have several supertypes.',
        rationale: 'Correct. Java has single inheritance of classes and multiple inheritance of types through interfaces.',
      },
      {
        id: 'state',
        text: 'An abstract class can declare instance fields and constructors that its subclasses build on; an interface can declare only constants and no per-instance state.',
        rationale: 'Correct. Interface fields are implicitly `public static final`. Instance state and constructor chaining are what an abstract class adds.',
      },
      {
        id: 'default-compat',
        text: 'Adding a default method to a published interface does not by itself force existing implementing classes to change, while adding an abstract method does.',
        rationale: 'Correct. A default method supplies an implementation, so existing classes still compile and link. An added abstract method leaves them with an unimplemented method.',
      },
      {
        id: 'no-bodies',
        text: 'An interface cannot contain method bodies, so code shared by implementations must live in an abstract class.',
        rationale: 'Incorrect. Since Java 8 an interface can have `default` and `static` methods with bodies, and since Java 9 `private` ones.',
      },
      {
        id: 'no-ctor',
        text: 'An abstract class cannot have a constructor, because it cannot be instantiated.',
        rationale: 'Incorrect. Its constructors run when a subclass is constructed, and they are how it initialises its own fields.',
      },
      {
        id: 'package-private',
        text: 'An interface method declared without an access modifier is package-private, like a method of a class.',
        rationale: 'Incorrect. Interface methods are implicitly `public`, which is why an implementing class must declare its implementation `public`.',
      },
    ],
    answer: ['many-interfaces', 'state', 'default-compat'],
    explanation:
      'An **interface** states what a type can do (a contract of signatures and their documented behaviour) without fixing how, and a class may promise several contracts at once. An **abstract class** is a partial implementation: it may carry state, constructors and protected helpers, but a class can extend only one.\n\nFrom Java 8 an interface can also carry behaviour (JLS 9.4.3 default methods, static methods; Java 9 private methods). Default methods exist so that interfaces can evolve: a library can add a method without breaking every implementer. They still cannot hold instance state.\n\nA practical rule: define the contract as an interface, and offer an abstract base class only when implementations genuinely share state or a template of steps. Callers depend on the interface.',
    productionImplications:
      'Interfaces are the seams for testing and substitution: code that depends on an interface can be given a fake, a decorator or another implementation. Publishing an interface is a commitment; add methods as `default` methods, or implementers in other teams break. An abstract class locks all subclasses into one hierarchy, so choose it deliberately.',
    misconceptions: [
      {
        claim: 'Interfaces cannot have any implementation, only signatures.',
        correction: 'Default, static and private methods have bodies. What they cannot have is instance state.',
      },
      {
        claim: 'Abstract classes are only for things that have no constructor logic.',
        correction: 'Abstract classes have constructors and often hold shared state that the constructor initialises.',
      },
    ],
    modelAnswer:
      'Three are correct. A class extends one class but implements many interfaces. An abstract class can have fields and constructors, an interface only constants. And adding a default method to an interface does not break existing implementers, whereas adding an abstract method does. Interfaces can have method bodies since Java 8, abstract classes do have constructors, and interface methods are public by default.',
    followUps: [
      {
        prompt: 'A class inherits the same default method from two interfaces. What does the compiler do?',
        difficulty: 'intermediate',
        keyPoints: [
          'It reports a conflict unless the class overrides the method',
          'The class can pick one with `InterfaceName.super.method()`',
          'A method inherited from a class always wins over an interface default',
        ],
      },
    ],
    prerequisites: ['Classes', 'Inheritance'],
    versions: [{ tech: 'Java', range: '8+', note: 'Default and static interface methods since 8, private interface methods since 9.' }],
    references: [
      { title: 'Java Language Specification, chapter 9: Interfaces', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-9.html#jls-9.1.1', kind: 'spec' },
      { title: 'Java Language Specification, section 8.1.1.1: abstract Classes', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.1.1.1', kind: 'spec' },
      { title: 'Java Language Specification, section 13.5.7: Interface Method Declarations (adding a default method)', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-13.html#jls-13.5.7', kind: 'spec' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Checked against JLS 9.3 (constant fields), 9.4.3 (default, static, private bodies), 8.1.1.1 (abstract class constructors run) and 13.5.7 (adding a default method is binary compatible). Not run as code. The Java 8 and 9 introduction versions are release history, not a JEP read here.', fingerprint: 'c066f99e4ccf4d86' },
  },
  {
    id: 'java-contracts-018',
    tags: ['strings', 'string-pool', 'intern', 'immutability'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Comparing strings built in different ways',
    prompt: 'What does this program print on Java 17? The six values appear one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Pool {
              public static void main(String[] args) {
                  String a = "ledger";
                  String b = "led" + "ger";
                  String part = "led";
                  String c = part + "ger";
                  String d = new String("ledger");
                  String e = c.intern();
                  System.out.println(a == b);
                  System.out.println(a == c);
                  System.out.println(a == d);
                  System.out.println(a == e);
                  System.out.println(a.equals(c));
                  String s = "x";
                  s.concat("y");
                  System.out.println(s);
              }
          }
        `,
        expectedOutput: 'true\nfalse\nfalse\ntrue\ntrue\nx\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`true`, `false`, `false`, `true`, `true`, `x`',
        rationale:
          'Correct. Literals and constant expressions such as `"led" + "ger"` are interned, so `a` and `b` are the same object. `c` is built at run time (`part` is not a constant variable), `new String` always creates a new object, and `intern()` returns the pooled instance. `concat` returns a new string and leaves `s` unchanged.',
      },
      {
        id: 'b',
        text: '`true`, `true`, `true`, `true`, `true`, `x`',
        rationale: 'This assumes equal strings are always one shared object. Only literals, constant expressions and interned strings are pooled; run-time concatenation and `new String` create new objects.',
      },
      {
        id: 'c',
        text: '`false`, `false`, `false`, `true`, `true`, `x`',
        rationale: 'The compiler folds `"led" + "ger"` into the constant `"ledger"` (JLS 15.29), so `b` is the pooled literal and `a == b` is true.',
      },
      {
        id: 'd',
        text: '`true`, `false`, `false`, `true`, `true`, `xy`',
        rationale: '`String` is immutable. `s.concat("y")` creates a new string and returns it; the result was discarded, and `s` still refers to `"x"`.',
      },
      {
        id: 'e',
        text: '`true`, `false`, `false`, `false`, `true`, `x`',
        rationale: '`intern()` returns the canonical instance from the string pool, which is the same object as the literal `a`. It does not make a copy.',
      },
    ],
    answer: 'a',
    explanation:
      'Two properties of `String` explain the output.\n\n**Immutability.** A `String` object never changes (String API). Methods such as `concat`, `toUpperCase` or `replace` return new strings, so ignoring the return value does nothing. Immutability is what makes it safe to share strings between threads, cache their hash code and use them as map keys, and it is why the JVM can share one object for equal literals.\n\n**The string pool.** Literals and compile-time constant expressions (JLS 3.10.5, 15.29) are interned: the same object is used wherever the same sequence appears. A string built at run time is a separate object, and `intern()` returns the pooled one, adding it if absent.\n\nHence `==` on strings compares *identity* and gives results that depend on how each string was made. `equals` compares content. Use `equals` for strings and treat `intern()` as a memory-saving device for rare cases, never as a correctness tool.',
    productionImplications:
      'Comparing strings with `==` passes tests when the values are literals and fails in production when they come from a request, a file or a concatenation. Static analysis flags it. Because strings are immutable, building one in a loop with `+` copies the content on every step: use `StringBuilder` or `String.join` for repeated concatenation. Interning large numbers of dynamic strings is rarely worth it.',
    misconceptions: [
      {
        claim: 'Two strings with the same content are the same object.',
        correction: 'Only when both come from the pool. Equal content from different sources is usually in different objects, so `==` is false while `equals` is true.',
      },
      {
        claim: '`s.concat("y")` or `s.toUpperCase()` modifies `s`.',
        correction: 'They return a new string. The original is unchanged because `String` is immutable.',
      },
    ],
    modelAnswer:
      'It prints true, false, false, true, true and x. The literal and the constant expression of two literals are the same pooled object. The concatenation with a variable is done at run time and makes a new object, new String always makes a new one, and intern returns the pooled one, so that comparison is true. equals compares content, so it is true. And concat returns a new string, so s is still x. The takeaway is to compare strings with equals.',
    followUps: [
      {
        prompt: 'What does making `part` a `final` local variable with a constant initialiser change for the `c` line?',
        difficulty: 'intermediate',
        keyPoints: [
          'A final variable initialised with a constant expression is a constant variable',
          'Then `part + "ger"` is a constant expression and is interned, so `a == c` becomes true',
          'This shows the result depends on compile-time details, which is why `==` on strings is unreliable',
        ],
      },
    ],
    prerequisites: ['Strings', 'Object identity'],
    versions: [{ tech: 'Java', range: '1.0+' }],
    references: [
      { title: 'Java Language Specification, section 3.10.5: String Literals', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-3.html#jls-3.10.5', kind: 'spec' },
      { title: 'Java Language Specification, section 15.29: Constant Expressions', url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.29', kind: 'spec' },
      { title: 'String (Java SE 17 API)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/String.html', kind: 'official' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Output reproduced on JDK 17.0.15. JLS 3.10.5 (constant expressions interned), 12.5 (non-constant concatenation makes a new String) and the String API (constant, intern) read. Not verified: the hash-caching and thread-safety remarks and the interning memory advice (general knowledge, judgement).', fingerprint: 'a0c6e6bd5500eb8a' },
  },
])
