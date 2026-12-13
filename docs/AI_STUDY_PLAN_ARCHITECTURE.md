# AI-assisted study plans: architecture (Part 8.3)

An external AI coach proposes a study plan. The learner adopts it. The existing daily planner then uses it as
**direction and bounded candidates**, and keeps its own priorities. The proposal format is in
[AI_STUDY_PLAN_CONTRACT.md](AI_STUDY_PLAN_CONTRACT.md).

## Principles

1. **The Academy stays the authority** for curriculum, resource ids, evidence, mastery, independence, retention,
   review scheduling, activity completion and the daily plan. A proposal is untrusted input.
2. **One planner.** `planForDay` and `buildDailyPlan` (`src/domain/plan/daily.ts`) stay the only place that
   decides what is in Today.
   - With no plan adopted, or with the plan paused, they produce the same plan as before.
   - With a plan, they add the plan's next activities at one documented tier.
3. **The four operations are kept apart, and none implies another:**
   - the learner imports a recommendation;
   - the learner authorizes an AI to read a summary;
   - the learner does an activity;
   - the Academy records evidence.
4. **No fabricated records.** Finishing a plan activity is the same act as doing that resource from anywhere
   else, so it produces the same attempts and events, and nothing more. A plan adds no evidence, no attempts and
   no event types.
5. **No automatic AI.** Nothing is sent to an AI provider. The connector stays read-only. No model API is used.

## Layers

| Layer         | Where                                  | What it does                                                                                                                              |
| ------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Contract      | `src/domain/studyPlan/schema.ts`       | The strict Zod schema `sba-study-plan-proposal` v1, its bounds and size limit                                                             |
| Validation    | `src/domain/studyPlan/validate.ts`     | A pure function of proposal, content index, snapshot, settings, `now` and versions; returns hard errors and educational warnings          |
| Normalisation | `src/domain/studyPlan/normalize.ts`    | From a valid proposal to `AdoptedStudyPlan`: planner targets, stable keys, clipped texts                                                  |
| Plan state    | `src/domain/studyPlan/progress.ts`     | Per activity: done, open or removed, from attempts and events since adoption. Pace, the day's share, the weekly review                    |
| Planner       | `src/domain/plan/daily.ts`             | The optional `studyPlan` input; candidates at tier 4.7 (section "Planner rules")                                                          |
| Persistence   | `settings.studyPlan`, `DATA_VERSION` 6 | One bounded shared setting (section "Persistence")                                                                                        |
| UI            | `src/features/studyPlan/` (lazy)       | `/study-plan`: import, preview, bounded edits, repair report, Adopt or Cancel, the active plan, the weekly review                         |
| Coach         | `src/domain/coach/context.ts`          | The same `planForDay` call with the plan, so plan activities appear in `recommendations.today` with kind `study-plan`, plus one note line |

## Planner rules

These rules are also recorded in ALGORITHMS §22. The code is `src/domain/studyPlan/progress.ts` and
`studyPlanCandidates` in `src/domain/plan/daily.ts`.

### Candidates and tiers

`planForDay` takes the adopted plan as an optional input.

- **When the plan has no effect:** with no plan, or with a paused or completed plan, and on any day outside the
  plan's dates, the plan adds no candidates. The output equals what it was before. A regression test checks this.
- **On a study day of an active plan:**
  - The candidates are the plan's open activities in `order`. An activity is open when it is neither done since
    adoption nor removed, and its prerequisites are done.
  - Their minutes are added up to the day's share, and the first open activity always counts. They join the
    candidate list at **tier 4.7**.
- **What comes before them:**
  - carried work (0);
  - repair of a confirmed misconception (1);
  - interview rehearsal on the last day (2);
  - due reviews (3);
  - the project block (3.5, or 4.5 within three days of an interview);
  - rehearsal within three days (4).
- **What comes after them:** the planner's own new material and practice (5).
- **The next open activity beyond the share** joins at **tier 5.5**, after the planner's own candidates. When
  time is left, the learner can get ahead. It is never required.
- **Interview limits.** The day before the interview, plan activities are listed only as extras, after the
  rehearsal the planner puts first. Within three days, rehearsal (4) and the project block (4.5) still come before
  plan activities. The plan's activities are otherwise not filtered by the goal's scope: the learner chose them.
  (As implemented in P8.3.3; the planning text said they would be filtered with `inGoalScope`.)

### Packing

The packing is unchanged:

- `maxActivities(budget)`;
- one activity per concept;
- an activity must fit the minutes left;
- reviews and lessons may shrink;
- up to three extras.

Within tier 4.7, required activities come before optional ones. A plan `reviews` activity adds no candidate: the
planner's own review block already has its place at tier 3.

### The day's share

The share is computed as follows:

- **Base share:** the open required minutes, divided by the study days left in the plan, today included.
- **Cap:** the share is capped at 1.25 times the plan's average required minutes per study day, and at the budget.

So a missed day is **not** piled onto tomorrow. If the plan falls behind, a note says so plainly: "The rest does
not fit the days left at a steady pace. Nothing is piled onto one day: the plan continues where you left off, and
you can shorten it on the Study plan page." Nothing is ever marked done, and the learner is never pushed to catch
up.

### Keys and status

- **Keys:** plan activities use their adopted key, which equals `targetKey` for the planner's own target kinds,
  `resource:<kind>:<id>` for exercises, designs, incidents and visualizers, and `project:<project>/<stage>` for a
  project stage. Skip, swap, postpone and mark-done are therefore the existing Today actions and
  events.
- **Done since adoption** comes from the existing records (see the target table in the contract), or from a
  `plan-activity-completed` event for the activity's key.
- **Within a day:** skip and postpone settle the activity for that day, as they always have. The activity stays
  in the plan.
- **Removing** an activity from the plan is an edit of the plan.

### Labels

- A plan activity has `kind: 'study-plan'` and `source: 'study-plan'`; the planner's own activities have no
  `source`, so their output is unchanged. Edits made before adopting are part of the adopted plan.
- The reason of a plan activity starts with "From your study plan:", its purpose, and the coach's clipped `why`.
- One note gives the day and the progress ("Study plan “‹title›”, day d of D: x of y required activities done."),
  followed by "The plan continues where you left off", the behind note, or "Everything required is done". Other
  notes name a rest day, a plan that has not started or has ended, and activities that no longer exist.

## Adaptation

Adaptation follows from the rules above:

| Event                                     | What happens                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| An activity is done early                 | It is done since adoption. The next open activity becomes a candidate                                      |
| A misconception or prerequisite gap shows | Repair (tier 1) and prerequisite work come first. Plan activities that depend on it wait for the time left |
| Reviews become due                        | Tier 3, before the plan                                                                                    |
| A study day is missed                     | The day's share is capped. No backlog moves to tomorrow. A pace note is shown                              |
| A resource no longer exists               | The activity is shown as unavailable, with a note. It is never replaced silently                           |
| Less time today                           | A smaller budget, so fewer plan activities fit. The rest wait                                              |
| An interview approaches                   | The existing horizon rules filter new material, and rehearsal moves up                                     |
| The learner wants a change                | Skip, swap or postpone for today. Remove from the plan, pause it, or replace it with a new proposal        |

## Lifecycle

- **Draft:** the pasted or uploaded proposal, kept only in the page's memory and never stored.
- **Validated:** the preview shows its errors and warnings.
- **Adopted:** `settings.studyPlan` is written with `status: 'active'`, and only on the learner's Adopt.
- **Paused** and **resumed:** the planner ignores a paused plan.
- **Completed:** the learner closes the plan. When every required activity is done, or the plan's last day has
  passed, Today and the plan page say so; the plan is never closed for the learner.
- **Replaced:** a newly adopted plan takes its place, and a one-line summary of the old one is kept as `previous`,
  so there are never unbounded copies.
- **Removed:** the key is cleared after the learner confirms. The records stay as they are.

There is at most one adopted plan at a time.

## Persistence

The owner approved this on 2026-12-13 (`PART8_3_PLAN.md` §2).

**Why a data version.**

- Every persisted schema strips keys it does not know: import, cloud read, and the sync base.
- An app version that predates `studyPlan` would therefore pull a snapshot that has a plan, drop the plan, and
  push the snapshot back, deleting the plan on every device without a conflict.
- With `DATA_VERSION` 6, that older version stops instead. It refuses the newer cloud copy (`newer-data`), and
  the server refuses its push (`data_version_downgrade`). The learner sees the existing "newer version" message
  until that device updates.
- The migration from 5 changes no data, following the 2→3 and 3→4 precedent.

| Topic           | Behaviour                                                                                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage         | `settings.studyPlan` (optional): the normalised plan, `status`, `adoptedAt`, `pausedAt`, and the one-line `previous` summary. Capped at 32 KiB, against the cloud envelope's 5 MiB                                                                      |
| Activity status | Not stored in the plan. It comes from attempts and events, which sync by id union. A plan therefore needs no new event type                                                                                                                             |
| Export          | The full progress export contains it, with `dataVersion` 6. A v5 app refuses a v6 file ("made by a newer version")                                                                                                                                      |
| Import          | Replace takes the file's plan. Merge keeps the current settings, as it always has. A v5 file imports into v6 unchanged                                                                                                                                  |
| Cross-device    | It is a shared setting: one atomic key in the three-way settings merge. Adopting, pausing, editing or removing on one device reaches the others at the next sync                                                                                        |
| Conflict        | Different plan edits on two devices since the last sync give the existing `settings:shared` conflict. The learner keeps one version. Activity progress never conflicts, because it comes from events                                                    |
| Deletion        | Remove clears the key, `previous` included. A cloud reset or deletion removes it with the rest of the cloud data. A local reset clears the settings                                                                                                     |
| Backup          | Cloud backups copy the envelope, so they include the plan. A restore takes the shared settings of the backup                                                                                                                                            |
| Old clients     | v3.5.0 and earlier stop syncing with the existing "newer version" message until they update. They lose nothing                                                                                                                                          |
| Migration       | `MIGRATIONS[5]` is the identity. The tests use golden v1–v6 exports, the IndexedDB upgrades, and the older-app refusal. All data is synthetic, and production records are never used                                                                    |
| Rollback        | Fix forward only. A v6 cloud row cannot be read by v3.5.0, so a rollback is a new build that reads version 6, never the old site                                                                                                                        |
| Coach sharing   | The coach context keeps schema v1. Plan activities are visible in `recommendations.today` as kind `study-plan`, with a one-line note: title, day of the plan, required done. No new field reaches the connector, and the deployed function is unchanged |

The draft proposal is never stored: not in IndexedDB, not in `localStorage`, and not in the cloud.

## Coach visibility

What the coach can see, through the existing connector and the existing export:

- the day's plan activities that come from the plan, with their titles, the coach's clipped `why`, and their
  links;
- one note: "Study plan “‹title›”, day d of D: x of y required activities done." and the pace sentence. A paused
  plan adds nothing, so the coach sees no plan while it is paused.

What it cannot see:

- the plan's objective beyond the title;
- the rationale and assumptions;
- the full activity list;
- anything about removed activities.

A versioned extension of the coach context, such as a `studyPlan` section, would need a new contract version
and a function redeploy. It is listed as a proposal in `PRODUCTION_CHANGE_SET_8_3.md` for the owner's approval.

## Security and privacy

- **Bounded input:** at most 64 KiB, checked before parsing; strict objects; bounded arrays and strings.
- **No evaluation:** proposal text is never executed or rendered as HTML or Markdown. It is shown as plain React
  text, so React escapes it.
- **No navigation from the proposal:** no URL from a proposal is followed or stored. Routes come from the
  Academy's own `resourceRoute`.
- **Separate importers:**
  - the progress importer refuses proposals by name;
  - the proposal importer refuses progress backups and coach contexts by name;
  - a backup restore never runs the proposal importer.
- **Nothing sent:** the repair report and the weekly review are copied by the learner, never sent.
- **Unchanged:** OAuth, RLS, the RPC guards, the connector's read-only tools and the Code Lab isolation.
