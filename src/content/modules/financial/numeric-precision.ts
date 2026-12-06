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
        text: 'Under A, code must look up the number of decimals for each currency (0 for JPY, 2 for EUR, 3 for KWD); a fixed division by 100 misstates JPY and KWD amounts.',
        rationale:
          'Correct. An integer of minor units means nothing without the currency exponent from ISO 4217. With a fixed factor of 100, 5000 yen would display as 50.00 and 1.500 dinar as 15.00.',
      },
      {
        id: 'no-rounding',
        text: 'Under A, no rounding rule is needed any more, because integer arithmetic is exact.',
        rationale:
          'Incorrect. Addition and subtraction are exact, but percentages, interest, FX rates and splits produce fractions of a minor unit. A rounding rule is still needed, and integer division truncates silently if none is chosen.',
      },
      {
        id: 'db-enforces',
        text: 'Under B, the column type by itself guarantees that each amount has the right number of decimals for its currency.',
        rationale:
          'Incorrect. `NUMERIC(19,4)` accepts 10.5 for JPY and 1.2345 for EUR. The scale per currency has to be enforced by the application or by a check constraint that involves the currency.',
      },
      {
        id: 'intermediate',
        text: 'Under either proposal, intermediate quantities such as FX rates and daily accrued interest need more decimals than the currency\'s minor unit, so they need their own, explicitly chosen precision.',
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
        text: 'Under either proposal, an amount sent as a JSON number with decimals can be parsed into binary floating point by a consumer; integer minor units or a decimal string avoid that.',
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
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
