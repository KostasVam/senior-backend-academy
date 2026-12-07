import { defineLessons } from '../define'

/**
 * Data-structure lessons of Part 4.1 (batch 6): linear structures and sets, balanced trees,
 * B-trees and tries, and graphs. Every practice step reuses an existing, mapped item.
 */
export default defineLessons([
  {
    id: 'dsa-linear-structures-and-sets',
    title: 'Linked lists, stacks, queues, deques and sets',
    objectives: [
      { concept: 'linear-structures', objective: 'ls-linked-list' },
      { concept: 'linear-structures', objective: 'ls-lifo-fifo' },
      { concept: 'linear-structures', objective: 'ls-implementations' },
      { concept: 'set-data-structure', objective: 'sd-semantics' },
      { concept: 'set-data-structure', objective: 'sd-choose' },
    ],
    level: 2,
    prerequisites: ['array', 'hash-table'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['array', 'hash-table'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: membership tests at scale',
        items: [{ kind: 'question', id: 'algorithms-complexity-001' }],
      },
      {
        id: 'linear-explained',
        type: 'explanation',
        title: 'Linked lists, stacks, queues and deques',
        depths: {
          refresher: [
            '- A **linked list** is nodes joined by `next` references (and `prev` in a doubly linked list). Insert or remove at a node you already hold is **O(1)**; reaching position *i* is **O(n)**.',
            '- A **stack** is last in, first out; a **queue** is first in, first out; a **deque** adds and removes at both ends.',
            '- On Java `Deque`: `push` is `addFirst`, `pop` is `removeFirst`, `offer` is `addLast`, `poll` is `pollFirst`, `peek` reads the head.',
            '- Use an array-backed deque (`ArrayDeque`, Python `collections.deque`) for both. Removing from the front of an array list is O(n).',
          ].join('\n'),
          foundational: [
            'A **linked list** stores each element in a **node** that holds a value and a reference to the next node. A doubly linked list also keeps a reference to the previous node. There is no block of contiguous memory, so there is no index arithmetic: to reach the element at position *i* you follow *i* references, which is **O(n)**. In exchange, once you hold a node, inserting after it or unlinking it changes a constant number of references: **O(1)**.',
            '',
            'That trade-off is smaller in practice than the textbook table suggests. A node is a separate object with its own header and references, nodes are scattered in memory, and the position of an insertion usually has to be found first by walking. This is why `ArrayList` beats `LinkedList` for almost every workload, and why a linked list is mostly found *inside* other structures: the recency list of an LRU cache, the buckets of a hash table, the free lists of an allocator.',
            '',
            'A **stack** and a **queue** are not memory layouts but **disciplines** over a sequence:',
            '',
            '- a stack removes the element added most recently (**last in, first out**), with operations `push`, `pop` and `peek`. Undo, expression parsing, depth-first search and the call stack itself work this way.',
            '- a queue removes the element added earliest (**first in, first out**), with `enqueue` at the tail and `dequeue` at the head. Work scheduling and breadth-first search work this way.',
            '- a **deque** lets you add and remove at both ends, so it can play either role.',
            '',
            'A deque is usually built on a growing array used as a **circular buffer**: a head index and a tail index wrap around the end of the array, so adding or removing at either end touches one slot and is amortized O(1). Java `ArrayDeque` is documented to use amortized constant time for most operations, and Python documents `collections.deque` as O(1) at both ends.',
            '',
            'Java names the ends of a `Deque` **first** and **last**. The stack methods work at the first end: `push(x)` is `addFirst(x)` and `pop()` is `removeFirst()`. The queue methods add at the last end and remove at the first: `offer(x)` is `addLast(x)` and `poll()` is `pollFirst()`. `peek()` reads the first element.',
            '',
            '**Common misconceptions.** (1) "Linked lists make insertion O(1), so they are faster": only at a known node, and the walk to find it is O(n). (2) "`push` appends at the end like `List.add`": on a `Deque` it adds at the front. (3) "A stack needs its own class": it is a discipline, and mixing stack and queue methods on one deque is a common cause of a breadth-first search that silently becomes depth-first. (4) "Removing from the front of a list is cheap": on an array list it shifts every other element, O(n), so draining a Python list with `pop(0)` is quadratic.',
          ].join('\n'),
          production: [
            '- **Stacks and queues in Java:** use `ArrayDeque`. Its documentation says it is likely to be faster than `Stack` as a stack and faster than `LinkedList` as a queue. It rejects `null`.',
            '- **Stacks and queues in Python:** `collections.deque` has O(1) `append`, `appendleft`, `pop` and `popleft`; `list.pop(0)` is O(n).',
            '- **Name the role:** a variable called `stack` or `queue` that is only touched through its role methods prevents the accidental depth-first/breadth-first swap.',
            '- **Hand-written lists:** the bugs are a link overwritten before it was saved (lost tail), a stale `prev`, and accidental cycles. Test lengths 0, 1 and 2.',
            '- **Bounded queues:** a queue between producers and consumers needs a capacity and a policy (block, drop or reject) or it grows without limit.',
          ].join('\n'),
        },
        simplifications: [
          'The circular buffer is the usual way to build an array-backed deque; the internal layout of the library classes is not specified here, only their documented costs.',
          'Concurrent queues (BlockingQueue, ConcurrentLinkedQueue) are not covered here.',
        ],
      },
      {
        id: 'reverse-trace',
        type: 'worked-example',
        title: 'Worked example: reversing a singly linked list without losing it',
        problem:
          'A singly linked list holds the nodes 1, 2, 3 (head is 1). Reverse it in place, so that the head is 3, using O(1) extra memory. Trace the three references that the loop uses.',
        assumptions: [
          'Each node has `value` and `next`; the last node has `next = None`.',
          'The loop keeps `prev` (the reversed part), `node` (the next node to process) and a saved `nxt`.',
        ],
        steps: [
          {
            text: 'Start with `prev = None` and `node = head` (node 1). The reversed part is empty and everything is still to do.',
            why: 'The invariant is: `prev` is the head of the reversed prefix, and `node` is the head of the part not yet processed. At the start the reversed prefix is empty.',
            state: 'prev: None · node: 1 → 2 → 3',
          },
          {
            text: 'Save the old link first: `nxt = node.next` (node 2). Then rewire: `node.next = prev` (node 1 now points to None), `prev = node`, `node = nxt`.',
            why: 'The only reference to node 2 is `node.next`. Overwriting it before saving it would lose nodes 2 and 3 for ever.',
            state: 'prev: 1 → None · node: 2 → 3',
            learnerCompletes: true,
          },
          {
            text: 'Repeat for node 2: `nxt` is node 3, node 2 now points to node 1, `prev` becomes node 2, `node` becomes node 3.',
            why: 'Each iteration moves one node from the unprocessed part to the front of the reversed part, which keeps the invariant true.',
            state: 'prev: 2 → 1 → None · node: 3',
          },
          {
            text: 'Repeat for node 3, after which `node` is `None`. Return `prev`.',
            why: 'When `node` is `None` the unprocessed part is empty, so the invariant says that `prev` is the whole list, reversed.',
            state: 'prev: 3 → 2 → 1 → None · node: None',
          },
        ],
        result:
          'The head is now node 3 and the list reads 3, 2, 1. The loop did n steps and used three references, so it is O(n) time and O(1) extra memory.',
        incorrectApproach: {
          approach:
            'Writing `node.next = prev`, then `prev = node`, then `node = node.next` without saving the next node first.',
          whyItFails:
            'After the first assignment `node.next` is `prev`, so the last line moves `node` backwards to `None` and the loop ends after one iteration. Nodes 2 and 3 are unreachable, and the old head points to nothing.',
        },
        next: { kind: 'question', id: 'algorithms-structures-017' },
      },
      {
        id: 'deque-end-table',
        type: 'diagram',
        title: 'Which end does each method work on?',
        purpose:
          'Notice that every stack method works at the first end of the deque and every queue method adds at the last end and removes at the first. Reading the table row by row predicts the output of any sequence of calls.',
        exhibit: {
          id: 'deque-methods',
          kind: 'table',
          title: 'Java Deque methods by role',
          columns: ['Role', 'Method', 'Same as', 'End'],
          rows: [
            ['Stack', 'push(x)', 'addFirst(x)', 'first'],
            ['Stack', 'pop()', 'removeFirst()', 'first'],
            ['Stack and queue', 'peek()', 'peekFirst()', 'first'],
            ['Queue', 'offer(x)', 'offerLast(x)', 'last'],
            ['Queue', 'poll()', 'pollFirst()', 'first'],
            ['Deque only', 'pollLast()', 'removeLast without exception', 'last'],
          ],
          caption: 'toString of an ArrayDeque prints from the first end to the last end.',
        },
        alt: 'A table of six Java Deque methods. push and pop are the stack operations and work at the first end of the deque. peek reads the first end. offer is the queue add and works at the last end, poll is the queue remove and works at the first end. pollLast removes from the last end and is only available because the structure is a deque.',
      },
      {
        id: 'sets-explained',
        type: 'explanation',
        title: 'Sets: what counts as the same element',
        depths: {
          refresher: [
            '- A set holds each element **at most once**. `add` of an element already present changes nothing and returns `false`; the stored element is kept.',
            '- `HashSet` and `LinkedHashSet` decide sameness with `equals` and `hashCode`: expected O(1). `LinkedHashSet` iterates in **insertion order**; `HashSet` order is unspecified.',
            '- `TreeSet` decides sameness with its **comparator** (or `compareTo`), not `equals`: O(log n), sorted iteration.',
            '- Replace `list.contains` inside a loop with a set: O(n times m) becomes O(n + m).',
          ].join('\n'),
          foundational: [
            'A **set** is a collection without duplicates. In code, the question is always: *duplicate according to what?* The implementation decides.',
            '',
            '- `HashSet` is backed by a hash table (a `HashMap`). Two elements are the same if `equals` says so, and they must then have equal `hashCode`s. Membership tests, adds and removes cost expected O(1), assuming the hash disperses the elements. Iteration order is not specified and can change over time.',
            '- `LinkedHashSet` is a `HashSet` that also threads a linked list through its elements, so iteration follows **insertion order**, and re-adding an existing element does not move it. Use it where output must be stable.',
            '- `TreeSet` is backed by a balanced search tree. It never calls `equals`: it uses its comparator, or the natural `compareTo`, so two elements that compare as 0 are one element. That makes `Ada` and `ada` the same with `String.CASE_INSENSITIVE_ORDER`. Operations cost O(log n), iteration is sorted, and range views such as `headSet` and `subSet` exist.',
            '',
            'Set algebra maps to bulk methods: union is `addAll`, intersection is `retainAll`, and difference is `removeAll`.',
            '',
            'The most useful application is the one from the check at the start of this lesson: finding the payments that have no ledger entry by calling `contains` on a list for every payment costs O(n times m). Building a `HashSet` of the ledger ids once and probing it costs O(n + m) and extra memory for the set. Where the data does not fit in memory, sort and scan, partition by key, or use a probabilistic filter.',
            '',
            '**Common misconceptions.** (1) "Every set uses `equals`": a `TreeSet` uses its ordering, and if that disagrees with `equals` it breaks the `Set` contract and behaves differently from a `HashSet` holding the same elements. (2) "Adding an equal element replaces the old one": it keeps the old one. (3) "`HashSet` iteration is insertion order because the small example looked that way": it is unspecified.',
          ].join('\n'),
          production: [
            '- **Pick by the order you need:** `HashSet` for speed, `LinkedHashSet` for stable output, `TreeSet` for sorted output, ranges and custom equality.',
            '- **Mutable elements:** changing a field used by `equals`, `hashCode` or the comparator while the element is in a set loses it.',
            '- **Copying between kinds:** `new HashSet<>(treeSet)` drops the comparator, so the copy uses `equals`.',
            '- **Memory:** a set of 10 million ids costs far more than the ids themselves (an entry object per element in `HashSet`).',
          ].join('\n'),
        },
      },
      {
        id: 'guided-linked-cost',
        type: 'guided',
        title: 'Guided practice: what insertion into a linked list really costs',
        item: { kind: 'question', id: 'collections-choice-001' },
        support:
          'Separate the two costs of an insertion by index: finding the position and changing the structure. Work out each for the ArrayList and for the LinkedList before you add them over n insertions. Hints are available.',
      },
      {
        id: 'recall-deque',
        type: 'recall',
        title: 'Recall: the two ends of a deque',
        item: { kind: 'question', id: 'algorithms-structures-016' },
      },
      {
        id: 'apply-sets',
        type: 'application',
        title: 'Application: what a set keeps',
        item: { kind: 'question', id: 'collections-choice-008' },
      },
      {
        id: 'apply-links',
        type: 'application',
        title: 'Application: rewiring links',
        item: { kind: 'question', id: 'algorithms-structures-017' },
      },
      {
        id: 'transfer-window',
        type: 'transfer',
        title: 'Transfer: a deque inside a rate limiter',
        item: { kind: 'question', id: 'algorithms-patterns-006' },
        shift:
          'The deque now holds timestamps in arrival order, and the expiring end (the oldest request) is removed while the newest end is appended, so it is used as a queue inside a sliding window.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A linked list gives O(1) insertion at a node you hold and O(n) access by position; arrays usually win in practice.',
          'Stack is last in, first out; queue is first in, first out; a deque does both. On `Deque`, `push` and `pop` work at the first end, `offer` at the last.',
          'Never remove from the front of an array list in a loop: use an array-backed deque.',
          'When rewiring links, save the next reference before overwriting it.',
          'A set decides sameness by `equals` and `hashCode` (hash sets) or by its comparator (`TreeSet`), keeps the first element added, and `LinkedHashSet` is the one with insertion order.',
        ],
      },
    ],
    completion: { attempt: ['recall-deque', 'apply-sets', 'apply-links', 'transfer-window'] },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: list reversal trace, deque and set outputs run (Python 3.11, JDK 17.0.15); ArrayDeque, TreeSet and Python deque claims against their docs. Not verified: production bullets (node overhead, memory of a 10 million element set, bounded queues) and hand-written list bug advice are judgement; practice items keep their own review.',
      fingerprint: '70cbc9826319407d',
    },
  },
  {
    id: 'dsa-balanced-trees-and-tries',
    title: 'Balanced trees, B-trees and tries',
    objectives: [
      { concept: 'balanced-search-trees', objective: 'bt-balance' },
      { concept: 'balanced-search-trees', objective: 'bt-btree' },
      { concept: 'trie', objective: 'tr-structure' },
      { concept: 'trie', objective: 'tr-choose' },
    ],
    level: 2,
    prerequisites: ['binary-search-tree', 'hash-table'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['binary-search-tree', 'hash-table'],
      },
      {
        id: 'balance-explained',
        type: 'explanation',
        title: 'Keeping a search tree shallow: rotations and B-trees',
        depths: {
          refresher: [
            '- A binary search tree is fast only if its **height is about log n**. Sorted inserts into a plain tree build a chain of height n.',
            '- **AVL** and **red-black** trees repair the shape after each insert or delete with **rotations**: constant-time relinking that keeps the in-order key order. Insert, delete and lookup are **O(log n) in the worst case**. Java `TreeMap` is a red-black tree.',
            '- A **B-tree** puts many keys in each node (a disk page). A full node **splits**, its middle key moves **up**, and only a root split adds a level, so all leaves stay at one depth.',
            '- With fan-out of a few hundred, a billion keys need about four levels, which is why databases index with B-trees.',
          ].join('\n'),
          foundational: [
            'A binary search tree keeps one invariant: smaller keys on the left of a node, larger on the right. A lookup follows one root-to-node path, so its cost is the **height**. The invariant says nothing about the shape: if keys arrive in increasing order, each goes to the right of the previous one and the tree is a linked list of height n.',
            '',
            'A **self-balancing** tree keeps the height close to log2 n by repairing the shape on every insert and delete.',
            '',
            '- An **AVL tree** requires that, for every node, the heights of its two subtrees differ by at most one.',
            '- A **red-black tree** colours nodes and keeps colouring rules that guarantee that no leaf is more than twice as far from the root as any other. It allows more slack than AVL (height up to 2 log2 (n+1)); Java `TreeMap` and `TreeSet` use it.',
            '',
            'The repair tool is the **rotation**. If inserting a key makes a node too heavy on the right, a *left rotation* lifts the right child above its parent: the child becomes the subtree root, the old root becomes its left child, and the child former left subtree is handed to the old root as its right subtree. Only a constant number of references change, and the in-order sequence of the keys is the same before and after, so the tree is still a valid search tree. An insert walks down one path, then fixes at most a few nodes on the way back up, so insert, delete and lookup stay **O(log n) in the worst case**. The price is extra bookkeeping per node (a height or a colour) and more intricate code, which is why you use the library implementation.',
            '',
            'A **B-tree** solves a different problem: data on disk. A disk or an index is read in **pages**, and what matters is the number of pages touched, not the number of comparisons. A B-tree node is one page holding many sorted keys, with a child pointer between each pair; every node except the root has between about m/2 and m children, where m is the order. A lookup reads one page per level and searches inside it.',
            '',
            '**Insert.** Descend to the leaf and add the key. If the leaf overflows, **split** it into two half-full pages and move the middle key up into the parent. If the parent overflows it splits too. If the root splits, a new root is created and the height grows by one. So the tree grows at the **top**, and all leaves stay at the same depth.',
            '',
            '**Height.** With at least 200 children per page, each level has at least 200 times the pages of the one above, so about log base 200 of n levels at most: a billion keys need at most four levels, against about 30 for a balanced binary tree. Real indexes keep the top levels in memory, so a lookup reads one or two pages from disk.',
            '',
            '**Common misconceptions.** (1) "Balanced means perfectly balanced": AVL and red-black trees only keep the height within a constant factor of log2 n. (2) "Rotations re-sort keys": they change links only. (3) "A B-tree is a binary tree with bigger nodes that grows downward": it grows upward through splits. (4) "A bigger table means a much deeper index": the base of the logarithm is the fan-out.',
          ].join('\n'),
          mechanism: [
            'For 1,023 keys inserted in increasing order, a plain tree has height 1,023. The same inserts into an AVL tree give a tree of height 10 (checked by running an AVL implementation), which is exactly log2 of 1,024.',
            '',
            'A single left rotation at node x with right child y: `x.right = y.left; y.left = x;` and the parent of x now points to y. In-order order is preserved because everything in y.left is greater than x and smaller than y, which is the position it takes, as the right subtree of x.',
          ].join('\n'),
          production: [
            '- **Use the library:** `TreeMap`, `TreeSet`, `ConcurrentSkipListMap` (concurrent). The `TreeMap` Javadoc guarantees log(n) for `get`, `put` and `remove`.',
            '- **Index design:** key width sets fan-out. Wide keys mean fewer keys per page and a taller index.',
            '- **Write cost:** every index adds splits and page writes to inserts.',
            '- **Random versus sequential keys:** random keys (UUIDs) split pages throughout the index; increasing keys split mostly the rightmost page.',
          ].join('\n'),
        },
        simplifications: [
          'Delete, the double rotations of AVL and the recolouring rules of red-black trees are left out.',
          'B+ trees (values only in leaves, linked leaves) are not described.',
        ],
      },
      {
        id: 'trie-explained',
        type: 'explanation',
        title: 'Tries: a tree of prefixes',
        depths: {
          refresher: [
            '- A **trie** stores strings as paths of characters from the root. Strings with a common prefix **share nodes**; a flag on a node marks the end of a stored word.',
            '- Lookup, insert and delete cost **O(L)** for a key of length L, **independent of the number of keys**.',
            '- It answers **prefix queries** (all keys starting with p form one subtree) and **longest-prefix match** (walk down, remember the last end-of-word node).',
            '- It costs memory: each node carries a child table. For unrelated strings a hash set is smaller.',
          ].join('\n'),
          foundational: [
            'A **trie** (also called a prefix tree) has one node for every common prefix. The root stands for the empty string, each edge is labelled with a character (or a path segment, in a router), and the path from the root to a node spells a prefix. A flag on a node says that the prefix is itself a stored word. The flag is needed: `car` is a word and also a prefix of `card`, so the node for `car` must say which.',
            '',
            'Words that share a prefix share the nodes of that prefix. Storing `car`, `card`, `care`, `cart`, `cat` and `dog` takes 10 nodes besides the root, though the words have 21 letters in total.',
            '',
            'Cost. To look up a word of length L you follow at most L edges, so lookup, insert and delete are **O(L)**, whatever the number of stored words. Compare a balanced tree of strings, where a lookup does O(log n) comparisons that each cost up to L. Because the keys under a prefix form one subtree, **prefix queries** (autocomplete: all words starting with `pa`) are a walk to the prefix node plus an enumeration of its subtree, and visiting children in order gives sorted output.',
            '',
            '**Longest-prefix match** is the routing use. For a request path, walk down while a child matches, remember the last node flagged as a registered prefix, and return it when the walk ends. A hash set can answer the same question only by testing the whole path, then each shorter prefix. A sorted array cannot with a single floor lookup: for prefixes `/a` and `/ab` and the path `/ac`, the greatest key not above the path is `/ab`, which is not a prefix of it.',
            '',
            'The cost of a trie is memory. Every node needs a table of children (an array of 26 or more pointers, or a hash map), and pointer chasing is slow. A trie is smaller than a hash set only when many keys share long prefixes. Compressed forms (radix trees) merge chains of nodes with one child.',
            '',
            '**Common misconceptions.** (1) "A trie needs one node per letter of each word": shared prefixes share nodes. (2) "Every path in the trie is a stored word": only nodes with the end flag are. (3) "A trie is always the most compact store for strings": it depends on the overlap and the node layout.',
          ].join('\n'),
          production: [
            '- **Where tries appear:** autocomplete, URL and IP routing tables, spell checkers, command parsers.',
            '- **Prefer a simpler structure** when the key set is small: a hash set of shortened candidates or a sorted array with a prefix range is often enough and smaller.',
            '- **Concurrent updates:** build a new trie off to the side and swap one reference, so readers never see a half-built structure.',
          ].join('\n'),
        },
        simplifications: ['Radix trees and Patricia tries are named but not described.'],
      },
      {
        id: 'trie-nodes-diagram',
        type: 'diagram',
        title: 'Where the nodes of a small trie come from',
        purpose:
          'Notice how few nodes each new word adds once its prefix exists: `card`, `care` and `cart` add one node each under `car`. Also notice that `car` needs an end-of-word flag even though it has children.',
        exhibit: {
          id: 'trie-word-list',
          kind: 'table',
          title: 'Nodes added to a trie by each word, in insertion order',
          columns: ['Word', 'Nodes reused', 'New nodes', 'Total nodes (excluding root)'],
          rows: [
            ['car', '(none)', 'c, a, r', 3],
            ['card', 'c, a, r', 'd', 4],
            ['care', 'c, a, r', 'e', 5],
            ['cart', 'c, a, r', 't', 6],
            ['cat', 'c, a', 't (under a)', 7],
            ['dog', '(none)', 'd, o, g', 10],
          ],
          caption: 'The end-of-word flag is set on r (for car), d, e, t (under r), t (under a) and g.',
        },
        alt: 'A table with one row per word showing how many trie nodes it adds. car adds three nodes, c, a and r, for a total of three. card, care and cart each reuse c, a, r and add one node, giving totals of four, five and six. cat reuses c and a and adds a new t under a, for a total of seven. dog shares nothing and adds d, o and g, for a total of ten nodes besides the root.',
      },
      {
        id: 'longest-prefix-example',
        type: 'worked-example',
        title: 'Worked example: longest registered prefix with a trie',
        problem:
          'The words `car`, `card` and `cat` are registered in a trie. Find the longest registered prefix of the request strings `cards`, `cab` and `cart` by walking the trie.',
        assumptions: [
          'The trie stores each word as a path of characters, with an end-of-word flag on the last node of every registered word.',
          'The walk stops at the first character that has no matching child, and the answer is the last flagged node passed (or the empty string).',
        ],
        steps: [
          {
            text: 'For `cards`: walk c, a, r (flag: car is registered, best = `car`), then d (flag: card is registered, best = `card`), then s: no child named s under d, so stop.',
            why: 'Each flagged node passed is a registered prefix; the deepest one reached before the walk stops is the longest.',
            state: 'best = card',
          },
          {
            text: 'For `cab`: walk c, a, then b: no child named b under a, so stop. No flagged node was passed (the nodes for c and a are not words).',
            why: 'A prefix of the request that is a path in the trie but not a stored word does not count: it needs the flag.',
            state: 'best = (empty)',
            learnerCompletes: true,
          },
          {
            text: 'For `cart`: walk c, a, r (flag, best = `car`), then t: no child named t under r, so stop.',
            why: 'The trie contains `card` and `cat`, but not `cart`, so the walk falls back to the last registered prefix on its path.',
            state: 'best = car',
          },
        ],
        result:
          'The longest registered prefixes are `card`, the empty string and `car`. Each walk made at most as many steps as the request has characters, however many words are stored.',
        incorrectApproach: {
          approach:
            'Keeping the words in a sorted array and returning the greatest word that is less than or equal to the request (a floor lookup).',
          whyItFails:
            'The nearest smaller word need not be a prefix. With the registered prefixes `/a` and `/ab` and the request `/ac`, the floor is `/ab`, which is not a prefix of `/ac`, while the longest registered prefix is `/a`.',
        },
        next: { kind: 'question', id: 'algorithms-structures-021' },
      },
      {
        id: 'guided-trie-count',
        type: 'guided',
        title: 'Guided practice: counting trie nodes',
        item: { kind: 'question', id: 'algorithms-structures-021' },
        support:
          'Use the table of the diagram: for each word, list the characters that already exist as a path from the root, and count only the new ones. Remember that the root is not counted. Hints are not needed for the arithmetic, but check that you did not count the shared prefix twice.',
      },
      {
        id: 'recall-balance',
        type: 'recall',
        title: 'Recall: what a balanced tree does on insert',
        item: { kind: 'question', id: 'algorithms-structures-019' },
      },
      {
        id: 'apply-btree',
        type: 'application',
        title: 'Application: a full page in a B-tree',
        item: { kind: 'question', id: 'algorithms-structures-020' },
      },
      {
        id: 'transfer-routing',
        type: 'transfer',
        title: 'Transfer: longest prefix in a gateway route table',
        item: { kind: 'question', id: 'algorithms-structures-022' },
        shift:
          'The keys are URL path prefixes instead of words, and the question is which of several structures answers longest-prefix match, rather than how a trie is built.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A plain search tree is only as fast as its height: sorted inserts make a chain.',
          'AVL and red-black trees keep the height near log n with rotations, which change a few links and keep the key order; the guarantee is worst case O(log n).',
          'A B-tree has many keys per page, splits full pages upward, and grows only at the root, so all leaves are at one depth and a billion keys fit in a handful of levels.',
          'A trie stores strings as shared paths of characters: lookup costs the key length, prefix queries and longest-prefix match are natural, and memory per node is the price.',
          'A floor lookup in a sorted array does not find the longest prefix.',
        ],
      },
    ],
    completion: { attempt: ['recall-balance', 'apply-btree', 'transfer-routing'] },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: AVL height 10 for 1,023 sorted keys and kept in-order, B-tree splits, equal leaf depth and height bound, trie node counts and longest-prefix walks run in Python 3.11; NIST AVL, red-black, trie entries. Not verified: production bullets (index key width, UUID splits, concurrent trie swap), B+ trees and radix trees named only.',
      fingerprint: '1e6fdde90d2d1df5',
    },
  },
  {
    id: 'dsa-graph-traversal',
    title: 'Graphs: representation, BFS and DFS',
    objectives: [
      { concept: 'graph-traversal', objective: 'gt-represent' },
      { concept: 'graph-traversal', objective: 'gt-bfs-dfs' },
      { concept: 'graph-traversal', objective: 'gt-apply' },
    ],
    level: 3,
    prerequisites: ['linear-structures', 'big-o-notation'],
    minutes: 45,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['linear-structures', 'big-o-notation'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: how to store a sparse graph',
        items: [{ kind: 'question', id: 'algorithms-structures-018' }],
      },
      {
        id: 'graphs-explained',
        type: 'explanation',
        title: 'Graphs, adjacency lists, BFS and DFS',
        depths: {
          refresher: [
            '- A **graph** has vertices V and edges E (directed or not, weighted or not). Backend graphs are usually **sparse**: service calls, job dependencies, follower links.',
            '- **Adjacency list:** vertex to its neighbours, **O(V + E)** memory. **Adjacency matrix:** V by V table, **O(V squared)** memory, O(1) edge check.',
            '- **BFS** uses a **queue**, visits vertices by distance, and finds the **fewest edges** in an unweighted graph. **DFS** uses a **stack or recursion** and fits cycle detection, topological order and components.',
            '- Both cost **O(V + E)** if each vertex is marked **visited when first discovered**.',
          ].join('\n'),
          foundational: [
            'A **graph** is a set of **vertices** (nodes) and **edges** between them. Edges can be directed (service A calls B) or undirected (users are friends), and can carry weights. Many backend problems are graph problems in disguise: a dependency between jobs is an edge, a call between services is an edge, two records that share an email are linked by an edge.',
            '',
            'Two ways to store a graph:',
            '',
            '- An **adjacency list** keeps, for each vertex, a list of its neighbours. Memory is O(V + E); listing the neighbours of a vertex costs their number.',
            '- An **adjacency matrix** keeps a V by V table with one cell per ordered pair. Memory is O(V squared) however few edges exist; an edge check is O(1) but listing the neighbours costs O(V).',
            '',
            'Most graphs in practice are **sparse** (E is a small multiple of V), so adjacency lists are the default. The matrix pays off for dense graphs or when constant-time edge checks dominate.',
            '',
            '**Traversal** visits every vertex reachable from a start vertex, each exactly once. The pattern is always the same: keep a **frontier** of vertices discovered but not yet processed and a set of **visited** vertices; take a vertex from the frontier, and add each unvisited neighbour to the frontier and to the visited set. What differs is the frontier:',
            '',
            '- **Breadth-first search (BFS)** uses a **queue**, so it processes all vertices at distance 1 from the start, then distance 2, and so on. The first time it reaches a vertex is by a path with the **fewest edges**, so it solves shortest paths in unweighted graphs.',
            '- **Depth-first search (DFS)** uses a **stack** (or recursion, which is the call stack), so it follows one path as deep as it can before backtracking. It finds *a* path, not the shortest, and suits cycle detection, topological ordering and connected components.',
            '',
            'Both run in **O(V + E)**: each vertex enters the frontier once and each edge is looked at once (twice if undirected). That depends on **marking a vertex visited when it is discovered**. If you mark it only when you process it, the same vertex can be added many times; if you never mark it, a cycle makes the search loop for ever.',
            '',
            '**Applications.** *Dependency order:* a directed acyclic graph can be ordered so that every vertex comes after its dependencies (**topological sort**). One method counts, for each vertex, the dependencies not yet done (its in-degree), starts everything with count zero, and decrements the counts of dependants as each finishes; if vertices remain that never reach zero, the graph has a cycle, and they are the ones to report. *Connected components:* start a traversal from each unvisited vertex; each traversal finds one group, which is how records linked by shared contact values are merged. *Reachability:* is there a path from A to B, or from this change to everything it impacts.',
            '',
            '**Common misconceptions.** (1) "BFS and DFS differ only in style": they find different paths, and DFS does not give shortest paths. (2) "An adjacency matrix is always faster": it costs O(V squared) memory. (3) "A deque is a stack or a queue by itself": the methods you call decide, and using the stack end by mistake turns BFS into DFS with wrong distances. (4) "Marking at dequeue is equivalent": it is correct but can enqueue a vertex many times.',
          ].join('\n'),
          production: [
            '- **Dependency graphs** (build, deployment, job scheduling): topological order with cycle reporting; vertices with count zero can run in parallel.',
            '- **Deep graphs:** recursive DFS can overflow the stack on long chains: use an explicit stack when the depth comes from input.',
            '- **Graph in the database:** an edge table with indexes on both endpoints; recursive queries (`WITH RECURSIVE`) are traversals, and need cycle protection.',
            '- **Large graphs:** if the graph does not fit in memory, traversals become I/O bound and different techniques (partitioning, specialised stores) apply.',
          ].join('\n'),
        },
        simplifications: ['Weighted shortest paths (Dijkstra) and minimum spanning trees are not covered.'],
      },
      {
        id: 'graph-diagram',
        type: 'diagram',
        title: 'One small graph in both representations',
        purpose:
          'Notice that the list stores only the four edges that exist, while the matrix stores sixteen cells, most of them empty. Listing the neighbours of A is two list entries in one form and a scan of four cells in the other.',
        exhibit: {
          id: 'graph-forms',
          kind: 'table',
          title: 'Directed graph with edges A to B, A to D, B to C, C to D',
          columns: ['Vertex', 'Adjacency list entry', 'Matrix row (to A, B, C, D)'],
          rows: [
            ['A', 'B, D', '0 1 0 1'],
            ['B', 'C', '0 0 1 0'],
            ['C', 'D', '0 0 0 1'],
            ['D', '(none)', '0 0 0 0'],
          ],
          caption: 'With V vertices and E edges the list needs about V + E entries and the matrix V times V cells.',
        },
        alt: 'A table of a four-vertex directed graph with edges from A to B, A to D, B to C and C to D. For each vertex it shows the adjacency list entry and the matrix row. A lists B and D and has the matrix row 0 1 0 1. B lists C with row 0 0 1 0. C lists D with row 0 0 0 1. D has no outgoing edges and the row 0 0 0 0.',
      },
      {
        id: 'bfs-dfs-example',
        type: 'worked-example',
        title: 'Worked example: fewest edges from A to D',
        problem:
          'In the graph above (A to B, A to D, B to C, C to D), find the fewest edges needed to get from A to each other vertex.',
        assumptions: [
          'Each vertex is marked visited when it is first discovered, and its distance is recorded then.',
          'Neighbours are taken in the order listed in the adjacency list.',
        ],
        steps: [
          {
            text: 'Start BFS with the queue [A], distance of A = 0, visited {A}.',
            why: 'The queue holds the frontier in the order of discovery, which is the order of distance.',
            state: 'queue: A · dist: A=0',
          },
          {
            text: 'Take A. Its neighbours B and D are unvisited: mark both, set distance 1, and enqueue them.',
            why: 'Both are one edge from A, so both get distance 1 at once. Marking now prevents adding them again.',
            state: 'queue: B, D · dist: A=0, B=1, D=1',
          },
          {
            text: 'Take B. Its neighbour C is unvisited: distance 2, enqueue. Take D: it has no neighbours.',
            why: 'C is one edge from B, so its distance is the distance of B plus one.',
            state: 'queue: C · dist: A=0, B=1, D=1, C=2',
            learnerCompletes: true,
          },
          {
            text: 'Take C. Its neighbour D is already visited, so it is ignored. The queue is empty.',
            why: 'D keeps the distance 1 it received when it was first discovered, which cannot be improved on.',
            state: 'queue: (empty) · dist: A=0, B=1, D=1, C=2',
          },
        ],
        result:
          'The fewest edges from A are B 1, D 1 and C 2. BFS visited each vertex once and each edge once: O(V + E).',
        incorrectApproach: {
          approach:
            'Running DFS (recursion, or a stack) from A, going to B first, and recording each distance when the vertex is first discovered.',
          whyItFails:
            'DFS goes A, B, C, D and discovers D through C with distance 3, and D is then marked visited, so the direct edge A to D is never used. DFS finds a path, not the shortest one. (The same bug appears when a BFS is written with a deque and `pop` takes from the wrong end.)',
        },
        next: { kind: 'question', id: 'algorithms-structures-008' },
      },
      {
        id: 'guided-wrong-end',
        type: 'guided',
        title: 'Guided practice: a search that overestimates distances',
        item: { kind: 'question', id: 'algorithms-structures-008' },
        support:
          'Decide which end of the deque the code adds to and which end it removes from, and whether that makes the frontier a queue or a stack. Then relate it to the distances the worked example gave. Hints are available.',
      },
      {
        id: 'recall-dependency-order',
        type: 'recall',
        title: 'Recall: ordering a deployment by dependencies',
        item: { kind: 'question', id: 'algorithms-structures-003' },
      },
      {
        id: 'apply-deploy-order',
        type: 'application',
        title: 'Application: write the dependency ordering',
        item: { kind: 'exercise', id: 'exercise-py-deploy-order' },
      },
      {
        id: 'transfer-components',
        type: 'transfer',
        title: 'Transfer: records linked by shared contact values',
        item: { kind: 'question', id: 'algorithms-structures-005' },
        shift:
          'Nothing in the problem statement mentions a graph. You must see the vertices (records and contact values), the edges (shared values) and that the answer is a set of connected components.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Store sparse graphs as adjacency lists: O(V + E) memory. A matrix costs O(V squared).',
          'BFS uses a queue and finds the fewest edges in an unweighted graph; DFS uses a stack or recursion and does not.',
          'Mark vertices visited when they are discovered: it gives O(V + E) and stops cycles from looping.',
          'Dependency ordering is a topological sort: count unfinished dependencies, start the zeros, and report the vertices that never reach zero as a cycle.',
          'Connected components: start a traversal from each unvisited vertex.',
        ],
      },
    ],
    completion: { attempt: ['recall-dependency-order', 'apply-deploy-order', 'transfer-components'] },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: BFS and DFS distances on the example graph run in Python 3.11, edge looks bounded by E on random graphs, NIST BFS and DFS entries; matrix and list tables checked by hand. Not verified: topological sort by in-degree counts is standard technique, database (WITH RECURSIVE) and large-graph remarks are judgement.',
      fingerprint: 'bd8913332559a436',
    },
  },
])
