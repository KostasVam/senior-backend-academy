# Roadmap

Stable baseline: `v3.10.0` (Part 9B, 2026-12-21; release commit `f5075fb`; `docs/PART9B_REPORT.md`).
Earlier baselines: `v3.9.0` (Part 9A), `v3.8.0` (Part 7E), `v3.7.0` (Part 7A), `v3.6.0` (Part 8.3), `v3.5.0` (Part 8.2), `v3.4.0` (Parts 8.0
and 8.1), `v3.3.0` (Part 7B), `v3.2.0` (Part 7.0 and Part 7D), `v3.1.0` (Part 6.1), `v3.0.0` (Part 6),
`v2.0.0` (Part 5.1) and `v1.0.0`.

The phases below began as proposals recorded at the close of Part 6. The parts that have been
authorised are marked in the table. After the `v3.8.0` release the owner set the direction and
order of Part 9 ("Owner decision: order after Part 7E" below). **Part 9B is released (`v3.10.0`);
nothing after it is authorised yet.** Every other part needs its own specification and an explicit decision
before any work starts. Until then, the constraints of the current release stand:

- a static site on GitHub Pages
- local-first operation, with all progress in the browser
- no backend or accounts beyond Part 6.1's optional cloud sync; no tracking or paid services
- the existing licences
- learners' historical progress preserved across every change

Known smaller work that does not need a new phase is in `docs/BACKLOG.md`.

| Phase    | Title                                                                   | Status                                                                             |
| -------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Part 6.1 | Optional authentication, cross-device cloud synchronization and backups | Released in `v3.1.0`; production sync configured by the owner, production acceptance pending (`docs/CLOUD_SYNC_SETUP.md`) |
| Part 6.2 | Senior and Staff engineering competency coverage audit                  | Done (`docs/PART6_2_REPORT.md`); accepted by the owner (closure `7f0c5a9`)                       |
| Part 7.0 | Audit closure and shared prerequisites                                  | Completed; accepted at 2d7bc7b (`docs/PART7_0_REPORT.md`)                          |
| Part 7A  | Advanced System Design scenarios                                        | Accepted; released in `v3.7.0` (release commit `3dba41a`, CI run 49312236651; `docs/PART7A_REPORT.md`) |
| Part 7E  | Cloud, DevOps and Platform Engineering                                  | Merged into `main` (2026-12-15, `894ed12`); labs verified on Linux in CI and on Windows through WSL 2; the reference pipeline's four jobs ran on `main`; released in `v3.8.0` (release commit `0913dd0`, CI run 50152987960; `docs/PART7E_REPORT.md`, `docs/INFRASTRUCTURE_LAB_VERIFICATION.md`) |
| Part 7B  | Advanced Production Incident scenarios                                  | Accepted; released in `v3.3.0` (release commit `8244f6a`, tag `v3.3.0`, CI run 48993443943; `docs/PART7B_REPORT.md`) |
| Part 7C  | Staff Engineering and Technical Leadership Lab                          | Postponed by the owner, not cancelled; proposed (`docs/PART7C_PROPOSAL.md`); needs an approved specification; not started |
| Part 7D  | Advanced Performance, Reliability and Architecture                      | Accepted at `1bfe300`; released in `v3.2.0` (`docs/PART7D_REPORT.md`)             |
| Part 8.0 | Coach Context and Curriculum Discovery                                  | Done (`257d18a`, `8ca8305`; `docs/PART8_0_REPORT.md`); released in `v3.4.0` |
| Part 8.1 | External AI Coach and Academy MCP Server                                | In production for the owner (2026-12-13); Claude acceptance passed apart from B, G, 8e and the fresh-browser check (not run); closure in `docs/PART8_1_CLOSURE.md`; released in `v3.4.0` (2026-12-13) |
| Part 8.2 | Guided Learning Experience                                              | Built 2026-12-13 (P8.2.1–P8.2.7; `docs/PART8_2_REPORT.md`); released in `v3.5.0` (2026-12-13) |
| Part 8.3 | AI-assisted Study Plans                                                 | Built 2026-12-14 (P8.3.0–P8.3.7; `docs/PART8_3_REPORT.md`); released in `v3.6.0` (2026-12-14) |
| Part 9A  | Assessment Integrity and Learning Evidence                              | Merged into `main` (2026-12-19, pull request #5, `9c2749c`); released in `v3.9.0` (release commit `aa7aaa2`, CI run 50539996554; `docs/PART9A_REPORT.md`); coaching guide v5 deployed |
| Part 9B  | Performance, platform reliability, technical debt, per-resource content loading, preparation for private hosting | Built 2026-12-20 (P9B.0–P9B.18; `docs/PART9B_REPORT.md`); merged 2026-12-21 (pull requests #7 to #10); coach schema v2 migration, function and guide 6 deployed with the owner's approval; released in `v3.10.0` (release commit `f5075fb`) |
| Part 9B.1 | Long-Term Learner Data Storage, Synchronization and Selective Concept Loading | Specified by the owner 2026-12-22; built the same day on two branches (`part9b1-storage`, `part9b1-concept`; `docs/PART9B1_REPORT.md`); pull requests open, not merged; production migration not applied |
| Part 9C  | External curriculum benchmarking and comprehensive educational gap analysis | Proposed by the owner; needs a specification; not started |
| Part 9D  | Teaching quality, worked examples, interactive visual learning, external educational content integration | Proposed by the owner; needs a specification; not started |
| Part 9E  | Practical Java Engineering Academy: executable exercises, debugging, refactoring, testing, progressive coding labs | Proposed by the owner; needs a specification; not started |
| Part 9F  | Independent learning validation and real learner evaluation             | Proposed by the owner; after Part 7C; not started |
| Part 10  | Personal knowledge library: books, external resources, personal notes, continuous learning | Proposed by the owner; not started |

## Part 6.1 — Optional authentication, cross-device cloud synchronization and backups

**Purpose.** Let a learner who chooses to keep their progress across devices and have it
backed up.

**Status.** Specified by the owner and implemented in packages P6.1.0 to P6.1.10
(`docs/PART6_1_PLAN.md`, `docs/PART6_1_REPORT.md`):

- optional GitHub sign-in through Supabase, with local profiles per account;
- a deterministic three-way merge with tombstones, and compare-and-swap with epochs;
- bounded cloud backups, restore, reset and deletion;
- the Code Lab kept in a runner document that cannot reach the cloud service.

**Released** as `v3.1.0` on 2026-12-11.

**Production.** The owner has configured the production Supabase project, GitHub OAuth and the
two repository variables. Only the owner's first GitHub sign-in and first upload have been
verified, manually by the owner (`docs/CLOUD_SYNC_SETUP.md`).

**Not yet done**

- The owner-operated production acceptance checklist in `docs/CLOUD_SYNC_SETUP.md`: sync across
  devices in both directions, reconciliation on a second device, conflicts, isolation between
  accounts, the Code Lab with sync on, and the remaining security checks.
- Production sync must not be described as operational until that checklist and the production
  acceptance requirements in `docs/PART6_1_REPORT.md` pass.
- An independent security review is separate work.

**Deferred by its specification.** Other providers (Google Drive, Firebase), end-to-end
encryption, realtime collaborative editing and social features.

## Part 6.2 — Senior and Staff engineering competency coverage audit

**Purpose.** Map the Academy's concepts, questions, labs, projects and tracks against the
competencies expected of senior and Staff backend engineers, and record where coverage is
thin or only tested, never taught.

**Starting point.** The gaps already stated in the tracks and in `docs/BACKLOG.md`. An audit
describes coverage; it does not certify anyone.

**Outcome.** Done against `v3.1.0` content. The outputs are:

- 165 competencies in 18 families;
- 1,584 mappings and 112 gaps with priorities and phases;
- four Part 7 proposals and a daily-use guide;
- an independent model review, whose findings were corrected.

See `docs/PART6_2_REPORT.md`. The reassessed content targets replace the planning figures below:

- up to 22 designs;
- a verified 13 to 16 incidents, with 19 as a ceiling;
- at most 2 visualizers;
- 1 conditional project.

The order of Part 7 is by prerequisite, not by letter; the report proposes one.

## Owner decisions on the Part 6.2 audit (2026-12-11)

These decisions were taken in the specification that authorized Parts 7.0 and 7D.

1. **Order.** The parts run in this order: 7.0 (audit closure and shared prerequisites), 7D, 7B, 7A, 7C. The order follows educational dependencies (`docs/PART7_DEPENDENCIES.md`). Parts 7B, 7A and 7C each need a separate specification.
2. **Targets.** These are planning boundaries, not quotas. Existing resources are enriched first.

   | Resource                             | Target                                         |
   | ------------------------------------ | ---------------------------------------------- |
   | System designs in total              | Up to 22                                       |
   | Verified incidents                   | 13 to 16, with 19 as a possible future ceiling |
   | Additional visualizers during Part 7 | At most two                                    |
   | Additional standalone projects       | At most one, conditional                       |
   | Staff Lab cases in its first release | Six                                            |

3. **Staff Lab drafts.** Written drafts will be stored as learner data when Part 7C is authorized. They need:
   - local persistence, export, import, optional cloud sync and explicit deletion;
   - conflict recovery and clear size limits;
   - plain text or safely rendered Markdown.

   The 5 MiB cloud snapshot limit stays in force. The Staff Lab must account for its effect on snapshot size and must never silently truncate drafts or history. Nothing of this is built before Part 7C: no workspace, draft schema, migration or cloud-format change.

4. **Catalogue consolidation.** Only overlapping competencies that describe the same observable capability are merged. Retired ids are kept in a crosswalk. The application's concept registry is not changed for this.
5. **Remaining inspection.** The previously unread resources, the two possibly understated system-design competencies and the 60 fallback mappings are inspected in Part 7.0. The unreviewed final corrections are re-reviewed there too. This is not a repeat of the whole audit.
6. **Production cloud sync.** It remains independent of Part 7. Production stays local-only, with no Supabase provisioning or GitHub OAuth configuration. The snapshot format and its 5 MiB limit are unchanged. (Since then the owner has configured production sync; see the Part 6.1 section.)

## Part 7.0 — Audit closure and shared prerequisites

**Purpose.** Finish the remaining audit inspection and consolidate the overlapping competencies. Then teach the eight prerequisites that several later parts need, each once:

- online schema migration;
- database failover;
- OAuth and OpenID Connect;
- signing-key rotation;
- tenant isolation;
- CPU profiling;
- incremental modernization;
- structured logging with trace-context propagation.

Plan: `docs/PART7_0_PLAN.md`.

**Status.** Accepted by the owner on 2026-12-12 (`docs/PART7_0_REPORT.md`).

## Owner decisions at the Part 7.0 acceptance (2026-12-12)

1. **Intermittent test failures.**
   - The intermittent failures in `tests/integration/cloudSync.test.tsx` and in the Firefox Code Lab isolation test are investigated before the final Part 7D release.
   - The investigation distinguishes timing-dependent tests, test-environment instability, race conditions, synchronization defects and isolation defects.
   - It reproduces them under full-suite conditions.
   - Raising timeouts, unconditional retries or removing assertions are not acceptable fixes.
   - A confirmed synchronization or isolation defect blocks the release.
2. **Three new competency gaps.** They are added to the audit after inspecting existing resources:
   - Git and version-control fundamentals;
   - core Java fundamentals;
   - design-pattern vocabulary.

   Only prerequisites that Part 7D directly needs are addressed in 7D; the rest goes to the prioritized backlog.

3. **CI cost.** A 33-minute project verification is acceptable when project artifacts change. A bounded optimization is allowed:
   - verify only the affected projects for project-specific changes;
   - verify all projects when shared tooling, dependencies or verification infrastructure change, and for stable releases;
   - avoid redundant container start-up only where test isolation stays guaranteed.

   Real PostgreSQL, Kafka and Redis tests are kept.

4. **Audit limitations.** The 80 sampled competencies do not block Part 7D. Before Parts 7B, 7A and 7C, the resources behind their competencies and gaps are inspected in full; the whole audit is not repeated.
5. **Part 7D** proceeds with P7D.1 to P7D.9. Parts 7B, 7A and 7C are not started. `v3.2.0` is not tagged without owner approval.

## Owner decision: order after Part 7B

After the `v3.3.0` release the owner set this order:

1. Part 8.0, Coach Context and Curriculum Discovery: authorised; done.
2. Part 8.1, External AI Coach and Academy MCP Server: in production for the owner since 2026-12-13, with the
   closure fixes; released in `v3.4.0`.
3. Part 8.2, Guided Learning Experience: done; released in `v3.5.0` (`docs/PART8_2_REPORT.md`).
4. Part 8.3, AI-assisted Study Plans: done; `DATA_VERSION` 6 for the adopted plan; released in `v3.6.0` (`docs/PART8_3_REPORT.md`).
5. Part 7A, Advanced System Designs: postponed.
6. Part 7C, Staff Engineering Lab: postponed.

Parts 7A and 7C are postponed, not cancelled. Only Parts 8.0 and 8.1 are authorised now; the
others each need a separate decision.

*Superseded.* This order was carried out (Parts 8.0 to 8.3 released) and later decisions
authorised Part 7A (`v3.7.0`) and Part 7E (`v3.8.0`). The current order is the next section.

## Owner decision: order after Part 7E (2026-12-19)

With the Part 9A brief the owner set the Academy's direction as a personal engineering education
platform and this order:

1. **Part 9A**, Assessment Integrity and Learning Evidence: authorised; released in `v3.9.0` (`docs/PART9A_REPORT.md`).
2. **Part 9B**, performance, platform reliability, technical debt, per-resource content loading and
   preparation for private hosting. It absorbs the content-loading maintenance phase recorded at
   Part 7E and the open platform items in `docs/BACKLOG.md`. Released in `v3.10.0`.
   - **Part 9B.1**, long-term learner data storage and sync (below): recorded 2026-12-21; not
     started. Its place in the order is the owner's decision.
3. **Part 9C**, external curriculum benchmarking and a comprehensive educational gap analysis. It
   starts from `docs/FUTURE_CONTENT_REQUIREMENTS.md` and the open content findings of Part 9A.
4. **Part 9D**, teaching quality, worked examples, interactive visual learning and external
   educational content.
5. **Part 9E**, the practical Java engineering academy: executable exercises, debugging,
   refactoring, testing and progressive coding labs.
6. **Part 7C**, Staff Engineering, technical leadership and organisational decision-making
   (`docs/PART7C_PROPOSAL.md`).
7. **Part 9F**, independent learning validation and real learner evaluation.
8. **Part 10**, personal knowledge library: books, external resources, personal notes and
   continuous learning.

**Reordering, stated.** Part 7C was the next postponed part; it now follows 9A to 9E, because
the evidence model, platform and content parts are foundations it builds on. Validation with
real learners (9F) comes after the content it would validate. Nothing earlier is dropped: the
unfinished items of earlier parts (manual and cross-device checks of 6.1, 8.1 and 8.3, macOS lab
verification of 7E, the open BACKLOG items) stay open and are not marked done by this order.
Each part needs its own specification and approval; none of 9B to 10, nor 7C, is started in 9A.
Part 9B was specified and authorised by the owner on 2026-12-20, built the same day and released in
`v3.10.0` on 2026-12-21 (`docs/PART9B_REPORT.md`); 9B.1, 9C to 10 and 7C are not started.

## Part 9B.1 — Long-Term Learner Data Storage and Sync

**Status.** Recorded by the owner on 2026-12-21; needs a specification and approval; not started.

**Why.** The cloud snapshot is capped at 5 MiB (PERF-014), about 10,000 answers. Past it, sync stops
with a clear message, the history stays complete on the device and exportable, and the last valid
cloud copy is kept (tested in Part 9B). The owner's decision: the complete learner history must be
preserved; nothing may be truncated, discarded or aggregated away to fit a limit. The limit and the
snapshot format were not changed in `v3.10.0`.

**Future scope:**

- the sizes of actual stored snapshots, measured;
- lossless compression;
- incremental synchronization;
- chunked or partitioned history, where justified;
- storage limits;
- export and import compatibility;
- recovery and backup behaviour;
- migration safety;
- cross-device integrity;
- long-term scalability;
- operational cost.

## Part 8.0 and Part 8.1 — Coach Context, Curriculum Discovery and the External AI Coach

**Purpose.** Personal guidance from the learner's own AI client, without the Academy paying for inference: a
sanitized summary of the learner's progress and a read-only connector to the real curriculum.

**Part 8.0: done.** `docs/PART8_0_REPORT.md`.

- The coach context builder and the export on the Coach page (`257d18a`).
- The curriculum catalogue (1,499 entries), bounded search and spoiler-separated sections (`8ca8305`).

**Part 8.1: in production for the owner; closure in progress.** `docs/PART8_1_REPORT.md`, `docs/PART8_1_CLOSURE.md`.

- P8.1.0 to P8.1.3 are committed (`36e7b9c`, `dd620dc`, `be2f267`, `a6e5c60`): the `academy-mcp` Edge Function
  with 11 read-only tools, the authorization gate (verdict PASS on the local stack), opt-in sharing, and the
  connection experience.
- P8.1.4 ran the full regression, the coaching-quality pack and the performance comparison, and wrote the production
  change set (`docs/PRODUCTION_CHANGE_SET_8_1.md`), `docs/INDEPENDENT_DEPLOYMENT.md` and a tested rollback script.

**Production (2026-12-13).** The owner applied the change set (`docs/PRODUCTION_CHANGE_SET_8_1.md`, steps 1 to 8)
and ran Claude acceptance with Claude web: A (after switching the client to `client_secret_post`), C, D, E, F, I and J
pass; H passes with the corrected criterion. The closure adds the concept-only search fix, re-query rules in the
protocol, the spoiler modes and the learner's grant management.

**Not done.**

- Acceptance B (consent page content) and G (revocation), the delayed mobile sync check (step 8e) and the
  fresh-browser check: owner-operated, pending.
- Released in `v3.4.0` (2026-12-13).
- The next objective is sustained use for learning, not more platform. Since then, Part 8.2 was released
  (`v3.5.0`) and Part 8.3 was released (`v3.6.0`); 7A and 7C are not started.

## Part 8.2 — Guided Learning Experience

**Purpose.** Make the Academy easy to follow day to day without removing anything: a short guided menu, a Home
that says what to continue, continuity after every activity, focused study, plain progress counts, discovery
by intent and a copyable handoff to the learner's own AI coach. Plan: `docs/PART8_2_PLAN.md`; architecture:
`docs/GUIDED_LEARNING_ARCHITECTURE.md`; report: `docs/PART8_2_REPORT.md`.

**Built.**

- P8.2.1, guided menu and Home (`9925c74`);
- P8.2.2, optional getting-started guide (`a60448a`);
- P8.2.3, next steps, Back to Today and concept journeys (`2d6b5b3`);
- P8.2.4, study bar, focus layout and lesson resume (`6daf288`);
- P8.2.5, My Progress counts and discovery (`8858a7f`);
- P8.2.6, Copy for my Coach (`2604c90`);
- P8.2.7, acceptance journeys, performance, screenshots and documentation (`4c4f584`);
- release `v3.5.0` (`c29756d`), approved by the owner on 2026-12-13.

**Not done.** The owner's own use of the guided menu on their data, which decides whether new devices start in it.
Journeys J and L (sync and sharing) were added and run on the local stack after the release (P8.3.0); both pass.

## Part 8.3 — AI-assisted Study Plans

**Purpose.** Let the learner's own AI coach propose a 7- or 14-day plan that the Academy checks against its content
and records, the learner adjusts and adopts, and Today follows within its own priorities. The Academy stays the only
source of evidence; nothing is sent to an AI service. Plan: `docs/PART8_3_PLAN.md`; contract:
`docs/AI_STUDY_PLAN_CONTRACT.md`; architecture: `docs/AI_STUDY_PLAN_ARCHITECTURE.md`; guide for coaches:
`docs/AI_STUDY_PLAN_GUIDE.md`; report: `docs/PART8_3_REPORT.md`.

**Built.**

- P8.3.0, Part 8.2 checks after the release, Journeys J and L, the plans (`765dbf9`);
- P8.3.1, the proposal contract, validation and educational warnings (`0453a3f`);
- P8.3.4, data version 6 for the adopted plan, owner-approved (`d2f286f`);
- P8.3.3, the adopted plan in the daily plan (`d3bb913`);
- P8.3.2, the Study plan page (`fbed955`);
- P8.3.5, the guide for coaches and the cross-device test (`4fce73f`);
- P8.3.6, the plan review with a copy for the coach (`8697c8e`);
- P8.3.7, regression, performance and documentation (`c06e266`);
- release `v3.6.0` (`b027191`), approved by the owner on 2026-12-14.

**Not done.** Owner acceptance X (a real Claude proposal adopted) and the production cross-device check. Coaching
guide version 4 was deployed on 2026-12-14 during Part 7A (`docs/PRODUCTION_CHANGE_SET_8_3.md`).

## Part 7E — Cloud, DevOps and Platform Engineering

**Status.** Authorised by the owner on 2026-12-14, after the `v3.7.0` release; packages P7E.0 to P7E.10
(`docs/PART7E_PLAN.md`). Released in `v3.8.0` on 2026-12-17. Part 7C and the content-loading
maintenance phase (now part of 9B) are not started; Part 9A was released in `v3.9.0`.

**Built so far.** 14 lessons, 52 questions (about three quarters not multiple choice), 12 new concepts,
the observability platform design (the 20th), 18 glossary terms, the `cloud-platform-engineering`
specialization and the `cloud-platform-lab` project with eight local labs (`docs/CLOUD_PLATFORM_CURRICULUM.md`).
Content had two rounds of second-model review against fetched documentation (no human review).

**Verified.** All eight labs on a GitHub Actions Linux runner, each lab on its own runner, in CI run
49423425804: every reference test passed, every starter failed and all 29 incorrect variants were rejected
by their named tests (`projects/cloud-platform-lab/verification.json`). An earlier passing run (49402273774)
was not accepted: a check of its record against the variants' logs found one lab 4 variant rejected for the
wrong reason. Eight runs failed or were superseded; each
failure, its cause and its fix are in `docs/INFRASTRUCTURE_LAB_VERIFICATION.md`. The lab 5 reference
pipeline ran as a real GitHub Actions workflow: build and test through the pull request (run 49336799938),
and all four jobs on `main` after the merge (run 49502241500), publishing only to the runner's own registry and
rendering, not applying, the staging manifest.

**Windows.** All eight labs ran on Windows 11 through Docker Desktop on WSL 2 (cgroup v2) on 2026-12-15 and
2026-12-17: every starter failed and all 29 variants were rejected by their named tests; 406 of 407 reference
test cases passed, the exception being lab 2's report, whose reference sizes were measured on Linux. Docker
Desktop's own CLI must come first on `PATH` (a Chocolatey shim left `docker logs -f` running).

**Merged.** Into `main` with the owner's approval on 2026-12-15 (pull request #1, merge commit `894ed12`).
**Released.** `v3.8.0` on 2026-12-17, with the owner's approval: pull request #2 (Windows results and
documentation, `80e0032`), release commit `0913dd0`, tag run 50160984265.
**Not done.** macOS is not verified.
No paid or real cloud resource is used.

## Part 7A — Advanced System Design scenarios

**Status.** Built on 2026-12-14 under the owner's Part 7A brief, packages P7A.0 to P7A.9
(`docs/PART7A_PLAN.md`). The report is `docs/PART7A_REPORT.md`. Accepted by the owner and released
in `v3.7.0` (release commit `3dba41a`).

**Delivered.**

- 19 design scenarios (3 new, non-financial: multi-region ferry reservations, a multi-tenant
  fleet SaaS, an enterprise identity platform); 12 carry the Studio layer, against 4 at the start.
- Five lessons (sagas, multi-region trade-offs, architecture styles, storage selection, API
  evolution), 17 questions and 3 registry concepts; every design assessed by at least two concepts.
- Coaching guide v4, deployed by the owner on 2026-12-14 and verified (`guideVersion: 4`, 401 without a token).

**Not done.**

- Wave 2 (observability, search, feature flags) was not built: observability is deferred to
  7E, search is partly covered by the storage lesson, feature flags are the next candidate.
- Seven basic designs remain without the Studio layer.

## Part 7B — Advanced Production Incident scenarios

**Purpose.** Deeper incidents and an incident-leadership layer, using the Incident Lab contract.

**Status.** Delivered in packages P7B.0 to P7B.7 (`docs/PART7B_PLAN.md`), accepted by the
owner and released as `v3.3.0`. The report is `docs/PART7B_REPORT.md`. It covers:

- the six basic incidents, now enriched;
- six new incidents, so the catalogue has 16 incidents and all are enriched;
- an optional, self-assessed leadership rehearsal on five incidents, which is never scored;
- the prerequisite teaching: 6 lessons, 15 questions, 3 registry concepts and 1 Code Lab exercise.

**Released** as `v3.3.0`, a compatible minor release:

- release commit `8244f6a`, which sets the version to 3.3.0;
- annotated tag `v3.3.0` at `8244f6a`, and its GitHub release
  https://github.com/KostasVam/senior-backend-academy/releases/tag/v3.3.0;
- CI run 48993443943 on `main`: check, cloud, projects and deploy succeeded;
- Settings on the deployed site shows "Version 3.3.0", checked in Edge.

**Not done.**

- Deferred by the owner: the DNS failure, signing-key rotation outage, silent data corruption and
  further security incidents.
- Not delivered: the multi-team leadership case study.
- Not scored, by owner decision: leadership work.

These are in `docs/BACKLOG.md`.

## Part 7C — Staff Engineering and Technical Leadership Lab

**Status.** Postponed by owner decision, not cancelled. It comes after Part 7A.

**Purpose.** Practice for Staff-level work that the Staff engineering extension today covers
only through questions and project reviews: strategy, written decisions, influence, risk and
migration planning.

**Constraint.** It must not infer Staff-level competence from completed activities.

## Part 7D — Advanced Performance, Reliability and Architecture

Deeper material on performance analysis, reliability engineering and architecture evolution.
The deferred project and visualizer candidates in `docs/BACKLOG.md` are its natural inputs.

## Part 9A — Assessment Integrity and Learning Evidence

**Status.** Authorised by the owner on 2026-12-19; milestones P9A.0 to P9A.15
(`docs/PART9A_PROGRESS.md`). Merged into `main` with the owner's approval on 2026-12-19 (pull
request #5, merge commit `9c2749c`, CI run 50535628980 with the deploy). Released in `v3.9.0`:
release commit `aa7aaa2` (CI run 50539996554, deploy included; the live site reports `appVersion`
3.9.0), tag run 50544026961. Coaching guide v5 deployed on 2026-12-19 and verified.

**What it does.** One classification of every attempt (assistance, method, correctness), one
definition of "shown", objective coverage and the latest answer per objective in Demonstrated,
retention measured from the current demonstration, honest diagnostic conclusions, study plan
and goal fixes, and the Coach guide's evidence semantics (v5, deployed).
Findings and their status: `docs/ASSESSMENT_INTEGRITY_AUDIT.md`; the model:
`docs/LEARNING_EVIDENCE_MODEL.md`; the inventory: `docs/ASSESSMENT_COVERAGE_REPORT.md`.

**Not done.** No human review. Content gaps found (weak mappings, single-item objectives, one
essential objective resting on a single draft item) are for Parts 9C to 9E. Coach context schema
v2 and the AI-033 review/new allocation are owner-approved Part 9B work, built in Part 9B
(`docs/PART9B_REPORT.md`; schema v2 deployed and released in `v3.10.0`).

