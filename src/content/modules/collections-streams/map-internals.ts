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
        text: 'If two threads call this at the same moment for the same new tenant, `connect` runs once and both receive the same client.',
        rationale:
          'Correct. The method is atomic per key: the mapping function is applied at most once, and the second thread waits for the first and then sees the installed value.',
      },
      {
        id: 'same-bin',
        text: 'A thread inserting a **different** tenant can be blocked for those two seconds if its key falls into the same bin.',
        rationale:
          'Correct. The function runs while the bin is locked. The documentation warns that other update operations may be blocked during the computation, which is why it should be short.',
      },
      {
        id: 'reads-block',
        text: 'Every `clients.get(...)` call, for any tenant, blocks until the handshake has finished, because `computeIfAbsent` takes a lock on the whole table.',
        rationale: 'Reads do not take locks in `ConcurrentHashMap`. A `get` during the computation returns the existing value or `null` immediately.',
      },
      {
        id: 'exception',
        text: 'If `connect` throws, `null` is stored for that tenant, and later calls return that cached null without calling `connect` again.',
        rationale:
          'The exception propagates to the caller and no mapping is created, so the next call runs `connect` again. `ConcurrentHashMap` cannot store null values at all.',
      },
      {
        id: 'recursive',
        text: '`connect` may itself call `clients.computeIfAbsent` for another tenant, provided the two keys are different, because each key is locked separately.',
        rationale:
          'The documentation says the mapping function must not modify the map. On Java 9 and later a nested update that lands in the same bin throws `IllegalStateException: Recursive update`; one in a different bin may appear to work, so the bug depends on how keys hash. On Java 8 such calls could loop forever.',
      },
      {
        id: 'null-result',
        text: 'If `connect` returns `null`, the call throws `NullPointerException`, because `ConcurrentHashMap` rejects null values.',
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
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06', fingerprint: '5d0f79e7ad2780ee', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Java SE 21 ConcurrentHashMap Javadoc (computeIfAbsent, retrieval, null handling) and an executed run on JDK 17.0.15 (null result returns null, a throwing function leaves no mapping).' },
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
  {
    id: 'collections-map-005',
    tags: ['treemap', 'navigable-map', 'effective-dating', 'range-views'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Looking up an effective-dated rate in a TreeMap',
    prompt:
      'A billing service keeps a fictional tax rate schedule as a `TreeMap` from the date on which each rate starts to apply. What does this program print? The five lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.time.LocalDate;
          import java.util.TreeMap;

          public class VatSchedule {
              public static void main(String[] args) {
                  // Date from which each standard rate applies (fictional schedule)
                  TreeMap<LocalDate, String> rateFrom = new TreeMap<>();
                  rateFrom.put(LocalDate.of(2020, 1, 1), "19%");
                  rateFrom.put(LocalDate.of(2024, 7, 1), "21%");
                  rateFrom.put(LocalDate.of(2026, 1, 1), "20%");

                  System.out.println(rateFrom.floorEntry(LocalDate.of(2024, 7, 1)).getValue());
                  System.out.println(rateFrom.floorEntry(LocalDate.of(2025, 12, 31)).getValue());
                  System.out.println(rateFrom.ceilingKey(LocalDate.of(2024, 7, 2)));
                  System.out.println(rateFrom.headMap(LocalDate.of(2026, 1, 1)).values());
                  System.out.println(rateFrom.floorEntry(LocalDate.of(2019, 12, 31)));
              }
          }
        `,
        expectedOutput: '21%\n21%\n2026-01-01\n[19%, 21%]\nnull\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`21%`, `21%`, `2026-01-01`, `[19%, 21%]`, `null`',
        rationale:
          'Correct. `floorEntry` returns the greatest key less than **or equal to** the argument, so the start date itself already has the new rate. `ceilingKey` returns the least key at or above the argument. `headMap(toKey)` excludes `toKey`. Below the lowest key, `floorEntry` returns `null`.',
      },
      {
        id: 'b',
        text: '`19%`, `21%`, `2026-01-01`, `[19%, 21%]`, `null`',
        rationale:
          'This treats `floorEntry` as strictly lower, which is what `lowerEntry` does. With `floorEntry` an exact match is returned, so on 1 July 2024 the rate is already 21%.',
      },
      {
        id: 'c',
        text: '`21%`, `20%`, `2026-01-01`, `[19%, 21%]`, `null`',
        rationale:
          '31 December 2025 is before the 2026 entry. `floorEntry` never looks forward; the nearest key at or below the date is 1 July 2024.',
      },
      {
        id: 'd',
        text: '`21%`, `21%`, `2026-01-01`, `[19%, 21%, 20%]`, `null`',
        rationale:
          'The one-argument `headMap(toKey)` is exclusive of `toKey`. To include it, call `headMap(toKey, true)`.',
      },
      {
        id: 'e',
        text: '`21%`, `21%`, `2026-01-01`, `[19%, 21%]`, then `NoSuchElementException`',
        rationale:
          'The navigation methods `floorEntry`, `ceilingKey`, `lowerKey` and `higherEntry` return `null` when there is no such key. `NoSuchElementException` comes from `firstKey()` and `lastKey()` on an empty map.',
      },
    ],
    answer: 'a',
    explanation:
      '`TreeMap` implements `NavigableMap`, whose lookup methods come in four flavours that differ only in whether the bound is inclusive and in which direction they search:\n\n- `floorEntry(k)`: greatest key **≤ k**\n- `lowerEntry(k)`: greatest key **< k**\n- `ceilingEntry(k)`: least key **≥ k**\n- `higherEntry(k)`: least key **> k**\n\nEach returns `null` when there is no such key, and each exists as a `...Key` variant that returns only the key.\n\nFor an effective-dated schedule, `floorEntry(date)` is exactly "the rate in force on that date": an entry starting on 1 July 2024 applies on 1 July 2024, and still applies on 31 December 2025.\n\nThe range views follow the half-open convention of most Java APIs: `headMap(to)` is `[first, to)`, `tailMap(from)` is `[from, last]`, and `subMap(from, to)` is `[from, to)`. Overloads with boolean flags make each bound explicit. The views are live, backed by the map, and run in O(log n) per lookup.',
    productionImplications:
      'Effective-dated reference data (tax rates, fee schedules, FX rate snapshots, price lists) is a common source of off-by-one-day defects. Decide whether a start date is inclusive, store it that way, and use `floorEntry` for the lookup; using `lowerEntry` or a strict comparison applies the old rate on the first day of the new one. Handle the `null` for dates before the first entry explicitly, because an unhandled `null` surfaces as a `NullPointerException` far from the lookup. In a database the same query is `WHERE valid_from <= :date ORDER BY valid_from DESC LIMIT 1`, which needs an index on the key and the date.',
    misconceptions: [
      {
        claim: '`floorEntry(k)` returns the entry strictly before `k`.',
        correction: 'It is inclusive: an exact match is returned. The strict variant is `lowerEntry`.',
      },
      {
        claim: 'A lookup below the smallest key throws an exception.',
        correction: 'The navigation methods return `null`. Only `firstKey`, `lastKey` and similar methods throw `NoSuchElementException` on an empty map.',
      },
    ],
    modelAnswer:
      'It prints twenty-one percent twice, then 2026-01-01, then nineteen and twenty-one percent, then null. floorEntry is inclusive, so the rate that starts on 1 July 2024 applies on that day and still on 31 December 2025. ceilingKey finds the next start date at or after the argument. headMap with one argument excludes the bound, so the 2026 rate is not in the view. And below the first key floorEntry returns null rather than throwing. floorEntry is my standard lookup for effective-dated data, and I handle the null for dates before the schedule explicitly.',
    followUps: [
      {
        prompt: 'The schedule is now per country and holds tens of thousands of entries that are refreshed every night. How do you structure the lookup?',
        difficulty: 'intermediate',
        keyPoints: [
          'A map from country to its own NavigableMap of start date to rate, or a TreeMap keyed by a composite (country, date) comparator',
          'Build the new structure off to the side and publish it with a single volatile reference swap, so readers never see a half-built schedule',
          'Make the published maps unmodifiable or use immutable copies',
          'Lookups stay O(log n) per country',
        ],
      },
      {
        prompt: 'A rate change is announced in advance and later corrected before it takes effect. What do you need to store to explain an invoice issued between the announcement and the correction?',
        difficulty: 'advanced',
        keyPoints: [
          'Two time axes: when the rate applies (valid time) and when the system knew it (transaction or knowledge time)',
          'Keep superseded versions instead of overwriting them',
          'Record on the invoice which schedule version was used',
          'A floorEntry on valid time alone cannot answer "what did we believe on that day"',
        ],
      },
    ],
    prerequisites: ['Sorted maps', 'Inclusive and exclusive bounds'],
    versions: [{ tech: 'Java', range: '6+', note: 'NavigableMap was added in Java 6; java.time needs Java 8.' }],
    references: [
      {
        title: 'NavigableMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/NavigableMap.html',
        kind: 'official',
      },
      {
        title: 'TreeMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html',
        kind: 'official',
      },
    ],
    hints: ['Is the bound of `floorEntry` inclusive or exclusive?', 'Is the `toKey` of the one-argument `headMap` part of the view?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-map-006',
    tags: ['concurrenthashmap', 'atomicity', 'counters', 'check-then-act', 'longadder'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Per-endpoint request counters updated from many threads',
    prompt:
      'A service counts requests per endpoint. The increment runs on every request thread at the same time; a metrics endpoint reads the counts every few seconds. Each option shows the map and the increment. In which options are increments **never lost**, assuming the map is created once and safely published? Select **all** that apply.',
    options: [
      {
        id: 'merge',
        text: '`ConcurrentHashMap<String, Long> counts`; increment: `counts.merge(endpoint, 1L, Long::sum);`',
        rationale:
          'Correct. `ConcurrentHashMap.merge` is atomic per key: the read of the old value, the call of the function and the write of the result happen as one step while the bin is locked.',
      },
      {
        id: 'get-put',
        text: '`ConcurrentHashMap<String, Long> counts`; increment: `counts.put(endpoint, counts.getOrDefault(endpoint, 0L) + 1);`',
        rationale:
          'Incorrect. Each call is thread-safe on its own, but the read and the write are two operations. Two threads can both read 41 and both write 42, losing one increment. A thread-safe map does not make a sequence of calls atomic.',
      },
      {
        id: 'adder',
        text: '`ConcurrentHashMap<String, LongAdder> adders`; increment: `adders.computeIfAbsent(endpoint, k -> new LongAdder()).increment();`',
        rationale:
          'Correct. `computeIfAbsent` creates at most one `LongAdder` per key, and every thread then increments the same adder, which is itself thread-safe. Under heavy contention this is also faster than `merge`, because increments do not lock the map bin.',
      },
      {
        id: 'plain-compute',
        text: '`HashMap<String, Long> counts`; increment: `counts.compute(endpoint, (k, v) -> v == null ? 1L : v + 1);`',
        rationale:
          'Incorrect. `compute` is only atomic if the implementation makes it so. `HashMap` has no synchronisation at all; concurrent updates can lose increments and can corrupt the table during a resize.',
      },
      {
        id: 'put-if-absent-replace',
        text: '`ConcurrentHashMap<String, Long> counts`; increment: `Long c = counts.putIfAbsent(endpoint, 1L); if (c != null) counts.replace(endpoint, c + 1);`',
        rationale:
          'Incorrect. The first-time insert is atomic, but the two-argument `replace(key, value)` writes unconditionally. Two threads that both read `c` = 41 both write 42. The three-argument `replace(key, expected, newValue)` in a retry loop would be correct.',
      },
      {
        id: 'synchronized',
        text: '`HashMap<String, Long> counts`; increment: `synchronized (counts) { counts.merge(endpoint, 1L, Long::sum); }`, and the metrics endpoint also reads inside `synchronized (counts)`',
        rationale:
          'Correct. When every access, reads included, holds the same lock, the plain map is used by one thread at a time and the lock provides visibility. It is correct but serialises all requests on one monitor.',
      },
    ],
    answer: ['merge', 'adder', 'synchronized'],
    explanation:
      'The question is never "is the map thread-safe?" but "is the **whole read-modify-write** one atomic step?"\n\n- **Atomic per key:** `ConcurrentHashMap.merge`, `compute`, `computeIfAbsent` and `computeIfPresent` are documented to be performed atomically. The function runs once, under the lock of the key\'s bin.\n- **Atomic by delegation:** `computeIfAbsent(k, ...)` returning a `LongAdder` or `AtomicLong` makes the creation atomic, and the counter object makes the increment atomic.\n- **Atomic by mutual exclusion:** a plain `HashMap` is fine if every access, including reads, holds the same lock.\n- **Not atomic:** any pattern that reads a value, computes outside the map and writes it back with an unconditional `put` or two-argument `replace`. Each call is safe, the sequence is not. The conditional `replace(key, expected, newValue)` turns it into a compare-and-set that can be retried in a loop.\n\nAn unsynchronised `HashMap` is wrong whatever method is called, because it does no coordination between threads at all.',
    productionImplications:
      'Lost increments are invisible: nothing fails, the numbers are just low, and they get lower as load rises, which is exactly when the metric matters. Prefer `LongAdder` for hot counters that are written far more often than read; `sum()` is then a moment-in-time estimate, which is fine for metrics. Prefer `merge` when the value is immutable and the update is cheap. In production, reach for a metrics library (for example Micrometer counters) rather than hand-made maps; the same reasoning applies to any per-key aggregate, such as running totals per account, where a lost update is a correctness defect and not just a skewed graph.',
    misconceptions: [
      {
        claim: 'Using a ConcurrentHashMap makes the code that uses it thread-safe.',
        correction: 'It makes each individual call safe. A get followed by a put is two calls; atomic compound updates need `merge`, `compute` or a compare-and-set loop.',
      },
      {
        claim: '`synchronized` on writes alone is enough for a plain HashMap.',
        correction: 'Readers must take the same lock. Without it there is no happens-before edge, and a reader can observe a map in the middle of a resize.',
      },
    ],
    modelAnswer:
      'Three are correct: merge on the ConcurrentHashMap, computeIfAbsent creating a LongAdder that I then increment, and the plain HashMap where every read and write synchronises on the same lock. The others lose updates. getOrDefault followed by put is a check-then-act across two calls, so two threads can read the same value and write the same result. putIfAbsent followed by the two-argument replace has the same problem after the first insert, because that replace is unconditional; the three-argument replace in a loop would fix it. And compute on a plain HashMap is not atomic at all, and can even corrupt the table. For a hot counter my default is the LongAdder variant, because increments do not contend on the map.',
    followUps: [
      {
        prompt: 'Why can `LongAdder` outperform `AtomicLong` under contention, and what do you give up?',
        difficulty: 'advanced',
        keyPoints: [
          'AtomicLong has one memory location; every increment is a CAS on it, and contended CAS retries and bounces the cache line between cores',
          'LongAdder spreads increments over several cells and only sums them on read',
          'sum() is not an atomic snapshot when updates are concurrent',
          'There is no compareAndSet or getAndIncrement that returns a unique value, so it cannot hand out sequence numbers',
        ],
      },
      {
        prompt: 'The metrics endpoint must reset each counter to zero after reading it, without losing increments that arrive in between. How?',
        difficulty: 'expert',
        keyPoints: [
          'Read and reset must be one atomic step per counter: LongAdder.sumThenReset is not atomic under concurrent updates',
          'Use AtomicLong.getAndSet(0) per key, or swap the whole map for a fresh one and read the old one after writers have moved on',
          'Alternatively never reset: export monotonically increasing counters and let the monitoring system compute rates',
          'Monotonic counters also survive a missed scrape, which reset-on-read does not',
        ],
      },
    ],
    prerequisites: ['ConcurrentHashMap basics', 'Atomic read-modify-write', 'Happens-before and synchronized'],
    versions: [{ tech: 'Java', range: '8+', note: 'merge, compute and LongAdder were added in Java 8.' }],
    references: [
      {
        title: 'ConcurrentHashMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html',
        kind: 'official',
      },
      {
        title: 'LongAdder (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/LongAdder.html',
        kind: 'official',
      },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Chapter 5.2, Concurrent collections: additional atomic Map operations' },
    ],
    hints: ['For each option, find the moment where a value is read and the moment where the new value is written. Is anything in between protected?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'collections-map-007',
    tags: ['hashmap', 'initial-capacity', 'load-factor', 'resize', 'presizing'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'A HashMap created with an initial capacity of 1,000',
    prompt:
      'A batch job loads exactly 1,000 currency pairs into a map created with `new HashMap<>(1000)` (default load factor 0.75) and never adds more. Which statement describes what happens to the bucket array during the 1,000 `put` calls on OpenJDK 17 or later?',
    options: [
      {
        id: 'exact',
        text: 'An array of exactly 1,000 buckets is allocated by the constructor and is never resized.',
        rationale:
          'The table length is always a power of two, so that the bucket index can be computed with a bit mask. The requested capacity is rounded up to 1,024, and the array is only allocated on the first `put`.',
      },
      {
        id: 'no-resize',
        text: 'An array of 1,024 buckets is allocated, and it is never resized because 1,000 entries fit into 1,024 buckets.',
        rationale:
          'The trigger for a resize is not "more entries than buckets" but "more entries than capacity × load factor", here 1,024 × 0.75 = 768.',
      },
      {
        id: 'one-resize',
        text: 'An array of 1,024 buckets is allocated on the first `put` and doubled to 2,048 when the 769th entry is added.',
        rationale:
          'Correct. The argument is rounded up to the next power of two, 1,024, which gives a threshold of 768. Inserting entry 769 exceeds it, and the table is doubled and every entry redistributed.',
      },
      {
        id: 'divides',
        text: 'An array of 2,048 buckets is allocated on the first `put`, because the constructor divides the expected size by the load factor.',
        rationale:
          'That calculation is what `HashMap.newHashMap(1000)` does (Java 19 and later). The constructor treats its argument as a capacity, not as an expected number of entries.',
      },
      {
        id: 'hint',
        text: 'The array starts at 16 buckets and is resized seven times up to 2,048, because the argument is only a sizing hint.',
        rationale:
          'That is what happens with the no-argument constructor. With an explicit capacity the first allocation already uses the rounded-up value.',
      },
    ],
    answer: 'one-resize',
    explanation:
      'The `HashMap(int initialCapacity)` constructor takes a **capacity**, the number of buckets, not the number of entries you plan to store.\n\n1. The requested 1,000 is rounded up to a power of two: **1,024**. The array is allocated lazily, on the first `put`.\n2. The resize threshold is capacity × load factor = 1,024 × 0.75 = **768**.\n3. When the 769th entry is inserted, the size exceeds the threshold, so the table doubles to **2,048** and all 769 entries are redistributed.\n\nTo hold *n* entries without a resize, the capacity must be at least *n* / 0.75: `new HashMap<>(1334)` here, which rounds to 2,048 at the first `put`. Since Java 19, `HashMap.newHashMap(n)`, `LinkedHashMap.newLinkedHashMap(n)` and `HashSet.newHashSet(n)` do that arithmetic. For comparison, the no-argument constructor starts at 16 and resizes at sizes 13, 25, 49, …, 769: seven doublings to reach 2,048.\n\nThe extra resize is a small cost for 1,000 entries. It matters for large maps built on hot paths, and the misunderstanding matters more: code that "presizes" with `new HashMap<>(n)` usually still resizes once.',
    productionImplications:
      'Each resize allocates a new array and re-buckets every entry, which costs CPU and creates garbage proportional to the map size; for maps of millions of entries built per request or per batch it shows up in allocation profiles and GC logs. Presize with `HashMap.newHashMap(n)` on Java 19 and later, or `(int) (n / 0.75f) + 1` before that, when the size is known. Do not overcorrect by using huge capacities "to be safe": iteration over a `HashMap` costs time proportional to capacity plus size, so an oversized, mostly empty map makes every `keySet()` loop slower.',
    misconceptions: [
      {
        claim: '`new HashMap<>(n)` creates a map that can hold n entries without resizing.',
        correction: 'n is a capacity. The map resizes once its size exceeds capacity × load factor, so it holds only about 0.75 × n entries without a resize.',
      },
      {
        claim: 'A HashMap allocates its bucket array in the constructor.',
        correction: 'The table is allocated lazily on the first insertion, so an empty map created with a large capacity costs almost nothing until it is used.',
      },
    ],
    modelAnswer:
      'The constructor argument is a capacity, so 1,000 is rounded up to the next power of two, 1,024, and the table is allocated on the first put. The resize threshold is three quarters of that, 768, so the 769th insert doubles the table to 2,048 and rehashes everything. To avoid that I would size for n over the load factor, which is what HashMap.newHashMap does since Java 19. The no-argument constructor would have gone through seven resizes from 16. It is a small cost here, but it is a common misconception, and on hot paths with big maps the extra resizes show up as allocation.',
    followUps: [
      {
        prompt: 'Why does HashMap insist on power-of-two table sizes, and what does it do to compensate for poor hash codes?',
        difficulty: 'intermediate',
        keyPoints: [
          'The bucket index is (n - 1) & hash, a cheap mask instead of a modulo',
          'A mask only uses the low bits, so keys that differ only in high bits would collide',
          'HashMap spreads the hash with h ^ (h >>> 16) before masking',
          'During a resize each bin splits into exactly two: entries stay at index i or move to i + oldCapacity, decided by one bit',
        ],
      },
      {
        prompt: 'When would you raise or lower the load factor, and what does each direction cost?',
        difficulty: 'advanced',
        keyPoints: [
          'A lower load factor means fewer collisions and shorter chains but more memory and slower iteration',
          'A higher load factor saves memory at the cost of longer probe chains and slower lookups',
          'The default 0.75 is a good trade-off for typical hash codes; changing it rarely helps more than fixing a poor hashCode',
          'Measure with realistic keys before tuning, and remember that capacity, not size, drives iteration cost',
        ],
      },
    ],
    prerequisites: ['Hash table basics', 'Load factor'],
    versions: [
      { tech: 'Java', range: '8+', note: 'Lazy table allocation and power-of-two sizing.' },
      { tech: 'Java', range: '19+', note: 'HashMap.newHashMap, LinkedHashMap.newLinkedHashMap and HashSet.newHashSet size for an expected number of entries.' },
    ],
    references: [
      {
        title: 'HashMap (Java SE 21 API): initial capacity and load factor',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html',
        kind: 'official',
      },
      {
        title: 'HashMap.newHashMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html#newHashMap(int)',
        kind: 'official',
      },
    ],
    hints: ['Is the constructor argument a number of entries or a number of buckets?', 'At what size does a map with 1,024 buckets and load factor 0.75 resize?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-map-008',
    tags: ['weakhashmap', 'class-unloading', 'memory-leak', 'caching', 'reflection'],
    difficulty: 'expert',
    format: 'single-choice',
    interaction: 'single',
    title: 'A weak-keyed metadata cache that keeps plugin classes alive',
    prompt:
      'A framework caches reflection metadata per class:\n\n`static final Map<Class<?>, Metadata> CACHE = Collections.synchronizedMap(new WeakHashMap<>());`\n\nThe intent is that entries disappear when a plugin is reloaded and its class loader is discarded. `Metadata` holds the `Constructor` and the `Method` objects of the class it describes. The cache is read and written constantly. After many plugin reloads, a heap dump shows every old plugin class loader still reachable, and the path to each goes through `CACHE`.\n\nWhat keeps the old class loaders alive?',
    options: [
      {
        id: 'values',
        text: 'The values: they are held strongly, and their reflection objects point back to the key class, so the key stays strongly reachable.',
        rationale:
          'Correct. A `Constructor` or `Method` references its declaring class, and every class references its loader. The key is therefore strongly reachable through its own value, the weak reference is never cleared, and the entry is never expunged.',
      },
      {
        id: 'wrapper',
        text: 'The `synchronizedMap` wrapper keeps strong references to the keys, which cancels out the weak references of the map inside it.',
        rationale:
          'The wrapper holds only the backing map and a lock object, and delegates every call. It adds no references to keys or values.',
      },
      {
        id: 'expunge',
        text: 'Cleared entries are only removed on a later map access, and that delayed clean-up is what keeps the dead class loaders reachable.',
        rationale:
          'Expunging is indeed lazy, but the cache is accessed constantly. More importantly, a cleared key no longer references its class; a delay in removing the entry could only keep the class alive if the value referenced it, which is the real cause.',
      },
      {
        id: 'never-unloaded',
        text: '`Class` objects are never garbage collected while the JVM runs, so any map keyed by `Class` grows without bound.',
        rationale:
          'Classes are unloaded when their defining class loader becomes unreachable, which is how application servers and plugin systems reclaim memory on redeploy. Only classes of the bootstrap, platform and application loaders stay for the JVM\'s lifetime.',
      },
      {
        id: 'equals',
        text: '`WeakHashMap` matches keys with `equals`, and a reloaded class is a different `Class` object, so each reload adds a separate entry.',
        rationale:
          'The fact is true, and a new entry per reload is expected. It explains why the map gains entries, not why the old ones are never removed.',
      },
    ],
    answer: 'values',
    explanation:
      'A `WeakHashMap` holds its **keys** through weak references and its **values** through ordinary strong references. An entry can only be cleared when the key is reachable through nothing but weak references.\n\nHere the reference chain is:\n\n`CACHE` → entry → `Metadata` (strong) → `Method` → `Class` (the key) → class loader → every class of the plugin\n\nThe key is strongly reachable through its own value, so the garbage collector never clears the weak reference and the map never expunges the entry. The `WeakHashMap` documentation warns about exactly this: value objects must not strongly refer to their own keys, directly or indirectly.\n\nRemedies:\n\n- Keep no strong reference from the value to the key: store only data derived from the class, or hold the reflection objects through `WeakReference` or `SoftReference` and recompute when cleared.\n- Use `ClassValue`, which the JDK designed for per-class metadata: the computed value is associated with the `Class` object itself, so it does not keep the class reachable from outside.\n- Scope the cache to the plugin: one cache per class loader, dropped with it.',
    productionImplications:
      'This leak shows up as growing Metaspace and old-generation usage after each redeploy, ending in `OutOfMemoryError: Metaspace`, and the heap dump path to the class loader runs through a static map that "should" be weak. The same trap exists in caching libraries configured with weak keys, because they also hold values strongly unless weak or soft values are requested. When reviewing any weak-keyed cache, check what the values reference. Verify a fix with a test that loads a plugin in a throw-away class loader, discards it, triggers GC and asserts that a `WeakReference` to the loader is cleared.',
    misconceptions: [
      {
        claim: 'A WeakHashMap entry disappears as soon as nothing else uses the key.',
        correction: 'Only if the key is not strongly reachable through any path, including through the map\'s own values, which the map holds strongly.',
      },
      {
        claim: 'Classes are permanent once loaded.',
        correction: 'A class is unloaded together with its class loader once the loader and all its classes and instances are unreachable.',
      },
    ],
    modelAnswer:
      'The values. WeakHashMap only holds the keys weakly; the values are ordinary strong references. Each Metadata contains Method and Constructor objects, which point to their declaring class, and the class points to its loader. So the key is strongly reachable through its own value, the weak reference is never cleared, and the entry, the class and the whole plugin loader stay forever. The documentation explicitly warns against values that refer to their keys. I would fix it with ClassValue, which is made for per-class metadata, or by not storing strong references to the class in the value, and I would add a test that discards a plugin loader and asserts that it is collected.',
    followUps: [
      {
        prompt: 'Would switching to a `ConcurrentHashMap` with explicit removal on plugin unload be a better design?',
        difficulty: 'advanced',
        keyPoints: [
          'Explicit lifecycle removal is deterministic and easier to reason about than relying on GC',
          'It depends on every unload path calling the clean-up, including failed or partial loads',
          'A ConcurrentHashMap keyed by Class still pins the loader until removal, so a missed removal is a leak',
          'Combining explicit removal with a leak test that checks loader collection gives both determinism and a safety net',
        ],
        modelAnswer:
          'Often yes, because explicit removal on unload is deterministic and does not depend on what the garbage collector can prove. The risk moves to the lifecycle: every unload path, including failed or half-finished loads, must call the clean-up, and a missed call is a permanent leak because the strong map pins the loader. So I would do the explicit removal, keep the cache keyed per plugin so that it can be dropped as a whole, and keep the automated test that discards a loader and asserts it is collected.',
      },
      {
        prompt: 'How would you prove from a heap dump which reference keeps a discarded class loader alive?',
        difficulty: 'expert',
        keyPoints: [
          'Find the loader instances of the discarded plugin (by class name and count) in a heap analyser',
          'Compute the path to GC roots excluding weak and soft references',
          'The first strong edge from application code on that path is the leak, for example a static map, a thread-local or a registered listener',
          'Confirm the fix by repeating the reload cycle and checking that the loader count stays bounded',
        ],
        modelAnswer:
          'I take a heap dump after a few reload cycles and look for instances of the plugin class loader; if there is one per reload, they leak. For one of the old ones I ask the analyser for the shortest path to GC roots, excluding weak and soft references, because those do not keep anything alive. The path shows the strong edge that does: here, the static cache, then the map entry, then the Metadata value, then a Method and its declaring class. Then I fix it and repeat the reload cycle to confirm that the number of loaders stays bounded.',
      },
    ],
    prerequisites: ['Reference types in Java', 'Class loaders and class unloading', 'Garbage collection reachability'],
    versions: [{ tech: 'Java', range: '8+', note: 'ClassValue is available since Java 7.' }],
    references: [
      {
        title: 'WeakHashMap (Java SE 21 API): implementation note on values',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/WeakHashMap.html',
        kind: 'official',
      },
      {
        title: 'ClassValue (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ClassValue.html',
        kind: 'official',
      },
      {
        title: 'Java Language Specification (SE 21): 12.7 Unloading of Classes and Interfaces',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.7',
        kind: 'spec',
      },
    ],
    hints: ['Which half of a `WeakHashMap` entry is weak, and which half is strong?', 'Follow the references from a `Method` object.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
])
