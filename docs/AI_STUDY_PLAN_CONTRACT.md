# Study-plan proposal contract (`sba-study-plan-proposal`, schema version 1)

A study-plan proposal is a JSON document. An external AI coach writes it. The learner pastes or uploads it into
the Academy's **Study plan** page.

- It is a **recommendation**. The Academy validates it, explains it, and lets the learner adopt it, edit it or
  discard it.
- It can never change attempts, evidence, mastery, reviews or settings by itself.
- The format does not depend on any provider. Any AI, or a person, can write it.

This document is the contract. The schema is `src/domain/studyPlan/schema.ts`. Where the two disagree, the code
wins and this document is the bug. For how to write a proposal, with full examples, see
[AI_STUDY_PLAN_GUIDE.md](AI_STUDY_PLAN_GUIDE.md).

## Shape

Every object is strict: a key that is not listed below is an error, not ignored. Strings are plain text. Markdown
and HTML are shown as typed, never rendered.

```jsonc
{
  "format": "sba-study-plan-proposal",
  "schemaVersion": 1,
  "metadata": {
    "proposalId": "java-fundamentals-2026-12-14", // 1-80 chars: a-z 0-9 . _ -
    "createdAt": "2026-12-13T18:00:00Z", // ISO 8601 date-time
    "curriculumVersion": "3f9c0a1b2c3d4e5f", // optional: from search_curriculum results
    "sourceContext": { "revision": 412, "generatedAt": "2026-12-13T17:58:00Z" }, // optional: the coach context it read
    "reviewBy": "2026-12-20", // optional: when to look at the plan again
  },
  "intent": {
    "title": "Java fundamentals, two weeks", // ≤120
    "objective": "Independently explain and use…", // ≤600
    "focusConcepts": ["java-hashmap-internals"], // 0-12 concept ids
    "goalId": "java-backend", // optional: an Academy goal id
    "targetLevel": 2, // optional: 1-4
    "rationale": "…", // ≤1,500
    "assumptions": ["…"], // ≤8 × ≤300
    "uncertainties": ["…"], // ≤8 × ≤300
  },
  "time": {
    "startDate": "2026-12-14", // YYYY-MM-DD, the learner's local calendar day
    "days": 14, // 1-14
    "studyDays": ["mon", "tue", "wed", "thu", "fri"], // 1-7 distinct weekdays
    "minutesPerDay": 120, // 5-480
    "interviewDate": "2027-01-20", // optional
  },
  "activities": [
    // 1-60
    {
      "id": "a1", // 1-40 chars, unique in the proposal
      "ref": "lesson:hash-tables-and-hashmap", // exactly one of ref | questions | testOut | reviews
      "objective": "…", // ≤300
      "conceptIds": ["hash-tables"], // 0-8
      "purpose": "learn", // learn | practise | retrieve | review | apply | assess | project
      "minutes": 35, // 5-240
      "prerequisites": [], // ids of earlier activities in this proposal
      "order": 1, // 1-999; ties keep array order
      "required": true,
      "why": "…", // ≤300
    },
  ],
  "review": {
    // optional
    "checkpoints": ["After day 5: …"], // ≤6 × ≤300
    "reconsiderIf": ["…"], // ≤6 × ≤300
    "staleAssumptions": ["…"], // ≤6 × ≤300
  },
}
```

## Activity targets

Each activity has exactly one target.

| Field       | Value                                            | Becomes in Today                          | Done when (since adoption)                                                                      |
| ----------- | ------------------------------------------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `ref`       | `lesson:<lesson>` or `lesson:<lesson>/<segment>` | The lesson (or step)                      | `lesson-completed` (or `segment-completed` for a step)                                          |
| `ref`       | `primer:<module>/<subtopic>`                     | The module primer                         | The learner marks it done (reading is not detected)                                             |
| `ref`       | `question:<id>`                                  | A practice session with that question     | An attempt on it                                                                                |
| `ref`       | `exercise:<id>`                                  | The Code Lab exercise                     | A submitted attempt                                                                             |
| `ref`       | `design:<id>`                                    | The design scenario                       | A submitted design attempt                                                                      |
| `ref`       | `incident:<id>`                                  | The incident                              | A finished investigation                                                                        |
| `ref`       | `visualizer:<id>`                                | The visualizer                            | The learner marks it done (guided practice, not evidence)                                       |
| `ref`       | `project:<project>/<stage>`                      | The project stage                         | The learner marks it done (self-reported, not evidence)                                         |
| `ref`       | `concept:<id>`                                   | The concept page                          | The learner marks it done                                                                       |
| `questions` | 2-10 question ids                                | One practice session with those questions | An attempt on each                                                                              |
| `testOut`   | 1-3 concept ids                                  | A test-out on those concepts              | A test-out attempt                                                                              |
| `reviews`   | `true`                                           | The planner's own due-review block        | Never duplicated: it marks a day where reviews matter, and the planner decides how many are due |

In every case the learner can also mark an activity done, skip it for today, postpone it to tomorrow, or swap it
for another activity for today. All of these use the existing Today actions.

**Not supported.** Flashcards, diagrams, worked examples on their own, paths, specializations, comparisons, module
practice, mock interviews, any URL, and any kind not listed above. Each of these is a hard error that names the
activity.

Refs use the same `kind:id` form as the connector's `search_curriculum` and `get_resource`:

- `REF_PATTERN`: `^([a-z-]{1,20}):([a-z0-9][a-z0-9-]{0,79}(/[a-z0-9][a-z0-9-]{0,79})?)$`;
- question, concept and goal ids use the content id pattern.

A ref is valid only if the resource exists in the curriculum the learner's Academy has now.

## Validation

The Academy validates on the learner's device, deterministically, with no network:

1. **Size.** The text must be at most 64 KiB. This is checked before parsing.
2. **JSON.** The text must parse.
3. **Format.**
   - `sba-progress` is a full backup and belongs in Settings.
   - `sba-coach-context` is a summary for an AI.
   - Each is refused with its own message.
4. **Schema.** Strict, bounded and typed. The first problems are listed with their paths.
5. **References and dates (hard errors).** Each of these blocks adoption:
   - an unknown or removed resource;
   - an unsupported kind;
   - an unknown concept, question or goal;
   - a duplicate activity id;
   - a prerequisite that is unknown, comes later, or forms a cycle;
   - a start date more than 14 days before or more than 60 days after today;
   - an interview date before the start.
6. **Educational warnings.** Adoption stays possible, and each warning explains itself:
   - the minutes for a study day exceed `minutesPerDay`, or the plan's total exceeds what its days hold;
   - an estimate far from the Academy's own estimate for that resource;
   - more activities on a day than the planner places (four);
   - a repeated resource without a `review` or `retrieve` purpose;
   - a resource already completed, which is allowed because revisiting is the learner's choice;
   - a missing prerequisite concept that the plan does not cover;
   - no room for the reviews due now;
   - a goal different from the learner's goal;
   - an interview inside the plan;
   - a context older than seven days, or older than the learner's latest synced revision;
   - a curriculum version different from the site's, in which case every ref was checked again anyway;
   - a review date that has passed.

The Academy **never** treats any of the following as evidence: the proposal's rationale, its assumptions, a
claim that something is mastered, or a missing assessment read as a weakness. The preview labels the coach's
reasoning as "the coach's reasoning, not checked by the Academy".

## Repair report

When a proposal has errors, the page offers a short plain-text report to copy back to the coach. It lists:

- the paths and messages of schema problems;
- unknown refs;
- unsupported kinds;
- time conflicts;
- the curriculum version the Academy has.

The coach writes a corrected proposal, and the Academy validates it again like any other. The Academy never
replaces an invalid ref with a resource it guesses.

## Versioning

- **Compatible changes keep `schemaVersion` 1:**
  - a new optional field;
  - a new target kind (a newer Academy accepts it; an older one reports it as unsupported).
- **Incompatible changes raise it:**
  - a renamed field, or a new required one;
  - a change of meaning.

An Academy refuses a version it does not know, with a message that names the version it supports.

## What adoption stores

Adoption stores a normalised copy in `settings.studyPlan`, which [AI_STUDY_PLAN_ARCHITECTURE.md](AI_STUDY_PLAN_ARCHITECTURE.md)
describes:

- the targets, order, minutes, the required flag, and short `why` texts;
- the title, objective, focus concepts, dates, study days and minutes;
- the proposal id, and its curriculum and context versions.

Adoption does not keep:

- the rationale, assumptions and uncertainties;
- the review notes;
- the proposal's own JSON.

They are shown before adoption, and the learner's coach still has them. The stored plan is capped at 32 KiB.
