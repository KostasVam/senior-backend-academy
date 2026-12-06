import { code, defineQuestions } from '@/content/define'

export default defineQuestions('java-jvm', 'language-types', [
  {
    id: 'java-lang-001',
    tags: ['sealed-classes', 'records', 'pattern-matching', 'switch-exhaustiveness'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Adding a permitted subtype to a sealed hierarchy',
    prompt:
      'A third outcome is introduced: `record Pending(String challengeId) implements Outcome {}` is added and listed in the `permits` clause. Nothing else is edited, and the whole project is rebuilt with Java 21.\n\nWhat happens?',
    exhibits: [
      {
        id: 'hierarchy',
        kind: 'code',
        language: 'java',
        title: 'Before the change (Java 21)',
        code: code`
          public sealed interface Outcome permits Approved, Declined {}
          record Approved(String authCode) implements Outcome {}
          record Declined(String reason) implements Outcome {}

          final class Receipts {
              static String describe(Outcome outcome) {
                  return switch (outcome) {
                      case Approved a -> "approved " + a.authCode();
                      case Declined d -> "declined: " + d.reason();
                  };
              }

              static boolean shouldShip(Outcome outcome) {
                  return switch (outcome) {
                      case Approved a -> true;
                      default -> false;
                  };
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'a',
        text: '`describe` no longer compiles. `shouldShip` compiles and returns `false` for a `Pending`.',
        rationale:
          'Correct. A switch over a sealed type without `default` is exhaustive only while it covers every permitted subtype, so the compiler rejects `describe` ("the switch expression does not cover all possible input values"). The `default` branch keeps `shouldShip` exhaustive, and the new subtype silently takes it.',
      },
      {
        id: 'b',
        text: 'Both methods compile. `describe` throws `MatchException` when it receives a `Pending`.',
        rationale:
          '`MatchException` is what a *stale* `Receipts.class` throws when only `Outcome` is recompiled. In a full rebuild the compiler refuses `describe` before anything runs.',
      },
      {
        id: 'c',
        text: 'Neither method compiles, because a switch over a sealed type must name every permitted subtype.',
        rationale:
          'Exhaustiveness can be reached in two ways: by covering all permitted subtypes, or with a `default` (or an unconditional pattern). `shouldShip` uses the second, so it still compiles.',
      },
      {
        id: 'd',
        text: 'Both methods compile; the compiler reports a warning on `describe` about the missing case.',
        rationale:
          'A non-exhaustive switch expression is a compile-time error, not a warning. Since Java 21 the same holds for a switch *statement* that uses patterns.',
      },
      {
        id: 'e',
        text: 'Both methods compile. `describe` evaluates to `null` for a `Pending`.',
        rationale:
          'A switch expression must produce a value or throw for every input; there is no implicit `null` result. That is exactly why the compiler demands exhaustiveness.',
      },
    ],
    answer: 'a',
    explanation:
      'A `sealed` type tells the compiler the complete list of direct subtypes. A pattern `switch` uses that list to check **exhaustiveness**: if every permitted subtype has a case, no `default` is needed.\n\nWhen `Pending` joins the `permits` clause:\n\n- `describe` covers two of three subtypes and has no `default`. It is no longer exhaustive and does not compile. This is the benefit of sealing: the compiler lists every place that must make a decision about the new case.\n- `shouldShip` has a `default`, which matches anything. It stays exhaustive whatever is added, so it compiles and treats `Pending` like `Declined`. Nobody was asked whether that is right.\n\nThe run-time safety net exists for separate compilation only: if the class containing the switch is *not* recompiled, the compiler-generated fallback throws `MatchException`.',
    productionImplications:
      'Treat `default` in a switch over a sealed type (or an enum) as a decision to opt out of compiler help. In domain code such as payment states or order lifecycles, omit it so that a new state breaks the build in every place that has to handle it. Keep `default` only where "everything else" is truly the rule. Across module or library boundaries remember binary compatibility: adding a permitted subtype to a published sealed type is a breaking change for consumers, who get `MatchException` at run time until they recompile.',
    misconceptions: [
      {
        claim: 'Adding `default` to a switch over a sealed type is harmless defensive coding.',
        correction:
          'It switches off the exhaustiveness check for that switch. New subtypes then flow into the default branch without any compiler signal.',
      },
      {
        claim: 'Sealed types are checked at run time, like a validation.',
        correction:
          'The main value is at compile time: the permitted list makes exhaustiveness provable. The run-time `MatchException` only covers classes compiled against an older version of the hierarchy.',
      },
    ],
    modelAnswer:
      'The describe method stops compiling and shouldShip keeps compiling. Without a default, a switch over a sealed type is exhaustive only if it covers every permitted subtype, so adding Pending makes the compiler reject describe, which is what I want: it shows me every place that needs a decision. The switch with a default stays exhaustive by definition, so Pending silently falls into it and is treated as not shippable without anyone having thought about it. For that reason I leave out default on switches over sealed domain types. The one run-time case is separate compilation: a consumer compiled against the old hierarchy throws MatchException when it meets the new subtype.',
    followUps: [
      {
        prompt: 'When is a `default` branch on a sealed type still the right choice?',
        difficulty: 'intermediate',
        keyPoints: [
          'When the logic really is "one special case, everything else the same", for example a metric label',
          'When the hierarchy is owned by another team and must be allowed to grow without breaking this build',
          'State the cost: new subtypes will not be flagged here, so cover it with a test',
        ],
      },
      {
        prompt:
          'A library publishes the sealed interface and adds a subtype in a minor release. A service upgrades the jar without recompiling. What does it see?',
        difficulty: 'advanced',
        keyPoints: [
          'Exhaustive switches compiled against the old version throw MatchException for the new subtype',
          'Before Java 21 an enum switch expression in the same situation threw IncompatibleClassChangeError',
          'Adding a permitted subtype is source- and behaviour-incompatible for consumers, so it belongs in a major version',
        ],
      },
    ],
    prerequisites: ['Records', 'Switch expressions', 'Sealed classes and interfaces'],
    versions: [
      { tech: 'Java', range: '21+', note: 'Pattern matching for switch is final in Java 21 (JEP 441); sealed classes are final since Java 17 (JEP 409).' },
    ],
    references: [
      { title: 'JEP 441: Pattern Matching for switch', url: 'https://openjdk.org/jeps/441', kind: 'spec' },
      { title: 'JEP 409: Sealed Classes', url: 'https://openjdk.org/jeps/409', kind: 'spec' },
      {
        title: 'Java Language Specification, section 14.11.1.1: Exhaustive Switch Blocks',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.11.1.1',
        kind: 'spec',
      },
    ],
    hints: ['What makes a switch exhaustive when there is no `default`?', 'Does a `default` branch care how many subtypes exist?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'java-lang-002',
    tags: ['generics', 'wildcards', 'pecs', 'api-design'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Wildcards for a generic container API',
    prompt:
      'Complete the three method signatures of `Inbox<E>` so that the class compiles **and** the client code at the bottom compiles, where `Payment extends Transaction` and `CardPayment implements Payment`.',
    template: {
      language: 'java',
      code: code`
        public class Inbox<E> {
            private final List<E> items = new ArrayList<>();

            public void addAll(Collection<{{source}}> source) {
                for (E item : source) {
                    items.add(item);
                }
            }

            public void drainTo(Collection<{{target}}> target) {
                target.addAll(items);
                items.clear();
            }

            public void sort(Comparator<{{order}}> order) {
                items.sort(order);
            }
        }

        // Client code that must compile:
        Inbox<Payment> inbox = new Inbox<>();
        inbox.addAll(cards);      // List<CardPayment> cards
        inbox.sort(byAmount);     // Comparator<Transaction> byAmount
        inbox.drainTo(audit);     // List<Transaction> audit
      `,
    },
    blanks: [
      {
        id: 'source',
        options: [
          {
            id: 'extends',
            text: '`? extends E`',
            rationale:
              'Correct. `source` is only read: it *produces* elements. Any collection of `E` or of a subtype is safe to read as `E`, so `List<CardPayment>` is accepted by an `Inbox<Payment>`.',
          },
          {
            id: 'exact',
            text: '`E`',
            rationale:
              'Generics are invariant: `List<CardPayment>` is not a `Collection<Payment>`, so `inbox.addAll(cards)` does not compile.',
          },
          {
            id: 'super',
            text: '`? super E`',
            rationale:
              'Elements read from a `Collection<? super E>` are only known to be `Object`, so `for (E item : source)` does not compile, and `List<CardPayment>` is not accepted either.',
          },
          {
            id: 'unbounded',
            text: '`?`',
            rationale: 'An unbounded wildcard accepts the argument, but its elements can only be read as `Object`, so the loop over `E` does not compile.',
          },
        ],
        answer: 'extends',
      },
      {
        id: 'target',
        options: [
          {
            id: 'super',
            text: '`? super E`',
            rationale:
              'Correct. `target` is only written to: it *consumes* elements. Any collection whose element type is `E` or a supertype can safely receive an `E`, so `List<Transaction>` is accepted.',
          },
          {
            id: 'exact',
            text: '`E`',
            rationale: '`List<Transaction>` is not a `Collection<Payment>`, so `inbox.drainTo(audit)` does not compile.',
          },
          {
            id: 'extends',
            text: '`? extends E`',
            rationale:
              'Nothing except `null` can be added to a `Collection<? extends E>`: it might be a `List<CardPayment>`, and an arbitrary `E` would corrupt it. `target.addAll(items)` does not compile.',
          },
          {
            id: 'unbounded',
            text: '`?`',
            rationale: '`Collection<?>` means "of some unknown type", so the compiler rejects adding anything but `null` to it.',
          },
        ],
        answer: 'super',
      },
      {
        id: 'order',
        options: [
          {
            id: 'super',
            text: '`? super E`',
            rationale:
              'Correct. A comparator *consumes* the elements it compares. A `Comparator<Transaction>` can compare any two `Payment` objects, so it must be accepted. This is the signature of `List.sort` itself.',
          },
          {
            id: 'exact',
            text: '`E`',
            rationale:
              '`Comparator<Transaction>` is not a `Comparator<Payment>`, so the general-purpose `byAmount` comparator could not be reused.',
          },
          {
            id: 'extends',
            text: '`? extends E`',
            rationale:
              'A `Comparator<? extends E>` might be a `Comparator<CardPayment>`, which cannot compare arbitrary `E` values. `items.sort(order)` does not compile.',
          },
        ],
        answer: 'super',
      },
    ],
    explanation:
      'Generic types are **invariant**: `List<CardPayment>` is not a subtype of `List<Payment>`, even though `CardPayment` is a subtype of `Payment`. Wildcards put the flexibility back, one direction at a time. The rule of thumb is **PECS: producer `extends`, consumer `super`**.\n\n- `addAll` only **reads** from `source`. Reading an `E` is safe from any `Collection<? extends E>`.\n- `drainTo` only **writes** into `target`. Writing an `E` is safe into any `Collection<? super E>`.\n- `sort` hands elements **to** the comparator, so the comparator is a consumer: `Comparator<? super E>`.\n\nThe price of each wildcard is the opposite capability: you cannot add to a `? extends` collection, and you can only read `Object` from a `? super` collection. A parameter that is both read and written needs the exact type `E`.\n\nThe JDK follows the same rule: `Collection.addAll(Collection<? extends E>)`, `BlockingQueue.drainTo(Collection<? super E>)`, `List.sort(Comparator<? super E>)`.',
    productionImplications:
      'Wildcards matter most in shared library code: event buses, repositories, mappers, validation frameworks. A signature without them forces callers to copy collections or cast, and unchecked casts move type errors from compile time to a `ClassCastException` far from the cause. Apply wildcards to parameters, never to return types, because a wildcard in a return type leaks into every caller. Because of type erasure none of this exists at run time, so the compiler is the only line of defence: treat unchecked warnings in generic infrastructure as defects.',
    misconceptions: [
      {
        claim: '`List<CardPayment>` can be passed where `List<Payment>` is expected, because a card payment is a payment.',
        correction:
          'Arrays are covariant, generics are not. If this were allowed, the method could add a different `Payment` subtype to a list that must hold only `CardPayment`.',
      },
      {
        claim: '`? super E` is rare and mostly academic.',
        correction:
          'Every `Comparator`, `Consumer` and `Predicate` parameter is a consumer. Declaring them as `? super E` is what lets one general comparator or predicate serve many element types.',
      },
    ],
    modelAnswer:
      'Generics are invariant, so I use wildcards to say in which direction a parameter is used. The source collection in addAll is only read, it produces elements, so it is a collection of question mark extends E, and a list of card payments can be added to an inbox of payments. The target of drainTo is only written, it consumes elements, so it is question mark super E and a list of transactions is accepted. The comparator also consumes the elements, so it is super E as well, which lets me reuse a comparator written for the supertype. The short form is producer extends, consumer super, and if a parameter is both read and written it needs the exact type.',
    followUps: [
      {
        prompt: 'Why can you not write `new E[10]` or `source instanceof List<Payment>` inside this class?',
        difficulty: 'intermediate',
        keyPoints: [
          'Type erasure: type arguments are removed by the compiler; at run time there is only the raw type and casts',
          'Array creation needs the run-time component type, which is not available for E',
          'Workarounds: pass a Class<E> token or an IntFunction<E[]> generator, or keep a List<E>',
        ],
      },
      {
        prompt: 'What is heap pollution, and where does the resulting exception appear?',
        difficulty: 'advanced',
        keyPoints: [
          'A variable of a parameterized type refers to an object that is not of that type, usually through a raw type or an unchecked cast',
          'The compiler-inserted cast fails at the point where the element is read as its declared type, not where the wrong element was added',
          'Unchecked warnings are the only signal; `Collections.checkedList` can move the failure to the write',
        ],
      },
    ],
    prerequisites: ['Generic classes and methods', 'Subtyping'],
    versions: [{ tech: 'Java', range: '5+' }],
    references: [
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 31: Use bounded wildcards to increase API flexibility' },
      {
        title: 'The Java Tutorials: Guidelines for Wildcard Use',
        url: 'https://docs.oracle.com/javase/tutorial/java/generics/wildcardGuidelines.html',
        kind: 'official',
      },
    ],
    hints: ['For each parameter, ask: does the method read from it or write to it?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'java-lang-003',
    tags: ['java-versions', 'records', 'virtual-threads', 'sequenced-collections', 'language-features'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Which Java feature answers which problem',
    prompt:
      'A team is moving a service from Java 8 to Java 21. Match each problem in the existing code base to the feature that was designed for it.',
    left: [
      {
        id: 'carrier',
        text: 'Dozens of small classes exist only to carry a few values between layers; each has hand-written `equals`, `hashCode`, `toString` and accessors that drift out of date.',
      },
      {
        id: 'closed',
        text: 'A payment result can be one of exactly four kinds. When a fifth is added, the team wants the compiler to point at every place that must handle it.',
      },
      {
        id: 'blocking',
        text: 'The service handles each request on its own thread and spends most of the time blocked on JDBC and HTTP calls. It runs out of threads long before it runs out of CPU.',
      },
      {
        id: 'sql',
        text: 'Long SQL statements are built from concatenated string literals full of `\\n` and escaped quotes, and reviewers keep missing a lost space between lines.',
      },
      {
        id: 'ends',
        text: 'Code that needs the last element or a reversed view uses a different idiom for `List`, `Deque` and `LinkedHashSet`, and copies the collection in the last case.',
      },
      {
        id: 'cast',
        text: 'Every `if (x instanceof Y)` is followed by a line that casts `x` to `Y` and assigns it to a new variable.',
      },
    ],
    right: [
      { id: 'records', text: 'Records (final in Java 16)' },
      { id: 'sealed', text: 'Sealed classes and interfaces (final in Java 17)' },
      { id: 'vthreads', text: 'Virtual threads (final in Java 21)' },
      { id: 'text-blocks', text: 'Text blocks (final in Java 15)' },
      { id: 'sequenced', text: 'Sequenced collections (Java 21)' },
      { id: 'instanceof', text: 'Pattern matching for `instanceof` (final in Java 16)' },
      { id: 'var', text: 'Local-variable type inference with `var` (Java 10)' },
      { id: 'default-methods', text: 'Default methods in interfaces (Java 8)' },
    ],
    pairs: {
      carrier: 'records',
      closed: 'sealed',
      blocking: 'vthreads',
      sql: 'text-blocks',
      ends: 'sequenced',
      cast: 'instanceof',
    },
    explanation:
      'Each feature targets one specific kind of friction:\n\n- **Records** are transparent carriers of a fixed set of values. The compiler derives the canonical constructor, accessors, `equals`, `hashCode` and `toString` from the header, so they cannot drift. Fields are final, but the objects they refer to are not copied.\n- **Sealed types** fix the set of direct subtypes. Combined with pattern matching for `switch` (Java 21) the compiler can prove that every case is handled.\n- **Virtual threads** are scheduled by the JDK onto a small pool of carrier threads and release the carrier while blocked on I/O, so thread-per-request code can hold very many concurrent blocking calls. They add concurrency, not CPU.\n- **Text blocks** are multi-line string literals with predictable indentation handling.\n- **Sequenced collections** add `getFirst`, `getLast`, `addFirst`, `addLast` and `reversed` to every collection with a defined encounter order.\n- **Pattern matching for `instanceof`** binds a typed variable when the test succeeds.\n\n`var` only shortens local declarations, and default methods let interfaces evolve; neither addresses any of the six problems.',
    productionImplications:
      'Knowing the feature is half of it; knowing its limits is what prevents incidents. Records are shallowly immutable and are not suitable as JPA entities. Virtual threads do not make a connection pool bigger: with 10,000 virtual threads and a pool of 20 connections, the pool is the queue, and until Java 24 a virtual thread blocked inside `synchronized` pinned its carrier thread. Sequenced collections changed the type hierarchy, which can break code that implements both `List` and `Deque` or defines its own `getFirst`. When upgrading, adopt the features where they remove a class of defects (sealed types, records), not everywhere at once.',
    misconceptions: [
      {
        claim: 'Virtual threads make blocking code run faster.',
        correction:
          'They make blocked threads cheap, which raises the number of concurrent requests a thread-per-request service can hold. CPU-bound work and downstream limits are unchanged.',
      },
      {
        claim: 'A record is immutable.',
        correction:
          'Its fields are final, but a component such as a `List` or a `Date` can still be mutated unless the compact constructor copies it.',
      },
    ],
    modelAnswer:
      'I map them by the problem each one removes. Value-carrier classes with hand-written equals and hashCode become records. A closed set of result kinds becomes a sealed interface, and with pattern matching in switch the compiler tells me every place that needs the new case. A thread-per-request service that is limited by blocked threads is the case virtual threads were built for, with the caveat that the database pool and downstream services are still the real limits. Multi-line SQL goes into text blocks. First and last element and reversed views are sequenced collections in twenty-one. And the instanceof followed by a cast is pattern matching for instanceof.',
    followUps: [
      {
        prompt: 'Where would you *not* use a record?',
        difficulty: 'intermediate',
        keyPoints: [
          'JPA entities: they need a no-argument constructor, mutable state and proxying, and a record is final with final fields',
          'Types whose identity is not their data, or that must hide their representation',
          'Types with many optional fields, where a builder reads better than a long canonical constructor',
        ],
      },
      {
        prompt: 'A service on Java 21 switches Tomcat to virtual threads. Which problems can appear that platform threads were hiding?',
        difficulty: 'advanced',
        keyPoints: [
          'The thread pool no longer acts as a concurrency limit, so load reaches the database pool and downstream services directly',
          'On Java 21 to 23, blocking inside synchronized pins the carrier thread; Java 24 removed most pinning (JEP 491)',
          'Heavy use of ThreadLocal caches multiplies memory when there is a thread per task',
          'Limits must become explicit: semaphores, bulkheads, pool sizes',
        ],
      },
    ],
    prerequisites: ['Java 8 language level'],
    versions: [
      { tech: 'Java', range: '8 to 21', note: 'Versions shown are the releases in which each feature became final.' },
    ],
    references: [
      { title: 'JEP 395: Records', url: 'https://openjdk.org/jeps/395', kind: 'spec' },
      { title: 'JEP 409: Sealed Classes', url: 'https://openjdk.org/jeps/409', kind: 'spec' },
      { title: 'JEP 444: Virtual Threads', url: 'https://openjdk.org/jeps/444', kind: 'spec' },
      { title: 'JEP 431: Sequenced Collections', url: 'https://openjdk.org/jeps/431', kind: 'spec' },
      { title: 'JEP 378: Text Blocks', url: 'https://openjdk.org/jeps/378', kind: 'spec' },
      { title: 'JEP 394: Pattern Matching for instanceof', url: 'https://openjdk.org/jeps/394', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'java-lang-004',
    tags: ['annotations', 'reflection', 'retention', 'inherited'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'What reflection can see of two custom annotations',
    prompt: 'What does this program print? The four values are shown in order, one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.lang.annotation.Inherited;
          import java.lang.annotation.Retention;
          import java.lang.annotation.RetentionPolicy;

          public class AnnotationProbe {

              @interface Audited {}

              @Inherited
              @Retention(RetentionPolicy.RUNTIME)
              @interface Tracked {}

              @Audited
              @Tracked
              static class BaseHandler {
                  @Tracked
                  public void handle() {}
              }

              static class RefundHandler extends BaseHandler {
                  @Override
                  public void handle() {}
              }

              public static void main(String[] args) throws Exception {
                  System.out.println(BaseHandler.class.isAnnotationPresent(Audited.class));
                  System.out.println(RefundHandler.class.isAnnotationPresent(Tracked.class));
                  System.out.println(RefundHandler.class.getDeclaredAnnotations().length);
                  System.out.println(RefundHandler.class.getMethod("handle").isAnnotationPresent(Tracked.class));
              }
          }
        `,
        expectedOutput: 'false\ntrue\n0\nfalse\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`false`, `true`, `0`, `false`',
        rationale:
          'Correct. `Audited` has the default `CLASS` retention and is invisible to reflection. `Tracked` is inherited by the subclass, but inherited annotations are not *declared* on it, and `@Inherited` never applies to methods.',
      },
      {
        id: 'b',
        text: '`true`, `true`, `0`, `false`',
        rationale:
          'This assumes annotations are visible at run time by default. Without `@Retention(RUNTIME)` the retention is `CLASS`: stored in the class file, dropped by the JVM.',
      },
      {
        id: 'c',
        text: '`false`, `true`, `1`, `false`',
        rationale:
          '`getDeclaredAnnotations` returns only annotations written directly on the element. The inherited `Tracked` shows up in `getAnnotations`, not here.',
      },
      {
        id: 'd',
        text: '`false`, `true`, `0`, `true`',
        rationale:
          '`@Inherited` affects only annotations on a *class* looked up through a subclass. An overriding method is a different `Method` object and carries only its own annotations.',
      },
      {
        id: 'e',
        text: '`false`, `false`, `0`, `false`',
        rationale:
          'Because `Tracked` is meta-annotated with `@Inherited`, a lookup on `RefundHandler.class` continues into the superclass and finds it.',
      },
    ],
    answer: 'a',
    explanation:
      'Two meta-annotations decide what reflection sees.\n\n**`@Retention`.** The default is `RetentionPolicy.CLASS`: the annotation is written to the class file but the JVM does not keep it at run time. Only `RUNTIME` makes it visible to reflection. `Audited` has no `@Retention`, so the first line is `false`.\n\n**`@Inherited`.** When a class is queried for an inherited annotation type and does not have it, the lookup continues in the superclass. So `RefundHandler.class.isAnnotationPresent(Tracked.class)` is `true`. Three limits apply:\n\n- It is a lookup rule, not a copy: `getDeclaredAnnotations()` on the subclass is empty, so the third line is `0`.\n- It applies to classes only. Annotations on interfaces are not inherited by implementing classes.\n- It does not apply to methods. `RefundHandler.handle()` overrides the annotated method and has no `Tracked` of its own, so the fourth line is `false`.',
    productionImplications:
      'Home-grown annotation processing fails in exactly these two ways. A custom annotation without `RUNTIME` retention compiles, is applied everywhere, and silently does nothing. And an aspect, interceptor or security check that calls `method.isAnnotationPresent(...)` on the concrete method misses annotations declared on an overridden method or an interface, so a subclass that overrides a method quietly loses its auditing or authorization. Frameworks such as Spring search superclass methods and interfaces with their own utilities (`AnnotatedElementUtils`), which is why framework annotations appear to "inherit"; plain reflection does not.',
    misconceptions: [
      {
        claim: 'An annotation is available through reflection unless you say otherwise.',
        correction: 'The default retention is `CLASS`. Run-time visibility must be requested with `@Retention(RetentionPolicy.RUNTIME)`.',
      },
      {
        claim: '`@Inherited` makes an annotation flow down to overriding methods and implementing classes.',
        correction:
          'It only makes a class-level annotation visible through subclasses. Methods, fields and interfaces are unaffected.',
      },
    ],
    modelAnswer:
      'It prints false, true, zero, false. Audited has no retention policy, and the default is CLASS, so the JVM does not keep it and reflection cannot see it. Tracked has runtime retention and is marked Inherited, so asking the subclass finds it on the superclass, but it is not declared on the subclass, so getDeclaredAnnotations is empty. And Inherited only works for class-level annotations: the overriding method has no annotation of its own, so the last check is false. This is why code that reads annotations with plain reflection behaves differently from Spring, which walks superclasses and interfaces itself.',
    followUps: [
      {
        prompt: 'You are writing an interceptor that enforces a custom `@RequiresRole` on service methods. How do you look the annotation up robustly?',
        difficulty: 'advanced',
        keyPoints: [
          'Resolve against the target class and the most specific method, not only the interface method that was invoked',
          'Search the overridden methods in superclasses and interfaces, and decide the precedence between method and class level',
          'In Spring use AnnotatedElementUtils.findMergedAnnotation, which also handles meta-annotations and proxies',
          'Cache the result per method; reflection lookups on every call are measurable',
        ],
      },
      {
        prompt: 'What is the cost of reflection on a hot path, and how do frameworks reduce it?',
        difficulty: 'advanced',
        keyPoints: [
          'Lookup (getMethod, annotation parsing) is the expensive part; cache Method and metadata objects',
          'Invocation is optimised by the JVM after warm-up, and since Java 18 core reflection is implemented with method handles (JEP 416)',
          'Access checks and boxing of arguments add overhead; MethodHandle or generated code avoids some of it',
          'Reflection also defeats ahead-of-time analysis, which is why native images need reflection configuration',
        ],
      },
    ],
    prerequisites: ['Declaring annotations', 'Class and Method reflection'],
    versions: [{ tech: 'Java', range: '5+' }],
    references: [
      {
        title: 'Retention (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/annotation/Retention.html',
        kind: 'official',
      },
      {
        title: 'Inherited (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/annotation/Inherited.html',
        kind: 'official',
      },
    ],
    hints: ['What is the retention policy of an annotation that does not declare one?', 'Which kinds of program element does `@Inherited` affect?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
])
