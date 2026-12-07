import { code, defineQuestions } from '@/content/define'

export default defineQuestions('collections-streams', 'collection-choice', [
  {
    id: 'collections-choice-001',
    tags: ['arraylist', 'linkedlist', 'complexity', 'insertion'],
    difficulty: 'intermediate',
    format: 'complexity',
    interaction: 'single',
    title: 'Building a list by inserting in the middle',
    prompt:
      'A method builds a list of *n* elements with the loop below. A reviewer suggests replacing the `ArrayList` with a `LinkedList` "because inserting into a linked list is O(1)".\n\nWhat is the total time complexity of the loop for each implementation?',
    exhibits: [
      {
        id: 'loop',
        kind: 'code',
        language: 'java',
        code: code`
          List<Integer> list = new ArrayList<>();   // or: new LinkedList<>()
          for (int i = 0; i < n; i++) {
              list.add(list.size() / 2, i);
          }
        `,
      },
    ],
    options: [
      {
        id: 'both-quadratic',
        text: 'Θ(n²) for both.',
        rationale:
          'Correct. `ArrayList` shifts about half of its elements on each insert. `LinkedList` links the node in O(1) but must first walk about half of the list to reach the index. Each insert is Θ(n) either way.',
      },
      {
        id: 'linked-linear',
        text: 'Θ(n²) for `ArrayList`, Θ(n) for `LinkedList`.',
        rationale:
          'This counts only the pointer update. `add(index, e)` on a `LinkedList` has to find the node at `index` first, and the middle is the worst position: the farthest from both ends.',
      },
      {
        id: 'array-amortised',
        text: 'Θ(n) for both, because both have amortised O(1) `add`.',
        rationale: 'Amortised O(1) holds for appending at the end. Insertion at an arbitrary index costs time proportional to the elements shifted or walked.',
      },
      {
        id: 'array-nlogn',
        text: 'Θ(n log n) for `ArrayList` because of capacity doubling, Θ(n) for `LinkedList`.',
        rationale:
          'Growing the backing array adds only O(n) in total over all inserts. The dominant cost is shifting elements on every insert, which sums to Θ(n²).',
      },
      {
        id: 'linked-nlogn',
        text: 'Θ(n²) for `ArrayList`, Θ(n log n) for `LinkedList`.',
        rationale: 'A linked list has no way to jump toward an index; it steps node by node. There is no logarithmic search in it.',
      },
    ],
    answer: 'both-quadratic',
    explanation:
      'Count what one insert at the middle costs when the list has *k* elements:\n\n- **`ArrayList`**: no search, the index is an array offset. The *k*/2 elements after it are moved one slot with a single `System.arraycopy`. Cost Θ(k).\n- **`LinkedList`**: the new node is linked in O(1), but `add(index, e)` must first locate position `index` by following pointers from the nearer end: *k*/2 steps for the middle. Cost Θ(k).\n\nSumming over *k* = 0 … *n* − 1 gives about *n*²/4 element moves or node visits: **Θ(n²) for both**.\n\nThe constants differ enormously, and in the opposite direction from the reviewer\'s expectation. Shifting is a sequential memory move over a compact array of references, which hardware does extremely fast. Walking a linked list is a chain of dependent pointer loads, each a potential cache miss, and every element costs an extra node object. In practice the `ArrayList` version is typically tens of times faster.\n\n`LinkedList` insertion is O(1) only when you **already hold the position**, that is, through a `ListIterator`, or at the two ends.',
    productionImplications:
      'Use `ArrayList` as the default list and `ArrayDeque` for queues and stacks; both are compact and cache-friendly. `LinkedList` rarely wins outside of iterator-based editing in the middle of very long lists. The dangerous combination is index-based access on a `LinkedList`, for example `for (int i = 0; i < list.size(); i++) list.get(i)`, which is quadratic and appears when a method accepts `List` and a caller passes a linked one. If code needs many insertions and removals at arbitrary positions in a large sequence, neither list is right: use a tree-based or chunked structure, or batch the changes and rebuild.',
    misconceptions: [
      {
        claim: 'LinkedList is the better choice whenever there are many insertions or removals.',
        correction: 'Only at the ends, or at a position already held by an iterator. Reaching an index costs O(n), which cancels the cheap link.',
      },
      {
        claim: 'Two algorithms in the same complexity class perform about the same.',
        correction:
          'Big-O hides constant factors and memory behaviour. A sequential array move and a pointer chase are both linear and can differ by more than an order of magnitude.',
      },
    ],
    modelAnswer:
      'Both are quadratic. For the ArrayList each insert in the middle shifts about half the elements, which is linear. For the LinkedList the link itself is constant time, but add with an index first has to walk to that index, and the middle is the farthest point from either end, so that is linear too. Summed over n inserts both are order n squared. In practice the ArrayList is much faster, because the shift is one contiguous memory move while the linked list chases pointers across the heap and allocates a node per element. The O of one claim for a linked list only holds when you already have the position through a ListIterator, or at the ends, and for the ends ArrayDeque is the better choice anyway.',
    followUps: [
      {
        prompt: 'Which operations are amortised O(1) on an ArrayList, and what does "amortised" mean here?',
        difficulty: 'intermediate',
        keyPoints: [
          'Only add at the end is amortised O(1); get and set by index are O(1) in the worst case, not just on average',
          'An occasional append triggers a copy into a larger array (growth by about 50%)',
          'Geometric growth makes the total copying over n appends O(n), so the average per append is constant',
          'A single append can still take O(n), which matters for latency-sensitive paths; presize when the size is known',
        ],
      },
      {
        prompt: 'A work queue is processed with `list.remove(0)` in a loop on an ArrayList of a million elements. What is wrong, and what do you use instead?',
        difficulty: 'intermediate',
        keyPoints: [
          'Each remove(0) shifts all remaining elements: O(n) per call, O(n squared) in total',
          'ArrayDeque gives O(1) at both ends with a circular array',
          'Or iterate by index or with an iterator and clear the list afterwards',
        ],
      },
    ],
    prerequisites: ['Big-O notation', 'Arrays versus linked nodes'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title: 'ArrayList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html',
        kind: 'official',
      },
      {
        title: 'LinkedList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/LinkedList.html',
        kind: 'official',
      },
    ],
    hints: ['Split one insert into "find the position" and "make room or link".'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'collections-choice-002',
    tags: ['comparator', 'integer-overflow', 'sorting', 'ordering-contract'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A descending sort that misplaces large amounts',
    prompt:
      'A reconciliation report must list ledger entries with the largest amount first; amounts are in minor units and refunds are negative. Tests with small amounts pass. In production an entry of 3,000,000,000 is listed **after** an entry of 1,000, and with larger batches the sort occasionally fails with `IllegalArgumentException: Comparison method violates its general contract!`.\n\nSelect the **one line** that causes this.',
    snippet: {
      language: 'java',
      code: code`
        record Entry(String id, long amountMinor) {}

        static List<Entry> largestFirst(List<Entry> entries) {
            List<Entry> sorted = new ArrayList<>(entries);
            Comparator<Entry> byAmountDesc =
                    (a, b) -> (int) (b.amountMinor() - a.amountMinor());
            sorted.sort(byAmountDesc.thenComparing(Entry::id));
            return sorted;
        }
      `,
    },
    answer: [6],
    lineNotes: {
      '1': 'A `long` in minor units is a sound representation for money. The defect is in how two such values are compared.',
      '4': 'Sorting a copy is deliberate: it leaves the caller\'s list untouched and works even if that list is unmodifiable.',
      '7': '`thenComparing` is only consulted when the first comparator returns 0. It is a correct tie-breaker; the wrong results come from the comparator it is chained to.',
    },
    explanation:
      'Line 6 compares by **subtracting** and then narrows the `long` difference to `int`. A comparator only has to return a negative number, zero or a positive number, and the cast throws away the upper 32 bits that decide which it is.\n\nFor `a` = 1,000 and `b` = 3,000,000,000 the difference is 2,999,999,000. That does not fit in an `int` (maximum 2,147,483,647); the cast yields −1,294,968,296. The comparator therefore claims that the small entry comes first in a descending order. Two amounts that differ by exactly 2³² even compare as *equal*.\n\nBecause the sign is wrong only for some pairs, the comparator is no longer **transitive**. A sort relies on transitivity; TimSort detects some violations and throws "Comparison method violates its general contract!", and otherwise returns a wrongly ordered list.\n\nThe same bug exists with `int` values (`a - b` overflows when the operands have opposite signs and large magnitudes). Never compare by subtraction:\n\n```java\nComparator<Entry> byAmountDesc =\n        Comparator.comparingLong(Entry::amountMinor).reversed();\n```\n\nor `Long.compare(b.amountMinor(), a.amountMinor())`.',
    productionImplications:
      'Subtraction comparators pass every test with realistic small numbers and fail on the data that matters most: large balances, timestamps in epoch milliseconds, mixed-sign values. The failure is either a silently wrong order, such as a wrong "top 10" or a wrong record chosen by a `max`, or an exception that depends on the data set and so appears intermittently. The same broken comparator corrupts a `TreeMap` or `PriorityQueue`. Build comparators from `Comparator.comparing…` factories and `thenComparing`, and add boundary values (`Long.MAX_VALUE`, negatives) to comparator tests.',
    misconceptions: [
      {
        claim: 'Returning `a - b` is a harmless shortcut for a numeric comparator.',
        correction: 'It overflows when the true difference does not fit in the result type, which flips the sign. `Integer.compare` and `Long.compare` exist for this reason.',
      },
      {
        claim: 'A wrong comparator just produces a slightly wrong order.',
        correction:
          'A comparator that is not transitive breaks the precondition of the algorithm: the sort may throw, and sorted collections may lose track of elements they contain.',
      },
    ],
    modelAnswer:
      'It is line six. The comparator subtracts two longs and casts the difference to int. As soon as the difference is outside the int range the cast drops the high bits, so the sign can be wrong: one thousand against three billion comes out negative instead of positive, and a difference of exactly two to the thirty-second compares as equal. That makes the comparator inconsistent and non-transitive, which is why the order is wrong and why TimSort sometimes reports a contract violation. I would never compare by subtraction; I would write Comparator.comparingLong on the amount, reversed, and then the id as a tie-breaker.',
    followUps: [
      {
        prompt: 'What exactly must a `Comparator` guarantee, and which collections depend on it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Antisymmetry: sgn(compare(a, b)) == -sgn(compare(b, a))',
          'Transitivity: a > b and b > c implies a > c',
          'Consistency of equality: compare(a, b) == 0 implies the same sign of compare(a, c) and compare(b, c) for all c',
          'Used by sort, TreeMap, TreeSet, PriorityQueue, binarySearch, Stream.sorted, min and max',
        ],
      },
      {
        prompt:
          'What does `Comparator.comparing(Entry::amountMinor).reversed().thenComparing(Entry::id)` sort by, and how does it differ from calling `reversed()` at the end of the chain?',
        difficulty: 'advanced',
        keyPoints: [
          'reversed() reverses the whole comparator built so far',
          'As written: amount descending, then id ascending',
          'With reversed() last: amount descending and id descending',
          'To reverse a single key, pass Comparator.reverseOrder() as the key comparator of that step',
          'Prefer comparingLong or comparingInt to avoid boxing on hot paths',
        ],
      },
    ],
    prerequisites: ['Comparator contract', 'Integer overflow and narrowing conversion'],
    versions: [{ tech: 'Java', range: '8+', note: 'The `record` syntax needs Java 16; the defect is independent of it.' }],
    references: [
      {
        title: 'Comparator.compare (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html#compare(T,T)',
        kind: 'official',
      },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 14: Consider implementing Comparable' },
    ],
    hints: ['Try the comparator by hand with 1,000 and 3,000,000,000.', 'What is the largest value an `int` can hold?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'collections-choice-003',
    tags: ['fail-fast', 'concurrent-modification', 'iterators', 'removal'],
    difficulty: 'advanced',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Six ways to remove elements while looping',
    prompt:
      'Each snippet removes elements from a list while going through it. No other thread is involved. Match each snippet to what happens when it runs.',
    left: [
      {
        id: 'foreach-second',
        text: 'For-each over an `ArrayList` holding `[a, b, c, d]`; the body calls `list.remove(s)` when `s` is `"b"`.',
      },
      {
        id: 'foreach-penultimate',
        text: 'For-each over an `ArrayList` holding `[a, b, c, d]`; the body calls `list.remove(s)` when `s` is `"c"`.',
      },
      {
        id: 'cow',
        text: 'For-each over a `CopyOnWriteArrayList` holding `[a, b, c, d]`; the body calls `list.remove(s)` when `s` is `"b"`.',
      },
      {
        id: 'indexed',
        text: '`for (int i = 0; i < list.size(); i++)` over an `ArrayList` holding `[a, b, b, d]`; the body calls `list.remove(i)` when `list.get(i)` is `"b"`.',
      },
      {
        id: 'immutable',
        text: 'For-each over `List.of("a", "b", "c", "d")`; the body calls `list.remove(s)` when `s` is `"b"`.',
      },
      {
        id: 'remove-if',
        text: '`list.removeIf(s -> s.equals("b"))` on an `ArrayList` holding `[a, b, b, d]`.',
      },
    ],
    right: [
      { id: 'cme', text: 'Throws `ConcurrentModificationException`.' },
      { id: 'skips-last', text: 'Completes without an exception; the last element is never visited.' },
      { id: 'snapshot', text: 'Completes; all four elements are visited, because iteration runs over a snapshot.' },
      { id: 'left-behind', text: 'Completes without an exception; one element that should have been removed is still in the list.' },
      { id: 'uoe', text: 'Throws `UnsupportedOperationException`.' },
      { id: 'clean', text: 'Completes; every matching element is removed.' },
      { id: 'ioobe', text: 'Throws `IndexOutOfBoundsException`.' },
      { id: 'endless', text: 'Never terminates.' },
    ],
    pairs: {
      'foreach-second': 'cme',
      'foreach-penultimate': 'skips-last',
      cow: 'snapshot',
      indexed: 'left-behind',
      immutable: 'uoe',
      'remove-if': 'clean',
    },
    explanation:
      'An `ArrayList` counts structural changes in `modCount`. Its iterator remembers the count at creation and compares it in `next()`; a mismatch throws `ConcurrentModificationException`. The check is **fail-fast, best effort**: it lives in `next()`, not in `hasNext()`.\n\n- **Removing `b`.** The list shrinks to 3. `hasNext()` (cursor 2, size 3) is true, `next()` sees the changed `modCount` and throws.\n- **Removing `c`, the second-to-last.** The cursor is 3 and the size becomes 3, so `hasNext()` returns false and the loop simply ends. `d` is never visited and nothing is thrown. The bug hides until the data changes.\n- **`CopyOnWriteArrayList`.** Every write copies the array; an iterator keeps the array it started with. All four elements are seen and the list ends as `[a, c, d]`.\n- **Indexed loop.** No iterator, so no check. After removing index 1, the second `b` slides into index 1 while `i` moves on to 2, so it is skipped and stays.\n- **`List.of`.** The list is unmodifiable; `remove` throws `UnsupportedOperationException` whatever the loop does.\n- **`removeIf`.** The supported way: one pass, each element tested once, removals applied in bulk. `Iterator.remove()` is the explicit-loop equivalent.',
    productionImplications:
      'Despite its name, `ConcurrentModificationException` is nearly always single-threaded: a loop body, or something it calls such as a listener or callback, changes the collection being iterated. The exception is the good outcome. The silent variants are worse, like the loop that stops one element early or the indexed loop that skips the neighbour of each removed element, because they pass tests whose data happens not to trigger them. Use `removeIf`, `Iterator.remove`, or collect into a new list. If the modification really comes from another thread, the fix is a concurrent collection or a lock; a fail-fast iterator cannot be relied on to detect a data race.',
    misconceptions: [
      {
        claim: 'ConcurrentModificationException means two threads touched the collection.',
        correction: 'It means the collection was structurally changed during an iteration by something other than that iterator, most often by the loop body itself.',
      },
      {
        claim: 'If modifying a list in a for-each loop were wrong, Java would throw.',
        correction:
          'The check is best effort. Removing the second-to-last element ends the loop early without any exception, and index-based loops are not checked at all.',
      },
    ],
    modelAnswer:
      'The ArrayList iterator is fail-fast: it compares a modification count on each call to next. Removing b in a for-each throws on the following next. Removing the second-to-last element is the trap: the size drops to the cursor position, hasNext returns false, and the loop ends quietly without visiting the last element. CopyOnWriteArrayList iterates over a snapshot, so all four elements are visited and nothing is thrown. The indexed loop has no iterator and no check, but after a removal the next element shifts into the current index and is skipped, so one b survives. List.of is unmodifiable and throws UnsupportedOperationException. And removeIf is the correct way: it removes every match. In my own code I use removeIf or build a new list.',
    followUps: [
      {
        prompt: 'A for-each over `map.keySet()` of a HashMap calls `map.put(existingKey, newValue)` in the body. Does it throw?',
        difficulty: 'advanced',
        keyPoints: [
          'No: replacing the value of an existing key is not a structural modification, so modCount does not change',
          'Adding a new key or removing one is structural and makes the next iteration step throw',
          'Entry.setValue during iteration is the explicit way to update values',
        ],
      },
      {
        prompt: 'What do iterators of `ConcurrentHashMap` and `CopyOnWriteArrayList` guarantee, and what do they cost?',
        difficulty: 'advanced',
        keyPoints: [
          'ConcurrentHashMap: weakly consistent; never throws CME; reflects the state at some point at or since creation and may or may not show later changes',
          'CopyOnWriteArrayList: snapshot at iterator creation; never shows later changes; the iterator does not support remove',
          'Copy-on-write makes every write O(n), so it fits read-mostly data such as listener lists',
          'Neither gives a consistent view across several operations',
        ],
      },
    ],
    prerequisites: ['Iterator protocol', 'Enhanced for loop desugaring'],
    versions: [{ tech: 'Java', range: '9+', note: '`List.of` needs Java 9 and `removeIf` Java 8.' }],
    references: [
      {
        title: 'ConcurrentModificationException (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ConcurrentModificationException.html',
        kind: 'official',
      },
      {
        title: 'ArrayList (Java SE 21 API): fail-fast iterators',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html',
        kind: 'official',
      },
    ],
    hints: ['Which iterator method performs the modification check, `hasNext()` or `next()`?', 'After removing index `i` in an indexed loop, which element is at index `i`?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'collections-choice-004',
    tags: ['iteration-order', 'linkedhashmap', 'enummap', 'priorityqueue', 'arraydeque'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Iteration order of six standard collections',
    prompt:
      'A report iterates over a collection and prints the elements in the order the iterator returns them. Match each collection, filled as described, with the order that its iterator guarantees. Two descriptions on the right are not used.',
    left: [
      { id: 'hash', text: 'A `HashMap<String, Long>`, iterated with `keySet()`' },
      { id: 'linked', text: 'A `LinkedHashMap<String, Long>` built with the default constructor, in which some keys are later `put` again with new values' },
      { id: 'tree', text: 'A `TreeMap<String, Long>` built with `new TreeMap<>(Comparator.reverseOrder())`' },
      { id: 'enum', text: 'An `EnumMap<DayOfWeek, Long>` filled in the order FRIDAY, MONDAY, SUNDAY' },
      { id: 'pq', text: 'A `PriorityQueue<Task>` ordered by deadline, iterated with a for-each loop' },
      { id: 'deque', text: 'An `ArrayDeque<Task>` used as a stack with `push`, iterated with a for-each loop' },
    ],
    right: [
      { id: 'unspecified', text: 'No guaranteed order; it can change when the table is resized' },
      { id: 'insertion', text: 'The order in which keys were first inserted; putting an existing key again does not move it' },
      { id: 'descending', text: 'Descending key order' },
      { id: 'ordinal', text: 'The declaration order of the enum constants' },
      { id: 'heap', text: 'No guaranteed order; only `peek` and `poll` follow the priority' },
      { id: 'lifo', text: 'Most recently pushed element first' },
      { id: 'access', text: 'Least recently accessed key first' },
      { id: 'ascending', text: 'Ascending key order' },
    ],
    pairs: {
      hash: 'unspecified',
      linked: 'insertion',
      tree: 'descending',
      enum: 'ordinal',
      pq: 'heap',
      deque: 'lifo',
    },
    explanation:
      'The iteration order is part of each class\'s contract, or explicitly not part of it.\n\n- **`HashMap`** makes no guarantee. In practice the order follows the bucket array, so it changes when the map resizes and differs between keys with different hash codes. It is stable enough to pass tests and unstable enough to break reports later.\n- **`LinkedHashMap`** keeps a doubly linked list through its entries. With the default constructor it is **insertion order**, and the documentation states that re-inserting a key does not affect it. Only the `accessOrder = true` constructor gives access order, the basis of LRU caches.\n- **`TreeMap`** iterates in the order of its comparator; `Comparator.reverseOrder()` gives descending keys.\n- **`EnumMap`** is an array indexed by `ordinal()`, so it iterates in the **declaration order** of the constants (MONDAY before FRIDAY before SUNDAY for `DayOfWeek`), regardless of insertion order.\n- **`PriorityQueue`** is a binary heap in an array. Its iterator walks the array, which is **not** sorted; only the head is guaranteed to be the smallest. To get elements in priority order, `poll` repeatedly or sort a copy.\n- **`ArrayDeque`** iterates from head to tail. `push` adds at the head, so the iterator returns the most recently pushed element first, which is the order of successive `pop` calls.',
    productionImplications:
      'Reports, exports, API responses and test assertions that depend on `HashMap` order are a classic latent bug: they work until the data volume crosses a resize threshold, a JDK upgrade changes the hashing, or a key type changes its `hashCode`. Pick the map type for the order you need: `LinkedHashMap` for "as received", `TreeMap` for sorted, and say so in the type you return. `PriorityQueue.toString()` and for-each loops over it show heap order, which regularly confuses people debugging schedulers. `EnumMap` and `EnumSet` are the most compact and fastest choice for enum keys, and their order is stable by construction.',
    misconceptions: [
      {
        claim: 'Iterating a PriorityQueue returns its elements in priority order.',
        correction: 'The iterator walks the heap array in no particular order. Only `peek` and `poll` respect the priority.',
      },
      {
        claim: 'A LinkedHashMap moves a key to the end when it is put again.',
        correction: 'In the default insertion-order mode a repeated `put` only replaces the value. Moving entries on use requires the access-order constructor.',
      },
    ],
    modelAnswer:
      'HashMap gives no order guarantee and the order can change on resize. LinkedHashMap with the default constructor is insertion order, and putting an existing key again does not move it. The TreeMap with reverseOrder iterates in descending key order. EnumMap follows the declaration order of the enum constants, because it is an array indexed by ordinal. A PriorityQueue iterator walks the heap array, which is not sorted; only peek and poll follow the priority. And an ArrayDeque used as a stack iterates from the head, so the most recently pushed element comes first. When order matters to a consumer, I make it explicit in the type I choose.',
    followUps: [
      {
        prompt: 'A REST endpoint returns `Map<String, Total>` serialised to JSON, and a client relies on the field order. What do you change, and what do you tell the client?',
        difficulty: 'intermediate',
        keyPoints: [
          'Build the map as a LinkedHashMap or TreeMap so that the order is deterministic',
          'JSON objects are unordered by specification, so clients should not rely on member order',
          'If order matters to the client, return an array of entries instead of an object',
          'Add a test that asserts the order so that a later refactoring to HashMap is caught',
        ],
      },
      {
        prompt: 'How would you return the 10 earliest tasks from a PriorityQueue of 100,000 without disturbing the queue?',
        difficulty: 'advanced',
        keyPoints: [
          'Iterating the queue does not give priority order, and polling would remove tasks',
          'Copy into a new PriorityQueue and poll 10 times: O(n) copy plus O(10 log n)',
          'Or stream the queue with sorted(comparator).limit(10), which sorts all n elements: O(n log n)',
          'Or keep a bounded max-heap of size 10 over one pass: O(n log 10)',
        ],
      },
    ],
    prerequisites: ['Map and Queue interfaces', 'Binary heap basics'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title: 'LinkedHashMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/LinkedHashMap.html',
        kind: 'official',
      },
      {
        title: 'PriorityQueue (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html',
        kind: 'official',
      },
      {
        title: 'EnumMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/EnumMap.html',
        kind: 'official',
      },
      {
        title: 'ArrayDeque (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayDeque.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-choice-005',
    tags: ['arrays-aslist', 'unmodifiable-view', 'list-copyof', 'immutable-collections'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'A fixed-size list, a read-only view and a copy of one array',
    prompt: 'What does this program print on OpenJDK 17 or later? The five lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.Arrays;
          import java.util.Collections;
          import java.util.List;

          public class Views {
              public static void main(String[] args) {
                  String[] codes = {"EUR", "USD", "GBP"};
                  List<String> fixedSize = Arrays.asList(codes);
                  List<String> readOnly = Collections.unmodifiableList(fixedSize);
                  List<String> copy = List.copyOf(fixedSize);

                  codes[0] = "CHF";
                  fixedSize.set(1, "JPY");

                  System.out.println(readOnly);
                  System.out.println(copy);
                  System.out.println(codes[1]);
                  try {
                      fixedSize.add("SEK");
                      System.out.println("added");
                  } catch (UnsupportedOperationException e) {
                      System.out.println("add rejected");
                  }
                  try {
                      System.out.println(copy.contains(null));
                  } catch (NullPointerException e) {
                      System.out.println("NPE");
                  }
              }
          }
        `,
        expectedOutput: '[CHF, JPY, GBP]\n[EUR, USD, GBP]\nJPY\nadd rejected\nNPE\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`[CHF, JPY, GBP]`, `[EUR, USD, GBP]`, `JPY`, `add rejected`, `NPE`',
        rationale:
          'Correct. `Arrays.asList` is a fixed-size view that writes through to the array in both directions, `unmodifiableList` is a read-only view of that view, and `List.copyOf` took an independent copy before the changes. The immutable list rejects `contains(null)`.',
      },
      {
        id: 'b',
        text: '`[EUR, USD, GBP]`, `[EUR, USD, GBP]`, `USD`, `add rejected`, `NPE`',
        rationale:
          'This assumes that `Arrays.asList` and `unmodifiableList` copy their input. Both are views: a change to the array or through the list is visible in each of them.',
      },
      {
        id: 'c',
        text: '`[CHF, JPY, GBP]`, `[CHF, JPY, GBP]`, `JPY`, `add rejected`, `false`',
        rationale:
          '`List.copyOf` returns an unmodifiable **copy**, not a view, so later changes do not reach it. Its `contains(null)` throws instead of returning `false`.',
      },
      {
        id: 'd',
        text: '`[CHF, JPY, GBP]`, `[EUR, USD, GBP]`, `JPY`, `added`, `false`',
        rationale:
          'The list from `Arrays.asList` is backed by the array, whose length cannot change, so `add` and `remove` throw `UnsupportedOperationException`. It is not a `java.util.ArrayList`.',
      },
      {
        id: 'e',
        text: '`[EUR, JPY, GBP]`, `[EUR, USD, GBP]`, `JPY`, `add rejected`, `NPE`',
        rationale:
          'This assumes that the list copied the array when it was created, so the later write to `codes[0]` is lost. The array **is** the list\'s storage, so the write shows through.',
      },
    ],
    answer: 'a',
    explanation:
      'Four kinds of "list over the same data" behave differently:\n\n- **`Arrays.asList(array)`** returns a fixed-size list **backed by the array**. `set` writes into the array and array writes are visible in the list; `add` and `remove` throw `UnsupportedOperationException` because an array cannot change length.\n- **`Collections.unmodifiableList(list)`** returns a read-only **view**. It blocks writes through itself, but changes made through the underlying list (or here the underlying array) are visible in it.\n- **`List.copyOf(collection)`** (Java 10) and **`List.of(...)`** (Java 9) return an **unmodifiable copy**. Later changes to the source do not affect it.\n- The `List.of`/`List.copyOf` lists **reject nulls**: they cannot contain them, and in OpenJDK `contains(null)` and `indexOf(null)` throw `NullPointerException`. The `Collection.contains` contract allows this for collections that do not permit nulls.\n\nSo: `readOnly` shows both changes (`CHF` from the array write, `JPY` from the list write), `copy` shows neither, `codes[1]` is `JPY` because the list wrote into the array, `add` is rejected, and `contains(null)` throws.',
    productionImplications:
      'Returning `Collections.unmodifiableList(internalList)` from a getter protects against callers writing, not against callers seeing your later changes, and it is not safe for callers on other threads if you keep mutating the list. Return `List.copyOf` when you want a snapshot. `Arrays.asList` passed into code that expects a growable list fails at the first `add`, often far from where the list was created. The null hostility of `List.of` and `Set.of` surprises code migrated from `Arrays.asList`: a defensive `if (allowed.contains(value))` with a null `value` now throws.',
    misconceptions: [
      {
        claim: '`Collections.unmodifiableList` makes an immutable copy.',
        correction: 'It is a read-only view. Changes made through the underlying list are visible through it.',
      },
      {
        claim: '`Arrays.asList` returns a `java.util.ArrayList`.',
        correction: 'It returns a private fixed-size list class backed by the array. Wrap it in `new ArrayList<>(...)` for a growable, independent list.',
      },
    ],
    modelAnswer:
      'The read-only view prints CHF, JPY, GBP; the copy prints EUR, USD, GBP; codes one is JPY; the add is rejected; and contains null throws a NullPointerException. Arrays.asList is a fixed-size list backed by the array, so writes go through in both directions but add is unsupported. unmodifiableList is just a read-only view, so it sees both changes. List.copyOf is an independent unmodifiable copy taken before the changes, and those immutable lists reject null even in contains. When I hand out internal state I use List.copyOf, because a view still exposes my later changes.',
    followUps: [
      {
        prompt: 'A class stores a `List` passed to its constructor and exposes it through a getter. How do you make the class immutable in fact?',
        difficulty: 'intermediate',
        keyPoints: [
          'Copy on the way in: List.copyOf(argument), so the caller cannot change it afterwards',
          'Return the stored unmodifiable list directly; no copy is needed on the way out',
          'List.copyOf also rejects nulls, which validates the input',
          'The elements themselves must be immutable too, or the class is only shallowly immutable',
        ],
      },
      {
        prompt: 'What is the difference between `stream.toList()` and `collect(Collectors.toList())`?',
        difficulty: 'advanced',
        keyPoints: [
          'Stream.toList (Java 16) returns an unmodifiable list',
          'Unlike List.of and List.copyOf, Stream.toList allows null elements',
          'Collectors.toList makes no guarantee about type or mutability; in practice it returns an ArrayList',
          'Code that adds to the result of collect(toList()) breaks when switched to toList()',
        ],
      },
    ],
    prerequisites: ['List interface', 'Views versus copies'],
    versions: [{ tech: 'Java', range: '10+', note: '`List.of` needs Java 9 and `List.copyOf` Java 10.' }],
    references: [
      {
        title: 'Arrays.asList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html#asList(T...)',
        kind: 'official',
      },
      {
        title: 'List (Java SE 21 API): unmodifiable lists',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#unmodifiable',
        kind: 'official',
      },
      {
        title: 'Collections.unmodifiableList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html#unmodifiableList(java.util.List)',
        kind: 'official',
      },
    ],
    hints: ['Which of the three lists is a view, and which a copy?', 'Can the length of an array change?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-choice-006',
    tags: ['priorityqueue', 'heap-invariant', 'mutable-elements', 'scheduling'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Expedited jobs that are dispatched late',
    prompt:
      'A dispatcher hands out jobs earliest due time first. Operators can expedite a pending job by moving its due time earlier. After an expedite, the expedited job is often dispatched **after** jobs whose due time is later than its new one. `pending()` is documented to return the pending jobs in no particular order.\n\nSelect the **one line** that causes the misordering.',
    snippet: {
      language: 'java',
      code: code`
        final class Job {
            final String id;
            private Instant dueAt;

            Job(String id, Instant dueAt) { this.id = id; this.dueAt = dueAt; }
            Instant dueAt() { return dueAt; }
            void setDueAt(Instant dueAt) { this.dueAt = dueAt; }
        }

        final class Dispatcher {
            private final PriorityQueue<Job> queue =
                    new PriorityQueue<>(Comparator.comparing(Job::dueAt));

            synchronized void submit(Job job) {
                queue.add(job);
            }

            synchronized void expedite(Job job, Instant newDueAt) {
                job.setDueAt(newDueAt);
            }

            synchronized Job next() {
                return queue.poll();
            }

            synchronized List<Job> pending() {
                return new ArrayList<>(queue);
            }
        }
      `,
    },
    answer: [19],
    lineNotes: {
      '7': 'A mutable field is not wrong in itself. The heap breaks when the field is changed while the job is inside the queue, which happens on line 19.',
      '12': 'The comparator is correct: earliest `dueAt` first. It is evaluated whenever the heap compares elements, so it sees whatever value the field has at that moment.',
      '23': '`poll` removes the root of the heap, which is the smallest element only as long as the heap invariant holds.',
      '27': 'Copying the queue gives the heap\'s array order, which is not sorted. The prompt states that this method promises no order, so this line is correct.',
    },
    explanation:
      '`PriorityQueue` is a binary heap. Its invariant, "every parent is less than or equal to its children", is established when an element is **inserted** (`siftUp`) and restored when the root is **removed** (`siftDown`). The queue compares elements only during those operations; it has no way of knowing that a field used by the comparator changed later.\n\nLine 19 lowers `dueAt` of a job that is somewhere inside the heap. The job is now smaller than its parent, but nothing moves it up. It stays at its position until enough elements above it have been polled, so jobs due later are handed out first.\n\nThe fix is to take the job out, change it and put it back, all under the same lock:\n\n```java\nsynchronized void expedite(Job job, Instant newDueAt) {\n    if (queue.remove(job)) {\n        job.setDueAt(newDueAt);\n        queue.add(job);\n    }\n}\n```\n\n`remove(Object)` is a linear search, O(n), followed by an O(log n) repair. Better still, make `Job` immutable and replace it with a new instance, so the defect cannot recur. The same rule applies to every sorted structure: elements of a `TreeSet` or keys of a `TreeMap` and `HashMap` must not change in a way that affects ordering or hashing while they are inside.',
    productionImplications:
      'This defect produces no exception, only wrong priorities, and only for the jobs that were changed, so it is reported as "the scheduler is sometimes slow for urgent work". If priorities change frequently, the O(n) remove becomes a bottleneck for large queues; options are a `TreeSet` keyed by (due time, id), which removes in O(log n), or lazy deletion: insert a new entry with the new priority and skip stale entries when they are polled, tracking the current version per job. `PriorityQueue` is not thread-safe; the `synchronized` methods here are required, or use `PriorityBlockingQueue`, which has the same restriction on mutating elements.',
    misconceptions: [
      {
        claim: 'A PriorityQueue re-sorts itself whenever it is read.',
        correction: 'It compares elements only on insertion and removal. Changing an element in place leaves the heap in an invalid state.',
      },
      {
        claim: 'Making the setter synchronized would fix the ordering.',
        correction: 'Locking prevents data races but does not repair the heap. The element has to be removed and re-inserted.',
      },
    ],
    modelAnswer:
      'It is line nineteen, the setDueAt call inside expedite. A PriorityQueue is a binary heap that only restores its ordering when you add or poll. Changing the due time of a job that is already in the heap makes it smaller than its parent, but nothing sifts it up, so it waits behind jobs that are due later. I would remove the job, change it and re-add it under the same lock, or better make the job immutable and replace it. If expedites are frequent I would switch to a TreeSet ordered by due time and id, or use lazy deletion with versions, because remove on a PriorityQueue is linear.',
    followUps: [
      {
        prompt: 'Why does a `TreeSet<Job>` ordered only by `dueAt` lose jobs, and how do you fix the comparator?',
        difficulty: 'advanced',
        keyPoints: [
          'A TreeSet treats elements that compare as 0 as duplicates',
          'Two jobs with the same due time would be stored once; the second add returns false',
          'Add a unique tie-breaker: comparing(Job::dueAt).thenComparing(Job::id)',
          'A PriorityQueue keeps duplicates, so the problem only appears after switching structures',
        ],
      },
      {
        prompt: 'Describe the lazy-deletion approach for a heap with frequent priority changes and its costs.',
        difficulty: 'expert',
        keyPoints: [
          'On a change, insert a new immutable entry (job id, new due time, version) and record the current version per job in a map',
          'When polling, discard entries whose version is not current',
          'Each change is O(log n) instead of O(n)',
          'Stale entries consume memory; rebuild the heap when stale entries exceed a fraction of the size',
        ],
      },
    ],
    prerequisites: ['Binary heap invariant', 'Comparator basics'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title: 'PriorityQueue (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html',
        kind: 'official',
      },
      { title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)', kind: 'book', locator: 'Chapter 6, Heapsort: priority queues and heap property' },
    ],
    hints: ['When does a binary heap compare its elements?', 'What happens to the heap property when a key inside the heap gets smaller?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-choice-007',
    tags: ['comparator', 'nullslast', 'thencomparing', 'sorting'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'A three-key sort order for a payment review screen',
    prompt:
      'Complete the code so that `payments` (a mutable `ArrayList<Payment>`) ends up in the order described by the comments. Some payments have no merchant (`merchant()` returns `null`).',
    template: {
      language: 'java',
      code: code`
        record Payment(String id, String merchant, long amountMinor, Instant createdAt) {}

        // 1. Merchant name in natural (alphabetical) order; payments without a merchant last.
        // 2. Within one merchant, the largest amount first.
        // 3. Remaining ties: the oldest payment first.
        Comparator<Payment> reviewOrder =
                Comparator.comparing(Payment::merchant, {{merchant}})
                          .{{amount}}
                          .thenComparing(Payment::createdAt);

        // 4. Sort the list in place.
        {{sort}}
      `,
    },
    blanks: [
      {
        id: 'merchant',
        options: [
          {
            id: 'nulls-last',
            text: '`Comparator.nullsLast(Comparator.naturalOrder())`',
            rationale: 'Correct. `nullsLast` wraps a comparator so that `null` sorts after every non-null value and delegates non-null pairs to natural order.',
          },
          {
            id: 'natural',
            text: '`Comparator.naturalOrder()`',
            rationale: 'Natural order calls `compareTo` on the keys, so the first comparison involving a `null` merchant throws `NullPointerException`.',
          },
          {
            id: 'nulls-first',
            text: '`Comparator.nullsFirst(Comparator.naturalOrder())`',
            rationale: 'This handles `null` safely but puts payments without a merchant at the top instead of the end.',
          },
          {
            id: 'nulls-last-reverse',
            text: '`Comparator.nullsLast(Comparator.reverseOrder())`',
            rationale: 'Nulls are last, but the merchants are sorted in reverse alphabetical order.',
          },
        ],
        answer: 'nulls-last',
      },
      {
        id: 'amount',
        options: [
          {
            id: 'key-reversed',
            text: '`thenComparing(Payment::amountMinor, Comparator.reverseOrder())`',
            rationale: 'Correct. The key comparator reverses only this key: amounts descending, while the merchant order before it and the date order after it are untouched.',
          },
          {
            id: 'chain-reversed',
            text: '`thenComparingLong(Payment::amountMinor).reversed()`',
            rationale:
              '`reversed()` reverses the whole comparator built so far. Amounts come out descending, but merchants are now in reverse alphabetical order with the `null` group first.',
          },
          {
            id: 'ascending',
            text: '`thenComparingLong(Payment::amountMinor)`',
            rationale: 'This sorts amounts ascending, smallest first, within each merchant.',
          },
          {
            id: 'subtraction',
            text: '`thenComparing((a, b) -> (int) (b.amountMinor() - a.amountMinor()))`',
            rationale:
              'Descending for small amounts, but the cast of a `long` difference to `int` drops the high bits and flips the sign for large differences, which breaks the comparator contract.',
          },
        ],
        answer: 'key-reversed',
      },
      {
        id: 'sort',
        options: [
          {
            id: 'list-sort',
            text: '`payments.sort(reviewOrder);`',
            rationale: 'Correct. `List.sort` sorts the list in place. For `ArrayList` it sorts the backing array directly; the algorithm is a stable merge sort (TimSort).',
          },
          {
            id: 'stream-sorted',
            text: '`payments.stream().sorted(reviewOrder);`',
            rationale: 'It compiles, but a stream never changes its source, and without a terminal operation the pipeline does not even run. The list stays as it was.',
          },
          {
            id: 'sort-null',
            text: '`payments.sort(null);`',
            rationale: 'A `null` comparator means natural ordering. `Payment` does not implement `Comparable`, so the sort throws `ClassCastException` at run time.',
          },
        ],
        answer: 'list-sort',
      },
    ],
    explanation:
      'The `Comparator` factory methods compose left to right: the first key decides, and each `thenComparing` is consulted only for ties.\n\n- **Nulls in a key.** `Comparator.comparing(keyExtractor, keyComparator)` passes the extracted keys to `keyComparator`. Wrapping natural order in `nullsLast` (or `nullsFirst`) handles `null` keys explicitly; plain natural order throws.\n- **Reversing one key.** Pass `Comparator.reverseOrder()` as the key comparator of that step. `reversed()` applies to everything chained before it, which silently reverses the earlier keys as well.\n- **Primitive keys.** `thenComparingLong` avoids boxing but has no key-comparator overload, so a descending primitive key is written as `thenComparing(Payment::amountMinor, Comparator.reverseOrder())` (boxing) or as an explicit `(a, b) -> Long.compare(b.amountMinor(), a.amountMinor())`.\n- **Sorting.** `List.sort` sorts in place and is guaranteed **stable**, so elements that compare as equal keep their relative order.',
    productionImplications:
      'Comparator chains are where ordering bugs hide in reports and review screens: a misplaced `reversed()` passes a test with a single merchant, and a missing `nullsLast` passes until the first payment without a merchant arrives in production and the whole screen fails with a `NullPointerException`. Test comparators with nulls, ties on every key and boundary values. If the same order is needed in SQL, remember that databases have their own null ordering (PostgreSQL sorts nulls last in ascending order by default, and offers `NULLS FIRST`/`NULLS LAST`) and collation rules, so an in-memory sort and an `ORDER BY` can disagree on the same data.',
    misconceptions: [
      {
        claim: '`.reversed()` at the end of a `thenComparing` call reverses only that key.',
        correction: 'It reverses the entire comparator built so far. To reverse one key, give that key its own reversed key comparator.',
      },
      {
        claim: '`stream().sorted(...)` sorts the underlying list.',
        correction: 'Streams never modify their source. `sorted` affects only the elements flowing to the terminal operation, and nothing runs without one.',
      },
    ],
    modelAnswer:
      'For the merchant I pass nullsLast of natural order as the key comparator, because plain natural order throws on a null merchant and nullsFirst puts them at the top. For the amount I use thenComparing with the amount and reverseOrder as its key comparator, so only that key is descending; calling reversed on the chain would also flip the merchant order and move the nulls to the front. Then thenComparing on createdAt for the oldest first. And I sort with payments.sort, which is in place and stable; stream sorted would not change the list at all.',
    followUps: [
      {
        prompt: 'Merchant names must sort the way a human expects: "apple", "Banana", "Émile" in that order. What changes?',
        difficulty: 'intermediate',
        keyPoints: [
          'String natural order compares UTF-16 code units, so uppercase sorts before lowercase and accented letters after z',
          'String.CASE_INSENSITIVE_ORDER fixes case but not accents',
          'java.text.Collator for a Locale handles both, wrapped in nullsLast',
          'The database ORDER BY must use a matching collation if both sides have to agree',
        ],
      },
      {
        prompt: 'Why does it matter that `List.sort` is stable, and how can you exploit it?',
        difficulty: 'advanced',
        keyPoints: [
          'Stable means equal elements keep their relative input order',
          'Multi-key order can be obtained by sorting by the least significant key first and the most significant last',
          'A user-driven "sort by column" UI preserves the previous order as a secondary order for free',
          'Arrays.sort on primitives is not stable, which does not matter for primitives but matters if code relies on index positions',
        ],
      },
    ],
    prerequisites: ['Comparator contract', 'Method references'],
    versions: [{ tech: 'Java', range: '16+', note: 'The comparator factories exist since Java 8; the `record` needs Java 16.' }],
    references: [
      {
        title: 'Comparator (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html',
        kind: 'official',
      },
      {
        title: 'List.sort (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#sort(java.util.Comparator)',
        kind: 'official',
      },
    ],
    hints: ['Which part of the chain does `reversed()` apply to?', 'Does a stream ever change the collection it came from?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-choice-008',
    tags: ['set', 'treeset', 'linkedhashset', 'hashset', 'uniqueness', 'comparator'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'What makes two elements the same in three kinds of set',
    prompt: 'A user directory keeps names in different kinds of set. What does this program print? The four lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.HashSet;
          import java.util.LinkedHashSet;
          import java.util.List;
          import java.util.Set;
          import java.util.TreeSet;

          public class Main {
              public static void main(String[] args) {
                  Set<String> ci = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
                  ci.add("Ada");
                  ci.add("bob");
                  ci.add("ada");
                  ci.add("BOB");
                  System.out.println(ci);

                  Set<String> linked = new LinkedHashSet<>(List.of("z", "x", "y"));
                  linked.add("x");
                  linked.add("w");
                  System.out.println(linked);

                  Set<String> common = new TreeSet<>(linked);
                  common.retainAll(Set.of("y", "w", "q"));
                  System.out.println(common);

                  System.out.println(ci.contains("ADA") + " " + new HashSet<>(ci).contains("ADA"));
              }
          }
        `,
        expectedOutput: '[Ada, bob]\n[z, x, y, w]\n[w, y]\ntrue false\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: '`[Ada, bob]`, `[z, x, y, w]`, `[w, y]`, `true false`',
        rationale:
          'Correct. The case-insensitive `TreeSet` treats "ada" as the same element as "Ada" and keeps the first one added. The `LinkedHashSet` keeps insertion order and ignores the repeated "x". `retainAll` keeps the elements found in both sets, in the order of the sorted copy. Copying into a `HashSet` loses the comparator, so "ADA" no longer matches.',
      },
      {
        id: 'replaces',
        text: '`[ada, BOB]`, `[z, x, y, w]`, `[w, y]`, `true false`',
        rationale:
          'This assumes that adding an equal element replaces the stored one. `add` leaves the existing element in place and returns `false`, so the first spellings "Ada" and "bob" remain.',
      },
      {
        id: 'sorted-linked',
        text: '`[Ada, bob]`, `[w, x, y, z]`, `[w, y]`, `true false`',
        rationale:
          'A `LinkedHashSet` iterates in insertion order, not sorted order. The sorted order in the third line comes from the `TreeSet` copy.',
      },
      {
        id: 'copy-keeps',
        text: '`[Ada, bob]`, `[z, x, y, w]`, `[w, y]`, `true true`',
        rationale:
          'The `HashSet` created by the copy constructor uses `equals` and `hashCode`, not the comparator of the source. "ADA" is not equal to "Ada" as a string, so `contains` returns `false`.',
      },
    ],
    answer: 'correct',
    explanation:
      'A **set** holds each element at most once, and the implementation decides what "the same element" means:\n\n- `HashSet` and `LinkedHashSet` use `equals` and `hashCode`. Expected cost of `add`, `contains` and `remove` is constant. `HashSet` makes no promise about iteration order; `LinkedHashSet` iterates in insertion order, and re-adding an element does not move it.\n- `TreeSet` uses its ordering, `compareTo` or the comparator, not `equals`. Two elements for which the comparator returns 0 are the same element, so with `CASE_INSENSITIVE_ORDER`, "Ada" and "ada" collide. Operations cost O(log n), and iteration is in sorted order.\n\nTrace. The `TreeSet` receives "Ada", "bob", then "ada" and "BOB" are duplicates by the comparator and are ignored (the original elements stay): `[Ada, bob]`. The `LinkedHashSet` holds z, x, y; adding "x" does nothing, adding "w" appends: `[z, x, y, w]`. The sorted copy `[w, x, y, z]` keeps the elements that also occur in `{y, w, q}`: `[w, y]`. The comparator-based set finds "ADA", but a `HashSet` copy of it compares with `equals` and does not.\n\nSet operations map to bulk methods: union is `addAll`, intersection is `retainAll`, difference is `removeAll`.',
    productionImplications:
      'Pick the set by what must be unique and what order is needed: `HashSet` for fast membership and de-duplication, `LinkedHashSet` when output must be stable (reports, API responses), `TreeSet` for sorted output, range views or a custom notion of equality. A comparator that disagrees with `equals` makes the set inconsistent with the `Set` contract, so mixing it with hash-based collections produces results like the last line. Elements must not change in a way that affects `hashCode` or ordering while they are in the set.',
    misconceptions: [
      {
        claim: 'Every `Set` decides duplicates with `equals`.',
        correction: 'A `TreeSet` decides with its comparator or `compareTo`. If that disagrees with `equals`, the set behaves differently from a `HashSet` holding the same elements.',
      },
      {
        claim: 'Adding an element that is already present replaces the stored element.',
        correction: '`add` leaves the existing element in place and returns `false`; the new object is discarded.',
      },
    ],
    modelAnswer:
      'The TreeSet decides sameness with its comparator, so Ada and ada are one element and the first stays: Ada, bob. The LinkedHashSet keeps insertion order and ignores the second x: z, x, y, w. Copying into a TreeSet sorts it and retainAll keeps w and y. For the last line the tree set finds ADA by comparator, but the HashSet copy uses equals and hashCode, so it is false.',
    followUps: [
      {
        prompt: 'Which set would you choose to de-duplicate a stream of 10 million event ids and keep their first-seen order?',
        difficulty: 'intermediate',
        keyPoints: [
          'A `LinkedHashSet` keeps first-seen order with constant-time membership, at the cost of extra memory for the links',
          'If order is not needed, a `HashSet` is lighter; the whole set must fit in memory',
          'If it does not fit, partition by hash, use a Bloom filter for approximate answers, or de-duplicate in the database',
        ],
      },
    ],
    prerequisites: ['Hash tables', 'Binary search trees', 'Comparators'],
    versions: [],
    references: [
      { title: 'TreeSet (Java SE 17 API)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/TreeSet.html', kind: 'official' },
      { title: 'HashSet (Java SE 17 API)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/HashSet.html', kind: 'official' },
      { title: 'LinkedHashSet (Java SE 17 API)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/LinkedHashSet.html', kind: 'official' },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'executed'],
      limitations:
        'Checked: program output run on JDK 17.0.15; TreeSet Javadoc 17 (comparator decides equality, consistency with equals). Not verified: HashSet and LinkedHashSet Javadoc pages not fetched by the reviewer; retainAll as intersection is standard Collection behaviour.',
      fingerprint: '7906e796bad885d2',
    },
  },
])
