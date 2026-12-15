import { defineLessons } from '../define'

/**
 * Part 7E: instrumenting a service with metrics, traces and logs, and the telemetry pipeline behind it.
 * Builds on performance-latency-attribution (reading traces) and web-state-configuration-and-logging
 * (log levels and correlation ids). Lab 7 of the cloud-platform-lab project applies it.
 */
export default defineLessons([
  {
    id: 'observability-instrumentation',
    title: 'Observability: instrumentation, labels, traces and the telemetry pipeline',
    objectives: [
      { concept: 'metrics-instrumentation', objective: 'metrics-types' },
      { concept: 'metrics-instrumentation', objective: 'metrics-cardinality' },
      { concept: 'metrics-instrumentation', objective: 'metrics-quantiles' },
      { concept: 'distributed-tracing', objective: 'tracing-propagation' },
      { concept: 'distributed-tracing', objective: 'tracing-pipeline' },
      { concept: 'distributed-tracing', objective: 'tracing-correlation' },
    ],
    level: 3,
    prerequisites: ['application-logging', 'performance-investigation'],
    minutes: 75,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['application-logging', 'performance-investigation'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [
          { kind: 'question', id: 'sre-observability-004' },
          { kind: 'question', id: 'sre-observability-008' },
        ],
      },
      {
        id: 'metrics',
        type: 'explanation',
        title: 'Metrics: types, buckets, labels and the queries that read them',
        depths: {
          refresher: [
            '- **Counter**: only goes up (or resets to zero when the process restarts). Read it with `rate()` or `increase()`. Requests, errors, bytes.',
            '- **Gauge**: goes up and down; read it as it is. Requests in flight, queue length, memory in use.',
            '- **Histogram**: cumulative bucket counters `_bucket{le="…"}`, plus `_sum` and `_count`. Put a boundary **at each objective threshold** and some around it, and above the timeouts.',
            '- **Series = product of label values**, multiplied by the buckets and by the instances. Labels hold bounded values: route templates, status codes, a dependency name. Never ids, raw paths or e-mail addresses.',
            '- **RED** for a request-driven service (rate, errors, duration); **USE** for a resource (utilisation, saturation, errors).',
            '- PromQL order: `rate()` per raw series, then `sum by (…)`, then `histogram_quantile()` keeping `le`. Never average per-instance percentiles.',
            '- A series exists only after its first observation: an error ratio with no errors yet is empty, not 0; add `or vector(0)` or initialise the series.',
          ].join('\n'),
          foundational: [
            'A metric is a number sampled over time. Prometheus, the example used here, scrapes each instance every few seconds and stores a **time series** for every distinct combination of metric name and label values. Four decisions make a metric useful or useless.',
            '',
            '**1. The type.** A **counter** counts events since the process started and only goes up; Prometheus treats a decrease as a restart. Its raw value means little; `rate(x[5m])` turns it into events per second. A **gauge** is a current value that can go up and down, such as requests in flight or a queue length, and is read directly. A **histogram** records a distribution: for each **bucket boundary** it counts the observations less than or equal to it (the buckets are cumulative), plus a `_sum` of all observed values and a `_count`. A rule of thumb from the Prometheus documentation: if the value can go down, it is a gauge.',
            '',
            '**2. The buckets.** A classic histogram can only answer questions at its boundaries exactly. If the objective is "95% of requests within 250 ms", the share of fast requests is `bucket{le="0.25"} / count`: two counters, exact and additive. Without a boundary at 0.25 that query returns nothing, and any estimate has to interpolate between the neighbouring boundaries. Put boundaries at each objective threshold, a few around it to see a slowdown coming, and at or above the client timeouts so that an outage is not capped.',
            '',
            '**3. The labels.** Labels let you slice: by route, by status code, by instance. But every combination of label values is a **separate series**, with its own memory, index and storage cost. The number of series is a **product**: route values × method values × code values × instances, and for a classic histogram also × (buckets + 1 for `+Inf` + 2 for `_sum` and `_count`). A label whose values are unbounded (a raw path that contains an order id, a user id, an e-mail address) multiplies the series by the number of orders or users. The Prometheus naming guide warns against exactly these; the instrumentation guide suggests keeping the cardinality of most metrics low. Per-entity detail belongs in logs and span attributes.',
            '',
            '**4. What to measure.** For a request-driven service, **RED**: request **rate**, **errors** and **duration** (as a histogram), by route. For a resource such as a CPU, a disk or a connection pool, **USE**: **utilisation**, **saturation** (work waiting, such as a queue) and **errors**. The Google SRE book\'s four golden signals (latency, traffic, errors, saturation) are RED plus saturation. Add a histogram and an error counter for each **dependency** call, so that the time a request spends waiting on another service is visible on its own.',
            '',
            '**Common misconceptions.** "A label is free": each value is a series. "Any buckets will do": only a boundary at the threshold gives an exact share. "A counter that never fired is 0": for a labelled metric the series often does not exist until the first event.',
          ].join('\n'),
          mechanism: [
            '**Rate first, then aggregate.** `rate()` handles counter resets per series: when a pod restarts and its counter drops to 0, the drop is treated as a reset, not as negative traffic. Summing counters first and taking the rate of the sum hides which series reset, and every restart becomes a false spike. The Prometheus documentation says it plainly: always take `rate()` first, then aggregate.\n\n```\nsum by (route) (rate(orders_request_duration_seconds_count[5m]))\n```',
            '',
            '**Percentiles from buckets.** A percentile is a rank in a distribution. Bucket counters from different instances can be added, which rebuilds the fleet distribution at bucket resolution; then `histogram_quantile` finds the bucket that holds the rank and **interpolates linearly** inside it:\n\n```\nhistogram_quantile(0.95, sum by (le, route) (rate(orders_request_duration_seconds_bucket[5m])))\n```\n\nThe `le` label must survive the aggregation. The result is an estimate whose error is bounded by the bucket width; if the rank falls into the `+Inf` bucket, Prometheus returns the upper bound of the second-highest bucket, so a p95 can never show more than the largest finite boundary. Averaging per-instance percentiles, weighted or not, does not give the fleet percentile: a sick instance with little traffic disappears in the mean. A **summary** computes quantiles inside each process and exports only those, so it cannot be aggregated at all.',
            '',
            '**Ratios.** Aggregate the numerator and the denominator separately, then divide; the Prometheus recording-rule guide says not to average ratios. Dividing two vectors matches series with identical label sets, so both sides must be aggregated to the same labels.',
            '',
            '**Missing series.** A labelled series appears only once something was observed with its values. Until the first 5xx, `sum(rate(x{code=~"5.."}[5m]))` is an **empty** vector, and so is any ratio built on it: a dashboard shows "No data", which looks like a broken scrape. Either initialise the expected series to 0 at start-up, as the Prometheus instrumentation guide recommends for series known in advance, or give the expression a default with `(…) or vector(0)`. `vector(0)` has no labels, so this only works when the other side of the division has no labels either, as with a plain `sum(…)`.',
            '',
            '**Native histograms**, in recent Prometheus versions, choose exponential buckets automatically and store one series per label combination. They change the cost arithmetic but not the reasoning: aggregate the distribution first, then ask for the quantile.',
          ].join('\n'),
          production: [
            'Treat metrics like a schema. Review new labels for their possible values, estimate the series before shipping, choose bucket boundaries from the objectives and timeouts (changing them later breaks queries over the old buckets), and alert on the active series count of the metrics store itself, so that one release cannot take monitoring down when it is needed.',
            '',
            'Lab 7 of the cloud-platform-lab project (`labs/07-observability`) asks you to make these choices for a small orders service: a request histogram labelled by route template with buckets around a 250 ms objective, an in-flight gauge, dependency histograms, and recording rules for a fleet p95 and an error ratio that is 0 rather than empty. Its checks send hundreds of different order ids and unknown paths and fail if they create series of their own. The lab is done on your machine and its completion is self-reported; the evidence is in the questions below.',
          ].join('\n'),
        },
        simplifications: [
          'Prometheus is the example throughout; other metrics systems differ in syntax but have the same cardinality and percentile arithmetic.',
          'Native histograms, exemplars and the OpenMetrics `_created` series are only mentioned.',
        ],
      },
      {
        id: 'series-cost',
        type: 'diagram',
        title: 'How label choices multiply series',
        purpose:
          'Follow the last column down. Each label multiplies the series of a histogram, and the raw-path row shows how one wrong value turns a thousand series into millions.',
        exhibit: {
          id: 'label-designs',
          kind: 'table',
          title: 'One request histogram with 11 finite boundaries (14 series per label combination), scraped from 4 instances',
          columns: ['Labels', 'Combinations per instance', 'Series in Prometheus'],
          rows: [
            ['none', 1, '1 × 4 × 14 = 56'],
            ['route (3 templates)', 3, '3 × 4 × 14 = 168'],
            ['route, method (2), code class (3)', 18, '18 × 4 × 14 = 1,008'],
            ['raw path (10,000 a day), method, code class', 60000, '60,000 × 4 × 14 = 3,360,000'],
          ],
          caption: 'Arithmetic for illustration; real counts are lower when not every combination occurs. 14 = 11 buckets + the +Inf bucket + _sum + _count. Client libraries that also expose a _created series, as the Python client does by default, add one more per combination.',
        },
        alt: 'A table of four label designs for one request histogram with eleven finite bucket boundaries, which makes fourteen series per label combination, on four instances. With no labels: one combination, 56 series. With route, three templates: 168 series. With route, method (two values) and code class (three values): eighteen combinations, 1,008 series. With the raw path, ten thousand a day, instead of the route template: sixty thousand combinations, 3,360,000 series.',
      },
      {
        id: 'worked-fleet-p95',
        type: 'worked-example',
        title: 'Worked example: the fleet p95 when one pod is sick',
        problem:
          'A service runs two pods. The table of per-second bucket rates over 5 minutes (illustrative values) is: pod 1, le 0.1: 400, 0.25: 470, 0.5: 490, 1: 498, +Inf: 500; pod 2, le 0.1: 60, 0.25: 80, 0.5: 140, 1: 190, +Inf: 200. Compute the fleet p95 as `histogram_quantile(0.95, sum by (le) (rate(…_bucket[5m])))` would, read the objective "95% within 250 ms", and compare with averaging per-pod percentiles.',
        assumptions: [
          'The rates were taken per series before anything was summed, so restarts are already handled.',
          'Linear interpolation inside a bucket, as histogram_quantile does for classic histograms.',
        ],
        steps: [
          {
            text: 'Sum the two pods bucket by bucket.',
            why: 'Bucket counters can be added; the sum is the fleet distribution at bucket resolution, which is the only sound input for a fleet percentile.',
            state: 'le 0.1: 460; 0.25: 550; 0.5: 630; 1: 688; +Inf: 700 per second.',
          },
          {
            text: 'Find the rank and its bucket: 0.95 × 700 = 665, which lies between 630 (at 0.5 s) and 688 (at 1 s).',
            why: 'The quantile is the value below which 95% of observations fall; the cumulative counts show which bucket contains observation number 665.',
            state: 'Bucket 0.5 to 1 s, holding 688 − 630 = 58 observations per second.',
          },
          {
            text: 'Interpolate inside the bucket.',
            why: 'Without the raw observations, histogram_quantile assumes they are spread evenly between the boundaries.',
            learnerCompletes: true,
            state: 'Rank 665 is 35 of 58 into the bucket: 0.5 + (35 / 58) × 0.5 ≈ 0.802 s, so about 802 ms. The true value lies anywhere between 500 and 1,000 ms.',
          },
          {
            text: 'Read the objective exactly: the share within 250 ms is 550 / 700 ≈ 78.6%.',
            why: 'Because 0.25 is a boundary, this is a ratio of counters with no interpolation, and it is the number the objective is about: far below 95%.',
          },
          {
            text: 'Compare with the tempting shortcut. Pod 1 alone has its p95 at rank 475, a quarter into the 0.25 to 0.5 s bucket, about 313 ms; pod 2 at rank 190, the top of its 0.5 to 1 s bucket, 1,000 ms. Their mean is about 656 ms; weighted by traffic, about 509 ms.',
            why: 'Both understate the fleet p95 of about 802 ms, because a percentile of the whole is not a mean of percentiles of the parts.',
          },
        ],
        result:
          'The fleet p95 is about 802 ms (somewhere between 500 and 1,000 ms), and only 78.6% of requests met 250 ms. Averaging per-pod p95 values would report 509 to 656 ms and hide how far the sick pod drags the fleet.',
        incorrectApproach: {
          approach: 'Compute the p95 of each pod with histogram_quantile and show the average on the fleet panel, because it is cheaper and every pod is visible in the average.',
          whyItFails:
            'The mean of percentiles is not a percentile of anything. It moves with the number of pods rather than with the users\' experience, and a sick pod is diluted by healthy ones. Sum the buckets first; keep a separate per-pod panel to find the outlier.',
        },
      },
      {
        id: 'traces-and-pipeline',
        type: 'explanation',
        title: 'Traces, context propagation and the Collector pipeline',
        depths: {
          refresher: [
            '- A trace is a tree of spans joined by **trace id** and **parent span id**. Across processes the context travels in the W3C `traceparent` header: version, 32-hex trace id, 16-hex parent id, flags (`01` = sampled).',
            '- **Zero-code instrumentation** (the Java agent, Python auto-instrumentation) covers HTTP, database and messaging libraries; the **SDK API** adds spans inside your own code.',
            '- Both sides must use the same **propagator**; the default is `tracecontext,baggage`. Inside a process, hand-offs to other threads or tasks need the context passed on.',
            '- The **Collector**: receivers, processors, exporters, wired in `service.pipelines`. Unlisted components are not enabled; processors run in the listed order: `memory_limiter` first, filtering and sampling, attribute changes, batching last.',
            '- **Head sampling** decides at the root, cheaply, and propagates the decision; **tail sampling** keeps errors and slow traces but buffers every span for `decision_wait` and needs all spans of a trace on one instance.',
            '- Logs carry `trace_id` and `span_id`, so a trace leads to its log lines. Personal data stays out: do not collect it, and delete it in the Collector as a guard rail.',
          ].join('\n'),
          foundational: [
            'The lesson on latency attribution showed how to read a trace. This one is about producing traces that are whole, affordable and safe.',
            '',
            '**Spans and context.** Each span records one operation with its trace id, its own span id and its parent\'s span id. The tracing backend joins spans only through these ids; it never guesses from timing or names. So every hop has to **carry the context**. Over HTTP, the caller\'s **propagator** injects it into headers and the callee\'s propagator extracts it. The W3C Trace Context `traceparent` header has four fields: a version (`00`), a 16-byte trace id in 32 hex characters, the 8-byte id of the calling span in 16 hex characters, and flags whose lowest bit says that the caller may have recorded the trace (`01`). A service that continues the trace sends on the same trace id with its own span id as the new parent id.',
            '',
            '**Where context gets lost.** Between processes: mismatched propagators (one side B3, the other W3C), a proxy that drops or restarts trace headers, an asynchronous hop such as a queue or an outbox that never stored the context. Inside a process: the current context is bound to a thread or task, so work handed to an executor or a later callback runs without it unless the context is captured and restored. The logging lesson showed the same problem for a request id in the MDC; trace context follows the same rules.',
            '',
            '**SDK or agent.** OpenTelemetry offers two ways in. **Zero-code instrumentation** attaches to the running program (in Java, an agent that injects bytecode; in other languages, techniques such as monkey patching) and instruments the libraries the application uses: incoming and outgoing HTTP, database calls, messaging. The OpenTelemetry documentation notes that your own application code is not typically instrumented this way. **Code-based instrumentation** uses the API and SDK directly to add spans around business operations, attributes such as an order type, and custom metrics. Most services use both: the agent for the edges, a few manual spans where a team needs them.',
            '',
            '**The Collector.** Services rarely send telemetry straight to a backend. The OpenTelemetry Collector receives it (receivers such as OTLP), changes it (processors) and sends it on (exporters). A **pipeline** under `service.pipelines` lists, per signal, which receivers, processors and exporters are active; a component that is configured but not listed is **not enabled**, and processors run in the order listed.',
            '',
            '**Logs joined to traces.** A structured log line that carries `trace_id` and `span_id` can be found from a trace, and a trace from a log line. OpenTelemetry log records have these fields; with an SDK or agent active, a log appender or bridge in the logging library fills them from the current span. Even without a full logging pipeline, writing the current ids into each JSON line gives most of the value.',
            '',
            '**Common misconceptions.** "The backend links spans that belong together": only through ids. "The agent traces everything": it traces library calls at the edges. "A processor defined in the Collector applies to everything": only where a pipeline lists it.',
          ].join('\n'),
          mechanism: [
            '**Processor order, and why.** The Collector\'s processor README gives a recommended order:',
            '',
            '1. `memory_limiter` **first**. When memory passes its soft limit, it refuses new data and returns an error to the component before it, so senders back off and retry; above the hard limit it also forces garbage collection. Placed later, it can only refuse data that an earlier processor already holds. Refused data is lost for good if the sender does not retry.',
            '2. **Sampling and filtering**, so that data to be dropped is dropped before anything works on it.',
            '3. **Transformations** such as the `attributes` processor (actions `insert`, `update`, `upsert`, `delete`, `hash`, `extract`, `convert`) or its successor, the `transform` processor; the `redaction` processor can delete every attribute not on an allow-list.',
            '4. **Batching last**, which compresses better and opens fewer connections. Collector v0.167.0, the release the lab pins, deprecated the batch processor in favour of batching inside the exporter (`sending_queue.batch`) or the `queue_batch` processor; existing pipelines with `batch` keep working and log a migration warning at start-up. The lab batches in the exporter.',
            '',
            '**Sampling and its cost.** A **head** sampler decides when the root span starts, typically keeping a fixed share of trace ids, and puts the decision into the trace flags; downstream services with a parent-based sampler follow it, so kept traces are complete. It costs almost nothing, but it cannot know which traces will fail or be slow: it keeps failures at the same rate as everything else. A **tail** sampler (`tail_sampling` in the Collector) holds every span of a trace in memory until `decision_wait` (default 30 s) has passed, then applies policies such as "keep if any span has status ERROR" or "keep if longer than 2 s". The cost: memory of roughly traffic × spans per trace × span size × window, a limit on traces held (`num_traces`, default 50,000, evicting the oldest), and a requirement that **all spans of a trace reach the same Collector instance**, which in practice means a first tier routing by trace id (the load-balancing exporter) in front of the sampling tier. The OpenTelemetry sampling page suggests sampling once you produce on the order of a thousand traces per second or more, and not sampling when volume is small.',
            '',
            '**Personal data.** The OpenTelemetry guidance on sensitive data starts with minimisation: do not collect data that serves no observability purpose, and review what instrumentation libraries capture. A Collector processor is the guard rail for what still arrives. Prefer `delete` or an allow-list; the same guidance warns that hashing may not anonymise enough, because a hash of a small, predictable value such as a numeric user id can be reversed in practice. E-mail addresses are predictable too: hashing candidates finds them.',
          ].join('\n'),
          production: [
            'Make the good path the default. Propagator, sampler, service name and the Collector endpoint come from platform defaults (base images, deployment templates), not from each team. Test propagation per hop with a request that carries a known `traceparent` and assert that the last service sees the same trace id; watch the share of server spans that start a new trace although a caller exists. For the Collector tier, monitor its own refused, dropped and exported counts, and treat its configuration like code: a deleted processor is a data protection incident waiting to happen.',
            '',
            'In lab 7 the services use a deliberately small tracing module written with the standard library, so that you can read all of it; the README says to use the OpenTelemetry SDK in real services and lists what the module leaves out (sampling, retries, resource detection). Your part is the Collector configuration (memory limiter, deletion of `customer.email`, batching in the exporter) and JSON logs that carry the current trace and span ids; the lab\'s checks then confirm that one request appears as one trace across both services without the e-mail address.',
          ].join('\n'),
        },
        simplifications: [
          'Span links, baggage and the messaging conventions for asynchronous work are left to the existing Kafka tracing question.',
          'Collector deployment patterns (agent per node, gateway tier) and the redaction and transform processors are only mentioned.',
        ],
      },
      {
        id: 'collector-pipeline',
        type: 'diagram',
        title: 'A traces pipeline, processor by processor',
        purpose:
          'Read the table top to bottom as the path a span takes. Notice that each processor\'s position is chosen for what it protects, and that the last column names what goes wrong when it is missing or moved.',
        exhibit: {
          id: 'pipeline',
          kind: 'table',
          title: 'service.pipelines.traces in a Collector configuration',
          columns: ['Step', 'Component', 'What it does', 'If missing or misplaced'],
          rows: [
            ['1', 'otlp receiver', 'Accepts spans over OTLP (HTTP or gRPC)', 'Nothing arrives; senders retry or drop'],
            ['2', 'memory_limiter', 'Refuses data above a soft limit so senders back off', 'Placed late: memory is already used; missing: the Collector can run out of memory'],
            ['3', 'tail_sampling (optional)', 'Buffers each trace for decision_wait, keeps errors and slow traces', 'Spans of one trace on different instances: decisions on fragments'],
            ['4', 'attributes: delete customer.email', 'Removes personal data before export', 'Not listed in the pipeline: the attribute reaches the backend'],
            ['5', 'batch (or exporter batching)', 'Groups spans into fewer, larger requests', 'More requests and connections; no effect on correctness'],
            ['6', 'otlphttp exporter', 'Sends to the tracing backend', 'Data queued, then dropped when the queue is full'],
          ],
          caption: 'Order as recommended by the Collector processor README (read 2026-12-14); exporter-level batching now replaces the batch processor in new configurations.',
        },
        alt: 'A table of six steps of a Collector traces pipeline. One, the OTLP receiver accepts spans. Two, the memory limiter refuses data above a soft limit so that senders back off; placed late, memory is already used, and missing, the Collector can run out of memory. Three, optional tail sampling buffers each trace for the decision wait and keeps errors and slow traces; if spans of one trace reach different instances, decisions are taken on fragments. Four, an attributes processor deletes customer.email; if it is not listed in the pipeline, the attribute reaches the backend. Five, batching groups spans into fewer requests; without it there are more connections but no correctness problem. Six, the OTLP HTTP exporter sends to the backend; when it cannot, data queues and is then dropped.',
      },
      {
        id: 'guided-instrument',
        type: 'guided',
        title: 'Guided practice: review an instrumentation module',
        item: { kind: 'question', id: 'sre-observability-012' },
        support:
          'For each label, ask how many different values it can take in a month of production traffic. Then write the latency objective as a ratio of two counters and check whether the buckets contain the boundary that ratio needs.',
      },
      {
        id: 'recall-fleet-percentile',
        type: 'recall',
        title: 'Recall: a fleet p99 from per-instance values',
        item: { kind: 'question', id: 'sre-observability-001' },
      },
      {
        id: 'recall-signals',
        type: 'recall',
        title: 'Recall: which signal answers which question',
        item: { kind: 'question', id: 'sre-observability-003' },
      },
      {
        id: 'apply-series',
        type: 'application',
        title: 'Application: count the series of one histogram',
        item: { kind: 'question', id: 'sre-observability-013' },
      },
      {
        id: 'apply-quantile',
        type: 'application',
        title: 'Application: a fleet p95 from two instances\' buckets',
        item: { kind: 'question', id: 'sre-observability-014' },
      },
      {
        id: 'apply-rules',
        type: 'application',
        title: 'Application: recording rules that must be 0 and fleet-wide',
        item: { kind: 'question', id: 'sre-observability-016' },
      },
      {
        id: 'apply-collector',
        type: 'application',
        title: 'Application: a Collector configuration with two defects',
        item: { kind: 'question', id: 'sre-observability-015' },
      },
      {
        id: 'apply-propagation',
        type: 'application',
        title: 'Application: one request, two traces',
        item: { kind: 'question', id: 'sre-observability-017' },
      },
      {
        id: 'apply-sampling-cost',
        type: 'application',
        title: 'Application: the memory a tail sampler needs',
        item: { kind: 'question', id: 'sre-observability-018' },
      },
      {
        id: 'transfer-kafka',
        type: 'transfer',
        title: 'Transfer: traces that stop at a Kafka topic',
        item: { kind: 'question', id: 'sre-observability-002' },
        shift:
          'The context now has to cross an outbox, a broker and a consumer worker pool instead of an HTTP call, so it must be stored with the message and restored per record.',
      },
      {
        id: 'transfer-platform',
        type: 'transfer',
        title: 'Transfer: tracing for forty services',
        item: { kind: 'question', id: 'sre-observability-020' },
        shift:
          'Instead of one service and one Collector configuration, you design defaults, sampling and verification for many teams under a cost limit.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Counters with `rate()`, gauges as they are, histograms with boundaries at each objective threshold and above the timeouts.',
          'Series are a product of label values, buckets and instances: label by route template and status, never by id, raw path or e-mail address.',
          'Take `rate()` per series, then aggregate; sum buckets by `le` before `histogram_quantile`; never average percentiles or ratios.',
          'A series that has never been observed is missing, not 0: initialise it or add `or vector(0)` where labels allow.',
          'Traces join only through propagated ids: same propagator on both sides, context carried across threads, queues and proxies.',
          'Collector order: memory limiter first, sampling and filtering, attribute deletion, batching last; unlisted processors do nothing.',
          'Head sampling is cheap and blind to outcomes; tail sampling keeps errors and slow traces at the cost of buffering and routing by trace id.',
          'Logs carry trace and span ids; personal data is not collected, and the Collector deletes what still arrives.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-fleet-percentile',
        'recall-signals',
        'apply-series',
        'apply-quantile',
        'apply-rules',
        'apply-collector',
        'apply-propagation',
        'apply-sampling-cost',
        'transfer-kafka',
        'transfer-platform',
      ],
    },
    resources: [
      { kind: 'primer', id: 'sre/observability' },
      { kind: 'lesson', id: 'performance-latency-attribution' },
      { kind: 'lesson', id: 'web-state-configuration-and-logging' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '13de107f58dbc1f7',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Prometheus, OpenTelemetry (Collector README and changelog at v0.167.0), W3C and Python client docs; arithmetic recomputed. After round 2 the lab sentence was changed to the lab's exporter batching, as the reviewer recommended. No human review.",
    },
  },
])
