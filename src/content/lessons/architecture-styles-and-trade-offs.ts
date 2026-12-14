import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'architecture-styles-and-trade-offs',
    title: 'Architectural styles: what each buys, costs and rules out',
    objectives: [
      {
        concept: 'architecture-basics',
        objective: 'arch-style-selection',
      },
      {
        concept: 'architecture-basics',
        objective: 'arch-tradeoffs',
      },
    ],
    level: 3,
    prerequisites: ['modularity-coupling-cohesion', 'sync-async-communication'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['modularity-coupling-cohesion', 'sync-async-communication'],
      },
      {
        id: 'styles-explained',
        type: 'explanation',
        title: 'A style is a set of constraints bought for a property',
        depths: {
          refresher:
            '- A style **constrains** structure to buy a property; every constraint has a cost.\n- **Layered:** simple start; logic leaks across layers.\n- **Modular monolith:** one deployable with owned module data; the senior default for few teams.\n- **Hexagonal:** the core defines ports, adapters implement them; isolates volatile externals.\n- **Event-driven:** decouples in time; flows harder to follow, state eventually consistent.\n- **Microservices:** independent release and scaling per team; distribution costs everywhere.\n- **SOA:** shared enterprise services and a bus; the bus becomes the coupling point.\n- **Event sourcing and CQRS:** history as the source of truth; event versioning for the life of the data, and projections.\n- Choose by the **forces** (teams, load, consistency, volatility), prefer the simplest style that meets them, and record what would change your mind.',
          foundational:
            'An architectural style is a set of constraints on how a system is structured. Each constraint gives up some freedom to buy a property: testability, independent deployment, loose coupling in time, a complete history. None is good in general. A style is good for a system when the property it buys is one the system needs, at a cost the team can carry.\n\n**Layered.** Code is split into presentation, application, domain and data layers. It is familiar and quick to start. In its strict form each layer depends only on the one below, so the domain depends on the data layer, and business rules tend to drift into services and queries. Because it is partitioned by technical layer, one feature touches every layer.\n\n**Modular monolith.** One deployable unit made of modules along the domain, each owning its tables and called only through its interface. It keeps deployment, transactions and debugging simple while making boundaries explicit, so a module can later become a service if a real reason appears. It needs discipline, often enforced by architecture tests, and all teams share one release train.\n\n**Hexagonal (ports and adapters).** The application core defines the interfaces (ports) it needs, such as "save an order" or "ask customs for status", and adapters implement them for a database, a message broker or an external system. Driving adapters such as a REST controller or a test harness call the core through ports too. Dependencies point inwards (the dependency rule), so the core can be tested without infrastructure and a changing external interface is contained in one adapter. It adds interfaces and mapping; for simple data entry it is overhead.\n\n**Event-driven.** Components publish events about what happened and others react, instead of calling each other. Producers do not wait for or know their consumers, so new reactions can be added without changing producers. Flows become harder to trace, consumers see duplicates and reordering, and state is eventually consistent. Decisions that need another component\'s current, authoritative state should not rely on a local copy built from its events.\n\n**Microservices.** Independently deployable services, each owning its data, usually one or a few per team. They buy independent release, scaling and failure isolation. They cost network calls that can fail, consistency across services (sagas, outboxes), duplicated infrastructure and observability per service. They pay off when several teams are slowed by sharing one deployable, or when parts have very different scaling or availability needs.\n\n**Service-oriented architecture (SOA).** Coarse business services shared across an organisation, often integrated through an enterprise service bus with shared contracts. It aims at reuse across many applications. In practice the bus and shared contracts can become a central bottleneck and coupling point, especially when business logic moves into the bus.\n\n**Event sourcing and CQRS.** Event sourcing stores state as the sequence of events that produced it; CQRS separates the model that accepts changes from models that answer queries. They are independent: CQRS without event sourcing is common. Together they give a complete history and read models shaped per query, at the cost of event versioning for the life of the data, a projection for each query beyond loading one entity, read models that lag when updated asynchronously, and a model many engineers find hard.\n\n**Styles combine.** A modular monolith with a hexagonal core and an event-driven edge for notifications is a typical, coherent choice. The decision is made per part of the system, by its forces: how many teams, how much load and how variable, which decisions must be strictly consistent, which interfaces change. Prefer the simplest style that meets those forces, record the decision, and name the evidence that would change it.',
        },
        simplifications: [
          'Space-based, microkernel and serverless styles are left out; the same method applies to them.',
          'Workflow orchestration and choreography are covered in the lesson on sagas.',
        ],
      },
      {
        id: 'styles-table',
        type: 'diagram',
        title: 'Seven styles side by side',
        purpose:
          'Read each row as a trade: the constraint, what it buys, what it costs, and the situation where it is the wrong choice.',
        exhibit: {
          id: 'style-trade-offs',
          kind: 'table',
          title: 'Architectural styles: constraint, benefit, cost and when not to use',
          columns: ['Style', 'Constraint', 'Buys', 'Costs', 'Avoid when'],
          rows: [
            [
              'Layered',
              'Presentation, application, domain and data layers; in strict form each depends on the one below',
              'Familiar, easy to start',
              'Domain logic leaks into services and data access; changes cut across all layers',
              'Rich domain logic that must be tested apart from the database',
            ],
            [
              'Modular monolith',
              'One deployable, modules with owned data and explicit interfaces',
              'Clear boundaries, cheap refactoring, one deployment',
              'Discipline to keep boundaries; one release train for all teams',
              'Teams that need independent release or very different scaling',
            ],
            [
              'Hexagonal (ports and adapters)',
              'Core depends on ports it defines; adapters implement them',
              'Core testable without infrastructure; external systems replaceable',
              'More interfaces and mapping code',
              'Simple CRUD with little logic',
            ],
            [
              'Event-driven',
              'Components react to published events instead of calling each other',
              'Loose coupling in time, new consumers without changing producers',
              'Hard-to-follow flows, eventual consistency, duplicate and out-of-order events',
              "Deciding from another component's current state via event-fed copies",
            ],
            [
              'Microservices',
              'Independently deployable services, each owning its data',
              'Independent release, scaling and failure isolation per service',
              'Network failures, cross-service consistency, operational cost per service',
              'Few teams, low load, boundaries not yet understood',
            ],
            [
              'Service-oriented (SOA)',
              'Coarse, shared business services, often integrated through an enterprise bus',
              'Reuse of capabilities across an organisation',
              'Central bus and shared contracts become a bottleneck and a coupling point',
              'A single product team; when the bus would hold business logic',
            ],
            [
              'Event sourcing with CQRS',
              'State stored as events; separate write and read models',
              'Full history, rebuildable state, read models shaped per query',
              'Event versioning for the life of the data, projections, read-model lag if projections are asynchronous',
              'History is not the product; an audit table would do',
            ],
          ],
          caption: 'Styles combine: a modular monolith can have a hexagonal core and an event-driven edge.',
        },
        alt: "A table of seven styles. Layered: layers depending downwards; easy to start; logic leaks; avoid with rich domain logic. Modular monolith: one deployable with owned module data; clear boundaries and one deployment; needs discipline and one release train; avoid when teams need independent release. Hexagonal: the core defines ports and adapters implement them; testable core; more mapping; avoid for simple CRUD. Event-driven: components react to events; loose coupling in time; hard-to-follow flows and eventual consistency; avoid when deciding from another component's state via event-fed copies. Microservices: independent services owning data; independent release and scaling; network and consistency costs; avoid with few teams and low load. SOA: shared business services through a bus; reuse; the bus becomes a bottleneck; avoid for a single product team. Event sourcing with CQRS: events as state and separate read models; full history; versioning and projections; avoid when history is not the product.",
      },
      {
        id: 'worked-styles',
        type: 'worked-example',
        title: 'Worked example: choosing styles for a clinic booking system',
        problem:
          'Brackwater Clinics, a fictional chain of 40 veterinary clinics, replaces its appointment system. One team of six engineers builds and runs it. Receptionists book and move appointments, vets see their day, managers get weekly reports, and every change must be auditable for two years. Load is a few thousand bookings a day. The system integrates with a payment provider and an SMS provider. Choose the styles.',
        assumptions: [
          'The team may grow to two teams in a few years.',
          'Reminders by SMS may be a few minutes late.',
          'The payment and SMS providers may be replaced.',
        ],
        steps: [
          {
            text: 'List the forces: one team, low load, an audit requirement, two external providers that may change, reminders that tolerate delay.',
            why: 'The style follows from the forces, so they come first.',
          },
          {
            text: 'Choose one deployable, a modular monolith with booking, calendar and reporting modules, each owning its tables.',
            why: 'One team gains nothing from independent deployment and would pay for distribution. Module boundaries keep a later split possible.',
            learnerCompletes: true,
          },
          {
            text: 'Put the payment and SMS providers behind ports defined by the core, with one adapter each.',
            why: 'Replacing a provider then touches one adapter, and the booking logic is tested without either provider.',
          },
          {
            text: 'Write audit records in the same transaction as each change, and publish appointment events through an outbox (a table of events written in the same transaction and relayed afterwards) for reminders.',
            why: 'The audit table meets the requirement atomically; reminders tolerate delay, so they can be driven by events off the critical path.',
          },
          {
            text: 'Run weekly reports on a read replica; reject event sourcing and microservices, and record the decision in an ADR with what would change it: a second team needing its own releases, or a public booking page with very different load.',
            why: 'Naming rejected options and triggers makes the decision reviewable and revisable.',
          },
        ],
        result:
          'A modular monolith with a hexagonal edge for providers, an event-driven path for reminders, an audit table and a reporting replica. Every requirement is met with one deployable, and the boundaries support a later extraction.',
        incorrectApproach: {
          approach:
            'Four microservices (booking, calendar, reporting, audit), each with its own database, with booking event-sourced so the audit trail is the event log.',
          whyItFails:
            'One team now runs four pipelines and databases, debugs failures across network calls, and keeps calendar and booking consistent with sagas. Event versioning applies to every change to booking. The audit need, which drove the choice, was met far more simply by an audit table.',
        },
      },
      {
        id: 'recall-styles',
        type: 'recall',
        title: 'Check: which style the forces argue against',
        item: {
          kind: 'question',
          id: 'arch-styles-014',
        },
      },
      {
        id: 'apply-styles',
        type: 'application',
        title: 'Application: styles for a port community system',
        item: {
          kind: 'question',
          id: 'arch-styles-015',
        },
      },
      {
        id: 'transfer-es',
        type: 'transfer',
        title: 'Transfer: when event sourcing earns its cost',
        item: {
          kind: 'question',
          id: 'arch-styles-016',
        },
        shift:
          'The question is no longer how to structure a system but whether one specific, expensive pattern matches a requirement; the same weighing of benefit against permanent cost decides it.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A style constrains structure to buy a property; every constraint has a cost.',
          'Start from the forces: teams, load, consistency needs, volatile interfaces.',
          'A modular monolith with clear edges is the default for few teams and moderate load.',
          'Keep decisions that must be correct in one consistency boundary; use events for what may lag.',
          'Event sourcing and CQRS are separate patterns; adopt event sourcing where history is the product, and CQRS where reads and writes need very different models.',
          'Record the decision, the rejected options and the evidence that would change it.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-styles', 'apply-styles', 'transfer-es'],
    },
    resources: [
      {
        kind: 'lesson',
        id: 'architecture-incremental-modernization',
      },
      {
        kind: 'primer',
        id: 'architecture-ddd/styles-evolution',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation'],
      fingerprint: '97fd388dea4b0bdd',
      limitations:
        "Part 7A. Second-model review; Cockburn's hexagonal article and Fowler's CQRS, Event Sourcing and Microservice Premium pages fetched; Richards and Ford from model knowledge. Two rounds; findings applied, the last nits verbatim. Style trade-offs and when-not-to-use advice are architectural judgement. No human review.",
    },
  },
])
