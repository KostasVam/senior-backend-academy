import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'hash-tables',
  title: 'Hash tables: buckets, collisions, replacement and resizing',
  area: 'foundations',
  summary:
    'Put string keys into a table that works like java.util.HashMap. See which bucket each key lands in, how keys with the same hash code share a chain, and when the table doubles.',
  objectives: [
    { concept: 'hash-table', objective: 'ht-structure' },
    { concept: 'hash-table', objective: 'ht-cost' },
    { concept: 'hash-table', objective: 'ht-resize' },
    { concept: 'hash-function', objective: 'hf-bucket-index' },
  ],
  level: 2,
  minutes: 10,
  prerequisites: [],
  learn: [
    'How a key becomes a bucket index: hash code, spread, then a mask of the capacity.',
    'Why two different keys can land in one bucket, and how equals tells them apart.',
    'Why putting an existing key replaces the value and leaves the size unchanged.',
    'When the table doubles: the insert that pushes the size above capacity × load factor.',
    'Why lookup cost depends on chain length rather than table size.',
  ],
  assumptions: [
    'Keys are Strings, hashed with String.hashCode, and the capacity is always a power of two.',
    'The default capacity is 16 and the load factor 0.75, so the threshold is 12.',
    'A new entry is appended to the end of its bucket’s chain, and a lookup walks the chain comparing the stored hash first and then the key.',
  ],
  simplifications: [
    'The table exists from the start; HashMap allocates it on the first put.',
    'Chains are never converted to trees; HashMap does so when a bucket that already has 8 entries gets another and the capacity is at least 64 (in a smaller table it resizes instead).',
    'Values are not shown beyond a version number that counts replacements.',
    'Only put, get and remove are modelled, with no iteration, null keys or concurrency.',
  ],
  versions: 'Hash codes, bucket indices and the resize point were checked against java.util.HashMap on OpenJDK 17.',
  scenarios: ['collision', 'replace', 'resize', 'long-chain'],
  predictions: [
    {
      id: 'same-bucket',
      scenario: 'collision',
      beforeStep: 2,
      prompt:
        '"Aa" is in bucket 0 with hash code 2112. The next action puts "BB", which also has hash code 2112. Which bucket does "BB" go to?',
      options: [
        { id: 'same', text: 'The same bucket, 0, after "Aa".' },
        { id: 'different', text: 'A different bucket: the table never puts two keys together.' },
      ],
      answer: 'same',
      explanation:
        'The bucket depends only on the hash code and the capacity, so equal hash codes give the same bucket. The table keeps both entries in a chain and uses equals to tell the keys apart. A chained table like HashMap does not avoid collisions when keys outnumber buckets, and a collision does not move a key to another bucket there.',
    },
    {
      id: 'replace-size',
      scenario: 'replace',
      beforeStep: 2,
      prompt:
        'The table holds user:42 and pear, so its size is 2. The next action puts user:42 again. What is the size afterwards?',
      options: [
        { id: '2', text: '2: the key is already there, so its value is replaced.' },
        { id: '3', text: '3: the table adds another entry for the key.' },
      ],
      answer: '2',
      explanation:
        'The put finds user:42 in its bucket by hash and equals, so it replaces the value. A map holds each key once; a second entry for the same key would make a get ambiguous.',
    },
    {
      id: 'thirteenth-put',
      scenario: 'resize',
      beforeStep: 12,
      prompt:
        'The table has 16 buckets and holds 12 entries; the threshold is 16 × 0.75 = 12. The next action puts a thirteenth key. Does the table resize?',
      options: [
        { id: 'resize', text: 'Yes: the size 13 exceeds 12, so it doubles to 32 buckets.' },
        { id: 'no-resize', text: 'No: it only resizes when all 16 buckets are used.' },
      ],
      answer: 'resize',
      explanation:
        'The trigger is the size, not the number of used buckets. Once the size exceeds capacity × load factor the table doubles and every entry is placed again by the new mask. Waiting until every bucket is used would let chains grow long first, because collisions leave some buckets empty while others fill.',
    },
    {
      id: 'chain-cost',
      scenario: 'long-chain',
      beforeStep: 4,
      prompt:
        'Four keys with the same hash code sit in bucket 15 in the order AaAa, AaBB, BBAa, BBBB. The next action is get("BBBB"). How many entries does the lookup examine?',
      options: [
        { id: '4', text: '4: it walks the chain from the head until it finds BBBB.' },
        { id: '1', text: '1: the hash takes it straight to the entry.' },
        { id: '2', text: '2: it halves the chain.' },
      ],
      answer: '4',
      explanation:
        'The hash only picks the bucket. Inside it the lookup walks the chain in order, and BBBB is last. A chain is a linked list, not an index, so the lookup neither jumps to the entry (1) nor halves the chain (2). Cost grows with the chain length, not the table size, which is why a good hash function spreads keys out.',
    },
  ],
  checks: ['collections-map-007', 'algorithms-structures-013', 'algorithms-structures-012'],
  apply: [
    {
      kind: 'exercise',
      id: 'exercise-py-lru-cache',
      why: 'A hash map finds an entry by key in constant time on average, because chains stay short. The exercise adds recency order on top. Decide what the hash table gives you (lookup by key) and what it cannot give (order by use), and how the solution combines the two.',
    },
    {
      kind: 'exercise',
      id: 'exercise-py-money-value-object',
      why: 'Dict and set lookups compare hashes first and then equality, as the chain walk here does (CPython’s internal layout differs). Values that compare equal must have the same hash, or equal Money values are not found as one key. Check what each hash and eq choice does to the set-size case.',
    },
    {
      kind: 'design',
      id: 'design-url-shortener',
      why: 'Compare the truncated-hash-of-URL code option and the shard chosen by hash of the code with the bucket model: truncating a hash lets different inputs share one value, and a hash maps a key to a partition. Read what the design says must happen when two URLs collide.',
    },
  ],
  references: [
    {
      title: 'Java SE 21 API: java.util.HashMap',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html',
      kind: 'official',
    },
    {
      title: 'Java SE 21 API: java.lang.String (hashCode)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html',
      kind: 'official',
    },
    {
      title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
      kind: 'book',
      locator: 'Hash tables (chapter 11 in the 3rd and 4th editions)',
    },
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation'],
    fingerprint: '4f98ad29f7673838',
    limitations:
      '2026-12-08: explanations revised in a feedback audit, checked by a separate model review (claims, references, explanation); no human review. Earlier 2026-12-07 source checks stand. Sources beyond those cited were not re-opened.',
  },
})
