import { defineQuestions } from '@/content/define'

export default defineQuestions('sre', 'reliability-targets', [
  {
    id: 'sre-targets-001',
    tags: ['error-budget', 'slo', 'partial-outage', 'estimation'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Error budget consumed by a partial outage',
    prompt:
      '`checkout-api` has this SLO: **99.95%** of requests succeed, measured over a **30-day** window. Traffic is steady at about 400 requests per second.\n\nDuring one incident, **20%** of requests failed for **45 minutes**. Assume no other failures in the window.\n\nWhat percentage of the 30-day error budget did this incident consume?',
    unit: '% of the error budget',
    expected: 41.7,
    fullWithinPct: 3,
    partialWithinFactor: 1.2,
    explanation:
      'The error budget is the share of requests that is allowed to fail: 100% − 99.95% = 0.05%.\n\n**In requests:**\n\n- Requests in the window: 400 × 86,400 × 30 = 1,036,800,000.\n- Budget: 0.05% of that = 518,400 failed requests.\n- Failed in the incident: 20% × 400 × (45 × 60) = 216,000.\n- Consumed: 216,000 / 518,400 = **41.7%**.\n\n**The shortcut, in minutes:** with steady traffic the request rate cancels out. A 30-day window has 43,200 minutes, so the budget equals 0.05% × 43,200 = 21.6 minutes of *total* outage. Twenty percent failing for 45 minutes is equivalent to 0.20 × 45 = 9 minutes of total outage, and 9 / 21.6 = 41.7%.\n\nTwo mistakes are common. Treating the incident as a full outage gives 45 / 21.6 = 208%, which wrongly declares the SLO broken. Using the budget of the more familiar 99.9% target (43.2 minutes) gives 20.8%, which understates the damage by half.',
    productionImplications:
      'Budget arithmetic is what turns an incident from an anecdote into a decision. One 45-minute partial outage used two fifths of the month, so one more incident of the same size leaves almost nothing for planned risk such as migrations and releases. Teams with an error budget policy use this number to decide whether to keep shipping or to prioritise reliability work. The calculation also shows why partial failures must be measured as a ratio of requests: an availability probe that reports "up" during a 20% failure would record no budget spent at all.',
    misconceptions: [
      {
        claim: 'Any incident counts against the budget for its full duration.',
        correction:
          'For a request-based SLO only the failed requests count. A partial outage consumes budget in proportion to the share of requests that failed.',
      },
      {
        claim: 'Going from 99.9% to 99.95% is a small tightening.',
        correction:
          'It halves the error budget, from 43.2 to 21.6 minutes of full outage per 30 days. Each additional nine or half-nine divides the room for failure, not the target.',
      },
    ],
    modelAnswer:
      'The budget is five hundredths of a percent of the requests. With steady traffic I can do it in minutes: thirty days is 43,200 minutes, so the budget is equivalent to 21.6 minutes of full outage. Twenty percent failing for forty-five minutes is equivalent to nine minutes of full outage. Nine over 21.6 is a bit under 42 percent of the monthly budget. So the SLO is not breached, but one more incident like it would nearly exhaust the budget, and I would bring that to the conversation about what we ship for the rest of the window.',
    followUps: [
      {
        prompt:
          'Traffic is not steady: the incident happened in the busiest period, at three times the average request rate. How does the answer change?',
        difficulty: 'intermediate',
        keyPoints: [
          'Failed requests: 20% × 1,200 × 2,700 s = 648,000',
          '648,000 / 518,400 = 125% of the budget, so the SLO is breached',
          'A request-based SLI weights an outage by the traffic it hit; a time-based SLI would still say 41.7%',
          'Which definition is right depends on what users experience; request-based usually matches it better',
        ],
      },
      {
        prompt:
          'After the incident 58% of the budget is left. How should that change what the team does for the rest of the window?',
        difficulty: 'advanced',
        keyPoints: [
          'An error budget policy agreed in advance says what happens at given budget levels',
          'Remaining budget is there to be spent on change: releases, migrations, experiments',
          'With little budget left, slow down risky changes and prioritise the fixes from the postmortem',
          'A budget that is never spent suggests the SLO is looser than needed or the team is too cautious',
        ],
      },
    ],
    prerequisites: ['SLI and SLO', 'Percentages and unit conversion'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 3: Embracing Risk',
        url: 'https://sre.google/sre-book/embracing-risk/',
        kind: 'book',
      },
      {
        title: 'The Site Reliability Workbook, chapter 2: Implementing SLOs',
        url: 'https://sre.google/workbook/implementing-slos/',
        kind: 'book',
      },
    ],
    hints: [
      'How many minutes of complete outage does a 99.95% target allow in 30 days?',
      'Convert "20% failing for 45 minutes" into the equivalent number of minutes of complete outage.',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sre-targets-002',
    tags: ['availability', 'redundancy', 'serial-dependencies', 'estimation'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Expected downtime of a chain with one redundant tier',
    prompt:
      'A request to `ledger-api` succeeds only if all three tiers work:\n\n- a managed load balancer with **99.99%** availability,\n- an application tier of **two** instances, each **99%** available, where either instance alone can carry the full load,\n- a single database primary with **99.95%** availability.\n\nAssume failures are independent. Estimate the expected downtime of the whole request path, in **minutes per 30 days**.',
    unit: 'minutes per 30 days',
    expected: 30.2,
    fullWithinPct: 3,
    partialWithinFactor: 1.25,
    explanation:
      'Two rules cover every such diagram.\n\n**Redundant components** (any one is enough): the tier is down only when all are down, so multiply the *unavailabilities*.\n\n- Application tier: 0.01 × 0.01 = 0.0001 unavailable, so 99.99% available.\n\n**Serial components** (all are needed): multiply the *availabilities*.\n\n- Path: 0.9999 × 0.9999 × 0.9995 = 0.99930011.\n- Unavailability: 1 − 0.99930011 = 0.00069989.\n- Thirty days are 43,200 minutes: 0.00069989 × 43,200 = **30.2 minutes**.\n\nA mental shortcut: when unavailabilities are small, those of serial tiers simply add. Load balancer 4.32 minutes + application tier 4.32 minutes + database 21.6 minutes = 30.24 minutes.\n\nThe breakdown is the real lesson. Two mediocre 99% instances form a 99.99% tier, while the single database contributes 21.6 of the 30.2 minutes, more than 70%. A chain is never better than its weakest serial link, and adding a third application instance would buy almost nothing.',
    productionImplications:
      'This arithmetic tells you where reliability money should go: to the largest serial term, here the database, and not to the tier that is easiest to replicate. It also sets an upper bound for promises: a service cannot offer 99.99% while it depends serially on something that offers 99.95%. The independence assumption is the weak point in practice. Two instances fail together when they share a zone, a deployment, a configuration push or a dependency, so measured availability of a redundant tier is usually worse than the product suggests. Spread replicas over failure domains and stagger changes to make the assumption closer to true.',
    misconceptions: [
      {
        claim: 'Adding more components in a redundant tier keeps raising the availability of the system.',
        correction:
          'Only until that tier stops being the dominant term. After that the serial dependencies and correlated failures set the limit.',
      },
      {
        claim: 'The availability of a path is the lowest availability on it.',
        correction:
          'Serial availabilities multiply, so the path is worse than its weakest component. Ten serial dependencies at 99.9% each give about 99.0%.',
      },
      {
        claim: 'Two instances at 99% give 99.99% in practice.',
        correction:
          'Only if they fail independently. Shared zones, deploys and configuration make failures correlated, and switching over between instances also takes time.',
      },
    ],
    modelAnswer:
      'Redundant parts multiply their unavailabilities, serial parts multiply their availabilities. Two instances at ninety-nine percent are both down one hundredth of one hundredth of the time, so that tier is four nines. Then the chain is four nines times four nines times 99.95, which is about 99.93 percent. Over 43,200 minutes that is roughly thirty minutes of downtime a month. What I would point out is where it comes from: about four minutes each from the load balancer and the app tier, and almost twenty-two from the single database. So the next investment is a standby for the database, not more app instances. And I would say aloud that independence is optimistic, because instances that share a zone or a deploy fail together.',
    followUps: [
      {
        prompt: 'Which single change improves the path most, and what availability would the path then reach?',
        difficulty: 'advanced',
        keyPoints: [
          'The database contributes 21.6 of 30.2 minutes, so it is the tier to make redundant',
          'An ideal second database instance would give 1 − 0.0005² ≈ 99.999975% for that tier',
          'The path would then be about 0.9999 × 0.9999 ≈ 99.98%, roughly 8.6 minutes per 30 days',
          'The load balancer and application tier become the dominant terms',
        ],
      },
      {
        prompt:
          'The database gets a synchronous standby with automatic failover that takes about 60 seconds. Why is the simple redundancy formula too optimistic for it?',
        difficulty: 'expert',
        keyPoints: [
          'The formula assumes instant, perfect switch-over; every failover adds its detection and promotion time as downtime',
          'Availability is better modelled as MTBF / (MTBF + MTTR), with failover time as the MTTR of the tier',
          'The failover mechanism can itself fail or trigger falsely, and split-brain protection can block writes',
          'Failures are correlated: same zone, same software version, same bad migration or configuration',
          'With synchronous replication, losing the standby can also block or degrade writes on the primary',
        ],
      },
    ],
    prerequisites: ['Probability of independent events', 'Availability as a percentage of time'],
    versions: [],
    references: [
      {
        title: 'AWS Well-Architected Framework, Reliability Pillar: Availability',
        url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/availability.html',
        kind: 'official',
      },
      {
        title: 'Site Reliability Engineering, Appendix A: Availability Table',
        url: 'https://sre.google/sre-book/availability-table/',
        kind: 'book',
      },
    ],
    hints: [
      'First reduce the two application instances to one availability figure: when is that tier down?',
      'Then treat the three tiers as a chain in which every link is required.',
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sre-targets-003',
    tags: ['alerting', 'burn-rate', 'alert-fatigue', 'error-budget', 'on-call'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Redesigning alerts for a team that is paged 40 times a week',
    prompt:
      '`ledger-api` has an SLO of **99.9%** successful requests over 30 days. Its on-call engineers receive about 40 pages a week from these rules:\n\n- CPU above 80% on any pod for 2 minutes\n- error rate above 1% for 1 minute\n- p99 latency above 500 ms for 1 minute\n- disk usage above 85%\n\nMost pages resolve before anyone acts. Yet last month an error rate of 0.4% persisted for three days and was noticed only when customers complained.\n\nHow would you redesign the alerting? Explain your reasoning, including the numbers.',
    rubric: [
      {
        id: 'symptoms',
        text: 'Pages on user-facing symptoms tied to the SLO (error ratio, a latency SLI) and moves cause metrics such as CPU to dashboards, autoscaling or tickets',
        weight: 3,
        level: 'must',
      },
      {
        id: 'actionable',
        text: 'States that a page must be urgent and actionable by a human; everything else becomes a ticket, a dashboard or is deleted',
        weight: 2,
        level: 'must',
      },
      {
        id: 'burn-rate',
        text: 'Defines error budget and burn rate correctly: the budget is 0.1% of requests, burn rate is the observed error rate divided by that, and burn rate 1 spends the budget in exactly 30 days',
        weight: 3,
        level: 'must',
      },
      {
        id: 'quantify',
        text: 'Quantifies both failures of the current rules: 1% for one minute consumes about 0.02% of the budget, while 0.4% for three days consumes 40% and never crosses the threshold',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'multi-window',
        text: 'Proposes multi-window, multi-burn-rate alerts (for example 14.4 over 1 hour and 6 over 6 hours as pages, 1 over 3 days as a ticket) and explains what each one catches',
        weight: 3,
        level: 'senior',
      },
      {
        id: 'short-window',
        text: 'Adds a short confirmation window so an alert stops firing soon after the problem stops',
        weight: 1,
        level: 'senior',
      },
      {
        id: 'low-traffic',
        text: 'Mentions the low-traffic problem: with few requests one failure is a large ratio, so a minimum request count or synthetic traffic is needed',
        weight: 1,
        level: 'senior',
      },
      {
        id: 'predictive-disk',
        text: 'Handles resource exhaustion by predicted time to full, as a ticket in most cases, instead of a static percentage page',
        weight: 1,
        level: 'senior',
      },
      {
        id: 'review-process',
        text: 'Treats alert quality as a continuing process: reviews pages, tracks pages per shift and the share that needed action, and gives each alert an owner and a runbook',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'budget-policy',
        text: 'Connects alerting to an error budget policy agreed with product: what happens to releases when the budget is burning fast or is spent',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Only raises thresholds or lengthens the "for" duration, which makes the slow burn even less visible',
      'Keeps or adds cause-based pages "to be safe"',
      'Cannot say how much budget a given error rate consumes',
      'Proposes silencing pages at night without changing what is alerted on',
      'Treats the pager load purely as a staffing problem',
    ],
    explanation:
      'The current rules fail in both directions: low precision (pages that need no action) and low recall (a budget-relevant problem that paged nobody).\n\n**Why the threshold rules fail.** With a 99.9% SLO the error budget is 0.1% of requests. *Burn rate* is the observed error rate divided by that budget rate; a burn rate of 1 spends exactly the budget over the 30 days.\n\n- "Error rate above 1% for 1 minute" is burn rate 10 for one minute. Thirty days have 43,200 minutes, so that consumes 10 / 43,200 of the budget, about 0.02%. It is a blip, and it pages.\n- The incident at 0.4% errors is burn rate 4. Over three days it consumed 4 × 3 / 30 = 40% of the budget and never crossed the 1% threshold.\n- The CPU and disk rules alert on causes. High CPU with healthy latency hurts no user, and a pod at 80% CPU for two minutes rarely needs a human.\n\n**Redesign.**\n\n1. Page only on **symptoms that threaten the SLO**, expressed as budget burn, with several windows so that fast and slow burns are both caught. The SRE Workbook values for a 30-day SLO are a sound starting point: page at burn rate 14.4 over 1 hour (2% of the budget gone in that hour), page at burn rate 6 over 6 hours (5%), and open a ticket at burn rate 1 over 3 days (10%).\n2. Pair each long window with a **short window** (5 minutes for the 1-hour rule) and require both to exceed the threshold. The long window provides significance; the short one makes the alert reset soon after the problem stops.\n3. Treat latency the same way: define an SLI such as "share of requests faster than 500 ms" and alert on its burn rate, not on a raw p99 for one minute.\n4. Take cause-based signals off the pager. CPU belongs on dashboards and in autoscaling. Disk becomes a ticket driven by predicted time to full, with a page only when it will fill within hours.\n5. Every remaining page gets an owner, a runbook link and an action a human must take now.\n\nWith these rules the 0.4% incident would have opened a ticket after 18 hours, the moment a burn rate of 4 has consumed 10% of the budget (0.10 × 30 days / 4 = 0.75 days). Whether 18 hours is fast enough is a tuning decision: a burn rate of 4 exhausts the budget in 7.5 days, so some teams add a rule between the 6-hour page and the 3-day ticket.',
    productionImplications:
      'Alert fatigue is a reliability risk in its own right: engineers who are paged for noise acknowledge slower, and the one page that matters is treated like the others. Burn-rate alerting needs prerequisites that are worth stating: an SLI computed as a ratio of good to total events, recording rules for each window, and an SLO that product owners have agreed to, because the alert thresholds inherit its meaning. Expect to tune: low-traffic services need a minimum event count, and dependencies outside your control may need their own handling. Measure the result by pages per shift and by the share of pages that led to action, and review both regularly.',
    misconceptions: [
      {
        claim: 'A noisy alert is fixed by raising its threshold or making it wait longer.',
        correction:
          'That trades noise for blindness and leaves the alert disconnected from user impact. The fix is to alert on budget burn, where the threshold has a meaning.',
      },
      {
        claim: 'Alerting on causes such as CPU gives early warning before users are affected.',
        correction:
          'Most cause signals fire without user impact, and many real incidents have no such precursor. Causes are for diagnosis; symptoms decide whether to wake someone.',
      },
      {
        claim: 'A small error rate is harmless as long as it stays under the alert threshold.',
        correction:
          'A low but persistent error rate can consume most of a monthly budget. 0.4% against a 0.1% budget is four times too fast.',
      },
    ],
    modelAnswer:
      'The rules are noisy and blind at the same time, and both have the same cause: they are not tied to the SLO. The budget is a tenth of a percent, so I think in burn rate, the error rate divided by the budget rate. One percent for one minute is burn rate ten for a minute, about two hundredths of a percent of the monthly budget. That should never page. The 0.4 percent incident was burn rate four, forty percent of the budget in three days, and nothing fired.\n\nSo I would replace the error and latency thresholds with multi-window burn-rate alerts on the SLIs. As a start, the workbook values: page at 14.4 over one hour, which is two percent of the budget in an hour, page at six over six hours, and a ticket at burn rate one over three days. Each one is paired with a short window so it clears quickly. The slow incident would have produced a ticket after about eighteen hours.\n\nCPU comes off the pager and goes to dashboards and autoscaling. Disk becomes a predictive ticket on time to full. Every page that remains has an owner and a runbook. Then I keep it healthy: review the pages after each rotation, track how many needed action, and agree with product what we do when the budget burns, because that is what gives the alerts their authority.',
    followUps: [
      {
        prompt:
          'For the 99.9% SLO over 30 days: which error rate is a burn rate of 14.4, and how much of the budget does one hour at that rate consume?',
        difficulty: 'advanced',
        keyPoints: [
          '14.4 × 0.1% = 1.44% of requests failing',
          'One hour is 1/720 of the window, so 14.4 / 720 = 2% of the budget',
          'At that rate the whole budget is gone in 30 days / 14.4, about 50 hours',
          'That is far too fast to wait for working hours, which is why it pages',
        ],
        modelAnswer:
          'Burn rate times the budget rate gives the error rate, so 14.4 times a tenth of a percent is 1.44 percent of requests failing. The window is thirty days, which is 720 hours, so one hour at 14.4 uses 14.4 over 720, exactly two percent of the budget. Left alone it would spend the entire budget in thirty days divided by 14.4, a little over two days. That is the reason for the number: it marks a burn that cannot wait until morning.',
      },
      {
        prompt: 'At night the service receives about 50 requests an hour. What happens to these alerts, and what do you do?',
        difficulty: 'expert',
        keyPoints: [
          'One failed request in an hour is 2%, a burn rate of 20, which trips the fast-burn page',
          'Add a minimum event count or an absolute number of failures to the alert condition',
          'Generate synthetic traffic so the ratio has a meaningful denominator',
          'Use longer windows for low-traffic periods, or aggregate several small services into one SLO',
          'Decide explicitly whether a single failure at night justifies waking someone',
        ],
        modelAnswer:
          'With fifty requests an hour a single failure is two percent, which is burn rate twenty, so the fast-burn rule pages for one unlucky request. The ratio is statistically meaningless at that volume. I would add a floor to the condition, for example at least some number of failed requests in the window, and consider synthetic probes that exercise the main paths so there is a steady denominator. Longer windows at night are another option. If the service is small all day, I would fold it into an SLO for the user journey it belongs to. And I would ask the product question directly: does one failed request at three in the morning justify waking a person? Usually it does not.',
      },
      {
        prompt: 'A director asks you to raise the SLO to 99.99% "to be more reliable". What changes, and how do you respond?',
        difficulty: 'expert',
        keyPoints: [
          'The budget shrinks tenfold: 4.32 minutes of full outage per 30 days instead of 43.2',
          'A full outage spends the whole budget before a human can acknowledge and act, so mitigation must be automatic',
          'Serial dependencies must each be better than 99.99% or be made redundant',
          'Release speed and cost are traded for it; ask which users would notice the difference',
          'Propose measuring the current level first and raising the target only where user need justifies it',
        ],
        modelAnswer:
          'I would first make the cost concrete. Four nines over thirty days is 4.32 minutes of full outage, a tenth of what we have now. No human response fits into that: by the time someone has acknowledged a page and opened a laptop the budget is gone. So this is not an alerting change. It requires automatic rollback and failover, redundancy for every serial dependency, since we cannot be more available than what we depend on, and slower, more careful releases. Then I would ask what the users need. Their own networks and devices are usually less reliable than three nines, so many would not notice. My proposal would be to look at what we achieve today, find the journeys where an extra nine has real value, and raise the target there with the investment it needs, instead of declaring a number.',
      },
    ],
    prerequisites: ['SLI, SLO and error budget', 'Prometheus-style alert rules', 'Symptom versus cause alerting'],
    versions: [],
    references: [
      {
        title: 'The Site Reliability Workbook, chapter 5: Alerting on SLOs',
        url: 'https://sre.google/workbook/alerting-on-slos/',
        kind: 'book',
      },
      {
        title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems',
        url: 'https://sre.google/sre-book/monitoring-distributed-systems/',
        kind: 'book',
      },
      {
        title: 'Site Reliability Engineering, chapter 11: Being On-Call',
        url: 'https://sre.google/sre-book/being-on-call/',
        kind: 'book',
      },
      {
        title: 'Prometheus documentation: Alerting practices',
        url: 'https://prometheus.io/docs/practices/alerting/',
        kind: 'official',
      },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
