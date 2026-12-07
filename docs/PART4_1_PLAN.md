# Part 4.1: foundations curriculum completion

A bounded content phase on the Part 4 architecture: concept registry, lessons, assessment
pipeline and adaptive learning. No change to the concept model and no Part 5 visualizers.

## Baseline (commit `2fb1cbe`, recalculated)

- 269 foundations checklist topics in 16 domains; 74 mapped to 60 concepts; 195 unmapped.
- The 195 unmapped topics by audit coverage: 23 none, 18 advanced-only, 84 partial,
  70 foundational. These match the figures in the brief.
- 281 of 751 assessable items are mapped to a concept objective.
- Four domains have no concept at all: Python fundamentals, software engineering, testing and
  quality, and security and cryptography.
- Substantive coverage, measured as defined below, was 51 of 269 topics. Of the 60 concepts:
  - 8 had no linked instruction: sets, boolean logic, binary integers, the memory hierarchy,
    system calls, file descriptors, NAT, and TCP flow control;
  - 4 were drafts: hash table, Big O, hash partitioning and reconciliation;
  - 1 was both: counting and collisions.

## Mapped is not the same as taught

`src/domain/content/substance.ts` separates the two, and `docs/FOUNDATIONS.md` and the
Foundations page report them separately.

- **Mapped:** a topic has at least one concept.
- **Taught and assessed (substantive):** every concept that models the topic meets all four
  conditions:
  - its review is not a draft;
  - it is taught by a lesson or by a linked primer;
  - every objective has an assessment;
  - at least two questions are mapped, so Test Out can check it.
- **Deferred:** the topic records the reason it is not covered yet (`deferred` on the topic). A
  topic cannot be both deferred and mapped.

Substantive coverage is still computed from metadata. Whether the linked primer or lesson really
teaches each objective is judged in review, and the review record says what was checked.

## Rules for this phase

- **Reuse before writing:**
  - map existing items first;
  - write instruction only where no primer or lesson teaches the concept;
  - write a question only when no existing item can assess an objective.
- **Mappings respect level and dimension:**
  - foundational items assess level 1 or 2;
  - an advanced item never assesses a level-1 objective;
  - an item declares only the dimensions it really exercises; the validator rejects recall
    from choice items and recognition from open items.
- **History is not inflated.** A mapping makes past attempts count for the declared dimensions
  only. Choice attempts never become recall evidence, and no evidence is created without an
  attempt. Stable ids and revisions are unchanged.
- **Reviews:**
  - authors write drafts;
  - a separate reviewer checks claims against fetched sources and runs the code;
  - the reviewer promotes only what it checked, and the review record names what was not
    verified;
  - a reviewed concept that changes goes back to draft until it is reviewed again.
- **Bounded agents** work on one subject batch each and own their files; the coordinator checks
  every diff.

## Subject batches

| Batch | Domains                                                         | Also resolves                                                                                               |
| ----- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1     | Python fundamentals                                             |                                                                                                             |
| 2     | Software engineering, testing and quality                       | Two draft design-pattern primers                                                                            |
| 3     | Security and cryptography                                       |                                                                                                             |
| 4     | Discrete mathematics, computer architecture                     | Counting and collisions (draft); instruction for sets, boolean logic, binary integers, the memory hierarchy |
| 5     | Operating systems, Linux and infrastructure                     | Instruction for system calls and file descriptors                                                           |
| 6     | Data structures, algorithms and complexity                      | Hash table and Big O (drafts)                                                                               |
| 7     | Programming and object-oriented fundamentals, Java fundamentals |                                                                                                             |
| 8     | Networking, databases, web and backend, distributed systems     | Hash partitioning and reconciliation (drafts); instruction for NAT and TCP flow control                     |

Results and remaining gaps are recorded below, batch by batch.

## Results
