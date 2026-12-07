# Part 4 plan: Foundations Academy and evidence-based learning

This is the plan of record for Part 4.
- Part 3's history and its closed Priority 0 are in `IMPLEMENTATION_PLAN.md`.
- The learning-science rationale is in `LEARNING_SCIENCE.md`.

Each work package below records its status, what it changed and where to resume.

## P4.1 Baseline audit (2026-12-07)

### Status of Part 3
- **Priority 0 is closed.** The release baseline is `v1.0.0` (commit `bada93a`).
- **Content verification is complete.** Two primers stay `draft`: `design-patterns/creational-structural` and `design-patterns/behavioral`. Their Gang of Four definitions could not be checked against the book.
- **Accepted limitations:**
  - residual answer-length bias;
  - grading in the browser can be changed by the learner;
  - the documented Code Lab isolation limits;
  - one historical commit that does not build;
  - some references that were not independently verified.
- **No unresolved Priority 0 blocker remains.**

### What exists and will be reused

| System | Where | What it gives Part 4 | Limits found |
|---|---|---|---|
| Curriculum | `src/content/curriculum.ts` | 21 modules, 77 subtopics with scope texts, 8 domains, track weights | Organised by technology, not by computer science foundation; no levels |
| Questions | `src/content/modules/` | 648 questions with `module`, `subtopic`, `tags`, `difficulty` (100 foundational, 238 intermediate, 236 advanced, 74 expert), `format`, `interaction`, misconceptions, follow-ups and references | `prerequisites` is free text; nothing says which concept an item assesses, or at what level |
| Primers | `src/content/primers/` | One per subtopic: summary, key points, pitfalls, interview angle | Written for experienced readers; no foundational or refresher depths |
| Flashcard concepts | `src/content/concepts/` | 126 front/back cards per subtopic | Named "concepts" in code. The new concept registry must not be confused with them (see the decisions below) |
| Code Lab | `src/content/exercises/`, `src/features/code/` | 29 graded SQL and Python exercises, with wrong solutions that grading rejects | None for Part 4 |
| Labs | System Design Lab (16 scenarios), Incident Simulator (10) | Scored attempts in the same attempt pipeline | None for Part 4 |
| Attempts | `src/domain/types.ts`, `persistence/` | Raw facts: response, grading kind (auto, self, blended), confidence before feedback, hints, reveal, times | No record of how the item was presented (recall first or options first), or of learning events that are not attempts |
| Independence | `scoring.ts` | An attempt within 18 hours of feedback on the same item does not count | Per item only. A different item on the same concept is independent, which is right |
| Mastery | `mastery.ts` | Per subtopic: proficiency × evidence, freshness, difficulty weights, self-assessed share, states | One dimension: it cannot tell recognition from recall or application |
| Spaced repetition | `srs.ts` | Softened SM-2 per item, replayed from attempts; capped by the interview date | Per item; no concept-level retention |
| Roadmap | `roadmap.ts` | Per subtopic: fix, learn, strengthen, maintain, with reasons, mistakes and reading | Prerequisites are free text; no concept order |
| Recommendation | `sessions/recommend.ts` | A fixed, explained rule ladder | Session-level only |
| Tracks | `TrackSchema`, one track | Stages over modules, subtopics and tags, plus designs and incidents | One goal; no time budget |
| Persistence | IndexedDB, `DATA_VERSION = 1`, migration pipeline, golden export fixture | Versioned migrations, import and merge, schema checks | No migration has been needed yet; the first one will come with learning events |
| Review provenance | `ReviewSchema`, `docs/verification/` | Checks, reviewer, fingerprint, limitations | Applies to every new content type from the start |

Everything shown to the learner is already derived by replaying raw attempts (`replay.ts`). Part 4 keeps this rule: new evidence, states and plans are pure functions over attempts, learning events and content.

### Gaps against the Part 4 specification
1. **No concept registry.** Items are grouped by subtopic and tags only. There are no learning objectives, levels, prerequisite links between concepts, or assessment objectives.
2. **No foundations layer.** Several foundation domains are missing or have only advanced-level material:
   - discrete mathematics;
   - computer architecture;
   - operating systems;
   - basic networking;
   - Linux;
   - programming fundamentals.

   P4.2 produces the full mapping.
3. **No lessons.** There are no worked-example or guided-practice formats, and only one depth of explanation.
4. **One evidence dimension.** An attempt is scored as a whole. Recognition, recall, application, transfer and retention cannot be told apart.
5. **No recall-before-options presentation.**
6. **No Test Out.**
7. **No concept-level recommendation, daily plan or time budget.**
8. **Flat navigation** of 16 entries, not grouped into Academy, Labs and Interview Preparation.

## Design decisions

### Names
- The new entity is a **concept**, and the collection is the **concept registry**. It lives in `src/content/knowledge/`.
- The existing flashcard content keeps its folder (`src/content/concepts/`) and ids. In code and documentation it is called **concept cards** or flashcards. The UI already says "Flashcards".
- No ids change.

### Concept registry (P4.2)
- **A concept** has:
  - a stable id;
  - a title and aliases;
  - one primary foundation domain;
  - related modules and subtopics;
  - learning objectives by level (1 to 4);
  - interview relevance by objective;
  - prerequisite, related and alternative concept ids;
  - references to primers, lessons, flashcards, exercises, designs, incidents and visualizers;
  - reading resources;
  - versions;
  - a review record.
- **Assessment objectives:** the registry, not the 648 question files, records which items assess a concept, at which level and in which evidence dimensions. This keeps question files and ids untouched, and makes the mapping reviewable in one place.

  An item may assess several concepts. Each pair has its own objective, so an item gives evidence only for what it actually tests.
- **Validation** checks:
  - unique ids;
  - that references resolve;
  - that prerequisites exist;
  - that the prerequisite graph has no cycles (related links may have them);
  - level ranges;
  - that assessment objectives point to real items with plausible dimensions for their interaction;
  - concepts that nothing assesses, and content that maps to no concept, which are reported, not rejected.
- **Foundations layer:** the 16 foundation domains of the specification become a list in the registry, not 16 new curriculum modules. A concept's primary domain is one of them, and existing modules link to the concepts they build on.

  New curriculum subtopics are added only where content is genuinely missing, which P4.2 reports.

### Evidence dimensions (P4.6, designed now)
- **The eight dimensions:** recognition, recall, mechanism, application, troubleshooting, transfer, communication, retention.
- **Declared, not defaulted (decided in P4.2).** Each assessment objective lists its dimensions explicitly. A silent default would overstate what an item tests.
  - **What validation rejects:** dimensions an item cannot give. No recognition from an open question, exercise or design. No recall or communication from a choice question or exercise. No recall from an incident.
  - **What validation warns about:** an item whose difficulty does not fit the objective's level (foundational 1-2, intermediate 1-3, advanced 2-4, expert 3-4).
  - **Recall-first presentation** of a choice question produces recall evidence at run time. That evidence comes from how the question was presented, not from the content mapping.
- **Transfer** comes only from items the registry marks as transfer for that concept.
- **Retention** is derived: an independent, correct attempt on an item of the concept at least the retention interval after the concept was last demonstrated. It counts more when the item is not the one first used.
- **Source of each piece of evidence:** objective (auto), self-assessed, interviewer-assessed (needs a new grading source on the attempt), or assisted (guided practice, hints, worked examples). Assisted evidence is shown, but never counts as independent.
- **Weighting:** one attempt contributes once per concept-objective pair, and its weight is divided among the concepts it assesses rather than copied to each.
- **Subtopic mastery stays as it is.** Concept evidence is a new view derived from the same attempts.

### Concept states (P4.6)
- **The states:**
  - Not assessed;
  - Learning;
  - Needs practice;
  - Demonstrated;
  - Needs review;
  - Retained;
  - Not enough evidence, shown instead of a number.
- **Per dimension:** the state is shown for each dimension, so "demonstrated in recognition, not assessed in recall" stays visible.
- **Documentation:** the transition rules will be documented in `ALGORITHMS.md` and tested.

### Lessons and learning events (P4.3)
- **Lessons** are a validated content type in `src/content/lessons/`. A lesson is an ordered list of segments:
  - objectives;
  - prerequisite check;
  - diagnostic;
  - explanation, at one of four depths: refresher, foundational, mechanism, production;
  - diagram;
  - worked example;
  - guided practice;
  - recall;
  - application;
  - transfer;
  - summary;
  - review.

  Practice segments reference existing items through the resource contract below, instead of copying them.
- **Worked examples** are a segment type. Each has a problem, assumptions, steps (each with its reason), intermediate state, result, a common incorrect approach and a linked exercise. Steps can be hidden for completion problems.
- **Learning events** are a new persisted store, separate from attempts. Examples are lesson started, segment completed, example viewed, hint used, recall attempted, activity skipped with a reason, and review completed.

  They raise `DATA_VERSION` to 2, with a migration that adds an empty store and a golden fixture for version 1. Events never create mastery evidence by themselves.
- **Recall before options** is recorded on the attempt as an optional `recall` field: the text, or "did not know", entered before the options were shown. The recognition answer that follows is graded as before. The recall part is self-assessed against the explanation, or left unassessed, and is kept separate.

### Part 5 integration contract (P4.3, documented in P4.10: `docs/PART5_CONTRACT.md`)
- **Resource reference:** a resource is referenced as `{ kind, id }`. The kind is one of primer, diagram, visualizer, worked-example, question, flashcard, exercise, design or incident.
- **Resource descriptor:** a registry of descriptors declares, for each kind:
  - how it is launched (a route);
  - whether interaction produces mastery evidence;
  - its assessment mode;
  - its completion criteria.
- **Labs:** a lesson launches an existing lab by route. It learns of completion from the attempt pipeline, because a lab attempt is already an attempt. Opening a resource gives no credit.
- **What Part 5 does:** it adds visualizers and the full Concept Explorer as new kinds behind this contract. It does not change the concept or evidence model.

### Recommendations, Test Out and plans (P4.4, P4.7)
- **One deterministic engine.** It is a ranked list of candidate activities per concept, each with the rule that produced it and a one-sentence reason. Lack of evidence is never treated as failure, and confidence alone never counts as competence.
- **Repeated failure:** after repeated failures on a concept, the engine offers a lower-level explanation or worked example instead of the same item.
- **User overrides** are recorded as learning events.
- **Test Out** is a session mode that draws distinct items for a concept or domain across recall, mechanism, application and a misconception check. Its outcomes are Unfamiliar, Partially understood, Understood but not independently demonstrated, Demonstrated, and Retained (only with delayed evidence).

  A single correct choice answer never gives Demonstrated. A manual skip is recorded as a skip, not as competence.
- **Daily plans** are derived from the settings (time budget, days, target, interview date, preferences) and the engine's candidates. They are packed into the budget, with a coherent single activity for short sessions, and never more required work than fits. Pause, replace and skip-with-reason are learning events.
- **Tracks** become goals over the same registry. The existing accelerated track stays valid. Interview relevance (Essential, Expected, Advanced, Specialist) is editorial judgement, and a track can override it.

### Navigation (P4.9)
- **Three groups:** Academy (Foundations, Concepts, Lessons, Daily plan, Roadmap, Tracks), Engineering Labs (Code Lab, System Design Lab, Incident Simulator), and Interview Preparation (Diagnostic, Practice modules, Mock interviews, Exam, Weakness trainer, Flashcards, Story Bank, Drills).
- **Routes:** every existing route keeps working.

## Scope boundary with Part 5

| Feature | Part 4 builds | Part 5 builds |
|---|---|---|
| Concepts | Registry, validation, mapping report, a minimal concept page: objectives, prerequisites, resources, evidence, next action | Concept Explorer and the visual engineering handbook, on the same registry |
| Visual material | A few diagrams that lessons need (accessible SVG with text alternatives); the `visualizer` resource kind | The visualizer catalogue |
| System Design Lab | Launch from lessons; its attempts feed concept evidence through the registry | System Design Studio (workflow, ADRs) |
| Incident Simulator | The same | Production Incident Lab |
| Code Lab | Used by lessons for application and worked examples | No change planned |

## Work packages

| Package | Scope | Status |
|---|---|---|
| P4.1 | Audit, `LEARNING_SCIENCE.md`, this plan, the Part 5 boundary | done (`53ff27c`) |
| P4.2 | Foundation domains, concept registry schema and validation, mapping of existing content for the six pilot families first, curriculum mapping report | done (`7364a3b`) |
| P4.3 | Lesson schema and engine, worked examples, guided practice, learning events (data version 2), recall before options, resource contract | done (`5a12f55`) |
| P4.4 | Prerequisite evaluation, Test Out, adaptive recommendations | done (`ccb822d`) |
| P4.5 | The six reference lesson families end to end, with verified content | done (`4398e45`) |
| P4.6 | Concept evidence by dimension, states, delayed assessment, calibration view | done (`3350069`) |
| P4.7 | Goals and tracks, interview relevance, daily plans | done |
| P4.8 | Fill the foundation gaps that P4.2 identified | done |
| P4.9 | Navigation, foundations dashboard, concept interface, analytics, session summaries | done |
| P4.10 | Full verification, migration checks, documentation, Part 5 contract | done |

**Order of work.** P4.2 to P4.6 are built around the six pilot families: hash tables, processes and memory, transactions, the request lifecycle, messaging, and money. The whole workflow is shown working on them before P4.8 expands the curriculum.

**Each package is a separate commit (or a few) that builds and passes all checks on its own.** Every package also:
- updates the documentation and tests;
- has its CI and deployment checked.

## P4.2 result: concept registry and foundations audit (2026-12-07)

- **Foundations checklist.** `src/content/knowledge/foundations/` holds all 269 topics of the 16 foundation domains, with what the existing content offered for each. The audit was drafted by four models over a generated index of all content. The coordinator spot-checked it: three strong claims were confirmed in the content, for example that no question covers Java access modifiers or the four ACID properties together.
  - **Coverage at the audit:** 42 topics with none, 23 advanced-only, 103 partial, 101 foundational.
  - **Largest gaps:** discrete mathematics (8 none), computer architecture (10 none), operating systems below the JVM (5 none), Linux basics (6 none), and low-level networking (5 none).
  - **Full table:** `docs/FOUNDATIONS.md`, generated by `npm run content:report`.
- **Concept registry.** `src/content/knowledge/concepts/` holds 50 concepts for the six pilot families, and links 59 foundation topics to them. 230 of the 703 assessable items are mapped to at least one concept objective.
  - **How the mappings were made:** they were drafted by three models under explicit rules. The coordinator then removed 8 mappings that rested on a passing mention. It also removed one claimed `transfer` dimension, and checked a random sample of 10 mappings against the items.
  - **Status:** every concept stays `draft`, with that provenance recorded in its review.
- **Validation.** Validation now checks:
  - unique ids and references that resolve;
  - prerequisite cycles (related links may form cycles);
  - objectives that exist;
  - one objective per item and concept;
  - dimensions the item cannot give;
  - item difficulty against objective level (warning);
  - concepts that nothing teaches or assesses (warning).
- **Resume point:** P4.3, the lesson schema and engine.

## P4.3 result: lessons, learning events and recall before options (2026-12-07)

- **Lessons** are a validated content type (`src/domain/content/lesson.ts`, validated by `src/content-tools/lessons.ts`).
  - The player (`/lessons`, `/lessons/:id`) shows one step at a time, with a step list, depth switching for explanations, step-by-step worked examples with completion steps, and skipping with an optional reason.
  - Practice steps start a one-question session that carries the lesson context and returns to the lesson when finished.
  - The plan rules are in `docs/ALGORITHMS.md` section 10.
- **Exemplar lesson:** `hash-tables-and-hashmap`, written by the coordinator as a draft.
  - It reuses five existing items: a quick check, guided practice, recall, application, and transfer to Kafka partitioning.
  - It adds explanations at four depths, a bucket diagram and a resize worked example, whose arithmetic was checked by hand.
  - The HashMap mechanism text was compared with the existing reviewed item `collections-map-001`, but not yet with the OpenJDK source; P4.5 does that.
- **Data version 2.**
  - A new `events` store holds learning events. Attempts gain an optional `context` (lesson, step, stage) and an optional `recall` record.
  - The migration from version 1 only adds an empty event list. A golden fixture `tests/fixtures/exports/v2.json` sits beside v1, and a test upgrades a real version 1 IndexedDB.
  - The IndexedDB structure version is 2; the browser upgrade is also exercised by the Playwright lesson test.
- **Guided attempts are never independent** (`classifyAttempts`), whatever the time since the last feedback.
- **Recall before options.**
  - It is always on for lesson recall steps, and optional for topic practice (Settings, "Recall before revealing options").
  - The recall text, or "I don't know", is stored on the attempt. It becomes self-assessed recall evidence only once the learner rates it after feedback.
- **Concept evidence** (`src/domain/concepts/evidence.ts`, `docs/ALGORITHMS.md` section 9) is derived per concept and dimension.
  - Independent and assisted attempts, and self-assessed and automatic grading, are kept apart.
  - It is the base for P4.4 and P4.6; it shows no states yet.
- **Resource contract:** `src/domain/content/resources.ts` has one descriptor per resource kind, with its route, whether it can produce evidence, its assessment mode and its completion rule. Visualizers have no route until Part 5.
- **Navigation:** "Lessons" is a new main navigation entry for now. P4.9 regroups the navigation into Academy, Engineering Labs and Interview Prep.
- **Tests:**
  - 918 unit and integration tests, including 23 for evidence, plans, progress, validation and the resource contract, and 3 lesson UI flows.
  - 10 Playwright tests.
- **Resume point:** P4.4, prerequisite evaluation, Test Out and adaptive recommendations.

## P4.4 result: Test Out, concept pages and next actions (2026-12-07)

- **Test Out** is a new session mode, `test-out` (`src/domain/concepts/testOut.ts`, `docs/ALGORITHMS.md` section 11).
  - It can be started from a concept page, from a lesson (its own concepts, or its missing prerequisites), or for a whole domain from the concept list.
  - It draws distinct questions per concept into recall (asked recall-first), mechanism, application and misconception slots, and leaves out questions answered in the last 18 hours.
  - The report shows a per-concept outcome: not assessed, unfamiliar, partially understood, understood but not independently demonstrated, demonstrated, retained.
  - Demonstrated needs two or more correct questions beyond recognition, with at least one graded automatically. Retained also needs a correct answer at least 7 days earlier. Repeats within 18 hours count neither way.
- **Prerequisite evaluation.**
  - Lesson prerequisites now show "answered correctly", "not yet correct" or "no evidence yet", the same wording as the concept page, and link to the concepts.
  - Missing prerequisites can be tested out in one session.
- **Concept next actions** (`src/domain/concepts/next.ts`, section 12): seven ordered rules, each with a reason.
  - After a confident mistake or repeated failure, the suggestion is a lower-level explanation or the worked example, never the same question again.
  - "Not now" records a `recommendation-overridden` event with the rule and an optional reason, and that rule stays quiet for the concept for 7 days. The event gained an optional `rule` field, which is compatible with data version 2.
- **Minimal concept pages** (`/concepts`, `/concepts/:id`). They show:
  - objectives with level, relevance and whether each is shown;
  - prerequisites with their evidence;
  - suggested next actions;
  - evidence by dimension, with independent, distinct, self-assessed and assisted counts;
  - lessons, study material, and the mapped items with their dimensions;
  - related and alternative concepts, and readings.

  The list groups concepts by foundation domain, with a plain evidence summary (not a mastery state) and the first suggestion.
- **Not done here:**
  - the dashboard's global "suggested next activity" ladder is unchanged; daily plans (P4.7) bring the two together;
  - concept learning states and retention views are P4.6.
- **Resume point:** P4.5, the six reference lesson families.

### What the pilot families lack (input for P4.5)

Each line says what no existing item assesses. The P4.5 lessons fill these gaps with worked examples, guided practice and new items only where reuse is impossible.

**Hash tables and HashMap**

- `array` (1 items): No item assesses index bounds, fixed size, contiguous layout or cache locality directly; the level 1 objective has no assessment.
- `hash-function` (1 items): No item assesses the properties of a hash function (uniformity, collision probability) or the choice between cryptographic and non-cryptographic hashes; the level 1 objective is unassessed.
- `big-o-notation` (8 items): Omega and Theta are never assessed; no item asks for best, average and worst case of a given algorithm or for a formal proof of a bound.
- `amortized-complexity` (2 items): No item asks learners to distinguish amortized from expected or worst-case cost (only a flashcard does), nor to apply the potential or accounting method.
- `object-equality-hashing` (10 items): No item covers Python __eq__/__hash__ beyond dataclasses, nor equals across a class hierarchy in Python; the interplay with sorted collections is assessed only inside combined items.
- `hash-table` (2 items): No item assesses collision resolution strategies (chaining versus open addressing), hash flooding or the structure of a table outside Java HashMap; the level 1 objective is unassessed.
- `java-hashmap` (3 items): No item covers HashSet specifics, the null key, fail-fast iteration of a HashMap or the memory overhead per entry.
- `concurrent-hash-map` (4 items): No item covers ConcurrentHashMap sizing, weakly consistent iteration, null handling or the comparison with Collections.synchronizedMap.
- `hash-partitioning` (7 items): No item assesses rendezvous hashing, choosing the virtual node count, or Redis hash slots and hash tags as hash partitioning (redis-ha-002 touches the latter).

**Processes, threads and JVM memory**

- `process` (2 items): Nothing assesses the definition of a process, process states, fork/exec, or inter-process communication outside Python multiprocessing and PID 1.
- `thread` (5 items): No item covers OS threads, per-thread stacks, context-switch cost or the thread/process distinction outside Java.
- `virtual-memory` (2 items): Nothing assesses paging, address translation, page faults or swapping directly; items only touch RSS, copy-on-write and the OOM killer.
- `stack-and-heap` (3 items): Process-level stack/heap layout (brk, mmap, guard pages, stack size limits) is not assessed; items are JVM-centric.
- `jvm-memory-areas` (5 items): No item asks for a numeric container-sizing budget (heap plus Metaspace plus stacks plus direct memory) or assesses thread-stack size and -XX:MaxDirectMemorySize.
- `garbage-collection` (7 items): Nothing assesses generational mechanics (card marking, promotion, tenuring) or ZGC/Shenandoah behaviour beyond a single collector-choice match.
- `managed-memory-leak` (8 items): No item defines a leak at level 1; leaks in other managed runtimes (Python, Node, .NET) appear only once, and native or off-heap leaks are not assessed.
- `shared-mutable-state` (13 items): Nothing assesses data races outside Java (Python, Go), nor immutability and thread confinement as design strategies.

**Database transactions and concurrency**

- `relational-integrity` (3 items): No item defines the five constraint kinds, tests referential actions (CASCADE, RESTRICT) or deferrable constraints, or asks when to prefer a constraint to an application check.
- `transaction-acid` (3 items): No item states or tests the four ACID properties together, and "consistency" in ACID is not assessed; savepoints and transactional DDL appear only incidentally.
- `isolation-levels` (5 items): No item asks for the textbook definitions of dirty, non-repeatable and phantom reads on a given interleaving, nor tests phantoms specifically.
- `mvcc` (5 items): No item assesses visibility rules (xmin/xmax, snapshot xmin), transaction id wraparound, or how Oracle undo works beyond the snapshot-too-old error.
- `row-locking` (6 items): No item defines row locks at level 1 or compares lock modes (FOR SHARE, FOR NO KEY UPDATE); table-level locks appear only in migration items.
- `lost-update` (5 items): No item shows the raw lost-update interleaving at level 1; in-memory lost updates (volatile counters) are assigned to shared-mutable-state, not here.
- `write-skew` (2 items): Only one item is a pure write-skew trace; no item asks for the fix (SERIALIZABLE retry, SELECT FOR UPDATE on the read set, exclusion constraint) in SQL.
- `optimistic-locking` (7 items): No item defines the version-check pattern at level 1 or tests a lost-update race against optimistic locking without a framework.
- `spring-transaction-boundaries` (13 items): Nothing assesses transaction managers (JPA vs JDBC vs JTA), @Transactional on interfaces or private methods directly, or programmatic TransactionTemplate.

**Networking and the request lifecycle**

- `dns-resolution` (1 items): No item assesses recursive versus authoritative resolution (level 1) or DNS failover and load-balancing trade-offs (level 3); only one item exists, and sre-incidents-008 mentions DNS failover only as a prerequisite.
- `tcp-connection` (3 items): No item assesses the handshake itself, flow and congestion control, or connection teardown states other than TIME-WAIT.
- `tls-handshake` (1 items): Only one item exists (ordering the TLS 1.3 handshake). Nothing assesses certificate validation and chains, TLS termination at a proxy, resumption, or handshake failure diagnosis.
- `http-semantics` (9 items): Nothing directly assesses HTTP caching validation beyond ETags (Vary, freshness), redirects, content negotiation, or HTTP/2 and HTTP/3 framing beyond shutdown and head-of-line blocking.
- `reverse-proxy` (4 items): Nothing assesses the definitions of proxy roles (level 1), TLS termination and header forwarding (X-Forwarded-For, request IDs), health checks and draining, or API gateway concerns such as authentication and rate limiting at the edge.
- `server-thread-pool` (7 items): Nothing assesses the accept backlog and container-level limits (Tomcat acceptCount, max connections), request queue sizing and load shedding at the server edge, or the event-loop alternative (reactive servers); no Code Lab exercise exists.
- `db-connection-pool` (9 items): Nothing assesses connection validation and max lifetime against server or firewall timeouts, or pool leak detection; no Code Lab exercise exists.
- `timeouts` (6 items): Nothing directly assesses choosing timeout values from latency percentiles, or timeouts on the database side (statement and lock timeouts); no Code Lab exercise or design scenario targets deadline propagation.
- `retries-backoff` (9 items): Nothing assesses retry-after headers and server-driven backoff, hedged requests, or retry budgets implemented as token buckets in code.
- `request-lifecycle` (2 items): No item asks the learner to walk the full path (level 1) and none is a cross-layer latency-budget or capacity scenario; patterns-behavioral-002 (servlet filter order) covers only the application tier.

**Messaging and Kafka**

- `message-queue` (7 items): Nothing assesses queue concepts independent of RabbitMQ (for example SQS-style visibility timeouts) or priority and delayed delivery.
- `append-only-log` (5 items): Nothing assesses the log abstraction outside Kafka (write-ahead logs, event sourcing streams) and the offset-as-position idea at level 1 beyond the vocabulary item.
- `kafka-partitions-ordering` (3 items): Nothing assesses consistent hashing or sticky partitioning for unkeyed records, and no exercise has the learner implement a partitioner.
- `consumer-groups-offsets` (9 items): Nothing assesses lag measurement and alerting beyond kafka-consumers-004, partition assignors (range, sticky), or offset reset and replay operations.
- `delivery-guarantees` (14 items): Nothing assesses delivery guarantees outside Kafka and RabbitMQ at level 1-2 (for example SQS or HTTP webhooks other than networking-api-007), and the guarantee definitions are tested only in a single matching item.
- `idempotency` (14 items): Nothing assesses idempotency of database operations (upsert versus insert, conditional updates) in isolation, or natural idempotency by design (set versus increment).
- `transactional-outbox` (7 items): No Code Lab exercise has the learner write an outbox insert and relay, and nothing assesses inbox tables or outbox cleanup and retention beyond the incident.

**Monetary values and financial correctness**

- `binary-representation` (2 items): No primer teaches the concept and no item covers bit patterns, two's complement arithmetic, shifts and masks, or signed versus unsigned types; the level 1 objective is unassessed.
- `floating-point` (6 items): No item covers the bit layout (sign, exponent, mantissa), machine epsilon, float32 versus float64, subnormals or cancellation.
- `decimal-arithmetic` (5 items): No item covers SQL NUMERIC(p,s) storage, overflow and rounding on insert, or database-specific decimal behaviour; the level 1 objective is unassessed.
- `rounding-modes` (5 items): No item covers regulatory or contractual rounding rules, rounding of negative amounts across modes, or tax rounding per line versus per invoice.
- `money-representation` (4 items): No item covers money in JSON or API serialisation, currency conversion records, or the choice of NUMERIC precision and scale beyond one price column.
- `financial-invariants` (7 items): No item tests ledger invariants under concurrent isolation (write skew on balances), deferrable constraint triggers, or an exercise that enforces a balanced entry in SQL.
- `reconciliation` (4 items): No item covers fuzzy or many-to-one matching, handling of corrected or late statement files, or reconciliation of event streams against databases.


## P4.5 result: the six reference lessons (2026-12-07)

- **Lessons.** `src/content/lessons/` now holds one lesson per pilot family:
  - `hash-tables-and-hashmap` (the P4.3 exemplar);
  - `processes-threads-and-jvm-memory`;
  - `transactions-and-concurrency-control`;
  - `the-life-of-a-request`;
  - `messaging-and-kafka`;
  - `money-in-software`.

  Each has prerequisites, a quick check, explanations at four depths with their simplifications named, a table diagram with its purpose and a text alternative, a worked example with a completion step and a wrong approach, guided practice, recall, application, and a summary. The hash table and Kafka lessons also have a transfer step.
- **How they were made.** The coordinator wrote the hash table lesson. The other five were drafted by five lower-cost models, each against the schema and the concept mappings, with a list of the claims to check. All six reuse existing items only. The gaps listed below remain open and are input for P4.8.
- **How they were checked.** The coordinator checked each lesson's version-sensitive claims against primary sources, and recorded in its review what was and was not checked.

  | Lesson | Checked against | Corrected | Review |
  |---|---|---|---|
  | Hash tables | OpenJDK 21 `HashMap` source | nothing (all claims confirmed) | verified, by the author (a model), against the source |
  | JVM memory | Java 17 `java` command and GC tuning docs | G1 is not the default on small machines; native memory outside `MaxDirectMemorySize`; resident-memory wording | reviewed, second model |
  | Transactions | PostgreSQL 16 manual (13.2, `SELECT` locking clause) | nothing | reviewed, second model |
  | Request lifecycle | Tomcat 10.1 connector docs, HikariCP README | `acceptCount` is the operating system queue beyond `maxConnections`, not the queue for busy threads | reviewed, second model |
  | Messaging and Kafka | Kafka 3.7 consumer and producer configs, design and operations docs | nothing | reviewed, second model |
  | Money | Code run again on Python 3.11 and Java 17 | `BigDecimal.valueOf(double)` goes through `Double.toString` | reviewed, second model, executed |

  Each review carries a fingerprint, so any later edit fails validation until the lesson is reviewed again. No lesson has had a human review, and the limitations of each review name the claims that were not checked.
- **Resume point:** P4.6, concept states, delayed assessment and calibration.

## P4.6 result: concept states, delayed assessment and calibration (2026-12-07)

- **Concept states** (`src/domain/concepts/states.ts`, `docs/ALGORITHMS.md` section 13): Not assessed, Learning, Needs practice, Demonstrated, Retained, Needs review.
  - Demonstrated uses the Test Out rule over all independent answers: two distinct items, one beyond recognition, one graded automatically, and the latest answer correct.
  - When the answers are too few or too narrow the state is Learning, with "Not enough evidence" instead of a number.
  - Each evidence dimension has its own state, shown in the concept page's evidence table, so strong recognition never hides missing recall.
- **Delayed assessment** (section 14).
  - A delayed correct answer is given at least 7 days after the first correct answer on the concept, and not within 18 hours of studying a lesson that teaches it.
  - It is described as the same item, a new item, or a new context (an unseen transfer item). Retained needs a new item or a new context.
  - The retention-check suggestion now fires a week after a concept is first demonstrated, and for Needs review. Test Out puts questions never answered before first.
- **Calibration** (section 15): the analytics page counts sure, unsure and guessed answers by result, and "I don't know", apart from correctness.
  - The 0.75 score of an unsure correct answer in subtopic mastery is documented as a known tension, not changed. Changing it would change the existing scoring, which section 15 of the specification asks to keep without a documented reason.
- **Existing progress.** States are derived from stored attempts, so there is no data version change and no migration. A test derives states from the version 1 golden export and checks that no retention is invented.
- **Not done here:**
  - interviewer-assessed evidence: the app has no interviewer grading source, so this source does not exist yet;
  - dividing an attempt's weight among the concepts it assesses: nothing sums evidence across concepts yet, so nothing is multiplied. This must be revisited if a domain-level score is added (P4.9).
- **Tests:** 17 unit tests for states, delayed evidence, unseen-first selection, calibration and old progress, and an integration check on the concept page.
- **Resume point:** P4.7, goals and tracks, interview relevance and daily plans.

## P4.7 result: goals, interview relevance and the daily plan (2026-12-07)

- **Goals** (`src/content/goals.ts`, schema in `src/domain/content/goal.ts`, validated by `src/content-tools/goals.ts`): the 16 goals of the specification.
  - Each selects concepts, foundation domains or modules of the one registry and curriculum, and holds no history.
  - "Senior backend engineering" points to the existing accelerated track, which is unchanged.
  - Interview goals set a horizon of 1, 3 or 7 days; the custom one uses the interview date and the priority technologies.
  - They are static, validated content rather than a new content collection, so the content index and its fixtures did not change.
- **Interview relevance** stays on registry objectives (since P4.2). A goal can override a concept's relevance; four goals do. `docs/ALGORITHMS.md` section 17 states these are editorial judgements.
- **Daily plan** (`src/domain/plan/daily.ts`, section 16; page `/plan`, "Today" in the navigation, shortcut g h).
  - **Settings:** daily minutes, days a week, goal, target role, priorities, foundations, preferred activities and balance. They are stored as `settings.plan`.
  - **Building it:** candidates come from due reviews, concept states and actions, subtopic mastery and the interview horizon. They are packed into the budget with a cap on the number of activities, and the overflow is offered as optional. The plan is computed from the state at the start of the study day.
  - **Acting on it:** skip with a reason, replace, move to tomorrow and mark done (for pages the app cannot observe) are new learning event types with an `activity` key. Pause is a setting.
  - **Data:** these are optional additions to data version 2. Old exports still import; nothing is migrated.
- **Not done here:**
  - the session summary of specification section 22 is part of P4.9, as planned;
  - choosing a goal does not set the accelerated track as active, and the dashboard's suggestion ladder is unchanged. P4.9 brings the dashboard and the plan together;
  - study days a week only inform the weekly estimate; the plan does not decide which days are study days.
- **Tests:** 20 unit tests for budgets, coherence, ordering, horizons, goal scope and relevance, plan actions, stability and completion, and an integration flow for setup, skip with reason and pause. The route smoke test includes `/plan`, and a Playwright test reaches the plan by keyboard (g h), checks that a 15-minute plan holds one activity, and that the settings survive a reload. That test found a real bug, now fixed: during setup each change saved the plan at once, and "Use these settings" then reset it to the defaults.
- **Resume point:** P4.8, filling the foundation gaps.

## P4.8 result: foundation gaps

P4.8 fills the gaps in two phases, so each commit is coherent on its own.

**Phase A: every registry objective has an assessment.** After P4.6, 38 objectives of 31 concepts had no item, 26 of them essential level 1 objectives such as ACID, row locks, timeouts and DNS resolution.
- Two existing items were mapped after checking that answering them requires the objective: `collections-choice-004` (iteration order of HashMap and the ordered maps) and `collections-choice-005` (a fixed-size list view of an array). The other candidates were already mapped to another objective of the same concept, or only mentioned the topic.
- 29 new questions, placed in existing subtopics, cover the remaining objectives: matching, ordering, fill-blanks and multi-select where the objective calls for it, and single-choice otherwise.
- **How they were made and checked.**
  - Four bounded Sonnet agents drafted the items against primary sources and ran the one code example.
  - Three separate Sonnet agents then reviewed the items, reading the cited pages. One of them ran Java code to test a claim. They found real errors:
    - in the Tomcat queue model (`maxConnections` comes before `acceptCount`);
    - in an overstated claim that DNS caches add up their TTLs;
    - in a rollout bucketing answer that is right only for a well-mixing hash. `String.hashCode` correlates flags, which the reviewer measured;
    - in a static field described as "one per process" (it is one per class loader);
    - in a lost-update and write-skew prompt that contradicted its own isolation level;
    - in an optimistic-locking distractor that was not actually wrong;
    - in RFC 8446, which RFC 9846 has obsoleted.
  - The reviewers applied their fixes, and the coordinator checked the diffs.
  - The items are `reviewed` by a second model, listing only the checks that were done. Each record's limitations name the statements that remain standard models or practice without a cited source.
  - Nothing is human-reviewed or `verified`.
  - The agents ran prettier over whole files. Those files were rebuilt as their previous text plus the new items, with a check that the rebuilt and the agent versions format identically.
  - Version ranges an agent had picked without checking ("Linux 2.6 and later", "current at authoring") were removed.
- **Result:** no objective is unassessed (`3d63d70`). The concept next-action test now includes the iteration-order item among the items that show every objective of the HashMap concept.

**Phase B: new foundation concepts where nothing existed.** Of the 42 checklist topics the audit found with no coverage, the ones that advanced material depends on were chosen, not a quota:

| Concept | Domain | Checklist topics it models | Connected to |
|---|---|---|---|
| `system-call` | Operating systems | system calls, blocking and non-blocking I/O | the server thread pool, timeouts |
| `file-descriptor` | Operating systems | file descriptors | the server thread pool and connection pools ("Too many open files") |
| `file-permissions` | Linux and infrastructure | permissions | containers, running as a non-root user |
| `tcp-flow-congestion` | Networking | flow control, congestion control | the request lifecycle, warm connections |
| `nat` | Networking | NAT | connection pools (idle timeouts), containers |
| `memory-hierarchy` | Computer architecture | memory hierarchy, CPU caches, cache locality | false sharing, data layout |
| `binary-search-tree` | Data structures | binary trees | ordered maps, B-tree indexes; alternative to the hash table |
| `set-operations` | Discrete mathematics | sets and set operations | SQL set operators and joins |
| `boolean-logic` | Discrete mathematics | propositional logic, boolean algebra | SQL three-valued logic and NULL |
| `counting-and-collisions` | Discrete mathematics | basic combinatorics | identifier and short-code sizing |

- Each concept has two objectives with a level and an interview relevance. Each objective has one assessment: 19 new questions, plus the existing `databases-sql-002`, mapped to the SQL NULL objective. Concepts link to existing modules and concepts through `modules`, `related`, `alternatives` and prerequisites. The existing connection-pool, thread-pool and request-lifecycle concepts now link back.
- **How they were made and checked.**
  - Three bounded Sonnet agents drafted the items. They computed every number in Python and ran every SQL result in SQLite.
  - Three separate Sonnet agents reviewed them against the cited pages and applied fixes.
  - **Errors found and fixed:**
    - a descriptor-leak exhibit whose counts did not add up and whose command could not produce its output;
    - a raised file limit above the hard limit shown;
    - a latency ordering that was ambiguous, because a same-data-center round trip can be faster or slower than an SSD read. It now uses a cross-region round trip;
    - zero-window and idle-restart statements that RFC 9293 and RFC 5681 contradict;
    - a TreeMap cost claim the Javadoc does not make;
    - a non-root container prompt that did not match its exhibit.
  - The items are `reviewed` by a second model, as in Phase A; the concepts stay `draft`.
- **Still not modelled** (no content and no concept):
  - **Lower priority for backend interviews:** predicates and quantifiers, relations and functions, induction, proof by contradiction, CPU instructions, registers, arithmetic logic units, processor pipelines, the hardware and software boundary, Ethernet.
  - **Worth adding later:**
    - git fundamentals, shell commands, pipes and redirection, networking tools, files and directories, package management;
    - routing, relational algebra, tables and rows;
    - access modifiers, Python modules and packages, tries, equivalence partitioning.
  - `docs/FOUNDATIONS.md` lists each, and nothing claims they are covered.
- **Coverage now:** 74 of 269 checklist topics are modelled by 60 concepts (61 by 50 before P4.8). Every objective has at least one assessment.
- **Resume point:** P4.9, navigation, the foundations dashboard, the concept interface, analytics and session summaries.

## P4.9 result: navigation, foundations, analytics and session summaries

**Step 1: navigation and the foundations dashboard.**
- The sidebar is grouped into the three areas of specification section 25, plus a short group for analytics, bookmarks and settings: the Academy (Foundations, Concepts, Lessons, Study Modules, Learning Roadmap, Flashcards), the Engineering Labs (Code Lab, System Design Lab, Incident Simulator, Skill Drills) and Interview Prep (Diagnostic, Mock Interviews, Exam Mode, Weakness Trainer, Story Bank). Routes, labels and keyboard shortcuts are unchanged, so deep links still work. A test checks that routes and shortcuts stay unique.
- `/foundations` (g u) shows what specification section 26 asks for. The derivation is described in `docs/ALGORITHMS.md` section 18.
- Untested concepts read "not assessed"; nothing is a percentage.

**Step 2: study session summaries** (specification section 22, `docs/ALGORITHMS.md` section 19).
- Every session report opens with a summary (after the Test Out result, for a Test Out), derived from the attempts: concepts studied with their state before and after, what was shown independently, what remains uncertain, misconceptions repaired, mistakes raised for follow-up, reviews scheduled, and a next action from the concept rules.
- It replaces nothing. The rest of the report (correctness, calibration, question by question) is unchanged.
- **Tests:** 6 unit tests, and the practice integration flow checks that every part is shown.

**Step 3: learning analytics** (specification section 28, `docs/ALGORITHMS.md` section 20).
- The analytics page gains a "Concepts and foundations" part: foundations coverage, evidence by dimension, recognised but not yet recalled, delayed retention, review workload, prerequisite gaps and progress by track stage.
- The existing views cover the rest of section 28: confidence calibration, confidence outcomes, accuracy by module and difficulty, and subtopic mastery with its evidence share.
- Each view is a count with its basis, and the bar charts keep their table alternative.
- **Tests:** 3 unit tests for the selector; checked by screenshot with imported attempts.

**Step 4: the concept learning interface** (specification section 27).
- Already in place from P4.4 and P4.5: one segment at a time, a learning-stage badge, switching between the refresher, foundational, mechanism and production depths, a prerequisites step, practice actions, diagrams with text descriptions, and the arrow keys for moving between steps.
- Added in the sidebar: the objectives and the concepts the lesson builds on (with the learner's evidence for each), on every step. Also the minutes left for the recommended steps, the reference reading of the taught concepts, and bookmark, note and problem report.
- Lesson bookmarks and notes use the existing item state, not a new store. The lesson validator now rejects a lesson id that is also an item id, so the two cannot collide. The bookmarks page lists lessons.
- **Tests:** remaining time and the id check (unit); objectives, bookmark and note, and the bookmarks link (integration).

**Step 5: accessibility** (`docs/ACCESSIBILITY.md`).
- A new end-to-end test runs axe-core (WCAG 2.2 A and AA) on 13 Academy pages, in both themes, with the v2 export fixture loaded. It found five problems, all fixed:
  - a nested `main` landmark in the lesson page;
  - an unnamed second sidebar landmark;
  - listed links below the target spacing on the concept page;
  - a button name that did not start with its visible text on Foundations;
  - a skipped heading level on Analytics.
- Navigation links now show their `G` shortcut.
- `@axe-core/playwright` (MPL-2.0) is a development dependency only; nothing of it ships in the build.
- Manual checks still outstanding are listed in the document: screen reader, 400 percent zoom, forced colours, the design canvas.

**Step 6: one recommendation on the dashboard** (carried over from P4.7).
- With a daily plan that is not paused, the dashboard's top card shows the plan's next unsettled activity and how many are done, instead of the older suggestion ladder. Without a plan, or when it is paused, the ladder stays and the card links to the plan.
- **Tests:** a unit test for plan progress; the plan integration flow checks both dashboard cards.

**Commits:** `ab5436c` (navigation and Foundations), `614abd5` (session summaries), `37b7786` (analytics), `6e284a7` (lessons and accessibility), and this step.

**Not done in P4.9:**
- Concept-level progress is shown through states, evidence and counts, as planned, with no domain-level score. The P4.6 note on dividing an attempt's weight between concepts applies if one is ever added.
- The lesson sidebar shows the minutes left as an average per step. The lessons record no per-step estimates, so it is rough, and it says so.
- The manual accessibility checks in `docs/ACCESSIBILITY.md` are not done.

- **Resume point:** P4.10, full verification, migration checks, documentation and the Part 5 contract.

## P4.10 result: verification, migration, documentation and the Part 5 contract

**Step 1: a planned view that was missing** (specification section 33).
- The verification pass found that the evaluation view planned in `docs/LEARNING_SCIENCE.md` for P4.6 and P4.9 had not been built. It is now "Before and after lessons" on the analytics page (`docs/ALGORITHMS.md` section 21).
- It covers the concepts a lesson has taught, in four phases: before instruction, right after, a week or more later on new questions, and transfer. Delayed repeats of a question are left out and counted. The limitations of section 33 are on the card.
- **Tests:** 5 unit tests: no lesson, no phases; the phase boundaries; a delayed repeat left out; diagnostic answers and guesses; transfer items.

**Step 2: migration validation.**
- **Already covered:** golden exports for data versions 1 and 2, the step-by-step migration, refusal of newer versions, export and merge round trips, and the upgrade of a version 1 browser database (adds the events store and keeps every record).
- **New check:** the last commit before Part 4 (`61c7bc2`, in a temporary git worktree) and the current code both derived results from the version 1 export, at the same moment.
  - Attempt statistics, calibration, per-module results, subtopic mastery, review schedules and the due and failed weakness candidates are identical.
  - The only difference is 48 new "untested" candidates, one for each question added in P4.8. Nothing is invented: every concept evidence entry matches a real attempt.
- **Made permanent:**
  - `tests/fixtures/derived/v1-before-part4.json` holds the pre-Part-4 results, and `tests/unit/preserved.test.ts` requires the current code to derive the same;
  - a Playwright test imports the version 1 file in the browser build and finds its history, bookmark and note.
- **Correction found on the way:** P4.8 part 2 added 19 questions, not 18 as recorded; P4.8 added 48 in all.
- **Time zones:** CI then failed on the new test. Review due times follow the local study-day boundary, and the fixture had been made in UTC+2. The test now compares whole study days; it passes in UTC, Athens, Los Angeles and Tokyo (`bf8c233`).

**Step 3: content accuracy review of the concept registry.**
- **Status before:**
  - all 60 registry concepts were draft: drafted by a model and only spot-checked against their mapped items;
  - questions, lessons, exercises, designs and incidents were already reviewed or verified;
  - two design-pattern primers from Part 3 stay draft, as recorded, because their source book could not be checked.
- **Review:** four bounded Sonnet reviewers, about 15 concepts each, checked every summary, objective and reading against sources they fetched. They were told to report what they could not verify and to change no ids, mappings, levels or prerequisites.
- **Corrections:**
  - HALF_EVEN "minimises cumulative error over repeated rounding" (the Javadoc wording), not "avoids bias";
  - final fields are a separate rule from happens-before (JLS 17.5);
  - "snapshot too old" is Oracle, or PostgreSQL before 17;
  - G1 is the default "on most configurations";
  - Spring 6 class proxies cover protected and package-visible methods;
  - a TLS 1.3 handshake "normally" takes one round trip, with RFC 9846 (which obsoletes RFC 8446, confirmed at rfc-editor.org);
  - the birthday approximation holds only while it is small;
  - heap objects are those that "can outlive" their call.
- **Readings:** dead or off-topic ones were replaced or removed, and readings were added where an objective had none, such as the PostgreSQL HOT page for HOT updates.
- **Coordinator checks:**
  - every diff was read;
  - the reviewer's "caching is defined in RFC 9110" was corrected to RFC 9111;
  - the editions of two book locators are now named;
  - "B-tree" is no longer an alias of the binary search tree.
- **Result:**
  - **55 reviewed:** reviewed by a second model, against documentation, checking claims and references, with a fingerprint. Each record names the claims that were not verified.
  - **5 still draft,** because no source was checked for their core claims: hash-partitioning, reconciliation, hash-table, counting-and-collisions and big-o-notation.
  - Nothing is verified or human-reviewed. A second model's reading is not independent verification.

**Step 4: the Part 5 integration contract** (specification section 31, `docs/PART5_CONTRACT.md`).
- The kind descriptors from P4.3 declared assessment mode, evidence and completion. `resourceManifest` (`src/domain/content/manifest.ts`) now derives the rest of section 31 for any resource, from content that already exists: concepts, objectives, levels, duration, prerequisites, versions and assumptions.
- The document covers how resources are referenced, what each declares, how lessons launch labs and learn of completion, and what Part 5 must do to add a kind, assessable or not.
- **Tests:** 4 unit tests: a lesson, a question, a worked example, and every mapped item declares a concept and a level.

**Step 5: deployment and the live site.**
- CI and the Pages deployment succeeded for `254fe93`, and the live page serves the same bundle as the local build of that commit (`index-dqdjvUce.js`).
- The full Playwright suite was then run against https://kostasvam.github.io/senior-backend-academy/:
  - **First run:** 11 of 15 passed. Three failures came from the tests, not the site: they used root-absolute paths and a hard-coded `localhost` origin, which do not hold under the `/senior-backend-academy/` path. They now resolve against the base URL. The fourth (lesson progress after a reload) failed once while those tests were timing out beside it.
  - **After the fix:** all 15 passed against the live site, the Code Lab network and storage isolation checks and the accessibility checks included. The suite then passed again locally.

**Step 6: the final report** is `docs/PART4_REPORT.md` (specification section 38). It also lists what remains open.

**Part 4 is complete.** No resume point remains in Part 4. The next work is Part 5, behind `docs/PART5_CONTRACT.md`, together with the open items in the report.

## Risks
- **Mapping 648 items to concepts is editorial work, and it can be wrong.** Mappings carry review metadata like content does. Unmapped items still count for subtopic mastery exactly as today.
- **Scope creep from the foundations list.** The specification asks for meaningful coverage, not quotas. P4.8 fills gaps in priority order, and lists what remains.
- **Time budget.** If the budget ends, the current package is finished and the resume point is recorded here.
