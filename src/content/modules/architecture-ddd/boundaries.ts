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
      'A lender offers unsecured consumer loans. One Java monolith with a single Oracle schema covers customer onboarding and identity checks, loan applications, credit decisioning (bureau data, scorecards, affordability), contract generation and e-signature, disbursement, loan servicing (repayment schedules, daily interest accrual, repayments, early settlement), collections for overdue loans, the general-ledger feed, customer notifications and regulatory reporting.\n\nSixty engineers in seven teams release the monolith together every two weeks. Decisioning rules change weekly and are held back by that cadence. Month-end reporting queries regularly slow down repayment processing.\n\nAn architect has proposed four services: `CustomerService`, `LoanService`, `PaymentService` and `DocumentService`, all reading and writing the existing schema "for now".\n\nAssess that proposal. Then describe the boundaries you would draw, the criteria behind them, how data ownership and consistency across boundaries would work, and what you would deliberately not split.',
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
      'At a consumer lender, the loan-servicing service renders a paginated "loans in arrears" screen. Each row shows a loan with the customer\'s display name, and operators sort and filter the list by that name. Today the query joins servicing\'s own `loan` table to `customer.person`, a table owned by the onboarding service in the same database.\n\nOnboarding wants to restructure `person` and move to its own database server, and cannot do either while other services read the table.\n\nRequirements for the replacement: sorting and filtering by name with pagination must keep working; the screen must stay available while the onboarding service is down; a changed name may take a few seconds to appear.\n\nWhich approach satisfies all of these?',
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
  {
    id: 'arch-boundaries-005',
    tags: ['database-per-service', 'data-ownership', 'microservices', 'postgresql'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Private data for a new service on a shared database cluster',
    prompt:
      'A team is extracting a notification service and wants to follow the database-per-service pattern. The platform team only offers shared PostgreSQL clusters; a dedicated cluster would take months to approve.\n\nWhich arrangement satisfies the intent of the pattern?',
    options: [
      {
        id: 'schema-role',
        text: 'A schema on the shared cluster that only the notification service\'s database role can access, with other services getting notification data through its API or events.',
        rationale:
          'Correct. The pattern is about the data being private to the service, so that only the service\'s code depends on its schema. A private schema enforced by database permissions provides that on a shared server.',
      },
      {
        id: 'single-writer',
        text: 'Notification tables in the shared schema that other services may read directly, provided only the notification service ever writes to them.',
        rationale:
          'A single writer is necessary but not enough. Readers depend on the table structure, so the service cannot change its schema without coordinating with them, which is the coupling the pattern exists to remove.',
      },
      {
        id: 'own-cluster',
        text: 'Only a dedicated database server satisfies the pattern, so the extraction should wait until the service has its own cluster.',
        rationale:
          'Private tables, a private schema or a private server are all ways to implement the pattern. A separate server adds resource isolation, which is a separate concern and can come later.',
      },
      {
        id: 'prefix',
        text: 'Notification tables in the shared schema with a `notif_` prefix, so that ownership is visible to everyone who writes queries.',
        rationale:
          'A naming convention documents ownership but does not enforce it. Nothing stops another service from reading or joining the tables, and over time some will.',
      },
      {
        id: 'replica',
        text: 'A read replica of the shared database for the service\'s queries, with its writes going to the shared primary.',
        rationale:
          'The service would still read and write the shared schema, so nothing about ownership changes; the replica only moves where reads are served.',
      },
    ],
    answer: 'schema-role',
    explanation:
      'Database per service means that a service\'s persistent data is **private to that service** and accessible to others only through its API. The point is independent change: the team can alter its schema, move to another store or rewrite its queries without negotiating with other teams.\n\nThat privacy can be implemented at different levels: private tables, a private schema, or a private database server. On a shared PostgreSQL cluster, a schema owned by a role that only the service uses, with no grants to other roles, enforces it. Other services obtain the data they need through the service\'s API or through events it publishes, and keep their own copies when they need to query them.\n\nTwo concerns are often mixed up:\n\n- **Ownership** (who may depend on the schema) is what the pattern is about, and the private schema solves it.\n- **Isolation** (whether another workload can exhaust CPU, I/O or connections) is not solved by a shared cluster. If the notification service generates heavy load, or a noisy neighbour threatens it, a separate server becomes worthwhile. That decision can be made later, and moving a private schema to its own server is far easier than untangling shared tables.',
    productionImplications:
      'Enforce ownership with permissions, not conventions: separate roles per service, no cross-schema grants, and a check in the migration pipeline that rejects grants to other services. On a shared cluster, watch the shared resources: connection limits per role, statement timeouts, and per-schema I/O, so that one service cannot take down the others. Plan backups and restores per schema if services need independent recovery points, because a cluster-level point-in-time restore rolls back every tenant.',
    misconceptions: [
      {
        claim: 'Database per service requires a separate database server for every service.',
        correction:
          'It requires that the data be private to the service. Separate servers are one implementation; private schemas or tables with enforced permissions are others, with weaker resource isolation.',
      },
      {
        claim: 'Letting other services read your tables is harmless as long as only you write them.',
        correction:
          'Readers couple to your schema just as writers do. Any column rename or restructuring becomes a cross-team change.',
      },
    ],
    modelAnswer:
      'The pattern is about the data being private, not about the hardware. A schema on the shared cluster that only the notification service\'s role can access satisfies it: nobody else can depend on the tables, so the team can change them freely, and other services get the data through the API or events. Letting others read the tables, or relying on a naming prefix, keeps the coupling. A dedicated server adds resource isolation, which is a separate question; I would revisit it if the service\'s load or a noisy neighbour becomes a problem.',
    followUps: [
      {
        prompt: 'What would make you move the notification schema to its own database server later?',
        difficulty: 'intermediate',
        keyPoints: [
          'Resource contention: the service\'s load affects others, or others affect it',
          'Different availability, backup or recovery requirements from the shared cluster',
          'Different engine or version needs, for example a store better suited to its access pattern',
          'Compliance or data-residency requirements that apply to this data only',
        ],
      },
    ],
    prerequisites: ['Microservice data ownership', 'Database roles and permissions'],
    versions: [],
    references: [
      { title: 'Microservices.io: Database per service', url: 'https://microservices.io/patterns/data/database-per-service.html', kind: 'article' },
      { title: 'PostgreSQL 17 documentation: Schemas', url: 'https://www.postgresql.org/docs/17/ddl-schemas.html', kind: 'official' },
      { title: 'Building Microservices, 2nd edition (Newman)', kind: 'book', locator: 'Chapter 2, How to Model Microservices' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-boundaries-006',
    tags: ['monolith-decomposition', 'change-coupling', 'service-boundaries', 'data-ownership'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'multi',
    title: 'Reading change coupling before extracting services',
    prompt:
      'Before extracting services from an online shop\'s monolith, a team collects twelve months of version history and runtime data for pairs of modules (exhibit).\n\nWhich conclusions does the data support? Select all that apply.',
    exhibits: [
      {
        id: 'coupling',
        kind: 'table',
        title: 'Module pairs, last twelve months',
        columns: ['Module pair', 'Commits touching both', 'Commits touching A / B', 'Synchronous calls between them per checkout', 'Tables written by both'],
        rows: [
          ['pricing / promotions', 184, '230 / 205', 14, 2],
          ['checkout / invoicing', 21, '310 / 140', 1, 0],
          ['catalog / shipping', 9, '150 / 120', 0, 0],
          ['cart / checkout', 41, '180 / 310', 3, '1 (cart)'],
          ['shipping / invoicing', 4, '120 / 140', 0, 0],
        ],
        caption: 'Commits from version control; calls and table writes from production tracing and database audit.',
      },
    ],
    options: [
      {
        id: 'pricing-together',
        text: 'Pricing and promotions should be kept together, in one service or in the monolith.',
        rationale:
          'Correct. Split apart, most of their changes would become coordinated releases of two services. 184 of 230 pricing commits (80%) and 184 of 205 promotions commits (90%) touch both. Add 14 calls per checkout and two jointly written tables, and the pair behaves as one capability.',
      },
      {
        id: 'invoicing-first',
        text: 'Invoicing is a reasonable early extraction candidate, as it rarely changes together with checkout and shares no written tables.',
        rationale:
          'Correct. Only 21 of 140 invoicing commits (15%) also touch checkout, the runtime interaction is a single call per checkout, and there is no shared write ownership to untangle.',
      },
      {
        id: 'cart-owner',
        text: 'Before checkout is extracted, the `cart` table that both cart and checkout write needs a single owner.',
        rationale:
          'Correct. Two writers of one table cannot be separated into two services without either keeping a shared database or deciding who owns the data. The other module then reaches it through the owner\'s API.',
      },
      {
        id: 'catalog-merge',
        text: 'Catalog and shipping should be merged into one module, since 9 commits touching both show that their changes are coupled.',
        rationale:
          'Nine co-changes against 150 and 120 commits is about 6 to 8%, which is normal background coupling, with no calls and no shared tables. It is no argument for merging.',
      },
      {
        id: 'cache',
        text: 'Pricing and promotions can be split safely if a cache is placed between them to absorb the 14 calls per checkout, since the change coupling then no longer matters.',
        rationale:
          'A cache addresses latency, not the 80 to 90% change coupling or the jointly written tables, which would still force coordinated releases and cross-service consistency.',
      },
      {
        id: 'low-cochange-safe',
        text: 'Any pair with under 10% shared commits can be split safely, whatever the number of synchronous calls between them at run time.',
        rationale:
          'Change coupling is one signal. Runtime coupling matters too: a pair with low co-change but many synchronous calls per request would add latency and failure points on the critical path.',
      },
    ],
    answer: ['pricing-together', 'invoicing-first', 'cart-owner'],
    explanation:
      'Good boundaries keep most changes inside one unit, keep chatty interactions inside one process, and give each piece of data one owner. The table measures exactly those three things.\n\n- **Change coupling** (commits touching both): for pricing and promotions, 184 / 230 = 80% and 184 / 205 = 90%. They change as one thing. Splitting them would turn most features into coordinated releases of two services. For checkout and invoicing, 21 / 140 = 15% of invoicing commits touch checkout; for catalog and shipping, 9 / 120 = 7.5% at most. Those are normal background levels.\n- **Runtime coupling** (synchronous calls per checkout): 14 calls between pricing and promotions on one checkout would become 14 network calls, each a latency and failure point. One call between checkout and invoicing is cheap to put on a network.\n- **Write ownership** (tables written by both): two jointly written tables make pricing and promotions even harder to separate. The single shared `cart` table must get one owner before checkout or cart is extracted.\n\nThe data supports extracting invoicing early, keeping pricing and promotions together, and resolving cart ownership first. It does not support merging catalog and shipping, and it does not show that low co-change alone makes a split safe. Version-history data should still be checked with domain experts: some coupling comes from cross-cutting refactorings, not from the domain.',
    productionImplications:
      'Change coupling can be measured cheaply from version control and is one of the best predictors of whether a split will reduce or increase coordination. Exclude mechanical commits (formatting, dependency bumps, mass renames) before counting, or they inflate every pair. Combine it with tracing data for runtime calls and with database audit or query logs for table access. Repeat the measurement after each extraction: if coordinated releases between the new service and the monolith stay high, the boundary is wrong, and merging back is cheaper than living with it.',
    misconceptions: [
      {
        claim: 'Modules that call each other often should be split into services so that they can scale independently.',
        correction:
          'Frequent calls are an argument for keeping modules in one process. Independent scaling needs a different load profile, not a chatty interface.',
      },
      {
        claim: 'Version-history analysis can decide service boundaries on its own.',
        correction:
          'It shows where change has clustered in the past. It must be combined with domain knowledge, runtime data and data ownership, and some coupling reflects past design mistakes rather than the domain.',
      },
    ],
    modelAnswer:
      'Pricing and promotions change together in 80 to 90% of their commits, talk 14 times per checkout and share two tables, so they are one capability and I would not split them. Invoicing is a good early candidate: only 15% of its commits touch checkout, it is called once per checkout, and it shares no written tables. The cart table has two writers, so it needs a single owner before checkout moves. Catalog and shipping at under 8% co-change are fine as they are, a cache would not fix the pricing coupling, and low co-change alone does not make a split safe if the runtime interaction is chatty.',
    followUps: [
      {
        prompt: 'How would you collect change-coupling data from a Git repository, and what would you filter out?',
        difficulty: 'advanced',
        keyPoints: [
          'Map files to modules by path, then count commits (or tickets) touching each pair of modules',
          'Normalise by each module\'s total commits, so busy modules do not dominate',
          'Exclude mass changes: formatting, dependency upgrades, renames, generated code',
          'Grouping by ticket or pull request instead of commit captures changes split over several commits',
        ],
      },
    ],
    prerequisites: ['Coupling and cohesion', 'Service boundaries', 'Version control history'],
    versions: [],
    references: [
      { title: 'Your Code as a Crime Scene, 2nd edition (Tornhill)', kind: 'book', locator: 'Part II, chapters on temporal (change) coupling' },
      { title: 'Monolith to Microservices (Newman)', kind: 'book', locator: 'Chapter 2, Planning a Migration' },
      { title: 'Zhamak Dehghani: How to break a monolith into microservices', url: 'https://martinfowler.com/articles/break-monolith-into-microservices.html', kind: 'article' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: '50cd5cf70b52d725', limitations: 'Options reworded to remove answer cues on 2026-12-07; new distractors checked against the exhibit.' },
  },
  {
    id: 'arch-boundaries-007',
    tags: ['monolith-decomposition', 'database-split', 'data-ownership', 'incremental-migration'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Separating a module\'s tables while extracting it',
    prompt:
      'A team is extracting the notification module from a monolith that uses one PostgreSQL database. Other modules currently join and update the notification tables directly.\n\nThe team wants every step to be verifiable and reversible on its own, and the new service must never share tables with other code once it runs as a separate process. Put the steps in order.',
    items: [
      {
        id: 'inventory',
        text: 'List every query from other modules that reads or writes the notification tables, including joins and foreign keys that reference them.',
      },
      {
        id: 'api',
        text: 'Inside the monolith, replace those queries with calls to the notification module\'s API, and replace cross-module foreign keys with checks in code.',
      },
      {
        id: 'schema',
        text: 'Move the notification tables into a schema that only the notification module\'s database role may access, and confirm that nothing else breaks.',
      },
      {
        id: 'deploy',
        text: 'Deploy the notification module as a separate service that uses that schema, with the monolith calling it over the network.',
      },
      {
        id: 'server',
        text: 'Copy the schema to a database server dedicated to the new service and switch the service\'s connection to it.',
      },
      {
        id: 'drop',
        text: 'Drop the notification schema from the monolith\'s database after a period with no access to it.',
      },
    ],
    order: ['inventory', 'api', 'schema', 'deploy', 'server', 'drop'],
    explanation:
      'The order follows from dependencies between the steps.\n\n1. **Inventory first.** You cannot remove access you have not found. Joins, foreign keys, reports and batch jobs that touch the tables are all access paths.\n2. **Route access through the module\'s API, still in-process.** This is where most of the work is, and doing it inside the monolith keeps it cheap: method calls, one transaction, one deployment. Foreign keys across the future boundary must go, because they cannot span two databases.\n3. **Enforce privacy with a schema and role.** Revoking access proves that step 2 is complete; anything missed fails loudly while it is still one deployment and easy to fix. It must precede step 4 because of the requirement that the service never shares tables.\n4. **Extract the process.** The module already owns its data exclusively, so the extraction only changes how it is called.\n5. **Move to a dedicated server.** The service, which now exists, gets its own resources. This step refers to the service\'s connection, so it comes after extraction, and it is independent of the code.\n6. **Drop the old schema last.** It is the only irreversible step.\n\nThe principle is to separate the data inside the monolith first, where mistakes are cheap, and to put the network in only once the boundary is real.',
    productionImplications:
      'The expensive surprises in database splits are hidden access paths: reporting tools with their own credentials, nightly batch jobs, ad hoc queries in runbooks, and foreign keys that enforce rules nobody remembers. Database audit logs and `pg_stat_statements` help find them. Replacing a foreign key with an application check changes failure behaviour, so decide explicitly what happens to dangling references. Keep the copy-to-new-server step reversible by replicating or by keeping the old schema read-only until the cutover is verified.',
    misconceptions: [
      {
        claim: 'The code should be extracted first, and the database split can follow later.',
        correction:
          'A service that still shares tables with the monolith cannot change or deploy its data independently, and the hardest part of the migration remains. Newman discusses both orders; the requirement in this scenario rules out sharing.',
      },
      {
        claim: 'Foreign keys between the two modules can be kept until the end.',
        correction:
          'Foreign keys cannot cross databases or schemas owned by different services in a meaningful way, and they block removing grants. They are replaced by checks or eventual reconciliation during the split.',
      },
    ],
    modelAnswer:
      'I start by finding every access path into the notification tables, including joins and foreign keys. Then, still inside the monolith, I replace them with calls to the module\'s API and replace the foreign keys with checks, which is cheap while it is one process. Next I move the tables into a schema only the module\'s role can access, which proves nothing else reaches in. Only then do I deploy the module as a separate service. After that, the service can move to its own database server, and finally I drop the old schema, which is the only step I cannot undo.',
    followUps: [
      {
        prompt: 'A report in the monolith joins orders with notification delivery status. How do you replace that join?',
        difficulty: 'advanced',
        keyPoints: [
          'If it is an operational screen with filtering on status, keep a local copy of the status fed by events from the notification service',
          'If it is analytical reporting, feed both data sets into a reporting store via events or change data capture',
          'If it displays status only for a single order, an API call may be enough',
          'Agree on the staleness the report can tolerate',
        ],
      },
    ],
    prerequisites: ['Database per service', 'Foreign keys and referential integrity'],
    versions: [],
    references: [
      { title: 'Monolith to Microservices (Newman)', kind: 'book', locator: 'Chapter 4, Decomposing the Database' },
      { title: 'Microservices.io: Database per service', url: 'https://microservices.io/patterns/data/database-per-service.html', kind: 'article' },
      { title: 'PostgreSQL 17 documentation: pg_stat_statements', url: 'https://www.postgresql.org/docs/17/pgstatstatements.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-boundaries-008',
    tags: ['availability', 'synchronous-coupling', 'microservices', 'service-boundaries'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Downtime of a checkout that calls five services in sequence',
    prompt:
      'After a decomposition, every checkout request is handled by a checkout service that synchronously calls five other services: customer, pricing, inventory, payment and fraud. Each of the six services, checkout included, is available 99.9% of the time. Assume failures are independent and there are no fallbacks, caches or retries that could mask an outage.\n\nEstimate how many minutes per 30-day month checkout requests fail because at least one of the six services is unavailable.',
    unit: 'minutes per 30 days',
    expected: 258.6,
    fullWithinPct: 10,
    partialWithinFactor: 2,
    explanation:
      'A request succeeds only if all six services are up. With independent failures, the availabilities multiply:\n\n- Availability of the chain: 0.999^6 = 0.99401, about 99.40%.\n- Unavailability: 1 - 0.99401 = 0.00599.\n- Minutes in 30 days: 30 x 24 x 60 = 43,200.\n- Expected failing minutes: 43,200 x 0.00599 = about 258.6.\n\nA quick approximation gives the same order: for small failure probabilities, the unavailabilities roughly add, 6 x 0.1% = 0.6%, and 0.6% of 43,200 is 259.2 minutes.\n\nCompare one service at 99.9%: 43.2 minutes a month. Making checkout depend synchronously on five more services multiplied its expected downtime by six, even though every service met its own target.\n\nThe independence assumption is optimistic in one way (shared infrastructure causes correlated outages, which in reality often coincide) and pessimistic in another (correlated outages overlap, so their minutes are not added). The estimate is a planning figure, not a prediction.',
    productionImplications:
      'Synchronous dependency chains lower the achievable availability of the caller, which is why boundaries that put many services on one request path are expensive. The remedies are architectural: keep data the request needs local (replicated read models), make non-essential calls asynchronous or optional (fraud scoring after authorisation, recommendations with a fallback), merge services that always participate together, and add timeouts and bulkheads so that a slow dependency does not consume the caller\'s resources. When setting service-level objectives, a service cannot promise more than the product of its hard dependencies allows unless it can degrade gracefully.',
    misconceptions: [
      {
        claim: 'If every service meets 99.9%, the system meets 99.9%.',
        correction:
          'For a request that needs all of them, availabilities multiply. Six hard dependencies at 99.9% give about 99.4%.',
      },
      {
        claim: 'Retries make the dependency chain as available as its best component.',
        correction:
          'Retries help with short transient failures. During a real outage of a hard dependency, every retry fails too, and retries add load to the failing service.',
      },
    ],
    modelAnswer:
      'All six have to be up, so with independence I multiply: 0.999 to the sixth is about 99.4%. That leaves 0.6% unavailability, and 0.6% of 43,200 minutes is roughly 259 minutes a month, against 43 for a single service. That is the cost of putting five synchronous dependencies on the checkout path. To improve it I would keep the data checkout needs locally, move non-essential calls off the critical path or give them fallbacks, and question boundaries that always have to participate together.',
    followUps: [
      {
        prompt: 'Fraud scoring may be skipped for orders under 50 EUR when the fraud service is down. How does that change the estimate, and what does it cost?',
        difficulty: 'advanced',
        keyPoints: [
          'For eligible orders, fraud is no longer a hard dependency, so their chain has five services: 0.999^5 is about 99.5%',
          'Overall availability becomes a weighted mix of the two populations of orders',
          'The business accepts higher fraud risk during fraud-service outages; that risk must be quantified and bounded',
          'The fallback path must be tested regularly, or it fails when needed',
        ],
      },
    ],
    prerequisites: ['Probability of independent events', 'Service-level objectives'],
    versions: [],
    references: [
      { title: 'Ben Treynor, Mike Dahlin, Vivek Rau, Betsy Beyer: The Calculus of Service Availability (ACM Queue)', url: 'https://queue.acm.org/detail.cfm?id=3096459', kind: 'article' },
      { title: 'Site Reliability Engineering: Embracing Risk', url: 'https://sre.google/sre-book/embracing-risk/', kind: 'book' },
      { title: 'Martin Fowler: Microservice Trade-Offs', url: 'https://martinfowler.com/articles/microservice-trade-offs.html', kind: 'article' },
    ],
    hints: ['A request succeeds only if every service on its path is up.', 'A 30-day month has 43,200 minutes.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-boundaries-009',
    tags: ['service-boundaries', 'aggregate', 'distributed-monolith', 'tracing', 'monolith-decomposition'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A trace of order creation after a decomposition',
    prompt:
      'During a decomposition, a team split order handling into `order-service`, which stores order headers, and `order-line-service`, which stores order lines. Business rules state that an order has at least one line and that its total must not exceed the customer\'s order limit.\n\nThe exhibit shows the trace of a failed request that submitted three lines. The client received an error, but the header and the first two lines stayed committed. Support now finds several orders a day whose lines differ from what the customer submitted.\n\nThe team asks for the root cause and the change that removes it. Which is it?',
    exhibits: [
      {
        id: 'trace',
        kind: 'trace',
        title: 'POST /orders with three lines',
        spans: [
          { id: 'root', service: 'order-service', op: 'POST /orders', startMs: 0, durMs: 1790, error: true },
          { id: 'header', parent: 'root', service: 'order-service', op: 'INSERT order_header (commit)', startMs: 4, durMs: 9 },
          { id: 'line1', parent: 'root', service: 'order-line-service', op: 'POST /orders/{id}/lines', startMs: 18, durMs: 540 },
          { id: 'price1', parent: 'line1', service: 'pricing-service', op: 'GET /prices/{sku}', startMs: 26, durMs: 505 },
          { id: 'line2', parent: 'root', service: 'order-line-service', op: 'POST /orders/{id}/lines', startMs: 562, durMs: 610 },
          { id: 'price2', parent: 'line2', service: 'pricing-service', op: 'GET /prices/{sku}', startMs: 570, durMs: 580 },
          { id: 'line3', parent: 'root', service: 'order-line-service', op: 'POST /orders/{id}/lines (client timeout 600 ms)', startMs: 1180, durMs: 600, error: true },
          { id: 'price3', parent: 'line3', service: 'pricing-service', op: 'GET /prices/{sku}', startMs: 1188, durMs: 590 },
        ],
      },
    ],
    options: [
      {
        id: 'merge',
        text: 'The boundary cuts through one aggregate; move the lines back into the order service so one local transaction stores them.',
        rationale:
          'Correct. With the lines back in the order service, an order and its lines are validated and stored in one local transaction. The header and lines share invariants (at least one line, total within the limit), so they form one consistency boundary. Placing them in two services is what makes partial orders possible.',
      },
      {
        id: 'parallel',
        text: 'The line calls run one after another; sending them in parallel removes the timeout and therefore the partial orders.',
        rationale:
          'Parallel calls shorten the request, but any single call can still fail after others have committed, so partial orders remain.',
      },
      {
        id: 'bulk',
        text: 'The line service is called once per line; a bulk endpoint that stores all lines of an order in one call removes the problem.',
        rationale:
          'Fewer calls, but the header and the lines are still committed in two services. A failed or timed-out bulk call after the header commit leaves the same inconsistency.',
      },
      {
        id: 'saga',
        text: 'Failures are not compensated; a saga that deletes the header and any stored lines when a line call fails removes the problem.',
        rationale:
          'A saga can clean up, but it treats the symptom: it adds compensation logic, intermediate states and a visible window of inconsistency to protect an invariant that one local transaction would enforce outright.',
      },
      {
        id: 'timeout',
        text: 'The 600 ms client timeout is too short for the pricing call; raising it to several seconds removes the failures.',
        rationale:
          'The third call would probably have succeeded with a longer timeout, but any other failure (a crash, a validation error on line three) still leaves a partial order.',
      },
    ],
    answer: 'merge',
    explanation:
      'The trace shows the mechanics: `order-service` commits the header at 4 ms, then makes three sequential calls to `order-line-service`, each of which commits a line after a pricing lookup. The third call exceeds the 600 ms client timeout, the request fails, and nothing undoes the header and the first two lines.\n\nThe timeout is the trigger, not the cause. The cause is that an order and its lines are **one aggregate**: the rules "at least one line" and "total within the limit" relate the header to all its lines, so they must be checked and committed together. Splitting them across two services turned a local transaction into a distributed one, and every failure between the calls now leaves a broken order.\n\nParallel calls, a bulk endpoint or a longer timeout make the failure rarer but leave the cause in place. A saga with compensation makes the split workable, at the price of intermediate states, compensation code and a window in which an invalid order is visible; that is a reasonable price for a process that genuinely spans capabilities (payment, shipping), not for the internal consistency of one aggregate.\n\nThe broader lesson for decomposition: service boundaries should never cut through an aggregate. A good boundary contains whole consistency boundaries, and what crosses it can tolerate eventual consistency.',
    productionImplications:
      'Splitting an aggregate across services produces a characteristic pattern: data-repair scripts that run weekly, reconciliation reports, support tickets about orders that look wrong, and latency that grows with the number of child items. Distributed tracing makes it visible as a fan-out of write calls from one request to another service. Before merging back, check for other consumers of `order-line-service`, migrate its data into the order service\'s store, and keep the old API as a read-only facade until callers have moved. Merging services is a legitimate outcome of learning, not a failure.',
    misconceptions: [
      {
        claim: 'Smaller services are always better, so splitting header and lines increases modularity.',
        correction:
          'Splitting inside a consistency boundary increases coupling: both services must change together and coordinate every write. Size follows from the boundary criteria.',
      },
      {
        claim: 'Any cross-service consistency problem is solved by introducing a saga.',
        correction:
          'Sagas manage processes that legitimately span services. When the invariant belongs to a single aggregate, the right fix is to put the aggregate in one service.',
      },
    ],
    modelAnswer:
      'The timeout is only the trigger. The header is committed first and each line is committed separately in another service, so any failure partway leaves a partial order. The real problem is that order and lines are one aggregate: at least one line and the total limit relate the header to all of its lines, so they have to be committed together. I would move the lines back into the order service. Parallel calls, a bulk endpoint or a longer timeout make it rarer but do not remove it, and a saga would add compensation and visible bad states to protect something one local transaction enforces for free.',
    followUps: [
      {
        prompt: 'Other teams already call `order-line-service` to read lines. How do you merge it back without breaking them?',
        difficulty: 'advanced',
        keyPoints: [
          'Move ownership and data into the order service first, with the old line endpoints proxied to it',
          'Keep the old API as a read-only facade with a deprecation period and usage metrics',
          'Publish order events that include lines, so consumers that only need copies can move to events',
          'Remove the facade when traffic to it reaches zero',
        ],
      },
    ],
    prerequisites: ['Aggregates and invariants', 'Distributed tracing', 'Sagas'],
    versions: [],
    references: [
      { title: 'Microservices.io: Decompose by subdomain', url: 'https://microservices.io/patterns/decomposition/decompose-by-subdomain.html', kind: 'article' },
      { title: 'Vaughn Vernon: Effective Aggregate Design, part I', url: 'https://www.dddcommunity.org/library/vernon_2011/', kind: 'article' },
      { title: 'Building Microservices, 2nd edition (Newman)', kind: 'book', locator: 'Chapter 2, How to Model Microservices' },
    ],
    hints: ['When is each piece of data committed in the trace?', 'Which rules relate the header to its lines?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-boundaries-010',
    tags: ['legacy-modernisation', 'integration-database', 'shared-database', 'change-data-capture', 'oracle', 'strangler-fig'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Modernising an order system that others integrate with through its tables',
    prompt:
      'A distributor runs a 15-year-old order-management system on Oracle. About 400 PL/SQL packages hold pricing and stock-allocation logic, and triggers write audit rows and adjust stock levels. Five other systems integrate with it **directly through its tables**: a warehouse system reads orders and writes pick status, a nightly finance job reads shipped orders and writes back `invoice_status`, a CRM reads customers, a reporting platform reads almost everything, and a partner portal inserts orders.\n\nThe company wants order management moved to new Java services and, eventually, off this schema, without a feature freeze and without breaking the five consumers.\n\nDescribe how you would approach this.',
    rubric: [
      { id: 'inventory', text: 'Starts by finding every consumer and access path (database audit, query statistics, credentials per system), including writes back into the schema', weight: 3, level: 'must' },
      { id: 'contracts', text: 'Turns implicit table integrations into explicit contracts (APIs, events, or transitional views owned by the order team) before changing the schema', weight: 3, level: 'must' },
      { id: 'incremental', text: 'Proposes an incremental, capability-by-capability migration (Strangler Fig) with one system of record per data set at any time, and rejects a big-bang cutover', weight: 3, level: 'must' },
      { id: 'behaviour', text: 'Captures existing behaviour of PL/SQL and triggers with characterisation tests or parallel runs before reimplementing it, including hidden side effects in triggers', weight: 2, level: 'senior' },
      { id: 'cdc', text: 'Uses change data capture or an outbox to publish changes from the legacy schema reliably, instead of dual writes from application code', weight: 2, level: 'senior' },
      { id: 'write-ownership', text: 'Resolves write-backs (finance writing `invoice_status`, portal inserting orders) by assigning ownership and moving those writes to APIs or events', weight: 2, level: 'senior' },
      { id: 'acl', text: 'Protects the new model from the legacy one with an anti-corruption layer, and keeps legacy concepts out of new services', weight: 2, level: 'senior' },
      { id: 'sequence', text: 'Sequences the work by risk and value: read-only consumers and reporting first, high-risk logic such as allocation later', weight: 2, level: 'staff' },
      { id: 'organisation', text: 'Addresses the people side: owners of the five consuming systems, migration deadlines, funding to finish, and measures of progress', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Plans a big-bang rewrite with one cutover weekend',
      'Ignores the five systems that read and write the tables directly',
      'Proposes that new services write to both the new store and the Oracle schema from application code',
      'Assumes the triggers and PL/SQL can be ignored or translated mechanically without verifying behaviour',
      'Moves or renames tables before consumers have migrated to a contract',
    ],
    explanation:
      'This is an **integration database**: the schema is the interface for five systems, so every column is a contract nobody wrote down. Modernising it is mostly about turning implicit contracts into explicit ones, and only then about rewriting logic.\n\n**1. Find every access path.** Each consuming system should have its own credentials; if not, that is the first change. Oracle\'s auditing and the SQL statistics show which statements each one runs. Writes matter most: the finance job writing `invoice_status` and the portal inserting orders are co-owners of the data today.\n\n**2. Give consumers contracts.** For read-only consumers, publish events or provide APIs; reporting is a natural first customer for change data capture into its own store. Where a consumer cannot change quickly, a view owned by the order team is a transitional contract that decouples it from the physical tables. Writers move to APIs: the portal places orders through an order API; finance reports invoicing results through an API or event, and the order context decides how to store them.\n\n**3. Capture behaviour.** PL/SQL and triggers contain rules nobody can list. Characterisation tests that record current outputs for real inputs, and parallel runs that compare old and new results, are the only safe way to reimplement them. Triggers deserve special attention because their side effects (stock adjustments, audit rows) happen invisibly.\n\n**4. Migrate capability by capability.** Choose a slice, for example order intake from the partner portal, implement it in a new service behind an anti-corruption layer, and decide explicitly which system is the system of record for each data set at each stage. Use change data capture from Oracle (for example Debezium\'s Oracle connector reading the redo log via LogMiner) or an outbox to keep the other side updated; never dual-write from application code. Leave allocation, the riskiest logic, until the approach is proven.\n\n**5. Retire.** Each slice ends when the old code and its tables are gone and no consumer reads them.\n\nThe organisational part is half the work: five teams must change their integrations, which needs agreed deadlines, support, and funding that lasts until the end rather than until the easy slices are done.',
    productionImplications:
      'The main operational risks are invisible consumers that break when something moves, two systems of record silently disagreeing, and trigger side effects that stop happening when writes move to new code. Mitigations: per-system database credentials and audit before any change, reconciliation jobs comparing legacy and new data for each migrated data set, alerting on CDC lag, and parallel runs with automated comparison before each cutover. Keep the legacy path available for rollback until the comparison has been clean for a full business cycle, including month-end and any seasonal peaks.',
    misconceptions: [
      {
        claim: 'The safest path is to rewrite everything and switch over once the new system is complete.',
        correction:
          'Big-bang rewrites of systems with years of embedded rules fail often: the target moves, hidden behaviour is missed, and nothing reaches production for a long time. Incremental replacement delivers and validates in slices.',
      },
      {
        claim: 'Database views fully decouple consumers from the schema.',
        correction:
          'Views decouple consumers from the physical tables but still couple them to the database and its availability. They are a transitional contract, not the end state.',
      },
      {
        claim: 'Logic in stored procedures can be translated line by line into Java.',
        correction:
          'Line-by-line translation copies the legacy model and its accidental behaviour. Capture behaviour with tests, then reimplement in the new model, deciding consciously which quirks to keep.',
      },
    ],
    modelAnswer:
      'The schema is the integration interface for five systems, so I treat every table as an undocumented contract. First I find all access paths: separate credentials per consuming system, then Oracle auditing and SQL statistics to see exactly what each one reads and, more importantly, writes. Finance writing invoice status and the portal inserting orders mean those systems co-own the data today.\n\nNext I give each consumer an explicit contract. Reporting gets a feed through change data capture into its own store. Read-only consumers get events or APIs, with a view owned by our team as a stopgap where they cannot move quickly. Writers move to APIs: the portal places orders through an order API, finance reports invoicing results through an API or event.\n\nIn parallel I capture behaviour, because 400 packages and the triggers hide rules nobody can list. Characterisation tests and parallel runs with automated comparison are my safety net, with extra attention on trigger side effects like stock adjustments.\n\nThen I migrate slice by slice, starting with something valuable and contained like partner order intake, with an anti-corruption layer and a clear system of record per data set at each stage. Data flows between old and new through CDC or an outbox, never dual writes. Allocation, the riskiest logic, comes last. Each slice ends when the old code and tables are gone.\n\nAnd I would be explicit that five other teams have to change their integrations, so this needs agreed deadlines and funding that lasts beyond the easy slices.',
    followUps: [
      {
        prompt: 'How do you find every system and job that touches the schema, given that some use shared credentials?',
        difficulty: 'advanced',
        keyPoints: [
          'Issue separate database accounts per consuming system and retire shared ones, with a deadline',
          'Enable auditing of access to the relevant tables and sample SQL statistics over a full business cycle, including month-end',
          'Correlate the client host and program name that the audit trail records for each session with known systems',
          'Revoke access tentatively in lower environments, and announce brown-outs before revoking in production',
        ],
        modelAnswer:
          'I would make the access attributable first: every system gets its own database account, and the shared accounts get a retirement date. Then I enable auditing on the relevant tables and collect SQL statistics for at least a full business cycle, including month-end and quarter-end, because some jobs only run then. The client host and program name that Oracle records for each audited session help attribute the remaining shared-account traffic. Before revoking anything in production, I revoke in test environments and, where needed, run announced brown-outs, short planned revocations that flush out the consumers nobody told us about.',
      },
      {
        prompt: 'The nightly finance job writes `invoice_status` into the orders table. How do you handle that ownership during the migration?',
        difficulty: 'expert',
        keyPoints: [
          'Invoice status is a finance fact; the order context should consume it, not let finance write its tables',
          'Introduce an API or event through which finance reports invoicing results, and store it in the order context in its own terms',
          'During transition, translate the legacy column into the new contract with CDC or a trigger-fed outbox, keeping one writer per data item',
          'Agree a cutover date with the finance team and reconcile old and new values until then',
        ],
        modelAnswer:
          'Invoice status is a finance fact, so finance should own it and the order context should consume it rather than finance writing into order tables. I would introduce an invoicing-result event or API from finance, and the order context would record what it needs in its own model, for example that an order is invoiced. During the transition the finance job keeps writing the column, and change data capture turns those writes into the new event so that new services already consume the contract. When finance switches to publishing the event directly, the column stops being written and we reconcile both sources for a few cycles before removing it. At every point there is exactly one writer for each fact.',
      },
      {
        prompt: 'Stock allocation lives in PL/SQL and is the riskiest logic. Would you port it, wrap it, or leave it in the database, and how would you decide?',
        difficulty: 'expert',
        keyPoints: [
          'Wrapping it behind a service API first moves callers to a contract without changing behaviour',
          'Porting is justified when the logic must change often or the database must be retired; it needs characterisation tests and a parallel run',
          'Leaving it in place can be legitimate for a long time if it is stable and isolated behind an API',
          'Decide by rate of change, the cost of the platform, available expertise and risk',
        ],
        modelAnswer:
          'I would wrap it first: put a service API in front of the allocation procedures so that callers depend on a contract, not on the packages. That is low risk and decouples the decision. Whether to port it then depends on how often allocation needs to change and whether the database must go. If the business changes allocation rules every month and the PL/SQL is slowing that down, porting pays, and I would do it with characterisation tests built from production data and a parallel run comparing allocations over a full cycle, including peak periods. If it is stable and the database stays for other reasons, leaving it behind the API for years is a respectable decision.',
      },
    ],
    prerequisites: ['Strangler Fig migration', 'Change data capture', 'Anti-corruption layer'],
    versions: [
      { tech: 'Oracle Database', range: '19c and later', note: 'Unified auditing is available for attributing access; Debezium\'s Oracle connector reads changes through LogMiner by default.' },
    ],
    references: [
      { title: 'Martin Fowler: Integration Database', url: 'https://martinfowler.com/bliki/IntegrationDatabase.html', kind: 'article' },
      { title: 'Martin Fowler and colleagues: Patterns of Legacy Displacement', url: 'https://martinfowler.com/articles/patterns-legacy-displacement/', kind: 'article' },
      { title: 'Oracle Database 19c Security Guide: Introduction to Auditing', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/dbseg/introduction-to-auditing.html', kind: 'official' },
      { title: 'Debezium documentation: Oracle connector', url: 'https://debezium.io/documentation/reference/stable/connectors/oracle.html', kind: 'official' },
      { title: 'Monolith to Microservices (Newman)', kind: 'book', locator: 'Chapter 4, Decomposing the Database' },
      { title: 'Working Effectively with Legacy Code (Feathers)', kind: 'book', locator: 'Chapter 13, I Need to Make a Change, but I Don\'t Know What Tests to Write' },
    ],
    estimatedSeconds: 1200,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['explanation', 'rubric', 'references', 'claims', 'versions'], limitations: 'Debezium adapter default and Oracle unified-audit columns were checked against their documentation. The migration approach is judgement, and the book locators (Newman, Feathers) were not checked. Oracle 19c was the only version read.', fingerprint: 'c79168c01f4b9efa' },
  },
  {
    id: 'arch-boundaries-011',
    tags: ['bounded-context', 'microservices', 'modular-monolith', 'strategic-ddd'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Bounded contexts and deployment units',
    prompt:
      'Statement: **in strategic DDD, each bounded context must be deployed as its own microservice, so two bounded contexts inside one deployable application indicate a modelling error.**',
    answer: false,
    explanation:
      'The statement is false. A bounded context is a **model boundary**: the scope within which a model and its ubiquitous language are consistent. It says nothing about processes, deployments or network calls. Evans described bounded contexts long before microservices existed, and they apply just as well to modules in one application.\n\nSeveral bounded contexts in one deployable is common and often sensible, for example in a modular monolith where each context is a module with its own package structure, its own tables, and a public API. What matters is that the boundaries are respected: no shared model classes, no reaching into another context\'s tables.\n\nThe relationship also runs the other way: one bounded context may be implemented by several services, for example an API service and a separate worker, when non-functional needs differ. Microservice boundaries should not cut across bounded contexts, but they need not match them one to one.\n\nWhether a context becomes its own service is a separate decision driven by team ownership, release independence, scaling and fault isolation.',
    productionImplications:
      'Treating "one context, one service" as a rule tends to produce many small services early, before the boundaries are proven, with all the operational cost that brings. Starting with contexts as enforced modules in one deployable lets teams validate boundaries cheaply and extract a service when there is a concrete reason. When a context is spread across several deployables, keep them owned by one team and released together if they share a schema.',
    misconceptions: [
      {
        claim: 'Bounded context is the DDD name for a microservice.',
        correction:
          'A bounded context is the boundary of a model and its language. A microservice is a deployment unit. Good microservice boundaries respect bounded contexts, but the two concepts are independent.',
      },
    ],
    modelAnswer:
      'False. A bounded context is a model boundary, the scope where one model and its language are consistent. It is not a deployment unit. Several contexts can live in one application as enforced modules, which is what a modular monolith is, and one context can be served by more than one deployable. Whether a context becomes a service depends on team ownership, release independence and runtime needs. The rule I keep is that a service boundary should not cut through a context.',
    followUps: [
      {
        prompt: 'What must be true inside a single deployable for two bounded contexts to remain genuinely separate?',
        difficulty: 'intermediate',
        keyPoints: [
          'Separate model classes; no domain types shared between the contexts beyond a deliberate shared kernel',
          'Each context owns its tables, ideally in its own schema, with no cross-context joins',
          'Interaction only through a public API or events, enforced by build or architecture tests',
          'Translation at the boundary where the languages differ',
        ],
      },
    ],
    prerequisites: ['Bounded contexts', 'Modular monolith basics'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Bounded Context', url: 'https://martinfowler.com/bliki/BoundedContext.html', kind: 'article' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 14, Maintaining Model Integrity: Bounded Context' },
      { title: 'Spring Modulith reference documentation', url: 'https://docs.spring.io/spring-modulith/reference/', kind: 'official' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
])
