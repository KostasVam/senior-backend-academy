import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'binary-floating-point',
  title: 'Binary numbers: byte overflow, two’s complement and floating-point rounding',
  area: 'foundations',
  summary:
    'Watch the bits of one number as you add to it. See a byte wrap from 127 to −128, see why −1 is all ones, and see why a float or double stores 0.1 only approximately and loses small additions.',
  objectives: [
    { concept: 'binary-representation', objective: 'br-range' },
    { concept: 'binary-representation', objective: 'br-overflow' },
    { concept: 'binary-representation', objective: 'br-bits' },
    { concept: 'floating-point', objective: 'fp-error' },
    { concept: 'floating-point', objective: 'fp-boundaries' },
  ],
  level: 1,
  minutes: 10,
  prerequisites: [],
  learn: [
    'Why a fixed-width integer wraps around instead of failing, and what its range is.',
    'How two’s complement makes the top bit worth a negative number, so −1 is all ones.',
    'Why 0.1 cannot be stored exactly in a binary float, and what is stored instead.',
    'Why repeated rounding makes the sum of ten 0.1s differ from 1.',
    'Why a float cannot count by one above 2²⁴, and why float overflow gives Infinity rather than wrapping.',
  ],
  assumptions: [
    'The register holds one number in one format: an 8-bit two’s complement integer (Java byte), a 32-bit float or a 64-bit double.',
    'Integer addition wraps modulo 256, as it does in Java when the sum is assigned back to a byte.',
    'Floating-point addition is IEEE 754 round-to-nearest-even.',
  ],
  simplifications: [
    'Only one register and only addition; there is no subtraction, multiplication or conversion between types.',
    'Only round-to-nearest-even is modelled, not the other IEEE 754 rounding modes.',
    'Decimal literals are first parsed to a 64-bit double and then rounded to a 32-bit float (double rounding). For rare literals this can differ from direct rounding; the literals in the scenarios are not affected.',
    'The arithmetic is the browser’s own IEEE 754 arithmetic (Math.fround for floats), not a Java runtime.',
  ],
  versions:
    'Every scenario value was checked against Java on OpenJDK 17 (byte arithmetic, float and double, exact values via BigDecimal).',
  scenarios: ['byte-overflow', 'twos-complement', 'point-one-float', 'sum-point-one', 'float-gap', 'float-infinity'],
  predictions: [
    {
      id: 'byte-wrap',
      scenario: 'byte-overflow',
      beforeStep: 2,
      prompt:
        'The byte holds 127, the largest value it can hold. The next action adds 1. What does the byte hold afterwards?',
      options: [
        { id: 'minus-128', text: '−128: the bits wrap around to the smallest value.' },
        { id: '128', text: '128: the byte simply grows.' },
        { id: '127', text: '127: the addition is ignored because it does not fit.' },
      ],
      answer: 'minus-128',
      explanation:
        'The byte is 0111 1111. Adding 1 gives 1000 0000, and in two’s complement the top bit is worth −128, so that pattern is −128. Fixed-width integers do not fail on overflow; the bits wrap. A signed byte holds −128 to 127, so 128 does not fit, and Java does not ignore or reject the addition either.',
    },
    {
      id: 'minus-one-bits',
      scenario: 'twos-complement',
      beforeStep: 0,
      prompt: 'The scenario stores −1 in a byte. What bit pattern does it hold?',
      options: [
        { id: 'all-ones', text: 'All ones: 1111 1111.' },
        { id: 'other', text: 'Some other pattern, such as 1000 0001 (a sign bit and the magnitude 1).' },
      ],
      answer: 'all-ones',
      explanation:
        'In two’s complement the top bit is worth −128 and the others are worth 64, 32, 16, 8, 4, 2 and 1. All ones is −128 + 127 = −1. This is why adding 1 to −1 carries through every bit and gives 0. A sign bit plus magnitude (1000 0001) is a different encoding, sign-magnitude, which two’s complement replaced so that one adder works for both signs.',
    },
    {
      id: 'point-one-exact',
      scenario: 'point-one-float',
      beforeStep: 1,
      prompt: 'A float holds 0.5 exactly. The next action stores 0.1 in the float. Is the stored value exactly 0.1?',
      options: [
        { id: 'nearest', text: 'No: it is the nearest value a float can hold, slightly off 0.1.' },
        { id: 'exact', text: 'Yes: 0.1 has few digits, so it is stored exactly.' },
      ],
      answer: 'nearest',
      explanation:
        '0.5 is 2⁻¹, a power of two, so it is exact. 0.1 has no finite expansion in binary (like 1/3 in decimal), so the float stores the nearest value it can, which is slightly above 0.1. Few decimal digits do not mean few binary digits: only fractions whose denominator, in lowest terms, is a power of two are exact.',
    },
    {
      id: 'ten-tenths',
      scenario: 'sum-point-one',
      beforeStep: 10,
      prompt: 'A double has had 0.1 added nine times. The next action adds a tenth 0.1. Is the result exactly 1?',
      options: [
        { id: 'not-one', text: 'No: it is 0.9999999999999999, the nearest double below 1.' },
        { id: 'one', text: 'Yes: ten times 0.1 is 1.' },
      ],
      answer: 'not-one',
      explanation:
        'The stored 0.1 is already slightly off, and each addition rounds again. The errors do not cancel, so the total stops just short of 1; decimal arithmetic, where ten tenths is exactly 1, is not what the hardware does. Compare floating-point numbers with a tolerance, and use BigDecimal or integer cents for money.',
    },
    {
      id: 'gap-add',
      scenario: 'float-gap',
      beforeStep: 2,
      prompt: 'The float holds 16,777,216 (2²⁴). The next action adds 1. What does the float hold afterwards?',
      options: [
        { id: 'unchanged', text: '16,777,216: the sum is not a float and rounds back.' },
        { id: 'plus-one', text: '16,777,217.' },
      ],
      answer: 'unchanged',
      explanation:
        'A float has 24 significant bits. Above 2²⁴ neighbouring floats are 2 apart, so 16,777,217 lies exactly halfway between two floats, and round-to-nearest-even goes back to 16,777,216. The 1 is lost. 16,777,217 is a whole number but not a float; not every whole number above 2²⁴ is a float.',
    },
    {
      id: 'float-overflow',
      scenario: 'float-infinity',
      beforeStep: 1,
      prompt:
        'The float holds 10³⁸, below the largest float (about 3.4 × 10³⁸). The next action adds 3 × 10³⁸, which takes the sum beyond that maximum. What does the float hold afterwards?',
      options: [
        { id: 'infinity', text: 'Infinity.' },
        { id: 'wraps', text: 'A negative number: it wraps around like a byte.' },
        { id: 'max', text: 'The largest finite float: the result is capped.' },
      ],
      answer: 'infinity',
      explanation:
        'IEEE 754 reserves an exponent pattern for Infinity. A result too large to round to the largest finite value becomes Infinity instead, so floating-point overflow does not wrap the way integer overflow does (a float has a sign bit and an exponent, not a two’s complement value) and is not capped at the largest float either.',
    },
  ],
  checks: ['java-lang-011', 'java-lang-012', 'financial-precision-004'],
  apply: [
    {
      kind: 'exercise',
      id: 'exercise-py-interest-half-even',
      why: 'Rate times principal times days is exactly where a binary float stores a value slightly above or below a half-cent tie. Compare what the exact integer fraction does at the tie with what the double you watched would give, and why this solution avoids floats.',
    },
    {
      kind: 'design',
      id: 'design-interest-accrual-engine',
      why: 'The design forbids double and float for rates and balances. Match its reasoning to the 0.1 sum you traced: decimal rates have no exact binary form, and the rounding error depends on evaluation order, so figures stop being reproducible.',
    },
    {
      kind: 'exercise',
      id: 'exercise-py-allocate',
      why: 'The exercise splits cents with integer division. One listed wrong solution takes the floor with floats instead; try the 10**20 case and ask how many significant digits a double keeps, and what that does to the shares and the leftover cents.',
    },
  ],
  references: [
    {
      title:
        'The Java Language Specification, Java SE 21, chapter 4: Types, Values, and Variables (integral and floating-point types)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html',
      kind: 'spec',
    },
    {
      title: 'The Java Language Specification, Java SE 21, chapter 15: Expressions (additive operators)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html',
      kind: 'spec',
    },
    {
      title: 'Java SE 21 API: java.lang.Double',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Double.html',
      kind: 'official',
    },
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation'],
    fingerprint: '2bf2d7ec3cbd1418',
    limitations:
      '2026-12-08: explanations revised in a feedback audit, checked by a separate model review (claims, references, explanation); no human review. Earlier 2026-12-07 source checks stand. Sources beyond those cited were not re-opened.',
  },
})
