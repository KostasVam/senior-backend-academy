import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-idempotency-service',
  title: 'Shared idempotency for retried requests and redelivered messages',
  summary:
    'Give many services a common way to make mutating operations safe to retry, and decide where the idempotency record must live relative to the business transaction for that to be correct.',
  difficulty: 'advanced',
  tags: ['idempotency', 'idempotency-key', 'retries', 'transactions', 'deduplication', 'inbox', 'exactly-once-effect'],
  relatedModules: ['distributed-systems', 'databases', 'financial', 'kafka', 'networking-api'],
  estimatedMinutes: 60,

  sections: {
    problem: {
      brief:
        'Clients and internal callers retry requests after timeouts, and message brokers redeliver. Several services at a payments company have each built their own protection against duplicates, with different bugs: one charged customers twice after a failover, another rejected legitimate retries for hours.\n\nDesign a shared idempotency capability, as a service or as a library, that other services use to make their mutating operations safe to retry. It must cover HTTP requests that carry an idempotency key and consumers of redelivered messages.',
      prompts: [],
      reference:
        'Storing a key and returning the earlier response is the visible part. The hard questions are: what happens when two copies of a request arrive at the same moment; what a retry sees while the first attempt is still running, or after it died halfway; how a retry is told apart from a different request that reuses a key; and how long records must live.\n\nAbove all: **where the record lives relative to the business transaction.** If the record and the business effect cannot commit together, there is always a crash point that produces either a duplicate or a key that is stuck.',
      rubric: [],
    },
    functional: {
      brief: 'List the behaviours the capability must provide to a service that adopts it, case by case.',
      prompts: [
        'What does a retry of a completed request receive?',
        'What happens to a duplicate that arrives while the first request is still running?',
        'What happens when a key is reused for a different request?',
        'How do message consumers use it?',
      ],
      reference:
        '- The **first** request with a key executes. A later request with the same key and the same payload receives the **stored outcome** and is not executed again.\n- The same key with a **different payload** is rejected.\n- A duplicate that arrives while the first is **in progress** is not executed. It is told to retry later, or waits briefly.\n- A request that failed in a **retryable** way can be sent again with the same key and executes. A transient failure must not be replayed for the rest of the retention period.\n- Records **expire** after a documented retention period.\n- **Message consumers** get the same protection, keyed by a message or business identifier instead of a header.\n- Operations that call other systems can be **resumed** after a crash, and pass a derived key downstream.\n- Adoption takes little code: middleware or an annotation, in Java and in Python.\n\nOut of scope: making an external system idempotent that offers no support for it, and detecting duplicates that carry no key at all.',
      rubric: [
        {
          id: 'replay',
          text: 'Specifies replay of the stored outcome for a completed request',
          weight: 2,
          level: 'must',
        },
        {
          id: 'concurrent',
          text: 'Covers the duplicate that arrives while the original is in progress',
          weight: 3,
          level: 'must',
        },
        { id: 'mismatch', text: 'Rejects reuse of a key with a different payload', weight: 2, level: 'must' },
        { id: 'retryable', text: 'Lets a retry execute after a transient failure', weight: 2, level: 'senior' },
        { id: 'consumers', text: 'Includes message consumers, not only HTTP requests', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements. Say what the capability does when it cannot be sure.',
      prompts: [
        'Is a rare duplicate acceptable? For which operations?',
        'How available must the capability be compared with the services that use it?',
        'How long must a record be kept, and what determines that?',
      ],
      reference:
        '- **Correctness first.** For money-moving operations a second execution is not acceptable. When the capability cannot decide, it refuses: a request rejected with "try again" is safe, because the caller still holds the key.\n- **Availability:** not lower than the service it protects. Every additional network dependency on the write path counts against this.\n- **Durability:** records are exactly as durable as the business data they protect. A record that outlives its effect, or the reverse, is a bug.\n- **Overhead:** a few milliseconds at most per request.\n- **Retention:** longer than the longest period in which a caller may still retry. 24 hours is common for API clients; replayed messages may need much longer.\n- **Scale:** 5,000 mutating requests per second at peak across all adopting services.\n- **Operability:** a library used by many services in two languages has to be versioned, upgraded and observed.',
      rubric: [
        {
          id: 'fail-closed',
          text: 'States that uncertainty leads to refusal for critical operations, and why that is safe',
          weight: 3,
          level: 'must',
        },
        {
          id: 'availability',
          text: 'Requires the capability to be no less available than its users',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'durability',
          text: 'Ties the durability of records to that of the business data',
          weight: 2,
          level: 'senior',
        },
        { id: 'retention', text: "Derives retention from the callers' retry horizon", weight: 2, level: 'must' },
      ],
    },
    workload: {
      brief:
        'Assume: 2,000 mutating requests per second on average and 5,000 at peak across all adopting services. 1.5% of requests are retries of an earlier request. Records are kept for 24 hours. A record has 200 bytes of key, fingerprint and status, and a stored response body averages 1,800 bytes.',
      prompts: [
        'Which is the common path: finding a record or not finding one?',
        'When do duplicates arrive, relative to the original request?',
        'What happens to the share of retries during an incident?',
      ],
      reference:
        'About 98.5% of protected requests **write** a new record; only the 1.5% that are retries find one. So the path to optimise is the first execution, not the replay.\n\nDuplicates **cluster in time**. Most retries follow a client timeout and arrive within a second or two of the original, often while it is still running. So the concurrent duplicate is the case to design for, although it is a small share of requests.\n\nThe share of retries **rises during incidents**: slow responses cause timeouts, timeouts cause retries. The mechanism is exercised hardest exactly when the system is degraded.\n\nRecords are short-lived. A table that receives one row per request and deletes it a day later has constant churn.',
      rubric: [
        {
          id: 'miss-path',
          text: 'Recognises that almost every request is a first request and writes a record',
          weight: 2,
          level: 'must',
        },
        {
          id: 'timing',
          text: 'Notes that retries arrive close to the original, so concurrency is the common case',
          weight: 2,
          level: 'senior',
        },
        { id: 'incident', text: 'Expects the retry share to rise when the system is slow', weight: 1, level: 'senior' },
      ],
    },
    capacity: {
      brief:
        'Estimate record volume, storage with and without response bodies, and the traffic a central service would see. Work through the steps below.',
      prompts: ['What do the numbers suggest about what to store, and about a central service?'],
      reference:
        'About 173 million records per day. With full response bodies that is roughly 346 GB of live data; with only a reference to the created resource it is about 35 GB. So store little: for most endpoints the status code and the resource id are enough to rebuild the response.\n\nA central service would receive 10,000 calls per second at peak and would sit on every write path of the company.\n\nAbout 2.6 million requests per day are duplicates. Double execution is not a corner case that can be handled manually.',
      rubric: [
        { id: 'volume', text: 'Computed record volume from the request rate and retention', weight: 2, level: 'must' },
        {
          id: 'small-records',
          text: 'Concluded that storing a reference instead of the full response changes the storage by an order of magnitude',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'central-load',
          text: 'Quantified the load and the criticality of a central service',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    api: {
      brief: 'Define the HTTP contract seen by clients, and the interface a service uses to wrap a handler.',
      prompts: [
        'Who chooses the key, and what is its scope?',
        'Which status codes distinguish replay, payload mismatch and "still in progress"?',
        'How does the capability know that two requests are the same?',
        'Which outcomes are stored, and which release the key?',
      ],
      reference:
        '```\nPOST /v1/payments\nIdempotency-Key: 8e03978e-40d5-43e8-bc93-6894a0f9b324\n{ "amount": "25.00", "currency": "EUR", "from": "acct-1", "to": "acct-2" }\n\nfirst request             -> 201 { "paymentId": "p-501", ... }\nretry, same body          -> 201 { "paymentId": "p-501", ... }   Idempotent-Replayed: true\nsame key, different body  -> 422 Unprocessable Content\noriginal still running    -> 409 Conflict, Retry-After: 1\nkey missing where required -> 400\n```\n\n- The **client** chooses the key, one per intended operation: a random UUID, or a value derived from its own business identifiers.\n- The key is **scoped** to the authenticated caller and the operation, never global.\n- A **fingerprint**, a hash over method, path and a canonical form of the body, tells a retry from a different request under the same key.\n- **Stored:** final outcomes, meaning success and definitive business rejections. **Not stored**, in a single-transaction operation: transient failures such as timeouts, 5xx and 429. Those roll back and release the key, so that a retry executes. A timeout of an external call in a multi-step operation stays in progress and is resumed.\n\nFor services, the library wraps the handler:\n\n```\nidempotent(scope, key, fingerprint, work: (tx) -> Response) -> Response\nprocess_once(consumer, messageKey, work: (tx) -> void)\n```\n\nThe library opens the transaction and passes it to `work`, so the record and the handler\'s writes commit together.',
      rubric: [
        {
          id: 'key-scope',
          text: 'Has the client choose the key and scopes it to caller and operation',
          weight: 2,
          level: 'must',
        },
        {
          id: 'fingerprint',
          text: 'Uses a request fingerprint to reject key reuse with a different payload',
          weight: 2,
          level: 'must',
        },
        {
          id: 'statuses',
          text: 'Distinguishes replay, mismatch and in-progress in the response',
          weight: 2,
          level: 'must',
        },
        {
          id: 'stored-outcomes',
          text: 'Defines which outcomes are stored and which release the key',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'tx-interface',
          text: 'Gives the handler the transaction, so record and effect can commit together',
          weight: 3,
          level: 'senior',
        },
      ],
    },
    dataModel: {
      brief:
        'Design the idempotency record and its states. Show the exact statements for claiming a key, and say what happens when two requests claim it at once.',
      prompts: [
        'What is the primary key, and what else does a record hold?',
        'Which states does a record have, and when is each needed?',
        'What does a concurrent second insert do?',
        'How are records expired?',
      ],
      reference:
        "```sql\nCREATE TABLE idempotency_keys (\n  scope          text NOT NULL,      -- caller + operation\n  idem_key       text NOT NULL,\n  fingerprint    bytea NOT NULL,\n  status         text NOT NULL,      -- in_progress | completed\n  locked_until   timestamptz,        -- multi-step operations only\n  lock_token     uuid,               -- changes on every takeover\n  recovery_point text,\n  response_code  int,\n  response_ref   jsonb,              -- resource id, or the body if it must be kept\n  created_at     timestamptz NOT NULL,\n  PRIMARY KEY (scope, idem_key)\n);\n```\n\n**Operation in one transaction** (the common case):\n\n```sql\nBEGIN;\nINSERT INTO idempotency_keys (scope, idem_key, fingerprint, status, created_at)\nVALUES (?, ?, ?, 'completed', now())\nON CONFLICT (scope, idem_key) DO NOTHING;\n-- 1 row: we own the key. Do the business writes, store the response, COMMIT.\n-- 0 rows: a record exists. Read it, compare the fingerprint, replay or answer 422.\n```\n\nA second transaction that inserts the same key **blocks on the unique index** until the first one ends (PostgreSQL at READ COMMITTED). If the first commits, the second sees a conflict and replays. If the first rolls back, the second's insert succeeds and it executes. No `in_progress` state is ever visible, and no crash can leave a key stuck, because record and effect commit or vanish together. A lock timeout turns a long wait into a 409.\n\n**Multi-step operation** (a call to another system in the middle): one transaction cannot span it. The record is committed first as `in_progress` with `locked_until`; each step commits its local effect together with a new `recovery_point`; the last step stores the response and sets `completed`. A retry first compares the fingerprint (422 on mismatch), then replays if completed, gets 409 while the lock is valid, and otherwise takes over with a conditional update that sets a new `lock_token` and extends `locked_until` (`WHERE locked_until < now() AND lock_token = :old`) and resumes from the recovery point; every later step includes `AND lock_token = :mine`, so a former owner that wakes up changes nothing in the database.\n\n**Consumers** use `processed_messages (consumer, message_key)` with a primary key over both, inserted in the same transaction as the effect.\n\n**Expiry** is a batched delete by `created_at`. Dropping daily partitions would be cheaper, but in PostgreSQL a unique key on a partitioned table must include the partition column, which would allow the same key once per partition.",
      rubric: [
        {
          id: 'unique-claim',
          text: 'Claims a key with a single insert under a unique constraint, not with read-then-write',
          weight: 3,
          level: 'must',
        },
        {
          id: 'concurrent',
          text: 'Explains what the second of two concurrent claims experiences',
          weight: 2,
          level: 'must',
        },
        {
          id: 'states',
          text: 'Explains when an in-progress state with a lease and recovery points is needed, and when it is not',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'inbox',
          text: 'Gives consumers a processed-message record in the same transaction as the effect',
          weight: 2,
          level: 'senior',
        },
        { id: 'expiry', text: 'Plans expiry and its interaction with uniqueness', weight: 1, level: 'staff' },
      ],
    },
    architecture: {
      brief:
        "Draw the architecture in the editor: where the idempotency records are stored, which component checks them, and how that relates to the service's own database. Include one HTTP path and one message-consuming path.",
      prompts: [
        'Is this a central service, a library, or something at the gateway? Why?',
        'Do the record and the business data commit together in your design?',
        'Where do calls to external systems fit?',
      ],
      reference:
        "The reference is **a library, with the record in each service's own database**.\n\n- The library is middleware in the service. It opens the transaction, claims the key, runs the handler inside that transaction, stores the outcome and commits. Record and business effect are atomic.\n- There is **no extra network hop and no new dependency**: the capability is available whenever the service's database is.\n- For handlers that call an **external system**, the library offers recovery points and derives the key that is passed downstream.\n- Events are written to an **outbox** table in the same transaction and published from there. Consumers use the same library with an **inbox** table in their own database.\n- **Redis is optional** and never authoritative: it caches completed responses for cheap replays and marks in-flight keys, keyed by (scope, key) with the fingerprint stored alongside, so a cached replay is checked exactly like a database one. Markers have a short expiry and let a concurrent duplicate get a quick 409 without holding a database connection; a marker left by a crash causes 409s for seconds, not longer. A miss or an outage falls through to the database.\n- The platform team ships the library for Java and Python, the table migration, a clean-up job and dashboards.\n\nA **central idempotency service** is the natural-sounding alternative and has real uses, but its record cannot commit with the business data. See the variants for when it still fits.",
      rubric: [
        {
          id: 'placement',
          text: 'Places the record where it can commit atomically with the business effect, or states precisely what is lost otherwise',
          weight: 3,
          level: 'must',
        },
        {
          id: 'dependency',
          text: 'Counts the dependencies the capability adds to every write path',
          weight: 2,
          level: 'senior',
        },
        { id: 'both-paths', text: 'Covers the request path and the message-consuming path', weight: 2, level: 'must' },
        {
          id: 'cache-role',
          text: 'Uses a cache only as an accelerator, with the database as authority',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    technology: {
      brief:
        'Choose the store for the records and the form the shared code takes. Compare with at least one alternative store.',
      prompts: [
        'Which property of the store does the design depend on?',
        'How would this work for a service whose data is in a key-value store?',
        'Why is a Redis key with a TTL not sufficient on its own?',
      ],
      reference:
        "- **The service's relational database** (PostgreSQL, MySQL). The design depends on two properties: a unique constraint that arbitrates concurrent inserts, and a transaction that includes the business writes.\n- **A key-value store with conditional writes** for services whose data lives there. In DynamoDB the record is claimed with a put conditioned on `attribute_not_exists`, and `TransactWriteItems` writes the record and the business item atomically. Its TTL deletes with a delay, so readers must also compare the expiry attribute.\n- **Redis alone** (`SET key value NX` with an expiry) is atomic on one node, but replication is asynchronous: a failover can lose a key that was just acknowledged, and the `WAIT` command narrows that window without making Redis strongly consistent. It also cannot commit together with a database. It is adequate where an occasional duplicate is tolerable.\n- **Library form:** in Spring an interceptor that joins the application's transaction manager; in Python a decorator or middleware. Joining the application's transaction is the point, and it ties the library to each framework.\n- **Fingerprint:** SHA-256 over a canonical serialisation, excluding volatile fields such as timestamps and tracing headers.",
      rubric: [
        {
          id: 'properties',
          text: 'Names the store properties relied on: atomic conditional insert and a shared transaction',
          weight: 3,
          level: 'must',
        },
        {
          id: 'kv',
          text: 'Shows the equivalent with conditional writes in a key-value store',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'redis-limits',
          text: 'Explains why a cache with asynchronous replication cannot be the only guard',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'fingerprint',
          text: 'Canonicalises the fingerprint and excludes volatile fields',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    scaling: {
      brief:
        "Explain what the capability costs each service at scale, and what changes when the service's database is sharded.",
      prompts: [
        'What is the cost per request?',
        'What does the record table do to the database over time?',
        'The business data is sharded: where must the record go?',
      ],
      reference:
        "- **Per request:** one more row in a transaction that is already writing, in the same commit. No extra round trip to another system and no extra flush.\n- **Churn:** one insert and one delete per request. Delete in small batches, watch bloat, and keep rows small by storing a reference instead of the response body.\n- **Sharded databases:** the record must be on the **same shard** as the business rows it protects, or the transaction is no longer local. Shard the record by the same key as the business data, and make sure the request can be routed before the lookup, for example by including the account in the scope.\n- **Retry storms:** replays are single-row reads and far cheaper than execution. The fast-path cache keeps waiting duplicates from holding database connections.\n- **A central service** scales by partitioning on the key, but adds two calls to every write in the company.\n\nThe capability scales with each service's own database. That is a property of the library approach: there is no shared component whose capacity must be planned for everyone.",
      rubric: [
        {
          id: 'cost',
          text: 'States the per-request cost as one extra row in an existing transaction',
          weight: 2,
          level: 'must',
        },
        { id: 'churn', text: 'Plans for table churn and keeps records small', weight: 2, level: 'senior' },
        {
          id: 'same-shard',
          text: 'Keeps the record on the same shard as the business data',
          weight: 3,
          level: 'staff',
        },
      ],
    },
    consistency: {
      brief:
        'Analyse the crash points. Compare a design where the record and the business data share a transaction with one where they do not.',
      prompts: [
        'With the record in a separate store: what happens at each point where the process can die?',
        'Why must the check and the claim be a single operation?',
        'What exactly is guaranteed, and within which boundaries?',
      ],
      reference:
        '**The rule:** the record and the effect commit atomically, or the operation is built so that it can be resumed and repeated safely.\n\nWith the record in a **separate store**, walk the crash points:\n\n1. After claiming, before the work: the key is stuck `in_progress` until its lease expires, then a retry executes. Slow, but correct.\n2. After the business commit, before marking the record completed: the effect exists and the record says in progress. When the lease expires, the retry **executes again**.\n3. Marking completed before the business commit: a retry is told "done" for something that never happened.\n\nNo ordering avoids both 2 and 3. Only two things do: a shared transaction, or business work that is itself idempotent under a stable identifier.\n\n**Check and claim are one atomic write on the authoritative copy.** "Read, find nothing, then insert" is a race between two concurrent requests, and reading from a replica makes it wider.\n\n**The guarantee has boundaries:** it holds within the retention period and within one consistency domain, meaning one authoritative store.\n\n**It does not compose by itself.** Each call to another system needs its own key, derived deterministically from the original.\n\n**A replay returns the original answer** even if the resource has changed since. It answers that request, not "what is the state now".',
      rubric: [
        {
          id: 'crash-points',
          text: 'Enumerates crash points for a separate record store and finds the duplicate or the lost operation',
          weight: 3,
          level: 'must',
        },
        {
          id: 'atomic-claim',
          text: 'Requires check and claim to be one atomic write on the primary',
          weight: 3,
          level: 'must',
        },
        {
          id: 'boundaries',
          text: 'States the limits of the guarantee: retention period and consistency domain',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'downstream',
          text: 'Derives keys for downstream calls instead of assuming idempotency propagates',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    failure: {
      brief: 'Walk through what goes wrong around a single request, and what the retry does in each case.',
      prompts: [
        'The handler fails, or the process dies mid-request: what does the retry find?',
        'The request succeeded but the response never reached the client: what happens?',
        'A multi-step operation dies after calling the external system: what happens?',
        'The original is slow and the lease expires while it is still running: what happens?',
      ],
      reference:
        "- **Handler throws, or the process dies mid-transaction:** the database rolls back, the record disappears with the effect, and the retry executes from scratch.\n- **Response lost after commit:** the main case. The retry finds the completed record and replays.\n- **Multi-step, crash after the external call:** the retry resumes from the last recovery point and repeats the call with the same derived key, which the external system deduplicates within its key retention. If that system has no such support, look the operation up by your own reference before sending again, and if the outcome cannot be determined, stop and surface it for reconciliation.\n- **Lease expires while the original still runs:** a retry takes over and now two executors exist. Every step must therefore check a lock token with a conditional update, and the lease must exceed the longest legitimate run.\n- **Buggy client reuses a key** for a different operation: 422 and a log entry. Never return another operation's response.\n- **Clean-up deletes too early:** retries after that point execute again. Retention is a correctness parameter, not housekeeping.\n- **Fast-path cache unavailable:** fall through to the database.\n- **Database failover that loses recent commits:** record and effect are lost together, so they stay consistent with each other. An external side effect that already happened is the exception, and the downstream key covers it.",
      rubric: [
        {
          id: 'rollback',
          text: 'Shows that a failed or crashed single-transaction request leaves nothing behind',
          weight: 2,
          level: 'must',
        },
        { id: 'lost-response', text: 'Handles the lost response by replay', weight: 2, level: 'must' },
        {
          id: 'resume',
          text: 'Resumes multi-step operations from a recovery point with a derived downstream key',
          weight: 3,
          level: 'senior',
        },
        {
          id: 'takeover',
          text: 'Guards against two executors after a lease expiry with a token check',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    security: {
      brief: 'Consider how idempotency keys and stored responses can be misused.',
      prompts: [
        "What could a caller do with someone else's key?",
        'What is in a stored response, and who may read it?',
        'Which checks must run before the idempotency lookup?',
      ],
      reference:
        "- **Scope keys to the authenticated caller.** With a global key space, a caller who learns or guesses a key can fetch another tenant's stored response, or claim keys in advance so that the victim's requests are rejected.\n- **Authenticate and authorise before the lookup.** A replay must not hand a stored response to a caller whose access has been revoked.\n- **Stored responses are business data**: they contain personal and financial details and need the same protection, retention and erasure rules. Storing a reference instead of the body avoids most of this.\n- **The fingerprint covers everything that changes the meaning** of the request, including the acting principal. Otherwise a second, different request under the same key is answered with the first one's result.\n- **Limits:** bounded key length and character set, and rate limits upstream, because a flood of unique keys grows the table.\n- **Audit:** log replays and mismatches. A client that produces many mismatches has a bug in its key generation.",
      rubric: [
        {
          id: 'scope',
          text: 'Scopes keys to the authenticated caller and explains the attack otherwise',
          weight: 3,
          level: 'must',
        },
        {
          id: 'auth-first',
          text: 'Runs authentication and authorisation before the lookup',
          weight: 2,
          level: 'senior',
        },
        { id: 'stored-data', text: 'Treats stored responses as sensitive data', weight: 2, level: 'senior' },
        {
          id: 'fingerprint-scope',
          text: 'Includes all meaning-changing inputs in the fingerprint',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    monitoring: {
      brief:
        'Say what you would measure to know that the capability works, and to find clients or services that use it wrongly.',
      prompts: [
        'Which rates describe normal operation, and what does a change in each mean?',
        'How would you detect records that are stuck?',
        'How would you learn that a duplicate got through anyway?',
      ],
      reference:
        '- **Replay rate** per endpoint and client. The baseline is around 1.5%; a jump points at timeouts or a network problem, and it is an early incident signal.\n- **In-progress conflicts (409)** and **fingerprint mismatches (422)**. The second is almost always a client bug.\n- **Stuck records:** count and age of `in_progress` records past their lease. Alert on it.\n- **Take-overs and resumes**, with the recovery point they resumed from.\n- **Table health:** size, age of the oldest record against the retention target, clean-up lag, bloat.\n- **Overhead:** latency of the claim step and time spent waiting on the unique index.\n- **Fast path:** hit ratio, errors, breaker state.\n- **Inbox conflicts** in consumers. Each one is a duplicate that was stopped; a spike reveals a problem upstream.\n- **An independent detector:** reconciliation that looks for two operations with identical business content close together. The mechanism should not be the only witness of its own correctness.\n- **Library version** per service.',
      rubric: [
        {
          id: 'rates',
          text: 'Tracks replay, conflict and mismatch rates and interprets each',
          weight: 2,
          level: 'must',
        },
        { id: 'stuck', text: 'Detects in-progress records that outlived their lease', weight: 2, level: 'must' },
        { id: 'retention-health', text: 'Monitors clean-up against the retention target', weight: 1, level: 'senior' },
        {
          id: 'independent',
          text: 'Adds a duplicate detector that does not rely on the mechanism itself',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    cost: {
      brief:
        'Compare the cost of a library, a central service and gateway-level deduplication, including what each costs the organisation.',
      prompts: [
        'What does each option cost to run, and to roll out?',
        'Which operations do not need this capability at all?',
      ],
      reference:
        "- **Library:** almost no infrastructure, one more table per service. The cost is organisational: adoption work in every service, upgrades across many code bases in two languages, and table maintenance by every team.\n- **Central service:** one implementation for any language and central visibility. It is also a new top-tier dependency on every write path, with its own on-call and capacity planning for 10,000 calls per second, and it gives a weaker guarantee.\n- **Gateway deduplication:** the cheapest to roll out, since services do not change. It is also the weakest, and it does not cover internal callers or consumers.\n\n**Storage** is a real lever: references instead of bodies cut the live data from about 346 GB to about 35 GB.\n\n**Not everything needs it.** Operations that are idempotent by nature need no key: replacing a resource's full state, deleting by id, or a status change guarded by a version check. A business unique constraint, such as one order per order number, is often the simplest idempotency there is. The capability earns its cost on creations and transfers that have no natural identifier.",
      rubric: [
        {
          id: 'compare',
          text: 'Compares the options by infrastructure cost and by organisational cost',
          weight: 2,
          level: 'must',
        },
        {
          id: 'not-needed',
          text: 'Identifies operations that are naturally idempotent or covered by a business constraint',
          weight: 2,
          level: 'senior',
        },
        { id: 'storage', text: 'Uses record size as a cost lever', weight: 1, level: 'senior' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Mutating requests, average', value: '2,000 per second' },
      { label: 'Mutating requests, peak', value: '5,000 per second' },
      { label: 'Share of requests that are retries', value: '1.5%' },
      { label: 'Record retention', value: '24 hours' },
      { label: 'Record without response body', value: '200 bytes (key, fingerprint, status, resource reference)' },
      { label: 'Average stored response body', value: '1,800 bytes' },
      { label: 'Central-service variant', value: '2 calls per request (claim, complete)' },
    ],
    steps: [
      {
        id: 'records',
        prompt: 'How many records are created per day?',
        unit: 'million records/day',
        expected: 172.8,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '2,000 per second × 86,400 seconds = 172,800,000 = **172.8 million records per day**. With 24-hour retention this is also roughly the number of live records at the average rate (slightly fewer, because retries create none), before index and row overhead.',
      },
      {
        id: 'full-bodies',
        prompt: 'How much live data is that if every record includes the response body?',
        unit: 'GB',
        expected: 345.6,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '172,800,000 × (200 + 1,800) bytes = 345,600,000,000 bytes = **345.6 GB**. Far too much to hold in memory, and a lot of churn for a table.',
      },
      {
        id: 'references',
        prompt: 'How much live data is it if records hold only a reference to the created resource?',
        unit: 'GB',
        expected: 34.6,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '172,800,000 × 200 bytes = 34,560,000,000 bytes ≈ **34.6 GB**, a tenth. The response is rebuilt from the resource on replay.',
      },
      {
        id: 'central-calls',
        prompt: 'How many calls per second would a central idempotency service receive at peak?',
        unit: 'calls/second',
        expected: 10000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '5,000 requests/second × 2 calls = **10,000 calls/second**, each on the critical path of a write somewhere in the company.',
      },
      {
        id: 'duplicates',
        prompt: 'How many duplicate requests arrive per day?',
        unit: 'million requests/day',
        expected: 2.59,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '172,800,000 × 1.5% = 2,592,000 ≈ **2.59 million per day**. Each of them would be a second execution without protection.',
      },
    ],
  },

  variants: [
    {
      id: 'library-same-db',
      title: "Library with the record in the service's own database",
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'API clients (retry on timeout)', pos: [0, 120] },
          {
            id: 'gw',
            kind: 'api-gateway',
            label: 'API gateway (requires Idempotency-Key)',
            instances: 2,
            pos: [220, 120],
          },
          { id: 'svc', kind: 'service', label: 'Payment service + idempotency library', instances: 4, pos: [440, 120] },
          {
            id: 'cache',
            kind: 'redis',
            label: 'Redis: replay fast path (optional, not authoritative)',
            instances: 3,
            pos: [660, 0],
          },
          { id: 'db', kind: 'sql-db', label: 'Service DB: business tables, idempotency_keys, outbox', pos: [660, 120] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [880, 120] },
          { id: 'provider', kind: 'external', label: 'Payment provider (derived key forwarded)', pos: [660, 240] },
          { id: 'bus', kind: 'kafka', label: 'Events', instances: 3, pos: [880, 240] },
          {
            id: 'consumer',
            kind: 'worker',
            label: 'Ledger consumer + library (inbox)',
            instances: 3,
            pos: [1100, 240],
          },
          { id: 'ledger', kind: 'sql-db', label: 'Ledger DB: postings, processed_messages', pos: [1320, 240] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [440, 360] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync', label: 'POST with Idempotency-Key' },
          { id: 'e2', from: 'gw', to: 'svc', kind: 'sync' },
          {
            id: 'e3',
            from: 'svc',
            to: 'db',
            kind: 'sync',
            label: 'one transaction: claim key, business writes, response',
          },
          { id: 'e4', from: 'svc', to: 'cache', kind: 'cache', label: 'completed responses, in-flight markers' },
          { id: 'e5', from: 'db', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e6', from: 'svc', to: 'provider', kind: 'sync', label: 'between recovery points' },
          { id: 'e7', from: 'db', to: 'bus', kind: 'cdc', label: 'outbox' },
          { id: 'e8', from: 'bus', to: 'consumer', kind: 'consume' },
          { id: 'e9', from: 'consumer', to: 'ledger', kind: 'sync', label: 'one transaction: inbox row, postings' },
          { id: 'e10', from: 'mon', to: 'svc', kind: 'observes' },
          { id: 'e11', from: 'mon', to: 'db', kind: 'observes' },
          { id: 'e12', from: 'mon', to: 'consumer', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Services that own a transactional database and perform operations where a duplicate is unacceptable. The record and the effect commit together, and no new runtime dependency is added.',
      tradeoffs:
        "Every service carries a table, a clean-up job and a library version. The library must integrate with each framework's transaction handling, in each language. Operations that call external systems still need recovery points and downstream keys. There is no single place to see all keys.",
    },
    {
      id: 'central-service',
      title: 'Central idempotency service with its own store',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'API clients', pos: [0, 120] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 2, pos: [220, 120] },
          {
            id: 'svc',
            kind: 'service',
            label: 'Business services (claim, work, complete)',
            instances: 8,
            pos: [440, 120],
          },
          { id: 'idem', kind: 'service', label: 'Idempotency service', instances: 6, pos: [660, 0] },
          {
            id: 'store',
            kind: 'nosql-db',
            label: 'Record store (conditional writes, TTL)',
            instances: 6,
            pos: [880, 0],
          },
          { id: 'db', kind: 'sql-db', label: 'Business databases', pos: [660, 240] },
          { id: 'standby', kind: 'replica', label: 'Standbys', pos: [880, 240] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'svc', kind: 'sync' },
          { id: 'e3', from: 'svc', to: 'idem', kind: 'sync', label: 'claim before, complete after' },
          { id: 'e4', from: 'idem', to: 'store', kind: 'sync', label: 'put if absent' },
          { id: 'e5', from: 'svc', to: 'db', kind: 'sync', label: 'business transaction' },
          { id: 'e6', from: 'db', to: 'standby', kind: 'replication' },
        ],
      },
      whenToPrefer:
        'Many services in many languages, some of which have no transactional database of their own because they only orchestrate calls to other systems, and a wish for one implementation with uniform behaviour and central visibility.',
      tradeoffs:
        'The record cannot commit with the business data. A crash between the business commit and "complete" leaves the record in progress although the effect exists, so after the lease expires a retry executes again unless the work is idempotent in itself. Two extra network calls per request, and a dependency shared by every write path: when it is down, protected operations have to fail closed.',
    },
    {
      id: 'gateway-dedupe',
      title: 'Gateway-level deduplication with a response cache',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'API clients', pos: [0, 120] },
          {
            id: 'gw',
            kind: 'api-gateway',
            label: 'API gateway: key lookup, response replay',
            instances: 4,
            pos: [220, 120],
          },
          { id: 'cache', kind: 'redis', label: 'Redis: keys and responses with TTL', instances: 3, pos: [440, 0] },
          { id: 'svc', kind: 'service', label: 'Business services (unchanged)', instances: 8, pos: [440, 120] },
          { id: 'db', kind: 'sql-db', label: 'Business databases', pos: [660, 120] },
          { id: 'standby', kind: 'replica', label: 'Standbys', pos: [880, 120] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'cache', kind: 'cache', label: 'SET NX, later store response' },
          { id: 'e3', from: 'gw', to: 'svc', kind: 'sync' },
          { id: 'e4', from: 'svc', to: 'db', kind: 'sync' },
          { id: 'e5', from: 'db', to: 'standby', kind: 'replication' },
        ],
      },
      whenToPrefer:
        'A quick, uniform reduction of duplicates from client retries across many endpoints where an occasional duplicate is tolerable: posting a comment, submitting a form, creating non-financial resources.',
      tradeoffs:
        'Best effort only. When a call to a service times out, the gateway cannot know whether the service committed. A Redis failover can lose keys that were already acknowledged. Internal callers and message consumers do not pass the gateway. It must not be the only protection for operations that move money.',
    },
  ],

  checks: [
    {
      id: 'durable-store',
      title: 'A durable database is part of the design',
      check: { t: 'count', sel: { kind: ['sql-db', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale:
        "The authoritative record that an operation has happened must be as durable as the operation's effect. A cache can speed up replays but cannot be that authority.",
    },
    {
      id: 'service-db',
      title: 'The component that executes the operation is connected to the database',
      check: { t: 'edge', from: { kind: ['service', 'worker'] }, to: { kind: ['sql-db', 'nosql-db', 'shard'] } },
      severity: 'required',
      rationale:
        'The handler that performs the business write is the only place where the record can be committed together with it.',
    },
    {
      id: 'store-behind-service',
      title: 'Clients reach the database only through a service',
      check: {
        t: 'all-paths-through',
        from: { kind: 'client' },
        to: { kind: ['sql-db', 'nosql-db', 'shard'] },
        through: { kind: 'service' },
      },
      severity: 'required',
      rationale:
        'The claim, the fingerprint check and the business write belong to one code path. A route to the data that skips it is unprotected.',
    },
    {
      id: 'no-direct-store',
      title: 'Clients do not access a database or cache directly',
      check: {
        t: 'no-edge',
        from: { kind: 'client' },
        to: { kind: ['sql-db', 'nosql-db', 'redis', 'replica', 'shard'] },
      },
      severity: 'anti-pattern',
      rationale:
        "A client that can read or write idempotency records can read other callers' responses or mark its own operations as done.",
    },
    {
      id: 'service-redundant',
      title: 'The protected service runs as several instances',
      check: { t: 'redundant', sel: { kind: 'service' } },
      severity: 'recommended',
      rationale:
        'A retry usually lands on a different instance from the original. Drawing several instances makes it obvious that in-memory locks or maps cannot be the mechanism.',
    },
    {
      id: 'store-redundant',
      title: 'The database has a standby or several nodes',
      check: {
        t: 'any',
        of: [
          { t: 'count', sel: { kind: ['replica', 'shard'] }, min: 1 },
          { t: 'redundant', sel: { kind: 'sql-db' } },
          { t: 'redundant', sel: { kind: 'nosql-db' } },
        ],
      },
      severity: 'recommended',
      rationale:
        'Failover is when clients time out and retry most. The records have to survive it together with the business data.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale:
        'Stuck in-progress records, a failing clean-up job and rising mismatch rates are silent until a customer is charged twice or cannot retry.',
    },
  ],

  injections: [
    {
      id: 'redis-outage',
      kind: 'redis-unavailable',
      narrative:
        "The Redis cluster used for idempotency becomes unreachable. Three kinds of user depend on it: services built on the library, where Redis is only the fast path in front of the idempotency table; a legacy refund service that keeps its keys only in Redis with SET NX; and the API gateway's best-effort deduplication for non-financial endpoints.",
      ask: 'For each of the three, say what happens to a retried request during the outage and what the correct behaviour is. Then Redis returns after a failover that lost the last seconds of writes: what does that change?',
      reference:
        "**Library services.** The fast path errors or times out. With a short timeout and a circuit breaker the request falls through to the database, where the unique key decides as it always did. Correctness is unchanged. The cost is that every duplicate now takes a database round trip and concurrent duplicates wait on the index instead of receiving an immediate 409. This is why the cache was never the authority.\n\n**Refund service.** It has no authority left and must choose. Executing without the check means a retried refund is paid twice. Rejecting with 503 means refunds are unavailable, but a request refused during the outage can be retried safely later because the client still holds its key. Keys lost in a failover are another matter (below). For money: **fail closed**. The real fix is to move the record into the refund database's transaction.\n\n**Gateway deduplication.** It lets requests through unchecked. Occasional duplicates are tolerable for those endpoints by definition. Raise an alert so the state is visible.\n\n**After the failover.** Redis replicates asynchronously, so keys acknowledged just before the failure can be missing on the promoted replica. A refund executed seconds before the outage may have no key any more, and the client's retry executes it again. This is not an exotic case: the outage itself caused the timeouts, so retries arrive exactly then. `WAIT` narrows the window without closing it. A key store with asynchronous replication cannot be the only guard for an operation that must not repeat.",
      rubric: [
        {
          id: 'library-safe',
          text: 'Shows that library-based services stay correct because the database is the authority',
          weight: 3,
          level: 'must',
        },
        {
          id: 'fail-closed',
          text: 'Fails closed for the money-moving service that has only Redis, and explains why retrying later is safe',
          weight: 3,
          level: 'must',
        },
        {
          id: 'best-effort',
          text: 'Accepts fail-open for endpoints that are explicitly best effort, and makes it visible',
          weight: 1,
          level: 'senior',
        },
        {
          id: 'lost-keys',
          text: 'Explains the loss of acknowledged keys on failover and that retries cluster around the outage',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'move-authority',
          text: 'Concludes that the authority must move into the transactional store',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Let the refund service skip the check while Redis is down, to stay available',
          why: 'The outage is causing timeouts and therefore retries. Duplicates are most likely at exactly this moment.',
        },
        {
          text: 'Fall back to an in-memory map of recent keys in each instance',
          why: 'A retry usually reaches a different instance, and a restart empties the map.',
        },
        {
          text: 'Enable an append-only file with a flush on every write and treat Redis as durable',
          why: 'That protects a restart of the same node. A failover to a replica still loses writes that were not replicated, and Redis still cannot commit together with the refund.',
        },
      ],
      studio: {
        initialState:
          'Library services use Redis as a fast path in front of their idempotency tables; a legacy refund service keeps keys only in Redis; the gateway deduplicates non-financial endpoints in Redis.',
        trigger:
          'The Redis cluster becomes unreachable, then returns after a failover that lost the last seconds of writes.',
        symptoms:
          '- Fast-path errors and breaker openings in library services, with a rise in database claim latency.\n- The refund service either errors or executes unchecked, depending on its code.\n- After the failover, a few refunds executed twice.',
        components: [
          'Idempotency library and tables',
          'Redis cluster',
          'Legacy refund service',
          'API gateway',
          'Clients retrying after timeouts',
        ],
        reasoning:
          'Which services are affected depends only on where the authority lives. Where it is the database, the cache outage costs latency; where it is Redis, every retry during and right after the outage risks a second execution, and retries cluster exactly then.',
        mitigation:
          'Fail the refund service closed with 503 during the outage; let library services fall through to the database. Failing closed protects only requests that arrive during the outage: refunds executed in the window whose keys the failover lost are found by reconciliation.',
        correction:
          "Move the refund service's authority into its database transaction (see the migration injection), and test the fall-through path with Redis stopped.",
        tradeoffs:
          'Failing closed makes refunds unavailable for the outage; failing open risks paying twice when duplicates are most likely.',
      },
    },
    {
      id: 'two-regions',
      kind: 'network-partition',
      narrative:
        "The payment service runs active-active in two regions. Each region has its own database with its own idempotency table, replicated asynchronously to the other. A client sends a payment to region West, which commits it. Then a network partition separates the regions and cuts the client's route to West, so the response is lost. The client retries with the same key and is routed to region East.",
      ask: 'What does East do with the retry? Describe the options for making this safe and what each costs. Which would you choose for payments?',
      reference:
        'East has no record of the key. It is in West, and replication is interrupted (and would lag in any case). East executes, and the customer pays twice. Nothing in East malfunctioned: its unique constraint is intact. The guarantee holds **within one consistency domain**, and the retry crossed into another. Fingerprints and retention do not help.\n\n**Options:**\n\n1. **A home region per account.** All mutating requests of an account are processed in one region. During the partition East cannot reach West and rejects the retry with 503. The cost is availability for accounts whose home is unreachable, and cross-region latency for writes from far away.\n2. **A record store that is consistent across regions**, replicated by consensus over at least three locations. A claim succeeds only with a majority, so both regions get the same answer. The cost is a cross-region round trip on every mutating request, and the minority side cannot claim at all, which is the correct behaviour. Unless the business data lives in the same store, the atomicity problem returns.\n3. **Accept and repair.** Both execute, the duplicate is detected when replication resumes, and one is reversed. That is defensible only when the effect is reversible and a brief duplicate is tolerable. Money that has left for an external bank is not easily reversed.\n\nFor payments: the home region, failing closed during the partition. This is the availability trade-off made concrete: during a partition the choice is between refusing and risking a duplicate.\n\nThe client must keep retrying with the **same** key until it gets an answer.',
      rubric: [
        {
          id: 'cause',
          text: 'Explains the duplicate: the retry reached a region that does not have the record',
          weight: 3,
          level: 'must',
        },
        {
          id: 'domain',
          text: 'States that the guarantee is bounded by a consistency domain',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'options',
          text: 'Proposes home-region routing or a claim that is consistent across regions, with costs',
          weight: 3,
          level: 'must',
        },
        {
          id: 'choice',
          text: 'Chooses refusal over a possible duplicate for payments (by home-region routing, or a consensus claim that also refuses on the minority side) and names it as an availability trade-off',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'compensate',
          text: 'Considers detect-and-compensate and limits it to reversible effects',
          weight: 1,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Replicate the idempotency table between regions faster',
          why: 'Asynchronous replication leaves a window at any speed, and a partition stops it altogether.',
        },
        {
          text: 'Have the client generate a new key when it switches region',
          why: 'Then the server cannot recognise the retry at all. The key must stay the same for the same intent.',
        },
        {
          text: 'Let East wait a few seconds for replication before it executes',
          why: 'During a partition the record never arrives. East cannot tell "new request" from "not replicated yet".',
        },
      ],
      studio: {
        initialState:
          'The payment service runs active-active in West and East, each with its own database and idempotency table, replicated asynchronously.',
        trigger:
          "West commits a payment; a partition cuts replication and the client's route to West; the client retries with the same key and reaches East.",
        symptoms:
          '- Two payments with the same idempotency key, one per region, found when replication resumes.\n- No error in either region; both unique constraints held.',
        components: [
          'Region West database',
          'Region East database',
          'Global routing',
          'Client',
          'Cross-region replication',
        ],
        reasoning:
          'Each region enforced uniqueness correctly within its own copy. The guarantee is per consistency domain, and the retry moved to another domain.',
        mitigation:
          "Route each account's writes to a home region and reject them in the other region during a partition.",
        correction:
          'A home region per account recorded with the account, or a claim in a store that is consistent across regions, plus detection of cross-region duplicates on reconnection.',
        tradeoffs:
          'Home-region routing refuses some requests during a partition; a cross-region consistent claim adds a round trip to every write.',
      },
    },
    {
      id: 'ledger-duplicates',
      kind: 'duplicate-financial-events',
      narrative:
        "The ledger service consumes `payment-captured` events from Kafka and posts each one to customer accounts. During a deployment the consumer group rebalances and a batch of events is delivered a second time. Separately, a fault in the payment service's outbox relay publishes some outbox rows twice, as two distinct Kafka records. The relay assigns the event id at the moment of publishing, so the two copies carry different event ids.",
      ask: 'Which of these duplicates does your design stop, and with which key? What would a key based on the Kafka offset, or on the event id, miss? What is your backstop if a duplicate gets through anyway?',
      reference:
        "**Redelivery after the rebalance:** the same record again. The inbox stops it. The consumer inserts the message key into `processed_messages` under a unique constraint **in the same database transaction** as the postings. The second delivery violates the constraint, nothing is posted, and the offset is committed. If the inbox were in a different store, or written in a separate transaction, a crash between the two writes would bring the duplicate or a lost posting back.\n\n**Republished rows:** a different offset and, here, a different event id. A key of partition and offset misses them. A key of event id misses them as well, because the id was created per publish. Only a key taken from the **business identity** catches them: a payment can have several partial captures, so the key is the business operation, `(payment_id, operation_id)`, where the operation id is assigned when the capture is recorded. The event id should be assigned where the business fact is created, in the outbox row and in the same transaction as the payment, not at publish time.\n\n**What Kafka does and does not do:** the idempotent producer (`enable.idempotence`, the default since Kafka 3.0) removes duplicates caused by the producer's own retries. It knows nothing about a relay that sends the same row twice. Transactions make consuming and producing within Kafka atomic; the ledger database is outside them.\n\n**Retention:** inbox rows cannot expire after a day if events can be replayed from a topic that keeps a week. For a ledger the cheapest permanent backstop is a unique constraint on the posting itself: source system plus source reference.\n\n**Detective control:** reconcile payments against ledger postings daily, and alert on inbox conflicts, since a spike shows that something upstream is producing duplicates.",
      rubric: [
        {
          id: 'inbox-tx',
          text: 'Deduplicates in the consumer with a record committed in the same transaction as the postings',
          weight: 3,
          level: 'must',
        },
        {
          id: 'business-key',
          text: 'Uses a key from the business identity and explains what offsets and publish-time ids miss',
          weight: 3,
          level: 'must',
        },
        {
          id: 'kafka-limits',
          text: 'States the limits of the idempotent producer and of Kafka transactions',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'retention',
          text: 'Aligns retention with the replay horizon, or adds a permanent unique constraint in the ledger',
          weight: 2,
          level: 'senior',
        },
        { id: 'reconcile', text: 'Adds reconciliation as an independent detective control', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        {
          text: 'Enable exactly-once semantics in Kafka and remove the inbox',
          why: "It covers reads and writes inside Kafka. The relay's double publish is two valid records, and the ledger database is not part of a Kafka transaction.",
        },
        {
          text: 'Deduplicate on topic, partition and offset',
          why: 'A republished event has a new offset, and offsets also change when a topic is recreated or mirrored to another cluster.',
        },
        {
          text: 'Check with a SELECT whether the posting exists before inserting it',
          why: 'Two consumers that overlap during a rebalance both see nothing and both insert. Only a unique constraint arbitrates.',
        },
      ],
      studio: {
        initialState:
          'The ledger consumes payment-captured events and records processed messages in an inbox table in the same transaction as the postings.',
        trigger: 'A rebalance redelivers a batch; a relay bug publishes some outbox rows twice with new event ids.',
        symptoms:
          '- Inbox conflicts during the rebalance (stopped duplicates).\n- A few accounts posted twice for one capture, with two different event ids.',
        components: ['Outbox relay', 'Kafka', 'Ledger consumer', 'Inbox table', 'Ledger postings'],
        reasoning:
          'The redelivery carried the same id and was stopped; the republished rows did not, because the id was made at publish time. The key must come from the business fact, not from the transport.',
        mitigation:
          'Reverse the duplicate postings with correcting entries, and deduplicate on the payment id and the operation id.',
        correction:
          "Assign event ids in the outbox row, add a unique constraint on the posting's source reference, and reconcile payments against postings daily.",
        tradeoffs:
          'A permanent unique constraint in the ledger costs an index forever and needs no retention decision; an inbox with retention is cheaper and must outlive the longest replay.',
      },
    },
    {
      id: 'replica-lookup',
      kind: 'replication-lag',
      narrative:
        'To take load off the primary, a team changed the library\'s configuration so that the lookup "does this key exist?" runs on a read replica; only the insert of a new record goes to the primary. Under load the replica lags by two seconds. A mobile client with a one-second timeout retries a payment. The retry arrives 1.2 seconds after the original, which has already committed.',
      ask: 'What does the retry see, and what happens next? State the rule that this change violated, and say what the same rule means for a key-value store with eventually consistent reads or with replication between regions.',
      reference:
        'The replica does not have the record yet, so the lookup answers "new". What follows depends on whether the insert is still protected:\n\n- If the insert on the primary runs under the unique key, it conflicts and the duplicate is recognised late. That is safe only if the code handles the conflict by reading the record **from the primary** and replaying, and not by returning an error.\n- If business work starts before the insert, or the insert became an upsert, the payment executes twice.\n\nSo at best the replica lookup gained nothing, because the primary decides anyway, and at worst it created a duplicate.\n\n**The rule:** check and claim are **one atomic write against the authoritative copy**. "Read, decide, write" is a race even without replicas, because two concurrent requests can both read "absent". Lag widens the window from microseconds to seconds, and retries arrive inside that window by nature: the typical retry delay is a client timeout.\n\nThe load argument does not hold either. The claim adds one row to a transaction that already writes on the primary.\n\n**Key-value stores:** a conditional write, put-if-absent, is evaluated by the store against its authoritative state and is the right claim. An eventually consistent read followed by an unconditional put is the same bug. Where tables are replicated between regions asynchronously, a conditional put is checked only against the local copy, so two regions can both succeed. That needs a single write region per key or a strongly consistent multi-region mode.',
      rubric: [
        {
          id: 'miss',
          text: 'Explains that the replica lookup misses a record that was just committed',
          weight: 2,
          level: 'must',
        },
        {
          id: 'rule',
          text: 'States the rule: an atomic check-and-claim on the authoritative store, never check-then-act',
          weight: 3,
          level: 'must',
        },
        {
          id: 'race',
          text: 'Notes that the race exists without lag and that retry timing matches the lag window',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'conflict-path',
          text: 'Handles the insert conflict by replaying from the primary',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'kv',
          text: 'Transfers the rule to conditional writes and to multi-region replication',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Hold retried requests for longer than the typical lag before processing them',
          why: 'Lag has no upper bound, and the server cannot know that a request is a retry before it has looked the key up.',
        },
        {
          text: 'Read the replica first and ask the primary only on a miss',
          why: 'Almost every request is a first request and therefore a miss. Nearly all requests would read twice, and the primary is not relieved.',
        },
        {
          text: 'Make replication synchronous so that replicas are never behind',
          why: 'Ordinary synchronous commit waits until the standby has the log, not until queries on it can see the change. Even the stricter apply-level setting leaves the check-then-act race.',
        },
      ],
      studio: {
        initialState:
          'The library looks up keys on a read replica to save load on the primary; inserts go to the primary.',
        trigger:
          'Under load the replica lags by two seconds, and a client with a one-second timeout retries a committed payment.',
        symptoms:
          '- Unique-constraint errors on the primary surfacing as 500s, or duplicate payments where the insert became an upsert.\n- The duplicates correlate with replica lag.',
        components: ['Idempotency library', 'Primary database', 'Read replica', 'Mobile client'],
        reasoning:
          'Check-then-act is a race even without replicas; reading a lagging copy widens it to the size of a typical retry delay.',
        mitigation:
          'Revert the lookup to the primary and handle insert conflicts by reading the record from the primary and replaying.',
        correction:
          'Keep claim and check as one conditional insert in the library, not configurable, with a test of concurrent same-key requests.',
        tradeoffs:
          'A replica read is cheaper than a primary read, but almost every request is a first request that writes on the primary anyway, so the saving is small and the cost is a race.',
      },
    },
    {
      id: 'authority-migration',
      kind: 'incompatible-migration',
      narrative:
        'The legacy refund service keeps idempotency keys only in Redis (SET NX with 24-hour expiry). The team adopts the library, which records keys in the refund database in the same transaction as the refund. The deploy switches instances one by one over 20 minutes. During the rollout, a client retries a refund that an old instance had executed and recorded in Redis an hour earlier; the retry reaches a new instance, which checks only the database table, finds nothing, and pays the refund again.',
      ask: 'Why did the new instance pay again? Design the migration of idempotency authority from Redis to the database: what each instance checks during the transition, how long the transition lasts, how you verify it, and how you roll back.',
      reference:
        "**The new instance looked in the new authority only.** Keys created before the switch exist only in Redis, and they remain valid for retries for 24 hours. A migration of idempotency authority has to honour the old records for the whole retention period.\n\n**A safe migration:**\n\n1. **Dual write first:** release a version that still decides with Redis but also inserts the record into the database table in the refund's transaction. Old and new instances agree, because Redis still decides; a conflict on the table insert is treated as a duplicate.\n2. **Wait one retention period** (24 hours) after the last instance runs this version. From then on every key that a client may still retry exists in the database.\n3. **Switch authority:** release a version that decides with the database (claim in the transaction) and still writes the key to Redis with a plain `SET NX` (not as a decision), so that instances still deciding with Redis during the rollout see its keys; during a further overlap it also refuses a key found in Redis, which keeps mixed versions and a rollback safe. Redis becomes the optional fast path.\n4. **Remove the Redis check** after another retention period. By construction there should be no Redis-only hits; the check exists for mixed versions and rollback.\n\n**Verification:** compare, per hour, keys found in Redis and in the table; count requests where the two disagree; both should reach zero before each step. A test retries a refund made by the old version against the new one.\n\n**Rollback:** before step 3, rolling back loses nothing, because Redis was still deciding. After step 3, rolling back to Redis-only reopens the failover gap, and keys created only in the table are unknown to old instances, so rollback must keep writing both until the rollback is itself one retention period old.\n\nThe general rule: **records that answer retries are a contract with clients for the length of the retention period.** Changing where they live is a data migration, not a code change.",
      rubric: [
        {
          id: 'old-records',
          text: 'Explains that keys in the old store remain valid for retries for the whole retention period',
          weight: 3,
          level: 'must',
        },
        {
          id: 'dual-write-wait',
          text: 'Honours every old-store key for the full retention period by some mechanism (dual write and wait, reading both stores, or a backfill under a freeze) and says how it knows the old keys are exhausted',
          weight: 3,
          level: 'must',
        },
        {
          id: 'verify-agreement',
          text: 'Verifies agreement between the stores before each step',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'rollback-window',
          text: 'States what a rollback can lose after the authority has moved',
          weight: 2,
          level: 'staff',
        },
      ],
      wrongTurns: [
        {
          text: 'Copy all current Redis keys into the table at the moment of the switch',
          why: 'Keys created during the copy are missed, and instances still on the old version keep creating Redis-only keys while the copy runs.',
        },
        {
          text: 'Switch all instances at once to avoid the mixed state',
          why: 'The mixed state in time remains: keys created before the switch are still in Redis only, and retries for them arrive for 24 hours.',
        },
        {
          text: 'Shorten retention to one hour during the migration',
          why: 'Retention is a promise to clients about how long a retry is safe. Shortening it silently turns legitimate retries into second executions.',
        },
      ],
      studio: {
        initialState:
          'Refund instances decide with Redis SET NX; keys expire after 24 hours; Redis replicates asynchronously.',
        trigger:
          'A rolling deploy switches instances to the library, which checks only the database table, while retries of refunds made by old instances keep arriving.',
        symptoms:
          '- Refunds paid twice, all for keys first seen before the deploy.\n- The new version logs no conflicts for those keys, since the table has never seen them.',
        components: [
          'Old refund instances',
          'New refund instances with the library',
          'Redis',
          'Refund database',
          'Clients',
        ],
        reasoning:
          'Duplicates only for keys created before the switch point at the transition, not at the mechanism. The invariant is that a retry within retention finds its key, wherever it was first recorded.',
        mitigation:
          'Stop the rollout, and make new instances check Redis as well as the table until one retention period has passed.',
        correction:
          'A migration in four steps: dual write, wait one retention period, switch authority with a Redis check kept, then remove it; agreement metrics between the stores.',
        tradeoffs:
          'The migration takes at least two days instead of 20 minutes; a faster one trades correctness for retries that clients are entitled to make.',
      },
    },
  ],

  followUps: [
    {
      prompt:
        'Which outcomes should be stored and replayed, and which should release the key so that a retry executes again?',
      difficulty: 'advanced',
      keyPoints: [
        'Final outcomes are stored: success, and definitive business rejections; a new attempt after a rejection is a new operation with a new key',
        'Transient failures (timeouts, dependency errors, load shedding) roll back and release the key, otherwise one bad moment blocks the operation for the whole retention period',
        'Requests rejected before execution starts, such as failed authentication or malformed input, need no record',
        'An unknown outcome in a multi-step operation is not released: it stays in progress and is resumed, because part of the effect may exist',
        'The contract for clients is "same key means same intent", and it must be documented',
      ],
    },
    {
      prompt:
        'A payment handler must call an external provider between two local database writes. Walk through every crash point and show that, with a provider that deduplicates on the key, a retry with the same key never charges twice and never loses the payment.',
      difficulty: 'expert',
      keyPoints: [
        'Transaction 1 claims the key as in progress and creates the payment as pending with a recovery point; a crash before its commit leaves nothing, and the retry starts fresh',
        'The provider is called with a key derived deterministically from the original; a crash before, during or after the call leads the retry to repeat the call, which the provider executes once as long as the key is within its retention and the parameters are identical',
        'Transaction 2 stores the provider result, marks the payment captured, stores the response and completes the record; a crash before its commit repeats the provider call harmlessly',
        'A retry takes over only after the lease expired and with a conditional update on a lock token, and every local commit checks the token, so two executors cannot both commit progress; a former owner may still repeat the provider call, which the derived key makes harmless',
        'If the provider offers no idempotency, query it by your own reference before re-sending; if the outcome cannot be determined, stop and hand over to reconciliation',
      ],
    },
    {
      prompt:
        'A new team builds a service that only orchestrates calls to three external systems and has no database. Should it use the library, the central service, or neither?',
      difficulty: 'advanced',
      keyPoints: [
        'With no database, there is no business transaction for the library to join; adding one only for idempotency records gives it one, which is often the simplest answer',
        'The central service fits here better than anywhere: there is no local effect to commit atomically, only downstream calls',
        'Either way each downstream call needs its own key derived from the original, and the downstream systems must deduplicate on it',
        'Where a downstream system cannot deduplicate or be queried, no idempotency record makes the call safe; it needs reconciliation',
        "The record's in-progress state needs a lease and a lock-token check on every record update, so a former owner's progress is rejected; its downstream calls may still repeat, which the derived keys make harmless",
      ],
    },
    {
      prompt:
        'Before the library is adopted widely, the platform lead asks you to walk through its operational readiness. Answer the questions they will ask.',
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means replay, conflict and mismatch rates near their baselines, no in-progress records past their lease, and clean-up keeping the oldest record near the retention target',
        "Safe to degrade: the Redis fast path, replay latency; never violated: a key executes twice within retention, a caller receives another caller's response",
        'Most important failures: a lost fast path, a lookup moved to a replica, a clean-up job deleting early, a retry crossing regions, a migration of authority',
        'Access: keys scoped to the authenticated caller, lookup after authorisation, stored responses treated as business data',
        'Recovery: records are restored with the business data from the same backup, so they stay consistent with each other',
        'Rollout: the library is versioned, rolled out service by service, with its version reported per service',
        'Cost is mostly organisational (adoption and upgrades in every service); storage is controlled by storing references, not bodies',
      ],
    },
  ],
  references: [
    {
      title: 'IETF draft: The Idempotency-Key HTTP Header Field',
      url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/',
      kind: 'spec',
    },
    {
      title: 'Stripe API reference: Idempotent requests',
      url: 'https://docs.stripe.com/api/idempotent_requests',
      kind: 'official',
    },
    {
      title: 'Brandur Leach: Implementing Stripe-like Idempotency Keys in Postgres',
      url: 'https://brandur.org/idempotency-keys',
      kind: 'article',
    },
    {
      title: 'PostgreSQL documentation: INSERT (ON CONFLICT clause)',
      url: 'https://www.postgresql.org/docs/current/sql-insert.html',
      kind: 'official',
    },
    {
      title: 'Redis documentation: WAIT command (consistency caveats)',
      url: 'https://redis.io/docs/latest/commands/wait/',
      kind: 'official',
    },
    {
      title: 'Martin Kleppmann, Designing Data-Intensive Applications',
      kind: 'book',
      locator: 'Chapter 12, "The End-to-End Argument for Databases"',
    },
  ],
  studio: {
    statements: [
      {
        id: 'replay',
        kind: 'requirement',
        category: 'behaviour',
        text: 'A retry of a completed request with the same key and payload receives the stored outcome and is not executed again.',
      },
      {
        id: 'mismatch',
        kind: 'requirement',
        category: 'behaviour',
        text: 'The same key with a different payload is rejected.',
      },
      {
        id: 'in-progress',
        kind: 'requirement',
        category: 'behaviour',
        text: 'A duplicate that arrives while the first request is running is not executed.',
      },
      {
        id: 'transient-retry',
        kind: 'requirement',
        category: 'behaviour',
        text: 'A request that failed transiently can be retried with the same key and executes.',
      },
      {
        id: 'consumers',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Message consumers get the same protection, keyed by a business identifier.',
      },
      {
        id: 'caller-scope',
        kind: 'requirement',
        category: 'security',
        text: 'Keys and stored responses are scoped to the authenticated caller.',
      },
      {
        id: 'overhead',
        kind: 'requirement',
        category: 'latency',
        text: 'The capability adds at most a few milliseconds per request and is no less available than the service it protects.',
      },
      {
        id: 'no-external-fix',
        kind: 'exclusion',
        category: 'behaviour',
        text: 'Making an external system idempotent when it offers no support, and detecting duplicates that carry no key, are out of scope.',
      },
      {
        id: 'volume',
        kind: 'assumption',
        category: 'traffic',
        text: '2,000 mutating requests per second on average and 5,000 at peak, 1.5% of them retries, records kept 24 hours.',
      },
      {
        id: 'replay-horizon',
        kind: 'assumption',
        category: 'recovery',
        text: 'Unresolved: nobody has stated how far back message consumers may replay. Retention of inbox records depends on it.',
      },
      {
        id: 'two-languages',
        kind: 'constraint',
        category: 'other',
        text: 'Adopting services are written in Java and Python, most with their own PostgreSQL database.',
      },
    ],
    invariants: [
      'Within its retention period and consistency domain, one key executes at most once. A single conditional insert under a unique constraint on the authoritative store claims it.',
      'The record and the business effect commit together, or the operation is resumable. The library runs the handler inside the transaction that claims the key; multi-step operations use recovery points.',
      "A replay never returns another request's outcome. The fingerprint covers every input that changes the request's meaning, and keys are scoped to the caller.",
      'In a single-transaction operation, transient failures do not consume a key: they roll back with the transaction and release it. A timeout of an external call in a multi-step operation stays in progress and is resumed.',
      'At most one executor commits progress on an in-progress operation: a takeover is a conditional update on a lock token, and every local commit checks it. The token does not stop a former owner from repeating an external call; the derived downstream key makes that repeat harmless.',
      'A cache never decides that a request may execute; it may only refuse early (409) or accelerate a replay. A miss or an outage falls through to the database.',
    ],
    workflows: [
      {
        title: 'A request in one transaction',
        steps: [
          'The middleware authenticates the caller and computes the fingerprint.',
          'It opens a transaction and inserts the key with ON CONFLICT DO NOTHING.',
          'If a row was inserted, the handler does its writes in the same transaction, the response is stored, and the transaction commits.',
          'If no row was inserted, the existing record is read from the primary: the same fingerprint replays, a different one answers 422.',
          'A concurrent second insert waits on the unique index and then either replays (first committed) or executes (first rolled back).',
        ],
      },
      {
        title: 'A multi-step operation with an external call',
        steps: [
          'Transaction 1 claims the key as in progress with a lease, a lock token and the first recovery point.',
          'The external system is called with a key derived deterministically from the original.',
          'Transaction 2 records the result and the next recovery point, checking the lock token.',
          'The last transaction stores the response and marks the record completed.',
          'A retry after the lease expired takes over by conditional update on the token and resumes from the recovery point.',
        ],
      },
      {
        title: 'A consumer processing a redelivered message',
        steps: [
          'The consumer derives the message key from the business identity (for example payment id and operation id).',
          'It inserts the key into its processed-messages table and applies the effect in one transaction.',
          'A redelivery conflicts on the unique key; nothing is applied and the offset is committed.',
        ],
      },
    ],
    decisions: [
      {
        id: 'library-or-service',
        topic: 'A library in each service, a central service, or deduplication at the gateway',
        considerations:
          "The forces are many services in two languages, operations where a duplicate is unacceptable, and a platform team that wants one implementation.\n\nA sound record weighs:\n\n- **A library** with the record in each service's database: atomic with the effect, no new dependency, organisational cost of adoption and upgrades.\n- **A central service:** one implementation and central visibility, two extra calls per write and no atomicity with the effect.\n- **Gateway deduplication:** cheapest to roll out, best effort only.\n\nIt is legitimate to use different answers for different operations, and to say which operations need none (naturally idempotent writes, business unique constraints).\n\n**Reversibility:** a library is easy to stop adopting; a central service becomes a dependency that is hard to remove. **Validate** with crash tests at each point between claim and completion. **Reconsider** a central service when many services have no database of their own.",
        rubric: [
          {
            id: 'atomicity',
            text: 'Decides by whether the record can commit with the effect',
            weight: 3,
            level: 'must',
          },
          {
            id: 'per-operation',
            text: "Matches the mechanism to the operation's tolerance of duplicates",
            weight: 2,
            level: 'senior',
          },
          {
            id: 'org-cost',
            text: 'Accounts for the organisational cost of each option',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'retention-and-storage',
        topic: 'How long records live and what they store',
        considerations:
          "The forces are clients that retry for up to a day, consumers that may replay for longer, and 173 million records a day.\n\nA sound record weighs retention by the longest retry horizon (24 hours for API clients, the topic retention for consumers), storing the response body or only a reference (about 346 GB against about 35 GB live), and a permanent business unique constraint instead of expiring records where one exists.\n\n**Reversibility:** retention can be lengthened safely; shortening it breaks a promise to clients. **Validate** by retrying after the retention boundary in a test and checking the documented behaviour. **Reconsider** when a consumer's replay horizon changes.",
        rubric: [
          {
            id: 'horizon',
            text: 'Derives retention from the retry and replay horizons',
            weight: 3,
            level: 'must',
          },
          {
            id: 'reference',
            text: 'Stores a reference instead of the body where the response can be rebuilt',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'business-constraint',
            text: 'Prefers a business unique constraint where one exists',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'multi-region',
        topic: 'What the guarantee means across regions',
        considerations:
          'The forces are a service running in two regions, asynchronous replication between them, and retries that may land in either.\n\nA sound record weighs a home region per account (refuse during a partition), a claim in a store consistent across regions (a cross-region round trip per write), and accept-and-repair for reversible effects only.\n\n**Reversibility:** home-region routing can be introduced per account; a consensus store is a larger commitment. **Validate** by partitioning the regions in a test and retrying across them. **Reconsider** when the business accepts refusal during partitions, or when latency budgets allow a cross-region claim.',
        rubric: [
          {
            id: 'domain',
            text: 'States that the guarantee holds per consistency domain',
            weight: 3,
            level: 'must',
          },
          {
            id: 'choice-cost',
            text: 'Chooses an option and names its availability or latency cost',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'reversible-only',
            text: 'Limits accept-and-repair to reversible effects',
            weight: 2,
            level: 'staff',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-atomic-boundary',
        text: 'The design places the record where it commits atomically with the effect, or shows exactly which crash point produces a duplicate or a stuck key otherwise',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-atomic-claim',
        text: 'Check and claim are one conditional write on the authoritative store, never read-then-write',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-limits',
        text: 'The guarantee is stated with its limits: retention, consistency domain, and calls to other systems that need their own keys',
        weight: 2,
        level: 'must',
      },
      {
        id: 'j-scope',
        text: 'Keys are scoped to the caller and checked after authorisation, and stored responses are treated as business data',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-independent-check',
        text: 'An independent detector or reconciliation exists, so the mechanism is not the only witness of its own correctness',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-not-everywhere',
        text: 'The design names operations that need no idempotency record because they are naturally idempotent or have a business unique constraint',
        weight: 2,
        level: 'staff',
      },
    ],
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims', 'references', 'rubric'],
    fingerprint: '2f06d82225b03f34',
    limitations:
      'Part 7A enrichment. An independent model read the whole design against primary docs (IETF Idempotency-Key draft, Stripe, PostgreSQL unique checks, Redis WAIT, DynamoDB TTL, transactions and global tables), recomputed the capacity steps and re-checked its fixes. Concurrent claims reproduced in docs/verification/part7a. Cross-design pass fixes verified. No human review.',
  },
})
