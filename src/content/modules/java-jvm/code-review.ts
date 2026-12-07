import { code, defineQuestions } from '@/content/define'

export default [
  ...defineQuestions('java-jvm', 'object-contracts', [
  {
    id: 'java-contracts-040',
    tags: ['code-review', 'equals-hashcode', 'bigdecimal', 'comparable', 'mutable-keys'],
    difficulty: 'expert',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: reservation value class used in sets and sorts',
    prompt:
      'A pull request adds a value class for stock reservations (Java 21). Reservations are collected in a `HashSet<Reservation>` to remove duplicates and sorted by quantity for a report. Prices come from JSON and may be `2.5` or `2.50` for the same amount. `setQuantity` is called when a customer edits a basket that already contains the reservation. Quantities can be negative for returns and as large as `Integer.MAX_VALUE`.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'java',
      code: code`
        public final class Reservation implements Comparable<Reservation> {

            private final String sku;
            private final BigDecimal unitPrice;
            private int quantity;

            public Reservation(String sku, BigDecimal unitPrice, int quantity) {
                this.sku = Objects.requireNonNull(sku);
                this.unitPrice = Objects.requireNonNull(unitPrice);
                this.quantity = quantity;
            }

            public void setQuantity(int quantity) {
                this.quantity = quantity;
            }

            @Override
            public boolean equals(Object o) {
                if (this == o) return true;
                if (!(o instanceof Reservation other)) return false;
                return quantity == other.quantity && sku.equals(other.sku) && unitPrice.equals(other.unitPrice);
            }

            @Override
            public int hashCode() {
                return Objects.hash(sku, quantity);
            }

            @Override
            public int compareTo(Reservation other) {
                return this.quantity - other.quantity;
            }
        }
      `,
    },
    answer: [21, 26, 31],
    lineNotes: {
      '8': 'Failing fast on `null` keeps `equals` and `hashCode` free of null checks. This is a sound constructor.',
      '19': 'The identity shortcut is a standard, valid optimisation of `equals`.',
      '20': 'Using `instanceof` is correct for a `final` class: there are no subclasses that could break symmetry, and `null` falls through to `false`.',
    },
    explanation:
      'There are three defects.\n\n**1. `BigDecimal.equals` is scale-sensitive (line 21).** `new BigDecimal("2.5").equals(new BigDecimal("2.50"))` is `false`, because `equals` compares the unscaled value and the scale. Two reservations for the same amount at the same price are treated as different, so deduplication silently fails. Fix: compare with `unitPrice.compareTo(other.unitPrice) == 0`, and then `hashCode` must not use the raw `BigDecimal` (use `stripTrailingZeros()` in both places) or must leave the price out.\n\n**2. `hashCode` uses a mutable field (line 26).** The object is stored in a `HashSet`. When `setQuantity` changes `quantity`, the hash changes, but the entry stays in the bucket of the old hash. After that, `contains` and `remove` look in the wrong bucket and fail, and the set can end up with duplicates. The contract requires a stable hash while the object is in a hash-based collection. Fix: make the class immutable (return a new `Reservation` from `withQuantity`) or exclude mutable fields from `equals` and `hashCode`.\n\n**3. Subtraction in `compareTo` overflows (line 31).** For `Integer.MAX_VALUE` and a negative quantity the difference wraps around and has the wrong sign, so the ordering is not transitive and `sort` can throw `IllegalArgumentException: Comparison method violates its general contract!`. Fix: `Integer.compare(this.quantity, other.quantity)`.\n\nCorrected code:\n\n```java\npublic Reservation withQuantity(int quantity) {\n    return new Reservation(sku, unitPrice, quantity);\n}\n\n@Override public boolean equals(Object o) {\n    return o instanceof Reservation r\n        && quantity == r.quantity && sku.equals(r.sku)\n        && unitPrice.compareTo(r.unitPrice) == 0;\n}\n\n@Override public int hashCode() {\n    return Objects.hash(sku, quantity, unitPrice.stripTrailingZeros());\n}\n\n@Override public int compareTo(Reservation other) {\n    return Integer.compare(quantity, other.quantity);\n}\n```',
    productionImplications:
      'These bugs corrupt data without throwing: duplicates survive deduplication, entries disappear from sets and maps after an edit, and sorting fails only for rare values. Hash-based collections are the most common place where a mutable key turns into a memory leak or a lost update. Review every `equals` and `hashCode` for scale-sensitive types (`BigDecimal`), mutable fields and the use of `==` on boxed values, and test `compareTo` at the extremes of the numeric range.',
    misconceptions: [
      {
        claim: '`BigDecimal.equals` treats 2.5 and 2.50 as equal because they are the same number.',
        correction:
          '`equals` also compares scale, so they are different. `compareTo` ignores scale. Mixing both in a hashed class needs a normalising step such as `stripTrailingZeros`.',
      },
      {
        claim: 'Subtracting two ints is a safe way to implement `compareTo`.',
        correction:
          'It overflows when the operands have opposite signs and large magnitudes, giving a result with the wrong sign. Use `Integer.compare`.',
      },
    ],
    modelAnswer:
      'Three defects. `unitPrice.equals` is scale sensitive, so 2.5 and 2.50 are different and deduplication fails; I would use `compareTo` and a normalised value in `hashCode`. `hashCode` includes `quantity`, which is mutable, so after `setQuantity` an object in a `HashSet` is in the wrong bucket and can no longer be found or removed; the class should be immutable. And `compareTo` subtracts ints, which overflows at the extremes and breaks transitivity; `Integer.compare` is correct.',
    followUps: [
      {
        prompt: 'After the fix, `compareTo` orders by quantity only while `equals` also compares sku and price. Is that a problem?',
        difficulty: 'expert',
        keyPoints: [
          '`compareTo` is not consistent with `equals`: two unequal reservations compare as 0',
          'That is allowed but must be documented, and it breaks `TreeSet` and `TreeMap`, which use `compareTo` for equality and would drop one element',
          'Add sku and price as tie-breakers, or sort with an explicit `Comparator` instead of natural ordering',
        ],
      },
    ],
    prerequisites: ['equals and hashCode contract', 'BigDecimal scale', 'Comparable contract'],
    versions: [{ tech: 'Java', range: '17 to 25' }],
    references: [
      {
        title: 'Java SE 21 API: Object.hashCode',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html#hashCode()',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: BigDecimal.equals',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html#equals(java.lang.Object)',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: Comparable',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Comparable.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 270,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
]
