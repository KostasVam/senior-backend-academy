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
  {
    id: 'algorithms-patterns-004',
    tags: ['sliding-window', 'prefix-sums', 'two-pointers', 'monotonic-stack', 'interval-merging'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching backend problems to algorithmic patterns',
    prompt:
      'Match each problem with the pattern that solves it **most directly** within the stated constraints. Two patterns on the right are not used.',
    left: [
      {
        id: 'window-sum',
        text: 'Transfers (all positive amounts) are sorted by time. Find the largest total amount moved within any 24-hour period.',
      },
      {
        id: 'range-queries',
        text: 'Daily totals for the last 20 years never change. Answer thousands of "total between day X and day Y" queries per second.',
      },
      {
        id: 'pair-sum',
        text: 'In a sorted array of refund amounts, find two refunds that add up exactly to a disputed total, using O(1) extra memory.',
      },
      {
        id: 'overlaps',
        text: 'Several teams submit maintenance windows. Combine overlapping windows into the smallest list of disjoint windows.',
      },
      {
        id: 'next-higher',
        text: 'For each minute of a day\'s p99 latency series, find how many minutes pass until a strictly higher value occurs.',
      },
    ],
    right: [
      { id: 'sliding-window', text: 'Sliding window with a running sum' },
      { id: 'prefix-sums', text: 'Prefix sums' },
      { id: 'two-pointers', text: 'Two pointers moving inward from both ends' },
      { id: 'sort-sweep', text: 'Sort by start, then sweep' },
      { id: 'monotonic-stack', text: 'Monotonic stack' },
      { id: 'binary-search-answer', text: 'Binary search on the answer' },
      { id: 'backtracking', text: 'Backtracking over subsets' },
    ],
    pairs: {
      'window-sum': 'sliding-window',
      'range-queries': 'prefix-sums',
      'pair-sum': 'two-pointers',
      overlaps: 'sort-sweep',
      'next-higher': 'monotonic-stack',
    },
    explanation:
      '- **Largest total in any 24 hours: sliding window.** Move a right pointer over the transfers, add each amount to a running sum, and advance the left pointer (subtracting) while the window spans more than 24 hours. Each transfer enters and leaves once: O(n). It works because all amounts are positive and the input is sorted by time.\n- **Many range totals over fixed data: prefix sums.** Precompute `prefix[i]` = total of days 0 to i − 1 once, in O(n). Every query is then `prefix[y + 1] − prefix[x]`, O(1). A sliding window would answer one range per pass; prefix sums answer any range instantly.\n- **Pair with a given sum in a sorted array, O(1) memory: two pointers.** Start at both ends. If the sum is too small, move the left pointer right; if too large, move the right pointer left. O(n) time, no extra memory. A hash set also finds the pair in O(n), but needs O(n) memory, which the constraint rules out.\n- **Merging overlapping windows: sort and sweep.** Sort by start time, then walk the list, extending the current window while the next one starts before it ends. O(n log n), dominated by the sort.\n- **Next strictly higher value: monotonic stack.** Keep a stack of indices whose next higher value is not yet known, with values non-increasing from bottom to top. Each new value pops every smaller value, and for each popped index the answer is the distance to the current index. Every index is pushed and popped once: O(n), where a naive search is O(n²).\n\nBinary search on the answer suits "smallest value that makes a monotone condition true" problems, and backtracking suits exhaustive search; none of these problems needs either.',
    productionImplications:
      'Recognising the pattern is what turns a quadratic first draft into a linear job: per-request rate windows, dashboards over fixed historical aggregates, reconciliation of sorted feeds, calendar and maintenance scheduling, and alerting rules over time series. The preconditions matter as much as the pattern: the sliding window needs positive values and sorted input, two pointers need sorted input, and prefix sums need data that does not change, or a Fenwick tree when it does. State the precondition in the code and check it at the boundary.',
    misconceptions: [
      {
        claim: 'A sliding window works for any "best subarray" problem.',
        correction:
          'Shrinking the window when a limit is exceeded is valid only when extending the window can never make the condition easier to satisfy, for example with non-negative values. With negative values, other techniques are needed.',
      },
      {
        claim: 'Prefix sums and sliding windows are interchangeable.',
        correction:
          'A sliding window answers one moving range in one pass. Prefix sums answer arbitrary ranges in O(1) each after O(n) preparation, but must be rebuilt or replaced by a Fenwick or segment tree if the data changes.',
      },
    ],
    modelAnswer:
      'Largest total in any twenty-four hours over sorted, positive transfers is a sliding window with a running sum, linear. Thousands of range totals over fixed data is prefix sums: precompute once and every query is a subtraction. Two refunds summing to a target in a sorted array with constant memory is two pointers from both ends; a hash set would need linear memory. Merging maintenance windows is sort by start and sweep. And next higher latency for every minute is a monotonic stack, where each index is pushed and popped once. Binary search on the answer and backtracking are not needed for any of these.',
    followUps: [
      {
        prompt: 'The daily totals in the range-query problem are now corrected several times per minute. What do you use instead of plain prefix sums?',
        difficulty: 'intermediate',
        keyPoints: [
          'A Fenwick (binary indexed) tree gives O(log n) point updates and O(log n) prefix queries',
          'A segment tree does the same and also supports range updates or other aggregates such as min and max',
          'If updates are rare relative to queries, rebuilding prefix sums after a batch of updates can still be simplest',
        ],
      },
      {
        prompt: 'For the 24-hour window problem, transfers can now be refunds with negative amounts. Does the sliding window still work?',
        difficulty: 'advanced',
        keyPoints: [
          'The window is defined by time, not by the sum, so moving the left edge by time remains valid even with negative amounts',
          'What breaks is shrinking a window based on its sum (for example "shortest window with total at least X")',
          'For fixed-duration windows the running sum is still correct; the maximum over all windows is still O(n)',
          'Precisely stating what defines the window decides whether the technique applies',
        ],
      },
    ],
    prerequisites: ['Arrays and sorting', 'Stacks', 'Big O notation'],
    versions: [],
    references: [
      { title: 'The Algorithm Design Manual (Skiena)', kind: 'book', locator: 'Chapter 4, Sorting: applications of sorting' },
      { title: 'Python standard library: itertools.accumulate', url: 'https://docs.python.org/3/library/itertools.html#itertools.accumulate', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'algorithms-patterns-005',
    tags: ['binary-search', 'binary-search-on-answer', 'greedy', 'capacity-planning'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Splitting ordered jobs across a fixed number of workers',
    prompt:
      'A nightly pipeline has n jobs that must run in a fixed order, with known durations. They are split into at most W consecutive batches, one per worker, and you want the longest batch to be as short as possible. You solve it with a binary search over the possible batch limit, using the fact that if a limit is feasible, every larger limit is feasible too.\n\nPut the steps in the order in which they are first performed.',
    items: [
      { id: 'bounds', text: 'Set `lo` to the duration of the longest single job and `hi` to the sum of all durations.' },
      { id: 'mid', text: 'Take `mid = lo + (hi - lo) / 2` as the candidate limit for the longest batch.' },
      { id: 'check', text: 'Walk the jobs in order, packing each into the current batch unless that would exceed `mid`, in which case start a new batch; count the batches.' },
      { id: 'shrink', text: 'If the count is at most W, set `hi = mid`; otherwise set `lo = mid + 1`.' },
      { id: 'repeat', text: 'Go back to choosing a candidate while `lo < hi`.' },
      { id: 'answer', text: 'Return `lo` as the smallest feasible limit, and build the actual batches with one more greedy pass at that limit.' },
    ],
    order: ['bounds', 'mid', 'check', 'shrink', 'repeat', 'answer'],
    explanation:
      'This is **binary search on the answer**: instead of searching an array, search the range of possible answers for the smallest value that satisfies a monotone condition.\n\n1. **Bounds.** No limit below the longest job can work, since that job must fit in some batch. The sum of all durations always works, with one batch. The answer lies in `[lo, hi]`.\n2. **Candidate.** Take the midpoint, computed without overflow.\n3. **Feasibility check.** For a fixed limit, greedy packing is optimal: putting a job into the current batch whenever it fits never uses more batches than any other split. The check is O(n).\n4. **Shrink.** If the candidate needs at most W batches, it is feasible and the answer is `mid` or smaller, so keep `mid` in range with `hi = mid`. If not, every smaller limit fails too, so `lo = mid + 1`. Both branches make the range strictly smaller.\n5. **Repeat** until the range has one value.\n6. **Answer.** `lo` is the smallest feasible limit; one more greedy pass produces the batches.\n\nCost: O(n × log(sum of durations)). With 10,000 jobs and a total of a few million seconds, about 22 iterations of a linear check.\n\nThe pattern applies whenever "is X enough?" is easy to check and monotone in X: the smallest capacity that meets an SLA, the minimum number of partitions, the lowest rate limit that still drains a queue in time.',
    productionImplications:
      'Many capacity questions have this shape: the fewest consumers that keep lag under a target given a throughput model, the smallest batch size that meets a deadline, the minimum heap that passes a replayed load test. When the feasibility check is a simulation or an expensive test, binary search keeps the number of runs logarithmic. The monotonicity assumption must actually hold; if more workers can make things slower (contention, coordination overhead), binary search silently returns a wrong answer, so validate the assumption on a few points first.',
    misconceptions: [
      {
        claim: 'Binary search only works on sorted arrays.',
        correction:
          'It works on any monotone predicate over an ordered domain. A sorted array is just one example of such a predicate (element ≥ target).',
      },
      {
        claim: 'The greedy check might be too optimistic or pessimistic, so the result is approximate.',
        correction:
          'For a fixed limit and a fixed order, packing each job into the current batch whenever it fits minimises the number of batches, so the check is exact and the search finds the true optimum.',
      },
    ],
    modelAnswer:
      'I set the bounds first: the longest single job as the lower bound, because it has to fit somewhere, and the sum of all jobs as the upper bound, which is one batch. Then I loop: take the midpoint as a candidate limit, pack jobs greedily in order and count batches. If it needs at most W batches, the answer is the midpoint or less, so hi becomes mid; otherwise lo becomes mid plus one. When lo meets hi that is the minimum limit, and one more greedy pass gives the batches. It is n times the log of the total duration, and it relies on feasibility being monotone in the limit, which it is here.',
    followUps: [
      {
        prompt: 'Why is the greedy packing optimal for a fixed limit?',
        difficulty: 'intermediate',
        keyPoints: [
          'Exchange argument: any valid split can be transformed into the greedy one without increasing the batch count',
          'Greedy ends each batch as late as possible, so every later batch starts no later than in any other solution',
          'With a fixed job order there are no choices other than where to cut',
        ],
      },
      {
        prompt: 'The jobs may now run in any order. Does the same approach still give the optimum?',
        difficulty: 'advanced',
        keyPoints: [
          'No: the problem becomes multiprocessor scheduling (makespan minimisation), which is NP-hard',
          'Binary search on the limit still works structurally, but the feasibility check becomes bin packing, itself NP-hard',
          'Practical answer: longest-processing-time-first assignment to the least loaded worker, which is within a constant factor of optimal',
          'For a handful of workers and jobs, exact search or an ILP solver is feasible',
        ],
      },
    ],
    prerequisites: ['Binary search', 'Greedy algorithms'],
    versions: [],
    references: [
      { title: 'The Algorithm Design Manual (Skiena)', kind: 'book', locator: 'Dynamic Programming chapter: the (linear) partition problem' },
      { title: 'Programming Pearls (Bentley)', kind: 'book', locator: 'Column 4, Writing Correct Programs: binary search invariants' },
    ],
    hints: ['What is the smallest limit that could possibly work, and the largest you would ever need?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'algorithms-patterns-006',
    tags: ['rate-limiting', 'sliding-window', 'deque', 'boundary-conditions'],
    difficulty: 'advanced',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'A sliding-log rate limiter',
    prompt:
      'Complete this per-client rate limiter. It must accept at most `limit` requests in any window of `window` seconds: a request at time `t` counts against the requests accepted in the interval `(t − window, t]`, so a request accepted exactly `window` seconds earlier no longer counts. Rejected requests must not make the client wait longer than if they had not been sent.',
    template: {
      language: 'python',
      code: code`
        from collections import deque

        class SlidingLogLimiter:
            def __init__(self, limit, window):
                self.limit = limit
                self.window = window
                self.accepted = deque()   # timestamps of accepted requests, oldest first

            def allow(self, now):
                while self.accepted and self.accepted[0] {{cmp}} now - self.window:
                    self.accepted.{{evict}}()
                if len(self.accepted) {{check}} self.limit:
                    self.accepted.append(now)
                    return True
                {{rejected}}
                return False
      `,
    },
    blanks: [
      {
        id: 'cmp',
        options: [
          {
            id: 'le',
            text: '`<=`',
            rationale:
              'Correct. A timestamp at or before `now - window` lies outside the half-open interval `(now − window, now]` and must be discarded, including one exactly `window` seconds old.',
          },
          {
            id: 'lt',
            text: '`<`',
            rationale:
              'This keeps a timestamp exactly `window` seconds old, so the window becomes the closed interval `[now − window, now]`. Requests are rejected at the boundary that the requirement says should be allowed.',
          },
          {
            id: 'ge',
            text: '`>=`',
            rationale: 'This discards the timestamps that are still inside the window and keeps the expired ones: the limiter would forget recent requests.',
          },
        ],
        answer: 'le',
      },
      {
        id: 'evict',
        options: [
          {
            id: 'popleft',
            text: '`popleft`',
            rationale: 'Correct. Timestamps are appended in time order, so the oldest is at the left. `popleft` removes it in O(1).',
          },
          {
            id: 'pop',
            text: '`pop`',
            rationale: '`pop` removes the newest timestamp at the right end. The loop condition looks at the oldest, so it would delete recent entries while the expired one stays.',
          },
          {
            id: 'clear',
            text: '`clear`',
            rationale: 'This forgets every accepted request as soon as one has expired, so a client can immediately send another full `limit` of requests.',
          },
        ],
        answer: 'popleft',
      },
      {
        id: 'check',
        options: [
          {
            id: 'lt',
            text: '`<`',
            rationale: 'Correct. After expiry the deque holds the requests accepted in the current window. If fewer than `limit` are there, accepting one more keeps the count at or below the limit.',
          },
          {
            id: 'le',
            text: '`<=`',
            rationale: 'With `limit` requests already in the window this accepts one more, allowing `limit + 1` requests per window.',
          },
          {
            id: 'gt',
            text: '`>`',
            rationale: 'This inverts the decision: an empty deque would reject, and the limiter would never accept anything.',
          },
        ],
        answer: 'lt',
      },
      {
        id: 'rejected',
        options: [
          {
            id: 'nothing',
            text: '`pass` (record nothing)',
            rationale:
              'Correct. Only accepted requests occupy the window. A rejected request leaves no trace, so the client can send again as soon as the oldest accepted request expires.',
          },
          {
            id: 'record',
            text: '`self.accepted.append(now)`',
            rationale:
              'Recording rejected requests means a client that keeps retrying keeps the window full forever and is never accepted again, which violates the requirement.',
          },
          {
            id: 'reset',
            text: '`self.accepted.clear()`',
            rationale: 'Clearing on rejection forgets the accepted requests, so the next request is accepted immediately and the limit is not enforced.',
          },
        ],
        answer: 'nothing',
      },
    ],
    explanation:
      'A **sliding log** keeps the timestamps of accepted requests, oldest first. Each call:\n\n1. **Expires** timestamps that have left the window. The window is `(now − window, now]`, so anything `<= now - window` goes. Because timestamps are appended in order, expired entries are always at the left, and `popleft` removes each in O(1).\n2. **Decides.** The deque now holds exactly the requests accepted in the current window. Accept if there are fewer than `limit`.\n3. **Records only accepted requests.** If rejected requests were appended, a client retrying in a tight loop would keep the log full and lock itself out permanently.\n\nEvery timestamp is appended once and removed once, so `allow` is amortized O(1), and memory per client is O(limit).\n\nThe sliding log is exact: it never accepts more than `limit` in any window, unlike a **fixed window counter**, which can accept up to twice the limit around a window boundary. Its cost is memory proportional to the limit for every active client. A **sliding window counter** (weighting the previous fixed window\'s count by its overlap) or a **token bucket** needs O(1) memory per client, in exchange for being approximate or for expressing a burst allowance instead of a strict window.',
    productionImplications:
      'In a single process this structure needs a lock or per-client confinement, since `allow` reads and writes the deque. Across many instances the log has to live in shared storage: a Redis sorted set per client with `ZREMRANGEBYSCORE` to expire, `ZCARD` to count and `ZADD` to record, executed atomically in a Lua script or transaction so two instances cannot both accept the last slot. Use one clock (the Redis server\'s, for example) rather than each instance\'s, because skew between instances moves the window. For limits in the thousands per client, the memory of a log per client is significant, which is why token buckets are the more common production choice.',
    misconceptions: [
      {
        claim: 'Rejected requests should count toward the limit to punish abusive clients.',
        correction:
          'That can be a deliberate policy, but then a client that retries automatically never recovers. A plain rate limit counts only what it accepts; penalties belong in a separate mechanism.',
      },
      {
        claim: 'A fixed window counter enforces "at most N per minute".',
        correction:
          'It enforces at most N per calendar minute. A client can send N at the end of one minute and N at the start of the next: 2N within a few seconds.',
      },
    ],
    modelAnswer:
      'The window is half-open, so I expire timestamps that are less than or equal to now minus the window, and I take them from the left with popleft, because the deque is in arrival order. Then I accept if the count is strictly less than the limit, and I append only when I accept; rejected requests leave no trace, otherwise a retrying client keeps itself locked out forever. Each timestamp is added and removed once, so it is amortized constant time and linear memory in the limit per client. In a distributed setup I would do the same with a Redis sorted set in a Lua script, or switch to a token bucket if per-client memory matters.',
    followUps: [
      {
        prompt: 'Compare the sliding log with a token bucket for an API that allows 600 requests per minute per client.',
        difficulty: 'advanced',
        keyPoints: [
          'Sliding log: exact window semantics, up to 600 timestamps per client',
          'Token bucket: two numbers per client (tokens and last refill time), refill at 10 per second, capacity sets the burst',
          'A token bucket with capacity 600 allows a burst of 600 and then a steady 10 per second, which is not identical to "600 in any minute"',
          'Token buckets are cheaper and easier to make atomic in shared storage; most production limiters use them',
        ],
      },
      {
        prompt: 'The limiter runs on 40 API instances behind a load balancer. How do you enforce the limit globally, and what do you do when the shared store is unavailable?',
        difficulty: 'expert',
        keyPoints: [
          'Keep the state in a shared store and make check-and-record atomic (Lua script or a single conditional operation)',
          'Use the store\'s clock or pass a single time source to avoid skew between instances',
          'Alternatively give each instance a share of the limit, accepting imprecision when traffic is uneven across instances',
          'Decide fail-open or fail-closed explicitly: fail-open protects availability, fail-closed protects downstream capacity; often fail-open with a local fallback limit',
        ],
      },
    ],
    prerequisites: ['Queues and deques', 'Half-open intervals'],
    versions: [],
    references: [
      { title: 'Python standard library: collections.deque', url: 'https://docs.python.org/3/library/collections.html#collections.deque', kind: 'official' },
      { title: 'Redis command reference: ZREMRANGEBYSCORE', url: 'https://redis.io/docs/latest/commands/zremrangebyscore/', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'algorithms-patterns-007',
    tags: ['interval-merging', 'sorting', 'sweep'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Merging maintenance windows given in minutes',
    prompt:
      'A scheduling service merges overlapping maintenance windows, given as `(start, end)` minutes after midnight. What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def merge_windows(windows):
              merged = []
              for start, end in sorted(windows):
                  if merged and start <= merged[-1][1]:
                      merged[-1][1] = end
                  else:
                      merged.append([start, end])
              return merged

          print(merge_windows([(60, 600), (90, 120), (300, 360), (720, 900), (900, 960)]))
        `,
        expectedOutput: '[[60, 120], [300, 360], [720, 960]]\n',
      },
    ],
    options: [
      {
        id: 'shrunk',
        text: '`[[60, 120], [300, 360], [720, 960]]`',
        rationale:
          'Correct. `(90, 120)` overlaps `[60, 600]`, and the assignment replaces the end 600 with 120 instead of keeping the larger one. The merged window shrinks, so `(300, 360)` no longer overlaps it.',
      },
      {
        id: 'intended',
        text: '`[[60, 600], [720, 960]]`',
        rationale:
          'This is what the function is meant to return, and would with `merged[-1][1] = max(merged[-1][1], end)`. As written, the end is overwritten, not extended.',
      },
      {
        id: 'touching-separate',
        text: '`[[60, 600], [720, 900], [900, 960]]`',
        rationale:
          'The condition is `start <= merged[-1][1]`, so windows that touch, ending at 900 and starting at 900, are merged. Keeping them separate would need `<`.',
      },
      {
        id: 'both',
        text: '`[[60, 120], [300, 360], [720, 900], [900, 960]]`',
        rationale: 'The first part is right, but touching windows are merged because of `<=`, and here extending to 960 is also the larger end.',
      },
    ],
    answer: 'shrunk',
    explanation:
      '`sorted` orders the tuples by start, then end: `(60, 600), (90, 120), (300, 360), (720, 900), (900, 960)`.\n\n- `(60, 600)`: nothing merged yet, append `[60, 600]`.\n- `(90, 120)`: 90 ≤ 600, so it overlaps, and `merged[-1][1] = 120` **shrinks** the window to `[60, 120]`. A window that is *contained* in the current one is the case the code gets wrong.\n- `(300, 360)`: 300 ≤ 120 is false, so append `[300, 360]`, although minutes 300 to 360 were inside the original first window.\n- `(720, 900)`: append.\n- `(900, 960)`: 900 ≤ 900, merge; the end becomes 960, which happens to be correct.\n\nOutput: **`[[60, 120], [300, 360], [720, 960]]`**. The fix is `merged[-1][1] = max(merged[-1][1], end)`.\n\nThe algorithm itself is right: sort by start (O(n log n)), then a single sweep that either extends the last merged interval or starts a new one. Sorting is what makes the sweep valid: once intervals are in start order, an interval can only overlap the last merged one.\n\nThe second detail, `<=` versus `<`, is a requirements question: whether windows that touch at 900 count as one window. Make it explicit, especially with half-open intervals `[start, end)`, where touching intervals do not overlap but may still be merged for display.',
    productionImplications:
      'Interval merging underlies calendar free/busy views, maintenance and change-freeze windows, coverage calculations for on-call schedules, and coalescing byte ranges or time ranges in storage systems. The containment bug is common because typical test data has partially overlapping intervals rather than nested ones. It loses coverage silently: here a maintenance window from 02:00 to 10:00 becomes 01:00 to 02:00 plus 05:00 to 06:00, and an automated change could run during real maintenance. Property-based tests that compare against a brute-force minute-by-minute coverage check catch it immediately.',
    misconceptions: [
      {
        claim: 'After sorting by start, the next interval\'s end is always at least the current end.',
        correction:
          'Sorting by start says nothing about ends. A later-starting interval can be entirely inside the current one, so the merged end must be the maximum of the two.',
      },
      {
        claim: 'Whether touching intervals merge is a detail of the algorithm.',
        correction: 'It is a requirement. Decide whether intervals are closed or half-open and whether adjacency means continuity, then choose `<` or `<=` accordingly.',
      },
    ],
    modelAnswer:
      'It prints sixty to one-twenty, three hundred to three-sixty, and seven-twenty to nine-sixty. After sorting, the window from ninety to one-twenty overlaps the first one, but the code overwrites the end with one-twenty instead of taking the maximum, so a window contained in another shrinks it, and three hundred to three-sixty then looks separate. The touching windows at nine hundred do merge because the comparison is less-or-equal. The fix is to take the max of the two ends; the sort-and-sweep approach itself is right and costs n log n.',
    followUps: [
      {
        prompt: 'Given the merged busy windows of 30 people, how do you find the first free slot of 45 minutes that suits everyone?',
        difficulty: 'intermediate',
        keyPoints: [
          'Concatenate everyone\'s busy windows, sort by start and merge them into one busy list',
          'Walk the gaps between consecutive merged windows (and the day boundaries) and return the first gap of at least 45 minutes',
          'O(N log N) for N busy windows in total; a k-way merge of already sorted per-person lists gives O(N log k)',
        ],
      },
      {
        prompt: 'A service must answer "is time t inside any maintenance window?" millions of times per day while windows are added and removed. Which structure do you use?',
        difficulty: 'advanced',
        keyPoints: [
          'Keep the merged, disjoint windows in a sorted structure keyed by start (`TreeMap` in Java, a sorted list with `bisect` in Python)',
          'Lookup: find the window with the greatest start at or before t (floor) and check whether t is before its end: O(log n)',
          'Insertion must merge with overlapping neighbours; removal of an original window needs the unmerged windows or reference counts',
          'For overlapping windows that must stay separate, an interval tree answers stabbing queries in O(log n + k)',
        ],
      },
    ],
    prerequisites: ['Sorting', 'Intervals'],
    versions: [],
    references: [
      { title: 'The Algorithm Design Manual (Skiena)', kind: 'book', locator: 'Chapter 4, Sorting: applications of sorting' },
      { title: 'Python Sorting Techniques', url: 'https://docs.python.org/3/howto/sorting.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'algorithms-patterns-008',
    tags: ['dynamic-programming', 'greedy', 'coin-change'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Two ways of paying out an amount in vouchers',
    prompt:
      'A rewards service pays out amounts in vouchers of fixed values and wants to use as few vouchers as possible. A developer compares two implementations. What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def greedy(amount, denominations):
              count = 0
              for d in sorted(denominations, reverse=True):
                  count += amount // d
                  amount %= d
              return count

          def fewest(amount, denominations):
              best = [0] + [None] * amount
              for a in range(1, amount + 1):
                  candidates = [best[a - d] for d in denominations if d <= a and best[a - d] is not None]
                  best[a] = min(candidates) + 1 if candidates else None
              return best[amount]

          denominations = [1, 15, 25]
          for amount in (30, 40, 45):
              print(amount, greedy(amount, denominations), fewest(amount, denominations))
        `,
        expectedOutput: '30 6 2\n40 2 2\n45 7 3\n',
      },
    ],
    options: [
      {
        id: 'greedy-fails',
        text: '`30 6 2`, `40 2 2`, `45 7 3`',
        rationale:
          'Correct. Greedy takes the largest voucher first: 30 = 25 + 5 × 1 and 45 = 25 + 15 + 5 × 1. The table finds 15 + 15 and 15 + 15 + 15. For 40 both find 25 + 15.',
      },
      {
        id: 'greedy-optimal',
        text: '`30 2 2`, `40 2 2`, `45 3 3`',
        rationale:
          'This assumes greedy is optimal, which holds for some denomination systems (such as 1, 5, 10, 25) but not for 1, 15, 25. Greedy cannot undo its choice of 25.',
      },
      {
        id: 'same-as-greedy',
        text: '`30 6 6`, `40 2 2`, `45 7 7`',
        rationale:
          '`fewest` does not choose the largest voucher first. It considers every last voucher for every amount and keeps the minimum, so it finds the two-voucher payout of 30.',
      },
      {
        id: 'type-error',
        text: '`30 6 2`, then the program stops with a `TypeError` from `min`, because `best` contains `None` values.',
        rationale:
          'The list comprehension filters out `None` entries before `min` is called, and since a voucher of 1 exists every amount is reachable anyway. The program runs to completion.',
      },
    ],
    answer: 'greedy-fails',
    explanation:
      '**Greedy** repeatedly takes as many of the largest voucher as fit:\n\n- 30: one 25, remainder 5, five 1s: **6** vouchers.\n- 40: one 25, remainder 15, one 15: **2**.\n- 45: one 25, remainder 20, one 15, remainder 5, five 1s: **7**.\n\n**`fewest`** is dynamic programming over amounts. `best[a]` is the fewest vouchers that make exactly `a`. The last voucher used is some `d`, and what remains, `a − d`, must itself be paid optimally, so `best[a] = 1 + min(best[a − d])` over the denominations. Filling the table from 1 up to the amount guarantees each `best[a − d]` is ready when needed.\n\n- 30: 15 + 15, **2**. 40: 25 + 15, **2**. 45: 15 + 15 + 15, **3**.\n\nOutput: `30 6 2`, `40 2 2`, `45 7 3`.\n\nGreedy fails because taking 25 commits to a remainder (5 or 20) that is expensive to pay, while the optimal solution avoids 25 altogether. The problem has **optimal substructure** (an optimal payout minus its last voucher is optimal for the rest) but not the **greedy-choice property** for this set of denominations. The DP costs O(amount × number of denominations) time and O(amount) memory.',
    productionImplications:
      'Greedy is correct for "canonical" systems such as most real coin sets, which is why the bug survives testing with familiar values and appears when the business introduces a new voucher or bundle size. When the choice structure is configurable (bundles, packaging sizes, fee tiers, batch sizes), either prove the greedy property for every configuration or use DP. Note that the DP is pseudo-polynomial: its cost grows with the numeric amount, so amounts in cents up to millions mean millions of table entries per request; bound the input or reduce it (for example by the greatest common divisor of the denominations) before using it on a hot path.',
    misconceptions: [
      {
        claim: 'Taking the largest denomination first always minimises the number of coins.',
        correction:
          'Only for canonical denomination systems. For 1, 15, 25 and the amount 30, greedy uses 6 coins where 2 suffice.',
      },
      {
        claim: 'A DP over amounts is polynomial in the input.',
        correction:
          'It is polynomial in the numeric value of the amount, which is exponential in the number of digits used to write it. That is called pseudo-polynomial.',
      },
    ],
    modelAnswer:
      'Thirty six two, forty two two, forty-five seven three. Greedy grabs a twenty-five and is then stuck paying the remainder in ones, so thirty takes six vouchers instead of fifteen plus fifteen, and forty-five takes seven instead of three fifteens. The second function is dynamic programming: the best payout for an amount is one plus the best payout of the amount minus some voucher, so it explores every last voucher and keeps the minimum. Greedy is only safe for canonical systems; here the DP is needed, at amount times denominations in time.',
    followUps: [
      {
        prompt: 'Change `fewest` so that it also returns which vouchers to use, without storing a full list per amount.',
        difficulty: 'intermediate',
        keyPoints: [
          'Store the last voucher chosen for each amount alongside `best`',
          'Reconstruct by following `amount -= last[amount]` until zero',
          'Memory stays O(amount); storing lists per amount would be O(amount × vouchers used)',
        ],
      },
      {
        prompt: 'Each voucher value now has a limited stock. Does the same DP work?',
        difficulty: 'advanced',
        keyPoints: [
          'No: the unbounded recurrence assumes unlimited use of every value',
          'It becomes a bounded knapsack: iterate per denomination and per copy (or binary splitting of the stock), processing amounts downward',
          'Cost rises to roughly O(amount × total stock) or O(amount × Σ log stock) with binary splitting',
          'If stock is shared between concurrent payouts, the reservation must also be transactional',
        ],
      },
    ],
    prerequisites: ['Greedy algorithms', 'Dynamic programming'],
    versions: [],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 16 (3rd edition), Greedy Algorithms: Problem 16-1, Coin changing' },
      { title: 'The Algorithm Design Manual (Skiena)', kind: 'book', locator: 'Dynamic Programming chapter: caching versus computation' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'algorithms-patterns-009',
    tags: ['hyperloglog', 'cardinality-estimation', 'aggregation', 'redis', 'probabilistic-structures'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Counting distinct daily users across shards',
    prompt:
      'An analytics service counts distinct active users. Requests are spread round-robin over 50 shards, so one user typically hits many shards in a day. Each shard adds the ids of users it sees to its own daily Redis HyperLogLog key with `PFADD`. The platform has about 100 million daily active users, identified by 64-bit ids.\n\nSelect **all** statements that are true.',
    options: [
      {
        id: 'merge-week',
        text: 'Merging the seven daily HyperLogLogs with `PFMERGE` estimates the weekly distinct users, and users active on several days count once.',
        rationale:
          'True. Merging takes the register-wise maximum, which is exactly the sketch of the union of the underlying sets. The estimate of the union has the same error bound as a single sketch.',
      },
      {
        id: 'sum-shards',
        text: 'The global daily count is the sum of the 50 per-shard `PFCOUNT` results, because each shard sketch covers a disjoint subset of the users.',
        rationale:
          'False. With round-robin routing the same user appears in many shard sketches, so summing counts them many times. Merge the 50 sketches and count the union instead.',
      },
      {
        id: 'memory-error',
        text: 'Each key uses at most about 12 KB, with a standard error of about 0.81%, regardless of how many users are counted.',
        rationale:
          'True. Redis documents this for its HyperLogLog implementation: 16,384 registers of 6 bits, with a sparse encoding for small cardinalities.',
      },
      {
        id: 'membership',
        text: '`PFCOUNT` can test whether a particular user was active on a given day, with a small false-positive rate like a Bloom filter.',
        rationale:
          'False. A HyperLogLog stores only per-register maxima of hash properties; it cannot answer membership. That needs a set or a Bloom filter.',
      },
      {
        id: 'intersection',
        text: 'The number of users active on both Monday and Tuesday can be computed exactly as |Mon| + |Tue| − |Mon ∪ Tue| from the sketches.',
        rationale:
          'False. Each term is an estimate with about 0.8% error relative to its own size, so the difference has an error relative to the union. For a small overlap the relative error can be very large, and the result is never exact.',
      },
      {
        id: 'exact-size',
        text: 'Counting exactly with a set of 64-bit ids would need about 800 MB of raw ids per day.',
        rationale: 'True. 100 million × 8 bytes = 800 MB. Hash-set overhead typically multiplies that several times.',
      },
    ],
    answer: ['merge-week', 'memory-error', 'exact-size'],
    explanation:
      '**What a HyperLogLog stores.** Each id is hashed; a few bits of the hash choose one of m registers (16,384 in Redis), and the register keeps the maximum number of leading zeros seen in the rest of the hash. Long runs of zeros are rare, so their maximum indicates how many distinct values have been seen. Duplicates hash identically and change nothing, which is why the structure counts **distinct** values. The standard error is about 1.04/√m: 1.04/128 ≈ 0.81%.\n\n**Merging.** The sketch of A ∪ B is the register-wise maximum of the sketches of A and B. So shard sketches merge into a global daily sketch, and daily sketches merge into weekly or monthly ones, with no double counting and no loss of accuracy. That makes HyperLogLog an aggregation primitive: compute partial sketches anywhere and combine them later.\n\n**What it cannot do.** Sums of per-shard counts double count overlapping users. Membership is not stored. Intersections can only be derived by inclusion–exclusion from union estimates, and the errors of large terms swamp small results.\n\n**Exact alternative.** 100 million 64-bit ids are 800 MB raw per day, several GB in a typical hash set, and merging a week means a set union over 700 million entries. Exact distinct counts are feasible in a database or with compressed bitmaps over dense id spaces, but not for free.',
    productionImplications:
      'Use HyperLogLog for distinct counts on dashboards, quotas and abuse signals, where 1% error is acceptable and memory or merge cost matters. Keep one sketch per useful time bucket (hour or day) so any range can be answered by merging. Do not use it for billing or anything with contractual exactness, and do not derive small intersections or retention cohorts from it. When the same metric is computed in several systems (Redis, a data warehouse, a streaming job), make sure they use compatible sketches or accept that they will differ slightly.',
    misconceptions: [
      {
        claim: 'Distinct counts from partitions can be added up.',
        correction:
          'Only if the partitioning guarantees that each item appears in exactly one partition, for example routing by user id. Otherwise the union must be computed, which sketches like HyperLogLog support by merging.',
      },
      {
        claim: 'A probabilistic sketch can answer any set question approximately.',
        correction:
          'Each sketch answers specific questions. HyperLogLog estimates cardinality and unions; Bloom filters answer membership; Count-Min sketches estimate frequencies. Intersections are poorly served by HyperLogLog.',
      },
    ],
    modelAnswer:
      'True are the weekly merge, the twelve kilobytes and 0.81 percent, and the 800 megabytes for exact ids. A HyperLogLog keeps per-register maxima of hash properties, and the union of two sets is the register-wise maximum of their sketches, so merging days or shards gives the distinct count of the union with no double counting. Summing shard counts double counts, because round-robin routing puts the same user in many shards. It cannot answer membership, and intersections by inclusion–exclusion inherit the error of the large terms, so they are far from exact. Exact counting is possible, but it is 800 megabytes of raw ids per day before overhead, which is why the sketch is attractive for dashboards but not for billing.',
    followUps: [
      {
        prompt: 'Product wants day-7 retention: of the users who signed up on a given day, how many were active seven days later. Can HyperLogLog provide it?',
        difficulty: 'advanced',
        keyPoints: [
          'Retention is an intersection of two sets, which HyperLogLog estimates poorly, especially when the cohort is small relative to daily actives',
          'Exact approach: store the cohort ids (small) and test them against the activity data, or use compressed bitmaps keyed by user id',
          'Sketches designed for set operations (for example theta sketches) support intersections with better error bounds',
          'Agree on acceptable error before choosing',
        ],
      },
      {
        prompt: 'Why does merging HyperLogLogs not increase the error, while adding exact counts from overlapping partitions is simply wrong?',
        difficulty: 'expert',
        keyPoints: [
          'A HyperLogLog is a deterministic function of the set of distinct hashes, independent of insertion order and partitioning',
          'The merged sketch is identical to the sketch built directly from the union, so it has the same error distribution',
          'Counts are lossy summaries that discard identity, so overlap cannot be recovered from them',
          'This mergeability (a commutative, idempotent combine) is what makes sketches suitable for distributed aggregation',
        ],
        modelAnswer:
          'Because the sketch depends only on which distinct hashes have been seen. Each register is the maximum over the elements that map to it, and the maximum over a union is the maximum of the maxima, so the merged sketch is bit for bit the sketch you would have built from the union directly, and its error is the same. A count has already thrown identity away, so two counts carry no information about how much they overlap. That combine operation being commutative, associative and idempotent is exactly what you want for distributed aggregation, including retries that merge the same partial twice.',
      },
    ],
    prerequisites: ['Hashing', 'Set union and intersection'],
    versions: [{ tech: 'Redis', range: '7 and 8', note: 'HyperLogLog commands and the documented 12 KB / 0.81% figures are unchanged.' }],
    references: [
      { title: 'Redis documentation: HyperLogLog', url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/', kind: 'official' },
      { title: 'Redis command reference: PFMERGE', url: 'https://redis.io/docs/latest/commands/pfmerge/', kind: 'official' },
      { title: 'Flajolet, Fusy, Gandouet, Meunier: HyperLogLog: the analysis of a near-optimal cardinality estimation algorithm', kind: 'paper', locator: 'Proceedings of the 2007 Conference on Analysis of Algorithms (AofA 07)' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'ec4abe101487869e', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Redis HyperLogLog documentation (12 KB, 0.81% standard error, PFMERGE as union, state holds no elements).' },
  },
  {
    id: 'algorithms-patterns-010',
    tags: ['top-k', 'heavy-hitters', 'count-min-sketch', 'stream-aggregation', 'distributed-aggregation'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'The most requested endpoints across a fleet of API nodes',
    prompt:
      'A platform runs 200 API nodes. Operations wants a live view of the 100 most requested URL paths over the last hour, refreshed every 10 seconds, to spot abuse and hot spots. Paths include ids (`/orders/8f3a…`), so there are hundreds of millions of distinct paths per hour; the whole fleet serves about 500,000 requests per second.\n\nDesign the computation: what each node does, how results are combined, which data structures you use and how much memory they need, how the one-hour window is maintained, and how accurate the result is.',
    rubric: [
      { id: 'exact-cost', text: 'Rules out exact global counting: hundreds of millions of distinct keys per hour cannot be counted in one place cheaply, and shipping every request centrally is 500,000 events per second', weight: 2, level: 'must' },
      { id: 'merge-trap', text: 'Explains that merging each node\'s local top 100 is not correct: a path that is 101st everywhere can be first globally', weight: 3, level: 'must' },
      { id: 'sketch', text: 'Uses a frequency sketch such as Count-Min, combined with a heap of candidates, or a counter-based summary such as Space-Saving, and states the error guarantee (overestimates bounded by a fraction of total traffic)', weight: 3, level: 'must' },
      { id: 'normalise', text: 'Normalises paths to route templates (`/orders/{id}`) where the question is about endpoints, which shrinks the key space dramatically, and keeps raw paths only where individual ids matter', weight: 2, level: 'senior' },
      { id: 'mergeable', text: 'Uses mergeable summaries: Count-Min sketches with equal dimensions and the same hash functions on every node add cell by cell; nodes ship sketches plus candidate lists, not raw events', weight: 2, level: 'senior' },
      { id: 'window', text: 'Maintains the hour with time buckets (for example one sketch per minute in a ring of 60), adding buckets for queries and dropping expired ones', weight: 2, level: 'senior' },
      { id: 'sizing', text: 'Sizes the structures: for example a Count-Min sketch of width about 2,700 and depth 5 for ε ≈ 0.1% at 99% confidence is tens of KB per bucket', weight: 1, level: 'staff' },
      { id: 'accuracy-ops', text: 'States what the view can and cannot promise (approximate counts, heavy hitters above a threshold are found) and how to verify a suspicious entry exactly from logs', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Each node sends its local top 100 and the aggregator keeps the top 100 of the union, presented as exact',
      'Keeps an exact hash map of every raw path per node and ships it every 10 seconds',
      'Sorts all paths of the last hour on every refresh',
      'Uses a HyperLogLog to find the most frequent paths',
    ],
    explanation:
      '**Why exact is expensive.** Hundreds of millions of distinct paths per hour, each with a counter, is tens of gigabytes in hash maps, and routing every request to a central counter is 500,000 messages per second. The question asks for the heavy hitters, which a small summary can find.\n\n**Normalise first.** For "which endpoints are hot", map paths to route templates (`/orders/{id}`). The key space collapses to a few thousand and exact counting becomes easy. Keep raw paths only for the question "which individual resources are hot", which is where sketches are needed.\n\n**The local top-K trap.** If each node sends only its top 100, a path that ranks 101st on every node, with a large total, is dropped everywhere and missed globally. Local top-K lists are only safe when keys are partitioned so that each key is counted on exactly one node; otherwise the aggregator would need more than each node\'s top K, and the simple merge is not exact.\n\n**Count-Min sketch plus candidates.** A Count-Min sketch has d rows of w counters; each key increments one counter per row, chosen by a row-specific hash, and its estimate is the minimum over the rows. It never underestimates, and with w = ⌈e/ε⌉ and d = ⌈ln(1/δ)⌉ the overestimate is at most ε × (total count) with probability 1 − δ. For ε = 0.001 and δ = 0.01: w ≈ 2,719, d = 5, about 13,600 counters, roughly 54 KB with 4-byte counters. Each node keeps a sketch plus a small min-heap of candidate keys with their estimates. Sketches with equal dimensions and the same hash functions (the same seeds on every node) **merge by adding** cell by cell, because each counter is a sum of updates; sketches built with different hash functions cannot be added meaningfully. So the aggregator sums 200 sketches, re-estimates the union of the candidate lists against the merged sketch, and keeps the top 100.\n\nAn alternative is **Space-Saving**, which keeps k counters and, when a new key arrives with all counters taken, replaces the smallest counter and inherits its count. It guarantees that any key with frequency above N/k is present, and its summaries can be merged with bounded error.\n\n**The sliding hour.** Keep one sketch (and candidate set) per minute in a ring of 60. Every 10 seconds the query adds the 60 minute-sketches, or maintains a running sum that adds the newest minute and subtracts the expired one (possible because Count-Min is linear). Memory: 60 × 54 KB ≈ 3.2 MB per node.\n\n**Accuracy statement.** Counts are upper bounds within 0.1% of the hour\'s total traffic, and every path above that threshold is detected. For an investigation, confirm the exact count of a flagged path from logs or a targeted counter.',
    productionImplications:
      'Heavy-hitter views are used for abuse detection, hot-key mitigation in caches and databases, and capacity planning. Their failure modes are mostly about interpretation: operators treating approximate counts as exact, alerts tuned on counts that include sketch overestimates, and normalisation rules that miss a new route so its ids flood the key space. Publish the error bound with the view, monitor the number of distinct keys and the total count per bucket, and version the normalisation rules. Shipping sketches every 10 seconds from 200 nodes is about 11 MB per refresh at 54 KB each, which is modest but worth budgeting; compressing or sending only the latest minute bucket reduces it.',
    misconceptions: [
      {
        claim: 'The global top 100 is contained in the union of every node\'s local top 100.',
        correction:
          'Not in general. An item can be moderately frequent everywhere, below each local cut-off, and still have the largest total.',
      },
      {
        claim: 'A Count-Min sketch can underestimate as well as overestimate.',
        correction:
          'Counters are only incremented and shared by colliding keys, so every counter for a key is at least its true count. Taking the minimum over rows gives an estimate that is never too low.',
      },
    ],
    modelAnswer:
      'First I would ask what the view is for. If it is about endpoints, I normalise paths to route templates and the problem becomes small enough to count exactly. For hot individual resources I need approximation, because there are hundreds of millions of distinct paths an hour.\n\nI would not merge local top hundreds: a path that is a hundred-and-first on every node can be first overall. Instead each node keeps a Count-Min sketch, for example five rows of about 2,700 counters, around 54 kilobytes, which overestimates by at most a tenth of a percent of total traffic with ninety-nine percent confidence, plus a small heap of candidate paths. For the sliding hour I keep one sketch per minute in a ring of sixty, about three megabytes per node.\n\nEvery ten seconds the nodes send their sketches and candidates. Count-Min sketches built with the same hash seeds add cell by cell, so the aggregator sums them, re-estimates all candidates against the merged sketch and keeps the top hundred. Space-Saving would be a reasonable alternative with a similar guarantee.\n\nI would publish the view with its error bound, because these counts are upper bounds, and I would let operators confirm a suspicious path exactly from the logs before acting on it.',
    followUps: [
      {
        prompt: 'Why does a node also need a candidate list? Could the aggregator find the top 100 from the merged sketch alone?',
        difficulty: 'advanced',
        keyPoints: [
          'A Count-Min sketch answers "how often did key x occur" but cannot enumerate keys; it stores no keys at all',
          'Candidates must come from somewhere: each node tracks keys whose estimate is high in a bounded heap',
          'The union of candidates is re-scored against the merged sketch, which catches keys that are moderately frequent on many nodes, as long as they were candidates somewhere',
          'Making the local candidate lists larger than 100 (for example 1,000) reduces the chance of missing a globally heavy key',
        ],
        modelAnswer:
          'The sketch has no keys in it, only counters, so it can estimate the frequency of a key I ask about but cannot tell me which keys exist. So each node keeps a bounded heap of the keys with the highest estimates it has seen. The aggregator takes the union of those candidate lists and asks the merged sketch for each one\'s global estimate. That fixes the local top-K problem for keys that are candidates on at least one node, and to make that likely I would keep a longer candidate list locally, say a thousand, than the hundred I display.',
      },
      {
        prompt: 'An attacker deliberately generates many distinct paths to hide one abusive path among them. Does your design still find it?',
        difficulty: 'expert',
        keyPoints: [
          'Heavy hitters above ε × total are still guaranteed to have estimates at least their true count, so a truly heavy path stays visible',
          'Many distinct keys raise collision noise and can push innocent keys up, producing false positives rather than hiding the heavy one',
          'Candidate heaps can churn under high cardinality; a key must be a candidate somewhere to be reported, so size the heaps generously',
          'Per-client or per-route-template counting gives a second view the attacker cannot dilute as easily',
        ],
        modelAnswer:
          'The guarantee works in my favour: Count-Min never underestimates, so a path whose true count is above a tenth of a percent of traffic still shows at least that count. What the attacker achieves is noise: lots of distinct keys collide with innocent ones and can make them look heavier, so I get false positives, which I can verify from logs. The weaker point is the candidate heap, because heavy churn can evict a key before it accumulates, so I would size the heaps generously and keep a second view counted per client and per route template, where spraying distinct ids does not help the attacker at all.',
      },
    ],
    prerequisites: ['Hash maps and heaps', 'Probabilistic data structures', 'Stream aggregation'],
    versions: [],
    references: [
      { title: 'Cormode, Muthukrishnan: An Improved Data Stream Summary: The Count-Min Sketch and its Applications', kind: 'paper', locator: 'Journal of Algorithms 55(1), 2005; Section 3 (data structure, w = ceil(e/epsilon), d = ceil(ln(1/delta))), Theorem 1 in Section 4.1 (point query), Section 5.2 (heavy hitters with a heap)' },
      { title: 'Metwally, Agrawal, El Abbadi: Efficient Computation of Frequent and Top-k Elements in Data Streams', kind: 'paper', locator: 'Proceedings of the International Conference on Database Theory (ICDT), 2005; Lemma 1 and Theorem 1 (Space-Saving)' },
      { title: 'Agarwal, Cormode, Huang, Phillips, Wei, Yi: Mergeable Summaries', url: 'https://www.cs.ox.ac.uk/people/graham.cormode/pubs/html/AgarwalCormodeHuangPhillipsWeiYi13.html', kind: 'paper', locator: 'ACM Transactions on Database Systems 38(4), 2013; abstract and heavy-hitter summaries (Misra-Gries and SpaceSaving)' },
      { title: 'Redis documentation: Count-min sketch', url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/', kind: 'official', locator: 'Sizing (threshold = error x total count); Redis derives width and depth with its own formulas, so its figures differ from the paper-based sizing above' },
    ],
    estimatedSeconds: 900,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'explanation', 'rubric'], limitations: 'Count-Min and Space-Saving statements were read in the papers; sizing, merging and the top-K trap were also run in a Python script outside the item. Judgement on design trade-offs was read for balance, not verified.', fingerprint: 'd47efd094127793d' },
  },
  {
    id: 'algorithms-patterns-011',
    tags: ['hash-function', 'percentage-rollout', 'feature-flags', 'bucketing', 'seeding'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Bucketing users for a percentage rollout',
    prompt:
      'A fictional feature-flag service decides, for each request, whether a user is inside the rollout percentage `p` (0 to 100) of a flag. The service runs as many instances behind a load balancer and is redeployed often. The decision must meet three requirements:\n\n1. **Stable:** a user gets the same answer on every instance, on every request and after a restart, and raising `p` from 10 to 20 only adds users.\n2. **Even:** about `p` percent of users are inside, whatever the user ids look like.\n3. **Uncorrelated:** being among the first 10 percent for one flag says nothing about being among the first 10 percent for another flag.\n\nThe user id is a string. Which design meets all three?',
    options: [
      {
        id: 'flag-keyed',
        text: 'Compute `bucket = Math.floorMod(stableHash(flagKey + ":" + userId), 100)` with a fixed, documented, well-mixing `stableHash` such as MurmurHash3, and treat the user as inside when `bucket < p`.',
        rationale:
          'Correct. The function gives the same value everywhere, the flag key acts as a per-flag seed so each flag orders the users differently, `floorMod` gives a bucket from 0 to 99 even for negative hashes, and a user with `bucket < p` stays inside when `p` grows.',
      },
      {
        id: 'java-hashcode',
        text: 'Compute `bucket = userId.hashCode() % 100` once per user id, with no other input, and treat the user as inside when `bucket < p`.',
        rationale:
          '`String.hashCode` is specified, so it is stable, but `%` gives negative results for negative hash codes, and a negative bucket is below every `p`, so those users are inside every rollout. The bucket is also the same for every flag, which correlates them.',
      },
      {
        id: 'random',
        text: 'For each request, draw a uniformly random number from 0 to 99 from a good random number generator, and treat the user as inside when it is below `p`.',
        rationale:
          'This is even and uncorrelated, but not stable: the same user flips between inside and outside from one request to the next and between instances.',
      },
      {
        id: 'seeded-process',
        text: 'Compute `bucket = hash(flagKey + ":" + userId) % 100` with Python\'s built-in `hash`, in a service that runs many instances.',
        rationale:
          'The built-in string hash is seeded randomly for each process unless a seed is set, so different instances, and the same instance after a restart, disagree about the bucket of a user.',
      },
      {
        id: 'global-salt',
        text: 'Compute `bucket = Math.floorMod(stableHash(globalSalt + userId), 100)` with the same fixed, documented, well-mixing `stableHash` and one service-wide salt, and treat the user as inside when `bucket < p`.',
        rationale:
          'This is stable and even, but every flag uses the same bucket for a user. The users in the first 10 percent of one flag are the same users as in the first 10 percent of every other flag, so they absorb every experiment and all the risk.',
      },
    ],
    answer: 'flag-keyed',
    explanation:
      "Percentage rollout is a **hash used as a deterministic pseudo-random assignment**. Each requirement points at one property:\n\n- **Stable.** The function must be deterministic across processes and restarts, so it has to be specified and not seeded per process. `String.hashCode` is defined by a formula in the Javadoc, so it is stable. Python's built-in `hash` of a `str` is randomly seeded unless `PYTHONHASHSEED` is set, so it is not. `String.hashCode` is stable but a poor choice for the bucketing hash: it is a linear polynomial, so prefixing different flag keys only shifts the same values and the flags stay strongly correlated (measured with Java 21 on sequential six-digit ids and two 10 percent flags: the overlap was 0 users, against about 1,000 expected if the flags were independent). Use a well-mixing hash instead. Comparing a fixed bucket with `p` also makes the rollout monotone: raising `p` only adds users.\n- **Even.** A good hash spreads typical ids over its range. Reduce it to a bucket with `floorMod` (or an unsigned operation), never a plain `%`, which returns negative values for negative inputs in Java.\n- **Uncorrelated.** If every flag buckets by the user id alone, each flag orders users identically. Mixing a per-flag value, the **seed or salt**, into the input gives every flag its own independent-looking ordering.\n\nThe distractors each fail one requirement: the random draw is unstable, the per-process hash is unstable across instances, the global salt is correlated, and `%` on `hashCode` gives negative buckets as well as the correlation.",
    productionImplications:
      'Document the hash function and the key format as part of the contract, because changing either silently reassigns every user: a deploy that switches hash functions flips the experience of millions of users at once. Test the spread with real ids (sequential numbers and similar strings are common and expose weak functions), and keep the flag key out of any rename. For experiments, add the experiment version to the seed when you deliberately want to reshuffle users.',
    misconceptions: [
      {
        claim: 'Any hash of the user id is fine for bucketing.',
        correction:
          'It must be deterministic across processes and restarts, evenly spread, and seeded per flag. A per-process seeded hash or a single shared salt each break a requirement.',
      },
      {
        claim: '`hash % 100` always gives a bucket from 0 to 99.',
        correction:
          'In Java the remainder has the sign of the dividend, so a negative hash gives a negative bucket. Use `Math.floorMod` or clear the sign bit properly.',
      },
    ],
    modelAnswer:
      "I would hash the flag key together with the user id using a fixed, documented hash function, reduce it with floorMod to a bucket from zero to ninety-nine, and include the user when the bucket is below the percentage. That is stable because the function is deterministic everywhere, so raising the percentage only adds users. It is even because the hash spreads ids well, and the flag key works as a per-flag seed, so the same users are not always first in every rollout. I would avoid the random draw, which flips users between requests, avoid any per-process seeded hash like Python's built-in string hash, avoid a global salt, and avoid a plain modulo on a Java hash code, which can go negative.",
    followUps: [
      {
        prompt: 'The product team wants to reshuffle who is in an experiment without renaming the flag. How?',
        difficulty: 'advanced',
        keyPoints: [
          'Add a version or salt value to the hash input and change it deliberately',
          'Accept that every user is reassigned at once, and warn analysts',
          'Keep the old version for flags that must stay stable',
        ],
      },
      {
        prompt: 'How would you check that the assignment is evenly spread and uncorrelated before shipping?',
        difficulty: 'expert',
        keyPoints: [
          'Hash a large sample of real ids and compare the bucket counts with the expected uniform counts',
          'Compare the bucket assignments of pairs of flags and check that membership overlap matches the product of the percentages',
          'Test sequential and structured ids, which expose weak hash functions',
        ],
      },
    ],
    prerequisites: ['Hash functions', 'Modulo and negative numbers'],
    versions: [],
    references: [
      {
        title: 'String.hashCode (Java SE 21 API): the hash code is defined by a formula',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html#hashCode()',
        kind: 'official',
      },
      {
        title: 'Python command line and environment: PYTHONHASHSEED',
        url: 'https://docs.python.org/3/using/cmdline.html#envvar-PYTHONHASHSEED',
        kind: 'official',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '1a3b1dfbd5a83529',
      limitations:
        'Checked against the String.hashCode Javadoc and the Python documentation. The correlation of String.hashCode buckets was measured by the reviewer with a Java program over sequential ids. The quality of MurmurHash3 was not checked against a source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'algorithms-patterns-012',
    tags: ['dynamic-programming', 'coin-change', 'table', 'states-times-transitions', 'bottom-up'],
    difficulty: 'intermediate',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Table cells and checks in a bottom-up coin table',
    prompt:
      'A rewards service pays out an amount of 10,000 points with the fewest vouchers. It fills a table `best[a]`, the fewest vouchers for each amount `a` from 0 to 10,000, bottom-up. The voucher values are 1, 2, 5, 10, 20, 50, 100, 200, 500, 1,000, 2,000 and 5,000. For each amount `a` from 1 to 10,000 it tries every voucher value that is at most `a` and reads `best[a - value]`.\n\nHow many of these (amount, voucher) checks does it make in total?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          coins = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]
          amount = 10000
          INF = 10**9
          best = [0] + [INF] * amount
          checks = 0
          for a in range(1, amount + 1):
              for c in coins:
                  if c <= a:
                      checks += 1
                      best[a] = min(best[a], best[a - c] + 1)
          print(checks, best[amount])
        `,
        expectedOutput: '111124 2\n',
      },
    ],
    unit: 'checks',
    expected: 111124,
    fullWithinPct: 1,
    partialWithinFactor: 1.2,
    explanation:
      'A dynamic-programming table has one cell per **state** (here the amount), and each cell is computed from earlier cells through the **transitions** (here one per voucher value). The total work is the number of states times the transitions per state, at most 10,000 x 12 = 120,000 checks.\n\nThe exact count is a little lower because a voucher larger than the amount is skipped. The 12 values are all at most `a` only for amounts of 5,000 and above, 5,001 of the 10,000 amounts. Smaller amounts have fewer usable values: for example amounts 1 to 1 have one value (1), amounts 2 to 4 have two, and so on. Summing over all amounts gives 111,124, which the program prints (together with the answer, 2 vouchers: 5,000 twice).\n\nThe point is the shape of the cost: the table needs O(amount x number of values) time and O(amount) memory, polynomial in the input. The same problem solved by plain recursion that tries every voucher at each step has no memory of subproblems and takes exponential time, because the same remainders are reached through many orders of vouchers. And since each row of a two-dimensional table (as in knapsack or edit distance) depends only on the previous row, two rows are enough for the answer when only the final value is needed, reducing memory from O(m x n) to O(n).',
    productionImplications:
      'State the state space before writing a DP: how many distinct subproblems exist, how many transitions each has, and how much memory the table needs. A table of 10,000 x 12 checks is trivial, but a state defined over pairs of 100,000-element sequences is 10^10 cells and cannot be stored, so check the size and reduce it (rolling rows, restricting a band of states) or choose another approach. Cap or validate the input sizes accepted from clients for any algorithm whose cost is the product of two inputs.',
    misconceptions: [
      {
        claim: 'Dynamic programming is just a cleverer search that is still exponential in the worst case.',
        correction: 'When the number of distinct subproblems is polynomial, as it is here, memoizing or tabulating them makes the cost the number of states times the work per state.',
      },
      {
        claim: 'The table must be kept in full: the whole table is needed to return the answer.',
        correction: 'The final answer needs only the cells that later cells still depend on. For recurrences that read only the previous row, two rows are enough.',
      },
    ],
    modelAnswer:
      'About 111,000. The states are the 10,000 amounts and each has up to 12 transitions, so at most 120,000 checks, and a bit less because large vouchers are skipped for small amounts; counting exactly gives 111,124. So the table is polynomial, states times transitions, with O(amount) memory, where naive recursion would be exponential because it re-solves the same remainders.',
    followUps: [
      {
        prompt: 'The same problem is posed with a million-point amount and 50 voucher values. What do you check before running the table?',
        difficulty: 'intermediate',
        keyPoints: [
          'States times transitions: 10^6 x 50 = 5 x 10^7 checks, fine in time',
          'Memory: one array of a million integers, about 4 to 8 MB, fine as well',
          'Whether the amount comes from a client, in which case it needs a validated upper bound',
        ],
      },
    ],
    prerequisites: ['Recursion', 'Big O notation', 'Arrays'],
    versions: [{ tech: 'Python', range: '3.x', note: 'Executed on Python 3.11.2.' }],
    references: [
      { title: 'NIST Dictionary of Algorithms and Data Structures: dynamic programming', url: 'https://xlinux.nist.gov/dads/HTML/dynamicprog.html', kind: 'article' },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Dynamic Programming chapter (15 in the 3rd edition, 14 in the 4th)' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'executed'],
      limitations:
        'Checked: program run on Python 3.11 (111,124 checks, 2 vouchers), the 5,001 count and the states times transitions bound. Not verified: rolling-row memory remark and the follow-up arithmetic are reasoning; CLRS and NIST DP pages are only locators here.',
      fingerprint: '56041c5623498378',
    },
  },
  {
    id: 'algorithms-patterns-013',
    tags: ['two-pointers', 'sorted-array', 'pair-sum', 'invariant'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Which pointer moves in a sorted pair-sum scan',
    prompt:
      'A reconciliation tool receives a list of refund amounts **sorted ascending** and a target. It must say, in O(n) time and O(1) extra memory, whether two different entries add up to the target. It keeps `lo = 0` and `hi = n - 1`, and each round computes `s = a[lo] + a[hi]`. If `s` equals the target it stops with a pair found. When `s` is **less than** the target, which update is correct, and why?',
    options: [
      {
        id: 'lo-up',
        text: 'Move `lo` one step right: even with `a[hi]`, the largest value in play, `a[lo]` is too small, so it can be discarded.',
        rationale:
          'Correct. Every remaining partner is at most `a[hi]`, and even that gives a sum below the target, so `a[lo]` can never be part of a solution among the remaining entries. Discarding it keeps the invariant that any solution lies within `lo..hi`.',
      },
      {
        id: 'hi-down',
        text: 'Move `hi` one step left, to try a different partner for `a[lo]`.',
        rationale:
          'A smaller partner gives a smaller sum, which is further from the target. The scan would discard `a[hi]`, which might be needed for a different `lo`, and the search could miss a valid pair.',
      },
      {
        id: 'either',
        text: 'Either pointer may move, because the array is sorted and the search is symmetric; moving the left one is only a convention.',
        rationale:
          'The two moves are not interchangeable. Only the move that discards an entry that cannot belong to any solution is safe, and for a sum that is too small that entry is `a[lo]`.',
      },
      {
        id: 'reset',
        text: 'Move `hi` left and reset `lo` to 0, so every earlier entry is tried against the new partner.',
        rationale:
          'Resetting is not needed, because discarded entries are provably useless, and it makes the scan quadratic. It also defeats the purpose of sorting the data.',
      },
    ],
    answer: 'lo-up',
    explanation:
      '**Two pointers** scan sorted data from both ends (or in step) and use the order to decide, from one comparison, which entry can be discarded. The state is a range `lo..hi` that is guaranteed to contain any solution that exists. The comparison with the target decides which end to remove:\n\n- If `a[lo] + a[hi] < target`, then `a[lo]` plus any other entry in the range is at most `a[lo] + a[hi]`, which is still too small. So `a[lo]` is in no solution within the range: advance `lo`.\n- If the sum is **greater** than the target, then `a[hi]` plus any other entry is at least `a[lo] + a[hi]`, too big, so `a[hi]` is in no solution: retreat `hi`.\n\nEach step discards one entry, so there are at most n - 1 steps, O(n) time, and only two indices are stored, O(1) memory. Compared with a hash set (O(n) time but O(n) memory) it trades the memory away by relying on sorted input; if the input is not sorted, sorting first costs O(n log n). The loop runs while `lo < hi`, which also keeps the two entries different.\n\nI checked the rule against a brute-force search on 3,000 random sorted arrays and targets: they agreed every time.',
    productionImplications:
      'The same reasoning (sorted order lets one comparison discard part of the search space) underlies merging two sorted streams, removing duplicates in place, partitioning, and merging overlapping intervals. When the data is already sorted, as with timestamped logs or index scans, a pointer scan avoids building a hash structure. If sorting would be needed only for this scan, compare O(n log n) plus O(1) memory against a hash set with O(n) time and memory.',
    misconceptions: [
      {
        claim: 'Two pointers works on any array, because it only compares two values at a time.',
        correction: 'The argument for discarding an entry depends on the order. On unsorted data the move can discard an entry that belongs to a solution.',
      },
      {
        claim: 'Two pointers is O(n squared) because it has two indices.',
        correction: 'Each step moves one pointer permanently in one direction, so the total number of steps is at most n.',
      },
    ],
    modelAnswer:
      'I advance the left pointer. The right pointer holds the largest remaining value, so if the sum with the left one is still too small, the left value cannot work with any remaining partner and I can discard it. If the sum were too big I would discard the right one instead. Each step discards one element, so the scan is linear with two indices of memory, and it depends on the array being sorted.',
    followUps: [
      {
        prompt: 'The input is not sorted and you must keep memory small. What do you do, and what does it cost?',
        difficulty: 'intermediate',
        keyPoints: [
          'Sort first, O(n log n) time, then run the pointer scan, with O(1) extra memory if sorting is in place',
          'Or use a hash set for O(n) time and O(n) memory, which is simpler when memory allows',
          'If the original positions are needed, sort indices or copy, which costs extra memory',
        ],
      },
    ],
    prerequisites: ['Arrays', 'Sorting', 'Loop invariants'],
    versions: [],
    references: [
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 2, Getting Started: loop invariants, and the merging of sorted sequences as the two-pointer pattern' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      limitations:
        'Checked: pair-sum pointer rule against brute force on 3,000 random sorted arrays in Python 3.11, and the discard argument by reasoning. Not verified: CLRS locator; the unsorted-input follow-up is judgement.',
      fingerprint: 'ca78f69b59229a69',
    },
  },
  {
    id: 'algorithms-patterns-014',
    tags: ['dynamic-programming', 'memoization', 'recursion', 'overlapping-subproblems'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'single',
    title: 'A memo table that never saves any work',
    prompt:
      'A pricing service counts the ways to reach step `n` by taking 1 or 2 steps at a time. The plain recursion made about 2.7 million calls for `n = 30`, so a developer added a `HashMap` cache. A load test shows the memoized version **still makes 2,692,537 calls** for `n = 30` and returns the same answer, 1,346,269. Why, and what is the fix?',
    exhibits: [
      {
        id: 'memo-code',
        kind: 'code',
        language: 'java',
        code: code`
          static Map<Integer, Long> memo = new HashMap<>();

          static long ways(int k) {
              long result = (k <= 1) ? 1 : ways(k - 1) + ways(k - 2);
              Long cached = memo.get(k);
              if (cached != null) return cached;
              memo.put(k, result);
              return result;
          }
        `,
      },
    ],
    options: [
      {
        id: 'lookup-first',
        text: 'The cache is read after the recursive calls were already made; read it first and return early on a hit.',
        rationale:
          'Correct. The recursive calls sit before the lookup, so every call still recurses and the cache only changes which value is returned. With the lookup first the same input makes 59 calls: 31 computations and 28 hits.',
      },
      {
        id: 'bigger-map',
        text: 'HashMap resizes and loses entries as it grows, so switch to a ConcurrentHashMap or a larger initial capacity.',
        rationale:
          'A HashMap never drops entries when it resizes. The entries are stored correctly, they are just never consulted before the expensive work.',
      },
      {
        id: 'store-first',
        text: 'The result is stored too late; call `memo.put` before the recursive calls so that the recursion can see it.',
        rationale:
          'The value is not known before the recursive calls return, so there is nothing correct to store. The problem is the order of the lookup, not of the store.',
      },
      {
        id: 'bottom-up',
        text: 'Memoization cannot help here because Fibonacci-style recursions have no repeated subproblems; only a bottom-up loop would work.',
        rationale:
          'The subproblems repeat heavily: ways(28) is needed by ways(30) and by ways(29). A bottom-up loop is a valid alternative, but a correct memo gives the same linear cost.',
      },
    ],
    answer: 'lookup-first',
    explanation:
      'Memoization saves work only if a call **returns before doing the work** when its answer is already stored. The pattern is: (1) look up the state; if present, return it; (2) otherwise compute it, recursing as needed; (3) store the result; (4) return it. In the code shown, step 1 happens after step 2, so every call still makes both recursive calls: the call tree is exactly the original one, 2,692,537 calls (run in Java 17 and Python 3.11), and the cache is filled but never saves anything.\n\nWith the lookup first, `ways(30)` makes **59 calls**. Each of the 31 states 0..30 is computed once (31 calls that miss), and each computation after the first for a state hits the cache and returns at once: the other 28 calls. Each state is solved once because the second and later requests for it return from the cache, and its two sub-states were solved during the first computation. So the cost is the number of states times the work per state (two additions), linear in n.',
    productionImplications:
      'The same ordering mistake appears in recursive permission, pricing and dependency resolvers that "have a cache" and are still slow. Check a memo with a call counter or a timer, not by reading the code: a cache that is written but not read first leaves the output unchanged, so only the cost reveals it. Also bound the cache (it can grow with the number of states) and key it by every input that affects the result.',
    misconceptions: [
      {
        claim: 'Adding a cache to a recursive function makes it fast.',
        correction: 'Only if the cache is consulted before the recursive work. A cache that is checked afterwards, or keyed by too few parameters, gives the right answer at the old cost.',
      },
      {
        claim: 'Memoization changes what the recursion computes.',
        correction: 'It computes the same values. It only changes how many times each state is computed: once.',
      },
    ],
    modelAnswer:
      'The lookup happens after the two recursive calls, so each call still makes them and the call tree is the same as before: 2,692,537 calls. I would move the lookup to the top and return on a hit; then compute, store and return. Each of the 31 states is computed once and the later requests hit the cache, 59 calls in total, because the cost is the number of states times the work per state.',
    followUps: [
      {
        prompt: 'The state of a different problem is two numbers, (row, col). What must the memo key contain, and what does the cost become?',
        difficulty: 'intermediate',
        keyPoints: [
          'The key must include every parameter that changes the result: both row and col',
          'The cost is the number of distinct (row, col) states times the work per state',
          'A key with only one of them returns wrong answers for the other',
        ],
      },
    ],
    prerequisites: ['Recursion', 'Hash maps', 'Overlapping subproblems'],
    versions: [],
    references: [
      { title: 'Jeff Erickson, Algorithms, Chapter 3: Dynamic Programming (memoized Fibonacci checks whether F[n] is defined before recursing)', url: 'https://jeffe.cs.illinois.edu/teaching/algorithms/book/03-dynprog.pdf', kind: 'book', locator: 'Chapter 3, Memoization and Dynamic Programming' },
    ],
    hints: ['Count the calls that happen before the lookup is reached.'],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'references', 'executed'],
      limitations:
        'Checked: the exact exhibit run in Java 17.0.15 and an equivalent in Python 3.11: 2,692,537 calls and 1,346,269 for the late lookup, 59 calls (31 misses, 28 hits) with the lookup first; Erickson ch. 3 memoized Fibonacci checks the entry before recursing. Not verified: cache-size advice in productionImplications.',
      fingerprint: '7bba9bd17bab7f73',
    },
  },
])
