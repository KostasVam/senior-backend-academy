# Roadmap

Stable baseline: `v3.0.0` (Part 6, 2026-12-11; `docs/PART6_REPORT.md`). Earlier baselines:
`v2.0.0` (Part 5.1) and `v1.0.0`.

The phases below are proposals recorded at the close of Part 6. **None is authorised.** Each
needs its own specification and an explicit decision before any work starts. Until then, the
constraints of the current release stand:
- a static site on GitHub Pages
- local-first operation, with all progress in the browser
- no backend, accounts, tracking or paid services
- the existing licences
- learners' historical progress preserved across every change

Known smaller work that does not need a new phase is in `docs/BACKLOG.md`.

| Phase    | Title                                                                  | Status   |
| -------- | ---------------------------------------------------------------------- | -------- |
| Part 6.1 | Optional authentication, cross-device cloud synchronization and backups | Proposed |
| Part 6.2 | Senior and Staff engineering competency coverage audit                  | Proposed |
| Part 7A  | Advanced System Design scenarios                                        | Proposed |
| Part 7B  | Advanced Production Incident scenarios                                  | Proposed |
| Part 7C  | Staff Engineering and Technical Leadership Lab                          | Proposed |
| Part 7D  | Advanced Performance, Reliability and Architecture                      | Proposed |

## Part 6.1 — Optional authentication, cross-device cloud synchronization and backups

**Purpose.** Let a learner who chooses to keep their progress across devices and have it
backed up.

**Constraint changes it would need.** It changes the current constraints (no backend, no
accounts), so its specification must first decide:
- whether the change is acceptable at all;
- how local-first use stays the default and works fully without an account;
- what data would leave the browser, with explicit consent, and where it would be stored and
  under what privacy terms;
- how conflicts merge with the existing replay model;
- how a learner exports and deletes everything.

**Today.** Export and import remain the supported way to move progress.

## Part 6.2 — Senior and Staff engineering competency coverage audit

**Purpose.** Map the Academy's concepts, questions, labs, projects and tracks against the
competencies expected of senior and Staff backend engineers, and record where coverage is
thin or only tested, never taught.

**Starting point.** The gaps already stated in the tracks and in `docs/BACKLOG.md`. An audit
describes coverage; it does not certify anyone.

## Part 7A — Advanced System Design scenarios

New and deeper design scenarios beyond the 16 current ones, using the System Design Studio
contract. It is related to the backlog item to enrich the 12 scenarios that are not yet
enriched.

## Part 7B — Advanced Production Incident scenarios

New and deeper incidents beyond the 10 current ones, using the Incident Lab contract. It is
related to the backlog item to enrich the 6 incidents that are not yet enriched.

## Part 7C — Staff Engineering and Technical Leadership Lab

**Purpose.** Practice for Staff-level work that the Staff engineering extension today covers
only through questions and project reviews: strategy, written decisions, influence, risk and
migration planning.

**Constraint.** It must not infer Staff-level competence from completed activities.

## Part 7D — Advanced Performance, Reliability and Architecture

Deeper material on performance analysis, reliability engineering and architecture evolution.
The deferred project and visualizer candidates in `docs/BACKLOG.md` are its natural inputs.
