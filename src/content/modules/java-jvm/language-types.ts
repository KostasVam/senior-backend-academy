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
  {
    id: 'java-lang-005',
    tags: ['autoboxing', 'integer-cache', 'wrapper-types', 'hash-collections'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Boxed numbers compared and used as map keys',
    prompt: 'What does this program print? The five values appear one per line in the real output. The JVM runs with default settings.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.HashMap;
          import java.util.Map;

          public class Boxing {
              public static void main(String[] args) {
                  Integer a = 127, b = 127;
                  Integer c = 128, d = 128;
                  System.out.println(a == b);
                  System.out.println(c == d);
                  System.out.println(c.equals(d));

                  Map<Long, String> owners = new HashMap<>();
                  owners.put(42L, "ledger");
                  int accountId = 42;
                  System.out.println(owners.get(accountId));
                  System.out.println(owners.containsKey(42L));
              }
          }
        `,
        expectedOutput: 'true\nfalse\ntrue\nnull\ntrue\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`true`, `false`, `true`, `null`, `true`',
        rationale:
          'Correct. Autoboxing uses `Integer.valueOf`, which returns cached instances for -128 to 127, so `==` happens to be true for 127 and false for 128. The `int` key is boxed to an `Integer`, and an `Integer` is never equal to a `Long`.',
      },
      {
        id: 'b',
        text: '`true`, `true`, `true`, `ledger`, `true`',
        rationale:
          'This assumes `==` compares the numeric values of two wrappers. It compares references; only the cache makes it look right for small values.',
      },
      {
        id: 'c',
        text: '`false`, `false`, `true`, `null`, `true`',
        rationale:
          'Boxing goes through `Integer.valueOf`, which must return the same cached object for values between -128 and 127, so `a == b` is true.',
      },
      {
        id: 'd',
        text: '`true`, `false`, `true`, `ledger`, `true`',
        rationale:
          '`Map.get` takes an `Object`, so `accountId` is boxed to `Integer`, not widened to `long` first. `Integer.equals(Long)` is false even though the hash codes match.',
      },
      {
        id: 'e',
        text: '`true`, `false`, `true`, then a `ClassCastException` from `owners.get(accountId)`',
        rationale:
          '`HashMap.get(Object)` never casts its argument to the key type. It hashes it and calls `equals`, which simply returns false for an `Integer` compared with a `Long`.',
      },
    ],
    answer: 'a',
    explanation:
      'Two separate boxing rules are at work.\n\n**Identity of boxed values.** `Integer a = 127` compiles to `Integer.valueOf(127)`. The JLS requires boxing to return the same object for `int` values from -128 to 127, and `Integer.valueOf` implements this with a cache. Above that range each boxing normally creates a new object, so `c == d` compares two different references and is false, while `c.equals(d)` compares values and is true.\n\n**Boxing picks the wrapper of the static type.** `Map.get` and `containsKey` are declared with an `Object` parameter, so the compiler accepts any argument. An `int` argument is boxed to `Integer`; it is not widened to `long` first, because widening followed by boxing is not an allowed conversion. `HashMap` finds the right bucket (`Integer.hashCode(42)` and `Long.hashCode(42L)` are both 42) and then calls `Integer.equals(Long)`, which is false because the classes differ. The lookup returns `null` without any error, while `containsKey(42L)` with a `long` literal finds the entry.',
    productionImplications:
      'Both defects pass unit tests that use small numbers. `==` on wrapper types works for ids below 128 and fails for real ids in production; static analysers flag it, and it should be treated as a bug. The `Map<Long, ...>` lookup with an `int` silently returns `null`, which shows up as "not found" errors or cache misses. Typical sources are ids read as `int` from one API and stored as `long` in another, and `Map.get` or `remove`, whose `Object` parameter defeats compile-time type checking. Keep id types consistent, or wrap ids in small value types such as a record `AccountId(long value)`.',
    misconceptions: [
      {
        claim: '`==` on two `Integer` objects compares their values.',
        correction:
          'It compares references. It appears to work for -128 to 127 only because those values come from a cache, and the upper bound can even be raised with a JVM option.',
      },
      {
        claim: 'The compiler stops me from looking up a `Map<Long, V>` with an `int`.',
        correction: '`get`, `containsKey` and `remove` take `Object`, so any argument compiles. The `int` becomes an `Integer` and never matches a `Long` key.',
      },
    ],
    modelAnswer:
      'It prints true, false, true, null, true. Boxing goes through Integer.valueOf, which caches minus 128 to 127, so double equals is true for 127 only because both variables point to the same cached object, and false for 128. equals compares values, so that is true. The map lookup is the nastier one: get takes an Object, so the int is boxed to an Integer, and an Integer is never equal to a Long, even though the hash codes are the same. So get returns null with no error, while the lookup with a long literal works. In production I treat double equals on wrappers as a bug and keep id types consistent.',
    followUps: [
      {
        prompt: 'A method returns `Integer` and its result is assigned to an `int` local. In production it occasionally throws `NullPointerException` on that assignment line. Explain.',
        difficulty: 'intermediate',
        keyPoints: [
          'Unboxing calls `intValue()` on the reference, which throws when the reference is null',
          'Common sources: `Map.get` on a missing key, nullable database columns mapped to wrappers, ternaries that mix `int` and `Integer`',
          'A ternary `cond ? someInteger : 0` has type `int` and unboxes the null branch',
          'Since Java 14 the helpful NPE message names the `intValue()` call',
        ],
      },
      {
        prompt: 'What does boxing cost in a hot loop that sums a `List<Long>`, and how would you avoid it?',
        difficulty: 'advanced',
        keyPoints: [
          'Each element is a separate heap object with a header, reached through a reference: more memory and worse cache locality',
          'Summing creates new `Long` objects for each intermediate value if the accumulator is a `Long`',
          'Escape analysis can remove some temporary boxes, but not the ones stored in the list',
          'Use `long[]`, `LongStream` or a primitive collection library for large numeric data',
        ],
      },
    ],
    prerequisites: ['Primitive and wrapper types', 'How HashMap uses hashCode and equals'],
    versions: [{ tech: 'Java', range: '5+', note: 'Autoboxing and the required cache for -128 to 127 date from Java 5.' }],
    references: [
      {
        title: 'Java Language Specification, section 5.1.7: Boxing Conversion',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-5.html#jls-5.1.7',
        kind: 'spec',
      },
      {
        title: 'Integer.valueOf(int) (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Integer.html#valueOf(int)',
        kind: 'official',
      },
    ],
    hints: ['Which method does the compiler call to box `127`?', 'What is the parameter type of `Map.get`?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-lang-006',
    tags: ['overloading', 'method-resolution', 'autoboxing', 'varargs'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Which overload the compiler chooses',
    prompt: 'What does this program print? The five values appear one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Overloads {
              static String describe(long value) { return "long"; }
              static String describe(Integer value) { return "Integer"; }
              static String describe(Object value) { return "Object"; }
              static String describe(int... values) { return "int..."; }

              public static void main(String[] args) {
                  short small = 5;
                  Integer boxed = 5;
                  Object anything = boxed;
                  System.out.println(describe(5));
                  System.out.println(describe(small));
                  System.out.println(describe(boxed));
                  System.out.println(describe(anything));
                  System.out.println(describe(5, 6));
              }
          }
        `,
        expectedOutput: 'long\nlong\nInteger\nObject\nint...\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`long`, `long`, `Integer`, `Object`, `int...`',
        rationale:
          'Correct. Overload resolution first tries methods that need no boxing and no varargs, so widening `int` or `short` to `long` wins over boxing. `boxed` matches `Integer` exactly, and `anything` has the static type `Object`.',
      },
      {
        id: 'b',
        text: '`Integer`, `long`, `Integer`, `Integer`, `int...`',
        rationale:
          'Boxing `5` to `Integer` is only considered when no method applies without boxing; `describe(long)` does. The last-but-one call is resolved by the static type `Object`, not by the run-time class.',
      },
      {
        id: 'c',
        text: '`long`, `long`, `Integer`, `Integer`, `int...`',
        rationale:
          'Overloads are chosen at compile time from the static types of the arguments. `anything` is declared as `Object`, so `describe(Object)` is selected even though the object is an `Integer`.',
      },
      {
        id: 'd',
        text: '`int...`, `long`, `Integer`, `Object`, `int...`',
        rationale:
          'Variable-arity methods are considered only in the last phase, after every fixed-arity candidate has failed. `describe(long)` applies to `5` in the first phase.',
      },
      {
        id: 'e',
        text: '`long`, `Object`, `Integer`, `Object`, `int...`',
        rationale:
          'A `short` widens to `long` without boxing, so the first phase already finds `describe(long)`. Boxing a `short` would give a `Short`, which only `Object` could accept.',
      },
    ],
    answer: 'a',
    explanation:
      'The compiler selects an overload in three phases (JLS 15.12.2) and stops at the first phase that finds an applicable method:\n\n1. **Strict invocation**: identity and widening primitive or reference conversions only. No boxing, no varargs.\n2. **Loose invocation**: boxing and unboxing are allowed as well.\n3. **Variable arity**: varargs methods are considered.\n\nWithin a phase, the most specific applicable method wins.\n\n- `describe(5)`: in phase 1, `int` widens to `long`, and `describe(Object)` would need boxing. Result: `long`.\n- `describe(small)`: `short` widens to `long` in phase 1. Result: `long`.\n- `describe(boxed)`: in phase 1 both `describe(Integer)` and `describe(Object)` apply; `Integer` is more specific. Result: `Integer`.\n- `describe(anything)`: the static type is `Object`; only `describe(Object)` accepts it. The run-time class plays no part. Result: `Object`.\n- `describe(5, 6)`: only the varargs method accepts two arguments. Result: `int...`.\n\nThe phases exist for backward compatibility: code written before Java 5 had to keep calling the same methods after boxing and varargs were added.',
    productionImplications:
      'Overload surprises appear when an API offers overloads that differ by primitive versus wrapper or by a supertype, for example `remove(int index)` and `remove(Object o)` on `List<Integer>`: `list.remove(1)` removes the element at index 1, not the value 1. Adding an overload to a published API can silently change which method existing callers bind to when they recompile. Prefer distinct method names when parameters are related by boxing or subtyping, and remember that run-time polymorphism applies only to the receiver, never to arguments.',
    misconceptions: [
      {
        claim: 'An exact match after boxing (`int` to `Integer`) is preferred over widening (`int` to `long`).',
        correction: 'Widening is tried in the first phase, boxing only in the second. A widening match always wins over a boxing match.',
      },
      {
        claim: 'Java picks the overload from the run-time type of the argument.',
        correction: 'Overload selection is static. Only the choice of override for the receiver object is dynamic.',
      },
    ],
    modelAnswer:
      'It prints long, long, Integer, Object, and int dot dot dot. Overload resolution runs in phases: first without boxing or varargs, then with boxing, then with varargs, and it stops at the first phase that finds a match. So the int literal and the short both widen to long before boxing is even considered. The boxed variable matches Integer exactly, and Integer is more specific than Object. The variable declared as Object goes to the Object overload, because overloads are chosen from static types at compile time. Only the call with two arguments needs varargs. The production version of this is List of Integer remove with an int, which removes by index.',
    followUps: [
      {
        prompt: 'With the same four methods, what happens to `describe(null)`?',
        difficulty: 'intermediate',
        keyPoints: [
          '`null` is not applicable to `long`, but to `Integer`, `Object` and `int[]` (the varargs method used with fixed arity)',
          '`Integer` and `int[]` are both more specific than `Object` but unrelated to each other',
          'So the call is ambiguous and does not compile',
          'A cast such as `describe((Integer) null)` resolves it',
        ],
      },
      {
        prompt: 'A library adds `describe(int value)` in a minor release. What happens to already compiled callers and to callers that recompile?',
        difficulty: 'advanced',
        keyPoints: [
          'Compiled bytecode stores the exact method descriptor, so old binaries keep calling `describe(J)` (the long overload)',
          'On recompilation, `describe(5)` binds to the new exact `int` overload',
          'Behaviour can therefore change between two builds of unchanged caller code',
          'Adding overloads is binary compatible but can be behaviourally incompatible',
        ],
      },
    ],
    prerequisites: ['Method overloading', 'Primitive widening conversions', 'Autoboxing'],
    versions: [{ tech: 'Java', range: '5+', note: 'The three-phase resolution was introduced with boxing and varargs in Java 5.' }],
    references: [
      {
        title: 'Java Language Specification, section 15.12.2: Compile-Time Step 2: Determine Method Signature',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.12.2',
        kind: 'spec',
      },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 52: Use overloading judiciously' },
    ],
    hints: ['Is boxing considered before or after widening?', 'Which type decides the overload: the declared type or the run-time class?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-lang-007',
    tags: ['generics', 'type-erasure', 'reflection', 'signature-attribute'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Generic type information on a declared field',
    prompt:
      'Because of type erasure, reflection cannot tell that a field declared as `private List<Payment> payments;` holds `Payment` elements: `Field.getGenericType()` on that field returns only the raw `List` class.',
    answer: false,
    explanation:
      'Erasure removes type arguments from the **bytecode that runs**: method descriptors, casts and the run-time class of objects. `new ArrayList<Payment>()` and `new ArrayList<String>()` create objects of the same class, and nothing in the object records the type argument.\n\nDeclarations are different. For every generic class, method and field, the compiler writes a **`Signature` attribute** into the class file containing the full generic type. Reflection exposes it:\n\n- `Field.getGenericType()` returns a `ParameterizedType` whose raw type is `List` and whose actual type argument is `Payment`.\n- `Method.getGenericReturnType()` and `getGenericParameterTypes()` do the same for methods.\n- `Class.getGenericSuperclass()` reveals the type arguments a class passed to its superclass.\n\nWhat cannot be recovered is the type argument of a **local variable or an instance**: given only the list object, there is no way to know it was created as a `List<Payment>`. That is the distinction to remember: declarations keep their generic signature, objects do not.',
    productionImplications:
      'Frameworks depend on this. Jackson, JPA providers, Spring dependency injection and validation read generic field and method signatures to know that `List<Payment>` contains `Payment` objects or that a bean of type `Repository<Order>` is wanted. When the type exists only at a call site, as in `mapper.readValue(json, List.class)`, it is lost, and libraries ask for a "super type token" instead: an anonymous subclass such as `new TypeReference<List<Payment>>() {}`, whose generic superclass is recorded in its class file. Code shrinkers and obfuscators that strip `Signature` attributes break this, which is why their configurations keep them.',
    misconceptions: [
      {
        claim: 'Type erasure means generic type information does not exist at run time at all.',
        correction:
          'It is gone from objects and from executed bytecode, but generic signatures of classes, fields and methods are kept in the class file and available through reflection.',
      },
      {
        claim: 'A deserializer can find out the element type of any `List` it is given.',
        correction: 'Only if it can see a declaration (a field, a method signature or a subclass). The list object itself carries no type argument.',
      },
    ],
    modelAnswer:
      'False. Erasure removes type arguments from objects and from the executed bytecode, so a list instance does not know its element type. But the compiler keeps the full generic signature of declarations in a Signature attribute in the class file, and Field.getGenericType returns a ParameterizedType with Payment as the type argument. That is exactly how Jackson or JPA know what a List field contains. The type of a local variable or of an instance cannot be recovered, which is why libraries use super type tokens: an anonymous subclass of TypeReference records the type argument in its own generic superclass.',
    followUps: [
      {
        prompt: 'Why does `new TypeReference<List<Payment>>() {}` work, but a generic helper method `<T> T read(String json)` cannot know `T`?',
        difficulty: 'intermediate',
        keyPoints: [
          'The anonymous subclass is a real class whose declared superclass is `TypeReference<List<Payment>>`, stored in its class file',
          'The library reads it with `getClass().getGenericSuperclass()`',
          'A method type parameter is inferred at the call site and erased; the method body sees only its bound',
          'So such helpers need a `Class<T>` or `Type` parameter',
        ],
      },
      {
        prompt: 'Where does erasure still bite in everyday code, even though declarations keep their signatures?',
        difficulty: 'advanced',
        keyPoints: [
          'No `instanceof List<Payment>`, no `new T()` and no `new T[]`',
          'Two overloads whose parameters differ only in type arguments clash: same erasure',
          'A generic class cannot implement the same generic interface twice with different arguments',
          'Heap pollution through raw types or unchecked casts fails later, at a compiler-inserted cast',
        ],
      },
    ],
    prerequisites: ['Generic classes', 'Basic reflection'],
    versions: [{ tech: 'Java', range: '5+' }],
    references: [
      {
        title: 'Field.getGenericType() (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/reflect/Field.html#getGenericType()',
        kind: 'official',
      },
      {
        title: 'Java Virtual Machine Specification, section 4.7.9: The Signature Attribute',
        url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-4.html#jvms-4.7.9',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 4.6: Type Erasure',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.6',
        kind: 'spec',
      },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-lang-008',
    tags: ['pattern-matching', 'record-patterns', 'switch-dominance', 'sealed-classes'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A pattern switch over payment types that does not compile',
    prompt:
      'A developer adds a cheaper fee for cards issued outside Germany. With Java 21 the file no longer compiles.\n\nSelect the **one line** the compiler reports as an error.',
    snippet: {
      language: 'java',
      code: code`
        sealed interface Payment permits Card, Transfer {}
        record Card(long amountMinor, String country) implements Payment {}
        record Transfer(long amountMinor, String iban) implements Payment {}

        final class Fees {
            static long fee(Payment payment) {
                return switch (payment) {
                    case Card c -> c.amountMinor() / 100;
                    case Card(long amount, String country) when !country.equals("DE") -> amount / 50;
                    case Transfer t when t.amountMinor() > 1_000_000 -> 500;
                    case Transfer t -> 100;
                };
            }
        }
      `,
    },
    answer: [9],
    lineNotes: {
      '1': 'The sealed interface and its two permitted records are declared correctly; they are what makes the switch exhaustive without `default`.',
      '8': 'This case compiles. It matches every `Card`, which is precisely why the next line can never be reached. The fix is to move line 9 above it.',
      '10': 'A guarded case before an unguarded case of the same type is the correct order. The guard limits what this case matches, so line 11 is still reachable.',
      '12': 'No `default` is needed: `Card c` covers all cards and the unguarded `Transfer t` covers all transfers, so the switch is exhaustive.',
    },
    explanation:
      'In a pattern `switch`, case labels are tried from top to bottom, and the compiler rejects a label that can never be selected because an earlier one already matches everything it would match. This is called **dominance** (JLS 14.11.1).\n\n`case Card c` is an unguarded type pattern: it matches every `Card`. The record pattern on line 9, `Card(long amount, String country)` with a guard, matches a subset of cards, so it is dominated, and javac reports "this case label is dominated by a preceding case label" on line 9.\n\nThe rule is the same as for `catch` clauses, where a subclass after its superclass is an error. The fix is to order cases from specific to general:\n\n```java\ncase Card(long amount, String country) when !country.equals("DE") -> amount / 50;\ncase Card c -> c.amountMinor() / 100;\n```\n\nLines 10 and 11 already follow that rule: the guarded `Transfer` case comes before the unguarded one.',
    productionImplications:
      'Dominance errors are a gift: they turn a silent logic error (a rule that never fires) into a compile error. They do not protect you everywhere, though. Guards are not analysed for overlap, so two guarded cases whose conditions overlap compile, and the first one wins. In fee, risk and routing rules, keep the most specific cases first, make every special case visible as its own case rather than nested `if` statements, and cover each case with a test that proves it can be reached.',
    misconceptions: [
      {
        claim: 'In a pattern switch the most specific matching case is chosen, wherever it is written.',
        correction: 'Cases are tried in order and the first match wins. The compiler only rejects a case that an earlier unguarded case makes unreachable.',
      },
      {
        claim: 'The compiler checks guarded cases for overlap.',
        correction: 'Guards are arbitrary boolean expressions and are not analysed. Only unguarded patterns, and constant labels, take part in the dominance check.',
      },
    ],
    modelAnswer:
      'The error is on line nine. Case labels in a pattern switch are tried top to bottom, and case Card c on line eight is an unguarded type pattern that matches every card. The record pattern with the country guard can never be reached, so the compiler reports that it is dominated by a preceding case label. I would move it above the general Card case. The transfer cases are already in the right order, guarded first, and the switch needs no default because the interface is sealed and both types have an unguarded case.',
    followUps: [
      {
        prompt: 'After the fix, a second guarded card case `when amount > 1_000_000` is added after the country case. A German card of 2,000,000 minor units and a French card of the same amount: which cases do they hit?',
        difficulty: 'intermediate',
        keyPoints: [
          'The French card matches the country guard first and never reaches the amount case',
          'The German card fails the country guard and then matches the amount case',
          'Guards are not checked for overlap, so this compiles without warning',
          'Overlapping business rules need an explicit precedence decision and tests',
        ],
      },
      {
        prompt: 'What does a pattern switch do with a `null` selector, and how do you handle it in Java 21?',
        difficulty: 'advanced',
        keyPoints: [
          'Without a `case null` label, a null selector throws `NullPointerException`, as switch always did',
          'Java 21 allows `case null ->` or `case null, default ->`',
          'Type patterns such as `case Card c` never match null',
          'Rejecting null at the boundary is usually clearer than handling it in every switch',
        ],
      },
    ],
    prerequisites: ['Records', 'Sealed interfaces', 'Switch expressions'],
    versions: [{ tech: 'Java', range: '21+', note: 'Record patterns (JEP 440) and pattern matching for switch (JEP 441) are final in Java 21.' }],
    references: [
      {
        title: 'Java Language Specification, section 14.11.1: Switch Blocks',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.11.1',
        kind: 'spec',
      },
      { title: 'JEP 441: Pattern Matching for switch', url: 'https://openjdk.org/jeps/441', kind: 'spec' },
      { title: 'JEP 440: Record Patterns', url: 'https://openjdk.org/jeps/440', kind: 'spec' },
    ],
    hints: ['Which cards does the case on line 8 match?', 'In which order are case labels tried?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-lang-009',
    tags: ['sealed-classes', 'records', 'polymorphism', 'domain-modelling', 'pattern-matching'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'Modelling a closed set of payment outcomes',
    prompt:
      'A payment service returns one of a fixed set of outcomes: approved (with an authorisation code), declined (with a reason code), pending a customer challenge (with a challenge id and an expiry), or failed technically (with a retryable flag). Different parts of the system do different things with an outcome: the API layer maps it to a response, the ledger posts entries, notifications send messages, and metrics count it.\n\nCompare modelling the outcome as (a) an enum with nullable fields, (b) an abstract class with polymorphic methods such as `toResponse()` and `post(Ledger)`, and (c) a sealed interface with records handled by pattern-matching `switch`. Which would you choose on Java 21, and what are the trade-offs?',
    rubric: [
      { id: 'enum-limits', text: 'Explains why an enum fits poorly: per-variant data does not fit constants, leading to nullable fields and invalid combinations', weight: 2, level: 'must' },
      { id: 'expression-problem', text: 'States the core trade-off: polymorphic methods make adding variants easy and adding operations hard; sealed types plus switch make adding operations easy and variants a compile-checked change', weight: 3, level: 'must' },
      { id: 'coupling', text: 'Notes that polymorphic methods pull API, ledger and notification concerns into the domain type, coupling layers', weight: 2, level: 'must' },
      { id: 'exhaustiveness', text: 'Uses exhaustiveness: no `default` in switches so a new outcome breaks the build in every place that must handle it', weight: 3, level: 'must' },
      { id: 'records-data', text: 'Uses records for per-variant data with validation in compact constructors, making invalid states unrepresentable', weight: 2, level: 'senior' },
      { id: 'when-polymorphism', text: 'Recognises when polymorphism is still better: behaviour intrinsic to the variant, open hierarchies extended by others, plugin points', weight: 2, level: 'senior' },
      { id: 'boundaries', text: 'Addresses boundaries: serialisation of the hierarchy (type discriminator), persistence, and that adding a permitted subtype is a breaking change for consumers of a published library', weight: 2, level: 'staff' },
      { id: 'visitor', text: 'Mentions the visitor pattern as the pre-Java-21 way to get exhaustive operations, and why sealed types replace it', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Chooses the enum and handles per-variant data with nullable fields or a map of attributes',
      'Adds `default` branches to every switch "to be safe"',
      'Claims pattern matching is always better than polymorphism, or the reverse, without naming the trade-off',
      'Uses `instanceof` chains with casts and no compiler exhaustiveness check',
    ],
    explanation:
      'The question is a version of the **expression problem**: a design makes either new variants or new operations cheap, not both.\n\n**Enum with nullable fields.** Enums are ideal for a closed set of *constants*. Here every variant carries different data, so an enum-based design needs a wrapper with optional fields, and nothing stops "approved with a decline reason". It also tends to grow `switch` statements with `default` branches.\n\n**Abstract class with polymorphic methods.** Each variant implements `toResponse()`, `post(Ledger)`, `notify(...)`. Adding a variant is local: write one class. But every new *operation* touches every variant, and the domain type now depends on HTTP, ledger and notification concerns. That coupling is the bigger problem in a layered service.\n\n**Sealed interface with records.** Each variant is a record with exactly its own data, validated in a compact constructor. Each layer owns its operation as a `switch` over the sealed type. Without `default`, the switch is checked for exhaustiveness, so adding `PartiallyApproved` breaks the build in exactly the places that need a decision. Adding an operation is local to the layer that needs it.\n\nOn Java 21, (c) fits this case: the set of outcomes is closed and owned by the team, operations are spread over layers, and the data differs per variant. Polymorphism stays the right tool when the behaviour is intrinsic to the variant (for example a fee calculation that each tariff type defines), or when the hierarchy is open to extension by other teams or plugins. Before Java 21 the visitor pattern provided exhaustive operations at the cost of boilerplate.',
    productionImplications:
      'Outcome types cross process boundaries, so decide how they are serialised (a type discriminator property, and what an old consumer does with an unknown variant). Adding a permitted subtype to a type published in a shared library breaks consumers: their exhaustive switches throw `MatchException` until they recompile and handle it. Within one service, the exhaustiveness check is a strong safety net for payment state handling, but only if the team agrees not to add `default` to switches over domain types and enforces it in review or with static analysis.',
    misconceptions: [
      {
        claim: 'Switching on types is an anti-pattern; polymorphism is always the object-oriented answer.',
        correction:
          'That advice targets unchecked `instanceof` chains over open hierarchies. Over a sealed hierarchy the compiler checks exhaustiveness, and keeping operations in the layer that owns them can reduce coupling.',
      },
      {
        claim: 'Records and sealed types are just shorter syntax for the same class hierarchy.',
        correction: 'Sealing changes what the compiler can prove: the complete set of subtypes. That is what enables exhaustive switches without `default`.',
      },
    ],
    modelAnswer:
      'I would use a sealed interface with one record per outcome. The enum does not fit, because each outcome carries different data, so I would end up with nullable fields and states like approved with a decline reason. The abstract class with polymorphic methods makes adding a new outcome easy, but every new operation touches every class, and it drags HTTP, ledger and notification code into the domain type.\n\nWith sealed records, each record holds exactly its data and validates it in the compact constructor, and each layer writes its own switch. I leave out default, so when someone adds a new outcome the compiler lists every switch that has to decide what to do with it. That is the trade-off: polymorphism makes variants cheap and operations expensive, sealed types make operations cheap and turn new variants into a compile-checked change.\n\nI would still use polymorphism for behaviour that really belongs to the variant, or for a hierarchy other teams extend. And at the boundaries I need a type discriminator for JSON, and I treat a new outcome in a shared library as a breaking change.',
    followUps: [
      {
        prompt: 'A consumer service deserialises outcomes from a queue and must keep working when the producer adds a new outcome before the consumer is upgraded. How do you design for that?',
        difficulty: 'advanced',
        keyPoints: [
          'Exhaustive compile-time checking only covers code compiled against the same hierarchy',
          'Model an explicit `Unknown` variant at the deserialisation boundary that carries the raw payload',
          'Decide the safe behaviour for unknown outcomes: park, alert, or treat as pending, never silently as approved',
          'Version the contract and roll out consumers before producers emit the new variant',
        ],
        modelAnswer:
          'Compile-time exhaustiveness does not help across services, so I make the unknown case explicit. The deserialiser maps any unrecognised type discriminator to an Unknown record that keeps the raw payload, and that record is part of the sealed hierarchy, so every switch must decide what to do with it. For payments the safe default is usually to park the message and alert, never to treat it as approved. Then I sequence the rollout: consumers first learn the new type, and only after that does the producer start emitting it.',
      },
      {
        prompt: 'The ledger posting logic differs per outcome and is about two hundred lines in total. Is one big switch in the ledger service still the right structure?',
        difficulty: 'expert',
        keyPoints: [
          'The switch should dispatch, not contain the logic: each case calls a focused method or handler',
          'Exhaustiveness is kept as long as the dispatch switch has no default',
          'If the logic per variant is mostly shared with variations, a strategy per variant may be clearer',
          'Testability: each handler tested separately, plus one test that every variant is dispatched',
        ],
        modelAnswer:
          'The switch stays, but only as a dispatcher. Each case calls a small method or handler for that outcome, so the switch itself is a dozen lines and still exhaustive because it has no default. If I see the handlers sharing most of their code with small variations, I would extract that into a common posting routine with a strategy per outcome, but I keep the single sealed switch as the place where a new outcome forces a decision. Each handler gets its own tests, plus one test that every outcome reaches a handler.',
      },
    ],
    prerequisites: ['Sealed interfaces', 'Records', 'Pattern matching for switch', 'Polymorphism'],
    versions: [{ tech: 'Java', range: '21+', note: 'Sealed classes are final since Java 17; pattern matching for switch and record patterns since Java 21.' }],
    references: [
      { title: 'JEP 409: Sealed Classes', url: 'https://openjdk.org/jeps/409', kind: 'spec' },
      { title: 'JEP 441: Pattern Matching for switch', url: 'https://openjdk.org/jeps/441', kind: 'spec' },
      { title: 'JEP 395: Records', url: 'https://openjdk.org/jeps/395', kind: 'spec' },
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 5: Behavioral Patterns, Visitor' },
    ],
    estimatedSeconds: 420,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'claims', 'references', 'versions'],
      fingerprint: 'fed1d7d19555929a',
      limitations: 'Sealed, record and switch facts were checked in JEPs and by compiling and running on JDK 21.0.5. The comparison of designs and the Gamma et al. locator are judgement or unchecked.',
    },
  },
  {
    id: 'java-lang-010',
    tags: ['default-methods', 'interfaces', 'multiple-inheritance', 'api-evolution'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Resolving conflicting default methods',
    prompt: 'Given the declarations in the exhibit, which statements are true? Select all that apply.',
    exhibits: [
      {
        id: 'types',
        kind: 'code',
        language: 'java',
        code: code`
          interface Audited { default String tag() { return "audited"; } }
          interface Tracked { default String tag() { return "tracked"; } }
          interface PriorityTracked extends Tracked {
              @Override default String tag() { return "priority"; }
          }
          abstract class Base { public String tag() { return "base"; } }
        `,
      },
    ],
    options: [
      {
        id: 'conflict',
        text: '`class A implements Audited, Tracked {}` does not compile; `A` must override `tag()`, for example by calling `Audited.super.tag()`.',
        rationale:
          'Correct. Two unrelated interfaces supply defaults with the same signature, so the class inherits conflicting defaults and must resolve the conflict itself. `Interface.super.method()` selects one explicitly.',
      },
      {
        id: 'specific',
        text: '`class B implements Tracked, PriorityTracked {}` compiles, and `new B().tag()` returns `"priority"`.',
        rationale:
          'Correct. `PriorityTracked` is a subinterface of `Tracked` and overrides its default, so it is more specific and there is no conflict.',
      },
      {
        id: 'class-wins',
        text: '`class C extends Base implements Audited {}` compiles, and `new C().tag()` returns `"base"`.',
        rationale:
          'Correct. A method inherited from a superclass takes precedence over any interface default ("class wins"), so the default in `Audited` is ignored.',
      },
      {
        id: 'object-equals',
        text: 'An interface can declare `default boolean equals(Object o)` to give all its implementations value equality.',
        rationale:
          'A default method may not override a public method of `Object`; javac rejects it. Every class inherits `equals` from `Object`, so such a default could never be selected anyway.',
      },
      {
        id: 'plain-super',
        text: 'Inside `A`, the override can be written as `return super.tag();` to call the first interface listed.',
        rationale:
          '`super.tag()` refers to the superclass, here `Object`, which has no `tag()`. Interface defaults are reached only with the `Interface.super` form.',
      },
      {
        id: 'safe-evolution',
        text: 'Adding a new default method to a published interface cannot break the compilation of existing implementing classes.',
        rationale:
          'It can: a class that also implements another interface with a default of the same signature now has a conflict, and a class with an existing method of that name and a different return type no longer compiles.',
      },
    ],
    answer: ['conflict', 'specific', 'class-wins'],
    explanation:
      'Default methods brought a limited form of multiple inheritance of behaviour in Java 8, with three resolution rules (JLS 8.4.8 and 9.4.1):\n\n1. **Classes win.** A method declared in the class or inherited from a superclass beats any interface default. `C` gets `"base"`.\n2. **More specific interfaces win.** If one interface overrides another\'s default, the subinterface\'s version is used. `B` gets `"priority"`.\n3. **Otherwise the class must decide.** If two unrelated interfaces provide the same default, the class does not compile until it overrides the method. Inside the override, `Audited.super.tag()` calls a specific default.\n\nTwo restrictions complete the picture: `super.tag()` always means the superclass, and an interface cannot provide defaults for `equals`, `hashCode` or `toString`, because the "classes win" rule would make them unreachable.',
    productionImplications:
      'Default methods exist to evolve interfaces without breaking implementations, as the JDK did when it added `forEach`, `stream` and `removeIf` to collections. They are not free: a new default can collide with a method of the same name in an implementing class or with another interface\'s default, and it inherits whatever thread-safety and invariants the implementation lacks (a default `putIfAbsent` is not atomic on a custom concurrent map). When adding a default to a published interface, search for implementations with conflicting names and document the behaviour that overrides must keep.',
    misconceptions: [
      {
        claim: 'When two interfaces provide the same default, the one listed first in `implements` wins.',
        correction: 'Order in the `implements` clause has no meaning. Unrelated conflicting defaults are a compile error until the class overrides the method.',
      },
      {
        claim: 'Interfaces can now provide `equals` and `hashCode` for their implementations.',
        correction: 'A default method that overrides a public `Object` method is a compile error. Records and abstract classes are the tools for shared equality.',
      },
    ],
    modelAnswer:
      'The first three are true. Two unrelated interfaces with the same default force the class to override the method, and it can delegate with Audited dot super dot tag. If one interface extends the other and overrides the default, the more specific one wins, so B returns priority. And a superclass method always beats an interface default, so C returns base. The other three are false: an interface cannot provide equals as a default, plain super refers to the superclass, and adding a default to a published interface can break implementers that have a clashing method or another conflicting default.',
    followUps: [
      {
        prompt: 'When would you choose an abstract class over an interface with default methods?',
        difficulty: 'intermediate',
        keyPoints: [
          'When shared state (fields) or constructors are needed; interfaces cannot have instance fields',
          'When non-public or final template methods must be enforced',
          'Interfaces allow multiple inheritance of type and suit capabilities; a class can extend only one abstract class',
          'Defaults are best for convenience methods built on the abstract methods, not for core behaviour',
        ],
      },
      {
        prompt: 'An interface in a shared library gains a default method whose name matches a private helper in one implementing class. What happens?',
        difficulty: 'advanced',
        keyPoints: [
          'A private method does not override, and reducing visibility of an inherited public method is an error',
          'With the same signature, the class fails to compile ("attempting to assign weaker access privileges")',
          'Already compiled classes keep working until recompiled, since linking does not check this',
          'Choose distinctive names for new defaults and scan known implementations before releasing',
        ],
      },
    ],
    prerequisites: ['Interfaces and abstract classes', 'Method overriding'],
    versions: [{ tech: 'Java', range: '8+', note: 'Default methods were introduced in Java 8.' }],
    references: [
      {
        title: 'Java Language Specification, section 9.4.1: Inheritance and Overriding (interfaces)',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-9.html#jls-9.4.1',
        kind: 'spec',
      },
      {
        title: 'The Java Tutorials: Default Methods',
        url: 'https://docs.oracle.com/javase/tutorial/java/IandI/defaultmethods.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '82a79d289f22d876', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against JLS SE 21 section 8.4.8.4 and an executed javac 17.0.15 compile of the exhibit (error: class inherits unrelated defaults for tag()).' },
  },
  {
    id: 'java-lang-011',
    tags: ['twos-complement', 'integer-range', 'int', 'byte'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'The range of a signed integer type',
    prompt:
      "Java's `int` is a 32-bit signed integer stored in two's complement. Which statement gives its range and correctly explains why `Integer.MIN_VALUE` has no positive counterpart?",
    options: [
      {
        id: 'asymmetric',
        text: 'The range is -2^31 to 2^31 - 1. Half of the 2^32 bit patterns have the sign bit set; the rest are zero and the positives, so one fewer positive.',
        rationale:
          'Correct. Zero uses one of the non-negative patterns, which leaves 2^31 - 1 positive values against 2^31 negative ones. The value +2^31 would need a 33rd bit, so it has no int representation.',
      },
      {
        id: 'sign-magnitude',
        text: 'The range is -(2^31 - 1) to 2^31 - 1. The sign bit is a separate sign, and the pattern for `Integer.MIN_VALUE` is the second representation of zero, kept unused.',
        rationale:
          "This describes sign-and-magnitude, which has two zeros and a symmetric range. Two's complement has a single zero and uses the extra pattern for one more negative value.",
      },
      {
        id: 'reserved',
        text: 'The range is -2^31 to 2^31 - 1. Java reserves the top positive value, 2^31, as an error marker for overflow, which is why only the negative side keeps it.',
        rationale:
          'The range is stated correctly, but nothing is reserved. Overflow wraps silently and there is no marker value. The asymmetry comes from zero taking one non-negative pattern.',
      },
      {
        id: 'wider',
        text: 'The range is -2^32 to 2^32 - 1, because 32 bits give 2^32 values for each of the two signs.',
        rationale:
          '32 bits have only 2^32 patterns in total, shared between negative values, zero and positive values. The sign is part of the pattern, not an extra bit.',
      },
      {
        id: 'symmetric',
        text: 'The range is -2^31 to 2^31, since negating any int must give another int, so each value has a counterpart.',
        rationale:
          'The range would then have 2^32 + 1 values, which do not fit in 32 bits. Negation is not closed: negating `Integer.MIN_VALUE` overflows and gives `Integer.MIN_VALUE` again.',
      },
    ],
    answer: 'asymmetric',
    explanation:
      "An n-bit type has 2^n bit patterns. In two's complement the top bit marks negative values: half of the patterns (2^(n-1) of them) are negative. The other half hold zero and the positive values, so there are 2^(n-1) - 1 positive values. The range is therefore **-2^(n-1) to 2^(n-1) - 1**:\n\n- `byte` (8 bits): -128 to 127\n- `int` (32 bits): -2,147,483,648 to 2,147,483,647\n- `long` (64 bits): -2^63 to 2^63 - 1\n\nBecause zero occupies a non-negative pattern, the negative side has one more value than the positive side. `Integer.MIN_VALUE` is -2^31 and its negation, +2^31, does not fit in 32 bits, so it has no positive counterpart. In two's complement negation flips all bits and adds one, which for the minimum value returns the same pattern: `-Integer.MIN_VALUE == Integer.MIN_VALUE`.\n\nThe Java Language Specification defines the integral types as two's-complement integers and gives the `byte` range as -128 to 127 and the `int` range as -2147483648 to 2147483647.",
    productionImplications:
      'The asymmetry is the reason for several real bugs: `Math.abs(Integer.MIN_VALUE)` stays negative, negating a user-supplied value can overflow, and a hash code that happens to be `Integer.MIN_VALUE` breaks `abs(hash) % n` partitioning. Check the range when a counter, an amount in minor units or an id is stored in a fixed-width type, and choose a wider type or a checked operation when the limits are reachable.',
    misconceptions: [
      {
        claim: 'Every int has a negative, so negating an int always works.',
        correction:
          'Negating `Integer.MIN_VALUE` overflows and returns `Integer.MIN_VALUE`, because +2^31 does not fit.',
      },
      {
        claim: 'A signed n-bit integer ranges from -2^(n-1) to 2^(n-1).',
        correction: 'The upper limit is 2^(n-1) - 1, because zero takes one of the non-negative patterns.',
      },
    ],
    modelAnswer:
      "A signed n-bit integer in two's complement ranges from minus two to the n minus one up to two to the n minus one, minus one. There are two to the n bit patterns; half of them have the sign bit set and are negative, and the other half are zero and the positives. Zero uses up one of those, so there is one fewer positive value than negative. For int that means the minimum is minus 2,147,483,648 and the maximum is 2,147,483,647. The positive 2,147,483,648 would need another bit, so Integer.MIN_VALUE has no positive counterpart, and negating it gives itself.",
    followUps: [
      {
        prompt: 'What does `Math.abs(Integer.MIN_VALUE)` return, and how would you detect it?',
        difficulty: 'intermediate',
        keyPoints: [
          'It returns Integer.MIN_VALUE, which is negative, because the absolute value does not fit',
          'Math.absExact throws ArithmeticException instead',
          'For hash indexes use Math.floorMod rather than abs followed by modulo',
        ],
      },
      {
        prompt: 'How does the range of a signed type change if you use a wider type, and what is the cost?',
        difficulty: 'intermediate',
        keyPoints: [
          'long gives -2^63 to 2^63 - 1, enough for most counters and sums',
          'Wider types use more memory, and a write to a non-volatile long or double may be treated as two separate 32-bit writes (JLS 17.7), so shared 64-bit values need volatile or synchronisation',
          'Use exact arithmetic methods when the limit can still be reached',
        ],
      },
    ],
    prerequisites: ['Binary numbers'],
    versions: [],
    references: [
      {
        title: 'The Java Language Specification, Java SE 21: 4.2 Primitive Types and Values and 4.2.1 Integral Types and Values',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.2.1',
        kind: 'spec',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 17.7 Non-Atomic Treatment of double and long',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-17.html#jls-17.7',
        kind: 'spec',
      },
      {
        title: 'Integer.MIN_VALUE (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Integer.html#MIN_VALUE',
        kind: 'official',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '31b791b9286636a5',
      limitations:
        'Checked against JLS 4.2, 4.2.1 and 17.7, and -Integer.MIN_VALUE == Integer.MIN_VALUE was run on Java 21. The Math.abs and Math.absExact statements were not checked against the Javadoc. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-lang-012',
    tags: ['bit-operations', 'hexadecimal', 'shift', 'mask', 'int'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Masks and shifts on a packed header',
    prompt:
      'A protocol header packs several flags into one `int`. The program below reads fields with a mask and shifts.\n\nWhat does it print? The four output lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Main {
              public static void main(String[] args) {
                  int header = 0b1011_0110;
                  System.out.println(header & 0x0F);
                  System.out.println(Integer.toHexString(header << 4));
                  System.out.println(header >> 2);
                  System.out.println(1 << 33);
              }
          }
        `,
        expectedOutput: '6\nb60\n45\n2\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: '`6`, `b60`, `45`, `2`',
        rationale:
          'Correct. `0b1011_0110` is 0xB6 (182). The mask 0x0F keeps the low four bits, 0110 = 6. Shifting left by 4 appends four zero bits and gives 0xB60, printed in hex as `b60`. Shifting right by 2 gives floor(182 / 4) = 45. For an `int`, the shift distance 33 is reduced to its low five bits, 33 & 31 = 1, so `1 << 33` is 2.',
      },
      {
        id: 'wide-shift',
        text: '`6`, `b60`, `45`, `8589934592`',
        rationale:
          'The first three lines are right, but `1 << 33` is an `int` shift. The JLS uses only the low five bits of the distance for an `int`, so the result is 2, not 2^33. A `long` shift (`1L << 33`) would give 8589934592.',
      },
      {
        id: 'high-nibble',
        text: '`11`, `b60`, `45`, `2`',
        rationale:
          'The mask 0x0F keeps the low nibble, which is 0x6. The value 11 (0xB) is the high nibble, which would need `(header >> 4) & 0x0F`.',
      },
      {
        id: 'decimal-hex',
        text: '`6`, `2912`, `45`, `2`',
        rationale:
          '2912 is the correct decimal value of `header << 4`, but `Integer.toHexString` prints it in base 16, which is `b60`.',
      },
      {
        id: 'shifted-out',
        text: '`6`, `b60`, `182`, `0`',
        rationale:
          'A right shift by 2 divides by 4 (rounding down), so the third line is 45, not 182. And `1 << 33` does not shift every bit out: the distance wraps to 1, giving 2.',
      },
    ],
    answer: 'correct',
    explanation:
      'Hexadecimal is shorthand for binary: each hex digit is four bits, so 0xB6 is 1011 0110. A mask with `&` keeps the bits where the mask has 1s (here the low four), `<<` appends zero bits (multiplying by 2^n while the value fits), and `>>` drops low bits (dividing by 2^n and rounding toward negative infinity). The JLS reduces the shift distance of an `int` to its low five bits and of a `long` to its low six, so `1 << 33` equals `1 << 1`.\n\nThe program was compiled and run on Java 17, and the output matches the key.',
    productionImplications:
      'Flags, permission bits, protocol headers, hash mixing and bitmap indexes all rely on masks and shifts. Two recurring defects are shifting an `int` by 32 or more, which silently wraps the distance, and printing a bit pattern in decimal when hex or binary would show the fields.',
    misconceptions: [
      {
        claim: 'Shifting an int left by 33 clears all its bits, or turns it into a long.',
        correction:
          'The type stays `int` and only the low five bits of the distance are used, so the shift is by 1. Use a `long` operand for shifts of 32 to 63.',
      },
      {
        claim: 'A mask with 0x0F reads the first hex digit of the number as written.',
        correction: 'It keeps the lowest four bits, which is the last hex digit. The first digit needs a shift before masking.',
      },
    ],
    modelAnswer:
      'Each hex digit is four bits, so the header is 0xB6. Masking with 0x0F keeps the low nibble, which is 6. Shifting left by four gives 0xB60, which prints as b60. Shifting right by two divides by four, so 45. And for an int the shift distance is taken modulo 32, so shifting one left by 33 is the same as by one, which gives 2.',
    followUps: [
      {
        prompt: 'How would you extract bits 4 to 6 of `header` as a number from 0 to 7?',
        difficulty: 'intermediate',
        keyPoints: [
          'Shift right to move the field to the bottom: header >> 4',
          'Then mask with the field width: & 0b111 (0x7)',
          'Mask first and shift second works too, with the mask already in place: (header & 0x70) >> 4',
        ],
      },
    ],
    prerequisites: ['Binary and hexadecimal notation', 'Two\'s complement integers'],
    versions: [{ tech: 'Java', range: '17', note: 'Shift and mask semantics are fixed by JLS 15.19 and 15.22 and have not changed.' }],
    references: [
      {
        title: 'The Java Language Specification, Java SE 17: 15.19 Shift Operators',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.19',
        kind: 'spec',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 3.10.1 Integer Literals',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-3.html#jls-3.10.1',
        kind: 'spec',
      },
    ],
    hints: ['Write the header in binary first, then apply each operator to the bit pattern.'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'compiled', 'executed', 'output'],
      fingerprint: '277a93731be72e21',
      limitations:
        'Compiled and run on Java 17.0.15: the four output lines match the key; each distractor is a wrong value I reproduced or derived (1L<<33, high nibble, decimal 2912, 182/0). Not verified: JLS 15.19 text could not be read; the five-bit shift distance rests on the run.',
    },
  },
  {
    id: 'java-lang-013',
    tags: ['sign-extension', 'byte', 'unsigned', 'shift', 'binary-protocol'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Reading an unsigned byte from a signed type',
    prompt:
      'A binary protocol sends a message-type code as one byte with the value 200 (0xC8). A parser stores it in a Java `byte` and then inspects it in several ways.\n\nWhat does the program print? The six output lines are shown in order, separated by commas.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class Main {
              public static void main(String[] args) {
                  byte b = (byte) 0xC8;
                  int widened = b;
                  int unsigned = b & 0xFF;
                  System.out.println(b);
                  System.out.println(unsigned);
                  System.out.println(Integer.toHexString(widened));
                  System.out.println(widened >> 4);
                  System.out.println(widened >>> 28);
                  System.out.println(unsigned >> 4);
              }
          }
        `,
        expectedOutput: '-56\n200\nffffffc8\n-4\n15\n12\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: '`-56`, `200`, `ffffffc8`, `-4`, `15`, `12`',
        rationale:
          'Correct. A `byte` is signed, so 0xC8 is -56. Widening to `int` sign-extends: the pattern becomes 0xFFFFFFC8. `& 0xFF` keeps only the low eight bits and gives 200. `>> 4` rounds toward negative infinity (-56 / 16 = -3.5 gives -4), `>>> 28` fills with zeros and leaves the top four bits, 0xF = 15, and 200 >> 4 is 12.',
      },
      {
        id: 'unsigned-byte',
        text: '`200`, `200`, `c8`, `12`, `12`, `12`',
        rationale:
          'Java has no unsigned `byte`. The cast keeps the bit pattern 0xC8, which a signed byte reads as -56, and widening sign-extends it to 0xFFFFFFC8.',
      },
      {
        id: 'truncate',
        text: '`-56`, `200`, `ffffffc8`, `-3`, `15`, `12`',
        rationale:
          'The fourth line rounds toward zero, as `/` does. `>>` rounds toward negative infinity: floor(-56 / 16) = floor(-3.5) = -4.',
      },
      {
        id: 'logical-zero',
        text: '`-56`, `200`, `ffffffc8`, `-4`, `0`, `12`',
        rationale:
          '`>>>` fills with zeros but acts on the whole 32-bit pattern 0xFFFFFFC8. Shifting it right by 28 leaves its top four bits, 0xF = 15, not 0.',
      },
      {
        id: 'narrow-hex',
        text: '`-56`, `200`, `c8`, `-4`, `15`, `12`',
        rationale:
          '`Integer.toHexString` receives the widened `int`, so it prints all eight hex digits, `ffffffc8`. A short `c8` would need the value masked with 0xFF first.',
      },
    ],
    answer: 'correct',
    explanation:
      'The same eight bits mean 200 or -56 depending on how they are read. Java\'s `byte` is signed, so the compiler reads 0xC8 as -56. Widening to `int` copies the sign bit into the new high bits (sign extension), which preserves the value -56 and turns the pattern into 0xFFFFFFC8. To treat the byte as unsigned, mask off the extension with `& 0xFF`. Right shift `>>` keeps the sign and rounds down; `>>>` fills with zeros.\n\nThe program was compiled and run on Java 17, and the output matches the key. JLS 5.1.2 defines sign-extending widening and 5.1.3 defines narrowing as keeping the low-order bits.',
    productionImplications:
      'Reading bytes from sockets, files and hash digests without `& 0xFF` yields negative numbers that break comparisons, array indexes and hex formatting. In protocol and checksum code, mask after widening, or use `Byte.toUnsignedInt`. In Python this does not arise, because `int` has unlimited precision and `bytes` yields values from 0 to 255.',
    misconceptions: [
      {
        claim: 'Casting 200 to byte keeps the value 200, which is within a byte\'s 8 bits.',
        correction: 'The 8 bits are kept, but a Java byte reads them as -128 to 127, so the value becomes -56.',
      },
      {
        claim: 'Widening a negative byte to int fills the new bits with zeros.',
        correction: 'Widening copies the sign bit (sign extension), which is why the value stays -56 and `& 0xFF` is needed to recover 200.',
      },
    ],
    modelAnswer:
      'A Java byte is signed, so 0xC8 is minus 56. Widening to int sign-extends, so the int is 0xFFFFFFC8 and prints as ffffffc8. Masking with 0xFF keeps the low eight bits and gives 200. Arithmetic shift right by four rounds down, so minus 4, the unsigned shift by 28 leaves the top four bits, which is 15, and 200 shifted right by four is 12.',
    followUps: [
      {
        prompt: 'What is the idiomatic way in Java 8 and later to read a byte as unsigned?',
        difficulty: 'foundational',
        keyPoints: ['Byte.toUnsignedInt(b), which is b & 0xFF', 'The result is an int from 0 to 255, since a byte cannot hold it'],
      },
    ],
    prerequisites: ['Two\'s complement integers', 'Hexadecimal notation'],
    versions: [{ tech: 'Java', range: '8+', note: 'Byte.toUnsignedInt exists since Java 8; the conversions are fixed by JLS 5.1.2 and 5.1.3.' }],
    references: [
      {
        title: 'The Java Language Specification, Java SE 17: 5.1.2 Widening Primitive Conversion',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-5.html#jls-5.1.2',
        kind: 'spec',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 15.19 Shift Operators',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.19',
        kind: 'spec',
      },
    ],
    hints: ['Write 0xC8 as eight bits and ask what a signed byte makes of the top bit.'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'compiled', 'executed', 'output'],
      fingerprint: 'eeac5d7b4811eb79',
      limitations:
        'Compiled and run on Java 17.0.15: the six output lines match the key; JLS 5.1.2 fetched (widening sign-extends). Distractors reproduced by hand against the run. Not verified: JLS 15.19 text could not be read; the follow-up Byte.toUnsignedInt statement was checked by running it only.',
    },
  },
])
