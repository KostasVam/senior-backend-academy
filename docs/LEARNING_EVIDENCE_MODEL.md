# Learning evidence model

Part 9A (P9A.2, P9A.3). This document defines what one recorded attempt can be evidence of, and
how the Academy turns attempts into statements about a learner's knowledge. It is the reference
for `src/domain/evidence/classify.ts`, `src/domain/concepts/evidence.ts` and
`src/domain/concepts/states.ts`. The findings it answers are in
[ASSESSMENT_INTEGRITY_AUDIT.md](ASSESSMENT_INTEGRITY_AUDIT.md).

The model is deterministic and explainable. It is an engineering policy, not a validated
psychometric instrument: thresholds are design choices stated with their reasons, and where the
Academy cannot know something (help the learner got outside the application, for example) the
model says so instead of guessing.

## 1. Principles

1. **Facts stay facts.** Attempts are stored as they happened and never rewritten. Every
   statement below is derived again from the stored attempts each time, so a change to the
   policy applies to history without a migration, and an old export imports unchanged.
2. **One classification.** Each attempt is classified once, by one module. Concept states,
   paths, specializations, projects, lessons, the planner, analytics, the weakness trainer, the
   roadmap, Test Out, session summaries and the Coach context all read that classification.
3. **Practice and evidence are different questions.** The practice score of an attempt (mastery,
   spaced repetition) rewards effort and partial knowledge. Evidence asks a stricter question:
   what does this attempt show the learner can do on their own? An attempt can earn practice
   credit and still not be evidence.
4. **Absence of evidence is not a failure.** A concept without answers is "not assessed". A
   requirement the curriculum cannot assess is reported as a limitation of the curriculum.

## 2. Dimensions of an attempt

| Dimension | Values | Source |
|---|---|---|
| Activity | question, exercise, design, incident, flashcard | `itemKind` |
| Method | automatic, executable, self, design, incident | `methodOf` |
| Assistance | none, hint, guided, repeat, starters; plus *unknown* | `recordedAssistance`, the repeat window |
| Novelty | first attempt on the item, or a later one | `first` |
| Outcome | correct or not, by the rule of the method | `correctFor` |
| Confidence | knew, uncertain, guessed, did-not-know | stored; a correct "did-not-know" counts as a guess |

Flashcards are self-rated recall practice. They feed spaced repetition and are never concept
evidence.

### 2.1 Method

| Method | Attempts | Counts as automatic |
|---|---|---|
| automatic | choice, matching, ordering, numeric and other auto-graded questions | yes |
| executable | Code Lab exercises, graded by tests | yes |
| self | open questions graded by the learner's rubric | no |
| design | System Design Studio: 40% automatic checks, 60% the learner's rubric | no |
| incident | incident simulator | no |

A design's automatic part (capacity estimates and graph checks) is real, but the score is one
number for the whole design, and most of it is the learner's own judgement. Treating the whole
score as automatic was finding AI-002. A design is therefore evidence of the learner's own
reasoning, labelled as such.

### 2.2 Assistance

| Assistance | Recorded by | Effect on evidence |
|---|---|---|
| hint | `hintsUsed > 0` | assisted |
| guided | lesson stage `guided`; Studio `studioMode: 'guided'` | assisted |
| repeat | started within 18 hours of feedback on the same item | assisted |
| starters | incident `startersShown` (common starting hypotheses) | assisted |
| unknown | a design saved before its mode was recorded | reported, not assumed |

An assisted attempt is shown to the learner and counted as assisted. It never counts as an
independent answer. Revealing an answer is not assistance of the attempt: a revealed attempt is
an honest "did not know" and is never correct.

Hints keep their effect on the practice score (0.75 per hint, floor 0.5) and on spaced
repetition (grade 3). Only concept evidence changed. The reason: a hint changes what the answer
shows (the learner recognised the answer after a clue), but it is still useful practice.

What the Academy cannot see: a search, a book, a colleague, an AI assistant. The model makes no
claim about them; "independent" means "no assistance the Academy recorded".

### 2.3 Outcome

| Method | Correct when |
|---|---|
| automatic | not revealed, fully correct (`grading.correct`: partial credit is not a correct answer), and the score after confidence and hints is at least 0.7 (`DEMONSTRATED_SCORE`) |
| executable | not revealed, and the tests passed; submitting the same passing code again is assistance (`resubmitted`) |
| self | not revealed, and the score after the 0.85 self-assessment cap is at least 0.7 |
| design | not revealed, and the score with overridden checks counted as failed is at least 0.7 |
| incident | the root cause was found (`grading.correct`), with at least half of the scenario's key evidence collected (`DIAGNOSIS_KEY_EVIDENCE_SHARE`) |

- **0.7.** A confident correct answer scores 1, an uncertain one 0.75, a guess 0.25. The
  threshold admits confident and uncertain correct answers and never a guess. With one hint a
  confident answer scores 0.75, which is why hints had to be handled as assistance rather than
  by the score (AI-010). Since the P9A.13 review an automatic answer must also be fully
  correct: a multi-select with the right options plus one distractor scored 0.75 and counted.
  A Code Lab solve after failed submissions counts: those failures are iteration against test
  feedback, and the confidence recorded for them is set by the page, not chosen by the learner.
- **Design overrides.** "My design handles this differently" is the learner's own claim. The
  Studio still shows it, labelled self-declared. For evidence the check counts as failed
  (AI-004).
- **Incident diagnosis.** A good mitigation does not make a wrong diagnosis right. An incident
  run with a wrong root cause and good mitigation can score 0.70 overall; it is not a correct
  answer (AI-008). The aggregate score is still shown in the incident's own report. Picking the
  right hypothesis without having looked at the key evidence is not a diagnosis either.
  Key steps are the scenario's steps marked `key`, each with the steps that substitute for it.

### 2.4 Confident mistakes

One definition (`isConfidentMistake`), used by concept evidence, analytics, the weakness trainer,
the roadmap, next actions, Test Out, session summaries and the Coach context:

> an independent, not revealed, wrong answer, given with "I knew it", on an item the learner did
> not grade themselves.

A mistake is **resolved** when the latest independent answer on the same item is correct.
Independence already excludes a retry within 18 hours of the feedback and a retry with a hint,
so reading the explanation and answering again at once never resolves a mistake.

The next-action rule `misconception` fires when the latest answer on the concept is wrong and a
confident mistake on it is unresolved.

## 3. From attempts to concept statements

### 3.1 Concept evidence (`concepts/evidence.ts`)

Each attempt on an item the registry maps to a concept counts for that mapping's objective and
dimensions. Per concept the evidence keeps:

- per dimension: independent and assisted counts, correct answers, distinct correct items,
  self-assessed answers, confident mistakes, the latest result;
- per objective: independent and assisted counts, distinct correct items, distinct correct
  items graded automatically, the latest result;
- a timeline of independent answers with their method and whether each was automatic.

A self-rated recall before a choice question is recall evidence of its own, always
self-assessed. It is not a correct answer on the concept (AI-013): the choice answer is.

### 3.2 States (`concepts/states.ts`)

| State | When |
|---|---|
| not-assessed | no independent answer |
| learning | assisted answers only, or correct answers that do not yet meet the demonstrated rule |
| needs-practice | the latest independent answer is wrong |
| demonstrated | the rule below holds |
| needs-review | demonstrated or retained, and the last correct answer is old |
| retained | demonstrated, and correct again at least a week after it was first demonstrated, on a question not seen before |

**Demonstrated** requires all of:

1. the latest independent answer is correct;
2. correct independent answers on at least two distinct items (one answer can be lucky);
3. at least one of them beyond recognising an option;
4. on **every essential objective the curriculum can assess** (an essential objective with at
   least one mapped item), the latest independent answer is correct. A later wrong answer on an
   objective undoes it until that objective is answered correctly again; a correct answer on
   another objective does not cancel it (added after the P9A.13 review);
5. at least one correct answer graded automatically or by tests, when the concept has such an
   item.

Conditions 4 and 5 are waived where the curriculum cannot meet them, and the waiver is shown as a
limitation of the curriculum. Non-essential objectives without an answer are counted
(`coverage.othersUntested`) and never block.

| Threshold | Value | Where |
|---|---|---|
| repeat window | 18 h | `INDEPENDENCE_WINDOW_MS` |
| retention gap | 7 days | `RETENTION_GAP_MS` |
| demonstrated needs review | 21 days | `REVIEW_AFTER_MS` |
| retained needs review | 56 days | `REVIEW_AFTER_RETAINED_MS` |

All are in `src/domain/constants.ts`. They are engineering choices; `LEARNING_SCIENCE.md` gives
the research they are inspired by and what that research does not settle.

### 3.3 Shown

**Shown** means demonstrated, needs review or retained (`SHOWN_STATES`). It is the one meaning of
"shown" in every progress view: knowledge paths, specializations, projects, lesson prerequisites,
the concept graph and the handbook. `conceptShown` gives the same answer as the full state
without the retention analysis, and a test checks the two agree on every concept.

The three-way status of those views:

| Status | Label | Meaning |
|---|---|---|
| shown | Shown | demonstrated, retained or due for review |
| tried | Not shown yet | independent answers, but the concept is not shown |
| none | No evidence yet | no independent answer |

"Correct so far" (`hasIndependentSuccess`: some independent correct answer) is weaker. It is
used only where that is the question, and labelled as such.

A practice step in a path is shown when the latest independent answer on that item is correct by
the rule of its method. A hinted answer or a repeat leaves it at tried.

### 3.4 Test Out

Test Out uses the same rule: when every answer in the test is correct, the concept is
demonstrated only if the demonstrated rule holds over everything answered so far. Item selection
prefers items on essential objectives not yet shown, inside its recall, mechanism, application
and misconception slots, and uses any places left for uncovered essential objectives. Hinted
answers and repeats are not independent evidence in a test either.

## 4. Worked examples

All examples use real curriculum items; each is a test in `tests/unit/integrity/findings.test.ts`
or `tests/unit/states.test.ts`.

1. **Two answers on one objective.** `hash-partitioning` has three essential objectives. Correct
   answers on `distsys-scaling-001` and `sysdesign-scaling-005`, both on `hp-remap`, give
   *learning*: "1 of 3 essential objectives shown so far."
2. **Covering the objectives.** `java-hashmap` has three essential objectives with questions.
   Correct answers on `collections-map-001` (jh-put), `collections-choice-004` (jh-order) and
   `collections-map-002` (jh-keys) give *demonstrated*, with a delayed check due a week later.
3. **Designs alone.** Two designs scoring 0.75 that map to `kafka-partitions-ordering` give
   *learning*: they are correct so far, but self-assessed, and the concept has automatically
   graded questions.
4. **A wrong diagnosis.** In `incident-hikari-pool-exhaustion`, the full investigation, the
   hypothesis "pool too small", the right mitigation and every fix score 0.70. The diagnosis is
   wrong, so it is not a correct answer for `db-connection-pool`. The same run with the right
   root cause is correct. The right root cause chosen after looking only at Kafka is not.
5. **Hints.** Correct answers with one hint each on `java-contracts-001` and `-007` give
   *learning*: "Only assisted answers so far". The practice score (0.75) and the review schedule
   are unchanged.
6. **One answer.** One correct answer on `hash-partitioning` is "correct so far": the concept is
   *not shown yet* in paths and specializations.

## 5. Synthetic learners

Fourteen synthetic histories on real curriculum items check the model end to end
(`tests/unit/learners/profiles.test.ts`, with the builder in `tests/unit/learners/builder.ts`).
Each row gives the history, what the Academy should conclude, and what the tests check it does
conclude: the state and reason shown on the concept page, the next-step rules the concept page
and the daily plan use, and the Coach context entry. "Actual" is what the tests assert, so a
change that breaks a row fails the suite.

| # | Learner | History | Expected and actual conclusion | Concept page, plan and Coach |
|---|---|---|---|---|
| 1 | Beginner | nothing | Not assessed; never weak | "No evidence yet"; the next step is to start (`no-evidence`); no repair in the plan; the Coach sees insufficient evidence and no weakness |
| 2 | Experienced engineer | one Test Out on `db-connection-pool`, all correct | Demonstrated in one sitting | Shown; Coach state `demonstrated` |
| 3 | Memorizer | the same question right on six days; then, once demonstrated, a familiar question ten days later | Learning (one distinct question), no transfer; the later answer is `same-item` and not retention | Not shown; "Not enough evidence" |
| 4 | Hint-dependent | the demonstration set, each with one hint | Learning: assisted only. Mastery still counts the answers with the hint factor | "Only assisted answers so far…"; Coach counts all as assisted, none independent |
| 5 | Overconfident | three "I knew it" mistakes on two questions | Needs practice, with a misconception | First rule `misconception`; the plan includes repair; Coach `confidentWrong` 3 |
| 6 | Underconfident | the demonstration set, right but "unsure" | Demonstrated; calibration shows 100% accuracy when unsure | Shown; the calibration table states it |
| 7 | Generous self-grader | every automatic question on `idempotency` wrong, every self-graded one perfect | Not shown; essential objectives not covered | Coach counts the self-assessed answers apart |
| 8 | Weak architect | a design with every structural check passed and the rubric at 20% | Not demonstrated; the design objective is not shown; a design is never automatic | The timeline shows the design as `design`, not correct |
| 9 | Effective mitigator | `hikari-pool-exhaustion`: good mitigation, wrong root cause | Mitigation shown, diagnosis not shown; no diagnosis evidence | The incident debrief says so; `dbpool-exhaustion` not shown |
| 10 | Learner who forgets | demonstrated, then 22 quiet days; then wrong answers at day 30 | Needs review, then Needs practice | `retention-check` suggested; Coach state `needs-practice` |
| 11 | Learner who transfers | demonstrated, then an unseen transfer question 8 days later | Retained, with `new-context` retention | Coach retention lists `new-context` |
| 12 | Returning learner | an answer to an earlier revision of a revised question | The answer stays stored but no longer counts; Not assessed | `no-evidence`: a fresh check is offered |
| 13 | Limited material | `java-hashmap`, whose essential objectives have one question each; and an essential objective with none | Demonstrated; the missing question is named as a curriculum gap and does not block | The limitation is listed with the state |
| 14 | Multi-device | two devices' answers merged in either order, then exported and imported | The same state in every order | Identical states |

Boundary tests (`tests/unit/learners/invariants.test.ts`) check each threshold on both sides:
the 0.7 self-graded score and full correctness for automatic answers, the 18-hour window, the 7-day retention gap from the demonstration, and the
21- and 56-day review intervals. Metamorphic tests check that reading lessons, adding a hint,
revealing an answer, repeating a question at once, answering another concept, changing the goal,
replaying, or marking a project complete never raises a conclusion. The incident and re-saved
design cases are in `tests/unit/integrity/findings.test.ts` and `tests/unit/lab/designAttempt.test.ts`.

## 6. Limitations

- **Unrecorded help** is invisible (§2.2).
- **Retention** is measured as a correct answer on the same concept, on a question not seen
  before, at least a week after the concept was demonstrated (`demonstratedSince`: counted again after each wrong answer, so a correct answer minutes after a lapse is not retention). It cannot tell remembering from re-deriving, and items of one
  concept are not parallel forms of equal difficulty.
- **Objective coverage depends on the mappings.** A wrong mapping makes the rule check the wrong
  thing. The coverage report (`ASSESSMENT_COVERAGE_REPORT.md`) lists the mappings and what was
  inspected.
- **Designs and incidents.** A design remains mostly self-assessed; the Academy has no grader for
  design reasoning and adds none in this phase. An incident's diagnosis is checked against the
  scenario's key evidence, not against the learner's reasoning text.
- **Thresholds** (0.7, 18 h, 7, 21 and 56 days, half the key evidence) are policy, not
  measured properties of learning.
- **Old attempts.** Designs saved before the Studio recorded its mode are classified with
  unknown assistance and counted as independent, as they always were; the unknown is reported.
- **Recorded in the P9A.13 review, not fixed** (`LEARNING_SCIENCE.md` §9):
  - Retained rests on one delayed answer of any kind, a recognition item included.
  - A correct answer on a familiar item still resets the 21 and 56 day review clock.
  - "Beyond recognition" is a tag on the mapping, not the question format: a true/false item
    tagged *mechanism* counts.
  - A confident mistake is resolved by a correct retry on the same question a day later, which
    may show memory of the feedback.
  - The study window that keeps an answer from counting as retention sees lesson events only.
  - An essential objective that only a Code Lab exercise assesses is named in the next actions,
    but there is no direct action to open the exercise, and Test Out cannot cover it.
  - The diagnostic follow-up runs as practice with hints and does not update the diagnostic's
    conclusion.
- **Partial credit.** Since the P9A.13 review an automatic answer counts only when fully correct.
  Multi-select, ordering and fill-in items with one slip therefore count as wrong for evidence
  while keeping their partial practice score.
