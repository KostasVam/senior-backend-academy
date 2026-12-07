# Next phase: what the current architecture offers Parts 4 and 5

This is a preparation note, not a plan of record. It maps the features planned for Part 4
(pedagogical architecture and foundations curriculum) and Part 5 (the four interactive
learning features) to what already exists, so that they extend the current systems
instead of duplicating them. Nothing here is implemented yet. Which part owns each former
Part 3 backlog item is recorded in `docs/IMPLEMENTATION_PLAN.md`, "Superseded Part 3 backlog".
Part 4 owns the concept model, the learning architecture and the integration contracts
that Part 5 uses. The plan of record for Part 4 is `docs/PART4_PLAN.md`; where the two
differ, that plan wins.

## What exists and should be reused

| Piece | Where | What it gives the next phases |
|---|---|---|
| Curriculum: 21 modules, 77 subtopics with scope texts | `src/content/curriculum.ts` | The unit that mastery, primers, the roadmap and tracks already share |
| Content schema, validated by zod | `src/domain/content/` | Every item already has `module`, `subtopic`, `tags`, `difficulty`, `format`, `prerequisites` (free text), `misconceptions` and `followUps` |
| Primers, one per subtopic | `src/content/primers/` | Orientation text: the seed of a concept page |
| Flashcard concepts (126) | `src/content/concepts/` | Front and back recall cards, keyed by subtopic |
| Raw attempts and derived replay | `src/domain/replay.ts` | Every score is recomputed from history, so new rules apply retroactively and no migration of scores is needed |
| Mastery (proficiency × evidence) | `src/domain/mastery.ts` | Per subtopic, with freshness and difficulty weights |
| Spaced repetition (SM-2 variant) | `src/domain/srs.ts` | Per item, rebuilt from attempts |
| Roadmap (fix, learn, strengthen, maintain) | `src/domain/roadmap.ts` | Ordering by evidence; already attributes misconceptions |
| Tracks with stages and focus filters | `TrackSchema`, `src/features/track/` | Stages over modules, subtopics and tags, plus design and incident ids |
| Review provenance | `ReviewSchema`, `docs/verification/` | Lets new content carry honest evidence from the start |
| Interactive labs | `src/features/lab/`, `src/features/incident/`, `src/features/code/` | The bases for the System Design Studio, the Production Incident Lab and executable exercises |

## Part 4: how each feature fits

- **Foundations Academy.**
  - Add foundations modules to the curriculum, or a flag on subtopics marking them as foundational.
  - The question schema, mastery and roadmap work unchanged per subtopic. Prefer a `level` on subtopics over a second curriculum.
- **Concept-level learning.**
  - Introduce a `Concept` content type: an id, a subtopic, a definition, key points and links. Concepts sit between subtopics and items.
  - Items and flashcards gain optional `concepts: ConceptId[]`.
  - Mastery stays per subtopic. A per-concept view can be derived from the same attempts through these links, without new stored state.
  - Primers can be split into concepts gradually.
- **Prerequisite relationships.**
  - Today `prerequisites` is free text on questions.
  - Replace it, or complement it, with references to concept ids. The validator rejects unknown ids and cycles.
  - The roadmap then orders "learn" steps topologically and explains blocked steps.
- **Interview relevance metadata.**
  - An optional field on items and concepts, for example `relevance: { roles, frequency, depth }`.
  - It must be backed by a stated rationale, not invented frequencies. Validation keeps it optional until a source of evidence exists.
- **Adaptive learning tracks.**
  - Extend `TrackSchema` stages with entry and exit conditions expressed over mastery states, for example "advance when the stage's subtopics are developing or strong".
  - Track progress is already derived, so conditions are pure functions over `Derived`.
- **Multidimensional mastery.**
  - Today mastery is proficiency × evidence per subtopic. Further dimensions, for example recall versus application, or per concept, can be derived from the same attempts by tagging items with what they exercise.
  - No stored scores: every dimension is a pure function of the attempt history, like the current mastery.
- **Daily learning plans.**
  - A plan is a selection over the roadmap, the due spaced-review items and the active track, under a time budget. It is derived, not stored, apart from the learner's chosen budget.
- **Evidence-based learning workflows.**
  - Treat a learning step as predict, then check, then explain. The data already exists in the form of confidence before feedback, misconceptions and self-assessment against rubrics.
  - A workflow is an ordering over existing item kinds plus a reflection prompt. It needs no new grading engine.
- **Active recall.**
  - Flashcards and open questions already provide recall without options.
  - Add "explain it back" prompts per concept, self-assessed against the concept's key points, with the same cap as open answers.
- **Worked examples.**
  - A content type with steps and a faded variant, where later steps are left for the learner. It is linked to concepts and followed by a transfer exercise.
  - The estimation generator (`src/domain/estimation.ts`) already produces worked steps and is the model to follow.
- **Spaced review.**
  - SRS is per item today. Concept-level review can schedule a concept's items and cards together, by reusing `replayReviews` over the linked items.
  - The 18-hour independence rule must keep applying.
- **Transfer exercises.**
  - Mark items with `transferOf: ConceptId` to record that the same principle is applied in a new context.
  - Analytics can then compare accuracy on near and far transfer from the existing attempts.

## Part 5: the four interactive features

1. **Concept Explorer.** Built on the `Concept` type above, the primers and the search index (`src/app/search.ts`). It is a view, not a new store.
2. **Interactive Engineering Visualizers.**
   - Each visualizer is a pure state machine in `src/domain/` with a React view, tested like the lab checks.
   - Candidates: Kafka consumer groups, delivery semantics, transactions and isolation, locks and deadlocks, thread interleaving, the transactional outbox.
   - Each visualizer links to the concepts it illustrates and records nothing, or records an attempt through the existing pipeline.
3. **System Design Studio.**
   - Extends the System Design Lab: the graph model, the structural checks, the failure injections and the capacity exercises.
   - New work (ADRs, review workflow) adds fields to the scenario workspace, migrated through the existing persistence pipeline.
4. **Production Incident Lab.**
   - Extends the Incident Simulator: typed evidence exhibits, the time budget and the documented 100-point scoring.
   - Richer evidence (traces, dashboards) uses the existing exhibit kinds before any new ones are added.

## Constraints that carry over

- Static site: no backend, accounts, tracking, paid services or external AI.
- Content is validated at build time. New content types get schemas, validator rules, a coverage row and review provenance from the start.
- Scores remain learning indicators, derived by replay, and documented in `docs/ALGORITHMS.md` and on the "How scores work" page.
- Code Lab isolation and its tests stay as they are. New interactive features do not run learner code outside those engines.
