# Part 7A report: advanced system design and architecture

Date: 2026-12-14.

**Baseline.** v3.6.0: release commit `b027191`, closure `3394827`, `DATA_VERSION` 6. The plan is in `docs/PART7A_PLAN.md`.

**Scope as directed.** The owner's Part 7A brief, packages P7A.0 to P7A.9. Parts 7C and 7E were not started. No tag or release was created.

No human has reviewed this part. Every review below was done by a second model, and none is described as human or expert review.

## Summary

- **Designs.** The catalogue grew from 16 to 19 scenarios, within the brief's limits of 22 in total and 6 new. The three new scenarios are all non-financial and set in fictional organisations:
  - maritime reservations across two regions;
  - a logistics fleet SaaS;
  - an enterprise identity platform.
- **Enrichment before addition.** Five basic scenarios gained the full Studio layer:
  - job scheduler;
  - rate limiter;
  - payment processing;
  - idempotency service;
  - order management.

  Two Studio scenarios were extended: the monolith migration (data migration) and ticket booking (ferry follow-ups). With these, 12 of 19 scenarios carry the Studio layer, against 4 of 16 at the start.
- **Teaching beyond scenarios.**
  - **Five lessons:**
    - sagas and workflow recovery;
    - multi-region trade-offs;
    - architecture styles;
    - storage selection;
    - API evolution and deprecation.
  - **Seventeen questions,** eleven of them open with rubrics.
  - **Three registry concepts:**
    - `sagas-and-compensation`;
    - `multi-region-trade-offs`;
    - `storage-selection`.
  - **New objectives** on existing concepts:
    - `aa-tenant-operations`;
    - `ac-deprecation`;
    - `arch-style-selection`;
    - `ch-estimate`.
- **Linkage.** Every design is now assessed by at least two concepts, and a unit test enforces it. Specializations place the new lessons and designs, with their prerequisites.
- **Wave 2 was not built.**
  - Observability is deferred to the planned 7E.
  - Search is partly covered by the storage lesson and two questions.
  - Feature flags is the first candidate for a later part.
- **Learner data.** `DATA_VERSION` stays 6, and no persistence, database, coach-context or authorisation code changed.
  - Earlier design attempts keep counting, with one deliberate exception: `design-payment-processing` moved to `rev` 2 because one of its existing rubric criteria was wrong (see "Learner impact").
- **Coaching guide v4.** It was verified locally and pushed (`cbe3fbf`) but is **not yet deployed**: production `get_coaching_guide` still reports `guideVersion: 3`. Deployment is the owner's step.

## Commits

| Commit | Package |
| --- | --- |
| `cbe3fbf` | P7A.0: coaching guide version 4 (study-plan proposals), plan |
| `6c72fcf` | P7A.1-2: Studio layer for the job scheduler, rate limiter, payment processing and idempotency service; capacity recomputation and compatibility tests; earlier self-assessment shown read-only |
| `8b89b0a` | Smoke test counts enriched designs from the sources |
| `5f7d364` | P7A.3-6: saga and multi-region lessons, order management, monolith migration and ticket booking extensions, three new designs, three injection kinds |
| `1ef9d59` | P7A.8: styles, storage and API evolution lessons, open design questions, design linkage, specializations |
| `5782819` | P7A.8-9: cross-design consistency fixes, audit mappings and gap status, start-up measurement |
| this commit | P7A.9: this report and documentation |

## Delivered, by package

| Package | Delivered |
| --- | --- |
| P7A.0 | Guide v4 (`GUIDE_VERSION` 4, "Study-plan proposals", word limit 1,600), verified on the local stack; plan; baseline |
| P7A.1 | `design-job-scheduler` and `design-rate-limiter` with the Studio layer. The rate limiter takes the API gateway as an extension variant and says what the `rate-limiter` project implements and leaves out. Token-bucket atomicity reproduced on Redis 8.2.3 (`docs/verification/part7a/rate-limiter-atomicity.md`). |
| P7A.2 | `design-payment-processing` and `design-idempotency-service` with the Studio layer. Concurrent idempotency claims reproduced on PostgreSQL 17 (`docs/verification/part7a/idempotency-claim.md`). |
| P7A.3 | Lessons `distributed-sagas-and-workflow-recovery` and `distributed-multi-region-trade-offs`. `design-order-management` with the Studio layer and saga variants. The monolith migration gains CDC, backfill, parallel run, reconciliation and cut-over. Ticket booking gains ferry follow-ups. Questions `distsys-txmsg-009`, `-010`, `distsys-scaling-008`, `-009` and `security-identity-020`. |
| P7A.4 | `design-multi-region-ferry-platform` (new kind `region-failure`) |
| P7A.5 | `design-multi-tenant-fleet-saas` (new kind `cross-tenant-exposure`) |
| P7A.6 | `design-enterprise-identity-platform` (new kind `signing-key-rotation`), with an additional security-focused review |
| P7A.7 | Wave 2 decision: none built (below) |
| P7A.8 | Lessons `architecture-styles-and-trade-offs`, `system-design-storage-selection` and `web-api-evolution-and-deprecation`. Questions `arch-styles-014` to `016`, `sysdesign-modeling-012` to `014`, `networking-api-009` to `011`, `sysdesign-estimation-017`, `sysdesign-scaling-012` and `-013`. Concept links for every design, specializations, and a migration or rollout follow-up in each of the seven remaining basic designs. Fixes to the basic designs from the start-of-part reading (`PART7A_PLAN.md` §1). Audit. |
| P7A.9 | Cross-design consistency review and fixes, full regression, start-up comparison, this report |

## Content counts

| | Start (`3394827`) | Now |
| --- | --- | --- |
| Design scenarios | 16 | 19 |
| With the Studio layer | 4 | 12 |
| Questions | 859 | 876 |
| Lesson files | 70 | 75 |
| Items (questions, designs, incidents) | 891 | 911 |
| Injection kinds | 19 | 22 |

The catalogue is less concentrated in finance than at the start: 8 of 19 designs are financial or payments-adjacent, against 8 of 16. All three additions are non-financial.

## Wave 2 (P7A.7)

The brief made wave 2 conditional on each gap still being confirmed and adding distinct value. None was built.

| Candidate | Decision | Evidence |
| --- | --- | --- |
| Observability platform | Deferred | The gap is still confirmed. Designing the telemetry pipeline (sampling, cardinality, retention) overlaps the planned Part 7E, and a scenario built now would be reworked there. |
| Earth-observation catalogue | Partly covered without a scenario | The storage-selection lesson teaches a search index as derived data, fed without dual writes and rebuilt behind an alias. `sysdesign-modeling-013` designs storage for an Earth-observation catalogue. Still missing: an indexing pipeline at scale (relevance, freshness targets, backfill under load). |
| Feature flag platform | Deferred | The gap is still confirmed. Partial coverage: the rate limiter's rule-rollout injection and the migration follow-ups that use flags. It is the first candidate for a later part. |

The audit records each decision in the gap's `statusNote`.

## Learner impact

- **Kept.** Existing ids, capacity answers and the order of capacity givens are unchanged in every design. `tests/unit/designCompatibility.test.ts` checks this against a fixture of every id as of v3.6.0, and given labels are frozen too.
- **Earlier self-assessment.** Once a design gains the Studio layer, the results view shows its own judgment and decision criteria. Ticks made earlier against the general criteria stay stored and are listed read-only under "Your earlier self-assessment". Nothing was migrated.
- **One revision bump.** `design-payment-processing` moved to `rev` 2.
  - **Why:** its existing rubric criterion `no-double` rewarded stating "no double charge" as an absolute invariant, which the design's own reference rejects. Payment providers deduplicate only on a key, so the reference prevents duplicates where the provider deduplicates and otherwise detects and corrects them.
  - **Effect:** under the content-version rules, older attempts on this design stop counting toward mastery and the "revised" note appears.
  - **Visibility:** the test names this revision explicitly (`REVISED` in the compatibility test).
  - **No other bumps.** No other design, question or answer key changed revision.

## Review

Each package was reviewed by a fresh model instance. Each reviewer was given the files and the primary sources, not the author's conclusions. Fixes were applied and re-checked, and items were recorded as `reviewed` by `second-model` with a fingerprint and a limitations note.

- **Designs.**
  - New and enriched designs had two or three rounds each.
  - The identity design also had a security-focused round against RFC 9068, 8628, 9700, 8693, 8725, 7523, 9449, OIDC Core and OIDC Back-Channel Logout. Some of these were fetched and some came from model knowledge; its limitations note says which.
- **Lessons and questions.** Two rounds each. Arithmetic was recomputed, and API claims were checked against RFC 9110, 9457, 6585, 9745, 8594 and the Idempotency-Key draft.
- **Specializations.** Two rounds. Placement, order, prerequisites and the "why" texts were checked.
- **Cross-design consistency (P7A.9).** One reviewer, using five sub-readers, read ten designs and the two lessons they lean on.
  - **Found:** 13 major and 30 minor contradictions. Examples:
    - a lease checked before the transaction began;
    - a lock token said to stop a repeated external call;
    - a saga pivot misclassified, and a saga compensating on a timeout without first voiding by key;
    - idempotency keys unique globally instead of per caller;
    - rollback after a data cut-over both allowed and forbidden;
    - failover enabling writes before the safety margin was set.
  - **Fixed** in the ten designs and verified by the same reviewer; one optional wording point in the saga lesson was left (backlog).
- **Not re-reviewed.** The seven basic designs (`double-entry-ledger`, `financial-reconciliation`, `fraud-detection`, `interest-accrual-engine`, `notification-platform`, `url-shortener`, `vessel-tracking`) keep their earlier reasoning-only review records with no fingerprint. Only their Part 7A follow-ups and fixes were checked by a second model.

## Audit

`audit/competencies/mappings/p7a.json` adds 37 mappings for the Part 7A resources. Coverage states changed for:

- `C-SEC-AUTHZ-TENANT-ISOLATION` (F and H assessed);
- `C-REL-DISASTER-RECOVERY-RESTORE` (F and H assessed);
- `C-SD-STORAGE-CHOICES` (B taught).

`npm run audit:competencies` reports 0 errors.

### Gap dispositions

| Gap | Status now |
| --- | --- |
| `GAP-DESIGN-MULTI-REGION` | addressed |
| `GAP-DESIGN-TENANT-ISOLATION` | addressed |
| `GAP-DESIGN-IDENTITY-TRUST` | addressed |
| `GAP-DESIGN-LINKAGE` | addressed |
| `GAP-DIST-WORKFLOW-MULTIREGION` | addressed |
| `GAP-NET-API-VERSIONING-DEPRECATION` | addressed |
| `GAP-NET-API-DESIGN-INTEGRATED` | addressed |
| `GAP-SD-STORAGE-BREADTH` | addressed |
| `GAP-SD-PARTITIONING-OPEN-DESIGN` | addressed |
| `GAP-SD-ESTIMATION-ASSUMPTIONS` | addressed |
| `GAP-DESIGN-BASIC-NOT-ENRICHED` | partially addressed: 7 basic designs remain |
| `GAP-DESIGN-MIGRATION-THIN` | partially addressed: bank transfer and ticket booking still have no migration content |
| `GAP-DESIGN-REVIEW-PROVENANCE` | partially addressed: 7 basic designs keep reasoning-only records |
| `GAP-DESIGN-SEARCH-INDEXING` | partially addressed: no indexing-pipeline scenario |
| `GAP-SD-OPERABILITY-SECURITY-COST` | partially addressed: assessed, but no dedicated explanation or worked example |
| `GAP-SEC-TENANT-ISOLATION` | partially addressed (unchanged status): no cross-tenant test exercise |
| `GAP-DB-FAILOVER-PROMOTION` | partially addressed (unchanged status): design level added, implementation exercise still missing |
| `GAP-DESIGN-OBSERVABILITY-PLATFORM` | deferred (7E) |
| `GAP-DESIGN-ROLLOUT-CONFIG` | deferred |
| `GAP-ARCH-HEXAGONAL-STRUCTURING` | deferred (unchanged): compared in the styles lesson, never constructed |
| `GAP-ARCH-ADR-WRITING` | confirmed (unchanged): reasoning graded, no ADR written; 7C |
| `GAP-DESIGN-STAFF-SCOPE` | confirmed (unchanged) |

Each gap's `statusNote` says what Part 7A delivered and what remains. `docs/SYSTEM_DESIGN_COVERAGE.md` §11 summarises the design side.

## Deviations from the plan

- **Storage selection** sits in the existing `system-design/data-api-modeling` subtopic. No new curriculum subtopic or primer was added, which avoided a curriculum-structure change for one lesson.
- **Paths.** No new path was added. The sequences the plan had in mind (replication to regional recovery, sagas after the outbox) are placed in specializations, where the prerequisites already sit.
- **The database-engineering specialization** lists the storage-selection lesson but not the `storage-selection` concept. The concept belongs to the system-design module, outside that track's goal, so the daily plan would not schedule it there.
- **Wave 2** was not built (above).
- **The ADR rubric** stays within the existing schema. Studio decisions carry reversibility, validation and reconsideration triggers, and no ADR writing workspace was built (7C).

## Checks

The final local runs were on `5782819`.

| Check | Result |
| --- | --- |
| `npm run check` (typecheck, lint, unit and integration tests, validation, audit check, MCP bundle check, build) | pass: 123 test files, 2,146 tests |
| `npm run content:validate` | 0 errors, 0 warnings |
| `npm run content:report -- --check` | pass (911 items) |
| `npm run audit:competencies -- --check` | 0 errors |
| `npm run content:exercises` | 18 SQL and 24 Python exercises, 0 failures |
| `npm run content:snippets -- --no-skip` | 83 passed, 0 failed, 0 skipped |
| `npm run content:projects` | 6 projects, 0 problems |
| `npx playwright test --project=chromium` | 111 passed, 13 skipped (the skips need a configured cloud build or another browser) |
| `npx supabase test db` (pgTAP, local stack) | 206 of 206 |
| `npm run test:cloud` (local stack) | 63 passed, 1 skipped by design (the 503 case needs an unconfigured serve, and is unit-tested) |
| Configured e2e (`sync`, `coach`, `consent`, `security`, `isolation`) against the local stack | 28 passed, 1 skipped by design (needs an unconfigured build) |
| CI | `5f7d364` (after a rerun, below), `1ef9d59` and `5782819`: check, cloud, projects and deploy succeeded (runs 49268069025, 49273943996, 49279649148); this commit's run is recorded in the closing message |

Database, cloud and configured end-to-end tests ran only against the local Supabase stack, never against production.

### Intermittent failures seen, not fixed

- **CI cloud job, `EADDRINUSE 0.0.0.0:54390`** (run 49268069025 for `5f7d364`). The cloud tests' fixture server uses the fixed port 54390 (`tests/cloud/mcpServe.ts`), which lies inside the Linux ephemeral port range, so another socket can hold it. A rerun of the failed job passed. This flake predates Part 7A and is in the backlog.
- **Playwright, `verification.spec.ts:34` heading timeout** (one full local run before the release commit `3dba41a`). It passed three times when rerun; the same class of first-render timeout as the next entry. Nothing was changed.
- **Playwright, page heading not visible within 5 s** (two tests, one full run for `1ef9d59`: the Incident Lab smoke test and the 320 px reflow test for `/concepts/deadlock`). Both passed when rerun alone, and the next two full runs passed. Under parallel load the first render of a page that waits for the full content load can exceed the 5 s expectation. No timeout or assertion was changed; the flake is in the backlog.

## Performance

`npm run perf:startup`, 5 runs per scenario, Edge 159, measured one after the other on the same machine on local production builds of `3394827` (before) and `1ef9d59` (after). The record is in `docs/perf/part7a-local.md`.

| Metric (median) | Before | After |
| --- | --- | --- |
| Dashboard usable, desktop cold (ms) | 586 | 569 |
| Dashboard usable, slow mobile (ms) | 6,706 | 6,662 |
| Compressed JS before usable (KiB) | 606 | 612 |
| Requests before usable | 103 | 103 |
| JS transferred by the time all content is loaded (KiB) | 3,493 | 3,624 |
| Then open a question, slow mobile (ms) | 17,351 | 18,299 |
| Launch to first useful activity, slow mobile (ms) | 25,941 | 26,938 |

- **Start-up is unchanged** within noise, and JavaScript before usable grew by 6 KiB.
- **The known full-content cost grew.** On a slow phone, an item opened in the first seconds waits about 1 s longer (+5%) for the background content load, because the new designs and lessons add about 131 KiB of compressed JavaScript to it.
- **Loading per module** would remove this. The loader was not rewritten, as the brief directed (backlog).
- **Limits.** One machine; throttling is emulated.

## Coaching guide v4 and production

- **Local.** Guide v4 passed `test:cloud` and the configured coach, consent and security e2e on the local stack. The cloud test checks that the served function reports this checkout's guide version.
- **Deploy diff.** `git log a1d1267..HEAD -- supabase` contains only the guide change, so the deploy ships nothing else. No other change in Part 7A touches `supabase/`, and `mcp:shared --check` stays clean, so new content needs no function redeploy.
- **Deployed and verified (2026-12-14).** The owner deployed with `npx supabase functions deploy academy-mcp --no-verify-jwt`. Afterwards `get_coaching_guide` reported `guideVersion: 4`, an unauthenticated POST still returned 401, and `get_learner_context` still answered for the owner through the connected client.
- **Nothing else in production changed.** No database, OAuth, RLS, function or configuration change was made.

## Unresolved limitations

- **No human review.** Second-model review is not expert verification, and each item's limitations note says what its review did not cover.
- **Seven basic designs** remain without the Studio layer and keep reasoning-only review records.
- **Bank transfer and ticket booking** have no migration content.
- **Design and incident work is self-assessed.** The app cannot check a design, and capacity answers are the only auto-checked part.
- **Saga lesson wording.** The lesson says "capture at shipment is the pivot", while order management now says "dispatch of a shipment with its capture". The two are compatible; aligning the wording is in the backlog.
- **The full-content load** grows with each part (above).
- **Two intermittent test failures** are recorded, not fixed (above).

## Owner checks that remain open

None of these is marked as passed:

- Part 8.3: scenario X; adoption across devices in production.
- Part 8.1: B (consent page content), G (revocation), step 8e (delayed mobile sync), the fresh-browser check.

## Release

The owner accepted Part 7A and approved `v3.7.0` on 2026-12-14.

- **Release commit** `3dba41a` (`Release 3.7.0`): only `package.json`, `package-lock.json` and `src/app/version.ts`. CI run 49312236651: check, projects, cloud and deploy succeeded.
- **Tag** `v3.7.0`, annotated, at `3dba41a`. Tag run: 49320586482 (check, projects and cloud succeeded).
- **GitHub release** `v3.7.0`: https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.7.0.
- **Live site.** After the main deploy, the site's `coach/version.json` reports `appVersion` 3.7.0, the same constant the Settings page shows (checked 2026-12-14).
- **Payment-processing revision.** `design-payment-processing` is at revision 2. Earlier attempts remain in the learner's history but no longer contribute to current mastery for that revised design. No other historical evidence was revised.
- **Next.** Part 7E (cloud, DevOps and platform engineering), then Part 7C, then Part 9.
