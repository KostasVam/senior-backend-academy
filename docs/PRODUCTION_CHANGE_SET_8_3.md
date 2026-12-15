# Production change set for Part 8.3 (for the owner's approval)

Date: 2026-12-14. Written in P8.3.5. **Proposed, not applied.** Nothing here has been deployed to the production
Supabase project or changed in Claude. The owner decided in planning (2026-12-13, `docs/PART8_3_PLAN.md`) that Part
8.3 stays within the current coach contract: **no production function change is needed for study plans to work.**
This document prepares the one optional change that would help a coach write better proposals, for a separate
approval.

## What already works without any production change

- The Study plan page, validation, adoption, Today's use of the plan and the weekly review run in the browser. They
  need no server.
- An adopted plan syncs as a shared setting at data version 6. The production database accepts version 6 already
  (`push_snapshot` checks only that the version does not go down); no migration is needed.
- The deployed connector (`academy-mcp`, coach context schema version 1) already accepts a context with plan
  activities: their `kind` is the string `study-plan`, which the schema allows, and one note line. Tested with the
  schema the function bundles (`tests/unit/studyPlanPlanner.test.ts`, "the coach sees the plan only through the
  existing contract").
- The learner's Project instructions (`docs/COACHING_PROTOCOL.md`) gained a short "Study plans" block. They are
  copied by the learner from the Coach page, not deployed.

## Proposed change: coaching guide version 4

**Status (2026-12-14): deployed.** Committed in `cbe3fbf` (Part 7A, P7A.0) and deployed by the owner. Verified: a
`POST` without a token gives 401, `get_coaching_guide` returns `guideVersion: 4`, and `get_learner_context` still
answers for the owner. The rest of this section is the proposal as written.

**Why.** `get_coaching_guide` (version 3) says nothing about study-plan proposals. A coach that has not been given
the request from the Academy's Study plan page would not know the format. The request the learner copies carries the
format anyway, so this change is a convenience, not a requirement.

**What changes.** In `supabase/functions/academy-mcp/guide.ts`: `GUIDE_VERSION` from 3 to 4, and one new section
before "Limitations":

```markdown
## Study-plan proposals

When the learner asks for a plan for the next 7 or 14 days, answer with one JSON object in the format the
Academy's Study plan page gives them (`sba-study-plan-proposal`, schema version 1). Use only ids returned by
`search_curriculum` or `get_resource`, never ids from memory; include `curriculumVersion` and the context's
`revision` and `generatedAt`. Fit the learner's minutes and study days, and add one `"reviews": true`
activity instead of listing reviews. The plan orders resources; it is not evidence. Never claim mastery or
results. The learner checks, edits and adopts it in the Academy; you cannot.
```

About 95 words. The guide is now 1,482 words against a limit of 1,500 (`tests/unit/mcpTools.test.ts`), so the same
change either shortens "Limitations" by about 80 words or raises the limit to 1,600. Recommended: raise the limit; the
guide is read once per conversation.

**Tests to update in the same commit.** `mcpTools.test.ts` (version 4, the word limit, the new section present),
and the protocol test in `tests/integration/coachConnection.test.tsx` (the names the protocol relies on are in the
guide).

**Steps, for the owner to run or watch.**

1. Merge the change to `main` after CI passes (it runs the MCP tests and `npm run mcp:shared -- --check`).
2. From a checkout of that commit, linked to the production project:
   `npx supabase functions deploy academy-mcp --no-verify-jwt`.
3. In Claude, in the Academy Project, ask "call get_coaching_guide" and check that the result says version 4 and has
   the new section.

**Risk.** Text only. No tool, schema, authentication, consent or data path changes. The deploy replaces the whole
function bundle, so it also ships any other change to `supabase/functions/` since the last deploy; check
`git log <last-deployed-commit>..HEAD -- supabase/functions` first.

**Rollback.** Redeploy the previous commit's function with the same command.

## Not proposed now

A `studyPlan` section in the coach context (the plan's full activity list and progress for the coach) would need
coach context schema version 2, a database payload allow-list change and a function redeploy, all security-relevant.
It is recorded in `docs/BACKLOG.md` for a later part, not prepared here.
