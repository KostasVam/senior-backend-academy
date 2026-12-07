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
  {
    id: 'collections-aggregation-005',
    tags: ['partitioningby', 'groupingby', 'empty-groups', 'downstream-collectors'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Splitting amounts by sign with two different collectors',
    prompt:
      '`amounts` is a `List<Long>` that contains only positive values.\n\nTrue or false: `amounts.stream().collect(Collectors.partitioningBy(a -> a < 0, Collectors.counting()))` returns a map that contains the key `true` mapped to `0`, whereas `amounts.stream().collect(Collectors.groupingBy(a -> a < 0, Collectors.counting()))` returns a map with no `true` key at all.',
    answer: true,
    explanation:
      'The statement is true. The two collectors look interchangeable for a boolean classifier, but they build their maps differently.\n\n- **`partitioningBy`** always produces a map with exactly two entries, `false` and `true`. If a partition receives no elements, its value is the downstream collector applied to nothing: `0L` for `counting()`, an empty list for the default `toList()`, an empty `Optional` for `maxBy`.\n- **`groupingBy`** creates a key only when the first element mapped to it arrives. With only positive values, every element maps to `false`, so the result is `{false=3}` for three elements, and `get(true)` returns `null`.\n\nThe practical consequence: code that reads `result.get(true)` and unboxes it works with `partitioningBy` and throws `NullPointerException` with `groupingBy` on inputs where one side is empty.',
    productionImplications:
      'A daily report that splits payments into "refunds" and "charges" with `groupingBy` works every day until a day without refunds, when `map.get(true)` returns `null` and an unboxing or a `.size()` call throws. Use `partitioningBy` for two-way splits that are read unconditionally, or read `groupingBy` results with `getOrDefault`. The same "no empty groups" rule applies to every `groupingBy` key: a merchant with no orders in the input does not appear in the result, so a report that must list all merchants has to start from the merchant list and join the aggregates onto it.',
    misconceptions: [
      {
        claim: '`groupingBy` with a boolean classifier is the same as `partitioningBy`.',
        correction: '`groupingBy` only creates keys that occur in the data. `partitioningBy` always has both `true` and `false`, with an empty downstream result where there were no elements.',
      },
      {
        claim: 'An aggregation result contains a zero entry for every category that had no data.',
        correction: 'Grouping collectors never produce empty groups. Categories that must always appear need to be supplied separately.',
      },
    ],
    modelAnswer:
      'True. partitioningBy always returns a map with both keys, and an empty partition gets the downstream collector\'s result for no elements, which is zero for counting. groupingBy only creates a key when an element maps to it, so with only positive amounts there is just a false key and get of true returns null. That difference matters for code that reads both sides unconditionally; I use partitioningBy for two-way splits, and for groupingBy results I read with getOrDefault or start from the full list of categories.',
    followUps: [
      {
        prompt: 'A report must list every merchant from the merchant table with its order total, including merchants with no orders today. How do you build it?',
        difficulty: 'intermediate',
        keyPoints: [
          'groupingBy over the orders only yields merchants that have orders',
          'Start from the list of all merchants and look up each total with getOrDefault(merchant, 0L)',
          'Or pre-populate a map with zeros and merge the order amounts into it',
          'In SQL the equivalent is a LEFT JOIN from merchants to the aggregated orders with COALESCE',
        ],
      },
      {
        prompt: 'You need the refunded and non-refunded totals and also the count of each side in one pass. Which collector composition do you use?',
        difficulty: 'intermediate',
        keyPoints: [
          'partitioningBy(Order::refunded, summarizingLong(Order::amountMinor)) gives count, sum, min, max and average per side',
          'Or partitioningBy with teeing(summingLong(...), counting(), Summary::new) for exactly two values',
          'Both sides are always present, so the result can be read without null checks',
          'One pass over the data instead of four separate streams',
        ],
      },
    ],
    prerequisites: ['Collectors.groupingBy', 'Downstream collectors'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title: 'Collectors.partitioningBy (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html#partitioningBy(java.util.function.Predicate,java.util.stream.Collector)',
        kind: 'official',
      },
      {
        title: 'Collectors.groupingBy (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html#groupingBy(java.util.function.Function,java.util.stream.Collector)',
        kind: 'official',
      },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-aggregation-006',
    tags: ['filtering', 'flatmapping', 'collectingandthen', 'downstream-collectors'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Per-merchant refunds, tags and largest order',
    prompt:
      'Complete the three aggregations so that each compiles and produces what its comment says. `orders` is a `List<Order>`, and the static members of `java.util.stream.Collectors` are imported.',
    template: {
      language: 'java',
      code: code`
        record Order(String merchant, long amountMinor, boolean refunded, List<String> tags) {}

        // 1. Number of refunded orders per merchant. Every merchant that has orders
        //    must appear, with 0 if none of its orders was refunded.
        Map<String, Long> refundsByMerchant = orders.stream()
                {{refunds}};

        // 2. The distinct tags used by each merchant across all of its orders.
        Map<String, Set<String>> tagsByMerchant = orders.stream()
                .collect(groupingBy(Order::merchant, {{tags}}));

        // 3. The largest order of each merchant (every group has at least one order).
        Map<String, Order> largestByMerchant = orders.stream()
                .collect(groupingBy(Order::merchant, {{largest}}));
      `,
    },
    blanks: [
      {
        id: 'refunds',
        options: [
          {
            id: 'filtering',
            text: '`.collect(groupingBy(Order::merchant, filtering(Order::refunded, counting())))`',
            rationale:
              'Correct. Every order is classified first, so every merchant gets a group; `filtering` then passes only refunded orders to `counting()`, which yields 0 for a group where none pass.',
          },
          {
            id: 'filter-first',
            text: '`.filter(Order::refunded).collect(groupingBy(Order::merchant, counting()))`',
            rationale:
              'The counts are right for merchants with refunds, but a merchant without any refunded order never reaches `groupingBy`, so it is missing from the map instead of mapped to 0.',
          },
          {
            id: 'counting',
            text: '`.collect(groupingBy(Order::merchant, counting()))`',
            rationale: 'This counts all orders per merchant, refunded or not.',
          },
          {
            id: 'partitioning',
            text: '`.collect(partitioningBy(Order::refunded, counting()))`',
            rationale: 'This produces a `Map<Boolean, Long>` with the total number of refunded and non-refunded orders across all merchants, which does not match the declared type.',
          },
        ],
        answer: 'filtering',
      },
      {
        id: 'tags',
        options: [
          {
            id: 'flatmapping-set',
            text: '`flatMapping(o -> o.tags().stream(), toSet())`',
            rationale: 'Correct. `flatMapping` turns each order into the stream of its tags and feeds every tag to `toSet()`, which removes duplicates.',
          },
          {
            id: 'mapping-set',
            text: '`mapping(Order::tags, toSet())`',
            rationale: 'This collects the tag *lists* themselves: a `Set<List<String>>`, which does not match `Set<String>`.',
          },
          {
            id: 'flatmapping-list',
            text: '`flatMapping(o -> o.tags().stream(), toList())`',
            rationale: 'The flattening is right, but a list keeps duplicate tags and its type `List<String>` does not match the declared `Set<String>`.',
          },
        ],
        answer: 'flatmapping-set',
      },
      {
        id: 'largest',
        options: [
          {
            id: 'collecting-and-then',
            text: '`collectingAndThen(maxBy(Comparator.comparingLong(Order::amountMinor)), Optional::get)`',
            rationale:
              'Correct. `maxBy` yields an `Optional<Order>` per group, and `collectingAndThen` applies a finisher to each result. Unwrapping is safe because `groupingBy` never creates an empty group.',
          },
          {
            id: 'max-by',
            text: '`maxBy(Comparator.comparingLong(Order::amountMinor))`',
            rationale: 'This produces `Map<String, Optional<Order>>`, which does not match the declared `Map<String, Order>`.',
          },
          {
            id: 'reducing',
            text: '`reducing(BinaryOperator.maxBy(Comparator.comparingLong(Order::amountMinor)))`',
            rationale: 'The one-argument `reducing` also returns an `Optional<Order>`, because it has no identity value for an empty input.',
          },
          {
            id: 'summing',
            text: '`summingLong(Order::amountMinor)`',
            rationale: 'This gives the total amount per merchant as a `Long`, not the largest order.',
          },
        ],
        answer: 'collecting-and-then',
      },
    ],
    explanation:
      'Downstream collectors are the tools for per-group work, and three of them mirror stream operations:\n\n- **`filtering(predicate, downstream)`** (Java 9) is `filter` applied **inside** each group. The difference from filtering the stream first is which groups exist: a stream-level `filter` removes elements before they are classified, so groups that would end up empty are never created. Filtering inside the group keeps every group and lets the downstream collector produce its "empty" result, 0 for `counting()`.\n- **`flatMapping(mapper, downstream)`** (Java 9) is `flatMap` inside each group: one element becomes zero or more elements for the downstream collector.\n- **`collectingAndThen(downstream, finisher)`** transforms each group\'s result, here from `Optional<Order>` to `Order`. `Optional::get` is safe only because groups are never empty; for a `partitioningBy` partition it would not be.\n\n`mapping(f, downstream)` is the third relative, `map` inside each group.',
    productionImplications:
      'The "filter first, then group" pattern is a common source of incomplete reports: dashboards that show only merchants with refunds, or alerting that treats a missing key as "no data" instead of "zero". Decide whether zero-valued groups must appear and choose stream-level `filter` or `filtering` accordingly; write a test with a group that has no matching elements. `flatMapping` over large nested lists can create big intermediate sets per key; if only counts are needed, count instead of collecting.',
    misconceptions: [
      {
        claim: '`stream.filter(p).collect(groupingBy(...))` and `groupingBy(..., filtering(p, ...))` always give the same result.',
        correction: 'They give the same values for groups that have matching elements, but only `filtering` keeps groups with none, mapped to the downstream collector\'s empty result.',
      },
      {
        claim: 'Calling `Optional::get` on the result of `maxBy` inside `groupingBy` is unsafe.',
        correction: 'It is safe there, because `groupingBy` never creates an empty group. It is unsafe with `partitioningBy`, whose partitions can be empty.',
      },
    ],
    modelAnswer:
      'For the refunds I group by merchant first and use filtering inside the group, with counting downstream, so every merchant appears and those without refunds get zero; filtering the stream before grouping would drop them. For the tags I use flatMapping from each order to the stream of its tags into a set. For the largest order I use maxBy with a comparator on the amount, wrapped in collectingAndThen with Optional::get, which is safe because groupingBy never produces an empty group.',
    followUps: [
      {
        prompt: 'Why can `Optional::get` in the third aggregation not be reused after `partitioningBy(Order::refunded, ...)`?',
        difficulty: 'intermediate',
        keyPoints: [
          'partitioningBy always creates both partitions, even when one receives no elements',
          'maxBy on an empty partition yields Optional.empty(), and get throws NoSuchElementException',
          'Keep the Optional in the result type, or map it with orElse or orElseThrow with a clear message',
        ],
      },
      {
        prompt: 'Tags must be counted per merchant (how often each tag was used), sorted by tag. Write the downstream collector.',
        difficulty: 'advanced',
        keyPoints: [
          'flatMapping(o -> o.tags().stream(), groupingBy(Function.identity(), TreeMap::new, counting()))',
          'The result type becomes Map<String, Map<String, Long>>',
          'The inner TreeMap gives tag order; the outer map type is a separate choice',
          'For very large inputs consider whether a nested map per merchant fits in memory',
        ],
      },
    ],
    prerequisites: ['Collectors.groupingBy', 'flatMap', 'Optional'],
    versions: [{ tech: 'Java', range: '16+', note: '`filtering` and `flatMapping` need Java 9; the `record` needs Java 16.' }],
    references: [
      {
        title: 'Collectors (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html',
        kind: 'official',
      },
    ],
    hints: ['Which merchants reach `groupingBy` if the stream is filtered before it?', 'What does `maxBy` return, and when can that be empty?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-aggregation-007',
    tags: ['groupingby', 'composite-key', 'key-collision', 'records'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A store totals report with one store too many in a total',
    prompt:
      'A report shows sales totals per store. Region codes look like `EU`, `EU1` and `US`; store codes are unpadded numbers within a region, such as `7`, `20` and `120`. Finance reports that the total of one store is larger than the sum of its receipts, and that another store is missing from the report altogether.\n\nSelect the **one line** that causes this.',
    snippet: {
      language: 'java',
      code: code`
        record Sale(String region, String storeCode, long amountMinor) {}

        static Map<String, Long> totalsByStore(List<Sale> sales) {
            Map<String, Long> totals = sales.stream()
                    .collect(Collectors.groupingBy(
                            s -> s.region() + s.storeCode(),
                            TreeMap::new,
                            Collectors.summingLong(Sale::amountMinor)));
            return Collections.unmodifiableMap(totals);
        }
      `,
    },
    answer: [6],
    lineNotes: {
      '1': '`long` minor units are a sound representation for the amounts. The record is also a good candidate for the key, but the key is not built from it.',
      '7': 'The map factory only decides the map type and the order of keys. A `TreeMap` of strings does not merge distinct strings.',
      '8': '`summingLong` adds every amount of a group correctly. The problem is which sales end up in the same group.',
      '9': 'Wrapping the result in a read-only view changes nothing about its contents.',
    },
    explanation:
      'Line 6 builds the grouping key by concatenating two strings without a separator. Different (region, store) pairs can produce the same string:\n\n- region `EU1`, store `20` → `EU120`\n- region `EU`, store `120` → `EU120`\n\nBoth stores land in one group: that total contains the sales of two stores, and the second store disappears from the report.\n\nThe robust fix is a composite key with real structure instead of a string:\n\n```java\nrecord StoreKey(String region, String storeCode) {}\n\nMap<StoreKey, Long> totals = sales.stream()\n        .collect(Collectors.groupingBy(\n                s -> new StoreKey(s.region(), s.storeCode()),\n                () -> new TreeMap<>(Comparator.comparing(StoreKey::region)\n                                              .thenComparing(StoreKey::storeCode)),\n                Collectors.summingLong(Sale::amountMinor)));\n```\n\nA record provides `equals` and `hashCode` over its components, so two keys are equal only if both components are. A separator such as `region + "|" + storeCode` also works, but only as long as the separator can never occur in either part, which is a rule someone has to remember and enforce. A `List.of(region, storeCode)` key works too, at the cost of readability.',
    productionImplications:
      'Concatenated keys are a frequent cause of silently merged data in aggregations, caches (`cache.get(userId + orderId)`), idempotency keys and database natural keys. The failure appears only for specific value combinations, so tests with tidy data pass, and the symptom, a total that is too large and an entity that is missing, looks like a data problem upstream. Use typed composite keys (records in Java, tuples or dataclasses in Python), and if a string key is required, encode it unambiguously with a separator that is escaped or forbidden in the parts, or with length prefixes.',
    misconceptions: [
      {
        claim: 'Concatenating the fields of a composite key gives a unique key as long as each field is unique within its own scope.',
        correction: 'Without an unambiguous separator, different splits of the same string collide: "EU1" + "20" equals "EU" + "120".',
      },
      {
        claim: 'A record cannot be used as a TreeMap key.',
        correction: 'It can, with a comparator, or by implementing `Comparable`. In a `HashMap` it works directly, because records generate `equals` and `hashCode`.',
      },
    ],
    modelAnswer:
      'It is line six, the key. Concatenating region and store code without a separator is ambiguous: EU1 plus 20 and EU plus 120 are both EU120, so two stores are summed into one group and the other store disappears. I would use a record with the two fields as the key, which gets equals and hashCode over both components, and give the TreeMap a comparator on region then store code. A separator would also work, but only if it can never appear in the data, which is an assumption I would rather not depend on.',
    followUps: [
      {
        prompt: 'The same report is produced in SQL with `GROUP BY region || store_code`. Is it affected, and what is the right query?',
        difficulty: 'intermediate',
        keyPoints: [
          'Yes: the concatenated expression collides the same way',
          'GROUP BY region, store_code groups by the pair of values',
          'Concatenation also loses the ability to use an index on (region, store_code) for the grouping',
          'NULL handling differs too: concatenation with NULL yields NULL in standard SQL, merging all such rows',
        ],
      },
      {
        prompt: 'An idempotency key for a payment API is built as `merchantId + orderId`. What can go wrong, and how do you design the key?',
        difficulty: 'advanced',
        keyPoints: [
          'Two different (merchant, order) pairs can produce the same string, so a legitimate payment is rejected as a duplicate or, worse, returns another merchant\'s stored response',
          'Scope the key per caller: a unique constraint on (merchant_id, idempotency_key) as separate columns',
          'If one string is needed, use an unambiguous encoding such as a delimiter forbidden in both parts or length prefixes',
          'Hashing the concatenation does not help, because the collision exists before hashing',
        ],
      },
    ],
    prerequisites: ['Collectors.groupingBy', 'equals and hashCode of records'],
    versions: [{ tech: 'Java', range: '16+', note: 'Records need Java 16; the defect is independent of them.' }],
    references: [
      {
        title: 'Collectors.groupingBy (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html#groupingBy(java.util.function.Function,java.util.function.Supplier,java.util.stream.Collector)',
        kind: 'official',
      },
      {
        title: 'Java Language Specification (SE 21): 8.10 Record Classes',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.10',
        kind: 'spec',
      },
    ],
    hints: ['Build the key by hand for region `EU1`, store `20`, and for region `EU`, store `120`.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-aggregation-008',
    tags: ['groupingby', 'tomap', 'map-merge', 'concurrency', 'code-review'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'groupingBy, toMap or a loop with Map.merge',
    prompt:
      'In a code review a colleague asks why the team writes per-key aggregates in three different ways: `Collectors.groupingBy` with downstream collectors, `Collectors.toMap` with a merge function, and an explicit loop with `Map.merge` or `computeIfAbsent`.\n\nCompare the three on readability, handling of duplicates and nulls, ordering, performance and memory, and concurrency. Then say which you would choose for: (a) a one-off summary of a list already in memory, (b) a long-lived in-memory aggregate updated by many request threads, and (c) totals over a 50 GB input file.',
    rubric: [
      { id: 'semantics', text: 'Describes what each builds: groupingBy collects a group per key and reduces it with a downstream collector; toMap builds one value per key with an explicit merge; the loop updates an existing map in place', weight: 3, level: 'must' },
      { id: 'duplicates-nulls', text: 'Knows the sharp edges: toMap without a merge function throws on a duplicate key; groupingBy rejects a null key; toMap and Map.merge reject null values', weight: 3, level: 'must' },
      { id: 'ordering', text: 'Notes that the default map type of both collectors is unspecified (in practice HashMap) and that order must be requested with a map factory', weight: 2, level: 'must' },
      { id: 'choice-a', text: 'Chooses a collector for (a), and justifies groupingBy versus toMap by the shape of the result', weight: 2, level: 'must' },
      { id: 'choice-b', text: 'For (b) uses a ConcurrentHashMap with atomic per-key updates (merge, compute, or LongAdder values), not a collector, and mentions visibility and contention', weight: 3, level: 'senior' },
      { id: 'choice-c', text: 'For (c) reads the file as a stream or in chunks with bounded memory, aggregates incrementally, and considers whether the key space fits in memory, or pushes the work to a database or batch engine', weight: 2, level: 'senior' },
      { id: 'performance', text: 'Reasons about cost: one pass in all cases, intermediate lists in groupingBy with toList, boxing, presizing, and that parallel collection pays a merge cost', weight: 2, level: 'senior' },
      { id: 'team-guidance', text: 'Turns the comparison into team guidance: a default per situation, tests for duplicates and nulls, and consistency over personal preference', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Claims that the three approaches are interchangeable in every respect',
      'Uses a collector to update a shared map from many threads',
      'Proposes reading the 50 GB file into a list before aggregating',
      'Is unaware that two-argument toMap throws on duplicate keys',
    ],
    explanation:
      'The rubric lists signals of a strong answer, not one required design.\n\n**What each one is.**\n\n- `groupingBy(classifier, mapFactory, downstream)` is declarative grouping: a key per element, and a downstream collector that reduces each group (`counting`, `summingLong`, `mapping`, `filtering`, `teeing`). It reads well when the result is "per key, something about all its elements".\n- `toMap(keyFn, valueFn, mergeFn, mapFactory)` produces one value per key directly and makes the duplicate rule explicit. Without `mergeFn` it throws `IllegalStateException` on the first duplicate, which is a feature when keys must be unique.\n- A loop with `merge` or `computeIfAbsent` updates a map that already exists and can update several structures in one pass.\n\n**Sharp edges.** In the JDK (observed on 21), `groupingBy` throws `NullPointerException` for a null key, `toMap` throws it for a null value, and so does `Map.merge`; the `Collectors` documentation does not specify the first two. The map type of both collectors is also unspecified (a `HashMap` in practice); pass `TreeMap::new` or `LinkedHashMap::new` when order matters. `groupingBy` never creates empty groups.\n\n**Cost.** All are one pass. `groupingBy` with `toList()` materialises every group before you reduce it; a downstream reduction such as `summingLong` does not. Boxing of `Long` values is common to all three unless the loop uses primitive accumulators. In parallel, collectors build partial maps and merge them, which costs a lot when there are many keys; `groupingByConcurrent` avoids the merge but drops ordering.\n\n**The three situations.**\n\n- (a) A collector. `groupingBy` with a downstream reduction for "per key, aggregate"; `toMap` when each key should map to one derived value and duplicates need an explicit rule.\n- (b) Not a collector at all: collectors build a new map from a finite source. A long-lived shared aggregate is a `ConcurrentHashMap` updated with `merge` or `compute` (atomic per key), or with `LongAdder` values for hot counters. Readers see weakly consistent iteration, and snapshots must be taken explicitly if a consistent view is needed.\n- (c) Stream the file (`Files.lines` in try-with-resources, or a buffered reader), aggregate incrementally into a map of totals, and check that the number of distinct keys fits in memory. If it does not, sort or partition by key on disk, load into a database and use `GROUP BY`, or use a batch engine. Parallelism only helps if parsing is the bottleneck and the input can be split.',
    productionImplications:
      'Most production defects in this area are not about choosing the "wrong" API but about its edge cases appearing with real data: the first duplicate id that makes `toMap` throw in a nightly job, a null merchant that breaks `groupingBy`, a report whose order changes between runs, a shared `HashMap` updated from a parallel stream. Agreeing on team defaults (collectors for one-shot transformations, concurrent maps with atomic updates for shared state, explicit map factories when order matters) and testing duplicates, nulls and empty input removes most of them. For large inputs, memory is decided by the number of distinct keys, not the number of records, so estimate the key cardinality before choosing an in-memory design.',
    misconceptions: [
      {
        claim: '`groupingBy` and `toMap` are just two spellings of the same operation.',
        correction: 'They differ in duplicate handling, null rules and the shape of the result. `toMap` without a merge function throws on duplicates; `groupingBy` collects them into a group.',
      },
      {
        claim: 'A parallel stream with a collector is the fastest way to aggregate a large input.',
        correction: 'Parallel collection merges per-thread maps, which can dominate with many keys, and the input must be splittable. For files, parsing and I/O usually decide the speed.',
      },
    ],
    modelAnswer:
      'They answer slightly different questions. groupingBy says "per key, aggregate all its elements", with a downstream collector doing the reduction. toMap says "one value per key", and its merge function makes the duplicate rule explicit; without it, a duplicate key throws, which I sometimes want. A loop with merge or computeIfAbsent updates a map that already exists. The edge cases I always check: groupingBy throws on a null key, toMap and merge throw on null values, and the default map type of both collectors is unspecified, so if order matters I pass a TreeMap or LinkedHashMap factory.\n\nFor a one-off summary of a list I use a collector: groupingBy with summingLong or teeing for aggregates, toMap when each key maps to one value. For a long-lived aggregate updated by request threads, a collector is the wrong tool, because collectors build a new map from a finite source. I use a ConcurrentHashMap with merge or compute, which are atomic per key, or LongAdder values for hot counters. For a 50 GB file I stream it with Files.lines in try-with-resources and aggregate incrementally, and before that I estimate how many distinct keys there are, because that decides the memory. If the keys do not fit, I would load it into a database and group there, or partition by key on disk first.',
    followUps: [
      {
        prompt: 'In case (b), the metrics endpoint must return a consistent snapshot of all totals, so that the grand total equals the sum of the per-key totals. How do you provide it?',
        difficulty: 'advanced',
        keyPoints: [
          'Iteration over a ConcurrentHashMap is weakly consistent: updates during the iteration may or may not be seen, so sums can disagree',
          'Options: a read-write lock where updates take the read lock and the snapshot takes the write lock briefly; or an immutable map swapped atomically with copy-on-write for low write rates',
          'Or route all updates through a single writer thread or an actor that also serves snapshots',
          'Each option trades update throughput for snapshot consistency; state which is needed',
        ],
        modelAnswer:
          'Iterating a ConcurrentHashMap while it is being updated is weakly consistent, so the per-key values I read come from slightly different moments and the grand total can disagree with their sum. If I need a consistent snapshot, I have to pay for it somewhere. One option is a read-write lock used the other way round: updates take the shared lock, because they are already atomic per key, and the snapshot takes the exclusive lock briefly to copy the map. If writes are rare, an immutable map replaced atomically on each update is simpler. If throughput matters most, a single writer that applies updates in order and serves snapshots is the cleanest. I would choose based on how often snapshots are taken and how much contention the update path can tolerate.',
      },
      {
        prompt: 'In case (c) the number of distinct keys turns out to be 400 million. What do you do?',
        difficulty: 'expert',
        keyPoints: [
          'A HashMap entry with boxed keys and values costs on the order of 50 to 100 bytes (about 90 measured with Long keys and values on a 64-bit JDK 21), so 400 million keys need tens of gigabytes: it does not fit a typical heap',
          'External approach: partition records by hash of key into N files, then aggregate each partition in memory, or sort by key externally and aggregate runs',
          'Or load into a database or columnar engine and GROUP BY, which handles spilling to disk',
          'If an approximate answer suffices, probabilistic sketches for distinct counts or frequent keys trade accuracy for bounded memory',
        ],
        modelAnswer:
          'Then an in-memory map is out: with boxed keys and values each entry costs somewhere around fifty to a hundred bytes, so four hundred million keys are tens of gigabytes. I would partition the input by a hash of the key into, say, a few hundred files in one pass, and then aggregate each partition in memory, since every key lands in exactly one partition. An external sort by key followed by aggregating consecutive runs works too. Often the pragmatic answer is to load the file into a database or a columnar engine and let GROUP BY spill to disk for me. And if the consumer only needs approximate figures, such as distinct counts or top keys, probabilistic sketches trade a little accuracy for bounded memory.',
      },
    ],
    prerequisites: ['Collectors.groupingBy and toMap', 'Map.merge', 'ConcurrentHashMap'],
    versions: [{ tech: 'Java', range: '9+', note: 'Map.merge and the collectors exist since Java 8; filtering and flatMapping need Java 9, teeing Java 12.' }],
    references: [
      {
        title: 'Collectors (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html',
        kind: 'official',
      },
      {
        title: 'ConcurrentHashMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html',
        kind: 'official',
      },
      {
        title: 'Map (Java SE 21 API): merge, compute and computeIfAbsent',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html',
        kind: 'official',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 10, Batch Processing' },
    ],
    estimatedSeconds: 540,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'claims', 'references', 'versions'],
      fingerprint: 'a3ed5cc30a5741bf',
      limitations: 'Collector and CHM semantics were checked in docs and by running JDK 21.0.5. The DDIA chapter locator and the choice for each of the three scenarios were not verified; the latter is judgement.',
    },
  },
])
