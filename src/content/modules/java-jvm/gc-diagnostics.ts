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
        text: 'Large arrays are being allocated as humongous objects straight into the old generation, and only a marking cycle frees them. Raise `-XX:G1HeapRegionSize` to 8m, or stop materialising whole result sets.',
        rationale:
          'Correct. The pause cause is "G1 Humongous Allocation", more than 500 regions are humongous, and the Remark phase frees about 2 GB each time. With 4 MB regions, the lists\' backing arrays of 2 MB or more are humongous; with 8 MB regions they become ordinary young objects.',
      },
      {
        id: 'eden',
        text: 'Eden is too small, so young collections run too often. Raise `-XX:G1NewSizePercent` to give the young generation more room.',
        rationale:
          'Eden may grow to 1178 regions, and this pause started when only 212 were in use. The collection was not triggered by a full eden.',
      },
      {
        id: 'leak',
        text: 'The old generation is leaking, which keeps occupancy above the marking threshold. Capture a heap dump and look for the retained objects.',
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
])
