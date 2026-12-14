# System design coverage audit

Part 6.2, phase G (sections 20 to 22 of the specification). This document audits the 16 existing system design scenarios in `src/content/designs/`, assesses how varied they are, and evaluates the 16 proposed Part 7A candidates. It is an audit of existing content. It proposes no content changes and none were made.

No human has reviewed this document. Judgments are those of the auditing model, made from the content as read.

> **Part 7A update.** Sections 1 to 10 are the Part 6.2 audit, kept as written. What Part 7A changed is in section 11 at the end, and the gap register in section 10 has a status column.


> **Gap identifiers.** The gap ids in this document are those of the consolidated register (`docs/COMPETENCY_GAPS.md`). During consolidation, duplicate gaps raised by different audit groups were merged into one id, and five gaps raised without the project evidence were withdrawn (`docs/PART6_2_REPORT.md`).

## 1. What was inspected

All 16 scenario files were loaded programmatically, so that structure, counts and field presence are exact for every scenario: sections, rubric criteria and levels, capacity steps, variants, structural checks, injections, follow-ups, references, review status, and the `studio` block.

The prose was read selectively, not in full (the 16 files total about 1.1 MB). For every scenario I read: the summary and problem brief; the capacity givens and step names; every variant's "when to prefer" text; the titles of all structural checks; the ask of every injection; every follow-up prompt; and the opening of the reference text of the non-functional, data model, API, scaling, consistency, security and monitoring sections. For the four Studio scenarios I read the complete `studio` block (statements, invariants, workflows, decisions, judgment criteria). For the rate limiter and the vessel tracker I also read the functional, security, monitoring and cost references in more depth. Keyword counts across the whole text were used only to measure how often a mechanism recurs, never as evidence of coverage.

So: claims about presence, absence and counts are reliable. Claims about the quality of a section's reference text rest on the portions read. Where a statement below depends on a section I only skimmed, the rating is cautious.

Other facts used: the resource inventory (`audit/competencies/generated/inventory.json`) for concept links and review status; the six project definitions in `src/content/projects/` for links to designs; and the specializations for design references.

## 2. How a scenario is built, and what "enriched" means

Every scenario has the same schema (`SystemDesignScenarioSchema`). All 16 therefore contain:

- 15 written sections (problem, functional, non-functional, workload, capacity, API, data model, architecture, technology, scaling, consistency, failure, security, monitoring, cost), each with prompts, a reference answer and a rubric whose criteria carry a level (must, senior, staff).
- A numeric capacity exercise of 3 to 6 steps, with tolerance scoring and a worked solution.
- Three variants, each with its own diagram, "when to prefer" and trade-offs. The first is the primary reference.
- Seven or eight structural checks on the learner's diagram, graded required, recommended or anti-pattern.
- Four failure injections (three for the rate limiter), each with narrative, ask, reference, rubric and wrong turns.
- Two or three interview follow-ups with key points and a difficulty.
- References and a review record.

The common Studio interface (requirements register, challenge notes, trust, consistency and failure groups, workflow editor, decision records, baseline lock) is available to every scenario. That interface is not enrichment. Enrichment is scenario-specific reference material in the optional `studio` block, which only four scenarios have:

- `design-bank-transfer`
- `design-event-driven-ecommerce`
- `design-monolith-migration`
- `design-ticket-booking`

For these four the block adds: 6 to 8 scenario statements (requirements, exclusions, assumptions, constraints, by category); 6 reference invariants; 3 reference critical workflows of 5 to 8 steps; 4 decisions with considerations and a rubric; 5 or 6 scenario-specific judgment criteria; and a structured `studio` reasoning block on each of their four injections (initial state, trigger, symptoms, components, reasoning, mitigation, correction, trade-offs). The inventory marks these four `reviewed/second-model`. The other 12 are `reviewed/reasoning`, except the rate limiter, which is `verified/docs`.

The 12 basic scenarios are still substantial: their section references are long, specific and consistent in structure. What they lack is the scenario-level layer: no reference invariant list as its own artefact, no reference workflows, no decision records with a rubric, no scenario judgment rubric. Several of them (ledger, reconciliation, interest accrual, payment, idempotency) state invariants well in prose inside the non-functional and consistency sections, and that is credited below as partial or substantive according to how explicit it is.

## 3. Evaluation matrix (section 20)

Legend: `●` substantive, `◐` partial, `○` absent.

Columns follow the criteria of section 20:

| No. | Criterion | No. | Criterion |
|---|---|---|---|
| 1 | Functional requirements | 12 | Security |
| 2 | Non-functional requirements | 13 | Observability |
| 3 | Requirement ambiguity | 14 | Migration considerations |
| 4 | Capacity planning | 15 | Cost considerations |
| 5 | Data model | 16 | Alternative designs |
| 6 | API contracts | 17 | Trade-offs |
| 7 | Architecture | 18 | Architectural judgment |
| 8 | System invariants | 19 | Interview follow-ups |
| 9 | Consistency guarantees | 20 | Review rubric |
| 10 | Critical workflows | 21 | Concept mappings |
| 11 | Failure handling | 22 | Practical project relationships |

How the symbols were assigned:

- 3 (ambiguity): `●` only where the scenario carries an explicit register of requirements, exclusions and assumptions (the four Studio scenarios). `◐` where the functional section asks the learner what to confirm and rubric criteria reward asking, but the scenario states no register. No scenario plants conflicting or deliberately underspecified requirements.
- 8 (invariants): `●` where invariants are listed explicitly as such (Studio block, or a stated invariant list in the non-functional section). `◐` where they are implicit in the consistency discussion.
- 10 (workflows): `●` only for the Studio reference workflows. The basic scenarios describe flows inside the architecture section and the injections.
- 13 (observability): `●` means a monitoring section with specific, scenario-driven signals (stuck-state age, freshness, fail-open counters). It does not mean logs, traces, SLO design or cardinality are taught; see section 5.
- 14 (migration): `●` for a scenario about migration; `◐` where an injection or follow-up covers a change rollout; `○` otherwise. The 15 section keys are fixed in the schema, so there is no migration section.
- 18 (judgment): `●` for a scenario-specific judgment rubric (Studio block). `◐` for the generic must/senior/staff levels on section criteria.
- 19 (follow-ups): `●` for three graded follow-ups, `◐` for two.
- 21 (concept links): `◐` where the inventory lists one or more concepts for the design, `○` where it lists none. All 16 declare `relatedModules`, which is module-level only.
- 22 (project links): `●` a project implements the same core problem and links to the design; `◐` a project or specialization links to it, at a different scale or only in passing; `○` no project link. All links run from project to design; no design links to a project.

### Four Studio scenarios

| Scenario | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `design-bank-transfer` Account-to-account bank transfers | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ○ | ● | ● | ● | ● | ● | ● | ◐ | ○ |
| `design-event-driven-ecommerce` Event-driven e-commerce backend | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ◐ | ● | ● | ● | ● | ● | ● | ○ | ◐ |
| `design-monolith-migration` Incremental modernisation of a lending monolith | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ◐ | ○ |
| `design-ticket-booking` Ticket booking for high-demand events | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ○ | ● | ● | ● | ● | ● | ● | ○ | ◐ |

### Twelve basic scenarios

| Scenario | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `design-rate-limiter` Distributed rate limiter | ● | ● | ◐ | ● | ◐ | ◐ | ● | ◐ | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ◐ | ● | ◐ | ● |
| `design-double-entry-ledger` Double-entry ledger service | ● | ● | ◐ | ● | ● | ● | ● | ● | ● | ◐ | ● | ● | ● | ◐ | ● | ● | ● | ◐ | ● | ● | ◐ | ○ |
| `design-financial-reconciliation` Financial reconciliation platform | ● | ● | ◐ | ● | ● | ● | ● | ● | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ● | ● | ◐ | ○ |
| `design-fraud-detection` Real-time payment fraud detection | ● | ● | ◐ | ● | ● | ● | ● | ◐ | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ● | ● | ○ | ○ |
| `design-idempotency-service` Shared idempotency for retried requests and redelivered messages | ● | ● | ◐ | ● | ● | ● | ● | ● | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ◐ | ● | ◐ | ◐ |
| `design-interest-accrual-engine` Interest accrual engine | ● | ● | ◐ | ● | ● | ● | ● | ● | ● | ◐ | ● | ● | ● | ◐ | ● | ● | ● | ◐ | ● | ● | ○ | ○ |
| `design-job-scheduler` Distributed job scheduler | ● | ● | ◐ | ● | ● | ● | ● | ◐ | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ◐ | ● | ○ | ○ |
| `design-notification-platform` Multi-channel notification platform | ● | ● | ◐ | ● | ● | ● | ● | ◐ | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ◐ | ● | ○ | ◐ |
| `design-order-management` Order management system | ● | ● | ◐ | ● | ● | ● | ● | ◐ | ● | ◐ | ● | ● | ● | ◐ | ● | ● | ● | ◐ | ● | ● | ○ | ◐ |
| `design-payment-processing` Payment processing for a marketplace | ● | ● | ◐ | ● | ● | ● | ● | ● | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ● | ● | ○ | ◐ |
| `design-url-shortener` URL shortener with click analytics | ● | ● | ◐ | ● | ● | ● | ● | ◐ | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ◐ | ● | ○ | ○ |
| `design-vessel-tracking` Real-time vessel tracking from AIS data | ● | ● | ◐ | ● | ● | ● | ● | ◐ | ● | ◐ | ● | ● | ● | ○ | ● | ● | ● | ◐ | ● | ● | ○ | ◐ |

Reading the matrix:

- Columns 1, 2, 4, 5, 6, 7, 9, 11, 12, 13, 15, 16, 17 and 20 are uniformly strong across all 16, because the schema forces them. Differences between scenarios on these columns are in depth, not presence.
- The differences that matter are columns 3, 8, 10, 14, 18, 21 and 22. Of these, 3, 10 and 18 separate the Studio scenarios from the basic ones by construction.
- Column 14 is the weakest overall: only the monolith migration is substantive, four others are partial, eleven are absent.
- Column 21 is the weakest in linkage: 10 of 16 designs have no concept link at all.
- Column 22: every design-to-project relationship is one-directional (project to design). The rate limiter has a direct implementation counterpart (`project:rate-limiter`). The other links connect the same domain at a different scale (for example `project:ferry-reservation` to ticket booking and payment processing, `project:satellite-telemetry` to vessel tracking, `project:event-pipeline` to event-driven e-commerce and the idempotency service, `project:rest-api` to order management, and a transfer link from `project:rate-limiter` to the notification platform).

Review provenance (criterion 20 also depends on it): four scenarios are `reviewed/second-model`, eleven `reviewed/reasoning`, one `verified/docs`. This is a provenance observation, not a defect in the content read.

## 4. Per-scenario notes

Strength and the most important missing element for each, in the order of the specification.

**`design-bank-transfer` (studio, advanced, 75 min).** Strongest of the financial scenarios. Same-database transfer, saga across shards and external clearing are all covered with holds, a transit account and explicit "where is the money" reasoning; six invariants with named enforcing mechanisms; deadlock and credit-first follow-ups. Missing: no migration or rollout path (for example moving from one database to 16 shards live), and no concept links beyond four financial ones.

**`design-rate-limiter` (basic, intermediate, 45 min).** The thinnest scenario by volume: 3 capacity steps, 3 injections, 2 follow-ups, and the shortest section references. It does make the fail-open versus fail-closed decision central and has the only `verified/docs` review and the only project counterpart. Missing: scenario-level judgment; limiter algorithm trade-offs (token bucket against sliding window) are in the data model section but no variant is built around them; the gateway concerns that its tags suggest (authentication, routing) are not developed.

**`design-double-entry-ledger` (basic, expert, 90 min).** Strong on invariants, immutability, idempotent posting, hot accounts (a numeric hot-row ceiling step), bitemporal questions and tamper evidence. It has 13 staff-level criteria, the second highest after the monolith migration (14). Missing: reference workflows and decisions as separate artefacts; it carries an expert label but the judgment rubric is generic.

**`design-event-driven-ecommerce` (studio, advanced, 75 min).** Best coverage of messaging mechanics: outbox, idempotent consumers, partition count from the slowest consumer, replay time, schema evolution, dead letters, erasure against retained events. Also treats "use events or stay transactional" as a real decision (the third variant). Missing: search appears only as a consumer of events; no concept links.

**`design-financial-reconciliation` (basic, advanced, 75 min).** Strong on completeness, determinism, rule versioning, file supersession, segregation of duties and an auditor-grade follow-up. One of two scenarios whose checks require object storage. Missing: no migration path for rule changes beyond one follow-up; no scenario judgment rubric.

**`design-fraud-detection` (basic, advanced, 60 min).** Strong on a latency budget as a capacity exercise, fail-open by risk tier, approximate counters as a deliberate choice, and training-serving skew. Missing: no concept links, and no migration or model-rollout path beyond brief mentions. Counters are approximate by design, which is taught well, so the invariants column is partial by intent.

**`design-idempotency-service` (basic, advanced, 60 min).** The clearest treatment of the rule that the record and the effect must commit together, with crash-point walk-throughs. Has a multi-region partition injection. Missing: only 2 follow-ups; the library-versus-service decision is covered by variants but not by a decision record.

**`design-interest-accrual-engine` (basic, expert, 90 min).** Distinctive: decimal arithmetic and rounding drift as a numeric step, bitemporal reference data, reproducibility years later, day-count conventions. Missing: no project or concept link; reproducibility is strong in reference text but the numeric exercises cover only throughput and rounding.

**`design-job-scheduler` (basic, advanced, 60 min).** Strong on leases, fencing, skip-locked claims, time zones and daylight saving, midnight bursts, tenant concurrency limits and SSRF through tenant-supplied targets. The closest thing in the set to a tenancy discussion. Missing: 2 follow-ups only; no concept links; the leases-and-fencing discussion is carried by one network-partition injection and the consistency section, with no numeric exercise on it.

**`design-monolith-migration` (studio, expert, 75 min).** The only scenario about architecture evolution and the only one with a substantive migration column: strangler routing, CDC with outbox, shadow comparison, one-writer-per-dataset, rollback that stops being a routing change, and a "where to stop" judgment. Staff criteria: 14, the highest. Missing: the organisational dimension (five teams, funding, stakeholder communication) is stated in the brief but assessed only through the technical plan; that part needs real-world evidence in any case.

**`design-notification-platform` (basic, intermediate, 50 min).** Strong on priority lanes, provider failover, preferences, opt-out races, quiet hours across time zones and campaign pacing. Missing: lowest staff-criteria count (2); 2 follow-ups; no concept links.

**`design-order-management` (basic, advanced, 75 min).** Strong on saga state as semantic locks, orchestrated against choreographed against workflow engine, partial fulfilment and returns. Missing: in the parts read, the workflow-engine variant is described but durable-execution specifics (history, determinism, versioning of in-flight workflows) do not appear.

**`design-payment-processing` (basic, advanced, 75 min).** Strong on unknown outcomes after provider timeouts, per-operation records, PCI scope reduction through tokenisation, and webhooks. Its follow-ups include a two-region question. Missing: that two-region question is the only multi-region content in the scenario; no concept links.

**`design-ticket-booking` (studio, advanced, 75 min).** Strong on "one place decides ownership", waiting room and admission control sized by admission rate, hold expiry racing payment, fairness as a checkable rule, and testing a once-a-month path. Missing: no migration content; no concept links, although the project `ferry-reservation` links to it.

**`design-url-shortener` (basic, intermediate, 50 min).** A well-built small scenario: redirect status codes and caching, code generation (counter ranges, keyed bijection), replication lag symptoms, hot links, malicious destinations. Missing: 2 follow-ups; very few staff criteria (3); no project or concept link.

**`design-vessel-tracking` (basic, advanced, 60 min).** The only scenario with geospatial data, event-time semantics, late and duplicate data, and a high-throughput ingestion shape; also unauthenticated input as a security problem. Missing: no explicit invariants block; logs and traces are not discussed even though it is the best candidate for observability reasoning.

## 5. Scenario diversity (section 21)

### Domain mix

| Group | Scenarios | Count |
|---|---|---|
| Money is the central invariant | bank transfer, ledger, reconciliation, interest accrual, payment processing | 5 |
| Financial context, other central problem | fraud detection, idempotency service (framed at a payments company), monolith migration (a lender) | 3 |
| Commerce and booking transactions | event-driven e-commerce, order management, ticket booking | 3 |
| Neither financial nor transactional | rate limiter, job scheduler, notification platform, URL shortener, vessel tracking | 5 |

Eight of 16 (50%) are financial, and 11 of 16 (69%) are financial or transactional commerce. Only five scenarios would be unremarkable in a non-financial company, and three of those five are intermediate. The set is therefore concentrated in financial and transactional domains. This is partly deliberate: the Academy has a financial-systems specialization and money correctness is a legitimate senior skill. It becomes a problem when the same competencies are exercised again and again while others are never exercised.

### Mechanism recurrence

Counts of scenarios in which a mechanism appears anywhere in the text (a recurrence measure, not a coverage claim): idempotency 15 of 16 (all but the rate limiter); Kafka 15 of 16 (all but the rate limiter); outbox 11 of 16, and 7 of 16 with more than ten mentions (bank transfer, ledger, e-commerce, interest accrual, monolith migration, order management, payment processing); an at-least-once delivery discussion 10 of 16. Idempotent handling of duplicates, the outbox and at-least-once consumers are taught repeatedly. That repetition is useful for transfer (competency dimension H) but also means a learner can pass most scenarios with the same three ideas. The messaging overrepresentation is of mechanisms, not of scenarios: only the e-commerce and notification scenarios are mainly about messaging.

Difficulty: 3 intermediate, 10 advanced, 3 expert, none introductory. Difficulty is not seniority; the intermediate scenarios are the three non-financial ones.

### Coverage of the 14 listed mechanisms

| Mechanism | Existing coverage | Rating |
|---|---|---|
| Multi-tenancy | Tenant concurrency limits and tenant-scoped targets in the job scheduler; tenant quotas in the notification platform; key scoping in the idempotency service; tenant-owned geofences in vessel tracking. Never the main problem; no noisy-neighbour or isolation-model decision. | Touched |
| Search | The e-commerce design lists a search projector as a consumer. Vessel tracking has viewport and spatial queries. No inverted index, indexing pipeline or relevance. | Absent as a design problem |
| Observability | Every scenario has a monitoring section, as a consumer of signals. Logs, traces, sampling, cardinality, SLO burn alerts and the design of an observability pipeline are not covered. | Touched everywhere, taught nowhere as a design |
| Platform engineering | Shared capabilities with many internal callers (idempotency service, notification platform, job scheduler). No platform strategy, adoption or self-service. | Touched |
| Security architecture | A security section in all 16 (PCI scope, signed admission tokens, SSRF through tenant targets, unauthenticated feeds, maker-checker). No authentication, OAuth or OIDC, token and key lifecycle, or trust-boundary design as the main problem. | Touched well, never central |
| High-throughput ingestion | Vessel tracking (primary), notification platform (200 million a day), fraud detection. | Covered |
| Object storage | Required by structural checks in reconciliation (raw input) and vessel tracking (cold data). No design about upload, multipart or large-object processing. | Touched |
| Data processing | Batch (reconciliation, interest accrual, with batch-lake and snapshot-job variants) and stream (fraud features, vessel tracking). | Covered |
| Multi-region architecture | Follow-up in payment processing; an East/West partition injection in the idempotency service; kv-store and edge variants of the URL shortener; regional sharding remarks in the ledger and bank transfer. No region failure, RPO and RTO, failover or data-residency scenario. | Touched only |
| Developer platforms | None. | Absent |
| Collaborative systems | None (conflict handling appears only as seat and balance contention). | Absent |
| Long-running workflows | Order management (saga, workflow-engine variant), bank transfer (external transfers that take hours), job scheduler, interest accrual. | Covered |
| Infrastructure automation | None. | Absent |
| Architecture evolution | Monolith migration (primary); incompatible-migration injections in the ledger, e-commerce, interest accrual and order management. | Covered |

Underrepresented: multi-tenancy, multi-region, security architecture as a subject, search, observability as a subject, and the three absent mechanisms. These match the weakest rows of the competency catalogue: `C-SEC-AUTHZ-TENANT-ISOLATION`, `C-SEC-OAUTH-OIDC`, `C-REL-DISASTER-RECOVERY-RESTORE`, `C-REL-OBSERVABILITY-SIGNALS`, `C-STAFF-PLATFORM-STRATEGY`.

## 6. Competency mapping

Designs support dimension G (design judgment) as the primary dimension: the learner designs, compares variants, answers failure injections and self-assesses against a rubric. The rubric is ticked by the learner (or an interviewer), and the structural checks are only diagram-shape checks. Nothing here is externally verified, so G is credited as `practised` at most and never as evidence of seniority. Dimension I (communication) is credited as `assessed` where the learner writes section answers or decision records against a rubric. Dimension D is credited where capacity steps are scored numerically. Dimension H is supported by follow-ups and by injections that vary a design. Dimension A (explanation) is real only for the reference text revealed after submission. Dimensions E and F are not supported by designs (E belongs to projects, F to incidents), and J can only be external.

| Competency | Designs that exercise it (strongest first) | G | Notes |
|---|---|---|---|
| `C-SD-REQUIREMENTS-INVARIANTS` | bank-transfer, ticket-booking, event-driven-ecommerce, ledger | practised | Explicit register and invariants only in the four Studio scenarios |
| `C-SD-CAPACITY-ESTIMATION` | url-shortener, vessel-tracking, fraud-detection, job-scheduler, monolith-migration | practised (D assessed) | All 16 have numeric steps with tolerance scoring |
| `C-SD-DATA-API-MODELLING` | ledger, payment-processing, interest-accrual | practised | Schema and API in every scenario |
| `C-SD-STORAGE-CHOICES` | vessel-tracking, url-shortener | practised | Three stores for three access patterns; variants compare stores |
| `C-SD-SCALING-PARTITIONING` | ledger (hot accounts), bank-transfer (16 shards), job-scheduler | practised | Hot keys appear in the rate limiter, URL shortener and ledger |
| `C-SD-FAILURE-BOUNDARIES` | fraud-detection, rate-limiter, payment-processing, notification-platform | practised | Fail-open versus fail-closed is central in two |
| `C-SD-FINANCIAL-CORRECTNESS` | bank-transfer, ledger, interest-accrual, reconciliation, payment-processing | practised | Most thoroughly covered competency in the catalogue |
| `C-SD-OPERABILITY-SECURITY-COST` | vessel-tracking, payment-processing, job-scheduler | practised | Sections are mandatory in all 16 |
| `C-SD-TRADEOFF-COMMUNICATION` | monolith-migration, bank-transfer, all variant sets | practised (I assessed) | Three variants per scenario |
| `C-DIST-IDEMPOTENT-OPERATIONS` | idempotency-service, payment-processing, bank-transfer | practised | |
| `C-DIST-LEASES-FENCING` | job-scheduler, interest-accrual | practised | Reasoning only; no implementation |
| `C-DIST-CONSISTENCY-AVAILABILITY` | ticket-booking, rate-limiter, fraud-detection | practised | |
| `C-DIST-PARTIAL-FAILURE-MODEL` | payment-processing, bank-transfer | practised | Unknown outcomes after timeouts |
| `C-DIST-DISTRIBUTED-WORKFLOW-RECOVERY` | order-management, bank-transfer, payment-processing | practised | Multi-region part absent |
| `C-MSG-OUTBOX-INBOX`, `C-MSG-IDEMPOTENT-CONSUMERS`, `C-MSG-KAFKA-PARTITIONS-ORDERING`, `C-MSG-BROKER-SELECTION` | event-driven-ecommerce | practised | Studio decisions cover them |
| `C-MSG-BACKPRESSURE-LAG` | notification-platform, vessel-tracking | practised | Lag in time, not count |
| `C-MSG-CDC-SCHEMA-EVOLUTION` | monolith-migration, event-driven-ecommerce | practised | |
| `C-ARCH-MONOLITH-MICROSERVICES`, `C-ARCH-LEGACY-MODERNIZATION`, `C-ARCH-ARCHITECTURAL-EVOLUTION`, `C-ARCH-DATA-OWNERSHIP` | monolith-migration | practised | The only scenario for these |
| `C-ARCH-ADR-DECISIONS` | monolith-migration, bank-transfer, event-driven-ecommerce, ticket-booking | (I practised) | Decision records with rubric only in Studio scenarios |
| `C-DB-TRANSACTION-INVARIANTS` | bank-transfer, ticket-booking, ledger | practised | |
| `C-DB-REPLICATION-FAILOVER` | ticket-booking, url-shortener, ledger | practised | Replication-lag injections |
| `C-DB-SCHEMA-MIGRATION` | ledger | practised | One injection |
| `C-REL-RESILIENCE-PATTERNS` | notification-platform, job-scheduler, payment-processing | practised | |
| `C-CONC-BACKPRESSURE-AND-OVERLOAD` | ticket-booking | practised | Admission control |
| `C-SEC-AUTHZ-TENANT-ISOLATION` | job-scheduler, notification-platform | introduced | No design centred on it |
| `C-CSF-NUMERIC-REPRESENTATION` | interest-accrual | (D assessed) | Rounding-drift step |
| `C-DEL-MIGRATION-ROLLOUT` | monolith-migration | practised | |
| `C-DEL-AMBIGUITY` | bank-transfer and the other Studio scenarios | (D assessed) | Register and challenges; no conflicting-requirement exercise |

Competencies that no design touches in a meaningful way: `C-SEC-OAUTH-OIDC`, `C-SEC-AUTHN-SESSIONS-TOKENS`, `C-SEC-KEYS-SECRETS`, `C-SEC-THREAT-MODELLING` (security sections mention threats but no scenario asks the learner to build a threat model), `C-REL-DISASTER-RECOVERY-RESTORE`, `C-REL-SLI-SLO-ERROR-BUDGETS` (the job scheduler names a scheduling-delay SLI, no more), `C-REL-ALERTING-DESIGN`, `C-INFRA-IAC-ENVIRONMENT-CONSISTENCY`, `C-INFRA-CICD-PIPELINE-DESIGN`, and the Staff platform, standards and productivity competencies.

The data files `audit/competencies/mappings/designs.json` (mappings), `audit/competencies/gaps/designs.json` (gaps) and `audit/competencies/inspection/designs.json` record this in the audit schema.

## 7. Part 7A candidates (section 22)

Verdict summary:

| Candidate | Verdict | Priority | Authoring | Verification |
|---|---|---|---|---|
| Multi-region Application | New | High | Large | Large |
| Multi-tenant SaaS Platform | New | High | Medium | Medium |
| Identity and Access Management | New | High | Large | Large |
| Observability Platform | New | Medium | Medium | Medium |
| Search and Indexing Platform | New | Medium | Medium | Medium |
| Feature Flag Platform | New | Medium to low | Small to medium | Small |
| Distributed Workflow Engine | Extend existing | Medium | Small | Medium |
| API Gateway Platform | Extend existing | Medium | Small | Small |
| Data Migration Platform | Extend existing | Medium | Small | Medium |
| Ferry Reservation System | Extend existing (ticket booking follow-ups) | Low | Small | Small |
| Distributed Cache | Defer | Low | Medium | Small |
| Large File Processing Platform | Defer | Low | Medium | Medium |
| Real-time Collaboration System | Defer | Low | Large | Large |
| Internal Developer Platform | Defer (as a design) | Low | Medium | Large |
| Satellite Ground Data System | Defer | Low | Medium | Medium |
| High-throughput Audit Platform | Defer | Low | Medium | Medium |

Common notes. Injection kinds are a closed list of 19 in the schema; some candidates would want new kinds (a region outage, a tenant flooding the system, a cardinality explosion). That is a code change and outside this audit; it is listed per candidate where it matters. Structural checks depend on node kinds in the diagram model; I did not verify which kinds exist for every candidate (for example an identity provider or an index). Both points affect authoring cost and should be checked before commitment. The review method already used for the four Studio scenarios (second-model review) is assumed for authoring cost.

### Multi-tenant SaaS Platform: new, high

- Missing competencies covered: `C-SEC-AUTHZ-TENANT-ISOLATION` (essential for the SEC family and currently only introduced), `C-DIST-PARTITIONING-SKEW` (noisy neighbours), `C-REL-RESILIENCE-PATTERNS` (bulkheads, quotas), `C-CONC-BACKPRESSURE-AND-OVERLOAD`, `C-STAFF-PLATFORM-STRATEGY` in part.
- Overlap: tenant concurrency limits and tenant-scoped targets in the job scheduler; tenant quotas in the notification platform; the rate limiter (quotas). None treats isolation model (shared schema, schema per tenant, database per tenant, cell) as the decision. `project:rate-limiter` overlaps on quotas only.
- Prerequisites: rate limiting, partitioning and hot keys, authorization basics, the relational and shard trade-off.
- Assessment dimensions: G (isolation-model decision, noisy-neighbour containment), D (capacity per tenant tier), H (transfer from rate limiter), I (decision record on the isolation model), security reasoning (cross-tenant leak, caching and background jobs as leak paths).
- Complexity: authoring medium; verification medium. Claims are reasoning claims, checkable against documentation (row-level security, quotas); a new injection kind for a noisy tenant would help.

### Distributed Workflow Engine: extend existing, medium

- Missing: durable execution (event history, determinism and replay constraints, versioning of in-flight workflows), timers and signals. Partly `C-DIST-DISTRIBUTED-WORKFLOW-RECOVERY`, `C-MSG-REPLAY-RECOVERY`.
- Overlap: high. `design-order-management` has a `workflow-engine` variant and an orchestrated saga; `design-job-scheduler` has leases, timers and fencing; `design-bank-transfer` has recovery workflows. A standalone scenario would repeat these.
- Recommendation: extend `design-order-management` (a follow-up or injection about changing a workflow definition while orders are in flight) and add one follow-up to the job scheduler. Reconsider a standalone design only if workflow-engine internals become a stated goal.
- Prerequisites: sagas, outbox, leases.
- Dimensions: G, H. Complexity: authoring small; verification medium (correctness of claims about replay constraints).

### Feature Flag Platform: new, medium to low

- Missing: `C-INFRA-DEPLOYMENT-STRATEGIES-ROLLBACK`, `C-DEL-MIGRATION-ROLLOUT` (as a platform capability), `C-INFRA-CONFIG-SECRETS-MANAGEMENT`, `C-NET-STREAMING-PROTOCOLS` (push against poll), `C-DIST-CONSISTENCY-AVAILABILITY` (stale flags, fail-static behaviour).
- Overlap: runtime rule changes in the rate limiter, cache invalidation chasing in the URL shortener, canary and shadow in the monolith migration and fraud detection. None is about distributing configuration to many clients with local evaluation.
- Prerequisites: caching, streaming protocols, deployment strategies.
- Dimensions: G, D (read-heavy capacity), H.
- Complexity: authoring small to medium (intermediate difficulty, non-financial, read-heavy); verification small. Useful as a counterweight to the financial concentration.

### API Gateway Platform: extend existing, medium

- Missing: authentication offload, routing configuration, timeouts and retries at the edge, circuit breaking, versioning. `C-NET-GATEWAY-LOAD-BALANCING`, `C-NET-TIMEOUTS-RETRIES`, `C-NET-API-VERSIONING`.
- Overlap: high. The rate limiter's primary variant is a gateway with a shared store, and its tags include `api-gateway`; the idempotency service has a gateway variant; the monolith migration has a routing facade; `project:rate-limiter` implements a limiter.
- Recommendation: enrich `design-rate-limiter` (the thinnest scenario) with gateway-level follow-ups instead of a new scenario.
- Prerequisites: HTTP semantics, rate limiting, TLS.
- Dimensions: G, D. Complexity: authoring small; verification small.

### Identity and Access Management: new, high

- Missing: `C-SEC-OAUTH-OIDC`, `C-SEC-AUTHN-SESSIONS-TOKENS`, `C-SEC-KEYS-SECRETS` (signing-key rotation), `C-SEC-THREAT-MODELLING`, `C-SEC-AUTHZ-TENANT-ISOLATION` in part. The SEC family has no design at all today.
- Overlap: only incidental. Signed admission tokens in ticket booking; maker-checker in interest accrual and reconciliation; an identity seam in the monolith migration.
- Prerequisites: HTTP and TLS, hashing and signatures (`comparison:hash-encrypt-mac-sign`), session and token basics.
- Dimensions: G (trust boundaries, token lifetime and revocation trade-offs), D (threat reasoning), H, I (threat model written up). Designs should avoid becoming protocol recitation: the design question is where trust is established and what happens on compromise.
- Complexity: authoring large; verification large. Security claims must be checked against the RFCs and a security reviewer, and the set of diagram node kinds needed (identity provider, token service, key store) may not exist yet.

### Distributed Cache: defer, low

- Covers `C-CSF-HASHING-AND-PARTITION-KEYS` and `C-DIST-PARTITIONING-SKEW` (consistent hashing, rebalancing), eviction and invalidation.
- Overlap: high. The URL shortener covers cache layers, hot keys and invalidation across layers; the rate limiter covers Redis sharding and hot keys; `incident:incident-redis-cache-stampede` covers stampede; `project:lru-cache` covers eviction; consistent hashing is taught in the concept registry, primers and module questions, and `lesson:distributed-hot-partitions` covers hot keys.
- Recommendation: defer. A visualizer on consistent hashing and rebalancing would be a smaller intervention than a 60-minute scenario.

### Search and Indexing Platform: new, medium

- Missing: indexing pipelines and index sync from a source of truth, inverted index and sharding, near-real-time refresh against consistency, reindexing without downtime. Touches `C-SD-STORAGE-CHOICES`, `C-MSG-CDC-SCHEMA-EVOLUTION`, `C-MSG-REPLAY-RECOVERY`, `C-DB-INDEX-DESIGN`.
- Overlap: low. The e-commerce scenario names a search projector as a consumer; vessel tracking has spatial queries.
- Prerequisites: index design, CDC and outbox, partitioning, replay.
- Dimensions: G, D (index size and refresh capacity), H.
- Complexity: authoring medium; verification medium. Relevance quality cannot be verified by checks; scope the scenario to the data-pipeline and consistency problem, not ranking.

### Observability Platform: new, medium

- Missing: the design of metrics, logs and traces pipelines, sampling, cardinality, retention and cost, alert evaluation. `C-REL-OBSERVABILITY-SIGNALS`, `C-REL-ALERTING-DESIGN`, `C-REL-SLI-SLO-ERROR-BUDGETS` and `C-PERF-CAPACITY-COST-TRADEOFFS`.
- Overlap: vessel tracking (ingestion, downsampling, retention, time series) and `project:satellite-telemetry` share the ingestion shape; every scenario's monitoring section is the consuming side. No scenario covers cardinality.
- Prerequisites: time-series storage, Kafka ingestion, SLI and SLO definitions.
- Dimensions: G, D, H, plus I (alert design).
- Complexity: authoring medium; verification medium. A cardinality-explosion injection would need a new kind; the existing `resource-saturation` could be used as a stopgap. Some of the competency may be better served by lessons and the incident lab than by a scenario; check before committing.

### Large File Processing Platform: defer, low

- Covers object storage, queues, parallel processing: `C-MSG-RETRY-DLQ-POISON`, `C-MSG-BACKPRESSURE-LAG`, `C-INFRA-MANAGED-SERVICES-TRADEOFFS`.
- Overlap: high with `design-financial-reconciliation` (file ingestion, raw archive in object storage, checksums, supersession, parsing workers) and `design-vessel-tracking` (cold tier); `project:event-pipeline` covers a reliable pipeline.
- What is new: presigned and multipart upload, fan-out and fan-in over chunks, per-file poison handling. These could become follow-ups to reconciliation. Defer until object storage is shown to be a measured gap.
- Complexity: authoring medium; verification medium.

### Real-time Collaboration System: defer, low

- Covers conflict resolution (operational transformation or CRDTs), presence, ordering: `C-DIST-TIME-ORDERING-CLOCKS`, `C-NET-STREAMING-PROTOCOLS`.
- Overlap: partial with vessel tracking (live fan-out over WebSockets, late and out-of-order data). The remaining content is specialist.
- Recommendation: defer. Importance for the target backend roles is lower than the other candidates, and verification of correctness claims is hard.
- Complexity: authoring large; verification large.

### Data Migration Platform: extend existing, medium

- Missing: online backfill, verification and dual-run comparison as a platform, resumable large copies. `C-DB-SCHEMA-MIGRATION`, `C-MSG-CDC-SCHEMA-EVOLUTION`, `C-DEL-MIGRATION-ROLLOUT`.
- Overlap: high. `design-monolith-migration` has snapshot capacity (snapshot, catch-up, freeze drain steps), CDC, shadow comparison, cut-over and rollback; reconciliation provides comparison; the ledger has an injection on migrating a multi-terabyte append-only table.
- Recommendation: extend the monolith migration and the ledger injection; the larger gap is the migration column in the matrix (criterion 14), which is a theme across the basic scenarios, not a missing scenario.
- Prerequisites: CDC, outbox, schema evolution.
- Complexity: authoring small; verification medium.

### Multi-region Application: new, high

- Missing: `C-REL-DISASTER-RECOVERY-RESTORE`, `C-DB-REPLICATION-FAILOVER` (cross-region), `C-DIST-REPLICATION-QUORUMS`, `C-DIST-CONSISTENCY-AVAILABILITY`, and the multi-region constraints named in `C-DIST-DISTRIBUTED-WORKFLOW-RECOVERY`. Section 21 finds this mechanism touched only in passing.
- Overlap: follow-up in payment processing; East/West partition injection in the idempotency service; kv-store and edge variants of the URL shortener; the distributed-SQL variant of bank transfer. None sets RPO, RTO, region failover or data residency as the problem.
- Prerequisites: replication and failover, consistency against availability, idempotency, quorum basics.
- Dimensions: G (active-passive against active-active, with stated RPO and RTO), D (replication lag and failover time numbers), H, I (a decision record on the topology).
- Complexity: authoring large; verification large. Claims about cross-region database behaviour need documentation checks. Choose a non-financial domain to reduce the concentration, and expect a new injection kind for a region outage.

### Internal Developer Platform: defer as a design, low

- Covers `C-STAFF-PLATFORM-STRATEGY`, `C-STAFF-STANDARDS`, `C-STAFF-DEV-PRODUCTIVITY`, `C-INFRA-IAC-ENVIRONMENT-CONSISTENCY`, `C-INFRA-CICD-PIPELINE-DESIGN`.
- Overlap with designs: none directly; the idempotency service, notification platform and job scheduler are platform capabilities but only from the technical side.
- Why defer: what separates good from poor answers here is adoption, standards that change behaviour and the cost of mandating, which is organizational (dimension J, external) and not observable by a diagram-and-rubric design scenario. A written Staff case study fits the competencies better (intervention `add-staff-case-study`). Infrastructure automation is a separate technical gap and could justify a scenario later.
- Complexity: authoring medium; verification large (no objective check).

### Ferry Reservation System: extend existing, low

- Covers domain modelling and inventory correctness.
- Overlap: very high. `project:ferry-reservation` is a full implementation of the inventory problem, and `design-ticket-booking` is its system design counterpart with the same holds, double-booking and conditional-update mechanism. The project already links to the design as a transfer.
- Distinct content is small: multi-leg inventory, mixed capacity classes (vehicles and passengers) and overbooking policy. Add them as follow-ups to ticket booking. A separate design would be redundant.
- Complexity: authoring small; verification small.

### Satellite Ground Data System: defer, low

- Covers telemetry ingestion and reliability: `C-MSG-REPLAY-RECOVERY`, `C-DIST-TIME-ORDERING-CLOCKS`.
- Overlap: high with `design-vessel-tracking` (late and duplicate data from satellite feeds, event time, ingestion, cold tier) and `project:satellite-telemetry`.
- What would be new: contact-window bursts, store-and-forward, frame-level integrity and sequence counters. Follow-ups to vessel tracking can carry these. Defer; revisit only for the space-telemetry specialization.
- Complexity: authoring medium; verification medium.

### High-throughput Audit Platform: defer, low

- Covers append-only storage, retention and integrity: `C-SD-FINANCIAL-CORRECTNESS` (immutability), `C-SEC-PRIVACY-BY-DESIGN` (retention against erasure).
- Overlap: high. The ledger already has immutability, tamper evidence (a follow-up on chaining without a global hot spot) and WORM-style retention in reconciliation; the e-commerce scenario has the erasure-against-retention follow-up.
- What would be new: high-throughput write path to cheap storage, legal hold, queryability. These overlap with the observability candidate. Defer, and fold append-only questions into ledger follow-ups.
- Complexity: authoring medium; verification medium.

## 8. The 32-design target

The target of 32 is a planning figure. This audit supports fewer.

Counting verdicts: 6 candidates warrant a new scenario (multi-region, multi-tenant, IAM, observability, search, feature flags), 4 warrant extension of an existing one, and 6 should be deferred. Adding the six gives 22 designs, 10 short of 32. The other 10 would have to be invented, and the candidate list does not supply them without duplicating existing content: of the 10 candidates not recommended as new, 8 overlap an existing design or project heavily and 2 are specialist or organizational.

I recommend against filling the difference for three reasons.

1. Mechanism coverage is nearly closed by the six. After them, the section 21 mechanisms still without a design are developer platforms, collaborative systems and infrastructure automation. The first is better served by Staff case studies, the second is specialist, and the third has no candidate in the list.
2. The 12 basic scenarios lack the scenario-level layer that makes the 4 Studio scenarios effective for G and I (invariants, workflows, decisions, judgment). Enriching the basic scenarios gives more educational value per unit of authoring and verification effort than additional scenarios, and it fixes the shared weaknesses (criterion 14 migration, criterion 21 concept links) at the same time. A sensible order is the job scheduler (leases and fencing are essential Senior material), the payment processing, the idempotency service, and the rate limiter, which is also the thinnest.
3. Each new scenario costs a second-model review and it adds to the financial and messaging concentration unless its domain is chosen against it. Selection should prefer non-financial domains. Three of the six new scenarios (multi-region, multi-tenant, feature flags) can be set in a non-financial product.

Suggested order if resources are limited: enrich the job scheduler and the rate limiter; add multi-region; add multi-tenant; add IAM (with a security reviewer); then observability, search and feature flags. 22 to 24 designs would be a defensible interim target, to be revisited when competency gaps are measured again. If a 32 target is kept for planning, the remainder should be recorded as unassigned capacity, not as named scenarios.

## 9. Limitations

- Prose was read selectively (section 1). Quality ratings in the matrix for criteria 5, 6, 12 and 13 rely on the opening of each reference text and on rubric criteria; they are not claims that every statement was checked.
- Concept links and review status come from the inventory, which is generated.
- Ratings are the auditing model's judgment. A separate model reviewed the audit as a whole
  (`docs/PART6_2_REPORT.md`) and checked the design mappings and gaps it sampled, not every
  rating. No human has reviewed them.
- The candidate evaluations are about educational fit and authoring effort. Nothing was tested against the diagram model or the injection list beyond what is stated.

## 10. Gap register

The gaps found are recorded in `audit/competencies/gaps/designs.json`:

| Id | Summary | Priority | Status after Part 7A |
|---|---|---|---|
| `GAP-DESIGN-BASIC-NOT-ENRICHED` | 12 basic scenarios lack scenario-level invariants, workflows, decisions and judgment | High | Partly addressed |
| `GAP-DESIGN-MULTI-REGION` | No scenario with region failure, RPO and RTO | High | Addressed |
| `GAP-DESIGN-TENANT-ISOLATION` | Tenant isolation never the main problem | High | Addressed |
| `GAP-DESIGN-IDENTITY-TRUST` | No authentication or trust-boundary design | High | Addressed |
| `GAP-DESIGN-OBSERVABILITY-PLATFORM` | Observability only as a consumer | Medium | Deferred |
| `GAP-DESIGN-SEARCH-INDEXING` | No search or indexing design | Medium | Partly addressed |
| `GAP-DESIGN-ROLLOUT-CONFIG` | No configuration distribution or rollout-safety design | Medium | Deferred |
| `GAP-DESIGN-MIGRATION-THIN` | Migration considerations absent in 11 of 16 scenarios | Medium | Partly addressed |
| `GAP-DESIGN-LINKAGE` | 10 of 16 designs without concept links, no design-to-project links | Low | Addressed |
| `GAP-DESIGN-REVIEW-PROVENANCE` | 11 of 16 `reviewed/reasoning` | Low | Partly addressed |
| `GAP-DESIGN-STAFF-SCOPE` | Few staff-level criteria; org-level decisions unobservable | Low | Confirmed |

## 11. Part 7A update

Part 7A acted on sections 7 and 8. The catalogue went from 16 to 19 designs, below the interim target of 22 to 24 that section 8 recommended. Following its advice, more of the effort went into enriching existing scenarios than into adding new ones.

**Enriched with the Studio layer** (statements, invariants tied to mechanisms, workflows, decisions with rubrics, judgment criteria, structured reasoning on injections): job scheduler, rate limiter (with the API gateway as an extension variant), payment processing, idempotency service, and the order management workflow engine (saga orchestration and failed compensation). The monolith migration gained CDC, backfill, parallel run, reconciliation and cut-over. The ticket booking design gained ferry follow-ups and a note on how it differs from the `ferry-reservation` project.

**New scenarios, all non-financial and set in fictional organisations:**

| Design | Domain | Main problem | New injection kind |
|---|---|---|---|
| `design-multi-region-ferry-platform` | Maritime reservations | Recovery targets against cost, one writer at a time, failover, failback and reconciliation | `region-failure` |
| `design-multi-tenant-fleet-saas` | Logistics SaaS | Tenant isolation models, noisy neighbours, per-tenant restore and deletion | `cross-tenant-exposure` |
| `design-enterprise-identity-platform` | Enterprise identity | One issuer against managed and federated approaches, tokens and key rotation, a degraded mode | `signing-key-rotation` |

**Wave 2** (observability, search, feature flags) was not built. Observability is deferred to the planned 7E work, which would otherwise rework it. Search is partly covered by the storage-selection lesson and two questions (a search index as derived data, an Earth-observation catalogue). Feature flags remain the first candidate for a later part.

**Beyond scenarios.** Three lessons (architecture styles, storage selection, API evolution and deprecation) and open questions on estimation with stated assumptions, partitioning with several defensible answers, an integrated partner API, and operability, security and cost graded separately.

**Criterion 14 (migration).** The seven basic scenarios each gained one reviewed migration or rollout follow-up. Bank transfer and ticket booking still have none.

**Criterion 21 (concept links).** Every design is now assessed by at least two concepts, and `tests/unit/designLinkage.test.ts` enforces it. Links remain derived from concept assessments; designs have no `concepts` field.

**Review provenance.** Every design enriched, extended or added in Part 7A carries a fingerprinted second-model review. The seven basic scenarios keep their earlier reasoning-only reviews; only their new follow-ups were checked. No human has reviewed any of it.

The basic-scenario rows of the section 3 matrix were not re-rated; the ratings above are the Part 6.2 audit's. Per-gap evidence is in `audit/competencies/gaps/designs.json` (`status`, `delivered`, `statusNote`).
