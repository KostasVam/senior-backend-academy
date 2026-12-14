import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-monolith-migration',
  title: 'Incremental modernisation of a lending monolith',
  summary:
    'Plan the step-by-step migration of a ten-year-old Java lending monolith with one large schema: where to cut first, how data leaves the shared database without dual writes, how every step is undone, and where to stop.',
  difficulty: 'expert',
  tags: [
    'strangler-fig',
    'modular-monolith',
    'change-data-capture',
    'outbox',
    'anti-corruption-layer',
    'migration',
    'legacy',
  ],
  relatedModules: ['architecture-ddd', 'databases', 'kafka', 'financial', 'testing', 'leadership'],
  estimatedMinutes: 75,

  sections: {
    problem: {
      brief:
        'A mid-sized lending institution runs its operations on **LMS-2015**, a ten-year-old Java monolith: one deployable, one Oracle schema of about 900 tables, a layer of PL/SQL procedures, and a nightly batch window for interest accrual, delinquency ageing and regulatory reports. Forty engineers in five teams release it together every six weeks, over a weekend. Lead time for a small change in loan origination is about two months, and the business is losing partner deals because of it. Servicing and the ledger are stable and change rarely.\n\nA rewrite was attempted three years ago and abandoned after eighteen months. You are asked for a plan to modernise the system **incrementally**, while it keeps running the business. Plan the sequence of steps, the intermediate architectures, and how each step can be undone.',
      prompts: [],
      reference:
        'This is a question about sequencing and risk, not about the target diagram. A strong answer establishes why anything should be extracted at all, finds a seam where the first cut is both valuable and survivable, moves behaviour before data and data in reversible stages, keeps the things nobody drew on the diagram working (batch, reports, integrations that read tables directly), and says where the migration should stop. A modular monolith with one or two extracted services is a legitimate end state.',
      rubric: [],
    },
    functional: {
      brief:
        'List what must be true for the business throughout the migration, and what outcome the migration itself has to deliver.',
      prompts: [
        'Which capabilities must keep working unchanged at every step?',
        'What is the measurable outcome that justifies the effort?',
        'What is explicitly not part of this migration?',
      ],
      reference:
        "- **Continuity:** origination, servicing, collections, the nightly batch, regulatory and management reports, and every integration (credit bureau, payment rails, general ledger, anything that reads the database directly) keep working at every intermediate step.\n- **Outcome:** origination changes reach production in days instead of months and can be released without a full-system weekend deployment. If that does not improve, the migration has failed, whatever the architecture looks like.\n- **Incremental delivery:** each step is small, delivers or de-risks something on its own, and leaves the system in a state it could stay in for months.\n- **Reversibility:** every step has a rehearsed rollback, and a stated point after which rollback is no longer a routing change.\n- **Functional parity is a choice, not a default:** extraction is the moment to drop dead features, and each one dropped needs its owner's agreement.\n- **Not in scope:** rewriting servicing or the ledger, changing the products, replacing the batch scheduler, changing the monolith's database vendor.",
      rubric: [
        {
          id: 'continuity',
          text: 'Includes batch, reports and direct database integrations in what must keep working',
          weight: 2,
          level: 'must',
        },
        {
          id: 'outcome',
          text: 'Defines a measurable delivery outcome instead of "microservices" as the goal',
          weight: 2,
          level: 'must',
        },
        { id: 'reversible', text: 'Requires a rollback for every step', weight: 2, level: 'must' },
        {
          id: 'resting-state',
          text: 'Requires each intermediate state to be one the system can remain in',
          weight: 2,
          level: 'senior',
        },
        { id: 'scope', text: 'Bounds the migration: says what is not being rewritten', weight: 1, level: 'senior' },
        {
          id: 'parity',
          text: 'Treats functional parity as a decision to be made feature by feature',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    nonFunctional: {
      brief: 'State the constraints the migration must respect, with numbers where you can.',
      prompts: [
        'How much downtime and how much risk per step is acceptable?',
        'What must never happen to financial data?',
        'How quickly must a step be reversible?',
      ],
      reference:
        '- **Availability:** no step needs more downtime than an ordinary release. Cut-overs happen in a short planned window (minutes), outside the batch window and outside month-end.\n- **Financial correctness:** no lost and no duplicated loan, disbursement or repayment. At every moment each piece of data has exactly **one** writer.\n- **Rollback time:** minutes for routing changes; a rehearsed, bounded procedure for data cut-overs.\n- **Performance:** user-facing latency does not get noticeably worse, and the batch window does not grow.\n- **Auditability:** the audit trail is continuous across old and new systems. A regulator must be able to follow one application from intake to booked loan.\n- **Operability:** on-call, observability and a deployment pipeline exist for the new service before it takes production traffic.\n- **Organisational:** feature work continues during the migration; there is no long code freeze.',
      rubric: [
        {
          id: 'single-writer',
          text: 'Requires exactly one writer per piece of data at every stage',
          weight: 3,
          level: 'must',
        },
        {
          id: 'no-big-bang',
          text: 'Limits downtime per step to that of an ordinary release',
          weight: 2,
          level: 'must',
        },
        {
          id: 'rollback-time',
          text: 'States how fast each kind of step must be reversible',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'audit',
          text: 'Requires a continuous audit trail across old and new systems',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'operability',
          text: 'Requires operational readiness of the new service before traffic moves',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'calendar',
          text: 'Takes the batch window and period-end into account when scheduling risky steps',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    workload: {
      brief:
        'Assume: 1,200 internal users and a small partner API; 25,000 loan applications a month; 400,000 active loans; a 1.8 TB database; a nightly batch from 01:00 to 05:00 that touches most servicing tables; about 60 of the 900 tables are written mainly by origination code, but customer and product tables are used by everything.',
      prompts: [
        'Where is the pressure to change, and where is the risk?',
        'Where does coupling hide in a system like this?',
        'How would you find the seams?',
      ],
      reference:
        'The load is modest. This system is constrained by **coupling**, not by throughput. The pressure to change is concentrated in origination (new products, the partner channel), while the financial risk is concentrated in servicing and the ledger, which change rarely. That asymmetry is the main input to sequencing.\n\nCoupling hides where the code does not show it:\n\n- **Shared tables:** customer, product and rate tables read and written by every module and joined freely in SQL.\n- **Stored procedures and triggers** that implement business rules across module boundaries.\n- **The batch:** jobs that read and update origination and servicing tables in one pass.\n- **Reports and extracts** that query tables directly, including spreadsheets and tools nobody has listed.\n- **Database-level integrations:** other systems with their own credentials, database links, files produced by procedures.\n- **Transactions** that span what will become two services, such as "approve the application and create the loan".\n\nSeams are found from evidence, not from the package structure: which tables are written by which code paths (query logs, audit columns), which files change together in version control, which parts of the organisation own which decisions, and an event-storming session with the business to name the bounded contexts.',
      rubric: [
        {
          id: 'asymmetry',
          text: 'Contrasts where change pressure is with where financial risk is',
          weight: 2,
          level: 'must',
        },
        {
          id: 'hidden-coupling',
          text: 'Names at least three forms of coupling outside the application code (shared tables, procedures, batch, reports, direct integrations)',
          weight: 3,
          level: 'must',
        },
        {
          id: 'evidence',
          text: 'Finds seams from evidence: write paths, change history, organisational ownership, domain workshops',
          weight: 2,
          level: 'senior',
        },
        { id: 'cross-tx', text: 'Identifies transactions that span the future boundary', weight: 2, level: 'staff' },
      ],
    },
    capacity: {
      brief:
        'The volumes are small, but a few numbers decide whether the data steps are safe. Work through the steps below.',
      prompts: ['What do these numbers tell you about where the risk of this migration lies?'],
      reference:
        'None of these numbers is large. The initial copy takes under two hours, a half-hour connector outage is recovered in ten minutes, and the final drain before cut-over takes seconds, so a write freeze of a few minutes is realistic. Data volume is not the risk. The number that matters most is the last one: a synchronous call to the new service on a monolith request path roughly doubles the expected downtime of that path, which is an argument for asynchronous integration and for fallbacks, not for more hardware.',
      rubric: [
        {
          id: 'net-rate',
          text: 'Computed catch-up from the net drain rate, not from the processing rate alone',
          weight: 2,
          level: 'must',
        },
        { id: 'freeze', text: 'Derived a realistic write-freeze window for the cut-over', weight: 2, level: 'senior' },
        {
          id: 'conclusion',
          text: 'Concluded that the risk lies in sequencing and coupling, not in data volume',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'availability',
          text: 'Quantified what a synchronous dependency does to availability and drew a design consequence',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    api: {
      brief:
        'Define the contracts that appear during the migration: how requests are routed, what the new service exposes, and what crosses the boundary between the new service and the monolith.',
      prompts: [
        'What does a routing rule look like, and how is it switched back?',
        'What does the new service publish, and what does the monolith do with it?',
        'How do you stop the legacy data model from leaking into the new service?',
      ],
      reference:
        '**Routing facade.** Rules by path and, during canary stages, by attribute:\n\n```\n/api/applications/**  -> origination-service  when partner in ["pilot-broker"] or rollout = 100%\n/api/applications/**  -> loancore             otherwise\n/**                   -> loancore             (default)\n```\n\nSwitching back is a configuration change with no deployment. The facade does routing and the hand-over of identity, and nothing else: business logic in the facade is the start of a second monolith.\n\n**New service API.** Designed for its consumers, not copied from the legacy screens: `POST /applications`, `GET /applications/{id}`, `POST /applications/{id}/decision`. Requests that create something carry an idempotency key.\n\n**Events across the boundary** (through an outbox):\n\n```\nApplicationApproved { eventId, applicationId, customerId, productCode,\n                      principal: {"value": "12000.00", "currency": "EUR"},\n                      termMonths, annualRate, approvedAt, schemaVersion }\n```\n\nThe monolith consumes the event and books the loan. `eventId` and `applicationId` make the booking idempotent.\n\n**Anti-corruption layer.** The new service never sees legacy tables or legacy codes. Translation happens in one place on each side of the boundary: a consumer that turns change events from legacy tables (`CUST_MAST.STAT_CD = \'07\'`) into the service\'s own model (`customer.status = SUSPENDED`), and an adapter in the monolith that calls the new service through an interface the rest of the monolith depends on.',
      rubric: [
        {
          id: 'routing',
          text: 'Defines routing rules by path or attribute with a switch that needs no deployment',
          weight: 2,
          level: 'must',
        },
        {
          id: 'events',
          text: 'Defines an explicit, versioned event contract with identifiers that allow idempotent consumption',
          weight: 2,
          level: 'must',
        },
        {
          id: 'acl',
          text: 'Translates between legacy and new models in an anti-corruption layer, so the legacy model does not leak',
          weight: 3,
          level: 'senior',
        },
        { id: 'thin-facade', text: 'Keeps business logic out of the routing facade', weight: 2, level: 'senior' },
        {
          id: 'consumer-driven',
          text: 'Designs the new API for its consumers instead of mirroring legacy screens',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    dataModel: {
      brief:
        "Decide who owns which data at each stage, and describe the stages by which the first service's data leaves the shared schema.",
      prompts: [
        'Which tables move, which stay, and what happens to the ones everything uses?',
        'What are the intermediate stages between "shared schema" and "own database"?',
        'What replaces foreign keys and joins that cross the new boundary?',
      ],
      reference:
        "**Ownership.** Origination owns applications, applicant-supplied data, documents and decisions (about 60 tables). The monolith keeps customers, products, rates, loans and the ledger. Shared concepts are split by meaning, not by table: the service keeps its own copy of the customer and product attributes it needs, as read models, and refers to the originals by id.\n\n**Stages for the data**, each one a place to stop:\n\n1. **Shared database.** The new service runs against the legacy schema, ideally through views or a dedicated schema that hides the raw tables. Behaviour has moved; data has not. This stage needs a deadline, because two codebases are now coupled to one schema.\n2. **Own database, synchronised.** The origination tables are copied (a snapshot followed by change data capture) into the service's database, in the service's own model. The legacy tables remain the system of record and the only place written to. The copy is compared continuously and used for reads only where staleness is harmless.\n3. **Cut-over.** In a short write freeze the stream is drained, the comparison is clean, and the direction reverses: the service's database becomes the system of record, and the legacy origination tables become a **read-only projection** fed from the service's events, so that batch jobs, reports and monolith screens keep reading what they always read.\n4. **Contract.** Readers of the legacy tables are moved to the service's API or events one by one. When none are left, the tables are archived and dropped.\n\n**Across the boundary** there are no foreign keys and no joins. References become ids, joins become API calls or locally maintained read models, and the one transaction that spanned the boundary (\"approve and book\") becomes an event with an idempotent consumer.",
      rubric: [
        {
          id: 'ownership',
          text: 'Assigns each dataset to one owner and handles shared concepts with read models and ids',
          weight: 2,
          level: 'must',
        },
        {
          id: 'stages',
          text: 'Describes reversible stages: shared database, synchronised copy, cut-over',
          weight: 3,
          level: 'must',
        },
        {
          id: 'projection',
          text: 'Keeps the legacy tables populated as a read-only projection after cut-over for batch and reports',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'no-cross-joins',
          text: 'Replaces cross-boundary joins and foreign keys with ids, calls or read models',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'contract-phase',
          text: 'Time-boxes the shared-database stage and plans the removal of legacy tables and their readers',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    architecture: {
      brief:
        'Draw the **intermediate** state in the editor: the monolith and the first extracted service both live, how requests reach each, how data moves between their databases, and what keeps batch jobs and reports working.',
      prompts: [
        'How does a request reach old or new code, and how is that decision reversed?',
        'How does data move in each direction without dual writes?',
        'What still reads the legacy database, and what does it see?',
      ],
      reference:
        "A **routing facade** in front of everything sends origination routes to the new service and the rest to the monolith. It is the point of control of the Strangler Fig and the first rollback lever.\n\nThe **origination service** owns its database. Each state change and the corresponding event are written in one local transaction (an **outbox** table), and change data capture publishes the outbox to the log. No component writes to two systems in one operation.\n\nData moves in two directions, with a different owner for each:\n\n- **Monolith to service:** customers, products and rates are captured from the legacy database's redo log, translated by the anti-corruption consumer, and stored as read models in the service's database.\n- **Service to monolith:** `ApplicationApproved` is consumed by the monolith, which books the loan idempotently. A projection writer keeps the legacy origination tables up to date, so the **batch and reports keep reading what they always read**; batch steps and procedures that write origination tables are moved into the service, or turned into commands to it, before the cut-over.\n\nWhere the monolith still needs an answer from the service synchronously, it calls it through an adapter with a timeout, a bulkhead and a fallback.\n\nThe diagram is a stage, not a destination. Whether the next step is another extraction or tighter module boundaries inside the monolith is decided afterwards, with the evidence from this one.",
      rubric: [
        {
          id: 'facade',
          text: 'Routes through a facade that can shift traffic to the new service and back',
          weight: 2,
          level: 'must',
        },
        {
          id: 'log-based',
          text: 'Moves data with a log-based mechanism (change data capture, outbox) and has no application dual writes',
          weight: 3,
          level: 'must',
        },
        {
          id: 'batch-works',
          text: 'Shows what batch jobs and reports read in the intermediate state',
          weight: 2,
          level: 'must',
        },
        {
          id: 'two-directions',
          text: 'Identifies both directions of data flow and names one owner for each dataset',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'guarded-sync',
          text: 'Protects synchronous calls across the boundary with timeout, bulkhead and fallback',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'stage',
          text: 'Presents the diagram as a stage and defers the next extraction decision to evidence',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    technology: {
      brief:
        "Choose the concrete tools for routing, data synchronisation, the new service's storage and release control. Justify each against the alternative you rejected.",
      prompts: [
        'What implements the routing facade?',
        'How are changes captured from the legacy database, and what are the alternatives?',
        'How do you switch behaviour without deploying?',
      ],
      reference:
        "- **Routing facade:** the reverse proxy or API gateway already in front of the monolith (NGINX, Envoy, Spring Cloud Gateway). Reusing it avoids a new hop. It must support weighted and attribute-based routing and fast configuration reloads.\n- **Change data capture:** Debezium on Kafka Connect. For Oracle its connector reads the redo log through LogMiner; for PostgreSQL it uses logical decoding. Log-based capture sees every committed change in commit order without touching application code. Rejected alternatives: **application dual writes** (no atomicity across two systems, so the copies diverge on any failure between the two writes), **triggers** that write to shadow tables (they run inside the write transactions of a system you are trying to stop changing, and they slow the batch), and **periodic batch copies** (hours of staleness, intermediate states missed, deletes hard to detect).\n- **Outbox** in the new service, relayed by Debezium's outbox event router or by a polling publisher.\n- **Kafka** between the two sides: retention allows a replay after a consumer bug.\n- **PostgreSQL** for the new service, unless there is a reason to stay with the legacy vendor.\n- **Feature toggles** for behaviour switches inside the monolith, each with an owner and a removal date.\n- **Module boundaries in the monolith:** ArchUnit rules or Spring Modulith, to make the seams enforceable before and after the extraction.\n- **Contract tests** between the monolith's adapter and the service, and schema compatibility checks on the event topics.",
      rubric: [
        {
          id: 'cdc-why',
          text: 'Explains why log-based capture or an outbox is preferred to dual writes',
          weight: 3,
          level: 'must',
        },
        {
          id: 'alternatives',
          text: 'Considers triggers or batch copies and states their costs',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reuse',
          text: 'Reuses the existing edge component as the facade where possible',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'toggles',
          text: 'Uses toggles for in-process switches and plans their removal',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'contracts',
          text: 'Protects the new boundary with contract tests and schema compatibility checks',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'enforce',
          text: 'Makes module boundaries inside the monolith enforceable by tooling',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    scaling: {
      brief:
        'Here "scaling" means scaling the migration itself. Explain how you would sequence the work, and what limits how fast the organisation can go.',
      prompts: [
        'What do you extract first, and by which criteria?',
        'What is the order of steps within one extraction?',
        'What limits the number of extractions in flight?',
      ],
      reference:
        '**Choosing the first candidate.** Score candidates on value (change frequency, business pressure), coupling (shared tables, inbound calls, transactions crossing the seam) and risk (money movement, regulatory exposure). Origination scores high on value and moderate on coupling: its data is handed over to servicing at one well-defined moment, the booking of the loan. A common refinement is to take a small, low-risk slice first (document generation or notifications) to prove the pipeline, the facade and on-call, and only then origination.\n\n**Order within an extraction:**\n\n1. Make the seam explicit inside the monolith: an interface, and no direct table access from other modules.\n2. Put the facade in place, routing everything to the monolith. Prove that it changes nothing.\n3. Build the service; run it in shadow against real traffic and compare results.\n4. Move traffic gradually (one partner, 5%, 50%, all) while the data is still shared or synchronised.\n5. Move the data through its stages; cut over; keep the legacy projection.\n6. Remove the old code and, later, the old tables. An extraction is not finished until the old path has been deleted.\n\n**Limits.** Every extraction in flight adds temporary structures (toggles, synchronisation pipelines, duplicated logic) that someone has to operate. One at a time, at most two, for an organisation of this size. The shared tables are the real bottleneck: customer and product data touch everything, so they move last or never. Team ownership has to follow the architecture, or the new service will be changed by five teams and be coupled again within a year.',
      rubric: [
        {
          id: 'criteria',
          text: 'Selects the first candidate by explicit criteria: value, coupling, risk',
          weight: 2,
          level: 'must',
        },
        {
          id: 'order',
          text: 'Orders the steps: seam, facade, shadow run, gradual traffic, data, removal',
          weight: 3,
          level: 'must',
        },
        {
          id: 'finish',
          text: 'Counts the removal of the old path as part of the extraction',
          weight: 2,
          level: 'senior',
        },
        { id: 'wip', text: 'Limits the number of concurrent extractions and says why', weight: 2, level: 'senior' },
        { id: 'ownership', text: 'Aligns team ownership with the new boundaries', weight: 2, level: 'staff' },
      ],
    },
    consistency: {
      brief:
        'State how data stays correct while it lives in two places, and what replaces the transactions that used to span the new boundary.',
      prompts: [
        'How do you guarantee one writer per piece of data at every stage?',
        'What is the exact cut-over procedure?',
        'Approving an application and booking the loan used to be one transaction. What is it now?',
      ],
      reference:
        '**One writer, always.** At each stage every table has exactly one system of record. Before the cut-over that is the legacy schema, and the service\'s copy is derived; afterwards the roles are reversed. There is no stage in which both sides accept writes for the same data, because bidirectional synchronisation needs conflict resolution that a lending system should not improvise.\n\n**Between the two sides consistency is eventual**, with lag normally in seconds. Each use of replicated data is checked against that: showing a customer\'s name can tolerate it; pricing with a rate table needs a version and a freshness check.\n\n**Cut-over procedure:**\n\n1. Freeze origination writes at every writer, including monolith-internal callers and batch steps (the facade returns a maintenance response for those routes).\n2. Wait until the change stream is drained, confirmed by a heartbeat marker written after the freeze.\n3. Run the reconciliation: row counts and checksums per table, plus business totals.\n4. Switch the system of record: stop applying the forward change stream for origination tables before the reverse projection starts, enable writes in the service, start the reverse projection, and make the legacy origination tables read-only for the monolith by revoking grants, so that the rule is enforced and not merely agreed.\n5. Unfreeze. The whole procedure takes minutes.\n\n**The former transaction** "approve and book" becomes: the service commits the approval together with an outbox event; the monolith consumes the event at least once and books the loan idempotently, guarded by a unique constraint on the application id, and records the disbursement instruction in the booking transaction in an outbox table captured by change data capture. In between, the application shows "approved, booking pending". If the booking is rejected, the monolith records `BookingRejected` in the booking transaction in an outbox table captured by change data capture, and a compensating step returns the application to review. That path must be designed, not discovered.',
      rubric: [
        {
          id: 'one-writer',
          text: 'Names the system of record for each dataset at each stage',
          weight: 3,
          level: 'must',
        },
        { id: 'cutover', text: 'Gives a cut-over procedure: freeze, drain, verify, switch', weight: 2, level: 'must' },
        {
          id: 'saga',
          text: 'Replaces the cross-boundary transaction with an outbox event, an idempotent consumer and a compensation path',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'no-bidirectional',
          text: 'Avoids bidirectional synchronisation of the same data and explains why',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'staleness',
          text: 'Checks each use of replicated data against its tolerance for staleness',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'enforced-readonly',
          text: 'Enforces the single writer technically (grants), not by convention',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    failure: {
      brief: 'Walk through what can go wrong at each stage of the migration and how you get back to a safe state.',
      prompts: [
        'What is the rollback at each stage, and when does rollback stop being a routing change?',
        'What happens when the synchronisation pipeline stops or falls behind?',
        'What does the new network hop do to the monolith?',
      ],
      reference:
        "**Rollback by stage:**\n\n- **Facade in place, no traffic moved:** take the facade out of the path.\n- **Traffic moved, legacy schema still the system of record:** flip the route back. Nothing else is needed, which is why traffic moves before data.\n- **After the data cut-over:** a route flip is no longer enough, because the legacy code would work on data that is no longer written there. Rollback is possible only while the reverse projection keeps the legacy tables complete **and** the old code path still exists and is still tested. That fallback window is agreed in advance (for example four weeks). Within it, rollback is a reverse cut-over: freeze origination writes, drain the projection, reconcile, revoke the service's writes and restore the monolith's grants, then flip the route. After it, the only direction is forward.\n- **After the old code has been deleted:** fix forward.\n\n**Other failures:**\n\n- **Capture or consumer stops:** read models and the legacy projection go stale; nothing is lost while the log is retained. Alert on lag measured in time, pause actions that depend on fresh data, and never skip events to catch up.\n- **Schema change in a captured table:** a broken contract; see the injection.\n- **Duplicate or replayed events:** consumers are idempotent by event id and by business key.\n- **Slow or failing new service:** the monolith's adapter has a timeout, a bulkhead and a fallback, so that one slow dependency cannot exhaust the monolith's request threads.\n- **Facade failure:** it is now on every request path. It needs redundancy and its own rollback.\n- **Batch interference:** bulk updates flood the change stream, and bulk reads can see the projection in mid-update. Schedule cut-overs and heavy synchronisation outside the batch window.\n- **The migration stalls half-way:** the most common failure. Each intermediate state must be operable indefinitely, and temporary structures need owners and removal dates.",
      rubric: [
        { id: 'staged-rollback', text: 'Gives a rollback for each stage', weight: 3, level: 'must' },
        {
          id: 'sync-failure',
          text: 'Describes behaviour when capture or consumers stop, and does not skip events to recover',
          weight: 2,
          level: 'must',
        },
        {
          id: 'point-of-no-return',
          text: 'Recognises that after data cut-over a route flip is insufficient and defines a bounded fallback window',
          weight: 3,
          level: 'senior',
        },
        { id: 'bulkhead', text: 'Protects the monolith from a slow new service', weight: 2, level: 'senior' },
        {
          id: 'stall',
          text: 'Plans for the migration stalling: operable intermediate states, owned temporary structures',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    security: {
      brief:
        "Consider what the migration changes about the system's attack surface, its data-protection obligations and its audit trail.",
      prompts: [
        "How do a user's identity and permissions cross from old to new?",
        'Where does sensitive data now exist that it did not before?',
        'What privileges does the synchronisation need?',
      ],
      reference:
        "- **Identity across the seam:** the monolith probably uses server-side sessions, and the new service should not share that session store. The facade, or an identity provider introduced for the purpose, exchanges the session for a short-lived token carrying identity and roles. Authorisation rules that lived in monolith code must be reimplemented and tested, not assumed.\n- **More copies of personal and financial data:** the service's database, Kafka topics, connector snapshots, error queues and comparison reports now hold what used to be in one schema. Each needs encryption, access control and retention, and erasure requests must reach all of them. Capture only the columns that are needed.\n- **Capture privileges:** log-based capture needs broad read access to the redo stream. Use a dedicated account, restrict the captured tables, and treat the connector's credentials and its topics as production data.\n- **New network surface:** calls that were in-process now cross the network. Use mutual TLS and service authentication, and place no trust in network location.\n- **The facade is a concentration point:** it sees all traffic, and its routing configuration can redirect it. Changes to routing rules are reviewed and audited like code.\n- **Audit continuity:** audit records from both systems share a correlation id and a common time base, so that one application can be followed from intake through approval to the booked loan.\n- **Direct database access by other systems:** the migration is the opportunity to inventory and reduce it.",
      rubric: [
        {
          id: 'identity',
          text: 'Explains how identity and authorisation are carried from the monolith to the new service',
          weight: 2,
          level: 'must',
        },
        {
          id: 'copies',
          text: 'Accounts for the new copies of sensitive data in topics, snapshots and the new database',
          weight: 2,
          level: 'must',
        },
        {
          id: 'privileges',
          text: 'Limits and protects the privileges of the capture account',
          weight: 2,
          level: 'senior',
        },
        { id: 'audit', text: 'Keeps the audit trail joinable across both systems', weight: 2, level: 'senior' },
        {
          id: 'routing-control',
          text: 'Treats routing configuration as a privileged, audited change',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    monitoring: {
      brief:
        'Say what you would measure to know that each step is safe, and that the migration as a whole is achieving its purpose.',
      prompts: [
        'Which signals tell you that a traffic shift should be reversed?',
        'Which signals tell you that the two data stores have diverged?',
        'How do you show the business that the migration is paying off?',
      ],
      reference:
        "- **Old versus new, side by side:** error rate, latency and business outcomes (applications submitted, approval rate, time to decision) per route and per implementation. A canary whose technical metrics are fine but whose approval rate differs from the control group is wrong.\n- **Shadow comparison:** the share of requests for which old and new code produce different results, with the differences categorised.\n- **Synchronisation health:** end-to-end lag in seconds measured with a heartbeat row, connector status, outbox backlog, consumer errors.\n- **Reconciliation:** a scheduled comparison of counts, checksums and business totals between each system of record and its copy, and of approved applications against booked loans. Divergence pages someone.\n- **Boundary calls:** timeouts, breaker state and fallback use on the monolith's adapter; saturation of the facade.\n- **Batch:** duration of the nightly window compared with before.\n- **Migration progress:** share of traffic on the new path, legacy tables still written, remaining readers of legacy tables, toggles past their removal date.\n- **Outcome:** lead time for changes, deployment frequency, change failure rate and time to restore for origination, compared with the baseline taken before the migration started.",
      rubric: [
        {
          id: 'compare',
          text: 'Compares old and new implementations side by side during traffic shifts',
          weight: 2,
          level: 'must',
        },
        { id: 'lag', text: 'Measures synchronisation lag end to end in time units', weight: 2, level: 'must' },
        {
          id: 'reconcile',
          text: 'Runs scheduled reconciliation between system of record and copy, including business totals',
          weight: 3,
          level: 'must',
        },
        {
          id: 'business-metrics',
          text: 'Includes business outcomes, not only technical metrics, in canary evaluation',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'outcome',
          text: 'Measures delivery performance against a baseline to show whether the migration pays off',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'debt',
          text: 'Tracks temporary structures and remaining legacy readers as migration debt',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    cost: {
      brief:
        'Discuss what this migration costs, what it costs to stop half-way, and when the right answer is not to extract at all.',
      prompts: [
        'Which costs do not appear on the architecture diagram?',
        'When would you recommend a modular monolith instead?',
        'How do you decide to stop?',
      ],
      reference:
        '**Costs off the diagram:** two systems to run during the transition; temporary synchronisation pipelines that are real production systems; duplicated logic; slower feature delivery while people learn; new skills (distributed tracing, Kafka operations, on-call for more than one deployable); and the opportunity cost of everything not built meanwhile. A realistic estimate for the first extraction, including the platform work, is measured in quarters, not sprints.\n\n**The half-way state is the most expensive one.** A monolith plus a service plus a shared database, with nobody funded to finish, has the operational cost of a distributed system and the coupling of a monolith. This is why every stage has to be a deliberate resting place, and why work in progress is limited.\n\n**When not to extract.** A module whose data is tightly bound by transactional invariants (accrual, repayment allocation, ledger posting), that changes rarely, that is dominated by batch processing and that is owned by one team gains little from a network boundary and loses its transactions. For such a module a **modular monolith** is the better end state: enforced module boundaries, a schema per module, no cross-module table access, one deployment. Much of the lead-time problem may also be solvable with no extraction at all: automated tests, a deployment pipeline and trunk-based development for the monolith are cheaper and help every team.\n\n**Buying instead of building** is a real option for origination: commercial loan-origination platforms exist, and the anti-corruption layer and the event contract designed here are what make such a replacement possible later.\n\n**Stopping rule:** stop when the expected benefit of the next extraction (in lead time, scaling or team autonomy) no longer exceeds its cost. That point usually arrives long before the monolith is gone.',
      rubric: [
        {
          id: 'hidden',
          text: 'Names transition costs: dual running, temporary pipelines, skills, opportunity cost',
          weight: 2,
          level: 'must',
        },
        {
          id: 'not-extract',
          text: 'States when a module should stay in a modular monolith, with criteria',
          weight: 3,
          level: 'must',
        },
        {
          id: 'halfway',
          text: 'Explains why a stalled half-migrated state is the most expensive outcome',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'cheaper-fixes',
          text: 'Considers delivery-pipeline improvements that need no extraction',
          weight: 2,
          level: 'senior',
        },
        { id: 'stop', text: 'Gives a stopping rule for the migration', weight: 2, level: 'staff' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Origination data to copy', value: '120 GB in about 60 tables' },
      { label: 'Initial snapshot throughput (read, translate, write)', value: '20 MB/second' },
      { label: 'Peak change rate on origination tables', value: '150 row changes/second' },
      { label: 'Rate at which the consumer applies changes', value: '600 changes/second' },
      { label: 'Connector outage to recover from', value: '30 minutes, at the peak change rate throughout' },
      { label: 'Replication lag when the cut-over freeze starts', value: '45 seconds of changes at the peak rate' },
      { label: 'Availability of the monolith request path on its own', value: '99.9%' },
      { label: 'Availability of the new service as seen from the monolith', value: '99.9%, failures independent' },
      { label: 'Length of a month', value: '30 days = 43,200 minutes' },
    ],
    steps: [
      {
        id: 'snapshot',
        prompt: 'How long does the initial snapshot of the origination data take?',
        unit: 'minutes',
        expected: 100,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '120 GB = 120,000 MB. 120,000 MB ÷ 20 MB/second = 6,000 seconds = **100 minutes**. Changes made during the copy are not lost: the position in the change log is recorded before the snapshot starts, and the stream is applied from that position afterwards.',
      },
      {
        id: 'catch-up',
        prompt:
          'The capture connector was down for 30 minutes. After it restarts, how long does the copy take to catch up if changes keep arriving at the peak rate?',
        unit: 'minutes',
        expected: 10,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'Backlog: 30 minutes × 60 × 150 changes/second = 270,000 changes. The backlog shrinks at the net rate 600 − 150 = 450 changes/second. 270,000 ÷ 450 = 600 seconds = **10 minutes**. Dividing by 600 alone gives 7.5 minutes and ignores the changes that arrive during the recovery.',
      },
      {
        id: 'freeze-drain',
        prompt:
          'At cut-over, origination writes are frozen while the copy is 45 seconds behind. How long does the remaining stream take to drain?',
        unit: 'seconds',
        expected: 11.25,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'Remaining changes: 45 seconds × 150 changes/second = 6,750. With writes frozen nothing new arrives, so they drain at the full 600 changes/second: 6,750 ÷ 600 = 11.25 ≈ **11 seconds**. The freeze is dominated by verification and by the switch itself, not by draining.',
      },
      {
        id: 'serial-availability',
        prompt:
          'A monolith request path now makes a synchronous call to the new service, with no fallback. For how many minutes per month is that path expected to be unavailable?',
        unit: 'minutes/month',
        expected: 86,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          'Both must be up: 0.999 × 0.999 = 0.998001, so the path is unavailable 0.1999% of the time. 0.001999 × 43,200 minutes = 86.4 ≈ **86 minutes**, against 43 minutes for the monolith alone. The extra hop doubles the expected downtime unless the call has a fallback or is replaced by asynchronous integration.',
      },
    ],
  },

  variants: [
    {
      id: 'strangler-cdc',
      title: 'Strangler Fig with routing facade and log-based data synchronisation',
      graph: {
        nodes: [
          { id: 'users', kind: 'client', label: 'Staff UI and partner channel', pos: [0, 160] },
          {
            id: 'facade',
            kind: 'api-gateway',
            label: 'Routing facade (strangler proxy)',
            instances: 2,
            pos: [220, 160],
          },
          { id: 'origination', kind: 'service', label: 'Origination service (new)', instances: 3, pos: [440, 40] },
          { id: 'monolith', kind: 'service', label: 'LMS-2015 monolith', instances: 4, pos: [440, 280] },
          { id: 'origination-db', kind: 'sql-db', label: 'Origination DB (PostgreSQL, with outbox)', pos: [660, 40] },
          { id: 'legacy-db', kind: 'sql-db', label: 'Legacy schema (Oracle)', pos: [660, 280] },
          { id: 'log', kind: 'kafka', label: 'Change and domain events (Kafka, Debezium)', pos: [880, 160] },
          {
            id: 'sync',
            kind: 'worker',
            label: 'Sync consumers (anti-corruption translation)',
            instances: 2,
            pos: [1100, 160],
          },
          { id: 'batch', kind: 'worker', label: 'Nightly batch and reports (unchanged)', pos: [880, 400] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics, lag and reconciliation alerts', pos: [220, 400] },
        ],
        edges: [
          { id: 'e1', from: 'users', to: 'facade', kind: 'sync', label: 'HTTPS' },
          {
            id: 'e2',
            from: 'facade',
            to: 'origination',
            kind: 'sync',
            label: '/api/applications/** (migrated routes)',
          },
          { id: 'e3', from: 'facade', to: 'monolith', kind: 'sync', label: 'everything else (default)' },
          {
            id: 'e4',
            from: 'origination',
            to: 'origination-db',
            kind: 'sync',
            label: 'state + outbox, one transaction',
          },
          { id: 'e5', from: 'monolith', to: 'legacy-db', kind: 'sync' },
          { id: 'e6', from: 'legacy-db', to: 'log', kind: 'cdc', label: 'customers, products, rates' },
          { id: 'e7', from: 'origination-db', to: 'log', kind: 'cdc', label: 'outbox events' },
          { id: 'e8', from: 'log', to: 'sync', kind: 'consume' },
          { id: 'e9', from: 'sync', to: 'origination-db', kind: 'sync', label: 'reference read models' },
          {
            id: 'e10',
            from: 'sync',
            to: 'legacy-db',
            kind: 'sync',
            label: 'legacy origination tables (read-only projection)',
          },
          {
            id: 'e11',
            from: 'log',
            to: 'monolith',
            kind: 'consume',
            label: 'ApplicationApproved: book loan idempotently',
          },
          {
            id: 'e12',
            from: 'monolith',
            to: 'origination',
            kind: 'sync',
            label: 'adapter: timeout, bulkhead, fallback',
          },
          { id: 'e13', from: 'batch', to: 'legacy-db', kind: 'sync' },
          { id: 'e14', from: 'mon', to: 'facade', kind: 'observes' },
          { id: 'e15', from: 'mon', to: 'origination', kind: 'observes' },
          { id: 'e16', from: 'mon', to: 'log', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The capability to extract is reached mainly through requests that a proxy can intercept, its pace of change differs clearly from the rest, and a team is ready to own and operate it. Suits origination here: high change pressure, one well-defined hand-over to servicing.',
      tradeoffs:
        'Gives independent deployment and an early, cheap rollback lever at the edge. The price is a period with two data stores kept in step by pipelines that must be run like production systems, eventual consistency where there used to be joins and transactions, a new network hop with its own failure modes, and a real risk of stalling in the intermediate state. The facade only intercepts external requests: calls made inside the monolith need an adapter there as well.',
    },
    {
      id: 'modular-monolith-first',
      title: 'Modular monolith first',
      graph: {
        nodes: [
          { id: 'users', kind: 'client', label: 'Staff UI and partner channel', pos: [0, 160] },
          { id: 'lb', kind: 'load-balancer', label: 'Load balancer', instances: 2, pos: [220, 160] },
          {
            id: 'monolith',
            kind: 'service',
            label: 'LMS-2015: modules with enforced boundaries',
            instances: 4,
            pos: [440, 160],
          },
          { id: 'db', kind: 'sql-db', label: 'One database, one schema per module', pos: [660, 160] },
          { id: 'reporting-replica', kind: 'replica', label: 'Reporting replica', pos: [880, 40] },
          { id: 'reports', kind: 'worker', label: 'Reports and extracts', pos: [1100, 40] },
          { id: 'batch', kind: 'worker', label: 'Nightly batch (jobs owned per module)', pos: [880, 280] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 400] },
        ],
        edges: [
          { id: 'e1', from: 'users', to: 'lb', kind: 'sync', label: 'HTTPS' },
          { id: 'e2', from: 'lb', to: 'monolith', kind: 'sync' },
          { id: 'e3', from: 'monolith', to: 'db', kind: 'sync', label: 'each module: its own schema only' },
          { id: 'e4', from: 'db', to: 'reporting-replica', kind: 'replication' },
          { id: 'e5', from: 'reports', to: 'reporting-replica', kind: 'sync', label: 'published views' },
          { id: 'e6', from: 'batch', to: 'db', kind: 'sync' },
          { id: 'e7', from: 'mon', to: 'monolith', kind: 'observes' },
          { id: 'e8', from: 'mon', to: 'db', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The boundaries are not yet understood well enough to put a network between them; the pain is mostly entangled code and a slow release process; the team has little experience of operating distributed systems; or the domain is bound by transactions, as servicing and the ledger are. It is also a sound first step before any extraction: a module with a clean boundary is cheap to extract later, and a wrong boundary is cheap to move while it is still in-process.',
      tradeoffs:
        'Keeps ACID transactions, one deployment and one database, and avoids synchronisation pipelines entirely. It does not give independent deployment or independent scaling, a fault in one module can still take the whole process down, and the release train stays unless the delivery pipeline is fixed too. Boundaries are held by tooling and discipline (dependency rules, schema grants) instead of by a network, so they erode if nobody enforces them. Untangling the shared tables is as hard here as in an extraction; only the network is avoided.',
    },
    {
      id: 'branch-by-abstraction',
      title: 'Branch by abstraction inside the monolith',
      graph: {
        nodes: [
          { id: 'users', kind: 'client', label: 'Staff UI and partner channel', pos: [0, 160] },
          { id: 'lb', kind: 'load-balancer', label: 'Load balancer', instances: 2, pos: [220, 160] },
          {
            id: 'monolith',
            kind: 'service',
            label: 'LMS-2015: OriginationPort + toggle (old or new implementation)',
            instances: 4,
            pos: [440, 160],
          },
          {
            id: 'origination',
            kind: 'service',
            label: 'Origination service (new implementation)',
            instances: 3,
            pos: [660, 40],
          },
          { id: 'legacy-db', kind: 'sql-db', label: 'Legacy schema', pos: [660, 280] },
          { id: 'origination-db', kind: 'sql-db', label: 'Origination DB', pos: [880, 40] },
          { id: 'log', kind: 'kafka', label: 'Change events', pos: [880, 280] },
          { id: 'sync', kind: 'worker', label: 'Sync consumer (translation)', pos: [1100, 160] },
          { id: 'batch', kind: 'worker', label: 'Nightly batch and reports', pos: [440, 400] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 400] },
        ],
        edges: [
          { id: 'e1', from: 'users', to: 'lb', kind: 'sync', label: 'HTTPS' },
          { id: 'e2', from: 'lb', to: 'monolith', kind: 'sync' },
          { id: 'e3', from: 'monolith', to: 'legacy-db', kind: 'sync' },
          {
            id: 'e4',
            from: 'monolith',
            to: 'origination',
            kind: 'sync',
            label: 'toggle: share of calls to the new implementation (on the legacy schema until data cut-over)',
          },
          { id: 'e5', from: 'origination', to: 'origination-db', kind: 'sync', label: 'writes after data cut-over only' },
          { id: 'e6', from: 'legacy-db', to: 'log', kind: 'cdc' },
          { id: 'e7', from: 'log', to: 'sync', kind: 'consume' },
          { id: 'e8', from: 'sync', to: 'origination-db', kind: 'sync' },
          { id: 'e9', from: 'batch', to: 'legacy-db', kind: 'sync' },
          { id: 'e10', from: 'mon', to: 'monolith', kind: 'observes' },
          { id: 'e11', from: 'mon', to: 'origination', kind: 'observes' },
          { id: 'e12', from: 'origination', to: 'legacy-db', kind: 'sync', label: 'writes until data cut-over' },
        ],
      },
      whenToPrefer:
        'The capability is called from many places inside the monolith and not only from the edge, so a proxy in front cannot intercept the calls. Also when old and new implementations should coexist behind one interface, switched per call by a toggle, with both results compared before anything depends on the new one.',
      tradeoffs:
        "The switch is fine-grained and immediate, and the abstraction is valuable even if nothing is ever extracted. But every step means changing and releasing the monolith, at the monolith's release cadence, which is what was slow in the first place. The monolith stays on the request path of the new service, so its availability and latency still bound origination, and external clients gain nothing until routing moves to the edge later. The toggle and the old implementation are debt until they are removed.",
    },
  ],

  checks: [
    {
      id: 'legacy-present',
      title: 'The existing system and its database are part of the picture',
      check: { t: 'edge', from: { kind: 'service' }, to: { kind: 'sql-db' } },
      severity: 'required',
      rationale:
        'The intermediate state still contains the legacy application and its schema. A diagram that shows only the target hides the part of the migration where the risk is.',
    },
    {
      id: 'routing-control',
      title: 'All user traffic enters through a routing layer',
      check: {
        t: 'all-paths-through',
        from: { kind: 'client' },
        to: { kind: 'service' },
        through: { kind: ['api-gateway', 'load-balancer'] },
      },
      severity: 'required',
      rationale:
        'Incremental migration needs one place where traffic can be shifted to new code and shifted back without a deployment. A client path that bypasses it cannot be migrated or rolled back gradually.',
    },
    {
      id: 'no-client-db',
      title: 'Users and partners do not connect to a database directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'anti-pattern',
      rationale:
        'Every table read from outside becomes a contract that cannot move. Where such access exists today, route it through a replica or a reporting component you control, and plan its removal.',
    },
    {
      id: 'log-based-sync',
      title: 'Data moves between stores through change data capture or an outbox',
      check: {
        t: 'edge',
        from: { kind: 'sql-db' },
        to: { kind: ['kafka', 'rabbitmq', 'worker', 'service', 'sql-db'] },
        kinds: ['cdc'],
      },
      severity: 'recommended',
      rationale:
        'If your strategy gives a service its own database, the copies must be kept in step by something that reads committed changes from a log. Application code that writes to both stores cannot make the two writes atomic. A strategy that keeps one database does not need this.',
    },
    {
      id: 'own-data',
      title: 'An extracted service has its own database',
      check: { t: 'count', sel: { kind: ['sql-db', 'nosql-db'] }, min: 2 },
      severity: 'recommended',
      rationale:
        'A service that still shares the legacy schema is not independently deployable: a schema change on either side can break the other. The shared-database stage is a legitimate transition and a modular monolith keeps one database on purpose; in both cases say so.',
    },
    {
      id: 'batch-visible',
      title: 'Batch jobs and reporting appear in the design',
      check: { t: 'edge', from: { kind: ['worker', 'replica'] }, to: { kind: 'sql-db' } },
      severity: 'recommended',
      rationale:
        'Nightly jobs and reports read and write tables directly and are the usual casualties of moving data. Showing where they read from in the intermediate state forces the question.',
    },
    {
      id: 'entry-redundant',
      title: 'The routing layer has more than one instance',
      check: { t: 'redundant', sel: { kind: ['api-gateway', 'load-balancer'] } },
      severity: 'recommended',
      rationale:
        'The routing layer is now on the path of every request to old and new code alike. A single instance is a single point of failure for both.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale:
        'Traffic shifts are reversed on evidence, and silent divergence between two data stores is found only by measuring lag and reconciling.',
    },
  ],

  injections: [
    {
      id: 'captured-table-changed',
      kind: 'incompatible-migration',
      narrative:
        "The monolith's six-weekly release includes a database migration by another team: in the customer table, the column holding the full name is replaced by separate first-name and last-name columns, and the old column is dropped. The table is one of those captured for the origination service. On Monday morning the synchronisation consumer is failing on every customer change event, and the service's customer read model has not been updated since Saturday night.",
      ask: 'What is broken, and what is at risk if the consumer is simply made to continue? Describe the recovery and the changes in process and design that keep an internal schema change in the monolith from breaking the new service again.',
      reference:
        "**What happened.** The moment a table is captured, its schema becomes a published contract, whether or not anyone declared it. The monolith team changed what they believed was internal.\n\n**Immediate handling.**\n\n- The consumer is right to **stop**. A change stream is ordered per key; skipping events or writing nulls for the missing column would leave the read model wrong with no trace. A stale read model that is known to be stale is the safer state, and the service flags customer data as stale and holds decisions that depend on it.\n- Rolling back the monolith release is unlikely to be possible: the old column has been dropped, and DDL in Oracle commits implicitly, so the migration was never one reversible transaction.\n- **Fix forward:** update the translation in the anti-corruption consumer to the new columns, deploy it, and resume from the retained offset. Upserts by key and source position make the replay idempotent. If retention has been exceeded, take a new snapshot of the table.\n- Reconcile the read model against the source before lifting the stale flag.\n\n**Prevention.**\n\n- **Expand and contract** for captured tables: add the new columns, write both, migrate consumers, and drop the old column in a later release.\n- **Make the contract visible:** the list of captured tables and columns lives in the monolith's repository, and the build fails when a migration touches them without a recorded compatibility review.\n- **Compatibility checks** on the schemas of change topics, so that an incompatible change is rejected before it is deployed.\n- **Better still, stop publishing raw tables.** An outbox in the monolith with explicit, versioned events (`CustomerChanged`) moves the anti-corruption layer to the source and lets internal tables change freely.",
      rubric: [
        {
          id: 'contract',
          text: 'Recognises that a captured table is a published contract and that the change broke it',
          weight: 2,
          level: 'must',
        },
        {
          id: 'stop-not-skip',
          text: 'Stops the consumer and marks data stale instead of skipping events or writing defaults',
          weight: 3,
          level: 'must',
        },
        {
          id: 'replay',
          text: 'Recovers by fixing the translation and replaying idempotently from the retained position',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'expand-contract',
          text: 'Introduces expand-and-contract migrations and automated checks for captured tables',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'events-not-tables',
          text: 'Proposes explicit versioned events from an outbox instead of raw table capture as the lasting fix',
          weight: 2,
          level: 'staff',
        },
      ],
      studio: {
        initialState:
          'The origination service holds customer read models built by an anti-corruption consumer from change events of the legacy customer table. The monolith is on its six-weekly release cadence.',
        trigger:
          'A monolith release replaces the full-name column in the customer table with first-name and last-name columns and drops the old column. The table is one of those captured for the origination service.',
        symptoms:
          "The synchronisation consumer fails on every customer change event. The service's customer read model has not been updated since Saturday night, and this was noticed on Monday morning.",
        components: [
          'Customer table',
          'Change capture',
          'Sync consumer (anti-corruption translation)',
          'Customer read model',
          'Monolith release',
        ],
        reasoning:
          "Once a table is captured its schema is a published contract, declared or not. The consumer's failure is correct: a stream is ordered per key, so skipping events or writing nulls would leave the read model wrong with no trace, whereas a read model known to be stale is the safer state. The old column was dropped and Oracle DDL commits implicitly, so rolling back the release is unlikely to be possible.",
        mitigation:
          'Keep the consumer stopped, flag customer data as stale and hold decisions that depend on it. Update the translation to the new columns, deploy it and resume from the retained offset with idempotent upserts by key and source position; take a new snapshot if retention has been exceeded. Reconcile the read model with the source before lifting the stale flag.',
        correction:
          "Use expand and contract for captured tables, keep the list of captured tables and columns in the monolith's repository with a build check for compatibility review, add schema compatibility checks on the change topics, and move towards an outbox with explicit, versioned events so that internal tables can change freely.",
        tradeoffs:
          'Expand and contract takes more than one release and temporarily keeps both columns written. A build gate slows the monolith team a little. Versioned events add a translation layer to maintain at the source, but remove the dependence on internal table shapes.',
      },
      wrongTurns: [
        {
          text: 'Skip the failing events to get the stream moving and repair the affected customers later',
          why: 'Every customer change since the release fails, so everything would be skipped. The read model would silently drift further from the source, and nobody would know which rows to repair.',
        },
        {
          text: 'Let the consumer tolerate unknown schemas by writing null for missing columns',
          why: 'It converts a loud failure into wrong data: customers without names in credit decisions and documents, discovered by users instead of by an alert.',
        },
        {
          text: 'Point the origination service straight at the legacy customer table until the consumer is fixed',
          why: 'It reintroduces the shared-database coupling the migration exists to remove, depends on the very schema that has just changed, and such temporary reads tend to stay.',
        },
      ],
    },
    {
      id: 'cdc-lag',
      kind: 'replication-lag',
      narrative:
        "Every night the batch recalculates customer risk segments and reloads the rate tables in a few very large transactions. On those nights the lag between the legacy database and the origination service's read models climbs to forty minutes and has not fully recovered by 08:00. This morning the service priced a number of applications with yesterday's rates, and branch staff report that customers they have just created in the monolith's screens \"do not exist\" when they start an application.",
      ask: 'Explain both anomalies. What do you change so that stale replicated data cannot produce a wrong price, and so that the staff workflow works? How do you reduce the lag itself?',
      reference:
        'Log-based capture delivers a transaction when it commits, and has to read through everything the batch writes. A transaction that changes millions of rows arrives as one late burst, and everything behind it waits. Two different problems follow.\n\n**Wrong price: stale reference data used for a decision.**\n\n- Give rate tables an explicit **version and effective date**, and have the service check that it holds the version in force before it prices. If not, the application waits in "pricing pending". A delay is acceptable; a wrong price is not.\n- Measure lag end to end with a **heartbeat** row written to the source every few seconds, and make that freshness available to the service. Decisions that depend on replicated data are held when it exceeds a threshold.\n\n**Missing customer: read-your-writes across two systems.**\n\n- On a miss, the service asks the monolith synchronously through the anti-corruption adapter, with a timeout, and stores the result; or the workflow passes the customer data along when it hands over, so that the service does not depend on the stream for something the user did seconds ago.\n\n**Reducing the lag.**\n\n- Capture only the tables and columns that are needed; exclude batch-only tables.\n- Have the batch commit in smaller chunks, which also helps the database.\n- Separate topics and consumers for bulky tables, so that customer changes are not queued behind a rate reload. Parallelise the consumer by key, never within a key.\n- Publish the rate table as one versioned "rates published" event instead of row-level changes.\n\n**For the cut-over:** never plan it near the batch window, and gate it on lag being zero after the write freeze.\n\nThe lasting answer is ownership: if origination needs rates this promptly, pricing should offer an API or an event that says "version N is in force", not a replicated table.',
      rubric: [
        {
          id: 'two-problems',
          text: 'Separates stale reference data used in decisions from read-your-writes across systems',
          weight: 2,
          level: 'must',
        },
        {
          id: 'version-check',
          text: 'Guards decisions with a version or freshness check and holds them instead of using stale data',
          weight: 3,
          level: 'must',
        },
        {
          id: 'heartbeat',
          text: 'Measures lag end to end with a heartbeat and exposes it to the service',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'fallback-read',
          text: 'Solves the missing customer with a guarded synchronous lookup or by passing data in the hand-over',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reduce',
          text: 'Reduces lag at its cause: smaller batch transactions, narrower capture, separate streams',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'ownership',
          text: 'Questions whether the data should be replicated at table level at all',
          weight: 1,
          level: 'staff',
        },
      ],
      studio: {
        initialState:
          'Customer, product and rate tables are captured from the legacy database and stored as read models in the origination service. The nightly batch recalculates risk segments and reloads the rate tables in a few very large transactions.',
        trigger:
          'On nights when the batch runs its large transactions, replication lag between the legacy database and the read models climbs to forty minutes and has not fully recovered by 08:00.',
        symptoms:
          "The service priced a number of applications with yesterday's rates. Branch staff report that customers they have just created in the monolith's screens do not exist when they start an application.",
        components: [
          'Nightly batch',
          'Rate tables',
          'Change capture',
          'Sync consumer',
          'Customer and rate read models',
          'Pricing in the origination service',
        ],
        reasoning:
          'Log-based capture delivers a transaction when it commits, so a transaction that changes millions of rows arrives as one late burst and everything behind it waits. Two separate problems follow: stale reference data used for a decision, and read-your-writes across two systems for a customer created seconds earlier.',
        mitigation:
          'Hold pricing when the service does not hold the rate version in force, so that a delay replaces a wrong price. Expose end-to-end lag, measured by a heartbeat row, to the service and hold dependent decisions above a threshold. For a missing customer, look it up synchronously through the adapter with a timeout, or pass the customer data along in the hand-over.',
        correction:
          'Version rate tables with an effective date, capture only needed tables and columns, have the batch commit in smaller chunks, use separate topics and consumers for bulky tables, parallelise by key only, and publish rates as one versioned event. The lasting answer is ownership: pricing offers an API or an event that says version N is in force, instead of a replicated table.',
        tradeoffs:
          "Holding applications adds waiting time but avoids financial error. A synchronous lookup reintroduces a runtime dependency that needs timeout and fallback. Smaller batch transactions change the batch's behaviour and need testing, and separate streams add more pipelines to operate.",
      },
      wrongTurns: [
        {
          text: 'Have the monolith write rate changes to both databases so that the service is never behind',
          why: 'That is a dual write: the two writes are not atomic, and any failure between them leaves the stores disagreeing with nothing to detect or repair it.',
        },
        {
          text: 'Process the backlog with many parallel consumer threads regardless of key',
          why: 'Changes to one row applied out of order leave the read model in a state the source never had. Parallelism is safe only across keys.',
        },
        {
          text: 'Accept the lag because the stream is eventually consistent anyway',
          why: 'Eventual consistency describes the mechanism, not what the business tolerates. A loan priced at the wrong rate is a financial error, not a display glitch.',
        },
      ],
    },
    {
      id: 'approval-delivered-twice',
      kind: 'duplicate-financial-events',
      narrative:
        "The connector that relays the origination service's outbox restarted after a broker failover and published again the events of the last few minutes. The monolith's consumer processed `ApplicationApproved` twice for eleven applications. Eleven customers now have two loans each, and for four of them two disbursements have been sent to the payment rail.",
      ask: 'Why is the duplicate delivery itself not a bug? Describe what must exist on the consuming side so that one approval results in exactly one loan and one disbursement, and how you would find out if it happened anyway.',
      reference:
        'An outbox relayed by change data capture is **at-least-once**: after a restart the relay resumes from its last recorded position and may publish again what it had already sent. Re-snapshots, rewound consumers and cut-over rehearsals cause the same. Duplicates are part of the contract, so the defect is a consumer that is not idempotent.\n\n**Layers of protection, from the inside out:**\n\n1. **Business key constraint:** a unique constraint on `application_id` in the loan table. Whatever else fails, the database refuses a second loan for the same application. It is the last line of defence and the cheapest.\n2. **Processed-event record (inbox):** the consumer inserts `eventId` into a table in the **same local transaction** as the booking. A redelivery finds the id and is acknowledged without effect.\n3. **Downstream idempotency:** the disbursement instruction carries an idempotency key derived from the loan id, so that the payment rail, or the gateway in front of it, rejects a repeat. Money leaving the building needs its own guard, because it is a second side effect outside the booking transaction.\n4. **Ordering:** events keyed by application id, so that a late duplicate cannot overtake a later state change.\n\n**Detection:** a daily reconciliation of approved applications against booked loans against disbursements, by count and by amount. It catches what the layers above miss, and missing bookings too, which are the opposite failure.\n\n**For the eleven:** reverse the duplicate loans by correcting entries, not by deleting rows; recall or offset the four duplicate disbursements through the payment process; inform the customers; keep the audit trail.',
      rubric: [
        {
          id: 'at-least-once',
          text: 'States that at-least-once delivery is the contract and that the consumer must be idempotent',
          weight: 2,
          level: 'must',
        },
        {
          id: 'unique-key',
          text: 'Enforces one loan per application with a database constraint on the business key',
          weight: 3,
          level: 'must',
        },
        {
          id: 'inbox',
          text: 'Records processed event ids in the same transaction as the effect',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'disbursement',
          text: 'Protects the external payment side effect with its own idempotency key',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'reconcile',
          text: 'Adds reconciliation by count and amount to detect duplicates and omissions',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'correcting-entries',
          text: 'Repairs with correcting entries and a preserved audit trail, not with deletions',
          weight: 1,
          level: 'staff',
        },
      ],
      studio: {
        initialState:
          'The origination service writes ApplicationApproved to an outbox, a connector relays the outbox to the log, and the monolith consumes the event and books the loan.',
        trigger:
          'The connector restarts after a broker failover and publishes again the events of the last few minutes.',
        symptoms:
          "The monolith's consumer processed ApplicationApproved twice for eleven applications. Eleven customers have two loans each, and for four of them two disbursements were sent to the payment rail.",
        components: ['Outbox', 'Connector relay', 'Broker', 'Monolith consumer', 'Loan table', 'Payment rail'],
        reasoning:
          'An outbox relayed by change data capture is at-least-once: after a restart the relay resumes from its last recorded position and may publish again what it had sent. Duplicates are part of the contract, so the defect is a consumer that is not idempotent. Protection is layered: a unique constraint on the application id, an inbox record in the same transaction as the booking, an idempotency key on the disbursement, and ordering by application id.',
        mitigation:
          'Reverse the duplicate loans with correcting entries, not deletions, and recall or offset the four duplicate disbursements through the payment process. Inform the customers and keep the audit trail. Run a reconciliation of approvals, loans and disbursements to confirm there are no further cases.',
        correction:
          'Add the unique constraint on application id, the processed-event record written in the same local transaction as the booking, an idempotency key derived from the loan id on the disbursement, and keying by application id. Schedule a daily reconciliation by count and by amount, which also finds missing bookings.',
        tradeoffs:
          'The inbox adds a write and a table to maintain and needs housekeeping. The unique constraint turns a duplicate into an error that must be handled as an acknowledged no-op. Reconciliation detects problems after the fact and needs an owner who acts on it.',
      },
      wrongTurns: [
        {
          text: 'Enable exactly-once semantics in Kafka',
          why: 'Kafka transactions make a read-process-write cycle atomic within Kafka. The loan row in Oracle and the instruction to the payment rail are outside that scope and still need idempotency.',
        },
        {
          text: 'Remember recently seen event ids in an in-memory cache for a few minutes',
          why: 'The cache is empty after a restart, which is exactly when redeliveries arrive, and a replay can come hours later.',
        },
        {
          text: 'Delete the duplicate loan rows directly in the database',
          why: 'Accrual, schedules and ledger postings already hang off those loans. Financial records are corrected by reversing entries that leave a trail.',
        },
      ],
    },
    {
      id: 'new-service-slow',
      kind: 'slow-downstream',
      narrative:
        "The origination service's database connection pool is exhausted, and its response time has gone from 80 ms to several seconds. The monolith's customer overview and collections screens call the service through the new adapter to show a customer's applications. Within minutes the whole monolith is unresponsive, including repayment posting, which has nothing to do with origination.",
      ask: "Explain how a slow origination service stopped repayment posting. What do you change in the monolith's adapter and in the integration style? Someone proposes switching the route back to the monolith's old origination code: is that a rollback?",
      reference:
        "**Mechanism.** The extraction turned an in-process call into a network call without adding the protection a network call needs. The adapter has no effective timeout and runs on the monolith's shared request threads. Every request that touches the customer overview holds a thread for seconds; the pool fills; requests for unrelated functions queue behind them. The fault has crossed the boundary in the wrong direction: the new service now determines the availability of the whole monolith.\n\n**In the adapter:**\n\n- **Timeouts** for connect and read, sized from what the screen can tolerate, not from the default.\n- A **bulkhead:** a small dedicated pool or semaphore for calls to origination, so that at most a bounded number of monolith threads can be waiting on it.\n- A **circuit breaker** in front, so that after a few failures the monolith stops calling for a while.\n- A **fallback:** render the screen without the applications panel, or with data marked as possibly out of date.\n- No stacked retries; reads only.\n\n**In the integration style.** The monolith needs this data for display, and a current copy is already in the legacy origination tables through the projection. Reading the projection removes the synchronous dependency altogether. A synchronous call across the boundary should be the exception that has been justified, not the default translation of a method call.\n\n**Is switching the route back a rollback?** Not as a plain route flip after the data cut-over. The old origination code reads and writes the legacy tables, which are now a read-only projection and no longer the system of record; routing writes there would create a second writer and split the data. Within the fallback window a rollback is a reverse cut-over (freeze origination writes, drain the projection, reconcile, revoke the service's writes and restore the monolith's grants, then flip the route), a planned procedure and not an incident lever. What can be switched back at once at this stage is the **read path** of the monolith's screens, by a toggle, from the adapter to the projection. That is why the projection and the toggle exist.\n\nAnd fix the cause: pool sizing, slow queries, and limits on concurrency in the service itself.",
      rubric: [
        {
          id: 'mechanism',
          text: 'Explains thread exhaustion in the monolith caused by an unbounded synchronous call',
          weight: 2,
          level: 'must',
        },
        {
          id: 'protect',
          text: 'Adds timeout, bulkhead, circuit breaker and a fallback in the adapter',
          weight: 3,
          level: 'must',
        },
        {
          id: 'async-read',
          text: 'Removes the synchronous dependency by reading a locally maintained copy',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'not-a-rollback',
          text: 'Recognises that after data cut-over the old write path is not a rollback and would create a second writer',
          weight: 3,
          level: 'staff',
        },
        {
          id: 'read-toggle',
          text: 'Uses a toggle on the read path as the available rollback lever',
          weight: 1,
          level: 'senior',
        },
      ],
      studio: {
        initialState:
          "The origination service is live, and the monolith's customer overview and collections screens call it through a new adapter to show a customer's applications.",
        trigger:
          "The origination service's database connection pool is exhausted and its response time goes from 80 ms to several seconds.",
        symptoms:
          'Within minutes the whole monolith is unresponsive, including repayment posting, which has nothing to do with origination.',
        components: [
          'Monolith adapter',
          'Monolith request threads',
          'Origination service',
          'Origination database connection pool',
          'Legacy origination projection',
          'Routing facade',
        ],
        reasoning:
          'The extraction turned an in-process call into a network call without the protection a network call needs. The adapter has no effective timeout and runs on shared request threads, so each request touching the screens holds a thread for seconds, the pool fills and unrelated requests queue behind them. A plain route flip back to the old origination code is not a rollback once the data has been cut over (the stage this scenario assumes): the old code would write to tables that are no longer the system of record and create a second writer. Within the fallback window rollback is a reverse cut-over, a planned procedure and not an incident lever.',
        mitigation:
          "Switch the read path of the monolith's screens from the adapter to the projection with a toggle, and render the screens without the applications panel or with data marked possibly out of date. Do not flip the write route back to the old code.",
        correction:
          'Give the adapter connect and read timeouts, a bulkhead with a small dedicated pool, a circuit breaker, a fallback and no stacked retries on reads. Prefer reading the locally maintained projection over a synchronous call for display data. Fix the cause in the service: pool sizing, slow queries and concurrency limits.',
        tradeoffs:
          'Reading the projection can show slightly stale data. A bulkhead and breaker can reject calls that would have succeeded. The toggle and its two read paths are debt to remove, and the fallback screen must be designed and tested.',
      },
      wrongTurns: [
        {
          text: "Increase the monolith's request thread pool",
          why: 'More threads wait on the same slow dependency and consume memory and database connections while they do. Saturation arrives a little later and is harder to recover from.',
        },
        {
          text: 'Add retries to the adapter so that transient slowness is hidden',
          why: 'Each retry holds a thread for longer and multiplies the load on a service that is slow because it is already overloaded.',
        },
        {
          text: 'Flip the facade route for origination back to the monolith',
          why: 'The old code would write to tables that are no longer the system of record. Two writers for the same data is the one state the migration must never enter.',
        },
      ],
    },
    {
      id: 'backfill-overwrites',
      kind: 'incompatible-migration',
      narrative:
        'Before the data cut-over, the origination service adds a `risk_band` column that it derives from several legacy fields. New changes arrive through change data capture with the new column filled in by the anti-corruption consumer. For the 180,000 open and recent applications already copied into the service\'s database, the team runs a backfill job that reads batches of legacy rows, computes the band and writes each whole row back with `INSERT ... ON CONFLICT DO UPDATE`. The change data capture consumer keeps running. A week later the pre-cut-over reconciliation finds 312 applications whose status in the copy is older than in the legacy schema: "in review" in the copy, "declined" in Oracle.',
      ask: 'Explain how the rows went back in time. Repair the copy, and change the backfill so that it cannot happen again. What does this mean for the cut-over date?',
      reference:
        '**Two writers, no order between them.** The backfill read a legacy row at one moment, the change data capture consumer then applied a newer change to the same row, and the backfill wrote its older image last. "Last write wins" picked the later arrival, not the later version. The copy had one system of record but two writers, and only one of them followed the source\'s order.\n\n**Repair from the system of record.** For the 312 keys, and for every key the backfill touched if the comparison is not exhaustive, re-read the legacy row and apply it through the same ordered path as streamed changes. Debezium\'s incremental snapshots, triggered by a signal for a set of keys, are designed for this: they read the rows in chunks interleaved with the stream, and a streamed change wins over the chunk it overlaps. Then run the full reconciliation again.\n\n**Make writes to the copy conditional on the source version.** Every row in the copy carries the source position it reflects (for Oracle, the system change number of the change, or a version column the legacy code maintains). Writes become `ON CONFLICT ... DO UPDATE ... WHERE copy.source_version < excluded.source_version`, so an older image can never replace a newer one, whoever writes it.\n\n**Narrow the backfill.** It writes only the column it adds (`UPDATE ... SET risk_band = ... WHERE id = ? AND source_version = ?`), not whole rows, and is throttled outside the nightly batch window.\n\n**Cut-over.** The cut-over is gated on clean reconciliation, so it moves until the repaired copy reconciles cleanly over several days. That is the gate working, not failing: the alternative was switching the system of record onto a copy with 312 wrong statuses.',
      rubric: [
        {
          id: 'two-writers',
          text: 'Explains that the backfill and the stream were two writers whose order was decided by arrival, not by source version',
          weight: 3,
          level: 'must',
        },
        {
          id: 'version-guard',
          text: 'Makes writes to the copy conditional on the source version, whoever writes them',
          weight: 3,
          level: 'must',
        },
        {
          id: 'repair-from-source',
          text: 'Repairs by re-reading the system of record through the ordered path, not by editing rows in the copy',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'narrow-backfill',
          text: 'Limits the backfill to the columns it owns and throttles it outside the batch window',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'gate',
          text: 'Keeps the cut-over gated on clean reconciliation and accepts the delay',
          weight: 2,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Correct the 312 rows by hand in the copy',
          why: 'It fixes the rows found, not the mechanism, and the comparison may not have covered every row the backfill touched.',
        },
        {
          text: 'Run the backfill again, faster',
          why: 'The race is the same; a faster job makes it rarer, not impossible, and it overwrites again whatever changed during the run.',
        },
        {
          text: 'Switch the system of record on schedule and fix the stragglers afterwards',
          why: 'After the cut-over the copy is the truth, so 312 wrong statuses become the business record, and the legacy projection would then carry them back to the batch and reports.',
        },
      ],
      studio: {
        initialState:
          "The legacy schema is the system of record; the origination service's database is a copy kept current by change data capture; cut-over is planned for the following month.",
        trigger:
          'A backfill job writes whole rows read from the legacy schema while change data capture keeps applying newer changes to the same rows.',
        symptoms:
          '- Reconciliation reports 312 status differences, all in rows the backfill touched.\n- In each case the copy holds an older status than the legacy row.\n- No connector errors and no consumer lag.',
        components: [
          'Legacy Oracle schema',
          'Change data capture connector',
          'Anti-corruption consumer',
          'Backfill job',
          'Origination service database',
          'Reconciliation',
        ],
        reasoning:
          'Every difference is in a row the backfill wrote, and every one is older, not random. That points to a writer that applied an older image after a newer one, which a plain upsert allows.',
        mitigation:
          'Stop the backfill, re-sync the affected keys from the legacy schema through the ordered path, and reconcile again before any cut-over step.',
        correction:
          'A source version on every copied row with conditional writes, backfills that write only their own columns, and reconciliation of every row a backfill touched.',
        tradeoffs:
          'Carrying a source version on every row costs a column and a condition on every write, and needs a version the legacy side reliably provides; without it, the safe alternative is to backfill only while the stream is paused at a recorded position, which delays the copy.',
      },
    },
  ],

  followUps: [
    {
      prompt:
        'Origination has been extracted successfully. The CTO now wants servicing and the ledger extracted next, "to finish the job". What do you advise?',
      difficulty: 'expert',
      keyPoints: [
        'Ask what problem the extraction would solve: servicing changes rarely and has no lead-time complaint',
        'Accrual, repayment allocation and ledger posting are bound by transactional invariants that a network boundary would turn into sagas and reconciliation',
        'The workload is batch-heavy and set-based, which suits one database',
        'Recommend a modular monolith for it: enforced boundaries, schema per module, published views for reports',
        'Name the evidence that would change the advice: diverging change cadence, a scaling limit, a second team that needs autonomy',
        'Finishing the migration means removing temporary structures, not removing the monolith',
      ],
    },
    {
      prompt:
        'How do you prove that the new origination service decides applications correctly before it takes real traffic?',
      difficulty: 'advanced',
      keyPoints: [
        "Shadow traffic: send copies of real requests to the new service and compare its results with the monolith's, without acting on them",
        'Suppress side effects in shadow mode: no second credit bureau enquiry, no notifications, no documents sent',
        'Categorise differences: intended changes, defects in the new code, defects discovered in the old code',
        'Then a canary by partner or product with business metrics (approval rate, time to decision) as rollback criteria',
        'Agree in advance what difference rate is acceptable and who signs it off',
      ],
    },
    {
      prompt:
        'During the shared-database stage, both the monolith and the new service use the same origination tables. What rules keep this stage from becoming permanent or dangerous?',
      difficulty: 'expert',
      keyPoints: [
        'Exactly one of the two codebases writes each table; the other reads at most',
        'The service accesses the schema through views or a dedicated schema with its own grants, not the raw tables',
        'Schema changes to those tables follow expand and contract and are reviewed by both teams',
        'The stage has an owner and an end date, and its exit criteria are written down',
        'Its real value is that rollback is still a route flip, so it is the stage in which to move traffic',
      ],
    },
    {
      prompt:
        'Compliance has not yet said whether closed applications older than seven years are migrated into the new service or only archived. Lay out what each choice costs and what you need from compliance to decide.',
      difficulty: 'advanced',
      keyPoints: [
        'Migrating everything means a longer backfill under the same version-guard rules, and translating every legacy code, including obsolete products, but one place to read any case',
        'Archiving leaves old cases readable only in the legacy schema or an exported archive, which must then live as long as their retention period and delays decommissioning',
        'Ask for the retention period, who reads old cases and how often (complaints, audits, regulators), and whether an old case can be reopened',
        'A middle path migrates cases that can still be reopened or disputed and archives the rest in a read-only, searchable export with its own access controls',
        'Whatever the choice, deletion at the end of retention must work everywhere the data ends up',
      ],
    },
  ],
  references: [
    {
      title: 'Martin Fowler: Strangler Fig Application',
      url: 'https://martinfowler.com/bliki/StranglerFigApplication.html',
      kind: 'article',
    },
    {
      title: 'microservices.io: Strangler application pattern',
      url: 'https://microservices.io/patterns/refactoring/strangler-application.html',
      kind: 'article',
    },
    {
      title: 'microservices.io: Transactional outbox pattern',
      url: 'https://microservices.io/patterns/data/transactional-outbox.html',
      kind: 'article',
    },
    {
      title: 'Martin Fowler: Branch By Abstraction',
      url: 'https://martinfowler.com/bliki/BranchByAbstraction.html',
      kind: 'article',
    },
    {
      title: 'Martin Fowler: Parallel Change (expand and contract)',
      url: 'https://martinfowler.com/bliki/ParallelChange.html',
      kind: 'article',
    },
    { title: 'Debezium documentation', url: 'https://debezium.io/documentation/', kind: 'official' },
    {
      title: 'Sam Newman, Monolith to Microservices',
      kind: 'book',
      locator: 'Chapter 3, Splitting the Monolith; Chapter 4, Decomposing the Database',
    },
    {
      title: 'Eric Evans, Domain-Driven Design',
      kind: 'book',
      locator: 'Chapter 14, Maintaining Model Integrity (Anticorruption Layer)',
    },
  ],
  studio: {
    statements: [
      {
        id: 'incremental-live',
        kind: 'requirement',
        category: 'behaviour',
        text: 'The system is modernised incrementally while it keeps running the business.',
      },
      {
        id: 'plan-undo',
        kind: 'requirement',
        category: 'recovery',
        text: 'The plan covers the sequence of steps, the intermediate architectures and how each step can be undone.',
      },
      {
        id: 'delivery-pain',
        kind: 'assumption',
        category: 'other',
        text: 'Lead time for a small change in loan origination is about two months, and the business is losing partner deals because of it. Servicing and the ledger are stable and change rarely.',
      },
      {
        id: 'failed-rewrite',
        kind: 'assumption',
        category: 'other',
        text: 'A rewrite was attempted three years ago and abandoned after eighteen months.',
      },
      {
        id: 'load-assumption',
        kind: 'assumption',
        category: 'traffic',
        text: '1,200 internal users and a small partner API; 25,000 loan applications a month; 400,000 active loans.',
      },
      {
        id: 'data-assumption',
        kind: 'assumption',
        category: 'data-volume',
        text: 'One Oracle schema of about 900 tables (1.8 TB) with a layer of PL/SQL procedures; about 60 tables (120 GB) are written mainly by origination code, while customer and product tables are used by everything.',
      },
      {
        id: 'batch-assumption',
        kind: 'assumption',
        category: 'other',
        text: 'A nightly batch from 01:00 to 05:00 touches most servicing tables. Forty engineers in five teams release the monolith together every six weeks, over a weekend.',
      },
      {
        id: 'parallel-evidence',
        kind: 'requirement',
        category: 'consistency',
        text: "Before origination decisions move, the new service's decisions are compared with the monolith's on live applications, and every difference is explained.",
      },
      {
        id: 'history-scope',
        kind: 'assumption',
        category: 'data-volume',
        text: 'Unresolved: whether closed applications older than seven years must be migrated into the service or only archived. Archiving them shortens the backfill and leaves old cases readable only in the legacy schema.',
      },
      {
        id: 'backfill-window',
        kind: 'constraint',
        category: 'other',
        text: 'Backfills and re-synchronisations run outside the 01:00 to 05:00 batch window and are throttled so that the legacy database stays within its normal load.',
      },
    ],
    invariants: [
      "**One writer per dataset at every stage.** Before the data cut-over the legacy schema is the only system of record for origination data and the service's database is a derived copy; afterwards the roles are reversed. There is never a stage in which both sides accept writes for the same data. At cut-over the rule is enforced by revoking the monolith's grants on the legacy origination tables, not by agreement.",
      '**One approval results in at most one loan and one disbursement,** however many times `ApplicationApproved` is delivered. The unique constraint on the application id in the loan table refuses a second loan, the processed-event record (inbox) is written in the same local transaction as the booking, and the disbursement instruction carries its own idempotency key.',
      '**No change is skipped or applied out of order for a key.** When a capture connector or consumer cannot process a change it stops and the replicated data is marked stale; it is never skipped or filled with defaults. Recovery resumes from the retained position with writes conditional on the source position, so an older image never replaces a newer one, whoever writes it.',
      '**A decision that depends on replicated data is made only when that data is fresh enough.** Rate data carries a version and effective date, and the service prices only when it holds the version in force; otherwise the application waits.',
      '**After the data cut-over the legacy origination tables stay complete as a read-only projection** fed by the sync consumers, so the nightly batch, the reports and the monolith screens read what they always read. This holds for the whole agreed fallback window, and rollback to the old code path is offered only while it holds.',
      '**A route flip is a rollback only while the legacy schema is still the system of record.** After the data cut-over, a plain route flip, which would send writes back to the old origination code and create a second writer, is never done; within the fallback window rollback is a reverse cut-over (freeze origination writes, drain the projection, reconcile, revoke the service\'s writes and restore the monolith\'s grants, then flip the route), and otherwise the levers are a toggle on the read path and fixing forward.',
    ],
    workflows: [
      {
        title: 'Routing a request through the strangler facade',
        steps: [
          'A staff or partner request reaches the routing facade, which is redundant and is the only entry to old and new code.',
          'The facade matches the path and, during canary stages, attributes such as the partner. Migrated routes under /api/applications/** go to the origination service; everything else goes to the monolith by default.',
          'The facade hands over identity and does nothing else; business logic stays out of it.',
          'The chosen backend handles the request against its own data: the service in its own database, the monolith in the legacy schema.',
          'Monitoring compares error rate, latency and business outcomes per route and per implementation.',
          'To roll back, the routing rule is switched back by configuration with no deployment. This is valid only while the legacy schema is still the system of record.',
        ],
      },
      {
        title: 'Approval crossing the boundary with an outbox',
        steps: [
          'The origination service commits the approval and an ApplicationApproved outbox row in one local transaction in its own database.',
          'Change data capture publishes the outbox row to the log; delivery is at-least-once, so duplicates are possible.',
          'The monolith consumes the event, checks the processed-event record and books the loan idempotently in one local transaction, guarded by the unique constraint on the application id.',
          'The disbursement instruction is recorded in the booking transaction in an outbox table captured by change data capture, and goes to the payment rail with an idempotency key derived from the loan id.',
          "Until booking completes the application shows 'approved, booking pending'. If the booking is rejected, a BookingRejected event recorded in the booking transaction in an outbox table captured by change data capture lets a compensating step return the application to review.",
          'A scheduled reconciliation compares approved applications, booked loans and disbursements by count and amount.',
        ],
      },
      {
        title: 'Data synchronisation, cut-over and rollback',
        steps: [
          "Before cut-over the legacy schema is the system of record. A snapshot followed by change data capture fills the service's database, and the anti-corruption consumer translates legacy codes into the service's own model.",
          'The copy is compared continuously and used for reads only where staleness is harmless.',
          'At cut-over, outside the batch window, the facade returns a maintenance response for origination writes, writes are frozen at every writer, including monolith-internal callers and batch steps, and a heartbeat marker is written after the freeze.',
          'When the stream has drained past the marker, reconciliation checks row counts, checksums per table and business totals.',
          'If the checks are clean, the system of record is switched: the forward change stream for origination tables stops being applied, writes are enabled in the service, the reverse projection starts and grants on the legacy origination tables are revoked. Writes are then unfrozen.',
          'During the agreed fallback window rollback is possible as a reverse cut-over (freeze origination writes, drain the projection, reconcile, revoke the service\'s writes and restore the monolith\'s grants, then flip the route), because the projection keeps the legacy tables complete and the old code path still exists and is tested; after the window the only direction is forward.',
        ],
      },
      {
        title: 'Backfilling a new column while the stream runs',
        steps: [
          'Add the column as nullable in the copy and start filling it for new changes in the anti-corruption consumer.',
          'Record the source version on every copied row, and make every write to the copy conditional on it being newer.',
          'Run the backfill in throttled batches outside the batch window, writing only the new column and only where the source version is unchanged.',
          'Reconcile every row the backfill touched against the legacy schema, then all rows, before relying on the column.',
          'Make the column required only when reconciliation is clean.',
        ],
      },
    ],
    decisions: [
      {
        id: 'strangler-vs-rewrite',
        topic: 'Incremental strangler migration or a big-bang rewrite',
        considerations:
          'Forces: the system must keep running the business, a rewrite was already attempted and abandoned after eighteen months, feature work cannot stop, and the financial risk sits in servicing and the ledger. A strangler approach delivers and de-risks in small steps and keeps rollback cheap, but runs two systems for a long time and can stall half-way. A rewrite avoids the transition structures but delays all value and concentrates risk in one cut-over. Weigh the evidence for how well the behaviour is understood, how much hidden coupling exists and how long the business can wait. A different choice with sound reasoning is acceptable, as long as it explains how it meets continuity and rollback.',
        rubric: [
          {
            id: 'strangler-risk',
            text: 'Compares the alternatives on delivery of value, risk concentration and reversibility, not on fashion',
            weight: 3,
            level: 'must',
          },
          {
            id: 'strangler-history',
            text: 'Uses the failed rewrite and the hidden coupling as evidence in the decision',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'strangler-resting',
            text: 'States what makes each intermediate state a place the system can stay in, and who owns finishing',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'modular-vs-extract',
        topic: 'Modular monolith or extracted service for each capability',
        considerations:
          'Forces: origination has high change pressure and one well-defined hand-over to servicing; servicing and the ledger change rarely and are bound by transactional invariants and batch processing. A network boundary buys independent deployment and scaling but costs transactions, adds failure modes and needs operational skills. A modular monolith keeps ACID and one deployment but does not release independently unless the pipeline is also improved. Consider that cheaper delivery-pipeline fixes may solve part of the lead-time problem, and that a clean in-process boundary is cheap to extract later. Extracting one capability and keeping another as a module is a normal outcome; so is extracting nothing, if the stated outcome is met.',
        rubric: [
          {
            id: 'modular-criteria',
            text: 'Decides per capability using change cadence, coupling, transactional invariants and team ownership',
            weight: 3,
            level: 'must',
          },
          {
            id: 'modular-pipeline',
            text: 'Considers fixes to the delivery pipeline that need no extraction',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'modular-stop',
            text: 'Gives a stopping rule or the evidence that would change the decision',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'shared-vs-own-data',
        topic: 'Shared database, or own database kept in step by change data capture',
        considerations:
          'Forces: while the service shares the legacy schema, rollback stays a route flip and no synchronisation pipeline is needed, but two codebases are coupled to one schema and a schema change on either side can break the other. An own database gives independence at the price of pipelines that run like production systems, eventual consistency, and read models for customer and product data. Consider how long each stage may last, what the copy is used for, how staleness is tolerated per use, and who owns shared concepts. Staying at the shared stage with views and a deadline is acceptable where the benefit of the next stage does not justify its cost, provided the coupling is managed and written down.',
        rubric: [
          {
            id: 'data-stages',
            text: 'Names the stages and what is reversible at each, with a single writer per dataset',
            weight: 3,
            level: 'must',
          },
          {
            id: 'data-staleness',
            text: 'Checks each use of replicated data against its tolerance for staleness',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'data-batch',
            text: 'Accounts for the batch, reports and direct readers of the legacy tables in the chosen stage',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'dual-write-vs-cdc',
        topic: 'Dual writes, triggers, batch copies or log-based capture with an outbox',
        considerations:
          'Forces: two stores must stay in step without a transaction that spans them. Application dual writes cannot be made atomic, so a failure between the writes leaves the copies disagreeing. Triggers run inside the write transactions of the system being left alone and slow the batch. Periodic copies are stale and miss intermediate states and deletes. Log-based capture and an outbox read committed changes but deliver at least once, so consumers must be idempotent, and the captured tables become a published contract. Where one database is kept for a stage, none of these is needed. Weigh operational cost against the correctness each option can guarantee; a simpler mechanism is acceptable where it can meet the single-writer and no-lost-update requirements.',
        rubric: [
          {
            id: 'sync-atomicity',
            text: 'Explains what each mechanism guarantees about atomicity and ordering, and what it costs',
            weight: 3,
            level: 'must',
          },
          {
            id: 'sync-idempotent',
            text: 'Pairs the chosen mechanism with idempotent consumers and a way to detect divergence',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'sync-contract',
            text: 'Treats captured tables or events as a contract and says how it is changed safely',
            weight: 2,
            level: 'staff',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-sequencing',
        text: 'Sequences the work so that each step is small, reversible and a state the system can remain in, and moves behaviour before data. A plan with fewer steps, or with no extraction at all, satisfies this if it keeps every step reversible.',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-outcome',
        text: 'Ties the plan to the stated delivery outcome and to measurements against a baseline, rather than to a target architecture or to the use of any particular technology.',
        weight: 2,
        level: 'must',
      },
      {
        id: 'j-hidden-coupling',
        text: 'Finds and handles couplings that the diagram does not show (batch, reports, direct readers, procedures, cross-boundary transactions) before relying on a boundary.',
        weight: 3,
        level: 'senior',
      },
      {
        id: 'j-failure-honesty',
        text: 'Is explicit about where rollback stops being a routing change (if the plan has such a point), how failures of synchronisation or the new hop are contained, and what each mechanism does not guarantee.',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-justified-end-state',
        text: 'Justifies the end state and the stopping point with costs, including transition costs and the cost of stalling, and accepts a modular monolith where the evidence supports it.',
        weight: 2,
        level: 'staff',
      },
    ],
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references', 'rubric'],
    fingerprint: '6dca7462afb27695',
    limitations:
      'Reviewed earlier (2026-12-08); that scope still applies. Part 7A added the backfill injection, statements, a workflow and a follow-up; an independent model checked them against Debezium incremental snapshot docs (fetched) and PostgreSQL ON CONFLICT (knowledge). Cross-design pass fixes verified. No human review.',
  },
})
