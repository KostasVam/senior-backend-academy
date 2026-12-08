# Part 5 integration contract

How future Part 5 features (visualizers, the Concept Explorer, the System Design Studio, the
Production Incident Lab) take part in lessons and concept pages without changing the concept or
evidence model. Specification section 31; built in P4.3, completed in P4.10.

## 1. Referring to a resource

Anything a learner can open is referenced as `{ kind, id }` (`ResourceRef`,
`src/domain/content/knowledge.ts`).

| Kind           | Id form                      | Route                                 | Produces evidence | Assessment | Completion                                 |
| -------------- | ---------------------------- | ------------------------------------- | ----------------- | ---------- | ------------------------------------------ |
| primer         | `module/subtopic`            | `/modules/<module>`                   | no                | none       | None: reading is study activity            |
| lesson         | `lesson` or `lesson/segment` | `/lessons/<lesson>?segment=<segment>` | no                | none       | An attempt on every checkpoint step        |
| worked-example | `lesson/segment`             | the lesson step                       | no                | none       | None: studying an example is an event      |
| diagram        | any                          | none yet                              | no                | none       | None                                       |
| visualizer     | visualizer id                | `/visualizers/<id>`                   | no                | none       | None: scenarios and predictions are events |
| question       | item id                      | `/question/<id>`                      | yes               | mixed      | An attempt                                 |
| flashcard      | card id                      | `/flashcards`                         | no                | self       | A review; schedules only, never evidence   |
| exercise       | exercise id                  | `/code/<id>`                          | yes               | mixed      | A submitted attempt                        |
| design         | scenario id                  | `/lab/<id>`                           | yes               | mixed      | A submitted design attempt                 |
| incident       | scenario id                  | `/incidents/<id>`                     | yes               | mixed      | A finished investigation                   |

The descriptors are `RESOURCE_DESCRIPTORS` in `src/domain/content/resources.ts`. A test checks
that every kind has one and that only assessable kinds produce evidence.

## 2. What a resource declares

`resourceManifest(ref, knowledge, lessons)` in `src/domain/content/manifest.ts` returns, for any
resource, the declarations section 31 asks for. For existing kinds they are derived from content
that already exists, so nothing is stored twice.

| Section 31 asks for          | Manifest field            | Where it comes from                                                                                                                           |
| ---------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Concept relationships        | `concepts[].concept`      | Concepts whose `assessments` or `resources` name the resource; a lesson's objectives                                                          |
| Learning objectives          | `concepts[].objectives`   | The objective each assessment mapping names. Study material serves concepts but claims no objective.                                          |
| Supported levels             | `levels`                  | The levels of those objectives                                                                                                                |
| Estimated duration           | `minutes`                 | The lesson's `minutes`. Other kinds declare none yet; the daily plan uses rough per-kind estimates (`MINUTES` in `src/domain/plan/daily.ts`). |
| Prerequisites                | `prerequisites`           | Prerequisites of the served concepts that the resource does not serve itself                                                                  |
| Assessment mode              | `assessment`              | The kind's descriptor                                                                                                                         |
| Whether it produces evidence | `producesEvidence`        | The kind's descriptor                                                                                                                         |
| Completion criteria          | `completion`              | The kind's descriptor                                                                                                                         |
| Versions and assumptions     | `versions`, `assumptions` | The served concepts' version notes; a worked example's stated assumptions                                                                     |

Tests check that a lesson, a question and a worked example declare these correctly, and that
every item the registry maps declares at least one concept and one level.

## 3. Launching labs and learning that they were done

- **Questions** answered inside a lesson carry `context: { lessonId, segmentId, stage }` on the
  attempt. Stages are diagnostic, guided, recall, application and transfer; guided attempts are
  recorded as assisted and never count as independent evidence.
- **Exercises, design scenarios and incidents** open in their own players by route. Their
  attempts carry no lesson context: an attempt on the item made after the lesson started
  completes the step (`segmentAttempts` in `src/domain/lessons/engine.ts`).
- **Reading, viewing and skipping** are learning events (`LearningEvent` in
  `src/domain/types.ts`): lesson started, segment completed, example viewed, activity skipped and
  others. Events are study activity and never evidence.
- **No credit for opening anything.** Evidence comes only from graded attempts, through the
  existing pipelines. The replay (`derive` in `src/domain/replay.ts`) turns attempts into concept
  evidence, states and reviews; nothing a resource reports about itself is trusted as evidence.

## 4. Adding a Part 5 kind

To add a visualizer, or any new kind of study material:

1. Give its descriptor a route. Leave `producesEvidence: false` and `assessment: 'none'`.
2. Add a registry for the new kind and a case for it in `unresolved`
   (`src/content-tools/knowledge.ts`). Until then the validator rejects any concept `resources`
   entry of that kind, which is what keeps unfinished kinds out of the content. Then list
   instances in concepts' `resources` (`{ kind: 'visualizer', id }`).
3. Declare its duration, levels and assumptions, if it has them, in its own content entry and
   return them from `resourceManifest`. The manifest shape does not change.
4. Record use as learning events if it is worth showing as activity. Never as attempts.

To add something that assesses (for example a System Design Studio exercise):

1. It must write ordinary attempts through the existing attempt pipeline, with an item id, a
   grading record and the confidence chosen before feedback. (Design and incident attempts,
   which predate this rule, store `uncertain` as a constant; Code Lab attempts derive it from
   the result. Noted in Part 5.1; not changed, because it would alter replayed scores.)
2. Concepts map it in `assessments` with an objective and the dimensions it really exercises.
   Validation checks that recall is not claimed for items that cannot test it.
3. A new item type needs a schema change, a data migration with a golden export, and a review
   record like every other item.

## 5. What does not change

- The concept registry and its validation, concept evidence by dimension, concept states,
  delayed retention, Test Out and the recommendation rules.
- Data version 2 at the time of this contract, now 5 (version 3 added visualizer events,
  version 4 the optional Studio record, version 5 project workspaces and lab confidence):
  attempts, sessions, item state, designs, settings, learning events and project workspaces. Any new stored record needs a migration step and a golden export.
- Browser-only storage: no backend, no accounts, no tracking.
