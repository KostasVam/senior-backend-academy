import { code, defineQuestions } from '@/content/define'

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
  {
    id: 'financial-accrual-002',
    tags: ['day-count', 'act-360', 'act-365', 'simple-interest'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Simple interest for one period under two day-count conventions',
    prompt:
      'A loan of **1,200,000.00 EUR** accrues simple interest at **4.5% per annum**. The interest period runs from **1 March 2026 (inclusive) to 1 June 2026 (exclusive)**.\n\nWhat is the interest for the period under **ACT/360** and under **ACT/365 Fixed**, each rounded half-even to cents?',
    options: [
      {
        id: 'a',
        text: 'ACT/360: 13,500.00 and ACT/365 Fixed: 13,315.07',
        rationale:
          'These figures use 90 days, that is three months of 30 days. That is the day count of a 30/360 convention. "ACT" means the actual number of calendar days, and March and May have 31.',
      },
      {
        id: 'b',
        text: 'ACT/360: 13,800.00 and ACT/365 Fixed: 13,610.96',
        rationale:
          'Correct. The period has 31 + 30 + 31 = 92 actual days. 1,200,000 × 0.045 × 92 ÷ 360 = 13,800.00, and 1,200,000 × 0.045 × 92 ÷ 365 = 13,610.9589…, which rounds to 13,610.96.',
      },
      {
        id: 'c',
        text: 'ACT/360: 13,610.96 and ACT/365 Fixed: 13,800.00',
        rationale:
          'The two results are swapped. A smaller denominator makes each day a larger fraction of the year, so ACT/360 yields more interest than ACT/365 for the same nominal rate, not less.',
      },
      {
        id: 'd',
        text: 'ACT/360: 13,950.00 and ACT/365 Fixed: 13,758.90',
        rationale:
          'These figures use 93 days, which counts both 1 March and 1 June. The end date is exclusive: interest accrues for each night the principal is outstanding, and counting both ends would charge 1 June twice across consecutive periods.',
      },
    ],
    answer: 'b',
    explanation:
      'A day-count convention defines the **year fraction** by which the annual rate is multiplied: a rule for the numerator (days in the period) and one for the denominator (days in the year).\n\n**Step 1: count the days.** Both conventions here use the actual number of calendar days, start inclusive and end exclusive: March 31 + April 30 + May 31 = **92 days**.\n\n**Step 2: apply the denominators.** The annual interest is 1,200,000 × 0.045 = 54,000.\n\n- ACT/360: 54,000 × 92 ÷ 360 = **13,800.00**\n- ACT/365 Fixed: 54,000 × 92 ÷ 365 = 13,610.9589… → **13,610.96**\n\nThe difference is 189.04 for one quarter. In general ACT/360 produces 365 ÷ 360 = 1.0139 times the interest of ACT/365 at the same quoted rate, so a 4.5% rate on ACT/360 costs about as much as 4.5625% on ACT/365.\n\n"Fixed" means the denominator is 365 even in a leap year. That distinguishes it from ACT/ACT variants, which use 366 for days that fall in a leap year. A 30/360 convention would count this period as 90 days, the first distractor.',
    productionImplications:
      'The day-count convention is contract data, not a system constant. It differs by product, currency and market (money-market instruments in EUR and USD commonly use ACT/360, GBP commonly ACT/365), so it belongs on the product or contract record and must be stored with every accrual so the figure can be reproduced. Typical defects: an inclusive end date that double-counts the boundary day between periods, a hard-coded 365 that silently changes meaning in a leap year, and a rate migrated from another system without its convention. A reconciliation break that is a constant ratio of 1.0139 between two systems almost always is a 360 versus 365 mismatch.',
    misconceptions: [
      {
        claim: 'A year has 365 days, so interest per day is always the annual rate divided by 365.',
        correction: 'The denominator is set by the contract\'s day-count convention. ACT/360 divides by 360 and is the standard in several large markets.',
      },
      {
        claim: 'ACT/360 gives the borrower a small discount because the year is treated as shorter.',
        correction: 'It is the opposite: each actual day is charged 1/360 of the annual rate, so a full year of 365 days costs 365/360 of the nominal rate.',
      },
    ],
    modelAnswer:
      'First I count the days: start inclusive, end exclusive, so March, April and May, thirty-one plus thirty plus thirty-one, ninety-two days. Annual interest is fifty-four thousand. Under ACT/360 I multiply by ninety-two over three hundred sixty, which is thirteen thousand eight hundred. Under ACT/365 Fixed it is ninety-two over three hundred sixty-five, about thirteen thousand six hundred ten point nine six. So ACT/360 produces more, by a factor of three sixty-five over three sixty. In an engine I treat the convention as contract data stored on every accrual, because a hard-coded denominator is one of the classic sources of reconciliation breaks.',
    followUps: [
      {
        prompt: 'How does a 30/360 convention count the days from 31 January to 28 February, and why does that matter for testing?',
        difficulty: 'intermediate',
        keyPoints: [
          'Each month is treated as 30 days, with adjustment rules for the 31st and, in some variants, for the end of February',
          'There are several 30/360 variants (bond basis, Eurobond basis and others) that differ exactly on those month-end rules',
          'Test cases must cover the 31st, the end of February and leap years, per variant, against published examples',
        ],
      },
      {
        prompt: 'The balance changes during the period. How does the calculation change, and what must the engine retain?',
        difficulty: 'advanced',
        keyPoints: [
          'Accrue per sub-period of constant balance (or per day) and sum, using the balance defined by the contract, usually end of day by value date',
          'Value date, not booking date, determines which balance applies; back-valued transactions require re-accrual of past days',
          'Retain the daily balance, rate, convention and rule version used for every accrual so that it can be reproduced and corrected',
          'Keep intermediate accruals unrounded and round at the step the contract defines',
        ],
      },
    ],
    prerequisites: ['Simple interest', 'Inclusive and exclusive date ranges'],
    versions: [],
    references: [
      { title: '2006 ISDA Definitions', kind: 'spec', locator: 'Section 4.16, Day Count Fraction' },
      { title: 'Options, Futures, and Other Derivatives (John C. Hull)', kind: 'book', locator: 'Chapter 6, section 6.1, Day count and quotation conventions' },
    ],
    hints: ['How many actual days are there from 1 March up to, but not including, 1 June?', 'Which denominator makes one day a larger share of the year?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'financial-accrual-003',
    tags: ['rounding-step', 'daily-accrual', 'cumulative-rounding', 'bias'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Rounding every day versus rounding once at posting',
    prompt:
      'A savings account holds a constant **2,500.00 EUR** during April (30 days). The rate is **5.1% per annum, ACT/365 Fixed**, and interest is posted at month end.\n\n- **Engine A** rounds each day\'s accrual to cents (half-even) and posts the sum of the 30 rounded values.\n- **Engine B** accumulates the 30 daily accruals at full precision and rounds once (half-even) when posting.\n\nWhat does each engine post for April?',
    options: [
      {
        id: 'a',
        text: 'A posts 10.48 and B posts 10.48',
        rationale:
          'Half-even rounding is unbiased only over many *different* values with errors in both directions. Here the same value is rounded 30 times, so the error has the same sign every day and adds up instead of cancelling.',
      },
      {
        id: 'b',
        text: 'A posts 10.20 and B posts 10.48',
        rationale:
          'This would be the result if each daily accrual of 0.3493… were truncated to 0.34. Half-even rounding takes it to the nearest cent, which is 0.35.',
      },
      {
        id: 'c',
        text: 'A posts 10.50 and B posts 10.47',
        rationale:
          'Engine A is right, but engine B rounds 10.4794… half-even to the nearest cent, which is 10.48. The value 10.47 is truncation.',
      },
      {
        id: 'd',
        text: 'A posts 10.50 and B posts 10.48',
        rationale:
          'Correct. One day is 2,500 × 0.051 ÷ 365 = 0.349315…, which rounds to 0.35; thirty times 0.35 is 10.50. Unrounded, thirty days are 10.479452…, which rounds to 10.48.',
      },
      {
        id: 'e',
        text: 'A posts 10.48 and B posts 10.50',
        rationale:
          'The results are swapped. Rounding daily is the method that drifts, here upward, because each day gains 0.000685 from rounding 0.349315 up to 0.35.',
      },
    ],
    answer: 'd',
    explanation:
      '**Worked calculation.** Annual interest: 2,500 × 0.051 = 127.50. One day: 127.50 ÷ 365 = 0.349315…\n\n- **Engine A:** each day rounds to 0.35. Thirty days: 30 × 0.35 = **10.50**.\n- **Engine B:** 30 × 0.349315… = 10.479452…, rounded once: **10.48**.\n\nThe two cents come from 30 rounding errors of +0.000685 that all point the same way. Half-even only decides *ties*; it cannot remove the bias of rounding the same non-tie value repeatedly. For a balance where the daily accrual is, say, 0.3443, engine A would drift downward instead.\n\n**Which engine is right** is decided by the product terms, not by arithmetic: some contracts do specify daily rounding. What an engine must not do is leave the step implicit. The usual design keeps accrued-but-unposted interest at high precision and rounds at the step the contract names.\n\n**If rounded amounts must be posted every day** (for example to feed a general ledger), use cumulative rounding: post today `round(accrued to date) − amount posted so far`. Most days post 0.35, some post 0.34, and the total posted is never more than half a cent from the exact figure: after 30 days it is 10.48.',
    productionImplications:
      'Two cents per account per month looks immaterial until it is multiplied: on 400,000 similar accounts it is 8,000 EUR a month of interest that is systematically overpaid or underpaid, and it is exactly the kind of difference that surfaces when two systems (the engine and a statement generator, or the old platform and the new one during a migration) round at different steps. Specify for every calculation step its scale and rounding mode, version that specification, store the unrounded accrual with enough decimals, and include a multi-day golden-master test, because a single-day unit test passes under both designs.',
    misconceptions: [
      {
        claim: 'Banker\'s rounding makes rounding errors cancel out, so it does not matter where you round.',
        correction: 'It removes the bias of ties only. Rounding the same or similar non-tie values at every step produces errors with one sign, and they accumulate.',
      },
      {
        claim: 'Rounding earlier is safer because every stored value is then a clean amount.',
        correction: 'Each early rounding discards information that later steps need. Keep intermediates at higher precision and round at the defined boundary.',
      },
    ],
    modelAnswer:
      'Engine A posts ten fifty and engine B posts ten forty-eight. The daily accrual is a hundred twenty-seven fifty over three sixty-five, about thirty-four point nine cents. Rounded daily that is thirty-five cents, times thirty is ten fifty. Kept unrounded, thirty days come to ten point four seven nine, which rounds to ten forty-eight. The gap exists because the same rounding error, about seven hundredths of a cent, is made thirty times in the same direction; half-even only helps with ties. Which one is correct depends on the product terms, but the engine has to state the rounding step explicitly and version it. If I need daily rounded postings, I post the difference between the rounded cumulative accrual and what has been posted so far, so the error never exceeds half a cent.',
    followUps: [
      {
        prompt: 'Month-end interest of 100.00 must be distributed to three participants with equal shares. How do you allocate it?',
        difficulty: 'advanced',
        keyPoints: [
          'Independent rounding gives 33.33 three times, which loses a cent',
          'Compute floor shares in minor units, then hand out the remaining units one at a time by a deterministic rule such as largest remainder with a stable tie-break',
          'Assert that the parts sum exactly to the total',
          'The tie-break rule is a business decision and must be reproducible, so it is part of the versioned rule',
        ],
      },
      {
        prompt: 'A deposit is back-valued to 10 April after cumulative-rounded daily postings were already sent to the general ledger. What does the engine do?',
        difficulty: 'expert',
        keyPoints: [
          'Recompute the exact accrual for the affected days from the corrected value-dated balances',
          'Do not edit the postings already sent; post an adjustment equal to the new rounded cumulative amount minus the total already posted',
          'The cumulative method makes this natural: the next posting absorbs the correction, or a separate, labelled adjusting entry is posted for auditability',
          'Keep the link between the adjustment, the back-valued transaction and the rule version',
        ],
      },
    ],
    prerequisites: ['Day-count conventions', 'Rounding modes', 'Simple daily accrual'],
    versions: [],
    references: [
      { title: 'decimal: quantize and rounding modes', url: 'https://docs.python.org/3/library/decimal.html#decimal.Decimal.quantize', kind: 'official' },
      { title: 'RoundingMode (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/RoundingMode.html', kind: 'official' },
      { title: 'Patterns of Enterprise Application Architecture (Martin Fowler)', kind: 'book', locator: 'Chapter 18, Base Patterns: Money (allocation and rounding)' },
    ],
    hints: ['Compute one day\'s accrual to six decimals before rounding anything.', 'In which direction does each daily rounding move the value, and how many times does that happen?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'financial-accrual-004',
    tags: ['compound-interest', 'effective-annual-rate', 'nominal-rate', 'compounding-frequency'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'One year of a deposit at a nominal rate compounded monthly',
    prompt:
      'A deposit of **10,000.00** earns a nominal **6.00% per annum, compounded monthly**: at each month end, interest of 6.00% ÷ 12 on the current balance is credited, and it earns interest from then on. Nothing else is paid in or out.\n\nWhat is the balance after exactly one year? Compute at full precision and round only the final balance to cents.',
    options: [
      {
        id: 'simple',
        text: '10,600.00',
        rationale:
          'This is simple interest, or annual compounding: 6% of 10,000 once. With monthly crediting, each month\'s interest earns interest in the following months, so the result is higher.',
      },
      {
        id: 'monthly',
        text: '10,616.78',
        rationale:
          'Correct. Twelve periods at 0.5%: 10,000 × 1.005¹² = 10,616.7781…, which rounds to 10,616.78. The effective annual rate is about 6.1678%.',
      },
      {
        id: 'daily',
        text: '10,618.31',
        rationale:
          'This is daily compounding: 10,000 × (1 + 0.06/365)³⁶⁵. More frequent compounding gives slightly more, but the product credits interest monthly.',
      },
      {
        id: 'continuous',
        text: '10,618.37',
        rationale:
          'This is continuous compounding, 10,000 × e^0.06, the upper limit as the compounding frequency grows without bound. It does not describe monthly crediting.',
      },
    ],
    answer: 'monthly',
    explanation:
      'A **nominal** annual rate compounded *m* times a year means a periodic rate of r ÷ m applied *m* times:\n\nbalance = principal × (1 + r/m)^m\n\nHere r = 0.06 and m = 12, so the monthly rate is 0.005:\n\n10,000 × 1.005¹² = 10,000 × 1.0616778… = **10,616.78**\n\nThe **effective annual rate** (EAR, also called annual equivalent rate or APY in some markets) is (1 + r/m)^m − 1 = 6.1678%. It expresses what the customer really earns in a year and allows products with different compounding frequencies to be compared:\n\n- annual compounding: 6.0000%\n- monthly: 6.1678%\n- daily (365): 6.1831%\n- continuous: e^0.06 − 1 = 6.1837%\n\nThe question asks to round only once. A real account credits a rounded amount each month, and then the result can differ by a cent: with each monthly credit rounded half-even to cents, this deposit ends at 10,616.79. Which one is right is a product rule, which is why accrual engines specify the rounding step.',
    productionImplications:
      'Nominal and effective rates are both quoted in the industry, and regulated disclosures in many jurisdictions require one or the other in a specific form. A system that stores "rate" without saying whether it is nominal or effective, and with which compounding frequency, will eventually apply one as the other: the error is about 0.17 percentage points at 6% with monthly compounding, which over a loan book is a material amount. Store the rate type, compounding frequency and day-count convention with the product, and compute disclosures from those fields instead of copying a number.',
    misconceptions: [
      {
        claim: 'A deposit at 6% per annum earns exactly 6% in a year regardless of compounding.',
        correction: 'Only with annual compounding. A nominal 6% compounded monthly yields an effective 6.1678%.',
      },
      {
        claim: 'Compounding more often makes interest grow without limit.',
        correction: 'The gain shrinks quickly: monthly, daily and continuous compounding at 6% differ by less than 0.02 percentage points. Continuous compounding is the upper limit, e^r − 1.',
      },
    ],
    modelAnswer:
      'Monthly compounding at a nominal six percent means half a percent per month, applied twelve times. Ten thousand times 1.005 to the twelfth is about 10,616.78, so the effective annual rate is about 6.17 percent. Simple interest would give 10,600, daily compounding 10,618.31 and continuous 10,618.37. In a real account each monthly credit is rounded, which can move the result by a cent, so in an engine I would store whether a rate is nominal or effective, its compounding frequency and the rounding step, rather than a bare number.',
    followUps: [
      {
        prompt: 'A competitor advertises an effective annual rate of 6.10%. What nominal rate compounded monthly does that correspond to?',
        difficulty: 'intermediate',
        keyPoints: [
          'Invert the formula: r = m × ((1 + EAR)^(1/m) − 1)',
          '12 × (1.061^(1/12) − 1) ≈ 5.93%',
          'So 6.00% nominal monthly (6.1678% effective) pays more than 6.10% effective',
          'Comparisons must convert both offers to the same basis',
        ],
      },
      {
        prompt: 'How do day-count conventions and compounding interact when a savings product accrues daily and credits monthly?',
        difficulty: 'advanced',
        keyPoints: [
          'Daily accrual uses the day-count fraction (for example ACT/365) to compute each day\'s interest on the balance',
          'Accrued interest does not earn interest until it is credited; compounding happens at the crediting frequency',
          'Months of different length therefore credit different amounts even at a constant balance',
          'The effective annual rate depends on the year\'s calendar; disclosures usually use a standardised formula defined by regulation',
        ],
      },
    ],
    prerequisites: ['Simple interest', 'Exponents'],
    versions: [],
    references: [
      { title: 'Options, Futures, and Other Derivatives (John C. Hull)', kind: 'book', locator: 'Chapter 4, Interest Rates: measuring interest rates and continuous compounding' },
    ],
    hints: ['What is the monthly rate, and how many times is it applied?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'financial-accrual-005',
    tags: ['python-decimal', 'act-360', 'quantize', 'localcontext'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'A simple-interest function with Python Decimal',
    prompt:
      'Complete the function so that it implements its docstring. With the call shown at the bottom, it must return `Decimal(\'2656.25\')`: 250,000.00 × 4.25% × 90 days ÷ 360.',
    template: {
      language: 'python',
      code: code`
        from datetime import date
        from decimal import Decimal, ROUND_HALF_EVEN, localcontext

        CENT = Decimal("0.01")

        def interest(principal: Decimal, annual_rate: Decimal, start: date, end: date) -> Decimal:
            """Simple interest, ACT/360, start inclusive and end exclusive,
            rounded once, half-even, to cents."""
            with localcontext() as ctx:
                ctx.prec = 34
                days = {{days}}
                raw = principal * annual_rate * days / {{denominator}}
                return raw.{{rounding}}

        interest(Decimal("250000.00"), Decimal("0.0425"), date(2026, 1, 15), date(2026, 4, 15))
      `,
    },
    blanks: [
      {
        id: 'days',
        options: [
          {
            id: 'delta-days',
            text: '`(end - start).days`',
            rationale:
              'Correct. Subtracting two `date` objects gives a `timedelta` whose `days` is the number of nights between them: start counted, end not. Here 31 + 28 + 31 = 90.',
          },
          {
            id: 'plus-one',
            text: '`(end - start).days + 1`',
            rationale: 'This counts both ends, 91 days. Consecutive periods would then charge their shared boundary day twice.',
          },
          {
            id: 'day-of-month',
            text: '`end.day - start.day`',
            rationale: 'This subtracts only the day-of-month numbers, 15 − 15 = 0, ignoring months and years entirely.',
          },
          {
            id: 'seconds',
            text: '`(end - start).total_seconds() / 86400`',
            rationale: '`total_seconds()` returns a `float`. Multiplying a `Decimal` by a `float` raises `TypeError`, and a float would bring binary rounding into the calculation even if it were allowed.',
          },
        ],
        answer: 'delta-days',
      },
      {
        id: 'denominator',
        options: [
          {
            id: 'd360',
            text: '`360`',
            rationale: 'Correct. ACT/360 divides the actual number of days by 360. Dividing a `Decimal` by an `int` is exact within the context precision.',
          },
          {
            id: 'd365',
            text: '`365`',
            rationale: 'That is ACT/365 Fixed. The result would be 2,619.86, about 1.4% less.',
          },
          {
            id: 'd36525',
            text: '`Decimal(365.25)`',
            rationale: 'The docstring names ACT/360, so the denominator is 360. Dividing by an average year length of 365.25 gives 2,618.07, and constructing a `Decimal` from a float literal is a bad habit even when the float happens to be exact.',
          },
        ],
        answer: 'd360',
      },
      {
        id: 'rounding',
        options: [
          {
            id: 'quantize-even',
            text: '`quantize(CENT, rounding=ROUND_HALF_EVEN)`',
            rationale: 'Correct. `quantize` sets the exponent to that of `CENT`, two decimal places, and the explicit `rounding` argument does not depend on the ambient context.',
          },
          {
            id: 'integral',
            text: '`to_integral_value(rounding=ROUND_HALF_EVEN)`',
            rationale: 'This rounds to whole currency units, 2656, not to cents.',
          },
          {
            id: 'normalize',
            text: '`normalize()`',
            rationale:
              '`normalize` strips trailing zeros and rounds only to the context precision of 34 significant digits. For 91 days it would return 2685.763888…, not an amount in cents.',
          },
          {
            id: 'thousandths',
            text: '`quantize(Decimal("0.001"), rounding=ROUND_HALF_EVEN)`',
            rationale: 'This rounds to three decimal places. For a two-decimal currency the result is not a valid amount.',
          },
        ],
        answer: 'quantize-even',
      },
    ],
    explanation:
      '**Days.** `end - start` on `date` objects is a `timedelta`; its `days` attribute counts the nights from start to end, which is the "start inclusive, end exclusive" convention used for interest periods. 15 January to 15 April 2026 is 31 + 28 + 31 = **90** days.\n\n**Year fraction.** ACT/360: actual days over 360. 250,000.00 × 0.0425 = 10,625 a year; × 90 ÷ 360 = **2,656.25**.\n\n**Rounding.** `Decimal` keeps full precision through the arithmetic (within the 34 significant digits of the local context). `quantize(CENT, rounding=ROUND_HALF_EVEN)` produces an amount with exactly two decimal places, using the rounding mode named in the call. For 91 days the raw value is 2,685.7638…, which quantizes to 2,685.76.\n\n**The local context.** `localcontext()` makes a copy of the current context for the block, so setting `prec` there does not affect other code, and other code cannot reduce the precision of this calculation.',
    productionImplications:
      'Interest functions are small and their defects are expensive, because they run on every account every day. The inclusive/exclusive rule, the denominator, the rounding mode and the rounding step are business rules: put them in the product definition, not in scattered literals, and test each with worked examples from the product specification. Keep calculations isolated from ambient state such as a global `decimal` context that another module could change, and never let a `float` into the expression: mixing `Decimal` and `float` raises `TypeError`, which is the good outcome, while converting the float first with `Decimal(x)` would silently import its binary error.',
    misconceptions: [
      {
        claim: 'The number of interest days between two dates includes both the start and the end date.',
        correction: 'Interest periods normally count the start and exclude the end, so that consecutive periods do not overlap. Date subtraction gives exactly that count.',
      },
      {
        claim: '`normalize()` rounds a Decimal to a sensible number of decimal places.',
        correction: 'It only removes trailing zeros and rounds to the context precision. Fixing decimal places is done with `quantize`.',
      },
    ],
    modelAnswer:
      'The days are end minus start, dot days, which counts the start and excludes the end: ninety days here. ACT/360 means I divide by 360. And I finish with quantize to a cent with ROUND_HALF_EVEN passed explicitly, so I do not rely on the context\'s rounding mode. That gives 250,000 times 0.0425 times 90 over 360, which is 2,656.25. The local context keeps the precision setting from leaking in or out, and I would keep floats out of the expression entirely.',
    followUps: [
      {
        prompt: 'The rate changes from 4.25% to 4.50% on 1 March, in the middle of the period. How does the function change?',
        difficulty: 'intermediate',
        keyPoints: [
          'Split the period at each rate change into sub-periods with a constant rate',
          'Compute the unrounded interest per sub-period with the same day-count rule and add them',
          'Round once at the end (or wherever the product defines the rounding step)',
          'Look up the rate in force per sub-period from effective-dated rate data, not the current rate',
        ],
      },
      {
        prompt: 'A colleague proposes `@functools.cache` on this function to speed up a nightly run. What do you check first?',
        difficulty: 'advanced',
        keyPoints: [
          'The function must be pure: its result must depend only on its arguments, which holds here because the context is local',
          'Decimal and date arguments are hashable, but Decimal("0.0425") and Decimal("0.04250") are equal and hash equally, which is fine because the results are equal',
          'Hit rates are low if every account has a different balance, so the cache mostly costs memory; an unbounded cache in a long-running process is a leak',
          'Measure first: the arithmetic is cheap compared with loading balances',
        ],
      },
    ],
    prerequisites: ['Day-count conventions', 'Python Decimal quantize', 'datetime arithmetic'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'decimal: quantize and context management', url: 'https://docs.python.org/3/library/decimal.html#decimal.Decimal.quantize', kind: 'official' },
      { title: 'decimal: localcontext', url: 'https://docs.python.org/3/library/decimal.html#decimal.localcontext', kind: 'official' },
      { title: 'datetime: timedelta objects', url: 'https://docs.python.org/3/library/datetime.html#timedelta-objects', kind: 'official' },
    ],
    hints: ['What type does `total_seconds()` return, and can it be multiplied with a Decimal?', 'Which method of Decimal sets the number of decimal places?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'financial-accrual-006',
    tags: ['bigdecimal', 'divide', 'scale', 'daily-rate', 'act-365'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Monthly interest that comes out a few percent low',
    prompt:
      'Annual rates are read from a `NUMERIC(7,5)` column, so a rate of 4.5% arrives as `new BigDecimal("0.04500")`. For a balance of 1,000,000.00 over the 30 days of April at 4.5%, the method returns **3,600.00**, while the worked example in the product specification says **3,698.63**. At 1.25% it returns 900.00 instead of 1,027.40.\n\nSelect the **one line** that causes the difference.',
    snippet: {
      language: 'java',
      code: code`
        static final BigDecimal DAYS_IN_YEAR = BigDecimal.valueOf(365);

        // ACT/365 Fixed simple interest; from inclusive, to exclusive; rounded once to cents.
        static BigDecimal accrue(BigDecimal balance, BigDecimal annualRate,
                                 LocalDate from, LocalDate to) {
            long days = ChronoUnit.DAYS.between(from, to);
            BigDecimal dailyRate = annualRate.divide(DAYS_IN_YEAR, RoundingMode.HALF_EVEN);
            BigDecimal raw = balance.multiply(dailyRate)
                                    .multiply(BigDecimal.valueOf(days));
            return raw.setScale(2, RoundingMode.HALF_EVEN);
        }
      `,
    },
    answer: [7],
    lineNotes: {
      '1': '365 is the correct denominator for ACT/365 Fixed, also in leap years.',
      '6': '`ChronoUnit.DAYS.between` counts the start and excludes the end: 1 April to 1 May is 30 days, as the specification requires.',
      '8': '`multiply` is exact: the scale of the product is the sum of the scales. Nothing is lost here.',
      '10': 'Rounding once at the end is what the comment and the specification ask for.',
    },
    explanation:
      'Line 7 calls `divide(BigDecimal divisor, RoundingMode mode)`. This overload returns a result **with the scale of `this`**, here the rate\'s scale of 5. The exact daily rate 0.045 ÷ 365 = 0.000123287… is rounded to five decimal places: **0.00012**, which is 2.7% too low. At 1.25%, 0.0125 ÷ 365 = 0.0000342… becomes 0.00003, which is 12% too low.\n\nThe arithmetic after that is exact, so the error passes straight through:\n\n- 1,000,000.00 × 0.00012 × 30 = **3,600.00** (specification: 3,698.63)\n- 1,000,000.00 × 0.00003 × 30 = **900.00** (specification: 1,027.40)\n\nThe size of the error depends on the rate\'s scale in the database, so the same code gives different wrong answers for `0.045` (scale 3: daily rate 0.000, interest 0.00) and `0.0450000000` (scale 10: nearly right).\n\nThe fix is to avoid rounding an intermediate that has far more significant digits than its scale allows. Multiply first and divide once, with an explicit generous scale:\n\n```java\nBigDecimal raw = balance.multiply(annualRate)\n                        .multiply(BigDecimal.valueOf(days))\n                        .divide(DAYS_IN_YEAR, 10, RoundingMode.HALF_EVEN);\nreturn raw.setScale(2, RoundingMode.HALF_EVEN);\n```\n\nor divide with a `MathContext` such as `MathContext.DECIMAL128` (34 significant digits).',
    productionImplications:
      'This bug passes every test that uses a rate literal with enough decimals, such as `new BigDecimal("0.0450000000")`, and fails with the values that really come from the database, so it is often first seen in a reconciliation against the specification or against another system. Watch for the two-argument `divide(divisor, roundingMode)` in code reviews: its scale comes from the dividend, which is usually an accident of where the value came from. State the scale of every division explicitly or use a `MathContext`, keep intermediates unrounded until the defined rounding step, and include test inputs with the exact scales the database returns.',
    misconceptions: [
      {
        claim: '`a.divide(b, RoundingMode.HALF_EVEN)` divides with sufficient precision and only rounds the last digit.',
        correction: 'It returns a result with the scale of `a`. If `a` has five decimal places, the quotient is rounded to five decimal places, whatever its magnitude.',
      },
      {
        claim: 'Computing a daily rate first and multiplying by the number of days is equivalent to dividing at the end.',
        correction: 'Only if the daily rate is kept at full precision. Rounding it first multiplies the rounding error by the balance and the number of days.',
      },
    ],
    modelAnswer:
      'It is line seven. The divide overload that takes only a rounding mode keeps the scale of the dividend, and the rate from a NUMERIC(7,5) column has scale five. So 0.045 divided by 365, which is 0.000123 and a bit, is rounded to 0.00012, and everything after that is exact, so the interest comes out at 3,600 instead of 3,698.63; at a lower rate the relative error is even bigger. I would multiply balance, rate and days first and divide once at the end with an explicit scale or MathContext.DECIMAL128, then round to cents once. And I would add tests that use rates with exactly the scale the database returns.',
    followUps: [
      {
        prompt: 'Why can the same method give different results for the "same" rate depending on where it was loaded from?',
        difficulty: 'advanced',
        keyPoints: [
          'BigDecimal carries its scale: 0.045, 0.04500 and 0.0450000000 are equal by compareTo but have scales 3, 5 and 10',
          'Operations whose result scale derives from the operands (two-argument divide, setScale relative to input) then behave differently',
          'Different drivers, column definitions or JSON parsers produce different scales for the same value',
          'Normalise inputs at the boundary or write calculations so that their result does not depend on the input scale',
        ],
      },
      {
        prompt: 'How would you test an accrual engine so that a defect like this cannot reach production?',
        difficulty: 'advanced',
        keyPoints: [
          'Golden cases taken from the product specification with exact expected amounts',
          'Inputs with the real scales from the database, ideally through the real mapping layer',
          'A property test comparing the engine with a high-precision reference implementation over random balances, rates and periods',
          'A reconciliation in production that recomputes a sample of accruals independently',
        ],
      },
    ],
    prerequisites: ['BigDecimal scale', 'Day-count conventions'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title: 'BigDecimal.divide(BigDecimal, RoundingMode) (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html#divide(java.math.BigDecimal,java.math.RoundingMode)',
        kind: 'official',
      },
      { title: 'MathContext (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/MathContext.html', kind: 'official' },
    ],
    hints: ['What scale does the two-argument `divide(divisor, roundingMode)` give its result?', 'Compute 0.04500 ÷ 365 and round it to five decimal places.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
])
