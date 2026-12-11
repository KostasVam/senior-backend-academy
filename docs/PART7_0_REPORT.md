# Part 7.0 report: audit closure and shared prerequisites

Date: 2026-12-11.
Baseline: `7f0c5a9`, the Part 6.2 closure. The plan is in `docs/PART7_0_PLAN.md`; the dependencies are in `docs/PART7_DEPENDENCIES.md`.
Scope as authorized: Part 7.0, then Part 7D. Parts 7B, 7A and 7C were not started.

## Summary

- **Audit closure (P7.0.1).**
  - Every resource the Part 6.2 audit had not inspected was read.
  - The 60 mechanically assigned mappings were reclassified.
  - An independent review re-checked the final Part 6.2 corrections and found four wrong.
  - All 26 competencies that Part 7.0 and 7D depend on are now `inspected`.
  - No competency was merged or retired; boundaries were written instead.
  - Details: `audit/competencies/reconciliation-7-0.md`.
- **Eight teaching strands.**
  - Seven lessons, four registry concepts, eighteen questions and one project-stage extension.
  - Each strand was checked by separate model reviewers against fetched primary sources, then corrected and re-checked.
  - Real-system claims were executed locally and recorded in `docs/verification/part7/`.
- **Gaps.**
  - Of the eight gaps homed in 7.0, five are addressed.
  - Three are partially addressed. What remains in each is the practice planned for 7D, or transfer.
- **Not done.** Nothing in 7.0 adds executable learner practice beyond the `event-pipeline` stage; that is Part 7D's scope. No human expert reviewed anything.

## Delivered content

| Strand                                                                 | Lesson                                                       | Concept                                                                                         | New questions                                                                                       | Reused as evidence                                                                                                            | Real-system record                                                                                                                                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Online schema migration (expand and contract has its single home here) | `databases-online-schema-migration`                          | `online-schema-migration` (new)                                                                 | `databases-migrations-008` (open, reads real lock output), `-009` (open, transfer to a foreign key) | `databases-migrations-001` to `007`, `databases-code-040`                                                                     | `migration-lock-queue.md`: a queued `ALTER TABLE` blocks later readers behind an open transaction; `lock_timeout` cancels it and readers proceed (PostgreSQL 17.2)              |
| Failover and promotion                                                 | `databases-failover-and-promotion`                           | `replication`: new objectives `rep-failover`, `rep-fencing`                                     | `databases-ops-010` (open), `-011` (numeric), `-012` (single, reads a log across a failover)        | `kafka-replication-002` (now evidence for fencing, after review)                                                              | `failover-and-fk.md`: asynchronous promotion lost an acknowledged commit, split brain gave diverging rows, timelines 1 and 2 (PostgreSQL 17.2); foreign-key lock modes observed |
| OAuth 2.0 and OpenID Connect                                           | `security-oauth-and-oidc`                                    | `oauth-and-openid-connect` (new)                                                                | `security-identity-010`, `-011` (open), `-016` (single), `-018`, `-019` (matching)                  | `security-identity-001`, `-002`, `-003`, `-007`                                                                               | none (teaching only)                                                                                                                                                            |
| Signing-key rotation                                                   | `security-signing-key-rotation`                              | `secrets-management`: `sm-credential-rotation`, `sm-signing-rotation`, `sm-unknown-kid`         | `security-identity-012`, `-014` (open)                                                              | `security-crypto-003` (transfer)                                                                                              | none                                                                                                                                                                            |
| Tenant isolation (7.0 teaching, then 7D executable, then 7A design)    | `security-tenant-isolation`                                  | `authentication-and-authorization`: `aa-tenant-leaks`, `aa-tenant-controls`, `aa-tenant-models` | `security-identity-013`, `-015` (open), `-017` (multi)                                              | `design-job-scheduler` (per-tenant limits)                                                                                    | `tenant-rls.md`: owner bypass until `FORCE`, `SET` vs `SET LOCAL` on a reused session, `WITH CHECK`, unique-constraint channel, empty tenant after `RESET` (PostgreSQL 17.2)    |
| CPU profiling                                                          | `performance-cpu-profiling`                                  | `cpu-profiling` (new)                                                                           | `java-gc-015` (single, reads a real profile), `-016` (open, off-CPU transfer), `-017` (multi)       | none                                                                                                                          | `cpu-profiling.md`: JFR recording of a synthetic workload, one change, re-measured (JDK 21.0.5)                                                                                 |
| Incremental modernization                                              | `architecture-incremental-modernization`                     | `incremental-modernization` (new)                                                               | none                                                                                                | `arch-styles-002`, `-004`, `-005`, `-007`, `-009`, `arch-boundaries-010`, `patterns-applied-005`, `design-monolith-migration` | none; the worked example is illustrative                                                                                                                                        |
| Tracing and logging                                                    | `event-pipeline` stage `operate`, spec rev 2, template 1.1.0 | —                                                                                               | —                                                                                                   | —                                                                                                                             | the project verification run (see below)                                                                                                                                        |

The key rules from the specification are honoured:

- The key-rotation lesson teaches a bounded refetch on an unknown `kid` and never acceptance. The security reviewer checked every distractor, incorrect approach and model answer for this.
- The tracing stage is described as correlation and trace-context propagation, not as distributed tracing.

## Content counts

|                                            | Before (`7f0c5a9`) | After |
| ------------------------------------------ | ------------------ | ----- |
| Questions                                  | 795                | 813   |
| Open questions                             | 117                | 127   |
| Lessons                                    | 43                 | 50    |
| Registry concepts                          | 175                | 179   |
| Items against the curriculum target of 640 | 821                | 839   |

## The `event-pipeline` operate stage

The specification is now revision 2, and the starter and reference templates are version 1.1.0.

**What the stage now asks for:**

- a correlation id in MDC, accepted from a safe request header or assigned;
- a W3C `traceparent` continued with a new parent-id for each hop, or a new trace started when the header is missing or invalid;
- `tracestate` fields combined and forwarded, cut by whole entries above 512 characters;
- both values carried through the outbox (new nullable columns in the `V2__trace_context.sql` migration) and Kafka headers, and restored in the consumer;
- structured JSON logs through Spring Boot's built-in structured logging;
- payload logging through an allow-list of fields;
- the Spring Kafka producer listener stopped from logging record contents on failure;
- MDC restored after each request and record.

**What it does not claim.** The stage propagates and logs trace context; it does not record it. Nothing is timed or exported, and there is no collector, backend or sampling decision. The specification's exclusions say so.

**Tests.** The reference passes 39 tests: `TraceParentTest`, `LogContextTest`, `LogRedactionTest`, `TraceContextTest` and the existing ones. The starter fails all 39.

**Incorrect variants.** Three are new, and each fails only its intended tests:

- `drop-relay-headers`;
- `log-raw-payload`;
- `listener-leaks-context`.

The ten older variants were brought up to date and are still rejected. `dual-write` also fails three trace tests, because it writes no outbox row.

**Review.** Three rounds:

1. **First review:** 5 important and 12 minor findings. Among them: redaction was untested, MDC leaks were not caught, and `tracestate` was dropped.
2. **Second round:** two blocking findings. Multiple `tracestate` fields were not combined (W3C §3.3), and the local `dist/` zips held an older V2 migration (rebuilt; `dist/` is not committed).
3. **Final check:** ready to mark reviewed.

**Known nit, recorded in the specification.** Two empty `tracestate` fields combine to a bare comma, which is forwarded.

**Unreleased migration.** V2 was edited rather than adding V3. The reviewer confirmed that no released tag (v1.0.0 to v3.1.0) contains it.

## Review

Every reviewer was an Opus agent with fresh context. Each was given the files and the primary sources to fetch, not the author's conclusions.

| Area                         | Rounds                                                        | Findings (first round)                                             | Result                                                                                                           |
| ---------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Databases and transactions   | 3 (review, re-review of all fixes, check of residuals)        | 0 errors, 7 important, 14 minor                                    | 16 items marked reviewed; 2 last fixes applied as specified and not re-read (stated in their review limitations) |
| Performance and architecture | 3 (with the above)                                            | 0 errors, 7 important, 15 minor                                    | as above                                                                                                         |
| Security                     | 3                                                             | 0 errors, 7 important, 9 minor; no breach of the hard requirements | 16 items marked reviewed                                                                                         |
| `event-pipeline`             | 3 (review, re-review with two blocking findings, final check) | 0 errors, 5 important, 12 minor                                    | spec rev 2 marked reviewed; two optional nits recorded below                                                     |

**What the reviews caught.** Among others:

- **Profiling count.** The self-sample count merged two `Pattern.compile` overloads; the content now cites 38, the count for `compile(String)` alone.
- **Pending RLS claims.** The tenant lesson claimed two RLS behaviours that were never executed.
- **Unsafe mitigation.** A key-rotation mitigation (switch back to the old key) would have broken the instances that had refreshed.
- **Wrong evidence.** `kafka-replication-002` was evidence for the wrong objective.
- **`pg_rewind` prerequisites.** They were missing.

My own error during authoring: `jfr print` keeps five stack frames by default, so the first inclusive counts were too low. The record keeps both analyses (`cpu-profiling.md`, "Correction made during the analysis").

**Review status.** Items are marked `reviewed` by `second-model` with method and checks, with a content fingerprint. None is marked `verified`; no human review took place.

## Audit

- **Reconciliation.** `audit/competencies/reconciliation-7-0.md` keeps taxonomy changes separate from content changes:
  - mappings 1,584 → 1,738;
  - 33 state changes;
  - 50 recognition-only mappings;
  - confidence `inspected` 59 → 85 and `sampled` 106 → 80;
  - 19 boundary statements.
- **New content mapped** in `mappings/part7-0-content.json`, 31 mappings, raising these states:
  - **Schema migration:** A and B to taught; F and H to assessed.
  - **Replication failover:** A and B to taught; F to assessed.
  - **CPU profiling:** A and B to taught; G and H to assessed.
  - **OAuth/OIDC:** A and B to taught; C, G and I to assessed.
  - **Keys and secrets:** B to taught; F to assessed.
  - **Tenant isolation:** A and B to taught; C, D, G and I to assessed.
- **Totals.** 165 competencies, 1,769 mappings, 112 gaps; the validator reports 0 errors.

### Gap status

| Gap                               | Status              | What remains                                                   |
| --------------------------------- | ------------------- | -------------------------------------------------------------- |
| `GAP-DB-MIGRATION-PRACTICE`       | addressed           | none of the missing dimensions                                 |
| `GAP-DB-FAILOVER-PROMOTION`       | partially addressed | E: learners do not run a failover                              |
| `GAP-SEC-OAUTH-OIDC-THIN`         | addressed           | production auth stays out of scope                             |
| `GAP-SEC-KEY-ROTATION-NOT-TAUGHT` | addressed           | none                                                           |
| `GAP-SEC-TENANT-ISOLATION`        | partially addressed | E in Part 7D (`rest-api` tenant stage), H (transfer)           |
| `GAP-PERF-CPU-PROFILING`          | addressed           | hands-on profiling stays with `GAP-PROJECT-PROFILING` (7D)     |
| `GAP-ARCH-MODERNIZATION-CONCEPTS` | partially addressed | E: no implementation exercise                                  |
| `GAP-PROJECT-TRACING-LOGGING`     | addressed           | no span recording, export or tracing backend (outside the gap) |

**Recount of high-priority gaps.** 25 gaps are high priority (none is critical). 3 are now addressed and 1 is partially addressed; 21 remain confirmed. By home, the open high-priority gaps are: 7B 8, 7C 5, 7D 4, 7A 4, 7.0 1. The 7.0 gap is tenant isolation, partially addressed; its executable part continues in 7D. Across all 112 gaps: 5 addressed, 3 partially addressed, 103 confirmed, 1 deferred.

## Checks

| Check                                                                                                | Result                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`: typecheck, lint, unit and integration tests, content validation, audit check, build | Final run: all steps pass (80 test files, 1,551 tests). An earlier run had one failure, described below.                                                                                                                                                                                  |
| `npm run content:validate`                                                                           | 0 errors, 0 warnings                                                                                                                                                                                                                                                                      |
| `npm run content:report -- --check`                                                                  | pass                                                                                                                                                                                                                                                                                      |
| `npm run audit:competencies -- --check`                                                              | 0 errors                                                                                                                                                                                                                                                                                  |
| `npm run content:exercises`                                                                          | pass                                                                                                                                                                                                                                                                                      |
| `npm run content:snippets -- --no-skip`                                                              | 83 passed, 0 failed, 0 skipped                                                                                                                                                                                                                                                            |
| `npx playwright test`                                                                                | 83 passed, 6 skipped, 2 failed. The failures were Firefox `isolation.spec.ts` with `NS_ERROR_CONNECTION_REFUSED` at `page.goto`: the page never loaded, so isolation was never exercised. The spec re-run alone passes 4 of 4 (Chromium and Firefox, service worker blocked and allowed). |
| `npm run content:projects -- --run --only event-pipeline`                                            | reference 39/39 and starter 0/39; all 13 incorrect variants rejected; plain `content:projects`: 6 projects, 0 problems; the other five `verification.json` files unchanged                                                                                                                |
| CI and deploy                                                                                        | see the end of this report                                                                                                                                                                                                                                                                |

**The unit-test failure.** In an earlier full `npm run check` run, one test in `tests/integration/cloudSync.test.tsx` failed: it could not find the "Sync conflicts" heading. The file was not changed by Part 7.0, and run alone it passes 8 of 8. The final full run passed it as well. It appears to be a timing failure under load. It is recorded here, not fixed.

The local Supabase stack was not started; no cloud code changed. Cloud security tests are unchanged.

## Not done, and limitations

- **No human review.** Second-model review is not independent verification; the reviewers themselves list claims they could not verify, in their review files.
- **Not executed.** These were not run: `pg_rewind`, failover managers, PgBouncer behaviour with RLS, `BYPASSRLS`, RLS deny-by-default with no policy, and any KMS.
- **Illustrative examples.** The modernization example and several exhibits (marked in their captions) are illustrative or adapted.
- **Remaining sampled competencies.** 80 competencies outside the 7.0 and 7D dependencies remain `sampled`.
- **Catalogue findings for a later decision** (owner decision 4; nothing was added): no version-control competency, no Java language-fundamentals competency, no design-pattern vocabulary competency.

## Gate for Part 7D

Part 7D starts after:

1. this commit is pushed;
2. CI and deploy succeed.
