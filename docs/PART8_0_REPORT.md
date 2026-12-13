# Part 8.0 report: Coach Context and Curriculum Discovery

Date: 2026-12-12.

**Baseline.** `v3.3.0`, released at `8244f6a`. The plan is `docs/PART8_PLAN.md`; the architecture and threat model are
`docs/COACH_ARCHITECTURE.md` and `docs/COACH_THREAT_MODEL.md`; the formats are `docs/COACH_CONTEXT_CONTRACT.md` and
`docs/CURRICULUM_CATALOGUE.md`.

**Scope as directed.** P8.0.0 to P8.0.3 of the owner's Part 8 specification: the `v3.3.0` release and baseline, the
coach context builder, the coach context export and curriculum discovery. Part 8.1 is reported separately in
`docs/PART8_1_REPORT.md`. Nothing in Part 8.0 touches the production Supabase project. No tag was created after
`v3.3.0`.

## Summary

- **Coach context.** A deterministic, provider-neutral summary of a learner's progress (`sba-coach-context`, schema
  version 1), built from the engine's own functions, so it agrees with Analytics, the concept pages and Today. It
  keeps records, derived state, preferences and suggestions apart, never reports missing evidence as weakness, and
  never counts activity as evidence.
- **Export.** A lazily loaded AI Coach page (`/coach`) previews the context, downloads it as JSON and copies it as
  Markdown, for any AI client. It sends nothing. The backup import refuses a coach file.
- **Curriculum discovery.** A build-generated catalogue of 1,499 entries with bounded keyword search, cursors bound to
  the query and the curriculum version, and sections with spoilers kept apart. It is published in `dist/coach/` and is
  what the Part 8.1 connector reads.
- **Privacy.** Data minimization by default: no notes, answers, stories, design or project text, leadership drafts,
  postmortems, e-mail or account ids. Learner-written text is opt-in and marked untrusted.
- **Not done.** Nothing in Part 8.0 was released yet: the proposed `v3.4.0` (`docs/PART8_1_REPORT.md`) would contain it.
  No human reviewed anything.

## Commits

| Commit    | Content                                                                        | CI (check, cloud, projects, deploy)                                           |
| --------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `8244f6a` | Release 3.3.0: version in `package.json` and Settings                          | run 48993443943 green; tag `v3.3.0`                                           |
| `257d18a` | P8.0.1 coach context builder and P8.0.2 coach context export                   | run 48997821659 green                                                         |
| `8ca8305` | P8.0.3 curriculum discovery                                                    | run 48998850814 cancelled by the next push (the workflow cancels in progress) |
| `e18504d` | Docs: the `v3.3.0` release, the Part 8 order, the production cloud sync status | run 48998893369 cancelled by the next push                                    |
| `1e31146` | Docs: Part 8 plan, coach architecture and threat model                         | run 48999420501 green, which covers `8ca8305` and `e18504d`                   |

## What was built

### P8.0.0 Release, baseline and production reconciliation (`8244f6a`, `e18504d`, `1e31146`)

- Version 3.3.0 in `package.json`, `package-lock.json` and Settings, as a release commit; annotated tag `v3.3.0`.
- `ROADMAP.md` set to the owner's new order (8.0, 8.1, 8.2, 8.3, then 7A and 7C), with only 8.0 and 8.1 authorised.
- `CLOUD_SYNC_SETUP.md` corrected: in Supabase CLI 3.x, `db push` needs `--remote` to reach the linked project. The
  owner's production check of the first sign-in and upload was recorded (revision 1, epoch 1, data version 5, 77,434
  bytes). The rest of the production sync acceptance checklist is pending and owner-operated.
- The plan, the architecture and the threat model of Part 8.

### P8.0.1 Coach context builder (`257d18a`)

- `src/domain/coach/context.ts`, `schema.ts`, `presets.ts`, `markdown.ts`.
- A pure function of the snapshot, the content, `now` and the options. It calls `derive`, `conceptState`,
  `conceptActions`, `foundationsOverview`, `conceptAnalytics`, `learningEvaluation` and `planForDay`, and computes
  nothing they compute.
- Shared selectors moved into the engine so the coach and the existing pages agree (`evidenceCorrect`,
  `isConfidentWrong`, `answerCountsByItem`, `conceptAnswerCounts`, `recognitionOnly`, `confidentMistakesByItem`).
  Behaviour of the existing pages is unchanged.
- Strict Zod at every level, so no field outside the contract can leak in.
- Four presets (daily, weekly, interview, curriculum) in compact and detailed form. Budgets: compact at most 16,000
  bytes of JSON, detailed at most 64,000. Measured on a synthetic history of 3,000 attempts: compact 11,877 to 13,202
  bytes, detailed 41,046 to 47,744 (`docs/COACH_CONTEXT_CONTRACT.md`).
- `DATA_VERSION` stays 5; `settings.coach` is optional.

### P8.0.2 Coach context export (`257d18a`)

- `src/features/coach/CoachPage.tsx` at `/coach`, lazily loaded: presets, preview, privacy text, opt-in extras,
  JSON download and copy as Markdown.
- A preferred-client choice, stored on the device; choosing one sends nothing.
- The full-backup import rejects an `sba-coach-context` file with a message that says what it is.

### P8.0.3 Curriculum discovery (`8ca8305`)

- `src/domain/coach/catalogue/{build,search,sections,emit}.ts` and a client-only Vite plugin that emits `dist/coach/`.
- `sba-curriculum-catalogue`, schema version 1, 1,499 entries. `curriculumVersion` fingerprints every item and its
  review status.
- Search: keyword, filters (kind, module, technology, difficulty, level, relevance, concept prerequisites and
  relations), default 10 and at most 25 results, 16 KB a page, stable cursors bound to the query and version.
  Questions need text or a module filter, so the question bank cannot be listed wholesale. (Part 8.1 closure: a
  concept filter is now enough too.)
- Sections: an explicit per-kind `SPOILER_FIELDS` list; spoilers come back as stubs unless one is asked for by id.
  No authored tags, no diagnostic concepts on diagnostic questions, only neutral fields on incidents and designs.
- `coach/` is excluded from the service-worker precache and from the start-up chunk.

## Reviews and findings fixed

Each package was reviewed by independent models (not by a person); the findings were corrected and re-reviewed before
commit, as the commit messages record. One test fix came out of it: the leadership integration test now waits for the
first lazy render, as the other integration tests do, after it failed under full-suite load.

Model reviews are not human reviews. No human has reviewed Part 8.0.

## Verification

The P8.0 tests are part of the P8.1.4 regression on `a6e5c60` (`docs/PART8_1_REPORT.md`, "Verification"), which
passed:

- `npm run check`: 99 test files, 1,856 tests, on `a6e5c60` (100 files and 1,866 tests with the P8.1.4 quality pack);
  validation 0 errors and 0 warnings; the competency audit 0 errors; the MCP bundle drift check clean; the build.
- The Part 8.0 suites in it: `tests/unit/coachContext.test.ts` (builder: agreement with the engine, minimization with
  planted markers, budgets, determinism, links), `tests/unit/coachCatalogue.test.ts` (every ref and route resolves,
  removed ids give `not-found`, version mismatch, planted-marker spoiler tests, bounded search),
  `tests/integration/coachPage.test.tsx` (the page renders and never calls `fetch`), `tests/unit/persistence.test.ts`
  (the import refuses a coach file) and `tests/unit/version.test.ts`.
- `npm run content:report -- --check`, `content:exercises` (18 SQL and 24 Python, 0 failures), `content:snippets --
--no-skip` (83 passed, 0 skipped), `content:projects` (6 projects, 0 problems), `audit:competencies -- --check` (168
  competencies, 2,027 mappings, 115 gaps, 0 errors).
- Playwright: the AI Coach page in the smoke and accessibility specs (`docs/PART8_1_REPORT.md` for the counts).

## Performance

The plan left the `perf:startup` comparison with `v3.3.0` to the P8.1.4 regression. It covers Parts 8.0 and 8.1
together (`docs/perf/part8-local.md`): on `a6e5c60` against `v3.3.0`, 1 KiB more compressed JavaScript (599 KiB
against 598) and one more request (102 against 101) before the dashboard is usable; the cold-empty and slow-mobile
times are within run-to-run noise (571 ms against 580, 6,632 ms against 6,624).

The catalogue does not load at start-up. Its own sizes (`docs/CURRICULUM_CATALOGUE.md`): `coach/catalogue.json` is
774,061 bytes raw and **128,663 bytes gzip** (level 6), against an aim of about 100 KB; the section and spoiler files
add 2,615 files and 11.22 MB to `dist/`. Questions already omit what their concepts carry, every item's tags, and
summaries are capped at 160 characters; what remains is mostly titles, summaries and aliases that search needs. The
catalogue is read by the connector, never put into a model's context (search returns at most 16 KB a page). It is a
backlog item.

## Limitations and deviations

- **Catalogue size:** 128,663 bytes gzip, above the aim of about 100 KB (above). Accepted for now; backlog.
- **Cause-revealing incident ids.** Some incident ids, and so their routes, name the cause (for example
  `incident-hibernate-n-plus-one`). The catalogue strips tags, concepts and prerequisites from incidents so as not to
  name the cause, but the id and route remain, as they already do in the app's URLs. Renaming needs a migration of
  saved attempts; it is out of scope (plan, "Out of scope") and in the backlog.
- **Primers and flashcards** have no page of their own: their routes open the module page and `/flashcards`.
- **Spoiler protection is educational, not secrecy.** The content and its answers are public.
- **Keyword search only.** No embeddings, by the owner's constraint on paid or hosted inference.
- **Intermittent tests.** `tests/integration/routes.test.tsx` ("/projects/lru-cache renders a detail page") failed
  once under full-suite load after the catalogue tests were added, and passed on rerun; no retry was added
  (`docs/BACKLOG.md`). The Part 7D `exercise.test.ts` timeout and the Part 7B intermittent tests remain open. None
  failed in the P8.1.4 runs.
- **Production cloud sync acceptance** beyond the owner's first sign-in and upload is pending and owner-operated
  (`docs/CLOUD_SYNC_SETUP.md`).
- **No human review.**

## Not done

- No release since `v3.3.0`; `v3.4.0` is proposed in `docs/PART8_1_REPORT.md` and not tagged.
- The production cloud sync acceptance checklist (owner).
- Everything that depends on Part 8.1's production step: see `docs/PART8_1_REPORT.md`.
