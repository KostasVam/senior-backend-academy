# Part 9B progress

The checkpoint log of Part 9B (performance, scalability, reliability and learning infrastructure). The plan is in [PART9B_PLAN.md](PART9B_PLAN.md); the final record will be in `PART9B_REPORT.md`.

Baseline: `main` at `0f2887f` (v3.9.0, DATA_VERSION 6, coach schema v1, guide v5).

## Checkpoints

| # | Date | What | Commit |
| --- | --- | --- | --- |
| 1 | 2026-12-20 | Branch `part9b` from `0f2887f`. Plan written. Benchmark framework (`bench/`): seeded synthetic curriculum and ten learner distributions, child process per profile, resource preflight, CPU-profile summary, leak guard for synthetic ids in `dist`. No application code changed. | `2bc01a4` |
| 2 | 2026-12-20 | Baseline recorded (engine: real, MEDIUM, all ten learners at MEDIUM, LARGE in quick mode; LARGE in full mode did not finish within the worker's time limit; browser start-up). | (scratch results; numbers in PERFORMANCE_BUDGETS.md) |
| 3 | 2026-12-20 | Engine: indexes, shared derivation for the day plan, heap-based prerequisite order, grouped independent answers; differential tests against frozen Part 9A copies. Item-scoped content loading with version checks. Cross-tab reloads; new sessions written at once; opt-in diagnostics. | `6287b3a` |
| 4 | 2026-12-20 | Operation-count guards; two-tab e2e; storage-full and repeated-import tests; a full storage is named in the not-saved message. | `9882185` |
| 5 | 2026-12-20 | PR B (`part9b-planning`): AI-033 time split and modes, simulator; AI-025 role profiles; AI-047 exercise actions; independent diagnostic follow-up; AI-049 review clock. | `201a027`, `863a12b`, `09ba24e` |
| 6 | 2026-12-20 | PR C (`part9b-coach-v2`): coach context schema version 2, migration, rollback, pgTAP, function, guide 6, runbook (not deployed); readiness documents. | `b58a571`, `6e61a11` |
| 7 | 2026-12-20 | PR D (`part9b-ci`, from `main`): lab build retry on rate limits, `probe_pod` diagnostics, lab 2 image store, natural exit of `projects.ts`, Playwright readiness, no duplicate build. | `2f8c1d7` |
| 8 | 2026-12-20 | Independent AI review, wave 1 (engine, loading, planner, coach v2; four read-only agents): 20 findings, 19 fixed with tests, 1 recorded. | `70fed62`, `be0918b`, `7dcb510` |
| 9 | 2026-12-20 | Wave 2 (the CI pull request; the wave 1 fixes): 18 findings, 17 fixed with tests, 1 recorded. React's 300 ms reveal delay on item pages found by measurement and removed. | `ff0c640`, `51ec2e9`, `ed7fd2f`, `18277e2` |
| 10 | 2026-12-20 | Final benchmarks on the stack tip (browser and engine), audit, budgets, report. | this commit and the report on PR C |
| 11 | 2026-12-21 | Owner approval; pre-merge verification (integration, PERF-014 tests, concept page measurement); production migration and function; merges #7 to #10; release `v3.10.0` (`PART9B_REPORT.md`, section 21). | `3878e94`, `7d144dd`, `f5075fb`, this record |

## Status by area

| Area | Status |
| --- | --- |
| P9B.1 audit | done: `PERFORMANCE_AUDIT.md` |
| P9B.2 benchmarks | done for the engine at real, MEDIUM, LARGE and (after only, quick mode) STRESS, all ten learner distributions at MEDIUM, and the browser at real size; the browser was not run on synthetic curricula |
| P9B.3 budgets | done: `PERFORMANCE_BUDGETS.md`; CI guards are operation counts, not wall-clock |
| P9B.4 content loading | done |
| P9B.5 learning engine | done; `derive` itself unchanged (PERF-008 open) |
| P9B.6 scheduling (AI-033) | done (PR B) |
| P9B.7 roles (AI-025) | done (PR B) |
| P9B.8 actions, diagnostics, AI-049 | done (PR B) |
| P9B.9 coach v2 | done; deployed 2026-12-21 |
| P9B.10 persistence and sync | done |
| P9B.11 CI | done (PR D); the `projects.ts` hang's root cause is still open |
| P9B.12–14 diagnostics and readiness docs | done |
| P9B.15–18 verification, review, report, PRs | done: two AI review waves; report `PART9B_REPORT.md`; merged 2026-12-21 and released in `v3.10.0` |

## Notes

- Smoke runs (quick mode, 3 runs per operation, consistent learner) on the owner's machine (i5-8600K, 6 cores, 32 GB, Windows 11, Node 24.14): at LARGE (2,000 concepts, 25,000 questions, 100,000 attempts) `planForDay` took about 9.6 s, the Concepts page computation 8.8 s, `foundationsOverview` 8.1 s and `buildCoachContext` 24 s. A CPU profile put 57% of that time in `conceptActions`, which rebuilds the set of recently answered items from the whole history once per concept. These are smoke numbers; the formal baseline replaces them.
- All 28,725 synthetic items generated at LARGE pass the real zod schemas.
