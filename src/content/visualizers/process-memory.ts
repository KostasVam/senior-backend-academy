import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'process-memory',
  title: 'Process memory: stack frames, the heap, garbage collection and resident pages',
  area: 'foundations',
  summary:
    'Follow one thread’s stack and a garbage-collected heap. See frames pushed and popped, objects that wait for the collector or outlive their method, a stack overflow, and why resident memory is not the same as live data.',
  objectives: [
    { concept: 'stack-and-heap', objective: 'stack-heap-roles' },
    { concept: 'stack-and-heap', objective: 'stack-depth-overflow' },
    { concept: 'stack-and-heap', objective: 'heap-allocation-escape' },
    { concept: 'virtual-memory', objective: 'vm-resident-vs-virtual' },
  ],
  level: 2,
  minutes: 10,
  prerequisites: [],
  learn: [
    'Why locals live in stack frames and disappear when a method returns.',
    'Why an object stays on the heap after its frame is gone, until a collection finds it unreachable.',
    'How returning a reference lets an object outlive the method that created it.',
    'Why a fixed-size stack overflows after a bounded depth, however much heap is free.',
    'The difference between reserved (virtual), resident and live memory.',
  ],
  assumptions: [
    'There is one thread with one fixed-size stack, and objects are reachable only from locals in stack frames.',
    'A page becomes resident when it is first touched (a page fault), and in this model the collector reuses freed heap pages instead of returning them to the operating system.',
    'The collector is a simple mark-and-compact one: it marks from the frames, frees what is unreachable and compacts the survivors to the start of the heap.',
  ],
  simplifications: [
    'Tiny sizes: a 16 KiB stack, a 64 KiB heap, 1 KiB frames and 3 KiB objects.',
    'One thread, no references between objects, and no generations.',
    'Addresses are chosen for readability.',
    'A StackOverflowError pops every frame above main and main catches it; real programs unwind to whichever handler catches it.',
    'Every object is allocated on the heap; a real JIT compiler can sometimes avoid that through escape analysis.',
    'Roots other than stack locals (static fields, other threads) are not modelled, and a JIT-compiled method may let an object become unreachable before its frame is popped.',
    'Real JVMs differ in when, and whether, they return freed heap to the operating system. The model only shows that freeing objects does not by itself shrink resident memory.',
  ],
  scenarios: ['frames-and-objects', 'object-escapes', 'stack-overflow', 'virtual-vs-resident'],
  predictions: [
    {
      id: 'after-return',
      scenario: 'frames-and-objects',
      beforeStep: 4,
      prompt:
        'handle() created an Order and holds it in the local order. price() has already returned. Now handle() returns. What happens to Order#1?',
      options: [
        { id: 'until-gc', text: 'It stays in memory, unreachable, until the collector runs.' },
        { id: 'gone', text: 'It is freed at once, with the frame.' },
      ],
      answer: 'until-gc',
      explanation:
        'Popping the frame removes the local order, but the object lives on the heap. Nothing refers to it any more, so it is garbage, yet it is only freed when the collector next runs. The misconception behind "gone": thinking a garbage-collected language frees memory when a scope ends, as stack variables are; only the reference vanishes with the frame, not the object. Measured on JDK 17: after the method returned, about 200 MiB stayed in use until System.gc() (G1 reports 401 because of humongous regions).',
    },
    {
      id: 'escaped-gc',
      scenario: 'object-escapes',
      beforeStep: 3,
      prompt:
        'create() returned its Order to main, which stored the reference in result. The collector now runs. What happens to Order#1?',
      options: [
        { id: 'kept', text: 'It is kept: main still refers to it.' },
        { id: 'freed', text: 'It is freed: the method that created it has returned.' },
      ],
      answer: 'kept',
      explanation:
        'Reachability, not the creating method, decides whether an object survives. A frame in main still holds a reference, so the collector keeps the object. The misconception behind "freed": tying an object’s lifetime to the method that created it. That is true of the frame’s locals, not of heap objects. The same rule explains leaks: a static collection is a reference that never goes away.',
    },
    {
      id: 'overflow-call',
      scenario: 'stack-overflow',
      beforeStep: 15,
      prompt:
        'recurse() has been called 15 times, so 16 KiB of the 16 KiB stack are in use (main plus 15 frames of 1 KiB). The next action calls recurse() again. What happens?',
      options: [
        { id: 'stack-overflow', text: 'StackOverflowError: there is no room for another frame.' },
        { id: 'fits', text: 'The call succeeds: plenty of heap is free.' },
      ],
      answer: 'stack-overflow',
      explanation:
        'Frames live on the stack, not the heap. When the stack is full the call fails, and free heap does not help. The misconception behind "fits": treating memory as one pool. The stack has its own fixed size (on the JVM set by -Xss), so deep or unbounded recursion fails while heap is free (510 MiB in the JDK 17 test); with -Xint, 1 MiB of stack allowed about 11,000 simple frames.',
    },
    {
      id: 'resident-after-gc',
      scenario: 'virtual-vs-resident',
      beforeStep: 5,
      prompt:
        'Three buffers have made the heap pages they occupy resident, and two buffers are now unreachable. The collector runs and frees them. Does resident memory drop?',
      options: [
        { id: 'stays', text: 'No: the pages stay resident and are reused for later objects.' },
        { id: 'drops', text: 'Yes: freed objects return their pages to the operating system.' },
      ],
      answer: 'stays',
      explanation:
        'In this model the collector reuses freed pages and does not return them, so live data shrinks while resident memory does not. "Drops" is not guaranteed: equating the heap figure the program sees with what the operating system has resident. Real JVMs differ by collector: in a JDK 17 test, SerialGC kept its committed heap and Windows working set after a full collection, ParallelGC shrank partly, and G1 (the JDK 17 default) released most of it (266 to 74 MiB working set). Either way, free heap inside the JVM and memory returned to the OS are separate things.',
    },
  ],
  checks: ['java-runtime-006', 'java-runtime-008', 'java-runtime-013'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-jvm-memory-leak',
      why: 'The simulation shows that the collector frees only what is unreachable. Heap occupancy after collections reflects what is still reachable; examine that series over time, the GC time, and what the heap dump says is keeping objects alive. Static fields as roots are not modelled in the simulation.',
    },
    {
      kind: 'incident',
      id: 'incident-k8s-oomkilled',
      why: 'Use the split between reserved, resident and live memory as a lens on the evidence: decide which figures come from the JVM and which from the container or the kernel, and which memory kind each of them measures.',
    },
  ],
  references: [
    {
      title:
        'The Java Virtual Machine Specification, Java SE 21, chapter 2: The Structure of the Java Virtual Machine (run-time data areas)',
      url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html',
      kind: 'spec',
    },
    {
      title: 'Java SE 21 API: java.lang.StackOverflowError',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/StackOverflowError.html',
      kind: 'official',
    },
    {
      title: 'Operating Systems: Three Easy Pieces (Arpaci-Dusseau), chapters on address spaces and paging',
      kind: 'book',
      locator: 'Chapters The Abstraction: Address Spaces, Introduction to Paging, and Swapping: Mechanisms',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation', 'versions'],
    fingerprint: '7ec680cc81ea742e',
    limitations:
      'Partly compared with Temurin JDK 17.0.15 on Windows 11 in local experiments (experiments/process-memory): reachability (WeakReference), static-root leak and stack depth vs -Xss matched; heap release depends on collector (Serial kept pages, G1 released), as the entry says. Windows working set is not Linux RSS. Not tested: JIT liveness, Linux, containers, NMT detail. No human review.',
  },
})
