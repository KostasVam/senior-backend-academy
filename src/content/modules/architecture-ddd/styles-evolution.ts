import { code, defineQuestions } from '@/content/define'

export default defineQuestions('architecture-ddd', 'styles-evolution', [
  {
    id: 'arch-styles-001',
    tags: ['hexagonal-architecture', 'ports-and-adapters', 'dependency-inversion', 'dependency-rule'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Dependency direction in a service that claims to be hexagonal',
    prompt:
      'The team describes this code as hexagonal (ports and adapters): the `domain` and `application` packages are the core, and `infrastructure.jpa` is a persistence adapter.\n\nWhich change brings the source-code dependencies in line with that description?',
    exhibits: [
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        title: 'Application service and persistence adapter',
        code: code`
          // com/example/lending/application/SubmitApplicationService.java
          package com.example.lending.application;

          import com.example.lending.domain.LoanApplication;
          import com.example.lending.infrastructure.jpa.LoanApplicationEntity;
          import com.example.lending.infrastructure.jpa.LoanApplicationJpaRepository;

          public class SubmitApplicationService {
              private final LoanApplicationJpaRepository repository;

              public SubmitApplicationService(LoanApplicationJpaRepository repository) {
                  this.repository = repository;
              }

              public void submit(LoanApplication application) {
                  application.submit();
                  repository.save(LoanApplicationEntity.from(application));
              }
          }

          // com/example/lending/infrastructure/jpa/LoanApplicationJpaRepository.java
          package com.example.lending.infrastructure.jpa;

          public interface LoanApplicationJpaRepository
                  extends JpaRepository<LoanApplicationEntity, UUID> {
          }
        `,
      },
    ],
    options: [
      {
        id: 'port',
        text: 'Declare a `LoanApplications` interface in the core, using domain types only, and have a class in `infrastructure.jpa` implement it for the service to call.',
        rationale:
          'Correct. The core defines what it needs (a port) and the adapter implements it. At run time the call still flows from the service to the adapter, but the compile-time dependency now points from the adapter to the core.',
      },
      {
        id: 'move-in',
        text: 'Move `LoanApplicationJpaRepository` and `LoanApplicationEntity` into the `application` package, so that nothing is imported from `infrastructure.jpa`.',
        rationale:
          'The imports disappear, but the core now contains the JPA mapping and a Spring Data interface. The dependency on persistence technology has been relocated into the core, not inverted.',
      },
      {
        id: 'facade',
        text: 'Add an `ApplicationPersistenceFacade` class in `infrastructure.jpa` that hides the repository and the entity, and inject that facade into the service.',
        rationale:
          'The service would import the facade from the infrastructure package, so the core still depends on the adapter. Hiding details behind a class owned by the outer layer does not change the direction.',
      },
      {
        id: 'setter',
        text: 'Keep the imports and inject the repository through an `@Autowired` setter, so that the service is no longer constructed with an infrastructure type.',
        rationale:
          'How the object is wired at run time has no effect on what the source file depends on. The field and the imports still name infrastructure types.',
      },
      {
        id: 'extend',
        text: 'Have `LoanApplication` extend `LoanApplicationEntity`, so the service can pass the domain object straight to the repository without a separate mapping step.',
        rationale:
          'This makes the domain model itself depend on the persistence adapter, which is the strongest form of the violation.',
      },
    ],
    answer: 'port',
    explanation:
      'In hexagonal and clean architecture the rule is about **source-code dependencies**: they point inward, towards the core. The core may not name anything that belongs to an adapter or a framework.\n\nHere `SubmitApplicationService` imports two types from `infrastructure.jpa`. The core therefore cannot be compiled, tested or reasoned about without the JPA adapter, and a change to the entity mapping can force a change in the use case.\n\nThe remedy is dependency inversion. The core declares a **port**, an interface in its own vocabulary:\n\n```java\npackage com.example.lending.application;\n\npublic interface LoanApplications {\n    void save(LoanApplication application);\n}\n```\n\nThe adapter implements it and does the mapping to `LoanApplicationEntity` internally. A composition root, typically the Spring configuration, connects the two. The flow of control at run time is unchanged (service calls adapter); the direction of the compile-time dependency is reversed (adapter depends on core).\n\nA practical test: can the `domain` and `application` packages be compiled with no persistence library on the classpath?',
    productionImplications:
      'Dependency direction erodes one import at a time, so it has to be checked automatically. An architecture test (for example an ArchUnit rule that nothing in `..domain..` or `..application..` depends on `..infrastructure..`) or separate build modules make a violation fail the build. The benefit is practical: use cases can be tested with in-memory implementations of the ports, and a persistence change stays inside the adapter. The cost is a mapping layer between domain objects and entities, which is real work and a source of bugs. For a simple CRUD service that cost may exceed the benefit, and saying so is a legitimate design position.',
    misconceptions: [
      {
        claim: 'Using dependency injection means the dependencies already point the right way.',
        correction:
          'Injection decides who creates and supplies an object. The dependency rule is about which types a source file names. A class can be injected with a concrete infrastructure type and still violate the rule.',
      },
      {
        claim: 'Hexagonal architecture means the core never calls the database.',
        correction:
          'At run time the core calls the database through a port all the time. What the core must not have is a compile-time dependency on the adapter that implements that port.',
      },
    ],
    modelAnswer:
      'The application service imports the JPA repository and the JPA entity from the infrastructure package, so the core depends on the adapter, which is the wrong way round. I would declare a port in the core, an interface like LoanApplications with a save method that takes the domain object, and have a class in the JPA package implement it and do the entity mapping there. The service then only knows the port. At run time the call goes the same way as before, but the compile-time dependency is inverted. Moving the JPA types into the application package would only hide the problem, and a facade owned by infrastructure still makes the core import infrastructure. I would lock the rule in with an architecture test.',
    followUps: [
      {
        prompt: 'What is the difference between a driving (primary) and a driven (secondary) port? Give one example of each for this service.',
        difficulty: 'intermediate',
        keyPoints: [
          'A driving port is how the outside invokes the core: the use-case interface called by a REST controller or message listener',
          'A driven port is what the core needs from the outside: persistence, a credit-bureau client, a clock',
          'Driving adapters call the core; driven adapters are called by the core and implement its interfaces',
          'Both kinds of adapter depend on the core, never the reverse',
        ],
      },
      {
        prompt: 'When is the separate domain model plus mapping layer not worth its cost?',
        difficulty: 'advanced',
        keyPoints: [
          'CRUD-dominated services with little behaviour: the domain objects would mirror the entities field by field',
          'The mapping code becomes the main source of defects and review effort',
          'A pragmatic middle ground keeps the port but lets JPA-annotated classes serve as the domain model',
          'The decision should follow the amount of domain logic and its expected lifetime, not a blanket rule',
        ],
      },
    ],
    prerequisites: ['Dependency inversion principle', 'Java packages and imports'],
    versions: [],
    references: [
      { title: 'Alistair Cockburn: Hexagonal Architecture', url: 'https://alistair.cockburn.us/hexagonal-architecture/', kind: 'article' },
      { title: 'Robert C. Martin: The Clean Architecture', url: 'https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html', kind: 'article' },
      { title: 'ArchUnit', url: 'https://www.archunit.org/', kind: 'official' },
    ],
    hints: ['Look at the import statements of the application service.', 'Which package should own the abstraction that the service calls?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-styles-002',
    tags: ['strangler-fig', 'legacy-migration', 'incremental-migration', 'dark-launch'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Extracting statement generation with the Strangler Fig approach',
    prompt:
      'A billing monolith is being replaced incrementally using the Strangler Fig approach. The team has chosen statement generation as the first capability to move. Clients currently call the monolith directly.\n\nPut the steps in an order in which every step can be verified and reversed before the next one starts.',
    items: [
      {
        id: 'facade',
        text: 'Place a routing facade in front of the monolith that forwards every request to it unchanged, and point all clients at the facade.',
      },
      {
        id: 'build',
        text: 'Implement statement generation in a new service with its own data store, deployed behind the facade but receiving no traffic.',
      },
      {
        id: 'sync',
        text: 'Fill the new service\'s store: backfill existing statement data and keep it updated with ongoing changes from the monolith.',
      },
      {
        id: 'shadow',
        text: 'Mirror live statement requests to the new service and compare its results with the monolith\'s, while clients still receive the monolith\'s responses.',
      },
      {
        id: 'switch',
        text: 'Change the facade\'s route so that statement requests are answered by the new service, a small share first, keeping the monolith path available for rollback.',
      },
      {
        id: 'remove',
        text: 'Delete the statement code and tables from the monolith.',
      },
    ],
    order: ['facade', 'build', 'sync', 'shadow', 'switch', 'remove'],
    explanation:
      'The Strangler Fig approach replaces a system piece by piece behind a stable entry point, so that the old and the new run side by side and traffic moves gradually.\n\n1. **Facade first.** Nothing can be rerouted until there is a place to route. Introducing it as a pure pass-through is a change with no functional effect, which makes it easy to verify on its own.\n2. **Build the new implementation dark.** It is deployed and reachable through the facade, but no client depends on it.\n3. **Give it data.** A capability is not migrated until its data is. The new store needs history and a feed of ongoing changes, otherwise its answers cannot match.\n4. **Shadow and compare.** Real requests are mirrored; clients still get the monolith\'s answer. Differences are found without customer impact. This needs the data from the previous step.\n5. **Switch the route gradually.** The monolith path still exists, so rollback is a routing change.\n6. **Remove the old code and tables last.** This is the only irreversible step, and it is the one teams skip. Until it is done there are two implementations to maintain.\n\nThen the cycle repeats for the next capability.',
    productionImplications:
      'The two usual failure modes are data and stalling. Data: while both implementations exist, exactly one of them must be the system of record for each piece of data at any moment, and the direction of synchronisation flips at the switch. Decide that explicitly, including how a rollback after the switch handles writes that the new service has already accepted. Stalling: migrations lose funding after the easy capabilities are moved, leaving a facade, a half-empty monolith and permanent synchronisation jobs. Counter it by choosing slices that deliver value on their own, by tracking the share of traffic and code still in the monolith, and by treating the removal step as part of the definition of done.',
    misconceptions: [
      {
        claim: 'Strangler Fig means building the new system alongside the old one and switching over when it is complete.',
        correction:
          'That is a big-bang rewrite with a late cutover. The defining property of the Strangler Fig is that traffic moves capability by capability, each one in production before the next starts.',
      },
      {
        claim: 'Once traffic is routed to the new service, the migration of that capability is finished.',
        correction:
          'Until the old code and its data are removed, both must be kept working and consistent. The capability is finished when the monolith no longer contains it.',
      },
    ],
    modelAnswer:
      'I start with a facade in front of the monolith that only passes requests through, because I need a place to route before I can reroute anything, and a pass-through is easy to verify. Then I build statement generation in a new service behind that facade with no traffic. Next comes the data: backfill history and feed ongoing changes, since the new service cannot give matching answers without it. Then I mirror real requests, compare results and fix differences while customers still get the monolith\'s response. When the comparison is clean I move the route gradually, with the old path as rollback. Finally I delete the code and tables from the monolith, which is the step that actually ends the migration of this capability.',
    followUps: [
      {
        prompt: 'How do you choose which capability to extract first?',
        difficulty: 'intermediate',
        keyPoints: [
          'A clear seam: few inbound calls and little shared data',
          'Enough business value or pain relief to justify the effort and keep sponsorship',
          'Low risk for the first slice, so the team can prove the pipeline, routing and comparison tooling',
          'Avoid the core with the hardest consistency requirements until the approach is proven',
        ],
      },
      {
        prompt: 'Statement generation also writes data. How do you handle writes during the shadow phase and at the switch?',
        difficulty: 'advanced',
        keyPoints: [
          'During shadowing, the new service\'s writes must have no external effect: no emails, no ledger postings, a separate store',
          'Exactly one system of record at any time; the synchronisation direction reverses at the switch',
          'After the switch, changes flow back to the monolith for as long as other monolith code reads that data',
          'Rollback after the switch must account for writes accepted by the new service, which is why the reverse feed is built before switching',
        ],
      },
    ],
    prerequisites: ['Reverse proxies and routing', 'Data migration basics'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Strangler Fig Application', url: 'https://martinfowler.com/bliki/StranglerFigApplication.html', kind: 'article' },
      { title: 'Microservices.io: Strangler application', url: 'https://microservices.io/patterns/refactoring/strangler-application.html', kind: 'article' },
      { title: 'Monolith to Microservices (Newman)', kind: 'book', locator: 'Chapter 3, Pattern: Strangler Fig Application' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-styles-003',
    tags: ['modular-monolith', 'microservices', 'architecture-decision', 'trade-offs', 'adr'],
    difficulty: 'expert',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'Modular monolith or microservices for a 24-engineer product',
    prompt:
      'Orchard Fleet sells fleet-maintenance software. Twenty-four engineers in three teams work on one Spring Boot monolith with a single PostgreSQL database, released weekly.\n\nThe pain points: the build takes 35 minutes; modules call each other\'s internal classes and tables freely, so changes have unexpected side effects; heavy reporting queries have twice exhausted the connection pool and taken workshop booking down with them; and the telematics ingestion endpoint receives about fifty times the traffic of everything else combined.\n\nThe CTO proposes moving to microservices: roughly fifteen services within six months.\n\nCompare the realistic options, recommend one, and say what evidence would change your recommendation.',
    rubric: [
      { id: 'diagnose', text: 'Separates the four problems (build time, internal coupling, runtime isolation of reporting, scaling profile of ingestion) and maps each to what actually addresses it', weight: 3, level: 'must' },
      { id: 'modular-monolith', text: 'Explains what a modular monolith provides (enforced boundaries, module-owned data, local transactions, one deployment) and what it does not (independent deployment and scaling, process-level fault isolation)', weight: 3, level: 'must' },
      { id: 'microservice-costs', text: 'Names the costs of microservices concretely: partial failure, distributed data consistency, platform and observability effort, contract versioning, on-call load', weight: 3, level: 'must' },
      { id: 'proportion', text: 'Relates the number of services to the number of teams and their capacity to operate them; questions fifteen services for three teams', weight: 2, level: 'senior' },
      { id: 'selective', text: 'Recommends targeted extraction where the forces justify it (ingestion for scaling, reporting on a replica or separate store) instead of uniform decomposition', weight: 2, level: 'senior' },
      { id: 'boundaries-first', text: 'Argues that boundaries should be established and proven in-process before a network is put between them', weight: 2, level: 'senior' },
      { id: 'enforcement', text: 'Names enforcement mechanisms: architecture tests, build modules, module-specific schemas or database roles', weight: 1, level: 'senior' },
      { id: 'delivery-risk', text: 'Addresses the risk of a six-month restructuring and proposes an incremental path that keeps delivering product value', weight: 2, level: 'staff' },
      { id: 'evidence', text: 'States the evidence that would change the recommendation: team growth, release contention, differing availability or compliance needs per module', weight: 2, level: 'staff' },
      { id: 'record', text: 'Proposes recording the decision, the alternatives and the measurable outcomes in an architecture decision record', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Declares microservices, or monoliths, to be the right answer in general',
      'Treats microservices as the fix for tangled code without explaining how the tangle would not simply become tangled remote calls',
      'Ignores the difference between the ingestion and reporting problems and the coupling problem',
      'Accepts fifteen services in six months without discussing team capacity or operational prerequisites',
      'Gives a recommendation with no conditions under which it would change',
    ],
    explanation:
      'The four pain points have different causes and different remedies, and only some of them point towards separate deployables.\n\n- **Internal coupling** is a modularity problem. Putting a network between tangled modules does not untangle them; it turns method calls into remote calls and joins into data-consistency problems. The remedy is boundaries: public module APIs, private internals, module-owned tables, enforced by the build.\n- **Build time** is addressed by build modularisation, caching and test selection. Fifteen repositories also shorten builds, at a much higher price.\n- **Reporting taking down booking** is a resource-isolation problem. A separate connection pool and a read replica, or a dedicated reporting store, isolate it without changing the architecture style.\n- **Ingestion at fifty times the traffic** is a real case for a separate deployable: a different scaling profile, a narrow interface and little shared state.\n\nThe options, compared:\n\n- **Stay as is**: no migration cost, and every problem remains.\n- **Modular monolith**: fixes coupling and build time, keeps local transactions and simple operations. It does not give independent release or scaling per module.\n- **Microservices throughout**: independent deployment and scaling for every part, at the cost of distributed failure modes, cross-service consistency, a platform to run it and contracts to version. With three teams, fifteen services means five per team to build, deploy, monitor and carry on call.\n- **A mix**: a modular monolith plus one or two extracted services where the forces are strong.\n\nFor this company, a defensible recommendation is the mix: modularise the monolith, isolate reporting onto a replica with its own pool, extract ingestion. The modular monolith also keeps the microservices option open, because proven module boundaries are the prerequisite for a later extraction.\n\nThis is a judgement, not a theorem. It would change if the organisation grew to many teams contending for one release, if modules needed different availability or compliance regimes, or if weekly release became a business constraint that modularity could not remove.',
    productionImplications:
      'Each option changes what has to be operated. A modular monolith keeps one deployment, one database and stack traces that cross module boundaries, but a memory leak or a pool exhaustion in one module still affects all of them unless resources are partitioned deliberately. Each extracted service adds a pipeline, dashboards, alerts, an on-call surface and a contract to keep compatible; calls that were in-process now need timeouts, retries and idempotency. A useful discipline is to define the measures before starting, such as build time, lead time for changes, change failure rate and the number of incidents caused by cross-module effects, and to review the decision against them after a fixed period.',
    misconceptions: [
      {
        claim: 'Microservices fix a tangled codebase.',
        correction:
          'They make the tangle more expensive. The discipline that keeps services decoupled is the same discipline that keeps modules decoupled; without it the result is a distributed monolith.',
      },
      {
        claim: 'A modular monolith is just a monolith with packages.',
        correction:
          'The difference is enforcement: modules expose explicit APIs, own their data, and the build fails when another module reaches into internals. Packages by convention do not survive deadlines.',
      },
      {
        claim: 'Scaling one hot endpoint requires splitting the whole system.',
        correction: 'One component with a different load profile can be extracted on its own. The rest of the system does not need to follow.',
      },
    ],
    modelAnswer:
      'I would first separate the problems, because they do not have one cause. The side effects come from missing module boundaries. The build time is a build-structure problem. Reporting taking down booking is resource isolation. And ingestion at fifty times the traffic is a genuinely different scaling profile.\n\nMicroservices throughout would address all four, but at a price that three teams would feel every day: fifteen pipelines and on-call surfaces, remote calls where there were method calls, and consistency across databases where there were transactions. And it does not untangle anything by itself; tangled modules become tangled services.\n\nSo my recommendation is a mix. Turn the monolith into a modular one, with explicit module APIs, module-owned tables and a build that fails on violations; that fixes the side effects and lets me modularise the build. Move reporting to a read replica with its own pool. Extract ingestion as a separate service, because it has a narrow interface and a clear reason to scale alone. All of that can be delivered in slices while features continue.\n\nI would write this up as a decision record with the alternatives and with measures such as build time, lead time and cross-module incidents. What would change my mind: growth to many teams blocking each other on one release, a module that needs a different availability or compliance regime, or evidence after a few months that module boundaries alone are not reducing the pain.',
    followUps: [
      {
        prompt: 'How do you stop module boundaries inside a monolith from eroding over time?',
        difficulty: 'advanced',
        keyPoints: [
          'Make violations fail the build: architecture tests, separate build modules or the Java module system',
          'Each module exposes a small public API package; everything else is internal',
          'Module-owned tables enforced with separate schemas and database roles, no cross-module joins',
          'Communication between modules through the public API or in-process events',
          'Review the dependency graph regularly and treat cycles as defects',
        ],
        modelAnswer:
          'By making the boundary something the build checks and not something people remember. Each module has a public API package and internal packages, and an architecture test or the build-module structure fails compilation when another module imports an internal class. Data follows the same rule: each module has its own schema and its own database role, so a cross-module join is not possible by accident. Modules talk through the public API or through in-process events. I would also put the module dependency graph in front of the team regularly, because a cycle that appears is the first sign of erosion, and it is cheap to fix in the week it appears and expensive a year later.',
      },
      {
        prompt:
          'For reporting, a colleague proposes "CQRS with event sourcing". How do you respond?',
        difficulty: 'advanced',
        keyPoints: [
          'CQRS and event sourcing are independent: a separate read model can be fed from state changes without storing events as the source of truth',
          'Reporting needs a read-optimised store, which a replica, materialised views or a projection fed by events or change data capture can provide',
          'Event sourcing adds costs: event schema evolution, rebuilding projections, snapshots, eventual consistency on every read, erasure of personal data in an immutable log',
          'Event sourcing earns its cost where the history itself is a requirement, such as audit or temporal queries',
        ],
        modelAnswer:
          'I would split the proposal in two, because they are separate decisions. Having a read model for reporting that is separate from the write model is reasonable here, and I can get it cheaply: a read replica, materialised views, or a projection fed by events or change data capture. That is CQRS in the useful sense and it does not require event sourcing. Event sourcing means the events become the source of truth for the write side. That brings real costs: versioning events forever, rebuilding projections, snapshots, eventual consistency everywhere, and handling erasure in an append-only log. I would only take those on for a part of the domain where the full history is itself a requirement, like an audit-critical ledger. Reporting does not need it.',
      },
      {
        prompt: 'Two years later the company has 120 engineers in 14 teams. What would make you extract more services, and in what order?',
        difficulty: 'expert',
        keyPoints: [
          'The trigger is contention: teams queueing on one release, one pipeline and one on-call rotation',
          'Extract along module boundaries that have proven stable, with low change coupling to the rest',
          'Start with modules whose teams are most blocked or whose runtime needs differ most',
          'Separate the data before or together with the code; a service on a shared schema is not independent',
          'Invest in the platform first: paved deployment path, observability, contract testing',
        ],
        modelAnswer:
          'At that size the force that matters is team contention. If fourteen teams queue on one release train and one incident affects everyone, independent deployability starts to pay for itself. I would look at the data I have by then: which modules have stable boundaries and rarely change together with others, which teams are blocked most often, and which modules have different runtime needs. Those go first. I would move the data with the code, since a service that still shares the schema cannot release alone. Before the second or third extraction I would make sure there is a paved path: a standard pipeline, tracing, alerting and contract tests, because otherwise every team reinvents them. And I would keep the modules that always change together in one deployable, even at that size.',
      },
    ],
    prerequisites: ['Coupling and cohesion', 'Deployment and operations basics', 'Distributed-system failure modes'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Monolith First', url: 'https://martinfowler.com/bliki/MonolithFirst.html', kind: 'article' },
      { title: 'Martin Fowler: Microservice Premium', url: 'https://martinfowler.com/bliki/MicroservicePremium.html', kind: 'article' },
      { title: 'Martin Fowler: Microservice Prerequisites', url: 'https://martinfowler.com/bliki/MicroservicePrerequisites.html', kind: 'article' },
      { title: 'Spring Modulith reference documentation', url: 'https://docs.spring.io/spring-modulith/reference/', kind: 'official' },
      { title: 'Martin Fowler: CQRS', url: 'https://martinfowler.com/bliki/CQRS.html', kind: 'article' },
      { title: 'Michael Nygard: Documenting Architecture Decisions', url: 'https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions', kind: 'article' },
    ],
    estimatedSeconds: 900,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-styles-004',
    tags: ['legacy-modernisation', 'strangler-fig', 'branch-by-abstraction', 'parallel-run', 'change-data-capture'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Naming the techniques in a modernisation programme',
    prompt:
      'A modernisation programme for an insurer\'s policy system uses several techniques. Match each situation with the technique it describes. Two techniques are not used.',
    left: [
      {
        id: 'route',
        text: 'Clients reach the legacy system through a proxy. Requests for one capability at a time are rerouted to new services until the old code for that capability can be deleted.',
      },
      {
        id: 'abstraction',
        text: 'Inside one codebase, every caller of the premium calculator is moved behind an interface. A new implementation is built behind it and switched on with a toggle, while everyone keeps committing to the main branch.',
      },
      {
        id: 'parallel',
        text: 'For two monthly cycles, both the old and the new system calculate every renewal premium. Only the old result is used, and differences are investigated each day.',
      },
      {
        id: 'cdc',
        text: 'A new service needs to know about every policy the legacy system changes, but the legacy code cannot be modified. Changes are read from the database\'s transaction log and published as events.',
      },
      {
        id: 'expand',
        text: 'A column is renamed by adding the new column, writing to both, moving readers over, and finally removing the old column, so that each deployment stays compatible with the one before.',
      },
    ],
    right: [
      { id: 'strangler', text: 'Strangler Fig' },
      { id: 'bba', text: 'Branch by Abstraction' },
      { id: 'parallel-run', text: 'Parallel run' },
      { id: 'cdc', text: 'Change data capture' },
      { id: 'expand-contract', text: 'Parallel change (expand and contract)' },
      { id: 'big-bang', text: 'Big-bang rewrite with a cutover weekend' },
      { id: 'acl', text: 'Anti-corruption layer' },
    ],
    pairs: {
      route: 'strangler',
      abstraction: 'bba',
      parallel: 'parallel-run',
      cdc: 'cdc',
      expand: 'expand-contract',
    },
    explanation:
      '- **Strangler Fig** replaces a system capability by capability behind a routing layer that clients already use, until the old system is gone. It works at the level of requests between systems.\n- **Branch by Abstraction** does the same inside one codebase: an abstraction is introduced over the existing implementation, callers move to it, a new implementation is built behind it, and a toggle switches over. It avoids long-lived branches, so everyone keeps integrating on main.\n- **Parallel run** executes old and new implementations on the same real inputs and compares the results, while only the old result counts. It is the strongest evidence that a reimplementation behaves the same, and it finds the cases nobody wrote down.\n- **Change data capture** reads committed changes from the database\'s log (for example with Debezium) and turns them into events, without modifying the application that wrote them. It is the usual way to get events out of a legacy system you cannot change.\n- **Parallel change** (expand and contract) makes a breaking change to an interface or schema in compatible steps: expand to support old and new, migrate users, contract by removing the old.\n\nNot used: a **big-bang rewrite** switches everything at once, which none of these situations do, and an **anti-corruption layer** translates between models at a boundary, which is often used alongside these techniques but is not what any of the situations describes.',
    productionImplications:
      'These techniques are complementary and a real programme uses most of them: a strangler facade at the edge, branch by abstraction for logic deep inside the monolith, CDC to feed new services, parallel runs before each cutover, and expand-and-contract for every schema change along the way. Each brings temporary machinery (proxies, toggles, comparison jobs, dual columns) that must be removed when its job is done, or the transitional architecture becomes permanent. Track that machinery explicitly, for example as a list of toggles and sync jobs with owners and removal dates.',
    misconceptions: [
      {
        claim: 'Strangler Fig and Branch by Abstraction are the same technique.',
        correction:
          'Both replace a capability incrementally. Strangler Fig intercepts calls between systems, typically at the network edge; Branch by Abstraction works inside one codebase through an interface and a toggle.',
      },
      {
        claim: 'A parallel run is the same as a canary release.',
        correction:
          'In a canary release, some users receive the new system\'s results. In a parallel run, everyone receives the old system\'s results and the new results are only compared.',
      },
    ],
    modelAnswer:
      'Rerouting one capability at a time through a proxy is Strangler Fig. Moving callers behind an interface and switching implementations with a toggle on main is Branch by Abstraction. Computing every premium in both systems but using only the old result is a parallel run. Reading the transaction log because the legacy code cannot change is change data capture. And add, dual-write, migrate, remove for a column is parallel change, expand and contract. The big-bang rewrite is the thing all of these avoid, and an anti-corruption layer is a translation boundary, not any of these situations.',
    followUps: [
      {
        prompt: 'In a parallel run of premium calculation, the results differ for 0.3% of renewals. How do you work through the differences?',
        difficulty: 'advanced',
        keyPoints: [
          'Categorise differences by cause, not one by one: rounding, missing rules, data mapping, real legacy bugs',
          'Decide for each category whether the new system should replicate the legacy behaviour or the legacy behaviour is wrong, with the business',
          'Record accepted differences explicitly so the comparison can filter them',
          'Define an exit criterion, such as zero unexplained differences over a full cycle',
        ],
      },
    ],
    prerequisites: ['Incremental migration', 'Feature toggles'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Strangler Fig Application', url: 'https://martinfowler.com/bliki/StranglerFigApplication.html', kind: 'article' },
      { title: 'Martin Fowler: Branch By Abstraction', url: 'https://martinfowler.com/bliki/BranchByAbstraction.html', kind: 'article' },
      { title: 'Danilo Sato: Parallel Change', url: 'https://martinfowler.com/bliki/ParallelChange.html', kind: 'article' },
      { title: 'Debezium documentation', url: 'https://debezium.io/documentation/reference/stable/index.html', kind: 'official' },
      { title: 'Monolith to Microservices (Newman)', kind: 'book', locator: 'Chapter 3, Splitting the Monolith: Parallel Run, Branch by Abstraction, Change Data Capture' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-styles-005',
    tags: ['branch-by-abstraction', 'legacy-modernisation', 'feature-toggles', 'trunk-based-development'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Replacing a tax engine inside a monolith without a long-lived branch',
    prompt:
      'Tax calculation in a monolith is implemented by `LegacyTaxCalculator`, called directly from 30 places. The team will replace it with a call to a new tax service, using Branch by Abstraction. Everyone keeps merging to the main branch daily, and every intermediate state must be releasable without changing behaviour until the switch.\n\nPut the steps in order.',
    items: [
      {
        id: 'seam',
        text: 'Introduce a `TaxCalculator` interface, with `LegacyTaxCalculator` as its first implementation.',
      },
      {
        id: 'callers',
        text: 'Change all 30 call sites to depend on `TaxCalculator` instead of the legacy class.',
      },
      {
        id: 'new-impl',
        text: 'Add a second implementation that calls the tax service, and a toggle that selects between the two implementations for every caller, set to legacy.',
      },
      {
        id: 'switch',
        text: 'Turn the toggle towards the new implementation for a small share of traffic, then for all, keeping the legacy implementation for rollback.',
      },
      {
        id: 'delete',
        text: 'Delete `LegacyTaxCalculator` and the toggle.',
      },
      {
        id: 'inline',
        text: 'If no second implementation is expected any more, consider inlining the interface.',
      },
    ],
    order: ['seam', 'callers', 'new-impl', 'switch', 'delete', 'inline'],
    explanation:
      'Branch by Abstraction replaces a component in place, on the main branch, in steps that each keep the system working.\n\n1. **Create the abstraction** around the existing behaviour. Nothing changes functionally.\n2. **Move callers onto it.** This can take many small commits; each is a pure refactoring. The toggle in the next step selects the implementation for every caller, so all callers must be on the abstraction first.\n3. **Build the new implementation behind the abstraction**, merged but switched off. It ships to production dark, which exposes integration problems early.\n4. **Switch gradually** with the toggle. Rollback is a configuration change. This is the first step that changes behaviour.\n5. **Remove the old implementation and the toggle.** Until this is done, two implementations must be kept correct.\n6. **Optionally remove the abstraction** if it no longer serves a purpose. Often it is worth keeping, for example as the port to the external tax service.\n\nCompared with a feature branch that lives for months, every intermediate state is integrated and released, so there is no big merge at the end.',
    productionImplications:
      'Toggles that select implementations are production configuration and need the same care: a default that is safe if configuration is missing, visibility of which implementation served a request (a metric or log field), and an owner who removes the toggle after the switch. Stale toggles are a known source of incidents when someone flips one years later. During the switch, compare results from both implementations for a sample of requests if tax amounts must match exactly; tax calculation is a good candidate for a short parallel run.',
    misconceptions: [
      {
        claim: 'Branch by Abstraction is a version-control branching strategy.',
        correction:
          'It is the opposite: it avoids version-control branches by creating the "branch" in the code as an abstraction with two implementations, selected at run time.',
      },
      {
        claim: 'The new implementation can only be merged once it is complete.',
        correction:
          'It is merged incrementally while switched off. Being dark in production is the point: it integrates continuously without affecting behaviour.',
      },
    ],
    modelAnswer:
      'First I put an interface around the legacy calculator, with the legacy class as its implementation. Then I move the 30 call sites onto the interface, which is pure refactoring and can be many small merges. Once every caller goes through the interface, I add the new implementation that calls the tax service plus a toggle defaulting to legacy, so it ships dark. Then I turn the toggle up gradually with the legacy path as rollback. After that I delete the legacy implementation and the toggle, and finally decide whether the interface is still worth keeping.',
    followUps: [
      {
        prompt: 'The new tax service returns results that differ by one cent for some invoices. How would you detect and handle this before the switch?',
        difficulty: 'advanced',
        keyPoints: [
          'Run both implementations for a sample of requests and compare results, using the legacy result',
          'Log differences with inputs, so causes such as rounding mode or order of operations can be identified',
          'Decide with finance which behaviour is correct; matching legacy rounding may be a legal requirement',
          'Switch only when differences are zero or explained and accepted',
        ],
      },
    ],
    prerequisites: ['Refactoring', 'Feature toggles'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Branch By Abstraction', url: 'https://martinfowler.com/bliki/BranchByAbstraction.html', kind: 'article' },
      { title: 'Pete Hodgson: Feature Toggles (aka Feature Flags)', url: 'https://martinfowler.com/articles/feature-toggles.html', kind: 'article' },
      { title: 'Monolith to Microservices (Newman)', kind: 'book', locator: 'Chapter 3, Pattern: Branch by Abstraction' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-styles-006',
    tags: ['adr', 'architecture-decision-records', 'documentation', 'governance'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What goes into an architecture decision record',
    prompt:
      'A team adopts architecture decision records (ADRs) and writes its first one: "Use Kafka for integration events between ordering and billing".\n\nWhich of the following belong in the ADR or in the team\'s ADR practice? Select all that apply.',
    options: [
      {
        id: 'context',
        text: 'The context: the forces and constraints at the time, such as delivery guarantees, team experience and infrastructure.',
        rationale:
          'Correct. Context explains why the decision made sense when it was taken. Without it, later readers cannot tell whether the reasons still hold.',
      },
      {
        id: 'consequences',
        text: 'The consequences, including accepted negatives such as operating a cluster and handling duplicate deliveries.',
        rationale:
          'Correct. Recording the costs that were knowingly accepted is what distinguishes a decision record from an announcement.',
      },
      {
        id: 'alternatives',
        text: 'The options that were considered, such as RabbitMQ or calls over HTTP, and why they were not chosen.',
        rationale:
          'Correct. Alternatives show that the decision was a choice and answer the question future readers will ask first: why not X?',
      },
      {
        id: 'supersede',
        text: 'If the decision is reversed later, a new ADR that supersedes this one, with the original kept and marked as superseded.',
        rationale:
          'Correct. ADRs form a log. Keeping superseded records preserves the history of why the architecture is the way it is.',
      },
      {
        id: 'edit-in-place',
        text: 'If the decision is reversed later, an edit of this ADR so that the set of records always describes the current architecture only.',
        rationale:
          'Incorrect. Editing a decided ADR erases the reasoning behind the earlier state. The current architecture is derived from the latest non-superseded records.',
      },
      {
        id: 'plan',
        text: 'The full implementation plan with tickets, estimates and assignees, so that the ADR also serves as the project plan.',
        rationale:
          'Incorrect. Plans change weekly and belong in planning tools. An ADR records a decision and its reasons, and should stay short.',
      },
    ],
    answer: ['context', 'consequences', 'alternatives', 'supersede'],
    explanation:
      'An ADR records **one architecturally significant decision**: what was decided, in what context, with which alternatives, and with what consequences. Michael Nygard\'s original format has a title, status, context, decision and consequences; widely used templates such as MADR add the considered options explicitly.\n\nADRs are kept as an **append-only log**, usually as Markdown files next to the code. A decision that changes is not edited away; a new ADR supersedes it and both are kept, with their statuses updated. That log answers the question that matters most during later change: why is it like this, and do those reasons still apply?\n\nWhat does not belong: implementation plans, task lists and long design documents. A good ADR is one or two pages, written when the decision is made, and reviewed like code.',
    productionImplications:
      'ADRs pay off when the people who made a decision have moved on, or during incidents and migrations when someone proposes undoing a decision without knowing why it was made. Store them in the repository they concern, so they are versioned and reviewed with the code. Keep the bar for "architecturally significant" practical: decisions that are expensive to reverse, that affect several teams, or that constrain future choices.',
    misconceptions: [
      {
        claim: 'An ADR describes the current architecture.',
        correction:
          'Each ADR describes one decision at a point in time. The collection, read with statuses, explains how the current architecture came about.',
      },
      {
        claim: 'ADRs are only for large decisions such as choosing a database.',
        correction:
          'They are for decisions that are costly to reverse or that others need to understand, which includes conventions such as error-handling strategy or API versioning.',
      },
    ],
    modelAnswer:
      'The ADR should have the context, meaning the constraints at the time, the decision itself, the alternatives we considered and why we rejected them, and the consequences, including the costs we accept, like running a cluster and dealing with duplicates. ADRs are a log, so if we reverse the decision later we write a new ADR that supersedes this one and keep the old one. I would not edit it in place, and I would not put the implementation plan in it; that belongs in the planning tool.',
    followUps: [
      {
        prompt: 'How do you keep ADRs from becoming a bureaucratic step that nobody reads?',
        difficulty: 'intermediate',
        keyPoints: [
          'Keep them short and close to the code, reviewed in pull requests',
          'Write them when the decision is made, not afterwards for documentation',
          'Link them from code, runbooks and design documents where the decision matters',
          'Use a clear threshold for which decisions need one',
        ],
      },
    ],
    prerequisites: ['Architecture trade-offs'],
    versions: [],
    references: [
      { title: 'Michael Nygard: Documenting Architecture Decisions', url: 'https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions', kind: 'article' },
      { title: 'Architectural Decision Records (adr.github.io)', url: 'https://adr.github.io/', kind: 'article' },
      { title: 'Martin Fowler: Architecture Decision Record', url: 'https://martinfowler.com/bliki/ArchitectureDecisionRecord.html', kind: 'article' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: 'ed90cc1f3b6e413c', limitations: 'Options reworded to remove answer cues on 2026-12-07; wording changes only, no new factual claims were added.' },
  },
  {
    id: 'arch-styles-007',
    tags: ['legacy-modernisation', 'data-synchronisation', 'transactional-outbox', 'change-data-capture', 'dual-write'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Keeping a new profile service in step with the monolith',
    prompt:
      'A team is extracting customer profiles from a monolith. For the next few months, screens in the monolith will still update customer addresses in the monolith\'s `customer_address` table. The new profile service has its own database, because it will become the system of record later; until then it must hold the same addresses, updated within seconds, without missing or reordering updates for a customer. Small changes to the monolith are possible.\n\nWhich approach meets these requirements?',
    options: [
      {
        id: 'outbox',
        text: 'Write an outbox row in the same transaction as each address update; a relay delivers the rows, keyed by customer, to the profile service.',
        rationale:
          'Correct. A log-based change data capture connector can replace the relay, and the profile service applies the records idempotently. A record exists exactly when the update committed, delivery is at least once and ordered per customer, and idempotent application handles redelivery. Propagation takes seconds.',
      },
      {
        id: 'dual-write',
        text: 'After committing the address update, the monolith calls the profile service\'s API with the new address, retrying up to three times on failure.',
        rationale:
          'A crash after the commit loses the update, three retries do not cover a longer outage, and two concurrent updates can arrive in the opposite order to their commits.',
      },
      {
        id: 'xa',
        text: 'Make the address update and the HTTP call to the profile service one distributed XA transaction, so that both succeed or neither does.',
        rationale:
          'An HTTP call is not an XA resource, so it cannot take part in a two-phase commit. Even with a database link, XA across services couples their availability and locks.',
      },
      {
        id: 'read-legacy',
        text: 'Let the profile service read addresses directly from the monolith\'s `customer_address` table until the monolith stops writing it.',
        rationale:
          'This avoids synchronisation by giving up the service\'s own store, which the requirements rule out, and couples the service to the monolith\'s schema.',
      },
      {
        id: 'batch',
        text: 'Run a job every minute that copies rows whose `updated_at` is later than the previous run\'s start time.',
        rationale:
          'A transaction that commits after the job has read, with an `updated_at` earlier than the next run\'s cut-off, is skipped. Deletes are invisible, and a one-minute cycle is slower than required.',
      },
    ],
    answer: 'outbox',
    explanation:
      'The requirement has three parts: no lost updates, per-customer order, and a latency of seconds.\n\n**No lost updates** means the fact that an update must be propagated has to be recorded atomically with the update itself. Only something inside the same database transaction can do that: an outbox row written by the monolith, or the database\'s own transaction log read by change data capture. A post-commit API call is a dual write and loses updates on crashes; XA cannot include an HTTP call.\n\n**Order** comes from the log or the outbox sequence. Publishing with the customer id as the message key (for example as the partition key in Kafka) keeps all updates for one customer in order. Concurrent post-commit API calls give no such guarantee.\n\n**Idempotency** is required because both relays and CDC deliver at least once. The profile service stores the last applied sequence or version per customer and ignores anything older or equal.\n\nPolling by `updated_at` looks simpler but is subtly wrong: a long transaction can commit a row whose timestamp falls before the last cut-off, so the row is never picked up, and deletes leave no row to find.\n\nWhen the profile service later becomes the system of record, the direction flips: it publishes changes, and the monolith consumes them for as long as monolith code still reads addresses.',
    productionImplications:
      'Operate the synchronisation as a product: alert on relay or connector lag, monitor the dead-letter queue of the consuming service, and run a periodic reconciliation that compares address counts or checksums per customer between the two stores. Plan the initial backfill so that it hands over cleanly to the live feed, for example by taking a snapshot at a known log position. The outbox table needs housekeeping, and CDC connectors need attention during database upgrades and failovers, when log positions can be lost.',
    misconceptions: [
      {
        claim: 'Retrying the API call after commit makes dual writes reliable.',
        correction:
          'Retries cover transient errors. A crash between commit and call, or an outage longer than the retry budget, still loses the update, and retries can reorder updates.',
      },
      {
        claim: 'Polling a table by `updated_at` catches every change.',
        correction:
          'Commit order and timestamp order differ, so rows committed late with earlier timestamps are skipped, and deletes leave nothing to poll.',
      },
    ],
    modelAnswer:
      'I need the update and the fact that it must be propagated to commit atomically, so I would write an outbox row in the same monolith transaction, or use change data capture on the table, which gives me the same guarantee from the transaction log. A relay publishes the changes keyed by customer id, so updates for one customer stay in order, and the profile service applies them idempotently using a version per customer. A post-commit API call loses updates on a crash and can reorder them, XA cannot include an HTTP call, reading the monolith\'s table defeats the purpose of the new store, and polling by updated_at misses late commits and deletes.',
    followUps: [
      {
        prompt: 'How do you backfill the existing addresses and switch to the live feed without missing or double-applying changes?',
        difficulty: 'advanced',
        keyPoints: [
          'Take a consistent snapshot tied to a known log position or outbox sequence',
          'Load the snapshot, then consume the feed from that position',
          'Idempotent, version-aware application makes the overlap harmless',
          'Reconcile counts or checksums after the backfill before relying on the copy',
        ],
      },
    ],
    prerequisites: ['Transactional outbox', 'Change data capture', 'Strangler Fig migration'],
    versions: [],
    references: [
      { title: 'Microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
      { title: 'Microservices.io: Transaction log tailing', url: 'https://microservices.io/patterns/data/transaction-log-tailing.html', kind: 'article' },
      { title: 'Debezium documentation: Outbox Event Router', url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html', kind: 'official' },
      { title: 'Monolith to Microservices (Newman)', kind: 'book', locator: 'Chapter 4, Decomposing the Database: data synchronisation patterns' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-styles-008',
    tags: ['event-sourcing', 'projections', 'idempotency', 'at-least-once', 'python'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Two projections fed by the same event stream',
    prompt:
      'An account balance projection consumes events from an at-least-once channel. Each event carries the sequence number it was given in the account\'s event stream. The exhibit feeds the same delivery, which contains one redelivery and one pair of events in the wrong order, to two projection implementations.\n\nWhat does the program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'projection.py',
        code: code`
          from dataclasses import dataclass


          @dataclass(frozen=True)
          class Event:
              seq: int
              kind: str
              amount: int


          delivered = [
              Event(1, "Deposited", 100),
              Event(2, "Withdrawn", 30),
              Event(2, "Withdrawn", 30),
              Event(4, "Deposited", 50),
              Event(3, "Withdrawn", 20),
          ]


          class NaiveBalance:
              def __init__(self) -> None:
                  self.balance = 0

              def apply(self, e: Event) -> None:
                  self.balance += e.amount if e.kind == "Deposited" else -e.amount


          class CheckpointedBalance:
              def __init__(self) -> None:
                  self.balance = 0
                  self.last_seq = 0

              def apply(self, e: Event) -> None:
                  if e.seq <= self.last_seq:
                      return
                  self.balance += e.amount if e.kind == "Deposited" else -e.amount
                  self.last_seq = e.seq


          naive, checkpointed = NaiveBalance(), CheckpointedBalance()
          for e in delivered:
              naive.apply(e)
              checkpointed.apply(e)
          print(naive.balance, checkpointed.balance)
        `,
        expectedOutput: '70 120\n',
      },
    ],
    options: [
      {
        id: 'seventy-120',
        text: '`70 120`',
        rationale:
          'Correct. The naive projection applies the redelivered withdrawal twice: 100 - 30 - 30 + 50 - 20 = 70. The checkpointed one skips the duplicate, but after applying sequence 4 it also skips sequence 3: 100 - 30 + 50 = 120.',
      },
      {
        id: 'seventy-100',
        text: '`70 100`',
        rationale:
          'The naive value is right, but the checkpoint compares against the highest sequence seen. Once 4 has been applied, the late event 3 satisfies `e.seq <= self.last_seq` and is dropped.',
      },
      {
        id: 'hundred-100',
        text: '`100 100`',
        rationale:
          '100 is the true balance (100 - 30 + 50 - 20), but neither projection computes it: one double-counts the duplicate, the other loses the late event.',
      },
      {
        id: 'ninety-120',
        text: '`90 120`',
        rationale:
          'This leaves out the late withdrawal of 20 from the naive projection. The naive projection applies every delivered event, including the out-of-order one.',
      },
      {
        id: 'hundred-120',
        text: '`100 120`',
        rationale:
          'The naive projection has no protection against duplicates, so the second delivery of sequence 2 subtracts 30 again.',
      },
    ],
    answer: 'seventy-120',
    explanation:
      'The true balance is 100 - 30 + 50 - 20 = 100. Neither projection gets there.\n\n- `NaiveBalance` applies every delivery. The redelivered event 2 is subtracted twice: 100 - 30 - 30 + 50 - 20 = **70**.\n- `CheckpointedBalance` keeps a high-water mark and ignores anything at or below it. That removes the duplicate, but after event 4 the mark is 4, so the late event 3 is also ignored: 100 - 30 + 50 = **120**.\n\nA high-water mark is a correct deduplication strategy **only if events for a stream arrive in sequence order**. Event stores and log-based brokers usually provide that per stream or per partition, which is why the technique is common. But if the transport can reorder (multiple partitions for one stream, parallel consumers, retries through a separate queue), the mark turns reordering into silent data loss.\n\nCorrect options when order is not guaranteed:\n\n- detect the gap (3 expected, 4 received), buffer event 4 and wait for 3 or re-read the stream from the store;\n- or, when events commute, track the set of applied sequence numbers or event ids instead of a single mark.\n\nThe broader point for event-sourced and event-driven read models: they must be designed for the delivery guarantees actually provided, and they must be rebuildable from the source of truth when they turn out to be wrong.',
    productionImplications:
      'Projection bugs like these do not raise errors; balances are simply wrong. Detect them with periodic comparison against a full rebuild or against the write side, and keep projections rebuildable by replaying the event store. Make sure the transport preserves per-stream order: in Kafka, use the stream or aggregate id as the key so its events land in one partition, and avoid processing one partition with parallel workers unless ordering is restored per key. Log and alert on sequence gaps instead of skipping silently.',
    misconceptions: [
      {
        claim: 'Tracking the last processed sequence number makes a consumer safe for at-least-once delivery.',
        correction:
          'It removes duplicates only when delivery is in order. With reordering, it silently drops late events.',
      },
      {
        claim: 'At-least-once delivery only causes duplicates.',
        correction:
          'Redelivery after a failure often reorders events relative to newer ones, especially with retry queues or several partitions. Consumers must handle both.',
      },
    ],
    modelAnswer:
      'It prints 70 120. The naive projection applies the redelivered withdrawal twice, so it ends at 70. The checkpointed one skips the duplicate, but once it has applied sequence 4 its high-water mark also swallows the late sequence 3, so it ends at 120. The real balance is 100. A high-water mark only works if the stream is delivered in order, so I would either guarantee per-stream ordering, for example by keying by account, or detect gaps and buffer until the missing event arrives or re-read it from the store.',
    followUps: [
      {
        prompt: 'How would you change `CheckpointedBalance` so that it is correct when events can arrive out of order?',
        difficulty: 'advanced',
        keyPoints: [
          'Apply only the next expected sequence; buffer later ones until the gap is filled',
          'If the gap persists, re-read the missing events from the event store instead of waiting forever',
          'Persist the checkpoint and the buffer, or be able to rebuild them, so a restart does not lose state',
          'Alert when a gap stays open beyond a threshold',
        ],
      },
    ],
    prerequisites: ['Event sourcing basics', 'Delivery guarantees'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Event Sourcing', url: 'https://martinfowler.com/eaaDev/EventSourcing.html', kind: 'article' },
      { title: 'Microservices.io: Idempotent consumer', url: 'https://microservices.io/patterns/communication-style/idempotent-consumer.html', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Stream Processing' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'arch-styles-009',
    tags: ['legacy-modernisation', 'rewrite-vs-refactor', 'strangler-fig', 'spring-boot-upgrade', 'characterisation-tests'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Responding to a proposal for a full rewrite',
    prompt:
      'A logistics company runs a 12-year-old Java 8 monolith on Spring Boot 1.5 with Hibernate 5. Test coverage is thin, deployments are monthly and nervous, and several libraries are out of support. Leadership has approved an 18-month greenfield rewrite as microservices on a current stack, with a feature freeze on the old system "to avoid chasing a moving target".\n\nYou are asked, as the senior engineer, for your view before the plan is final. What do you recommend, and how would you structure the work?',
    rubric: [
      { id: 'rewrite-risks', text: 'Names the specific risks of a big-bang rewrite: undocumented behaviour, a moving target, long time without value in production, a frozen business, and late discovery of problems at cutover', weight: 3, level: 'must' },
      { id: 'safety-net', text: 'Starts with a safety net for the existing system: characterisation tests, production-traffic comparison, observability', weight: 3, level: 'must' },
      { id: 'runtime-upgrade', text: 'Separates the platform problem (out-of-support Java, Spring Boot and libraries) from the architecture question, and plans an incremental upgrade path', weight: 3, level: 'must' },
      { id: 'upgrade-facts', text: 'Knows the major upgrade hurdles: Spring Boot 3 needs Java 17 and Jakarta EE (javax to jakarta), Hibernate 6 behaviour changes, and the advice to go through the latest 2.7 first; mentions automation such as OpenRewrite', weight: 2, level: 'senior' },
      { id: 'incremental', text: 'Proposes incremental modernisation: modularise, then extract services via Strangler Fig where there is a concrete reason, delivering value in slices', weight: 2, level: 'senior' },
      { id: 'no-freeze', text: 'Challenges the feature freeze and explains how incremental work keeps the business moving', weight: 2, level: 'senior' },
      { id: 'when-rewrite', text: 'States when a rewrite would be justified (small or well-understood system, dead-end platform, fundamentally changed requirements) and how to de-risk it if chosen', weight: 2, level: 'staff' },
      { id: 'measures', text: 'Proposes measurable milestones (deployment frequency, change failure rate, share of traffic on new components) and decision points to continue or stop', weight: 2, level: 'staff' },
      { id: 'communication', text: 'Frames the recommendation for leadership in terms of risk, cost and value rather than technical preference', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Agrees to the 18-month rewrite and feature freeze without discussing risk',
      'Rejects any change and argues only for keeping the old system as is',
      'Treats the upgrade to a current Spring Boot as a simple version bump',
      'Proposes extracting microservices before any tests or observability exist',
      'Gives no milestones or criteria by which leadership could judge progress',
    ],
    explanation:
      'There are two problems in this scenario, and the plan merges them.\n\n**The platform problem**: Java 8, Spring Boot 1.5 and out-of-support libraries are a security and hiring risk. It has a known, incremental solution: upgrade in steps. Spring Boot 3 requires Java 17 and moves to Jakarta EE 10, which means `javax.*` becomes `jakarta.*`; it ships Hibernate 6, whose query and type handling differ from Hibernate 5. The Spring Boot migration guide recommends upgrading to the latest 2.7.x first and fixing deprecations before moving to 3.x. Automated recipes (for example OpenRewrite) handle much of the mechanical work. Spring Boot 4 asks for the same preparation on the way from 3.x (the latest 3.5.x first, deprecations fixed) and still needs Java 17.\n\n**The architecture and delivery problem**: thin tests, nervous monthly deployments, and presumably a tangled codebase. A rewrite does not fix it by itself; it creates a second system that must reach feature parity with a first one whose behaviour is only partly known.\n\n**Why a full rewrite with a freeze is high risk**: twelve years of rules live in the code, many undocumented; the business cannot stop for 18 months, so the freeze will be broken and the target will move anyway; nothing reaches production until the cutover, so problems surface late and all at once; and the old system still has to be operated throughout.\n\n**A sound alternative**:\n\n1. Safety net: characterisation tests around critical flows, production-traffic replay or comparison, and observability.\n2. Platform upgrade in steps, released continuously.\n3. Improve delivery: pipeline, smaller and more frequent deployments.\n4. Modularise the monolith along business capabilities.\n5. Extract services with Strangler Fig where there is a concrete reason (team contention, different scaling, a capability that must change fast), one at a time, each reaching production.\n\nA rewrite can be right for a small, well-understood system or a truly dead-end platform. Even then, deliver it in slices behind a facade, not as one cutover.',
    productionImplications:
      'Big-bang cutovers concentrate risk into a single event: data migration, behaviour differences and operational unfamiliarity all hit at once, often with no practical rollback. Incremental modernisation spreads that risk over many small, reversible changes and keeps the business shipping. Whatever the approach, measure it: deployment frequency, lead time, change failure rate and time to restore for delivery; share of traffic and code on modernised components for progress; and incidents attributable to the migration. Agree decision points in advance where the programme is reviewed against those measures.',
    misconceptions: [
      {
        claim: 'A feature freeze makes a rewrite safer because the target stops moving.',
        correction:
          'The business rarely tolerates a long freeze, so exceptions accumulate in the old system and must be reimplemented. Meanwhile competitors move and nothing new reaches customers.',
      },
      {
        claim: 'Upgrading Spring Boot from 1.5 to 3 is a dependency version change.',
        correction:
          'It spans Java 8 to 17, the javax to jakarta namespace change, Hibernate 5 to 6, and many configuration and behaviour changes. It is a project, best done in steps through 2.7.',
      },
      {
        claim: 'Microservices are the way to modernise a legacy monolith.',
        correction:
          'Modernisation is about the ability to change safely. Tests, an upgraded platform, a reliable pipeline and clear modules deliver most of that; services are extracted where a specific force justifies them.',
      },
    ],
    modelAnswer:
      'I would separate two problems that the plan merges. One is the platform: Java 8, Spring Boot 1.5 and unsupported libraries. That has a known incremental path: upgrade through Boot 2.7 to 3, which means Java 17, the javax to jakarta change and Hibernate 6, with tools like OpenRewrite doing much of the mechanical work. The other is that the system is hard to change safely, and a rewrite does not fix that by itself.\n\nThe risk in the rewrite is concrete. Twelve years of rules are in the code, many undocumented. The business will not stay frozen for 18 months, so the target moves anyway. And nothing reaches production until a cutover where every problem shows up at once.\n\nSo I would recommend: first a safety net with characterisation tests on the critical flows, production comparison and observability; then the platform upgrade in releasable steps; then a better pipeline so we deploy weekly or more often. In parallel we modularise the monolith along business capabilities and extract services with a strangler facade where there is a real reason, like a capability that must change fast or scale differently. Each step reaches production and delivers something.\n\nI would give leadership milestones they can check: deployment frequency, change failure rate, share of traffic on new components. And I would say when I would support a rewrite: if the system were small and well understood, or the platform were a true dead end, and even then in slices behind a facade, not as one cutover.',
    followUps: [
      {
        prompt: 'The code has almost no tests and nobody fully understands the shipment-pricing rules. How do you build a safety net before changing it?',
        difficulty: 'advanced',
        keyPoints: [
          'Characterisation tests that record current outputs for real inputs, without judging whether they are right',
          'Golden-master or approval testing over a large sample of production-like inputs',
          'Shadow or replay production traffic against a modified build and compare results',
          'Add observability around the critical flows so behaviour changes are visible after release',
        ],
        modelAnswer:
          'I would capture what the system does today, not what it should do. For pricing, I take a large sample of real shipment requests from production, anonymised where needed, run them through the current code and store the outputs as a golden master. Any change is then checked against that master, and every difference is either a bug I introduced or a deliberate change I can explain. Where it is hard to call the code in isolation, I replay recorded traffic against a modified build and compare responses. And I add metrics and logs around the critical flows, so that if something slips through, I see it in production quickly.',
      },
      {
        prompt: 'Leadership insists on the rewrite. How would you de-risk it?',
        difficulty: 'expert',
        keyPoints: [
          'Deliver in slices behind a routing facade, so parts of the new system reach production early',
          'No full freeze: a lightweight change process for the old system and a plan to port changes',
          'Parallel runs and automated comparison for each slice before cutover',
          'Data migration rehearsed repeatedly, with a rollback plan',
          'Explicit checkpoints with criteria for continuing, re-scoping or stopping',
        ],
        modelAnswer:
          'I would turn it into an incremental rewrite. Put a facade in front of the old system on day one and move capabilities to the new system one at a time, so something reaches production in the first quarter, not in month 18. Instead of a freeze, keep a light change process for the old system and budget for porting changes. Each slice gets a parallel run with automated comparison before it takes traffic, and data migrations are rehearsed many times with a rollback plan. And I would ask for checkpoints every quarter with agreed criteria, so that if the new system is not taking traffic as planned, we can re-scope or stop while the old system is still healthy.',
      },
      {
        prompt: 'Eight months in, the incremental programme has upgraded the platform and extracted one service, but leadership feels progress is slow. How do you evaluate whether to continue, change course or stop?',
        difficulty: 'expert',
        keyPoints: [
          'Compare against the agreed measures: deployment frequency, change failure rate, lead time, incidents',
          'Separate one-off investments (pipeline, upgrade) from the per-extraction cost going forward',
          'Check whether the extractions are aimed at the business\'s real pain, and re-prioritise if not',
          'Stopping further extraction can be the right call once the main goals are met; a modular monolith is a valid end state',
        ],
        modelAnswer:
          'I would go back to the measures we agreed at the start. If deployments went from monthly to weekly, change failures dropped and the platform is supported again, then most of the business value has already landed, and I would show that explicitly, because it is easy to miss when people count services. Then I would look at the cost of the next extractions: the first one carried the pipeline and platform investment, so the second should be cheaper, and if it is not, something is wrong. I would also check whether the extractions target the real pain, for example the capability that blocks product work most. And I would be open that stopping is an option: if the goals are met with a modular monolith and one or two services, that is a success, not a failure.',
      },
    ],
    prerequisites: ['Strangler Fig migration', 'Characterisation tests', 'Spring Boot major upgrades'],
    versions: [
      { tech: 'Spring Boot', range: '1.5 to 3.x and 4.x', note: 'Spring Boot 3.0 requires Java 17 and Jakarta EE 10 (jakarta.* packages) and ships Hibernate 6.1; its migration guide recommends upgrading to the latest 2.7.x first. The Spring Boot 4.0 guide asks for the latest 3.5.x first.' },
      { tech: 'Java', range: '8 to 17+', note: 'Java 17 is the minimum for Spring Boot 3 and 4.' },
    ],
    references: [
      { title: 'Spring Boot 3.0 Migration Guide', url: 'https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide', kind: 'official' },
      { title: 'OpenRewrite documentation', url: 'https://docs.openrewrite.org/', kind: 'official' },
      { title: 'Martin Fowler: Strangler Fig Application', url: 'https://martinfowler.com/bliki/StranglerFigApplication.html', kind: 'article' },
      { title: 'Working Effectively with Legacy Code (Feathers)', kind: 'book', locator: 'Chapter 13, I Need to Make a Change, but I Don\'t Know What Tests to Write' },
      { title: 'Monolith to Microservices (Newman)', kind: 'book', locator: 'Chapter 1 and Chapter 3, on incremental migration and why big-bang rewrites fail' },
    ],
    estimatedSeconds: 1200,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['explanation', 'rubric', 'references', 'claims', 'versions'], limitations: 'Spring Boot 3 and 4 requirements and the advice to upgrade to the latest 2.7.x or 3.5.x first were checked against the migration guides. The recommendation (incremental modernisation) is judgement; the book locators were not checked.', fingerprint: '2ebd37253ec5b808' },
  },
  {
    id: 'arch-styles-010',
    tags: ['architecture-tests', 'archunit', 'hexagonal-architecture', 'dependency-rule', 'java'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'An architecture test that passes despite a violation',
    prompt:
      'The billing service has these packages: `com.example.billing.domain` (containing only `BillingException`), `com.example.billing.domain.model`, `com.example.billing.domain.service`, `com.example.billing.application` and `com.example.billing.infrastructure.persistence`.\n\nThe ArchUnit test below is green, yet `com.example.billing.domain.model.Invoice` imports `com.example.billing.infrastructure.persistence.InvoiceRow`.\n\nSelect the **one line** that lets the violation through.',
    snippet: {
      language: 'java',
      code: code`
        package com.example.billing;

        import com.tngtech.archunit.core.importer.ImportOption;
        import com.tngtech.archunit.junit.AnalyzeClasses;
        import com.tngtech.archunit.junit.ArchTest;
        import com.tngtech.archunit.lang.ArchRule;

        import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

        @AnalyzeClasses(packages = "com.example.billing",
                importOptions = ImportOption.DoNotIncludeTests.class)
        class ArchitectureTest {

            @ArchTest
            static final ArchRule domainIsIndependent =
                    noClasses().that().resideInAPackage("..domain")
                            .should().dependOnClassesThat()
                            .resideInAnyPackage("..infrastructure..", "org.springframework..");
        }
      `,
    },
    answer: [16],
    lineNotes: {
      '10': 'Importing `com.example.billing` imports its subpackages as well, so `Invoice` and `InvoiceRow` are both analysed.',
      '11': 'Excluding test classes is normal and does not affect production classes such as `Invoice`.',
      '17': 'The `should()` part is correct; the problem is which classes the rule applies to.',
      '18': '`..infrastructure..` matches `com.example.billing.infrastructure.persistence`, so the forbidden target is identified correctly.',
    },
    explanation:
      'In ArchUnit package identifiers, `..` matches any sequence of packages, including none. Where it is placed matters:\n\n- `..domain` matches packages whose **last segment** is `domain`, so only `com.example.billing.domain`.\n- `..domain..` matches any package that **contains** a `domain` segment, including `com.example.billing.domain.model` and `com.example.billing.domain.service`.\n\nLine 16 selects only classes directly in `com.example.billing.domain`, which is just `BillingException`. That class has no infrastructure dependency, so the rule passes. `Invoice` lives in `domain.model` and is never checked.\n\nThe extra class matters for the scenario: by default ArchUnit fails a rule whose `that()` part selects no classes at all ("failed to check any classes"), which would have exposed the mistake if `domain` were empty. With one class present, the rule silently checks the wrong set.\n\nThe fix is `resideInAPackage("..domain..")`. A good habit is to make architecture tests fail once on purpose, by adding a known violation in a scratch branch, to prove they check what they claim.',
    productionImplications:
      'Architecture tests are only as good as their selectors, and a green test that checks nothing is worse than no test because it creates false confidence. Keep ArchUnit\'s default of failing on empty selections, add a deliberately violating fixture or a one-off check when writing a rule, and prefer rules expressed with layered or onion architecture helpers, which define layers by package patterns once and are easier to review. When packages are restructured, rerun the violation check, because a renamed package can silently fall out of a pattern.',
    misconceptions: [
      {
        claim: 'A package identifier such as `..domain` matches the `domain` package and all its subpackages.',
        correction:
          'Only a trailing `..` includes subpackages. `..domain` matches packages ending in `domain`; `..domain..` matches packages containing a `domain` segment.',
      },
      {
        claim: 'A passing architecture test proves that the rule holds.',
        correction:
          'It proves that the selected classes satisfy the condition. If the selection is wrong, the rule can pass while the codebase violates it.',
      },
    ],
    modelAnswer:
      'Line 16. The pattern "..domain" only matches packages whose last segment is domain, so the rule checks the classes directly in com.example.billing.domain, which is just BillingException. Invoice is in domain.model and is never selected, so its import of InvoiceRow goes unnoticed. The pattern should be "..domain.." to include subpackages. I would also prove every architecture rule by making it fail once with a known violation, because a rule that selects the wrong classes stays green forever.',
    followUps: [
      {
        prompt: 'How would you express the full hexagonal dependency rule for this service in ArchUnit so that it is harder to get wrong?',
        difficulty: 'advanced',
        keyPoints: [
          'Use the layered or onion architecture API to define domain, application and adapter layers by package patterns once',
          'State allowed access: adapters may access application and domain, application may access domain, domain accesses nothing outward',
          'Add a rule that the domain does not depend on frameworks such as Spring or JPA',
          'Keep the patterns in one place and verify them with a known violation',
        ],
      },
    ],
    prerequisites: ['Hexagonal architecture', 'Java packages'],
    versions: [{ tech: 'ArchUnit', range: '1.x', note: 'Rules that select no classes fail by default (archRule.failOnEmptyShould).' }],
    references: [
      { title: 'ArchUnit User Guide: package identifiers and empty should', url: 'https://www.archunit.org/userguide/html/000_Index.html', kind: 'official' },
      { title: 'Alistair Cockburn: Hexagonal Architecture', url: 'https://alistair.cockburn.us/hexagonal-architecture/', kind: 'article' },
    ],
    hints: ['Compare `..domain` with the package that contains `Invoice`.'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'arch-styles-011',
    tags: ['git', 'version-control', 'branches', 'commits'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'What creating a branch and committing does in Git',
    prompt:
      "On the `main` branch of a Git repository, a developer runs `git switch -c fix-rounding` and then makes two commits.\n\nWhich description of what happened is correct?",
    options: [
      {
        id: 'pointer',
        text: 'A new name was created for the current commit; each new commit is a snapshot with the previous one as its parent, and `fix-rounding` moved forward to the newest.',
        rationale:
          'Correct. A commit is a stored snapshot with a pointer to its parent commit(s), and a branch is only a movable name that points at one commit. Committing creates the commit and moves the checked-out branch name to it; `main` still points where it did.',
      },
      {
        id: 'copy',
        text: 'The whole working tree was copied into a separate area for `fix-rounding`, so the two commits are stored apart from the history of `main` until the branch is merged.',
        rationale:
          'Wrong. Git does not copy the project per branch. Both branches share the same commit objects; the new commits are simply reachable from `fix-rounding` and not from `main`.',
      },
      {
        id: 'container',
        text: 'The branch is a container that holds its own list of commits, so deleting the branch name deletes the two commits from the repository at once.',
        rationale:
          'Wrong. A branch does not contain commits; it points at one. Deleting the name leaves the commit objects in the repository, and `git reflog` can usually still lead to them until Git removes unreachable objects later.',
      },
      {
        id: 'diff',
        text: 'The branch stores a diff against `main` that is applied on top of `main` each time the branch is checked out, so a later change to `main` changes what the branch contains.',
        rationale:
          'Wrong. Commits are snapshots linked by parent pointers, not diffs recomputed on checkout. Later commits on `main` do not alter the existing commits on `fix-rounding`.',
      },
    ],
    answer: 'pointer',
    explanation:
      "Git stores history as a graph of commits. Each commit records a snapshot of the tracked files, the author, a message and the identifiers of its parent commit or commits. A branch is just a name that points to one commit, and `HEAD` says which branch is checked out.\n\nSo `git switch -c fix-rounding` adds a second name for the commit you are on, and each `git commit` creates a new commit on top of it and moves only the checked-out name. `main` stays where it was. This is why creating a branch is instant and why merging, rebasing and resetting are all operations on pointers and on the commits reachable from them.",
    productionImplications:
      "Because a branch is a pointer, mistakes such as a bad reset or a deleted branch are usually recoverable: the commits still exist, and `git reflog` lists where `HEAD` and the branch names used to point. Knowing that branches are cheap also removes the reason to let one live for weeks.",
    misconceptions: [
      {
        claim: 'A branch is a copy of the code.',
        correction: 'A branch is a name for one commit. Branches share all the commits they have in common.',
      },
      {
        claim: 'Deleting a branch deletes the work on it.',
        correction: 'Deleting the name removes the pointer. Commits only become eligible for garbage collection when nothing points at them, and the reflog keeps them reachable for a while.',
      },
    ],
    modelAnswer:
      "A commit is an immutable snapshot with a pointer to its parent, and a branch is a movable name that points at one commit. Creating the branch gave the current commit a second name. The two commits were created on top of it and the name fix-rounding moved forward each time, while main stayed where it was. Nothing was copied and nothing is stored inside the branch, which is why branches are cheap and why a deleted branch's commits can still be found through the reflog.",
    followUps: [
      {
        prompt: 'You delete `fix-rounding` by mistake before merging it. How do you get the commits back?',
        difficulty: 'intermediate',
        keyPoints: [
          'The commits still exist; only the name was removed',
          '`git reflog` shows the commit the branch pointed at',
          'Create a new branch at that commit with `git branch fix-rounding <sha>`',
        ],
      },
    ],
    prerequisites: ['Directed graphs'],
    versions: [{ tech: 'Git', range: '2.23+', note: '`git switch` was added in Git 2.23; `git checkout -b` does the same in older versions.' }],
    references: [
      { title: 'Pro Git, Branches in a Nutshell', url: 'https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Checked against Pro Git Branches in a Nutshell (snapshots, parent pointers, branch as pointer, HEAD). Recovery of a deleted branch through git reflog was shown on a Git 2.50 demo, not on a fetched page.', fingerprint: '88d5be0ab67c4ecd' },
  },
  {
    id: 'arch-styles-012',
    tags: ['git', 'merge', 'rebase', 'shared-branches', 'history'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Bringing main into a feature branch that others use',
    prompt:
      "The branch `feature/statements` has been pushed to the shared remote. Two teammates have fetched it and committed their own work on top of it. Meanwhile `main` has received six new commits, and you need them in `feature/statements`.\n\nNobody wants to lose any commit. Which approach is the safest for the whole team?",
    options: [
      {
        id: 'merge',
        text: 'Merge `main` into `feature/statements` and push normally, accepting a merge commit in the branch history.',
        rationale:
          'Correct. A merge adds a commit and leaves every existing commit unchanged, so your teammates\' work still sits on commits they already have, and a normal push is accepted.',
      },
      {
        id: 'rebase-force',
        text: 'Rebase `feature/statements` onto `main` and force-push, so that the history stays a straight line.',
        rationale:
          'Wrong for this situation. Rebase creates new commits with new identifiers and discards the old ones from the branch. Teammates who built on the old commits must repair their own history, and duplicated commits can appear.',
      },
      {
        id: 'rebase-push',
        text: 'Rebase `feature/statements` onto `main` and run a plain `git push`, which will update the remote branch.',
        rationale:
          'Wrong. After a rebase the local branch no longer contains the commits the remote branch has, so a plain push is rejected as a non-fast-forward. Getting it through needs a force push, with the same problems for teammates.',
      },
      {
        id: 'recreate',
        text: 'Delete the remote branch and push a fresh branch of the same name that starts from the tip of `main`, then cherry-pick the feature commits.',
        rationale:
          'Wrong. This is a rebase done by hand, with the same rewriting of published commits, and it also discards the teammates\' commits from the branch unless they are cherry-picked too.',
      },
    ],
    answer: 'merge',
    explanation:
      "Merge and rebase both integrate the work of one branch into another, but they differ in what happens to existing commits. A merge creates a new commit with two parents and leaves history as it was. A rebase replays your commits on a new base, which gives them new identifiers; the old commits are abandoned.\n\nRewriting commits that nobody else has is harmless, so rebasing a private branch before opening a pull request is common and gives a linear history. Once others have based work on those commits, a rebase forces them to repair their history. The Git manual warns that rewriting a branch that others have based work on is a bad idea, and that the real fix is to avoid doing it. The safe options are to merge, or to agree with the team who owns the branch and when it may be rewritten.",
    productionImplications:
      "Teams agree a rule and write it down: rewrite only unpublished or personally owned branches, never the shared mainline, and protect `main` against force pushes. Many teams squash or rebase a feature branch when it merges, and use merge commits when syncing a shared branch. The cost of getting it wrong is lost or duplicated commits and an afternoon of repairing the teammates' clones.",
    misconceptions: [
      {
        claim: 'Rebase is always cleaner than merge.',
        correction: 'Rebase gives a linear history but rewrites commits. That is fine for private commits and harmful for commits that other people already have.',
      },
      {
        claim: 'A force push only affects your own branch.',
        correction: 'It replaces the remote branch for everyone who has fetched it; their local copies now diverge from the remote.',
      },
    ],
    modelAnswer:
      "I would merge main into the feature branch and push normally. Teammates have already built on the existing commits, and a merge leaves those commits untouched. A rebase would give my commits new identifiers, I would need to force-push, and the two teammates would have to repair their branches, possibly duplicating commits. Rebasing is a good tool for my own unpublished work, and I can propose a squash or rebase at merge time if the team prefers a linear main.",
    followUps: [
      {
        prompt: 'When is a rebase the better choice, and what do you do when a teammate has already rebased a branch you build on?',
        difficulty: 'advanced',
        keyPoints: [
          'Rebase a private, unpublished branch to get a linear history before review',
          'After an upstream rebase, replay only your own commits with `git rebase --onto <new base> <old base>`',
          'Prefer agreeing in advance who may rewrite which branch',
        ],
      },
    ],
    prerequisites: ['Git commits and branches'],
    versions: [],
    references: [
      { title: 'Git documentation: git-rebase', url: 'https://git-scm.com/docs/git-rebase', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Checked against the git-rebase manual (rewriting a branch others based work on is a bad idea; rebased commits are new). Push rejection after rebase is standard Git behaviour, not quoted from a page. Team conventions are judgement.', fingerprint: '2b50777812614eda' },
  },
  {
    id: 'arch-styles-013',
    tags: ['git', 'revert', 'reset', 'undo', 'shared-history'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Undoing a bad commit that others already pulled',
    prompt:
      "Commit `a41f9c2` on the shared `main` branch introduced a bug. It was pushed three hours ago. Four teammates have pulled it, and two of them have since pushed their own commits on top of it. `main` is protected only by a code-review rule.\n\nWhich action removes the effect of `a41f9c2` while keeping everyone's history valid?",
    options: [
      {
        id: 'revert',
        text: 'Run `git revert a41f9c2`, review the new commit, and push it as a normal commit on `main`.',
        rationale:
          'Correct. Revert records a new commit that applies the inverse of the faulty one. Nothing is rewritten, so every clone can fast-forward to it, and the history shows what happened and why.',
      },
      {
        id: 'reset-force',
        text: 'Run `git reset --hard a41f9c2~1` and force-push `main`, so the faulty commit is gone from the history.',
        rationale:
          'Wrong. Reset moves the branch pointer back and discards the later commits from the branch, including the two teammates\' commits, and the force push replaces what everyone has fetched.',
      },
      {
        id: 'amend',
        text: 'Run `git commit --amend` on the commit and push it, so that the bug is fixed in place.',
        rationale:
          'Wrong. Amend replaces the latest commit of your branch with a new one. `a41f9c2` is not the tip any more, and for a pushed commit the amended version would need a force push that conflicts with everyone else\'s copy.',
      },
      {
        id: 'interactive',
        text: 'Run an interactive rebase from before `a41f9c2`, drop that commit, and force-push the rewritten `main`.',
        rationale:
          'Wrong. This keeps the later commits but gives them new identifiers, so every teammate\'s clone of `main` diverges and needs repairing.',
      },
    ],
    answer: 'revert',
    explanation:
      "Undoing in Git means two different things. `git revert` is additive: it creates a new commit whose changes are the inverse of an earlier commit, leaving history intact. `git reset` and rewriting tools such as an interactive rebase move or replace branch pointers, so commits disappear from the branch.\n\nOn local, unpublished commits, reset is a tidy way to throw work away. On a shared branch the history others have fetched must stay valid, so the safe tool is revert. If the bad commit was a merge commit, `git revert -m 1 <merge>` is needed to say which parent is the mainline. Reverting a faulty change does not remove it from history, so if it is later wanted again, the revert itself has to be reverted.",
    productionImplications:
      "During an incident, reverting is fast, auditable and safe to deploy because the pipeline sees an ordinary commit on main. Protect shared branches against force pushes so that nobody can rewrite published history under time pressure.",
    misconceptions: [
      {
        claim: 'To undo a commit you have to delete it from the history.',
        correction: 'You can add a commit that cancels its effect. That is the right default on shared branches.',
      },
      {
        claim: '`git reset --hard` is a safe undo.',
        correction: 'It discards uncommitted changes in the working tree for good. Committed work can often be found again through the reflog, but uncommitted work cannot.',
      },
    ],
    modelAnswer:
      "git revert on that commit, then push it as a normal commit. Revert adds a commit that applies the inverse change, so nobody's history is rewritten and the two teammates who built on top of the bad commit can simply pull. Reset or an interactive rebase followed by a force push would remove the commit from main but also strand everyone's clones. I would also protect main against force pushes, and if the commit was a merge I would need revert with -m 1.",
    followUps: [
      {
        prompt: 'You committed a bug on a local branch that nobody has fetched. What would you do differently?',
        difficulty: 'intermediate',
        keyPoints: [
          'Local, unpublished commits can be rewritten safely',
          '`git reset` or an amend or interactive rebase can remove or fix the commit',
          'The reflog can recover a commit discarded by mistake',
        ],
      },
    ],
    prerequisites: ['Git commits and branches'],
    versions: [],
    references: [
      { title: 'Git documentation: git-revert', url: 'https://git-scm.com/docs/git-revert', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Checked against the git-revert manual (new commits that reverse earlier ones; -m for merges). reset --hard and revert -m 1 re-run on Git 2.50 in the lesson demo. Production advice on protecting main is judgement.', fingerprint: 'e876699aae20f4b9' },
  },
  {
    id: 'arch-styles-014',
    tags: [
      'architecture-styles',
      'event-sourcing',
      'microservices',
      'modular-monolith',
      'trade-offs',
    ],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Which proposal do the forces argue against?',
    prompt: 'Hawthorn Libraries, a fictional council library service with 30 branches, is replacing its lending system. One team of five engineers will build and run it. Requirements:\n\n- Staff issue and return loans and manage reservations; members renew online.\n- Monthly reports: loans per branch, overdue rates.\n- Audit: every fine that staff waive must record who waived it, when and why, kept for six years.\n- Expected load: a few thousand loans a day.\n\nAn architect makes four proposals. Which one do these forces argue most clearly **against**?',
    options: [
      {
        id: 'es-micro',
        text: 'Four services (loans, reservations, fines, reporting), each with a database, and fines event-sourced as the audit trail.',
        rationale: 'Correct. One team of five gains nothing from independent deployment of four services and pays for four pipelines, network failures and cross-service consistency. Event sourcing makes every change to fines an event-versioning problem; the audit need is met far more cheaply by an audit table written in the same transaction.',
      },
      {
        id: 'modular',
        text: 'One deployable with modules for loans, reservations and fines, each owning its tables behind a module interface.',
        rationale: 'This fits: one team, one deployment, and clear internal boundaries that keep a later extraction possible.',
      },
      {
        id: 'audit-table',
        text: 'An append-only audit table recording each waived fine, written in the same transaction as the waiver.',
        rationale: 'This meets the audit requirement atomically and simply.',
      },
      {
        id: 'replica-reports',
        text: 'The monthly reports run on a read replica, so they cannot slow down the issue desk.',
        rationale: 'A small, proportionate measure that separates reporting load without a new architecture.',
      },
    ],
    answer: 'es-micro',
    explanation: 'Every style buys a property by adding constraints and costs. **Microservices** buy independent deployment and scaling for teams that need them, and cost network calls, distributed failure modes, consistency across services and operational overhead per service. With one team of five and modest load, none of the benefits apply and all of the costs do.\n\n**Event sourcing** buys a complete history from which past states can be rebuilt, and new read models. It costs event versioning for the life of the data and a projection for each query beyond loading one entity. An audit requirement ("who waived this fine, when and why") is a much smaller need: an append-only audit table written in the same transaction meets it without changing how the rest of the system stores state.\n\nThe other three proposals are proportionate: a modular monolith gives clear boundaries at low cost, the audit table meets the audit need atomically, and a read replica keeps reports off the primary.',
    productionImplications: 'Teams that adopt microservices or event sourcing for a small system usually spend their first year on infrastructure and consistency problems the business never had. Reaching for the simplest style that meets the forces, with boundaries that keep options open, is the senior default.',
    misconceptions: [
      {
        claim: 'An audit requirement calls for event sourcing.',
        correction: 'Auditing needs a record of changes. Event sourcing makes events the source of truth for all state, which is a much larger commitment. An audit table or log written atomically with the change is usually enough.',
      },
      {
        claim: 'Starting with microservices avoids a painful split later.',
        correction: 'Boundaries are hard to get right before the domain is understood. A modular monolith lets you move boundaries cheaply and extract a service when a real force (team independence, very different scaling) appears.',
      },
    ],
    modelAnswer: 'The four services with event-sourced fines. One team of five with a few thousand loans a day gets none of the benefits of independent deployment and pays for distribution and event versioning. A modular monolith with an audit table written in the same transaction, and reports on a replica, meets every requirement.',
    followUps: [
      {
        prompt: 'What change in the situation would make you reconsider extracting one part as a separate service?',
        difficulty: 'intermediate',
        keyPoints: [
          'A second team that needs to release that part on its own schedule',
          'Very different load or availability needs, for example online renewals with large spikes',
          'A different security or compliance boundary',
          'Evidence from the modular monolith that the module boundary is stable',
        ],
      },
    ],
    prerequisites: [
      'Modularity, coupling and cohesion',
      'Database transactions',
    ],
    versions: [],
    references: [
      {
        title: 'Mark Richards and Neal Ford, Fundamentals of Software Architecture',
        kind: 'book',
        locator: 'Part II, Architecture Styles',
      },
      {
        title: 'Martin Fowler: Microservice Premium',
        url: 'https://martinfowler.com/bliki/MicroservicePremium.html',
        kind: 'article',
      },
      {
        title: 'Martin Fowler: Event Sourcing',
        url: 'https://martinfowler.com/eaaDev/EventSourcing.html',
        kind: 'article',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'd90f7b86dd2737d0',
      limitations:
        "Part 7A. Second-model review; Cockburn's hexagonal article and Fowler's CQRS, Event Sourcing and Microservice Premium pages fetched; Richards and Ford from model knowledge. Two rounds; findings applied, the last nits verbatim. Style trade-offs and when-not-to-use advice are architectural judgement. No human review.",
    },
  },
  {
    id: 'arch-styles-015',
    tags: [
      'architecture-styles',
      'modular-monolith',
      'hexagonal',
      'event-driven',
      'trade-offs',
      'adr',
    ],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Choosing styles for a port community system',
    prompt: 'Harrowgate Port, a fictional mid-sized container port, wants a new port community system. It replaces e-mail and spreadsheets between the port, shipping agents, hauliers and customs brokers. Functions:\n\n- **Vessel calls:** agents announce arrivals; the port allocates berths.\n- **Container release:** a container may leave only when customs has cleared it, the shipping line has released it and port charges are paid. Hauliers book a gate slot to collect it.\n- **Notifications** to all parties when the state of a call or container changes.\n- **Integration** with the customs authority\'s system (a SOAP interface that changes once a year) and with three terminal operating systems that differ in format.\n\nTwo teams of five will build it, growing to three teams in two years. Peak load is a few hundred gate bookings an hour. A container must never leave without a valid customs clearance, line release and payment; a short wait at the gate is acceptable. Notifications may be late by a minute.\n\nPropose architectural styles for the system and its parts. Justify each choice by the forces, name the alternatives you rejected and why, and say what would make you change your mind.',
    rubric: [
      {
        id: 'forces',
        text: 'Names at least four of the forces that drive the choice: team count and growth, low load, correctness of release decisions, volatile external interfaces, tolerance for late notifications',
        weight: 2,
        level: 'must',
      },
      {
        id: 'modular-core',
        text: 'Chooses a modular monolith (or a small number of deployables) with module boundaries along the domain, for example vessel calls, container release, gate booking, rather than many services',
        weight: 3,
        level: 'must',
      },
      {
        id: 'ports-adapters',
        text: 'Isolates the customs and terminal integrations behind ports and adapters (an anti-corruption layer), so their formats and changes do not leak into the release logic',
        weight: 3,
        level: 'must',
      },
      {
        id: 'release-consistency',
        text: 'Keeps the release decision in one transactional boundary (one module and database) rather than assembling it from events across services, and says how stale external status is handled, failing closed (for example: positive and recent clearance only, holds and revocations applied, refusal at gate-out when status is missing or old)',
        weight: 3,
        level: 'must',
      },
      {
        id: 'events-for-notify',
        text: 'Uses events (for example via an outbox) for notifications and other consequences that tolerate delay, keeping them off the critical path',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'rejected',
        text: 'Names rejected alternatives with reasons, for example microservices per function, event sourcing of all state, or a shared database integration',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'change-mind',
        text: 'States evidence that would change the decision, for example a third team needing independent releases, gate booking needing very different scaling, or a partner needing a separate trust boundary',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Chooses microservices because the system has several functions',
      'Lets the customs SOAP model appear in the release logic',
      'Computes the release decision from asynchronously updated copies of customs and payment state without saying how staleness is handled',
      'Names no rejected alternative',
    ],
    explanation: '**Forces first.** Two teams growing to three, low load, one rule that must hold (no container leaves without valid clearance, line release and payment), volatile external interfaces and tolerant notifications. None of these calls for independent scaling or many deployables; the volatile interfaces call for isolation; the critical decision calls for a single consistency boundary.\n\n**A modular monolith** with modules for vessel calls, container release and gate booking gives each team an area to own, keeps cross-module work cheap while boundaries settle, and leaves extraction open. **Ports and adapters** around customs and each terminal system turn their formats into the port\'s own model at the edge; a change to the SOAP interface touches one adapter. **The release decision** reads customs status, line release and payment in one transaction against the release module\'s own records, which the adapters update. Those records are copies of external status, so the rule fails closed: holds and revocations are applied as they arrive, and a clearance older than an agreed age, or no recent contact with customs, blocks gate-out; where customs offers a status query, the gate re-checks it before the container leaves. **Events** written through an outbox drive notifications and other side effects that may lag.\n\n**Rejected:** microservices per function (coordination and distribution costs with no scaling need), event sourcing of all state (event versioning and projections for a problem that needs an audit trail at most), integration through a shared database with the terminal systems (couples to schemas the port does not control).',
    productionImplications: 'Most systems of this size are well served by a modular monolith with strong edges. The common failure is the opposite: a distributed system built for an imagined scale, where the one decision that must be correct is spread across services and eventual consistency.',
    misconceptions: [
      {
        claim: 'Event-driven architecture means every module communicates only through events.',
        correction: 'Events suit consequences that tolerate delay. A decision that must be correct reads authoritative state synchronously, in one boundary where possible.',
      },
    ],
    modelAnswer: 'The forces are two teams growing to three, a few hundred gate bookings an hour, a container that must never leave without valid clearance, line release and payment, external interfaces that change and differ, and notifications that may lag by a minute. I would build one deployable with three domain modules: vessel calls, container release and gate booking. Each module owns its tables and is called through its interface. Teams own modules, and moving a boundary stays cheap while we learn the domain.\n\nThe customs system and the three terminal operating systems sit behind ports and adapters. Each adapter translates to the port\'s own model, so a yearly SOAP change touches one adapter, and a fourth terminal is a new adapter. The release decision is made in the release module in one transaction, over records of customs clearance, line release and payment that the adapters update; it is never assembled from asynchronous copies across services. Customs and line status are still copies, so the rule fails closed: the adapters apply holds and revocations in order, clearance older than an agreed age or no recent contact with customs blocks gate-out, and where customs offers a status query the gate re-checks it before the container leaves. State changes write events to an outbox, and a relay drives notifications, which may lag.\n\nI rejected microservices per function, because two teams and low load give no reason for independent deployment and they would spread the release decision across services; event sourcing of all state, because the audit need is met by an audit table and event versioning would cost every change; and integrating with terminals through their databases. I would revisit this if a third team needs its own release cycle, if gate booking needs to scale or stay available separately (for example a public booking page with spikes), or if a partner portal needs a separate trust boundary; then I would extract that module first, along the boundary we already have. I would record the decision in an ADR with these triggers.',
    followUps: [
      {
        prompt: 'Two years later, gate booking must stay available when the rest of the system is being deployed, and its load has grown tenfold at shift changes. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Extract gate booking along its existing module boundary',
          'Give it its own database; it receives release status through events, and the release module is asked again at gate-out',
          'Decide what happens when release status is stale: refuse at the gate, not at booking',
          'Supersede the original ADR rather than editing it',
        ],
        modelAnswer: 'I would extract gate booking as a service along the module boundary we already have, with its own database and deployment. It learns release status through events from the release module. Because that copy can be stale, booking a slot is allowed on the copy, but gate-out asks the release module synchronously, and the release module applies its fail-closed rule on the freshness of customs status, re-checking with customs where it can. A booking made on stale data therefore never lets a container leave without a valid release. I would write a new ADR that supersedes the original one and names this force.',
      },
    ],
    prerequisites: [
      'Modular monolith',
      'Hexagonal architecture',
      'Transactional outbox',
    ],
    versions: [],
    references: [
      {
        title: 'Mark Richards and Neal Ford, Fundamentals of Software Architecture',
        kind: 'book',
        locator: 'Part II, Architecture Styles',
      },
      {
        title: 'Alistair Cockburn: Hexagonal architecture',
        url: 'https://alistair.cockburn.us/hexagonal-architecture/',
        kind: 'article',
      },
      {
        title: 'Martin Fowler: Microservice Premium',
        url: 'https://martinfowler.com/bliki/MicroservicePremium.html',
        kind: 'article',
      },
    ],
    estimatedSeconds: 1200,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '2d170a206eb2759b',
      limitations:
        "Part 7A. Second-model review; Cockburn's hexagonal article and Fowler's CQRS, Event Sourcing and Microservice Premium pages fetched; Richards and Ford from model knowledge. Two rounds; findings applied, the last nits verbatim. Style trade-offs and when-not-to-use advice are architectural judgement. No human review.",
    },
  },
  {
    id: 'arch-styles-016',
    tags: [
      'architecture-styles',
      'event-sourcing',
      'cqrs',
      'layered',
      'trade-offs',
    ],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'When event sourcing and CQRS are worth their cost',
    prompt: 'Two fictional teams each propose event sourcing with CQRS:\n\n- **Team A** at Fellside Water, a regional water utility, builds a system for meter readings and bills. Disputes about bills from up to six years ago must be explained exactly as the bill was computed at the time, including tariffs and corrections that applied then.\n- **Team B** at Corrie Books, a small publisher, builds an internal tool for editing book metadata (titles, authors, prices). Editors want to see who changed a price.\n\nFor each team, say whether event sourcing and CQRS are worth their cost. Explain what each pattern buys, what it costs, and what you would do instead where it is not worth it.',
    rubric: [
      {
        id: 'define',
        text: 'Distinguishes the two patterns: event sourcing stores state as a sequence of events; CQRS separates the write model from read models; states that CQRS does not require event sourcing',
        weight: 2,
        level: 'must',
      },
      {
        id: 'team-a',
        text: 'For Team A, identifies that the bill must be reproducible as known and computed at bill time (inputs as then known, tariff version, calculation version), and weighs event sourcing against a bitemporal or immutable bill snapshot design; either recommendation earns the criterion if justified',
        weight: 3,
        level: 'must',
      },
      {
        id: 'team-b',
        text: 'For Team B, argues that an audit of who changed what is met by an audit table or history table in the same transaction, and that event sourcing would be cost without benefit',
        weight: 3,
        level: 'must',
      },
      {
        id: 'costs',
        text: 'Names concrete costs: event schema versioning for the life of the data, a projection for each query beyond loading one entity, eventual consistency of asynchronously updated read models, rebuild time, a harder model for new engineers',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'alternative-a',
        text: 'Explains why replaying events with today\'s code does not reproduce an old bill, and how the calculation version is pinned (stored line items or a versioned calculator)',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Treats CQRS and event sourcing as the same thing',
      'Recommends event sourcing because it records history, without naming its costs',
      'Says event sourcing is never worth it',
    ],
    explanation: '**What they buy.** Event sourcing stores every change as an event and derives current state from them, so any past state can be rebuilt and new views can be built from the full history. CQRS separates the model that accepts changes from the models that answer queries, so each can be shaped for its job; it does not require event sourcing.\n\n**What they cost.** Events are a permanent contract: every change to their shape must stay readable for as long as the data lives. Each query beyond loading one entity needs a projection, read models updated asynchronously lag the write model, rebuilding a projection takes time, and the model is unfamiliar to many engineers.\n\n**Team A** has a requirement that matches the benefit: explaining a six-year-old bill exactly as it was computed. Event sourcing of readings and corrections, with versioned tariffs, can earn its cost. A simpler design is arguably more direct: an immutable bill that stores the readings it used, the tariff version, the corrections then known, the calculation version and the line items, with bitemporal tariffs and readings. Either way, record the calculation version, because replaying events with today\'s code does not reproduce an old bill. The choice depends on how many past states must be reconstructed beyond the bill itself.\n\n**Team B** needs an audit of who changed a price. A history table written in the same transaction answers that. Event sourcing would add versioning and projections to a small internal tool for no benefit.',
    productionImplications: 'Event-sourced systems are hard to leave: the events are the data. Choose the pattern for the parts of a system whose history is the product, and keep the rest conventional.',
    misconceptions: [
      {
        claim: 'CQRS requires event sourcing.',
        correction: 'CQRS only separates write and read models. A conventional database with read-optimised views or a replica-fed search index is CQRS without event sourcing.',
      },
    ],
    modelAnswer: 'Event sourcing stores state as the sequence of events that produced it, so past states can be rebuilt and new views built from history. CQRS separates the write model from read models, and CQRS does not require event sourcing. Their costs are a permanent event contract that must stay readable, a projection for each query beyond loading one entity, read models that lag when updated asynchronously, rebuild time and an unfamiliar model.\n\nFor Team A, the bill must be reproducible as known and computed at the time. Event sourcing of readings and corrections, with tariffs versioned, can provide that history. A simpler design fits the requirement directly: an immutable bill that stores the readings used, the tariff version, the corrections then known, the calculation version and the line items, with bitemporal tariffs and readings. Either way I record the calculation version, because replaying events with today\'s code does not reproduce an old bill. If only bills must be explained, I would choose the bill snapshot; if many other past states must be reconstructed, event sourcing earns its cost.\n\nFor Team B, the need is an audit of who changed a price. A history or audit table written in the same transaction as the change answers that. Event sourcing and CQRS would add versioning and projections to a small internal tool with no matching benefit, so I would build a conventional layered application.',
    followUps: [
      {
        prompt: 'Team A goes ahead. Two years later the event for a meter reading needs a new field and a renamed one. How do they change it?',
        difficulty: 'advanced',
        keyPoints: [
          'Old events are never rewritten in place',
          'Version the event and upcast old versions when reading, or add the new field as optional',
          'Projections must handle every version that exists in the store',
          'Test projections against a sample of real historical events',
        ],
        modelAnswer: 'They never rewrite stored events. They introduce a new version of the event with the new field and the new name, and write new events in that version. Old events are converted when read, by an upcaster that maps the old version to the new one, so projections see one shape. Every projection is tested against a sample of real historical events of each version before the change ships.',
      },
    ],
    prerequisites: [
      'Database transactions',
      'Read models and projections',
    ],
    versions: [],
    references: [
      {
        title: 'Martin Fowler: Event Sourcing',
        url: 'https://martinfowler.com/eaaDev/EventSourcing.html',
        kind: 'article',
      },
      {
        title: 'Martin Fowler: CQRS',
        url: 'https://martinfowler.com/bliki/CQRS.html',
        kind: 'article',
      },
      {
        title: 'Mark Richards and Neal Ford, Fundamentals of Software Architecture',
        kind: 'book',
        locator: 'Part II, Architecture Styles',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '5aa32ba731d5e42a',
      limitations:
        "Part 7A. Second-model review; Cockburn's hexagonal article and Fowler's CQRS, Event Sourcing and Microservice Premium pages fetched; Richards and Ford from model knowledge. Two rounds; findings applied, the last nits verbatim. Style trade-offs and when-not-to-use advice are architectural judgement. No human review.",
    },
  },
])
