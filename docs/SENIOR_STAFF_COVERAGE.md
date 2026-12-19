# Senior, Lead and Staff coverage

The main report of the Part 6.2 audit. It answers how well the Academy's existing content covers
the competency catalogue in `docs/COMPETENCY_FRAMEWORK.md`. The detailed records are in
`audit/competencies/`, and this report does not repeat them.

**Detailed coverage documents:**
- Designs: `docs/SYSTEM_DESIGN_COVERAGE.md`
- Incidents: `docs/INCIDENT_COVERAGE.md`
- Projects, specializations and visualizer candidates: `docs/PROJECT_COVERAGE.md`
- Leadership and Staff: `docs/STAFF_ENGINEERING_COVERAGE.md`
- The gap register: `docs/COMPETENCY_GAPS.md`

## How to read this report

- **States, not scores.** Coverage is recorded per competency and per educational dimension
  (A to J) as a categorical state. It is never combined into a single percentage. Nothing here
  says the Academy is "N % complete" for any role. The tables count competencies, and every count
  states its denominator.
- **Difficulty is not seniority.** An expert question measures depth, not scope. Dimension J
  (organizational application) is "requires external professional experience" wherever it
  applies: 93 competencies. The Academy can rehearse that dimension but not observe it.
- **How confident each record is.**
  - *Inspected* means every resource behind the record was read, at least as an excerpt of its
    prompt, answer and rubric. Long prompts, explanations and exhibits may have been cut at a
    length limit, which each group's method below states.
  - *Sampled* means the record rests on a subset of the relevant resources (see
    "What was inspected").
  - No record is automated-only.
  - Mappings marked `automated` (from concept links or titles only) are never counted as
    coverage.
- **Who reviewed it.** Model agents did the audit. A separate model reviewed it, and its
  findings and the corrections are listed in `docs/PART6_2_REPORT.md`. No human has reviewed it.
- **Rules the data must satisfy.** `npm run audit:competencies` rejects:
  - a closed question (single, multiple choice, boolean, matching, ordering, line selection,
    numeric) counted as independent recall (C);
  - implementation (E) from anything but a project or an exercise;
  - a mapped dimension whose state is missing or not applicable;
  - a strong state (taught, assessed, practised, implementation) with no mapping that supports
    it.

  These rules were added after the review found the data broke them.

## Findings

### Overall

The Academy explains and assesses well:
- 110 of 164 competencies are substantively taught.
- 135 of 165 have applied-reasoning assessment. This includes closed scenario questions.
- 107 of 163 have written answers that the learner self-assesses against a rubric. The
  application grades none of them.

It is weaker in four places:

| Area | Count | Notes |
| --- | --- | --- |
| Executable practice (E) | 38 of 120 applicable | Many are partial; each mapping states its limits. |
| Realistic diagnosis (F) | 21 of 138 applicable | Diagnosis is strong where it exists, in the incidents (ten at this audit, 16 after Part 7B). |
| Worked examples (B) | 58 of 159 substantive | |
| Transfer to a sufficiently different context (H) | 43 of 155 | |

Many competencies are assessed mostly by recognition items (single choice, matching, ordering).
Those items never count as independent recall (C). Independent recall comes only from open
questions, fill-in items, flashcards and practical work, and the validator enforces this.

### By role

- **Senior.** Essential Senior material (databases, messaging, concurrency, Spring, reliability)
  is broadly present. The confirmed gaps are mostly in practice, not in topics:
  - seeing a migration block production (`GAP-DB-MIGRATION-PRACTICE`). Writing a migration
    and planning expand and contract are already rehearsed in `rest-api` and five design
    injections;
  - writing tests (`GAP-TEST-WRITE-TESTS-NO-PRACTICE`);
  - designing locks (`GAP-CONC-LOCKING-DESIGN-ASSESSMENT`);
  - profiling (`GAP-PERF-CPU-PROFILING`);
  - security in code (`GAP-SEC-NO-EXECUTABLE-PRACTICE`);
  - network diagnosis from tool output (`GAP-NET-DIAGNOSIS-EVIDENCE`).

  32 of the 81 essential competencies carry at least one high-priority gap. None was judged
  critical, because every essential topic has at least some teaching and assessment.
- **Lead.** Decisions, disagreement, influence and review are taught and assessed, but only as
  narrated answers. The learner never writes an RFC, a stakeholder note or review feedback. Others'
  designs are reviewed only in short open answers, never as a full document (`GAP-LEAD-*`).
- **Staff.** Build versus buy and standards are assessed at reasoning level. Modernization is
  taught but assessed only at team or Senior scope. Strategy,
  organizational constraints, adoption, platform scope, cost and portfolio are missing or only
  mentioned (`GAP-STAFF-*`). After the review, seven Staff competencies were lowered to
  "introduced": portfolio, adoption, risk and reliability, modernization, developer
  productivity, cost, and organizational communication. Their assessments are at team or Senior
  scope. Most of the 23 "staff" rubric
  lines in the leadership questions describe follow-through within one team. A few are explicitly
  cross-team: spreading a lesson to other teams, planning dependencies across teams, and the
  exceptions and measures of a multi-team standard. The audit did not relabel them. The organizational outcomes
  of Staff work need workplace evidence (`GAP-STAFF-WORKPLACE-EVIDENCE`).

### Previously reported gaps, re-checked against the content

| Reported gap | Verdict | Where recorded |
| --- | --- | --- |
| Spring transaction propagation | Rejected as a missing topic: two primers, a concept with 13 assessments, three project stages. A worked comparison under partial failure is missing. | `GAP-FWK-TX-PARTIAL-FAILURE-DESIGN` |
| Hibernate behaviour | Confirmed for the persistence context (no registry concept, entity states thin). Rejected for N+1, which has an incident and a measured experiment. | `GAP-FWK-PERSISTENCE-CONCEPT` |
| JVM tuning | Partly confirmed. GC logs and sizing are taught; measured tuning practice and CPU profiling are missing. | `GAP-PERF-CPU-PROFILING`, `GAP-PROJECT-PROFILING` |
| Python asyncio | Partly confirmed. About seven questions and primer bullets exist, but no lesson or exercise. | `GAP-LANG-PYTHON-ASYNCIO-PRACTICE` |
| MVCC | Rejected: lesson, visualizer, comparison, about 13 questions. Only version storage and bloat are thin. | `GAP-TRACK-MVCC-INTERNALS` (low) |
| Replication and consensus | Mostly rejected for quorums and Raft behaviour. Confirmed for relational failover, promotion and split brain. | `GAP-DB-FAILOVER-PROMOTION`, `GAP-DIST-CONSENSUS-WRITTEN` |
| DDD | Rejected as a missing topic (about 19 questions and two primers). Confirmed: no registry concept, no lesson, no exercise. | `GAP-ARCH-DDD-REGISTRY-PRACTICE` |
| Hexagonal architecture | Partly confirmed. It is recognised and criticised but never constructed. | `GAP-ARCH-HEXAGONAL-STRUCTURING` |
| Distributed tracing | Rejected as a missing topic (primer, about five questions). Confirmed for practice: no project propagates a trace. | `GAP-PROJECT-TRACING-LOGGING`, `GAP-PERF-LATENCY-ATTRIBUTION` |
| SLO design | Rejected: reliability-target primer, error-budget questions, open SLI questions. | None |
| Maritime timetabling | Outside scope, under the specialization boundaries. | `GAP-TRACK-MARITIME-TIMETABLING` |
| Staff long-form writing | Confirmed. Paragraph-length answers exist, but no multi-section document. | `GAP-LEAD-RFC-WRITING` |

### Specializations

All ten tracks and the Staff extension were inspected (`docs/PROJECT_COVERAGE.md` section 5).
Two capstones do not fit their tracks:
- The `financial-systems` track's capstone contains no payments or ledger
  (`GAP-TRACK-FINANCIAL-CAPSTONE`).
- The `python-backend` capstone cites type-hinted models that the project does not check.

### Catalogue limits found during the audit

These were not fixed, to keep the catalogue stable for this audit. They are recorded for the
next revision:
- **Too broad:**
  - `C-DIST-DISTRIBUTED-WORKFLOW-RECOVERY` (saga recovery and multi-region);
  - `C-LANG-PYTHON-EXECUTION-AND-ITERATION`;
  - `C-SEC-SECURE-CODING`;
  - `C-SD-OPERABILITY-SECURITY-COST` (three capabilities);
  - `C-STAFF-RISK-RELIABILITY`;
  - `C-REL-RESILIENCE-PATTERNS` (seven mechanisms).
- **Overlapping across families.** Shared mappings count in both families of each set, so the
  dimension tables count that coverage twice. The review found:
  - `C-REL-ROOT-CAUSE-ANALYSIS` and `C-REL-POSTMORTEM-LEARNING`;
  - `C-NET-TIMEOUTS-RETRIES`, `C-REL-RESILIENCE-PATTERNS` and `C-SD-FAILURE-BOUNDARIES`;
  - `C-CONC-BACKPRESSURE-AND-OVERLOAD` and `C-MSG-BACKPRESSURE-LAG`;
  - `C-LEAD-REVIEW` and `C-TEST-CODE-REVIEW-PRACTICE`;
  - `C-PERF-THREAD-DUMP-SATURATION` and `C-CONC-DEADLOCK-DIAGNOSIS`;
  - `C-LEAD-DECISIONS`, `C-ARCH-ADR-DECISIONS` and `C-SD-TRADEOFF-COMMUNICATION`;
  - `C-DEL-MIGRATION-ROLLOUT`, `C-INFRA-DEPLOYMENT-STRATEGIES-ROLLBACK` and
    `C-DB-SCHEMA-MIGRATION`.

  The next catalogue revision should merge each set or state the boundary in `families.json`.
- **Caching:** caching strategy is part of `C-SD-STORAGE-CHOICES` rather than a competency of its
  own.
- **Missing concepts:** several competencies have no concept in the registry. Examples are
  persistence context, ADRs, schema migration, OAuth, leases, and schema evolution. These are
  recorded as gaps where it matters.

Four duplicate competencies were merged when the catalogue was built. The Staff expectations of
five STAFF competencies were rewritten after the audit found they described Lead-level work.

## Inventory at the audited commit

<!-- audit:inventory -->
Generated by `npm run audit:competencies` from the content at the audited commit.

| Resource kind | Count |
| --- | --- |
| comparison | 14 |
| concept | 208 |
| design | 20 |
| exercise | 42 |
| flashcard | 126 |
| incident | 16 |
| interview-scenario | 5 |
| lesson | 92 |
| path | 10 |
| primer | 77 |
| project | 7 |
| project-stage | 50 |
| question | 933 |
| specialization | 12 |
| track | 1 |
| visualizer | 14 |

1549 entries are learning content. 28 are aggregators (specializations, paths, the track and its interview scenarios) that link to that content and are not counted as content. Project stages are listed under their project: a specification, its starter and its reference implementation are one project.

**Questions: 933.**

| Difficulty | Questions |
| --- | --- |
| advanced | 321 |
| expert | 83 |
| foundational | 146 |
| intermediate | 383 |

| Interaction | Questions |
| --- | --- |
| boolean | 37 |
| fill-blanks | 38 |
| line-select | 74 |
| matching | 75 |
| multi | 105 |
| numeric | 59 |
| open | 174 |
| ordering | 48 |
| single | 323 |

| Grading | Questions |
| --- | --- |
| automatic | 759 |
| self-assessed | 174 |

| Review (status/by) | Questions |
| --- | --- |
| draft/author | 1 |
| draft/second-model | 1 |
| reviewed/docs | 147 |
| reviewed/executed | 119 |
| reviewed/reasoning | 307 |
| reviewed/second-model | 348 |
| verified/docs | 5 |
| verified/executed | 2 |
| verified/reasoning | 3 |

| Module | Questions |
| --- | --- |
| algorithms | 53 |
| architecture-ddd | 44 |
| collections-streams | 33 |
| concurrency | 46 |
| databases | 70 |
| design-patterns | 35 |
| distributed-systems | 51 |
| financial | 21 |
| infrastructure | 85 |
| java-jvm | 69 |
| kafka | 42 |
| leadership | 20 |
| networking-api | 50 |
| python | 45 |
| rabbitmq | 20 |
| redis-caching | 24 |
| security | 55 |
| spring-hibernate | 49 |
| sre | 47 |
| system-design | 44 |
| testing | 30 |

| Format | Questions |
| --- | --- |
| case-study | 91 |
| compare-approaches | 37 |
| complete-code | 38 |
| complexity | 13 |
| concurrency-issue | 13 |
| estimation | 50 |
| execution-plan | 8 |
| identify-bug | 77 |
| logs-metrics | 68 |
| match-concepts | 69 |
| multiple-choice | 93 |
| open-ended | 74 |
| order-steps | 48 |
| predict-output | 86 |
| single-choice | 115 |
| sql-analysis | 16 |
| true-false | 37 |
<!-- /audit:inventory -->

## Coverage by dimension

<!-- audit:coverage -->
**Catalogue:** 168 competencies; 83 essential. Expected in full from: mid 42, senior 109, lead 6, staff 11. Every competency has Senior and Staff expectations (see the catalogue).

Summary per question of the specification (section 49). Each line counts competencies whose state in one dimension is one of the listed states. The denominator excludes competencies for which the dimension is not applicable; competencies not yet inspected in that dimension are counted separately and are not in the numerator.

| Question | Dimension | States counted | Competencies | Not inspected |
| --- | --- | --- | --- | --- |
| Substantively taught | A Explanation | Substantively taught | 134 of 167 | 0 |
| Worked example available | B Worked example | Substantively taught | 93 of 165 | 0 |
| Independently recalled or explained | C Independent recall | Independently assessed | 115 of 160 | 0 |
| Applied reasoning | D Applied reasoning | Independently assessed or Practised in a realistic scenario | 151 of 168 | 0 |
| Implementation opportunity | E Implementation | Implementation opportunity available | 62 of 123 | 0 |
| Diagnosis in a realistic scenario | F Diagnosis | Practised in a realistic scenario | 26 of 141 | 0 |
| Design judgment | G Design judgment | Independently assessed or Practised in a realistic scenario | 93 of 152 | 0 |
| Transfer | H Transfer | Independently assessed or Practised in a realistic scenario | 44 of 158 | 0 |
| Written communication | I Communication | Independently assessed or Practised in a realistic scenario | 118 of 164 | 0 |
| Requires external experience | J Organizational application | Requires external professional experience | 94 of 94 | 0 |

Essential competencies with at least one gap of high or critical priority: 30 of 83. Tested-but-not-taught gaps (G2): 7. Mapping deficiencies (G13): 1 open; the gaps withdrawn during consolidation are listed in the Part 6.2 report.

Number of competencies in each coverage state, per dimension. States are categories, not a scale; the table counts competencies and is not a percentage of completion.

| State | A Explanation | B Worked example | C Independent recall | D Applied reasoning | E Implementation | F Diagnosis | G Design judgment | H Transfer | I Communication | J Organizational application |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Not applicable | 1 | 3 | 8 | 0 | 45 | 27 | 16 | 10 | 4 | 74 |
| Missing | 0 | 3 | 1 | 0 | 38 | 26 | 11 | 18 | 23 | 0 |
| Mentioned only | 4 | 5 | 0 | 0 | 23 | 6 | 0 | 2 | 1 | 0 |
| Introduced | 29 | 64 | 44 | 17 | 0 | 62 | 48 | 94 | 22 | 0 |
| Substantively taught | 134 | 93 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Independently assessed | 0 | 0 | 115 | 151 | 0 | 21 | 61 | 44 | 114 | 0 |
| Practised in a realistic scenario | 0 | 0 | 0 | 0 | 0 | 26 | 32 | 0 | 4 | 0 |
| Implementation opportunity available | 0 | 0 | 0 | 0 | 62 | 0 | 0 | 0 | 0 | 0 |
| Requires external professional experience | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 94 |
| Not yet inspected | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

| Family | Competencies | Inspected | Sampled | Automated only | Not inspected | With gaps |
| --- | --- | --- | --- | --- | --- | --- |
| CSF Computer science foundations | 10 | 0 | 10 | 0 | 0 | 8 |
| LANG Programming and language expertise | 11 | 2 | 9 | 0 | 0 | 6 |
| CONC Concurrency and parallelism | 10 | 8 | 2 | 0 | 0 | 9 |
| FWK Backend frameworks | 7 | 5 | 2 | 0 | 0 | 7 |
| DB Database engineering | 10 | 7 | 3 | 0 | 0 | 9 |
| DIST Distributed systems | 8 | 4 | 4 | 0 | 0 | 8 |
| MSG Messaging and event-driven architecture | 10 | 4 | 6 | 0 | 0 | 7 |
| NET Networking and API engineering | 11 | 4 | 7 | 0 | 0 | 9 |
| ARCH Software architecture | 10 | 6 | 4 | 0 | 0 | 7 |
| SD System design | 9 | 0 | 9 | 0 | 0 | 8 |
| SEC Security and privacy engineering | 9 | 9 | 0 | 0 | 0 | 9 |
| TEST Testing and software quality | 8 | 7 | 1 | 0 | 0 | 8 |
| INFRA Infrastructure and cloud | 8 | 6 | 2 | 0 | 0 | 6 |
| REL Production engineering and reliability | 9 | 9 | 0 | 0 | 0 | 9 |
| PERF Performance engineering | 8 | 8 | 0 | 0 | 0 | 7 |
| DEL Delivery and technical ownership | 9 | 7 | 2 | 0 | 0 | 9 |
| LEAD Technical leadership and communication | 10 | 7 | 3 | 0 | 0 | 9 |
| STAFF Staff-level strategy and organizational impact | 11 | 9 | 2 | 0 | 0 | 11 |
<!-- /audit:coverage -->

## What was inspected

<!-- audit:inspection -->
How many resources of each kind were read at least in part by the semantic audit (listed in `audit/competencies/inspection/` or cited by a semantic mapping). "Read" includes excerpt-level reading: several groups read question prompts, explanations and rubrics only up to a length limit, as each method below states. It is not a claim of exhaustive review. The rest were not inspected.

| Kind | Total | Read | Not inspected |
| --- | --- | --- | --- |
| comparison | 14 | 14 | 0 |
| concept | 208 | 185 | 23 |
| design | 20 | 20 | 0 |
| exercise | 42 | 42 | 0 |
| flashcard | 126 | 126 | 0 |
| incident | 16 | 16 | 0 |
| interview-scenario | 5 | 5 | 0 |
| lesson | 92 | 87 | 5 |
| primer | 77 | 77 | 0 |
| project | 7 | 6 | 1 |
| project-stage | 50 | 48 | 2 |
| question | 933 | 900 | 33 |
| specialization | 12 | 11 | 1 |
| visualizer | 14 | 14 | 0 |

- **arch-sd:** Competency files ARCH.json and SD.json. For all 156 questions of architecture-ddd (41), design-patterns (35), system-design (35), financial (21) and redis-caching (24) I read the title, tags, the first 260 to 450 characters of the prompt and of the model answer or explanation, and for every open question the first part of the rubric. That covers every expert item, every open item and every subtopic of each module, but not full bodies, options or misconceptions. Five items (arch-principles-008, arch-principles-009, arch-styles-011 to 013) were seen only as titles and registry mappings and are excluded. The four architecture-ddd and four system-design primers were read; redis-caching, design-patterns and financial primers by summary and first bullets. The refactoring lesson and the ports-and-adapters part of the OO design lesson were read; comparisons by their first fields; exercises by statement; software-engineering concept registry in full, other concept domains scanned for links to these modules.
- **csf-lang-conc:** Scope: competencies in CSF.json, LANG.json, CONC.json (10 CSF, 10 LANG, 10 CONC = 30 competencies). Questions: the five modules (algorithms 53, collections-streams 33, java-jvm 64, python 45, concurrency 39 = 234 questions) were listed by title; every expert question (algorithms 3, collections-streams 3, java-jvm 5, python 3, concurrency 3) and every open question (algorithms 5, collections-streams 4, java-jvm 5, python 4, concurrency 4) was read in full (prompt, rubric or options with the correct answers, explanation). A stratified sample of non-expert, non-open questions was also read, at least one per subtopic and per format (single, multi, line-select, fill-blanks, ordering, matching, numeric, boolean): algorithms 19 of 53 (36 percent, including expert and open), collections-streams 15 of 33 (45 percent), java-jvm 36 of 64 (56 percent), python 23 of 45 (51 percent), concurrency 39 of 39 (all, because the module is small and every item bears on a CONC competency). Selection rule: all concurrency and Python items that bear on a competency in scope, then one or two per subtopic chosen to cover the candidate lists. Roughly 40 questions from other modules that candidates.json attached to my competencies (networking, infrastructure, distributed systems, Kafka, system design, financial, testing, Spring, databases) were read where they were the only assessment of a competency. Primers: all 19 in my five modules plus testing/async-reliability were read through summary, key points and pitfalls. Concept registry: objective texts of all 91 concepts my competencies point to were read; their assessment lists were not verified item by item. Lessons: structure (segment types, titles and attached questions) of 26 lessons was read, and the bodies of selected segments (worked examples in network, os-kernel, hot-partitions, math-sets; the time-space section of dsa-core-techniques; sections of the concurrency lesson); no lesson was read end to end. Visualizers: summary, learn, assumptions and simplifications read, scenario steps and predictions skimmed. Comparisons: the opening of five read. Flashcards: 26 read (front and start of back). Exercises: all 13 Python exercises read through their prompts; the 16 SQL exercises were listed only (not relevant). Designs, incidents and projects were not read, as instructed.
- **del-lead-staff:** Read in full: the rubric levels (must, senior, staff), red flags, follow-up prompts and the explanation, model answer or first part of it for all 20 leadership questions (ownership-decisions 7, delivery-incidents 6, collaboration-influence 7); several of them (ownership-001, -002, -003, -005, -006, -007, delivery-001, -002, collab-003, -004, -007) with the full explanation and the start of the model answer. Open or case-study questions with rubrics (prompt, all rubric lines, follow-ups, start of explanation) from architecture-ddd (arch-styles-003, -009, boundaries-001, -010, principles-006), system-design (estimation-008, scaling-003, scaling-008), sre (targets-003, -008, incidents-008), infrastructure (delivery-003, delivery-008) and distributed-systems (consistency-003); the other candidate questions (arch-styles-001, -006, arch-principles-008, -009, patterns-applied-005, sysdesign-estimation-004, infra-delivery-001, -002) by prompt and start of explanation. Selection rule for non-leadership questions: every open or case-study question in architecture-ddd and system-design, plus the open questions of sre, infrastructure delivery and distributed consistency that ask for a written recommendation or review; other modules were searched for RFC, disaster recovery, cost, mentoring, platform and guardrail keywords and only matching open questions were read. All four leadership/related primers, all 8 leadership and architecture flashcards that bear on these competencies, the five relevant concept entries, the Staff extension, the senior accelerated track interview scenarios, the Story Bank (domain/stories.ts and StoriesPage), mock interview construction (domain/sessions/mock.ts, constants), the project review rubric and workbench (domain/projects/review.ts, decision form), the architecture, review and operate stages of five projects, the postmortem form and rubric and the retry-storm postmortem reference, and for the four studio designs the studio statements, decisions with rubric levels, judgment criteria, variants and follow-ups (monolith-migration studio section read in full). The notification-platform brief and checks were read for platform-strategy mapping.
- **designs:** All 16 design files were loaded programmatically, so structure, counts and field presence are exact. Read for all 16: summary, problem brief, capacity givens and step names, each variant's when-to-prefer text, structural check titles, every injection ask, every follow-up prompt, the opening of the non-functional, data model, API, scaling, consistency, security and monitoring references (about 260 to 420 characters each), and rubric counts by level. The complete studio block (statements, invariants, workflows, decisions, judgment) was read for the four Studio scenarios. The functional, security, monitoring and cost references were read in more depth (up to 900 characters) for the rate limiter and the vessel tracker. Project links were taken from src/content/projects; concept links and review status from the generated inventory. Keyword counts across the whole text measured mechanism recurrence only. The full bodies of the 12 basic scenarios were not read line by line.
- **dist-msg-net:** Read the three competency files and, for resources, the generated inventory and candidates. Questions: every question in distributed-systems (45), kafka (41), rabbitmq (20) and networking-api (42), 148 in total, were read at excerpt level by script (id, difficulty, interaction, title, tags, first 280 characters of the prompt, first 200 characters of the explanation; for open and expert questions 420 characters of prompt, 450 of explanation, 450 of model answer and rubric). Full bodies were read for distsys-consensus-008 and the networking-http-008 rubric. This exceeds the 12 percent sample per module and covers every expert and every open question at the excerpt depth. Primers and lessons: refresher text and key points read, not every segment. Visualizers: titles and predict options read, not step logic. Comparisons and flashcards: summaries or card text read. Concept registry: objectives of 24 concepts in distributed-systems, networking and web-backend read. Designs, incidents and projects were deliberately not read.
- **fwk-db:** Read in full (prompt, options or exhibits, explanation, model answer, rubric, production implications) every question of the spring-hibernate module (44 of 44) and the databases module (61 of 61), including every open question (5 Spring, 4 databases) and every expert question; the sample was 100 percent because the two modules are small, so no stratified sampling was needed. Exhibits and long explanations were read truncated to the first 380 to 450 characters per field in a dump, so late details of some explanations may be missed. Read primers (4 Spring, 5 databases), concept summaries and objectives and assessment lists for the databases and web-backend concepts linked to these competencies, lesson segment structure with the explanation and application items of five lessons, the transactions-isolation and locks-deadlocks visualizers (learning goals, predictions, checks, applications), four comparisons (purpose and decision tables), all 11 spring and databases flashcards, the 16 SQL exercises (prompts, setup and four solutions), the four paths touching databases (step lists). For backup, failover and read-your-writes I read prompts and explanations (and rubrics for the open ones) of the sre, infrastructure, system-design, distributed-systems, testing, financial and architecture questions listed. Designs, incidents and projects were deliberately not read.
- **incidents:** Read in full all ten incidents in src/content/incidents/: alert, context, timeline, evidence catalogue (category, caption, kind of each exhibit; key exhibits read in detail, others skimmed), steps, hypotheses, mitigations, fixes, notesRubric and debrief. For the four with a lab (postgres-deadlocks, kafka-duplicate-processing, jvm-memory-leak, retry-storm-cascade) the lab block was read in full. Also read src/domain/incident/review.ts for the platform rubrics and postmortem fields. Counted concept-registry back-links by search. No sampling of incidents: all ten were inspected.
- **infra-rel-perf:** Read the question bodies (prompt, explanation, model answer, rubric) of all 40 infrastructure and all 30 sre questions, including every expert and every open question, so the sample is 100 percent of both modules rather than 20 percent. For PERF read the java-jvm gc-diagnostics and reading-drills questions on GC logs, thread dumps and heap leaks (java-gc-001..014), plus java-runtime-003/013/017, concurrency-executors-002/007, distsys-resilience-001..014 (most), networking-transport samples, testing-async-002/007/008, sysdesign-scaling-001/007, distsys-scaling-007 and databases-plans-003 (selected by logs-metrics and execution-plan format and by subtopic). Read the primers sre, infrastructure and java-jvm gc-diagnostics fully. Lessons were read by segment structure plus targeted passages, not line by line. Concept registry entries read: deployment-strategies, environment-variables, secrets-management, application-configuration, application-logging; the other linux-infrastructure concepts by title and domain only. Incidents, designs and projects were not read by instruction.
- **p7-0-flashcards-concepts-fallback:** Read each of the 62 items in full from source: 42 flashcards (src/content/concepts/*.ts, front, back, tags) and 20 registry concepts (src/content/knowledge/concepts/*.ts: summary, objectives, listed assessments; the review blocks and readings were not used). For the 60 fallback mappings (57 distinct questions) I read prompt, options or left/right items, answer and explanation from src/content/modules; for the ordered, matching and line-select items my compact extract showed prompts and items but I judged answers from the explanation text. Option text of a few matching items (jmm-006, kafka-delivery-004, kafka-consumers-002, transport-017, transport-007, http-001, http-010, java-runtime-016, crypto-002) was read only in part (left side and explanation), not every right-hand entry. Concept mappings are A at introduced level because only summary and objectives teach. git-version-control and the Factory Method versus Abstract Factory card have no matching competency in the catalogue, so were not mapped.
- **p7-0-full-arch-rel:** Read in full: the four DDD/architecture primers (design-principles, tactical-ddd, boundaries, styles-evolution) and the resilience primer; the four flashcards; the refactoring lesson and the resilience lesson (complete files); the question bodies for all 41 listed question ids (prompt, options or exhibits, answer, explanation; rubric, red flags, model answer and follow-up prompts and key points for open items). Trimmed on purpose to save volume: reference lists were stripped from every question; misconceptions were stripped from the arch-tactical, arch-styles, arch-boundaries-010, patterns-applied, distsys-resilience and concurrency-executors questions; and for arch-styles-001 onward also productionImplications, follow-up model answers (prompts and key points were read) and, for open items, the explanation field (rubric and model answer were read). Partially read: programming-object-oriented-design lesson (header, encapsulation, contracts, dependencies and Clock worked example; dispatch-table and trace-dispatch segments and the summary not read); design-monolith-migration (about 55 percent: problem to cost sections with some long reference fields cut near 2,000 characters, the three variants, two of four injections, follow-ups; not the checks, studio statements, capacity steps detail or the other two injections); design-job-scheduler and design-notification-platform (only the slow-downstream injections, one failure-handling reference, the architecture reference and keyword hits); incident retry-storm (alert, context, timeline, steps, hypotheses, mitigations, fixes, rubric, debrief; not the evidence exhibits or lab), incident hikari and incident redis (steps, hypotheses, mitigations, fixes, rubric, debrief; not evidence exhibits); project rate-limiter (requirements, failure acceptance and the failure stage only); project ferry-reservation (requirements, model and architecture stages plus stage ids and mistake list; no reference code); exercise-py-retry-backoff and exercise-py-money-value-object (prompt, solution, tests or explanation, first negative). I also checked the registry (modularity-coupling-cohesion, architecture-basics, refactoring-and-technical-debt, and which concepts link primer tactical-ddd) and the existing mappings and gap files for these competencies. No repository file was modified. No resource was executed.
- **p7-0-full-conc-lang-test:** Read in full: all question bodies (modules concurrency, python, testing, java-jvm, distributed-systems, infrastructure, networking-api, spring-hibernate), the four primers (concurrency, python, testing, java-jvm), eight flashcards, lessons concurrency-synchronization-and-thread-pools, hardware-pipelines-and-cores, processes-threads-and-jvm-memory, python-data-and-functions; python-classes-modules-and-tooling lines 128-300 (modules, hints, pytest, worked example) and its segment list; web-api-design-essentials contracts section; os-kernel-signals-and-scheduling lines 196-500 only (signals, PID 1, deadlock); comparisons processes-threads-async and stack-vs-heap; incident jvm-memory-leak lines 1-330 (alert, timeline, logs, GC log, histogram, dominators, code) with the remainder skimmed by section names. Projects: lru-cache concurrency stage and experiment; rate-limiter concurrency and failure stages and experiments; ferry-reservation concurrency stage and last-seats experiment; rest-api failure experiments and acceptance criteria (stage tasks and tests named, not every stage). NOT read in full: visualizers java-thread-interleaving and process-memory, incident k8s-oomkilled, exercises exercise-py-batched and exercise-py-retry-backoff, rest of os-kernel lesson, remaining parts of projects; these mappings were kept as recorded with that disclosed in limits. Correction rules applied: closed items never earn C (including fill-blanks with chosen options); boolean/ordering/matching become recognitionOnly; primers reduced to A; lessons credited A/B only, with D/F/H credited on the embedded question mappings; closed items lose G; projects keep E only where the learner writes the implementation.
- **p7-0-full-db-dist-perf-sec:** Extracted every listed resource programmatically from src/content (questions by id, flashcards from src/content/concepts, concepts, comparisons, the incident, project stages, primer subtopics, lessons) and read the bodies in a trimmed copy with low-value metadata stripped (references, tags, versions, prerequisites, estimatedSeconds, review, misconceptions) and most follow-up keyPoints stripped; follow-up prompts and modelAnswers were read. Questions, flashcards, concepts, comparisons, primers, lessons, the incident and the three project stages were read in full apart from that metadata. The three design files (vessel-tracking, ticket-booking, url-shortener) are large and were NOT read line by line: I read the replication, failover, clock and event-time passages by targeted search and the injection and check sections in full. I also read existing mappings, competency coverage and the named gaps, and checked rest-api.ts acceptance tests (ac-schema, ac-constraints) and the concept links of the two OAuth flashcards. Nothing in the repository was modified. Judgements on D versus recognition are mine: closed ordering items with substantive explanations were kept as A; matching, boolean and fact-recall items as recognition-only.
- **p7-0-full-remaining:** Read each of the five resources in full: src/content/visualizers/java-thread-interleaving.ts and src/domain/sim/javaThreads.ts, src/content/visualizers/process-memory.ts and src/domain/sim/processMemory.ts (read in full), src/content/lessons/os-kernel-signals-and-scheduling.ts (all 506 lines), src/content/incidents/jvm-memory-leak.ts (all 1113 lines) and src/content/incidents/k8s-oomkilled.ts (all 567 lines). Listed the existing mappings for these resources from audit/competencies/mappings/*.json, and checked competency coverage in the catalogue for the six named competencies. Did not open the embedded practice questions, since they are mapped separately; did not check other mappings' resources beyond other support for ASYNC-CANCELLATION, FILES-IO-DURABILITY and CONCURRENCY-TESTING. The incident interactive behaviour (how choices are scored) was judged from the data file, not from running the app.
- **p7-0-independent-review:** An independent model (Opus) re-reviewed the unreviewed final corrections of Part 6.2 against the content, read three system-design lessons in full, and assessed the seven overlap sets plus one newly found set. Its findings are in audit/competencies/reconciliation-7-0.md.
- **p7-0-unread-algorithms:** Read all 52 questions from algorithms (complexity-analysis.ts, backend-patterns.ts, core-structures.ts) and collections-streams (aggregation, collection-choice, map-internals, stream-mechanics) as extracted objects: prompt, exhibits and code, options with per-option rationale, answer, explanation, productionImplications, modelAnswer, numeric tolerance. I did not read misconceptions and followUps blocks for algorithms-complexity-011/015/016, algorithms-patterns-001/002 and every question from algorithms-structures-009 onward (and all collections-*), because I filtered those blocks out to save space; for the others I read them. Review metadata, references and hints were not read. Competencies read: CSF, LANG, plus the observable lines of CONC, PERF, DB and TEST (to avoid mismatches). I checked existing mappings: none of the 52 had a prior mapping. I did not execute any code; claims about output are those of the repository's own executed reviews. No item in this set is an open question; all 52 are closed (single, multi, boolean, matching, ordering, line-select, numeric) or option-based fill-blanks, so none supports C, E, F or I.
- **p7-0-unread-jvm-python:** Read in full the bodies (prompt, exhibits, options with rationales, answer, explanation, productionImplications, misconceptions, modelAnswer, followUps) of the 46 questions from src/content/modules, the full lesson engineering-git-and-version-control, and the four primer subtopic entries (summary, keyPoints, pitfalls, interviewAngle). To manage output size I stripped only metadata blocks (tags, prerequisites, estimatedSeconds, hints, references, review, versions) from questions when displaying them; those were not read for this pass (the first 10 questions through java-runtime-011 were read unstripped). Checked that none of the 51 resources has an existing mapping in audit/competencies/mappings. Read the observables and coverage of the candidate competencies and the text of the three named gaps.
- **p7b-6:** Part 7B P7B.6 integration audit by one model agent. For the six new incidents it read the hypotheses with verdicts, mitigations with effects, fixes with qualities, the debrief narrative and the review record, and the verification records under docs/verification/part7b/incidents/. For four enriched incidents it read the hypotheses and mitigations; for the five leadership blocks it read the structure and rubric criteria. Mappings are in mappings/p7b-6.json. The overstated mappings recorded by the P7B.0 inspection (inspection/p7b-conc-dist-msg-db.json and p7b-net-fwk-rel-lead.json) were corrected in place, as Part 7.0 did, each with a "P7B.6 correction" note in its limits.
- **p7b-conc-dist-msg-db:** Part 7B audit baseline (owner decision 4). Nine Sonnet agents each read, in full, the extracted source text of every non-design resource mapped to 22 competencies (questions with answer key, rubric, model answer and follow-ups; lessons; primers; incidents with exhibits, steps and hypotheses; exercises; project stages; concepts; comparisons; flashcards; visualizers), plus unmapped candidates found by grep in src/content. Designs were read only in the sections that bear on the competency (grep, then injections, rubrics and reference solutions), as in Part 7.0. The coordinator reviewed each findings file and applied only the changes listed in the notes. Where a non-design resource was only partly read (see notes per competency), confidence stays sampled.
- **p7b-0-net-fwk-rel-lead:** Part 7B baseline inspection of 17 competencies. Five Sonnet agents read the full text of the mapped resources and the ten incidents plus IncidentReview.tsx and review.ts; the coordinator synthesised the reports and corrected states and gaps. Part 7B decision 4 requires this read before new work.
- **p7d-new-competencies:** Inspection for the three competencies added after the Part 7.0 owner decision (Git, core Java, design-pattern vocabulary). Read in full: lesson engineering-git-and-version-control; questions arch-styles-011, 012 and 013 (prompt, options with rationales, explanation, productionImplications, misconceptions, modelAnswer, follow-ups); lesson programming-values-scope-and-functions; the six pattern flashcards (front and back); the three design-patterns primers (summary, keyPoints, pitfalls, interviewAngle); question java-lang-001. Read in part: the encapsulation section of lesson programming-object-oriented-design and the segment list of all three Java lessons; the exceptions, generics and records sections of lesson java-exceptions-generics-streams-records (its streams sections and worked examples were not read); java-lang-003, java-lang-008 and java-contracts-017 (prompt, options or pairs, answer and the first part of the explanation, each text line cut at about 700 to 900 characters); java-contracts-015 (nearly complete, lines cut at 900 characters); the concept entries git-version-control (through its assessments and readings), variables-types-and-scope, java-generics, java-exceptions, java-records-and-immutability and design-patterns-intent (summary, objectives, assessments and review note, not the readings and versions). Pattern questions creational-001 to 009, behavioral-001 to 009 and applied-003, 004 and 006: prompt, option or rubric-item text up to about 150 characters, answer and the first 1,000 characters of the explanation; for the open questions (creational-009, behavioral-003 and 009) the rubric item headings, not the follow-ups. Looked at but not counted as inspected: the ten low-level design cases (creational-010 and 011, behavioral-010 to 013, applied-008 to 011) at prompt and rubric-id level; applied-001, 002, 005 and 007 at prompt and the first 420 characters of the explanation; security-crypto-003 (rubric lines) and the Kubernetes secrets-in-Git item; the lesson java-language-semantics and the refactoring and code review lesson by segment list or keyword search only. Searched src/content for the words git, sealed, pattern matching, access modifier, record and the pattern names (Composite, Visitor, Iterator, Mediator, Memento, Flyweight, Prototype, Null Object, Bridge, Interpreter); occurrences were located by search and only those in the items above were read in context. Checked that no Java exercise exists (the 29 exercises are Python and SQL), that no flashcard covers Git, and which of the 35 pattern questions had a mapping before this change (12). Compared docs/PART7D_PLAN.md and docs/PART7D_PROPOSAL.md for any dependency on Git, Java fundamentals or pattern vocabulary and found none.
- **projects:** Read in full the six project specifications (src/content/projects/*.ts: requirements, acceptance criteria, stages with tasks, hints, experiments, incorrect variants, assessment links, self-review, interview prompts, limitations) and the 11 specialization files (src/content/specializations/*.ts). Read projects/*/verification.json for counts only (no code under projects/ was run or modified); searched the reference and test sources of projects/ with grep for 503, logging, auth, async and payment calls. Verified the specialization-reported gaps by searching lessons, primers, concepts, questions (titles, tags, interaction) and exercises with scripts; question bodies were sampled by title and prompt prefix, not read in full. Visualizer candidates were judged against the 12 existing visualizers by their summaries and against lessons and incidents by targeted searches.
- **sec-test:** Read all 32 questions of the security module and all 30 of the testing module (prompt, options, answer, explanation excerpt, and in full the rubrics of the open questions security-attacks-009, security-crypto-003, security-crypto-008, security-identity-003, testing-strategy-001, testing-strategy-008, testing-async-002, testing-async-009 and testing-integration-008); the three security and three testing primers in full; the security-core-principles lesson in full and the key segments of the other lessons; the registry concepts for security and testing in full (summary, objectives, assessments, review limitations); the flashcards of both modules; the two security comparisons. Read the questions linked by candidates or concept assessments outside the two modules (networking, redis, spring, java, arch, patterns, python, sre, leadership, infrastructure containers and delivery, distributed-systems resilience) at the same depth, plus rubrics for distsys-resilience-004 and infra-containers-003. Searched the content tree for supply chain, privacy, tenant isolation and fault injection to confirm absence.
<!-- /audit:inspection -->
