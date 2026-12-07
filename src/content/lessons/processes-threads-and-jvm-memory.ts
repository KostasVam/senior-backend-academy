import { defineLessons } from '../define'

/**
 * Lesson for the process, thread and JVM memory family (Part 4, P4.5).
 * Every practice step reuses an existing, mapped item. The container-sizing budget, the
 * per-thread stack size and the definition of a managed-memory leak are taught here by
 * explanation and the worked example, because no item assesses them directly.
 */
export default defineLessons([
  {
    id: 'processes-threads-and-jvm-memory',
    title: 'Processes, threads and JVM memory',
    objectives: [
      { concept: 'stack-and-heap', objective: 'stack-heap-roles' },
      { concept: 'stack-and-heap', objective: 'stack-depth-overflow' },
      { concept: 'jvm-memory-areas', objective: 'jvm-areas-names' },
      { concept: 'jvm-memory-areas', objective: 'jvm-container-limit' },
      { concept: 'garbage-collection', objective: 'gc-reachability-generations' },
      { concept: 'managed-memory-leak', objective: 'leak-find-reference' },
    ],
    level: 2,
    prerequisites: ['process', 'thread', 'virtual-memory'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['process', 'thread', 'virtual-memory'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: where the JVM keeps each kind of data',
        items: [{ kind: 'question', id: 'java-runtime-006' }],
      },
      {
        id: 'process-to-stack-and-heap',
        type: 'explanation',
        title: 'From a process to the stack and the heap',
        depths: {
          refresher: [
            '- A **process** is a running program with its own virtual address space. A **thread** is a unit of execution inside a process.',
            '- Threads of one process **share** the address space (so the heap and the open files). Each thread **owns** its call stack and its registers.',
            '- The **stack** holds a frame per active method call: local variables and the return address. A frame is freed when the call returns. The stack has a fixed maximum size.',
            '- The **heap** holds objects that live beyond one call. It is shared by all threads and, in Java, reclaimed by the garbage collector.',
            '- Deep recursion needs one frame per level, so it can exhaust the stack (`StackOverflowError`) while the heap is almost empty. Java does not remove tail calls.',
            '- **Virtual size** is the address space a process has mapped. **Resident size (RSS)** is the part currently backed by physical memory. Resident memory, not virtual size, is what counts against a container limit.',
          ].join('\n'),
          foundational: [
            'A **program** is a file on disk. A **process** is that program running: the kernel gives it a private **virtual address space**, a process id, open file descriptors and at least one thread. One process cannot read another’s memory unless both use an explicit mechanism such as a socket or a shared mapping.',
            '',
            'A **thread** is one line of execution inside a process. All threads of a process **share** the address space, so they see the same heap, and they share the open files. Each thread **owns** its program counter, its registers and its **call stack**. Switching the CPU from one thread to another is a **context switch**. Between threads of the same process it is usually cheaper than between processes, because the address space stays the same.',
            '',
            'The two places where a program keeps data differ in lifetime:',
            '',
            '- The **call stack** has one **frame** per method call that has not returned yet. A frame holds the local variables, the return address and some bookkeeping. When the method returns, its frame is popped and the space is reused at once. Nothing has to find and free it.',
            '- The **heap** holds data that must outlive the call that created it. In Java every object and array lives there. The heap is shared by all threads, and in a managed runtime a **garbage collector** decides when an object is no longer needed.',
            '',
            'A local variable of reference type sits in a stack frame, but the object it points to sits on the heap. The frame holds only the reference.',
            '',
            'The stack has a **fixed maximum size**, chosen when the thread is created. Every call that has not returned uses part of it. Recursion that goes 200,000 levels deep needs 200,000 frames, so it can overflow the stack while the heap is nearly empty. Java reports this as `StackOverflowError`. The Java compiler and the JVM do not turn a tail call into a loop, so writing the recursive call last does not save the frame.',
            '',
            'Finally, memory is **virtual**. The kernel hands out address space in fixed-size **pages** and attaches physical memory to a page only when the process first touches it. **Virtual size** is the total address space a process has mapped. **Resident size** (RSS) is the part that is in physical memory now. A process can map far more than it uses, and only the resident part consumes the memory a container limit is measured against.',
          ].join('\n'),
          mechanism: [
            '**Process and threads.** On Linux a thread is a schedulable entity that shares the address space, file descriptor table and other resources of its process. A HotSpot platform thread is one OS thread. When the scheduler switches between two threads of one process, the page tables stay the same. A switch to a thread of another process also changes the address space, which costs more and can cool the CPU caches.',
            '',
            '**Stack of a thread.** When the JVM creates a Java thread, it asks the OS for a stack of a fixed size. On Linux x64 the default is 1 MiB (`-Xss1m`); `-Xss` changes it for new threads. The JVM **reserves** that address range up front, but the kernel attaches physical pages only as the thread touches them, so a thread that never recurses deeply uses only a small part of its stack. In `StackOverflowError`, the limit is the reserved size, not the amount of free RAM.',
            '',
            '**What a frame holds.** In the JVM specification each frame has an array of local variables, an operand stack and a reference to the runtime constant pool of the method’s class. Primitives are stored in the frame directly. For an object, the frame stores only the reference. The JVM can sometimes avoid allocating an object that never leaves the method (escape analysis), but it does not place whole objects on the stack as a general rule.',
            '',
            '**Lazy mapping.** The kernel keeps a page table per process that maps virtual pages to physical frames. A page that is mapped but untouched has no frame. The first access causes a **page fault**, and the kernel supplies a zeroed or file-backed page. This is why virtual size can be far larger than RSS, and why reserving address space is cheap.',
            '',
            '**Why recursion hurts.** Each active call adds a frame of a fixed size for that method. For a depth of *d*, stack use is *d* times the frame size, plus the frames of any callers. Allocating nothing on the heap does not help: the cost is stack space, O(d).',
          ].join('\n'),
          production: [
            '- **Recursion over data of unbounded depth** (comment threads, category trees, linked records) is a latent outage. One pathological record can overflow a request thread’s stack. Prefer a loop or an explicit stack, and validate depth when the data is written.',
            '- **Raising `-Xss` moves the limit; it does not remove it.** It applies to every new thread, so the reserved stack memory grows with the number of threads.',
            '- **A thread is not free.** Each platform thread reserves a stack and holds kernel structures. A pool of 200 threads is normal; an unbounded pool created per request is a memory and scheduling risk.',
            '- **Judge memory by resident size, not virtual size.** A large virtual size in `top` or `ps` is normal for a JVM. The container limit is compared with what is resident.',
            '- **Shared heap means shared mutable state.** Objects reachable from two threads need synchronisation or immutability. That is the subject of a later lesson.',
          ].join('\n'),
        },
        simplifications: [
          'The cost of a context switch is described only as cheaper or more expensive, without numbers: it depends on the hardware and the workload.',
          'Escape analysis is mentioned only as an exception. Its rules are not covered here.',
          'Thread creation, scheduling policies and JDK 21 virtual threads are left out.',
          'Page faults, the page cache and copy-on-write are reduced to lazy mapping and the difference between virtual and resident size.',
        ],
      },
      {
        id: 'recall-stack',
        type: 'recall',
        title: 'Recall: what recursion costs on the stack',
        item: { kind: 'question', id: 'algorithms-complexity-005' },
      },
      {
        id: 'jvm-memory-gc-leaks',
        type: 'explanation',
        title: 'JVM memory areas, garbage collection and leaks',
        depths: {
          refresher: [
            '- A HotSpot JVM process holds more than the heap: **thread stacks**, **Metaspace** (class metadata, in native memory), the **code cache** (JIT-compiled code), **direct buffers** and the collector’s own structures.',
            '- `-Xmx` bounds **only the Java heap**. The resident size of the process is larger, and the **container limit applies to the whole process**.',
            '- When the process crosses the limit, the kernel kills it with `SIGKILL`: exit code 137, `OOMKilled`. The JVM never throws, so the log has no `OutOfMemoryError`.',
            '- Container budget: `-Xmx` + Metaspace + (threads × stack size) + direct memory + code cache + other must fit under the limit.',
            '- The garbage collector frees an object when it is **not reachable** from a GC root. It cannot tell whether a reachable object will ever be used again.',
            '- A **managed-memory leak** is memory that stays reachable but is never used again. Find it by following the reference chain from a GC root.',
          ].join('\n'),
          foundational: [
            'The Java heap is one of several memory areas of a JVM process. Each area holds a different kind of data and is limited in a different way:',
            '',
            '- **Java heap**: all objects and arrays. Limited by `-Xmx`.',
            '- **Thread stacks**: one per thread, holding the frames of its calls. Each has a fixed maximum size, set by `-Xss`.',
            '- **Metaspace**: the class metadata of every loaded class. It is in **native memory**, outside the heap. It has no cap unless `-XX:MaxMetaspaceSize` is set.',
            '- **Code cache**: machine code produced by the JIT compiler.',
            '- **Direct buffers**: memory from `ByteBuffer.allocateDirect`. It is native memory, limited by `-XX:MaxDirectMemorySize`. Libraries that allocate native memory in other ways are not covered by that limit.',
            '- **Collector structures** and other internal memory: the JVM’s own bookkeeping.',
            '',
            'Because `-Xmx` limits only the first of these, a JVM with `-Xmx1g` will use more than 1 GiB of resident memory. A container memory limit applies to the **whole process**. When the process grows past it, the kernel’s OOM killer sends `SIGKILL`. The container shows the reason `OOMKilled` and exit code 137 (128 + 9). The JVM gets no chance to react, so there is no `OutOfMemoryError`, no heap dump and no shutdown hook. A restart with `OOMKilled` and a healthy heap points to the total of the areas, not to the heap.',
            '',
            'To size a container, add up the worst case of every area and compare the total with the limit. The worked example below does this with numbers.',
            '',
            'Inside the heap, the **garbage collector** decides what to free. It starts from **GC roots**: local variables in thread stacks, static fields and a few other references held by the JVM. Every object that can be reached by following references from a root is **live**. Everything else is garbage and its memory is reused. Most objects die young, so generational collectors such as G1 collect young objects more often than old ones. G1 is the collector the JVM selects on most configurations since Java 9; on small machines or containers it may select the Serial collector instead.',
            '',
            'This definition has a consequence. The collector knows only whether an object is **reachable**, not whether the program will **use** it again. A **memory leak** in a managed runtime is therefore memory that is still reachable but will never be used again, for example a task kept in a long-lived scheduler that captures a large array. The collector is working correctly: it cannot free what is reachable. The live set grows until the heap is full and the JVM throws `OutOfMemoryError: Java heap space`.',
          ].join('\n'),
          mechanism: [
            '**Reserved and committed.** The JVM reserves large address ranges, for example the whole heap up to `-Xmx` and a large range for compressed class space, but asks the OS to back only part of it. Native Memory Tracking (`-XX:NativeMemoryTracking=summary`, read with `jcmd <pid> VM.native_memory`) reports both numbers per category. Reserved is address space and costs nothing. **Committed** is memory the JVM has asked the OS to back, and it counts against the limit as its pages are touched. A large reserved number is not a problem.',
            '',
            '**Thread stacks.** The default thread stack size on Linux x64 is 1 MiB. With 200 platform threads the JVM reserves about 200 MiB of address space for stacks. Most of it becomes resident only if the threads recurse deeply. For a budget, take the worst case.',
            '',
            '**The kernel kills, not the JVM.** The container limit is a cgroup memory limit. When the process’s memory would exceed it and the kernel cannot reclaim enough, the kernel’s OOM killer picks a process in the cgroup and sends `SIGKILL`. A JVM-level error such as `OutOfMemoryError: Direct buffer memory` appears only when the JVM’s **own** limit for that area is reached first. If the kernel limit is lower than the JVM’s limits added together, the kernel wins.',
            '',
            '**Reachability.** A tracing collector marks every object reachable from the roots, then reclaims unmarked memory. The roots include the local variables and operand stacks of every thread’s frames and static fields. A path of references from a root keeps each object on it alive, whatever its size. Soft, weak and phantom references let a program ask for weaker treatment; the other references are strong.',
            '',
            '**How a leak looks.** A lambda passed to a long-lived component captures its variables. The chain *scheduler thread → work queue → task → lambda → captured array* is a path from a root, so the array stays live for as long as the task is queued. A periodic task that is never cancelled keeps it for ever. In a heap dump, the path to GC roots of a leaked object shows this chain.',
          ].join('\n'),
          production: [
            '- **Size from the limit down.** Subtract the non-heap worst case from the container limit, and set `-Xmx` to what remains, or use `-XX:MaxRAMPercentage`. Check the result with Native Memory Tracking under real load. Do not set `-Xmx` just under the container limit.',
            '- **Cap the pools the JVM can cap.** `-XX:MaxMetaspaceSize` and `-XX:MaxDirectMemorySize` turn a native leak into a clear `OutOfMemoryError` inside the JVM rather than a silent kill.',
            '- **Read the signature of the failure.** `OOMKilled` with no Java error and a flat heap means the whole process outgrew the limit. `OutOfMemoryError: Java heap space` with a rising live set after GC means a heap leak.',
            '- **Look at the right trend.** For a heap leak, watch heap used **after** collection over hours. For a native problem, watch the container working set and the direct-buffer and Metaspace metrics next to it.',
            '- **Review long-lived registrations.** Every `schedule`, `register` or `addListener` call needs a matching cancel or unregister. Lambdas hide what they capture.',
            '- **NMT does not see everything.** Memory that native libraries allocate directly with `malloc` is not in the Native Memory Tracking summary.',
          ].join('\n'),
        },
        simplifications: [
          'The container limit is described as applying to the resident memory of the process. The kernel also counts some other memory, such as page cache charged to the cgroup, which is left out.',
          'Compressed class space, code cache segments and the internals of collector structures are folded into Metaspace, code cache and “other”.',
          'GC roots are listed by example (thread stack variables and static fields). The full list in the JVM, such as JNI references, is not given.',
          'Generations are mentioned only as the reason young objects are collected more often. Collector phases and the choice of collector are not covered.',
          'The OOM killer’s choice of process within the cgroup is not described.',
        ],
      },
      {
        id: 'memory-areas-table',
        type: 'diagram',
        title: 'The areas of a JVM process and what limits each',
        purpose:
          'Notice that only the first row is bounded by `-Xmx`. Every other row has its own limit, or none, and all of them add up to what the container limit is compared with. The last row shows who acts when that total is crossed.',
        exhibit: {
          id: 'jvm-process-memory-areas',
          kind: 'table',
          title: 'Memory areas of a HotSpot JVM process (Java 17 or 21, Linux x64)',
          columns: ['Area', 'What it holds', 'What bounds it', 'What happens at the limit'],
          rows: [
            ['Java heap', 'Objects and arrays', '`-Xmx`', '`OutOfMemoryError: Java heap space`'],
            [
              'Thread stacks (one each)',
              'Frames of method calls: locals, return addresses',
              '`-Xss` per thread (1 MiB by default on Linux x64); the number of threads',
              '`StackOverflowError` in that thread',
            ],
            [
              'Metaspace',
              'Class metadata (native memory)',
              '`-XX:MaxMetaspaceSize`; no cap if not set',
              '`OutOfMemoryError: Metaspace` if a cap is set',
            ],
            [
              'Direct buffers',
              '`ByteBuffer.allocateDirect` memory (native memory)',
              '`-XX:MaxDirectMemorySize`',
              '`OutOfMemoryError: Direct buffer memory`',
            ],
            [
              'Code cache',
              'JIT-compiled machine code',
              '`-XX:ReservedCodeCacheSize`',
              'The JIT stops compiling new methods',
            ],
            [
              'Collector and other internal memory',
              'The JVM’s own bookkeeping',
              'Not set directly; it grows with the heap',
              'None of its own',
            ],
            [
              'The whole process',
              'All of the above, resident',
              'The container memory limit',
              'The kernel sends `SIGKILL`: `OOMKilled`, exit code 137, no Java error',
            ],
          ],
          caption: 'The process total is what the container limit applies to, not the heap alone.',
        },
        alt: 'A table with seven rows and four columns: area, what it holds, what bounds it, and what happens at the limit. The Java heap holds objects and is bounded by -Xmx, with OutOfMemoryError for Java heap space. Thread stacks hold call frames and are bounded by -Xss per thread, 1 MiB by default on Linux x64, with StackOverflowError. Metaspace holds class metadata and is bounded by MaxMetaspaceSize if set. Direct buffers are bounded by MaxDirectMemorySize. The code cache holds JIT code. Collector and other internal memory has no limit of its own. The whole process is bounded by the container memory limit, and at that limit the kernel sends SIGKILL, shown as OOMKilled with exit code 137 and no Java error.',
      },
      {
        id: 'budget-for-a-container',
        type: 'worked-example',
        title: 'Worked example: how large can -Xmx be in a 2 GiB container?',
        problem:
          'A Java 17 service runs in a container with a memory limit of 2 GiB (2048 MiB). It has 200 platform threads. You want the largest heap that still leaves the whole process under the limit in the worst case. The other limits are set explicitly: `-Xss1m`, `-XX:MaxMetaspaceSize=256m`, `-XX:MaxDirectMemorySize=256m` and `-XX:ReservedCodeCacheSize=128m`.',
        assumptions: [
          'OpenJDK 17, Linux x64. All 200 threads are Java threads started with `-Xss1m`.',
          'Worst case: every area is fully used at the same time. Real use is usually lower, which gives some margin.',
          'The collector structures, the stacks of the JVM’s own threads (GC, JIT compiler) and other internal memory are budgeted at a fixed allowance of 128 MiB. This is an estimate to be checked with Native Memory Tracking, not a JVM rule.',
          '1 GiB is 1024 MiB, so the limit is 2 × 1024 = 2048 MiB.',
        ],
        steps: [
          {
            text: 'List the non-heap areas and the limit of each. Metaspace: 256 MiB. Direct buffers: 256 MiB. Code cache: 128 MiB. Collector and other internal memory: 128 MiB. Thread stacks: to be computed.',
            why: 'Only the heap is set by `-Xmx`. The budget must name every other area, or the unnamed ones decide when the kernel kills the process.',
            state: 'Metaspace 256 · direct 256 · code cache 128 · other 128 · stacks ?',
          },
          {
            text: 'Compute the thread stacks: 200 threads × 1 MiB = 200 MiB.',
            why: 'The stack size is per thread, so the total grows with the thread count. With 1 MiB reserved for each, the worst case is every stack fully touched.',
            state: 'stacks = 200 × 1 = 200 MiB',
          },
          {
            text: 'Add the non-heap worst case: 256 + 200 + 256 + 128 + 128 = 968 MiB.',
            why: 'This is the amount of the limit that the heap cannot use. It is a worst case for the process, whatever the heap is doing.',
            state: '256 + 200 = 456 · 456 + 256 = 712 · 712 + 128 = 840 · 840 + 128 = 968',
          },
          {
            text: 'Subtract from the limit to find the room left for the heap. Then choose a round `-Xmx` at or below it.',
            why: 'The heap is the only area whose size you set to fit; the others are fixed by their own flags. The total of heap and non-heap must not exceed the limit.',
            learnerCompletes: true,
            state: '2048 − 968 = 1080 MiB available · choose `-Xmx1024m`',
          },
          {
            text: 'Check the total with the chosen heap: 1024 + 968 = 1992 MiB, which is under 2048 MiB with 2048 − 1992 = 56 MiB to spare.',
            why: 'A budget is only a claim until the sum is checked. The small margin is a reminder to confirm the real footprint with Native Memory Tracking under load, and to lower `-Xmx` or the thread count if the real numbers are higher.',
            state: 'heap 1024 + non-heap 968 = 1992 ≤ 2048',
          },
        ],
        result:
          'The largest round heap that fits is `-Xmx1024m`: the worst-case total is 1992 MiB, under the 2048 MiB limit. The heap is half of the container limit, and the other half goes to the rest of the process.',
        incorrectApproach: {
          approach:
            'Set `-Xmx` to a share of the container limit, for example 75% (`-Xmx1536m`), and treat the rest as free.',
          whyItFails:
            '`-Xmx` bounds only the heap. With the same non-heap worst case of 968 MiB the total is 1536 + 968 = 2504 MiB, which is 2504 − 2048 = 456 MiB over the limit. The process can be killed by the kernel while the heap is healthy, with no `OutOfMemoryError` in the log. A percentage is only a starting point and has to be checked against the real native footprint.',
        },
        next: { kind: 'question', id: 'java-runtime-001' },
      },
      {
        id: 'guided-container-limit',
        type: 'guided',
        title: 'Guided practice: a container killed with a healthy heap',
        item: { kind: 'question', id: 'java-runtime-001' },
        support:
          'Use the budget method: add the committed non-heap categories in the table, then add the room the heap may still grow into (maximum minus committed) and compare the total with the limit. Remember that reserved memory is only address space. Hints are available if you are stuck.',
      },
      {
        id: 'guided-reachability',
        type: 'guided',
        title: 'Guided practice: choosing a kind of reference',
        item: { kind: 'question', id: 'java-gc-005' },
        support:
          'For each requirement, ask what must be true of the object when the collector runs: always kept, kept while memory allows, dropped when nothing else needs it, or cleaned up after it is gone. Hints are available if you are stuck.',
      },
      {
        id: 'apply-restarts-every-nine-hours',
        type: 'application',
        title: 'Application: a pod that restarts every few hours',
        item: { kind: 'question', id: 'sre-incidents-006' },
      },
      {
        id: 'apply-leak-line',
        type: 'application',
        title: 'Application: the line that keeps the exports alive',
        item: { kind: 'question', id: 'java-gc-009' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Threads of one process share the address space and the heap. Each thread owns its call stack and registers.',
          'A stack frame is freed when the call returns, and the stack has a fixed maximum size. Deep recursion needs one frame per level, and Java does not remove tail calls.',
          'A JVM process holds the heap, thread stacks, Metaspace, direct buffers, the code cache and internal memory. `-Xmx` bounds only the heap.',
          'The container limit applies to the whole process. Crossing it ends in a kernel `SIGKILL` (`OOMKilled`, exit code 137) with no `OutOfMemoryError`.',
          'Budget a container by adding the worst case of every area: heap + Metaspace + (threads × stack size) + direct memory + code cache + other must fit under the limit.',
          'The collector frees what is unreachable from a GC root. It cannot know whether a reachable object will be used again.',
          'A managed-memory leak is memory that is reachable but never used again. Find it by following the reference chain from a root, such as a task that a long-lived scheduler holds.',
        ],
      },
    ],
    completion: { attempt: ['recall-stack', 'apply-restarts-every-nine-hours', 'apply-leak-line'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation'],
      fingerprint: '08a66fb85b1effa9',
      limitations:
        'Drafted and reviewed by models, no human review. JVM flags, defaults and collector selection checked in the Java 17 java command and GC tuning docs; budget arithmetic by hand. Kernel cgroup and OOM-killer claims and NMT coverage were not checked against kernel or HotSpot docs.',
    },
  },
])
