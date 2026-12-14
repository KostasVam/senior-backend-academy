import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-observability-platform',
  title: 'Internal observability platform for 400 services',
  summary:
    'Collect metrics, logs and traces from 400 services owned by 60 teams: collectors that buffer and shed load in a chosen order, tail sampling, per-team quotas and cardinality limits, retention tiers, redaction of personal data, and alerting that still pages when the platform itself is degraded.',
  difficulty: 'expert',
  tags: ['observability', 'telemetry-pipeline', 'sampling', 'cardinality', 'multi-tenant', 'slo-alerting', 'meta-monitoring'],
  relatedModules: ['system-design', 'sre', 'distributed-systems', 'security'],
  estimatedMinutes: 120,
  sections: {
    problem: {
      brief:
        "Brindlewood, a fictional online marketplace for second-hand goods, runs 400 services owned by 60 teams on six Kubernetes clusters in two regions, about 4,000 running instances in all.\n\nToday each cluster has its own pair of Prometheus servers with 90 days of local storage, logs go to a self-managed log search cluster that every engineer can read, and about a third of the services send traces to a commercial tracing vendor whose contract ends in nine months.\n\nThree things happened last quarter:\n\n- During a checkout outage the log cluster was overloaded by the outage's own error logs, and the on-call engineers could not search it for 50 minutes.\n- One team added a label with a value per customer; the Prometheus pair of its cluster ran out of memory, and every alert of that cluster was silent for 40 minutes.\n- A security review found customers' e-mail and delivery addresses in logs that all engineers can read.\n\nDesign the internal observability platform that replaces this: ingestion of metrics, logs and traces, tenants and quotas per team, retention, querying, and alerting that keeps working when the platform itself is degraded. Plan the migration from the current setup.",
      prompts: [],
      reference:
        "The volumes are large but not exotic. The hard part is that **an observability platform is a shared, multi-tenant data system whose worst load arrives exactly when it is needed most**: an incident multiplies error logs and queries at the moment on-call engineers depend on them. Its tenants also create its load by mistake (a label with a value per customer, a debug log left on), so limits per team are part of the design, not an afterthought.\n\nThe decisions that matter are: what is dropped first when a backend is slow, and what is never dropped; how much of the trace volume to keep and where to decide; how a team's mistake is contained to that team; which alerts must not depend on the platform's own query path, and what watches the platform; where personal data is removed; and how 60 teams move from the old setup without a period in which nobody is paged.",
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm before designing, and say what you leave out.',
      prompts: [
        'Who uses the platform, and for what besides dashboards?',
        'Which operations act on a whole team rather than on one query?',
      ],
      reference:
        "- **Ingest** metrics (scraped and pushed with OTLP), logs (from container output) and traces (OTLP) from every service, attributed to the owning team.\n- **Query** metrics, logs and traces, with dashboards and links between them: from a latency spike to example traces, from a trace to its logs.\n- **Alerting:** alert rules owned by teams, routing to their on-call rotation, silences and grouping.\n- **SLOs as code:** each team declares the SLIs and objectives of its user journeys; the platform generates the burn-rate alerts.\n- **Tenants per team:** onboarding, quotas (active series, log bytes, spans), read access, cost reports.\n- **Retention classes** per signal and per log stream, including a cold archive for audit-relevant logs.\n- **Redaction** of personal data before storage, and a way to purge a stream that leaked.\n- **Meta-monitoring:** the platform's own health, watched from outside it.\n\nOut of scope unless asked: product analytics events, the security team's SIEM (it receives a copy of selected logs), real-user monitoring in browsers, continuous profiling.",
      rubric: [
        {
          id: 'three-signals',
          text: 'Covers ingestion and query of metrics, logs and traces, with links between them',
          weight: 1,
          level: 'must',
        },
        {
          id: 'alerting-slo',
          text: 'Includes alert rules, routing and SLOs owned by teams',
          weight: 2,
          level: 'must',
        },
        {
          id: 'team-ops',
          text: 'Lists operations per team: onboarding, quotas, access, cost reports',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'scope',
          text: 'States what is out of scope',
          weight: 1,
          level: 'must',
        },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements with numbers where you can, and rank them.',
      prompts: [
        'Which requirement must hold even when the platform is degraded?',
        'Which data may be lost, and in which order?',
      ],
      reference:
        "Ranked:\n\n1. **Paging keeps working.** Burn-rate alerts for tier-1 user journeys reach the on-call engineer within 2 minutes of the condition, including when the central query path or a backend is down. The alerting path has its own SLO: 99.9% of minutes over 30 days.\n2. **Telemetry never slows the services.** An application drops telemetry rather than make a request wait for it.\n3. **Containment:** one team's mistake (cardinality, log flood, expensive query) cannot degrade other teams' ingestion, queries or alerts.\n4. **No personal data at rest** beyond what is allowed: removed at the first collector; logs that may still carry it are kept at most 30 days and readable by the owning team only.\n5. **Loss is chosen, not accidental:** no metric loss for backend outages up to 30 minutes; debug and info logs are shed before error logs; traces are sampled by rule, and the drop counts are visible.\n6. **Freshness:** metrics and logs queryable within a minute; traces within about a minute after the sampling decision.\n7. **Query:** dashboards over the last 6 hours answer within a few seconds; long ranges may be slower and use aggregated data.\n8. **Cost** is attributed to teams by what drives it.",
      rubric: [
        {
          id: 'paging-first',
          text: 'Ranks paging that survives platform degradation first, with a number',
          weight: 3,
          level: 'must',
        },
        {
          id: 'never-slow-apps',
          text: 'Requires telemetry to be dropped rather than slow the services',
          weight: 2,
          level: 'must',
        },
        {
          id: 'chosen-loss',
          text: 'States which data may be lost, in which order, and that loss is counted',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'privacy-bound',
          text: 'Bounds personal data in telemetry by removal and retention',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    workload: {
      brief:
        'Assume about 4,000 instances exposing 1,500 active metric series each, scraped every 15 seconds at 1.5 bytes per stored sample; 80,000 log lines a second on average at 500 bytes, compressing 10 to 1; 10,000 requests a second entering the platform on average, 25 spans per trace and 500 bytes per span; a peak of twice the average for requests and logs. Incidents multiply error logs and queries.',
      prompts: [
        'Which signal dominates by volume, and which by memory?',
        'What does an incident do to the load?',
      ],
      reference:
        'Metrics are steady: about 6 million active series and 400,000 samples a second, small on disk but held in memory by the store while they are active. Logs are the largest volume that is stored in full: about 3.5 TB a day raw. Traces are the largest volume before sampling, about 10.8 TB a day, so keeping all of them is a cost decision, not a technical necessity.\n\nThe skew is between teams and in time. A few teams produce most series and log bytes, and **an incident raises error logs and dashboard queries together**, on the same backends, at the moment on-call engineers need them. The design is shaped by those peaks and by mistakes, not by the average.',
      rubric: [
        {
          id: 'per-signal',
          text: 'Estimates each signal separately and names what limits each (memory for series, bytes for logs, spans before sampling for traces)',
          weight: 2,
          level: 'must',
        },
        {
          id: 'incident-peak',
          text: 'Identifies that incidents raise write and query load together',
          weight: 3,
          level: 'senior',
        },
      ],
    },
    capacity: {
      brief:
        'Estimate metric, log and trace volumes, the buffers and the sampling tier, the cost of a cardinality mistake and of an expensive query, and the alerting error budget. Work through the steps below.',
      prompts: [
        'Which number tells you where a team quota is needed?',
        'How long does the collector buffer really last during an incident?',
      ],
      reference:
        "Metrics: 6 million active series, 400,000 samples a second, about 1.56 TB of raw samples for 30 days. Logs: about 346 GB a day after compression; a 30-minute buffer at peak needs about 144 GB of disk across the gateway collectors. Traces: 10.8 TB a day before sampling; a tail-sampling tier with a 30-second decision wait holds about 600,000 traces and 7.5 GB of encoded spans at peak, far above the processor's default of 50,000 traces. Keeping 5% for 14 days costs about €151 a month in object storage at the fictional price.\n\nTwo numbers carry the design. **One label with a value per customer** creates 1.8 million series, 12 times a team's quota and 30% of the platform's total: without a per-team limit, one team's change fills the store's memory for everyone. **One 30-day dashboard query** over 20,000 raw series reads about 3.5 billion samples, which is why long ranges are served from aggregated data and queries have limits per team. The alerting path's error budget is 43.2 minutes a month; last quarter's 40 silent minutes nearly used all of it in one incident.",
      rubric: [
        {
          id: 'volumes',
          text: 'Derived series, samples, log and span volumes from the givens',
          weight: 2,
          level: 'must',
        },
        {
          id: 'sampler-memory',
          text: 'Sized the tail-sampling tier from traces per second and the decision wait',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'mistake-cost',
          text: 'Quantified a cardinality mistake and an expensive query, and tied them to limits',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    api: {
      brief:
        'Define how telemetry enters the platform and is tied to a team, the query and rule interfaces, and how a team declares an SLO.',
      prompts: [
        'Where does the team (tenant) of a data point come from, and can a service claim another team?',
        'What does the ingestion path answer when it is overloaded?',
      ],
      reference:
        "**Ingestion.** Services send OTLP to the **node agent** on their own node; the agent also scrapes Prometheus endpoints and reads container logs from files. Nothing in a service talks to a backend directly.\n\n**Tenant.** The agent attaches the pod's namespace from the Kubernetes API and overwrites any namespace attribute in the payload. The gateway accepts data only from agents it has authenticated, and maps the namespace to a team through the service catalogue. A service cannot choose its tenant; a namespace belongs to exactly one team.\n\n**Overload.** A collector that cannot accept data refuses it with a retryable error, and the sender retries with backoff from its own bounded queue. Application SDKs use bounded export queues that drop when full, so no request thread waits for telemetry.\n\n**Query.** One query gateway in front of every backend: Prometheus-compatible queries for metrics, the log and trace query languages of the chosen stores. It authenticates the engineer through single sign-on, sets the tenant from the engineer's teams, and applies per-team query limits. The backends accept requests only from the gateway, because stores such as Mimir take the tenant from a request header (`X-Scope-OrgID`) and leave authentication to a proxy in front of them.\n\n**Rules and SLOs as code**, in each team's repository and validated in CI:\n\n```\nslo:\n  service: checkout\n  journey: place-order\n  sli: ingress requests to /orders, status not 5xx, faster than 800 ms\n  objective: 99.5%\n  window: 30d\n  page: true\n```\n\nThe platform generates the multi-window burn-rate rules from this file and decides where they are evaluated (below).",
      rubric: [
        {
          id: 'trusted-tenant',
          text: 'Derives the tenant from a trusted source (agent-attached metadata, authenticated agent), never from the payload',
          weight: 3,
          level: 'must',
        },
        {
          id: 'refuse-retry',
          text: 'Defines overload behaviour: retryable refusal, bounded queues, applications drop rather than block',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'query-gateway',
          text: 'Puts authentication and tenant selection in a gateway in front of stores that trust a header',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'slo-as-code',
          text: 'Lets teams declare SLOs from which alerts are generated',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    dataModel: {
      brief:
        'Define what is stored for each signal, which attributes become indexed labels and which do not, the tenant directory and the retention classes.',
      prompts: [
        'Which attributes may become metric or log labels, and why so few?',
        'Where does each retention tier live, and at what resolution?',
      ],
      reference:
        "**Metrics.** A series is a metric name plus its label set; every distinct combination is a new series held in memory while active. Allowed labels: platform resource labels (cluster, namespace, service, version) and labels with a small, known set of values (route template, method, status class). Forbidden: user or customer ids, e-mail addresses, request ids, full URLs. Per-customer detail belongs in traces and logs, reached from a metric through exemplars or a trace query.\n\n**Logs.** A small, static set of stream labels (cluster, namespace, service, level, retention class). Trace ids, order ids and anything per request stay in the line or in structured metadata, never in labels, because each label combination is a stream and many small streams make a large index and small chunks.\n\n**Traces.** Spans with resource attributes; attributes are kept only if they are on an allow-list.\n\n**Tenant directory:** the service catalogue maps namespace to team, tier (tier 1 for user-facing journeys), on-call rotation and default retention class. Per-team limits live in the stores' per-tenant overrides, generated from the catalogue.\n\n**Retention tiers:**\n- **Hot** (hours to about two days): recent data in the stores' memory, local disks and caches; fast.\n- **Warm** (object storage, queryable): raw metrics 30 days; logs 30 days by default and 7 days for debug; traces 14 days.\n- **Cold:** metrics as recording-rule aggregates at 5-minute resolution for 13 months (SLIs, capacity, cost); logs labelled `audit` archived for a year in a cheaper storage class, restored on request and not searchable in place.",
      rubric: [
        {
          id: 'label-policy',
          text: 'Defines which attributes may be labels and keeps unbounded values out of metric and log labels',
          weight: 3,
          level: 'must',
        },
        {
          id: 'where-detail-goes',
          text: 'Says where per-request and per-customer detail goes instead (traces, logs, exemplars)',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'tiers',
          text: 'Defines hot, warm and cold tiers per signal with resolution and retention',
          weight: 2,
          level: 'must',
        },
        {
          id: 'directory',
          text: 'Keeps team, tier, on-call and limits in one directory that generates configuration',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: the collection path for each signal, where sampling and redaction happen, the stores, the query path, the alerting path and what watches the platform.',
      prompts: [
        'Which components does a page for a checkout outage depend on?',
        'Where does a slow log store stop affecting metrics?',
      ],
      reference:
        "**Two tiers of collectors, separate pipelines per signal, multi-tenant stores on object storage, and an alerting path that does not depend on the central query path.**\n\n- **Node agents** (one per node) receive OTLP, scrape metrics and read container logs. They run the memory limiter first, attach Kubernetes metadata, **redact by allow-list** and batch. Redaction at the first hop means personal data never crosses the network to the platform.\n- **Gateway collectors**, deployed separately for metrics, logs and traces so that one signal's backpressure cannot exhaust another's memory, authenticate agents, map namespace to team, apply per-team rate limits and hold **persistent queues on disk** sized for 30 minutes of outage at peak.\n- **Tail-sampling collectors:** the trace gateways route spans by trace id with a load-balancing exporter, so every span of a trace reaches the same sampler; samplers keep error traces, slow traces and a small probabilistic baseline.\n- **Stores:** a horizontally scaled Prometheus-compatible metrics store, a log store that indexes labels only, and a trace store, all multi-tenant with per-team limits, writing to **object storage**.\n- **Query gateway:** authentication, tenant, per-team limits; the query frontends split long ranges, cache results and queue per tenant.\n- **Rule evaluation** for team alerts runs on its own query capacity, separate from dashboards.\n- **Paging path:** in every workload cluster a **Prometheus pair** scrapes the platform-owned ingress SLIs of tier-1 journeys and evaluates their burn-rate rules locally, sending to an **Alertmanager cluster** spread across both regions. It depends on neither the gateways nor the central stores.\n- **Meta-monitoring:** a small, separate Prometheus, log store and Alertmanager in the other region watch the platform, and an always-firing heartbeat alert goes to an external dead man's switch, which pages if the heartbeat stops.",
      rubric: [
        {
          id: 'collector-tiers',
          text: 'Uses agents and gateways with backpressure, persistent buffers and per-signal separation',
          weight: 2,
          level: 'must',
        },
        {
          id: 'independent-paging',
          text: 'Gives paging alerts a path independent of the central query path and stores',
          weight: 3,
          level: 'must',
        },
        {
          id: 'trace-routing',
          text: 'Routes spans by trace id to tail samplers',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'meta',
          text: 'Watches the platform from a separate failure domain, with a heartbeat that pages when it stops',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    technology: {
      brief: 'Choose the technologies and justify each against an alternative.',
      prompts: [
        'Why not one large Prometheus per cluster with longer retention?',
        'Why index only labels for logs?',
      ],
      reference:
        "- **OpenTelemetry Collector** for agents, gateways and samplers: one vendor-neutral pipeline for three signals, with a memory limiter, persistent sending queues, a redaction processor (attributes not on an allow-list are deleted), a transform processor for patterns in log bodies, a tail-sampling processor and a load-balancing exporter. The alternative, one agent per signal and per vendor, multiplies configuration and places to redact.\n- **A horizontally scaled Prometheus-compatible store** (for example Grafana Mimir) rather than bigger Prometheus servers: Prometheus local storage is not clustered or replicated, and one server's memory is exactly what failed last quarter. Mimir takes per-tenant limits (ingestion rate, active series) from a runtime configuration it reloads every 10 seconds by default, splits and caches queries in its query frontend, and schedules queries round-robin between tenants. It does not downsample, so long-term data comes from recording rules. Thanos is the alternative that downsamples in its compactor (5-minute resolution after 40 hours, 1-hour after 10 days); its documentation notes that downsampling is meant for fast long-range queries, not for saving space, and that keeping every resolution can increase storage.\n- **A log store that indexes labels only** (for example Grafana Loki): cheap to ingest at 3.5 TB a day, per-tenant and per-stream retention in its compactor. The alternative, a full-text index, answers arbitrary searches faster but pays the indexing cost on every byte, which is what overloaded the old cluster during the outage.\n- **A trace store on object storage** (for example Grafana Tempo) that looks traces up by id and attribute.\n- **Prometheus pairs and Alertmanager** for the paging path: simple, well understood and independent of the central stores, following the SRE book's advice that the parts of monitoring that lead to a pager be very simple and robust. Prometheus sends to every Alertmanager instance; the instances form a cluster and deduplicate.\n- **Object storage** for warm and cold data.",
      rubric: [
        {
          id: 'pipeline-choice',
          text: 'Chooses a collector pipeline and names the mechanisms it relies on',
          weight: 2,
          level: 'must',
        },
        {
          id: 'store-tradeoffs',
          text: 'Compares stores on how they fail and what they cost, not on features alone',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'downsampling-truth',
          text: 'Knows that downsampling serves long-range queries and does not by itself save storage',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    scaling: {
      brief: 'Explain how each part scales, and what breaks first when the number of services doubles or one team grows fast.',
      prompts: [
        'What does the metrics store scale with, and what does the sampler tier scale with?',
        'What happens to tail sampling when you add a sampler?',
      ],
      reference:
        "- **Metrics store** scales with **active series** (memory in the components that hold recent data) and samples per second. Per-team series limits keep growth visible and owned; the platform plans capacity from the sum of limits, not from today's usage.\n- **Log path** scales with bytes: gateways and log store writers are added by throughput; the label policy keeps the number of streams bounded.\n- **Tail samplers** scale with traces per second times the decision wait. At peak, 600,000 traces are in flight; ten samplers hold about 60,000 each. Adding or removing a sampler changes the routing: roughly the share 1/N of trace routes moves to another sampler, so traces that are in flight at that moment can be split and judged on partial data. Scale the sampler tier ahead of known peaks rather than during them.\n- **Queries** scale with splitting by time, result caching, and querier capacity; per-team limits on series and samples fetched stop a single dashboard from needing the whole cluster.\n- **First to break** when the company grows: active series, from one team's label change, long before total volume; then queries during incidents.",
      rubric: [
        {
          id: 'scaling-dimensions',
          text: 'Names the scaling dimension of each part (series, bytes, traces times wait, queries)',
          weight: 2,
          level: 'must',
        },
        {
          id: 'sampler-rebalance',
          text: 'Knows that resizing the sampler tier reroutes traces and plans for it',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'limits-as-plan',
          text: 'Plans capacity from per-team limits',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    consistency: {
      brief:
        'State what consistency and completeness the platform promises for each signal, and what an engineer should not assume.',
      prompts: [
        'Can an engineer conclude from a missing log line that the event did not happen?',
        'When is a trace incomplete?',
      ],
      reference:
        "Telemetry is **eventually consistent and lossy by design**, and the platform says how lossy.\n\n- **Metrics:** counters tolerate lost scrapes, because a rate over a window uses whatever samples arrived; a gap shows as missing points, not wrong totals. Gauges lose the values in the gap.\n- **Logs:** ordered per stream; a missing line is not proof that the event did not happen. Records that must be complete (audit, payments) are written to their own stores, not only to logs.\n- **Traces:** sampled. A trace is judged once its decision wait has passed; spans that arrive later, or traces longer than the wait (asynchronous work, long batch jobs), can be split or incomplete. Long asynchronous work is traced as separate traces joined by links.\n- **Alerts:** a rule evaluated on data that stopped arriving sees no data, not zero errors. Every paging rule has an absence alert for its input; meta-monitoring watches the evaluators' own rule-evaluation metrics, and its heartbeat to the dead man's switch covers meta-monitoring itself.\n- **Counts of loss** (refused, dropped, sampled out) are metrics of the platform, so an engineer can see whether a gap is real.",
      rubric: [
        {
          id: 'lossy-explicit',
          text: 'States per signal what may be missing and that absence of telemetry is not evidence',
          weight: 2,
          level: 'must',
        },
        {
          id: 'no-data',
          text: 'Treats missing input to an alert as a condition to alert on',
          weight: 3,
          level: 'must',
        },
        {
          id: 'incomplete-traces',
          text: 'Explains when traces are incomplete and how long work is traced',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    failure: {
      brief:
        'Walk through how the platform fails and what keeps working in each case, including failures it causes for itself.',
      prompts: [
        'What happens when the log store is slow for 20 minutes during an incident?',
        'What still pages if the central query path is down?',
      ],
      reference:
        "- **A store is slow or down:** its gateway's queue fills on disk; the memory limiter refuses data before memory runs out, and agents retry from their own queues. A node agent that falls behind on log files loses data only when the node rotates a file away before it is read. Other signals are unaffected because their gateways are separate deployments. During an incident, when error logs are several times the normal peak, the 30-minute buffer lasts much less (see the injection), so debug and info logs are shed first.\n- **The query path is down:** dashboards fail; paging continues from the per-cluster Prometheus pairs; team alerts continue if the rule evaluators' own capacity is healthy; the platform on-call is paged by meta-monitoring.\n- **A team's cardinality mistake:** the store rejects series above the team's limit, so only that team loses new series; the team is alerted at 80% of its limit.\n- **An expensive query:** stopped by per-team query limits; split and queued fairly; long ranges served from aggregates.\n- **A sampler dies:** its in-flight traces (a 30-second window) are lost; the load-balancing exporter routes to the rest.\n- **A bad collector configuration** (for example a redaction rule that drops every attribute, or a pipeline that no longer exports): rolled out to a canary node group first, watched by meta-monitoring through the collectors' own refused, dropped and exported counts.\n- **Region loss:** workload clusters in the surviving region keep their Prometheus pairs and Alertmanager instances; the central stores are rebuilt or failed over from object storage replicated across regions, with a gap.\n- **The meta-monitoring stack fails:** the dead man's switch notices its missing heartbeat.",
      rubric: [
        {
          id: 'degrade-order',
          text: 'Describes buffering, refusal and shedding in a chosen order for a slow store',
          weight: 3,
          level: 'must',
        },
        {
          id: 'what-still-pages',
          text: 'Says what still pages when the query path or a store is down',
          weight: 3,
          level: 'must',
        },
        {
          id: 'self-inflicted',
          text: 'Covers failures the platform causes itself: configuration rollouts, sampler resizing, cardinality',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    security: {
      brief:
        'Consider personal data in telemetry, access between teams, and how the platform itself can be abused.',
      prompts: [
        'Where is personal data removed, and what if a pattern is missed?',
        "Who may read another team's logs?",
      ],
      reference:
        "- **Personal data is removed at the first collector.** Attributes not on an allow-list are deleted; known patterns (e-mail addresses, phone numbers, query strings of URLs) are rewritten in log bodies; health-check spans are filtered out. Teams remain responsible for what they log and for reviewing what their instrumentation libraries emit; the platform's redaction is a second layer, not permission to log anything.\n- **Detection:** a scanner samples stored logs for patterns and opens a ticket for the owning team; a leaked stream can be purged with a short per-stream retention rule.\n- **Retention as a control:** logs that may carry personal data are kept at most 30 days; nothing personal goes to the cold tier.\n- **Read access:** each team reads its own tenant and the shared platform tenant (ingress, mesh, Kubernetes), which therefore must hold no personal data. Cross-team reading during an incident is a time-limited grant to the incident commander, recorded and visible to the owning team.\n- **Write access:** only authenticated agents can send; the stores accept traffic only from the gateways; the tenant comes from the agent, so a compromised service cannot write into another team's tenant.\n- **Alerting integrity:** rule and routing changes go through review; silences are recorded with an owner and an expiry.\n- **In transit:** TLS between agents, gateways and stores.",
      rubric: [
        {
          id: 'first-hop',
          text: 'Removes personal data at the first collector with an allow-list, as a second layer behind the teams',
          weight: 3,
          level: 'must',
        },
        {
          id: 'shared-tenant',
          text: 'Recognises that data readable by every team must hold no personal data',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'cross-team-read',
          text: "Makes cross-team reading a recorded, time-limited grant",
          weight: 2,
          level: 'senior',
        },
        {
          id: 'write-path',
          text: 'Prevents writing into another tenant by deriving it from authenticated agents',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    monitoring: {
      brief: 'Say how the platform monitors itself and what it alerts on, for the platform team and for each team.',
      prompts: [
        'How would you know that logs are being dropped right now?',
        'What tells you that alert evaluation has stopped?',
      ],
      reference:
        "- **End-to-end canaries:** a probe in every cluster emits a known metric, log line and trace every 15 seconds and checks that each is queryable; freshness and success per signal are the platform's SLIs.\n- **Pipeline counts:** data received, refused, dropped and exported per collector and per signal; queue size against capacity; spans dropped by the sampler for lack of room.\n- **Per team:** active series against limit, samples and log bytes rejected, query time and queue wait; the team is alerted at 80% of a limit, before rejection starts.\n- **Alerting path:** rule evaluation duration and failures, notifications that failed to send, and the heartbeat to the dead man's switch. Its SLO (99.9% of minutes over 30 days) has burn-rate alerts of its own.\n- **Where it runs:** all of this lives in the meta-monitoring stack in the other region, so the platform can be diagnosed when it is broken.",
      rubric: [
        {
          id: 'canary-telemetry',
          text: 'Measures end-to-end freshness and success per signal with synthetic telemetry',
          weight: 2,
          level: 'must',
        },
        {
          id: 'loss-counts',
          text: 'Counts refused, dropped and rejected data per collector and per team',
          weight: 2,
          level: 'must',
        },
        {
          id: 'watch-the-watcher',
          text: 'Monitors alert evaluation and delivery from outside the platform',
          weight: 3,
          level: 'senior',
        },
      ],
    },
    cost: {
      brief: 'Discuss what drives the cost of the platform and how it is attributed to teams. All prices are fictional.',
      prompts: [
        'Is storage the main cost?',
        'What would you charge each team for?',
      ],
      reference:
        "With the fictional object storage price of €0.02 per GB-month, the warm tier costs little: raw metrics for 30 days (about 1,556 GB) about €31 a month, logs for 30 days (about 10,370 GB) about €207, sampled traces for 14 days (7,560 GB) about €151. Keeping every trace for 14 days would be about 151,200 GB, about €3,024 a month in storage alone, before the compute to write and compact it.\n\n**Storage is therefore not the cost driver at these fictional prices.** The bill is driven by compute and memory, which scale with active series (held in memory), log bytes ingested and spans received before sampling, and by query capacity sized for incident peaks. Those are exactly the quantities the per-team quotas limit, so the same numbers serve fairness and cost.\n\n**Attribution:** each team's share of active series, log bytes ingested, spans received and query time, reported monthly. Showing teams their cost changes behaviour more than central limits do: the commonest saving is a debug log level left on in production.",
      rubric: [
        {
          id: 'drivers',
          text: 'Identifies the cost drivers (series in memory, log bytes, spans before sampling, query capacity) and separates them from storage',
          weight: 2,
          level: 'must',
        },
        {
          id: 'attribution',
          text: 'Attributes cost to teams by the same quantities the quotas limit',
          weight: 2,
          level: 'senior',
        },
      ],
    },
  },
  capacity: {
    givens: [
      {
        label: 'Services',
        value: '400',
      },
      {
        label: 'Teams, each a tenant of the platform',
        value: '60',
      },
      {
        label: 'Running instances across all services',
        value: '4,000',
      },
      {
        label: 'Active metric series per instance, average',
        value: '1,500',
      },
      {
        label: 'Metric scrape interval',
        value: '15 seconds',
      },
      {
        label: 'Stored bytes per metric sample',
        value: '1.5 bytes (Prometheus documents 1 to 2)',
      },
      {
        label: 'Raw metric retention',
        value: '30 days',
      },
      {
        label: 'Log lines per second, average',
        value: '80,000',
      },
      {
        label: 'Average log line size',
        value: '500 bytes',
      },
      {
        label: 'Log compression ratio in storage',
        value: '10 to 1',
      },
      {
        label: 'Requests per second entering the platform, average',
        value: '10,000 (one trace each)',
      },
      {
        label: 'Peak factor for requests and logs',
        value: '2',
      },
      {
        label: 'Spans per trace, average',
        value: '25',
      },
      {
        label: 'Encoded size of one span',
        value: '500 bytes',
      },
      {
        label: 'Tail-sampling decision wait',
        value: '30 seconds',
      },
      {
        label: 'Share of traces kept by tail sampling',
        value: '5%',
      },
      {
        label: 'Trace retention',
        value: '14 days',
      },
      {
        label: 'Collector buffer target during a backend outage',
        value: '30 minutes at peak',
      },
      {
        label: 'Default active-series limit per team',
        value: '150,000',
      },
      {
        label: 'Series per label combination of a classic histogram with 10 buckets',
        value: '12 (10 buckets including +Inf, plus _sum and _count)',
      },
      {
        label: 'Endpoints labelled on that histogram',
        value: '3',
      },
      {
        label: 'Distinct customer ids seen in a day',
        value: '50,000',
      },
      {
        label: 'SLO of the alerting path',
        value: '99.9% of minutes',
      },
      {
        label: 'SLO window',
        value: '30 days',
      },
      {
        label: 'Series matched by the expensive dashboard query',
        value: '20,000',
      },
      {
        label: 'Range of the expensive dashboard query',
        value: '30 days',
      },
      {
        label: 'Fictional object storage price',
        value: '€0.02 per GB-month',
      },
    ],
    steps: [
      {
        id: 'active-series',
        prompt: 'How many active metric series does the platform hold?',
        unit: 'series',
        expected: 6000000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '4,000 instances × 1,500 series = **6,000,000 active series**.',
      },
      {
        id: 'samples-per-second',
        prompt: 'How many samples per second does the metrics store ingest?',
        unit: 'samples/second',
        expected: 400000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: 'Each series is scraped every 15 seconds: 6,000,000 ÷ 15 = **400,000 samples/second**.',
      },
      {
        id: 'metric-raw-storage',
        prompt: 'How much storage do raw metric samples take for the raw retention period, before replication?',
        unit: 'TB',
        expected: 1.56,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          "Prometheus's capacity formula is retention × samples per second × bytes per sample. Per day: 400,000 × 86,400 = 34,560,000,000 samples × 1.5 bytes = 51.84 GB. For 30 days: 51.84 × 30 = 1,555.2 GB ≈ **1.56 TB**. Small: the cost of metrics is in memory for active series, not on disk.",
      },
      {
        id: 'log-stored-per-day',
        prompt: 'How much log data is stored per day after compression?',
        unit: 'GB',
        expected: 345.6,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '80,000 lines × 500 bytes = 40 MB/second; × 86,400 = 3,456 GB raw a day (about 3.5 TB). Compressed 10 to 1: **345.6 GB/day**.',
      },
      {
        id: 'log-buffer',
        prompt:
          'How much disk must the log gateways have in total to buffer 30 minutes of logs at peak, before compression?',
        unit: 'GB',
        expected: 144,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'Peak: 80,000 × 2 = 160,000 lines/second × 500 bytes = 80 MB/second. 30 minutes = 1,800 seconds: 80 MB × 1,800 = **144 GB**, spread across the log gateways (12 GB each with twelve). An incident that multiplies error logs shortens how long this lasts.',
      },
      {
        id: 'unsampled-span-volume',
        prompt: 'How many terabytes of spans a day would be produced before sampling, on average?',
        unit: 'TB/day',
        expected: 10.8,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '10,000 traces/second × 25 spans = 250,000 spans/second × 500 bytes = 125 MB/second; × 86,400 = **10.8 TB/day**.',
      },
      {
        id: 'traces-in-flight',
        prompt: 'At peak, how many traces must the tail-sampling tier hold in memory while it waits for decisions?',
        unit: 'traces',
        expected: 600000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          "Peak traces: 10,000 × 2 = 20,000/second. Each is held for the 30-second decision wait: 20,000 × 30 = **600,000 traces**. The tail-sampling processor's default `num_traces` is 50,000, so it must be raised; with ten samplers, each holds about 60,000.",
      },
      {
        id: 'sampler-buffer',
        prompt: 'How many gigabytes of encoded spans does the sampling tier hold at peak during the decision wait?',
        unit: 'GB',
        expected: 7.5,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '20,000 traces/second × 25 spans = 500,000 spans/second × 500 bytes = 250 MB/second; × 30 seconds = **7.5 GB**. That is the encoded size: spans take more memory once decoded, so this is a lower bound for sizing the samplers.',
      },
      {
        id: 'trace-storage-cost',
        prompt:
          'What does storing the kept traces for the retention period cost per month in object storage, at the fictional price, before compression?',
        unit: '€/month',
        expected: 151.2,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'Kept: 10.8 TB × 5% = 0.54 TB/day. Held for 14 days: 7.56 TB = 7,560 GB × €0.02 = **€151.20 a month** (fictional price). Keeping every trace would be 151,200 GB, about €3,024.',
      },
      {
        id: 'customer-label-series',
        prompt:
          'A team adds a `customer_id` label to its latency histogram on three endpoints. How many series can that create in a day?',
        unit: 'series',
        expected: 1800000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '12 series per label combination × 3 endpoints × 50,000 customers = **1,800,000 series**: 12 times the team limit of 150,000 and 30% of the 6,000,000 series of the whole platform.',
      },
      {
        id: 'alerting-error-budget',
        prompt: 'How many minutes of alerting-path failure does its SLO allow in the window?',
        unit: 'minutes',
        expected: 43.2,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '30 days × 1,440 minutes = 43,200 minutes × (1 − 0.999) = **43.2 minutes**. The 40 silent minutes of last quarter used almost all of a month in one incident.',
      },
      {
        id: 'expensive-query-samples',
        prompt: 'How many raw samples, in millions, does the expensive dashboard query read?',
        unit: 'million samples',
        expected: 3456,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          'One series over 30 days at one sample per 15 seconds: 30 × 86,400 ÷ 15 = 172,800 samples. × 20,000 series = 3,456,000,000 = **3,456 million**. The same query on 5-minute aggregates reads 20,000 × 8,640 = 172.8 million values, 20 times fewer.',
      },
    ],
  },
  variants: [
    {
      id: 'collector-pipeline',
      title: 'Two-tier collectors, multi-tenant stores and an independent paging path',
      graph: {
        nodes: [
          {
            id: 'apps',
            kind: 'service',
            label: 'Instrumented services (400, about 4,000 instances)',
            pos: [0, 120],
            instances: 4000,
          },
          {
            id: 'agents',
            kind: 'worker',
            label: 'Node agents (memory limiter, metadata, redaction)',
            pos: [220, 120],
          },
          {
            id: 'local-prom',
            kind: 'monitoring',
            label: 'Prometheus pair per cluster (ingress SLIs, paging rules)',
            pos: [220, 360],
            instances: 12,
          },
          {
            id: 'catalogue',
            kind: 'sql-db',
            label: 'Service catalogue (namespace to team, tier, limits)',
            pos: [440, 0],
          },
          {
            id: 'gateways',
            kind: 'worker',
            label: 'Gateway collectors per signal (tenant, limits, disk queues)',
            pos: [440, 120],
            instances: 24,
          },
          {
            id: 'alertmanager',
            kind: 'service',
            label: 'Alertmanager cluster (both regions)',
            pos: [440, 480],
            instances: 3,
          },
          {
            id: 'paging',
            kind: 'external',
            label: 'Paging provider and chat',
            pos: [440, 600],
          },
          {
            id: 'samplers',
            kind: 'worker',
            label: 'Tail-sampling collectors (spans routed by trace id)',
            pos: [660, 240],
            instances: 10,
          },
          {
            id: 'ruler',
            kind: 'worker',
            label: 'Rule evaluators (own query capacity)',
            pos: [660, 480],
            instances: 3,
          },
          {
            id: 'meta',
            kind: 'monitoring',
            label: 'Meta-monitoring stack (other region)',
            pos: [660, 600],
            instances: 2,
          },
          {
            id: 'metrics',
            kind: 'nosql-db',
            label: 'Metrics store (Prometheus-compatible, per-team limits)',
            pos: [880, 0],
            instances: 3,
          },
          {
            id: 'logs',
            kind: 'nosql-db',
            label: 'Log store (labels indexed, per-stream retention)',
            pos: [880, 120],
            instances: 3,
          },
          {
            id: 'traces',
            kind: 'nosql-db',
            label: 'Trace store',
            pos: [880, 240],
            instances: 3,
          },
          {
            id: 'query',
            kind: 'api-gateway',
            label: 'Query gateway and frontends (auth, tenant, split, cache, fair queue)',
            pos: [880, 360],
            instances: 3,
          },
          {
            id: 'deadman',
            kind: 'external',
            label: "External dead man's switch",
            pos: [880, 600],
          },
          {
            id: 'objects',
            kind: 'object-storage',
            label: 'Object storage (warm and cold tiers)',
            pos: [1100, 120],
          },
          {
            id: 'grafana',
            kind: 'service',
            label: 'Dashboards and explore',
            pos: [1100, 360],
            instances: 2,
          },
          {
            id: 'engineers',
            kind: 'client',
            label: 'Engineers (single sign-on)',
            pos: [1320, 360],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'apps',
            to: 'agents',
            kind: 'sync',
            label: 'OTLP, scrape, container log files',
          },
          {
            id: 'e2',
            from: 'agents',
            to: 'gateways',
            kind: 'sync',
            label: 'authenticated OTLP, retry on refusal',
          },
          {
            id: 'e3',
            from: 'gateways',
            to: 'catalogue',
            kind: 'sync',
            label: 'namespace to team',
          },
          {
            id: 'e4',
            from: 'gateways',
            to: 'metrics',
            kind: 'sync',
            label: 'remote write, tenant header',
          },
          {
            id: 'e5',
            from: 'gateways',
            to: 'logs',
            kind: 'sync',
          },
          {
            id: 'e6',
            from: 'gateways',
            to: 'samplers',
            kind: 'sync',
            label: 'spans by trace id',
          },
          {
            id: 'e7',
            from: 'samplers',
            to: 'traces',
            kind: 'sync',
            label: 'kept traces',
          },
          {
            id: 'e8',
            from: 'metrics',
            to: 'objects',
            kind: 'sync',
            label: 'blocks',
          },
          {
            id: 'e9',
            from: 'logs',
            to: 'objects',
            kind: 'sync',
            label: 'chunks',
          },
          {
            id: 'e10',
            from: 'traces',
            to: 'objects',
            kind: 'sync',
          },
          {
            id: 'e11',
            from: 'engineers',
            to: 'grafana',
            kind: 'sync',
          },
          {
            id: 'e12',
            from: 'grafana',
            to: 'query',
            kind: 'sync',
          },
          {
            id: 'e13',
            from: 'query',
            to: 'metrics',
            kind: 'sync',
          },
          {
            id: 'e14',
            from: 'query',
            to: 'logs',
            kind: 'sync',
          },
          {
            id: 'e15',
            from: 'query',
            to: 'traces',
            kind: 'sync',
          },
          {
            id: 'e16',
            from: 'ruler',
            to: 'metrics',
            kind: 'sync',
            label: 'team rules',
          },
          {
            id: 'e17',
            from: 'ruler',
            to: 'alertmanager',
            kind: 'sync',
          },
          {
            id: 'e18',
            from: 'local-prom',
            to: 'apps',
            kind: 'observes',
            label: 'scrape ingress SLIs',
          },
          {
            id: 'e19',
            from: 'local-prom',
            to: 'alertmanager',
            kind: 'sync',
            label: 'to every instance',
          },
          {
            id: 'e20',
            from: 'alertmanager',
            to: 'paging',
            kind: 'sync',
          },
          {
            id: 'e21',
            from: 'meta',
            to: 'gateways',
            kind: 'observes',
          },
          {
            id: 'e22',
            from: 'meta',
            to: 'metrics',
            kind: 'observes',
          },
          {
            id: 'e23',
            from: 'meta',
            to: 'logs',
            kind: 'observes',
          },
          {
            id: 'e24',
            from: 'meta',
            to: 'alertmanager',
            kind: 'observes',
          },
          {
            id: 'e25',
            from: 'meta',
            to: 'deadman',
            kind: 'sync',
            label: 'heartbeat',
          },
          {
            id: 'e26',
            from: 'meta',
            to: 'paging',
            kind: 'sync',
            label: 'platform pages',
          },
        ],
      },
      whenToPrefer:
        'A platform team serving many teams, with three signals, quotas per team and a requirement that paging survives the platform being degraded. This is the reference.',
      tradeoffs:
        "Two collector tiers, three stores, a sampling tier and two alerting paths are a lot to run for a small platform team. The per-cluster Prometheus pairs duplicate the scraping of a few SLI series. Disk queues survive a gateway restart but not the loss of its disk, so a gateway that dies with its volume loses up to its share of the buffer.",
    },
    {
      id: 'kafka-buffered',
      title: 'Kafka between the gateways and the stores',
      graph: {
        nodes: [
          {
            id: 'apps',
            kind: 'service',
            label: 'Instrumented services',
            pos: [0, 120],
            instances: 4000,
          },
          {
            id: 'agents',
            kind: 'worker',
            label: 'Node agents (redaction)',
            pos: [220, 120],
          },
          {
            id: 'local-prom',
            kind: 'monitoring',
            label: 'Prometheus pair per cluster (paging rules)',
            pos: [220, 360],
            instances: 12,
          },
          {
            id: 'gateways',
            kind: 'worker',
            label: 'Gateway collectors (tenant, limits)',
            pos: [440, 120],
            instances: 12,
          },
          {
            id: 'alertmanager',
            kind: 'service',
            label: 'Alertmanager cluster',
            pos: [440, 480],
            instances: 3,
          },
          {
            id: 'paging',
            kind: 'external',
            label: 'Paging provider',
            pos: [440, 600],
          },
          {
            id: 'kafka',
            kind: 'kafka',
            label: 'Kafka (topic per signal; spans keyed by trace id)',
            pos: [660, 120],
            instances: 6,
          },
          {
            id: 'meta',
            kind: 'monitoring',
            label: 'Meta-monitoring (other region)',
            pos: [660, 600],
            instances: 2,
          },
          {
            id: 'writers',
            kind: 'worker',
            label: 'Store writers and tail samplers (consumers)',
            pos: [880, 120],
            instances: 12,
          },
          {
            id: 'metrics',
            kind: 'nosql-db',
            label: 'Metrics store',
            pos: [1100, 0],
            instances: 3,
          },
          {
            id: 'logs',
            kind: 'nosql-db',
            label: 'Log store',
            pos: [1100, 120],
            instances: 3,
          },
          {
            id: 'traces',
            kind: 'nosql-db',
            label: 'Trace store',
            pos: [1100, 240],
            instances: 3,
          },
          {
            id: 'query',
            kind: 'api-gateway',
            label: 'Query gateway',
            pos: [1100, 360],
            instances: 3,
          },
          {
            id: 'objects',
            kind: 'object-storage',
            label: 'Object storage',
            pos: [1320, 120],
          },
          {
            id: 'grafana',
            kind: 'service',
            label: 'Dashboards',
            pos: [1320, 360],
            instances: 2,
          },
          {
            id: 'engineers',
            kind: 'client',
            label: 'Engineers',
            pos: [1540, 360],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'apps',
            to: 'agents',
            kind: 'sync',
          },
          {
            id: 'e2',
            from: 'agents',
            to: 'gateways',
            kind: 'sync',
          },
          {
            id: 'e3',
            from: 'gateways',
            to: 'kafka',
            kind: 'async-publish',
          },
          {
            id: 'e4',
            from: 'kafka',
            to: 'writers',
            kind: 'consume',
          },
          {
            id: 'e5',
            from: 'writers',
            to: 'metrics',
            kind: 'sync',
          },
          {
            id: 'e6',
            from: 'writers',
            to: 'logs',
            kind: 'sync',
          },
          {
            id: 'e7',
            from: 'writers',
            to: 'traces',
            kind: 'sync',
          },
          {
            id: 'e8',
            from: 'metrics',
            to: 'objects',
            kind: 'sync',
          },
          {
            id: 'e9',
            from: 'logs',
            to: 'objects',
            kind: 'sync',
          },
          {
            id: 'e10',
            from: 'traces',
            to: 'objects',
            kind: 'sync',
          },
          {
            id: 'e11',
            from: 'engineers',
            to: 'grafana',
            kind: 'sync',
          },
          {
            id: 'e12',
            from: 'grafana',
            to: 'query',
            kind: 'sync',
          },
          {
            id: 'e13',
            from: 'query',
            to: 'metrics',
            kind: 'sync',
          },
          {
            id: 'e14',
            from: 'query',
            to: 'logs',
            kind: 'sync',
          },
          {
            id: 'e15',
            from: 'query',
            to: 'traces',
            kind: 'sync',
          },
          {
            id: 'e16',
            from: 'local-prom',
            to: 'apps',
            kind: 'observes',
          },
          {
            id: 'e17',
            from: 'local-prom',
            to: 'alertmanager',
            kind: 'sync',
          },
          {
            id: 'e18',
            from: 'alertmanager',
            to: 'paging',
            kind: 'sync',
          },
          {
            id: 'e19',
            from: 'meta',
            to: 'kafka',
            kind: 'observes',
          },
          {
            id: 'e20',
            from: 'meta',
            to: 'writers',
            kind: 'observes',
          },
          {
            id: 'e21',
            from: 'meta',
            to: 'paging',
            kind: 'sync',
          },
        ],
      },
      whenToPrefer:
        'Backend outages longer than a disk queue can absorb, a need to replay data into a rebuilt store, or several consumers of the same telemetry (a SIEM, a second store during a migration). Keying spans by trace id gives the tail samplers whole traces without a load-balancing exporter.',
      tradeoffs:
        'Kafka is a large system to run for a platform team that does not already operate it, and it stores everything once more before the stores do. Replay after a long outage competes with live data for the stores. Without per-tenant limits before Kafka, a flooding team fills shared partitions and delays everyone behind it.',
    },
    {
      id: 'per-cluster-prometheus',
      title: 'Prometheus per cluster with a global query layer and downsampling',
      graph: {
        nodes: [
          {
            id: 'apps',
            kind: 'service',
            label: 'Instrumented services',
            pos: [0, 120],
            instances: 4000,
          },
          {
            id: 'prom',
            kind: 'monitoring',
            label: 'Prometheus pair per cluster (scrape, all rules, sidecar upload)',
            pos: [220, 0],
            instances: 12,
          },
          {
            id: 'agents',
            kind: 'worker',
            label: 'Node agents for logs and traces',
            pos: [220, 240],
          },
          {
            id: 'gateways',
            kind: 'worker',
            label: 'Gateway collectors (logs, traces)',
            pos: [440, 240],
            instances: 12,
          },
          {
            id: 'alertmanager',
            kind: 'service',
            label: 'Alertmanager cluster',
            pos: [440, 480],
            instances: 3,
          },
          {
            id: 'paging',
            kind: 'external',
            label: 'Paging provider',
            pos: [440, 600],
          },
          {
            id: 'global-query',
            kind: 'api-gateway',
            label: 'Global querier (fans out to clusters and object storage)',
            pos: [660, 0],
            instances: 3,
          },
          {
            id: 'logs',
            kind: 'nosql-db',
            label: 'Log store',
            pos: [660, 200],
            instances: 3,
          },
          {
            id: 'traces',
            kind: 'nosql-db',
            label: 'Trace store',
            pos: [660, 320],
            instances: 3,
          },
          {
            id: 'meta',
            kind: 'monitoring',
            label: 'Meta-monitoring',
            pos: [660, 600],
            instances: 2,
          },
          {
            id: 'objects',
            kind: 'object-storage',
            label: 'Object storage (metric blocks, chunks)',
            pos: [880, 120],
          },
          {
            id: 'compactor',
            kind: 'worker',
            label: 'Compactor (downsampling, retention)',
            pos: [1100, 120],
          },
          {
            id: 'grafana',
            kind: 'service',
            label: 'Dashboards',
            pos: [880, 0],
            instances: 2,
          },
          {
            id: 'engineers',
            kind: 'client',
            label: 'Engineers',
            pos: [1100, 0],
          },
        ],
        edges: [
          {
            id: 'e1',
            from: 'prom',
            to: 'apps',
            kind: 'observes',
            label: 'scrape',
          },
          {
            id: 'e2',
            from: 'apps',
            to: 'agents',
            kind: 'sync',
          },
          {
            id: 'e3',
            from: 'agents',
            to: 'gateways',
            kind: 'sync',
          },
          {
            id: 'e4',
            from: 'gateways',
            to: 'logs',
            kind: 'sync',
          },
          {
            id: 'e5',
            from: 'gateways',
            to: 'traces',
            kind: 'sync',
          },
          {
            id: 'e6',
            from: 'prom',
            to: 'objects',
            kind: 'sync',
            label: 'sidecar uploads 2-hour blocks',
          },
          {
            id: 'e7',
            from: 'logs',
            to: 'objects',
            kind: 'sync',
          },
          {
            id: 'e8',
            from: 'traces',
            to: 'objects',
            kind: 'sync',
          },
          {
            id: 'e9',
            from: 'compactor',
            to: 'objects',
            kind: 'sync',
          },
          {
            id: 'e10',
            from: 'global-query',
            to: 'prom',
            kind: 'sync',
            label: 'recent data',
          },
          {
            id: 'e11',
            from: 'global-query',
            to: 'objects',
            kind: 'sync',
            label: 'history',
          },
          {
            id: 'e12',
            from: 'engineers',
            to: 'grafana',
            kind: 'sync',
          },
          {
            id: 'e13',
            from: 'grafana',
            to: 'global-query',
            kind: 'sync',
          },
          {
            id: 'e14',
            from: 'prom',
            to: 'alertmanager',
            kind: 'sync',
          },
          {
            id: 'e15',
            from: 'alertmanager',
            to: 'paging',
            kind: 'sync',
          },
          {
            id: 'e16',
            from: 'meta',
            to: 'prom',
            kind: 'observes',
          },
          {
            id: 'e17',
            from: 'meta',
            to: 'gateways',
            kind: 'observes',
          },
          {
            id: 'e18',
            from: 'meta',
            to: 'paging',
            kind: 'sync',
          },
        ],
      },
      whenToPrefer:
        'A few clusters whose teams want local autonomy, where every alert can be evaluated inside one cluster and long-range history matters more than per-team quotas. Closest to the current setup, so the migration is shortest.',
      tradeoffs:
        "Every Prometheus pair is still one server's memory: a team's cardinality mistake takes down that cluster's rule evaluation, which is last quarter's incident. Per-team limits are per scrape (sample and label limits fail the whole scrape), not per tenant. Downsampling serves long-range queries but does not save storage when every resolution is kept.",
    },
  ],
  checks: [
    {
      id: 'durable-telemetry',
      title: 'Telemetry from services reaches durable storage',
      check: {
        t: 'path',
        from: {
          kind: 'service',
        },
        to: {
          kind: 'object-storage',
        },
      },
      severity: 'required',
      rationale: 'Warm and cold tiers live in object storage; a design without it keeps history only on the disks of the stores.',
    },
    {
      id: 'pager-reachable',
      title: 'Alerting reaches a pager',
      check: {
        t: 'path',
        from: {
          kind: 'monitoring',
        },
        to: {
          kind: 'external',
        },
      },
      severity: 'required',
      rationale: 'An observability platform exists to tell people that something is wrong; the diagram must show where a page leaves it.',
    },
    {
      id: 'no-direct-backend',
      title: 'Services do not write to the stores directly',
      check: {
        t: 'no-edge',
        from: {
          kind: 'service',
        },
        to: {
          kind: ['nosql-db', 'object-storage', 'kafka'],
        },
      },
      severity: 'anti-pattern',
      rationale:
        'A service that writes to a store bypasses redaction, tenant attribution, limits and buffering, and blocks or fails when the store is slow.',
    },
    {
      id: 'collector-in-front',
      title: 'Services hand telemetry to a collector',
      check: {
        t: 'edge',
        from: {
          kind: 'service',
        },
        to: {
          kind: 'worker',
        },
      },
      severity: 'recommended',
      rationale: 'A collector near the service is where memory limits, redaction and retries belong.',
    },
    {
      id: 'paging-off-query-path',
      title: 'Alerting reaches the pager without passing through the query gateway',
      check: {
        t: 'all',
        of: [
          {
            t: 'path',
            from: {
              kind: 'monitoring',
            },
            to: {
              kind: 'external',
            },
          },
          {
            t: 'not',
            of: {
              t: 'all-paths-through',
              from: {
                kind: 'monitoring',
              },
              to: {
                kind: 'external',
              },
              through: {
                kind: 'api-gateway',
              },
            },
          },
        ],
      },
      severity: 'recommended',
      rationale:
        'The query path fails under exactly the load an incident creates. At least one route from alert evaluation to the pager should not depend on it. The check sees only connections, not whether the evaluation itself is independent.',
    },
    {
      id: 'platform-watched',
      title: 'Something monitors the telemetry pipeline or stores',
      check: {
        t: 'edge',
        from: {
          kind: 'monitoring',
        },
        to: {
          kind: ['nosql-db', 'worker', 'kafka'],
        },
        kinds: ['observes'],
      },
      severity: 'recommended',
      rationale: 'A platform that watches only the services cannot tell when it is itself dropping data or failing to evaluate alerts.',
    },
    {
      id: 'stores-redundant',
      title: 'Stores are redundant',
      check: {
        t: 'redundant',
        sel: {
          kind: 'nosql-db',
        },
      },
      severity: 'recommended',
      rationale: 'A single store node loses recent data and the query path with it.',
    },
  ],
  injections: [
    {
      id: 'customer-id-label',
      kind: 'resource-saturation',
      narrative:
        "The checkout team adds a `customer_id` label to its request-latency histogram (10 buckets) on three endpoints, to answer a support question about one large customer. The team normally has about 100,000 active series against its limit of 150,000. An hour after the release, the metrics store is rejecting the team's new series. That afternoon checkout deploys again: the new pods' series are rejected too, the team's dashboards show no data for the new version, and one of its central alert rules reports no data. Other teams see nothing unusual.",
      ask: 'Explain what the limit did and what it cost, restore the team\'s monitoring, and change the platform so that this mistake is caught earlier.',
      reference:
        "**What happened:** 12 series × 3 endpoints × up to 50,000 customers a day is up to 1.8 million series, 12 times the team's limit. The store enforced the per-team limit on series held in memory: above it, new series are rejected as a client error and their samples discarded. So the limit **contained** the mistake: no other team's ingestion or queries suffered, which is what happened to a whole cluster last quarter. The **cost** fell on the team itself: any new series, including those of legitimate new pods, were rejected until its total fell.\n\n**Restore now:** drop the label at the metrics gateway for this metric (a transform rule, deployed in minutes, no application release needed), then roll the change back in the service. Series that stop receiving samples still count until the store removes them from memory at a later head compaction (in Mimir, within a few hours), so the team stays near its limit for that long. Do not raise the limit to 2 million: that would move 1.8 million series into memory shared with every other team.\n\n**Paging:** the checkout SLO kept paging from the per-cluster Prometheus pairs, because its SLI is measured at the ingress with platform-owned labels. That is why paging SLIs are not built on metrics the teams can change.\n\n**Prevent:**\n- Alert the team at 80% of its limit, before rejection starts, with the metrics that grew most.\n- A CI check on metric definitions: labels from an allow-list, or a declared bound for every other label.\n- Per-customer questions answered by traces (exemplars on the histogram, trace search by customer attribute) or logs, not by metric labels.",
      rubric: [
        {
          id: 'contained',
          text: 'Explains that the per-team limit contained the damage to one team, and what it cost that team',
          weight: 3,
          level: 'must',
        },
        {
          id: 'fix-at-gateway',
          text: 'Restores quickly by dropping the label in the pipeline, without raising the limit',
          weight: 2,
          level: 'must',
        },
        {
          id: 'paging-sli',
          text: 'Notes that paging SLIs on platform-owned metrics kept paging intact',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'earlier',
          text: 'Catches the next one earlier: warning before the limit, CI check on labels, detail in traces or logs',
          weight: 2,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: "Raise the team's series limit to 2 million until the support question is answered",
          why: "Moves the team's mistake into memory shared with 59 other teams, which is the outage the limit exists to prevent.",
        },
        {
          text: 'Drop the whole histogram at the gateway',
          why: 'Removes the latency data the team needs for its own dashboards and alerts; only the label is the problem.',
        },
      ],
      studio: {
        initialState:
          'Per-team active-series limits in the metrics store; paging SLIs measured at the ingress; the checkout team near two thirds of its limit.',
        trigger: 'A release adds a label with one value per customer to a 10-bucket histogram on three endpoints.',
        symptoms:
          "- The store's rejected-series count rises for one tenant only.\n- The team's dashboards show no data for pods started after the release.\n- One central alert rule of the team reports no data.\n- Other tenants unaffected.",
        components: ['Checkout service', 'Metrics gateway', 'Metrics store', 'Per-team limits', 'Per-cluster Prometheus pairs'],
        reasoning:
          'Rejections confined to one tenant, starting with a release, with new series affected and old ones not, point to that tenant reaching its series limit through a new high-cardinality label.',
        mitigation: 'Drop the label at the gateway, roll back the release, let old series age out.',
        correction:
          'Warning at 80% of the limit, CI checks on labels, per-customer detail in traces and logs, paging SLIs that teams cannot change.',
        tradeoffs:
          'A hard limit sometimes hurts the team that hits it, at the worst moment for that team; without it, the same mistake hurts every team.',
      },
    },
    {
      id: 'log-store-slow',
      kind: 'slow-downstream',
      narrative:
        'In the first months of the new platform, a single gateway deployment still handles all three signals. During a checkout incident, log lines rise to 400,000 a second in all, five times the average, most of them errors. The log store slows down; the gateways\' sending queue for logs fills, their memory climbs, and the memory limiter starts refusing data. Within ten minutes metric remote writes from the same gateways time out too, dashboards go stale, and several central alert rules report no data. Node agents retry and their own queues grow.',
      ask: 'Explain why a slow log store stopped metrics, how long the planned 30-minute buffer really lasts in this incident, and what should be dropped first.',
      reference:
        "**Why metrics stopped:** the memory limiter measures the heap of the whole collector process, not of one pipeline. When log batches filled it, the limiter returned errors to **every** receiver, metrics included. One deployment for three signals made the slowest backend everyone's backend.\n\n**Change the topology:** separate gateway deployments per signal, each with its own memory limit, queue and scaling, so log backpressure stays in the log path.\n\n**How long the buffer lasts:** the disk queue was sized for 30 minutes at peak: 144 GB at 80 MB a second. At 400,000 lines × 500 bytes = 200 MB a second, 144 GB lasts 720 seconds, **12 minutes**. Sizing a buffer for an incident, not for a normal peak, either costs far more disk or needs a shedding order.\n\n**Shed in a chosen order:**\n- Under pressure, agents sample or drop debug and info logs first and keep warnings and errors.\n- Per-team log rate limits at the gateway, so one service's error storm does not use everyone's buffer.\n- Repeated identical error lines are counted rather than stored one by one where the agent can do so.\n- Counts of refused and dropped data per team are visible, so engineers know the gap is real.\n\n**Never slow the services:** application exporters keep bounded queues that drop, so the incident is not made worse by telemetry.\n\n**Paging** was unaffected throughout: the per-cluster Prometheus pairs do not pass through the gateways.",
      rubric: [
        {
          id: 'shared-process',
          text: 'Explains that one process for all signals let log backpressure stop metrics',
          weight: 3,
          level: 'must',
        },
        {
          id: 'buffer-math',
          text: 'Recomputes the buffer duration at the incident rate (about 12 minutes)',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'shed-order',
          text: 'Defines a shedding order (debug and info first, per-team rate limits) and counts the loss',
          weight: 3,
          level: 'must',
        },
        {
          id: 'apps-unharmed',
          text: 'Keeps applications from blocking on telemetry',
          weight: 1,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Raise the memory limit of the gateways',
          why: 'Delays the refusal by a few minutes at the same incident rate, and risks the process being killed instead of refusing cleanly.',
        },
        {
          text: 'Make the agents block until the gateway accepts',
          why: 'Pushes backpressure into the services: requests wait for logs during the incident the logs are about.',
        },
      ],
      studio: {
        initialState:
          'One gateway deployment for metrics, logs and traces, with a memory limiter and a disk queue sized for 30 minutes of logs at normal peak.',
        trigger: 'A checkout incident raises log lines, mostly errors, to five times the average while the log store slows down.',
        symptoms:
          "- Gateway log queue full; memory limiter refusing data.\n- Metric remote writes timing out from the same gateways.\n- Dashboards stale; central rules report no data.\n- Agents' retry queues growing.",
        components: ['Node agents', 'Gateway collectors', 'Memory limiter', 'Log store', 'Metrics store', 'Per-cluster Prometheus pairs'],
        reasoning:
          'Metrics failing at the same moment as logs, with the metrics store itself healthy, means the failure is in the shared component in front of both, not in the metrics store.',
        mitigation: 'Shed debug and info logs at the agents, rate-limit the flooding service, let metrics recover.',
        correction:
          'Separate gateways per signal, a shedding order, per-team log rate limits, buffers sized with incident rates in mind, visible loss counts.',
        tradeoffs:
          'Separate deployments per signal cost more pods and configuration; shedding means losing some logs from the incident itself, chosen in advance rather than at random.',
      },
    },
    {
      id: 'query-path-down',
      kind: 'service-crash',
      narrative:
        "During the spring sale, an engineer opens a capacity dashboard that plots a 30-day range over 20,000 raw series. The queriers run out of memory and restart in a loop; every dashboard and explore query fails for all teams. Ten minutes later checkout's error rate rises sharply. The checkout on-call is paged within two minutes, but cannot open any dashboard.",
      ask: 'Which alerts still worked, and why? What do you do now, and what stops one query from taking down the query path again?',
      reference:
        "**What still worked:** the checkout page came from the per-cluster Prometheus pair, which scrapes the ingress SLI and evaluates the burn-rate rule locally (a burn rate of 14.4 over one hour, confirmed over five minutes), then sends to every Alertmanager instance. None of that touches the queriers. Team rules evaluated by the rule evaluators continued as far as their own query capacity was healthy. Meta-monitoring paged the platform on-call for the query error ratio.\n\n**Now:** find the query from the query gateway's log (tenant, user, range) and block it; let the queriers recover. Give the checkout on-call the local Prometheus pair's own interface for the SLI while dashboards come back.\n\n**Why it happened:** 20,000 series × 172,800 samples = about 3.5 billion samples in one request, with no limit per query.\n\n**Prevent:**\n- Per-team query limits on series and samples fetched and on the range of raw queries, rejecting with a clear message.\n- The query frontend splits long ranges (by day) and caches results; the scheduler shares queriers round-robin between teams with active queries.\n- Long ranges read the 5-minute recording-rule aggregates: 20,000 series for 30 days at 5-minute resolution are 172.8 million values, 20 times fewer, and a rule that also sums away the pod label reduces the number of series as well.\n- Separate querier capacity for rule evaluation and for dashboards.",
      rubric: [
        {
          id: 'independent-path',
          text: 'Explains that paging survived because evaluation and delivery did not use the query path',
          weight: 3,
          level: 'must',
        },
        {
          id: 'contain-query',
          text: 'Contains the query and gives the on-call another way to see the SLI',
          weight: 2,
          level: 'must',
        },
        {
          id: 'query-limits',
          text: 'Adds per-team query limits, splitting, caching and fair queueing',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'aggregates',
          text: 'Serves long ranges from aggregated data',
          weight: 2,
          level: 'senior',
        },
      ],
      wrongTurns: [
        {
          text: 'Pause rule evaluation to free capacity for the queriers',
          why: 'Silences team alerts during a sale, to protect dashboards nobody can use until the query is blocked.',
        },
        {
          text: 'Add queriers until the dashboard loads',
          why: 'Sizes the whole cluster for one unbounded query; the next longer range needs more.',
        },
      ],
      studio: {
        initialState:
          'Queriers shared by all dashboards, no per-query limits; paging rules for tier-1 journeys evaluated in per-cluster Prometheus pairs.',
        trigger: 'A 30-day query over 20,000 raw series exhausts querier memory.',
        symptoms:
          '- Queriers restarting in a loop; all dashboard queries fail.\n- Checkout burn-rate page delivered on time.\n- Meta-monitoring pages the platform on-call for query errors.',
        components: ['Query gateway', 'Query frontend', 'Queriers', 'Per-cluster Prometheus pairs', 'Alertmanager', 'Meta-monitoring'],
        reasoning:
          'Pages arriving while every query fails shows which alerts depend on the query path and which do not; the design must make that split deliberate.',
        mitigation: 'Block the query, let the queriers recover, give the on-call the local Prometheus interface.',
        correction:
          'Per-team query limits, splitting and caching, long ranges from aggregates, separate capacity for rules and dashboards.',
        tradeoffs:
          'Limits sometimes refuse a legitimate long-range question, which then needs the aggregates or a scheduled report; without limits any engineer can take down the query path during an incident.',
      },
    },
    {
      id: 'emails-in-ingress-logs',
      kind: 'cross-tenant-exposure',
      narrative:
        "An engineer in the search team, browsing the shared platform tenant's ingress access logs during an incident, notices full URLs such as `/returns/track?email=...&postcode=...`. The returns team's tracking links carry the customer's e-mail address and postcode in the query string. Ingress logs are in the shared tenant, which every team can read, and are kept 30 days. The redaction allow-list covers span and log attributes, but the ingress writes the URL into the log body.",
      ask: 'Contain the exposure, establish its scope, decide who must be told, and fix the class of problem.',
      reference:
        "**Contain:**\n- Add a transform rule at the node agents that removes query strings from ingress log bodies, and roll it out at once.\n- Purge what is stored: a per-stream retention rule of 24 hours (the minimum for a stream rule) on the ingress stream makes the log store's compactor delete older chunks after its delete delay. This also deletes legitimate ingress history, which is accepted.\n- Restrict read access to the ingress stream until the purge has run.\n\n**Scope:** the query gateway's own access log shows who queried the ingress stream in the last 30 days, and with which queries; compare with the period in which the links existed.\n\n**Tell:** customers' e-mail addresses and postcodes are personal data, and access by employees without a need is a possible personal data breach. Brindlewood is the controller: the privacy team decides, with the facts, whether to notify the supervisory authority (under the GDPR without undue delay and, where feasible, within 72 hours of becoming aware, unless the breach is unlikely to result in a risk to people).\n\n**Fix the class:**\n- The returns team replaces personal data in URLs with an opaque token; URLs are logged, cached and shared in ways bodies are not.\n- Redaction covers log bodies as well as attributes: query strings are removed from all access logs by default.\n- The shared tenant holds only data the platform controls the format of, and a scanner samples it for personal data patterns.",
      rubric: [
        {
          id: 'contain-purge',
          text: 'Stops new exposure at the first collector and purges stored data with a stated mechanism',
          weight: 3,
          level: 'must',
        },
        {
          id: 'scope-from-access-log',
          text: 'Establishes who read the data from the query access log',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'controller',
          text: 'Involves the privacy team as the controller with the 72-hour timeline in mind',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'class-fix',
          text: 'Fixes the source (no personal data in URLs) and the class (body redaction, shared tenant rules)',
          weight: 2,
          level: 'must',
        },
      ],
      wrongTurns: [
        {
          text: 'Ask the returns team to fix its links and let the logs expire in 30 days',
          why: 'Leaves the data readable by every team for up to a month and establishes nothing about who saw it.',
        },
        {
          text: 'Remove read access to the platform tenant for everyone',
          why: 'Blinds every team to ingress data during incidents; the problem is what the stream contains, not that it is shared.',
        },
      ],
      studio: {
        initialState:
          'Redaction by allow-list on attributes at the node agents; ingress access logs, with full URLs in the body, in a shared tenant readable by all teams for 30 days.',
        trigger: 'A team puts customer e-mail addresses and postcodes into URL query strings.',
        symptoms:
          '- Personal data visible in shared ingress logs.\n- No redaction rule matched, because the data is in the log body, not an attribute.\n- Reported by an engineer, not by any automated check.',
        components: ['Returns service', 'Ingress', 'Node agents', 'Log store', 'Query gateway access log', 'Privacy team'],
        reasoning:
          'An allow-list on attributes cannot see personal data inside free text; any field the platform does not structure needs pattern rules or must not carry personal data.',
        mitigation: 'Body rule at the agents, 24-hour stream retention to purge, restricted access, scope from the access log, privacy team informed.',
        correction:
          'Opaque tokens instead of personal data in URLs, query strings removed from all access logs, scanning of shared streams.',
        tradeoffs:
          'Removing query strings everywhere loses some debugging detail; purging by retention loses legitimate history for a stream.',
      },
    },
  ],
  followUps: [
    {
      prompt:
        'Plan the migration from the current setup (Prometheus pairs per cluster with 90 days of local data, a log search cluster everyone can read, a tracing vendor whose contract ends in nine months) and the rollout of changes to the platform afterwards. At no point may a team be without paging.',
      difficulty: 'expert',
      keyPoints: [
        'First, the quick win that needs no new platform: restrict read access to the old log cluster and shorten its retention, because it holds personal data now',
        'Deploy agents everywhere with redaction, shipping logs to both the old and the new log store for the transition, and budget the doubled log traffic',
        "Move teams in waves: dashboards first, then alert rules run in shadow (routed to a ticket receiver) and compared with the old rules' firing for two weeks, then the paging route switched per team; the old rules stay silenced, not deleted, for rollback",
        'Tier-1 paging SLIs move to the ingress-based per-cluster rules early, so paging never depends on a half-migrated path',
        'Tracing: replace the vendor agent with OpenTelemetry service by service, tier 1 first, with propagation that accepts both header formats during the overlap so traces do not break between migrated and unmigrated services',
        'Keep the old Prometheus pairs read-only until their 90 days of history have expired, or copy the few long-range series needed for capacity planning into recording-rule aggregates',
        'Afterwards, collector and rule changes are validated in CI and rolled out to a canary node group first, watched through refused, dropped and exported counts, with the previous configuration as the rollback',
      ],
    },
    {
      prompt:
        "Before the old setup is switched off, the head of engineering asks you to walk through the platform's operational readiness. Answer the questions they will ask.",
      difficulty: 'advanced',
      keyPoints: [
        'Healthy means canary telemetry for each signal queryable within a minute or two, no refused or dropped data, every team below 80% of its limits, rules evaluated on time, and the heartbeat arriving',
        'Safe to degrade: trace completeness, debug and info logs, long-range queries, dashboard latency; never violated: paging for tier-1 journeys, redaction before storage, read isolation between teams',
        'Most important failures: a slow store during an incident, a cardinality mistake, an expensive query, a bad collector configuration, personal data in a shared stream, loss of a region',
        'Detection: meta-monitoring in the other region, the dead man\'s switch, and the alerting path\'s own SLO of 99.9% of minutes (43.2 minutes a month)',
        'Ownership: the platform team is on call for the platform; each team owns its rules, SLOs and limits',
        'Access: tenant per team through single sign-on; cross-team reading is a recorded, time-limited grant; stores reachable only through the gateways',
        'Sensitive data: removed at the first collector by allow-list and body rules; logs at most 30 days; a scanner on shared streams; a purge procedure rehearsed',
        'Recovery: disk queues for 30 minutes at normal peak, about 12 at incident rates; object storage replicated across regions; configuration in version control',
        'Rollout and rollback: canary node group, then waves; previous configuration kept for rollback',
        'Capacity: planned from the sum of per-team limits, with the sampler tier scaled ahead of known peaks',
        'Cost: storage a few hundred euros a month at fictional prices; compute and memory driven by series, log bytes and spans, attributed per team',
      ],
    },
    {
      prompt:
        'The payments team asks to keep 100% of its traces for 90 days "for audits". What do you answer?',
      difficulty: 'intermediate',
      keyPoints: [
        'Traces are sampled, lossy diagnostic data; an audit record must be complete and belongs in its own store, written by the service',
        'Ask what the audit needs: if it is every payment, a traced sample will never be enough',
        'If the team still wants full traces for diagnosis, it can have a higher keep rate within its quota, and pays for spans received and stored',
        'Check what those traces contain: 90 days of payment traces must hold no personal or card data',
      ],
    },
  ],
  references: [
    {
      title: 'Regulation (EU) 2016/679 (GDPR), Article 33: notification of a personal data breach to the supervisory authority',
      url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj',
      kind: 'official',
    },
    {
      title: 'OpenTelemetry: Sampling',
      url: 'https://opentelemetry.io/docs/concepts/sampling/',
      kind: 'official',
    },
    {
      title: 'OpenTelemetry Collector Contrib: Tail Sampling Processor',
      url: 'https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md',
      kind: 'official',
    },
    {
      title: 'OpenTelemetry Collector Contrib: Load Balancing Exporter',
      url: 'https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/exporter/loadbalancingexporter/README.md',
      kind: 'official',
    },
    {
      title: 'OpenTelemetry Collector: Memory Limiter Processor',
      url: 'https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/README.md',
      kind: 'official',
    },
    {
      title: 'OpenTelemetry Collector: Exporter Helper (sending queue and retry)',
      url: 'https://github.com/open-telemetry/opentelemetry-collector/blob/main/exporter/exporterhelper/README.md',
      kind: 'official',
    },
    {
      title: 'OpenTelemetry: Handling sensitive data',
      url: 'https://opentelemetry.io/docs/security/handling-sensitive-data/',
      kind: 'official',
    },
    {
      title: 'Prometheus: Metric and label naming',
      url: 'https://prometheus.io/docs/practices/naming/',
      kind: 'official',
    },
    {
      title: 'Prometheus: Instrumentation (Do not overuse labels)',
      url: 'https://prometheus.io/docs/practices/instrumentation/',
      kind: 'official',
    },
    {
      title: 'Prometheus: Storage (capacity planning)',
      url: 'https://prometheus.io/docs/prometheus/latest/storage/',
      kind: 'official',
    },
    {
      title: 'Prometheus: Alertmanager',
      url: 'https://prometheus.io/docs/alerting/latest/alertmanager/',
      kind: 'official',
    },
    {
      title: 'Grafana Mimir: About runtime configuration',
      url: 'https://grafana.com/docs/mimir/latest/configure/about-runtime-configuration/',
      kind: 'official',
    },
    {
      title: 'Grafana Mimir: Authentication and authorization',
      url: 'https://grafana.com/docs/mimir/latest/manage/secure/authentication-and-authorization/',
      kind: 'official',
    },
    {
      title: 'Grafana Mimir: Query-frontend',
      url: 'https://grafana.com/docs/mimir/latest/references/architecture/components/query-frontend/',
      kind: 'official',
    },
    {
      title: 'Grafana Mimir: Query-scheduler',
      url: 'https://grafana.com/docs/mimir/latest/references/architecture/components/query-scheduler/',
      kind: 'official',
    },
    {
      title: 'Grafana Loki: Retention',
      url: 'https://grafana.com/docs/loki/latest/operations/storage/retention/',
      kind: 'official',
    },
    {
      title: 'Grafana Loki: Label best practices',
      url: 'https://grafana.com/docs/loki/latest/get-started/labels/bp-labels/',
      kind: 'official',
    },
    {
      title: 'Grafana Loki: Meta-monitoring',
      url: 'https://grafana.com/docs/loki/latest/operations/meta-monitoring/',
      kind: 'official',
    },
    {
      title: 'Thanos: Compactor (downsampling and retention)',
      url: 'https://thanos.io/tip/components/compact.md/',
      kind: 'official',
    },
    {
      title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems',
      url: 'https://sre.google/sre-book/monitoring-distributed-systems/',
      kind: 'book',
    },
    {
      title: 'The Site Reliability Workbook, chapter 5: Alerting on SLOs',
      url: 'https://sre.google/workbook/alerting-on-slos/',
      kind: 'book',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['key', 'rubric', 'explanation', 'references', 'claims'],
    fingerprint: '894957a89022f5c1',
    limitations:
      "Part 7E. Second-model review in two rounds: 12 capacity steps recomputed (and tested); mechanisms checked against fetched Collector, Mimir, Loki, Thanos, Prometheus, Alertmanager and SRE workbook pages; GDPR Art. 33 against the adopted text. Round 2 re-checked each round-1 correction. Prices fictional and labelled. No human review.",
  },
  studio: {
    statements: [
      {
        id: 'three-signals',
        kind: 'requirement',
        category: 'behaviour',
        text: 'Collect, store and query metrics, logs and traces from all 400 services, attributed to the owning team, with alert rules and SLOs owned by teams.',
      },
      {
        id: 'paging-survives',
        kind: 'requirement',
        category: 'availability',
        text: 'Burn-rate pages for tier-1 user journeys reach the on-call engineer within 2 minutes, including when the central query path or a store is down; the alerting path meets 99.9% of minutes over 30 days.',
      },
      {
        id: 'apps-not-slowed',
        kind: 'requirement',
        category: 'latency',
        text: 'No service request waits for telemetry: applications and collectors drop data rather than block.',
      },
      {
        id: 'team-containment',
        kind: 'requirement',
        category: 'availability',
        text: "One team's cardinality, log volume or queries cannot degrade other teams' ingestion, queries or alerts.",
      },
      {
        id: 'personal-data',
        kind: 'requirement',
        category: 'compliance',
        text: 'Personal data is removed at the first collector; logs that may still carry it are kept at most 30 days and readable only by the owning team.',
      },
      {
        id: 'chosen-loss',
        kind: 'requirement',
        category: 'data-volume',
        text: 'No metric loss for store outages up to 30 minutes; debug and info logs are shed before errors; every refusal, drop and sampling decision is counted.',
      },
      {
        id: 'out-of-scope',
        kind: 'exclusion',
        category: 'behaviour',
        text: 'Product analytics, the security SIEM, browser real-user monitoring and continuous profiling are out of scope.',
      },
      {
        id: 'volume',
        kind: 'assumption',
        category: 'traffic',
        text: 'About 6 million active series, 80,000 log lines a second and 10,000 traced requests a second on average, with peaks of twice the average and higher error-log rates during incidents.',
      },
      {
        id: 'namespaces-owned',
        kind: 'assumption',
        category: 'security',
        text: 'Every Kubernetes namespace belongs to exactly one team in the service catalogue.',
      },
      {
        id: 'cross-team-reading',
        kind: 'assumption',
        category: 'security',
        text: "Unresolved: whether every engineer may read every team's logs during an incident; the security team and the engineering managers disagree. The design assumes a recorded, time-limited grant for the incident commander only.",
      },
      {
        id: 'audit-retention',
        kind: 'assumption',
        category: 'compliance',
        text: 'Unresolved: legal asks for "at least a year" of audit-relevant logs without naming the streams. The design assumes a one-year cold tier for streams teams label as audit.',
      },
      {
        id: 'small-team',
        kind: 'constraint',
        category: 'other',
        text: 'A platform team of six, experienced with Kubernetes and Prometheus, with no experience operating Kafka; the tracing vendor contract ends in nine months and will not be renewed.',
      },
    ],
    invariants: [
      'Every data point belongs to exactly one team, derived from the namespace attached by an authenticated node agent, never from the payload.',
      'Paging for tier-1 journeys depends on neither the gateways nor the central stores nor the query path: SLIs are scraped and evaluated in each cluster and sent to every Alertmanager instance.',
      'No component in a service request path waits for telemetry: export queues are bounded and drop when full.',
      'No team can use more than its limits of active series, ingestion rate, log bytes or query resources: enforced per tenant in the stores and gateways.',
      'Personal data is removed before telemetry leaves the node, by allow-list on attributes and pattern rules on bodies; shared tenants hold only platform-formatted data.',
      'Loss is visible: every collector and store exposes what it refused, dropped or sampled out, per team.',
      "The platform's health is watched from outside it: meta-monitoring in another region, and a heartbeat whose absence pages.",
    ],
    workflows: [
      {
        title: 'A span from a request to storage',
        steps: [
          'The service exports spans in OTLP to the node agent from a bounded queue.',
          "The agent's memory limiter admits the batch; the agent attaches the pod's namespace from the Kubernetes API, deletes attributes not on the allow-list and batches.",
          'The trace gateway authenticates the agent, maps the namespace to a team, applies the team rate limit and routes each span by trace id to one sampler.',
          'The sampler waits 30 seconds from the first span, then keeps the trace if it has an error, exceeds its latency threshold, or falls in the probabilistic baseline.',
          "Kept traces are written to the trace store under the team's tenant and flushed to object storage; decisions and drops are counted.",
        ],
      },
      {
        title: 'Paging when the central platform is down',
        steps: [
          'The per-cluster Prometheus pair scrapes the ingress SLI for checkout every 15 seconds.',
          'Its burn-rate rule finds 14.4 times the allowed error rate over one hour, confirmed over five minutes.',
          'Both servers of the pair send the alert to every Alertmanager instance, which deduplicate and group it.',
          'Alertmanager notifies the paging provider; the on-call engineer is paged without any central component involved.',
          "Meanwhile meta-monitoring pages the platform on-call for the platform's own failure, and the heartbeat keeps proving the meta-monitoring stack alive.",
        ],
      },
      {
        title: 'Moving a team from the old setup',
        steps: [
          "Agents ship the team's logs to both the old and the new store; metrics are already collected by both.",
          "The team's dashboards are rebuilt on the new platform and checked against the old ones.",
          'Its alert rules run in shadow on the new platform, routed to a ticket receiver, and their firing is compared with the old rules for two weeks.',
          "The team's paging route is switched to the new rules; the old rules are silenced, not deleted.",
          "After a quiet period the old rules are deleted and the team's old log shipping is stopped.",
        ],
      },
      {
        title: 'Rolling out a collector configuration change',
        steps: [
          'The change is validated in CI, including a test that known personal data patterns are removed.',
          'It is deployed to a canary node group.',
          'Meta-monitoring compares received, refused, dropped and exported counts against the rest of the fleet.',
          'It rolls out in waves; any regression rolls back to the previous configuration version.',
        ],
      },
    ],
    decisions: [
      {
        id: 'sampling',
        topic: 'Head sampling, tail sampling or both',
        considerations:
          "The forces are 10.8 TB a day of spans before sampling, the wish to keep every error and slow trace, and a platform team that must operate whatever decides.\n\nA sound record weighs head sampling (decided when the trace starts, cheap, can run anywhere, but cannot keep traces because they turned out to have errors), tail sampling (keeps errors and slow traces, but needs stateful samplers that see every span of a trace, memory for traces times the decision wait, and care when the tier is resized), and a combination: health checks filtered out, head sampling for a few very high-volume, low-value services, and tail sampling for the rest.\n\n**Reversibility:** keep rates are configuration; moving from head to tail sampling needs the sampler tier. **Validate** that the error traces engineers look for are kept, and that the sampler drops no traces for lack of room. **Reconsider** when the sampler tier costs more than the traces it saves, or when trace volume grows so far that a probabilistic baseline alone suffices.",
        rubric: [
          {
            id: 'error-traces',
            text: 'Weighs keeping error and slow traces against the cost of stateful samplers',
            weight: 3,
            level: 'must',
          },
          {
            id: 'routing',
            text: 'States that tail sampling needs every span of a trace in one sampler, and how that is achieved',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'sizing',
            text: 'Sizes the sampler tier from traces per second and decision wait',
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'buffering',
        topic: 'Where telemetry waits when a store is slow',
        considerations:
          "The forces are store outages during incidents, a requirement not to slow the services, a small team, and data that loses value quickly.\n\nA sound record weighs bounded memory queues (simplest; data lost when full or on restart), persistent disk queues on the gateways (survive a restart, not the loss of the disk; sized in minutes), and a Kafka buffer (survives long outages and allows replay and several consumers, but is a large system to run, and the team has no Kafka experience). Whatever is chosen, it needs a shedding order for when it is full.\n\n**Reversibility:** a Kafka tier can be inserted later between gateways and stores. **Validate** by stopping a store in a rehearsal at incident rates and measuring how long the buffer lasts. **Reconsider** Kafka when outages longer than the disk buffer recur, or a second consumer needs the same stream.",
        rubric: [
          {
            id: 'shed-order',
            text: 'Defines what is dropped first when the buffer is full',
            weight: 3,
            level: 'must',
          },
          {
            id: 'incident-rates',
            text: 'Sizes or tests the buffer at incident rates, not only at normal peak',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'team-fit',
            text: "Weighs the operating cost against the team's skills",
            weight: 2,
            level: 'senior',
          },
        ],
      },
      {
        id: 'tenancy',
        topic: 'What a tenant is, and how teams are contained',
        considerations:
          'The forces are 60 teams of different sizes, mistakes that create load, incident responders who need to see across teams, and personal data in logs.\n\nA sound record weighs one tenant for everything with labels for teams (simple, cross-team queries free, but no per-team limits and no read isolation), a tenant per team (limits, cost and access per team; cross-team reading needs federation and a grant), and a tenant per environment or per team and environment (finer, more configuration). Limits per tenant on active series, ingestion rate and query resources are what contain a team; the shared platform tenant needs rules about what it may hold.\n\n**Reversibility:** splitting tenants later means rewriting dashboards and rules that assume one tenant. **Validate** with a deliberate cardinality mistake in a test tenant: only that tenant is affected. **Reconsider** per-environment tenants when non-production load starts to need its own limits.',
        rubric: [
          {
            id: 'limits-contain',
            text: 'Uses per-tenant limits to contain mistakes, and states who bears the cost of hitting them',
            weight: 3,
            level: 'must',
          },
          {
            id: 'cross-team',
            text: 'Handles cross-team reading during incidents explicitly',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'shared-tenant-rules',
            text: 'Constrains what a tenant readable by everyone may contain',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'alert-path',
        topic: 'Where alert rules are evaluated',
        considerations:
          "The forces are an alerting SLO of 99.9% of minutes, a platform whose query path is most loaded during incidents, cross-cluster rules that only the central store can evaluate, and the cost of maintaining two places.\n\nA sound record weighs central evaluation only (one place, any data, but paging fails with the platform), local evaluation only (independent, but each cluster's Prometheus is one server's memory and cannot see across clusters), and a split by purpose: paging SLOs for tier-1 journeys on platform-owned SLIs evaluated locally, everything else centrally on dedicated capacity, with meta-monitoring and a heartbeat watching both.\n\n**Reversibility:** rules are generated from the SLO files, so moving a rule between places is a generator change. **Validate** with a game day that stops the central query path and checks which pages still arrive. **Reconsider** the split if local and central rules start to disagree, or a tier-1 SLI needs data from several clusters.",
        rubric: [
          {
            id: 'independence',
            text: 'Makes paging independent of the components most likely to fail during incidents',
            weight: 3,
            level: 'must',
          },
          {
            id: 'watch-both',
            text: 'Watches both evaluation paths from outside, including a heartbeat',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'game-day',
            text: 'Proves the independence with a rehearsal',
            weight: 2,
            level: 'staff',
          },
        ],
      },
      {
        id: 'migration',
        topic: 'How teams move from the old setup',
        considerations:
          "The forces are 60 teams, a vendor contract with a fixed end, personal data already exposed in the old log cluster, and the rule that nobody may be without paging.\n\nA sound record weighs a single cut-over date (short overlap, high risk, every team at once), team-by-team migration with dual shipping and shadow alerts (longer, double cost during the overlap, reversible per team), and leaving the old setup for existing services while new services start on the platform (cheapest now, two platforms for years).\n\n**Reversibility:** per-team migration keeps the old rules silenced for rollback until the team is confident. **Validate** each wave by comparing shadow alert firing with the old rules. **Reconsider** the pace if the vendor deadline is at risk: move tracing for tier-1 services first.",
        rubric: [
          {
            id: 'never-unpaged',
            text: 'Keeps paging working at every step, with shadow alerts and a rollback',
            weight: 3,
            level: 'must',
          },
          {
            id: 'deadline',
            text: 'Orders the work by the vendor deadline and the personal data exposure',
            weight: 2,
            level: 'senior',
          },
          {
            id: 'overlap-cost',
            text: 'Counts the cost and duration of running both setups',
            weight: 1,
            level: 'senior',
          },
        ],
      },
    ],
    judgment: [
      {
        id: 'j-paging-independent',
        text: 'Paging for the most important journeys keeps working when the platform itself is degraded, and this is proven, not assumed',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-degrade-order',
        text: 'The platform degrades in a chosen order (debug before errors, dashboards before paging) and the loss is counted',
        weight: 3,
        level: 'must',
      },
      {
        id: 'j-contain-teams',
        text: "A team's mistakes are contained to that team by limits on series, ingestion and queries",
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-first-hop-privacy',
        text: 'Personal data is removed before telemetry leaves the node, and shared data is constrained',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-sized-from-mistakes',
        text: 'Capacity is sized for incidents and mistakes (incident log rates, cardinality, long queries), not only for the average',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'j-cost-drivers',
        text: 'Cost is understood by its drivers and attributed to teams by the quantities the quotas limit',
        weight: 1,
        level: 'staff',
      },
    ],
  },
})
