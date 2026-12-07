/** Concept registry: operating-systems. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'process',
    title: 'Processes and their address spaces',
    aliases: ['OS process', 'PID', 'fork and exec'],
    domain: 'operating-systems',
    summary:
      'A process is a running program: the kernel gives it a private virtual address space, a PID, open file descriptors and at least one thread. Processes are isolated from each other and share data only through explicit mechanisms such as pipes, sockets or shared mappings.',
    modules: [
      {
        module: 'python',
        subtopic: 'runtime-concurrency',
      },
      {
        module: 'infrastructure',
        subtopic: 'containers',
      },
    ],
    objectives: [
      {
        id: 'process-definition',
        level: 1,
        text: 'Define a process as a running program with its own virtual address space, PID and file descriptors, and contrast it with a program on disk and with a thread.',
        relevance: 'essential',
      },
      {
        id: 'process-fork-isolation',
        level: 3,
        text: 'Explain what a forked or spawned child inherits, why copy-on-write makes fork cheap, and how process isolation differs from threads sharing one address space.',
        relevance: 'advanced',
      },
      {
        id: 'process-signals-pid1',
        level: 3,
        text: 'Explain how a process receives termination signals and why a service started as PID 1 in a container can ignore SIGTERM.',
        relevance: 'advanced',
      },
    ],
    related: ['thread', 'virtual-memory', 'server-thread-pool'],
    resources: [
      {
        kind: 'primer',
        id: 'python/runtime-concurrency',
      },
      {
        kind: 'primer',
        id: 'infrastructure/containers',
      },
      {
        kind: 'flashcard',
        id: 'concept-infra-pid-1-signals',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'java-runtime-011',
        objective: 'process-definition',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-runtime-008',
        objective: 'process-fork-isolation',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'infra-containers-002',
        objective: 'process-signals-pid1',
        dimensions: ['mechanism', 'recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'multiprocessing: contexts and start methods',
        url: 'https://docs.python.org/3/library/multiprocessing.html#contexts-and-start-methods',
        kind: 'official',
      },
      {
        title: 'os.fork',
        url: 'https://docs.python.org/3/library/os.html#os.fork',
        kind: 'official',
      },
    ],
    review: {
      status: 'draft',
      on: '2026-12-07',
      by: 'author',
      limitations:
        'Summary, objectives and item mappings were drafted by a model and spot-checked by the coordinator against the mapped items. Not yet checked against primary sources.',
    },
  },
  {
    id: 'thread',
    title: 'Threads: shared address space, own stack, scheduling',
    aliases: ['OS thread', 'platform thread', 'kernel thread', 'context switch'],
    domain: 'operating-systems',
    summary:
      'A thread is a unit of execution inside a process: threads share the address space and file descriptors but each has its own stack and registers. The scheduler multiplexes threads onto cores by context switching; JDK 21 virtual threads are scheduled by the JVM onto a small pool of carrier threads.',
    modules: [
      {
        module: 'concurrency',
        subtopic: 'memory-model',
      },
      {
        module: 'concurrency',
        subtopic: 'coordination-virtual-threads',
      },
      {
        module: 'java-jvm',
        subtopic: 'gc-diagnostics',
      },
    ],
    objectives: [
      {
        id: 'thread-vs-process',
        level: 1,
        text: 'Define a thread and state what threads of one process share and what each owns, including the cost of a context switch.',
        relevance: 'essential',
      },
      {
        id: 'thread-lifecycle',
        level: 2,
        text: 'Predict what start() and run() do on a Java thread object and which states a thread passes through.',
        relevance: 'expected',
      },
      {
        id: 'thread-scheduling-virtual',
        level: 3,
        text: 'Explain how platform threads and JDK 21 virtual threads are scheduled, and why a CPU-bound virtual thread is not preempted to let others run.',
        relevance: 'advanced',
      },
      {
        id: 'thread-dump-states',
        level: 3,
        text: 'Read thread states and repeated stack frames in thread dumps to tell blocked, waiting and busy threads apart and locate the contended resource.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['process'],
    related: ['shared-mutable-state', 'server-thread-pool', 'stack-and-heap'],
    resources: [
      {
        kind: 'primer',
        id: 'concurrency/memory-model',
      },
      {
        kind: 'primer',
        id: 'concurrency/coordination-virtual-threads',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'java-runtime-012',
        objective: 'thread-vs-process',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-jmm-009',
        objective: 'thread-lifecycle',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-coordination-006',
        objective: 'thread-scheduling-virtual',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'java-gc-004',
        objective: 'thread-dump-states',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'java-gc-010',
        objective: 'thread-dump-states',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'concurrency-coordination-009',
        objective: 'thread-dump-states',
        dimensions: ['recall', 'communication', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Thread (Java SE 21 API): start, run and getState',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.html',
        kind: 'official',
      },
      {
        title: 'Thread.State (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'draft',
      on: '2026-12-07',
      by: 'author',
      limitations:
        'Summary, objectives and item mappings were drafted by a model and spot-checked by the coordinator against the mapped items. Not yet checked against primary sources.',
    },
  },
  {
    id: 'virtual-memory',
    title: 'Virtual memory, pages and page faults',
    aliases: ['paging', 'RSS', 'resident set size', 'copy-on-write', 'page cache', 'overcommit'],
    domain: 'operating-systems',
    summary:
      'Virtual memory gives each process its own address space, mapped in fixed-size pages to physical frames only when touched; an access to an unmapped page causes a page fault. Virtual size can far exceed resident size (RSS), and fork shares pages copy-on-write.',
    modules: [
      {
        module: 'java-jvm',
        subtopic: 'jvm-runtime',
      },
      {
        module: 'redis-caching',
        subtopic: 'persistence-ha',
      },
      {
        module: 'infrastructure',
        subtopic: 'kubernetes',
      },
    ],
    objectives: [
      {
        id: 'vm-resident-vs-virtual',
        level: 1,
        text: 'Distinguish virtual from resident memory, and explain that pages are mapped lazily and loaded on a page fault.',
        relevance: 'essential',
      },
      {
        id: 'vm-cow-oom',
        level: 3,
        text: 'Explain how copy-on-write after fork can raise resident memory under heavy writes (for example during a Redis snapshot) and end in refused writes or an OOM kill.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['process'],
    related: ['process', 'jvm-memory-areas'],
    resources: [
      {
        kind: 'primer',
        id: 'java-jvm/jvm-runtime',
      },
      {
        kind: 'primer',
        id: 'redis-caching/persistence-ha',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'java-runtime-013',
        objective: 'vm-resident-vs-virtual',
        dimensions: ['recognition', 'mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'redis-ha-005',
        objective: 'vm-cow-oom',
        dimensions: ['recognition', 'mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'python-runtime-008',
        objective: 'vm-cow-oom',
        dimensions: ['mechanism', 'recognition'],
      },
    ],
    readings: [
      {
        title: 'Redis documentation: Redis persistence (snapshotting, how it works)',
        url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/',
        kind: 'official',
      },
      {
        title: 'Redis documentation: Diagnosing latency issues (fork and transparent huge pages)',
        url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/',
        kind: 'official',
      },
    ],
    review: {
      status: 'draft',
      on: '2026-12-07',
      by: 'author',
      limitations:
        'Summary, objectives and item mappings were drafted by a model and spot-checked by the coordinator against the mapped items. Not yet checked against primary sources.',
    },
  },
  {
    id: 'stack-and-heap',
    title: 'Call stack and heap',
    aliases: ['stack overflow', 'stack frame', 'heap allocation', 'escape analysis'],
    domain: 'operating-systems',
    summary:
      'Each thread has a call stack of frames holding locals and return addresses, freed automatically on return and bounded in size. The heap holds objects whose lifetime outlives a call and is shared by all threads; in managed runtimes it is reclaimed by a garbage collector.',
    modules: [
      {
        module: 'java-jvm',
        subtopic: 'jvm-runtime',
      },
      {
        module: 'algorithms',
        subtopic: 'complexity-analysis',
      },
    ],
    objectives: [
      {
        id: 'stack-heap-roles',
        level: 1,
        text: 'State what lives on a thread call stack and what lives on the heap, and how each is reclaimed.',
        relevance: 'essential',
      },
      {
        id: 'stack-depth-overflow',
        level: 2,
        text: 'Explain why deep recursion exhausts the fixed-size stack while the heap is free, and why tail-call syntax does not remove the cost on the JVM or CPython.',
        relevance: 'essential',
      },
      {
        id: 'heap-allocation-escape',
        level: 3,
        text: 'Evaluate when an object that looks heap-allocated is removed by escape analysis (scalar replacement) and when it must reach the heap.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['process', 'thread'],
    related: ['jvm-memory-areas', 'garbage-collection', 'thread'],
    resources: [
      {
        kind: 'primer',
        id: 'java-jvm/jvm-runtime',
      },
      {
        kind: 'primer',
        id: 'algorithms/complexity-analysis',
      },
      {
        kind: 'flashcard',
        id: 'concept-algorithms-recursion-space',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'java-runtime-006',
        objective: 'stack-heap-roles',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-005',
        objective: 'stack-depth-overflow',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'java-runtime-008',
        objective: 'heap-allocation-escape',
        dimensions: ['mechanism', 'recognition'],
      },
    ],
    readings: [
      {
        title: 'The Java Virtual Machine Specification, Java SE 21: 2.5.2 Java Virtual Machine Stacks',
        url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.5.2',
        kind: 'spec',
      },
      {
        title: 'Java HotSpot Virtual Machine Performance Enhancements (Java SE 21): Escape Analysis',
        url: 'https://docs.oracle.com/en/java/javase/21/vm/java-hotspot-virtual-machine-performance-enhancements.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'draft',
      on: '2026-12-07',
      by: 'author',
      limitations:
        'Summary, objectives and item mappings were drafted by a model and spot-checked by the coordinator against the mapped items. Not yet checked against primary sources.',
    },
  },
])
