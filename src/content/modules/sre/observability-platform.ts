import { code, defineQuestions } from '@/content/define'

/**
 * Part 7E: instrumentation, telemetry pipelines and their configuration. Exhibits are constructed for the
 * questions and say so; nothing here was captured from a running system.
 */
export default defineQuestions('sre', 'observability', [
  {
    id: 'sre-observability-012',
    tags: ['prometheus', 'instrumentation', 'cardinality', 'histograms', 'python'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Instrumenting a shop service with prometheus_client',
    prompt:
      'This module records the metrics of `shop`, a Python web service, with the official `prometheus_client` library. The web framework calls `request_finished` after every request: `route` is the matched route template, such as `/orders/{id}`, or `unmatched` for a 404; `path` is the raw request path, such as `/orders/81723`. The framework rejects unknown HTTP methods before routing.\n\nThe service has two objectives: 99% of requests succeed, and 95% of requests complete within **250 ms**. The latency indicator will be computed as the share of requests that took 250 ms or less.\n\nTwo lines will cause trouble in production. Select **both**.',
    snippet: {
      language: 'python',
      code: code`
        from prometheus_client import Counter, Gauge, Histogram

        BUCKETS = (0.01, 0.025, 0.05, 0.1, 0.5, 1.0, 2.5, 5.0)

        REQUEST_SECONDS = Histogram(
            'shop_request_duration_seconds', 'Time to answer an HTTP request.',
            ['route', 'method', 'code'], buckets=BUCKETS)
        INFLIGHT = Gauge('shop_inflight_requests', 'Requests being handled now.')
        PAYMENT_ERRORS = Counter(
            'shop_payment_errors_total', 'Failed calls to the payment provider.', ['reason'])


        def request_started() -> None:
            INFLIGHT.inc()


        def request_finished(route: str, path: str, method: str, status: int, seconds: float) -> None:
            INFLIGHT.dec()
            REQUEST_SECONDS.labels(route=path, method=method, code=str(status)).observe(seconds)


        def payment_failed(exc: Exception) -> None:
            PAYMENT_ERRORS.labels(reason=type(exc).__name__).inc()
      `,
    },
    answer: [3, 19],
    lineNotes: {
      '7': 'These label names are fine as long as their values are bounded: route templates, a handful of methods and the status codes the service returns.',
      '8': 'A gauge is the right type for requests in flight: the value goes up and down, and Prometheus reads it as it is, without `rate()`.',
      '23': 'The exception class name is bounded by the code: there are only as many values as exception types the client can raise. It would be unbounded if it used the exception message, which often contains ids.',
    },
    explanation:
      '**Line 19: the raw path as a label value.** Prometheus stores one time series per distinct combination of label values. Passing `path` instead of `route` gives every order id its own series: `/orders/81723` and `/orders/81724` are different values. A histogram multiplies that by every bucket plus `_sum` and `_count`, by every method and status code, and by every instance. The Prometheus naming guide warns against labels with unbounded sets of values, such as user ids or e-mail addresses; a raw path is one of them, and so is every random path a scanner tries. The function already receives the template, so the fix is `route=route`.\n\n**Line 3: no boundary at the objective.** A classic histogram only knows how many observations fell at or below each boundary. The share of requests at or below 250 ms needs a `le="0.25"` bucket; with boundaries at 0.1 and 0.5 there is no counter for it. The Prometheus histogram documentation says the ratio query strictly requires a bucket boundary at the threshold and returns no result without one; any estimate has to interpolate between 0.1 and 0.5, and can be wrong by that whole range. Add 0.25, and a few boundaries around it, such as 0.15, 0.25 and 0.4, so that a slowdown near the objective is visible.\n\nThe other lines are sound: a gauge for requests in flight, a counter for failures, and an exception class name as a bounded reason.',
    productionImplications:
      'The raw-path label is the most common way a single release multiplies the memory of a Prometheus server: each new order, and every path a scanner probes, adds a set of series that stays in the head block until it goes stale and in storage until retention ends. Bound labels at the source (templates, an `unmatched` value for 404s), alert on the number of active series of the time-series database, and review label choices like any schema change. Choose bucket boundaries from the objectives and timeouts before the first deployment: changing them later breaks the continuity of every query over the old buckets.',
    misconceptions: [
      {
        claim: 'A label is only a filter, so adding one costs nothing.',
        correction:
          'Every distinct combination of label values is a separate time series with its own memory, index and storage cost, and a histogram multiplies it by its number of buckets.',
      },
      {
        claim: 'Any reasonable set of buckets can answer "what share of requests took under 250 ms".',
        correction:
          'Only a bucket whose upper bound is exactly 0.25 gives that share as a ratio of counters. Without it the ratio query returns nothing, and any estimate has to interpolate between neighbouring boundaries.',
      },
    ],
    modelAnswer:
      'Line nineteen labels the histogram with the raw path instead of the route template, so every order id becomes a new label value, and with the buckets, methods, status codes and instances that is a new set of series per order. The function already gets the template, so it should pass route. Line three is the other problem: the objective is about 250 milliseconds, but there is no boundary at 0.25, so the share of fast requests can only be interpolated between 0.1 and 0.5. I would add 0.25 and a couple of boundaries around it. The gauge for in-flight requests and the exception class name as a reason are fine, because both are bounded.',
    followUps: [
      {
        prompt: 'A scanner sends 50,000 requests to random paths that match no route. With the fix applied, what happens to the series count, and what else would you watch?',
        difficulty: 'intermediate',
        keyPoints: [
          'All unmatched requests share one route value, so the series count does not grow with the paths',
          'The 404 status code adds one code value per route and method that receive it',
          'Watch the active series count of Prometheus and the scrape sample count per target as guard rails',
          'The raw paths, if needed, belong in logs or span attributes, not in metric labels',
        ],
      },
      {
        prompt: 'Why not simply use a summary with a 0.95 quantile instead of choosing buckets?',
        difficulty: 'advanced',
        keyPoints: [
          'A summary computes the quantile inside each process; per-instance quantiles cannot be combined into a fleet quantile',
          'The objective is phrased as a share of requests under a threshold, which a histogram bucket at 0.25 gives exactly and additively',
          'A summary fixes the quantiles at instrumentation time; a histogram can be queried for any quantile later',
          'Native histograms remove most of the boundary choice where the whole pipeline supports them',
        ],
      },
    ],
    prerequisites: ['Prometheus metric types', 'Time series and labels'],
    versions: [
      { tech: 'prometheus_client (Python)', range: '0.x', note: 'Labelled metrics as shown; the client adds the +Inf bucket itself.' },
      { tech: 'Prometheus', range: '2.x and 3.x', note: 'Classic histograms.' },
    ],
    references: [
      { title: 'Prometheus documentation: Metric and label naming', url: 'https://prometheus.io/docs/practices/naming/', kind: 'official' },
      { title: 'Prometheus documentation: Histograms and summaries', url: 'https://prometheus.io/docs/practices/histograms/', kind: 'official' },
      { title: 'Prometheus documentation: Instrumentation', url: 'https://prometheus.io/docs/practices/instrumentation/', kind: 'official' },
    ],
    hints: ['How many different values can each label take?', 'Which bucket boundary would turn the latency objective into a ratio of two counters?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: 'bdc92648bcb08cc6',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'sre-observability-013',
    tags: ['prometheus', 'cardinality', 'histograms', 'estimation'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Series created by one request histogram',
    prompt:
      '`orders` exposes one classic histogram, `orders_request_duration_seconds`, with **11** finite bucket boundaries. Its labels and the values they take are in the table. Prometheus scrapes **4** instances, and adds the `job` and `instance` labels.\n\nAs an upper bound, assume every combination of label values occurs on every instance. How many time series does this one histogram put into Prometheus? Count the `_bucket`, `_sum` and `_count` series; a client library may also expose `_created` series, which you should leave out.',
    exhibits: [
      {
        id: 'labels',
        kind: 'table',
        title: 'Label values of orders_request_duration_seconds (constructed for this question)',
        columns: ['Label', 'Values', 'Count'],
        rows: [
          ['route', '/orders/{id}, /health, unmatched', 3],
          ['method', 'GET, POST', 2],
          ['code', '200, 201, 404, 500, 502', 5],
        ],
      },
    ],
    unit: 'series',
    expected: 1680,
    fullWithinPct: 1,
    partialWithinFactor: 1.2,
    explanation:
      'A classic histogram is a group of counters, repeated for every combination of label values.\n\n- **Per combination:** one `_bucket` series per finite boundary, plus the `le="+Inf"` bucket, plus `_sum` and `_count`: 11 + 1 + 2 = **14** series.\n- **Combinations per instance:** 3 routes × 2 methods × 5 codes = 30.\n- **Instances:** `instance` is a label too, so 4 instances multiply by 4: 30 × 4 = 120 combinations. `job` has one value and multiplies by 1.\n- **Total:** 120 × 14 = **1,680** series.\n\nThe arithmetic shows where cardinality comes from: it is a **product**. Adding one boundary adds 120 series; adding a label with 10 values multiplies everything by 10. Replacing the `route` template by the raw path would turn the factor 3 into the number of distinct paths seen: 5,000 order ids would give 5,000 × 2 × 5 × 4 × 14 = 2.8 million series from this one metric.\n\nCommon slips: forgetting the `+Inf` bucket (1,560), forgetting `_sum` and `_count` (1,440), or forgetting that each instance has its own series (420).',
    productionImplications:
      'Estimate series before shipping a metric, as you would estimate rows before adding a table. In practice not every combination occurs (POST on `/health` is unlikely), so the real number is lower, but the upper bound shows which label would hurt if it grew. The Prometheus instrumentation guide suggests keeping the cardinality of most metrics low and having most metrics without labels; per-entity detail belongs in logs and traces. Watch the active series count of the server, and set a sample limit per scrape so that one misbehaving target cannot exhaust it.',
    misconceptions: [
      {
        claim: 'A histogram is one time series per label combination.',
        correction:
          'A classic histogram is one series per bucket boundary, plus `+Inf`, `_sum` and `_count`, for every label combination. Native histograms store one series per combination, which is one of their advantages.',
      },
      {
        claim: 'Instances do not count, because a dashboard sums them anyway.',
        correction:
          'Prometheus stores what it scrapes. Every instance has its own series; aggregation happens at query time or in recording rules.',
      },
    ],
    modelAnswer:
      'Each label combination gets one series per bucket, so eleven finite boundaries plus the infinity bucket is twelve, plus sum and count makes fourteen. The combinations are three routes times two methods times five codes, thirty per instance, and four instances make a hundred and twenty. A hundred and twenty times fourteen is one thousand six hundred and eighty series. The point is that cardinality is a product: if someone swapped the route template for the raw path, the three would become the number of order ids, and this one metric would run into millions of series.',
    followUps: [
      {
        prompt: 'The team wants to know which customers see errors. Someone proposes a `customer_id` label on this histogram. What do you answer?',
        difficulty: 'intermediate',
        keyPoints: [
          'The label multiplies the series by the number of customers seen, and grows as the business grows',
          'Per-customer questions are about individual entities: logs and span attributes answer them',
          'If an aggregate by customer segment is needed, use a small bounded label such as a plan or tier',
          'Analytics stores built for high cardinality fit per-customer reporting better than a metrics database',
        ],
      },
      {
        prompt: 'How would you find, on a running Prometheus, which metric has the most series?',
        difficulty: 'advanced',
        keyPoints: [
          'The TSDB status page of the Prometheus web interface lists the metric names and label pairs with the most series',
          'A query such as `topk(10, count by (__name__) ({__name__=~".+"}))` counts series per metric, at a high query cost',
          'Compare with the scrape sample count of each target to find the instance or job that produces them',
        ],
      },
    ],
    prerequisites: ['Prometheus histograms', 'Labels and time series'],
    versions: [{ tech: 'Prometheus', range: '2.x and 3.x', note: 'Classic histograms; native histograms store one series per label combination.' }],
    references: [
      { title: 'Prometheus documentation: Metric types (histogram)', url: 'https://prometheus.io/docs/concepts/metric_types/', kind: 'official' },
      { title: 'Prometheus documentation: Instrumentation (use labels, do not overuse labels)', url: 'https://prometheus.io/docs/practices/instrumentation/', kind: 'official' },
      { title: 'Prometheus documentation: Metric and label naming', url: 'https://prometheus.io/docs/practices/naming/', kind: 'official' },
    ],
    hints: ['How many series does one label combination of a classic histogram produce?', 'Is `instance` a label?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '11f63f5cf5ed1b32',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'sre-observability-014',
    tags: ['prometheus', 'histograms', 'percentiles', 'histogram-quantile', 'aggregation'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'A fleet p95 from the buckets of two instances',
    prompt:
      '`orders` runs two instances. The table gives, for each bucket of `orders_request_duration_seconds`, the value of `rate(orders_request_duration_seconds_bucket[5m])` on each instance, in observations per second. Buckets are cumulative.\n\nCompute the value that\n\n```\nhistogram_quantile(0.95, sum by (le) (rate(orders_request_duration_seconds_bucket[5m])))\n```\n\nreturns, in milliseconds.',
    exhibits: [
      {
        id: 'buckets',
        kind: 'table',
        title: 'Bucket rates per instance (illustrative values, constructed for this question)',
        columns: ['le (seconds)', 'Instance a (per s)', 'Instance b (per s)'],
        rows: [
          ['0.05', 590, 10],
          ['0.1', 790, 30],
          ['0.25', 880, 50],
          ['0.4', 895, 75],
          ['1', 900, 95],
          ['+Inf', 900, 100],
        ],
      },
    ],
    unit: 'ms',
    expected: 325,
    fullWithinPct: 2,
    partialWithinFactor: 1.1,
    explanation:
      '**Sum first.** `sum by (le)` adds the two instances bucket by bucket: 600, 820, 930, 970, 995 and 1,000 per second. The `+Inf` bucket, 1,000, is the total rate.\n\n**Find the rank.** The 0.95 quantile is the observation at rank 0.95 × 1,000 = 950.\n\n**Find the bucket.** 930 observations are at or below 0.25 s and 970 at or below 0.4 s, so rank 950 lies in the bucket from 0.25 to 0.4 s, which holds 40 observations.\n\n**Interpolate.** For classic histograms `histogram_quantile` assumes the observations are spread evenly inside the bucket. Rank 950 is 20 of the 40 observations into it, halfway: 0.25 + 0.5 × (0.4 − 0.25) = 0.325 s = **325 ms**.\n\nThe true p95 is somewhere between 250 and 400 ms; 325 ms is the estimate the query returns.\n\nTwo tempting shortcuts give other numbers. Instance a alone has its p95 at rank 855, between 790 and 880, so 0.1 + (65 / 90) × 0.15 ≈ 208 ms; instance b has it at rank 95, between 75 and 95, which is the top of its 0.4 to 1 s bucket, 1,000 ms. Their mean is about 604 ms; weighted by traffic, (0.9 × 208) + (0.1 × 1,000) ≈ 288 ms. Neither is the fleet p95: percentiles cannot be averaged, weighted or not.',
    productionImplications:
      'This is the calculation behind every latency panel that uses `histogram_quantile`. Two practical lessons follow. Sum the buckets across instances before computing the quantile, never the quantiles afterwards. And read the estimate with its bucket in mind: here the answer could be off by tens of milliseconds, which matters when the objective is 250 ms. For the objective itself, the share of requests at or below 0.25 s is exact: 930 / 1,000 = 93%, below a 95% target, with no interpolation involved.',
    misconceptions: [
      {
        claim: 'The fleet p95 is the traffic-weighted mean of the per-instance p95 values.',
        correction:
          'A percentile is a rank in the combined distribution. Only the summed buckets (or the raw observations) contain that distribution; any mean of percentiles, weighted or not, is a different number.',
      },
      {
        claim: '`histogram_quantile` returns the latency of a real request.',
        correction:
          'It returns an interpolated value inside the bucket that holds the rank. The real requests at that rank could have taken anything between the bucket boundaries.',
      },
    ],
    modelAnswer:
      'I add the two instances bucket by bucket first, which gives 600, 820, 930, 970, 995 and 1,000 per second. The 95th percentile is rank 950. That falls between 930 at 0.25 seconds and 970 at 0.4 seconds, halfway through a bucket of 40, so linear interpolation gives 0.25 plus half of 0.15, which is 325 milliseconds. Averaging the per-instance p95s would give about 600, and weighting them about 290, and both are wrong. I would also say that the objective is better read as the share under 250 milliseconds, which is exactly 93% here because 0.25 is a boundary.',
    followUps: [
      {
        prompt: 'Why can you sum buckets across instances but not the quantiles of a summary?',
        difficulty: 'intermediate',
        keyPoints: [
          'Buckets are counters of observations at or below a boundary, and counts from different processes add up',
          'A summary exports only the computed quantile of each process, which has thrown the distribution away',
          'The Prometheus documentation says averaging summary quantiles yields statistically meaningless values',
        ],
      },
      {
        prompt: 'The largest finite boundary were 0.4 s, and 6% of requests took longer. What would the same query return, and why is that dangerous?',
        difficulty: 'advanced',
        keyPoints: [
          'The rank would fall into the +Inf bucket',
          'Prometheus then returns the upper bound of the second highest bucket, 0.4 s, whatever the real latency',
          'A panel pinned at the top boundary understates an outage',
          'Put boundaries above the objective and at or above the client timeouts',
        ],
      },
    ],
    prerequisites: ['Percentiles', 'Cumulative histogram buckets'],
    versions: [{ tech: 'Prometheus', range: '2.x and 3.x', note: 'Classic histograms, linear interpolation within the bucket.' }],
    references: [
      { title: 'Prometheus documentation: Query functions (histogram_quantile)', url: 'https://prometheus.io/docs/prometheus/latest/querying/functions/', kind: 'official' },
      { title: 'Prometheus documentation: Histograms and summaries', url: 'https://prometheus.io/docs/practices/histograms/', kind: 'official' },
    ],
    hints: ['Add the two columns first.', 'Rank 950: which two cumulative counts surround it?'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '9f3b2ea8c5de2dd3',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'sre-observability-015',
    tags: ['opentelemetry', 'collector', 'personal-data', 'memory-limiter', 'pipelines'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'An OpenTelemetry Collector configuration for traces and logs',
    prompt:
      'The services of a shop send traces and logs over OTLP to this OpenTelemetry Collector. Both put the customer\'s e-mail address into the attribute `customer.email` on some spans and some log records.\n\nThe platform team\'s requirements:\n\n- no e-mail address reaches the backend;\n- under a burst of telemetry, the Collector sheds load early instead of running out of memory.\n\nTwo lines break a requirement. Select **both**.',
    snippet: {
      language: 'yaml',
      code: code`
        receivers:
          otlp:
            protocols:
              http:
                endpoint: 0.0.0.0:4318

        processors:
          memory_limiter:
            check_interval: 1s
            limit_percentage: 80
            spike_limit_percentage: 20
          attributes/strip-personal-data:
            actions:
              - key: customer.email
                action: delete
          batch:
            timeout: 1s

        exporters:
          otlphttp/backend:
            endpoint: https://telemetry.example.internal:4318

        service:
          pipelines:
            traces:
              receivers: [otlp]
              processors: [memory_limiter, batch]
              exporters: [otlphttp/backend]
            logs:
              receivers: [otlp]
              processors: [batch, attributes/strip-personal-data, memory_limiter]
              exporters: [otlphttp/backend]
      `,
    },
    answer: [27, 31],
    lineNotes: {
      '5': 'Listening on all interfaces is normal inside a container so that other containers can reach the receiver; exposure is controlled by the network and the published ports.',
      '15': '`delete` is the right action for data that must not leave the Collector. `hash` would keep a value that can be guessed back from a small or predictable input.',
      '10': 'A percentage limit is computed from the memory available to the process (on Linux with cgroups); `limit_mib` is the fixed alternative. Either is valid here.',
    },
    explanation:
      'A Collector component does nothing until a pipeline in the `service` section lists it, and processors run in the order the pipeline lists them.\n\n**Line 27: the traces pipeline never strips the e-mail.** `attributes/strip-personal-data` is configured under `processors`, but the traces pipeline lists only `memory_limiter` and `batch`. The Collector documentation is explicit that a component configured but not used in the `service` section is not enabled. Spans therefore reach the backend with `customer.email` intact. The log pipeline does strip it, which makes the mistake easy to miss in a review.\n\n**Line 31: the memory limiter comes last in the logs pipeline.** The `memory_limiter` processor refuses data when memory passes its soft limit and returns a non-permanent error to the component before it, so that well-behaved senders back off and retry. Its own README calls the first position the best practice, and the Collector\'s processor README says it must be first so that it can shed load before other processors accumulate data. Placed after `batch`, it can only refuse data that the batch processor has already accepted and buffered, so the burst has already used the memory.\n\nThe corrected pipelines list `[memory_limiter, attributes/strip-personal-data, batch]` for both signals: shed load first, remove data that must not be exported, then batch.\n\nTwo current notes: the attributes processor README says it has been superseded by the transform processor, and Collector v0.167.0 deprecated the batch processor in favour of batching inside the exporter (`sending_queue.batch`) or the `queue_batch` processor; existing pipelines keep working and log a migration warning at start-up. The order of concerns stays the same.',
    productionImplications:
      'Personal data in telemetry is a data protection problem: traces and logs are copied, retained and searched by many people. Remove it as close to the source as possible (do not set the attribute at all), and keep a Collector processor as the guard rail for what libraries and other teams send. Test the guard rail: send a span with the attribute through the real pipeline and assert that the backend does not have it. For memory, run the limiter first, size the Collector\'s memory for bursts, and monitor refused and dropped telemetry, because a refusing Collector loses data permanently when a sender does not retry.',
    misconceptions: [
      {
        claim: 'Defining a processor under `processors:` applies it to all telemetry.',
        correction:
          'Only components listed in a pipeline under `service` are enabled, and each pipeline lists its own processors.',
      },
      {
        claim: 'The position of the memory limiter in the pipeline does not matter, because it watches the memory of the whole process.',
        correction:
          'It refuses data at the point where it sits. Placed after a buffering processor, the data it could have refused is already held in memory.',
      },
      {
        claim: 'Hashing an e-mail address in telemetry makes it anonymous.',
        correction:
          'A hash of a predictable value can often be reversed by hashing candidates. The OpenTelemetry guidance on sensitive data warns that hashing may not give the anonymisation needed; dropping the value is safer.',
      },
    ],
    modelAnswer:
      'Line twenty-seven is the leak: the strip processor is defined, but the traces pipeline does not list it, and an unlisted component is simply not enabled, so spans go to the backend with the e-mail address. Line thirty-one has the right processors in the wrong order: the memory limiter should be first, so it can refuse data before the batch processor has buffered it. I would use memory limiter, then the attribute deletion, then batch, in both pipelines, and add a test that sends a span with the attribute and checks the backend never stores it.',
    followUps: [
      {
        prompt: 'A team logs the e-mail address inside the log message text instead of as an attribute. Does this configuration remove it?',
        difficulty: 'advanced',
        keyPoints: [
          'No: the attributes processor acts on attributes, and the message body is not an attribute',
          'A transform processor with a pattern can rewrite the body, but pattern matching misses variants',
          'The real fix is at the source: do not log the address; log a customer id instead',
          'A redaction approach that keeps only allowed attributes fails closed for new attributes',
        ],
      },
      {
        prompt: 'The Collector refuses data during a burst. Which data is lost, and how would you know?',
        difficulty: 'expert',
        keyPoints: [
          'Refusal is a retryable error to the sender; senders that retry, such as OTLP exporters with retries, resend later',
          'Senders without retry, or with full queues, drop the data permanently',
          'Watch the Collector\'s own metrics for refused and failed telemetry, and the senders\' dropped-span counts',
          'Size memory for bursts, and scale out the Collector tier rather than raising the limit to the container\'s full memory',
        ],
      },
    ],
    prerequisites: ['OpenTelemetry Collector components', 'Personal data in telemetry'],
    versions: [
      {
        tech: 'OpenTelemetry Collector',
        range: 'contrib 0.167.0',
        note: 'The release the Academy lab pins. The batch processor is deprecated as of this release (v0.167.0 of the core Collector); it still works, and exporter batching replaces it.',
      },
    ],
    references: [
      { title: 'OpenTelemetry documentation: Collector configuration', url: 'https://opentelemetry.io/docs/collector/configuration/', kind: 'official' },
      { title: 'OpenTelemetry Collector: memory limiter processor README', url: 'https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/README.md', kind: 'official' },
      { title: 'OpenTelemetry Collector: processors README (recommended order)', url: 'https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/README.md', kind: 'official' },
      { title: 'OpenTelemetry Collector contrib: attributes processor README', url: 'https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/attributesprocessor/README.md', kind: 'official' },
      { title: 'OpenTelemetry documentation: Handling sensitive data', url: 'https://opentelemetry.io/docs/security/handling-sensitive-data/', kind: 'official' },
    ],
    hints: ['Compare the processors each pipeline lists with those that are defined.', 'Which processor has to act before anything else holds the data?'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '8af6638ac510fcfb',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'sre-observability-016',
    tags: ['prometheus', 'promql', 'recording-rules', 'percentiles', 'missing-series'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Recording rules for the catalog service',
    prompt:
      '`catalog` runs six instances. Its histogram `catalog_request_duration_seconds` has the labels `route`, `method` and `code`, and the client library creates a label combination only when the first request with those values is observed.\n\nThe team\'s requirements for these rules:\n\n- the error ratio is **0**, not missing, when nothing has failed, because the dashboard and the alert rules downstream read it;\n- the p95 rules give the latency of the **whole fleet**.\n\nTwo lines do not meet them. Select **both**.',
    snippet: {
      language: 'yaml',
      code: code`
        groups:
          - name: catalog-recording
            rules:
              - record: job:catalog_requests:rate5m
                expr: sum by (job) (rate(catalog_request_duration_seconds_count{job="catalog"}[5m]))
              - record: catalog:request_errors_per_requests:ratio_rate5m
                expr: |
                  sum(rate(catalog_request_duration_seconds_count{job="catalog", code=~"5.."}[5m]))
                  /
                  sum(rate(catalog_request_duration_seconds_count{job="catalog"}[5m]))
              - record: job:catalog_request_duration_seconds:p95_5m
                expr: avg by (job) (histogram_quantile(0.95, rate(catalog_request_duration_seconds_bucket{job="catalog"}[5m])))
              - record: route:catalog_request_duration_seconds:p95_5m
                expr: histogram_quantile(0.95, sum by (le, route) (rate(catalog_request_duration_seconds_bucket{job="catalog"}[5m])))
      `,
    },
    answer: [8, 12],
    lineNotes: {
      '5': 'Correct order: `rate()` on each raw series first, so counter resets are handled, then `sum`.',
      '10': 'The denominator exists as soon as any request has been observed, so it is not the problem.',
      '14': 'The correct pattern: rate per bucket series, sum by `le` and `route` across instances, then the quantile.',
    },
    explanation:
      '**Line 8: the numerator can be empty.** A series exists only once the client has observed something with its label values. Until one of the instances has returned a 5xx since it started, there is no series whose `code` matches `5..`, the selector matches nothing, and `sum()` of an empty vector is an empty vector, not 0. Dividing an empty vector by anything gives an empty result, so the recording rule writes no sample: the dashboard shows "No data", which looks the same as a broken scrape, and anything that reads the ratio over time sees gaps instead of zeros. The Prometheus instrumentation guide calls series that only appear after an event hard to deal with. The fix is a default:\n\n```\n(sum(rate(catalog_request_duration_seconds_count{job="catalog", code=~"5.."}[5m])) or vector(0))\n/\nsum(rate(catalog_request_duration_seconds_count{job="catalog"}[5m]))\n```\n\n`or` keeps the left side when it has a value and adds the elements of `vector(0)` otherwise. This works because `sum()` without `by` has no labels, like `vector(0)`. With `sum by (job)`, `vector(0)` would have no `job` label, the division would match nothing, and the result would still be empty.\n\n**Line 12: an average of per-instance percentiles.** Without `sum by (le)`, `histogram_quantile` runs on each instance\'s buckets separately and returns one p95 per instance and label combination; `avg by (job)` then averages them. A percentile is a rank in a distribution, and the mean of six per-instance p95 values is not the p95 of anything, least of all when one instance is slow. Line 14 shows the right pattern.',
    productionImplications:
      'Both mistakes survive testing on a busy staging system: errors exist, so the ratio is never empty, and the instances are equally healthy, so the averaged p95 looks plausible. They show in production at the worst moments: a perfect night shows "No data" and someone suspects the monitoring, and one slow instance is hidden in an average. Write rule unit tests with `promtool test rules` that include a period with no 5xx at all and one slow instance, and assert the values, not only that the rules load.',
    misconceptions: [
      {
        claim: 'A counter that has never been incremented is exported as 0.',
        correction:
          'For a labelled metric, a label combination is usually created only when it is first used. Until then the series does not exist, unless the code initialises it to 0.',
      },
      {
        claim: '`or vector(0)` repairs any empty expression.',
        correction:
          '`vector(0)` has no labels. It only matches the other side of a binary operator when that side has no labels either, so it fits `sum()` and not `sum by (job)`.',
      },
    ],
    modelAnswer:
      'Line eight is the error numerator. Until an instance has returned a 5xx, there is no series with a 5xx code, the sum of nothing is empty, and the ratio is empty instead of zero, so the dashboard says no data. I would add or vector(0) to the numerator, which works here because plain sum has no labels either. Line twelve computes a p95 per instance and averages them, which is not the fleet p95; it has to sum the bucket rates by le first, like line fourteen does per route.',
    followUps: [
      {
        prompt: 'Instead of `or vector(0)`, could the service fix this at the source?',
        difficulty: 'intermediate',
        keyPoints: [
          'Yes: create the expected label combinations at start-up, so the series exist with 0',
          'The Prometheus instrumentation guide recommends exporting a default of 0 for series known in advance',
          'It works for bounded, known values such as a status class, not for every possible combination',
          'Defaults in rules are still useful against restarts and new instances',
        ],
      },
      {
        prompt: 'How would you write a promtool unit test that proves the error ratio is 0 when nothing failed?',
        difficulty: 'advanced',
        keyPoints: [
          'Input series with only 2xx counts that rise steadily, and no 5xx series at all',
          'A promql_expr_test for the recorded ratio at an evaluation time after the rate window has filled',
          'An expected sample with value 0 and the recorded metric name as labels',
          'A second test with some 5xx to check the non-zero case',
        ],
      },
    ],
    prerequisites: ['PromQL aggregation and set operators', 'Prometheus histograms'],
    versions: [{ tech: 'Prometheus', range: '2.x and 3.x' }],
    references: [
      { title: 'Prometheus documentation: Operators (or, vector matching)', url: 'https://prometheus.io/docs/prometheus/latest/querying/operators/', kind: 'official' },
      { title: 'Prometheus documentation: Query functions (histogram_quantile, vector)', url: 'https://prometheus.io/docs/prometheus/latest/querying/functions/', kind: 'official' },
      { title: 'Prometheus documentation: Instrumentation (avoid missing metrics)', url: 'https://prometheus.io/docs/practices/instrumentation/', kind: 'official' },
      { title: 'Prometheus documentation: Histograms and summaries', url: 'https://prometheus.io/docs/practices/histograms/', kind: 'official' },
    ],
    hints: ['What does the 5xx selector match on an instance that has never failed?', 'Where does each rule combine the instances: before or after the quantile?'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '44246d850b07283c',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'sre-observability-017',
    tags: ['tracing', 'context-propagation', 'opentelemetry', 'w3c-trace-context', 'b3'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'One request, two traces',
    prompt:
      '`orders` calls `inventory` over HTTP for every `GET /orders/{id}`. Both services use the OpenTelemetry SDK with auto-instrumentation of their HTTP server and client, and export to the same Collector and tracing backend. In the backend, every order request appears as two traces: one with the spans of `orders`, and one, starting a few milliseconds later, with the spans of `inventory`.\n\nWhich change makes them one trace?',
    exhibits: [
      {
        id: 'trace-orders',
        kind: 'trace',
        title: 'Trace 4bf92f35… (illustrative, constructed for this question)',
        traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
        spans: [
          { id: 'o1', service: 'orders', op: 'GET /orders/{id}', startMs: 0, durMs: 412 },
          { id: 'o2', parent: 'o1', service: 'orders', op: 'GET inventory /stock/{sku}', startMs: 18, durMs: 380, status: 'HTTP 200' },
        ],
      },
      {
        id: 'trace-inventory',
        kind: 'trace',
        title: 'Trace 9e1c07d2… (illustrative, constructed for this question)',
        traceId: '9e1c07d2a65f48b1b0c3e2f4d5a6b7c8',
        spans: [
          { id: 'i1', service: 'inventory', op: 'GET /stock/{sku}', startMs: 0, durMs: 371 },
          { id: 'i2', parent: 'i1', service: 'inventory', op: 'SELECT stock', startMs: 6, durMs: 352 },
        ],
      },
      {
        id: 'env',
        kind: 'table',
        title: 'Tracing settings of the two deployments',
        columns: ['Variable', 'orders', 'inventory'],
        rows: [
          ['OTEL_PROPAGATORS', 'b3', '(not set)'],
          ['OTEL_TRACES_SAMPLER', 'parentbased_always_on', 'parentbased_always_on'],
          ['OTEL_EXPORTER_OTLP_ENDPOINT', 'http://collector:4318', 'http://collector:4318'],
        ],
      },
    ],
    options: [
      {
        id: 'propagators',
        text: 'Give both services the same propagator, for example `tracecontext` on `orders`, or both formats on `inventory` while services migrate.',
        rationale:
          'Correct. `orders` injects only B3 headers. `inventory` uses the default propagators, `tracecontext,baggage`, so it looks for `traceparent`, finds none, and its server span becomes the root of a new trace. Matching the formats lets `inventory` extract the caller\'s context.',
      },
      {
        id: 'groupbytrace',
        text: 'Add a processor to the Collector that groups spans by trace before export, so the spans of one request leave the Collector together.',
        rationale:
          'Grouping only collects spans that already share a trace id. The `inventory` spans carry a different trace id, so no grouping can join them; the relation is lost before the spans are created.',
      },
      {
        id: 'clock',
        text: 'Synchronise the clocks of the two hosts, so that the inventory spans fall inside the time range of the calling span.',
        rationale:
          'Clock skew shifts spans on the time axis of a trace; it never gives a span a different trace id. The backend joins spans by ids, not by timestamps.',
      },
      {
        id: 'sampler',
        text: 'Switch `inventory` to `always_on`, so that its spans are recorded even when the parent decision says otherwise.',
        rationale:
          'Both services already record everything: `parentbased_always_on` follows a sampled parent and samples every root. A sampling setting decides whether spans are recorded, not which trace they join.',
      },
      {
        id: 'batch',
        text: 'Lower the batch timeout of the SDK exporters, so that both services send their spans to the Collector at about the same moment.',
        rationale:
          'When spans arrive does not matter to the backend, which assembles a trace from trace ids and parent span ids whenever the spans come in.',
      },
    ],
    answer: 'propagators',
    explanation:
      'Spans belong to the same trace only because they carry the same trace id and name their parent. Across a process boundary that information travels in request headers: the caller\'s propagator **injects** the context, and the callee\'s propagator **extracts** it.\n\nThe settings table shows the mismatch. `OTEL_PROPAGATORS=b3` on `orders` makes it inject B3 headers only. `inventory` has no setting, so it uses the specification\'s default, `tracecontext,baggage`, which reads the W3C `traceparent` header. The request arrives with a B3 header that `inventory` does not read, there is no `traceparent`, and its server span starts a new trace with a new trace id. The exhibits fit: trace 1 has the client span of `orders` and no child from `inventory`; trace 2 has a root server span in `inventory`.\n\nThe fix is to agree on the format: W3C trace context everywhere is the default and the usual choice. During a migration, a service can be configured with both, `tracecontext,b3`, so that it extracts whichever arrives and injects both.\n\nThe other options act after the spans have been created with the wrong trace id (grouping, export timing) or on properties that do not decide trace membership (clocks, sampling).',
    productionImplications:
      'Broken traces are usually configuration, not code: a propagator mismatch, a proxy or gateway that drops or rewrites headers, or an asynchronous hop that never carried the context. Check propagation once per hop with a request that carries a known `traceparent` and assert that the callee\'s span has that trace id; the Academy lab does exactly this. Make the propagator part of the platform defaults rather than each team\'s choice, and keep trace ids in logs so that a broken trace can still be followed by hand.',
    misconceptions: [
      {
        claim: 'The tracing backend links spans that are close in time or share a request path.',
        correction:
          'It links spans only through trace id and parent span id (or explicit links). Without propagated context, the callee starts a new trace.',
      },
      {
        claim: 'Every OpenTelemetry SDK reads every common header format by default.',
        correction:
          'The default propagators are `tracecontext` and `baggage`. B3 and other formats must be configured on both sides.',
      },
    ],
    modelAnswer:
      'Traces are joined only by ids that travel in headers, so I look at the propagators. Orders is set to B3, so it injects only B3 headers, and inventory uses the default, tracecontext, which looks for traceparent. It finds none, so its server span is a new root. I would set both to tracecontext, or give inventory both formats during a migration. Grouping in the Collector, clocks, sampling or batching cannot help, because the inventory spans already have a different trace id when they are created.',
    followUps: [
      {
        prompt: 'The propagators now match, but traces still break at an API gateway between the services. How would you find out where?',
        difficulty: 'intermediate',
        keyPoints: [
          'Send a request with a known traceparent and look at the headers each hop receives, for example in an echo endpoint or access logs',
          'Gateways and proxies may drop unknown headers or start their own trace without continuing the caller\'s',
          'Configure the gateway to forward or to participate in trace context',
          'Automate the check as a test that asserts the trace id seen by the last service',
        ],
      },
      {
        prompt: 'What does the `01` at the end of a `traceparent` header mean, and what happens if a caller sends `00`?',
        difficulty: 'advanced',
        keyPoints: [
          'It is the trace-flags field; the lowest bit is the sampled flag',
          'With 00 the caller says it did not record trace data; with 01 it may have recorded it',
          'A parent-based sampler in the callee follows that decision and does not record its spans',
          'The trace id still propagates, so logs can carry it even when spans are not recorded',
        ],
      },
    ],
    prerequisites: ['Spans and traces', 'HTTP headers'],
    versions: [{ tech: 'OpenTelemetry SDK configuration', range: 'specification 1.x', note: 'OTEL_PROPAGATORS default tracecontext,baggage.' }],
    references: [
      { title: 'OpenTelemetry documentation: Context propagation', url: 'https://opentelemetry.io/docs/concepts/context-propagation/', kind: 'official' },
      { title: 'OpenTelemetry specification: SDK environment variables (OTEL_PROPAGATORS, OTEL_TRACES_SAMPLER)', url: 'https://opentelemetry.io/docs/specs/otel/configuration/sdk-environment-variables/', kind: 'spec' },
      { title: 'W3C Recommendation: Trace Context', url: 'https://www.w3.org/TR/trace-context/', kind: 'spec' },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'dc968719f16a9108',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'sre-observability-018',
    tags: ['tracing', 'tail-sampling', 'collector', 'estimation', 'cost'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Memory for a tail-sampling Collector tier',
    prompt:
      'A platform team wants to keep every trace that contains an error or lasts longer than 2 s, and 5% of the rest. That needs tail sampling: the Collector\'s `tail_sampling` processor holds the spans of each trace in memory until `decision_wait` has passed since the trace\'s first span, then applies the policies.\n\nAssumptions:\n\n- **1,500** traces start per second, with **8** spans each on average;\n- `decision_wait` is **30 s**, the processor\'s default;\n- a buffered span takes about **1 KB** of memory (an assumption for this estimate, not a documented figure).\n\nEstimate the memory needed to hold the spans that are waiting for a decision, in **MB** (1 MB = 1,000 KB).',
    unit: 'MB',
    expected: 360,
    fullWithinPct: 5,
    partialWithinFactor: 1.5,
    explanation:
      'Spans wait for about `decision_wait` after their trace starts, so at any moment the buffer holds the traces of the last 30 seconds.\n\n- Traces waiting: 1,500 per second × 30 s = 45,000 traces.\n- Spans waiting: 45,000 × 8 = 360,000 spans.\n- Memory: 360,000 × 1 KB = 360,000 KB = **360 MB**.\n\nThis is a floor, not a sizing. The processor also keeps per-trace state, decided traces may stay in its buffer after their decision, and the Collector\'s other components need memory too; measure the real process under load. Two consequences follow from the arithmetic:\n\n- **The buffer limit.** `num_traces` (default 50,000) bounds how many traces the processor keeps; when it is full, the oldest are evicted. 45,000 traces per decision window is already close to the default, so a traffic peak of twice the volume would evict traces before their decision unless `num_traces` and memory grow with it.\n- **The routing requirement.** The README states that all spans of a trace must reach the same Collector instance. Several instances therefore need a first tier that routes by trace id, such as the load-balancing exporter, in front of the sampling tier.\n\nHalving `decision_wait` halves the memory but raises the risk that slow spans, those of a long request or a late asynchronous consumer, arrive after their trace was decided.',
    productionImplications:
      'Head sampling is nearly free: a decision taken at the root, propagated in the trace flags, with nothing to buffer. Tail sampling can keep exactly the interesting traces, but it costs a stateful tier sized for traffic multiplied by the decision window, a routing tier, and an operational burden: the OpenTelemetry sampling page warns that tail samplers can need many nodes and careful monitoring. A common compromise is a modest head sample everywhere plus tail sampling for the services where errors and slow requests matter most. Whatever the choice, alert on the sampler\'s own dropped and evicted traces.',
    misconceptions: [
      {
        claim: 'Tail sampling saves memory because it drops most traces.',
        correction:
          'It drops them only after holding all of their spans for the decision window. The saving is in the backend; the Collector pays in memory.',
      },
      {
        claim: 'Any Collector instance can take a tail-sampling decision for the spans it receives.',
        correction:
          'Only if it receives every span of the trace. With several instances, spans must be routed by trace id first, or each instance decides on a fragment.',
      },
    ],
    modelAnswer:
      'The buffer holds about thirty seconds of traces: 1,500 a second times thirty is 45,000 traces, times eight spans is 360,000 spans, and at a kilobyte each that is about 360 megabytes, before per-trace state and the rest of the Collector. Two things worry me more than the number: 45,000 traces is close to the default limit of 50,000, so a peak would evict traces before they are decided, and every span of a trace has to reach the same instance, so I need a routing tier by trace id in front. If that is too expensive, I would combine a small head sample with tail sampling only where it pays.',
    followUps: [
      {
        prompt: 'Why can a head sampler not guarantee that every failed request is kept?',
        difficulty: 'intermediate',
        keyPoints: [
          'The decision is taken at the root, before anyone knows how the request will end',
          'A 5% head sample keeps 5% of failures, like 5% of everything else',
          'Errors can still be counted exactly with metrics, which are not sampled',
          'Keeping failed traces needs tail sampling or recording error details in logs',
        ],
      },
      {
        prompt: 'An asynchronous consumer processes some messages two minutes after the request. What happens to its spans under this tail sampling setup?',
        difficulty: 'expert',
        keyPoints: [
          'Its spans arrive long after decision_wait, when the trace has been decided or evicted',
          'If the decision is still known, late spans follow it; if it was evicted, they are treated as a new trace and decided again',
          'A decision cache keeps keep-decisions by trace id so late spans of kept traces are kept',
          'Modelling the consumer as a linked trace with its own decision avoids depending on the window',
        ],
      },
    ],
    prerequisites: ['Trace sampling', 'OpenTelemetry Collector'],
    versions: [{ tech: 'OpenTelemetry Collector contrib', range: 'tail_sampling processor as documented on 2026-12-14', note: 'decision_wait default 30 s, num_traces default 50,000.' }],
    references: [
      { title: 'OpenTelemetry Collector contrib: tail sampling processor README', url: 'https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md', kind: 'official' },
      { title: 'OpenTelemetry documentation: Sampling', url: 'https://opentelemetry.io/docs/concepts/sampling/', kind: 'official' },
    ],
    hints: ['How many traces start during one decision window?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '716d3403dfcf5bac',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'sre-observability-019',
    tags: ['latency', 'investigation', 'dashboards', 'traces', 'logs'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'From a latency page to the request that explains it',
    prompt:
      'A page fires: the latency objective of `orders` (95% of requests within 250 ms) is burning its budget fast. The service has RED metrics by route and instance, dependency histograms, an in-flight gauge, sampled traces that keep slow ones, and JSON logs that carry `trace_id`.\n\nPut the investigation steps in the order in which each step has what it needs from the one before.',
    items: [
      { id: 'confirm', text: 'Open the objective\'s panel and confirm that the share of requests within 250 ms has really dropped, and that the data is complete.' },
      { id: 'slice', text: 'Break the latency down by route and by instance to find which requests are slow.' },
      { id: 'where', text: 'For the slow route found, compare its duration with the histograms of its dependency calls and with the in-flight gauge.' },
      { id: 'traces', text: 'Open traces of slow requests on that route, in the same minutes, and find the span on the critical path.' },
      { id: 'logs', text: 'Take the trace id of a slow trace into the logs and read that request\'s lines: retries, timeouts, error messages.' },
    ],
    order: ['confirm', 'slice', 'where', 'traces', 'logs'],
    explanation:
      'The order goes from the aggregate to the individual request, and each step narrows the next.\n\n1. **Confirm.** A page is a claim. A scrape gap or a broken recording rule can look like a drop; the objective\'s own panel, with its request rate, shows whether users are affected.\n2. **Slice.** "Latency is bad" becomes "this route on these instances". One slow instance and one slow route have different causes, and the next steps need a target.\n3. **Where.** For that route, metrics over all requests tell whether the time is spent waiting on a dependency (its histogram moved) or inside the service under load (in-flight and saturation signals moved). This is cheaper and more representative than any single trace.\n4. **Traces.** Now that the route and the time window are known, a few slow traces show the span on the critical path and confirm or refute the hypothesis from step 3.\n5. **Logs.** The trace id leads to the detailed lines of that one request: a retry, a timeout, the error a dependency returned.\n\nStarting with logs or traces is the classic detour: without knowing which route and minutes to look at, a search over all logs or a random trace is slow and may not be representative.',
    productionImplications:
      'The order only works if the telemetry was designed for it: a panel per objective, labels for route and instance, dependency histograms, sampling that keeps slow traces, and trace ids in logs. Exemplars, trace ids attached to histogram samples, shorten steps 3 to 4 to one click where the stack supports them. Write the path into the runbook linked from the alert, so the on-call engineer does not have to invent it at night.',
    misconceptions: [
      {
        claim: 'The fastest way to the cause is to search the logs for errors right away.',
        correction:
          'A latency problem often produces no error lines, and an unscoped search across all instances is slow. Scope by route, instance and time first.',
      },
      {
        claim: 'One slow trace shows the cause of the latency problem.',
        correction:
          'One trace is one sample. Metrics over all requests show whether that trace is representative; traces then explain the mechanism.',
      },
    ],
    modelAnswer:
      'I confirm the page on the objective panel first, to make sure users are really affected and the data is complete. Then I slice by route and instance to find which requests are slow. For that route I compare the dependency histograms and the in-flight gauge, to see whether the time goes into a dependency or into the service itself. Then I open a few slow traces of that route in that window to see the critical path, and finally I take a trace id into the logs to read what that request actually did. Aggregate first, individual request last.',
    followUps: [
      {
        prompt: 'What would you put on the dashboard so that steps 1 to 3 take one screen?',
        difficulty: 'intermediate',
        keyPoints: [
          'State the question the dashboard answers in its description',
          'The objective and its budget burn at the top, then rate, errors and latency by route',
          'Dependency latency and failures, and saturation signals such as in-flight requests, next to them',
          'Links or exemplars from latency panels to traces',
        ],
      },
      {
        prompt: 'Step 3 shows the dependency\'s p95 unchanged, but the service\'s in-flight gauge has tripled at a constant request rate. What does that suggest?',
        difficulty: 'advanced',
        keyPoints: [
          'By Little\'s law, in-flight equals arrival rate times time in the system, so requests spend about three times as long inside',
          'With the dependency unchanged, the extra time is inside the service: queueing for threads, connections or locks, or slower own work',
          'Look at saturation signals: pool waits, worker queue, CPU throttling, garbage collection',
          'A trace with a long gap or a long pool-acquire span would confirm it',
        ],
      },
    ],
    prerequisites: ['RED metrics', 'Traces and spans', 'Structured logs'],
    versions: [],
    references: [
      { title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems', url: 'https://sre.google/sre-book/monitoring-distributed-systems/', kind: 'book' },
      { title: 'Grafana documentation: Dashboard best practices (RED, USE, a dashboard answers a question)', url: 'https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/best-practices/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Logs (trace context in log records)', url: 'https://opentelemetry.io/docs/concepts/signals/logs/', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '90327aa112f12267',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'sre-observability-020',
    tags: ['opentelemetry', 'collector', 'sampling', 'instrumentation', 'platform'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Rolling out tracing to forty services',
    prompt:
      'A company runs about forty services, mostly Java (Spring Boot) and some Python, on Kubernetes. Today each team logs plain text, a few services export Prometheus metrics, and nobody traces. A platform team is asked to give every team distributed tracing and logs joined to traces within two quarters.\n\nConstraints: no personal data may leave the cluster in telemetry; the tracing backend\'s cost must stay predictable; teams have little time for instrumentation work.\n\nDescribe how you would instrument the services, what the telemetry pipeline looks like, how you would sample, and how you would know that it works.',
    rubric: [
      { id: 'agent-sdk', text: 'Uses auto-instrumentation (the Java agent, Python auto-instrumentation) for the edges, HTTP, database and messaging, and the SDK for manual spans around business operations where teams need them', weight: 3, level: 'must' },
      { id: 'propagation', text: 'Standardises propagation on W3C trace context through platform defaults, and checks the hops that break it: gateways, proxies, asynchronous messaging, thread pools', weight: 3, level: 'must' },
      { id: 'collector', text: 'Routes telemetry through a Collector tier with the memory limiter first, removal or redaction of personal data, and batching, with service and environment resource attributes set consistently', weight: 3, level: 'must' },
      { id: 'logs', text: 'Makes logs structured with trace_id and span_id in every line, through the logging library or the SDK\'s log bridge, so that logs and traces can be joined', weight: 2, level: 'must' },
      { id: 'sampling', text: 'Chooses a sampling strategy with its cost: a parent-based head sample propagated in the trace flags, and tail sampling for errors and slow traces only where it pays, with routing by trace id', weight: 3, level: 'senior' },
      { id: 'pii', text: 'Treats personal data as a source problem first (attribute conventions, review of what libraries capture) and the Collector as a guard rail, with an allow-list or deletion and a test that proves it', weight: 2, level: 'senior' },
      { id: 'verify', text: 'Defines how it is verified: a propagation test per hop with a known traceparent, the share of root spans that should have had a parent, Collector refused and dropped telemetry, and backend ingestion against budget', weight: 2, level: 'senior' },
      { id: 'rollout', text: 'Plans the rollout: a pilot on one request path end to end, then platform defaults (base images, Helm values) so teams opt out rather than in, with owners for the Collector tier', weight: 2, level: 'staff' },
      { id: 'cost-governance', text: 'Governs cost and cardinality: attribute and span-name conventions, per-team ingestion visibility, limits, and a decision on retention', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Expects tracing to work without propagation being configured and tested at every hop',
      'Samples 100% everywhere without discussing cost, or proposes tail sampling without its memory and routing cost',
      'Relies on teams to remember to remove personal data, with no guard rail',
      'Asks every team to write manual spans for HTTP and database calls that auto-instrumentation already covers',
    ],
    explanation:
      'A sound answer separates three layers and gives each a default that works without the teams.\n\n**Instrumentation.** Zero-code instrumentation, the Java agent or Python auto-instrumentation, captures what crosses the edges of a service: incoming and outgoing HTTP, database calls, messaging. The OpenTelemetry documentation says that the application\'s own code is not typically instrumented this way. The SDK API adds manual spans and attributes for business operations where a team needs them. Propagation must be the same everywhere: W3C trace context is the default, and every gateway, proxy and asynchronous hop needs checking, because one mismatched hop splits every trace that crosses it.\n\n**Pipeline.** Services send OTLP to a Collector tier, which the platform team owns. Its processors run in order: the memory limiter first, so that a burst is refused rather than crashing the tier; then deletion or redaction of personal data; then batching. Resource attributes such as service name and environment are set consistently so that the three signals can be joined. Logs become structured JSON with trace_id and span_id, either through the logging library\'s context or through the SDK\'s log bridge.\n\n**Sampling.** A parent-based head sampler at a fixed ratio is cheap and keeps traces complete, because the decision travels in the trace flags. It keeps failures only at the same ratio. Tail sampling can keep every error and slow trace, at the cost of a stateful tier that buffers all spans for the decision window and needs routing by trace id. A predictable bill usually means a head ratio everywhere and tail sampling where it pays.\n\n**Verification.** Test propagation with a known `traceparent` per hop, watch the share of server root spans that arrived with no context, watch the Collector\'s refused and dropped data, and check that a span with a personal-data attribute does not reach the backend.',
    productionImplications:
      'Tracing programmes usually fail on the boring parts: broken propagation at one proxy, inconsistent service names, a Collector tier that nobody owns and that drops data under load, and a bill that triggers aggressive sampling just when traces are needed. Make the defaults part of the platform (base images, deployment templates) so that a new service is traced without a ticket, and publish per-team ingestion so that cost is visible to the teams that create it.',
    misconceptions: [
      {
        claim: 'Auto-instrumentation gives complete traces of the business logic.',
        correction:
          'It instruments the libraries at the edges. Work inside the application appears as gaps unless someone adds manual spans.',
      },
      {
        claim: 'Removing personal data in the Collector makes it safe to put anything in attributes.',
        correction:
          'The Collector only removes what its rules know about. New attributes, log bodies and library defaults slip through; minimisation at the source comes first.',
      },
    ],
    modelAnswer:
      'I would start with zero-code instrumentation: the Java agent and Python auto-instrumentation give HTTP, database and messaging spans without code changes, and teams add SDK spans only around business operations they care about. Propagation is W3C trace context everywhere, set by the platform, and I would test every gateway, proxy and queue hop with a known traceparent, because one bad hop splits every trace.\n\nAll services send OTLP to a Collector tier that the platform team owns: memory limiter first, then deletion of personal-data attributes, then batching, with consistent service and environment names. Logs become JSON with trace and span ids, so a trace leads to its log lines.\n\nFor cost I would use a parent-based head sample at a fixed ratio, which is cheap and keeps traces whole, and add tail sampling for errors and slow traces only for the critical paths, because it needs a buffering tier and routing by trace id. To know it works, I would track propagation tests, root spans that should have had a parent, Collector refusals and drops, a personal-data test span, and ingestion against budget per team. Rollout: one request path end to end first, then defaults in the base images.',
    followUps: [
      {
        prompt: 'The Java agent is attached, but some spans of a service still start new traces. Where do you look?',
        difficulty: 'advanced',
        keyPoints: [
          'Work handed to thread pools or executors that the agent does not wrap, and custom asynchronous code',
          'Messaging paths where headers are not injected or are dropped, such as an outbox relay or a dead-letter republisher',
          'Clients the agent does not support, or a library version outside its supported range',
          'A proxy between the services that does not forward trace headers',
        ],
        modelAnswer:
          'First at hand-offs inside the process: executors or custom asynchronous code that run work on a thread with no current context. Then at messaging: an outbox relay or a republisher that never had the context, or drops the headers. Then at libraries the agent does not instrument, or a version outside its supported range, and finally at any proxy that strips headers. A test that sends a known traceparent and checks every span\'s trace id finds which hop it is.',
      },
      {
        prompt: 'Finance asks you to cut the tracing bill by half next quarter. What do you change first, and what do you refuse to change?',
        difficulty: 'expert',
        keyPoints: [
          'Find where the volume comes from: services, span names, attributes, health checks and other noise',
          'Drop or reduce low-value spans and attributes before lowering the overall sample ratio',
          'Keep errors and slow traces with tail sampling on the critical paths, and keep metrics for rates and SLOs, which are not sampled',
          'Do not break propagation or remove trace ids from logs; shorter retention is a separate, explicit trade-off',
        ],
        modelAnswer:
          'I would first look at where the volume comes from, because it is usually concentrated: health checks, chatty internal spans, huge attributes. Removing those costs almost nothing in insight. Then I would lower the head ratio on high-volume, low-risk services while keeping tail sampling for errors and slow requests on the critical paths. Rates and SLOs come from metrics, which are not sampled, so alerting does not suffer. What I would not do is break propagation or drop trace ids from the logs, and if retention has to shrink, I would make that an explicit decision with the teams.',
      },
    ],
    prerequisites: ['OpenTelemetry instrumentation', 'Trace context propagation', 'Collector pipelines'],
    versions: [{ tech: 'OpenTelemetry', range: 'as documented on 2026-12-14', note: 'The Collector batch processor is deprecated since v0.167.0 in favour of exporter batching.' }],
    references: [
      { title: 'OpenTelemetry documentation: Zero-code instrumentation', url: 'https://opentelemetry.io/docs/concepts/instrumentation/zero-code/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Java agent', url: 'https://opentelemetry.io/docs/zero-code/java/agent/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Sampling', url: 'https://opentelemetry.io/docs/concepts/sampling/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Handling sensitive data', url: 'https://opentelemetry.io/docs/security/handling-sensitive-data/', kind: 'official' },
      { title: 'OpenTelemetry Collector: processors README (recommended order)', url: 'https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/README.md', kind: 'official' },
      { title: 'OpenTelemetry documentation: Logs (trace context in log records)', url: 'https://opentelemetry.io/docs/concepts/signals/logs/', kind: 'official' },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '3cfa4552cc44ac7b',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
])
