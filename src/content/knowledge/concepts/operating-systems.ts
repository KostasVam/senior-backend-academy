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
      {
        title: 'fork(2), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man2/fork.2.html',
        kind: 'official',
      },
      {
        title: 'pid_namespaces(7), Linux manual page (the namespace init process)',
        url: 'https://man7.org/linux/man-pages/man7/pid_namespaces.7.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: container-runtime PID 1 behaviour (Docker --init, Kubernetes).',
      fingerprint: '5940b2bd4b2b6d62',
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
      {
        title: 'JEP 444: Virtual Threads (scheduling and time sharing)',
        url: 'https://openjdk.org/jeps/444',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: thread-dump states and context-switch cost.',
      fingerprint: '1efcfd5ade58a542',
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
        title: 'Linux kernel documentation: Concepts overview (virtual memory, anonymous memory, OOM killer)',
        url: 'https://docs.kernel.org/admin-guide/mm/concepts.html',
        kind: 'official',
      },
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
      {
        title: 'Redis FAQ: Background saving fails with a fork() error on Linux?',
        url: 'https://redis.io/docs/latest/develop/get-started/faq/',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: that copy-on-write growth leads Redis to refuse writes.',
      fingerprint: 'de346c6b96750832',
    },
  },
  {
    id: 'stack-and-heap',
    title: 'Call stack and heap',
    aliases: ['stack overflow', 'stack frame', 'heap allocation', 'escape analysis'],
    domain: 'operating-systems',
    summary:
      'Each thread has a call stack of frames holding locals and return addresses, freed automatically on return and bounded in size. The heap holds dynamically allocated objects, which can outlive the call that created them, and is shared by all threads; in managed runtimes it is reclaimed by a garbage collector.',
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
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: that tail-call syntax does not remove the cost on the JVM or CPython.',
      fingerprint: '26b17bce707af620',
    },
  },
  {
    id: 'system-call',
    title: 'System calls: asking the kernel',
    aliases: ['syscall', 'kernel call', 'user mode and kernel mode', 'blocking call'],
    domain: 'operating-systems',
    summary:
      'A system call is how a process asks the kernel for a service it cannot perform itself, such as opening a file, reading a socket or creating a process. Entering the kernel has a fixed cost, and a blocking call suspends the calling thread until the kernel can complete it.',
    modules: [
      { module: 'java-jvm', subtopic: 'jvm-runtime' },
      { module: 'concurrency', subtopic: 'executors-async' },
      { module: 'distributed-systems', subtopic: 'resilience' },
      { module: 'infrastructure', subtopic: 'containers' },
    ],
    objectives: [
      {
        id: 'syscall-define',
        level: 1,
        text: 'Define a system call as the interface through which a process asks the kernel for a service, such as open, read, write, fork or mmap, and explain why crossing into the kernel costs more than a function call.',
        relevance: 'essential',
      },
      {
        id: 'syscall-blocking',
        level: 2,
        text: 'Explain that a blocking call such as read on a socket suspends the calling thread until data or an error arrives, and relate this to thread-per-request servers and timeouts.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['process'],
    related: ['thread', 'server-thread-pool', 'tcp-connection', 'timeouts', 'file-descriptor'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'java-runtime-014',
        objective: 'syscall-define',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-runtime-015',
        objective: 'syscall-blocking',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'syscalls(2), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man2/syscalls.2.html',
        kind: 'official',
      },
      {
        title: 'read(2), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man2/read.2.html',
        kind: 'official',
      },
      {
        title: 'Java SE 17 API: Socket.setSoTimeout(int)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/net/Socket.html#setSoTimeout(int)',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the relative cost of entering the kernel against a function call.',
      fingerprint: 'd95d9b6a041f8d04',
    },
  },
  {
    id: 'file-descriptor',
    title: 'File descriptors and their limits',
    aliases: ['fd', 'file handle', 'open files limit', 'ulimit -n', 'EMFILE', 'Too many open files'],
    domain: 'operating-systems',
    summary:
      'A file descriptor is a small per-process integer that refers to an open file, socket or pipe. Each process can hold only a limited number of them, so code that opens sockets or files without closing them eventually fails with "Too many open files".',
    modules: [
      { module: 'java-jvm', subtopic: 'jvm-runtime' },
      { module: 'java-jvm', subtopic: 'gc-diagnostics' },
      { module: 'infrastructure', subtopic: 'containers' },
      { module: 'sre', subtopic: 'incident-recovery' },
    ],
    objectives: [
      {
        id: 'fd-define',
        level: 1,
        text: 'Define a file descriptor as a small per-process integer that refers to an open file, socket or pipe, and name the standard descriptors 0, 1 and 2.',
        relevance: 'essential',
      },
      {
        id: 'fd-limits',
        level: 2,
        text: "Explain the per-process limit on open descriptors and diagnose a 'Too many open files' error caused by leaked sockets or files.",
        relevance: 'expected',
      },
    ],
    prerequisites: ['process', 'system-call'],
    related: ['thread', 'tcp-connection', 'db-connection-pool'],
    resources: [],
    assessments: [
      { kind: 'question', id: 'java-runtime-016', objective: 'fd-define', dimensions: ['recognition'] },
      {
        kind: 'question',
        id: 'java-runtime-017',
        objective: 'fd-limits',
        dimensions: ['recognition', 'mechanism', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'open(2), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man2/open.2.html',
        kind: 'official',
      },
      {
        title: 'stdin(3), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man3/stdin.3.html',
        kind: 'official',
      },
      {
        title: 'getrlimit(2), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man2/getrlimit.2.html',
        kind: 'official',
      },
      {
        title: 'proc_pid_fd(5), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man5/proc_pid_fd.5.html',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: nothing material; descriptor numbering and EMFILE were checked in the man pages.',
      fingerprint: '42d2a47403315ba1',
    },
  },
])
