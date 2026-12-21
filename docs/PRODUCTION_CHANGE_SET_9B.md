# Production change set for Part 9B

Date: 2026-12-20. **Applied on 2026-12-21 with the owner's approval**, in the order below; the record is at the end
("Applied"). Written as a proposal; the steps are kept as written, apart from the CLI flags corrected before use.

Part 9B needs a production change only for **coach context schema version 2** (P9B.9). Everything else in Part 9B
runs in the browser:

- the plan mode (`settings.plan.mode`) is an optional field of a shared setting, at data version 6. The production
  database checks only that the data version does not go down, so no migration is needed. A 3.9.0 client ignores
  the field and plans as before Part 9B (reviews first). Its settings schema drops unknown keys when it parses them,
  so if it rewrites the shared settings the field may be lost, and a current client then uses the default, mixed,
  until the learner chooses again;
- selective content loading, the engine changes and the cross-tab reloads are client changes.

## What changes

| Layer | Change | File |
| --- | --- | --- |
| Database | `push_coach_context` accepts schema versions 1 and 2; another well-formed version is refused with `unsupported_schema_version` | `supabase/migrations/20261220000000_coach_context_v2.sql` |
| Function | `academy-mcp` reads versions 1 and 2 and requires the stored version to equal the payload's; `get_priority_gaps` and `get_daily_plan` pass on `limitations` and `schedule` when present; guide version 6 | `supabase/functions/academy-mcp/{private,guide}.ts`, `_shared/catalogue.js` |
| Client | Writes version 2; falls back to version 1 when the cloud refuses version 2 | `src/domain/coach/*`, `src/app/coach/share.ts` |

No table changes: `coach_context.schema_version` already allows any version from 1. Stored version 1 rows stay
readable.

## Guide version decision

The guide goes from version 5 to **6**, because the meaning of tool results changes: concepts can carry
limitation codes and the plan a schedule, and a coach must read an absent field as "unknown". The new section is
about 55 words; the guide stays within its 1,600-word limit (other sentences were shortened). Version 6 is in the
function bundle, so it ships with step 2.

## Order

The database first, then the function, then the client. Each step leaves production working.

**Merging is the client release.** The CI workflow deploys GitHub Pages on every push to `main`
(`.github/workflows/ci.yml`), so merging the Part 9B pull requests ships the new client at once. Steps 1 and 2
therefore run **before the merge**, from a checkout of the reviewed branch tip (`part9b-coach-v2`, the commit the
pull request shows):

1. **Database migration.** After it, the database accepts version 1 (today's client) and version 2.
2. **Function deploy.** After it, the function reads version 1 and version 2. The live client still sends
   version 1, so nothing changes for learners yet.
3. **Client: merge the pull requests** (A, then B, then C). The push to `main` deploys Pages; learners' Academies
   send version 2 after their next sync once they load the new build. The release tag is a separate step.

If the pull requests are merged before steps 1 and 2, the client still works: the database refuses version 2 and
the client falls back to version 1 (first row of the table below). Coaches then see version 1 until steps 1 and 2
are done.

## Behaviour during a partial deployment

| Database | Function | Client | What happens |
| --- | --- | --- | --- |
| old | old | new | The database refuses version 2 (`invalid_payload`); the client sends version 1 and, once that is accepted, keeps to it until reloaded. Coaches see version 1. |
| new | old | new | **Avoid.** The database stores version 2, which the Part 8 function cannot read: coaches get `no-context` ("cannot read it; do not guess") until step 2. Nothing is invented, but coaching has no context. This is why the function goes before the client. |
| new | new | old | Version 1, as today. |
| new | new | new | Version 2. |
| old | new | old or new | Version 1 only (the database refuses 2; the new client falls back). |

## Steps, for the owner to run or watch

Before step 1, check what the function deploy would ship, since it replaces the whole bundle:

- `git log <last-deployed-commit>..part9b-coach-v2 -- supabase/functions` lists what it adds;
- `git log part9b-coach-v2..origin/main -- supabase` must print nothing. If it lists commits, `main` has database or
  function changes the branch does not have, and deploying from the branch would undo them: merge `main` into the
  branch (and let CI pass) first.

1. **Migration.** From a checkout of `part9b-coach-v2`, against the production project:
   `npx supabase migration list --remote`, then `npx supabase db push --remote --dry-run`, then
   `npx supabase db push --remote`. In Supabase CLI 3.x, `db push` without `--remote` targets the **local** database
   (`docs/CLOUD_SYNC_SETUP.md`). The dry run should list only `20261220000000_coach_context_v2.sql`; stop if it lists
   anything else. The CLI reads the local stack's configuration even for a remote command: a throwaway signing key
   (`npx supabase gen signing-key --algorithm ES256`) in a clean checkout, deleted afterwards, is enough.
   *Verify:* in the SQL editor,
   `select pg_get_functiondef('public.push_coach_context(jsonb,bigint,text,integer,timestamptz)'::regprocedure) like '%unsupported_schema_version%';`
   returns `true`. If coach sharing is on in your Academy: change something (answer a question), sync, and the Coach
   page says "Shared" again: the live client's version 1 is still accepted.
2. **Function.** From the same checkout: `npx supabase functions deploy academy-mcp --no-verify-jwt --use-api`
   (bundled by the API, no Docker), with `--remote=<project ref>` or a linked project.
   *Verify:* a `POST` without a token gives 401; in Claude, `get_coaching_guide` returns `guideVersion: 6`, and
   `get_learner_context` still answers with the stored version 1 summary.
3. **Client.** Merge the pull requests; wait for the CI `deploy` job on `main` to finish.
   *Verify:* reload the Academy, answer a question and sync; `get_learner_context` reports `schemaVersion: 2`,
   `get_priority_gaps` lists concepts with `limitations`, and `get_daily_plan` has a `schedule` when reviews are
   due. With `localStorage['sba:diagnostics'] = '1'`, the console shows `coach-share` with the size and no
   `coach-share-version-1` line.

## Rollback

In the reverse order: client first, so that nothing sends version 2 any more.

1. **Client.** Revert the three Part 9B merges on `main` (C, then B, then A; or only C, which holds the coach
   client change, if the rest is to stay), as revert commits through a pull request. The push redeploys Pages with
   a client that sends version 1, which every combination accepts. Open Academies keep the new build until they
   reload.
2. **Function.** Redeploy the function from the last deployed commit before Part 9B. A version 2 row stored
   before the rollback is then answered with `no-context` until the learner's next sync replaces it with
   version 1.
3. **Database.** Run `supabase/rollback/part9b_coach_v2_down.sql` as `postgres` in one transaction. It restores the
   version 1 function and removes the migration from the history; it deletes no stored context. To remove version 2
   rows at once: `delete from public.coach_context where schema_version = 2;` (learners' next sync shares again).

## Tests

- Unit and integration (local and CI): `tests/unit/coachSchemaV2.test.ts` (both versions, the version rule,
  malformed and unknown versions, the version 1 copy, size budgets); `tests/integration/coachShare.test.tsx`
  (fallback to version 1 on either refusal, kept for later pushes only once version 1 is accepted, with the size
  of what was sent; no fallback on other errors);
  `tests/unit/mcpPrivateTools.test.ts` (version 3 unsupported, a stored version that differs from the payload's is
  `invalid-context`); `tests/unit/mcpTools.test.ts` (guide version 6, word limit).
- Database (CI only; the local Supabase stack is not started on this machine):
  `supabase/tests/database/coach_context_v2.test.sql` (11 pgTAP tests), with the existing coach suites, which still
  pass a version 1 payload.
- Not tested: the rollback script against a real stack. It is the version 1 function body copied verbatim, plus one
  delete from the migration history. Test it on a local or preview stack before relying on it.

## Risk

The database change is one function body; the key allowlist and the size limit are unchanged. The function change
widens what it reads to a superset it validates strictly. The client fallback means a partial deployment degrades
to version 1, except in the one order marked "Avoid" above.

## Applied (2026-12-21)

With the owner's written approval, from a clean checkout of `part9b-coach-v2` at `7d144dd` (the reviewed head of
pull request #9), before any Part 9B merge:

1. **Migration.** `migration list` showed `20261211000000`, `20261212000000` and `20261213000000` applied and only
   `20261220000000` pending; the dry run listed only `20261220000000_coach_context_v2.sql`; `db push` applied it.
   Verified read-only afterwards: the history lists all four; `push_coach_context` refuses unknown versions
   (`unsupported_schema_version`) and accepts 1 and 2; the one stored context row, version 1, is still there
   (counted by version; its content was not read).
2. **Function.** `academy-mcp` deployed with `--use-api --no-verify-jwt`; its deployment version went from 5 to 6;
   `verify_jwt` unchanged (false; the function checks tokens itself). The bundle differed from the last deploy
   (`9c2749c`) only in `_shared/catalogue.js`, `academy-mcp/guide.ts` and `academy-mcp/private.ts`. Verified:
   a `POST` without a token and one with an invalid token are refused with 401 and the OAuth resource metadata;
   `get_coaching_guide` returns `guideVersion: 6`; `get_learner_context` reads the owner's stored version 1
   summary with `status: ok` (its content was not recorded).
3. **Client.** Pull requests #7, #8, #9 and #10 merged in that order; each push to `main` deployed Pages
   (`docs/PART9B_REPORT.md`, section 21).

The throwaway signing key the CLI needed was created in that checkout and deleted with it. No secret, setting,
authentication configuration or other migration was changed. No write was made to production data by these
checks; the version 2 path was verified by CI's pgTAP and cloud tests, not with a production account. The owner's
summary becomes version 2 at their next sync from `v3.10.0`.
