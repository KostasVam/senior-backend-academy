import { code, defineQuestions } from '@/content/define'

export default defineQuestions('financial', 'numeric-precision', [
  {
    id: 'financial-precision-001',
    tags: ['bigdecimal', 'rounding', 'scale', 'equality'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Computing and comparing a fee with BigDecimal',
    prompt:
      'Complete the method so that it computes a fee as `amount × rate`, rounds it to cents with **banker\'s rounding**, and reports whether it equals the fee already stored, **regardless of trailing zeros** (`3.75` and `3.750` must be treated as equal).',
    template: {
      language: 'java',
      code: code`
        static final BigDecimal RATE = {{rate}};

        static boolean feeMatches(BigDecimal amount, BigDecimal storedFee) {
            BigDecimal fee = amount.multiply(RATE)
                                   .setScale(2, {{mode}});
            return {{compare}};
        }
      `,
    },
    blanks: [
      {
        id: 'rate',
        options: [
          {
            id: 'string',
            text: '`new BigDecimal("0.0375")`',
            rationale: 'Correct. The String constructor yields exactly 0.0375 with scale 4.',
          },
          {
            id: 'double',
            text: '`new BigDecimal(0.0375)`',
            rationale:
              'The double constructor captures the binary approximation of the literal: 0.037499999999999998612221219218554324470460414886474609375. The error then flows into every fee.',
          },
          {
            id: 'float-literal',
            text: '`BigDecimal.valueOf(0.0375f)`',
            rationale:
              'The `float` is widened to `double` first, which exposes the float rounding error (about 0.03750000149011612). `valueOf` is only safe for `double` values that have a short decimal representation.',
          },
        ],
        answer: 'string',
      },
      {
        id: 'mode',
        options: [
          {
            id: 'half-even',
            text: '`RoundingMode.HALF_EVEN`',
            rationale: 'Correct. HALF_EVEN is banker\'s rounding: ties go to the even neighbour, so rounding error does not accumulate in one direction.',
          },
          {
            id: 'half-up',
            text: '`RoundingMode.HALF_UP`',
            rationale: 'HALF_UP is "schoolbook" rounding. Ties always move away from zero, which biases large sums upward.',
          },
          {
            id: 'unnecessary',
            text: '`RoundingMode.UNNECESSARY`',
            rationale: 'UNNECESSARY asserts that no rounding is needed and throws `ArithmeticException` whenever the product has more than two decimals.',
          },
          {
            id: 'floor',
            text: '`RoundingMode.FLOOR`',
            rationale: 'FLOOR always rounds toward negative infinity. That is truncation for positive amounts, not banker\'s rounding.',
          },
        ],
        answer: 'half-even',
      },
      {
        id: 'compare',
        options: [
          {
            id: 'compare-to',
            text: '`fee.compareTo(storedFee) == 0`',
            rationale: 'Correct. `compareTo` compares numeric value only, so 3.75 and 3.750 are equal.',
          },
          {
            id: 'equals',
            text: '`fee.equals(storedFee)`',
            rationale: '`equals` also compares scale: `new BigDecimal("3.75").equals(new BigDecimal("3.750"))` is false.',
          },
          {
            id: 'identity',
            text: '`fee == storedFee`',
            rationale: 'This compares object references and is false for any two separately created instances.',
          },
          {
            id: 'double-value',
            text: '`fee.doubleValue() == storedFee.doubleValue()`',
            rationale: 'Converting to `double` reintroduces binary floating-point and can make distinct large values compare equal.',
          },
        ],
        answer: 'compare-to',
      },
    ],
    explanation:
      'Three separate rules are in play:\n\n- **Construction.** `new BigDecimal(double)` is exact about the *double*, which is rarely the decimal you typed. Use the String constructor, or `BigDecimal.valueOf(double)` for values produced by code, which goes through `Double.toString`.\n- **Rounding.** `setScale(2, mode)` needs an explicit `RoundingMode` whenever digits are dropped. HALF_EVEN rounds ties to the even neighbour (2.345 → 2.34, 2.355 → 2.36), so the errors cancel statistically. HALF_UP would give 2.35 and 2.36.\n- **Comparison.** `equals` is true only when value **and scale** match. `compareTo` ignores scale. This also means `BigDecimal` keys behave differently in `HashMap` (uses `equals`) and `TreeMap` (uses `compareTo`).',
    productionImplications:
      'Each of the three wrong choices produces a defect that passes most tests and shows up in reconciliation: fees off by a cent on a small fraction of transactions, totals that drift against an upstream system using a different rounding mode, or "mismatch" alerts on values that differ only in scale after a database round-trip (NUMERIC(19,4) returns 3.7500). Fix the rounding mode and the scale as named constants of the domain, normalise scale at the boundary, and compare with `compareTo`.',
    misconceptions: [
      {
        claim: '`BigDecimal` is exact, so it does not matter how it is constructed.',
        correction: 'It is exact about what it is given. Constructed from a `double`, it preserves the double\'s binary approximation exactly.',
      },
      {
        claim: '`equals` and `compareTo` agree for `BigDecimal`.',
        correction: 'They do not: 2.0 and 2.00 are `compareTo`-equal but not `equals`-equal. `BigDecimal` is the standard example of an ordering inconsistent with equals.',
      },
    ],
    modelAnswer:
      'I construct the rate from a string so it is exactly the decimal I mean, because the double constructor would capture the binary approximation. I round with an explicit mode, half-even here, since ties rounding to even avoids the upward bias that half-up accumulates over many transactions; in practice the mode is a business rule and I would confirm it. And I compare with compareTo, because equals on BigDecimal includes the scale, so three seventy-five and three seventy-five-zero are not equal, which is exactly what you get after a database round-trip.',
    followUps: [
      {
        prompt: 'What happens if you call `amount.divide(rate)` without a scale or rounding mode?',
        difficulty: 'intermediate',
        keyPoints: [
          'It throws ArithmeticException when the exact quotient has a non-terminating decimal expansion',
          'Always pass a scale and RoundingMode, or a MathContext, to divide',
          'Decide where rounding happens: once at the end, not at every intermediate step',
        ],
      },
      {
        prompt: 'A fee of 10.00 must be split across three accounts. How do you avoid losing or creating a cent?',
        difficulty: 'advanced',
        keyPoints: [
          'Rounding each share independently gives 3.33 × 3 = 9.99',
          'Allocate: compute rounded shares, then distribute the remainder cent by cent using a deterministic rule',
          'Assert the invariant that the shares sum to the original amount',
          'The allocation rule (largest remainder, first account, etc.) is a business decision and must be reproducible',
        ],
      },
    ],
    prerequisites: ['Binary floating-point representation', 'BigDecimal scale and unscaled value'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      { title: 'BigDecimal (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html', kind: 'official' },
      { title: 'RoundingMode (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/RoundingMode.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'verified', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'financial-precision-002',
    tags: ['python-decimal', 'context-precision', 'significant-digits', 'silent-rounding'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Adding interest to a balance under a custom Decimal context',
    prompt:
      'A developer sets the context precision of Python\'s `decimal` module at the start of a batch job, reasoning that "six digits are plenty for cents". What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          from decimal import Decimal, getcontext

          getcontext().prec = 6

          opening = Decimal("250000.75")
          interest = Decimal("12.34")
          closing = opening + interest

          print(opening)
          print(closing)
          print(closing - opening)
        `,
        expectedOutput: '250000.75\n250013\n12.25\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`250000.75`, `250013.09`, `12.34`',
        rationale:
          'This is the exact arithmetic, which is what the default precision of 28 would produce. With `prec = 6` the sum has more significant digits than the context allows and is rounded.',
      },
      {
        id: 'b',
        text: '`250001`, `250013`, `12`',
        rationale:
          'Construction from a string is not affected by the context: `Decimal("250000.75")` keeps all eight digits. Only the results of arithmetic operations are rounded to the context precision.',
      },
      {
        id: 'c',
        text: '`250000.75`, `250013`, `12.25`',
        rationale:
          'Correct. The constructor is exact. The sum 250013.09 is rounded to six significant digits, giving 250013. The subtraction 250013 − 250000.75 = 12.25 fits in six digits and is exact, so nine cents of interest have vanished without any error.',
      },
      {
        id: 'd',
        text: '`250000.75`, `250013.090000`, `12.340000`',
        rationale:
          '`prec` is not a number of decimal places. It is the number of **significant digits** kept in the result of an operation, counted from the first non-zero digit.',
      },
      {
        id: 'e',
        text: '`250000.75`, then the addition raises `decimal.Inexact`',
        rationale:
          'The `Inexact` and `Rounded` signals are raised by this addition, but in the default context they are not trapped: they only set a flag. Rounding is silent unless `getcontext().traps[Inexact]` is set to `True`.',
      },
    ],
    answer: 'c',
    explanation:
      'Python\'s `Decimal` is a decimal **floating-point** type. The context precision is the number of **significant digits** kept in the result of each arithmetic operation. It is not a number of decimal places, and it does not apply to construction.\n\n- `Decimal("250000.75")` is stored exactly, eight digits, whatever the context says.\n- `opening + interest` is exactly 250013.09, which has eight significant digits. The context allows six, so the result is rounded (half-even by default) to `250013`.\n- `closing - opening` is 250013 − 250000.75 = 12.25, four digits, exact.\n\nThe program therefore reports interest of 12.25 where 12.34 was added, and no exception is raised: by default the `Inexact` and `Rounded` signals only set flags.\n\nThe tools for money are different ones. Leave the precision high (the default is 28 significant digits) so that arithmetic is exact for realistic magnitudes, and fix the number of decimal places explicitly with `quantize`, for example `amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_EVEN)`.',
    productionImplications:
      'A context is per thread (and per asyncio task through context variables), so a library or a colleague\'s module that changes `getcontext().prec` changes your results too, and whether a worker thread starts from `DefaultContext` or from a copy of the starting thread\'s context depends on `sys.flags.thread_inherit_context` (Python 3.14+, on by default only in free-threaded builds). A calculation engine should not depend on ambient state: run each calculation inside `localcontext()` with an explicit, generous precision and rounding mode, and enable `traps[Inexact]` in tests, or around steps that must be exact, so that silent rounding becomes a failure. Check the headroom: the digits before the decimal point of the largest balance plus the digits of intermediate scale must fit in `prec`. Also note that `quantize` raises `InvalidOperation` if the result would need more digits than the precision, which is a loud failure and therefore the better one.',
    misconceptions: [
      {
        claim: '`getcontext().prec = 2` gives two decimal places.',
        correction: 'It gives two significant digits: 1234.56 + 0 becomes 1.2E+3. Decimal places are set per value with `quantize`.',
      },
      {
        claim: 'Decimal arithmetic is always exact.',
        correction:
          'It is exact only while results fit into the context precision. Beyond that it rounds like any floating-point type, in base ten, and division rounds almost always.',
      },
    ],
    modelAnswer:
      'It prints the opening balance unchanged, then two hundred fifty thousand and thirteen with no cents, then twelve twenty-five. Decimal in Python is decimal floating point, and the context precision is the number of significant digits kept by each operation. It does not apply to the constructor, so the opening balance is exact. The sum needs eight digits, the context allows six, so it is rounded to the nearest whole unit, silently, because the inexact signal is not trapped by default. The subtraction is then exact on the damaged value, and nine cents are gone. For money I keep the precision generous, I set decimal places with quantize and an explicit rounding mode, and in an engine I run calculations in a local context with the inexact trap enabled where a step must be exact.',
    followUps: [
      {
        prompt: 'How would you make silent rounding impossible in the part of an engine that sums postings?',
        difficulty: 'advanced',
        keyPoints: [
          'Run the summation inside `localcontext()` with `traps[Inexact] = True`, so any result that does not fit raises',
          'Set the precision explicitly and generously in that context instead of inheriting the ambient one',
          'Assert the scale of inputs and outputs (all quantized to the currency exponent)',
          'Add a test with the largest plausible balance to prove the headroom',
        ],
      },
      {
        prompt: 'Java\'s `BigDecimal` has no global context. Does that make `a.add(b)` and `a.divide(b)` safe by default?',
        difficulty: 'advanced',
        keyPoints: [
          '`add`, `subtract` and `multiply` without a MathContext are exact and never round',
          '`divide` without a scale or MathContext throws ArithmeticException for a non-terminating quotient',
          'So Java fails loudly where Python rounds to the context precision; neither removes the need to state scale and rounding per step',
          'Passing a small MathContext in Java reproduces exactly the silent rounding shown here',
        ],
      },
    ],
    prerequisites: ['Significant digits versus decimal places', 'Python `Decimal` construction'],
    versions: [
      { tech: 'Python', range: '3.x', note: 'The default context has prec=28 and ROUND_HALF_EVEN.' },
      { tech: 'Python', range: '3.14+', note: 'sys.flags.thread_inherit_context (default on in free-threaded builds) makes new threads start with a copy of the caller\'s context.' },
    ],
    references: [
      { title: 'decimal: context objects, signals and quantize', url: 'https://docs.python.org/3/library/decimal.html#context-objects', kind: 'official' },
      { title: 'decimal: Decimal FAQ', url: 'https://docs.python.org/3/library/decimal.html#decimal-faq', kind: 'official' },
    ],
    hints: ['Does the context apply when a `Decimal` is constructed from a string?', 'Count the significant digits of the exact sum.'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'financial-precision-003',
    tags: ['minor-units', 'iso-4217', 'currency-conversion', 'money-representation', 'json'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'multi',
    title: 'Integer minor units versus decimal amounts for a multi-currency system',
    prompt:
      'A fictional payments company stores every amount as `BIGINT amount_cents` and divides by 100 for display. It now adds Japanese yen (JPY, no decimals), Kuwaiti dinar (KWD, three decimals) and currency conversion. Two proposals are on the table:\n\n- **A:** keep integers, but define them as *minor units of the amount\'s currency*.\n- **B:** switch to a decimal type (`NUMERIC(19,4)` in the database, `BigDecimal` or `Decimal` in code) with a currency column.\n\nSelect **all** statements that are correct.',
    options: [
      {
        id: 'exponent',
        text: 'Under A, code must look up each currency\'s number of decimals (0 for JPY, 2 for EUR, 3 for KWD), because a fixed division by 100 misstates JPY and KWD.',
        rationale:
          'Correct. An integer of minor units means nothing without the currency exponent from ISO 4217. With a fixed factor of 100, 5000 yen would display as 50.00 and 1.500 dinar as 15.00.',
      },
      {
        id: 'no-rounding',
        text: 'Under A, no rounding rule is needed any more, because integer arithmetic is exact and a percentage fee can be computed with plain integer division.',
        rationale:
          'Incorrect. Addition and subtraction are exact, but percentages, interest, FX rates and splits produce fractions of a minor unit. A rounding rule is still needed, and integer division truncates silently if none is chosen.',
      },
      {
        id: 'db-enforces',
        text: 'Under B, `NUMERIC(19,4)` by itself guarantees that each amount has the right number of decimals for its currency, because the scale is fixed in the column definition.',
        rationale:
          'Incorrect. `NUMERIC(19,4)` accepts 10.5 for JPY and 1.2345 for EUR. The scale per currency has to be enforced by the application or by a check constraint that involves the currency.',
      },
      {
        id: 'intermediate',
        text: 'Under either proposal, FX rates and daily accrued interest need more decimals than the currency\'s minor unit, so they need their own explicit precision.',
        rationale:
          'Correct. A rate such as 163.2700 JPY per EUR or a daily accrual of 0.349315 EUR cannot be held in minor units. Settled amounts and intermediate quantities are different things in both designs.',
      },
      {
        id: 'round-trip',
        text: 'Converting an amount to another currency and back at the same rate returns the original amount, provided both conversions round half-even.',
        rationale:
          'Incorrect. Each conversion rounds to the target currency\'s minor unit and loses information: 1000 JPY at 163.27 JPY per EUR is 6.12 EUR, and 6.12 EUR converts back to 999 JPY.',
      },
      {
        id: 'json',
        text: 'Under either proposal, an amount sent as a JSON number can be parsed into binary floating point by a consumer; integer minor units or a decimal string avoid that.',
        rationale:
          'Correct. JSON does not define a numeric precision, and many parsers map numbers to IEEE 754 doubles by default. The wire format matters as much as the storage type.',
      },
    ],
    answer: ['exponent', 'intermediate', 'json'],
    explanation:
      'Both representations are exact for the amounts they are designed for. They differ in what is implicit.\n\n**Integer minor units (A).** Compact, fast, supported everywhere, and exact for addition and subtraction. The meaning of the number depends on the currency exponent, which every reader, report and integration must apply: ISO 4217 lists 0 decimals for JPY, 2 for EUR and USD, 3 for KWD, BHD and several others. Anything smaller than a minor unit cannot be represented, so rates, accruals and unit prices need another type.\n\n**Decimal with a currency column (B).** Self-describing and able to hold sub-minor-unit values when the scale allows. The type does not know the currency, so the correct scale per currency is not enforced unless you enforce it, and values that differ only in scale (5.5 and 5.50) are a source of equality bugs.\n\n**True in both.**\n\n- An amount without its currency is not a monetary value. Store and transmit the currency with every amount.\n- Rounding is a business rule: mode, scale and the step at which it applies.\n- Conversion: compute at full precision, round **once** to the target currency\'s exponent, and store the source amount, the target amount and the rate that was used. Never recompute one side from the other later, because the round trip is lossy.\n- On the wire, use integer minor units or a decimal string plus the currency code.',
    productionImplications:
      'The expensive failures here are integration failures: a partner that assumes two decimals for every currency charges 100 times too much or too little in JPY, and the reverse error with three-decimal currencies is a factor of 10. Keep the exponent in one shared currency table, not in scattered constants, and test with at least one zero-decimal and one three-decimal currency. For a migration from implicit cents, make the unit explicit in the names (`amount_minor`, `currency`) before adding currencies. A `BIGINT` holds about 9.2 × 10^18 minor units, which is ample for single amounts but worth a check for aggregates in low-value currencies. Store the rate and both amounts of every conversion so that reports and refunds reproduce what the customer saw.',
    misconceptions: [
      {
        claim: 'Every currency has two decimal places.',
        correction: 'ISO 4217 defines 0 for JPY and KRW, 3 for KWD, BHD, OMR and others. Systems that hard-code 100 fail on exactly these.',
      },
      {
        claim: 'Storing integers means rounding problems are solved.',
        correction: 'Integers only make it impossible to store a fraction. Every multiplication by a rate or a percentage still needs an explicit rounding decision.',
      },
    ],
    modelAnswer:
      'Three of these are correct. With integer minor units the exponent is implicit, so the code has to look it up per currency: zero for yen, three for Kuwaiti dinar, and dividing by a hundred is simply wrong for both. Intermediate quantities, such as FX rates and daily accruals, need more precision than a minor unit in either design, so they get their own type or scale. And the wire format matters regardless of storage: a JSON number can end up as a double in the consumer, so I send minor units or a decimal string with the currency code. The false ones: integers do not remove the need for rounding rules, a NUMERIC column does not enforce the scale per currency, and a conversion round trip is lossy, a thousand yen can come back as nine hundred ninety-nine. I am comfortable with either representation as long as the currency travels with the amount and rounding is explicit.',
    followUps: [
      {
        prompt: 'A customer pays 100.00 USD for an invoice in EUR and is later refunded in full. Which amounts and rates do you store, and what do you refund?',
        difficulty: 'advanced',
        keyPoints: [
          'Store the charged amount and currency, the converted amount and currency, the rate, its source and timestamp',
          'The refund returns the original charged amount in the original currency; it is not recomputed from the converted amount at today\'s rate unless the contract says so',
          'The FX difference between the two dates is booked to a gain or loss account, not hidden',
          'Who bears FX risk on refunds is a product and legal decision that the system must make explicit',
        ],
      },
      {
        prompt: 'How would you migrate a production table from implicit cents to currency-aware minor units without downtime?',
        difficulty: 'expert',
        keyPoints: [
          'Expand and contract: add `currency` and a new explicitly named amount column, dual-write, backfill, switch reads, then drop the old column',
          'For existing rows the numeric value is unchanged if all were two-decimal currencies; the backfill mainly sets the currency',
          'Reconcile with control totals per currency before switching reads',
          'Version the API: consumers that assume cents must move to an explicit contract before any non-two-decimal currency is enabled',
        ],
      },
    ],
    prerequisites: ['Binary floating-point limits', 'Scale and precision of decimal types', 'ISO 4217 currency codes'],
    versions: [],
    references: [
      { title: 'ISO 4217 Currency codes (lists the minor unit per currency)', url: 'https://www.iso.org/iso-4217-currency-codes.html', kind: 'spec' },
      {
        title: 'java.util.Currency: getDefaultFractionDigits',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Currency.html',
        kind: 'official',
      },
      { title: 'PostgreSQL: Numeric types', url: 'https://www.postgresql.org/docs/current/datatype-numeric.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06', fingerprint: '8a98fab7b8b6923d', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Java SE 21 Currency Javadoc and an executed run (JPY 0, EUR 2, KWD 3 fraction digits; 1999/100 gives 19), PostgreSQL numeric documentation, RFC 8259 section 6.' },
  },
  {
    id: 'financial-precision-004',
    tags: ['ieee-754', 'python-float', 'round', 'python-decimal'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Five small float and Decimal checks in Python',
    prompt: 'What does this program print with CPython 3.11 or later? The five lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          from decimal import Decimal

          print(0.1 + 0.2 == 0.3)
          print(round(2.675, 2))
          print(round(2.5), round(3.5))
          print(Decimal(0.1) == Decimal("0.1"))
          print(sum([0.1] * 10))
        `,
        expectedOutput: 'False\n2.67\n2 4\nFalse\n0.9999999999999999\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`False`, `2.67`, `2 4`, `False`, `0.9999999999999999`',
        rationale:
          'Correct. Binary doubles cannot represent 0.1, 0.2, 0.3 or 2.675 exactly; `round` works on the stored binary value and breaks exact ties to even; `Decimal(0.1)` captures the binary value exactly; and ten additions of the inexact 0.1 accumulate error.',
      },
      {
        id: 'b',
        text: '`False`, `2.68`, `3 4`, `False`, `1.0`',
        rationale:
          'This assumes schoolbook rounding on exact decimal values. `round(2.5)` is 2 because Python rounds ties to even, and 2.675 is stored as slightly less than 2.675, so it rounds down.',
      },
      {
        id: 'c',
        text: '`False`, `2.68`, `2 4`, `True`, `0.9999999999999999`',
        rationale:
          'This assumes that `round` and the `Decimal` constructor see the decimal literal as written. Both see the binary double that the literal was converted to, which is not exactly 2.675 or 0.1.',
      },
      {
        id: 'd',
        text: '`False`, `2.67`, `3 4`, `False`, `0.9999999999999999`',
        rationale:
          'Everything except the third line is right. `round` with no digits argument returns an `int` and rounds an exact half to the even neighbour: 2.5 becomes 2 and 3.5 becomes 4.',
      },
    ],
    answer: 'a',
    explanation:
      'A Python `float` is an IEEE 754 binary64 double. Decimal fractions such as 0.1 have no finite binary representation, so the literal is converted to the nearest double.\n\n1. `0.1 + 0.2` is the double nearest to 0.30000000000000004, while the literal `0.3` is the double nearest to 0.29999999999999998. They differ, so the comparison is `False`.\n2. The literal `2.675` is stored as 2.67499999999999982236431605997495353221893310546875. `round` works on that value, which is below the halfway point, so it gives 2.67. The Python documentation of `round` uses this very example.\n3. For exact ties, `round` rounds to the even neighbour (banker\'s rounding): `round(2.5)` is 2, `round(3.5)` is 4.\n4. `Decimal(0.1)` converts the double **exactly**: 0.1000000000000000055511151231257827021181583404541015625. `Decimal("0.1")` is exactly one tenth. They are not equal.\n5. Each of the ten additions rounds to the nearest double, and the errors accumulate to 0.9999999999999999.\n\nFor money: construct `Decimal` from strings or integers, never from floats, and round with `quantize` and an explicit rounding mode.',
    productionImplications:
      'Each line corresponds to a real defect class: equality checks on computed amounts that fail on values that "look" equal; `round(x, 2)` on floats that rounds some half-cent values down; reports that expect half-up but get half-even from `round`; `Decimal(float_value)` that imports binary noise into an otherwise exact pipeline; and running sums that drift. Typical entry points are JSON parsers that produce floats by default (`json.loads(s, parse_float=Decimal)` avoids that), CSV readers and database drivers configured to return floats.',
    misconceptions: [
      {
        claim: '`round(x, 2)` rounds the decimal number you wrote half-up to two places.',
        correction: 'It rounds the binary double, which may sit just below or above the written value, and it breaks exact ties to even.',
      },
      {
        claim: 'Wrapping a float in `Decimal(...)` makes it exact.',
        correction: 'It makes the float\'s binary value exact, including its representation error. Construct from a string to get the decimal value you mean.',
      },
    ],
    modelAnswer:
      'False, 2.67, then 2 and 4, then False, then 0.9999999999999999. All five come from floats being binary doubles: 0.1 and 2.675 cannot be stored exactly, so 0.1 plus 0.2 is not the double for 0.3, and 2.675 is really a little below 2.675 and rounds down. round on an exact half goes to the even neighbour, so 2.5 gives 2. Decimal of the float 0.1 preserves the binary approximation exactly, so it differs from Decimal of the string. And summing 0.1 ten times accumulates rounding error. For money I construct Decimals from strings and round with quantize and an explicit rounding mode.',
    followUps: [
      {
        prompt: 'A service receives amounts as JSON numbers such as `{"amount": 19.99}`. How do you make sure they never pass through a float in Python and in Java?',
        difficulty: 'intermediate',
        keyPoints: [
          'Python: json.loads(text, parse_float=Decimal), or a schema library configured to parse decimals',
          'Java with Jackson: enable DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS or declare the field as BigDecimal',
          'Better: change the contract to integer minor units or a decimal string plus currency',
          'Add a test with a value such as 0.1 or 2.675 to prove the path is exact',
        ],
      },
      {
        prompt: 'Why can two machines running the same Python float code produce different totals, and when does that matter?',
        difficulty: 'advanced',
        keyPoints: [
          'Basic float operations are deterministic, but summation order matters: sum, math.fsum and NumPy pairwise summation give different results',
          'Parallel or vectorised reductions can change the order of additions between runs or library versions',
          'For booked amounts this is unacceptable; for analytics it is usually acceptable within a stated tolerance',
          'math.fsum gives a correctly rounded sum when float accuracy matters',
        ],
      },
    ],
    prerequisites: ['Binary representation of fractions', 'Rounding modes'],
    versions: [{ tech: 'Python', range: '3.x', note: 'round() has used round-half-to-even since Python 3.0.' }],
    references: [
      { title: 'Python tutorial: Floating-Point Arithmetic, Issues and Limitations', url: 'https://docs.python.org/3/tutorial/floatingpoint.html', kind: 'official' },
      { title: 'Python built-in functions: round', url: 'https://docs.python.org/3/library/functions.html#round', kind: 'official' },
      { title: 'decimal: Decimal objects', url: 'https://docs.python.org/3/library/decimal.html#decimal-objects', kind: 'official' },
    ],
    hints: ['Which number does the literal `2.675` really denote after conversion to binary?', 'How does Python\'s `round` treat an exact tie?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'financial-precision-005',
    tags: ['math-round', 'double', 'half-up', 'bigdecimal'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Rounding a double to cents by scaling with 100',
    prompt:
      'True or false: for every non-negative Java `double` amount below 1,000,000 that is written with at most three decimal places (such as `1.005` or `0.285`), the expression `Math.round(amount * 100) / 100.0` produces the same value as rounding the written decimal number half-up to two decimal places.',
    answer: false,
    explanation:
      'The statement is false. Two counterexamples, run on Java 17:\n\n- `1.005 * 100` is `100.49999999999999`, so `Math.round` gives 100 and the result is `1.0`. The written number 1.005 rounds half-up to **1.01**.\n- `0.285 * 100` is `28.499999999999996`, so the result is `0.28`, where half-up gives **0.29**.\n\nTwo separate errors combine:\n\n1. The literal is stored as the nearest double, which can be slightly below the written value (1.005 is stored as 1.00499999999999989…).\n2. The multiplication by 100 rounds again to the nearest double.\n\nA value that is exactly halfway in decimal can therefore land just below the half in binary, and `Math.round` (which rounds half up, towards positive infinity, on the binary value) goes down. Other values such as 2.675 happen to land on 267.5 after the multiplication and round "correctly", which is why tests with a few examples pass.\n\nThe reliable way is decimal arithmetic: `new BigDecimal("1.005").setScale(2, RoundingMode.HALF_UP)` is 1.01. If the input is already a `double`, `BigDecimal.valueOf(amount)` uses `Double.toString`, the shortest decimal string that maps back to the same double, which recovers "1.005" before rounding.',
    productionImplications:
      'This pattern is common in code that "just needs to show cents" and then quietly ends up in invoices, refunds and exports. The errors are a cent on specific values, systematically in one direction, and they produce reconciliation breaks against systems that round in decimal. Search the code base for `Math.round(` combined with `* 100` and for `String.format("%.2f", ...)` on amounts; replace them with `BigDecimal` and an explicit `RoundingMode`, and keep amounts out of `double` in the first place.',
    misconceptions: [
      {
        claim: 'Scaling by 100, rounding to an integer and scaling back is an exact way to round to cents.',
        correction: 'Both the stored value and the product are binary approximations, so values that are exactly halfway in decimal can round the wrong way.',
      },
      {
        claim: 'Only very large or very small amounts suffer from floating-point error.',
        correction: 'Ordinary amounts such as 1.005 and 0.285 already round wrongly. The problem is representation of decimal fractions, not magnitude.',
      },
    ],
    modelAnswer:
      'False. One point zero zero five times a hundred is 100.49999999999999 as a double, so Math.round gives a hundred and the result is 1.0, while the decimal number rounds half-up to 1.01. The same happens with 0.285. The literal is already stored slightly below its written value, and the multiplication rounds again, so exact decimal halves can land just under the half. For money I round in decimal: BigDecimal from a string, or BigDecimal.valueOf from a double, then setScale with an explicit rounding mode.',
    followUps: [
      {
        prompt: 'Why does `BigDecimal.valueOf(1.005)` give 1.005 while `new BigDecimal(1.005)` gives a long tail of digits?',
        difficulty: 'intermediate',
        keyPoints: [
          'new BigDecimal(double) converts the exact binary value of the double',
          'BigDecimal.valueOf(double) goes through Double.toString, the shortest decimal that round-trips to the same double',
          'valueOf therefore recovers the literal for values that were written with few digits',
          'It does not repair values that were produced by arithmetic in double, such as 0.1 + 0.2',
        ],
      },
      {
        prompt: 'A front end in JavaScript computes a basket total and the back end recomputes it with `BigDecimal`. Totals differ by a cent for some baskets. How do you fix the design?',
        difficulty: 'advanced',
        keyPoints: [
          'JavaScript numbers are doubles, so the front end has the same rounding defects',
          'Make the back end the single source of truth for amounts; the front end displays what it receives',
          'If the front end must calculate, use integer minor units or a decimal library and the same rounding rules, tested with shared fixtures',
          'Never accept a client-computed total as the amount to charge',
        ],
      },
    ],
    prerequisites: ['Binary floating point', 'Rounding modes'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      { title: 'Math.round(double) (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html#round(double)', kind: 'official' },
      { title: 'BigDecimal.valueOf(double) (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html#valueOf(double)', kind: 'official' },
      {
        title: 'David Goldberg: What Every Computer Scientist Should Know About Floating-Point Arithmetic',
        url: 'https://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html',
        kind: 'paper',
      },
    ],
    hints: ['Try `1.005 * 100` in your head as a double: is it exactly 100.5?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'financial-precision-006',
    tags: ['bigdecimal', 'scale', 'striptrailingzeros', 'divide', 'serialization'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Scale after multiply, divide and stripTrailingZeros',
    prompt: 'An invoicing service computes VAT with `BigDecimal`. What does this program print? The five lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.math.BigDecimal;
          import java.math.RoundingMode;

          public class Invoice {
              public static void main(String[] args) {
                  BigDecimal unitPrice = new BigDecimal("19.99");
                  BigDecimal quantity = new BigDecimal("3");
                  BigDecimal vatRate = new BigDecimal("0.20");

                  BigDecimal net = unitPrice.multiply(quantity);
                  BigDecimal vat = net.multiply(vatRate);

                  System.out.println(vat);
                  System.out.println(vat.setScale(2, RoundingMode.HALF_EVEN));
                  System.out.println(new BigDecimal("10.00").divide(new BigDecimal("4")));
                  System.out.println(new BigDecimal("100.00").stripTrailingZeros());
                  System.out.println(new BigDecimal("100.00").stripTrailingZeros().toPlainString());
              }
          }
        `,
        expectedOutput: '11.9940\n11.99\n2.50\n1E+2\n100\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`11.9940`, `11.99`, `2.50`, `1E+2`, `100`',
        rationale:
          'Correct. The scale of a product is the sum of the operands\' scales (2 + 0 + 2 = 4); exact division uses the preferred scale 2 − 0 = 2; `stripTrailingZeros` turns 100.00 into unscaled value 1 with scale −2, which `toString` prints in scientific notation and `toPlainString` does not.',
      },
      {
        id: 'b',
        text: '`11.994`, `11.99`, `2.5`, `100`, `100`',
        rationale:
          'This assumes `BigDecimal` normalises its results. It keeps the scale the arithmetic rules produce, so trailing zeros remain, and `toString` uses exponent notation for a negative scale.',
      },
      {
        id: 'c',
        text: '`11.99`, `11.99`, `2.50`, `1E+2`, `100`',
        rationale:
          '`multiply` does not keep the scale of the left operand. The exact product of 59.97 and 0.20 has scale 4, so nothing is rounded before the explicit `setScale`.',
      },
      {
        id: 'd',
        text: '`11.9940`, `11.99`, then an `ArithmeticException` from `divide`',
        rationale:
          '`divide(BigDecimal)` without a rounding mode only throws when the exact quotient has a non-terminating decimal expansion. 10.00 / 4 is exactly 2.5, so it succeeds.',
      },
      {
        id: 'e',
        text: '`11.9940`, `11.99`, `2.5`, `100`, `100`',
        rationale:
          'The multiplications are right, but an exact quotient is returned with the preferred scale `this.scale() - divisor.scale()` when possible, here 2, so 2.50; and a stripped 100.00 has a negative scale, which `toString` prints as 1E+2.',
      },
    ],
    answer: 'a',
    explanation:
      'A `BigDecimal` is an unscaled integer and a scale; its value is unscaled × 10^−scale. The arithmetic methods define the scale of each result precisely.\n\n- **`multiply`**: exact, with scale = sum of the scales. 19.99 (scale 2) × 3 (scale 0) = 59.97 (scale 2); × 0.20 (scale 2) = **11.9940** (scale 4). Nothing is rounded.\n- **`setScale(2, HALF_EVEN)`**: 11.9940 → **11.99**.\n- **`divide(BigDecimal)`** without a `MathContext`: returns the exact quotient; if it exists, its scale is the *preferred scale* `this.scale() − divisor.scale()` = 2 − 0 = 2, increased only if more digits are needed. So **2.50**. If the quotient does not terminate (10 / 3), it throws `ArithmeticException`.\n- **`stripTrailingZeros`**: removes trailing zeros from the unscaled value, so 100.00 (10000, scale 2) becomes (1, scale −2). `toString` prints a negative scale in scientific notation: **1E+2**. `toPlainString` never uses an exponent: **100**.',
    productionImplications:
      'Scale leaks into every boundary. An unrounded VAT of 11.9940 written to a `NUMERIC(19,2)` column is rounded by the database with its own rule, or rejected, depending on the driver and the database. `stripTrailingZeros` used to "clean up" amounts turns 100.00 into `1E+2` in JSON, CSV files and log lines, which breaks parsers and confuses people. Fix the scale explicitly at the points where amounts leave the calculation (`setScale(currencyExponent, mode)`), serialise with `toPlainString`, and treat scale as part of the domain rule, not as formatting.',
    misconceptions: [
      {
        claim: '`BigDecimal` arithmetic keeps the scale of the left operand, like a fixed-point type.',
        correction: '`add` and `subtract` use the larger scale, `multiply` the sum of scales, and `divide` a preferred scale or what the exact quotient needs. Fix the scale explicitly where it matters.',
      },
      {
        claim: '`stripTrailingZeros()` is a harmless way to normalise an amount for display.',
        correction: 'It can produce a negative scale, which `toString` prints in scientific notation. Use `toPlainString` for output, or set the scale to the currency exponent.',
      },
    ],
    modelAnswer:
      'It prints 11.9940, 11.99, 2.50, 1E+2 and 100. multiply is exact and its scale is the sum of the scales, so two plus zero plus two gives four decimals. setScale then rounds to cents. divide without a rounding mode returns the exact quotient with the preferred scale, the dividend\'s scale minus the divisor\'s, so 2.50; it would only throw for a non-terminating result like ten divided by three. stripTrailingZeros on 100.00 gives unscaled one with scale minus two, which toString prints in scientific notation, while toPlainString prints 100. In practice I set the scale explicitly at every boundary and serialise with toPlainString.',
    followUps: [
      {
        prompt: 'What does `new BigDecimal("2.50").equals(new BigDecimal("2.5"))` return, and how does that affect a `HashSet<BigDecimal>` of amounts?',
        difficulty: 'intermediate',
        keyPoints: [
          'false: equals compares value and scale',
          'hashCode also depends on the scale, so a HashSet keeps 2.50 and 2.5 as different elements',
          'compareTo returns 0, so a TreeSet keeps only one',
          'Normalise the scale (setScale to the currency exponent) before using amounts as keys',
        ],
      },
      {
        prompt: 'A calculation divides an amount by 3 and multiplies the result by 3 again. Design the rounding so that the final amount is predictable and auditable.',
        difficulty: 'advanced',
        keyPoints: [
          'divide needs an explicit scale and rounding mode or a MathContext; choose an intermediate scale well above the currency exponent',
          'Round to the currency exponent once, at the defined business step, not after each operation',
          'Reordering (multiply first, divide last) often avoids the intermediate rounding entirely',
          'Record the rule (intermediate precision, mode, step) as a versioned part of the calculation',
        ],
      },
    ],
    prerequisites: ['BigDecimal unscaled value and scale', 'Rounding modes'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      { title: 'BigDecimal (Java SE 21 API): scale of arithmetic results', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html', kind: 'official' },
      {
        title: 'BigDecimal.stripTrailingZeros (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html#stripTrailingZeros()',
        kind: 'official',
      },
    ],
    hints: ['What is the scale of a product of two `BigDecimal` values?', 'How does `toString` print a `BigDecimal` with a negative scale?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'financial-precision-007',
    tags: ['floating-point', 'risk-models', 'system-boundaries', 'reproducibility', 'design-review'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Where binary floating point is acceptable in a financial system',
    prompt:
      'In a design review for a fictional lending platform, a data scientist argues that the new pricing service should use `double` throughout, because the risk model is written with NumPy and "BigDecimal is slow". The payments team insists that no amount may ever pass through a `double`. You are asked to settle it.\n\nWhere in a financial system is binary floating point acceptable, where is it not, and how do you design the boundary between the two?',
    rubric: [
      { id: 'booked-vs-estimated', text: 'Distinguishes amounts that are booked, paid, displayed or reconciled (must be exact decimal) from model outputs such as probabilities, scores and risk estimates (approximations by nature)', weight: 3, level: 'must' },
      { id: 'why-double-fails', text: 'Explains concretely why double fails for booked amounts: decimal fractions are not representable, rounding goes the wrong way on halves, sums drift, and results must match other parties exactly', weight: 2, level: 'must' },
      { id: 'boundary', text: 'Designs an explicit boundary: the model output becomes money at one place, converted with a defined scale and rounding mode (for example via a decimal string or BigDecimal.valueOf), validated and stored as decimal', weight: 3, level: 'must' },
      { id: 'price-as-decision', text: 'Treats the quoted price or rate as a decision that is stored with its inputs and model version, so the booked figure never depends on recomputing the model', weight: 2, level: 'senior' },
      { id: 'determinism', text: 'Discusses reproducibility of floating-point results: summation order, parallel or vectorised reductions, library versions, and that Java double arithmetic is strict since Java 17 while math library functions may still differ from StrictMath', weight: 2, level: 'senior' },
      { id: 'performance', text: 'Answers the performance claim with measurement and proportion: decimal cost matters in hot numeric loops, rarely in booking paths, and can be contained by using long minor units or decimal only at the boundary', weight: 2, level: 'senior' },
      { id: 'testing', text: 'Proposes tests at the boundary: tolerance-based tests for the model, exact tests for amounts, golden cases with half-cent values', weight: 1, level: 'staff' },
      { id: 'resolution', text: 'Resolves the disagreement with a written rule both teams can apply, rather than declaring one side right', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Says double is fine for amounts as long as the result is rounded at the end',
      'Bans floating point everywhere, including in statistical models, without considering cost or purpose',
      'Recomputes a booked price later from the model instead of storing the quoted value',
      'Compares computed doubles for equality in tests of monetary results',
    ],
    explanation:
      'The rubric lists signals of a strong answer; the exact boundary is a design choice.\n\n**Two kinds of numbers.** A booked amount is a fact that must match other parties to the cent: the bank, the customer statement, the general ledger, the tax authority. It needs exact decimal arithmetic with stated scale and rounding. A model output, such as a probability of default, a risk score or a volatility estimate, is an approximation whose own uncertainty is many orders of magnitude larger than double rounding error; doubles, NumPy and GPUs are the right tools there.\n\n**The boundary.** The dangerous moment is when an estimate becomes money, for example when a model\'s rate becomes the rate on a loan offer. Make that one explicit step:\n\n1. Round the model output to the precision the product defines (for example a rate to 4 decimal places of a percent) with a defined mode, converting through a decimal representation (`BigDecimal.valueOf(double)` or `Decimal(str(x))`), never through `new BigDecimal(double)` or `Decimal(float)`.\n2. Validate it (bounds, sanity against the previous quote).\n3. Store the quoted value as decimal together with the model version and inputs. From then on, every calculation uses the stored decimal.\n\n**Reproducibility.** Since Java 17 (JEP 306) all `double` arithmetic is strict IEEE 754, so basic operations are reproducible across platforms; `Math` functions may still differ from `StrictMath`. Summation order is the bigger issue in practice: parallel streams, NumPy\'s pairwise summation and vectorised code can produce different last digits from a naive loop, and library upgrades can change them. That is acceptable for a model with a tolerance, and one more reason not to recompute a booked number from the model.\n\n**Performance.** `BigDecimal` is slower than `double`, but booking paths are dominated by I/O. Where volume is real (end-of-day accrual over millions of accounts), `long` minor units or decimal with a fixed scale are fast enough; measure before deciding.',
    productionImplications:
      'Mixing the two worlds without a boundary produces the hardest defects to explain: an offer shown to a customer at one rate and booked at a rate that differs in the last digit, reconciliation breaks of a cent that cannot be reproduced because the model was recomputed with a newer library, and regulators asking how a booked figure was derived. A written rule ("models may use floating point; values cross into money only through the quoting step, rounded with rule X and stored with model version Y") lets both teams work in their natural tools and gives auditors a single place to look.',
    misconceptions: [
      {
        claim: 'Using double is acceptable for money if you round to cents at the end.',
        correction: 'Rounding a binary value can go the wrong way on decimal halves: the double nearest to 2.675 is slightly below it, so Python\'s `round(2.675, 2)` gives 2.67 where half-up on the decimal gives 2.68. Intermediate sums also drift (ten additions of 0.1 give 0.9999999999999999). Final rounding cannot recover information that was never represented.',
      },
      {
        claim: 'Financial systems must never use floating point anywhere.',
        correction: 'Risk models, pricing analytics and statistics routinely use floating point. The requirement is exactness for booked amounts and a controlled conversion at the boundary.',
      },
    ],
    modelAnswer:
      'I would separate two kinds of numbers. Booked amounts, anything that is paid, shown on a statement or reconciled with another party, must be exact decimal with a stated scale and rounding rule, because doubles cannot represent decimal fractions, round halves the wrong way and drift in sums, and a cent of difference is a reconciliation break. Model outputs, like a probability of default or a risk score, are estimates, and floating point is the right tool for them; the model\'s own uncertainty dwarfs the rounding error.\n\nThe important part is the boundary. There should be exactly one place where a model output becomes money, the quoting step. There the value is rounded to the product\'s precision with a defined mode, converted through a decimal representation, validated, and stored as a decimal together with the model version and inputs. After that, nothing recomputes it from the model.\n\nOn reproducibility, Java double arithmetic is strict since Java 17, but summation order in parallel or vectorised code changes the last digits, which is fine for the model and another reason never to rebuild a booked price from it. On speed, I would ask for a measurement; booking paths are dominated by I/O, and where volume matters, long minor units are fast. Then I would write the rule down so both teams can apply it.',
    followUps: [
      {
        prompt: 'The model returns a rate of `0.0724999999999` as a double, and the product quotes rates to two decimal places of a percent. What rate is offered, and how do you make sure the customer sees and is charged the same rate?',
        difficulty: 'advanced',
        keyPoints: [
          'Define the rounding rule explicitly; at four decimal places 0.0724999999999 becomes 0.0725 under any round-to-nearest mode (it is not a tie), and 0.0724 under truncation',
          'Convert through a decimal representation and round once with that rule',
          'Store the quoted decimal rate with a quote id, model version and inputs; display and booking both read the stored value',
          'Never recompute the rate at booking time, and expire quotes after a defined period',
        ],
        modelAnswer:
          'First the product has to define the rule. Two decimal places of a percent means four decimal places as a fraction, so with any round-to-nearest mode the value 0.0724999999999 becomes 0.0725, and with truncation it would be 0.0724; that choice cannot be left to whatever the code happens to do. I convert the double through its decimal representation, round once with the defined mode, and store the result as a decimal with a quote id, the model version and the inputs. The screen and the booking both read that stored rate, the booking never calls the model again, and the quote expires after a set time so a stale rate cannot be booked.',
      },
      {
        prompt: 'How would you test the pricing service so that model changes and money rules are each checked appropriately?',
        difficulty: 'advanced',
        keyPoints: [
          'Model tests compare against reference outputs with an explicit tolerance and track drift across library versions',
          'Boundary tests are exact: given a double output, the quoted decimal must equal a specific value, including half-way and near-half-way cases',
          'Downstream amount calculations are tested exactly with golden cases',
          'A regression suite replays historical quotes to confirm stored values are used, not recomputed',
        ],
        modelAnswer:
          'I would test the two sides differently. The model gets tolerance-based tests against reference outputs, and I would track how those outputs drift when NumPy or the JVM is upgraded. The boundary gets exact tests: for a given double, the quoted decimal must be exactly a specific value, with cases right at and just below a rounding half. Everything downstream, interest, fees, schedules, is tested exactly with golden cases. And a replay test takes historical quotes and confirms that booking uses the stored value and gives the same amounts, which catches anyone who starts recomputing from the model.',
      },
    ],
    prerequisites: ['Binary floating point limits', 'BigDecimal and Decimal', 'Rounding rules'],
    versions: [
      { tech: 'Java', range: '17+', note: 'JEP 306 made all floating-point operations strict; Math functions may still differ from StrictMath.' },
    ],
    references: [
      { title: 'JEP 306: Restore Always-Strict Floating-Point Semantics', url: 'https://openjdk.org/jeps/306', kind: 'spec', locator: 'Summary; delivered in Java 17' },
      {
        title: 'David Goldberg: What Every Computer Scientist Should Know About Floating-Point Arithmetic',
        url: 'https://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html',
        kind: 'paper',
      },
      { title: 'Python tutorial: Floating-Point Arithmetic, Issues and Limitations', url: 'https://docs.python.org/3/tutorial/floatingpoint.html', kind: 'official' },
      { title: 'java.lang.Math (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html', kind: 'official', locator: 'Class description: Math results are not defined to be bit-for-bit the same as StrictMath' },
      { title: 'NumPy: numpy.sum', url: 'https://numpy.org/doc/stable/reference/generated/numpy.sum.html', kind: 'official', locator: 'Notes: partial pairwise summation, and when it applies' },
      { title: 'java.math.RoundingMode (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/RoundingMode.html', kind: 'official', locator: 'HALF_UP and HALF_EVEN' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions'], limitations: 'Java 17 strictness, Math, NumPy summation and rounding statements read in primary documentation and checked by running Java and Python. Relative BigDecimal and double performance was not measured; design judgement was read for balance.', fingerprint: '38be943343c7922a' },
  },
  {
    id: 'financial-precision-008',
    tags: ['bigdecimal', 'unscaled-value', 'scale', 'precision'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Unscaled value, scale and precision of three decimals',
    prompt:
      'What does this Java 17 program print? For each `BigDecimal` it prints the unscaled value, the scale and the precision, separated by spaces.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.math.BigDecimal;

          public class Digits {
              public static void main(String[] args) {
                  BigDecimal[] values = {
                      new BigDecimal("0.10"),
                      new BigDecimal("123.4500"),
                      new BigDecimal("1.2E3"),
                  };
                  for (BigDecimal v : values) {
                      System.out.println(v.unscaledValue() + " " + v.scale() + " " + v.precision());
                  }
              }
          }
        `,
        expectedOutput: '10 2 2\n1234500 4 7\n12 -2 2\n',
      },
    ],
    options: [
      {
        id: 'trimmed',
        text: '`1 1 1`, `12345 2 5`, `12 -2 2`',
        rationale:
          'This drops trailing zeros. A `BigDecimal` keeps the scale it was given: `0.10` has two digits after the point, so its unscaled value is 10, not 1.',
      },
      {
        id: 'swapped',
        text: '`10 2 2`, `1234500 7 4`, `12 2 2`',
        rationale:
          'This swaps scale and precision on the second line and ignores the sign of the third scale. Scale is the number of digits to the right of the point, here 4, and precision is the number of digits of the unscaled value, here 7. `1.2E3` has scale -2.',
      },
      {
        id: 'expanded',
        text: '`10 2 2`, `1234500 4 7`, `1200 0 4`',
        rationale:
          'This expands the exponent form as if it had been written 1200. `new BigDecimal("1.2E3")` keeps the unscaled value 12 with scale -2, which means 12 times ten to the power 2. Its value equals 1200 but its representation differs.',
      },
      {
        id: 'correct',
        text: '`10 2 2`, `1234500 4 7`, `12 -2 2`',
        rationale:
          'Correct. Each value is unscaledValue times ten to the power of minus the scale: 10 x 10^-2 = 0.10, 1234500 x 10^-4 = 123.4500 and 12 x 10^2 = 1200. The precision is the number of digits of the unscaled value: 2, 7 and 2.',
      },
    ],
    answer: 'correct',
    explanation:
      'A `BigDecimal` is an arbitrary-size integer, the **unscaled value**, and a 32-bit **scale**. The value is `unscaledValue × 10^(-scale)`. A positive scale counts digits right of the decimal point; a negative scale multiplies by a power of ten. The **precision** is the number of digits in the unscaled value.\n\nThe program shows each in turn: `0.10` is 10 with scale 2, `123.4500` is 1234500 with scale 4 (the trailing zeros are kept), and `1.2E3` is 12 with scale -2.\n\nThis is also why a decimal type can hold 0.10 exactly: the value is stored as the integer 10 and a power of ten, with no binary fraction involved. A `double` stores a binary fraction, and 0.1 has no finite binary expansion, so the closest double is slightly off. The Javadoc notes that `new BigDecimal(0.1)` is therefore not exactly 0.1, while the string constructor is.',
    productionImplications:
      'Scale is part of what a decimal carries, and it is a place where systems disagree: `0.10` and `0.1` hold the same value but different scales, which matters when you print, serialise, hash or compare with `equals`. SQL databases have the same pair: in PostgreSQL, `NUMERIC(12, 2)` declares precision 12 (total significant digits) and scale 2 (digits after the decimal point). Choosing the scale of money explicitly, rather than inheriting it from the input, avoids surprises.',
    misconceptions: [
      {
        claim: 'A BigDecimal drops trailing zeros, so 0.10 and 0.1 are the same representation.',
        correction:
          'They are equal in value but have different scales (2 and 1), because the scale given at construction is kept.',
      },
      {
        claim: 'Precision means the number of digits after the decimal point.',
        correction: 'That is the scale. Precision is the number of digits in the unscaled value.',
      },
    ],
    modelAnswer:
      'A BigDecimal is an integer unscaled value and a scale, and its value is the unscaled value times ten to the minus scale. Scale is the number of digits after the point, and it can be negative. Precision is the number of digits in the unscaled value. So 0.10 is 10 with scale 2 and precision 2, 123.4500 is 1234500 with scale 4 and precision 7, and 1.2E3 is 12 with scale -2. Because the value is an integer and a power of ten, 0.10 is held exactly, where a double has to approximate it in binary.',
    followUps: [
      {
        prompt:
          'Why does `new BigDecimal(0.1)` not equal `new BigDecimal("0.1")`, and how would you create a BigDecimal from a double you cannot avoid?',
        difficulty: 'intermediate',
        keyPoints: [
          'The double 0.1 is already an approximation, and the constructor copies its exact binary value',
          'The string constructor reads the decimal digits as written',
          '`BigDecimal.valueOf(double)` uses the canonical string of the double, which gives 0.1',
        ],
      },
    ],
    prerequisites: ['Integers and powers of ten', 'Binary floating point'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title:
          'BigDecimal (Java SE 17 API): unscaled value, scale, precision() and the notes on the double constructor',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/BigDecimal.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Numeric Types (precision and scale of NUMERIC)',
        url: 'https://www.postgresql.org/docs/16/datatype-numeric.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'],
      fingerprint: '3d7d2a7c6bdc53a5',
      limitations:
        'The output was run on Java 17 by the author and on Java 21 by the reviewer. Definitions checked against the BigDecimal Javadoc and the PostgreSQL 16 numeric types page. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
])
