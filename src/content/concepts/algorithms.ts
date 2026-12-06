import { defineConcepts } from '@/content/define'

export default defineConcepts('algorithms', [
  {
    id: 'concept-algorithms-amortized-vs-expected',
    subtopic: 'complexity-analysis',
    front: 'How does *amortized* O(1) differ from *expected* (average-case) O(1)?',
    back: 'Amortized is a guarantee about totals with no probability involved: any sequence of n operations costs O(n), although single operations may be expensive (appending to a dynamic array). Expected cost is an average over randomness or input distribution: a hash-table lookup is O(1) expected, but a bad set of keys can make individual lookups, and whole sequences, slower.',
    tags: ['amortized-analysis', 'expected-time'],
  },
  {
    id: 'concept-algorithms-recursion-space',
    subtopic: 'complexity-analysis',
    front: 'What does recursion cost in space, and what limits it in practice?',
    back: 'Each active call holds a stack frame, so recursion of depth d uses O(d) memory even if the function allocates nothing. The limit is the thread stack: Java throws `StackOverflowError` (depth depends on frame size and `-Xss`), and CPython raises `RecursionError` at a default limit of 1,000 frames. For input-dependent depth, such as a long linked chain, use an explicit stack or a loop.',
    tags: ['recursion', 'space-complexity'],
  },
  {
    id: 'concept-algorithms-bfs-vs-dfs',
    subtopic: 'core-structures',
    front: 'BFS and DFS both run in O(V + E). When do you pick which?',
    back: '**BFS** (queue) visits nodes in order of distance, so it finds shortest paths in unweighted graphs; its memory grows with the width of the frontier. **DFS** (stack or recursion) follows one path to the end first; its memory grows with depth, and it is the natural tool for cycle detection, topological order and exploring all paths.',
    tags: ['bfs', 'dfs', 'graphs'],
  },
  {
    id: 'concept-algorithms-stable-sort',
    subtopic: 'core-structures',
    front: 'What is a stable sort, and why does it matter?',
    back: 'Elements that compare as equal keep their original relative order. That lets you sort by several keys in separate passes (sort by date, then stably by customer) and keeps results reproducible. Java sorts objects stably (`List.sort`, `Arrays.sort` on object arrays, both merge-based); Python\'s `sorted` and `list.sort` are stable too. Java\'s sort for primitive arrays is not stable, which is unobservable for primitives.',
    tags: ['sorting', 'stability'],
  },
  {
    id: 'concept-algorithms-binary-heap-costs',
    subtopic: 'backend-patterns',
    front: 'What does a binary heap do cheaply, and what does it not do?',
    back: 'Cheap: read the minimum in O(1), insert and remove the minimum in O(log n), build from n elements in O(n). Not supported efficiently: searching for or removing an arbitrary element (O(n)), and iterating in sorted order, since only the root is in a known position. That profile fits top-K selection, k-way merging and scheduling by priority or deadline.',
    tags: ['heap', 'priority-queue', 'top-k'],
  },
  {
    id: 'concept-algorithms-dynamic-programming',
    subtopic: 'backend-patterns',
    front: 'Which two properties make a problem suitable for dynamic programming?',
    back: '**Overlapping subproblems:** a naive recursion solves the same subproblem many times. **Optimal substructure:** the best solution is composed of best solutions to subproblems. Then each subproblem is solved once and stored, top-down with a memo or bottom-up in a table, and the cost becomes the number of distinct subproblems times the work per subproblem.',
    tags: ['dynamic-programming', 'memoization'],
  },
])
