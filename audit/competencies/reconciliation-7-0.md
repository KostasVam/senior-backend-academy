# Part 7.0 audit reconciliation

Date: 2026-12-11.
Baseline: the Part 6.2 audit at commit `7f0c5a9`. The data was unchanged at `499eeaa`, apart from the gap lifecycle fields.
This file records how the remaining inspection, the reclassification and the independent review changed the audit. Changes to the competency catalogue are reported separately from changes caused by new content. New Part 7.0 content is mapped later, in P7.0.5, and is not counted here.

## What was done

| Task                                                                                                                       | Method                                                                                                                                       | Inspection record                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Read every resource the Part 6.2 audit had not inspected: 98 questions, 42 flashcards, 20 concepts, 4 primers and 1 lesson | Three Sonnet agents read the complete bodies and mapped what each resource teaches or assesses                                               | `inspection/p7-0-unread-algorithms.json`, `p7-0-unread-jvm-python.json`, `p7-0-flashcards-concepts-fallback.json`         |
| Reclassify the 60 "fallback D" mappings                                                                                    | Each question was read and classified as genuine applied reasoning, recognition only, or not bearing on the competency                       | `p7-0-flashcards-concepts-fallback.json`                                                                                  |
| Read in full every resource behind the 26 sampled competencies that Part 7.0 or 7D depends on                              | Three Sonnet agents (ARCH and REL; CONC, LANG and TEST; DB, DIST, PERF and SEC), plus a fourth for five resources the third had not finished | `p7-0-full-arch-rel.json`, `p7-0-full-conc-lang-test.json`, `p7-0-full-db-dist-perf-sec.json`, `p7-0-full-remaining.json` |
| Re-review the final Part 6.2 corrections, read the system-design lessons, and assess the overlap sets                      | An independent Opus agent, given the content and the corrections but not the coordinator's conclusions                                       | `p7-0-independent-review.json`                                                                                            |

**Limits of what the agents read.**

- Designs and incidents were read in the sections that bear on each competency, as the brief allowed.
- The group that read DB, DIST, PERF and SEC stripped most follow-up key points.
- The CONC, LANG and TEST group read its resources in full. It admitted applying three rules mechanically. The coordinator rechecked the rule-based changes as follows:
  - **"Lessons credit A and B only".** Applied as written. Items embedded in a lesson are mapped separately.
  - **"Closed items lose C and G".** Applied as written. This is consistent with the Part 6.2 validator rule.
  - **"Boolean, ordering and matching items are recognition only".** Rechecked on all seven affected items by reading them:
    - `java-gc-001`, `concurrency-jmm-005`, `concurrency-jmm-006` and `concurrency-locks-007` apply the concept to a scenario, so they keep D.
    - The other three check a fact or a procedure, so they are recognition only.

## Changes to mappings

| Item                                                                    | Before | After                                                                              |
| ----------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------- |
| Mappings                                                                | 1,584  | 1,738                                                                              |
| Added                                                                   |        | 192 (180 for previously unread resources; the rest from full reads and the review) |
| Removed                                                                 |        | 36 (mappings that did not bear on their competency, and overlap moves)             |
| Dimensions changed on a kept mapping                                    |        | 129                                                                                |
| Recognition-only mappings (new marker `recognitionOnly`, no dimensions) | 0      | 50                                                                                 |
| Mappings carrying the "assigned mechanically" fallback note             | 60     | 0                                                                                  |

**Disposition of the 60 fallback mappings**, final state after every group:

- 29 keep D, with rewritten limits.
- 26 are recognition only.
- 5 are removed as not bearing on the competency.

The fallback group alone proposed 33, 22 and 5. Four more items became recognition only when the full-read groups read them. Two of these moved to a better home: `arch-tactical-005` to `C-MSG-OUTBOX-INBOX`, and `arch-styles-006` to `C-ARCH-ADR-DECISIONS`.

**Schema.** A mapping may now be `recognitionOnly: true` with an empty dimension list. Such a mapping supports no coverage state. The schema enforces that a recognition-only mapping has no dimensions and that every other mapping has at least one.

## Changes to coverage states (33)

The validator requires every strong state to rest on a semantic mapping on that dimension. Every change below follows either from evidence read in full or from a supporting mapping that was removed.

### Raised (13)

| Competency                  | Dim  | Change                     | Evidence                                                                                                                                                                                                |
| --------------------------- | ---- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C-ARCH-DDD-BOUNDED-CONTEXTS | E    | mentioned → implementation | `exercise-py-money-value-object` implements a value object (tactical only)                                                                                                                              |
| C-ARCH-HEXAGONAL-LAYERING   | G    | introduced → assessed      | open `patterns-applied-007` and `arch-principles-006`                                                                                                                                                   |
| C-ARCH-LEGACY-MODERNIZATION | A, B | introduced → taught        | `design-monolith-migration` reference solution                                                                                                                                                          |
| C-ARCH-LEGACY-MODERNIZATION | F    | missing → introduced       | migration injections in the same design (narrative)                                                                                                                                                     |
| C-CONC-CONCURRENCY-TESTING  | C, I | missing → assessed         | open `testing-integration-008` (force a race deterministically)                                                                                                                                         |
| C-DB-QUERY-PLAN-DIAGNOSIS   | F    | introduced → assessed      | eight plan-reading items                                                                                                                                                                                |
| C-DIST-TIME-ORDERING-CLOCKS | D    | introduced → assessed      | `distsys-consensus-003`, `-005`, `-006`                                                                                                                                                                 |
| C-DIST-TIME-ORDERING-CLOCKS | E    | mentioned → implementation | `rate-limiter/refill` and `satellite-telemetry/store` (wall-clock defences only; no logical clocks)                                                                                                     |
| C-SD-FAILURE-BOUNDARIES     | A, B | introduced → taught        | resilience and distributed-basics lessons, read in full                                                                                                                                                 |
| C-SD-SCALING-PARTITIONING   | B    | introduced → taught        | `distributed-hot-partitions` (key and skew strand only)                                                                                                                                                 |
| C-SEC-OAUTH-OIDC            | D    | introduced → assessed      | `security-identity-002`, `-003`, `-007`                                                                                                                                                                 |
| C-SEC-OAUTH-OIDC            | I    | missing → introduced       | open `security-identity-003` (revocation)                                                                                                                                                               |
| C-STAFF-COST                | C, D | introduced → assessed      | the review found the Part 6.2 lowering reason wrong. `infra-delivery-003` and `leadership-ownership-002` have must lines on total cost. The limits now say: qualitative, team scope, no growth figures. |

### Lowered (20)

| Competency                      | Dim  | Change                                          | Reason                                                                                                                                    |
| ------------------------------- | ---- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| C-ARCH-HEXAGONAL-LAYERING       | F    | introduced → mentioned                          | the only F was a code snippet                                                                                                             |
| C-CONC-CONCURRENCY-TESTING      | F    | introduced → mentioned                          | experiments use supplied tests                                                                                                            |
| C-CONC-DEADLOCK-DIAGNOSIS       | H    | assessed → introduced                           | H was credited from an item embedded in a lesson                                                                                          |
| C-CONC-LOCKING-DESIGN           | H    | assessed → introduced                           | no mapping carries H after the full read. The coordinator had first rejected this lowering; the validator showed the rejection was wrong. |
| C-DB-REPLICATION-FAILOVER       | F    | missing → mentioned                             | design injections give symptom narratives only (a raise in name, a correction in substance)                                               |
| C-DIST-TIME-ORDERING-CLOCKS     | C, F | introduced → mentioned                          | no C-bearing resource; F was a described timeline                                                                                         |
| C-LEAD-REVIEW                   | G    | assessed → introduced                           | overlap move: `arch-principles-006` keeps only I on LEAD                                                                                  |
| C-MSG-BACKPRESSURE-LAG          | H, I | assessed → introduced                           | overlap moves removed the resilience lesson and `distsys-resilience-007` from MSG                                                         |
| C-PERF-NETWORK-LATENCY-ANALYSIS | C    | introduced → mentioned                          | closed items only                                                                                                                         |
| C-PERF-THREAD-DUMP-SATURATION   | B    | taught → introduced                             | overlap move: a single-choice item is not a worked example; the deadlock lesson was moved out                                             |
| C-SD-FAILURE-BOUNDARIES         | E, H | implementation → missing; assessed → introduced | overlap moves: the retry exercise and `patterns-creational-010` were moved to NET and REL                                                 |
| C-SD-FINANCIAL-CORRECTNESS      | B    | taught → introduced                             | the only worked example covers representation and allocation, not ledgers                                                                 |
| C-SEC-OAUTH-OIDC                | F    | introduced → mentioned                          | the only F was a flawed snippet                                                                                                           |

One proposed change was rejected, and is kept as proposed: lowering H of `C-CONC-SHARED-STATE-AND-RACES`. A closed transfer item can assess H, because only C is barred from closed items. This H keeps a supporting mapping.

## Confidence

|                                                                         | Before | After |
| ----------------------------------------------------------------------- | ------ | ----- |
| Competencies whose mapped resources were all read in full (`inspected`) | 59     | 85    |
| Sampled                                                                 | 106    | 80    |

**All 26 competencies that Part 7.0 and 7D depend on are now `inspected`.** A competency was raised only when every resource mapped to it had been read in full by a Part 7.0 group or by the review. Six of the 26 needed the extra group (`p7-0-full-remaining`).

**The other 80 stay sampled.** They are not claimed as exhaustively reviewed.

## Gaps

No gap was withdrawn and none was added.

### Narrowed or corrected (16)

The evidence of each now ends with a "Part 7.0 audit closure" note.

| Gap                                  | Change                                                                                                                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GAP-DB-MIGRATION-PRACTICE`          | the mechanism is explained and assessed in text. What was missing is observation; reworded per the review. A stale limitation was removed and the inspected list completed. |
| `GAP-DB-FAILOVER-PROMOTION`          | promotion is taught in two design injections. What remains: nothing in the databases domain, no failover evidence to read, nothing executed.                                |
| `GAP-ARCH-MODERNIZATION-CONCEPTS`    | the design teaches the techniques after an attempt. Missing narrows from A, B, E to A, E (teaching before the attempt, implementation).                                     |
| `GAP-ARCH-DDD-REGISTRY-PRACTICE`     | four stale claims corrected. Registry concepts and an aggregate exercise are still missing.                                                                                 |
| `GAP-ARCH-HEXAGONAL-STRUCTURING`     | G is assessed. Missing narrows to H, E.                                                                                                                                     |
| `GAP-ARCH-ADR-WRITING`               | ADRs are requested in ferry-reservation stages but never modelled or assessed                                                                                               |
| `GAP-PROJECT-TRACING-LOGGING`        | an executable retry exercise and the rate-limiter failure tests exist. Correlation and tracing are still missing.                                                           |
| `GAP-DESIGN-TENANT-ISOLATION`        | resilience isolation is covered twice. Isolation by tenant is still missing.                                                                                                |
| `GAP-DB-SCHEMA-DESIGN-PRACTICE`      | `rest-api/schema` checks constraint violations (external, learner-reported)                                                                                                 |
| `GAP-DIST-CLOCKS-ORDERING-PRACTICE`  | D is assessed. Missing becomes C, E, H, I.                                                                                                                                  |
| `GAP-PERF-BENCHMARK-PRACTICE`        | A is present. Missing becomes E, F.                                                                                                                                         |
| `GAP-PERF-LATENCY-ATTRIBUTION`       | an ORM trace case and a hop budget exist. Network-hop attribution is still missing.                                                                                         |
| `GAP-SEC-OAUTH-OIDC-THIN`            | C and I are partly present. Missing becomes A, B, G.                                                                                                                        |
| `GAP-SEC-TENANT-ISOLATION`           | four more fragments listed. The conclusion is unchanged.                                                                                                                    |
| `GAP-CONC-LOCKING-DESIGN-ASSESSMENT` | a one-blank lock choice exists. The gap is otherwise unchanged.                                                                                                             |
| `GAP-CONC-CONCURRENCY-TESTING`       | written recall and communication exist (`testing-integration-008`). Writing and running a test is still missing.                                                            |

### Gap references changed by the overlap review

| Gap                                 | Change                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `GAP-LEAD-FEEDBACK-PRACTICE`        | references `C-LEAD-REVIEW` only                                                             |
| `GAP-INCIDENT-MIGRATION-LOCK-QUEUE` | no longer references `C-DEL-MIGRATION-ROLLOUT` and `C-INFRA-DEPLOYMENT-STRATEGIES-ROLLBACK` |

## Re-review of the final Part 6.2 corrections

| Correction                                                       | Verdict                                                                           | Action                                                                                                                      |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| C added to four SQL exercises for `C-DB-SQL-QUERYING`            | correct; two more write-from-scratch exercises qualified                          | C added to `exercise-sql-dedupe` and `-upsert-counters`                                                                     |
| C added to `distsys-resilience-008` for `C-NET-TIMEOUTS-RETRIES` | incorrect: the question is about backpressure                                     | reduced to D; `patterns-creational-010` (open, timeouts and bounded retries) mapped with C, D, G, I; the state is unchanged |
| B = taught for `C-SD-FINANCIAL-CORRECTNESS`                      | overstated                                                                        | B = introduced; limits and teaches corrected                                                                                |
| E removed from `exercise-py-top-k`                               | correct, incomplete                                                               | mapping removed                                                                                                             |
| E removed from `rate-limiter/refill` (clocks)                    | partly incorrect                                                                  | E restored with limits; `satellite-telemetry/store` added                                                                   |
| `C-STAFF-COST` C and D lowered                                   | incorrect reason                                                                  | restored to assessed with scope limits                                                                                      |
| `C-STAFF-ORG-COMM` lowered                                       | correct                                                                           | none                                                                                                                        |
| `GAP-DB-MIGRATION-PRACTICE` rewrite                              | one misleading sentence, two stale fields                                         | corrected                                                                                                                   |
| `GAP-SEC-TENANT-ISOLATION` rewrite                               | conclusion correct, fragments incomplete                                          | fragments added                                                                                                             |
| Log of the Part 6.2 script                                       | said 147 fallback annotations; the data had 60                                    | 60 is correct; this report supersedes the log                                                                               |
| Duplicates                                                       | two mapping pairs (`design-monolith-migration` on DEL and on STAFF-MODERNIZATION) | merged                                                                                                                      |
| `C-REL-POSTMORTEM-LEARNING.concepts`                             | wrongly linked to `code-review`                                                   | link removed                                                                                                                |

## Consolidation (owner decision 4)

**Decision: no competency is merged or retired.**

**The test.** For each of the seven overlap sets named in the Part 6.2 report, and one found during this review, the test was whether the entries describe the same observable capability. None do. They differ in the following ways:

| Overlap set                                                     | How the members differ                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| Root cause analysis and postmortem learning                     | analysis against the written follow-up                     |
| Timeouts and retries, resilience patterns, failure boundaries   | values and budgets, mechanisms, and system-level placement |
| Overload in a service and lag in a broker                       | where the queue lives                                      |
| Code review practice and leading review                         | what is found against how it is communicated and run       |
| Thread-dump saturation and deadlock diagnosis                   | slow progress against no progress                          |
| Decisions, ADRs and trade-off communication                     | process, artifact and technical comparison                 |
| Migration rollout, deployment strategies and schema migration   | plan, release mechanism and DDL analysis                   |
| **New set:** scaling and partitioning against partitioning skew | whether and how to scale against the partition scheme      |

**What changed instead.**

- **Boundaries.** Each of the 19 competencies involved now has a `boundary` statement, a new optional field in the competency schema, saying where it ends.
- **Mappings.** About 15 mappings that claimed a neighbour's content were moved or removed.
- **No crosswalk.** Because nothing was retired, no crosswalk or alias is needed, and no gap references a retired id.
- **Registry.** The application's concept registry was not changed for consolidation.

**Uncatalogued capabilities.** These were found during reading. Following owner decision 4, no new competency was added. Each is recorded here for a later decision:

| Capability                                                                 | Content that teaches it                                                     |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Version control and Git fluency                                            | `arch-styles-011` to `013` and the Git lesson                               |
| Java language fundamentals: scope, access, sealed types and pattern switch | several `java-contracts` and `java-lang` items, mapped with explicit limits |
| Design-pattern vocabulary                                                  | the pattern flashcards, mapped weakly to `C-ARCH-SOLID-DESIGN`              |

## Audit rules recorded (not new validator rules)

- **Fill-blanks with options.** A fill-blanks item whose blanks offer options is a closed choice and gives no C. The agents mapped all such items as D.
- **Closed items with model answers or follow-ups.** The model answer or follow-up prompt attached to a closed item is not graded. It gives no C or I evidence.
- **Lessons.** A lesson credits A and B only. Its embedded practice items are mapped as the questions they are.

## What remains sampled or unverified

- **Sampled competencies.** 80 competencies outside the Part 7.0 and 7D dependencies remain sampled.
- **This reconciliation.** It was applied by the coordinator from the agents' outputs and the review. The applied changes, as opposed to the review's own findings, were not reviewed again by an independent model. The Part 7.0 assessment reviewer (P7.0.5) receives a sample of them.
- **Model review only.** Every reading here was done by a model. None is a human review.
