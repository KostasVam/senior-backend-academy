# Requirements for future content expansion (Part 9A, P9A.14)

Later phases may bring in material from external sources and from the owner's own study material:
- official documentation and specifications;
- open courses;
- exercise platforms;
- visual algorithm tools;
- books.

This document records what the Part 9A evidence model must keep true when that happens, and what each kind of new material would need. Nothing here is built yet. Part 9A adds no infrastructure for it, on purpose.

The external curriculum audit itself is not done here.

## What the evidence model assumes today

These are the assumptions each later change must respect or deliberately revise:

- **Attempts are facts about an item.** An attempt carries `itemId`, `itemKind` and `itemRev`. An attempt on an older revision stays stored but stops counting (`replay.ts`).
- **The classification is per attempt.** `src/domain/evidence/classify.ts` gives each attempt four properties:
  - a **method**: automatic, executable, self, design or incident. Only automatic and executable count as automatically graded;
  - the **assistance** recorded on it;
  - an **independence** flag;
  - a **correctness rule** for its method.
- **Concept claims come from registry mappings.** An item gives evidence for a concept only through an `assessments` mapping: item, objective and dimensions (`src/domain/content/knowledge.ts`). Teaching resources (`resources`) never give evidence.
- **"Distinct questions", "repeat within 18 hours" and "a question not seen before" are judged by `itemId`.**
- **Reading, watching and project checklists are study, never evidence.**

## Requirements by kind of material

| Material | What the evidence model needs | Status |
|---|---|---|
| Several resources teaching one objective; several explanations of a concept | Teaching resources reference an objective as well as a concept (today `resources` is per concept; lessons already name objectives). Reading any of them stays study, never evidence. The concept page may offer them as alternatives. | Not needed yet |
| External readings (documentation, specifications, book chapters with free text) | A teaching resource kind with a `ReferenceSchema` entry (`src/domain/content/schema.ts`: title, https URL, kind, locator). Opening one is a learning event, never evidence. | Reference shape exists |
| Imported exercises | Each imported item keeps its own id and a provenance record (below). Its method is decided by how it is graded here, not by where it came from. A test run in the learner's browser is `executable`. A result the learner reports from elsewhere is `self`. | Rule stated |
| Executable Java exercise packs | Java cannot run in the browser tab. A result produced by the learner's own machine and typed or pasted back is self-reported, so it counts as `self` unless a later phase adds a verifiable runner. An "executable, local" method would need its own correctness rule and its own tests in `classify.ts` before it counts as automatic. | Owner decision needed later |
| Interactive visual exercises | Visualizers are study today. A visual exercise counts as automatic only if the learner's input is checked by a deterministic function in the app. Otherwise it is study. | Rule stated |
| Parameterised questions and assessment families | **The main change.** Two variants of one question must not count as two distinct questions, as a "new" question for retention, or as independent answers inside the 18-hour window. Question metadata needs a `family` (defaulting to the item id). The classification and the state rules would then use the family where they use `itemId` today: distinct items, repeats, `first`, delayed `new-item`. The attempt keeps the variant id, so history stays exact. | Required before variants ship |
| Unseen challenge variants | They count as retention evidence only when they come from a family the learner has not answered, as above. | Depends on families |
| Personal book chapters and study material | They stay on the learner's device. They are never included in exports shared with the Coach, never in the public catalogue or the MCP server, and never in the repository. References use a locator (chapter or section), not copied text. They are study, never evidence, unless questions are written for them and mapped like any other item. | Rule stated |
| Source provenance | Every imported resource records where it came from: source name, URL, licence, the upstream version or retrieval date, and what was changed. The content validator should reject an imported item without it. Review records (`review`, with a fingerprint) keep working as they do today. | Not built |
| Resource versions | Items already have `rev`, and an answer to an older revision stops counting. Imported items also need the upstream version, so a change upstream can raise `rev` deliberately rather than silently. Teaching resources need a version only for showing staleness; reading is not evidence. | `rev` exists for items |
| Different assessment methods | A new method is added to `Method` in `classify.ts` with three decisions: whether it is automatic, its correctness rule, and which assistance it can record. It is added to the decision tables in LEARNING_EVIDENCE_MODEL.md and to the synthetic learners. Until then, an unknown method must not count as automatic. | Extension point exists |

## Constraints for the audit itself

- The audit compares sources against concept objectives, not against the Academy's resources one by one. The unit is "which objective does this teach or assess, at which level".
- Licences decide what can be imported. Where only linking is allowed, the material is a reference, not content.
- Counts in the audit must be generated from the curriculum, as `scripts/assessment-inventory.ts` does, not typed by hand.
- The 153 essential objectives with a single question, in 123 concepts (ASSESSMENT_COVERAGE_REPORT §2 and §3; regenerate before relying on the numbers), the 15 weak mappings on essential objectives (AI-035) and the essential objective left without an item by the P9A.13 review (`dbr-kinds`) are the first places where new assessed material would change what can be concluded.
