import { defineLessons } from '../define'

/**
 * Part 4.1: invariants, induction and recurrences, the reasoning tools behind loop
 * correctness, recursion and cost analysis. Practice reuses existing mapped items.
 */
export default defineLessons([
  {
    id: 'math-invariants-induction-and-recurrences',
    title: 'Invariants, induction and recurrences',
    objectives: [
      { concept: 'loop-invariants-and-induction', objective: 'inv-induction' },
      { concept: 'loop-invariants-and-induction', objective: 'inv-contract' },
      { concept: 'recurrence-relations', objective: 'rec-write' },
      { concept: 'recurrence-relations', objective: 'rec-solve' },
    ],
    level: 2,
    prerequisites: ['big-o-notation'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['big-o-notation'],
      },
      {
        id: 'invariants-explained',
        type: 'explanation',
        title: 'Invariants and induction',
        depths: {
          refresher: [
            '- An **invariant** is a property that holds before and after every step of a loop, operation or state machine.',
            '- To argue a loop is right, check three things: **initialization** (true before the first iteration), **maintenance** (if true before an iteration, true after it) and **termination** (the loop ends, and invariant plus exit condition give the result).',
            '- **Induction** proves a property for all n: a **base case**, and a **step** showing that if it holds for n it holds for n + 1. It is the same argument, applied to integers.',
            '- Invalid arguments: checking examples, a step without a base case, assuming what you want to prove.',
            '- Components have invariants too: a ledger entry set that always balances. State preconditions (what callers guarantee) and postconditions (what the function guarantees), and check them with constraints, assertions or property-based tests.',
          ].join('\n'),
          foundational: [
            'An **invariant** is a statement that stays true while something changes. For a loop it is true at the start of every iteration. Take binary search for the first index whose value is at least *target* in a sorted array, over the half-open range [lo, hi). A good invariant is: *every index before lo holds a value below target, and every index from hi on holds a value at or above target*. You check it in three places:',
            '',
            '- **Initialization.** With lo = 0 and hi = length, both parts are empty, so the invariant is true.',
            '- **Maintenance.** If `ts[mid] < target`, then everything up to and including mid is below target, so setting `lo = mid + 1` keeps the invariant. Setting `lo = mid` also keeps the invariant, but fails the next property.',
            '- **Termination.** Each iteration must shrink the range. With `lo = mid` and mid rounded down, a range of size 1 stays unchanged, so the loop never ends. When the loop does stop (lo = hi), the invariant says that lo is the first index at or above target. That is the result.',
            '',
            '**Induction** is the same idea for statements about all integers. To prove that 1 + 2 + 4 + … + 2^(k−1) = 2^k − 1 for every k ≥ 1:',
            '',
            '1. **Base case**: for k = 1 the left side is 1 and the right side is 2^1 − 1 = 1.',
            '2. **Step**: assume the statement for k (the *hypothesis*). Then for k + 1 the sum is (2^k − 1) + 2^k = 2^(k+1) − 1, which is the statement for k + 1.',
            '',
            'Both parts are needed. A step without a base case also “proves” false statements: the same step shows that if the sum equals 2^k then the next sum equals 2^(k+1), yet the base case fails (1 is not 2). *Strong induction* assumes the statement for all smaller values, which suits recursive structures. Checking many cases is evidence but not proof, and a circular step uses the claim to prove itself. The loop invariant is the induction hypothesis, and the loop body is the step.',
            '',
            '**Invariants beyond loops.** A double-entry ledger has the invariant *debits equal credits for every transaction and currency*. Each operation (post, reverse, convert) is a step that must preserve it, and the database enforces it with constraints, atomic transactions and derived balances. A function has a **precondition** (what it requires of its caller: amounts are non-negative, weights are positive) and a **postcondition** (what it promises). For a function `chunk(list, size)` that splits a list into pages, the precondition is size ≥ 1, and the postcondition, for a non-empty list, is that joining the pages gives back the list, every page except the last has exactly `size` elements, and the last has between 1 and `size`. Writing these down gives you the properties for property-based tests and the assertions for production checks.',
            '',
            '**Common misconceptions.** Believing that testing a loop on many inputs shows it terminates; proving the step only; believing an invariant must say everything the loop computes (it only has to be strong enough that, with the exit condition, it gives the result).',
          ].join('\n'),
          production: [
            '- Write the invariant of a tricky loop as a comment before the loop. Most off-by-one errors are a maintenance step that preserves the wrong thing or a termination step that does not shrink the range.',
            '- Put every system invariant under mechanical enforcement: unique and check constraints, transactions, assertions, a periodic reconciliation query.',
            '- Turn postconditions into property-based tests: generate inputs that meet the precondition and assert the postcondition.',
            '- For recursion, state what the function returns for the base case and why a call on a smaller input is enough: that is the inductive step.',
          ].join('\n'),
        },
        simplifications: [
          'Formal verification, Hoare logic and loop variants for termination are mentioned only informally.',
          'Only induction on integers is shown; structural induction on trees and lists follows the same pattern.',
        ],
      },
      {
        id: 'worked-isqrt-invariant',
        type: 'worked-example',
        title: 'Worked example: an integer square root that must terminate',
        problem:
          'Compute floor(√n) for a non-negative integer n by binary search over [lo, hi). A first version loops `while lo < hi` and sets `lo = mid` when `mid * mid <= n`. For n = 10 it never returns. Find the invariant, locate the failing property, and fix the loop.',
        assumptions: [
          'mid = (lo + hi) // 2 in integer division, starting with lo = 0 and hi = n + 1.',
          'Python 3.11; the trace below was produced by running the code.',
        ],
        steps: [
          {
            text: 'State the invariant: lo² ≤ n < hi². Initially lo = 0 (0 ≤ n) and hi = n + 1 ((n+1)² > n), so it holds.',
            why: 'The invariant describes the answer’s neighbourhood. With the exit condition it must pin down the result.',
          },
          {
            text: 'Check maintenance for both branches. If mid² ≤ n, then lo = mid keeps lo² ≤ n. If mid² > n, then hi = mid keeps n < hi². Both branches preserve the invariant.',
            why: 'This is why the buggy version is never wrong when it returns: its invariant is fine.',
          },
          {
            text: 'Check termination: trace n = 10 with `while lo < hi`. The ranges are (0, 11), (0, 5), (2, 5), (3, 5), (3, 4), and then mid = 3 every time with lo = 3 and hi = 4. Find which property fails and how to repair it.',
            why: 'A loop needs a quantity that strictly decreases. Here hi − lo stops decreasing at 1.',
            learnerCompletes: true,
            state: 'stuck at lo = 3, hi = 4, mid = 3: lo = mid changes nothing',
          },
          {
            text: 'Repair: loop while hi − lo > 1. When it ends, hi = lo + 1, so lo² ≤ n < (lo + 1)². That is exactly floor(√n). Each iteration now strictly shrinks hi − lo, because mid is strictly between lo and hi.',
            why: 'The new exit condition and the invariant together give the postcondition, and the shrinking range proves termination.',
            state: 'ranges: (0, 11), (0, 5), (2, 5), (3, 5), then lo = 3, hi = 4: result 3',
          },
        ],
        result:
          'The invariant lo² ≤ n < hi² is preserved by both branches, so the buggy loop is correct whenever it returns. It fails to terminate because for hi = lo + 1 the midpoint equals lo and nothing changes. Looping while hi − lo > 1 fixes it and gives 3 for n = 10; results for 0, 1, 10, 16, 99 and 1,000,000 were checked against `math.isqrt`.',
        incorrectApproach: {
          approach:
            'Testing the buggy function on n = 0, 1, 16, 99 and 1,000,000, seeing correct answers, and concluding it is correct.',
          whyItFails:
            'Termination is a separate property. On some inputs the loop returns, on others (here n = 10) it never does. Only reasoning about a decreasing quantity covers all inputs.',
        },
      },
      {
        id: 'recurrences-explained',
        type: 'explanation',
        title: 'Recurrences: from recursive code to running time',
        depths: {
          refresher: [
            '- A **recurrence** gives the cost T(n) of a recursive function in terms of smaller inputs. Read it off the code: how many recursive calls, on what size, plus the non-recursive work per call.',
            '- Four shapes to know: T(n) = T(n−1) + c gives c n (linear); T(n) = 2T(n−1) + 1 gives 2^n − 1 (exponential); T(n) = T(n/2) + c gives c log₂ n (binary search); T(n) = 2T(n/2) + n gives n log₂ n (merge sort).',
            '- Solve by **unrolling**: expand a few levels, find the cost per level and the number of levels, and sum. Check the result with a small n. The **master theorem** handles T(n) = aT(n/b) + f(n).',
          ].join('\n'),
          foundational: [
            'A recursive function’s cost depends on its own cost for smaller inputs. A **recurrence relation** states that. Reading it off code takes three questions: how many recursive calls does each call make (a), how much smaller is each subproblem (n − 1, n/2), and how much work is done outside the calls (f(n)).',
            '',
            'Take the permission resolution from the practice items: each role calls its parents, and a layer has two roles that both call both roles of the layer above. Calls double with every layer, so T(k) = 2T(k−1) + 1 with T(0) = 1, which gives 2^(k+1) − 1 calls. The count of calls grows as a power of two while the number of roles grows only linearly. The exponential cost comes from recomputing the same subproblem, which memoisation removes.',
            '',
            '**Unrolling** is the method: expand the recurrence a few levels, spot the pattern, then sum. For T(n) = 2T(n/2) + n with T(1) = 0, level 0 has one merge of size n, level 1 has two merges of size n/2, and so on. Every level costs n in total and there are log₂ n levels, so T(n) = n log₂ n: for n = 256 that is 2,048. For T(n) = T(n/2) + c (binary search) each level costs c and there are log₂ n levels: a million items need at most 20 probes. For T(n) = T(n−1) + c, the cost is c n. A doubling buffer copies 1 + 2 + 4 + … = 2^k − 1 elements: a **geometric series** that is dominated by its last term, so the total copy cost is about twice the final size.',
            '',
            'The **master theorem** summarises divide and conquer: for T(n) = aT(n/b) + f(n), compare the work in the leaves, n^(log_b a), with f(n). If they balance, as in merge sort (a = 2, b = 2, f(n) = n), the cost is f(n) times log n. If the leaves dominate, the cost is the leaf term; if the root dominates, it is f(n).',
            '',
            '**Common misconceptions.** Believing that halving the input always gives a logarithmic algorithm (the merge work still touches all n elements at each level); believing two recursive calls always means exponential (it depends on how much the size shrinks); forgetting the base case, which sets the constants.',
          ].join('\n'),
          production: [
            '- Before running a recursive algorithm on production-sized input, write its recurrence. Two calls on n−1 is unusable beyond n of about 30.',
            '- Recursion that revisits the same subproblem (overlapping subproblems) is a candidate for memoisation or dynamic programming.',
            '- Deep recursion also costs stack space: the depth is the number of levels, n for T(n−1) and log n for T(n/2).',
          ].join('\n'),
        },
        simplifications: [
          'Only the three cases of the master theorem are named, not its regularity condition.',
          'Recurrences with unequal subproblem sizes or several terms are not covered.',
        ],
      },
      {
        id: 'recurrence-table',
        type: 'diagram',
        title: 'Four recurrences and what they cost',
        purpose:
          'Notice that the cost is decided by how fast the subproblem shrinks and how many copies are made: subtracting one with two copies explodes, halving with one copy is logarithmic, and halving with two copies plus linear merge work is n log n.',
        exhibit: {
          id: 'recurrence-shapes',
          kind: 'table',
          title: 'Common recurrences, closed forms and a numeric check',
          columns: ['Recurrence', 'Closed form', 'Typical example', 'Value checked'],
          rows: [
            ['T(n) = T(n−1) + 1, T(0) = 0', 'n', 'walk down a linked list', 'T(10) = 10'],
            [
              'T(n) = 2T(n−1) + 1, T(0) = 0',
              '2^n − 1',
              'recompute both parents of every layer; towers of Hanoi',
              'T(10) = 1,023',
            ],
            ['T(n) = T(n/2) + 1, T(1) = 1', 'log₂ n + 1', 'binary search', 'T(1,000,000) = 20'],
            ['T(n) = 2T(n/2) + n, T(1) = 0', 'n log₂ n', 'merge sort merges', 'T(256) = 2,048'],
          ],
          caption: 'Values computed by evaluating each recurrence in Python 3.11 (n/2 is integer division).',
        },
        alt: 'A table of four recurrences. T(n) = T(n-1) + 1 gives n, for example walking a linked list, with T(10) equal to 10. T(n) = 2T(n-1) + 1 gives 2 to the n minus 1, for example the towers of Hanoi, with T(10) equal to 1,023. T(n) = T(n/2) + 1 gives log base 2 of n plus 1, as in binary search, with T of a million equal to 20. T(n) = 2T(n/2) + n gives n log base 2 of n, as in merge sort merges, with T(256) equal to 2,048.',
      },
      {
        id: 'recall-induction',
        type: 'recall',
        title: 'Recall: which argument is a complete induction proof',
        item: { kind: 'question', id: 'sysdesign-modeling-010' },
      },
      {
        id: 'apply-recurrence-write',
        type: 'application',
        title: 'Application: counting recursive calls over layered roles',
        item: { kind: 'question', id: 'algorithms-complexity-003' },
      },
      {
        id: 'apply-recurrence-solve',
        type: 'application',
        title: 'Application: total merge cost of a recursive halving job',
        item: { kind: 'question', id: 'sysdesign-estimation-012' },
      },
      {
        id: 'apply-contract',
        type: 'application',
        title: 'Application: properties for splitting an amount by weights',
        item: { kind: 'question', id: 'testing-strategy-008' },
      },
      {
        id: 'apply-ledger-invariants',
        type: 'application',
        title: 'Application: which invariants a ledger enforces, and where',
        item: { kind: 'question', id: 'financial-ledger-004' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A loop is right if its invariant holds on entry, is preserved by each iteration, and with the exit condition gives the result, and if each iteration makes progress so it terminates.',
          'Induction needs a base case and a step. A step alone also “proves” false claims, and checking examples proves nothing for the unchecked cases.',
          'State preconditions and postconditions, and turn invariants into constraints, assertions or property-based tests.',
          'Read a recurrence off the code: number of calls, size of each, work outside. Unroll to find the cost per level and the number of levels.',
          'T(n−1) + c is linear, 2T(n−1) + 1 is exponential, T(n/2) + c is logarithmic and 2T(n/2) + n is n log n.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-induction',
        'apply-recurrence-write',
        'apply-recurrence-solve',
        'apply-contract',
        'apply-ledger-invariants',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation'],
      fingerprint: '3634b2d914341806',
      limitations:
        'Square-root trace (buggy and fixed), closed forms, the induction identity and the chunk postcondition run in Python 3.11. Not verified: induction and master-theorem statements were not checked against a source; the loop-invariant teaching supports induction only, the loop-invariants concept owns that objective.',
    },
  },
])
