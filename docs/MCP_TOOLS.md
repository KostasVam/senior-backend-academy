# Academy MCP tools (Part 8.1, P8.1.0 and P8.1.2)

The Academy MCP server has eleven tools: three public curriculum tools (P8.1.0) and eight private learner
tools (P8.1.2, [below](#private-learner-tools-p812)).

- every tool is annotated `readOnlyHint: true` and `openWorldHint: false`;
- no tool writes anything: not progress, mastery, evidence, retention, assessments or completion;
- the private tools read only the learner's own shared coach context and `coach_status()`, with the
  learner's own token. No tool takes a user id, runs SQL or reads the progress snapshot.

Setup and limits are in [MCP_SETUP.md](MCP_SETUP.md), and the catalogue behind the tools is described in
[CURRICULUM_CATALOGUE.md](CURRICULUM_CATALOGUE.md). The code is in `supabase/functions/academy-mcp/tools.ts`.

## Conventions

- **Transport:** MCP Streamable HTTP, stateless. The server supports the 2025 `initialize` handshake and the
  2026-07-28 revision (`server/discover`), through the SDK's `createMcpHandler`.
- **Results:** `structuredContent` carries the result, and a text block repeats it as JSON. Each tool declares
  an `outputSchema`.
- **Input:** every input schema is strict. An unknown property is an error, and every string, list and number
  has a bound. The handler validates the input itself, so every invalid call gets the stable code
  `invalid-input` and a short message naming the field.
- **Errors** are tool results with `isError: true` and `structuredContent` `{ error: { code, message, … } }`.
  They carry no freshness metadata and no `evaluatedAt`: an error says nothing about the learner. They are
  never protocol errors:

  | Code               | Meaning                                                                                             |
  | ------------------ | --------------------------------------------------------------------------------------------------- |
  | `invalid-input`    | The arguments break the schema: an unknown key, out of bounds, a malformed ref, id or version       |
  | `empty-query`      | A search with no text and no filter, or a question search without text, a module or a concept        |
  | `not-found`        | An unknown ref, concept or section in this curriculum version (`ref` names it)                      |
  | `invalid-cursor`   | A cursor from another query, or a malformed one                                                     |
  | `version-mismatch` | `expectedCurriculumVersion`, or a cursor, is from another curriculum version (`expected`, `actual`) |
  | `upstream-error`   | The curriculum site is unreachable or malformed, or is between versions mid-deploy. Retry later.    |
  | `output-too-large` | The result would exceed 32 KB even after shortening. Ask for less.                                  |
  | `internal-error`   | An unexpected failure. No details are returned.                                                     |

  Private learner tools add:

  | Code                       | Meaning                                                                                  |
  | -------------------------- | ---------------------------------------------------------------------------------------- |
  | `not-configured`           | This deployment has no learner data access (no `SUPABASE_URL` and anon key, or invalid). |
  | `access-denied`            | The database refused the learner's token (HTTP 401 or 403 from the Data API).            |
  | `learner-data-unavailable` | The Data API failed, timed out or answered malformed. Retry later.                       |
  | `context-too-large`        | The stored context is over 256 KiB, or the Data API response over 320 KiB.               |
  | `rate-limited`             | Over 60 private tool calls a minute for this learner, in one isolate.                    |

- **Output cap:** at most 32 KB (32,768 bytes) per result. The cap counts the JSON of the whole tool result:
  the structured content plus its text copy, which repeats it as an escaped string. The JSON-RPC envelope
  around it adds under 200 bytes.
  - **Search:** when a page would exceed the cap, it carries fewer results than `limit`, with
    `truncated: true` and a `nextCursor` that continues where it stopped.
  - **Resources:** later public sections are sent as stubs. Their `text` is empty, with `truncated: true` and
    `nextOffset`, and `truncation` lists the shortened sections.
- **Versions:** every successful result carries `curriculumVersion`. Pass it back as
  `expectedCurriculumVersion` to learn when the curriculum has changed.
- **Links:** every resource carries `url`, which is `ACADEMY_SITE_URL` + `#` + `route`. It opens the resource
  in the app.

HTTP-level answers, outside MCP:

| Status | When                                                                                                                                          |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 503    | The authorization configuration is missing or invalid (`authorization-not-configured`), on every request and method (P8.1.1)                |
| 401    | No token, or an invalid, expired, wrongly addressed or first-party token; `WWW-Authenticate` points to the RFC 9728 metadata (P8.1.1)        |
| 403    | A valid token of a client or user that is not allowlisted (`client-not-allowed`, `user-not-allowed`) (P8.1.1)                                |
| 413    | The request body is over 64 KB, with or without `Content-Length` (`request-too-large`)                                                        |
| 429    | Over 120 requests a minute per token subject and client, or 600 a minute per address before authorization, in one isolate (`retry-after`)    |
| 403    | A browser `Origin` that is not localhost                                                                                                      |
| 405    | GET or DELETE: there is no session and no GET stream                                                                                          |

## `search_curriculum`

Keyword search over the catalogue. It wraps `searchCatalogue`, so the scoring, filters and cursors are those
described in CURRICULUM_CATALOGUE.md.

| Input                                    | Type and bounds                                                                                                                                                         |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `q`                                      | string, at most 200 characters; every word must match                                                                                                                   |
| `kinds`                                  | at most 25 of `concept`, `comparison`, `path`, `specialization`, `visualizer`, `project`, `lesson`, `primer`, `design`, `incident`, `exercise`, `flashcard`, `question` |
| `modules`                                | at most 25 module ids (lowercase kebab-case, at most 80 characters)                                                                                                     |
| `technologies`                           | at most 25 short names, for example `kafka` or `Spring Boot`                                                                                                            |
| `difficulty`                             | `foundational`, `intermediate`, `advanced` or `expert`                                                                                                                  |
| `level`                                  | integer from 1 to 5                                                                                                                                                     |
| `relevance`                              | `essential`, `expected`, `advanced` or `specialist`                                                                                                                     |
| `concept`, `prerequisiteOf`, `relatedTo` | a concept id                                                                                                                                                            |
| `limit`                                  | integer from 1 to 25; the default is 10                                                                                                                                 |
| `cursor`                                 | `nextCursor` from the previous page of the same query (at most 40 characters)                                                                                           |
| `expectedCurriculumVersion`              | 16 hexadecimal digits                                                                                                                                                   |

The query needs text or at least one filter. Questions are listed only with text, a module filter or a concept filter. Without
`kinds`, such a query leaves questions out and sets `questionsExcluded: true`.

The output is `{ curriculumVersion, results, nextCursor?, total, totalCapped, truncated, questionsExcluded? }`.
Each result is a catalogue entry (no answers, no item tags) with `score` and `url`. Here is
`{ "q": "stakeholder", "limit": 2 }` over the test fixture site:

```json
{
  "curriculumVersion": "194e9ce00f5b45ec",
  "results": [
    {
      "ref": "question:leadership-collab-001",
      "kind": "question",
      "assessment": "mixed",
      "producesEvidence": true,
      "route": "/question/leadership-collab-001",
      "title": "Disagreeing with a stakeholder about scope or a deadline",
      "modules": ["leadership"],
      "subtopic": "collaboration-influence",
      "difficulty": "advanced",
      "minutes": 7,
      "review": "reviewed",
      "score": 36,
      "url": "http://host.docker.internal:54390/#/question/leadership-collab-001"
    },
    {
      "ref": "flashcard:concept-leadership-interests-positions",
      "kind": "flashcard",
      "assessment": "self",
      "producesEvidence": false,
      "route": "/flashcards",
      "title": "In a disagreement with a stakeholder, what is the difference between a position and an interest?",
      "modules": ["leadership"],
      "subtopic": "collaboration-influence",
      "score": 36,
      "url": "http://host.docker.internal:54390/#/flashcards"
    }
  ],
  "total": 2,
  "totalCapped": false,
  "truncated": false
}
```

Errors from the test run:

```json
{ "error": { "code": "invalid-input", "message": "limit: Too big: expected number to be <=25" } }
{ "error": { "code": "empty-query", "message": "Searching questions needs query text, a module filter or a concept filter." } }
```

## `get_resource`

This tool returns the sections of one resource. It wraps `boundSections`, applied to the published
`coach/sections/…` and `coach/spoilers/…` files.

| Input                       | Type and bounds                                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `ref` (required)            | `kind:id`, at most 200 characters, matching the catalogue's ref pattern                                    |
| `section`                   | a section id from an earlier result (`prompt`, `segment.explain`, `model-answer`…), at most 100 characters |
| `offset`                    | integer ≥ 0, used with `section`: continue from `nextOffset`                                               |
| `maxChars`                  | integer from 1 to 4,000: the number of characters per section                                              |
| `includeSpoilers`           | boolean, `false` by default                                                                                |
| `expectedCurriculumVersion` | 16 hexadecimal digits                                                                                      |

The output is
`{ curriculumVersion, ref, kind, title, route, url, public, spoiler, spoilerPolicy, notice?, truncation? }`.

- `public` holds the sections a learner sees before answering, with their text. A section is cut at 4,000
  characters (`offset`, `length`, `truncated`, `nextOffset`). After 16,000 characters in total, the remaining
  sections have empty text, to be fetched by id.
- `spoiler` holds stubs, `{ id, title, kind, length, withheld: true }`, unless `section` names one spoiler
  section **and** `includeSpoilers` is `true`. Only then is that section's text returned. `includeSpoilers`
  without `section` still returns stubs, with a `notice` that says so. Naming a spoiler section without
  `includeSpoilers` returns its stub, with a `notice`.

The default call `{ "ref": "question:leadership-collab-001" }`, from the test run, gives:

```json
{
  "curriculumVersion": "194e9ce00f5b45ec",
  "ref": "question:leadership-collab-001",
  "kind": "question",
  "title": "Disagreeing with a stakeholder about scope or a deadline",
  "route": "/question/leadership-collab-001",
  "url": "http://host.docker.internal:54390/#/question/leadership-collab-001",
  "public": [
    {
      "id": "prompt",
      "title": "Prompt",
      "kind": "statement",
      "text": "Tell me about a time you disagreed with a product manager or business stakeholder about the scope or the deadline of a project. What was the disagreement, how did you handle it, and how did it end?"
    },
    {
      "id": "options",
      "title": "How to answer",
      "kind": "statement",
      "text": "Open answer, self-assessed against a rubric after answering."
    }
  ],
  "spoiler": [
    { "id": "rubric", "title": "Rubric", "kind": "rubric", "length": 1339, "withheld": true },
    { "id": "explanation", "title": "Explanation", "kind": "answer", "length": 1345, "withheld": true },
    { "id": "production", "title": "Production implications", "kind": "answer", "length": 503, "withheld": true },
    { "id": "misconceptions", "title": "Misconceptions", "kind": "rationale", "length": 363, "withheld": true },
    { "id": "model-answer", "title": "Model answer", "kind": "model-answer", "length": 1743, "withheld": true },
    { "id": "follow-ups", "title": "Follow-up questions", "kind": "follow-up", "length": 2727, "withheld": true }
  ],
  "spoilerPolicy": "Spoiler sections (hints, answers, model answers, solutions, debriefs) are stubs without text. Ask for one by section id with includeSpoilers: true only after the learner has attempted the work, or when they ask for it."
}
```

A single spoiler section, `{ "ref": "question:leadership-collab-001", "section": "model-answer",
"includeSpoilers": true, "maxChars": 300 }`, gives `public: []`. Its `spoiler` array is:

```json
[
  {
    "id": "model-answer",
    "title": "Model answer",
    "kind": "model-answer",
    "text": "**Situation.** At a consumer lender (fictional), product wanted a new repayment-holiday feature live by 1 March. …",
    "offset": 0,
    "length": 1743,
    "truncated": true,
    "nextOffset": 300
  }
]
```

## `get_coaching_guide`

This tool takes no input (`{}`, strict). It returns
`{ guideVersion, format: "markdown", privateLearnerToolsAvailable, text }`. `privateLearnerToolsAvailable` is
true when the deployment has learner data access configured; whether this learner shares a context is only
known by calling a private tool. The text is static, about 1,600 words at most (a test counts them). The
current version is 6 (Part 9B: the version 2 context fields; version 5 added the evidence semantics of
docs/LEARNING_EVIDENCE_MODEL.md), deployed on 2026-12-21 with the owner's approval. It covers:

- the learning methodology;
- evidence semantics: demonstrated, missing and weak evidence; independent and assisted answers;
  self-assessed answers;
- how resources relate;
- recommended coaching behaviour: one objective, one next action, a direct link, respect for time, few
  alternatives, no prescribing everything, experience is not mastery, Test Out;
- spoiler etiquette;
- the private learner tools: when to call which, the statuses, freshness and stale data, untrusted learner
  text, and that the summary is not the record and nothing can be written.

## Private learner tools (P8.1.2)

**Pending owner approval:** the private tools read learner data with the learner's OAuth token against the same
project's Data API (`${SUPABASE_URL}/rest/v1/rpc/get_coach_context` and `rpc/coach_status`). This access path
is isolated in `supabase/functions/academy-mcp/learner.ts`; the handlers are in `private.ts`.

- **Identity** comes only from the verified token's `sub`. No tool has a user id parameter; an extra property
  such as `userId` is `invalid-input`. The database applies RLS (`user_id = auth.uid()`) and the client and
  user allowlists again.
- **The token** goes to `SUPABASE_URL` only, which must be the token issuer's origin. The one exception is the
  local stack: `SUPABASE_URL` host `kong` or `host.docker.internal` over http, paired with an issuer host
  `127.0.0.1` or `localhost` over http at the configured API port (`54321`, or `SUPABASE_LOCAL_API_PORT`).
  Every other mismatch leaves the private tools `not-configured`. It is never sent to
  `ACADEMY_SITE_URL` or anywhere else; the cloud test counts site requests with an `Authorization` header and
  finds none. The function holds the anon key only; a secret or service-role key is refused at start.
- **Read-only:** two `SELECT`-only RPCs, `POST` with an empty body, `redirect: "error"`, 5 s timeout.
- **What the learner shares:** the Academy pushes the compact `weekly` coach context after a successful sync,
  only while "Share with my AI connector" is on (Coach page) and sharing is on for the account in the
  database (`coach_sharing`, switched by `enable_coach_sharing(p_consent_at)` and `delete_coach_context`). Learner-authored text (the background) is in it
  only if the learner ticks "Share my background text too".
- **Limits:** 60 private calls a minute per learner per isolate (`rate-limited`); every result at most 32 KB,
  `get_learner_context` at most 64 KiB; lists are capped (40 concepts, 25 modules, 15 misconceptions,
  12 prerequisite gaps, 15 reviews, 8 next actions, 20 activities, 10 projects). A result over its cap is
  built again with smaller list caps and carries `shortened: { scale, note }`; `omitted` counts say what is
  not shown. Responses are `Cache-Control: no-store`; logs carry codes only.

### Input

Every private tool takes `{}` (strict), except `get_concept_evidence`, which takes
`{ conceptId }`: a string of at most 80 characters matching `^[a-z0-9][a-z0-9-]*$`.

### Statuses

Every private result is `{ status, freshness, … }` with one of:

| `status`      | When                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| `ok`          | A valid shared context was read. The rest of the result comes from it.                                         |
| `sharing-off` | No shared context: sharing is off, was turned off, or nothing was synced since it was turned on. By design the database answers the same in all three cases. Nothing about the learner is returned or invented. |
| `no-context`  | A stored context exists but cannot be used (`reason`: `unsupported-schema-version` or `invalid-context`).      |

Real `sharing-off` result (local stack, after the learner turned sharing off):

```json
{
  "status": "sharing-off",
  "freshness": {
    "evaluatedAt": "2026-12-12T18:49:57.708Z",
    "snapshotRevision": null,
    "cloudRevision": null,
    "generatedAt": null,
    "curriculumVersion": null
  },
  "message": "No shared coach context. The learner has not turned on “Share with my AI connector” on the Academy’s Coach page, has turned it off, or has not synced since turning it on; by design the Academy cannot tell which. Nothing is known about this learner’s progress: do not guess or invent it. …",
  "links": { "coach": "http://host.docker.internal:54390/#/coach" }
}
```

### Freshness

Every `ok` result carries `freshness`:

| Field                                    | Meaning                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| `evaluatedAt`                            | When the tool ran; time-dependent parts are recomputed for this moment                     |
| `snapshotRevision`                       | The sync revision the context was built from                                               |
| `cloudRevision`                          | The learner's latest synced revision (`coach_status()`), or null if unknown                |
| `generatedAt`, `sharedAt`                | When the Academy built the context, and when it was stored                                 |
| `curriculumVersion`                      | The curriculum the context was built against; `siteCurriculumVersion` is the live one      |
| `ageHours`, `maxAgeHours`                | Age of the context, from the earlier of `generatedAt` (device clock) and `sharedAt` (the database's `updated_at`); older than 24 hours is stale |
| `sharedAgeHours`                         | Time since the database stored it                                                           |
| `planDay`                                | The study day of the stored plan (04:00 to 04:00 in the learner's time zone offset)        |
| `stale`, `flags`, `staleReasons`, `guidance` | Whether to trust it as current, why, and what to tell the learner                     |

`flags`: `behindCloud` (the learner synced a newer revision than the context), `planDayPassed` (the plan's
study day is over), `contextOld` (older than 24 hours) and `generatedInFuture` (`generatedAt` more than
5 minutes after now or after `sharedAt`: the device clock is wrong), each of which makes `stale` true; and
`curriculumChanged`, `cloudRevisionUnknown` and `evidenceStale`, which are reported but do not. Nothing is
re-planned: a stale plan is returned as stored, with `stalePlan: true` and a notice. Real stale freshness,
after the learner synced revision 2 without a new projection:

```json
{
  "snapshotRevision": 1,
  "cloudRevision": 2,
  "stale": true,
  "flags": { "behindCloud": true, "planDayPassed": false, "contextOld": false, "curriculumChanged": false, "cloudRevisionUnknown": false, "evidenceStale": false },
  "staleReasons": ["The learner has synced newer progress (cloud revision 2) than this context (revision 1)."],
  "planDay": { "start": "2026-12-12T02:00:00.000Z", "end": "2026-12-13T02:00:00.000Z", "timezoneOffsetMinutes": 120 },
  "guidance": "Stale: treat this as a past view of the learner, say so, and ask them to open the Academy (which syncs and shares a new context) before relying on it."
}
```

### Links

Every route in a private result has a `url` beside it: `ACADEMY_SITE_URL` + `#` + route (concepts
`/concepts/<id>`, questions `/question/<id>`, projects `/projects/<id>`, the plan `/plan`). `links` holds the
relevant pages.

### The tools

| Tool                    | Returns (besides `status` and `freshness`)                                                                                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_learner_context`   | `context`: the whole shared context without its `untrusted` part; `untrusted`: `{ label: "UNTRUSTED LEARNER-AUTHORED TEXT", warning, handling, items: [{ field, authoredBy: "learner", trusted: false, text }] }`, or absent. At most 64 KiB. |
| `get_progress_summary`  | `goal`, `targetRole`, `plan`, `interviewDate`, `daysUntilInterview` (recomputed), `evidence` counts, `modules`, `activity`, `limitations`                                                          |
| `get_priority_gaps`     | `confirmedWeakness` (needs practice, with counts), `missingEvidence` (missing dimensions, prerequisite gaps, starting points), `misconceptions` (`open`, `resolved`), `retentionRisk`, `conceptsOmitted` |
| `get_due_reviews`       | `reviews` with `dueNow`, `overdueHours` or `dueInHours` recomputed from `dueAt`; `countsAtGeneration` (not recomputed); `conceptChecks`                                                           |
| `get_concept_evidence`  | `found`; when found, `concept` (state, reason, counts, missing dimensions), its `misconceptions`, `prerequisiteGaps`, `nextActions`. Only concepts in the shared context are known.              |
| `get_daily_plan`        | The stored `plan` (activities with minutes and links), `planDay`, `stalePlan`, `durationsAreEstimates`                                                                                           |
| `get_recent_activity`   | `activity`: recent study days and minutes, labelled as recorded by the Academy                                                                                                                    |
| `get_project_progress`  | `projects` with stages, `selfReported: true` (project stages are the learner's own ticks), `omitted`                                                                                              |

**Context versions (Part 9B, deployed 2026-12-21).** The tools read stored contexts of schema version 1 and 2, and the
stored version must equal the payload's. With a version 2 context, `get_concept_evidence` and `get_learner_context`
also return the v2 concept fields (`coverage`, `automaticCorrect`, `limitations`, `reviewClock`), the concepts of
`get_priority_gaps` carry `limitations`, and `get_daily_plan` carries `plan.schedule` when reviews were due. With a
version 1 context these are absent. Fields: `docs/COACH_CONTEXT_CONTRACT.md`, "Version 2 fields". Deployment:
`docs/PRODUCTION_CHANGE_SET_9B.md`.

Real `get_due_reviews` excerpt (fixture context, local stack):

```json
{
  "status": "ok",
  "note": "Recomputed from the stored due times at evaluatedAt. Only the soonest reviews are in the shared context; countsAtGeneration are as of generatedAt and are not recomputed. Reviews are done in the Academy (Today).",
  "reviews": [
    { "itemId": "kafka-isr-basics", "dueAt": "2026-12-12T16:49:52.186Z", "dueNow": true, "overdueHours": 2 },
    { "itemId": "db-index-001", "dueAt": "2026-12-12T21:49:52.186Z", "dueNow": false, "dueInHours": 3 }
  ],
  "dueNowAmongListed": 1,
  "countsAtGeneration": { "overdue": 1, "today": 2, "nextDays": [2, 1, 0, 3, 0, 0, 1] },
  "conceptChecks": [
    { "conceptId": "idempotency", "title": "Idempotent consumers", "nextCheckDueAt": "2026-12-12T17:49:52.186Z", "dueNow": true, "url": "http://host.docker.internal:54390/#/concepts/idempotency" }
  ],
  "links": { "today": "http://host.docker.internal:54390/#/plan", "flashcards": "http://host.docker.internal:54390/#/flashcards" }
}
```

Real error for a malformed concept id:

```json
{ "error": { "code": "invalid-input", "message": "conceptId: A concept id is lowercase kebab-case, for example kafka-isr." } }
```

## Measured locally

These figures are from the test run (`tests/cloud/mcp.test.ts`, fixture site of 47 entries) and from a manual
run against the full built site (`dist/coach`, 1,499 entries). They were taken on Windows with Docker Desktop
and the edge runtime v1.81.0. The bytes are of the whole tool result, which holds the structured content and
its text copy.

| Call                                                                          | Result size         | Time     |
| ----------------------------------------------------------------------------- | ------------------- | -------- |
| `search_curriculum` `q=leadership` (10 results)                               | 10,036 B            | 6–9 ms   |
| `search_curriculum` `limit=25`                                                | 23,156 B            | 8 ms     |
| `get_resource` default (question)                                             | 3,299 B             | 9 ms     |
| `get_resource` one spoiler section                                            | 4,965 B             | 7 ms     |
| `get_coaching_guide`                                                          | 13,865 B            | 7 ms     |
| Full site, first search after start (fetches and parses the 774 KB catalogue) | 20.6 KB on the wire | 436 ms   |
| Full site, later searches and resources                                       | 5–37 KB on the wire | 12–25 ms |

Private tools (P8.1.2, `tests/cloud/coachTools.test.ts`, fixture context of about 9 KB, warm isolate, each
call making two Data API requests in parallel):

| Call                                     | Result size | Time     |
| ---------------------------------------- | ----------- | -------- |
| `get_learner_context` (with background)  | 15,594 B    | 12 ms    |
| `get_progress_summary`                   | 4,844 B     | 10 ms    |
| `get_priority_gaps`                      | 8,126 B     | 9 ms     |
| `get_due_reviews`                        | 3,924 B     | 10 ms    |
| `get_concept_evidence`                   | 4,410 B     | 10 ms    |
| `get_daily_plan`                         | 3,392 B     | 10 ms    |
| `get_recent_activity`                    | 3,790 B     | 10 ms    |
| `get_project_progress`                   | 2,746 B     | 10 ms    |
| `get_progress_summary`, stale            | 5,154 B     | 10 ms    |
| any private tool, `sharing-off`          | 1,442 B     | 9–10 ms  |
