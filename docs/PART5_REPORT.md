# Part 5 report: Interactive Engineering Labs

Part 5 added four connected learning tools to the Academy: the Concept Explorer, interactive
visualizers, the System Design Studio and the Production Incident Lab. It did not change the
concept model, the evidence model, the attempt pipeline, routing, the Code Lab's isolation or
the static, browser-only deployment. `docs/PART5_PLAN.md` holds the decisions and a results
section for each work package; `docs/PART5_CONTRACT.md` holds the integration contract. This
report summarises them and records how they were verified.

## Work packages

All 20 packages of the plan are implemented.

| Package | Delivered                                                                                       | Commit               |
| ------- | ----------------------------------------------------------------------------------------------- | -------------------- |
| P5.0    | Baseline audit, plan, contract, visualizer architecture                                         | `f6ac711`            |
| P5A.1   | Concept page views over one canonical explanation (handbook index)                              | `1ecda58`            |
| P5A.2   | Relationship graph with an outline alternative, glossary, faceted search                        | `f306d5e`            |
| P5A.3   | 14 comparison pages, 8 knowledge paths                                                          | `a6ac26b`            |
| P5B.1   | Simulation core, visualizer registry and validation, player, data version 3                     | `96748ab`            |
| P5B.2   | Kafka consumer groups; Kafka delivery semantics                                                 | `dc170ef`            |
| P5B.3   | PostgreSQL transactions and isolation; row locks and deadlocks                                  | `63b9d4c`            |
| P5B.4   | Java thread interleaving; transactional outbox                                                  | `4153cb4`            |
| P5B.5   | Binary and floating point, hash tables, search trees, process memory, graphs, request lifecycle | `fc764a7`            |
| P5C.1   | Studio workflow (18 stages), requirements register, guided and interview modes, data version 4  | `59c97c7`            |
| P5C.2   | Capacity workbench, annotations and boundaries, critical workflows, undo and redo               | `346594e`            |
| P5C.3   | Decision records, structured failure reasoning, design review, Markdown export                  | `745f1e3`            |
| P5C.4   | Four enriched design pilots; the Studio workflow on all 16 scenarios                            | `e9dbd04`            |
| P5D.1   | Evidence workbench: annotated metrics, filterable logs, traces, simulated command output        | `ad441b5`            |
| P5D.2   | Hypothesis notebook, diagnostic actions, mitigation consequences, recovery verification         | `bb63a74`            |
| P5D.3   | Feedback by dimension, alternative paths, blameless postmortem                                  | `92e47e9`, `ad7a05b` |
| P5D.4   | Four enriched pilot incidents; the enhanced interface on all 10                                 | `193be45`            |
| P5E     | Concept, visualizer, lesson and lab links; six engineering journeys                             | `24fb5f5`            |
| P5F     | Verification, reflow and forced-colours fixes, this report                                      | `b4b0855`            |

Other commits in the period fixed the CI workflow (`0d4fa59`, `328f49d`) and the accessibility
test's timing (`42334e8`). `ad7a05b` restored the formatting of `docs/ALGORITHMS.md`, which a
formatter had rewritten in `92e47e9`; history was not rewritten.

## Architectural changes

- **Simulations** are pure models (`src/domain/sim/`) with a fixed interface: initial state,
  action, observation, invariants. A run is a configuration plus an action list, and every
  frame is a replay of it, so step back, reset and replay keep no history and nothing derived
  is stored. Models, views and registry entries load on demand.
- **Visualizer registry** (`src/content/visualizers/`, schema `src/domain/content/visualizer.ts`)
  declares objectives, prerequisites, assumptions, simplifications, versions, guided
  scenarios, predictions, independent checks, applications, references and a review record.
- **Studio** work lives in one optional `studio` record on the existing design workspace; the
  graph format, structural checks and lab score are unchanged.
- **Incident Lab** state (notebook, verification, judgment, postmortem) lives in the incident
  session's free-form state, so it needed no data version.
- **Integration** (`src/domain/concepts/integration.ts`) derives a visualizer's lessons,
  applications and paths, and a lab's concepts, prerequisites, visualizers and paths, from the
  concept registry. There is no second registry, mastery system or learning history.
- Knowledge paths gained a `visualizer` step kind; the visualizer resource kind gained a route.

## Concept Explorer, comparisons and paths

- All 169 registry concepts are reachable, each with up to six views kept in the URL (progress,
  refresher, foundations, mechanism, production, interview). Views show lesson segments,
  diagrams and worked examples in place through the handbook index (120 entries, 212 segment
  references); no explanation is copied.
- A connections view draws each concept's neighbourhood from registry relations, with filters,
  a size limit and a text outline listing every connection.
- Search indexes concepts with alternate names, 112 glossary terms, lessons, primers,
  flashcards, questions, exercises, designs, incidents, comparisons, paths and visualizers,
  with facets kept in the URL.
- 14 comparison pages (shared purpose, why they are confused, a headed table, a decision
  guide, sources).
- 10 knowledge paths. Six are the specification's engineering journeys:

  | Journey                                     | Path                                   | Ends in                                           |
  | ------------------------------------------- | -------------------------------------- | ------------------------------------------------- |
  | Bits to financial correctness               | `bits-to-ledger`                       | allocation exercise, double-entry ledger design   |
  | Memory to production performance            | `memory-to-garbage-collector`          | JVM memory leak and OOMKilled incidents           |
  | Data structures to distributed partitioning | `hash-function-to-partitioned-cluster` | vessel-tracking design                            |
  | Networking to production resilience         | `dns-to-resilient-call` (new)          | retry-storm incident                              |
  | Transactions to event-driven architecture   | `log-to-effectively-once` (reworked)   | idempotency design, duplicate-processing incident |
  | Concurrency to resource management          | `process-to-saturated-pool` (new)      | HikariCP pool incident                            |

  Gaps: the registry has no concept for circuit breakers, cascading failure, synchronization,
  executors or hot partitions. Those steps use the nearest concepts and questions and say so;
  the review records repeat it.

## Visualizers

Twelve, each with guided scenarios, predictions asked before the outcome, a sandbox,
independent check questions from the bank, applications (designs, incidents, exercises),
assumptions, simplifications and references.

| Visualizer                 | What it teaches                                                   | How its outcomes were checked                                        |
| -------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| `kafka-consumer-groups`    | assignment, rebalances, committed offsets, lag                    | Kafka documentation and KIPs; not compared with a running cluster    |
| `kafka-delivery-semantics` | producer retries, idempotence, commit order, idempotent consumers | Kafka documentation; not compared with a running cluster             |
| `transactions-isolation`   | lost update, repeatable read, write skew, serializable            | experiments on PostgreSQL 17.2, replayed in tests                    |
| `locks-deadlocks`          | row locks, waits-for graph, deadlock detection, lock order        | experiments on PostgreSQL 17.2, replayed in tests                    |
| `java-thread-interleaving` | lost increments, monitors, CAS, check-then-act, deadlock          | a Java program on OpenJDK 17; every interleaving enumerated in tests |
| `transactional-outbox`     | dual writes, outbox relay, duplicates, idempotent consumers       | seeded random walks checking the guarantees; no running broker       |
| `binary-floating-point`    | two's complement, IEEE 754 float and double                       | values match a Java program on OpenJDK 17                            |
| `hash-tables`              | String.hashCode, spreading, buckets, resizing                     | values match java.util.HashMap on OpenJDK 17                         |
| `search-trees`             | BST degeneration, B-tree splits and height                        | exact structures and invariants on random inputs                     |
| `graph-traversal`          | BFS, DFS, Dijkstra                                                | compared with independent implementations and Floyd–Warshall         |
| `process-memory`           | stack, heap, reachability, collection, page faults                | model choices, stated as such; not compared with a running JVM       |
| `request-lifecycle`        | DNS, TCP, TLS 1.2 and 1.3, keep-alive, a database pool            | round-trip counts from RFC 9293, 8446 and 5246; latencies are inputs |

Part 5.1 compared five of these with running systems (Kafka 4.1.0, PostgreSQL 17.2, JDK 17,
nginx with curl); the results and what was not compared are in `docs/PART5_1_PLAN.md`
(P5.1.5) and `experiments/`. The table above describes Part 5.

`tests/unit/visualizers.test.ts` replays every scenario, checks invariants after every step and
confirms that each prediction's answer key is what the model does next. Passing these tests
shows that the models behave as designed; it does not show that they reproduce Kafka,
PostgreSQL or the JVM in every detail, and the pages say what each model leaves out.

## System Design Studio and Production Incident Lab

- **Studio**: all 16 scenarios use the 18-stage workflow: register with challenges, nine
  capacity calculators with units and shown working, annotations and boundaries, critical
  workflows, decision records with supersession, structured failure reasoning, review and a
  Markdown export. Enriched pilots: bank transfers, event-driven e-commerce, ticket booking,
  lending-monolith migration. Judgment never enters the lab score (tested).
- **Incident Lab**: all 10 incidents use the notebook (six statuses; the app never asserts
  that a hypothesis is confirmed), correlation of evidence by time, diagnostic actions
  with educational time costs and simulated outputs, mitigation consequences, recovery
  verification kept apart from root-cause elimination, feedback by dimension and a blameless
  postmortem. Enriched pilots: PostgreSQL deadlocks (database), Kafka duplicate processing
  (messaging), JVM memory leak (JVM resources), retry-storm cascade (distributed resilience),
  each with structured logs, annotated metrics, post-mitigation evidence, starting hypotheses,
  misleading evidence, rubrics and reference postmortem points. Scores are unchanged for every
  incident (tested); the one scoring revision (alternative steps can cover a key step) only
  raises scores where such steps exist and is documented in `docs/ALGORITHMS.md`.

## Content added and reused

Reused without copying: 169 concepts, 40 lessons, 793 questions, 16 designs, 10 incidents, 29
exercises and 77 primers. Visualizer checks, path practice steps and lab links point to
existing items; no new questions were written for Part 5. New content: the handbook index,
glossary, 14 comparisons, 10 paths, 12 visualizer entries and models, Studio blocks for four
designs, lab blocks and new evidence for four incidents.

## Content review status

Every new or changed content item is recorded as `reviewed` by a second model, with the checks
made, a fingerprint (validation fails if the item changes afterwards) and stated limitations.
Authors and reviewers were different model agents; reviewers fetched primary documentation
where claims were product-specific, and the coordinator re-read selected claims and wrote or
checked the simulation models. **No content was reviewed by a person.** Experiments
(PostgreSQL 17.2, OpenJDK 17) were run for the database, Java, number and hash-table
visualizers; the others are documentation-reviewed only. Post-mitigation figures in the
enriched incidents and design pilots are invented for the exercise and kept consistent with
each scenario's own numbers.

## Persistence and migration

- Data version 2 → 3 (P5B.1): visualizer learning events, formative and never evidence.
- Data version 3 → 4 (P5C.1): the optional Studio record on design workspaces.
- Both migrations change no existing record. Golden exports for versions 1 to 4 import, and a
  test imports a version 1 file end to end in the browser. Attempts, learning events, concept
  evidence, notes, bookmarks, sessions, design workspaces and settings are preserved.

## Accessibility

Details in `docs/ACCESSIBILITY.md`. axe-core finds no WCAG 2.2 A or AA violation on 46
pages in each of the two themes, including all 12 visualizers, every Studio stage and the incident
pages. New browser checks: no horizontal page scrolling at 320 CSS pixels on 23 pages (this
found and fixed overflow on visualizer, lesson and dashboard pages), visualizer controls by
keyboard under emulated forced colours and reduced motion, and visualizer playback that never
advances on its own. A forced-colours screenshot found invisible primary buttons and selected
segments, now fixed. Not checked: any screen reader, real browser zoom, forced-colour themes
other than one emulated dark palette, and keyboard use of the Studio canvas itself (the
outline panel is its keyboard alternative). These automated and model-inspected checks are
not a manual accessibility audit.

## Performance

Measured on the production build (Edge, localhost, a fast desktop; one run each):

| Measure                                              | Before Part 5 (`f6ac711`) | Now                |
| ---------------------------------------------------- | ------------------------- | ------------------ |
| Main chunk (`index`), raw / gzip                     | 537 / 164 KiB             | 554 / 169 KiB      |
| All JavaScript, raw / gzip                           | 10,685 / 3,512 KiB        | 11,354 / 3,723 KiB |
| SQL and Python engines (loaded only in the Code Lab) | 15,686 KiB                | 15,686 KiB         |

- First load of the dashboard fetches about 9.6 MiB of uncompressed JavaScript (GitHub Pages
  serves it compressed), because the app loads all content to replay mastery; that design
  predates Part 5. Part 5 added about 17 KiB raw to the main chunk.
- Visualizer views are 3.6 to 14.6 KiB each and models 5.9 to 13.4 KiB (gzip 1.3 to 4.4 KiB);
  the visualizer page chunk is 16.8 KiB. Opening a visualizer took 68 to 390 ms to become
  interactive, the Studio scenario page 342 ms (it loads the 362 KiB editor), an incident
  338 ms and the connections view 340 ms.
- Repeated simulation: 160 steps over 40 resets left the heap at 19.8 MiB after garbage
  collection, from 19.2 MiB.
- Large workspaces: schema validation plus structural checks on a generated graph of 500
  components and 1,000 connections take about 1 ms. Rendering such a canvas was not measured.
- Offline: after one visit, visualizers, incidents and paths open with the network off, from
  the service worker cache (tested). No worker was added for simulations; they are small and
  synchronous.

## Security

The Code Lab's network and storage regression tests pass with the service worker blocked and
allowed. A new test visits the visualizers, labs and paths, runs a simulation and starts an
investigation, and finds no request to any other origin. Visualizers run only their own
models; they execute no learner code. No dependency, CDN, account, tracking or backend was
added.

## Test results (P5F)

| Command                                 | Result                                                                                                      |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `npm run check`                         | passed: typecheck, lint, 1,311 unit and integration tests, content validation (0 errors, 0 warnings), build |
| `npm run content:snippets -- --no-skip` | 83 passed, 0 failed, 0 skipped                                                                              |
| `npm run content:exercises`             | 16 SQL and 13 Python exercises, 0 failures                                                                  |
| `npm run content:report -- --check`     | generated reports up to date                                                                                |
| `npx playwright test`                   | 50 passed on the production build (Edge)                                                                    |

Nothing was skipped.

## CI, deployment and live checks

Every package from P5A.2 on has a successful CI run with deployment, either on its own commit
or, where a newer push superseded and cancelled its run (`bb63a74`, `92e47e9`), on the next
commit. `f6ac711` and `1ecda58` were pushed while pushes did not start runs; they were first
checked by the dispatched runs on `42334e8`, which succeeded. After each deployment the
changed pages were opened on https://kostasvam.github.io/senior-backend-academy/ and checked
for content and console errors. The P5F commit (`b4b0855`) passed CI and was deployed; on the live site the
new journey and visualizer pages loaded without console errors, and a forced-colours
screenshot in Edge showed the fixed button and segment outlines.

## Known limitations

- Simulations are simplified educational models with stated assumptions; several were not
  compared with running systems.
- Reviews were done by models, not people.
- The Academy has not been evaluated as an educational intervention; mastery figures are
  learning indicators, not predictions.
- Incident time costs are educational approximations; nothing is executed.
- Accessibility limits as listed above; the Studio canvas is pointer-first.
- First load includes all content, which is large on slow connections.

## Remaining backlog

- The 16 further visualizer candidates in the specification (not release blockers).
- Registry concepts for circuit breakers, cascading failure, synchronization, executors and
  hot partitions, which would let journeys 3, 4 and 6 assess those steps directly.
- Enrichment of the other 12 design scenarios and 6 incidents.
- A screen-reader pass and a test under real high-contrast themes.
- Splitting the startup content load.

## Readiness for Part 6

The Part 5 tools are complete and integrated, existing progress is preserved, and the checks
above pass. Part 6 (larger engineering projects, end-to-end exercises, specialist tracks) can
build on the visualizer, Studio and Incident Lab contracts. The backlog items are not
prerequisites for it.
