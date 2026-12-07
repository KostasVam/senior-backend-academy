# How scores, mastery and scheduling work

Every number on this page is defined in `src/domain/constants.ts`. The in-app page
"How scores work" (`/analytics/scoring`) renders the same constants, so the two cannot
drift apart. All scores are **learning indicators**. They are not predictions of how an
interview will go.

The stores keep only raw facts: attempts, sessions, bookmarks and notes, design
workspaces, and settings. Review schedules, mastery and analytics are computed by
replaying the attempt history (`src/domain/replay.ts`). A change to a formula therefore
applies to all past data, and merging an imported file is just another replay.

## 1. One attempt

**Confidence** is chosen before feedback is shown: _Sure_, _Uncertain_, _Guessing_ or
_Don't know_.

| Grading                                                | Attempt score                                              |
| ------------------------------------------------------ | ---------------------------------------------------------- |
| Automatic (choice, ordering, numeric, line selection…) | correctness × confidence factor × hint factor              |
| Self-assessed (open answers, rubric ticks)             | rubric fraction × 0.85                                     |
| Blended (design lab, incident)                         | the blended score as computed by the lab or incident model |
| Answer revealed ("I don't know: show the answer")      | 0                                                          |

- Confidence factor: Sure 1.0, Uncertain 0.75, Guessing 0.25, Don't know 0.
- If you say _Don't know_ and then answer correctly, the answer counts as a guess (0.25).
  A correct guess is never treated as understanding.
- Hint factor: each hint multiplies the score by 0.75, down to a floor of 0.5.
- Partial credit:
  - **Multiple choice:** (correct picks − wrong picks) ÷ number of correct options, floored at 0.
  - **Line selection:** scored the same way.
  - **Fill in the blanks and matching:** the share of blanks or pairs that are right.
  - **Ordering:** the share of item pairs in the right relative order (concordance).
  - **Numeric:** full credit within a stated percentage of the expected value, and half
    credit within a stated factor (for example between half and double).
- Open answers combine the main rubric (60%) with any follow-ups you answered (40%,
  scored by the key points you tick). If you answered no follow-ups, only the main rubric
  counts.

## 2. Independent evidence

An attempt that comes less than **18 hours** after you last saw feedback on the same item
is a _repeat_. A repeat shows in repeat accuracy, but it does not count toward mastery or
change the review schedule. The window restarts at every feedback, so answering the same
question over and over in one evening adds nothing.

An attempt made in a lesson's **guided practice** step is never independent, whenever it is
made: hints and support were on screen. It is recorded like a repeat (assisted practice).

When an item's answer key changes, its `rev` goes up. Attempts made against the older
`rev` stay in your history but stop counting toward mastery.

## 3. Mastery

Mastery is computed per **subtopic** and then rolled up per module.

For each item you have attempted:

- **Quality**: the weighted mean of its last three independent attempt scores, newest
  first, with weights 0.6, 0.3 and 0.1.
- **Freshness**: 2^(−age ÷ half-life), where age is the days since the last independent
  attempt. The half-life is twice the item's current review interval, clamped between 21
  and 120 days.
- **Weight** by difficulty: foundational 1, intermediate 2, advanced 3, expert 4.

For a subtopic:

- **Target** = min(total weight of its items, 16).
- **Evidence** = min(1, Σ weight × freshness ÷ target). This is how much of the subtopic
  has been tested, recently.
- **Proficiency** = Σ weight × freshness × quality ÷ Σ weight × freshness. This is how
  well you did on what was tested.
- **Mastery** = proficiency × evidence.

Repeating one foundational question perfectly gives a proficiency near 100% but evidence
of at most 1 ÷ 16 ≈ 6%, so mastery stays near 6%. A unit test covers this case
(`tests/unit/mastery.test.ts`).

**States**, checked in this order:

| State          | Rule                                             |
| -------------- | ------------------------------------------------ |
| No content yet | the subtopic has no items                        |
| Untested       | no item attempted. This is not the same as weak. |
| Thin evidence  | evidence < 0.25                                  |
| Weak           | proficiency < 0.5                                |
| Strong         | proficiency ≥ 0.75 and evidence ≥ 0.6            |
| Developing     | everything else                                  |

A subtopic is also marked **stale** when evidence lost to time reaches 0.3. Adding new
questions to a subtopic never deletes progress. It can lower evidence, because the
target may grow.

Module mastery is the mean of its subtopics that have content. Module proficiency is
the evidence-weighted mean over tested subtopics. Every view also shows the
**self-assessed share**: how much of the evidence rests on your own rubric ticks.

## 4. Spaced repetition

The scheduler is a variant of SM-2. Each independent attempt maps to a grade from 0 to 5:

| Outcome                                              | Grade                                  |
| ---------------------------------------------------- | -------------------------------------- |
| Wrong while sure                                     | 0 (the worst outcome: a misconception) |
| Wrong, or answer revealed                            | 1                                      |
| Correct but guessed                                  | 2                                      |
| Correct with a hint, or at least 80% correct         | 3                                      |
| Correct and uncertain                                | 4                                      |
| Correct and sure                                     | 5                                      |
| Self-assessed: rubric ≥ 0.85 / ≥ 0.6 / ≥ 0.3 / below | 5 (if sure) or 4 / 3 / 2 / 1           |
| Flashcards: Again / Hard / Good / Easy               | 1 / 3 / 4 / 5                          |

Each grade then sets the next interval:

- **Grades 4 and 5:** 1 day, then 3 days, then the previous interval × ease.
- **Grade 3:** previous interval × 1.2 (at least 1 day).
- **Grade 2:** 2 days, and the repetition count resets.
- **Grades 0 and 1:** 1 day, and the item counts as a lapse.

Ease starts at 2.5, stays between 1.3 and 2.8, and changes by −0.3, −0.2, −0.15, −0.14, 0
or +0.1 for grades 0 to 5.

The interval follows a few more rules:

- It never exceeds 60 days.
- With an interview date set, it never exceeds half the days remaining.
- An interval of 4 days or more gets a deterministic ±10% fuzz, so reviews do not bunch up.
- A success long before the due date does not lengthen the interval.
- Due dates fall on a study day that rolls over at 04:00 local time.

Flashcard grades affect only scheduling, never mastery.

## 5. Session builders

All builders are seeded, so a session can be reproduced from its seed.

**Diagnostic** (20, 40 or 60 items):

- Uses only auto-graded items of at most 3 minutes.
- Items are spread across modules, with a difficulty mix of 20/40/30/10% (foundational to
  expert).
- Avoids items you saw in the last 14 days where the pool allows.
- A 20-item run reports by domain, because 20 items cannot cover 21 modules. Larger runs
  report by module.
- A module with no automatically graded questions (only open, self-assessed ones) is listed as not assessed.

**Exam:**

- Uses auto-graded items with a difficulty mix of 10/35/40/15%.
- The time limit is the sum of the items' estimated times × 1.1, unless you set it.
- The deadline is absolute and survives a reload.

**Weakness trainer:**

- Candidates are ranked by:
  - misconception (wrong while sure): 100
  - failed: 80
  - due for review: 60 to 80 by how overdue
  - guessed: 50
  - uncertain: 40
  - untested items in a tested subtopic: 30 to 60
  - untested subtopics: 35
- Quotas per session: failed 40%, due 25%, low confidence 15%, untested 20%. Unused
  share spills over by priority.
- At most 3 items per subtopic and 40% per module.
- Items seen in the last 18 hours are skipped.
- Each item shows why it was chosen.

**Mock interview** (30, 45 or 60 minutes):

- Uses open questions only, in this order: a warm-up, deep-dives aimed at weak or untested
  areas, a design question (45 and 60 minutes), and a behavioural question.
- Each block's budget is the question's estimated time plus 2 minutes per follow-up, with
  up to 3 follow-ups.
- The plan always fits the chosen duration. It prefers questions that fit, then trims
  follow-ups (never below one), then drops the last deep-dives.
- Questions used in the last 30 days are avoided.

**Recommendation** (the dashboard's "suggested next"), first rule that applies:

1. no diagnostic yet → diagnostic
2. 10 or more reviews due → weakness trainer
3. 3 or more open misconceptions → weakness trainer
4. a track stage not yet complete → that stage
5. no mock interview in 7 days → mock interview
6. otherwise → a timed exam

## 6. System Design Lab score

**Automatic part (40% of the score):**

- It averages two fractions:
  - **Capacity:** the steps graded within their tolerance bands.
  - **Structural checklist:** required checks passed plus anti-patterns avoided, divided
    by the number of required and anti-pattern checks.
- Recommended checks are shown but do not count.
- A check you mark "my design handles this differently" is left out.
- An empty diagram earns no checklist credit.

**Self-assessed part (60%):** the rubric fraction over all sections and failure scenarios,
capped at 0.85.

**Lab score** = 0.4 × automatic + 0.6 × 0.85 × self-assessed.

The structural checks see only component kinds and connections. They cannot judge the
reasoning behind a design, and the checklist panel says so. Every scenario's primary
reference design passes its own required checks and avoids its anti-patterns; a unit
test (`tests/unit/lab-incident.test.ts`) verifies this.

## 7. Incident score (100 points)

**Investigation (30 points):**

- Up to 20 points for the share of key diagnostic steps covered.
- 10 more if you covered all key steps before committing to a hypothesis.
- A key step is covered when you took it, or took a step the incident marks as another
  route to the same evidence. (Added with the Production Incident Lab in Part 5; incidents
  without such steps score exactly as before.)
- Minus 2 for each low-value or misleading step beyond the first two.
- Minus 5 if you went over the time budget.

**Root cause (30 points):** 30 for the root cause, 12 for a contributing cause, 0 for a
wrong one.

**Mitigation (20 points):**

- 20 × (the strength of your best pick ÷ the strongest available), where "resolves"
  counts 2 and "reduces" counts 1.
- Any harmful mitigation gives 0.

**Permanent fix (20 points):**

- Scored by the fixes you chose: root fixes count 2, defences 1.
- Any harmful fix gives 0.
- Without a root fix, at most 10.

Your written analysis is self-assessed against a checklist and shown separately.

**Judgment dimensions (not in the score):** the debrief also reports evidence quality,
root-cause reasoning, recovery verification and communication, each ticked against a
rubric (the incident's own, or a general one) by you or by someone acting as interviewer.
The hypothesis notebook, its revisions, the postmortem and its checklist are recorded but
never scored: changing your mind as evidence arrives is the method, not a fault.

## 8. Code Lab score

Running code is free and is never recorded. One attempt is recorded per sitting, at the
moment you either pass or reveal the solution:

- **Passed on the first submit:** raw score 1, confidence "knew".
- **Passed after failed submits:** 0.15 less for each failed submit, never below 0.4,
  confidence "uncertain".
- **Solution revealed:** raw score 0, recorded as "did not know".

The hint factor of section 1 applies on top. A sitting you leave without passing or
revealing records nothing.

Grading:

- **SQL:**
  - Your statements and the reference solution each run on freshly loaded tables. Before
    every run the session is reset: `DISCARD ALL`, every non-system schema dropped
    (event triggers first), and the output settings fixed (`TimeZone` UTC, ISO dates,
    `extra_float_digits` 1). Nothing one run does reaches the next, including the
    reference run that grades it.
  - The result sets are compared: same number of columns, same rows with the same
    multiplicity, and the same order when the task prescribes one. Column names are not
    compared.
  - Values are compared by PostgreSQL's own text output, never converted to JavaScript
    numbers or dates:
    - numbers lose only trailing zeros (`200.50` equals `200.5`);
    - timestamps keep their fractional seconds;
    - `timestamptz` is shown in UTC;
    - JSON is compared with sorted keys;
    - arrays are compared element by element.
  - For tasks that change data, the `check` query's result after your statements is
    compared instead. It runs after any transaction you left open is rolled back.
  - Some exercises have hidden data sets. "Submit" passes only if your result matches on
    every one, so a query that fits the visible data by accident fails. The message names
    the data set but does not show it.
- **Python:**
  - Each case evaluates a call in your code's namespace. Its expected value is a Python
    literal, parsed before your code runs, so names in your code cannot change it.
  - The comparison is strict: types must match exactly (a list is not a tuple, `1` is not
    `True`), floats match within a relative 1e-9, and an object's own `__eq__` is never
    trusted. A failed case says why, for example "returned a tuple where a list is
    expected".
  - Each run starts from the same state: builtins, standard streams, trace hooks, the
    recursion limit and modules your previous run imported are restored. Output is capped
    at 8,000 characters as it is written.
  - Example cases run with "Run"; all cases run on submit.

Grading is designed so that honest mistakes fail. It runs in the same tab as your code,
so it is not tamper-proof against deliberate cheating.

Exercises count toward the mastery of their subtopic like any other item (section 3).
`npm run content:exercises` runs every reference solution through the same engines and
grading code. It fails if:

- a solution does not pass, on any data set;
- a starter already passes;
- any **negative solution** passes. A negative solution is a known mistake recorded with
  the exercise, such as a wrong join type or a float used for money.

## 9. Concept evidence

Mastery (section 3) is per subtopic. Concept evidence is per registry concept and per
evidence dimension, so the application can say _what kind_ of evidence there is, not only
how much. It is derived from the same attempts and never stored
(`src/domain/concepts/evidence.ts`).

- Only attempts on items the registry maps to the concept count, and each counts only for
  the objective and the dimensions of its mapping.
- **Independent and assisted attempts are kept apart.** Repeats within 18 hours and guided
  lesson practice are counted as assisted, shown, and never used as independent evidence.
- **A correct answer** is an attempt scoring at least 0.7 after the confidence and hint
  factors of section 1. A guess (factor 0.25) never reaches it, and a revealed answer is
  never correct.
- An objective is **demonstrated** when it has at least one independent correct answer.
  This is a weak statement on purpose: one correct choice answer is not mastery, and the
  states that need more evidence (several items, delayed attempts) come with P4.6.
- An independent wrong answer given with "I knew it" is counted as a **confident error**,
  the strongest sign of a misconception.
- **Self-assessed evidence is counted separately** from automatically graded evidence.
- **Recall before options.** When a choice question is asked recall-first, the text the
  learner wrote before the options appeared is kept on the attempt. It counts as recall
  evidence only after the learner rates it against the explanation, and always as
  self-assessed. Only "my recall matched" counts as correct. "I don't know" counts as an
  independent recall attempt that was not correct. The choice that follows is graded as
  before.
- Flashcard reviews and opening a resource never count.

## 10. Lesson plan

A lesson is an ordered list of steps (`src/domain/lessons/engine.ts`). Every step stays
available; the engine only labels each one, with a one-sentence reason:

| Step                                         | Recommended when                                            | Optional when                   |
| -------------------------------------------- | ----------------------------------------------------------- | ------------------------------- |
| Prerequisites                                | some prerequisite concept has no independent correct answer | all have one                    |
| Quick check                                  | no independent attempt on any taught concept                | there is one                    |
| Explanation                                  | not every lesson objective is demonstrated                  | every objective is demonstrated |
| Diagram, worked example, guided practice     | not every objective is demonstrated                         | every objective is demonstrated |
| Summary                                      | never                                                       | always                          |
| Other recall, application and transfer steps | always                                                      | never                           |

- **Checkpoints** are the independent steps the lesson names as its completion criteria.
  They are always asked, even when the objectives are already demonstrated.
- **No evidence is not failure.** A prerequisite with no attempts and one answered wrongly
  get different reasons.
- **Which depth opens first:**
  - two or more independent wrong answers, and no correct one, on a taught concept: the
    foundational explanation;
  - every objective demonstrated: the refresher;
  - some demonstrated: the mechanism;
  - otherwise: the foundational explanation.

  The learner can switch depth at any time.

- **Progress** is derived from learning events (step completed, step skipped) and from
  attempts made from the lesson. Exercises, design scenarios and incidents open in their
  own players: an attempt on such an item made after the lesson started counts for its step.
  A lesson is **complete** when every checkpoint has an attempt. Completion is study
  activity: it adds no evidence of its own.
- **Learning events** (lesson started, step completed, example viewed, recall attempted,
  step skipped with an optional reason) are stored apart from attempts and never create
  evidence.

## 11. Test Out

Test Out is a short independent check on one concept, a lesson's concepts, a lesson's
missing prerequisites or a whole domain (`src/domain/concepts/testOut.ts`). It is for a
learner who believes they already know the material. Feedback is immediate and hints are
off.

**Selection.** For each concept, distinct questions mapped to it fill these slots, in order:

1. **recall:** a choice question asked recall-first, or an open question;
2. **mechanism:** a question mapped with the mechanism dimension;
3. **application:** a question mapped with application, troubleshooting or transfer;
4. **misconception check:** a question the learner once answered wrongly while sure of it;
   otherwise the unused question on the highest-level objective.

Free places are then filled with any other mapped question. Up to 4 questions are drawn for
one concept; with several concepts, up to 3 each and 12 in all. Questions answered in the
last 18 hours are left out, because their answers would not be independent.

**Outcome, per concept.** Only independent answers given in the test count:

| Outcome                                        | When                                                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Not assessed                                   | no independent answer on the concept in this test                                                   |
| Unfamiliar                                     | no correct answer (a correct guess is not correct)                                                  |
| Partially understood                           | some correct and some wrong                                                                         |
| Understood, not yet independently demonstrated | all correct, but one question only, or only recognising an option, or only self-assessed            |
| Demonstrated                                   | all correct, on two or more questions, at least one beyond recognition and one graded automatically |
| Retained                                       | demonstrated, and a correct independent answer on the concept at least 7 days before the test       |

A single correct choice answer never gives Demonstrated. A concept with fewer than two
questions cannot be demonstrated by Test Out, and the report says so. The outcome describes
the test, not the learner, and is not stored: the answers are, and they feed concept
evidence (section 9) like any other attempts, which is how they make lesson steps optional.

## 12. What to do next on a concept

Each concept page lists suggested activities, each with the rule that produced it and its
reason (`src/domain/concepts/next.ts`). In priority order:

| Rule             | When                                                                                                            | Suggests                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| misconception    | the latest independent answer was wrong although "I knew it"                                                    | the lesson's worked example, or the primer; never the same question again     |
| repeated-failure | two or more independent wrong answers, no correct one                                                           | the foundational explanation, or the primer                                   |
| prerequisite-gap | a wrong answer here, and a prerequisite with no correct answer                                                  | the prerequisite's concept page                                               |
| no-evidence      | no independent answer yet                                                                                       | Test Out (if there are two or more questions) and the lesson or primer        |
| objectives-open  | an assessable objective has no correct independent answer                                                       | a question on that objective not answered in the last 18 hours, or the lesson |
| narrow-evidence  | every correct answer only recognised an option                                                                  | a question mapped beyond recognition                                          |
| retention-check  | demonstrated, a week after the first correct answer, with no delayed evidence yet; or needs review (section 13) | a short Test Out, which prefers questions not seen before                     |

- **No evidence is not failure.** The no-evidence rule offers both paths, and its reason
  says so.
- **Confidence alone never counts:** only correct independent answers satisfy a rule.
- **Overrides:** "Not now" records a learning event with the rule and an optional reason.
  That rule is not suggested again for the concept for 7 days.
- The concept list shows each concept's first suggestion and its learning state (section 13).

## 13. Concept learning states

A concept's state is derived from its evidence (section 9) by `src/domain/concepts/states.ts`.
The thresholds are this application's policies, not scientific measurements, and the states
describe the evidence, not the person. Nothing is stored: changing a rule changes every state
on the next load.

The concept state is the first that applies:

| State          | When                                                                                                                                                                                                                       |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Not assessed   | no independent answer on the concept. Lack of evidence is not lack of knowledge.                                                                                                                                           |
| Learning       | assisted answers only (guided practice, repeats within 18 hours), or correct independent answers that do not yet meet the Demonstrated rule. The page then also shows "Not enough evidence".                               |
| Needs practice | the most recent independent answer was wrong, or a guess.                                                                                                                                                                  |
| Demonstrated   | the latest answer is correct, and the correct independent answers cover two or more distinct items, at least one mapped beyond recognition, and at least one graded automatically. The same rule as Test Out (section 11). |
| Retained       | Demonstrated, plus a delayed correct answer (below) on a question not seen before.                                                                                                                                         |
| Needs review   | Demonstrated and the last correct answer is 21 days old or more; or Retained and it is 56 days old or more.                                                                                                                |

**Per dimension** the state is judged on its own, so strong evidence of one kind never hides
missing evidence of another:

| State               | When                                                            |
| ------------------- | --------------------------------------------------------------- |
| Not assessed        | no independent answer of this kind                              |
| Learning            | assisted answers only                                           |
| Needs practice      | the latest independent answer of this kind was wrong or a guess |
| Not enough evidence | correct on one question only                                    |
| Demonstrated        | correct on two or more different questions                      |
| Needs review        | the last correct answer is 21 days old or more                  |

What this rules out:

- reading, opening or skipping never changes a state;
- one correct choice answer, a correct guess, or the same easy question repeated never gives
  Demonstrated;
- guided practice gives Learning, never more;
- a concept with no answers is Not assessed, never failed.

## 14. Delayed assessment

**A delayed correct answer** is an independent correct answer on the concept:

- given at least 7 days after the first independent correct answer on the concept;
- and not within 18 hours after a lesson that teaches the concept was opened or studied
  (`lesson-started`, `segment-completed` or `example-viewed`), so the reference answer was not
  just in front of the learner. Such answers are counted and shown as "after study", not as
  retention.

Each delayed answer is described by what was asked:

- **same item:** a question answered before (independently or not);
- **new item:** a question of the concept not answered before;
- **new context:** a question not answered before that the registry maps as transfer.

**Retained** needs a delayed answer on a new item or in a new context. A delayed answer only
on a familiar question is shown, but the concept stays Demonstrated: it may show memory of
that question rather than of the concept.

**Scheduling.** A week after the first correct answer, a Demonstrated concept without
delayed evidence gets the retention-check suggestion (section 12); so does a concept that
needs review. The check is a Test Out. Test Out leaves out questions answered in the last
18 hours and now puts questions never answered before first, so a delayed check uses new
questions where the concept has them.

**Old progress.** States are derived from the attempts already stored, so existing progress
gets a state without a migration. Nothing is invented: version 1 data has no learning events,
so no answer in it is marked "after study", and answers that were never given cannot become
delayed evidence.

## 15. Confidence calibration

Confidence is chosen before feedback. The analytics page counts automatically graded answers
whose answer was not revealed, by confidence and result:

- sure and correct;
- sure and wrong;
- unsure and correct;
- unsure and wrong;
- guessed and correct;
- guessed and wrong;
- "I don't know" (with a wrong or empty answer; with a correct answer it is a guess).

This is reported apart from correctness, as its own outcome. How each kind is used:

- **Sure and wrong** is the strongest sign of a misconception. It drives the misconception rule
  (section 12), the weakness trainer and the worst review outcome.
- **A correct guess** never counts as a correct answer for concept evidence (its score is
  0.25, below the 0.7 threshold).
- **Unsure and correct** counts as correct for concept evidence (0.75).

**Known tension.** In subtopic mastery (section 3) an unsure correct answer scores 0.75 where a
sure one scores 1.0, so claiming certainty can raise that score. The cost of a sure answer
that turns out wrong (a misconception flag, a shorter review interval) is meant to offset
this; the effect on honest reporting has not been measured. Concept states do not depend on
the difference.

## 16. Daily plan

`src/domain/plan/daily.ts` builds a short plan for one study day from the plan settings
(minutes, study days a week, goal, target role, priority technologies, foundations, preferred
activities, theory and practice balance) and the existing signals. It is computed from the
state at the start of the study day (`studyDayStart`), so answering questions during the day
does not reshuffle it.

**Candidates.** One per concept in the goal's scope, from the concept's first suggested
action (section 12):

| Kind                 | From                                                                                                                                                        | Usual target                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Repair               | misconception or repeated failure                                                                                                                           | the lesson's worked example or explanation, or the primer |
| Due reviews          | spaced reviews due at the start of the day, capped by the daily review cap                                                                                  | the weakness trainer                                      |
| Delayed check        | the retention-check rule                                                                                                                                    | a Test Out                                                |
| Independent practice | an open objective, or recognition-only evidence                                                                                                             | one question                                              |
| New concept          | no evidence yet                                                                                                                                             | the lesson, else Test Out or the primer                   |
| Foundations refresh  | a prerequisite with no correct answer under a concept answered wrongly (not with foundations set to skip); or, with foundations included, a level 1 concept | a Test Out where there are two or more questions          |
| Transfer             | an unseen transfer question on a demonstrated or retained concept                                                                                           | one question                                              |
| Topic practice       | the weakest subtopic (with content) of the goal's modules, priority technologies first                                                                      | a practice session                                        |
| Interview rehearsal  | an interview within 7 days, or rehearsal preferred                                                                                                          | a mock interview                                          |

New material respects the target role (junior: level 2, mid: level 3, senior and above: 4),
the goal's level limit, and relevance: specialist concepts are new material only when the goal
raises their relevance. Level 1 concepts are new material only with foundations included or for a
goal about foundations.

**Order.** Work postponed on an earlier day first; then repair; then reviews; then the rest in
the order of the balance setting, preferred kinds first:

- balanced: delayed check, practice, new concept, foundations, transfer, topic practice, rehearsal;
- more theory: new concept, foundations, delayed check, practice, transfer, topic practice, rehearsal;
- more practice: practice, delayed check, topic practice, transfer, new concept, foundations, rehearsal.

Within a kind: more relevant to the goal first, then lower level.

**Interview horizon.** Days until the interview come from an interview goal (1, 3 or 7 days) or
from the interview date for the custom goal.

- 1 day: no new material, no foundations, topic practice or transfer; only essential or expected
  concepts; rehearsal right after repair.
- 3 days or fewer: new material only for essential concepts; rehearsal after reviews.
- 7 days or fewer: only essential or expected concepts.

**Packing.** At most 1 activity for 15 minutes or less, 2 up to 30, 3 up to 60, 4 above, so a
short session stays one coherent piece of work. An activity is planned only if it fits what is
left. Reviews shrink to fit (at least 5 minutes, 1.5 minutes an item). A lesson can take what
is left (at least 10 minutes), because its place is kept. Up to 3 more activities are listed as
optional. Time estimates are rough: 3 minutes a question, 8 for a Test Out, 10 for a repair or
a primer, 12 for topic practice, 30 for a mock interview.

**Acting on the plan.** These are learning events with the activity's key. None of them is an
answer, and none creates evidence.

- **Skip**, with an optional reason: shown as skipped, and the time is not refilled.
- **Replace:** the activity leaves today's plan, and the next candidate takes its place.
- **Tomorrow:** shown as moved, and put first on later days while it is still a candidate, for
  up to 14 days.
- **Mark done:** only for a primer or a concept page, which the app cannot see being read.

Other activities are marked done from today's attempts and events: a lesson is started when a
step is completed today, and done when the lesson is; practice, Test Out, reviews, topic
practice and mock interviews are done when their answers are given. Doing an activity is study,
not evidence of learning.

**Pausing.** A paused plan shows nothing to do. There are no streaks and nothing counts as missed.

**On the dashboard.** With a plan that is not paused, the dashboard shows the first planned
activity not yet settled (done, skipped or postponed) and how many are done, instead of its own
suggestion, so there is one recommendation, not two. Without a plan, or with a paused one, the
dashboard keeps its rule ladder (section 9) and links to the plan.

## 17. Goals and interview relevance

Goals (`src/content/goals.ts`) select part of the one concept registry and curriculum: listed
concepts, whole foundation domains, or the concepts assessed in some modules. A goal with none of
these covers everything. Interview goals add a horizon. A goal holds no history: switching
goals changes what is planned, never what was learned.

**Interview relevance** (essential, expected, advanced, specialist) is set per objective in the
registry, independently of difficulty and level. A concept's relevance is its most important
objective's, unless the goal overrides it: for example, the production engineering goal makes
JVM memory areas essential. Relevance and every goal scope are editorial judgements, not
interview-frequency statistics. Questions inherit relevance through the objectives they are
mapped to; unmapped questions have none.

## 18. Foundations overview

`src/domain/concepts/foundations.ts` builds the Foundations page from the concept registry, the
foundations checklist and the concept states (section 13). Nothing here is stored.

- **Domains.** For each of the 16 foundation domains: the concepts filed under it, the number of
  concepts in each state, how many checklist topics a concept models, and the advanced modules
  its concepts are used in. States are counted, never turned into a percentage, and "not
  assessed" is shown as such, not as a failure.
- **Suggested order.** Concepts that are not demonstrated, retained or due for review, with every
  prerequisite before the concepts built on it. Among those ready, lower levels first, then the
  more interview-relevant, then the domain order. Each step names the prerequisites that are not
  yet demonstrated.
- **Prerequisite gaps.** The prerequisite-gap rule of section 12, for every concept: a wrong
  answer on a concept whose prerequisite has no correct answer. A gap the learner set aside on
  the concept page stays quiet here too.
- **Due for review.** Concepts that need review, and demonstrated concepts whose delayed check
  is due (section 14).
- **Test Out** is offered only for concepts with at least two mapped questions, the minimum a
  Test Out needs to demonstrate a concept.

## 19. Study session summary

`src/domain/sessions/summary.ts` adds a summary to every session report. It keeps three things
apart: study activity (answers and time), learning evidence (independent correct answers) and
long-term retention (judged only on a later day, section 14).

| Part                    | Rule                                                                                                                                                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What you studied        | The concepts mapped by the questions answered, each with its state before the session and after it (section 13), the modules, the number of answers and the time. Answers on unmapped questions are counted.                                         |
| Shown independently     | Concepts with an independent answer (section 3) that is correct, not revealed, not a guess, and scores at least 0.7. "Now demonstrated" names the concepts this session moved into the demonstrated state. A session never makes a concept retained. |
| Still uncertain         | Answers that were wrong, guessed, given with "I don't know", self-assessed, or correct but marked unsure.                                                                                                                                            |
| Misconceptions repaired | Questions whose latest earlier independent answer was wrong with confidence, now answered correctly and independently.                                                                                                                               |
| Raised for follow-up    | New confident mistakes and "I don't know" answers.                                                                                                                                                                                                   |
| Reviews scheduled       | When the questions answered come up for spaced review (section 4): within a day, within a week, or later.                                                                                                                                            |
| Next                    | The first concept action (section 12) on a concept with a new confident mistake, then on the concept with the most uncertain answers.                                                                                                                |

## 20. Concept analytics

`src/domain/analytics/concepts.ts` feeds the "Concepts and foundations" part of the analytics
page. Every figure is a count, shown with what it rests on; there is no overall percentage, and
nothing here predicts an interview outcome.

| View                         | What it counts                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Foundations coverage         | Concepts in each foundation domain, by state (section 13). Not assessed is not a failure.                                                                                                  |
| Evidence by dimension        | For each declared dimension: concepts with a mapped question that gives that evidence, concepts with an independent answer on it, and concepts where it is demonstrated (or needs review). |
| Recognised, not yet recalled | Recognition demonstrated, recall assessable but not demonstrated.                                                                                                                          |
| Delayed retention            | Demonstrated concepts waiting for a delayed check, those whose check is due (section 14), retained, and needs review.                                                                      |
| Review workload              | Spaced reviews due today (overdue included) and on each of the next seven study days.                                                                                                      |
| Prerequisite gaps            | The prerequisite-gap rule of section 12, as on the Foundations page.                                                                                                                       |
| Progress by stage            | The active track's stages (section 9), with mastery and the share of subtopics tested.                                                                                                     |

Confidence calibration and accuracy by module stay where they were on the same page.

## 21. Before and after lessons (learning evaluation)

`src/domain/analytics/evaluation.ts` describes one learner's own record around instruction, for
the concepts a lesson has taught. It is not a measure of what the application causes.

- **Instruction starts** at the first lesson activity on a concept: a lesson event, or an answer
  given inside a lesson, on a lesson whose objectives include the concept.
- **Answers** are independent answers (section 3) on the concept's mapped questions. "Correct"
  means correct, not revealed and not a guess.

| Phase                | Answers in it                                                                         |
| -------------------- | ------------------------------------------------------------------------------------- |
| Before instruction   | Diagnostic answers, and any answer before instruction started                         |
| Right after          | Within a day of the start                                                             |
| A week or more later | Seven days or more after the start, on a question with no earlier attempt of any kind |
| Transfer             | Questions registered as transfer evidence for the concept, after the start            |

- Answers between one and seven days after the start fall in no phase.
- A delayed answer on a question seen before is counted apart and left out, because familiarity
  inflates it.
- The card lists the limitations: the questions and their difficulty differ by phase, the
  learner chose what and when to study, prior experience, repeated exposure, self-assessment
  bias, and incomplete retention data.
