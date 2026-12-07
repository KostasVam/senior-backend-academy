import { code, defineQuestions } from '@/content/define'

export default [
  ...defineQuestions('collections-streams', 'stream-mechanics', [
  {
    id: 'collections-stream-040',
    tags: ['code-review', 'collectors-tomap', 'parallel-stream', 'concurrent-modification'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: order analytics helpers built on streams',
    prompt:
      'A pull request adds helper methods for order analytics (Java 21). Customers normally have many orders, and the same helper runs on lists of 100,000 orders. The `orders` arguments are mutable `ArrayList` instances owned by the caller. `Order` is an immutable record with `customerId`, `createdAt`, `status` and a `BigDecimal total`.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'java',
      code: code`
        public class OrderAnalytics {

            public Map<String, Order> latestByCustomer(List<Order> orders) {
                return orders.stream()
                        .collect(Collectors.toMap(Order::customerId, Function.identity()));
            }

            public List<BigDecimal> largeTotals(List<Order> orders, BigDecimal threshold) {
                List<BigDecimal> result = new ArrayList<>();
                orders.parallelStream()
                        .map(Order::total)
                        .filter(total -> total.compareTo(threshold) > 0)
                        .forEach(result::add);
                return result;
            }

            public void dropCancelled(List<Order> orders) {
                for (Order order : orders) {
                    if (order.status() == Status.CANCELLED) {
                        orders.remove(order);
                    }
                }
            }

            public Optional<Order> biggest(List<Order> orders) {
                return orders.stream().max(Comparator.comparing(Order::total));
            }

            public BigDecimal revenue(List<Order> orders) {
                return orders.stream().map(Order::total).reduce(BigDecimal.ZERO, BigDecimal::add);
            }
        }
      `,
    },
    answer: [5, 13, 20],
    lineNotes: {
      '12': 'Comparing `BigDecimal` values with `compareTo` is right. `equals` would be wrong because of scale, but is not used here.',
      '19': 'Comparing enum constants with `==` is correct and null-safe.',
      '26': '`max` returns an `Optional`, so an empty list is handled by the caller instead of failing. `BigDecimal` is `Comparable`, so `Comparator.comparing` works.',
      '30': 'On a sequential stream, `reduce` with an identity and an associative accumulator is correct, and `BigDecimal.add` is exact.',
    },
    explanation:
      'There are three defects.\n\n**1. `Collectors.toMap` without a merge function (line 5).** A customer with two orders produces a duplicate key and the collector throws `IllegalStateException: Duplicate key`. The method then fails for any realistic data set, and the failing key is easy to miss in a test with one order per customer. Fix: supply a merge function that picks the latest order, for example `(a, b) -> a.createdAt().isAfter(b.createdAt()) ? a : b`.\n\n**2. Side effect on a non-thread-safe list from a parallel stream (line 13).** `ArrayList.add` is not thread-safe, and `forEach` on a parallel stream calls it from several threads at once. The result can lose elements, contain `null` slots or throw `ArrayIndexOutOfBoundsException`, and the order is arbitrary. Fix: collect with `.toList()` or `Collectors.toList()`, which merges per-thread partial results safely.\n\n**3. Removing from a list while iterating it (line 20).** The enhanced `for` loop uses the list\'s iterator, and `orders.remove(order)` changes the structure behind its back. The next call to `next()` throws `ConcurrentModificationException`; with some positions (removing the second-to-last element) the loop ends silently without visiting the last element. Fix: `orders.removeIf(o -> o.status() == Status.CANCELLED)`.\n\nCorrected code:\n\n```java\nreturn orders.stream().collect(Collectors.toMap(\n        Order::customerId, Function.identity(),\n        (a, b) -> a.createdAt().isAfter(b.createdAt()) ? a : b));\n\nreturn orders.parallelStream()\n        .map(Order::total)\n        .filter(total -> total.compareTo(threshold) > 0)\n        .toList();\n\norders.removeIf(order -> order.status() == Status.CANCELLED);\n```',
    productionImplications:
      'All three pass tests that use tiny, unique, single-threaded data. They fail on production-sized input: an exception on the first repeat customer, corrupt or short result lists that depend on timing, and an intermittent `ConcurrentModificationException`. Streams should be free of shared mutable state; prefer collectors and `removeIf`. Also reconsider `parallelStream` itself: it uses the common pool, which is shared with every other parallel stream in the JVM.',
    misconceptions: [
      {
        claim: '`Collectors.toMap` keeps the last value when keys repeat.',
        correction:
          'It throws `IllegalStateException` on a duplicate key unless you pass a merge function. Only `Collectors.toMap` with a merge function (or `groupingBy`) handles duplicates.',
      },
      {
        claim: 'Adding to a list from `parallelStream().forEach` is fine because the stream is ordered.',
        correction:
          '`forEach` on a parallel stream runs concurrently and without ordering guarantees, and the target list is shared, non-thread-safe state.',
      },
    ],
    modelAnswer:
      'Three defects. `toMap` without a merge function throws on the first customer with two orders; I would add a merge that keeps the latest. The parallel `forEach(result::add)` writes to an `ArrayList` from several threads, which loses or corrupts elements; I would collect with `toList`. And `dropCancelled` removes from the list inside a for-each loop, which gives a `ConcurrentModificationException`; `removeIf` is the right call. `max`, `reduce` on a sequential stream, and the `compareTo` filter are fine.',
    followUps: [
      {
        prompt: 'When is `parallelStream()` actually a good choice for code like `largeTotals`?',
        difficulty: 'advanced',
        keyPoints: [
          'CPU-bound work per element, a large source with cheap splitting (arrays, `ArrayList`), no blocking calls and no shared mutable state',
          'It runs on the common `ForkJoinPool`, so a blocking pipeline can starve other parallel streams in the JVM',
          'Measure: for cheap per-element work like a `compareTo`, sequential is usually faster',
        ],
      },
    ],
    prerequisites: ['Collectors.toMap', 'Fail-fast iterators', 'Stream side effects'],
    versions: [{ tech: 'Java', range: '17 to 25', note: '`Stream.toList()` exists since Java 16' }],
    references: [
      {
        title: 'Java SE 21 API: Collectors.toMap',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html#toMap(java.util.function.Function,java.util.function.Function)',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: java.util.stream, Side-effects',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html#SideEffects',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: Collection.removeIf',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collection.html#removeIf(java.util.function.Predicate)',
        kind: 'official',
      },
    ],
    estimatedSeconds: 220,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
]
