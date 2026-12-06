import { defineConcepts } from '@/content/define'

export default defineConcepts('financial', [
  {
    id: 'concept-financial-binary-fractions',
    subtopic: 'numeric-precision',
    front: 'Why is `0.1 + 0.2 == 0.3` false in Java, Python and every other language that uses IEEE 754 doubles?',
    back: 'A double stores a binary fraction, and 0.1, 0.2 and 0.3 have no finite binary representation, just as 1/3 has no finite decimal one. Each literal is stored as the nearest representable value, and the sum of the first two (0.30000000000000004) is a different double from the nearest one to 0.3. Use decimal types or integer minor units for money.',
    tags: ['floating-point', 'ieee-754'],
  },
  {
    id: 'concept-financial-currency-exponent',
    subtopic: 'numeric-precision',
    front: 'Why is "amount in cents" a dangerous assumption in a multi-currency system?',
    back: 'The number of minor-unit decimals is a property of the currency (ISO 4217): 2 for EUR and USD, 0 for JPY, 3 for KWD and BHD. A hard-coded factor of 100 misstates zero-decimal amounts by 100 and three-decimal amounts by 10. Look the exponent up per currency and keep the currency with every amount.',
    tags: ['minor-units', 'iso-4217'],
  },
  {
    id: 'concept-financial-day-count',
    subtopic: 'interest-accrual',
    front: 'What does a day-count convention such as ACT/360 or ACT/365 Fixed define?',
    back: 'The year fraction that multiplies the annual rate: how the days of the period are counted (ACT means actual calendar days) and by how many days the year is divided. For the same quoted rate, ACT/360 yields 365/360 times the interest of ACT/365. The convention is contract data and must be stored with each accrual.',
    tags: ['day-count', 'accrual'],
  },
  {
    id: 'concept-financial-remainder-allocation',
    subtopic: 'interest-accrual',
    front: 'How do you split an amount into parts without losing or creating a minor unit?',
    back: 'Do not round each share independently (100.00 split three ways gives 3 × 33.33 = 99.99). Compute the floor of each share in minor units, then distribute the remaining units one by one by a deterministic rule, such as largest remainder with a stable tie-break. Assert that the parts sum to the total.',
    tags: ['allocation', 'rounding'],
  },
  {
    id: 'concept-financial-double-entry-invariant',
    subtopic: 'ledger-integrity',
    front: 'What is the central invariant of a double-entry ledger, and how are mistakes corrected?',
    back: 'The entries of every transaction sum to zero per currency: each debit has matching credits, so value moves between accounts and is never created or destroyed. Posted entries are immutable. A mistake is corrected with a new reversing or adjusting entry linked to the original, which keeps the full history auditable.',
    tags: ['double-entry', 'immutability'],
  },
  {
    id: 'concept-financial-idempotency-key',
    subtopic: 'ledger-integrity',
    front: 'What makes an idempotency key an actual guarantee against duplicate postings?',
    back: 'The caller chooses the key before the first attempt and sends it on every retry. The server stores it under a unique constraint **in the same transaction** as the ledger entries, so key and effect commit together. A repeated key returns the original result; the same key with a different payload is rejected. A separate cache or a select-then-insert is not a guarantee.',
    tags: ['idempotency', 'posting'],
  },
])
