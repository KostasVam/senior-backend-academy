# Part 8.2 plan: Guided Learning Experience

P8.2.0, baseline inspection and user journey design. **Status: proposal for the owner's review; no code changed.**

The specification says to begin only after the Part 8.1 closure and the owner-approved `v3.4.0` release. On
2026-12-13 the owner asked to start Part 8.2 and to keep the remaining Part 8.1 checks (MCP redeploy of `a1d1267`,
acceptance B and G, step 8e, the fresh-browser check) for later. P8.2.0 is inspection and design only, so it changes
nothing in the app or in production. Implementation (P8.2.1 onwards) waits for the owner's decisions in section 10,
including whether `v3.4.0` is released first.

## 1. What success means

A learner opening the Academy can answer, without knowing how the Academy is built:

1. What should I study next? 2. Why? 3. How long will it take? 4. What do I need first? 5. How do I practise it?
2. How will I know I understand it? 7. When should I revisit it?

Success is measured by fewer decisions and better continuity, not by new screens. Every number and recommendation
comes from the engines that already exist; Part 8.2 adds presentation and connections, not a planner, scoring rule or
question bank.

## 2. Method

- Read the code (router, nav, Dashboard, Today, Foundations, Concept Explorer and pages, Lessons, Modules, Roadmap,
  Specializations, Analytics, Test Out, Diagnostic, sessions, labs, Coach page, search; the planner, evidence engine,
  concept actions, foundations sequence, knowledge paths, manifests, persistence and the coach context builder).
- Read the existing findings: `USABILITY_INSPECTION.md` (U1–U22), the Part 6.2 audit (F1–F9 in `BACKLOG.md`),
  `ACCESSIBILITY.md`, `PERFORMANCE.md` and `docs/perf/*`, the Part 4–8.1 reports, `HOW_TO_USE_THE_ACADEMY.md`,
  `ROADMAP.md`, `BACKLOG.md`.
- Baseline screenshots of the current build (`docs/part8-2/before/`), desktop 1440×1000 and mobile 390×844, an empty
  profile and the synthetic `tests/fixtures/exports/v5.json` learner. No production data was used.
- A performance baseline with the established `perf:startup` method (section 8).

Every finding below is an expert inspection by a model and the owner's own reports, not a study with learners.

## 3. What the inspection found

### 3.1 Navigation

- **25 nav entries in five groups**, plus four under "More" (`src/app/nav.ts:23-86`): Dashboard, Today; Academy (7);
  Engineering Labs (6); Interview Prep (5); Your data (4). On mobile the same list is a drawer (`Shell.tsx:179-189`).
  See `before/mobile-learner-nav-open.png`.
- Grouping is by **section of the app**, not by **what the learner wants to do**. Practising, for example, is spread
  over at least 12 entry points (module practice, Roadmap, Track, Weakness Trainer, Skill Drills, Exam, Diagnostic,
  Flashcards, Test Out from 6 places, the single-question page, Today, Mock interviews).
- Explorer pages (`/paths`, `/compare`) are not in the nav; session pages highlight no nav item (U19).
- The "g then g" shortcut for Visualizers can never fire (`Shell.tsx:103`), and the shortcut list in Settings omits
  seven keys (`SettingsPage.tsx:249`).

### 3.2 Home (Dashboard) and Today

- With no daily plan, the hero is a fixed ladder (`domain/sessions/recommend.ts`) whose first rule is "no diagnostic
  yet → diagnostic". A learner with a misconception and due reviews but no diagnostic is told to take a diagnostic
  (`before/desktop-learner-dashboard.png`).
- A first-time learner sees three competing calls to action (hero Start, "Take a diagnostic", "See the accelerated
  track") and an "Untested" list of 21 modules (`before/desktop-empty-dashboard.png`; U2).
- Below the hero: four stat tiles (including "Overall mastery 0%" and a study streak), two charts, module mastery,
  strongest/weakest, mistakes, time by module. On mobile the tiles push everything else about two screens down
  (`before/mobile-learner-dashboard.png`).
- Today opens with an 8-to-10-field setup form before showing anything (`before/desktop-learner-today.png`; F2).
  Its rows offer Start / Replace / Tomorrow / Skip without saying what each does (U4).
- The only "resume" on the Dashboard is "N sessions in progress", and it **links incident runs to `/session/:id`**,
  which cannot render them and offers only "End the session" (`DashboardPage.tsx:152`). A learner who follows it can
  end their own incident run by mistake.

### 3.3 Continuity after an activity

| After                      | Today                                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A lesson's last step       | "Done" calls `go(index + 1)`, which clamps: the learner stays on the same step. No completion, no next lesson, no return to Today (`LessonPage.tsx:270-280`) |
| A lesson practice step     | Returns to the same segment, not the next                                                                                                                    |
| A session report           | "Practise the N missed" or "Dashboard"; never back to Today, even when Today started it                                                                      |
| A wrong answer             | The feedback has no link to the concept or lesson that explains it                                                                                           |
| A Code Lab exercise solved | "Start again" only                                                                                                                                           |
| A Design Studio result     | References only                                                                                                                                              |
| A visualizer               | Individual question links, each started separately                                                                                                           |
| An incident debrief        | Good: concepts, visualizers and paths to go next                                                                                                             |
| A flashcard deck           | Lost on navigation; no next step                                                                                                                             |

### 3.4 Engines and vocabularies

- **At least nine "what next" sources:** `recommend()`, `planForDay`, `buildRoadmap`, the Foundations sequence,
  `conceptActions`, the session-summary next step, Track, path "next", specialization "continue here", project
  `projectBlock`. Most derive from the same evidence, but the learner meets them as separate opinions.
- **Several state vocabularies:** module mastery (Untested … Strong), concept states (Not assessed … Retained), Test
  Out outcomes, Roadmap (Fix/Learn/Strengthen/Maintain), step statuses. "Track" means two things (accelerated track
  and specialization), and Goals are a third.
- **Internal wording shown to learners:** "Enriched Studio scenario", a scoring formula on the lab result, "checklist
  topics modelled", raw resource ids on concept pages, "content files under src/content/tracks".

### 3.5 What already exists and can be reused

- `planForDay` already classifies activities (repair, reviews, delayed check, practice, new concept, foundations,
  transfer, module practice, rehearsal, project), gives each a learner-facing `reason` and minutes, and persists
  Skip / Replace / Tomorrow as events.
- `conceptActions` ranks the next step per concept from evidence. `foundationsOverview` gives a prerequisite-ordered
  sequence with what each concept waits on. Knowledge paths give "continue here". `conceptHandbook` lists a concept's
  explanations, worked examples, questions, exercises, designs and incidents. Lessons already order their steps from
  prerequisites to transfer.
- Resume can be derived without new storage: active sessions (cursor, `updatedAt`), lesson events
  (`lesson-started`, `segment-completed`), incident runs, design workspaces, project stages, code drafts.
- The coach context builder's `startingPoints` already picks ready, not-yet-assessed concepts for a learner with
  little evidence.

## 4. Principles for the design

1. **One application, two presentations.** Guided and Explore show the same pages, data and engines. Explore is the
   current navigation, unchanged.
2. **No new engine.** The Home's "Continue learning" is a precedence over existing sources (section 5.2), not a
   recommender. Journeys order resources the registry already relates. Next steps come from verified relationships;
   where none exists, the page says so.
3. **No data change.** `DATA_VERSION` stays 5. No new event types (they would fail validation in older builds). New
   preferences that are about presentation only (guided or explore, onboarding dismissed, focus layout) are
   device-local in `localStorage`, like the theme, and never synced or exported. Plan choices made in onboarding are
   written to the existing `settings.plan` fields.
4. **Every existing route keeps working**, including bookmarks, `?segment=`, `?start=`, and links returned by MCP.
5. **No invented numbers.** No completion percentage that is not known, no readiness percentage, no streak on the
   Home.
6. **Autonomy.** Skip, replace, postpone, browse freely; consequences explained in one sentence; nothing punitive.

## 5. Proposed experience

### 5.1 Guided navigation

| Guided label | Opens                 | Contains (links to existing pages)                                                                      |
| ------------ | --------------------- | ------------------------------------------------------------------------------------------------------- |
| Home         | `/`                   | Continue learning, Today's learning, goal, AI Coach (5.2)                                               |
| Learn        | `/learn` (new hub)    | Current journey; Foundations; Lessons; Concepts; Paths; Specializations; Visualizers                    |
| Practise     | `/practise` (new hub) | Due reviews; Code Lab; Design Studio; Incident Lab; Projects; Skill Drills; Flashcards; module practice |
| Assess       | `/assess` (new hub)   | Test Out (by concept or domain); Diagnostic; Mock interviews; Exam; Weakness Trainer                    |
| My Progress  | `/progress` (new)     | Simplified overview (5.7); links to Analytics, Roadmap, Modules, Bookmarks, Story Bank                  |
| AI Coach     | `/coach`              | Unchanged page, plus the handoff actions (5.8)                                                          |

- A visible **"Explore everything"** switch (sidebar footer and the hubs) shows the current full nav; the choice is
  remembered on the device. Search (Ctrl K) and Settings stay in both.
- Guided becomes the default for new devices. For an existing device, the first visit after the upgrade shows a
  one-line notice with "Try guided" and "Keep the full menu"; nothing changes until the learner chooses. (Owner
  decision 1.)
- Every page reached from a hub highlights that hub; detail pages highlight their hub too (fixes U19's "session pages
  highlight nothing").
- Labels were checked against the journeys in section 7: each journey's first click lands in one hub. "Practise"
  follows the app's British spelling.

### 5.2 Guided Home

Order, top to bottom; the existing statistics move to My Progress.

1. **Continue learning** — one card, one primary button (Start or Resume). Precedence (first that applies):
   1. Something unfinished and recent (last 7 days): an active session, a lesson started but not finished (resume at
      its first recommended unfinished step, derived from events), an incident run, a design workspace, a project
      stage in progress. Most recent first.
   2. Today's next open activity (`planProgress(...).next`), with its kind, minutes and `reason`.
   3. No plan: "Set up your plan (about a minute)" → the short onboarding (5.3), with "Browse instead".
      Shows title, resource type, minutes (as an estimate), the reason, and progress only where known (for example
      "step 3 of 7", "4 of 10 answered"); never a percentage that is not computed.
2. **Today's learning** — the existing plan, compact, grouped by purpose:

   | Group                    | Plan kinds                                           |
   | ------------------------ | ---------------------------------------------------- |
   | Misconception repair     | `repair`                                             |
   | Due reviews              | `reviews`                                            |
   | New learning             | `new-concept`, `foundations`                         |
   | Practice and application | `practice`, `transfer`, `module-practice`, `project` |
   | Independent assessment   | `delayed-check`, `rehearsal`, and Test Out targets   |
   | Optional                 | the plan's "If you have more time" extras            |

   Each row keeps Start, Replace, Tomorrow and Skip, with one-line explanations (fixes U4). "Full plan" opens Today.

3. **Your goal** — goal, minutes a day, days a week, interview date if set; **Edit** opens the plan settings in a
   dialog on the Home (the same form component as Today, so there is one editor).
4. **AI Coach** — the preferred client, cloud sync state and sharing state as the Coach page already reports them,
   and "Open the Coach page". Never "connected". Absent entirely when the learner chose "Manual export only" or has
   not chosen; the Academy works the same without it.
5. **Details** (collapsed) — the Dashboard's stat tiles and charts, unchanged, for learners who want them.

The current `/` (Dashboard) stays reachable as "Dashboard (details)" in Explore and from My Progress.

### 5.3 Optional onboarding

- Offered only when the profile is new: no attempts, events, sessions, item states, designs, projects or stories,
  **and** no `settings.plan`. Existing learners never see it after the upgrade; it never overwrites a plan. It can be
  dismissed at any step and reopened from Settings.
- Four short steps, each with a default and "Skip":
  1. **Goal** — existing goals, plus "Revisit fundamentals first" (sets `foundations: include`).
  2. **Time** — minutes a day and days a week.
  3. **Focus** — optional technologies or modules (`plan.priorities`).
  4. **How to start** — a 20-question diagnostic; Test Out of a domain I already know; follow "Foundations to
     backend" (the existing path); or just browse.
- One paragraph on **experience and evidence**: years of experience are not evidence in the Academy; Test Out turns
  what you know into evidence in minutes, and a foundations path never labels you as a beginner. The target role
  stays the learner's own choice ("not a rating of you", as Today says now).

### 5.4 Learning journeys

- A pure function `conceptJourney(conceptId, content, derived, now)` lists a concept's steps in the order the
  specification gives, built from existing data only:

  | Step                    | Source                                                                                    |
  | ----------------------- | ----------------------------------------------------------------------------------------- |
  | Prerequisite check      | concept `prerequisites` and their states (`prerequisiteChain`, `conceptState`)            |
  | Explanation             | `conceptHandbook` explanations, or the lesson segment that teaches it (`lessonsTeaching`) |
  | Worked example          | handbook worked examples / lesson worked-example segments                                 |
  | Guided practice         | lesson guided steps; visualizer "Predict"                                                 |
  | Application             | the concept's `assessments` of kind exercise, design or incident                          |
  | Independent retrieval   | Test Out (`buildTestOut`) or unseen questions                                             |
  | Delayed retention check | `delayedCheckDueAt` from the concept state; shown as "not due until …" when not due       |

- Each step is marked **required**, **recommended**, **optional** or **not due yet**, with its status (done, open,
  not available), and links straight to the resource. Steps with no resource are omitted, not invented.
- The **next step is still `conceptActions[0]`**; the journey only shows where it sits.
- Shown on the concept page, at the end of a lesson for the concepts it taught, and on the Learn hub for the concept
  of the current Continue/Today activity. Multi-concept journeys reuse the Foundations sequence and knowledge paths.

### 5.5 Resource continuity

A pure `nextAfter(ref, outcome, content, derived)` returns at most three verified next steps and a return target:

| After                            | Next steps (verified relation)                                                                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lesson finished                  | a completion panel: application for its concepts (exercise, design, incident from `assessments`), then its next lesson by shared concepts; "Back to Today" when Today started it |
| Lesson practice step             | continue to the next step (fix)                                                                                                                                                  |
| Wrong answer                     | the concept's explanation or worked-example segment; "Ask my Coach about this mistake" (5.8)                                                                                     |
| Visualizer                       | "Check yourself": one session with all its check questions                                                                                                                       |
| Code Lab exercise solved         | other exercises on the same concepts; the concept page                                                                                                                           |
| Design result / incident debrief | the existing concept links, plus a Test Out of those concepts                                                                                                                    |
| Project stage                    | the next stage (`projectBlock`), or its missing prerequisites                                                                                                                    |
| Mock interview                   | the concepts with confirmed weaknesses from that interview                                                                                                                       |

When nothing qualifies, the panel says "No follow-up activity is linked to this yet" and offers Today. Return
navigation: activities started from Today or Home carry `from=today` (an extra query parameter that old links simply
lack), and the end of the activity offers "Back to Today".

### 5.6 Focused study

- Lessons and sessions get a compact header: objective, minutes (estimate), "step 3 of 7" / "question 4 of 10",
  Previous / Next, **Exit** (back to where the learner came from) and "Back to Today".
- A "Focus" layout hides the sidebar on desktop (remembered on the device); the header, skip link, theme and search
  stay. Nothing is submitted on exit. The app has no unsaved-work guards today; drafts already persist (sessions,
  code drafts, workspaces), and that is kept. A lesson's position becomes resumable from events (5.2).

### 5.7 My Progress and discovery

- **My Progress** shows eight plain counts from existing calculations, each with one sentence and a link to the
  detail view: material studied (lessons, primers), knowledge demonstrated independently, retained, confirmed
  misconceptions, not yet assessed, practical work (exercises, designs, incidents, projects), self-assessed answers,
  reviews due. Activity is never called mastery; there is no Senior or Staff readiness figure. Analytics, Roadmap and
  Modules stay as the detailed views.
- **Discovery** extends the existing `/search` page and its index (`src/app/search.ts`), no second index: filters for
  concept, technology, minutes and objective level are added from the same content, and results can be grouped by
  intent: Understand (concepts, lessons, primers, comparisons, visualizers), Practise (questions, exercises,
  flashcards, drills), Assess (Test Out, diagnostic, mock), Troubleshoot (incidents), Design (designs), Build
  (projects). The curriculum catalogue stays the MCP's contract and is not used by the app.

### 5.8 AI Coach handoff

- Contextual **Copy for my Coach** actions: Home ("what should I study next?"), concept page ("explain this
  concept"), wrong-answer feedback ("help me understand this mistake"), question page ("practise this as an
  interview question"), My Progress ("review my week").
- Each builds a short prompt with the verified resource id, its Academy link and the instructional context (no
  answers unless the learner has answered), shows a **preview**, and copies it. It says "copied", never "sent". No
  provider deep links. Reuses the provider preference, `aiPrompt.ts` and `CopyForAi`.
- `COACHING_PROTOCOL.md` changes only to name the new hubs when it points the learner somewhere.

### 5.9 Learner autonomy

Skip, Replace and Tomorrow stay and are explained ("Replace: today's plan shows the next activity instead; nothing
is recorded against you", "Tomorrow: carried to the next study day, for up to 14 days", "Skip: removed from today
with your reason"). Browsing outside the plan is always one click away (Explore, search, hubs). No streaks on the
Home, no deadlines, no forced completion.

## 6. Data and contract preservation

| Area                                                                                                | Change                                                                            |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Attempts, evidence, mastery, retention, concept states, sessions, workspaces, bookmarks, Story Bank | None. Read only                                                                   |
| `DATA_VERSION`, export/import, cloud format                                                         | None                                                                              |
| Settings                                                                                            | Onboarding writes existing `settings.plan` fields only; never when a plan exists  |
| Device-only preferences                                                                             | `localStorage`: nav mode, onboarding dismissed, focus layout, upgrade notice seen |
| Events                                                                                              | Existing types only (`plan-activity-*`, `lesson-started`, `segment-completed`, …) |
| Routes                                                                                              | Additive (`/learn`, `/practise`, `/assess`, `/progress`); none removed or renamed |
| MCP tools and coach context                                                                         | Unchanged contracts; links stay valid                                             |
| Sync, sharing, authorization, Code Lab isolation, CSP                                               | Unchanged                                                                         |

Golden tests: existing persistence, export/import and sync suites must pass unchanged; a new test asserts that a v5
snapshot round-trips byte-identically through a session that only uses the guided pages.

## 7. Acceptance journeys and how each is verified

| #   | Journey                                                           | First click (guided)                                     | Verified by                        |
| --- | ----------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------- |
| A   | New learner starts a suitable activity                            | Home → Set up your plan → start                          | e2e, empty profile                 |
| B   | Experienced engineer picks foundations without a changed identity | Onboarding "Revisit fundamentals" or Learn → Foundations | e2e; role unchanged                |
| C   | Returning learner resumes                                         | Home → Resume (lesson step, session)                     | e2e with fixture history           |
| D   | Repairs a confident misconception                                 | Home/Today → repair → worked example → retry             | e2e with a confident-wrong fixture |
| E   | Theory to application                                             | Lesson end → application step                            | e2e                                |
| F   | Independent assessment                                            | Assess → Test Out → report → next                        | e2e                                |
| G   | Delayed review                                                    | Home → Due reviews                                       | e2e with clock                     |
| H   | From a Claude deep link back to the plan                          | `#/lessons/...` → Back to Today                          | e2e (MCP link shapes)              |
| I   | Without signing in                                                | everything except sync/sharing                           | e2e, no cloud                      |
| J   | With sync and sharing on                                          | Home's Coach card reports truthfully                     | e2e, local stack                   |
| K   | Guided ↔ Explore                                                  | switch both ways; same pages                             | e2e                                |
| L   | Second device                                                     | sync e2e unchanged                                       | existing sync e2e                  |
| M   | Offline / AI unavailable                                          | service worker offline run; Coach card honest            | e2e offline                        |
| N   | Mobile                                                            | each of A, C, D at 390 px                                | e2e mobile viewport                |
| O   | Existing learner upgrades                                         | v5 fixture: no onboarding, plan intact, notice only      | e2e + golden test                  |

Owner's real use (on their own data, with nothing collected) is the final check: see section 10, decision 5.

## 8. Performance

Baseline (P8.2.0, this build, `npm run perf:startup`, 5 runs, Edge, local): see
`docs/perf/part8_2-before-local.json` and the summary in section 8.1 when the run completes.

Known cause (unchanged since Part 5.1): pages that need item bodies wait for the whole content (about 3.2 MiB
compressed) to load; a question opened during a slow-mobile start took about 17 s at `v3.3.0`.

For Part 8.2:

- Add a scenario to `measure-startup.ts`: **launch to first useful activity** — time from navigation to the Home's
  Continue button being usable, and to the activity page it opens being usable, slow-mobile and desktop.
- The Home must not wait for full content to show Continue: the plan needs questions and lessons, so Continue shows
  as soon as the plan can be computed, and a resumable item's title and route come from content meta. If that is not
  possible within the current loading, the Home shows Continue with "Loading…" on its button rather than blocking
  the whole page.
- One bounded improvement is in scope if it measures well: start loading the full content as soon as the Continue
  target needs it (on hover/focus of Continue, and immediately when the learner has a plan), instead of only in idle
  time. Per-module loading stays a separate proposal (BACKLOG).
- Lazy loading, offline behaviour, the service worker, CSP and Code Lab isolation are unchanged.

### 8.1 Baseline numbers

`a1d1267` build, 2026-12-13, Edge, local, 5 runs, medians (range); raw results in
`docs/perf/part8_2-before-local.json`. Compare only within this file series (browser version changes between parts).

| Metric                                            | cold-history (desktop)             | slow-mobile (history, 4× CPU, 1.6 Mbit/s, 150 ms) |
| ------------------------------------------------- | ---------------------------------- | ------------------------------------------------- |
| Dashboard usable                                  | 664 ms (658–681)                   | 6,673 ms (6,499–6,821)                            |
| First Contentful Paint                            | 140 ms                             | 2,008 ms                                          |
| JS compressed before usable                       | 599 KiB, 102 requests              | 599 KiB, 101 requests                             |
| Then open a lesson                                | 39 ms                              | 546 ms (503–655)                                  |
| Then open a question                              | 47 ms                              | **17,264 ms** (17,226–17,807)                     |
| Cold load straight into a question page (desktop) | 975 ms, 251 requests, 3,474 KiB JS | –                                                 |

Reading: on a slow phone the Home is usable after about 6.7 s, and a lesson opens quickly, but a question (and
every page that needs item bodies) waits about 17 s for the whole content. A Continue button that leads to a lesson
is fast today; one that leads to a review session or a question is not. This is the number Part 8.2 must not make
worse, and the one the bounded improvement in section 8 targets.

## 9. Delivery packages

| Package | Contents                                                                                                                                                                                                  | Gate                                                                   |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| P8.2.0  | This plan, baseline screenshots, perf baseline                                                                                                                                                            | Owner review (section 10)                                              |
| P8.2.1  | Guided nav (hubs, Explore switch, upgrade notice), Guided Home (Continue, Today grouped, goal dialog, Coach card, Details), the incident-resume link fix, the `g g` shortcut and shortcut list            | CI; owner tries it on their own data before Guided becomes the default |
| P8.2.2  | Optional onboarding                                                                                                                                                                                       | CI                                                                     |
| P8.2.3  | `conceptJourney`, `nextAfter`, lesson completion panel, report → Today, wrong-answer link, visualizer checks session                                                                                      | CI                                                                     |
| P8.2.4  | Focus header and layout, lesson resume, Exit/Back to Today                                                                                                                                                | CI                                                                     |
| P8.2.5  | My Progress, discovery filters and intent grouping                                                                                                                                                        | CI                                                                     |
| P8.2.6  | Copy-for-Coach actions, protocol wording                                                                                                                                                                  | CI                                                                     |
| P8.2.7  | Accessibility and mobile pass, perf after, journeys A–O, docs (`GUIDED_LEARNING_ARCHITECTURE.md`, `PART8_2_REPORT.md`, README, HOW_TO_USE, ROADMAP, BACKLOG), before/after screenshots, proposed `v3.5.0` | Owner release approval                                                 |

Each package is an independently buildable commit with a green CI. The owner is studying daily: each deploy keeps
every route, and Guided does not become their default until they choose it.

### 9.1 P8.2.1 as built

- **Menu choice** (`src/app/navMode.ts`): `localStorage` keys `sba-nav-mode` and `sba-guided-offer`, never synced or
  exported. Until the owner has tried Guided on their own data (the gate above), the default is the full menu **on
  every device**, new ones included, with a one-time offer ("Try the guided menu" / "Keep the full menu"). Guided
  becomes the default for new devices only after that, in a later package.
- **Guided menu**: Home, Learn, Practise, Assess, My Progress, AI Coach, plus Settings and "Explore everything"; the
  full menu gains "Guided menu". A hub is highlighted on every page it contains (`hubFor`, `src/domain/guided/hubs.ts`).
- **Routes added**: `/home`, `/dashboard`, `/learn`, `/practise`, `/assess`, `/progress`. `/` shows the Home in Guided
  and the Dashboard otherwise. No route removed or renamed.
- **Home**: Continue learning (`unfinishedWork`, `src/domain/guided/continue.ts`: active sessions, started lessons
  resumed at their first unfinished step, unrevealed design workspaces and project stages in progress, from the last
  7 days; then today's next activity; then plan setup or browsing), Today's learning grouped by purpose with the same
  rows and actions as the Today page, Your goal with the Today page's form (inline, not a dialog), the AI Coach card
  for learners who chose a client, and Details linking to the Dashboard and My Progress.
- **Fixes**: in-progress incident runs (and design, code and flashcard sessions) link to their own player
  (`sessionRoute`); "g then g" opens the visualizers; the Settings shortcut list is generated from the navigation.
- **Known limit**: a lesson whose checkpoint is answered in another player (an exercise, design or incident) can be
  offered as unfinished when it is complete, because start-up content has no segment items; the lesson page itself
  shows the true state.
- **Verification**: `npm run check` (1,920 tests, including `tests/unit/guided.test.ts` and
  `tests/integration/guidedNav.test.tsx`). The route smoke test now waits up to 15 s for a project detail page (about
  3.5 s alone at `main` too). Local Playwright had 5 to 8 timeout failures per full run, different tests each time,
  and 8 on `main` without these changes (machine load); every failed test passed when rerun alone.

### 9.2 P8.2.2 as built

- **Route** `/get-started` (Home hub): four steps (Goal with "Revisit fundamentals first", Time, Focus, How to start),
  each with a default, Back, Next and "Skip this step"; "Close the guide" at every step. The step heading takes the
  focus on each step.
- **Offered** only from the guided Home of a new profile (`isNewProfile`: no attempts, events, sessions, item states,
  designs, projects, stories and no plan) that has not closed the guide on this device (`sba-onboarding` in
  `localStorage`). Anyone else's "Set up your plan" opens the Today page's form, as before. Settings links to the guide
  while there is no plan.
- **Saves** nothing until the last step, then only `settings.plan`, built from the existing plan fields
  (`planFromChoices`: goal, minutes, days, priorities, `foundations: include` for fundamentals); no target role. It
  never replaces a plan (`onboardingPatch`), including one synced in while the guide is open. "How to start" then
  opens the diagnostic, the Assess hub (Test Out), the knowledge paths or the Home.
- **Not changed**: the full menu's Dashboard, which stays as it is in Explore.
- **Verification**: `tests/unit/onboarding.test.ts`, `tests/integration/onboarding.test.tsx`, and an axe pass
  (`tests/e2e/accessibility.spec.ts`, light and dark) over the guided Home, hubs, guide and Dashboard with the guided
  menu: no WCAG A or AA violations found. Automated checks are not a manual accessibility review.

### 9.3 P8.2.3 as built

- **Next steps** (`src/domain/guided/next.ts`), only from declared relations, never guessed:
  - end of a lesson (`LessonEnd`, shown once the last step is done or skipped): up to two applications (exercises,
    designs, incidents declared as assessments of the lesson's concepts) and a lesson that builds on them (its
    concept lists a taught concept as a prerequisite); links to the concept pages; "No follow-up activity is linked to
    this lesson yet" when there is none. This fixes the last step's dead end;
  - after a wrong or partly wrong answer: "Study why", the lesson worked example or explanation (else the primer,
    else the concept page) of up to two concepts that assess the question;
  - after a Code Lab exercise: up to two other exercises on the same concepts, and the concept page;
  - a visualizer with several check questions: "Answer all N in one session" (an ordinary practice session).
- **Back to Today**: activities started from Today or the Home carry `from=today` (sessions, lessons, primers,
  concept pages, Test Out); it survives a lesson's step changes and the end of a session, and the session report and
  the end of a lesson then offer "Back to Today". Old links without it work as before.
- **Journey** (`conceptJourney`, `src/domain/guided/journey.ts`), on each concept page under "What to do next":
  prerequisites, explanation, worked example, guided practice, application, independent retrieval and the delayed
  check, each Required, Recommended or Optional, with Done, Open or "Not due yet" from the learner's own record
  (concept states, read and skipped segments, attempted items). Steps without a resource are omitted. It does not
  reorder or replace the concept's suggested next step.
- **Not done here**: the lesson practice step already has "Next step"; a practice step answered in another player
  still returns to the same step (P8.2.4, focus and resume). Project, design and mock interview continuity keep
  their existing links (design results and incident debriefs already link concepts).
- **Verification**: `tests/unit/guidedNext.test.ts` (every question's, lesson's and exercise's next steps open
  something that exists; journeys keep the order and invent no step) and `tests/integration/continuity.test.tsx`.

### 9.4 P8.2.4 as built

- **Study bar** (`src/features/guided/StudyBar.tsx`) above every lesson, and its controls in the session header:
  where the learner is ("Step 3 of 7 · about 12 min left", "Question 4 of 10"), **Exit**, **Back to Today** (only
  when Today started the activity) and **Focus** (wide screens). Exit only navigates: to Today when Today started it,
  else back in the tab's history, else to the lesson list (lessons), the lesson step (lesson practice) or the
  Dashboard (sessions). Nothing is submitted: a session stays active and appears under Continue; lesson steps marked
  done stay done.
- **Focus layout** (`src/app/focusLayout.ts`, `sba-focus` in localStorage, never synced or exported): on lessons and
  open sessions it hides the sidebar on wide screens and shows a slim bar with "Show menu", sync status, theme and
  search. The skip link and keyboard shortcuts are unchanged; narrow screens already keep the menu behind a button.
- **Lesson resume**: a lesson opened without a step resumes at its first step not yet done or skipped (from the
  learner's events), a finished lesson at its last step; an explicit `?segment=` is always honoured.
- **Not changed**: the existing protections against losing work stay as they are (session answers, code drafts and
  workspaces already persist as they are typed); no confirm-on-leave prompt was added.
- **Verification**: `tests/integration/focus.test.tsx` (resume, Exit and Back to Today, a session left unsubmitted,
  the focus layout only on its pages) and an axe test of the focus layout in both themes.

### 9.5 P8.2.5 as built

- **My Progress** (`progressCounts`, `src/domain/guided/progress.ts`; `ProgressCounts` on `/progress`): eight counts,
  each with one sentence and a link to its detail view, above the existing "Detailed views". Every count comes from
  an existing calculation: lesson events (as the coach context counts them), `conceptState` (shown on your own =
  demonstrated, retained or due a review; retained; not yet assessed), `confidentMistakesByItem` (confirmed
  misconceptions not resolved since), distinct exercise, design and incident attempts and self-reported projects,
  `summarize().selfAssessedAttempts`, and due reviews as the Practise hub counts them. No percentage, no readiness
  figure; studying is labelled effort.
- **Discovery** on the existing `/search` and its one index (`src/app/search.ts`): new facets `concepts`,
  `technologies` and `minutes` from declared content; filters Concept, Language or tool, Time (up to 10/20/30/60
  minutes, only content with an estimate) and What for; "Group by what it is for" (Understand, Practise, Assess,
  Troubleshoot, Design, Build, Pages). Filters alone now list what they select, so a concept or intent can be browsed
  without typing. The command palette is unchanged (no filters: pages only). The Learn hub links "Find a topic".
  Test Out, the diagnostic and mock interviews stay actions on their pages, so Assess lists those pages.
- **Verification**: `tests/unit/discovery.test.ts`, `tests/integration/discovery.test.tsx`, and the search page in
  the guided axe test.

### 9.6 P8.2.6 as built

- **Copy for my Coach** (`src/ui/CopyForCoach.tsx`, requests in `src/domain/guided/handoff.ts`): a button opens a
  preview of the request; Copy puts it on the clipboard and says "Copied. Paste it into Claude; nothing has been sent"
  (the chosen client's name, else "your AI assistant"). If copying is blocked, the text stays selectable. No provider
  deep links, no network request.
- **Where**: the Home's AI Coach card ("what should I study next?", with the plan's minutes and goal; shown only to a
  learner who chose a client, as before), the concept page ("explain this concept": title, id, summary, objectives),
  wrong-answer feedback ("help me understand this mistake": the prompt and the explanation already on screen), the
  question page ("practise this as an interview question": the prompt only, no options, explanation or model answer)
  and My Progress ("review my week": the eight counts, labelled as counts over the whole record).
- Every request carries the Academy id and its link (built from this site's own address), and asks the assistant
  to use only links from the message or the connector.
- `COACHING_PROTOCOL.md`: Today is on the Home page, and places are named by the menu (Home, Learn, Practise, Assess,
  My Progress, AI Coach). The evidence and spoiler rules, and the connector's guide, are unchanged. A Project that
  already has the earlier text keeps working; pasting the new text is optional.
- **Verification**: `tests/unit/handoff.test.ts` (no answer in an interview request for 200 questions; links only
  as given; counts never as a percentage) and `tests/integration/copyForCoach.test.tsx` (preview, copy, "copied" not
  "sent", no fetch).

### 9.7 P8.2.7 as built

- **Acceptance journeys**: `tests/e2e/journeys.spec.ts`. A–I, K, M, N and O pass locally. J (the Coach card with
  sync and sharing on) and L (second device) need the local Supabase stack and are not part of this spec.
- **Performance**: `measure-startup.ts` gains `first-activity` and `first-activity-slow-mobile`. The bounded
  improvement from section 8 (start the full content as soon as the Home shows Continue) was measured and not kept.
  It gave no total gain, and the Continue button became usable 0.8 s later on a slow phone.
- **Screenshots**: `docs/part8-2/after/` (51 images).
- **Documentation**: `docs/GUIDED_LEARNING_ARCHITECTURE.md`, `docs/PART8_2_REPORT.md`, README, HOW_TO_USE, ROADMAP
  and BACKLOG.
- **Fixes**:
  - "Study why" no longer repeats a link when two concepts are explained in the same place.
  - The Focus button looks pressed when it is on.
- `v3.5.0` was proposed in the report and, after the owner's approval, released on 2026-12-13.

## 10. Owner decisions before P8.2.1

1. **Default for existing devices:** keep the full menu until the learner opts in (proposed), or switch to Guided
   with a "Back to the full menu" notice.
2. **Nav labels:** Home, Learn, Practise, Assess, My Progress, AI Coach (proposed), or other wording.
3. **Continue precedence:** unfinished work from the last 7 days before Today's next activity (proposed), or Today
   first.
4. **Order with releases:** release `v3.4.0` first (as the specification says), or continue Part 8.2 on `main` and
   release both together later.
5. **Feedback:** no in-app feedback mechanism (proposed; the owner reports friction directly, and nothing about the
   learner is collected), or a local-only notes box.

### Owner's answers (2026-12-13)

1. Existing devices keep the full menu; Guided is offered ("Try guided"). New devices start in Guided.
2. Labels: Home, Learn, Practise, Assess, My Progress, AI Coach.
3. Continue: unfinished work from the last 7 days first, then Today's next activity.
4. Release `v3.4.0` first: the remaining Part 8.1 checks and the release come before P8.2.1.
5. Not asked; the proposal stands (no in-app feedback mechanism) unless the owner says otherwise.

## 11. Out of scope

Part 8.3, 7A and 7C; new question banks or projects; new mastery or scoring algorithms; a second planner;
write-capable MCP tools; embedded AI chat; paid APIs; new cloud infrastructure; database migrations; unrelated
backlog items (for example neutral incident ids, the global MCP rate limit, per-module loading).
