import { defineLessons } from '../define'

/**
 * Reference lesson for the hash table family (Part 4, P4.3 exemplar).
 * Every practice step reuses an existing, mapped item; the lesson adds explanation, a
 * diagram and a worked example around them.
 */
export default defineLessons([
  {
    id: 'hash-tables-and-hashmap',
    title: 'Hash tables, from buckets to Java HashMap',
    objectives: [
      { concept: 'hash-table', objective: 'ht-cost' },
      { concept: 'java-hashmap', objective: 'jh-put' },
      { concept: 'java-hashmap', objective: 'jh-sizing' },
      { concept: 'java-hashmap', objective: 'jh-keys' },
      { concept: 'hash-function', objective: 'hf-bucket-index' },
    ],
    level: 2,
    prerequisites: ['array', 'amortized-complexity', 'object-equality-hashing'],
    minutes: 35,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['array', 'amortized-complexity', 'object-equality-hashing'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: membership tests at scale',
        items: [{ kind: 'question', id: 'algorithms-complexity-001' }],
      },
      {
        id: 'how-it-works',
        type: 'explanation',
        title: 'How a hash table finds a key',
        depths: {
          refresher: [
            '- A hash table is an **array of buckets**. The bucket for a key is chosen from the key’s hash.',
            '- Different keys can land in the same bucket: a **collision**. Java’s `HashMap` keeps colliding entries in a chain.',
            '- Lookup is **expected O(1)** and **O(n) in the worst case**, when many keys share a bucket.',
            '- When the number of entries passes **capacity × load factor** (0.75 by default), the table doubles. One resize is O(n); inserts stay amortized O(1).',
            '- The bucket is chosen when an entry is inserted. A key whose `hashCode` changes afterwards can no longer be found.',
          ].join('\n'),
          foundational: [
            'Searching a list for a value means comparing it with every element until one matches. For a list of *m* elements that is up to *m* comparisons, and doing it once per element of another collection of size *n* costs up to *n × m*.',
            '',
            'A hash table avoids the scan. It keeps an **array**, and computes from each key a number, its **hash**, which it reduces to a position in the array: the key’s **bucket**. To find a key later, it computes the same hash, goes straight to the same bucket and compares the key only with the few entries stored there.',
            '',
            'Two different keys can produce the same bucket. This is a **collision**, and it is unavoidable: there are far more possible keys than buckets. Tables resolve it in one of two ways:',
            '',
            '- **Chaining**: each bucket holds a small list of entries. Java’s `HashMap` does this.',
            '- **Open addressing**: a colliding entry is placed in another free slot, found by a fixed probing rule. Python’s `dict` does this.',
            '',
            'If the hash spreads keys evenly and the table is not too full, each bucket holds about one entry, so a lookup does a constant amount of work on average: **expected O(1)**. If many keys share one bucket, the lookup degrades to scanning that bucket: **O(n) in the worst case**.',
            '',
            'To keep buckets short, the table grows. Its **load factor** is the number of entries divided by the number of buckets. When it passes a limit, the table allocates a larger array and moves every entry: one **resize** costs O(n), but because the size doubles each time, the total cost spread over all inserts stays **amortized O(1)** per insert.',
            '',
            'Equality matters as much as the hash. The table finds a bucket with `hashCode` and then compares keys with `equals`. The two must agree: equal keys must have equal hash codes, or the table looks in the wrong bucket.',
          ].join('\n'),
          mechanism: [
            'What `HashMap.put(key, value)` does in OpenJDK 8 and later:',
            '',
            '1. **Hash and spread.** It calls `key.hashCode()` once and mixes the high bits into the low ones: `h ^ (h >>> 16)`. A `null` key gets hash 0.',
            '2. **Index.** The table length is always a power of two, so the bucket index is `hash & (length - 1)`: the low bits of the spread hash. This is why the spreading step matters.',
            '3. **Lazy allocation.** The array is allocated on the first `put`, not in the constructor.',
            '4. **Search the bucket.** For each node in the bucket it compares the **stored hash** first, then the reference (`==`), and calls `equals` only when the hashes match. If a key matches, the value is replaced and the old one returned.',
            '5. **Append.** Otherwise a new node, carrying the hash, is appended to the chain.',
            '6. **Treeify.** When appending makes a chain longer than 8 nodes, the bucket is converted to a red-black tree, but only if the table has at least 64 buckets. Below that, the table is resized instead, which usually splits the chain.',
            '7. **Resize.** If the size now exceeds the threshold (capacity × load factor; 12 for the default 16 buckets), the table doubles. Each entry either stays at index *i* or moves to *i + old capacity*, decided by one bit of its **stored** hash. `hashCode` is not called again.',
            '',
            'Two consequences follow from steps 4 and 7. The hash recorded at insertion is the one the map trusts from then on, so a key mutated after `put` sits in a bucket chosen for its old hash. And the capacity passed to `new HashMap<>(n)` is a number of **buckets**, rounded up to a power of two, not a number of entries: 1,000 becomes 1,024 buckets with a threshold of 768.',
          ].join('\n'),
          production: [
            '- **Replace scans with hash lookups.** `list.contains(x)` inside a loop over another collection is the most common accidental O(n × m) in backend code. Build a `HashSet` once, then look up.',
            '- **Pre-size for a known number of entries.** `HashMap.newHashMap(n)` (Java 19 and later) sizes the table so that *n* entries fit without a resize. On older versions, pass a capacity of at least `n / 0.75`.',
            '- **Use immutable keys.** Strings, boxed numbers, enums and records of immutable fields are safe. A mutable key, or an entity whose `hashCode` depends on an id assigned on save, can be lost inside a map or set.',
            '- **Do not rely on iteration order.** `HashMap` order is unspecified and can change between runs, versions and sizes. Use `LinkedHashMap` for insertion order and `TreeMap` for sorted order.',
            '- **Do not share a `HashMap` between threads without synchronisation.** Use `ConcurrentHashMap` for concurrent updates.',
            '- **Attacker-chosen keys.** Many colliding keys turn lookups into long scans. Java’s treeified buckets limit the damage, most effectively when the keys implement `Comparable`; capping the number of keys accepted from a request is still prudent.',
          ].join('\n'),
        },
        simplifications: [
          'Treeified buckets are described only at the level of when they appear; their internal ordering rules are left out.',
          'Python’s dict is named as an example of open addressing without its probing details.',
        ],
      },
      {
        id: 'bucket-picture',
        type: 'diagram',
        title: 'What a small table looks like',
        purpose:
          'Notice that three different keys share bucket 5. A lookup for 37 goes straight to bucket 5 and compares at most three entries, instead of scanning the whole table. The index comes from the low four bits of the hash, because the table has 16 buckets.',
        exhibit: {
          id: 'sixteen-buckets',
          kind: 'table',
          title: 'A 16-bucket HashMap after put(5), put(21), put(37), put(8) with Integer keys',
          columns: ['Bucket index', 'Entries, in chain order', 'Why'],
          rows: [
            ['0 to 4', '(empty)', ''],
            ['5', '5 → 21 → 37', '5, 21 and 37 all end in binary 0101, so hash & 15 = 5'],
            ['6 and 7', '(empty)', ''],
            ['8', '8', '8 & 15 = 8'],
            ['9 to 15', '(empty)', ''],
          ],
          caption: 'Integer.hashCode() is the value itself, and spreading leaves values below 65,536 unchanged.',
        },
        alt: 'A table of 16 buckets numbered 0 to 15. Bucket 5 holds a chain of three entries, the keys 5, 21 and 37, in that order, because each of them leaves 5 when its low four bits are taken (hash & 15). Bucket 8 holds the key 8. Every other bucket is empty.',
      },
      {
        id: 'trace-put-and-resize',
        type: 'worked-example',
        title: 'Worked example: where keys go, and what a resize does',
        problem:
          'A `HashMap<Integer, String>` is created with the default capacity of 16. The keys 5, 21, 37 and 8 are put into it, in that order. Later the map grows past its threshold and the table doubles to 32 buckets. Find the bucket of each key before and after the resize, and the length of the longest chain.',
        assumptions: [
          'OpenJDK 8 or later, default load factor 0.75.',
          'Integer.hashCode() returns the value itself.',
          'The other entries that trigger the resize land in other buckets and are ignored here.',
        ],
        steps: [
          {
            text: 'Compute the spread hash of each key: `h ^ (h >>> 16)`. For values below 65,536, `h >>> 16` is 0, so the spread hash equals the key.',
            why: 'The map always works with the spread hash, not the raw hash code. Checking it first avoids a wrong index for large values.',
            state: 'hashes: 5, 21, 37, 8',
          },
          {
            text: 'Compute the index with `hash & (16 - 1)`, that is, the low four bits: 5 → 5, 21 → 5 (21 = 16 + 5), 37 → 5 (37 = 32 + 5), 8 → 8.',
            why: 'The capacity is a power of two, so the mask is the same as `hash % 16` for non-negative hashes, but cheaper.',
            state: 'bucket 5: 5 → 21 → 37 · bucket 8: 8',
          },
          {
            text: 'When 21 is put, bucket 5 already holds 5. The stored hash 5 differs from 21, so `equals` is never called, and 21 is appended to the chain. The same happens for 37.',
            why: 'Comparing the stored hash first is what makes collisions cheap: `equals` runs only for entries that could be the same key.',
          },
          {
            text: 'The table doubles to 32 buckets. For each entry, look at the bit worth 16 (the old capacity) in its stored hash. If it is 0, the entry stays at the same index; if it is 1, it moves to index + 16. Work out the new bucket of each of the four keys.',
            why: 'Doubling adds one more bit to the mask. Only that bit decides the move, so the map splits each chain in two without calling `hashCode` again.',
            learnerCompletes: true,
            state:
              '5 = 00101 → bit 16 is 0 → stays at 5 · 21 = 10101 → bit 16 is 1 → moves to 21 · 37 = 100101 → bit 16 is 0 → stays at 5 · 8 = 01000 → bit 16 is 0 → stays at 8',
          },
        ],
        result:
          'Before the resize, bucket 5 holds a chain of three (5, 21, 37) and bucket 8 holds 8. After the resize to 32 buckets, bucket 5 holds 5 and 37, bucket 21 holds 21, and bucket 8 still holds 8. The longest chain drops from 3 to 2.',
        incorrectApproach: {
          approach:
            'Recomputing each key’s bucket during the resize by calling `hashCode()` again, for example to explain why a mutated key “moves to the right place” on the next resize.',
          whyItFails:
            'The resize uses the hash stored in each node when it was inserted. A key mutated after `put` keeps its old stored hash through every resize, so it stays in a bucket chosen for a value it no longer has, and lookups with its new hash miss it.',
        },
        next: { kind: 'question', id: 'collections-map-001' },
      },
      {
        id: 'guided-put-steps',
        type: 'guided',
        title: 'Guided practice: the steps of put for a colliding key',
        item: { kind: 'question', id: 'collections-map-001' },
        support:
          'Use the seven steps of the mechanism explanation as your checklist. Note the two numbers in the question: the table already has 64 buckets, and the chain already has 8 entries. Hints are available if you are stuck.',
      },
      {
        id: 'recall-capacity',
        type: 'recall',
        title: 'Recall: what the capacity argument means',
        item: { kind: 'question', id: 'collections-map-007' },
      },
      {
        id: 'apply-mutable-key',
        type: 'application',
        title: 'Application: a key that changes after insertion',
        item: { kind: 'question', id: 'collections-map-002' },
      },
      {
        id: 'transfer-partitions',
        type: 'transfer',
        title: 'Transfer: from buckets to Kafka partitions',
        item: { kind: 'question', id: 'kafka-producers-004' },
        shift:
          'The same reduction of a hash to an index now picks a partition across brokers instead of a bucket in memory, the hash can be negative, and the range is not a power of two.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A hash table jumps to a bucket chosen from the key’s hash and compares only the entries there: expected O(1), O(n) when many keys collide.',
          '`HashMap` compares the stored hash before calling `equals`, and keeps that stored hash through every resize.',
          'A key whose hash changes after insertion is effectively lost: use immutable keys.',
          'The constructor argument is a number of buckets, rounded up to a power of two; use `HashMap.newHashMap(n)` to size for *n* entries.',
          'Reducing a hash to an index must handle negative hashes, including `Integer.MIN_VALUE`, wherever the range is not a power of two.',
        ],
      },
    ],
    completion: { attempt: ['recall-capacity', 'apply-mutable-key', 'transfer-partitions'] },
    review: {
      status: 'verified',
      method: 'docs',
      on: '2026-12-07',
      by: 'author',
      checks: ['claims', 'explanation'],
      fingerprint: 'd57a4dc6ef528c96',
      limitations:
        'Written and checked by a model, with no human review. HashMap claims were compared with the OpenJDK 21 source (hash, putVal, resize, treeifyBin, tableSizeFor, newHashMap); worked-example arithmetic by hand. Python dict and the production advice were not checked.',
    },
  },
])
