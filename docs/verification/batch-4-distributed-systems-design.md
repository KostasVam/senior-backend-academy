# Batch 4: Distributed systems and system design

Date: 2026-12-07. Items: 9 primers, 4 open questions.

Method: claims were read against the sections named below. Pages were fetched once and reused across items. Reviewer: a model (`second-model`); no human has checked this batch. PDF sources (Gilbert and Lynch 2012, Abadi, Raft, Dynamo, Lamport, Chubby, the HotOS metastable paper, Dean's slides) were converted to text with `pdftotext` and read from the text. Where a PDF could not be read (the saga paper, the 2002 CAP proof) the record says so.

## Sources

| # | Source | Section | Version |
|---|---|---|---|
| S1 | Gilbert and Lynch, Perspectives on the CAP Theorem, 2012 (https://groups.csail.mit.edu/tds/papers/Gilbert/Brewer2.pdf) | 1; 2 (atomic, availability, partition tolerance); 3.1; 4 (data and operation partitioning) | paper, 2012 |
| S2 | Abadi, Consistency tradeoffs in modern distributed database system design, IEEE Computer 2012 (https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf) | PACELC formulation; "latency/consistency tradeoff only applies to systems that replicate data" | paper, 2012 |
| S3 | Jepsen consistency models: linearizable, sequential, causal, serializable (https://jepsen.io/consistency/models/) | definitions and availability notes | current |
| S4 | DeCandia et al., Dynamo, SOSP 2007 (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf) | 4.2 (consistent hashing); 4.4 (vector clocks); 4.5 (R + W > N "quorum-like"); 4.6 (sloppy quorum, hinted handoff); 6 (timestamp-based reconciliation, last write wins) | paper, 2007 |
| S5 | Terry et al., Session Guarantees for Weakly Consistent Replicated Data, 1994 (abstract as listed in search results of the Cornell and UT Austin course copies) | the four guarantees | paper, 1994 |
| S6 | Ongaro and Ousterhout, In Search of an Understandable Consensus Algorithm (https://raft.github.io/raft.pdf) | 1 (Paxos, Multi-Paxos); 5.1 (five servers tolerate two failures; terms detect stale leaders); 5.2 (randomized timers); 5.3 (commit on a majority) | extended version |
| S7 | Burrows, The Chubby lock service, OSDI 2006 (https://static.googleusercontent.com/media/research.google.com/en//archive/chubby-osdi06.pdf) | 2.1 (coarse-grained locks, small files); 2.4 (locks and sequencers, lock-delay) | paper, 2006 |
| S8 | Kleppmann, How to do distributed locking (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html) | Protecting a resource with a lock; Making the lock safe with fencing; Using time to solve consensus | 2016 blog article (not primary; used for the pause and clock-jump scenarios and the fencing-token definition) |
| S9 | etcd FAQ v3.7 (https://etcd.io/docs/v3.7/faq/) | Why an odd number of cluster members; failure tolerance table; System requirements (small data, 2 GB default quota) | etcd 3.7 |
| S10 | ZooKeeper Programmer's Guide 3.9.3 (https://zookeeper.apache.org/doc/r3.9.3/zookeeperProgrammers.html) | ZNodes (about 1 MB limit; not a general database); Gotchas (majority) | ZooKeeper 3.9.3 |
| S11 | Lamport, Time, Clocks, and the Ordering of Events, 1978 (https://lamport.azurewebsites.net/pubs/time-clocks.pdf) | The Partial Ordering; Logical Clocks (Clock Condition, one direction only) | paper, 1978 |
| S12 | Hayashibara et al., The phi accrual failure detector, 2004 (JAIST technical report IS-RR-2004-010) | abstract (suspicion level on a continuous scale) | abstract read from the PDF by the coordinator (see Coordinator check) |
| S13 | PostgreSQL documentation, PREPARE TRANSACTION (https://www.postgresql.org/docs/current/sql-prepare-transaction.html) and two-phase page | Notes (prepared transactions keep locks and block VACUUM); only COMMIT PREPARED or ROLLBACK PREPARED may follow | current (18) |
| S14 | PostgreSQL documentation, High availability, load balancing and replication (https://www.postgresql.org/docs/current/warm-standby.html) | 26.2 (window for data loss); 26.2.8 Synchronous Replication (round trip; loss proportional to delay); 26.2.8.4 (commits can hang); 26.2.9 (read-your-writes on standbys) | current (18) |
| S15 | Azure Architecture Center: Saga; Compensating Transaction; Idempotent Consumer (https://learn.microsoft.com/en-us/azure/architecture/patterns/) | Saga: key concepts (pivot), choreography and orchestration tables, data anomalies; Compensating Transaction: Solution, Problems and considerations; Idempotent Consumer: Solution, commit atomically, manage lifecycle of records | pages updated 2025-2026 |
| S16 | microservices.io: Transactional outbox; Saga (https://microservices.io/patterns/data/) | Solution; Drawbacks (duplicates, idempotent consumers) | pattern catalogue (not a specification; no primary source exists for the pattern) |
| S17 | Google SRE book chapter 22, Addressing Cascading Failures (https://sre.google/sre-book/addressing-cascading-failures/) | Retries (product of attempts per layer, 4^3 = 64 example, retry budget, randomized exponential backoff); Latency and Deadlines (deadline propagation); Queue Management; Load Shedding and Graceful Degradation (HTTP 503, LIFO, CoDel) | 2016 edition |
| S18 | Google SRE book chapter 21, Handling Overload (https://sre.google/sre-book/handling-overload/) | Client-Side Throttling; Criticality; Deciding to Retry | 2016 edition |
| S19 | Resilience4j CircuitBreaker (https://resilience4j.readme.io/docs/circuitbreaker) | states; failureRateThreshold (default 50%); slowCallRateThreshold (default 100%); permittedNumberOfCallsInHalfOpenState | page has no version number |
| S20 | Azure Architecture Center: Bulkhead (https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead) | Solution; Problems and considerations | page updated 2026-11 |
| S21 | gRPC guide: Deadlines (https://grpc.io/docs/guides/deadlines/) | Deadlines on the Server, Deadline Propagation; no default deadline | current |
| S22 | AWS Builders' Library: Avoiding insurmountable queue backlogs; Using load shedding to avoid overload (https://aws.amazon.com/builders-library/) | Backlogs that cannot be cleared; LIFO and prioritizing fresh work; age of messages; load shedding, prioritizing requests, health checks, retries across layers, early rejection cost | current |
| S23 | RFC 6585 section 4 (429); RFC 9110 section 15.6.4 (503) (https://www.rfc-editor.org/rfc/rfc6585.html, https://www.rfc-editor.org/rfc/rfc9110.html) | 429 may carry Retry-After and must not be cached; 503 is for temporary overload and may carry Retry-After | RFCs |
| S24 | Bronson, Aghayev, Charapko, Zhu, Metastable Failures in Distributed Systems, HotOS 2021 (https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf) | 1 (trigger and sustaining effect); 2.1 (Request Retries); 3 (approaches: limiting retries, reducing load) | paper, 2021 |
| S25 | Netflix concurrency-limits README (https://github.com/Netflix/concurrency-limits) | Limit algorithms (Vegas, Gradient2); enforcement | current |
| S26 | AWS ELB user guides: Application Load Balancer, Network Load Balancer (https://docs.aws.amazon.com/elasticloadbalancing/latest/) | ALB overview (layer 7, path, host and header rules, round robin or least outstanding requests); NLB overview (layer 4, flow hash) | current |
| S27 | Kubernetes Services (https://kubernetes.io/docs/concepts/services-networking/service/) | Defining a Service; EndpointSlices; Discovering services, DNS; Session stickiness | current |
| S28 | nginx http load balancing (https://nginx.org/en/docs/http/load_balancing.html) | Load balancing methods (round robin, least_conn, ip_hash); Weighted load balancing | current |
| S29 | MongoDB manual: Hashed Sharding; Ranged Sharding (https://www.mongodb.com/docs/manual/core/hashed-sharding/, .../ranged-sharding/) | Even Data Distribution; Monotonically Changing Shard Keys; Range Queries Targeting Multiple Shards | current |
| S30 | Citus documentation: Choosing Distribution Column; Cluster Management (https://docs.citusdata.com/en/stable/) | Multi-Tenant Apps, Best Practices; Table Co-Location; Tenant Isolation; Shard Rebalancing | stable (Citus 11+ for non-blocking moves) |
| S31 | Vitess documentation: Resharding (https://vitess.io/docs/user-guides/configuration-advanced/resharding/) | Start the Reshard; Validate Correctness (VDiff); Switch Traffic | Vitess 24.0 |
| S32 | Dean, Designs, Lessons and Advice from Building Large Distributed Systems (https://www.cs.princeton.edu/courses/archive/spr17/cos518/papers/jeff-dean-numbers.pdf) | Numbers Everyone Should Know (main memory 100 ns; round trip within datacenter 500,000 ns; disk seek 10 ms; California to Netherlands and back 150 ms) | slides, about 2009 |
| S33 | Google SRE book chapter 6, Monitoring Distributed Systems (https://sre.google/sre-book/monitoring-distributed-systems/) | The Four Golden Signals; Worrying About Your Tail | 2016 edition |
| S34 | PostgreSQL documentation, LIMIT and OFFSET (https://www.postgresql.org/docs/current/queries-limit.html) | cost of skipped rows; ORDER BY needed | current (18) |
| S35 | Google API Improvement Proposals AIP-158, Pagination (https://google.aip.dev/158) | Page tokens (opaque); page_size; next_page_token | current |
| S36 | ULID specification (https://github.com/ulid/spec) | 128-bit identifier; Structure (48-bit ms timestamp, 80 random bits); Monotonic Ordering | spec README |
| S37 | AWS whitepaper: Disaster recovery options in the cloud (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html) and AWS Well-Architected Reliability Pillar, Disaster Recovery (DR) objectives (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/disaster-recovery-dr-objectives.html) | Backup and restore; Pilot light; Warm standby; Multi-site active/active (write global, local, partitioned; asynchronous replication, near-zero RPO); failover caution; testing; RTO and RPO definitions | current |
| S38 | Google SRE Workbook chapter 12, Introducing Non-Abstract Large System Design (https://sre.google/workbook/non-abstract-design/) | Initial Requirements (SLOs and load); Design Process | current |
| S39 | Python `python -c` arithmetic, run 2026-12-07 | see items | Python on the author machine |

## Items

### primer:distributed-systems/consistency-models
- Claims checked: CAP definitions and the proof setting (atomic consistency, eventual response, partition tolerance as a property of the network) — Documented, S1 §2, §3.1 — corrected ("every non-failing node answers" was replaced by "every request receives a response", the 2012 wording). Choosing per operation — Documented, S1 §4 (operation partitioning) — confirmed. PACELC — Documented, S2 — confirmed. Linearizability, sequential and causal consistency, and serializability versus linearizability — Documented, S3 — confirmed. Eventual consistency and the four session guarantees — Documented, S5 (abstract) — confirmed. `R + W > N` and its limits (sloppy quorum, hinted handoff, last write wins on the largest physical timestamp) — Documented, S4 §4.5, §4.6, §6 — corrected (Dynamo calls it "quorum-like"; sloppy quorum and hinted handoff were named; the last-write-wins pitfall now says what the rule does).
- Judgement and guidance reviewed: which model suits which feature, the per-operation choice and the interview angle were read for balance; no change.
- Code: none.
- Changes: CAP availability definition; session guarantees per session; quorum wording; last-write-wins wording.
- Not verified: the full text of the session guarantee definitions (abstract only).
- Review record: reviewed, method docs, checks claims.

### primer:distributed-systems/consensus-coordination
- Claims checked: Raft leader per term, randomized election timeouts, commit on a majority; five servers tolerate two failures — Documented, S6 §5.1-5.3 — confirmed. Multi-Paxos agrees on a log rather than a single value — Documented, S6 §1 — corrected wording. Even-sized clusters add no tolerance (four nodes tolerate one failure, like three) — Documented, S9 failure tolerance table — confirmed. Minority partition cannot commit — Documented, S6 §5, S9 ("odd-sized cluster always keeps a majority") — confirmed. Fencing token and the stale holder — Documented, S7 §2.4 (sequencer), S8 — corrected (the token is a number that increases on each grant; a Raft term plays the role; Chubby calls it a sequencer). Pauses and clock jumps — Documented, S8 — confirmed. Lamport clocks one-directional, vector clocks detect concurrency — Documented, S11 (Clock Condition), S4 §4.4 — corrected (the converse does not hold was added). Phi accrual — Documented, S12 abstract — corrected ("tunes this" replaced by "graded suspicion level"). ZooKeeper and etcd for small data — Documented, S10 (about 1 MB znodes, "not a general database"), S9 (2 GB default quota), S7 §2.1 — corrected (the unsupported "heavy load makes the whole cluster slow to commit" was replaced by the documented limits). "The one place where exactly one can be enforced" — overclaim, reworded to "the usual way to enforce at most one".
- Judgement and guidance reviewed: interview angle and pitfalls read for balance; no change.
- Code: none.
- Changes as listed above.
- Not verified: phi accrual beyond the abstract-level description; the 2f + 1 formula is the standard majority argument and is stated from S6/S9 (five tolerates two, table), not from a quoted formula.
- Review record: reviewed, method docs, checks claims.

### primer:distributed-systems/transactions-messaging
- Claims checked: two-phase commit blocks (prepared participants keep locks; only commit or rollback prepared may follow) — Documented, S13 — confirmed. Sagas, compensation, no isolation, anomalies — Documented, S15 Saga, S16 — corrected ("eventual atomicity" became "eventual consistency"; compensations can fail and must be retryable). Orchestration versus choreography trade-offs — Documented, S15 tables — confirmed. Irreversible steps last — Documented, S15 Saga (pivot), Compensating Transaction (points of no return) — confirmed, pivot named. Outbox with polling or log tailing, at-least-once relay, duplicates — Documented, S16 — confirmed. Inbox: key stored in the same transaction as the effect — Documented, S15 Idempotent Consumer — confirmed; the two-step in-progress record for effects outside the transaction was added. At-least-once plus idempotent processing equals effectively-once; key retention — Documented, S15 Idempotent Consumer (Context, Manage the lifecycle of deduplication records) — corrected ("reordering happens" removed as a delivery claim; dedup does not restore order). Compensation is not deletion — Documented, S15 Compensating Transaction ("does not necessarily return the data to its state at the start") — confirmed.
- Judgement and guidance reviewed: pitfalls and interview angle read for balance; no change.
- Code: none.
- Changes: 2PC bullet; saga bullet; inbox bullet; exactly-once bullet; irreversible-step bullet.
- Not verified: the original saga paper (Garcia-Molina and Salem, 1987) could not be read; sagas rest on S15 and S16. The "sagas are preferred across services" statement follows S15 (2PC "often better suited to Saga") and is a design judgement.
- Review record: reviewed, method docs, checks claims.

### primer:distributed-systems/resilience
- Claims checked: deadlines propagate and a missing deadline lets calls wait indefinitely — Documented, S17 (Deadline propagation), S21 — confirmed. Randomized exponential backoff, cap, budget, do not retry permanent errors — Documented, S17 Retries, S18 Deciding to Retry — confirmed. Retries multiply across layers — Documented, S17 Retries — corrected (three tiers with three attempts each give 27; the SRE example is three retries, so four attempts, at three layers, giving 64; retry at one layer, the one directly above). Circuit breaker states, failure and slow-call thresholds, configurable probe calls in half-open — Documented, S19 — confirmed. Slow-call threshold default 100% — Documented, S19 — added to the pitfall. Bulkheads per dependency or tenant — Documented, S20 — confirmed. Bounded queues reject when full; load shedding with criticality; LIFO — Documented, S17 Queue Management and Load Shedding, S18 Criticality, S22 — confirmed; "reactive demand" removed (not checked) and client-side throttling added (S18). Unbounded queues — Documented, S17, S22 — corrected ("every queued request is already stale" replaced by "callers often give up on queued requests", S22 on abandoned requests). Retry only idempotent operations — Documented, S15 (retried steps must be idempotent) — confirmed as practice.
- Judgement and guidance reviewed: fail-open versus fail-closed is a stated business decision; pitfalls and interview angle read for balance.
- Code: none.
- Changes: retry bullet, 27-call bullet, breaker bullet, backpressure bullet, two pitfalls.
- Not verified: no single normative source for "retry only idempotent operations"; AWS Builders' Library timeouts and retries article could not be loaded.
- Review record: reviewed, method docs, checks claims.

### primer:distributed-systems/scaling-topology
- Claims checked: Kubernetes Service as a stable abstraction over changing pods, DNS names, EndpointSlices — Documented, S27 — confirmed. Layer 4 versus layer 7 balancing, path and header routing, TLS termination, round robin and least outstanding requests, flow hash — Documented, S26 — corrected ("retries" removed from the layer 7 list, not supported; "consistent hashing for affinity" replaced by hashing a client or key, as with `ip_hash` in S28 and the NLB flow hash). Weights, least connections — Documented, S28 — confirmed. Asynchronous replication loses recent writes in proportion to lag; synchronous waits a round trip and can stall — Documented, S14 §26.2.8, §26.2.8.4 — corrected. Reads from a replica after a write can be stale — Documented, S14 §26.2.9 — confirmed. Hash sharding spreads keys and turns range queries into broadcasts; range sharding keeps ranges but a monotonic key sends inserts to one shard — Documented, S29 — corrected. Consistent hashing limits data movement — Documented, S4 §4.2 — confirmed. Network partition framing — Documented, S1 §2 — confirmed. A key does not spread its own load — Documented, S29 (one key lands on one chunk) — confirmed.
- Judgement and guidance reviewed: sequence of scaling steps, sticky-session advice, "shard late" advice and interview angle read for balance; no change.
- Code: none.
- Changes: service discovery, load balancer, replication, sharding bullets.
- Not verified: multi-leader conflict handling is described only in general terms (S37 documents last writer wins for DynamoDB global tables); sticky session consequences are reasoning.
- Review record: reviewed, method docs, checks claims.

### primer:system-design/requirements-estimation
- Claims checked: 86,400 seconds per day — Executed, S39 (`python -c`, printed 86400) — confirmed. 100 million per day is about 1,157 per second — Executed, S39 — corrected (said "about 1,000"; now "about 1,200, or 1,000 with the rounded figure"). Downtime for 99.9, 99.99, 99.999% — Executed, S39: 8.76 h, 52.56 min, 5.26 min per 365-day year — confirmed and 99.999% added. Series availability, 0.999 cubed — Executed, S39: 0.997003 — confirmed, now says independent failures. Latency orders of magnitude — Documented, S32 — corrected (the SSD figure is not in the source and was removed; same-datacentre round trip 0.5 ms, disk seek 10 ms, 150 ms intercontinental added with the caveat that hardware has moved). Little's law — stated as the standard result for a stable system; the 1961 paper was not re-read. Percentiles over averages — Documented, S33 Worrying About Your Tail — confirmed.
- Judgement and guidance reviewed: estimation technique, peak factor of 2 to 10 and interview angle read for balance; the peak factor is an unsourced rule of thumb and is worded as "often".
- Code: `python -c` arithmetic only (S39).
- Changes: request rate; latency numbers; availability bullet; Little's law qualifier; percentile wording.
- Not verified: the "2 to 10 times" peak ratio; Little's law from the original paper.
- Review record: reviewed, method docs, checks claims.

### primer:system-design/data-api-modeling
- Claims checked: opaque page tokens — Documented, S35 — confirmed (cursor wording changed to "opaque cursor tokens"). Offset pagination cost and the need for a unique `ORDER BY` — Documented, S34 — corrected (the primer said only "slow at depth"; the skipped rows are still computed, and without a unique order pages are not defined). Time-ordered identifiers — Documented, S36 — corrected (snowflake-style IDs removed because not checked; ULID structure and the same-millisecond caveat added).
- Judgement and guidance reviewed: relational versus key-value choice, fan-out on write versus on read, additive API evolution, high- and low-level design and the interview angle are architectural judgement; read for balance, no change.
- Code: none.
- Changes: pagination, identifier bullets and one pitfall.
- Not verified: fan-out thresholds and API evolution rules are judgement and were not checked against documentation.
- Review record: reviewed, method docs, checks claims (limitation says most of it is judgement).

### primer:system-design/scaling-tradeoffs
- Claims checked: RPO and RTO — Documented, S37 (DR objectives) — corrected (definitions added, the primer gave informal glosses). Test failover — Documented, S37 (regularly assess and test) — confirmed. Four golden signals — Documented, S33 — corrected ("rate, errors, duration" is a different naming scheme and was replaced by the SRE book signals). Async replication data loss and the sync latency cost implied by the failover advice — Documented, S14 — confirmed.
- Judgement and guidance reviewed: order of scaling moves, security list, cost and operational complexity as requirements and interview angle read for balance; no change.
- Code: none.
- Changes: RPO and RTO bullet; observability bullet.
- Not verified: the scaling order and security checklist are judgement.
- Review record: reviewed, method docs, checks claims.

### primer:system-design/full-designs
- Claims checked: none technical; the item is interview structure, pacing and communication guidance.
- Judgement and guidance reviewed: structure of a 45-minute design, pitfalls, staff-level angle read for balance and consistency with the other three system design primers; no change.
- Code: none.
- Changes: none.
- Not verified: it is guidance, not verified fact.
- Review record: reviewed, method reasoning, checks explanation.

### distsys-resilience-008
- Claims checked: 429 may carry `Retry-After` and must not be cached — Documented, S23 RFC 6585 §4 — confirmed. 503 means temporary overload and may carry `Retry-After` — Documented, S23 RFC 9110 §15.6.4 — confirmed. Backlogs that cannot be cleared, prefer fresh work (LIFO by sidelining), drop stale work, queue age rather than depth — Documented, S22 — confirmed. Bounded queues, early rejection, LIFO, 503 at an in-flight limit — Documented, S17 — confirmed. Rejection is cheap but not free — Documented, S22 (Understanding the cost of dropping requests) — corrected (the explanation said a rejected request "costs almost nothing"; it now says far less than abandoned work, and not free, which the follow-up already assumed). Retries sustain a metastable failure after the trigger is gone — Documented, S24 §1, §2.1 — confirmed; recovery by reducing load or limiting retries, S24 §3. Adaptive concurrency limits from observed latency — Documented, S25 — confirmed (reference added). Health checks never shed — Documented, S22 — confirmed. Rate limiting per device and criticality-based shedding — Documented, S18 Criticality, S22 — confirmed. Kafka consumers scale only up to the partition count — corrected in the first follow-up (it said "more partitions consumed in parallel"); this is Kafka's documented consumer-group model and was already checked in batch 3.
- Judgement and guidance reviewed: rubric weights, the shed order, the Kafka-in-front option and the red flags read for balance; no change.
- Code: none.
- Changes: explanation point 2; follow-up key point and answer; references (RFC 6585, RFC 9110, SRE ch. 22, Netflix concurrency-limits added; locators added to SRE ch. 21 and the HotOS paper).
- Not verified: none left in the text.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims.

### distsys-scaling-006
- Claims checked: tenant id as distribution column, joins, foreign keys and transactions stay on one node, unique constraints must include the tenant, small shared tables become reference tables — Documented, S30 Multi-Tenant Apps and Table Co-Location — confirmed. Large tenants get dedicated shards or nodes — Documented, S30 Tenant Isolation — confirmed. Moving a shard online by logical replication with a brief write lock at the switch — Documented, S30 Shard Rebalancing; copy, validate, switch — S31 — confirmed. A hash spreads keys, not the load of one key — Documented, S29 — confirmed. Hash modulo shard count remaps most keys — arithmetic fact, consistent hashing exists to avoid it (S4 §4.2). Distributed PostgreSQL extension as an alternative — Documented, S30 — confirmed.
- Judgement and guidance reviewed: directory versus logical partitions, the second-level key, change data capture to a warehouse, timing advice and the follow-ups read for balance; no change.
- Code: none.
- Changes: references (locators added; Citus Cluster Management and Vitess Resharding added). The Citus page names `isolate_tenant_to_new_shard` for large tenants; the item's text does not name a product and was not changed.
- Not verified: none left in the text. The DDIA chapter references were not re-read.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims.

### sysdesign-estimation-008
- Claims checked: requirements stated as numbers and SLOs, estimated load, iterating from a simple design — Documented, S38 — confirmed. The illustrative figures (20 million members, 300 and 3,000 purchases per second, p99 300 ms, 99.95%) — Judgement: examples, labelled as such. "A relational database is probably enough" — corrected to say it depends on hardware and write pattern, and to confirm against the write pattern. "Points are a liability on the balance sheet" — corrected: an accounting treatment that depends on the company and its finance team, so now "can be an accounting liability"; the rubric item and the model answer were changed in line.
- Judgement and guidance reviewed: the question list, the consistency emphasis, the refund options and the interview technique follow-ups read for balance.
- Code: none.
- Changes: explanation, model answer, rubric text `money-like`, production implications, references (locator added).
- Not verified: it is mostly interview guidance. The DDIA chapter 1 reference (first edition) was not re-read.
- Review record: reviewed, method docs, checks explanation, rubric (limitation says guidance, not verified fact).

### sysdesign-scaling-008
- Claims checked: four DR strategies and how they differ (pilot light cannot take traffic until switched on and scaled; warm standby can take reduced traffic at once; active-active can bring recovery near zero but is the most complex and costly; data corruption still needs backups) — Documented, S37 — corrected (the item quoted "hours", "tens of minutes", "minutes" and "seconds"; the text of the whitepaper gives only the ordering, so the numbers were replaced by relative statements and a note to use measured values). Active-active write patterns (write global, local, partitioned) and last writer wins — Documented, S37 — confirmed. Asynchronous replication loses writes in proportion to lag; synchronous waits at least a round trip — Documented, S14 §26.2.8 — corrected ("tens of milliseconds" kept as "often"). Automatic failover can fire on false alarms; manual decision with automated steps is common — Documented, S37 (Pilot light, failover) — added. Control plane versus data plane during failover — Documented, S37 — confirmed. RTO and RPO definitions — Documented, S37 — confirmed. 360,000 orders — Executed, S39 (`180 * 2000 == 360000`, True) — corrected: it is the peak-rate upper bound. "Roughly double infrastructure" for active-active — unsupported figure, reworded to "a second full-capacity environment" (rubric `cost`).
- Judgement and guidance reviewed: the phased recommendation, quarterly drills, partition-by-home-region follow-up and stock quotas are judgement, read for balance; no change.
- Code: none (arithmetic only).
- Changes: explanation (options, data, failover, order count), model answer, rubric `cost`, references (locators; Well-Architected DR objectives, PostgreSQL synchronous replication added).
- Not verified: no quoted recovery times; "regional outages are rare" is a judgement.
- Review record: reviewed, method docs, checks explanation, rubric, references, claims.

## Unverified

- Saga original paper (Garcia-Molina and Salem 1987) and the 2002 Gilbert and Lynch proof could not be read as text; the claims rest on S1 (2012 paper), S15 and S16.
- Phi accrual: only the abstract-level description was read, through a search summary of the JAIST report (S12).
- Little's law: stated as the standard result; the 1961 paper was not re-read.
- Session guarantees: abstract-level definitions only (S5).
- The "2 to 10 times" peak-to-average ratio in `requirements-estimation` is an unsourced rule of thumb, worded as "often".
- DDIA chapter references on the open questions were not re-read. They are locators for further reading, not evidence for a specific claim.
- Fencing and process-pause scenarios rely partly on a non-primary blog article (S8); the sequencer mechanism itself is documented in S7.

## Coordinator check

- **Phi accrual (S12).** The agent had read the abstract only through a search summary, which is not a source. The coordinating reviewer therefore read it in the PDF of the JAIST report IS-RR-2004-010. The abstract says that accrual failure detectors output "a suspicion level on a continuous scale" instead of a boolean trust or suspect decision. The primer's wording matches, and its limitation now says so.
- **Unsourced statements.** The other items whose limitations name such statements (session guarantees from the abstract, Little's law as the standard result, the saga paper unreadable) were accepted as reviewed. Each of those statements is either stated as a rule of thumb or backed by another primary source in the record.
- **AWS Builders' Library URLs.** These now redirect to builder.aws.com. They are kept as they are, because the redirects resolve. Rewriting them is left for a link-maintenance pass.
