import { code, defineQuestions } from '@/content/define'

export default defineQuestions('design-patterns', 'creational-structural', [
  {
    id: 'patterns-creational-001',
    tags: ['adapter', 'decorator', 'proxy', 'facade', 'pattern-identification'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Classifying a wrapper class around a payment SDK',
    prompt:
      '`PaymentGateway` is the interface that the checkout code already uses. `ExamplePayClient` comes from a third-party SDK and cannot be modified.\n\nEach option below describes a pattern correctly. Which one describes `ExamplePayGateway`?',
    exhibits: [
      {
        id: 'wrapper',
        kind: 'code',
        language: 'java',
        code: code`
          public interface PaymentGateway {
              PaymentResult charge(String customerId, Money amount);
          }

          // Third-party SDK, not under our control
          public class ExamplePayClient {
              public ExamplePayResponse submitSale(String account, long minorUnits, String isoCurrency) { /* ... */ }
          }

          public class ExamplePayGateway implements PaymentGateway {
              private final ExamplePayClient client;

              public ExamplePayGateway(ExamplePayClient client) {
                  this.client = client;
              }

              @Override
              public PaymentResult charge(String customerId, Money amount) {
                  long minorUnits = amount.amount()
                          .movePointRight(amount.currency().getDefaultFractionDigits())
                          .longValueExact();
                  ExamplePayResponse response = client.submitSale(
                          customerId, minorUnits, amount.currency().getCurrencyCode());
                  return new PaymentResult("OK".equals(response.status), response.txnRef);
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'adapter',
        text: 'Adapter: it gives an existing class with an incompatible interface the interface the client expects.',
        rationale:
          'Correct. The client expects `charge(String, Money)`; the SDK offers `submitSale(String, long, String)` and its own response type. The class converts the call and the result between the two and adds nothing else.',
      },
      {
        id: 'decorator',
        text: 'Decorator: it wraps an object and adds behaviour while keeping that object\'s own interface.',
        rationale:
          'A decorator implements the same interface as the object it wraps, so decorators can be stacked. Here the wrapped object is an `ExamplePayClient`, which is not a `PaymentGateway`, and no behaviour is added.',
      },
      {
        id: 'proxy',
        text: 'Proxy: it stands in for the real object behind the same interface and controls access to it.',
        rationale:
          'A proxy and its subject share one interface, and the proxy manages access: lazy creation, remoting, permission checks. This class does not share an interface with `ExamplePayClient` and does not control access.',
      },
      {
        id: 'facade',
        text: 'Facade: it offers one simplified entry point to a subsystem made of many classes.',
        rationale:
          'A facade defines a new, simpler interface of its own over several collaborating classes. Here one class is wrapped, and the interface was dictated by the existing client code.',
      },
      {
        id: 'bridge',
        text: 'Bridge: it separates an abstraction from its implementation so that the two hierarchies can vary independently.',
        rationale:
          'Bridge is designed up front with two hierarchies that are meant to evolve separately. This class retrofits a class that was designed elsewhere to an interface that already existed.',
      },
    ],
    answer: 'adapter',
    explanation:
      'Adapter, Decorator and Proxy have almost the same class diagram: an object that holds a reference to another object and forwards calls. They are told apart by intent, and the most reliable clue is the **relationship between the wrapper\'s interface and the wrapped object\'s interface**.\n\n- **Adapter**: the interfaces differ. The wrapper exists to convert one into the other.\n- **Decorator**: the interfaces are the same. The wrapper adds a responsibility (metrics, retries, compression) and can wrap any implementation, including another decorator.\n- **Proxy**: the interfaces are the same. The wrapper controls access to one particular subject: creating it lazily, calling it remotely, checking permissions.\n\n`ExamplePayGateway` wraps a class with a different method name, different parameter types (minor units as `long`, currency as a string) and a different result type, and it converts in both directions. That is conversion of an interface and nothing more.\n\nIn a hexagonal architecture this is the usual shape of a driven adapter, and it is also where an anti-corruption layer starts: the SDK\'s vocabulary stops at this class.',
    productionImplications:
      'An adapter is the single place where a vendor\'s API is known, which is what makes replacing the vendor or testing the checkout without the SDK feasible. It is also where translation bugs concentrate. In this example the conversion to minor units depends on the currency\'s number of fraction digits; hard-coding a factor of 100 would be wrong for currencies with zero or three decimal places. Error translation belongs here too: vendor status codes and exceptions should become the client\'s result and exception types, otherwise vendor concepts leak through the interface. Keep policy such as retries or metrics out of the adapter and add it with decorators around the `PaymentGateway`.',
    misconceptions: [
      {
        claim: 'Any class that wraps another class and forwards calls is a Decorator.',
        correction:
          'A decorator has the same interface as what it wraps and adds behaviour. If the wrapper exists to change the interface, it is an adapter; if it exists to control access to a specific object, it is a proxy.',
      },
      {
        claim: 'The pattern can be read off the class structure.',
        correction: 'Several patterns share a structure. The name communicates the reason the class exists, so it has to be judged by intent.',
      },
    ],
    modelAnswer:
      'It is an adapter. The checkout code expects the PaymentGateway interface, the SDK offers a class with a different method, different parameter types and its own response type, and this class only translates between the two. I distinguish the three wrapper patterns by the interfaces: an adapter changes the interface, while a decorator and a proxy keep it. A decorator adds a responsibility and can be stacked; a proxy controls access to one subject. Here the wrapped class is not a PaymentGateway at all, so it cannot be either of those. If I wanted retries or metrics I would add them as decorators around the gateway and keep this class purely about translation.',
    followUps: [
      {
        prompt: 'You need to add retries and latency metrics to every `PaymentGateway`, whichever vendor is behind it. Where does that code go?',
        difficulty: 'intermediate',
        keyPoints: [
          'In decorators that implement `PaymentGateway` and wrap another `PaymentGateway`',
          'They work for every adapter and can be combined in a chosen order',
          'The order matters: metrics outside retries measures the total, inside measures each attempt',
          'Retrying a charge is only safe if the operation is idempotent, for example with an idempotency key',
        ],
      },
      {
        prompt: 'A caching wrapper implements the same interface as the object it wraps. Is it a Decorator or a Proxy, and does the answer matter?',
        difficulty: 'advanced',
        keyPoints: [
          'Structurally both fit; pattern catalogues commonly list a caching proxy, while adding a responsibility transparently is the Decorator intent',
          'Decorators are typically composed by the client around any implementation; a proxy typically manages its own specific subject',
          'The name matters only as communication: say what the class does and how it may be composed',
          'What does matter is the behaviour: invalidation, staleness and whether stacking order changes results',
        ],
      },
    ],
    prerequisites: ['Interfaces and composition', 'BigDecimal scale'],
    versions: [],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 4, Structural Patterns: Adapter, Decorator, Proxy and the discussion of structural patterns' },
      { title: 'Refactoring.Guru: Adapter', url: 'https://refactoring.guru/design-patterns/adapter', kind: 'article' },
      { title: 'Refactoring.Guru: Decorator', url: 'https://refactoring.guru/design-patterns/decorator', kind: 'article' },
      { title: 'Refactoring.Guru: Proxy', url: 'https://refactoring.guru/design-patterns/proxy', kind: 'article' },
    ],
    hints: ['Compare the methods of `PaymentGateway` with the methods of the wrapped class.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'patterns-creational-002',
    tags: ['singleton', 'dependency-injection', 'testability', 'global-state'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Making a class that uses a singleton testable',
    prompt:
      'Unit tests of `FeeService` need a rates database, because `RateProvider` loads from it, and tests that need different rates cannot run in parallel.\n\nFive changes are proposed. Which one makes the dependency of `FeeService` explicit, lets each test supply its own rate source without touching shared static state, and still lets production use one shared `RateProvider`?',
    exhibits: [
      {
        id: 'singleton',
        kind: 'code',
        language: 'java',
        code: code`
          public final class RateProvider {
              private static final RateProvider INSTANCE = new RateProvider();

              private RateProvider() {
                  // loads the rate table from the rates database
              }

              public static RateProvider getInstance() {
                  return INSTANCE;
              }

              public BigDecimal rateFor(String currency) { /* ... */ }
          }

          public class FeeService {
              public BigDecimal fee(BigDecimal amount, String currency) {
                  BigDecimal rate = RateProvider.getInstance().rateFor(currency);
                  return amount.multiply(rate).setScale(2, RoundingMode.HALF_EVEN);
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'inject',
        text: 'Give `FeeService` a constructor parameter of an interface type such as `Rates`; the wiring code creates one `RateProvider` and passes it in.',
        rationale:
          'Correct. The dependency appears in the constructor, a test passes a stub of its own, and nothing static is shared between tests. "One instance" becomes a decision of the wiring code, for example a singleton-scoped Spring bean, and not a property enforced by the class.',
      },
      {
        id: 'set-instance',
        text: 'Add a static `RateProvider.setInstance(...)` that tests call to install a stub before each test case and to restore the original instance afterwards.',
        rationale:
          'The dependency stays hidden inside the method body, and the stub is installed in global mutable state. Tests running in parallel overwrite each other\'s stub, and a test that fails before restoring it affects later tests.',
      },
      {
        id: 'enum',
        text: 'Turn `RateProvider` into an enum with a single `INSTANCE` constant, which is the recommended way to implement a singleton in Java.',
        rationale:
          'An enum singleton is robust against reflection and serialisation, but `FeeService` would still reach for a fixed global instance that loads from the database.',
      },
      {
        id: 'lazy',
        text: 'Create the instance lazily inside `getInstance()` with double-checked locking, so the database is only accessed on first use.',
        rationale:
          'This changes when the database is accessed, not whether. The first test that computes a fee still needs the database, and all tests still share one instance.',
      },
      {
        id: 'static-method',
        text: 'Make `rateFor` a static method and call `RateProvider.rateFor(currency)` directly, removing the need for an instance.',
        rationale:
          'A static call is an even more rigid form of the same hidden dependency: there is no object left that could be substituted.',
      },
    ],
    answer: 'inject',
    explanation:
      'The Singleton pattern combines two things: **there is one instance**, and **everyone obtains it through a global access point**. The first is often a legitimate requirement. The second is what hurts.\n\n`FeeService.fee` looks like a pure calculation, but its body reaches out to `RateProvider.getInstance()`. That dependency is invisible in the class\'s signature, cannot be replaced, and drags the database into every test. Because the instance is static, it is shared by all tests in the JVM, so state leaks between them and they cannot be parallelised safely.\n\nDependency injection keeps the first property and drops the second. `FeeService` declares what it needs in its constructor, as an interface. Something outside, the composition root or a container, decides that production gets one shared `RateProvider`. A test constructs `new FeeService(currency -> new BigDecimal("0.015"))` and needs nothing else.\n\nThe other proposals work on the wrong axis: how the single instance is created (enum, lazy) or how to patch the global for tests (`setInstance`). None of them makes the dependency explicit.',
    productionImplications:
      'Hidden global access points cause more than test pain. Initialisation order becomes implicit: the singleton is created whenever some class first touches it, which may be during class loading and before configuration is available, and a failure there surfaces as `ExceptionInInitializerError` followed by `NoClassDefFoundError` on later uses. Alternative configurations in one process (two tenants, two rate sources) are impossible. In a container-managed application the idiomatic replacement is a singleton-scoped bean with constructor injection: one instance per application context, a visible dependency graph, and failures at startup instead of on first use.',
    misconceptions: [
      {
        claim: 'A Spring singleton bean is an implementation of the GoF Singleton pattern.',
        correction:
          'Singleton scope means one instance per container for a bean definition. The class has an ordinary constructor, can be instantiated freely in tests, and is handed to its users instead of being fetched through a static accessor.',
      },
      {
        claim: 'The problem with Singleton is that only one instance exists.',
        correction: 'Having one instance is rarely the problem. The global, static way of reaching it is: it hides dependencies and shares state across everything in the process.',
      },
    ],
    modelAnswer:
      'I would inject it. FeeService gets a constructor parameter of an interface type, say Rates, and the wiring code creates a single RateProvider and passes it in; in Spring that is simply a singleton-scoped bean. The point is that Singleton mixes two things: having one instance, which is fine, and reaching it through a static accessor, which hides the dependency and makes it global state. Injection keeps the first and removes the second. A test then constructs the service with a stub and runs in parallel with any other test. The enum and lazy variants only change how the instance is created, and a static setInstance for tests is still shared mutable state that parallel tests would fight over.',
    followUps: [
      {
        prompt: 'When is a classic Singleton, or plain static state, still an acceptable choice?',
        difficulty: 'intermediate',
        keyPoints: [
          'Stateless, deterministic helpers and constants with no external dependencies',
          'Objects that never need substitution and hold no mutable or environment-specific state',
          'Infrastructure without a container, where a composition root is not available',
          'Even then, prefer passing the instance where practical',
        ],
      },
      {
        prompt: 'How does the Service Locator pattern compare with dependency injection for this problem?',
        difficulty: 'advanced',
        keyPoints: [
          'With a locator the class asks a registry for its dependency; with injection it is given the dependency',
          'A locator makes substitution possible but keeps the dependency hidden from the class signature',
          'Tests must configure the locator, which is again shared state unless it is itself injected',
          'Injection makes missing dependencies a construction-time error instead of a run-time lookup failure',
        ],
      },
    ],
    prerequisites: ['Static members and class initialisation', 'Constructor injection'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Inversion of Control Containers and the Dependency Injection pattern', url: 'https://martinfowler.com/articles/injection.html', kind: 'article' },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 3: Enforce the singleton property; Item 5: Prefer dependency injection to hardwiring resources' },
      { title: 'Spring Framework reference: Bean scopes', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html', kind: 'official' },
      { title: 'Refactoring.Guru: Singleton', url: 'https://refactoring.guru/design-patterns/singleton', kind: 'article' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'patterns-creational-003',
    tags: ['builder', 'telescoping-constructor', 'immutability', 'validation'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a builder changes compared with a telescoping constructor',
    prompt:
      '`LoanOffer` is immutable and has a family of overloaded constructors; the call below uses the longest one. The team replaces the constructors with a conventional builder: a static nested `Builder` class with a **no-argument constructor**, one fluent method per field, and a `build()` method that calls a private `LoanOffer(Builder)` constructor.\n\nWhich statements about the result are accurate? Select all that apply.',
    exhibits: [
      {
        id: 'call-site',
        kind: 'code',
        language: 'java',
        title: 'Call site before the change',
        code: code`
          LoanOffer offer = new LoanOffer(
                  new BigDecimal("5000.00"),   // principal
                  new BigDecimal("0.079"),     // annual rate
                  new BigDecimal("25.00"),     // arrangement fee
                  36,                          // term in months
                  12,                          // fixed-rate months
                  true,                        // early repayment allowed
                  false,                       // payment holiday allowed
                  null);                       // promo code
        `,
      },
    ],
    options: [
      {
        id: 'named',
        text: 'Each value is passed through a named method, so the call site itself shows which `BigDecimal` is the rate and which is the fee.',
        rationale:
          'Correct. With positional parameters of the same type, swapping two arguments compiles and is invisible without comments. `.annualRate(...)` and `.arrangementFee(...)` carry the meaning in code.',
      },
      {
        id: 'immutable',
        text: '`LoanOffer` can keep all of its fields `final`, because it is still created in a single constructor call that copies the values from the builder.',
        rationale:
          'Correct. The mutable, step-by-step part lives in the builder. The product is constructed once, fully initialised, which is the advantage over setters on the object itself.',
      },
      {
        id: 'cross-field',
        text: 'A rule that relates two fields, such as "fixed-rate months must not exceed the term", belongs in `build()` or the constructor it calls, not in the individual builder methods.',
        rationale:
          'Correct. Builder methods can be called in any order and any number of times, so a single method cannot know the final value of another field. Only at `build()` is the whole set of values known.',
      },
      {
        id: 'compile-time',
        text: 'The compiler now rejects any call site that omits a required value such as the principal, because `build()` cannot be called without it.',
        rationale:
          'Not with this builder. Its constructor takes no arguments, so `new LoanOffer.Builder().build()` compiles. A missing required value can only be detected at run time in `build()`. Compile-time enforcement needs required parameters in the builder\'s constructor or a staged builder.',
      },
      {
        id: 'thread-safe',
        text: 'A single builder instance can safely be filled by several threads at the same time, since the object it eventually produces is immutable.',
        rationale:
          'The product is immutable; the builder is ordinary mutable state without synchronisation. Sharing one builder between threads gives unpredictable combinations of values.',
      },
      {
        id: 'cheaper',
        text: 'Constructing an offer becomes cheaper than with the constructor, because the builder avoids creating intermediate objects.',
        rationale:
          'A builder is one additional object per construction. The cost is normally negligible, but it is a cost, not a saving.',
      },
    ],
    answer: ['named', 'immutable', 'cross-field'],
    explanation:
      'A telescoping constructor has two weaknesses that grow with the number of parameters. Call sites are a list of positional values, and when several share a type the compiler cannot tell a swapped rate and fee apart. And every combination of optional values needs another overload or a `null`.\n\nA builder addresses exactly these:\n\n- **Readable call sites.** Each value goes through a method named after the field.\n- **Immutability is preserved.** The builder collects values mutably; the product is created once by a constructor that assigns `final` fields. The alternative of a no-argument constructor plus setters would leave the object mutable and observable in a half-initialised state.\n- **One place for validation.** Single-field checks can run in the builder methods, but cross-field rules must run when all values are known: in `build()` or in the constructor it calls, on the copied values.\n\nWhat a plain builder does **not** do is enforce required values at compile time. If every field has a builder method and the builder has a no-argument constructor, forgetting the principal is a run-time error. Putting required parameters in the builder\'s constructor, or using a staged builder whose interfaces only allow the next step, restores the compile-time check.\n\nBuilders are also not thread-safe and not free: each construction allocates one extra short-lived object.',
    productionImplications:
      'The practical risk with builders is validation that quietly disappears. Generated builders (for example from Lombok\'s `@Builder`) do not add checks by themselves, so required fields can end up `null` and cross-field rules unchecked unless the constructor validates. Put the invariants in the product\'s constructor so that every creation path runs them, including deserialisation frameworks that might bypass the builder. For types with two or three parameters of distinct types, a constructor, a record or a named static factory is simpler and gives compile-time checking of required values; a builder there is ceremony without benefit.',
    misconceptions: [
      {
        claim: 'A builder guarantees that the object is completely initialised.',
        correction: 'Only if `build()` or the constructor checks it. A plain builder happily builds an object with every optional and required field left at its default.',
      },
      {
        claim: 'Using a builder means the built class cannot be immutable, because it is set up step by step.',
        correction: 'The steps mutate the builder. The product is created in one constructor call and can have only final fields.',
      },
    ],
    modelAnswer:
      'Three of them are true. The builder gives each value a name at the call site, which matters here because three BigDecimals and two ints in a row can be swapped without the compiler noticing. The offer stays immutable, since the builder is the mutable part and the product is created in one constructor call with final fields. And cross-field rules belong in build or the constructor, because builder methods can be called in any order, so only there are all values known. The others are false: with a no-argument builder nothing forces me to set the principal at compile time, I would need it in the builder\'s constructor or a staged builder; a builder is mutable and not thread-safe; and it costs one extra allocation.',
    followUps: [
      {
        prompt: 'How can the design be changed so that omitting the principal is a compile-time error?',
        difficulty: 'intermediate',
        keyPoints: [
          'Make required values parameters of the builder\'s constructor or of the static factory that creates the builder',
          'Or use a staged (step) builder: each method returns an interface that only offers the next required step',
          'Staged builders cost extra interfaces and are worth it only for widely used APIs',
          'Keep run-time validation in the constructor regardless',
        ],
      },
      {
        prompt: 'How does the GoF Builder differ from the fluent builder described here?',
        difficulty: 'advanced',
        keyPoints: [
          'GoF Builder separates a construction algorithm (the director) from the representation being built',
          'The same director can drive different builders to produce different representations',
          'The fluent builder popularised for Java solves a different problem: many optional constructor parameters',
          'They share the idea of step-by-step construction followed by retrieval of the product',
        ],
      },
    ],
    prerequisites: ['Constructors and overloading', 'Immutable classes'],
    versions: [],
    references: [
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 2: Consider a builder when faced with many constructor parameters' },
      { title: 'Refactoring.Guru: Builder', url: 'https://refactoring.guru/design-patterns/builder', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
