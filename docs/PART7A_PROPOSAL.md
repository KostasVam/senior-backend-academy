# Part 7A proposal: Advanced System Design

**Status: proposal only.** Nothing here is implemented. Part 7A starts only after the owner has
reviewed the Part 6.2 audit and approved a separate implementation specification.

Evidence: `docs/SYSTEM_DESIGN_COVERAGE.md` (all 16 designs, the 16 candidates), the gap register
`docs/COMPETENCY_GAPS.md`, and `audit/competencies/`. Gap ids below are stable and shared with
the other proposals.

## Why

The 16 designs share one schema, but only 4 (`design-bank-transfer`,
`design-event-driven-ecommerce`, `design-monolith-migration`, `design-ticket-booking`) have the
Studio layer: invariants, workflows, decisions with rubrics and a judgment rubric. That layer is
what makes design judgment (dimension G) and written reasoning (dimension I) practicable. Eight of
16 designs are financial, and idempotency and Kafka appear in 15 of 16. Multi-region, tenant
isolation and identity are never the main problem of any design.

## Recommendation in one paragraph

Enrich before adding. First bring the Studio layer to four of the twelve basic designs, then add
three new designs (multi-region, multi-tenant, identity), each after the concept work it depends
on, then consider three more (observability, search, feature flags). Extend existing designs
instead of creating the candidates that overlap them. The audit supports **up to 22 designs** (16
plus the six new ones) as an interim target, not 32. Any further design needs a gap that the
next audit finds.

## Work, in order

### 1. Enrich existing designs (`GAP-DESIGN-BASIC-NOT-ENRICHED`, high)

Add the Studio layer to four of the twelve basic designs first, in this order. The other eight
follow only if the first four show the layer is worth its cost:

1. `design-job-scheduler`, which carries leases and fencing.
2. `design-rate-limiter`, the thinnest basic design. The API-gateway candidate becomes an extension
   of it.
3. `design-payment-processing`.
4. `design-idempotency-service`.

While doing so:

- Add migration and rollout considerations to the follow-ups and injections of each design
  touched (`GAP-DESIGN-MIGRATION-THIN`). This depends on the migration concept of
  `GAP-DB-MIGRATION-PRACTICE` (Part 7B).
- Add concept links and links back to the related projects (`GAP-DESIGN-LINKAGE`).
- Have each enriched design reviewed against fetched sources rather than reasoning alone
  (`GAP-DESIGN-REVIEW-PROVENANCE`).

Extensions in place of new designs:

- The workflow-engine candidate extends `design-order-management`.
- The data-migration candidate extends `design-monolith-migration`.
- The ferry-reservation candidate adds follow-ups to `design-ticket-booking`.

### 2. Prerequisite teaching (before the new designs)

| Gap                             | What to add                                                                                                                   | Needed by                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `GAP-DB-FAILOVER-PROMOTION`     | Promotion, fencing of the old primary and split brain for a relational database, in the databases concepts; one open question | Multi-region design; the replication incident of Part 7B |
| `GAP-DIST-WORKFLOW-MULTIREGION` | Worked saga recovery states; multi-region trade-offs (active-passive and active-active, RPO and RTO)                          | Multi-region design                                      |
| `GAP-SEC-TENANT-ISOLATION`      | Tenant isolation and structural access control: concept extension, primer and a written exercise                              | Multi-tenant design                                      |
| `GAP-SEC-OAUTH-OIDC-THIN`       | OAuth 2.0 and OIDC concept and lesson (authorization code with PKCE, token types, validation)                                 | Identity design                                          |

The identity design also depends on `GAP-SEC-KEY-ROTATION-NOT-TAUGHT`, which is scheduled in
Part 7B. If 7A goes first, that teaching moves here.

The tenant-isolation strand spans three gaps, in this order:

1. Teaching: `GAP-SEC-TENANT-ISOLATION` (here).
2. The design: `GAP-DESIGN-TENANT-ISOLATION` (here).
3. The executable `rest-api` stage, within `GAP-SEC-NO-EXECUTABLE-PRACTICE` (Part 7D), which
   depends on the teaching.

Cross-phase dependencies are listed in `docs/PART6_2_REPORT.md` (recommended order). Three
prerequisites belong to other phases: migration teaching (7B), key rotation (7B) and tracing in a
project (7D). They should be done before the 7A items that need them, whichever phase is
scheduled first.

### 3. New designs

| Design                                  | Gap                                 | Priority      | Notes                                                                                                        |
| --------------------------------------- | ----------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------ |
| Multi-region application                | `GAP-DESIGN-MULTI-REGION`           | High          | Non-financial domain. Region failure as a new injection kind (a code change to the closed list of 19 kinds). |
| Multi-tenant SaaS platform              | `GAP-DESIGN-TENANT-ISOLATION`       | High          | Noisy neighbours, quotas, per-tenant data isolation.                                                         |
| Identity and access management          | `GAP-DESIGN-IDENTITY-TRUST`         | High          | Needs a security-focused review.                                                                             |
| Observability platform                  | `GAP-DESIGN-OBSERVABILITY-PLATFORM` | Medium        | Cardinality and sampling. Depends on `GAP-PROJECT-TRACING-LOGGING` (Part 7D).                                |
| Search and indexing                     | `GAP-DESIGN-SEARCH-INDEXING`        | Medium        | Also partly closes `GAP-SD-STORAGE-BREADTH`.                                                                 |
| Feature flags and configuration rollout | `GAP-DESIGN-ROLLOUT-CONFIG`         | Medium to low | Small; configuration distribution and rollout safety.                                                        |

Deferred, with reasons in `docs/SYSTEM_DESIGN_COVERAGE.md` section 7:

- Distributed cache.
- Large file processing.
- Real-time collaboration.
- Satellite ground data.
- Audit platform.
- Internal developer platform, which is better served as a Part 7C case study
  (`GAP-DESIGN-STAFF-SCOPE`).

### 4. Design reasoning outside the scenarios

These are smaller items, mostly open questions and worked examples:

| Gap                                  | Item                                                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `GAP-SD-PARTITIONING-OPEN-DESIGN`    | An open question asking for a partitioning scheme with rebalancing and hot keys                                    |
| `GAP-SD-OPERABILITY-SECURITY-COST`   | A review rubric section for operability, security and cost, applied to every enriched design, plus a short concept |
| `GAP-SD-STORAGE-BREADTH`             | Primer and transfer questions for document, search, object and time-series stores                                  |
| `GAP-SD-ESTIMATION-ASSUMPTIONS`      | Estimation items where the learner states the assumptions                                                          |
| `GAP-NET-API-VERSIONING-DEPRECATION` | A worked example and an open question on versioning and deprecation                                                |
| `GAP-NET-API-DESIGN-INTEGRATED`      | One written API design exercise combining resources, errors, pagination and retries                                |

## Objectives

After Part 7A, a learner can:

- Design for regional failure with explicit RPO and RTO.
- Contain tenants from one another.
- Reason about identity and trust boundaries.
- Practise design judgment with invariants and decisions on up to 14 designs instead of four:
  the four existing Studio designs, four enriched designs and up to six new ones.

## Acceptance criteria

1. Every gap listed above is either closed, with its acceptance text in the register met, or
   explicitly re-scoped by the owner.
2. Each enriched or new design:
   - has scenario-level invariants, workflows, at least three decisions with rubrics and a
     judgment rubric;
   - links to the concepts it uses;
   - links to the project stages that implement its mechanisms, where they exist.
3. At least three of the new designs are set in a non-financial domain.
4. `npm run check` and `content:validate` pass, and `npm run audit:competencies` is re-run with
   updated mappings.

## Verification

- Every new or changed claim gets a review recorded on the item: second-model review against
  fetched sources, as in Part 5.
- Capacity numbers are recomputed by the existing capacity checks.
- The identity design needs a reviewer with security focus. The register records this as a
  limitation, not as a human review that has happened.

## Out of scope

- Turning the Studio into a different product.
- New interaction kinds beyond what a design needs.
- Reaching 32 by count.

## Delivered in Part 7.0

The prerequisites below were delivered in Part 7.0 (`docs/PART7_0_REPORT.md`) and reviewed by separate models. Gap status is recorded in the audit (`audit/competencies/gaps`). This proposal builds on them and does not repeat them.

| Gap                               | Status after 7.0    | Delivered                                                                                                                     | Left for this phase                                              |
| --------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `GAP-DB-FAILOVER-PROMOTION`       | partially addressed | lesson `databases-failover-and-promotion`; `databases-ops-010` to `012`; reproduction on PostgreSQL 17.2                      | promotion and fencing as design decisions in the planned designs |
| `GAP-SEC-TENANT-ISOLATION`        | partially addressed | lesson `security-tenant-isolation`; `security-identity-013`, `-015`, `-017`; RLS reproduction                                 | tenant isolation as a design (after the 7D executable stage)     |
| `GAP-SEC-OAUTH-OIDC-THIN`         | addressed           | lesson `security-oauth-and-oidc`; concept `oauth-and-openid-connect`; `security-identity-010`, `-011`, `-016`, `-018`, `-019` | identity-provider design only                                    |
| `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` | addressed           | lesson `security-signing-key-rotation`; `security-identity-012`, `-014`                                                       | none                                                             |
