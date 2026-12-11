import { code, defineQuestions } from '@/content/define'

export default defineQuestions('java-jvm', 'gc-diagnostics', [
  {
    id: 'java-gc-001',
    tags: ['g1', 'zgc', 'parallel-gc', 'serial-gc', 'collector-choice'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'matching',
    title: 'Choosing a collector for four workloads',
    prompt:
      'Match each workload to the HotSpot collector that fits it best on a current LTS JDK (21). Each collector is used at most once.',
    left: [
      {
        id: 'batch',
        text: 'A nightly settlement batch on 32 cores with a 64 GB heap. Only the total run time matters; nobody notices a pause of several seconds.',
      },
      {
        id: 'low-latency',
        text: 'A pricing API with a 48 GB heap and a p99.9 target of 10 ms. Today, collection pauses of 150 to 300 ms dominate the tail. There is spare CPU and memory headroom.',
      },
      {
        id: 'general',
        text: 'An ordinary REST service with a 6 GB heap on 4 cores and a p99 target of 250 ms. The team wants sensible behaviour without GC tuning.',
      },
      {
        id: 'tiny',
        text: 'A small helper process in a container limited to 1 CPU and 512 MiB.',
      },
    ],
    right: [
      { id: 'parallel', text: 'Parallel GC (`-XX:+UseParallelGC`)' },
      { id: 'zgc', text: 'ZGC (`-XX:+UseZGC`, generational)' },
      { id: 'g1', text: 'G1 (`-XX:+UseG1GC`)' },
      { id: 'serial', text: 'Serial GC (`-XX:+UseSerialGC`)' },
      { id: 'epsilon', text: 'Epsilon (`-XX:+UseEpsilonGC`)' },
      { id: 'cms', text: 'Concurrent Mark Sweep (`-XX:+UseConcMarkSweepGC`)' },
    ],
    pairs: { batch: 'parallel', 'low-latency': 'zgc', general: 'g1', tiny: 'serial' },
    explanation:
      'The collectors sit at different points of the same three-way trade-off between **throughput**, **pause time** and **footprint**.\n\n- **Parallel GC** stops the application for every collection and uses all cores to finish quickly. It has the least overhead while the application runs (the simplest barriers), so it gives the best throughput, at the price of pauses that grow with the heap. That suits a batch job.\n- **ZGC** marks, relocates and compacts concurrently. Pauses are typically below a millisecond and do not grow with heap size. The cost is CPU spent on concurrent work, heavier barriers and the need for free heap headroom so that allocation does not outrun the collector. That suits a strict tail-latency target on a large heap.\n- **G1** is the default on server-class machines. It collects the heap in regions, incrementally, and aims at a pause-time goal (200 ms by default) while keeping good throughput. It is the balanced choice when nothing extreme is required.\n- **Serial GC** uses one thread and has the smallest footprint. It is the right tool for small heaps and single-CPU containers, and HotSpot selects it automatically when the machine is not "server class" (fewer than two CPUs or less than about 2 GB of memory).\n\nEpsilon never reclaims memory and is meant for testing. CMS was removed in JDK 14.',
    productionImplications:
      'Check which collector is actually running (`-Xlog:gc` prints it at start-up): a container with a CPU limit of 1 silently gets Serial GC, with long single-threaded pauses once the heap grows. Before switching collectors to fix latency, verify that GC pauses are the cause; time-to-safepoint, allocation stalls, CPU throttling and lock contention look similar from outside. Moving to ZGC trades pause time for CPU and memory, so size the heap with headroom and watch for "Allocation Stall" events. Moving to Parallel GC for a batch job is often the cheapest throughput gain available.',
    misconceptions: [
      {
        claim: 'The newest low-pause collector is the best choice for every service.',
        correction:
          'Concurrent collectors pay for short pauses with CPU and memory. For throughput-bound work a stop-the-world collector finishes sooner.',
      },
      {
        claim: 'G1 is always used unless a flag says otherwise.',
        correction: 'HotSpot picks Serial GC on machines or containers that are not server class, which is common with small Kubernetes limits.',
      },
    ],
    modelAnswer:
      'I choose by what the workload optimises for. The batch job only cares about total run time, so Parallel GC: it stops the world, uses all cores and has the lowest overhead while the application runs. The pricing API has a ten millisecond tail target on a large heap, which stop-the-world evacuation cannot meet, so ZGC, whose pauses stay under a millisecond regardless of heap size, accepting more CPU and the need for heap headroom. The ordinary service stays on G1, the default, which balances throughput against a pause goal. And the one-CPU, half-gigabyte container is Serial territory, which is what the JVM picks there anyway.',
    followUps: [
      {
        prompt: 'What does generational ZGC add over the original single-generation ZGC?',
        difficulty: 'advanced',
        keyPoints: [
          'Separate young and old generations, so short-lived objects are collected without marking the whole heap',
          'Lower CPU overhead and far less risk of allocation stalls at high allocation rates',
          'Introduced in JDK 21 (JEP 439), default mode in JDK 23 (JEP 474), non-generational mode removed in JDK 24 (JEP 490)',
        ],
      },
      {
        prompt: 'After switching to ZGC the p99.9 improves but is still not flat. What else delays application threads besides GC pauses?',
        difficulty: 'expert',
        keyPoints: [
          'Allocation stalls when the allocation rate outruns concurrent collection: needs more heap or more concurrent GC threads',
          'Time to safepoint and other safepoint operations unrelated to GC',
          'Reduced throughput from barriers and GC threads competing for CPU, especially under container CPU limits',
          'Non-JVM causes: page faults without pre-touch, transparent huge pages, noisy neighbours',
        ],
      },
    ],
    prerequisites: ['Stop-the-world versus concurrent collection', 'Generational collection'],
    versions: [
      {
        tech: 'Java',
        range: '21+',
        note: 'G1 is the default since JDK 9. ZGC is production-ready since JDK 15 and generational since JDK 21. CMS was removed in JDK 14.',
      },
    ],
    references: [
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Available Collectors',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/available-collectors.html',
        kind: 'official',
      },
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Ergonomics',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/ergonomics.html',
        kind: 'official',
      },
      { title: 'JEP 439: Generational ZGC', url: 'https://openjdk.org/jeps/439', kind: 'spec' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'java-gc-002',
    tags: ['g1', 'gc-logs', 'humongous-objects', 'concurrent-marking', 'region-size'],
    difficulty: 'expert',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Back-to-back marking cycles in a G1 log',
    prompt:
      'A report service runs on JDK 17 with G1 and `-Xms8g -Xmx8g`. Each request loads its result set into an `ArrayList` before serialising it; typical results have 500,000 to 700,000 rows. The team notices that GC threads keep two cores busy almost all the time and that the log shows one concurrent marking cycle after another.\n\nWhich reading of the log excerpt is correct, and which change addresses the cause?',
    exhibits: [
      {
        id: 'gc-log',
        kind: 'code',
        language: 'plaintext',
        title: '-Xlog:gc,gc+start,gc+heap (excerpt; some collections omitted)',
        code: code`
          [7214.301s][info][gc,start] GC(9817) Pause Young (Concurrent Start) (G1 Humongous Allocation)
          [7214.318s][info][gc,heap ] GC(9817) Eden regions: 212->0(1178)
          [7214.318s][info][gc,heap ] GC(9817) Survivor regions: 18->21(154)
          [7214.318s][info][gc,heap ] GC(9817) Old regions: 388->388
          [7214.318s][info][gc,heap ] GC(9817) Archive regions: 2->2
          [7214.318s][info][gc,heap ] GC(9817) Humongous regions: 541->541
          [7214.318s][info][gc      ] GC(9817) Pause Young (Concurrent Start) (G1 Humongous Allocation) 4612M->3776M(8192M) 16.912ms
          [7214.318s][info][gc      ] GC(9818) Concurrent Mark Cycle
          [7215.842s][info][gc      ] GC(9818) Pause Remark 4391M->2274M(8192M) 11.204ms
          [7215.991s][info][gc      ] GC(9818) Pause Cleanup 2302M->2302M(8192M) 0.412ms
          [7216.006s][info][gc      ] GC(9818) Concurrent Mark Cycle 1688.114ms
          ...
          [7221.127s][info][gc,start] GC(9823) Pause Young (Concurrent Start) (G1 Humongous Allocation)
          [7221.143s][info][gc,heap ] GC(9823) Old regions: 389->389
          [7221.143s][info][gc,heap ] GC(9823) Humongous regions: 536->536
          [7221.143s][info][gc      ] GC(9823) Pause Young (Concurrent Start) (G1 Humongous Allocation) 4588M->3764M(8192M) 15.377ms
          [7221.143s][info][gc      ] GC(9824) Concurrent Mark Cycle
        `,
      },
    ],
    options: [
      {
        id: 'humongous',
        text: 'Large arrays are allocated as humongous objects straight into the old generation. Raise `-XX:G1HeapRegionSize` to 8m.',
        rationale:
          'Correct. Only a marking cycle frees humongous objects. The other remedy is to stop materialising whole result sets. The pause cause is "G1 Humongous Allocation", more than 500 regions are humongous, and the Remark phase frees about 2 GB each time. With 4 MB regions, the lists\' backing arrays of 2 MB or more are humongous; with 8 MB regions they become ordinary young objects.',
      },
      {
        id: 'eden',
        text: 'Eden is too small, so young collections run too often. Raise `-XX:G1NewSizePercent` to give the young generation more room.',
        rationale:
          'Eden may grow to 1178 regions, and this pause started when only 212 were in use. The collection was not triggered by a full eden.',
      },
      {
        id: 'leak',
        text: 'The old generation is leaking, which keeps its occupancy above the marking threshold. Capture a heap dump and look for the retained objects.',
        rationale:
          'The old region count is flat at 388 to 389, and each cycle brings the heap from about 4.4 GB back to 2.3 GB. Garbage is being reclaimed in full; it is simply produced in the wrong place.',
      },
      {
        id: 'pause-goal',
        text: 'The pauses exceed what the service can tolerate. Lower `-XX:MaxGCPauseMillis` so that G1 does less work per pause.',
        rationale:
          'All pauses shown are between 0.4 and 17 ms, far below the default 200 ms goal. The cost here is concurrent CPU, not pause time.',
      },
      {
        id: 'ihop',
        text: 'Marking starts too late to keep up. Lower `-XX:InitiatingHeapOccupancyPercent` so that cycles begin earlier.',
        rationale:
          'A lower threshold would start marking cycles even more often. It treats the symptom and leaves the humongous allocations in place.',
      },
    ],
    answer: 'humongous',
    explanation:
      'G1 divides the heap into equal regions. By default the region size is the heap size divided by 2048, rounded to a power of two between 1 and 32 MB: 4 MB for an 8 GB heap. An object of **half a region or more** (here 2 MB) is **humongous**. It is allocated directly in the old generation, in its own contiguous regions, and the unused tail of the last region is wasted.\n\nAn `ArrayList` grows its backing `Object[]` by half each time it is full, so a list that reaches 500,000 to 700,000 elements ends with an array of 540,217 or 810,325 slots: about 2.1 to 3.1 MiB at 4 bytes per reference with compressed pointers, above the 2 MiB threshold. Even a list presized to its exact row count is humongous from about 525,000 rows. With 8 MB regions the threshold becomes 4 MiB, and these arrays are ordinary young objects.\n\nReading the log:\n\n- The pause cause is **G1 Humongous Allocation**, and the pause is a **Concurrent Start**: a humongous allocation found old-generation occupancy above the marking threshold and started a concurrent cycle. Old plus humongous regions are 929 of 2048, just over 45%, the default initial value of that threshold.\n- The young pause does not free any humongous regions (541 before and after). In JDK 17 (and up to JDK 25) only dead humongous arrays of primitives can be reclaimed eagerly during a young pause; an array of references has to wait until marking proves it dead.\n- **Remark** then frees about 2 GB of regions that marking found completely empty of live objects.\n- **Old regions** stay flat, so nothing is leaking.\n\nSeven seconds later the pattern repeats. The collector is permanently marking the whole heap to clean up short-lived arrays.',
    productionImplications:
      'Humongous allocation is a common cause of unexplained G1 CPU usage, of heap that looks half empty yet triggers collections, and in the worst case of full collections when no contiguous run of free regions can be found. Look for "Humongous" in the pause cause and in the region summary before tuning anything else. The durable fix is in the code: stream or page large results, and reuse or chunk big buffers. Raising the region size is a quick mitigation with a cost, because fewer and larger regions make collection coarser. JFR allocation events with stack traces show which code allocates the large arrays.',
    misconceptions: [
      {
        claim: 'Short-lived objects are always collected cheaply in the young generation.',
        correction:
          'Only if they are allocated there. In G1, an object of half a region or more goes straight to the old generation, however short its life.',
      },
      {
        claim: 'Frequent concurrent cycles in G1 mean the old generation is filling up with live data.',
        correction:
          'Humongous allocations count toward old-generation occupancy and can trigger a cycle themselves. Check the old region count and what Remark frees before concluding there is a leak.',
      },
    ],
    modelAnswer:
      'The pause cause says it: G1 Humongous Allocation, on a concurrent start pause. With an eight gigabyte heap the regions are four megabytes, so any object of two megabytes or more is humongous and is allocated directly in the old generation. The backing arrays of those big ArrayLists are that size. They are short-lived, but the young collection cannot free them, so they pile up to the marking threshold, a concurrent cycle starts, Remark frees about two gigabytes, and a few seconds later it happens again. Old regions are flat, so this is not a leak, and the pauses are short, so the pause goal is not the issue. The quick mitigation is a region size of eight megabytes so the arrays become normal young objects; the real fix is to stream the result set instead of materialising it.',
    followUps: [
      {
        prompt: 'The same service occasionally logs `Pause Full (G1 Compaction Pause)` although the heap is only 60% used. How can humongous objects cause that?',
        difficulty: 'advanced',
        keyPoints: [
          'A humongous object needs contiguous free regions; a fragmented heap may have enough free space but no long enough run',
          'When the allocation cannot be satisfied even after a young collection, G1 falls back to a full compacting collection',
          'Objects larger than one region are the most exposed, because they need several adjacent regions',
          'Mitigations: larger regions, smaller or chunked allocations, more heap headroom',
        ],
      },
      {
        prompt: 'How would you find which code allocates the humongous objects in production?',
        difficulty: 'advanced',
        keyPoints: [
          'JFR: allocation events outside TLABs carry the object size and stack trace',
          'Filter for sizes of half a region or more and group by top frames',
          'async-profiler in allocation mode is an alternative',
          'A class histogram alone shows the array types, not who allocates them',
        ],
      },
    ],
    prerequisites: ['G1 regions and generations', 'Concurrent marking', 'Reading unified GC logs'],
    versions: [
      { tech: 'Java', range: '17 to 25', note: 'Log wording is from JDK 17. Through JDK 25, eager reclaim at young pauses covers only humongous primitive arrays.' },
      { tech: 'Java', range: '26+', note: 'G1 can also eagerly reclaim humongous objects that contain references (JDK-8048180), so dead reference arrays like these may be freed at young pauses.' },
    ],
    references: [
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First (G1) Garbage Collector',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html',
        kind: 'official',
      },
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First Garbage Collector Tuning',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html',
        kind: 'official',
      },
    ],
    hints: ['Read the text in parentheses after "Pause Young".', 'Compare the humongous region count with the old region count, and see which GC phase frees memory.'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'java-gc-003',
    tags: ['memory-leak', 'heap-dump', 'jfr', 'diagnostics', 'production-debugging'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Diagnosing a slow heap leak in production',
    prompt:
      'A Java service with a 6 GB heap is restarted by its orchestrator every four to five days. Dashboards show a sawtooth heap graph whose **lowest points climb steadily** from about 1.5 GB after start-up to nearly 6 GB, after which GC time rises sharply and the instance dies with `OutOfMemoryError: Java heap space`. Traffic is flat.\n\nWalk through how you would find the cause, what you would do in the meantime, and how you would confirm the fix.',
    rubric: [
      { id: 'signal', text: 'Identifies heap occupancy after collection (the live set) rising under flat load as the leak signal, as opposed to the sawtooth itself', weight: 3, level: 'must' },
      { id: 'evidence', text: 'Captures evidence deliberately: heap dump on OutOfMemoryError enabled, or an on-demand dump or class histogram from a live instance', weight: 3, level: 'must' },
      { id: 'analysis', text: 'Analyses by retained size and path to GC roots (dominator tree), not by the largest shallow types such as byte[] or String', weight: 3, level: 'must' },
      { id: 'compare', text: 'Compares two points in time (histograms or dumps) to see what grows', weight: 2, level: 'senior' },
      { id: 'cost', text: 'Accounts for the cost and risk of a dump: stop-the-world pause, disk space, sensitive data, taking the instance out of rotation first', weight: 2, level: 'senior' },
      { id: 'culprits', text: 'Names plausible causes to test: unbounded caches or maps, collections in long-lived objects, listeners never removed, ThreadLocals on pooled threads, growing queues, metrics with unbounded label values', weight: 2, level: 'senior' },
      { id: 'mitigation', text: 'Proposes an interim mitigation that is honest about being temporary: controlled rolling restarts, more heap, alert on live-set trend', weight: 2, level: 'must' },
      { id: 'jfr', text: 'Uses low-overhead tooling where dumps are impractical: JFR old object sampling, allocation profiling', weight: 2, level: 'staff' },
      { id: 'verify', text: 'Defines verification: live set after GC stays flat over a period longer than the previous time to failure, plus a soak test or regression guard', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Proposes increasing the heap or scheduling restarts as the solution',
      'Switches the garbage collector to fix a growing live set',
      'Calls `System.gc()` or tunes GC flags without looking at what is retained',
      'Reads only the top of a class histogram and blames `byte[]` or `String`',
    ],
    explanation:
      'The decisive observation is the **floor** of the sawtooth. Allocation makes the heap rise and collection makes it fall; that is normal. What remains after a collection of the old generation is the **live set**. If it grows while load is flat, objects are being kept reachable that should not be: a leak in the Java sense.\n\n**Collect evidence.** Make sure `-XX:+HeapDumpOnOutOfMemoryError` and a writable `-XX:HeapDumpPath` are set so the next failure leaves a dump. To avoid waiting, take two class histograms (`jcmd <pid> GC.class_histogram`) a day apart and compare instance counts, or take a heap dump (`jcmd <pid> GC.heap_dump`) from an instance that has been removed from the load balancer. A dump pauses the JVM for seconds to minutes, needs disk space of the order of the used heap, and contains whatever was in memory, including personal data and secrets.\n\n**Analyse.** Open the dump in a tool such as Eclipse MAT. The largest classes by shallow size are almost always `byte[]`, `String` and `Object[]`; they say nothing. Use the **dominator tree** to find the objects with the largest **retained** size, and the **path to GC roots** (excluding weak and soft references) to see who holds them. Typically one collection, cache or map owns most of the heap, held by a static field, a singleton bean or a thread.\n\n**Typical causes.** A map used as a cache with no eviction; keys with broken `equals`/`hashCode` so entries are never replaced; listeners or callbacks never deregistered; `ThreadLocal` values on pooled threads; an unbounded queue in front of a slow consumer; metric registries with a time series per user or per URL.\n\n**Mitigate and verify.** Until the fix ships, restart instances on a schedule, one at a time, and alert on the live-set trend. After the fix, the live set must stay flat for clearly longer than the previous four to five days, ideally reproduced faster in a soak test.',
    productionImplications:
      'A slow leak rarely fails cleanly. Long before the `OutOfMemoryError`, the collector runs more and more often to recover less and less, so latency and CPU degrade for hours, and an orchestrator restart hides the pattern unless someone looks at heap-after-GC over several days. Export the live set (for example the Micrometer gauge `jvm.gc.live.data.size`) and alert on its slope or on projected time to exhaustion. Have the dump flags and a volume for dumps configured before the incident, and treat dumps as sensitive data with restricted access and a retention period.',
    misconceptions: [
      {
        claim: 'Java cannot leak memory because it has a garbage collector.',
        correction:
          'The collector frees unreachable objects only. Objects that stay reachable by mistake, such as entries in a forgotten map, are kept for the life of the process.',
      },
      {
        claim: 'The type that uses the most memory in the histogram is the leak.',
        correction:
          'Byte arrays and strings dominate every Java heap. What matters is which object retains them, found through retained size and the path to GC roots.',
      },
    ],
    modelAnswer:
      'The signal is that the bottom of the sawtooth climbs while traffic is flat: the live set after collection keeps growing, so something stays reachable that should not. That is a leak, not an undersized heap.\n\nFirst I make sure the next failure leaves evidence, with heap dump on OutOfMemoryError and a path that has space. I do not want to wait five days, so I take two class histograms from one instance a day apart and compare what grows, and I take a heap dump from an instance I have removed from the load balancer, because the dump pauses the JVM and contains customer data, so it is handled as sensitive.\n\nIn the dump I ignore the top of the shallow histogram, since it is always byte arrays and strings. I open the dominator tree, find what retains most of the heap, and follow the path to GC roots. Usually it ends in one map or cache held by a singleton or a static field: no eviction, keys that are never equal, listeners never removed, thread-locals on pool threads, or a metrics registry with a label per user.\n\nMeanwhile I schedule rolling restarts well before the failure point and alert on the live-set trend, and I am explicit that this is a mitigation. After the fix I confirm that heap after GC stays flat for longer than the old time to failure, and I add a soak test so that it does not come back.',
    followUps: [
      {
        prompt: 'The heap is 64 GB and the platform team will not allow a heap dump from production. How do you proceed?',
        difficulty: 'advanced',
        keyPoints: [
          'JFR with old object sampling (jdk.OldObjectSample) records allocation stack traces and reference chains for long-lived samples at low overhead',
          'Class histograms at intervals and their differences; note that a live-object histogram triggers a full collection',
          'Reproduce on a smaller heap: a canary or load-test instance with reduced -Xmx fails sooner and gives a manageable dump',
          'Agree a controlled procedure for dumps: drained instance, encrypted volume, restricted access, deletion date',
        ],
        modelAnswer:
          'I would start with Flight Recorder, which is designed to run in production. Its old object sample event keeps a sample of objects that survive for a long time, with the allocation stack trace and, when the recording is dumped with path to GC roots enabled, the reference chain that keeps them alive. That often identifies the leak without any dump. Alongside that I would compare class histograms over time, aware that a live histogram forces a full collection. If I still need a dump, I reproduce on an instance with a much smaller heap, where the leak shows sooner and the file is manageable, and I agree a procedure with the platform team for a drained instance, an encrypted volume and a deletion date.',
      },
      {
        prompt: 'How do you tell a leak from a live set that is legitimately larger, and how would you alert on the difference?',
        difficulty: 'expert',
        keyPoints: [
          'A legitimate live set scales with something bounded (active sessions, cache capacity, tenants) and plateaus; a leak grows with elapsed time or cumulative requests',
          'Measure heap after old-generation collection, not instantaneous usage',
          'Alert on sustained positive slope or on projected time to exhaustion, normalised for load',
          'Caches should have explicit size bounds so their contribution is known; unexplained growth is then a finding',
        ],
        modelAnswer:
          'I ask what the growth correlates with. A healthy live set follows something bounded, like the number of active sessions or a cache with a maximum size, so it rises with load and then flattens. A leak follows elapsed time or the cumulative number of requests and never flattens. So I track heap after old-generation collection, not raw usage, and I alert on a sustained upward slope under steady load, or on the projected time until it reaches the maximum. It helps a lot if every cache has an explicit bound, because then I can state how large the live set should be at most, and anything beyond that is a defect and not a tuning question.',
      },
    ],
    prerequisites: ['Reachability and GC roots', 'Generational garbage collection', 'Shallow versus retained size'],
    versions: [{ tech: 'Java', range: '11+', note: 'JFR is part of OpenJDK since JDK 11 (JEP 328).' }],
    references: [
      {
        title: 'Java SE 21 Troubleshooting Guide: Troubleshoot Memory Leaks',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/troubleshooting-memory-leaks.html',
        kind: 'official',
      },
      { title: 'The jcmd command (Java SE 21)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html', kind: 'official' },
      { title: 'Eclipse Memory Analyzer (MAT)', url: 'https://eclipse.dev/mat/', kind: 'official' },
      { title: 'JEP 328: Flight Recorder', url: 'https://openjdk.org/jeps/328', kind: 'spec' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'java-gc-004',
    tags: ['thread-dump', 'lock-contention', 'blocked-threads', 'diagnostics'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Reading a thread dump from a stalled service',
    prompt:
      'A payment service stops responding: all 200 request threads are busy, request latency is at the client timeout, and CPU usage of the process is about 4%. Three thread dumps taken ten seconds apart show the same picture, with `http-nio-8080-exec-17` in the same frame each time.\n\nWhat does the dump show?',
    exhibits: [
      {
        id: 'dump',
        kind: 'code',
        language: 'plaintext',
        title: 'jcmd <pid> Thread.print (excerpt)',
        code: code`
          "http-nio-8080-exec-17" #58 daemon prio=5 os_prio=0 cpu=412.33ms elapsed=5120.44s tid=0x00007f3a2c1e9000 nid=0x4f1b runnable  [0x00007f39d83f2000]
             java.lang.Thread.State: RUNNABLE
                  at sun.nio.ch.SocketDispatcher.read0(java.base@17.0.9/Native Method)
                  at sun.nio.ch.SocketDispatcher.read(java.base@17.0.9/SocketDispatcher.java:47)
                  at sun.nio.ch.NioSocketImpl.tryRead(java.base@17.0.9/NioSocketImpl.java:261)
                  at sun.nio.ch.NioSocketImpl.implRead(java.base@17.0.9/NioSocketImpl.java:312)
                  at sun.nio.ch.NioSocketImpl.read(java.base@17.0.9/NioSocketImpl.java:350)
                  ...
                  at com.example.fx.RateClient.fetch(RateClient.java:74)
                  at com.example.fx.RateCache.refresh(RateCache.java:41)
                  - locked <0x00000006c2a41f90> (a com.example.fx.RateCache)
                  at com.example.fx.RateCache.get(RateCache.java:29)
                  at com.example.payments.QuoteService.quote(QuoteService.java:63)
                  ...

          "http-nio-8080-exec-3" #44 daemon prio=5 os_prio=0 cpu=96.10ms elapsed=5120.47s tid=0x00007f3a2c1c2800 nid=0x4f0d waiting for monitor entry  [0x00007f39d91ff000]
             java.lang.Thread.State: BLOCKED (on object monitor)
                  at com.example.fx.RateCache.refresh(RateCache.java:38)
                  - waiting to lock <0x00000006c2a41f90> (a com.example.fx.RateCache)
                  at com.example.fx.RateCache.get(RateCache.java:29)
                  at com.example.payments.QuoteService.quote(QuoteService.java:63)
                  ...

          (198 further request threads have the same stack as "http-nio-8080-exec-3")
        `,
      },
    ],
    options: [
      {
        id: 'io-under-lock',
        text: 'One thread holds the `RateCache` monitor while it waits for a network response; every other request is queued on that monitor.',
        rationale:
          'Correct. `exec-17` has locked `<0x…1f90>` in `RateCache.refresh` and is inside a blocking socket read with no progress across three dumps. The other 199 threads are `BLOCKED` waiting for the same monitor. Low CPU confirms that everybody is waiting.',
      },
      {
        id: 'deadlock',
        text: 'The request threads are deadlocked on the `RateCache` monitor.',
        rationale:
          'A deadlock needs a cycle of threads each waiting for a lock another holds. The lock owner here waits for the network, not for a lock, and the JVM would print "Found one Java-level deadlock" if there were one.',
      },
      {
        id: 'hot-loop',
        text: '`exec-17` is `RUNNABLE`, so it is burning CPU in a loop inside the socket read; a CPU profile is the next step.',
        rationale:
          '`RUNNABLE` covers threads blocked in native code such as a socket read. The thread has used 0.4 s of CPU in 5,120 s, and the process is at 4% CPU.',
      },
      {
        id: 'pool-size',
        text: 'The request thread pool is too small for the load; raising it above 200 will restore throughput.',
        rationale:
          'Additional threads would queue on the same monitor. The limit is one lock held across a remote call, not the number of threads.',
      },
      {
        id: 'gc',
        text: 'The threads are stopped at a safepoint for a long garbage collection.',
        rationale:
          'A collection pause does not leave 199 threads queued on one application monitor, and a collector that has been working for more than 20 seconds would use far more than 4% CPU. GC logs would settle it.',
      },
    ],
    answer: 'io-under-lock',
    explanation:
      'Three facts in the dump fit together:\n\n1. `exec-17` shows `- locked <0x00000006c2a41f90> (a com.example.fx.RateCache)` under the frame `RateCache.refresh`. It **owns** that monitor, which means `refresh` is `synchronized` (or contains a `synchronized` block).\n2. Above that frame it is in `SocketDispatcher.read0`, a native blocking read. HotSpot reports such a thread as `RUNNABLE` because, as far as the JVM is concerned, it is running native code. It is not using CPU: `cpu=412ms` over an elapsed 5,120 s.\n3. The other threads are `BLOCKED (on object monitor)` and `waiting to lock` the **same address**.\n\nSo a remote call is made while holding a lock that every request needs. When the remote rate service becomes slow or stops answering, one request waits for the network and all others wait for that request. The frame not moving across three dumps shows that the read has no effective timeout.\n\nThe fix has two parts: do not hold the lock across I/O (refresh outside the lock and swap the value in, or let one thread refresh while the others keep using the stale value), and give the client call a read timeout.',
    productionImplications:
      'I/O under a lock turns a slow dependency into a full outage with idle CPU, which autoscaling on CPU will never notice. When reading dumps, group threads by stack, find the largest group, and follow its `waiting to lock` address to the thread that shows `locked` with the same address; what that owner is doing is the cause. Take several dumps a few seconds apart to separate "stuck" from "busy". Every remote call needs connect and read timeouts, and caches should refresh without blocking readers, for example asynchronously with stale values served in the meantime.',
    misconceptions: [
      {
        claim: 'A thread in state `RUNNABLE` is executing on a CPU.',
        correction:
          'It may be executing, waiting for a CPU, or blocked inside native code such as a socket read. Check the top frame and the thread\'s CPU time.',
      },
      {
        claim: 'Many `BLOCKED` threads on one monitor mean a deadlock.',
        correction: 'They mean contention. It is a deadlock only if the owner is itself waiting for a lock held by one of the waiters.',
      },
    ],
    modelAnswer:
      'I group the threads by stack. One hundred ninety-nine of them are blocked waiting to lock the same RateCache monitor, so I look for the thread that holds that address, and it is exec-17: it shows locked on that monitor in refresh, and above that it is sitting in a native socket read. It is reported as runnable, but that only means it is in native code; its CPU time is negligible and the process is at four percent. So the cache refresh makes a remote call while holding a lock that every request needs, the remote side is not answering, and there is no read timeout, because the frame has not moved in thirty seconds. I would add a timeout immediately and then change the cache so that the refresh happens outside the lock and readers keep getting the previous value.',
    followUps: [
      {
        prompt: 'How would the dump differ if `RateCache` used a `ReentrantLock` instead of `synchronized`?',
        difficulty: 'advanced',
        keyPoints: [
          'Waiting threads would be WAITING (parking) in LockSupport.park, "parking to wait for" an AbstractQueuedSynchronizer node, not BLOCKED',
          'The owner is not shown inline as "locked"; the "Locked ownable synchronizers" section (jcmd Thread.print -l) lists it',
          'The diagnosis method is the same: find the largest group of waiters, then the owner',
        ],
      },
      {
        prompt: 'Redesign the cache refresh so that a slow rate service cannot stall request threads.',
        difficulty: 'expert',
        keyPoints: [
          'Keep the current value in a volatile or atomic reference; readers never take a lock',
          'Refresh asynchronously on a schedule or on expiry, with a single in-flight refresh, and swap the reference when it succeeds',
          'Serve the stale value while a refresh is running or failing, with a maximum staleness after which requests fail fast',
          'Timeouts and a circuit breaker on the client; metrics for value age and refresh failures',
        ],
      },
    ],
    prerequisites: ['Thread states', 'Intrinsic locks (synchronized)', 'Blocking I/O'],
    versions: [{ tech: 'Java', range: '11+', note: 'Frame names are from JDK 17; the per-thread `cpu=` and `elapsed=` fields appear in dumps since JDK 11.' }],
    references: [
      {
        title: 'Thread.State (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html',
        kind: 'official',
      },
      {
        title: 'Java SE 21 Troubleshooting Guide: Troubleshoot Process Hangs and Loops',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/troubleshoot-process-hangs-and-loops.html',
        kind: 'official',
      },
    ],
    hints: ['Which thread shows `locked` with the address the others are `waiting to lock`?', 'What is that thread\'s top frame, and how much CPU has it used?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'java-gc-005',
    tags: ['reference-types', 'soft-references', 'weak-references', 'cleaner', 'reachability'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing a reference type for each retention need',
    prompt: 'Match each requirement to the kind of reference, or JDK mechanism, designed for it.',
    left: [
      {
        id: 'strong',
        text: 'A service holds its configuration object in a field; the object must stay alive for as long as the service does.',
      },
      {
        id: 'soft',
        text: 'Decoded images may be kept as long as memory allows, but the collector should be free to clear them before the JVM would run out of heap.',
      },
      {
        id: 'weak',
        text: 'Metadata is attached to objects owned by other code; an entry must disappear as soon as nothing else strongly references its key object.',
      },
      {
        id: 'phantom',
        text: 'A wrapper owns a native handle; after the wrapper becomes unreachable, the handle must be released, without the cleanup code being able to reach the wrapper again.',
      },
    ],
    right: [
      { id: 'strong-ref', text: 'An ordinary (strong) reference' },
      { id: 'soft-ref', text: '`SoftReference`' },
      { id: 'weak-ref', text: '`WeakReference`, as used by `WeakHashMap` keys' },
      { id: 'cleaner', text: '`java.lang.ref.Cleaner` (built on phantom references)' },
      { id: 'finalize', text: 'Overriding `Object.finalize()`' },
      { id: 'threadlocal', text: 'A `ThreadLocal` holding the value' },
    ],
    pairs: { strong: 'strong-ref', soft: 'soft-ref', weak: 'weak-ref', phantom: 'cleaner' },
    explanation:
      'The garbage collector distinguishes levels of reachability, and each `java.lang.ref` class exposes one of them:\n\n- **Strong**: an ordinary reference. As long as an object is strongly reachable from a GC root, it is never collected.\n- **Soft**: the collector may clear softly reachable objects when it decides memory is needed, and all of them are guaranteed to be cleared before an `OutOfMemoryError` is thrown. That is the "keep while memory allows" semantics. HotSpot clears them based on how recently they were used and how much heap is free.\n- **Weak**: cleared at the next collection that finds the object only weakly reachable. `WeakHashMap` uses weak keys, so an entry vanishes once the key object is no longer referenced elsewhere.\n- **Phantom**: `get()` always returns `null`, so the referent can never be resurrected; the reference is only enqueued after the object is unreachable. `Cleaner` wraps this pattern: you register an object and a cleanup action that must not reference the object itself.\n\n`finalize()` gives the cleanup code `this`, which allows resurrection, runs on a single unpredictable thread, and is deprecated for removal (JEP 421). A `ThreadLocal` is about per-thread values, not reachability.',
    productionImplications:
      'Soft-reference caches look attractive and behave badly: the heap fills until the collector is under pressure, then large numbers of entries are cleared at once, causing GC spikes and cache stampedes, and sizing depends on the collector and `-XX:SoftRefLRUPolicyMSPerMB`. A bounded cache with explicit size and expiry (for example Caffeine) is more predictable. `WeakHashMap` is only correct when keys use identity-like equality and when values do not reference their keys, otherwise entries never disappear. Native resources should be released explicitly with `close()` and try-with-resources; a `Cleaner` is the safety net, not the primary mechanism.',
    misconceptions: [
      {
        claim: 'A `WeakHashMap` is a good general-purpose cache.',
        correction:
          'Entries disappear when the key is no longer strongly referenced elsewhere, often at the next collection, regardless of memory pressure. That fits metadata attached to objects, not caching.',
      },
      {
        claim: 'Soft references are cleared only when the heap is completely full.',
        correction:
          'They may be cleared at any collection where the JVM\'s policy decides so, and they must be cleared before an OutOfMemoryError. HotSpot clears entries not used recently, scaled by free heap.',
      },
    ],
    modelAnswer:
      'The configuration is a plain strong reference; nothing special. The image cache that should give way under memory pressure is the textbook soft reference, since soft references are cleared before the JVM throws OutOfMemoryError, though in practice I would rather use a bounded cache. Metadata keyed by someone else\'s objects is weak references, which is what WeakHashMap does with its keys. And releasing a native handle after the wrapper dies is Cleaner, which is built on phantom references, so the cleanup cannot resurrect the wrapper. finalize could do it too, but it can resurrect, runs late on one thread, and is deprecated for removal.',
    followUps: [
      {
        prompt: 'A `WeakHashMap<Order, Metadata>` never shrinks although orders are long gone. What are the likely causes?',
        difficulty: 'intermediate',
        keyPoints: [
          'The value strongly references its key (directly or through a chain), so the key stays reachable from the map itself',
          'Keys are interned or cached elsewhere, such as strings or boxed numbers from a cache',
          'Something else, for example a listener or a log buffer, still references the orders',
          'Stale entries are expunged only when the map is accessed',
        ],
      },
      {
        prompt: 'Why must the cleanup action registered with a `Cleaner` not be a lambda or inner class that captures the object being cleaned?',
        difficulty: 'advanced',
        keyPoints: [
          'The Cleaner holds the action strongly until it runs',
          'If the action references the object, the object stays reachable and is never cleaned: a leak',
          'Non-static inner classes and lambdas using instance fields capture `this` implicitly',
          'Use a static nested class holding only the native handle or state needed for cleanup',
        ],
      },
    ],
    prerequisites: ['GC roots and reachability', 'Native resources'],
    versions: [{ tech: 'Java', range: '9+', note: '`Cleaner` was added in Java 9; finalization is deprecated for removal since Java 18 (JEP 421).' }],
    references: [
      {
        title: 'java.lang.ref package summary: reachability (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ref/package-summary.html',
        kind: 'official',
      },
      {
        title: 'Cleaner (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ref/Cleaner.html',
        kind: 'official',
      },
      {
        title: 'SoftReference (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ref/SoftReference.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'java-gc-006',
    tags: ['g1', 'concurrent-marking', 'mixed-collections', 'gc-cycle'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'The phases of a G1 collection cycle',
    prompt:
      'Put the steps of one G1 garbage collection cycle in order, starting while old-generation occupancy is still below the initiating threshold and ending when the cycle is about to restart. Assume marking finds enough reclaimable space for a space-reclamation phase to follow.',
    items: [
      { id: 'young', text: 'Normal young collections evacuate eden and survivor regions and promote long-lived objects into old regions.' },
      { id: 'start', text: 'A Concurrent Start young collection is scheduled instead of a normal one, and it also starts marking.' },
      { id: 'mark', text: 'Concurrent marking determines which objects in old regions are live, while the application keeps running.' },
      { id: 'remark', text: 'Remark pause: marking is finalised, references are processed, classes are unloaded and completely empty regions are reclaimed.' },
      { id: 'cleanup', text: 'Cleanup pause: G1 decides whether a space-reclamation phase will follow.' },
      { id: 'prepare', text: 'A single Prepare Mixed young collection ends the young-only phase.' },
      { id: 'mixed', text: 'Mixed collections evacuate young regions together with selected old regions until further old regions are not worth the effort.' },
    ],
    order: ['young', 'start', 'mark', 'remark', 'cleanup', 'prepare', 'mixed'],
    explanation:
      'G1 alternates between two phases (JDK 21 GC Tuning Guide):\n\n1. **Young-only phase.** Normal young collections promote objects into old regions. When old-generation occupancy reaches the **Initiating Heap Occupancy** threshold (adaptive by default, starting from `-XX:InitiatingHeapOccupancyPercent`, 45%), G1 schedules a **Concurrent Start** young collection, which performs a normal young collection and also starts marking.\n2. **Concurrent marking** runs alongside the application; normal young collections can still happen during it. It ends with two stop-the-world pauses: **Remark**, which finalises marking, processes references, unloads classes and immediately frees regions with no live objects, and **Cleanup**, which decides whether reclaiming old regions is worthwhile. If it is, a **Prepare Mixed** young collection closes the young-only phase.\n3. **Space-reclamation phase.** **Mixed collections** evacuate young regions plus sets of old regions, chosen by how much garbage they hold, until the remaining candidates would not free enough space for the effort. Then the cycle restarts with the young-only phase.\n\nIf the application runs out of memory before marking completes, G1 falls back to a full, stop-the-world compaction.',
    productionImplications:
      'Reading G1 logs means recognising these phases: `Pause Young (Concurrent Start)`, `Concurrent Mark Cycle`, `Pause Remark`, `Pause Cleanup`, `Pause Young (Prepare Mixed)` and `Pause Young (Mixed)`. Trouble shows up as deviations: marking cycles back to back (often humongous allocations), mixed collections that never get the old generation down (live set too large for the heap), or `Pause Full` when allocation outruns marking. The usual levers are heap size and headroom, letting adaptive IHOP work, and reducing promotion and humongous allocation, before touching low-level G1 flags.',
    misconceptions: [
      {
        claim: 'G1 reclaims old-generation garbage during concurrent marking.',
        correction:
          'Marking only finds live objects. Apart from completely empty regions freed at Remark, old garbage is reclaimed later, by evacuating old regions in mixed collections.',
      },
      {
        claim: 'A mixed collection is a full collection of the old generation.',
        correction: 'It is a young collection that also evacuates a selected set of old regions, chosen to fit the pause-time goal.',
      },
    ],
    modelAnswer:
      'G1 starts in the young-only phase with normal young collections that promote survivors into old regions. When old occupancy crosses the initiating threshold, the next young collection is a concurrent start, which also kicks off concurrent marking of the old generation while the application runs. Marking ends with the remark pause, which finalises it, processes references, unloads classes and frees completely empty regions, and then the cleanup pause, which decides whether reclaiming old regions is worth it. If so, one prepare mixed young collection ends the young-only phase, and mixed collections then evacuate young plus the most profitable old regions until it is no longer worth it, after which the cycle starts again.',
    followUps: [
      {
        prompt: 'The log shows mixed collections, yet old-generation occupancy after them barely drops and a full GC follows. What does that tell you?',
        difficulty: 'advanced',
        keyPoints: [
          'Old regions are mostly live, so evacuating them frees little: the live set is close to the heap size',
          'Or garbage is spread thinly, below the threshold for a region to be a candidate',
          'Check heap occupancy after the full GC to measure the real live set',
          'Remedies: more heap, a smaller live set (leaks, oversized caches), not more aggressive tuning flags',
        ],
      },
      {
        prompt: 'What does G1 do when it cannot find free regions to copy objects into during an evacuation pause, and how does it appear in the log?',
        difficulty: 'expert',
        keyPoints: [
          'An evacuation failure: objects that cannot be copied stay in place and their regions are kept',
          'The pause takes longer and the log reports the evacuation failure, or "to-space exhausted" in older JDKs',
          'If it keeps happening, G1 may fall back to a full GC',
          'Causes: too little headroom, bursts of promotion, humongous allocations; fixes: more heap, a lower occupancy threshold, a reserve via `G1ReservePercent`',
        ],
      },
    ],
    prerequisites: ['Generational garbage collection', 'G1 regions'],
    versions: [{ tech: 'Java', range: '17 to 25', note: 'Phase names as in the JDK 17 and 21 GC Tuning Guides and unified GC logs.' }],
    references: [
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First (G1) Garbage Collector',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'java-gc-007',
    tags: ['finalization', 'heap-histogram', 'thread-dump', 'memory-leak', 'native-resources'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Heap growth in an image service with native handles',
    prompt:
      'An image service on JDK 17 runs with `-Xmx4g`. Over a few hours the heap occupancy after full collections climbs from 600 MB to 3.6 GB, full collections reclaim less and less, and the process ends with `OutOfMemoryError: Java heap space`. `NativeImage` wraps a native handle and a thumbnail `byte[]`, and overrides `finalize()` to release the handle through a shared `NativeImageRegistry`. Application code drops each `NativeImage` after the request.\n\nThe class histogram and part of a thread dump were taken shortly before the failure. Three dumps a minute apart look the same. What is going on?',
    exhibits: [
      {
        id: 'histogram',
        kind: 'code',
        language: 'plaintext',
        title: 'jcmd <pid> GC.class_histogram (top entries)',
        code: code`
           num     #instances         #bytes  class name (module)
          -------------------------------------------------------
             1:       1912880     3020907040  [B (java.base@17.0.15)
             2:       1850212       74008480  java.lang.ref.Finalizer (java.base@17.0.15)
             3:       1850190       44404560  com.example.imaging.NativeImage
             4:         31250        1000000  java.lang.String (java.base@17.0.15)
        `,
      },
      {
        id: 'threads',
        kind: 'code',
        language: 'plaintext',
        title: 'jcmd <pid> Thread.print (excerpt)',
        code: code`
          "Finalizer" #3 daemon prio=8 os_prio=0 cpu=1834.12ms elapsed=15120.33s tid=0x00007f2b4c0b8800 nid=0x1a07 waiting for monitor entry  [0x00007f2b2a9fe000]
             java.lang.Thread.State: BLOCKED (on object monitor)
                  at com.example.imaging.NativeImageRegistry.release(NativeImageRegistry.java:58)
                  - waiting to lock <0x0000000081360990> (a com.example.imaging.NativeImageRegistry)
                  at com.example.imaging.NativeImage.finalize(NativeImage.java:91)
                  at java.lang.System$2.invokeFinalize(java.base@17.0.15/System.java:2314)
                  at java.lang.ref.Finalizer.runFinalizer(java.base@17.0.15/Finalizer.java:88)
                  at java.lang.ref.Finalizer$FinalizerThread.run(java.base@17.0.15/Finalizer.java:173)

          "registry-snapshot" #41 daemon prio=5 os_prio=0 cpu=96211.40ms elapsed=15118.02s tid=0x00007f2b4d3a1000 nid=0x1a3c runnable  [0x00007f2b1b7fd000]
             java.lang.Thread.State: RUNNABLE
                  at java.io.FileOutputStream.writeBytes(java.base@17.0.15/Native Method)
                  ...
                  at com.example.imaging.NativeImageRegistry.snapshot(NativeImageRegistry.java:112)
                  - locked <0x0000000081360990> (a com.example.imaging.NativeImageRegistry)
        `,
      },
    ],
    options: [
      {
        id: 'finalizer-backlog',
        text: 'Unreachable images wait for the single `Finalizer` thread, which is blocked on the registry lock, so they and their thumbnails cannot be freed.',
        rationale:
          'Correct. Each finalizable object has a `java.lang.ref.Finalizer` that keeps it reachable until `finalize()` has run. The counts of `Finalizer` and `NativeImage` match, and the only finalizer thread is stuck behind the snapshot thread\'s lock.',
      },
      {
        id: 'registry-leak',
        text: 'The registry keeps a strong reference to every `NativeImage` it has handed out, so images are never unreachable. Remove them from the registry when a request ends.',
        rationale:
          'The registry deals in handles; nothing in the evidence shows it holding images. The 1.85 million `Finalizer` objects, one per image, are what keeps them reachable: HotSpot registers one for every instance of a class that overrides `finalize()` when it is allocated, and once the instance becomes unreachable its `Finalizer` holds it, with its thumbnail, until the finalizer thread has run `finalize()`.',
      },
      {
        id: 'collector',
        text: 'The collector cannot keep up with the allocation rate. Switch to ZGC or raise the heap, so collections free the thumbnails in time.',
        rationale:
          'Full collections already run and find the images still reachable through the finalization machinery. A different collector or more heap only postpones the failure.',
      },
      {
        id: 'resurrection',
        text: '`finalize()` resurrects each image by storing `this` in the registry, so it is never collected again.',
        rationale:
          'The finalizer thread has not even entered `release` for most images; it is waiting for the lock. Resurrection would also leave no `Finalizer` object behind, because finalization runs at most once.',
      },
      {
        id: 'soft',
        text: 'The thumbnails are softly reachable and the JVM keeps them until the last moment before an `OutOfMemoryError`; the error means they were still in use.',
        rationale:
          'Nothing here uses soft references, and soft references are guaranteed to be cleared before an `OutOfMemoryError` is thrown, so they cannot explain one.',
      },
    ],
    answer: 'finalizer-backlog',
    explanation:
      'A class that overrides `finalize()` changes the life cycle of every instance:\n\n1. When the object is created, the JVM registers it with a `java.lang.ref.Finalizer` object, a kind of reference that keeps it reachable.\n2. When the collector finds the object otherwise unreachable, it does not free it. It enqueues the `Finalizer`.\n3. A single daemon thread, `Finalizer`, takes entries from the queue and calls `finalize()` one at a time.\n4. Only at a later collection, after `finalize()` has run, can the object and everything it references be freed.\n\nSo the memory of a finalizable object depends on the finalizer thread keeping up. Here it cannot: `finalize()` calls `NativeImageRegistry.release`, which is `synchronized`, and the `registry-snapshot` thread holds the same monitor while writing a snapshot to disk. The finalizer thread waits, nothing is finalized, and each queued image retains its thumbnail. The histogram shows 1.85 million `Finalizer` objects matching 1.85 million images, and about 3 GB of byte arrays held by them.\n\nThe fix is not to rely on finalization: give `NativeImage` a `close()` method, use try-with-resources, and register a `Cleaner` only as a safety net whose action does not take contended locks. Finalization is deprecated for removal (JEP 421); running with `--finalization=disabled` (JDK 18 and later) shows whether an application still depends on it.',
    productionImplications:
      'Finalizers turn a lock or a slow `finalize()` anywhere in the process into heap exhaustion, and the symptom looks like an ordinary leak. In heap histograms, a large count of `java.lang.ref.Finalizer` is the tell; in thread dumps, a `Finalizer` thread that is blocked or busy in application code. The same applies to libraries: check dependencies for `finalize()` overrides before upgrading to a JDK that disables finalization. Release native resources deterministically and treat `Cleaner` as a backstop with lock-free, fast actions.',
    misconceptions: [
      {
        claim: 'An object becomes collectable as soon as it is unreachable, finalizer or not.',
        correction:
          'A finalizable object is kept alive until its `finalize()` has run on the finalizer thread, which takes at least one more collection and can be delayed indefinitely.',
      },
      {
        claim: '`finalize()` is a reliable place to release native resources.',
        correction:
          'There is no guarantee when, on which thread, or whether it runs at all. Release resources explicitly with `close()`, and use `Cleaner` only as a safety net.',
      },
    ],
    modelAnswer:
      'This is a finalization backlog. Every NativeImage has a Finalizer reference that keeps it alive until its finalize method has run on the single finalizer thread, and there are as many Finalizer objects as images in the histogram, holding about three gigabytes of thumbnails. The thread dump shows why the queue does not drain: the finalizer thread is blocked on the registry monitor in release, and the snapshot thread holds that monitor while writing to disk. So unreachable images pile up until the heap is gone. More heap or another collector would only delay it. I would add a close method and use try-with-resources, keep a Cleaner only as a safety net with a fast, lock-free action, and get rid of the finalize override, which is deprecated for removal anyway.',
    followUps: [
      {
        prompt: 'How would you check whether an application or one of its libraries still depends on finalization before moving to a future JDK?',
        difficulty: 'intermediate',
        keyPoints: [
          'Run tests and a load test with `--finalization=disabled` (JDK 18 and later) and watch for resource leaks',
          'JFR records `jdk.FinalizerStatistics` events listing classes with finalizers (JDK 18 and later)',
          'Search dependencies for `finalize()` overrides; javac reports deprecation warnings for them',
          'Watch native resource counts such as file descriptors during the test',
        ],
      },
      {
        prompt: 'Rewrite the resource management of `NativeImage` without finalization. What must the `Cleaner` action look like, and what remains the primary mechanism?',
        difficulty: 'advanced',
        keyPoints: [
          'Implement `AutoCloseable`; `close()` releases the handle once (idempotent) and callers use try-with-resources',
          'Register a static nested state object holding only the handle with a shared `Cleaner`; `close()` calls `cleanable.clean()`',
          'The action must not reference the `NativeImage`, or it is never cleaned',
          'The action must be fast and must not take contended locks, because it runs on the Cleaner\'s thread',
        ],
      },
    ],
    prerequisites: ['Reachability', 'Heap histograms', 'Reading thread dumps'],
    versions: [
      { tech: 'Java', range: '17 to 25', note: 'Finalization is deprecated since Java 9 and deprecated for removal since Java 18 (JEP 421), which also added `--finalization=disabled`.' },
    ],
    references: [
      { title: 'JEP 421: Deprecate Finalization for Removal', url: 'https://openjdk.org/jeps/421', kind: 'spec' },
      {
        title: 'Cleaner (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ref/Cleaner.html',
        kind: 'official',
      },
      {
        title: 'Java SE 21 Troubleshooting Guide: Troubleshoot Memory Leaks',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/troubleshooting-memory-leaks.html',
        kind: 'official',
      },
    ],
    hints: ['Compare the instance counts of rows 2 and 3 of the histogram.', 'What is the `Finalizer` thread waiting for, and who holds it?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-gc-008',
    tags: ['latency', 'gc-pauses', 'safepoints', 'diagnostics', 'jfr'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Periodic latency spikes blamed on the garbage collector',
    prompt:
      'A Java 21 order-matching service has a p99 of 4 ms most of the time, but every few minutes p99.9 jumps to 300 to 600 ms for a few seconds. It runs in Kubernetes with G1, an 8 GB heap, a CPU request of 2 and a CPU limit of 2. The team is about to switch to ZGC because "it must be GC pauses".\n\nHow would you establish what causes the spikes before changing anything, and what would you do depending on what you find?',
    rubric: [
      { id: 'correlate', text: 'Correlates spike timestamps with GC log pause times (`-Xlog:gc*`) before concluding anything', weight: 3, level: 'must' },
      { id: 'pause-anatomy', text: 'Distinguishes GC pause time from time to safepoint and other safepoint operations, using safepoint logging or JFR', weight: 3, level: 'must' },
      { id: 'throttling', text: 'Checks CPU throttling under the container limit (cgroup throttled periods), especially with GC and JIT threads competing', weight: 3, level: 'must' },
      { id: 'other-causes', text: 'Lists non-GC causes to rule out: downstream calls, lock contention, connection pool waits, log flushing, page faults, noisy neighbours', weight: 2, level: 'must' },
      { id: 'gc-fixes', text: 'If GC is the cause, reasons about which part (young evacuation, mixed, full, humongous) and matches the fix: heap headroom, allocation reduction, pause goal, or ZGC with its CPU and memory cost', weight: 2, level: 'senior' },
      { id: 'jfr', text: 'Uses JFR continuously in production to capture a spike with GC, safepoint, lock, I/O and CPU events on one timeline', weight: 2, level: 'senior' },
      { id: 'os-level', text: 'Considers OS-level stalls: transparent huge pages, swapping, page faults on first touch (`-XX:+AlwaysPreTouch`), and GC log writes blocking on disk', weight: 2, level: 'staff' },
      { id: 'verify', text: 'Defines success with the right metric (p99.9 over hours, per instance) and changes one variable at a time', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Switches collector or tunes GC flags without looking at GC logs',
      'Treats average or p50 latency as evidence',
      'Ignores the container CPU limit',
      'Calls `System.gc()` on a schedule to "control" pauses',
    ],
    explanation:
      'Periodic tail-latency spikes have many possible causes, and GC is only one of them. The approach is to put spikes and candidate causes on one timeline.\n\n**Is it GC at all?** Enable unified GC logging with timestamps (`-Xlog:gc*:file=...:uptime,time`) and compare pause times with spike times. the default G1 pause goal is 200 ms, so ordinary young pauses are expected to stay below that; 300 to 600 ms would suggest a full GC, evacuation failures, or humongous-object trouble. If the spikes do not line up with pauses, GC is not the cause.\n\n**Safepoints.** Application threads also stop for other safepoint operations: taking a thread dump with `jcmd Thread.print` shows up in `-Xlog:safepoint` as a `PrintThreads` operation. A pause also includes **time to safepoint**, the time for all threads to reach one, and a thread that is slow to arrive delays everyone. HotSpot keeps safepoint polls in counted loops (`-XX:+UseCountedLoopSafepoints`, with loop strip mining controlled by `-XX:LoopStripMiningIter`), and the default depends on the collector. `-Xlog:safepoint` reports "Reaching safepoint" separately from the time spent at the safepoint, and JFR has safepoint events.\n\n**CPU throttling.** With a CPU limit of 2, the container gets 2 CPUs worth of time per CFS period (100 ms by default). Parallel GC threads, JIT compiler threads and request threads can exhaust that quota early in a period, after which the whole process is throttled until the next period. Throttled periods are visible in the cgroup statistics (`nr_throttled`, `throttled_time`) and in container metrics. This produces spikes even with short GC pauses, and ZGC, which uses more concurrent CPU, can make it worse.\n\n**Other causes.** Downstream calls, connection pool waits, lock contention, synchronous log appenders, page faults on heap pages touched for the first time, transparent huge page compaction, and noisy neighbours.\n\n**Then act.** If GC pauses are the cause, fix the specific mechanism: more headroom against evacuation failures and full GCs, less allocation or fewer humongous objects, or ZGC, accepting more CPU and memory. If throttling is the cause, raise or remove the CPU limit, or reduce GC and compiler thread counts. Verify on p99.9 per instance over hours, changing one thing at a time.',
    productionImplications:
      'Switching collectors on a hunch is a common and expensive mistake: it changes CPU usage, memory needs and failure modes, and if the cause was throttling or a downstream dependency the spikes stay. Keep GC logs and a continuous low-overhead JFR recording in production so that the next spike can be explained from data already captured. Alert on container CPU throttling for latency-sensitive JVMs, and size CPU limits to cover GC and JIT bursts, not just steady-state request handling.',
    misconceptions: [
      {
        claim: 'Latency spikes in a Java service are almost always GC pauses.',
        correction:
          'They are one possible cause. Time to safepoint, CPU throttling, lock contention and downstream calls produce similar spikes; GC logs and JFR show which one it is.',
      },
      {
        claim: 'ZGC removes latency spikes because its pauses are below a millisecond.',
        correction:
          'It removes long GC pauses, but it needs spare CPU and heap headroom. Under a tight CPU limit its concurrent work can increase throttling, and allocation stalls appear when it cannot keep up.',
      },
    ],
    modelAnswer:
      'Before touching the collector I want to know whether the spikes coincide with GC pauses at all. I would turn on unified GC logging with wall-clock timestamps and put pause times next to the spike times. G1 aims for pauses under 200 milliseconds by default; several hundred would mean a full GC, evacuation failure or humongous allocations, and each of those has its own fix.\n\nIn parallel I would check two things people miss. First, safepoints: a pause includes the time for all threads to reach the safepoint, and other operations also stop the world, so I look at safepoint logging and JFR. Second, CPU throttling: with a limit of two CPUs, GC threads, JIT threads and request threads can burn the quota early in a scheduling period and the whole process is frozen until the next one. The cgroup throttling counters show that directly.\n\nI would also rule out the non-JVM causes: downstream latency, pool waits, lock contention, synchronous logging, first-touch page faults.\n\nThen I act on what I find. GC pauses: more headroom, less allocation, or ZGC with the CPU and memory cost accepted. Throttling: raise or remove the limit, or reduce GC and compiler threads. And I verify on p99.9 per instance over several hours, one change at a time, with a continuous JFR recording so the next spike is already captured.',
    followUps: [
      {
        prompt: 'The GC log shows young pauses of 15 ms, but JFR shows a safepoint operation that took 420 ms in total, of which 405 ms was spent reaching the safepoint. What do you look for?',
        difficulty: 'advanced',
        keyPoints: [
          'One or more threads did not reach a safepoint poll quickly: for example long-running code without polls or a thread in a native call',
          'HotSpot keeps polls in counted loops (loop strip mining), so a long loop is only one candidate; do not assume the cause',
          'Safepoint logging names the operation and the time spent reaching it; the safepoint timeout options (`-XX:+SafepointTimeout`) exist to flag slow arrival',
          'Throttling or descheduling can also delay arrival: a thread that is not running cannot reach the poll',
        ],
        modelAnswer:
          'Almost all the time went into reaching the safepoint, so the question is which thread was late. Candidates are code that does not reach a poll for a long time, a thread in a native call, or a thread that simply was not running because the container was throttled or the node was overloaded. I would use safepoint logging to see the operation and the time spent reaching it, enable the safepoint timeout option to flag slow arrival, and check throttling counters for the same moment. If it is code, I would break up the long operation; if it is throttling, the fix is CPU capacity, not code.',
      },
      {
        prompt: 'The cause turns out to be CPU throttling. Removing the limit is not allowed by the platform team. What are your options and their trade-offs?',
        difficulty: 'expert',
        keyPoints: [
          'Raise the limit relative to the request, or align it with real peak usage including GC and JIT bursts',
          'Reduce `ParallelGCThreads`, `ConcGCThreads` and compiler threads so the JVM does not size itself for more parallelism than the quota allows',
          'Reduce allocation so GC needs less CPU; warm up before taking traffic so JIT bursts happen outside serving',
          'Check that the JVM sees the right CPU count (`-XX:ActiveProcessorCount`) and measure throttled periods after each change',
        ],
        modelAnswer:
          'Then I make the JVM fit the quota. I check what CPU count the JVM derived, and set the GC and compiler thread counts explicitly so a burst of parallel GC work cannot consume the whole period at once; that makes pauses a bit longer but removes the freezes. I reduce allocation so the collector has less work, and I move JIT warm-up before the instance takes traffic. I would still make the case with throttling data that the limit should match real peak usage including GC, because every workaround trades latency somewhere else.',
      },
    ],
    prerequisites: ['G1 pauses', 'Safepoints', 'Container CPU limits'],
    versions: [{ tech: 'Java', range: '21', note: 'Unified logging tags `gc` and `safepoint`, the G1 default pause goal of 200 ms and the JFR safepoint events were checked on JDK 21 only.' }],
    references: [
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First Garbage Collector Tuning',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html',
        kind: 'official',
      },
      { title: 'The java command (Java SE 21): Enable Logging with the JVM Unified Logging Framework', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html', kind: 'official' },
      { title: 'Kubernetes: Resource Management for Pods and Containers', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/', kind: 'official' },
      { title: 'Linux kernel documentation: CFS Bandwidth Control (quota, period, nr_throttled)', url: 'https://docs.kernel.org/scheduler/sched-bwc.html', kind: 'official' },
      { title: 'JEP 439: Generational ZGC (goals: allocation stalls, heap and CPU overhead)', url: 'https://openjdk.org/jeps/439', kind: 'spec' },
    ],
    estimatedSeconds: 540,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'claims', 'references', 'versions'],
      fingerprint: 'bccae21580bb576e',
      limitations: 'Logging, flags and JFR events were checked on JDK 21 only. Safepoint-timeout output and throttling effects were not reproduced. The diagnosis plan is judgement.',
    },
  },
  {
    id: 'java-gc-009',
    tags: ['memory-leak', 'lambda-capture', 'scheduled-executor', 'heap-dump'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A report exporter whose live set grows with every export',
    prompt:
      '`ExportService` is a singleton, and the `ScheduledExecutorService` is shared by the whole application. After each export, the heap occupancy after collection grows by roughly the size of the exported PDF and never comes down; a heap dump shows thousands of large `byte[]` objects that contain PDF documents. `ObjectStore.put` uploads the bytes and keeps no reference to them.\n\nSelect the **one line** that causes the leak.',
    snippet: {
      language: 'java',
      code: code`
        public class ExportService {
            private final ScheduledExecutorService scheduler;
            private final Metrics metrics;
            private final ObjectStore store;

            public ExportService(ScheduledExecutorService scheduler, Metrics metrics, ObjectStore store) {
                this.scheduler = scheduler;
                this.metrics = metrics;
                this.store = store;
            }

            public void export(Report report) {
                byte[] pdf = Renderer.toPdf(report);
                store.put(report.id() + ".pdf", pdf);
                scheduler.scheduleAtFixedRate(() -> metrics.record("export.size.bytes", pdf.length), 0, 1, TimeUnit.MINUTES);
            }
        }
      `,
    },
    answer: [15],
    lineNotes: {
      '2': 'Sharing one scheduler across the application is normal. It becomes a GC root path only because tasks are added to it and never removed.',
      '13': 'Allocating a large array per export is expected. It would become garbage when `export` returns if nothing long-lived referenced it.',
      '14': 'The prompt states that the store keeps no reference after uploading, so this call does not retain the array.',
    },
    explanation:
      'Line 15 schedules a **new periodic task on every export** and never cancels it. A periodic task stays in the executor\'s queue forever, and the executor is reachable from a live thread, so everything the task references stays reachable too.\n\nThe lambda uses `pdf.length`, but a lambda captures **variables**, not the expressions computed from them: it captures the local variable `pdf`, which refers to the whole array. Every export therefore pins its complete PDF through the chain `scheduler thread → work queue → ScheduledFutureTask → lambda → byte[]`. It also adds one more task that runs every minute, so the scheduler does ever more pointless work.\n\nThe fix is to record the metric once, directly, for example `metrics.record("export.size.bytes", pdf.length)` inside `export`, or to register a single gauge at construction time that reads a field updated by each export. If something must run later, capture only what it needs (`int size = pdf.length;`) and keep the returned `ScheduledFuture` so it can be cancelled.',
    productionImplications:
      'Lambdas and anonymous classes handed to long-lived infrastructure, such as schedulers, event buses, caches, and `CompletableFuture` chains that never complete, are a frequent source of leaks, because the captured state is invisible at the call site. In a heap dump, the path to GC roots of a leaked object ends in something like `ScheduledThreadPoolExecutor` or a listener list, with a synthetic lambda class in between. Watch the queue size of shared executors as a metric, and review every `schedule*` and `register*` call for a matching cancel or unregister.',
    misconceptions: [
      {
        claim: 'A lambda that uses `array.length` captures only the integer.',
        correction: 'It captures the variable `array`, and through it the whole array. Copy the value into its own local variable first if only the value is needed.',
      },
      {
        claim: 'Objects referenced only from a local variable become garbage when the method returns.',
        correction: 'Only if nothing that outlives the method references them. A captured local lives on in the lambda for as long as the lambda is reachable.',
      },
    ],
    modelAnswer:
      'Line fifteen. Every export schedules a new periodic task that is never cancelled, so it lives in the shared scheduler\'s queue forever, and the scheduler is reachable from its worker thread. The lambda only uses pdf dot length, but it captures the variable pdf, so it keeps the whole array alive. That is one PDF retained per export, exactly the growth we see. I would record the metric directly in export, or register one gauge at start-up that reads the last size, and in general keep the ScheduledFuture of any periodic task so it can be cancelled.',
    followUps: [
      {
        prompt: 'In the heap dump, how would you confirm this chain from one of the leaked arrays?',
        difficulty: 'intermediate',
        keyPoints: [
          'Select a large `byte[]` and compute its path to GC roots excluding weak and soft references',
          'Expect: thread of the scheduler, its work queue, a `ScheduledFutureTask`, a synthetic lambda class, the captured array',
          'The dominator tree shows the executor queue retaining most of the heap',
          'The number of queued tasks equals the number of exports since start-up',
        ],
      },
      {
        prompt: 'A `CompletableFuture` chain registers callbacks on a future that never completes because a downstream call has no timeout. Why is that also a leak, and how do you prevent it?',
        difficulty: 'advanced',
        keyPoints: [
          'Each dependent stage and its captured state is referenced from the incomplete future',
          'If the future is referenced from something long-lived, such as a map of pending requests, nothing is ever released',
          'Use `orTimeout` or `completeOnTimeout` and timeouts on the underlying client',
          'Remove pending entries on completion in all paths, including exceptional ones',
        ],
      },
    ],
    prerequisites: ['Lambda capture', 'GC roots and reachability', 'ScheduledExecutorService'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title: 'Java Language Specification, section 15.27.2: Lambda Body (captured variables)',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.27.2',
        kind: 'spec',
      },
      {
        title: 'ScheduledExecutorService.scheduleAtFixedRate (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ScheduledExecutorService.html#scheduleAtFixedRate(java.lang.Runnable,long,long,java.util.concurrent.TimeUnit)',
        kind: 'official',
      },
      {
        title: 'Java SE 21 Troubleshooting Guide: Troubleshoot Memory Leaks',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/troubleshooting-memory-leaks.html',
        kind: 'official',
      },
    ],
    hints: ['What happens to a periodic task after it has run once?', 'What exactly does the lambda capture?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'java-gc-014',
    tags: ['memory-leak', 'reachability', 'gc-roots', 'definition'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'What makes retained memory a leak in a garbage-collected language',
    prompt:
      'A team reviews a fictional `catalog-api` service written in Java 17. Heap usage measured right after each full or mixed collection climbs steadily for days, and the service eventually fails with `OutOfMemoryError: Java heap space`. A colleague says: "A garbage collector cannot leak, so this must be a collector bug." Which statement correctly defines a memory leak in a managed runtime and explains why the collector keeps the memory?',
    options: [
      {
        id: 'unreachable',
        text: 'Objects that nothing references any more but that the collector has not yet freed, because it only runs when the heap is full.',
        rationale:
          "Those objects are ordinary garbage, and reclaiming them is the collector's job. Collectors also run before the heap is full, and garbage that is still waiting is not what makes heap occupancy after collection climb.",
      },
      {
        id: 'reachable',
        text: 'Objects the program will never use again but that can still be reached from a live thread or a static field through a chain of references, so the collector must treat them as live.',
        rationale:
          'Correct. Collectors decide liveness by reachability, not by whether the program will use an object again. An object held by a static map, a registered listener or a scheduled task is reachable, so it is retained, however unneeded it is.',
      },
      {
        id: 'missing-free',
        text: 'Objects created with `new` for which the developer never called a release method, because the collector frees only objects that were released explicitly.',
        rationale:
          'That describes manual memory management. Java has no free for ordinary objects, and the collector reclaims anything unreachable without being told.',
      },
      {
        id: 'large-objects',
        text: 'Objects that are too large to be moved or compacted, so the collector skips them and the heap fragments.',
        rationale:
          'Large objects can cause fragmentation or extra collection work, but a collector still reclaims them once they are unreachable. Size is not what keeps an object alive.',
      },
    ],
    answer: 'reachable',
    explanation:
      "A tracing collector approximates this by following references from roots (a live thread's stack, a static field and similar). The Java Language Specification defines a reachable object as \"any object that can be accessed in any potential continuing computation from any live thread\", and a collector must not reclaim such an object. The collector cannot know whether the program intends to use a reachable object again, so it cannot reclaim it.\n\nA managed-memory leak is therefore **reachable but unused** objects: some reference chain, usually unintended, still points at them. Typical holders are a static collection that only grows, a cache without eviction, a listener that was never deregistered and a scheduled task whose lambda captured a large object. The collector is working correctly in each case. The fix is to break the reference, not to tune the collector.",
    productionImplications:
      'Because the retained set is reachable, the signature is a rising live set: heap occupancy measured **after** collections trends upward over hours or days while pauses and collection frequency grow, until the heap fills. A larger heap only delays the failure. Look at the trend after full or mixed collections, not at the peak, then use a heap dump or histogram to find which reference chain holds the objects.',
    misconceptions: [
      {
        claim: 'A garbage-collected language cannot leak memory.',
        correction:
          'The collector frees unreachable objects only. Objects that are still referenced but no longer needed are retained, and that is a leak in a managed runtime.',
      },
      {
        claim: 'Any growth in heap usage is a leak.',
        correction:
          'Occupancy that falls back after each collection is normal allocation and garbage. A leak shows as growth in the occupancy measured after full collections.',
      },
    ],
    modelAnswer:
      'In a managed runtime a leak means objects that are still reachable but that the program no longer needs. The collector decides by reachability from roots such as thread stacks and static fields. It cannot tell that I am done with an object, so anything a chain of references still points to is kept. Plain garbage is unreachable and gets collected, so it is not a leak. The usual causes are static collections, caches without eviction, listeners and captured lambdas, and the fix is to remove the reference rather than to tune the collector.',
    followUps: [
      {
        prompt:
          'Heap usage shown by the monitoring dashboard rises and falls in a sawtooth. How do you tell normal behaviour from a leak?',
        difficulty: 'intermediate',
        keyPoints: [
          'Compare the low points of the sawtooth, the occupancy after full collections, over a long window',
          'A flat floor means normal garbage; a rising floor means a growing live set',
          'Confirm with a heap histogram or dump taken some time apart',
        ],
      },
      {
        prompt: 'Why can a leak be present while the JVM has not yet thrown `OutOfMemoryError`?',
        difficulty: 'advanced',
        keyPoints: [
          'The leaked set grows slowly and is still smaller than the maximum heap',
          'The error appears only when a collection cannot free enough space for an allocation',
          'Before that point the leak shows only as a rising live set and longer or more frequent collections',
        ],
      },
    ],
    prerequisites: ['Garbage collection basics', 'Object references'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title:
          'The Java Language Specification, Java SE 17: 12.6.1 Implementing Finalization (definition of a reachable object)',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-12.html#jls-12.6.1',
        kind: 'spec',
      },
      {
        title: 'Java SE 17 Troubleshooting Guide: Troubleshoot Memory Leaks',
        url: 'https://docs.oracle.com/en/java/javase/17/troubleshoot/troubleshooting-memory-leaks.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '12c978b9674f55a3',
      limitations:
        'Checked against JLS 12.6.1 and the Java 17 guide to troubleshooting memory leaks. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-gc-015',
    tags: ['cpu-profiling', 'jfr', 'flame-graph', 'self-time', 'inclusive-time'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Reading self and total time in a CPU profile',
    prompt:
      'A report job parses 50,000 order lines and sums the amounts per customer. It takes about 60 ms per round after warm-up, and the team wants it faster. A JFR recording (`settings=profile`, JDK 21) gives the summaries below. `parseSlow` is the application\'s parsing method.\n\nWhich change should the team try first?',
    exhibits: [
      {
        id: 'total',
        kind: 'table',
        title: 'Total (inclusive) samples: the method or anything it called was running',
        columns: ['Method', 'Samples', 'Share of 516'],
        rows: [
          ['OrderReport.totals', 516, '100%'],
          ['OrderReport.parseSlow', 427, '82.8%'],
          ['java.util.regex.Pattern.compile', 342, '66.3%'],
          ['java.util.regex.Pattern.expr', 237, '45.9%'],
          ['java.util.HashMap.merge', 85, '16.5%'],
        ],
      },
      {
        id: 'self',
        kind: 'table',
        title: 'Self samples: the method itself was on top of the stack',
        columns: ['Method', 'Samples', 'Share of 516'],
        rows: [
          ['java.util.regex.Pattern.atom', 88, '17.1%'],
          ['java.util.HashMap.hash', 51, '9.9%'],
          ['java.util.regex.Pattern.sequence', 40, '7.8%'],
          ['java.util.regex.Pattern.expr', 40, '7.8%'],
          ['java.util.regex.Pattern.compile(String)', 38, '7.4%'],
        ],
        caption: 'From a real recording of a synthetic workload; see docs/verification/part7/cpu-profiling.md. Inclusive counts can sum to more than 100%, because one sample counts for every method on its stack.',
      },
    ],
    options: [
      {
        id: 'precompile',
        text: 'Compile the regular expression once into a `static final Pattern` and reuse it in `parseSlow`.',
        rationale:
          'Correct. Two thirds of all samples are inside `Pattern.compile` and its callees (`expr`, `atom` and so on). The pattern never changes, so this work can be done once. In the recorded experiment the median round dropped from 59 ms to 21 ms.',
      },
      {
        id: 'atom',
        text: 'Optimise `Pattern.atom`, the method with the highest self time.',
        rationale:
          'Self time points at the leaf where the CPU was, here an internal of the regex compiler that the team does not own. The useful question is which of *our* calls leads there, which the inclusive column answers: `compile`, called from `parseSlow`.',
      },
      {
        id: 'hashmap',
        text: 'Replace the `HashMap` with a faster map, since `HashMap.hash` and `merge` appear in both tables.',
        rationale:
          'The map accounts for about a sixth of the samples. Even removing it entirely would save less than the regex compilation, and aggregation per customer is the real work of the job.',
      },
      {
        id: 'threads',
        text: 'Run the parsing on several threads, because the profile shows the job is CPU-bound.',
        rationale:
          'Parallelism would spread the wasted work over more cores instead of removing it. First remove the repeated compilation; then measure whether more parallelism is still needed.',
      },
    ],
    answer: 'precompile',
    explanation:
      'A sampling profiler records the stack of running threads at intervals. Two views of the same samples answer different questions:\n\n- **Self time** counts a method only when it is on top of the stack. It shows where the CPU physically was, often deep inside libraries.\n- **Total (inclusive) time** counts a method whenever it is anywhere on the stack. It shows which call paths are expensive, including the code you own that triggers the work.\n\nHere no single self entry is large, and the top one is an internal of the regex compiler. The inclusive view shows that `Pattern.compile`, reached from `parseSlow`, is on the stack in two thirds of all samples. The pattern is a constant, so compiling it on every line is pure waste: hoist it into a `static final Pattern` (a `Pattern` is immutable and safe to share between threads).\n\nIn a flame graph the same fact appears as a wide `compile` frame above `parseSlow`: width is inclusive time, the top edge is self time.',
    productionImplications:
      'Start from the inclusive view and walk down from your own entry points until the width stops making sense, then check self time at the leaves. Re-measure after each change, ideally with the same workload, because removing one hot spot changes the shares of everything else. Repeated compilation (regexes, serializers, reflection, date formatters) is a common hot spot in parsing code.',
    misconceptions: [
      {
        claim: 'The method with the highest self time is the one to optimise.',
        correction: 'Self time shows the leaf, often a library internal. The fix is usually in the caller, found through inclusive time.',
      },
      {
        claim: 'Inclusive percentages should add up to 100%.',
        correction: 'A sample counts for every method on its stack, so nested methods share samples and the sum exceeds 100%.',
      },
    ],
    modelAnswer:
      'I would precompile the regular expression. The self column is spread out and its top entry is an internal of the regex compiler, which is not where I can change anything. The inclusive column shows that Pattern compile, called from parseSlow, is on the stack in two thirds of the samples. The pattern never changes, so compiling it per line is pure waste: I make it a static final Pattern and reuse it, which is safe because patterns are immutable. Then I record again, because the shares will shift once that waste is gone.',
    followUps: [
      {
        prompt: 'After the change, the profile shows `HashMap.merge` at 20% self time. Should you optimise it next?',
        difficulty: 'intermediate',
        keyPoints: [
          'Its share rose because the total shrank, not because it got slower',
          'Compare absolute time against the goal before optimising further',
          'Aggregation per customer is the necessary work; pre-sizing the map is the cheap option',
        ],
        modelAnswer:
          'Not automatically. Its share went up because the total went down. I would check whether the job now meets its target; if not, pre-sizing the map is cheap, but merging per customer is the actual work of the job, so there is little to gain.',
      },
    ],
    prerequisites: ['Call stacks', 'Regular expressions in Java'],
    versions: [{ tech: 'Java', range: '21', note: 'Recorded with JFR on Temurin 21.0.5; jfr view exists from JDK 21; jfr print from JDK 12 (and later JDK 11 updates).' }],
    references: [
      { title: 'JDK 21 tools: jfr', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html', kind: 'official' },
      { title: 'Java SE 21 API: java.util.regex.Pattern', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/regex/Pattern.html', kind: 'official' },
      { title: 'Brendan Gregg: Flame Graphs', url: 'https://www.brendangregg.com/flamegraphs.html', kind: 'article' },
    ],
    estimatedSeconds: 240,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims', 'versions'],
      limitations: 'The item has no code to execute; every count in the exhibits was recomputed by the reviewer from the JFR recordings with jfr and summarise.py; the key and rationales were checked against the data. No human expert review.',
      fingerprint: '8b684a301a380f44',
    },
  },
  {
    id: 'java-gc-016',
    tags: ['cpu-profiling', 'off-cpu', 'wall-clock', 'lock-contention', 'jfr', 'transfer'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A slow endpoint whose CPU profile looks healthy',
    prompt:
      'A Spring Boot service on JDK 21 has a checkout endpoint whose p99 latency rose from 180 ms to 1.4 s after a release. CPU utilisation is about 25% on every instance. A CPU sampling profile of one instance during the slow period shows mostly JSON serialisation and nothing unusual; the release did not change serialisation.\n\nExplain why the CPU profile can look normal while the endpoint is slow, what kinds of waiting it cannot show, and how you would find where the time goes. Name the JFR events or other evidence you would use.',
    rubric: [
      { id: 'on-cpu', text: 'Explains that a CPU (execution) sampler only sees threads that are running Java code, so time spent waiting is invisible to it', weight: 3, level: 'must' },
      { id: 'kinds', text: 'Names the kinds of off-CPU time: lock contention, waiting for a connection from a pool, socket or file I/O, sleeps or parks, queueing in an executor', weight: 3, level: 'must' },
      { id: 'evidence', text: 'Uses evidence that covers waiting: JFR jdk.JavaMonitorEnter, jdk.ThreadPark, jdk.SocketRead and similar events, thread dumps over time, a wall-clock profile, pool metrics or a trace with spans', weight: 3, level: 'must' },
      { id: 'compare', text: 'Compares with a baseline from before the release and looks for what the release changed (a new lock, a smaller pool, a new remote call)', weight: 2, level: 'senior' },
      { id: 'low-cpu', text: 'Reads the 25% CPU as a hint that requests are waiting rather than computing', weight: 1, level: 'senior' },
    ],
    redFlags: [
      'Concludes from the CPU profile that serialisation must be optimised',
      'Assumes the profiler is broken because it does not show the slow part',
    ],
    explanation:
      'A CPU sampling profiler (JFR `jdk.ExecutionSample`, async-profiler in cpu mode) takes samples of threads that are executing. A request that spends 1.2 s waiting for a lock, a database connection, a socket read or a slot in an executor queue is mostly not executing, so it adds few or no samples. The profile then faithfully shows what the CPU did, which was normal work such as serialisation, while the latency comes from waiting. The low CPU utilisation points the same way.\n\nTo see the waiting:\n\n- JFR records blocking events above a threshold (20 ms with the default settings, 10 ms with the profile settings): `jdk.JavaMonitorEnter` (contended `synchronized`), `jdk.ThreadPark` (locks and queues from `java.util.concurrent`), `jdk.SocketRead` and `jdk.FileRead`. Their stack traces show who waited where, and for how long.\n- A wall-clock profile (async-profiler `-e wall`) samples all threads regardless of state.\n- Several thread dumps a few seconds apart show threads repeatedly `BLOCKED` or `WAITING` on the same monitor or pool.\n- Pool metrics (active, pending, wait time) and a distributed trace locate the wait at a dependency.\n\nThen compare with the previous release: a new `synchronized` block, a smaller connection pool or a new remote call is the usual cause.',
    productionImplications:
      'Keep a low-overhead continuous JFR recording in production so that blocking events from the slow period exist when you need them. Profile wall-clock time as well as CPU time when latency, not cost, is the problem.',
    misconceptions: [
      {
        claim: 'If the profiler does not show it, the time is not spent in this process.',
        correction: 'A CPU profiler shows only on-CPU time; waiting inside the process is invisible to it.',
      },
    ],
    modelAnswer:
      'A CPU sampling profiler only samples threads that are running, so a request that spends most of its 1.4 seconds waiting barely appears in it. The profile shows what the CPU did, which was normal serialisation, while the latency is waiting, which also fits the CPU being at only 25%. The waiting could be lock contention, waiting for a pool connection, socket reads to a dependency, parking on a queue or executor queueing. I would look at JFR blocking events, monitor enter, thread park and socket read, with their stack traces and durations, take a few thread dumps a few seconds apart to see which monitor or pool threads are stuck on, or run a wall-clock profile. Pool metrics and a trace would tell me if it is a dependency. Then I compare with the previous release to see what introduced the wait, typically a new synchronized block, a smaller pool or a new remote call.',
    followUps: [
      {
        prompt: 'The JFR recording shows `jdk.JavaMonitorEnter` events of 300 to 900 ms on one `synchronized` method of a new cache. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'The cache serialises all requests behind one monitor, probably holding it during a slow load',
          'Do the slow work outside the lock, or use a per-key computation (ConcurrentHashMap.computeIfAbsent is also per bin and must stay short)',
          'Verify with a new recording that the monitor waits disappear and latency recovers',
        ],
        modelAnswer:
          'All requests queue on one monitor, most likely because the cache loads a value while holding the lock. I would move the slow load outside the lock or use a per-key loader so that unrelated keys do not wait, then record again to confirm the monitor waits are gone.',
      },
    ],
    prerequisites: ['Thread states', 'Connection pools'],
    versions: [{ tech: 'Java', range: '17+', note: 'JFR event names as in JDK 21.' }],
    references: [
      { title: 'JDK 21 tools: jfr (use jfr metadata to list event types)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html', kind: 'official' },
      { title: 'async-profiler: profiling modes (cpu, wall, lock, alloc)', url: 'https://github.com/async-profiler/async-profiler', kind: 'official' },
      { title: 'Brendan Gregg: Off-CPU Analysis', url: 'https://www.brendangregg.com/offcpuanalysis.html', kind: 'article' },
    ],
    estimatedSeconds: 540,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Event names and thresholds checked by an independent model against the JDK 21 JFR settings files and jfr man page, and wall-clock mode against the async-profiler docs. No human expert review.',
      fingerprint: '245ffbcedec7737a',
    },
  },
  {
    id: 'java-gc-017',
    tags: ['cpu-profiling', 'sampling', 'instrumentation', 'safepoint-bias', 'overhead'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a sampling CPU profiler can and cannot tell you',
    prompt:
      'A team records a CPU profile of a JDK 21 service with JFR\'s method sampling (`jdk.ExecutionSample`). Which statements about the result are true? Select all that apply.',
    options: [
      {
        id: 'estimate',
        text: 'The share of samples in which a method is on the stack estimates the share of CPU time spent in that method and everything it calls.',
        rationale: 'Correct. That is total (inclusive) time, estimated statistically from the samples.',
      },
      {
        id: 'overhead',
        text: 'Sampling adds much less overhead than instrumenting every method entry and exit, which is why it can be left running in production.',
        rationale: 'Correct. The cost depends on the sampling rate, not on how many calls the program makes. JFR is designed for continuous use in production with low overhead.',
      },
      {
        id: 'counts',
        text: 'The profile tells you exactly how many times each method was called.',
        rationale: 'Wrong. Sampling sees where time goes, not call counts. A method called a million times that returns instantly may never be sampled; counting needs instrumentation.',
      },
      {
        id: 'waiting',
        text: 'Threads blocked on a lock or waiting for a socket read contribute samples in proportion to how long they wait.',
        rationale: 'Wrong. Execution samples are taken of threads running Java code. Waiting time needs other evidence, such as JFR blocking events or a wall-clock profile.',
      },
      {
        id: 'bias',
        text: 'Profilers that can sample only at safepoints may attribute time to the wrong method, so a sampler that does not depend on safepoints gives more accurate attribution.',
        rationale: 'Correct. Safepoint bias makes samples cluster at safepoint polls such as loop back-edges and method returns. JFR and async-profiler sample without waiting for a safepoint.',
      },
    ],
    answer: ['estimate', 'overhead', 'bias'],
    explanation:
      'A sampling profiler interrupts the program at intervals and records the stacks of running threads. Counting samples estimates where CPU time goes; the estimate improves with more samples.\n\n- **Overhead** is set by the sampling rate, so it stays low and predictable. Instrumentation, which records every call, gives exact counts but slows hot, small methods so much that it distorts the result.\n- **Waiting is invisible**: a thread blocked on a lock or I/O is not running and is not sampled by an execution sampler.\n- **Safepoint bias**: older Java profilers based on `Thread.getAllStackTraces` could only see threads at safepoints, so time was attributed to the nearest safepoint poll rather than the hot code. JFR\'s method sampler and async-profiler do not have this bias in the same way.',
    productionImplications:
      'Because sampling is cheap, you can record continuously and look at the slow period after the fact. Remember what a CPU profile excludes: if latency is the complaint and CPU is low, look at blocking events or a wall-clock profile instead.',
    misconceptions: [
      {
        claim: 'A profiler shows how often each method is called.',
        correction: 'A sampling profiler estimates time, not counts; counting needs instrumentation.',
      },
    ],
    modelAnswer:
      'The share of samples estimates inclusive CPU time, and sampling is cheap enough for production because its cost depends on the rate, not on the number of calls. It does not give call counts, and it does not see threads that are waiting, because it samples running threads. Profilers that could only sample at safepoints misattributed time; JFR and async-profiler avoid that.',
    followUps: [
      {
        prompt: 'Why can instrumenting every method make a profile less accurate, not more?',
        difficulty: 'intermediate',
        keyPoints: [
          'The timing code costs more than small, hot methods themselves',
          'It changes inlining and JIT decisions, so the measured program differs from the real one',
        ],
        modelAnswer:
          'Because the measuring code is more expensive than many of the small methods it measures, and it changes how the JIT inlines and compiles them, so the profile describes a different, slower program.',
      },
    ],
    prerequisites: ['Call stacks', 'JIT compilation'],
    versions: [{ tech: 'Java', range: '11+', note: 'JFR is part of OpenJDK from 11.' }],
    references: [
      { title: 'JDK 21 tools: jfr', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html', kind: 'official' },
      { title: 'async-profiler (README: safepoint bias)', url: 'https://github.com/async-profiler/async-profiler', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      limitations: 'Key and rationales checked by an independent model against JDK 21 JFR sampler sources and the async-profiler README. No human expert review.',
      fingerprint: 'a2dd816e06eb6013',
    },
  },
])
