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
])
