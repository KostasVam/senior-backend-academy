# Academy MCP tools (Part 8.1, P8.1.0)

The Academy MCP server has three tools. All of them read the public curriculum only:

- every tool is annotated `readOnlyHint: true` and `openWorldHint: false`;
- no tool writes anything or reads learner data.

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
  They are never protocol errors:

  | Code               | Meaning                                                                                             |
  | ------------------ | --------------------------------------------------------------------------------------------------- |
  | `invalid-input`    | The arguments break the schema: an unknown key, out of bounds, a malformed ref, id or version       |
  | `empty-query`      | A search with no text and no filter, or a question search without text or a module                  |
  | `not-found`        | An unknown ref, concept or section in this curriculum version (`ref` names it)                      |
  | `invalid-cursor`   | A cursor from another query, or a malformed one                                                     |
  | `version-mismatch` | `expectedCurriculumVersion`, or a cursor, is from another curriculum version (`expected`, `actual`) |
  | `upstream-error`   | The curriculum site is unreachable or malformed, or is between versions mid-deploy. Retry later.    |
  | `output-too-large` | The result would exceed 32 KB even after shortening. Ask for less.                                  |
  | `internal-error`   | An unexpected failure. No details are returned.                                                     |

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

The query needs text or at least one filter. Questions are listed only with text or a module filter. Without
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
{ "error": { "code": "empty-query", "message": "Searching questions needs query text or a module filter." } }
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
`{ guideVersion, format: "markdown", privateLearnerToolsAvailable: false, text }`. The text is static, about
1,000 words (a test keeps it at 1,500 at most). It covers:

- the learning methodology;
- evidence semantics: demonstrated, missing and weak evidence; independent and assisted answers;
  self-assessed answers;
- how resources relate;
- recommended coaching behaviour: one objective, one next action, a direct link, respect for time, few
  alternatives, no prescribing everything, experience is not mastery, Test Out;
- spoiler etiquette;
- limitations, including that private learner tools are not available in this deployment.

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
