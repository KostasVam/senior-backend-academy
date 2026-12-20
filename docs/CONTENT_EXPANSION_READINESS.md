# Content expansion readiness (Part 9B, P9B.13)

Date: 2026-12-20. Parts 9C to 9E will add a lot of content. This page says what the Academy can carry, how
far it was measured, what an author must do so that the new loading stays correct, and which known gaps in
the current content stay open. It changes no content. Part 7C, bulk content loading and the external
curriculum audit were not started.

## Current size (from the repository, 2026-12-20)

| Measure | Count | Source |
| --- | ---: | --- |
| Concepts | 208 | `npm run audit:assessment` |
| Objectives | 635 | same |
| Essential objectives | 270 | same |
| Questions | 933 | benchmark curriculum summary (`bench/`, profile `real`) |
| Lessons | 92 | same |
| Code Lab exercises | 42 | same |
| Competencies (families) | 168 (18) | `npm run audit:competencies` |
| Competency mappings | 2,107, with 115 gaps | same |
| Start-up metadata | 565 KB of JSON | benchmark, `startup: metadata JSON bytes` |

## Known content gaps that stay open

These are listed so they are not lost in the expansion. They are content work, not engineering.

- **154 essential objectives have exactly one item** (124 concepts carry the `essential-single-item` flag).
  One question alone shows such an objective, and a check after a delay cannot use a new question on it.
  This is also why AI-049's "retained through familiar questions only" note appears: there is no unseen
  question to ask. Source: `docs/ASSESSMENT_COVERAGE_REPORT.md` sections 2 and 3 (generated, up to date).
- **15 weak mappings on essential objectives** (27 weak in all, 0 wrong after the Part 9A correction): the item
  is related, but a correct answer does not really show the objective. Listed in
  `docs/ASSESSMENT_COVERAGE_REPORT.md`, section 5. Removing one would make objectives unassessable or change
  which answers count, so it waits for replacement items.
- **9 resources are still `draft`** (`review.status`), in 7 source files under `src/content/` (concept files
  for databases, distributed systems and software engineering; the normalization lesson; two database
  modules; the design-patterns primer). Counted with a text search for `status: 'draft'`; no human has
  reviewed them.
- **182 assessable items map to no concept**, so they count toward no concept's state.
- **Role emphasis (Part 9B, AI-025):** the leadership module has 3 concepts, 1 lesson and 20 questions;
  nothing covers mentoring or influence. The Lead profile therefore has little to bring forward. Reported, not
  filled (Part 7C is not started).

## What the content model supports, and what it does not

| Need | Today |
| --- | --- |
| Explanations | One `explanation`, one `modelAnswer` and `productionImplications` per question; lessons have sections. **No** alternative explanations at different levels for the same item. |
| Levels | Objectives have levels 1 to 5 and relevance; rubrics have `must`, `senior` and `staff` items. Questions have a difficulty. |
| Misconceptions | Per question (`misconceptions`), tracked per learner. |
| Version applicability | `versions` notes per question (a technology version and what changes). |
| References and provenance | `references` (at least one per question) and `review` (status, checks done, reviewer kind; a second model is not independent verification). **No** per-claim provenance. |
| Traces | Visualizers and incidents show steps; questions have exhibits. **No** general step-by-step trace format for questions. |
| Code | Code Lab exercises with tests and verified reference solutions (`npm run content:exercises`). |

New kinds of content beyond these need a schema change and a migration of the content validation; none is
known to be blocking, so none was made in Part 9B.

## Measured scale

The benchmark (`npm run bench`, `docs/PERFORMANCE_BUDGETS.md`) runs the learning engine on synthetic
curricula that pass the real schemas: MEDIUM (500 concepts, 5,000 questions), LARGE (2,000 concepts, 25,000
questions, 2,000 lessons, 1,000 exercises, 100,000 attempts) and STRESS (5,000 concepts, 100,000 questions,
500,000 attempts; algorithmic suites only, when the machine has the memory). Synthetic ids start with `syn-`
and the production build is checked to contain none (`npm run check:synthetic`).

What limits growth after Part 9B, measured:

- **Start-up metadata grows with the item count.** Every item's metadata is in the start-up chunk: 565 KB at
  today's size, 2.7 MB at MEDIUM. Parsing and indexing it took 43 ms at LARGE in Node. A split into core and
  display metadata was planned only if this mattered; at the sizes Parts 9C to 9E plan it does not yet.
- **Deriving the learner's state is linear in the history**: about 1.2 s for 100,000 attempts at LARGE, run
  after the answer is shown (not before). At today's size it is 50 to 75 ms.
- **The cloud copy is limited to 5 MiB.** An export of 10,000 attempts is 4.4 MB. This depends on how much a
  learner answers, not on the curriculum; it is an owner decision (`docs/PART9B_REPORT.md`).
- **The service worker's precache list** names every content file. It grows with the number of source files,
  not items. No PWA work was done in Part 9B.

## Author contract (selective content loading, Part 9B)

Since Part 9B the app no longer loads all content for a page. A question, a session, a lesson, a lab, an
incident, an exercise or a project page loads only the source files that define its items. For this to stay
correct:

1. **An item's body lives in the source file that defines it.** The build records, for every question, design,
   incident, exercise, lesson and project, which file it comes from (`bodyFiles` in `src/content/meta.ts`) and
   makes one chunk per file. Do not assemble an item from several files.
2. **Keep source files about module-sized** (tens of items, not thousands). A page loads every item of the
   files it needs; one huge file would make every page that touches it load all of it.
3. **Ids are permanent.** Progress, sessions, links and coach contexts refer to them.
4. **Raise `rev` when an answer key changes** (questions) or when the item's meaning changes. The loader
   compares every loaded body's `rev` with the start-up metadata; a body from another build raises a
   `ContentVersionError`, and the page asks the learner to reload instead of mixing two versions.
5. **Metadata needed before a body loads** (titles, modules, concept mappings, minutes) must be in the
   metadata the content schema derives; a page must not need a body to decide what to show in a list.
6. **Spoiler sections stay in the body**, never in the metadata or search text.
7. **Run `npm run check`** before merging: it validates the content, regenerates and checks the audits, the
   coach catalogue and the bundle, and fails on synthetic ids in the build.

## Authoring workflow and validation (unchanged)

`npm run content:validate` (schemas and invariants), `npm run audit:competencies -- --check` and
`npm run audit:assessment -- --check` (generated reports must be current), `npm run content:snippets` and
`content:exercises` (code), `content:links` (references), `mcp:shared -- --check` (the coach catalogue). New items
start as `draft`; the review fields record what was checked and by whom.
