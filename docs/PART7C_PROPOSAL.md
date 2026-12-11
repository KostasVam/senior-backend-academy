# Part 7C proposal: Staff Engineering & Technical Leadership Lab

**Status: proposal only.** Nothing here is implemented. The Lab is not to be built until the owner
approves a separate implementation specification.

**Evidence:**

- `docs/STAFF_ENGINEERING_COVERAGE.md`: leadership questions, rubrics, the Staff extension,
  interview scenarios, the Story Bank, project ADRs and the 12 case-study candidates.
- `docs/COMPETENCY_GAPS.md`.
- `audit/competencies/`.

## Why

**What the Academy has today.** It teaches and assesses leadership through:

- 20 leadership questions, 17 of them open and checked against rubrics;
- narrated "tell me about a time" answers;
- the Story Bank;
- the decision records of the four Studio designs.

**What is missing.** The learner never writes the documents Staff engineers are judged by:

- an RFC;
- a strategy;
- an adoption plan;
- a stakeholder decision note;
- a risk register;
- a roadmap.

**Most "staff" rubric lines are single-team in scope.** Of the 23 staff-labelled lines in the
leadership questions, only a few are explicitly cross-team, for example spreading a lesson to
other teams or planning dependencies across teams. The rest describe follow-through within one
team.
They were not relabelled during the audit.

## Boundaries that the Lab must state on every case

The Lab rehearses reasoning and writing. It cannot verify:

- organizational influence;
- mentoring outcomes;
- business impact;
- sustained responsibility;
- adoption across teams;
- real leadership competence.

These remain dimension J, "requires external professional experience", recorded as
`GAP-STAFF-WORKPLACE-EVIDENCE` (outside scope). The Academy never records a score or a level for
this work. Each rubric names the parts only a manager, peer or human reviewer can judge.

## Shared exercise architecture

One reusable format serves every written deliverable.

**The learner receives:**

- a brief, with the situation, constraints and the deliverable;
- any supplied data or exhibits.

**The learner then:**

1. writes a draft in a structured editor, with sections the case defines;
2. checks the draft against a rubric of criteria, each with several defensible answers;
3. compares it with an annotated reference that shows one good answer and the alternatives that
   are also defensible;
4. writes a short reflection;
5. can save a link to a Story Bank entry where the work relates to real experience.

**Storage and grading.** Drafts are stored locally, like notes, and they are exported and synced
with the rest of the learner's data. No grading by the application.

The same format closes several smaller gaps:

| Gap                                 | Deliverable in the shared format                                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `GAP-ARCH-ADR-WRITING`              | An ADR written from a supplied context                                                                                             |
| `GAP-PROJECT-SELF-REPORTED-WRITING` | Rubrics and references for the ADRs and guarantees the projects already ask for                                                    |
| `GAP-LEAD-STAKEHOLDER-NOTE` (high)  | A one-page decision note for non-engineers                                                                                         |
| `GAP-LEAD-FEEDBACK-PRACTICE`        | Written review feedback on a supplied diff, and mentoring feedback on a described situation. Absorbs the code-review practice gap. |
| `GAP-LEAD-ARCH-REVIEW-PRACTICE`     | A review of someone else's design, reusing a Studio design with planted weaknesses                                                 |
| `GAP-DEL-PLANNING-EXERCISES`        | An estimate with ranges, a risk register and an incremental slicing                                                                |
| `GAP-FWK-FRAMEWORK-DECISIONS`       | A framework upgrade or replacement decision note                                                                                   |

## Case-study catalogue: first release

The first release is six cases in one fictional company, ordered by scope. Each case reuses
existing designs, questions or incident evidence.

| Order | Case                                         | Main deliverables                                                         | Gaps                                                                                                           |
| ----- | -------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1     | Resolving a major architectural disagreement | RFC or ADR; a message to both teams                                       | `GAP-LEAD-RFC-WRITING` (high; absorbs the long-form writing gap)                                               |
| 2     | Resolving cross-team database ownership      | Ownership proposal; dependency table                                      | `GAP-LEAD-DEPENDENCY-OWNERSHIP`                                                                                |
| 3     | Replacing a shared legacy platform           | Migration roadmap; rollout plan; risk register                            | `GAP-STAFF-MODERNIZATION-LEADERSHIP` (depends on `GAP-ARCH-MODERNIZATION-CONCEPTS` in 7D)                      |
| 4     | Standardizing reliability across services    | Standard; adoption plan; success measures                                 | `GAP-STAFF-ADOPTION-PLAN` (high), `GAP-STAFF-SYSTEMIC-RISK` (depends on `GAP-INCIDENT-LEADERSHIP-LAYER` in 7B) |
| 5     | Multi-region disaster recovery strategy      | Strategy document; executive summary; cost-benefit analysis               | Supports `GAP-STAFF-ORG-CONSTRAINTS` (high)                                                                    |
| 6     | Three-year architecture strategy (capstone)  | Technical strategy: diagnosis, guiding principles, exclusions, sequencing | `GAP-STAFF-STRATEGY-WRITING` (high), `GAP-STAFF-ORG-CONSTRAINTS`                                               |

**Teaching that goes with the cases.** It is short concept material, not new registries:

- organizational constraints, incentives and timing (`GAP-STAFF-ORG-CONSTRAINTS`);
- the structure of a strategy (`GAP-STAFF-STRATEGY-WRITING`);
- adoption, meaning sponsors, early adopters and measures (`GAP-STAFF-ADOPTION-PLAN`).

**Second release.** These cases need concepts or datasets that do not exist yet:

| Case                                  | Gap                                          | Prerequisite                  |
| ------------------------------------- | -------------------------------------------- | ----------------------------- |
| Reducing infrastructure cost          | `GAP-STAFF-COST-ANALYSIS`                    | `GAP-PERF-CAPACITY-COST` (7D) |
| Improving engineering productivity    | `GAP-DEL-OUTCOME-METRICS`                    | A metrics concept             |
| Build versus buy across several teams | `GAP-STAFF-PLATFORM-STRATEGY`                | A platform concept            |
| Portfolio prioritization across teams | `GAP-STAFF-PORTFOLIO`                        | None listed                   |
| Internal developer platform           | `GAP-DESIGN-STAFF-SCOPE` (from the 7A audit) | None listed                   |

The remaining candidates are deferred, with reasons given in `docs/STAFF_ENGINEERING_COVERAGE.md`:

- leading a security initiative;
- inheriting technical debt, which overlaps case 3;
- recovering a failed initiative, which is best written after the others have shown how to grade
  without blame.

## Integration

- **Studio.** Case 1 reuses `design-monolith-migration` decisions, and the architecture-review
  exercise reuses Studio designs.
- **Story Bank.** The reflection step can link a story, but the Lab does not score stories.
- **Staff extension.** `specialization:staff-engineering` gains a stage that points to the Lab.
  No new track is created.

## Acceptance criteria

**Each case has:**

- a brief;
- constraints, both business and organizational;
- the deliverables in the shared format;
- a rubric with at least two defensible approaches;
- an annotated reference;
- a statement of what only workplace evidence can show.

**Coverage.** All gaps of this proposal that are listed as first release are closed or re-scoped
by the owner.

**No numeric scores.** The application records nothing that could read as a seniority level.

**Checks.** `npm run check` passes, and the audit mappings are updated. In the audit,
dimension I for the affected competencies may move to "practised". Dimension J stays external.

## Verification

- **Second-model review.** Each case and its rubric get a second-model review for internal
  consistency and for any overclaiming.
- **Factual claims.** Claims about practice (for example how RFC processes usually work) cite
  sources or are worded as one common approach.
- **Human review.** It is not claimed. If the owner arranges one later, it is recorded separately.

## Out of scope

- Grading free text automatically.
- Peer review between learners.
- Any claim of certifying Staff readiness.
