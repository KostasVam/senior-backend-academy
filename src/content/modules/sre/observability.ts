import { code, defineQuestions } from '@/content/define'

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
  {
    id: 'sre-observability-004',
    tags: ['prometheus', 'counters', 'rate', 'counter-reset'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'A pod restart inside a rate() window',
    prompt:
      '`payment-api` exposes the Prometheus counter `http_requests_total`. At 12:01 one pod restarts, and its counter falls from 184,200 to 0 and then climbs again. Prometheus scrapes every 15 seconds.\n\nTrue or false: `rate(http_requests_total[5m])` for that pod, evaluated at 12:03, returns a **negative** value, because the newest sample in the window is lower than the oldest one.',
    answer: false,
    explanation:
      'A counter is defined to only go up, so Prometheus treats **any decrease** between two consecutive samples as a counter reset. `rate()`, `irate()` and `increase()` handle it by assuming the counter restarted from zero: the value after the reset is added to the increase seen before it, instead of subtracting the old value.\n\nFor the restarted pod the window contains, for example, samples rising from 183,900 to 184,200, then 0, then values climbing to 1,100. The function counts 300 before the reset and 1,100 after it, and returns a positive per-second rate. What it cannot see is the requests the old process counted between its last scrape and its death; they are lost, so the rate around a restart is slightly *under*-estimated, never negative.\n\nNegative results come from using the wrong function, such as `delta()` or `deriv()` on a counter, or `rate()` on a gauge. The opposite distortion comes from aggregating first: `rate(sum(http_requests_total)[5m:])` sees the fleet total drop by 184,200 when one pod restarts, takes that as a reset of the *sum*, and produces a large false spike. That is why the Prometheus documentation says to take `rate()` first and aggregate afterwards.',
    productionImplications:
      'Reset handling is what lets counters survive deploys and crashes without corrupting dashboards, but only if every query applies `rate()` or `increase()` to the raw per-process series before summing. Recording rules that sum counters first, or exporters that expose a counter which can legitimately decrease, break this silently and show spikes at every deploy. `resets(http_requests_total[1h])` counts restarts per series, which is a useful crash-loop signal. Expect a small undercount around each restart; for exact business totals use a durable source, not a scraped counter.',
    misconceptions: [
      {
        claim: 'Deploys make request-rate graphs dip below zero or to zero because counters restart.',
        correction:
          '`rate()` detects the decrease as a reset and keeps counting from zero. Visible artefacts at deploys usually come from summing counters before taking the rate, or from series disappearing and appearing with new pod labels.',
      },
      {
        claim: 'Summing counters across pods first and then taking the rate gives the same result as the reverse, only cheaper.',
        correction:
          'After summing, one pod\'s reset looks like a reset of the whole total and is turned into a large positive spike. Rate first, then aggregate.',
      },
    ],
    modelAnswer:
      'False. A counter only goes up by definition, so Prometheus treats any drop as a reset: rate and increase assume the counter started again from zero and add the new value to what was counted before. The result is a positive rate, slightly too low because the requests between the last scrape and the crash are lost. You get negative numbers only by using delta or deriv on a counter, and you get the opposite problem, a huge false spike, if you sum the counters across pods before taking the rate. So the rule is rate first, then sum.',
    followUps: [
      {
        prompt: 'A recording rule computes `rate(sum by (job) (http_requests_total)[5m:30s])`. What does its graph look like during a rolling deploy of 12 pods, and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'Each pod restart lowers the summed value by that pod\'s counter',
          'rate() on the sum sees the drop as a counter reset and counts the whole remaining total as new increase',
          'The graph shows a series of tall false spikes, one per restarting pod',
          'Fix: sum by (job) (rate(http_requests_total[5m]))',
        ],
      },
      {
        prompt: 'How large is the undercount that a restart causes, and when would it matter?',
        difficulty: 'intermediate',
        keyPoints: [
          'Requests counted in memory after the last successful scrape and before the crash are never scraped',
          'At most one scrape interval of that pod\'s traffic per restart, here up to 15 seconds',
          'Irrelevant for rates and SLO ratios over minutes, relevant if a counter is used as an exact business total',
          'Exact totals belong in a durable store such as the database or an event log',
        ],
      },
    ],
    prerequisites: ['Prometheus metric types', 'PromQL range vectors'],
    versions: [
      {
        tech: 'Prometheus',
        range: '2.x and 3.x',
        note: 'Counter-reset handling in rate(), irate() and increase() applies to classic float counters; native histograms have their own reset hints.',
      },
    ],
    references: [
      {
        title: 'Prometheus documentation: Query functions (rate, increase, resets)',
        url: 'https://prometheus.io/docs/prometheus/latest/querying/functions/',
        kind: 'official',
      },
      {
        title: 'Prometheus documentation: Metric types',
        url: 'https://prometheus.io/docs/concepts/metric_types/',
        kind: 'official',
      },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sre-observability-005',
    tags: ['prometheus', 'histograms', 'cardinality', 'mdc', 'correlation-ids'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Odd dashboard and log observations and the mechanism behind each',
    prompt:
      'Each observation on the left was made while operating an online shop. Match it with the explanation that accounts for it. One explanation is not used.',
    left: [
      {
        id: 'flat-p99',
        text: 'During an outage, a p99 panel computed with `histogram_quantile(0.99, …)` climbs to exactly 10 s and stays flat there, while clients report waits of 30 s.',
      },
      {
        id: 'fractional',
        text: '`increase(orders_created_total[1h])` shows 2.7 for a quiet hour, although orders are only ever created one at a time.',
      },
      {
        id: 'wrong-id',
        text: 'Log lines written while handling one request sometimes carry the correlation ID of a different, earlier request.',
      },
      {
        id: 'series-growth',
        text: 'After a release, Prometheus memory doubles within a day. The new series all belong to `http_server_requests_seconds` and differ only in the `uri` label.',
      },
    ],
    right: [
      {
        id: 'top-bucket',
        text: 'The largest finite bucket boundary is 10 s, and a quantile that falls into the `+Inf` bucket is reported as that boundary.',
      },
      {
        id: 'extrapolation',
        text: 'The function extrapolates the increase between the first and last samples to cover the whole range, so the result need not be a whole number.',
      },
      {
        id: 'thread-local',
        text: 'The value lives in thread-local state, such as the logging MDC, on pooled threads and is not cleared when a request finishes.',
      },
      {
        id: 'raw-path',
        text: 'A label holds the raw request path, including order ids, instead of the route template.',
      },
      {
        id: 'summary-window',
        text: 'A summary computes its quantiles over a sliding time window inside the process, so the value lags behind real latency.',
      },
    ],
    pairs: {
      'flat-p99': 'top-bucket',
      fractional: 'extrapolation',
      'wrong-id': 'thread-local',
      'series-growth': 'raw-path',
    },
    explanation:
      'Each observation is a property of the instrumentation, not of the system being measured.\n\n- **Flat p99 at 10 s.** `histogram_quantile` can only place a quantile inside a bucket. When the rank falls into the `+Inf` bucket there is no upper bound to interpolate towards, and Prometheus returns the upper bound of the second-highest bucket, here 10 s. The panel is capped at the largest finite boundary however slow requests become. Choose boundaries that cover the timeouts you care about.\n- **2.7 orders.** `increase()` is `rate()` multiplied by the range. It takes the difference between the first and last samples inside the window and extrapolates it towards the window edges, so an integer counter can produce a fractional increase. The value is an estimate of the increase, not a count of events.\n- **Wrong correlation ID.** With Logback or Log4j 2 underneath, SLF4J\'s MDC is backed by thread-local storage. Server threads are pooled, so a value put into the MDC and not removed in a `finally` block is still there when the thread serves the next request. If the next request has no incoming ID and the filter only sets one when present, it logs the previous request\'s ID.\n- **Series growth.** Every distinct label value creates a new time series. A `uri` label with `/orders/81723` instead of `/orders/{id}` creates one series per order, multiplied by status codes, methods and instances.\n\nThe summary explanation is unused. A summary\'s sliding window does make its quantiles lag, but the panel in the first row uses `histogram_quantile`, which works on histogram buckets, and lag would not produce a value pinned at a round number.',
    productionImplications:
      'These artefacts mislead people during incidents: a capped p99 understates an outage, a fractional increase starts arguments about lost orders, a stale correlation ID sends an investigation down the wrong request, and unbounded labels can take the metrics system down when it is needed most. Put a bucket boundary at and above every timeout, label HTTP metrics with the route template (most frameworks do this unless code bypasses it), clear MDC entries in a `finally` block or use a scoped API, and alert on the active series count of the time-series database.',
    misconceptions: [
      {
        claim: 'A p99 computed from a histogram can show any latency the system produces.',
        correction:
          'It cannot exceed the largest finite bucket boundary. Beyond it the result is pinned at that boundary.',
      },
      {
        claim: '`increase()` returns the exact number of events counted in the range.',
        correction:
          'It extrapolates from the samples inside the range and can return non-integer values for integer counters. Use it for rates and trends, not for exact counts.',
      },
      {
        claim: 'MDC values disappear automatically when the request ends.',
        correction:
          'They are thread-local and live as long as the thread, which in a pool outlives the request. They have to be removed explicitly.',
      },
    ],
    modelAnswer:
      'The flat ten seconds is the histogram\'s top finite bucket: once the ninety-ninth percentile lands in the plus-infinity bucket, histogram_quantile returns the highest finite boundary, so the panel is capped. The 2.7 orders come from increase extrapolating the observed change to the full window, so it is an estimate, not a count. The wrong correlation ID is thread-local state on pooled threads: the MDC is not cleared after a request, so the next request on that thread inherits it. And the series explosion is a raw path with ids in the uri label instead of the route template. The summary explanation does not fit because the panel uses histogram buckets.',
    followUps: [
      {
        prompt: 'How would you write the servlet filter that puts a correlation ID into the MDC so that the third problem cannot happen?',
        difficulty: 'intermediate',
        keyPoints: [
          'Read the incoming ID header or generate a new one when it is missing, so a value is always set',
          'Put it into the MDC before calling the chain and remove it in a finally block',
          'Return the ID in a response header so clients can quote it',
          'Asynchronous hand-offs need the MDC copied to the worker thread and cleared there as well',
        ],
      },
      {
        prompt: 'The checkout timeout is 30 s and the SLO threshold is 300 ms. How would you choose bucket boundaries for the checkout latency histogram?',
        difficulty: 'advanced',
        keyPoints: [
          'A boundary exactly at 0.3 s so the SLI is a ratio of counters without interpolation',
          'Boundaries above the timeout, such as 30 s and 60 s, so an outage is not capped',
          'Denser boundaries where decisions are made, sparser elsewhere; each boundary costs one series per label combination',
          'Native histograms remove most of the hand-tuning where the tooling supports them',
        ],
      },
    ],
    prerequisites: ['Prometheus histograms', 'Thread pools', 'Label cardinality'],
    versions: [
      {
        tech: 'Prometheus',
        range: '2.x and 3.x',
        note: 'Behaviour described for classic histograms and float counters.',
      },
    ],
    references: [
      {
        title: 'Prometheus documentation: Query functions (histogram_quantile, increase)',
        url: 'https://prometheus.io/docs/prometheus/latest/querying/functions/',
        kind: 'official',
      },
      {
        title: 'Prometheus documentation: Metric and label naming',
        url: 'https://prometheus.io/docs/practices/naming/',
        kind: 'official',
      },
      {
        title: 'SLF4J manual: Mapped Diagnostic Context',
        url: 'https://www.slf4j.org/manual.html#mdc',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sre-observability-006',
    tags: ['python', 'contextvars', 'asyncio', 'correlation-ids', 'context-propagation'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'A request id across a thread pool, a worker thread and a task',
    prompt:
      'A service keeps the current request id in a `ContextVar` and prints it with every log line. The script below runs on **CPython 3.11** (standard build). What does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          import asyncio
          import contextvars
          from concurrent.futures import ThreadPoolExecutor

          request_id = contextvars.ContextVar("request_id", default="-")
          pool = ThreadPoolExecutor(max_workers=2)


          def log(msg):
              print(f"[{request_id.get()}] {msg}")


          def charge_card():
              log("charge card")


          async def send_receipt():
              log("send receipt")


          async def handle(rid):
              request_id.set(rid)
              log("start")
              pool.submit(charge_card).result()
              await asyncio.to_thread(charge_card)
              await asyncio.create_task(send_receipt())


          asyncio.run(handle("r-42"))
          pool.shutdown()
        `,
        expectedOutput: '[r-42] start\n[-] charge card\n[r-42] charge card\n[r-42] send receipt\n',
      },
    ],
    options: [
      {
        id: 'mixed',
        text: '`[r-42] start`, `[-] charge card`, `[r-42] charge card`, `[r-42] send receipt`',
        rationale:
          'Correct. `pool.submit` runs the function in the worker thread\'s own context, where the variable has its default. `asyncio.to_thread` copies the current context into the call, and `create_task` gives the new task a copy of the current context.',
      },
      {
        id: 'all',
        text: '`[r-42] start`, `[r-42] charge card`, `[r-42] charge card`, `[r-42] send receipt`',
        rationale:
          'This assumes context variables follow every hand-off. A plain `ThreadPoolExecutor.submit` on a standard 3.11 build does not copy the caller\'s context; the worker thread sees its own, empty context.',
      },
      {
        id: 'threads-lose',
        text: '`[r-42] start`, `[-] charge card`, `[-] charge card`, `[r-42] send receipt`',
        rationale:
          'This treats `asyncio.to_thread` like a bare executor call. `to_thread` explicitly runs the function inside `contextvars.copy_context()`, so the value arrives in the worker thread.',
      },
      {
        id: 'task-loses',
        text: '`[r-42] start`, `[-] charge card`, `[r-42] charge card`, `[-] send receipt`',
        rationale:
          'A new task does not start with an empty context. `create_task` copies the current context when no `context` argument is given, so the coroutine sees `r-42`.',
      },
      {
        id: 'same-thread-only',
        text: '`[r-42] start`, `[-] charge card`, `[-] charge card`, `[-] send receipt`',
        rationale:
          'This assumes the value is visible only to code running directly in `handle`. Tasks copy the context at creation, and `to_thread` copies it into the call.',
      },
    ],
    answer: 'mixed',
    explanation:
      'A `ContextVar` holds its value in a `contextvars.Context`. Every thread has its own current context, and every asyncio task runs in its own context. Whether a value set in `handle` is visible elsewhere depends on whether the hand-off copies the context:\n\n- **`ThreadPoolExecutor.submit`** queues the callable for a worker thread, which calls it in the worker\'s current context. On a standard build that context does not contain `request_id`, so `get()` returns the default `-`. `loop.run_in_executor` behaves the same way.\n- **`asyncio.to_thread`** is documented to propagate the current context: it wraps the call in `contextvars.copy_context().run` before handing it to the default executor, so the worker sees `r-42`.\n- **`asyncio.create_task`** takes a copy of the current context when the task is created (unless a `context` argument is passed), so `send_receipt` sees `r-42`. Changes the task makes are not visible back in `handle`, because it works on a copy.\n\nThe same mechanism is behind correlation IDs that vanish from logs written in background threads, and behind OpenTelemetry spans that lose their parent after a hand-off: Python\'s OpenTelemetry context is itself stored in a `ContextVar`.',
    productionImplications:
      'Request-scoped data (correlation IDs, tenant ids, trace context) silently disappears from any work submitted to a plain executor. Logs written there have no request id, and spans start new traces. Use `asyncio.to_thread`, or submit `contextvars.copy_context().run` with the function, or the instrumentation\'s context-propagating wrapper. Be careful on Python 3.14 free-threaded builds, where new threads inherit a copy of the context of whoever started them: a pool worker created during one request keeps that request\'s values for every later task, which is worse than an empty value because it looks plausible.',
    misconceptions: [
      {
        claim: 'A `ContextVar` is visible to all work started from the current request, like a request attribute.',
        correction:
          'It is visible only where the context is current. Tasks and `to_thread` copy it; plain executor submissions and new threads on standard builds do not.',
      },
      {
        claim: '`contextvars` is only for asyncio and behaves like a global in threaded code.',
        correction:
          'Each thread has its own current context, so a value set in one thread is not visible in another unless the context is copied explicitly.',
      },
    ],
    modelAnswer:
      'Start prints r-42. The pool submit prints a dash, because the worker thread runs in its own context and nothing copied mine across. asyncio.to_thread prints r-42, since it is documented to copy the current context into the call. And create_task copies the context when the task is created, so the receipt line has r-42 too. In practice this is why correlation IDs go missing from logs written in background threads: anywhere I submit work to an executor myself, I wrap it in copy_context().run or use a helper that does.',
    followUps: [
      {
        prompt: 'How would you make `pool.submit(charge_card)` see the request id without changing `charge_card`?',
        difficulty: 'intermediate',
        keyPoints: [
          'ctx = contextvars.copy_context(); pool.submit(ctx.run, charge_card)',
          'The copy is taken at submission time, so later changes in the caller are not seen',
          'Each submission needs its own copy; a Context cannot be entered by two threads at once',
          'OpenTelemetry and logging integrations offer wrappers that do the same',
        ],
      },
      {
        prompt: 'The service moves to a Python 3.14 free-threaded build. What changes for this script, and what new risk appears?',
        difficulty: 'advanced',
        keyPoints: [
          'On free-threaded builds sys.flags.thread_inherit_context defaults to true, so a new thread starts with a copy of the context of the caller of start()',
          'The pool creates its first worker inside submit, so that worker starts with r-42 and the second line prints r-42',
          'A worker reused for a later request still carries the context of the request that created it, so logs show a stale id',
          'Explicit copy_context().run per submission stays correct on every build',
        ],
      },
    ],
    prerequisites: ['Thread pools', 'asyncio tasks', 'Thread-local state'],
    versions: [
      {
        tech: 'Python',
        range: '3.11 to 3.14 (standard builds)',
        note: 'The output shown. On 3.14 free-threaded builds, thread_inherit_context defaults to true and a newly started pool worker inherits a copy of the starting caller\'s context.',
      },
    ],
    references: [
      {
        title: 'Python documentation: contextvars',
        url: 'https://docs.python.org/3/library/contextvars.html',
        kind: 'official',
      },
      {
        title: 'Python documentation: Coroutines and Tasks (create_task, to_thread)',
        url: 'https://docs.python.org/3/library/asyncio-task.html',
        kind: 'official',
      },
      {
        title: 'Python 3.14 documentation: threading.Thread context parameter',
        url: 'https://docs.python.org/3.14/library/threading.html',
        kind: 'official',
      },
    ],
    hints: ['Which of the three hand-offs is documented to copy the current context, and which is not?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'sre-observability-007',
    tags: ['prometheus', 'promql', 'alerting', 'recording-rules', 'vector-matching'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Recording and alerting rules for the checkout service',
    prompt:
      'These rules are loaded into Prometheus. The `checkout` job runs 12 pods that are replaced during every deploy. `http_requests_total` has the labels `job`, `instance`, `method`, `route` and `code`, and `http_request_duration_seconds` is a classic histogram with the same labels except `code`.\n\nTwo lines produce wrong results. Select **both**.',
    snippet: {
      language: 'yaml',
      code: code`
        groups:
          - name: checkout-slo
            rules:
              - record: job:http_requests:rate5m
                expr: rate(sum by (job) (http_requests_total)[5m:30s])
              - record: job:http_request_duration_seconds:p99_5m
                expr: histogram_quantile(0.99, sum by (job, le) (rate(http_request_duration_seconds_bucket[5m])))
              - alert: CheckoutErrorRatioHigh
                expr: rate(http_requests_total{job="checkout",code=~"5.."}[5m]) / rate(http_requests_total{job="checkout"}[5m]) > 0.02
                for: 5m
                labels:
                  severity: page
                annotations:
                  runbook_url: https://runbooks.example.com/checkout-errors
      `,
    },
    answer: [5, 9],
    lineNotes: {
      '7': 'This is the correct pattern: take the rate of every bucket series first, sum by `le` (and `job`) to merge the instances, then compute the quantile.',
      '10': 'Requiring the condition to hold for five minutes is a reasonable way to avoid paging on a single evaluation. It does not repair a wrong expression.',
      '12': 'Routing on a severity label is normal. Whether a 2% error ratio should page is a policy question, not a defect in the rule.',
    },
    explanation:
      '**Line 5: sum before rate.** The subquery first sums the raw counters of all pods and then applies `rate()` to that sum. When a pod is replaced, its counter disappears or starts from zero, so the summed value drops. `rate()` interprets any drop as a counter reset of the series it is looking at, here the sum, and counts the entire remaining total as new increase. Every deploy produces a burst of enormous false spikes. The Prometheus documentation is explicit: take `rate()` first, then aggregate.\n\n```\nsum by (job) (rate(http_requests_total[5m]))\n```\n\n**Line 9: vector matching on all labels.** A binary operator between two instant vectors matches elements that have exactly the same label set (the metric name is already dropped by `rate()`). The numerator contains only series with a 5xx `code`, and each of them finds exactly one partner in the denominator: the same series. Every result is that series divided by itself, 1.0 whenever it had any 5xx in the window and `NaN` otherwise. The alert therefore pages whenever any pod returns any 5xx on any route for five minutes, regardless of how many requests succeeded. Aggregate both sides to the same labels before dividing:\n\n```\nsum by (job) (rate(http_requests_total{job="checkout",code=~"5.."}[5m]))\n  / sum by (job) (rate(http_requests_total{job="checkout"}[5m])) > 0.02\n```\n\nLine 7 is correct and is the pattern to imitate: rate per bucket series, sum by `le`, then the quantile.',
    productionImplications:
      'Both defects look plausible in review and both are invisible while nothing unusual happens. The first one turns the request-rate dashboard into noise at every deploy, so people learn to ignore spikes. The second one pages for a single failed request and teaches the on-call engineer to ignore the error alert, which is worse than having none. Test rules with `promtool test rules` and synthetic series that include a counter reset and a mix of status codes, and query new alert expressions against real data before enabling them, looking at both the value and the label set of the result.',
    misconceptions: [
      {
        claim: 'Dividing the 5xx rate by the total rate gives the error ratio without further aggregation.',
        correction:
          'PromQL matches series by identical label sets. With a `code` label on both sides, each 5xx series is divided by itself. Aggregate away `code` (and usually `instance`) on both sides first.',
      },
      {
        claim: 'Summing counters before taking the rate is just a cheaper way to get the same number.',
        correction:
          'After summing, the reset of one member looks like a reset of the total and `rate()` turns it into a large spike.',
      },
    ],
    modelAnswer:
      'Two lines are wrong. Line five sums the counters across pods and then takes the rate of the sum. When a pod is replaced, the sum drops, rate takes that as a counter reset and adds the whole remaining total as increase, so every deploy shows huge spikes. It has to be rate first, then sum by job. Line nine divides two vectors that still carry the code label. PromQL matches on identical label sets, so each 5xx series is divided by itself and the ratio is one whenever there is any error, which pages on a single failure. Both sides need a sum by job before the division. Line seven is the correct pattern for comparison.',
    followUps: [
      {
        prompt: 'How would you catch mistakes like these before the rules reach production?',
        difficulty: 'advanced',
        keyPoints: [
          'promtool check rules for syntax, promtool test rules with input series and expected alerts',
          'Test data that includes a counter reset and several status codes and instances',
          'Run new expressions against real data and inspect the label set of the result, not only the value',
          'Review alert rules like code, with a link from each alert to its runbook and SLO',
        ],
      },
      {
        prompt: 'After the fix the error ratio is correct, but at night the alert still fires on a handful of failures. What is going on and what would you change?',
        difficulty: 'advanced',
        keyPoints: [
          'With little traffic a few failures are a large ratio; the ratio is statistically meaningless at low volume',
          'Add a minimum request count or a minimum number of failures to the condition',
          'Prefer burn-rate alerts over the SLO window to a fixed ratio threshold',
          'Synthetic traffic gives a steady denominator for important journeys',
        ],
      },
    ],
    prerequisites: ['PromQL vector matching', 'Counter resets', 'Prometheus recording and alerting rules'],
    versions: [
      {
        tech: 'Prometheus',
        range: '2.x and 3.x',
        note: 'Subquery syntax requires Prometheus 2.7 or later.',
      },
    ],
    references: [
      {
        title: 'Prometheus documentation: Operators (vector matching)',
        url: 'https://prometheus.io/docs/prometheus/latest/querying/operators/',
        kind: 'official',
      },
      {
        title: 'Prometheus documentation: Query functions (rate)',
        url: 'https://prometheus.io/docs/prometheus/latest/querying/functions/',
        kind: 'official',
      },
      {
        title: 'Prometheus documentation: Unit testing for rules',
        url: 'https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/',
        kind: 'official',
      },
    ],
    hints: [
      'What does `rate()` conclude when the value it looks at goes down?',
      'Which labels do the two sides of the division share?',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sre-observability-008',
    tags: ['prometheus', 'histograms', 'percentiles', 'sli'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a classic Prometheus histogram can and cannot tell you',
    prompt:
      '`http_request_duration_seconds` is a classic Prometheus histogram with the bucket boundaries 0.05, 0.1, 0.3, 1 and 3 seconds, plus `+Inf`. It is exported by every instance of a service with the labels `instance`, `route` and `method`.\n\nWhich statements are correct? Select all that apply.',
    options: [
      {
        id: 'mean',
        text: '`rate(http_request_duration_seconds_sum[5m]) / rate(http_request_duration_seconds_count[5m])` is the mean duration of the requests observed in the last 5 minutes.',
        rationale:
          'Correct. `_sum` accumulates the observed durations and `_count` the number of observations. The ratio of their rates is total time divided by number of requests over the window.',
      },
      {
        id: 'le-ratio',
        text: '`rate(http_request_duration_seconds_bucket{le="0.3"}[5m]) / rate(http_request_duration_seconds_count[5m])` is the share of requests that took 300 ms or less.',
        rationale:
          'Correct. Buckets are cumulative: the `le="0.3"` counter counts every observation less than or equal to 0.3 s. Because 0.3 is a real boundary, there is no interpolation error and the share is a plain ratio of counters, which is why SLO thresholds should coincide with a boundary.',
      },
      {
        id: 'series-cost',
        text: 'A new boundary at 0.25 s adds one time series per existing combination of `instance`, `route` and `method`.',
        rationale:
          'Correct. Each bucket is its own `_bucket` series per label combination. Bucket count multiplies the cardinality of the metric, which is the cost side of finer resolution.',
      },
      {
        id: 'exact-quantile',
        text: '`histogram_quantile(0.99, ...)` returns the exact duration of the request at the 99th percentile rank, because the histogram keeps a sample of the raw observations.',
        rationale:
          'The histogram keeps no raw observations, only bucket counters, a sum and a count (Prometheus histogram documentation). `histogram_quantile` finds the bucket holding the rank and interpolates linearly inside it, so the result is an estimate whose error depends on the bucket width.',
      },
      {
        id: 'non-cumulative',
        text: 'The `le="0.3"` counter counts only requests that took more than 0.1 s and at most 0.3 s, so `_count` is the sum of all the `_bucket` series.',
        rationale:
          'Prometheus histogram buckets are cumulative. The `le="0.3"` bucket includes everything at or below 0.3 s, also the requests counted in the 0.05 and 0.1 buckets, and `_count` equals the `le="+Inf"` bucket, not the sum of all buckets.',
      },
      {
        id: 'sum-not-additive',
        text: 'The `_bucket` series can be summed across instances before computing a quantile, but the `_sum` series cannot, so a fleet-wide mean needs per-instance means.',
        rationale:
          '`_sum` and `_count` are counters like the buckets and can be summed across instances. Averaging per-instance means would weight a quiet instance as heavily as a busy one, which is the wrong way round.',
      },
    ],
    answer: ['mean', 'le-ratio', 'series-cost'],
    explanation:
      'A classic histogram is a set of counters per label combination:\n\n- one `_bucket` counter per boundary, counting observations **less than or equal to** that boundary (cumulative), plus `le="+Inf"`, which equals the total count;\n- `_count`, the number of observations;\n- `_sum`, the total of the observed values.\n\nEverything that can be computed exactly is a ratio or sum of these counters: the mean (`_sum` over `_count`), the share of requests at or below a boundary (bucket over count), request rates. All of them can be aggregated across instances first, because adding counters is meaningful.\n\nWhat cannot be computed exactly is a quantile. `histogram_quantile` locates the bucket that contains the requested rank and assumes the observations are spread evenly inside it. With boundaries at 1 and 3 seconds, a p99 that falls between them can be off by most of that 2-second range. It never returns "the duration of a request", only an interpolated estimate.\n\nThe cost side is cardinality: each boundary is a separate series for every label combination, so ten boundaries on a metric with 2,000 label combinations is 20,000 bucket series plus `_sum` and `_count`.',
    productionImplications:
      'Define latency SLIs as "share of requests faster than X" and put a boundary exactly at X. That SLI is exact, can be aggregated across instances and windows, and feeds burn-rate alerts directly, while a p99 is an interpolated number that is hard to aggregate over time. Choose boundaries deliberately around the SLO threshold and the timeouts, and keep label sets small, because every boundary multiplies the series count. Native histograms in recent Prometheus versions reduce the hand-tuning but need support across the pipeline.',
    misconceptions: [
      {
        claim: 'A p99 from `histogram_quantile` is as precise as one computed from raw request logs.',
        correction:
          'It is interpolated within a bucket. Its precision is bounded by the bucket width around the 99th rank.',
      },
      {
        claim: 'Histogram buckets count observations between two neighbouring boundaries.',
        correction:
          'In Prometheus they are cumulative: each bucket counts all observations at or below its boundary.',
      },
    ],
    modelAnswer:
      'A classic histogram is just counters: cumulative buckets, a count and a sum. Anything that is a ratio of counters is exact and can be summed across instances, so sum over count is the mean, and the bucket at 0.3 over the count is exactly the share of requests at or under three hundred milliseconds. That is why I put a boundary at the SLO threshold. Quantiles are the estimate: histogram_quantile interpolates inside a bucket, so a p99 between one and three seconds is only roughly right. And each extra boundary is another series per label combination, which is the price of resolution.',
    followUps: [
      {
        prompt: 'Why is "share of requests under 300 ms" a better SLI than "p99 under 300 ms" when you want to compute an error budget over 30 days?',
        difficulty: 'advanced',
        keyPoints: [
          'The share is a ratio of good to total events and aggregates exactly over instances and over time',
          'A p99 of a month cannot be computed from daily or per-instance p99 values',
          'Each slow request consumes a defined amount of budget, which is what burn-rate alerting needs',
          'A boundary at 300 ms makes the SLI exact; the p99 stays interpolated',
        ],
      },
      {
        prompt: 'What do native histograms change compared with classic ones, and what should a team check before adopting them?',
        difficulty: 'advanced',
        keyPoints: [
          'Exponential buckets chosen automatically, giving high resolution without hand-picked boundaries',
          'One series per label combination instead of one per bucket',
          'Every component in the pipeline (client library, Prometheus, remote storage, dashboards) must support them',
          'Existing queries and recording rules written against _bucket series need migration',
        ],
      },
    ],
    prerequisites: ['Prometheus counters', 'Percentiles'],
    versions: [
      {
        tech: 'Prometheus',
        range: '2.x and 3.x',
        note: 'Classic histograms. Prometheus 3 normalises le label values to float form (for example "1" becomes "1.0"); the boundary 0.3 is unaffected.',
      },
    ],
    references: [
      {
        title: 'Prometheus documentation: Histograms and summaries',
        url: 'https://prometheus.io/docs/practices/histograms/',
        kind: 'official',
      },
      {
        title: 'Prometheus documentation: Metric types',
        url: 'https://prometheus.io/docs/concepts/metric_types/',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'a8afa6f97bd584a6', limitations: 'Options reworded to remove answer cues on 2026-12-07; new distractors checked against the Prometheus histogram documentation.' },
  },
  {
    id: 'sre-observability-009',
    tags: ['opentelemetry', 'java', 'spans', 'context-propagation', 'tracing'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'A manual OpenTelemetry span around a call made on an executor',
    prompt:
      'Complete the method, written against the OpenTelemetry Java API, so that:\n\n- the `charge-card` span is the parent of spans created on the calling thread **and** of spans created by `provider.charge` on `executor`;\n- a failure marks the span as failed, so the tracing backend counts it in error rates;\n- the span is always ended exactly once.',
    template: {
      language: 'java',
      code: code`
        Receipt charge(ChargeRequest request) throws Exception {
            Span span = tracer.spanBuilder("charge-card").setSpanKind(SpanKind.CLIENT).startSpan();
            try (Scope scope = {{current}}) {
                span.setAttribute("payment.provider", provider.name());
                Future<Receipt> receipt = executor.submit({{task}});
                return receipt.get(2, TimeUnit.SECONDS);
            } catch (Exception e) {
                span.recordException(e);
                {{status}};
                throw e;
            } finally {
                {{finish}};
            }
        }
      `,
    },
    blanks: [
      {
        id: 'current',
        options: [
          {
            id: 'make-current',
            text: '`span.makeCurrent()`',
            rationale:
              'Correct. It makes a context containing this span the current context on this thread and returns a `Scope`; closing the scope restores the previous context.',
          },
          {
            id: 'context-current',
            text: '`Context.current().makeCurrent()`',
            rationale:
              'This re-activates the context that is already current, which does not contain the new span. Child spans would attach to whatever was current before.',
          },
          {
            id: 'new-span',
            text: '`tracer.spanBuilder("scope").startSpan().makeCurrent()`',
            rationale:
              'This starts a second span that is never ended and makes it current, so children attach to it instead of `charge-card`.',
          },
        ],
        answer: 'make-current',
      },
      {
        id: 'task',
        options: [
          {
            id: 'wrap',
            text: '`Context.current().wrap(() -> provider.charge(request))`',
            rationale:
              'Correct. `Context.current()` is evaluated on the calling thread, where the span is current, and `wrap` returns a `Callable` that makes that context current while it runs on the worker thread.',
          },
          {
            id: 'plain',
            text: '`() -> provider.charge(request)`',
            rationale:
              'The lambda runs on a pool thread whose current context is empty, so spans created inside `provider.charge` start a new trace.',
          },
          {
            id: 'late-capture',
            text: '`() -> { try (Scope s = Context.current().makeCurrent()) { return provider.charge(request); } }`',
            rationale:
              'Here `Context.current()` is evaluated inside the lambda, on the worker thread, where it is empty. The capture has to happen before the hand-off.',
          },
        ],
        answer: 'wrap',
      },
      {
        id: 'status',
        options: [
          {
            id: 'error-status',
            text: '`span.setStatus(StatusCode.ERROR)`',
            rationale:
              'Correct. Span status is the field the specification defines for failure. `recordException` only adds an exception event and does not change the status.',
          },
          {
            id: 'error-attribute',
            text: '`span.setAttribute("error", true)`',
            rationale:
              'An `error` tag was an OpenTracing convention. In OpenTelemetry it is an ordinary attribute; backends compute error rates from the span status.',
          },
          {
            id: 'event',
            text: '`span.addEvent("error")`',
            rationale:
              'An event is a timestamped annotation. Like `recordException`, it leaves the status unset, so the span still counts as successful.',
          },
        ],
        answer: 'error-status',
      },
      {
        id: 'finish',
        options: [
          {
            id: 'end',
            text: '`span.end()`',
            rationale:
              'Correct. Ending the span in `finally` records its end time on every path, success or failure, exactly once.',
          },
          {
            id: 'close-scope',
            text: '`scope.close()`',
            rationale:
              '`scope` is not visible in `finally`, and try-with-resources has already closed it. Closing a scope only restores the previous context; it does not end the span.',
          },
          {
            id: 'unset',
            text: '`span.setStatus(StatusCode.UNSET)`',
            rationale:
              'The specification says an attempt to set the status to `UNSET` should be ignored, and nothing ends the span, so it is never exported.',
          },
        ],
        answer: 'end',
      },
    ],
    explanation:
      'Three separate things are managed here, and the API keeps them apart on purpose.\n\n- **Span lifetime.** `startSpan()` starts timing; `end()` stops it and hands the span to the exporter. A span that is never ended is never exported. Putting `end()` in `finally` covers every path.\n- **Current context.** Starting a span does not make it current. `span.makeCurrent()` installs a context containing the span on this thread and returns a `Scope`; spans started while it is current become children. Try-with-resources closes the scope, restoring the previous context, before the `catch` and `finally` blocks run, which is fine because they use the `span` variable directly.\n- **Crossing threads.** The current context is thread-bound. `Context.current().wrap(callable)` captures the context *on the calling thread* and re-installs it on the worker thread for the duration of the call. Capturing inside the lambda is too late. Wrapping the executor once with `Context.taskWrapping(executor)` achieves the same for every submission.\n\n**Status.** `recordException` adds an `exception` event with type, message and stack trace, but the specification leaves setting the status to the caller. Without `setStatus(StatusCode.ERROR)` the span is reported as successful and the failure is invisible in error-rate views.',
    productionImplications:
      'Manual spans are where most instrumentation bugs live: spans that are never ended leak memory in the SDK and never appear, spans that are not made current leave children orphaned, executor hand-offs start new traces, and failures recorded only as events make error rates look healthy. Prefer auto-instrumentation where it exists, wrap executors once at construction with `Context.taskWrapping`, and add a test that asserts the parent-child structure and status of exported spans with an in-memory exporter.',
    misconceptions: [
      {
        claim: 'Starting a span makes it the parent of everything that happens next.',
        correction:
          'Only a span in the current context becomes the parent. `makeCurrent()` is a separate step, and it applies to the current thread only.',
      },
      {
        claim: '`recordException` marks the span as failed.',
        correction:
          'It adds an exception event. The status has to be set to `ERROR` explicitly.',
      },
    ],
    modelAnswer:
      'There are three separate concerns. The span has to be made current with makeCurrent in a try-with-resources, so children on this thread attach to it. For the executor I capture the context before the hand-off with Context.current().wrap, because the worker thread has an empty context and capturing inside the lambda would be too late. On failure I record the exception and set the status to ERROR, since recordException alone only adds an event. And span.end() goes into finally so it runs exactly once on every path. In a real service I would wrap the executor once with Context.taskWrapping instead of wrapping each task.',
    followUps: [
      {
        prompt: 'When would you use `SpanKind.CLIENT`, `INTERNAL` or `PRODUCER` for a span like this one?',
        difficulty: 'intermediate',
        keyPoints: [
          'CLIENT for a synchronous outgoing remote call whose response is awaited',
          'INTERNAL for work that stays inside the process',
          'PRODUCER for sending a message to a broker without waiting for processing',
          'Backends use the kind to build service maps and to pair client and server spans',
        ],
      },
      {
        prompt: 'The `get` call times out after 2 seconds, but the task keeps running on the executor. What does the trace look like, and is that a problem?',
        difficulty: 'advanced',
        keyPoints: [
          'charge-card ends after about 2 s with status ERROR from the TimeoutException',
          'The provider span inside the task continues and ends later, outside the parent\'s time range',
          'The trace is still connected but shows a child outliving its parent, which reveals that timeouts do not cancel work',
          'Cancel the future or propagate a deadline to the provider call so the work stops',
        ],
      },
    ],
    prerequisites: ['Spans and traces', 'Thread-local state', 'Java executors'],
    versions: [
      {
        tech: 'OpenTelemetry Java API',
        range: '1.x',
        note: 'Span, Scope, Context.wrap and Context.taskWrapping are part of the stable API.',
      },
    ],
    references: [
      {
        title: 'OpenTelemetry documentation: Java instrumentation API',
        url: 'https://opentelemetry.io/docs/languages/java/api/',
        kind: 'official',
      },
      {
        title: 'OpenTelemetry specification: Tracing API (span status, record exception)',
        url: 'https://opentelemetry.io/docs/specs/otel/trace/api/',
        kind: 'spec',
      },
      {
        title: 'OpenTelemetry documentation: Context propagation',
        url: 'https://opentelemetry.io/docs/concepts/context-propagation/',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sre-observability-010',
    tags: ['tracing', 'latency-attribution', 'curl', 'sampling', 'critical-path'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Where did 958 milliseconds go?',
    prompt:
      'Users of a fictional banking app report that opening a monthly statement often takes about a second. The dashboard for the `statements-service` endpoint, built from server spans, shows p99 = 380 ms.\n\nAn engineer reproduces one slow request from a test host with `curl`. The request carries a `traceparent` header with the sampled flag set, and the services use a parent-based sampler, so this request is traced end to end. Otherwise traces are head-sampled at 1 percent. Both exhibits describe the same request. In the trace, times are in milliseconds from the start of the ingress proxy span.\n\nAttribute the 958 ms: where did the time go, and how sure can you be? Explain why the dashboard and the sampled traces understate what users see. Then say which measurements you would take next to decide between the explanations.',
    exhibits: [
      {
        id: 'curl',
        kind: 'code',
        language: 'plaintext',
        title: 'curl -w timings for the request (seconds, each measured from the start)',
        command: 'curl -s -o /dev/null -w "@timings.txt" https://api.example.test/v1/statements/2026-11',
        code: code`
          time_namelookup:    0.312
          time_connect:       0.334
          time_appconnect:    0.402
          time_pretransfer:   0.403
          time_starttransfer: 0.951
          time_total:         0.958
        `,
      },
      {
        id: 'trace',
        kind: 'trace',
        title: 'Trace of the same request',
        spans: [
          { id: 'ingress', service: 'ingress-proxy', op: 'GET /v1/statements/{month}', startMs: 0, durMs: 541 },
          { id: 'upstream', parent: 'ingress', service: 'ingress-proxy', op: 'upstream request to statements-service', startMs: 170, durMs: 369 },
          { id: 'svc', parent: 'upstream', service: 'statements-service', op: 'GET /v1/statements/{month}', startMs: 176, durMs: 358 },
          { id: 'db', parent: 'svc', service: 'statements-service', op: 'SELECT statement_lines', startMs: 182, durMs: 41 },
          { id: 'accounts', parent: 'svc', service: 'statements-service', op: 'GET accounts-service /accounts/{id}', startMs: 225, durMs: 88 },
          { id: 'fx', parent: 'svc', service: 'statements-service', op: 'GET fx-rates /rates', startMs: 225, durMs: 64 },
          { id: 'render', parent: 'svc', service: 'statements-service', op: 'render statement', startMs: 315, durMs: 215 },
        ],
      },
    ],
    rubric: [
      { id: 'client-phases', text: 'Turns the cumulative curl timings into phases: DNS about 312 ms, TCP connect 22 ms, TLS 68 ms, waiting for the first byte 548 ms, body 7 ms; about 400 ms pass before the server receives anything', weight: 3, level: 'must' },
      { id: 'server-path', text: 'Reads the trace along the critical path: about 170 ms inside the proxy before the upstream request starts, then the service (358 ms) with the query (41), accounts (88, while fx-rates runs in parallel and is off the path) and render (215); the remaining few milliseconds are network and uninstrumented time', weight: 3, level: 'must' },
      { id: 'visibility', text: 'Explains why server-side views understate user latency: DNS, connection setup and TLS happen before any server span starts, the service dashboard starts at the service span and misses the proxy wait, and 1 percent head sampling is random so slow requests are rarely kept', weight: 2, level: 'must' },
      { id: 'next', text: 'Proposes measurements that discriminate between explanations: repeat the curl to see whether DNS is a cache miss, check whether clients reuse connections, read the proxy\'s upstream connection and pending-request metrics, and compare proxy and service span percentiles', weight: 2, level: 'must' },
      { id: 'shares', text: 'States the shares (DNS about a third, proxy wait about a sixth, render about a fifth) and what each candidate fix could save, rather than optimising the largest single span by default', weight: 2, level: 'senior' },
      { id: 'population', text: 'Notes that one request is one sample: confirms the pattern with client-side timings from real users (for example real-user monitoring or client spans) and with tail sampling that keeps slow traces', weight: 2, level: 'senior' },
      { id: 'reuse', text: 'Connects the client phases to connection reuse: with keep-alive or HTTP/2 a returning client skips DNS, TCP and TLS, so new-connection rate, DNS caching and TTLs may matter more than server code', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Adds up all span durations and treats the sum as the request time',
      'Concludes that the service is fast because its p99 is 380 ms',
      'Starts optimising the render step without accounting for the time outside the service',
      'Treats a single traced request as the distribution',
    ],
    explanation:
      '**Client side.** curl reports each timing from the start of the operation, so phases are differences: DNS lookup 312 ms, TCP connect 334 − 312 = 22 ms, TLS handshake 402 − 334 = 68 ms, then 548 ms from sending the request (403) until the first byte (951), and 7 ms for the body. About 400 ms, two fifths of the total, are spent before the server sees the request. No server span can show them.\n\n**Server side.** The ingress proxy span (541 ms) fits inside the 548 ms wait; the remaining 7 ms are network in both directions. Within the proxy, the upstream request starts only at 170 ms. That gap is proxy time before forwarding: typically a wait for an upstream connection or a queue in the proxy, but the trace alone does not say which. The service span (358 ms) has a critical path of query (41), accounts (88) and render (215), 344 ms in all, with 14 ms of gaps. fx-rates (64 ms) runs in parallel with accounts and finishes first, so it is not on the critical path; making it faster saves nothing.\n\n**Shares of 958 ms.** DNS about 33 percent, connect and TLS about 9 percent, proxy wait about 18 percent, render about 22 percent, accounts about 9 percent, query about 4 percent.\n\n**Why the dashboard says 380 ms.** It is built from the service span, which starts after DNS, TLS and the proxy wait. Sampling adds a second bias: head sampling decides at random when the trace starts, so slow requests are kept at the same 1 percent as fast ones, and the rare slow trace is easy to miss. Tail sampling can keep slow and failed traces, but it still sees only what the servers record.\n\n**Next measurements.** Repeat the curl a few times: if DNS drops to a few milliseconds, the first lookup was a resolver cache miss, and how often real clients miss (short TTLs, new connections) becomes the question. Check whether clients reuse connections; a client that reconnects pays DNS, TCP and TLS on every request. Read the proxy\'s upstream connection metrics (active against the maximum, pending requests) for the 170 ms gap. Compare the proxy span and service span percentiles over many requests. Get client-side timings from real users to see the distribution rather than one request.',
    productionImplications:
      'Server-side latency dashboards measure what servers can see, and users experience more: name resolution, connection and TLS setup, proxies and queues before the first instrumented span. Measure latency at the edge (proxy spans or access logs with upstream timing) as well as in services, collect client-side timings, and alert on the user-facing number. Configure sampling so slow and failed traces are kept, and check connection reuse and DNS caching before tuning service code.',
    misconceptions: [
      {
        claim: 'A trace shows the whole latency the user experienced.',
        correction: 'A trace starts with the first instrumented span. DNS, TCP and TLS on the client, and any queue before the first span, are outside it.',
      },
      {
        claim: 'The longest span is the one to optimise.',
        correction: 'Only spans on the critical path add to the end-to-end time. A long span that runs in parallel with a longer one can be shortened without any gain.',
      },
    ],
    modelAnswer:
      'curl gives cumulative times, so I take differences: about 312 ms of DNS, 22 of TCP, 68 of TLS, then 548 ms waiting for the first byte. So roughly 400 ms pass before the server sees anything, and no server span can show that. In the trace the proxy holds the request for 170 ms before it even calls the service, then the service takes 358 ms along query, accounts and render; fx-rates runs alongside accounts and is off the critical path. The dashboard starts at the service span, so it misses both DNS and the proxy wait, and one percent random sampling rarely keeps a slow trace. This is also one request. Next I would repeat the curl to see whether DNS was a cache miss, check whether clients reuse connections, look at the proxy\'s upstream pool and pending metrics, and get client-side timings from real users.',
    followUps: [
      {
        prompt: 'The repeated curl shows DNS at 2 ms and the proxy gap at 3 ms, but users still report slow statements. What do you look at now?',
        difficulty: 'expert',
        keyPoints: [
          'The test host now has a warm resolver cache and a warm proxy; real users may not',
          'Client-side timings from real users show how often DNS and connection setup are slow',
          'Proxy metrics over time show whether the upstream wait appears under load only',
          'Tail-sampled slow traces show where the server time goes in the bad cases',
        ],
        modelAnswer:
          'A repeat from the same host is warm: its resolver has cached the name and the proxy may have idle connections, so it tells me the slow case is intermittent, not that it is gone. I need the population, so I would look at client-side timings from real users to see how often DNS and connection setup are slow, proxy upstream metrics over time to see if the wait appears at peak load, and tail-sampled slow traces to see where server time goes in exactly the bad requests.',
      },
      {
        prompt: 'Your team proposes raising head sampling from 1 to 20 percent to catch slow requests. What do you think?',
        difficulty: 'expert',
        keyPoints: [
          'Head sampling is still random: slow requests are kept at 20 percent, like fast ones',
          'Cost grows twentyfold in storage and processing for mostly ordinary traces',
          'Tail sampling keyed on latency or errors keeps the interesting traces at lower cost',
          'Neither shows client-side DNS and TLS time',
        ],
        modelAnswer:
          'It helps a little at high cost. Head sampling decides before anyone knows the request will be slow, so a twentyfold increase in traces mostly stores fast, ordinary requests. Tail sampling that keeps traces above a latency threshold or with errors targets exactly the requests we care about, at the price of running a stateful collector. And neither fixes the bigger blind spot here, which is time on the client before the first server span.',
      },
    ],
    prerequisites: ['Spans and traces', 'DNS, TCP and TLS connection setup', 'Latency percentiles'],
    versions: [{ tech: 'OpenTelemetry', range: '1.x', note: 'Head and tail sampling as described in the OpenTelemetry sampling concepts.' }],
    references: [
      { title: 'Everything curl: write-out variables (time_namelookup, time_connect, time_appconnect, time_starttransfer)', url: 'https://everything.curl.dev/usingcurl/verbose/all-variables.html', kind: 'official' },
      { title: 'OpenTelemetry documentation: Sampling (head and tail sampling)', url: 'https://opentelemetry.io/docs/concepts/sampling/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Traces (spans, parent span id, timestamps)', url: 'https://opentelemetry.io/docs/concepts/signals/traces/', kind: 'official' },
      { title: 'W3C Trace Context: the traceparent header and its sampled flag', url: 'https://www.w3.org/TR/trace-context/', kind: 'spec' },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'An independent model checked the trace arithmetic by re-running exhibit_checks.py, and the claims against the OpenTelemetry and curl write-out documentation; findings applied and re-reviewed. The trace is constructed, not captured from a real system. No human expert review.',
      fingerprint: 'bb5e88e87157fd06',
    },
  },
  {
    id: 'sre-observability-011',
    tags: ['tracing', 'critical-path', 'latency-attribution', 'parallel-calls'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'The effect of a faster span on a request with parallel calls',
    prompt:
      'The trace shows a typical `GET /search` request of a fictional catalogue service, 620 ms end to end. `search-service` calls the index, the ads service and the personalization service in parallel and renders the page when all three have answered.\n\nThe team proposes caching index results, which would bring `index.query` down from 400 ms to about 100 ms and change nothing else. What end-to-end latency should they expect for requests like this one?',
    exhibits: [
      {
        id: 'trace',
        kind: 'trace',
        title: 'Trace of one GET /search request (ms from the start of the root span)',
        spans: [
          { id: 'root', service: 'search-service', op: 'GET /search', startMs: 0, durMs: 620 },
          { id: 'cache', parent: 'root', service: 'search-service', op: 'cache.get query', startMs: 2, durMs: 10 },
          { id: 'index', parent: 'root', service: 'search-service', op: 'index.query', startMs: 14, durMs: 400 },
          { id: 'ads', parent: 'root', service: 'search-service', op: 'ads.fetch', startMs: 14, durMs: 250 },
          { id: 'perso', parent: 'root', service: 'search-service', op: 'personalization.rank', startMs: 14, durMs: 320 },
          { id: 'render', parent: 'root', service: 'search-service', op: 'render results', startMs: 416, durMs: 200 },
        ],
      },
    ],
    options: [
      {
        id: 'perso-bound',
        text: 'About 540 ms: the parallel stage now waits for personalization.rank at 320 ms, so the request saves 80 ms rather than 300.',
        rationale:
          'Correct. The parallel stage ends when its slowest call ends. With the index at 100 ms, personalization (320 ms) becomes the slowest, so the stage shrinks from 400 to 320 ms and the request from 620 to 540 ms.',
      },
      {
        id: 'subtract',
        text: 'About 320 ms: index.query is the longest span, so removing 300 ms from it removes 300 ms from the end-to-end latency of the request.',
        rationale:
          'This treats the index call as if it were alone on the critical path. The ads and personalization calls run at the same time and are still there; the stage cannot finish before the slowest of them.',
      },
      {
        id: 'ads-bound',
        text: 'About 470 ms: once the index is fast, the ads call becomes the slowest part of the parallel stage, so the stage takes 250 ms instead of 400.',
        rationale:
          'The ads call (250 ms) is not the next slowest: personalization takes 320 ms. Reading the second-longest span correctly is what the waterfall is for.',
      },
      {
        id: 'unchanged',
        text: 'About 620 ms: the three calls run in parallel, so making one of them faster cannot change the end-to-end time until all three are faster.',
        rationale:
          'A parallel stage lasts as long as its slowest member, and the index is that member. Shortening it does help, until the next slowest call takes over.',
      },
      {
        id: 'sum',
        text: 'About 460 ms: the child spans add up to 1,180 ms, the cache removes 300 ms of that, about a quarter, so the request gets a quarter faster.',
        rationale:
          'Span durations of parallel calls overlap, so their sum is not a latency. The request took 620 ms, which is the critical path, not the total of all spans.',
      },
    ],
    answer: 'perso-bound',
    explanation:
      'End-to-end latency is the length of the **critical path**: the chain of work that nothing else overlaps. Here the request runs 2 ms of setup, the cache lookup (10 ms), a 2 ms gap, the parallel stage, a 2 ms gap, rendering (200 ms) and 4 ms to finish: 2 + 10 + 2 + 400 + 2 + 200 + 4 = 620 ms.\n\nThe parallel stage lasts as long as its slowest call. Today that is `index.query` at 400 ms. After the change the three calls take 100, 250 and 320 ms, so the stage takes 320 ms and the request 2 + 10 + 2 + 320 + 2 + 200 + 4 = 540 ms. The saving is 80 ms, not 300: the cache shortens the index call but personalization becomes the new limit.\n\nThe sum of all child spans (10 + 400 + 250 + 320 + 200 = 1,180 ms) is not a latency, because parallel spans overlap. It can be read as work done, which matters for capacity, but not as waiting time.',
    productionImplications:
      'Estimate the gain of a latency fix from the critical path before building it: a fix to the longest parallel call saves only the difference to the next-longest. Pairing the cache with a time limit on personalization, or starting rendering of the parts that are ready, may be worth more. After the change, look at the distribution, not one trace: with a cache, index latency becomes bimodal (hits and misses), and misses keep the old critical path.',
    misconceptions: [
      {
        claim: 'Removing X ms from a span removes X ms from the request.',
        correction: 'Only while that span stays on the critical path. In a parallel stage the next-slowest call caps the gain.',
      },
      {
        claim: 'Adding up span durations gives the time a request spent in each service.',
        correction: 'Spans of parallel calls overlap. Their sum measures work, not elapsed time.',
      },
    ],
    modelAnswer:
      'About 540 ms. The three calls run in parallel, so that stage lasts as long as the slowest one. Today that is the index at 400 ms; after caching it is personalization at 320. So the stage shrinks by 80 ms, not 300, and the request goes from 620 to 540. If we want more, personalization is the next target, and I would check cache-miss traces, because those keep the old path.',
    followUps: [
      {
        prompt: 'The cache hit rate turns out to be 70 percent. What happens to p50 and p99 of the request, roughly?',
        difficulty: 'advanced',
        keyPoints: [
          'Hits take about 540 ms and misses keep about 620 ms in this simple model',
          'With 70 percent hits, p50 falls to about 540 ms',
          'p99 stays at the miss latency, about 620 ms or more, because 30 percent of requests miss',
          'Cache misses may get slower if the cache adds a lookup to the miss path',
        ],
      },
    ],
    prerequisites: ['Spans and traces', 'Parallel calls and fan-out'],
    versions: [],
    references: [
      { title: 'OpenTelemetry documentation: Traces (spans, parent span id, timestamps)', url: 'https://opentelemetry.io/docs/concepts/signals/traces/', kind: 'official' },
      { title: 'Google SRE book, chapter 6: Monitoring Distributed Systems (latency and the tail)', url: 'https://sre.google/sre-book/monitoring-distributed-systems/', kind: 'book' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'An independent model checked the trace arithmetic by re-running exhibit_checks.py, and the claims against the OpenTelemetry and curl write-out documentation; findings applied and re-reviewed. The trace is constructed, not captured from a real system. No human expert review.',
      fingerprint: 'fd8ad1cf6980e622',
    },
  },
])
