# Part 9B progress

The checkpoint log of Part 9B (performance, scalability, reliability and learning infrastructure). The plan is in [PART9B_PLAN.md](PART9B_PLAN.md); the final record will be in `PART9B_REPORT.md`.

Baseline: `main` at `0f2887f` (v3.9.0, DATA_VERSION 6, coach schema v1, guide v5).

## Checkpoints

| # | Date | What | Commit |
| --- | --- | --- | --- |
| 1 | 2026-12-20 | Branch `part9b` from `0f2887f`. Plan written. Benchmark framework (`bench/`): seeded synthetic curriculum and ten learner distributions, child process per profile, resource preflight, CPU-profile summary, leak guard for synthetic ids in `dist`. No application code changed. | this commit |

## Status by area

| Area | Status |
| --- | --- |
| P9B.1 audit | in progress: first CPU profile at LARGE taken |
| P9B.2 benchmarks | framework in place; smoke runs at real, MEDIUM and LARGE; formal baseline next |
| P9B.3 budgets | not started |
| P9B.4 content loading | not started |
| P9B.5 learning engine | not started |
| P9B.6 scheduling (AI-033) | not started |
| P9B.7 roles (AI-025) | not started |
| P9B.8 actions, diagnostics, AI-049 | not started |
| P9B.9 coach v2 | not started |
| P9B.10 persistence and sync | not started |
| P9B.11 CI | not started |
| P9B.12–14 diagnostics and readiness docs | not started |
| P9B.15–18 verification, review, report, PRs | not started |

## Notes

- Smoke runs (quick mode, 3 runs per operation, consistent learner) on the owner's machine (i5-8600K, 6 cores, 32 GB, Windows 11, Node 24.14): at LARGE (2,000 concepts, 25,000 questions, 100,000 attempts) `planForDay` took about 9.6 s, the Concepts page computation 8.8 s, `foundationsOverview` 8.1 s and `buildCoachContext` 24 s. A CPU profile put 57% of that time in `conceptActions`, which rebuilds the set of recently answered items from the whole history once per concept. These are smoke numbers; the formal baseline replaces them.
- All 28,725 synthetic items generated at LARGE pass the real zod schemas.
