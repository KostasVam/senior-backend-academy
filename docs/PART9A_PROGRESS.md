# Part 9A progress (assessment integrity and learning evidence)

This file lets another session resume Part 9A without repeating the investigation. It is updated after every milestone.
- **Brief:** the owner's "Part 9A: Assessment integrity, learning evidence and personal engineering academy strategy".
- **Branch:** `part9a`, from `main` `278d6b4`, which contains the `v3.8.0` release commit `0913dd0`.
- **Rule:** do not merge, release, publish, deploy the MCP function or change repository visibility without the owner's approval.

## Release precondition (verified 2026-12-19, read-only)

- **Tag:** `v3.8.0` points to `0913dd0`. Its tag run, 50160984265, succeeded.
- **GitHub release:** `v3.8.0` exists.
- **`main`:** CI run 50326281972 on `278d6b4` succeeded, deploy included. `278d6b4` holds the release record (PR #3) and the cloud-test port fix (PR #4).
- **Production:** `coach/version.json` reports `appVersion` 3.8.0.
- **Nothing was incomplete.**
- **Open items kept as they were:**
  - Maven Central rate limits;
  - the Node process that sometimes does not exit;
  - Kubernetes probe timeouts without diagnostics;
  - the Docker Desktop image-size difference;
  - the manual and cross-device owner checks;
  - no human review.

  The port collisions were fixed in PR #4. They have been observed fixed in two green runs only and stay under watch (BACKLOG).

## Decisions that affect later work

- **Coach contract.** The shape stays at schema v1, with no new fields: the deployed MCP function validates strictly and would reject unknown fields. The new semantics travel in `state`, `reason` and `dimensions`. Guide v5 is prepared but not deployed; deploying it is the owner's decision.
- **Persistence.** No change, and `DATA_VERSION` stays 6. Conclusions are derived, never stored.
- **Hints.** An answer given with a hint is assisted for concept evidence. Its practice score, mastery and review behaviour are unchanged.
- **Incident starting hypotheses** are a hint for the diagnosis capability only.

## Milestones

| Milestone | State | Notes |
| --- | --- | --- |
| P9A.0 Audit | done | `docs/ASSESSMENT_INTEGRITY_AUDIT.md`, findings AI-001 to AI-033 |
| P9A.1 Reproductions | done | `tests/unit/integrity/findings.test.ts`: 15 tests asserting the baseline behaviour, all passing at baseline |
| P9A.2 Evidence model | next | `src/domain/evidence/`, `docs/LEARNING_EVIDENCE_MODEL.md` |
| P9A.3 Objective level | | |
| P9A.4 Inventory | | |
| P9A.5 Studio | | |
| P9A.6 Incident | | |
| P9A.7 Retention | | |
| P9A.8 Diagnostic | | |
| P9A.9 UI | | |
| P9A.10 Planner, coach, MCP | | |
| P9A.11 Compatibility | | |
| P9A.12 Synthetic learners | | |
| P9A.13 Review | | |
| P9A.14 Future requirements | | |
| P9A.15 Final | | |

## Log

- **2026-12-19, P9A.0 and P9A.1.** Audit written. The 15 baseline reproductions pass on the unmodified code. Typecheck and lint pass.
