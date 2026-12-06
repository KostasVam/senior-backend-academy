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
              'The double constructor captures the binary approximation of the literal: 0.037499999999999998667732370449812151491641998291015625. The error then flows into every fee.',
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
])
