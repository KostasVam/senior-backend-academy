# Part 9A progress (assessment integrity and learning evidence)

This file lets another session resume Part 9A without repeating the investigation. It is updated after every milestone.
- **Brief:** the owner's "Part 9A: Assessment integrity, learning evidence and personal engineering academy strategy".
- **Branch:** `part9a`, from `main` `278d6b4`, which contains the `v3.8.0` release commit `0913dd0`.
- **Rule:** do not merge, release, publish, deploy the MCP function or change repository visibility without the owner's approval.

## Release precondition (verified 2026-12-19, read-only)

- **Tag:** `v3.8.0` points to `0913dd0`. Its tag run, 50160984265, succeeded.
- **GitHub release:** `v3.8.0` exists.
- **`main`:** CI run 50326281972 on `278d6b4` succeeded, deploy included. `278d6b4` holds the release record (PR #3) and the cloud-test port fix (PR #4).
- **Production:** `coach/version.json` reports `appVersion` 3.8.0.
- **Nothing was incomplete.**
- **Open items kept as they were:**
  - Maven Central rate limits;
  - the Node process that sometimes does not exit;
  - Kubernetes probe timeouts without diagnostics;
  - the Docker Desktop image-size difference;
  - the manual and cross-device owner checks;
  - no human review.

  The port collisions were fixed in PR #4. They have been observed fixed in two green runs only and stay under watch (BACKLOG).

## Decisions that affect later work

- **Coach contract.** The shape stays at schema v1, with no new fields: the deployed MCP function validates strictly and would reject unknown fields. The new semantics travel in `state`, `reason` and `dimensions`. Guide v5 is prepared but not deployed; deploying it is the owner's decision.
- **Persistence.** No change, and `DATA_VERSION` stays 6. Conclusions are derived, never stored.
- **Hints.** An answer given with a hint is assisted for concept evidence. Its practice score, mastery and review behaviour are unchanged.
- **Incident starting hypotheses** are assistance (`starters`). Only diagnosis is concept evidence for an incident, so in practice they assist the diagnosis only.
- **Shown** means demonstrated, needs review or retained, everywhere (`states.ts` `SHOWN_STATES`, `conceptShown`, `shownStatus`). "Correct so far" (`hasIndependentSuccess`) is kept only where that is the question.
- **Misconception resolution.** Resolved by the latest independent answer on the item being correct. Hints and the 18-hour window already exclude immediate retries. A week-long gap was considered and not adopted: the approved plan asks for 18 hours, and a longer gap would leave the weakness trainer suggesting a corrected item for a week.
- **Incident correctness.** `isCorrect` follows `grading.correct` for incidents (accuracy statistics, mastery, SRS). Concept evidence also needs half the scenario's key evidence (`DIAGNOSIS_KEY_EVIDENCE_SHARE`); the key steps travel in the start-up incident meta (`keySteps`).
- **Partial credit (P9A.13).** An automatic answer counts for evidence only when fully correct; its partial practice score is unchanged.
- **Evidence options are required (P9A.13).** `Derived.evidenceOptions` carries them to every consumer of `Derived.attempts`.
- **Explicit `capability` on mappings** was not added: with designs classified as self-assessed reasoning and incidents as diagnosis, no mapping needed another capability. Revisit in P9A.6 if a mapping assesses mitigation or capacity specifically.

## Milestones

| Milestone | State | Notes |
| --- | --- | --- |
| P9A.0 Audit | done | `docs/ASSESSMENT_INTEGRITY_AUDIT.md`, findings AI-001 to AI-033 |
| P9A.1 Reproductions | done | `tests/unit/integrity/findings.test.ts`: 15 tests asserting the baseline behaviour, all passing at baseline |
| P9A.2 Evidence model | done | `src/domain/evidence/classify.ts`, `docs/LEARNING_EVIDENCE_MODEL.md`; findings A to F flipped to the expected behaviour |
| P9A.3 Objective level | done with P9A.2 | per-objective evidence (`byObjective`), objective coverage and limitations on the state; UI disclosure in P9A.9 |
| P9A.4 Inventory | done | `npm run audit:assessment`; semantic inspection (338 mappings, AI subagents) in `audit/assessment/inspection.json` and the report §5 |
| P9A.5 Studio | done | `domain/lab/attempt.ts`; estimates freeze; overrides self-declared; re-save keeps dates; sync tests |
| P9A.6 Incident | done | `domain/incident/capabilities.ts`; debrief callout; every scenario checked against the policy |
| P9A.7 Retention | done | retention measured from first demonstration (AI-034); DST and revision behaviour recorded in the audit |
| P9A.8 Diagnostic | done | conclusions per group (`DIAGNOSTIC.minAnswersForConclusion` 3), subtopic counts, `diagnosticFollowUp` |
| P9A.9 UI | done | limitations and an expandable evidence breakdown on the concept page; shown wording on specializations; ScoringPage reads the constants; ALGORITHMS updated; mobile Playwright project; e2e check that capacity estimates freeze |
| P9A.10 Planner, Coach, MCP | done | study-plan prerequisites (AI-021 to 023); cloud goal (AI-024); AI-033 confirmed and kept (owner decision); Coach reason with coverage and limitations (schema v1); guide v5 in the repository, not deployed |
| P9A.11 Compatibility | done | `tests/unit/compat/part9a.test.ts`: golden exports v1 to v6 unchanged by derivation, order-independent and deterministic; old designs independent with assistance unknown; mixed old and new attempts round-trip; DATA_VERSION 6 |
| P9A.12 Synthetic learners | done | 14 profiles, boundary tests at 0.7, 18 h, 7, 21 and 56 days, 8 metamorphic tests (`tests/unit/learners/`); LEARNING_EVIDENCE_MODEL §5 |
| P9A.13 Review | done | seven AI reviewer agents; findings AI-036 to AI-049 fixed or recorded; one wrong mapping unmapped; LEARNING_SCIENCE §9 with checked sources |
| P9A.14 Future requirements | done | `docs/FUTURE_CONTENT_REQUIREMENTS.md` |
| P9A.15 Final | done | ROADMAP order and stale section, BACKLOG, README, `docs/PART9A_REPORT.md`, a draft item for `dbr-kinds`; merged in pull request #5 and released in `v3.9.0` (see the log) |

## Log

- **2026-12-19, P9A.0 and P9A.1.** Audit written. The 15 baseline reproductions pass on the unmodified code. Typecheck and lint pass.
- **2026-12-19, P9A.2 and P9A.3.** One classification of each attempt (`evidence/classify.ts`) now feeds concept evidence, states, analytics, the weakness trainer, the roadmap, next actions, Test Out, session summaries, the learning evaluation, paths, specializations, projects, lessons, the daily plan's project block and the Coach context. Demonstrated needs every assessable essential objective. Existing tests whose fixtures demonstrated a concept with two answers on part of its objectives were given answers on the missing objectives; no assertion was weakened. `npm run check` passes (2236 tests before the classification tests were added).
- **2026-12-19, P9A.4 and P9A.5.** Inventory script and coverage report generated (208 concepts; 13 need three or four answers to be demonstrated now). Studio saves go through `buildDesignAttempt`. Capacity freezing has no unit test (UI state); an end-to-end check is planned with P9A.9.
- **2026-12-19, P9A.7.** Retention now starts at `firstDemonstratedAt`. The semantic inspection found 16 weak mappings on essential objectives (AI-035); none was changed, and they are listed for 9C to 9E.
- **2026-12-19, P9A.8 and P9A.9.** Diagnostic groups now say "too few questions to tell" below three answers and offer an optional focused check. The concept page lists curriculum limitations and an expandable "How this was judged". The mastery field `demonstrated` is renamed `highestDifficultyWell`. A mobile Playwright project was added; the capacity-freeze e2e check passes. Unit tests: 2255 passed; Playwright smoke and mobile: passed locally.
- **2026-12-19, P9A.10.** Study-plan validation and progress fixed (AI-021 to AI-023), Cloud and Platform Engineering has a goal (the specialization's review fingerprint was recomputed for the added `goalId` line, said so in its review note, not reviewed again). AI-033 reproduced: with 120 due reviews, days of 15, 30 and 45 minutes plan reviews only. A reserve of 10 minutes for new material was implemented and then reverted, because it breaks the Part 8.3 acceptance K test that due reviews fill a short day and the plan waits; it is listed as an owner decision. The Coach concept reason now carries objective coverage and limitations within schema v1. Guide v5 is in the repository; the deployed function still serves v4 until the owner redeploys.
- **2026-12-19, P9A.11.** 21 compatibility tests pass. The sync merge of re-saved designs is covered by `tests/unit/lab/designAttempt.test.ts` (P9A.5).
- **2026-12-19, P9A.12.** 26 learner tests pass on the first run of the final assertions. One assertion was corrected rather than the code: the beginner's `derive().weaknesses` lists untested items as practice candidates (reason `untested`), which the Coach context already leaves out; the test now checks that only untested candidates exist and that the Coach reports no weakness.
- **2026-12-19, P9A.13.** Reports from seven reviewer agents (architecture, semantics, learning science, content, persistence, UI, tests). Confirmed findings were reproduced and fixed in four commits: the latest answer per objective and the restored incident tests (`43d53e9`); one classification everywhere, partial credit, retention after a lapse, Test Out, re-saves, the session summary, the diagnostic and UI labels (`3c8631e`); the wrong `infra-delivery-004` mapping unmapped and the content findings recorded (`7ee74eb`); documentation, sources and P9A.14 (`6495e49`); stronger tests (`3acff03`). Citations re-checked against Crossref, OpenAlex and Europe PMC; two wording errors about PR18 corrected. Unit tests: 2329 passed before the test-strengthening commit.
- **2026-12-19, P9A.15.** ROADMAP (new order, stale section superseded), BACKLOG (Part 9A items, port collisions under watch), README and the report written. Evidence derivation re-measured after the review fixes (report §11).
- **2026-12-19, P9A.15 verification.** A full `npm run check` was stopped once by low memory on the machine (not restarted until the owner agreed). The next run failed the Part 4.1 test that every essential objective is assessed: the P9A.13 unmapping had left `dbr-kinds` with no item. A draft item, `databases-ops-016`, was written for it (`30d6537`); the test was not changed. Then `npm run check` passed (2334 tests) and `content:report --check` was up to date. Playwright: 125 passed, 3 timed out at a 5-second load check under load and passed alone.
- **2026-12-19, owner decisions.** The owner approved Part 9A's completion, the learning-state changes, `databases-ops-016` with three corrections, guide v5 deployment, coach schema v2 for Part 9B, the AI-033 decision (a provisional 70/30 review/new allocation, for Part 9B) and a `v3.9.0` release. `databases-ops-016` was corrected (synchronous levels, replay shown by `replay_lsn`, reconciliation) and checked claim by claim against the PostgreSQL 17 documentation by a separate AI model; its further findings (the `synchronous_standby_names` premise, dump formats, recovery target wording, the delayed-standby caveat, unsupported version notes) were applied. It stays draft.
- **2026-12-19, merge and release.** PR #5 merged (`9c2749c`) after CI run 50531638638; `main` run 50535628980 green with the deploy. Coaching guide v5 deployed and verified (report §19). Release commit `aa7aaa2` (run 50539996554), tag `v3.9.0` (run 50544026961), GitHub release published.

