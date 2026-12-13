# Curriculum catalogue (Part 8.0, P8.0.3)

An external AI coach (Claude, through an MCP server in a later package) needs to find curriculum resources without
loading the 14 MB of `src/content` into its context. The build therefore publishes a compact, versioned catalogue of
every resource, and one file of sections per resource. Two pure functions work over them: bounded keyword search and
bounded section retrieval with spoilers kept apart.

The code is in `src/domain/coach/catalogue/`. It is plain TypeScript with no Node or DOM API, so that a later package
can bundle it into a Deno Supabase Edge Function. The tests are in `tests/unit/coachCatalogue.test.ts`.

| File          | What it does                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------- |
| `build.ts`    | `buildCatalogue(content)`: the catalogue, and `curriculumVersion(content)`                        |
| `sections.ts` | `resourceSections(content, ref, options)`: bounded sections; `SPOILER_FIELDS`                     |
| `search.ts`   | `searchCatalogue(catalogue, query)`, `lookupEntries(catalogue, refs)` and `checkCatalogueVersion` |
| `emit.ts`     | `coachFiles(content, appVersion)`: the files the build publishes under `coach/`                   |

## Format and versioning

```json
{
  "format": "sba-curriculum-catalogue",
  "schemaVersion": 1,
  "curriculumVersion": "194e9ce00f5b45ec",
  "generatedFrom": { "counts": { "concept": 193, "question": 859, "...": 0 } },
  "entries": [{ "ref": "concept:mvcc", "kind": "concept", "title": "…", "route": "/concepts/mvcc", "...": "…" }]
}
```

- **`schemaVersion`** changes when the shape of the catalogue changes in a way that is not backward compatible.
- **`curriculumVersion`** is 16 hexadecimal digits. Each catalogued item is fingerprinted with the existing
  `fingerprint()` (`src/content-tools/fingerprint.ts`: FNV-1a over canonical JSON, with `review` left out). The glossary
  terms and the module list are fingerprinted the same way, because the catalogue reads them. The `ref=fingerprint`
  lines, each with the item's review status appended (the catalogue publishes it), are sorted and fingerprinted
  together. Any edit to any item, or a change of review status, changes the version; a new review date does not.
  The value is deterministic: the same content gives the same catalogue, byte for byte.
- The catalogue holds content only. `buildCatalogue` has a single parameter, the content kinds listed in
  `CATALOGUE_CONTENT_KEYS`, so no learner data (attempts, notes, settings, profile) can reach the catalogue or a search
  result. There are no timestamps.

The build publishes these files (the `coach-catalogue` plugin in `vite.config.ts`, client build only):

| Path                              | Content                                                                 |
| --------------------------------- | ----------------------------------------------------------------------- |
| `coach/catalogue.json`            | The catalogue                                                           |
| `coach/version.json`              | `{ curriculumVersion, appVersion, schemaVersion }`                      |
| `coach/sections/<kind>/<id>.json` | `{ curriculumVersion, ref, public }`: the public sections, complete     |
| `coach/spoilers/<kind>/<id>.json` | `{ curriculumVersion, ref, spoiler }`, only for resources that have any |

- A `/` in an id (a project stage `lru-cache/eviction`, a primer `kafka/replication`) becomes `~` in the file name.
  Ids are lowercase kebab-case, so `~` cannot clash with another id.
- The file names are deterministic and carry no hash: `version.json` says which curriculum they belong to, and every
  section file repeats its `curriculumVersion`.
- Section files hold complete text. A reader passes them through `boundSections` before handing them on.
- `coach/` is excluded from the service-worker precache (`COACH_FILE` in `vite.config.ts`, checked by the tests). The
  app never imports these modules: the build's entry chunk does not contain the catalogue.

## Entry fields

Empty lists and absent values are omitted.

| Field                            | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ref`, `kind`                    | `kind:id`. The kinds are `concept`, `comparison`, `path`, `specialization`, `visualizer`, `project` (and its stages, `project:<project>/<stage>`), `lesson`, `primer` (`primer:<module>/<subtopic>`), `design`, `incident`, `exercise`, `flashcard` (concept cards) and `question`                                                                                                                                                                                                     |
| `title`                          | The title. A flashcard's title is its front.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `summary`                        | At most 160 characters of plain text, cut at a word. A question has no summary: its title is the only description, and the explanation is never used. A flashcard has none either: the back is the answer. Lessons use their first objective, incidents their alert (which never names the cause), exercises their task.                                                                                                                                                               |
| `modules`, `subtopic`, `domain`  | Curriculum modules (for concepts, lessons and other resources, the modules of their concepts); the subtopic of an item or primer; the foundation domain of a concept                                                                                                                                                                                                                                                                                                                   |
| `concepts`                       | The registry concepts the resource serves, from `resourceManifest` or the item's own objectives. Absent for incidents, designs and diagnostic questions (below).                                                                                                                                                                                                                                                                                                                       |
| `objectives`                     | `{ id: "concept/objective", level }`                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `prerequisites`                  | Concept ids to understand first                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `related`                        | For concepts: the related concepts in the registry                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `difficulty`, `levels`           | The item's difficulty; the levels of the objectives served (for lessons, visualizers and projects, their declared level)                                                                                                                                                                                                                                                                                                                                                               |
| `relevance`                      | The interview relevance of the objectives served, most central first                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `minutes`, `budgetMinutes`       | An estimate (projects: the middle of the declared range of hours); for incidents, the simulated investigation budget                                                                                                                                                                                                                                                                                                                                                                   |
| `review`                         | Review status: `draft`, `reviewed` or `verified`                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `assessment`, `producesEvidence` | From `RESOURCE_DESCRIPTORS`. Concepts, comparisons, paths and specializations are `none` and `false`.                                                                                                                                                                                                                                                                                                                                                                                  |
| `route`                          | The hash route (the app URL is `#<route>`). From `resourceRoute`, or from `conceptRoute`, `comparisonRoute`, `pathRoute` and `specializationRoute` next to it (`catalogueRoute` covers every kind). The tests resolve every route against the router table. A flashcard's route is `/flashcards` and a primer's is `/modules/<module>`: neither opens the item itself, because the app has no page or anchor for one card or one primer. A coach should send the section text instead. |
| `tags`                           | Projects only: their technologies. Item tags are never published: a question's tags (`unacked-messages`, `nack`) or an incident's (`cache-stampede`) can name the defect.                                                                                                                                                                                                                                                                                                              |
| `technologies`                   | Coarse words from the fixed `TECHNOLOGIES` vocabulary (`kafka`, `redis`, `sql`…): those among the item's tags, plus those its module implies. The technology filter reads them; search results never echo them.                                                                                                                                                                                                                                                                        |
| `aliases`                        | For concepts: their aliases, plus the term and expansion of every glossary entry that points to them. For comparisons: the option labels.                                                                                                                                                                                                                                                                                                                                              |

Questions omit `objectives`, `levels` and `prerequisites`: their concepts' entries carry them, and the questions are
859 of the 1,499 entries (see "Sizes").

Some entries leave out fields that would give the answer away:

- **Diagnostic questions carry no concepts.** These are the formats whose task is to find or explain a cause from
  evidence: `identify-bug`, `concurrency-issue`, `predict-output`, `sql-analysis`, `execution-plan`, `logs-metrics`
  and `case-study` (`DIAGNOSTIC_FORMATS`). For them the assessed concept is the diagnosis: an identify-bug item mapped
  to `lost-update` names its bug. Formats that ask about a topic the prompt itself names keep their concepts. These are
  choice, true-false, complexity, estimation, completion, matching, ordering, comparison and open questions. As a
  result, a `concept` filter does not find diagnostic questions.
- **Incidents and designs** carry only their title, summary (the alert or the brief), modules, subtopic, difficulty,
  minutes or budget, review status, route and coarse technologies. They have no tags and no concepts, objectives or
  prerequisites: tags such as `split-brain` or `lock-queue`, and the concepts an incident assesses, name the cause.
  The same applies to a design's reference approach.
- **Known residual:** some incident ids name the cause (`incident-hibernate-n-plus-one`), and so do their routes. They
  are already visible in the app's URLs. Renaming them needs a migration of saved attempts, which is follow-up work
  outside this package.

## Spoiler separation

The content is public: the repository and the built site hold every answer. The separation is **educational spoiler
protection, not secrecy**. A coach that reads only the public sections can set a learner work without giving away the
answer. It reads the spoiler sections only after the learner has attempted the work, or on the learner's request.

`resourceSections(content, ref, { section?, offset?, maxChars?, includeSpoilers? })` returns `{ ref, public, spoiler }`.
Spoiler sections come as stubs, `{ id, title, kind, length, withheld: true }` without text. The one exception is a
request for a single spoiler section by id with `includeSpoilers: true`: then that section's text is returned. The
published `coach/spoilers/` files are a separate fetch and hold the full text. Each section is
`{ id, title, kind, text }`, where `kind` is one of `statement`, `outline`, `teaching`, `worked-example`, `hint`,
`answer`, `rationale`, `model-answer`, `rubric`, `solution`, `reference`, `debrief` or `follow-up`. The text is
Markdown.

| Kind                                     | Public                                                                                                                       | Spoiler                                                                                                                                              |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| concept                                  | Summary, objectives, prerequisites, related concepts, resources, with links                                                  | None                                                                                                                                                 |
| lesson                                   | Objectives, an outline, then one section per segment (`segment.<id>`). Worked examples are teaching material and are public. | None                                                                                                                                                 |
| exercise                                 | Task; SQL schema and data; starter; Python example cases                                                                     | Hints, reference solution, explanation, hidden cases, hidden data sets, check query, known wrong solutions                                           |
| project                                  | Summary and purpose, requirements, invariants and assumptions, stage list                                                    | Interview considerations, engineering discussion, known incorrect implementations                                                                    |
| project stage                            | Goal, tasks, deliverables, acceptance criteria, completion                                                                   | Hints, guidance, common mistakes                                                                                                                     |
| design                                   | Summary, each section's brief and prompts, capacity givens                                                                   | Section references and rubrics, the worked capacity estimate, reference designs, structural checks, failure injections, follow-ups, Studio reference |
| incident                                 | Alert, context (no lesson list: see below)                                                                                   | Assessed steps, hypotheses, mitigations and fixes; the analysis rubric; debrief; investigation reference; leadership reference                       |
| question                                 | Prompt with exhibits; how to answer, with the options                                                                        | Hints, answer key, program output, rationales, explanation, production implications, misconceptions, model answer, rubric, follow-ups                |
| flashcard                                | Front                                                                                                                        | Back                                                                                                                                                 |
| visualizer                               | Summary, what it teaches, assumptions, prediction prompts and options, independent checks                                    | Prediction answers and explanations                                                                                                                  |
| primer, path, specialization, comparison | Everything                                                                                                                   | None                                                                                                                                                 |

Incidents declare no prerequisites. A list of lessons on the concepts an incident assesses would name its cause, so
incident sections have no lesson list.

Choices are shown with neutral labels (A, B, C… in text order), never with their authored ids or in authored order:
ids such as `promotion-outran-marking` and the order of an ordering question would give the answer away. The answer
key uses the same labels. A code exhibit's `expectedOutput` is never public.

`SPOILER_FIELDS` in `sections.ts` lists, per kind, every field that must never reach a public section or the catalogue
(item `tags` included), as paths into
the raw item (`options[].rationale`, `sections{}.reference`, `cases[!example]`). It was checked against the schemas in
`src/domain/content`. The tests enforce it in two ways:

1. **Planted markers.** For every item, a copy has every value under every spoiler path replaced by a unique marker.
   The test then builds the public sections of the copy and asserts that no marker appears. That covers 45,116
   planted values with zero leaks.
2. **Planted markers in the catalogue.** Every spoiler field of every item, tags included, is planted at once and the
   catalogue is built from the result: no marker appears in it.
3. **Real values.** Every spoiler string of 24 characters or more must not appear in the item's public sections,
   unless the item also states it in a field that is not a spoiler. Examples are an option that is also the program's
   output, or a wrong query that is also the starter.

## Bounds

- A section's text is at most 4,000 characters (`SECTION_MAX_CHARS`). A longer one comes with
  `{ offset, length, truncated: true, nextOffset }`. Ask for `{ section: id, offset: nextOffset }` to continue.
- One array of a response holds at most 16,000 characters (`SECTIONS_TOTAL_CHARS`). Sections after that come as stubs
  with empty text and `nextOffset: 0`, to be fetched by id.
- An unknown ref, or an unknown section id, gives `{ status: 'not-found', ref, message }`.
- A `maxChars` or `offset` that is not a finite number gives `{ status: 'invalid-query', message }`.

## Search

`searchCatalogue(catalogue, query)` takes the following query and returns
`{ curriculumVersion, results, nextCursor?, total, totalCapped, truncated, questionsExcluded? }`, or `{ error: { code, message } }`.

```ts
{ q?, kinds?, modules?, technologies?, difficulty?, level?, relevance?,
  concept?, prerequisiteOf?, relatedTo?, limit = 10, cursor?, expectedVersion? }
```

- **Scoring** is the app's own (`src/app/search.ts`). Each query term must match. A term scores 6 at the start of the
  title and 4 elsewhere in it, 4 in an alias, and 1 in the id, summary, project tags or concept ids. Add 20 when the whole query
  is an alias or the title. The total is multiplied by 10, then the kind rank is subtracted: concepts first, then guided
  material, then labs, then cards and questions. Ties are broken by title, then by ref, in code-unit order rather than
  `localeCompare`, so the order is the same in every runtime. There are no vectors and no embeddings.
- **Filters** combine with AND:
  - `kinds`, `modules` and `technologies` match any of their values. A technology matches a coarse technology, a
    project tag in kebab case, or an alias.
  - `difficulty` must be equal. `level` and `relevance` must be among the entry's own.
  - `concept` matches the resources that serve the concept, and the concept itself.
  - `prerequisiteOf: X` matches the resources on X's prerequisites, as the registry records them. `relatedTo: X` does
    the same for the concepts related to X, in either direction.
- **Limits:**
  - `limit` defaults to 10, and anything above 25 is lowered to 25.
  - A page is at most 16 KB of JSON (`MAX_PAGE_BYTES`). When the byte budget shortens a page, `truncated` is true and
    `nextCursor` continues from where it stopped.
  - At most 500 matches are counted and paged (`total`, `totalCapped`).
- **Cursors** are `<offset>.<query hash>.<version prefix>`. The hash sorts the list filters, so their order does not
  matter. A cursor from another query is `invalid-cursor`. A cursor
  from another curriculum version is `version-mismatch`.
- **Validation:**
  - A query with no text and no filter is rejected with `empty-query`: listing the whole question bank is not a search.
  - Questions are listed only for query text, a module filter or a concept filter (`concept`). `kinds: ['question']`
    without any of them is rejected with `empty-query`. Without `kinds`, such a query leaves questions out and says so
    with `questionsExcluded: true`. (The concept filter was added after production acceptance, where Claude searched
    the questions of one concept and was refused.)
    The residual risk is small. The catalogue is public, a module holds 20 to 69 questions, and entries
    carry no answer text: titles never give the answer away (schema.ts), and tags and diagnostic concepts are not
    published.
  - Query text is at most 200 characters, and ids must match `^[a-z0-9][a-z0-9-]*(/[a-z0-9][a-z0-9-]*)?$`.
  - Kinds, difficulty, relevance and level are checked against their vocabularies.
  - An unknown concept in a filter is `not-found`.
- **`lookupEntries(catalogue, refs)`** returns at most 25 refs. It reports refs that were removed or never existed as
  `{ ref, status: 'not-found' }`.
- **`checkCatalogueVersion(catalogue, expected)`** reports `version-mismatch`, with `expected` and `actual`, when a
  client's saved version is not the catalogue's. A query's `expectedVersion` does the same check before searching.

## Sizes

Measured on the current content (1,499 entries, `curriculumVersion` `194e9ce00f5b45ec`):

| What                            | Size                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| `coach/catalogue.json`          | 774,061 bytes raw; 128,663 gzip (level 6), 127,552 gzip -9, 94,283 brotli          |
| `coach/sections/` (1,499 files) | 3.82 MB                                                                            |
| `coach/spoilers/` (1,114 files) | 6.62 MB                                                                            |
| Added to `dist/`                | 2,615 files, 11.22 MB (the site is 3,123 files, 56.9 MB; GitHub Pages allows 1 GB) |
| Build time                      | About 1.1 s for the `coach-catalogue` plugin                                       |

The gzip size is above the 100 KB aim. Questions omit what their concepts carry (objectives, levels, prerequisites)
and every item's tags, and summaries are capped at 160 characters. What remains is mostly unique text that search
needs: 1,499 titles, concept summaries and aliases. The catalogue is read by the server, not put into the model's
context: search returns at most 16 KB a page.

About 2,600 small files are fine for GitHub Pages. A server fetches one file per resource it opens, which per-kind
chunk files would not allow.
