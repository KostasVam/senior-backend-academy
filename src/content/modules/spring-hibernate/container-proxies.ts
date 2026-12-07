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
        text: 'With `spring.aop.proxy-target-class=false`, a bean that injects `PricingService` by its concrete type fails to start.',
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
        text: 'Creating the proxy fails at start-up because the generated subclass must call a no-argument constructor, and `PricingService` has none.',
        rationale:
          'Since Spring 4.0 the proxy instance is created with Objenesis, which bypasses constructors. A no-argument constructor is not needed.',
      },
      {
        id: 'reference-type',
        text: 'The cache on `quote` applies only to callers that hold the bean as `Pricing`, because the advice is attached to the interface method; callers that inject `PricingService` bypass it.',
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
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06', fingerprint: '2f00464aa419aa98', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Spring Framework reference, proxying mechanisms (JDK and CGLIB proxies, Objenesis).' },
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
  {
    id: 'spring-container-004',
    tags: ['dependency-injection', 'qualifier', 'primary', 'autowiring'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Two gateway beans of the same type and one constructor',
    prompt:
      'The application context contains exactly the two `PaymentGateway` beans declared below and no other bean of that type. The code is compiled without the `-parameters` flag.\n\nWhich beans does Spring inject into the two constructor parameters of `RefundService`?',
    exhibits: [
      {
        id: 'config',
        kind: 'code',
        language: 'java',
        code: code`
          @Configuration
          public class GatewayConfig {

              @Bean
              @Primary
              PaymentGateway cardGateway() { return new CardGateway(); }

              @Bean
              PaymentGateway legacyGateway() { return new LegacyGateway(); }
          }

          @Service
          public class RefundService {

              public RefundService(@Qualifier("legacyGateway") PaymentGateway oldRefunds,
                                   PaymentGateway newRefunds) {
                  // ...
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'legacy-card',
        text: '`oldRefunds` gets `legacyGateway`, `newRefunds` gets `cardGateway`.',
        rationale:
          'Correct. The qualifier narrows the candidates for the first parameter to the bean named `legacyGateway`. The second parameter has two candidates, and `@Primary` decides between them.',
      },
      {
        id: 'card-card',
        text: 'Both parameters get `cardGateway`, because `@Primary` takes precedence over a qualifier.',
        rationale:
          '`@Primary` only breaks a tie between candidates that remain after qualifiers are applied. For the first parameter only `legacyGateway` remains, so there is nothing for `@Primary` to decide.',
      },
      {
        id: 'fail-second',
        text: 'Start-up fails with `NoUniqueBeanDefinitionException` for `newRefunds`, because it has no qualifier.',
        rationale:
          'That would happen without `@Primary`. With one primary candidate among the two, Spring resolves the ambiguity in its favour.',
      },
      {
        id: 'fail-conflict',
        text: 'Start-up fails because the qualified parameter asks for a bean that is not the primary one.',
        rationale:
          'Asking for a non-primary bean by qualifier is the normal way to select an alternative. Primary status is a default, not an exclusivity rule.',
      },
    ],
    answer: 'legacy-card',
    explanation:
      'When several beans match an injection point by type, Spring narrows the candidates in steps:\n\n1. **Qualifiers.** `@Qualifier("legacyGateway")` keeps only beans whose qualifier value or bean name matches. For a `@Bean` method the bean name is the method name, so exactly one candidate remains for `oldRefunds`.\n2. **Primary.** If several candidates are still left, a single `@Primary` bean among them wins. That is how `newRefunds` gets `cardGateway`.\n3. **Fallback by name.** If there is still no single winner, Spring tries to match the parameter or field name against bean names. That needs parameter names at run time (the `-parameters` compiler flag for constructor and method parameters), which is why the prompt rules it out; here it would not matter anyway, because neither name matches a bean.\n\nIf no step produces a single candidate, start-up fails with `NoUniqueBeanDefinitionException`.',
    productionImplications:
      'Adding a second bean of a widely injected type (a second `DataSource`, `ObjectMapper` or HTTP client) breaks every unqualified injection point at once, or, worse, silently changes which instance they get if someone adds `@Primary` to the new bean. Mark the default explicitly, qualify the special cases, and prefer custom qualifier annotations (for example `@Legacy`) over string names, which break silently on renames. Relying on parameter names as an implicit qualifier is fragile because it depends on a compiler flag.',
    misconceptions: [
      {
        claim: '`@Primary` means that bean is injected everywhere its type is requested.',
        correction:
          'It is a tie-breaker among candidates. An explicit qualifier at the injection point removes the primary bean from the candidates if it does not match.',
      },
      {
        claim: 'Two beans of the same type always cause a start-up failure unless every injection point is qualified.',
        correction:
          'Unqualified injection points are resolved by `@Primary`, and as a last resort by matching the parameter or field name against bean names.',
      },
    ],
    modelAnswer:
      'The first parameter gets the legacy gateway and the second gets the card gateway. Spring first applies qualifiers, and the qualifier on the first parameter leaves exactly one candidate, the bean named after the legacyGateway method. The second parameter still has two candidates, and that is the case primary exists for: it breaks the tie in favour of the card gateway. Only if neither step produced one candidate would Spring try the parameter name, and then fail with a no-unique-bean error.',
    followUps: [
      {
        prompt: 'A library you depend on starts registering its own `ObjectMapper` bean. What can break, and how do you protect against it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Unqualified injection points now see two candidates and fail at start-up, unless one is primary',
          'If the library marks its bean primary, your code silently receives the library\'s configuration',
          'Spring Boot auto-configuration backs off when any bean of that type exists, so your own customisations may stop being applied',
          'Mark the application\'s bean `@Primary` explicitly and add a test that checks which instance is injected',
        ],
      },
    ],
    prerequisites: ['Dependency injection by type', 'Bean names'],
    versions: [{ tech: 'Spring Framework', range: '5.x to 7.x' }],
    references: [
      {
        title: 'Spring Framework reference: Fine-tuning Annotation-based Autowiring with @Primary or @Fallback',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-primary.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Fine-tuning Annotation-based Autowiring with Qualifiers',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-qualifiers.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-container-005',
    tags: ['auto-configuration', 'conditional-on-missing-bean', 'datasource', 'spring-boot'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'An application-defined DataSource next to Boot auto-configuration',
    prompt:
      'A Spring Boot 3 application has `spring-boot-starter-jdbc` on the classpath. It also declares its own `DataSource` bean in a `@Configuration` class that is found by component scanning. Nothing excludes any auto-configuration.\n\n**Statement:** whether Spring Boot also creates its auto-configured HikariCP `DataSource` depends on the order in which configuration classes happen to be processed, so the application\'s bean should be marked `@Primary` to be safe.',
    answer: false,
    explanation:
      'Auto-configuration classes are not processed in an arbitrary order relative to application configuration. Spring Boot imports them through a deferred import selector, which runs **after** all user-defined configuration classes, including everything found by component scanning, have registered their bean definitions.\n\nThe auto-configured pool is declared with `@ConditionalOnMissingBean` for `DataSource`. When that condition is evaluated, the application\'s `DataSource` definition is already registered, so the condition fails and Boot creates no second pool. There is exactly one `DataSource` bean and no ambiguity to resolve, so `@Primary` adds nothing.\n\nThis guarantee is the reason the Spring Boot documentation recommends `@ConditionalOnBean` and `@ConditionalOnMissingBean` only on auto-configuration classes. In ordinary configuration classes these conditions see only what has been registered so far, and *then* the outcome can depend on processing order.',
    productionImplications:
      'Backing off is all or nothing for that bean: once you define your own `DataSource`, the `spring.datasource.hikari.*` properties no longer configure it unless you bind them yourself, for example with `@ConfigurationProperties("spring.datasource.hikari")` on the bean method. Teams often discover this when pool settings in configuration seem to be ignored. To see which auto-configurations applied or backed off and why, start with `--debug` or look at the conditions endpoint of Actuator.',
    misconceptions: [
      {
        claim: 'Auto-configuration and user configuration compete, so the winner depends on scanning order.',
        correction:
          'Auto-configurations are processed after user configuration by design, and their conditions are written to back off when the user has defined the bean.',
      },
      {
        claim: '`@ConditionalOnMissingBean` is safe to use in any configuration class.',
        correction:
          'It evaluates against the bean definitions registered so far. It is reliable in auto-configuration classes, which load last, and order-dependent elsewhere.',
      },
    ],
    modelAnswer:
      'False. Boot processes auto-configuration classes after all the application\'s own configuration has been registered; they are imported through a deferred import selector. The auto-configured pool is conditional on there being no DataSource bean, so by the time that condition is checked my bean is already there and Boot backs off. There is only one DataSource, so primary is unnecessary. What I do have to remember is that backing off means the spring.datasource.hikari properties are no longer applied to my bean unless I bind them myself.',
    followUps: [
      {
        prompt: 'After defining its own `DataSource`, a team finds that `spring.datasource.hikari.maximum-pool-size` has no effect. Why, and what are the options?',
        difficulty: 'intermediate',
        keyPoints: [
          'The property is bound by the auto-configuration that backed off',
          'Bind the properties onto the custom bean with `@ConfigurationProperties` on the `@Bean` method',
          'Or use `DataSourceBuilder` with the auto-configured `DataSourceProperties` bean',
          'Verify the effective settings through HikariCP\'s pool MXBean or metrics, not the configuration file',
        ],
      },
    ],
    prerequisites: ['Spring Boot auto-configuration', 'Conditional beans'],
    versions: [{ tech: 'Spring Boot', range: '3.x and 4.x' }],
    references: [
      {
        title: 'Spring Boot reference: Creating Your Own Auto-configuration (condition annotations and ordering)',
        url: 'https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html',
        kind: 'official',
      },
      {
        title: 'Spring Boot reference: Auto-configuration (gradual replacement)',
        url: 'https://docs.spring.io/spring-boot/reference/using/auto-configuration.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-container-006',
    tags: ['jdk-dynamic-proxy', 'self-invocation', 'aop-proxy', 'interface-proxy'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Counting the calls a dynamic proxy intercepts',
    prompt:
      'The program builds a JDK dynamic proxy by hand, the same mechanism Spring AOP uses for interface-based proxies. It records the name of every method call that reaches the invocation handler.\n\nWhat does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.lang.reflect.Proxy;
          import java.util.ArrayList;
          import java.util.List;

          public class ProxyDemo {
              interface Greeter {
                  String greet(String name);
                  String greetAll(List<String> names);
              }

              static class SimpleGreeter implements Greeter {
                  public String greet(String name) {
                      return "Hello " + name;
                  }

                  public String greetAll(List<String> names) {
                      StringBuilder sb = new StringBuilder();
                      for (String n : names) sb.append(greet(n)).append(' ');
                      return sb.toString().trim();
                  }
              }

              public static void main(String[] args) {
                  List<String> intercepted = new ArrayList<>();
                  Greeter target = new SimpleGreeter();
                  Greeter proxy = (Greeter) Proxy.newProxyInstance(
                          Greeter.class.getClassLoader(),
                          new Class<?>[] { Greeter.class },
                          (p, method, methodArgs) -> {
                              intercepted.add(method.getName());
                              return method.invoke(target, methodArgs);
                          });

                  proxy.greetAll(List.of("Ann", "Bob"));
                  proxy.greet("Cy");
                  System.out.println(intercepted);
                  System.out.println(proxy instanceof Greeter);
                  System.out.println(proxy instanceof SimpleGreeter);
              }
          }
        `,
        expectedOutput: '[greetAll, greet]\ntrue\nfalse',
      },
    ],
    options: [
      {
        id: 'two-calls',
        text: '`[greetAll, greet]`, then `true`, then `false`',
        rationale:
          'Correct. Only the two calls made on `proxy` pass through the handler. The two `greet` calls inside `greetAll` run on the target via `this`. The proxy class implements `Greeter` but is not a subclass of `SimpleGreeter`.',
      },
      {
        id: 'four-calls',
        text: '`[greetAll, greet, greet, greet]`, then `true`, then `false`',
        rationale:
          'This assumes the internal calls to `greet` are routed through the proxy. Inside `greetAll`, `greet(n)` means `this.greet(n)`, and `this` is the target object, which knows nothing about the proxy.',
      },
      {
        id: 'subclass',
        text: '`[greetAll, greet]`, then `true`, then `true`',
        rationale:
          'A JDK dynamic proxy is a generated class that extends `java.lang.reflect.Proxy` and implements the listed interfaces. It is unrelated to the target class, so `instanceof SimpleGreeter` is false.',
      },
      {
        id: 'four-subclass',
        text: '`[greetAll, greet, greet, greet]`, then `true`, then `true`',
        rationale:
          'Both parts are wrong: self-calls on the target bypass the handler, and the proxy is not a `SimpleGreeter`.',
      },
    ],
    answer: 'two-calls',
    explanation:
      'A dynamic proxy is a **separate object** that implements the interface and forwards each call to an invocation handler. The handler decides what to do; here it logs the method name and calls the same method on the target.\n\n- `proxy.greetAll(...)` enters the handler (logged), which calls `target.greetAll(...)`. From then on execution is inside the target. Its two calls to `greet` are calls on `this`, the target, and never touch the proxy.\n- `proxy.greet("Cy")` enters the handler (logged).\n\nSo two names are recorded. This is exactly why Spring\'s `@Transactional`, `@Cacheable` or `@Async` on a method have no effect when the method is called from another method of the same bean.\n\nThe proxy class is generated at run time as a subclass of `java.lang.reflect.Proxy` that implements `Greeter`. It is therefore an instance of the interface but not of `SimpleGreeter`. In Spring this is why a JDK-proxied bean cannot be injected by its concrete class, and why Spring Boot defaults to class-based (CGLIB) proxies.',
    productionImplications:
      'The self-invocation limit applies to both JDK and CGLIB proxies, so switching proxy type does not fix it; moving the method to another bean, or AspectJ weaving, does. The `instanceof` result matters whenever code or configuration refers to the concrete class: injection by class, `getBean(SimpleGreeter.class)`, or casting a bean. Tooling that inspects `bean.getClass()` sees a generated proxy class; use `AopUtils.getTargetClass` or `AopProxyUtils.ultimateTargetClass` when the real class is needed.',
    misconceptions: [
      {
        claim: 'Every call to an advised method is intercepted, wherever it comes from.',
        correction:
          'Only calls made through the proxy reference are intercepted. Calls from inside the target object go straight to the target.',
      },
      {
        claim: 'A JDK proxy is a subclass of the class it wraps.',
        correction:
          'It extends `java.lang.reflect.Proxy` and implements the interfaces. Subclassing the target is what CGLIB proxies do.',
      },
    ],
    modelAnswer:
      'It prints greetAll and greet, then true, then false. The proxy forwards to the target, and once execution is inside the target, the calls to greet inside greetAll go to this, the target itself, so the handler never sees them. That is the self-invocation problem with Spring\'s transactional or caching annotations. And a JDK proxy only implements the interface; it extends java.lang.reflect.Proxy, so it is not an instance of the concrete class, which is why you cannot inject a JDK-proxied bean by its class.',
    followUps: [
      {
        prompt: 'Would a CGLIB proxy, which subclasses `SimpleGreeter`, intercept the internal `greet` calls? Explain why or why not.',
        difficulty: 'intermediate',
        keyPoints: [
          'No: Spring\'s CGLIB proxy is still a separate object that delegates to a separate target instance',
          'Inside the target, `this` is the target, not the proxy, so internal calls bypass the advice',
          'The answer would differ only if the proxied instance itself executed the method body, which Spring\'s delegation model avoids',
          'AspectJ weaving changes the class bytecode and does intercept self-calls',
        ],
      },
      {
        prompt: 'What are the legitimate ways to make an internal call go through the advice, and which would you accept in a code review?',
        difficulty: 'advanced',
        keyPoints: [
          'Move the advised method into another bean and inject it: clearest and testable',
          'Use programmatic APIs such as `TransactionTemplate` instead of an annotation',
          'Self-injection (`@Lazy` self reference or `ObjectProvider`) works but hides the intent',
          '`AopContext.currentProxy()` needs `exposeProxy = true` and couples code to Spring AOP',
          'AspectJ weaving removes the limitation at a build and operational cost',
        ],
      },
    ],
    prerequisites: ['Java interfaces and reflection', 'Spring AOP proxies'],
    versions: [{ tech: 'Java', range: '17+', note: 'java.lang.reflect.Proxy behaviour is unchanged across these versions.' }],
    references: [
      {
        title: 'Java SE 17 API: java.lang.reflect.Proxy',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/reflect/Proxy.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Proxying Mechanisms (understanding AOP proxies, self-invocation)',
        url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html',
        kind: 'official',
      },
    ],
    hints: ['Inside `greetAll`, which object does `greet(n)` get called on?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'spring-container-007',
    tags: ['auto-configuration', 'starter', 'conditional-on-missing-bean', 'spring-boot'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Writing the auto-configuration of an internal starter',
    prompt:
      'A platform team ships an internal Spring Boot 3 starter that provides an `AuditClient`. Requirements:\n\n- Spring Boot must pick the configuration up automatically when the starter jar is on the classpath, without the application scanning the starter\'s packages.\n- An application must be able to replace the client simply by declaring its own `AuditClient` bean.\n\nComplete the code.',
    template: {
      language: 'java',
      code: code`
        package com.example.audit.autoconfigure;

        {{class-annotation}}
        @ConditionalOnClass(AuditClient.class)
        @EnableConfigurationProperties(AuditProperties.class)
        public class AuditAutoConfiguration {

            @Bean
            {{bean-condition}}
            AuditClient auditClient(AuditProperties properties) {
                return new AuditClient(properties.endpoint());
            }
        }

        // The starter jar lists the class name above, one per line, in the file
        // src/main/resources/{{registration}}
      `,
    },
    blanks: [
      {
        id: 'class-annotation',
        options: [
          {
            id: 'auto',
            text: '`@AutoConfiguration`',
            rationale:
              'Correct. It marks the class as an auto-configuration (it is meta-annotated with `@Configuration`, with bean-method proxying switched off) and supports `before` and `after` ordering attributes.',
          },
          {
            id: 'config-scan',
            text: '`@Configuration @ComponentScan("com.example.audit")`',
            rationale:
              'Component scanning from a library pulls in whatever lives in those packages and makes the configuration an ordinary user configuration, processed before auto-configurations. The Boot documentation says auto-configurations must not enable component scanning.',
          },
          {
            id: 'sba',
            text: '`@SpringBootApplication`',
            rationale:
              'That annotation is for the application\'s main class. In a library it would trigger component scanning and enable auto-configuration a second time.',
          },
          {
            id: 'component',
            text: '`@Component`',
            rationale:
              'A component is only found if the application scans this package, which the requirements exclude. Its `@Bean` methods would also run in lite mode.',
          },
        ],
        answer: 'auto',
      },
      {
        id: 'bean-condition',
        options: [
          {
            id: 'missing',
            text: '`@ConditionalOnMissingBean`',
            rationale:
              'Correct. Without attributes it checks for a bean of the method\'s return type. Because auto-configurations are processed after user configuration, an application-defined `AuditClient` is already registered and this bean backs off.',
          },
          {
            id: 'on-bean',
            text: '`@ConditionalOnBean(AuditClient.class)`',
            rationale:
              'This is the inverse: the bean would be created only when an `AuditClient` already exists, so by default no client is created at all.',
          },
          {
            id: 'primary',
            text: '`@Primary`',
            rationale:
              'The starter\'s bean would be created anyway and would win every unqualified injection over the application\'s own client, the opposite of what is required.',
          },
          {
            id: 'property',
            text: '`@ConditionalOnProperty("audit.enabled")`',
            rationale:
              'A switch property can be useful, but it does not let an application replace the client by declaring a bean: with the property set, both beans would exist.',
          },
        ],
        answer: 'missing',
      },
      {
        id: 'registration',
        options: [
          {
            id: 'imports',
            text: '`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`',
            rationale: 'Correct. Since Spring Boot 2.7 auto-configurations are registered in this file; it is the only mechanism in Boot 3.',
          },
          {
            id: 'factories',
            text: '`META-INF/spring.factories`',
            rationale:
              'This was the mechanism up to Spring Boot 2.x. Spring Boot 3.0 no longer reads auto-configuration classes from `spring.factories`, so the class would silently never load.',
          },
          {
            id: 'services',
            text: '`META-INF/services/org.springframework.boot.autoconfigure.AutoConfiguration`',
            rationale: 'That is the format of Java\'s `ServiceLoader`, which Spring Boot does not use to discover auto-configurations.',
          },
          {
            id: 'app-props',
            text: '`application.properties`',
            rationale: 'A library should not ship `application.properties`; it would clash with the application\'s own file and it cannot register configuration classes.',
          },
        ],
        answer: 'imports',
      },
    ],
    explanation:
      'An auto-configuration is a configuration class that Spring Boot loads **because a library names it**, not because the application scans for it. Three parts make that work:\n\n1. **`@AutoConfiguration`** marks the class. It is a `@Configuration` with `proxyBeanMethods = false` and ordering attributes (`before`, `after`).\n2. **Registration** in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, one fully qualified class name per line. Boot reads this file from every jar on the classpath. Spring Boot 2.7 introduced it and Boot 3.0 removed support for the old `spring.factories` key.\n3. **Conditions.** `@ConditionalOnClass` keeps the configuration inert when the client library is absent. `@ConditionalOnMissingBean` lets the application take over by declaring its own bean.\n\nThe back-off works reliably only because auto-configurations are processed after all user-defined bean definitions are registered. That is also why auto-configuration packages must never be the target of component scanning: a scanned class becomes ordinary user configuration and loses that ordering.',
    productionImplications:
      'The most common failure when migrating an internal starter to Boot 3 is leaving the registration in `spring.factories`: nothing fails, the beans simply are not there, and applications break in confusing ways. Test starters with `ApplicationContextRunner`: one test with no user configuration (bean present), one with a user-defined bean (starter backs off), one without the optional class on the classpath (`FilteredClassLoader`). Put the auto-configuration in its own package that applications are unlikely to scan.',
    misconceptions: [
      {
        claim: 'A starter works by being component-scanned from the application\'s main class.',
        correction:
          'Starters register auto-configuration classes by name in the imports file. Scanning a library\'s packages is discouraged because it breaks ordering and pulls in unintended beans.',
      },
      {
        claim: 'Auto-configuration entries in `spring.factories` still work in Spring Boot 3.',
        correction:
          'Boot 3.0 removed that support. Only the `AutoConfiguration.imports` file is read for auto-configurations.',
      },
    ],
    modelAnswer:
      'The class gets the AutoConfiguration annotation, and the starter lists it in the AutoConfiguration.imports file under META-INF/spring, which is the only registration Boot 3 reads; spring.factories no longer works for this. The bean method gets ConditionalOnMissingBean, so if the application declares its own AuditClient the starter backs off. That is reliable because auto-configurations are processed after all user configuration. I would test the three cases with ApplicationContextRunner: no user bean, a user bean, and the client class missing from the classpath.',
    followUps: [
      {
        prompt: 'Your starter\'s auto-configuration must run after Boot\'s `DataSource` auto-configuration because it needs the `DataSource`. How do you express that, and what goes wrong if you use `@ConditionalOnBean(DataSource.class)` without it?',
        difficulty: 'advanced',
        keyPoints: [
          'Declare ordering with `@AutoConfiguration(after = DataSourceAutoConfiguration.class)`',
          'Conditions are evaluated against the bean definitions registered so far',
          'Without ordering, the condition may be evaluated before the DataSource definition exists, and the bean is silently skipped',
          'Verify with the condition evaluation report (`--debug` or the Actuator conditions endpoint)',
        ],
      },
    ],
    prerequisites: ['Spring Boot auto-configuration', 'Conditional beans', 'Configuration properties'],
    versions: [
      { tech: 'Spring Boot', range: '3.x and 4.x', note: 'Registration only through AutoConfiguration.imports; the spring.factories key was removed in 3.0.' },
    ],
    references: [
      {
        title: 'Spring Boot reference: Creating Your Own Auto-configuration',
        url: 'https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html',
        kind: 'official',
      },
      {
        title: 'Spring Boot 3.0 Migration Guide (auto-configuration registration)',
        url: 'https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-container-008',
    tags: ['configuration-classes', 'proxy-bean-methods', 'lite-mode', 'bean-lifecycle'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Inter-bean method calls in a configuration class',
    prompt:
      '`ConnectionPool` opens up to 50 sockets to a partner and releases them in `close()`. The configuration below is the only place that creates pools.\n\nAfter the application context has started, how many `ConnectionPool` instances exist, and how many of them does Spring close on shutdown?',
    exhibits: [
      {
        id: 'config',
        kind: 'code',
        language: 'java',
        code: code`
          @Configuration(proxyBeanMethods = false)
          public class PartnerClientsConfig {

              @Bean(destroyMethod = "close")
              ConnectionPool partnerPool() {
                  return new ConnectionPool(50);
              }

              @Bean
              QuotesClient quotesClient() {
                  return new QuotesClient(partnerPool());
              }

              @Bean
              BookingClient bookingClient() {
                  return new BookingClient(partnerPool());
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'one-one',
        text: 'One instance, closed on shutdown.',
        rationale:
          'That is the behaviour with the default `proxyBeanMethods = true`, where the configuration class is a CGLIB subclass that routes `partnerPool()` calls to the container. Here that interception is switched off.',
      },
      {
        id: 'three-three',
        text: 'Three instances, all closed on shutdown.',
        rationale:
          'Only the instance returned when the container itself invoked `partnerPool()` is a bean. The other two are plain objects created by ordinary Java calls; the container has no reference to them and runs no destroy method for them.',
      },
      {
        id: 'three-one',
        text: 'Three instances, of which only one is closed on shutdown.',
        rationale:
          'Correct. The container calls `partnerPool()` once to create the bean. Each of the two client methods calls `partnerPool()` as a plain Java method, creating two more pools that are invisible to the container and are never closed.',
      },
      {
        id: 'fail',
        text: 'Start-up fails, because `@Bean` methods cannot call each other when `proxyBeanMethods` is false.',
        rationale:
          'Nothing detects or forbids the call. It compiles and runs as an ordinary method call, which is precisely why the mistake goes unnoticed.',
      },
    ],
    answer: 'three-one',
    explanation:
      'In a `@Configuration` class with the default `proxyBeanMethods = true` ("full" mode), Spring generates a CGLIB subclass of the configuration class. Calls from one `@Bean` method to another are intercepted and answered from the container, so `partnerPool()` returns the singleton bean every time.\n\nWith `proxyBeanMethods = false` ("lite" mode, also what you get for `@Bean` methods declared in a `@Component`), there is no subclass. `partnerPool()` is a plain Java method:\n\n- the container invokes it once to create the `partnerPool` bean, which is registered with its destroy method;\n- `quotesClient()` and `bookingClient()` each invoke it again and receive brand-new pools.\n\nThe result is three pools and up to 150 sockets. Only the registered bean is closed on shutdown; the other two leak.\n\nThe correct way to express the dependency in lite mode, and good style in full mode too, is a method parameter: `QuotesClient quotesClient(ConnectionPool partnerPool)`. The container then injects the bean. Spring Boot\'s own auto-configurations use `proxyBeanMethods = false` for faster start-up and native-image friendliness, and follow this parameter style.',
    productionImplications:
      'The symptoms are indirect: more connections to the partner than the configured pool size, resource warnings or file-descriptor growth, metrics for one pool while traffic flows through others, and tests that pass because nothing checks identity. Review `@Bean` methods for calls to other `@Bean` methods whenever `proxyBeanMethods = false` is used or `@Bean` methods live in a `@Component`. Prefer parameter injection everywhere so that switching the mode cannot change behaviour.',
    misconceptions: [
      {
        claim: 'A `@Bean` method always returns the singleton, however it is called.',
        correction:
          'Only in full mode, where a CGLIB subclass intercepts the call. In lite mode a direct call is an ordinary method invocation that creates a new object.',
      },
      {
        claim: 'Spring tracks and closes every object created inside a configuration class.',
        correction:
          'Spring manages only the objects it registered as beans. Objects created by direct calls are outside the container\'s lifecycle.',
      },
    ],
    modelAnswer:
      'Three pools, and only one is closed. With proxyBeanMethods false there is no CGLIB subclass of the configuration class, so calling partnerPool from the other bean methods is a plain Java call that builds a new pool each time. The container created one pool as a bean and will close that one; the two clients each got a private pool that the container does not know about. I would inject the pool as a method parameter instead, which works in both modes and is what Boot\'s own auto-configurations do.',
    followUps: [
      {
        prompt: 'Why does Spring Boot use `proxyBeanMethods = false` for its own auto-configurations, and what does it cost?',
        difficulty: 'advanced',
        keyPoints: [
          'No CGLIB subclass has to be generated for each configuration class, which saves start-up time and memory',
          'It suits ahead-of-time processing and GraalVM native images',
          'The cost is that inter-bean calls no longer return beans, so dependencies must be method parameters',
          'Configuration classes can then also be final, since nothing subclasses them',
        ],
      },
    ],
    prerequisites: ['@Configuration and @Bean', 'Bean lifecycle and destroy callbacks', 'CGLIB proxies'],
    versions: [{ tech: 'Spring Framework', range: '5.2 to 7.x', note: 'The proxyBeanMethods attribute exists since 5.2.' }],
    references: [
      {
        title: 'Spring Framework Javadoc: @Configuration (proxyBeanMethods)',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/Configuration.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Basic Concepts: @Bean and @Configuration (full and lite mode)',
        url: 'https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html',
        kind: 'official',
      },
    ],
    hints: ['Without a generated subclass, what is `partnerPool()` when it is called from `quotesClient()`?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-container-009',
    tags: ['auto-configuration', 'starter', 'platform-team', 'spring-boot', 'api-design'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Designing a shared Spring Boot starter for forty services',
    prompt:
      'You lead a platform team. Forty Spring Boot 3 services each copy the same configuration for an outbound HTTP client (timeouts, retries, tracing headers, a correlation-id interceptor) and for metric tags. You propose to replace the copies with an internal starter.\n\nExplain how you would design the starter so that it is safe to adopt, easy to override, and does not become a liability as Spring Boot and the services evolve.',
    rubric: [
      { id: 'mechanism', text: 'Explains the mechanism: an `@AutoConfiguration` class registered in `AutoConfiguration.imports`, not component scanning', weight: 2, level: 'must' },
      { id: 'back-off', text: 'Makes every bean overridable with `@ConditionalOnMissingBean` and guards optional parts with `@ConditionalOnClass` or properties', weight: 3, level: 'must' },
      { id: 'properties', text: 'Exposes settings through a typed `@ConfigurationProperties` class with a clear prefix and safe defaults, rather than hard-coded values', weight: 2, level: 'must' },
      { id: 'customizers', text: 'Prefers customizer beans (or Boot\'s existing customizer hooks) so services can adjust one aspect without replacing the whole bean', weight: 2, level: 'senior' },
      { id: 'testing', text: 'Tests the conditions with `ApplicationContextRunner`, including override and missing-class cases, and runs the starter against the Boot versions it supports', weight: 2, level: 'senior' },
      { id: 'ordering', text: 'Uses `before`/`after` ordering relative to Boot\'s own auto-configurations where it depends on them', weight: 1, level: 'senior' },
      { id: 'versioning', text: 'Plans versioning and compatibility: semantic versions, a dependency on the Boot BOM rather than pinned transitive versions, deprecation before removal', weight: 2, level: 'staff' },
      { id: 'adoption', text: 'Plans adoption and ownership: pilot services, migration guide, visibility of what the starter configured, a support and contribution model', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Puts `@ComponentScan` in the starter or asks services to scan its packages',
      'Defines beans unconditionally, so a service cannot replace them',
      'Pins versions of Spring or third-party libraries inside the starter, fighting the application\'s Boot BOM',
      'Treats the starter as a place for business logic shared between services',
    ],
    explanation:
      'A good starter behaves like Spring Boot\'s own auto-configurations: present by default, invisible when not applicable, and easy to replace.\n\n**Mechanism.** One or more `@AutoConfiguration` classes, listed in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, in a package nobody scans. Boot processes them after the application\'s own configuration, which is what makes back-off reliable.\n\n**Override points.** Every bean gets `@ConditionalOnMissingBean`, so a service that needs something different declares its own bean. Boot recommends using `@ConditionalOnBean` and `@ConditionalOnMissingBean` only in auto-configuration classes, because those are the ones guaranteed to be evaluated after all user-defined beans. Optional integrations (tracing, a specific HTTP library) are guarded with `@ConditionalOnClass`. Coarse switches use `@ConditionalOnProperty` with a sensible `matchIfMissing`. Finer adjustments use customizer interfaces: the starter builds the client and then applies every `ClientCustomizer` bean in order, so a service can change one timeout without copying the whole configuration.\n\n**Configuration.** A typed `@ConfigurationProperties` record with a dedicated prefix, validation, and defaults that are safe for most services (finite timeouts, bounded retries with backoff). Generate configuration metadata so IDEs complete the properties, and mark renamed properties with deprecation metadata (a reason and a replacement).\n\n**Testing.** `ApplicationContextRunner` tests for each condition: default, user override, property off, optional class missing. A compatibility build against each supported Boot minor version.\n\n**Evolution.** Depend on the Boot BOM and let the application decide versions; do not pin Spring or library versions. Version the starter semantically, deprecate properties with metadata before removing them, and keep business logic out of it. Make what it does visible: the condition evaluation report already shows it, and a startup log line or an Actuator info contribution helps support.\n\n**Adoption.** Pilot with two or three services that have different needs, write a migration guide that maps the old copied settings to properties, and define ownership: who reviews changes, how services request features, and how fast security fixes ship.',
    productionImplications:
      'A starter concentrates risk: a bad default change rolls out to forty services with their next dependency update. Treat starter releases like platform releases, with release notes, a changelog of default changes, and canary adoption. Defaults for timeouts and retries are effectively production configuration for every consumer, so change them deliberately and visibly. Keep the starter small; every extra feature is something every service must upgrade around.',
    misconceptions: [
      {
        claim: 'A shared starter should lock configuration down so services cannot deviate.',
        correction:
          'Unoverridable configuration leads teams to fork or exclude the starter. Good starters provide defaults plus explicit override and customization points.',
      },
      {
        claim: 'Shared code between services belongs in a starter.',
        correction:
          'Starters are for infrastructure wiring. Shared business logic in a starter couples the release cycles of all services to one library.',
      },
    ],
    modelAnswer:
      'I would build it the way Boot builds its own auto-configurations. An AutoConfiguration class registered in the imports file, in a package nobody scans, so Boot processes it after the service\'s own configuration. Every bean is conditional on missing bean, optional parts are conditional on class, and there is a typed properties class with safe defaults: finite timeouts, bounded retries with backoff. For smaller adjustments I would offer customizer beans, so a team can change one timeout without replacing the client.\n\nI would test every condition with ApplicationContextRunner, including the override case and the missing-class case, and build the starter against each Boot version we support. The starter should depend on the Boot BOM and never pin Spring or library versions, so it does not fight the services\' upgrades.\n\nFinally, adoption and ownership: pilot with a few different services, a migration guide that maps the old copied settings to properties, semantic versioning with deprecations before removals, and release notes that call out every default change, because a default in the starter is production configuration for forty services.',
    followUps: [
      {
        prompt: 'A service team reports that after upgrading the starter their HTTP client lost a custom header they had been adding. How did that happen, and how would you design to prevent it?',
        difficulty: 'advanced',
        keyPoints: [
          'They probably replaced or customised the client in a way that the new starter version no longer honours, for example a renamed customizer or a bean that now backs off differently',
          'Or the starter now defines the bean under a different type, so their override no longer matches the condition',
          'Prevent it with documented, stable extension points (customizer interfaces) and tests that pin their behaviour',
          'Announce changes to conditions and bean types as breaking changes in release notes',
        ],
        modelAnswer:
          'Most likely the starter changed an extension point the team relied on: a customizer interface renamed, the bean declared with a different return type so their override no longer matches the missing-bean condition, or the order in which customizers are applied changed. I would treat conditions, bean types and customizer interfaces as public API of the starter: documented, covered by tests that assert an override still wins, and changed only in a major version with release notes. Giving teams a customizer interface instead of asking them to replace whole beans also makes these breaks much rarer.',
      },
      {
        prompt: 'Two years later the starter is used by 120 services and the team that wrote it has moved on. What governance would you have wanted in place from the start?',
        difficulty: 'expert',
        keyPoints: [
          'A named owning team with capacity, not a side project',
          'A contribution model: services can propose changes through reviewed pull requests',
          'A support window: which starter versions get security fixes, aligned with Boot\'s support policy',
          'Usage visibility: which services run which version, to plan deprecations',
          'Criteria for what belongs in the starter and what does not',
        ],
        modelAnswer:
          'I would want ownership to be explicit from day one: a team that has the starter in its charter and its capacity plan, with a clear contribution path so services can propose changes without waiting on that team for everything. I would want a support policy that says which starter versions receive security fixes, tied to the Spring Boot versions we support, and an inventory of which service runs which version so deprecations can be planned instead of discovered. And I would want written criteria for scope, because the usual decay is that the starter accumulates unrelated features and business logic until nobody dares to upgrade it.',
      },
    ],
    prerequisites: ['Spring Boot auto-configuration', 'Conditional beans', 'Library versioning'],
    versions: [{ tech: 'Spring Boot', range: '3.x and 4.x' }],
    references: [
      {
        title: 'Spring Boot reference: Creating Your Own Auto-configuration (custom starters, testing)',
        url: 'https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html',
        kind: 'official',
        locator: 'Locating auto-configuration candidates; Condition annotations; Testing; Creating your own starter',
      },
      {
        title: 'Spring Boot reference: Externalized Configuration (type-safe configuration properties)',
        url: 'https://docs.spring.io/spring-boot/reference/features/external-config.html',
        kind: 'official',
        locator: 'Type-safe Configuration Properties: constructor binding, @DefaultValue',
      },
      {
        title: 'Spring Boot configuration metadata format',
        url: 'https://docs.spring.io/spring-boot/specification/configuration-metadata/format.html',
        kind: 'official',
        locator: 'Property attributes: deprecation; @DeprecatedConfigurationProperty',
      },
    ],
    estimatedSeconds: 420,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references', 'claims', 'versions'],
      limitations: 'Auto-configuration mechanics checked against the Spring Boot reference (4.x). Starter governance, versioning and adoption advice is judgement, read for balance, not verified. Behaviour on Boot 3.x was not separately checked.',
      fingerprint: '0c07646cfeb6c654',
    },
  },
  {
    id: 'spring-container-010',
    tags: ['configuration', 'externalized-configuration', 'profiles', 'environment-variables', 'spring-boot', 'twelve-factor'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'The same property in the jar, in a profile file and in the environment',
    prompt:
      'A Spring Boot 3 application is packaged as a jar. Inside it, `application.yml` sets `server.port: 8080` and `application-prod.yml` sets `server.port: 9090`. The container is started with the environment variable `SERVER_PORT=7070` and the command `java -jar app.jar --spring.profiles.active=prod`. No other configuration source sets the port.\n\nOn which port does the embedded server listen, and why?',
    options: [
      {
        id: 'env-wins',
        text: '7070. The operating system environment variable is a property source that Spring Boot ranks above the packaged configuration files, including the profile-specific one.',
        rationale:
          'Correct. Spring Boot builds its `Environment` from property sources in a defined order in which later sources override earlier ones. Config data files such as `application.yml` and `application-prod.yml` come before OS environment variables, and Boot maps `SERVER_PORT` to `server.port`.',
      },
      {
        id: 'profile-wins',
        text: '9090. A profile-specific file is more specific than everything else, so the active profile always wins.',
        rationale:
          'A profile-specific file overrides the plain `application.yml` (it is considered after it), but it is still a config data file. Environment variables and command line arguments rank above it.',
      },
      {
        id: 'default-wins',
        text: '8080. The value in `application.yml` is the default, and defaults are only replaced by arguments on the command line, not by environment variables.',
        rationale:
          'Environment variables do override values in `application.yml`; Boot includes `SERVER_PORT` through its relaxed mapping of `server.port`. Only some sources, such as command line arguments, rank higher still.',
      },
      {
        id: 'startup-fails',
        text: 'The application fails to start, because the same property is defined in three places and Spring Boot does not choose between sources.',
        rationale:
          'Boot is designed for overriding: defining a property at several levels is the normal way to express defaults, environment overrides and per-deployment settings. The precedence order decides which value is used.',
      },
    ],
    answer: 'env-wins',
    explanation:
      'The **twelve-factor** approach keeps everything that varies between deployments (ports, URLs, credentials, feature switches) outside the build artifact, so the same artifact runs in every environment and only the configuration changes. Spring Boot supports this with **externalized configuration**: the `Environment` is assembled from many property sources in a fixed order, and later sources override earlier ones. From low to high priority the documented order starts with default properties, then `@PropertySource` annotations, then **config data files** (`application.yml` inside the jar, then `application-{profile}.yml` inside the jar, then the same two outside the jar), then random values, then **OS environment variables**, then Java system properties, and further up SPRING_APPLICATION_JSON and **command line arguments**. So `SERVER_PORT=7070` beats both files. A command line `--server.port=6060` would beat the environment variable. A value read at startup is fixed for the life of the process unless the application supports a refresh; changing an environment variable needs a restart.',
    productionImplications:
      'Knowing the order saves hours of "why is my setting ignored". A container platform usually injects configuration as environment variables or mounted files, and those override the file baked into the image, which is the intent: the image stays identical across environments. Treat profile files as defaults for a kind of environment (`dev`, `prod`) rather than as the place for secrets or per-instance values. Keep secrets in a secrets manager, not in the image or in YAML in the repository. Use `/actuator/env` (protected) or startup logs of the active profiles to see where a value came from, and validate bound properties at startup with `@ConfigurationProperties` and `@Validated`, so that a missing value fails the deployment immediately.',
    misconceptions: [
      {
        claim: 'The active profile\'s file overrides every other source.',
        correction: 'It overrides the plain application file only. Environment variables, system properties and command line arguments rank above config data files.',
      },
      {
        claim: 'Changing an environment variable changes the setting of a running application.',
        correction: 'The environment is read when the process starts. A running Spring Boot application keeps its values until it is restarted, unless it uses a refresh mechanism.',
      },
    ],
    modelAnswer:
      'It listens on 7070. Boot resolves a property from an ordered list of sources where later ones override earlier ones. The application.yml and the profile file are config data files, and they sit below OS environment variables, which sit below command line arguments. So SERVER_PORT=7070 beats the profile file\'s 9090 and the default 8080. That order is what makes the same image work in every environment: I keep defaults in the files and override per deployment with environment variables, and secrets come from a secrets manager.',
    followUps: [
      {
        prompt: 'The image contains `application-prod.yml` with the production database password. What is wrong, and what do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'A secret in the artifact is readable by everyone who can pull the image or read the repository, and rotating it needs a rebuild',
          'Inject it at runtime from a secrets manager or an orchestrator secret, as an environment variable or a mounted file',
          'Rotate the exposed password, since it has to be treated as leaked',
        ],
      },
    ],
    prerequisites: ['Spring Boot basics', 'Environment variables'],
    versions: [
      { tech: 'Spring Boot', range: '3.x', note: 'Order of property sources as in the 3.x externalized configuration reference; later sources override earlier ones.' },
    ],
    references: [
      {
        title: 'Spring Boot reference: Externalized Configuration',
        url: 'https://docs.spring.io/spring-boot/reference/features/external-config.html',
        kind: 'official',
      },
      {
        title: 'The Twelve-Factor App: III. Config',
        url: 'https://12factor.net/config',
        kind: 'official',
      },
    ],
    hints: ['Which sources does the Boot reference list later, and so give priority?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'versions'], limitations: 'Precedence checked against the Spring Boot 3.3 Externalized Configuration reference: config data files, then OS environment variables, then system properties, then command line. Not run; Boot 3.0 to 3.2 were not separately checked.', fingerprint: '6eab3ad889f51dfb' },
  },
])
