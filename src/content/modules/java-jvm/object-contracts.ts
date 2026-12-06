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
        text: 'The caller keeps the `Date` it passed to the constructor and later calls `setTime` on it.',
        rationale:
          'Correct. The constructor stores the caller\'s reference. `final` fixes which object the field points to, not the state of that object. Only the getter makes a copy.',
      },
      {
        id: 'list-in',
        text: 'The caller keeps the `ArrayList` it passed as `bands` and later adds an element to it.',
        rationale:
          'Correct. `Collections.unmodifiableList` returns a read-only **view** of the same list. Changes made through the original reference are visible through the view.',
      },
      {
        id: 'map-in',
        text: 'The caller keeps the `HashMap` it passed as `labels` and later puts a new entry into it.',
        rationale:
          '`Map.copyOf` copies the entries into a new unmodifiable map (or returns the argument only if it is already such a map), so later changes to the original are not seen.',
      },
      {
        id: 'date-out',
        text: 'A client calls `tariff.validFrom().setTime(0)`.',
        rationale: 'The getter returns a fresh `Date` on every call, so the client mutates its own copy.',
      },
      {
        id: 'list-out',
        text: 'A client calls `tariff.bands().add(BigDecimal.ZERO)`.',
        rationale: 'The unmodifiable view rejects modification through itself with `UnsupportedOperationException`.',
      },
      {
        id: 'element',
        text: 'A client calls `tariff.bands().get(0).setScale(2)`.',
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
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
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
])
