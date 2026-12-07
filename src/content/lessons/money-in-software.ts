import { defineLessons } from '../define'

/**
 * Lesson for the money family (Part 4, P4.5). Every practice step reuses an existing,
 * mapped item. All numbers shown were produced by running Python 3.11 and Java 17.
 */
export default defineLessons([
  {
    id: 'money-in-software',
    title: 'Representing and computing money',
    objectives: [
      { concept: 'floating-point', objective: 'fp-error' },
      { concept: 'floating-point', objective: 'fp-money-defects' },
      { concept: 'decimal-arithmetic', objective: 'da-operations' },
      { concept: 'rounding-modes', objective: 'rm-define' },
      { concept: 'rounding-modes', objective: 'rm-allocate' },
      { concept: 'money-representation', objective: 'mr-minor-units' },
    ],
    level: 2,
    prerequisites: ['binary-representation'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['binary-representation'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: small float and Decimal surprises',
        items: [{ kind: 'question', id: 'financial-precision-004' }],
      },
      {
        id: 'how-money-works',
        type: 'explanation',
        title: 'Why money needs exact decimals, and how to round and split it',
        depths: {
          refresher: [
            '- A binary `double` cannot store most decimal fractions. `0.1` is stored as a nearby binary value, so `0.1 + 0.2 != 0.3`.',
            '- Money needs exact values. Use a **decimal type** (Java `BigDecimal`, Python `Decimal`, SQL `NUMERIC`) or **integer minor units** (cents).',
            '- Build decimals from **strings**, not from doubles. `new BigDecimal("0.1")` is exact; `new BigDecimal(0.1)` copies the binary error.',
            '- A decimal is an integer plus a **scale** (digits after the point). `0.10` and `0.1` are equal in value but have different scales: use `compareTo`, not `equals`, in Java.',
            '- Rounding needs a named **mode** and a defined place to happen. `HALF_UP` sends ties away from zero. `HALF_EVEN` sends ties to the even neighbour.',
            '- Splitting an amount must keep the **invariant**: the parts sum to the whole. Split in integer cents and hand out the leftover cents.',
          ].join('\n'),
          foundational: [
            'Software stores numbers in a fixed number of bits. A `double` stores a number in **binary**: a sign, an exponent and a binary fraction. A binary fraction can only add up powers of two: 1/2, 1/4, 1/8 and so on. A decimal fraction such as 0.1 (one tenth) cannot be written that way with a finite number of terms, in the same way that one third cannot be written with a finite number of decimal digits.',
            '',
            'So the program stores the nearest value it can. That value is very close to 0.1 but not equal to it. Each operation can add a little more error. The result is that `0.1 + 0.2` gives `0.30000000000000004` and `0.1 + 0.2 == 0.3` is false. Errors of this size are harmless in a physics model. They are not harmless in an invoice, because a customer, a bank and an auditor all expect the same exact cent.',
            '',
            'There are two exact ways to represent money:',
            '',
            '- **A decimal type.** It stores an integer, the **unscaled value**, and a **scale**, the number of digits after the decimal point. `19.99` is unscaled value 1999 with scale 2. Base-10 fractions such as 0.10 are exact. Java has `BigDecimal`, Python has `Decimal`, SQL has `NUMERIC(p, s)`.',
            '- **Integer minor units.** Store `1999` cents instead of `19.99`. Integer addition is exact. The number of minor-unit digits depends on the currency: 2 for EUR, 0 for JPY, 3 for KWD (ISO 4217). An integer of minor units means nothing without its currency.',
            '',
            'Some calculations still produce fractions of a cent: a percentage fee, interest, an exchange rate, a split into three. These need **rounding**. A **rounding mode** says what to do with a value that sits exactly halfway between two neighbours (a **tie**):',
            '',
            '- `HALF_UP` rounds a tie away from zero: 0.125 becomes 0.13.',
            '- `HALF_EVEN` (also called banker’s rounding) rounds a tie to the neighbour whose last digit is even: 0.125 becomes 0.12 and 0.135 becomes 0.14. Over many different values, ties go up about as often as down, so the total does not drift in one direction.',
            '',
            'Finally, rounding must never break an **invariant**, a rule that must hold after every operation. For a split, the invariant is that the parts add up to the whole. If you round each of three equal shares of 100.00 independently, you get 33.33 three times, which is 99.99. One cent has disappeared. The fix is to split in integer cents, round down, and give the leftover cents out by a fixed rule.',
          ].join('\n'),
          mechanism: [
            '**Binary64.** An IEEE 754 `double` has 1 sign bit, 11 exponent bits and 52 fraction bits (a 53-bit significand with the leading bit implied). A fraction has a finite binary expansion only if its denominator, in lowest terms, is a power of two. 1/10 has a factor of 5 in the denominator, so it has none. The literal `0.1` is converted to the nearest double, whose exact value is 0.1000000000000000055511151231257827021181583404541015625. Both Java (`new BigDecimal(0.1)`) and Python (`Decimal(0.1)`) print that value exactly when asked to convert the double without rounding.',
            '',
            '**Decimal types.** A `BigDecimal` is an unscaled integer and a scale; the value is unscaled × 10^(−scale). The scale of a sum is the larger of the operand scales; the scale of a product is the sum of the operand scales. `divide(BigDecimal)` without a rounding mode returns the exact quotient and throws `ArithmeticException` if the quotient has no finite decimal expansion, such as 1/3. `equals` compares unscaled value **and** scale, so `new BigDecimal("0.10").equals(new BigDecimal("0.1"))` is `false`, while `compareTo` returns 0.',
            '',
            'Python’s `Decimal` is decimal floating point. Construction from a string is exact, but the result of an arithmetic operation is rounded to the **context precision**, a number of significant digits, not a number of decimal places. A context precision that is too small rounds silently.',
            '',
            '**Rounding.** `RoundingMode.HALF_UP` rounds toward the nearest neighbour and, for a tie, away from zero: 0.125 gives 0.13 and −0.125 gives −0.13. `HALF_EVEN` rounds a tie to the even neighbour: 0.125 gives 0.12, 0.135 gives 0.14, −0.125 gives −0.12. A value that is not a tie, such as 0.1249, gives 0.12 in both. Ties only occur when the value is exact, which is another reason to avoid doubles: a double near a decimal tie is usually just above or just below it.',
            '',
            '**Largest remainder allocation.** To split `total` minor units by integer weights *w[i]* with sum *W*:',
            '',
            '1. Compute each share rounded down: `total * w[i] // W`.',
            '2. The leftover is `total` minus the sum of those shares. It is always smaller than the number of parts.',
            '3. Give one extra minor unit to each of the parts with the largest fractional part, `total * w[i] % W`. Break ties by a fixed rule, such as the earlier position.',
            '',
            'Two properties then hold for every input: the shares sum exactly to `total`, and each share is within one minor unit of its exact proportional share. These are the properties worth testing.',
          ].join('\n'),
          production: [
            '- **Find the doubles.** In review, look for `double` or `float` for money, `Math.round(x * 100) / 100.0`, `String.format("%.2f", amount)` on amounts, and `REAL` or `FLOAT` columns. These produce cent-level differences on specific values, such as 1.005, that tests with a few examples miss.',
            '- **Construct decimals from strings or integers.** In Java use `new BigDecimal("0.0375")` or `BigDecimal.valueOf(long, scale)`. `BigDecimal.valueOf(double)` goes through `Double.toString`, which avoids the binary error only when the double came from a short decimal literal. In Python pass a string to `Decimal`.',
            '- **Store exact, with the currency.** Use `NUMERIC(p, s)` or integer minor units, together with a currency code. `NUMERIC(19,4)` does not by itself enforce 2 decimals for EUR or 0 for JPY; check this in the application or in a constraint.',
            '- **Compare by value.** Use `compareTo` for `BigDecimal` equality. Do not use `equals`, and do not use a `BigDecimal` as a hash key unless the scale is normalised.',
            '- **Name the rounding mode, and round at a defined place.** Pick the mode from the contract. Keep unrounded intermediate values and round once when an amount is posted, rather than after every step. Rounding a daily accrual 30 times can post a different total than rounding the monthly sum once.',
            '- **Integer minor units need a rounding rule too.** Percentages, interest, exchange rates and splits all produce fractions of a minor unit. Integer division truncates silently if no rule is chosen. Rates and accruals need more decimals than the currency’s minor unit.',
            '- **Keep the invariant visible.** Allocate by the largest remainder method, record which rule gave out the odd cents, and test the properties: shares sum to the total; each share is within one minor unit of its exact share; zero weights get zero.',
            '- **Do not hide binary floating point inside conversions.** Reading a JSON number into a `double` already loses the exact decimal. Serialise amounts as strings or integer minor units, with the currency.',
          ].join('\n'),
        },
        simplifications: [
          'Binary64 is described by its field widths and one example value; subnormal numbers, rounding of the stored value and NaN are left out.',
          'Python’s `Decimal` context also has a rounding mode and traps, which are not covered; only precision is mentioned.',
          'Only HALF_UP and HALF_EVEN are compared in detail. DOWN, FLOOR, CEILING and UP are not.',
          'Allocation is shown for non-negative amounts and non-negative integer weights.',
        ],
      },
      {
        id: 'rounding-table',
        type: 'diagram',
        title: 'The same values rounded to cents in two modes',
        purpose:
          'Notice that the two modes agree on every value that is not a tie, and also on 0.135, where the even neighbour is the upper one. They differ only on ties whose lower neighbour is even: 0.025, 0.125 and 0.145 (HALF_EVEN goes down, HALF_UP goes up), and on −0.125, where HALF_UP goes away from zero.',
        exhibit: {
          id: 'half-up-vs-half-even',
          kind: 'table',
          title: 'BigDecimal values rounded to scale 2, HALF_UP and HALF_EVEN',
          columns: ['Exact value', 'Tie at scale 2?', 'HALF_UP', 'HALF_EVEN'],
          rows: [
            ['0.1249', 'no', '0.12', '0.12'],
            ['0.025', 'yes', '0.03', '0.02'],
            ['0.125', 'yes', '0.13', '0.12'],
            ['0.135', 'yes', '0.14', '0.14'],
            ['0.145', 'yes', '0.15', '0.14'],
            ['−0.125', 'yes', '−0.13', '−0.12'],
          ],
          caption:
            'Produced with `new BigDecimal(value).setScale(2, mode)` on Java 17. 0.025 is the interest on 5.00 at 3.65% for 50 days, actual/365.',
        },
        alt: 'A table with four columns: exact value, whether it is a tie at two decimal places, the result with HALF_UP and the result with HALF_EVEN. The value 0.1249 is not a tie and gives 0.12 in both modes. 0.025 gives 0.03 with HALF_UP and 0.02 with HALF_EVEN. 0.125 gives 0.13 and 0.12. 0.135 gives 0.14 in both modes. 0.145 gives 0.15 and 0.14. Minus 0.125 gives minus 0.13 with HALF_UP and minus 0.12 with HALF_EVEN.',
      },
      {
        id: 'trace-split',
        type: 'worked-example',
        title: 'Worked example: splitting 100.00 EUR three ways without losing a cent',
        problem:
          'Split 100.00 EUR into three equal shares so that the three shares add up to exactly 100.00 EUR. Show why rounding each share independently fails.',
        assumptions: [
          'EUR has two minor-unit digits, so 1 EUR = 100 cents.',
          'The three parties have equal weight, and the odd cents go to the earlier positions.',
          'Python 3.11 integer arithmetic; all values below were produced by running the code shown.',
        ],
        steps: [
          {
            text: 'Convert the amount to integer minor units: 100.00 EUR is 10000 cents.',
            why: 'Integer arithmetic is exact and never needs a rounding rule for addition and subtraction. The exponent comes from the currency: for JPY the same step would multiply by 1.',
            state: 'total_cents = 10000',
          },
          {
            text: 'Divide the cents by three, keeping both the quotient and the remainder.',
            why: 'The quotient is the share each party gets at minimum. The remainder is the number of cents that no equal share can cover.',
            code: {
              language: 'python',
              code: ['total_cents = 10000', 'base, rem = divmod(total_cents, 3)', 'print(base, rem)'].join('\n'),
            },
            state: 'Output: `3333 1`. Each share is at least 3333 cents; 1 cent is left over.',
          },
          {
            text: 'Hand out the leftover cents, one each, to the first `rem` shares by position. Work out the three shares.',
            why: 'The leftover is always smaller than the number of parts, so no share moves by more than one cent. A fixed rule for who gets the odd cent makes the result repeatable and auditable.',
            code: {
              language: 'python',
              code: ['shares = [base + (1 if i < rem else 0) for i in range(3)]', 'print(shares, sum(shares))'].join(
                '\n',
              ),
            },
            learnerCompletes: true,
            state: 'Output: `[3334, 3333, 3333] 10000`.',
          },
          {
            text: 'Check the invariant: 3334 + 3333 + 3333 = 10000. Convert back for display: 33.34 EUR, 33.33 EUR and 33.33 EUR.',
            why: 'Conservation (the parts equal the whole) is the property a test or a reconciliation checks. If this sum is wrong, no later step can repair it.',
            state: 'shares in EUR: 33.34 + 33.33 + 33.33 = 100.00',
          },
        ],
        result:
          'The shares are 3334, 3333 and 3333 cents, that is 33.34, 33.33 and 33.33 EUR. They add up to exactly 10000 cents. No share differs from the exact value 3333.33… cents by one cent or more.',
        incorrectApproach: {
          approach:
            'Divide 100.00 by 3 with a decimal type and round each share to cents. In Python, `Decimal("100.00") / 3` is `33.33333333333333333333333333`, and rounding it half-even to two places gives `33.33`. Three of them are `99.99`.',
          whyItFails:
            'The exact share 33.333… is not a tie, so no rounding mode helps: every mode rounds it to 33.33 (or to 33.34 for UP or CEILING, which then gives 100.02). Rounding each part on its own ignores that the parts must add up to the whole, so one cent disappears from the books and shows up later as a reconciliation break. The remainder has to be allocated, not rounded away.',
        },
      },
      {
        id: 'guided-round-to-cents',
        type: 'guided',
        title: 'Guided practice: rounding a double to cents',
        item: { kind: 'question', id: 'financial-precision-005' },
        support:
          'Think about two separate roundings: how the literal is stored, and what the multiplication by 100 does to that stored value. Then ask what decimal arithmetic would do with the written number. Hints are available if you are stuck.',
      },
      {
        id: 'recall-allocation-properties',
        type: 'recall',
        title: 'Recall: properties of a correct split',
        item: { kind: 'question', id: 'testing-strategy-008' },
      },
      {
        id: 'apply-fee-bigdecimal',
        type: 'application',
        title: 'Application: a fee computed and compared with BigDecimal',
        item: { kind: 'question', id: 'financial-precision-001' },
      },
      {
        id: 'apply-allocate',
        type: 'application',
        title: 'Application: allocate an amount by ratios',
        item: { kind: 'exercise', id: 'exercise-py-allocate' },
      },
      {
        id: 'apply-minor-units',
        type: 'application',
        title: 'Application: integer minor units across currencies',
        item: { kind: 'question', id: 'financial-precision-003' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A binary `double` cannot store most decimal fractions exactly, so `0.1 + 0.2 != 0.3`. Do not use it for amounts that are booked, paid or reconciled.',
          'Use a decimal type or integer minor units, built from strings or integers, never from a double. A decimal is an unscaled integer and a scale.',
          'In Java compare `BigDecimal` values with `compareTo`; `equals` also compares the scale.',
          'HALF_UP sends ties away from zero; HALF_EVEN sends them to the even neighbour. Name the mode and round at a defined place, once.',
          'Integer minor units depend on the currency (EUR 2, JPY 0, KWD 3) and still need a rounding rule for percentages, rates and splits.',
          'A split must keep its invariant: split in integer minor units, round down, and give the leftover units out by a fixed rule so the parts sum to the whole.',
        ],
      },
    ],
    completion: { attempt: ['recall-allocation-properties', 'apply-fee-bigdecimal', 'apply-allocate'] },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation', 'executed', 'output'],
      fingerprint: '78734cd345e0ef4a',
      limitations:
        'Drafted and reviewed by models, no human review. The split code, the Decimal division, the double 0.1 and the rounding table were run again on Python 3.11 and Java 17 and match. ISO 4217 digits and the production advice were not checked against a primary source.',
    },
  },
])
