import { defineLessons } from '../define'

/**
 * Part 4.1: how a CPU overlaps instructions (pipelines, branch prediction) and how several cores
 * share memory (coherence, reordering, Amdahl's law). Practice reuses existing mapped items.
 * The CPI model is a deliberate simplification, stated as such.
 */
export default defineLessons([
  {
    id: 'hardware-pipelines-and-cores',
    title: 'Pipelines, branch prediction, multicore scaling and memory ordering',
    objectives: [
      { concept: 'cpu-pipelines', objective: 'pipe-overlap' },
      { concept: 'cpu-pipelines', objective: 'pipe-branch' },
      { concept: 'multicore-memory-ordering', objective: 'mc-scaling' },
      { concept: 'multicore-memory-ordering', objective: 'mc-ordering' },
    ],
    level: 3,
    prerequisites: ['memory-hierarchy'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['memory-hierarchy'],
      },
      {
        id: 'pipeline-explained',
        type: 'explanation',
        title: 'Pipelines, stalls and branch prediction',
        depths: {
          refresher: [
            '- A CPU splits an instruction into **stages** (fetch, decode, execute, memory access, write back) and overlaps the stages of consecutive instructions, like an assembly line. With *k* stages and *n* independent instructions the total is *k* + *n* − 1 cycles, not *k* × *n*.',
            '- Pipelining raises **throughput** (about one instruction per cycle) but not the **latency** of one instruction.',
            '- The pipeline **stalls** when an instruction needs a result that is not ready (data hazard), when the next instruction depends on an unresolved branch (control hazard), or when data is missing from the cache.',
            '- The CPU **predicts** branches and speculates. A wrong guess flushes the speculative work, costing roughly 10 to 20 cycles. A branch with a random outcome is therefore expensive, and the same loop on data that makes the branch predictable is much cheaper.',
          ].join('\n'),
          foundational: [
            'Executing one instruction takes several steps: **fetch** it, **decode** it, **execute** it, access memory if needed and **write back** the result. A simple processor does them one instruction at a time. A **pipelined** processor keeps all the stages busy: while one instruction executes, the next is being decoded and the one after is being fetched, like cars on an assembly line.',
            '',
            'For a *k*-stage pipeline and *n* independent instructions with no stalls, the first instruction needs *k* cycles to get through, and after that one instruction finishes each cycle: *k* + *n* − 1 cycles in total. With 4 stages and 200 instructions that is 203 cycles, against 800 without overlap, a speedup of 3.9, close to the number of stages. Pipelining improves **throughput** (instructions completed per cycle). It does not make one instruction faster: its **latency** stays at *k* cycles or a little more.',
            '',
            'Reality falls short of one instruction per cycle because of **hazards**:',
            '',
            '- **Data hazard**: an instruction needs a value that an earlier one has not produced yet. The hardware forwards results where it can and otherwise stalls, leaving an empty slot (a *bubble*).',
            '- **Control hazard**: after a conditional branch the CPU does not yet know which instruction comes next.',
            '- **Memory stall**: a load that misses the caches waits for main memory, hundreds of cycles.',
            '',
            '**Branch prediction.** Rather than wait, the CPU **guesses** the branch outcome from its history and speculatively executes down the guessed path. A correct guess costs nothing. A wrong one means the speculative instructions are discarded (a **flush**) and the pipeline restarts from the right path, a penalty of roughly 10 to 20 cycles on modern processors. Loop branches, which are taken many times in a row, and branches that depend on a pattern are predicted well. A branch whose outcome is effectively random, such as `if (x is even)` over random data, is predicted correctly about half the time.',
            '',
            'A **simplified cost model**: cycles per instruction ≈ 1 + (fraction of instructions that are branches) × (misprediction rate) × (penalty). With 25% branches and a 14-cycle penalty, an unpredictable branch (50% mispredicted) gives 1 + 0.25 × 0.5 × 14 = 2.75 cycles per instruction, and a predictable one (2% mispredicted) gives 1.07: the same instructions run about 2.6 times slower. Real processors also overlap independent instructions out of order and run several per cycle, so the figures are indicative, not measurements.',
            '',
            '**Common misconceptions.** Believing a longer pipeline makes each instruction faster; believing that a loop that does the same operations on any data takes the same time; believing CPU utilisation shows how much work gets done (a stalled core is still “busy”).',
          ].join('\n'),
          production: [
            '- Hot loops with data-dependent branches (parsing, filtering, validation, comparators) can run much faster when the data is partitioned or sorted so that the branch becomes predictable.',
            '- Compilers and JITs sometimes remove the branch with a conditional move, which erases the effect. Measure with realistic data, not constant or pre-sorted input.',
            '- Instructions per cycle and branch-miss counters (for example from `perf stat` on Linux) show stalls that CPU percentage hides.',
          ].join('\n'),
        },
        simplifications: [
          'Out-of-order execution, superscalar issue and the structure of predictors are described only as ideas.',
          'The cost model ignores overlap with other work, so it overstates the loss on processors that hide part of the flush.',
        ],
      },
      {
        id: 'worked-amdahl',
        type: 'worked-example',
        title: 'Worked example: how much do more cores help?',
        problem:
          'A batch job spends 90% of its single-core time in work that can be split across cores and 10% in a part that must run on one core. What speedup do 8, 16 and 64 cores give at best, and what parallel fraction would be needed for 8x on 16 cores?',
        assumptions: [
          'Amdahl’s law: speedup = 1 / ((1 − p) + p / s), with p the parallel fraction and s the number of cores.',
          'No overhead for coordination and perfect splitting of the parallel part, so the results are upper bounds.',
        ],
        steps: [
          {
            text: 'Write the serial fraction: 1 − p = 0.10.',
            why: 'The serial part is not sped up by extra cores, so it sets the ceiling.',
          },
          {
            text: 'Compute the speedup for 8 cores: 1 / (0.10 + 0.90 / 8) = 1 / 0.2125 = 4.71. For 16 cores: 1 / (0.10 + 0.05625) = 6.4. For 64 cores: 1 / (0.10 + 0.0140625) = 8.77.',
            why: 'Each doubling of cores gives less. Cores 8 to 64 are eight times the hardware for less than twice the speed.',
            state: '8 cores: 4.71x · 16 cores: 6.4x · 64 cores: 8.77x',
          },
          {
            text: 'Find the limit with unlimited cores: the parallel part takes no time, so the speedup is 1 / 0.10 = 10x.',
            why: 'This is the hard ceiling set by the serial fraction.',
          },
          {
            text: 'Solve for p with 16 cores and a target of 8x: 1 / ((1 − p) + p / 16) = 8, so (1 − p) + p / 16 = 0.125, which gives p = 0.875 × 16 / 15 = 0.9333.',
            why: 'It shows how demanding a target is: only about 6.7% of the work may stay serial.',
            learnerCompletes: true,
            state: 'p ≥ 93.3% parallel',
          },
        ],
        result:
          'The job reaches at best 4.71x on 8 cores, 6.4x on 16 and 8.77x on 64, and never more than 10x. Getting 8x on 16 cores needs a parallel fraction of about 93.3%. Real jobs do worse, because coordination adds serial work.',
        incorrectApproach: {
          approach:
            'Expecting 16 cores to give 16 times the throughput, or sizing the number of cores from the parallel part alone.',
          whyItFails:
            'The serial 10% takes the same time however many cores exist, so it dominates as cores grow. A shared lock, a hot counter or a single-threaded stage is exactly such a serial part.',
        },
        next: { kind: 'question', id: 'concurrency-locks-008' },
      },
      {
        id: 'cores-explained',
        type: 'explanation',
        title: 'Cores, shared caches and memory ordering',
        depths: {
          refresher: [
            '- A **multicore** processor runs several instruction streams at once. Each core has its own L1 and usually L2 cache; the L3 is typically shared. Caches are kept **coherent**: a core must own a cache line to write it, so a line used by several cores moves between them.',
            '- **Amdahl’s law**: with parallel fraction *p* on *s* cores the best speedup is 1 / ((1 − p) + *p*/*s*); the serial fraction sets the ceiling (95% parallel cannot beat 20×). A hot lock or counter is serial work.',
            '- Compilers and CPUs **reorder** memory operations, and each core **buffers** its writes, so another core may see them late or in a different order. Without synchronisation, a reader can see a flag set but the data it guards still old.',
            '- **Barriers** restore order. In Java, `volatile` writes and reads, locks and atomics create *happens-before* edges: what the writer did before a volatile write is visible to a reader that sees it.',
          ].join('\n'),
          foundational: [
            'A modern server CPU has several **cores**, each able to run its own thread, usually sharing memory. Each core has a small private cache (L1, often L2) and a larger cache shared by several cores. Caches are kept **coherent** by hardware: a core that wants to write a line must first become its only owner, and it invalidates the copies in other cores. As a result, a variable that many cores write, such as a shared counter or a lock word, bounces between the cores’ caches, and each hand-over costs far more than a normal write. That is why one `AtomicLong` incremented by 64 threads scales badly, and why `LongAdder` spreads the updates over several cells that are summed on read.',
            '',
            '**Amdahl’s law** bounds what extra cores can do. If a fraction *p* of the work can be split across *s* cores and the rest cannot, the speedup is at most 1 / ((1 − *p*) + *p*/*s*). With *p* = 0.95 the limit is 20, even with unlimited cores. Anything serialised, such as a critical section behind a global lock or a single-threaded stage, belongs to the serial fraction. Striping a lock into 16 stripes shrinks that fraction and lifts the ceiling, which is the reasoning behind concurrent hash maps.',
            '',
            '**Memory ordering.** Programmers expect that when thread A writes `data` and then `ready`, thread B that sees `ready` also sees `data`. Hardware and compilers do not promise that. A core keeps writes in a **store buffer** before they reach the cache, so its writes can become visible to others later than it executed them; compilers and CPUs may also reorder independent operations. Coherence concerns accesses to a single location; the order in which writes to *different* locations become visible to other cores is what barriers control. The Linux kernel documentation states that a CPU may perform memory operations in any order it likes within the limits of dependencies, and that stores need not be perceived by another CPU in the order they were made.',
            '',
            '**Barriers** (fences) are instructions that stop certain reorderings: they impose an order on the operations before and after them. Few programs use them directly. High-level languages offer them as synchronisation. In Java, the memory model defines **happens-before**: an unlock of a monitor happens-before every later lock of the same monitor, and a write to a `volatile` field happens-before every later read of that field, and what the writing thread did earlier is then visible to the reading thread. Without such an edge, two conflicting accesses form a **data race** and any outcome the model allows can occur. A classic consequence: double-checked locking without `volatile` can publish a reference to an object whose fields the reader still sees unset.',
            '',
            '**Common misconceptions.** Believing that threads writing different variables cannot slow each other (they can, on one line); believing that running more threads always shortens the job; believing that a plain field written before a flag is visible once the flag is seen; believing synchronising on *different* locks orders the accesses.',
          ].join('\n'),
          production: [
            '- Reduce the serial part before adding cores: stripe or remove global locks, shard hot counters, batch work.',
            '- Publish shared state through `volatile`, a lock, an atomic or a thread-safe collection. Never through a plain field and a plain flag.',
            '- Treat a data race as a bug even if tests pass on your hardware: the Java memory model, not your processor, defines what a racy program may do, and another processor or a newer JIT may expose the race.',
            '- Size thread pools from the cores the container really gets, not from the host.',
          ].join('\n'),
        },
        simplifications: [
          'Cache coherence protocols (MESI and its relatives), memory consistency models of specific processors and the C++ memory model are not described.',
          'Store buffers and reordering are described as causes; the Java Memory Model, not the hardware, is the contract that Java programs rely on.',
        ],
      },
      {
        id: 'message-passing-table',
        type: 'diagram',
        title: 'What a reader can see when a flag guards some data',
        purpose:
          'Notice that without synchronisation the table has a row that looks impossible in program order: ready is seen as true while data is still 0. Making `ready` volatile removes exactly that row.',
        exhibit: {
          id: 'message-passing',
          kind: 'table',
          title: 'Thread A: data = 42; ready = true. Thread B: if (ready) read data.',
          columns: ['What B sees', 'Plain fields (data race)', '`ready` is volatile'],
          rows: [
            ['ready is false', 'possible', 'possible'],
            ['ready is true and data is 42', 'possible', 'possible, and the only outcome when ready is seen as true'],
            [
              'ready is true and data is 0',
              'allowed by the memory model',
              'not allowed: the write to data happens-before the read of data',
            ],
          ],
          caption: 'Based on the happens-before rule for volatile fields in JLS 17.4.5.',
        },
        alt: 'A table of what thread B can see. When ready is false: possible with plain fields and possible with a volatile ready. When ready is true and data is 42: possible in both cases, and with a volatile flag it is the only outcome when ready is seen as true. When ready is true but data is still 0: allowed by the memory model for plain fields because of a data race, and not allowed when ready is volatile, because the write to data happens before the volatile write that B reads.',
      },
      {
        id: 'recall-pipeline-cycles',
        type: 'recall',
        title: 'Recall: cycles for a stream of instructions in a pipeline',
        item: { kind: 'question', id: 'sysdesign-scaling-009' },
      },
      {
        id: 'apply-amdahl',
        type: 'application',
        title: 'Application: throughput ceiling after splitting a global lock',
        item: { kind: 'question', id: 'concurrency-locks-008' },
      },
      {
        id: 'apply-hot-counters',
        type: 'application',
        title: 'Application: choosing counters for a hot statistic and a sequence',
        item: { kind: 'question', id: 'concurrency-locks-003' },
      },
      {
        id: 'apply-visibility',
        type: 'application',
        title: 'Application: visibility through two different monitors',
        item: { kind: 'question', id: 'concurrency-jmm-005' },
      },
      {
        id: 'apply-publication',
        type: 'application',
        title: 'Application: lazy initialisation with double-checked locking',
        item: { kind: 'question', id: 'concurrency-jmm-001' },
      },
      {
        id: 'apply-branch-sorted',
        type: 'application',
        title: 'Application: why the same loop runs faster on sorted data',
        item: { kind: 'question', id: 'sysdesign-scaling-010' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A k-stage pipeline finishes n independent instructions in k + n − 1 cycles: higher throughput, same latency per instruction.',
          'Stalls come from data dependencies, branches and cache misses. A mispredicted branch flushes about 10 to 20 cycles of work, so unpredictable branches in hot loops are costly.',
          'Amdahl’s law: speedup is at most 1 / ((1 − p) + p/s); the serial fraction, including hot locks and counters, sets the ceiling.',
          'A cache line moves between cores to be written, so shared hot variables scale badly; spread them across cells or lines.',
          'Cores buffer and reorder writes. Only synchronisation (volatile, locks, atomics) guarantees that a reader that sees a flag also sees the data written before it.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-pipeline-cycles',
        'apply-amdahl',
        'apply-hot-counters',
        'apply-visibility',
        'apply-publication',
        'apply-branch-sorted',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation'],
      fingerprint: 'cd558eabde7c1add',
      limitations:
        'Pipeline, 10 to 20 cycle penalty and Amdahl statements checked against Wikipedia and run in Python 3.11; reordering and per-variable coherence against the Linux memory-barriers page (first 100,000 chars); JLS 17.4.5 fetched. Not verified: store buffers, LongAdder and the CPI model are general or simplified; no vendor manual.',
    },
  },
])
