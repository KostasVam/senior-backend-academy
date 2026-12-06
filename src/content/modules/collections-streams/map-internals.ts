import { code, defineQuestions } from '@/content/define'

export default defineQuestions('collections-streams', 'map-internals', [
  {
    id: 'collections-map-001',
    tags: ['hashmap', 'collisions', 'treeification', 'resize', 'internals'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'What HashMap.put does for a colliding key',
    prompt:
      'A `HashMap` (Java 8 or later) has a table of 64 buckets and holds exactly 48 entries, its resize threshold at the default load factor. One bucket already contains a linked chain of 8 entries. `put(key, value)` is called with a **new** key that belongs in that bucket.\n\nPut the steps of this call in the order in which they happen.',
    items: [
      { id: 'hash', text: '`key.hashCode()` is called and its upper 16 bits are XORed into the lower 16 bits.' },
      { id: 'index', text: 'The bucket is selected as `hash & (table.length - 1)`.' },
      { id: 'walk', text: 'The chain is walked: for each node the stored hash is compared first, and `equals` is called only when the hashes match.' },
      { id: 'append', text: 'No equal key is found, so a new node is linked at the tail of the chain.' },
      { id: 'treeify', text: 'The bucket is converted from a linked chain into a red-black tree.' },
      { id: 'resize', text: 'The size becomes 49, which exceeds the threshold, so the table is doubled to 128 buckets and every bucket is split in two.' },
    ],
    order: ['hash', 'index', 'walk', 'append', 'treeify', 'resize'],
    explanation:
      '`HashMap.put` follows one path:\n\n1. **Hash.** `hashCode()` is called once and "spread": `h ^ (h >>> 16)`. Because the bucket index uses only the low bits, this lets the high bits take part.\n2. **Index.** The table length is always a power of two, so `hash & (length - 1)` is a cheap modulo.\n3. **Search the bucket.** Each node stores its hash. The stored hash is compared first, then reference equality, and `equals` only on a hash match. This is where an existing key would have its value replaced.\n4. **Insert.** A new key is appended at the tail of the chain.\n5. **Treeify.** If the chain already held 8 nodes, so that the new one is the ninth, and the table has at least 64 buckets, the bucket becomes a red-black tree ordered by hash, then by `compareTo` when the keys are `Comparable`. With a smaller table the map resizes instead, because a long chain in a small table usually means the table is too small.\n6. **Resize.** Only after the insert, `++size > threshold` is checked. The table doubles; each bucket is split into a "low" and a "high" half according to one more bit of the hash, so nodes either stay at index `i` or move to `i + oldLength`. A tree bucket that shrinks to 6 nodes or fewer in a split turns back into a chain.\n\nTreeification bounds the damage of bad hashing: a bucket with *n* colliding keys costs O(log n) per lookup instead of O(n), provided the hashes differ or the keys are mutually comparable.',
    productionImplications:
      'Knowing the path explains the practical rules. `hashCode` quality decides everything: a poor hash on a hot key type turns O(1) lookups into tree or chain searches, and before Java 8 crafted colliding keys (for example request parameter names) were a denial-of-service vector. Resizing rehashes the whole table, so a map that grows to millions of entries from the default capacity resizes about twenty times; presize it when the size is known. A `HashMap` never shrinks its table, so a map that was once huge keeps its memory after `clear()`. And none of this is safe under concurrent modification: racing resizes can lose entries.',
    misconceptions: [
      {
        claim: 'HashMap calls `equals` on every key in the bucket.',
        correction: 'It compares the cached hash values first and calls `equals` only for nodes whose full hash matches.',
      },
      {
        claim: 'A bucket becomes a tree as soon as it has more than eight entries.',
        correction: 'Only when the table has at least 64 buckets. In a smaller table the map resizes instead, which usually spreads the chain.',
      },
      {
        claim: 'Since Java 8 a bad `hashCode` no longer matters, because buckets become trees.',
        correction:
          'Trees limit the worst case to O(log n) per operation and cost about twice the memory per node. If all hashes are identical and the keys are not `Comparable`, lookups in the tree can still degrade to a linear search.',
      },
    ],
    modelAnswer:
      'Put calls hashCode once and spreads it by XORing the high sixteen bits into the low ones, because the bucket index is just the hash masked with table length minus one. It then walks the bucket, comparing the stored hash first and calling equals only on a match; if it finds the key it replaces the value. Otherwise it appends a new node at the tail. If the chain already had eight nodes and the table has at least sixty-four buckets, the bucket is turned into a red-black tree. Finally it increments the size, and if that exceeds capacity times the load factor it doubles the table and splits each bucket in two by one extra hash bit. So in this case all of it happens: append, treeify, then resize.',
    followUps: [
      {
        prompt: 'An attacker, or a bug, makes n `String` keys share one hash code. What does inserting all of them cost on Java 7 and on Java 17?',
        difficulty: 'advanced',
        keyPoints: [
          'Java 7: one linked chain, each insert scans it: O(n squared) in total',
          'Java 8 and later: the bucket is a red-black tree and String is Comparable, so each insert is O(log n): O(n log n) in total',
          'Resizing does not help, because identical hashes never separate',
          'JEP 180 introduced the tree bins for exactly this case',
        ],
      },
      {
        prompt: 'Why can two threads calling `put` on a plain `HashMap` lose an entry even when they use different keys?',
        difficulty: 'advanced',
        keyPoints: [
          'Both may read the same empty bucket and each write its own first node; the second write overwrites the first',
          'A concurrent resize can transfer nodes while another thread inserts into the old table',
          'size is a plain field, so its updates are lost as well',
          'Use ConcurrentHashMap, or confine the map to one thread',
        ],
      },
    ],
    prerequisites: ['Hash tables', 'hashCode and equals contract', 'Load factor'],
    versions: [{ tech: 'Java', range: '8+', note: 'Tree bins were added in Java 8 (JEP 180).' }],
    references: [
      {
        title: 'HashMap (Java SE 21 API), including the implementation notes',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html',
        kind: 'official',
      },
      { title: 'JEP 180: Handle Frequent HashMap Collisions with Balanced Trees', url: 'https://openjdk.org/jeps/180', kind: 'spec' },
    ],
    hints: ['The resize check happens after the new entry is in place.', 'Treeification is decided at the moment the node is appended.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'collections-map-002',
    tags: ['hashmap', 'mutable-keys', 'hashcode', 'lost-entry'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Changing a key after it was put into a HashMap',
    prompt: 'What does this program print? The six values are shown in order, one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.ArrayList;
          import java.util.HashMap;
          import java.util.List;
          import java.util.Map;

          public class MutableKey {
              public static void main(String[] args) {
                  Map<List<String>, Integer> limits = new HashMap<>();
                  List<String> pair = new ArrayList<>(List.of("EUR"));
                  limits.put(pair, 100);

                  pair.add("USD");

                  System.out.println(limits.get(pair));
                  System.out.println(limits.containsKey(List.of("EUR")));
                  System.out.println(limits.size());

                  limits.put(pair, 200);
                  System.out.println(limits.size());
                  System.out.println(limits.remove(pair));
                  System.out.println(limits);
              }
          }
        `,
        expectedOutput: 'null\nfalse\n1\n2\n200\n{[EUR, USD]=100}\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`null`, `false`, `1`, `2`, `200`, `{[EUR, USD]=100}`',
        rationale:
          'Correct. After the mutation the entry sits in the bucket of the old hash but its key has the new content, so neither the new nor the old content finds it. A second `put` creates a second entry, `remove` finds only that one, and the orphan remains visible to iteration.',
      },
      {
        id: 'b',
        text: '`100`, `false`, `1`, `1`, `200`, `{}`',
        rationale:
          'This assumes the map tracks the key object. The map recorded the hash at insertion time; a lookup with the mutated key computes a different hash and never reaches the entry.',
      },
      {
        id: 'c',
        text: '`null`, `true`, `1`, `2`, `200`, `{[EUR, USD]=100}`',
        rationale:
          'A lookup with `[EUR]` does reach the right bucket and matches the stored hash, but the stored key object is now `[EUR, USD]`, so `equals` fails.',
      },
      {
        id: 'd',
        text: '`null`, `false`, `1`, `2`, `100`, `{[EUR, USD]=200}`',
        rationale:
          '`remove(pair)` uses the current hash of `pair` and therefore finds the entry inserted by the second `put`, with value 200. The original entry is the one that cannot be reached.',
      },
      {
        id: 'e',
        text: '`null`, `false`, `0`, `1`, `200`, `{}`',
        rationale: 'Mutating a key does not remove anything. The entry stays in the table and still counts toward `size()`.',
      },
    ],
    answer: 'a',
    explanation:
      'A `HashMap` computes the bucket from the key\'s hash **once, when the entry is inserted**, and stores that hash in the node. `ArrayList.hashCode()` depends on the elements, so adding `"USD"` changes the key\'s hash while the node stays where it is.\n\n- `get(pair)` hashes `[EUR, USD]`, looks in a different bucket (or compares against a different stored hash) and returns `null`.\n- `containsKey(List.of("EUR"))` hashes `[EUR]`, reaches the right node and matches the stored hash, but then `equals` compares `[EUR]` with the stored key, which is now `[EUR, USD]`: `false`.\n- `size()` is still 1. The entry exists but is unreachable by any lookup.\n- `put(pair, 200)` therefore inserts a **second** entry whose key is the same object: size 2.\n- `remove(pair)` finds the second entry and returns 200.\n- Printing iterates over the table and shows the orphan: a key the map displays but denies containing.',
    productionImplications:
      'This is how "impossible" states arise in caches and sets: an entity is added to a `HashSet`, a field used in `hashCode` changes (a classic case is a JPA entity whose generated id is assigned on persist), and afterwards `contains` is false, `remove` does nothing and the collection slowly fills with unreachable entries. Use immutable keys: records with immutable components, strings, enums, `List.copyOf` snapshots. If a key must change, remove the entry, change the key, and insert it again.',
    misconceptions: [
      {
        claim: 'The map holds a reference to the key, so it always sees the key\'s current state and stays consistent.',
        correction: 'It sees the current state for `equals`, but the bucket position and the cached hash are from insertion time. The two no longer agree.',
      },
      {
        claim: 'Looking the entry up with the key\'s original value still works.',
        correction: 'The original value leads to the right bucket, but `equals` is evaluated against the mutated key and fails.',
      },
    ],
    modelAnswer:
      'It prints null, false, one, two, two hundred, and then a map that still shows the mutated key with one hundred. HashMap decides the bucket from the hash at insertion and caches that hash in the node. Adding to the list changes its hashCode, so a lookup with the mutated key goes to the wrong place, and a lookup with the old content reaches the node but fails on equals because the stored key now has two elements. The entry is still counted and still shows up in iteration, but no lookup can reach it, so a second put creates a duplicate and remove only takes that one away. The rule is that map keys and set elements must not change in any way that affects equals or hashCode.',
    followUps: [
      {
        prompt: 'Would a `TreeMap` behave better with a key that is mutated after insertion?',
        difficulty: 'intermediate',
        keyPoints: [
          'No: the tree position reflects the ordering at insertion time',
          'After a mutation that changes the ordering, lookups descend the wrong path and may or may not find the entry',
          'The tree invariant is silently broken, which can also affect unrelated keys',
        ],
      },
      {
        prompt: 'How does `IdentityHashMap` differ, and when is it the right tool?',
        difficulty: 'advanced',
        keyPoints: [
          'It uses reference equality and System.identityHashCode, which never change',
          'Mutating a key cannot lose the entry, but two equal objects are different keys',
          'Useful for object-graph algorithms (visited sets, serialisation), not for value-based lookup',
        ],
      },
    ],
    prerequisites: ['HashMap buckets', 'hashCode and equals contract'],
    versions: [{ tech: 'Java', range: '9+', note: '`List.of` needs Java 9; the behaviour itself applies to all versions.' }],
    references: [
      {
        title: 'Map (Java SE 21 API): note on mutable keys',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html',
        kind: 'official',
      },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 11: Always override hashCode when you override equals; Item 17: Minimize mutability' },
    ],
    hints: ['When does a HashMap compute the bucket of an entry?', 'A lookup needs both the right bucket and a successful `equals`.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'collections-map-003',
    tags: ['concurrenthashmap', 'computeifabsent', 'atomicity', 'locking'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'A slow mapping function in ConcurrentHashMap.computeIfAbsent',
    prompt:
      'A multi-tenant service on Java 17 creates one client per tenant lazily:\n\n`clients.computeIfAbsent(tenantId, id -> connect(id))`\n\n`clients` is a `ConcurrentHashMap`, and `connect` performs a network handshake that takes about two seconds.\n\nWhich statements are true? Select all that apply.',
    options: [
      {
        id: 'once',
        text: 'If two threads make this call at the same moment for the same new tenant, `connect` runs once and both threads receive the same client.',
        rationale:
          'Correct. The method is atomic per key: the mapping function is applied at most once, and the second thread waits for the first and then sees the installed value.',
      },
      {
        id: 'same-bin',
        text: 'A thread inserting a **different** tenant can be blocked for those two seconds if its key falls into the same bin of the table.',
        rationale:
          'Correct. The function runs while the bin is locked. The documentation warns that other update operations may be blocked during the computation, which is why it should be short.',
      },
      {
        id: 'reads-block',
        text: 'Every `clients.get(...)` call blocks until the handshake has finished.',
        rationale: 'Reads do not take locks in `ConcurrentHashMap`. A `get` during the computation returns the existing value or `null` immediately.',
      },
      {
        id: 'exception',
        text: 'If `connect` throws, `null` is stored for that tenant and later calls return it without retrying.',
        rationale:
          'The exception propagates to the caller and no mapping is created, so the next call runs `connect` again. `ConcurrentHashMap` cannot store null values at all.',
      },
      {
        id: 'recursive',
        text: '`connect` may itself call `clients.computeIfAbsent` for another tenant, provided the two keys are different.',
        rationale:
          'The documentation says the mapping function must not modify the map. On Java 9 and later a nested update that lands in the same bin throws `IllegalStateException: Recursive update`; one in a different bin may appear to work, so the bug depends on how keys hash. On Java 8 such calls could loop forever.',
      },
      {
        id: 'null-result',
        text: 'If `connect` returns `null`, the call throws `NullPointerException`.',
        rationale: 'A null result is allowed: nothing is stored and the method returns `null`. Only a null key or a null function is rejected.',
      },
    ],
    answer: ['once', 'same-bin'],
    explanation:
      '`ConcurrentHashMap` locks individual **bins** (table slots) for updates and does not lock at all for reads. `computeIfAbsent` gives a strong guarantee for one key: the whole check-then-create step is atomic, so the mapping function is applied at most once and all callers see the same value.\n\nThat guarantee is paid for with a lock held **while the function runs**:\n\n- Callers for the same absent key wait for the result, which is intended.\n- Updates of other keys that hash to the same bin wait too, and so does a resize that needs to move that bin. With a two-second function this is a real stall for unrelated tenants.\n- Reads never block.\n\nThe function must also be well behaved: it must not modify other mappings of the same map (on Java 9 and later a recursive update in the same bin is detected and throws, while one in another bin may silently appear to work), a thrown exception leaves the key absent, and a `null` result means "no mapping".\n\nSince Java 9, a call for a key that is **already present** returns without locking when that key is the first node of its bin, which is the usual case, so the steady-state cost is close to that of `get`. A present key further down a collision chain still takes the bin lock.',
    productionImplications:
      'Putting slow work such as I/O inside the mapping function ties the latency of unrelated keys to the slowest initialisation, and a hanging `connect` blocks its bin indefinitely. For expensive values, store a future or a memoizing supplier instead, so that the function only installs a cheap placeholder and the slow work happens outside the bin lock, or use a cache library such as Caffeine that is designed for asynchronous loading. Also decide what happens on failure: with a cached future, a failed handshake must be removed, or every later request receives the same failed result.',
    misconceptions: [
      {
        claim: 'ConcurrentHashMap operations never block each other.',
        correction: 'Reads never block. Updates lock the bin they touch, and `compute`-style methods hold that lock for as long as the supplied function runs.',
      },
      {
        claim: '`if (!map.containsKey(k)) map.put(k, create(k))` is equivalent on a ConcurrentHashMap because each call is thread-safe.',
        correction: 'Two thread-safe calls do not make an atomic sequence: both threads can see the key as absent and both create a value. `computeIfAbsent` or `putIfAbsent` closes that gap.',
      },
    ],
    modelAnswer:
      'Two are true. computeIfAbsent is atomic per key, so for the same new tenant the handshake runs once and both callers get the same client. And because the function runs while the bin is locked, an insert for a different tenant that lands in the same bin waits for those two seconds. Reads are not affected, since get never locks. If connect throws, the exception reaches the caller and nothing is stored, so the next call retries. Returning null stores nothing either. And the function must not touch other mappings of the same map; depending on where the keys hash, that throws a recursive update exception or appears to work, which is worse. With a two-second handshake I would not do the work inside the function at all: I would store a future or use a loading cache, so the map only holds the lock for the time it takes to install a placeholder.',
    followUps: [
      {
        prompt: 'Rewrite the lazy creation so that the handshake does not run under the bin lock but still happens once per tenant.',
        difficulty: 'advanced',
        keyPoints: [
          'Map tenant to CompletableFuture<Client>; computeIfAbsent installs a new future cheaply',
          'Start the handshake outside the mapping function or asynchronously on a bounded executor',
          'All callers join the same future, with a timeout',
          'On failure remove the entry (remove(key, future)) so that a later call retries',
        ],
      },
      {
        prompt: 'How reliable are `size()` and iteration on a ConcurrentHashMap while other threads update it?',
        difficulty: 'advanced',
        keyPoints: [
          'size() and isEmpty() reflect a transient state and are only an estimate under concurrent updates; mappingCount() returns a long',
          'Iterators are weakly consistent: they never throw ConcurrentModificationException and may or may not show concurrent changes',
          'Bulk operations such as putAll and clear are not atomic',
          'Invariants spanning several keys need external coordination',
        ],
      },
    ],
    prerequisites: ['ConcurrentHashMap basics', 'Check-then-act race conditions'],
    versions: [
      { tech: 'Java', range: '9+', note: 'In Java 8, computeIfAbsent locked the bin even when the key was present; Java 9 added a lock-free fast path for a present key at the head of its bin, and detection of some recursive updates.' },
    ],
    references: [
      {
        title: 'ConcurrentHashMap.computeIfAbsent (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html#computeIfAbsent(K,java.util.function.Function)',
        kind: 'official',
      },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Section 5.6: Building an efficient, scalable result cache' },
    ],
    hints: ['What does the map have to hold while the function runs in order to guarantee "at most once"?', 'Do reads in ConcurrentHashMap acquire locks?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'collections-map-004',
    tags: ['treemap', 'comparator', 'consistent-with-equals', 'set-equality'],
    difficulty: 'expert',
    format: 'predict-output',
    interaction: 'single',
    title: 'A TreeMap with a case-insensitive comparator',
    prompt: 'What does this program print? The four lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.HashMap;
          import java.util.Map;
          import java.util.Set;
          import java.util.TreeMap;

          public class CurrencyIndex {
              public static void main(String[] args) {
                  Map<String, Integer> tree = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
                  tree.put("EUR", 1);
                  tree.put("eur", 2);
                  tree.put("Usd", 3);
                  System.out.println(tree);

                  Map<String, Integer> hash = new HashMap<>(tree);
                  System.out.println(tree.containsKey("USD") + " " + hash.containsKey("USD"));

                  Set<String> lower = Set.of("eur", "usd");
                  System.out.println(tree.keySet().equals(lower));
                  System.out.println(lower.equals(tree.keySet()));
              }
          }
        `,
        expectedOutput: '{EUR=2, Usd=3}\ntrue false\ntrue\nfalse\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`{EUR=2, Usd=3}`, `true false`, `true`, `false`',
        rationale:
          'Correct. The tree treats `EUR` and `eur` as one key: the value is replaced, the original key object stays. Lookups in the tree use the comparator, lookups in the copy use `equals`. Set equality asks each side\'s own `contains`, so it is true in one direction and false in the other.',
      },
      {
        id: 'b',
        text: '`{eur=2, Usd=3}`, `true false`, `true`, `false`',
        rationale: 'When a key compares as equal to an existing one, `put` replaces only the value. The key object that was inserted first is kept.',
      },
      {
        id: 'c',
        text: '`{EUR=1, Usd=3, eur=2}`, `false false`, `false`, `false`',
        rationale:
          'This would be the result if the comparator only determined iteration order. In a `TreeMap` the comparator also defines key identity; `equals` is never consulted.',
      },
      {
        id: 'd',
        text: '`{EUR=2, Usd=3}`, `true false`, `true`, `true`',
        rationale:
          '`equals` between sets is implemented as "same size and I contain all of your elements". `Set.of("eur", "usd")` checks with `String.equals` and does not contain `EUR`.',
      },
      {
        id: 'e',
        text: '`{EUR=2, Usd=3}`, `true true`, `true`, `false`',
        rationale: 'The `HashMap` copy holds the keys `EUR` and `Usd` and finds keys by `hashCode` and `equals`, which are case-sensitive.',
      },
    ],
    answer: 'a',
    explanation:
      'A sorted map decides whether two keys are "the same" **only with its comparator** (or `compareTo`). `equals` and `hashCode` play no part.\n\n- `put("eur", 2)` compares as equal to `"EUR"`, so it is an update: the value becomes 2 and the existing key object `"EUR"` stays in the tree.\n- `tree.containsKey("USD")` is `true` through the comparator. The `HashMap` copy contains the same two key objects but uses `hashCode` and `equals`, so `"USD"` is not found.\n- `tree.keySet().equals(lower)` is `AbstractSet.equals`: same size, and `this.containsAll(other)`. The tree\'s key set answers `contains("eur")` and `contains("usd")` with the comparator: `true`.\n- `lower.equals(tree.keySet())` asks the immutable set whether it contains `"EUR"` and `"Usd"` using `equals`: `false`.\n\nThe last two lines show `equals` losing **symmetry**. The comparator is *inconsistent with equals*: it reports 0 for objects that `equals` considers different. The `TreeMap` documentation warns that such a map is well defined but does not obey the general contract of the `Map` interface.',
    productionImplications:
      'Sorted collections with a comparator on a subset of the state silently drop data: a `TreeSet` of trades ordered by timestamp keeps one trade per timestamp, and a `TreeMap` keyed by `BigDecimal` merges 2.0 and 2.00. The asymmetry also makes tests misleading, because `assertEquals(expected, actual)` can pass while `assertEquals(actual, expected)` fails. When a comparator is used for a sorted set or map, finish it with tie-breakers until it distinguishes everything `equals` distinguishes (`thenComparing(Trade::id)`), or normalise the keys (for example upper-case them) and use the natural ordering.',
    misconceptions: [
      {
        claim: 'A comparator passed to TreeMap or TreeSet affects only the iteration order.',
        correction: 'It also defines which keys are duplicates. Two keys that compare as 0 are one key, whatever `equals` says.',
      },
      {
        claim: '`a.equals(b)` and `b.equals(a)` always agree for JDK collections.',
        correction:
          'They agree only when both collections use the same notion of membership. A sorted set with a comparator inconsistent with equals breaks the symmetry.',
      },
    ],
    modelAnswer:
      'The first line is EUR equals two and Usd equals three: the tree uses the comparator to decide key identity, so the second put is an update that changes the value but keeps the original key object. Then true false: the tree finds USD through the comparator, while the HashMap copy uses equals and hashCode and does not. The last two lines are true and then false. Set equality is implemented as same size plus containsAll using the receiver\'s own contains, so the tree side matches case-insensitively and the immutable set does not. That is what "comparator inconsistent with equals" means in practice: the sorted collection still works, but it no longer honours the Set and Map contracts, and equality stops being symmetric.',
    followUps: [
      {
        prompt: 'A `TreeSet<Trade>` built with `Comparator.comparing(Trade::executedAt)` contains fewer trades than were added. Fix it without losing the ordering.',
        difficulty: 'advanced',
        keyPoints: [
          'Trades with the same timestamp compare as 0 and are treated as duplicates',
          'Add tie-breakers until the comparator is consistent with equals: thenComparing(Trade::id)',
          'Or sort a List when duplicates by the sort key are legitimate and no set semantics are needed',
        ],
      },
      {
        prompt: 'Why does the `Comparable` documentation "strongly recommend" that natural orderings be consistent with equals, and which JDK class famously is not?',
        difficulty: 'expert',
        keyPoints: [
          'Sorted collections use compareTo for membership while the Set and Map contracts are defined in terms of equals',
          'BigDecimal: 2.0 and 2.00 are compareTo-equal but not equals-equal',
          'A HashSet keeps both values while a TreeSet keeps one, so converting between collection types changes the content',
        ],
      },
    ],
    prerequisites: ['TreeMap and Comparator', 'Set.equals contract'],
    versions: [{ tech: 'Java', range: '9+', note: '`Set.of` needs Java 9.' }],
    references: [
      {
        title: 'TreeMap (Java SE 21 API): ordering consistent with equals',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html',
        kind: 'official',
      },
      {
        title: 'Comparator (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html',
        kind: 'official',
      },
    ],
    hints: ['How does a TreeMap decide that a key is already present?', 'Whose `contains` method does `x.equals(y)` use when both are sets?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
])
