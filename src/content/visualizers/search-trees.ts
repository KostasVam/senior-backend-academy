import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'search-trees',
  title: 'Search trees: why an unbalanced tree degrades and a B-tree does not',
  area: 'foundations',
  summary:
    'Insert the same keys into a binary search tree in a mixed order and in sorted order, then into a B-tree. Compare the height of each and how many nodes a search has to visit.',
  objectives: [
    { concept: 'binary-search-tree', objective: 'bst-invariant' },
    { concept: 'balanced-search-trees', objective: 'bt-balance' },
    { concept: 'balanced-search-trees', objective: 'bt-btree' },
  ],
  level: 2,
  minutes: 10,
  prerequisites: [],
  learn: [
    'How a binary search tree places a key: smaller to the left, larger to the right.',
    'Why the shape, and so the search cost, depends on the insertion order.',
    'Why sorted input turns an unbalanced tree into a list.',
    'How a B-tree splits a full node and grows at the root, so all leaves stay at the same depth.',
  ],
  assumptions: [
    'Keys are distinct integers, and a search visits one node at a time, from the root down.',
    'The binary search tree is never rebalanced.',
    'The B-tree holds at most three keys per node; a node that would hold four splits into two nodes of two and one key, and the third key moves up.',
  ],
  simplifications: [
    'Integer keys only, no duplicates and no deletion.',
    'One convention for which key moves up on a split; real implementations vary.',
    'Nodes hold three keys rather than the hundreds a disk page holds, and a page read is counted as one node visited.',
    'Self-balancing binary trees such as AVL or red-black trees are not modelled.',
    'Every node holds keys, as in a classic B-tree; database indexes usually use the B+-tree variant, which keeps all entries in the leaves.',
  ],
  scenarios: ['bst-mixed-order', 'bst-sorted-order', 'btree-sorted-order'],
  predictions: [
    {
      id: 'bst-visits',
      scenario: 'bst-mixed-order',
      beforeStep: 7,
      prompt:
        'The tree holds 50, 30, 70, 20, 40, 60, 80 and has height 3. The next action searches for 60. How many nodes does it visit?',
      options: [
        { id: '3', text: '3: 50, then 70, then 60.' },
        { id: '1', text: '1: the tree jumps straight to the key.' },
        { id: '7', text: '7: it has to look at every node.' },
      ],
      answer: '3',
      explanation:
        'Each comparison discards one subtree. In a tree of height 3 a search visits at most three nodes: 60 is larger than 50, smaller than 70, then found. A tree is not a hash table, so it does not jump straight to the key (1), and ordering is what lets it skip subtrees instead of checking every node (7).',
    },
    {
      id: 'sorted-height',
      scenario: 'bst-sorted-order',
      beforeStep: 6,
      prompt:
        'Keys 10 to 60 were inserted in sorted order, so the tree has height 6. The next action inserts 70. What is the height afterwards?',
      options: [
        { id: '7', text: '7: 70 goes right of 60, one more level.' },
        { id: '3', text: '3: the tree stays roughly balanced.' },
        { id: '4', text: '4: it grows like log₂ of the key count.' },
      ],
      answer: '7',
      explanation:
        'Every new key is larger than all earlier ones, so it goes right at every level; a plain binary search tree does not rebalance itself, so neither 3 nor log₂ of the key count (option 4) is what it gives. Without rebalancing the tree becomes a list with one key per level, and a search can visit every node.',
    },
    {
      id: 'full-leaf',
      scenario: 'btree-sorted-order',
      beforeStep: 3,
      prompt: 'The root leaf holds [10 20 30], which is full. The next action inserts 40. Does the node split?',
      options: [
        { id: 'split', text: 'Yes: four keys do not fit, so it splits and 30 moves up.' },
        { id: 'no-split', text: 'No: the node just grows to hold four keys.' },
      ],
      answer: 'split',
      explanation:
        'A node holds at most three keys. The overflowing node splits into [10 20] and [40], and the third key, 30, moves up into a new root. A node never grows past its limit (a page has a fixed size), and the tree grows at the top, not the bottom, which keeps every leaf at the same depth.',
    },
    {
      id: 'btree-height',
      scenario: 'btree-sorted-order',
      beforeStep: 12,
      prompt:
        'The B-tree holds 12 keys and has height 2; its root [30 60 90] and its right leaf are both full. The next action inserts 130. What is the height afterwards?',
      options: [
        { id: '3', text: '3: the leaf splits, the full root splits too, and a new root appears.' },
        { id: '2', text: '2: the height never changes.' },
        { id: '13', text: '13: sorted input makes it a list.' },
      ],
      answer: '3',
      explanation:
        'The leaf splits and moves 120 up, which overflows the root. The root splits and 90 becomes a new root, so the tree grows one level at the top. All leaves stay at the same depth, and 13 keys need only three levels. The height does change, but only when the root splits (2 is the old height); sorted input makes a list only in a tree that never splits (13).',
    },
  ],
  checks: ['algorithms-structures-014', 'algorithms-structures-019', 'algorithms-structures-020'],
  apply: [
    {
      kind: 'exercise',
      id: 'exercise-sql-keyset-page',
      why: 'A PostgreSQL index on (created_at, id) is a B-tree (a B+-tree variant), ordered like the one you built. When the planner uses it, the next-page query can descend once to the boundary position and read on from there. Compare that with OFFSET, where the skipped rows still have to be computed.',
    },
  ],
  references: [
    {
      title:
        'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein), chapters on binary search trees and B-trees',
      kind: 'book',
      locator: 'Binary search trees (chapter 12) and B-trees (chapter 18) in the 3rd and 4th editions',
    },
    {
      title: 'The Art of Computer Programming, volume 3: Sorting and Searching (Knuth), section on searching',
      kind: 'book',
      locator: 'Volume 3, section 6.2 Searching by comparison of keys',
    },
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation'],
    fingerprint: 'ca9200790703a350',
    limitations:
      '2026-12-08: explanations revised in a feedback audit, checked by a separate model review (claims, references, explanation); no human review. Earlier 2026-12-07 source checks stand. Sources beyond those cited were not re-opened.',
  },
})
