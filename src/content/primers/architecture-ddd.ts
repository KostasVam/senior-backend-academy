import { definePrimers } from '@/content/define'

export default definePrimers('architecture-ddd', [
  {
    subtopic: 'design-principles',
    summary:
      'Design principles are heuristics for keeping change cheap. **Coupling** is how much one module must know about another, and **cohesion** is how closely the contents of a module belong together. Most principles, SOLID included, are ways of lowering coupling and raising cohesion, and they are judged by whether the next change touches one place or ten.\n\nThey are not rules to maximize. Applying them everywhere produces indirection with no benefit, so the useful skill is saying which one a piece of code violates and what that costs.',
    keyPoints: [
      '**Single Responsibility**: a module has one reason to change, meaning one actor (a group of stakeholders) that drives its changes, in Robert Martin\'s later wording. It is not "does one thing" in the sense of one method.',
      '**Open/Closed** (Meyer\'s phrase, as Martin presents it): modules are open for extension and closed for modification, so new behaviour comes from adding code rather than editing code that works. **Liskov Substitution**: a subtype must honour its base type\'s contract. Martin: derived classes must expect no more and promise no less. Liskov and Wing add that the supertype\'s invariants and history properties still hold.',
      '**Interface Segregation**: clients should not be forced to depend on interfaces they do not use, so clients should see cohesive interfaces rather than one "fat" one. **Dependency Inversion**: high-level modules should not depend on low-level modules, and both should depend on abstractions; details depend on abstractions, not the reverse.',
      'Dependency Inversion is not Dependency Injection. Inversion is about the direction of source dependencies: policy no longer depends on detail. Injection is one technique for supplying an implementation. In practice the abstraction usually sits with the high-level code, which is a design choice.',
      '**Composition over inheritance** is a widely used guideline, not a law. Inheritance couples a subclass to the superclass\'s implementation and fixes the relationship at compile time, while composition with delegation is usually more flexible and easier to test.',
      '**Separation of concerns** splits a system by reason for change (presentation, domain rules, persistence), while **high cohesion, low coupling** names the goal. Also know DRY, YAGNI and the maxim (from Sandi Metz) that duplication is far cheaper than the wrong abstraction.',
      'Signs of poor design: shotgun surgery (one change touches many classes), a god class, feature envy, and a base class whose subclasses override half of it to do nothing.',
    ],
    pitfalls: [
      'Splitting code into tiny classes and interfaces in the name of SRP and OCP, with a single implementation each. The result is more navigation and no more flexibility.',
      'Violating Liskov with a subclass that throws `UnsupportedOperationException` or tightens preconditions. Callers then need `instanceof` checks, and the abstraction is a lie.',
      'Deep inheritance hierarchies used for code reuse. A change in the base class breaks subclasses in distant packages.',
      'Removing duplication between two pieces of code that only look alike. They change for different reasons, and the shared abstraction then grows flags and conditionals.',
      'Treating the principles as a checklist for review comments, with no link to a concrete cost of change.',
    ],
    interviewAngle:
      'Interviewers show a class with mixed responsibilities or a hierarchy that misbehaves and ask what is wrong. A strong answer names the principle, shows the concrete pain it causes (a change that must touch several places, a test that needs a database), and proposes a minimal refactoring, often composition and a small interface. Staff-level answers also argue when not to apply a principle because the code is stable or the abstraction is speculative.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'OCP, LSP, ISP and DIP were checked against Martin\'s 1996 C++ Report articles (Internet Archive copies), LSP also against Liskov and Wing, TOPLAS 1994, section 5. SRP, YAGNI and the rest are in the batch file. Meyer\'s book was not read. Composition over inheritance, DRY, coupling and cohesion and the design smells are guidance or judgement.', fingerprint: '518ace0c8a3b6467' },
  },
  {
    subtopic: 'tactical-ddd',
    summary:
      'Tactical DDD is the set of building blocks for modelling the core domain in code: **entities**, **value objects**, **aggregates**, domain events, services and repositories. The goal is a model that protects business rules in one place, so invariants cannot be broken by whichever caller happens to reach the data.\n\nThe central idea is the **aggregate**: a cluster of objects treated as a unit for consistency, with one root that guards the invariants. Getting the aggregate boundary right matters more than any other tactical choice.',
    keyPoints: [
      'An **entity** has an identity that persists as its attributes change. A **value object** has no identity, is compared by its values, and is immutable; replace it rather than mutating it. Money, date ranges and addresses are typical value objects.',
      'An **aggregate** is a consistency boundary. All changes go through the **aggregate root**, which enforces invariants, and outside code holds references only to the root.',
      'Rules of thumb from Vernon\'s aggregate-design essays: keep aggregates small, modify one aggregate per transaction, and reference other aggregates by identity, not by object reference. Rules that span aggregates are made consistent eventually, for example through events. Break these rules only for a stated reason.',
      'A **domain event** records something that happened in the domain, named in the past tense (`OrderPlaced`). It lets other aggregates and contexts react without the originating aggregate knowing about them.',
      'A **domain service** holds domain logic that does not belong to one entity or value object. An **application service** orchestrates a use case: loads aggregates, calls domain behaviour, saves, publishes events, and manages the transaction, with no business rules of its own.',
      'A **repository** gives collection-like access to aggregate roots, one per aggregate, and hides persistence. It returns whole aggregates, so it does not expose partial loading of children.',
      'Avoid the **anemic domain model**, where entities are only getters and setters and all rules sit in services. Put behaviour next to the data it protects.',
    ],
    pitfalls: [
      'Making one huge aggregate that mirrors the database tables. Every update contends for the same lock or version, and the transaction is large.',
      'Holding object references between aggregates and loading a whole graph for one change. Use identifiers and let a query or event provide the other side.',
      'Treating every JPA entity as a DDD entity, with public setters. Invariants then live in the callers, and the model can be put into invalid states.',
      'Updating several aggregates in one transaction because it is convenient. It hides a boundary mistake and blocks later splitting into separate services.',
      'Putting business rules in the application service, leaving entities as data holders.',
    ],
    interviewAngle:
      'Interviewers give a domain (orders, bookings, accounts) and ask where the aggregate boundaries are. A strong answer starts from the invariants that must hold in one transaction, draws the boundary around exactly that, and references other aggregates by ID. It distinguishes entity from value object with a real example, and explains what happens across aggregates using domain events and eventual consistency.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'Checked against Evans\' DDD Reference (2015) and Vernon\'s Effective Aggregate Design Part II. The application-service role and the anemic-model advice are guidance (Fowler\'s AnemicDomainModel was read); the book chapters were not.', fingerprint: '211eecb0789ca0d6' },
  },
  {
    subtopic: 'boundaries',
    summary:
      'Strategic DDD is about where to draw boundaries. A **bounded context** is the area in which one model and one **ubiquitous language** apply; the same word (for example "customer" or "order") may legitimately mean different things in different contexts. Service boundaries drawn along these contexts produce services that change independently.\n\nBoundaries drawn along technical layers or database tables produce the opposite: services that must be deployed together and that share data, the distributed monolith.',
    keyPoints: [
      'A bounded context has its own model, language and ideally its own team and data. Drawing boundaries comes from the domain language and business capabilities, not from entity names or table structure.',
      '**Context mapping** describes how contexts relate: partnership, shared kernel (a small co-owned model), customer-supplier, conformist (accept the upstream model), anti-corruption layer, open host service with a published language, and separate ways.',
      'An **anti-corruption layer** translates between another system\'s model and yours, so a legacy or external model does not leak into the domain. It is the standard defence when integrating with something you cannot change.',
      'Subdomains: the core domain (the competitive advantage, so invest and build), generic subdomains (nothing specialised, so buy or use off the shelf) and supporting subdomains (needed, but not a differentiator; common usage, where Evans names only core and generic). Effort should follow this classification.',
      '**Database ownership**: each service owns its data and exposes it only through its API or events. Sharing a database couples services through the schema, and any change to a table becomes a cross-team change.',
      'The shared-database and the chatty-services signs: a service needs a synchronous call to many others to answer a request, a change requires coordinated releases, or two services write to the same table.',
      'Contexts can live inside a modular monolith. A context boundary does not require a network boundary.',
    ],
    pitfalls: [
      'Splitting into services per entity (a User service, an Order service, a Product service) and then needing all of them for every use case. Latency and failure coupling rise with no autonomy gained.',
      'One canonical enterprise model shared by all contexts. It becomes a negotiation among all teams and fits none of them.',
      'Sharing a database "temporarily" between services. The coupling becomes permanent, and the schema can no longer evolve.',
      'Skipping the anti-corruption layer when integrating a legacy or vendor system, so its terms and quirks spread through the new code.',
      'Treating a microservice as the bounded context by definition. A badly cut service is still a bad boundary.',
    ],
    interviewAngle:
      'Interviewers ask how to split a monolith or why a microservice design is painful. A strong answer finds the boundaries from language and business capability, explains that the same term can mean different things in different contexts, and shows how contexts integrate (events, published API, anti-corruption layer). It treats a shared database as a coupling to be removed, and describes how to migrate data ownership in steps.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'Context-map patterns and core and generic subdomains were checked against Evans\' DDD Reference; the supporting subdomain category is common usage, not in that reference. Database-ownership and distributed-monolith advice is judgement (Fowler\'s IntegrationDatabase was read).', fingerprint: 'e24abc82cae94bab' },
  },
  {
    subtopic: 'styles-evolution',
    summary:
      'An architectural style is a set of constraints that trade some freedom for some property: testability, independent deployment, auditability, scalability. None is best in general. The useful question is which forces the system actually has (team size, rate of change, scale, consistency needs, regulatory constraints) and which style answers them at an acceptable cost.\n\nArchitecture also changes with time. Decisions need to be recorded and revisited, and migrations are done in small steps while the system keeps running.',
    keyPoints: [
      '**Layered** architecture separates presentation, business and data, and in its classic form dependencies point down to the data layer. **Hexagonal** (ports and adapters) and **clean** architecture invert this: the domain sits in the centre, depends on nothing, and infrastructure plugs in through interfaces it defines.',
      'A **modular monolith** has strong module boundaries in one deployable unit. **Microservices** add independent deployment and scaling at the price of network failures, distributed data, operational overhead and the need for team and platform maturity.',
      '**Vertical slices** organize code by feature instead of by technical layer, so a change stays in one place and each slice can choose its own approach.',
      '**CQRS** separates the model for writes from the model for reads, and can use different stores for each. It does not require event sourcing. The cost is eventual consistency between sides and more moving parts.',
      '**Event sourcing** stores the sequence of events as the source of truth and derives the state by replay, with snapshots for speed. It gives a full audit trail and temporal queries, but makes event schema evolution, deletion (personal data) and querying harder.',
      'The **Strangler Fig** pattern migrates incrementally: route some traffic to new code behind a facade, grow the new system, and retire the old, rather than rewrite and cut over at once.',
      'Record decisions in **ADRs** (context, decision, consequences). **Evolutionary architecture** uses automated fitness functions to check properties such as dependency rules and latency. Technical debt is a deliberate or accidental trade, tracked and paid with interest in mind.',
    ],
    pitfalls: [
      'Adopting microservices for a small team and a single product. The team then spends its time on deployment, tracing and data consistency, and delivery slows down.',
      'Using event sourcing or CQRS as a default for ordinary CRUD. The complexity is paid in full and the benefit is never used.',
      'Drawing hexagonal diagrams while the domain classes still import framework and persistence annotations everywhere. The dependency rule is violated in the code.',
      'A big-bang rewrite. It freezes features, lags behind the old system, and has no value until the end.',
      'Keeping architecture decisions only in people\'s heads, so nobody can tell later whether a constraint still applies.',
    ],
    interviewAngle:
      'Interviewers ask which style you would choose and when you would change it. A strong answer ties each style to the forces it answers, states the cost in plain terms, and prefers the simplest option that works, often a well-structured modular monolith. It describes an incremental migration (strangler, with the measure of success) and how the decision is recorded and revisited. Staff-level answers cover team topology and the cost of operating the result.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'Hexagonal, clean, CQRS, event sourcing, Strangler Fig, ADR and fitness-function claims were checked against the sources in the batch file. Modular monolith, vertical slices and the comparison of styles are judgement and were not verified.', fingerprint: '479aaa61b30ad242' },
  },
])
