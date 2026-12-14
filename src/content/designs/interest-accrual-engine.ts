import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-interest-accrual-engine',
  title: 'Interest accrual engine',
  summary:
    'Accrue interest every day on millions of loan and deposit accounts, post it to the ledger exactly once, and be able to reproduce and explain any figure years later, including after rates and transactions are corrected backwards in time.',
  difficulty: 'expert',
  tags: ['interest', 'accrual', 'batch', 'bitemporal', 'decimal', 'rounding', 'idempotency', 'reproducibility', 'reconciliation'],
  relatedModules: ['financial', 'databases', 'distributed-systems', 'testing'],
  estimatedMinutes: 90,

  sections: {
    problem: {
      brief:
        'A lender holds 12 million loan and deposit accounts. After the close of each business day it must work out the interest each account earned or owes for that day and post it to the ledger before the next day opens. Channels also ask on demand: "how much interest has accrued on this account up to today?" and "what is the payoff amount on the 25th?"\n\nRates change on effective dates. Transactions are sometimes recorded late with an earlier value date, and rates are occasionally entered wrongly and corrected afterwards. Customers, auditors and regulators can challenge any figure, even years later, and the answer "we cannot reconstruct it" is not acceptable.\n\nDesign the accrual engine: the calculation, the reference data it depends on, the daily batch, the on-demand path, the posting to the ledger, and the handling of backdated corrections.',
      prompts: [],
      reference:
        'The formula is one line: balance times rate times a day-count fraction. Everything difficult is around it. Which balance and which rate applied on that day, as known when? In what order are the operations performed, and when is the result rounded? What happens when the batch dies half-way, or is started twice? How is a figure corrected without rewriting history, and how is a three-year-old figure reproduced after the code and the rate tables have changed many times? A strong answer treats the calculation as a pure function of explicitly versioned inputs, treats the batch as a restartable and idempotent distribution of that function over accounts, and treats posting as a separate exactly-once problem.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements, including the conventions the calculation must support and what "correcting" means.',
      prompts: ['What exactly is computed per account per day, and from which inputs?', 'How do accrual and capitalization differ?', 'What must happen when an input changes for a past date?'],
      reference:
        '- **Daily accrual** per account and calendar day: principal balance × annual rate × day-count fraction, according to the account\'s product terms.\n- **Day-count conventions** per product: actual/365 fixed, actual/360, 30/360 in its variants, actual/actual.\n- **Rates:** fixed, or reference rate plus margin, optionally tiered by balance; every rate has an effective date range.\n- **Accrual versus capitalization:** accrual recognises interest daily on an accrued-interest account; capitalization (or billing, or payout) moves the accumulated amount to the customer\'s balance on the product\'s schedule.\n- **On demand:** accrued interest up to a date, and a projected payoff amount for a future date, using the same calculation as the batch.\n- **Backdated corrections:** when a balance or a rate changes for past dates, recompute the affected days and post the *difference* as an adjustment. Earlier results are kept, marked as superseded.\n- **Explain:** for any accrual, show the inputs, the versions of reference data and calculation code, and the arithmetic.\n- **Post to the ledger:** loans debit accrued interest receivable and credit interest income; deposits debit interest expense and credit accrued interest payable.\n- **Run control:** start, monitor, restart and scope a run (all accounts, a product, a list).\n\nOut of scope unless asked: tax withholding, repayment schedules, fees, penalty interest rules.',
      rubric: [
        { id: 'formula-inputs', text: 'Names the inputs of the daily calculation: balance, rate, day-count convention, date', weight: 2, level: 'must' },
        { id: 'conventions', text: 'Requires several day-count conventions selected per product', weight: 2, level: 'must' },
        { id: 'accrue-vs-capitalize', text: 'Separates accrual from capitalization and their different ledger effects', weight: 2, level: 'senior' },
        { id: 'corrections', text: 'Handles backdated changes by recomputation and adjustment, keeping superseded results', weight: 3, level: 'must' },
        { id: 'explain', text: 'Requires an explanation of any figure from recorded inputs and versions', weight: 2, level: 'senior' },
        { id: 'same-calc', text: 'Requires on-demand and batch to share one calculation', weight: 2, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements. Be precise about determinism, exactness and the batch window.',
      prompts: ['What does "reproducible" require of the system?', 'What arithmetic rules must be fixed, and by whom?', 'What are the timing constraints of the batch and of on-demand requests?'],
      reference:
        '- **Determinism:** the same inputs and the same calculation version give the same result to the last digit, on any machine, at any time. No dependence on the wall clock, locale, iteration order or floating-point hardware.\n- **Reproducibility:** for any posted figure the engine can retrieve the inputs as they were known at the time and the calculation version used, and compute the same figure again.\n- **Exactness:** decimal arithmetic with a written policy: internal precision, rounding mode, the point at which rounding happens, and what happens to the remainder. This is a product and legal decision that engineering implements and versions; it is not left to library defaults.\n- **Exactly-once effect:** each account-day is posted to the ledger once, however often the batch or a step is retried. A missed accrual is as wrong as a doubled one.\n- **Batch window:** all accounts complete within 90 minutes of the end-of-day cut-off, with enough headroom to rerun after a failure.\n- **Restartability:** a failed run resumes from checkpoints without manual cleanup.\n- **On demand:** p99 around 200 ms; availability around 99.9%.\n- **Control:** a run is complete only when its control totals reconcile with the ledger.\n- **Retention:** accrual records and their inputs are kept for the regulatory period, typically seven to ten years.',
      rubric: [
        { id: 'determinism', text: 'Requires bit-for-bit determinism and lists what must not influence the result', weight: 3, level: 'must' },
        { id: 'reproducibility', text: 'Requires inputs as known at the time and the calculation version to be retrievable', weight: 3, level: 'must' },
        { id: 'rounding-policy', text: 'Requires an explicit, owned, versioned rounding policy', weight: 3, level: 'must' },
        { id: 'window-headroom', text: 'States the batch window with headroom for a rerun', weight: 2, level: 'senior' },
        { id: 'missed-equals-double', text: 'Treats a missed accrual as seriously as a duplicate', weight: 2, level: 'senior' },
        { id: 'control-totals', text: 'Makes reconciliation of control totals a completion criterion', weight: 2, level: 'staff' },
      ],
    },
    workload: {
      brief:
        'Assume: 12 million accounts, one accrual per account per calendar day, a 90-minute window after cut-off, a worker that sustains about 400 accounts per second (dominated by reading inputs and writing results), a few thousand on-demand requests per minute during the day, and backdated corrections touching about 0.5% of accounts on a normal day, with rare rate corrections touching a whole product.',
      prompts: ['What shape does the load have over a day?', 'Which dependency does the batch stress most?', 'How do corrections differ from the daily run as a workload?'],
      reference:
        'The load is a cliff: nothing for most of the day, then 12 million calculations with their reads and writes compressed into the window. The calculation itself is microseconds of CPU; the time goes into fetching balances and rates in bulk and writing accrual records and postings. The ledger is the dependency under most stress, because it receives millions of postings in the same window and has its own contention on shared income and expense accounts.\n\nAccounts are independent of each other, which makes the batch naturally parallel. On-demand traffic is light, spiky around month-end, and must not compete with the batch for the same connections.\n\nCorrections are the same calculation with a different scope: usually a few accounts over a few weeks of dates, occasionally one product over months, which is larger than a daily run. The design should use one mechanism for both.',
      rubric: [
        { id: 'cliff', text: 'Describes the batch as a concentrated burst inside a window', weight: 1, level: 'must' },
        { id: 'io-bound', text: 'Recognises the work as dominated by bulk reads and writes, not by arithmetic', weight: 2, level: 'senior' },
        { id: 'ledger-stress', text: 'Identifies the ledger as the most stressed dependency', weight: 2, level: 'senior' },
        { id: 'corrections-same-mechanism', text: 'Treats corrections as the same computation over a different scope, sometimes larger than a daily run', weight: 2, level: 'staff' },
      ],
    },
    capacity: {
      brief: 'Size the batch and get a feeling for the arithmetic. Work through the steps below.',
      prompts: ['How much parallelism does the window require, and what headroom do you want?', 'What does the rounding step tell you about the rounding policy?'],
      reference:
        'Finishing 12 million accounts in the full 90-minute window needs about 2,222 accounts per second; finishing in half the window, so that a complete rerun still fits, needs about 4,444 per second, which is 12 workers at 400 accounts per second each. A year of accrual records is about 4.4 billion rows and roughly 1.1 TB, so the table is partitioned by accrual date from the start. One day of interest on a typical balance is a few tens of currency units with a long decimal tail, and rounding each day independently can drift by up to 182.5 minor units per account per year from the exact figure. That is the reason to decide deliberately where rounding happens and what happens to the remainder.',
      rubric: [
        { id: 'throughput', text: 'Derived the required throughput from accounts and window', weight: 2, level: 'must' },
        { id: 'headroom', text: 'Sized workers for a rerun within the window, not for the bare minimum', weight: 2, level: 'senior' },
        { id: 'storage', text: 'Estimated row count and storage and concluded the table must be partitioned by date', weight: 1, level: 'senior' },
        { id: 'rounding-drift', text: 'Quantified rounding drift and connected it to the rounding policy', weight: 2, level: 'staff' },
      ],
    },
    api: {
      brief: 'Define the interfaces: on-demand queries, run control, correction requests and the posting contract with the ledger.',
      prompts: ['What does an on-demand answer contain besides the amount?', 'What identifies a run, and what happens if the same run is requested twice?', 'What is the idempotency key of a posting, and what must it not contain?'],
      reference:
        '```\nGET  /v1/accounts/{id}/accrued-interest?asOf=2026-03-14\n     -> { "amount": "412.37", "currency": "EUR", "asOf": "2026-03-14",\n          "knownAt": "2026-03-15T01:10:00Z", "calcVersion": "41", "unpostedRemainder": "0.00381207" }\nPOST /v1/quotes/payoff          { "accountId": "...", "payoffDate": "2026-03-25" }\nGET  /v1/accruals/{accountId}/{date}/explanation\n     -> inputs (balance, rate and its version, convention, day-count fraction),\n        calculation version, intermediate values, rounding applied, superseded revisions\n\nPOST /v1/runs                   { "businessDate": "2026-03-14", "scope": "ALL" }\n     -> one run per (business date, scope); a repeat returns the existing run\nGET  /v1/runs/{id}              -> status, partitions done, control totals\nPOST /v1/recalculations         { "scope": { "accountId": "..." } | { "rateId": "..." },\n                                  "fromDate": "2026-03-03", "reason": "...", "sourceEventId": "..." }\n```\n\n**Posting contract with the ledger** (batch endpoint, each item independently keyed):\n\n```\n{ "idempotencyKey": "accrual:{accountId}:{accrualDate}:{revision}",\n  "effectiveDate": "2026-03-14",\n  "lines": [ debit accrued interest receivable (account), credit interest income ] }\n```\n\nThe key identifies the **business fact** (this account, this day, this revision). It contains no run id, attempt number, worker id or timestamp, because those differ between retries and would turn a retry into a second posting.\n\nAmounts travel as decimal strings, never as binary floating-point numbers.',
      rubric: [
        { id: 'known-at', text: 'On-demand answers state the as-of date, the knowledge time and the calculation version', weight: 2, level: 'senior' },
        { id: 'explain-endpoint', text: 'Offers an explanation of a specific accrual', weight: 2, level: 'senior' },
        { id: 'run-identity', text: 'Identifies a run by business date and scope so a duplicate start attaches to the existing run', weight: 2, level: 'must' },
        { id: 'posting-key', text: 'Uses a posting key per account, day and revision with no attempt-specific parts', weight: 3, level: 'must' },
        { id: 'decimal-strings', text: 'Transfers amounts as decimal strings', weight: 1, level: 'must' },
      ],
    },
    dataModel: {
      brief: 'Design the data model for reference data, accrual results and batch control, and write down the calculation and rounding rules.',
      prompts: [
        'How do you store rates so that "the rate for day D as we knew it at time T" can be answered?',
        'What does one accrual record contain, and how is a correction represented?',
        'State your rounding policy: precision, mode, when, and what happens to the remainder.',
        'What does the batch need to store to be restartable?',
      ],
      reference:
        '**Bitemporal reference data.** A rate row has two independent time ranges: `effective_from / effective_to` (the dates the rate applies to) and `recorded_at / superseded_at` (when the system knew it). Rows are never updated in place; a correction closes the old row\'s knowledge range and inserts a new one. "Rate for day D as known at T" is a query on both ranges. Product terms and calendars are stored the same way.\n\n**Accrual record**, unique on (account, accrual date, revision):\n\n- inputs **by value**: principal used, rate used, convention, day-count fraction;\n- inputs **by reference**: rate version id, balance source and its knowledge time, input hash;\n- `calc_version`; unrounded amount; amount posted; remainder carried;\n- run id, status, `supersedes` (previous revision).\n\nStoring inputs by value makes explanation independent of every other system; the references allow the inputs themselves to be checked.\n\n**The calculation is a pure function:** `accrue(terms, principal, rate, date, carried_remainder, calc_version) -> (unrounded, to_post, new_remainder)`. No I/O, no clock, no ambient configuration. A separate stage resolves inputs.\n\n**Arithmetic and rounding (one sound policy):** decimal types only. Multiply before dividing: `principal × rate × days / basis`, evaluated at a fixed internal scale of ten decimal places, rounded half-even at that scale. Add the carried remainder; post the part that is a whole number of minor units; carry the rest to the next day. The sum of postings then never differs from the exact accrual by more than one minor unit. Rounding each day independently is simpler and is a legitimate alternative when the contract says so. Either way the policy is written down, belongs to the product, and is part of `calc_version`.\n\n**Day counts** are computed as the difference of cumulative day counts between two dates, so that conventions such as 30/360, in which some calendar days count zero and others several, come out right.\n\n**Corrections:** a new revision for each affected account-day. The posting is the difference between the new revision and the previous one, keyed by the new revision. Nothing is deleted. If the recomputed inputs hash to the same value as the latest revision, no revision is created.\n\n**Batch control:** `runs` (business date, scope, pinned knowledge time, pinned calculation version, status, control totals) and `run_partitions` (run, partition number, lease owner and epoch, status, count, sum).',
      rubric: [
        { id: 'bitemporal', text: 'Stores reference data with effective time and knowledge time and never updates rows in place', weight: 3, level: 'must' },
        { id: 'record-inputs', text: 'Records the inputs and versions used with every accrual', weight: 3, level: 'must' },
        { id: 'pure-function', text: 'Defines the calculation as a pure function separate from input resolution', weight: 3, level: 'senior' },
        { id: 'rounding-stated', text: 'States precision, rounding mode, rounding point and treatment of the remainder', weight: 3, level: 'must' },
        { id: 'operation-order', text: 'Fixes the order of operations (multiply before divide) as part of the definition', weight: 1, level: 'staff' },
        { id: 'revisions', text: 'Represents corrections as revisions with delta postings, and avoids empty revisions', weight: 2, level: 'senior' },
        { id: 'run-pinning', text: 'A run pins its knowledge time and calculation version', weight: 2, level: 'senior' },
        { id: 'day-count-difference', text: 'Derives daily day counts from cumulative counts so non-actual conventions work', weight: 2, level: 'staff' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: how a run is started and divided, how workers obtain inputs and persist results, how results reach the ledger, the on-demand path, and what triggers and performs corrections.',
      prompts: ['What is the unit of work, and how is it claimed and checkpointed?', 'What is committed together with an accrual record?', 'How does the run know it is finished and correct?'],
      reference:
        'A **batch coordinator** creates the run for the business date: it pins the knowledge time and calculation version, records the manifest of the end-of-day balance snapshot exported by the ledger, and creates a fixed number of **partitions** by stable hash of the account id.\n\n**Accrual workers** lease partitions from the engine database. For each chunk of about a thousand accounts a worker loads balances from the snapshot and reference data as known at the pinned time, runs the pure calculation, and commits in **one local transaction**: the accrual records, the outbox rows for posting, and the partition checkpoint, guarded by the lease epoch.\n\nA **posting relay** reads the outbox and sends batches of individually keyed entries to the **ledger service**, retrying until each is acknowledged.\n\nThe **accrual API** serves on-demand requests with the same calculation library, reading stored accruals and computing the open days. It also accepts recalculation requests, which arrive mostly as events (a backdated transaction from the ledger, a changed rate) and become runs with a narrower scope.\n\nA **reconciliation worker** compares control totals, per partition and per run, with what the ledger reports, and only then marks the run complete. Reference data lives in its own service and bitemporal store.',
      rubric: [
        { id: 'partitioned', text: 'Divides the run into stable partitions that workers lease and checkpoint', weight: 3, level: 'must' },
        { id: 'one-transaction', text: 'Commits results, posting intent and checkpoint in one local transaction', weight: 3, level: 'must' },
        { id: 'outbox-posting', text: 'Posts to the ledger through an outbox with per-account keys', weight: 2, level: 'senior' },
        { id: 'pinned-inputs', text: 'Workers read pinned inputs: a balance snapshot and reference data as of a fixed knowledge time', weight: 3, level: 'senior' },
        { id: 'shared-library', text: 'On-demand and batch use the same calculation library and version resolution', weight: 2, level: 'senior' },
        { id: 'recon-gate', text: 'A reconciliation step gates completion of the run', weight: 2, level: 'senior' },
      ],
    },
    technology: {
      brief: 'Choose technologies and justify them, including the numeric types and the way work is distributed.',
      prompts: ['Which numeric type in code and in the database, and what must you configure explicitly?', 'Database leases, a queue, or a data-processing framework for distributing work?', 'How do you keep an old calculation version runnable?'],
      reference:
        '- **Numeric types:** `BigDecimal` in Java or `decimal.Decimal` in Python with an explicit scale and rounding mode on every division; `NUMERIC` with declared scale in the database. Never `double` or `float`: binary fractions cannot represent most decimal rates, and results would vary with evaluation order. In Python, the calculation must not depend on the ambient decimal context; it passes its own.\n- **Work distribution:** partitions as rows in the relational database, claimed with `SELECT ... FOR UPDATE SKIP LOCKED` and a lease epoch. This puts the checkpoint in the same transaction as the results, which a separate queue cannot do. A queue of partition tasks works too, provided completion is still recorded transactionally with the results. A chunk-oriented batch framework gives restart metadata and retry policies ready-made.\n- **Relational database** for accruals, partitioned by accrual date; bulk inserts per chunk.\n- **Balance input** as an immutable end-of-day extract in object storage, identified by a checksum in the run manifest.\n- **Calculation versions** as immutable, versioned library artefacts kept for the retention period, with their dependency versions pinned, so that an old version can be loaded beside the current one.\n- **A distributed data-processing engine** over snapshots becomes attractive at much larger portfolios; it does not remove the need for an idempotent loader and poster.\n- **Event log** (Kafka) for inbound triggers and outbound accrual events.',
      rubric: [
        { id: 'decimal', text: 'Uses decimal types with explicit scale and rounding, and explains why binary floating point is unacceptable', weight: 3, level: 'must' },
        { id: 'checkpoint-with-results', text: 'Chooses a work-distribution mechanism that lets the checkpoint commit with the results', weight: 2, level: 'senior' },
        { id: 'immutable-inputs', text: 'Reads balances from an immutable, identified snapshot', weight: 2, level: 'senior' },
        { id: 'old-versions-runnable', text: 'Keeps old calculation versions loadable for the retention period', weight: 2, level: 'staff' },
        { id: 'ambient-context', text: 'Removes dependence on ambient numeric context or defaults', weight: 1, level: 'staff' },
      ],
    },
    scaling: {
      brief: 'Explain how the batch scales with the portfolio, what stops scaling first, and how you avoid doing unnecessary work.',
      prompts: ['What happens to the run time if you double the workers?', 'Which shared resources limit you?', 'How do you keep a mass correction from blocking the daily run?'],
      reference:
        'Accounts are independent, so calculation capacity scales linearly with workers until a **shared resource** saturates:\n\n- **The engine database:** write rate of accrual records and their indexes. Use bulk inserts, date-partitioned tables so each day writes into a small fresh partition, and few indexes on the write path.\n- **The ledger:** millions of postings in the window, all touching the same income or expense account. Mitigations are on both sides: a batch endpoint, the ledger not locking a balance row for unconstrained accounts, and, if policy allows, compound entries with one summary line per chunk.\n- **Input reads:** read the snapshot and a preloaded in-memory copy of reference data; never one remote call per account.\n\n**Partitions** are numerous and small (thousands, not dozens), so a failed partition is cheap to redo, skew is smoothed, and workers can be added mid-run.\n\n**Less work:** accounts with zero balance and zero carried remainder need no calculation, but must still be counted as "skipped, zero balance" so that the control count is complete.\n\n**Priorities:** the daily run has a deadline; a mass correction does not. They share the mechanism and run in separate pools with separate rate limits towards the ledger, and corrections are scheduled outside the window.\n\nPosting can trail calculation: the accrual records are complete at the end of the window even if the relay needs longer to drain, provided the accounting cut-off permits.',
      rubric: [
        { id: 'linear-until', text: 'States that workers scale linearly until the engine database or the ledger saturates', weight: 2, level: 'must' },
        { id: 'ledger-hot', text: 'Addresses the ledger\'s hot income and expense accounts', weight: 2, level: 'senior' },
        { id: 'small-partitions', text: 'Prefers many small partitions for cheap retries and even load', weight: 2, level: 'senior' },
        { id: 'count-skipped', text: 'Counts skipped accounts so that completeness can still be proven', weight: 2, level: 'staff' },
        { id: 'separate-pools', text: 'Isolates corrections from the daily run', weight: 1, level: 'senior' },
      ],
    },
    consistency: {
      brief: 'State how exactly-once posting is achieved, what a run sees while the world keeps changing, and how batch and on-demand answers stay consistent with each other.',
      prompts: ['Which steps are at least once, and where is each one deduplicated?', 'A backdated transaction arrives while the run is in progress: does the run see it?', 'Can an on-demand figure differ from the batch figure for the same day?'],
      reference:
        '**Exactly-once effect from at-least-once steps:**\n\n- A partition may be processed more than once (worker crash, lease expiry). The unique key (account, date, revision) on accrual records makes the second insert a no-op, and the checkpoint update is conditional on the lease epoch, so a superseded worker cannot commit.\n- The relay may send a posting more than once. The ledger\'s unique idempotency key per account, day and revision absorbs it.\n- Triggers for recalculation may arrive more than once. They are deduplicated by source event id, and a recalculation whose inputs hash to the same value as the latest revision produces nothing.\n\nThis works **only because recomputation is deterministic**: a retry must produce the same amount under the same key. That is what pinning buys.\n\n**Snapshot semantics of a run:** the run computes from the balance snapshot and from reference data as known at its pinned time. A backdated transaction that arrives during the run is not seen by it. It triggers a recalculation afterwards, which creates a new revision and a delta posting. A run never mixes knowledge from two points in time.\n\n**Batch and on-demand** share the calculation library, the version resolution and the rounding policy, so for a day that has been accrued the on-demand path returns the stored figure, and for open days it computes what the batch would compute with what is known now. Any remaining difference comes from knowledge time, and the response says which knowledge time it used.\n\n**Ledger and engine** are eventually consistent while the relay drains; the reconciliation gate defines when they must agree.',
      rubric: [
        { id: 'three-dedupes', text: 'Identifies each at-least-once step and where it is deduplicated', weight: 3, level: 'must' },
        { id: 'determinism-needed', text: 'Explains that idempotent retries depend on deterministic recomputation from pinned inputs', weight: 3, level: 'senior' },
        { id: 'snapshot-run', text: 'Gives the run snapshot semantics and routes late arrivals to a later revision', weight: 3, level: 'senior' },
        { id: 'batch-on-demand', text: 'Explains how on-demand and batch figures agree, and when they may legitimately differ', weight: 2, level: 'senior' },
        { id: 'fencing', text: 'Guards checkpoints with a lease epoch', weight: 2, level: 'staff' },
      ],
    },
    failure: {
      brief: 'Walk through failures of workers, of the ledger, of the inputs and of the calculation itself.',
      prompts: ['A worker dies in the middle of a chunk: what is the state, and who continues?', 'The ledger is unavailable for the whole window: what do you have at the end of it?', 'The run finishes but the control totals do not match: what now?'],
      reference:
        '- **Worker dies mid-chunk:** the chunk\'s transaction rolls back; nothing of it exists. The lease expires, another worker claims the partition and resumes after the last committed checkpoint.\n- **Worker is slow, not dead:** its lease expires and another worker takes over. When the first one tries to commit, the lease-epoch condition fails and its transaction rolls back.\n- **Ledger unavailable:** calculation continues; postings queue in the outbox. At the end of the window the accruals are complete and unposted. The relay drains when the ledger returns; the run stays "calculated, not reconciled".\n- **Balance snapshot late or failing its checksum:** the run does not start. Accruing on wrong balances costs more than starting late.\n- **Missing rate for the date:** the account is marked as failed with a reason and counted; the run completes for the others and is not reconciled until the exception is resolved.\n- **Calculation error on one account** (bad terms, overflow): isolate it into an exception queue; do not fail the partition.\n- **Control totals do not match:** the run is not marked complete, downstream processes that depend on it wait, and per-partition totals narrow the search.\n- **A defect in the calculation is found after posting:** fix forward with a new calculation version and a correction run that creates new revisions and delta postings.\n- **Run exceeds the window:** alert before the deadline from the progress rate, and add workers mid-run.',
      rubric: [
        { id: 'resume', text: 'Explains rollback of the chunk, lease expiry and resumption from the checkpoint', weight: 3, level: 'must' },
        { id: 'zombie', text: 'Handles a worker that is slow rather than dead', weight: 2, level: 'senior' },
        { id: 'ledger-down', text: 'Decouples calculation from ledger availability through the outbox', weight: 2, level: 'senior' },
        { id: 'bad-input-stops', text: 'Refuses to run on missing or unverified inputs, and isolates per-account errors', weight: 2, level: 'senior' },
        { id: 'totals-gate', text: 'Uses control totals to block completion and to locate the difference', weight: 2, level: 'must' },
        { id: 'fix-forward', text: 'Corrects posted errors with new revisions and delta postings', weight: 2, level: 'senior' },
      ],
    },
    security: {
      brief: 'Consider who can change rates, start runs and make corrections, and how you would prove that nobody altered results.',
      prompts: ['Which actions are high risk?', 'How are rate changes controlled?', 'What protects the integrity of historical results?'],
      reference:
        '- **Reference data is the high-value target:** a rate changed by a fraction of a percent moves large sums without touching any account. Rate and product-term changes require a maker and a different checker, take effect only after approval, and are recorded with both identities. The bitemporal model keeps the previous knowledge intact.\n- **Run control and recalculation** are privileged operations with reasons, scopes and limits; a mass recalculation needs approval and a dry run that reports the total adjustment before anything is posted.\n- **Calculation code** changes go through review, a regression run against recorded production inputs, and sign-off by the product owner; released versions are immutable and identified by a digest.\n- **Accrual records** are append-only for the application role. Corrections are revisions, not updates.\n- **Segregation:** the engine posts only accrual and adjustment entry types to the accounts it owns; it cannot post arbitrary entries.\n- **Data protection:** balances and rates per customer are confidential; explanation endpoints are authorised per customer or per staff role, and staff access is logged.\n- **Evidence:** run manifests with input checksums, calculation version and control totals are stored in write-once storage.',
      rubric: [
        { id: 'rate-control', text: 'Puts rate and term changes under maker-checker control with a full history', weight: 3, level: 'must' },
        { id: 'privileged-runs', text: 'Restricts and audits run control and mass recalculation, with a dry run', weight: 2, level: 'senior' },
        { id: 'code-governance', text: 'Governs calculation releases with regression evidence and immutable versions', weight: 2, level: 'senior' },
        { id: 'append-only', text: 'Makes accrual records append-only for the application', weight: 2, level: 'must' },
        { id: 'manifests', text: 'Stores run manifests as tamper-resistant evidence', weight: 1, level: 'staff' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on, for the batch, for correctness and for the on-demand path.',
      prompts: ['How do you know during the run that it will miss the window?', 'Which totals do you reconcile, between what and what?', 'Which signals reveal a calculation problem rather than an infrastructure problem?'],
      reference:
        '**Progress:** partitions done, accounts per second, projected finish time against the deadline (alert on the projection, not on the miss), lease expiries and partition retries, exception count by reason.\n\n**Control totals**, per run and per partition:\n\n- **Count:** eligible accounts in the snapshot = accrued + skipped (by reason) + failed (by reason).\n- **Amount:** sum of amounts to post according to the engine = sum accepted by the ledger for this run\'s keys = movement on the interest income, expense and accrued-interest control accounts for the date.\n- **Remainders:** total carried remainder stays below one minor unit per account.\n\n**Calculation sanity:** distribution of daily amounts compared with the previous day by product (a step change with no rate change is suspicious); number of accounts whose amount changed with unchanged inputs (should be zero); a daily replay of a sample through an independent implementation or the previous version.\n\n**Posting pipeline:** outbox age, ledger batch latency and rejections, duplicate-key acknowledgements (expected after retries, alarming in bulk).\n\n**Corrections:** number and total value of adjustments per day, by cause.\n\n**On demand:** latency, error rate, and requests answered with partial data.',
      rubric: [
        { id: 'projection', text: 'Alerts on the projected finish time while the run is in progress', weight: 2, level: 'senior' },
        { id: 'count-total', text: 'Reconciles the account count including skipped and failed accounts', weight: 3, level: 'must' },
        { id: 'amount-total', text: 'Reconciles amounts between engine, ledger acknowledgements and control accounts', weight: 3, level: 'must' },
        { id: 'sanity', text: 'Monitors day-over-day distributions to catch calculation defects', weight: 2, level: 'staff' },
        { id: 'adjustments', text: 'Tracks volume and value of corrections by cause', weight: 1, level: 'senior' },
      ],
    },
    cost: {
      brief: 'Discuss cost: compute for a short daily burst, long-term storage, and the cost of the reproducibility machinery. Say what you would simplify for a small portfolio.',
      prompts: ['How do you pay for a workload that runs 90 minutes a day?', 'What does storing every input with every accrual cost, and why pay it?', 'What would a small lender do instead?'],
      reference:
        'Compute is needed for a short burst, so batch workers should be elastic: started for the run and released afterwards. Interruptible capacity is acceptable because partitions are small and restartable, as long as the deadline has reserved capacity behind it.\n\nStorage is the lasting cost: billions of rows per year, each carrying its inputs. That redundancy is deliberate. It is what turns an audit question into a lookup instead of a forensic project, and it is cheap compared with one unexplained figure in front of a regulator. Old date partitions move to cheaper storage and stay queryable.\n\nPosting one ledger entry per account per day is the most expensive design for the ledger. Where accounting policy allows, the engine can act as the sub-ledger for accrued interest and post summaries, at the price of making the engine\'s store a system of record with matching durability and controls.\n\nA lender with a hundred thousand accounts can run one process over one database as a set-based job in a few minutes. What it should still keep: decimal arithmetic with a written rounding policy, effective-dated rates that are never overwritten, a unique key per account and day, and a control total. Those cost little and are painful to add later.',
      rubric: [
        { id: 'elastic', text: 'Uses elastic or interruptible capacity for the burst, with the deadline protected', weight: 2, level: 'senior' },
        { id: 'storage-justified', text: 'Justifies storing inputs with results by the cost of unexplained figures', weight: 2, level: 'senior' },
        { id: 'small-scale', text: 'Describes a small-scale design and the practices it must keep', weight: 2, level: 'must' },
        { id: 'ledger-volume', text: 'Recognises per-account daily postings as a cost for the ledger and names the summary alternative', weight: 2, level: 'staff' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Accounts', value: '12,000,000, one accrual per account per calendar day' },
      { label: 'Batch window after cut-off', value: '90 minutes' },
      { label: 'Sustained throughput of one worker', value: '400 accounts/second' },
      { label: 'Size of one accrual record', value: '250 bytes including recorded inputs, before indexes' },
      { label: 'Sample account', value: 'principal 250,000.00; annual rate 4.35%; actual/365 fixed' },
    ],
    steps: [
      {
        id: 'required-rate',
        prompt: 'What throughput is needed to process all accounts in exactly the full window?',
        unit: 'accounts/second',
        expected: 2222,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '90 minutes = 5,400 seconds. 12,000,000 / 5,400 ≈ **2,222 accounts/second**. This leaves no room for any failure.',
      },
      {
        id: 'workers',
        prompt: 'How many workers are needed to finish in half the window, so that a complete rerun would still fit?',
        unit: 'workers',
        expected: 12,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: 'Half the window = 2,700 seconds. 12,000,000 / 2,700 ≈ 4,444 accounts/second. 4,444 / 400 = 11.1, rounded up to **12 workers**, assuming the database and the ledger can absorb that rate.',
      },
      {
        id: 'storage-year',
        prompt: 'How much storage do one year of accrual records need, before indexes and replicas?',
        unit: 'TB',
        expected: 1.1,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '12,000,000 × 365 = 4,380,000,000 records per year. × 250 bytes = 1,095,000,000,000 bytes = 1,095 GB ≈ **1.1 TB**. Billions of rows per year means partitioning by accrual date from the first day.',
      },
      {
        id: 'daily-interest',
        prompt: 'What is one day of interest on the sample account, rounded to two decimal places?',
        unit: 'currency units',
        expected: 29.79,
        fullWithinPct: 0.5,
        partialWithinFactor: 1.05,
        worked: '250,000.00 × 0.0435 = 10,875.00 per year. / 365 = 29.794520… ≈ **29.79**. Under actual/360 the same day would give 10,875 / 360 = 30.2083…, about 1.4% more, which is why the convention is part of the product terms.',
      },
      {
        id: 'rounding-drift',
        prompt: 'If every daily amount is rounded to whole minor units independently, what is the largest possible difference from the exact accrued interest for one account after 365 days?',
        unit: 'minor units',
        expected: 182.5,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: 'Each rounding can be wrong by at most 0.5 minor unit. 365 × 0.5 = **182.5 minor units** (1.825 currency units) in the worst case. The sample account loses 0.4520… minor units every day (29.7945 rounded to 29.79), about 165 minor units per year. Carrying the remainder keeps the difference below one minor unit at all times.',
      },
    ],
  },

  variants: [
    {
      id: 'partitioned-workers-outbox',
      title: 'Partitioned batch with database leases, per-account postings through an outbox',
      graph: {
        nodes: [
          { id: 'callers', kind: 'client', label: 'Channels and operators', pos: [0, 120] },
          { id: 'api', kind: 'service', label: 'Accrual API (on demand, explain, run control)', instances: 3, pos: [220, 120] },
          { id: 'coord', kind: 'service', label: 'Batch coordinator', instances: 2, pos: [220, 240] },
          { id: 'refdata', kind: 'service', label: 'Reference data service (rates, terms, calendars)', instances: 2, pos: [440, 0] },
          { id: 'refdb', kind: 'sql-db', label: 'Reference DB (bitemporal)', pos: [660, 0] },
          { id: 'workers', kind: 'worker', label: 'Accrual workers', instances: 12, pos: [440, 240] },
          { id: 'db', kind: 'sql-db', label: 'Accrual DB (runs, partitions, accruals, outbox)', pos: [660, 240] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [880, 240] },
          { id: 'snapshots', kind: 'object-storage', label: 'End-of-day balance snapshots, run manifests', pos: [660, 120] },
          { id: 'relay', kind: 'worker', label: 'Posting relay', instances: 2, pos: [440, 360] },
          { id: 'ledger', kind: 'service', label: 'Ledger service', pos: [660, 360] },
          { id: 'events', kind: 'kafka', label: 'Ledger transactions and rate changes in, accrual events out', instances: 3, pos: [880, 360] },
          { id: 'recon', kind: 'worker', label: 'Control-total reconciliation', pos: [660, 480] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 480] },
        ],
        edges: [
          { id: 'e1', from: 'callers', to: 'api', kind: 'sync' },
          { id: 'e2', from: 'api', to: 'db', kind: 'sync', label: 'stored accruals' },
          { id: 'e3', from: 'api', to: 'refdata', kind: 'sync', label: 'rates as known at T' },
          { id: 'e4', from: 'api', to: 'coord', kind: 'sync', label: 'start run or recalculation' },
          { id: 'e5', from: 'coord', to: 'db', kind: 'sync', label: 'create run and partitions' },
          { id: 'e6', from: 'workers', to: 'db', kind: 'sync', label: 'lease; accruals + outbox + checkpoint in one transaction' },
          { id: 'e7', from: 'workers', to: 'snapshots', kind: 'sync', label: 'read pinned balances' },
          { id: 'e8', from: 'workers', to: 'refdata', kind: 'sync', label: 'bulk load at pinned knowledge time' },
          { id: 'e9', from: 'refdata', to: 'refdb', kind: 'sync' },
          { id: 'e10', from: 'db', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e11', from: 'relay', to: 'db', kind: 'sync', label: 'read outbox' },
          { id: 'e12', from: 'relay', to: 'ledger', kind: 'sync', label: 'batch of keyed entries' },
          { id: 'e13', from: 'ledger', to: 'events', kind: 'async-publish', label: 'transactions, including backdated' },
          { id: 'e14', from: 'events', to: 'coord', kind: 'consume', label: 'triggers recalculation' },
          { id: 'e15', from: 'recon', to: 'db', kind: 'sync' },
          { id: 'e16', from: 'recon', to: 'ledger', kind: 'sync', label: 'totals by run' },
          { id: 'e17', from: 'mon', to: 'workers', kind: 'observes' },
          { id: 'e18', from: 'mon', to: 'relay', kind: 'observes' },
          { id: 'e19', from: 'mon', to: 'coord', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Portfolios from hundreds of thousands to tens of millions of accounts, a ledger that keeps accrued interest per account, and a team that wants one calculation library shared by batch and on-demand paths. Checkpoints, results and posting intent share one database transaction, which keeps the failure analysis simple.',
      tradeoffs:
        'The engine database absorbs the whole write burst and bounds throughput. The ledger receives one entry per account per day, which is heavy for it. Leases and epochs must be implemented carefully. Row-at-a-time processing is slower per account than a set-based or columnar job.',
    },
    {
      id: 'snapshot-distributed-job',
      title: 'Distributed data-processing job over immutable snapshots',
      graph: {
        nodes: [
          { id: 'callers', kind: 'client', label: 'Channels and operators', pos: [0, 120] },
          { id: 'api', kind: 'service', label: 'Accrual API (on demand, explain)', instances: 3, pos: [220, 120] },
          { id: 'sched', kind: 'service', label: 'Run scheduler', instances: 2, pos: [220, 240] },
          { id: 'lake', kind: 'object-storage', label: 'Immutable inputs (balances, rates as of T) and job outputs', pos: [440, 240] },
          { id: 'job', kind: 'worker', label: 'Distributed compute job using the calculation library', instances: 40, pos: [660, 240] },
          { id: 'loader', kind: 'worker', label: 'Result loader and posting relay', instances: 4, pos: [660, 120] },
          { id: 'db', kind: 'sql-db', label: 'Accrual DB (accruals, outbox)', pos: [440, 120] },
          { id: 'standby', kind: 'replica', label: 'Standby', pos: [440, 0] },
          { id: 'ledger', kind: 'service', label: 'Ledger service', pos: [880, 120] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 360] },
        ],
        edges: [
          { id: 'e1', from: 'callers', to: 'api', kind: 'sync' },
          { id: 'e2', from: 'api', to: 'db', kind: 'sync' },
          { id: 'e3', from: 'api', to: 'sched', kind: 'sync' },
          { id: 'e4', from: 'sched', to: 'lake', kind: 'sync', label: 'write run manifest' },
          { id: 'e5', from: 'sched', to: 'job', kind: 'sync', label: 'submit job' },
          { id: 'e6', from: 'job', to: 'lake', kind: 'sync', label: 'read inputs, write result files' },
          { id: 'e7', from: 'loader', to: 'lake', kind: 'sync', label: 'read result files' },
          { id: 'e8', from: 'loader', to: 'db', kind: 'sync', label: 'idempotent load by (account, date, revision)' },
          { id: 'e9', from: 'db', to: 'standby', kind: 'replication' },
          { id: 'e10', from: 'loader', to: 'ledger', kind: 'sync', label: 'keyed postings' },
          { id: 'e11', from: 'mon', to: 'job', kind: 'observes' },
          { id: 'e12', from: 'mon', to: 'loader', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Very large portfolios, or an organisation that already exports balances and reference data to a data platform. The inputs of every run exist as immutable files, which makes reproduction straightforward: run the same job version over the same files.',
      tradeoffs:
        'A second technology stack, and a delay for exporting inputs before the run can start. The job output is files, not postings, so an idempotent loader and poster is still required and is where exactly-once is decided. The on-demand path runs elsewhere and must be kept on the same calculation library and versions. Small corrections for a handful of accounts are awkward as cluster jobs and usually need the service path as well.',
    },
    {
      id: 'sub-ledger-summary-postings',
      title: 'Engine as sub-ledger: per-account records, summary postings to the ledger',
      graph: {
        nodes: [
          { id: 'callers', kind: 'client', label: 'Channels and operators', pos: [0, 120] },
          { id: 'api', kind: 'service', label: 'Accrual API (per-account accrued interest, explain)', instances: 3, pos: [220, 120] },
          { id: 'workers', kind: 'worker', label: 'Accrual workers', instances: 12, pos: [220, 240] },
          { id: 'db', kind: 'sql-db', label: 'Accrual sub-ledger DB (per-account accruals, system of record)', pos: [440, 120] },
          { id: 'standby', kind: 'replica', label: 'Synchronous standby', pos: [660, 0] },
          { id: 'summary', kind: 'worker', label: 'Summary poster (per product and day) and capitalization poster', instances: 2, pos: [440, 240] },
          { id: 'ledger', kind: 'service', label: 'Ledger service', pos: [660, 240] },
          { id: 'events', kind: 'kafka', label: 'Ledger transactions (balance changes)', instances: 3, pos: [660, 120] },
          { id: 'recon', kind: 'worker', label: 'Sub-ledger to ledger reconciliation', pos: [440, 360] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 360] },
        ],
        edges: [
          { id: 'e1', from: 'callers', to: 'api', kind: 'sync' },
          { id: 'e2', from: 'api', to: 'db', kind: 'sync' },
          { id: 'e3', from: 'workers', to: 'db', kind: 'sync', label: 'accrual records, checkpoints' },
          { id: 'e4', from: 'db', to: 'standby', kind: 'replication', label: 'synchronous' },
          { id: 'e5', from: 'summary', to: 'db', kind: 'sync', label: 'totals of completed runs' },
          { id: 'e6', from: 'summary', to: 'ledger', kind: 'sync', label: 'one entry per product, day and revision' },
          { id: 'e7', from: 'ledger', to: 'events', kind: 'async-publish' },
          { id: 'e8', from: 'events', to: 'workers', kind: 'consume', label: 'maintain value-dated balances' },
          { id: 'e9', from: 'recon', to: 'db', kind: 'sync' },
          { id: 'e10', from: 'recon', to: 'ledger', kind: 'sync' },
          { id: 'e11', from: 'mon', to: 'workers', kind: 'observes' },
          { id: 'e12', from: 'mon', to: 'summary', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The ledger cannot or should not absorb millions of lines per day, and accounting policy needs accrued interest in the general ledger only per product, with the per-account detail kept in a sub-ledger. Per-account entries reach the ledger only at capitalization.',
      tradeoffs:
        'The engine database becomes the system of record for accrued interest per account, with the durability, immutability and audit requirements that implies. A summary can be posted only after every partition of the run has completed, and a correction changes a summary through a further revision. Reconciliation between sub-ledger and ledger becomes the central control. Customers\' accrued interest is not visible in the ledger between capitalizations.',
    },
  ],

  checks: [
    {
      id: 'result-store',
      title: 'A durable database stores accrual results and batch state',
      check: { t: 'count', sel: { kind: ['sql-db', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale: 'Results must be queryable per account and day for years, unique per account and day, and the batch needs durable checkpoints. Files alone do not give uniqueness or lookups for explanations.',
    },
    {
      id: 'batch-workers',
      title: 'The batch runs in workers, off the request path',
      check: { t: 'count', sel: { kind: 'worker' }, min: 1 },
      severity: 'required',
      rationale: 'Millions of calculations inside a fixed window are a batch workload. It needs its own executors, whatever framework runs them.',
    },
    {
      id: 'workers-persist',
      title: 'Workers are connected to durable storage',
      check: { t: 'edge', from: { kind: 'worker' }, to: { kind: ['sql-db', 'nosql-db', 'object-storage'] } },
      severity: 'required',
      rationale: 'A worker must persist results and progress, or a restart starts from nothing and cannot tell what was already done.',
    },
    {
      id: 'ledger-connected',
      title: 'The batch output can reach the ledger service',
      check: { t: 'path', from: { kind: 'worker' }, to: { kind: ['service', 'external'] } },
      severity: 'required',
      rationale: 'Accrued interest must be posted to the ledger, through its API. The diagram should show the route from calculation to posting.',
    },
    {
      id: 'no-client-store',
      title: 'Callers do not read or write the engine database directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'nosql-db', 'replica'] } },
      severity: 'anti-pattern',
      rationale: 'On-demand figures must come from the same calculation and version resolution as the batch. A channel that queries tables and computes for itself produces a second, diverging definition of interest.',
    },
    {
      id: 'workers-parallel',
      title: 'More than one worker processes the batch',
      check: { t: 'redundant', sel: { kind: 'worker' } },
      severity: 'recommended',
      rationale: 'Accounts are independent, so the window is met by parallelism, and the loss of one worker must not stop the run.',
    },
    {
      id: 'store-redundant',
      title: 'The result store is replicated',
      check: { t: 'redundant', sel: { kind: ['sql-db', 'nosql-db'] } },
      severity: 'recommended',
      rationale: 'Accrual records are the evidence for every posted figure. Losing them makes past figures unexplainable even if the ledger is intact.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'A batch with a deadline needs a projected finish time and control totals that someone is alerted about.',
    },
  ],

  injections: [
    {
      id: 'calc-version-rollout',
      kind: 'incompatible-migration',
      narrative:
        'A new release of the calculation library changes two things: it rounds the daily amount to two decimals instead of carrying ten decimals plus a remainder, and it computes `principal × (rate / 365)` instead of `principal × rate / 365`. It is rolled out to the batch workers by a rolling deployment while tonight\'s run is in progress, so half of the partitions are computed by the old version and half by the new one. The on-demand API is still on the old version. The next morning a backdated correction recomputes last month for one product with the new version and proposes adjustments on 900,000 accounts whose inputs did not change.',
      ask: 'Name each thing that went wrong. How should a change to the calculation be released and take effect? How do you repair last night\'s run and stop the mass adjustment?',
      reference:
        '**What went wrong**\n\n1. A run mixed two calculation versions. The version is an input of the run and must be **pinned in the run record** at the start; a worker that does not have the pinned version must not process the run.\n2. Batch and on-demand disagreed, because they did not resolve the version the same way.\n3. Recomputing history with a new version turned a code change into a retroactive change of every past figure.\n4. The change itself was a change of the rounding policy and of the order of operations, both of which alter results. It was treated as a refactoring.\n\n**How to release a calculation change**\n\n- Versions are **effective-dated**: version 42 applies to accrual dates from a cut-over date. Recomputing an earlier date uses the version in force for that date. Old versions stay loadable side by side.\n- If a change is meant to correct past figures (a real defect), that is a separate, approved correction run with a dry-run total, not a side effect.\n- Before release: replay recorded production inputs through the new version and compare with the stored results. Every difference must be explained and expected. Then a shadow run in production without posting.\n- Deployment only activates code; the cut-over date activates behaviour, for batch and on-demand together.\n\n**Repair**\n\n- Every accrual record carries `calc_version`, so the affected partitions of last night are a query. Recompute them with the pinned version as new revisions and post the deltas.\n- Cancel the proposed mass adjustment: with version resolution by accrual date, last month\'s inputs hash to the same values and no revisions arise.',
      rubric: [
        { id: 'pin-version', text: 'Pins the calculation version per run and prevents workers on another version from taking part', weight: 3, level: 'must' },
        { id: 'effective-dated-code', text: 'Makes calculation versions effective-dated, so history is recomputed with the version that applied', weight: 3, level: 'senior' },
        { id: 'policy-change', text: 'Recognises rounding and operation order as policy changes that alter results', weight: 2, level: 'must' },
        { id: 'replay-test', text: 'Requires a replay of production inputs with zero unexplained differences before release', weight: 2, level: 'senior' },
        { id: 'repair-by-revision', text: 'Repairs the mixed run with new revisions and delta postings, located through the stored version', weight: 2, level: 'senior' },
        { id: 'same-resolution', text: 'Keeps batch and on-demand on one version-resolution rule', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Delete last night\'s accrual records and rerun the day', why: 'The ledger already holds postings under those keys. A rerun with the same keys is ignored where amounts now differ, and with new keys it posts twice. The record of what was posted would also be gone.' },
        { text: 'Recompute all history with the new version so that everything is consistent', why: 'It changes figures that customers and auditors have already been given, without any input having changed, and produces a mass adjustment that nobody decided on.' },
        { text: 'Update the amounts of the affected records in place to the correct values', why: 'The records would no longer match what was posted, and the evidence of the incident would be destroyed. Corrections are revisions with their own postings.' },
      ],
    },
    {
      id: 'posted-before-checkpoint',
      kind: 'processed-not-committed',
      narrative:
        'In an early version of the engine, a worker computes a chunk of 1,000 accounts, sends the postings to the ledger, and only then commits its accrual records and checkpoint. Tonight a worker is killed by the container platform after the ledger accepted the postings and before the commit. The partition lease expires and a second worker starts the same chunk again. Then it turns out that the first worker was only frozen: it resumes and tries to finish its commit.',
      ask: 'Is anything posted twice or missed? State precisely what your answer depends on. Then reorder the steps so that the reasoning becomes simpler, and deal with the worker that came back.',
      reference:
        '**As built:** the second worker recomputes the chunk and posts again. Nothing is posted twice **if and only if** it produces the same idempotency keys with the same amounts: the key is account, date and revision, with no run or attempt in it, and the recomputation is deterministic because the run\'s inputs are pinned. Then the ledger recognises every entry and returns the originals. If an input could have changed between the two attempts, the second attempt would send a different amount under the same key; the ledger must reject that as a key reused with different content, which at least makes the problem loud.\n\n**Simpler order:** commit first, post afterwards.\n\n1. One local transaction: accrual records, outbox rows for the postings, checkpoint.\n2. The relay sends outbox rows to the ledger and retries until each is acknowledged.\n\nNow "what was computed" is always a durable fact before anything leaves the engine, the posting is derived from stored records rather than from a recomputation, and a crash at any point leaves either nothing or a committed chunk with pending postings.\n\n**The worker that came back:** every lease has an epoch that increases when the partition is reassigned. The checkpoint update is conditional on the epoch the worker holds. The returning worker\'s commit matches no row and its transaction rolls back, taking its accrual records with it. The unique key on (account, date, revision) is a second guard.\n\n**Missed accruals** are the opposite risk: a design that checkpoints *before* doing the work never double-posts and silently skips accounts after a crash. The control count is what catches that.',
      rubric: [
        { id: 'depends-on', text: 'States that safety depends on stable keys and deterministic recomputation from pinned inputs', weight: 3, level: 'must' },
        { id: 'commit-then-post', text: 'Reorders to commit results, outbox and checkpoint together, then post from the outbox', weight: 3, level: 'senior' },
        { id: 'fencing', text: 'Stops the returning worker with a lease epoch checked in the commit', weight: 3, level: 'senior' },
        { id: 'key-mismatch', text: 'Expects the ledger to reject a reused key with a different amount', weight: 1, level: 'staff' },
        { id: 'at-most-once-risk', text: 'Notes that checkpointing before the work loses accruals and that the control count detects it', weight: 2, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Include the run id or attempt number in the posting key to tell attempts apart', why: 'That is exactly what makes a retry a new posting. The key must be identical across attempts.' },
        { text: 'Rely on the lease timeout to guarantee that only one worker handles a partition', why: 'A paused process does not know its lease expired. Timeouts give likely exclusion; only a check at commit time gives safety.' },
        { text: 'Write the checkpoint first so a chunk is never processed twice', why: 'A crash after the checkpoint and before the work leaves a thousand accounts with no accrual for the day, and nothing retries them.' },
      ],
    },
    {
      id: 'double-run-and-redelivery',
      kind: 'duplicate-financial-events',
      narrative:
        'The scheduler starts the run for 14 March. Forty minutes later an operator, believing it has hung, starts the run for 14 March again by hand; both are now active. During the same night the posting relay times out on a ledger batch and resends it, and the stream of ledger transactions redelivers a backdated payment event, so the recalculation for that account is requested twice.',
      ask: 'For each of the three duplications, say what stops it from becoming a duplicate posting. Which control would reveal a duplicate that got through anyway?',
      reference:
        '**Two runs for one date.** A run is unique on (business date, scope). The second start request finds the existing run and returns it; it does not create a second set of partitions. If two runs existed anyway, their workers would compute the same account-days with the same revision: the accrual insert of the later one hits the unique key (account, date, revision), and its postings would carry identical keys. The run-level rule saves the wasted work; the record-level key guarantees correctness.\n\n**Relay resends a batch.** Each entry in the batch has its own key. The ledger returns the already-posted entries for those it has seen and posts only the rest. A batch-level key would be weaker: a resend with different batch boundaries would not be recognised.\n\n**Recalculation requested twice.** The trigger is recorded under the source event id, so the second is dropped. If it is processed anyway, the recalculation resolves inputs, finds that their hash equals that of the latest revision, creates no new revision and posts nothing. Recalculation is idempotent by construction, not only deduplicated.\n\n**The control that reveals a leak:** the amount total. The sum of amounts the engine intends to post for the date must equal the movement on the accrued-interest and income or expense control accounts in the ledger for that date. A doubled posting shows as a difference, and per-partition totals locate it.',
      rubric: [
        { id: 'run-unique', text: 'Makes the run unique per business date and scope', weight: 2, level: 'must' },
        { id: 'record-key', text: 'Relies on the per-account, per-day, per-revision key as the real guarantee', weight: 3, level: 'must' },
        { id: 'per-entry-keys', text: 'Keys each entry of a batch individually rather than the batch', weight: 2, level: 'senior' },
        { id: 'idempotent-recalc', text: 'Makes recalculation produce nothing when inputs are unchanged', weight: 3, level: 'senior' },
        { id: 'control-total', text: 'Names the amount control total against ledger control accounts as the detective control', weight: 2, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Use a distributed lock with a timeout so that only one run can be active', why: 'A run that outlasts the timeout loses the lock while still working, and a second run starts beside it. A uniqueness constraint has no timeout.' },
        { text: 'Ask the ledger to reject postings with the same account, date and amount', why: 'A legitimate adjustment can have the same amount as the original accrual. Only the key that names the revision tells them apart.' },
        { text: 'Turn on exactly-once delivery in the event stream and drop the other safeguards', why: 'It does not cover the manual second start or the call from the relay to the ledger, which is an ordinary request that can be repeated.' },
      ],
    },
    {
      id: 'portfolio-tenfold',
      kind: 'traffic-10x',
      narrative:
        'After the acquisition of another lender\'s book, the portfolio grows from 12 million to 120 million accounts. With the existing 12 workers the nightly run would take almost seven hours against a 90-minute window. Someone adds workers; throughput rises for a while and then flattens, the engine database shows saturated write latency, and the ledger starts rejecting batches with lock timeouts.',
      ask: 'Work out the numbers. Why does adding workers stop helping? Change the design to meet the window, and say which of your changes need agreement from accounting or from the ledger team.',
      reference:
        '**Numbers:** 12 workers × 400 = 4,800 accounts per second; 120,000,000 / 4,800 = 25,000 seconds, about 6.9 hours. Finishing in half the window needs 120,000,000 / 2,700 ≈ 44,444 accounts per second, about 112 workers.\n\n**Why workers stop helping:** the calculation scales; the two shared resources do not. The engine database must take 44,444 accrual rows per second plus outbox rows and index maintenance. The ledger must take as many entries, each crediting the same income account.\n\n**Engine side**\n\n- Bulk-load results per chunk and keep only the unique index on the write path; build secondary indexes after the run on that day\'s partition.\n- Shard the accrual store by account hash, aligned with batch partitions, so that workers write to several primaries.\n- Or move calculation to a job over snapshots that writes files, and load them in bulk.\n- Skip accounts with zero balance and zero remainder, counted as skipped.\n- Increase the number of partitions so that units of retry stay small.\n\n**Ledger side** (needs the ledger team): a batch endpoint; no balance-row lock for the unconstrained income and expense accounts; and a rate limit agreed with the relay.\n\n**Policy changes** (need accounting):\n\n- Let posting trail calculation beyond the window, with a defined later deadline.\n- Post compound entries, with many account lines and one summary line per chunk, or move to summary postings with the engine as sub-ledger.\n\n**Order of work:** accounts with an event the next day (capitalization, payoff, closure) are calculated and posted first, so that a late run harms nobody.',
      rubric: [
        { id: 'numbers', text: 'Computes the run time with current capacity and the workers needed', weight: 2, level: 'must' },
        { id: 'shared-limits', text: 'Explains the plateau by the engine database and the ledger, not the calculation', weight: 3, level: 'must' },
        { id: 'engine-writes', text: 'Raises engine write capacity (bulk loading, fewer indexes, sharding or file output)', weight: 2, level: 'senior' },
        { id: 'ledger-relief', text: 'Relieves the ledger with batching, lock-free unconstrained accounts or summary postings', weight: 3, level: 'senior' },
        { id: 'policy-owners', text: 'Identifies which changes are accounting or ledger decisions rather than engineering ones', weight: 2, level: 'staff' },
        { id: 'keep-controls', text: 'Keeps idempotency keys, checkpoints and control totals intact while scaling', weight: 2, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Keep adding workers until the window is met', why: 'Beyond the saturation point each worker adds contention on the database and the ledger, and throughput falls.' },
        { text: 'Process each partition in one large transaction to cut commit overhead', why: 'A failure near the end repeats the whole partition, long transactions hold locks and bloat the database, and the checkpoint granularity that made restarts cheap is gone.' },
        { text: 'Switch the calculation to floating point and drop the stored inputs to save time and space', why: 'Arithmetic is not the bottleneck, and the change gives up determinism and the ability to explain figures, which are the purpose of the engine.' },
        { text: 'Let the workers insert postings straight into the ledger\'s tables', why: 'It bypasses the ledger\'s validation, idempotency and balance invariants, and couples the engine to another system\'s schema.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'A loan repayment of 5,000.00 with value date 3 March is recorded on 20 March. The loan accrues at 4.35% actual/365 on the end-of-day balance, and days up to 19 March have been accrued and posted. Walk through what the engine does.',
      difficulty: 'advanced',
      keyPoints: [
        'The event identifies the account and the first affected date; the affected accrual dates are 3 to 19 March, 17 days',
        'Each of those days is recomputed with the lower principal as a new revision; the old revisions are kept as superseded',
        'The difference is 5,000 × 0.0435 / 365 ≈ 0.5959 per day, about 10.13 in total, posted as an adjustment that reduces accrued interest, with posting date 20 March and a reference to the corrected period',
        'The adjustment is keyed by account, date and new revision, so a redelivered event cannot post it twice',
        'If interest was capitalized or billed between 3 and 19 March, later days depend on it and the correction cascades; a closed accounting period receives the adjustment in the current period',
      ],
    },
    {
      prompt: 'A product uses a 30/360 convention. A colleague implements the daily batch as "amount = principal × rate / 360 for every calendar day". What is wrong, and how should the daily amount be derived?',
      difficulty: 'expert',
      keyPoints: [
        'Under 30/360 every month counts 30 days, so a year has 360 counted days but 365 or 366 calendar days; accruing 1/360 on each calendar day overcharges by five or six days a year',
        'Some calendar days count zero (the 31st in the European variant) and some count several (the last day of February carries the days up to 30)',
        'Derive the day\'s count as the difference of cumulative counts: days(start, D+1) − days(start, D), using the convention\'s date-adjustment rules',
        'For example, in a non-leap year the step from 28 February to 1 March counts 3 days, and the step from the 30th to the 31st counts 0',
        'The variant (US, European, ISDA) is part of the product terms and of the calculation version, because they differ on end-of-month rules',
      ],
    },
    {
      prompt: 'An auditor picks one accrual from three years ago and asks you to prove the figure. What do you show, and what must have been true of the system for three years for that to be possible?',
      difficulty: 'expert',
      keyPoints: [
        'The accrual record with the principal, rate, convention and day-count fraction it used, the calculation version and the run manifest',
        'The rate as known at the run\'s knowledge time from the bitemporal store, matching the recorded rate, with who approved it',
        'A rerun of the archived calculation version on the recorded inputs that returns the same unrounded amount, posted amount and remainder',
        'The ledger entry with the matching key, and any later revisions with their causes',
        'Preconditions: reference data never updated in place, records append-only, calculation artefacts and their dependencies retained and still runnable, and retention longer than the audit horizon',
      ],
    },
    {
      prompt: "Accrual moves from the nightly batch in the core banking system to this engine. How do you prove the new engine is right before it becomes the source of truth?",
      difficulty: 'advanced',
      keyPoints: [
        "Run both live through at least one month-end, ideally a capitalisation date, and replay historical periods covering a rate change, back-valued transactions, a 29 February and each day-count convention; during the parallel run only the old batch posts to the ledger",
        "Compare per account and per day to the smallest currency unit, with rounding rules documented; differences are explained one by one",
        "Opening accrued balances and carried rounding remainders are carried over at the cut-over date with a reference to the old figure; balance and rate history for the back-valuation horizon is loaded too, or older corrections go to a documented manual adjustment",
        "Switch by product so that a defect in one convention affects only that product, and keep the old batch runnable until the first statements are accepted",
      ],
    },
  ],
  references: [
    { title: 'Martin Fowler: Bitemporal History', url: 'https://martinfowler.com/articles/bitemporal-history.html', kind: 'article' },
    { title: 'Microservices.io: Transactional outbox pattern', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
    { title: 'Python documentation: decimal, decimal fixed-point and floating-point arithmetic', url: 'https://docs.python.org/3/library/decimal.html', kind: 'official' },
    { title: 'Java SE 21 API: java.math.BigDecimal', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html', kind: 'official' },
    { title: 'ISDA, 2006 ISDA Definitions', kind: 'spec', locator: 'Section 4.16, Day Count Fraction (Actual/365 Fixed, Actual/360, 30/360, 30E/360, Actual/Actual)' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 10, "Batch Processing": immutable inputs, deterministic jobs and fault tolerance by re-execution' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
