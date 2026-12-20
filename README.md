# Senior Backend Academy

An interactive study platform for experienced Java and Python backend engineers
preparing for Senior, Lead and Staff interviews. It is a static single-page app: no
backend, no account and no AI service. All progress stays in your browser, and the code
you write in the Code Lab runs in your browser too.

It includes:

- **Question bank:** questions across 21 modules, plus system design scenarios and
  incidents, in many pedagogical formats and answer types (counts below). Every option
  explains why it is right or wrong.
- **Study modes:**
  - diagnostic: 20, 40 or 60 items
  - topic practice: immediate or delayed feedback
  - weakness trainer: spaced repetition
  - mock interviews: 30, 45 or 60 minutes, with follow-up chains; optionally with a second
    person as interviewer, who sees the rubric, red flags and follow-ups and ticks what
    you said
  - skill drills: the bank cut by skill (code review, reading thread dumps, GC logs and
    plans, low-level design, estimation, and more), plus an estimation generator that
    makes capacity problems with fresh numbers and worked steps
  - timed exams
  - flashcards
  - bookmarks, notes and problem reports: "Report a problem" on any item saves what looks
    wrong; the Bookmarks page lists the reports and copies them as text to send on
- **Code Lab:** SQL and Python exercises solved by writing code that really runs.
  SQL runs on PostgreSQL ([PGlite](https://pglite.dev)) and is graded by comparing your
  result with a reference result; you can also ask for the real execution plan. Python
  runs on CPython ([Pyodide](https://pyodide.org)) against test cases. Both engines are
  WebAssembly builds served from this site. Each runs in its own Web Worker that is
  stopped after ten seconds, cannot reach other origins, and cannot open the site's
  storage; see "Code Lab isolation" below for exactly what is enforced.
- **Engineering Projects:** complete systems you build in your own development environment,
  in stages: download a starter with acceptance tests, implement, run the tests yourself,
  and record your progress, test runs, decisions, experiments and self-review in a
  workspace on your device. The Academy never sees your code or contacts your repository;
  what you record is your own report, not graded or verified, and not evidence of
  knowledge. The starter and reference archives are built reproducibly, and their tests
  are run by the Academy (see `docs/PROJECTS_ARCHITECTURE.md`). The six projects: an LRU
  cache in Java 21, an equipment REST API with Spring Boot, PostgreSQL and Flyway, a
  token-bucket rate limiter shared through Redis, an event pipeline with a transactional
  outbox, Kafka and an idempotent consumer, a fictional ferry reservation platform whose
  tests force races for the last seat, and a synthetic satellite telemetry pipeline in Python
  with Kafka and PostgreSQL; all but the first need Docker for their tests. Each project
  also has a review workbench (performance and failure experiments, decision records with
  ADR downloads, a self-review rubric, interview defence prompts, a portfolio checklist) and
  a list of existing questions, exercises, incidents and designs that assess the same
  knowledge away from your code. The catalogue filters by level, language, technology,
  domain, effort, concept and prerequisites, and Today can include an optional project
  block that names one next step.
- **Specializations:** ten curated tracks (CS foundations, Java, Python, databases,
  distributed messaging, software architecture, production engineering, financial systems,
  maritime software, space and telemetry) and a Staff engineering extension. A track orders
  existing concepts, lessons, labs and project stages, states what it is not, and can set
  the daily plan's goal. Progress counts only correct independent answers. A track is a
  learning goal, not a certification.
- **Learning Roadmap:** one step per subtopic with what to know, what you got wrong (and
  the misconception behind it) and what to read, ordered by your answers: fix, learn,
  strengthen, maintain. It can also be viewed module by module.
- **Lessons:** step-by-step lessons on connected concepts: explanations at up to four
  depths, diagrams, worked examples and guided practice, then recall, application and
  transfer on your own. Steps your answers already cover are marked optional, and any
  step can be skipped; reading and skipping never count as evidence. There are 73 lessons,
  from hash tables and JVM memory to circuit breakers, thread pools and hot partitions. Each
  records how it was reviewed: all were written or reviewed by models, and none has had a
  human review.
- **Concepts and Test Out:** a page per concept with its objectives, prerequisites, the
  evidence your answers give by kind, and a suggested next step with its reason. Test Out
  checks a concept, a lesson or a whole domain in a few questions; its result describes
  the test, and one correct answer is never enough to count as demonstrated.
- **Learning states and retention:** each concept, and each kind of evidence on it, is
  Not assessed, Learning, Needs practice, Demonstrated, Retained or Needs review, with
  "Not enough evidence" instead of a number when answers are too few. Only answers given on
  your own count: hints, guided practice and repeats within 18 hours are shown as assisted.
  Demonstrated needs, among other things, a correct latest answer on every essential objective
  the curriculum can assess; what it cannot assess is shown as a gap in the curriculum, not in
  you. Retained needs a correct answer at least a week after the concept was demonstrated, on a
  question not seen before; a short check is suggested once that week has passed. The rules are
  in `docs/ALGORITHMS.md`, sections 13 and 14, and `docs/LEARNING_EVIDENCE_MODEL.md` (Part 9A);
  they are application policies, not scientific thresholds.
- **Foundations:** a map of the 16 foundation domains: concepts by state (never a percentage,
  and "not assessed" is not a failure), a suggested order that respects prerequisites,
  prerequisite gaps found in your answers, concepts due for review, Test Out where enough
  questions exist, and the advanced modules each domain is used in. The navigation is grouped
  into the Academy, the Engineering Labs and Interview Prep; every route and shortcut is unchanged.
- **Lessons:** the lesson sidebar keeps the objectives, the concepts it builds on (with your
  evidence for each), the minutes left for the recommended steps and the reference reading in
  view on every step. Lessons can be bookmarked and annotated like questions.
- **Accessibility:** WCAG 2.2 AA is the target; an automated axe-core check runs on the Academy
  pages in both themes with learner data loaded. What is and is not covered is in
  `docs/ACCESSIBILITY.md`.
- **Before and after lessons:** for the concepts a lesson has taught, the analytics page sets
  answers before instruction against answers right after, a week or more later (new questions
  only) and on transfer questions. Its limitations are on the card; it describes your record and
  claims no effect.
- **Concept analytics:** the analytics page adds foundations coverage by domain, evidence by
  dimension (recognition, recall, application, transfer and others), concepts recognised but
  not yet recalled, delayed retention, review workload for the coming week, prerequisite gaps and
  progress by track stage. All are counts with their basis; none is an overall percentage.
- **Session summaries:** every report now says what was studied (concepts with their state
  before and after), what was shown independently, what remains uncertain, misconceptions
  repaired, mistakes raised for follow-up, reviews scheduled and a suggested next action. Time
  and answer counts are labelled as activity, not evidence; retention is only judged on a later day.
- **Today (daily plan):** choose a goal (16, from computer science foundations to "interview
  tomorrow"), the minutes you have (15 to 120), study days, target role, priority technologies
  and the balance of theory and practice. The plan fits that time: one coherent activity for a
  short session, never more required work than fits, and more listed only as optional. Work
  moved from an earlier day comes first, then repair of confident mistakes. Activities can be skipped with a reason, replaced or moved
  to tomorrow, and the plan can be paused; there are no streaks and nothing counts as missed.
  With a plan, the dashboard shows its next activity instead of a separate suggestion.
  Interview relevance (essential, expected, advanced, specialist) and goal scopes are editorial
  judgements, not interview statistics.
- **Confidence and correctness:** sure, unsure and guessed answers are counted by result,
  apart from correctness; sure but wrong answers are reviewed first.
- **Recall before options:** an optional setting asks choice questions from memory
  first; the options appear after you write an answer or say you do not know.
- **Primers:** a short orientation for each subtopic (what it is about, what
  to be able to explain, where experienced engineers still slip, what interviewers
  probe), shown on the roadmap and on each module page.
- **Copy for AI review:** an open answer or a lab design can be copied, with its question
  and rubric, as one message to paste into an AI assistant of your choice. The app itself
  sends nothing.
- **AI Coach (`/coach`):** export a summary of your progress to paste or upload into any AI
  client. A read-only connector for Claude (an MCP server behind OAuth, Part 8.1) is deployed
  for the owner's own account on this site and was accepted with Claude web on 2026-12-13
  (most checks pass; the consent-page and revocation checks are pending; results in
  `docs/CLAUDE_COACH_SETUP.md`, section 9). It needs the owner's allowlists, so other visitors
  cannot use it. The page shows the endpoint, setup steps, and an "AI access and privacy" card
  to list and revoke the AI clients you authorized (`docs/INDEPENDENT_DEPLOYMENT.md` for your
  own deployment). No other client is tested.
- **Guided menu (Part 8.2):** an optional short menu (Home, Learn, Practise, Assess, My Progress,
  AI Coach) beside the full one, kept per device. The Home says what to continue; an optional
  getting-started guide sets a plan for a new profile; lessons, sessions and exercises end with
  next steps from declared relations and a way back to Today; a focus layout hides the menu while
  you study; My Progress shows eight plain counts; search filters by concept, language, time and
  intent; and "Copy for my Coach" prepares a request to paste into your own AI assistant
  (`docs/GUIDED_LEARNING_ARCHITECTURE.md`).
- **Study plans from your AI coach (Part 8.3, `/study-plan`):** ask your own AI assistant for a 7-
  or 14-day plan, paste its JSON, and the Academy checks it against its content and your records,
  shows the effect on Today, lets you adjust it, and adopts it only when you choose. Today then
  takes a bounded share of it each study day after repair, reviews and interview practice. A plan
  adds no evidence; nothing is sent to any AI service (`docs/AI_STUDY_PLAN_GUIDE.md`,
  `docs/AI_STUDY_PLAN_ARCHITECTURE.md`).
- **Story Bank:** write behavioural stories in STAR form, see which interview themes they
  cover, check their length and balance, and rehearse them aloud against a timer. You can
  record yourself; the recording stays in the tab's memory and is never saved or sent.
- **Concept Explorer:** 193 registry concepts, each with views from refresher to interview,
  a connections view with a text outline, a glossary, faceted search, 14 comparison pages
  (for example TCP and UDP) and 10 knowledge paths that cross domains, such as "from a DNS
  lookup to a resilient remote call". A path page says where to start or continue.
- **Interactive visualizers:** 14 step-by-step simulations (Kafka consumer groups and
  delivery semantics, PostgreSQL isolation and deadlocks, Java thread interleaving, the
  transactional outbox, floating point, hash tables, search trees, process memory, graph
  traversal, the request lifecycle, consistent hashing, thread-pool saturation). Each asks for a prediction before showing the outcome,
  explains every step, and states what it models and simplifies. Five were compared with
  running systems (`experiments/`); a simulation is not the real system.
- **System Design Lab and Studio:** scenarios with 15 sections each, a visual architecture
  editor and a keyboard outline editor, capacity exercises, structural checks, failure
  injections, alternative designs with trade-offs, and a reference that stays hidden
  until you commit. The Studio adds an 18-stage workflow: a requirements register, a
  capacity workbench, critical workflows, decision records, failure reasoning, a design
  review and a Markdown export. Twelve of the 19 scenarios are fully enriched.
- **Production Incident Lab:** production incidents. You spend a time budget on
  diagnostic steps that reveal evidence (metrics, logs, traces, simulated command output), keep a
  hypothesis notebook, write your own hypothesis before you see any candidates, choose a
  root cause, a mitigation and a fix, verify recovery and write a blameless postmortem.
  All 16 incidents are fully enriched. Five also offer an optional, self-assessed leadership
  rehearsal, which is never scored.
- **Analytics:** confidence-aware mastery, calibration, weekly trends and a
  spaced-repetition schedule. All formulas are documented in
  [docs/ALGORITHMS.md](docs/ALGORITHMS.md) and on the in-app "How scores work" page.
- **Accelerated track:** ordered stages over the priority areas, plus five rehearsable
  interview scenarios.

Scores are learning indicators, not predictions of interview outcomes.

### At a glance

<!-- stats:start: generated by `npm run content:report`; do not edit by hand -->
| Content | Count |
|---|---|
| Questions | 933, across 21 modules (76 of 77 subtopics have questions) |
| System design scenarios | 20 |
| Incident scenarios | 16 |
| **Items** (questions, scenarios and incidents) | **969**, against a curriculum target of 640 |
| Pedagogical formats and answer types in use | 17 formats, 9 answer types |
| Code Lab exercises | 18 SQL, 24 Python; 226 recorded wrong solutions that grading must reject, 17 hidden SQL data sets |
| Primers | 77 |
| Flashcard concepts | 126 |

Review status (what each status means is in [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md#review-status)):

| Content | Total | Draft | Reviewed | Verified |
|---|---|---|---|---|
| Automatically graded questions | 759 | 2 | 748 | 9 |
| Open questions | 174 | 0 | 173 | 1 |
| System design scenarios | 20 | 0 | 20 | 0 |
| Incident scenarios | 16 | 0 | 16 | 0 |
| Code Lab exercises | 42 | 0 | 42 | 0 |
| Primers | 77 | 2 | 75 | 0 |
<!-- stats:end -->

## Privacy and access: read this before deploying

- **A GitHub Pages site is public, even when the repository is private.** Anyone with
  the URL can open the app. The app has no access control, and does not
  pretend to have any (the optional sign-in for cloud sync protects synced progress, not
  the site). (Private Pages with access control exists only on GitHub
  Enterprise Cloud.)
- The content is generic and fictional. It contains no credentials, personal data,
  employer information or real production architecture. Company names in the scenarios
  are deliberately generic.
- Your progress is stored in your browser's IndexedDB. Without cloud sync it never leaves
  the device. Clearing site data deletes it. Use **Settings → Export progress** to keep a backup,
  and **Import** to restore it or move it to another browser. If IndexedDB is not
  available (some private-browsing modes), the app runs in memory, shows a "not saved"
  banner, and loses progress when the tab closes.
- Without cloud sync the app sends no data anywhere. It requests only files from its own
  origin (the page, its scripts, the content, fonts and, when first used, the code engines).
  There is no analytics or tracking. Links to documentation open other sites only when you
  click them.
- **Cloud sync is optional** and off by default (Part 6.1). Where the site's owner has
  configured it, a learner can sign in with GitHub and choose to sync progress between
  devices through Supabase. Nothing is uploaded before the learner turns sync on. The
  progress is not end-to-end encrypted. See [docs/PRIVACY.md](docs/PRIVACY.md) for what is
  stored and who can read it, and [docs/SYNC_ARCHITECTURE.md](docs/SYNC_ARCHITECTURE.md) for
  the design (local profiles, three-way merge, compare-and-swap, epochs, backups).

### Code Lab isolation

Code you write in the Code Lab runs in your browser. What stops it from reaching beyond
the tab, and what does not:

- **Enforced by the browser:** the engine workers are started by a separate runner document
  (`runner.html`). Its Content Security Policy is `connect-src 'self'`,
  `script-src 'self' 'wasm-unsafe-eval'`, with no `eval`. The workers start from `blob:` URLs, so
  they inherit that policy. Requests to other origins, remote scripts and `eval` are refused. This
  includes the optional cloud sync service, even when the app itself may contact it.
- **Enforced by the worker:** once an engine has loaded, its worker deletes `fetch`,
  `XMLHttpRequest`, `WebSocket`, `EventSource`, `indexedDB`, `caches`,
  `navigator.storage`, `Worker`, `BroadcastChannel` and similar APIs from its own scope,
  and package loading is switched off. If the browser does not let it delete one, the
  engine refuses to run code.
- **Tested:** Playwright tests run Python that tries each of these routes, with the service
  worker blocked and allowed, in Chromium and Firefox. They fail if any request leaves the
  origin.
- **Limits:**
  - GitHub Pages cannot send HTTP headers, so the policy is a `<meta>` tag. It cannot
    set `frame-ancestors` or report violations.
  - A browser that does not apply a document's policy to `blob:` workers is protected by the
    worker's own clean-up alone.
  - The runner is a same-origin frame, not an origin boundary. The browser blocks the
    network; the clean-up and the message checks are done by the application.
  - Same-origin requests stay possible in principle, because the engines load their own
    files; there is nothing on this origin that accepts data.
  - Grading runs in the same tab as your code, so it is not tamper-proof. It is built so
    that honest mistakes fail, not to stop deliberate cheating.

[SECURITY.md](SECURITY.md) lists each protection, where it is implemented, and how to
report a problem.

## Getting started

You need Node.js 24 or later.

```bash
npm ci
npm run dev          # http://localhost:5173
```

| Command                    | What it does                                                           |
| -------------------------- | ---------------------------------------------------------------------- |
| `npm run dev`              | Development server with hot reload                                     |
| `npm run build`            | Type check, then production build into `dist/`                         |
| `npm run preview`          | Serve the production build                                             |
| `npm run typecheck`        | TypeScript, strict mode                                                |
| `npm run lint`             | oxlint                                                                 |
| `npm test`                 | Unit and integration tests (Vitest, jsdom, fake IndexedDB)             |
| `npm run e2e`              | Playwright smoke tests against the production build                    |
| `npm run content:validate` | Validate the whole content bank (`-- --only kafka` for part of it)     |
| `npm run content:report`   | Validate, then regenerate [docs/COVERAGE.md](docs/COVERAGE.md)         |
| `npm run content:snippets` | Run every code exhibit that declares an expected output and compare it |
| `npm run content:links`    | Check every reference URL                                              |
| `npm run audit:competencies` | Validate the competency audit (`audit/competencies/`) and regenerate its tables (`-- --check` to verify only) |
| `npm run audit:assessment` | Regenerate the assessment inventory (`audit/assessment/inventory.json`) and the generated sections of `docs/ASSESSMENT_COVERAGE_REPORT.md` (`-- --check` to verify only) |
| `npm run check`            | typecheck, lint, test, content validation, the competency audit check and build, in that order |

Playwright uses an installed browser: Edge by default on Windows (`PW_CHANNEL=chrome` to
switch). Elsewhere, run `npx playwright install chromium` and set `PW_CHANNEL=` to an
empty value. Snippets that need Java 21 run with the JDK at `JAVA21_HOME`; without it
they are skipped. Python snippets use `python` (Windows) or `python3`; set `PYTHON` to
override.

## Architecture

```
src/
  app/            shell, routing (hash router, one lazy chunk per page), Zustand store, navigation
  content/        curriculum (21 modules and their subtopics), question files per module and subtopic,
                  design scenarios, incidents, flashcard concepts, tracks, and the repository that loads them;
                  meta.ts defines the start-up metadata that the build generates from the content
                  (docs/PERFORMANCE.md)
  content-tools/  validators and the coverage report
  domain/         pure TypeScript, no React or DOM:
    content/      Zod schema for all content (the single source of types)
    assess/       one deterministic assessment strategy per answer type
    scoring.ts    attempt scores and the practice independence rule
    evidence/     what one attempt is evidence of: assistance, method, correctness (Part 9A)
    srs.ts        spaced repetition
    mastery.ts    proficiency × evidence per subtopic and module
    replay.ts     derives schedules, mastery, history and weaknesses from raw attempts
    sessions/     diagnostic, exam, practice, weakness, mock and flashcard builders, recommendation
    lab/          structural checks and lab scoring
    incident/     incident scoring and the Incident Lab's notebook and verification
    sim/          the visualizers' pure simulation models
    studio/       System Design Studio stages, register, capacity and decision records
    concepts/     concept evidence, states, Test Out, paths and integration
    persistence/  IndexedDB and memory adapters, migrations, export and import
    projects/     project workspace, review workbench and the daily plan's project block
    specializations/ track progress from evidence
  features/       one folder per page
  ui/             primitives, charts (accessible SVG with table alternatives), answer renderers, exhibits
scripts/          content CLI, snippet verification, link checker, start-up measurement
build/            the offline service worker template and license texts
experiments/      real-system experiments behind five visualizers (not part of the site)
projects/         per project: starter, reference, incorrect implementations and verification.json
tests/            unit/, integration/, e2e/, fixtures/exports/ (a golden export per data version)
docs/             ALGORITHMS.md, CONTENT_GUIDE.md, COVERAGE.md and FOUNDATIONS.md (generated),
                  LEARNING_SCIENCE.md, ACCESSIBILITY.md, PERFORMANCE.md, USABILITY_INSPECTION.md,
                  PART4_PLAN.md, PART4_REPORT.md, PART4_1_PLAN.md, PART5_CONTRACT.md, PART5_PLAN.md,
                  PART5_REPORT.md, PART5_1_PLAN.md, PART5_1_REPORT.md, PART6_READINESS.md,
                  PROJECTS_ARCHITECTURE.md, PART6_PLAN.md, PART6_REPORT.md, BACKLOG.md, ROADMAP.md,
                  HOW_TO_USE_THE_ACADEMY.md, the Part 6.2 competency audit (COMPETENCY_FRAMEWORK.md,
                  SENIOR_STAFF_COVERAGE.md, COMPETENCY_GAPS.md, PART6_2_REPORT.md and the coverage
                  documents) and the PART7A-D proposals
audit/            the competency audit data (not used by the application)
```

Key decisions:

- **Raw facts only in storage.** Attempts, sessions, bookmarks and notes, design
  workspaces and settings are stored. Everything else is computed by replaying attempts,
  so a formula change applies to all past data and an import merge is just a replay.
- **Registries keyed by answer type.** Renderers and assessment strategies are looked
  up by `interaction`, so adding a question never needs UI changes.
- **Stable ids and revisions.** Item ids are never reused. An item's `rev` goes up only
  when its answer key changes. Older attempts then stay in history but stop counting
  toward mastery. New content never resets progress.
- **Versioned persisted data.** Stored and exported data carry `dataVersion`. One
  migration pipeline (`src/domain/persistence/migrations.ts`) upgrades both stored data,
  after writing a backup, and imported files. Files from a newer app version are refused.
- **Hash routing with `base: './'`.** The build works under any GitHub Pages project
  path without hard-coding the repository name, and deep links survive a reload.

## Deployment to GitHub Pages

`.github/workflows/ci.yml` runs lint, type check, tests, content validation, snippet
verification, the build and the smoke tests on every push and pull request. On pushes
to `main` it then deploys `dist/` to Pages. `.github/workflows/links.yml` checks
reference links weekly.

To deploy:

1. Push the repository to GitHub.
2. Under **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main`. The site appears at `https://<owner>.github.io/<repository>/`.

Pages for a private repository needs a paid GitHub plan (Pro, Team or Enterprise). Even
then the site is public (see above).

The deployed site is local-only unless the repository variables `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` are set. Both are public values. Setting up a Supabase project
and a GitHub OAuth app is described in [docs/CLOUD_SYNC_SETUP.md](docs/CLOUD_SYNC_SETUP.md).
Never put a secret key in the repository or its variables.

## Adding content

Read [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md) first. In short:

1. Add the item to the file for its module and subtopic under
   `src/content/modules/<module>/`, or add a new file there. Design scenarios go in
   `src/content/designs/`, incidents in `src/content/incidents/`, flashcards in
   `src/content/concepts/`. Files are discovered automatically.
2. Give it a new, never-used id. Fill in every required field: explanation, rationale
   per option, misconceptions, a model answer, follow-ups, version notes and references.
3. Run `npm run content:validate -- --only <path fragment>`. The validator checks:
   - the schema, and duplicate ids
   - that answers refer to real options, and that every option has a rationale
   - that the format and answer type agree
   - near-duplicate prompts
   - subtopic references, and design and incident integrity (exhibits, steps, ideal paths,
     the reference passing its checks)
4. If a code exhibit declares `expectedOutput`, run `npm run content:snippets`.
5. Run `npm run content:report` to update the coverage document.

Changing an answer key means bumping `rev`. Fixing wording does not.

## Tests

- **Unit tests:**
  - every question's keyed answer earns full credit, and a wrong answer does not
  - scoring, SRS, and mastery, including the "repeat one easy question" and "new content
    added" cases
  - session builders with fixed seeds, and mock plans fitting their duration
  - persistence against golden exports of every data version (1 to 5), round trip and
    merge, and the same derived progress from start-up metadata as from the full content
  - the offline service worker against an in-memory cache and network
  - every visualizer scenario replayed, with invariants checked after each step
  - structural checks: every reference design passes its own checks
  - incident scoring: every incident's ideal run scores at least 90
  - graph editing
  - projects: schema, stage dependencies, acceptance coverage, assessment lists, archive
    safety (secrets, absolute paths, path traversal), and that project work never changes
    attempts or derived progress
  - specializations: references, assessability, goal scope, project-stage order, and
    progress from evidence only; the daily plan's project block
- **Project artifacts:** `npm run content:projects` checks every archive and that each
  verification record matches its files; with `--run`, and in CI on Ubuntu, it builds and
  tests every starter, reference and incorrect implementation (real PostgreSQL, Redis and
  Kafka through Testcontainers).
- **Integration tests:** every navigation entry renders, a full practice session, a
  diagnostic run, persistence across a reload with IndexedDB, and keyboard-only
  diagram editing.
- **Playwright** (against the production build): connecting components on the canvas
  and submitting a design, a complete incident, export then import of progress, Code Lab
  isolation, offline use, reflow at 320 pixels, keyboard-only answering, page titles,
  axe-core checks in both themes, the Content Security Policy, and no requests to other
  origins.

## Known limitations

- **Assessment evidence (Part 9A):** the evidence rules, their thresholds and the semantic
  inspection of mappings were reviewed by AI agents, not by a human. Help from outside the app
  is not detected. 154 essential objectives have a single question and some mappings are weak;
  these are listed in `docs/ASSESSMENT_COVERAGE_REPORT.md`
  and left for Parts 9C to 9E. Nothing here is a validated measure of competence.
- **Content:**
  - Current counts and review status are in "At a glance" above; per-module coverage
    is in [docs/COVERAGE.md](docs/COVERAGE.md). Both are generated from the content.
  - How the content was reviewed, in order:
    - The first 259 items had a full second-reader review.
    - Of the 381 items added next, the automatically graded questions had a lighter
      answer-key review: a second model checked each key, rationale and calculation, then
      a manual spot check followed. They are marked `reviewed`.
    - The open questions from that batch stayed `draft`.
    - Authors ran every snippet and checked many claims against official documentation.
  - A review by a second model is not independent verification against primary
    sources. `reviewed` means a second reading, not a guarantee of correctness.
  - Added after the plan: 12 code review drills and 12 evidence-reading drills (second
    reading done, marked `reviewed`), 10 low-level design questions and a primer per
    subtopic.
  - Verification pass (December 2026):
    - Scope: the primers and open questions that were still `draft`.
    - Method: their claims were checked one by one against primary sources
      (specifications, official documentation, JEPs, KIPs, RFCs and papers), in eight
      domain batches.
    - Code: the 10 low-level design listings were compiled and run on JDK 21 against
      recorded scaffolding. Their behaviour and invariants were tested, which found and
      fixed several defects.
    - Result:
      - Items whose substantive claims were all confirmed are `reviewed`, by a second
        model.
      - Items with a claim that could not be confirmed stay `draft`.
      - Judgement and interview guidance are marked as such.
    - The evidence was gathered by models and spot-checked by the coordinator against
      the sources. No item is marked `verified`.
    - Each item's sources, commands and outputs are in
      [docs/verification/](docs/verification/). Draft items are labelled as drafts in
      the app.
- **Grading:**
  - Code runs in the browser only in the Code Lab (SQL and Python). Java does not run:
    "predict the output" items are static, and their outputs were verified when authored.
  - A Code Lab exercise passes when its result matches the reference on the given data
    or cases. That shows the code is right for those inputs, not that it is efficient or
    well written; compare with the reference solution and its explanation.
  - The first run of each engine downloads about 15 MB (SQL) or 14 MB (Python).
  - Free-text answers are self-assessed against a rubric, and self-assessment is capped
    at 85% credit.
  - Structural checks in the lab see only component kinds and connections.
- **Projects and specializations:**
  - The Academy cannot see your implementation. Everything you record on a project is your
    own report: it is never verified, graded or counted as evidence.
  - Reference implementations were run on Windows 11 and in CI on Ubuntu; other platforms
    are expected to work but were not tested. Experiment figures in the specifications are
    one run on one machine.
  - The projects are small educational systems, not production-ready software.
  - Some track topics are practised only through questions, without a lesson; the tracks
    say which. The specialization review fixes were not re-reviewed.
- **Platform:**
  - Sync between devices needs the owner's Supabase setup (docs/CLOUD_SYNC_SETUP.md). The
    owner has configured it for the production site, but only the first sign-in and upload
    have been verified; sync between devices has not, so keep using export and import. A
    cloud snapshot is limited to 5 MiB, which is reached at about 6,500
    answers. Beyond it, progress stays on the device and the learner is told. There is no
    realtime sync and no end-to-end encryption.
  - The site can be installed and works offline once a service worker has stored it
    (see Settings). The worker is registered a few seconds after the first visit's first
    page, once the content has loaded, and then stores every page and all content (about
    4 MB compressed). Each Code Lab engine is stored the first time it is used. When the
    browser asks sites to save data, nothing is stored until you choose "Store for offline
    use" in Settings. A new version takes over after all tabs of the old one are closed;
    until then, offline, the stored version is served whole.
  - Start-up loads compact metadata, not the full content: progress, planning, lists and
    search by title are available at once. A page that shows questions, lessons or projects
    loads only the files of those items; search, coverage and the roadmap load the whole
    curriculum. If the Academy was updated while a tab was open, the page asks for a reload
    rather than mixing versions. Measurements are in [docs/PERFORMANCE.md](docs/PERFORMANCE.md)
    and [docs/PERFORMANCE_BUDGETS.md](docs/PERFORMANCE_BUDGETS.md).

## Licensing

The repository has two licenses, one for the software and one for the educational content:

- **Software: [MIT](LICENSE).** This covers the application code, scripts, tests,
  configuration and engineering documentation.
- **Educational content: [CC BY-NC-SA 4.0](LICENSE-CONTENT.md).** This covers questions,
  explanations, primers, flashcards, system design and incident scenarios, exercise
  descriptions, reference solutions and educational diagrams. You may share and adapt the
  content with attribution, for non-commercial purposes, under the same license.

Engineering projects follow the same split: starter and reference code, build files and
tests are MIT; the project specifications and the Markdown in the archives are CC BY-NC-SA
4.0; each archive carries the MIT `LICENSE` and a `NOTICE.md`. The Academy claims no
ownership of code you write yourself; the starter code you build on stays under MIT.

Much of the content is stored as TypeScript data, so the license depends on what the
material is, not on its file extension. [LICENSE-CONTENT.md](LICENSE-CONTENT.md) lists
exactly which files and parts of files are content. The licenses apply only to the extent
that the owner holds rights in the material.

Third-party components keep their own licenses; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The site serves the full texts as
`third-party-notices.txt`, generated at build time. In the app, the licenses are listed in
**Settings → About and privacy**.
