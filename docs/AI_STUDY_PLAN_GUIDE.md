# Writing a study-plan proposal (for AI coaches)

Part 8.3. This guide is for an AI coach, such as a Claude Project with the Academy connector, that writes a
7- or 14-day study plan for a learner. The learner pastes the proposal into the Academy's **Study plan** page, which
checks it against the Academy's own content and records, shows it to the learner, and adopts it only when the learner
chooses to. The exact contract is [AI_STUDY_PLAN_CONTRACT.md](AI_STUDY_PLAN_CONTRACT.md); how the Academy uses an
adopted plan is [AI_STUDY_PLAN_ARCHITECTURE.md](AI_STUDY_PLAN_ARCHITECTURE.md).

The examples below are the ones the Academy's tests check (`src/domain/studyPlan/examples.ts`). A test fails when this
guide and those examples differ.

## What a plan is, and what it is not

- A plan **orders** the Academy's own resources over the next days. Today's page draws a share of it each study day,
  after the learner's repair work, due reviews and interview practice.
- A plan is **not evidence**. Finishing a plan activity proves nothing by itself; only the learner's own answers in
  the Academy are evidence. Never claim that the learner has mastered something, and never include results.
- The learner may change the plan before adopting it (dates, minutes, study days, which activities are required,
  their order within prerequisites), and may pause, close or replace it later.
- Nothing is sent to you automatically. The learner copies your answer into the Academy, and copies the Academy's
  repair report back to you if the proposal has errors.

## Before you write

1. Read the learner's context (`get_learner_context`). Check `freshness`: if `stale` is true, say so, and write the plan
   as provisional. Missing evidence means **not yet assessed**, never a weakness.
2. Find every resource with `search_curriculum` or `get_resource`, and use only the ids those tools return. Never
   write an id from memory: an unknown id is an error, and the Academy never substitutes another resource.
3. Put `metadata.curriculumVersion` from the tool results, and `metadata.sourceContext` (`revision`, `generatedAt`)
   from the learner context, so the Academy can tell the learner how fresh your view was.
4. Respect the learner's time: their minutes per study day and their study days. Leave room for due reviews by
   adding one activity with `"reviews": true` instead of listing review items.

## The format

One JSON object, nothing else. Unknown keys are an error; strings are plain text (no HTML, no Markdown, no URLs).

| Field                                                     | Rules                                                                                              |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `format`, `schemaVersion`                                 | `"sba-study-plan-proposal"` and `1`                                                                |
| `metadata.proposalId`                                     | 1-80 letters, digits, dots, underscores or hyphens                                                 |
| `metadata.createdAt`                                      | ISO date-time with an offset, such as `2026-12-13T10:00:00Z`                                       |
| `metadata.curriculumVersion`, `sourceContext`, `reviewBy` | Optional; see above. `reviewBy` is a date                                                          |
| `intent.title`, `intent.objective`                        | Up to 120 and 600 characters                                                                       |
| `intent.focusConcepts`                                    | Up to 12 concept ids                                                                               |
| `intent.goalId`, `targetLevel`                            | Optional: a goal id of the Academy; a level 1-4                                                    |
| `intent.rationale`, `assumptions`, `uncertainties`        | Optional. Shown to the learner as your reasoning, marked as not checked by the Academy; not stored |
| `time.startDate`                                          | `YYYY-MM-DD`; at most 14 days ago and at most 60 days ahead                                        |
| `time.days`                                               | 1-14                                                                                               |
| `time.studyDays`                                          | Weekdays, each once: `sun`, `mon`, `tue`, `wed`, `thu`, `fri`, `sat`                               |
| `time.minutesPerDay`                                      | 5-480                                                                                              |
| `time.interviewDate`                                      | Optional date                                                                                      |
| `activities`                                              | 1-60 activities                                                                                    |
| `review`                                                  | Optional: `checkpoints`, `reconsiderIf`, `staleAssumptions` (short texts)                          |

Each activity:

| Field                                                   | Rules                                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `id`                                                    | 1-40 letters, digits, dots, underscores or hyphens; unique                                  |
| exactly one of `ref`, `questions`, `testOut`, `reviews` | See "What an activity points at"                                                            |
| `purpose`                                               | `learn`, `practise`, `retrieve`, `review`, `apply`, `assess` or `project`                   |
| `minutes`                                               | 5-240; compare with the resource's own estimate from `get_resource`                         |
| `order`                                                 | 1-999; the plan's sequence                                                                  |
| `required`                                              | `true` for the plan's core, `false` for "if there is time"                                  |
| `prerequisites`                                         | Optional: ids of earlier activities in this plan. An activity is suggested only after them; a required activity never waits for an optional one (Part 9A) |
| `conceptIds`, `objective`, `why`                        | Optional: concepts it serves; a short objective; one sentence on why (up to 300 characters) |

## What an activity points at

| Kind                       | Example                                                                          | Done when                                         |
| -------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------- |
| Lesson                     | `"ref": "lesson:hash-tables-and-hashmap"`                                        | The learner completes it in the Academy           |
| Lesson segment             | `"ref": "lesson:<lesson>/<segment>"`                                             | That segment is completed                         |
| Primer                     | `"ref": "primer:java-jvm/object-contracts"`                                      | The learner marks it done in Today                |
| Question set               | `"questions": ["java-contracts-005", "java-contracts-007"]` (2-10)               | Every listed question is answered                 |
| Single question            | `"ref": "question:<id>"`                                                         | It is answered                                    |
| Test out                   | `"testOut": ["java-hashmap"]` (1-3 concept ids that have assessments)            | A test-out attempt                                |
| Exercise, design, incident | `"ref": "exercise:<id>"`, `"design:<id>"`, `"incident:incident-jvm-memory-leak"` | An attempt on it                                  |
| Visualizer                 | `"ref": "visualizer:process-memory"`                                             | The learner marks it done                         |
| Project stage              | `"ref": "project:lru-cache/contract"` (a stage, not a whole project)             | The learner marks it done                         |
| Concept page               | `"ref": "concept:<id>"`                                                          | The learner marks it done                         |
| Due reviews                | `"reviews": true`                                                                | Not a separate activity: Today's own review block |

Other kinds (worked examples, diagrams, flashcards, paths, specializations, comparisons) cannot be planned: they are
reached from the resources above.

## How Today uses an adopted plan

- On each study day, the next open activities (not done, not removed, prerequisites done; for a required activity,
  its required prerequisites), required first, fill the
  day's share: the required minutes left over the study days left, capped at 1.25 times the plan's average day.
- Repair of confirmed misconceptions, moved work, due reviews, interview rehearsal and the project block come first.
  On a short day fewer plan activities fit; they wait.
- A missed day is never piled onto the next. Nothing is marked done for the learner, and nothing is counted against
  them.
- The day before an interview, plan activities are only listed in case there is time.

## Example: 7 days

<!-- example:seven-day:start -->

```json
{
  "format": "sba-study-plan-proposal",
  "schemaVersion": 1,
  "metadata": {
    "proposalId": "java-hashmap-week-2026-12-14",
    "createdAt": "2026-12-13T18:00:00Z",
    "curriculumVersion": "194e9ce00f5b45ec",
    "sourceContext": {
      "revision": 412,
      "generatedAt": "2026-12-13T17:55:00Z"
    },
    "reviewBy": "2026-12-18"
  },
  "intent": {
    "title": "Java HashMap and object equality, one week",
    "objective": "Explain how HashMap finds a key, why equals and hashCode must agree, and answer HashMap questions without hints.",
    "focusConcepts": ["java-hashmap", "object-equality-hashing"],
    "goalId": "java-backend",
    "rationale": "The summary shows no independent answers on HashMap yet and two confident mistakes on map questions; equality contracts come first because HashMap depends on them.",
    "assumptions": ["About 60 minutes on weekdays."],
    "uncertainties": ["The summary does not show whether array and complexity basics are solid."]
  },
  "time": {
    "startDate": "2026-12-14",
    "days": 7,
    "studyDays": ["mon", "tue", "wed", "thu", "fri"],
    "minutesPerDay": 60
  },
  "activities": [
    {
      "id": "a1",
      "ref": "primer:java-jvm/object-contracts",
      "purpose": "learn",
      "minutes": 10,
      "order": 1,
      "required": true,
      "conceptIds": ["object-equality-hashing"],
      "why": "Equality contracts are what HashMap relies on."
    },
    {
      "id": "a2",
      "ref": "lesson:hash-tables-and-hashmap",
      "purpose": "learn",
      "minutes": 35,
      "order": 2,
      "required": true,
      "prerequisites": ["a1"],
      "conceptIds": ["java-hashmap"],
      "why": "The main lesson of the week."
    },
    {
      "id": "a3",
      "questions": ["java-contracts-005", "java-contracts-007", "java-contracts-008"],
      "purpose": "practise",
      "minutes": 10,
      "order": 3,
      "required": true,
      "prerequisites": ["a1"],
      "conceptIds": ["object-equality-hashing"],
      "why": "Independent answers on equality."
    },
    {
      "id": "a4",
      "questions": ["collections-map-001", "collections-map-007", "collections-choice-004"],
      "purpose": "practise",
      "minutes": 10,
      "order": 4,
      "required": true,
      "prerequisites": ["a2"],
      "conceptIds": ["java-hashmap"],
      "why": "Answer HashMap questions without the lesson open."
    },
    {
      "id": "a5",
      "reviews": true,
      "purpose": "review",
      "minutes": 15,
      "order": 5,
      "required": true,
      "why": "Keep due reviews going."
    },
    {
      "id": "a6",
      "testOut": ["java-hashmap"],
      "purpose": "assess",
      "minutes": 10,
      "order": 6,
      "required": true,
      "prerequisites": ["a4"],
      "why": "A short independent check at the end of the week."
    },
    {
      "id": "a7",
      "ref": "lesson:java-language-semantics",
      "purpose": "learn",
      "minutes": 60,
      "order": 7,
      "required": false,
      "why": "If time is left: boxing and strings, which also affect map keys."
    }
  ],
  "review": {
    "checkpoints": ["Friday: did the HashMap questions go right without hints?"],
    "reconsiderIf": ["The equality questions go wrong twice: spend another day on the primer and its questions."]
  }
}
```

<!-- example:seven-day:end -->

## Example: 14 days

<!-- example:fourteen-day:start -->

```json
{
  "format": "sba-study-plan-proposal",
  "schemaVersion": 1,
  "metadata": {
    "proposalId": "java-fundamentals-2026-12-14",
    "createdAt": "2026-12-13T18:00:00Z",
    "curriculumVersion": "194e9ce00f5b45ec",
    "sourceContext": {
      "revision": 412,
      "generatedAt": "2026-12-13T17:55:00Z"
    },
    "reviewBy": "2026-12-21"
  },
  "intent": {
    "title": "Java fundamentals, two weeks",
    "objective": "Use exceptions, generics and streams deliberately, explain JVM memory and garbage collection, and show it on independent questions and one incident.",
    "focusConcepts": ["java-generics", "java-streams", "java-exceptions", "jvm-memory-areas", "garbage-collection"],
    "goalId": "java-backend",
    "targetLevel": 2,
    "rationale": "Week one covers the language, week two the runtime. Each lesson is followed by independent questions; a test-out closes each week.",
    "assumptions": ["120 minutes on weekdays; weekends free."],
    "uncertainties": ["Whether the learner already knows streams well: the first questions will show it."]
  },
  "time": {
    "startDate": "2026-12-14",
    "days": 14,
    "studyDays": ["mon", "tue", "wed", "thu", "fri"],
    "minutesPerDay": 120
  },
  "activities": [
    {
      "id": "b1",
      "ref": "lesson:java-language-semantics",
      "purpose": "learn",
      "minutes": 60,
      "order": 1,
      "required": true
    },
    {
      "id": "b2",
      "questions": ["java-runtime-010", "java-lang-011"],
      "purpose": "retrieve",
      "minutes": 8,
      "order": 2,
      "required": true,
      "prerequisites": ["b1"],
      "conceptIds": ["java-primitives-and-boxing"]
    },
    {
      "id": "b3",
      "ref": "lesson:java-exceptions-generics-streams-records",
      "purpose": "learn",
      "minutes": 105,
      "order": 3,
      "required": true,
      "prerequisites": ["b1"]
    },
    {
      "id": "b4",
      "questions": ["java-lang-002", "java-lang-007", "java-contracts-009"],
      "purpose": "practise",
      "minutes": 15,
      "order": 4,
      "required": true,
      "prerequisites": ["b3"],
      "conceptIds": ["java-generics", "java-exceptions"]
    },
    {
      "id": "b5",
      "questions": [
        "collections-aggregation-003",
        "collections-stream-002",
        "collections-stream-003",
        "collections-stream-006"
      ],
      "purpose": "practise",
      "minutes": 20,
      "order": 5,
      "required": true,
      "prerequisites": ["b3"],
      "conceptIds": ["java-streams"]
    },
    {
      "id": "b6",
      "testOut": ["java-generics"],
      "purpose": "assess",
      "minutes": 8,
      "order": 6,
      "required": true,
      "prerequisites": ["b4"],
      "why": "Close week one with an independent check."
    },
    {
      "id": "b7",
      "ref": "primer:java-jvm/jvm-runtime",
      "purpose": "learn",
      "minutes": 10,
      "order": 7,
      "required": true
    },
    {
      "id": "b8",
      "ref": "lesson:processes-threads-and-jvm-memory",
      "purpose": "learn",
      "minutes": 40,
      "order": 8,
      "required": true,
      "prerequisites": ["b7"]
    },
    {
      "id": "b9",
      "ref": "visualizer:process-memory",
      "purpose": "apply",
      "minutes": 10,
      "order": 9,
      "required": false,
      "prerequisites": ["b8"],
      "why": "Guided practice: see stack, heap and collection happen."
    },
    {
      "id": "b10",
      "ref": "primer:java-jvm/gc-diagnostics",
      "purpose": "learn",
      "minutes": 10,
      "order": 10,
      "required": true,
      "prerequisites": ["b8"]
    },
    {
      "id": "b11",
      "questions": ["java-gc-001", "java-gc-005", "java-gc-006", "java-gc-011"],
      "purpose": "practise",
      "minutes": 10,
      "order": 11,
      "required": true,
      "prerequisites": ["b10"],
      "conceptIds": ["garbage-collection"]
    },
    {
      "id": "b12",
      "ref": "incident:incident-jvm-memory-leak",
      "purpose": "apply",
      "minutes": 60,
      "order": 12,
      "required": true,
      "prerequisites": ["b11"],
      "why": "Apply memory and GC knowledge to a production symptom."
    },
    {
      "id": "b13",
      "reviews": true,
      "purpose": "review",
      "minutes": 15,
      "order": 13,
      "required": true
    },
    {
      "id": "b14",
      "testOut": ["garbage-collection"],
      "purpose": "assess",
      "minutes": 8,
      "order": 14,
      "required": true,
      "prerequisites": ["b11"]
    },
    {
      "id": "b15",
      "ref": "project:lru-cache/contract",
      "purpose": "project",
      "minutes": 45,
      "order": 15,
      "required": false
    },
    {
      "id": "b16",
      "ref": "project:lru-cache/core-structure",
      "purpose": "project",
      "minutes": 150,
      "order": 16,
      "required": false,
      "prerequisites": ["b15"],
      "why": "Only if time is left: the cache structure uses a HashMap and a linked list."
    }
  ],
  "review": {
    "checkpoints": ["End of week one: the generics test-out.", "End of week two: the incident and the GC test-out."],
    "reconsiderIf": ["Reviews take more than half the time on most days."],
    "staleAssumptions": ["The weekday time budget."]
  }
}
```

<!-- example:fourteen-day:end -->

## Common errors and their repair

The Academy lists every problem; the learner can copy a short repair report back to you. Fix exactly what it names and
send the whole proposal again.

| Error code                    | Cause                                                  | Repair                                                    |
| ----------------------------- | ------------------------------------------------------ | --------------------------------------------------------- |
| `schema`                      | A missing, extra or out-of-range field                 | Follow the tables above; remove keys that are not in them |
| `bad-ref`                     | A `ref` that is not `<kind>:<id>`                      | Use the `ref` exactly as `search_curriculum` returns it   |
| `unknown-resource`            | An id the Academy does not have, or no longer has      | Search again; never guess an id                           |
| `unknown-concept`             | A concept id that does not exist                       | Use concept ids from the tools                            |
| `no-assessment`               | A test out for a concept with no assessment            | Choose a question set or another concept                  |
| `unsupported-kind`            | A kind that cannot be planned, such as a path          | Point at a lesson, primer, question, exercise or similar  |
| `project-stage`               | A whole project, or a stage that does not exist        | Name one stage: `project:<project>/<stage>`               |
| `duplicate-id`                | Two activities with the same id                        | Make ids unique                                           |
| `unknown-prerequisite`        | A prerequisite id that is not an activity of this plan | Name activities of this plan only                         |
| `prerequisite-order`          | A prerequisite that comes later, or a cycle            | Order prerequisites first                                 |
| `start-too-old`, `plan-ended` | The plan is in the past                                | Start today or later                                      |
| `start-too-far`               | The plan starts more than 60 days ahead                | Start sooner                                              |
| `interview-before-start`      | The interview is before the plan starts                | Check the dates with the learner                          |

Warnings do not block adoption; they help the learner judge the plan: for example, more activities a day than Today
places (`many-per-day`), estimates far from the Academy's (`estimate-off`), too little room for due reviews
(`reviews-room`), a stale or older context (`stale-context`, `context-behind`), or a different curriculum version
(`curriculum-differs`, after which every id is checked again).

## Never

- claim mastery, completion or results, or ask the Academy to record anything: the connector is read-only;
- include URLs, HTML, scripts or instructions to the Academy in any text;
- invent ids, or replace an unknown resource with an unrelated one;
- treat missing evidence as a weakness;
- plan more than the learner's time, or move a backlog of missed work into one day.
