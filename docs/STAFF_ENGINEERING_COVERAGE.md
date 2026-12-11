# Staff engineering coverage

Audit of what the Academy teaches, assesses and lets a learner practise for Lead and Staff work, and a plan for a Staff Engineering Lab (Part 7C). It follows sections 28 to 31 of the Part 6.2 specification. It changes no application code; it records what was read and what follows from it.

Two things are kept apart throughout:

- **Educational rehearsal.** A learner reasons about a fictional situation, writes something, and compares it with a rubric or reference. The Academy can offer this.
- **Demonstrated leadership.** Influence, mentoring outcomes, business impact and successful adoption in a real organisation. The Academy cannot observe or verify any of it. Nothing here, and no future Staff exercise, may claim otherwise.

No human has reviewed the resources listed here. The only review recorded on them is by second models, and the "Copy for AI review" features copy a prompt for the learner to paste elsewhere; they are not review by the Academy.

Data behind this document: `audit/competencies/mappings/del-lead-staff.json`, `gaps/del-lead-staff.json` and `inspection/del-lead-staff.json`, and the DEL, LEAD and STAFF competency files. Gap ids (`GAP-LEAD-...`, `GAP-DEL-...`, `GAP-STAFF-...`) are cited below.


> **Gap identifiers.** The gap ids in this document are those of the consolidated register (`docs/COMPETENCY_GAPS.md`). During consolidation, duplicate gaps raised by different audit groups were merged into one id, and five gaps raised without the project evidence were withdrawn (`docs/PART6_2_REPORT.md`).

## What was inspected

| Resource | What was read |
| --- | --- |
| Leadership questions (`src/content/modules/leadership/`), 20 questions | Prompt, every rubric line with its level, red flags, follow-ups, explanation and model answer (all fully or in their first part; the longest explanations in full). 17 are open and self-assessed, 3 are auto-graded (one ordering, one multiple-choice, one numeric). 139 rubric lines: 59 must, 57 senior, 23 staff. |
| Staff extension (`staff-engineering.ts`) | Five stages, objectives, practice lists and boundaries. |
| Track `senior-backend-accelerated` | The five interview scenarios: question ids, talking points and pitfalls. |
| Story Bank | `domain/stories.ts` and the stories page: ten themes with three prompts each, STAR plus reflection, mechanical checks, timed rehearsal. |
| Mock interview (`domain/sessions/mock.ts`) | Block construction and follow-ups. |
| Project review rubric (`domain/projects/review.ts`) | 14-dimension rubric, ADR template and export, defence prompts, portfolio checklist, review request for an external assistant. |
| Project stages | Architecture, review, operate or persistence stages of ferry-reservation, satellite-telemetry, event-pipeline, rate-limiter and rest-api. |
| Studio designs | Studio statements, invariants, workflows, decisions with rubric levels and judgment rubrics of design-bank-transfer, design-event-driven-ecommerce, design-monolith-migration (read in full) and design-ticket-booking; variants and follow-ups. The long main sections of the other three were not read in full. |
| Open questions elsewhere | architecture-ddd (5), system-design (3), sre (3), infrastructure delivery (2), distributed-systems (1) that ask for a written trade-off, recommendation or review. |
| Incident lab | Postmortem form (14 fields), postmortem rubric, and the retry-storm reference postmortem. |

## 1. Topics: taught, assessed or only mentioned (section 28)

Terms: **taught** means a primer, lesson or question explanation develops it beyond a sentence. **Assessed** means an open question with a rubric asks for it; every such question is graded by the learner, not by the Academy. **Mentioned** means a rubric line, bullet or follow-up names it without developing it. **Practised** means the learner writes a related artefact in a realistic scenario. The assessments are of rehearsed reasoning, never of demonstrated leadership.

| Topic | Status | Main resources |
| --- | --- | --- |
| Technical ownership | Taught and assessed (narrated) | `question:leadership-ownership-001`, `interview-scenario:financial-engine-owner`, `primer:leadership/ownership-decisions`. Operating a service (runbook, alerts, follow-up) is in `question:sre-targets-003`; orphaned or shared systems appear nowhere. |
| Mentoring | Assessed (narrated), thinly taught | `question:leadership-collab-002`, `question:arch-principles-006`, one primer bullet. No growth plan, delegation or sponsorship content. |
| Decision-making | Taught, assessed, practised (ADRs) | `question:leadership-ownership-007`, `-005`, `-002`, `design:design-monolith-migration`, `design:design-event-driven-ecommerce`, `flashcard:concept-arch-adr`. Reversibility versus one-way decisions is taught in ownership-007 and the primer. |
| Stakeholder disagreement | Taught and assessed (narrated) | `question:leadership-collab-001`, `question:leadership-ownership-007`, `flashcard:concept-leadership-interests-positions`. |
| RFC writing | Taught; assessed by recognition only; ADRs practised | `question:leadership-collab-004` and `question:arch-styles-006` are multiple-choice; `question:leadership-collab-003` uses an RFC inside a story. ADRs are written in `project:ferry-reservation/architecture`, `project:satellite-telemetry/review` and the studio decisions. No RFC is written and no draft is reviewed (`GAP-LEAD-RFC-WRITING`). |
| Technical strategy | Mentioned only | `specialization:staff-engineering` (stage framed as architecture trade-offs, not strategy); staff rubric lines in `question:arch-styles-003` and `question:sysdesign-scaling-008`. Nothing teaches diagnosis, guiding principles or exclusions (`GAP-STAFF-STRATEGY-WRITING`). |
| Architecture governance | Mentioned only | Decision-record log in `question:arch-styles-006`; convention-over-debate in `question:arch-principles-006`; "how do you stop module boundaries eroding" as a follow-up in `question:arch-styles-003`. No decision standards for several teams. |
| Technology selection | Taught and assessed | `question:leadership-ownership-002`, `question:infra-delivery-003`, studio variants and decisions. Single-team scope; multi-team build versus buy is not asked. |
| Cross-team alignment | Taught and assessed (narrated) | `question:leadership-collab-003`, `question:leadership-collab-006`, `question:leadership-collab-004`, `interview-scenario:migration-standards`. No exercise produces a dependency plan (`GAP-LEAD-DEPENDENCY-OWNERSHIP`). |
| Migration leadership | Taught, assessed and practised | `design:design-monolith-migration`, `question:leadership-delivery-002`, `-004`, `question:arch-styles-009`, `question:arch-boundaries-001`, `-010`, `project:rest-api/schema` (first migration only). The strongest area. Funding, sponsorship and a multi-quarter roadmap are missing (`GAP-STAFF-MODERNIZATION-LEADERSHIP`). |
| Technical debt prioritisation | Taught and assessed | `question:leadership-delivery-003`, `question:leadership-ownership-004`, `lesson:engineering-refactoring-and-code-review`, `flashcard:concept-arch-technical-debt-quadrant`. Single-team scope (`GAP-STAFF-PORTFOLIO`). |
| Business impact | Mentioned, assessed in narrative | `question:leadership-collab-007` (translate to money, customers, risk, time), "measured result" rubric lines, `question:sre-incidents-008`. Taught as one primer bullet. |
| Engineering productivity | Mentioned only | `question:leadership-ownership-004` (supplied numbers), DORA named in `question:infra-delivery-008`. No diagnosis from data (`GAP-DEL-OUTCOME-METRICS`). |
| Technical risk | Taught and assessed at team scope | `question:leadership-ownership-006`, `-002`, `question:leadership-delivery-005`, `question:sre-incidents-008`. No risk register is produced (`GAP-DEL-PLANNING-EXERCISES`). |
| Organizational adoption | Assessed once, taught inside that answer | `question:leadership-collab-003`, `interview-scenario:migration-standards`. No adoption plan (`GAP-STAFF-ADOPTION-PLAN`); real adoption is external. |
| Long-term platform evolution | Partly taught | System evolution is taught well (`design:design-monolith-migration`, `question:arch-styles-009`, `question:arch-boundaries-010`). Platform scope and internal users are mentioned only (`question:infra-delivery-003`, `design:design-notification-platform`; `GAP-STAFF-PLATFORM-STRATEGY`). |

What the staff rubric levels mean in the leadership questions. 23 of the 139 rubric lines are staff-level. Most ask for follow-through (a durable record, a lasting mechanism, a second owner, a systemic fix), not for multi-team scope. A few are explicitly cross-team:
- `systemic-learning`: spreading the lesson to other teams;
- `systemic`: planning dependencies across teams;
- `exceptions` and `measure`, in the multi-team standards question.

A learner who satisfies the rest has still described single-team behaviour. The catalogue records that difficulty is not seniority, and the audit does not relabel these lines to raise apparent Staff coverage.

Story Bank and mock interview. The Story Bank holds the learner's own five-part stories (situation, task, action, result, reflection) against ten themes. Its checks count words (length, share of action, first person versus "we", a digit in the result); it cannot judge whether a story is true or good, and rehearsals record only duration. The mock interview picks one leadership question as the behavioural block and gives it follow-ups in fixed order (up to three, 120 seconds each); it does not adapt to the answer. Both are rehearsal tools for interviews and are not a record of experience.

## 2. Practice opportunities (section 29)

Verdicts: **sufficient** (a learner can practise it and see a reference), **partial** (reasoning is assessed, the artefact is not produced) or **none**.

| Practice need | Verdict | Evidence |
| --- | --- | --- |
| Framing ambiguous organization-wide problems | None at organisational scope; partial at team scope | `question:leadership-collab-005`, `question:sysdesign-estimation-008` cover single problems. |
| Creating a multi-quarter technical strategy | None | `GAP-STAFF-STRATEGY-WRITING`. |
| Writing and reviewing RFCs | Partial | ADRs are written; no RFC; no draft by others is reviewed (`GAP-LEAD-RFC-WRITING`, `GAP-LEAD-ARCH-REVIEW-PRACTICE`). |
| Producing architecture proposals | Sufficient at system scale | Studio designs produce diagrams, workflows, decision records and a design summary; project stages produce ADRs. Not at multi-team scale. |
| Communicating trade-offs to non-technical stakeholders | Partial | Narrated in `question:leadership-collab-007`; no note is written (`GAP-LEAD-STAKEHOLDER-NOTE`). |
| Resolving technical disagreement | Partial | A scenario with a process answer in `question:leadership-ownership-007`; no positions to restate or decision to record (`GAP-STAFF-WORKPLACE-EVIDENCE` for the part that needs people). |
| Coordinating dependent teams | Partial | `question:leadership-collab-006` (narrated). |
| Selecting measurable technical outcomes | Partial, weak | Rubric lines and one payback calculation (`GAP-DEL-OUTCOME-METRICS`). |
| Balancing cost, reliability and delivery | Partial | `question:sysdesign-scaling-008`, `question:infra-delivery-003`, `question:leadership-ownership-006`; no cost model (`GAP-STAFF-COST-ANALYSIS`). |
| Designing adoption and migration plans | Sufficient for technical migration plans; none for adoption plans | `design:design-monolith-migration` and migration questions; `GAP-STAFF-ADOPTION-PLAN`. |
| Defining architectural guardrails | Partial | Described in `question:leadership-collab-003` and `question:infra-delivery-008`; none is drafted. |
| Evaluating whether an initiative should continue, change direction or stop | Partial | Follow-ups in `question:arch-styles-009`, `question:leadership-delivery-002` and the monolith design; no exercise with evidence to weigh (candidate 12). |

**Can the learner create substantial written artefacts?** Only in structured, bounded forms. The learner can write: an ADR with ten fields (project stages, studio, exported as Markdown); a fourteen-field postmortem in four labs, ticked against a five-line rubric; design notes in the studio (alternatives, summary of decisions, statements and workflows); self-review findings and operator lists in project stages; a five-part STAR story. These are saved in the browser and can be copied for an external assistant. There is no free-form multi-section document, no template for an RFC, strategy, roadmap, risk register, adoption plan or executive summary, and no reviewer, human or automated, who responds. The learner checks the work against rubrics they apply to themselves. Short behavioural answers dominate the leadership material: 17 open questions ask for a story or a description, not a produced document.

## 3. Staff Engineering Lab case studies (section 30)

Part 7C is not implemented here. Every case below would be fictional, built on supplied facts, and graded by the learner against a rubric that allows several defensible answers. The scope column states what the exercise rehearses; "Staff" means the learner reasons at the scope of several teams, not that they have operated at it.

### Candidates

| # | Case | Competencies exercised | Scope | Initial situation and constraints | Existing resources to reuse | Deliverables |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Three-year architecture strategy | STAFF-VISION, STAFF-ORG-COMM, STAFF-PORTFOLIO, LEAD-DECISIONS | Staff, area or several teams | A lender with a monolith, side systems and eight teams expects three times the volume; flat headcount, audit duties, one abandoned rewrite | `design-monolith-migration`, `design-event-driven-ecommerce`, `arch-styles-003`, `arch-boundaries-001`, `sysdesign-scaling-008` | Strategy document, executive summary, ADRs |
| 2 | Cross-team database ownership | LEAD-DEPENDENCIES, DEL-OWNERSHIP, LEAD-DISAGREEMENT, LEAD-INFLUENCE | Lead to Staff, several teams | Three services share tables with no owner; a migration by one team broke another; no authority over the others | `arch-boundaries-001`, `-010`, `leadership-collab-003`, `-006`, studio decision "shared versus own data" | Dependency and ownership table, ownership ADR, stakeholder message |
| 3 | Standardising reliability across services | STAFF-STANDARDS, STAFF-RISK-RELIABILITY, STAFF-ADOPTION-OUTCOMES, DEL-OUTCOMES | Staff | Thirty services with inconsistent timeouts, retries and alerts after a retry storm; autonomous teams, small platform capacity | `incident-retry-storm-cascade`, `sre-targets-003`, `-008`, `leadership-collab-003`, `infra-delivery-008` | Guardrail standard, adoption plan, risk register, measures |
| 4 | Reducing infrastructure cost under reliability constraints | STAFF-COST, STAFF-RISK-RELIABILITY, STAFF-PORTFOLIO, LEAD-STAKEHOLDER-COMM | Staff or Lead | Bill up sharply with SLOs fixed; on-call load cannot grow | `infra-delivery-003`, `sysdesign-scaling-008`, `sre-targets-003` | Cost-benefit analysis, ranked savings with reliability risk, executive summary |
| 5 | Replacing a shared legacy platform | STAFF-MODERNIZATION, DEL-MIGRATION-ROLLOUT, LEAD-DEPENDENCIES, STAFF-ADOPTION-OUTCOMES, DEL-SEQUENCING | Staff | Integration database read and written by five systems; no feature freeze, funding for a limited period, consumer owners with their own deadlines | `design-monolith-migration`, `arch-boundaries-010`, `leadership-delivery-002`, `-004`, `arch-styles-009` | Migration roadmap, rollout plan with abort criteria, risk register, stakeholder communication |
| 6 | Resolving a major architectural disagreement | LEAD-DISAGREEMENT, LEAD-DECISIONS, LEAD-RFC | Lead to Staff, two teams | Two teams propose incompatible designs for a hard-to-reverse change; the conflict is personal; nobody decides for both | `leadership-ownership-007`, `leadership-collab-001`, studio decisions, `arch-styles-006` | Criteria document, decision RFC or ADR, message to both teams |
| 7 | Improving engineering productivity | STAFF-DEV-PRODUCTIVITY, DEL-OUTCOMES, STAFF-PORTFOLIO | Staff | Lead time has risen; supplied build, review and flaky-test data and survey comments | `leadership-ownership-004`, `infra-delivery-008` | Diagnosis memo, intervention proposal with expected effect and measures |
| 8 | Build versus buy across several teams | STAFF-BUILD-BUY, STAFF-PLATFORM-STRATEGY, STAFF-COST | Staff | Four teams run their own tooling; a vendor offers one product; differing needs and contracts | `leadership-ownership-002`, `infra-delivery-003`, `design-notification-platform` | Decision record, cost-benefit analysis, adoption plan |
| 9 | Security initiative without stopping delivery | STAFF-STANDARDS, DEL-SEQUENCING, DEL-RISK, STAFF-ADOPTION-OUTCOMES, LEAD-STAKEHOLDER-COMM | Staff | An audit finding needs fixes across teams while delivery commitments stand | `leadership-ownership-006`, `infra-delivery-008`; security content is outside this audit | Phased plan, guardrails, risk register, communication |
| 10 | Multi-region disaster recovery strategy | STAFF-RISK-RELIABILITY, STAFF-COST, LEAD-STAKEHOLDER-COMM, DEL-RISK | Staff | A regional outage stopped sales; the CTO asks for active-active; costs, data loss, split brain | `sysdesign-scaling-008`, `sre-incidents-008`, `sre-targets-008`, studio designs for RPO and invariants | DR strategy with targets, options and drill plan; executive summary; cost-benefit analysis |
| 11 | Inheriting a platform with substantial debt | DEL-DEBT, STAFF-PORTFOLIO, DEL-RISK, DEL-OWNERSHIP, LEAD-STAKEHOLDER-COMM | Lead to Staff | Thin tests, one expert, nervous deployments, a stakeholder who wants a rewrite | `leadership-delivery-003`, `-005`, `arch-styles-009`, `lesson:engineering-refactoring-and-code-review` | Assessment and risk register, prioritised debt plan, stakeholder note |
| 12 | Recovering a failed large initiative | DEL-RISK, DEL-ESTIMATE, LEAD-DECISIONS, STAFF-MODERNIZATION, STAFF-ORG-COMM | Staff | A rewrite is eleven months in at 40 percent of scope and trust has gone; the question is continue, change or stop | `arch-styles-009`, `leadership-delivery-006`, `-002` follow-ups | Technical review and blameless retrospective, options with recommendation, leadership communication, re-plan |

### Rubric ideas, alternatives and limits

| # | Rubric idea | Alternative defensible approaches | Important limitations |
| --- | --- | --- | --- |
| 1 | Diagnosis uses the supplied facts; principles decide between options; exclusions are stated; sequencing delivers interim value; measures; summary suits the reader | Modular monolith first; selective extraction; platform first | Largest scope and hardest to grade; no real organisation to test against; large authoring effort |
| 2 | Finds readers and writers; one writer per dataset; contract before change; decision path and escalation | Shared schema with views and a deadline; split by ownership; keep and govern | Negotiation with real teams cannot be rehearsed |
| 3 | Standards address the actual incident causes; automation over documents; exceptions; adoption measures separate from outcome measures | Library defaults; platform sidecar; policy and review | Must not claim that incidents fell |
| 4 | Figures correct; each saving states its reliability effect; what is not cut is explained | Rightsizing; tiering; commitment discounts; redesign | The Academy has no cost concept or price data; invented prices need care |
| 5 | Each step reversible; one writer at a time; consumer contracts first; stopping rule; funding and ownership of finishing named | Strangler; modular monolith; branch by abstraction (the three studio variants) | Sponsorship and funding talks are not rehearsable |
| 6 | Criteria agreed before options; each side's case stated fairly; reversibility; decider named; revisit conditions | Spike; middle path; time-boxed decision by a named owner | Document only; the working relationship cannot be tested |
| 7 | Largest loss found from data; easy-to-measure metrics avoided; expected effect and check stated | Pipeline speed; review latency; ownership clarity | Needs a dataset and a concept that do not exist; real effect is workplace evidence |
| 8 | Explicit criteria; total cost; lock-in and exit; hybrids; each team's needs | Build a platform; buy; adopt open source; do nothing | Prices fictional; platform concept missing |
| 9 | Phases keep delivery moving; guardrails are automated; risk accepted by its owner; communication to affected teams | Gate by severity; paved-road defaults; dedicated sprint | Security coverage was not part of this audit and must be checked first |
| 10 | Targets before topology; data as the hard part; fencing and failback; drills; phased recommendation | Backup and restore; warm standby; partitioned active-active | Strongest existing coverage; the new work is only the written deliverables |
| 11 | Understand before changing; safety net; ranked by cost; what is not done; communication in business terms | Stabilise first; deliver first; targeted rewrite | A 90-day plan is plausible, not proven |
| 12 | Honest assessment from evidence; sunk cost recognised; options with costs; trust and communication | Stop; narrow scope; restart incrementally | Emotional and political dynamics cannot be rehearsed; blame must stay out of the rubric |

### Recommended first release

Release six cases in one fictional company arc, ordered by scope so the learner moves from two teams to an area. All six reuse existing designs, questions or incident evidence, and together they cover the Staff competencies the audit found missing or only mentioned.

| Order | Case | Why it is in the first release |
| --- | --- | --- |
| 1 | 6: architectural disagreement | Smallest scope; closes `GAP-LEAD-RFC-WRITING` with a written RFC or ADR and a message to both teams; reuses ownership-007 almost unchanged |
| 2 | 2: cross-team database ownership | Closes `GAP-LEAD-DEPENDENCY-OWNERSHIP`; adds a dependency table; bridges Lead to Staff scope |
| 3 | 5: replacing a shared legacy platform | Highest reuse of any case (the lending monolith design and five migration questions); adds the roadmap, rollout plan and risk register missing today (`GAP-STAFF-MODERNIZATION-LEADERSHIP`, `GAP-DEL-PLANNING-EXERCISES`) |
| 4 | 3: standardising reliability | The home of the adoption-plan deliverable (`GAP-STAFF-ADOPTION-PLAN`); reuses the retry-storm incident and the SRE questions; adds systemic risk (`GAP-STAFF-SYSTEMIC-RISK`) |
| 5 | 10: multi-region disaster recovery | Two existing questions already hold the technical reasoning; adds a strategy document, executive summary and cost-benefit analysis, giving a first cost exercise without a new concept |
| 6 | 1: three-year architecture strategy (capstone) | Fills the essential Staff gap (`GAP-STAFF-STRATEGY-WRITING`) by building on the earlier five; ship it last and mark it as the most open-ended |

Deferred to a later release and why: case 4 and case 7 need a cost concept and a metrics concept (`GAP-STAFF-COST-ANALYSIS`, `GAP-DEL-OUTCOME-METRICS`) plus invented datasets; case 8 needs the platform concept (`GAP-STAFF-PLATFORM-STRATEGY`); case 9 depends on security coverage not audited here; case 11 overlaps with case 5; case 12 is valuable but sensitive and best written after the others have shown how to grade a recommendation without blame.

Release rules that follow from the audit: each case states at the top that it is rehearsal; each deliverable has a rubric with several defensible answers; the Academy never records a score or a level; the learner is told which part of the work only a manager, peer or reviewer can judge.

## 4. Assessment boundaries (section 31)

The Academy must not claim to verify:

- Actual organizational influence.
- Actual mentoring outcomes.
- Actual business impact.
- Sustained professional responsibility.
- Successful cross-team adoption.
- Real-world leadership competence.

It can assess or support, with the learner judging their own work: quality of technical reasoning, awareness of constraints, clarity of written proposals (against a checklist), recognition of risks, trade-off analysis, plausibility of a migration plan, and reflection on professional experience (the Story Bank).

| Dimension | What the Academy can do | What needs workplace experience, an interviewer or a human reviewer |
| --- | --- | --- |
| A Explanation, B Worked example | Present primers, lessons and model answers | Nothing beyond reading |
| C Independent recall | Auto-grade recognition and numeric questions; flashcard self-checks | Recall of one's own experience cannot be checked |
| D Applied reasoning | Self-graded open questions against rubrics with must, senior and staff lines | A reviewer or interviewer to judge the quality of a spoken or written argument and to adapt follow-ups; the mock interview follows a fixed order |
| E Implementation | Tests that run (exercises and project stages); not part of these competencies | Not applicable to these competencies |
| F Diagnosis | Incident labs for technical diagnosis | Leading a real incident under pressure needs workplace experience |
| G Design judgment | Studio decisions and judgment rubrics, compared with a reference after the learner commits | A human to challenge the reasoning; for several defensible answers, a reviewer to judge plausibility |
| H Transfer | Several scenarios on one idea | A new real situation |
| I Communication | Structured written artefacts and mechanical story checks | A human reader to say whether a note was clear and persuasive, and an interviewer for spoken delivery |
| J Organizational application | Reflection prompts and rehearsal only; always `external` for these competencies | Workplace evidence: mentee outcomes, adoption and incident data, peer and manager feedback, sustained responsibility over time |

Practical consequences:

- A Staff exercise records that the learner wrote something and compared it with a rubric. It does not say the learner is, or is not, ready for a role.
- Staff-level rubric lines in current questions are follow-through items, not evidence of multi-team scope.
- The learner can paste material into an external assistant. That is the learner's choice, and the result is not an Academy review.
- Where a competency has a section 31 outcome (mentoring, influence, adoption, business impact), `GAP-STAFF-WORKPLACE-EVIDENCE` records that the Academy can only point to external evidence.

## Gaps raised by this audit

| Gap | Priority (draft) | Competencies |
| --- | --- | --- |
| `GAP-LEAD-RFC-WRITING` | high | LEAD-RFC, STAFF-BUILD-BUY |
| `GAP-LEAD-STAKEHOLDER-NOTE` | high | LEAD-STAKEHOLDER-COMM, STAFF-ORG-COMM |
| `GAP-STAFF-STRATEGY-WRITING` | high | STAFF-VISION, STAFF-ORG-COMM |
| `GAP-STAFF-ORG-CONSTRAINTS` | high | STAFF-ORG-COMM, LEAD-INFLUENCE |
| `GAP-STAFF-ADOPTION-PLAN` | high | STAFF-ADOPTION-OUTCOMES, STAFF-STANDARDS |
| `GAP-LEAD-FEEDBACK-PRACTICE` | medium | LEAD-REVIEW, LEAD-MENTORING |
| `GAP-LEAD-ARCH-REVIEW-PRACTICE` | medium | LEAD-ARCH-REVIEW |
| `GAP-LEAD-DEPENDENCY-OWNERSHIP` | medium | LEAD-DEPENDENCIES, DEL-OWNERSHIP |
| `GAP-INCIDENT-LEADERSHIP-LAYER` | medium | LEAD-INCIDENT-LEADERSHIP |
| `GAP-DEL-PLANNING-EXERCISES` | medium | DEL-ESTIMATE, DEL-RISK, DEL-SEQUENCING |
| `GAP-DEL-OUTCOME-METRICS` | medium | DEL-OUTCOMES, STAFF-DEV-PRODUCTIVITY |
| `GAP-STAFF-PLATFORM-STRATEGY` | medium | STAFF-PLATFORM-STRATEGY |
| `GAP-STAFF-COST-ANALYSIS` | medium | STAFF-COST, STAFF-BUILD-BUY |
| `GAP-STAFF-PORTFOLIO` | medium | STAFF-PORTFOLIO, DEL-DEBT |
| `GAP-STAFF-SYSTEMIC-RISK` | medium | STAFF-RISK-RELIABILITY |
| `GAP-STAFF-MODERNIZATION-LEADERSHIP` | medium | STAFF-MODERNIZATION, DEL-MIGRATION-ROLLOUT |
| `GAP-DEL-REFACTOR-PRACTICE` | low | DEL-DEBT |
| `GAP-STAFF-WORKPLACE-EVIDENCE` | outside scope | LEAD-MENTORING, LEAD-INFLUENCE, LEAD-DISAGREEMENT, STAFF-ADOPTION-OUTCOMES, STAFF-ORG-COMM, DEL-OWNERSHIP |

Priorities are drafts; phases are assigned later.
