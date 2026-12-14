# Part 8.3 plan — AI-assisted Study Plans and Adaptive Learning Coordination

The owner's external AI Coach (a Claude Project with the read-only Academy connector) proposes a study plan for
up to fourteen days. The learner imports it, the Academy validates and explains it, and the learner adopts it
explicitly. From then on the existing Today planner takes bounded candidates from the plan. It never gives up its
own priorities, and it never records evidence the learner did not produce.

> The AI proposes. The learner approves. The Academy validates, schedules and records learning evidence.

**Status (2026-12-14).** Built in P8.3.0–P8.3.7; the results are in [PART8_3_REPORT.md](PART8_3_REPORT.md). Released in
`v3.6.0` on 2026-12-14, after the owner's approval.

The design documents are:

- [AI_STUDY_PLAN_CONTRACT.md](AI_STUDY_PLAN_CONTRACT.md), the proposal format;
- [AI_STUDY_PLAN_ARCHITECTURE.md](AI_STUDY_PLAN_ARCHITECTURE.md), the layers, persistence and planner rules.

## 1. Starting point

- **Baseline.** `4c4f584` (Part 8.2). `v3.5.0` was tagged on the release commit `c29756d`, after the owner
  approved it on 2026-12-13.
- **Release checks run after the tag.** The Part 8.3 brief asked for some checks to run before tagging. The owner
  had already approved, and the tag already existed, so P8.3.0 ran these checks after the fact:
  - Journey J: the guided Home with sign-in, sync and sharing on;
  - Journey L: a second device;
  - navigation preferences against shared settings;
  - data compatibility;
  - the full stable suite and the six project suites.

  The tag was not moved, and history was not rewritten. The results are in `PART8_2_REPORT.md`, section "After
  the release". If a check had failed, the fix would have shipped as a proposed `v3.5.1`.

- **Part 8.1 checks still pending.** Production checks B, G and 8e, and the fresh-browser check, remain the
  owner's to run. No production OAuth setting changes for them.

## 2. Owner decisions (2026-12-13, during planning)

| #   | Decision                                                                                                                                                                                                                                                                                             | Consequence                                                                                                                                                                                                                                                                                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Persistence: `DATA_VERSION` 6.** The adopted plan is one bounded, optional, shared setting, `settings.studyPlan`. The migration from 5 changes no data. This is the §18 approval gate, approved                                                                                                    | The plan follows the learner across devices. A build that knows only version 5 stops syncing with its existing "newer version" message instead of deleting the field. The server already accepts version 6, so no database migration is needed. Rolling back means a fix forward, never v3.5.0 again |
| 2   | **Coach scope stays within the current contract.** No change to the production MCP function and no change to the coach-context schema. The adopted plan reaches the coach only through existing text fields of today's plan. The `get_coaching_guide` text is prepared as a change set, not deployed | The deployed connector keeps working unchanged. Claude learns the contract from the Project instructions (`COACHING_PROTOCOL.md`) and from the Academy's "Ask my coach for a plan" prompt                                                                                                            |

## 3. What is reused

These parts are read in the code, not taken from the documents.

- **The planner.** `planForDay` and `buildDailyPlan` (`src/domain/plan/daily.ts`), with their tiers, packing,
  keys (`targetKey`), status (`activityStatus`) and progress (`planProgress`). The plan actions stay the four
  existing events: skipped, replaced, postponed and completed. Postponed work is carried for 14 days.
- **Evidence.** `derive`, `conceptState`, `conceptActions` and `progressCounts`. A study plan adds no evidence
  rule.
- **Resource identity.**
  - Refs: `RESOURCE_DESCRIPTORS`, `resourceRoute`, `resourceManifest`, and the catalogue's `REF_PATTERN` and
    `parseRef` (the same ids the connector's `search_curriculum` returns).
  - Lookups: the `MetaIndex` maps, the same way the coach context resolves links.
- **Coach.**
  - The coach context's `recommendations.today`, which is built by the same `planForDay` call.
  - `PlanActivityOut.kind` is a free string of at most 40 characters, and the deployed function accepts it.
  - `CopyForCoach` and the `handoff.ts` builders.
  - `siteCurriculumVersion()`.
- **Persistence and sync.**
  - `SettingsSchema`, `migrateSnapshot`, the export golden files v1–v5, `SHARED_SETTINGS`, and the three-way
    settings merge with its `settings:shared` conflict.
  - The `newer-data` refusal, and the server's `data_version_downgrade`.
- **UI.**
  - The file-import pattern from Settings.
  - `RichText` is not used for AI-authored text. That text is rendered as plain React text.

## 4. What is built

| Package | Content                                                                                                                                                                                                                                                  |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P8.3.0  | Part 8.2 checks after the release: Journey J (`coach.spec.ts`), Journey L (`sync.spec.ts`), the local stack, the stable suite, the six project suites; these three plan documents                                                                        |
| P8.3.1  | `src/domain/studyPlan/`: the proposal schema (`sba-study-plan-proposal` v1), size and structure checks, reference and date validation, educational warnings, the repair report, valid examples taken from real ids                                       |
| P8.3.4  | Before P8.3.2, so that nothing is stored ahead of the migration: `DATA_VERSION` 6, `settings.studyPlan`, the shared-setting merge, a golden v6 export, tests for old builds, restore, reset and conflicts                                                |
| P8.3.2  | `/study-plan`, loaded lazily: paste or upload, preview, bounded edits, repair report, explicit Adopt or Cancel; entry points in Today, the guided Home, the AI Coach page and the plan settings                                                          |
| P8.3.3  | Planner integration: plan candidates at tier 4.7, the day's share, pace notes, source labels, a `resource` target for exercises, designs, incidents and visualizers, lifecycle (pause, resume, complete, replace, remove)                                |
| P8.3.5  | `AI_STUDY_PLAN_GUIDE.md` with tested 7- and 14-day examples; a "Study-plan proposals" block in `COACHING_PROTOCOL.md`; the "Ask my coach for a plan" prompt; one note line in the coach context; `PRODUCTION_CHANGE_SET_8_3.md` (guide v4, not deployed) |
| P8.3.6  | Weekly review of the adopted plan, with Copy for my Coach; integration with the guided Home and Today                                                                                                                                                    |
| P8.3.7  | Full regression, performance (startup unchanged, the study-plan chunk lazy, validation and planner timings), study-plan journeys on desktop and at 390 px, documentation, steps for the owner's acceptance, proposed `v3.6.0`                            |

## 5. Out of scope

- Parts 7A and 7C.
- New curriculum, question banks or projects.
- A new scoring system.
- Assessments generated by AI.
- An embedded or paid AI.
- MCP tools that write.
- Automatic changes to a plan.
- Background agents.
- Calendar integration.
- Multi-tenant infrastructure.
- Cloud migrations nobody has approved.
- A general project-management tool.
- A rewrite of content loading. A bounded proposal for it is recorded instead.

## 6. Verification

The verification matrix follows the brief's scenarios A–Z.

- **Run locally, automated:**
  - unit and integration tests, deterministic through `setClock`;
  - Playwright on the production build;
  - the configured e2e, against the local Supabase stack only.
- **Run by the owner in production:**
  - X: a real proposal from Claude, adopted;
  - the cross-device check in production;
  - the Part 8.1 checks still pending.

  These are recorded as pending until the owner reports them.

- **Never run:**
  - tests against the production database;
  - a production OAuth change;
  - a function redeploy.
