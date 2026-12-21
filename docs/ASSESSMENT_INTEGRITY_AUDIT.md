# Assessment integrity audit (Part 9A, P9A.0 and P9A.1)

Baseline: `v3.8.0` (release commit `0913dd0`), audited on branch `part9a` from `main` `278d6b4`, 2026-12-19.

**The question.** What can the Academy legitimately conclude from the evidence it has observed?
- **Method.** Every source file on the path from an answer to a conclusion was read: creation, storage, replay, aggregation, display, recommendation and the AI coach. The previous review's findings A to H were then reproduced as executable tests against the production functions and real curriculum items, in `tests/unit/integrity/findings.test.ts`. At the baseline commit of this branch those tests asserted the behaviour as found, and all 15 passed: each finding below marked *reproduced* has a test. When a finding was fixed, its test was changed to the expected behaviour in the same commit.
- **Reviewer.** This audit was written by an AI model. Review by further, independent AI subagents is milestone P9A.13; its record is in `docs/PART9A_REPORT.md`. No human has reviewed it.

Contents:
1. Architecture and data flow
2. Every score and threshold
3. Findings
4. Contradictions between documentation, labels and code
5. Missing tests
6. Compatibility risks
7. Recommendations in priority order

## 1. Architecture and data flow

**What is stored.** Only facts are stored:
- attempts;
- learning events;
- sessions;
- item state (bookmark, note, suspension);
- design and project workspaces;
- settings and the adopted study plan.

Everything that reads as a conclusion is recomputed from these facts whenever it is shown (`src/domain/replay.ts`: "nothing derived is stored"):
- mastery;
- review schedule;
- concept states;
- misconceptions;
- progress;
- plans.

There is one exception: the coach projection (`public.coach_context`). It is derived, but stored in the cloud after each sync.

```mermaid
flowchart LR
  subgraph Facts[Stored facts]
    A[Attempt: grading kind/raw/correct, confidence, hints, revealed, context.stage, recall, response]
    E[Learning events: lesson, segment, example]
    W[Workspaces: design, project]
  end
  A --> S1[scoring.attemptScore / isCorrect / classifyAttempts]
  S1 --> M[mastery.ts: subtopic and module mastery]
  S1 --> R[srs.ts: review schedule]
  S1 --> CE[concepts/evidence.ts: concept evidence]
  E --> ST
  CE --> ST[concepts/states.ts: concept state + retention]
  CE --> SH[hasIndependentSuccess: 'shown' in specializations, paths, next.ts]
  A --> MC[misconceptions: selectors, weakness, roadmap, next.ts]
  ST --> UI[Concept pages, Foundations, ProgressCounts, lesson end]
  SH --> UI2[Specializations, knowledge paths, 'continue here']
  M --> UI3[Analytics, modules, Today]
  ST --> P[plan/daily.ts, studyPlan/*]
  M --> P
  R --> P
  ST --> C[coach/context.ts -> coach_context -> MCP tools]
  M --> C
  MC --> C
```

There are three grading kinds, and every item kind maps onto one of them:

| Item kind | Grading kind | `raw` | `correct` | Recorded by |
| --- | --- | --- | --- | --- |
| Question, choice or numeric | `auto` | 0 or 1, or partial for numeric | from the answer | session pages |
| Question, open | `self` | rubric fraction | false | session pages |
| Exercise (Code Lab) | `auto` | 0, or max(0.4, 1 − 0.15 × failed submits) | solved | `ExercisePage.tsx:77` |
| Design (System Design Studio) | `blended` | 0.4 × auto + 0.6 × 0.85 × self | always false | `LabPage.tsx:952` |
| Incident | `blended` | total of 100 points / 100 | `verdict === 'root'` | `incident/attempt.ts:28` |
| Flashcard | self grade | | | never evidence |

## 2. Every score and threshold

Constants are in `src/domain/constants.ts` unless another file is named.

| Value | Intended meaning | What it actually measures | Consumers |
| --- | --- | --- | --- |
| `CONFIDENCE_FACTOR` 1 / 0.75 / 0.25 / 0 | discount for doubt and guessing | multiplies an `auto` score; ignored for self and blended | `attemptScore`: mastery, concept evidence, misconceptions |
| `HINT_FACTOR` 0.75 per hint, floor 0.5 | discount for help | multiplies an `auto` score. One hint with "knew" gives 0.75 ≥ 0.70, so the answer still counts as correct and independent | as above |
| `SELF_ASSESSMENT_CAP` 0.85 | self-grading is weaker evidence | scales the self part of open answers and designs | `attemptScore`, `lab/score.ts` |
| `LAB_AUTO_SHARE` 0.4 | share of a design score from checks | the automatic part is the mean of capacity credit and structural-check fraction. Graph structure is not architectural correctness | `lab/score.ts:82` |
| `INCIDENT_SCORE` 30/30/20/20 | phases of an incident | an aggregate in which 70 is reachable with a wrong root cause | `incident/score.ts` |
| `DEMONSTRATED_SCORE` 0.70 (`concepts/evidence.ts:23`) | a correct answer | score threshold for `evidenceCorrect` | concept evidence, misconceptions |
| `isCorrect` (`scoring.ts:63`): `auto.correct`, or raw ≥ 0.7 for self and blended | plain accuracy | ignores confidence and hints for `auto`; for incidents it ignores the verdict | accuracy, path practice steps, diagnostic report, weakness trainer |
| `INDEPENDENCE_WINDOW_MS` 18 h | a repeat after seeing feedback is not independent | per item, from `feedbackAt` to the next `startedAt`; ignores hints and reveals of *other* items | `classifyAttempts`: mastery, SRS, concept evidence |
| `RECENT_ATTEMPT_WEIGHTS`, `DIFFICULTY_WEIGHT`, `EVIDENCE_TARGET_WEIGHT` 16, freshness half-life 21 to 120 days, `MASTERY_THRESHOLDS` | subtopic proficiency × evidence | a proficiency index per subtopic, not per concept or objective | analytics, Today, recommend, coach |
| `REVIEW_AFTER_MS` 21 d, `REVIEW_AFTER_RETAINED_MS` 56 d (`states.ts`, not `constants.ts`) | knowledge may have faded | time since the last correct answer | concept states, coach `STALE_AFTER_DAYS` |
| `RETENTION_GAP_MS` 7 d (`testOut.ts:32`) | delayed evidence | gap since the first correct answer on the concept | states, Test Out, evaluation |
| `SRS` intervals 1, 3, × ease up to 60 d | review scheduling | per item, independent attempts only; blended attempts use the self-grade bands | reviews, Today |
| `DIAGNOSTIC.sizes` 20/40/60, `difficultyMix` | screening | about 2 or 3 questions per module; the unseen bonus outweighs the mix | diagnostic report |
| Demonstrated (`states.ts:demonstrationGap`) | concept shown | ≥ 2 distinct correct items, one beyond recognition, one not self-graded. **No objective condition** | concept pages, Foundations, coach |
| "shown" (`hasIndependentSuccess`) | concept shown | one independent correct answer in any dimension, a self-rated recall included | specializations, paths, `next.ts`, study plan |

## 3. Findings

**Classification**:
- **D**: confirmed implementation defect;
- **S**: confirmed semantic inconsistency;
- **P**: educational policy weakness;
- **Doc**: documentation defect;
- **H**: unverified hypothesis;
- **L**: intentional limitation.

**Severity**:
- **High**: produces a false claim of knowledge;
- **Medium**: misleading or inconsistent;
- **Low**: minor.

**Status**:
- **Reproduced**: a test in `tests/unit/integrity/findings.test.ts`;
- **Read**: established by reading the code;
- **Fixed**: in the commit named in `docs/PART9A_PROGRESS.md`.

| ID | Brief | Class | Severity | Summary | Status at baseline | Status now |
| --- | --- | --- | --- | --- | --- | --- |
| AI-001 | A | P | High | Demonstrated needs no coverage of the concept's essential objectives | Reproduced | Fixed (P9A.2) |
| AI-002 | B | D | High | Blended grades count as "automatically graded" for Demonstrated | Reproduced | Fixed (P9A.2) |
| AI-003 | B | P | Medium | One design or incident attempt credits every mapped concept and objective with the same aggregate score | Reproduced | Fixed (P9A.2, P9A.6): designs are self-assessed reasoning; incidents count only their diagnosis, with a capability breakdown in the debrief |
| AI-004 | B | D | Medium | Overriding failed structural checks raises the automatic fraction to 1 | Reproduced | Fixed (P9A.2 evidence, P9A.5 Studio label) |
| AI-005 | B | D | Medium | Capacity answers stay editable after the baseline lock and after the reveal | Read | Fixed (P9A.5): estimates freeze at the baseline lock and the reveal |
| AI-006 | B | D | High | Re-saving a design overwrites the attempt with a new `answeredAt` | Read | Fixed (P9A.5): a re-save keeps `answeredAt` and `feedbackAt`, adds `response.updatedAt`; since P9A.13 only while the verdict and revision are unchanged (AI-041) |
| AI-007 | B | D | Medium | Guided Studio mode is not treated as assistance | Read | Fixed for evidence (P9A.2) |
| AI-008 | C | D | High | An incident with the wrong root cause can be a correct answer (raw 0.70) | Reproduced | Fixed (P9A.2) |
| AI-009 | C | P | Low | Starting hypotheses shown during an incident are not treated as assistance | Read | Fixed (P9A.2, P9A.6): starting hypotheses make a run assisted; the debrief says so |
| AI-010 | D | S | High | Answers with hints are independent, and one hint still scores 0.75 | Reproduced | Fixed for evidence (P9A.2); mastery and SRS unchanged by decision |
| AI-011 | D | D | Medium | A correct answer with two hints and "knew" counts as a confident mistake | Reproduced | Fixed (P9A.2) |
| AI-012 | E | S | High | Specializations and paths count a concept "shown" after one correct answer | Reproduced | Fixed (P9A.2) |
| AI-013 | E | S | Medium | A self-rated recall counts as success when the choice answer was wrong | Reproduced | Fixed (P9A.2) |
| AI-014 | E | S | Medium | Path practice steps read the last attempt, assisted or not, with `isCorrect` | Read | Fixed (P9A.2) |
| AI-015 | F | S | Medium | Four different definitions of a confident mistake | Read | Fixed (P9A.2) |
| AI-016 | F | Doc | Low | `next.ts` fires the misconception rule on any past confident mistake; its comment says the latest | Read | Fixed (P9A.2) |
| AI-017 | F | P | Medium | A misconception is resolved by one later correct answer on the same question | Reproduced | Fixed in part (P9A.2): hinted retries no longer resolve; see the model §2.4 |
| AI-018 | E | S | Medium | Test Out repeats its own copy of the Demonstrated rule | Read | Fixed (P9A.2) |
| AI-019 | G | P | Medium | The diagnostic asks 1 to 3 questions per module and reports "no gaps found" | Reproduced | Fixed (P9A.8): "too few questions to tell" below three answers, subtopics asked per group, optional focused follow-up. Sizes unchanged |
| AI-020 | G | L | Low | Diagnostic answers are ordinary independent evidence | Rejected as a defect | Rejected as a defect |
| AI-021 | H | D | Medium | Study-plan validation treats focus concepts as covered prerequisites | Reproduced | Fixed (P9A.10): only evidence or an earlier activity covers a prerequisite |
| AI-022 | H | D | Low | A prerequisite in `needs-practice` passes study-plan validation | Read | Fixed (P9A.10): named, with "your latest answer was not correct" |
| AI-023 | H | D | Medium | Optional activities count as, and block, prerequisites of required ones | Read | Fixed (P9A.10): optional activities cover only optional ones, and never hold up a required one |
| AI-024 | H | D | Medium | Cloud and Platform Engineering cannot be chosen as a goal | Reproduced | Fixed (P9A.10): goal `cloud-platform-engineering` added and linked |
| AI-025 | H | P | Low | Senior, Lead and Staff goals produce identical plans | Read | Fixed in part (Part 9B): Lead and Staff order new material by transparent weights (`ROLE_PROFILES`); Senior is the unchanged baseline. Leadership content is thin (3 concepts), recorded as a content gap for 7C and 9C |
| AI-026 | | Doc | Low | Mastery's subtopic field `demonstrated` means something unrelated to the Demonstrated state | Read | Fixed (P9A.9): the mastery field is now `highestDifficultyWell` |
| AI-027 | | Doc | Low | ALGORITHMS §9 says one correct answer demonstrates an objective; §13 and the UI use stricter meanings | Read | Fixed (P9A.9): ALGORITHMS §2, §9, §13 and §14 describe the Part 9A rules |
| AI-028 | | Doc | Low | ROADMAP's "Owner decision" section is stale (7A listed as postponed) | Read | Fixed (P9A.15): the section is marked superseded, the header names `v3.8.0`, and the Part 9 order is recorded |
| AI-029 | | Doc | Low | State thresholds live outside `constants.ts`; the scoring page writes them as prose | Read | Fixed: constants moved (P9A.2); the scoring page reads them (P9A.9) |
| AI-030 | | S | Low | `isCorrect` ignores hints, confidence and the incident verdict | Read | In part (P9A.2): incidents follow the diagnosis |
| AI-031 | B | H | Low | A design re-saved differently on two devices raises a sync integrity conflict | Hypothesis | Confirmed (P9A.5): two-device divergent re-saves raise an `integrity` conflict that the Conflicts page resolves; one-device re-saves merge. Kept, tested |
| AI-032 | | P | Low | No end-to-end test runs on a mobile viewport | Read | Fixed (P9A.9): a `mobile` Playwright project (Pixel 7) checks six evidence pages for overflow and console errors |
| AI-033 | H | H | Medium | Due reviews may displace new material indefinitely | Hypothesis | Confirmed (P9A.10): with 30 or more reviews due, days of up to 45 minutes hold reviews only, until the backlog falls below the cap. Kept, because Part 8.3 acceptance K gives due reviews priority; a reserve for new material was tried and reverted. Owner decision (2026-12-19): prevent indefinite starvation with a provisional, configurable 70/30 review/new allocation for large backlogs, in Part 9B, updating acceptance K explicitly (BACKLOG). **Fixed (Part 9B):** reviews capped at about 70% of the time left after repair, a deficit rule for short days, modes mixed, reviews only and new material first; acceptance K superseded by K′ (PART8_3_REPORT); simulated in PART9B_REPORT |
| AI-034 | | P | Medium | Retention was measured from the first correct answer, so an answer a week later could count as retained when the concept had been demonstrated only the day before | Found in P9A.7 | Fixed (P9A.7): measured from `firstDemonstratedAt`, now `demonstratedSince`, counted again after a lapse (AI-038) |
| AI-035 | | P | Medium | 16 mappings on essential objectives are weak: a correct answer does not really show the objective | Found in P9A.4 inspection; P9A.13 review | Open: listed in ASSESSMENT_COVERAGE_REPORT §5; content work for 9C to 9E. One (`infra-delivery-004` → *dbr-kinds*, the sole item) was judged wrong in the P9A.13 review and unmapped; P9A.15 added a draft item for the objective (`databases-ops-016`), because the Part 4.1 acceptance test requires every essential objective to be assessed. 15 remain |
| AI-036 | | S | High | An automatic answer with partial credit (score ≥ 0.7, `grading.correct` false) counted as correct for evidence and hid confident mistakes | Found in P9A.13 review (semantics) | Fixed (P9A.13): automatic answers must be fully correct |
| AI-037 | | P | High | A wrong answer on an essential objective was cancelled by any earlier correct answer, or by a correct answer on another objective | Found in P9A.13 review (learning science) | Fixed (P9A.13): an objective counts while its latest independent answer is correct |
| AI-038 | | P | High | "Retained" right after a lapse: retention ran from the first demonstration, even after a later wrong answer | Found in P9A.13 review (semantics) | Fixed (P9A.13): measured from when the concept was last shown again (`demonstratedSince`) |
| AI-039 | | D | High | Evidence options were optional; ten callers judged incidents by root cause alone and open questions as automatic, so views disagreed | Found in P9A.13 review (architecture, UI, persistence) | Fixed (P9A.13): options are required; `Derived` carries them |
| AI-040 | | P | Medium | Test Out decided "Retained" by its own rule (any correct answer 7 days earlier) and read stale item revisions | Found in P9A.13 review (architecture, UI) | Fixed (P9A.13): decided by the concept state rule, on `Derived.attempts` |
| AI-041 | B | P | Medium | A Studio re-save kept the first date while the score changed, so an improved design could count as demonstrated or retained from the first save | Found in P9A.13 review (persistence, architecture) | Fixed (P9A.13): a re-save that changes the verdict or the revision is a new attempt dated now |
| AI-042 | F | S | Medium | The session summary, path steps, weakness trainer and roadmap kept their own predicates for correct and confident-wrong | Found in P9A.13 review (architecture) | Fixed (P9A.13): all read the shared classification |
| AI-043 | C | S | Medium | The right root cause found on too little evidence was labelled a confident mistake | Found in P9A.13 review (architecture, semantics) | Fixed (P9A.13): an answer graded right is never a confident mistake |
| AI-044 | | S | Medium | A Code Lab solve after one failed submission never counted (0.85 × 0.75 < 0.7); unchanged solved code resubmitted later counted as new evidence | Found in P9A.13 review (semantics) | Fixed (P9A.13): a pass counts; identical passing code is assisted |
| AI-045 | G | P | Low | The diagnostic counted skipped questions as gaps and "unsure" answers as confident | Found in P9A.13 review (semantics, UI) | Fixed (P9A.13) |
| AI-046 | F | P | Low | `next.ts` resolved a misconception by any later correct answer; the analytics by the latest | Found in P9A.13 review (architecture) | Fixed (P9A.13): the latest answer, as in the analytics |
| AI-047 | | P | Low | Essential objectives assessed only by a Code Lab exercise had no next action; Test Out cannot cover them | Found in P9A.13 review (semantics) | Fixed (Part 9B): an exercise target opens the exercise from the concept page, the daily plan and the coach links |
| AI-048 | | D | Medium | The P9A.6 commit replaced `incidentEvidence.test.ts`, deleting its log and metric-window tests | Found in P9A.13 review (tests) | Fixed (P9A.13): restored; Part 9A tests moved to `incidentDiagnosis.test.ts` |
| AI-049 | | P | Medium | Retained rests on one delayed answer of any kind; familiar items reset the review clock; "beyond recognition" is a content tag; a same-item retry resolves a confident mistake | Found in P9A.13 review (learning science) | Open: recorded as limitations (LEARNING_SCIENCE §9, LEARNING_EVIDENCE_MODEL §6). Part 9B: a review clock kept going only by familiar questions is now shown on the concept page (`reviewClock`); the rules themselves are unchanged |

### AI-001: Demonstrated without coverage of the essential objectives (finding A)

- **Sources:** `src/domain/concepts/states.ts` `demonstrationGap`; `evidence.ts` `objectivesDemonstrated`, which is computed but not used by the state.
- **Reproduction:** in `hash-partitioning`, two automatic answers on items assessing only `hp-remap` (`distsys-scaling-001`, `sysdesign-scaling-005`) give **Demonstrated**. The essential objectives `hp-ring` and `hp-skew` have no answer at all. In `authentication-and-authorization`, two answers on `aa-object-level` give Demonstrated with 1 of 4 essential objectives covered.
- **Educational impact:** a learner and the coach read "Demonstrated" as covering the concept. It may cover a quarter of it.
- **Current:** the state ignores objectives.
- **Expected:** every essential objective that the curriculum can assess needs an independent correct answer. An objective with no assessment item is a curriculum limitation and is reported, not counted against the learner. Advanced objectives are reported separately and never block.
- **Inventory at baseline (P9A.4):** 44 of 208 concepts have no essential objective that has an item, 72 have one, 79 two, 12 three and 1 four. No essential objective is without an item.
- **Compatibility:** derived states change, and no fact changes. Some concepts move from Demonstrated to Learning. That is the intended correction.

### AI-002: blended grades count as automatic (finding B)

- **Sources:** `concepts/evidence.ts`, where the timeline flag is `self: grading.kind === 'self'`; the `demonstrationGap` rule "one not self".
- **Reproduction:** in `kafka-partitions-ordering`, two design attempts (blended, raw 0.75) on two designs give **Demonstrated**, with no automatically graded answer.
- **Current:** a design is 60 % learner self-assessment, yet it is treated as an automatic answer. An incident's aggregate is treated the same way.
- **Expected:** blended attempts never satisfy the automatic condition. Only a part that is checked automatically can give automatic evidence, and only for what that part checks.

### AI-003: one aggregate score credits every mapped objective

- **Reproduction:** `design-bank-transfer` maps to four concepts (`financial-invariants`, `row-locking`, `lost-update`, `optimistic-locking`). A single attempt at 0.72 gives an independent correct answer in all four.
- **Expected:**
  - A design gives self-assessed evidence of the objectives it maps.
  - An incident gives evidence of the capability each mapping assesses: diagnosis, mitigation, permanent fix or investigation.
  - The score no longer certifies everything the scenario touches.

### AI-004: overrides of structural checks

- **Source:** `lab/checks.ts` `summarizeChecks`, which removes overridden checks from both numerator and denominator.
- **Reproduction:** three required checks with one passed give 1/3. Overriding the two failures gives 1.0. The override ("My design handles this differently", `LabPage.tsx:703`) is the learner's own claim, yet it raises the *automatic* part.
- **Expected:** an override is shown as a self-declared exception. It does not count as an automatic pass for evidence, and the score shows it separately.

### AI-005: capacity answers editable after lock and reveal

- **Source:** `LabPage.tsx:579,595`. Only per-step `capacityLocked` disables an input, and `CapacityPanel` renders in every phase.
- **Effect:** after the reveal, with the reference visible, a step not yet locked can still be answered and earns automatic capacity credit.
- **Expected:** capacity answers lock with the baseline and at the reveal. An answer given after the reference was shown is not automatic evidence.

### AI-006: re-saving a design moves its evidence date

- **Source:** `LabPage.tsx:952-964`: `id = ws.attemptId ?? newId()`, `answeredAt = now` on every save. The button says "Update the saved result".
- **Effect:**
  - A re-save days later makes the old work look recent: it resets "needs review" and can create a "delayed" correct answer.
  - Rubric ticks can be raised after the reveal and saved over the original.
- **Expected:** the evidence date of a design attempt is its first save. A later update is recorded as an update and never becomes delayed evidence.

### AI-007: guided Studio mode is not assistance

- **Source:** `studio/stages.ts:281-301` (`recordedMode`); `response.studioMode`, read by nothing that derives evidence.
- **Expected:** a design done in guided mode, or after guidance was shown, is assisted practice.

### AI-008: wrong root cause, correct incident (finding C)

- **Reproduction:** in `hikari-pool-exhaustion`:
  - the three key steps give investigation 30;
  - hypothesis `pool-too-small` (wrong) gives 0;
  - mitigation `disable-feature` gives 20;
  - all four fixes give 20.

  That totals raw 0.70 with `grading.correct = false`. Yet `isCorrect` and `evidenceCorrect` are true, and `db-connection-pool`, objective `dbpool-exhaustion` (troubleshooting), gets a correct answer.
- **Expected:**
  - Diagnosis evidence requires the root verdict.
  - Mitigation and fix are credited as their own capabilities.
  - The aggregate score stays for display.
  - Learner feedback says "mitigated well, diagnosis needs work".
- **Compatibility:** all four values can be recomputed from the stored run (`response.steps`, `hypothesisId`, `mitigationIds`, `fixIds`) at the same `itemRev`, so no data needs migrating.

### AI-009: incident starting hypotheses

- **Source:** `Notebook.tsx:305` "Show common starting hypotheses" (some are wrong); `response.startersShown`.
- **Assessment:** these are generic and, as the page says, partly wrong. They are a hint about where to look, not the answer, and the root cause is still chosen from the scenario's list. **Policy:** they count as a hint for the diagnosis capability only.

### AI-010: hints and independence (finding D)

- **Sources:** `scoring.ts:classifyAttempts`, which ignores `hintsUsed`; `HINT_FACTOR` 0.75.
- **Reproduction:** one hint with "knew" scores 0.75 and is independent. Two hinted answers give Demonstrated in `object-equality-hashing`.
- **Expected:** an answer given with a hint is assisted practice. It keeps its practice score, mastery discount and review grade, but it is never independent evidence. The Academy cannot see outside help and does not claim to.

### AI-011: a hinted correct answer counted as a confident mistake

- **Source:** `isConfidentWrong` = `!evidenceCorrect && effectiveConfidence === 'knew'`. Two hints give 0.5625 < 0.7, so a correct answer becomes a "confident wrong".
- **Expected:** a confident mistake is a wrong answer.

### AI-012 and AI-013: "shown" in specializations and paths (finding E)

- **Sources:**
  - `specializations/progress.ts:23,43` and `concepts/paths.ts:26` use `hasIndependentSuccess`;
  - `next.ts:128` uses it for prerequisite gaps;
  - `SpecializationPages.tsx`, `PathPages.tsx`, `ConceptGraph.tsx`, `ConceptPage.tsx`, `HandbookViews.tsx` and `LessonPage.tsx` say "answered correctly".
- **Reproduction:**
  - One correct answer counts a concept "shown" while its state is Learning.
  - A self-rated recall ("my recall matched") counts as success even when the choice answered after it was wrong.
- **Expected:** one definition of "shown" across the application, the concept state. The weaker fact remains as "correct so far", labelled as such.

### AI-014: path practice steps

- **Source:** `paths.ts:31`, which reads `history.lastCorrect`, the last attempt of any kind, with `isCorrect`.
- **Effect:** a guided or hinted correct answer marks the step done.
- **Expected:** a practice step is done when its last independent attempt is correct by the evidence rule.

### AI-015, AI-016, AI-017: misconceptions (finding F)

There are four predicates:
- `isConfidentWrong` (concept evidence);
- `summarize().misconceptions` (`selectors.ts:172`: all attempts, dependent repeats included);
- the weakness trainer (`weakness.ts:78`: the last attempt, any);
- `roadmap.ts:124`.

`next.ts:110` fires on any past `confidentWrong` when the latest answer is wrong, although its comment says the latest answer.

Resolution is `confidentMistakesByItem`: one later independent correct answer on the same item resolves it. The reproduction gives one correct answer a day later on the same question.

**Expected:**
- One predicate.
- A confident mistake is resolved only by a later independent, unassisted correct answer on the same objective.
- The UI distinguishes "corrected once" from absence of evidence.

Not every wrong answer is a misconception: only a wrong answer given with "I knew it" is counted, as today.

### AI-018: Test Out repeats the Demonstrated rule

- **Source:** `testOut.ts:156-210`, the outcome ladder.
- **Expected:** it uses the same rule as the concept state, through one function.

### AI-019: diagnostic sampling and report (finding G)

- **Reproduction:** a 40-question diagnostic asks at most 3 questions per module. A module answered 1/1 correctly is reported with no gap, and the UI writes "no gaps found".
- **Assessment:**
  - Two or three questions cannot support a claim about a module of dozens of concepts.
  - The report page does warn ("treat this as a map of where to look"), but "no gaps found" contradicts that warning.
  - With 1 to 3 items per module, the "unseen" bonus in `pickSpread` dominates the difficulty mix.
- **Expected:** the report states the sample per module, says what cannot be concluded, never says "no gaps" from fewer than a stated number of answers, and offers a focused follow-up.

### AI-020: diagnostic answers as evidence (rejected as a defect)

A diagnostic answer is unassisted and independent. Counting it as evidence is legitimate. The defect is in the *report's* breadth claims (AI-019).

### AI-021 to AI-025: study plans and goals (finding H)

- **AI-021** (`studyPlan/validate.ts:359`). `covered` starts from `intent.focusConcepts`, so naming a prerequisite as a focus concept silences its warning with no evidence. Reproduced with the seven-day example.
- **AI-022.** Only `not-assessed` and `learning` count as missing. `needs-practice` passes.
- **AI-023** (`studyPlan/progress.ts:145-147`). A required activity waits for *optional* prerequisites, and optional activities satisfy required ones.
- **AI-024.** `cloud-platform-engineering` has no `goalId`, so "Use as my learning goal" never appears for it. It is the only specialization without one.
- **AI-025.** `ROLE_MAX_LEVEL` is 4 for Senior, Lead and Staff, and `targetRole` affects nothing else. Differentiating roles is a planner redesign, outside evidence integrity. It is recorded for a later phase.

### AI-026 to AI-030: naming and documentation

- **AI-026.** `mastery.ts:211` names "highest difficulty with quality ≥ 0.75" `demonstrated`.
- **AI-027.** ALGORITHMS §9 says an objective is demonstrated after one independent correct answer, "weak on purpose", while the UI's Demonstrated is the §13 state.
- **AI-028.** ROADMAP lines 160 to 173 still list 7A as postponed.
- **AI-029.** `REVIEW_AFTER_MS` and `REVIEW_AFTER_RETAINED_MS` are in `states.ts`, and the scoring page restates the state rules as prose with the numbers typed in.
- **AI-030.** `isCorrect` is plain accuracy. That is acceptable for accuracy statistics, but it is also used to complete path practice steps and in the diagnostic report.

### AI-031 to AI-033: to verify

- **AI-031.** In `sync/merge.ts:351`, three-way merge takes the changed side when the base equals the other side. An integrity conflict therefore needs both devices to re-save the same design differently since the last sync. To be tested in P9A.11.
- **AI-032.** Playwright has Desktop Chrome and Firefox projects only.
- **AI-033.** Reviews are capped at `dailyReviewCap` (30) and come before new material. Whether they can displace progression on every day is tested in P9A.10.

## 4. Contradictions between documentation, labels and code

| Where | Says | Code does |
| --- | --- | --- |
| `SpecializationPages.tsx:73` and others | "answered correctly in independent attempts" | one correct answer in any dimension, a self-rated recall included |
| `next.ts:6` (comment) | the misconception rule needs the latest answer to be a confident mistake | any past confident mistake (AI-016) |
| ALGORITHMS §9 | objective demonstrated after one correct answer | the UI state needs more (AI-027) |
| ALGORITHMS §13 and `ScoringPage` | "at least one graded automatically" | blended counted as automatic (AI-002) |
| `ReportPage.tsx:150` | "no gaps found" | after 1 or 2 questions (AI-019) |
| `LabPage.tsx:1021` | "Update the saved result" | moves the evidence date (AI-006) |
| `incident/score.ts` header | "a learner's own hypothesis is reported separately" | the aggregate still decides correctness (AI-008) |

## 5. Missing regression tests at baseline

There were no tests for:
- hints and independence;
- blended answers in the Demonstrated rule;
- objective coverage;
- incident capability outcomes;
- design re-save semantics;
- `stageProgress` and `stepStatus` (no direct tests);
- diagnostic report wording against sample size;
- study-plan focus concepts;
- misconception resolution;
- synthetic learner profiles.

## 6. Historical compatibility risks

- No conclusion is stored, so correcting a policy changes derived states for existing history without touching a fact. The coach projection is rewritten at the next sync.
- **Old design attempts:**
  - carry no `updatedAt`, so whether they were re-saved is unknown;
  - carry no capacity lock times, so whether a capacity answer was given after the reveal is unknown;
  - carry `studioMode` from Part 7A onwards. Earlier ones have none, so their assistance is unknown.

  Unknown is reported as unknown. It is never assumed to be a success or a failure.
- **Old incident attempts** carry the full run, so capabilities can be recomputed. A run without `hypothesisId` has no diagnosis.
- **Attempts on a revised item** (`itemRev` changed) are already dropped by `replay.ts`.
- **Coach contract:** the deployed MCP function validates the stored context with a strict schema (v1). Adding a field without redeploying the function would make it reject the context, so Part 9A keeps the shape.

## 7. Recommendations in priority order

1. **One per-attempt evidence classification:** assistance, method, capability and novelty. It is used by every consumer, with no second definition. (AI-002, 008, 010, 012, 015, 018)
2. **Hinted, revealed and guided attempts are assisted** for evidence. (AI-010, 011, 007, 009)
3. **Blended attempts never count as automatic.** Incident evidence follows the capability each mapping assesses. Designs give self-assessed evidence. Overrides are self-declared. (AI-002, 003, 004, 008)
4. **Objective coverage in Demonstrated,** with inventory gaps reported as curriculum limitations. (AI-001)
5. **One "shown"** for specializations, paths, next actions and study plans. (AI-012, 013, 014)
6. **Studio integrity:** capacity locks, a stable evidence date, mode as assistance. (AI-005, 006, 007)
7. **Misconceptions:** one predicate and a stricter resolution rule. (AI-015, 016, 017)
8. **Diagnostic:** sample sizes stated, no "no gaps" from tiny samples, a focused follow-up. (AI-019)
9. **Study plans and goals.** (AI-021 to 024)
10. **Documentation and constants.** (AI-026 to 029)

### Retention audit (P9A.7)

- **Elapsed time.** Every interval (18 hours, 7, 21 and 56 days) is a difference of timestamps in milliseconds, never a calendar difference, so time zones and daylight-saving changes do not move them. A test crosses the European spring change. The day rollover hour of the daily plan does not enter the evidence model.
- **Long sessions.** An answer is dated by `answeredAt`, not by its session, so a session spread over days dates each answer when it was given. Designs keep the date of their first save while a re-save does not change their verdict (P9A.5, AI-041).
- **Revisions.** `replay` drops attempts made on an older revision of an item, because they answered a different question. A content revision can therefore remove evidence and move a concept back to learning. This is intended and stays; the learner sees the item as unanswered.
- **Origin of the gap (AI-034).** Fixed: retention is measured from when the concept was demonstrated; since the P9A.13 review, counted again after each wrong answer (AI-038).
- **Intervals.** Unchanged. The spacing literature (LEARNING_SCIENCE.md) supports delays of days to weeks as a test of retention, but not these particular values. They stay engineering choices.

## 8. Independent review (P9A.13)

Seven reviewer agents (AI subagents, not humans) each reviewed one area against the code of the
branch, with a common brief that gave them the code and the documents but not this audit's
conclusions, and asked for counterexamples:

| Area | Scope | What it ran | Limits it stated |
| --- | --- | --- | --- |
| Domain architecture | classification, evidence, states, next actions, Test Out, summaries, Studio and incident attempts, layering | 4 scratch probes; an import-cycle scan (0 cycles in 693 files) | the MCP guide, UI rendering and e2e tests not checked; performance by inspection |
| Assessment semantics | correctness rules, states, diagnostic, exercises, incidents | probes on real content in a scratch copy | design scoring internals, sync ordering and UI rendering not checked |
| Learning science | LEARNING_SCIENCE, the evidence model and their claims; citations | citation checks against Crossref and OpenAlex | could not judge content quality; no outcome data |
| Content mappings | the semantic inspection, the coverage report, a new sample of 46 mappings | read items against objective text | a sample, not the whole bank |
| Persistence and sync | re-saves, merge, export and import, versions | read the code | no live sync service |
| UI consistency | labels, pages, Test Out, summaries, diagnostic | read the pages | no visual rendering |
| Tests | the Part 9A suites, their assertions and gaps | read the suites | judged tests, not behaviour |

Confirmed findings were reproduced and fixed, or recorded (AI-036 to AI-049; the content
finding is under AI-035). Nothing in this branch was reviewed by a human.

