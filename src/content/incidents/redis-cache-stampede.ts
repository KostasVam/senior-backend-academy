import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-redis-cache-stampede',
  title: 'Catalog API stalls for a minute around the top of every hour',
  module: 'redis-caching',
  subtopic: 'caching-patterns',
  difficulty: 'advanced',
  tags: ['redis', 'cache-aside', 'cache-stampede', 'ttl', 'single-flight', 'stale-while-revalidate'],

  alert:
    '**PagerDuty, 13:03 UTC:** `catalog-api` 5xx rate is 9.2% and p99 latency of `GET /categories/{id}/products` is 30.1 s (normal: 85 ms). The same alert fired and resolved itself at 10:01, 11:01 and 12:02 today, each time within two minutes.',

  context: {
    summary:
      '`catalog-api` is a Spring Boot 3 application on Java 21, running 8 pods (Tomcat with 200 request threads and a HikariCP pool of 30 connections per pod). It serves category listing pages and product details for a web shop (fictional). Listing pages are expensive to build (ranking, prices, stock and facet counts in one PostgreSQL query of about 440 ms), so they are cached in Redis 7 (`catalog-cache`, one primary and one replica, 8 GB) with the cache-aside pattern. Product details are cached in the same Redis under `product:{id}` keys, also with a one-hour TTL; a product is loaded by a primary-key query of about 3 ms. PostgreSQL 16 runs on a 16 vCPU primary with one read replica used by batch jobs. At midday the API receives about 1,400 requests per second, about 900 of them for listings.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Web shop and mobile apps', pos: [0, 140] },
        { id: 'gw', kind: 'api-gateway', label: 'API gateway', pos: [200, 140] },
        { id: 'catalog', kind: 'service', label: 'catalog-api (8 pods)', instances: 8, pos: [420, 140] },
        { id: 'redis', kind: 'redis', label: 'catalog-cache (Redis 7)', instances: 2, pos: [680, 40] },
        { id: 'pg', kind: 'sql-db', label: 'catalog-db primary (PostgreSQL 16)', pos: [680, 160] },
        { id: 'pgro', kind: 'replica', label: 'catalog-db-ro (read replica)', pos: [900, 160] },
        { id: 'jobs', kind: 'worker', label: 'CronJobs (sitemap, price feed)', pos: [680, 290] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, tracing', pos: [420, 290] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
        { id: 'e2', from: 'gw', to: 'catalog', kind: 'sync' },
        { id: 'e3', from: 'catalog', to: 'redis', kind: 'cache', label: 'cache-aside' },
        { id: 'e4', from: 'catalog', to: 'pg', kind: 'sync', label: 'JDBC / HikariCP' },
        { id: 'e5', from: 'pg', to: 'pgro', kind: 'replication' },
        { id: 'e6', from: 'jobs', to: 'pgro', kind: 'sync', label: 'sitemap-export' },
        { id: 'e7', from: 'jobs', to: 'pg', kind: 'sync', label: 'price-feed-import' },
        { id: 'e8', from: 'mon', to: 'catalog', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '05:58', text: 'Planned patch upgrade of catalog-cache (Redis 7.2.3 to 7.2.4). The primary restarts at 05:59:38 with an empty dataset; a short latency increase is absorbed by the maintenance window.' },
    { at: '06:59', text: 'Short latency spikes on the listing endpoint at 06:59, 07:59 and 09:00. No alert.' },
    { at: '10:01', text: 'First 5xx alert. It resolves in under two minutes; the on-call engineer finds healthy dashboards and closes it as transient.' },
    { at: '11:01', text: 'Same alert, same pattern. Again at 12:02.' },
    { at: '13:03', text: 'Alert fires for the fourth time. Incident declared.' },
  ],

  evidence: [
    {
      category: 'resources',
      caption: 'Every latency spike on the listing endpoint today, from the gateway metrics. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'spike-history',
        kind: 'table',
        title: 'GET /categories/{id}/products: latency spikes today',
        columns: ['Spike start (UTC)', 'Latency above 1 s for', 'Gateway requests/s', 'p99 at the peak', '5xx at the peak', 'Paged'],
        rows: [
          ['06:59:50', '8 s', 410, '6.4 s', '0%', 'no'],
          ['07:59:56', '15 s', 760, '13.8 s', '0%', 'no'],
          ['09:00:09', '29 s', '1,190', '27.1 s', '0%', 'no'],
          ['10:00:35', '38 s', '1,290', '30.1 s', '4.8%', '10:01'],
          ['11:01:10', '42 s', '1,380', '30.1 s', '7.9%', '11:01'],
          ['12:01:49', '44 s', '1,430', '30.1 s', '8.8%', '12:02'],
          ['13:02:30', '45 s', '1,420', '30.1 s', '9.2%', '13:03'],
        ],
        caption: '5xx at the peak is the highest 10-second share of HTTP 5xx: catalog-api errors (its handler maps a pool timeout to 503) plus 504 responses from the gateway (30 s upstream timeout). Between spikes p99 is 80 to 90 ms and the 5xx rate is below 0.01%.',
      },
    },
    {
      category: 'logs',
      caption: 'catalog-api application log, one pod, during the 13:02 spike. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'app-log',
        kind: 'code',
        language: 'plaintext',
        title: 'catalog-api log (pod catalog-api-6d5b8c7f49-x2lqp)',
        code: code`
          13:02:43.118 WARN  [http-nio-8080-exec-23] c.m.catalog.listing.ListingRepository : slow listing query category=17 page=1 sort=popular took 12894 ms
          13:02:43.127 WARN  [http-nio-8080-exec-57] c.m.catalog.listing.ListingRepository : slow listing query category=17 page=1 sort=popular took 12871 ms
          13:02:43.164 WARN  [http-nio-8080-exec-102] c.m.catalog.listing.ListingRepository : slow listing query category=4 page=1 sort=popular took 12903 ms
          13:02:43.402 WARN  [http-nio-8080-exec-9] c.m.catalog.listing.ListingRepository : slow listing query category=17 page=1 sort=popular took 13144 ms
          13:02:43.489 WARN  [http-nio-8080-exec-140] c.m.catalog.listing.ListingRepository : slow listing query category=112 page=1 sort=popular took 13096 ms
          13:03:00.241 ERROR [http-nio-8080-exec-171] c.m.catalog.api.ListingController : GET /categories/9/products failed
            org.springframework.jdbc.CannotGetJdbcConnectionException: Failed to obtain JDBC Connection
            Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms (total=30, active=30, idle=0, waiting=169)
          13:03:00.266 ERROR [http-nio-8080-exec-188] c.m.catalog.api.ProductController : GET /products/880412 failed
            org.springframework.jdbc.CannotGetJdbcConnectionException: Failed to obtain JDBC Connection
            Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms (total=30, active=30, idle=0, waiting=167)
          13:03:09.870 WARN  [http-nio-8080-exec-64] c.m.catalog.listing.ListingRepository : slow listing query category=17 page=1 sort=popular took 13310 ms
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'PostgreSQL primary CPU, Redis cache hit ratio and gateway request rate, 09:30 to 13:15. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'db-cache-series',
        kind: 'series',
        title: 'catalog-db CPU, cache hit ratio (10 s windows), request rate',
        xLabel: 'minutes after 09:30',
        unit: '%',
        series: [
          {
            name: 'catalog-db primary CPU',
            points: [
              [0, 21], [30, 22], [30.6, 100], [31.2, 100], [31.6, 24], [60, 22], [90, 23], [91.2, 100], [91.9, 100],
              [92.3, 25], [120, 23], [150, 22], [151.8, 100], [152.5, 100], [153, 24], [180, 23], [212, 22],
              [212.5, 100], [213.2, 100], [213.7, 25], [225, 22],
            ],
          },
          {
            name: 'Cache hit ratio (listing keys)',
            points: [
              [0, 99.2], [30, 99.2], [30.7, 39], [31.4, 97], [32, 99.1], [60, 99.2], [91, 99.2], [91.3, 39], [92.1, 97],
              [92.6, 99.2], [120, 99.2], [151.6, 99.2], [151.9, 39], [152.7, 97], [153.2, 99.2], [180, 99.2],
              [212.3, 99.2], [212.6, 39], [213.4, 97], [214, 99.2], [225, 99.2],
            ],
          },
          {
            name: 'Gateway request rate (% of today\'s peak)',
            points: [
              [0, 87], [30, 90], [31, 90], [60, 94], [91, 97], [92, 97], [120, 99], [152, 100], [153, 100], [180, 100],
              [212, 99], [213, 99], [225, 99],
            ],
          },
        ],
        markers: [
          { x: 31, label: 'alert 10:01' },
          { x: 91.8, label: 'alert 11:01' },
          { x: 152.4, label: 'alert 12:02' },
          { x: 213.1, label: 'alert 13:03' },
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'PostgreSQL statement log of the primary (log_min_duration_statement = 250ms), with a grouped summary for the listing statement. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'pg-slow-log',
        kind: 'code',
        language: 'plaintext',
        title: 'catalog-db primary: postgresql.log and summary for statement S_7',
        code: code`
          2026-11-17 12:41:07.318 UTC [48102] catalog_app@catalog LOG:  duration: 441.207 ms  execute S_7: SELECT p.id, p.name, pr.amount, st.available, rk.score, count(*) OVER () AS total, ... FROM product p JOIN price pr ON ... JOIN stock st ON ... JOIN ranking rk ON ... WHERE p.category_id = $1 AND rk.sort_code = $2 ORDER BY rk.score DESC LIMIT $3 OFFSET $4
          2026-11-17 12:41:07.318 UTC [48102] catalog_app@catalog DETAIL:  parameters: $1 = '871', $2 = 'popular', $3 = '24', $4 = '48'
          ...
          2026-11-17 13:02:43.117 UTC [51377] catalog_app@catalog LOG:  duration: 12893.402 ms  execute S_7: SELECT p.id, p.name, pr.amount, ...
          2026-11-17 13:02:43.117 UTC [51377] catalog_app@catalog DETAIL:  parameters: $1 = '17', $2 = 'popular', $3 = '24', $4 = '0'
          2026-11-17 13:02:43.126 UTC [51402] catalog_app@catalog LOG:  duration: 12870.655 ms  execute S_7: SELECT p.id, p.name, pr.amount, ...
          2026-11-17 13:02:43.126 UTC [51402] catalog_app@catalog DETAIL:  parameters: $1 = '17', $2 = 'popular', $3 = '24', $4 = '0'
          2026-11-17 13:02:43.163 UTC [51380] catalog_app@catalog LOG:  duration: 12902.118 ms  execute S_7: SELECT p.id, p.name, pr.amount, ...
          2026-11-17 13:02:43.163 UTC [51380] catalog_app@catalog DETAIL:  parameters: $1 = '4', $2 = 'popular', $3 = '24', $4 = '0'
          2026-11-17 13:02:43.401 UTC [51391] catalog_app@catalog LOG:  duration: 13143.870 ms  execute S_7: SELECT p.id, p.name, pr.amount, ...
          2026-11-17 13:02:43.401 UTC [51391] catalog_app@catalog DETAIL:  parameters: $1 = '17', $2 = 'popular', $3 = '24', $4 = '0'

          Summary of statement S_7 from the same log:

          statement started       executions   distinct parameter sets   duration (min to max)
          12:07:00 to 13:02:29        23,140                    22,909   0.39 s to 0.52 s
          13:02:30                       240                        38   12.6 s to 13.4 s
          13:02:43 to 13:02:45           240                        38   12.9 s to 13.6 s
          13:02:56 to 13:02:58           231                        38   9.8 s to 13.3 s

          Most frequent parameter sets, 13:02:30 to 13:02:58 (711 executions):
            $1 = '17',  $2 = 'popular', $4 = '0'    119
            $1 = '4',   $2 = 'popular', $4 = '0'     79
            $1 = '112', $2 = 'popular', $4 = '0'     57
            $1 = '9',   $2 = 'popular', $4 = '0'     49
        `,
      },
    },
    {
      category: 'resources',
      caption: 'Redis primary at 13:05: INFO excerpt, latency sampling and slow log. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'redis-info',
        kind: 'code',
        language: 'plaintext',
        title: 'catalog-cache primary: redis-cli output at 13:05:00',
        code: code`
          $ redis-cli -h catalog-cache-primary INFO
          # Server
          redis_version:7.2.4
          uptime_in_seconds:25522
          uptime_in_days:0

          # Clients
          connected_clients:23
          blocked_clients:0

          # Memory
          used_memory_human:3.12G
          maxmemory_human:8.00G
          maxmemory_policy:allkeys-lru
          mem_fragmentation_ratio:1.03

          # Stats
          instantaneous_ops_per_sec:1479
          rejected_connections:0
          expired_keys:908104
          evicted_keys:0
          keyspace_hits:25708342
          keyspace_misses:1134872

          # Replication
          role:master
          connected_slaves:1

          # Keyspace
          db0:keys=214873,expires=214873,avg_ttl=1797598

          $ redis-cli -h catalog-cache-primary --latency-history -i 15
          min: 0, max: 2, avg: 0.19 (1498 samples) -- 15.01 seconds range
          min: 0, max: 1, avg: 0.18 (1501 samples) -- 15.00 seconds range

          $ redis-cli -h catalog-cache-primary SLOWLOG GET 10
          (empty array)

          Host metrics 12:00 to 13:05 (dashboard): CPU 5 to 9%, network 38 Mbit/s
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'Remaining TTL of some listing keys, read with `TTL` at 13:20:00, next to their request rates. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'key-ttl',
        kind: 'table',
        title: 'catalog-cache: TTL of listing keys at 13:20:00',
        columns: ['Key', 'Requests/s', 'TTL (seconds)', 'Expires at'],
        rows: [
          ['listing:cat:17:p1:popular', 92, '2,591', '14:03:11'],
          ['listing:cat:4:p1:popular', 61, '2,589', '14:03:09'],
          ['listing:cat:112:p1:popular', 44, '2,590', '14:03:10'],
          ['listing:cat:9:p1:popular', 38, '2,590', '14:03:10'],
          ['listing:cat:17:p2:popular', 21, '2,591', '14:03:11'],
          ['listing:cat:230:p1:price-asc', 0.4, '1,204', '13:40:04'],
          ['listing:cat:455:p1:newest', 0.1, 512, '13:28:32'],
          ['listing:cat:871:p3:popular', 0.02, '3,377', '14:16:17'],
          ['All of the 40 most requested listing keys', '549 in total (61% of listing requests)', '2,589 to 2,591', '14:03:09 to 14:03:11'],
        ],
      },
    },
    {
      category: 'code',
      caption: 'The listing read path in catalog-api. The file was last changed five months ago. Exhibit label: illustrative.',
      exhibit: {
        id: 'listing-code',
        kind: 'code',
        language: 'java',
        title: 'ListingService.java',
        code: code`
          @Service
          public class ListingService {

              private static final Duration LISTING_TTL = Duration.ofHours(1);

              private final StringRedisTemplate redis;
              private final ListingRepository listings;
              private final ListingCodec codec;

              public ListingPage getListing(long categoryId, int page, SortOrder sort) {
                  String key = "listing:cat:" + categoryId + ":p" + page + ":" + sort.code();

                  String cached = redis.opsForValue().get(key);
                  if (cached != null) {
                      return codec.decode(cached);
                  }

                  // Cache miss: build the page from PostgreSQL (ranking, prices, stock, facet counts).
                  ListingPage fresh = listings.load(categoryId, page, sort);
                  redis.opsForValue().set(key, codec.encode(fresh), LISTING_TTL);
                  return fresh;
              }
          }
        `,
      },
    },
    {
      category: 'traces',
      caption: 'Trace of one slow listing request that arrived at 13:02:30.640. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'trace-listing',
        kind: 'trace',
        title: 'Trace 4be1…9d0, GET /categories/17/products, 25.6 s',
        spans: [
          { id: 'root', service: 'catalog-api', op: 'GET /categories/{id}/products', startMs: 0, durMs: 25590 },
          { id: 'get', parent: 'root', service: 'redis', op: 'GET listing:cat:17:p1:popular (nil)', startMs: 1, durMs: 1 },
          { id: 'conn', parent: 'root', service: 'catalog-api', op: 'HikariPool.getConnection', startMs: 3, durMs: 12560 },
          { id: 'query', parent: 'root', service: 'postgresql', op: 'SELECT listing (S_7)', startMs: 12564, durMs: 13020 },
          { id: 'set', parent: 'root', service: 'redis', op: 'SET listing:cat:17:p1:popular EX 3600', startMs: 25586, durMs: 1 },
        ],
      },
    },
    {
      category: 'config',
      caption: 'Scheduled jobs in the catalog namespace and their recent runs. Exhibit label: illustrative.',
      exhibit: {
        id: 'cron-jobs',
        kind: 'table',
        title: 'Kubernetes CronJobs, namespace catalog',
        columns: ['CronJob', 'Schedule', 'Last four start times', 'Run duration', 'Database endpoint', 'Observed load'],
        rows: [
          ['sitemap-export', '0 * * * *', '10:00:00, 11:00:00, 12:00:00, 13:00:00', '3 min 40 s', 'catalog-db-ro (read replica)', 'Replica CPU rises from 12% to 35% during the run'],
          ['price-feed-import', '*/15 * * * *', '12:15:00, 12:30:00, 12:45:00, 13:00:00', '20 to 25 s', 'catalog-db primary', 'Upserts about 3,000 price rows; primary CPU rises by about 2 points'],
        ],
        caption: 'Neither job reads or writes Redis.',
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments and infrastructure changes in the last 10 days. Exhibit label: illustrative.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          { at: '9 days ago 10:15', service: 'catalog-api', version: '7.41.0', summary: 'Dependency updates; no change to listing or caching code' },
          { at: 'Yesterday 15:10', service: 'catalog-db', version: 'n/a', summary: 'No changes; last maintenance 3 weeks ago' },
          { at: 'Today 05:58', service: 'catalog-cache', version: 'Redis 7.2.4', summary: 'Planned patch upgrade from 7.2.3; primary restarted at 05:59:38 without persistence (cache only), dataset empty after restart' },
          { at: 'Today 08:30', service: 'web-shop', version: '2026.47.1', summary: 'Homepage carousel redesign (frontend only)' },
        ],
      },
    },
    {
      category: 'traces',
      caption: 'Automatic insight posted by the APM tool to #catalog-alerts at 13:03:40. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'apm-insight',
        kind: 'logs',
        source: 'application',
        title: 'APM insights: GET /categories/{id}/products',
        entries: [
          {
            at: '13:03:40',
            service: 'apm-insights',
            level: 'WARN',
            message: 'Latency anomaly on GET /categories/{id}/products. Probable cause: dependency catalog-cache (redis)',
            attrs: { confidence: 'high', window: '5m' },
            detail: [
              '100% of slow traces (over 1 s) in the last 5 minutes contain calls to catalog-cache.',
              'Error-like responses from catalog-cache: nil replies 0.8% -> 61% of calls.',
              'Mean span duration: catalog-cache GET 0.4 ms (baseline 0.4 ms); catalog-db SELECT 12.9 s (baseline 0.44 s).',
              'Suggested action: check the health and capacity of catalog-cache.',
            ].join('\n'),
          },
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'Refresher runs and the predicted expiry of the hot keys, 13:40 to 15:10. Each run rewrites the 40 hot listing keys one after another on one connection, 17.6 s per run. Exhibit label: derived from the incident model.',
      exhibit: {
        id: 'after-refresher',
        kind: 'table',
        title: 'catalog-api with the temporary refresher',
        columns: ['Time', 'Event', 'catalog-db CPU (10 s peak)', 'Listing p99', '5xx'],
        rows: [
          ['13:40:00', 'refresher run', '28%', '86 ms', '0%'],
          ['14:03:09', 'no expiry of hot keys', '22%', '84 ms', '0%'],
          ['14:10:00', 'refresher run', '28%', '88 ms', '0%'],
          ['14:40:00', 'refresher run', '28%', '85 ms', '0%'],
          ['15:10:00', 'refresher run', '28%', '87 ms', '0%'],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'Expiry of the four hottest listing keys after all listing keys were given a random TTL of 30 to 60 minutes at 13:25:00. No 10-second window between 13:55 and 14:25 exceeded 33% CPU. Exhibit label: derived from the incident model.',
      exhibit: {
        id: 'after-spread-ttl',
        kind: 'table',
        title: 'Hot key expiries after the TTL spread',
        columns: ['Key', 'Expired at', 'Duplicate listing loads', 'catalog-db CPU (that 10 s window)', '5xx'],
        rows: [
          ['listing:cat:17:p1:popular', '14:06:03', 40, '33%', '0%'],
          ['listing:cat:4:p1:popular', '14:00:08', 27, '29%', '0%'],
          ['listing:cat:112:p1:popular', '14:08:28', 19, '27%', '0%'],
          ['listing:cat:9:p1:popular', '14:17:13', 17, '27%', '0%'],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'The listing endpoint before and after the TTL was raised to six hours at 13:30. The outdated-price share is an estimate from 3,000 price changes per 15 minutes across 240,000 products. Exhibit label: derived from the incident model.',
      exhibit: {
        id: 'after-raise-ttl',
        kind: 'table',
        title: 'Listing TTL of 1 hour and 6 hours',
        columns: ['Measure', 'TTL 1 hour (before)', 'TTL 6 hours (after the change)'],
        rows: [
          ['Spike at the next expiry of the hot keys', '13:02:30, latency above 1 s for 45 s', '14:03:09, latency above 1 s for 45 s'],
          ['Next synchronised expiry of the hot keys', '14:03:09', '20:03:48'],
          ['Oldest price shown on a listing page', '60 min', '360 min'],
          ['Listing views with at least one outdated price', '42%', '86%'],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'The 13:02 spike with 8 pods and the 14:03 spike after catalog-api was scaled to 16 pods. Exhibit label: derived from the incident model.',
      exhibit: {
        id: 'after-scale-pods',
        kind: 'table',
        title: 'Stampede with 8 and 16 pods',
        columns: ['Measure', '8 pods (13:02 spike)', '16 pods (14:03 spike)'],
        rows: [
          ['Identical listing statements started at once', '240', '480'],
          ['Time per batch of statements', '13 s', '26 s'],
          ['Batches before waiting requests give up', '3', '2'],
          ['Statement executions', '711', '951'],
          ['Requests that gave up after 30 s waiting for a connection', '889', '2,249'],
          ['Hot keys rewritten after the first expiry', '39 s', '52 s'],
          ['Next spike', '14:03:09', '15:04:01'],
        ],
      },
    },
  ],

  initialEvidence: ['spike-history', 'app-log'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'periodicity',
      label: 'Plot database CPU, cache hit ratio and request rate for the last four hours',
      costMinutes: 3,
      kind: 'metrics',
      reveals: ['db-cache-series'],
      value: 'key',
      rationale: 'One graph answers three questions. The database saturates only during the spikes, the cache hit ratio collapses at the same moments, and incoming traffic does not change. The load on the database is produced inside the system, by cache misses.',
    },
    {
      id: 'db-queries',
      label: 'Look at what PostgreSQL was executing during the 13:02 spike (statement log)',
      costMinutes: 5,
      kind: 'logs',
      reveals: ['pg-slow-log'],
      value: 'key',
      rationale: 'Shows the shape of the load: 240 copies of one statement started in the same second, which is every connection of every pod, and only a few dozen distinct parameter sets among 711 executions. The same statement takes 0.44 s when it runs alone.',
    },
    {
      id: 'key-ttl',
      label: 'Inspect the remaining TTL of hot and cold listing keys in Redis',
      costMinutes: 3,
      kind: 'other',
      reveals: ['key-ttl'],
      value: 'key',
      rationale: 'The 40 hottest keys all expire within the same three seconds, and that moment predicts the next spike. Cold keys are spread across the hour. This turns "something happens hourly" into a mechanism you can point at.',
    },
    {
      id: 'read-code',
      label: 'Read the listing read path in catalog-api',
      costMinutes: 5,
      kind: 'other',
      reveals: ['listing-code'],
      value: 'key',
      rationale: 'Confirms what the data suggests: plain cache-aside with a fixed one-hour TTL, nothing that coalesces concurrent misses, and every caller that missed rewrites the key with a fresh TTL.',
    },
    {
      id: 'trace',
      label: 'Open a distributed trace of a slow listing request',
      costMinutes: 4,
      kind: 'traces',
      reveals: ['trace-listing'],
      value: 'supporting',
      rationale: 'Shows one request end to end: a fast Redis miss, a long wait for a connection, the listing query, then a `SET`. Useful confirmation that Redis answers in a millisecond while the request spends 25 seconds on the database path.',
    },
    {
      id: 'redis-health',
      label: 'Check Redis health: INFO, latency sampling, slow log',
      costMinutes: 4,
      kind: 'metrics',
      reveals: ['redis-info'],
      value: 'supporting',
      rationale: 'Rules Redis out quickly: no evictions, memory at 39% of the maximum, sub-millisecond latency. The uptime of 25,522 seconds also tells you the cache was empty at 05:59:38, which is when the hot keys were synchronised.',
    },
    {
      id: 'deploys',
      label: 'Review recent deployments and infrastructure changes',
      costMinutes: 2,
      kind: 'deploys',
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale: 'Cheap, and it surfaces the Redis restart that preceded the first spike by one hour. It also shows that the listing code did not change, so whatever is wrong was already there.',
    },
    {
      id: 'cron',
      label: 'Look for scheduled jobs that run at the top of the hour',
      costMinutes: 5,
      kind: 'config',
      reveals: ['cron-jobs'],
      value: 'misleading',
      rationale: 'An hourly symptom makes an hourly job the reflexive suspect. The jobs start at exactly hh:00:00, while the spikes started at 10:00:35, 11:01:10, 12:01:49 and 13:02:30, drifting later each hour. The sitemap job reads from the replica, not the primary. A schedule does not drift; a TTL that is restarted after each recompute does.',
    },
    {
      id: 'dba',
      label: 'Ask the DBA team to review the listing query plan and the instance size',
      costMinutes: 8,
      kind: 'query-plan',
      reveals: [],
      value: 'low',
      rationale: 'The database is where it hurts, so it gets the blame. The DBA reports an unchanged plan and a 440 ms statement that the primary runs seven times per second at 22% CPU. Making it faster would shrink each spike, but nothing here explains why 240 copies start at once.',
    },
    {
      id: 'scale-redis',
      label: 'Move catalog-cache to a larger node type and watch the next hour',
      costMinutes: 10,
      kind: 'config',
      reveals: [],
      value: 'misleading',
      rationale: 'Redis is at 5 to 9% CPU and answers in under a millisecond. Replacing the node empties the cache again, causes a full cold start at peak traffic, and re-synchronises every key, including the cold ones that had spread out.',
    },
    {
      id: 'apm-insight',
      label: "Read the APM tool's automatic root-cause insight for the latency anomaly",
      costMinutes: 2,
      kind: 'traces',
      reveals: ['apm-insight'],
      value: 'misleading',
      rationale: 'It names Redis as the probable cause because every slow trace contains a Redis call, which is true of every listing request, fast or slow, and because it counts nil replies as errors when they are cache misses. The same insight shows the Redis span unchanged at 0.4 ms and the database statement at 12.9 s. Following its advice leads to resizing the one component that is healthy.',
    },
  ],

  hypotheses: [
    {
      id: 'stampede',
      statement:
        'The hottest listing keys expire at the same moment, and the cache-aside code lets every concurrent miss run the same 440 ms query; nothing coalesces the loads or staggers the expiry.',
      verdict: 'root',
      why: 'The 40 hottest keys carry 61% of listing traffic and expire within three seconds of each other. At that moment about 549 requests per second miss, fill all 240 pooled connections within a second with a few dozen distinct queries, and the 16 vCPU primary takes 13 seconds for a statement that needs 0.44 s alone. Every duplicate also rewrites the key, so the keys stay synchronised and the next spike comes one TTL plus one stampede later.',
    },
    {
      id: 'redis-restart',
      statement: 'The Redis upgrade at 05:58 emptied the cache.',
      verdict: 'contributing',
      why: 'True, and it is the trigger: all hot keys were repopulated within the same seconds and received the same one-hour TTL, which lined up their expiry. It is not the cause. Before today each hot key already stampeded alone once an hour; the restart only made 40 of them do it together. Any cold start, failover or deployment that changes the key format would have done the same.',
    },
    {
      id: 'redis-overloaded',
      statement: 'Redis is undersized: it evicts hot keys under memory pressure or responds slowly at peak.',
      verdict: 'wrong',
      why: '`evicted_keys` is 0, memory is 3.12 GB of 8 GB, latency samples average 0.19 ms, the slow log is empty and the host runs at 5 to 9% CPU. In the trace the Redis `GET` takes 1 ms. The keys disappear because their TTL ran out (`expired_keys`), not because of eviction.',
    },
    {
      id: 'cron-job',
      statement: 'An hourly batch job (sitemap export or price feed import) overloads the database at the top of the hour.',
      verdict: 'wrong',
      why: 'The jobs start at exactly hh:00:00. The spikes drift later every cycle: the unpaged ones at 06:59:50 and 07:59:56 even started before the jobs, and the paged ones start between 35 and 150 seconds past the hour. The sitemap export reads from the replica. The statement log shows the primary busy with 711 executions of the listing statement issued by `catalog_app`, not with job queries.',
    },
    {
      id: 'db-undersized',
      statement: 'The listing query regressed or the PostgreSQL primary is too small for midday traffic.',
      verdict: 'wrong',
      why: 'Outside the spikes the primary runs the same statement about seven times per second in 0.39 to 0.52 s at 22% CPU. It becomes slow only when 240 copies run concurrently on 16 vCPUs. Traffic at 12:30 is the same as at 12:02, and the database is idle then.',
    },
    {
      id: 'traffic-burst',
      statement: 'A burst of traffic (crawler, push notification, scheduled client refresh) hits the API every hour.',
      verdict: 'wrong',
      why: 'The gateway request rate is flat through every spike (1,420 requests per second before and during the 13:02 spike). What rises is the number of database queries per request, because the cache hit ratio falls from 99.2% to about 39%.',
    },
  ],

  mitigations: [
    {
      id: 'stopgap-refresher',
      text: 'Before 14:03, start a temporary job that recomputes the 40 hottest listings one after another every 30 minutes and rewrites their keys',
      effect: 'resolves',
      why: 'Proactive refresh by hand. The hot keys are rewritten by a single sequential writer before they can expire under load, so no request ever misses on them. It needs about 40 x 0.44 s of database time per run. It is a stopgap: the list of hot keys is hard-coded and the unprotected read path is still there.',
      consequence:
        'The job runs at 13:40 and every 30 minutes after that, rewriting the 40 hot keys one after another in 17.6 s per run on one connection; database CPU rises from 22% to 28% while it runs. At 14:03:09 none of the hot keys expires, the hit ratio stays at 99.2% and the listing endpoint keeps its normal latency. Cold keys still expire and load one at a time as before.',
      evidence: ['after-refresher'],
    },
    {
      id: 'spread-ttl',
      text: 'Run a one-off script that sets a random TTL between 30 and 60 minutes (`EXPIRE`) on every listing key',
      effect: 'reduces',
      why: 'Desynchronises the family, so the next expiries are spread over half an hour instead of three seconds. Each hot key still stampedes alone when it expires (about 40 duplicate queries for the hottest one), which the database absorbs, as it did before today. The next cache flush lines everything up again.',
      consequence:
        'The script sets a random TTL between 30 and 60 minutes on every listing key at 13:25. From 13:55 the hot keys expire one at a time: the hottest causes about 40 duplicate loads and a 10-second window at 33% database CPU, and no 5xx responses appear. The keys are written back with the fixed one-hour TTL, so they stay spread until the next cold start.',
      evidence: ['after-spread-ttl'],
    },
    {
      id: 'raise-ttl',
      text: 'Raise the listing TTL from 1 hour to 6 hours',
      effect: 'neutral',
      why: 'It only takes effect when a key is next written, so the 14:03 spike happens anyway. Afterwards the same outage arrives every six hours instead of every hour, with prices and stock up to six hours stale in between. The cliff moves; it does not go away.',
      consequence:
        'The new TTL applies only when a key is next written. At 14:03:09 the hot keys expire as predicted and the spike repeats with the same shape; the duplicates then write the keys with a six-hour TTL, so the next synchronised expiry is due at 20:03:48. Listing pages now show prices up to six hours old, and the share of listing views with at least one outdated price roughly doubles.',
      evidence: ['after-raise-ttl'],
    },
    {
      id: 'scale-redis',
      text: 'Scale Redis up or add read replicas',
      effect: 'neutral',
      why: 'Redis is not saturated in any dimension. A miss is a miss on any node size, and replicas serve the same expired keys.',
      consequence:
        'Read replicas are added online and the client starts reading from them. Redis latency was already below a millisecond and stays there. At 14:03:09 the hot keys expire on the primary and the replicas alike, and the spike repeats unchanged.',
    },
    {
      id: 'flush-cache',
      text: 'Flush the listing keys to "reset" the cache',
      effect: 'harmful',
      why: 'This triggers the stampede immediately, at peak traffic, for every listing key instead of the 40 hot ones, and gives all of them the same expiry again. It reproduces the 05:59 event that started the problem, under several times the load.',
      consequence:
        'All listing keys disappear at once at peak traffic. Every listing request misses, the connection pools fill within a second, and the database stays at 100% CPU for several minutes while thousands of distinct pages are rebuilt, with 5xx responses on every endpoint of catalog-api. The rebuilt keys again share one expiry time.',
    },
    {
      id: 'scale-pods',
      text: 'Scale catalog-api from 8 to 16 pods',
      effect: 'harmful',
      why: 'Doubles the connection pools to 480 and the request threads to 3,200. During the next expiry twice as many identical queries reach a database that already needs 13 seconds for 240 of them, so the spike lasts longer and more requests hit the 30-second pool timeout.',
      consequence:
        'The deployment scales to 16 pods with 480 pooled connections. At 14:03:09 twice as many identical statements start at once and each batch takes about 26 seconds. More requests give up after 30 seconds waiting for a connection, and the hot keys are rewritten 52 seconds after the expiry, which moves the next spike to 15:04:01.',
      evidence: ['after-scale-pods'],
    },
  ],

  fixes: [
    {
      id: 'single-flight-swr',
      text: 'Coalesce loads per key (in-process single-flight plus a short Redis lock) and serve the stale value while one caller refreshes it',
      quality: 'root',
      why: 'One recompute per key, whatever the concurrency. Store a soft expiry inside the value and a longer hard TTL on the key: after the soft expiry the first caller takes a `SET key NX PX` lock and refreshes, everyone else keeps getting the previous page. Waiters re-read the cache instead of querying. Expiry then costs one 440 ms query per key and no user-visible latency.',
    },
    {
      id: 'ttl-jitter',
      text: 'Add random jitter to the TTL (for example 60 minutes plus or minus 10%)',
      quality: 'defense',
      why: 'Keeps keys that were written together from expiring together, so a cold start no longer creates an hourly cliff. It does nothing for a single hot key: the busiest listing still sends about 40 concurrent duplicate queries each time it expires.',
    },
    {
      id: 'refresh-ahead',
      text: 'Refresh hot listings ahead of expiry from a background worker, driven by observed request rates',
      quality: 'defense',
      why: 'Popular keys never expire under load, and the recompute happens off the request path at a controlled rate. It needs a notion of "hot", and the request path still has to be safe for everything the refresher does not cover. A variant without a separate worker is probabilistic early refresh (XFetch, from the Vattani et al. paper in the references): each reader recomputes early with a probability that rises as expiry approaches and with the cost of the recompute, so usually one caller refreshes before the key expires.',
    },
    {
      id: 'bulkhead',
      text: 'Bound the concurrency of the listing query and give it a statement timeout, separate from the connections used by other endpoints',
      quality: 'defense',
      why: 'Limits the blast radius of any expensive query. During the spikes `GET /products/{id}` failed only because listing queries held all 30 connections of each pod. A bulkhead of, say, 8 listing loads per pod keeps the rest of the API alive.',
    },
    {
      id: 'bigger-db',
      text: 'Move the PostgreSQL primary to an instance with twice the vCPUs',
      quality: 'cosmetic',
      why: 'Halves the duration of each spike at twice the cost and still runs hundreds of identical queries. It also hides the defect until traffic grows by the same factor.',
    },
    {
      id: 'no-ttl-mass-delete',
      text: 'Remove the TTL and have the price feed job delete all listing keys (`KEYS listing:*`, then `DEL`) whenever prices change',
      quality: 'harmful',
      why: '`KEYS` scans the whole keyspace on the single command thread and blocks every other client while it runs. The mass delete then removes all listings in the same instant, hot ones included, which is the synchronised expiry of today made permanent and scheduled for every feed run.',
    },
  ],

  notesRubric: [
    { id: 'mechanism', text: 'Explains the stampede: simultaneous expiry of hot keys plus cache-aside without load coalescing gives hundreds of identical concurrent queries', weight: 3, level: 'must' },
    { id: 'redis-healthy', text: 'States that Redis and the database are healthy components and cites the evidence (no evictions, sub-millisecond latency, 22% CPU between spikes)', weight: 2, level: 'must' },
    { id: 'trigger-vs-cause', text: 'Separates the trigger (cache emptied at 05:59, hot keys synchronised) from the cause (unprotected read path, fixed TTL)', weight: 2, level: 'senior' },
    { id: 'drift', text: 'Uses the drift of the spike times to rule out a scheduled job: the period is the TTL plus the recompute time, not a wall-clock schedule', weight: 2, level: 'senior' },
    { id: 'blast-radius', text: 'Explains why unrelated endpoints failed (shared connection pool and request threads) and why spikes grew during the morning (traffic)', weight: 1, level: 'senior' },
    { id: 'layered-fix', text: 'Proposes single-flight with stale-while-revalidate as the fix and jitter or refresh-ahead as complements, and says why a longer TTL is not a fix', weight: 2, level: 'staff' },
  ],

  debrief: {
    narrative:
      'The read path of `catalog-api` is textbook cache-aside: `GET`, on a miss run the query, `SET` with a fixed TTL of one hour. That is correct for one caller. For a key requested 92 times per second and a query of 440 ms it means that every expiry sends about 40 callers to the database for the same answer. For months nobody noticed, because the hot keys had been written at different times and each expired alone.\n\nAt 05:59:38 a planned Redis upgrade restarted the cache empty. The 40 hottest listings, 61% of listing traffic, were rebuilt within the same seconds and all received a TTL of 3,600 seconds. One hour later they expired together. In the early morning the database absorbed it in 8 seconds. By midday, with more than three times the traffic, about 549 requests per second missed at once: all 240 pooled connections were taken within a second by a few dozen distinct queries, the 16 vCPU primary needed 13 seconds per batch, requests waiting for a connection hit the 30-second HikariCP timeout, and every endpoint of the service failed, including product details that never touch a listing.\n\nTwo details made it self-perpetuating. Requests that waited for a connection did not re-check the cache, so three full batches of duplicate queries ran although the first had already produced the answer. And each duplicate executed its own `SET`, restarting the TTL, so the hot keys stayed aligned on the moment the last duplicate finished. That is why each spike began one hour plus roughly one stampede after the previous one (10:00:35, 11:01:10, 12:01:49, 13:02:30) instead of exactly on the hour, and why the key TTLs at 13:20 predict the next spike at 14:03:09.\n\nRedis did nothing wrong. It expired keys when it was told to.',
    idealPath: ['deploys', 'periodicity', 'db-queries', 'key-ttl', 'read-code'],
    prevention:
      '- Treat a cache miss on a hot key as a concurrency problem: one loader per key (single-flight in the process, a short lock across processes), and waiters re-read the cache.\n- Prefer serving stale data during a refresh over making users wait: soft expiry in the value, hard TTL on the key.\n- Never give a family of keys the same expiry. Add jitter to every TTL and warm caches gradually after a restart or a key-format change.\n- Refresh the hottest entries ahead of expiry, off the request path.\n- Bulkhead expensive queries so that a miss storm on one endpoint cannot take the connection pool from the others.\n- Alert on cache hit ratio and on the number of concurrent executions of the same statement, and include "cache restarted cold" in the maintenance runbook as a risk, not as a non-event.',
    interviewAngle:
      'Interviewers look for three things here. First, that you resist the component that hurts (the database) and the component in the title (Redis) and ask why identical work is being done hundreds of times. Second, that you can explain the periodicity precisely, including why it is not a cron job. Third, that your fix addresses concurrency rather than timing: a longer TTL or a bigger database moves the cliff, jitter spreads a family of keys but does not protect one hot key, and only load coalescing with stale-while-revalidate removes the stampede. Strong candidates also mention the trade-off they are making: users may see data that is a few seconds older than the TTL promises.',
  },

  references: [
    { title: 'Redis documentation: EXPIRE', url: 'https://redis.io/docs/latest/commands/expire/', kind: 'official' },
    { title: 'Redis documentation: INFO', url: 'https://redis.io/docs/latest/commands/info/', kind: 'official' },
    { title: 'RFC 5861: HTTP Cache-Control Extensions for Stale Content (stale-while-revalidate)', url: 'https://www.rfc-editor.org/rfc/rfc5861', kind: 'spec' },
    { title: 'Vattani, Chierichetti, Lowenstein: Optimal Probabilistic Cache Stampede Prevention', kind: 'paper', locator: 'Proceedings of the VLDB Endowment, volume 8, issue 8 (2015)' },
    { title: 'Caffeine wiki: Refresh', url: 'https://github.com/ben-manes/caffeine/wiki/Refresh', kind: 'official' },
  ],
  lab: {
    startingHypotheses: [
      'Redis is overloaded or slow at peak and the API waits on it.',
      'An hourly batch job overloads the database at the top of the hour.',
      'The listing query regressed or the database is too small for midday traffic.',
      'Cached keys expire together and the misses overload the database.',
      'A burst of client traffic arrives every hour.',
    ],
    misleading: [
      {
        exhibit: 'apm-insight',
        explanation:
          'The insight blames Redis with high confidence. Every listing request calls Redis, so every slow listing trace contains a Redis span; and the "error-like" nil replies are cache misses, which Redis returns correctly in 0.4 ms. The time goes to waiting for a database connection and to a statement that takes 12.9 s instead of 0.44 s.',
      },
      {
        exhibit: 'db-cache-series',
        explanation:
          'Database CPU at 100% looks like an undersized or regressed database. It saturates only during the spikes, while the gateway request rate is flat and the cache hit ratio collapses at the same moments; between spikes the primary runs at about 22%. The load is generated inside the system by cache misses.',
      },
      {
        exhibit: 'cron-jobs',
        explanation:
          'Two jobs start on the hour, which matches an hourly symptom. The spikes drift later every cycle: the first two (06:59:50 and 07:59:56) started before the jobs, and the paged spikes start 35 to 150 seconds past the hour, the sitemap export reads from the replica, and the price feed adds about 2 points of CPU.',
      },
    ],
    recovery: {
      signals:
        'Watch through the next predicted expiry of the hot keys (14:03:09) and at least two more hours: listing p99 and the 5xx rate; the listing cache hit ratio, which should stay near 99% through each predicted expiry; the number of concurrent executions of statement S_7, which should stay in single digits instead of 240; HikariCP pending threads at zero; and database CPU near its 22% baseline. Include a cold start (Redis restart or failover) in the verification of the permanent fix, because a fix that only works once keys are spread has not been tested.',
      rootCause:
        'The refresher, the spread TTL and a longer TTL change when keys expire, not what happens when a hot key misses. The read path still lets every concurrent miss run the same query, and the next cold start or newly popular key lines them up again. The root cause is removed only by coalescing loads per key (single-flight in the process, a short Redis lock across pods) and serving the stale value while one caller refreshes, complemented by TTL jitter or probabilistic early refresh and a bulkhead on the listing query.',
    },
    rubric: {
      evidence: [
        {
          id: 'lab-db-vs-traffic',
          text: 'Shows that database load rises while incoming traffic is flat, with database CPU, cache hit ratio and gateway request rate on one timeline',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-identical-queries',
          text: 'Uses the statement log to show hundreds of copies of one statement with few distinct parameter sets',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-ttl-alignment',
          text: 'Reads the remaining TTL of hot and cold keys and predicts the next spike from it',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lab-redis-direct',
          text: 'Checks Redis directly (latency sampling, slow log, evictions) before blaming or clearing it',
          weight: 1,
          level: 'senior',
        },
      ],
      reasoning: [
        {
          id: 'lab-stampede-mechanism',
          text: 'Explains the stampede: synchronised expiry of hot keys plus cache-aside without coalescing turns one miss per key into hundreds of identical queries',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-redis-not-slow',
          text: 'Explains why "Redis is slow" is wrong: nil replies are misses, Redis answers in under a millisecond, and the time goes to waiting for database connections',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-drift',
          text: 'Uses the drift of the spike start times (one TTL plus about 39 s) to rule out an hourly schedule',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lab-ttl-tradeoff',
          text: 'Explains that a longer TTL trades how often the outage happens for staler prices and does not remove the cliff',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lab-shared-pool',
          text: 'Explains why product details failed too: listing loads held every pooled connection and request thread',
          weight: 1,
          level: 'staff',
        },
      ],
      recovery: [
        {
          id: 'lab-before-next-expiry',
          text: 'Acts before the predicted next expiry (14:03:09) with a mitigation that keeps hot keys from expiring under load',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-verify-through-expiry',
          text: 'Verifies recovery through at least one predicted expiry, with hit ratio, concurrent executions of the statement and pool waiters, not a quiet minute',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-reject-flush-scale',
          text: 'Rejects flushing the cache and scaling the API out, with the reason for each',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lab-cold-start-test',
          text: 'Requires the permanent fix to be tested from an empty cache at peak traffic',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    postmortem: {
      contributing:
        '- The listing read path was plain cache-aside: no single-flight, no stale-while-revalidate, and waiting requests did not re-check the cache.\n- A fixed one-hour TTL without jitter let keys written together expire together, and every duplicate write restarted the TTL, which kept them aligned.\n- The Redis patch upgrade restarted the cache empty at 05:59:38, and the runbook treated a cold cache as a non-event.\n- Listing loads shared the connection pool and request threads with every other endpoint, so the stampede took product details down too.\n- Three self-resolving alerts were closed as transient.',
      detection:
        'The spikes at 06:59, 07:59 and 09:00 stayed below the alert threshold. The alerts at 10:01, 11:01 and 12:02 resolved themselves within two minutes, so the incident was declared at 13:03, at the fourth page and the seventh spike. An alert on the listing cache hit ratio or on concurrent executions of one statement would have fired at 06:59, and the drift of the spikes was visible in the alert history.',
      actions:
        '- Coalesce listing loads per key (single-flight plus a short Redis lock) and serve stale values while one caller refreshes.\n- Add TTL jitter, and probabilistic early refresh or a refresher for the hottest keys.\n- Bulkhead the listing query: bounded concurrency and a statement timeout on its own connections.\n- Alert on the listing hit ratio and on concurrent executions of the same statement; treat repeated self-resolving alerts as a pattern.\n- Add "cache restarts empty" to the maintenance runbook with a warm-up plan, and test the read path from an empty cache at peak load.',
    },
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'b5bc84e2c49596cb',
    limitations:
      'Enrichment (P7B.3) reviewed by an independent model against Redis INFO docs and the XFetch paper; numbers derived from one deterministic model, not a live run; consistency script rerun; findings applied and re-reviewed. The gateway share of 5xx is bounded, not modelled. No human review.',
  },
})
