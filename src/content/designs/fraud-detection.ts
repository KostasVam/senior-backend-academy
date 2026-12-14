import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-fraud-detection',
  title: 'Real-time payment fraud detection',
  summary:
    'Score every card transaction inside a 100 ms budget with rules and a model, keep velocity features fresh, and decide what the payment flow does when the scorer is slow, stale or down.',
  difficulty: 'advanced',
  tags: ['fraud-detection', 'feature-store', 'stream-processing', 'low-latency', 'fail-open', 'velocity-counters', 'auditability'],
  relatedModules: ['kafka', 'redis-caching', 'distributed-systems', 'financial', 'sre'],
  estimatedMinutes: 60,

  sections: {
    problem: {
      brief:
        'A card payment processor authorises transactions for online and in-store merchants. Fraud losses and chargebacks are rising, and the existing nightly batch job finds fraud a day after the money has gone.\n\nDesign a system that scores every transaction while it is being authorised. The authorisation service calls it synchronously and gives it about **100 ms**; the answer is approve, decline or challenge (step-up authentication). Fraud analysts review suspicious cases, and confirmed fraud and chargebacks, which arrive days or weeks later, must improve future decisions.',
      prompts: [],
      reference:
        'The hard parts are not the model. They are: deciding what really has to happen inside the 100 ms and what can happen afterwards, keeping behavioural features fresh enough to see an attack that is minutes old, deciding what the payment flow does when the scorer is slow or unavailable, and being able to explain any single decision months later.',
      rubric: [],
    },
    functional: {
      brief:
        'List the functional requirements you would confirm before designing. Separate what happens during authorisation from what happens after it.',
      prompts: [
        'What does the scoring call return, and to whom?',
        'What happens after the decision has been returned?',
        'How do rules, models and confirmed outcomes change the system over time?',
      ],
      reference:
        '- Score each authorisation request and return a decision: approve, decline or challenge, with a score and reason codes.\n- Combine **rules** (blocklists, hard limits, analyst-authored conditions) with a **model score**. Analysts can change rules in minutes, without a deployment.\n- Use behavioural features: velocity counters per card, device, merchant and IP address over sliding windows (for example count and amount in the last 1 minute, 1 hour and 24 hours), plus slower profile features (typical basket, usual countries).\n- Record every decision with its inputs, so it can be explained, audited and used for training.\n- After the decision: enrich the transaction, open a case for analysts when warranted, notify the cardholder.\n- Ingest confirmed outcomes (chargebacks, analyst verdicts, cardholder confirmations) as labels for rule tuning and model training.\n\nOut of scope unless asked: the authorisation and ledger flow itself, dispute handling, merchant onboarding checks.',
      rubric: [
        { id: 'decision-contract', text: 'Defines the decision outcomes, including a challenge option, with reason codes', weight: 2, level: 'must' },
        { id: 'rules-and-model', text: 'Covers both analyst-managed rules and a model, with rules changeable at runtime', weight: 2, level: 'must' },
        { id: 'sync-async-split', text: 'Separates work done during authorisation from post-decision work (cases, enrichment, notifications)', weight: 2, level: 'senior' },
        { id: 'feedback', text: 'Includes the label feedback loop from chargebacks and analyst verdicts', weight: 2, level: 'senior' },
        { id: 'scope', text: 'States what is out of scope (authorisation and ledger, disputes)', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief:
        'State the non-functional requirements with numbers. Say explicitly what the system does when it cannot answer in time.',
      prompts: [
        'What is the latency budget and where is it measured?',
        'Which is worse here: a wrong approval or a wrong decline?',
        'What availability does the scorer need relative to the payment flow?',
        'How fresh must behavioural features be?',
      ],
      reference:
        '- **Latency:** 100 ms at p99 measured by the caller, including network. Beyond that the caller stops waiting, so a late answer is worth nothing.\n- **Availability:** the payment flow must not become less available because of fraud scoring. A scorer outage must degrade into a defined fallback decision, never into a stuck authorisation.\n- **Fail behaviour is a business decision:** set per risk tier and agreed with the risk owners, not chosen by the engineer on call.\n- **Feature freshness:** short-window velocity counters must reflect transactions from seconds ago, because card-testing attacks run to completion in minutes. Profile features may be hours old.\n- **Accuracy:** both error types cost money. False negatives are fraud losses and chargeback fees; false positives are lost sales and annoyed cardholders, and are usually far more numerous. The operating point is a business choice.\n- **Auditability:** every decision is reproducible from its record: inputs, feature values, rule and model versions.\n- **Counter accuracy:** approximate is acceptable for features (see the consistency section).',
      rubric: [
        { id: 'latency', text: 'Gives a latency budget measured at the caller and treats a late answer as no answer', weight: 2, level: 'must' },
        { id: 'degrade', text: 'Requires a defined fallback so that scorer failure never blocks or stalls authorisation', weight: 3, level: 'must' },
        { id: 'freshness', text: 'Distinguishes the freshness needs of short-window counters from those of slow profile features', weight: 2, level: 'senior' },
        { id: 'both-errors', text: 'Weighs false positives against false negatives as a business trade-off', weight: 2, level: 'senior' },
        { id: 'audit', text: 'Requires each decision to be reproducible and explainable later', weight: 1, level: 'senior' },
      ],
    },
    workload: {
      brief:
        'Assume: 1,500 transactions per second on average and 5,000 at peak; about 60 million entities (cards, devices, merchants, IP addresses) with activity in the last 24 hours; roughly 0.1% of transactions are fraudulent; chargebacks arrive between a few days and three months after the transaction.',
      prompts: [
        'What does the read and write pattern of the feature store look like?',
        'How is traffic distributed over entities?',
        'What does the delay of the labels mean for the design?',
      ],
      reference:
        'Every transaction **reads** features for several entities before the decision and **updates** counters for the same entities afterwards, so the feature store sees a balanced, high-rate workload of tiny point operations by key. Traffic is skewed: a large merchant or payment facilitator appears in a sizeable fraction of all transactions and is a hot key, while most cards are seen a few times a day. Attacks are bursty and adversarial: a card-testing run produces thousands of small authorisations against one merchant within minutes.\n\nThe classes are extremely imbalanced (about one fraud per thousand transactions), and labels are late and incomplete: chargebacks take weeks, and a declined transaction never receives a label at all. The system therefore cannot measure itself in real time from outcomes. It needs proxy signals in the short term and a deliberate label pipeline in the long term.',
      rubric: [
        { id: 'read-write', text: 'Recognises that each transaction both reads and updates features, as small keyed operations', weight: 2, level: 'must' },
        { id: 'skew', text: 'Anticipates hot merchant keys and bursty, adversarial traffic', weight: 2, level: 'senior' },
        { id: 'labels', text: 'Draws consequences from late labels and from declined transactions having no label', weight: 2, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Size the synchronous path and the stores. Work through the steps below.',
      prompts: ['Which number constrains the design most, and which component does it point at?'],
      reference:
        'The binding constraint is time, not volume. After network, feature fetch, rules and a reserve, the model has about 50 ms, which rules out a network hop per feature or a query against a disk-based analytical store. Twenty thousand key reads per second and about 48 GB of state fit comfortably in a small in-memory cluster. The decision log, at roughly 260 GB a day, is the large dataset, and it belongs in cheap append-only storage, not on the serving path. Model serving is CPU-bound and the first tier to saturate, which is why it is sized for the peak with headroom.',
      rubric: [
        { id: 'budget', text: 'Allocated the latency budget across the steps and derived a deadline for the model call', weight: 2, level: 'must' },
        { id: 'sizing', text: 'Derived feature-store load from peak transactions × entities per transaction', weight: 2, level: 'must' },
        { id: 'conclusion', text: 'Drew design conclusions: in-memory features, decision log in cheap storage, model headroom', weight: 2, level: 'senior' },
      ],
    },
    api: {
      brief:
        'Define the scoring contract that the authorisation service calls, and the events the system emits. Think about what the caller needs in order to behave correctly when the answer is late or missing.',
      prompts: [
        'What is in the request and in the response?',
        'How does the caller handle a timeout?',
        'What is published for asynchronous consumers?',
      ],
      reference:
        '**Scoring call** (gRPC or HTTP, with the caller\'s deadline propagated):\n\n```\nPOST /v1/decisions\n{ "transactionId": "t-8f3a91", "cardToken": "tok_4c2e77",\n  "amount": {"value": "129.90", "currency": "EUR"},\n  "merchantId": "m-204", "mcc": "5732", "channel": "ecommerce",\n  "deviceId": "d-77b0", "ip": "203.0.113.7",\n  "timestamp": "2026-03-01T10:15:02.120Z" }\n\n-> { "decisionId": "dec-51d0c4", "decision": "CHALLENGE", "score": 0.83,\n     "reasonCodes": ["VELOCITY_CARD_1M", "NEW_DEVICE"],\n     "modelVersion": "gbm-2026-02-14", "rulesVersion": 412,\n     "degraded": false }\n```\n\n- `transactionId` makes the call **idempotent**: a retried request returns the stored decision and is not counted twice in the velocity features.\n- The card is identified by a token, never by the card number.\n- `degraded: true` tells the caller and the audit trail that a fallback path produced the answer.\n- The caller owns the timeout. If no answer arrives it applies the **agreed fallback for the risk tier** locally. That table is shared configuration, not a guess made at the time.\n\n**Events:** `TransactionScored` (the full decision record: inputs, feature values as read, rule hits, score, versions) and later `OutcomeReported` (chargeback, analyst verdict). Both are keyed by card token so that the events of one card stay in order.',
      rubric: [
        { id: 'contract', text: 'Request carries the identifiers needed for feature lookup; response carries decision, score and reasons', weight: 2, level: 'must' },
        { id: 'idempotent', text: 'Makes the scoring call idempotent on the transaction id so that retries do not double count', weight: 2, level: 'senior' },
        { id: 'timeout-owner', text: 'Gives the caller a timeout with a predefined fallback instead of an open-ended wait', weight: 2, level: 'senior' },
        { id: 'versions', text: 'Returns or records the model and rules versions and a degraded flag', weight: 1, level: 'senior' },
      ],
    },
    dataModel: {
      brief:
        'Decide what is stored where: online features, the decision record, cases and labels. Choose how sliding-window counters are represented.',
      prompts: [
        'How do you represent "transactions by this card in the last hour" so that it can be read in about a millisecond?',
        'What exactly does the decision record contain?',
        'Where do cases and labels live?',
      ],
      reference:
        '**Online features** (key-value, in memory), one key per entity and feature group, for example `card:{token}:velocity`.\n\n- Sliding windows as **bucketed counters**: a hash whose fields are time buckets (10-second buckets for the 1-minute window, 1-minute buckets for the hour, 15-minute buckets for the day), each holding a count and an amount. A read sums the buckets in range and old buckets expire. Memory per key is bounded whatever the transaction rate.\n- Alternatives: a **sorted set of events** per key gives exact windows but grows with the rate, which an attacker controls. A **single decayed counter** is the smallest but cannot answer "in the last 60 seconds" exactly. Distinct counts (merchants per card) use a small set or a HyperLogLog.\n- Slow **profile features** (average ticket, usual countries, account age) are computed in batch and loaded daily under separate keys.\n\n**Decision record** (append-only): transaction fields, every feature value as read, feature freshness timestamps, rule hits, score, thresholds, model and rules versions, decision, fallback flag, latency. It is both the audit trail and the training set, which is why features are logged as they were read instead of being recomputed later.\n\n**Cases and labels** (relational): case, linked transactions, analyst actions and verdict; labels keyed by transaction id with their source and time of arrival.',
      rubric: [
        { id: 'windows', text: 'Represents sliding windows with bounded memory per key (bucketed counters or equivalent)', weight: 2, level: 'must' },
        { id: 'alternatives', text: 'Compares at least one alternative window representation with its accuracy and memory cost', weight: 2, level: 'senior' },
        { id: 'decision-record', text: 'Stores, per decision, the feature values as read plus rule and model versions', weight: 3, level: 'must' },
        { id: 'separate-stores', text: 'Separates serving state from the append-only record and from relational case data', weight: 1, level: 'senior' },
        { id: 'skew', text: 'Explains that logging features at decision time avoids training-serving skew', weight: 2, level: 'staff' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: the synchronous scoring path, how features are computed and served, what consumes decisions afterwards, and how confirmed outcomes come back.',
      prompts: [
        'Which components are on the synchronous path, and why only those?',
        'How do feature updates reach the store?',
        'How does a chargeback influence a future decision?',
      ],
      reference:
        'The synchronous path is deliberately short. The **decision service** receives the request, reads all features in one pipelined round trip from the **online feature store**, evaluates rules, calls **model serving** with a hard deadline, combines the results and answers. Nothing else is on that path: no relational database, no case system, no third-party enrichment.\n\nThe decision service publishes the transaction and its decision record to a **log**. A **stream processor** consumes it and updates the windowed counters, so a transaction influences the features of the next one within about a second. Other consumers work at their own pace: enrichment and **case management**, a sink that writes decision records to cheap storage, cardholder notifications.\n\n**Outcomes** (chargebacks, analyst verdicts) enter the same log as labels. A batch pipeline joins them with the decision records, recomputes profile features, retrains and evaluates models, and publishes new versions, which go live through shadow and canary stages.\n\nOne consequence should be said aloud: with asynchronous counter updates there is a short interval in which a burst of transactions does not yet see itself. Whether that is acceptable, or whether the few most critical counters are also updated on the request path, is a trade-off between latency and freshness (see the variants).',
      rubric: [
        { id: 'short-path', text: 'Keeps the synchronous path to feature read, rules and model, with everything else asynchronous', weight: 3, level: 'must' },
        { id: 'feature-updates', text: 'Explains how feature updates reach the store and what freshness results', weight: 2, level: 'must' },
        { id: 'async-consumers', text: 'Runs case management, audit storage and notifications as independent consumers', weight: 2, level: 'senior' },
        { id: 'feedback-loop', text: 'Closes the loop from confirmed outcomes to rules and model versions', weight: 2, level: 'senior' },
        { id: 'freshness-gap', text: 'Names the interval in which a burst does not see itself and a way to narrow it', weight: 2, level: 'staff' },
      ],
    },
    technology: {
      brief:
        'Choose concrete technologies for the feature store, the log, stream processing, model serving and the decision record. Justify each against an alternative.',
      prompts: ['Why this feature store?', 'Is the model served in-process or as a separate service?', 'Where do decision records go?'],
      reference:
        '- **Redis Cluster** (or another in-memory key-value store) for online features: sub-millisecond point reads, pipelining to fetch several entities in one round trip, TTLs. A feature-store product can sit on top; what matters is the online store underneath. A wide-column store such as Cassandra or ScyllaDB is the alternative when the feature set outgrows memory and a few milliseconds per read are affordable.\n- **Kafka** as the log: durable and replayable (counters can be rebuilt after a store loss), partitioned by card token for per-card order.\n- **Flink or Kafka Streams** for windowed aggregation by event time. Their exactly-once guarantees cover internal state and Kafka output. A Redis sink is outside that guarantee, so writes to it are made idempotent or the small error is accepted.\n- **Model:** gradient-boosted trees are the usual starting point for tabular fraud data: inference takes a few milliseconds on CPU and per-decision attributions are available. Serving the model **as a separate service** allows independent deployment, shadowing and canaries. **In-process** inference saves a hop and a failure mode, at the price of coupling model releases to service releases.\n- **Rules:** an expression evaluator or rules engine with versioned rule sets held in memory.\n- **Decision records:** object storage in a columnar format, queried through a warehouse. **PostgreSQL** for cases.',
      rubric: [
        { id: 'justify', text: 'Justifies the feature store by latency and access pattern, not by familiarity', weight: 2, level: 'must' },
        { id: 'replay', text: 'Chooses a log that can be replayed to rebuild derived state', weight: 2, level: 'senior' },
        { id: 'model-serving', text: 'Weighs in-process inference against a separate model service', weight: 2, level: 'senior' },
        { id: 'eos-limits', text: 'Knows that stream-processor exactly-once does not extend to an external key-value sink', weight: 2, level: 'staff' },
      ],
    },
    scaling: {
      brief: 'Explain how each tier scales and what saturates first.',
      prompts: [
        'What is the first bottleneck at peak?',
        'How do you deal with one merchant that appears in a tenth of all transactions?',
        'How do you add a feature without slowing the hot path?',
      ],
      reference:
        '- **Decision service:** stateless, scales horizontally.\n- **Model serving:** CPU-bound and the first tier to saturate. Size it for the peak at about 60% utilisation, autoscale on concurrency or latency instead of CPU alone, and shed load by tier before queues build: a queued inference that will miss its deadline is wasted work.\n- **Feature store:** sharded by entity key. All features for a request are fetched in one logical step; in a cluster the keys live on different shards, so the client fans out in parallel.\n- **Hot keys:** a very large merchant concentrates reads and counter updates on one shard. Pre-aggregate its updates in the stream processor (one write per bucket interval instead of one per transaction), cache its slow-moving features in the decision service for a second or two, and avoid exact per-event structures for such keys.\n- **Log and stream processing:** partition by card token. Consumers scale up to the partition count, so choose it with headroom from the start.\n- **Feature growth:** a new feature adds bytes to a read, not a round trip, as long as features are grouped per entity. A feature that needs a new entity lookup or a remote call has to earn its place in the latency budget.',
      rubric: [
        { id: 'bottleneck', text: 'Identifies model serving as the first tier to saturate and sizes it with headroom', weight: 2, level: 'must' },
        { id: 'hot-key', text: 'Addresses hot merchant keys (pre-aggregation, short local caching, bounded structures)', weight: 2, level: 'senior' },
        { id: 'shed', text: 'Sheds or degrades by tier instead of queueing work past its deadline', weight: 2, level: 'senior' },
        { id: 'partitions', text: 'Partitions the log by card and plans the partition count ahead', weight: 1, level: 'senior' },
        { id: 'budget-discipline', text: 'Treats every new lookup on the hot path as a cost against the latency budget', weight: 1, level: 'staff' },
      ],
    },
    consistency: {
      brief:
        'State the consistency choices: how exact the counters must be, what the decision path does with stale or missing features, and what happens when no decision is available at all.',
      prompts: [
        'Exactly-once counters, or a tolerable approximation?',
        'The scorer is unavailable: approve or decline?',
        'What must not be lost, if anything?',
      ],
      reference:
        '**Counters are approximate by design.** They are inputs to a statistical model and to thresholds such as "more than 5 in a minute", so a rare double count after a consumer restart, or a missing update during a failover, changes few decisions. Making them exact would need an idempotent or transactional sink and would cost latency and availability. Cheap protection is still worthwhile: scoring calls deduplicated by `transactionId`, and updates keyed by transaction id where the structure allows it. Anything that must be exact, such as a hard spending limit or a regulatory cap, is not a fraud feature. It belongs in the authorisation or ledger system, with transactional guarantees.\n\n**Fail-open versus fail-closed is decided per risk tier, by the business:**\n\n- Low-risk tier (small card-present amounts, trusted merchants, known device): **approve** on fallback. A decline costs more than the expected fraud.\n- Medium tier: fall back to **rules only**, on the fields of the request, with conservative thresholds.\n- High-risk tier (large e-commerce amounts, new device, risky merchant category): **challenge**, or decline where no challenge is possible.\n\nThe table is owned by risk management, versioned, and applied identically by the decision service (when the model or the features fail) and by the caller (when the decision service does not answer).\n\n**Stale or missing features are a state of their own.** A missing counter is not zero: zero means "no recent activity", the most innocent value there is. The feature vector carries freshness and missing indicators, and the rules and the model are built to use them.\n\n**Durability** matters for the decision record: it is produced to the log with acknowledgement from all in-sync replicas before or while the answer is returned, and a daily reconciliation against the authorisation system finds any gap.',
      rubric: [
        { id: 'approximate', text: 'States that feature counters are approximate and justifies why that is acceptable', weight: 2, level: 'must' },
        { id: 'tiered-fail', text: 'Chooses fail-open or fail-closed per risk tier instead of one global mode', weight: 3, level: 'must' },
        { id: 'business-owned', text: 'Makes the fallback table a versioned business decision shared by caller and scorer', weight: 2, level: 'senior' },
        { id: 'missing-not-zero', text: 'Treats missing or stale features as an explicit state, not as zero', weight: 2, level: 'senior' },
        { id: 'exact-elsewhere', text: 'Places hard limits that must be exact in a transactional system, not in fraud features', weight: 2, level: 'staff' },
      ],
    },
    failure: {
      brief:
        'Walk through the failure modes of each dependency on the synchronous path and of the asynchronous pipeline, and say what the system does in each.',
      prompts: [
        'The model service is slow, not down: what happens?',
        'The feature store is unreachable: what does the decision use?',
        'The stream processor falls behind: what is wrong with the decisions, and who notices?',
      ],
      reference:
        '- **Model serving slow:** the dangerous case. A deadline derived from the budget (about 50 ms), a concurrency limit per dependency and a circuit breaker; then rules-only decisions according to the tier table, flagged as degraded and re-scored asynchronously afterwards.\n- **Model serving down:** the same fallback, reached immediately through the breaker.\n- **Feature store unreachable:** a short timeout, then a decision on request fields and rules with features marked missing. After data loss, counters are rebuilt by replaying the log for the longest window.\n- **Stream processor lagging:** decisions keep flowing, but short-window counters are stale and velocity attacks pass unnoticed. Nothing reports an error, which is why freshness has to be measured and fed into the decision.\n- **Log unavailable for publishing:** the tier table treats this as a degraded state; records are buffered locally within a bound and the gap is reconciled afterwards.\n- **Bad model or rule release:** shadow evaluation, canary by traffic percentage, automatic rollback when the approval rate or the score distribution shifts.\n- **Retries from the caller:** idempotent by `transactionId`. No retry inside the 100 ms unless it can still finish within it.\n- **Decision service down:** the caller applies the same tier table locally.',
      rubric: [
        { id: 'slow-model', text: 'Bounds the model call with a deadline, a concurrency limit and a breaker, then falls back', weight: 3, level: 'must' },
        { id: 'silent-stale', text: 'Recognises that stream lag fails silently and requires measured freshness', weight: 2, level: 'senior' },
        { id: 'rebuild', text: 'Rebuilds counters from the log after loss of the feature store', weight: 2, level: 'senior' },
        { id: 'safe-release', text: 'Releases models and rules through shadow and canary stages with rollback criteria', weight: 2, level: 'senior' },
        { id: 'caller-fallback', text: 'Covers the case in which the decision service itself does not answer', weight: 1, level: 'staff' },
      ],
    },
    security: {
      brief: 'Consider the sensitive data this system holds, and how the system itself can be attacked or gamed.',
      prompts: [
        'Which data here is regulated, and where must it not appear?',
        'How could a fraudster learn or manipulate the decision logic?',
        'Who may change rules and models?',
      ],
      reference:
        '- **Card data:** the system works with tokens, never card numbers, so that feature keys, events and decision records stay out of the most demanding card-data scope. Where a stable identifier must be derived from a card number, use a keyed hash (HMAC): card numbers have too little entropy for a plain hash to hide them.\n- **Personal data:** device identifiers, IP addresses and behavioural profiles are personal data. Apply retention limits and access controls; an analyst sees what a case needs, not everything.\n- **Probing:** fraudsters test cards and thresholds. Return coarse outcomes to the outside world, never scores or reason codes to the merchant or cardholder side, and count declined attempts in the velocity features so that probing raises the score.\n- **Rule and model changes are privileged:** four-eyes approval, versioning and an audit log. A rule that whitelists a merchant is a way to commit fraud from the inside.\n- **Label poisoning:** labels drive training. Validate their sources and watch for unusual volumes of "confirmed legitimate" outcomes.\n- **Automated decisions:** in several jurisdictions a person affected by an automated decline can ask for an explanation and a human review, which the decision record and the case process must support.\n- Encryption and authentication between all components; the scoring endpoint is internal only.',
      rubric: [
        { id: 'tokens', text: 'Keeps card numbers out of keys, events and records (tokens or keyed hashes)', weight: 2, level: 'must' },
        { id: 'no-leak', text: 'Does not expose scores or reasons externally and counts declined attempts', weight: 2, level: 'senior' },
        { id: 'change-control', text: 'Treats rule and model changes as privileged, reviewed and audited', weight: 2, level: 'senior' },
        { id: 'pii', text: 'Applies retention and access control to behavioural and device data', weight: 1, level: 'senior' },
        { id: 'poisoning', text: 'Considers manipulation of the label feedback loop', weight: 1, level: 'staff' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on. Remember that true outcomes arrive weeks late.',
      prompts: [
        'Which signals show within minutes that decisions have become worse?',
        'Which signals show that the system is deciding without its full inputs?',
        'How do you know whether the model is still good?',
      ],
      reference:
        '- **Latency and deadline misses** of the scoring call as seen by the caller, and per dependency (feature read, model call).\n- **Fallback rate** by tier and cause: the share of decisions made without the model or without features. It is an alert, because protection is reduced while it is above zero.\n- **Feature freshness:** age of the newest counter update per partition, and consumer lag expressed in seconds, not only in messages.\n- **Decision mix:** approve, challenge and decline rates overall and per merchant segment. A sudden shift is the fastest proxy for a bad release, a broken feature or an attack, long before labels arrive.\n- **Score and feature distributions** compared with the training baseline (drift), and the share of missing values per feature.\n- **Delayed quality metrics:** precision and recall at the operating threshold, fraud loss in basis points and the false-positive ratio, computed as labels mature and broken down by model version.\n- **Case queue:** backlog and age, and analyst verdicts per rule. A rule whose alerts are almost all false positives should be retired.\n- **Business guardrail:** the authorisation approval rate, shared with the payments team.',
      rubric: [
        { id: 'fallback-rate', text: 'Tracks and alerts on the share of degraded decisions, by cause', weight: 2, level: 'must' },
        { id: 'freshness', text: 'Measures feature freshness and lag in time units', weight: 2, level: 'must' },
        { id: 'proxies', text: 'Uses decision mix and distribution shifts as fast proxies while labels are pending', weight: 2, level: 'senior' },
        { id: 'delayed', text: 'Computes precision, recall and loss as labels mature, per model version', weight: 2, level: 'senior' },
        { id: 'per-rule', text: 'Measures the usefulness of individual rules from analyst verdicts', weight: 1, level: 'staff' },
      ],
    },
    cost: {
      brief:
        'Discuss the cost and operational trade-offs of your design against a simpler and a more elaborate alternative.',
      prompts: [
        'What are the expensive parts to build and to run?',
        'What would you build first with a small team?',
        'When is buying better than building?',
      ],
      reference:
        'The expensive parts are not the servers. They are the streaming feature pipeline (hard to test, hard to keep consistent with training), model operations, and the analysts who work the cases: every extra point of false-positive rate is paid for in analyst hours and lost sales.\n\nA sensible first version is **rules plus a handful of velocity counters updated on the request path**, with every decision logged. It needs no stream processor and no model serving, catches the crude attacks, and produces the labelled data a model will need. The streaming pipeline and the model are added when the data shows what they would catch.\n\nA **vendor fraud service** is often the better choice for a small processor, because it brings cross-merchant data that no single company has. Its costs are a per-transaction fee, an external call inside the latency budget, less control over explanations, and the same fallback question, since a third party can be slow too.\n\nIn infrastructure terms, model serving headroom and the in-memory feature store dominate. The decision log is large but cheap in object storage with lifecycle rules.',
      rubric: [
        { id: 'simpler', text: 'Names a simpler first version and when it is sufficient', weight: 2, level: 'must' },
        { id: 'human-cost', text: 'Accounts for analyst time and the cost of false positives, not only infrastructure', weight: 2, level: 'senior' },
        { id: 'buy', text: 'Weighs a vendor service, including its latency and fallback implications', weight: 2, level: 'senior' },
        { id: 'incremental', text: 'Sequences the build so that each stage produces the data the next one needs', weight: 1, level: 'staff' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Transaction rate', value: '1,500/second on average, 5,000/second at peak' },
      { label: 'Decision budget at the caller (p99)', value: '100 ms' },
      { label: 'Network and serialisation between caller and decision service', value: '10 ms' },
      { label: 'Feature fetch, one pipelined read', value: '15 ms' },
      { label: 'Rule evaluation', value: '5 ms' },
      { label: 'Reserve for pauses and jitter', value: '20 ms' },
      { label: 'Entities looked up per transaction', value: '4 (card, device, merchant, IP address)' },
      { label: 'Entities with live feature state', value: '60,000,000 at 800 bytes each' },
      { label: 'Decision record size', value: '2,000 bytes' },
      { label: 'Model-serving capacity per instance', value: '400 inferences/second within the latency target' },
      { label: 'Target utilisation of model serving at peak', value: '60%' },
    ],
    steps: [
      {
        id: 'model-budget',
        prompt: 'How many milliseconds remain for the model call, which becomes its deadline?',
        unit: 'ms',
        expected: 50,
        fullWithinPct: 5,
        partialWithinFactor: 1.5,
        worked:
          '100 − 10 (network) − 15 (features) − 5 (rules) − 20 (reserve) = **50 ms**. Summing p99 values is pessimistic, since the slowest cases rarely coincide, but it is a safe way to hand out a budget. The model call gets a hard deadline of this size, not an open-ended wait.',
      },
      {
        id: 'feature-reads',
        prompt: 'How many feature keys are read per second at peak?',
        unit: 'key reads/second',
        expected: 20000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '5,000 transactions/second × 4 entities = **20,000 key reads/second**, sent as 5,000 pipelined requests. A similar number of counter updates follows from the stream processor.',
      },
      {
        id: 'feature-memory',
        prompt: 'How much memory does the live feature state need, before replication?',
        unit: 'GB',
        expected: 48,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '60,000,000 entities × 800 bytes = 48,000,000,000 bytes = **48 GB**. With one replica per shard, about 96 GB of memory in total: a small cluster.',
      },
      {
        id: 'decision-log',
        prompt: 'How much decision-record data is written per day?',
        unit: 'GB/day',
        expected: 259.2,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '1,500 transactions/second × 86,400 seconds = 129,600,000 decisions/day. × 2,000 bytes = 259,200,000,000 bytes ≈ **259 GB/day**, about 95 TB a year before compression. Use the average rate for volume and the peak rate for throughput.',
      },
      {
        id: 'model-instances',
        prompt: 'How many model-serving instances are needed at peak at the target utilisation?',
        unit: 'instances',
        expected: 21,
        fullWithinPct: 5,
        partialWithinFactor: 1.7,
        worked:
          'Usable capacity per instance: 400 × 0.6 = 240 inferences/second. 5,000 ÷ 240 = 20.8, rounded up to **21 instances**. At 100% utilisation 13 would do, but any burst or lost instance would then push inference past its deadline.',
      },
    ],
  },

  variants: [
    {
      id: 'sync-scoring-streaming-features',
      title: 'Synchronous decision service with streaming features',
      graph: {
        nodes: [
          { id: 'caller', kind: 'client', label: 'Payment authorisation service (caller)', pos: [0, 160] },
          { id: 'decision', kind: 'service', label: 'Fraud decision service (rules, orchestration)', instances: 12, pos: [220, 160] },
          { id: 'model', kind: 'service', label: 'Model serving', instances: 21, pos: [440, 40] },
          { id: 'features', kind: 'redis', label: 'Online feature store (Redis Cluster)', instances: 6, pos: [440, 160] },
          { id: 'features-replica', kind: 'replica', label: 'Feature store replicas', pos: [660, 40] },
          { id: 'log', kind: 'kafka', label: 'Transaction, decision and outcome events', pos: [440, 280] },
          { id: 'stream', kind: 'worker', label: 'Stream processor (windowed counters)', instances: 6, pos: [660, 160] },
          { id: 'case-workers', kind: 'worker', label: 'Enrichment and case workers', instances: 4, pos: [660, 280] },
          { id: 'pipeline', kind: 'worker', label: 'Decision-log sink, batch features, training', pos: [660, 400] },
          { id: 'case-db', kind: 'sql-db', label: 'Case management DB (PostgreSQL)', pos: [880, 280] },
          { id: 'lake', kind: 'object-storage', label: 'Decision records and training data', pos: [880, 400] },
          { id: 'outcomes', kind: 'external', label: 'Chargeback and dispute feed', pos: [220, 400] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [0, 400] },
        ],
        edges: [
          { id: 'e1', from: 'caller', to: 'decision', kind: 'sync', label: 'score, 100 ms deadline' },
          { id: 'e2', from: 'decision', to: 'features', kind: 'cache', label: 'read features, 1 pipelined round trip' },
          { id: 'e3', from: 'decision', to: 'model', kind: 'sync', label: 'predict, 50 ms deadline' },
          { id: 'e4', from: 'decision', to: 'log', kind: 'async-publish', label: 'TransactionScored' },
          { id: 'e5', from: 'log', to: 'stream', kind: 'consume' },
          { id: 'e6', from: 'stream', to: 'features', kind: 'cache', label: 'update window counters' },
          { id: 'e7', from: 'features', to: 'features-replica', kind: 'replication', label: 'async' },
          { id: 'e8', from: 'log', to: 'case-workers', kind: 'consume' },
          { id: 'e9', from: 'case-workers', to: 'case-db', kind: 'sync' },
          { id: 'e10', from: 'log', to: 'pipeline', kind: 'consume' },
          { id: 'e11', from: 'pipeline', to: 'lake', kind: 'sync', label: 'decision records' },
          { id: 'e12', from: 'pipeline', to: 'features', kind: 'cache', label: 'profile features, daily' },
          { id: 'e13', from: 'outcomes', to: 'log', kind: 'async-publish', label: 'labels' },
          { id: 'e14', from: 'mon', to: 'decision', kind: 'observes' },
          { id: 'e15', from: 'mon', to: 'model', kind: 'observes' },
          { id: 'e16', from: 'mon', to: 'stream', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The decision must be made before the money moves, the feature set is rich enough to need a stream processor (several entities, several windows, distinct counts), and models are released often enough to want their own deployment and canary path.',
      tradeoffs:
        'Counters are updated after the decision, so features trail reality by about a second in normal operation and by much more when the stream processor lags; a burst does not see itself immediately. There are four moving parts to keep healthy on or near the hot path (decision service, feature store, model serving, stream processor), and training must be kept consistent with the streaming feature code.',
    },
    {
      id: 'write-through-embedded-model',
      title: 'Write-through counters and in-process model',
      graph: {
        nodes: [
          { id: 'caller', kind: 'client', label: 'Payment authorisation service (caller)', pos: [0, 160] },
          { id: 'decision', kind: 'service', label: 'Decision service (rules + embedded model)', instances: 16, pos: [220, 160] },
          { id: 'features', kind: 'redis', label: 'Feature store (counters updated in-line)', instances: 6, pos: [440, 40] },
          { id: 'log', kind: 'kafka', label: 'Decision and outcome events', pos: [440, 280] },
          { id: 'workers', kind: 'worker', label: 'Case, audit sink and training workers', instances: 4, pos: [660, 280] },
          { id: 'case-db', kind: 'sql-db', label: 'Case management DB', pos: [880, 160] },
          { id: 'lake', kind: 'object-storage', label: 'Decision records', pos: [880, 400] },
          { id: 'outcomes', kind: 'external', label: 'Chargeback and dispute feed', pos: [220, 400] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [0, 400] },
        ],
        edges: [
          { id: 'e1', from: 'caller', to: 'decision', kind: 'sync', label: 'score, 100 ms deadline' },
          { id: 'e2', from: 'decision', to: 'features', kind: 'cache', label: 'one script: update counters, return features' },
          { id: 'e3', from: 'decision', to: 'log', kind: 'async-publish' },
          { id: 'e4', from: 'log', to: 'workers', kind: 'consume' },
          { id: 'e5', from: 'workers', to: 'case-db', kind: 'sync' },
          { id: 'e6', from: 'workers', to: 'lake', kind: 'sync' },
          { id: 'e7', from: 'workers', to: 'features', kind: 'cache', label: 'profile features, daily' },
          { id: 'e8', from: 'outcomes', to: 'log', kind: 'async-publish', label: 'labels' },
          { id: 'e9', from: 'mon', to: 'decision', kind: 'observes' },
          { id: 'e10', from: 'mon', to: 'features', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Short-window velocity is the main signal and must include the transaction being scored; the feature set is small enough to compute from a handful of counters; the team does not yet run a stream processor or a model-serving platform.',
      tradeoffs:
        'Features are perfectly fresh and there is one hop fewer, so the latency budget is easier to meet. In exchange the request path now writes to the store, so a store outage stops counting as well as reading; counters and the event log are updated separately and can disagree after a crash; features such as distinct counts across several entities are awkward to maintain in-line; and a model release is a service release. Rebuilding counters after data loss still means replaying the log through equivalent logic.',
    },
    {
      id: 'post-authorisation-scoring',
      title: 'Rules in-line, model scoring after authorisation',
      graph: {
        nodes: [
          { id: 'caller', kind: 'client', label: 'Payment authorisation service (caller)', pos: [0, 160] },
          { id: 'rules', kind: 'service', label: 'In-line rules service (blocklists, hard limits)', instances: 8, pos: [220, 160] },
          { id: 'blocklist', kind: 'redis', label: 'Blocklists and simple counters', instances: 3, pos: [440, 40] },
          { id: 'log', kind: 'kafka', label: 'Transaction events and fraud alerts', pos: [440, 280] },
          { id: 'scorer', kind: 'worker', label: 'Stream scorer (features + model)', instances: 8, pos: [660, 160] },
          { id: 'actions', kind: 'worker', label: 'Action and case workers', instances: 4, pos: [660, 400] },
          { id: 'feature-state', kind: 'nosql-db', label: 'Feature state and score history', instances: 3, pos: [880, 40] },
          { id: 'lake', kind: 'object-storage', label: 'Scored records and training data', pos: [880, 160] },
          { id: 'case-db', kind: 'sql-db', label: 'Case management DB', pos: [880, 400] },
          { id: 'outcomes', kind: 'external', label: 'Chargeback and dispute feed', pos: [220, 400] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [0, 400] },
        ],
        edges: [
          { id: 'e1', from: 'caller', to: 'rules', kind: 'sync', label: 'rules only, a few ms' },
          { id: 'e2', from: 'rules', to: 'blocklist', kind: 'cache' },
          { id: 'e3', from: 'rules', to: 'log', kind: 'async-publish' },
          { id: 'e4', from: 'log', to: 'scorer', kind: 'consume' },
          { id: 'e5', from: 'scorer', to: 'feature-state', kind: 'sync' },
          { id: 'e6', from: 'scorer', to: 'lake', kind: 'sync' },
          { id: 'e7', from: 'scorer', to: 'log', kind: 'async-publish', label: 'fraud alerts' },
          { id: 'e8', from: 'log', to: 'actions', kind: 'consume' },
          { id: 'e9', from: 'actions', to: 'case-db', kind: 'sync' },
          { id: 'e10', from: 'actions', to: 'blocklist', kind: 'cache', label: 'block card or device' },
          { id: 'e11', from: 'outcomes', to: 'log', kind: 'async-publish', label: 'labels' },
          { id: 'e12', from: 'mon', to: 'rules', kind: 'observes' },
          { id: 'e13', from: 'mon', to: 'scorer', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Losses can still be prevented after authorisation: payouts and bank transfers that settle later, goods that ship hours afterwards, account-level abuse. Also a pragmatic first stage when the authorisation path cannot yet afford a model call.',
      tradeoffs:
        'Nothing heavy sits on the authorisation path, so the latency and availability risks almost disappear, and the scorer can use richer features and seconds of compute. The price is that the first fraudulent transaction is approved: the system can only stop the following ones, cancel what has not settled, or recover afterwards. The in-line rules still need a fallback policy, and "detected within N seconds" becomes the objective to watch.',
    },
  ],

  checks: [
    {
      id: 'online-features',
      title: 'A service on the scoring path reads a low-latency feature store',
      check: { t: 'edge', from: { kind: ['service', 'api-gateway'] }, to: { kind: ['redis', 'nosql-db'] } },
      severity: 'required',
      rationale:
        'Features are read by key for several entities inside a budget of a few milliseconds, and counters are updated thousands of times per second. That profile fits an in-memory or key-value store. If you serve features from something else, be ready to defend its latency at peak.',
    },
    {
      id: 'events-published',
      title: 'Decisions flow into a durable log or queue',
      check: { t: 'path', from: { kind: 'service' }, to: { kind: ['kafka', 'rabbitmq'] } },
      severity: 'required',
      rationale:
        'Feature updates, case creation, audit storage and training all happen after the answer has been returned. A log decouples them from the request path and lets derived state be rebuilt by replay.',
    },
    {
      id: 'async-consumers',
      title: 'Asynchronous consumers work off the log',
      check: {
        t: 'any',
        of: [
          { t: 'edge', from: { kind: ['kafka', 'rabbitmq'] }, to: { kind: 'worker' } },
          { t: 'edge', from: { kind: ['kafka', 'rabbitmq'] }, to: { kind: 'service' }, kinds: ['consume'] },
        ],
      },
      severity: 'required',
      rationale:
        'Case management, enrichment and aggregation must not share the 100 ms budget. Something has to consume the events at its own pace.',
    },
    {
      id: 'no-direct-store',
      title: 'The caller does not read the stores directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['redis', 'nosql-db', 'sql-db'] } },
      severity: 'anti-pattern',
      rationale:
        'The authorisation service should depend on one scoring contract with one deadline. Reading feature or case stores itself couples it to their schemas and their failure modes.',
    },
    {
      id: 'decision-record',
      title: 'Decisions are kept in durable storage for audit and training',
      check: { t: 'count', sel: { kind: ['object-storage', 'sql-db'] }, min: 1 },
      severity: 'recommended',
      rationale:
        'A decision that cannot be reproduced cannot be explained to a cardholder or a regulator, and cannot be used to train the next model. An in-memory feature store is not that record.',
    },
    {
      id: 'store-redundant',
      title: 'The feature store is replicated or clustered',
      check: { t: 'redundant', sel: { kind: ['redis', 'nosql-db'] } },
      severity: 'recommended',
      rationale: 'With a single node, every decision loses its behavioural features when that node fails.',
    },
    {
      id: 'labels-in',
      title: 'Confirmed outcomes enter the system from outside',
      check: { t: 'path', from: { kind: 'external' }, to: { kind: ['kafka', 'rabbitmq', 'worker', 'object-storage', 'sql-db'] } },
      severity: 'recommended',
      rationale:
        'Chargebacks and dispute results come from card networks and issuers. Without that feed there are no labels, and neither rules nor models can be evaluated.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale:
        'Stale features and fallback decisions produce no errors. Without freshness and fallback-rate metrics the system degrades unnoticed.',
    },
  ],

  injections: [
    {
      id: 'model-slow',
      kind: 'slow-downstream',
      narrative:
        'A new model version was rolled out to all model-serving instances an hour ago. Its p99 inference time has grown from 20 ms to 400 ms under peak load. The instances are healthy by their own checks and return correct scores, only late.',
      ask: 'What does the authorisation service experience in your design right now? Describe how the decision path behaves, which decisions are returned for which transactions, and what you change so that the next slow release is a non-event.',
      reference:
        'Without a deadline, every scoring call waits for the model, the decision service runs out of threads or connections, and the caller times out on **all** transactions, including those the rules alone could have decided. A slow dependency is worse than a dead one because nothing fails fast.\n\nThe design needs:\n\n1. A **deadline** on the model call derived from the budget (about 50 ms), propagated so that model serving can drop requests that are already too late.\n2. A **concurrency limit** (bulkhead) for model calls, so that waiting requests cannot occupy the whole decision service, and a **circuit breaker** so that the failure is detected once and not paid for on every request.\n3. The **tiered fallback**: approve low-risk transactions on rules, apply stricter rules to the middle tier, challenge the high-risk tier. Every such decision is flagged `degraded`.\n4. **Asynchronous re-scoring** of degraded decisions once the model is back, so that fraud approved during the incident still opens cases.\n5. **Release safety:** shadow traffic and a canary with latency as a rollback criterion would have caught this at 5% of traffic. Keep the previous model version loaded so that rollback is a routing change.\n\nAn alert on the fallback rate tells operators that protection is reduced.',
      rubric: [
        { id: 'deadline', text: 'Bounds the model call with a budget-derived deadline, a bulkhead and a circuit breaker', weight: 3, level: 'must' },
        { id: 'tiered', text: 'Applies a fallback that differs by risk tier and marks decisions as degraded', weight: 3, level: 'must' },
        { id: 'rescore', text: 'Re-scores degraded decisions asynchronously afterwards', weight: 2, level: 'senior' },
        { id: 'canary', text: 'Prevents recurrence with shadow or canary release and fast rollback to the previous model', weight: 2, level: 'senior' },
        { id: 'drop-late', text: 'Propagates the deadline so that late work is dropped instead of queued', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Raise the model timeout to 500 ms so that scores are not lost', why: 'The caller stopped waiting at 100 ms. A longer timeout produces no extra decisions and holds more requests in flight, which exhausts the decision service.' },
        { text: 'Retry the model call on timeout', why: 'A retry cannot finish inside the remaining budget, and it doubles the load on a tier that is already saturated.' },
        { text: 'Decline everything until the model is healthy', why: 'That turns a model incident into a payment outage. Most transactions are legitimate, and for low-risk ones a decline costs more than the expected fraud.' },
      ],
    },
    {
      id: 'feature-store-down',
      kind: 'redis-unavailable',
      narrative:
        'The cluster that holds the online features becomes unreachable from the decision service. Twenty minutes later it comes back empty: it was running without persistence and both the primary and the replica of several shards were restarted.',
      ask: 'What does the decision path do during the outage, and what is wrong with decisions in the first hours after the store returns? Explain how the feature state is restored.',
      reference:
        '**During the outage:** a short timeout and a circuit breaker on the feature read, then a decision without behavioural features. The feature vector marks them as **missing**, the rules that depend on them are skipped or replaced by stricter request-only rules, and the tier table decides: approve low risk, challenge high risk. The fallback rate alerts.\n\n**After the return, the more dangerous phase:** the store answers quickly and every counter reads zero. Zero looks like "no recent activity", so cards in the middle of an attack look clean. The system must know that the store is **warming up**:\n\n- Keep a watermark per window: counters are trustworthy only once the store has seen a full window of events. Until then the features are flagged as incomplete, exactly like missing ones.\n- **Rebuild by replay:** rewind the stream processor to 24 hours before the loss and reprocess the log into the store. The longest window bounds the replay. At a few times real-time speed this takes hours for the daily window and minutes for the short ones, so short-window counters recover first.\n- Reload batch profile features from their last snapshot.\n\n**Prevention:** persistence or replicas spread across failure domains, and a rehearsed rebuild. With write-through counters (second variant) there is no stream processor to rewind, so the same replay logic has to exist as a separate job.',
      rubric: [
        { id: 'timeout', text: 'Bounds the feature read and decides by tier without features during the outage', weight: 2, level: 'must' },
        { id: 'missing-not-zero', text: 'Distinguishes missing or warming-up counters from genuine zeros', weight: 3, level: 'must' },
        { id: 'replay', text: 'Rebuilds counters by replaying the log for the longest window', weight: 2, level: 'senior' },
        { id: 'warm-up', text: 'Tracks when each window is trustworthy again', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Default missing counters to zero so that the model can still run', why: 'Zero is the most innocent value a velocity feature can have. The model then scores every card as if it had no recent activity, which is the opposite of caution.' },
        { text: 'Query the decision records in the warehouse for the counters while the store is down', why: 'An analytical store answers in seconds, not milliseconds, and at 5,000 requests per second it would be overwhelmed. It is a rebuild source, not a serving path.' },
        { text: 'Bring the empty store back and let the counters fill naturally', why: 'For up to 24 hours the long windows under-count with no indication, and decisions made on them are logged as if they had been fully informed.' },
      ],
    },
    {
      id: 'stream-lag',
      kind: 'kafka-consumer-lag',
      narrative:
        'The stream processor that maintains the velocity counters is four minutes behind and falling further back. One partition carries far more traffic than the others. During the same period a card-testing attack sends thousands of small authorisations through a single merchant, each card being tried a few times within seconds.',
      ask: 'What do the decisions look like while the lag lasts, and how would anyone notice? Say what you do now and what you change in the design.',
      reference:
        'Nothing fails. Latency is normal, the model answers, and every decision is made on counters that describe the world of four minutes ago. The attack finishes inside that gap: "attempts on this card in the last minute" is zero for every attempt. This failure is silent, so it has to be made visible:\n\n- **Measure freshness in time:** the age of the newest event applied per partition, exposed as a metric and stored next to the features, so that the decision service can see that its counters are stale.\n- **Use it in the decision:** beyond a threshold (for example 10 seconds) the short-window features are treated as stale and the tier table tightens, in particular for small e-commerce amounts at the affected merchant.\n\n**Now:** find why one partition is hot. Events keyed by card spread evenly, so a hot partition points at a step that keys by merchant, such as the re-keyed stream behind the merchant-level counters: one attacked merchant overloads it. Pre-aggregate per card partition first, so that the merchant step receives one partial count per interval instead of every event. Scale consumers up to the partition count, and remove slow work (remote calls, per-event writes) from the counter job.\n\n**Structurally:** update the few counters that attacks depend on (per-card and per-merchant counts over one minute) **on the request path**, or let the decision service add its own in-flight count, and leave the richer features to the stream. The freshest signal is then independent of the lag. Rate limits per merchant upstream bound the attack itself.\n\nSkipping to the latest offset is a deliberate trade: it restores freshness at once but leaves a hole in every window that includes the skipped interval. If it is done, record the hole.',
      rubric: [
        { id: 'silent', text: 'Recognises that decisions continue with stale counters and that no error is raised', weight: 2, level: 'must' },
        { id: 'freshness-metric', text: 'Measures feature freshness in time and feeds it into the decision', weight: 3, level: 'must' },
        { id: 'hot-partition', text: 'Traces the skewed partition to a hot key and reduces the per-event work on it', weight: 2, level: 'senior' },
        { id: 'in-path-counters', text: 'Moves the most attack-relevant counters to the request path or adds in-flight counts', weight: 2, level: 'staff' },
        { id: 'skip-trade', text: 'States what skipping the backlog costs in counter accuracy', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Add more consumer instances than there are partitions', why: 'A partition is read by one consumer in a group. Extra instances stay idle, and the hot partition is still handled by a single one.' },
        { text: 'Wait for the processor to catch up, since no errors are reported', why: 'The absence of errors is the problem. Every minute of lag is a minute in which velocity rules cannot fire.' },
        { text: 'Increase the partition count of the live topic to spread the hot partition', why: 'A hot key still lands in exactly one partition however many there are, and changing the count moves existing keys to other partitions, which breaks per-key order during the incident.' },
      ],
    },
    {
      id: 'ten-x',
      kind: 'traffic-10x',
      narrative:
        'On the busiest shopping day of the year the transaction rate reaches 50,000 per second, ten times the planned peak. Roughly a fifth of it goes through one large marketplace merchant. The surge was expected, although not at this size.',
      ask: 'Which component saturates first, and what happens to decisions when it does? Adapt the design, and deal specifically with the marketplace merchant.',
      reference:
        '**Model serving saturates first.** At 240 usable inferences per second per instance, 50,000 per second needs about 208 instances against the 21 provisioned. Autoscaling helps only if it reacts before queues form, and new instances take time to start and warm up. Until then the right behaviour is **load shedding by tier**: the decision service calls the model only for transactions in which the score can change the outcome (medium and high risk) and decides clearly low-risk traffic on rules. That is the tier table again, used on purpose instead of by accident. Queueing is the wrong answer: a request that has waited 80 ms cannot be answered in time.\n\n**Feature store:** 200,000 key reads per second plus updates is within reach of a sharded in-memory cluster, but the marketplace merchant is **one key** that receives 10,000 reads and 10,000 updates per second. Sharding does not divide a single key. Pre-aggregate its counter updates in the stream processor (one write per bucket interval), and cache its slowly changing merchant features in the decision service for a second.\n\n**Log and stream processing:** if the partition count was chosen with headroom, consumers scale out. If not, lag grows and short-window features go stale, which leads to the lag scenario.\n\n**Decision records:** ten times the volume is absorbed by the log and object storage.\n\nAlso ask whether the traffic is legitimate. A surge concentrated on one merchant is what a card-testing attack looks like too, and the decline rate and the mix of amounts tell the two apart.\n\nFor a known event: pre-scale, load-test at the expected multiple, and agree the shedding policy with the business in advance.',
      rubric: [
        { id: 'model-first', text: 'Identifies model serving as the first tier to saturate and quantifies the gap', weight: 2, level: 'must' },
        { id: 'shed-by-tier', text: 'Sheds model calls by risk tier instead of queueing past the deadline', weight: 3, level: 'must' },
        { id: 'hot-merchant', text: 'Recognises that the single merchant key is not helped by sharding and reduces operations on it', weight: 2, level: 'senior' },
        { id: 'pre-scale', text: 'Prepares known events with pre-scaling and load tests instead of relying on reactive autoscaling', weight: 1, level: 'senior' },
        { id: 'attack-or-sale', text: 'Checks whether a concentrated surge is legitimate traffic or an attack', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Put a queue in front of model serving to absorb the burst', why: 'The budget is 100 ms. Anything that waits in a queue for longer than the remaining budget is computed for a caller that has already given up.' },
        { text: 'Add feature-store shards to handle the marketplace merchant', why: 'The merchant\'s counters are one key on one shard. More shards spread other keys and leave that one where it is.' },
        { text: 'Cache decisions per card for a few seconds to save model calls', why: 'Repeated attempts on one card within seconds are the pattern being hunted. Caching the first answer hides it.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'A colleague insists that the velocity counters must be exactly-once, "because this is payments". Do you agree?',
      difficulty: 'advanced',
      keyPoints: [
        'The counters feed a probabilistic score and coarse thresholds; a rare miscount changes very few decisions',
        'Exactly-once in a stream processor covers its state and Kafka output, not an external key-value sink; the sink would need idempotent or transactional writes',
        'Cheap idempotency is still worth having: deduplicate scoring calls and updates by transaction id where the structure allows',
        'Values that must be exact (spending limits, balances) belong in the ledger or authorisation system, not in fraud features',
        'State the cost of exactness in latency and availability, and let the risk owners accept the approximation explicitly',
      ],
    },
    {
      prompt: 'Eight months later a cardholder complains about a declined payment and a regulator asks why it was declined. What does your system have to produce, and what must have been true at decision time for that to be possible?',
      difficulty: 'advanced',
      keyPoints: [
        'An immutable decision record: inputs, feature values as read, rule hits, score, thresholds, model and rules versions, fallback flag',
        'Reason codes generated at decision time; per-feature attributions can be computed asynchronously from the stored features and the archived model version',
        'Old model and rule versions must be retained and reproducible, not only the current ones',
        'Retention of the record must match the dispute and regulatory periods while still respecting data-protection limits',
        'A human review path through case management, with the analyst\'s verdict fed back as a label',
      ],
    },
    {
      prompt: 'The model was trained on last year\'s data and performs worse in production than in offline evaluation. Which causes are specific to fraud systems, and how does the design guard against them?',
      difficulty: 'expert',
      keyPoints: [
        'Training-serving skew: features recomputed in batch differ from what the online path saw; train on features logged at decision time',
        'Leakage through time: joining features that include events after the transaction; enforce point-in-time correctness',
        'Selection bias: declined transactions have no labels, so the model learns only from what earlier versions approved; keep a small, controlled approve-anyway sample on low amounts',
        'Label delay: recent months look cleaner than they are because chargebacks have not yet arrived; evaluate on matured labels',
        'Adversarial drift: fraud patterns change in response to the model; monitor distributions and retrain on a schedule',
      ],
    },
    {
      prompt: "A new model and a new feature pipeline replace the current ones. How do you roll them out without exposing customers to more fraud or more false declines?",
      difficulty: 'advanced',
      keyPoints: [
        "Shadow scoring: the new model scores live traffic without affecting decisions. Agreement and the decision mix are compared at once. Comparison with outcomes comes weeks later and only for approved transactions, because declines are never labelled, so cases where the models disagree are sampled for analyst review",
        "Features computed by the new pipeline are compared with the old ones for the same events before the model depends on them, to catch training and serving skew, and its counters are warmed by replaying the log for the longest window before any decision reads them",
        "Then a small share of traffic decided by the new model, with thresholds set to keep the decline rate within agreed bounds and a switch back in seconds",
        "Each decision records the model and feature versions, so a complaint months later can be explained by what actually ran",
      ],
    },
  ],
  references: [
    { title: 'Apache Kafka documentation', url: 'https://kafka.apache.org/documentation/', kind: 'official' },
    { title: 'Apache Flink documentation: Timely Stream Processing', url: 'https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/', kind: 'official' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 11, Stream Processing' },
    { title: 'Chip Huyen, Designing Machine Learning Systems', kind: 'book', locator: 'Chapter 7, Model Deployment and Prediction Service; Chapter 8, Data Distribution Shifts and Monitoring' },
    { title: 'Michael T. Nygard, Release It! (2nd edition)', kind: 'book', locator: 'Chapter 5, Stability Patterns: Timeouts, Circuit Breaker, Bulkheads' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
