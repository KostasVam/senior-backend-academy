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
])
