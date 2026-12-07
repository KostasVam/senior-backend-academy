import { defineLessons } from '../define'

/**
 * Part 4.1: the memory hierarchy, cache lines and locality, storage devices, the page cache and
 * durability. Latency figures are orders of magnitude, as the concept states, not measurements.
 * Practice reuses existing mapped items.
 */
export default defineLessons([
  {
    id: 'hardware-memory-hierarchy-and-storage',
    title: 'The memory hierarchy, locality, storage and durability',
    objectives: [
      { concept: 'memory-hierarchy', objective: 'memhier-order' },
      { concept: 'memory-hierarchy', objective: 'memhier-locality' },
      { concept: 'storage-and-durability', objective: 'st-devices' },
      { concept: 'storage-and-durability', objective: 'st-durability' },
    ],
    level: 2,
    prerequisites: [],
    minutes: 45,
    segments: [
      {
        id: 'hierarchy-explained',
        type: 'explanation',
        title: 'Why memory comes in levels, and what a cache line is',
        depths: {
          refresher: [
            '- Storage is a **hierarchy**: registers, CPU caches (L1, L2, L3), main memory, solid-state storage, spinning disks, then the network. Each level is bigger and slower than the one above, by orders of magnitude: nanoseconds for caches and memory, tens to hundreds of microseconds for flash, milliseconds for disks and for a wide-area round trip.',
            '- Data moves between memory and the cache in **cache lines** of typically 64 bytes, so reading one element also loads its neighbours. Code that uses nearby data (**spatial locality**) or the same data again soon (**temporal locality**) runs much faster than code that jumps around.',
            '- An array scan beats a linked-list walk of the same length for that reason. Counters updated by different threads on the **same cache line** slow each other down (**false sharing**), because the line is passed between cores.',
          ].join('\n'),
          foundational: [
            'A processor can do arithmetic much faster than memory can supply data. To hide this, computers keep recently used data in small, fast **caches** close to the core. Going down the hierarchy, each level is larger and slower:',
            '',
            '- **Registers**: part of the core, accessed within a cycle.',
            '- **CPU caches** (L1, L2, L3): kilobytes to tens of megabytes, a few to a few tens of cycles away (Drepper’s table for a Pentium M lists about 3 cycles for L1 and 14 for L2). L1 is per core and smallest; L3 is usually shared between cores.',
            '- **Main memory (DRAM)**: gigabytes, hundreds of cycles away (about 240 in the same table), which is roughly a hundred nanoseconds on a processor of a few GHz. It loses its contents when power is removed and is read and written in cache lines.',
            '- **Solid-state storage**: terabytes, tens to hundreds of microseconds for a random read.',
            '- **Spinning disks**: milliseconds for a random read, because of the mechanical seek.',
            '- **The network**: a round trip inside a data centre is often of the same order as an SSD read; across distant regions it is tens of milliseconds or more.',
            '',
            'The numbers shift with hardware and the Pentium M table dates from 2007, but the **ratios** matter: each step is roughly 10 to 1,000 times slower, so the cost of a program is often decided by how many times it must go down a level, not by the number of instructions.',
            '',
            '**Cache lines and locality.** Memory is transferred to the cache in blocks called **cache lines**, typically 64 bytes. Reading one 4-byte `int` from an array loads the 16 `int`s on its line. A sequential scan of an array therefore misses once per 16 elements (and hardware prefetching often hides even that). A linked list stores each element in a separate object that may sit anywhere in memory, so every hop can load a fresh line: the same number of steps, up to 16 times as many line fetches for `int`-sized elements. Big-O counts steps, not line fetches. This is **spatial locality**; **temporal locality** is reusing data while it is still cached, as a loop over a small working set does.',
            '',
            '**False sharing.** Two threads that update different variables on the same 64-byte line force the line to bounce between their cores, because a core must own a line to write it. Eight 8-byte counters in an array fit on one line, so eight threads updating one counter each still contend. Padding each counter to its own line, or using a structure designed for it such as `LongAdder`, removes the contention.',
            '',
            '**Common misconceptions.** Believing two O(n) traversals cost the same; believing memory access is uniformly fast; believing threads touching different variables cannot slow each other down.',
          ].join('\n'),
          production: [
            '- Prefer contiguous structures (arrays, `ArrayList`, primitive arrays, columnar layouts) for hot scans. A `LinkedList` rarely wins.',
            '- Batch and sort accesses to storage or memory so that they are sequential, and keep the hot working set small enough to stay in cache.',
            '- For heavily contended counters across cores, use per-thread cells combined on read (`LongAdder`) rather than one shared atomic.',
            '- Treat latency tables as orders of magnitude. Measure on the real hardware before tuning.',
          ].join('\n'),
        },
        simplifications: [
          'Cache associativity, replacement policies, prefetching and cache coherence protocols are not described.',
          'Latency figures are orders of magnitude; the exact values depend on the processor and the system.',
        ],
      },
      {
        id: 'locality-arithmetic',
        type: 'worked-example',
        title: 'Worked example: cache lines touched by an array and by a list',
        problem:
          'A service sums one million `int` values. In version A they are in an `int[]`. In version B each value sits in its own heap object, linked in a list, and the objects are scattered in memory. Assuming 64-byte cache lines, how many cache lines can each version have to load from main memory, at most?',
        assumptions: [
          '4-byte `int`, 64-byte cache line, no prefetching, nothing is in cache at the start.',
          'In version B every node is on a different cache line, which is the worst case.',
        ],
        steps: [
          {
            text: 'Version A stores 1,000,000 × 4 bytes = 4,000,000 bytes contiguously. Divide by the line size.',
            why: 'A contiguous array is read line by line, and each line serves every element it contains.',
            state: '4,000,000 / 64 = 62,500 lines',
          },
          {
            text: 'Version B reads 1,000,000 nodes, each on its own line. Count the loads in the worst case.',
            why: 'Following a pointer to an unrelated address gives the cache no reason to hold it.',
            learnerCompletes: true,
            state: 'up to 1,000,000 line loads',
          },
          {
            text: 'Compare: 1,000,000 / 62,500 = 16. Both versions do 1,000,000 additions, which is O(n) for both.',
            why: 'The ratio is the number of `int`s per line, 64 / 4. The step count is the same, the memory traffic is not.',
          },
          {
            text: 'Now take eight threads that each increment their own `long` counter in an array `long[8]`. The array is 8 × 8 = 64 bytes. Decide how many cache lines the counters occupy and what that means for the threads.',
            why: 'False sharing arises when logically independent data shares a line.',
            state: 'one line: every write by one thread invalidates the line in the other cores’ caches',
          },
        ],
        result:
          'Version A loads at most 62,500 cache lines and version B up to 1,000,000: 16 times as many, for the same number of steps. The eight counters fit on one 64-byte line, so the threads contend even though they never touch the same variable. Padding to 8 × 64 = 512 bytes gives each counter its own line.',
        incorrectApproach: {
          approach:
            'Concluding that array and list traversals cost the same because both are O(n), and that threads using different counters cannot slow each other.',
          whyItFails:
            'Big-O counts operations, not memory traffic or ownership of cache lines. The list’s hops cost far more per step, and cores gain and lose ownership of whole lines, not of single variables.',
        },
        next: { kind: 'question', id: 'algorithms-complexity-014' },
      },
      {
        id: 'storage-explained',
        type: 'explanation',
        title: 'Storage devices, the page cache and durability',
        depths: {
          refresher: [
            '- A random read on a **spinning disk** pays a seek plus half a rotation. A 5,400 rpm laptop drive (seek about 12 ms, half a rotation 5.56 ms) needs roughly 17.6 ms, about 57 random reads per second. An **SSD** has no moving parts and answers a random read in about 50 to 200 microseconds.',
            '- Sequential access avoids most seeks, so append-only logs suit disks. Capacity, throughput and IOPS are different limits.',
            '- A `write()` returns once the data is in the OS **page cache** (RAM). It reaches the device later, in the background. It is **durable** only after `fsync` (or a synchronous write) completes. A power failure can lose data that is still only in the page cache.',
            '- Databases and brokers choose how often to flush: every commit, every second, or leave it to the OS. That choice sets how many acknowledged writes can be lost.',
          ].join('\n'),
          foundational: [
            '**Devices.** A hard disk reads data from spinning platters. Before reading a random block it must move the head (**seek**, about 9 to 12 ms on common desktop and mobile drives) and wait for the sector to rotate under it (**rotational latency**, on average half a revolution, which is 60 / rpm / 2 seconds: 5.56 ms at 5,400 rpm). For a 5,400 rpm laptop drive one random read therefore takes about 12 + 5.56 = 17.6 ms, so a single disk performs at most around 57 random reads per second. Sequential reads avoid the repeated seeks and run at the transfer rate, which is why disks suit append-only logs and why databases batch and order their I/O. A solid-state drive stores data in flash with no moving parts: random reads take roughly 50 to 200 microseconds for consumer drives, so one request at a time already reaches thousands of reads per second. Flash still has limits: writes happen in pages but erasure in larger blocks, drives wear out, and cloud volumes impose provisioned IOPS and throughput limits.',
            '',
            '**Throughput, IOPS and latency are different.** A device can offer high throughput for large sequential transfers and few IOPS for random small ones. Size storage for the access pattern you have.',
            '',
            '**The page cache.** The operating system keeps recently read and written file data in spare RAM, the **page cache**. Reads that hit it never touch the device. Writes are normally **write-back**: `write()` copies the data into cache pages, marks them dirty and returns; the kernel writes the dirty pages to the device later. This makes writes fast, and it means that a successful `write()` does **not** say the data is safe.',
            '',
            'Where the data is at each step:',
            '',
            '- After `write()`: in the page cache. The write(2) manual page states that a successful return does not guarantee that the data has been committed to disk.',
            '- After `fsync(fd)`: the kernel has transferred the file’s modified data to the storage device and, as the man page says, this includes flushing the drive’s own cache if present, and the call returns after the device reports completion. Now it is durable. Making a *new file* durable also needs an `fsync` of its directory.',
            '',
            '**Matching settings to losses.** A database that writes its log and calls `fsync` before acknowledging a commit does not lose acknowledged commits on power failure (PostgreSQL commits are normally synchronous in this sense: the server waits for the transaction’s WAL records to be flushed to permanent storage). A store that flushes once per second can lose up to about a second of acknowledged writes; one that leaves flushing to the OS can lose whatever was dirty, which may be tens of seconds. Redis’s `appendfsync always`, `everysec` and `no` are those three choices. A snapshot-only setup loses everything since the last snapshot. Faster settings trade durability for latency, and a replica in another failure domain is a different kind of protection from a local flush.',
            '',
            '**Common misconceptions.** Believing a successful `write()` means the data is on disk; believing sequential and random I/O cost the same on a disk; reading “SSD” as “no durability concern” (an SSD’s own cache and the page cache still need flushing).',
          ].join('\n'),
          production: [
            '- Decide per data set what loss is acceptable: acknowledge after `fsync` for money and orders, accept `everysec` for caches and metrics.',
            '- Batch writes into one `fsync` (group commit) to keep durability with throughput.',
            '- Watch IOPS, queue depth and latency, not just throughput, on volumes that serve random access, and know the provisioned limit of the volume.',
            '- Use the OS page cache deliberately: leave memory free for it, and do not size a process heap so large that the cache is starved.',
          ].join('\n'),
        },
        simplifications: [
          'Storage controllers, RAID, filesystems’ journaling modes and flash translation layers are not described.',
        ],
      },
      {
        id: 'durability-ladder',
        type: 'diagram',
        title: 'Where a written byte is, step by step',
        purpose:
          'Notice that a write is acknowledged to the program long before it is durable. Only the last row is guaranteed to survive a power failure, and each step down the table costs time.',
        exhibit: {
          id: 'write-path',
          kind: 'table',
          title: 'The path of a write on a typical Linux system',
          columns: ['Step', 'Where the data is', 'Guaranteed to survive a power failure'],
          rows: [
            ['Application builds the record', 'Process memory', 'no'],
            ['write() returns', 'OS page cache (dirty page)', 'no: write(2) gives no guarantee of commit to disk'],
            ['Kernel writes back in the background', 'Device, maybe its volatile cache', 'not guaranteed'],
            ['fsync() returns', 'Storage device, flushed', 'yes (as far as the device honours the flush)'],
          ],
          caption: 'Follows the write(2) and fsync(2) manual pages.',
        },
        alt: 'A table of four steps on the path of a write, with a column saying whether the data is guaranteed to survive a power failure. While the application is building the record the data is in process memory and is not safe. After write returns it is in a dirty page in the OS page cache and the manual page gives no guarantee that it has been committed to disk. When the kernel writes back in the background it is on the device, maybe only in its volatile cache, so survival is not guaranteed. After fsync returns it is on the storage device, flushed, and survives a power failure, as far as the device honours the flush.',
      },
      {
        id: 'recall-latency-order',
        type: 'recall',
        title: 'Recall: access latency from registers to the network',
        item: { kind: 'question', id: 'algorithms-complexity-013' },
      },
      {
        id: 'apply-locality',
        type: 'application',
        title: 'Application: cache lines, array scans and shared counters',
        item: { kind: 'question', id: 'algorithms-complexity-014' },
      },
      {
        id: 'apply-disk-iops',
        type: 'application',
        title: 'Application: random reads per second from one disk',
        item: { kind: 'question', id: 'sysdesign-scaling-011' },
      },
      {
        id: 'apply-flush-settings',
        type: 'application',
        title: 'Application: what each persistence setting loses on power failure',
        item: { kind: 'question', id: 'redis-ha-004' },
      },
      {
        id: 'apply-wal-commit',
        type: 'application',
        title: 'Application: the order of a database commit with a synchronous standby',
        item: { kind: 'question', id: 'databases-ops-003' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Each level of the hierarchy is bigger and 10 to 1,000 times slower: caches and memory in nanoseconds, flash in tens to hundreds of microseconds, disks and wide-area round trips in milliseconds.',
          'Memory moves in cache lines of typically 64 bytes, so contiguous, sequential access is much faster than pointer chasing even when both are O(n).',
          'Counters updated by different threads on one cache line contend (false sharing); give each its own line or use `LongAdder`.',
          'A spinning disk manages some tens of random reads per second (a 5,400 rpm laptop drive about 57, at roughly 17.6 ms each); an SSD answers in tens to hundreds of microseconds.',
          'A successful `write()` reaches the page cache only. Data is durable after `fsync`; flush settings decide how many acknowledged writes a power failure can lose.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-latency-order',
        'apply-locality',
        'apply-disk-iops',
        'apply-flush-settings',
        'apply-wal-commit',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation'],
      fingerprint: 'cfa49d48b7e63beb',
      limitations:
        'Cache cycle counts and the 64-byte line checked against Drepper; HDD and SSD figures against Wikipedia summaries; fsync(2), write(2), PostgreSQL async-commit and Redis persistence pages fetched; arithmetic run in Python 3.11. Not verified: 16 ints per line and LongAdder advice are derived or general; page-cache survival of a process crash is not claimed.',
    },
  },
])
