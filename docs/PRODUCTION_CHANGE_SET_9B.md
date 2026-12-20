# Production change set for Part 9B (for the owner's approval)

Date: 2026-12-20. **Proposed, not applied.** Nothing in this document has been deployed to the production
Supabase project, and no production data has been changed. Each step needs the owner's separate approval.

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

The database first, then the function, then the client. Each step leaves production working:

1. **Database migration.** After it, the database accepts version 1 (today's client) and version 2.
2. **Function deploy.** After it, the function reads version 1 and version 2. The current client still sends
   version 1, so nothing changes for learners yet.
3. **Client release** (the next version tag, GitHub Pages). Learners' Academies send version 2 after their next
   sync.

## Behaviour during a partial deployment

| Database | Function | Client | What happens |
| --- | --- | --- | --- |
| old | old | new | The database refuses version 2 (`invalid_payload`); the client sends version 1 and keeps to it until reloaded. Coaches see version 1. |
| new | old | new | **Avoid.** The database stores version 2, which the Part 8 function cannot read: coaches get `no-context` ("cannot read it; do not guess") until step 2. Nothing is invented, but coaching has no context. This is why the function goes before the client. |
| new | new | old | Version 1, as today. |
| new | new | new | Version 2. |
| old | new | old or new | Version 1 only (the database refuses 2; the new client falls back). |

## Steps, for the owner to run or watch

Before step 1, check what else the function deploy would ship:
`git log <last-deployed-commit>..HEAD -- supabase/functions` (the deploy replaces the whole bundle).

1. **Migration.** From a checkout of the merged commit, linked to the production project:
   `npx supabase db push` (it applies only `20261220000000_coach_context_v2.sql`; check the list it prints before
   confirming).
   *Verify:* in the SQL editor,
   `select pg_get_functiondef('public.push_coach_context(jsonb,bigint,text,integer,timestamptz)'::regprocedure) like '%unsupported_schema_version%';`
   returns `true`. Then open the Academy, sync, and check that the Coach page still says "Shared" (version 1 from
   the current client).
2. **Function.** `npx supabase functions deploy academy-mcp --no-verify-jwt`.
   *Verify:* a `POST` without a token gives 401; in Claude, `get_coaching_guide` returns `guideVersion: 6`, and
   `get_learner_context` still answers with the stored version 1 summary.
3. **Client.** Release the next version as usual (owner's release process).
   *Verify:* after a sync, `get_priority_gaps` lists concepts with `limitations`, and `get_daily_plan` has a
   `schedule` when reviews are due. With `localStorage['sba:diagnostics'] = '1'`, the console shows
   `coach-share` with the size and no `coach-share-version-1` line.

## Rollback

In the reverse order: client first, so that nothing sends version 2 any more.

1. **Client.** Redeploy the previous release. It sends version 1, which every combination accepts.
2. **Function.** Redeploy the previous commit's function. A version 2 row stored before the rollback is then
   answered with `no-context` until the learner's next sync replaces it with version 1.
3. **Database.** Run `supabase/rollback/part9b_coach_v2_down.sql` as `postgres` in one transaction. It restores the
   version 1 function and removes the migration from the history; it deletes no stored context. To remove version 2
   rows at once: `delete from public.coach_context where schema_version = 2;` (learners' next sync shares again).

## Tests

- Unit and integration (local and CI): `tests/unit/coachSchemaV2.test.ts` (both versions, the version rule,
  malformed and unknown versions, the version 1 copy, size budgets); `tests/integration/coachShare.test.tsx`
  (fallback to version 1 on either refusal, kept for later pushes; no fallback on other errors);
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
