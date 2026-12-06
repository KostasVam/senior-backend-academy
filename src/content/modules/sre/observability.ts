import { defineQuestions } from '@/content/define'

export default defineQuestions('sre', 'observability', [
  {
    id: 'sre-observability-001',
    tags: ['percentiles', 'tail-latency', 'prometheus', 'histograms', 'aggregation'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Fleet-wide p99 from per-instance latency data',
    prompt:
      '`quote-service` runs four instances behind a load balancer that routes by least outstanding requests. Each instance exposes a Prometheus classic histogram `http_request_duration_seconds`. A dashboard panel titled *fleet p99* computes the 99th percentile on each instance separately and shows the **mean of the four values**, about 691 ms.\n\nOn instance `d`, more than half of the requests take longer than 1.5 s.\n\nWhich statement about the fleet-wide p99 is correct?',
    exhibits: [
      {
        id: 'per-instance',
        kind: 'table',
        title: 'Last 5 minutes, per instance',
        columns: ['Instance', 'Requests per minute', 'p99 (ms)'],
        rows: [
          ['a', 9000, 120],
          ['b', 9200, 118],
          ['c', 8900, 125],
          ['d', 900, 2400],
        ],
      },
    ],
    options: [
      {
        id: 'sum-buckets',
        text: 'It has to be estimated from the merged distribution: sum the bucket counters across instances by `le`, then apply `histogram_quantile(0.99, ...)`.',
        rationale:
          'Correct. A percentile is a rank in a distribution, so the only sound input is the combined distribution. Histogram buckets are counters and can be added across instances; the quantile is then estimated from the summed buckets, with an accuracy limited by the bucket boundaries.',
      },
      {
        id: 'weighted',
        text: 'It is the request-weighted mean of the four values, about 194 ms; the panel is wrong only because it ignores each instance\'s traffic share.',
        rationale:
          'Weighting does not turn percentiles into something that can be averaged. Instance `d` alone contributes at least 450 requests per minute slower than 1.5 s, which is 1.6% of the 28,000 fleet requests. More than 1% of requests are slower than 1.5 s, so the fleet p99 is above 1.5 s, nowhere near 194 ms.',
      },
      {
        id: 'max',
        text: 'It equals the highest per-instance value, 2,400 ms, because the slowest instance defines the tail of the whole fleet.',
        rationale:
          'The maximum is an upper bound on the fleet p99, not a formula for it. If `d` served 0.3% of the traffic instead of 3.2%, the fleet p99 would sit near 120 ms while the maximum stayed at 2,400 ms.',
      },
      {
        id: 'equal-traffic',
        text: 'The mean of per-instance p99 values is exact when instances receive equal traffic, so the fix is to switch the balancer to round robin.',
        rationale:
          'Equal traffic does not help. With four equally loaded instances of which one is slow on every request, 25% of fleet requests are slow and the fleet p99 is the slow instance\'s latency, while the mean of the four p99 values is far lower.',
      },
      {
        id: 'summary',
        text: 'Exporting a Prometheus summary with a 0.99 quantile instead of a histogram makes the per-instance values safe to average across the fleet.',
        rationale:
          'A summary computes the quantile inside each process and exports only the result. The Prometheus documentation states that such quantiles cannot be aggregated; it is histograms that can.',
      },
    ],
    answer: 'sum-buckets',
    explanation:
      'A percentile answers "below which value do 99% of the observations fall?". That depends on the whole distribution, and a handful of per-instance percentiles does not contain it.\n\nWork through the numbers:\n\n- Fleet traffic: 9,000 + 9,200 + 8,900 + 900 = 28,000 requests per minute. One percent of that is 280 requests.\n- Instance `d` serves 900 requests per minute and more than half of them, at least 450, take longer than 1.5 s. That is 450 / 28,000 = 1.6% of all requests.\n- So more than 1% of fleet requests are slower than 1.5 s, and the true fleet p99 is **above 1,500 ms**.\n- The panel shows (120 + 118 + 125 + 2,400) / 4 = 691 ms. A request-weighted mean gives about 194 ms. Both are wrong by a wide margin, in the comforting direction.\n\nHistograms solve this because a bucket is a counter of observations below a boundary. Counters from different instances can be added, which reconstructs the fleet distribution at bucket resolution:\n\n```\nhistogram_quantile(0.99,\n  sum by (le) (rate(http_request_duration_seconds_bucket[5m])))\n```\n\nThe result is an estimate: `histogram_quantile` interpolates inside the bucket that contains the rank, so its error is bounded by the bucket width. The same reasoning applies over time: the p99 of an hour is not the mean of sixty one-minute p99 values.\n\nThis is also why the mean latency is a poor health signal. The three healthy instances dominate any average, so one failing instance and the users routed to it disappear in it.',
    productionImplications:
      'Averaged percentiles are common in dashboards and in recording rules that pre-compute a quantile per instance and aggregate it later. They under-report exactly when one instance is sick, and a balancer that sends the sick instance less traffic hides it further. Keep the raw buckets (or native histograms) and aggregate before computing the quantile. Place a bucket boundary at the SLO threshold so that "share of requests faster than 300 ms" can be computed exactly as a ratio of counters. Keep a per-instance view as well: the fleet figure tells you users are affected, the per-instance view tells you where.',
    misconceptions: [
      {
        claim: 'The average of per-instance p99 values is the p99 of the service.',
        correction:
          'Percentiles are not additive. Only the merged distribution (summed histogram buckets or raw observations) gives the fleet percentile.',
      },
      {
        claim: 'If the mean latency looks normal, users are not having a bad time.',
        correction:
          'The mean is dominated by the many fast requests. A few percent of very slow requests barely move it and are exactly what the affected users experience.',
      },
      {
        claim: 'A Prometheus summary and a histogram are interchangeable ways to get a p99.',
        correction:
          'A summary reports a precomputed quantile per process and cannot be aggregated across instances. A histogram exports buckets that can be summed and then queried for any quantile.',
      },
    ],
    modelAnswer:
      'You cannot average percentiles, weighted or not, because a percentile is a rank in a distribution and the per-instance values throw the distribution away. Here the slow instance has only three percent of the traffic, but half of its requests are over a second and a half, which is already more than one percent of all requests, so the real fleet p99 is above one and a half seconds while the panel shows under seven hundred milliseconds. The fix is to aggregate the histogram buckets across instances first, sum by le, and compute the quantile on that. I would also keep a per-instance view to find the outlier, and I would remember that the result is only as precise as the bucket boundaries.',
    followUps: [
      {
        prompt:
          'The buckets are 0.1, 0.25, 0.5, 1, 2.5 and 5 seconds. What does that do to the p99 you compute, and how would you choose boundaries?',
        difficulty: 'advanced',
        keyPoints: [
          'histogram_quantile interpolates linearly inside the bucket holding the rank, so a p99 between 1 s and 2.5 s can be off by a large part of that range',
          'Put a boundary exactly at the SLO threshold so the SLI is a ratio of two counters and needs no interpolation',
          'More buckets cost one time series each per label combination; trade resolution against cardinality',
          'Native histograms in recent Prometheus versions give finer resolution without hand-picked boundaries',
        ],
      },
      {
        prompt:
          'The server-side p99 is healthy, yet clients report timeouts. What can a latency histogram recorded in the request handler be missing?',
        difficulty: 'expert',
        keyPoints: [
          'Time spent before the handler starts: accept queue, load balancer queue, thread-pool queue, TLS handshake',
          'Requests that never complete in the handler: rejected, timed out upstream, connection resets',
          'Network time and client-side retries, which are visible only from the client or the load balancer',
          'Coordinated omission in load tests: a generator that waits for each response before sending the next request under-samples the slow periods',
        ],
      },
    ],
    prerequisites: ['Percentiles', 'Prometheus counters and histograms'],
    versions: [
      {
        tech: 'Prometheus',
        range: '2.x and 3.x',
        note: 'The query shown uses classic histograms with le buckets. Native histograms aggregate on the same principle.',
      },
    ],
    references: [
      {
        title: 'Prometheus documentation: Histograms and summaries',
        url: 'https://prometheus.io/docs/practices/histograms/',
        kind: 'official',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 1, Describing Performance (percentiles in practice)',
      },
      {
        title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems',
        url: 'https://sre.google/sre-book/monitoring-distributed-systems/',
        kind: 'book',
      },
    ],
    hints: [
      'How many requests per minute make up 1% of the fleet traffic?',
      'Compare that with the number of slow requests instance `d` produces on its own.',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sre-observability-002',
    tags: ['distributed-tracing', 'context-propagation', 'opentelemetry', 'kafka', 'outbox'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Traces that stop at a Kafka topic',
    prompt:
      '`order-service` handles `POST /orders` and publishes an `OrderPlaced` event to Kafka through a transactional outbox: the request thread writes an outbox row, and a separate relay process publishes it. `fulfilment-service` consumes the topic in batches of up to 500 records and hands each record to a worker pool. Both services are instrumented with OpenTelemetry.\n\nIn the tracing backend every order trace ends at the outbox insert. The work done by `fulfilment-service` shows up as thousands of unrelated single-service traces.\n\nExplain how trace context is supposed to cross these boundaries, where it is lost in this design, and how you would fix and model it.',
    rubric: [
      {
        id: 'in-band',
        text: 'Explains that context (trace id, parent span id, sampling flag) travels in-band with each message: injected into Kafka record headers by the producer and extracted by the consumer, normally as a W3C traceparent header',
        weight: 3,
        level: 'must',
      },
      {
        id: 'in-process',
        text: 'Explains that inside a process the context is bound to the thread or task, so a hand-off to another thread, pool or process loses it unless it is captured and restored',
        weight: 3,
        level: 'must',
      },
      {
        id: 'locate-losses',
        text: 'Locates the breaks in this design: the outbox relay publishes from a process that never saw the request context, and the consumer worker pool runs outside the context extracted on the polling thread',
        weight: 3,
        level: 'must',
      },
      {
        id: 'outbox-fix',
        text: 'Fixes the outbox hop by persisting the serialized context with the outbox row and having the relay inject it into the record headers',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'batch-links',
        text: 'Models batch consumption correctly: a span has one parent, so a batch span uses span links to each message context, or each record gets its own processing span',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'config-causes',
        text: 'Checks configuration causes as well: mismatched propagator formats between services, an intermediary that republishes without headers, missing Kafka client instrumentation',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'sampling',
        text: 'Addresses sampling consistency: the consumer honours the propagated sampling decision, otherwise linked traces are still partial',
        weight: 1,
        level: 'senior',
      },
      {
        id: 'link-vs-child',
        text: 'Weighs parent-child against links for asynchronous work, including the effect of consumer lag on trace duration and readability',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'keep-working',
        text: 'Proposes how to keep propagation from regressing: an automated test or a metric for consumer spans with neither remote parent nor link, and trace ids in structured logs as a fallback',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Believes Kafka or the tracing backend connects producer and consumer spans by itself, for example by topic, offset or timestamps',
      'Proposes more logging as the fix without restoring propagation',
      'Suggests sampling 100% of requests as the cure for disconnected traces',
      'Makes a batch of 500 records a child span of one arbitrary message',
    ],
    explanation:
      'A trace is assembled from spans that share a trace id and name their parent span id. The backend does not guess these relations; every hop has to **carry the context forward**.\n\n**Between processes** a propagator serializes the context, normally as the W3C `traceparent` value (trace id, parent span id, flags including the sampled bit). Over HTTP it is a request header; over Kafka it is a record header. Producer instrumentation injects it, consumer instrumentation extracts it.\n\n**Inside a process** the current context is bound to the thread or task (a `ThreadLocal` in Java, a `contextvars` context in Python). Work that moves to another thread, an executor or a later callback runs without it unless the context is captured at submission and made current again when the task runs.\n\nThis design breaks the chain in three places:\n\n1. **The outbox.** The request thread only writes a database row. The relay that later calls `send` is a different process with no active span, so its produce span starts a new trace. The context has to be stored with the outbox row (for example a `traceparent` column or a headers column) and injected by the relay into the record headers.\n2. **The consumer hand-off.** Even when headers arrive, the context extracted on the polling thread is not present on the worker threads. Each task has to carry the context of its own record: extract per record and make it current around the processing, or use an executor that propagates context.\n3. **Batching.** A span has exactly one parent, but a batch of 500 records can belong to 500 traces. The OpenTelemetry messaging conventions handle this with **span links**: a batch span links to the context of each message, or each record gets its own processing span whose parent or link is that record\'s producer context.\n\nTwo configuration causes produce the same symptom and are worth ruling out: the services use different propagator formats (B3 on one side, W3C on the other), or something between them copies payloads without headers, such as a mirroring job or a dead-letter republisher. Finally, the consumer should honour the propagated sampled flag, otherwise the trace is connected but half recorded.',
    productionImplications:
      'Asynchronous hops are where most broken traces come from, and they are also where latency hides (queue time, consumer lag), so losing them removes the most valuable part of the picture. Treat propagation as a contract: persist the context wherever a message is parked (outbox rows, scheduled jobs, retry and dead-letter topics), put trace ids in structured logs so correlation survives a missing span, and watch the share of consumer spans that have neither a remote parent nor a link. Be deliberate about parent-child across a queue: a consumer that runs hours later stretches the trace and distorts duration views, which is why links are often preferred for delayed work. With tail-based sampling, late consumer spans can arrive after the sampling decision has been taken.',
    misconceptions: [
      {
        claim: 'The tracing backend joins producer and consumer spans because they refer to the same topic and offset.',
        correction:
          'Spans are related only through trace id and parent span id, or explicit links. Without propagated context the consumer span is a new root.',
      },
      {
        claim: 'Once the Kafka client is instrumented, the context reaches any code that processes the record.',
        correction:
          'Instrumentation makes the context available where the record is polled. Passing the record to another thread or pool needs explicit context propagation.',
      },
      {
        claim: 'A consumer span should always be a child of the producer span.',
        correction:
          'For batches and long-delayed processing a link is often the better model: one span can link to many producer contexts, and the producing trace does not stay open for as long as the lag lasts.',
      },
    ],
    modelAnswer:
      'Traces are joined only by ids, so every hop has to carry the context. Across processes that is the W3C traceparent, as an HTTP header or, for Kafka, a record header that the producer injects and the consumer extracts. Inside a process the context is bound to the thread, so any hand-off to another thread or process drops it unless I capture and restore it.\n\nHere I see three breaks. First the outbox: the request thread only writes a row, and the relay that publishes has never seen the request context. I would store the traceparent with the outbox row and have the relay inject it into the record headers. Second, the worker pool in the consumer: the context extracted on the polling thread is not on the worker threads, so I extract per record and make it current around the processing, or use a context-propagating executor. Third, batching: a span has one parent, so for a batch I use span links to each message context, or one processing span per record.\n\nThen I would rule out the boring causes, such as mismatched propagator formats or a job that republishes messages without headers, make sure the consumer honours the sampling flag, and add a metric for consumer spans with no remote parent or link so that this cannot regress unnoticed.',
    followUps: [
      {
        prompt: 'Would you make the consumer span a child of the producer span, or link to it? What decides?',
        difficulty: 'advanced',
        keyPoints: [
          'Parent-child gives one end-to-end trace and suits single-message, near-real-time processing',
          'Links are needed when one span relates to many messages: batches, aggregations, fan-in',
          'Long consumer lag stretches a parent-child trace and distorts duration-based views; links keep traces short',
          'Choose one convention per flow and check that the tracing backend can navigate links',
        ],
        modelAnswer:
          'It depends on cardinality and delay. For one message processed within seconds, parent-child is the most readable: one trace from the HTTP request to the fulfilment work. As soon as a span covers many messages, such as a batch, it cannot have many parents, so links are the only correct model. And when processing can lag by minutes or hours, I prefer a new trace per processing with a link back, because otherwise the original trace stays open and its duration becomes the lag. I would pick one convention per flow and confirm our backend lets people jump across links, since a link nobody can follow is not much use.',
      },
      {
        prompt:
          'Failed messages go through a retry topic and can end in a dead-letter topic that is replayed days later. How do you keep them traceable?',
        difficulty: 'advanced',
        keyPoints: [
          'The republishing code must copy the original headers, or re-inject the context, when it writes to the retry or dead-letter topic',
          'Model a late replay as a new trace linked to the original context instead of extending a trace across days',
          'Record attempt number and original topic, partition and offset as span attributes',
          'Trace retention may have expired by replay time, so keep the trace id in logs and in message metadata',
        ],
        modelAnswer:
          'Retries are another parking place for messages, so the context has to be parked with them. The code that republishes to the retry or dead-letter topic copies the original headers including traceparent. For a quick retry I keep it in the same trace with the attempt number as an attribute. For a replay days later I start a new trace and link it to the original context, because the original trace has long been closed and may already be past retention. That is also why I keep the trace id in the structured logs and in the message metadata: the link may point at a trace that no longer exists, but the id still lets me find the logs.',
      },
      {
        prompt:
          'The platform team introduces tail-based sampling in the collector tier. What changes for these asynchronous flows?',
        difficulty: 'expert',
        keyPoints: [
          'Tail sampling decides after seeing a trace, so all spans of a trace must reach the same collector instance, which needs trace-id-aware load balancing',
          'The decision is taken after a wait window; consumer spans arriving later than the window miss it and are kept or dropped inconsistently',
          'Linked traces are sampled independently, so a kept consumer trace can link to a dropped producer trace',
          'Mitigations: a longer decision window at a memory cost, policies that keep errors and slow traces, or a propagated head decision for the asynchronous path',
        ],
        modelAnswer:
          'Tail sampling buffers the spans of a trace and decides once it believes the trace is complete, so two things matter. All spans of a trace have to land on the same collector, which means trace-id-aware routing in front of the sampling tier. And the decision happens after a wait window, typically some seconds. If the consumer runs later than that, its spans arrive after the decision and we get partial traces. With links instead of parent-child the consumer side is its own trace with its own decision, which is cleaner, but then a kept consumer trace may link to a producer trace that was dropped. I would accept that for normal traffic, add policies that always keep errors and slow traces, and for flows where I need both sides I would use a head decision that is propagated in the flags so both sides agree.',
      },
    ],
    prerequisites: ['Spans and traces', 'Kafka record headers', 'Transactional outbox', 'Thread-local state'],
    versions: [],
    references: [
      {
        title: 'OpenTelemetry documentation: Context propagation',
        url: 'https://opentelemetry.io/docs/concepts/context-propagation/',
        kind: 'official',
      },
      {
        title: 'OpenTelemetry semantic conventions: Messaging spans',
        url: 'https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/',
        kind: 'spec',
      },
      { title: 'W3C Recommendation: Trace Context', url: 'https://www.w3.org/TR/trace-context/', kind: 'spec' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sre-observability-003',
    tags: ['logs', 'metrics', 'traces', 'profiling', 'telemetry-signals'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Which telemetry signal answers which question',
    prompt:
      'Each question on the left came up while operating a payment platform. Match it with the signal that answers it **most directly and at the lowest cost**. One signal is not used.',
    left: [
      {
        id: 'slo-trend',
        text: 'Has the share of failed checkout requests from real users stayed within its target over the last four weeks?',
      },
      {
        id: 'slow-hop',
        text: 'One checkout request took 9 seconds. Which of the seven services it passed through accounts for the time?',
      },
      {
        id: 'rejection-detail',
        text: 'Payment `81f3` was rejected. Which validation rule fired, and with which input values? (Tracing samples 1% of requests and this one was not sampled.)',
      },
      {
        id: 'cpu-methods',
        text: 'Inside `pricing-service`, which methods consume the CPU during the daily peak?',
      },
    ],
    right: [
      { id: 'metrics', text: 'Metrics: aggregated counters and histograms as time series' },
      { id: 'trace', text: 'A distributed trace of the request' },
      { id: 'logs', text: 'Structured log events, searchable by payment id' },
      { id: 'profile', text: 'A continuous CPU profile of the process' },
      { id: 'probe', text: 'A synthetic probe calling the public endpoint from outside' },
    ],
    pairs: {
      'slo-trend': 'metrics',
      'slow-hop': 'trace',
      'rejection-detail': 'logs',
      'cpu-methods': 'profile',
    },
    explanation:
      'Each signal trades detail against cost in a different way, and that decides which question it can answer.\n\n- **Metrics** are pre-aggregated numbers. They are cheap to keep for months and fast to query, which makes them the natural source for rates, ratios, trends and alerts: "what share of requests failed over four weeks". They cannot tell you about one particular request, because the individual events were discarded at aggregation time.\n- **Traces** record the causal path of one request across services with timing per hop. That is exactly the question "where did the 9 seconds go". They are usually sampled, so they are unreliable for "show me this specific request".\n- **Logs** are discrete events with arbitrary detail and high-cardinality fields such as a payment id. They are the place to find which rule fired and with which values for one named payment, and they are normally not sampled for business-relevant events.\n- **Profiles** attribute resource use to code locations inside a process. A trace shows that `pricing-service` took 300 ms; only a profile shows which methods burned the CPU.\n\nThe synthetic probe is unused. It tests reachability and correctness from the outside with artificial traffic, which is valuable for detecting that the front door is closed, but it does not measure real users\' failure share, follow a real request, or see inside a process.',
    productionImplications:
      'Using a signal outside its strength is expensive. Answering trend questions by counting log lines is slow and breaks when log volume is sampled or dropped under load. Putting user ids or payment ids into metric labels to answer per-entity questions explodes cardinality in the time-series database. The practical pattern is to connect the signals: alert on metrics, jump from a latency bucket to an example trace (exemplars), and from a span to the logs carrying the same trace id. That only works if trace ids are written into log events and the three systems share service and environment names.',
    misconceptions: [
      {
        claim: 'With good distributed tracing, logs are no longer needed.',
        correction:
          'Traces are usually sampled and carry limited payload. Detailed, per-entity facts and audit-relevant events still belong in logs, linked to traces by trace id.',
      },
      {
        claim: 'Metrics can answer questions about a single user or request if you add the right label.',
        correction:
          'Every distinct label value creates a new time series. Per-user or per-request labels make the metrics store unusable; that level of detail belongs in logs or traces.',
      },
    ],
    modelAnswer:
      'I pick the signal by the shape of the question. A trend or ratio over weeks is a metrics question: cheap, aggregated, long retention. Where one slow request spent its time across services is a trace. What exactly happened to one named payment, with rule and values, is a log lookup by payment id, especially since traces are sampled. And which methods burn CPU inside one service is a profile, because traces stop at the span level. A synthetic probe is useful for checking the front door from outside, but it answers none of these. In practice I connect them: alert on metrics, follow an exemplar to a trace, follow the trace id into the logs.',
    followUps: [
      {
        prompt: 'For a request-driven service and for a database host, which standard sets of metrics would you start with?',
        difficulty: 'intermediate',
        keyPoints: [
          'RED for a service: request rate, error rate, duration distribution, per endpoint',
          'USE for a resource: utilisation, saturation (queue length, wait time) and errors, per CPU, memory, disk and network',
          'RED tells you users are affected; USE helps find which resource is the constraint',
          'The four golden signals add saturation to the service view',
        ],
      },
      {
        prompt:
          'A developer adds a `customer_id` label to the request counter to "see which customers get errors". What happens, and what do you suggest instead?',
        difficulty: 'advanced',
        keyPoints: [
          'One time series per distinct combination of label values: customers × endpoints × status codes × instances',
          'Memory and query cost in Prometheus grow with active series; churn makes it worse',
          'Keep labels bounded (endpoint template, status class); put customer ids in logs or span attributes',
          'If a per-customer view is a product need, aggregate it in a system built for high-cardinality analytics',
        ],
      },
    ],
    prerequisites: ['Basic monitoring vocabulary'],
    versions: [],
    references: [
      {
        title: 'OpenTelemetry documentation: Signals',
        url: 'https://opentelemetry.io/docs/concepts/signals/',
        kind: 'official',
      },
      {
        title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems',
        url: 'https://sre.google/sre-book/monitoring-distributed-systems/',
        kind: 'book',
      },
      {
        title: 'Prometheus documentation: Metric and label naming',
        url: 'https://prometheus.io/docs/practices/naming/',
        kind: 'official',
      },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
