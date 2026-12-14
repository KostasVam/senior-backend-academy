import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-double-entry-ledger',
  title: 'Double-entry ledger service',
  summary:
    'Build the system of record for money movement: immutable balanced journal entries, balances that are always explainable from them, and enough write throughput on hot accounts without weakening any invariant.',
  difficulty: 'expert',
  tags: ['ledger', 'double-entry', 'immutability', 'idempotency', 'hot-accounts', 'strong-consistency', 'audit'],
  relatedModules: ['financial', 'databases', 'distributed-systems', 'concurrency'],
  estimatedMinutes: 90,

  sections: {
    problem: {
      brief:
        'A payments company keeps customer wallets, merchant balances, fee income and several internal clearing accounts. Until now each product team tracked money in its own tables, and the numbers do not agree with each other or with the bank.\n\nDesign a ledger service that becomes the single system of record for money movement. Other services (payments, transfers, payouts, interest) post to it; finance, support and auditors read from it. It must be impossible to post an unbalanced movement, impossible to change history, and possible to say what any account\'s balance was at any moment and why.',
      prompts: [],
      reference:
        'A ledger is a small domain with hard guarantees. The core model, accounts, entries and lines, fits on a napkin. The design effort goes into four tensions: balances that are fast to read yet provably equal to the sum of their entries; strict serialization per account yet thousands of postings per second on a few hot accounts; an append-only history yet the need to correct mistakes; and strong consistency for writes yet cheap, scalable reads for statements. A strong answer names the invariants first and then shows that each scaling technique preserves them.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements and the accounting rules the service must enforce.',
      prompts: [
        'What does a posting consist of, and what makes one valid?',
        'How are mistakes corrected?',
        'Which questions must the ledger be able to answer about the past?',
      ],
      reference:
        '- **Post a journal entry:** two or more lines, each a debit or a credit of a positive amount to one account, applied atomically. For each currency in the entry, total debits equal total credits.\n- **Accounts** have a type (asset, liability, equity, revenue, expense), a normal balance side, one currency, a status, and optionally a constraint such as "may not go below zero".\n- **Idempotent posting** on a caller-supplied key that identifies the business operation.\n- **Corrections by reversal:** a new entry that mirrors the original and links to it. Entries and lines are never updated or deleted.\n- **Balances:** current balance of an account; balance as of a past moment; optionally held and available amounts.\n- **Statements:** the lines of an account in a date range, in a stable order, paginated.\n- **Audit:** who posted each entry, when, from which source system, with which business reference.\n- A **change stream** of posted entries for reporting, reconciliation and notifications.\n\nOut of scope unless asked: deciding *whether* a payment should happen, currency conversion pricing, the general-ledger reporting warehouse, tax.',
      rubric: [
        { id: 'balanced', text: 'Defines an entry as atomic lines whose debits equal credits per currency', weight: 3, level: 'must' },
        { id: 'immutable', text: 'States that entries are immutable and corrections are new reversing entries', weight: 3, level: 'must' },
        { id: 'idempotent', text: 'Requires idempotent posting on a business key', weight: 2, level: 'must' },
        { id: 'point-in-time', text: 'Includes balance as of a past moment and stable statements', weight: 2, level: 'senior' },
        { id: 'constraints', text: 'Includes per-account balance constraints as a ledger responsibility', weight: 1, level: 'senior' },
        { id: 'boundary', text: 'Keeps business decisions out of the ledger: it records and enforces invariants, it does not orchestrate', weight: 2, level: 'staff' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements. Be explicit about which guarantees are invariants and which are service levels.',
      prompts: ['Which properties must hold after every single transaction?', 'What consistency do writers need, and what can readers accept?', 'How long is data kept, and how is tampering detected?'],
      reference:
        '**Invariants** (hold after every commit, verified continuously):\n\n- Every entry balances per currency.\n- Posted entries and lines never change.\n- An account\'s balance equals the sum of its lines.\n- A constrained account never violates its constraint.\n- One idempotency key produces at most one entry.\n\n**Service levels:**\n\n- **Consistency:** postings are serializable per account and durable before they are acknowledged. A balance used to make a decision is never stale.\n- **Durability:** no acknowledged entry is lost (recovery point objective zero); recovery within minutes.\n- **Throughput and latency:** around a thousand entries per second at peak, a few accounts appearing in most of them; posting p99 under 100 ms.\n- **Reads:** statements and reports may lag by seconds if the response says as of when.\n- **Retention:** seven to ten years or more, according to regulation; the history must be tamper-evident.\n- **Exact arithmetic:** integer minor units or fixed-point decimals, never binary floating point.',
      rubric: [
        { id: 'invariants-listed', text: 'Lists the ledger invariants explicitly and separately from performance goals', weight: 3, level: 'must' },
        { id: 'strong-writes', text: 'Requires serializable, durable writes and non-stale balances for decisions', weight: 3, level: 'must' },
        { id: 'stale-reads-ok', text: 'Allows bounded staleness for statements and reports, labelled as such', weight: 2, level: 'senior' },
        { id: 'retention-tamper', text: 'Covers long retention and tamper evidence', weight: 1, level: 'senior' },
        { id: 'continuous-verification', text: 'Says invariants are checked continuously by an independent process, not only assumed', weight: 2, level: 'staff' },
      ],
    },
    workload: {
      brief:
        'Assume: 10 million journal entries per day, three lines per entry on average, a peak of ten times the daily average, 50 million accounts, and one fee-income account that receives a line in almost every entry. Balance reads outnumber postings about twenty to one.',
      prompts: ['How is write load distributed across accounts?', 'What do the two kinds of read (balance check, statement) need?', 'How does the data grow?'],
      reference:
        'The overall write rate is moderate, but its distribution is extreme: tens of millions of customer accounts each see a few postings per day, while a handful of internal accounts (fee income, provider clearing, a large merchant) appear in a large share of all entries. Any design that serializes postings per account by locking makes those accounts the throughput ceiling for the whole service.\n\nReads split in two: point reads of one balance, which are frequent, tiny and often feed a decision, and range reads of lines for statements and reports, which are large, sequential and tolerant of slight staleness. Data only grows: nothing is ever deleted, so time-based partitioning and archival are part of the design from the first day.',
      rubric: [
        { id: 'skew', text: 'Identifies hot internal accounts as the defining feature of the write workload', weight: 3, level: 'must' },
        { id: 'read-kinds', text: 'Separates point balance reads from range reads and their different freshness needs', weight: 2, level: 'senior' },
        { id: 'append-only-growth', text: 'Notes unbounded append-only growth and plans partitioning from the start', weight: 1, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Estimate the load, and in particular the ceiling that a single hot account imposes. Work through the steps below.',
      prompts: ['Which number shows that the average write rate is not the problem?', 'What does the hot-account ceiling imply for the data model?'],
      reference:
        'About 1,157 entries per second at peak and about 3.3 TB of journal per year are well within a single relational primary with partitioned tables. The decisive number is the hot-row ceiling: if each posting holds a balance row lock for 2 ms, one account can take at most 500 postings per second, less than half of what the fee account receives at peak. The average rate says "one database is enough"; the hot-account rate says "not if every line locks a balance row". That is the argument for treating hot, unconstrained accounts differently from customer accounts.',
      rubric: [
        { id: 'method', text: 'Derived peak rate and yearly storage from the givens', weight: 2, level: 'must' },
        { id: 'lock-ceiling', text: 'Computed the per-account ceiling from lock hold time and compared it with the hot account\'s rate', weight: 3, level: 'senior' },
        { id: 'conclusion', text: 'Concluded that hot accounts need a different mechanism, not that the whole ledger needs sharding', weight: 2, level: 'staff' },
      ],
    },
    api: {
      brief: 'Define the posting and query API. Show an example entry and say how the service answers a repeated request and a rejected one.',
      prompts: ['What does a posting request contain?', 'What is the idempotency key, and who chooses it?', 'How does a reader ask for a balance in the past, and what does the response say about freshness?'],
      reference:
        '```\nPOST /v1/entries                      Idempotency-Key: payment:pay_8841:capture\n{ "effectiveDate": "2026-03-14",\n  "reference": { "type": "payment", "id": "pay_8841" },\n  "description": "Card payment, order 771",\n  "lines": [\n    { "account": "wallet:cust_1001",     "direction": "DEBIT",  "amountMinor": 10000, "currency": "EUR" },\n    { "account": "payable:merchant_52",  "direction": "CREDIT", "amountMinor": 9700,  "currency": "EUR" },\n    { "account": "income:fees",          "direction": "CREDIT", "amountMinor": 300,   "currency": "EUR" } ] }\n-> 201 { "entryId": "...", "postedAt": "...", "position": 88213377 }\n-> 422 UNBALANCED | UNKNOWN_ACCOUNT | CURRENCY_MISMATCH\n-> 409 INSUFFICIENT_FUNDS (nothing posted)\n\nPOST /v1/entries/{id}/reversal         Idempotency-Key\nGET  /v1/accounts/{id}/balance[?asOf=2026-03-01T00:00:00Z]\n     -> { "balanceMinor": ..., "currency": "EUR", "asOfPosition": 88213377 }\nGET  /v1/accounts/{id}/lines?from=&to=&cursor=\n```\n\n(The customer wallet is a liability of the company, so paying out of it is a debit; the merchant payable and fee income are credited.)\n\n**Idempotency:** the caller derives the key from the business operation, not from the HTTP attempt. A repeat with the same key and the same content returns the original entry. The same key with different content is rejected and alerts, because it means the caller has a bug.\n\n**Position:** each response carries the commit position it reflects. A reader that just posted can ask a replica-backed endpoint to wait until it has reached that position.\n\nA batch endpoint that accepts many independently keyed entries is worth adding for bulk producers such as interest accrual.',
      rubric: [
        { id: 'lines-in-request', text: 'A posting carries all its lines in one request and is applied atomically', weight: 3, level: 'must' },
        { id: 'business-key', text: 'The idempotency key identifies the business operation and is chosen by the caller', weight: 2, level: 'must' },
        { id: 'mismatch', text: 'Rejects the same key with different content', weight: 1, level: 'senior' },
        { id: 'rejections', text: 'Distinguishes validation errors from business rejections such as insufficient funds', weight: 1, level: 'senior' },
        { id: 'position', text: 'Exposes a position or timestamp so readers can reason about freshness', weight: 2, level: 'staff' },
      ],
    },
    dataModel: {
      brief: 'Design the tables. Decide whether an account balance is stored or computed, and show which database mechanisms enforce each invariant.',
      prompts: [
        'Balance as a maintained row, or computed from entries: what does each give and cost?',
        'How is immutability enforced, beyond convention?',
        'How do you answer "balance as of time T" efficiently?',
        'Which two notions of time does an entry carry?',
      ],
      reference:
        '**Tables**\n\n- `accounts`: id, type, normal side, currency, status, optional minimum balance.\n- `journal_entries`: id, **unique idempotency key**, effective date, posted-at timestamp, source, business reference, description, posted by, optional `reverses_entry_id` (**unique**, so an entry is reversed at most once).\n- `journal_lines`: entry id, line number, account id, direction, `amount_minor > 0`, currency, and for ordinary accounts a per-account sequence number and `balance_after`.\n- `account_balances`: account id, balance, last sequence. One row per account.\n- `balance_snapshots`: account id, as-of position, balance. Written periodically.\n\n**Stored or computed balance?**\n\n- *Computed* (`SUM` over lines): one source of truth and nothing to drift, but each read costs time proportional to history, and there is no row to lock when a constraint must be checked.\n- *Maintained in the same transaction* as the lines: constant-time reads and a natural place to enforce "not below zero" with a conditional update, at the price of a contended row on busy accounts and a derived value that must be verified against the journal.\n\nA sound combination: maintain the balance row transactionally for accounts that have a constraint or are read often (customer and merchant accounts); for hot accounts with no constraint, only append lines and derive the balance from the latest snapshot plus the lines after it. In every case the journal is the truth and the balance is a cache that is continuously checked.\n\n**Enforcement**\n\n- Balanced entries: validated in the service and again in the database (a deferred constraint trigger or a posting procedure) so that no code path can skip it.\n- Immutability: the application role has `INSERT` and `SELECT` on journal tables and no `UPDATE` or `DELETE`.\n- No overdraft: `UPDATE account_balances SET balance = balance - :amt WHERE account_id = :id AND balance - :amt >= :minimum`; zero rows means rejection.\n- Deadlock avoidance: balance rows are touched in ascending account-id order.\n\n**Point in time:** for an ordinary account, the `balance_after` of its last line at or before T, found by one index lookup. Otherwise the nearest earlier snapshot plus the sum of later lines up to T.\n\n**Two times:** `posted_at` (when the ledger recorded it) and `effective_date` (the business date it belongs to). They differ for backdated and late postings, and reports must say which one they use.',
      rubric: [
        { id: 'entries-lines', text: 'Models entries and lines separately, with positive amounts and an explicit direction', weight: 2, level: 'must' },
        { id: 'balance-decision', text: 'Compares stored and computed balances and justifies a choice', weight: 3, level: 'must' },
        { id: 'same-transaction', text: 'Where a balance is stored, updates it in the same transaction as the lines', weight: 3, level: 'must' },
        { id: 'db-enforced', text: 'Enforces balance, immutability and uniqueness in the database, not only in code', weight: 2, level: 'senior' },
        { id: 'lock-order', text: 'Orders row access consistently to avoid deadlocks', weight: 1, level: 'senior' },
        { id: 'as-of', text: 'Has an efficient mechanism for historical balances (running balance or snapshots)', weight: 2, level: 'senior' },
        { id: 'two-times', text: 'Distinguishes posting time from effective date', weight: 2, level: 'staff' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: the write path from posting services to durable storage, the read path for statements, how entries reach downstream consumers, and what verifies the ledger.',
      prompts: ['Where is the single place that decides whether an entry is accepted?', 'Which reads go to the primary and which do not?', 'What runs in the background?'],
      reference:
        'Posting services call the **ledger API** through a load balancer. The ledger service validates the entry, then runs **one database transaction on the primary**: insert the entry (the unique key rejects duplicates), insert the lines, update or check the affected balance rows in account-id order, insert an outbox row, commit. The primary replicates **synchronously** to a standby for failover and **asynchronously** to read replicas.\n\nBalance reads that feed a decision are answered from the primary, or better, are not separate reads at all but conditions inside the posting transaction. Statements and historical queries go to read replicas through a query service that reports the position it answered from.\n\nA relay publishes posted entries to Kafka for reporting, reconciliation and notifications. A background **integrity worker** recomputes balances from lines, checks the trial balance, writes snapshots and raises any difference. Old partitions are exported to object storage for long-term retention.',
      rubric: [
        { id: 'single-tx', text: 'Entry, lines, balance updates and idempotency record commit in one transaction on the primary', weight: 3, level: 'must' },
        { id: 'sync-standby', text: 'Uses synchronous replication for durability and separates it from asynchronous read replicas', weight: 2, level: 'senior' },
        { id: 'decision-reads', text: 'Keeps decision-making reads on the primary or inside the posting transaction', weight: 3, level: 'must' },
        { id: 'change-stream', text: 'Publishes entries through an outbox or change data capture for downstream consumers', weight: 2, level: 'senior' },
        { id: 'integrity', text: 'Includes an independent integrity check of balances against the journal', weight: 2, level: 'senior' },
      ],
    },
    technology: {
      brief: 'Choose technologies and justify them against alternatives, including the option of a purpose-built or distributed database.',
      prompts: ['Why this database for the journal?', 'Which isolation level, and what does it protect you from?', 'When would you move away from a single primary?'],
      reference:
        '- **A relational database with strong transactions** (PostgreSQL here): multi-row atomic commits, unique and check constraints, row locks, and synchronous replication cover every invariant, and the volume fits. `READ COMMITTED` is sufficient *if* every balance change is a single conditional `UPDATE` or is preceded by `SELECT ... FOR UPDATE`; read-then-write in application code under `READ COMMITTED` loses updates. `SERIALIZABLE` removes that class of bug at the price of retries on conflict.\n- **Range partitioning by month** for entries and lines, so indexes stay small and old data can be detached and archived.\n- **Kafka** for the change stream, fed by an outbox table or log-based change data capture.\n- **Object storage** with write-once retention for archived partitions and audit exports.\n- **Distributed SQL** keeps one logical ledger across nodes and regions with serializable transactions; it costs latency per transaction and more retries, and it does not remove hot-row contention.\n- A **purpose-built ledger database** gives very high throughput with double-entry semantics built in; it constrains the data model and adds a specialised system to operate.\n- A **document or wide-column store** without multi-row transactions is a poor fit: an entry is by definition a multi-row atomic change.',
      rubric: [
        { id: 'transactions', text: 'Chooses a store for multi-row transactions and constraints, and says why a store without them is unsuitable', weight: 3, level: 'must' },
        { id: 'isolation', text: 'Explains which isolation level and statement pattern prevent lost updates', weight: 2, level: 'senior' },
        { id: 'partitioning', text: 'Partitions the journal by time for index size and archival', weight: 1, level: 'senior' },
        { id: 'alternatives', text: 'Weighs distributed SQL or a purpose-built ledger database honestly', weight: 2, level: 'staff' },
      ],
    },
    scaling: {
      brief: 'Explain how the ledger scales for writes and for reads, and how you relieve hot accounts without breaking any invariant.',
      prompts: [
        'What limits the posting rate on one account?',
        'Give at least two ways to relieve a hot account. Which ones still work if the account has a balance constraint?',
        'How do statement reads scale?',
      ],
      reference:
        '**Hot accounts.** Serializing through a balance row caps an account at one posting per lock hold. Options, all of which keep every entry balanced and atomic:\n\n- **Do not lock what needs no decision.** An account with no constraint (fee income) does not need its balance read to accept a posting. Append its line without touching a balance row; derive the balance from snapshots plus later lines. Contention disappears. The roll-up must only include lines up to a position below every still-open transaction.\n- **Sub-accounts.** Split the hot account into N sub-accounts chosen by hash; the reported balance is their sum. For a *constrained* account, the funds must be divided among the sub-accounts, each enforcing its own floor, with rebalancing when one runs low. Near exhaustion some postings are rejected although the total would have sufficed, or must take a slower path.\n- **Batching through a single writer.** Queue postings for a hot account and commit many entries in one transaction: one lock acquisition and one log flush for the batch. Each entry keeps its own key and is accepted or rejected individually. This works with constraints, and adds queueing latency.\n- **Summary postings.** Post each entry against a per-partition clearing account and sweep the totals to the hot account in periodic entries.\n\nNot acceptable: omitting the hot account\'s line, checking a constrained balance asynchronously, or treating a cache as the authority.\n\n**Reads** scale through replicas for statements, snapshots for historical balances and time partitioning. **Total write volume** beyond one primary leads to sharding by account, at which point entries spanning shards lose single-transaction atomicity and need transit accounts.',
      rubric: [
        { id: 'ceiling', text: 'Explains that per-account serialization caps throughput at the inverse of lock hold time', weight: 2, level: 'must' },
        { id: 'unconstrained', text: 'Removes the lock for accounts without constraints while keeping their lines in the same transaction', weight: 3, level: 'senior' },
        { id: 'constrained', text: 'Offers a technique that still works for constrained hot accounts (sub-accounts with divided funds, or batching) and names its cost', weight: 3, level: 'staff' },
        { id: 'invariants-kept', text: 'Shows for each technique that entries stay balanced and atomic', weight: 2, level: 'senior' },
        { id: 'read-scaling', text: 'Scales statements with replicas, snapshots and partitioning', weight: 1, level: 'must' },
        { id: 'shard-cost', text: 'States what sharding costs: cross-shard entries are no longer one transaction', weight: 2, level: 'staff' },
      ],
    },
    consistency: {
      brief: 'State the consistency guarantees for writers and for readers, and where exactly-once posting comes from.',
      prompts: ['What does a caller know when a post returns success?', 'What may a replica-backed read return?', 'How is a duplicate request prevented from posting twice, including two concurrent copies?'],
      reference:
        '**Writers** get strong consistency: a successful response means the entry is committed on the primary and on the synchronous standby, every invariant held at commit, and any later read on the primary reflects it. Postings that touch the same constrained account are serialized by its balance row.\n\n**Exactly-once posting** is the unique index on the idempotency key, inside the same transaction as the lines. Callers deliver at least once; the index turns that into at most one entry. Two concurrent copies both try to insert: one waits on the index entry, then fails with a unique violation once the other commits, and the service returns the committed entry. The key is a permanent column of the entry, not a record that expires, so a replay months later is still recognised.\n\n**Readers** choose. Primary reads are current. Replica reads are consistent snapshots of a slightly earlier position and say which; a client that needs to see its own write passes the position it was given and the query waits or falls back to the primary.\n\n**A read is never a reservation.** "Read the balance, then post" is a race on any topology. The check belongs inside the posting transaction as a condition, or the funds are held by an earlier posting.\n\nDownstream consumers of the change stream are eventually consistent and deduplicate on entry id.',
      rubric: [
        { id: 'write-guarantee', text: 'States precisely what a successful post guarantees', weight: 2, level: 'must' },
        { id: 'unique-key-in-tx', text: 'Derives exactly-once from a unique key committed with the entry, and handles concurrent duplicates', weight: 3, level: 'must' },
        { id: 'permanent-key', text: 'Keeps the key permanently rather than in an expiring store', weight: 2, level: 'senior' },
        { id: 'replica-semantics', text: 'Defines replica reads as snapshots at a stated position, with read-your-writes on request', weight: 2, level: 'senior' },
        { id: 'no-check-then-act', text: 'Rejects read-then-post and puts the condition inside the transaction', weight: 3, level: 'senior' },
      ],
    },
    failure: {
      brief: 'Walk through failures of the primary, of a caller in mid-request, of the change stream, and of the ledger\'s own logic.',
      prompts: ['The caller times out and does not know whether its entry was posted: what does it do?', 'The primary fails: what is lost?', 'A bug posts wrong amounts for an hour: how do you repair it?'],
      reference:
        '- **Caller timeout:** retry with the same key until a definite answer arrives. The entry is posted once whichever attempt succeeds.\n- **Service crash mid-transaction:** the database rolls back; nothing partial exists.\n- **Primary failure:** promote the synchronous standby. No acknowledged entry is lost. The old primary is fenced before promotion so it cannot accept writes if it returns. Postings fail for the duration and callers retry.\n- **Read replica lag or loss:** statements are stale or served from another replica; no decision depends on them.\n- **Kafka or relay outage:** the outbox retains entries; consumers catch up later. Publishing is at least once.\n- **Lock pile-up on a hot account:** bounded wait (`lock_timeout`), bounded queue, and rejection with a retryable error, so one account cannot consume every connection.\n- **A wrong entry was posted:** never edit it. Post a reversal linked to the original, then the correct entry. For a systematic bug, generate the reversals and corrections from the affected set as a reviewed bulk operation, each with its own key.\n- **Balance row disagrees with the journal:** the integrity worker detects it. The journal is the truth; the cause is found before the cached balance is rebuilt.',
      rubric: [
        { id: 'retry-same-key', text: 'Resolves caller uncertainty by retrying with the same key', weight: 2, level: 'must' },
        { id: 'failover-no-loss', text: 'Explains why failover loses no acknowledged entry and mentions fencing', weight: 2, level: 'senior' },
        { id: 'reversal-repair', text: 'Repairs wrong postings with reversals and new entries, including at bulk scale', weight: 3, level: 'must' },
        { id: 'bounded-waits', text: 'Bounds lock waits and queues so contention on one account does not take down the service', weight: 2, level: 'senior' },
        { id: 'journal-is-truth', text: 'Treats a balance mismatch as a defect to investigate, with the journal as authority', weight: 2, level: 'staff' },
      ],
    },
    security: {
      brief: 'Consider who may post what, how history is protected from insiders, and how tampering would be detected.',
      prompts: ['Which callers may post to which accounts?', 'How do you protect the journal from someone with database access?', 'What do you record about manual adjustments?'],
      reference:
        '- **Authorization per caller and account class:** each posting service has an identity and may post only entry types and account ranges it owns. The payments service cannot credit an equity account.\n- **Manual adjustments** are the highest-risk postings: separate permission, mandatory reason and reference, a second approver, and review reports.\n- **Least privilege in the database:** the service role can insert and read journal rows but not update or delete them. Schema changes and any privileged access use separate, audited roles.\n- **Tamper evidence:** each entry stores a hash over its content and the previous hash in its chain; chain heads are written periodically to storage the database administrators cannot alter. A verification job recomputes the chain.\n- **Confidentiality:** balances and counterparties are sensitive. Encrypt at rest and in transit, restrict statement access per customer, and keep personal data out of free-text descriptions where possible, since entries cannot be erased.\n- **Audit trail** of reads by staff, not only of writes.',
      rubric: [
        { id: 'authz', text: 'Restricts which caller may post which entry types to which accounts', weight: 2, level: 'must' },
        { id: 'manual', text: 'Puts manual adjustments under dual control with reasons', weight: 2, level: 'senior' },
        { id: 'db-privileges', text: 'Removes update and delete rights on the journal from the application role', weight: 2, level: 'must' },
        { id: 'tamper-evident', text: 'Describes a hash chain or equivalent with externally anchored heads', weight: 2, level: 'staff' },
        { id: 'erasure-tension', text: 'Notices the tension between immutability and personal-data erasure and keeps personal data out of entries', weight: 1, level: 'staff' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on. Include checks of financial correctness, not only of service health.',
      prompts: ['Which checks prove the ledger is still correct?', 'Which signals warn of hot-account trouble before postings fail?', 'What do you watch on the read side?'],
      reference:
        '**Correctness (alerts are pages):**\n\n- Trial balance: total debits equal total credits per currency.\n- For a rolling sample and a nightly full pass: stored balance equals the sum of lines.\n- No constrained account below its floor.\n- Hash-chain verification.\n- Count of entries published equals count posted, per interval.\n\n**Write path:** posting rate, latency percentiles, rejection rate by reason, idempotent replay rate, key-mismatch rejections, lock wait time and lock timeouts **per hot account**, deadlocks, connection pool saturation, commit and replication latency to the synchronous standby.\n\n**Read path:** replica lag in time and position, share of reads that fell back to the primary, statement query latency.\n\n**Pipeline:** outbox age, consumer lag.\n\n**Growth:** partition sizes, time to create the next partition, archive job success.',
      rubric: [
        { id: 'financial-checks', text: 'Runs continuous financial invariant checks (trial balance, balance versus lines)', weight: 3, level: 'must' },
        { id: 'lock-metrics', text: 'Measures lock waits and timeouts per hot account', weight: 2, level: 'senior' },
        { id: 'replica-lag', text: 'Monitors replica lag and primary fallbacks', weight: 1, level: 'senior' },
        { id: 'stream-completeness', text: 'Checks that the change stream is complete, not only that it is flowing', weight: 2, level: 'staff' },
      ],
    },
    cost: {
      brief: 'Discuss what the design costs, what you would not build at first, and when a more elaborate design pays off.',
      prompts: ['What dominates cost over five years?', 'What is the minimum viable ledger?', 'What would make you shard or adopt a specialised database?'],
      reference:
        'Compute is small. **Storage and its retention** dominate: several terabytes a year, multiplied by replicas, backups and seven or more years. Partitioning by time lets old data move to cheap object storage while staying queryable for audits.\n\nSynchronous replication costs a few milliseconds per commit and couples availability to the standby; that is the price of losing nothing.\n\nA **minimum viable ledger** is one database, entries and lines, a unique idempotency key, transactional balances, insert-only privileges and a nightly integrity check. That already beats per-team balance columns by a wide margin. Add snapshots, the change stream and hot-account techniques when measurements call for them.\n\n**Sharding** or a distributed database is justified when total write volume, data size or regional requirements exceed a single primary, not by hot accounts, which neither one fixes. They cost cross-shard entries, operational complexity and harder audits. The most expensive outcome is not hardware: it is a ledger nobody trusts, which sends every team back to keeping its own numbers.',
      rubric: [
        { id: 'retention-cost', text: 'Identifies long-term storage and retention as the main cost and tiers old data', weight: 2, level: 'must' },
        { id: 'mvp', text: 'Describes a minimal ledger that still enforces the invariants', weight: 2, level: 'senior' },
        { id: 'when-to-shard', text: 'Ties sharding to total volume or regions, not to hot accounts', weight: 2, level: 'staff' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Journal entries per day', value: '10,000,000' },
      { label: 'Peak factor over the daily average', value: '10' },
      { label: 'Lines per entry', value: '3 on average; one of them goes to the fee-income account' },
      { label: 'Row sizes', value: '300 bytes per entry, 200 bytes per line (before indexes)' },
      { label: 'Time a posting holds a balance row lock', value: '2 ms (statements plus synchronous commit)' },
    ],
    steps: [
      {
        id: 'peak-entries',
        prompt: 'How many entries per second are posted at peak?',
        unit: 'entries/second',
        expected: 1157,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '10,000,000 / 86,400 ≈ 115.7 entries/second on average. × 10 ≈ **1,157 entries/second** at peak, which is about 3,471 line inserts per second.',
      },
      {
        id: 'storage-year',
        prompt: 'How much storage does one year of entries and lines need, before indexes and replicas?',
        unit: 'TB',
        expected: 3.3,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: 'Per entry: 300 + 3 × 200 = 900 bytes. Per day: 10,000,000 × 900 bytes = 9 GB. Per year: 9 GB × 365 = 3,285 GB ≈ **3.3 TB**. Over seven years of retention that is about 23 TB before indexes, which is why partitions are archived.',
      },
      {
        id: 'hot-row-ceiling',
        prompt: 'If every posting to an account must hold that account\'s balance row lock for 2 ms, what is the maximum number of postings per second one account can accept?',
        unit: 'postings/second',
        expected: 500,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: 'Postings to one row are serialized: 1 second / 0.002 seconds = **500 postings/second**. The fee-income account receives a line in nearly every entry, about 1,157 per second at peak, so with a locked balance row it cannot keep up and the queue of waiters grows without bound.',
      },
      {
        id: 'sub-accounts',
        prompt: 'You split the fee-income account into sub-accounts and want each to run at no more than 50% of its ceiling at peak. How many sub-accounts are needed?',
        unit: 'sub-accounts',
        expected: 5,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: 'Each sub-account may take 500 × 0.5 = 250 postings/second. 1,157 / 250 = 4.63, rounded up to **5 sub-accounts**. (Because this account has no balance constraint, dropping the row lock altogether is simpler; sub-accounts matter more for constrained hot accounts.)',
      },
    ],
  },

  variants: [
    {
      id: 'single-primary-relational',
      title: 'Single relational primary with transactional balances',
      graph: {
        nodes: [
          { id: 'callers', kind: 'client', label: 'Posting services (payments, transfers, payouts)', pos: [0, 120] },
          { id: 'lb', kind: 'load-balancer', label: 'Internal load balancer', pos: [220, 120] },
          { id: 'ledger', kind: 'service', label: 'Ledger API (post, reverse, balance)', instances: 6, pos: [440, 120] },
          { id: 'query', kind: 'service', label: 'Statement and history queries', instances: 4, pos: [440, 360] },
          { id: 'primary', kind: 'sql-db', label: 'Ledger DB primary (entries, lines, balances, outbox)', pos: [660, 120] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [880, 0] },
          { id: 'readers', kind: 'replica', label: 'Asynchronous read replicas', pos: [660, 360] },
          { id: 'relay', kind: 'worker', label: 'Outbox relay', instances: 2, pos: [880, 120] },
          { id: 'stream', kind: 'kafka', label: 'Posted entries', instances: 3, pos: [1100, 120] },
          { id: 'integrity', kind: 'worker', label: 'Integrity checks and snapshots', pos: [880, 240] },
          { id: 'archive', kind: 'object-storage', label: 'Archived partitions and chain heads', pos: [1100, 240] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 360] },
        ],
        edges: [
          { id: 'e1', from: 'callers', to: 'lb', kind: 'sync', label: 'entry + idempotency key' },
          { id: 'e2', from: 'lb', to: 'ledger', kind: 'sync' },
          { id: 'e3', from: 'lb', to: 'query', kind: 'sync' },
          { id: 'e4', from: 'ledger', to: 'primary', kind: 'sync', label: 'one transaction per entry' },
          { id: 'e5', from: 'primary', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e6', from: 'primary', to: 'readers', kind: 'replication', label: 'asynchronous' },
          { id: 'e7', from: 'query', to: 'readers', kind: 'sync', label: 'statements, as-of balances' },
          { id: 'e8', from: 'relay', to: 'primary', kind: 'sync', label: 'read outbox' },
          { id: 'e9', from: 'relay', to: 'stream', kind: 'async-publish' },
          { id: 'e10', from: 'integrity', to: 'primary', kind: 'sync', label: 'verify, write snapshots' },
          { id: 'e11', from: 'integrity', to: 'archive', kind: 'sync' },
          { id: 'e12', from: 'mon', to: 'ledger', kind: 'observes' },
          { id: 'e13', from: 'mon', to: 'primary', kind: 'observes' },
          { id: 'e14', from: 'mon', to: 'readers', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Total write volume and data size fit one primary, which covers a wide range of businesses. Every invariant is enforced by one local transaction, so the design is the easiest to reason about and to audit.',
      tradeoffs:
        'Write capacity is bounded by one machine and by lock contention on hot accounts, which needs the specific techniques described under scaling. Failover causes a short write outage. One region holds the primary, so writers in other regions pay the round trip.',
    },
    {
      id: 'sharded-by-account',
      title: 'Ledger sharded by account, with transit accounts for cross-shard entries',
      graph: {
        nodes: [
          { id: 'callers', kind: 'client', label: 'Posting services', pos: [0, 120] },
          { id: 'lb', kind: 'load-balancer', label: 'Internal load balancer', pos: [220, 120] },
          { id: 'ledger', kind: 'service', label: 'Ledger API and shard router', instances: 8, pos: [440, 120] },
          { id: 'shard-a', kind: 'shard', label: 'Shard A primary (accounts hashed here)', pos: [660, 0] },
          { id: 'shard-b', kind: 'shard', label: 'Shard B primary', pos: [660, 240] },
          { id: 'replica-a', kind: 'replica', label: 'Shard A synchronous standby', pos: [880, 0] },
          { id: 'replica-b', kind: 'replica', label: 'Shard B synchronous standby', pos: [880, 240] },
          { id: 'stream', kind: 'kafka', label: 'Outbox events from all shards', instances: 3, pos: [880, 120] },
          { id: 'settler', kind: 'worker', label: 'Cross-shard completion worker', instances: 2, pos: [1100, 120] },
          { id: 'integrity', kind: 'worker', label: 'Integrity checks (per shard and transit accounts)', pos: [660, 360] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 360] },
        ],
        edges: [
          { id: 'e1', from: 'callers', to: 'lb', kind: 'sync' },
          { id: 'e2', from: 'lb', to: 'ledger', kind: 'sync' },
          { id: 'e3', from: 'ledger', to: 'shard-a', kind: 'sync', label: 'local entry, or first half against transit account' },
          { id: 'e4', from: 'ledger', to: 'shard-b', kind: 'sync' },
          { id: 'e5', from: 'shard-a', to: 'replica-a', kind: 'replication', label: 'synchronous' },
          { id: 'e6', from: 'shard-b', to: 'replica-b', kind: 'replication', label: 'synchronous' },
          { id: 'e7', from: 'shard-a', to: 'stream', kind: 'cdc', label: 'outbox' },
          { id: 'e8', from: 'shard-b', to: 'stream', kind: 'cdc', label: 'outbox' },
          { id: 'e9', from: 'stream', to: 'settler', kind: 'consume' },
          { id: 'e10', from: 'settler', to: 'ledger', kind: 'sync', label: 'post second half, idempotently' },
          { id: 'e11', from: 'integrity', to: 'shard-a', kind: 'sync' },
          { id: 'e12', from: 'integrity', to: 'shard-b', kind: 'sync' },
          { id: 'e13', from: 'mon', to: 'ledger', kind: 'observes' },
          { id: 'e14', from: 'mon', to: 'settler', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Total write volume or data size is beyond one primary, or accounts must live in different regions. Entries whose accounts share a shard keep full single-transaction guarantees.',
      tradeoffs:
        'An entry that spans shards is no longer one transaction. It becomes two balanced entries joined through a transit account: debit the source and credit transit on one shard, then debit transit and credit the destination on the other. Money in transit is visible and must be monitored to return to zero; the second half must be retried until it succeeds. Internal accounts used everywhere need a copy per shard. Trial balance and audits now span shards.',
    },
    {
      id: 'log-first-single-writer',
      title: 'Command log with single-writer batch posting',
      graph: {
        nodes: [
          { id: 'callers', kind: 'client', label: 'Posting services', pos: [0, 120] },
          { id: 'lb', kind: 'load-balancer', label: 'Internal load balancer', pos: [220, 120] },
          { id: 'api', kind: 'service', label: 'Posting API (validate, append, await result)', instances: 6, pos: [440, 120] },
          { id: 'log', kind: 'kafka', label: 'Command log, partitioned by account group', instances: 3, pos: [660, 120] },
          { id: 'writers', kind: 'worker', label: 'Single-writer processors, one per partition', instances: 12, pos: [880, 120] },
          { id: 'primary', kind: 'sql-db', label: 'Ledger DB (entries, lines, balances)', pos: [1100, 120] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby and read replicas', pos: [1100, 240] },
          { id: 'query', kind: 'service', label: 'Balance and statement queries', instances: 4, pos: [440, 240] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [660, 360] },
        ],
        edges: [
          { id: 'e1', from: 'callers', to: 'lb', kind: 'sync' },
          { id: 'e2', from: 'lb', to: 'api', kind: 'sync' },
          { id: 'e3', from: 'lb', to: 'query', kind: 'sync' },
          { id: 'e4', from: 'api', to: 'log', kind: 'async-publish', label: 'posting command with key' },
          { id: 'e5', from: 'log', to: 'writers', kind: 'consume', label: 'in partition order' },
          { id: 'e6', from: 'writers', to: 'primary', kind: 'sync', label: 'many entries per transaction' },
          { id: 'e7', from: 'primary', to: 'standby', kind: 'replication' },
          { id: 'e8', from: 'query', to: 'standby', kind: 'sync' },
          { id: 'e9', from: 'api', to: 'primary', kind: 'sync', label: 'look up result by key' },
          { id: 'e10', from: 'mon', to: 'writers', kind: 'observes' },
          { id: 'e11', from: 'mon', to: 'log', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Very high posting rates concentrated on hot accounts, including constrained ones. A single writer per partition holds balances in memory, decides in order, and commits hundreds of entries per transaction, so there is no lock contention at all and the cost of a commit is shared.',
      tradeoffs:
        'Acceptance and rejection happen after the command is logged, so the API either waits for the result or answers asynchronously, and callers must cope with both. An entry whose accounts fall into different partitions needs the transit-account treatment. The processors must be deterministic and idempotent on replay: the unique key in the database remains the final guard. More moving parts than one transaction against one database.',
    },
  ],

  checks: [
    {
      id: 'system-of-record',
      title: 'A transactional database holds the journal',
      check: { t: 'count', sel: { kind: ['sql-db', 'shard', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale: 'An entry is a multi-row atomic change that must be durable. A cache or a message log alone cannot enforce balanced entries, unique keys and balance constraints. If you chose a non-relational store, be ready to show how it commits several rows atomically.',
    },
    {
      id: 'writer-connected',
      title: 'The ledger service or its posting workers write to the journal store',
      check: { t: 'edge', from: { kind: ['service', 'worker'] }, to: { kind: ['sql-db', 'shard', 'nosql-db'] } },
      severity: 'required',
      rationale: 'There must be one place that validates an entry and commits it. The diagram should show which component that is.',
    },
    {
      id: 'store-redundant',
      title: 'The journal store is replicated',
      check: { t: 'redundant', sel: { kind: ['sql-db', 'shard', 'nosql-db'] } },
      severity: 'required',
      rationale: 'A system of record for money with a single copy loses acknowledged entries when that copy fails. Draw the standby or the replication, even if a managed service provides it.',
    },
    {
      id: 'no-client-store',
      title: 'Posting services do not write to the database directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'shard', 'nosql-db', 'replica'] } },
      severity: 'anti-pattern',
      rationale: 'If other services can insert rows themselves, the balance check, idempotency and authorization rules live in every caller instead of in one place, and the ledger is no longer the authority.',
    },
    {
      id: 'read-scaling',
      title: 'Read replicas exist for statements and history',
      check: { t: 'count', sel: { kind: 'replica' }, min: 1 },
      severity: 'recommended',
      rationale: 'Statement and report queries are large range scans. Serving them from the primary competes with postings for the same resources.',
    },
    {
      id: 'change-stream',
      title: 'Posted entries are published to a log or queue',
      check: { t: 'count', sel: { kind: ['kafka', 'rabbitmq'] }, min: 1 },
      severity: 'recommended',
      rationale: 'Reporting, reconciliation and notifications need every entry. A stream lets them follow the ledger without querying the primary or being called synchronously from the posting path.',
    },
    {
      id: 'integrity-worker',
      title: 'A background process verifies and maintains the ledger',
      check: { t: 'count', sel: { kind: 'worker' }, min: 1 },
      severity: 'recommended',
      rationale: 'Stored balances are derived data. Something independent of the posting path has to recompute them from the lines, check the trial balance and write snapshots.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'Lock waits on hot accounts, replica lag and invariant violations must be visible before callers notice them.',
    },
  ],

  injections: [
    {
      id: 'duplicate-postings',
      kind: 'duplicate-financial-events',
      narrative:
        'The payments service consumes `PaymentCaptured` events and posts an entry for each. After a consumer-group rebalance, two of its instances process the same event at the same moment, and both call the ledger. Later a replay of the topic re-sends a week of events. In one case a bug upstream sends the same key with a different amount.',
      ask: 'Show exactly where each duplicate is stopped. What do the two concurrent requests experience? What does the ledger do with the same key and a different amount? Where do the keys come from, and how long are they remembered?',
      reference:
        'The idempotency key is a **unique column on the entry**, committed in the same transaction as the lines.\n\n- **Two concurrent requests:** both begin a transaction and insert the entry. The second insert waits on the first one\'s uncommitted index entry. When the first commits, the second fails with a unique violation and rolls back, having changed nothing. The service catches that error, loads the committed entry by key and returns it. Both callers receive the same entry id.\n- **Replay a week later:** the same lookup; the key never expired because it is part of the entry itself.\n- **Same key, different amount:** rejected with a mismatch error and an alert. The ledger compares a hash of the request content stored with the entry. Silently returning the old entry would hide the caller\'s bug; posting the new one would double-post.\n- **Key origin:** derived by the caller from the business operation, for example `payment:pay_8841:capture`. A random key generated per attempt defeats the purpose.\n- **Reversals** are protected the same way: a unique `reverses_entry_id` means an entry is reversed at most once.\n\nBusiness rejections such as insufficient funds post nothing, so a retry simply evaluates again; say whether you want rejections remembered under the key as well, since otherwise a retry can succeed where the first attempt failed.',
      rubric: [
        { id: 'unique-in-tx', text: 'Stops duplicates with a unique key committed atomically with the entry', weight: 3, level: 'must' },
        { id: 'concurrent', text: 'Explains what happens to the second of two concurrent inserts and returns the original entry', weight: 3, level: 'senior' },
        { id: 'never-expires', text: 'Keeps keys for the life of the entry, so late replays are still recognised', weight: 2, level: 'senior' },
        { id: 'mismatch', text: 'Rejects and alerts on a reused key with different content', weight: 2, level: 'senior' },
        { id: 'business-derived', text: 'Requires keys derived from the business operation', weight: 2, level: 'must' },
        { id: 'rejections-policy', text: 'States a policy for retries of rejected postings', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Query for the key first and insert only if it is absent', why: 'Two concurrent requests both find nothing and both insert. Without a unique constraint the check and the insert are not atomic.' },
        { text: 'Keep seen keys in Redis with a 24-hour expiry', why: 'The replay arrives after a week, and the cache is not updated atomically with the journal: a crash between the two leaves either a blocked key with no entry or an entry with no key.' },
        { text: 'Treat entries with the same accounts, amount and timestamp as duplicates', why: 'Two identical legitimate payments exist, and two copies of one payment can carry different timestamps. Only an identifier of the business operation distinguishes them.' },
      ],
    },
    {
      id: 'stale-replicas',
      kind: 'replication-lag',
      narrative:
        'A month-end bulk run posts several million entries in an hour. The asynchronous read replicas fall 45 seconds behind. The payout service reads merchant balances from the query endpoint to decide how much to pay out. Customers who just received money do not see it in their statement. Finance starts the month-end balance report on a replica.',
      ask: 'Which of these three readers is in real danger, and why? Change the design so that none of them can act on a stale balance, without sending all reads to the primary.',
      reference:
        '**The payout service** is in danger: it decides on money using a balance that is 45 seconds old, so it can pay out funds that were already spent. But the deeper defect is not the replica. Reading a balance and then posting is a race even against the primary. The fix is to make the payout posting itself conditional: debit the merchant account with a floor of zero inside the ledger transaction, and let the ledger reject it. If the payout needs the exact available amount, the ledger offers a "post up to the available balance" operation or a hold.\n\n**Customers** need read-your-writes, not global freshness: the posting response carries its position, the client passes it to the statement query, and the query waits briefly for the replica to reach that position or falls back to the primary.\n\n**The finance report** must be a consistent snapshot at a *defined* position: it names the cut-off position, waits until the replica has replayed past it, and computes as of that position. The report states the position it used.\n\nOperationally: replicas that lag beyond a threshold leave the pool; the bulk run is throttled by replica lag; lag is alerted on. The synchronous standby that protects durability is a different node from these read replicas and is not affected.',
      rubric: [
        { id: 'payout-risk', text: 'Identifies the payout decision as the dangerous reader', weight: 2, level: 'must' },
        { id: 'conditional-post', text: 'Moves the balance check into the posting transaction instead of only moving the read to the primary', weight: 3, level: 'senior' },
        { id: 'read-your-writes', text: 'Provides read-your-writes through a position token with wait or fallback', weight: 2, level: 'senior' },
        { id: 'report-cutoff', text: 'Runs reports as of a defined position that the replica has reached', weight: 2, level: 'senior' },
        { id: 'lag-routing', text: 'Ejects lagging replicas and throttles the bulk run on lag', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Send every read to the primary', why: 'Statement scans then compete with postings, the primary becomes the bottleneck, and the payout race is still there because read-then-post is not atomic.' },
        { text: 'Make all read replicas synchronous', why: 'Every commit then waits for the slowest replica, and one unhealthy replica can stall all postings. Write latency and availability are sacrificed for a problem that position tokens solve.' },
        { text: 'Cache balances in Redis and update the cache after each posting', why: 'That adds a second derived copy that can be stale or wrong, updated outside the transaction. It makes the freshness question harder, not easier.' },
      ],
    },
    {
      id: 'promotion-spike',
      kind: 'traffic-10x',
      narrative:
        'A cashback promotion multiplies posting volume tenfold, to about 11,570 entries per second. Every entry credits the fee-income account. Every promotional entry also debits one campaign-funding account, which has a fixed budget and must not go below zero. Posting latency climbs to seconds, lock timeouts appear, and soon postings for unrelated customer accounts fail as well.',
      ask: 'Explain the chain of events that turns two hot accounts into an outage for everyone. Then relieve each of the two accounts. They need different treatment; say why.',
      reference:
        '**The chain:** each posting holds the balance row of every account it touches until commit. A row can serve about 500 postings per second; it now receives more than twenty times that. Transactions queue on the two rows, each waiter holds a database connection, the pool empties, and postings that touch neither hot account cannot get a connection. Adding service instances adds waiters.\n\n**Fee income (no constraint):** nothing needs to be decided when crediting it, so nothing needs to be locked. Insert its line in the same transaction and leave the balance row alone; a roll-up process maintains the balance from snapshots plus new lines, bounded by a position below all open transactions. The entry is still atomic and balanced.\n\n**Campaign funding (must not go below zero):** a decision is needed, so serialization cannot simply be removed. Options:\n\n- **Divide the budget across sub-accounts**, each with its own floor and its own lock; route each posting by hash. Throughput multiplies by the number of sub-accounts. Near exhaustion, a rebalancing step moves remaining funds, and some postings may be rejected slightly early.\n- **Single-writer batching:** one processor takes postings for this account from a queue, decides them in order, and commits a few hundred per transaction, paying one lock and one log flush per batch.\n- **Reserve in bulk:** move the budget in blocks to per-partition accounts by ordinary entries, and spend from those.\n\n**Protect everyone else:** short lock timeouts, a concurrency limit per hot account, and load shedding with a retryable error, so contention stays contained. Then check general capacity: about 34,710 line inserts per second also stresses log volume and index maintenance.',
      rubric: [
        { id: 'chain', text: 'Explains the path from row-lock queueing to connection pool exhaustion to unrelated failures', weight: 3, level: 'must' },
        { id: 'fee-no-lock', text: 'Removes locking for the unconstrained account while keeping its line in the transaction', weight: 3, level: 'senior' },
        { id: 'campaign-serialized', text: 'Recognises that the constrained account still needs serialization and offers sub-accounts or batching', weight: 3, level: 'staff' },
        { id: 'containment', text: 'Contains contention with timeouts, per-account limits and load shedding', weight: 2, level: 'senior' },
        { id: 'costs', text: 'States the cost of the chosen technique (early rejections, queueing latency, rebalancing)', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Scale out the ledger service and enlarge the connection pool', why: 'The limit is two rows, not compute. More connections mean more transactions waiting on the same locks and more memory pressure on the database.' },
        { text: 'Track the campaign budget in a Redis counter and post to the ledger asynchronously', why: 'The authority for a balance constraint has moved outside the ledger, with no atomicity between counter and journal. A crash or a failover of the cache overspends or strands the budget.' },
        { text: 'Skip the fee line during the promotion and post the fees in bulk later', why: 'Each entry would be unbalanced, or balanced against an account that does not reflect reality. If summarising is wanted, post each fee to a clearing account and sweep it with proper entries.' },
        { text: 'Lower the isolation level to reduce locking', why: 'Row locks taken by updates do not depend on the isolation level. What weaker isolation removes is the protection against overspending the campaign account.' },
      ],
    },
    {
      id: 'amount-column-change',
      kind: 'incompatible-migration',
      narrative:
        'To support assets with more decimal places, a release replaces `amount_minor BIGINT` on journal lines with a new `amount NUMERIC(38,18)` column. The new version writes only `amount`. The deployment is rolling: for twenty minutes old and new instances run together. Old instances insert lines without `amount`, the integrity worker (still old) sums `amount_minor` and reports thousands of balance mismatches, and the change-stream consumers fail to parse the new event shape. Someone proposes rolling back, but new rows have no `amount_minor`.',
      ask: 'How should this change have been made on a multi-terabyte, append-only, continuously written table? Cover the schema, the code, the event stream, verification, and what "immutable" means for a backfill.',
      reference:
        '**Expand, migrate, contract**, with every step compatible with the version before and after it:\n\n1. **Expand:** add `amount` as a nullable column. This is a metadata change; no rewrite and no long lock.\n2. **Dual write:** deploy code that writes both columns and still reads the old one. Old and new instances can now coexist, and rollback is safe.\n3. **Backfill** existing rows in small batches, throttled by replica lag. Conversion uses each currency\'s exponent (two decimals for EUR, zero for JPY, three for KWD); it is not a division by 100.\n4. **Verify:** per account and in total, the sum of `amount` equals the converted sum of `amount_minor`; the trial balance holds in both representations.\n5. **Switch reads** to the new column, including the integrity worker and reports, behind a flag.\n6. **Contract:** stop writing the old column, and drop it only after a period in which rollback is no longer wanted.\n\n**Immutability and the backfill:** the rule protects the *business content* of an entry. Filling a second representation of the same value changes no fact, but it still must not be done with the application\'s privileges or without evidence. Run it under a separate migration role, as a reviewed change, with before-and-after checksums, and make sure any hash chain covers the logical value, not the physical column. An alternative that avoids touching old rows: keep both columns for ever with a row-format version and read through one accessor.\n\n**Event stream:** evolve the schema compatibly. Add the new field and keep the old one until every consumer has moved; a schema registry enforcing compatibility would have rejected the breaking change.\n\n**Repair of the incident:** lines written by old instances during the overlap are filled from `amount_minor`, and the mismatches are resolved by making readers consistent, never by editing balance rows to match.',
      rubric: [
        { id: 'expand-contract', text: 'Uses expand, dual write, backfill, switch, contract with rollback possible at each step', weight: 3, level: 'must' },
        { id: 'mixed-versions', text: 'Requires old and new code to run side by side at every step', weight: 3, level: 'must' },
        { id: 'no-rewrite', text: 'Avoids table rewrites and long locks on a large live table; backfills in throttled batches', weight: 2, level: 'senior' },
        { id: 'verify-totals', text: 'Verifies with per-account sums and the trial balance in both representations', weight: 2, level: 'senior' },
        { id: 'currency-exponent', text: 'Converts with the currency exponent rather than a fixed factor', weight: 2, level: 'senior' },
        { id: 'immutability-nuance', text: 'Reconciles the backfill with immutability: separate role, evidence, logical hashes', weight: 2, level: 'staff' },
        { id: 'stream-compat', text: 'Evolves the event schema compatibly for consumers', weight: 2, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Change the column type in place in one migration', why: 'On a multi-terabyte table that rewrites every row under an exclusive lock, stopping all postings for hours, and gives no way back.' },
        { text: 'Deploy the new code to all instances at once so versions never mix', why: 'Deployments are never truly instantaneous, and rollback would still meet rows the old code cannot read. Compatibility must come from the steps, not from speed.' },
        { text: 'Correct the reported mismatches by updating the balance rows', why: 'The balances were right; the reader was wrong. Editing derived data to satisfy a faulty check destroys the one cross-check the ledger has.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'A customer converts 100 EUR to USD. How do you record that in a ledger where every entry must balance per currency?',
      difficulty: 'advanced',
      keyPoints: [
        'Debits and credits in different currencies cannot be added, so the entry must balance separately in each currency',
        'Use currency position (trading) accounts: debit customer EUR, credit EUR position; debit USD position, credit customer USD',
        'Store the rate and its source on the entry for audit; the rate is data, not something to recompute later',
        'The position accounts show the open currency exposure, which treasury revalues with further entries',
      ],
    },
    {
      prompt: 'An auditor asks: "What was this account\'s balance for 31 December, as you knew it on 5 January, and as you know it today?" What must the model contain to answer both?',
      difficulty: 'expert',
      keyPoints: [
        'Two time axes: effective date (the business date an entry belongs to) and posting time (when the ledger learned it)',
        'As known on 5 January: sum lines with effective date up to 31 December and posting time up to 5 January',
        'As known today: the same effective-date filter with no posting-time limit, so it includes later backdated entries and reversals',
        'Because nothing is updated or deleted, both answers are reproducible at any later time',
        'Snapshots and running balances are kept on one axis only; the other is answered from lines or from period-close snapshots',
      ],
    },
    {
      prompt: 'How would you make the journal tamper-evident without serializing every write through one global hash chain?',
      difficulty: 'expert',
      keyPoints: [
        'A single global chain orders all entries and so reintroduces a global hot spot',
        'Chain per account or per partition, or hash committed batches into a Merkle tree and chain only the roots',
        'Anchor chain heads or roots periodically in storage outside the control of database administrators (write-once storage, a separate organisation)',
        'A verification job recomputes hashes from the rows; a mismatch localises the altered range',
        'Tamper evidence complements, and does not replace, least privilege and audited access',
      ],
    },
    {
      prompt: "The ledger replaces balances kept as mutable columns in each product team's own tables. How do you migrate without losing the ability to explain any historical balance?",
      difficulty: 'advanced',
      keyPoints: [
        "Opening entries per account at a cut-over date, each traceable to the old balance and its source record, balancing per currency against a migration account and tied to the bank, rather than recreating years of history the old tables never kept as entries",
        "The old systems' transaction records stay archived and queryable for the retention period, so balances before the cut-over can still be explained",
        "A parallel run in which both systems process the same transactions and balances are compared per account and per day; differences are explained before cut-over, not after",
        "Cut over by account group or product, with the old tables read-only for migrated accounts so there is one writer per account; movements between migrated and unmigrated accounts go through an inter-system clearing account reconciled daily",
        "A cheap rollback is possible only while the old system has seen every entry; after that, going back means replaying the new ledger's entries into it",
      ],
    },
  ],
  references: [
    { title: 'Martin Fowler: Accounting Patterns (narrative)', url: 'https://martinfowler.com/eaaDev/AccountingNarrative.html', kind: 'article' },
    { title: 'Martin Fowler: Accounting Transaction', url: 'https://martinfowler.com/eaaDev/AccountingTransaction.html', kind: 'article' },
    { title: 'PostgreSQL documentation: Explicit Locking', url: 'https://www.postgresql.org/docs/current/explicit-locking.html', kind: 'official' },
    { title: 'PostgreSQL documentation: Transaction Isolation', url: 'https://www.postgresql.org/docs/current/transaction-iso.html', kind: 'official' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 7, "Transactions": preventing lost updates, write skew, serializability' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
