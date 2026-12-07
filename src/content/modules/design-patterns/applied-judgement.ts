import { code, defineQuestions } from '@/content/define'

export default defineQuestions('design-patterns', 'applied-judgement', [
  {
    id: 'patterns-applied-001',
    tags: ['overengineering', 'yagni', 'strategy', 'factory', 'speculative-generality'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Reviewing a late-fee calculation spread over six types',
    prompt:
      'The product has exactly one late-fee rule: a flat 15.00 on overdue invoices. It has been unchanged for three years, and the product owner confirms that no other rule is planned. The code below is submitted for review.\n\nWhich assessment is accurate?',
    exhibits: [
      {
        id: 'late-fee',
        kind: 'code',
        language: 'java',
        code: code`
          public enum LateFeeType { FLAT }

          public interface LateFeeStrategy {
              BigDecimal feeFor(Invoice invoice);
          }

          public abstract class AbstractLateFeeStrategy implements LateFeeStrategy {
              @Override
              public final BigDecimal feeFor(Invoice invoice) {
                  return invoice.isOverdue() ? compute(invoice) : BigDecimal.ZERO;
              }

              protected abstract BigDecimal compute(Invoice invoice);
          }

          public class FlatLateFeeStrategy extends AbstractLateFeeStrategy {
              @Override
              protected BigDecimal compute(Invoice invoice) {
                  return new BigDecimal("15.00");
              }
          }

          public class LateFeeStrategyFactory {
              public LateFeeStrategy create(LateFeeType type) {
                  switch (type) {
                      case FLAT:
                          return new FlatLateFeeStrategy();
                      default:
                          throw new IllegalArgumentException("Unknown type: " + type);
                  }
              }
          }

          public class LateFeeService {
              private final LateFeeStrategyFactory factory = new LateFeeStrategyFactory();

              public BigDecimal lateFee(Invoice invoice) {
                  return factory.create(LateFeeType.FLAT).feeFor(invoice);
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'no-variation',
        text: 'The five supporting types serve a variation point that has one variant, chosen by a constant; a single method with a conditional would behave identically.',
        rationale:
          'Correct. Strategy, Template Method and a factory each exist to manage variation, and nothing varies here. Replacing them with `return invoice.isOverdue() ? LATE_FEE : BigDecimal.ZERO;` changes no behaviour and no caller.',
      },
      {
        id: 'open-closed',
        text: 'The structure is justified by the open/closed principle: a new fee rule can be added later as a new class, without modifying any of the existing classes.',
        rationale:
          'It cannot. A new rule requires a new enum constant, a new branch in the factory\'s switch and a change to the constant passed in `LateFeeService`. The design pays for extensibility and does not deliver it, and the principle does not ask for abstractions before a need to extend exists.',
      },
      {
        id: 'testability',
        text: 'The interface is needed for unit testing: without `LateFeeStrategy`, `LateFeeService` could not be tested in isolation from the fee rule.',
        rationale:
          'The service creates its own factory, so a test could not substitute a strategy even now. More importantly, the rule is a pure function of the invoice; testing it directly with two invoices is simpler than any mock.',
      },
      {
        id: 'allocation',
        text: 'The main defect is performance: the factory allocates a new strategy object on every call and should cache a single shared instance instead.',
        rationale:
          'One short-lived object per call is negligible, and caching would add more code to a design whose problem is that it already has too much.',
      },
      {
        id: 'more-patterns',
        text: 'The design is incomplete: the factory should be obtained from an abstract factory so that families of fee rules can be swapped per country.',
        rationale:
          'No requirement mentions countries or families of rules. This adds a further layer of speculation on top of the existing one.',
      },
    ],
    answer: 'no-variation',
    explanation:
      'Every pattern in this code answers a question about variation. Strategy: which of several algorithms applies? Template Method: which step differs between subclasses? Factory: which concrete class should be created? Here the answers are "the only one", "none" and "always the same", because there is one rule and it is selected by a hard-coded constant.\n\nThe behaviour of all six types is:\n\n```java\nprivate static final BigDecimal LATE_FEE = new BigDecimal("15.00");\n\npublic BigDecimal lateFee(Invoice invoice) {\n    return invoice.isOverdue() ? LATE_FEE : BigDecimal.ZERO;\n}\n```\n\nThe indirection has costs that are paid today: a reader follows five types to find one number, and each type is a place for a future change to go wrong. Its supposed benefit, easy extension, is not even present: adding a rule means editing the enum, the factory and the service. And when a second rule does arrive, it will show what actually varies (by customer segment? by amount? by date?), which is rarely what was guessed in advance. Extracting a strategy from two concrete cases is a small, safe refactoring.\n\nThis is a judgement that depends on the stated facts. With several rules in production, or a committed roadmap item for per-contract fee rules, a strategy interface would be the proportionate design.',
    productionImplications:
      'Speculative structure is not free in operation. Incidents take longer to diagnose when the path from an endpoint to a number crosses many types, stack traces get deeper, and newcomers copy the structure because it looks like the house style, so it spreads. The opposite risk is real as well: refusing abstraction until a third copy of a conditional exists in five places. A workable review rule is to ask the author which concrete, current requirement each abstraction serves, and to prefer designs that are easy to change over designs that try to predict the change.',
    misconceptions: [
      {
        claim: 'More patterns make code more extensible and therefore better.',
        correction:
          'A pattern adds indirection in exchange for flexibility in one specific dimension. If nothing varies in that dimension, only the indirection is left.',
      },
      {
        claim: 'The open/closed principle means every behaviour should sit behind an interface from the start.',
        correction:
          'It describes a property worth having at points that are known to change. Guessing those points in advance usually produces the wrong abstraction, which is harder to remove than duplication.',
      },
    ],
    modelAnswer:
      'This is overengineered for what the product does. There is one rule, picked by a constant, and five types around it. Strategy, the abstract base class and the factory are all tools for variation, and nothing varies. I would collapse it into one method: if the invoice is overdue return the fee constant, otherwise zero. The usual defence is extensibility, but look at what adding a rule would need here: a new enum value, a new case in the factory and a change in the service, so it is not even closed for modification. And the testing argument does not hold, because the rule is a pure function I can test directly. If a second rule ever arrives I would extract a strategy then, when I can see what really differs. If there were already several rules, I would judge it differently.',
    followUps: [
      {
        prompt: 'What evidence would make you accept a Strategy here after all?',
        difficulty: 'advanced',
        keyPoints: [
          'A second rule that exists or is committed, not merely imaginable',
          'A need to select the rule at run time from data such as contract or country',
          'Different teams or release cadences owning different rules',
          'Even then, start with the simplest selection mechanism and no abstract base class unless steps are truly shared',
        ],
      },
      {
        prompt: 'The author says: "If we do not build it flexibly now, it will be expensive to change later." How do you answer?',
        difficulty: 'advanced',
        keyPoints: [
          'The cost of carrying unused abstraction is certain and paid on every read; the benefit is uncertain',
          'A guess about the axis of change is often wrong, and a wrong abstraction costs more to undo than simple code costs to extend',
          'Cheap later change comes from tests, small units and clear names, which the simple version also has',
          'Distinguish this from decisions that are truly hard to reverse, such as public APIs and data formats, where thinking ahead is justified',
        ],
      },
    ],
    prerequisites: ['Strategy', 'Template Method', 'Factory'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Yagni', url: 'https://martinfowler.com/bliki/Yagni.html', kind: 'article' },
      { title: 'Refactoring, 2nd edition (Fowler)', kind: 'book', locator: 'Chapter 3, Bad Smells in Code: Speculative Generality' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'patterns-applied-002',
    tags: ['repository', 'dao', 'unit-of-work', 'entity-manager', 'jpa', 'code-review'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'A hand-written Unit of Work on top of JPA',
    prompt:
      'You are reviewing a pull request in a Spring Boot 3 service that uses Spring Data JPA with Hibernate. It adds a persistence layer consisting of:\n\n- `GenericDao<T, ID>`: wraps `EntityManager` and offers `save`, `update`, `delete`, `findById` and `findAll` for every entity, including child entities such as `OrderLine`. `update` calls `entityManager.merge(entity)`.\n- `OrderRepository`, `CustomerRepository` and so on: each wraps a `GenericDao` and forwards the same five methods.\n- `UnitOfWork`: services call `registerDirty(entity)` after changing an entity, and `commit()` at the end, which loops over the registered entities and calls `update` on each.\n\nThe author\'s description says: "Introduces the Repository and Unit of Work patterns for a clean architecture."\n\nHow do you review this? Cover what the three patterns are for, what JPA already provides, and what you would ask the author to change.',
    rubric: [
      { id: 'uow-exists', text: 'States that the persistence context behind `EntityManager` already is a Unit of Work: it tracks loaded entities, detects changes and writes them at flush or commit', weight: 3, level: 'must' },
      { id: 'identity-map', text: 'Mentions that the persistence context is also an identity map: one managed instance per row within a transaction', weight: 1, level: 'senior' },
      { id: 'dao-vs-repository', text: 'Distinguishes DAO (persistence-centric CRUD over a table or entity) from Repository (a domain-facing collection of aggregates, one per aggregate root, with intention-revealing queries)', weight: 3, level: 'must' },
      { id: 'harm', text: 'Names concrete harm in the pull request: redundant `merge` calls on managed entities, a second change-tracking mechanism that can disagree with Hibernate, forgotten `registerDirty` calls that are saved anyway', weight: 3, level: 'must' },
      { id: 'generic-crud', text: 'Objects to generic CRUD for every entity: child entities get their own access path and `delete` and `findAll` are exposed where the domain does not allow them', weight: 2, level: 'senior' },
      { id: 'transaction-boundary', text: 'Places the transaction boundary in the application service with `@Transactional`, which is what scopes the unit of work', weight: 2, level: 'senior' },
      { id: 'spring-data', text: 'Notes that Spring Data repository interfaces already supply the mechanical part and that the forwarding classes add nothing', weight: 2, level: 'must' },
      { id: 'when-justified', text: 'Says when an own repository interface is justified: a domain-owned port with a restricted, meaningful API, or isolation of the domain from the persistence framework', weight: 2, level: 'senior' },
      { id: 'constructive', text: 'Finds the author\'s underlying goal and proposes a smaller design that meets it, with a migration path for existing code', weight: 2, level: 'staff' },
      { id: 'limits', text: 'Knows the limits of the built-in Unit of Work: detached entities, bulk statements that bypass the context, long contexts, and no span across services', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Approves because "more patterns means cleaner architecture"',
      'Believes changes to a managed entity are lost unless `save` or `merge` is called',
      'Treats Repository and DAO as synonyms and cannot say what either is for',
      'Rejects the pull request without acknowledging any legitimate reason to put an interface in front of Spring Data',
      'Suggests calling `flush()` after every change to be safe',
    ],
    explanation:
      '**What the patterns are for.**\n\n- **Unit of Work** keeps track of the objects affected by a business transaction and writes out the changes together, in the right order, at the end.\n- **Identity Map** ensures each row is loaded into at most one object per unit of work.\n- **DAO** hides how one kind of record is read and written; its vocabulary is that of storage: insert, update, delete, find.\n- **Repository** presents a collection of domain aggregates in the language of the domain: `orders.awaitingDispatch(depot)`. There is one per aggregate root, and it offers only what the domain permits.\n\n**What JPA already provides.** The persistence context behind `EntityManager` is a Unit of Work and an Identity Map. An entity loaded inside a transaction is managed: Hibernate compares it with its loaded state and issues the necessary `UPDATE` at flush, which happens at commit. No call to `save`, `update` or `merge` is needed for that. A Spring `@Transactional` method defines the scope. Spring Data adds repository interfaces whose implementation is generated.\n\n**What the pull request therefore does.**\n\n- `UnitOfWork.registerDirty` and `commit` duplicate dirty checking. Worse, they are not the mechanism that decides what is written: an entity that was changed but not registered is still updated by Hibernate at commit, so the class gives a false picture of the system\'s behaviour.\n- `update` calling `merge` on an entity that is already managed does nothing useful. On a detached instance it copies state onto a managed copy and returns that copy, while the caller keeps working with the detached one, a classic source of lost changes.\n- `GenericDao` gives every entity, including `OrderLine`, the full set of CRUD operations. That bypasses aggregate roots and exposes `delete` and `findAll` on things the domain may never delete or list in full.\n- The repository classes forward five methods and add nothing. They are DAOs with a different name.\n\n**What to ask for.** Remove `UnitOfWork` and `GenericDao`. Use Spring Data repositories for aggregate roots only. Put `@Transactional` on the application services. Where the author\'s real goal is a domain that does not depend on Spring Data, define a small repository interface in the domain with intention-revealing methods and implement it with Spring Data; that is a legitimate port, and it is much smaller than what was submitted.\n\nThe built-in Unit of Work has limits worth knowing: it does not track detached objects, bulk JPQL or native statements bypass it, a very large context becomes slow and memory-hungry, and it ends at the database boundary.',
    productionImplications:
      'Layers like these cause concrete production problems. Redundant `merge` calls on detached graphs trigger extra `SELECT` statements and can overwrite newer data with stale state when no version column is used. A hand-rolled dirty list makes developers believe that unregistered changes are not persisted, which leads to accidental writes. Generic `findAll` methods invite unbounded queries. Meanwhile, the real behaviour stays governed by Hibernate: flush mode, cascade settings and the transaction boundary. Teams operate such a system better when the code shows that directly: SQL logging or statement statistics in tests to see what a use case really issues, `@Version` for optimistic locking, and transactions scoped to use cases.',
    misconceptions: [
      {
        claim: 'With JPA, a changed entity must be passed to `save` or `merge` to be written to the database.',
        correction:
          'A managed entity is written automatically at flush if it changed. `persist` is needed for new entities and `merge` for detached ones; calling them on managed entities is redundant.',
      },
      {
        claim: 'Repository is the modern name for DAO.',
        correction:
          'A DAO abstracts storage operations for a record type. A repository models a collection of aggregates in domain language and deliberately offers less. A class with `save`, `update`, `delete` and `findAll` for every entity is a DAO whatever it is called.',
      },
      {
        claim: 'Wrapping the framework in your own layers makes it easy to replace the framework later.',
        correction:
          'A generic wrapper mirrors the framework\'s semantics (managed state, lazy loading, flush) without hiding them, so it would not survive a replacement. A narrow, domain-specific port has a better chance.',
      },
    ],
    modelAnswer:
      'I would start from what the author wants, a clean separation of domain and persistence, and agree with the goal. Then I would explain that two of the three things already exist. The persistence context behind the EntityManager is a unit of work and an identity map: within a transaction it tracks every entity I load, detects changes and writes them at commit. So the UnitOfWork class duplicates that, and it is misleading, because an entity someone forgot to register is still saved by Hibernate. The update method calling merge is redundant on managed entities and risky on detached ones.\n\nOn Repository versus DAO: what was built is a generic DAO, CRUD for every entity including OrderLine, with repository classes that only forward. A repository in the proper sense is one per aggregate root, speaks the domain\'s language and offers only what the domain allows, so no generic delete or findAll, and no access path to child entities.\n\nWhat I would ask for: delete the UnitOfWork and the GenericDao, use Spring Data repositories for aggregate roots, put the transaction boundary on the application services. If we want the domain free of Spring Data, define a small interface in the domain, with methods named after what the use cases need, and implement it with Spring Data. That gives the clean architecture the author is after with a fraction of the code. I would offer to pair on converting one aggregate as the example.',
    followUps: [
      {
        prompt:
          'Inside a `@Transactional` service method you load an order with `findById`, call `order.cancel()` and return without calling `save`. Is the change persisted? Explain the mechanism.',
        difficulty: 'intermediate',
        keyPoints: [
          'Yes: the entity is managed by the persistence context for the duration of the transaction',
          'At flush, Hibernate compares the entity with the snapshot taken at load (dirty checking) and issues an UPDATE',
          'Flush happens before commit, and by default also before queries that could be affected',
          'It would not be persisted if the entity were detached, the method not transactional, or the transaction rolled back',
        ],
        modelAnswer:
          'Yes. The order returned by findById inside the transaction is a managed entity. Hibernate keeps a snapshot of its loaded state, and at flush time, which happens before commit, it compares the two and issues an update for what changed. I do not have to call save. The cases where it would not be written are the ones where the entity is not managed: no surrounding transaction so the context has already closed, an instance that came from outside such as a deserialised request body, or a rollback. Calling save anyway is harmless here but it teaches the team the wrong model.',
      },
      {
        prompt: 'When would you still define your own repository interface in front of Spring Data?',
        difficulty: 'advanced',
        keyPoints: [
          'To keep the domain or application core free of framework types, as a port in a hexagonal design',
          'To restrict the API to what the aggregate permits, since Spring Data\'s base interfaces expose deletion and bulk reads',
          'To give queries intention-revealing names and hide specifications, paging details or projections',
          'Not for generic CRUD: an interface that repeats the framework\'s methods adds nothing',
        ],
        modelAnswer:
          'When the interface says something the framework\'s does not. The first case is a domain-owned port: the core depends on an interface like Orders with methods such as byId and awaitingDispatch, and an adapter implements it with Spring Data, so the core has no framework types. The second is restriction: extending the standard Spring Data interfaces gives every caller deleteAll and findAll, and for an aggregate like a ledger entry I want those not to exist. The third is naming: a query built from a specification or a projection gets a name the use case understands. What I would not do is write an interface that repeats save and findById for every entity. That is the framework\'s interface with extra steps.',
      },
      {
        prompt: 'A use case must change data in this service\'s database and in another service. What takes the place of the Unit of Work across that boundary?',
        difficulty: 'expert',
        keyPoints: [
          'Nothing equivalent: a persistence context and a local transaction end at one database',
          'Each service commits its own unit of work; coordination is a saga with compensations',
          'The local change and the outgoing message are made atomic with a transactional outbox',
          'Receivers are idempotent because delivery is at least once',
          'Two-phase commit across services is possible in principle but couples availability and is rarely supported end to end',
        ],
        modelAnswer:
          'There is no cross-service unit of work in the same sense. The persistence context gives me atomicity inside one database transaction and nothing beyond it. So each service keeps its own local unit of work, and I coordinate between them as a saga: this service commits its change together with an outbox record in one transaction, the message is delivered at least once, the other service applies it idempotently, and if a later step fails there is a compensating action. The business has to accept intermediate states. Two-phase commit exists, but it ties the availability of both services together and most messaging and HTTP stacks do not take part in it, so I would not design around it.',
      },
    ],
    prerequisites: ['JPA entity lifecycle', 'Spring transaction management', 'Aggregates'],
    versions: [
      { tech: 'Spring Boot', range: '3.x', note: 'Jakarta Persistence 3.1 with Hibernate 6. The mechanisms described are the same in earlier JPA versions.' },
      { tech: 'Spring Boot', range: '4.x', note: 'Jakarta Persistence 3.2 with Hibernate 7. The persistence context, dirty checking and merge semantics described here are unchanged.' },
    ],
    references: [
      { title: 'Martin Fowler: Unit of Work (Patterns of Enterprise Application Architecture catalog)', url: 'https://martinfowler.com/eaaCatalog/unitOfWork.html', kind: 'article' },
      { title: 'Martin Fowler: Repository (Patterns of Enterprise Application Architecture catalog)', url: 'https://martinfowler.com/eaaCatalog/repository.html', kind: 'article' },
      { title: 'Martin Fowler: Identity Map (Patterns of Enterprise Application Architecture catalog)', url: 'https://martinfowler.com/eaaCatalog/identityMap.html', kind: 'article' },
      { title: 'Jakarta Persistence 3.1 specification', url: 'https://jakarta.ee/specifications/persistence/3.1/jakarta-persistence-spec-3.1', kind: 'spec', locator: 'Chapter 3, Entity Operations' },
      { title: 'Spring Data JPA reference: Persisting entities', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'patterns-applied-003',
    tags: ['spring', 'proxy', 'template-method', 'factory', 'observer', 'dependency-injection'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Design patterns inside the Spring Framework',
    prompt:
      'The statements below describe how the Spring Framework uses well-known patterns, assuming its default configuration (proxy-based AOP, no AspectJ weaving).\n\nWhich statements are accurate? Select all that apply.',
    options: [
      {
        id: 'proxy',
        text: 'A bean with `@Transactional` methods is handed to callers as a proxy that starts and completes the transaction around calls to the real bean.',
        rationale:
          'Correct. Spring creates a JDK dynamic proxy or a generated subclass that exposes the same type as the target and intercepts calls. This is the Proxy pattern, and it is why only calls that arrive through the proxy are transactional.',
      },
      {
        id: 'template',
        text: '`JdbcTemplate.query(sql, rowMapper)` keeps the fixed steps (connection, execute, iterate, exception translation, release) and takes the varying step as a callback.',
        rationale:
          'Correct. It serves the purpose of Template Method, a fixed skeleton with a variable step, but supplies the variable step by composition (a callback) instead of by subclassing.',
      },
      {
        id: 'factory-bean',
        text: 'A `FactoryBean<T>` is a bean that creates another object: the container exposes the result of `getObject()`, not the factory, under the bean name.',
        rationale:
          'Correct. It is a factory plugged into the container, used when constructing an object needs code that a plain bean definition cannot express.',
      },
      {
        id: 'observer',
        text: '`ApplicationEventPublisher` with `@EventListener` methods is an Observer implementation: the publisher has no reference to the listeners.',
        rationale:
          'Correct. The application context acts as the subject, keeps the registry of listeners and dispatches each event to those whose parameter type matches.',
      },
      {
        id: 'gof-singleton',
        text: 'A bean in the default singleton scope is a GoF Singleton: Spring guarantees that the class has only one instance in the JVM by controlling access to its constructor.',
        rationale:
          'Singleton scope means one instance per bean definition per container. The class keeps an ordinary constructor; a second bean definition, a second application context or a test can create further instances.',
      },
      {
        id: 'service-locator',
        text: 'Constructor injection is an application of Service Locator: at construction, each bean asks the application context for the collaborators it needs.',
        rationale:
          'It is the opposite. With injection the bean asks for nothing and has no reference to the container; the container supplies the collaborators. A bean that calls `applicationContext.getBean(...)` itself would be using the context as a service locator.',
      },
    ],
    answer: ['proxy', 'template', 'factory-bean', 'observer'],
    explanation:
      'Recognising the pattern behind a framework feature is useful because the pattern predicts the feature\'s limits.\n\n- **Proxy.** Declarative features such as `@Transactional`, `@Cacheable` and `@Async` are applied by wrapping the bean in a proxy of the same type. The limits follow from the pattern: a call from inside the object on `this` does not pass through the proxy, and with subclass-based proxies `final` and `private` methods cannot be intercepted.\n- **Template with callbacks.** `JdbcTemplate`, `TransactionTemplate` and `RestTemplate` own an invariant sequence, including resource cleanup and exception translation, and take the variable part as a callback. Classic Template Method uses inheritance; Spring\'s templates use composition, which avoids a subclass per query.\n- **Factory.** The `BeanFactory` creates and hands out objects by name or type. A `FactoryBean` is a user-supplied factory inside it; the container returns the product of `getObject()`.\n- **Observer.** Application events decouple publisher and listeners. By default listeners are invoked synchronously on the publishing thread.\n\nThe two false statements confuse similar ideas. A **singleton-scoped bean** is a single instance managed by a container, not a class that prevents further instantiation. And **dependency injection** is the inverse of **Service Locator**: dependencies are pushed into the object instead of being pulled by it.',
    productionImplications:
      'Most "Spring ignored my annotation" defects are consequences of the proxy pattern: self-invocation, calls on an object created with `new` instead of obtained from the container, annotations on private methods, or a bean injected before its proxy was created. Knowing that a template owns resource handling explains why code inside a callback must not close the connection, and knowing that events are synchronous by default explains why a slow listener slows the publisher. When debugging, the class name of an injected bean (a `$Proxy` or `$$SpringCGLIB$$` type) confirms at a glance whether a proxy is in place.',
    misconceptions: [
      {
        claim: 'Spring changes the bytecode of my class to make annotations like `@Transactional` work.',
        correction:
          'In the default mode the class is untouched. A separate proxy object, an interface-based dynamic proxy or a generated subclass, intercepts calls and delegates to an instance of the class.',
      },
      {
        claim: 'Singleton scope makes a class a Singleton.',
        correction: 'It makes the container create one instance for a bean definition. Nothing prevents other instances, which is exactly why such beans remain easy to test.',
      },
    ],
    modelAnswer:
      'Four are right. Transactional beans are handed out as proxies that wrap the call in a transaction, which is the Proxy pattern and explains self-invocation not working. JdbcTemplate keeps the fixed sequence of resource handling and takes the variable step as a callback, so it is the Template Method idea done with composition. A FactoryBean is a factory inside the container, and what you get under its name is the product of getObject. And application events with event listeners are Observer, with the context as the subject. The other two are wrong: singleton scope is one instance per bean definition per container, not a class that forbids other instances, and constructor injection is the opposite of a service locator, because the bean is given its collaborators and never asks the container for them.',
    followUps: [
      {
        prompt: 'When does Spring create a JDK dynamic proxy and when a subclass proxy, and what follows for the code?',
        difficulty: 'advanced',
        keyPoints: [
          'A JDK dynamic proxy implements the bean\'s interfaces; a CGLIB proxy is a generated subclass of the bean\'s class',
          'Spring Framework alone prefers JDK proxies when the bean has interfaces; Spring Boot sets `proxyTargetClass=true` by default, so subclass proxies are the norm',
          'With a JDK proxy the bean can only be injected by interface type, not by its class',
          'With a subclass proxy, `final` classes and `final` methods cannot be proxied or advised',
        ],
      },
      {
        prompt: 'How would you get a bean to call its own `@Transactional` method with the transaction applied?',
        difficulty: 'advanced',
        keyPoints: [
          'Move the method to another bean, which is usually the cleanest design',
          'Use `TransactionTemplate` for an explicit programmatic transaction',
          'Inject the bean\'s own proxy (self-injection) and call through it, accepting the awkwardness',
          'Switch to AspectJ weaving, which modifies the class and intercepts self-invocation, at the cost of build or load-time setup',
        ],
      },
    ],
    prerequisites: ['Spring bean container basics', 'GoF pattern vocabulary'],
    versions: [
      { tech: 'Spring Framework', range: '6.x', note: 'The statements also hold for 5.x and 7.x. Generated subclass names changed to $$SpringCGLIB$$ in 6.0.' },
    ],
    references: [
      { title: 'Spring Framework reference: Proxying mechanisms', url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html', kind: 'official' },
      { title: 'Spring Framework reference: Using the JDBC core classes', url: 'https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html', kind: 'official' },
      { title: 'Spring Framework reference: Container extension points (FactoryBean)', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html', kind: 'official' },
      { title: 'Spring Framework reference: Additional capabilities of the ApplicationContext (events)', url: 'https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html', kind: 'official' },
      { title: 'Spring Framework reference: Bean scopes', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06', fingerprint: 'ebed1aa6c10594f6', limitations: 'Options reworded to remove answer cues on 2026-12-07; wording changes only, no new factual claims were added.' },
  },
  {
    id: 'patterns-applied-004',
    tags: ['identity-map', 'unit-of-work', 'persistence-context', 'jpa'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Loading the same entity twice in one persistence context',
    prompt:
      'A Spring Boot service uses JPA with Hibernate. Inside one `@Transactional` method, and therefore one persistence context, the order with id 42 exists in the database. The method calls `entityManager.find(Order.class, 42L)` twice and keeps both results.\n\nStatement: the second call returns the same Java instance as the first, and Hibernate does not issue a second `SELECT` for it.',
    answer: true,
    explanation:
      'The statement is **true**. The persistence context is an **Identity Map**: within one context there is at most one managed instance per entity type and id. `find` first looks in the persistence context and, if the entity is already managed there, returns that instance without querying the database. So `first == second` holds, and only the first call issues a `SELECT`.\n\nThis is the mechanism that makes the context a working **Unit of Work** as well. Because each row has exactly one object, changes made through any reference are made to the same object, and dirty checking at flush time has one snapshot to compare against. Without an identity map, two copies of order 42 could be changed differently and the last write would win silently.\n\nThe guarantee is scoped to the persistence context. A different transaction, a cleared context (`entityManager.clear()`), or a detached instance from an earlier request gives a different object. Queries are different again: a JPQL query does go to the database, but when the returned row belongs to an entity that is already managed, Hibernate returns the existing instance and does not overwrite its in-memory state with the row it just read.',
    productionImplications:
      'The identity map explains several production behaviours. Repeated `find` calls in one transaction are cheap, so passing ids around inside a use case costs little. A long-running context, such as a batch that processes a million rows in one transaction, keeps every entity it has seen and grows until memory runs out; clear it periodically or use shorter transactions. And because a query does not refresh entities that are already managed, a value changed in the database by another process during the transaction is not seen through the managed instance unless `refresh` is called; that is repeatable reads at the application level, whatever the database isolation level.',
    misconceptions: [
      {
        claim: 'Every `find` call runs a `SELECT`, so it is better to pass entities around than ids.',
        correction:
          'Within one persistence context `find` returns the managed instance from the context. Passing the id is cheap and avoids leaking managed entities across layers.',
      },
      {
        claim: 'A JPQL query always returns fresh data from the database for every entity it selects.',
        correction:
          'The query runs in the database, but for rows whose entities are already managed, the existing instance is returned with its in-memory state.',
      },
    ],
    modelAnswer:
      'True. The persistence context is an identity map: one managed instance per entity and id. The second find is answered from the context, so I get the same object back and no second select. That is also what makes it work as a unit of work, since every change to order 42 lands on the same object that dirty checking compares at flush. The guarantee only holds within the context, so another transaction, a cleared context or a detached copy gives a different instance.',
    followUps: [
      {
        prompt: 'Inside the same transaction, another process updates order 42 in the database, and the method then runs a JPQL query that selects it. Which value does the method see on the entity?',
        difficulty: 'intermediate',
        keyPoints: [
          'The query executes in the database and may return the new row values',
          'Because order 42 is already managed, Hibernate returns the existing instance and does not overwrite its state',
          'The method sees the value loaded earlier, unless it calls `refresh` or uses a projection',
          'Optimistic locking with `@Version` detects the conflict at flush if the method modifies the order',
        ],
      },
    ],
    prerequisites: ['JPA persistence context', 'Entity lifecycle'],
    versions: [
      { tech: 'Spring Boot', range: '3.x and 4.x', note: 'Jakarta Persistence 3.1 with Hibernate 6 and 3.2 with Hibernate 7; the identity guarantee is part of the specification in all versions.' },
    ],
    references: [
      { title: 'Martin Fowler: Identity Map (Patterns of Enterprise Application Architecture catalog)', url: 'https://martinfowler.com/eaaCatalog/identityMap.html', kind: 'article' },
      { title: 'Jakarta Persistence 3.1 specification', url: 'https://jakarta.ee/specifications/persistence/3.1/jakarta-persistence-spec-3.1', kind: 'spec', locator: 'Section 3.2, Entity Instance\'s Life Cycle, and the EntityManager find operation' },
      { title: 'Hibernate ORM 6.6 User Guide: Persistence Context', url: 'https://docs.jboss.org/hibernate/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#pc', kind: 'official' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'patterns-applied-005',
    tags: ['refactoring', 'strategy', 'characterization-tests', 'replace-conditional-with-polymorphism'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Introducing Strategy into an untested billing class',
    prompt:
      'A billing class has the same `switch` on the customer\'s plan in its three main methods, and a fourth plan is coming. The class has no tests. The team decides to move the plan-specific logic to Strategy, in small steps, keeping the system releasable after each step.\n\nPut the steps in the order in which they should be done.',
    items: [
      { id: 'pin', text: 'Write characterization tests that record what the class currently returns for each plan, including results that look wrong.' },
      { id: 'extract', text: 'Extract the body of each branch of the first `switch` into a private method of the billing class.' },
      { id: 'move', text: 'Introduce a `PlanPolicy` interface and move each of those extracted methods into its own implementing class.' },
      { id: 'select', text: 'Replace the first `switch` with a lookup that selects the `PlanPolicy` implementation for the customer\'s plan.' },
      { id: 'others', text: 'Route the other two `switch` statements through the same lookup, adding their behaviour to the `PlanPolicy` interface.' },
      { id: 'new-plan', text: 'Add the fourth plan as a new `PlanPolicy` implementation with its own tests.' },
    ],
    order: ['pin', 'extract', 'move', 'select', 'others', 'new-plan'],
    explanation:
      'Each step depends on the one before it, and the tests run after every step.\n\n1. **Characterization tests first.** Without tests, a refactoring cannot be shown to preserve behaviour. Characterization tests record what the code does, not what it should do: a result that looks wrong is pinned too, because changing behaviour is a separate decision from restructuring.\n2. **Extract methods in place.** Turning each branch into a named method is a small, mechanical change inside one class. The `switch` now only dispatches.\n3. **Move the methods into implementations.** The extracted methods become the bodies of the strategy classes. Doing the extraction first means this step moves already-isolated code instead of untangling it while moving it.\n4. **Select by lookup.** Only once implementations exist can the first `switch` be replaced by selecting one.\n5. **Route the other switches.** The lookup from step 4 is reused, and the interface grows to cover the other operations, which is where the real duplication disappears.\n6. **Add the new plan.** Now it is one class and its tests, and no existing `switch` is edited. Adding it earlier would have meant adding a branch to three `switch` statements and then refactoring that branch as well.\n\nThis is Fowler\'s *Replace Conditional with Polymorphism*, preceded by the safety net that Feathers calls characterization tests.',
    productionImplications:
      'The value of this sequence is that every intermediate state can be released. If priorities change after step 4, the code is better than before and nothing is half-done. In practice, merge each step separately: reviewers can verify a mechanical extraction quickly, and a regression can be traced to a small change. Characterization tests that pin odd behaviour often reveal real bugs; record them as tickets and fix them in separate changes, so that a refactoring never also changes invoices.',
    misconceptions: [
      {
        claim: 'Characterization tests should assert the correct behaviour according to the specification.',
        correction:
          'They assert current behaviour so that a refactoring can be checked against it. Correcting behaviour is a separate, deliberate change.',
      },
      {
        claim: 'It is more efficient to add the new plan first and refactor afterwards, since the refactoring then covers all four plans.',
        correction:
          'Adding it first means editing every duplicated `switch`, the very cost the refactoring removes, and then restructuring that new code without having tests for it.',
      },
    ],
    modelAnswer:
      'Tests first, because the class has none: characterization tests that pin what it returns today for each plan, odd results included. Then I extract each branch of the first switch into a private method, which is a small mechanical step. Then I introduce the interface and move those methods into one class per plan, and only then replace the switch with a lookup. Next I route the other two switches through the same lookup, growing the interface. The new plan comes last, as one new class with its tests, because adding it earlier would have meant editing three switches. Each step is merged and releasable on its own.',
    followUps: [
      {
        prompt: 'A characterization test reveals that one plan has been charged a rounding error for years. What do you do with that finding during the refactoring?',
        difficulty: 'intermediate',
        keyPoints: [
          'Keep the current behaviour pinned while refactoring, so the refactoring stays behaviour-preserving',
          'Raise it separately with the owner of billing: it may affect customers and need correction or disclosure',
          'Fix it in its own change, with a test that states the new expected result',
          'Consider whether past invoices need remediation, which is a business decision',
        ],
      },
    ],
    prerequisites: ['Strategy', 'Unit testing', 'Small-step refactoring'],
    versions: [],
    references: [
      { title: 'Refactoring catalog: Replace Conditional with Polymorphism', url: 'https://refactoring.com/catalog/replaceConditionalWithPolymorphism.html', kind: 'article' },
      { title: 'Working Effectively with Legacy Code (Feathers)', kind: 'book', locator: 'Chapter 13, I Need to Make a Change, but I Don\'t Know What Tests to Write (characterization tests)' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'patterns-applied-006',
    tags: ['pattern-identification', 'state', 'chain-of-responsibility', 'facade', 'specification', 'observer', 'decorator'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching design problems to the patterns that address them',
    prompt:
      'Each situation on the left comes from a code review in a lending platform. Match each one with the pattern that addresses it most directly. Two patterns on the right are not used.',
    left: [
      { id: 'status-switch', text: 'Every method of `Loan` starts with a `switch` on its lifecycle status, and which operations are allowed, and what they do, differs per status.' },
      { id: 'checks', text: 'A withdrawal must pass authentication, fraud scoring and a limit check, in that order, and any of them may reject it and stop the remaining checks.' },
      { id: 'legacy-lib', text: 'Reporting code uses five collaborating classes of an old billing library, and nearly every caller repeats the same sequence of calls on them.' },
      { id: 'eligibility', text: 'Rules such as "active and not in arrears" are combined in many ways and are used both to check one customer and to choose customers for a campaign.' },
      { id: 'invoice-paid', text: 'The code that marks an invoice paid keeps gaining calls to receipts, the ledger and analytics, and should not depend on that growing list of reactions.' },
      { id: 'cross-cutting', text: 'Retries and latency metrics must be added around every implementation of a `CreditBureauClient` interface without changing the implementations.' },
    ],
    right: [
      { id: 'state', text: 'State' },
      { id: 'chain', text: 'Chain of Responsibility' },
      { id: 'facade', text: 'Facade' },
      { id: 'specification', text: 'Specification' },
      { id: 'observer', text: 'Observer' },
      { id: 'decorator', text: 'Decorator' },
      { id: 'visitor', text: 'Visitor' },
      { id: 'memento', text: 'Memento' },
    ],
    pairs: {
      'status-switch': 'state',
      checks: 'chain',
      'legacy-lib': 'facade',
      eligibility: 'specification',
      'invoice-paid': 'observer',
      'cross-cutting': 'decorator',
    },
    explanation:
      'Each situation names the force a pattern exists to resolve.\n\n- **State.** Behaviour that depends on a lifecycle status, expressed as the same `switch` in every method, is the textbook motivation: one object per state, and the loan delegates to its current state. (For a small lifecycle an enum with a transition table can be enough; the problem is still the one State addresses.)\n- **Chain of Responsibility.** An ordered sequence of handlers, each of which may stop the request. The handlers do not know each other, and the sequence can change without changing them.\n- **Facade.** A simpler entry point for the common sequence over several classes of a subsystem. Callers that need more can still use the library directly.\n- **Specification.** Business predicates as combinable objects, used for validation of one candidate and for selection of many.\n- **Observer.** The publisher announces "invoice paid" and does not know who reacts; reactions register themselves.\n- **Decorator.** Additional responsibilities wrapped around any implementation of an interface, stackable and transparent to callers.\n\n**Visitor** adds operations over a stable hierarchy of element types without changing them, and **Memento** captures an object\'s state for later restoration; neither situation calls for them.',
    productionImplications:
      'Naming the problem before the pattern keeps reviews productive: "this switch repeats in every method and changes with each new status" is an argument, "use State" is an opinion. Each of these patterns also brings a typical operational risk worth raising in the same review: a chain whose handler forgets to pass the request on silently skips checks; observers run synchronously in the publisher\'s transaction unless designed otherwise; decorators change results when their order changes; and specifications executed in memory for selection read whole tables.',
    misconceptions: [
      {
        claim: 'Pattern identification means recognising the class diagram.',
        correction:
          'Several patterns share a diagram. They are told apart by the problem they solve, which is why the situations here describe forces rather than structures.',
      },
      {
        claim: 'Every one of these situations justifies introducing the pattern immediately.',
        correction:
          'The pattern addresses the problem; whether it is worth its cost depends on how often the code changes and how many places are affected.',
      },
    ],
    modelAnswer:
      'The status switch in every method of Loan is State. The ordered checks where any can stop the rest is Chain of Responsibility. A simpler entry point to five library classes for the common sequence is a Facade. Combinable eligibility rules used for both checking and selecting are Specifications. Marking an invoice paid without depending on the reactions is Observer. And retries and metrics around every client implementation is Decorator. Visitor and Memento do not fit any of them. In a review I would state the problem first and the pattern second, and also mention the risk each one brings, such as a chain handler that forgets to pass the request on.',
    followUps: [
      {
        prompt: 'For the `Loan` status switch, when would an enum with a transition table be a better choice than the State pattern?',
        difficulty: 'intermediate',
        keyPoints: [
          'When the number of states is small and behaviour differs little between them beyond which transitions are allowed',
          'A table makes the whole lifecycle visible in one place and is easy to test exhaustively',
          'State pays off when each state carries substantial, different behaviour',
          'Either way, transitions must go through one method and the status must not be settable directly',
        ],
      },
    ],
    prerequisites: ['GoF behavioural and structural patterns'],
    versions: [],
    references: [
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 4, Facade and Decorator; Chapter 5, Chain of Responsibility, Observer and State' },
      { title: 'Eric Evans and Martin Fowler: Specifications', url: 'https://martinfowler.com/apsupp/spec.pdf', kind: 'paper' },
      { title: 'Refactoring.Guru: Design patterns catalog', url: 'https://refactoring.guru/design-patterns/catalog', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'patterns-applied-007',
    tags: ['overengineering', 'layering', 'mapping', 'hexagonal-architecture', 'simplification'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'An internal admin service with layers for every class',
    prompt:
      'You join a team as its senior engineer. One of its services is an internal admin tool: about twenty screens that create, edit and list reference data such as fee schedules and branch details, used by forty staff. It has no complex business rules.\n\nThe code follows a strict layered template. Every entity has a JPA entity, a domain model, a DTO for the API and a view model, with a mapper between each pair. Every class has an interface with exactly one implementation (`FeeScheduleService` and `FeeScheduleServiceImpl`), and every operation goes through a command object and a handler. Adding one field to a screen touches eleven files. New engineers take weeks to become productive, and the original author, now on another team, says the structure "keeps the domain clean and makes it easy to swap technologies".\n\nHow do you assess this design, and what, if anything, do you change?',
    rubric: [
      { id: 'cost-benefit', text: 'Assesses each layer by the concrete problem it solves here and the cost it adds, rather than by whether it is a recognised pattern', weight: 3, level: 'must' },
      { id: 'context', text: 'Uses the context: a CRUD tool with simple rules and low traffic does not need the isolation that a complex domain core does', weight: 3, level: 'must' },
      { id: 'specific-findings', text: 'Names specific findings: single-implementation interfaces that add no seam, four models with mappers that copy the same fields, commands without queueing, undo or audit needs', weight: 2, level: 'must' },
      { id: 'keep-what-works', text: 'Keeps what earns its place, such as API DTOs that decouple the HTTP contract from the schema, and validation at the boundary', weight: 2, level: 'senior' },
      { id: 'swap-argument', text: 'Answers the "swap technologies" argument: abstractions that mirror the framework do not make replacement cheap, and replacement is unlikely for this tool', weight: 2, level: 'senior' },
      { id: 'incremental', text: 'Proposes incremental simplification during normal work, not a rewrite, with tests protecting behaviour', weight: 2, level: 'senior' },
      { id: 'people', text: 'Handles the people side: understands why the template exists, involves the team, and agrees the simpler convention together rather than imposing it', weight: 2, level: 'staff' },
      { id: 'measure', text: 'Defines how to tell whether the change helped, such as files touched per change, lead time or onboarding time', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Proposes rewriting the service from scratch',
      'Calls the original author incompetent or the design worthless',
      'Removes the API DTOs and exposes JPA entities directly in the HTTP API',
      'Defends every layer because "that is clean architecture" without relating it to this service',
      'Changes the conventions alone, without the team',
    ],
    explanation:
      'Every one of these structures is a reasonable answer to some problem. The question is whether this service has that problem.\n\n- **Interface per class with one implementation.** An interface is useful as a seam: a port owned by the domain, multiple implementations, or a boundary between modules. A `FooService`/`FooServiceImpl` pair inside one module provides none of these. Modern mocking libraries and Spring\'s subclass proxies do not need it.\n- **Four models and their mappers.** A separate API DTO is often worth keeping: it lets the HTTP contract and the database schema evolve independently and prevents accidental exposure of fields. A separate domain model is worth it when there is behaviour and invariants to protect. For reference-data CRUD, the domain model and the view model are usually copies of the entity and the DTO, and the mappers are where field-mapping bugs hide.\n- **Command objects and handlers.** Command earns its place when requests are queued, retried, logged, undone or audited. If a handler is invoked synchronously once by one controller, it is a method call with extra steps.\n- **"Easy to swap technologies".** A layer that mirrors JPA entities one to one does not hide JPA\'s semantics, and the likelihood of replacing the persistence technology of an internal admin tool is low. The cost of the layers is paid on every change; the benefit is speculative.\n\n**What to do.** Do not rewrite. Agree with the team a lighter convention for this service, for example: entity, DTO, one mapper, a service class without an interface, handlers only where there is a real reason. Apply it to code being changed anyway, screen by screen, with tests at the API level to protect behaviour. Measure files touched per change before and after. Keep the heavier structure where it pays: in services with a real domain core.',
    productionImplications:
      'Excess layering has operational costs that are easy to overlook: field-mapping bugs (a new column added to the entity and the DTO but forgotten in one of three mappers, silently dropping data on save), slower incident diagnosis through deep stacks, and changes that are deferred because they touch too many files. The opposite failure is real too: removing the API DTOs and serialising entities exposes internal fields, couples clients to the schema and invites lazy-loading exceptions during serialisation. Simplify towards the structure that the service\'s complexity justifies, and write the convention down so that the next service does not copy the old template by default.',
    misconceptions: [
      {
        claim: 'More layers and interfaces always make a system easier to change.',
        correction:
          'They make change easier along the axes they abstract and harder along all others. When the common change is "add a field", each extra layer is one more place to edit.',
      },
      {
        claim: 'Clean or hexagonal architecture requires an interface for every class and a separate model per layer.',
        correction:
          'It requires that the domain core does not depend on infrastructure. Ports are interfaces at that boundary; most other classes need no interface, and a CRUD service may have very little core to protect.',
      },
    ],
    modelAnswer:
      'I would judge each layer by what problem it solves in this service, not by whether it is a known pattern. This is a CRUD tool for forty people with no complex rules, and the common change is adding a field, which costs eleven files. The single-implementation interfaces give no seam I need. The domain model and view model are copies of the entity and the DTO, so the extra mappers mainly add places for mapping bugs. The command handlers are called synchronously from one controller each, with no queueing, undo or audit, so they are indirect method calls. I would keep the API DTOs, though, because they decouple the HTTP contract from the schema and stop us leaking fields.\n\nOn swapping technologies: layers that mirror JPA one to one do not make replacing it cheap, and for an admin tool it is unlikely to happen. So the cost is certain and the benefit speculative.\n\nI would not rewrite. I would first ask why the template was introduced, then propose to the team a lighter convention for this service, entity, DTO, one mapper, plain service classes, and apply it to screens as we touch them, with API-level tests in place. I would track files touched per change and how fast new people ship their first change, and keep the heavier structure in services that actually have a domain worth isolating.',
    followUps: [
      {
        prompt: 'The original author objects strongly and has the support of an architect who wants the template used in every service. How do you proceed?',
        difficulty: 'advanced',
        keyPoints: [
          'Seek the architect\'s underlying goal (consistency, protecting domain logic) and agree with it where valid',
          'Bring evidence from this service: change cost, defects from mappers, onboarding time',
          'Propose fitting the template to the service\'s complexity, for example a full template for domain-heavy services and a light one for CRUD tools',
          'Offer a time-boxed trial on one service with agreed measures, then decide in the appropriate forum',
        ],
        modelAnswer:
          'I would start with the architect, because a standard applied everywhere usually exists for a reason, probably consistency and protecting business logic from framework code. I agree with both goals. Then I would bring data from this service: eleven files per field, the two mapper bugs from last quarter, how long new joiners take. My proposal would be two variants of the standard, the full template for services with a real domain core and a light one for CRUD tools, with clear criteria for which applies. And I would ask to trial the light variant on this service for a quarter with measures we agree in advance, then decide in the architecture forum. That turns a matter of taste into an experiment.',
      },
      {
        prompt: 'A year later the admin tool must enforce approval rules: fee schedule changes above a threshold need a second approver, and every change must be auditable. Does that change your assessment?',
        difficulty: 'expert',
        keyPoints: [
          'Yes for the affected parts: real business rules and audit requirements justify a domain model and possibly commands',
          'Commands now earn their place: recorded, approved by a second person, then executed, with an audit trail',
          'Introduce structure where the new rules live, not across all twenty screens',
          'This is the evolutionary approach working as intended: add abstraction when a concrete need appears',
        ],
        modelAnswer:
          'For those screens, yes. A change request that must be recorded, approved by a second person and then applied, with an audit trail, is exactly the problem Command solves, and the approval threshold is a business rule that deserves a small domain model with tests. So I would introduce a change-request entity, commands for proposing, approving and applying, and an append-only audit record, for fee schedules only. The branch details screens stay as simple CRUD. That is the point of simplifying earlier: we add structure when a concrete requirement arrives, and we add it where the requirement is.',
      },
    ],
    prerequisites: ['Layered and hexagonal architecture', 'DTOs and mapping', 'Command pattern'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Yagni', url: 'https://martinfowler.com/bliki/Yagni.html', kind: 'article' },
      { title: 'Alistair Cockburn: Hexagonal architecture', url: 'https://alistair.cockburn.us/hexagonal-architecture/', kind: 'article' },
      { title: 'A Philosophy of Software Design, 2nd edition (Ousterhout)', kind: 'book', locator: 'Chapter 4, Modules Should Be Deep; Chapter 7, Different Layer, Different Abstraction' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['explanation', 'rubric', 'references', 'claims'], limitations: 'Mostly judgement. Spring proxies, YAGNI and hexagonal architecture were checked against documentation; the assessment of layers and the team advice are guidance, not verified fact. Ousterhout chapter locators were not checked.', fingerprint: '48661ee090fb85ce' },
  },
])
