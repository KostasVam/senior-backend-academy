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
        text: '`LoanOffer` can keep all of its fields `final`, because it is still created by one constructor call.',
        rationale:
          'Correct. The mutable, step-by-step part lives in the builder. The product is constructed once, fully initialised, which is the advantage over setters on the object itself.',
      },
      {
        id: 'cross-field',
        text: 'A rule relating two fields, such as "fixed-rate months must not exceed the term", belongs in `build()` or the constructor it calls.',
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
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06', fingerprint: 'bea2e94abc4a6481', limitations: 'Options reworded to remove answer cues on 2026-12-07; wording changes only, no new factual claims were added.' },
  },
  {
    id: 'patterns-creational-004',
    tags: ['decorator', 'adapter', 'builder', 'singleton', 'factory-method', 'jdk'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Patterns behind familiar JDK APIs',
    prompt:
      'Each snippet on the left uses a class from the Java standard library. Match each one with the pattern it is a textbook example of. Two patterns on the right are not used.',
    left: [
      { id: 'buffered', text: '`new BufferedInputStream(new FileInputStream(file))`: the result is still an `InputStream`, and reads now go through a buffer.' },
      { id: 'reader', text: '`new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8)`: code that expects a `Reader` of characters can now consume a byte stream.' },
      { id: 'http-builder', text: '`HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).followRedirects(Redirect.NORMAL).build()`' },
      { id: 'runtime', text: '`Runtime.getRuntime()`: every call returns the one object that represents the running JVM.' },
      { id: 'iterator', text: '`collection.iterator()`: an `ArrayList` returns one `Iterator` class and a `HashSet` another; the caller only knows the `Iterator` interface.' },
    ],
    right: [
      { id: 'decorator', text: 'Decorator' },
      { id: 'adapter', text: 'Adapter' },
      { id: 'builder', text: 'Builder' },
      { id: 'singleton', text: 'Singleton' },
      { id: 'factory-method', text: 'Factory Method' },
      { id: 'facade', text: 'Facade' },
      { id: 'proxy', text: 'Proxy' },
    ],
    pairs: { buffered: 'decorator', reader: 'adapter', 'http-builder': 'builder', runtime: 'singleton', iterator: 'factory-method' },
    explanation:
      'The clue in each case is the relationship between the types involved.\n\n- **`BufferedInputStream` is a Decorator.** It extends `FilterInputStream`, takes any `InputStream` and is itself an `InputStream`, so it can wrap and be wrapped (`new DataInputStream(new BufferedInputStream(...))`). It adds one responsibility, buffering, without changing the interface. `java.io` is the classic decorator hierarchy.\n- **`InputStreamReader` is an Adapter.** It is a `Reader` (characters) built over an `InputStream` (bytes): the wrapper\'s interface differs from the wrapped object\'s, and the class exists to convert between them, here by decoding with a charset.\n- **`HttpClient.newBuilder()` is a Builder.** Optional settings are given by name, in any order, and `build()` creates an immutable client in one step.\n- **`Runtime.getRuntime()` is a Singleton.** The class has no public constructor, and its documentation states that every Java application has a single instance of `Runtime`, reached through a static accessor.\n- **`iterator()` is a Factory Method.** `Iterable` declares the method, and each implementing class decides which concrete `Iterator` to create. The caller depends only on the product\'s interface. This is the GoF form: an overridable method that lets subclasses choose the class to instantiate.\n\nFacade and Proxy are not used. A facade is a simplified entry point to a subsystem of several classes. A proxy keeps the interface of one particular subject and controls access to it; `BufferedInputStream` keeps the interface but adds behaviour to whatever stream it is given, which is the decorator intent.',
    productionImplications:
      'Recognising these shapes predicts behaviour that matters in production. Closing the outermost decorator closes the whole chain, so wrapping a socket stream and closing the reader closes the socket. The order of decorators matters: buffering outside a counting or decompressing stream behaves differently from buffering inside it. An adapter is where translation choices live, and `InputStreamReader` without an explicit charset used the platform default before Java 18, a classic source of corrupted text on servers; since JEP 400 the default is UTF-8. A singleton such as `Runtime` is global state: shutdown hooks registered on it are process-wide.',
    misconceptions: [
      {
        claim: 'Any class that wraps another object is a Decorator.',
        correction:
          'A decorator keeps the interface of what it wraps and adds behaviour. `InputStreamReader` wraps a stream but offers a different interface, which makes it an adapter.',
      },
      {
        claim: 'Factory Method means a static method that returns a new object.',
        correction:
          'In the GoF catalogue Factory Method is an overridable method through which subclasses choose the class to create, like `iterator()`. Static methods such as `List.of` are usually called static factory methods, a related but different idea.',
      },
    ],
    modelAnswer:
      'BufferedInputStream is the classic decorator: it is an InputStream wrapping any InputStream and adds buffering, so wrappers can be stacked. InputStreamReader is an adapter, because it presents a Reader of characters over a stream of bytes, so the interfaces differ and it converts between them. HttpClient.newBuilder is a builder: named optional settings and then build gives an immutable client. Runtime.getRuntime is a singleton, one instance per JVM behind a static accessor. And iterator is a factory method in the GoF sense: each collection class decides which Iterator implementation to create, and the caller only sees the interface.',
    followUps: [
      {
        prompt: '`Collections.unmodifiableList(list)` returns a wrapper with the same `List` interface that throws on mutation. Is it a Decorator or a Proxy, and what does a caller need to know about it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Structurally either name fits: same interface, one wrapped object; it is often described as a protection proxy',
          'It is a view, not a copy: changes made through the original list are visible through the wrapper',
          'For a real snapshot use `List.copyOf`, which copies the elements into an unmodifiable list',
          'The name matters less than the contract: read-only view versus immutable copy',
        ],
      },
      {
        prompt: 'How do static factory methods such as `List.of` or `Integer.valueOf` differ from the GoF Factory Method, and what advantages do they have over constructors?',
        difficulty: 'intermediate',
        keyPoints: [
          'A static factory is not overridable; GoF Factory Method relies on subclasses overriding a method',
          'Static factories have names, so several with the same parameter types can coexist',
          'They can return a cached instance (`Integer.valueOf` caches small values) or a subtype chosen per call',
          'Drawbacks: a class with only private constructors cannot be subclassed, and factories are harder to find than constructors in documentation',
        ],
      },
    ],
    prerequisites: ['Interfaces and composition', 'java.io streams and readers'],
    versions: [
      { tech: 'Java', range: '18+', note: 'JEP 400 made UTF-8 the default charset, mentioned in the production notes. The pattern classification applies to all versions.' },
    ],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 3, Factory Method and Singleton; Chapter 4, Adapter and Decorator' },
      { title: 'BufferedInputStream (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/BufferedInputStream.html', kind: 'official' },
      { title: 'Runtime (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Runtime.html', kind: 'official' },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 1: Consider static factory methods instead of constructors' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'patterns-creational-005',
    tags: ['decorator', 'composition-order', 'pricing', 'bigdecimal'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Two price calculators built from the same decorators',
    prompt:
      'Both calculators are built from the same three classes, combined in a different order. What does the program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.math.BigDecimal;
          import java.math.RoundingMode;

          public class Main {
              interface PriceCalculator {
                  BigDecimal price(BigDecimal base);
              }

              static final class ListPrice implements PriceCalculator {
                  public BigDecimal price(BigDecimal base) {
                      return base;
                  }
              }

              static final class WithVat implements PriceCalculator {
                  private final PriceCalculator inner;

                  WithVat(PriceCalculator inner) {
                      this.inner = inner;
                  }

                  public BigDecimal price(BigDecimal base) {
                      return inner.price(base)
                              .multiply(new BigDecimal("1.20"))
                              .setScale(2, RoundingMode.HALF_EVEN);
                  }
              }

              static final class WithVoucher implements PriceCalculator {
                  private final PriceCalculator inner;

                  WithVoucher(PriceCalculator inner) {
                      this.inner = inner;
                  }

                  public BigDecimal price(BigDecimal base) {
                      return inner.price(base).subtract(new BigDecimal("10.00"));
                  }
              }

              public static void main(String[] args) {
                  BigDecimal base = new BigDecimal("100.00");
                  PriceCalculator first = new WithVat(new WithVoucher(new ListPrice()));
                  PriceCalculator second = new WithVoucher(new WithVat(new ListPrice()));
                  System.out.println(first.price(base));
                  System.out.println(second.price(base));
              }
          }
        `,
        expectedOutput: '108.00\n110.00\n',
      },
    ],
    options: [
      {
        id: 'inner-first',
        text: '`108.00` then `110.00`',
        rationale:
          'Correct. Each decorator first asks the object it wraps for a price and then adjusts it, so the innermost adjustment is applied first. `first`: 100.00 minus 10.00 is 90.00, then VAT gives 108.00. `second`: VAT gives 120.00, then the voucher gives 110.00.',
      },
      {
        id: 'outer-first',
        text: '`110.00` then `108.00`',
        rationale:
          'This reads the construction expression left to right, as if the outermost decorator acted first. The outermost decorator is called first but applies its own adjustment last, after the inner call returns.',
      },
      {
        id: 'same',
        text: '`108.00` then `108.00`',
        rationale:
          'The decorators do not commute: a percentage applied before or after a fixed deduction gives different results. The order of wrapping is part of the behaviour.',
      },
      {
        id: 'scale',
        text: '`108.0000` then `110.0000`',
        rationale:
          'Multiplying by `1.20` does produce a scale of four, but `WithVat` calls `setScale(2, ...)` on the product. Subtracting `10.00` from a value of scale two keeps scale two.',
      },
    ],
    answer: 'inner-first',
    explanation:
      'A decorator implements the same interface as the object it wraps and forwards to it. In this program every decorator **delegates first and adjusts the result afterwards**:\n\n```java\nreturn inner.price(base).multiply(...)\n```\n\nSo the call goes from the outside in, and the adjustments are applied from the inside out, like unwinding a call stack.\n\n- `first = WithVat(WithVoucher(ListPrice))`: `ListPrice` returns 100.00, `WithVoucher` makes it 90.00, `WithVat` makes it 90.00 × 1.20 = 108.00.\n- `second = WithVoucher(WithVat(ListPrice))`: 100.00 × 1.20 = 120.00, then minus 10.00 = 110.00.\n\nThe scale stays at two: `setScale(2, RoundingMode.HALF_EVEN)` trims the product, and `BigDecimal.subtract` uses the larger of the two scales.\n\nA decorator that adjusted the input before delegating (for example one that changed `base`) would act in the opposite order. Reading a decorator stack therefore needs two things: the wrapping order and whether each decorator works before or after its delegate.',
    productionImplications:
      'Decorator order is configuration that changes results, and it is easy to get wrong when the stack is assembled far from the code, for example by a DI container ordering beans or by a list of interceptors in a properties file. In pricing this is a regulatory matter: whether a voucher reduces the taxable amount is a legal rule, not an implementation detail, so the order should be explicit in one place and covered by a test with a known expected total. The same applies to technical decorators: metrics outside retries measure total latency, inside they measure each attempt; a cache outside an authorisation check serves data without checking permissions.',
    misconceptions: [
      {
        claim: 'Decorators can be stacked in any order with the same result.',
        correction:
          'Only if their effects commute. A percentage and a fixed amount, a cache and an authorisation check, or a retry and a timeout all give different behaviour depending on order.',
      },
      {
        claim: 'The outermost decorator applies its behaviour first.',
        correction:
          'It is called first. Whether its behaviour happens before or after the inner ones depends on whether it acts before or after delegating; here every decorator acts after.',
      },
    ],
    modelAnswer:
      'It prints 108.00 and then 110.00. Each decorator calls the wrapped calculator first and then adjusts what comes back, so adjustments apply from the inside out. In the first one the voucher is inside: 100 minus 10 is 90, plus 20 percent VAT is 108. In the second VAT is inside: 120, minus the voucher is 110. The scale stays at two because WithVat rounds the product to two places. The point is that decorator order is behaviour, so in a real pricing system I would assemble the stack in one explicit place and pin it with a test, because whether a voucher reduces the taxable amount is a business rule.',
    followUps: [
      {
        prompt: 'The decorators are Spring beans that the container assembles. How do you make their order explicit and protect it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Build the stack explicitly in one `@Bean` method, which reads as the order',
          'Avoid relying on bean registration order; `@Order` works for lists but is easy to miss in review',
          'Pin the order with a test that checks a total for a known input',
          'Name the business rule (voucher before or after VAT) in the code and the test',
        ],
      },
      {
        prompt: 'When would you implement this pricing logic without Decorator at all?',
        difficulty: 'advanced',
        keyPoints: [
          'When the adjustments form a fixed, ordered pipeline better expressed as an explicit list of steps',
          'When steps need to see each other\'s intermediate results, for an itemised receipt or an audit trail',
          'A list of steps applied in a loop makes order data, inspectable and testable, and allows a breakdown per step',
          'Decorator suits independent, optional behaviour added around an interface, not a domain calculation that needs explanation',
        ],
      },
    ],
    prerequisites: ['Decorator', 'BigDecimal scale and rounding'],
    versions: [],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 4, Decorator' },
      { title: 'Refactoring.Guru: Decorator', url: 'https://refactoring.guru/design-patterns/decorator', kind: 'article' },
      { title: 'BigDecimal (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'patterns-creational-006',
    tags: ['proxy', 'dynamic-proxy', 'reflection', 'invocation-handler'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A timing proxy built with java.lang.reflect.Proxy',
    prompt:
      'The helper wraps any interface implementation in a JDK dynamic proxy that records the duration of each call. In a test, `TimingProxy.wrap(PaymentGateway.class, realGateway, metrics).charge(...)` never reaches `realGateway`; it fails with an `UndeclaredThrowableException` whose cause chain alternates between `InvocationTargetException` and `UndeclaredThrowableException` for thousands of levels.\n\nSelect the line that causes this.',
    snippet: {
      language: 'java',
      code: code`
        public final class TimingProxy {
            public static <T> T wrap(Class<T> type, T target, Metrics metrics) {
                InvocationHandler handler = (proxy, method, args) -> {
                    long start = System.nanoTime();
                    try {
                        return method.invoke(proxy, args);
                    } finally {
                        metrics.record(type.getSimpleName() + "." + method.getName(),
                                System.nanoTime() - start);
                    }
                };
                return type.cast(Proxy.newProxyInstance(
                        type.getClassLoader(), new Class<?>[] { type }, handler));
            }
        }
      `,
    },
    answer: [6],
    lineNotes: {
      '3': 'Implementing `InvocationHandler` as a lambda is fine; it is a functional interface with the single method `invoke(Object proxy, Method method, Object[] args)`.',
      '8': 'Recording in `finally` is deliberate: failed calls are timed as well. The name is built from the interface and method, which keeps the number of distinct metric names bounded.',
      '12': '`type.cast` is safe because the proxy class implements exactly the interface `type`.',
      '13': 'Using the interface\'s class loader is the usual choice. The proxy can only implement interfaces, which is why `wrap` takes an interface type.',
    },
    explanation:
      'A JDK dynamic proxy is a generated class that implements the given interfaces and sends **every** call on them to `InvocationHandler.invoke(proxy, method, args)`. The `proxy` argument is the proxy instance itself, not the object behind it. The handler is responsible for forwarding to the real subject, which it must hold itself, here the captured `target`.\n\nLine 6 calls `method.invoke(proxy, args)`: it invokes the interface method on the proxy again, which calls the handler again, and so on until the stack overflows. Each level wraps the failure: `Method.invoke` wraps what the called method threw in an `InvocationTargetException`, and the proxy, seeing a checked exception that the interface method does not declare, wraps that in an `UndeclaredThrowableException`. That produces the alternating chain in the symptom, with a `StackOverflowError` at the bottom.\n\nThe fix forwards to the target and unwraps the reflective wrapper:\n\n```java\ntry {\n    return method.invoke(target, args);\n} catch (InvocationTargetException e) {\n    throw e.getCause();\n} finally { ... }\n```\n\nThe `catch` matters as well. Without it, even a correct proxy changes the exceptions callers see: a `PaymentDeclinedException` thrown by the gateway would reach the caller as an `UndeclaredThrowableException`, and a `catch (PaymentDeclinedException e)` around the call would no longer match. A transparent proxy must rethrow the original exception.\n\nAlso note that `equals`, `hashCode` and `toString` on the proxy go through the handler too, so they are timed and forwarded to the target.',
    productionImplications:
      'Dynamic proxies are behind most Java frameworks: Spring AOP for interface-based beans, JDK HTTP client mocks, repository interfaces, RPC stubs. Two practical consequences. First, a proxy that does not unwrap `InvocationTargetException` silently changes the exception contract of every method, which breaks retry policies and error mapping keyed on exception types, and shows up as puzzling `UndeclaredThrowableException` entries in logs. Second, a handler runs for every method including `toString`, so a log statement that prints the proxy also produces a metric and a call to the target. For timing and retries in Spring applications, prefer the framework\'s own mechanisms (Micrometer `@Timed` with its aspect, or a decorator bean), which already handle these details.',
    misconceptions: [
      {
        claim: 'The `proxy` parameter of `InvocationHandler.invoke` is the real object the call should be forwarded to.',
        correction:
          'It is the proxy instance on which the method was called. The handler has to keep its own reference to the real subject; calling the method on `proxy` re-enters the handler.',
      },
      {
        claim: 'Exceptions thrown by the target pass through `Method.invoke` unchanged.',
        correction:
          '`Method.invoke` wraps them in `InvocationTargetException`. A handler must rethrow `getCause()` to keep the exceptions callers expect.',
      },
    ],
    modelAnswer:
      'Line six. In an InvocationHandler the proxy argument is the proxy itself, so method dot invoke on proxy calls the same interface method on the proxy again, which comes back into the handler, and it recurses until the stack overflows. The alternating exceptions come from the wrapping at each level: Method.invoke wraps in InvocationTargetException and the proxy wraps that undeclared checked exception in UndeclaredThrowableException. The fix is to invoke on the captured target. I would also add a catch for InvocationTargetException that rethrows the cause, because otherwise even the fixed proxy turns every business exception from the gateway into an UndeclaredThrowableException and breaks callers\' catch blocks.',
    followUps: [
      {
        prompt: 'Why can a JDK dynamic proxy only be created for interfaces, and what does Spring do for a bean class without interfaces?',
        difficulty: 'advanced',
        keyPoints: [
          'The generated proxy class extends `java.lang.reflect.Proxy` and implements the listed interfaces; Java has single inheritance, so it cannot also extend the target class',
          'Spring uses a generated subclass (CGLIB-based) for classes, which can intercept non-final, non-private methods',
          'Spring Boot defaults to subclass proxies (`proxyTargetClass=true`)',
          'With an interface proxy the bean can only be injected by interface type',
        ],
        modelAnswer:
          'Every JDK proxy class extends java.lang.reflect.Proxy and implements the requested interfaces. Since Java has single inheritance, it cannot also extend the target\'s class, so only interface methods can be proxied. For a class without interfaces Spring generates a subclass at run time and overrides the methods to route them through the interceptors. That only works for methods that can be overridden, so final and private methods are not intercepted and final classes cannot be proxied. Spring Boot actually prefers subclass proxies by default. With interface proxies the practical catch is that you can only inject the bean by its interface, not by its class.',
      },
      {
        prompt: 'The team wants the same timing for every Spring bean method. Compare a hand-written dynamic proxy, a Spring AOP aspect and a decorator.',
        difficulty: 'advanced',
        keyPoints: [
          'A hand-written proxy must be applied manually and repeats details the framework already handles (unwrapping, equals and hashCode)',
          'An aspect applies by pointcut across many beans but inherits proxy limits: self-invocation is not intercepted',
          'A decorator is explicit and type-safe but needs one class per interface',
          'For metrics specifically, existing instrumentation (Micrometer, tracing agents) usually makes all three unnecessary',
        ],
        modelAnswer:
          'The hand-written proxy is the least attractive: I have to wrap each bean myself and I re-implement details like exception unwrapping. An aspect gives me one pointcut for many beans, and Spring creates the proxies, but it has the usual proxy limits, mainly that calls on this inside a bean are not intercepted, so internal steps are not timed. A decorator is the most explicit and type-safe, and it is easy to test, but it costs a class per interface, so it suits a few important ports, not every bean. In practice for timing I would first use the instrumentation that already exists, Micrometer observations on HTTP clients and data sources plus tracing, and only add an aspect for business operations that matter.',
      },
    ],
    prerequisites: ['Java reflection', 'Proxy pattern', 'Checked and unchecked exceptions'],
    versions: [],
    references: [
      { title: 'Proxy (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/reflect/Proxy.html', kind: 'official' },
      { title: 'InvocationHandler (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/reflect/InvocationHandler.html', kind: 'official' },
      { title: 'Spring Framework reference: Proxying mechanisms', url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html', kind: 'official' },
    ],
    hints: ['Which object does the `proxy` parameter refer to?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'patterns-creational-007',
    tags: ['facade', 'encapsulation', 'subsystem'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Whether a Facade must hide its subsystem',
    prompt:
      'A team adds a `RefundFacade` with one method, `refund(orderId, amount)`, in front of five classes of a payments subsystem.\n\nStatement: for this to be the Facade pattern, the five subsystem classes must become inaccessible to clients, so that every caller has to go through `RefundFacade`.',
    answer: false,
    explanation:
      'The statement is **false**. A Facade provides a simpler, higher-level interface for the common uses of a subsystem. The GoF description says explicitly that a facade does not prevent applications from using subsystem classes if they need to: clients can choose between ease of use and generality.\n\nThat is the difference between a facade and full encapsulation. `RefundFacade` serves the 90 percent case, a plain refund, by coordinating the five classes in the right order. A batch reconciliation job that needs partial refunds across several captures may still use the subsystem classes directly.\n\nA team **may** decide to restrict access as well, for example by making the subsystem classes package-private or by exporting only the facade from a Java module. That is a separate design decision with its own trade-off: every capability a client needs must then be offered by the facade, which tends to grow into a large, unfocused class.',
    productionImplications:
      'Facades are a cheap way to reduce coupling to a complicated library or legacy subsystem, and a natural seam for tests and for a later migration. The common failure is the facade that grows a method for every need until it is as complex as the subsystem, and becomes a bottleneck class every team edits. Keep it focused on the common use cases and let advanced callers use the subsystem. If the goal is a hard boundary, for example between modules owned by different teams, enforce it with visibility or module exports and an architecture test, not by convention.',
    misconceptions: [
      {
        claim: 'A facade is a security or encapsulation boundary.',
        correction: 'It is a convenience interface. Encapsulation requires access restrictions, which a facade does not imply.',
      },
      {
        claim: 'Facade and Adapter are the same pattern because both wrap other classes.',
        correction:
          'An adapter makes one existing class fit an interface that clients already expect. A facade defines a new, simpler interface over several classes.',
      },
    ],
    modelAnswer:
      'False. A facade gives a simpler interface for the common case, but it does not have to hide the subsystem; the original description even says clients can still use the subsystem classes when they need more control. So RefundFacade can handle the ordinary refund, while something like a reconciliation job that needs unusual operations talks to the subsystem directly. If we want a hard boundary we can add it separately, with package-private classes or module exports, but then the facade has to cover every need and tends to bloat, so that is a deliberate trade-off rather than part of the pattern.',
    followUps: [
      {
        prompt: 'The facade has grown to forty methods used by six teams. What do you do?',
        difficulty: 'intermediate',
        keyPoints: [
          'Group the methods by client or use case and split into several smaller facades',
          'Check whether some methods are thin pass-throughs that clients could call on the subsystem directly',
          'Look for a missing domain concept that several methods are approximating',
          'Change incrementally with deprecation, since many callers depend on the current interface',
        ],
        modelAnswer:
          'Forty methods means it is no longer simplifying anything; it is a second interface to the whole subsystem. I would look at which clients use which methods. Usually they cluster, and each cluster can become a smaller facade for one use case, such as refunds and settlement reporting. Methods that only forward one call can be removed and the clients pointed at the subsystem class. And if several methods are variations of one idea, that often means a missing concept that deserves its own class. I would do it gradually, adding the new facades, deprecating methods and moving callers team by team.',
      },
    ],
    prerequisites: ['Encapsulation and visibility'],
    versions: [],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 4, Facade: Applicability and Consequences' },
      { title: 'Refactoring.Guru: Facade', url: 'https://refactoring.guru/design-patterns/facade', kind: 'article' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'patterns-creational-008',
    tags: ['abstract-factory', 'factory-method', 'product-families', 'consistency'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Keeping region-specific statement parts consistent',
    prompt:
      'A document service renders account statements for two regions. Each statement needs three collaborators: a `Formatter` (number and date formats), a `TaxSummary` and a `LegalFooter`. All three must come from the same region: a statement with one region\'s tax summary and another region\'s footer is a compliance defect. The region is known once at the start of each request, and more regions will be added.\n\nWhich design makes it hardest to combine parts from different regions?',
    options: [
      {
        id: 'abstract-factory',
        text: 'A `StatementKit` interface with `formatter()`, `taxSummary()` and `legalFooter()`, one implementation per region; the request selects one kit and passes only the kit on.',
        rationale:
          'Correct. This is Abstract Factory. The rendering code receives a single object and can only obtain the three products from it, so they always belong to the same family. A new region is one new kit class.',
      },
      {
        id: 'separate-factories',
        text: 'Three static factories, `Formatters.forRegion(r)`, `TaxSummaries.forRegion(r)` and `LegalFooters.forRegion(r)`, which each call site uses with the request\'s region.',
        rationale:
          'Each product is created correctly in isolation, but every call site chooses the region again. Nothing stops one of them from passing a different or default region, so consistency depends on discipline.',
      },
      {
        id: 'builder',
        text: 'A `Statement.builder()` with `formatter(...)`, `taxSummary(...)` and `legalFooter(...)` methods, so that the statement is assembled step by step before rendering.',
        rationale:
          'A builder organises construction, but it accepts any formatter, summary and footer. It does not constrain which variants are combined; the caller still picks each part.',
      },
      {
        id: 'decorators',
        text: 'A base statement wrapped by region-specific decorators, one for formatting, one for taxes and one for the footer, applied by the request handler.',
        rationale:
          'The handler applies three decorators independently, so it can apply one region\'s tax decorator and another\'s footer decorator. The grouping into a family is still not expressed anywhere.',
      },
      {
        id: 'enum-switch',
        text: 'A `Region` enum and a `switch` in each of the three renderer classes that picks the right implementation for its own part.',
        rationale:
          'The selection is repeated in three places, and each renderer must be given the same region. Adding a region means editing three switches, and a missed one goes unnoticed until a statement is wrong.',
      },
    ],
    answer: 'abstract-factory',
    explanation:
      'The requirement is not only "create the right object" but "create objects that belong together". That is the problem **Abstract Factory** addresses: an interface for creating a family of related products, with one concrete factory per family.\n\n```java\ninterface StatementKit {\n    Formatter formatter();\n    TaxSummary taxSummary();\n    LegalFooter legalFooter();\n}\n```\n\nThe region is resolved once, to a kit. From then on the code receives the kit, not the region, and every product it can obtain comes from that family. Mixing families would require obtaining a second kit, which is visible in review.\n\nThe alternatives each create correct individual products but leave the combination to the caller:\n\n- independent factories or switches choose the region at every call site;\n- a builder assembles whatever it is given;\n- decorators are applied one by one.\n\nThe cost of Abstract Factory is the usual one: adding a new **kind** of product (say a `CurrencyNote`) changes the interface and every kit. It suits a stable set of product kinds and a growing set of families, which matches this case.',
    productionImplications:
      'Pass the kit, not the region code, through the request path: once the region is a string handed from layer to layer, any layer can reinterpret it. Validate at startup that every configured region has a kit, and test each kit with a golden statement. In Spring, kits can be beans collected into a map keyed by region, selected once at the edge of the request. If product kinds are added often, Abstract Factory becomes painful, and a registry of independent factories with a consistency test may be the better trade.',
    misconceptions: [
      {
        claim: 'Abstract Factory is just a factory with an interface in front of it.',
        correction:
          'Its purpose is creating families of related objects through one interface, so that products from different families are not mixed. A single-product factory behind an interface does not need the name.',
      },
      {
        claim: 'A builder can enforce which parts belong together.',
        correction: 'A builder sequences construction. Unless it adds validation, it accepts any combination of parts it is given.',
      },
    ],
    modelAnswer:
      'I would use an abstract factory: a StatementKit interface with methods for the formatter, the tax summary and the footer, and one implementation per region. The request resolves the region to a kit once, and everything downstream only gets the kit, so it cannot obtain a footer from a different region by accident. The other options all produce correct individual parts but leave the combination to each call site: separate factories and switches pick the region again every time, and a builder or decorators accept whatever they are given. The trade-off is that adding a new kind of part touches every kit, which is fine here because the parts are stable and regions are what grow.',
    followUps: [
      {
        prompt: 'A fourth product, a currency disclosure note, is needed for every region. What changes, and how do you limit the impact?',
        difficulty: 'advanced',
        keyPoints: [
          'The kit interface gains a method, and every existing kit must implement it',
          'This is the known weakness of Abstract Factory: new product kinds are expensive, new families are cheap',
          'A default method can supply a common implementation while regions override where needed',
          'A test that iterates over all kits catches a region that was not updated',
        ],
        modelAnswer:
          'The interface gets a fourth method and every kit has to implement it. That is the weak side of abstract factory: adding a family is one class, adding a product kind touches all of them. To limit the impact I could add it as a default method returning the common disclosure and override it only in regions that differ, but I would be careful that a default does not hide a region that genuinely needs its own text. A parameterised test over all kits that renders a golden statement would catch that.',
      },
    ],
    prerequisites: ['Factory Method', 'Interfaces and polymorphism'],
    versions: [],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 3, Abstract Factory' },
      { title: 'Refactoring.Guru: Abstract Factory', url: 'https://refactoring.guru/design-patterns/abstract-factory', kind: 'article' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'patterns-creational-009',
    tags: ['dependency-injection', 'service-locator', 'multi-tenancy', 'factory', 'strategy'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Selecting implementations per tenant at run time',
    prompt:
      'A multi-tenant billing service runs on Spring Boot. Each tenant\'s contract selects one of three tax calculators, one of two rounding policies and an invoice numbering scheme. New tenants are added through configuration at run time, without a deployment.\n\nToday the code contains checks such as `if (tenant.region().equals("north"))` in many services. A colleague proposes replacing them with `applicationContext.getBean(tenant.taxCalculatorBean(), TaxCalculator.class)` inside the service methods.\n\nDesign how the right implementations reach the code that needs them. Discuss dependency injection, factories and service location, how you would test it, and what can go wrong in production.',
    rubric: [
      { id: 'di-limit', text: 'Explains that constructor injection resolves dependencies once at startup, so a choice that varies per request needs a run-time selection step', weight: 3, level: 'must' },
      { id: 'locator-critique', text: 'Critiques `getBean` in service methods: hidden dependencies, coupling to the container, string lookups that fail at run time, harder tests', weight: 3, level: 'must' },
      { id: 'resolver', text: 'Proposes an injected, typed resolver or factory (for example a `TenantPolicies` built from a map of strategies) that turns tenant configuration into objects in one place', weight: 3, level: 'must' },
      { id: 'resolve-once', text: 'Resolves the tenant\'s policies once at the edge of the request and passes a coherent bundle on, instead of resolving in every service', weight: 2, level: 'senior' },
      { id: 'validation', text: 'Validates configuration eagerly: unknown implementation keys rejected when a tenant is configured, not when the first invoice is produced', weight: 2, level: 'senior' },
      { id: 'testing', text: 'Shows how tests construct services with plain stubs and how one test covers every configured combination', weight: 2, level: 'senior' },
      { id: 'state-safety', text: 'Keeps strategies stateless or tenant-scoped explicitly, so singleton beans do not leak data between tenants', weight: 2, level: 'senior' },
      { id: 'config-change', text: 'Addresses configuration changes at run time: versioning, caching and what happens to invoices in flight when a tenant\'s policy changes', weight: 2, level: 'staff' },
      { id: 'audit', text: 'Records which policy version produced each invoice, so results can be explained and reproduced later', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Keeps `applicationContext.getBean` calls with string names spread through business code',
      'Proposes a request-scoped or tenant-scoped bean for everything without explaining the proxying and lifecycle consequences',
      'Puts mutable per-tenant state in singleton strategies',
      'Lets a misconfigured tenant fail only when an invoice is generated',
      'Does not consider that a policy change must not alter invoices already issued',
    ],
    explanation:
      'Dependency injection wires the object graph when the application starts. That is exactly right for dependencies that are the same for every request, and not enough on its own when the implementation depends on data known only per request, here the tenant. The question is where the run-time choice is made.\n\n**Why not `getBean` in the services.** Calling the container from business methods is the Service Locator pattern. The service\'s real dependencies disappear from its constructor; a typo in a bean name or a missing bean surfaces as an exception during billing; every test needs a container or a mocked context; and the business code is coupled to Spring.\n\n**A sound design.**\n\n1. Each variant is an ordinary bean implementing a strategy interface: `TaxCalculator`, `RoundingPolicy`, `InvoiceNumbering`, each with a stable key.\n2. One injected component, say `TenantPolicyResolver`, receives the strategies as maps (`Map<String, TaxCalculator>` is injected by Spring keyed by bean name, or built from a `key()` method) and the tenant configuration. It returns an immutable bundle: `TenantPolicies(taxCalculator, roundingPolicy, numbering)`.\n3. The bundle is resolved once per request at the edge (controller, message listener) and passed to the services, or the services receive the resolver and call it once. The services depend on interfaces and know nothing about tenants or the container.\n4. Configuration is validated when a tenant is created or changed: every key must exist, and the combination must be allowed. Invalid configuration is rejected then, not at invoice time.\n\nThe resolver is a factory, but an injected and typed one: it is visible in constructors, testable with plain maps, and the only place that knows how configuration maps to objects.\n\n**Production concerns.** Strategies are singletons shared across tenants, so they must be stateless or receive tenant data as arguments. Configuration that changes at run time needs a version: an invoice records the policy version it used, so it can be reproduced and is not changed retroactively. Caching resolved bundles is fine if the cache is invalidated on configuration change. Request-scoped beans are an alternative, but they need an active web request and a scoped proxy when injected into a singleton, so they do not fit batch jobs or message listeners.',
    productionImplications:
      'Run-time selection of behaviour by configuration is a common source of incidents: a tenant onboarded with a misspelt calculator key, a default branch that silently applies the wrong tax, or a strategy holding a field that one tenant\'s request sets and another\'s reads. Defences: validate configuration on write, fail closed rather than falling back to a default for anything financial, emit the resolved policy keys as tags on logs and metrics, and keep a test that resolves every tenant in a production-like configuration snapshot. Record the policy version on each invoice; when a customer disputes a figure months later, that is what lets you reproduce it.',
    misconceptions: [
      {
        claim: 'Dependency injection cannot handle implementations chosen per request, so a service locator is unavoidable.',
        correction:
          'Inject a factory or resolver that makes the choice. The run-time decision happens in one typed component, and the business classes still receive their dependencies explicitly.',
      },
      {
        claim: 'Looking beans up by name is equivalent to injecting them, because Spring still creates them.',
        correction:
          'Who creates the bean is not the issue. With a lookup, the dependency is hidden in the method body, resolved by string at run time, and the class is coupled to the container.',
      },
    ],
    modelAnswer:
      'Constructor injection decides the wiring at startup, but here the implementation depends on the tenant, which I only know per request, so I need one run-time selection step. The question is where it lives. I would not put getBean in the services: that is a service locator, the dependencies vanish from the constructors, a wrong bean name becomes an exception during billing, and every test needs a container.\n\nInstead each variant is a normal bean behind a strategy interface with a stable key. One component, a TenantPolicyResolver, gets the strategies injected as maps plus the tenant configuration, and returns an immutable bundle of tax calculator, rounding policy and numbering scheme. I resolve that bundle once at the edge of the request and pass it down, so the services only see interfaces and cannot mix one tenant\'s rounding with another\'s tax rules.\n\nConfiguration is validated when a tenant is created or changed, so an unknown key is rejected immediately rather than at invoice time, and for anything financial I fail closed instead of falling back to a default. The strategies are singletons shared by all tenants, so they must be stateless. And because configuration changes at run time, I version it and store the version on each invoice, so I can always reproduce how a figure was calculated. Testing is then simple: services take plain stubs, and one parameterised test resolves every configured tenant.',
    followUps: [
      {
        prompt: 'Spring can inject a `Map<String, TaxCalculator>` keyed by bean name. Is keying the tenant configuration by bean name a good idea?',
        difficulty: 'advanced',
        keyPoints: [
          'It couples persisted configuration to an implementation detail: renaming a bean or class breaks tenants',
          'Bean names are not designed to be a stable public contract',
          'Prefer an explicit key returned by each strategy, mapped into the registry, with duplicates rejected at startup',
          'Keys stored in configuration and on invoices need to remain valid as long as those records are kept',
        ],
        modelAnswer:
          'It works, but I would not do it. The bean name is usually derived from the class name, so a harmless rename in a refactoring would break every tenant whose configuration stores that name, and old invoices that recorded it. I want the key to be a deliberate contract, so each strategy returns its own key, such as vat-standard-v2, and I build the map from that, failing at startup on duplicates. That key is what goes into tenant configuration and onto invoices, and it has to stay valid as long as those records exist.',
      },
      {
        prompt: 'A tenant\'s rounding policy is changed while invoices for that tenant are being generated in a batch. What should happen, and how do you make it so?',
        difficulty: 'expert',
        keyPoints: [
          'Each invoice must be produced with one consistent policy set, never a mixture',
          'Resolve the policy bundle once per invoice or per batch run and keep it immutable for that unit of work',
          'Configuration changes carry an effective date or version; the batch uses the version effective for the billing period',
          'Store the policy version on each invoice for audit and reproduction',
          'Decide explicitly whether a change applies to the current period or only to the next one, as a business rule',
        ],
        modelAnswer:
          'The essential rule is that no invoice is calculated with half the old configuration and half the new. So the bundle is resolved once per invoice, or once for the whole batch, and is immutable while it is used. Better still, configuration changes are versioned with an effective date, and the batch asks for the version effective for the billing period rather than whatever is current at that moment. That turns a race into a business decision: does a change made on the 28th apply to this month or next? Product and finance should answer that, not the timing of a thread. Each invoice stores the policy version it used, so if anyone asks why two invoices from the same run differ, I can show it.',
      },
    ],
    prerequisites: ['Constructor injection', 'Strategy', 'Spring bean scopes'],
    versions: [
      { tech: 'Spring Framework', range: '5+', note: 'Injection of all beans of a type as a Map keyed by bean name is supported in all current versions.' },
    ],
    references: [
      { title: 'Martin Fowler: Inversion of Control Containers and the Dependency Injection pattern', url: 'https://martinfowler.com/articles/injection.html', kind: 'article' },
      { title: 'Spring Framework reference: Using @Autowired', url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired.html', kind: 'official' },
      { title: 'Spring Framework reference: Bean scopes', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html', kind: 'official' },
      { title: 'Dependency Injection Principles, Practices, and Patterns (Seemann, van Deursen)', kind: 'book', locator: 'Chapter 5, DI anti-patterns: Service Locator' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['explanation', 'rubric', 'references', 'claims', 'versions'], limitations: 'Spring Map injection by bean name, singleton and request scope and scoped proxies were checked against documentation. The resolver design is judgement; the book locator was not checked. No code in the item.', fingerprint: '4e86bddd58ac9cfe' },
  },
])
