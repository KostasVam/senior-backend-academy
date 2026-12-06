import { defineQuestions } from '@/content/define'

export default defineQuestions('financial', 'interest-accrual', [
  {
    id: 'financial-accrual-001',
    tags: ['historical-correction', 'audit-trail', 'reproducibility', 'incident-ownership'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Correcting three months of wrongly accrued interest',
    prompt:
      'You own the service that accrues daily interest on customer loan accounts. A rounding defect is discovered: for three months, daily accruals on about 4% of accounts were rounded at the wrong step, so each affected posting is off by a fraction of a cent to a few cents. Statements have been issued and downstream systems (general ledger, reporting) have consumed the postings.\n\nHow do you correct the data, and how do you make sure the correction itself can be trusted?',
    rubric: [
      { id: 'no-update-in-place', text: 'States that posted entries are not edited or deleted; corrections are new, linked adjusting entries', weight: 3, level: 'must' },
      { id: 'scope', text: 'Determines the affected population by deterministic recalculation, not by sampling or estimation', weight: 3, level: 'must' },
      { id: 'reproducible', text: 'Recalculates from versioned inputs (balances, rates, calendar, rule version) so the result can be reproduced later', weight: 2, level: 'must' },
      { id: 'idempotent', text: 'Makes the correction run idempotent and resumable, for example with a deterministic key per account and period', weight: 2, level: 'senior' },
      { id: 'downstream', text: 'Plans propagation to downstream consumers through the normal event or posting channel and reconciles afterwards', weight: 2, level: 'senior' },
      { id: 'dry-run', text: 'Runs a dry run or shadow calculation and gets the totals approved before posting', weight: 2, level: 'senior' },
      { id: 'compounding', text: 'Considers knock-on effects: compounding on wrong balances, statements, fees or thresholds triggered by the wrong values', weight: 2, level: 'staff' },
      { id: 'stakeholders', text: 'Involves finance, compliance and customer communication, and treats materiality and customer-favourable policy as business decisions', weight: 2, level: 'staff' },
      { id: 'prevention', text: 'Fixes forward first and adds prevention: property or golden-master tests, rule versioning, reconciliation alerts', weight: 1, level: 'senior' },
    ],
    redFlags: [
      'Proposes an UPDATE on historical postings',
      'Treats the amounts as too small to matter without asking who decides materiality',
      'Runs the correction once in production without a dry run or a way to verify it',
      'Ignores systems that already consumed the wrong values',
    ],
    explanation:
      'A strong answer separates four concerns.\n\n**Stop the bleeding.** Ship the calculation fix so new accruals are right, and record the rule version on every posting from now on.\n\n**Establish the truth.** Recalculate every account-day in the window with the corrected rule from the same inputs the original run used: end-of-day balances, the rate in force, the day-count convention and the calendar. The difference between recalculated and posted amounts defines the affected set exactly. This only works if inputs are retained or reconstructible, which is itself a finding if they are not.\n\n**Correct without rewriting history.** A ledger is append-only. Post adjusting entries that reference the original posting and a correction batch, with the effective date of the original and the booking date of today. Make the run idempotent with a deterministic key such as (account, accrual date, correction batch), so a retry cannot double-correct.\n\n**Prove it.** Dry-run first and have finance approve the aggregate. After posting, reconcile: recalculated total = original total + adjustments, per account and overall, and confirm the general ledger agrees. Then look at second-order effects, such as interest that compounded on a wrong balance or statements that need reissuing.',
    productionImplications:
      'The technical correction is usually the easy part. What decides whether the incident closes cleanly is whether the original calculation can be reproduced (inputs and rule version retained), whether corrections flow through the same audited channel as normal postings, and whether someone outside engineering approved the amounts. Regulators and auditors ask for exactly this trail: what was wrong, how the population was identified, what was posted to correct it, and who approved.',
    misconceptions: [
      {
        claim: 'Fixing the stored values with a script is the cleanest correction.',
        correction: 'It destroys the evidence of what was reported at the time and breaks agreement with every system that consumed the original values.',
      },
      {
        claim: 'Differences of a cent do not need individual treatment.',
        correction: 'Materiality is a finance and compliance decision. Engineering provides the exact per-account figures; it does not decide to waive them.',
      },
    ],
    modelAnswer:
      'First I fix forward, so today\'s accruals are correct and every posting carries the rule version that produced it. Then I establish the exact scope by recalculating every account-day in the three months with the corrected rule, from the stored balances, rates and day-count inputs, and comparing with what was posted. That gives me the affected accounts and the exact difference for each, not an estimate.\n\nI do not touch the original postings. The ledger is append-only, so I post adjusting entries linked to the originals and to a correction batch, value-dated to the original day and booked today. The run is idempotent, keyed by account, date and batch, so I can stop and resume it.\n\nBefore posting anything I do a dry run and take the totals to finance and compliance, because whether to refund, how to communicate and whether statements are reissued are their decisions. After posting, I reconcile: original plus adjustments must equal the recalculated amount per account, and the general ledger must agree. Finally I check knock-on effects such as compounding and fees, and I add a golden-master test and a daily reconciliation alert so this class of defect is caught in a day, not a quarter.',
    followUps: [
      {
        prompt: 'The end-of-day balances for the first month were not retained. How do you proceed?',
        difficulty: 'advanced',
        keyPoints: [
          'Reconstruct balances by replaying the transaction ledger from the last trusted snapshot',
          'Validate the reconstruction against known checkpoints such as statement balances',
          'State the residual uncertainty explicitly and have it accepted by finance',
          'Record snapshot retention as a corrective action',
        ],
        modelAnswer:
          'I would rebuild the balances by replaying ledger transactions forward from the last snapshot I trust, and validate the result against independent checkpoints such as month-end statement balances. Where the replay and the checkpoints agree I proceed as normal. Where they do not, I quantify the gap and take it to finance instead of guessing, and I record the missing retention as a finding with its own fix.',
      },
      {
        prompt: 'How would you design the accrual engine so that any historical figure can be reproduced on demand?',
        difficulty: 'expert',
        keyPoints: [
          'Pure calculation function over explicit, versioned inputs; no reads of "current" reference data',
          'Bitemporal reference data: effective date and knowledge date for rates and calendars',
          'Persist rule version, input hashes and intermediate precision with each posting',
          'Deterministic arithmetic: fixed scale and rounding per step, no floating point',
          'A replay tool that is exercised regularly, not only during incidents',
        ],
        modelAnswer:
          'I would make the calculation a pure function of explicit inputs: the balance as of the day, the rate with its effective and knowledge dates, the day-count convention, the calendar and the rule version. Nothing inside reads current reference data. Each posting stores the rule version and a hash of its inputs. Reference data is bitemporal so I can ask what we believed on a given day. Arithmetic is decimal with a fixed scale and rounding rule per step. And I would run a replay job routinely against a sample of history, because a reproduction path that is only used in emergencies will not work when it is needed.',
      },
    ],
    prerequisites: ['Double-entry and append-only ledgers', 'Idempotency', 'Rounding rules'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Accounting Patterns, Reversal and Difference Adjustments', url: 'https://martinfowler.com/eaaDev/AccountingNarrative.html', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Immutability of events and deriving state' },
    ],
    estimatedSeconds: 600,
    review: { status: 'verified', method: 'reasoning', on: '2026-12-06' },
  },
])
