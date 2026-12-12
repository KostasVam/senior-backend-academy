# Leadership rehearsal: persistence bounds (P7B.2)

Date: 2026-12-12. Scope: the optional leadership rehearsal of the Incident Lab
(`src/domain/incident/leadership.ts`, `src/features/incident/LeadershipPanel.tsx`) and the seven optional
postmortem sections added in the same package.

## Where it is stored

- The leadership work is stored in the existing incident session state, under the key `leadership`
  (`SessionRecord.state.leadership`). The optional postmortem sections are stored in the existing `postmortem`
  object.
- Nothing else changes: there is no new store, no `DATA_VERSION` change, no change to the cloud envelope
  (`syncFormat` 1), and no change to the 5 MiB limit (`MAX_SNAPSHOT_BYTES` in `src/app/sync/engine.ts`).
- `SessionRecordSchema.state` is `z.record(z.string(), z.unknown())`, so the key passes through import, merge and the
  cloud snapshot without schema changes. The three-way sync merge treats `state` as one atomic value, as before.
- Sessions saved before P7B.2 have no `leadership` key. `sanitizeLeadership` reads a missing or malformed value as an
  empty state, so old, imported or foreign data never breaks the panel.
- Nothing in it reaches the attempt. `buildIncidentAttempt` (`src/domain/incident/attempt.ts`) reads only the listed
  run fields. The panel is rendered only in the debrief, after the attempt is recorded.

## Closed format

The leadership format is closed. `sanitizeLeadership` keeps only the documented fields, and drops any other key and
any update for an audience the incident does not list. A future version that adds fields must first change it to
preserve unknown keys. Otherwise an older copy of the app that reads newer data, for example through sync, will
silently remove the new fields the next time it saves the run.

## Caps

Every value goes through `capText`, the list caps and the per-run budget. This happens on every edit
(`leadershipReducer`) and on every read (`sanitizeLeadership`). The inputs also carry `maxLength`.

| Field                                                                                                    | Cap                                  |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Escalation note, impact assumptions                                                                      | 2,000 characters                     |
| Each answer of an update (except next update), decision, alternatives, risk, follow-up action, role task | 500 characters                       |
| Who, time, next update, owner, metric, low, high, unit                                                   | 120 characters                       |
| Decision log entries, follow-up actions, ticked rubric criteria                                          | 8 entries each                       |
| Ids (decisions, follow-ups, criteria)                                                                    | 64 characters                        |
| Roles                                                                                                    | fixed enum of 6                      |
| Updates                                                                                                  | only the incident's listed audiences |
| **Whole `leadership` value**                                                                             | **65,536 bytes (64 KiB) per run**    |

How the budget is enforced:

- An edit that would take the run over the budget is cut to the longest prefix that still fits, and an edit that adds
  an entry is refused. The panel shows how many KB of the 64 are used, and says when an edit was cut.
- A value read from storage that is over the budget is cut from its last text fields first.
- `capText` also removes C0 control characters other than tab and line feed, DEL, and unpaired UTF-16 surrogates. A
  control character would cost 6 bytes as a JSON escape. Without them, no character costs more than 3 bytes per
  UTF-16 code unit in UTF-8 JSON.

## Worst case for one run

`leadershipBytes()` measures the UTF-8 length of `,"leadership":<JSON>`, which is exactly what the key adds to a
session's JSON. `tests/unit/incidentLeadership.test.ts` asserts both figures below.

| Case                                                                                                                           | Bytes added |
| ------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| Field and list caps alone (`worstCaseLeadership()`: every field full of 3-byte characters, every list full, all six audiences) | 128,937     |
| With the per-run budget, which applies                                                                                         | **65,536**  |

The worst case for one run is therefore 65,536 bytes, 1.25% of the 5 MiB limit (5,242,880 bytes).

The seven optional postmortem sections are capped at 2,000 characters each, with `maxLength` and the same
sanitising. Together they add at most 7 × 2,000 × 3 = 42,000 bytes of text, plus their keys. The fourteen older
postmortem sections were not capped before P7B.2, and they are still not capped.

## Worst case for all incidents

| Scope                                                          | Leadership bytes, one maximal run each | Share of 5 MiB |
| -------------------------------------------------------------- | -------------------------------------- | -------------- |
| At P7B.2: only `incident-retry-storm-cascade` showed the panel | 65,536                                 | 1.25%          |
| At P7B.2: all 10 incidents of the catalogue then               | 655,360                                | 12.5%          |
| Hypothetical bound: all 16 incidents of the Part 7B catalogue  | 1,048,576                              | 20%            |
| The 5 incidents with a leadership block at the end of Part 7B  | 327,680                                | 6.25%          |

**The number of runs is still unbounded.** Every run of an incident is its own session, and nothing caps how many
runs a learner starts. So the per-run budget bounds each run, not the total: 80 maximal runs would fill 5 MiB on their
own. The same is already true of the incident notes, the diagnosis and the postmortem, and of other free text in the
app.

## What happens if the limit is reached

This is the existing behaviour, unchanged:

- When a snapshot is larger than 5 MiB, the sync engine reports `too-large` and does not upload.
- Nothing is cut. The data stays on the device and can be exported from Settings (`src/app/sync/scheduler.ts`).
- Realistic leadership work is a few kilobytes per run.

## Carried unchanged: tests

`tests/unit/incidentLeadership.test.ts`, "persistence carries the leadership key unchanged", covers:

- export (`buildExport`) and import (`parseImport`);
- the import merge (`mergeSnapshots`), in both directions;
- the three-way sync merge (`mergeSnapshots3`), with no conflicts;
- the cloud envelope (`buildEnvelope` and `readEnvelope`), at the current `DATA_VERSION`.

`tests/integration/incidentLeadership.test.tsx` covers two more paths:

- It saves the panel's work through the store into IndexedDB, starts the app again on the same database, and reads
  the same value back.
- It submits a run through the incident page with and without leadership input, and asserts that the recorded
  attempts are deep-equal.

## Limits of this record

- The byte counts cover the `leadership` key and the optional postmortem text only. They do not cover the rest of the
  session or the envelope's own fields.
- The planner, the mastery computation and the cloud database were not changed, so they were not re-measured.
