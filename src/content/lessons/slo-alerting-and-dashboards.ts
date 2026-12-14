import { defineLessons } from '../define'

/**
 * Part 7E: SLIs from metrics, error budgets, multi-window burn-rate alerts and dashboards built around one
 * question. Builds on reliability-production-readiness (alerts with runbooks as a readiness check) and on
 * observability-instrumentation (the metrics the SLIs are computed from). Lab 7 of cloud-platform-lab applies it.
 */
export default defineLessons([
  {
    id: 'slo-alerting-and-dashboards',
    title: 'SLOs, burn-rate alerts and dashboards that answer one question',
    objectives: [
      { concept: 'slo-alerting', objective: 'slo-define' },
      { concept: 'slo-alerting', objective: 'slo-burn-rate' },
      { concept: 'slo-alerting', objective: 'slo-dashboards' },
    ],
    level: 3,
    prerequisites: ['metrics-instrumentation', 'production-readiness'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['metrics-instrumentation', 'production-readiness'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [
          { kind: 'question', id: 'sre-targets-004' },
          { kind: 'question', id: 'sre-targets-006' },
        ],
      },
      {
        id: 'slis-and-budgets',
        type: 'explanation',
        title: 'From metrics to SLIs, SLOs and error budgets',
        depths: {
          refresher: [
            '- **SLI** = good events / valid events, between 0% and 100%. Success: non-5xx over all requests. Latency: requests at or under the threshold over all requests, from the bucket at the threshold.',
            '- **SLO** = a target for the SLI over a window (99.9% over 30 days; the SRE Workbook finds four weeks a good general-purpose window).',
            '- **Error budget** = 100% − SLO. At 99.9% over 30 days: 0.1% of requests, or 43.2 minutes of complete outage.',
            '- **Recording rules** compute each ratio per window: sum numerator and denominator across instances, then divide. Name them `level:metric:operations`.',
            '- Measure as close to the user as practical: the load balancer sees failures the service cannot report about itself.',
          ].join('\n'),
          foundational: [
            'The readiness review lesson treated "an SLO with alerts that link to runbooks" as one line of a checklist. This lesson builds that line.',
            '',
            '**Indicator.** A service level indicator is a measurement of what users experience, written as a ratio: the number of **good** events divided by the number of **valid** events. The SRE Workbook recommends a ratio of good to total events, which always lies between 0% (nothing works) and 100% (nothing is broken); "valid" adds the decision of which events count at all. Two indicators cover most request-driven services:',
            '',
            '- **success**: requests that did not fail with a server error, over all requests;',
            '- **latency**: requests that completed within a threshold, over all requests.',
            '',
            '"Valid" is a decision to write down: health checks, requests rejected because the client sent garbage (4xx) or synthetic probes may be excluded. Two engineers reading the definition should compute the same number.',
            '',
            '**Objective.** A service level objective is a target for the indicator over a window: "99.9% of requests succeed, over a rolling 30 days". The target should come from what users need and from what the service achieves today, and it is agreed with the product owner along with an error budget policy (what happens when the budget runs out).',
            '',
            '**Error budget.** The budget is 100% minus the SLO: the failures the objective allows. At 99.9% it is 0.1% of requests. With steady traffic it can be expressed in time: 30 days are 43,200 minutes, so 0.1% is **43.2 minutes** of complete outage, or 432 minutes at 10% of requests failing. The Workbook\'s example: 3 million requests in four weeks at 99.9% allow 3,000 errors.',
            '',
            '**Where to measure.** The Workbook lists application server logs, load balancer monitoring, black-box monitoring and client-side instrumentation. A service cannot count requests that never reached it; the load balancer can, which is why it is often the better source for the success indicator.',
            '',
            '**Common misconceptions.** "A latency objective needs a percentile": "95% within 250 ms" is already a ratio. "The SLO is what the SLA promises": the SLO is the internal trigger, usually tighter. "100% is the right target": it leaves no budget for change and is not achievable.',
          ].join('\n'),
          mechanism: [
            '**Recording rules.** Alerts and dashboards read the same ratios over several windows, so they are computed once by recording rules. The Prometheus naming convention is `level:metric:operations`, for example `job:slo_errors_per_request:ratio_rate1h`. Two rules from the instrumentation lesson apply:',
            '',
            '- aggregate the numerator and the denominator separately, then divide; never average ratios;',
            '- make the numerator a value even when nothing has failed: `(sum(rate(…{code=~"5.."}[1h])) or vector(0)) / sum(rate(…[1h]))`.',
            '',
            'For the latency indicator, the bucket at the threshold gives the good events:\n\n```\nsum(rate(orders_request_duration_seconds_bucket{le="0.25"}[1h]))\n/\nsum(rate(orders_request_duration_seconds_count[1h]))\n```',
            '',
            '**Budget in requests versus time.** The time form (43.2 minutes) assumes steady traffic. When traffic varies, an hour of outage at the peak spends more budget than an hour at night; request-based ratios account for that by themselves.',
          ].join('\n'),
        },
        simplifications: [
          'Windowing choices (rolling versus calendar), SLIs for pipelines and freshness, and client-side measurement are only mentioned.',
          'The error budget policy itself is a product agreement; this lesson assumes one exists.',
        ],
      },
      {
        id: 'burn-rate-alerts',
        type: 'explanation',
        title: 'Burn rate and multi-window alerts',
        depths: {
          refresher: [
            '- **Burn rate** = current bad ratio / allowed bad ratio. At 1 the budget lasts exactly the window; at 14.4 a 30-day budget lasts 50 hours.',
            '- Workbook values for 30 days: page at **14.4×** over 1 h with a 5 min short window (2% of the budget spent), page at **6×** over 6 h with 30 min (5%), ticket at **1×** over 3 d with 6 h (10%).',
            '- Threshold on the ratio = burn rate × (1 − SLO): for 99.9%, 1.44%, 0.6% and 0.1%.',
            '- Both windows must be above the threshold (`and`): the long one for significance, the short one (about 1/12 of the long) so the alert resets minutes after a fix.',
            '- No `for:` durations in SLO alerts: they delay every alert equally, whatever the severity.',
            '- Page on symptoms that threaten the objective; causes (CPU, dependency latency) go on dashboards and tickets.',
          ].join('\n'),
          foundational: [
            '**Why thresholds fail.** "Error rate above 1% for 5 minutes" has no relation to the budget. For a 99.9% objective it pages on a five-minute blip that spends about 0.1% of the month\'s budget, and it never fires on 0.5% errors for days, which would spend the whole budget in six days. The SRE Workbook judges alerts on precision (pages are real), recall (real problems page), **detection time** and **reset time** (how long it keeps firing after the problem is gone).',
            '',
            '**Burn rate.** The Workbook defines it as how fast, relative to the SLO, the service consumes the error budget. Burn rate 1 spends exactly the budget over the window. A burn rate of 14.4 for one hour spends 14.4 / 720 = 2% of a 30-day budget.',
            '',
            '**Multiple burn rates.** A fast burn needs a page within minutes; a slow burn needs attention within a day. So there are several rules, each with a burn rate and a window chosen so that it fires after a given share of the budget is spent (table below).',
            '',
            '**Multiple windows.** A long window alone resets slowly: after an hour-long outage, the 1-hour error ratio stays above 1.44% for most of an hour after the fix. Adding a **short window**, about 1/12 of the long one, and requiring both fixes that: the 5-minute ratio drops below the threshold about five minutes after recovery. The Workbook\'s PromQL example joins the two windows with `and`, and combines the rules for one severity with `or`.',
            '',
            '**Durations.** A `for:` clause makes Prometheus wait until the condition has held for the given time before the alert fires. The Workbook\'s analysis shows that a fixed duration delays a total outage as much as a mild burn, so it does not recommend durations in SLO alerting. A threshold alert on a cause, such as a disk filling, may still use one. `keep_firing_for` is the opposite tool: it keeps an alert firing for a while after the condition clears, against flapping.',
            '',
            '**Symptoms and causes.** The SRE book separates what is broken (the symptom) from why (a possibly intermediate cause), and asks that every page be actionable and urgent. High CPU with healthy latency harms no one; a slow dependency matters only when it shows in the objective. Page on the burn of user-facing objectives; show causes on the dashboard the page links to; turn the rest into tickets or delete them.',
            '',
            '**Common misconceptions.** "Paging when either window is high catches more": it pages on blips and resets late. "More alerts are safer": alert fatigue makes people ignore the pager. "A low-traffic service can use the same rules": with a few requests per window, one failure is a large ratio.',
          ].join('\n'),
          production: [
            '**Low traffic.** The Workbook notes that unimportant events are harder to tell apart automatically in low-traffic services: at 10 requests an hour, a single failure is an hourly error ratio of 10%, far above any page threshold. At 2 requests per second a 5-minute window holds about 600 requests; nine failures are 1.5%, above a 1.44% threshold. Options: require a minimum number of requests in the window, rely on the longer windows at night, add synthetic requests to keep the denominator meaningful, or group small services under one objective.',
            '',
            '**Loose objectives.** The thresholds follow from the budget. For a 95% latency objective, the 14.4× page needs 72% of requests to be slow (and 20× is the most a 5% budget can burn). If users suffer long before that, change the objective or the policy; do not invent thresholds the budget does not justify.',
            '',
            '**Lab windows.** Lab 7 of the cloud-platform-lab project implements the 14.4× rule for a 99% objective with compressed windows (5 minutes and 1 minute instead of 1 hour and 5 minutes), so that its alert can fire within minutes, and supplies `promtool` unit tests: errors well inside the budget that must not page, a sustained burn that must, and a recovery after which the page must resolve while the long window is still high. Its README states the production windows; treat the compressed ones as a teaching device. The lab\'s latency page is kept simpler, a p95 above 250 ms for 30 seconds; the application item on replacing a percentile threshold page shows what a latency burn-rate alert would do instead.',
            '',
            '**Rules as code.** Generate burn-rate rules from a small SLO definition (target, window, indicator) instead of copying constants per service; test them with `promtool test rules`; review pages per shift and the share that needed action.',
          ].join('\n'),
        },
        simplifications: [
          'Only the Workbook\'s 30-day parameters are shown; other windows scale the burn rates.',
          'Alertmanager routing, grouping and silencing are not covered.',
        ],
      },
      {
        id: 'burn-table',
        type: 'diagram',
        title: 'The Workbook\'s burn-rate alerts for a 99.9% objective',
        purpose:
          'Compare the last two columns: each rule fires after a fixed share of the budget is spent, and the faster the burn, the sooner the whole budget would be gone. The short window is about a twelfth of the long one.',
        exhibit: {
          id: 'burn-rates',
          kind: 'table',
          title: 'Multi-window, multi-burn-rate alerts, 30-day window, 99.9% SLO',
          columns: ['Severity', 'Long window', 'Short window', 'Burn rate', 'Budget spent when it fires', 'Error ratio threshold', 'Whole budget gone after'],
          rows: [
            ['Page', '1 hour', '5 minutes', 14.4, '2%', '1.44%', '50 hours'],
            ['Page', '6 hours', '30 minutes', 6, '5%', '0.6%', '5 days'],
            ['Ticket', '3 days', '6 hours', 1, '10%', '0.1%', '30 days'],
          ],
          caption: 'The first five columns are the SRE Workbook\'s recommended parameters (chapter 5, read 2026-12-14). The last two are computed: threshold = burn rate × 0.1%; time = 720 hours / burn rate.',
        },
        alt: 'A table of three alert rules for a 99.9% objective over 30 days. Page: long window one hour, short window five minutes, burn rate 14.4, two percent of the budget spent when it fires, error ratio threshold 1.44 percent, whole budget gone after 50 hours. Page: six hours and thirty minutes, burn rate 6, five percent of the budget, threshold 0.6 percent, budget gone after five days. Ticket: three days and six hours, burn rate 1, ten percent of the budget, threshold 0.1 percent, budget gone after 30 days.',
      },
      {
        id: 'worked-fast-burn',
        type: 'worked-example',
        title: 'Worked example: when the fast-burn page fires and when it stops',
        problem:
          'A payments API has the SLO 99.9% of requests succeed over 30 days, and the Workbook\'s fast-burn page: 14.4× over 1 hour and over 5 minutes. Compute the budget, the threshold, how long the page takes to fire for a complete outage and for 5% of requests failing, how much budget is spent by then, and how long the page keeps firing after recovery, with and without the short window.',
        assumptions: [
          'Steady traffic and no failures before the incident.',
          'The recording rules for both windows are correct and evaluated often enough to ignore evaluation delay.',
          'For the reset, the outage lasted at least an hour.',
        ],
        steps: [
          {
            text: 'Budget: 0.1% of 30 days = 0.001 × 43,200 minutes = 43.2 minutes of complete outage.',
            why: 'Every later number is a share of this budget.',
          },
          {
            text: 'Threshold: 14.4 × 0.1% = 1.44% errors, in both windows. The 14.4 is 2% of the budget in one hour: 0.02 × 720 hours.',
            why: 'Thresholds are burn rates multiplied by the allowed error ratio; typing a different budget constant is the most common mistake in these rules.',
          },
          {
            text: 'Complete outage: the 1-hour ratio after t minutes is t / 60. It exceeds 1.44% after 0.0144 × 60 ≈ 0.86 minutes; the 5-minute ratio exceeds it after about 4 seconds.',
            why: 'Both windows must be above the threshold, so the slower one decides.',
            state: 'Page after about 52 seconds of total outage.',
          },
          {
            text: 'Partial failure: 5% of requests fail (burn rate 50). When does the page fire, and how much budget is spent by then?',
            why: 'Real incidents are rarely total; checking a partial case shows that the rule is tied to budget, not to severity alone.',
            learnerCompletes: true,
            state: 'The 1-hour ratio is 0.05 × t / 60; it passes 1.44% when t > 0.0144 × 60 / 0.05 ≈ 17.3 minutes (the 5-minute window passed after about 1.4 minutes). Spent: 0.05 × 17.28 = 0.864 minutes of full outage, 0.864 / 43.2 = 2% of the budget, the share the rule was designed for.',
          },
          {
            text: 'Reset after a long outage ends: the 5-minute ratio is (5 − s) / 5 after s minutes of health; it drops below 1.44% after 5 × (1 − 0.0144) ≈ 4.9 minutes. The 1-hour ratio alone would stay above it for 60 × (1 − 0.0144) ≈ 59 minutes.',
            why: 'This is the reset time the short window buys: the page stops within minutes of the fix instead of an hour later.',
          },
        ],
        result:
          'Budget 43.2 minutes; threshold 1.44%; the page fires after about 52 seconds of total outage or about 17 minutes at 5% errors, in both cases when about 2% of the budget is spent, and resolves about 5 minutes after recovery instead of about 59.',
        incorrectApproach: {
          approach: 'Page when the error ratio is above 1.44% for 5 minutes (`for: 5m`), which seems equivalent and simpler.',
          whyItFails:
            'It pages on any five-minute blip, spending about 0.17% of the budget; it waits the same five minutes during a total outage; and it never fires on a steady 0.5% (burn rate 5), which spends the whole budget in six days. The multi-window rule fires in proportion to budget spent and resets quickly.',
        },
      },
      {
        id: 'dashboards',
        type: 'explanation',
        title: 'Dashboards that answer one question, and alerts people trust',
        depths: {
          refresher: [
            '- A dashboard answers **one stated question**, such as "are users of orders affected, and is it us or a dependency?". Grafana\'s best practices: a dashboard should tell a story or answer a question; avoid dashboard sprawl.',
            '- Layout from symptom to cause: objective and burn rate; RED by route; per-instance views; dependency latency and failures; saturation (in flight, pools, CPU).',
            '- **Saturation** of the service: utilisation and queues rise, time is spent inside it. **Dependency slowness**: the dependency\'s histogram moves, in-flight rises because each request waits longer (Little\'s law), CPU may fall.',
            '- **One bad instance**: the median holds, the tail moves, and the slow share is about one instance\'s share of traffic.',
            '- Alert fatigue: every page actionable and urgent, with a runbook; review pages per shift and delete or demote the rest.',
          ].join('\n'),
          foundational: [
            '**One question per dashboard.** A page links to a dashboard, and at night nobody has time to read forty panels. Write the question in the dashboard\'s description and keep only the panels that answer it. For a service page the question is usually: are users affected, how badly, and is the cause here, in one instance, or in a dependency? Lab 7 asks for exactly that: a description that states the question, and panels for the error ratio, the p95 against the objective, requests by status code, the dependency\'s latency and failures, and requests in flight.',
            '',
            '**From symptom to cause.** Order the panels the way an investigation goes: the objective and its burn first (is it real?), then rate, errors and duration by route and by instance (which requests?), then dependencies and saturation (why?). Links or exemplars from latency panels to traces, and from traces to logs by trace id, finish the path.',
            '',
            '**Telling saturation from a slow dependency.** Both make requests slower and raise the number of requests in flight. They differ in where the time goes:',
            '',
            '- **Saturation**: the service runs out of something (CPU, threads, connections). Utilisation and queue or pool waits rise, and the added time is not explained by any dependency call.',
            '- **Dependency slowness**: the dependency\'s duration histogram rises by about the same amount as the service\'s latency, ideally confirmed on the dependency\'s own server side. Requests in flight rise because, by Little\'s law, in flight = arrival rate × time in the system; at a constant rate, longer requests mean more of them at once. CPU can even fall, since waiting costs none.',
            '- **One bad instance**: a fleet median that does not move while the tail does, and a slow share close to the instance\'s share of traffic, point to one instance; the per-instance view confirms it.',
            '',
            'The actions are opposite: capacity for saturation, the dependency (its owners, timeouts and fallbacks) for slowness, taking the instance out of rotation for a bad instance. Scaling out during dependency slowness only adds callers waiting on the same slow calls.',
            '',
            '**Alert fatigue.** The SRE book asks that every page be actionable and urgent. Pages that resolve by themselves, fire on causes nobody acts on, or duplicate each other teach people to ignore the pager, and the one real page is then missed. Treat alert quality as an ongoing job: count pages per shift, record which needed action, and delete or demote the rest.',
          ].join('\n'),
        },
        simplifications: [
          'Little\'s law holds for averages in a steady state; during the first minutes of a change the gauge lags.',
        ],
      },
      {
        id: 'guided-burn-rules',
        type: 'guided',
        title: 'Guided practice: burn-rate rules with two defects',
        item: { kind: 'question', id: 'sre-targets-012' },
        support:
          'For each rule, write down the threshold it should have (burn rate × 0.1%) and how its two windows should be combined. Then compare line by line.',
      },
      {
        id: 'apply-budget-left',
        type: 'application',
        title: 'Application: hours left in the budget',
        item: { kind: 'question', id: 'sre-targets-011' },
      },
      {
        id: 'apply-dashboard',
        type: 'application',
        title: 'Application: more requests in flight at a flat rate',
        item: { kind: 'question', id: 'sre-targets-014' },
      },
      {
        id: 'apply-investigation',
        type: 'application',
        title: 'Application: from a latency page to the request that explains it',
        item: { kind: 'question', id: 'sre-observability-019' },
      },
      {
        id: 'apply-tail',
        type: 'application',
        title: 'Application: only the tail moved',
        item: { kind: 'question', id: 'sre-incidents-003' },
      },
      {
        id: 'apply-alert-design',
        type: 'application',
        title: 'Application: replace a percentile threshold page',
        item: { kind: 'question', id: 'sre-targets-013' },
      },
      {
        id: 'transfer-pipeline',
        type: 'transfer',
        title: 'Transfer: objectives for a settlement pipeline',
        item: { kind: 'question', id: 'sre-targets-008' },
        shift:
          'The service is an event pipeline, not a request handler, so the indicators measure freshness, completeness and correctness of data rather than the success and latency of requests.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'An SLI is good events over valid events; latency becomes a ratio through the bucket at the threshold.',
          'Error budget = 100% − SLO: 43.2 minutes per 30 days at 99.9%; compute it in requests when traffic varies.',
          'Burn rate = bad ratio / allowed bad ratio; thresholds are burn rate × budget, recomputed for every objective.',
          'Page at 14.4× (1 h and 5 min) and 6× (6 h and 30 min), ticket at 1× (3 d and 6 h), joining the two windows of a rule with `and`.',
          'No `for:` on SLO alerts; the short window gives fast reset, the long one significance.',
          'Page on symptoms that threaten an objective; causes belong on the dashboard the page links to.',
          'A dashboard answers one question: symptom first, then which requests, then dependency or saturation.',
          'Rising in-flight at a flat rate means longer requests (Little\'s law); find where the time goes before adding capacity.',
        ],
      },
    ],
    completion: {
      attempt: ['apply-budget-left', 'apply-dashboard', 'apply-investigation', 'apply-tail', 'apply-alert-design', 'transfer-pipeline'],
    },
    resources: [
      { kind: 'primer', id: 'sre/reliability-targets' },
      { kind: 'lesson', id: 'reliability-production-readiness' },
      { kind: 'lesson', id: 'observability-instrumentation' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'eb63b2541cf555c8',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
])
