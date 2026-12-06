import { defineQuestions } from '@/content/define'

export default defineQuestions('architecture-ddd', 'boundaries', [
  {
    id: 'arch-boundaries-001',
    tags: ['service-boundaries', 'bounded-context', 'data-ownership', 'entity-services', 'microservices', 'lending'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Drawing service boundaries for a lending platform',
    prompt:
      'Kestrel Lending offers unsecured consumer loans. One Java monolith with a single Oracle schema covers customer onboarding and identity checks, loan applications, credit decisioning (bureau data, scorecards, affordability), contract generation and e-signature, disbursement, loan servicing (repayment schedules, daily interest accrual, repayments, early settlement), collections for overdue loans, the general-ledger feed, customer notifications and regulatory reporting.\n\nSixty engineers in seven teams release the monolith together every two weeks. Decisioning rules change weekly and are held back by that cadence. Month-end reporting queries regularly slow down repayment processing.\n\nAn architect has proposed four services: `CustomerService`, `LoanService`, `PaymentService` and `DocumentService`, all reading and writing the existing schema "for now".\n\nAssess that proposal. Then describe the boundaries you would draw, the criteria behind them, how data ownership and consistency across boundaries would work, and what you would deliberately not split.',
    rubric: [
      { id: 'critique', text: 'Identifies the proposal as entity services over a shared database: every use case spans several services and the schema coupling remains', weight: 3, level: 'must' },
      { id: 'capabilities', text: 'Draws boundaries around business capabilities or bounded contexts (for example onboarding, origination, decisioning, servicing, collections) and justifies each by cohesion and rate of change', weight: 3, level: 'must' },
      { id: 'language', text: 'Shows that "loan" and "customer" are different models in different contexts: application, decision subject, contract, serviced account, collections case', weight: 2, level: 'must' },
      { id: 'data-ownership', text: 'Gives each service sole write ownership of its data and says how others obtain it (API, events, replicated read models) instead of shared tables', weight: 3, level: 'must' },
      { id: 'invariants-inside', text: 'Places boundaries so that hard invariants stay inside one service: schedule, accrual, repayment allocation and the loan sub-ledger are kept together', weight: 3, level: 'senior' },
      { id: 'cross-boundary', text: 'Handles multi-step flows such as approval to disbursement with a saga, outbox and idempotent steps, and names the intermediate states', weight: 2, level: 'senior' },
      { id: 'not-split', text: 'States what stays together and why, and keeps the number of services in proportion to seven teams', weight: 2, level: 'senior' },
      { id: 'reporting', text: 'Moves reporting to its own read store fed by events or change data capture, so that month-end queries no longer compete with repayment processing', weight: 2, level: 'senior' },
      { id: 'evidence', text: 'Validates seams with evidence: change coupling in version history, table access per module, differing non-functional needs, team ownership', weight: 2, level: 'senior' },
      { id: 'sequence', text: 'Proposes an incremental path: enforce modules inside the monolith, extract the capability with the clearest pain and least data coupling first, leave core servicing until last', weight: 2, level: 'staff' },
      { id: 'organisation', text: 'Aligns service ownership with teams and names the prerequisites (deployment pipeline, observability, contract testing) and regulatory constraints (audit trail, ownership of personal data)', weight: 2, level: 'staff' },
      { id: 'trade-offs', text: 'States the costs of the chosen decomposition and the conditions under which fewer services, or a modular monolith, would be the better answer', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Proposes one service per noun or per table (Customer, Loan, Payment)',
      'Accepts the shared schema as the long-term integration mechanism',
      'Separates repayment processing from loan balances and then proposes a distributed transaction to keep them consistent',
      'Plans a big-bang rewrite in which all services go live together',
      'Presents one decomposition as the only correct one, without criteria or trade-offs',
      'Never mentions teams, release cadence or how the boundaries would be validated',
    ],
    explanation:
      '**What is wrong with the proposal.** `CustomerService`, `LoanService`, `PaymentService` and `DocumentService` are named after nouns, not after things the business does. Almost every use case (apply, decide, disburse, repay, collect) needs all four, so every feature changes several services and every request crosses several network hops. Because they share one schema, no team can change a table without coordinating with the others and nothing can be released independently. That combination is a distributed monolith: the costs of distribution without the autonomy.\n\n**Criteria for boundaries.** A boundary is good when most changes stay inside it, when it owns its data, when its hard consistency rules do not cross it, and when one team can own it. Useful evidence: which files and tables change together in version history, where the language changes, where the non-functional needs differ.\n\n**One sound decomposition** (not the only one):\n\n- **Onboarding and identity**: identity verification, consents, the authoritative personal data. Owner of personal data and its erasure and audit obligations.\n- **Origination**: the application lifecycle from request to signed contract; it orchestrates the journey up to disbursement.\n- **Credit decisioning**: scorecards, affordability and bureau integration behind an anti-corruption layer. It changes weekly, so independent release pays off immediately. Its output is an immutable decision record.\n- **Loan servicing**: the loan as a running account: schedule, daily accrual, repayment allocation, settlement and its sub-ledger postings. These must be consistent with each other in one transaction, so they stay in one service. It emits postings to the general-ledger feed.\n- **Collections**: cases, contact strategy and payment arrangements, driven by arrears events from servicing.\n- **Notifications** and **reporting**: downstream consumers of events. Reporting gets its own store, which removes the month-end contention.\n\nIn each of these, "loan" means something different: an application, a decision subject, a contract, an account with a balance, a delinquent case. Forcing them into one `Loan` model is what a `LoanService` would do.\n\n**Data and consistency.** Each service is the only writer of its tables. Others receive what they need through APIs or events and keep their own copies where they must query it. Cross-service flows such as approve, sign, pay out, open the serviced loan are sagas with an outbox per step and idempotent consumers.\n\n**What not to split.** Repayments from balances and accrual; the bank-rail integration can start as a module inside servicing; documents are not a capability of their own but a technical concern used by origination. Seven teams suggests about five to seven services, not twenty.\n\n**Path.** Enforce the boundaries as modules and separate schemas inside the monolith first, then extract decisioning (clear pain, little shared state) and reporting, and leave servicing, where correctness matters most, until the pattern is proven.',
    productionImplications:
      'Boundaries are expensive to move once a network and separate data stores sit between them, so the cheap place to be wrong is inside the monolith. In operation, a poor decomposition is visible in numbers: the share of features that need more than one service to change, the number of coordinated releases, the depth of synchronous call chains on the critical path, and the count of tables with more than one writer. For a lender there are extra constraints: the servicing ledger must remain auditable and replayable through the migration, personal data must have exactly one owner for erasure and access requests, and regulatory reports must be reproducible from the new read store before the old queries are retired.',
    misconceptions: [
      {
        claim: 'Microservices should be organised around the main entities of the domain.',
        correction:
          'Entity services split every business process across several services and concentrate change in all of them at once. Boundaries follow capabilities, so that a typical change touches one service.',
      },
      {
        claim: 'Sharing the database "for now" is a harmless first step.',
        correction:
          'The shared schema is the strongest coupling in the system. If services are extracted before data ownership is separated, the hard part of the migration is still ahead and the deployment independence that justified the effort does not materialise.',
      },
      {
        claim: 'Smaller services are always better decoupled.',
        correction:
          'Splitting inside a consistency boundary, such as repayments versus balances, replaces a local transaction with a distributed coordination problem. Size is a result of the boundary criteria, not a goal.',
      },
    ],
    modelAnswer:
      'I would push back on the four services. They are named after nouns, and every real use case, applying, deciding, disbursing, repaying, needs all of them, so each feature would change several services, and with a shared schema none of them could release alone. That is a distributed monolith.\n\nI would draw boundaries around what the business does and check them against three things: do most changes stay inside, are the hard consistency rules inside, and can one team own it. That gives me onboarding and identity as the owner of personal data; origination for the application journey up to a signed contract; credit decisioning, which changes weekly and benefits most from releasing alone; loan servicing, where schedule, accrual, repayment allocation and the sub-ledger stay together because they must be transactionally consistent; collections, driven by arrears events; and notifications and reporting as downstream consumers with their own stores. The word loan means something different in each: an application, a decision, a contract, an account, a case.\n\nEach service is the only writer of its data. Others get it through APIs or events and keep local copies when they need to query. Flows like approval to disbursement are sagas with an outbox and idempotent steps.\n\nI would not split repayments from balances, and I would not create a documents service. I would start by enforcing these boundaries as modules and schemas inside the monolith, then extract decisioning and reporting first, because that is where the pain is and the data coupling is lowest, and leave servicing for last. And I would say clearly that this is one reasonable cut: with fewer teams I would stop at a modular monolith plus one or two extractions.',
    followUps: [
      {
        prompt: 'How would you test whether these boundaries are right before extracting anything?',
        difficulty: 'advanced',
        keyPoints: [
          'Enforce them as modules inside the monolith with build or architecture tests and module-private tables',
          'Measure change coupling: how many features and commits touch more than one module',
          'Count cross-module calls and joins; frequent chatty interaction suggests a wrong cut',
          'Walk the main business flows with domain experts (for example event storming) and check where the language changes',
        ],
        modelAnswer:
          'I would make the boundaries real inside the monolith first. Each module gets its own package tree and its own schema or at least its own tables, with an architecture test that fails the build on illegal dependencies and database grants that stop cross-module table access. Then I let normal delivery run for a few weeks and measure: what share of features touched more than one module, where the cross-module calls are chatty, which joins I had to replace. If two modules almost always change together, they are one module. I would also walk the key flows with people from operations and risk, because where their vocabulary changes is usually where a boundary is. Being wrong at this stage costs a refactoring; being wrong after extraction costs a data migration.',
      },
      {
        prompt:
          'Disbursing a loan needs an approved decision, a signed contract, a payout over bank rails and the creation of the serviced loan with its opening ledger entries. How do you keep this consistent without a distributed transaction?',
        difficulty: 'expert',
        keyPoints: [
          'A saga, orchestrated by origination, with each step a local transaction plus an outbox record',
          'The payout is the step that cannot be undone, so every step that can fail for business reasons runs before it and only retriable steps run after it',
          'Idempotency keys on the payout and on loan creation, so retries and redelivery do not pay or book twice',
          'Explicit states (approved, signed, payout requested, disbursed) and a reconciliation of payouts against opened loans',
          'A defined handling for the unknown outcome of a payout call: query by idempotency key, never blind retry with a new key',
        ],
        modelAnswer:
          'I treat it as a saga owned by origination, with an explicit state machine. Decision approved and contract signed are checked first, because those are the steps that can fail for business reasons and are cheap to abandon. The payout over bank rails is the point of no return, so I put it after everything that might be refused, and I send it with an idempotency key derived from the application. If the call times out I do not know the outcome, so I query by that key instead of sending a new payment. Once the payout is confirmed, origination publishes a disbursement-confirmed event through its outbox and servicing opens the loan and posts the opening entries, idempotently, keyed by the same id. That last step must succeed eventually, so it is retried until it does and alarmed if it is late. A daily reconciliation compares confirmed payouts with opened loans, because that is the pair that must never disagree.',
      },
      {
        prompt:
          'A year after the migration, most features still require coordinated releases of four services. What do you look for, and what do you do about it?',
        difficulty: 'expert',
        keyPoints: [
          'Symptoms of a distributed monolith: shared tables that survived, a shared library containing domain entities, long synchronous call chains, lockstep API changes',
          'Use release and commit history to find the services that change together',
          'Remedies: merge services that are really one capability, move behaviour to the service that owns the data, replace synchronous queries with events and local copies',
          'Make contracts backward compatible and verify them with consumer-driven contract tests, so that deployment order stops mattering',
          'Merging services is a legitimate outcome, not a failure',
        ],
        modelAnswer:
          'Coordinated releases mean the services are not independently changeable, so I look for what still binds them. The usual causes are tables that more than one service writes, a shared library that carries domain classes so everyone must upgrade together, synchronous chains where one user action fans through four services, and API changes that are not backward compatible. I would take the release history and find which services ship together most often. If two of them always change together, the boundary cuts through a capability and I would merge them, and I would say so plainly, because that is cheaper than maintaining the fiction. Where the boundary is right but the coupling is technical, I move logic next to the data it uses, replace query chains with events and local read models, and introduce compatibility rules with contract tests so that each service can deploy alone. I would track the share of single-service releases as the measure of progress.',
      },
    ],
    prerequisites: ['Bounded contexts', 'Sagas and the transactional outbox', 'Database ownership per service'],
    versions: [],
    references: [
      { title: 'Microservices.io: Decompose by business capability', url: 'https://microservices.io/patterns/decomposition/decompose-by-business-capability.html', kind: 'article' },
      { title: 'Microservices.io: Decompose by subdomain', url: 'https://microservices.io/patterns/decomposition/decompose-by-subdomain.html', kind: 'article' },
      { title: 'Microservices.io: Database per service', url: 'https://microservices.io/patterns/data/database-per-service.html', kind: 'article' },
      { title: 'Zhamak Dehghani: How to break a monolith into microservices', url: 'https://martinfowler.com/articles/break-monolith-into-microservices.html', kind: 'article' },
      { title: 'Building Microservices, 2nd edition (Newman)', kind: 'book', locator: 'Chapter 2, How to Model Microservices' },
    ],
    estimatedSeconds: 1200,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-boundaries-002',
    tags: ['bounded-context', 'ubiquitous-language', 'canonical-model'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'A shared Policy class used by three departments',
    prompt:
      'An insurer, Marlowe Mutual, has one codebase in which underwriting, claims and billing share a single `Policy` class with 140 fields.\n\n- For **underwriting**, a policy is a risk being priced: applicant data, risk factors and quotes, freely revised until it is bound.\n- For **claims**, a policy is the coverage in force on the date of a loss: a fixed snapshot of terms, limits and exclusions.\n- For **billing**, a policy is a payment schedule: instalments, due dates and arrears.\n\nEach team adds fields and validation for its own needs, the teams regularly break each other\'s rules, and a series of workshops to agree "what a policy is" ended without a definition that all three could use.\n\nWhich response does strategic DDD prescribe for this situation?',
    options: [
      {
        id: 'contexts',
        text: 'Treat the three areas as separate bounded contexts, each with its own `Policy` model, correlated by policy number and integrated through explicit contracts.',
        rationale:
          'Correct. The same word names three different concepts with different attributes, rules and lifecycles. A model is only consistent within a bounded context, so each area gets its own model and the relationships between them are made explicit.',
      },
      {
        id: 'canonical',
        text: 'Continue the workshops until one enterprise-wide definition of `Policy` exists, because a ubiquitous language requires each term to have a single meaning across the organisation.',
        rationale:
          'The ubiquitous language is ubiquitous within one bounded context, not across the enterprise. The failed workshops are evidence of several contexts, not of insufficient effort.',
      },
      {
        id: 'entity-service',
        text: 'Extract a `Policy` service that owns all 140 fields behind a CRUD API, so the three teams depend on one authoritative source instead of one class.',
        rationale:
          'This moves the shared model behind a network call without resolving the conflict in meaning. All three teams still change the same model, now with remote calls and versioning added.',
      },
      {
        id: 'inheritance',
        text: 'Split the class into a `BasePolicy` holding the common fields and three subclasses, published as a shared library that all three teams import.',
        rationale:
          'The concepts do not share a stable common core beyond the identifier: even "effective date" or "status" mean different things. A shared base class keeps the teams coupled through a library that all must release together.',
      },
      {
        id: 'ownership',
        text: 'Keep the single class but assign it to underwriting, where policies originate, with claims and billing submitting change requests to that team.',
        rationale:
          'This is a governance fix for a modelling problem. It reduces collisions by making one team a bottleneck, while claims and billing still work with a model that does not express their concepts.',
      },
    ],
    answer: 'contexts',
    explanation:
      'Words such as "policy", "customer", "product" or "account" are polysemes: different parts of a business use the same word for different things. Underwriting\'s policy is mutable and speculative, claims needs an immutable snapshot as of a date, billing cares about money owed over time. These are three models that happen to share a name and an identifier.\n\nStrategic DDD does not try to unify them. It says a model applies within an explicit **bounded context**, and that the language is consistent inside that context only. Each context keeps the attributes and rules it needs. They are linked by identity (the policy number) and by explicit integration: for example, underwriting publishes "policy bound" with the agreed terms, claims stores its own snapshot of coverage, billing builds a schedule.\n\nThe signals in the scenario are typical: a very wide class, validation that depends on who is calling, teams breaking each other, and a definition nobody can agree on.\n\nThis does not by itself mean three microservices. Bounded contexts are model boundaries; they can be modules in one deployable.',
    productionImplications:
      'A shared "god" model shows up operationally as wide tables with many nullable columns, validation flags such as `skipBillingChecks`, releases blocked by another team\'s failing tests, and defects where one team\'s change silently alters another team\'s behaviour. After separating the contexts, the duplication that appears (three tables with a policy number) is intentional. What needs care instead is the integration: which context is the source of each fact, how changes after binding (endorsements) propagate, and how claims obtains the terms as of a past date. Those questions existed before; the shared class only hid them.',
    misconceptions: [
      {
        claim: 'A ubiquitous language means the whole company uses each term in one way.',
        correction: 'It means everyone working within one bounded context, developers and domain experts, uses the same terms with the same meaning. Different contexts may define the same word differently.',
      },
      {
        claim: 'Having three `Policy` classes violates DRY.',
        correction:
          'DRY is about one authoritative representation of a piece of knowledge. Three different concepts are three pieces of knowledge. Merging them couples things that change for different reasons.',
      },
    ],
    modelAnswer:
      'This is one word for three concepts. Underwriting has a draft risk it keeps revising, claims needs the fixed coverage as of the loss date, billing has a payment schedule. In DDD terms those are three bounded contexts, and a model is only meant to be consistent inside one. So I would give each its own Policy model with only what it needs, link them by policy number, and make the hand-offs explicit, for example a policy-bound event carrying the agreed terms. I would not keep looking for a canonical definition, and I would not wrap the 140 fields in a Policy service, because that keeps the conflict and adds a network. Whether the contexts become separate services is a later and separate decision.',
    followUps: [
      {
        prompt: 'What signals in a codebase or an organisation suggest that a bounded context boundary is missing?',
        difficulty: 'advanced',
        keyPoints: [
          'Classes with many optional fields and behaviour that depends on the caller or on a "type" flag',
          'The same term defined differently by different domain experts',
          'Teams frequently breaking each other through a shared model',
          'Prefixes and qualifiers creeping into names, such as billingStatus and claimStatus on one class',
        ],
      },
      {
        prompt: 'Claims needs the policy terms exactly as they were on the date of loss, even after later endorsements. Which context owns that history, and how does claims get it?',
        difficulty: 'expert',
        keyPoints: [
          'The context that binds and endorses the policy is the source of the facts, and publishes each bound version with its effective period',
          'Claims keeps its own versioned snapshots, because "coverage as of a date" is a claims concept and must be queryable when the source is unavailable',
          'Late or backdated endorsements require effective time and recorded time to be distinguished',
          'The published contract, not the internal model of the source, is what claims depends on',
        ],
      },
    ],
    prerequisites: ['Domain model', 'Ubiquitous language'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Bounded Context', url: 'https://martinfowler.com/bliki/BoundedContext.html', kind: 'article' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 14, Maintaining Model Integrity: Bounded Context' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-boundaries-003',
    tags: ['context-mapping', 'anti-corruption-layer', 'conformist', 'shared-kernel', 'open-host-service'],
    difficulty: 'advanced',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Naming the relationships on a context map',
    prompt:
      'A lending company is drawing a context map. Match each situation with the context-mapping pattern it describes. Two patterns are not used.',
    left: [
      {
        id: 'legacy-core',
        text: 'A new underwriting context must read customer data from a 20-year-old core banking system whose record types, status codes and overloaded fields cannot be changed. The team builds a translation layer so that none of those concepts appear in the underwriting model.',
      },
      {
        id: 'bureau',
        text: 'A small team integrates with a credit bureau. It has no influence over the bureau\'s API and decides that translating is not worth the effort, so its own code uses the bureau\'s data structures and terms as they are.',
      },
      {
        id: 'money-types',
        text: 'Servicing and collections need exactly the same `Money` and `DayCount` types. The two teams keep them in one small module that both own, covered by a common test suite, and change it only by mutual agreement.',
      },
      {
        id: 'servicing-api',
        text: 'Servicing is consumed by six other contexts. Instead of a custom integration for each consumer, it offers one documented, versioned API and event schema that all of them use.',
      },
      {
        id: 'planning',
        text: 'Collections depends on arrears data from servicing, never the reverse. The needs of collections are prioritised in the servicing backlog, and servicing runs acceptance tests supplied by collections before each release.',
      },
    ],
    right: [
      { id: 'acl', text: 'Anti-corruption layer' },
      { id: 'conformist', text: 'Conformist' },
      { id: 'shared-kernel', text: 'Shared kernel' },
      { id: 'open-host', text: 'Open host service with a published language' },
      { id: 'customer-supplier', text: 'Customer/supplier' },
      { id: 'separate-ways', text: 'Separate ways' },
      { id: 'partnership', text: 'Partnership' },
    ],
    pairs: {
      'legacy-core': 'acl',
      bureau: 'conformist',
      'money-types': 'shared-kernel',
      'servicing-api': 'open-host',
      planning: 'customer-supplier',
    },
    explanation:
      'Context-mapping patterns describe both a technical integration and a relationship between teams.\n\n- **Anti-corruption layer**: the downstream context protects its model by translating at the boundary. It is worth its cost when the upstream model is a poor fit and cannot be influenced, as with a legacy core system.\n- **Conformist**: the downstream context also cannot influence upstream, but chooses to adopt the upstream model instead of translating it. This is cheap, and reasonable when the upstream model is good enough and the integration is peripheral.\n- **Shared kernel**: two contexts share a small, explicitly bounded part of the model and its code. Changes need agreement from both teams, so it must stay small.\n- **Open host service with a published language**: an upstream context with many consumers defines one protocol and one documented schema for all of them, instead of one translation per consumer.\n- **Customer/supplier**: a clear upstream and downstream, where the downstream team\'s needs are an input to the upstream team\'s planning and are verified by agreed tests.\n\nNot used: **separate ways** (no integration at all, each context solves the problem on its own) and **partnership** (two teams that depend on each other and plan and release jointly). The collections case is not a partnership because the dependency runs in one direction only.',
    productionImplications:
      'The choice has operating consequences. An anti-corruption layer is code that must be owned, tested and monitored, and it is where upstream outages and data-quality problems first become visible. A conformist integration breaks whenever upstream changes, so it needs contract tests and version pinning. A shared kernel is a release-coordination point: if it grows beyond a handful of stable types it turns two contexts into one. An open host service makes its owner responsible for compatibility across all consumers, which means versioning rules and deprecation periods. Drawing the map honestly, including the relationships that are really "conformist by neglect", is often more valuable than the diagram itself.',
    misconceptions: [
      {
        claim: 'An anti-corruption layer is always the right way to integrate with another system.',
        correction:
          'It is the right way when the foreign model would damage yours and the integration matters. For a peripheral integration with a decent upstream model, conforming is cheaper and perfectly sound.',
      },
      {
        claim: 'A shared kernel is the same as a shared utility library.',
        correction:
          'A shared kernel is a jointly owned part of the domain model with an explicit agreement on how it changes. A library that one team publishes and others consume is an upstream/downstream relationship.',
      },
    ],
    modelAnswer:
      'I read each one by two questions: who can influence whom, and does the downstream side translate or adopt. The legacy core cannot change and its model is a bad fit, so the translation layer is an anti-corruption layer. With the bureau there is also no influence, but the team adopts the model as is, which is conformist. Two teams jointly owning a few types under mutual agreement is a shared kernel. One documented, versioned interface for six consumers is an open host service with a published language. And collections getting its needs into the servicing backlog, with acceptance tests, is customer/supplier, because the dependency goes one way. Partnership would need mutual dependency, and separate ways means no integration.',
    followUps: [
      {
        prompt: 'What belongs inside an anti-corruption layer, and what does not?',
        difficulty: 'advanced',
        keyPoints: [
          'Translation of data structures, identifiers, codes and error semantics into the local model',
          'Protocol concerns: client, authentication, retries and timeouts towards the foreign system',
          'No business rules of the local domain; it translates and does not decide',
          'Its interface is expressed in local terms, so the foreign system could be replaced behind it',
        ],
      },
      {
        prompt: 'A shared kernel between two teams has grown from four types to forty. What are the options?',
        difficulty: 'advanced',
        keyPoints: [
          'Check whether the two contexts are in fact one and should be merged',
          'Shrink the kernel back to stable, truly common value types and let each context own the rest',
          'Turn the relationship into upstream/downstream with a published contract instead of shared code',
          'The cost of the status quo is that every change needs both teams and both release trains',
        ],
      },
    ],
    prerequisites: ['Bounded contexts', 'Upstream and downstream dependencies'],
    versions: [],
    references: [
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 14, Maintaining Model Integrity' },
      { title: 'Implementing Domain-Driven Design (Vernon)', kind: 'book', locator: 'Chapter 3, Context Maps' },
      { title: 'Microservices.io: Anti-corruption layer', url: 'https://microservices.io/patterns/refactoring/anti-corruption-layer.html', kind: 'article' },
      { title: 'DDD Crew: Context Mapping', url: 'https://github.com/ddd-crew/context-mapping', kind: 'article' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-boundaries-004',
    tags: ['shared-database', 'database-per-service', 'data-replication', 'api-composition', 'read-model'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Replacing a join into another service\'s table',
    prompt:
      'At Kestrel Lending, the loan-servicing service renders a paginated "loans in arrears" screen. Each row shows a loan with the customer\'s display name, and operators sort and filter the list by that name. Today the query joins servicing\'s own `loan` table to `customer.person`, a table owned by the onboarding service in the same database.\n\nOnboarding wants to restructure `person` and move to its own database server, and cannot do either while other services read the table.\n\nRequirements for the replacement: sorting and filtering by name with pagination must keep working; the screen must stay available while the onboarding service is down; a changed name may take a few seconds to appear.\n\nWhich approach satisfies all of these?',
    options: [
      {
        id: 'local-copy',
        text: 'Servicing stores its own copy of the customer fields it displays and keeps it current from events that onboarding publishes.',
        rationale:
          'Correct. The data needed for sorting, filtering and display is in servicing\'s own database, so the query stays a local join, works while onboarding is down, and no longer depends on onboarding\'s schema. The cost is a short propagation delay, which the requirements allow.',
      },
      {
        id: 'compose-in-service',
        text: 'Servicing reads one page of loans from its own table and then asks the onboarding API for the names of the customers on that page.',
        rationale:
          'The page is selected before the names are known, so sorting and filtering by name cannot be done correctly. The screen also fails or shows blanks whenever onboarding is unavailable.',
      },
      {
        id: 'replica',
        text: 'Onboarding gives servicing read access to a replica of its new database, and servicing queries `person` there.',
        rationale:
          'Servicing would still depend on the structure of `person`, so onboarding still cannot restructure it. A replica changes where the coupling is read from, not the coupling.',
      },
      {
        id: 'db-link',
        text: 'Servicing keeps the join by reaching `person` through a database link to onboarding\'s new server, inside a distributed transaction.',
        rationale:
          'The schema coupling remains and a runtime dependency on the other database server is added to every query. A read does not need a distributed transaction, and it does nothing for either requirement.',
      },
      {
        id: 'gateway-merge',
        text: 'An API gateway calls both services and merges loans with customer names in memory before returning the requested page.',
        rationale:
          'To sort and filter by name across two sources, the gateway would have to fetch and join the complete data sets on every request, and it still fails when onboarding is down.',
      },
    ],
    answer: 'local-copy',
    explanation:
      'The requirements decide this, not a general rule.\n\nTwo of them eliminate every option that fetches the name at request time: the list is **sorted, filtered and paginated by a field that servicing does not own**, and it must be **available without onboarding**. Sorting and pagination have to happen where all the data is, in one query. If the name is not in servicing\'s store, some component has to load everything and join in memory. Availability without onboarding means the data must already be local.\n\nThe remaining requirement, onboarding\'s freedom to change its schema, eliminates the replica and the database link: they keep servicing reading `person` directly.\n\nWhat is left is a **replicated read model**: onboarding publishes customer events as a contract, servicing keeps a small table with customer id and display name, and joins locally. Onboarding remains the single owner and the only writer of the truth; servicing holds a derived copy for its own queries. The price is eventual consistency of a few seconds and the machinery to keep the copy correct.\n\nWith different requirements, the answer changes. For a detail page that shows one loan with the current customer name, a direct API call is simpler and always fresh. API composition is a good fit when the composed field is not used for sorting or filtering and the dependency is acceptable.',
    productionImplications:
      'A replicated copy needs the things a join never did: an initial backfill, a way to rebuild it from scratch, ordering or versioning so that an older event cannot overwrite a newer name, idempotent consumption, and a lag metric with an alert. Deletion matters as well: when onboarding erases a customer\'s personal data, every copy must follow, so erasure has to be an event too. Keep the copy minimal, because every replicated field is a field onboarding must keep publishing. During the migration, run the old join and the new table side by side and compare results before removing the grant on `person`.',
    misconceptions: [
      {
        claim: 'Copying data from another service breaks the single source of truth.',
        correction:
          'The source of truth is the single owner and writer. A derived, read-only copy that is refreshed from the owner\'s published events does not change who owns the data.',
      },
      {
        claim: 'Any cross-service join can be replaced by calling the other service\'s API.',
        correction:
          'Only when the joined field is not needed to select, sort or filter the rows, and when depending on the other service at request time is acceptable. Otherwise the data has to be local.',
      },
    ],
    modelAnswer:
      'I would keep a local copy in servicing: a small table with customer id and display name, fed by events from onboarding. The reason is in the requirements. The list is sorted, filtered and paginated by name, and that can only be done in one query where the name actually is. And it has to work when onboarding is down, so the name must already be local. A replica or a database link would keep servicing tied to the person table, which is the thing onboarding wants to change. The cost is a delay of a few seconds, which is allowed, and I take on the upkeep: backfill, idempotent and ordered updates, a lag alert and propagation of erasure. If this were a single-loan detail page I would just call the onboarding API.',
    followUps: [
      {
        prompt: 'How do you populate the copy initially, and how do you repair it if events were lost or applied in the wrong order?',
        difficulty: 'advanced',
        keyPoints: [
          'Backfill from a snapshot or bulk export provided by the owner, then switch to events from a known position',
          'Carry a version or timestamp per customer and ignore events older than the stored version',
          'Keep the ability to rebuild: replay from the log or re-run the snapshot',
          'Reconcile periodically by comparing counts or checksums with the owner',
        ],
      },
      {
        prompt: 'When would calling the onboarding API at request time have been the better choice?',
        difficulty: 'advanced',
        keyPoints: [
          'The field is only displayed, not used to select, sort or filter',
          'Freshness matters more than availability, for example data used for a decision',
          'The call volume is small and can be batched, such as one detail page',
          'The data is sensitive enough that copies should be avoided',
        ],
      },
    ],
    prerequisites: ['Database per service', 'Event-driven integration', 'Eventual consistency'],
    versions: [],
    references: [
      { title: 'Microservices.io: Shared database', url: 'https://microservices.io/patterns/data/shared-database.html', kind: 'article' },
      { title: 'Microservices.io: Database per service', url: 'https://microservices.io/patterns/data/database-per-service.html', kind: 'article' },
      { title: 'Microservices.io: API composition', url: 'https://microservices.io/patterns/data/api-composition.html', kind: 'article' },
      { title: 'Microservices.io: CQRS', url: 'https://microservices.io/patterns/data/cqrs.html', kind: 'article' },
      { title: 'Martin Fowler: Integration Database', url: 'https://martinfowler.com/bliki/IntegrationDatabase.html', kind: 'article' },
    ],
    hints: ['Where must the name be stored for one query to sort and paginate by it?', 'Which options still read the `person` table directly?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
