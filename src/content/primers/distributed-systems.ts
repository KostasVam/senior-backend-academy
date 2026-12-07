import { definePrimers } from '@/content/define'

export default definePrimers('distributed-systems', [
  {
    subtopic: 'consistency-models',
    summary:
      'A **consistency model** is a contract about what reads may return when data is replicated and operations overlap. The models form a ladder from strong (linearizability) to weak (eventual consistency), and each step down buys lower latency or higher availability at the price of anomalies the application must handle.\n\nThe skill interviewers look for is precision: saying which guarantee a system gives, which anomaly a user can see, and why the cheaper model is acceptable for this feature.',
    keyPoints: [
      '**CAP**: when a network partition occurs, a system must choose between consistency (linearizable reads and writes) and availability (every request receives a response). It is not "pick two of three": partitions are a property of the network, not a feature you can decline, so the choice only arises while one is happening.',
      '**PACELC** adds the normal case: if there is a Partition choose A or C, Else choose Latency or Consistency. It explains why even healthy replicated systems trade latency against consistency.',
      '**Linearizability**: each operation appears to take effect atomically at one instant between its start and end, in an order that respects real time. A read after a completed write must see it. It is the strongest single-object guarantee and needs coordination.',
      '**Sequential consistency** keeps one global order that respects each process\'s program order but not real time. **Causal consistency** only orders operations that are causally related and lets concurrent ones appear in different orders to different readers.',
      '**Eventual consistency** says only that replicas converge if writes stop. Session guarantees make it usable: read-your-writes, monotonic reads, monotonic writes and writes-follow-reads, each requested per session.',
      'Quorum settings with `R + W > N` make read and write sets overlap (Dynamo calls the result "quorum-like"), but this alone does not give linearizability: sloppy quorums with hinted handoff, concurrent writes and last-write-wins reconciliation can still return stale or lost data.',
      'Serializability (transactions) and linearizability (single-object recency) are different properties; a system can have one, both, or neither.',
    ],
    pitfalls: [
      'Describing CAP as "consistency, availability, partition tolerance: choose two", and labelling a database CP or AP as if it were one setting. Most systems let you choose per operation.',
      'Calling a read from a replica, or a read after a write to a different node, "consistent". Replica lag shows up as users who do not see their own change.',
      'Resolving conflicts with last-write-wins on wall-clock time. The version with the larger timestamp wins, so clock skew can silently discard the genuinely newer write.',
      'Assuming that because a database is "ACID" the whole distributed system is consistent. The guarantee ends at that database\'s boundary.',
    ],
    interviewAngle:
      'Interviewers give a feature (shopping cart, bank balance, social feed, inventory) and ask what consistency it needs. A strong answer names a model rather than saying "strong" or "eventual", states the anomaly that would be visible and its business cost, and chooses per operation: for example linearizable for the unique-username check and read-your-writes for the profile page. Staff-level answers cite the latency cost of coordination across regions.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['claims'], by: 'second-model', limitations: 'Definitions checked against Jepsen, Gilbert and Lynch, Abadi, Dynamo and the session guarantees abstract. Which model fits which feature is judgement, read for balance. Session guarantee definitions come from the abstract only.', fingerprint: '2741536b55bffb40' },
  },
  {
    subtopic: 'consensus-coordination',
    summary:
      '**Consensus** gets a group of nodes to agree on a value, or on an ordered log of values, even when some nodes crash and messages are delayed or lost. It underlies leader election, configuration stores, locks and replicated state machines, and it is the usual way to enforce "at most one" leader or lock holder across machines.\n\nIt cannot distinguish a slow node from a dead one, and it cannot rely on synchronized clocks. Most coordination bugs are a node acting on a belief (I am the leader, I hold the lock) that is no longer true.',
    keyPoints: [
      '**Raft** elects a leader per term with randomized election timeouts, the leader replicates log entries, and an entry is committed once it is stored on a majority of the servers. **Paxos** solves the same problem with a different structure, and Multi-Paxos is the variant that agrees on a log rather than a single value.',
      'A cluster of `2f + 1` nodes tolerates `f` failures, because any two majorities intersect. This is why clusters have an odd size and why a three-node cluster survives one failure and a five-node cluster survives two.',
      '**Split brain** is two nodes both acting as leader. Majority quorums prevent it for the consensus group itself: a minority partition cannot commit, so it stops making progress rather than diverging.',
      'Failure detection is by timeout and heartbeat, so it is only a suspicion. Adaptive detectors (such as phi accrual) report a graded suspicion level instead of a yes or no, but a paused process can still look dead and later resume believing it is alive.',
      'A leader or lock holder can be deposed without knowing it. The protection is a **fencing token**, a number that increases each time the lock or leadership is granted (a Raft term plays this role, and Chubby calls it a sequencer). The downstream resource checks it, so a stale holder\'s writes are rejected.',
      '**Lamport clocks** give a logical order consistent with causality: if one event happened before another its timestamp is smaller, but the converse does not hold. **Vector clocks** also detect concurrent updates. Wall clocks drift, jump under NTP corrections and differ between machines, so they cannot order events across nodes safely.',
      'Quorum reads and writes in leaderless stores are not consensus: they give overlap, not a single agreed order.',
    ],
    pitfalls: [
      'Implementing leader election with a timestamp comparison or a lease, and no fencing. After a long pause there are briefly two leaders, both writing.',
      'Running a consensus cluster with an even number of nodes. Four nodes tolerate no more failures than three, and a two-site split can leave neither side with a majority.',
      'Using wall-clock timestamps to order events or to expire locks between machines. Skew turns a rare race into a routine one.',
      'Putting high-volume data through a consensus store such as ZooKeeper or etcd. They are for small, critical coordination state: a ZooKeeper znode is limited to about 1 MB and its documentation says it is not a general database, and etcd keeps its data in memory with a default 2 GB storage quota.',
    ],
    interviewAngle:
      'Interviewers ask how you would elect a leader, build a distributed lock, or avoid split brain. A strong answer reaches for a consensus-backed service rather than inventing a protocol, explains majority quorums and why the group stalls in a minority partition, and brings up fencing tokens for the stale-holder case. It treats timeouts as suspicion, not proof, and refuses to order events by wall-clock time.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['claims'], by: 'second-model', limitations: 'Checked against the Raft paper, Chubby, etcd and ZooKeeper docs. Fencing and pause behaviour rests partly on a 2016 blog article (not primary). Phi accrual checked against the abstract of the original report (JAIST IS-RR-2004-010).', fingerprint: '1e60b4f85e1a895c' },
  },
  {
    subtopic: 'transactions-messaging',
    summary:
      'Once a business operation spans several services or a database and a broker, there is no single transaction to wrap it. The common problem is the **dual write**: updating a database and publishing a message are two operations, and one can succeed while the other fails.\n\nThe working toolkit is local transactions, reliable messaging with at-least-once delivery, and idempotent consumers. Together these give **exactly-once business effects** without needing exactly-once delivery.',
    keyPoints: [
      '**Two-phase commit** has a coordinator ask every participant to prepare, then commit or abort. It gives atomicity but is blocking: a participant that has prepared cannot decide alone and keeps its locks until it learns the outcome, so a coordinator failure at the wrong moment stalls it. It reduces availability, which is why sagas are preferred across services.',
      'A **saga** is a sequence of local transactions, each with a compensating action that semantically undoes it. It gives eventual consistency but no isolation, so other transactions can see intermediate states and compensations must cope with that. Compensations can themselves fail, so they need to be retryable.',
      '**Orchestration** puts the flow in a coordinator that commands each step, which is easier to follow and monitor. **Choreography** lets services react to each other\'s events, which couples them loosely but spreads the flow across code and makes it hard to see.',
      'The **transactional outbox**: write the business change and an outgoing event row in one local transaction, then a relay (polling or change data capture) publishes it. It removes the dual write, at the cost of at-least-once publishing and some delay.',
      'The **inbox** (or idempotent consumer) records processed message IDs, in the same transaction as the effect, so redelivered messages are ignored. When an effect cannot join the transaction (a call to a third-party API), record the key as in progress first and mark it completed afterwards.',
      'Most brokers deliver at-least-once, so duplicates happen. **Exactly-once effect** (also called effectively-once) equals at-least-once delivery plus idempotent processing, with a deduplication key that is stable across redeliveries and kept at least as long as the broker can redeliver. Deduplication does not restore order.',
      'Compensation is not always possible (an email cannot be unsent). Order the steps so that irreversible actions come after the steps that can still fail (the saga literature calls this boundary the pivot), and design pending states into the domain model.',
    ],
    pitfalls: [
      'Saving to the database and then publishing to the broker in the same method, trusting that "it almost never fails". A crash between them loses the event permanently or publishes one for a rolled-back change.',
      'Designing sagas without considering what other requests see in the middle, such as an order that is visible as confirmed before payment is captured.',
      'Deduplicating in memory or with a short-lived cache, so a redelivery after a restart or a long delay is processed twice.',
      'Compensating by deleting rows. A compensation is a new business action with its own record, not a rollback.',
      'Choosing choreography for a long flow with many branches, and then being unable to answer where an order is stuck.',
    ],
    interviewAngle:
      'A typical prompt is "place an order that reserves stock, charges a card and sends an email, across three services". A strong answer rules out a distributed transaction with reasons, draws a saga with explicit compensations and a state machine, uses the outbox for every event publish, and makes each consumer idempotent with a stored key. It says what is visible in intermediate states and how a stuck saga is detected and repaired.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['claims'], by: 'second-model', limitations: 'Checked against PostgreSQL PREPARE TRANSACTION, Azure saga, compensating-transaction and idempotent-consumer pages and the outbox pattern page (a pattern catalogue, not a specification). The original saga paper was not readable.', fingerprint: '46a1efdc669e960f' },
  },
  {
    subtopic: 'resilience',
    summary:
      'In a distributed system, partial failure is normal: a dependency is slow, returns errors or vanishes. Resilience patterns limit how far one failing component can spread, and the main danger is that well-meant mechanisms such as retries make an overloaded dependency worse.\n\nThe patterns work as a set: timeouts bound waiting, retries absorb transient errors, circuit breakers stop hopeless calls, bulkheads contain damage, and backpressure and load shedding protect the service itself.',
    keyPoints: [
      'Every remote call needs a **timeout**, and the budget should be a **deadline** propagated downstream, so work stops when the caller has already given up. A missing timeout turns a slow dependency into exhausted threads or connections.',
      'Retry only operations that are idempotent or protected by an idempotency key, and only on transient errors, not permanent ones or malformed requests. Use randomized **exponential backoff** (jitter) so clients do not retry in lockstep, and cap attempts or use a retry budget.',
      'Retries multiply across layers: the attempts at each layer multiply, so three tiers that each make three attempts can send 27 calls to the bottom for one request (the Google SRE book counts three retries, four attempts, at three layers as 64). Retry at one layer, usually the one directly above the overloaded service.',
      'A **circuit breaker** has closed, open and half-open states. It opens when the failure rate or the slow-call rate crosses a threshold, fails fast while open, and after a wait lets a configured number of probe calls through when half-open. It spares the dependency and the caller\'s own resources.',
      'A **bulkhead** isolates resources (thread or connection pools, queues, instances) per dependency or per tenant, so one slow dependency cannot use up the capacity of all the others.',
      '**Backpressure** pushes load information upstream (bounded queues that reject when full, blocking producers, client-side throttling). **Load shedding** rejects excess work early, rejecting lower-criticality requests first, so latency stays bounded for what is accepted.',
      '**Fail-open** versus **fail-closed** is a business decision per dependency: a feature-flag service can fail open, an authorization check usually must fail closed.',
    ],
    pitfalls: [
      'Retrying without jitter or a cap. When a dependency recovers, the synchronized retries take it down again (a retry storm).',
      'Setting the client timeout longer than the caller\'s own timeout. The caller has given up while the downstream work continues, so load is wasted.',
      'Unbounded queues between components. They hide overload as latency until memory runs out, and callers often give up on queued requests before they are served.',
      'A circuit breaker with one global instance for many endpoints, so a failure of one route trips calls to healthy ones, or thresholds that never open on slow calls (in Resilience4j the slow-call rate threshold defaults to 100%, so the breaker opens only if every call is slow).',
      'Having a fallback that is itself expensive or depends on the same failing system.',
    ],
    interviewAngle:
      'Interviewers describe a cascading failure (one slow service takes everything down) and ask for the fix and the earlier safeguards. A strong answer starts with timeouts and deadlines, adds retries with backoff, jitter and a budget on idempotent calls, then breakers and bulkheads, and ends with load shedding and a stated fail-open or fail-closed choice. It also sees that these mechanisms can amplify a failure and says how that is prevented.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['claims'], by: 'second-model', limitations: 'Checked against the Google SRE book, Resilience4j, Azure bulkhead, gRPC deadlines and AWS load-shedding pages. Retry-only-if-idempotent is supported by general practice and Azure, not a specific normative source.', fingerprint: '8047ee0f7761568a' },
  },
  {
    subtopic: 'scaling-topology',
    summary:
      'Scaling a service means choosing what to add (bigger machines or more of them) and what must then be shared, replicated or partitioned. Stateless services scale out behind a load balancer; state is the hard part, and it is handled by replication (copies for reads and availability) and **sharding** (splitting data for capacity and write throughput).\n\nEach move creates a new failure mode: replica lag, hot shards, cross-shard queries and network partitions between the pieces.',
    keyPoints: [
      '**Vertical scaling** is simple and has a ceiling and a single point of failure. **Horizontal scaling** needs stateless instances (session and files outside the process) or partitioned state, and adds coordination.',
      '**Service discovery** maps a service name to live instances: DNS, a registry with health checks, or the platform (a Kubernetes Service gives a stable name and virtual IP, backed by the set of ready pods). Client-side discovery puts the choice in the client, server-side puts it in a proxy.',
      'Load balancers work at layer 4 (connections or flows, as with AWS Network Load Balancer) or layer 7 (HTTP: routing by path, host or header, TLS termination, as with Application Load Balancer). Algorithms: round robin, least connections (or least outstanding requests), weights, and hashing of a client or key for affinity.',
      '**Replication** models: single-leader (simple, followers lag), multi-leader (write anywhere, conflict resolution needed) and leaderless (quorum reads and writes). Asynchronous replication risks losing recent writes on failover, in proportion to the lag at that moment; synchronous replication adds at least a replica round trip to every commit, and commits can stall if the synchronous replica is down.',
      '**Sharding** needs a shard key. Hash sharding spreads keys evenly but turns range queries into broadcasts to many shards; range sharding keeps neighbouring keys together for range queries but a monotonically increasing key sends all inserts to one shard. Consistent hashing limits the data moved when nodes join or leave, because only neighbouring ranges are affected.',
      'A bad shard key causes skew, for example a timestamp key under range sharding sends all writes to the newest shard, or one large tenant overloads one shard (hashing spreads keys, not the load of one huge key). Resharding, cross-shard joins and cross-shard transactions are the ongoing cost.',
      'A **network partition** splits nodes that are each still running. The design must say what each side does: refuse writes, accept and reconcile later, or serve possibly stale reads.',
    ],
    pitfalls: [
      'Sharding early, before replicas, caching and indexing are exhausted. It makes every query and every migration harder and is difficult to undo.',
      'Reading from a follower right after writing to the leader, and being surprised that the user does not see their change.',
      'Sticky sessions as a substitute for stateless design. Instance loss or a rolling deploy drops sessions and the load stays unbalanced.',
      'Choosing a shard key from the data model without looking at the access pattern, so most queries must touch every shard.',
      'Assuming the load balancer is highly available by itself. It is another component to make redundant.',
    ],
    interviewAngle:
      'Interviewers ask how you would take a system from one node to a thousand times the traffic. A strong answer scales in order: stateless tier, caching, read replicas, then sharding with a deliberate key, and at each step names the new problem (lag, hotspots, rebalancing, cross-shard queries). It states what happens during a partition and a failover, with the actual consistency and data-loss window, instead of declaring the design "highly available".',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['claims'], by: 'second-model', limitations: 'Checked against PostgreSQL, MongoDB, Dynamo, AWS ELB and Kubernetes docs. Multi-leader behaviour and the sticky-session advice are general practice, not checked against one source.', fingerprint: '471b7d7a31ed8bb3' },
  },
])
