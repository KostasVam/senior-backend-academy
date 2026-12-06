import { code, defineQuestions } from '@/content/define'

export default defineQuestions('spring-hibernate', 'container-proxies', [
  {
    id: 'spring-container-001',
    tags: ['bean-scopes', 'prototype', 'singleton', 'object-provider', 'thread-safety'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'single',
    title: 'A prototype-scoped builder used by a singleton service',
    prompt:
      '`StatementService` is an ordinary singleton bean. In production, generated statements contain lines that belong to other customers, and every statement is longer than the one before.\n\nWhich change fixes the defect while keeping `StatementBuilder` a Spring-managed bean?',
    exhibits: [
      {
        id: 'beans',
        kind: 'code',
        language: 'java',
        code: code`
          @Component
          @Scope("prototype")
          public class StatementBuilder {
              private final List<String> lines = new ArrayList<>();

              public void add(String line) { lines.add(line); }
              public String build()        { return String.join("\n", lines); }
          }

          @Service
          public class StatementService {
              private final StatementBuilder builder;

              public StatementService(StatementBuilder builder) {
                  this.builder = builder;
              }

              public String render(Account account) {
                  builder.add("Account " + account.iban());
                  account.entries().forEach(e -> builder.add(e.describe()));
                  return builder.build();
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'provider',
        text: 'Inject `ObjectProvider<StatementBuilder>` and call `getObject()` at the start of `render`.',
        rationale:
          'Correct. Prototype scope means "a new instance per request to the container". Asking the container inside `render` yields a fresh builder for each call, so nothing is shared between calls or threads.',
      },
      {
        id: 'scoped-proxy',
        text: 'Declare the builder with `@Scope(value = "prototype", proxyMode = ScopedProxyMode.TARGET_CLASS)`.',
        rationale:
          'A scoped proxy for a prototype bean creates a new target for **every method call** on the proxy. Each `add` would go to an instance that is immediately discarded, and `build()` would run on yet another, empty one.',
      },
      {
        id: 'synchronized',
        text: 'Declare `render` as `synchronized`.',
        rationale:
          'That stops two threads from interleaving their lines, but there is still only one builder for the lifetime of the application. Its list keeps every line ever added, so statements keep growing, and all rendering is now serialised.',
      },
      {
        id: 'field-injection',
        text: 'Switch from constructor injection to `@Autowired` field injection so that the builder is resolved after construction.',
        rationale:
          'Field injection also happens exactly once, when the singleton is created. The service still holds one builder forever; only the moment of injection moved.',
      },
    ],
    answer: 'provider',
    explanation:
      'The scope of a bean describes how often the **container** creates an instance when asked. It says nothing about how long the caller keeps the instance.\n\nA singleton is created once, and its dependencies are resolved once, at that moment. Spring creates one `StatementBuilder` for that single injection and never touches the injection point again. From then on the "prototype" behaves like a singleton with mutable state: every request thread appends to the same `ArrayList`, which explains both symptoms (foreign lines from concurrent requests, growth because the list is never reset) and adds a data race on the list itself.\n\nTo get a new instance per use, the singleton must ask the container at the time of use:\n\n- `ObjectProvider<StatementBuilder>` (or `jakarta.inject.Provider`) and `getObject()` per call;\n- a `@Lookup` method, which Spring overrides to return a fresh bean;\n- or, when the object needs no container services at all, plain `new StatementBuilder()` inside the method.\n\nA scoped proxy is the right tool for request and session scopes, where "the current instance" is well defined for a whole request. For prototype scope it resolves a new target on every call, which is almost never what a stateful helper needs.',
    productionImplications:
      'This defect passes every single-threaded test and shows up as cross-customer data leakage under load, which makes it a privacy incident and not only a bug. Treat any mutable field in a singleton as shared state: either remove it, confine it to the method, or obtain it per call. Remember too that Spring does not run destruction callbacks (`@PreDestroy`) for prototype beans; whoever obtains one owns its clean-up. A quick review heuristic: a prototype bean injected directly into a constructor of a singleton is nearly always a mistake.',
    misconceptions: [
      {
        claim: 'Prototype scope gives a new instance every time the bean is used.',
        correction:
          'It gives a new instance every time the container is asked for the bean: once per injection point or per `getBean`/`getObject` call. An injected reference is not refreshed.',
      },
      {
        claim: 'A singleton bean is thread-safe because there is only one of it.',
        correction:
          'Being the only instance means every request thread shares it. It is safe only if it holds no mutable state or protects that state.',
      },
    ],
    modelAnswer:
      'The builder is prototype-scoped, but it is injected into a singleton, and injection happens once when the singleton is created. So there is exactly one builder for the whole application and every request appends to the same list. That gives both symptoms: lines from other customers and statements that keep growing. I would inject an ObjectProvider and call getObject inside render so each call gets its own builder, or, since this class has no dependencies, simply create it with new. I would not use a scoped proxy here, because for prototype scope it creates a new instance on every method call.',
    followUps: [
      {
        prompt: 'What other ways are there to obtain a fresh prototype instance inside a singleton, and when would you not use Spring for this at all?',
        difficulty: 'intermediate',
        keyPoints: [
          '`@Lookup` method injection: Spring overrides the method in a generated subclass',
          '`ObjectProvider` or `jakarta.inject.Provider`, optionally with constructor arguments via `getObject(args)`',
          'A small factory bean that hides the container from the caller',
          'If the object needs no injection, proxying or lifecycle callbacks, plain `new` is simpler and clearer',
        ],
      },
      {
        prompt: 'Who is responsible for releasing resources held by a prototype bean, and why?',
        difficulty: 'advanced',
        keyPoints: [
          'The container instantiates, configures and hands over a prototype, then keeps no reference to it',
          'Initialisation callbacks run, destruction callbacks such as `@PreDestroy` do not',
          'The code that obtained the instance must close it, for example with try-with-resources',
          'A custom `BeanPostProcessor` can track such beans, but explicit ownership is clearer',
        ],
      },
    ],
    prerequisites: ['Dependency injection', 'Bean scopes', 'Shared mutable state'],
    versions: [{ tech: 'Spring Framework', range: '5.x to 7.x' }],
    references: [
      {
        title: 'Spring Framework reference: Bean Scopes (singleton beans with prototype-bean dependencies, scoped proxies)',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Method Injection',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-method-injection.html',
        kind: 'official',
      },
    ],
    hints: ['How many times does Spring resolve the constructor argument of a singleton?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-container-002',
    tags: ['aop-proxy', 'cglib', 'jdk-dynamic-proxy', 'final-methods', 'method-visibility'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a class-based proxy can and cannot intercept',
    prompt:
      'Assume Spring Boot 3.x with Spring Framework 6.x and default proxy settings unless an option says otherwise. Every call to `PricingService` comes from **another bean in the same package**.\n\nWhich statements are correct? Select all that apply.',
    exhibits: [
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        code: code`
          public interface Pricing {
              Quote quote(Basket basket);
          }

          @Service
          public class PricingService implements Pricing {

              private final RateRepository rates;

              public PricingService(RateRepository rates) {
                  this.rates = rates;
              }

              @Override
              @Cacheable("quotes")
              public Quote quote(Basket basket) { /* ... */ }

              @Transactional
              public final void reprice(long basketId) {
                  rates.findCurrent();
                  /* ... */
              }

              @Transactional
              void expire(long basketId) { /* ... */ }      // package-private
          }
        `,
      },
    ],
    options: [
      {
        id: 'class-proxy',
        text: 'The object other beans receive is an instance of a generated subclass of `PricingService`, although the class implements an interface.',
        rationale:
          'Correct. Spring Boot sets `spring.aop.proxy-target-class=true` by default, so advised beans are proxied by subclassing (CGLIB) whether or not they implement interfaces. Plain Spring Framework without Boot would choose a JDK proxy here.',
      },
      {
        id: 'final-method',
        text: 'A call to `reprice` is not intercepted, and inside it the field `rates` is `null`.',
        rationale:
          'Correct. A subclass cannot override a `final` method, so the call runs directly on the proxy object. That object was instantiated without running the constructor, so its own copy of `rates` was never assigned and the first line throws `NullPointerException`.',
      },
      {
        id: 'jdk-injection',
        text: 'With `spring.aop.proxy-target-class=false`, a bean that declares a constructor parameter of type `PricingService` fails to start.',
        rationale:
          'Correct. A JDK dynamic proxy implements `Pricing` only. It is not a `PricingService`, so injection by the concrete class fails with a "bean is not of required type" error.',
      },
      {
        id: 'package-private',
        text: '`expire` runs without a transaction, because `@Transactional` is only honoured on public methods.',
        rationale:
          'That was the rule up to Spring Framework 5.3. From 6.0, protected and package-visible methods are transactional by default with class-based proxies, provided the call comes in through the proxy, as it does here.',
      },
      {
        id: 'default-constructor',
        text: 'Creating the proxy fails at start-up because `PricingService` has no no-argument constructor.',
        rationale:
          'Since Spring 4.0 the proxy instance is created with Objenesis, which bypasses constructors. A no-argument constructor is not needed.',
      },
      {
        id: 'reference-type',
        text: 'The cache on `quote` applies only to callers that hold the bean as `Pricing`; callers that inject `PricingService` bypass it.',
        rationale:
          'There is one bean and one proxy object. The declared type of the reference a caller uses does not change which object receives the call.',
      },
    ],
    answer: ['class-proxy', 'final-method', 'jdk-injection'],
    explanation:
      'Spring AOP has two ways to build a proxy.\n\n- A **JDK dynamic proxy** implements the bean\'s interfaces and delegates to the target. It can only be used through those interfaces, and only interface methods are advised.\n- A **class-based (CGLIB) proxy** is a generated subclass that overrides methods and delegates to the target. It can be injected by the concrete type, but it can only intercept what a subclass can override: not `final` methods, not `private` or `static` methods, and not a `final` class at all.\n\nSpring Boot defaults to class-based proxies for everything, which is why injection by concrete class "just works" in Boot applications.\n\nThe `final` method case is the dangerous one. The proxy is a second object of (a subclass of) your class. Spring creates it with Objenesis, without calling your constructor, so its inherited fields hold default values. Overridden methods never look at those fields because they delegate to the real target. A `final` method is not overridden, so it executes on the proxy itself with `this.rates == null` and without any advice.\n\nFor visibility, Spring Framework 6.0 relaxed the old "public only" rule for class-based proxies: protected and package-visible methods are now advised. Interface-based proxies still require public interface methods.',
    productionImplications:
      'Symptoms to recognise: a `NullPointerException` on an injected field that "cannot be null" (a `final` method, or a Kotlin class that was not opened), `BeanNotOfRequiredTypeException` after someone turns class proxying off, and annotations that silently do nothing on `private` methods. Java records and `final` classes cannot be proxied by subclassing at all, so they are poor choices for beans that need `@Transactional`, `@Cacheable` or `@Async`. Spring logs the final-method problem only at debug level, so do not expect a warning in production logs. When migrating from Spring 5 to 6, review non-public annotated methods: annotations that used to be ignored now take effect.',
    misconceptions: [
      {
        claim: 'If the bean implements an interface, Spring Boot proxies it through the interface.',
        correction:
          'That is the default of plain Spring Framework. Spring Boot switches the default to class-based proxies; interface proxies are used only if `spring.aop.proxy-target-class=false` is set.',
      },
      {
        claim: 'The proxy and the target are the same object, so fields are always initialised.',
        correction:
          'A class-based proxy is a separate instance whose fields are left at their defaults. It works only because overridden methods delegate to the real target.',
      },
    ],
    modelAnswer:
      'Boot uses class-based proxies by default, so the bean is a generated subclass of PricingService even though there is an interface. A subclass can only intercept what it can override. The final method is therefore not advised, and worse, it runs on the proxy instance itself, which was created without calling the constructor, so the rates field is null and it fails with a null pointer. The package-private method is fine in Spring 6: non-public methods are transactional with class-based proxies as long as the call comes through the proxy. And if someone switches to JDK proxies, the proxy only implements the interface, so injecting the concrete class no longer works.',
    followUps: [
      {
        prompt: 'A team wants to use Java records or final classes as Spring beans with `@Transactional` methods. What happens, and what are the options?',
        difficulty: 'advanced',
        keyPoints: [
          'A final class cannot be subclassed, so class-based proxy creation fails at start-up',
          'Option: implement an interface and switch that bean to interface-based proxying',
          'Option: keep the bean class open and move data into records that are not beans',
          'Option: AspectJ weaving, which modifies the class itself and needs no proxy',
        ],
      },
      {
        prompt: 'How does AspectJ weaving differ from proxy-based AOP, and what does it cost?',
        difficulty: 'expert',
        keyPoints: [
          'Advice is woven into the bytecode of the class, so self-invocation, private and final methods are all advised',
          'There is no second object: `this` is the advised instance',
          'Needs compile-time weaving in the build or a load-time weaving agent, which complicates builds, start-up and debugging',
          'Behaviour then differs from what most Spring developers expect, which is a maintenance cost of its own',
        ],
      },
    ],
    prerequisites: ['Spring AOP proxies', 'Java inheritance and final', 'Dependency injection by type'],
    versions: [
      { tech: 'Spring Framework', range: '6.x', note: 'Non-public methods are advised with class-based proxies from 6.0.' },
      { tech: 'Spring Boot', range: '2.0+', note: 'spring.aop.proxy-target-class defaults to true.' },
    ],
    references: [
      {
        title: 'Spring Framework reference: Proxying Mechanisms',
        url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Using @Transactional (method visibility in proxy mode)',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html',
        kind: 'official',
      },
    ],
    hints: ['Think of the proxy as a subclass written by a tool. Which of these methods could that subclass override?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-container-003',
    tags: ['bean-lifecycle', 'post-construct', 'bean-post-processor', 'aop-proxy', 'startup'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Lifecycle of a singleton bean that gets a transactional proxy',
    prompt:
      '`CatalogService` is a singleton `@Service` with one constructor, one `@Autowired` setter, a `@PostConstruct` method, an `afterPropertiesSet()` implementation and a `@Transactional` business method. There are no circular dependencies.\n\nPut the events in the order in which they happen during application start-up.',
    items: [
      { id: 'constructor', text: 'The constructor runs, with its arguments resolved from the container.' },
      { id: 'setter', text: 'The `@Autowired` setter is called.' },
      { id: 'post-construct', text: 'The `@PostConstruct` method runs.' },
      { id: 'after-properties', text: '`InitializingBean.afterPropertiesSet()` runs.' },
      { id: 'proxy', text: 'The auto-proxy creator, a `BeanPostProcessor`, wraps the bean in its transactional proxy.' },
      { id: 'runner', text: '`ApplicationRunner` beans are invoked.' },
    ],
    order: ['constructor', 'setter', 'post-construct', 'after-properties', 'proxy', 'runner'],
    explanation:
      'For each singleton the container goes through the same phases:\n\n1. **Instantiate.** The constructor runs; constructor arguments are created first if necessary.\n2. **Populate.** Field and setter injection.\n3. **Initialise.** `BeanPostProcessor.postProcessBeforeInitialization` runs first, and that is where `@PostConstruct` methods are invoked. Then `afterPropertiesSet()`, then a custom init method if one is configured.\n4. **Post-process after initialisation.** `postProcessAfterInitialization` runs, and this is where the auto-proxy creator replaces the bean with a proxy if any advice applies.\n5. Only after **all** singletons are ready does the context finish refreshing; Spring Boot then calls `ApplicationRunner` and `CommandLineRunner` beans.\n\nThe consequence that matters: initialisation callbacks run on the **raw** bean. The proxy does not exist yet, so `@Transactional`, `@Cacheable` or `@Async` on a method called from `@PostConstruct` have no effect. The reference documentation says so explicitly: the init callback is called on the raw bean reference, before interceptors are applied.',
    productionImplications:
      'Start-up code that loads reference data or warms a cache inside `@PostConstruct` runs without a transaction, even when it calls a `@Transactional` method of the same bean. With JPA that typically ends in `LazyInitializationException` or in each repository call committing separately. Put such work in an `ApplicationRunner` or an `ApplicationReadyEvent` listener that calls another bean, or use `TransactionTemplate`. Slow work in init callbacks also delays readiness for the whole application, because singletons are created one after another on the main thread.',
    misconceptions: [
      {
        claim: '`@PostConstruct` runs when the bean is completely ready, proxy included.',
        correction:
          'It runs once dependencies are injected, on the raw object. Proxies are applied afterwards, so annotation-driven behaviour of the bean itself is not active yet.',
      },
      {
        claim: 'When `@PostConstruct` runs, the whole application context is available.',
        correction:
          'The bean\'s own dependencies are ready, but other singletons may not exist yet and the context has not finished refreshing. Work that needs the whole application belongs in a runner or a ready-event listener.',
      },
    ],
    modelAnswer:
      'Construction first, with constructor arguments resolved. Then setter and field injection. Then initialisation: post-construct methods, which are invoked by a bean post-processor before initialisation, then afterPropertiesSet. After initialisation the post-processors run again, and that is where the auto-proxy creator wraps the bean in its transactional proxy. Application runners come last, once every singleton exists and the context has refreshed. The practical point is that post-construct runs on the raw bean, so transactional or caching annotations on the same bean do nothing at that stage.',
    followUps: [
      {
        prompt: 'Where would you put start-up logic that must run inside a transaction?',
        difficulty: 'intermediate',
        keyPoints: [
          'In an `ApplicationRunner` or an `ApplicationReadyEvent` listener that calls a `@Transactional` method on another bean',
          'Or use `TransactionTemplate` explicitly',
          '`SmartInitializingSingleton` runs after all singletons are created, if the logic must stay in the container phase',
          'Consider readiness: the application should not receive traffic before this work has finished',
        ],
      },
      {
        prompt: 'How does a circular dependency between two proxied singletons change this sequence, and why does Spring Boot reject circular references by default?',
        difficulty: 'expert',
        keyPoints: [
          'With setter or field injection Spring can expose an early reference to a bean that is still being created',
          'For a bean that needs advice, the proxy is then created early through `getEarlyBeanReference` instead of after initialisation',
          'If a later post-processor wraps the bean differently, the early reference and the final bean diverge and start-up fails',
          'Constructor injection cycles cannot be resolved at all; Boot 2.6 and later sets `spring.main.allow-circular-references=false` because cycles usually signal a design problem',
        ],
      },
    ],
    prerequisites: ['Dependency injection', 'Spring AOP proxies'],
    versions: [{ tech: 'Spring Framework', range: '5.x to 7.x' }, { tech: 'Spring Boot', range: '3.x and 4.x', note: 'ApplicationRunner is a Spring Boot concept.' }],
    references: [
      {
        title: 'Spring Framework reference: Customizing the Nature of a Bean (lifecycle callbacks)',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Container Extension Points (BeanPostProcessor)',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html',
        kind: 'official',
      },
    ],
    hints: ['Does the proxy wrap a bean that is still being initialised, or a finished one?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
