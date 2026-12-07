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

### Totals (against the baseline)

| Measure                                  | Baseline (`2fb1cbe`) | After Part 4.1 |
| ---------------------------------------- | -------------------- | -------------- |
| Topics mapped to at least one concept    | 74 of 269            | 257 of 269     |
| Topics taught and assessed (substantive) | 51 of 269            | 254 of 269     |
| Topics deferred with a reason            | 0                    | 12             |
| Topics mapped but not yet substantive    | 23                   | 3              |
| Concepts                                 | 60                   | 169            |
| Lessons                                  | 6                    | 40             |
| Questions                                | 696                  | 793 (+97)      |
| Assessable items mapped to a concept     | 281 of 751           | 569 of 848     |

Every domain now has at least two concepts that Test Out can check, and a domain Test Out draws
recall items as well as choice items (`tests/unit/foundationsCompletion.test.ts`). Every essential
objective has an assessment and every concept with an essential objective has instruction from a
reviewed lesson or a linked primer. A draft lesson does not count as instruction.

**What "taught and assessed" does not mean.** It is computed from review status and links. A
topic counts as substantive when its concepts are reviewed, taught, assessed on every objective and
testable, but a concept's objectives can be narrower than the checklist line. The topics below are
substantive by that measure and still have known gaps inside them. "Reviewed" here means a second
model checked the claims against fetched sources and ran the code; no human has reviewed this
content, and the review records name what was not verified.

### By subject batch

| Batch                                | New concepts | New lessons | New questions | Deferred topics                                                                                                              |
| ------------------------------------ | ------------ | ----------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1 Python                             | 10           | 2           | 12            | none                                                                                                                         |
| 2 Software engineering and testing   | 15           | 4           | 11            | dependency management, build systems, CI/CD fundamentals                                                                     |
| 3 Security                           | 7            | 3           | 7             | none                                                                                                                         |
| 4 Discrete maths and architecture    | 8            | 6           | 11            | predicates and quantifiers, proof by contradiction, CPU instructions, registers, ALUs, hardware versus software abstractions |
| 5 Operating systems and Linux        | 13           | 2           | 12            | service configuration                                                                                                        |
| 6 Data structures and algorithms     | 15           | 6           | 14            | none                                                                                                                         |
| 7 Programming and Java               | 15           | 4           | 10            | dependency management (programming)                                                                                          |
| 8 Networking, web, data, distributed | 26           | 7           | 20            | routing                                                                                                                      |

Every deferral states its reason on the topic, shown in `docs/FOUNDATIONS.md`. Two are deferred
because nothing assesses them yet (routing: the lesson teaches longest-prefix matching but no item
assesses it; dependency management: build-tool dependencies are not taught anywhere).

**Drafts resolved.** Hash table, Big O, hash partitioning and counting and collisions were promoted
after their claims were checked against NIST DADS, the Java SE documentation, RFC 9562 and by
executed simulations. Sets, boolean logic, binary integers, the memory hierarchy, system calls,
file descriptors, NAT and TCP flow control now have lessons.

**Still draft (not counted as substantive).**

- `reconciliation`: no fetched authoritative source supports break classes, outer-join matching or
  control totals.
- `normalization`, its lesson and `databases-sql-018`: the formal 2NF definition is unsourced.
- `design-patterns-intent` and the two design-pattern primers: the Gang of Four text could not be
  fetched.

**Mapped, not yet substantive.** `normalization` (draft), `design-patterns` (draft concept) and
`pagination` (`api-pagination` has one question; the only other pagination item measures the cost
of OFFSET, which no objective of the concept claims, so it was not mapped).

### Known gaps inside topics counted as substantive

- Python: packages and circular imports; `Lock`, `Queue` and `ThreadPoolExecutor`; lambdas and
  docstrings; properties and dunder methods; generics and `Protocol` in type hints; `except*` and
  custom exceptions.
- Software engineering: acceptance criteria and traceability; quality attributes and architecture
  views; resolving merge conflicts; information hiding.
- Security: CSPRNGs; incident handling for leaked secrets is taught thinly; 401 versus 403 and
  relationship-based access control; the allow-list half of input validation. The authentication
  topic does not cover login flows, MFA or OAuth/OIDC.
- Computer architecture: main memory is mapped to the memory hierarchy; bandwidth and NUMA are not
  covered.
- Algorithms: most new concepts have choice items only, so they give no recall or transfer
  evidence yet; the two-pointer and prefix-sum techniques are supported by executed traces, not by
  a fetched source. Loop construction itself is assumed (the iteration topic is modelled by control
  flow and recursion).
- Java: the language-basics questions sit in the object-contracts subtopic and should move to
  language types.

### Existing items and history

No existing question was edited. Reviewers removed mappings that did not hold, for example an
advanced item on a level-1 objective, or an exercise whose solution does not use the technique the
objective names. They also dropped the `transfer` dimension wherever the item repeats the lesson's
own example. Ids and revisions are unchanged, so past attempts keep their scores and count only for
the declared dimensions of the remaining mappings.

### Checks

`npm run check` (lint, type check, 1,161 unit and integration tests, content validation),
`content:exercises` (16 SQL and 13 Python), `content:snippets` (83), `content:report -- --check`,
`npm run build` and the 15 Playwright smoke tests all pass.
