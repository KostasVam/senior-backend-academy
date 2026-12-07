import { definePrimers } from '@/content/define'

export default definePrimers('design-patterns', [
  {
    subtopic: 'creational-structural',
    summary:
      'Creational patterns control how objects are created; structural patterns control how objects are composed. Their value is a shared vocabulary and a known trade-off, not the code shape. Experienced engineers already use many of them daily through frameworks, so the interview skill is recognizing the intent and telling look-alikes apart.\n\nMost confusion comes from patterns with the same shape and different intent: Adapter, Decorator, Proxy and Facade all wrap an object. The descriptions below are the working meanings used in practice, not quotations from the Gang of Four book.',
    keyPoints: [
      '**Factory Method** lets a subclass or a method decide which concrete type to create. **Abstract Factory** creates a family of related objects that must be used together. A plain static factory is simpler and often enough.',
      '**Builder** constructs a complex or immutable object step by step, avoiding long constructors and invalid half-built states. Use it when there are many optional parameters.',
      '**Singleton** guarantees one instance, but it is global state: it hides dependencies, makes tests interfere and is one per ClassLoader, not per cluster. Let the container manage a single scope instead: a Spring singleton bean is one per container.',
      '**Dependency Injection** supplies collaborators from outside. Prefer constructor injection, which makes dependencies explicit and objects immutable and easy to test. It is how most Singleton needs are met in Spring.',
      '**Adapter** converts one interface to another that the client expects. **Facade** gives a simpler interface over a subsystem. Neither adds behaviour; both change the shape that callers see.',
      '**Decorator** wraps an object with the same interface to add behaviour, and can be stacked (Java I/O streams). **Proxy** also has the same interface but controls access: lazy loading, security, caching, remote calls. Spring AOP and Hibernate\'s lazy loading use generated proxies.',
      'Tell them apart by intent: Adapter changes the interface, Decorator adds responsibilities, Proxy controls access, Facade simplifies a subsystem.',
    ],
    pitfalls: [
      'Using Singleton as a convenient global with mutable state. It creates hidden coupling and flaky tests, and stops being safe in a multi-instance deployment.',
      'Building abstract factory hierarchies for a type that has one implementation. The code pays for flexibility nobody uses.',
      'Calling any wrapper a Decorator or Proxy without checking whether it adds behaviour or controls access. In an interview the wrong label suggests a shallow understanding.',
      'Proxy-based behaviour surprises, such as a call from inside the same class bypassing the proxy and skipping the transactional or caching logic.',
      'Using the builder for objects with two fields.',
    ],
    interviewAngle:
      'Interviewers show a snippet or a problem and ask which pattern applies, or ask for the difference between two similar ones. A strong answer states the intent first, then the structure, then a real example from a library the candidate has used, and then when not to use it. It also names the drawback of Singleton and explains how dependency injection replaces it.',
    review: { status: 'draft', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'Spring singleton scope, constructor injection, proxies and self-invocation, Hibernate lazy loading and Java I/O wrappers were checked against documentation. The Gang of Four book could not be reached, so the factory, builder, adapter, facade, decorator and proxy descriptions are worded as common working meanings and are not attributed to the book or checked against its text.', fingerprint: '412164ab4fdefe8b' },
  },
  {
    subtopic: 'behavioral',
    summary:
      'Behavioural patterns distribute responsibility and communication between objects. They mostly replace conditionals and hard-wired calls with polymorphism: instead of a growing `if`/`switch`, behaviour is chosen, chained or triggered through an interface.\n\nStrategy, State and Template Method are easy to confuse because they all vary behaviour behind an interface. The difference is who decides, and when. The descriptions below are the working meanings used in practice, not quotations from the Gang of Four book.',
    keyPoints: [
      '**Strategy** encapsulates interchangeable algorithms behind one interface; the client or configuration selects one. In modern Java and Python a lambda or function often is the strategy.',
      '**State** lets an object change behaviour when its internal state changes. The state objects decide the transitions themselves, whereas with Strategy the client picks the algorithm.',
      '**Template Method** fixes the skeleton of an algorithm in a base class and lets subclasses fill in steps. It uses inheritance; Strategy achieves a similar end through composition and is usually more flexible.',
      '**Observer** notifies dependants of changes, decoupling the publisher from its subscribers. Watch for memory leaks from listeners never removed, ordering assumptions, and exceptions in one listener affecting others.',
      '**Command** turns a request into an object, enabling queues, logging, retry, undo and scheduling. Job queues and many message handlers are commands.',
      '**Chain of Responsibility** passes a request along handlers, each of which handles it or passes it on. Servlet filters and middleware pipelines are chains.',
      '**Specification** (Evans and Fowler) separates the statement of how to match a candidate from the candidate itself: an object with an `isSatisfiedBy(candidate)` test. Composite specifications combine tests with `and`, `or` and `not`. The paper lists selection, validation and building to order as uses.',
    ],
    pitfalls: [
      'Introducing Strategy for two cases that will never grow. A simple conditional is easier to read and to change.',
      'Observer chains where listeners trigger events that trigger other listeners. Control flow becomes invisible and cycles appear.',
      'Choosing Template Method and then growing a deep class hierarchy with overridden hooks. Prefer composition once variation has more than one axis.',
      'Using State with a boolean and a set of flags instead of explicit states, so illegal combinations exist and nothing checks transitions.',
      'Chains with no clear termination rule, so it is unclear whether a request can fall off the end unhandled.',
    ],
    interviewAngle:
      'Interviewers give a messy conditional or a workflow and ask how to restructure it. A strong answer names the pattern, explains why the alternatives fit worse (for example Strategy chosen by the client versus State driven by the object itself), shows how it is used in a framework the candidate knows, and says what it costs in indirection. It is willing to say that a conditional is fine.',
    review: { status: 'draft', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'The servlet FilterChain example was checked against the Jakarta Servlet 6.0 API and Specification against Evans and Fowler. The Gang of Four book was not reachable: the Strategy, State, Template Method, Observer, Command and Chain of Responsibility descriptions are common working meanings, not checked against its text. Strategy-as-lambda is judgement.', fingerprint: 'f82900a7c692cefb' },
  },
  {
    subtopic: 'applied-judgement',
    summary:
      'Enterprise patterns such as **Repository** and **Unit of Work** organize persistence logic around a domain model, and most backend frameworks already implement them. The more valuable skill at senior level is judgement: seeing which pattern a codebase is already using, choosing one only when a real force calls for it, and noticing overengineering.\n\nA pattern is a solution to a recurring problem in a context. Without the problem, it is only extra code.',
    keyPoints: [
      '**Repository** presents persistence as a collection of aggregate roots, hiding queries and mapping so the domain does not depend on storage. It is most useful where the domain has real rules and more than one way to load an aggregate.',
      '**Unit of Work** tracks the changes made during a business transaction and writes them together at commit. A Hibernate `Session` (the engine behind a JPA `EntityManager`) and a SQLAlchemy `Session` both act as a Unit of Work, with a first-level cache or identity map.',
      'A Spring Data repository is a data access interface whose implementation Spring Data generates as a proxy. Wrapping it in another repository interface is justified when the domain needs to be independent of the persistence technology, not by default.',
      'Pattern identification in an unfamiliar codebase: look at intent and relationships (who creates, who wraps, who is notified), not at class names. A class called `Manager` or `Helper` says nothing.',
      'Overengineering signs: an interface with one implementation and no test seam, a factory for one type, layers that only delegate, configuration for variation that never happened.',
      'Choose patterns by the force: a variation that exists today, a dependency that must be replaced in tests, a rule that needs reuse. Add the abstraction when the second case appears; speculation is expensive to remove.',
      'Patterns have costs: indirection, harder debugging, more code to read. A pattern that does not remove more complexity than it adds is a net loss.',
    ],
    pitfalls: [
      'Building a generic repository over every entity with `findAll`, `save` and `delete`, which only repeats the ORM API and leaks persistence behaviour into the domain.',
      'Ignoring that the ORM session is already a Unit of Work, and adding a second, hand-made one that fights it over flush and transaction boundaries.',
      'Applying a pattern because it appears in a book or because the interviewer might expect it, with no force that motivates it.',
      'Naming classes after patterns (`UserFactoryBuilderManager`) so the names say how and not what.',
      'Refusing any abstraction and then duplicating a switch statement through twenty places.',
    ],
    interviewAngle:
      'Interviewers present a design or a code review scenario and ask whether it is over- or under-engineered. A strong answer identifies the real force (or its absence), names the pattern in use and its cost, and proposes the smaller change. It shows awareness that frameworks already provide Unit of Work and repository-like behaviour, and treats patterns as a communication tool rather than a goal.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'Repository and Unit of Work follow Fowler\'s catalogue; the Hibernate Session, SQLAlchemy Session and Spring Data claims were checked against their documentation. The overengineering signs and when to add abstractions are judgement.', fingerprint: '3e8eb0ca064c7edf' },
  },
])
