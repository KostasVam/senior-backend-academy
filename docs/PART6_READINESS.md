# Part 6 readiness

This is a preparation document, not a plan of record and not an implementation. Nothing in it is built. It records what the
Academy has today that Part 6 could reuse, what Part 6 would need that does not exist, and which architectural questions need
an explicit decision before work starts. Where it differs from `docs/NEXT_PHASE.md` (older, partly superseded), this file and
the Part 5 documents win; where it differs from the code, the code wins.

## Scope assumed

Part 6 would focus on learners building real software systems in their own local development environment, as multi-stage
engineering projects. The Academy would stay a static, browser-only site on GitHub Pages. Part 6 would not add a backend,
accounts, tracking, paid services, external AI, a runtime CDN, a cloud IDE, project execution infrastructure or arbitrary
Java execution in the browser. It would not add a second assessment system, a competing concept registry, a second mastery
system or a second learning history. Raw learning history is never discarded; derived progress is replayed from it
(`src/domain/replay.ts`).

The central difficulty follows from this: the work happens in the learner's editor, terminal and test runner, where the site
cannot see it. Section 3 treats that directly.

## 1. What exists today and what a project could reuse

Each subsection says what exists (read in code or docs), how a project could use it, and what it could not do without a
change.

### 1.1 Concept registry

**Exists.** `ConceptSchema` in `src/domain/content/knowledge.ts`: objectives with a level (1 to 4) and an editorial
relevance, acyclic prerequisites, related and alternative concepts, `resources` (teaching material) and `assessments`. An
assessment maps one item (`question`, `exercise`, `design` or `incident`) to one objective and to the evidence dimensions it
really exercises: recognition, recall, mechanism, application, troubleshooting, transfer, communication; retention is
derived, never declared. Concepts are in `src/content/knowledge/concepts/` (174 after Part 5.1). The validator
(`src/content-tools/knowledge.ts`) rejects unknown items, impossible dimensions and prerequisite cycles. **Project use.** A
stage could name the concepts and objectives it practises, and inherit prerequisites from the registry. **Not without a
change.** `RESOURCE_KINDS` has no project kind, and `unresolved` in `src/content-tools/knowledge.ts` has no case for one, so
the validator would reject it. `AssessableKind` excludes projects, so a stage cannot be mapped in `assessments`. Nothing says
what a dimension such as application means for work the site did not grade.

### 1.2 Learning objectives

**Exists.** Objectives belong to concepts and describe objectives, not people (`LEVEL_LABEL`). Lessons declare the objectives
they serve, and `resourceManifest` (`src/domain/content/manifest.ts`) derives concepts, levels, minutes, prerequisites,
versions and assumptions for any resource. **Project use.** A specification could state objectives by reference to registry
objectives; the manifest shape would not change. **Not without a change.** Manifest `minutes` come from lessons only, and the
daily plan estimates minutes per kind (`MINUTES` in `src/domain/plan/daily.ts`) with no work spread over days.

### 1.3 Lessons

**Exists.** `src/domain/content/lesson.ts`: segments for prerequisites, diagnostic, explanation at several depths, diagram,
worked example, guided, recall, application, transfer and summary; practice references are limited to scored items. A
lesson's attempts carry `context: { lessonId, segmentId, stage }`, and guided attempts are never independent evidence.
Completion is read from attempts (`src/domain/lessons/engine.ts`). Lessons are in `src/content/lessons/`. **Project use.** A
lesson could teach what a stage needs and a worked example could show a stage's reference approach. **Not without a change.**
A lesson cannot point to a project, and a step completes only when an attempt on its item exists.

### 1.4 Test Out

**Exists.** `src/domain/concepts/testOut.ts` builds a short independent check from questions mapped to chosen concepts
(recall slot asked recall-first, mechanism, application, misconception check). It skips items answered in the last 18 hours
and reports an unreachable concept as not assessed. **Project use.** A project could end with a Test Out on the concepts it
practised; it uses the unchanged question pipeline and cannot be satisfied by pasting output. **Not without a change.** It
selects questions only, so it cannot ask about a learner's own artefacts.

### 1.5 Code Lab

**Exists.** `src/features/code/` runs SQL (PostgreSQL) and Python (CPython), both compiled to WebAssembly, in workers with
network, storage and nested workers removed (`src/features/code/engine/isolate.ts`). Exercises
(`src/domain/content/exercise.ts`) have a reference solution, hidden SQL data sets, Python cases and known wrong solutions
that grading must reject (`npm run content:exercises`). One attempt is recorded per sitting (`itemKind: 'exercise'`, `mode:
'code'`, `src/features/code/ExercisePage.tsx`); running is free and unrecorded (`docs/ALGORITHMS.md` section 8). There is no
Java execution; Java snippets are compiled outside the site by `npm run content:snippets`. **Project use.** A stage with a
database or Python part could carry small checkpoint exercises that really run and give automatically graded evidence.
Negative solutions are a model for acceptance criteria. **Not without a change.** It runs single-file exercises with fixed
setups: no multi-file project, build tool, framework, service or Java. Grading runs in the learner's tab, so it is not
tamper-proof (`docs/ALGORITHMS.md` section 8). The CSP (`connect-src 'self'`, `vite.config.ts`) and the isolation tests must
stay.

### 1.6 Visualizers

**Exists.** Twelve visualizers: pure models in `src/domain/sim/`, entries in `src/content/visualizers/`
(`src/domain/content/visualizer.ts`). Predictions come before outcomes. They record learning events only
(`visualizer-scenario-completed`, `visualizer-prediction`), never attempts. Their descriptor has a route `/visualizers/<id>`
and `producesEvidence: false`. Their check questions are ordinary mapped questions. **Project use.** A stage could link to
the visualizer for the mechanism it implements (for example the transactional outbox) as a warm-up. **Not without a change.**
The models are simplified, and several were not compared with running systems (`docs/PART5_REPORT.md`). A project asking
learners to observe real behaviour would have to say the model and their system may differ.

### 1.7 System Design Studio

**Exists.** Eighteen stages (`src/domain/studio/stages.ts`), a requirements register (requirement, exclusion, assumption,
constraint), capacity calculators (`src/domain/studio/capacity.ts`), annotations, critical workflows, failure reasoning,
review, and a one-way Markdown export (`src/features/lab/studio/summary.ts`). Studio work is one optional `studio` record on
a design workspace (data version 4); it never enters the lab score.

**Architecture decision records exist.** `src/domain/studio/decisions.ts` defines records with ten fields (context, problem,
constraints, chosen, alternatives, reasoning, consequences, risks, open questions, revisit-when), a status (`proposed`,
`accepted`, `superseded`), a phase (`baseline`, `revision`) and supersession, so the original stays visible. Records are
never graded; quality is judged against scenario considerations by the learner or an interviewer (`assessor: self |
interviewer`). **Project use.** The model fits project ADRs closely. **Not without a change.** Records live inside
`DesignWorkspace.studio`, keyed to a design scenario (`scenarioId`). A project has none, so ADRs would need a workspace of
their own or an attachment to a design. There is no import.

### 1.8 Production Incident Lab

**Exists.** Ten incidents with a hypothesis notebook (six statuses; the app never asserts a hypothesis is confirmed), time
correlation, diagnostic actions with educational time costs, mitigation consequences, recovery verification apart from
root-cause elimination, feedback by dimension and a blameless postmortem (`src/domain/incident/`, `src/features/incident/`).
The 100-point score is deterministic from choices; judgment dimensions are ticked against a rubric and never scored. Lab
state lives in the session's free-form `state`, which is why it needed no data version. **Project use.** Failure testing
could end in an incident-style review of a failure the learner induced, using the same blameless structure and judgment
rubrics. **Not without a change.** Evidence and answer keys are authored and fixed. A learner's real logs cannot be scored,
only discussed against a rubric.

### 1.9 Assessment rubrics

**Exists.**

- **Open answers** are never graded from text. The learner reads the reference and ticks rubric criteria (`rubricFraction`,
  `src/domain/assess/index.ts`); grading kind is `self`.
- **Self-assessment cap.** A self-assessed attempt scores 0.85 times the rubric fraction (`SELF_ASSESSMENT_CAP` in
  `src/domain/constants.ts`, `attemptScore` in `src/domain/scoring.ts`), and concept evidence counts it separately
  (`selfAssessed`, `src/domain/concepts/evidence.ts`).
- **Studio and incident scoring.** Design score is 0.4 automatic plus 0.6 times 0.85 times the self-assessed fraction;
  incident score is 100 points from choices. Both are stored as `blended`, and `attemptScore` returns the stored value.
  Judgment (decisions, notebook, postmortem) is recorded in `response` and never scored.
- **Independence.** An attempt within 18 hours of feedback on the same item, or guided lesson practice, is not independent (`classifyAttempts`).

**Project use.** Implementation reviews could reuse `RubricCriterionSchema` (text, weight 1 to 3, level must/senior/staff)
and the cap. A rubric ticked against one's own work is self-assessment, so the cap and the separate counting apply unchanged.
**Not without a change.** Rubrics attach to questions, design sections and incidents, not to a stage done elsewhere. Design
and incident attempts store `confidence: 'uncertain'` as a constant (`LabPage.tsx`, `IncidentPage.tsx`); a project would have
to choose deliberately.

### 1.10 Daily planning

**Exists.** `src/domain/plan/daily.ts` selects activities that fit the learner's minutes from due reviews, concept states,
mastery, the goal and the interview date. Activity kinds are a closed list (`PlanActivityKind`, `src/domain/types.ts`); only
the learner's own plan actions are stored, as events. **Project use.** A stage could be an optional longer activity
("continue stage 2"). **Not without a change.** No multi-day activity, no way to know how much of a stage is left, and no
plan kind or target for a project.

### 1.11 Learning paths

**Exists.** Knowledge paths (`src/domain/content/explorer.ts`, `src/domain/concepts/paths.ts`) are ordered steps over
concepts, lessons, comparisons, visualizers and practice, limited to 20 steps. Progress is read from evidence only; lesson,
comparison and visualizer steps are study with no status. Six of the 10 paths are engineering journeys. Goals
(`src/content/goals.ts`) select part of the registry; one staged track exists
(`src/content/tracks/senior-backend-accelerated.ts`; `TrackSchema` stages list design and incident ids). **Project use.** A
path could end in a project stage as a capstone, as journeys end in a design or incident today. **Not without a change.**
`PathStepKind` and `TrackSchema` have no project kind.

### 1.12 Existing persistence

**Exists.** IndexedDB stores `attempts`, `sessions`, `itemState`, `designs`, `events`, `kv`, `backups`
(`src/domain/persistence/idb.ts`), and a memory adapter for private browsing. `DATA_VERSION = 4` (`adapter.ts`). Migrations
are pure functions from N to N+1 (`migrations.ts`), shared by upgrades and imports:

| Step   | Change                                                                |
| ------ | --------------------------------------------------------------------- |
| 1 to 2 | Learning events added; older data has none                            |
| 2 to 3 | Two visualizer event types; nothing existing changes                  |
| 3 to 4 | Optional Studio record on design workspaces; nothing existing changes |

Export and import (`exportImport.ts`, format `sba-progress`) validate with zod, refuse files from a newer data version, and
merge by uniting attempts and events by id and taking the most recent copy of editable records. Golden exports for versions 1
to 4 are in `tests/fixtures/exports/` and are never deleted. A shape change needs a version bump, a migration and a new
golden export; a change to the object stores also needs the separate structure version in `idb.ts`.

**Project use.** Anything a project records could be an attempt, an event or an optional field on an existing record, all
already covered by export, import, merge and replay.

**Not without a change.** `AttemptSchema` fixes `itemKind` to five values and `mode` to ten. `derive` drops attempts whose
item is not in the catalogue or has another revision (`src/domain/replay.ts`, `buildCatalog` in `src/domain/mastery.ts`), so
an attempt on an unknown project item would be stored and then ignored by every derived view. `LearningEventSchema` has a
closed list of types.

### 1.13 Review provenance

**Exists.** `ReviewSchema` (`src/domain/content/schema.ts`): status (`draft`, `reviewed`, `verified`), `method` (`executed`,
`docs`, `reasoning`), `checks` (what was actually checked), `by` (`author`, `second-model`, `human`), a content `fingerprint`
and `limitations`. `checkReview` (`src/content-tools/validate.ts`) fails on a fingerprint mismatch after a change, on a code
check for an item without code, on `output` without `executed`, and on `verified` by a second model or without a source or
execution check. Every Part 5 and 5.1 item is `reviewed` by a second model; no item was reviewed by a person
(`docs/PART5_REPORT.md`). **Project use.** Specifications, starters and reference solutions are content and could carry the
same record. A reference solution that was compiled and tested would earn `compiled`, `executed` and `output` honestly. **Not
without a change.** A fingerprint covers one item, not a file set, and no check means "tests pass against the reference
solution on a stated toolchain version".

## 2. Future requirements

Each says what it needs, what could be reused, and options. Options are not decisions.

### 2.1 Multi-stage engineering projects

Needs an identity, ordered stages with objectives and prerequisites, and a way to say where a learner is. Reusable: registry,
`resourceManifest`, paths, lesson stage vocabulary. Options: (a) a new kind `project` with `project/stage` ids; (b) a path of
existing exercise, design and incident items; (c) a lesson variant whose segments are stages. (b) needs no schema change but
cannot express work outside the browser; (a) is honest about it and is the larger change.

### 2.2 Project specifications

Needs structured fields, toolchain versions, references and a review record. Reusable: the register kinds,
`VersionNoteSchema`, `ReferenceSchema`, `ReviewSchema`. Options: (a) typed content with its own schema, validated at build
time and visible to the registry; (b) Markdown in the template download with only metadata in the app, which is cheaper,
unvalidated and invisible to the registry.

### 2.3 Starter code and downloadable project templates

Starter code needs files that can leave the site, versioned with the specification and tied to a toolchain version. Exercises
already carry `starter` text and the validator rejects a starter that passes; a rule that a starter must fail the acceptance
tests could be checked only for a toolchain the repository can run in CI.

Static files served from the same origin, so `connect-src 'self'` and the no-other-origin tests still hold. A Blob download
already works under the CSP (`SummaryDownload.tsx`). Options for form: one archive per template, individual files, or a
Markdown bundle. Licensing is a real constraint:

- Code is MIT; educational content is CC BY-NC-SA 4.0. `LICENSE-CONTENT.md` lists `src/content/` as content and names
  exercise starters and reference solutions as content, so a template's starter would fall under the content licence unless
  stated otherwise.
- NonCommercial and ShareAlike reach a learner who copies a starter into work they later use commercially. The owner would
  need to decide whether boilerplate (build files, wiring) is MIT and exercises are CC BY-NC-SA, and to say so in
  `LICENSE-CONTENT.md`. This document does not settle it.
- Files under `public/` are not classified in either licence file today.
- Third-party libraries in a template keep their own licences; `THIRD_PARTY_NOTICES.md` covers only what the site ships.

### 2.4 Local development workflows

Needs per-project steps for a stated toolchain, "tested on" statements, and no dependence on a site feature. Reusable:
lessons `engineering-git-and-version-control`, `linux-shell-files-and-host-tools` and
`engineering-refactoring-and-code-review` as prerequisites. The site cannot detect whether the environment works; it could
only offer a checklist the learner confirms (section 3).

### 2.5 Acceptance criteria

Needs stable ids, wording a learner can check, and a link to tests. Reusable: rubric criteria, the Studio's structural checks
(`src/domain/lab/checks.ts`: required, recommended and anti-pattern) and negative solutions. Options: (a) a rubric the
learner ticks; (b) named tests in the template run locally; (c) both, linked by id, so a ticked criterion names its test. (c)
gives the most useful record, but only (a) is visible to the site.

### 2.6 Automated test suites

Run by the learner; the site cannot run them. Needs tests shipped with the template, a stated toolchain, stable test names,
and optionally a summary format to paste. Hidden cases, as in the SQL exercises, cannot carry over: tests shipped to the
learner are visible, so any "hidden test" claim would be false. Options: ship tests openly as a self-check; separate example
and extended suites, saying plainly that both run locally.

### 2.7 Architecture decision records

Already in the Studio (1.7). Projects need ADRs attached to a stage, prompts tied to the stage's decisions
(`COMMON_DECISIONS` shows the style) and optionally a reference decision to compare with. Options: (a) reuse `DecisionRecord`
in a new project workspace; (b) keep ADRs as files in the learner's repository and offer a template and rubric only; (c) link
a stage to a design scenario and use its Studio workspace. (b) keeps the site out of the learner's work and leaves no browser
record; (a) records only what is typed in.

### 2.8 Performance testing

Needs a defined workload, a way to report numbers, and honesty that numbers depend on the learner's machine. Reusable:
capacity calculators with units and shown working, and numeric questions with tolerance bands (`numericCredit`). Options: the
learner answers graded numeric or interpretation questions about a provided sample result; or enters their own numbers in a
calculator that compares them with their own estimate, which teaches estimation and grades nothing. Neither can say that
their system is fast. `docs/PERFORMANCE.md` models stating method and limits.

### 2.9 Failure testing

Needs failures the learner induces locally (stop a dependency, add latency, duplicate a message), an observation template and
a postmortem. Reusable: the incident notebook, recovery verification, the blameless postmortem and the Studio failure
reasoning (symptoms, mitigation, correction, trade-offs). Options: a postmortem against a rubric (self-assessed, based on
real observations); or graded questions about a provided failure trace (verifiable, about someone else's system).

### 2.10 Implementation reviews

Self-review against rubrics; no external AI grading. Needs a rubric per stage and a place to record the review. Reusable:
rubric ticks with the 0.85 cap, `selfAssessed` shown separately, the `assessor` field for a person acting as reviewer, and
dimension rubrics in the style of `GENERAL_INCIDENT_RUBRIC`.

What self-assessment can show: that the learner can state, with a checklist in front of them, what they believe about their
own implementation. What it cannot show: that the code is correct, that tests were run, or that the learner's judgement is
accurate. `docs/LEARNING_SCIENCE.md` lists self-assessment bias among its stated limits. A record that someone else reviewed
would be one more self-report.

### 2.11 Specialist learning tracks

Existing: goals (`java-backend`, `python-backend`, `distributed-systems`, `financial-systems`, `system-design`,
`production-engineering`), one staged track, and knowledge paths. Options: a goal per specialisation with a path ending in a
project; extending `TrackSchema` stages with project ids; or leaving tracks alone and linking projects from concept pages. A
track is a selection over the one registry and holds no history; that must stay.

## 3. Evidence from work done outside the browser

The site never sees the learner's code, tests or running system. Any record of that work is reported by the learner. The
question is how it enters the existing attempt pipeline and how much weight it can honestly carry.

| Option                        | What is recorded                                                     | How it could enter                                   | Evidence value                                                                                                                                                                                                    |
| ----------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Nothing                    | A link and a description                                             | No change                                            | None. The honest default. Progress cannot reflect the project.                                                                                                                                                    |
| B. Study event                | "Started", "marked done"                                             | Learning event (new type, data version)              | Study activity, like a lesson segment. Shows effort, nothing about quality. Never evidence.                                                                                                                       |
| C. Self-reported checklist    | The learner ticks acceptance criteria                                | `self` attempt, capped at 0.85                       | Low. States what the learner believes, counted as self-assessed and kept separate. Easy to overstate by mistake or on purpose.                                                                                    |
| D. Pasted test-runner summary | Text such as "42 passed, 0 failed"                                   | In the attempt `response`; grading stays `self`      | Slightly above C: a concrete artefact that can be checked against the expected test names and counts, so a stale or truncated summary shows. Still unverifiable and editable. Parsing it must not make it `auto`. |
| E. Written artefact           | An ADR, a postmortem, a design note                                  | Rubric ticked by the learner, `self` attempt         | Shows reasoning and communication; says little about what was built. Fits the Studio and incident judgment records.                                                                                               |
| F. Questions about the work   | Existing or new questions on the stage's concepts or a sample result | Ordinary independent attempts mapped in the registry | Highest. Graded automatically where possible, independent and delayed like all evidence. Tests understanding of the concepts, not that the project was done.                                                      |

An honest design would:

- show project progress as "reported by you", apart from graded evidence, as self-assessment is today;
- never let C, D or E raise concept evidence beyond what self-assessment already can (cap 0.85, `selfAssessed` count), and
  say so on screen;
- let only F raise independent evidence, by reusing the pipeline unchanged;
- never call a stage "passed", "verified" or "complete" on the strength of C, D or E.

Two traps. Treating a pasted summary as automatic grading would assert a result the application did not observe. A separate
pipeline with its own score, rubric store and history would be the second assessment system the constraints rule out.
Whatever is chosen must write the existing records and be replayed by `derive`.

## 4. Decisions needed before Part 6

Each gives the question, why it matters, the options, and what each costs or changes.

### Q1. New resource kind, or reuse of existing kinds

Why: the kind decides routes, descriptors, validator, manifests, paths and the attempt schema (`docs/PART5_CONTRACT.md`
section 4).

- **Reuse existing kinds** (a stage is an exercise, design, incident or path). No schema change or migration. Cannot express
  work outside the browser.
- **Reuse the Studio kind** (a stage is a design-like workspace). Reuses 1.7 and the `designs` store, but binds a project to
  a design `scenarioId` and inherits a lab score that does not describe implementation.
- **New kind `project` with stages.** A descriptor, route, registry, `unresolved` case, `PathStepKind`, schema, validator
  rules, coverage row and review records. The largest change and the clearest.

### Q2. Attempts, learning events, or neither

Why: attempts are replayed into mastery, concept evidence and spaced review; events are never evidence
(`docs/LEARNING_SCIENCE.md`, rule 1).

- **Neither.** Nothing stored; honest but invisible.
- **Events only.** New event types (migration). Shows effort; no evidence.
- **Attempts (self).** Needs the catalogue to include the item; evidence capped and labelled; Q5 and Q6 apply.
- **Both.** Events for activity; attempts only for rubric reviews and Test Out.

### Q3. Is a data-version bump needed

Why: every stored change needs a version, migration and golden export, and an older build refuses a newer file
(`migrations.ts`).

- **No bump.** An optional field on an existing record or session `state`, as the Incident Lab did. No migration; weaker
  typing and little import validation.
- **Bump to 5 with an identity migration**, as for 2 to 3 and 3 to 4. Optional new fields; needs a v5 golden export and zod
  changes in `src/domain/persistence/schema.ts`.
- **Bump with a new store.** Also bumps the structure version in `idb.ts` and touches export, merge and `replaceAll`.
  Justified only by volume.

### Q4. Where templates live, and how they are versioned and licensed

Why: the repository has never shipped files for learners to take away; licence and offline budget depend on the answer.

- **In `src/content/` as text.** Content licence, validated; limited to a few small files; adds to the content load.
- **In `public/` as files.** Not loaded at start-up, but unclassified in `LICENSE-CONTENT.md` and precached unless excluded
  (Q8).
- **In another repository, linked.** Outside the static build; a link to another origin opens only on click
  (`tests/e2e/security.spec.ts`). Loses offline use and same-origin.
- **Versioning.** Record a template version with the specification revision; the item `rev` (a changed `rev` stops older
  attempts counting) is the nearest analogue. Whether a new version invalidates earlier reports is open.

### Q5. Does project progress count toward concept mastery, and with what weight

Why: concept evidence is by dimension and source (`src/domain/concepts/evidence.ts`); putting unobserved work in it would
change what the numbers mean.

- **No.** Progress shown beside evidence, not inside it. Safest.
- **As self-assessed evidence, capped.** Counted in `selfAssessed`, capped at 0.85, shown separately; needs mapped objectives
  and dimensions the stage really exercises.
- **Only through graded questions (F).** Projects raise no evidence themselves.
- A new weight or dimension changes the formulas in `docs/ALGORITHMS.md` and the "How scores work" page, and applies
  retroactively through replay.

### Q6. Review provenance for specifications, reference solutions and templates

Why: "reviewed" must not claim more than was done.

- **Same record per item.** Specification and reference solution carry `ReviewSchema`.
- **A new check** such as "tests run against the reference solution on a stated toolchain version", added to `REVIEW_CHECKS`
  and the validator.
- **A fingerprint over a file set**, a new rule in `fingerprint.ts`.
- Without a human reviewer, Part 6 content cannot exceed `reviewed`; a second model cannot verify.

### Q7. When a stage is done, and who says so

Why: lessons complete on attempts, paths on evidence, the plan on the learner's mark.

- **Learner marks it** (an event, like `plan-activity-completed`). An honest report.
- **Rubric review completed** (a self attempt). A stronger report, still self.
- **Test Out on the stage's concepts.** The only criterion the site observes.
- **Never "complete".** Show "started" and "reported done".

### Q8. Offline availability and size budget

Why: the service worker precaches the whole build (about 3.9 MiB compressed; `docs/PERFORMANCE.md`); under Save-Data nothing
is downloaded until the learner opts in; start-up needs about 548 KiB of compressed JavaScript, of which the content metadata is about 70 KiB.

- **Project data in start-up metadata.** Every page load pays; list only ids, titles and stage names.
- **Template files in the precache.** Every learner downloads every template. Exclude them like the code engines (stored on
  first use), or ship few small files.
- **Not offline.** Templates need the network once; say so on the page. Set a ceiling, and a rule for what counts against it,
  before authoring.

### Q9. Daily plan and project writing

Why: plan kinds, minute estimates and packing assume short single-sitting activities; ADRs and reviews are long, private and
the learner's own.

- **Plan:** ignore projects and link them from paths and concept pages; offer "continue stage N" as optional (needs a plan
  kind and a way to know the next stage); or plan around projects (a change to tested rules, `docs/ALGORITHMS.md` section
  16).
- **Writing:** keep it in the browser (existing stores, exported and replayed with progress); keep it in files in the
  learner's repository (no record in the site); or both, with a rule on which is authoritative, since the site cannot read
  the files.

## 5. Constraints carried into Part 6

- Static, browser-only site: no backend, accounts, tracking, paid services, external AI, runtime CDN, cloud IDE, execution
  infrastructure or arbitrary Java execution. Code Lab isolation, the same-origin CSP and their tests stay.
- No second assessment system, registry, mastery system or learning history. Progress is derived by replay from raw records.
- Opening a resource is never evidence. Self-assessment is capped at 0.85 and counted separately.
- A new stored record needs a version, a migration, a golden export, and import, merge and replay behaviour.
- A new item type needs a schema, validator rules, a coverage row and a review record from the start.
- Review records state what was checked and by whom; nothing is `verified` without a source check or execution.
- Licences stay explicit: code MIT, educational content CC BY-NC-SA 4.0. WCAG 2.2 AA is the target.
- No claim that the Academy improves learning or predicts job performance, and no "verified" wording for self-reported work.

## 6. What is not ready

From `docs/PART5_REPORT.md` and `docs/PART5_1_PLAN.md`, checked against the repository where possible.

- **No human review.** All reviewed content was reviewed by a second model. No item is `verified` by a person.
- **Enrichment incomplete.** 12 of 16 design scenarios and 6 of 10 incidents lack the enriched Studio or lab content; four of
  each are enriched pilots.
- **Accessibility.** No screen reader was used. Not tested: real browser zoom, real Windows high-contrast themes (forced
  colours were only emulated), touch devices. The Studio canvas is pointer-first; the outline panel is its keyboard alternative.
- **Fidelity and evaluation.** Several visualizers were not compared with running systems. The Academy has not been evaluated
  as an educational intervention; mastery figures are learning indicators, not predictions.
- **Backlog.** 16 further visualizer candidates, ten cosmetic usability findings (`docs/USABILITY_INSPECTION.md`), a wording
  pass over navigation labels, and the eight-field first visit to Today.
- **Start-up.** Full content loads as one unit; on a slow connection an item opened within about 15 seconds waits for the
  background load. Not tested: a real update between two deployed builds, browsers other than Edge, storage eviction.
- **No project tooling.** Nothing runs or checks a multi-file project, and the only learner-file downloads are the Markdown
  design summary and the progress export.
- **Stale statements in the Part 5 contract** (data version 2, visualizer route "none yet") were
  corrected in Part 5.1. The contract's rule that assessing items record the confidence chosen
  before feedback is still not met by design and incident attempts, which store `'uncertain'`;
  changing that would alter replayed scores, so it is a Part 6 decision.
