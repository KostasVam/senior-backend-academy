# Competency framework (Part 6.2)

This is the reference against which Part 6.2 audits the Academy. It is an original synthesis for
curriculum planning. It is **not a certification standard, a hiring rubric or a promotion
guide**: passing everything in the Academy demonstrates rehearsed knowledge and reasoning, never
a career level.

The machine-readable catalogue is in `audit/competencies/`. Sources, with access dates, versions,
limitations and licence terms, are in `audit/competencies/sources.json`. All descriptions below
are paraphrased; no framework is reproduced.

## Sources read

| Source | What it was used for | Status |
| --- | --- | --- |
| GitLab backend Senior and Staff pages (CC BY-SA 4.0) | Concrete technical and leadership expectations at two adjacent levels | Read |
| Monzo Engineering Progression Framework v4.0 (Feb 2025) | Impact and scope as the drivers of level; the "shapes" of Senior; a scope ladder up to company | Read |
| Monzo Senior Staff+ interview post (May 2025) | What interviews can and cannot observe | Read |
| SFIA 9 levels of responsibility and five skill pages | Generic attributes of seniority (autonomy, influence, complexity, knowledge) | Read; licence restricts copying, so cited for the idea only |
| StaffEng (Will Larson) | Staff archetypes and what Staff engineers spend time on | Read |
| Dropbox career framework IC4–IC6 | A second ladder whose Staff scope differs from Monzo's | Read |
| Google SRE book (table of contents), Google code review guide, OWASP ASVS 5.0 chapters | Topic boundaries of the technical families | Structure read; chapter bodies not read |
| NIST SSDF (SP 800-218) | Topic boundaries of secure development | PDF text extracted locally; the four practice groups (PO, PS, PW, RV) confirmed |
| SWEBOK v4 | Intended as a topic reference | **Not accessible** (403); not cited |

## Seniority is several dimensions, not one

Every source separates *what you can do* from *where and how far it reaches*. SFIA does it with
generic attributes (autonomy, influence, complexity, knowledge); Monzo says impact is the main
driver and scope an additional measure; Dropbox states that code-fluency expectations stop rising
after its senior-equivalent level. The audit therefore uses these dimensions separately:

| Dimension | Question | Can the Academy observe it? |
| --- | --- | --- |
| Technical depth | How far down does the engineer's understanding of a mechanism go? | Yes, through questions, exercises, projects |
| Problem complexity | How many interacting constraints can they hold at once? | Partly, through designs and incidents |
| Engineering judgment | Do they choose well between alternatives and know what they are trading? | Partly, through open answers against rubrics |
| Autonomy | How much direction do they need? | No; the Academy sets the problem |
| Scope of responsibility | Task, feature, system, area, several teams, organization? | No; it can only be simulated |
| Operational ownership | Do they own what they ship in production? | No; incidents rehearse the diagnosis only |
| Communication | Can they explain and defend reasoning to others? | Partly, through written open answers and self-review |
| Enabling others | Do others get better because of them? | No |
| Organizational influence and time horizon | Do decisions they shape stick across teams and years? | No |

The last four rows need real-world evidence. They map to gap type G14 and coverage dimension J.

## Role matrix

These are synthesized, illustrative expectations, not universal job definitions. "Lead" is
treated as a **role** (technical lead of a team or effort) rather than a level: Monzo says
explicitly that Senior and tech lead are not synonymous, and some engineers hold a lead role below
Senior. The Lead column therefore lists what the role adds wherever it is held; it can
co-occur with Senior. The catalogue's `expectedFrom: lead` means "expected of whoever holds the
lead role", not a level between Senior and Staff. Time horizons are illustrative, not taken from a
source.

| Aspect | Mid-level (baseline) | Senior | Lead (role) | Staff |
| --- | --- | --- | --- | --- |
| Depth | Applies known mechanisms correctly | Understands mechanisms well enough to debug them across layers | As Senior, plus enough breadth to judge others' work | Deep in at least one domain; broad enough to set its direction |
| Complexity | Well-defined tasks | Ambiguous features and projects; complex production issues | A team's whole set of work and its dependencies | Ill-defined problems whose boundaries must first be found |
| Autonomy | Needs some direction | Delivers from unclear requirements | Turns goals into a plan for others | Chooses which problems are worth solving |
| Decision responsibility | Local implementation choices | Design of a feature or service, with trade-offs explained | Decisions binding the team; escalation path | Decisions and standards that bind several teams |
| Scope | Task | Project or system | Team or effort | Area, several teams or the organization (varies by company) |
| Operational ownership | Fixes defects in own code | Owns the reliability of what they build; resolves incidents in their area, and may lead one | Owns the team's on-call health and follow-ups | Reduces whole classes of incident; reliability strategy |
| Communication | Explains own work | Explains risk to non-engineers; writes design proposals | Facilitates decisions; resolves disagreement | Writes strategy others adopt; represents engineering to the business |
| Technical influence | Own code | Code review and mentoring in the team | The team's practices and standards | Standards, guardrails and platforms across teams |
| Time horizon | Days to weeks | Weeks to a quarter | A quarter to a half | Quarters to years |

### Worked example: database migrations

- **Mid-level:** implements a migration following the team's procedure and knows how to roll it
  back.
- **Senior:** designs an expand-and-contract migration that is safe under production traffic,
  knows which statements take which locks, validates the data and prepares recovery.
- **Lead:** sequences the migration across the services and people involved, defines the rollout
  stages and communicates the operational risk.
- **Staff:** turns repeated migrations into a standard with reusable guardrails (for example lint
  rules for locking DDL), drives adoption and measures whether incidents fell.

## Staff archetypes

From StaffEng, paraphrased. Archetypes describe how organizations use Staff engineers, not job
descriptions, and most companies emphasize one or two:

- **Tech Lead:** guides the approach and execution of a team or a small group of teams.
- **Architect:** owns the direction and quality of a complex technical domain over time.
- **Solver:** goes deep on a hard, high-risk problem and moves on once it is contained.
- **Right Hand** (the specification calls it the strategic technical partner): extends a senior
  leader's reach across a large organization.

Common to all four: setting and editing technical direction, mentoring and sponsorship, bringing
engineering perspective to decisions, exploring ambiguous problems, and the unglamorous "glue"
work that keeps efforts moving. Coding is reduced, rarely zero.

## Where the sources disagree

The audit records these disagreements instead of forcing an equivalence:

1. **What scope "Staff" means.** Dropbox's Staff (IC5) already sets multi-team, multi-year
   strategy. Monzo's Staff (Level 60) is scoped to large projects with impact across an area, and
   multi-team architecture across a collective begins at Senior Staff (Level 70). GitLab's Staff
   backend engineer is the team's domain expert who represents it to other teams. A competency
   described here as "Staff" means the upper range of these, and the audit says which.
2. **Whether Lead is a level.** Monzo treats tech lead as a hat that can be worn before Senior;
   StaffEng treats Tech Lead as one Staff archetype; other companies use "Lead" as a title. The
   audit treats Lead as a role.
3. **How much code.** Dropbox caps code-fluency expectations at the senior-equivalent level;
   GitLab's Staff page still lists deep codebase dives and identifying slow code across products;
   StaffEng says coding falls but rarely to zero. The audit does not assume Staff engineers stop
   needing technical depth.
4. **Behaviours versus impact.** GitLab lists many specific behaviours; Monzo deliberately avoids
   checklists and rejects numeric levelling. The audit uses per-dimension states and no scores,
   closer to Monzo's position.
5. **Strategy as a skill or a role.** SFIA attaches policy and strategy setting to its higher
   levels across all skills; StaffEng treats strategy as work that the organization must make room
   for. The Academy can teach the skill of writing a strategy; it cannot provide the room.

## Difficulty is not seniority

At the audited commit the question bank has 795 questions: 146 foundational, 331 intermediate,
244 advanced and 74 expert (recalculated; identical to the earlier baseline). Difficulty measures
how hard a question is to answer, not the professional scope it represents:

- An expert question about JVM safepoints tests depth. It says nothing about whether the learner
  can lead a migration across ten teams.
- Foundational knowledge (complexity, isolation levels, TCP behaviour) stays essential at Senior
  and Staff; the sources expect Staff engineers to stay technically credible.
- Answering every expert question correctly is evidence of knowledge, not of Staff readiness,
  because scope, autonomy and influence are not exercised by answering questions.
- Organizational impact needs workplace evidence, which the Academy can prepare for (story bank,
  written practice) but cannot verify.

The audit does not relabel any question to raise apparent Staff coverage.

## How the audit uses this framework

- **Catalogue:** 18 competency families (`audit/competencies/families.json`), each holding
  competencies with a stable ID `C-<FAMILY>-<SLUG>`, role expectations and framework references.
- **Coverage per educational dimension, A–J:** explanation, worked example, independent recall,
  applied reasoning, implementation, diagnosis, design judgment, transfer, communication,
  organizational application. Each dimension is recorded separately with an explicit
  "not applicable".
- **Coverage states** are categorical: not applicable, missing, mentioned only, introduced,
  substantively taught, independently assessed, practised in a realistic scenario, implementation
  opportunity available, requires external professional experience, not yet inspected. They are
  not a linear scale and are never summed into a percentage.
- **Gaps** use the types G1–G14 of the specification and are recorded in
  `audit/competencies/gaps/*.json`.
- **Audit confidence** says how each record was established: inspected (every resource behind
  it read, at least as an excerpt of prompt, answer and rubric), sampled (a subset read), automated only, or not
  inspected.
