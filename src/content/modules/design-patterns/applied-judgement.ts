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
        text: 'A bean with `@Transactional` methods is handed to its callers as a proxy object, which begins and completes the transaction around a call to the real bean.',
        rationale:
          'Correct. Spring creates a JDK dynamic proxy or a generated subclass that exposes the same type as the target and intercepts calls. This is the Proxy pattern, and it is why only calls that arrive through the proxy are transactional.',
      },
      {
        id: 'template',
        text: '`JdbcTemplate.query(sql, rowMapper)` keeps the fixed steps (obtain connection, execute, iterate, translate exceptions, release) and takes the varying step as a callback object.',
        rationale:
          'Correct. It serves the purpose of Template Method, a fixed skeleton with a variable step, but supplies the variable step by composition (a callback) instead of by subclassing.',
      },
      {
        id: 'factory-bean',
        text: 'A `FactoryBean<T>` is a bean whose purpose is to create another object: the container exposes the result of `getObject()`, not the factory itself, under the bean name.',
        rationale:
          'Correct. It is a factory plugged into the container, used when constructing an object needs code that a plain bean definition cannot express.',
      },
      {
        id: 'observer',
        text: '`ApplicationEventPublisher` together with `@EventListener` methods is an Observer implementation: the publishing bean has no reference to the beans that react.',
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
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
