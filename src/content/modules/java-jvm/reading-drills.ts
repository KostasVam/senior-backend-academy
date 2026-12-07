import { code, defineQuestions } from '@/content/define'

export default defineQuestions('java-jvm', 'gc-diagnostics', [
  {
    id: 'java-gc-010',
    tags: ['diagnostics-reading', 'thread-dump', 'jcmd', 'synchronized', 'lock-contention', 'tomcat'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A service whose request threads all stop at the same frame',
    prompt:
      'A pricing service on JDK 21 (embedded Tomcat, default 200 request threads) stops answering `/quote`. CPU is near zero and heap usage is normal. Thread dumps taken 15 seconds apart look the same. The first exhibit shows three of the 200 request threads; the second summarises the states of all of them. `jcmd <pid> Thread.print` printed no deadlock report.\n\nWhat do the dumps show, and which change addresses it?',
    exhibits: [
      {
        id: 'dump',
        kind: 'code',
        language: 'plaintext',
        title: 'jcmd <pid> Thread.print (excerpt: three of 200 request threads; JDK frames abbreviated)',
        code: code`
          "http-nio-8080-exec-4" #61 [31842] daemon prio=5 os_prio=0 cpu=2210.54ms elapsed=6204.88s tid=0x00007f2d3c1a8000 nid=31842 waiting on condition  [0x00007f2cf0bfd000]
             java.lang.Thread.State: WAITING (parking)
          	at jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)
          	- parking to wait for  <0x00000000f3c0a1d8> (a java.util.concurrent.CompletableFuture$Signaller)
          	at java.util.concurrent.locks.LockSupport.park(java.base@21.0.5/LockSupport.java:221)
          	...
          	at jdk.internal.net.http.HttpClientImpl.send(java.net.http@21.0.5/HttpClientImpl.java:931)
          	at jdk.internal.net.http.HttpClientFacade.send(java.net.http@21.0.5/HttpClientFacade.java:133)
          	at com.example.pricing.PartnerRateClient.fetch(PartnerRateClient.java:62)
          	at com.example.pricing.RateCache.refresh(RateCache.java:41)
          	at com.example.pricing.RateCache.get(RateCache.java:28)
          	- locked <0x00000000e1b4c2a0> (a com.example.pricing.RateCache)
          	at com.example.pricing.QuoteController.quote(QuoteController.java:37)
          	...

          "http-nio-8080-exec-9" #66 [31847] daemon prio=5 os_prio=0 cpu=118.07ms elapsed=6204.87s tid=0x00007f2d3c1b4800 nid=31847 waiting for monitor entry  [0x00007f2ceeffa000]
             java.lang.Thread.State: BLOCKED (on object monitor)
          	at com.example.pricing.RateCache.get(RateCache.java:27)
          	- waiting to lock <0x00000000e1b4c2a0> (a com.example.pricing.RateCache)
          	at com.example.pricing.QuoteController.quote(QuoteController.java:37)
          	...

          "http-nio-8080-exec-12" #69 [31850] daemon prio=5 os_prio=0 cpu=131.62ms elapsed=6204.87s tid=0x00007f2d3c1bd000 nid=31850 waiting for monitor entry  [0x00007f2cec7f9000]
             java.lang.Thread.State: BLOCKED (on object monitor)
          	at com.example.pricing.RateCache.get(RateCache.java:27)
          	- waiting to lock <0x00000000e1b4c2a0> (a com.example.pricing.RateCache)
          	at com.example.pricing.QuoteController.quote(QuoteController.java:37)
          	...
        `,
      },
      {
        id: 'states',
        kind: 'table',
        title: 'States of the 200 threads named http-nio-8080-exec-*',
        columns: ['Thread state', 'Threads'],
        rows: [
          ['BLOCKED (on object monitor), waiting to lock the RateCache monitor', 199],
          ['WAITING (parking), inside HttpClient.send', 1],
          ['RUNNABLE', 0],
        ],
      },
    ],
    options: [
      {
        id: 'remote-call-under-lock',
        text: 'One request thread holds the `RateCache` monitor during the partner HTTP call, and the other 199 queue for it. Fetch outside the synchronized region.',
        rationale:
          'Correct. The call should also get a timeout. `exec-4` has `- locked <0x...e1b4c2a0> (a ...RateCache)` in `RateCache.get`, and its stack continues through `refresh` into `HttpClient.send`, parked on a `CompletableFuture`. The other 199 are `BLOCKED` on the same address. While the partner call is slow, every request that needs `RateCache` waits.',
      },
      {
        id: 'deadlock',
        text: 'Two threads wait for each other\'s locks, so the requests never complete. Restart the service and acquire the locks in a fixed order.',
        rationale:
          'A deadlock needs a cycle. The holder is not waiting for any lock; it waits for a network response. The JVM reports a deadlock as "Found one Java-level deadlock", and none was reported.',
      },
      {
        id: 'raise-threads',
        text: 'The request pool is exhausted because its limit is too low. Raise the Tomcat maximum thread count so that more requests can be served.',
        rationale:
          'The pool is exhausted because of the lock, not because the limit is too low. New threads would also block on the same monitor, and the service would just accumulate more stuck threads.',
      },
      {
        id: 'cpu-bound',
        text: 'The threads are saturating the CPU, probably in a hot loop or in garbage collection. Profile the service and add cores.',
        rationale:
          'No thread is `RUNNABLE`, the `cpu=` fields are in the low hundreds of milliseconds after more than 6,000 seconds, and CPU usage is near zero. These threads are waiting, not computing.',
      },
      {
        id: 'fair-lock',
        text: 'Replace `synchronized` with a fair `ReentrantLock` so that the waiting threads are served in order and none starves.',
        rationale:
          'Fairness changes who gets the lock next, not how long it is held. The lock is still held across a slow remote call, so throughput stays at one request per partner round trip.',
      },
    ],
    answer: 'remote-call-under-lock',
    explanation:
      'Read a thread dump by grouping threads on the object they wait for, then looking at the one that holds it.\n\n- 199 of the 200 request threads are `BLOCKED (on object monitor)` and show `waiting to lock <0x00000000e1b4c2a0> (a com.example.pricing.RateCache)` at the same frame. A common address and a common frame is the signature of contention on one monitor.\n- The thread that holds that address is the one that shows `- locked <0x00000000e1b4c2a0>`: `exec-4`. Its state is `WAITING (parking)`, and the frames above `RateCache.get` show why: `refresh` calls `PartnerRateClient.fetch`, which blocks in `HttpClient.send` until the response arrives.\n- Nothing in the dump forms a cycle, so this is not a deadlock. It is a **lock held across blocking I/O**: the critical section lasts as long as the slowest partner call.\n\nThe fix is to shrink the critical section: decide under the lock whether a refresh is needed, call the partner outside it (or refresh in the background and serve the last good value), and set connect and request timeouts so that a hung partner cannot hold anything indefinitely.',
    productionImplications:
      'This is a classic way for one slow dependency to take a whole service down. The signs are low CPU, a full request pool and many threads in the same `BLOCKED` frame. Take two or three dumps a few seconds apart: if the lock holder is the same thread each time, it is stuck, not just busy. Add a timeout on every outbound call, bound the time threads may wait for shared state, and expose pool saturation as a metric so that the alert fires before the health check does. Remember that the holder only appears in the dump as `- locked`; searching for the address of the contended monitor is the quickest way to find it.',
    misconceptions: [
      {
        claim: 'Many BLOCKED threads mean a deadlock.',
        correction:
          'A deadlock is a cycle of waiters. A pile of threads blocked behind one holder that is itself waiting for I/O is contention, and it resolves as soon as the I/O does.',
      },
      {
        claim: 'If the service is stuck, adding threads or instances gives it more capacity.',
        correction:
          'Extra threads queue on the same monitor. Capacity only grows when the critical section shrinks or the slow call gets a deadline.',
      },
    ],
    modelAnswer:
      'I group the threads by the address they wait for. 199 request threads are BLOCKED on the monitor of one RateCache object. The only thread that has that address as locked is exec-4, and its stack runs from RateCache.get through refresh into HttpClient.send, parked and waiting for the partner. So the lock is held across a remote call. That is contention, not a deadlock, because the holder waits for the network and not for any lock. I would move the fetch out of the synchronized block, or refresh in the background and serve the last good value, add timeouts to the HTTP client, and alert on request-pool saturation.',
    followUps: [
      {
        prompt: 'How would you keep a single-flight refresh, so that 200 concurrent misses do not trigger 200 partner calls, without holding a lock during the call?',
        difficulty: 'advanced',
        keyPoints: [
          'Store a `CompletableFuture` (or a loading state) in the map; the first caller starts the fetch and the others wait on the future, not on a monitor',
          'Waiters can use a timeout on the future and fall back to the stale value',
          '`ConcurrentHashMap.computeIfAbsent` is not suitable for slow work, because it blocks other updates in the same bin',
          'Failures must be removed from the map so that a transient error is not cached',
        ],
      },
      {
        prompt: 'The same dump is taken on a virtual-thread-per-request service on JDK 21. What would differ in the symptoms and in the dump?',
        difficulty: 'expert',
        keyPoints: [
          '`jcmd Thread.print` does not list virtual threads; `jcmd <pid> Thread.dump_to_file -format=json` does',
          'A virtual thread blocked in `synchronized` pins its carrier on JDK 21, so a handful of carriers can be exhausted well before thousands of requests are waiting',
          'The remedy is the same (shrink the critical section, use a `ReentrantLock` or a future), and JDK 24 removed pinning on monitors',
        ],
      },
    ],
    prerequisites: ['Thread states', 'Monitors and synchronized', 'Reading a thread dump'],
    versions: [
      {
        tech: 'Java',
        range: '21',
        note: 'The header of a JDK 21 thread dump line contains the native thread id in brackets after the Java thread number, for example `#61 [31842]`; earlier releases do not print it.',
      },
    ],
    references: [
      {
        title: 'The jcmd command (Java SE 21): Thread.print',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html',
        kind: 'official',
      },
      {
        title: 'Java SE 21 Troubleshooting Guide: Diagnostic tools',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html',
        kind: 'official',
      },
    ],
    hints: [
      'Find the address that the BLOCKED threads wait for, then find the one thread that shows it as locked.',
      'Read the frames below the lock holder: what is it waiting for?',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'java-gc-011',
    tags: ['diagnostics-reading', 'g1', 'gc-logs', 'allocation-rate', 'young-collections'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'How fast does this service allocate?',
    prompt:
      'An `orders-api` instance on JDK 21 runs G1 with `-Xmx4g`. The team sees a young collection about every 0.9 seconds and asks whether the collector is the bottleneck. The exhibit is an excerpt of its GC log under steady load.\n\nUsing only the log, estimate the average allocation rate between the first and the last pause shown, in MB per second.',
    exhibits: [
      {
        id: 'gc-log',
        kind: 'code',
        language: 'plaintext',
        title: '-Xlog:gc:file=gc.log:uptime,level,tags (excerpt)',
        code: code`
          [3601.212s][info][gc] GC(2410) Pause Young (Normal) (G1 Evacuation Pause) 2288M->412M(4096M) 9.8ms
          [3602.108s][info][gc] GC(2411) Pause Young (Normal) (G1 Evacuation Pause) 2314M->431M(4096M) 10.4ms
          [3603.019s][info][gc] GC(2412) Pause Young (Normal) (G1 Evacuation Pause) 2333M->419M(4096M) 9.6ms
          [3603.902s][info][gc] GC(2413) Pause Young (Normal) (G1 Evacuation Pause) 2317M->428M(4096M) 10.1ms
          [3604.815s][info][gc] GC(2414) Pause Young (Normal) (G1 Evacuation Pause) 2326M->436M(4096M) 10.9ms
          [3605.711s][info][gc] GC(2415) Pause Young (Normal) (G1 Evacuation Pause) 2303M->424M(4096M) 9.7ms
          [3606.598s][info][gc] GC(2416) Pause Young (Normal) (G1 Evacuation Pause) 2313M->441M(4096M) 10.2ms
          [3607.512s][info][gc] GC(2417) Pause Young (Normal) (G1 Evacuation Pause) 2301M->433M(4096M) 10.6ms
          [3608.401s][info][gc] GC(2418) Pause Young (Normal) (G1 Evacuation Pause) 2326M->427M(4096M) 9.9ms
          [3609.317s][info][gc] GC(2419) Pause Young (Normal) (G1 Evacuation Pause) 2308M->439M(4096M) 10.3ms
        `,
      },
    ],
    unit: 'MB per second',
    expected: 2096,
    fullWithinPct: 8,
    partialWithinFactor: 1.5,
    explanation:
      'Each line reads `before->after(committed) pause`: heap occupancy when the pause started, occupancy when it ended, and the committed heap. What the application allocated between two pauses is the occupancy at the start of the next pause minus the occupancy at the end of the previous one, because nothing else adds to the heap in between (a young pause also promotes some data, but that is already counted in the "after" figure).\n\nFor GC(2410) to GC(2419) the nine gaps are 1902, 1902, 1898, 1898, 1867, 1889, 1860, 1893 and 1881 MB, together 16,990 MB. The timestamps are 8.105 s apart (3601.212 s to 3609.317 s), so the rate is 16,990 / 8.105, about **2,096 MB/s**, or roughly 2 GB/s. A quick estimate from "about 1.9 GB per 0.9 s" lands in the same place.\n\nThe rest of the log says how much that matters:\n\n- The pauses are 10 ms each, about 1.1% of the elapsed time. GC is not consuming the service.\n- The "after" figure stays at 410 to 440 MB, so the live set is small and stable. Nothing is leaking, and almost nothing survives.\n- Eden fills to about 1.9 GB each cycle; a young collection every 0.9 s is the normal result of a 2 GB/s allocation rate, not a fault.\n\nA high allocation rate is paid for in CPU (zeroing, cache pressure, GC threads), so it is worth reducing when the instance is CPU-bound, but the log alone gives no reason to resize the heap or change the collector.',
    productionImplications:
      'Allocation rate is the quickest first number to read from any GC log: it tells you how much work the collector must keep up with. Together with the pause share and the post-collection floor it separates three situations that all produce "frequent GC": a high rate with short pauses (this log, usually fine), a rate that outruns concurrent work (evacuation failures and full collections), and a rising floor (a leak). If the rate does need to come down, use JFR allocation profiling (`jdk.ObjectAllocationSample`) to find the call sites, because a heap histogram shows what is live, not what is created.',
    misconceptions: [
      {
        claim: 'A young collection every second means the young generation is too small.',
        correction:
          'The interval is simply eden size divided by the allocation rate. Here it is 1.9 GB at 2 GB/s. Whether that is a problem depends on pause length and CPU headroom, and both are fine in this log.',
      },
      {
        claim: 'The change in the "before" figure from one pause to the next is the allocation rate.',
        correction:
          'Compare the next "before" with the previous "after". Otherwise you also subtract the memory the previous collection freed, and you read the rate as roughly zero.',
      },
    ],
    modelAnswer:
      'I take the occupancy at the start of each pause minus the occupancy at the end of the previous one. That gives about 1.9 GB per gap, and the gaps add up to 16,990 MB over 8.1 seconds, so around 2,100 MB per second. The pauses are 10 ms every 0.9 s, about one percent of the time, and the heap after each collection stays near 430 MB, so there is no leak and the collector is keeping up. I would not resize the heap on this evidence. If the instance is CPU-bound I would use a JFR allocation profile to find who allocates 2 GB per second.',
    followUps: [
      {
        prompt: 'How would you find which code produces the allocation rate you computed?',
        difficulty: 'intermediate',
        keyPoints: [
          'JFR allocation samples with stack traces, or async-profiler in allocation mode',
          'Aggregate by top frame and by allocated class; compare under load with and without a suspect feature',
          'A class histogram or heap dump shows live objects only, not short-lived garbage',
        ],
      },
      {
        prompt: 'The same service now logs a pause of 300 ms with a "To-space exhausted" line at 2 GB/s. What changed in the picture, and what would you look at?',
        difficulty: 'advanced',
        keyPoints: [
          'The collector can no longer evacuate survivors into free regions: promotion outran concurrent marking and space reclamation',
          'Look at old-generation growth, the start of the concurrent cycle against occupancy, and heap headroom',
          'Mitigations: more headroom, earlier marking (`G1ReservePercent`, `InitiatingHeapOccupancyPercent`), more concurrent threads, and reducing premature promotion',
        ],
      },
    ],
    prerequisites: ['Reading unified GC log lines', 'Young generation and eden', 'Pause share of elapsed time'],
    versions: [
      {
        tech: 'Java',
        range: '17 to 25',
        note: 'The line format `Pause Young (Normal) (G1 Evacuation Pause) before->after(committed) duration` is the same on JDK 17 and 21 with `-Xlog:gc`.',
      },
    ],
    references: [
      { title: 'JEP 158: Unified JVM Logging', url: 'https://openjdk.org/jeps/158', kind: 'spec' },
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First Garbage Collector Tuning',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html',
        kind: 'official',
      },
    ],
    hints: ['Subtract the "after" figure of one pause from the "before" figure of the next.', 'Divide the sum by the time between the first and the last line.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'java-gc-012',
    tags: ['diagnostics-reading', 'g1', 'gc-logs', 'to-space-exhausted', 'full-gc', 'promotion', 'concurrent-marking'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A four-second pause at the end of a batch import',
    prompt:
      'A settlement service on JDK 21 runs G1 with `-Xms8g -Xmx8g` and default tuning. Requests time out for about four seconds shortly after the nightly import starts. Application logs show nothing unusual. The exhibit is the GC log around that moment, with the last normal cycle first.\n\nWhich reading is correct, and which action fits the evidence?',
    exhibits: [
      {
        id: 'gc-log',
        kind: 'code',
        language: 'plaintext',
        title: '-Xlog:gc:file=gc.log:uptime,level,tags (excerpt; collections between the two groups omitted)',
        code: code`
          [5379.402s][info][gc] GC(871) Pause Young (Concurrent Start) (G1 Evacuation Pause) 4120M->2987M(8192M) 33.1ms
          [5379.438s][info][gc] GC(872) Concurrent Mark Cycle
          [5381.017s][info][gc] GC(872) Pause Remark 3380M->2790M(8192M) 14.2ms
          [5381.121s][info][gc] GC(872) Pause Cleanup 2790M->2790M(8192M) 0.6ms
          [5381.130s][info][gc] GC(872) Concurrent Mark Cycle 1692.3ms
          [5389.552s][info][gc] GC(873) Pause Young (Prepare Mixed) (G1 Evacuation Pause) 3980M->2900M(8192M) 36.8ms
          [5398.870s][info][gc] GC(874) Pause Young (Mixed) (G1 Evacuation Pause) 3921M->2705M(8192M) 47.5ms
          [5407.311s][info][gc] GC(875) Pause Young (Mixed) (G1 Evacuation Pause) 3866M->2650M(8192M) 44.9ms
          ...
          [5611.209s][info][gc] GC(902) Pause Young (Concurrent Start) (G1 Evacuation Pause) 4390M->3350M(8192M) 41.2ms
          [5611.249s][info][gc] GC(903) Concurrent Mark Cycle
          [5613.940s][info][gc] GC(904) Pause Young (Normal) (G1 Evacuation Pause) 5602M->4710M(8192M) 78.9ms
          [5616.402s][info][gc] GC(905) Pause Young (Normal) (G1 Evacuation Pause) 6733M->6101M(8192M) 118.3ms
          [5618.755s][info][gc] GC(906) To-space exhausted
          [5618.755s][info][gc] GC(906) Pause Young (Normal) (G1 Evacuation Pause) 7580M->7392M(8192M) 301.7ms
          [5622.980s][info][gc] GC(907) Pause Full (G1 Compaction Pause) 8186M->2704M(8192M) 4211.6ms
        `,
      },
    ],
    options: [
      {
        id: 'promotion-outran-marking',
        text: 'The import promoted data into the old generation faster than marking and mixed collections could free it, so G1 ran out of space to evacuate into. It is not a leak.',
        rationale:
          'Correct. G1 fell back to a full collection. Give marking more headroom and reduce promotion during the import. After GC(902) the occupancy after each young pause climbs 3350, 4710, 6101 MB; the third pause logs `To-space exhausted`, and the full collection brings the heap down to 2704 MB, close to the 2650 MB floor before the import. The data was garbage, and it was promoted faster than the concurrent cycle (still running at GC(903)) could reclaim it.',
      },
      {
        id: 'leak',
        text: 'The old generation holds data that is never released, so occupancy keeps growing. Take a heap dump before the next occurrence and raise `-Xmx` in the meantime.',
        rationale:
          'The full collection reclaims 8186 MB down to 2704 MB, and the earlier mixed collections end at 2650 MB. The floor is flat, so the memory was reclaimable. A leak would show a floor that rises from one collection to the next.',
      },
      {
        id: 'pause-goal',
        text: 'The default pause goal is too loose, so G1 lets pauses grow. Lower `-XX:MaxGCPauseMillis` so that G1 keeps pauses short.',
        rationale:
          'G1 is already exceeding its 200 ms goal because it is out of space, not because the goal is loose. A lower target makes the young generation smaller and the collector more aggressive, which raises the work per second and does not create free regions.',
      },
      {
        id: 'metaspace',
        text: 'The full collection was triggered by Metaspace reaching its threshold after class loading during the import. Raise `-XX:MetaspaceSize` to postpone it.',
        rationale:
          'A Metaspace-triggered collection logs "Metadata GC Threshold" as its cause. Here the full collection follows a `To-space exhausted` young pause at a heap that is 8186 MB full.',
      },
      {
        id: 'system-gc',
        text: 'Something called `System.gc()` during the import, which forced the full collection. Disable explicit collections with `-XX:+DisableExplicitGC`.',
        rationale:
          'An explicit collection is labelled `Pause Full (System.gc())`. This one is a `G1 Compaction Pause`, preceded by an evacuation failure.',
      },
    ],
    answer: 'promotion-outran-marking',
    explanation:
      'Read the log as two stories side by side.\n\n**Before the import** (GC(871) to GC(875)). G1 starts a concurrent cycle when old-generation occupancy crosses its threshold, the cycle completes in 1.7 seconds (Remark brings 3380 to 2790 MB), and mixed collections then reclaim old regions, ending at about 2650 MB. That is the healthy rhythm, and it shows the live set is around 2.6 GB.\n\n**During the import** (GC(902) onwards). A concurrent start is again triggered, but now the occupancy after each young pause jumps by 1.4 GB (3350 to 4710 to 6101 MB). This is consistent with young collections promoting most of what they find: the import creates objects that live longer than one young cycle, so survivors overflow and are promoted early. The marking cycle started at GC(903) has not finished, so no mixed collection has been able to free any old region. Pause times grow (41, 79, 118 ms) because evacuation copies more and more. At GC(906) there are not enough free regions to copy the survivors into, which G1 reports as `To-space exhausted`; the pause lasts 301.7 ms and leaves the heap 7392 MB of 8192 MB full. The next allocation failure forces a **full compacting collection** that stops the application for 4.2 seconds, which is the stall clients see.\n\nThe full collection ends at 2704 MB, about the same as the floor before the import, so the data was reclaimable and there is no leak. The Oracle tuning guide lists the remedies for `To-space exhausted`: increase the reserve (`-XX:G1ReservePercent`), start marking earlier (a lower `-XX:InitiatingHeapOccupancyPercent`), and increase `-XX:ConcGCThreads` so that marking finishes sooner. The most effective measure is usually at the source: process the import in smaller batches, or release data sooner so that less of it is promoted.',
    productionImplications:
      'A full collection on G1 is a stop-the-world event whose length grows with the live set, and it is the usual cause of a one-off multi-second stall. Alert on `Pause Full` and `To-space exhausted` lines in the GC log rather than on average pause time. Compare the heap after a full collection with the floor from before the event to decide between a leak and a promotion burst. Tuning flags only buy headroom: size the heap for the peak of the import, keep batch sizes bounded, and test the import against a production-sized heap, because evacuation failure appears only once the old generation is nearly full.',
    misconceptions: [
      {
        claim: 'A full GC means the heap is too small, so doubling it is the fix.',
        correction:
          'More heap gives more headroom and can delay the failure, but the cause here is the rate of promotion compared with the speed of marking. A bigger import brings the same failure back.',
      },
      {
        claim: 'If a full collection frees most of the heap, G1 could have done it earlier and nothing is wrong.',
        correction:
          'G1 collects old regions only after marking identifies them, and marking runs concurrently with allocation. When allocation wins the race, the fallback is a long stop-the-world collection.',
      },
    ],
    modelAnswer:
      'There are two phases. Before the import the cycle is healthy: Remark and mixed collections bring the heap back to about 2.65 GB. During the import every young pause leaves a lot more in the heap, 3.3, 4.7, then 6.1 GB, so promotion is outrunning the marking cycle that started at GC(903). At GC(906) G1 reports To-space exhausted, and then it does a four-second full collection that ends at 2.7 GB. Since the heap goes back to its old floor this is a promotion burst, not a leak. I would reduce promotion at the source by batching the import, and give G1 more room with a larger reserve or earlier marking and more concurrent threads, and alert on To-space exhausted and Full GC lines.',
    followUps: [
      {
        prompt: 'Why does a larger `G1ReservePercent` help here, and what does it cost?',
        difficulty: 'advanced',
        keyPoints: [
          'It keeps a percentage of the heap free as a target for evacuation, and adaptive IHOP uses it to start marking earlier',
          'The cost is less usable heap and more frequent concurrent cycles',
          'It buys time for marking to finish but does not fix an allocation or promotion rate that stays above what the collector can sustain',
        ],
      },
      {
        prompt: 'How would you confirm that premature promotion is the mechanism rather than long-lived data?',
        difficulty: 'expert',
        keyPoints: [
          'Log survivor details with `-Xlog:gc+age=trace` and watch the tenuring threshold drop to 1 under survivor overflow',
          'Take JFR allocation profiling during the import and compare object lifetimes with the young collection interval',
          'Compare the occupancy after the full collection with the floor before the import: if they match, the promoted data was short-lived',
        ],
      },
    ],
    prerequisites: ['G1 concurrent marking and mixed collections', 'Evacuation failure', 'Reading unified GC logs'],
    versions: [
      {
        tech: 'Java',
        range: '17 to 25',
        note: 'The `To-space exhausted` message and the `G1ReservePercent`, `InitiatingHeapOccupancyPercent` and `ConcGCThreads` remedies are in the tuning guide for both JDK 17 and 21. G1 uses adaptive IHOP by default since JDK 9.',
      },
    ],
    references: [
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First Garbage Collector Tuning',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html',
        kind: 'official',
      },
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First (G1) Garbage Collector',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html',
        kind: 'official',
      },
    ],
    hints: ['Compare the heap after each young pause once the import starts.', 'Compare the heap after the full collection with the heap before the import.'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'java-gc-013',
    tags: ['diagnostics-reading', 'g1', 'gc-logs', 'memory-leak', 'live-set', 'concurrent-marking'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'multi',
    title: 'Concurrent cycles every half hour, getting closer together',
    prompt:
      'A `ledger-export` service on JDK 21 (G1, `-Xmx4g`) has run for a little over seven hours. Its p99 latency is slowly getting worse, and the on-call engineer sees marking cycles in the GC log that were not there in the first hours. Traffic has been steady. The exhibit shows only the concurrent cycles, five in a row.\n\nWhich statements does the log support? Select all that apply.',
    exhibits: [
      {
        id: 'gc-log',
        kind: 'code',
        language: 'plaintext',
        title: '-Xlog:gc:file=gc.log:uptime,level,tags (excerpt: only collections belonging to concurrent cycles)',
        code: code`
          [19810.402s][info][gc] GC(1500) Pause Young (Concurrent Start) (G1 Evacuation Pause) 2104M->1372M(4096M) 10.4ms
          [19810.442s][info][gc] GC(1501) Concurrent Mark Cycle
          [19812.735s][info][gc] GC(1501) Pause Remark 1698M->1288M(4096M) 18.4ms
          [19812.835s][info][gc] GC(1501) Pause Cleanup 1288M->1288M(4096M) 0.6ms
          [19812.855s][info][gc] GC(1501) Concurrent Mark Cycle 2412.6ms
          [21612.118s][info][gc] GC(1507) Pause Young (Concurrent Start) (G1 Evacuation Pause) 2410M->1688M(4096M) 14.3ms
          [21612.158s][info][gc] GC(1508) Concurrent Mark Cycle
          [21614.939s][info][gc] GC(1508) Pause Remark 2020M->1594M(4096M) 21.9ms
          [21615.039s][info][gc] GC(1508) Pause Cleanup 1594M->1594M(4096M) 0.7ms
          [21615.059s][info][gc] GC(1508) Concurrent Mark Cycle 2901.4ms
          [23262.900s][info][gc] GC(1514) Pause Young (Concurrent Start) (G1 Evacuation Pause) 2691M->1968M(4096M) 18.2ms
          [23262.940s][info][gc] GC(1515) Concurrent Mark Cycle
          [23266.208s][info][gc] GC(1515) Pause Remark 2290M->1874M(4096M) 25.3ms
          [23266.308s][info][gc] GC(1515) Pause Cleanup 1874M->1874M(4096M) 0.8ms
          [23266.328s][info][gc] GC(1515) Concurrent Mark Cycle 3388.2ms
          [24743.000s][info][gc] GC(1521) Pause Young (Concurrent Start) (G1 Evacuation Pause) 2946M->2216M(4096M) 22.1ms
          [24743.040s][info][gc] GC(1522) Concurrent Mark Cycle
          [24746.841s][info][gc] GC(1522) Pause Remark 2545M->2125M(4096M) 29.8ms
          [24746.941s][info][gc] GC(1522) Pause Cleanup 2125M->2125M(4096M) 0.9ms
          [24746.961s][info][gc] GC(1522) Concurrent Mark Cycle 3920.7ms
          [26043.500s][info][gc] GC(1528) Pause Young (Concurrent Start) (G1 Evacuation Pause) 3165M->2439M(4096M) 26.0ms
          [26043.540s][info][gc] GC(1529) Concurrent Mark Cycle
          [26047.932s][info][gc] GC(1529) Pause Remark 2760M->2346M(4096M) 34.1ms
          [26048.032s][info][gc] GC(1529) Pause Cleanup 2346M->2346M(4096M) 1.0ms
          [26048.052s][info][gc] GC(1529) Concurrent Mark Cycle 4511.9ms
        `,
      },
    ],
    options: [
      {
        id: 'rising-floor',
        text: 'The live heap that marking finds after Remark grows from 1288 MB to 2346 MB over the five cycles, although traffic is steady.',
        rationale:
          'Correct. That is about 0.17 MB per second or 610 MB per hour. The "after" figure of Pause Remark is 1288, 1594, 1874, 2125 and 2346 MB: increments of 306, 280, 251 and 221 MB over gaps of 1802, 1651, 1480 and 1301 seconds, a constant 0.17 MB per second. A floor that rises with constant load means that the amount of data that stays reachable is growing.',
      },
      {
        id: 'shrinking-interval',
        text: 'The interval between concurrent cycles shrinks from about 30 to about 22 minutes, which fits less free old-generation space.',
        rationale:
          'Correct. The cycles start 1801.7, 1650.8, 1480.1 and 1300.5 seconds apart. With a constant allocation rate and a higher floor, the occupancy threshold is reached sooner each time.',
      },
      {
        id: 'heap-dump',
        text: 'A heap dump, or two class histograms some time apart, is the next step: they show which objects make up the growing live set.',
        rationale:
          'Correct. The log says that retention grows, not what is retained. Histograms taken after a collection (or a dump analysed for dominators and paths to GC roots) identify the class and the owning structure.',
      },
      {
        id: 'bigger-heap',
        text: 'Raising `-Xmx` to 8 GB resolves the problem, because the collector will then have enough headroom for its marking cycles.',
        rationale:
          'The floor grows by about 0.17 MB per second (610 MB per hour) and would eventually fill 8 GB as well. A larger heap delays the failure and makes the eventual full collection longer.',
      },
      {
        id: 'raise-ihop',
        text: 'The cycles are too frequent because the marking threshold is too low. Raise `-XX:InitiatingHeapOccupancyPercent` so that fewer cycles run.',
        rationale:
          'The cycles are a consequence: occupancy reaches the threshold sooner because more data stays live. A higher threshold would hide the symptom and leave less room when the heap does fill up.',
      },
      {
        id: 'young-sizing',
        text: 'The young pauses growing from 10 ms to 26 ms show that the young generation is badly sized. Lower `-XX:MaxGCPauseMillis` to bring them back.',
        rationale:
          'Pauses of 10 to 26 ms are far below the 200 ms goal. They grow because there is more live data to scan, in line with the rising floor, so they are another symptom and not the cause.',
      },
    ],
    answer: ['rising-floor', 'shrinking-interval', 'heap-dump'],
    explanation:
      'A leak shows up in a GC log as a **rising floor**: the amount of memory that is still in use after the collector has done everything it can. Total occupancy is a poor measure, because it saws up and down with allocation. After-collection figures are better, and for G1 the most telling are the "after" figures of Pause Remark and Pause Cleanup, which follow a complete marking of the heap.\n\nIn this log those figures are 1288, 1594, 1874, 2125 and 2346 MB. The steps are 306, 280, 251 and 221 MB, over gaps of 1802, 1651, 1480 and 1301 seconds: a constant 0.17 MB per second, or roughly 610 MB per hour, while traffic is flat. The other numbers are consequences of that:\n\n- The cycles start sooner (1802, 1651, 1480 and 1301 seconds apart) because less free space remains below the occupancy threshold.\n- Marking takes longer (2.4 to 4.5 seconds) and Remark pauses grow (18 to 34 ms) because there is more live data to traverse.\n- Young pauses grow from 10 to 26 ms because there is more to scan and copy, but all remain far below the pause goal.\n\nTuning flags change when the collector acts, not what the application retains. The investigation has to move to the objects: histograms or a heap dump taken after a collection, then dominator and path-to-GC-root analysis, or JFR Old Object Sample events, which record allocation stack traces for objects that stay alive.',
    productionImplications:
      'Catch this class of fault early by graphing the post-collection floor (for example the live data size reported by JMX or by your metrics agent) and alerting on a positive trend over hours, not on heap usage as such. A leak that grows 600 MB an hour is invisible in latency for most of a day and then ends in a long full collection or `OutOfMemoryError`. Capturing evidence is cheap early (a class histogram costs a short pause) and expensive late (a dump of a nearly full 4 GB heap pauses the process for seconds and may not be taken at all in a container with a tight memory limit).',
    misconceptions: [
      {
        claim: 'If the GC log shows no Full GC or OutOfMemoryError, the heap is fine.',
        correction:
          'A leak is visible long before the first failure, in the rising floor after each marking cycle. This log has no full collection yet and the leak is already clear.',
      },
      {
        claim: 'Frequent concurrent cycles mean the initiating threshold needs tuning.',
        correction:
          'The threshold decides when a cycle starts. If cycles become more frequent while traffic is constant, look at why occupancy rises faster, here because more data stays live.',
      },
    ],
    modelAnswer:
      'I look at what is left after each marking cycle, not at the total. The Remark figures after are 1288, 1594, 1874, 2125 and 2346 MB, a steady 0.17 MB per second more, with steady traffic. The cycles also start sooner, from 30 minutes apart to 22, and marking takes longer, which are consequences of the same growth. Raising the heap or the threshold only delays it. I would capture a class histogram now and one in an hour, or a heap dump, find the class that grows and the structure that holds it, or enable JFR old-object sampling, and alert on the floor trend in future.',
    followUps: [
      {
        prompt: 'You take two class histograms an hour apart and see `byte[]` and `String` growing together. How do you find the owner?',
        difficulty: 'advanced',
        keyPoints: [
          'A histogram shows classes, not owners: take a heap dump and analyse dominators and the path to GC roots',
          'Typical owners are unbounded caches or maps keyed by something request-specific, listeners that are never removed, and `ThreadLocal` values on pooled threads',
          'JFR Old Object Sample events give allocation stack traces for objects that stay live, with less pause than a dump',
        ],
      },
      {
        prompt: 'The service cannot be dumped in production because the heap is too large for the pause. What else gives you evidence?',
        difficulty: 'expert',
        keyPoints: [
          'JFR with `jdk.OldObjectSample` and path-to-GC-roots enabled has low overhead',
          'Compare class histograms (`GC.class_histogram`) taken at intervals; they cost a short pause proportional to the live set',
          'Reproduce on a smaller heap in staging with the same traffic mix, or dump a replica taken out of rotation',
        ],
      },
    ],
    prerequisites: ['G1 concurrent cycle phases', 'Live set versus heap occupancy', 'Reading unified GC logs'],
    versions: [
      {
        tech: 'Java',
        range: '17 to 25',
        note: 'The `Pause Remark before->after` and `Pause Cleanup` lines have this format on JDK 17 and 21. JFR Old Object Sample events are available in OpenJDK since JDK 11.',
      },
    ],
    references: [
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First (G1) Garbage Collector',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html',
        kind: 'official',
      },
      { title: 'JEP 158: Unified JVM Logging', url: 'https://openjdk.org/jeps/158', kind: 'spec' },
    ],
    hints: ['Look only at the figure after the arrow in the Remark lines.', 'Compute the gaps between the cycle start times.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'f6a0c9f6b3b1b32c', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against the exhibit, with the arithmetic re-executed (increments of 306, 280, 251 and 221 MB; 0.17 MB/s; about 611 MB/h; interval 30.0 to 21.7 minutes).' },
  },
])
