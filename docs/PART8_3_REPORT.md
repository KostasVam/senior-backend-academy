# Part 8.3 report — AI-assisted Study Plans

Date: 2026-12-14. Plan: [PART8_3_PLAN.md](PART8_3_PLAN.md). Contract: [AI_STUDY_PLAN_CONTRACT.md](AI_STUDY_PLAN_CONTRACT.md).
Architecture: [AI_STUDY_PLAN_ARCHITECTURE.md](AI_STUDY_PLAN_ARCHITECTURE.md). Guide for coaches:
[AI_STUDY_PLAN_GUIDE.md](AI_STUDY_PLAN_GUIDE.md).

> The AI proposes. The learner approves. The Academy validates, schedules and records learning evidence.

## 1. Summary

A learner can now ask their own AI coach for a 7- or 14-day study plan, paste its JSON into the Academy's **Study
plan** page, and see it checked against the Academy's content and their own records. They see what Today would look
like with and without it, adjust it, and adopt it, or cancel and nothing is written. Once a plan is adopted, Today
takes a bounded share of it on each study day, after repair, due reviews, moved work, interview rehearsal and the
project block. A missed day is never piled onto the next. The plan page shows where the plan stands from the
learner's own records, and offers a review to copy to the coach, pause, close, remove and replace.

Nothing is sent to an AI service, nothing is fabricated, and no evidence comes from a plan. The adopted plan is a
shared setting at `DATA_VERSION` 6, so it follows the learner across devices. The deployed connector and the
production database needed no change.

## 2. Owner decisions (2026-12-13)

| Decision    | Choice                                                                                                                                                                                                    |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Persistence | `DATA_VERSION` 6. The adopted plan is a bounded optional shared setting (`settings.studyPlan`), reached through an identity migration. No database migration. Rollback is a forward fix only              |
| Coach scope | Within the current contract. The coach sees plan activities in `recommendations.today` (kind `study-plan`) and one note. No function or schema change; coaching guide version 4 is prepared, not deployed |

## 3. Packages

| Package | What                                                                                      | Commit    |
| ------- | ----------------------------------------------------------------------------------------- | --------- |
| P8.3.0  | Part 8.2 checks after the release (Journeys J and L), baseline, plan and design documents | `765dbf9` |
| P8.3.1  | Proposal contract, validation, educational warnings, repair report, examples              | `0453a3f` |
| P8.3.4  | Data version 6 for the adopted plan (pulled forward so that nothing persists before it)   | `d2f286f` |
| P8.3.3  | The adopted plan in the daily plan; resource targets; lifecycle in the domain             | `d3bb913` |
| P8.3.2  | The Study plan page: import, check, adjust, adopt; entry points                           | `fbed955` |
| P8.3.5  | The guide for coaches, the protocol block, the production change set, scenario T          | `4fce73f` |
| P8.3.6  | The plan review with a copy for the coach; the guided Home                                | `8697c8e` |
| P8.3.7  | Review additions, §27 histories, offline test, regression, performance, documentation     | `c06e266` |

The order changed from the brief's: persistence came before the page, so that no code could write a plan before the
data version existed, and the planner came before the page, so that the preview could show the real effect on Today.

## 4. The learner's workflow

1. **Ask.** On the Study plan page (from Today, the guided Home's goal card or the AI Coach page), choose 7 or 14
   days and copy the request. It holds the learner's minutes, study days, goal, interview date and their own words,
   plus the compact contract, and it tells the coach to use ids from `search_curriculum` or `get_resource` only.
2. **Paste or open a file** of at most 64 KiB; the size is checked before the file is read. Choose **Check
   proposal**.
3. **Preview.** The preview shows:
   - the dates, study days and activities, with the Academy's own titles and estimates;
   - errors, which block adoption;
   - educational warnings, which inform without blocking. Missing evidence is "not yet shown", never "weak";
   - the coach's reasoning, as plain text marked as not checked by the Academy;
   - "Effect on Today" on the plan's first study day, with and without the plan.
4. **Adjust.** The edits are bounded and each is checked again:
   - the start date;
   - the minutes per day;
   - fewer study days;
   - which activities are required and which optional;
   - removing optional activities;
   - moving an activity within its prerequisite order.

   Changing the learner's daily time is a separate, explicit tick.

5. **Adopt or Cancel.** Adopting writes `settings.studyPlan`. If the learner has no daily plan yet, adopting also
   sets one up with the plan's minutes, and says so first. Cancelling writes nothing.
6. **Repair.** When there are errors, a short repair report can be copied back to the coach.
7. **Use.** On study days Today shows plan activities, labelled "From your study plan", with a note giving the day
   and the progress. The usual Start, Mark done, Swap, Later and Skip apply. Visualizers and project stages can be
   marked done, because the Academy cannot see that work finish.
8. **Review.** The plan page shows:
   - required and optional activities done;
   - activities skipped or moved;
   - the answers given and the active time measured on them, next to the plan's own estimate;
   - the states of the focus concepts;
   - prerequisites with evidence against them. A prerequisite with no evidence is not listed;
   - confident mistakes not yet put right.

   **Copy the review for my coach** gives the same as text.

9. **Lifecycle.** The learner can pause and resume, close, remove (after a confirmation), remove one activity, or
   import a replacement. A replaced plan is kept as a one-line summary.

## 5. Persistence, migration and rollback

- `settings.studyPlan` is bounded to 60 activities and 32 KiB. It is a shared setting, held as one atomic value in
  the three-way settings merge. Different edits on two devices become the existing shared-settings conflict.
- Activity progress is never stored in the plan. It comes from attempts and events, which sync by id union.
- `DATA_VERSION` 5 → 6 uses an identity migration. A golden v6 export and its tests cover:
  - the upgrade of v1–v5 exports, without inventing a plan or changing any record (scenario Z);
  - the export, import, envelope, merge, conflict, removal and restore of a plan;
  - the schema bounds;
  - the older-build refusal.
- **Why 6.** Every persisted schema drops unknown keys, so a v5 build would silently delete a synced plan
  everywhere. With version 6, a v5 build stops instead: it refuses the newer cloud copy (`newer-data`), and the
  server refuses its push (`data_version_downgrade`). The learner sees the existing "newer version" message until
  that device updates.
- **Production.** The database checks only that the version does not go down
  (`20261211000000_progress_sync.sql`), so no migration is needed. No migration, function or content file changed
  since `v3.5.0`.
- **Rollback.** Fix forward only. Once a device has synced version 6, `v3.5.0` cannot read the cloud copy, so a
  rollback must be a new build that reads version 6. A learner who never adopts a plan still moves to version 6 on
  their first sync with the new site, so every device of that learner needs the new site.

## 6. Data-sharing boundaries

These are four separate operations:

| Operation                               | Who         | What changes                                                                                         |
| --------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| Importing and adopting a recommendation | The learner | `settings.studyPlan`, and optionally the daily time. No attempt, event or mastery                    |
| Letting an AI read a summary            | The learner | The coach context as before (Part 8.1), now with plan activities in Today's plan and one note        |
| Completing an activity                  | The learner | The same records as the activity anywhere else (an answer, a lesson completion, a marked-done event) |
| Recording learning evidence             | The Academy | Only from the learner's own answers, by the existing rules                                           |

The coach's rationale, assumptions and review notes are shown before adoption and never stored. Proposal text is
never rendered as HTML or Markdown, and no URL from a proposal is followed. The progress importer and the plan
importer each refuse the other's files by name.

## 7. Verification scenarios (brief §26)

"Local" means automated, on synthetic data, on this machine and in CI. "Owner" means production acceptance that the
owner performs.

| #   | Scenario                                                  | How verified                                                                                                        | Result        |
| --- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------- |
| A   | A valid 7-day proposal imported and adopted               | Integration `studyPlan.test.tsx`; end-to-end `studyPlan.spec.ts` (desktop and 390 px, axe)                          | Local: passes |
| B   | A valid 14-day proposal imported and adopted              | Unit: the 14-day example validates (`studyPlan.test.ts`), adopts and plans day 1 of 14 (`studyPlanPlanner.test.ts`) | Local: passes |
| C   | Invalid schema rejected without data changes              | Unit (schema issues with paths); integration (Adopt disabled, nothing written)                                      | Local: passes |
| D   | Unknown resource rejected                                 | Unit; integration (named, repair report names it)                                                                   | Local: passes |
| E   | Stale curriculum version handled                          | Unit: `curriculum-differs` (every id checked again), `curriculum-unchecked` offline                                 | Local: passes |
| F   | Time-budget conflict explained                            | Unit: `budget-differs`, `too-full`, `many-per-day`, `reviews-room`; the preview's "Effect on Today"                 | Local: passes |
| G   | Proposal based on a stale context                         | Unit: `stale-context`, `context-behind`, `no-context`                                                               | Local: passes |
| H   | Learner cancels before adoption                           | Integration: settings and events unchanged                                                                          | Local: passes |
| I   | Learner pauses or removes an adopted plan                 | Integration (pause, resume, confirmed removal); unit (a paused plan leaves the day unchanged)                       | Local: passes |
| J   | Deterministic recommendations intact without a plan       | Unit: identical day with no, paused or closed plan over several days; all earlier planner tests unchanged           | Local: passes |
| K   | Due reviews and repair keep their priority                | Unit: repair and reviews before plan activities; §27 histories; reviews filling a short day                         | Superseded by K′ (Part 9B); see below |
| L   | An activity done through a plan gives the same evidence   | Unit: done comes only from the activity's own records or marking it done; inputs unchanged                          | Local: passes |
| M   | Attempts and mastery unchanged by import, edit or delete  | Integration: attempts and events equal before and after adopting, editing, removing                                 | Local: passes |
| N   | A missed study day                                        | Unit: the day's share stays capped; "continues where you left off"; histories with missed days                      | Local: passes |
| O   | The learner changes their available time                  | Unit: 15 and 90 minutes; the preview's minutes edit and the explicit daily-time tick                                | Local: passes |
| P   | An imminent interview                                     | Unit: the day before, plan activities are extras only, with a note; `interview-close` warning                       | Local: passes |
| Q   | A local-only learner                                      | Integration on a memory store with no cloud; the whole flow                                                         | Local: passes |
| R   | An offline learner                                        | Integration with every request failing: check and adopt work; the version check fails harmlessly                    | Local: passes |
| S   | A mobile learner                                          | End-to-end at 390 px: no horizontal scrolling, axe clean on preview and plan                                        | Local: passes |
| T   | Cross-device behaviour                                    | End-to-end on the local Supabase stack: adopted on A appears on B; a pause on B comes back to A                     | Local: passes |
| U   | Malicious or oversized proposal rejected                  | Unit: size before parsing, prototype keys, deep nesting, markup; integration: markup shown as text                  | Local: passes |
| V   | The progress importer rejects proposals                   | Unit: named message                                                                                                 | Local: passes |
| W   | The plan importer rejects progress backups                | Unit and integration: named message                                                                                 | Local: passes |
| X   | A real Claude-generated proposal validated and adopted    | Owner acceptance; steps below                                                                                       | **Pending**   |
| Y   | A new review activity changes the next recommendation     | Unit: a confident mistake puts repair first in the coach's view of the next day, with no added record               | Local: passes |
| Z   | Existing learners upgrade without loss or a surprise plan | Unit: v1–v5 golden exports upgrade unchanged, no plan appears; the planner without a plan is unchanged              | Local: passes |

**Acceptance K, superseded in Part 9B (AI-033).** The original K above ("due reviews and repair keep their
priority") is kept here as it was accepted. As implemented, it meant that every day of up to 45 minutes held reviews
only while 30 or more reviews were due, so a learner with a backlog could go weeks without new material (Part 9A
finding AI-033). Part 9B replaces it with **K′**:

- repair, moved work, the day-before-interview rehearsal and study-plan work that the plan puts first keep their
  place before the split;
- due reviews keep priority up to about 70% of the remaining time (by minutes; configurable in
  `src/domain/plan/allocation.ts`), and one piece of new material gets the rest;
- on days too short for both, new material comes every few days (a deficit rule over when it was last studied);
- the "Reviews only" mode keeps the original K behaviour exactly.

K′ is verified by `tests/unit/planAllocation.test.ts`, the rewritten AI-033 test in
`tests/unit/integrity/findings.test.ts`, and the scheduling simulator (`docs/PART9B_REPORT.md`). The §27 tests below
pass unchanged: the time kept for new material goes to ordinary new material, so a study-plan activity is still never
forced in ahead of reviews. One older planner test, "shrinks the review block to fit" (`tests/unit/plan.test.ts`), now
runs in "Reviews only" mode, where it asserts the original behaviour.

**Deterministic planning tests (§27).** `tests/unit/studyPlanPlanner.test.ts` runs ten synthetic histories:

- no evidence;
- strong evidence with overdue reviews;
- confident misconceptions;
- incomplete lessons;
- mixed independent and assisted practice;
- pending project work;
- limited time;
- interview preparation;
- missed study days;
- a plan that conflicts with required reviews.

In every history:

- the budget and the activity limit hold;
- there is at most one activity per concept;
- repair, reviews, moved work and the project block are never behind a plan activity;
- the day is the same on a second run;
- a paused plan gives exactly the day without a plan.

Date boundaries and both daylight-saving changes run in `Europe/Athens` through the existing clock.

## 8. Regression run (2026-12-14, at `8697c8e` plus the P8.3.7 changes)

| Check                                                                                                                 | Result                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run check` (types, lint, 2,083 unit and integration tests in 119 files, content, competencies, MCP drift, build) | Pass                                                                                                         |
| `supabase test db` (local stack)                                                                                      | 3 files, 206 tests, pass                                                                                     |
| `npm run test:cloud` (local stack)                                                                                    | 63 passed, 1 skipped                                                                                         |
| Configured end-to-end: security, sync (with T), consent, coach (with J), study plan                                   | 24 passed, 1 skipped, 1 failed then passed 6 of 6 when repeated                                              |
| Code Lab isolation, Chromium and Firefox                                                                              | 10 passed                                                                                                    |
| `npx playwright test` (unconfigured build, all specs)                                                                 | 120 passed, 13 skipped, 2 failed then passed on rerun; their specs then passed whole (70 of 70)              |
| `content:exercises`, `content:snippets --no-skip`, `content:report --check`, `content:projects`                       | 42 exercises, 83 snippets, report current, 6 projects and 0 problems                                         |
| `audit:competencies --check`                                                                                          | 0 errors                                                                                                     |
| Six project suites                                                                                                    | Not run locally. They run in CI on the release tag, as for `v3.5.0`; `projects/` is unchanged since `v3.5.0` |

**Skipped tests.**

- **Cloud: 1.** The MCP "503 when not configured" check is skipped when a configured serve is already running. It
  is covered by a unit test.
- **Configured end-to-end: 1.** The test that needs an unconfigured build.
- **Unconfigured end-to-end: 13.** Tests that need the local stack: 2 coach, 3 consent and 8 sync. They ran in the
  configured run above.

**Failures that passed when repeated.** None of these tests was changed to pass, and no retry was added.

- **The 390 px study-plan journey** failed once in the parallel configured run. Its Study plan heading did not
  appear within 5 s after the click. It passed 6 of 6 when repeated alone.
  - Two changes made the test wait correctly. It now waits for the plan itself, not the "Today" heading that the
    set-up view shares. It allows 15 s for the page's first, lazy load.
  - The assertions are unchanged.
- **`smoke.spec.ts`, System Design Studio** and **`verification.spec.ts` at 320 px** failed once in the full
  unconfigured run. In both, the first h1 did not appear within 5 s.
  - Both passed on rerun, and their whole specs then passed.
  - Neither touches study plans.
  - The machine was also running the local Supabase stack at the time.

## 9. Performance

The full table is in [PERFORMANCE.md](PERFORMANCE.md), "Part 8.3".

| Measure                                    | Result                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| Compressed JavaScript before the dashboard | 631 → 634 KiB                                                             |
| Requests before the dashboard              | Unchanged                                                                 |
| Slow-mobile dashboard                      | 6.8 s → 6.7 s                                                             |
| Launch to first activity, slow mobile      | 26.1 s → 26.2 s                                                           |
| The Study plan page                        | Its own lazy chunk. An end-to-end test checks that Today does not load it |
| Checking a 60-activity proposal            | About 3 ms                                                                |
| Planning a day, with or without a plan     | About 21 ms, with 2,400 answers                                           |

The full-content bottleneck was inspected. It is 17 s to the first question on slow mobile, and 19 of the 26 s
before the first activity. A bounded design for loading only an item's own file, through a generated id-to-file map,
is in PERFORMANCE.md and BACKLOG. It is not built.

## 10. Security and privacy review

| Rule from the brief                         | How it holds                                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| No automatic external AI transmission       | No request is made. The request and the repair report are copied by the learner                    |
| No paid inference, no new credentials       | None added                                                                                         |
| No write-capable MCP tools                  | The connector is unchanged                                                                         |
| No arbitrary URL fetching                   | The only request is the existing `coach/version.json` on the same origin, and it is optional       |
| No executable content, no unrestricted HTML | Imported text is rendered as React text nodes. An integration test checks that markup stays text   |
| Bounded input                               | At most 64 KiB, checked before parsing. Strict objects and bounded fields. Unknown keys are errors |
| OAuth, RLS, RPC, Code Lab                   | Untouched. The Code Lab isolation suite passes                                                     |
| No production data in tests                 | All data is synthetic, and database and cloud tests ran on the local stack only                    |

## 11. Limitations

- **What the coach sees.** The coach sees only Today's plan activities and one note, not the whole plan or its
  progress. That would need coach context version 2 and a redeploy (BACKLOG).
- **Coaching guide.** The deployed guide, version 3, does not describe study plans. The copied request carries the
  format, and version 4 is prepared in [PRODUCTION_CHANGE_SET_8_3.md](PRODUCTION_CHANGE_SET_8_3.md).
- **Interview scope.** Plan activities are not filtered by the goal's interview scope, because the learner chose
  them. The day before an interview they become extras only.
- **Completion.** Primers, concept pages, visualizers and project stages count as done only when the learner marks
  them done.
- **Measured time.** Only active time on answers is measured. Other study is reported as not measured.
- **One plan.** There is one plan at a time. A replaced plan is kept only as one line.

## 12. Owner acceptance (pending)

**X, a real Claude proposal.**

1. On the live site, open Study plan, choose 7 days and copy the request.
2. Paste the request into the Academy Project in Claude, and check that Claude calls `get_learner_context` and
   `search_curriculum`.
3. Paste Claude's JSON into the Study plan page and choose **Check proposal**.
4. Record the errors and warnings it reports. If there are errors, copy the repair report back to Claude once.
5. Adopt the plan. Check that Today shows its activities on the next study day.
6. Ask Claude "what is today's plan?". Check that it names the plan's activities and does not claim to have
   recorded anything.

**Also pending.**

- **Production cross-device check.** Adopt a plan on one device, sync, and check that it appears on the other.
  Both devices must be on the new site, at data version 6.
- **Part 8.1 checks.** B, G and 8e, and the fresh-browser check, are still pending, unchanged (Part 8.1 closure).
- **Coaching guide version 4.** It needs separate approval to deploy.

## 13. Release: `v3.6.0`

A compatible minor release:

- new learner-facing features (study plans, the plan review);
- data version 6, with an identity migration and no data change;
- no production database or function change.

The release commit changes only `package.json`, `package-lock.json` and `src/app/version.ts`, as for `v3.5.0`.
The tag CI runs the six project suites.

**Upgrade note for the release text.** Every device that syncs with the same account needs the new site. An older
open tab or installed copy stops syncing, with the "newer version" message, until it reloads. It loses nothing.

**Released.** The owner approved the release on 2026-12-14. The release commit is `b027191`; its CI passed check,
cloud, projects and deploy. The `v3.6.0` tag's CI passed check, cloud and projects, the last including the six
project suites; deploy is skipped on tags, as before. The GitHub release is `v3.6.0 — AI-assisted study plans`. The
owner checks in section 12 remain pending.
