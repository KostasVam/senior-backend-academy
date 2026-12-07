/**
 * Foundations checklist: computer-architecture.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('computer-architecture', [
  {
    id: 'binary-and-hexadecimal-representation',
    title: 'Binary and hexadecimal representation',
    audit: { coverage: 'none', found: [], note: 'No item covers number bases, bit patterns or hex notation.' },
    concepts: ['binary-representation'],
  },
  {
    id: 'bits-and-bytes',
    title: 'Bits and bytes',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Only JVM object sizing touches byte counts (java-runtime-010 is about boxing footprint); bit-level concepts, endianness, masks and shifts are absent.',
    },
    concepts: ['binary-representation'],
  },
  {
    id: 'signed-and-unsigned-integers',
    title: 'Signed and unsigned integers',
    audit: { coverage: 'none', found: [], note: 'Nothing covers signed vs unsigned types or sign extension.' },
    concepts: ['binary-representation'],
  },
  {
    id: 'integer-overflow',
    title: 'Integer overflow',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'testing-strategy-008' },
        { kind: 'exercise', id: 'exercise-py-allocate' },
      ],
      note: 'Silent overflow of summingLong/long money arithmetic is mentioned in advanced items and Math.addExact in passing; wrap-around mechanics are not assessed.',
    },
    concepts: ['binary-representation'],
  },
  {
    id: 'twos-complement',
    title: "Two's complement",
    audit: { coverage: 'none', found: [], note: 'Nothing covers it.' },
    concepts: ['binary-representation'],
  },
  {
    id: 'floating-point-representation',
    title: 'Floating-point representation',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'financial-precision-004' },
        { kind: 'question', id: 'financial-precision-005' },
        { kind: 'question', id: 'financial-precision-001' },
        { kind: 'question', id: 'financial-precision-007' },
        { kind: 'question', id: 'java-contracts-010' },
        { kind: 'primer', id: 'financial/numeric-precision' },
        { kind: 'flashcard', id: 'concept-financial-binary-fractions' },
        { kind: 'exercise', id: 'exercise-py-allocate' },
      ],
      note: 'IEEE 754 inexactness, 0.1+0.2, rounding and NaN equality are well covered for money; bit layout (sign/exponent/mantissa), denormals and precision limits are not.',
    },
    concepts: ['floating-point'],
  },
  {
    id: 'cpu-instructions',
    title: 'CPU instructions',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Nothing covers instruction sets, fetch-decode-execute or machine code.',
    },
    deferred:
      'Instruction sets and the fetch-decode-execute cycle are rarely needed by backend engineers beyond the pipeline view in cpu-pipelines; a full treatment (machine code, assembly) is out of scope for this batch.',
  },
  {
    id: 'registers',
    title: 'Registers',
    audit: { coverage: 'none', found: [], note: 'Nothing covers CPU registers.' },
    deferred:
      'Register-level detail is hidden by compilers and the JVM and almost never asked in backend interviews; the memory hierarchy lesson places registers at the top of the latency order, which covers the practical point.',
  },
  {
    id: 'arithmetic-logic-units',
    title: 'Arithmetic logic units',
    audit: { coverage: 'none', found: [], note: 'Nothing covers ALUs.' },
    deferred:
      'ALU internals (adders, gates, carry chains) have no backend application beyond the integer behaviour taught in the binary-representation lesson; deferred as low value for this audience.',
  },
  {
    id: 'memory-hierarchy',
    title: 'Memory hierarchy',
    audit: { coverage: 'none', found: [], note: 'Nothing explains registers/cache/RAM/disk latency tiers as a topic.' },
    concepts: ['memory-hierarchy'],
  },
  {
    id: 'cpu-caches',
    title: 'CPU caches',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'concurrency-locks-003' },
        { kind: 'primer', id: 'concurrency/locks-atomics' },
      ],
      note: 'Cache-line bouncing under contended atomics and LongAdder padding appear in one advanced item; cache levels, coherence and line size are not taught.',
    },
    concepts: ['memory-hierarchy'],
  },
  {
    id: 'cache-locality',
    title: 'Cache locality',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-structures-006' },
        { kind: 'question', id: 'concurrency-locks-003' },
        { kind: 'primer', id: 'algorithms/core-structures' },
      ],
      note: 'Cache-line cost of binary-search probes is mentioned in an explanation and false sharing in an advanced item; spatial/temporal locality and array vs linked-structure traversal are not assessed.',
    },
    concepts: ['memory-hierarchy'],
  },
  {
    id: 'main-memory',
    title: 'Main memory',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'java-runtime-006' },
        { kind: 'question', id: 'java-runtime-010' },
        { kind: 'question', id: 'java-runtime-001' },
        { kind: 'primer', id: 'java-jvm/jvm-runtime' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'JVM memory areas, object footprint and native vs heap memory are assessed; RAM as hardware, latency, bandwidth and NUMA are missing.',
    },
    concepts: ['memory-hierarchy'],
  },
  {
    id: 'persistent-storage',
    title: 'Persistent storage',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'redis-ha-004' },
        { kind: 'question', id: 'redis-ha-003' },
        { kind: 'question', id: 'databases-ops-003' },
        { kind: 'primer', id: 'redis-caching/persistence-ha' },
        { kind: 'primer', id: 'databases/internals-operations' },
      ],
      note: 'fsync, WAL and appendfsync durability trade-offs are covered; disk vs SSD, block devices, IOPS and the OS page cache are not.',
    },
    concepts: ['storage-and-durability'],
  },
  {
    id: 'basic-processor-pipelines',
    title: 'Basic processor pipelines',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Nothing covers pipelining, branch prediction or instruction-level parallelism.',
    },
    concepts: ['cpu-pipelines'],
  },
  {
    id: 'multicore-processors',
    title: 'Multicore processors',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'concurrency-locks-008' },
        { kind: 'question', id: 'python-runtime-001' },
        { kind: 'question', id: 'infra-containers-009' },
        { kind: 'question', id: 'concurrency-locks-003' },
        { kind: 'primer', id: 'python/runtime-concurrency' },
      ],
      note: 'Amdahl-style limits, the GIL, cores seen by a JVM and cache-line contention appear only in advanced/expert items; no item explains cores, shared caches or hardware threads.',
    },
    concepts: ['multicore-memory-ordering'],
  },
  {
    id: 'memory-barriers-conceptual',
    title: 'Memory barriers (conceptual)',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'concurrency-jmm-002' },
        { kind: 'question', id: 'concurrency-jmm-005' },
        { kind: 'question', id: 'concurrency-jmm-006' },
        { kind: 'question', id: 'concurrency-jmm-008' },
        { kind: 'question', id: 'concurrency-jmm-001' },
        { kind: 'primer', id: 'concurrency/memory-model' },
        { kind: 'flashcard', id: 'concept-concurrency-happens-before' },
      ],
      note: 'Visibility, reordering and happens-before are covered at the Java Memory Model level; hardware reordering, store buffers and fences are not explained.',
    },
    concepts: ['multicore-memory-ordering'],
  },
  {
    id: 'hardware-vs-software-abstractions',
    title: 'Hardware versus software abstractions',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item contrasts what hardware provides with what OS, VM or language layers add.',
    },
    deferred:
      'This topic is a survey of layers (hardware, OS, VM, language) with no single assessable idea; the pieces are taught as the system-call, virtual-memory and memory-model concepts in other domains.',
  },
])
