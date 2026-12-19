# Part 9A report: assessment integrity and learning evidence

Branch `part9a`, from `main` `278d6b4` (which contains the `v3.8.0` release commit `0913dd0`).
Milestones P9A.0 to P9A.15; the step-by-step record is `docs/PART9A_PROGRESS.md`. Nothing is
merged, released or deployed; the decisions that need the owner are in section 18.

## 1. Executive summary

The question of Part 9A was what the Academy may legitimately conclude from the answers it has
seen. At `v3.8.0` it concluded too much in several places: a concept could be "Demonstrated"
without any answer on most of its essential objectives, a design (60% self-assessment) counted
as automatically graded, an incident with the wrong root cause counted as correct, a hinted
answer counted as independent, and specializations and paths called a concept "shown" after one
correct answer. Four definitions of a confident mistake disagreed.

Part 9A replaces these with one classification of every attempt (`src/domain/evidence/classify.ts`:
assistance, method, correctness) that every view reads, one definition of "shown", objective
coverage in the Demonstrated rule, retention measured from the current demonstration, honest
diagnostic conclusions, and study-plan fixes. Nothing stored changed: attempts are facts,
conclusions are derived, and `DATA_VERSION` stays 6. The Coach contract keeps schema v1; the new
semantics travel in its existing fields, and the Coach guide v5 describes them (deployed after the merge).

An independent review by seven AI reviewer agents found further defects, among them partial
credit counting as correct, a lapse being cancelled by an earlier correct answer and "Retained"
right after a wrong answer. They were reproduced and fixed (AI-036 to AI-048); the remaining
limitations are recorded, not hidden (AI-049). No human has reviewed this work.

## 2. Baseline behaviour

The previous review's findings A to H were reproduced as 15 executable tests against the
production functions and real curriculum items (`tests/unit/integrity/findings.test.ts`). All 15
passed on the unmodified `278d6b4`, asserting the defects; each was flipped to the expected
behaviour in the commit that fixed it. Examples at baseline:

- **A.** In `hash-partitioning`, two answers on items assessing only `hp-remap` gave Demonstrated;
  the essential objectives `hp-ring` and `hp-skew` had no answer.
- **B.** Two design attempts at raw 0.75 demonstrated `kafka-partitions-ordering` with no
  automatically graded answer; overriding every failed check raised the automatic fraction to 1.
- **C.** In `hikari-pool-exhaustion`, full investigation, a wrong hypothesis, the right mitigation
  and all fixes scored 0.70: `grading.correct` false, but correct for evidence.
- **D.** One hint with "I knew it" scored 0.75 and the answer stayed independent.
- **E.** Specializations and paths used "one correct answer in any dimension"; a self-rated recall
  counted when the choice answer was wrong.
- **F.** Four confident-mistake predicates; "knew" with two hints on a *correct* answer was one.
- **G.** About two or three questions per module and "no gaps found" after one or two.
- **H.** Focus concepts silenced missing-prerequisite warnings; optional activities blocked
  required ones; the cloud specialization had no goal; Senior, Lead and Staff plans were identical.

## 3. Confirmed and rejected findings

All findings, with sources, reproduction, expected behaviour, compatibility and status, are in
`docs/ASSESSMENT_INTEGRITY_AUDIT.md` (AI-001 to AI-049).

- **Fixed:** AI-001 to AI-019, AI-021 to AI-024, AI-026 to AI-029, AI-032, AI-034, and from the
  review AI-036 to AI-046 and AI-048.
- **Fixed in part:** AI-017 (hinted retries no longer resolve a misconception; a same-item retry
  still does), AI-030 (`isCorrect` follows the diagnosis for incidents; hints and confidence stay
  practice factors by design), AI-047 (exercise-only objectives are named, not linked).
- **Confirmed, unchanged in Part 9A:** AI-033 (a large review backlog fills short days; a reserve
  for new material conflicts with Part 8.3 acceptance K). The owner decided to fix it in Part 9B
  with a provisional 70/30 allocation (section 18). AI-031 (divergent re-saves on two devices raise
  a sync conflict the learner resolves) is kept by design.
- **Rejected as a defect:** AI-020 (diagnostic answers are ordinary independent evidence; that is
  correct, they are independent answers).
- **Open:** AI-025 (role differentiation is a planner redesign), AI-035 (15 weak mappings on
  essential objectives; content work), AI-049 (limitations of the evidence rules).

## 4. Revised educational policies

Specified in `docs/LEARNING_EVIDENCE_MODEL.md`; the rationale, evidence and uncertainty of each
in `docs/LEARNING_SCIENCE.md` §9.

1. **Independence.** Hints, guided practice, guided Studio work, incident starting hypotheses,
   repeats within 18 hours and resubmitted passing code are assisted; assisted answers never
   demonstrate a concept. They keep their practice score, mastery and review behaviour.
2. **Method.** Automatic answers count when fully correct (and at least 0.7 after confidence and
   hints); exercises when their tests pass; self-graded answers at 0.7 after the 0.85 cap; designs
   are the learner's judgement, with overrides counted as failed; an incident counts for its
   diagnosis only, with at least half of its key evidence collected. Only automatic and
   executable answers satisfy "graded automatically".
3. **Demonstrated.** The latest answer correct; two distinct items; one beyond recognition; one
   automatic where possible; a correct latest answer on every essential objective that has an
   item. What the curriculum cannot assess is a limitation, shown and not required.
4. **Shown** means Demonstrated, Retained or Needs review, in every view.
5. **Retention.** A correct independent answer on a question not seen before, at least 7 days
   after the concept was demonstrated, counted again after a lapse, not within 18 hours of
   studying its lesson. Review after 21 days (56 once retained).
6. **Confident mistakes.** One definition; an answer graded right is never one; resolved when
   the latest independent answer on the question is correct.
7. **Diagnostic.** Fewer than 3 answers are "too few to tell"; skipped questions are not gaps; an
   optional focused follow-up.
8. **Study plans.** Focus concepts do not cover prerequisites; a prerequisite needing practice is
   named; a required activity never waits for an optional one.

All numbers are product heuristics in `src/domain/constants.ts`, labelled as such on the
scoring page.

## 5. Before-and-after decision tables

| Situation | v3.8.0 | Part 9A |
| --- | --- | --- |
| Two correct answers on one of three essential objectives | Demonstrated | Learning: "1 of 3 essential objectives shown" |
| Two designs at 0.75, no automatic item answered | Demonstrated | Learning: designs are self-assessed |
| Incident, wrong root cause, raw 0.70 | Correct | Not correct; mitigation shown in the debrief |
| Incident, right root cause, almost no investigation | Correct | Not a diagnosis, and not a confident mistake |
| Correct with one hint, "I knew it" | Independent correct | Assisted (practice score 0.75 unchanged) |
| Correct with two hints, "I knew it" | Confident mistake | Assisted, not a mistake |
| Multi-select with one distractor, raw 0.75 | Correct | Wrong; a confident mistake if "I knew it" |
| Code Lab solve after one failed submission | Not correct (0.64) | Correct (tests passed) |
| Same passing code resubmitted two days later | Independent correct | Assisted (`resubmitted`) |
| Specialization step after one correct answer | Shown | Shown only if Demonstrated, Retained or Needs review |
| Wrong answer on an objective, later correct on another objective | Demonstrated | Learning until that objective is answered correctly |
| Demonstrated day 0, wrong day 8, unseen correct 5 minutes later | Retained | Demonstrated; retention counts from the new demonstration |
| Test Out all correct, one correct answer 10 days earlier | Retained | Demonstrated (same rule as the concept page) |
| Design re-saved after the reveal with a verdict-changing score | Same attempt, first date | New attempt dated now, a repeat |
| Diagnostic: 3 correct, 1 skipped | "Gaps found: 1" | No gap; "1 not answered" |
| Diagnostic: 1 correct answer in a module | "No gaps found" | "Too few questions to tell" |
| Study plan naming a missing prerequisite as a focus concept | Warning silenced | Warning kept |

## 6. Objective coverage results

Generated by `npm run audit:assessment` into `audit/assessment/inventory.json` and
`docs/ASSESSMENT_COVERAGE_REPORT.md` (checked in `npm run check`):

- 208 concepts, 635 objectives (270 essential). Every objective has at least one item; 154
  essential objectives have exactly one.
- All 208 concepts can be demonstrated under the Part 9A rule; none lacks an automatically graded
  item. The review unmapped the wrong sole item of `dbr-kinds` (section 12); a new draft item,
  `databases-ops-016`, now assesses it.
- Semantic inspection by AI agents of 338 mappings (every design, incident, exercise and
  self-graded mapping, the wide items and a stratified sample of 48): at P9A.4, 0 wrong and 28
  weak (16 on essential objectives); after the review, 1 wrong (unmapped) and 27 weak (15 on
  essential objectives). The reviewer's own sample of 46 further mappings: 0 wrong, 5 weak.

## 7. Synthetic learner results

Fourteen synthetic learners on real items (`tests/unit/learners/profiles.test.ts`): beginner,
experienced engineer, memorizer, hint-dependent, overconfident, underconfident, generous
self-grader, weak architect, effective mitigator, learner who forgets, learner who transfers,
returning learner after a revision, limited material and multi-device. Each asserts the state and
reason, the next-step rules, the daily plan and the Coach entry; all pass. The table is
`docs/LEARNING_EVIDENCE_MODEL.md` §5. Boundary tests cover 0.7 (self-graded), full correctness
(automatic), 18 hours, 7, 21 and 56 days; metamorphic tests cover hints, reveals, re-saves,
immediate repetition, unrelated answers, goal changes, replay determinism, project checkboxes,
incorrect diagnoses, missing inventory and a lapse on an objective.

## 8. Historical compatibility

- **No stored fact changes.** Attempts are never rewritten; `DATA_VERSION` stays 6; no migration.
- **Golden exports v1 to v6** (`tests/fixtures/exports`) import and derive without mutation; the
  result is independent of attempt order and deterministic (`tests/unit/compat/part9a.test.ts`).
- **Old designs** saved before the Studio recorded its mode are classified with assistance
  *unknown* and counted as independent, as before; the unknown is shown.
- **States can change on upgrade**, because conclusions are derived from the same history by the
  new rules. A learner may see a concept move from Demonstrated to Learning (an essential
  objective without a correct latest answer, a hinted or partially correct answer that no longer
  counts) or from Retained to Demonstrated. A Code Lab solve after a failed submission may now
  count. This is the intended correction, and nothing is lost: answering the named objective
  restores the state.
- **Sync.** A same-verdict re-save updates the attempt in place as before; a verdict-changing one
  adds an attempt, which merges like any new attempt.

## 9. UI changes

- Concept page: curriculum limitations with the state, "x of y essential objectives shown", and
  an expandable "How this was judged" (methods, assistance, unknown design saves, coverage).
- "Shown" wording on specializations, paths, projects and lessons, replacing "answered correctly".
- Studio: capacity estimates freeze at the baseline lock and the reveal; overrides labelled
  self-declared; the save note explains when a re-save keeps its date.
- Incident debrief: the verdict for concept progress, worded from the classified run (assisted,
  diagnosis or not).
- Diagnostic report: per-group conclusion, subtopics asked, skipped questions listed apart, an
  optional focused check.
- Test Out report: Retained by the concept rule; the header says so.
- Scoring page section 8 rewritten; thresholds read from `constants.ts` and labelled as choices.
- A mobile Playwright project (Pixel 7) checks six evidence pages for overflow and console errors.

## 10. AI Coach and MCP implications

- **Contract unchanged:** coach context schema v1; production SQL keeps `schema_version = 1`.
  New semantics travel in `state`, `dimensions` and the concept `reason`, which now appends
  essential-objective coverage and limitations within 600 characters.
- **Content changes the Coach sees:** concept states may change as in section 8;
  `confidentWrong` and misconception items follow the shared definition, now consistent within
  one payload; the learning evaluation reads current item revisions.
- **Guide v5** (`supabase/functions/academy-mcp/guide.ts`, 1600 words) describes the Part 9A
  semantics. Deployed on 2026-12-19 with the owner's approval (section 19).
- The MCP server stays read-only; no tool was added; no external AI dependency was introduced.

## 11. Performance measurements

**Evidence derivation** on synthetic histories (`tests/unit/evidencePerf.test.ts`, local Windows
machine, three runs after the review fixes; baseline measured with the same test on `278d6b4`):

| Attempts | classifyEvidence | derive, Part 9A | derive, baseline `278d6b4` |
| --- | --- | --- | --- |
| 10,000 | 3 to 5 ms | 70 to 80 ms | 85 ms |
| 50,000 | 9 to 10 ms | 281 to 309 ms | 285 ms |
| 100,000 | 18 ms | 535 to 638 ms | 468 ms |

`derive` now classifies attempts in the item history as well as in concept evidence; at 100,000
attempts that costs roughly 15 to 35% over the baseline, and at realistic sizes (10,000) it is
within run-to-run noise. No full-curriculum scan was added to a frequent UI path; the concept
page's evidence breakdown classifies only that concept's attempts when opened.

**Start-up** (`npm run perf:startup`, production build, baseline and Part 9A measured one after
the other): medians of five runs (range in brackets), on the local
Windows machine. The first Part 9A run stopped at a 120-second
timeout in the slow-mobile scenario and was repeated in full.

| Metric | Baseline `278d6b4` | Part 9A |
| --- | --- | --- |
| Dashboard usable, cold, empty (ms) | 650 (631–1129) | 666 (648–1272) |
| Dashboard usable, cold, with history (ms) | 751 (726–770) | 800 (769–832) |
| Dashboard usable, warm (ms) | 599 (589–632) | 738 (646–818) |
| Progress derivation at start-up, with history (ms) | 23.0 (22.1–25.8) | 30.6 (24.9–36.8) |
| of which concept evidence (ms) | 5.4 (5.1–6.2) | 7.3 (6.5–10.5) |
| Launch to first useful activity (ms) | 1230 (1146–1588) | 1395 (1003–1558) |
| JS transferred before usable (KiB) | 665 | 667 |
| Requests before usable | 106 | 106 |
| JS heap after start-up, with history (MiB) | 26.4 | 26.6 |

The classification adds about 7 ms of derivation at start-up with the measurement's history and
2 KiB of script. The dashboard and first-activity medians are 2 to 23% slower, but most ranges
overlap and the content-loading phase, which Part 9A did not change, also varied (warm: 94 ms
against 163 ms), so these differences are mostly machine noise. A quieter machine or more runs
would be needed to state them precisely.

## 12. Independent review findings

Seven AI reviewer agents (domain architecture, assessment semantics, learning science, content
mappings, persistence and sync, UI consistency, tests) each received the code and the documents,
not the audit's conclusions, and were asked for counterexamples. Their scope and limits are in
`docs/ASSESSMENT_INTEGRITY_AUDIT.md` §8. Confirmed and fixed:

- partial credit counted as correct (AI-036); a lapse cancelled by an earlier correct answer
  (AI-037); "Retained" right after a lapse (AI-038);
- optional evidence options, so ten callers disagreed about incidents (AI-039); Test Out's own
  retention rule (AI-040); backdated re-saves (AI-041); private predicates in the session summary,
  paths, weakness trainer and roadmap (AI-042); a right root cause labelled a confident mistake
  (AI-043); Code Lab solves and resubmissions (AI-044); skipped diagnostic questions as gaps
  (AI-045); two misconception-resolution rules (AI-046);
- a commit that had deleted existing incident log tests (AI-048, restored);
- a wrong sole mapping, `infra-delivery-004` → `dbr-kinds` (unmapped; AI-035), replaced by a draft
  item written for the objective, `databases-ops-016`;
- citation details in LEARNING_SCIENCE (PR18's moderators and bias wording) and a review ladder
  that did not match the scheduler; all sources re-checked against Crossref, OpenAlex and
  Europe PMC records, and every DOI resolved;
- vacuous or guarded tests strengthened.

Recorded rather than fixed: AI-047 (in part) and AI-049. **No human review** took place.

## 13. Verification commands and results

Run locally on Windows on 2026-12-19, at commit `30d6537`:

| Command | Result |
| --- | --- |
| `npm run check` (typecheck, oxlint, vitest, content:validate, audit:competencies --check, audit:assessment --check, mcp:shared --check, build) | Passed: 133 test files, 2334 tests; content 0 errors, 1 existing warning (`sre-targets-008` level); 208 of 208 concepts demonstrable under both rules |
| `npm run content:report -- --check` | Up to date |
| `npm run e2e` (Playwright: chromium and the new mobile project) | 125 passed, 13 skipped, 3 failed at a 5-second load check (one dark-theme accessibility test, two 320-pixel reflow pages) while the machine was loaded; the three re-run alone: passed (38 tests in that selection) |
| `tests/unit/evidencePerf.test.ts`, `npm run perf:startup` | Section 11 |
| `npm run test:cloud` | Not run locally (no local Supabase stack on this machine); runs in CI |

Earlier runs of the same suite, recorded in `docs/PART9A_PROGRESS.md`: one full run failed on
`incidentLeadership` (a 30-second timeout, passed alone); another found a real failure, the
Part 4.1 test that every essential objective is assessed, after the review unmapped the only
item of `dbr-kinds`. That was fixed with a new draft item (`databases-ops-016`), not by changing
the test. The pull request's CI result is in the pull request.

## 14. Known limitations

- Help from outside the app (a search, a colleague, an AI assistant) is not detected.
- All thresholds are heuristics; none is derived from research for this audience.
- Retained rests on one delayed answer of any kind; a familiar item resets the review clock;
  "beyond recognition" is a content tag; a same-item retry resolves a confident mistake; the
  study window sees lesson events only (AI-049).
- Designs remain mostly self-assessed; there is no design grader, and none was added.
- An exercise-only essential objective is named but not linked from the next actions (AI-047).
- The diagnostic follow-up is practice with hints and does not update the diagnostic.
- Coverage depends on the mappings; the semantic inspection and the review were done by AI
  agents and sampled the automatically graded mappings.
- Owner checks still open and not marked passed: Part 8.3 check X and the cross-device check;
  Part 8.1 checks B, G, 8e and the fresh-browser check; Part 6.1 production acceptance.
- Platform items still open: Maven Central rate limits in lab CI; the Node process that
  sometimes does not exit; Kubernetes probe timeouts without diagnostics; the Docker Desktop
  image-size difference on Windows; the cloud-test port collisions are fixed (PR #4) but observed
  over two green runs only (BACKLOG).

## 15. Remaining educational gaps

- 154 essential objectives with a single item, so a delayed check cannot use a new item on them;
  15 true/false and 22 matching items are sole items on essential objectives.
- 15 weak mappings on essential objectives; `dbr-kinds` rests on one draft item.
- Senior, Lead and Staff goals still produce the same plans (AI-025).
- No measurement of learning outcomes; the states are formative signals, not validated measures.

## 16. Recommendations for Part 9B

- Per-resource content loading, so that evidence views do not need the whole question bank, with
  the evidence classification kept as the single derivation (`Derived.evidenceOptions`).
- Memoise `derive` per history version and reuse its facts in views that reclassify (session
  summary, Test Out, the concept evidence breakdown).
- A concept action target for exercises (AI-047) and for focused diagnostic follow-ups that
  update their group.
- Cache the Maven repository in lab CI; diagnostics for the Kubernetes probe helper; the Node
  exit issue; keep monitoring the cloud-test ports.
- A versioned coach context (v2) with structured coverage and limitations, deployed together
  with the function, if the owner approves.

## 17. Requirements for the future external curriculum audit

Recorded in `docs/FUTURE_CONTENT_REQUIREMENTS.md`: compare external sources against concept
objectives (not resource by resource); count from the curriculum with scripts, never by hand;
respect licences (link where import is not allowed); multiple resources and assessment families
per objective before variants; provenance and versioning for every external item; start from the
single-item objectives and the weak mappings listed in `docs/ASSESSMENT_COVERAGE_REPORT.md`; state
who reviewed what, and never call an AI review a human one.

## 18. Owner decisions (2026-12-19)

1. **Completion and merge** approved, after three corrections to `databases-ops-016` (done:
   what each `synchronous_commit` level waits for, replay shown rather than assumed, and
   reconciliation instead of copying old rows back) and a green CI on the final commit.
2. **Learning-state changes accepted.** Existing histories may produce different derived states.
   All original data, attempts, timestamps, workspaces and study plans are preserved;
   `DATA_VERSION` stays 6.
3. **Coach guide v5:** deployment approved, after the merge, by the existing procedure.
4. **Coach schema v2:** approved as a Part 9B deliverable; Part 9A keeps schema v1.
5. **AI-033:** prevent indefinite starvation of new material; a provisional, configurable 70/30
   review/new allocation for large backlogs, evaluated against alternatives, in Part 9B, with Part
   8.3 acceptance K updated explicitly (BACKLOG).
6. **Release `v3.9.0`** approved, with `APP_VERSION` raised and `DATA_VERSION` unchanged.

## 19. Merge, deployment and release (2026-12-19)

- **Merge.** Pull request #5 was merged into `main` with the owner's approval after CI run
  50531638638 succeeded on its final commit `b152f7f` (every job: check, cloud, the eight
  infrastructure labs, projects, the lab record). Merge commit `9c2749c`; `main` CI run 50535628980
  succeeded, including the site deploy.
- **Coaching guide v5.** Deployed from a clean checkout of `9c2749c` with
  `supabase functions deploy academy-mcp --no-verify-jwt`, bundled server-side (`--use-api`, no
  Docker); the function's deployment version went from 4 to 5. No secret, setting, schema or
  database was changed; the only function change since the previous deploy was `guide.ts`. A
  throwaway local signing key, needed only because the CLI reads the local stack's configuration,
  was generated in that checkout and deleted afterwards. Verified after the deploy:
  `get_coaching_guide` returned `guideVersion: 5`; a `POST` without a token returned 401 with the
  OAuth resource metadata; `search_curriculum` returned the live curriculum version and the new
  item; `get_learner_context` read the owner's existing summary with `status: ok` and schema
  version 1 (its content was not inspected or recorded).
- **Release `v3.9.0`.** Release commit `aa7aaa2` (`APP_VERSION` 3.9.0; `DATA_VERSION` 6): CI run
  50539996554 succeeded, including the deploy, and the live `coach/version.json` reports
  `appVersion` 3.9.0. Annotated tag `v3.9.0`; tag run 50544026961. GitHub release:
  https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.9.0.
- **Not done.** The owner's manual checks (Part 8.3 X and cross-device; Part 8.1 B, G, 8e and the
  fresh-browser check; Part 6.1 production acceptance) remain open. No human review.

