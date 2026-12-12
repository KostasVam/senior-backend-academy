import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-thread-pool-starvation',
  rev: 1,
  title: 'Freight quotes stop for good after an eight-second burst',
  module: 'concurrency',
  subtopic: 'executors-async',
  difficulty: 'advanced',
  tags: ['thread-pool', 'thread-starvation', 'completablefuture', 'executor', 'thread-dump', 'timeouts'],

  alert:
    '**PagerDuty, 09:03 UTC:** `quote-service` returns HTTP 504 for 100% of `POST /quotes` on all six pods and has done so for 3 minutes. An earlier alert fired at 09:00:10: `TariffLookupSlow`, "pricing.tariff.lookup p99 above 100 ms; check tariff-db". Shippers cannot get freight quotes.',

  context: {
    summary:
      "The company in this exercise is a fictional freight platform. `quote-service` prices a shipment: a quote request has about four lines (lane segments), and each line needs one tariff lookup in `tariff-db`, a PostgreSQL database that `booking-service` also uses. `quote-service` is Spring Boot 3 on Java 21 with platform threads (virtual threads are not enabled). It runs 6 pods with a CPU limit of 2 cores each and a HikariCP pool of 10 connections per pod. The controller runs each quote on an application executor and answers 504 if the quote is not ready within 2 seconds. Normal load is about 4 quotes per second per pod. A large shipper's batch integration also calls `POST /quotes` through the gateway.",
    graph: {
      nodes: [
        { id: 'shippers', kind: 'client', label: 'Shipper web app', pos: [0, 80] },
        { id: 'batch', kind: 'external', label: 'Shipper batch integration', pos: [0, 220] },
        { id: 'gw', kind: 'api-gateway', label: 'API gateway', pos: [220, 140] },
        { id: 'quote', kind: 'service', label: 'quote-service (6 pods)', instances: 6, pos: [460, 140] },
        { id: 'booking', kind: 'service', label: 'booking-service (4 pods)', instances: 4, pos: [460, 290] },
        { id: 'pg', kind: 'sql-db', label: 'tariff-db (PostgreSQL)', pos: [720, 200] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, Grafana', pos: [720, 40] },
      ],
      edges: [
        { id: 'e1', from: 'shippers', to: 'gw', kind: 'sync' },
        { id: 'e2', from: 'batch', to: 'gw', kind: 'sync' },
        { id: 'e3', from: 'gw', to: 'quote', kind: 'sync', label: 'POST /quotes' },
        { id: 'e4', from: 'quote', to: 'pg', kind: 'sync', label: 'JDBC / HikariCP' },
        { id: 'e5', from: 'booking', to: 'pg', kind: 'sync' },
        { id: 'e6', from: 'mon', to: 'quote', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '3 days ago', text: 'quote-service 2.14.0 deployed. No alerts since.' },
    {
      at: '09:00:10',
      text: 'Alert TariffLookupSlow: pricing.tariff.lookup p99 above 100 ms. The runbook entry says "check tariff-db".',
    },
    { at: '09:03', text: 'Alert QuoteService5xx: 504 on 100% of POST /quotes, all six pods.' },
    { at: '09:07', text: 'Kubernetes reports all six quote-service pods Running and ready, with no restarts.' },
    {
      at: '09:12',
      text: 'You are asked to diagnose. Quotes have been failing for 12 minutes; booking-service is unaffected.',
    },
  ],

  evidence: [
    {
      category: 'resources',
      caption:
        'Service overview at 09:12, with normal values for comparison. Exhibit data: derived from the observed local reproduction (CPU, executor and pool readings of one pod, applied to all six pods); the booking-service row is synthetic but consistent. See the consistency script of this incident.',
      exhibit: {
        id: 'service-overview',
        kind: 'table',
        title: 'Service status at 09:12',
        columns: ['Service', 'Pods ready', 'Errors seen by callers', 'p99 latency', 'CPU (% of limit)', 'Normal p99'],
        rows: [
          ['quote-service', '6 of 6', '100% (HTTP 504)', '2.0 s (quote timeout)', '1%', '20 ms'],
          ['booking-service', '4 of 4', '0.1%', '48 ms', '22%', '45 ms'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'Grafana panel behind the TariffLookupSlow alert: the `pricing.tariff.lookup` timer and HikariCP connection time of pod quote-service-2, one sample per second from 09:00:01. No samples exist after 09:00:10. Exhibit data: observed in the local reproduction of this incident (JDK 21.0.5, HikariCP 7.1.0).',
      exhibit: {
        id: 'lookup-latency',
        kind: 'series',
        title: 'Tariff lookup latency, pod quote-service-2',
        xLabel: 'seconds after 09:00:00',
        unit: 'ms',
        measure: 'percentile',
        description:
          '`pricing.tariff.lookup` is a Micrometer timer in quote-service. Connection time is measured from the request for a HikariCP connection until it is returned, and includes the query. Percentiles are computed per one-second window.',
        series: [
          {
            name: 'pricing.tariff.lookup p99',
            points: [
              [1, 17.3],
              [2, 18.9],
              [3, 17.3],
              [4, 17.7],
              [5, 16.1],
              [6, 24.9],
              [7, 16.6],
              [8, 23.9],
              [9, 94.4],
              [10, 160.7],
            ],
          },
          {
            name: 'pricing.tariff.lookup p50',
            points: [
              [1, 16.1],
              [2, 16.3],
              [3, 16.0],
              [4, 16.2],
              [5, 15.9],
              [6, 16.9],
              [7, 15.5],
              [8, 16.1],
              [9, 31.7],
              [10, 110.8],
            ],
          },
          {
            name: 'connection time p99',
            points: [
              [1, 16.8],
              [2, 17.6],
              [3, 17.1],
              [4, 17.4],
              [5, 15.9],
              [6, 16.9],
              [7, 16.3],
              [8, 22.4],
              [9, 17.4],
              [10, 17.0],
            ],
          },
          {
            name: 'connection time p50',
            points: [
              [1, 16.0],
              [2, 16.1],
              [3, 15.9],
              [4, 15.8],
              [5, 15.7],
              [6, 16.4],
              [7, 15.4],
              [8, 15.9],
              [9, 16.0],
              [10, 15.8],
            ],
          },
        ],
        thresholds: [{ y: 100, label: 'TariffLookupSlow threshold' }],
      },
    },
    {
      category: 'resources',
      caption:
        'Quote requests arriving at pod quote-service-2 and their outcomes, per second, 09:00:01 to 09:00:30. A request is answered (200) or times out after 2 s (504). Exhibit data: observed in the local reproduction of this incident (JDK 21.0.5).',
      exhibit: {
        id: 'traffic',
        kind: 'series',
        title: 'POST /quotes on pod quote-service-2',
        xLabel: 'seconds after 09:00:00',
        unit: 'requests/s',
        measure: 'rate',
        description:
          'Requests that reached the pod in each one-second window, and responses sent in that window by outcome. A 504 is sent 2 s after its request arrived.',
        series: [
          {
            name: 'requests arriving',
            points: [
              [1, 4],
              [2, 5],
              [3, 1],
              [4, 7],
              [5, 3],
              [6, 6],
              [7, 2],
              [8, 4],
              [9, 29],
              [10, 78],
              [11, 77],
              [12, 76],
              [13, 86],
              [14, 76],
              [15, 78],
              [16, 78],
              [17, 2],
              [18, 8],
              [19, 3],
              [20, 3],
              [21, 6],
              [22, 4],
              [23, 6],
              [24, 1],
              [25, 7],
              [26, 3],
              [27, 3],
              [28, 1],
              [29, 7],
              [30, 6],
            ],
          },
          {
            name: 'answered (200)',
            points: [
              [1, 4],
              [2, 4],
              [3, 2],
              [4, 7],
              [5, 3],
              [6, 6],
              [7, 2],
              [8, 4],
              [9, 20],
              [10, 9],
              [11, 0],
              [12, 0],
              [13, 0],
              [14, 0],
              [15, 0],
              [16, 0],
              [17, 0],
              [18, 0],
              [19, 0],
              [20, 0],
              [21, 0],
              [22, 0],
              [23, 0],
              [24, 0],
              [25, 0],
              [26, 0],
              [27, 0],
              [28, 0],
              [29, 0],
              [30, 0],
            ],
          },
          {
            name: 'timed out (504)',
            points: [
              [1, 0],
              [2, 0],
              [3, 0],
              [4, 0],
              [5, 0],
              [6, 0],
              [7, 0],
              [8, 0],
              [9, 0],
              [10, 0],
              [11, 0],
              [12, 78],
              [13, 77],
              [14, 76],
              [15, 86],
              [16, 76],
              [17, 78],
              [18, 78],
              [19, 2],
              [20, 8],
              [21, 3],
              [22, 3],
              [23, 6],
              [24, 4],
              [25, 6],
              [26, 1],
              [27, 7],
              [28, 3],
              [29, 3],
              [30, 1],
            ],
          },
        ],
        markers: [
          { x: 8, label: 'batch requests begin', kind: 'event' },
          { x: 16, label: 'batch requests end', kind: 'event' },
        ],
      },
    },
    {
      category: 'jvm',
      caption:
        'Micrometer metrics of `quoteExecutor` on pod quote-service-2, read once per second, with the quotes answered and timed out in the same second. The 09:12:00 row is projected from the last observed second at 4 arrivals per second. Exhibit data: observed in the local reproduction of this incident (JDK 21.0.5), except the 09:12:00 row, which is derived.',
      exhibit: {
        id: 'executor-metrics',
        kind: 'table',
        title: 'quoteExecutor, pod quote-service-2',
        columns: [
          'Time',
          'executor.active / executor.pool.max',
          'executor.queued',
          'executor.completed (cumulative)',
          'Answered (200) in that second',
          'Timed out (504) in that second',
        ],
        rows: [
          ['09:00:08', '0 / 8', 0, 160, 4, 0],
          ['09:00:09', '8 / 8', 16, 261, 20, 0],
          ['09:00:10', '8 / 8', 102, 305, 9, 0],
          ['09:00:11', '8 / 8', 179, 305, 0, 0],
          ['09:00:12', '8 / 8', 255, 305, 0, 78],
          ['09:00:16', '8 / 8', 573, 305, 0, 76],
          ['09:00:17', '8 / 8', 575, 305, 0, 78],
          ['09:00:20', '8 / 8', 589, 305, 0, 8],
          ['09:00:30', '8 / 8', 633, 305, 0, 1],
          ['09:12:00 (projected)', '8 / 8', '3,393', 305, 0, 'about 4'],
        ],
        caption:
          '`executor.completed` counts finished tasks of both kinds the pool runs: quote tasks and tariff lookup tasks.',
      },
    },
    {
      category: 'jvm',
      caption:
        'First of three thread dumps of the same process, 6 s apart. Exhibit data: observed. The dump is from the local reproduction of this incident (JDK 21.0.5), where the quote code lives in `QuoteStarvation.java`; in quote-service the same frames appear under `QuoteService`. Trimmed to the pool threads; the block of quote-worker-1 is shown unchanged except that its tab indentation is shown as four spaces.',
      exhibit: {
        id: 'thread-dump',
        kind: 'code',
        language: 'plaintext',
        title: 'jstack -l, dump 1 of 3 (local reproduction, observed)',
        command: 'jstack -l <pid>',
        code: code`
          Full thread dump OpenJDK 64-Bit Server VM (21.0.5+11-LTS mixed mode, sharing):

          "quote-worker-1" #26 [18768] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=12.99s tid=0x0000018c7ed0a330 nid=18768 waiting on condition  [0x0000004d594fe000]
             java.lang.Thread.State: WAITING (parking)
              at jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)
              - parking to wait for  <0x000000061fcbdd70> (a java.util.concurrent.CompletableFuture$Signaller)
              at java.util.concurrent.locks.LockSupport.park(java.base@21.0.5/LockSupport.java:221)
              at java.util.concurrent.CompletableFuture$Signaller.block(java.base@21.0.5/CompletableFuture.java:1864)
              at java.util.concurrent.ForkJoinPool.unmanagedBlock(java.base@21.0.5/ForkJoinPool.java:3780)
              at java.util.concurrent.ForkJoinPool.managedBlock(java.base@21.0.5/ForkJoinPool.java:3725)
              at java.util.concurrent.CompletableFuture.waitingGet(java.base@21.0.5/CompletableFuture.java:1898)
              at java.util.concurrent.CompletableFuture.join(java.base@21.0.5/CompletableFuture.java:2117)
              at QuoteStarvation.lambda$quote$3(QuoteStarvation.java:118)
              at QuoteStarvation$$Lambda/0x0000018c3a24ec00.get(Unknown Source)
              at java.util.concurrent.CompletableFuture$AsyncSupply.run(java.base@21.0.5/CompletableFuture.java:1768)
              at java.util.concurrent.ThreadPoolExecutor.runWorker(java.base@21.0.5/ThreadPoolExecutor.java:1144)
              at java.util.concurrent.ThreadPoolExecutor$Worker.run(java.base@21.0.5/ThreadPoolExecutor.java:642)
              at java.lang.Thread.runWith(java.base@21.0.5/Thread.java:1596)
              at java.lang.Thread.run(java.base@21.0.5/Thread.java:1583)

             Locked ownable synchronizers:
              - <0x000000061fc31e58> (a java.util.concurrent.ThreadPoolExecutor$Worker)

          [quote-worker-2 to quote-worker-8: the same state and frames, each parked on its own CompletableFuture$Signaller]
        `,
      },
    },
    {
      category: 'jvm',
      caption:
        'The three dumps compared, with the executor counters printed just after each dump. Exhibit data: observed in the local reproduction of this incident (JDK 21.0.5); times mapped to the incident clock. The deadlock column is read from the untrimmed dumps, as the tools printed them.',
      exhibit: {
        id: 'dump-comparison',
        kind: 'table',
        title: 'Three successive thread dumps of the same process',
        columns: [
          'Dump',
          'Taken at',
          'Tool',
          'quote-worker threads WAITING in CompletableFuture.join (line 118)',
          'cpu= of each worker',
          '"Found one Java-level deadlock"',
          'executor.queued / executor.completed one second later',
        ],
        rows: [
          [1, '09:00:12', 'jstack -l', '8 of 8', '0.00ms', 'absent', '341 / 305'],
          [2, '09:00:18', 'jcmd Thread.print -l', '8 of 8', '0.00ms', 'absent', '586 / 305'],
          [3, '09:00:24', 'jstack -l', '8 of 8', '0.00ms', 'absent', '613 / 305'],
        ],
        caption:
          'Apart from `elapsed=`, the worker blocks are identical in all three dumps, including the address each worker is parked on. Windows reports thread CPU time in steps of 15.625 ms, so 0.00ms means less than one step.',
      },
    },
    {
      category: 'code',
      caption:
        'The quote path in quote-service 2.14.0: executor configuration, controller and service. Exhibit data: synthetic but consistent; the local reproduction runs the same structure.',
      exhibit: {
        id: 'quote-code',
        kind: 'code',
        language: 'java',
        title: 'QuoteConfig.java, QuoteController.java, QuoteService.java (excerpts)',
        code: code`
          @Configuration
          class QuoteConfig {
              @Bean(destroyMethod = "shutdown")
              ExecutorService quoteExecutor(MeterRegistry registry) {
                  ExecutorService pool = Executors.newFixedThreadPool(8,
                          Thread.ofPlatform().name("quote-worker-", 1).factory());
                  return ExecutorServiceMetrics.monitor(registry, pool, "quoteExecutor");
              }
          }

          @RestController
          class QuoteController {
              // ...
              @PostMapping("/quotes")
              CompletableFuture<Quote> quote(@RequestBody QuoteRequest request) {
                  return CompletableFuture.supplyAsync(() -> quotes.buildQuote(request), quoteExecutor)
                          .orTimeout(2, TimeUnit.SECONDS); // TimeoutException -> 504 in QuoteErrorHandler
              }
          }

          @Service
          class QuoteService {
              // ...
              // 2.14.0: look up the tariffs of all lines in parallel
              Quote buildQuote(QuoteRequest request) {
                  List<CompletableFuture<Tariff>> tariffs = request.lines().stream()
                          .map(line -> {
                              Timer.Sample sample = Timer.start(registry);
                              return CompletableFuture
                                      .supplyAsync(() -> tariffRepository.find(line.lane(), line.weightBand()), quoteExecutor)
                                      .whenComplete((t, e) -> sample.stop(lookupTimer)); // pricing.tariff.lookup
                          })
                          .toList();
                  CompletableFuture.allOf(tariffs.toArray(CompletableFuture[]::new)).join();
                  return Quote.of(request, tariffs.stream().map(CompletableFuture::join).toList());
              }
          }
        `,
      },
    },
    {
      category: 'db-metrics',
      caption:
        'HikariCP gauges of pool `tariff-db` on pod quote-service-2, with connection time per second. Exhibit data: observed in the local reproduction of this incident (HikariCP 7.1.0, 10 connections).',
      exhibit: {
        id: 'db-pool',
        kind: 'table',
        title: 'HikariCP pool tariff-db, pod quote-service-2',
        columns: [
          'Time',
          'hikaricp.connections.active',
          'hikaricp.connections.idle',
          'hikaricp.connections.pending',
          'Connection time p50 / p99',
        ],
        rows: [
          ['09:00:08', 0, 10, 0, '15.9 / 22.4 ms'],
          ['09:00:09', 4, 6, 0, '16.0 / 17.4 ms'],
          ['09:00:10', 0, 10, 0, '15.8 / 17.0 ms'],
          ['09:00:12', 0, 10, 0, 'no samples'],
          ['09:00:18', 0, 10, 0, 'no samples'],
          ['09:00:24', 0, 10, 0, 'no samples'],
          ['09:00:30', 0, 10, 0, 'no samples'],
        ],
        caption: 'maximum-pool-size is 10. "No samples" means no connection was borrowed in that second.',
      },
    },
    {
      category: 'db-metrics',
      caption:
        'tariff-db at 09:12, from pg_stat_activity, pg_stat_statements and the host metrics. Exhibit data: synthetic but consistent (see the consistency script of this incident).',
      exhibit: {
        id: 'db-sessions',
        kind: 'table',
        title: 'tariff-db at 09:12',
        columns: ['Metric', 'Value at 09:12', 'Normal range'],
        rows: [
          ['Connections from quote-service', '60 (6 pods x 10)', '60'],
          ['  of which state = active', 0, '0 to 3'],
          ['Connections from booking-service', 20, '20'],
          ['  of which state = active', 2, '1 to 4'],
          ['max_connections', 200, '200'],
          ['Lock waits', 0, '0'],
          ['Tariff lookup query p99 (pg_stat_statements)', '0.3 ms', '0.2 to 0.4 ms'],
          ['CPU utilisation', '3%', '5 to 12%'],
          ['Last configuration change', 'today 08:40, autovacuum thresholds for table tariff', 'n/a'],
        ],
      },
    },
    {
      category: 'deploys',
      caption: 'Changes in the last week that touch quotes or tariff-db. Exhibit data: synthetic.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          {
            at: '3 days ago',
            service: 'quote-service',
            version: '2.14.0',
            summary:
              'Tariff lookups for all lines of a quote run in parallel on quoteExecutor; staging quote latency fell from about 65 ms to about 20 ms',
          },
          {
            at: 'Yesterday 16:00',
            service: 'api-gateway',
            version: 'routes 412',
            summary:
              'Shipper batch integration enabled: re-quotes open shipments daily at 09:00 (about 3,800 requests in 8 s); failed items are resubmitted once at 09:30',
          },
          {
            at: 'Today 08:40',
            service: 'tariff-db',
            version: 'config',
            summary: 'Autovacuum thresholds lowered for table tariff',
          },
        ],
      },
    },
    {
      category: 'logs',
      caption:
        'quote-service application log, pod quote-service-2, 09:11:58 to 09:12:00 (WARN and above). Exhibit data: synthetic but consistent.',
      exhibit: {
        id: 'app-log',
        kind: 'logs',
        source: 'application',
        title: 'quote-service log',
        entries: [
          {
            at: '09:11:58.412',
            service: 'quote-service',
            level: 'WARN',
            message: 'POST /quotes timed out after 2000 ms, returning 504',
            traceId: '9b1e…07c',
            attrs: { thread: 'http-nio-8080-exec-3', logger: 'c.f.quote.web.QuoteErrorHandler' },
          },
          {
            at: '09:11:58.690',
            service: 'quote-service',
            level: 'WARN',
            message: 'POST /quotes timed out after 2000 ms, returning 504',
            traceId: '41fa…d93',
            attrs: { thread: 'http-nio-8080-exec-7', logger: 'c.f.quote.web.QuoteErrorHandler' },
          },
          {
            at: '09:11:59.127',
            service: 'quote-service',
            level: 'WARN',
            message: 'POST /quotes timed out after 2000 ms, returning 504',
            traceId: 'c30d…5a1',
            attrs: { thread: 'http-nio-8080-exec-1', logger: 'c.f.quote.web.QuoteErrorHandler' },
          },
          {
            at: '09:11:59.904',
            service: 'quote-service',
            level: 'WARN',
            message: 'POST /quotes timed out after 2000 ms, returning 504',
            traceId: '77e2…b40',
            attrs: { thread: 'http-nio-8080-exec-4', logger: 'c.f.quote.web.QuoteErrorHandler' },
          },
        ],
      },
    },
    {
      category: 'kubernetes',
      caption: 'quote-service pods and probes at 09:12. Exhibit data: synthetic but consistent.',
      exhibit: {
        id: 'pod-health',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl get pods / describe pod, namespace freight',
        code: code`
          $ kubectl get pods -n freight -l app=quote-service
          NAME                            READY   STATUS    RESTARTS   AGE
          quote-service-5d7b9c6f4-2       1/1     Running   0          3d1h
          quote-service-5d7b9c6f4-6kq7d   1/1     Running   0          3d1h
          quote-service-5d7b9c6f4-9xw2m   1/1     Running   0          3d1h
          quote-service-5d7b9c6f4-hb4tn   1/1     Running   0          3d1h
          quote-service-5d7b9c6f4-r7vzc   1/1     Running   0          3d1h
          quote-service-5d7b9c6f4-wm8sj   1/1     Running   0          3d1h

          $ kubectl describe pod quote-service-5d7b9c6f4-2 -n freight | tail -3
          Events:       <none>
          Liveness:     http-get http://:8080/actuator/health/liveness delay=30s timeout=1s period=10s
          Readiness:    http-get http://:8080/actuator/health/readiness delay=10s timeout=1s period=5s
        `,
      },
    },
    {
      category: 'resources',
      caption:
        'POST /quotes on pod quote-service-2 after all pods were restarted at 09:20, through the 09:30 resubmission. Exhibit data: derived. The pattern from 09:30:01 on is the observed reproduction run (a fresh process, then the same burst); between the restart and 09:30 the pod is taken to answer every request at about 4 per second.',
      exhibit: {
        id: 'after-restart',
        kind: 'series',
        title: 'POST /quotes on pod quote-service-2, 09:19 to 09:30:30',
        xLabel: 'seconds after 09:30:00',
        unit: 'requests/s',
        measure: 'rate',
        description:
          'Responses sent in each one-second window by outcome, and requests arriving. A 504 is sent 2 s after its request arrived.',
        series: [
          {
            name: 'requests arriving',
            points: [
              [-660, 4],
              [-601, 4],
              [-599, 4],
              [0, 4],
              [1, 4],
              [2, 5],
              [3, 1],
              [4, 7],
              [5, 3],
              [6, 6],
              [7, 2],
              [8, 4],
              [9, 29],
              [10, 78],
              [11, 77],
              [12, 76],
              [13, 86],
              [14, 76],
              [15, 78],
              [16, 78],
              [17, 2],
              [18, 8],
              [19, 3],
              [20, 3],
              [21, 6],
              [22, 4],
              [23, 6],
              [24, 1],
              [25, 7],
              [26, 3],
              [27, 3],
              [28, 1],
              [29, 7],
              [30, 6],
            ],
          },
          {
            name: 'answered (200)',
            points: [
              [-660, 0],
              [-601, 0],
              [-599, 4],
              [0, 4],
              [1, 4],
              [2, 4],
              [3, 2],
              [4, 7],
              [5, 3],
              [6, 6],
              [7, 2],
              [8, 4],
              [9, 20],
              [10, 9],
              [11, 0],
              [12, 0],
              [13, 0],
              [14, 0],
              [15, 0],
              [16, 0],
              [17, 0],
              [18, 0],
              [19, 0],
              [20, 0],
              [21, 0],
              [22, 0],
              [23, 0],
              [24, 0],
              [25, 0],
              [26, 0],
              [27, 0],
              [28, 0],
              [29, 0],
              [30, 0],
            ],
          },
          {
            name: 'timed out (504)',
            points: [
              [-660, 4],
              [-601, 4],
              [-599, 0],
              [0, 0],
              [1, 0],
              [2, 0],
              [3, 0],
              [4, 0],
              [5, 0],
              [6, 0],
              [7, 0],
              [8, 0],
              [9, 0],
              [10, 0],
              [11, 0],
              [12, 78],
              [13, 77],
              [14, 76],
              [15, 86],
              [16, 76],
              [17, 78],
              [18, 78],
              [19, 2],
              [20, 8],
              [21, 3],
              [22, 3],
              [23, 6],
              [24, 4],
              [25, 6],
              [26, 1],
              [27, 7],
              [28, 3],
              [29, 3],
              [30, 1],
            ],
          },
        ],
        markers: [
          { x: -600, label: 'all pods restarted', kind: 'event' },
          { x: 8, label: 'resubmission begins', kind: 'event' },
        ],
      },
    },
    {
      category: 'jvm',
      caption:
        'Load test of the same code with quoteExecutor raised from 8 to 32 threads, before rolling it out. Exhibit data: observed in the local reproduction of this incident (JDK 21.0.5, HikariCP 7.1.0); one 30-second run per row, 4 requests per second with a burst from 8 to 16 s.',
      exhibit: {
        id: 'bigger-pool-results',
        kind: 'table',
        title: 'quoteExecutor with 32 threads, same code',
        columns: [
          'Burst rate per pod',
          'Requests',
          'Answered (200)',
          'Timed out (504)',
          'executor.active at the end',
          'executor.queued at the end',
          'Peak hikaricp.connections.pending',
        ],
        rows: [
          ['80 per second (today)', 670, 670, 0, '0 / 32', 0, 0],
          ['200 per second', '1,551', 207, '1,334', '32 / 32', '1,440', 6],
        ],
        caption:
          'In the 200-per-second run a thread dump at 20 s shows all 32 quote-worker threads WAITING in CompletableFuture.join at line 118, and executor.completed stays at 1,035 from 11 s to the end.',
      },
    },
    {
      category: 'jvm',
      caption:
        'Load test of a hotfix in which the tariff lookups run on their own executor (`tariffLookupExecutor`, 10 threads, the size of the HikariCP pool) and quoteExecutor keeps 8 threads. Exhibit data: observed in the local reproduction of this incident (JDK 21.0.5, HikariCP 7.1.0); one 30-second run per row.',
      exhibit: {
        id: 'separate-executor-results',
        kind: 'table',
        title: 'Lookups on a separate executor, same load',
        columns: [
          'Burst rate per pod',
          'Requests',
          'Answered (200)',
          'Timed out (504)',
          'Peak quoteExecutor queue',
          'quoteExecutor queue at the end',
          'Peak hikaricp.connections.active',
        ],
        rows: [
          ['80 per second (today)', 670, 670, 0, 0, 0, 10],
          ['200 per second', '1,551', '1,508', 43, 316, 0, 10],
        ],
        caption:
          'At 200 per second the lookups are limited by the 10 connections: the queue grows during the burst, the slowest answers take up to 2 s, 43 requests time out, and the queue is empty again 3 s after the burst ends.',
      },
    },
  ],

  initialEvidence: ['service-overview', 'lookup-latency'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'executor-metrics',
      kind: 'pools',
      label: 'Read the quoteExecutor metrics of one pod: active threads, queue and completed tasks',
      costMinutes: 4,
      reveals: ['executor-metrics'],
      value: 'key',
      rationale:
        'The decisive numbers. All 8 threads have been active since 09:00:09, the queue has grown every second since, and the completed count has not moved from 305 since 09:00:10. A pool that is busy but finishes nothing, at about 1% CPU, is waiting for something. The queue keeps growing after the burst has ended, so this is not a backlog that drains.',
    },
    {
      id: 'thread-dumps',
      kind: 'thread-dump',
      label: 'Take three thread dumps of one pod, a few seconds apart',
      costMinutes: 6,
      reveals: ['thread-dump', 'dump-comparison'],
      value: 'key',
      rationale:
        'Shows what the workers wait for. Every quote-worker is parked in `CompletableFuture.join` inside a task that runs on quoteExecutor itself (`AsyncSupply.run` under `ThreadPoolExecutor.runWorker`). The three dumps are identical, so nothing progresses, and the JVM reports no deadlock because the cycle runs through the executor queue, not through locks. The `ForkJoinPool.managedBlock` frames do not mean a ForkJoinPool is involved: `CompletableFuture` always blocks through that method, and outside a ForkJoinPool it simply parks the thread.',
    },
    {
      id: 'read-code',
      kind: 'config',
      label: 'Read the quote code path and the executor configuration',
      costMinutes: 5,
      reveals: ['quote-code'],
      value: 'key',
      rationale:
        'Explains the dumps. Since 2.14.0 a quote task submits its tariff lookups to the same fixed pool of 8 and joins them. When 8 quote tasks hold all 8 threads, their lookups sit in the queue behind more quote tasks and no thread is left to run them. It also shows that the lookup timer starts before `supplyAsync`, so it measures queue wait as well as the database call.',
    },
    {
      id: 'traffic',
      kind: 'metrics',
      label: 'Look at the request rate and outcomes on one pod since 09:00',
      costMinutes: 3,
      reveals: ['traffic'],
      value: 'supporting',
      rationale:
        'Finds the trigger: a burst of about 80 requests per second per pod from 09:00:08 to 09:00:16, twenty times the normal rate. It also shows the defining property: when the burst ended, the rate fell back to 4 per second and the pod still answered nothing.',
    },
    {
      id: 'db-pool',
      kind: 'pools',
      label: 'Check the HikariCP pool gauges of one pod',
      costMinutes: 3,
      reveals: ['db-pool'],
      value: 'supporting',
      rationale:
        'Rules out connection-pool exhaustion: all 10 connections are idle and no thread is waiting for one. Connection time was about 16 ms throughout, the same as before the burst, so the database calls themselves were never slow. After 09:00:10 nobody borrows a connection at all.',
    },
    {
      id: 'deploys',
      kind: 'deploys',
      label: 'Review recent changes to quote-service, the gateway and tariff-db',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale:
        'Connects the two halves: 2.14.0 introduced the parallel lookups on quoteExecutor three days ago, and the batch integration enabled yesterday sent the first burst at 09:00. It also warns that failed items are resubmitted at 09:30, which matters for any mitigation that only clears the current state.',
    },
    {
      id: 'db-sessions',
      kind: 'db-sessions',
      label: 'Inspect tariff-db sessions, locks and query statistics',
      costMinutes: 5,
      reveals: ['db-sessions'],
      value: 'low',
      rationale:
        'The alert pointed here and the runbook says so. The database is idle: no active sessions from quote-service, no lock waits, query p99 0.3 ms, CPU below normal. The 08:40 autovacuum change is a coincidence. Worth knowing, but the HikariCP gauges had already shown it more cheaply.',
    },
    {
      id: 'app-logs',
      kind: 'logs',
      label: 'Read the quote-service application log',
      costMinutes: 3,
      reveals: ['app-log'],
      value: 'low',
      rationale:
        'Only the symptom: each request times out after 2 s. There is no database error, no exception from the lookups and nothing from the executor, because tasks that wait forever log nothing.',
    },
    {
      id: 'pod-health',
      kind: 'other',
      label: 'Check pod status, restarts and probe events',
      costMinutes: 2,
      reveals: ['pod-health'],
      value: 'low',
      rationale:
        'All pods are ready with no restarts. Health probes are answered by the web server threads, not by quoteExecutor, so a pod whose quote pool is stuck still looks healthy. Useful to know why Kubernetes did nothing, but it does not locate the problem.',
    },
    {
      id: 'failover-db',
      kind: 'other',
      label: 'Ask the DBA to fail tariff-db over to its standby because of the TariffLookupSlow alert',
      costMinutes: 8,
      reveals: [],
      value: 'misleading',
      rationale:
        'Follows the alert instead of the evidence. The failover takes about 30 seconds during which booking-service cannot reach its database either, and it changes nothing for quotes: quote-service had not borrowed a connection since 09:00:10.',
    },
    {
      id: 'raise-hikari',
      kind: 'config',
      label: 'Raise the HikariCP pool of quote-service from 10 to 30 connections and roll it out',
      costMinutes: 6,
      reveals: [],
      value: 'misleading',
      rationale:
        'Treats the incident as connection-pool exhaustion, which the gauges contradict: 10 connections are idle. The rollout restarts the pods, which clears the stuck state for a while and makes the change look effective until the next burst.',
    },
  ],

  hypotheses: [
    {
      id: 'same-pool-starvation',
      statement:
        'Quote tasks block on tariff lookups that they submitted to the same fixed pool of 8 threads; under a burst all 8 threads wait for lookups that no thread is free to run.',
      verdict: 'root',
      why: 'The executor shows 8 of 8 threads active, a growing queue and a completed count frozen at 305. Three dumps show every worker parked in `CompletableFuture.join` inside a task of that same pool, identical across dumps. The code submits the lookups to quoteExecutor and joins them on a quoteExecutor thread. The database pool is idle and CPU is about 1%. This is a thread-starvation deadlock: it does not clear when load falls, and the JVM does not report it.',
    },
    {
      id: 'partner-burst',
      statement: 'The shipper batch integration sent more quote requests than quote-service can handle.',
      verdict: 'contributing',
      why: 'The burst of about 80 requests per second per pod is the trigger. It put more quote tasks in the queue at once than there are threads, which is what lets all 8 threads end up waiting. It is not the cause of a 12-minute outage: the burst lasted 8 seconds, the same code with separate pools answered every request of that burst in a load test, and load fell back to normal at 09:00:16 while the pods stayed stuck.',
    },
    {
      id: 'slow-tariff-db',
      statement: 'tariff-db became slow at 09:00, so tariff lookups and therefore quotes time out.',
      verdict: 'wrong',
      why: 'The alert measures time from submitting a lookup to its result, which includes waiting in the executor queue. Connection time, which includes the query, stayed at about 16 ms; tariff-db shows query p99 0.3 ms, no lock waits and CPU below normal; booking-service, on the same database, is healthy.',
    },
    {
      id: 'hikari-exhaustion',
      statement: 'The HikariCP pool is exhausted, so lookups wait for connections.',
      verdict: 'wrong',
      why: 'All 10 connections are idle and `hikaricp.connections.pending` is 0. The workers are parked on a CompletableFuture, not in `HikariPool.getConnection`.',
    },
    {
      id: 'cpu-or-gc',
      statement: 'The pods are CPU-starved or stalled by garbage collection.',
      verdict: 'wrong',
      why: 'CPU is about 1% of the limit, and every worker shows `cpu=0.00ms` in three dumps over 12 seconds. Threads that do not run cannot be slowed by the CPU or a collector; they are waiting.',
    },
    {
      id: 'release-slower-lookups',
      statement: 'quote-service 2.14.0 made each tariff lookup slower.',
      verdict: 'wrong',
      why: 'Each lookup takes as long as before, about 16 ms. What 2.14.0 changed is where the lookups wait: they now run on the same pool as the quote that waits for them. The release introduced the cause, but not through slower code.',
    },
  ],

  mitigations: [
    {
      id: 'restart-pods',
      text: 'Restart all quote-service pods',
      effect: 'reduces',
      why: 'A new process has an empty queue and free threads, so quotes work again at normal load. Nothing about the design changes: the next burst wedges the pods the same way, and the batch integration resubmits its failed items at 09:30.',
      consequence:
        'The pods restart one after another and answer quotes normally within a minute. The queued requests are discarded with the old processes. At 09:30:08 the batch integration resubmits its failed items, and within about three seconds the pods stop answering again.',
      evidence: ['after-restart'],
    },
    {
      id: 'raise-executor-size',
      text: 'Raise quoteExecutor from 8 to 32 threads and roll it out',
      effect: 'reduces',
      why: 'A larger pool can hold more waiting quote tasks before every thread is taken, so the burst of 80 per second no longer wedges it. The threshold moves; it does not disappear: at 200 per second all 32 threads wait the same way. That burst needs 800 lookups per second, while 10 connections at about 16 ms each serve about 625, so lookups queue for connections and in the executor; the longer they queue, the longer each quote holds its thread, until every thread is a waiting quote. The wedge does not need sustained overload, only a queue: the 8-thread pool wedged at 80 per second, about 0.8 of its capacity.',
      consequence:
        "The rollout restarts the pods with 32 threads and quotes are answered again. A load test of the new size absorbs a burst like today's without a single timeout, but at 200 requests per second every one of the 32 threads ends up waiting and the queue grows without end, and HikariCP reports threads waiting for a connection at the start of the burst.",
      evidence: ['bigger-pool-results'],
    },
    {
      id: 'separate-executor-hotfix',
      text: 'Ship a hotfix that runs the tariff lookups on their own executor (10 threads) and restart the pods with it',
      effect: 'resolves',
      why: 'The lookups no longer compete with the quotes that wait for them. A lookup thread never waits for a quote, so the cycle cannot form, whatever the burst. Under more load than 10 connections can serve, requests queue and some time out, but the queue drains when the burst ends.',
      consequence:
        'The hotfix is built and rolled out, which restarts the pods. The 09:30 resubmission is answered without timeouts. In a load test at 80 requests per second every request is answered; at 200 per second the lookups are limited by the 10 connections, some requests time out, and the queue is empty three seconds after the burst ends.',
      evidence: ['separate-executor-results'],
    },
    {
      id: 'throttle-batch',
      text: 'Rate-limit the shipper batch integration at the gateway to 10 requests per second',
      effect: 'neutral',
      why: 'Prevents the next burst, but does nothing for pods that are already stuck: their 8 threads wait for lookups that will never run, whatever the arrival rate. Useful together with a restart, not instead of one.',
      consequence:
        'The gateway limit is applied. Requests from the batch integration are now limited to 10 per second, and quote-service still answers 504 to every request.',
    },
    {
      id: 'raise-hikari-pool',
      text: 'Raise the HikariCP pool of quote-service from 10 to 30 connections',
      effect: 'neutral',
      why: 'The connections are idle. The rollout restarts the pods, which gives the same temporary relief as a restart, and adds 120 connections to a database that serves booking-service too.',
      consequence:
        'The rollout restarts the pods and quotes are answered again. tariff-db can now be asked for up to 180 connections by quote-service; with the 20 of booking-service that is its whole limit of 200. At 09:30:08 the resubmission arrives and the pods stop answering again.',
    },
    {
      id: 'failover-tariff-db',
      text: 'Fail tariff-db over to its standby',
      effect: 'harmful',
      why: 'The database is healthy and quote-service is not using it. The failover makes tariff-db unavailable for about 30 seconds for booking-service, which was working.',
      consequence:
        'tariff-db is unavailable for about 30 seconds while the standby is promoted. booking-service returns errors during that time. quote-service keeps answering 504 to every request before, during and after the failover.',
    },
  ],

  fixes: [
    {
      id: 'async-composition',
      text: 'Compose the quote without blocking: allOf(lookups).thenApply(...) returned to the controller, no join on a pool thread',
      quality: 'root',
      why: 'No pool thread ever waits for another task, so there is nothing to starve. In a load test with the same 8 threads and the burst of 80 per second every request was answered. The pool still needs a bound and a queue limit for overload, but overload then means slower answers, not a permanent stop.',
    },
    {
      id: 'separate-executors',
      text: 'Give each dependency level its own executor: quotes on one pool, tariff lookups on another that never waits for a quote',
      quality: 'root',
      why: 'Removes the cycle: the outer pool may block on the inner one, the inner one never blocks on the outer. Sizing the lookup pool to the HikariCP pool makes the database the explicit limit. It is the smaller code change of the two root fixes.',
    },
    {
      id: 'bounded-queue-and-bulkhead',
      text: 'Bound the executor queue with fast rejection (503), and give the batch integration its own concurrency limit',
      quality: 'defense',
      why: 'An unbounded queue hides a stuck pool until the timeouts pile up, and lets one caller fill it. A bounded queue turns overload into immediate, visible rejections, and a per-client bulkhead keeps a batch job from consuming capacity that interactive shippers need. It does not remove a same-pool wait by itself.',
    },
    {
      id: 'executor-alerts',
      text: 'Alert on executor saturation (active equal to the maximum while completed stays flat) and split the lookup timer into queue wait and database time',
      quality: 'defense',
      why: 'The only alert that fired pointed at the database. An alert on a pool that is full but finishes nothing would have named the problem in the first minute, and a timer that separates queue wait from the database call would not have blamed tariff-db.',
    },
    {
      id: 'join-timeouts',
      text: 'Add a timeout to every join on the quote pool, for example orTimeout(1, SECONDS) on each lookup',
      quality: 'cosmetic',
      why: 'Stuck workers are released after a second instead of never, so the pool can drain after a burst: in JDK 21 a queued `supplyAsync` task whose future is already complete skips its supplier, so quotes that `orTimeout` has already failed cost almost nothing when a worker reaches them. While the burst lasts it still fails: a released worker picks up another quote task that waits again, or runs a lookup whose quote has already failed. It limits the damage without removing the cycle.',
    },
    {
      id: 'huge-pools',
      text: 'Set quoteExecutor to 200 threads and the HikariCP pool to 200 connections per pod',
      quality: 'harmful',
      why: 'Moves the threshold again and creates a new failure: 6 pods with 200 connections each would need 1,200 connections from a database whose limit is 200, shared with booking-service. Pods would fail to open connections at startup or starve booking-service.',
    },
  ],

  notesRubric: [
    {
      id: 'mechanism',
      text: 'States the mechanism: quote tasks join lookups submitted to the same bounded pool, so all threads can end up waiting for queued work that no thread can run',
      weight: 3,
      level: 'must',
    },
    {
      id: 'evidence-chain',
      text: 'Cites the evidence chain: active equals maximum, queue growing, completed flat, CPU low, identical successive dumps parked in join',
      weight: 3,
      level: 'must',
    },
    {
      id: 'database-ruled-out',
      text: 'Explains why the slow-database alert was misleading: the timer includes queue wait, while connection time and tariff-db stayed normal',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'trigger-vs-cause',
      text: 'Separates the trigger (an 8-second burst) from the cause (the same-pool join), and notes that the stuck state outlives the trigger',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'threshold-not-fix',
      text: 'Explains why a bigger pool or a restart only buys time, with the evidence that shows it',
      weight: 2,
      level: 'senior',
    },
  ],

  debrief: {
    narrative:
      "Three days before the incident, quote-service 2.14.0 made quotes faster by looking up the tariffs of all lines in parallel. It submitted the lookups to `quoteExecutor`, the fixed pool of 8 threads that already ran the quote itself, and then called `join()`. At four quotes per second this works: most of the time some threads are free, the lookups run, and the quote completes in about 20 ms.\n\nAt 09:00:08 a shipper's batch integration, enabled the day before, sent about 80 quotes per second to each pod for eight seconds. Quote tasks now arrived faster than they completed, and the queue in front of the pool filled with them. Each worker took a quote task, submitted four lookups to the back of the queue, behind the other quote tasks, and waited. Within about a second all 8 workers were quote tasks waiting for lookups, and every lookup was in the queue waiting for a worker. From that moment the pool completed nothing. The pool was not overloaded in the usual sense: at 80 quotes per second its 8 threads were about 0.8 utilised. What it needed was a queue: every second a lookup waited, its quote held a thread a second longer, and once all 8 threads were held by waiting quotes nothing could run the lookups. The 2-second timeout in the controller answered each caller with a 504, but the waiting tasks kept their threads, because a timeout on the caller's future does not stop the task.\n\nNothing looked busy. CPU stayed at about 1%, the database connections were idle, and the pods passed their health checks, which the web server threads answer. The JVM's deadlock detection only covers monitors and ownable synchronizers, and this cycle ran through a queue, so no dump reported a deadlock. The only alert that pointed anywhere pointed at the database: the lookup timer started before the task was queued, so in the last second before the pool stopped, queue wait made the p99 of lookups about eight times its usual value.\n\nThe defining property is that load falling does not help. The burst ended at 09:00:16, the arrival rate fell back to four per second, and the pods stayed stuck until they were restarted. This is the thread-starvation deadlock that Java Concurrency in Practice describes: tasks that wait for other tasks in the same bounded pool.",
    idealPath: ['executor-metrics', 'thread-dumps', 'read-code', 'deploys'],
    alternativePaths: [
      {
        steps: ['thread-dumps', 'read-code', 'executor-metrics', 'traffic'],
        note: 'Starting from the dumps finds the frames first; the code explains them, and the executor metrics and the traffic show that the state is permanent and what set it off.',
      },
    ],
    prevention:
      "- Never block a pool thread on work submitted to the same bounded pool. Compose asynchronously (`thenCompose`, `allOf(...).thenApply`) or give each level of a fan-out its own executor, where the inner level never waits on the outer.\n- Name every executor's threads, export its metrics, and alert when active equals the maximum while completed stays flat.\n- Measure queue wait and execution time separately in any timer that wraps an asynchronous call.\n- Bound queues and reject early, and give batch callers their own concurrency limit.\n- Load-test fan-out changes with bursts, not only with average load, and take successive thread dumps before restarting a stuck service.\n- Virtual threads remove the fixed thread limit that makes this deadlock possible, but concurrency then needs an explicit limit, such as a semaphore sized to the connection pool.",
    interviewAngle:
      'This incident tests whether you can tell waiting from working. Weak answers follow the alert to the database, or raise pool sizes until the symptom goes away. Strong answers notice that a full pool with low CPU and a frozen completed count is waiting on something, take several dumps, and read the frames: every worker parked in `join` inside a task of its own pool. They explain why the JVM reports no deadlock, why the state survives the end of the burst, and why 32 threads only move the threshold. They fix it by removing the blocking join or by separating the pools, and they add the missing signals: executor saturation alerts and a timer that does not count queue wait as database time.',
  },

  references: [
    {
      title: 'Java SE 21 API: ExecutorService (java.util.concurrent)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html',
      kind: 'official',
    },
    {
      title: 'Java SE 21 API: ThreadPoolExecutor (Queuing: unbounded queues; getActiveCount, getCompletedTaskCount)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html',
      kind: 'official',
    },
    {
      title: 'Java SE 21 API: Executors.newFixedThreadPool (fixed threads, shared unbounded queue)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html',
      kind: 'official',
    },
    {
      title: 'Java SE 21 API: CompletableFuture (async methods, join)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html',
      kind: 'official',
    },
    {
      title:
        'Java SE 21 API: ForkJoinPool (stalled joins, "no such adjustments are guaranteed in the face of blocked I/O or other unmanaged synchronization", managedBlock)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.html',
      kind: 'official',
    },
    {
      title: 'Java SE 21 API: ForkJoinPool.ManagedBlocker',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.ManagedBlocker.html',
      kind: 'official',
    },
    {
      title:
        'Java SE 21 API: ThreadMXBean.findDeadlockedThreads (cycles through object monitors and ownable synchronizers)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html',
      kind: 'official',
    },
    {
      title: 'Java SE 21 API: Thread.State (WAITING after LockSupport.park)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html',
      kind: 'official',
    },
    {
      title: 'Goetz et al., Java Concurrency in Practice',
      kind: 'book',
      locator: 'Section 8.1.1, "Thread starvation deadlock"',
    },
  ],

  lab: {
    startingHypotheses: [
      'tariff-db became slow at 09:00, as the TariffLookupSlow alert says.',
      'The HikariCP pool of quote-service is exhausted.',
      'The batch integration simply sent more requests than the pods can process.',
      'Something inside quote-service is stuck: threads are waiting rather than working.',
      'The pods are short of CPU or stalled by garbage collection.',
    ],
    misleading: [
      {
        exhibit: 'lookup-latency',
        explanation:
          'The alert says the p99 of tariff lookups rose to about eight times its usual value, and its runbook blames the database. The timer starts before the lookup is submitted to the executor, so it includes the time the lookup waits in the queue. Connection time, plotted on the same panel, stayed at about 16 ms. The lookups were not slow; they waited, and after 09:00:10 none ran at all, which is why the panel has no samples.',
      },
      {
        exhibit: 'pod-health',
        explanation:
          'Six ready pods with no restarts suggest that quote-service itself is fine and the problem is elsewhere. Health probes are answered by the web server threads, which are free; only quoteExecutor is stuck, and no probe touches it.',
      },
    ],
    recovery: {
      signals:
        "On every pod: `executor.completed` rises again, `executor.queued` stays near 0 and `executor.active` is below the maximum most of the time; quotes are answered with a p99 of about 20 ms and no 504s. Then watch the next burst, the 09:30 resubmission or a load test at today's rate: with the root fix the queue may grow during the burst but must drain afterwards, and a thread dump during the burst must show no quote-worker parked in `join` inside a quote task.",
      rootCause:
        'A restart or a larger pool removes only the current stuck state; the next burst large enough recreates it, as the 09:30 resubmission and the 200-per-second load test show. The cause is the blocking join on the same pool. It is removed by the hotfix that moves the lookups to their own executor, or by composing the quote asynchronously. Until one of these is deployed, the gateway limit on the batch integration and restarts on demand are the only protection.',
    },
    rubric: {
      evidence: [
        {
          id: 'read-executor-metrics',
          text: 'Uses the executor metrics (active equal to the maximum, queue growing, completed flat) together with low CPU to conclude that the pool is waiting, not working',
          weight: 3,
          level: 'must',
        },
        {
          id: 'successive-dumps',
          text: 'Takes several thread dumps and compares them, rather than reading one, and captures them before any restart',
          weight: 3,
          level: 'must',
        },
        {
          id: 'read-the-frames',
          text: 'Reads the frames: workers parked in join inside a task that runs on the same executor',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'rule-out-database',
          text: 'Rules out the database and the connection pool from their own metrics instead of following the alert',
          weight: 2,
          level: 'senior',
        },
      ],
      reasoning: [
        {
          id: 'starvation-deadlock',
          text: 'Explains the cycle through the queue: all threads wait for tasks that need a thread to run',
          weight: 3,
          level: 'must',
        },
        {
          id: 'no-deadlock-report',
          text: 'Explains why the JVM reports no deadlock (the cycle is not through monitors or ownable synchronizers)',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'timer-includes-queue',
          text: 'Explains why the lookup timer rose while connection time did not',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'state-outlives-trigger',
          text: 'Notes that the pods stayed stuck after the burst ended, and why that separates this from ordinary saturation',
          weight: 2,
          level: 'senior',
        },
      ],
      recovery: [
        {
          id: 'restart-is-temporary',
          text: 'Restores service by restarting (with dumps already taken) and says the restart is temporary, given the 09:30 resubmission',
          weight: 3,
          level: 'must',
        },
        {
          id: 'remove-the-cycle',
          text: 'Chooses a change that removes the cycle (separate executor or non-blocking composition) and explains why a larger pool does not',
          weight: 3,
          level: 'must',
        },
        {
          id: 'verify-under-burst',
          text: 'Verifies recovery under a burst, with executor metrics and a dump, not only with the absence of 504s at normal load',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'guard-the-gap',
          text: 'Protects the gap until the fix ships: a gateway limit for the batch caller, and a bounded queue or bulkhead as follow-up',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    postmortem: {
      contributing:
        "- quote-service 2.14.0 submitted the tariff lookups to the executor that runs the quote and then joined them on a thread of that executor.\n- The executor had a fixed 8 threads and an unbounded queue, so under a burst quote tasks filled the queue ahead of the lookups they would wait for.\n- The controller's 2-second timeout answered the caller but did not stop the task, so stuck tasks kept their threads.\n- The batch integration sent its whole workload in 8 seconds with no concurrency limit, and the load test of 2.14.0 used average load only.\n- Health probes do not exercise the quote pool, so Kubernetes saw healthy pods.",
      detection:
        'The first alert fired at 09:00:10 and pointed at tariff-db, because the lookup timer counted queue wait as lookup time. The 5xx alert followed at 09:03 and described only the symptom. There was no alert on the executor itself, although its metrics showed the full picture from 09:00:10: every thread active, the queue growing and nothing completed. Twelve minutes passed before anyone looked at the pool.',
      actions:
        '- Run the tariff lookups on their own executor sized to the HikariCP pool (hotfix), then replace the blocking join with asynchronous composition.\n- Bound the quote queue with fast rejection, and give the batch integration a concurrency limit at the gateway.\n- Alert on executor saturation: active equal to the maximum while completed stays flat.\n- Split the lookup timer into queue wait and database time, and correct the TariffLookupSlow runbook.\n- Add a burst test of quotes at several times the expected batch rate to the release checks, with a thread dump during the burst.\n- Add "take three thread dumps before restarting" to the quote-service runbook.',
    },
  },

  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'bfa1e73bd2a0e5a6',
    limitations:
      'New incident (P7B.4) reviewed by an independent model against JDK 21 ExecutorService, ThreadPoolExecutor, CompletableFuture, ForkJoinPool and ThreadMXBean docs; observed exhibits matched to real JDK 21.0.5 runs with full untrimmed dumps; capacity arithmetic recomputed; findings applied and re-reviewed. Other exhibits synthetic but consistent. No human review.',
  },
})
