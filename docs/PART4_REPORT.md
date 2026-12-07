# Part 4 final report: Foundations Academy and evidence-based learning

Specification section 38. Detail for each package is in `docs/PART4_PLAN.md`; algorithms are in
`docs/ALGORITHMS.md` (sections 11 to 21); the learning design and its limits are in
`docs/LEARNING_SCIENCE.md`.

## Work packages and commits

| Package | What it delivered                                                                                                                                   | Commits                                                                                             |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| P4.1    | Baseline audit, learning design, plan, Part 5 boundary                                                                                              | `53ff27c`                                                                                           |
| P4.2    | Concept registry and validation, foundations audit (269 topics), curriculum mapping report                                                          | `7364a3b`                                                                                           |
| P4.3    | Lessons, learning events (data version 2), recall before options, resource contract                                                                 | `5a12f55`                                                                                           |
| P4.4    | Test Out, concept pages, deterministic next actions                                                                                                 | `ccb822d`                                                                                           |
| P4.5    | Six reference lessons end to end, checked against primary sources                                                                                   | `4398e45`                                                                                           |
| P4.6    | Evidence by dimension, concept states, delayed assessment, calibration                                                                              | `3350069`                                                                                           |
| P4.7    | Goals, interview relevance, daily plans within a time budget                                                                                        | `e680a4c`                                                                                           |
| P4.8    | An assessment for every objective; ten new foundation concepts                                                                                      | `3d63d70`, `8172328`                                                                                |
| P4.9    | Grouped navigation, Foundations dashboard, session summaries, concept analytics, lesson sidebar, accessibility checks, one dashboard recommendation | `ab5436c`, `614abd5`, `37b7786`, `6e284a7`, `8811584`                                               |
| P4.10   | Before-and-after view, migration validation, concept review, Part 5 contract, live verification                                                     | `42c4215`, `25181e1`, `bf8c233`, `546311b`, `254fe93`, `9a9eb72`, and the commit adding this report |

## Architectural changes

- **Concept registry** (`src/content/knowledge/`): concepts with objectives (level and
  interview relevance), prerequisites, related concepts and alternatives, resources, and
  assessment mappings by evidence dimension. Validation covers references, prerequisite cycles,
  dimension rules and review fingerprints.
- **Learning events** (data version 2) record study activity: lessons, skips, plan actions and
  overrides. They are never evidence. Attempts can carry lesson context and recall written
  before the options.
- **Everything else is derived from attempts and events by replay:** concept evidence, states,
  delayed retention, Test Out outcomes, next actions, daily plans, session summaries and
  analytics. Nothing is stored twice, so a rule change applies to the whole history.
- **No new stores** beyond the events store, no backend, no tracking. Lesson bookmarks and notes
  reuse the existing item state.
- **Navigation** is grouped into Academy, Engineering Labs, Interview Prep and Your data. Every
  route and shortcut is unchanged.

## Concepts, lessons and content

- **Concepts:** 60 registry concepts in 12 of the 16 foundation domains. Python, software
  engineering, testing, and security and cryptography have none yet. The concepts model 74 of
  the 269 foundations checklist topics.
- **Assessment mappings:** 281 of 751 assessable items are mapped to at least one concept
  objective. Unmapped items still count for subtopic mastery as before. Every objective has at
  least one assessment.
- **Foundation gaps:**
  - The audit found 42 topics with no coverage and 23 covered only inside advanced items.
  - P4.8 added ten concepts where advanced material depended on a missing foundation, and 48
    questions: 29 for unassessed objectives and 19 for the new concepts.
  - The topics still not modelled are listed in `docs/FOUNDATIONS.md` and in the P4.8 result.
- **Lessons:** six reference families, run end to end: hash tables, processes and JVM memory,
  transactions, the life of a request, messaging and Kafka, and money in software. Each has
  explanation at several depths, a diagram, a worked example with a wrong approach, guided
  practice, then independent recall, application and transfer.
- **Content reused:** lessons point to existing items rather than copying them. Concepts map
  existing questions, exercises, designs and incidents and link to existing primers and modules.

## Review and verification status

| Content                       | Total | Draft | Reviewed | Verified |
| ----------------------------- | ----- | ----- | -------- | -------- |
| Questions                     | 696   | 0     | 686      | 10       |
| Registry concepts             | 60    | 5     | 55       | 0        |
| Lessons                       | 6     | 0     | 5        | 1        |
| Primers                       | 77    | 2     | 75       | 0        |
| Code Lab exercises            | 29    | 0     | 29       | 0        |
| Design and incident scenarios | 26    | 0     | 24       | 2        |

- **How Part 4 content was reviewed:** second-model reviews against fetched primary sources,
  with the coordinator reading every diff. Each record lists only the checks performed and names
  the claims that were not verified. A second model's reading is not independent verification,
  and nothing in Part 4 is human-reviewed.
- **Draft concepts:** hash-partitioning, reconciliation, hash-table, counting-and-collisions and
  big-o-notation. No source was checked for their core claims.
- **Draft primers:** the two design-pattern primers from Part 3. Their source book could not be
  checked.
- **Execution:** all 61 code snippets run and match their keyed output, and all 29 Code Lab
  exercises pass their reference solutions and reject the recorded wrong ones. Java stays static.

## Learning algorithms and their limits

The rules are deterministic and each is explained where it appears.

- **Evidence:** separated by dimension, independence and delay. Reading, opening, skipping,
  guessing, revealing and repeating within 18 hours give no independent evidence.
- **Concept states:** untested concepts are "not assessed", never failed. "Retained" needs a
  correct answer a week later, on a question not seen before.
- **Limits:**
  - mappings and interview relevance are editorial judgements;
  - confidence is self-reported;
  - self-assessed answers rest on the learner's judgement;
  - browser-side grading is not tamper-proof;
  - the before-and-after view describes one learner's record and claims no effect.
- **Claims not made:** the application does not claim to be a validated intervention or to
  predict interview results, and it does not classify a person by seniority.

## Migration

- **Pre-Part-4 progress:** results derived from the data version 1 export are identical before
  and after Part 4 (statistics, calibration, mastery, review schedules and weakness candidates).
  The only addition is untested candidates for the 48 new questions. A fixture and a test now
  hold this.
- **Upgrade and import:** the version 1 browser database upgrade, the golden exports for both
  versions, merge and round trip are tested. The version 1 file imports in the browser build with
  its history, bookmark and note.

## Tests, CI and deployment

- **Unit and integration:** 1057 Vitest tests.
- **End to end:** 15 Playwright tests, run against the production build. They cover Code Lab
  network and storage isolation, an axe-core WCAG 2.2 A and AA audit of 13 pages in both themes,
  and the version 1 import.
- **Content checks:** `npm run content:validate` reports 0 errors and 0 warnings;
  `content:report -- --check` is current; `content:exercises` has 0 failures; `content:snippets`
  has 61 passed and none skipped.
- **CI and deployment:** both succeeded for every Part 4 push, with two exceptions:
  - one run failed on a test that depended on the time zone, fixed in `bf8c233`;
  - one run was cancelled because the next push superseded it, and that push's run passed.
- **Live site:** all 15 Playwright tests passed against
  https://kostasvam.github.io/senior-backend-academy/, which serves the same bundle as the local
  build.

## Known issues and remaining gaps

- **Foundations:** 195 of the 269 topics are not yet modelled by a concept. Most have existing
  questions; the ones with nothing are listed in `docs/FOUNDATIONS.md`.
- **Unreviewed material:** 5 concepts and 2 primers are draft, and nothing is human-reviewed.
- **Accessibility:** a screen reader pass, 400 percent zoom, forced colours and keyboard use of
  the design canvas have not been checked by hand (`docs/ACCESSIBILITY.md`).
- **Estimates:** a lesson's remaining time is an average per step, and only lessons declare a
  duration.
- **Short history:** the before-and-after view and delayed retention need weeks of use before
  they show much.

## Part 5 readiness

`docs/PART5_CONTRACT.md` defines how resources are referenced and declared (`resourceManifest`),
how lessons launch labs and learn of completion through attempts, and what a new kind must
provide. Visualizers already have a resource kind with no route. Part 5 adds their registry and
players without changing the concept or evidence model.
