# Part 6.2 report: Senior, Lead and Staff competency coverage audit

**Status.** Part 6.2 is an audit. It changed no application code, content, learner data, cloud
configuration or project artifacts. No Part 7 work has started. Part 7 begins only after the owner
reviews this audit and approves a separate implementation specification.

## Release and audited commit

**Release.** `v3.1.0` was released at `10263dc` (CI run 48825098164, all four jobs green). It is
published as a GitHub release and verified on the live site:

- Settings shows "Version 3.1.0";
- `connect-src 'self'`;
- Cloud sync is "Not available on this site".

Production synchronisation is not configured. The Part 6.1 report was reconciled in `6998c56`.

**Audited content.** The content is that of `v3.1.0`: `git diff 10263dc HEAD -- src projects
build` is empty, and the inventory was generated at that content. The project fingerprint check
(`git diff 9a4883a -- projects build/projects.ts build/archive.ts scripts/projects.ts`) is empty.

**Counts recalculated at that content** (`audit/competencies/generated/inventory.json`): 1,371
entries, of which 27 are aggregators.

| Resource            | Count             |
| ------------------- | ----------------- |
| Questions           | 795               |
| Concepts            | 175               |
| Flashcards          | 126               |
| Primers             | 77                |
| Lessons             | 43                |
| Exercises           | 29                |
| Designs             | 16                |
| Visualizers         | 12                |
| Comparisons         | 14                |
| Incidents           | 10                |
| Projects            | 6, with 41 stages |
| Specializations     | 11                |
| Interview scenarios | 5                 |

The questions break down by difficulty as 146 foundational, 331 intermediate, 244 advanced and
74 expert. A project's specification, starter and reference count as one project. Specializations,
paths and the track count as aggregators, not as content.

## What was produced

| Artefact                                                                                                         | Content                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `audit/competencies/sources.json`, `docs/COMPETENCY_FRAMEWORK.md`                                                | 11 external sources with access status and reuse terms; synthesis of seniority dimensions; role matrix; disagreements between frameworks |
| `audit/competencies/` (`schema.ts`, `families.json`, `competencies/`, `mappings/`, `gaps/`, `inspection/`)       | 18 families, 165 competencies (81 essential), 1,584 mappings, 112 gaps, 10 inspection records                                            |
| `scripts/audit-competencies.ts` (`npm run audit:competencies [-- --check]`)                                      | Inventory, candidate relationships, validator, generated sections; part of `npm run check` and of the CI `check` job                     |
| `docs/SENIOR_STAFF_COVERAGE.md`                                                                                  | Main coverage report, with generated tables                                                                                              |
| `docs/SYSTEM_DESIGN_COVERAGE.md`, `INCIDENT_COVERAGE.md`, `PROJECT_COVERAGE.md`, `STAFF_ENGINEERING_COVERAGE.md` | Detailed audits, candidate evaluations, target reassessments                                                                             |
| `docs/COMPETENCY_GAPS.md`                                                                                        | Generated gap register                                                                                                                   |
| `docs/PART7A_PROPOSAL.md` to `PART7D_PROPOSAL.md`                                                                | Proposals (validated to cite exactly the gaps of their phase)                                                                            |
| `docs/HOW_TO_USE_THE_ACADEMY.md`                                                                                 | Daily-use guide, checked against the routes and code                                                                                     |
| `docs/BACKLOG.md`                                                                                                | Workflow findings, and the gaps assigned to the backlog                                                                                  |

## Method and its limits

**Who did the work.** Nine model audit groups did the semantic audit:

- six by family group;
- one each for designs, incidents, and projects with tracks.

Each group read resource bodies, recorded its method in `inspection/`, and wrote mappings with
justification and limits.

**What "read" means.**

| Resource                                                      | How it was read                                                                                                                                                                       |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Designs, incidents, projects, tracks and leadership questions | Read in full or at excerpt depth for every item                                                                                                                                       |
| Questions in the technical modules                            | Excerpt-level for most groups: prompt, explanation, model answer and rubric up to a length limit. Every expert and every open question was read, plus a stratified sample of the rest |

**What was not read.**

- 98 of 795 questions;
- 42 of 126 flashcards;
- 20 of 175 concepts;
- 4 of 77 primers;
- 1 of 43 lessons.

Those are not cited as evidence. 106 of 165 competencies rest on a sample and are marked `sampled`.

**Bias.** The family groups did not read designs, incidents or projects. Their gaps were then
reconciled against the groups that did. That reconciliation was incomplete, and the independent
review found it (see below).

**What this audit is not.** It does not claim an exhaustive review, a human review, measured
interview frequency or a completion percentage.

## Consolidation and corrections

### Before the review

- **Duplicate competencies.** Four were merged when the catalogue was built:
  - `C-SD-ASYNC-IDEMPOTENT-FLOWS`
  - `C-PERF-DB-ACCESS-PERFORMANCE`
  - `C-TEST-PERFORMANCE-TESTING`
  - `C-TEST-CONCURRENCY-TESTING`
- **Withdrawn gaps.** Five gaps were withdrawn because the projects implement what they called
  missing:
  - `GAP-MSG-RELIABILITY-IMPLEMENTATION`
  - `GAP-CONC-NO-IMPLEMENTATION`
  - `GAP-DIST-IDEMPOTENCY-IMPLEMENTATION`
  - `GAP-FWK-NO-EXERCISE-LEVEL-PRACTICE`
  - `GAP-DB-CONCURRENCY-IMPLEMENTATION`
- **Merged gaps.** Thirteen duplicate gaps were merged into a keeper, with the absorbed text kept
  in the keeper's evidence:
  - the track-level gaps for replication, DDD and hexagonal, asyncio, Hibernate, Spring
    propagation and Staff writing;
  - JVM tuning;
  - project test authoring and project security;
  - incident command;
  - instrumentation;
  - review practice;
  - the Staff quality programme.

  The result is 130 gaps reduced to 112.

- **Prerequisite dependencies.** These were added between teaching gaps and the scenarios that
  need them, so a concept comes before its scenario. Examples:
  - the replication incident depends on the failover teaching;
  - the identity design depends on OAuth and key rotation;
  - profiling practice depends on profiling teaching.
- **Staff expectations.** The expectations of five Staff competencies were rewritten because they
  described Lead-level work: build versus buy, portfolio, risk and reliability, adoption, and
  organizational communication.

### Independent model review

**The reviewer.** A separate model agent (Opus), not briefed with the audit's conclusions, reviewed:

- the framework;
- the catalogue;
- 31 mappings against resource bodies;
- 18 gaps, by trying to falsify them in the content;
- the prioritization and the proposals;
- 18 statements of the guide, against the code.

This is a model review. **No human has reviewed the audit.**

**What it found.** The findings are 8 major, 15 minor and 2 notes. The 31 mappings and 18 gaps
recorded as correct and the 18 guide statements were confirmed. It found no claim of exhaustive
review, human review, certification or a completion percentage.

| #     | Finding                                                                                                                                                                     | Correction                                                                                                                                                                                              |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `GAP-CONC-CONCURRENCY-TESTING` was false as a missing topic: four projects force and explain races                                                                          | Narrowed to "the learner never authors a concurrency test; deterministic interleaving not taught"; states A, B and F raised to introduced                                                               |
| 2     | `GAP-DB-MIGRATION-PRACTICE` was overstated: `rest-api/schema`, `ch-v2-migration` and five design injections rehearse migrations                                             | Narrowed to the missing concept and the unobserved lock-queue failure (type G6); evidence rewritten. E raised to implementation (partial). Still high: essential, and the prerequisite of two scenarios |
| 3     | Coverage states were not reconciled with cross-cutting mappings (21 mapped dimensions marked missing or n/a; 15 implementation mappings on competencies marked "mentioned") | Four rules added to the validator (below); data corrected                                                                                                                                               |
| 4     | Staff coverage was inflated on five competencies                                                                                                                            | Portfolio, adoption, risk and reliability, modernization and developer productivity lowered to introduced; on re-review, cost and organizational communication as well                                  |
| 5     | Recognition items were counted as independent recall (C)                                                                                                                    | 166 C tags removed from closed questions; the validator now rejects them                                                                                                                                |
| 6     | `C-DEL-MIGRATION-ROLLOUT` had E = implementation from a resource whose limit denies it                                                                                      | E removed from that mapping; state set to mentioned                                                                                                                                                     |
| 7     | `GAP-SEC-TENANT-ISOLATION` was overstated (fragments exist in a design, a question and a primer), and the tenant strand lacked a dependency                                 | Narrowed to fragmented teaching; evidence and inspected resources rewritten; dependency added from the 7D stage; strand order stated in 7A                                                              |
| 8     | Documents cited this report before it existed                                                                                                                               | This report                                                                                                                                                                                             |
| 9–10  | Cross-family overlaps and broad competencies were not acknowledged                                                                                                          | Listed under "Catalogue limits" in the coverage report, for the next catalogue revision                                                                                                                 |
| 11    | The role matrix treated Lead as a level                                                                                                                                     | Lead column redefined as a role that can co-occur with Senior; time horizons marked illustrative                                                                                                        |
| 12–14 | Overstated claims ("all 23 staff lines", "never reviews others' designs", "no learner designs locking")                                                                     | Reworded; the exceptions are named                                                                                                                                                                      |
| 15    | `C-DEL-OWNERSHIP` F was inflated                                                                                                                                            | Lowered to introduced                                                                                                                                                                                   |
| 16–17 | Proposal inconsistencies and unsupported bounds; phase dependencies running both ways; expand and contract taught in two gaps                                               | 7A wording and bounds fixed; cross-phase order stated (below); expand and contract given a single home in `GAP-DB-MIGRATION-PRACTICE`; the PGlite hedge removed                                         |
| 18–19 | Guide: the delayed-evidence rule was wrong (it is a week, not 18 hours); an unnamed reference                                                                               | Both fixed                                                                                                                                                                                              |
| 20    | Framework provenance inconsistencies                                                                                                                                        | Path and NIST status fixed; family sources narrowed to topic boundaries                                                                                                                                 |
| 21    | The "inspected" label versus excerpt reading                                                                                                                                | "Inspected" redefined to what was done: every resource read at least as an excerpt of prompt, answer and rubric, cut at a stated length limit                                                           |
| 22–23 | "checked against a rubric" overstated grading; an unsupported claim of interview frequency                                                                                  | Reworded to "self-assessed"; the claim removed                                                                                                                                                          |
| 24    | Notes (a third profiler mention; title precision)                                                                                                                           | Applied                                                                                                                                                                                                 |

**Rules added to the validator** after finding 3. `npm run audit:competencies` now rejects:

- E (implementation) from anything but a project or exercise;
- E recorded as implementation without such a mapping, or the reverse;
- C from a closed question (single, multi, boolean, matching, ordering, line-select or numeric);
- a mapped dimension whose state is missing or not applicable;
- a strong state (taught, assessed, practised or implementation) with no semantic mapping on
  that dimension.

The mechanical corrections made 258 changes, each logged with its rule. Among them:

- 17 states lowered because no mapping supported them;
- 6 E states raised where an independent project or exercise maps to the competency.

The re-review then reverted two of the six E upgrades and restored three lowered states (see "Re-review outcome"). Four E upgrades remain, each a partial implementation whose mapping records its limits.

**Fallback dimension.** Where removing C left a closed question with no dimension, D (applied reasoning) was assigned as a fallback. That D was not checked item by item. The 60 mappings concerned carry a note saying so in their limits, and no coverage state depends on them alone.

## A. Senior Backend Engineering

**Well supported.** 34 competencies meet all four of these conditions:

- substantively taught (A);
- independent recall assessed (C);
- applied reasoning assessed (D);
- either implementation (E) or realistic diagnosis (F).

They include:

| Area                      | Competencies                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Messaging                 | Delivery semantics, idempotent consumers, partitions and ordering, outbox and inbox, retry and poison messages, backpressure and lag |
| Data                      | Transaction invariants, relational modelling, Spring transaction propagation                                                         |
| Runtime                   | JVM execution and memory, GC behaviour, thread-dump saturation                                                                       |
| HTTP and APIs             | HTTP semantics, API contract design, connection pooling                                                                              |
| Resilience and operations | Resilience patterns, timeouts and retries, incident mitigation, observability signals                                                |
| Correctness               | Idempotent operations, financial correctness                                                                                         |
| Foundations               | Complexity, data structures, SQL querying                                                                                            |

The full list is derivable from `competencies/*.json`.

**Essential competencies that are missing.** None is wholly missing: every one of the 81 has some
teaching and assessment, which is why no gap is critical. 32 of the 81 carry at least one high
gap. The essential weaknesses with no adequate coverage are:

- failover and promotion (`GAP-DB-FAILOVER-PROMOTION`, medium);
- CPU profiling (`GAP-PERF-CPU-PROFILING`, high);
- tenant isolation as a method (`GAP-SEC-TENANT-ISOLATION`, high);
- key rotation (`GAP-SEC-KEY-ROTATION-NOT-TAUGHT`, high);
- network diagnosis from tool output (`GAP-NET-DIAGNOSIS-EVIDENCE`, high).

**Tested but not sufficiently taught (G2): 6 gaps.**

- `GAP-SEC-OAUTH-OIDC-THIN`
- `GAP-SEC-KEY-ROTATION-NOT-TAUGHT`
- `GAP-SEC-ATTACK-CLASSES-NOT-TAUGHT`
- `GAP-ARCH-MODERNIZATION-CONCEPTS`
- `GAP-CSF-FREQUENCY-SKETCHES`
- `GAP-TRACK-MVCC-INTERNALS`

**Where implementation practice is weak.** E holds for 38 of 120 applicable competencies, many of
them partially. The gaps are:

- writing tests (`GAP-TEST-WRITE-TESTS-NO-PRACTICE`);
- security in code (`GAP-SEC-NO-EXECUTABLE-PRACTICE`);
- profiling (`GAP-PROJECT-PROFILING`);
- tracing and structured logging (`GAP-PROJECT-TRACING-LOGGING`);
- locking design in questions (`GAP-CONC-LOCKING-DESIGN-ASSESSMENT`);
- schema design (`GAP-DB-SCHEMA-DESIGN-PRACTICE`);
- index design against real plans (`GAP-DB-INDEX-PLAN-HANDS-ON`).

**Improve existing resources first.** In this order:

1. Enrich four basic designs: job scheduler, rate limiter, payment processing, idempotency service.
2. Enrich the six basic incidents.
3. Extend `lru-cache/metrics` with a measured GC and JFR experiment.
4. Add a tenant-isolation stage to `rest-api`.
5. Add open questions where independent recall rests on recognition items only.

## B. Lead Engineering

**Technical ownership and decisions.** These are taught and assessed through 20 leadership
questions (17 open with rubrics), project ADR tasks and the four Studio decision sets. The states
are mostly A taught, C and D assessed, I assessed. The learner narrates; the learner does not
write the artefacts:

- RFCs (`GAP-LEAD-RFC-WRITING`, high);
- stakeholder notes (`GAP-LEAD-STAKEHOLDER-NOTE`, high);
- review feedback (`GAP-LEAD-FEEDBACK-PRACTICE`);
- a full design review (`GAP-LEAD-ARCH-REVIEW-PRACTICE`).

**Delivery and cross-team coordination.**

- Sequencing and migration rollout are practised in designs.
- Estimation, risk ranking and slicing are assessed but never produce a plan
  (`GAP-DEL-PLANNING-EXERCISES`).
- Cross-team dependencies and shared ownership are narrated only
  (`GAP-LEAD-DEPENDENCY-OWNERSHIP`).

**Can be rehearsed.** Written decisions, disagreement handling, stakeholder communication,
review, incident leadership (once `GAP-INCIDENT-LEADERSHIP-LAYER` exists) and planning artefacts.

**Needs workplace experience** (dimension J, external in all 93 applicable competencies):

- mentoring outcomes;
- actually resolving disagreement between real people;
- running an incident;
- owning on-call health;
- the effect of one's influence.

## C. Staff Engineering

**Substantive support.** Build versus buy and standards are taught and assessed at reasoning
level.

**Short-form assessment only.** These are introduced, with assessment at team or Senior scope:

- modernization;
- organizational communication;
- portfolio;
- risk and reliability (written answers assessed);
- adoption;
- cost;
- developer productivity.

**Missing strategic and written activities.**

- Technical strategy (`GAP-STAFF-STRATEGY-WRITING`, high).
- Organizational constraints (`GAP-STAFF-ORG-CONSTRAINTS`, high).
- An adoption plan (`GAP-STAFF-ADOPTION-PLAN`, high).
- An RFC.
- A roadmap and risk register (`GAP-STAFF-MODERNIZATION-LEADERSHIP`, `GAP-DEL-PLANNING-EXERCISES`).
- Platform strategy.
- Cost analysis.
- Portfolio across teams.
- Systemic risk across incidents.

**What the Academy cannot assess** (`GAP-STAFF-WORKPLACE-EVIDENCE`, outside scope):

- organizational influence;
- sustained responsibility;
- adoption across teams;
- business impact;
- mentoring outcomes;
- real leadership competence.

Most of the 23 staff rubric lines are single-team in scope. The audit did not relabel questions.

**What the Staff Engineering Lab should contain** (`docs/PART7C_PROPOSAL.md`).

- **One shared written-exercise format:** brief, draft, rubric with several defensible answers,
  annotated reference, reflection. Drafts stay local and the app grades nothing.
- **First release:** six cases in one fictional company, ordered by scope:
  1. architectural disagreement;
  2. cross-team database ownership;
  3. replacing a legacy platform;
  4. standardising reliability;
  5. multi-region disaster recovery;
  6. a three-year strategy as capstone.
- **Second release:** cost, productivity, build versus buy across teams, portfolio, and an
  internal developer platform.
- Every case states what only workplace evidence can show.

## D. Content expansion

**System designs to add.**

- High: multi-region, multi-tenant, identity and access.
- Medium: observability platform, search and indexing.
- Medium to low: feature flags and configuration rollout.
- Deferred: six candidates.
- Turned into extensions of existing designs: four.

**The design target.** The audit supports up to 22 designs (16 plus 6), not 32. Any further design
needs a gap found by a later audit. Unassigned capacity is not a list of scenarios.

**Designs to enrich.** All twelve basic designs lack the Studio layer
(`GAP-DESIGN-BASIC-NOT-ENRICHED`, high). Start with the job scheduler, rate limiter, payment
processing and idempotency service, and add migration follow-ups and concept links while doing so.

**Incidents to add.** Nine candidates in three waves. Wave 1: thread-pool starvation, Kafka hot
partition, lease expiration. Wave 2: migration lock queue, breaking event schema (the silent
variant), stale reads after failover. Wave 3: silent data corruption, key rotation, DNS.

- **The incident target.** 19 is a ceiling. Stopping after wave 1 or wave 2 gives 13 or 16
  incidents.
- **After wave 3.** A Python-stack incident and an ambiguous-evidence incident would widen the set
  beyond its current pattern: all ten existing incidents are on a Java stack, with single causes,
  and seven are triggered by a release.

**Incidents to enrich.** The six without the lab layer, plus a leadership layer built once
(`GAP-INCIDENT-LEADERSHIP-LAYER`, high).

**Visualizers justified.** At most two (consistent hashing, thread-pool saturation). Of the 16
candidates, the others are better served by code, experiments or incidents
(`docs/PROJECT_COVERAGE.md` section 4).

- **The visualizer target.** The target of 12 new visualizers is not supported.

**Projects to add eventually.** Only the double-entry ledger, and only after a ledger Code Lab
exercise (`GAP-TRACK-FINANCIAL-CAPSTONE`, backlog). The other nine candidates are better served by
exercises, challenges or project extensions. The job orchestrator is deferred.

- **The project target.** The target of 16 is not supported.

**Foundational gaps to address.** These come before the scenarios that depend on them:

- migration concept;
- failover and promotion;
- OAuth and OIDC;
- key rotation;
- tenant isolation;
- CPU profiling;
- modernization concepts;
- the persistence context;
- performance method.

**Redundant proposals.** These candidates overlap an existing design or project and should not be
built separately:

- vessel tracking (duplicates `satellite-telemetry`);
- earth-observation processing;
- CDC outbox as a project;
- HashMap and profiling as projects;
- distributed cache, workflow engine and data migration as new designs;
- most visualizer candidates.

Inside the register, expand and contract had two homes; it now has one.

## E. Practical learning

`docs/HOW_TO_USE_THE_ACADEMY.md` holds the detail, using the real routes and labels. In short:

**What an experienced engineer opens first.** The diagnostic (20, 40 or 60 questions). Then Today
with the defaults, and Foundations' "Test out of the foundations" for the domains the diagnostic
flags.

**Daily study.** Accept Today's plan: repair and due reviews first, then new material within the
chosen minutes. The guide does not claim this routine is scientifically optimal. It is how the
planner is built.

**Balancing theory and practice.** Use Today's "Theory and practice" setting and a weekly project
block. Count lessons, visualizers and projects as practice. Evidence comes from independent
answers.

**Interview preparation.** Set the interview date, which caps review intervals and adds rehearsal
in the last week. Do one mock interview of 30 to 60 minutes a week. Prepare Story Bank stories in
90 to 180 seconds, and use the Studio in Interview mode.

**Long-term Senior-to-Staff development.**

- Follow a specialization's stages.
- Use the Studio and the Incident Lab for judgment.
- Keep the Story Bank current from real work.
- Treat the Academy as rehearsal. Staff readiness is shown at work, not here.

**Known weaknesses of the learning workflow.** These come from the expert inspection recorded in
BACKLOG; they are not learner research.

- Foundations can be crowded out.
- Goals and specializations are easily confused. The planner ignores a goal's track.
- Evidence depends heavily on the question bank.
- There is little written practice.

## F. Recommended next steps

**Recommended order.** Phase dependencies run in both directions, so the order is by prerequisite,
not by phase letter.

1. **Shared prerequisites, small items from several phases:**
   - migration concept (7B);
   - failover and promotion (7A);
   - OAuth and OIDC (7A);
   - key rotation (7B);
   - tenant-isolation teaching (7A);
   - CPU profiling (7D);
   - modernization concepts (7D);
   - tracing and logging in one project stage (7D).
2. **Part 7D executable practice:** writing tests, the security stage, profiling, locking
   questions. This has the widest effect on Senior competencies and needs no new scenarios.
3. **Part 7B:** the leadership layer and enrichment of the six incidents, then wave 1 and wave 2.
4. **Part 7A:** enrich four designs, then multi-region, multi-tenant and identity.
5. **Part 7C:** the shared written format and the first six cases. Case 3 needs the modernization
   concepts. Case 4 needs the leadership layer.

The owner may prefer 7C earlier. It has few prerequisites apart from cases 3 and 4.

**Proposed release scope.** One Part at a time, each behind its own specification and
verification. The registers and the validator are re-run at each release to measure the change.

**Deferred content.**

- Six design candidates.
- Wave 3 incidents beyond verification capacity.
- Fourteen visualizer candidates.
- Nine project candidates.
- The second release of Staff cases.
- The twelve backlog gaps.
- `GAP-TRACK-MVCC-INTERNALS`.

**Remaining uncertainties.**

| Uncertainty                                                                                 | Why it matters                               |
| ------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 106 of 165 competencies are marked sampled; the others rely partly on excerpt-level reading | 98 questions and 42 flashcards were not read |
| Cross-family overlaps count coverage twice                                                  | Affects the dimension tables                 |
| Four E upgrades are partial implementations                                                 | See each mapping's limits                    |
| Priorities are the auditors' judgment                                                       | Not checked against learner data             |
| The workflow findings are expert inspection                                                 | Not observation of learners                  |
| External framework pages may change                                                         | Pages were read on 2026-12-11                |

**Decisions required from the owner.**

1. Approve, change or reject the Part 7 order above, or choose a different first Part.
2. Accept the reassessed targets in place of 32, 19, 12 and 16: up to 22 designs, a verified 13 to
   16 incidents with 19 as a ceiling, at most 2 visualizers, and 1 conditional project.
3. Decide whether the Staff Lab may store written drafts in learner data. This affects export,
   sync and the 5 MiB snapshot.
4. Decide whether the cross-family overlaps should be merged in a catalogue revision before Part
   7, which would change the coverage tables.
5. Decide whether the sampled technical families (CSF, LANG, CONC, DIST, MSG, NET, SD, and
   most of DB and ARCH) should be read in full before Part 7 relies on them.
6. Separately from Part 7: configure production sync (Supabase and GitHub OAuth), which remains
   outside Part 6.2.

## Verification

**Local checks run on the corrected tree.** All passed:

- `npm run check`: type check, lint, 1,533 unit tests, content validation, the audit validator,
  build;
- `content:exercises`: 16 SQL and 13 Python exercises;
- `content:snippets -- --no-skip`: 83 passed, none skipped;
- `content:report -- --check`;
- `content:projects`;
- `npx playwright test`: 85 passed, 6 skipped.
- `npm run audit:competencies -- --check`: 0 errors.

**CI.** Pushes run CI in full: there are no workflow path filters. The `projects` job's artifact
step is path-aware and is skipped when no project path changes. On these audit and documentation
commits it was not executed afresh, and the project fingerprints are unchanged.

**Unchanged by this Part:**

- learner progress and assessment behaviour (no change under `src/`);
- security headers and the cloud configuration.

## Re-review outcome

The same reviewer re-checked the corrections against the working tree.

**Resolved.**

- Findings 1, 3, 6, 9 to 20 and 22 to 24.
- Finding 4, for the five named competencies.
- Finding 5, but over-corrected; see "Corrected after the re-review" below.

**Partly resolved: findings 2, 7 and 21.**

- Stale evidence sentences remained in findings 2 and 7.
- The type of finding 2 was wrong.
- Finding 7 did not list the newly cited resources.
- The first rewording for finding 21 claimed that prompts were read in full.

**E upgrades.**

- Defensible as partial: schema migration, equality and hash contracts, schema evolution, and
  secure coding.
- Not defensible: hashing and partition keys, and time ordering and clocks. The limits of their
  own mappings deny the competency.

**New issues.**

- The fallback D was unreviewed.
- The rules had lowered three probably correct states:
  - C for SQL querying, which has executed write-the-query exercises;
  - C for timeouts and retries, which has an open question;
  - A or B on three system-design competencies, whose lesson mappings were never confirmed.
- Two more Staff competencies followed the pattern of finding 4: cost, and organizational
  communication.
- Two numbers in the coverage report were stale.

**Corrected after the re-review.**

- Evidence, type and inspected resources rewritten for findings 2 and 7.
- "Inspected" reworded to "at least as an excerpt".
- E removed from the two rejected mappings; their states set to mentioned.
- C restored for SQL querying, through the write-the-query exercises, and for timeouts and
  retries.
- B restored for financial correctness. The reviewer read `lesson:money-in-software`.
- The other two system-design states stay "introduced" until their lessons are read. Their
  coverage may be understated.
- Cost and organizational communication lowered to introduced.
- The fallback D annotated.
- The numbers regenerated.

These last corrections were not re-reviewed a second time.
