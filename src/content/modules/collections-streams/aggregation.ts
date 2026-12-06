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
          'It must not modify the same map: since Java 9 a nested update in the same bin throws IllegalStateException ("Recursive update"), and one in another bin may silently succeed, so the outcome depends on hashing (Java 8 could hang instead)',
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
  {
    id: 'collections-aggregation-002',
    tags: ['computeifabsent', 'putifabsent', 'multimap', 'null-handling'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'computeIfAbsent and putIfAbsent building a map of lists',
    prompt: 'What does this program print? The four values are shown in order, one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.ArrayList;
          import java.util.List;
          import java.util.Map;
          import java.util.TreeMap;

          public class Roster {
              static int created = 0;

              static List<String> newList(String key) {
                  created++;
                  return new ArrayList<>();
              }

              public static void main(String[] args) {
                  Map<String, List<String>> byCity = new TreeMap<>();

                  byCity.computeIfAbsent("Oslo", Roster::newList).add("Ada");
                  byCity.computeIfAbsent("Oslo", Roster::newList).add("Bo");

                  System.out.println(byCity.putIfAbsent("Rome", newList("Rome")));
                  System.out.println(byCity.putIfAbsent("Oslo", newList("Oslo")));

                  byCity.put("Kyiv", null);
                  byCity.computeIfAbsent("Kyiv", Roster::newList).add("Cy");
                  byCity.computeIfAbsent("Lima", key -> null);

                  System.out.println(byCity);
                  System.out.println(created);
              }
          }
        `,
        expectedOutput: 'null\n[Ada, Bo]\n{Kyiv=[Cy], Oslo=[Ada, Bo], Rome=[]}\n4\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`null`, `[Ada, Bo]`, `{Kyiv=[Cy], Oslo=[Ada, Bo], Rome=[]}`, `4`',
        rationale:
          'Correct. `putIfAbsent` returns the **previous** value: `null` for a new key, the existing list otherwise, and its argument is always evaluated. `computeIfAbsent` calls the function only for an absent or null-valued key and stores nothing when the function returns `null`. Lists were created for Oslo, Rome, Oslo again (discarded) and Kyiv.',
      },
      {
        id: 'b',
        text: '`[]`, `[Ada, Bo]`, `{Kyiv=[Cy], Oslo=[Ada, Bo], Rome=[]}`, `4`',
        rationale:
          '`putIfAbsent` does not return the value it has just stored. It returns what was there before, which is `null` for a new key. This is why `map.putIfAbsent(k, new ArrayList<>()).add(x)` throws on first use.',
      },
      {
        id: 'c',
        text: '`null`, `[Ada, Bo]`, `{Kyiv=[Cy], Oslo=[Ada, Bo], Rome=[]}`, `3`',
        rationale:
          'This assumes the list for the second `putIfAbsent("Oslo", ...)` is not created. The argument is an ordinary method argument and is evaluated before the call, even though the map then ignores it.',
      },
      {
        id: 'd',
        text: '`null`, `[Ada, Bo]`, `{Kyiv=[Cy], Lima=null, Oslo=[Ada, Bo], Rome=[]}`, `4`',
        rationale: 'When the mapping function returns `null`, `computeIfAbsent` records no mapping at all.',
      },
      {
        id: 'e',
        text: 'It prints `null` and `[Ada, Bo]`, then throws `NullPointerException` on the `Kyiv` line.',
        rationale:
          'A key that is mapped to `null` counts as absent for `computeIfAbsent`: the function runs, the new list replaces the `null`, and `add` is called on that list.',
      },
    ],
    answer: 'a',
    explanation:
      'The two methods look alike and differ in three ways that matter.\n\n**What they return.** `computeIfAbsent` returns the value that is in the map after the call (existing or newly computed), which makes the multimap idiom `map.computeIfAbsent(k, x -> new ArrayList<>()).add(v)` work. `putIfAbsent` returns the **previous** value, so it returns `null` exactly when it inserted.\n\n**When the value is created.** `computeIfAbsent` takes a function and calls it only if needed: the second `Oslo` call creates nothing. `putIfAbsent` takes a value, which the caller has to build first; `newList("Oslo")` runs although the list is then thrown away. Hence four lists: Oslo, Rome, the discarded Oslo, Kyiv.\n\n**How `null` is treated.** For both methods a key mapped to `null` counts as absent, so the `Kyiv` entry is replaced by a new list. A function that returns `null` creates no mapping, so `Lima` never appears.\n\n`TreeMap` prints in key order: Kyiv, Oslo, Rome.',
    productionImplications:
      '`computeIfAbsent` is the standard way to build grouped structures and per-key lazy state such as a list per customer, a counter per endpoint or a lock per key, in one lookup and without creating throw-away objects. The eager argument of `putIfAbsent` matters when the value is expensive (a connection, a large buffer) or has side effects (registering a metric). On a `ConcurrentHashMap` both are atomic, but only `computeIfAbsent` avoids creating the value more than once. Do not use `computeIfAbsent` on a plain `HashMap` with a function that modifies the same map: since Java 9 this is detected and throws `ConcurrentModificationException`.',
    misconceptions: [
      {
        claim: '`putIfAbsent` and `computeIfAbsent` both return the value now associated with the key.',
        correction: '`computeIfAbsent` does. `putIfAbsent` returns the previous value, which is `null` when the key was absent.',
      },
      {
        claim: '`putIfAbsent` only creates the value when the key is missing.',
        correction: 'Its argument is evaluated by the caller before the method runs. Only the function-taking methods are lazy.',
      },
    ],
    modelAnswer:
      'It prints null, then the Oslo list with Ada and Bo, then the map with Kyiv, Oslo and Rome, then four. putIfAbsent returns the previous value, so it is null for Rome, which was new, and the existing list for Oslo. computeIfAbsent returns the current value, which is why chaining add works, and it only calls the function when the key is absent or mapped to null; that is how Kyiv gets a real list. A function that returns null stores nothing, so there is no Lima. The counter is four because putIfAbsent takes a value, not a function: the list for the second Oslo call is created and thrown away. For building a map of lists I always use computeIfAbsent, or groupingBy if I am working with a stream.',
    followUps: [
      {
        prompt: 'When would you build the grouping with `Collectors.groupingBy` and when with a loop and `computeIfAbsent`?',
        difficulty: 'intermediate',
        keyPoints: [
          'groupingBy: one pass over a finite source producing a new map; declarative, with downstream collectors',
          'computeIfAbsent: incremental updates to a long-lived map, several structures updated in one pass, or per-key state that must exist before use',
          'groupingBy never produces empty groups and rejects null keys; a loop can handle both explicitly',
        ],
      },
      {
        prompt: 'What goes wrong if the mapping function passed to `computeIfAbsent` on a HashMap adds another entry to the same map?',
        difficulty: 'advanced',
        keyPoints: [
          'The function runs in the middle of the map\'s own update; a nested insertion can resize or restructure the table underneath it',
          'Java 8 could silently corrupt the map or lose the entry',
          'Since Java 9 HashMap detects the modification and throws ConcurrentModificationException',
          'A typical trigger is recursive memoisation; compute the value first, then put it',
        ],
      },
    ],
    prerequisites: ['Map interface basics', 'Method references', 'Argument evaluation order'],
    versions: [{ tech: 'Java', range: '8+', note: 'Both methods were added in Java 8.' }],
    references: [
      {
        title: 'Map.computeIfAbsent (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html#computeIfAbsent(K,java.util.function.Function)',
        kind: 'official',
      },
      {
        title: 'Map.putIfAbsent (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html#putIfAbsent(K,V)',
        kind: 'official',
      },
    ],
    hints: ['Which of the two methods receives a value, and which a recipe for a value?', 'What does each method return when it inserts?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'collections-aggregation-003',
    tags: ['groupingby', 'downstream-collectors', 'tomap', 'merge-function'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Three aggregations over a list of payments',
    prompt:
      'Complete the three aggregations so that each one compiles and produces what its comment says. Several merchants and currencies occur more than once in `payments`.',
    template: {
      language: 'java',
      code: code`
        record Payment(String id, String merchant, String currency, long amountMinor) {}

        // 1. Total amount per merchant, with merchants in alphabetical order.
        Map<String, Long> totalByMerchant = payments.stream()
                .collect(Collectors.groupingBy(Payment::merchant, {{factory}}, {{total}}));

        // 2. The distinct currencies each merchant was paid in.
        Map<String, Set<String>> currenciesByMerchant = payments.stream()
                .collect(Collectors.groupingBy(Payment::merchant, {{currencies}}));

        // 3. Total amount per currency, with currencies in order of first appearance.
        Map<String, Long> totalByCurrency = payments.stream()
                .collect(Collectors.toMap(Payment::currency, Payment::amountMinor,
                                          {{merge}}, LinkedHashMap::new));
      `,
    },
    blanks: [
      {
        id: 'factory',
        options: [
          {
            id: 'tree',
            text: '`TreeMap::new`',
            rationale: 'Correct. The map factory decides the type of the result. A `TreeMap` keeps its keys sorted, which gives alphabetical order for strings.',
          },
          {
            id: 'linked',
            text: '`LinkedHashMap::new`',
            rationale: 'A `LinkedHashMap` keeps insertion order: merchants would appear in the order in which they first occur in the stream.',
          },
          {
            id: 'hash',
            text: '`HashMap::new`',
            rationale: 'This is what the shorter `groupingBy` overloads use today. Iteration order of a `HashMap` is unspecified.',
          },
        ],
        answer: 'tree',
      },
      {
        id: 'total',
        options: [
          {
            id: 'summing-long',
            text: '`Collectors.summingLong(Payment::amountMinor)`',
            rationale: 'Correct. The downstream collector reduces each group; `summingLong` adds the `long` amounts and yields a `Long`.',
          },
          {
            id: 'counting',
            text: '`Collectors.counting()`',
            rationale: 'It compiles, because `counting` also produces a `Long`, but the map would hold the number of payments per merchant, not their total.',
          },
          {
            id: 'summing-int',
            text: '`Collectors.summingInt(Payment::amountMinor)`',
            rationale: 'It does not compile: `amountMinor()` returns `long`, which cannot be used as a `ToIntFunction`. Forcing it with a cast would overflow for large totals.',
          },
          {
            id: 'averaging',
            text: '`Collectors.averagingLong(Payment::amountMinor)`',
            rationale: 'It produces a `Double` average per merchant, which neither matches the declared `Map<String, Long>` nor the requirement.',
          },
        ],
        answer: 'summing-long',
      },
      {
        id: 'currencies',
        options: [
          {
            id: 'mapping-set',
            text: '`Collectors.mapping(Payment::currency, Collectors.toSet())`',
            rationale: 'Correct. `mapping` transforms each element of the group before handing it to a further collector, here from `Payment` to its currency, collected into a set.',
          },
          {
            id: 'to-set',
            text: '`Collectors.toSet()`',
            rationale: 'This collects the `Payment` objects themselves: `Map<String, Set<Payment>>`, which does not match the declared type.',
          },
          {
            id: 'mapping-list',
            text: '`Collectors.mapping(Payment::currency, Collectors.toList())`',
            rationale: 'A list keeps one entry per payment, so currencies repeat, and the type `List<String>` does not match `Set<String>`.',
          },
        ],
        answer: 'mapping-set',
      },
      {
        id: 'merge',
        options: [
          {
            id: 'sum',
            text: '`Long::sum`',
            rationale: 'Correct. The merge function is called when a key occurs again, with the value already in the map and the new value. Adding them accumulates the total.',
          },
          {
            id: 'last',
            text: '`(first, second) -> second`',
            rationale: 'This resolves the duplicate by keeping the most recent amount, so each currency ends up with the amount of its last payment only.',
          },
          {
            id: 'first',
            text: '`(first, second) -> first`',
            rationale: 'This keeps the amount of the first payment per currency and ignores all later ones.',
          },
          {
            id: 'max',
            text: '`Long::max`',
            rationale: 'This yields the largest single payment per currency, not the total.',
          },
        ],
        answer: 'sum',
      },
    ],
    explanation:
      '**`groupingBy(classifier, mapFactory, downstream)`** has three independent parts: how to compute the key, which `Map` implementation to fill, and how to reduce the elements of each group. The one-argument form collects each group into a list, in a map that is currently a `HashMap`.\n\n- The map factory controls ordering: `TreeMap::new` sorts keys, `LinkedHashMap::new` keeps first-appearance order.\n- Downstream collectors do the per-group work: `summingLong`, `counting`, `averagingLong`, `maxBy`, and `mapping(function, collector)` to transform elements before they are collected.\n\n**`toMap(keyFn, valueFn, mergeFn, mapFactory)`** builds one value per key directly. The merge function decides what happens when a key repeats. With `Long::sum` it is a compact "sum by key". The two-argument `toMap` has **no** merge function and throws `IllegalStateException: Duplicate key …` on the first repeated key.\n\nBoth collectors reject nulls in places that surprise people: `groupingBy` throws `NullPointerException` for a null key, and `toMap` for a null value.',
    productionImplications:
      'Aggregations like these are the everyday use of streams in back-end code, and their failure modes show up with real data: a two-argument `toMap` that worked until the first duplicate id arrived, a payment with a null merchant that breaks `groupingBy`, a report whose row order changes between runs because the result is a `HashMap`, or `summingInt` over amounts that overflow. Decide explicitly how duplicates are merged, what the output order is and how nulls are handled, and state the map type when order matters, since the type returned by the short overloads is not specified.',
    misconceptions: [
      {
        claim: '`Collectors.toMap` overwrites the value when the same key appears again, like `Map.put`.',
        correction: 'Without a merge function it throws `IllegalStateException` on the first duplicate key. Overwriting has to be requested with a merge function such as `(a, b) -> b`.',
      },
      {
        claim: '`groupingBy` returns its groups in the order of the input, or sorted by key.',
        correction: 'The default result is a `HashMap` with no defined order. Pass `LinkedHashMap::new` or `TreeMap::new` as the map factory to get either.',
      },
    ],
    modelAnswer:
      'For the first one I use the three-argument groupingBy: classifier, TreeMap::new as the map factory so the merchants come out sorted, and summingLong as the downstream collector. For the second, the downstream is mapping from payment to currency into toSet, which gives the distinct currencies per merchant. For the third, toMap with the currency as key, the amount as value and Long::sum as the merge function, into a LinkedHashMap for first-appearance order. The points I keep in mind are that toMap without a merge function throws on a duplicate key, that the default map of groupingBy has no defined order, and that both collectors throw on nulls, groupingBy for a null key and toMap for a null value.',
    followUps: [
      {
        prompt: 'How would you get, per merchant, both the total amount and the number of payments in one pass?',
        difficulty: 'intermediate',
        keyPoints: [
          'Collectors.teeing(summingLong(...), counting(), Summary::new) as the downstream collector (Java 12 and later)',
          'Or summarizingLong, which yields count, sum, min, max and average together',
          'Or a custom mutable accumulator with Collector.of',
          'Avoid running two separate streams over the data when one pass is enough',
        ],
      },
      {
        prompt: 'Payments with a `null` merchant must be reported under "UNKNOWN". Where do you handle that, and why not rely on the collector?',
        difficulty: 'intermediate',
        keyPoints: [
          'groupingBy throws NullPointerException when the classifier returns null',
          'Map the key in the classifier, for example with Objects.requireNonNullElse(p.merchant(), "UNKNOWN")',
          'Better still, normalise at the boundary where the data enters, so that every aggregation agrees',
          'partitioningBy and toMap have their own null rules, so one explicit normalisation is more reliable',
        ],
      },
    ],
    prerequisites: ['Stream collect', 'Method references', 'Map implementations and their ordering'],
    versions: [{ tech: 'Java', range: '16+', note: 'The collectors exist since Java 8; the `record` declaration needs Java 16.' }],
    references: [
      {
        title: 'Collectors (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html',
        kind: 'official',
      },
    ],
    hints: ['Which argument of `groupingBy` decides the kind of map that is returned?', 'When is the third argument of `toMap` called, and with which two values?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'collections-aggregation-004',
    tags: ['deduplication', 'aggregation', 'live-coding', 'map-merge', 'complexity'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Deduplicate versioned events, then summarise per account',
    prompt:
      'In a live-coding interview you are given a `List<LedgerEvent>` with about two million elements, read from an at-least-once feed:\n\n`record LedgerEvent(String eventId, String accountId, long amountMinor, int version, Instant occurredAt)`\n\nThe same `eventId` can occur several times: as an exact redelivery, or as a corrected version with a higher `version` (a correction may change the amount and even the account).\n\nProduce, per account, the **net amount** and the **number of events**, counting each `eventId` once and using its highest version. Describe your implementation in Java, the choices you make and their complexity, and what you would check before calling it done.',
    rubric: [
      { id: 'dedup-first', text: 'Deduplicates by eventId across the whole input before grouping by account, because a correction can move an event to another account', weight: 3, level: 'must' },
      { id: 'highest-version', text: 'Keeps the highest version per eventId explicitly (merge function or maxBy), not "last seen", since arrival order is not guaranteed', weight: 3, level: 'must' },
      { id: 'hash-based', text: 'Uses a hash map keyed by eventId for an O(n) single pass, and can contrast it with sorting (O(n log n)) or a nested scan (O(n squared))', weight: 3, level: 'must' },
      { id: 'aggregate', text: 'Aggregates with integer arithmetic in minor units (long or BigDecimal), never double, and produces sum and count per account', weight: 2, level: 'must' },
      { id: 'memory', text: 'Reasons about memory for two million entries and presizes the map or explains why it matters', weight: 2, level: 'senior' },
      { id: 'edge-cases', text: 'Raises edge cases: same version with different content, null ids or accounts, overflow of the sum, empty input', weight: 2, level: 'senior' },
      { id: 'determinism', text: 'Makes the output deterministic (sorted or insertion-ordered map) and the function pure, so that it is testable and reproducible', weight: 2, level: 'senior' },
      { id: 'tests', text: 'Names the tests: redelivery, out-of-order versions, correction that changes the account, single event, large input', weight: 2, level: 'senior' },
      { id: 'scale-out', text: 'Explains what changes when the data no longer fits in memory or arrives continuously: bounded state, external sort or database, idempotent upserts', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Uses `distinct()` or a `Set<LedgerEvent>` and relies on record equality to remove duplicates',
      'Groups by account first and deduplicates inside each group',
      'Uses `list.contains` or a nested loop to detect duplicates',
      'Sums amounts as `double`',
      'Adds `.parallel()` to make it "fast" without discussing the merge cost',
    ],
    explanation:
      'The task has two steps with different keys, and the order of the steps matters.\n\n**Step 1: one event per `eventId`, the highest version.** A hash map keyed by `eventId` does this in one pass:\n\n```java\nMap<String, LedgerEvent> latest = new HashMap<>((int) (events.size() / 0.75f) + 1);\nfor (LedgerEvent e : events) {\n    latest.merge(e.eventId(), e,\n            (old, cur) -> cur.version() > old.version() ? cur : old);\n}\n```\n\nThe stream equivalent is `toMap(LedgerEvent::eventId, e -> e, BinaryOperator.maxBy(Comparator.comparingInt(LedgerEvent::version)))`. Record equality is the wrong tool: `distinct()` removes exact redeliveries only, and a corrected version is a different record.\n\n**Step 2: aggregate the survivors per account.**\n\n```java\nrecord Summary(long netMinor, long events) {}\n\nMap<String, Summary> byAccount = latest.values().stream()\n        .collect(Collectors.groupingBy(LedgerEvent::accountId, TreeMap::new,\n                Collectors.teeing(Collectors.summingLong(LedgerEvent::amountMinor),\n                                  Collectors.counting(), Summary::new)));\n```\n\nDeduplication must come **before** grouping: if version 2 of an event moves it from account A to account B, grouping first would count version 1 under A and version 2 under B.\n\n**Cost.** Expected O(n) time and O(d) extra memory for *d* distinct ids. Sorting by (eventId, version) is O(n log n) and needs no map, which is the way out when memory is the limit. A nested scan is O(n²): about 2 × 10¹² comparisons here.\n\n**Before calling it done.** Two events with the same id and version but different content are a data-quality problem that should be detected, not resolved silently. A null `accountId` makes `groupingBy` throw, and a null `eventId` would silently become one shared key in a `HashMap`. `summingLong` overflows silently; `Math.addExact` in a custom reduction fails loudly. A `TreeMap` makes the output order stable for tests and reports.',
    productionImplications:
      'This is the in-memory miniature of what every consumer of an at-least-once feed does: deduplicate on a business key, resolve versions by an explicit rule, then derive aggregates. The same decisions decide correctness in production. "Last one wins" by arrival order produces wrong balances when a partition is replayed or events arrive out of order; deduplicating on whole-object equality lets corrections through as new events; and aggregating before deduplicating double-counts. At production scale the map becomes a table with a unique key and an upsert guarded by the version (`WHERE excluded.version > current.version`), which gives the same semantics with bounded memory and makes reprocessing idempotent.',
    misconceptions: [
      {
        claim: '`stream.distinct()` removes duplicate events.',
        correction:
          'It removes elements that are `equals`. For a record that means all components equal, so it drops exact redeliveries and keeps every corrected version.',
      },
      {
        claim: 'The last occurrence in the list is the newest version.',
        correction: 'An at-least-once feed can redeliver old versions after newer ones. The version field decides, not the position.',
      },
    ],
    modelAnswer:
      'I would do it in two steps. First I reduce the list to one event per eventId, keeping the highest version. That is one pass with a HashMap keyed by eventId and merge, where the merge function keeps whichever has the higher version; I do not rely on arrival order, because redeliveries can come late. I presize the map, since with up to two million entries the resizes are worth avoiding.\n\nThen I aggregate the values of that map by account: groupingBy the account id into a TreeMap so the output is deterministic, with a downstream that gives me the sum of the amounts as a long and the count, for example teeing of summingLong and counting into a small Summary record.\n\nThe order of the steps matters: a correction may move an event to another account, so I must deduplicate globally before grouping. Complexity is linear time and memory proportional to the distinct ids; sorting would be n log n, and checking each event against a list would be quadratic and hopeless at this size.\n\nBefore I call it done I would ask what should happen for the same id and version with different content, which I would flag instead of picking one, I would check nulls and overflow, and I would write tests for a redelivery, out-of-order versions, a correction that changes the account, and an empty list.',
    followUps: [
      {
        prompt: 'The events now arrive continuously from a topic instead of as a list. How does the deduplication change?',
        difficulty: 'advanced',
        keyPoints: [
          'State can no longer be "everything seen so far" in memory; it must be bounded or persisted',
          'Persist the latest version per eventId in a store with a unique key and a version-guarded upsert, in the same transaction as the effect',
          'Or keep a time-bounded deduplication window, sized from the maximum redelivery delay, and accept the stated risk beyond it',
          'Aggregates are maintained incrementally: apply the difference between the old and the new version',
        ],
        modelAnswer:
          'With a stream I cannot keep every id in a map forever, so the deduplication state has to be bounded or durable. The robust form is a table keyed by eventId holding the latest version, updated with an upsert that only applies when the incoming version is higher, in the same transaction as the change to the account aggregate. Then a redelivery or an older version is a no-op, and a restart loses nothing. If a database write per event is too expensive, I can keep a window of recent ids in memory or in Redis with a TTL derived from how late redeliveries can be, but then I must say explicitly that duplicates older than the window are not caught. The aggregate itself becomes incremental: for a correction I apply the difference between the new and the previous version.',
      },
      {
        prompt: 'A corrected version arrives after the per-account totals were already published to another system. How do you design for that?',
        difficulty: 'expert',
        keyPoints: [
          'Treat totals as derived data that can change; publish them with a version or as-of marker so consumers can replace earlier values',
          'Emit corrections as adjustments (delta or retraction plus new value), not by silently rewriting history',
          'Keep the per-event latest state so that the delta can be computed, including a move between accounts (subtract from one, add to the other)',
          'Consumers must apply updates idempotently; reconcile periodically against a full recomputation',
          'Agree on a cut-off after which corrections go through an explicit adjustment process',
        ],
        modelAnswer:
          'I would design for it from the start by treating the published totals as derived and revisable. Each published total carries a version or an as-of position, so the consumer can replace an older value instead of adding to it. When a correction arrives I look up the previous version of that event, compute the difference, and emit an adjustment; if the account changed, that is a subtraction from the old account and an addition to the new one. The consumer applies those idempotently, keyed by account and version. Because incremental pipelines drift, I would also run a periodic full recomputation and reconcile it against the published values. And for financial data there is usually a point, such as a closed period, after which a correction is no longer applied in place but booked as an explicit adjustment, which is a business rule I would ask about.',
      },
    ],
    prerequisites: ['HashMap and Map.merge', 'Collectors.groupingBy', 'At-least-once delivery'],
    versions: [{ tech: 'Java', range: '16+', note: 'Records need Java 16; `Collectors.teeing` needs Java 12.' }],
    references: [
      {
        title: 'Collectors (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html',
        kind: 'official',
      },
      {
        title: 'Map.merge (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html#merge(K,V,java.util.function.BiFunction)',
        kind: 'official',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11: Stream Processing, idempotence and exactly-once effects' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
])
