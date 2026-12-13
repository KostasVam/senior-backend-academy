# Part 8.2 report — Guided Learning Experience

Part 8.2 adds a guided way through the Academy without removing anything. It has seven parts:

1. a short guided menu beside the full menu;
2. a Home that says what to continue;
3. an optional getting-started guide;
4. continuity after every activity;
5. focused study;
6. plain progress counts and discovery by intent;
7. a copyable handoff to the learner's own AI coach.

The plan and the owner's decisions are in `docs/PART8_2_PLAN.md`. The architecture is in
`docs/GUIDED_LEARNING_ARCHITECTURE.md`.

Every finding and check here is by a model or an automated test, not a study with learners. The owner's own use of
the guided menu is the check that is still open (section 7).

## Summary

- **Guided menu and Home** (P8.2.1). The guided menu has six hubs: Home, Learn, Practise, Assess, My Progress and
  AI Coach. The Home's Continue shows unfinished work first, otherwise the next activity in today's plan. A device
  that used the Academy before keeps the full menu, with the guided menu offered once.
- **Getting-started guide** (P8.2.2). Four optional steps for a new profile. It writes a plan once and never
  overwrites one.
- **Continuity** (P8.2.3):
  - the end of a lesson offers next steps;
  - a wrong answer links to where its concepts are explained;
  - a Code Lab exercise offers related exercises;
  - a visualizer starts all its check questions in one session;
  - Back to Today follows an activity started from the plan;
  - each concept page shows its learning journey.
- **Focused study** (P8.2.4):
  - a study bar with Exit (which submits nothing), Back to Today and Focus;
  - a focus layout without the sidebar;
  - lessons resume at the first step not yet done.
- **My Progress and discovery** (P8.2.5):
  - My Progress shows eight counts, each from an existing calculation, with no percentage;
  - search gains concept, language, time and intent filters on the one existing index, and can group results by
    intent.
- **Copy for my Coach** (P8.2.6). There are five requests. For each, the learner sees a preview, then copies it and
  pastes it themselves. Nothing is sent, and no request carries an answer the learner has not reached.
- **No data change.** `DATA_VERSION` stays 5. There is no new event type and no change to export, sync or MCP.
  The device-only preferences live in `localStorage`.

## Commits

| Package | Commit                | CI                                                                                                                                                                                            |
| ------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P8.2.0  | `c4f5f7c`             | cancelled by the next push (`0ccd285`, green)                                                                                                                                                 |
| P8.2.1  | `9925c74`             | green, deployed                                                                                                                                                                               |
| P8.2.2  | `a60448a`             | green, deployed                                                                                                                                                                               |
| P8.2.3  | `2d6b5b3`             | green, deployed                                                                                                                                                                               |
| P8.2.4  | `6daf288`             | green, deployed                                                                                                                                                                               |
| P8.2.5  | `8858a7f`             | green, deployed                                                                                                                                                                               |
| P8.2.6  | `2604c90`             | check and projects green. The cloud job's runner stayed in "Set up job" until its 25-minute limit and was cancelled, so the deploy was skipped. The P8.2.7 push runs the whole pipeline again |
| P8.2.7  | this package's commit | see its CI run                                                                                                                                                                                |

## What was built

Section 9 of the plan has the detail of each package as built (9.1 to 9.6). In brief:

- **P8.2.1.**
  - `GUIDED_NAV`, `hubFor` and the guided Shell.
  - The Home: Continue, Today grouped by kind, goal and time, the Coach card, and Details.
  - The Learn, Practise, Assess and My Progress hubs.
  - `/home` and `/dashboard` reach the Home and the Dashboard directly.
  - The incident link on the Dashboard is fixed, and "g" then "g" now works.
- **P8.2.2.** `/get-started`, offered only by `isNewProfile` and only until it is closed.
  "Revisit fundamentals first" sets `foundations: 'include'`. The guide never sets a target role.
- **P8.2.3.**
  - `next.ts`: next steps after a lesson, a mistake or an exercise.
  - `journey.ts`: a concept's steps with their status.
  - `withFromToday`, followed through sessions, reports and lesson steps.
- **P8.2.4.**
  - `StudyBar` and `StudyControls`.
  - The focus branch in `Shell`, with `sba-focus`.
  - Lesson resume from events.
- **P8.2.5.**
  - `progressCounts` on `/progress`.
  - The search facets `concepts`, `technologies` and `minutes`, and the intent grouping.
  - "Find a topic" on the Learn hub.
- **P8.2.6.**
  - `handoff.ts` and `CopyForCoach`, in five places.
  - `COACHING_PROTOCOL.md` names the menu entries.
- **P8.2.7.**
  - The acceptance journeys as e2e tests.
  - A performance scenario for "launch to first useful activity", with one bounded improvement measured and not
    kept.
  - Before and after screenshots, and the documentation.
  - One fix: "Study why" listed the same lesson twice when two of a question's concepts are explained in the same
    place (for example `collections-map-007`). It now shows one link named after both concepts, and a test checks
    that no list of next steps repeats a link.

## Acceptance journeys (`tests/e2e/journeys.spec.ts`)

The journeys ran locally on the production build, in Edge, with no cloud configured.

| #   | Journey                                                        | How it is checked                                                                                                                                                                                                       | Result            |
| --- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| A   | New learner starts a suitable activity                         | Guided Home → Set up your plan → guide → Start; the activity opens with `from=today`; the plan is saved and has no target role                                                                                          | Pass              |
| B   | Experienced engineer revisits fundamentals, identity unchanged | The guide with "Revisit fundamentals first" sets `foundations: 'include'` and no target role; Learn → Foundations                                                                                                       | Pass              |
| C   | Returning learner resumes                                      | A lesson step done → Home → Resume opens the lesson at the next step                                                                                                                                                    | Pass              |
| D   | Repairs a confident misconception                              | Wrong while sure on `collections-map-007` → Study why → the worked example; Practise → weak spots → a session                                                                                                           | Pass              |
| E   | Theory to application                                          | Last lesson step done → End of the lesson → the next step opens; Back to Today offered                                                                                                                                  | Pass              |
| F   | Independent assessment                                         | Assess → Test Out → a concept → session → report                                                                                                                                                                        | Pass              |
| G   | Delayed review                                                 | The v5 fixture's answers are due; Practise shows "reviews due now" → weakness trainer → session                                                                                                                         | Pass              |
| H   | From a connector link back to the plan                         | Links of the shapes `resourceRoute` gives open; a lesson opened from a link offers Exit (to the lesson list) and Back to Today only with `from=today`                                                                   | Pass              |
| I   | Without signing in                                             | Choosing Claude on the Coach page → the Home's Coach card says sync is "not available on this site", never "connected"                                                                                                  | Pass              |
| J   | With sync and sharing on                                       | Not checked end to end. `tests/integration/guidedNav.test.tsx` checks only that the card never says "connected", without sync. The sync, consent and coach e2e run in the CI cloud job, but none of them opens the Home | Not run in P8.2.7 |
| K   | Guided ↔ Explore                                               | Explore everything and Guided menu, both ways, staying on `/lessons`                                                                                                                                                    | Pass              |
| L   | Second device                                                  | The existing `sync.spec.ts`, which runs in the CI cloud job; unchanged by Part 8.2                                                                                                                                      | Not run in P8.2.7 |
| M   | Offline                                                        | Service worker installed → offline → the Home and Learn open                                                                                                                                                            | Pass              |
| N   | Mobile                                                         | A, C and D at 390 × 844 with touch                                                                                                                                                                                      | Pass              |
| O   | Existing learner upgrades                                      | A v5 export with a plan → the full menu with the guided menu offered; the plan intact; Try the guided menu → Home, not the guide                                                                                        | Pass              |

## Verification

- **`npm run check`** passes on each package; on this package it ran 1,980 tests. It covers the type check, oxlint
  with warnings denied, the unit and integration tests, content validation, the npm audit, the MCP shared-bundle
  check and the build.
- **e2e on this package's build:** the accessibility, smoke and journey specs ran in one Chromium (Edge) run with 49
  tests, all passing.
- **Accessibility.** `tests/e2e/accessibility.spec.ts` runs axe-core with WCAG 2.2 A and AA rules. It passes on
  every existing route and on the guided routes, including `/search` grouped by intent, and on the focus layout.
  Both themes pass. This is automated only: no screen-reader pass was made (BACKLOG).
- **Smoke e2e.** `tests/e2e/smoke.spec.ts` passes after each package (28 tests).
- **Journeys.** `tests/e2e/journeys.spec.ts`: 15 tests, all passing locally.
  - On the first run, five of them failed. The causes were in the tests: a label, a visually hidden radio, a
    skipped step that drops its choice, and an import file without a complete plan. They were fixed in the tests,
    and no assertion was weakened.
- **Not run in Part 8.2:**
  - the local Supabase stack;
  - pgTAP;
  - `test:cloud`;
  - the Firefox isolation run.

  Part 8.2 changes nothing in the cloud, authorization or Code Lab code. The CI cloud job runs the sync, consent
  and coach specs on every push.

## Performance

The method is unchanged: `npm run perf:startup`, Edge 159, the local production build, 5 runs, medians. Raw results
are in these files:

- `docs/perf/part8_2-before-local.json` (`a1d1267`);
- `docs/perf/part8_2-after-local.json` and `docs/perf/part8_2-after-local.md` (P8.2.6 plus this package).

| Metric                                         | Before (`a1d1267`) | After     | Change                   |
| ---------------------------------------------- | ------------------ | --------- | ------------------------ |
| Dashboard usable, cold, with history (desktop) | 664 ms             | 670 ms    | +6 ms (within the range) |
| Dashboard usable, slow mobile                  | 6,673 ms           | 6,773 ms  | +100 ms (1.5 %)          |
| JS compressed before usable                    | 599 KiB            | 603 KiB   | +4 KiB                   |
| Then open a question, slow mobile              | 17,264 ms          | 17,307 ms | +43 ms (0.2 %)           |
| Then open a lesson, slow mobile                | 546 ms             | 536 ms    | −10 ms                   |
| Cold load straight into a question (desktop)   | 975 ms             | 1,057 ms  | +82 ms                   |

The P8.2.7 scenario "launch to first useful activity" starts from the guided Home of a learner with a plan and
history, and opens Continue's activity:

| Metric                                 | Desktop          | Slow mobile (4× CPU, 1.6 Mbit/s, 150 ms) |
| -------------------------------------- | ---------------- | ---------------------------------------- |
| Home Continue button usable            | 671 ms (660–685) | 6,923 ms (6,871–6,964)                   |
| Then its activity usable (after click) | 459 ms (430–520) | 19,239 ms (19,136–19,261)                |
| Launch to first useful activity        | 1,137 ms         | 26,132 ms                                |

Reading the numbers:

- **Continue is fast.** It shows as soon as the Home does, because it needs only content meta.
- **Activities that need item bodies are slow on a slow phone.** A review session started from Continue waits about
  19 s for the whole content on such a phone. That is the known per-module loading problem (BACKLOG). It is not
  new in Part 8.2.
- **The bounded improvement was measured and not kept.** It started the full-content download as soon as the Home
  showed Continue, instead of at the next idle moment.
  - The total time did not change: 26,072 ms with the improvement against 26,078 ms without it.
  - The Continue button became usable 0.8 s later (7,678 ms against 6,877 ms), because the download competed with
    the Home.
  - Both runs are kept: `docs/perf/part8_2-first-activity-no-prefetch.json` and `-prefetch.json`.

## Screenshots

- `docs/part8-2/before/`: 27 images of `a1d1267`.
- `docs/part8-2/after/`: 51 images of this build, desktop 1440 × 1000 and mobile 390 × 844, for an empty profile
  and the synthetic v5 learner. They include:
  - the baseline pages with the full menu, as an existing device keeps it;
  - the guided Home, hubs and My Progress;
  - the getting-started guide;
  - a concept journey;
  - search grouped by intent;
  - a lesson from Today, the end of a lesson and the focus layout;
  - the guided menu open on a phone.

No production data was used.

## Preservation (plan, section 6)

Unchanged:

- attempts, events, mastery, retention and concept states;
- sessions, workspaces, bookmarks and the Story Bank;
- every existing URL and id;
- export and import;
- sync and its format;
- the MCP tools and guide;
- sharing, authorization and Code Lab isolation.

The only learner setting written is `settings.plan`, by the guide, once, for a profile without a plan. Existing
learners are never sent through the guide, and their plans are never overwritten (journey O).

## Limitations

- **The guided menu is not yet the default for new devices.** That waits for the owner's own use of it, as decided
  (plan, section 10, decision 5).
- **Next steps are only as good as the declared relations.** Where the content declares none, the page says so.
  Many lessons therefore end with a next lesson but no application.
- **Practice steps answered in another player.** A lesson's practice step answered in another player (an exercise,
  design or incident) returns to the same lesson step, not the next one (BACKLOG).
- **The Assess intent in search lists the Assess pages only.** Test Out, the diagnostic and mock interviews are
  actions on those pages, not search entries.
- **The "review my week" request uses whole-record counts.** It says so in its text; there is no weekly breakdown.
- **Not a study with learners.** The journeys show that the flows work, not that they help people learn.

## Not done

- The owner's use of the guided menu on their own data.
- Journey J and Journey L were not run before the tag. They were added and run after the release; see "After the
  release" below.
- B, G, 8e and the fresh-browser check from Part 8.1, which are still owner-operated.

## Release: `v3.5.0`

The owner approved the release on 2026-12-13. **"v3.5.0 — Guided learning"** is the annotated tag on the release
commit `c29756d`, whose CI passed in every job, including deploy. The GitHub release notes are the Summary above,
plus these lines:

- New pages: `/home`, `/learn`, `/practise`, `/assess`, `/progress` and `/get-started`.
- Existing devices keep the full menu, and the guided menu is offered once.
- No data, sync or MCP change: `DATA_VERSION` 5.
- Known limits: a review started from Continue on a slow phone waits for the whole content, and the
  practice-step return described in Limitations.

The steps were the same as for `v3.4.0`: the version bump in `package.json`, `package-lock.json` and
`src/app/version.ts`, CI green, the annotated tag, then the GitHub release.

## After the release (P8.3.0, 2026-12-13)

The Part 8.3 brief asked for these checks before the `v3.5.0` tag. The owner had already approved the release, and
the tag existed, so they ran afterwards. The tag was not moved. No check found a defect, so no `v3.5.1` is needed.

**Journey J** is a new test in `tests/e2e/coach.spec.ts`. On the local Supabase stack, it signs in, turns sync on,
chooses Claude and turns sharing on. It then checks the guided Home:

- Continue is shown;
- the Coach card reads "Cloud sync: on" and "Sharing with the connector: on (this device)";
- the page never says "connected";
- axe finds no WCAG A or AA violation.

The pulled cloud envelope holds shared settings and device-setting defaults only, and neither it nor the shared
coach context contains the menu or focus choice. The device keeps its own choice after the sync. Result: pass.

**Journey L** is a new test in `tests/e2e/sync.spec.ts`, using the existing two-device harness. A plan set on
device A (45 minutes) reaches device B. B's `sba-nav-mode` and `sba-focus` stay unset, while A keeps "guided".
Result: pass.

**Data compatibility.** The golden exports v1–v5 and the IndexedDB upgrades pass in `npm run check`.

| Check                                                                                                 | Result                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npx supabase test db` (local stack, scratch `--workdir`)                                             | 3 files, 206 tests, pass                                                                                               |
| `npm run test:cloud` (local stack)                                                                    | 6 files, 63 passed, 1 skipped                                                                                          |
| Configured e2e: security, isolation (Chromium and Firefox), sync, consent, coach (local build)        | 38 passed, 1 skipped (the test for a build without cloud)                                                              |
| `npx playwright test` (default build)                                                                 | 120 passed, 12 skipped (the tests that need a local stack, which ran in the configured run)                            |
| `content:exercises`, `content:snippets -- --no-skip`, `content:report -- --check`, `content:projects` | 42 exercises, 83 snippets, 0 failures; README up to date; 6 projects, 0 problems                                       |
| `audit:competencies -- --check`                                                                       | 0 errors                                                                                                               |
| Six project artifact suites (CI on the `v3.5.0` tag, run 49161113470)                                 | All six built and tested, starter and reference. The `projects` job took 39.5 minutes of its 45-minute limit (BACKLOG) |

Part 8.1 acceptance checks B (the consent page content) and G (revocation), the delayed mobile sync check (8e) and
the fresh-browser check are still the owner's to run. They are not reported as passed. No production OAuth setting
was changed for them.
