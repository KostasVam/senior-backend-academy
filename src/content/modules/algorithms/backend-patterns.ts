import { code, defineQuestions } from '@/content/define'

export default defineQuestions('algorithms', 'backend-patterns', [
  {
    id: 'algorithms-patterns-001',
    tags: ['lru-cache', 'linked-hash-map', 'eviction', 'thread-safety'],
    difficulty: 'advanced',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'A bounded LRU cache on top of LinkedHashMap',
    prompt:
      'Complete this cache so that it holds **at most** `capacity` entries, evicts the **least recently used** entry when it is full (a `get` counts as a use), and can be called from many threads.',
    template: {
      language: 'java',
      code: code`
        public final class LruCache<K, V> {
            private final Map<K, V> map;

            public LruCache(int capacity) {
                this.map = {{wrapper}}(new LinkedHashMap<K, V>(16, 0.75f, {{order}}) {
                    @Override
                    protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                        return {{evict}};
                    }
                });
            }

            public V get(K key)             { return map.get(key); }
            public void put(K key, V value) { map.put(key, value); }
        }
      `,
    },
    blanks: [
      {
        id: 'wrapper',
        options: [
          {
            id: 'synchronized-map',
            text: '`Collections.synchronizedMap`',
            rationale:
              'Correct. Every operation, including `get`, runs under one lock. That is required here, because in an access-ordered map a `get` relinks the entry and is therefore a structural modification.',
          },
          {
            id: 'concurrent-hash-map',
            text: '`new ConcurrentHashMap<>`',
            rationale:
              'This constructor *copies* the entries of the given map into a new `ConcurrentHashMap`. The `LinkedHashMap` with its ordering and eviction rule is discarded, leaving an unbounded map.',
          },
          {
            id: 'unmodifiable',
            text: '`Collections.unmodifiableMap`',
            rationale: 'An unmodifiable view rejects `put` with `UnsupportedOperationException`, and it adds no synchronisation for `get`, which still reorders the underlying map.',
          },
          {
            id: 'none',
            text: 'nothing: use the `LinkedHashMap` directly',
            rationale:
              '`LinkedHashMap` is not thread-safe. Concurrent calls corrupt the linked list that records the order, and with access ordering even two concurrent `get` calls are concurrent writes.',
          },
        ],
        answer: 'synchronized-map',
      },
      {
        id: 'order',
        options: [
          {
            id: 'access',
            text: '`true`',
            rationale: 'Correct. The third constructor argument is `accessOrder`. With `true`, each `get` or `put` moves the entry to the end, so the head of the list is the least recently used entry.',
          },
          {
            id: 'insertion',
            text: '`false`',
            rationale:
              'Insertion order: reading an entry does not move it. The eldest entry is then the one inserted first, which makes the cache FIFO. A hot entry is evicted simply because it is old.',
          },
        ],
        answer: 'access',
      },
      {
        id: 'evict',
        options: [
          {
            id: 'greater',
            text: '`size() > capacity`',
            rationale: 'Correct. The method is called *after* the new entry has been inserted, so the map exceeds its limit by one exactly when an eviction is due.',
          },
          {
            id: 'greater-equal',
            text: '`size() >= capacity`',
            rationale: 'Because the check runs after the insertion, this evicts as soon as the map reaches `capacity`. The cache never holds more than `capacity - 1` entries.',
          },
          {
            id: 'never',
            text: '`false`',
            rationale: 'This is what the default implementation returns. Nothing is ever evicted and the map grows without bound; access ordering alone does not limit the size.',
          },
        ],
        answer: 'greater',
      },
    ],
    explanation:
      '`LinkedHashMap` is a hash table whose entries are also threaded on a doubly linked list. Two features turn it into an LRU cache:\n\n- **Access order.** With the three-argument constructor and `accessOrder = true`, every access moves the entry to the tail of the list. The head is always the least recently used entry.\n- **`removeEldestEntry`.** After each insertion the map calls this hook with the head entry and removes it if the method returns `true`. `size() > capacity` keeps exactly `capacity` entries.\n\nBoth lookup and reordering are O(1): the hash table finds the entry, and relinking a node in a doubly linked list needs no search. A hand-built LRU cache uses the same two structures.\n\n**Thread safety.** The documentation states that in an access-ordered map merely querying with `get` is a structural modification. So no read is "read-only", and a `ReadWriteLock` with shared readers would corrupt the list just as no lock at all would. One mutual-exclusion lock around every operation is the minimum, which is what `Collections.synchronizedMap` provides.',
    productionImplications:
      'This cache is correct and adequate for moderate load, but every operation takes the same lock, so on a hot path with many cores it becomes a bottleneck, and it has no expiry, no loading and no statistics. Production services normally use a caching library such as Caffeine, which bounds size with a better eviction policy than plain LRU and avoids a global lock on reads. Whatever the implementation, size the cache from measurements (hit rate against memory), bound it by weight if entries vary greatly in size, and remember that a cache without time-based expiry serves stale data for as long as the entry stays popular.',
    misconceptions: [
      {
        claim: 'Reads on a map never need exclusive locking.',
        correction:
          'In an access-ordered `LinkedHashMap`, and in any LRU structure, a read updates the recency order. It is a write to shared state and needs the same protection as `put`.',
      },
      {
        claim: 'The first constructor argument of a map limits how many entries it can hold.',
        correction: 'It is the initial capacity of the hash table, a sizing hint. Maps grow as needed; a bound must be enforced explicitly.',
      },
    ],
    modelAnswer:
      'Three things. The LinkedHashMap has to be in access order, so the third constructor argument is true; otherwise it evicts by insertion age and I have a FIFO cache. The removeEldestEntry hook returns size greater than capacity, because it runs after the insert. And the map is wrapped in a synchronized map, because with access ordering even a get relinks the entry, so reads are writes and a read-write lock would not be safe. That gives a correct LRU with constant-time operations. For a hot path I would use Caffeine instead, since a single lock around every read does not scale and I usually also want expiry and metrics.',
    followUps: [
      {
        prompt: 'Implement the same cache without `LinkedHashMap`. Which structures do you need, and why is every operation O(1)?',
        difficulty: 'intermediate',
        keyPoints: [
          'A hash map from key to node, and a doubly linked list of nodes ordered by recency',
          'get: find the node through the map, unlink it and move it to the most-recent end',
          'put: insert or update, move to the most-recent end, and if over capacity remove the node at the least-recent end and its key from the map',
          'Doubly linked, so a node can be unlinked without traversing; sentinel head and tail nodes remove special cases',
          'The node must store its key so the map entry can be removed on eviction',
        ],
      },
      {
        prompt: 'Why is plain LRU not always a good eviction policy, and what do better policies take into account?',
        difficulty: 'advanced',
        keyPoints: [
          'A single scan over many cold keys (a batch job, a crawler) flushes the hot entries',
          'LRU tracks recency only; frequency matters for skewed workloads',
          'Policies such as LFU variants, ARC or W-TinyLFU combine recency and frequency, often with an admission filter',
          'Entry cost and size can be part of the decision (weighted capacity)',
        ],
      },
      {
        prompt: 'At 64 threads this cache is the top lock in the profiler. What are the options, and what do they give up?',
        difficulty: 'expert',
        keyPoints: [
          'Lock striping: several independent LRU segments chosen by key hash; recency becomes per segment, so eviction is only approximately LRU',
          'Record accesses in per-thread or lossy buffers and apply them to the order in batches under the lock, as Caffeine does; ordering is slightly delayed',
          'Sampled eviction: keep a last-access timestamp per entry and evict the oldest of a random sample, as Redis does; no global list at all',
          'Clock or second-chance schemes replace list relinking with a reference bit',
          'All of them trade exact LRU order for scalability, which is acceptable because LRU is itself only a heuristic',
        ],
      },
    ],
    prerequisites: ['Hash tables', 'Doubly linked lists', 'Intrinsic locks'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      { title: 'LinkedHashMap (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/LinkedHashMap.html', kind: 'official' },
      { title: 'Caffeine: a high performance caching library for Java', url: 'https://github.com/ben-manes/caffeine', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'algorithms-patterns-002',
    tags: ['k-way-merge', 'heap', 'external-sort', 'compaction'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Merging 200 sorted segment files',
    prompt:
      'A compaction job merges 200 segment files into one. Each file is sorted by key, and together they are far too large to load into memory. Put the steps of a k-way merge in the order in which they are first performed.',
    items: [
      { id: 'open', text: 'Open every segment and read only its first record.' },
      { id: 'build', text: 'Build a min-heap from those records, each tagged with the segment it came from.' },
      { id: 'pop', text: 'Remove the smallest record from the heap and append it to the output.' },
      { id: 'refill', text: 'Read the next record from the segment that the removed record came from and insert it into the heap; if that segment is exhausted, insert nothing.' },
      { id: 'repeat', text: 'Repeat removing and refilling until the heap is empty.' },
      { id: 'finish', text: 'Flush the output and make it durable, and only then retire the input segments.' },
    ],
    order: ['open', 'build', 'pop', 'refill', 'repeat', 'finish'],
    explanation:
      'The merge rests on one invariant: **the heap always contains the smallest unconsumed record of every segment that still has records.** The overall smallest remaining record must be one of those, and the heap delivers it in O(log k).\n\n1. **Open and read the heads.** Since each segment is sorted, its first record is its smallest.\n2. **Build the heap** from the k heads. The invariant now holds.\n3. **Remove the minimum and emit it.** It is the globally smallest remaining record.\n4. **Refill from the same segment.** Removing a record left its segment unrepresented in the heap; reading that segment\'s next record restores the invariant. Reading from any other segment would not, and could let a larger record be emitted before a smaller one.\n5. **Repeat** until the heap is empty, which means every segment is exhausted.\n6. **Make the output durable, then retire the inputs.** In the other order, a crash loses data.\n\nCost: for N records in total, O(N log k) time and O(k) memory (one heap entry and one read buffer per segment). Concatenating and sorting would cost O(N log N) and need all the data in memory.',
    productionImplications:
      'This is the core of external merge sort, LSM-tree compaction, merging sorted runs in a database, and combining sorted responses from shards in a scatter-gather query. Practical limits are per-segment read buffers (k buffers must fit in memory) and open file descriptors, which is why very large merges are done in several passes. When the same key can occur in several segments, the comparator needs a tie-breaker, usually segment age, so that the newest version wins and older ones are dropped. Write the output to a temporary name and rename it atomically, so a crash never exposes a half-written segment. Python offers this algorithm as `heapq.merge`.',
    misconceptions: [
      {
        claim: 'After emitting a record you can refill the heap from any segment, for example round-robin.',
        correction:
          'The heap must hold the head of every non-exhausted segment. Only the segment whose head was just removed is missing, so that is the one to read from.',
      },
      {
        claim: 'Merging k sorted inputs requires comparing all k heads for every output record.',
        correction: 'A linear scan of the heads costs O(k) per record. A heap reduces it to O(log k), which matters once k is in the hundreds.',
      },
    ],
    modelAnswer:
      'I open all the segments and read just the first record of each, and put those into a min-heap together with the segment they came from. Then I loop: take the smallest record off the heap, write it out, and read the next record from that same segment into the heap, or nothing if the segment is finished. When the heap is empty everything has been merged. The invariant is that the heap holds the current head of every segment, so its minimum is the global minimum. That costs N log k time and only k records of memory. At the end I flush and sync the output, rename it into place, and only then delete the inputs, so a crash at any point leaves either the old segments or the complete new one.',
    followUps: [
      {
        prompt: 'What are the time and memory costs, and when is a heap not worth it?',
        difficulty: 'intermediate',
        keyPoints: [
          'O(N log k) comparisons for N records from k inputs; O(k) heap entries plus one buffer per input',
          'For small k, such as 2 to 8, a linear scan of the heads is as fast or faster',
          'I/O usually dominates, so buffer sizes and sequential reads matter more than the comparison count',
        ],
      },
      {
        prompt: 'The same key can appear in several segments with different versions, and only the newest must survive. How do you change the merge?',
        difficulty: 'advanced',
        keyPoints: [
          'Order the heap by key, then by segment recency, so the newest version of a key is removed first',
          'Emit it, then discard subsequent records with the same key, refilling from each of their segments',
          'Deletion markers (tombstones) must be kept until no older segment can still contain the key',
          'The merge remains a single sequential pass',
        ],
      },
      {
        prompt: 'A query fans out to 20 shards and needs the global top 100 by score. How does this merge apply, and how many rows must each shard return?',
        difficulty: 'advanced',
        keyPoints: [
          'Each shard returns its own results sorted by score; the coordinator runs a k-way merge and stops after 100 records',
          'Each shard must return up to 100 rows, because in the worst case all of the global top 100 are on one shard',
          'Requesting fewer per shard gives wrong results, not merely approximate ordering',
          'Deep pagination (rows 10,000 to 10,100) forces every shard to produce 10,100 rows, which is why cursor-based pagination is preferred',
        ],
      },
    ],
    prerequisites: ['Heaps and priority queues', 'Sorted runs'],
    versions: [],
    references: [
      { title: 'Python standard library: heapq.merge', url: 'https://docs.python.org/3/library/heapq.html', kind: 'official' },
      { title: 'The Art of Computer Programming, Volume 3 (Knuth)', kind: 'book', locator: 'Section 5.4.1, Multiway Merging and Replacement Selection' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 3, SSTables and LSM-Trees' },
    ],
    hints: ['After a record has been removed from the heap, which segment is no longer represented in it?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'algorithms-patterns-003',
    tags: ['deduplication', 'bloom-filter', 'idempotency', 'capacity-estimation', 'partitioning'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Deduplicating two billion payment events a day',
    prompt:
      'A payment-event pipeline receives about 2 billion events per day. Producers retry on timeouts, so roughly 1% of events are duplicates that carry the same `eventId` (a UUID) as an earlier event. Almost all duplicates arrive within minutes of the original, but some arrive up to 24 hours later. A consumer posts each event to a ledger, and an event must never be posted twice.\n\nDesign the deduplication. Say where it happens, which data structures or stores it uses, roughly how much memory or storage they need, and what happens when the deduplicating component restarts or is scaled out.',
    rubric: [
      { id: 'sizing', text: 'Estimates the state for exact deduplication: 2 billion 16-byte ids are 32 GB before any overhead, so a single in-process set is not an option', weight: 3, level: 'must' },
      { id: 'sink-idempotent', text: 'Anchors correctness at the ledger: a unique constraint or insert-if-absent on eventId in the same transaction as the posting', weight: 3, level: 'must' },
      { id: 'bloom-limits', text: 'Explains that a Bloom filter has false positives, so on its own it would discard genuine payments; uses it only to skip lookups for definitely-new ids', weight: 3, level: 'must' },
      { id: 'partitioning', text: 'Routes events by eventId (or a key that determines it) so that all copies of an event reach the same partition and the same deduplication state', weight: 2, level: 'senior' },
      { id: 'window', text: 'Bounds the state with the 24-hour window: TTL or time-bucketed storage, and a stated policy for duplicates that arrive later', weight: 2, level: 'senior' },
      { id: 'atomicity', text: 'Addresses the gap between recording an id as seen and applying its effect, and closes it by making them one atomic step', weight: 2, level: 'senior' },
      { id: 'restart-scale', text: 'Explains restart and rebalancing: state is durable or rebuilt from a changelog, and moves with the partition', weight: 2, level: 'senior' },
      { id: 'bloom-math', text: 'Quantifies the probabilistic option: about 10 bits per id for a 1% false-positive rate, roughly 2.4 GB for a day of ids', weight: 1, level: 'staff' },
      { id: 'tiering', text: 'Exploits the arrival pattern: a small fast store catches the duplicates that arrive within minutes, and the durable check handles the rare late ones', weight: 2, level: 'staff' },
      { id: 'operations', text: 'Covers operation: duplicate-rate and store-size metrics, behaviour when the store is unavailable, and the limits of broker-level exactly-once', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Keeps all seen ids in a HashSet inside the service',
      'Uses a Bloom filter to decide that an event is a duplicate and drops it',
      'States that the message broker\'s exactly-once setting makes deduplication unnecessary',
      'Deduplicates per instance without routing by id, so duplicates can land on different instances',
      'Marks the id as seen and posts to the ledger as two independent steps without discussing a crash between them',
    ],
    explanation:
      '**How big is the problem?** Exact deduplication means remembering every id for the 24-hour window. 2 × 10^9 ids at 16 bytes each are 32 GB of raw keys. In a Java `HashSet` the per-entry overhead multiplies that several times. This does not fit in one process, and it must survive restarts.\n\n**Where correctness lives.** Whatever is done upstream, the ledger write must be idempotent: a unique constraint on `eventId`, with the insert of the id and the posting in **one transaction**. A duplicate then fails the constraint and is skipped. This is the only place where "seen" and "applied" can be made atomic, and it also covers duplicates that arrive after any upstream window has expired. Everything else is an optimisation that keeps most duplicates away from the database.\n\n**Why a Bloom filter cannot decide alone.** A Bloom filter answers "definitely not seen" or "possibly seen". It has no false negatives, but it does have false positives: at about 10 bits per id it is wrong for roughly 1% of *new* ids. Dropping on "possibly seen" would discard about 20 million genuine payments a day. Used the other way round it is valuable: "definitely not seen" (99% of events) skips the lookup, and only "possibly seen" goes to the authoritative store. For 2 × 10^9 ids at 1% that is about 2.4 GB, kept as hourly filters that are rotated out.\n\n**Scaling out.** Duplicates can only be detected if both copies meet the same state. Partition the stream by `eventId` so that all copies of an event go to the same partition, and keep the deduplication state per partition: a local embedded key-value store with a changelog, or a shared store keyed by id with a TTL. On restart or rebalance the state is restored from the changelog or is already in the shared store.\n\n**Using the arrival pattern.** Because almost all duplicates arrive within minutes, a small recent-ids store with a TTL of ten minutes or so (a few tens of millions of ids) catches nearly all of them cheaply. The rare late duplicate falls through to the unique constraint.\n\n**The crash window.** If "mark as seen" and "post" are separate steps, a crash between them either loses the event (marked, not posted) or lets a duplicate through (posted, not marked). Upstream stages must therefore be allowed to err only in the direction of letting duplicates through, with the transactional ledger write as the backstop.',
    productionImplications:
      'Deduplication designs fail at the edges: a rebalance that moves a partition away from its state, a TTL shorter than the real retry horizon, a cache outage that is handled by "assume new" on a path with no backstop, or by "assume duplicate", which silently drops payments. Decide explicitly what each layer does when its state is unavailable. Track the duplicate rate as a metric, since a jump usually means a producer is retrying aggressively or a consumer is reprocessing. Size the unique index too: two billion rows a day needs partitioning by time and a retention policy, and the constraint must then include the partition key or be enforced on a separate idempotency table.',
    misconceptions: [
      {
        claim: 'A Bloom filter can tell whether an event was already processed.',
        correction:
          'It can prove that an event was *not* processed. A positive answer is only "maybe", and treating it as "yes" loses data at the false-positive rate.',
      },
      {
        claim: 'Exactly-once delivery in the message broker removes duplicates.',
        correction:
          'Broker-level guarantees cover the broker\'s own retries and transactional read-process-write within it. Two events that a producer application sent twice are two distinct messages, and effects in an external database are outside the broker\'s transaction.',
      },
    ],
    modelAnswer:
      'I would start with the size, because it rules things out. Two billion UUIDs a day is thirty-two gigabytes of keys before overhead, so remembering them in a set inside the service is out, and whatever holds them has to survive restarts.\n\nCorrectness I put at the ledger. The posting and the insert of the event id happen in one database transaction with a unique constraint on the id, so a duplicate simply fails the insert and is skipped. That is the only place where seen and applied are atomic, and it covers duplicates that arrive a day later.\n\nIn front of that I add cheaper layers to keep duplicates off the database. I partition the stream by event id so every copy of an event lands on the same partition. Since nearly all duplicates arrive within minutes, each partition keeps a store of recent ids with a short TTL, backed by a changelog so it survives restarts and moves with the partition on a rebalance. I can add a Bloom filter per hour as a pre-check, about ten bits per id, so roughly two and a half gigabytes for a day at one percent false positives, but only to say definitely new and skip a lookup. I would never drop on a Bloom hit, because one percent false positives means twenty million lost payments a day.\n\nThe rule for every upstream layer is that when in doubt it lets the event through, and the transactional write decides. I would monitor the duplicate rate and the size of each store, and I would write down what each layer does when its state is unavailable.',
    followUps: [
      {
        prompt: 'Why can a Bloom filter produce false positives but never false negatives, and how do you size one?',
        difficulty: 'advanced',
        keyPoints: [
          'Adding an id sets k bit positions; a lookup reports "possibly present" only if all k are set',
          'Bits are never cleared, so an added id is always found: no false negatives',
          'Other ids may have set the same k bits: false positives, more likely as the filter fills',
          'Bits per element is about 1.44 × log2(1/p): roughly 9.6 bits for 1% and 14.4 bits for 0.1%, with about 7 and 10 hash functions',
          'A standard Bloom filter cannot delete, hence rotation by time bucket',
        ],
        modelAnswer:
          'Adding an element sets a handful of bit positions chosen by hash functions, and a lookup says possibly present only if all of those bits are set. Bits are never cleared, so anything that was added will always be found, which is why there are no false negatives. But the bits for a new element may all have been set by other elements, and that is a false positive. The rate depends on bits per element: about ten bits and seven hash functions give one percent, about fourteen bits give a tenth of a percent. For two billion ids that is roughly two and a half to three and a half gigabytes. Since you cannot remove elements from a standard Bloom filter, I would keep one per hour and drop the oldest.',
      },
      {
        prompt: 'The consumer crashes after the ledger transaction commits but before it acknowledges the message. Walk through what happens.',
        difficulty: 'expert',
        keyPoints: [
          'The broker redelivers the message, to this consumer or another one',
          'The upstream recent-ids store may or may not contain the id, depending on when it was written',
          'The ledger transaction attempts the insert of the same eventId, violates the unique constraint and rolls back',
          'The consumer treats that specific violation as success and acknowledges',
          'The outcome is at-least-once delivery with an idempotent effect, which is what "exactly once" means in practice',
        ],
        modelAnswer:
          'The message was not acknowledged, so the broker delivers it again, possibly to a different instance. Whether my fast deduplication layer catches it depends on whether the id was recorded before the crash, and I do not want to depend on that. The redelivered event reaches the ledger write, which tries to insert the same event id in the same transaction as the posting. The unique constraint rejects it, the transaction rolls back, and the consumer recognises that particular violation as already done and acknowledges the message. So delivery is at least once and the effect happens once. That is the realistic meaning of exactly-once: idempotent processing, not a guarantee from the transport.',
      },
      {
        prompt: 'The ledger database cannot sustain a unique index over two billion new rows per day. What are your options?',
        difficulty: 'expert',
        keyPoints: [
          'Partition the idempotency table by time and drop old partitions; the id must then embed or be paired with a timestamp so the right partition is checked',
          'Use time-ordered ids (UUIDv7 or similar) so index inserts are append-mostly instead of random',
          'Shard the ledger by account or id range, so each shard has a smaller index',
          'Move the check into the aggregate: a per-account sequence number or last-applied id, updated with a conditional write',
          'State what is given up in each case, such as cross-partition uniqueness for very late duplicates',
        ],
        modelAnswer:
          'Random UUIDs are the worst case for a unique index, because every insert lands on a random page. First I would see whether the ids can be time-ordered, like UUID version 7, which turns the index into mostly appends. Second, I would keep idempotency keys in their own table, partitioned by day, and drop partitions after the retry horizon; then the lookup needs to know the day, so either the id carries a timestamp or I check the last two partitions. Third, if the ledger is sharded by account, each shard only indexes its own events. And for per-account flows I might not store ids at all: a per-account sequence number with a conditional update rejects anything that is not the next expected event. Each option narrows what is guaranteed, typically for duplicates that arrive later than the retention, and I would make that explicit and agree it with the business.',
      },
    ],
    prerequisites: ['Hash sets and their memory cost', 'Idempotency', 'Stream partitioning', 'Unique constraints'],
    versions: [],
    references: [
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Fault Tolerance: idempotence and exactly-once message processing' },
      { title: 'Burton H. Bloom: Space/Time Trade-offs in Hash Coding with Allowable Errors', kind: 'paper', locator: 'Communications of the ACM 13(7), 1970' },
      { title: 'Apache Kafka documentation: Message Delivery Semantics', url: 'https://kafka.apache.org/documentation/#semantics', kind: 'official' },
    ],
    estimatedSeconds: 900,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
