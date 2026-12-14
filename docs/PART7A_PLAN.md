# Part 7A plan: advanced system design and architecture

- **Status:** built 2026-12-14; awaiting the owner's acceptance (see the report)
- **Starting point:** v3.6.0 (release commit `b027191`, closure `3394827`), `DATA_VERSION` 6
- **Brief:** the owner's Part 7A brief
- **Report:** when the part is finished, see [`PART7A_REPORT.md`](PART7A_REPORT.md)

Part 7A teaches the learner to put mechanisms the Academy already teaches together into systems they can defend. It does not redesign the Academy. The rules it works under:

- no change to persistence, data version, database, coach context or authorisation;
- no new project, visualizer, editor or grading engine;
- no change to how content loads.

No human has reviewed this plan. Judgments in it are the author's (Claude).

## 1. Inventory at the start

There are 16 design scenarios. Four carry the Studio layer (scenario statements, invariants, workflows, decisions and judgment criteria): `bank-transfer`, `event-driven-ecommerce`, `monolith-migration` and `ticket-booking`. The other twelve are basic.

Every design was read in full: the seven this part changes by the author, the other nine by a separate reading agent. Every capacity step was recomputed from its givens, and all 46 steps of the nine are correct. The table records the other nine.

| Design | Domain | Studio | Review | Migration or rollout exercise | Issues found |
| --- | --- | --- | --- | --- | --- |
| `bank-transfer` | financial | yes | second model, docs | no | The non-functional wording "never drops below the limit" does not match the Studio invariant (floor 0). |
| `double-entry-ledger` | financial | no | reasoning | yes (`amount-column-change`) | |
| `event-driven-ecommerce` | commerce | yes | second model, docs | yes (`breaking-schema`) | The givens state 7-day retention, but the replay step needs 90 days of events; the step does not say where they come from. |
| `financial-reconciliation` | financial | no | reasoning | partial (rule-version follow-up) | "17 GB/day raw" cannot be derived from the givens. |
| `fraud-detection` | payments-adjacent | no | reasoning | no (model canary only) | |
| `interest-accrual-engine` | financial | no | reasoning | yes (`calc-version-rollout`) | |
| `notification-platform` | general | no | reasoning | no | |
| `url-shortener` | general | no | reasoning | no | "Half a minute per instance" holds for one instance only; with 3 instances it is about 86 seconds. |
| `vessel-tracking` | maritime | no | reasoning | no | The deduplication key (receiver minute plus message second) is ambiguous near minute boundaries and for late satellite data. |

None of the nine links in its text to a project, lesson or incident. All nine have substantive operability, security and cost sections, with 3 to 6 criteria specific to the scenario.

The issues in the table are text fixes, applied in P7A.8 through a revision of the affected text. None of them changes a capacity answer key.

The **financial concentration** is the catalogue's main imbalance:

- financial: 8 of 16 (5 financial, 1 payments-adjacent, 2 in a financial setting);
- non-financial: 3 (`notification-platform`, `url-shortener`, `vessel-tracking`);
- other domains: the remaining 5 (scheduling, rate limiting, ordering, ticketing, commerce).

Every design added in this part is non-financial.

## 2. Gaps and reconciliation

The gaps whose phase is 7A, as of the start (`audit/competencies/gaps/`):

| Gap | Status at start | What 7A does |
| --- | --- | --- |
| `GAP-DESIGN-BASIC-NOT-ENRICHED` | confirmed, high | Studio layer for the job scheduler, rate limiter, payment processing, idempotency service and order management (5 of 12) |
| `GAP-DESIGN-MULTI-REGION` | confirmed, high | new design (maritime, multi-region) |
| `GAP-DESIGN-TENANT-ISOLATION` | confirmed, high | new design (logistics SaaS) |
| `GAP-DESIGN-IDENTITY-TRUST` | confirmed, high | new design (enterprise identity) with a security-focused review |
| `GAP-DESIGN-OBSERVABILITY-PLATFORM` | confirmed, medium | wave 2, conditional |
| `GAP-DESIGN-SEARCH-INDEXING` | confirmed, medium | wave 2, conditional |
| `GAP-DESIGN-ROLLOUT-CONFIG` | confirmed, medium | partly by the rate limiter's policy rollout; a feature flag design in wave 2 |
| `GAP-DESIGN-MIGRATION-THIN` | confirmed, medium | a migration or rollout exercise in every design that lacks one |
| `GAP-DESIGN-LINKAGE` | confirmed, low | concept assessments for every design, and a linkage test |
| `GAP-DESIGN-REVIEW-PROVENANCE` | confirmed, low | second-model reviews with fingerprints, executed reproductions, capacity recomputation test |
| `GAP-DESIGN-STAFF-SCOPE` | confirmed, low | staff-level criteria in the new decisions and judgment rubrics |
| `GAP-DIST-WORKFLOW-MULTIREGION` | confirmed, medium | lessons on sagas and on multi-region trade-offs |
| `GAP-DB-FAILOVER-PROMOTION` | partially addressed | the multi-region lesson and design complete it at design level |
| `GAP-SEC-TENANT-ISOLATION` | partially addressed | transfer questions and concept objectives; no new project |
| `GAP-SEC-OAUTH-OIDC-THIN` | addressed (7.0) | reused by the identity design; not reopened |
| `GAP-SD-STORAGE-BREADTH` | confirmed, medium | storage selection lesson |
| `GAP-SD-PARTITIONING-OPEN-DESIGN` | confirmed, medium | open partitioning design question |
| `GAP-SD-OPERABILITY-SECURITY-COST` | confirmed, medium | the 11 operability questions answered in every enriched and new design; an open question graded per aspect |
| `GAP-SD-ESTIMATION-ASSUMPTIONS` | confirmed, low | open estimation items that state their own assumptions |
| `GAP-NET-API-VERSIONING-DEPRECATION` | confirmed, medium | API evolution lesson |
| `GAP-NET-API-DESIGN-INTEGRATED` | confirmed, low | integrated API design case study |

Parts 7.0, 7D and 7B have since delivered:

- leases and fencing teaching;
- the failover lesson;
- the OAuth and OIDC lesson;
- signing-key rotation;
- the tenant isolation lesson.

7A reuses these rather than repeating them.

## 3. Prerequisites reused

| Need | Reused |
| --- | --- |
| Leases and fencing | the leases lesson, `exercise-py-lease-fencing`, `incident-lease-expiry-stale-writer` |
| Failover | `databases-failover-and-promotion`, `incident-stale-reads-after-failover`, PITR (RPO and RTO) |
| Tenant isolation | `security-tenant-isolation`, the `rest-api` tenant isolation stage |
| Identity | `security-oauth-and-oidc`, `security-signing-key-rotation`, `exercise-py-jwt-hs256-validation` |
| Partitioning | `distributed-hot-partitions`, the consistent hashing visualizer, `incident-kafka-hot-partition` |
| Migration | `databases-online-schema-migration`, `architecture-incremental-modernization`, `messaging-schema-evolution` |
| Capacity | `performance-capacity-and-headroom` |
| Implementation | the `rate-limiter`, `event-pipeline` and `ferry-reservation` projects |

The teaching holes found, with no lesson today:

- sagas and compensation;
- multi-region trade-offs;
- architectural styles;
- storage selection;
- API versioning and deprecation.

The lessons planned for them are in sections 5 and 6.

## 4. Decisions

1. **No revision bump when enriching.**
   - Enrichment only adds: a Studio block, injections, follow-ups, and capacity givens and steps appended at the end. Existing ids, capacity answers and the order of givens stay as they are.
   - Earlier attempts therefore keep counting toward mastery. A changed `rev` would drop them.
   - `tests/unit/designCompatibility.test.ts` enforces this against a fixture of every id as of v3.6.0. The fixture covers section and injection rubric criteria, capacity steps and their answers, the order of givens, checks, statements, decisions and judgment criteria.
   - A revision is bumped only if a review finds an existing answer key wrong. Any such bump is recorded in the report.
2. **Earlier self-assessment stays visible.**
   - Once a scenario has its own criteria, the results view shows those instead of the general ones.
   - Ticks a learner made earlier against the general judgment criteria or the general decision-record criteria stay stored as they were.
   - The results view lists them read-only under "Your earlier self-assessment" (`earlierSelfAssessment` in `src/domain/studio/decisions.ts`). This is a UI change only; nothing is migrated.
3. **Linkage stays derived.**
   - Designs get no new field. Links come from concept `assessments`, lessons, projects, paths and specializations.
   - A test requires every design to be assessed by at least two concepts, and design and project references to be reciprocal.
4. **New injection kinds only where a design needs one:**
   - `region-failure`;
   - `cross-tenant-exposure`;
   - `signing-key-rotation`;
   - `stale-configuration` (wave 2 only).

   Noisy neighbours reuse `resource-saturation`. Kinds are not persisted.
5. **Capacity is recomputed.** `tests/unit/designCapacity.test.ts` recomputes every step of every Studio design from its givens within 1%. A Studio design without formulas fails the test.
6. **Prices are fictional** and labelled as such. No provider price is quoted.
7. **New designs are non-financial,** in fictional organisations:
   - maritime reservations across regions;
   - a logistics and fleet SaaS;
   - an enterprise identity platform;
   - for wave 2: an observability platform, an Earth-observation catalogue and a feature flag platform.
8. **Ambiguity is taught on purpose.** Each enriched design states at least one requirement it deliberately leaves unresolved. These are assumption statements beginning "Unresolved:".
9. **The 11 operability questions of brief §14** are answered in each enriched and new design. The answers come in an "operational readiness" follow-up, alongside the operations, security and cost sections. No new section key is needed.

## 5. Scenario selection and packages

| Package | Content |
| --- | --- |
| P7A.0 | Coaching guide version 4 (deployment approved by the owner), this plan, baselines |
| P7A.1 | Studio layer for `design-job-scheduler` and `design-rate-limiter` (gateway extension, hierarchical and regional limits, policy rollout, what the project implements) |
| P7A.2 | Studio layer for `design-payment-processing` and `design-idempotency-service`; concurrency reproduction on PostgreSQL |
| P7A.3 | Lessons on sagas and on multi-region trade-offs; tenant isolation and identity transfer questions; extensions of order management (sagas), monolith migration (data migration) and ticket booking (ferry) |
| P7A.4 | `design-multi-region-ferry-platform` |
| P7A.5 | `design-multi-tenant-fleet-saas` |
| P7A.6 | `design-enterprise-identity-platform`, with an extra security-focused review |
| P7A.7 | Wave 2, at most three designs. Runs only if each gap is still confirmed and wave 1 has no open correctness or security findings. |
| P7A.8 | Lessons on architecture styles, storage selection and API evolution; open questions; a migration exercise for each remaining design; linkage, specializations, audit |
| P7A.9 | Consistency review across designs, full regression, performance comparison, report, release proposal |

At most 22 designs in total, and at most 6 new.

## 6. Deferred, with reasons

These are carried from `SYSTEM_DESIGN_COVERAGE.md` §7:

- **Distributed cache:** covered in part by the URL shortener and caching lessons; little added value.
- **Large file processing:** low priority, medium effort.
- **Real-time collaboration:** large effort, distant from the learner's goals.
- **Satellite ground data:** overlaps vessel tracking and the space telemetry material.
- **High-throughput audit platform:** overlaps reconciliation and the ledger.
- **Internal developer platform:** to Part 7C.

Also deferred: the ADR writing workspace (7C), and new projects and visualizers.

## 7. Verification

- Every package passes `npm run check`, which runs:
  - typecheck and lint;
  - all unit and integration tests, including capacity recomputation, design compatibility and linkage;
  - content validation;
  - the competency audit check;
  - the MCP catalogue bundle check;
  - the build.

  CI must be green.
- Each content package is reviewed by a separate model instance. The reviewer is given the files and primary sources, not the author's conclusions. Fixes are applied, and the items are fingerprinted with status `reviewed` by `second-model`. A second-model review is never described as human review or as `verified`.
- Mechanism reproductions are executed on local throwaway containers and recorded in `docs/verification/part7a/`, with versions and unedited output.
- Claims are labelled by kind: measured, derived, synthetic, illustrative, documented or unverified.
- Persistence: `DATA_VERSION` stays 6; the golden persistence tests are unchanged.
- Performance: the start-up measurement before and after (`docs/perf/part8_3-after-local.*` is the baseline, since content did not change between it and the start of 7A). Design chunks at the start: 846 KiB raw, 281 KiB gzip; all JavaScript 4,784 KiB gzip.
- Database, cloud and configured end-to-end tests run only against a local Supabase stack, never against production.

## 8. Owner checks that remain open

These are not part of 7A, and none is marked as passed without the owner's confirmation:

- Part 8.3: scenario X; adoption across devices in production.
- Part 8.1: B; G; step 8e (delayed mobile sync); the fresh-browser check.
