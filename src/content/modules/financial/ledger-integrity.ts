import { defineQuestions } from '@/content/define'

export default defineQuestions('financial', 'ledger-integrity', [
  {
    id: 'financial-ledger-001',
    tags: ['reconciliation', 'breaks', 'timing-difference', 'duplicate-posting'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Classifying reconciliation breaks',
    prompt:
      'A daily reconciliation compares your ledger with the statement file of a payment processor. Match each break on the left with the classification that best explains it. One classification is not used.',
    left: [
      {
        id: 'cutoff',
        text: 'A settlement of 1,250.00 with reference R-7781 is in the ledger dated 30 June. The processor file for 30 June does not contain it; the file for 1 July does, with the same amount and reference.',
      },
      {
        id: 'twice',
        text: 'The ledger contains two postings of 89.90 with reference R-7790, created 40 seconds apart with different posting ids. The processor file contains R-7790 once.',
      },
      {
        id: 'absent',
        text: 'The processor files have contained a refund of 40.00 with reference R-7803 for five business days. No ledger posting carries that reference.',
      },
      {
        id: 'pennies',
        text: 'All 1,000 fee postings of the day match the processor by reference. 317 of them differ by exactly 0.01, always in the same direction.',
      },
      {
        id: 'wrong-account',
        text: 'Every reference matches in amount and date, and the totals for the day agree. Fourteen payments are posted to the receivable account of a different merchant than the one named in the processor file.',
      },
    ],
    right: [
      { id: 'timing', text: 'Timing difference: both sides are right and agree once the cut-off has passed' },
      { id: 'duplicate', text: 'Duplicate posting: one business event was recorded more than once' },
      { id: 'missing', text: 'Missing posting: an event was never recorded on one side' },
      { id: 'rule', text: 'Calculation or rounding rule difference between the two systems' },
      { id: 'misposting', text: 'Misposting: correct amount, wrong account' },
      { id: 'unbalanced', text: 'Unbalanced transaction: the debits and credits of one transaction do not sum to zero' },
    ],
    pairs: {
      cutoff: 'timing',
      twice: 'duplicate',
      absent: 'missing',
      pennies: 'rule',
      'wrong-account': 'misposting',
    },
    explanation:
      'Classifying a break decides what happens next, so the classes are defined by their remedy.\n\n- **Timing difference.** Same event, same amount, different day, because the two systems cut off at different times. Nothing is corrected. The item is carried as open, matched when the other side arrives, and escalated if it ages beyond the expected window.\n- **Duplicate posting.** One event, two ledger postings with distinct ids. One is reversed with a linked entry, and the cause is fixed: almost always a retry that was not idempotent.\n- **Missing posting.** The counterparty has the event and the ledger does not, well beyond any cut-off effect. The event is posted through the normal channel with its original value date, and the loss is traced (dropped message, failed consumer, filtered record).\n- **Rule difference.** Many small differences with one sign are the signature of a systematic cause: rounding mode, rounding step, or a rate applied with different precision. Individual corrections do not help until the rule is aligned.\n- **Misposting.** Amounts and totals agree but the account is wrong. It is corrected by reversing and reposting, and it is invisible to a reconciliation that only compares totals.\n\nAn **unbalanced transaction** is a violation of the ledger\'s own double-entry invariant. It is detected by internal checks, not by comparison with an external party, and a ledger that enforces the invariant at write time cannot contain one.',
    productionImplications:
      'A reconciliation is only as useful as its ageing and classification. Without them the open-items list grows until nobody reads it, and a real loss hides among harmless timing differences. Match at item level on a stable reference, not on totals, because totals hide offsetting errors and mispostings. Do not widen an amount tolerance to make one-cent differences disappear: a tolerance converts a systematic rule difference into a permanent, invisible leak. Track break counts and amounts per class as metrics; a sudden rise in duplicates or missing postings is often the first signal of an integration incident.',
    misconceptions: [
      {
        claim: 'If the daily totals agree, the two systems are reconciled.',
        correction: 'Offsetting errors and postings to the wrong account leave totals unchanged. Reconciliation has to match individual items.',
      },
      {
        claim: 'Every break needs a correcting entry.',
        correction: 'Timing differences clear by themselves. Posting a correction for them creates a real error when the other side arrives.',
      },
    ],
    modelAnswer:
      'I classify by what I would do about each one. The settlement that appears a day later in the processor file is a timing difference: I leave it open, it matches tomorrow, and I only escalate if it ages. Two ledger postings for one reference is a duplicate, so I reverse one and look for a non-idempotent retry. The refund the processor has had for five days and we never booked is a missing posting; I post it with the original value date and find where the event was lost. Three hundred one-cent differences in one direction is a rule difference, usually rounding mode or the step where rounding happens. And payments on the wrong merchant account with matching totals is a misposting, which only item-level matching can find. The unbalanced transaction does not belong here: that is an internal invariant, not something an external reconciliation reveals.',
    followUps: [
      {
        prompt: 'How do you decide when an open timing difference stops being one?',
        difficulty: 'intermediate',
        keyPoints: [
          'Define the expected clearing window per item type from the counterparty\'s settlement cycle',
          'Age every open item; beyond the window it is reclassified as missing or disputed and assigned an owner',
          'Alert on the age and value of open items, not only on their count',
        ],
      },
      {
        prompt: 'Design the matching logic for a reconciliation of two million items per day.',
        difficulty: 'advanced',
        keyPoints: [
          'Normalise both sides to a canonical record: reference, amount in minor units, currency, value date, direction',
          'Match in passes: exact on reference and amount first, then controlled fuzzy rules (date window, many-to-one for batched settlements)',
          'Every match records the rule that produced it; unmatched items go to a classified work queue',
          'Make the run idempotent and re-runnable when a late or corrected file arrives',
          'Keep control totals per file (count and sum) to prove that every input record was either matched or reported',
        ],
      },
    ],
    prerequisites: ['Double-entry postings', 'Value date versus booking date', 'Idempotency'],
    versions: [],
    references: [
      { title: 'Designing Data-Intensive Applications (Martin Kleppmann)', kind: 'book', locator: 'Chapter 12, Aiming for Correctness: Trust, but Verify' },
      { title: 'Martin Fowler: Accounting Patterns', url: 'https://martinfowler.com/eaaDev/AccountingNarrative.html', kind: 'article' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'financial-ledger-002',
    tags: ['data-migration', 'control-totals', 'cut-over', 'sign-off'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Cutting over a ledger to a new platform with control totals',
    prompt:
      'Account balances and posting history move from a legacy ledger to a new one in a single weekend cut-over with a posting freeze. The migration must be provably complete and accurate before the new ledger accepts business.\n\nPut the steps in order.',
    items: [
      {
        id: 'define',
        text: 'Agree with finance which control totals prove completeness and accuracy (for example account counts, entry counts and sums per currency and account type, and the sum of balances) and that the tolerance is zero.',
      },
      {
        id: 'rehearse',
        text: 'Rehearse the full migration, including the comparison of control totals, on a copy of production until it reconciles without manual fixes.',
      },
      {
        id: 'freeze',
        text: 'At the agreed cut-off, stop all postings to the legacy ledger and compute the control totals on the frozen legacy data.',
      },
      {
        id: 'load',
        text: 'Transform and load the frozen data into the new ledger while it is still closed to business postings.',
      },
      {
        id: 'compare',
        text: 'Compute the same control totals independently on the new ledger, compare them with the legacy totals, and trace every difference to its cause.',
      },
      {
        id: 'open',
        text: 'Obtain sign-off on the reconciliation evidence, archive it, and open the new ledger for postings.',
      },
    ],
    order: ['define', 'rehearse', 'freeze', 'load', 'compare', 'open'],
    explanation:
      'The order follows from one rule: **the proof must be defined before the data moves, and it must pass before anything new is written.**\n\n1. **Define the control totals first.** What counts as "the same" is a finance decision, and it determines what the migration code must preserve. Counts prove completeness, sums per currency and account type prove accuracy, and the sum of balances ties both to the trial balance.\n2. **Rehearse** on production-like data. This is where mapping defects, unexpected legacy data and run-time problems are found, while they are cheap. The rehearsal includes the comparison, so it needs step 1.\n3. **Freeze, then measure the source.** Totals taken while postings are still arriving describe a moving target and can never be matched.\n4. **Load** into a target that nobody else writes to, so that every row in it is attributable to the migration.\n5. **Compare with independently computed totals.** If the totals of the target come from the migration tool\'s own counters, the check only proves that the tool agrees with itself. Every difference is explained; none is waved through.\n6. **Sign-off, then open.** The first business posting on the new ledger ends the cheap rollback. Before it, going back means simply reopening the legacy system; after it, going back is a second migration.',
    productionImplications:
      'Plan the decision point explicitly: who decides, by what time on the cut-over weekend, on which evidence, and what the rollback is. Keep the legacy ledger read-only afterwards for audit queries and for the retention period the regulator requires. Row counts alone are weak evidence, because a truncated or mis-mapped amount keeps the count intact; sums per currency and a comparison of every account balance are the minimum, and a sample of accounts compared entry by entry catches transformations that preserve sums but not meaning (a flipped sign, a swapped debit and credit). If history is migrated as opening balances and not as entries, say so in the evidence, and make sure the opening entries themselves balance.',
    misconceptions: [
      {
        claim: 'Matching row counts between source and target prove that a migration is correct.',
        correction: 'Counts prove that nothing was dropped or duplicated. They say nothing about amounts, signs, currencies or account mapping.',
      },
      {
        claim: 'Reconciliation can be finished in the days after go-live, as long as the system is up.',
        correction: 'Once new postings arrive, the target no longer equals the migrated source, differences can no longer be attributed cleanly, and rollback becomes a migration in the other direction.',
      },
    ],
    modelAnswer:
      'I start by agreeing the control totals with finance: counts of accounts and entries, sums per currency and account type, the sum of balances, with zero tolerance. Then I rehearse the whole thing on a production copy, including the comparison, until it reconciles without manual fixes. On the weekend I freeze postings on the legacy ledger and only then compute the source totals, because totals on moving data cannot be matched. I load into the new ledger while it is closed to business. Then I compute the same totals independently on the target and compare, and every difference gets a cause. Only after sign-off on that evidence do I open the new ledger, because the first new posting is the point where rollback stops being cheap.',
    followUps: [
      {
        prompt: 'The business cannot accept a posting freeze of more than 30 minutes. How does the plan change?',
        difficulty: 'advanced',
        keyPoints: [
          'Migrate history in advance up to a watermark, then replay the delta, so the freeze only covers the final delta and the comparison',
          'Alternatively run both ledgers in parallel (dual posting or shadow posting) and reconcile them daily before switching the system of record',
          'Control totals are then taken per watermark and for the delta, and the comparison must be fast enough to fit the window, so it is automated and rehearsed for time',
          'The legacy data before the watermark must be immutable, or changes to it must be captured and replayed',
        ],
      },
      {
        prompt: 'The sum of balances differs by 0.37 EUR across 1.2 million accounts. The programme manager asks you to accept it. What do you do?',
        difficulty: 'expert',
        keyPoints: [
          'Do not accept an unexplained difference: the amount says nothing about the size of the underlying errors, which may be large and offsetting',
          'Narrow it down: compare per currency, per account type, then per account, to find the affected rows',
          'Typical causes: scale or rounding in the transformation, a currency with a different exponent, accounts excluded by a filter, a sign convention',
          'Present the explained cause and the options; materiality and acceptance are decisions for finance, taken on explained differences only',
          'If it cannot be explained inside the window, the plan\'s rollback criterion applies',
        ],
      },
    ],
    prerequisites: ['Trial balance and double-entry basics', 'Backward-compatible schema migrations', 'Reconciliation'],
    versions: [],
    references: [
      { title: 'Martin Fowler and Pramod Sadalage: Evolutionary Database Design', url: 'https://martinfowler.com/articles/evodb.html', kind: 'article' },
      { title: 'Monolith to Microservices (Sam Newman)', kind: 'book', locator: 'Chapter 4, Decomposing the Database' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'financial-ledger-003',
    tags: ['idempotency-key', 'posting-api', 'exactly-once-effect', 'unique-constraint', 'outbox'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Making ledger postings safe to retry',
    prompt:
      'You own the ledger service of a fictional payments company. Other services call `POST /postings` to record money movements, and a Kafka consumer posts settlement events. Last month a network incident caused clients to time out and retry: 212 movements were posted twice, and one retry that carried a *different amount* under the same client reference was also accepted.\n\nDesign the posting path so that a retry can never create a second posting. Cover the API contract, what is stored and in which transaction, concurrent duplicates, a reused key with a different payload, the Kafka path, and how you would prove it works.',
    rubric: [
      { id: 'client-key', text: 'Requires a caller-supplied idempotency key that identifies the business operation and is stable across retries, and explains why a server-generated id cannot do this', weight: 3, level: 'must' },
      { id: 'atomic-with-effect', text: 'Records the key in the same database transaction as the ledger entries, protected by a unique constraint, so key and effect commit or roll back together', weight: 3, level: 'must' },
      { id: 'replay-response', text: 'On a repeated key returns the original outcome (same posting id and status) instead of an error or a second posting', weight: 3, level: 'must' },
      { id: 'payload-mismatch', text: 'Stores a fingerprint of the request and rejects a reused key with a different payload', weight: 2, level: 'senior' },
      { id: 'concurrency', text: 'Handles two identical requests in flight at once through the unique constraint or a lock, and says what the loser receives', weight: 2, level: 'senior' },
      { id: 'no-check-then-act', text: 'Rules out read-then-insert without a constraint, and a cache-only deduplication whose state can be lost or expire independently of the ledger', weight: 2, level: 'senior' },
      { id: 'kafka-path', text: 'Applies the same mechanism to the consumer: deduplicates on a business event id in the posting transaction, because delivery is at least once', weight: 2, level: 'senior' },
      { id: 'key-scope-retention', text: 'Defines scope and lifetime of keys: per caller, how long they are retained, and what a retry after expiry means for a ledger', weight: 2, level: 'staff' },
      { id: 'downstream', text: 'Publishes resulting events through an outbox written in the same transaction, and expects consumers to be idempotent too', weight: 2, level: 'staff' },
      { id: 'proof', text: 'Proves it: concurrency and fault-injection tests, a uniqueness invariant checked continuously, reconciliation as the backstop, and a clean-up of the 212 duplicates by reversal', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Deduplicates by "same amount and account within a few seconds", which blocks legitimate repeated payments and misses slow retries',
      'Checks for the key with a SELECT and then inserts, with no unique constraint',
      'Keeps idempotency state only in a cache with a TTL, separate from the ledger transaction',
      'Claims that Kafka exactly-once delivery makes consumer-side deduplication unnecessary',
      'Deletes the duplicate postings instead of reversing them',
    ],
    explanation:
      'The rubric describes signals of a strong answer; several sound designs exist and details such as status codes are choices.\n\n**Why retries duplicate.** A timeout tells the client nothing about whether the server committed. The only safe client behaviour is to retry, so the server must be able to recognise the retry. That requires an identifier chosen by the caller *before* the first attempt: an idempotency key that names the business operation (for example the payment id plus the movement type), sent on every attempt.\n\n**The core mechanism.** In one database transaction: insert the key into a table with a unique constraint on (caller, key), insert the balanced ledger entries, store the response to return, and commit. Because key and entries share a transaction, there is no window in which one exists without the other.\n\n- If the insert of the key violates the constraint, the operation already happened (or is happening): read the stored outcome and return it, with the same posting id.\n- Two identical requests at once: the second insert blocks on the first transaction\'s uncommitted row, then fails when it commits. The loser returns the stored outcome, or a "request in progress" conflict that the client retries.\n- Same key, different payload: compare a stored hash of the canonical request. A mismatch is a client defect and is rejected, never applied.\n\n**What does not work.** A SELECT followed by an INSERT without a constraint lets two concurrent requests both see "not found". A cache entry with a TTL can vanish while the posting remains, or survive while the posting rolled back. Heuristics on amount and time cannot tell a retry from a legitimate second payment.\n\n**Kafka path.** Delivery is at least once: a consumer that crashes after committing the database transaction and before committing its offset will see the event again. The event carries a business id; the consumer uses it as the idempotency key in the same posting transaction. Kafka transactions make offset commits and produced records atomic within Kafka; they do not make a write to an external database exactly once.\n\n**Retention.** For a ledger, the safest key is one derived from the business identity of the movement and kept as long as the posting, as a unique column on the posting itself. If a separate key table is expired after some period, a retry after expiry would be treated as new, so the expiry must exceed every realistic retry horizon, including replays from a dead-letter queue.\n\n**Downstream.** Events about the posting are written to an outbox table in the same transaction and relayed afterwards, so a posting is never announced without existing, or the reverse.\n\n**Clean-up.** The 212 duplicates are reversed with linked entries, after the affected set has been established by matching on client reference, and the result is reconciled.',
    productionImplications:
      'Idempotency is a contract with every caller, so publish it: which header or field carries the key, what happens on replay, on mismatch and on a concurrent duplicate, and how long keys are honoured. Monitor replays as a metric; a spike means some client is timing out. Make the server-side timeout shorter than the client\'s, so the common case is a clear answer and not an ambiguous one. Test the property directly: fire the same request from many threads and assert exactly one posting; kill the service between commit and response and assert that the retry returns the original id. Keep a scheduled invariant check (no two postings with the same business key) and the external reconciliation as independent backstops, because a defence that is only tested by the code it protects will eventually fail silently.',
    misconceptions: [
      {
        claim: 'Exactly-once delivery from the message broker makes the consumer\'s database writes exactly once.',
        correction: 'Broker guarantees end at the broker. A write to another system is made effectively-once by an idempotent consumer: a unique business key committed with the effect.',
      },
      {
        claim: 'An idempotency check in a cache in front of the service is equivalent to one in the database.',
        correction: 'The cache and the ledger commit separately, so each can exist without the other after a failure. Only state committed atomically with the effect is a guarantee.',
      },
    ],
    modelAnswer:
      'The root problem is that a timeout is ambiguous, so clients must retry and the server must recognise the retry. I make an idempotency key mandatory on the posting API. The caller derives it from the business operation, for example the payment id plus the leg, so it is identical on every attempt.\n\nOn the server, one database transaction inserts the key into a table with a unique constraint per caller, inserts the balanced entries, and stores the response. If the key insert hits the constraint, the work was already done, so I return the stored result with the same posting id. Two requests in flight at once are resolved by the constraint: the second one waits and then gets the original outcome. I also store a hash of the request, and a reused key with a different payload is rejected, which is the different-amount case from the incident.\n\nI would not accept a select-then-insert without the constraint, or a cache with a TTL, because neither is atomic with the posting.\n\nThe Kafka consumer uses the same mechanism with the event\'s business id, because delivery is at least once and the offset commit is not atomic with my database. Events I emit go through an outbox in the same transaction.\n\nFor a ledger I keep the business key as a unique column on the posting itself, for as long as the posting exists. To prove it, I run a concurrency test that sends the same request from fifty threads and expects one posting, a fault-injection test that kills the process after commit, a scheduled uniqueness check, and reconciliation. The 212 existing duplicates I reverse with linked entries, never delete.',
    followUps: [
      {
        prompt: 'What exactly does the second of two simultaneous identical requests experience in PostgreSQL at the default isolation level?',
        difficulty: 'advanced',
        keyPoints: [
          'Its INSERT of the key waits on the uncommitted row of the first transaction, because of the unique index',
          'If the first commits, the second gets a unique violation (or does nothing with ON CONFLICT DO NOTHING) and then reads the stored outcome',
          'If the first rolls back, the second insert succeeds and it performs the posting',
          'The handler must treat the violation as the replay path, not as a server error, and must not hold the wait longer than its own timeout',
        ],
        modelAnswer:
          'Under read committed, the second transaction\'s insert into the key table blocks, because the unique index sees an uncommitted conflicting row. When the first transaction commits, the second gets a unique violation, or zero rows inserted if I use on conflict do nothing, and my handler then loads the stored outcome and returns it. If the first one rolls back, the second insert goes through and that request does the posting. So exactly one of them wins in every case. The detail to get right is to treat the conflict as the normal replay path and to bound the wait with a lock or statement timeout shorter than the client timeout.',
      },
      {
        prompt: 'A posting consists of one business operation that touches the ledger and also calls an external bank API. How far does the idempotency key take you?',
        difficulty: 'expert',
        keyPoints: [
          'The key makes the local posting atomic and repeatable; it cannot make the external call part of the database transaction',
          'Record intent first (a pending state with the key), call the bank with an idempotency key of its own derived from the same business id, then record the outcome',
          'A crash between steps leaves a pending record that a recovery job resolves by querying the bank or retrying with the same key',
          'If the bank offers no idempotency, reconcile against its statements and design a compensating reversal',
          'Never hold the database transaction open across the external call',
        ],
        modelAnswer:
          'The key gives me exactly-once effect inside my own database, nothing more. The bank call cannot join that transaction, so I make the process a small state machine. First I commit a pending record with the key. Then I call the bank and pass an idempotency key derived from the same business id, so my retry is safe on their side as well. Then I commit the outcome and the final entries. If I crash in between, a recovery job finds the pending record and either asks the bank for the status or repeats the call with the same key. If the bank has no idempotency support, I cannot prevent a duplicate there, so I rely on reconciling with its statements and on a compensating reversal. And I never keep a database transaction open while waiting for the bank.',
      },
    ],
    prerequisites: ['At-least-once delivery', 'Unique constraints and transactions', 'Double-entry postings', 'Transactional outbox'],
    versions: [],
    references: [
      { title: 'Designing Data-Intensive Applications (Martin Kleppmann)', kind: 'book', locator: 'Chapter 12, The End-to-End Argument for Databases: operation identifiers' },
      {
        title: 'IETF HTTPAPI draft: The Idempotency-Key HTTP Header Field',
        url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/',
        kind: 'spec',
      },
      { title: 'Stripe API reference: Idempotent requests', url: 'https://docs.stripe.com/api/idempotent_requests', kind: 'official' },
    ],
    estimatedSeconds: 780,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'financial-ledger-004',
    tags: ['double-entry', 'immutability', 'derived-balance', 'invariants', 'audit-trail'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Ledger invariants and why balances are derived',
    prompt:
      'A colleague proposes to simplify the ledger you own: keep one row per account with a `balance` column that each payment updates in place, and archive the entries table after 90 days "because nobody reads it and summing it is slow".\n\nExplain which invariants your double-entry ledger enforces and where, why balances are derived from immutable entries, and how you would address the performance concern without giving that up.',
    rubric: [
      { id: 'balanced', text: 'States the core invariant: within every transaction, debits equal credits (entries sum to zero) per currency, so money is moved and never created or destroyed', weight: 3, level: 'must' },
      { id: 'immutable', text: 'States that posted entries are never updated or deleted; corrections are new reversing or adjusting entries linked to the original', weight: 3, level: 'must' },
      { id: 'derived', text: 'Explains that a balance is a derived value, the sum of entries, and what is lost if only the balance is kept: history, explanation, reproducibility, the ability to detect corruption', weight: 3, level: 'must' },
      { id: 'enforcement', text: 'Says where invariants are enforced: in the write path within one transaction, by database constraints and privileges where possible, and by independent periodic checks', weight: 2, level: 'senior' },
      { id: 'cached-balance', text: 'Solves read performance with a stored balance treated as a cache or snapshot: updated in the same transaction as the entries, or snapshot plus later entries, and always rebuildable', weight: 3, level: 'senior' },
      { id: 'concurrency', text: 'Addresses concurrent postings against one account, for example two withdrawals: row lock, conditional update or serializable isolation for the sufficient-funds check', weight: 2, level: 'senior' },
      { id: 'as-of', text: 'Mentions capabilities that only entries give: balance as of any date, value date versus booking date, back-valued corrections', weight: 2, level: 'staff' },
      { id: 'retention', text: 'Treats archiving as a storage-tiering and retention question governed by regulation, with period-closing snapshots, not as deletion of the source of truth', weight: 2, level: 'staff' },
      { id: 'persuasion', text: 'Engages with the colleague\'s real problem and offers a measured alternative instead of only refusing', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Accepts the mutable balance as the only record because it is simpler',
      'Describes double entry as "writing every amount twice" without the sum-to-zero invariant',
      'Proposes fixing a wrong entry with an UPDATE',
      'Stores a balance next to the entries with no statement of which one is authoritative or how they are kept in agreement',
    ],
    explanation:
      'The rubric lists signals of a strong answer, not one required design.\n\n**Invariants.**\n\n1. *Balanced transactions.* A transaction is a set of entries that sum to zero per currency. A payment debits one account and credits another by the same amount. Consequently the sum over all accounts is always zero, which gives a cheap global check.\n2. *Immutability.* Posted entries are facts. A mistake is corrected by posting a reversal or an adjustment that references the original, so the record shows both the error and its correction.\n3. *Completeness.* Every entry belongs to exactly one transaction and one account; every balance is the sum of that account\'s entries.\n\n**Why derive the balance.** A balance updated in place is the *result* of history with the history thrown away. With only a balance you cannot answer why it has its value, what it was last Tuesday, or whether it is right; a lost update or a bug changes it without trace, and there is nothing to recompute it from. With entries, the balance is checkable: recompute and compare.\n\n**Where to enforce.** In the posting transaction: validate the sum to zero, then insert all entries atomically. In the database: no UPDATE or DELETE privilege on the entries table for the application role, foreign keys to account and transaction, and a constraint or deferred trigger for the zero sum where the database allows it. Independently: a scheduled job that recomputes balances and the global sum and alerts on any difference.\n\n**Performance without giving it up.** Keep a `balance` column, but as a *projection*: updated in the same transaction as the entries (and lockable for a sufficient-funds check), or computed as the last period snapshot plus the entries since. It can always be rebuilt from entries, and the nightly check proves that it agrees. Old entries can move to cheaper partitions or storage once a period is closed and a snapshot exists, within the legal retention period. They stay available; they are not deleted.',
    productionImplications:
      'The stored balance and the entries will disagree at some point, through a bug, a manual fix or a partial failure, and the design must say in advance which one wins: the entries. Run the balance-versus-entries check continuously and treat a difference as an incident. For hot accounts, such as a fee income account that every payment credits, a balance row updated by every transaction is a lock contention point; solve that with append-only entries and periodic aggregation for that account type, not by weakening the invariant. Partition the entries table by booking period so that closing, archiving and recomputation work on bounded ranges. Auditors and regulators ask for the history behind any balance for years, which is the practical reason that archiving after 90 days is a retention decision and not an engineering one.',
    misconceptions: [
      {
        claim: 'Double entry is redundancy inherited from paper bookkeeping and adds nothing in a database.',
        correction: 'It is an invariant, not a copy: every movement has a source and a destination, so value cannot appear or vanish, and the zero sum is a check that detects a whole class of defects.',
      },
      {
        claim: 'Deriving balances from entries means summing the whole history on every read.',
        correction: 'Balances are cached or snapshotted. The point is that the cache is rebuildable and verifiable from the entries, not that it must not exist.',
      },
    ],
    modelAnswer:
      'I would start by agreeing that the read-performance concern is real, and then separate it from the source of truth.\n\nThe ledger enforces three things. Every transaction is balanced: its entries sum to zero per currency, so money only moves between accounts. Entries are immutable: a mistake is fixed with a linked reversal, never an update. And every balance is the sum of the account\'s entries.\n\nIf we keep only a balance updated in place, we keep the result and discard the explanation. We could not say why an account holds what it holds, what it held at month end, or whether a lost update corrupted it, and there would be nothing to rebuild it from. With entries I can recompute and compare, and that is how most defects get found.\n\nFor performance I would keep a balance column, as a projection. It is updated in the same transaction as the entries, with a row lock when I need a sufficient-funds check, or it is a period snapshot plus recent entries. A nightly job recomputes from entries and alerts on any difference, and if they disagree, the entries win.\n\nOn the ninety days: I would partition entries by period and move closed periods to cheaper storage once a snapshot exists, but how long they are kept is a regulatory retention question that finance and compliance answer. I would enforce immutability in the database too, by removing update and delete rights from the application role.',
    followUps: [
      {
        prompt: 'Two withdrawals of 80 arrive at the same moment for an account holding 100. How does your design make sure only one succeeds?',
        difficulty: 'advanced',
        keyPoints: [
          'The check and the posting must be atomic with respect to other postings on the same account',
          'Options: SELECT ... FOR UPDATE on the account balance row; a conditional UPDATE (`SET balance = balance - 80 WHERE balance >= 80`) with a row-count check; or serializable isolation with retry',
          'Under read committed without a lock, both transactions read 100 and both succeed: a lost update or write skew',
          'The entries and the balance update commit in one transaction; the loser gets a business rejection, not a retry storm',
        ],
        modelAnswer:
          'The sufficient-funds check and the posting have to be one atomic step per account. My default is a row lock on the account\'s balance row: select for update, check, insert the entries, update the balance, commit. The second transaction waits, then sees twenty and is rejected. A conditional update that subtracts only where the balance is at least eighty, followed by a check of the affected row count, achieves the same without an explicit read. Serializable isolation with retry also works. What does not work is reading the balance under read committed without a lock, because both transactions read a hundred and both post.',
      },
      {
        prompt: 'How would you enforce "entries of a transaction sum to zero" in the database itself, and what are the limits?',
        difficulty: 'expert',
        keyPoints: [
          'A row-level CHECK cannot express a multi-row condition',
          'Options: a deferred constraint trigger that validates the sum at commit; inserting all entries of a transaction through one stored procedure; or modelling a transfer as a single row with debit account, credit account and amount, which is balanced by construction',
          'Triggers add cost and must cover multi-currency transactions (sum per currency)',
          'Keep an independent periodic check as well, because constraints can be disabled during maintenance or bypassed by privileged scripts',
        ],
        modelAnswer:
          'A check constraint only sees one row, so it cannot express a sum across the entries of a transaction. I see three options. A deferred constraint trigger that fires at commit and verifies that the entries of each touched transaction sum to zero per currency. A single write path, such as a stored procedure, that is the only thing allowed to insert entries. Or a model where a simple transfer is one row with a debit account, a credit account and an amount, which cannot be unbalanced; multi-leg transactions then need the first or second option. Whichever I choose, I keep the scheduled global check, because a constraint can be disabled during a maintenance window, and the independent check is what would tell me.',
      },
    ],
    prerequisites: ['Debits and credits', 'Transactions and isolation levels', 'Append-only data models'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Accounting Transaction', url: 'https://martinfowler.com/eaaDev/AccountingTransaction.html', kind: 'article' },
      { title: 'Martin Fowler: Accounting Entry', url: 'https://martinfowler.com/eaaDev/AccountingEntry.html', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Martin Kleppmann)', kind: 'book', locator: 'Chapter 11, Databases and Streams: State, Streams, and Immutability' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
