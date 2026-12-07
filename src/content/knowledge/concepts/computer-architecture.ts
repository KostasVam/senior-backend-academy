/** Concept registry: computer-architecture. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'binary-representation',
    title: "Binary integers, two's complement and overflow",
    aliases: ["two's complement", 'integer overflow', 'signed integers', 'narrowing conversion', 'wraparound'],
    domain: 'computer-architecture',
    summary:
      "Integers are stored as fixed-width bit patterns; signed values use two's complement, so an n-bit type holds -2^(n-1) to 2^(n-1)-1 and the minimum has no positive counterpart. In Java, arithmetic beyond the range wraps silently and narrowing casts discard high bits. Python integers do not overflow.",
    modules: [
      {
        module: 'collections-streams',
        subtopic: 'collection-choice',
      },
      {
        module: 'kafka',
        subtopic: 'producers',
      },
      {
        module: 'financial',
        subtopic: 'numeric-precision',
      },
      {
        module: 'testing',
        subtopic: 'strategy-design',
      },
    ],
    objectives: [
      {
        id: 'br-range',
        level: 1,
        text: "State the range of a signed n-bit integer in two's complement and explain why Integer.MIN_VALUE has no positive counterpart.",
        relevance: 'essential',
      },
      {
        id: 'br-overflow',
        level: 2,
        text: 'Predict the result of overflowing addition, narrowing casts and Math.abs(Integer.MIN_VALUE) in Java, including the sign of the remainder operator.',
        relevance: 'essential',
      },
      {
        id: 'br-safe-code',
        level: 3,
        text: 'Choose safe code for counters, sums, comparators and hash indexes: wider types, Math.addExact, Integer.compare instead of subtraction, floorMod instead of abs then modulo.',
        relevance: 'expected',
      },
      {
        id: 'br-bits',
        level: 1,
        text: 'Convert between binary, hexadecimal and decimal, and use masks and shifts (&, |, <<, >>, >>>) to read and set bit fields, including how sign extension changes a byte read as an int.',
        relevance: 'expected',
      },
    ],
    related: ['hash-function'],
    assessments: [
      {
        kind: 'question',
        id: 'java-lang-011',
        objective: 'br-range',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'kafka-producers-004',
        objective: 'br-overflow',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-choice-002',
        objective: 'br-safe-code',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-lang-012',
        objective: 'br-bits',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'java-lang-013',
        objective: 'br-bits',
        dimensions: ['mechanism'],
      },
    ],
    readings: [
      {
        title: 'Java SE 17 API: Math.abs(int)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Math.html#abs(int)',
        kind: 'official',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 4.2 Primitive Types and Values',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html#jls-4.2',
        kind: 'spec',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 15.19 Shift Operators',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.19',
        kind: 'spec',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 5.1.2 Widening Primitive Conversion (sign extension)',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-5.html#jls-5.1.2',
        kind: 'spec',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 3.10.1 Integer Literals (hexadecimal)',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-3.html#jls-3.10.1',
        kind: 'spec',
      },
      {
        title: 'Python library: Bitwise Operations on Integer Types (two’s complement with infinite sign bits)',
        url: 'https://docs.python.org/3.11/library/stdtypes.html#bitwise-operations-on-integer-types',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: '2eb9dbe13ece2520',
      limitations:
        'Re-reviewed after br-bits was added. Every Java value (hex, masks, shifts, sign extension, overflow, floorMod, MIN_VALUE) run on Java 17.0.15; JLS 5.1.2 fetched. Not verified: the JLS 15.19 and 3.10.1 text could not be read (behaviour executed instead); endianness statements are not assessed; the earlier Math.abs and JLS 4.2 checks were not repeated.',
    },
  },
  {
    id: 'floating-point',
    title: 'Binary floating point (IEEE 754) and its representation error',
    aliases: ['IEEE 754', 'float and double', 'representation error', '0.1 + 0.2', 'NaN'],
    domain: 'computer-architecture',
    summary:
      'IEEE 754 binary floating point stores a sign, an exponent and a binary fraction of fixed width. Most decimal fractions, such as 0.1, have no exact binary form, so results carry representation error and == comparison is unreliable. NaN is unequal to itself under ==.',
    modules: [
      {
        module: 'financial',
        subtopic: 'numeric-precision',
      },
      {
        module: 'java-jvm',
        subtopic: 'object-contracts',
      },
      {
        module: 'python',
        subtopic: 'functions-protocols',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'jpa-persistence',
      },
      {
        module: 'system-design',
        subtopic: 'data-api-modeling',
      },
    ],
    objectives: [
      {
        id: 'fp-error',
        level: 1,
        text: 'Explain why 0.1 + 0.2 != 0.3 in binary floating point: most decimal fractions have no exact binary representation.',
        relevance: 'essential',
      },
      {
        id: 'fp-money-defects',
        level: 2,
        text: 'Predict double results such as rounding of 2.675 or scaling by 100, and find the lines in code where binary floating point is used for money.',
        relevance: 'essential',
      },
      {
        id: 'fp-boundaries',
        level: 3,
        text: 'Decide where binary floating point is acceptable (models, measurements) and where exact decimals or integers are required, and where the conversion happens.',
        relevance: 'advanced',
      },
      {
        id: 'fp-equality',
        level: 4,
        text: 'Distinguish IEEE 754 comparison from the total-order equality of Double.equals and records, including NaN and signed zero, and the effect on hash keys.',
        relevance: 'specialist',
      },
    ],
    prerequisites: ['binary-representation'],
    resources: [
      {
        kind: 'primer',
        id: 'financial/numeric-precision',
      },
      {
        kind: 'flashcard',
        id: 'concept-financial-binary-fractions',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'financial-precision-004',
        objective: 'fp-error',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'financial-precision-005',
        objective: 'fp-money-defects',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-functions-040',
        objective: 'fp-money-defects',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'spring-jpa-040',
        objective: 'fp-money-defects',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'financial-precision-007',
        objective: 'fp-boundaries',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'java-contracts-010',
        objective: 'fp-equality',
        dimensions: ['mechanism'],
      },
    ],
    readings: [
      {
        title: 'Python tutorial: Floating-Point Arithmetic, Issues and Limitations',
        url: 'https://docs.python.org/3/tutorial/floatingpoint.html',
        kind: 'official',
      },
      {
        title: 'David Goldberg: What Every Computer Scientist Should Know About Floating-Point Arithmetic',
        url: 'https://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html',
        kind: 'paper',
      },
      {
        title: 'Python library: round() (round(2.675, 2) gives 2.67)',
        url: 'https://docs.python.org/3/library/functions.html#round',
        kind: 'official',
      },
      {
        title: 'Java SE 21 API: Double (Floating-Point Equality, Equivalence, and Comparison)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Double.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: NaN != NaN against IEEE 754 or the JLS text.',
      fingerprint: 'f3d9fbee0bf6c611',
    },
  },
  {
    id: 'memory-hierarchy',
    title: 'The memory hierarchy and locality',
    aliases: ['CPU cache', 'cache line', 'spatial locality', 'false sharing', 'latency numbers', 'cache miss'],
    domain: 'computer-architecture',
    summary:
      'Storage is arranged in levels that get bigger and slower: registers, CPU caches, main memory, solid-state storage and then the network. Memory moves through the caches in cache lines, so access patterns that stay close together run much faster than scattered ones.',
    modules: [
      { module: 'concurrency', subtopic: 'memory-model' },
      { module: 'collections-streams', subtopic: 'collection-choice' },
      { module: 'algorithms', subtopic: 'complexity-analysis' },
    ],
    objectives: [
      {
        id: 'memhier-order',
        level: 1,
        text: 'Order registers, CPU caches, main memory, solid-state storage and a network round trip by access latency, in orders of magnitude.',
        relevance: 'expected',
      },
      {
        id: 'memhier-locality',
        level: 3,
        text: 'Explain cache lines and spatial locality, why scanning an array is faster than following a linked list, and why counters updated by different threads on one cache line slow each other down.',
        relevance: 'advanced',
      },
    ],
    related: ['array', 'shared-mutable-state'],
    assessments: [
      {
        kind: 'question',
        id: 'algorithms-complexity-013',
        objective: 'memhier-order',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-014',
        objective: 'memhier-locality',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Linux kernel documentation: Avoiding and Debugging False Sharing',
        url: 'https://docs.kernel.org/kernel-hacking/false-sharing.html',
        kind: 'official',
        locator: 'What is False Sharing and Possible Mitigations',
      },
      {
        title: 'Ulrich Drepper: What Every Programmer Should Know About Memory',
        url: 'https://www.akkadia.org/drepper/cpumemory.pdf',
        kind: 'paper',
        locator: 'Section 3.1, CPU Caches in the Big Picture; Section 3.3.2, Measurements of Cache Effects',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: latency figures for SSD and network round trips; the SSD-versus-network ordering depends on context.',
      fingerprint: '5d6a9da2c95d62e7',
    },
  },
  {
    id: 'cpu-pipelines',
    title: 'CPU pipelines, hazards and branch prediction',
    aliases: [
      'instruction pipeline',
      'pipeline stall',
      'branch misprediction',
      'branch predictor',
      'instruction-level parallelism',
      'speculative execution',
      'out-of-order execution',
    ],
    domain: 'computer-architecture',
    summary:
      'A CPU overlaps the stages of consecutive instructions in a pipeline, so in the ideal case one instruction completes per cycle. Data dependencies, cache misses and branches stall it, and a mispredicted branch discards speculative work at a cost of many cycles, so unpredictable branches slow hot loops.',
    modules: [
      { module: 'algorithms', subtopic: 'complexity-analysis' },
      { module: 'concurrency', subtopic: 'memory-model' },
    ],
    objectives: [
      {
        id: 'pipe-overlap',
        level: 2,
        text: 'Explain how a pipeline overlaps instruction stages, compute the cycles for n independent instructions on a k-stage pipeline (k + n - 1), and distinguish throughput from the latency of one instruction.',
        relevance: 'advanced',
      },
      {
        id: 'pipe-branch',
        level: 3,
        text: 'Explain why an unpredictable data-dependent branch in a hot loop is slow while a predictable one is not, using the misprediction penalty, and when sorting or branch-free code helps.',
        relevance: 'advanced',
      },
    ],
    related: ['memory-hierarchy', 'multicore-memory-ordering', 'big-o-notation'],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-scaling-009',
        objective: 'pipe-overlap',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'sysdesign-scaling-010',
        objective: 'pipe-branch',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Instruction pipelining: stages, hazards, stalls, flushes',
        url: 'https://en.wikipedia.org/wiki/Instruction_pipelining',
        kind: 'article',
      },
      {
        title: 'Branch predictor: why it is needed, misprediction penalty',
        url: 'https://en.wikipedia.org/wiki/Branch_predictor',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'ee519972b5048a23',
      limitations:
        'Checked: Wikipedia pipelining and branch predictor pages (throughput, hazards, bubbles, flushes, mispredict delay 10 to 20 cycles); k+n-1, speedup and the CPI model run in Python 3.11. Not verified: only Wikipedia was used (no vendor manual or textbook); the formula k+n-1 is not stated on those pages; JIT conditional-move caveat unchecked.',
    },
  },
  {
    id: 'multicore-memory-ordering',
    title: 'Multicore processors, cache coherence and memory ordering',
    aliases: [
      'multicore',
      'hardware threads',
      'cache coherence',
      'store buffer',
      'memory barrier',
      'memory fence',
      'instruction reordering',
      "Amdahl's law",
      'false sharing',
    ],
    domain: 'computer-architecture',
    summary:
      "A multicore processor runs several instruction streams over caches that stay coherent, but a core's writes can become visible to other cores late or in a different order. Barriers, and in Java volatile fields, locks and atomics, restore the order a program needs, and Amdahl's law bounds the speedup that extra cores give.",
    modules: [
      { module: 'concurrency', subtopic: 'memory-model' },
      { module: 'concurrency', subtopic: 'locks-atomics' },
    ],
    objectives: [
      {
        id: 'mc-scaling',
        level: 3,
        text: "Bound the speedup from adding cores with Amdahl's law, and explain why a shared lock or hot counter keeps cores from scaling, because the cache line moves between cores.",
        relevance: 'advanced',
      },
      {
        id: 'mc-ordering',
        level: 2,
        text: 'Explain that compilers and CPUs reorder and buffer memory operations, so another core can see writes late or out of order, and that barriers (volatile, locks, atomics) are what guarantee an order.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['memory-hierarchy'],
    related: ['shared-mutable-state', 'cpu-pipelines', 'thread'],
    assessments: [
      {
        kind: 'question',
        id: 'concurrency-locks-008',
        objective: 'mc-scaling',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'concurrency-locks-003',
        objective: 'mc-scaling',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-005',
        objective: 'mc-ordering',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-001',
        objective: 'mc-ordering',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: "Amdahl's law: speedup is limited by the serial fraction",
        url: 'https://en.wikipedia.org/wiki/Amdahl%27s_law',
        kind: 'article',
      },
      {
        title:
          'Linux kernel documentation: Linux kernel memory barriers (CPU reordering, store buffers, what barriers do)',
        url: 'https://docs.kernel.org/core-api/wrappers/memory-barriers.html',
        kind: 'official',
      },
      {
        title: 'The Java Language Specification, Java SE 17: 17.4 Memory Model, 17.4.5 Happens-before Order',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-17.html#jls-17.4.5',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '129d886ecaf57330',
      limitations:
        'Checked: Linux memory-barriers page (first 100,000 of 128,519 chars: reordering, stores seen out of order, per-variable coherence), JLS 17.4.5 (monitor and volatile happens-before, data race), Amdahl page and formula run in Python 3.11. Not verified: store-buffer and LongAdder explanations are general knowledge; x86 versus ARM strictness removed.',
    },
  },
  {
    id: 'storage-and-durability',
    title: 'Storage devices, the page cache and durability',
    aliases: [
      'SSD',
      'HDD',
      'IOPS',
      'random versus sequential I/O',
      'page cache',
      'write-back cache',
      'fsync',
      'durability',
      'block device',
    ],
    domain: 'computer-architecture',
    summary:
      "Persistent storage is much slower than memory: a spinning disk pays milliseconds for each random access, an SSD tens to hundreds of microseconds. Writes first land in the operating system's page cache, so data is durable only after fsync, or a synchronous write, has made the device store it.",
    modules: [
      { module: 'redis-caching', subtopic: 'persistence-ha' },
      { module: 'databases', subtopic: 'internals-operations' },
    ],
    objectives: [
      {
        id: 'st-devices',
        level: 2,
        text: 'Estimate random-read throughput from per-access latency, for a spinning disk from its seek time and rotational latency, and contrast spinning disks, SSDs and memory.',
        relevance: 'expected',
      },
      {
        id: 'st-durability',
        level: 2,
        text: 'Explain that a successful write reaches the page cache first and is durable only after fsync reaches the device, and match a database or broker flush setting to the writes lost on power failure.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['memory-hierarchy'],
    related: ['append-only-log', 'file-descriptor', 'virtual-memory', 'transaction-acid'],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-scaling-011',
        objective: 'st-devices',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'redis-ha-004',
        objective: 'st-durability',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'databases-ops-003',
        objective: 'st-durability',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'fsync(2), Linux manual page: flushes modified in-core data to the storage device',
        url: 'https://man7.org/linux/man-pages/man2/fsync.2.html',
        kind: 'official',
      },
      {
        title:
          'write(2), Linux manual page: a successful return does not guarantee that data has been committed to disk',
        url: 'https://man7.org/linux/man-pages/man2/write.2.html',
        kind: 'official',
      },
      {
        title: 'Redis persistence: appendfsync always, everysec and no, and the data each can lose',
        url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/',
        kind: 'official',
      },
      {
        title: 'Page cache: a transparent cache of storage pages in RAM, dirty pages flushed later',
        url: 'https://en.wikipedia.org/wiki/Page_cache',
        kind: 'article',
      },
      {
        title: 'Hard disk drive performance characteristics: seek time and rotational latency',
        url: 'https://en.wikipedia.org/wiki/Hard_disk_drive_performance_characteristics',
        kind: 'article',
      },
      {
        title: 'Solid-state drive: random access times compared with hard disks',
        url: 'https://en.wikipedia.org/wiki/Solid-state_drive',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '49b960796a64b6f7',
      limitations:
        'Checked: fsync(2) and write(2) man pages, PostgreSQL async-commit page, Redis persistence page, Wikipedia HDD and SSD summaries (seek 12 ms mobile, 5.56 ms at 5,400 rpm, SSD 0.05 to 0.2 ms); arithmetic run in Python 3.11. Not verified: the page-cache Wikipedia article was not fetched; survival of page-cache data after a process crash is not claimed; SSD ranges rest on one summary.',
    },
  },
])
