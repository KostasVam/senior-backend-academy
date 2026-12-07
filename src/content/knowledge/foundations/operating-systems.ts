/**
 * Foundations checklist: operating-systems.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('operating-systems', [
  {
    id: 'kernel-and-user-space',
    title: 'Kernel and user space',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'infra-containers-002' },
        { kind: 'question', id: 'java-runtime-001' },
        { kind: 'primer', id: 'infrastructure/containers' },
        { kind: 'flashcard', id: 'concept-infra-pid-1-signals' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'The shared host kernel and OOM killer appear inside container and JVM items; the kernel/user boundary and privilege modes are never taught.',
    },
    concepts: ['kernel-user-space'],
  },
  {
    id: 'processes',
    title: 'Processes',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'infra-containers-002' },
        { kind: 'question', id: 'python-runtime-008' },
        { kind: 'primer', id: 'infrastructure/containers' },
        { kind: 'primer', id: 'python/runtime-concurrency' },
        { kind: 'flashcard', id: 'concept-infra-pid-1-signals' },
      ],
      note: 'PID 1 behaviour and fork/start methods appear in advanced/expert items; process lifecycle, fork/exec and process states are not assessed.',
    },
    concepts: ['process'],
  },
  {
    id: 'threads',
    title: 'Threads',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'concurrency-jmm-009' },
        { kind: 'question', id: 'concurrency-executors-001' },
        { kind: 'question', id: 'concurrency-coordination-001' },
        { kind: 'primer', id: 'concurrency/memory-model' },
      ],
      note: 'Java thread lifecycle, pools and thread-locals are assessed; OS threads, stacks per thread and the thread vs process distinction are not.',
    },
    concepts: ['thread'],
  },
  {
    id: 'process-address-spaces',
    title: 'Process address spaces',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-runtime-006' },
        { kind: 'question', id: 'java-runtime-001' },
        { kind: 'question', id: 'python-runtime-008' },
        { kind: 'primer', id: 'java-jvm/jvm-runtime' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'JVM memory areas (stack, heap, metaspace) and fork copy-on-write give indirect coverage; the OS address-space layout (text, data, mappings) is not covered.',
    },
    concepts: ['process', 'virtual-memory'],
  },
  {
    id: 'context-switching',
    title: 'Context switching',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Mentioned in passing (throughput and pool-size explanations) but never assessed or explained.',
    },
    concepts: ['thread'],
  },
  {
    id: 'cpu-scheduling',
    title: 'CPU scheduling',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'concurrency-coordination-006' },
        { kind: 'question', id: 'infra-kubernetes-003' },
        { kind: 'question', id: 'infra-containers-009' },
        { kind: 'primer', id: 'infrastructure/kubernetes' },
        { kind: 'flashcard', id: 'concept-infra-requests-vs-limits' },
      ],
      note: 'Virtual-thread time sharing and cgroup CPU throttling are assessed; OS scheduler policies, time slices and priorities are not.',
    },
    concepts: ['cpu-scheduling'],
  },
  {
    id: 'system-calls',
    title: 'System calls',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Only a passing note that the GIL is released around blocking syscalls; nothing assesses syscalls themselves.',
    },
    concepts: ['system-call'],
  },
  {
    id: 'virtual-memory',
    title: 'Virtual memory',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'java-runtime-001' },
        { kind: 'question', id: 'infra-kubernetes-012' },
        { kind: 'question', id: 'sre-incidents-006' },
        { kind: 'question', id: 'redis-ha-005' },
        { kind: 'primer', id: 'java-jvm/jvm-runtime' },
        { kind: 'primer', id: 'redis-caching/persistence-ha' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'RSS, page cache vs anonymous memory, copy-on-write and the OOM killer appear only in advanced items; mapping, swapping and demand paging are not taught.',
    },
    concepts: ['virtual-memory'],
  },
  {
    id: 'pages-and-page-tables',
    title: 'Pages and page tables',
    audit: { coverage: 'none', found: [], note: 'Nothing covers paging or address translation.' },
    concepts: ['virtual-memory'],
  },
  {
    id: 'page-faults',
    title: 'Page faults',
    audit: { coverage: 'none', found: [], note: 'Nothing covers them.' },
    concepts: ['virtual-memory'],
  },
  {
    id: 'stack-and-heap',
    title: 'Stack and heap',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'java-runtime-006' },
        { kind: 'question', id: 'algorithms-complexity-005' },
        { kind: 'question', id: 'java-runtime-008' },
        { kind: 'question', id: 'java-runtime-010' },
        { kind: 'primer', id: 'java-jvm/jvm-runtime' },
        { kind: 'primer', id: 'algorithms/complexity-analysis' },
        { kind: 'flashcard', id: 'concept-algorithms-recursion-space' },
      ],
      note: 'JVM stack vs heap, stack overflow from recursion and escape analysis are assessed; the process-level stack/heap layout (brk, mmap, guard pages) is not.',
    },
    concepts: ['stack-and-heap'],
  },
  {
    id: 'file-systems',
    title: 'File systems',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'infra-containers-004' },
        { kind: 'question', id: 'infra-kubernetes-007' },
        { kind: 'primer', id: 'infrastructure/containers' },
        { kind: 'flashcard', id: 'concept-infra-image-container-layer' },
      ],
      note: 'Container layered filesystems, copy-on-write and persistent volumes are covered; inodes, directories, journaling and the page cache are not.',
    },
    concepts: ['files-and-directories'],
  },
  {
    id: 'file-descriptors',
    title: 'File descriptors',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Only passing mentions (open descriptors in merges and fork inheritance); nothing assesses them or the ulimit.',
    },
    concepts: ['file-descriptor'],
  },
  {
    id: 'blocking-and-non-blocking-io',
    title: 'Blocking and non-blocking I/O',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'python-runtime-002' },
        { kind: 'question', id: 'python-runtime-006' },
        { kind: 'question', id: 'concurrency-executors-001' },
        { kind: 'question', id: 'spring-web-002' },
        { kind: 'primer', id: 'python/runtime-concurrency' },
        { kind: 'primer', id: 'spring-hibernate/web-cloud' },
      ],
      note: 'Blocking calls on event loops and pools, and thread-per-request vs event-loop models, are assessed; select/epoll, O_NONBLOCK and OS-level I/O are not.',
    },
    concepts: ['system-call'],
  },
  {
    id: 'signals',
    title: 'Signals',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'sre-incidents-005' },
        { kind: 'question', id: 'infra-containers-002' },
        { kind: 'question', id: 'infra-kubernetes-002' },
        { kind: 'primer', id: 'infrastructure/containers' },
        { kind: 'flashcard', id: 'concept-infra-pid-1-signals' },
      ],
      note: 'SIGTERM graceful shutdown, PID 1 and SIGQUIT thread dumps are covered; signal handlers, SIGKILL/SIGINT semantics and masking are not.',
    },
    concepts: ['unix-signals'],
  },
  {
    id: 'synchronization-primitives',
    title: 'Synchronization primitives',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'concurrency-locks-005' },
        { kind: 'question', id: 'concurrency-coordination-004' },
        { kind: 'question', id: 'concurrency-coordination-007' },
        { kind: 'question', id: 'concurrency-locks-007' },
        { kind: 'question', id: 'concurrency-locks-006' },
        { kind: 'question', id: 'concurrency-jmm-005' },
        { kind: 'primer', id: 'concurrency/locks-atomics' },
        { kind: 'primer', id: 'concurrency/memory-model' },
        { kind: 'flashcard', id: 'concept-concurrency-latch-barrier-semaphore' },
        { kind: 'flashcard', id: 'concept-concurrency-reentrantlock-vs-synchronized' },
      ],
      note: 'Monitors, locks, semaphores, latches and condition variables are covered thoroughly at the Java level; OS mutexes/futexes and spinlocks are not.',
    },
    concepts: ['shared-mutable-state'],
  },
  {
    id: 'deadlocks',
    title: 'Deadlocks',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'concurrency-locks-001' },
        { kind: 'question', id: 'concurrency-locks-010' },
        { kind: 'question', id: 'concurrency-executors-007' },
        { kind: 'question', id: 'concurrency-coordination-009' },
        { kind: 'primer', id: 'concurrency/locks-atomics' },
        { kind: 'flashcard', id: 'concept-concurrency-deadlock-livelock-starvation' },
        { kind: 'incident', id: 'incident-postgres-deadlocks' },
      ],
      note: 'Lock-ordering deadlocks, thread-starvation deadlocks and thread-dump diagnosis are covered; the four Coffman conditions and resource-allocation graphs are not named.',
    },
    concepts: ['deadlock'],
  },
  {
    id: 'resource-management',
    title: 'Resource management',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'infra-kubernetes-003' },
        { kind: 'question', id: 'infra-containers-009' },
        { kind: 'question', id: 'infra-kubernetes-008' },
        { kind: 'question', id: 'spring-web-005' },
        { kind: 'question', id: 'concurrency-coordination-005' },
        { kind: 'primer', id: 'infrastructure/kubernetes' },
        { kind: 'flashcard', id: 'concept-infra-requests-vs-limits' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'CPU and memory requests/limits, OOM kills, pool and concurrency limits are assessed; OS-level quotas, ulimits and swap are not.',
    },
    concepts: ['container-isolation', 'file-descriptor'],
  },
  {
    id: 'containers-as-os-isolation',
    title: 'Containers as OS-level isolation',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'infra-containers-004' },
        { kind: 'question', id: 'infra-containers-002' },
        { kind: 'question', id: 'infra-containers-005' },
        { kind: 'question', id: 'infra-containers-009' },
        { kind: 'question', id: 'infra-kubernetes-003' },
        { kind: 'primer', id: 'infrastructure/containers' },
        { kind: 'flashcard', id: 'concept-infra-image-container-layer' },
        { kind: 'flashcard', id: 'concept-infra-requests-vs-limits' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'The primer explains namespaces and cgroups and items cover layers, networking, limits and PID 1; no item directly tests namespace types or cgroup mechanics, and security isolation is thin.',
    },
    concepts: ['container-isolation'],
  },
])
