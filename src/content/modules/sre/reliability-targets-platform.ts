import { code, defineQuestions } from '@/content/define'

/**
 * Part 7E: error budgets, burn-rate alert rules and reading a dashboard during a page. Exhibits are constructed
 * for the questions and say so; nothing here was captured from a running system.
 */
export default defineQuestions('sre', 'reliability-targets', [
  {
    id: 'sre-targets-011',
    tags: ['error-budget', 'burn-rate', 'slo', 'estimation'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Hours left in an error budget at the current burn rate',
    prompt:
      '`ledger-api` has the SLO **99.9%** of requests succeed, over a rolling **30-day** window. Its budget dashboard shows that **40%** of the error budget of the current window is already spent. For the last six hours, **0.8%** of requests have failed, steadily, at steady traffic.\n\nIf nothing changes, how many hours remain until the error budget is fully spent? Ignore failures that leave the rolling window in the meantime.',
    unit: 'hours',
    expected: 54,
    fullWithinPct: 2,
    partialWithinFactor: 1.25,
    explanation:
      '**Burn rate.** The budget allows 0.1% of requests to fail. Failing at 0.8% spends it 0.8 / 0.1 = **8** times as fast as the rate that would use exactly the whole budget in 30 days.\n\n**Time for a full budget.** At burn rate 1 the budget lasts the whole window, 30 × 24 = 720 hours. At burn rate 8 a full budget lasts 720 / 8 = 90 hours.\n\n**What is left.** 60% of the budget remains: 0.6 × 90 = **54 hours**.\n\nThe same in minutes of budget: 0.1% of 43,200 minutes is 43.2 minutes of complete outage; 60% of it is 25.92 minutes. Failing 0.8% of requests spends 0.008 minutes of budget per minute, so 25.92 / 0.008 = 3,240 minutes = 54 hours.\n\nCommon slips: forgetting the 40% already spent gives 90 hours; using the error ratio instead of the burn rate (0.6 × 720 / 0.8) gives nonsense.\n\nFor alerting, this burn rate sits between the SRE Workbook\'s two page conditions for a 30-day SLO: above 6 (the 6-hour window threshold, 0.6% errors), below 14.4 (the 1-hour threshold, 1.44%). The 6-hour rule pages; the 1-hour rule does not. That is the design: the budget would be gone in a little over two days, so someone should act today, but not within minutes.',
    productionImplications:
      'Expressing the state as "54 hours of budget left at the current rate" is what makes a slow incident actionable: it tells the on-call engineer and the product owner how urgent it is in the units they plan in. A budget dashboard should show both numbers, budget remaining and the current burn rate over a few windows. Remember the simplification: in a rolling window, old failures drop out as time passes, which gives back a little budget; a burn this steady still exhausts it within the estimate\'s order of magnitude.',
    misconceptions: [
      {
        claim: 'An error ratio below 1% is harmless for a 99.9% service.',
        correction:
          'What matters is the ratio to the budget: 0.8% errors is a burn rate of 8, which exhausts a full 30-day budget in under four days.',
      },
      {
        claim: 'The burn rate is the share of the budget already spent.',
        correction:
          'Burn rate is a speed: the current error ratio divided by the error ratio the SLO allows. The budget spent is a position; the time left needs both.',
      },
    ],
    modelAnswer:
      'The budget is 0.1% of requests, so 0.8% failing is a burn rate of eight. A full 30-day budget is 720 hours at burn rate one, so 90 hours at eight. Sixty percent is left, so about 54 hours. That is the case the six-hour, six-times rule exists for: it pages, but nobody needs to be woken within minutes, and the burn-rate view tells the product owner that the budget is gone in about two days if nothing is done.',
    followUps: [
      {
        prompt: 'What does an error budget policy say should happen when the budget is projected to run out in two days?',
        difficulty: 'intermediate',
        keyPoints: [
          'The policy is agreed in advance with product: it is not decided during the incident',
          'Typical content: pause risky releases, prioritise reliability work, review the cause',
          'It names who decides on exceptions and what happens when the budget is exhausted',
        ],
      },
      {
        prompt: 'How long after this burn started would the Workbook\'s 6-hour, 6× page have fired, assuming no failures before?',
        difficulty: 'advanced',
        keyPoints: [
          'The 6-hour error ratio grows as 0.8% × t / 6 h while the window fills',
          'It exceeds the 0.6% threshold when t > 6 h × 0.6 / 0.8 = 4.5 hours',
          'The 30-minute short window is above 0.6% after 22.5 minutes, so the long window decides',
          'By then 0.8% × 4.5 h = 0.036 hours of full outage, 5% of the budget, has been spent, which is what the rule is built for',
        ],
      },
    ],
    prerequisites: ['Error budgets'],
    versions: [],
    references: [
      { title: 'The Site Reliability Workbook, chapter 5: Alerting on SLOs', url: 'https://sre.google/workbook/alerting-on-slos/', kind: 'book' },
      { title: 'The Site Reliability Workbook, chapter 2: Implementing SLOs', url: 'https://sre.google/workbook/implementing-slos/', kind: 'book' },
    ],
    hints: ['How many times the allowed error ratio is 0.8%?', 'How long does a whole budget last at burn rate 1?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '49851c290852b141',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Prometheus, OpenTelemetry (Collector READMEs and changelog at v0.167.0), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'sre-targets-012',
    tags: ['burn-rate', 'alerting', 'prometheus', 'multi-window', 'slo'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Burn-rate alert rules for a 99.9% objective',
    prompt:
      '`ledger-api` has the SLO **99.9%** of requests succeed over 30 days. The team implements the multi-window, multi-burn-rate alerts of the SRE Workbook (page at 14.4× over 1 hour with a 5-minute short window, page at 6× over 6 hours with a 30-minute short window, ticket at 1× over 3 days with a 6-hour short window). The recording rules `job:slo_errors_per_request:ratio_rate<window>` exist and are correct.\n\nTwo lines make the alerts behave differently from that design. Select **both**.',
    snippet: {
      language: 'yaml',
      code: code`
        groups:
          - name: ledger-slo-alerts
            rules:
              - alert: LedgerErrorBudgetFastBurn
                expr: |
                  job:slo_errors_per_request:ratio_rate1h{job="ledger"} > (14.4 * 0.001)
                  or
                  job:slo_errors_per_request:ratio_rate5m{job="ledger"} > (14.4 * 0.001)
                labels:
                  severity: page
              - alert: LedgerErrorBudgetSlowBurn
                expr: |
                  job:slo_errors_per_request:ratio_rate6h{job="ledger"} > (6 * 0.01)
                  and
                  job:slo_errors_per_request:ratio_rate30m{job="ledger"} > (6 * 0.001)
                labels:
                  severity: page
              - alert: LedgerErrorBudgetTicket
                expr: |
                  job:slo_errors_per_request:ratio_rate3d{job="ledger"} > 0.001
                  and
                  job:slo_errors_per_request:ratio_rate6h{job="ledger"} > 0.001
                labels:
                  severity: ticket
      `,
    },
    answer: [7, 13],
    lineNotes: {
      '15': 'Correct: the short window uses the same threshold as its long window, 6 × 0.1% = 0.6%.',
      '20': 'Correct: burn rate 1 means the error ratio equals the budget, 0.1%, so the threshold is 0.001 with no multiplier.',
      '10': 'The fast burn should page: at 14.4× the whole budget would be gone in about two days, and 2% of it is spent within the hour.',
    },
    explanation:
      '**Line 7: `or` instead of `and`.** Comparison operators in PromQL filter: each side returns the series above its threshold. `or` makes the union, so the alert fires when **either** window is above 1.44%. The two windows are meant to be required together:\n\n- the **long** window (1 hour) shows that the burn is significant: 1.44% of an hour\'s requests is 2% of the 30-day budget;\n- the **short** window (5 minutes) shows that it is still happening, so the alert stops soon after a fix.\n\nWith `or`, a five-minute blip at 1.44% pages, although it spends about 0.17% of the budget (1.44% × 5 minutes = 0.072 minutes, out of 43.2), and after a real outage the 1-hour window alone keeps the page firing for most of an hour after the fix. Both are the failures the Workbook\'s design removes; its example joins the two windows with `and`.\n\n**Line 13: the budget is 0.001, not 0.01.** For a 99.9% SLO the allowed error ratio is 0.1%, so burn rate 6 is 0.6%. `6 * 0.01` is 6%: the long-window condition now needs a burn rate of 60, and the slow-burn page effectively never fires for the slow, sustained problems it exists to catch. The short window on line 15 has the right value, which makes the mismatch easy to miss.',
    productionImplications:
      'Burn-rate rules are easy to get subtly wrong because each one looks reasonable on its own. Unit-test them with `promtool test rules`: a short spike that must not page, a sustained burn at 7× that must page after the right time, and a recovery after which the page must resolve within minutes. Generate the rules from the SLO (target and windows) rather than typing constants per service; most SLO tooling does this, and it removes the class of mistake on line 13.',
    misconceptions: [
      {
        claim: 'Paging when either window is above the threshold catches more incidents, so it is safer.',
        correction:
          'It catches short blips that hardly touch the budget, and it keeps firing long after recovery. Requiring both windows keeps significance and fast reset together.',
      },
      {
        claim: 'The threshold of a burn-rate alert is the burn rate itself.',
        correction:
          'It is the burn rate multiplied by the allowed error ratio, 1 − SLO. For 99.9% that is 0.001, so 14.4× is 1.44% errors.',
      },
    ],
    modelAnswer:
      'Line seven joins the windows with or, so either one alone pages. A five-minute blip pages although it costs a fraction of a percent of the budget, and after an outage the one-hour window keeps it firing for most of an hour. It has to be and: the long window for significance, the short one so it resets. Line thirteen uses 0.01 as the budget, but a 99.9% objective allows 0.001, so the six-hour condition needs a 6% error ratio, a burn rate of sixty, and the slow-burn page never fires. The short window on line fifteen has the right constant, which is why it is easy to miss.',
    followUps: [
      {
        prompt: 'With the rules fixed, how long after a complete outage starts does the fast-burn page fire, and, if the outage lasted at least an hour, how long after recovery does it resolve?',
        difficulty: 'advanced',
        keyPoints: [
          'The 1-hour ratio is t / 60 minutes during a full outage; it exceeds 1.44% after about 0.86 minutes, roughly 52 seconds',
          'The 5-minute window exceeds it even sooner, so the long window decides',
          'After recovery the 5-minute ratio falls below 1.44% about 4.9 minutes later, and the page resolves',
          'Without the short window it would keep firing for about 59 minutes',
        ],
      },
      {
        prompt: 'Why does the Workbook advise against adding `for:` durations to these alerts?',
        difficulty: 'advanced',
        keyPoints: [
          'A fixed duration delays every alert by the same time, whatever the severity',
          'A severe outage then waits as long as a mild burn, which hurts detection time',
          'The multi-window design already filters blips through the long window',
          'The Workbook concludes that durations are not recommended in SLO-based alerting criteria',
        ],
      },
    ],
    prerequisites: ['Error budgets and burn rate', 'PromQL comparison and set operators'],
    versions: [{ tech: 'Prometheus', range: '2.x and 3.x' }],
    references: [
      { title: 'The Site Reliability Workbook, chapter 5: Alerting on SLOs', url: 'https://sre.google/workbook/alerting-on-slos/', kind: 'book' },
      { title: 'Prometheus documentation: Operators (comparison and logical operators)', url: 'https://prometheus.io/docs/prometheus/latest/querying/operators/', kind: 'official' },
      { title: 'Prometheus documentation: Alerting rules', url: 'https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/', kind: 'official' },
    ],
    hints: ['What does `or` return when only one side has a series above its threshold?', 'What error ratio does a 99.9% objective allow?'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '452ce10e25b4cf2b',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Prometheus, OpenTelemetry (Collector READMEs and changelog at v0.167.0), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'sre-targets-013',
    tags: ['slo', 'latency-sli', 'burn-rate', 'alerting', 'dashboards'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Replacing a percentile threshold page with SLO alerts',
    prompt:
      '`search-api` has two objectives over 30 days: **99%** of requests succeed, and **95%** of requests complete within **250 ms**. Its latency histogram has boundaries at 0.05, 0.1, 0.25, 0.5, 1 and 2.5 s. Traffic is about 200 requests per second by day and 2 per second at night.\n\nToday it has two pages:\n\n- p99 latency above 1 s for 30 seconds;\n- error ratio above 2% for 5 minutes.\n\nThe on-call engineers complain about night pages that resolve by themselves, and a two-day period in which 20% of requests took between 250 and 500 ms went unnoticed.\n\nRedesign the alerting for both objectives, and the dashboard the page links to. Give the expressions or the numbers that matter.',
    rubric: [
      { id: 'latency-sli', text: 'Defines the latency SLI as the share of requests at or under 250 ms, computed exactly from the `le="0.25"` bucket over the count, rather than as a p95 threshold', weight: 3, level: 'must' },
      { id: 'recording', text: 'Uses recording rules for the good and total rates (or the bad ratio) over each alert window, summing across instances before dividing', weight: 2, level: 'must' },
      { id: 'thresholds', text: 'Computes the burn-rate thresholds for each objective: 14.4% and 6% errors for the 99% objective; 72% and 30% slow requests for the 95% objective; the 1× ticket at 1% and 5%', weight: 3, level: 'must' },
      { id: 'windows', text: 'Requires long and short windows together (1 h with 5 min, 6 h with 30 min), pages on the fast and medium burns, and opens a ticket for the slow burn', weight: 2, level: 'must' },
      { id: 'missed', text: 'Explains why the two-day slowdown was missed and would now be caught: 20% slow is a burn rate of 4, which the 3-day ticket catches, while a p99 threshold at 1 s never sees requests that are slow but under a second and says nothing about budget', weight: 2, level: 'senior' },
      { id: 'low-traffic', text: 'Handles the night: at 2 requests per second a 5-minute window holds about 600 requests, so a few failures swing the ratio; proposes a minimum request count, longer windows, or synthetic traffic', weight: 2, level: 'senior' },
      { id: 'dashboard', text: 'Builds the linked dashboard around one question ("are users of search-api affected, and is it us or a dependency?"): objective and burn first, then rate, errors and latency by route, dependency latency and saturation signals', weight: 2, level: 'senior' },
      { id: 'loose-target', text: 'Notices that with a 95% target the fast-burn page needs 72% of requests to be slow, so only a severe slowdown pages fast, and decides deliberately whether the target or the policy should change', weight: 2, level: 'staff' },
      { id: 'causes-off-pager', text: 'Keeps cause signals such as dependency latency and CPU on the dashboard and in tickets, not as pages, and gives each page a runbook', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Keeps a percentile threshold page and only lengthens its duration',
      'Averages per-instance percentiles or ratios to compute the SLI',
      'Proposes the same burn-rate thresholds for both objectives without recomputing them from each budget',
      'Pages on dependency latency or CPU because they are early warnings',
    ],
    explanation:
      '**Make latency an SLI.** "95% within 250 ms" is a ratio of good to total requests. Because 0.25 is a bucket boundary, it is exact:\n\n```\nsum(rate(search_request_duration_seconds_bucket{le="0.25"}[1h]))\n/\nsum(rate(search_request_duration_seconds_count[1h]))\n```\n\nThe bad ratio is one minus that. Record it for each window (5m, 30m, 1h, 6h, 3d), like the error ratio.\n\n**Compute the thresholds from each budget.** Burn rate 14.4 means 2% of a 30-day budget in an hour, whatever the objective; the threshold is the burn rate times the allowed bad ratio:\n\n- success, 99%, budget 1%: page at 14.4% errors (1 h and 5 min), page at 6% (6 h and 30 min), ticket at 1% (3 d and 6 h);\n- latency, 95%, budget 5%: page at 72% slow, page at 30% slow, ticket at 5% slow.\n\n**Why the old rules failed.** A p99 above 1 s says that more than 1% of the requests in the query\'s window took over a second; at night, at 2 requests per second, that can be one or two requests, so it pages on noise that spends almost no budget, and 30 seconds of `for` filters little. It also looks at the wrong threshold: requests between 250 and 500 ms break the objective but never move a p99 above 1 s, which is how the slowdown went unnoticed. The two-day slowdown at 20% slow is a burn rate of 4 for the latency objective: it never needed a page within minutes, but it spent 4 × 2 / 30 ≈ 27% of the budget, and the 3-day ticket (5% slow over 3 days and 6 hours) would have caught it, after about 18 hours if it started from a clean window and traffic were steady (the ratios count requests, so the day-night swing moves this by some hours).\n\n**Low traffic.** At 2 requests per second, a 5-minute window holds about 600 requests; nine failures are 1.5%, and a burst of failures from one bad client can cross 14.4%. Require a minimum number of requests in the window, rely on the longer windows at night, or add synthetic requests to keep the denominator meaningful.\n\n**The dashboard.** One question: are users of `search-api` affected, and is the cause here or in a dependency? Objective and burn rate on top; rate, errors and latency by route; dependency latency and failures; saturation such as requests in flight. Causes live here, not on the pager.\n\n**A judgement to make.** With a 95% target, the fast page needs 72% of requests to be slow. If users suffer at 40% slow for an hour, the problem is the target or the policy, not the alert arithmetic; say so rather than invent a threshold.',
    productionImplications:
      'Percentile thresholds are the most common latency page and one of the noisiest, because a percentile over a short window of low traffic is a small sample, and because it has no relation to budget. Ratio SLIs with burn-rate alerts give pages proportional to harm, resolve soon after recovery, and share one vocabulary with the error budget policy. Put the bucket boundary at the threshold before the alerts are written; it is a deployment, not a query, that fixes a missing boundary.',
    misconceptions: [
      {
        claim: 'A latency objective needs a percentile alert, because it is stated as a percentile.',
        correction:
          '"95% of requests within 250 ms" is a ratio of good to total requests. As a ratio it has an error budget and burn rates like any availability objective.',
      },
      {
        claim: 'Burn-rate thresholds are the same numbers for every objective.',
        correction:
          'The burn rates (14.4, 6, 1) are the same for a 30-day window; the thresholds on the bad ratio are those rates times each objective\'s budget.',
      },
    ],
    modelAnswer:
      'I would turn both objectives into ratios and alert on burn rate. Latency becomes the share of requests at or under 250 ms, which is exact because 0.25 is a bucket boundary: the 0.25 bucket rate over the count rate, summed across instances, recorded for each window. Then the thresholds come from each budget. The success objective has a 1% budget, so I page at 14.4% errors over an hour and five minutes, at 6% over six hours and thirty minutes, and open a ticket at 1% over three days. The latency objective has a 5% budget, so the same burn rates mean 72%, 30% and 5% slow.\n\nThat explains both complaints. The p99 page fires on one or two slow requests at night and costs no budget, and it never sees requests that are slow but under a second. The two-day slowdown at 20% slow is a burn rate of four, which spent about a quarter of the budget; the three-day ticket would have caught it.\n\nAt night I would require a minimum request count or use synthetic traffic. The page links to one dashboard that answers whether users are affected and whether it is us or a dependency: objective and burn on top, RED by route, then dependency latency and saturation. And I would point out that with a 95% target the fast page needs 72% slow requests; if that is not what users tolerate, the target needs a conversation, not a hand-tuned threshold.',
    followUps: [
      {
        prompt: 'A dependency\'s latency doubles but the objectives are still met. Should anyone be paged?',
        difficulty: 'intermediate',
        keyPoints: [
          'No page: users are not harmed and the budget is not burning fast',
          'It belongs on the dashboard and possibly in a ticket, as a cause to watch',
          'If it threatens the objective later, the burn-rate alert will say so',
          'Paging on causes trains people to ignore the pager',
        ],
        modelAnswer:
          'Not paged. The objectives are met, so users are fine and the budget is not burning. I would show it on the dashboard and maybe open a ticket for the owning team, because it is a cause that could become a problem. If it ever threatens the objective, the burn-rate alert fires. Paging on causes like this is how teams end up with forty pages a week and no trust in any of them.',
      },
      {
        prompt: 'The product owner says 250 ms is too strict for the search endpoint but fine for autocomplete. How does that change the SLIs and the alerts?',
        difficulty: 'advanced',
        keyPoints: [
          'Separate objectives per route or per user journey, each with its own threshold and budget',
          'Each threshold needs a bucket boundary, so the histogram boundaries may have to change',
          'The burn-rate rules multiply by the number of objectives; generate them rather than writing them by hand',
          'Low-traffic routes may need longer windows or be grouped',
        ],
        modelAnswer:
          'Then they are two journeys with two objectives: autocomplete at 250 ms and search at, say, 600 ms, each with its own budget and its own burn-rate rules. Each threshold needs a bucket boundary, so I would check the histogram boundaries before agreeing. The number of rules doubles, which is a reason to generate them from a small SLO definition instead of copying constants, and a quiet route may need longer windows or to be grouped with others.',
      },
    ],
    prerequisites: ['Error budgets and burn rate', 'Prometheus histograms', 'Symptom-based alerting'],
    versions: [{ tech: 'Prometheus', range: '2.x and 3.x', note: 'Classic histograms; Prometheus 3 writes the le value 0.25 the same way.' }],
    references: [
      { title: 'The Site Reliability Workbook, chapter 5: Alerting on SLOs', url: 'https://sre.google/workbook/alerting-on-slos/', kind: 'book' },
      { title: 'The Site Reliability Workbook, chapter 2: Implementing SLOs', url: 'https://sre.google/workbook/implementing-slos/', kind: 'book' },
      { title: 'Prometheus documentation: Histograms and summaries (share of requests within a threshold)', url: 'https://prometheus.io/docs/practices/histograms/', kind: 'official' },
      { title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems', url: 'https://sre.google/sre-book/monitoring-distributed-systems/', kind: 'book' },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '8a7a59bc92011b7d',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Prometheus, OpenTelemetry (Collector READMEs and changelog at v0.167.0), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'sre-targets-014',
    tags: ['dashboards', 'saturation', 'dependencies', 'littles-law', 'diagnosis'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'More requests in flight while the request rate stays flat',
    prompt:
      'At 10:08 the latency page of `orders` fires. `orders` calls `inventory` on every request. The on-call engineer opens the service dashboard; the table summarises its panels.\n\nWhich reading of the evidence is correct?',
    exhibits: [
      {
        id: 'panels',
        kind: 'table',
        title: 'orders dashboard, all instances (illustrative values, constructed for this question)',
        columns: ['Panel', '10:00', '10:10', '10:20'],
        rows: [
          ['Requests per second', 50, 51, 50],
          ['5xx ratio', '0.1%', '0.1%', '0.2%'],
          ['p95 latency (ms)', 95, 410, 420],
          ['Mean latency from _sum / _count (ms)', 60, 365, 372],
          ['Requests in flight', 3, 19, 19],
          ['CPU, mean of instances', '31%', '27%', '27%'],
          ['inventory call p95, measured by orders (ms)', 42, 352, 355],
          ['inventory request p95, measured by inventory (ms)', 38, 341, 343],
          ['inventory call failures per second', 0, 0, 0],
        ],
      },
    ],
    options: [
      {
        id: 'dependency',
        text: '`inventory` has become slower; requests in flight rose because each request waits longer, so the action belongs with the inventory call and its owners.',
        rationale:
          'Correct. At a flat 50 requests per second, Little\'s law gives 50 × 0.060 s = 3 requests in flight before and about 50 × 0.37 s ≈ 19 after: the rise is exactly what longer requests produce. The added time matches the inventory call, and inventory measures the same slowdown on its side.',
      },
      {
        id: 'saturated',
        text: '`orders` is saturated: requests in flight have grown sixfold, so it needs more instances before anything else.',
        rationale:
          'Saturation would show demand outgrowing capacity: rising utilisation, queueing inside orders, time that is not explained by the dependency. Here the rate is flat, CPU fell, and the inventory call accounts for the added latency. More instances would hold the same slow calls.',
      },
      {
        id: 'client-pool',
        text: 'The inventory timings are measured by `orders`, so they include waits in its own HTTP client pool; the evidence cannot tell the two services apart yet.',
        rationale:
          'That caveat is real for client-side timings, which is why the server-side row matters: inventory itself reports a p95 of 341 ms, so the time is spent inside inventory, not in a pool in orders.',
      },
      {
        id: 'interpolation',
        text: 'The jump in p95 may be an artefact of bucket interpolation, since no errors were added; confirm with traces before acting.',
        rationale:
          'The mean latency from `_sum` and `_count` involves no buckets and rose by about 300 ms too. The slowdown is real; errors are not required for a latency objective to burn.',
      },
      {
        id: 'no-budget',
        text: 'No requests failed, so no error budget is being spent; the page should be downgraded to a ticket.',
        rationale:
          'The latency objective counts slow requests as bad events. With the p95 above 250 ms, more than 5% of requests are slow, so its budget is burning even though the success objective is not.',
      },
    ],
    answer: 'dependency',
    explanation:
      'A dashboard is read by eliminating explanations, and the most useful rows here are the ones that did **not** move.\n\n- **Rate flat, CPU down:** no rise in demand and no sign that `orders` is working harder. CPU did not rise with the latency, which fits requests that spend the extra time waiting, since waiting uses no CPU.\n- **Latency up by about 300 ms, mean as well as p95:** the slowdown is real, not an interpolation effect.\n- **Inventory up by about 310 ms on both sides:** `orders` sees its calls take longer, and `inventory` measures the same on its own server side, so the time is spent in `inventory`, not in a client pool or network inside `orders`.\n- **Requests in flight up from 3 to 19:** Little\'s law says the number of requests in the system equals the arrival rate times the time each spends there. 50 per second × 0.06 s = 3; 50 × 0.37 s ≈ 19. The gauge rose because each request is held longer, not because more arrived.\n\nThis is the distinction between **saturation**, where the service itself runs out of a resource and queues, and **dependency slowness**, where the service waits on something else and its in-flight count rises as a consequence. The two call for opposite actions: capacity for the first, the dependency (and its timeouts, fallbacks and owners) for the second. Scaling out `orders` here would add more instances waiting on the same slow calls, and more concurrent load on `inventory`.',
    productionImplications:
      'Put the rows that separate these cases on one dashboard: request rate, in-flight requests and utilisation for the service itself, and the duration and failures of every dependency call, ideally with the dependency\'s own server-side view beside the client view. A rising in-flight gauge at flat traffic is an early signal that something downstream is slow; if the service has a concurrency limit, it will also be where saturation starts, as waiting requests fill the pool. Check timeouts: a dependency that slows from 40 to 340 ms is harmless only if the caller\'s timeout and pool size were chosen for it.',
    misconceptions: [
      {
        claim: 'More requests in flight means the service needs more capacity.',
        correction:
          'In-flight is rate times duration. At a flat rate it rises whenever requests take longer, including when they wait on a slow dependency.',
      },
      {
        claim: 'A page without errors is not an error budget problem.',
        correction:
          'A latency objective has its own budget. Slow requests are bad events for it, even when every request succeeds.',
      },
    ],
    modelAnswer:
      'The rate is flat and CPU went down, so this is not more demand or orders working harder. Latency rose by about three hundred milliseconds, in the mean as well as the p95, and the inventory call rose by the same amount, measured by orders and by inventory itself, so the time is spent in inventory. In-flight went from three to nineteen because by Little\'s law it is rate times duration: fifty a second times sixty milliseconds is three, times about 370 is nineteen. So this is a slow dependency, not saturation of orders, and scaling orders would only add callers waiting on inventory. I would go to the inventory owners and check our timeouts and fallback.',
    followUps: [
      {
        prompt: 'Which alert would you add, if any, for this situation, and with which severity?',
        difficulty: 'intermediate',
        keyPoints: [
          'The latency burn-rate page already covers user impact',
          'Dependency latency belongs on the dashboard and possibly in a ticket for the owning team',
          'The inventory team should have its own SLO and burn alerts, so they are paged for their own symptom',
          'No extra page on in-flight or dependency latency for orders',
        ],
      },
      {
        prompt: 'What would the same rows look like if `orders` itself were saturated, for example by a too-small database connection pool?',
        difficulty: 'advanced',
        keyPoints: [
          'Latency and in-flight rise while the dependency timings stay flat',
          'Pool metrics show waits and pending acquisitions; traces show long acquire spans',
          'CPU may stay low, because waiting for a connection uses no CPU',
          'The action is the pool size, hold times or capacity, not the dependency',
        ],
      },
    ],
    prerequisites: ["Little's law", 'RED and USE metrics'],
    versions: [],
    references: [
      { title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems', url: 'https://sre.google/sre-book/monitoring-distributed-systems/', kind: 'book' },
      { title: 'Brendan Gregg: The USE Method', url: 'https://www.brendangregg.com/usemethod.html', kind: 'article' },
      { title: 'Grafana documentation: Dashboard best practices (RED, USE)', url: 'https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/best-practices/', kind: 'official' },
    ],
    hints: ['Which rows did not move?', 'How are requests in flight related to the request rate and the latency?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'f6ab3b495e52f3d7',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Prometheus, OpenTelemetry (Collector READMEs and changelog at v0.167.0), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
