# Part 5: Interactive Engineering Labs

Four work streams on the Part 4 learning architecture: the Concept Explorer (5A), interactive
visualizers (5B), the System Design Studio (5C) and the Production Incident Lab (5D), connected
in 5E and verified in 5F. Integration follows `docs/PART5_CONTRACT.md`. Nothing here changes the
concept model, the evidence model or the attempt pipeline.

## Baseline (commit `a08abe4`, recalculated)

| Measure                                   | Count                  |
| ----------------------------------------- | ---------------------- |
| Backend modules                           | 21                     |
| Foundation domains and checklist topics   | 16 domains, 269 topics |
| Topics mapped / taught and assessed       | 257 / 254              |
| Registry concepts                         | 169 (3 drafts)         |
| Lessons                                   | 40 (1 draft)           |
| Questions                                 | 793                    |
| System design scenarios / incidents       | 16 / 10                |
| Code Lab exercises                        | 29 (16 SQL, 13 Python) |
| Primers                                   | 77                     |
| Assessable items / mapped to an objective | 848 / 569              |
| Persisted data version                    | 2                      |

## What exists and what Part 5 builds on

Inspected in the code, not taken from earlier specifications:

- **Concept pages** (`src/features/concepts/ConceptPage.tsx`) show the summary, the learner's
  state, next actions, objectives, prerequisites with evidence, evidence by dimension, lessons,
  study material, assessments, related concepts, alternatives and readings. There is no
  progressive view, graph, comparison or path.
- **Explanations** live in lesson `explanation` segments at four depths (refresher,
  foundational, mechanism, production), in primers, and in worked-example segments. A segment
  does not say which of its lesson's concepts it explains.
- **Resource contract**: `RESOURCE_DESCRIPTORS` has a `visualizer` kind with no route;
  `resourceManifest` derives declarations; the validator rejects concept resources of kinds
  that have no registry.
- **Search** (`src/app/search.ts`) indexes pages, modules, questions, designs, incidents and
  exercises. Concepts, aliases, primers, lessons and flashcards are not indexed. There are no
  filters.
- **System Design Lab** (`src/features/lab`): a 15-section stepper, capacity steps graded by
  tolerance bands, an xyflow editor with an outline editor, 16 node kinds and 8 edge kinds,
  declarative structural checks, failure injections with revised diagrams, reference variants,
  rubrics. Workspaces are a strict persisted record (`DesignWorkspaceSchema`).
- **Incident Simulator** (`src/features/incident`): steps reveal exhibits within a time budget,
  free-text hypothesis before the candidate list, the documented 100-point score
  (`src/domain/incident/score.ts`). Progress lives in the session's loose `state` record.
- **Exhibits**: code, table, series, trace, deploys and diagram, rendered by
  `src/ui/exhibits/Exhibit.tsx`; charts are hand-written accessible SVG with table alternatives.
- **Persistence**: data version 2. Learning-event types are a closed list in the schema, so a
  new type needs a version bump, a migration and a golden export.
- **Offline**: a build-generated `sw.js` caches the built files. **Code Lab**: PGlite and
  Pyodide in isolated workers, with network and storage regression tests.

## Decisions

1. **One canonical explanation.** Concept pages show lesson segments and primers in place; they
   do not copy them. Which segment explains which concept is recorded in a separate handbook
   index (`src/content/knowledge/handbook.ts`), validated against the lessons, so reviewed
   lessons and concepts keep their fingerprints.
2. **Views on the concept page**: quick refresher, foundations, mechanism, production and
   interview, switched freely and kept in the URL (`?view=`). A view appears only when
   content for it exists.
3. **Relationships** come from existing metadata: prerequisites (requires / required by),
   `related`, `alternatives`, modules and resources (used by), and comparison pages (commonly
   confused with). No new concept field.
4. **Knowledge paths and the 5E journeys are one content type** (`src/content/paths/`), so the
   curriculum is not described twice. 5E adds visualizer and lab steps to the same paths.
5. **Visualizers** (5B): a pure simulation in `src/domain/sim/<id>.ts` (configuration, state,
   actions, transitions, observations, invariants, scenarios), a validated registry entry in
   `src/content/visualizers/<id>.ts`, and a lazily loaded view in `src/features/visualizers/`.
   Step back and replay re-run the action log from the initial state; derived state is never
   stored. Opening or using a visualizer records learning events only. Its prediction
   challenges are formative; the "independent check" is an ordinary question in the bank,
   answered through the existing attempt pipeline.
6. **Data version 3** (P5B.1): learning events for visualizer experiments and predictions.
   **Data version 4** (P5C): optional workspace fields for requirements, assumptions, capacity
   workbench inputs, ADRs, workflows and revisions. Each bump has a migration and a golden
   export of the previous version. The incident notebook and postmortem live in the session
   state that incidents already use.
7. **Navigation**: the Concepts entry becomes the Concept Explorer; Engineering Labs gains
   Interactive Visualizers, and the lab entries are renamed System Design Studio and Production
   Incident Lab. Every existing route keeps working.
8. **Agents**: lower-cost agents write content (comparisons, paths, scenario and incident
   enrichment, visualizer texts) and a different agent reviews technical claims against fetched
   sources and runs experiments. Simulation models, schemas, persistence and security are
   written or checked line by line by the coordinator.

## Work packages

| Package | Scope                                                                                                                             | Depends on | Status |
| ------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| P5.0    | Audit, this plan, shared visualizer architecture, schema and persistence changes                                                  |            | done   |
| P5A.1   | Concept page views, handbook index, resource discovery                                                                            | P5.0       | done   |
| P5A.2   | Local relationship graph with outline alternative; search over concepts, aliases, primers, lessons, flashcards, glossary; filters | P5A.1      | done   |
| P5A.3   | At least 12 comparison pages and 6 knowledge paths, reviewed                                                                      | P5A.2      | done   |
| P5B.1   | Visualizer registry and validation, simulation core, shared controls, data version 3                                              | P5.0       | done   |
| P5B.2   | Kafka consumer groups; Kafka delivery semantics                                                                                   | P5B.1      | done   |
| P5B.3   | Transactions and isolation; locks and deadlocks                                                                                   | P5B.1      | done   |
| P5B.4   | Java thread interleaving; transactional outbox                                                                                    | P5B.1      | done   |
| P5B.5   | Binary and floating point; hash tables; trees and B-trees; virtual memory; graph traversal; request lifecycle                     | P5B.1      | done   |
| P5C.1   | Studio workflow, requirements and assumptions, guided and interview modes, data version 4                                         | P5.0       | done   |
| P5C.2   | Capacity workbench, edge and node annotations, workflows, undo and redo                                                           | P5C.1      | done   |
| P5C.3   | ADRs, failure-injection revisions, structured review                                                                              | P5C.2      | done   |
| P5C.4   | Four enriched pilot scenarios; Studio workflow on all 16                                                                          | P5C.3      | done   |
| P5D.1   | Evidence workbench: metric charts with annotations, log filtering, trace waterfall, technical exhibits                            | P5.0       | done   |
| P5D.2   | Hypothesis notebook, diagnostic actions, mitigation and recovery evidence                                                         | P5D.1      | done   |
| P5D.3   | Structured feedback, alternative paths, postmortem, scoring compatibility                                                         | P5D.2      | done   |
| P5D.4   | Four enriched pilot incidents; enhanced interface on all 10                                                                       | P5D.3      | done   |
| P5E     | Concept, lesson and lab links; each visualizer connected; six journeys complete                                                   | 5A–5D      | done   |
| P5F     | Accuracy, accessibility, performance, persistence and security review; report; deployment                                         | all        | done   |

Each package ends in an independently buildable commit with its tests, and the live site is
checked after the push.

## Shared visualizer architecture (P5B.1)

```ts
interface SimModel<Config, State, Action, Observation> {
  init(config: Config): State // pure; seeded randomness only through config.seed
  apply(state: State, action: Action): Step<State> // { ok: true, state, events } | { ok: false, reason }
  observe(state: State): Observation // derived metrics, never stored
  invariants(state: State): string[] // empty when every invariant holds
}
```

- A run is `{ config, actions[] }`. Its state at step n is the fold of the first n actions, so
  step back, replay and reset need no stored history. Tests replay every guided scenario and
  check its declared outcome and the invariants after every step.
- Shared UI: playback controls (step, back, play/pause, speed, reset; motion off under
  `prefers-reduced-motion`), an event timeline, a state table that is also the text view, a
  prediction panel that hides the outcome until the learner commits, and the "what you will
  learn / assumptions / reading" frame. A visualizer uses only the controls it needs.
- Registry entries declare: id, title, description, concept objectives illustrated, levels,
  minutes, prerequisites, assumptions, versions, guided scenarios, actions, readings,
  simplifications, the linked independent check (question ids) and a review record. The
  validator checks every reference and that each guided scenario exists in the model.

## Acceptance criteria (from the specification, section 54)

- Concept Explorer over all registry concepts, with deep links, views, an accessible graph and
  outline, search over concepts, terminology and resources, at least 12 comparisons and 6 paths.
- 12 reviewed visualizers, each declaring what it models and omits, tested deterministically,
  connected to a concept, a guided experiment, a prediction, an independent check and reading.
- The Studio workflow on all 16 scenarios, four enriched pilots; the investigation interface on
  all 10 incidents, four enriched pilots.
- No credit for opening or browsing anything; existing progress, workspaces and evidence
  semantics preserved through migrations with golden exports.
- Accessibility checked automatically and by hand where the environment allows, with what was
  not checked stated; performance measured; Code Lab protections unchanged.

## Limitations known at the start

- Simulations are educational models. Passing their tests shows they behave as designed, not
  that they reproduce Kafka, PostgreSQL or the JVM. Fidelity is a separate claim, recorded per
  visualizer with the sources and experiments behind it.
- Reviews are by a second model. No human reviewer is available.
- Manual accessibility checks are limited to what can be driven in a desktop browser here; no
  screen reader is available, and that will be stated.

## Results

### P5A.1: concept page views

- Concept pages offer six views, switched freely and kept in the URL (`?view=`): your progress
  (the Part 4 page), quick refresher, learn from foundations, understand the mechanism,
  production application and interview preparation. A view appears only when the concept has
  content for it; a view with nothing for a section says so instead of filling it.
- No text is copied. The views show lesson explanation segments at the matching depth,
  diagrams and worked examples in place (each with a link to its lesson), primer key points,
  pitfalls and interview angle, and the misconceptions, production implications, open questions
  and follow-ups of the questions mapped to the concept, each naming its source.
- The handbook index (`src/content/knowledge/handbook.ts`, validated) records which segments of
  the 33 lessons that teach several concepts explain each concept: 120 entries, 212 segment
  references, written by an agent and spot-checked. Lessons that teach one concept need none.
  Every concept a lesson teaches now has at least one segment on its page.
- Fixed on the way: markdown tables in three lessons were shown as raw pipes; `RichText` now
  renders pipe tables as tables.
- Reading a view records nothing and is never evidence.

### P5A.2: relationship graph and search

- **Connections** is a view on every concept page (`?view=connections`). It draws the focus
  concept's neighbourhood: prerequisites to the left, dependents to the right, related,
  alternative and commonly confused concepts beside it. Relationships come only from registry
  fields (`prerequisites`, `related`, `alternatives`) and, from P5A.3, comparison pages. No
  concept field was added.
- Nodes are buttons in reading order. Selecting one shows its summary and evidence state and
  offers to show its connections, move the focus to it or open its page. Filters by
  relationship, foundation domain and backend module, a reset, and a size limit of 36 concepts.
  Relationship types differ by line pattern and label, learning state is written out, and an
  outline lists every connection in text, including those the picture leaves out.
- "Everything it builds on" lists the transitive prerequisites nearest first, telling unknown
  (no evidence) apart from a gap (a wrong answer on one's own).
- **Search** indexes concepts with their alternate names, glossary terms, lessons, primers,
  flashcards, questions, exercises, designs and incidents. Each result has facets: kind,
  foundation domain, backend module, level, interview relevance, review status and hands-on
  work. The full search page (`/search`) has these filters in the URL; the command palette
  links to it.
- **Glossary** (`src/content/knowledge/glossary.ts`, validated): 112 abbreviations and
  alternate names, each pointing to the concepts or modules that explain it. Terms with two
  meanings (PK, CA) have one entry per meaning with a note. Written by an agent; every
  expansion was read by the coordinator and three were corrected (OAuth is not an acronym; the
  high-watermark and dynamic-programming notes were imprecise).
- The Academy entry is renamed Concept Explorer; its route is unchanged.
- CI note: from P5A.1 on, pushes to `main` stopped starting workflow runs (no check suite is
  created for the pushed commit). Runs are started by hand with `workflow_dispatch`, and the
  deploy job now also runs for a manual run on `main`, so every package is still checked and
  deployed from CI. The accessibility test now emulates reduced motion so that colour
  transitions are settled before axe measures contrast; a dispatched run had caught a button
  mid-transition.

### P5A.3: comparisons and knowledge paths

- **Comparisons** (`src/content/knowledge/comparisons/`, `/compare`): 14 pages, each with the
  shared purpose, why the ideas are confused, a table (how it works, what it assumes, good
  for, limits, how it fails in production) with row and column headers, a decision guide,
  the concepts involved, questions to check oneself, sources and the review record. The
  concepts on a page are drawn as "commonly confused with" in the graph, and concept pages link
  their comparisons.
- **Knowledge paths** (`src/content/paths/`, `/paths`): 8 routes from foundations to a backend
  skill. The validator requires a path to cross at least two foundation domains, to end in
  practice, and to reference only existing concepts, lessons, comparisons and items. Progress
  is read from evidence only: concept steps from concept evidence, practice steps from the last
  attempt; lessons and comparisons are labelled "Reading, not evidence" and never count.
- **Authoring and review**: written by three agents, then reviewed by three different agents.
  The comparison reviewers fetched the cited sources (PostgreSQL, MySQL, Kafka, RabbitMQ,
  Jepsen, RFCs, PEPs, OWASP, Python and OpenJDK pages), corrected or removed unsupported claims
  and replaced references that did not cover the page (for example, a saga page cited for
  two-phase commit). The path reviewer fixed step order against registry prerequisites and
  replaced practice items that did not test the end skill. All are recorded as `reviewed` by a
  second model, with fingerprints and stated limitations; this is not independent human
  verification. The coordinator re-read the isolation-levels page against the PostgreSQL
  documentation.

### P5B.1: visualizer framework and data version 3

- **Simulation core** (`src/domain/sim/core.ts`): the `SimModel` interface of the plan plus
  `actions` (for the sandbox) and `describe` (labels). `replay` folds a run's actions from the
  initial state, stops at the first impossible action with its reason, and reports the first
  frame that breaks an invariant. `seededRandom` is the only source of randomness.
- **Registry**: entries in `src/content/visualizers/` (schema `src/domain/content/visualizer.ts`)
  declare objectives, level, minutes, prerequisites, what the learner will learn, assumptions,
  simplifications, modelled versions, guided scenario ids, predictions, independent checks,
  references and a review. Models register in `src/domain/sim/registry.ts` and views in
  `src/features/visualizers/views.ts`, both loaded on demand. The validator checks references
  statically; `tests/unit/visualizers.test.ts` runs every model: scenarios exist and replay
  without error, invariants hold after every step, runs are deterministic and serialise, and
  every prediction's answer key equals what a resolver computes from the simulated step.
- **Player**: guided mode (scenario, reset, step back, step forward, play and pause with three
  speeds, narration in a polite live region) stops before each prediction until the learner
  commits an answer, then shows whether the step matched and why. Sandbox mode offers the
  model's legal actions, undo and reset. The state view is paired with an event timeline.
  Playback moves in discrete steps; nothing animates continuously.
- **Data version 3**: learning events `visualizer-scenario-completed` and
  `visualizer-prediction` (formative; recorded with `correct` but never evidence). Migration
  2 → 3 changes no record. Golden export `v3.json` added; v1 and v2 still import.
- Routes `/visualizers` and `/visualizers/:id`, and search entries, exist. The navigation entry
  is added with the first visualizers in P5B.2.

### P5B.2: Kafka consumer groups and delivery semantics

- **Consumer groups** (`kafka-consumer-groups`): one topic, members joining, leaving, crashing
  and timing out; range assignment; eager rebalances in which every new owner starts at the
  committed offset; lag from the committed offset; stalled partitions while a crashed member's
  session is still open. Four guided scenarios (scale-out, crash before commit, commit then
  leave, leave without commit) and five predictions.
- **Delivery semantics** (`kafka-delivery-semantics`): lost acknowledgements and retries with
  and without the idempotent producer; commit-before-process (a crash loses the record) and
  process-before-commit (a crash repeats the effect); an idempotent consumer that records
  applied ids in the same transaction as the effect. Five scenarios and five predictions.
- Each declares its assumptions and simplifications (eager protocol only, no timing, one
  partition and one producer session for delivery, no transactions or read_committed).
- Tests: every scenario replays without error and keeps its invariants, every answer key is
  computed from the simulated step, and 200-step walks over the sandbox actions keep every
  invariant. The checks link to existing bank questions.
- Review: a second model checked both entries and models against the Kafka 4.1 documentation,
  KIP-98, KIP-429, KIP-679, KIP-848 and the RangeAssignor javadoc. It tightened the versions
  and simplifications, replaced references whose anchors only redirected, and found one wrong
  narration line in the consumer-group model (it implied stickiness), which the coordinator
  fixed. Neither simulation was compared with a running Kafka cluster; that is stated.
- The navigation gains "Interactive Visualizers" under Engineering Labs.

### P5B.3: Transactions and isolation; locks and deadlocks

- **Verification method.** Before writing either model, the coordinator ran experiments against
  a throwaway PostgreSQL 17.2 cluster (local, trust authentication, deleted afterwards) with two
  or three concurrent psql sessions driven step by step. Observed:
  - read committed: read-compute-write loses the first update (final 90); a second read sees a
    newer commit (100, then 150); a blocked `x = x + 5` re-reads the committed row (115);
  - repeatable read: the same writes fail with "could not serialize access due to concurrent
    update", immediately or when the holder commits; if the holder rolls back the waiter
    proceeds (105); the snapshot is taken by the first statement, not by BEGIN;
  - write skew on two rows commits under repeatable read; under serializable the second
    committer fails with "could not serialize access due to read/write dependencies among
    transactions";
  - a failed statement releases the transaction's row locks at once, before the client's
    ROLLBACK;
  - deadlocks: with `deadlock_timeout` at 1 s, the transaction that started waiting first was
    aborted in each two-way case (in both orders), in the three-way cycle and in the
    share-lock upgrade; a wait without a cycle ended when the holder committed.
- `tests/unit/simPostgres.test.ts` replays each experiment's interleaving in the models and
  expects what the server did. These are model tests against recorded results; the
  experiments are not rerun in CI.
- **Transactions and isolation** (`transactions-isolation`): two transactions, three levels,
  eight scenarios (lost update, colliding increments and repeated reads at read committed and
  repeatable read; write skew at repeatable read and serializable), eight predictions. The
  serializable check is reduced to the two-transaction read/write cycle, as declared.
- **Locks and deadlocks** (`locks-deadlocks`): FOR SHARE and FOR UPDATE, a drawn waits-for
  graph with a list equivalent, the deadlock check as an explicit step, four scenarios
  (opposite order, same order, three-way cycle, share-lock upgrade), five predictions. The
  victim rule is stated as what the experiments showed, not as a PostgreSQL guarantee.
- Review: a second model checked both entries against the PostgreSQL 17 documentation and the
  recorded outputs. It removed an unsupported Oracle remark, corrected a section number,
  noted that UPDATE takes FOR NO KEY UPDATE or FOR UPDATE depending on the columns, and
  tightened four explanations. It found no problem in the models' narration.

### P5B.4: Java thread interleaving; transactional outbox

- **Verification method (Java).** A small program on OpenJDK 17.0.15 ran two threads doing
  5,000,000 increments each: the plain field ended at 9,998,207, the synchronized and CAS
  counters at exactly 10,000,000 (the CAS loop after 4,646 failed attempts); 164 of 20,000
  unsynchronised lazy-initialisation trials constructed two objects; two threads taking two
  monitors in opposite order were both BLOCKED after 3 s and reported by
  `ThreadMXBean.findDeadlockedThreads`, with no recovery.
- **Java thread interleaving** (`java-thread-interleaving`): hand-compiled steps (count++ as
  read, add, write), monitors with BLOCKED threads, a CAS loop, check-then-act, nested monitors.
  Seven scenarios, five predictions. The tests enumerate every interleaving of each program:
  plain increments end at 1 or 2, synchronized and CAS always at 2, lazy initialisation
  constructs one or two objects (always one under the monitor), opposite-order monitors can
  deadlock and same-order never does. The model is sequentially consistent, and the page says
  that the Java Memory Model allows more outcomes.
- **Transactional outbox** (`transactional-outbox`): commit-then-publish, publish-then-commit
  and the outbox with a relay and a consumer that can deduplicate. Five scenarios, five
  predictions. Seeded random walks over the sandbox actions check that the outbox never loses
  an event or publishes a phantom, that it can duplicate, that the idempotent consumer never
  applies twice, and that the two dual writes do lose events and publish phantoms. Not compared
  with a running database, relay or broker.
- Review: a second model checked both entries against JLS 17, the Java Tutorials, the
  AtomicInteger and ThreadMXBean javadocs, microservices.io and the Debezium documentation.
  It tightened claims about fairness, deadlock reporting, change data capture and
  atomic id recording, and found three overstated lines in the model narration, which the
  coordinator corrected.

### P5B.5: Six foundations visualizers

Models written by the coordinator; entries drafted by one model and reviewed by another.

- **Binary and floating point** (`binary-floating-point`): a byte, a float or a double register
  using the browser's IEEE 754 arithmetic, with exact decimal expansions computed from the bits.
  Every scenario value (byte wrap-around, 0.1 as float and double, ten additions of 0.1, the
  2^24 gap, overflow to Infinity) matches the output of a Java program on OpenJDK 17
  (BigDecimal for exact values).
- **Hash tables** (`hash-tables`): String.hashCode, HashMap's spread and power-of-two index,
  chaining and resizing. Hash codes, indices at 16 and 32 buckets and the resize on the
  thirteenth put match `java.util.HashMap` on OpenJDK 17 (table length read by reflection).
- **Search trees** (`search-trees`): an unbalanced BST and a B-tree with at most three keys per
  node. Tests check the exact B-tree built from 13 sorted keys, BST degeneration, and, on
  random inputs, ordering, equal leaf depth and a height bound.
- **Graph traversal** (`graph-traversal`): BFS, DFS and Dijkstra on a fixed weighted graph.
  Tests compare every start node with independently written BFS, recursive DFS and
  Floyd–Warshall.
- **Process memory** (`process-memory`): stack frames, heap objects, reachability, a compacting
  collector, page faults and a fixed stack size. Not compared with a running JVM; the page
  presents sizes and the collector's behaviour as model choices.
- **Request lifecycle** (`request-lifecycle`): DNS, TCP, TLS 1.3 and 1.2 round trips,
  keep-alive reuse, proxy, application and a database pool that can be exhausted. Round-trip
  counts follow RFC 9293, RFC 8446 and RFC 5246; latencies are fixed inputs, not measurements.
- Review: the second model checked claims and references, corrected the treeification and
  overflow wording and several references, and found two model-text errors (a rounding tie
  described as "smaller than half the gap", and an imprecise treeification threshold), which
  the coordinator corrected. Two book locators (CLRS chapters) were given from the table of
  contents without opening the book; the entry's review record says so.

### P5C.1: Studio workflow, register and modes

- **Workflow**: the lab's fifteen sections are grouped into the eighteen stages of the
  specification (`src/domain/studio/stages.ts`). Stages without a lab section (constraints,
  invariants, critical workflows, alternatives) have their own panels. Any stage opens at any
  time, and the stage is kept in the URL (`?stage=`). "Written" marks only that something was
  written; it carries no credit.
- **Register** (`src/domain/studio/register.ts`): requirements, exclusions, assumptions and
  constraints, each with an area (behaviour, traffic, data volume, availability, latency,
  consistency, security, compliance, recovery, cost). Statements the scenario makes (its
  capacity givens, and structured statements for enriched scenarios) are shown as the
  scenario's and cannot be edited; the learner can attach a challenge, which never changes the
  statement. Learner entries keep every earlier wording; entries changed after the baseline was
  locked are marked.
- **Modes**: guided shows hint questions, stage guidance and worked capacity solutions;
  interview hides them until the reveal and shows an informational clock. A saved result
  records interview mode only if it was chosen on a fresh workspace and never left. Scoring is
  unchanged.
- **Data version 4**: one optional `studio` record per workspace, designed for the whole of 5C
  (register, challenges, notes, capacity calculations, node and edge annotations, groups,
  workflows, decision records, assessor), and optional structured analysis on failure-injection
  work. The 3 → 4 migration changes nothing; the version 3 golden export migrates unchanged and
  a version 4 golden export round-trips.
- Navigation and page titles say System Design Studio; `/lab` routes are unchanged.

### P5C.2: Capacity workbench, annotations, workflows, undo and redo

- **Capacity workbench** (`src/domain/studio/capacity.ts`): nine deterministic calculators
  covering request rate (average and peak), read/write split, daily event volume, storage
  growth with retention, overhead and replication, network throughput and replication traffic,
  cache hit rate and database load (including the load with the cache down), concurrency by
  Little's law, queue backlog and drain time, and consumer capacity against the partition
  count. Each shows its inputs with selectable units, the formula, every intermediate step, the
  results, its assumptions and what it leaves out. Impossible inputs (negative values, ratios
  above 100%, fractional copies, a peak factor below 1, units of the wrong kind) are rejected
  with a reason and produce no result. Results are labelled as estimates; the graded capacity
  steps are unchanged and separate. Tests check unit conversions and every calculator against
  hand-worked figures.
- **Annotations and boundaries**: owner, replication, partitioning and throughput on
  components; protocol, synchronous or asynchronous, data carried and throughput on
  connections; trust, consistency, failure and ownership boundaries as groups of components.
  They live beside the graph, so the graph format and the structural checks are unchanged.
- **Critical workflows**: ordered steps (request, response, transaction, message, retry,
  timeout, compensation, failure) between diagram components, reordered by buttons, with a
  sequence drawing whose content is the same as the list. Each step reports whether the
  diagram connects its two components (directly, through others, or not at all).
- **Undo and redo** in the diagram editor (buttons, Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z outside
  text fields), for the editing session, merging rapid edits to one label into one step.
- Annotations, boundaries and workflows freeze with the baseline; register entries and
  calculations stay editable and are marked when changed after the lock.

### P5C.3: Decisions, failure reasoning and review

- **Decision records** (`src/domain/studio/decisions.ts`): context, problem, constraints,
  chosen approach, alternatives, reasoning, consequences, risks, open questions and revisit
  conditions. Records written before the lock belong to the baseline and freeze with it;
  afterwards a decision is revised by superseding it, so the original and the revision both
  remain, linked, and a revision can name the failure scenario that prompted it. Starting
  titles come from the scenario (for enriched scenarios) and from six common decisions. A
  unit test caught, and the fix prevents, a revision inheriting the original's id when the
  original record was used to prefill the form.
- **Failure reasoning**: each failure scenario takes structured analysis (symptoms,
  mitigation, permanent correction, trade-offs) beside the free answer and the revised
  diagram. Enriched injections state the initial state, trigger and symptoms up front and the
  components, expected reasoning, mitigation, correction and trade-offs with the reference.
  The page says these are reasoning exercises and that designs are not simulated. Nine
  injection kinds were added for the pilots (broker unavailable, hot partition, cache expiry
  storm, connection pool exhaustion, service crash, partial deployment, retry amplification,
  resource saturation, duplicate delivery).
- **Review**: the results separate the deterministic structural checklist from architectural
  judgment, which is ticked by the learner or by someone acting as interviewer, against
  scenario-specific criteria or a general set. Decision records are compared with the
  scenario's considerations, or with a general record checklist. None of this enters the lab
  score; a test checks that the score is identical with and without Studio work and ticks.
  The saved result records the judgment count, the assessor and the number of decisions.
- **Export**: a Markdown design and decision summary (register with challenges, capacity
  estimates labelled as estimates, components and connections with annotations, boundaries,
  workflows, written answers, decisions with their history, failure analyses).
- Accessibility: the results page is now in the automated run, which found that the existing
  reference-diagram scroller was not keyboard-reachable; it is now a focusable region.

### P5C.4: Enriched pilots, and the Studio workflow on all 16 scenarios

- **Every scenario** runs the 18-stage Studio workflow (register, workbench, annotations,
  boundaries, workflows, decisions, failure analysis, review). The scenario list and each
  scenario page say whether it is enriched or uses the general workflow.
- **Four enriched pilots**: account-to-account bank transfers (financial correctness),
  event-driven e-commerce (event-driven processing), ticket booking for high-demand events
  (high-concurrency reservation) and incremental modernisation of a lending monolith
  (architecture migration). Each adds scenario-stated requirements and assumptions,
  reference invariants and workflows, decision topics with considerations and a rubric,
  scenario-specific judgment criteria, and structured context and reasoning on every failure
  scenario (four or five each). Requirements, data model, API, architecture, alternatives,
  trade-offs, follow-ups, references and rubrics were already part of these scenarios.
  The other twelve use the general judgment criteria and decision checklist.
- **Authoring and review**: one model agent wrote each pilot, and a different model agent
  reviewed it against primary documentation (PostgreSQL, Kafka, Redis, Oracle, Debezium,
  Fowler) and against the scenario's own references. Each review record names the second
  model, the checks, the fingerprint and what was not checked. This is not independent human
  review. The reviewers removed statements that came from reference answers (shown before the
  reveal, they would have given the answer away), rewrote failure contexts that named the
  mechanism being tested, and corrected an ordering invariant that contradicted the
  consistency reference, a checkout workflow that called payment before recording the order,
  and several overstated claims.
- **Validation**: an enriched scenario must state at least one requirement and one
  assumption, give structured reasoning on at least three failure scenarios, keep its ids and
  rubric ids unique, and record a review fingerprint; an injection cannot carry structured
  reasoning in a scenario without a Studio block.
- In interview mode the decision starters no longer offer the scenario's own topics, which
  would hint at what matters.
- Tests: an integration test that Studio work stays in the workspace (no attempt, no learning
  event) and is persisted; an end-to-end test of the pilot badges, scenario statements and
  failure context.

### P5D.1: Evidence workbench

- **Structured logs** (a new `logs` exhibit): time, service, severity, message, trace id,
  attributes and an optional stack trace or continuation, from one of six sources
  (application, database, Kubernetes events, message broker, deployment events,
  authentication). Learners filter by text (message, detail or `key=value`), service,
  minimum severity, trace id and a time window; a bound written to the minute or second
  covers that whole minute or second, and a malformed bound is flagged and ignored. Nothing
  is highlighted as significant.
- **Metrics**: a series states what it measures (count, rate, percentage, duration,
  percentile, gauge or cumulative counter) and how it is collected, and the chart says how
  that kind of value may be read; percentiles carry the warning that they cannot be averaged
  into a combined percentile. Thresholds are dashed reference lines kept inside the scale;
  markers are typed (deployment, configuration change, alert, event). A time window narrows
  the chart and its data table without changing values.
- **Traces**: a trace id, the recorded status of each span, retry attempt numbers and a mark
  where a span crosses a service boundary.
- **Technical exhibits**: any exhibit can name the command it is the simulated output of,
  and says that nothing was executed. Two evidence categories were added (JVM threads and
  garbage collection; Kubernetes).
- **Validation**: markers must lie inside the data, points must be in increasing x order,
  percentages stay within 0–100, a decreasing cumulative counter is a warning, and a child
  span cannot start before its parent.
- Tests: log filtering, time bounds, windows and schema (unit); the log and metric
  renderers through their filters and data table (component). The enriched evidence itself
  arrives with the pilot incidents in P5D.4.

### P5D.2: Investigation workflow

- **Lifecycle**: a run now follows alert and triage (impact noted beside the alert),
  hypotheses and evidence collection, a committed written diagnosis, the candidate causes,
  mitigation, recovery verification, permanent fix and a status update, then the debrief.
  Runs saved before this keep working; the new fields are optional.
- **Hypothesis notebook**: each hypothesis has a status (unexplored, plausible, supported,
  weakened, rejected, confirmed by available evidence), a confidence, evidence cited for
  and against (the same exhibit cannot count both ways), a next diagnostic action with its
  expected and actual outcome. The learner sets every status; the app never declares a
  hypothesis confirmed. Each change of status or confidence is kept with the number of steps
  taken at the time, shown in the debrief, and never scored. Enriched incidents can offer
  common starting hypotheses, some wrong, on request; using them is recorded.
- **Diagnostic actions** carry a kind (metrics, logs, traces, deployments, thread dump,
  database sessions, query plan, broker state, configuration, pools, resource limits), and
  the page says that minutes are educational approximations and nothing is executed.
- **Correlation**: the alert timeline, deployments, metric markers and, on request, log
  lines at a chosen severity, in clock order. Only same-day clock times are ordered
  ("minutes after 13:50" axes are converted); events on another day or axis are listed
  apart rather than guessed into place. Nothing is ranked or highlighted.
- **Mitigation and recovery**: the learner must say what the chosen mitigation could make
  worse before applying it; applying locks the cause and mitigation. Each mitigation can
  describe its visible consequence and reveal evidence from after it was applied (recovery
  or harm). The learner then states the signals that verify recovery and answers two
  separate questions: has service recovered, and is the root cause eliminated. The debrief
  compares these with the incident's reference, and lists evidence that pointed the wrong
  way.
- **Scoring is unchanged**: the 100-point model reads the same fields as before; the
  notebook, impact, side effects and verification are reported beside it.
- Validation: mitigation evidence must exist and must not already be shown by the
  investigation; enriched incidents need kinds on every step, recovery evidence and a review
  fingerprint.
- Tests: notebook history and evidence rules, marker clock conversion and ordering on every
  incident (unit); the full lifecycle with a revised hypothesis and recovery answers (e2e).

### P5D.3: Incident review

- **Feedback by dimension**: diagnostic efficiency, evidence quality, root-cause reasoning,
  mitigation appropriateness, recovery verification, long-term corrective action and
  communication. Efficiency, the cause chosen, mitigation and fix come from the existing
  100-point score, because the incident can judge those choices objectively. Evidence
  quality, the written reasoning, recovery verification and communication are ticked
  against transparent criteria (the incident's own when enriched, a general set otherwise;
  communication uses the incident's status-update checklist) by the learner or someone
  acting as interviewer, and are never added to the score.
- **Alternative paths**: a step can be marked as another route to the same evidence as a
  key step; taking it covers that key step. This is the one documented scoring revision
  (`docs/ALGORITHMS.md`, section 7): it only raises scores where such steps exist, and a
  test checks that every current incident scores as before. The debrief lists other sound
  orders of steps with why they work. The penalty is for low-value and misleading steps
  beyond two, not for the number of steps.
- **Postmortem**: fourteen sections (summary, timeline, impact, technical root cause,
  contributing factors, detection, mitigation, recovery, what went well and poorly,
  corrective and preventive actions, monitoring improvements, follow-up verification), with
  blameless guidance that a person's mistake is never a sufficient root cause. Enriched
  incidents show the points a good postmortem makes after the learner writes; a checklist
  (blameless, system conditions, concrete impact, owned and verifiable actions, faster
  detection) is ticked by the learner or an interviewer. It exports as Markdown labelled as
  a practice document for a fictional incident, and is saved with the run, not scored.
- Tests: substitutes in scoring and unchanged scores for every incident; rubric fallback,
  tallies and the postmortem export (unit); judgment ticks that leave the score unchanged
  and a postmortem written and downloaded (e2e).

### P5D.4: Pilot incidents

- **Renamed** Production Incident Lab across navigation, labels, goals, the scoring page
  and the accelerated track. Every one of the 10 incidents uses the enhanced interface
  (notebook, correlation, diagnostic kinds, recovery verification, feedback by dimension,
  postmortem) and links the registry concepts that assess it, in the introduction and the
  debrief. Incidents without a lab block use the general rubrics and show no misleading
  evidence or reference postmortem.
- **Enriched pilots** (marked "Enriched evidence" in the list):
  `incident-postgres-deadlocks` (database), `incident-kafka-duplicate-processing`
  (messaging), `incident-jvm-memory-leak` (JVM resources) and
  `incident-retry-storm-cascade` (distributed resilience). Each has kinds on every step,
  metric measures and descriptions, structured logs where the original was a log, a
  consequence on every mitigation, evidence revealed only after a mitigation (recovery or
  harm, kept apart from root-cause elimination), five starting hypotheses, misleading
  exhibits with explanations, recovery signals, incident-specific rubrics for evidence,
  reasoning and recovery, and reference postmortem points. `postgres-deadlocks` also has
  an alternative investigation path.
- **General incidents** (enhanced interface, general rubrics): Hibernate N+1, HikariCP
  exhaustion, Kafka rebalance loop, Redis cache stampede, Kubernetes OOMKilled, outbox
  publishing failure.
- **Review**: each pilot was written by one model agent and reviewed by a separate model
  agent against primary documentation; findings were fixed (leaking starting hypotheses
  and a log caption, invented log timestamps reverted, values beyond configured limits,
  contradictory recovery tables, blaming postmortem wording) and the reviews are recorded
  with fingerprints and limitations. In the retry-storm incident the baseline CPU figure
  was corrected from 33% to about 65% at 650 requests per second, to agree with the
  stated capacity of about 100 requests per second per pod. These are second-model
  reviews, not human verification; post-mitigation figures are invented for the exercise.
- Tests: an e2e run of an enriched incident (badges, starting hypotheses, log filtering,
  evidence after the mitigation, misleading evidence, recovery reference and postmortem
  points); existing scoring tests confirm unchanged scores.

### P5E: Learning integration

- **One source of links.** A visualizer names the concept objectives it illustrates; its
  lessons (explanations and worked examples), applications and paths are derived from that
  and from the registry (`src/domain/concepts/integration.ts`). No second registry: a
  visualizer may add an `apply` list (design, incident or exercise, with what to transfer),
  else the page falls back to the registry's non-question assessments of its concepts.
- **Each of the 12 visualizers** now offers the whole sequence on one page: what to know
  first and lessons with worked examples, guided scenarios (experiment), predictions,
  independent check questions (the only evidence), "Apply it" in a design, incident or
  exercise, "Come back to it later" (the spaced-repetition schedule replayed from
  attempts), the knowledge paths that use it, concepts and further reading. Running a
  simulation or answering its predictions stays study activity, never evidence.
- **Cross-navigation.** Concept pages list the visualizers that illustrate them. Incident
  and design pages show the concepts they exercise, what those concepts assume, visualizers
  of the mechanism and the paths that include them (collapsed on the Studio page). The
  visualizer resource kind has a route like any other resource.
- **Six engineering journeys** (knowledge paths with visualizer steps, a new step kind
  that counts as study):
  1. bits to financial correctness: `bits-to-ledger`;
  2. memory to production performance: `memory-to-garbage-collector`, ending in the JVM leak
     and OOMKilled incidents;
  3. data structures to distributed partitioning: `hash-function-to-partitioned-cluster`,
     ending in the vessel-tracking design;
  4. networking to production resilience: new `dns-to-resilient-call`, ending in the
     retry-storm incident;
  5. transactions to event-driven architecture: `log-to-effectively-once`, reworked and
     retitled with the same id;
  6. concurrency to resource management: new `process-to-saturated-pool`, ending in the
     HikariCP incident.
     Visualizer steps were also added to `bytes-to-durable-commit`, `thread-to-safe-update`
     and `big-o-to-fast-query`. Every path page ends with delayed retrieval read from the
     schedule. Gaps documented in the review records: no dedicated concepts for circuit
     breakers, cascading failure, synchronization, executors or hot partitions; those steps
     use the nearest concepts and questions and say so. `graph-traversal` is linked from its
     concept and an exercise but is on no path.
- **Review.** Paths and visualizer applications were written by model agents and reviewed
  by separate model agents (order and prerequisites, question fit, leaked incident causes,
  claims against the linked content and PostgreSQL docs); review records carry new
  fingerprints. These are second-model reviews, not human verification.
- **Assessment semantics unchanged:** no new evidence source, no scoring change; the
  attempt pipeline, concept evidence and schedules are as before.
- Tests: integration helpers, visualizer steps as study, unknown references rejected,
  delayed retrieval from the schedule (unit); concept, visualizer, path and incident pages
  linking to each other (e2e).

### P5F: Verification and delivery

See `docs/PART5_REPORT.md` for the verification results, measurements, review status and
remaining backlog, and `docs/ACCESSIBILITY.md` for the reflow and forced-colours fixes.
