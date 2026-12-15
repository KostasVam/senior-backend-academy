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
  {
    id: 'kernel-user-space',
    title: 'Kernel and user space',
    aliases: ['kernel mode', 'user mode', 'privilege levels', 'protection rings', 'shared kernel'],
    domain: 'operating-systems',
    summary:
      'The kernel is the privileged part of the operating system that controls hardware and memory. Ordinary programs run in user mode, where they cannot touch hardware or other processes directly, and ask the kernel for services through system calls. All containers on a host share that one kernel.',
    modules: [
      { module: 'java-jvm', subtopic: 'jvm-runtime' },
      { module: 'infrastructure', subtopic: 'containers' },
    ],
    objectives: [
      {
        id: 'kernel-boundary',
        level: 1,
        text: 'Explain that the kernel runs in a privileged mode with direct access to hardware and all memory, that processes run in user mode, and that a process must cross into the kernel with a system call to reach files, sockets or devices.',
        relevance: 'essential',
      },
      {
        id: 'kernel-shared',
        level: 2,
        text: 'Explain that containers on one host share the host kernel, isolated by namespaces and limited by cgroups, and what follows: no per-container kernel, one kernel version, and kernel faults that affect every container.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['process'],
    related: ['system-call', 'container-isolation', 'thread'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'java-runtime-014',
        objective: 'kernel-boundary',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-012',
        objective: 'kernel-shared',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Operating Systems: Three Easy Pieces, Limited Direct Execution (user mode, kernel mode, system calls)',
        url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-mechanisms.pdf',
        kind: 'book',
      },
      {
        title: 'syscalls(2), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man2/syscalls.2.html',
        kind: 'official',
      },
      {
        title: 'namespaces(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/namespaces.7.html',
        kind: 'official',
      },
      {
        title: 'cgroups(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/cgroups.7.html',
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
        'Checked against OSTEP cpu-mechanisms (user and kernel mode, system calls), namespaces(7), cgroups(7). Not verified: that CPUs have more than two privilege levels (general knowledge). kernel-boundary rests on java-runtime-014, also mapped to syscall-define.',
      fingerprint: 'c4116fbb0e91214e',
    },
  },
  {
    id: 'cpu-scheduling',
    title: 'CPU scheduling and CPU limits',
    aliases: ['scheduler', 'run queue', 'time slice', 'preemption', 'CPU throttling', 'nice value'],
    domain: 'operating-systems',
    summary:
      'The kernel scheduler shares the CPU cores among the threads that are ready to run, preempting running threads so others get a turn. A cgroup CPU limit caps how much CPU time a group of processes receives in each period, which throttles a busy container even when the host is idle.',
    modules: [
      { module: 'concurrency', subtopic: 'coordination-virtual-threads' },
      { module: 'infrastructure', subtopic: 'kubernetes' },
      { module: 'infrastructure', subtopic: 'containers' },
    ],
    objectives: [
      {
        id: 'sched-run-queue',
        level: 1,
        text: 'Explain that threads are runnable, running or blocked, that the scheduler preempts running threads to share cores, and that more runnable CPU-bound threads than cores add waiting and switching, not throughput.',
        relevance: 'essential',
      },
      {
        id: 'sched-cpu-limits',
        level: 3,
        text: 'Explain that a cgroup CPU limit caps CPU time per period and throttles a busy container, unlike a request, which matters only under contention, and that runtimes size their thread pools from the processor count they see.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['thread'],
    related: ['container-isolation', 'host-resource-monitoring', 'kernel-user-space'],
    resources: [{ kind: 'primer', id: 'infrastructure/kubernetes' }],
    assessments: [
      {
        kind: 'question',
        id: 'infra-containers-013',
        objective: 'sched-run-queue',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-kubernetes-003',
        objective: 'sched-cpu-limits',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-containers-009',
        objective: 'sched-cpu-limits',
        dimensions: ['mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'sched(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/sched.7.html',
        kind: 'official',
      },
      {
        title: 'Linux kernel documentation: Control Group v2 (cpu.max, cpu.weight)',
        url: 'https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Linux cgroups',
        range: 'v2',
        note: 'cpu.max sets a quota per period and cpu.weight a share among siblings. cgroups v1 uses different file names.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked against sched(7) and the cgroup v2 document (cpu.max, cpu.weight, cpu.stat). Not verified: time-slice lengths and fair-scheduler internals (not taught). sched-cpu-limits rests on two items that cover different halves (request versus limit; processor count). Taught by the lesson and the kubernetes primer.',
      fingerprint: '20ca6d48ffc5bed5',
    },
  },
  {
    id: 'container-isolation',
    title: 'Containers as OS isolation: namespaces and cgroups',
    aliases: ['namespaces', 'cgroups', 'resource limits', 'OOM killer', 'container isolation'],
    domain: 'operating-systems',
    summary:
      'A container is an ordinary process isolated by kernel features: namespaces give it its own view of process ids, mounts, network and more, and cgroups limit the CPU and memory it can use. When the group reaches its memory limit and reclaim cannot free enough, the kernel kills a process of the group.',
    modules: [
      { module: 'infrastructure', subtopic: 'containers' },
      { module: 'infrastructure', subtopic: 'kubernetes' },
      { module: 'sre', subtopic: 'incident-recovery' },
    ],
    objectives: [
      {
        id: 'iso-namespaces',
        level: 2,
        text: 'Explain that namespaces give a process its own view of resources such as process ids, mount points and network, that the container shares the host kernel, and why the first process of a container is PID 1 of its own namespace.',
        relevance: 'expected',
      },
      {
        id: 'iso-cgroups',
        level: 2,
        text: 'Explain that cgroups limit and account the resources of a group of processes, that exceeding a memory limit gets a process killed by the kernel while exceeding a CPU limit throttles it, and read an OOMKilled restart accordingly.',
        relevance: 'expected',
      },
      {
        id: 'iso-cgroup-evidence',
        level: 3,
        text: 'Read container limits and use from cgroup v2 files, docker stats and docker inspect, tell a container OOM kill from a kill of one of its processes, and say what free shows in a container and on Docker Desktop.',
        relevance: 'expected',
      },
      {
        id: 'iso-pid1-duties',
        level: 3,
        text: 'Diagnose a container that ignores SIGTERM or accumulates zombie processes by finding what PID 1 is and whether it handles signals, and choose between exec, a signal handler and an init process.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['process'],
    related: ['kernel-user-space', 'cpu-scheduling', 'virtual-memory', 'file-descriptor', 'unix-signals', 'host-resource-monitoring'],
    resources: [
      { kind: 'primer', id: 'infrastructure/containers' },
      { kind: 'primer', id: 'infrastructure/kubernetes' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'infra-containers-002',
        objective: 'iso-namespaces',
        dimensions: ['mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'infra-containers-012',
        objective: 'iso-namespaces',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-kubernetes-003',
        objective: 'iso-cgroups',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'sre-incidents-006',
        objective: 'iso-cgroups',
        dimensions: ['troubleshooting', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-containers-028',
        objective: 'iso-cgroup-evidence',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-029',
        objective: 'iso-cgroup-evidence',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-025',
        objective: 'iso-cgroup-evidence',
        dimensions: ['troubleshooting', 'transfer'],
      },
      {
        kind: 'question',
        id: 'infra-containers-023',
        objective: 'iso-pid1-duties',
        dimensions: ['troubleshooting', 'application'],
      },
    ],
    readings: [
      {
        title: 'namespaces(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/namespaces.7.html',
        kind: 'official',
      },
      {
        title: 'cgroups(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/cgroups.7.html',
        kind: 'official',
      },
      {
        title: 'Linux kernel documentation: Control Group v2 (memory.max, the OOM killer in the cgroup)',
        url: 'https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html',
        kind: 'official',
      },
      {
        title: 'pid_namespaces(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/pid_namespaces.7.html',
        kind: 'official',
      },
      {
        title: 'Docker CLI reference: docker container stats (memory usage calculation)',
        url: 'https://docs.docker.com/reference/cli/docker/container/stats/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Resource constraints',
        url: 'https://docs.docker.com/engine/containers/resource_constraints/',
        kind: 'official',
      },
      {
        title: 'Docker CLI reference: docker container run (--init, --stop-timeout)',
        url: 'https://docs.docker.com/reference/cli/docker/container/run/',
        kind: 'official',
      },
      {
        title: 'Docker Desktop documentation: Networking',
        url: 'https://docs.docker.com/desktop/features/networking/',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '145127193b93f151',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'unix-signals',
    title: 'Unix signals and graceful shutdown',
    aliases: ['SIGTERM', 'SIGKILL', 'SIGINT', 'SIGQUIT', 'kill command', 'signal handler'],
    domain: 'operating-systems',
    summary:
      'A signal is a small asynchronous notification the kernel delivers to a process. Most signals can be caught by a handler or ignored, but SIGKILL and SIGSTOP cannot. Orchestrators stop services by sending SIGTERM and, after a grace period, SIGKILL.',
    modules: [
      { module: 'infrastructure', subtopic: 'containers' },
      { module: 'infrastructure', subtopic: 'kubernetes' },
      { module: 'sre', subtopic: 'incident-recovery' },
    ],
    objectives: [
      {
        id: 'sig-kinds',
        level: 1,
        text: 'Name the common signals (SIGTERM, SIGINT, SIGKILL, SIGQUIT), say that a process may install a handler for most of them but never for SIGKILL or SIGSTOP, and that the kill command sends a signal, not necessarily a fatal one.',
        relevance: 'essential',
      },
      {
        id: 'sig-graceful-shutdown',
        level: 2,
        text: 'Explain graceful shutdown: SIGTERM asks the process to finish and exit, SIGKILL follows after the grace period, and the application must receive and handle SIGTERM, which fails when it is not PID 1 of the container or runs behind a shell.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['process'],
    related: ['container-isolation', 'system-call', 'thread'],
    resources: [],
    assessments: [
      { kind: 'question', id: 'sre-incidents-005', objective: 'sig-kinds', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'infra-kubernetes-002',
        objective: 'sig-graceful-shutdown',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'infra-containers-002',
        objective: 'sig-graceful-shutdown',
        dimensions: ['mechanism', 'troubleshooting', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'signal(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/signal.7.html',
        kind: 'official',
      },
      {
        title: 'kill(1), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man1/kill.1.html',
        kind: 'official',
      },
      {
        title: 'Kubernetes documentation: Pod lifecycle, termination of Pods',
        url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination',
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
        'Checked against signal(7), kill(1) (util-linux page), pid_namespaces(7) and the Kubernetes pod termination page. Not verified: JVM handler behaviour beyond existing reviewed items. The transfer credit of infra-containers-002 rests on a close variant of the lesson worked example.',
      fingerprint: '62f31818a897f1fa',
    },
  },
  {
    id: 'deadlock',
    title: 'Deadlock: conditions, prevention and diagnosis',
    aliases: ['deadlock', 'Coffman conditions', 'circular wait', 'lock ordering', 'thread starvation deadlock'],
    domain: 'operating-systems',
    summary:
      'A deadlock is a situation where two or more threads are blocked forever, each waiting for a resource another holds. It needs four conditions together (mutual exclusion, hold and wait, no preemption, circular wait), and prevention removes one, most often by acquiring locks in a single global order.',
    modules: [
      { module: 'concurrency', subtopic: 'locks-atomics' },
      { module: 'concurrency', subtopic: 'executors-async' },
      { module: 'databases', subtopic: 'transactions-isolation' },
    ],
    objectives: [
      {
        id: 'dl-conditions',
        level: 2,
        text: 'Define deadlock, name the four conditions that must hold together, and show how a fixed global lock order removes circular wait in a two-lock transfer.',
        relevance: 'essential',
      },
      {
        id: 'dl-diagnose',
        level: 3,
        text: 'Diagnose a deadlock from a thread dump, including the pool-starvation form in which tasks wait for tasks queued behind them, and choose the fix that removes the cycle.',
        relevance: 'expected',
      },
      {
        id: 'dl-dump-triage',
        level: 3,
        text: 'Tell deadlock, starvation, contention, blocking I/O, executor saturation, queued work, same-pool waits and connection-pool exhaustion apart from successive thread dumps and pool metrics, captured before restarting.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['thread', 'shared-mutable-state'],
    related: ['server-thread-pool', 'row-locking'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'concurrency-locks-001',
        objective: 'dl-conditions',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'concurrency-locks-010',
        objective: 'dl-diagnose',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-executors-007',
        objective: 'dl-diagnose',
        dimensions: ['mechanism', 'troubleshooting', 'transfer'],
      },
      { kind: 'question', id: 'concurrency-locks-050', objective: 'dl-dump-triage', dimensions: ['troubleshooting', 'mechanism'] },
      { kind: 'question', id: 'concurrency-executors-050', objective: 'dl-dump-triage', dimensions: ['troubleshooting', 'application'] },
      { kind: 'question', id: 'concurrency-executors-051', objective: 'dl-dump-triage', dimensions: ['troubleshooting', 'communication', 'transfer'] },
      { kind: 'incident', id: 'incident-thread-pool-starvation', objective: 'dl-dump-triage', dimensions: ['troubleshooting'] },
    ],
    readings: [
      {
        title: 'Operating Systems: Three Easy Pieces, Common Concurrency Problems (conditions for deadlock)',
        url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/threads-bugs.pdf',
        kind: 'book',
      },
      {
        title: 'The Java Tutorials: Deadlock',
        url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/deadlock.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'b5a80f0ec697ed39',
      limitations:
        "Reviewed earlier (2026-12-12); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
  {
    id: 'synchronization',
    title: 'Synchronization: locks, monitors, semaphores and condition waits',
    aliases: ['mutual exclusion', 'critical section', 'monitor', 'mutex', 'semaphore', 'condition variable', 'synchronized', 'ReentrantLock', 'lock granularity'],
    domain: 'operating-systems',
    summary:
      'Synchronization makes threads take turns or wait for each other so that shared state stays consistent: mutual exclusion around critical sections, semaphores to count permits, and condition waits to sleep until a predicate holds. Java provides monitors (synchronized), java.util.concurrent.locks and semaphores.',
    modules: [
      { module: 'concurrency', subtopic: 'locks-atomics' },
      { module: 'concurrency', subtopic: 'memory-model' },
      { module: 'concurrency', subtopic: 'coordination-virtual-threads' },
    ],
    objectives: [
      {
        id: 'sync-critical-sections',
        level: 1,
        text: 'Explain race conditions, critical sections, mutual exclusion and atomicity, and show why every access to one piece of shared state must use the same lock and why volatile alone does not make a compound update atomic.',
        relevance: 'essential',
      },
      {
        id: 'sync-lock-tools',
        level: 2,
        text: 'Choose and use synchronized, ReentrantLock, a read-write lock or a semaphore for a situation, following their rules: release in finally, no read-to-write upgrade, release a permit only after a successful acquire.',
        relevance: 'essential',
      },
      {
        id: 'sync-condition-wait',
        level: 2,
        text: 'Write a correct condition wait: hold the lock, test the predicate in a loop because of spurious wakeups and competing threads, and choose between signal and signalAll.',
        relevance: 'expected',
      },
      {
        id: 'sync-boundaries',
        level: 3,
        text: 'Choose synchronization boundaries: keep critical sections short, never hold a lock across I/O or a remote call, split locks only where the lock is the bottleneck, and acquire several locks in one global order.',
        relevance: 'expected',
      },
      {
        id: 'sync-strategy-choice',
        level: 3,
        text: 'Choose between synchronized, a read-write lock, StampedLock and an immutable snapshot for shared state from its read and write rates and the invariant readers rely on, and justify the choice with numbers.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['thread', 'shared-mutable-state'],
    related: ['deadlock', 'concurrent-hash-map', 'executors-thread-pools', 'server-thread-pool', 'row-locking'],
    resources: [
      { kind: 'primer', id: 'concurrency/locks-atomics' },
      { kind: 'primer', id: 'concurrency/memory-model' },
      { kind: 'primer', id: 'concurrency/coordination-virtual-threads' },
    ],
    assessments: [
      { kind: 'question', id: 'concurrency-locks-005', objective: 'sync-critical-sections', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'concurrency-jmm-002', objective: 'sync-critical-sections', dimensions: ['troubleshooting', 'mechanism'] },
      { kind: 'question', id: 'concurrency-locks-004', objective: 'sync-lock-tools', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'concurrency-coordination-005', objective: 'sync-lock-tools', dimensions: ['troubleshooting', 'mechanism'] },
      { kind: 'question', id: 'concurrency-locks-006', objective: 'sync-condition-wait', dimensions: ['troubleshooting', 'mechanism'] },
      { kind: 'question', id: 'concurrency-locks-007', objective: 'sync-condition-wait', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'concurrency-locks-008', objective: 'sync-boundaries', dimensions: ['application'] },
      { kind: 'question', id: 'concurrency-coordination-002', objective: 'sync-boundaries', dimensions: ['recognition', 'troubleshooting'] },
      // Part 6: the LRU question was not mapped. One of its blanks chooses how to make an
      // access-ordered map safe for many threads: one lock around every operation, because a get
      // relinks the entry (its other blanks are about the map itself).
      { kind: 'question', id: 'algorithms-patterns-001', objective: 'sync-lock-tools', dimensions: ['application', 'mechanism'] },
      { kind: 'question', id: 'concurrency-locks-041', objective: 'sync-boundaries', dimensions: ['application', 'communication'] },
      { kind: 'question', id: 'concurrency-locks-042', objective: 'sync-strategy-choice', dimensions: ['application', 'communication'] },
    ],
    readings: [
      {
        title: 'Operating Systems: Three Easy Pieces, Locks',
        url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks.pdf',
        kind: 'book',
      },
      {
        title: 'Operating Systems: Three Easy Pieces, Condition Variables',
        url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/threads-cv.pdf',
        kind: 'book',
      },
      {
        title: 'Operating Systems: Three Easy Pieces, Semaphores',
        url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/threads-sema.pdf',
        kind: 'book',
      },
      {
        title: 'Java Language Specification, Java SE 21, chapter 17: Threads and Locks (17.1 Synchronization, 17.2 Wait Sets and Notification)',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html',
        kind: 'spec',
      },
      {
        title: 'Condition (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/Condition.html',
        kind: 'official',
      },
      {
        title: 'Semaphore (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '21 to 23',
        note: 'A virtual thread that blocks inside a synchronized block pins its carrier thread; JDK 24 changed this (JEP 491).',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'bdda2586517033f6',
    },
  },
])
