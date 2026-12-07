/** Concept registry: algorithms. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'big-o-notation',
    title: 'Asymptotic notation (Big O, Omega, Theta)',
    aliases: ['Big O', 'time complexity', 'space complexity', 'growth rate', 'Landau notation'],
    domain: 'algorithms',
    summary:
      'Big O gives an upper bound on how the cost of an algorithm grows with input size, ignoring constants and lower-order terms; Omega is a lower bound and Theta a tight bound. It compares growth, not absolute running time.',
    modules: [
      {
        module: 'algorithms',
        subtopic: 'complexity-analysis',
      },
      {
        module: 'algorithms',
        subtopic: 'core-structures',
      },
      {
        module: 'collections-streams',
        subtopic: 'collection-choice',
      },
    ],
    objectives: [
      {
        id: 'bo-recognise',
        level: 1,
        text: 'Identify O(1), O(log n), O(n), O(n log n) and O(n^2) growth from a description or code, and read what each means for a tenfold larger input.',
        relevance: 'essential',
      },
      {
        id: 'bo-analyse',
        level: 2,
        text: 'Derive the complexity of loops, nested loops and library calls with hidden linear cost, such as list membership tests inside a loop or OFFSET paging.',
        relevance: 'essential',
      },
      {
        id: 'bo-evaluate',
        level: 3,
        text: 'Evaluate real code for hidden quadratic or exponential behaviour, state the cost with the right variables, and explain when constants or I/O matter more than the asymptotic class.',
        relevance: 'expected',
      },
      {
        id: 'bo-cases',
        level: 2,
        text: 'State the best, average and worst case of an operation such as linear search, quicksort or a hash lookup, and say which case a quoted bound refers to.',
        relevance: 'expected',
      },
    ],
    resources: [
      {
        kind: 'primer',
        id: 'algorithms/complexity-analysis',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-023',
        objective: 'bo-cases',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-012',
        objective: 'bo-cases',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-001',
        objective: 'bo-recognise',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-006',
        objective: 'bo-recognise',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-005',
        objective: 'bo-recognise',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-006',
        objective: 'bo-analyse',
        dimensions: ['troubleshooting', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-007',
        objective: 'bo-analyse',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-010',
        objective: 'bo-evaluate',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-008',
        objective: 'bo-evaluate',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-003',
        objective: 'bo-evaluate',
        dimensions: ['application'],
      },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: big-O notation',
        url: 'https://xlinux.nist.gov/dads/HTML/bigOnotation.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: Omega',
        url: 'https://xlinux.nist.gov/dads/HTML/omegaCapital.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: Theta',
        url: 'https://xlinux.nist.gov/dads/HTML/theta.html',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST DADS big-O, Omega and Theta definitions (constants c and k, upper, lower, tight), NIST quicksort entry (typically O(n log n), Theta(n^2) worst) and runs behind bo-cases. Not verified: that lower-order terms and tenfold-input readings are conventions rather than NIST text; no source for OFFSET paging cost.',
      fingerprint: 'fefa3a2777a5a8cc',
    },
  },
  {
    id: 'amortized-complexity',
    title: 'Amortized complexity',
    aliases: ['amortized analysis', 'amortised cost', 'aggregate analysis', 'amortized O(1)'],
    domain: 'algorithms',
    summary:
      'Amortized cost is the cost per operation averaged over a worst-case sequence of operations, with no probability involved. Appending to a dynamic array that grows geometrically is amortized O(1) although a single append can cost O(n).',
    modules: [
      {
        module: 'algorithms',
        subtopic: 'complexity-analysis',
      },
      {
        module: 'collections-streams',
        subtopic: 'map-internals',
      },
    ],
    objectives: [
      {
        id: 'am-define',
        level: 1,
        text: 'Define amortized cost as an average over a worst-case sequence of operations, and name examples: dynamic array append, two-pointer loops, hash table resizing.',
        relevance: 'essential',
      },
      {
        id: 'am-analyse',
        level: 2,
        text: 'Compute the total cost of an operation sequence by aggregate analysis, for example the copying done by a doubling array or the pointer moves of a sliding window.',
        relevance: 'essential',
      },
      {
        id: 'am-contrast',
        level: 3,
        text: 'Distinguish amortized, expected (average-case) and worst-case cost, and explain why geometric growth gives an amortized bound while a fixed growth step does not.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['big-o-notation', 'array'],
    resources: [
      {
        kind: 'primer',
        id: 'algorithms/complexity-analysis',
      },
      {
        kind: 'flashcard',
        id: 'concept-algorithms-amortized-vs-expected',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-complexity-011',
        objective: 'am-define',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-012',
        objective: 'am-contrast',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-002',
        objective: 'am-analyse',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-004',
        objective: 'am-analyse',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
        kind: 'book',
        locator: 'Chapter 17 (3rd edition) or 16 (4th edition), Amortized Analysis: dynamic tables',
      },
      {
        title: 'ArrayList (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the CLRS chapter (not fetched).',
      fingerprint: '61ef587e06eee5b2',
    },
  },
  {
    id: 'searching-algorithms',
    title: 'Linear search and binary search',
    aliases: [
      'binary search',
      'linear scan',
      'bisect',
      'lower bound',
      'search on answer',
      'binary search on a predicate',
    ],
    domain: 'algorithms',
    summary:
      'Linear search checks elements one by one in O(n) and works on any data. Binary search halves a sorted, randomly accessible range each step in O(log n), and also finds the first value at which a monotone yes/no condition turns true; the usual bugs are boundary updates that never shrink the range.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
    ],
    objectives: [
      {
        id: 'sa-linear-binary',
        level: 1,
        text: 'Contrast linear search (any data, O(n)) with binary search (sorted random-access data, O(log n)), and compute the probes needed for a given size.',
        relevance: 'essential',
      },
      {
        id: 'sa-boundary',
        level: 2,
        text: 'Write binary search for the first element at or after a target with a half-open range, and find the update that fails to shrink the range.',
        relevance: 'essential',
      },
      {
        id: 'sa-predicate',
        level: 3,
        text: 'Apply binary search to a monotone condition over an answer range, such as the smallest feasible limit or the first bad build.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['array', 'big-o-notation'],
    related: ['loop-invariants', 'sorting-algorithms'],
    resources: [{ kind: 'primer', id: 'algorithms/core-structures' }],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-006',
        objective: 'sa-linear-binary',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-002',
        objective: 'sa-boundary',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-005',
        objective: 'sa-predicate',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-first-bad-build',
        objective: 'sa-predicate',
        dimensions: ['application', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: binary search',
        url: 'https://xlinux.nist.gov/dads/HTML/binarySearch.html',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST binary search (sorted array, halving, O(log n)); half-open lower-bound code, its trace, and the stalled lo = mid loop run in Python 3.11; 30 probes for 10^9 keys by arithmetic. Not verified: Arrays.binarySearch and bisect behaviour for absent keys (not fetched); search on a predicate beyond the executed examples.',
      fingerprint: 'b763578f874c456e',
    },
  },
  {
    id: 'sorting-algorithms',
    title: 'Sorting: algorithms, stability and comparators',
    aliases: [
      'merge sort',
      'quicksort',
      'heap sort',
      'counting sort',
      'stable sort',
      'TimSort',
      'comparator',
      'multi-key sort',
    ],
    domain: 'algorithms',
    summary:
      'Comparison sorts need about n log n comparisons in the worst case: merge sort always achieves it with O(n) extra space, quicksort only on average. A stable sort keeps equal keys in input order, so multi-key sorts can be built from successive stable sorts, and a comparator must define a consistent order.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'collections-streams', subtopic: 'collection-choice' },
    ],
    objectives: [
      {
        id: 'so-algorithms',
        level: 1,
        text: 'State the cost, space, worst case and stability of merge sort and quicksort, the n log n lower bound for comparison sorts, and where counting sort escapes it.',
        relevance: 'essential',
      },
      {
        id: 'so-stable-multikey',
        level: 2,
        text: 'Use stability to build multi-key orderings (least significant key first, or a chained comparator) and predict the result of consecutive sorts.',
        relevance: 'essential',
      },
      {
        id: 'so-comparator-contract',
        level: 2,
        text: 'Write comparators that are consistent, avoiding subtraction overflow, so that a sort neither misorders nor throws a contract violation.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['big-o-notation', 'array'],
    related: ['recursion', 'heap-priority-queue'],
    resources: [{ kind: 'flashcard', id: 'concept-algorithms-stable-sort' }],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-023',
        objective: 'so-algorithms',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-007',
        objective: 'so-stable-multikey',
        dimensions: ['mechanism', 'application'],
      },
      { kind: 'question', id: 'collections-choice-007', objective: 'so-stable-multikey', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'collections-choice-002',
        objective: 'so-comparator-contract',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: quicksort',
        url: 'https://xlinux.nist.gov/dads/HTML/quicksort.html',
        kind: 'article',
      },
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: merge sort',
        url: 'https://xlinux.nist.gov/dads/HTML/mergesort.html',
        kind: 'article',
      },
      {
        title: 'Arrays (Java SE 17 API): sort',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Arrays.html',
        kind: 'official',
      },
      {
        title: 'Sorting Techniques (Python 3 HOWTO)',
        url: 'https://docs.python.org/3/howto/sorting.html',
        kind: 'official',
      },
      {
        title: 'Comparator (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Comparator.html',
        kind: 'official',
      },
      {
        title: 'CMU 15-451 lecture notes: lower bounds (decision trees, lg n!)',
        url: 'https://www.cs.cmu.edu/~15451-s23/lectures/lec02-lowerbounds.pdf',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST quicksort and merge sort, Javadoc 17 (Arrays.sort stable for objects, optional IllegalArgumentException, Comparator contract), Python docs (stable), CMU decision-tree bound; ran n=1..5 minimax, merge stability, comparator throws in 259/300 trials. Not verified: counting sort O(n+k) and merge O(n) space (standard), no source.',
      fingerprint: 'd648f5f58bf77406',
    },
  },
  {
    id: 'recursion',
    title: 'Recursion, iteration and divide and conquer',
    aliases: [
      'recursive function',
      'base case',
      'call stack',
      'stack overflow',
      'tail call',
      'recurrence',
      'divide and conquer',
      'loops',
      'explicit stack',
      'memoization',
    ],
    domain: 'algorithms',
    summary:
      'A recursive function reduces a problem to smaller instances until a base case, using one stack frame per active call, so stack space grows with depth. Divide and conquer splits into independent parts with a recurrence such as T(n)=2T(n/2)+O(n); overlapping subproblems blow up unless memoized, and any recursion can become a loop with an explicit stack.',
    modules: [
      { module: 'algorithms', subtopic: 'complexity-analysis' },
      { module: 'algorithms', subtopic: 'core-structures' },
    ],
    objectives: [
      {
        id: 'rec-base-stack',
        level: 1,
        text: 'Write a recursion with a base case and a shrinking subproblem, and state its stack space as proportional to depth, including that a tail-position call still keeps its frame in CPython and HotSpot Java (observed by running).',
        relevance: 'essential',
      },
      {
        id: 'rec-iterate',
        level: 2,
        text: 'Replace a recursion whose depth depends on input with a loop and an explicit stack, keeping the result, and choose between recursion and iteration.',
        relevance: 'expected',
      },
      {
        id: 'rec-divide',
        level: 2,
        text: 'Write and solve the recurrence of a divide-and-conquer algorithm: halving with constant work is O(log n), two halves with a linear merge is O(n log n).',
        relevance: 'expected',
      },
      {
        id: 'rec-overlap',
        level: 3,
        text: 'Recognise overlapping subproblems that make a recursion exponential, count its calls, and remove the repetition with memoization.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['big-o-notation', 'linear-structures'],
    related: ['dynamic-programming', 'sorting-algorithms', 'graph-traversal'],
    resources: [{ kind: 'primer', id: 'algorithms/complexity-analysis' }],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-complexity-005',
        objective: 'rec-base-stack',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-015',
        objective: 'rec-iterate',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-003',
        objective: 'rec-overlap',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-016',
        objective: 'rec-divide',
        dimensions: ['application', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
        kind: 'book',
        locator: 'Chapter 4 (3rd edition), Divide-and-Conquer: recurrences and the master method',
      },
      {
        title: 'Guido van Rossum: Tail Recursion Elimination (2009)',
        url: 'https://neopythonic.blogspot.com/2009/04/tail-recursion-elimination.html',
        kind: 'article',
      },
      {
        title: 'Jeff Erickson, Algorithms, Chapter 1: Recursion (recursion trees and divide and conquer)',
        url: 'https://jeffe.cs.illinois.edu/teaching/algorithms/book/01-recursion.pdf',
        kind: 'book',
        locator: 'Chapter 1, Recursion Trees',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: stack overflow on JDK 17 and RecursionError on Python 3.11, Guido post, fib calls 2,692,537 and 59; Erickson ch. 1 (equal levels O(n log n), geometric growth O(n^log_c r), Hanoi 2^n-1), recursive max 2,047 calls for 1,024 (Java 17). Not verified: JLS/JVMS give no tail-call guarantee (observed only).',
      fingerprint: 'a6cbd1d92acf886c',
    },
  },
  {
    id: 'dynamic-programming',
    title: 'Dynamic programming',
    aliases: [
      'DP',
      'memoization',
      'tabulation',
      'overlapping subproblems',
      'optimal substructure',
      'knapsack',
      'coin change',
      'edit distance',
    ],
    domain: 'algorithms',
    summary:
      'Dynamic programming solves a problem with overlapping subproblems and optimal substructure by defining a state, a recurrence and base cases, then computing each state once, top-down with memoization or bottom-up in a table. The cost is the number of states times the work per state.',
    modules: [
      { module: 'algorithms', subtopic: 'backend-patterns' },
      { module: 'algorithms', subtopic: 'complexity-analysis' },
    ],
    objectives: [
      {
        id: 'dp-recognise',
        level: 2,
        text: 'Recognise when a problem needs dynamic programming rather than greedy choice, by overlapping subproblems and a counterexample to the local choice, and define state, recurrence and base cases.',
        relevance: 'expected',
      },
      {
        id: 'dp-memoize',
        level: 3,
        text: 'Turn an exponential recursion into a memoized one and explain why each subproblem is then solved once.',
        relevance: 'expected',
      },
      {
        id: 'dp-table',
        level: 3,
        text: 'Compute the time and memory of a bottom-up table as states times transitions, and reduce memory when each row depends only on the previous one.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['recursion', 'array'],
    related: ['greedy-algorithms', 'time-space-tradeoff'],
    resources: [{ kind: 'flashcard', id: 'concept-algorithms-dynamic-programming' }],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-patterns-008',
        objective: 'dp-recognise',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-012',
        objective: 'dp-table',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-014',
        objective: 'dp-memoize',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: dynamic programming',
        url: 'https://xlinux.nist.gov/dads/HTML/dynamicprog.html',
        kind: 'article',
      },
      {
        title:
          'Jeff Erickson, Algorithms, Chapter 3: Dynamic Programming (memoization, keeping only the newest table entries)',
        url: 'https://jeffe.cs.illinois.edu/teaching/algorithms/book/03-dynprog.pdf',
        kind: 'book',
        locator: 'Chapter 3, Memoization and Dynamic Programming',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST entry (cache subproblem solutions), Erickson ch. 3 (memo checks the entry first; two newest entries suffice for Fibonacci), coin calls 24/2,550,408 and 14/86, table [0,1,2,1,1,2,2], greedy 3, edit distance 3, stairs 2,692,537 and 59 (Python 3.11, Java 17). Not verified: the term optimal substructure and edit-distance two rows (no source).',
      fingerprint: '59e6088a358a7251',
    },
  },
  {
    id: 'greedy-algorithms',
    title: 'Greedy algorithms',
    aliases: ['greedy choice', 'exchange argument', 'interval scheduling', 'interval merging', 'local optimum'],
    domain: 'algorithms',
    summary:
      'A greedy algorithm repeatedly takes the best immediate choice and never revisits it. It is optimal only for problems with the greedy-choice property, such as merging or scheduling intervals after sorting; for others, such as coin change with arbitrary values, it can be suboptimal and needs a proof or a counterexample check.',
    modules: [{ module: 'algorithms', subtopic: 'backend-patterns' }],
    objectives: [
      {
        id: 'gr-apply',
        level: 2,
        text: 'Apply a greedy strategy by sorting on the right key and sweeping once, as in merging overlapping intervals, and state its cost as dominated by the sort.',
        relevance: 'expected',
      },
      {
        id: 'gr-verify',
        level: 3,
        text: 'Decide whether a greedy rule is correct by searching for a counterexample or giving an exchange argument, and fall back to dynamic programming when it fails.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['sorting-algorithms'],
    related: ['dynamic-programming', 'two-pointers-sliding-window'],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-patterns-007',
        objective: 'gr-apply',
        dimensions: ['application', 'mechanism'],
      },
      { kind: 'exercise', id: 'exercise-py-merge-intervals', objective: 'gr-apply', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'algorithms-patterns-008',
        objective: 'gr-verify',
        dimensions: ['mechanism', 'application', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'NIST Dictionary of Algorithms and Data Structures: greedy algorithm',
        url: 'https://xlinux.nist.gov/dads/HTML/greedyalgo.html',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: NIST greedy algorithm entry (optimal for some problems, less than optimal for others); coin counterexample 3 against 2 for {1,3,4}, 6 and 6 for 63 with {1,5,10,25}, and the interval merge run in Python 3.11. Not verified: the exchange argument for interval merging is stated, not proved from a source.',
      fingerprint: '12c2dd6796d0d627',
    },
  },
  {
    id: 'two-pointers-sliding-window',
    title: 'Two pointers and sliding windows',
    aliases: [
      'two pointer technique',
      'sliding window',
      'moving window',
      'variable-size window',
      'rate limiter window',
    ],
    domain: 'algorithms',
    summary:
      'Two pointers scan sorted or structured data from both ends or in step, using order to discard one element per comparison. A sliding window keeps a contiguous range with running state, expanding on the right and shrinking from the left; because each pointer only moves forward, both are O(n).',
    modules: [
      { module: 'algorithms', subtopic: 'backend-patterns' },
      { module: 'algorithms', subtopic: 'complexity-analysis' },
    ],
    objectives: [
      {
        id: 'tp-pointers',
        level: 2,
        text: 'Use two pointers on sorted data (pair sum, merge, in-place de-duplication) and justify from the order which pointer to move.',
        relevance: 'expected',
      },
      {
        id: 'tp-window',
        level: 2,
        text: 'Maintain a sliding window with running state, shrink it while it violates the constraint, and explain why the nested loop is O(n) in total.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['array', 'amortized-complexity'],
    related: ['greedy-algorithms', 'linear-structures'],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-patterns-013',
        objective: 'tp-pointers',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-004',
        objective: 'tp-window',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-006',
        objective: 'tp-window',
        dimensions: ['application', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
        kind: 'book',
        locator: 'Chapter 2: merging two sorted sequences with advancing indices (the basis of the pattern)',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: pair-sum rule against brute force on 3,000 random sorted arrays (no disagreement), window loop cost by reasoning on pointer moves, rate-limit deque item. Not verified: no fetched source names the two-pointer or sliding-window patterns; the CLRS merge locator was not opened.',
      fingerprint: '599189f20d4d7035',
    },
  },
  {
    id: 'hash-aggregation',
    title: 'Hash-based counting, grouping and de-duplication',
    aliases: ['group by', 'frequency count', 'groupingBy', 'Map.merge', 'computeIfAbsent', 'Counter', 'toMap'],
    domain: 'algorithms',
    summary:
      'Counting, grouping and de-duplicating in one pass uses a hash map from key to running aggregate, taking O(n) time and O(distinct keys) memory. The details that go wrong are duplicate keys, ambiguous composite keys, empty groups and unspecified order.',
    modules: [
      { module: 'collections-streams', subtopic: 'aggregation' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
    ],
    objectives: [
      {
        id: 'ha-count',
        level: 2,
        text: 'Count and group records in one pass with merge, computeIfAbsent or groupingBy, and state O(n) time and O(distinct keys) space.',
        relevance: 'essential',
      },
      {
        id: 'ha-choose',
        level: 3,
        text: 'Choose between groupingBy, toMap with a merge function and an explicit loop, and handle duplicate keys, empty groups and ordering.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['hash-table'],
    related: ['java-hashmap', 'set-data-structure', 'time-space-tradeoff'],
    resources: [
      { kind: 'primer', id: 'collections-streams/aggregation' },
      { kind: 'primer', id: 'algorithms/backend-patterns' },
    ],
    assessments: [
      { kind: 'question', id: 'collections-aggregation-001', objective: 'ha-count', dimensions: ['mechanism'] },
      { kind: 'question', id: 'collections-aggregation-002', objective: 'ha-count', dimensions: ['mechanism'] },
      {
        kind: 'question',
        id: 'collections-aggregation-005',
        objective: 'ha-count',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'exercise', id: 'exercise-py-top-k', objective: 'ha-count', dimensions: ['application'] },
      { kind: 'question', id: 'collections-aggregation-003', objective: 'ha-choose', dimensions: ['application'] },
      { kind: 'question', id: 'collections-aggregation-006', objective: 'ha-choose', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'collections-aggregation-008',
        objective: 'ha-choose',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Collectors (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/stream/Collectors.html',
        kind: 'official',
      },
      {
        title: 'Map (Java SE 17 API): merge, computeIfAbsent',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Map.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: Java 17 Collectors Javadoc (groupingBy and toMap map type not guaranteed, toMap duplicate keys throw, merge overload, partitioningBy always has both keys) and Map Javadoc (merge removes on null, computeIfAbsent). Not verified: O(n) time and O(distinct keys) space are reasoning; toMap null-value behaviour is not in the Javadoc.',
      fingerprint: '87f8559280a9a050',
    },
  },
  {
    id: 'time-space-tradeoff',
    title: 'Time-space trade-offs',
    aliases: [
      'space-time tradeoff',
      'caching',
      'precomputation',
      'prefix sums',
      'index versus scan',
      'approximate counting',
      'memory budget',
    ],
    domain: 'algorithms',
    summary:
      'Many speed-ups spend memory: a hash set or index replaces a scan, prefix sums answer range queries in constant time, memoization stores results. When memory is the constraint, streaming, partitioning or approximate structures such as Bloom filters and HyperLogLog trade exactness or time for space.',
    modules: [
      { module: 'algorithms', subtopic: 'complexity-analysis' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
    ],
    objectives: [
      {
        id: 'ts-recognise',
        level: 2,
        text: 'Identify where a solution buys time with memory (hash index, prefix sums, memoization) and state the extra memory it needs.',
        relevance: 'essential',
      },
      {
        id: 'ts-decide',
        level: 3,
        text: 'Choose between an exact in-memory structure, a sorted or partitioned approach and an approximate sketch from the input size, memory budget and accuracy required.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['big-o-notation', 'hash-table'],
    related: ['dynamic-programming', 'hash-aggregation', 'set-data-structure'],
    assessments: [
      { kind: 'question', id: 'algorithms-complexity-001', objective: 'ts-recognise', dimensions: ['application'] },
      {
        kind: 'question',
        id: 'algorithms-patterns-004',
        objective: 'ts-recognise',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-009',
        objective: 'ts-decide',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-003',
        objective: 'ts-decide',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Redis documentation: HyperLogLog',
        url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: Redis HyperLogLog page (estimates cardinality, up to 12 KB, standard error 0.81%, merge); hash index against list scan by the existing reconciliation item. Not verified: prefix-sum constant-time range queries and Bloom filter behaviour are standard technique with no fetched source; memory-budget advice is judgement.',
      fingerprint: 'b540671dca0851a1',
    },
  },
  {
    id: 'loop-invariants',
    title: 'Loop invariants and algorithm correctness',
    aliases: ['invariant', 'correctness proof', 'termination', 'off-by-one', 'progress measure', 'edge cases'],
    domain: 'algorithms',
    summary:
      'A loop invariant is a statement that is true before the loop, preserved by each iteration, and together with the exit condition yields the result. Stating it, plus a quantity that strictly shrinks to guarantee termination, is the practical way to find off-by-one errors and unvisited-state bugs.',
    modules: [
      { module: 'algorithms', subtopic: 'core-structures' },
      { module: 'algorithms', subtopic: 'backend-patterns' },
    ],
    objectives: [
      {
        id: 'li-state',
        level: 2,
        text: 'State a loop invariant (true initially, preserved, useful at exit) for binary search, partitioning or merging, and use it to locate an off-by-one update.',
        relevance: 'expected',
      },
      {
        id: 'li-argue',
        level: 2,
        text: 'Find the line that breaks a loop correctness argument (a frontier taken from the wrong end, a merge that shrinks the current end) by stating what the loop must guarantee at each step.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['array'],
    related: [
      'searching-algorithms',
      'greedy-algorithms',
      'two-pointers-sliding-window',
      'loop-invariants-and-induction',
    ],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-structures-002',
        objective: 'li-state',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-structures-008',
        objective: 'li-argue',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-patterns-007',
        objective: 'li-argue',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'C. A. R. Hoare, An Axiomatic Basis for Computer Programming, Communications of the ACM 12(10), 1969',
        url: 'https://www.cs.cmu.edu/~crary/819-f09/Hoare69.pdf',
        kind: 'paper',
        locator: 'Section 3.4, Rule of Iteration (D3), p. 578',
      },
      {
        title: 'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein)',
        kind: 'book',
        locator:
          'Chapter 2.1 (3rd edition), Insertion sort: loop invariants and the three properties initialization, maintenance and termination',
      },
      {
        title:
          'CMU 15-122 Lecture 6: Binary Search (loop invariants, preservation, termination, out-of-bounds from a bad invariant)',
        url: 'https://www.cs.cmu.edu/~15122/handouts/lectures/06-binsearch.pdf',
        kind: 'article',
        locator: 'Sections 1 to 3',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: Hoare 1969 rule D3 (invariant holds on entry, preserved, with the negated condition at exit, as stated by the author report, not re-read by me); CMU 15-122 lecture 6 (initially true, preserved, termination by a strictly shrinking interval, invariant exposing A[lo-1] out of bounds); stalled lo = mid and merge-end bug run in Python 3.11. Not verified: CLRS 2.1.',
      fingerprint: '8eefa4175f5c6e1a',
    },
  },
])
