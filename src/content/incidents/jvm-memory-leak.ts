import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-jvm-memory-leak',
  title: 'Quote service slows down over days until it runs out of heap',
  module: 'java-jvm',
  subtopic: 'gc-diagnostics',
  difficulty: 'advanced',
  tags: ['g1', 'memory-leak', 'heap-dump', 'gc-logs', 'unbounded-cache', 'out-of-memory'],

  alert:
    '**PagerDuty, Tuesday 20:52 UTC:** `rate-quote-service` p99 latency of `POST /quotes` is 4.8 s (normal: 120 ms) and has been rising for six hours. Time spent in GC pauses is above 40% on 5 of 6 pods. Pod `rate-quote-service-5f7c9d8b64-k8wqz` logged `java.lang.OutOfMemoryError: Java heap space` at 20:47 and was restarted.',

  context: {
    summary:
      '`rate-quote-service` computes shipping quotes for a parcel broker (fictional). It is a Spring Boot 3 application on Java 21 (G1), running 6 pods with 4 CPUs and an 8Gi memory limit each. JVM options: `-Xms6g -Xmx6g -Xlog:gc:file=/var/log/app/gc.log -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps -XX:+ExitOnOutOfMemoryError`. Each pod keeps the carrier tariff tables in memory (about 0.9 GiB) and calls `carrier-adapter` for live carrier rates. Shippers request quotes from their own systems around the clock: about 110 requests per second in total, close to constant through the week.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shipper systems', pos: [0, 140] },
        { id: 'gw', kind: 'api-gateway', label: 'API gateway', pos: [200, 140] },
        { id: 'quotes', kind: 'service', label: 'rate-quote-service (6 pods)', instances: 6, pos: [420, 140] },
        { id: 'adapter', kind: 'service', label: 'carrier-adapter', instances: 4, pos: [680, 60] },
        { id: 'carriers', kind: 'external', label: 'Carrier rating APIs', pos: [900, 60] },
        { id: 'pg', kind: 'sql-db', label: 'PostgreSQL (tariffs)', pos: [680, 220] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, tracing', pos: [420, 290] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
        { id: 'e2', from: 'gw', to: 'quotes', kind: 'sync' },
        { id: 'e3', from: 'quotes', to: 'adapter', kind: 'sync', label: 'live rates' },
        { id: 'e4', from: 'adapter', to: 'carriers', kind: 'sync' },
        { id: 'e5', from: 'quotes', to: 'pg', kind: 'sync', label: 'tariff tables, loaded at startup' },
        { id: 'e6', from: 'mon', to: 'quotes', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: 'Mon 2 Nov 10:20', text: 'rate-quote-service 2.31.0 deployed (rolling). Quote latency improves slightly. No alerts.' },
    { at: 'Thu 5 Nov 13:20', text: 'First `OutOfMemoryError: Java heap space`; within 15 minutes four pods have exited. All pods restarted at 13:40 and latency returns to normal.' },
    { at: 'Thu 5 Nov 16:00', text: 'Follow-up change: `-Xmx` raised from 4g to 6g, memory limit from 6Gi to 8Gi. Ticket closed as "heap too small for current traffic".' },
    { at: 'Tue 10 Nov 14:50', text: 'p99 latency of `POST /quotes` starts to climb on all pods.' },
    { at: 'Tue 10 Nov 20:47', text: 'Pod k8wqz exits with `OutOfMemoryError: Java heap space` and writes a heap dump.' },
    { at: 'Tue 10 Nov 20:52', text: 'Latency alert fires. On-call engineer paged.' },
  ],

  evidence: [
    {
      category: 'logs',
      caption: 'Last lines of the container log of pod k8wqz before it exited at 20:47.',
      exhibit: {
        id: 'app-log',
        kind: 'code',
        language: 'plaintext',
        title: 'rate-quote-service log (pod rate-quote-service-5f7c9d8b64-k8wqz)',
        code: code`
          20:46:41.907 WARN  [http-nio-8080-exec-33] c.p.rating.api.QuoteController : POST /quotes took 6312 ms
          20:46:47.511 WARN  [http-nio-8080-exec-118] c.p.rating.api.QuoteController : POST /quotes took 11870 ms
          20:46:53.412 WARN  [http-nio-8080-exec-71] c.p.rating.carrier.CarrierAdapterClient : carrier-adapter responded in 5544 ms
          20:46:53.414 WARN  [http-nio-8080-exec-12] c.p.rating.carrier.CarrierAdapterClient : carrier-adapter responded in 5391 ms
          java.lang.OutOfMemoryError: Java heap space
          Dumping heap to /dumps/java_pid1.hprof ...
          Heap dump file created [6431275194 bytes in 38.412 secs]
          Terminating due to java.lang.OutOfMemoryError: Java heap space
        `,
      },
    },
    {
      category: 'resources',
      caption: 'CPU and time spent in GC pauses, averaged over the 6 pods, Tuesday 08:00 to 20:48.',
      exhibit: {
        id: 'today-overview',
        kind: 'series',
        title: 'rate-quote-service pods today',
        xLabel: 'hours after Tuesday 08:00',
        unit: '%',
        series: [
          { name: 'CPU (% of limit)', points: [[0, 38], [2, 40], [4, 44], [6, 49], [8, 58], [10, 71], [11, 82], [12, 93], [12.8, 99]] },
          { name: 'Time in GC pauses (% of wall clock)', points: [[0, 3], [2, 4], [4, 6], [6, 9], [8, 14], [10, 24], [11, 33], [12, 44], [12.8, 71]] },
        ],
        markers: [{ x: 12.78, label: 'OOM on k8wqz' }],
      },
    },
    {
      category: 'resources',
      caption: 'Heap occupancy immediately before and after young collections, averaged over the pods, from 31 October to now.',
      exhibit: {
        id: 'heap-series',
        kind: 'series',
        title: 'JVM heap before and after GC, 11 days',
        xLabel: 'days after Saturday 31 October 00:00 UTC',
        unit: 'GiB',
        series: [
          {
            name: 'Heap used after GC',
            points: [
              [0, 0.9], [1, 0.9], [2, 0.9], [2.43, 0.9], [3, 1.45], [4, 2.41], [5, 3.37], [5.55, 3.9], [5.57, 0.9],
              [5.66, 0.99], [5.67, 0.9], [6, 1.22], [7, 2.18], [8, 3.14], [9, 4.1], [10, 5.06], [10.87, 5.89],
            ],
          },
          {
            name: 'Heap used before GC',
            points: [
              [0, 2.9], [1, 2.9], [2, 2.9], [2.43, 2.9], [3, 3.2], [4, 3.6], [5, 3.9], [5.55, 4.0], [5.57, 2.9],
              [5.66, 3.0], [5.67, 3.6], [6, 3.8], [7, 4.4], [8, 5.0], [9, 5.5], [10, 5.9], [10.87, 6.0],
            ],
          },
          { name: 'Maximum heap (-Xmx)', points: [[0, 4], [5.66, 4], [5.67, 6], [10.87, 6]] },
        ],
        markers: [
          { x: 2.43, label: '2.31.0 deployed' },
          { x: 5.56, label: 'OOM, restart' },
          { x: 5.67, label: '-Xmx 4g to 6g' },
          { x: 10.87, label: 'now' },
        ],
      },
    },
    {
      category: 'logs',
      caption: 'Three excerpts from the GC log of pod k8wqz (JVM started Thursday 16:00:00; the first column is seconds since JVM start).',
      exhibit: {
        id: 'gc-log',
        kind: 'code',
        language: 'plaintext',
        title: 'gc.log (-Xlog:gc), pod k8wqz',
        code: code`
          --- Thursday 22:00, 6 hours after start ---
          [21604.118s][info][gc] GC(412) Pause Young (Normal) (G1 Evacuation Pause) 3712M->1169M(6144M) 14.210ms
          [21689.402s][info][gc] GC(413) Pause Young (Normal) (G1 Evacuation Pause) 3718M->1171M(6144M) 13.874ms

          --- Sunday 06:00, 62 hours after start ---
          [223214.560s][info][gc] GC(3391) Pause Young (Concurrent Start) (G1 Evacuation Pause) 5098M->3466M(6144M) 31.905ms
          [223214.561s][info][gc] GC(3392) Concurrent Mark Cycle
          [223216.327s][info][gc] GC(3392) Pause Remark 3511M->3508M(6144M) 9.812ms
          [223217.004s][info][gc] GC(3392) Pause Cleanup 3519M->3519M(6144M) 0.412ms
          [223217.032s][info][gc] GC(3392) Concurrent Mark Cycle 2471.380ms
          [223268.911s][info][gc] GC(3393) Pause Young (Prepare Mixed) (G1 Evacuation Pause) 5021M->3471M(6144M) 33.118ms
          [223319.275s][info][gc] GC(3394) Pause Young (Mixed) (G1 Evacuation Pause) 4987M->3462M(6144M) 58.630ms

          --- Tuesday 20:45 to 20:47, 124.8 hours after start ---
          [449101.725s][info][gc] GC(88214) Pause Young (Normal) (G1 Evacuation Pause) (Evacuation Failure) 6121M->6098M(6144M) 388.412ms
          [449107.012s][info][gc] GC(88215) Pause Full (G1 Compaction Pause) 6098M->6039M(6144M) 5211.870ms
          [449108.840s][info][gc] GC(88216) Pause Young (Normal) (G1 Evacuation Pause) (Evacuation Failure) 6140M->6127M(6144M) 402.118ms
          [449114.262s][info][gc] GC(88217) Pause Full (G1 Compaction Pause) 6127M->6040M(6144M) 5340.115ms
          ...
          [449213.402s][info][gc] GC(88252) Pause Full (G1 Compaction Pause) 6141M->6043M(6144M) 5498.300ms
          [449218.611s][info][gc] GC(88253) Pause Full (G1 Compaction Pause) 6043M->6043M(6144M) 5120.906ms
        `,
      },
    },
    {
      category: 'resources',
      caption: 'Class histogram of live objects on pod 7hd2m at 20:35 (same start time as k8wqz, still running).',
      exhibit: {
        id: 'class-histogram',
        kind: 'code',
        language: 'plaintext',
        title: 'jcmd 1 GC.class_histogram (pod rate-quote-service-5f7c9d8b64-7hd2m)',
        code: code`
          $ kubectl exec rate-quote-service-5f7c9d8b64-7hd2m -- jcmd 1 GC.class_histogram | head -16
          1:
           num     #instances         #bytes  class name (module)
          -------------------------------------------------------
             1:      26331548     1756035872  [B (java.base@21.0.5)
             2:      41552490     1662099600  java.math.BigDecimal (java.base@21.0.5)
             3:      20766040      830641600  com.example.rating.quote.CarrierOption
             4:      26299360      631184640  java.lang.String (java.base@21.0.5)
             5:       4208516      235676896  com.example.rating.tariff.TariffRule
             6:       4454982      196240320  [Ljava.lang.Object; (java.base@21.0.5)
             7:       4403431      140909792  java.util.concurrent.ConcurrentHashMap$Node (java.base@21.0.5)
             8:       4153208      132902656  com.example.rating.quote.RateQuote
             9:       4333610      104006640  java.util.ArrayList (java.base@21.0.5)
            10:       4163693       99928632  java.time.Instant (java.base@21.0.5)
            11:       3104220       99335040  java.util.HashMap$Node (java.base@21.0.5)
            12:          1204       37912288  [Ljava.util.concurrent.ConcurrentHashMap$Node; (java.base@21.0.5)
          ...
          Total     149662007     6316902144
        `,
      },
    },
    {
      category: 'resources',
      caption: 'Dominator tree of the heap dump that pod k8wqz wrote at 20:47, opened in a heap analyser (unreachable objects discarded).',
      exhibit: {
        id: 'heap-dominators',
        kind: 'table',
        title: 'java_pid1.hprof: biggest objects by retained size',
        columns: ['Object', 'Shallow heap (bytes)', 'Retained heap (bytes)', 'Share', 'Referenced from'],
        rows: [
          ['java.util.concurrent.ConcurrentHashMap @ 0x680a31c58 (4,159,777 entries, table of 8,388,608 slots)', 64, '5,358,069,072', '84.72%', 'static field QUOTE_CACHE of class com.example.rating.quote.QuoteCalculator'],
          ['com.example.rating.tariff.TariffRegistry @ 0x6801f4410', 32, '702,012,468', '11.10%', 'Spring singleton bean tariffRegistry'],
          ['200 x org.apache.tomcat.util.threads.TaskThread (http-nio-8080-exec-*)', '27,200', '38,579,063', '0.61%', 'Thread roots'],
          ['Everything else', '', '225,776,047', '3.57%', ''],
          ['Total', '', '6,324,436,650', '100%', ''],
        ],
        caption: 'Average retained size per map entry: 1,288 bytes (a String key of about 90 characters and a RateQuote with 5 CarrierOption objects).',
      },
    },
    {
      category: 'code',
      caption: 'The class changed in 2.31.0.',
      exhibit: {
        id: 'quote-code',
        kind: 'code',
        language: 'java',
        title: 'QuoteCalculator.java (2.31.0)',
        code: code`
          @Component
          public class QuoteCalculator {

              // 2.31.0: carrier rating is slow, so reuse quotes we have already computed
              private static final Map<String, RateQuote> QUOTE_CACHE = new ConcurrentHashMap<>();

              private final RateEngine rateEngine;

              public RateQuote quote(QuoteRequest request) {
                  // e.g. DE-80331|NL-1012AB|12480|400x300x220|EXPRESS|2026-11-12|EUR:1249.00|cust-0088213|SAT,INS,SIG
                  String key = String.join("|",
                          request.origin(), request.destination(),
                          String.valueOf(request.weightGrams()), request.dimensionsMm(),
                          request.serviceLevel(), request.shipDate().toString(),
                          request.declaredValue(), request.customerId(), request.options());

                  return QUOTE_CACHE.computeIfAbsent(key, k -> rateEngine.calculate(request));
              }
          }
        `,
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments and configuration changes since 29 October.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Deployment history',
        entries: [
          { at: 'Thu 29 Oct 14:05', service: 'rate-quote-service', version: '2.30.2', summary: 'Fix rounding of fuel surcharge' },
          { at: 'Mon 2 Nov 10:20', service: 'rate-quote-service', version: '2.31.0', summary: 'Keep computed quotes in memory and reuse them for identical requests, to save calls to carrier-adapter' },
          { at: 'Thu 5 Nov 16:00', service: 'rate-quote-service', version: '2.31.0 (config)', summary: '-Xmx raised from 4g to 6g and memory limit from 6Gi to 8Gi after OutOfMemoryError at 13:20; all pods restarted' },
          { at: 'Fri 6 Nov 09:15', service: 'api-gateway', version: '3.4.1', summary: 'TLS certificate rotation' },
          { at: 'Mon 9 Nov 11:30', service: 'carrier-adapter', version: '1.12.0', summary: 'New carrier integration (NordFracht); rate responses contain one more carrier' },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'Daily traffic of rate-quote-service over the last three weeks, from gateway metrics.',
      exhibit: {
        id: 'traffic-history',
        kind: 'table',
        title: 'POST /quotes: traffic and latency by day',
        columns: ['Day', 'Requests (millions)', 'Peak requests/s', 'Median request body', 'p99 at 12:00'],
        rows: [
          ['Mon 26 Oct', 9.4, 212, '1.1 kB', '118 ms'],
          ['Thu 29 Oct', 9.6, 218, '1.1 kB', '121 ms'],
          ['Mon 2 Nov', 9.5, 215, '1.1 kB', '96 ms'],
          ['Wed 4 Nov', 9.7, 221, '1.1 kB', '104 ms'],
          ['Thu 5 Nov', 9.6, 216, '1.1 kB', '2.3 s'],
          ['Fri 6 Nov', 9.5, 214, '1.1 kB', '93 ms'],
          ['Sun 8 Nov', 9.1, 198, '1.1 kB', '95 ms'],
          ['Mon 9 Nov', 9.6, 219, '1.1 kB', '99 ms'],
          ['Tue 10 Nov', '8.3 (until 20:50)', 217, '1.1 kB', '131 ms'],
        ],
      },
    },
    {
      category: 'traces',
      caption: 'Trace of one slow `POST /quotes` request on pod k8wqz at 20:44.',
      exhibit: {
        id: 'trace-quote',
        kind: 'trace',
        title: 'Trace 91c4…e07, POST /quotes, 5.6 s',
        spans: [
          { id: 'root', service: 'rate-quote-service', op: 'POST /quotes', startMs: 0, durMs: 5648 },
          { id: 'calc', parent: 'root', service: 'rate-quote-service', op: 'QuoteCalculator.quote', startMs: 3, durMs: 5631 },
          { id: 'tariff', parent: 'calc', service: 'rate-quote-service', op: 'TariffRegistry.match', startMs: 4, durMs: 6 },
          { id: 'client', parent: 'calc', service: 'rate-quote-service', op: 'POST carrier-adapter /rates (client span)', startMs: 12, durMs: 5402 },
          { id: 'server', parent: 'client', service: 'carrier-adapter', op: 'POST /rates (server span)', startMs: 14, durMs: 43 },
          { id: 'combine', parent: 'calc', service: 'rate-quote-service', op: 'RateEngine.combine', startMs: 5416, durMs: 204 },
          { id: 'encode', parent: 'root', service: 'rate-quote-service', op: 'write response', startMs: 5636, durMs: 9 },
        ],
      },
    },
  ],

  initialEvidence: ['app-log', 'today-overview'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'heap-trend',
      label: 'Plot heap used after GC for the last 11 days, across restarts and the heap change',
      costMinutes: 3,
      reveals: ['heap-series'],
      value: 'key',
      rationale: 'The post-GC floor is the live set, and its trend is the diagnosis. It was flat at 0.9 GiB until 2 November, then climbs at the same 0.04 GiB per hour in both runs regardless of `-Xmx`, and drops only on restart. A workload that merely needs more heap settles on a plateau; a leak never does.',
    },
    {
      id: 'histogram',
      label: 'Take a class histogram of live objects on a pod that is still running',
      costMinutes: 4,
      reveals: ['class-histogram'],
      value: 'key',
      rationale: 'The cheapest look inside the heap. About 4.15 million `RateQuote` objects, five `CarrierOption` each, and as many `ConcurrentHashMap$Node` objects tell you what is accumulating and in what kind of container. Note that the command runs a full GC first, which costs a pause of several seconds on a pod in this state.',
    },
    {
      id: 'heap-dump',
      label: 'Open the heap dump written at the OutOfMemoryError in a heap analyser',
      costMinutes: 8,
      reveals: ['heap-dominators'],
      value: 'key',
      rationale: 'The dominator tree names the owner: one `ConcurrentHashMap` retains 84.7% of the heap and is referenced from the static field `QuoteCalculator.QUOTE_CACHE`. A histogram shows what is piling up; only the reference chain shows who is holding it.',
    },
    {
      id: 'gc-log',
      label: 'Read the GC log of one pod: early in the run, midway, and now',
      costMinutes: 5,
      reveals: ['gc-log'],
      value: 'supporting',
      rationale: 'Shows the progression from healthy young collections, through concurrent cycles and mixed collections that reclaim almost nothing, to evacuation failures and back-to-back Full GCs that take 5 seconds and free 60 to 100 MB. It explains the latency and confirms that the old generation is full of reachable objects.',
    },
    {
      id: 'deploys',
      label: 'Review deployments and configuration changes of the last two weeks',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale: 'Cheap, and the dates line up with the heap graph: growth starts with 2.31.0, and the heap increase on 5 November marks the start of the second, longer run.',
    },
    {
      id: 'read-code',
      label: 'Read the code changed in 2.31.0',
      costMinutes: 5,
      reveals: ['quote-code'],
      value: 'supporting',
      rationale: 'Shows the mechanism in full: a static `ConcurrentHashMap` with no size limit and no expiry, keyed by a string that includes weight in grams, ship date, declared value and customer id.',
    },
    {
      id: 'trace',
      label: 'Open a distributed trace of a slow POST /quotes request',
      costMinutes: 4,
      reveals: ['trace-quote'],
      value: 'supporting',
      rationale: 'The client span of the carrier call lasts 5.4 s while the server span inside it lasts 43 ms. Time that disappears between the two sides of a call, on a healthy network, is the calling process being stopped. Useful to clear `carrier-adapter`, which the application log appears to accuse.',
    },
    {
      id: 'traffic',
      label: 'Compare request volume and payload sizes with previous weeks',
      costMinutes: 4,
      reveals: ['traffic-history'],
      value: 'low',
      rationale: 'Traffic is flat at about 9.5 million requests per day with unchanged payloads, so growth is ruled out. The heap graph already implies it: load with a daily cycle does not produce a floor that rises at night.',
    },
    {
      id: 'raise-heap',
      label: 'Raise -Xmx to 7g on all pods, restart and observe',
      costMinutes: 10,
      reveals: [],
      value: 'misleading',
      rationale: 'This experiment was already run on 5 November: going from 4g to 6g moved the failure from 75 hours to 125 hours after start. The restart makes everything look fixed for days, which is exactly how the first ticket got closed with the wrong conclusion.',
    },
    {
      id: 'switch-gc',
      label: 'Switch one pod to ZGC to see whether the pauses disappear',
      costMinutes: 8,
      reveals: [],
      value: 'misleading',
      rationale: 'The pod restarts with an empty map and looks perfect for days, whichever collector it runs. No collector can free objects that are reachable from a static field. On a full heap ZGC replaces long pauses with allocation stalls and the same OutOfMemoryError.',
    },
  ],

  hypotheses: [
    {
      id: 'unbounded-cache',
      statement:
        'Release 2.31.0 added a static map that caches quotes under a key built from the whole request and never removes anything; about half of all requests add an entry, so the live set grows until the heap is full.',
      verdict: 'root',
      why: 'The post-GC floor was flat at 0.9 GiB before 2.31.0 and has grown by 0.04 GiB per hour since, in both runs. The heap dump shows one `ConcurrentHashMap` with 4,159,777 entries retaining 84.7% of the heap, held by `QuoteCalculator.QUOTE_CACHE`. The key contains weight in grams, ship date, declared value and customer id, so most requests never repeat.',
    },
    {
      id: 'gc-thrashing',
      statement: 'Back-to-back Full GC pauses are stopping the request threads.',
      verdict: 'contributing',
      why: 'True, and it is the direct reason for the latency: 5-second pauses that free about 1% of the heap, repeated until an allocation cannot be satisfied. It is the consequence of a heap full of reachable objects, not the cause. Tuning or replacing the collector does not change what is reachable.',
    },
    {
      id: 'heap-too-small',
      statement: 'The heap is undersized for this workload; 6g is still not enough.',
      verdict: 'wrong',
      why: 'An undersized heap shows a live set that levels off somewhere near the maximum. Here the floor never levels off: it rises linearly, at the same slope with 4g and with 6g, and the same service ran for months with a live set of 0.9 GiB. The larger heap only moved the failure from 75 to 125 hours.',
    },
    {
      id: 'traffic-growth',
      statement: 'Traffic or payload sizes have grown, so the service allocates more than G1 can collect.',
      verdict: 'wrong',
      why: 'Requests per day are between 9.1 and 9.7 million for three weeks and the median body is unchanged at 1.1 kB. A higher allocation rate would raise the heap before GC and the GC frequency, not the heap after GC. Early in each run, young collections still reclaim 2.5 GB in 14 ms.',
    },
    {
      id: 'collector-tuning',
      statement: 'G1 is mis-tuned or the heap is fragmented; a different collector or pause target would solve it.',
      verdict: 'wrong',
      why: 'A Full GC compacts the entire heap, which removes fragmentation, and still ends at 6039M to 6043M of 6144M. The last one reclaimed nothing at all. The memory is not fragmented or uncollected; it is in use by objects the application still references.',
    },
    {
      id: 'carrier-adapter',
      statement: 'carrier-adapter 1.12.0 (deployed Monday 9 November) is slow and returns larger responses that fill the heap.',
      verdict: 'wrong',
      why: 'The floor has been rising since 2 November with the same slope before and after 9 November, and the first OutOfMemoryError was on 5 November. In the trace the server span of the adapter takes 43 ms; the 5.4 s is measured by the paused caller. The "carrier-adapter responded in 5544 ms" log lines are stop-the-world pauses observed from inside the JVM.',
    },
  ],

  mitigations: [
    {
      id: 'rollback',
      text: 'Roll back rate-quote-service to 2.30.2',
      effect: 'resolves',
      why: 'Removes the map. Pods start with a 0.9 GiB live set and stay there, as they did for months. The price is the latency that the cache had saved: p99 goes back from about 95 ms to about 120 ms, and `carrier-adapter` receives the full call volume again.',
    },
    {
      id: 'staggered-restart',
      text: 'Restart the pods now, one at a time, and schedule staggered restarts until a fix is released',
      effect: 'reduces',
      why: 'Each restart empties the map and buys about 125 hours with a 6g heap. Staggering matters: all six pods were started together, so they all reach the limit together. It is a holding action that depends on somebody remembering the schedule.',
    },
    {
      id: 'more-heap',
      text: 'Raise -Xmx to 7g within the 8Gi limit and restart',
      effect: 'neutral',
      why: 'The restart is what helps. The extra GiB adds about 25 hours at 0.04 GiB per hour, leaves only 1 GiB for everything outside the heap, and makes the eventual Full GCs longer. This is the 5 November decision repeated.',
    },
    {
      id: 'zgc',
      text: 'Switch the collector to ZGC or lower the G1 pause target',
      effect: 'neutral',
      why: 'Collectors differ in how they find and move garbage, not in what counts as garbage. Four million entries referenced from a static field are live under every collector.',
    },
    {
      id: 'force-gc',
      text: 'Run `jcmd 1 GC.run` on every pod to free memory',
      effect: 'harmful',
      why: 'The JVM is already running Full GCs back to back and they free about 60 MB of 6 GB. Forcing more adds a 5-second stop-the-world pause on each pod, at the same time if scripted, and reclaims nothing that matters.',
    },
    {
      id: 'remove-exit-flag',
      text: 'Remove -XX:+ExitOnOutOfMemoryError so that pods stop restarting',
      effect: 'harmful',
      why: 'The exit is the only automatic recovery there is. Without it a JVM that has thrown OutOfMemoryError stays in the load balancer with a full heap, spending nearly all its time in Full GC, with whichever threads happened to receive the error dead or in an undefined state.',
    },
  ],

  fixes: [
    {
      id: 'bounded-cache',
      text: 'Replace the static map with a bounded cache (maximum size and expiry, for example Caffeine), keyed only by the fields that determine the price, and publish its size and hit rate',
      quality: 'root',
      why: 'A cache without an eviction policy is a memory leak with a hit rate. A size bound makes the memory cost a design decision, expiry keeps quotes from outliving tariff changes, and a coarser key (weight bands instead of grams, no customer id unless prices are customer-specific) is what makes entries reusable at all. The metrics show whether the cache earns its memory.',
    },
    {
      id: 'live-set-alert',
      text: 'Alert on the trend of heap used after GC and on time spent in GC, not only on heap usage',
      quality: 'defense',
      why: 'Heap usage in a healthy JVM is a sawtooth that regularly approaches the maximum, so it is useless as an alert. The post-GC live set (Micrometer `jvm.gc.live.data.size` against `jvm.gc.max.data.size`) rising for 24 hours would have paged on 3 November, two days before the first outage.',
    },
    {
      id: 'soak-test',
      text: 'Add a soak test with production-like key cardinality and compare the post-GC heap slope between releases',
      quality: 'defense',
      why: 'A functional test with ten distinct requests cannot see this defect. A few hours of replayed traffic with realistic variety makes a rising floor visible before release.',
    },
    {
      id: 'stagger-and-dump',
      text: 'Keep heap dumps on OutOfMemoryError retrievable and avoid starting all pods at the same moment',
      quality: 'defense',
      why: 'The dump from 5 November would have answered the question in ten minutes had anyone opened it. Pods of the same age with the same load fail together; spreading restarts turns a full outage into a degraded one.',
    },
    {
      id: 'bigger-heap-nightly-restart',
      text: 'Give the pods 12g of heap and restart them every night',
      quality: 'cosmetic',
      why: 'It keeps the service up while the map keeps growing, at twice the memory cost, and the day traffic or key variety increases the arithmetic stops working. The defect is still there and now has operational ritual built around it.',
    },
    {
      id: 'soft-references',
      text: 'Keep the map but wrap the values in SoftReference so that the GC can clear them under pressure',
      quality: 'harmful',
      why: 'HotSpot clears soft references only when it is close to running out of memory, so the heap fills to the top anyway and the service lives permanently in the long-GC regime that caused the latency. The keys and map nodes are still strongly referenced and keep accumulating, so the OutOfMemoryError still arrives, only later.',
    },
  ],

  notesRubric: [
    { id: 'floor-trend', text: 'Uses the trend of heap after GC (the live set) to distinguish a leak from an undersized heap: linear growth, independent of -Xmx, reset only by restart', weight: 3, level: 'must' },
    { id: 'owner', text: 'Identifies the retaining object and its owner from the histogram and dominator tree: the static QUOTE_CACHE map in QuoteCalculator', weight: 3, level: 'must' },
    { id: 'why-unbounded', text: 'Explains why the map grows without limit: no eviction and a key with very high cardinality', weight: 2, level: 'senior' },
    { id: 'gc-symptom', text: 'Explains the latency as a consequence: Full GCs that reclaim almost nothing, and why no collector change can help', weight: 2, level: 'senior' },
    { id: 'previous-fix', text: 'Recognises that the heap increase on 5 November delayed the failure and hid the diagnosis, with the numbers (75 hours versus 125 hours)', weight: 2, level: 'senior' },
    { id: 'misleading-signals', text: 'Explains the misleading signals: slow carrier-adapter log lines and client spans caused by pauses in the caller', weight: 1, level: 'staff' },
  ],

  debrief: {
    narrative:
      'Release 2.31.0 added a small optimisation to `QuoteCalculator`: a static `ConcurrentHashMap` that remembers computed quotes. It has no size limit and no expiry, and its key is built from nearly every field of the request, including weight in grams, ship date, declared value and customer id. About half of all requests produce a key that has never been seen, so each pod adds roughly nine entries per second, about 1.3 kB each: 0.04 GiB per hour, day and night.\n\nG1 coped for a long time, which is what made this hard to see. Young collections stayed fast while the old generation filled. With the original 4g heap the live set reached the maximum after 75 hours, on Thursday 5 November. The restart emptied the map and latency recovered, and the follow-up raised the heap to 6g on the theory that it was too small. That bought exactly what the slope predicts, (6 - 0.9) / 0.04 = about 125 hours, and the service failed again on Tuesday evening.\n\nThe last hours follow a standard course. Mixed collections find nothing to reclaim in the old regions. Young collections have nowhere to copy survivors (evacuation failure) and fall back to Full GC. Each Full GC takes more than 5 seconds and frees about 1% of the heap, so the next one starts almost immediately; threads make progress only in the gaps, which is why calls to a healthy `carrier-adapter` appear to take 5 seconds. When a Full GC frees nothing at all, the JVM throws `OutOfMemoryError: Java heap space`.\n\nThe signature of a leak is not a full heap. It is a post-GC floor that keeps rising under constant load and comes back down only on restart.',
    idealPath: ['deploys', 'heap-trend', 'histogram', 'heap-dump', 'read-code'],
    prevention:
      '- Every in-memory cache needs a bound, an expiry and metrics. Review any `static` collection that is written on the request path.\n- Design cache keys deliberately: estimate cardinality and expected hit rate before shipping, and measure both afterwards.\n- Monitor and alert on the live set after GC and on GC overhead; treat a rising floor under flat traffic as a defect even while latency is fine.\n- Keep `-XX:+HeapDumpOnOutOfMemoryError` with a path that survives the pod, and make opening the dump the first step of the runbook, before any heap change.\n- When a restart or a bigger heap "fixes" an OutOfMemoryError, write down the time to failure. If the next failure arrives proportionally later, it is a leak.',
    interviewAngle:
      'Interviewers use this incident to see whether you can tell a leak from an undersized heap and whether you investigate before turning knobs. Strong answers name the discriminating measurement (heap after GC over days, across restarts and heap sizes), describe the tools in order of cost (GC log, class histogram, heap dump with dominator tree), and explain why a larger heap and a different collector both fail. Senior candidates also notice the process failure: the first incident was closed with a plausible story and no evidence, and the heap dump that contained the answer was never opened.',
  },

  references: [
    { title: 'Java SE 21 Troubleshooting Guide: Troubleshoot Memory Leaks', url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/troubleshooting-memory-leaks.html', kind: 'official' },
    { title: 'Java SE 21 HotSpot Virtual Machine Garbage Collection Tuning Guide: Garbage-First (G1) Garbage Collector', url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html', kind: 'official' },
    { title: 'The jcmd Command (GC.class_histogram, GC.heap_dump)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html', kind: 'official' },
    { title: 'Caffeine wiki: Eviction', url: 'https://github.com/ben-manes/caffeine/wiki/Eviction', kind: 'official' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
