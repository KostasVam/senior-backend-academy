import { defineLessons } from '../define'

/**
 * Algorithm-technique lessons of Part 4.1 (batch 6): binary search with loop invariants and
 * recursion, and greedy choice. Every practice step reuses an existing, mapped item.
 */
export default defineLessons([
  {
    id: 'dsa-search-invariants-and-recursion',
    title: 'Binary search, loop invariants and recursion',
    objectives: [
      { concept: 'searching-algorithms', objective: 'sa-linear-binary' },
      { concept: 'searching-algorithms', objective: 'sa-boundary' },
      { concept: 'searching-algorithms', objective: 'sa-predicate' },
      { concept: 'loop-invariants', objective: 'li-state' },
      { concept: 'loop-invariants', objective: 'li-argue' },
      { concept: 'recursion', objective: 'rec-base-stack' },
      { concept: 'recursion', objective: 'rec-iterate' },
      { concept: 'recursion', objective: 'rec-divide' },
      { concept: 'recursion', objective: 'rec-overlap' },
    ],
    level: 3,
    prerequisites: ['array', 'big-o-notation', 'linear-structures'],
    minutes: 55,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['array', 'big-o-notation', 'linear-structures'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: probes in a sorted index',
        items: [{ kind: 'question', id: 'algorithms-structures-006' }],
      },
      {
        id: 'search-explained',
        type: 'explanation',
        title: 'Binary search and the invariant that keeps it correct',
        depths: {
          refresher: [
            '- **Linear search** checks elements one by one: O(n), works on any data. **Binary search** needs a **sorted, randomly accessible** range and halves it each step: **O(log n)**, 30 probes for a billion keys.',
            '- Write it with a **half-open range** `[lo, hi)` and the **invariant**: everything left of `lo` is below the target, everything from `hi` onward is at or above it. When `a[mid] < target` set `lo = mid + 1`, otherwise `hi = mid`. At the end `lo == hi` is the first element at or after the target.',
            '- `lo = mid` instead of `mid + 1` never shrinks a range of size one: an **infinite loop**.',
            '- Binary search also works on any **monotone yes/no condition** over an answer range: the smallest feasible limit, the first bad build.',
          ].join('\n'),
          foundational: [
            '**Linear search** looks at elements in turn until it finds the target or runs out: O(n) comparisons, and it needs nothing from the data. It is the right tool for small or unsorted collections, and it is what hides inside `list.contains`, which is why a `contains` call inside a loop is quadratic.',
            '',
            '**Binary search** needs the data to be **sorted** and to allow **random access** (an array, not a linked list). It compares the target with the middle element and discards the half that cannot contain it, so the range halves every step and the number of probes is about log2 n: 30 for a billion elements, since 2^30 is just over a billion.',
            '',
            'Binary search is famous for being easy to get wrong. The reliable way to write it is to decide the **invariant** first. A **loop invariant** is a statement that holds before the loop, still holds after every iteration, and, together with the exit condition, gives the answer. For "the first position whose value is at least `t`" use a half-open range `[lo, hi)` and the invariant:',
            '',
            '- every element before `lo` is **less than** `t`;',
            '- every element from `hi` onwards is **at least** `t`.',
            '',
            'Start with `lo = 0` and `hi = n`: both parts are empty, so the invariant is true. In each iteration take `mid = (lo + hi) // 2` (in Java avoid overflow with `lo + (hi - lo) / 2`). If `a[mid] < t` then everything up to and including `mid` is less than `t`, so `lo = mid + 1` keeps the invariant. Otherwise everything from `mid` onwards is at least `t`, so `hi = mid` keeps it. The range `hi - lo` shrinks every time, so the loop **terminates**. When `lo == hi` the two parts meet, and `lo` is the first element at least `t` (it equals `n` if none is). The same code handles empty arrays, a target below or above everything, and duplicates (it returns the first of them).',
            '',
            'The classic bug is writing `lo = mid`, because it looks symmetrical with `hi = mid`. With `lo = 0` and `hi = 1`, `mid` is 0, and if `a[0] < t` the assignment changes nothing: the range never shrinks and the loop never ends. The invariant tells you why: `mid` itself is known to be too small, so it belongs to the left part, and `lo` must move past it.',
            '',
            '**Searching an answer instead of an array.** Suppose a predicate `ok(x)` is false for small values of `x` and true from some point on (it is **monotone**). Then the smallest `x` for which it is true can be found with the same loop, probing `ok(mid)` instead of `a[mid] < t`. Examples: the first build that fails a test, when every build after it also fails; the smallest batch limit such that the jobs fit in W workers, when a larger limit is never worse. The cost is the number of probes times the cost of one probe.',
            '',
            '**Common misconceptions.** (1) "Binary search needs a sorted array only for speed": it gives wrong answers on unsorted data. (2) "Just move lo or hi to mid": the update must exclude `mid` on the side where it is known not to be the answer, or the loop can stall. (3) "Binary search works on a linked list": reaching the middle costs O(n), so there is no gain.',
          ].join('\n'),
          production: [
            '- **Use the library:** `Arrays.binarySearch`, `Collections.binarySearch` and Python `bisect` exist; know what they return when the key is absent and for duplicates.',
            '- **Search on a predicate** finds the first failing release, the smallest sufficient capacity, or the first log line after a timestamp.',
            '- **Overflow:** compute the midpoint as `lo + (hi - lo) / 2` in languages with fixed-width integers.',
            '- **Test the edges:** empty input, one element, target below, above, equal to the first and the last, and duplicates.',
          ].join('\n'),
        },
      },
      {
        id: 'binary-search-example',
        type: 'worked-example',
        title: 'Worked example: the first element at or after 4',
        problem:
          'The sorted array is [2, 4, 4, 7, 9, 12, 15] and the target is 4. Find the index of the first element that is at least 4, and show why a version that sets `lo = mid` does not finish.',
        assumptions: [
          'The range is half-open: `lo = 0`, `hi = 7` (the length), and `mid = (lo + hi) // 2`.',
          'The invariant: elements before `lo` are less than 4, elements from `hi` onwards are at least 4.',
        ],
        steps: [
          {
            text: 'lo = 0, hi = 7, mid = 3: a[3] = 7, which is at least 4, so set `hi = 3`.',
            why: 'Everything from index 3 onwards is at least 4 (the array is sorted), so the second part of the invariant now starts at 3.',
            state: 'lo = 0 · hi = 3',
          },
          {
            text: 'lo = 0, hi = 3, mid = 1: a[1] = 4, which is at least 4, so set `hi = 1`.',
            why: 'Equal to the target counts as "at least", so the first element could be this one or an earlier one: the answer is at `hi` or left of it.',
            state: 'lo = 0 · hi = 1',
            learnerCompletes: true,
          },
          {
            text: 'lo = 0, hi = 1, mid = 0: a[0] = 2, which is less than 4, so set `lo = mid + 1 = 1`.',
            why: 'Element 0 and everything before it is less than 4, so it joins the left part, and `lo` moves past it.',
            state: 'lo = 1 · hi = 1',
          },
          {
            text: 'lo equals hi, so the loop ends and returns 1.',
            why: 'The left part (indexes below 1) is all less than 4 and the right part (index 1 onwards) is all at least 4, so index 1 is the first element at least 4, the first of the two 4s.',
            state: 'answer: 1',
          },
        ],
        result:
          'The answer is index 1, after three probes. For the target 5 the same code returns 3, for 16 it returns 7 (the length), for 1 it returns 0, and for an empty array it returns 0.',
        incorrectApproach: {
          approach: 'Writing `lo = mid` when `a[mid] < t`, to mirror `hi = mid`.',
          whyItFails:
            'With the array [2, 4], target 4, `lo = 0` and `hi = 1`, `mid` is 0 and a[0] < 4, so `lo = mid` leaves `lo` at 0: the range never shrinks and the loop runs for ever (a run of 20 iterations ended with `lo = 0`, `hi = 1`). The element at `mid` is known to be too small, so it must be excluded with `lo = mid + 1`.',
        },
        next: { kind: 'question', id: 'algorithms-structures-002' },
      },
      {
        id: 'guided-boundary',
        type: 'guided',
        title: 'Guided practice: the search that never returns',
        item: { kind: 'question', id: 'algorithms-structures-002' },
        support:
          'State the invariant in words first, then check each update against it. Ask which update keeps the invariant and still shrinks the range. Hints are available.',
      },
      {
        id: 'recursion-explained',
        type: 'explanation',
        title: 'Recursion: base case, stack depth, recurrences and repeated work',
        depths: {
          refresher: [
            '- A **recursion** needs a **base case** and a call on a **smaller** problem. Each active call holds a **stack frame**, so stack space is **O(depth)**. In CPython and HotSpot Java a tail-position call still keeps its frame.',
            '- Depth that comes from input (a chain of 300,000 nested categories) overflows the stack. Replace it with a **loop and an explicit stack** (push, pop, process, push children).',
            '- **Divide and conquer:** halving with constant work, `T(n) = T(n/2) + O(1)`, is **O(log n)**; two halves and a linear merge, `T(n) = 2T(n/2) + O(n)`, is **O(n log n)**.',
            '- If subproblems **overlap**, plain recursion repeats work, often exponentially (naive Fibonacci). **Memoize** and each subproblem is solved once.',
          ].join('\n'),
          foundational: [
            '**Recursion** solves a problem by calling the same function on a smaller instance. A correct recursion has two parts: a **base case** that answers directly (an empty list, a node without children), and a **recursive case** that reduces the problem so that it moves towards the base case. If the second part does not shrink the problem, the recursion never ends.',
            '',
            '**The stack.** Every active call has a **stack frame** holding its parameters and local variables, and the frames stay until the calls return. The memory used by the call stack is therefore proportional to the **depth** of the recursion: O(log n) for a recursion that halves, but O(n) for a walk down a chain. A thread has a limited stack, so depth that depends on input can end in `StackOverflowError` (or `RecursionError` in Python). Writing the call in tail position does not help in CPython (a design decision, explained by Guido van Rossum in his 2009 post on tail recursion elimination) or in HotSpot Java: a tail-recursive function with 10 million levels overflowed on both when run (JDK 17.0.15, Python 3.11.2 with 100,000 levels).',
            '',
            '**Recursion to iteration.** Any recursion can be turned into a loop by managing the stack yourself: push the starting item; while the stack is not empty, pop an item, process it, and push the items it leads to. The pending work lives on the heap, so the limit becomes memory, and the cost is the same order. For a tree walk, pushing children in reverse order reproduces the visiting order of the recursion. Choose recursion when the depth is small and the structure is naturally recursive, and a loop when the depth comes from data you do not control.',
            '',
            '**Divide and conquer** splits a problem into **independent** parts, solves each, and combines the results. Its cost is described by a **recurrence**. Binary search does constant work and recurses on one half: `T(n) = T(n/2) + O(1)`, which has log2 n levels and is O(log n). Merge sort recurses on two halves and merges in linear time: `T(n) = 2T(n/2) + O(n)`; each of the log2 n levels does O(n) work in total, so it is O(n log n).',
            '',
            '**Overlapping subproblems.** When the parts are *not* independent, plain recursion solves the same subproblem many times. Naive Fibonacci, `fib(n) = fib(n-1) + fib(n-2)`, calls `fib(30)` 2,692,537 times in total, though there are only 31 distinct values. A permission resolver that recurses into both parents of each role, over 21 layers of two roles, makes about two million calls for 42 roles. **Memoization** stores each result the first time and returns it afterwards: `fib(30)` then makes 59 calls (31 computations and 28 cache hits), linear in n. This is the basis of dynamic programming.',
            '',
            '**Common misconceptions.** (1) "A tail-recursive method runs in constant stack space": not in CPython or HotSpot Java, as a run on both shows. (2) "Recursion is always slower": the cost is the same order as the loop for a traversal; the risk is depth. (3) "Memoization helps any recursion": only when subproblems repeat; a chain has none. (4) "A bigger stack fixes it": it moves the limit.',
          ].join('\n'),
          production: [
            '- **Cap or flatten depth that comes from input:** nested JSON, directory trees, category and permission hierarchies, parsers. Either reject deeper input explicitly or traverse with an explicit stack.',
            '- **Look for hidden exponential recursion:** a recursive resolver that revisits shared ancestors; fix with a memo keyed by the node.',
            '- **Divide and conquer** underlies merge sort, binary search, and the parallel fork/join pattern; its depth is logarithmic, so recursion is safe there.',
          ].join('\n'),
        },
        simplifications: ['The master theorem is not stated; the recurrences are solved by counting levels.'],
      },
      {
        id: 'recall-recursion-stack',
        type: 'recall',
        title: 'Recall: stack space of a recursive walk',
        item: { kind: 'question', id: 'algorithms-complexity-005' },
      },
      {
        id: 'apply-iterate',
        type: 'application',
        title: 'Application: a recursion that overflows the stack',
        item: { kind: 'question', id: 'algorithms-complexity-015' },
      },
      {
        id: 'apply-overlap',
        type: 'application',
        title: 'Application: counting the calls of a repeated recursion',
        item: { kind: 'question', id: 'algorithms-complexity-003' },
      },
      {
        id: 'apply-invariant',
        type: 'application',
        title: 'Application: the update that breaks the invariant',
        item: { kind: 'question', id: 'algorithms-patterns-007' },
      },
      {
        id: 'apply-predicate',
        type: 'application',
        title: 'Application: binary search over a batch limit',
        item: { kind: 'question', id: 'algorithms-patterns-005' },
      },
      {
        id: 'transfer-first-bad',
        type: 'transfer',
        title: 'Transfer: finding the first bad build',
        item: { kind: 'exercise', id: 'exercise-py-first-bad-build' },
        shift:
          'There is no array to search: the sorted data is an implicit sequence of builds, and each probe is an expensive check that must be minimised, not a comparison.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Linear search is O(n) on any data; binary search is O(log n) on sorted, randomly accessible data: 30 probes for a billion keys.',
          'Write binary search from its invariant with a half-open range: `lo = mid + 1` or `hi = mid`, never `lo = mid`.',
          'A loop argument has three parts: the invariant is true at the start, each iteration preserves it, and it gives the answer at exit; add a quantity that shrinks to show termination.',
          'Recursion needs a base case and shrinking input; stack space is its depth, and tail position does not save the frame in CPython or HotSpot Java: use an explicit stack when depth comes from input.',
          'Halving gives O(log n), two halves plus a linear merge gives O(n log n); overlapping subproblems need memoization.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-recursion-stack', 'apply-iterate', 'apply-overlap', 'apply-predicate', 'transfer-first-bad'],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: lower-bound trace, stalled loop, Fibonacci call counts (2,692,537 and 59), stack overflow of a 300,000 chain on JDK 17.0.15, tail-form overflow on JDK 17 and Python 3.11, Guido van Rossum post. Not verified: JLS or JVMS tail-call statements, Arrays.binarySearch and bisect return values, production bullets.',
      fingerprint: '2085ae9c80994d23',
    },
  },
  {
    id: 'dsa-greedy-choice',
    title: 'Greedy algorithms: when the local choice is enough',
    objectives: [
      { concept: 'greedy-algorithms', objective: 'gr-apply' },
      { concept: 'greedy-algorithms', objective: 'gr-verify' },
    ],
    level: 3,
    prerequisites: ['sorting-algorithms'],
    minutes: 30,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['sorting-algorithms'],
      },
      {
        id: 'greedy-explained',
        type: 'explanation',
        title: 'Greedy choice, interval merging and the counterexample test',
        depths: {
          refresher: [
            '- A **greedy** algorithm takes the best immediate choice at each step and never revisits it. It is optimal only if the problem has the **greedy-choice property**; for other problems it can be suboptimal.',
            '- **Merging overlapping intervals:** sort by start, sweep once, and extend the current interval with `max(end, next_end)`. Cost: O(n log n), dominated by the sort.',
            '- **Counterexample test:** try small inputs. Coin values {1, 3, 4} and amount 6: greedy takes 4 + 1 + 1 (3 coins) but 3 + 3 (2 coins) is better. Then use dynamic programming.',
            '- For canonical systems such as {1, 5, 10, 25} greedy is optimal.',
          ].join('\n'),
          foundational: [
            'A **greedy algorithm** builds a solution step by step, each time taking the choice that looks best right now and never undoing it. When it works it is simple and fast, usually a sort followed by one pass. The difficulty is that it does not always work: the NIST definition says that greedy algorithms find the globally optimal solution for some optimization problems, but may find less-than-optimal solutions for other instances.',
            '',
            '**A case where it works: merging intervals.** Given maintenance windows as `(start, end)` pairs, produce the minimal list of non-overlapping windows covering the same time. Sort the windows by start. Keep a current window. For each next window, if it starts at or before the current end, it overlaps: extend the end to the **larger** of the two ends. Otherwise start a new current window. The local choice (merge if it overlaps) is never wrong because, after sorting, no later window can start before the current one. Cost: O(n log n) for the sort and O(n) for the sweep. The classic bug is writing `end = next_end` instead of `end = max(end, next_end)`: a window contained in the current one then shrinks it.',
            '',
            '**A case where it fails: coin change.** To pay an amount with the fewest coins, the greedy rule is to take the largest coin that fits. With coins {1, 5, 10, 25} it is optimal: 63 takes 6 coins by greedy and by dynamic programming. With coins {1, 3, 4} it fails: for 6, greedy takes 4 + 1 + 1 (three coins) but 3 + 3 (two coins) is better, because taking the 4 early rules out the better combination.',
            '',
            '**How to decide.** Before relying on a greedy rule:',
            '',
            '1. **Look for a counterexample** on small inputs, by hand or by comparing with brute force or dynamic programming on random small cases. One counterexample is enough to reject the rule.',
            '2. **Look for an exchange argument**: take any optimal solution that does not make the greedy choice, and show you can swap in the greedy choice without making it worse. Then the greedy choice is part of some optimal solution, and the argument repeats on what remains. Merging after sorting by start satisfies it.',
            '3. If neither works, fall back to **dynamic programming**, which considers all choices through overlapping subproblems.',
            '',
            '**Common misconceptions.** (1) "If greedy gives the right answer on the examples, it is correct": the examples may be canonical. (2) "Greedy is just a faster dynamic programming": it is a different claim, that the local choice is safe, which must be justified. (3) "Sorting is optional": the sort is what makes the local choice safe.',
          ].join('\n'),
          production: [
            '- **Scheduling and packing:** interval merging, assigning meetings to rooms, job packing by a feasibility check are greedy after sorting.',
            '- **Check the rule against a brute-force or DP oracle** in a test on random small inputs; it is a cheap, strong test.',
            '- **Business rules that look greedy** (apply the biggest discount first, use the cheapest carrier first) deserve the counterexample test: the result can depend on the order.',
          ].join('\n'),
        },
      },
      {
        id: 'greedy-vs-dp-example',
        type: 'worked-example',
        title: 'Worked example: coin change with greedy and with a table',
        problem:
          'Pay 6 with the fewest coins from {1, 3, 4}. Compare the greedy rule (largest coin that fits) with a bottom-up table `best[a]` for a = 0 to 6.',
        assumptions: [
          'Coins can be used any number of times.',
          '`best[a]` is the fewest coins for the amount a, and `best[0] = 0`.',
        ],
        steps: [
          {
            text: 'Greedy: the largest coin at most 6 is 4, leaving 2; the largest coin at most 2 is 1, leaving 1; then 1. Total: 4 + 1 + 1 = 3 coins.',
            why: 'The rule never reconsiders, so having taken 4 it cannot use 3 + 3.',
            state: 'greedy: 3 coins',
          },
          {
            text: 'Table: best[1] = 1, best[2] = 2, best[3] = 1 (coin 3), best[4] = 1 (coin 4). For best[5], try each coin: 1 + best[4] = 2, 3 + best[2]: 1 + 2 = 3, 4 + best[1]: 1 + 1 = 2. So best[5] = 2.',
            why: 'Each cell is one plus the best of the amount left after taking a coin, minimised over the coins: the recurrence of the problem.',
            state: 'best: 0, 1, 2, 1, 1, 2',
          },
          {
            text: 'Compute best[6]: coin 1 gives 1 + best[5] = 3; coin 3 gives 1 + best[3] = 2; coin 4 gives 1 + best[2] = 3. So best[6] = 2.',
            why: 'The cell for 6 considers the coin 3, which greedy had already thrown away by taking 4.',
            state: 'best[6] = 2',
            learnerCompletes: true,
          },
        ],
        result:
          'The table says 2 coins (3 + 3); greedy says 3 coins (4 + 1 + 1). The greedy rule is wrong for {1, 3, 4}, and the table is right at a cost of amount times coins.',
        incorrectApproach: {
          approach:
            'Concluding that greedy coin change is correct because it gave the optimal answer for 63 with the coins {1, 5, 10, 25}.',
          whyItFails:
            'That coin system is canonical, so greedy happens to be optimal. A rule must hold for every input of the problem, and a single counterexample such as 6 with {1, 3, 4} breaks it.',
        },
        next: { kind: 'question', id: 'algorithms-patterns-007' },
      },
      {
        id: 'guided-merge-windows',
        type: 'guided',
        title: 'Guided practice: merging maintenance windows',
        item: { kind: 'question', id: 'algorithms-patterns-007' },
        support:
          'Trace the sorted windows through the loop and compare what the end of the current window becomes with what it should be. Hints are available.',
      },
      {
        id: 'apply-merge-intervals',
        type: 'application',
        title: 'Application: write the interval merge',
        item: { kind: 'exercise', id: 'exercise-py-merge-intervals' },
      },
      {
        id: 'transfer-vouchers',
        type: 'transfer',
        title: 'Transfer: vouchers instead of coins',
        item: { kind: 'question', id: 'algorithms-patterns-008' },
        shift:
          'The coins are voucher values in a rewards service, and you must decide which of two implementations is correct for which inputs, instead of being told which rule to use.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Greedy takes the best local choice and never revisits it; it is optimal only when the greedy-choice property holds.',
          'Merging intervals: sort by start, sweep once, extend with max of the ends; O(n log n) because of the sort.',
          'Reject a greedy rule with one counterexample on small input; justify it with an exchange argument; otherwise use dynamic programming.',
          'Coin change is greedy-safe for {1, 5, 10, 25} but not for {1, 3, 4}.',
        ],
      },
    ],
    completion: { attempt: ['apply-merge-intervals', 'transfer-vouchers'] },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      limitations:
        'Checked: interval merge and coin results ({1,3,4} greedy 3 against table 2; {1,5,10,25} for 63 both 6) run in Python 3.11; NIST greedy definition. Not verified: the exchange-argument wording is textbook, not sourced; scheduling and business-rule remarks in the production list are judgement.',
      fingerprint: 'a4d0337825c63f32',
    },
  },
])
