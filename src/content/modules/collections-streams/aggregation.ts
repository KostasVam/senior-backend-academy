import { code, defineQuestions } from '@/content/define'

export default defineQuestions('collections-streams', 'aggregation', [
  {
    id: 'collections-aggregation-001',
    tags: ['map-merge', 'null-handling', 'aggregation'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Map.merge with a remapping function that returns null',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.Map;
          import java.util.TreeMap;

          public class Stock {
              public static void main(String[] args) {
                  Map<String, Integer> stock = new TreeMap<>();
                  stock.put("bolt", 5);

                  stock.merge("bolt", -5, (a, b) -> a + b == 0 ? null : a + b);
                  stock.merge("nut", 3, Integer::sum);
                  stock.merge("nut", 4, Integer::sum);
                  stock.merge("washer", 0, Integer::sum);

                  System.out.println(stock);
              }
          }
        `,
        expectedOutput: '{nut=7, washer=0}\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`{nut=7, washer=0}`',
        rationale:
          'Correct. The remapping function returns `null` for `bolt`, so `merge` removes the entry. `nut` is inserted as 3 and then summed to 7. `washer` is absent, so the value 0 is stored directly without calling the function.',
      },
      {
        id: 'b',
        text: '`{bolt=0, nut=7, washer=0}`',
        rationale:
          'This would be the result if the lambda returned `a + b`. It returns `null` when the sum is zero, and a `null` result from the remapping function removes the mapping.',
      },
      {
        id: 'c',
        text: '`{bolt=null, nut=7, washer=0}`',
        rationale:
          '`merge` never stores a `null` value. A `null` result means "remove the key". `TreeMap` does allow null values through `put`, which is what makes this distractor tempting.',
      },
      {
        id: 'd',
        text: 'It throws `NullPointerException`',
        rationale:
          '`merge` throws `NullPointerException` when the *value argument* or the function itself is null. A function that *returns* null is legal and documented.',
      },
      {
        id: 'e',
        text: '`{nut=7}`',
        rationale:
          'The remapping function is only invoked when the key already has a non-null value. `washer` is absent, so 0 is inserted as given; nothing checks whether it is zero.',
      },
    ],
    answer: 'a',
    explanation:
      '`Map.merge(key, value, remappingFunction)` has three cases:\n\n1. The key is absent (or mapped to null): `value` is stored and the function is **not** called.\n2. The key is present: the function is called with `(oldValue, value)` and its result replaces the old value.\n3. The function returns `null`: the mapping is **removed**.\n\nSo `bolt` (5 merged with -5) is removed, `nut` becomes 3 then 7, and `washer` is inserted as 0 because the function never ran for it. `TreeMap` prints its entries in key order.',
    productionImplications:
      'Returning null from the remapping function is the idiomatic way to keep counters and running balances sparse: entries that net to zero disappear, which keeps maps small in long-running aggregations. The asymmetry matters, though. A first value of zero is stored as is, so "the key is present" does not imply "the value is non-zero" unless the insert path is filtered too. With `ConcurrentHashMap`, `merge` is atomic per key, which makes it the correct tool for concurrent counting where a get-then-put would lose updates.',
    misconceptions: [
      {
        claim: 'The remapping function is always invoked, including for the first value of a key.',
        correction:
          'For an absent key the given value is stored directly. Logic placed in the function, such as validation or zero-suppression, does not run on first insert.',
      },
      {
        claim: 'A null result from the function is stored as a null value or causes an exception.',
        correction: 'It removes the mapping. The same convention applies to `compute` and `computeIfPresent`.',
      },
    ],
    modelAnswer:
      'It prints nut equals seven and washer equals zero. Merge has three behaviours worth knowing. If the key is absent it stores the value as given and does not call the function. If the key is present it calls the function with the old and the new value. And if the function returns null, the entry is removed. So bolt nets to zero and is removed, nut accumulates to seven, and washer is stored as zero because the function never runs on first insert. I use the null-return behaviour deliberately for sparse counters, and I prefer merge over get-then-put because on a ConcurrentHashMap it is atomic per key.',
    followUps: [
      {
        prompt: 'How would you make sure a zero quantity is never stored, including on the first insert?',
        difficulty: 'intermediate',
        keyPoints: [
          'Guard the call: skip merge when the delta is zero',
          'Or use compute, whose function runs for absent keys too and can return null',
          'Explain that merge only consults the function when a value already exists',
        ],
      },
      {
        prompt: 'On a ConcurrentHashMap, what must be true of the remapping function passed to merge?',
        difficulty: 'advanced',
        keyPoints: [
          'It runs while the bin is locked, so it must be short and must not block',
          'It must not modify the same map (risk of deadlock or IllegalStateException for recursive update)',
          'It is applied at most once per invocation, so it is atomic, unlike CAS-retry style replace loops',
        ],
      },
    ],
    prerequisites: ['Map interface basics', 'Lambda expressions', 'Method references'],
    versions: [{ tech: 'Java', range: '8+', note: 'Map.merge was added in Java 8.' }],
    references: [
      {
        title: 'Map.merge (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html#merge(K,V,java.util.function.BiFunction)',
        kind: 'official',
      },
    ],
    hints: ['What does `merge` do when the remapping function returns `null`?', 'Is the function called when the key is not in the map yet?'],
    estimatedSeconds: 90,
    review: { status: 'verified', method: 'executed', on: '2026-12-06' },
  },
])
