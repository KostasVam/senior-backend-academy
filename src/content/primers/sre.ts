import { definePrimers } from '@/content/define'

export default definePrimers('sre', [
  {
    subtopic: 'observability',
    summary:
      '**Observability** is the ability to ask new questions about a running system from its outputs, without shipping new code. The three signals are complementary: **metrics** are cheap aggregates that tell you something is wrong, **traces** show where in a request path the time or the error went, and **logs** hold the detailed events that explain why.\n\nThe skill is choosing what to measure and how to read it: percentiles rather than averages, cardinality you can afford, and identifiers that join the three signals into one story.',
    keyPoints: [
      'Metrics are numeric time series: counters (only increase; use `rate()`), gauges (go up and down) and histograms (distribution in buckets). Logs are discrete events and should be structured (JSON) with a level, timestamp, service and correlation ID. Traces record a request as a tree of timed **spans**.',
      '**Distributed tracing** propagates a trace context across service boundaries (over HTTP, the W3C `traceparent` header), so spans from different processes join into one trace. For messaging, the context is attached to each message, and OpenTelemetry\'s conventions link consumer spans to the producer\'s context. A **correlation ID** (or the trace and span IDs) in every log line lets you pull the logs for one request.',
      '**OpenTelemetry** is the vendor-neutral standard and SDK for generating traces, metrics and logs and exporting them, commonly through a collector. It separates instrumentation from the backend you choose.',
      '**Prometheus** pulls (scrapes) metrics over HTTP, stores time series identified by name and labels, and is queried with PromQL; Alertmanager routes alert notifications and **Grafana** visualises. Pull makes target health visible (the `up` metric). Short-lived batch jobs use a Pushgateway, which Prometheus recommends mainly for service-level batch jobs.',
      '**Cardinality** is the number of distinct label combinations. A label such as `user_id` or a raw URL path can create millions of series and overload the metrics store (Prometheus advises keeping most metrics label-free and cardinality low); keep labels bounded and put high-cardinality detail in traces and logs.',
      '**RED** (rate, errors, duration) describes a request-driven service; **USE** (utilisation, saturation, errors) describes a resource such as CPU, disk or a connection pool. Together they point at whether the problem is in the service or in what it runs on.',
      'Latency is a distribution. Report p50, p95 and p99, from histograms, and do not average percentiles across instances. Histogram buckets can be summed across instances and the percentile computed afterwards, but the quantiles of a summary cannot be aggregated. The mean hides the slow tail that real users hit.',
      'Alert on symptoms users feel (error rate, latency) and use causes (CPU, queue depth) for diagnosis. Sampling traces keeps cost down; tail-based sampling can keep the slow and failed ones.',
    ],
    pitfalls: [
      'Putting unbounded values such as user IDs, email addresses or full URLs in metric labels, which explodes cardinality and cost.',
      'Averaging p99 across instances or across time windows. The result is not the p99 of anything.',
      'Logging unstructured text with no correlation ID, so finding one failed request across ten services means grepping by timestamp.',
      'Dropping the trace context at an async boundary, such as a queue or a thread pool, so traces break exactly where the latency hides.',
      'Dashboards full of resource graphs and no request-level signal, so you know the CPU is high but not whether users are affected.',
    ],
    interviewAngle:
      'Interviewers give a symptom, such as p99 latency doubled or errors spiked for some users, and ask how you would find it. A strong answer starts from a symptom metric, uses RED and USE to localise, follows a trace to the slow span, and goes to logs for the cause, naming what each signal can and cannot tell you. Senior answers raise cardinality cost, percentile aggregation and trace propagation across async hops unprompted.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      limitations:
        'Read against Prometheus, W3C Trace Context, OpenTelemetry, SRE book and Grafana (RED) pages. Structured JSON logging and the advice on dashboards are practice guidance and were not tied to a source; Prometheus and OpenTelemetry docs were the current ones.',
      fingerprint: 'd6271bcebd10f3bd',
    },
  },
  {
    subtopic: 'reliability-targets',
    summary:
      'Reliability is a feature with a cost, and 100 percent is the wrong target: it is unattainable, and each additional nine costs more while users cannot perceive it behind their own network and devices. SRE makes the trade explicit with numbers: a measured indicator, a target for it, and a budget of allowed failure that governs how fast you may change things.\n\nThe same discipline applies to alerting, capacity and failure testing: act on what threatens the target, and reject noise.',
    keyPoints: [
      'An **SLI** is a measurement of user-visible behaviour, usually a ratio of good events to valid events (requests served successfully and under a latency threshold). An **SLO** is the target for that SLI over a window (99.9 percent over 30 days). An **SLA** is a contract with consequences, usually looser than the internal SLO.',
      'An **error budget** is 100 percent minus the SLO. At 99.9 percent over 30 days it is about 43 minutes of full unavailability, or the equivalent in failed requests. Budget remaining allows releases and risk; a spent budget shifts effort to reliability work.',
      'Measure the SLI where the user is, such as at the load balancer or from synthetic probes, not from inside the failing service, which cannot see its own total outage.',
      'Alert on **burn rate**, the speed of budget consumption, with multiple windows (a fast burn pages, a slow burn opens a ticket). This catches both sharp outages and slow degradation and avoids paging on a brief blip.',
      '**Alert fatigue** is the loss of response to pages that are frequent, non-actionable or duplicated. Every page should be urgent, actionable and require a human; delete or demote the rest, and review the alert list after incidents.',
      '**Capacity planning** forecasts demand from growth and seasonality, measures what a unit of capacity can carry (often by load testing), and plans redundancy such as N+1 so that losing a node or zone does not exceed capacity. Autoscaling covers variation; it does not remove the need to know the limit of the dependency behind it.',
      '**Chaos engineering** injects failure in a controlled experiment with a stated steady-state hypothesis (a measurable normal), a small blast radius and a way to stop the experiment. It verifies that redundancy and fallbacks work, and is not random breakage in production.',
      'Dependencies bound your SLO: availability of serial dependencies multiplies, so a service that needs three 99.9 percent components in series (0.999 cubed is about 99.7 percent) cannot honestly promise 99.9 percent.',
    ],
    pitfalls: [
      'Choosing SLOs from what the system happens to deliver, or aiming for five nines, instead of what users need. The result is either meaningless or unaffordable.',
      'Defining the SLI by server uptime or CPU, which says nothing about whether requests succeeded or were fast.',
      'Paging on every threshold crossing. On-call learns to ignore the pager, and the one real incident is missed.',
      'Treating the error budget as a quota to use up or as a stick for blame, rather than as a shared mechanism for balancing speed and stability.',
      'Running chaos experiments without observability or a rollback, so a failure teaches nothing and causes a real outage.',
    ],
    interviewAngle:
      'Interviewers ask you to define SLOs for a service, compute a budget, or fix a noisy on-call rotation. A strong answer picks SLIs that represent user experience, sets a target with reasoning, converts it to a budget in minutes or requests, and describes what the team does at zero budget. Staff-level answers cover burn-rate alerting, dependency maths, and how the budget changes release and prioritisation decisions with product partners.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      limitations:
        'Read against the SRE book, SRE Workbook (SLOs, burn-rate alerting) and principlesofchaos.org. Capacity-planning headroom, the abort condition of chaos experiments and the alert-review habit are practice guidance, not documented in the pages read. Arithmetic was run in Python.',
      fingerprint: '35eaaccd4a89db51',
    },
  },
  {
    subtopic: 'incident-recovery',
    summary:
      'An incident is managed first as a coordination problem and only second as a debugging one. The aim in the first minutes is to stop customer impact, usually by mitigating (rollback, failover, disabling a feature) rather than finding the root cause. Clear roles and communication matter more than any single engineer\'s speed.\n\nAfterwards the work is to learn: a **blameless postmortem** finds the contributing conditions and produces fixes that change the system. Recovery planning, with defined **RPO** and **RTO** and tested restores, is what turns a catastrophic failure into a bounded one.',
    keyPoints: [
      'Roles: an **incident commander** holds the overall picture, decides and delegates; an operations lead is the one who changes the system, so changes stay coordinated; a communications lead sends regular updates to stakeholders. The commander delegates hands-on work instead of debugging. One written channel and timeline gives everyone the same facts.',
      'Mitigate before diagnosing: roll back the last change, shift traffic, fail over, shed load or toggle a feature flag. Recent changes are a productive place to start, so ask what changed first. Root cause comes later, with the system stable.',
      'A **runbook** gives the on-call engineer concrete steps for a known alert: how to confirm, how to mitigate, whom to escalate to. It should be linked from the alert and tested, or it rots.',
      '**Root cause analysis** rarely finds one cause. Use techniques such as five whys and timelines to identify contributing factors: the trigger, the latent defect, and why detection and mitigation were slow.',
      'A **blameless postmortem** assumes people acted sensibly with the information they had, and asks what in the system allowed the error. It records impact, mitigation, timeline, contributing factors and follow-up actions; give each action an owner and a date so it is tracked.',
      '**RPO** (recovery point objective) is the maximum acceptable data loss measured in time; **RTO** (recovery time objective) is the maximum acceptable downtime. Replication and backup frequency determine RPO; automation and rehearsal determine RTO.',
      'A backup that has never been restored is a hypothesis. Test restores regularly and time them against the RTO. Keep copies in a separate security domain (for example a separate account), with immutability against deletion or tampering; point-in-time recovery of PostgreSQL needs a base backup plus continuous WAL archiving.',
      'Production debugging should be low-risk: read-only first, use metrics, traces and logs, and capture thread or heap dumps before restarting. Heavy diagnostics have a cost: the JDK documents a heap dump (`GC.heap_dump`) as high impact, with a full GC by default, so do not run one casually on a loaded process. Changes go through the normal path even when urgent.',
    ],
    pitfalls: [
      'Spending the first half hour hunting the root cause while customers are still failing, when a rollback would have ended the impact.',
      'Restarting everything first and losing the evidence (thread dumps, heap state, logs) that would explain the failure.',
      'Writing a postmortem that ends at "human error" and an action to be more careful. Nothing in the system changes, and it recurs.',
      'Counting replicas as backups. Replication copies a bad delete or corruption to every copy.',
      'Action items with no owner, date or tracking, so the same incident recurs a quarter later.',
    ],
    interviewAngle:
      'Interviewers say a service is down and watch the first ten minutes: do you scope impact, assign roles, mitigate, communicate, and only then dig? A strong answer separates mitigation from root cause, asks what changed, and keeps stakeholders informed. For recovery they probe RPO and RTO against the actual design, and whether restores have been tested. Staff-level answers show the postmortem as a system-improvement tool, with actions that remove a class of failure, not the one instance.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      limitations:
        'Read against the SRE book and Workbook, AWS Well-Architected reliability pillar and PostgreSQL 17 continuous archiving. The five-whys practice, the runbook advice and the statement that replicas copy a bad delete are guidance or reasoning, not stated in a source.',
      fingerprint: '55bacaff917989b4',
    },
  },
])
