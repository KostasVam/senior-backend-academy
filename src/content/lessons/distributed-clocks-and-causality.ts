import { defineLessons } from '../define'

/**
 * Physical, Lamport and vector clocks: what each can say about the order of two events.
 * The history in the diagram is the one the vector-clock exercise uses; every vector was
 * computed by the exercise's setup code and checked by hand.
 */
export default defineLessons([
  {
    id: 'distributed-clocks-and-causality',
    title: 'Clocks and causality: physical time, Lamport clocks and vector clocks',
    objectives: [
      { concept: 'coordination-basics', objective: 'co-clocks' },
      { concept: 'coordination-basics', objective: 'co-vector-clocks' },
    ],
    level: 3,
    prerequisites: ['replication'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['replication'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: a Lamport clock implementation',
        items: [{ kind: 'question', id: 'distsys-consensus-005' }],
      },
      {
        id: 'clocks-explained',
        type: 'explanation',
        title: 'Three clocks and what each can tell you',
        depths: {
          refresher: [
            '- **Happened-before** (Lamport 1978): `a → b` if `a` comes before `b` in one process, or `a` sends a message that `b` receives, or by transitivity. Events with neither `a → b` nor `b → a` are **concurrent**.',
            '- **Physical timestamps** from different machines differ by clock skew; they can order causally related events backwards and always order concurrent events, hiding the conflict.',
            '- **Lamport clock**: one counter; increment per event, on receive take the maximum and increment. If `a → b` then `L(a) < L(b)`, but not the converse.',
            '- **Vector clock** (Fidge 1988, Mattern 1989): one counter per node; on receive take the element-wise maximum and increment your own entry. `a → b` if and only if `V(a) < V(b)`; incomparable vectors mean concurrent.',
          ].join('\n'),
          foundational: [
            'Two replicas accept writes for the same key. Which write is newer? On one machine the answer is the order in which they happened. Across machines there is no shared clock, and the useful question is different: **could one write have known about the other?** If replica B received A\'s write before writing, B\'s write is a deliberate update of A\'s. If neither saw the other, the writes are **concurrent**, and choosing one silently loses the other.',
            '',
            'Three kinds of clock answer that question to different degrees:',
            '',
            '- **Physical time.** Each machine stamps events with its own wall clock. Clocks drift and are corrected in steps; a few milliseconds of skew is normal, and much more happens. A later write can carry an earlier timestamp. Worse, two concurrent writes always get some order, so "last write wins" discards one without anyone noticing.',
            '- **Lamport clocks.** A single counter per process: increase it at every event, send it with every message, and on receipt set it above both your own value and the received one. If one event causally precedes another, its counter is smaller. The reverse does not hold: a smaller counter does not mean "happened before", so a Lamport clock cannot tell you that two writes are concurrent. Breaking ties by process id gives a total order that is consistent with causality, which is enough for some algorithms but still hides conflicts.',
            '- **Vector clocks.** One counter per node. A node increments its own entry at each event and sends its whole vector; on receipt it takes the larger value of each entry and then increments its own. Comparing two vectors entry by entry tells you exactly whether one event happened before the other or whether they are concurrent.',
          ].join('\n'),
          mechanism: [
            '**Lamport\'s rules** (1978). IR1: a process increments its clock between any two successive events. IR2: a message carries the sender\'s clock `Tm`; on receipt the process sets its clock greater than or equal to its present value and greater than `Tm`. Together they guarantee the **clock condition**: if `a → b` then `C(a) < C(b)`. Lamport notes that the converse cannot be expected, because concurrent events would then have to occur at the same time.',
            '',
            '**Vector time** (Mattern 1989; Fidge 1988 independently). Each process `i` keeps a vector `V`. It increments `V[i]` at each event, piggybacks `V` on each message, and on receipt sets `V` to the component-wise maximum of its own vector and the received one (Mattern ticks before merging; the result is the same, because no message carries a larger entry for the receiver than its own). Comparison: `u ≤ v` if every component of `u` is at most the one in `v`; `u < v` if `u ≤ v` and `u ≠ v`; `u ∥ v` (concurrent) if neither `u < v` nor `v < u`. Mattern shows (Theorem 10) that `e → f` exactly when `V(e) < V(f)`, and `e ∥ f` exactly when their vectors are incomparable.',
            '',
            '**Missing entries.** Implementations store vectors as maps and treat a missing node as 0. A comparison must look at the union of both maps\' nodes: `{A: 1}` is before `{A: 1, B: 1}`, not equal to it.',
            '',
            '**Conflict detection.** A replicated store keeps, for each key, the versions whose clocks no other version dominates. One survivor means the history was linear. Several survivors are **siblings**: concurrent writes that the application must reconcile, as Dynamo returns them to the client.',
          ].join('\n'),
          production: [
            '- **Do not order writes from different machines by wall-clock time** when losing a write matters. Use a version number checked on write (optimistic concurrency) for a single authority, or vector clocks or version vectors when several replicas accept writes.',
            '- **Last-write-wins is a policy, not a fact.** If you choose it, accept that concurrent writes are silently dropped and that skew can drop a write that was in fact later.',
            '- **Vector size grows with writers.** Use one entry per replica, not per client, and prune with care: pruning can turn "before" into "concurrent" or the reverse.',
            '- **Siblings need a merge rule:** a union for a cart, a user decision for a document, a CRDT where the data type allows it.',
          ].join('\n'),
        },
        simplifications: [
          'Hybrid logical clocks and TrueTime-style bounded uncertainty are left out.',
          'Version vectors (per replica) and vector clocks (per process event) are treated as the same structure.',
        ],
      },
      {
        id: 'history-table',
        type: 'diagram',
        title: 'One history, three processes, every vector',
        purpose:
          'Notice that a3 has the largest count for A, yet a3 and b2 are concurrent: B knows A only up to a2. Compare the rows by entry, not by sum.',
        exhibit: {
          id: 'vector-history',
          kind: 'table',
          title: 'Processes A, B and C; m1 goes from a2 to b2, m2 from b3 to c2',
          columns: ['Event', 'Process', 'What happens', 'Vector clock', 'Lamport clock'],
          rows: [
            ['a1', 'A', 'local event', '{A: 1}', '1'],
            ['a2', 'A', 'sends m1', '{A: 2}', '2'],
            ['b1', 'B', 'local event', '{B: 1}', '1'],
            ['b2', 'B', 'receives m1', '{A: 2, B: 2}', '3'],
            ['c1', 'C', 'local event', '{C: 1}', '1'],
            ['b3', 'B', 'sends m2', '{A: 2, B: 3}', '4'],
            ['c2', 'C', 'receives m2', '{A: 2, B: 3, C: 2}', '5'],
            ['a3', 'A', 'local event', '{A: 3}', '3'],
          ],
          caption:
            'Lamport clocks: a3 and b2 both have 3, and c1 (1) is smaller than a2 (2) although they are concurrent. Vector clocks: a1 is before b2, c2 is after a2, and c1 is concurrent with a2.',
        },
        alt: 'A table of eight events. a1 at A has vector {A: 1} and Lamport 1. a2 at A sends m1 with {A: 2}, Lamport 2. b1 at B has {B: 1}, Lamport 1. b2 at B receives m1 and has {A: 2, B: 2}, Lamport 3. c1 at C has {C: 1}, Lamport 1. b3 at B sends m2 with {A: 2, B: 3}, Lamport 4. c2 at C receives m2 and has {A: 2, B: 3, C: 2}, Lamport 5. a3 at A has {A: 3}, Lamport 3. The caption notes that Lamport values cannot show concurrency, while comparing vectors shows a1 before b2, c2 after a2 and c1 concurrent with a2.',
      },
      {
        id: 'worked-conflict',
        type: 'worked-example',
        title: 'Worked example: two cart writes and a wall-clock trap',
        problem:
          'Replica A holds cart version `x` with clock `{A: 2, B: 1}`. Replica C holds version `y` with clock `{A: 1, C: 1}` and a wall-clock timestamp 40 ms later than `x`. An old version `old` has `{A: 1}`. Which versions must the store keep, and what does last-write-wins by timestamp do?',
        assumptions: [
          'Clocks are maps; a missing node counts as 0.',
          'The replicas\' wall clocks may differ by up to 100 ms.',
          'Fictional store and data.',
        ],
        steps: [
          {
            text: 'Compare `old` with `x`: every entry of `{A: 1}` is at most the entry in `{A: 2, B: 1}`, and they differ, so `old` is before `x`.',
            why: 'A version that another version happened after is superseded and can be dropped safely.',
            state: 'old → x',
          },
          {
            text: 'Compare `x` with `y`: A is 2 against 1, but C is 0 against 1. Neither vector is at most the other.',
            why: 'Incomparable vectors mean neither write saw the other: they are concurrent.',
            state: 'x ∥ y',
          },
          {
            text: 'Keep the versions that nothing supersedes. Which values survive, and what should the client do with them?',
            why: 'This is conflict detection: the store must not choose silently between concurrent writes.',
            learnerCompletes: true,
            state: 'x and y survive as siblings; old is dropped. The client merges them, for a cart usually the union of items, and writes back a version whose clock dominates both, such as {A: 2, B: 1, C: 1} plus its own increment.',
          },
          {
            text: 'Apply last-write-wins by wall clock instead: `y` is 40 ms later, so `x` is discarded.',
            why: 'The timestamps differ by less than the possible skew, and the writes are concurrent anyway, so the timestamp order is meaningless. A write is lost and nobody is told.',
            state: 'LWW keeps y only; the items added in x are lost',
          },
        ],
        result:
          'The vectors show that `old` is superseded and that `x` and `y` are concurrent, so both must be kept and reconciled. A wall-clock rule picks `y` because of 40 ms that are within the skew, and a Lamport-style rule would also pick one of them, so both lose data that the vector clocks preserve.',
        incorrectApproach: {
          approach: 'Compare the sums of the vector entries: `x` sums to 3 and `y` to 2, so `x` is newer.',
          whyItFails:
            'A sum is a scalar clock: it orders everything and therefore cannot represent concurrency. `y` contains a write from C that `x` has never seen; dropping `y` loses it.',
        },
      },
      {
        id: 'apply-vector-clocks',
        type: 'application',
        title: 'Application: implement merge, compare and conflict detection',
        item: { kind: 'exercise', id: 'exercise-py-vector-clocks' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Happened-before is about what could have influenced what; events neither of which could influence the other are concurrent.',
          'Wall-clock timestamps from different machines can order related events backwards and always hide concurrency.',
          'A Lamport clock guarantees that a → b implies L(a) < L(b), not the converse, so it cannot detect concurrent writes.',
          'A vector clock captures causality exactly: compare entry by entry over the union of nodes; incomparable means concurrent.',
          'Conflict detection keeps every version that no other version dominates; several survivors are siblings to reconcile, not to discard.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'apply-vector-clocks'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '0107b95c96dc9aa3',
    },
  },
])
