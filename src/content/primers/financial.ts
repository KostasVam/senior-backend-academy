import { definePrimers } from '@/content/define'

export default definePrimers('financial', [
  {
    subtopic: 'numeric-precision',
    summary:
      'Binary floating point (**IEEE 754**) cannot represent most decimal fractions exactly: `0.1` is a repeating fraction in base 2, so it is stored as an approximation and arithmetic accumulates tiny errors. For money, where totals must match to the cent and be reproducible, that is not acceptable.\n\nThe correct tools are exact decimal arithmetic (`BigDecimal` in Java, `Decimal` in Python) or integers in the minor unit, together with an explicit decision about scale, rounding mode and currency for every calculation.',
    keyPoints: [
      'In IEEE 754 `double`, `0.1 + 0.2 != 0.3` and `0.1 + 0.2` prints as `0.30000000000000004`. Equality comparison on floating-point values is unreliable, and errors depend on the order of operations, so results are not associative.',
      'Two sound representations: **integers in minor units** (cents) are fast and exact but need care for currencies with other exponents and for intermediate results; **decimal types** carry an unscaled value and a scale and are exact for decimal fractions.',
      '`BigDecimal` has precision (digits) and scale (digits after the point). Construct it from a string or `BigDecimal.valueOf`, not `new BigDecimal(0.1)`, which captures the binary error. Python: `Decimal(\'0.1\')`, not `Decimal(0.1)`.',
      '`BigDecimal.equals` compares scale as well as value, so `2.0` and `2.00` are not equal; use `compareTo` for numeric comparison (its natural ordering is inconsistent with `equals`, which matters for `TreeMap` and `TreeSet`), and normalise scale before using values as hash keys. `divide` without a `MathContext` or scale and rounding mode throws on a non-terminating result.',
      'Rounding modes differ materially: `HALF_UP` rounds ties away from zero, `HALF_EVEN` (banker\'s rounding) rounds ties to the nearest even digit and avoids statistical bias over many operations, and `DOWN` truncates. The mode is a business or regulatory rule, so choose it deliberately and apply it at defined points.',
      'Allocate, do not just round. Splitting 100.00 three ways by rounding each share gives 99.99, and splitting it six ways gives 100.02; distribute the remainder cents explicitly so the parts sum to the whole.',
      'Currencies have different minor units (JPY has none, KWD has three). Store the amount with its currency, never as a bare number, and refuse to add across currencies.',
      'Currency conversion uses a rate with its own precision, source and timestamp. Record the rate used, convert at a defined step, and round once at the end rather than at every intermediate step unless the rule says otherwise.',
    ],
    pitfalls: [
      'Using `double` or `float` for amounts because the sums look right in a test, then finding that totals drift by a cent in aggregate or after many operations.',
      'Constructing `BigDecimal` from a `double`, which imports the binary error into the exact type.',
      'Comparing `BigDecimal` values with `equals` and getting false for numerically equal values with different scales, or using them as hash keys.',
      'Rounding each line item and the total independently, so the invoice lines do not add up to the total shown.',
      'Storing amounts as a number column with no currency, then discovering mixed currencies or a non-two-decimal currency in the data.',
    ],
    interviewAngle:
      'Interviewers ask why not double for money, then give a calculation to implement: split a bill, apply a percentage fee, convert a currency. A strong answer explains the representation problem, picks a type, names the rounding mode and where it applies, and reconciles the parts to the whole. Senior answers cover storage (precision and scale in the database, minor units in APIs), currency exponents, and keeping the rate and rounding rule so a figure can be reproduced later.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Java 21 and Python documentation and confirmed by running Java and Python. ISO 4217 minor units came from Java Currency data, not the ISO list. Interview angle and pitfalls were read for balance, not verified.', fingerprint: '4aeb73450a07724b' },
  },
  {
    subtopic: 'interest-accrual',
    summary:
      '**Interest** is a charge for the use of money over time; **accrual** is recognising it as it is earned or owed, usually daily, even though it is paid or capitalised later. Calculations are simple in form (principal times rate times time) and difficult in the details: what counts as a day, which rate applied on which day, and when rounding happens.\n\nIn financial systems the stronger requirement is reproducibility. Given the same inputs, a calculation must produce the same answer today and in five years, and a correction must be traceable.',
    keyPoints: [
      '**Simple interest** is `principal * rate * time`; **compound interest** adds earned interest to the base each period, so growth is `principal * (1 + r/n)^(n*t)`. The nominal annual rate and the effective annual rate differ when compounding is more frequent than annual.',
      '**Day-count conventions** define the fraction of a year between two dates: `ACT/365` counts actual days over 365, `ACT/360` over 360 (which yields slightly more interest for the same rate), `30/360` counts twelve 30-day months, with end-of-month rules that differ between variants (ISDA 2006 Definitions, section 4.16). The convention is part of the contract, and products differ.',
      'Daily accrual computes each day\'s interest from that day\'s balance and rate and accumulates it, then posts it (capitalises or pays) at period end. Keep the unrounded accrued amount at higher precision and round only when posting, as the product rules specify.',
      'Rate changes, balance changes and leap years each split the calculation into segments. Compute per segment with the rate and balance in force on those days, rather than applying the latest rate to the whole period.',
      'A reproducible calculation depends only on explicit, stored inputs: balances by date, rate history with effective dates, the convention, the rounding rule and the version of the algorithm. Never read the current rate or the current time inside the calculation.',
      'Backdated events (a late payment, a corrected rate) require recalculation of the affected period. Do it by computing the correct result and posting the difference as a new adjustment entry, not by editing history.',
      'Time zones and business calendars matter: the cut-off for a day, weekends and holidays in which interest accrues but does not post. Use dates (not timestamps) for accrual days and define the cut-off explicitly.',
      'Test with known examples: leap-year boundaries, month-end, a rate change mid-period, zero and negative balances, and compare the result against an independent calculation or published figures.',
    ],
    pitfalls: [
      'Using one day-count convention everywhere, or the wrong one for the product, producing a small systematic difference that becomes a customer dispute or regulatory finding at scale.',
      'Rounding the daily accrual each day instead of at the posting step, so the total differs from what the contract specifies.',
      'Recomputing history with today\'s rate table, so a statement regenerated later no longer matches the one issued.',
      'Fixing a past error by updating the stored figures in place, which destroys the audit trail and breaks every report that was already issued.',
      'Ignoring leap years or treating all years as 365 days where the convention says actual days in the year.',
    ],
    interviewAngle:
      'Interviewers ask you to design a daily interest job, then change something: a rate changes mid-month, a payment is backdated, the job fails halfway, or an auditor asks for last March\'s figure. A strong answer states the convention, accrues from stored inputs, rounds at defined points, and makes the job idempotent and rerunnable. Staff-level answers describe corrections as new entries, versioned rate and rule data, and how you prove a calculation matches an independent one.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'Day-count definitions read in ISDA section 4.16 and the arithmetic run. Accrual, rounding and correction practice is guidance, not verified against a regulation or product contract. Interview angle and pitfalls were read for balance.', fingerprint: 'bc61db09402b98bb' },
  },
  {
    subtopic: 'ledger-integrity',
    summary:
      'A **ledger** is an append-only record of financial movements, and the structure that makes it trustworthy is **double-entry**: every transaction posts equal debits and credits, so value is never created or lost, only moved between accounts. Balances are derived from entries, and mistakes are corrected by new entries, never by edits.\n\nIntegrity in practice means holding those invariants under retries, concurrency, partial failure and migration, and being able to prove the books agree with the outside world through reconciliation.',
    keyPoints: [
      '**Double-entry**: each transaction has at least two entries, and the sum of debits equals the sum of credits, per currency. This invariant should be enforced in the posting code and checked, with constraints or an assertion, in the same database transaction that writes the entries.',
      'The ledger is **append-only and immutable**. A posted entry is never updated or deleted; a mistake is reversed by a compensating entry that references the original. History, and therefore the audit trail, stays intact.',
      'A balance is a derived view of entries. Storing a running balance is a performance optimisation that must be updated in the same transaction, protected against concurrent updates (row lock or optimistic version), and verifiable by recomputing from entries.',
      '**Idempotent financial operations**: a client supplies an idempotency key with each request, and a unique constraint on the key makes a retried request return the original result instead of posting twice. Store the key and the outcome atomically with the postings.',
      'Atomicity: all entries of one transaction commit together or not at all. Moving money between two systems cannot use one database transaction; use a pending state with confirm or release, an outbox, and reconciliation, not a hope that both calls succeed.',
      '**Reconciliation** compares your records with an external source (bank statement, processor report) and classifies the differences: timing, missing, duplicate, or amount mismatch. It is a standing control that detects defects no code review caught, and breaks are investigated, not auto-corrected silently.',
      '**Audit trail**: who, what, when and why for each entry, including the originating request and actor, with entries and their metadata immutable and retained as regulation requires.',
      '**Financial data migrations** are verified, not trusted: migrate with entry-level parity, compare totals and per-account balances before and after, run the old and new in parallel where feasible, and keep the ability to roll back until reconciliation is clean.',
    ],
    pitfalls: [
      'Updating a balance column directly with no entries behind it, so there is no way to explain or recompute the number.',
      'Correcting an error by editing or deleting the original entry, which removes the evidence and breaks any report or reconciliation that already used it.',
      'A retry that is not idempotent, so a timeout followed by a client retry posts the payment twice.',
      'Doing check-then-debit without locking or a conditional update, so concurrent requests overdraw an account.',
      'Treating a successful response from a payment provider as final, and having no reconciliation to catch the cases where your state and theirs disagree.',
    ],
    interviewAngle:
      'Interviewers ask you to design a wallet or transfer service and then break it: a duplicated request, a crash between two writes, two concurrent withdrawals, a bank file that disagrees with your records. A strong answer uses double-entry with immutable entries, an idempotency key backed by a unique constraint, a single atomic posting transaction, and reconciliation as a control. Staff-level answers cover migrations with verification, audit requirements, and how to prove the system correct to someone outside engineering.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims'], limitations: 'Only the zero-sum rule of a transaction was read against a source (Fowler). Idempotency, reconciliation, audit and migration points are established design guidance, read for balance, not verified.', fingerprint: '2e9e79e2e780baa2' },
  },
])
