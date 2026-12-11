# Engineering projects: architecture

How Part 6 adds engineering projects to the Academy without a second assessment system,
registry or learning history. This file records the decisions; `docs/PART6_PLAN.md` tracks the
work. The questions answered here are Q1 to Q9 of `docs/PART6_READINESS.md`, as decided by the
Part 6 specification.

## The one rule

The learner builds the project in their own development environment. The Academy cannot see
that work. Everything it stores about a project is **reported by the learner**, and none of it
becomes evidence of knowledge. Knowledge enters mastery only through the existing attempt
pipeline: questions, Code Lab exercises, Test Out, designs and incidents, mapped to concepts in
the registry as before.

| What                                                                          | Stored as                           | Evidence?                       |
| ----------------------------------------------------------------------------- | ----------------------------------- | ------------------------------- |
| Starting a project or stage, marking a stage implemented, finishing a project | Learning event and workspace status | No: activity                    |
| Acceptance criteria ticked, test reports                                      | Project workspace                   | No: reported by the learner     |
| Decision records, failure and performance notes, self-review                  | Project workspace                   | No: the learner's own notes     |
| Viewing a hint or the reference implementation                                | Learning event                      | No: study activity              |
| Answers to the project's review questions, Test Out, Code Lab checkpoints     | Ordinary attempts                   | Yes, through the existing rules |

A pasted test report stays self-reported even when it parses. No project record is called
"verified", "passed" or "certified". The Academy's own artifacts (starter and reference) are
verified by CI; that is a statement about the supplied files, not about any learner's work.

## Q1: a `project` resource kind

- **Content type.** `ProjectSchema` (`src/domain/content/project.ts`), with stable project ids
  and stage ids local to the project. A stage is referred to as `project/stage`, the form
  lessons already use for segments.
- **Content files.** `src/content/projects/<id>.ts` holds the specification (educational
  content, CC BY-NC-SA 4.0). The source of the downloadable artifacts is under
  `projects/<id>/` at the repository root (software, MIT), so that it can be built and tested
  with its own toolchain.
- **Resource descriptor.** `project`, route `/projects/<id>` (a stage:
  `/projects/<id>?stage=<stage>`), `producesEvidence: false`, assessment `none`, completion
  "Reported by the learner". The project is not an item in the catalogue, so `derive` never
  sees it.
- **Integration.** Knowledge paths gain a `project` step kind; the validator resolves
  project and stage references; concepts list projects through the existing derived
  integration (`src/domain/concepts/integration.ts`), not by a second relation stored on
  concepts. Search indexes projects. Specializations (below) reference projects.
- A design scenario id is never a project id. A project that has a design stage links to the
  existing Studio scenario (`/lab/<id>`) and an incident stage to the Incident Lab.

## Q2: events and attempts

New learning event types, each with `projectId` and, where relevant, `stageId`:
`project-started`, `project-stage-started`, `project-stage-implemented`,
`project-acceptance-reviewed`, `project-test-report-recorded`, `project-review-recorded`,
`project-hint-viewed`, `project-reference-viewed`, `project-finished`, and
`project-session` for a planned work block. Like every event, they are never evidence.

The review questions at the end of a project are ordinary questions in the bank, mapped to the
project's concepts in the registry. Answering them writes ordinary attempts. There is no
project score.

## Q3: persistence, data version 5

- A new object store `projects` in the existing database (structure version 3), keyed by
  project id: one `ProjectWorkspace` per project, independently editable, like `designs`.
  It is part of the same snapshot, export, import, merge, backup and `replaceAll`; the memory
  adapter has it too.
- `DesignWorkspace` gains an optional `confidence` (see the confidence correction below).
- Data version 5. Migration 4 → 5 adds an empty `projects` list and changes nothing else.
  A golden export `tests/fixtures/exports/v5.json` is added; versions 1 to 4 still import.
- **Merge.** Project workspaces merge like design workspaces: the copy with the later
  `updatedAt` wins as a whole. Records inside a workspace (test reports, decisions,
  observations) carry ids, so the rule is documented and tested with conflicting copies.
- **Size.** A workspace holds text only, with length limits in the schema. No source code,
  repository, dependency directory or binary is stored. The optional repository URL is a
  plain string, opened only when the learner follows it.

`ProjectWorkspace` (summary): project id and the specification revision and template version
it was started with; assistance level (guided, independent, challenge); per stage a status
chosen by the learner (not started, in progress, implementation reported, self-review
recorded), checklist ticks, reported acceptance results per criterion (not checked, reported
met, reported unmet, not applicable), revealed hints and notes; test reports; decision records
(the Studio's `DecisionRecord` type, unchanged); failure observations; performance
observations; self-review findings; interview notes; the repository URL; and, when the learner
finishes, the finish time and the unresolved limitations they recorded.

P6.10 added optional fields only, so the data version did not change: an observation's kind of
measurement, its structured experiment fields and its predicted and measured values; a
finding's kind (strength, concern, improvement); and the ticked portfolio items. An older
build importing a newer export drops these fields.

## Q4: templates, versioning and licensing

- Each project has a **starter** and a **reference** archive, generated at build time from
  `projects/<id>/starter/` and `projects/<id>/reference/`. ZIP files are written by a small
  deterministic writer (fixed timestamps and permissions, sorted entries, LF line endings for
  text), so the same files always give the same bytes and checksum.
- A **manifest** per archive records project id, specification revision, template version,
  toolchain versions, supported and tested environments, the file inventory with sizes and
  SHA-256 digests, the archive checksum, licences and the verification status. The manifest
  is served beside the archive and shown on the project page.
- **Licensing.** New Part 6 artifacts follow the policy approved with the Part 6
  specification: executable starter code, build configuration, test suites and reference
  source are MIT; specifications, explanations, challenges, rubrics, walkthroughs and authored
  teaching diagrams are CC BY-NC-SA 4.0. Every archive contains the MIT `LICENSE` for its
  code and says which of its Markdown files are educational content. Existing content is not
  relicensed. `LICENSE-CONTENT.md` classifies `projects/` and `public/` explicitly.
- The archives contain no third-party binaries (no Maven wrapper JAR, no `node_modules`, no
  virtual environments); dependencies are fetched by the learner's build tool from public
  repositories, with pinned versions. No credentials beyond clearly fake local ones, no real
  data, no absolute paths; the archive check rejects path traversal and secret-like strings.

## Q5: mastery

Opening, starting, finishing, ticking acceptance criteria and recording test reports never
change mastery or concept evidence. Project rubrics guide self-review; their results are not
attempts. Self-assessment rules are unchanged. Tests check each of these.

## Q6: review provenance

Specifications carry the existing `ReviewSchema`. The artifacts carry a separate
**verification record** (`projects/<id>/verification.json`), written by the verification
command from an actual run, never by hand:

- the fingerprint of each canonical file set (SHA-256 over sorted relative paths and
  contents);
- the toolchain and environment used (Java, Maven, Python, Docker image tags, operating
  system);
- what was executed and the result: starter builds and its smoke tests pass; reference
  compiles; reference acceptance suite passes (test counts); each listed incorrect
  implementation is rejected (and by which tests); failure and performance experiments, where
  the project has them.

If the files change after the record was made, the fingerprint no longer matches and
`npm run content:projects` fails until the record is regenerated by a real run. A record made
by a model is still `by: second-model` in the review; nothing is `verified` by a person.

## Q7: stage and project status

The learner sets a stage's status. The project page shows it apart from: acceptance criteria
reported, test results reported, unresolved requirements, related assessments answered, and
objectives demonstrated (from the existing concept evidence). A Test Out result describes
knowledge, not the implementation. A project can be finished with unresolved limitations
recorded.

## Q8: offline and size

- Start-up carries only compact project metadata (id, title, summary, level, language,
  technologies, domain, effort, concepts). Specifications load on demand in their own chunk.
- Archives are not part of the start-up bundle and are excluded from the service worker's
  precache; downloading one needs a connection, and the page says so.
- Budgets: at most 50 KiB of compressed start-up JavaScript and metadata added by Part 6;
  at most 1 MiB per archive and 10 MiB for all archives, compressed, unless an exception is
  documented. Actual sizes are measured and reported.

## Q9: daily plan and writing

The daily plan gains an optional project block: the learner enables it and chooses a length
(15, 30, 45, 60, 90 minutes or custom) within their daily minutes. The activity names one
thing to do (continue the current stage, run the tests, review an experiment, prepare an
explanation) and never a whole project. Due reviews keep their place; when the block does not
fit, the plan says what it left out. Doing or deferring the block is recorded as an event.

The learner's code, tests and repository documentation stay in their repository and are
authoritative. The Academy stores progress, notes, reported results, decision records,
observations and self-review as learning notes. It never fetches a repository, reads local
files or asks for credentials.

## Confidence in design and incident attempts

Design and incident attempts used to store `confidence: 'uncertain'` as a constant. From data
version 5, the lab asks for confidence before the reference is revealed (stored on the design
workspace), and the incident before the diagnosis is submitted (stored in the session state),
and the attempt records the value chosen. Existing attempts are not changed, and missing
confidence is not inferred: a workspace revealed before this change keeps `uncertain`, as it
was recorded. Scoring formulas are unchanged. The only effect on scores: for a lab or incident
scored as strong, "sure" now gives spaced-repetition grade 5 instead of 4, as it already did
for self-assessed answers (`docs/ALGORITHMS.md`, section 4). Mastery does not use confidence
for these attempts, and calibration counts only automatically graded answers, so it does not
treat lab confidence as a measure of implementation quality.

## Specializations

A `Specialization` content type (`src/domain/content/specialization.ts`) over the shared
registry: audience, foundation concepts, objectives, ordered stages whose steps are existing
resource references (concepts, lessons, visualizers, comparisons, questions, exercises,
designs, incidents, projects and project stages) and question-bank subtopics, optional
advanced concepts, projects, a capstone project, a learning goal for the daily plan and the
track's stated boundaries. Assessments are not a separate bank: a stage's assessment is the questions already
mapped to its concepts, and Test Out over them. The validator checks every reference and that
every core concept has mapped questions. A specialization describes learning goals, never a
qualification.

## What stays the same

The static deployment, the Content Security Policy, same-origin loading, the Code Lab's
isolation, the replay pipeline, mastery and concept evidence formulas, existing routes, and
the licences of existing content.
