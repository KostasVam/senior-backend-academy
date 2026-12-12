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
  {
    id: 'sre-targets-004',
    tags: ['slo', 'sla', 'sli', 'error-budget'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Why the internal objective differs from the contract',
    prompt:
      'An API platform signs contracts that promise **99.9%** monthly availability, with service credits when it falls below. Its SRE team sets the internal SLO at **99.95%**, measured with the same SLI over the same calendar month.\n\nWhat is the main reason for setting the SLO tighter than the SLA?',
    options: [
      {
        id: 'buffer',
        text: 'The team acts on the SLO, so a tighter target starts budget-driven measures, such as slowing releases, before customers are owed credits.',
        rationale:
          'Correct. The SLO is the internal trigger for decisions. Placing it inside the SLA leaves a margin in which the team notices and reacts to lost reliability while the contract is still met.',
      },
      {
        id: 'measured',
        text: 'The SLO records the availability the service actually achieves, while the SLA is a lower figure chosen for legal safety.',
        rationale:
          'That confuses the objective with the measurement. The achieved value is the SLI; the SLO is a target the SLI is compared against, and the service can fall short of it.',
      },
      {
        id: 'windows',
        text: 'Internal SLOs use shorter windows than contracts, and a shorter window needs a higher percentage to express the same reliability.',
        rationale:
          'The prompt states the same window. And shorter windows do not need higher percentages to be equivalent; they make the measured value more volatile, which is a different issue.',
      },
      {
        id: 'hundred',
        text: 'SLOs should be as close to 100% as possible to drive quality, and the SLA is derived by subtracting a fixed commercial margin.',
        rationale:
          'An SLO near 100% leaves no error budget for change and is usually above what users can perceive. Targets are chosen from user needs and achievable performance, not maximised.',
      },
    ],
    answer: 'buffer',
    explanation:
      'The three terms are layered:\n\n- **SLI**: the measurement, for example the share of valid requests that succeeded.\n- **SLO**: the target for that measurement over a window, here 99.95% per month. It drives internal decisions through the error budget.\n- **SLA**: a contract that attaches consequences, such as credits, to a threshold, here 99.9%.\n\nIf the SLO equalled the SLA, the team would learn that reliability needs attention at the same moment the company starts paying for it. With the SLO at 99.95% the error budget is 21.6 minutes of full outage per 30 days, against 43.2 minutes for the SLA. When the budget is spent, the error budget policy (for example freezing risky releases and prioritising reliability work) kicks in while another 21.6 minutes of margin remain before the contract is breached.\n\nThe margin also absorbs measurement differences: customers may measure from their side and see failures the provider\'s SLI does not capture.',
    productionImplications:
      'Keep the SLA, the SLO and the alerting thresholds visibly linked: alerts fire on SLO burn, the SLO sits inside the SLA, and the SLA is negotiated with knowledge of what the service has actually achieved. Publishing an SLA at the level of the internal SLO removes the margin and turns every budget overrun into a commercial event. Also make sure the SLA\'s measurement definition (what counts as a failed request, exclusions, measurement point) matches an SLI you can compute, or the two numbers cannot be compared at all.',
    misconceptions: [
      {
        claim: 'SLO and SLA are the same number under two names, one for engineers and one for customers.',
        correction:
          'The SLA is a contract with consequences; the SLO is an internal target that is normally stricter, so that the team reacts before the contract is at risk.',
      },
      {
        claim: 'A higher SLO is always better.',
        correction:
          'Each extra nine shrinks the error budget and raises the cost of every change. The right SLO is the lowest level at which users remain satisfied.',
      },
    ],
    modelAnswer:
      'The SLI is what we measure, the SLO is the target we manage the service by, and the SLA is the contract with penalties. I set the SLO inside the SLA so that our own trigger fires first: when we burn through the 99.95 budget we slow releases and fix reliability, and we still have about twenty minutes a month of margin before customers are owed credits. If the two were equal, we would find out that we need to act at the moment we start paying.',
    followUps: [
      {
        prompt: 'A customer measures availability from their own client and reports 99.8% for a month in which your SLI showed 99.96%. How can both be true, and what do you do?',
        difficulty: 'intermediate',
        keyPoints: [
          'The measurement points differ: the client sees DNS, network, TLS and load-balancer failures the server never logs',
          'Requests that never reach the service are invisible to a server-side SLI',
          'Compare definitions: what counts as failure, timeouts, retries, exclusions in the SLA',
          'Consider measuring closer to the user, at the load balancer or with synthetic clients, and align the SLA definition',
        ],
      },
      {
        prompt: 'Product wants to raise the SLA to 99.95% to win a large deal. What do you need to know before agreeing?',
        difficulty: 'advanced',
        keyPoints: [
          'What the service has actually achieved over the last months, per SLI',
          'Whether the SLO can move inside a new SLA, for example to 99.98%, and what that costs in engineering and release speed',
          'Serial dependencies that cap achievable availability',
          'Exposure: credits per breach compared with the value of the deal',
        ],
      },
    ],
    prerequisites: ['SLI, SLO and SLA vocabulary'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 4: Service Level Objectives',
        url: 'https://sre.google/sre-book/service-level-objectives/',
        kind: 'book',
      },
      {
        title: 'The Site Reliability Workbook, chapter 2: Implementing SLOs',
        url: 'https://sre.google/workbook/implementing-slos/',
        kind: 'book',
      },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sre-targets-005',
    tags: ['capacity-planning', 'zone-failure', 'headroom', 'estimation'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Pod count for next year\'s peak with a zone held in reserve',
    prompt:
      '`search-api` is forecast to reach a peak of **6,000 requests per second** next year. A load test shows that one pod sustains **250 requests per second** while still meeting the latency SLO.\n\nPods are spread across **three zones** with the same number in each. The service must carry the full peak **with one zone lost**, and no surviving pod may run above **80%** of its tested throughput.\n\nWhat is the minimum total number of pods?',
    unit: 'pods',
    expected: 45,
    fullWithinPct: 2,
    partialWithinFactor: 1.5,
    explanation:
      'Work from the failure case, because that is when capacity matters.\n\n1. **Usable throughput per pod:** 80% of 250 = 200 requests per second. The 20% headroom absorbs short bursts, uneven balancing and garbage-collection pauses without breaking the latency SLO.\n2. **Pods needed after losing a zone:** 6,000 / 200 = 30 pods must survive.\n3. **Those 30 pods live in the two remaining zones:** 15 per zone.\n4. **All three zones are provisioned alike:** 3 × 15 = **45 pods**.\n\nEquivalently, with N zones and one in reserve, provision N / (N − 1) times the surviving requirement: 30 × 3/2 = 45.\n\nCommon wrong answers show which step was skipped: 24 (no headroom and no zone loss), 30 (headroom but no zone loss), 36 (zone loss but no headroom). Note how much the zone reserve costs with three zones: half again as much capacity as the steady state needs. With four zones it would be a third more, which is one reason large services spread over more zones.',
    productionImplications:
      'Capacity plans should be stated as "survives the loss of X at peak while staying within the SLO", not as a utilisation target in normal operation. Two things make the arithmetic optimistic. First, the load-test number per pod is only valid for the request mix that was tested; a change in mix or a slower dependency lowers it. Second, the other tiers (database, caches, connection limits, quotas) must also carry the failover load. Autoscaling does not remove the need for a reserve: after a zone loss the scaler needs minutes to add pods, image pulls and warm-up take time, and the surviving zones may be short of nodes exactly when every service scales at once.',
    misconceptions: [
      {
        claim: 'If the fleet runs at 66% utilisation across three zones, it can survive losing a zone.',
        correction:
          'It survives only at 100% utilisation of the remaining pods, which usually breaks the latency SLO. The headroom target has to hold after the failure.',
      },
      {
        claim: 'Autoscaling makes zone reserve capacity unnecessary.',
        correction:
          'Scaling takes minutes and depends on spare node capacity in the surviving zones, which every other service also wants at that moment.',
      },
    ],
    modelAnswer:
      'I size for the failure case. A pod is good for 250 requests per second, and I only want to use eighty percent of that, so 200. To carry 6,000 after losing a zone I need 30 surviving pods, which sit in the two remaining zones, 15 each. Every zone gets the same, so 45 in total. That is fifty percent more than the steady state needs, which is the price of zone reserve with three zones. I would also check that the database and other dependencies can take the same failover load, and repeat the load test when the request mix changes.',
    followUps: [
      {
        prompt: 'The pricing dependency slows down and mean request latency rises from 120 ms to 900 ms at the same arrival rate. Each pod has 200 request threads. Using Little\'s law, what happens to the 45 pods?',
        difficulty: 'advanced',
        keyPoints: [
          'Little\'s law: requests in flight = arrival rate × latency',
          'Before: 6,000 × 0.12 = 720 in flight, 16 per pod; after: 6,000 × 0.9 = 5,400, 120 per pod',
          '120 of 200 threads per pod still fits with all zones up; after a zone loss 5,400 / 30 = 180 per pod is close to exhaustion',
          'Once threads run out, requests queue, latency grows further and the dependency slowdown becomes an outage; timeouts and bulkheads cap the damage',
        ],
      },
      {
        prompt: 'How would you check that the load-test figure of 250 requests per second per pod is still valid six months later?',
        difficulty: 'advanced',
        keyPoints: [
          'Rerun the load test regularly with a production-like request mix and data volume',
          'Track observed throughput per pod against latency in production to see where the curve bends',
          'Watch for changes that shift cost per request: new features, payload sizes, dependency latency',
          'Controlled experiments such as shifting traffic to fewer pods during a quiet period confirm the limit safely',
        ],
      },
    ],
    prerequisites: ['Availability zones', 'Load testing basics'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
      {
        title: 'AWS Well-Architected Framework, Reliability Pillar: Availability',
        url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/availability.html',
        kind: 'official',
      },
    ],
    hints: [
      'Start with how many pods must still be running after one zone is gone.',
      'Those pods are spread over two zones, and the third zone has the same size.',
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sre-targets-006',
    tags: ['slo', 'sli', 'error-budget-policy', 'alerting'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Introducing an SLO for a service that has none',
    prompt:
      '`booking-api` has dashboards and a few threshold alerts but no SLO. You are asked to introduce one. Put the steps in the order in which each one has what it needs from the previous ones.',
    items: [
      {
        id: 'journeys',
        text: 'Identify the users and the journeys that matter to them, such as "a customer completes a booking".',
      },
      {
        id: 'sli',
        text: 'Specify the SLI as a ratio of good events to valid events, and decide where it is measured: load balancer, server or client.',
      },
      {
        id: 'baseline',
        text: 'Collect the SLI for several weeks to learn what the service actually achieves today.',
      },
      {
        id: 'agree',
        text: 'Agree the target, the window and an error budget policy with the product owners.',
      },
      {
        id: 'alerts',
        text: 'Implement burn-rate alerts and a budget dashboard based on the agreed target.',
      },
      {
        id: 'review',
        text: 'After the first windows, compare the SLO with user complaints and business needs, and adjust the target or the SLI.',
      },
    ],
    order: ['journeys', 'sli', 'baseline', 'agree', 'alerts', 'review'],
    explanation:
      'Each step consumes the output of the previous one.\n\n1. **Journeys.** An SLO is a statement about user happiness, so it starts with which users and which interactions. Without this, teams measure what is easy (CPU, pod health) instead of what matters.\n2. **SLI specification.** "Booking succeeds" has to become a computable ratio: which requests are valid, what counts as good (status, latency threshold, correct result) and where it is measured. The measurement point decides what failures are visible.\n3. **Baseline.** You cannot pick a sensible target without knowing the current level. A target far above it is breached on day one; one far below it is meaningless.\n4. **Agreement.** The target and window are a product decision informed by the baseline, and the error budget policy (what happens when the budget is spent) is what gives the SLO consequences. It must be agreed before it is needed.\n5. **Alerts and dashboards.** Burn-rate thresholds are derived from the target and window, so they cannot be built before the agreement.\n6. **Review.** The first version is a hypothesis. If users complain while the SLO is green, the SLI misses something; if the budget is never touched, the target may be too loose.',
    productionImplications:
      'Skipping the baseline is the most common way SLO programmes fail: a target chosen in a meeting is breached immediately, the error budget policy is suspended "just this once" and the SLO loses its authority. The other common failure is an SLO without a policy, which produces a dashboard nobody acts on. Treat the first quarter as calibration, document the SLI precisely enough that two engineers would compute the same number, and schedule the review instead of waiting for a dispute.',
    misconceptions: [
      {
        claim: 'The SLO target should be set to the reliability the business would like, then engineering works towards it.',
        correction:
          'Targets are set from user needs informed by measured performance. An aspirational target that the service does not meet consumes the whole budget and makes the policy unenforceable.',
      },
      {
        claim: 'Once the SLO alerts are in place, the SLO work is done.',
        correction:
          'The SLI and target need review against real user experience, and the error budget policy has to be exercised for the SLO to change decisions.',
      },
    ],
    modelAnswer:
      'I start from the users and the journeys that matter, because an SLO is a statement about them. Then I turn a journey into an SLI, good events over valid events, and decide where to measure it. I collect that for a few weeks so I know where we really are. With that baseline I agree the target, the window and the error budget policy with product. Only then do I build burn-rate alerts and the budget dashboard, since their thresholds come from the target. And after the first windows I review it against complaints and business needs and adjust.',
    followUps: [
      {
        prompt: 'The baseline shows 99.7% over the last month, and product asks for 99.9%. What do you propose?',
        difficulty: 'intermediate',
        keyPoints: [
          'A 99.9% SLO today would be breached immediately and the policy would freeze releases indefinitely',
          'Start near the achieved level, for example 99.7% or 99.75%, with a plan and dates to raise it',
          'Analyse the failures behind the gap: one dependency or one endpoint often accounts for most of it',
          'Make the reliability work to close the gap an explicit, funded part of the roadmap',
        ],
      },
      {
        prompt: 'What belongs in an error budget policy, and who must sign it?',
        difficulty: 'advanced',
        keyPoints: [
          'What happens at budget levels: for example release freeze except fixes when exhausted, postmortem for any incident above a share of the budget',
          'Exceptions and escalation path when the team disagrees',
          'Signed by the product owner and the engineering lead, so it holds when deadlines press',
          'How dependencies outside the team\'s control are treated',
        ],
      },
    ],
    prerequisites: ['SLI, SLO and error budget'],
    versions: [],
    references: [
      {
        title: 'The Site Reliability Workbook, chapter 2: Implementing SLOs',
        url: 'https://sre.google/workbook/implementing-slos/',
        kind: 'book',
      },
      {
        title: 'The Site Reliability Workbook, Appendix B: Example Error Budget Policy',
        url: 'https://sre.google/workbook/error-budget-policy/',
        kind: 'book',
      },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sre-targets-007',
    tags: ['chaos-engineering', 'blast-radius', 'steady-state', 'experiments'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Designing a first chaos experiment in production',
    prompt:
      'A team plans its first chaos experiment in production: inject 300 ms of extra latency into calls from `order-service` to `inventory-service`, to verify that the timeouts and the fallback work. The service is within its SLO and has most of its error budget left.\n\nWhich elements belong in a sound design? Select all that apply.',
    options: [
      {
        id: 'hypothesis',
        text: 'A steady-state hypothesis in user-facing SLIs, for example that order success ratio and p99 latency stay within the SLO.',
        rationale:
          'Correct. The experiment tests whether the system\'s observable behaviour stays normal under the fault. Stating it in SLIs makes the outcome measurable and ties it to what users experience.',
      },
      {
        id: 'blast-radius',
        text: 'A small initial blast radius, such as 1% of requests or a single instance, widened only after a clean run.',
        rationale:
          'Correct. Limiting the affected share keeps the cost of a wrong assumption small, and widening in steps turns one risky test into a series of cheap ones.',
      },
      {
        id: 'abort',
        text: 'Automatic abort conditions on SLI thresholds, plus a manual stop that works instantly.',
        rationale:
          'Correct. The purpose is to learn, not to cause an incident. An automatic and a manual stop bound the impact if the hypothesis is wrong.',
      },
      {
        id: 'exhausted-budget',
        text: 'Scheduling it for a period when the error budget is already exhausted, so that any further failure costs nothing extra.',
        rationale:
          'An exhausted budget means users have already had more failure than agreed. Experiments spend budget deliberately and belong in periods when there is budget to spend.',
      },
      {
        id: 'success-no-findings',
        text: 'Counting the experiment as successful only if no weakness is found, and as failed otherwise, because the aim is to demonstrate resilience.',
        rationale:
          'Finding a weakness under controlled conditions is the most valuable outcome. An experiment fails when it produces no reliable conclusion or harms users beyond its bounds.',
      },
      {
        id: 'infra-metrics',
        text: 'Measuring the hypothesis with CPU and memory of the two services, because user-facing SLIs are too noisy for experiments.',
        rationale:
          'Resource metrics can stay flat while users fail, or move while users are fine. The hypothesis must be about behaviour users see; small blast radii are compared against a control group to deal with noise.',
      },
      {
        id: 'staging-enough',
        text: 'Skipping the production run if the same experiment passed in staging, since identical code behaves identically under the same injected fault.',
        rationale:
          'The Principles of Chaos Engineering say that system behaviour depends on environment and traffic patterns, and that sampling real traffic is the reliable way to capture the request path. Staging differs in traffic shape, data, configuration and dependencies. Rehearsing there first is sensible, but it does not show how production behaves, which is why the experiment targets production with a small blast radius.',
      },
    ],
    answer: ['hypothesis', 'blast-radius', 'abort'],
    explanation:
      'Chaos engineering is an experiment, not a stunt. The Principles of Chaos Engineering describe its structure:\n\n1. **Define steady state** as measurable output that indicates normal behaviour, such as throughput, error ratio and latency percentiles. Use what users experience, not internal resource metrics.\n2. **Hypothesise** that steady state continues in both a control group and an experimental group.\n3. **Introduce real-world events**: latency, failed instances, lost dependencies.\n4. **Try to disprove the hypothesis** by comparing the groups.\n\nAround that sit the safety practices: **minimise the blast radius** and widen gradually, and **automate the stop** when steady state is violated. Running in production matters because only production has the real traffic, data and configuration, but it is acceptable only with those bounds.\n\nTwo framing errors are common. A weakness found in a bounded experiment is a success, because it was found cheaply. And the error budget is what pays for experiments: with no budget left, the right action is to stop adding risk, not to add more.',
    productionImplications:
      'Before the first experiment, the prerequisites must exist: SLIs that can be read per experiment group, a way to inject faults for a selected share of traffic (service mesh fault injection, a library, or a managed fault-injection service), and an on-call team that knows the experiment is running. Write the expected result down in advance, including which alerts should and should not fire. Findings become backlog items like postmortem actions. Over time, recurring experiments act as regression tests for resilience features such as timeouts, retries with backoff, fallbacks and circuit breakers.',
    misconceptions: [
      {
        claim: 'Chaos engineering means randomly breaking production to see what happens.',
        correction:
          'It is a controlled experiment with a hypothesis, a bounded blast radius, a control group and abort conditions.',
      },
      {
        claim: 'If staging survives the fault, production will too.',
        correction:
          'Traffic shape, data volume, configuration and dependencies differ. Staging rehearses the experiment; it does not answer the question about production.',
      },
    ],
    modelAnswer:
      'I would write a steady-state hypothesis in user terms: order success ratio and p99 stay within the SLO while latency is injected. I would start at one percent of requests or one instance and widen only after a clean run, with automatic abort conditions on the SLIs and a manual stop that works immediately. The on-call engineers would know it is running. I would only do it while we have error budget, since that is what pays for it. And if it finds that the fallback does not work, the experiment succeeded: we learned that cheaply instead of during an incident.',
    followUps: [
      {
        prompt: 'The experiment shows that `order-service` threads pile up and its p99 doubles at 1% injection. What do you conclude and change?',
        difficulty: 'advanced',
        keyPoints: [
          'The timeout to inventory-service is longer than the added latency or missing, so each slow call holds a thread',
          'Abort and widen nothing; the hypothesis is disproved',
          'Set a timeout derived from the dependency\'s latency SLO, use a bulkhead or separate pool, and test the fallback path',
          'Rerun the same experiment as a regression test after the fix',
        ],
      },
      {
        prompt: 'How do you make chaos experiments a routine part of operations instead of a one-off event?',
        difficulty: 'advanced',
        keyPoints: [
          'Automate recurring experiments in the delivery pipeline or on a schedule, with the same abort conditions',
          'Tie each experiment to a resilience requirement: timeouts, failover, degradation mode',
          'Combine with game days that exercise people and runbooks, not only software',
          'Track findings to closure like postmortem actions and report them',
        ],
      },
    ],
    prerequisites: ['SLIs', 'Timeouts and fallbacks', 'Error budget'],
    versions: [],
    references: [
      {
        title: 'Principles of Chaos Engineering',
        url: 'https://principlesofchaos.org/',
        kind: 'article',
      },
      {
        title: 'AWS Well-Architected Framework, Reliability Pillar: REL12-BP04 Test resiliency using chaos engineering',
        url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '5ff64625f64b313e', limitations: 'Options reworded to remove answer cues on 2026-12-07; new distractors checked against the Principles of Chaos Engineering.' },
  },
  {
    id: 'sre-targets-008',
    tags: ['slo', 'sli', 'data-pipelines', 'kafka', 'freshness', 'completeness'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Service level objectives for an event-driven settlement pipeline',
    prompt:
      'A payments company runs a settlement pipeline. `payment-service` publishes `PaymentCaptured` events to a Kafka topic with 24 partitions. `settlement-consumer` aggregates them into settlement batches in PostgreSQL, and an exporter writes the batches to a bank file at 18:00 every day.\n\nThe only monitoring today is total consumer lag in messages and pod health checks. Last quarter two incidents went unnoticed for hours:\n\n- a deserialization error handler logged and skipped 0.3% of the events for two days;\n- one partition stalled for five hours while the consumer pods stayed healthy and total lag looked small.\n\nDefine SLIs and SLOs for this pipeline. Explain where and how you would measure them and how alerting would work.',
    rubric: [
      {
        id: 'freshness',
        text: 'Defines a freshness SLI in time, not messages: for example the age of the oldest unprocessed event, or the share of events settled within N minutes of capture, evaluated per partition',
        weight: 3,
        level: 'must',
      },
      {
        id: 'completeness',
        text: 'Defines a completeness SLI: the share of captured payments that reach a settlement batch, with skipped or dead-lettered events counted as bad events',
        weight: 3,
        level: 'must',
      },
      {
        id: 'correctness',
        text: 'Adds correctness: amounts and counts in the batches reconcile with an independent source of truth such as the payment database',
        weight: 2,
        level: 'must',
      },
      {
        id: 'explain-incidents',
        text: 'Shows why the current signals missed both incidents: message lag summed over partitions hides one stalled partition, and pod health says nothing about data',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'deadline',
        text: 'Ties an objective to the business deadline, for example that events captured before a cut-off are in that day\'s file, and alerts early enough to recover before 18:00',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'measure-boundaries',
        text: 'Measures at the boundaries of the pipeline: reconciliation between source and output, canary events injected at the start and detected at the end, timestamps carried with events',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'alerting',
        text: 'Designs alerting on these SLIs: burn-rate or threshold on freshness per partition, any skipped payment event as an urgent signal, and absence-of-data alerts when no events arrive during expected hours',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'money-budget',
        text: 'Argues that for money, losing events is not an acceptable error budget: completeness must end at 100% through reconciliation and repair, and the SLO applies to detection and repair time',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'ownership',
        text: 'Covers ownership and process: who is paged, runbooks for replay and repair, a policy against silent skips, and how the SLOs are agreed with finance',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Treats consumer lag in messages as a sufficient freshness signal',
      'Accepts a small share of lost payment events as within an error budget, with no reconciliation',
      'Relies on pod health or CPU as evidence that the pipeline is working',
      'Proposes only more logging, without SLIs that measure the data',
    ],
    explanation:
      'For a request-driven service, an SLI is mostly about each request. For a pipeline, users care about three properties of the **data**: is it recent, is it all there, and is it right.\n\n**Freshness.** Measure in time, from the event\'s capture timestamp to the moment it is part of a settlement batch, or as the age of the oldest unprocessed event. Lag in messages is a poor proxy: its meaning changes with throughput, and summed over 24 partitions a stalled partition with a few thousand messages disappears into the total. Evaluate per partition and take the maximum. An SLO might read: 99% of events are in a batch within 10 minutes of capture, and no event waits longer than 60 minutes.\n\n**Completeness.** The share of captured payments that reach a batch. This needs a comparison against an independent source: count and sum of captured payments per hour in the payment database against what was settled. Skipped and dead-lettered events are bad events by definition; the error handler that logged and skipped is exactly what this SLI exists to catch.\n\n**Correctness.** Totals per merchant and currency reconcile with the source. Some teams fold this into completeness; either way it has to be checked, because a pipeline can be complete and fast and still wrong.\n\n**Deadline.** The bank file at 18:00 gives a natural objective: events captured before a cut-off, say 17:30, are in that day\'s file. Alerting must leave time to repair before the deadline.\n\n**Alerting.** Page on freshness per partition well before the deadline is at risk, on any skipped or dead-lettered payment event, and on absent input when events are expected (a silent producer looks like perfect freshness). Run reconciliation continuously, for example hourly, and page on a mismatch.\n\n**Money is different.** The SRE Workbook accepts correctness targets such as a small share of incorrect invoices per quarter for some pipelines. For settlement this item takes a stricter position, which is a design judgement: "99.9% of events complete" cannot mean that 0.1% may be lost. The end state must be 100% through reconciliation and repair; the SLO then applies to how quickly a gap is detected and repaired, for example within two hours and always before the file is cut.',
    productionImplications:
      'Pipelines fail silently far more often than services, because nothing returns an error to a user. The measurements that would have caught these incidents are cheap: carry the capture timestamp in every event, export per-partition lag in time, count skips and dead letters as a first-class metric, and run a scheduled reconciliation against the source of truth. Canary events injected at the start and detected at the end give an end-to-end freshness signal even when real traffic is quiet. Make "log and skip" a design decision that needs review, with a dead-letter topic, an alert and a replay runbook, never a default.',
    misconceptions: [
      {
        claim: 'Consumer lag in messages measures how far behind a pipeline is.',
        correction:
          'Its meaning depends on throughput, and summed over partitions it hides a single stalled partition. Lag in time per partition, or event age, measures freshness.',
      },
      {
        claim: 'A pipeline whose pods are healthy and whose consumer keeps committing offsets is working.',
        correction:
          'Offsets advance when records are skipped as well. Only completeness and correctness measured against the source show that the data arrived.',
      },
      {
        claim: 'Error budgets apply to financial data the same way they apply to request latency.',
        correction:
          'A failed request can be retried by the user; a lost payment event is lost money or a wrong settlement. Completeness has to end at 100%, and the budget applies to detection and repair time.',
      },
    ],
    modelAnswer:
      'For a pipeline I care about three properties of the data: fresh, complete and correct. Freshness I measure in time, the age of the oldest unsettled event or the share of events settled within, say, ten minutes of capture, per partition and taking the maximum. That would have caught the stalled partition, which disappeared in total message lag. Completeness is the share of captured payments that reach a batch, checked by reconciling counts and sums against the payment database every hour, with skipped and dead-lettered events counted as bad. That catches the silent skip. Correctness is the same reconciliation at the level of amounts per merchant and currency.\n\nThe 18:00 file gives me a deadline objective: everything captured before a cut-off is in that day\'s file, so alerts must fire early enough to repair before then. I would page on freshness per partition, on any skipped payment event, on reconciliation mismatches, and on absent input during business hours, because a silent producer looks perfectly fresh.\n\nThe important nuance is money: I would not accept losing 0.1% of payments as budget. Completeness must end at 100% through repair, and the SLO is about how quickly we detect and fix a gap. Finally I would remove the log-and-skip handler in favour of a dead-letter topic with an alert and a replay runbook, and agree the objectives with finance, who own the consequences.',
    followUps: [
      {
        prompt: 'Between 22:00 and 06:00 almost no payments are captured. How do you keep the freshness signal meaningful?',
        difficulty: 'advanced',
        keyPoints: [
          'Age of the oldest unprocessed event is zero when nothing arrives, so it cannot tell a quiet pipeline from a dead producer',
          'Inject canary events at a fixed rate at the source and measure their end-to-end latency',
          'Alert on absence of input separately, with expectations that depend on time of day',
          'Distinguish no input from stalled processing by comparing the topic end offsets with committed offsets per partition',
        ],
        modelAnswer:
          'At night the oldest-unprocessed-event age is mostly zero, which looks perfect whether the pipeline works or not. I would inject canary events at the source every minute, tagged so they never reach the bank file, and measure how long each takes to appear at the end. That gives a freshness signal independent of real traffic. Separately I alert on absence of real input, with thresholds that depend on the time of day, and I compare end offsets with committed offsets per partition so I can tell "nothing arrived" from "something arrived and is stuck".',
      },
      {
        prompt: 'Finance asks whether the pipeline can promise exactly-once settlement. What do you answer, and what do you build?',
        difficulty: 'expert',
        keyPoints: [
          'Kafka transactions give exactly-once only within Kafka; the write to PostgreSQL is a separate system',
          'Effectively-once comes from idempotent processing: a unique payment id with a unique constraint, or offsets stored in the same database transaction as the batch rows',
          'Reconciliation remains the control that proves it, since bugs and manual replays can still duplicate or drop',
          'State the promise as no payment settled twice and none missing, verified daily, rather than as a delivery guarantee',
        ],
        modelAnswer:
          'I would answer that we can promise each payment is settled exactly once, but not because of a delivery guarantee. Kafka\'s exactly-once covers reads and writes within Kafka; our output is PostgreSQL. So I make processing idempotent: the payment id is unique in the settlement table, or I store the consumer offsets in the same database transaction as the batch rows, so a redelivery cannot create a second entry. Then reconciliation is the control that proves the promise every day, because replays and bugs can still break it. The commitment to finance is "no payment missing, none counted twice, checked before every file", which is what they actually need.',
      },
      {
        prompt: 'The completeness check finds 140 payments missing from yesterday\'s file, which has already gone to the bank. What do you do?',
        difficulty: 'expert',
        keyPoints: [
          'Treat it as an incident with finance involved, not only an engineering fix',
          'Identify the missing payments exactly from the reconciliation and confirm they are not in any batch',
          'Repair through an agreed correction path, such as a supplementary file or inclusion in today\'s batch, without duplicating anything already sent',
          'Find why they were missed, fix the cause, and check whether earlier days were affected',
          'Review why detection came after the cut-off and move the check before the file is produced',
        ],
        modelAnswer:
          'This is an incident with finance in the room, because the file has left. First I get the exact list from the reconciliation and confirm none of the 140 is in any batch, including today\'s, so the repair cannot double-settle. Then finance decides the correction path, usually a supplementary file or inclusion in today\'s batch with a clear reference. In parallel I find the cause, fix it and check earlier days for the same gap. The postmortem question is why we found it after the cut-off: the reconciliation has to run before the file is produced and block or flag it when counts do not match.',
      },
    ],
    prerequisites: ['SLI, SLO and error budget', 'Kafka consumer groups and partitions', 'Reconciliation'],
    versions: [
      {
        tech: 'Apache Kafka',
        range: '4.2 documentation',
        note: 'Delivery semantics as described in the design chapter; transactional exactly-once has existed since 0.11.0.0.',
      },
    ],
    references: [
      {
        title: 'The Site Reliability Workbook, chapter 13: Data Processing Pipelines',
        url: 'https://sre.google/workbook/data-processing/',
        kind: 'book',
        locator: 'Pipeline SLOs: data freshness, data correctness, coverage (completeness); How to measure',
      },
      {
        title: 'The Site Reliability Workbook, chapter 2: Implementing SLOs',
        url: 'https://sre.google/workbook/implementing-slos/',
        kind: 'book',
        locator: 'What to Measure: Using SLIs',
      },
      {
        title: 'Site Reliability Engineering, chapter 26: Data Integrity: What You Read Is What You Wrote',
        url: 'https://sre.google/sre-book/data-integrity/',
        kind: 'book',
        locator: 'Early Detection; Knowing That Data Recovery Will Work',
      },
      {
        title: 'Apache Kafka documentation: Design, Message Delivery Semantics',
        url: 'https://kafka.apache.org/42/design/design/',
        kind: 'official',
        locator: 'Message Delivery Semantics',
      },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation', 'rubric', 'versions'],
      limitations:
        'Documented against the SRE Workbook (pipeline SLOs, implementing SLOs), SRE book ch. 26 and the Kafka 4.2 design chapter. Canary events, the stricter stance for money and the alerting design are judgement; the Workbook does not describe probers. Kafka versions other than 4.2 not read.',
      fingerprint: 'c7b1e402263d9a78',
    },
  },
  {
    id: 'sre-targets-009',
    tags: ['production-readiness', 'launch-review', 'rollback', 'dependencies', 'on-call'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A readiness review for a quoting service before launch',
    prompt:
      'Corvid Freight, a fictional logistics company, plans to send all checkout traffic to a new `rate-quote-service` next Tuesday. Today the checkout calls a legacy pricing endpoint. You chair the production readiness review; the team\'s answers are in the exhibit.\n\nWhich findings block the launch, which risks can be accepted, and on what terms? Say what the rollback trigger is and who may pull it.',
    exhibits: [
      {
        id: 'review-notes',
        kind: 'table',
        title: 'Readiness review notes for rate-quote-service',
        columns: ['Area', 'What the team reports'],
        rows: [
          ['Ownership', 'Owned by the Pricing team. The team has an on-call rotation, but the service is not yet registered in the paging tool, so its alerts page nobody.'],
          ['Objectives and alerts', 'Draft SLO: 99.9% of quote requests succeed within 300 ms over 28 days. Alerts: CPU above 80% and memory above 85%. No runbook yet.'],
          ['Capacity', 'Load test passed at twice the expected peak of 120 quotes per second, in staging, with the carrier API mocked.'],
          ['Dependencies', 'Every quote calls the external carrier API once; there is no cache. The carrier contract allows 100 requests per second for this account and answers excess requests with HTTP 429. Client: 10 s timeout, 3 immediate retries on any error.'],
          ['Rollback', 'Checkout chooses legacy or new pricing by a feature flag. The flag was switched back and forth in staging. The legacy endpoint stays deployed for 30 days.'],
          ['Data', 'Quote audit records go to a new PostgreSQL database with daily automated backups; no restore has been tried. The same records are exported every night to the data warehouse.'],
          ['Dashboards', 'Request rate, error ratio and latency percentiles per endpoint exist. A per-carrier breakdown is planned.'],
        ],
        caption: 'Fictional review notes. Peak figures are the team\'s own forecast for the first month.',
      },
    ],
    rubric: [
      { id: 'blockers', text: 'Names as blockers the findings that would cause or prolong customer impact at launch, each tied to its failure mode: alerts that page nobody, alerts that cannot see user impact, and a dependency quota below the expected peak', weight: 3, level: 'must' },
      { id: 'quota', text: 'Compares 120 expected quotes per second with the carrier limit of 100, notes that the load test mocked the carrier, and that three immediate retries multiply the calls on 429, while on a slow carrier the 10 s timeout over four attempts can hold a request thread for up to 40 s', weight: 3, level: 'must' },
      { id: 'accepted', text: 'Decides explicitly about the untested restore and the missing per-carrier dashboard with sound reasons: either accepts them as risks, each with an owner, a date and why it is tolerable (the nightly export bounds the loss of audit records; the existing dashboards show impact), or justifies blocking, for example on audit retention obligations', weight: 2, level: 'must' },
      { id: 'trigger', text: 'Defines a concrete rollback trigger, such as quote error ratio or fast SLO burn above a stated threshold for a few minutes, and lets the on-call engineer flip the flag to legacy without asking for approval', weight: 2, level: 'must' },
      { id: 'fixes', text: 'Proposes specific fixes for the blockers: register paging and test a page, alert on the SLO (error ratio and latency) with a linked runbook, cache or batch carrier calls or raise the quota, back off on 429 and shorten the timeout, or degrade to legacy prices', weight: 2, level: 'senior' },
      { id: 'evidence', text: 'Asks for evidence instead of statements: a test page reaching the on-call, an alert firing in a drill, the flag flipped in production at low traffic, a load test against the carrier sandbox or a confirmed quota', weight: 2, level: 'senior' },
      { id: 'staged', text: 'Launches in stages through the flag (for example a small share of checkouts first) and widens only while the SLO holds', weight: 2, level: 'senior' },
      { id: 'specific', text: 'Keeps the review short and specific to this service instead of reciting a generic checklist, and does not block on items that do not change launch risk', weight: 1, level: 'staff' },
      { id: 'follow-through', text: 'Records owners and dates for every accepted risk, schedules a review after the first weeks, and feeds the quota lesson back into the team\'s readiness checklist', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Approves because the load test passed at twice the peak',
      'Treats every checklist line as a blocker, so the review can never pass',
      'Accepts risks without an owner or a date',
      'Says "roll back if something goes wrong" without a measurable trigger or a named person',
      'Proposes more retries to handle the carrier\'s 429 responses',
    ],
    explanation:
      'A readiness review asks one question per finding: **if we launch with this, what fails, how badly, and how fast can we undo it?** Findings that cause or prolong user impact are blockers. Findings whose worst case is bounded, or covered by another control, are accepted risks with an owner and a date.\n\n**Blockers here.**\n\n- **Nobody is paged.** Every other control assumes a human responds. Registering the service in the paging tool and sending a test page is cheap, and without it an outage at night lasts until someone notices.\n- **The alerts cannot see users.** CPU and memory say nothing about failed or slow quotes. The SLO already defines what matters, so alert on its error ratio and latency (ideally on burn rate) and link each alert to a runbook that says how to confirm impact and flip the flag.\n- **The carrier quota is below the forecast peak.** 120 quotes per second, each calling the carrier once, is 120 calls per second against a limit of 100. The load test could not show this because the carrier was mocked. Worse, three immediate retries on any error turn every 429 into up to four calls, which keeps the account over its limit, and when the carrier is slow rather than refusing, a 10-second timeout over four attempts can hold a request thread for up to 40 seconds. This is a cascading-failure recipe on launch day. Fixes include caching quotes for identical routes, asking the carrier for a higher limit before launch, backing off on 429 (honouring any retry delay) with a much shorter timeout, and falling back to legacy prices when the carrier refuses.\n\n**Accepted risks.**\n\n- **Untested restore.** A backup that was never restored is a hypothesis. Quotes themselves are on the checkout path, but the audit records in the new database are not, and the nightly warehouse export bounds their loss to about a day. Accepting it with an owner and a restore test on a date within the first weeks is reasonable; blocking is also defensible if the business has retention obligations for the audit trail, as long as the reason is stated.\n- **No per-carrier dashboard.** The existing dashboards show user impact; the breakdown speeds diagnosis but does not change the launch risk.\n\n**Rollback.** The flag is the strongest control in this design and the reason most risks are tolerable, so the trigger must be concrete: for example, quote errors above 1% for five minutes, or a fast SLO burn, means the on-call engineer flips the flag to legacy at once and asks questions afterwards. The flag should be flipped once in production at low traffic before launch, since staging is not production.\n\nA staged launch, with a small share of checkouts first, turns the remaining unknowns into measurements.',
    productionImplications:
      'Launch checklists grow from past failures, and that is their value and their danger: each line should name the failure it prevents, and lines that no longer prevent anything should be removed. Dependency quotas are a classic launch-day failure because load tests mock external services. Retry policies deserve a review line of their own: immediate retries on throttling responses are one of the commonest ways a small overload becomes an outage. Finally, accepted risks without dates are how temporary gaps become permanent; track them like any other work.',
    misconceptions: [
      {
        claim: 'A readiness review passes when every checklist item is green.',
        correction:
          'A review classifies findings by the failure they would cause. Some gaps are acceptable with an owner and a date; the outcome is a decision with stated risks, not a perfect checklist.',
      },
      {
        claim: 'A load test at twice the expected peak proves the service is ready for that peak.',
        correction:
          'Only for the parts that were really exercised. A mocked dependency hides its quota, latency and failure behaviour, which are often what fails first.',
      },
    ],
    modelAnswer:
      'I sort the findings by what they would do to customers on launch day. Three are blockers. First, the alerts page nobody, so any failure at night lasts until someone happens to notice; register the service and send a test page. Second, CPU and memory alerts cannot see failed or slow quotes; alert on the SLO itself and link a runbook that says how to confirm and how to flip back. Third, the carrier allows 100 requests a second and we forecast 120, each calling it once, and the load test mocked the carrier. With three immediate retries on 429 we would hammer the carrier, and if it is slow rather than refusing, four ten-second timeouts tie up a thread for forty seconds. I want a cache or a confirmed higher quota, backoff on 429 with a short timeout, and a fallback to legacy prices.\n\nI would accept the untested restore, because the audit records are not on the checkout path and the nightly export bounds their loss to a day, with a named owner and a restore test within two weeks. If finance tells me the audit trail has retention obligations, I would block on it instead. The per-carrier dashboard can follow.\n\nThe rollback trigger is quote errors above one percent for five minutes or a fast SLO burn, and the on-call engineer flips the flag without asking anyone. Before Tuesday I want that flag flipped once in production at low traffic, and I would launch to a small share of checkouts first.',
    followUps: [
      {
        prompt: 'The product manager says the launch date is fixed by a marketing campaign. Which of your blockers can be traded, and for what?',
        difficulty: 'advanced',
        keyPoints: [
          'Paging and SLO alerts are cheap and non-negotiable; they take hours, not weeks',
          'The quota blocker can be traded for a different control: launch to a share of traffic that stays under the quota, or fall back to legacy prices on 429',
          'State the residual risk in writing and who accepted it',
          'A fixed date is a constraint on scope, not on whether the failure mode exists',
        ],
        modelAnswer:
          'Paging and SLO alerts are not tradeable, because they take a few hours and everything else depends on them. The quota blocker can be traded for a different control. If the carrier cannot raise the limit in time, I would launch with the flag at a share of checkouts that keeps carrier calls well under 100 per second, and make the client fall back to legacy prices on a 429 instead of retrying. The campaign still runs; the new pricing simply serves part of the traffic. I would write down the remaining risk and have the product owner accept it by name, because a fixed date changes how much we launch, not whether the carrier will throttle us.',
      },
      {
        prompt: 'Two weeks after launch, how would you check that the accepted risks were really closed, and what would you add to the team\'s checklist?',
        difficulty: 'advanced',
        keyPoints: [
          'Each accepted risk is a tracked item with an owner and a date; review them in the follow-up meeting',
          'Evidence: restore log with duration, dashboard link, quota confirmation',
          'Add a checklist line for external quotas versus forecast peak, citing this review',
          'Remove checklist lines that no longer prevent a known failure',
        ],
        modelAnswer:
          'Every accepted risk went into the team\'s tracker with an owner and a date, so in the follow-up I go through them and ask for evidence, not status: the restore log with how long it took and a row count check, the dashboard link, the carrier\'s written quota. For the checklist I would add one line, external quotas compared with the forecast peak and the retry policy on throttling, and I would cite this review as the reason, because a checklist line that names the failure it prevents is the one people keep. I would also prune a line or two that no longer prevent anything, so the list stays short enough to be used.',
      },
    ],
    prerequisites: ['Service level objectives', 'Feature flags', 'Retries and backoff', 'Backups and restores'],
    versions: [],
    references: [
      { title: 'Site Reliability Engineering, chapter 32: The Evolving SRE Engagement Model', url: 'https://sre.google/sre-book/evolving-sre-engagement-model/', kind: 'book' },
      { title: 'Site Reliability Engineering, chapter 27: Reliable Product Launches at Scale', url: 'https://sre.google/sre-book/reliable-product-launches/', kind: 'book' },
      { title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures', url: 'https://sre.google/sre-book/addressing-cascading-failures/', kind: 'book' },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: '65526f8872214d17',
    },
  },
  {
    id: 'sre-targets-010',
    tags: ['production-readiness', 'launch-review', 'rollback', 'alerting'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Which readiness findings block a launch',
    prompt:
      'A new internal search service is about to replace an old one. A feature flag can send all traffic back to the old service within a minute. The readiness review produced the findings below.\n\nWhich findings should **block** the launch until they are fixed? Select all that apply.',
    options: [
      {
        id: 'no-pager',
        text: 'The service\'s alerts are routed to a team that has not yet agreed to own it, so nobody is on call for it.',
        rationale:
          'Blocker. Every other control, the flag included, needs a person who reacts. Without an owner on call, an outage lasts until someone notices by chance.',
      },
      {
        id: 'resource-alerts',
        text: 'The only alerts are on CPU and memory; nothing alerts when searches fail or become slow.',
        rationale:
          'Blocker. Resource alerts can stay quiet while every request fails, for example on a dependency error. Alerts must follow the user-facing objective so that the flag is flipped in time.',
      },
      {
        id: 'flag-untested',
        text: 'The flag that switches traffic back has never been switched in any environment.',
        rationale:
          'Blocker. The flag is what makes the other risks acceptable. An untested rollback path may fail exactly when it is needed, so it must be exercised before launch.',
      },
      {
        id: 'quota',
        text: 'The expected peak is three times the request rate a downstream service allows this client, and the downstream answers excess with HTTP 429.',
        rationale:
          'Blocker. This failure is predictable at the first peak. It needs a fix (a higher limit, caching, or a smaller launch share) or a fallback before launch.',
      },
      {
        id: 'restore',
        text: 'Backups of the service\'s index are enabled but have never been restored; the index can be rebuilt from the source data within a day.',
        rationale:
          'An accepted risk, not a blocker. The rebuild bounds the worst case and the flag covers the outage meanwhile. Accept it with an owner and a date for a restore test.',
      },
      {
        id: 'runbook-stub',
        text: 'The runbook for a certificate-expiry alert is still a stub; the certificate expires in 80 days and renewal is automated.',
        rationale:
          'An accepted risk. It has no effect on launch day and has a long lead time. Give it an owner and a date.',
      },
      {
        id: 'p50-panel',
        text: 'The dashboard shows p99 latency and error ratio, but not median latency.',
        rationale:
          'Not a blocker. The panels that show user impact exist; a median panel helps analysis but does not change the launch risk.',
      },
    ],
    answer: ['no-pager', 'resource-alerts', 'flag-untested', 'quota'],
    explanation:
      'A finding blocks a launch when launching with it would cause or prolong user impact and nothing else covers it. The test is not whether the item is on the checklist, but **what fails, how badly and how fast it can be undone**.\n\nThe fast rollback flag changes the picture, but only if the flag works and someone uses it. That is why the three findings about detection and response block: no owner on call, alerts that cannot see user impact, and a rollback path that was never exercised. Each removes a link from the chain "detect, decide, roll back".\n\nThe quota finding blocks for a different reason: it is not a risk but a near certainty at the first peak, and rolling back after every peak is not a plan.\n\nThe remaining findings have bounded consequences or long lead times. They become accepted risks, each with an owner, a date and a stated reason, which is what keeps them from being forgotten.',
    productionImplications:
      'Readiness reviews fail in two directions. Too lax, and a service launches with nobody able to see or stop its failures. Too strict, and every review becomes an exercise in moving checklist items to green, which teaches teams to treat the review as paperwork. Classifying by failure mode, and writing down accepted risks with owners, keeps the review honest in both directions.',
    misconceptions: [
      {
        claim: 'A fast rollback makes every other readiness finding acceptable.',
        correction:
          'Only if someone detects the problem and the rollback actually works. Detection, ownership and a tested rollback are the preconditions for relying on it.',
      },
    ],
    modelAnswer:
      'I block on what breaks the chain of detect, decide and roll back: nobody on call, alerts that only watch CPU and memory, and a flag that has never been flipped. I also block on the downstream quota, because at three times the allowed rate it will fail at the first peak. The untested restore, the certificate runbook and the missing median panel I accept, each with an owner and a date, because their worst case is bounded or far away.',
    followUps: [
      {
        prompt: 'How would you test the rollback flag before launch without affecting users?',
        difficulty: 'intermediate',
        keyPoints: [
          'Flip it in production at a low-traffic time with only internal users or a tiny share on the new path',
          'Measure how long the switch takes to take effect everywhere',
          'Check that the old path still has capacity and current configuration',
          'Record the procedure in the runbook linked from the alert',
        ],
      },
    ],
    prerequisites: ['Service level objectives', 'Feature flags'],
    versions: [],
    references: [
      { title: 'Site Reliability Engineering, chapter 32: The Evolving SRE Engagement Model', url: 'https://sre.google/sre-book/evolving-sre-engagement-model/', kind: 'book' },
      { title: 'Site Reliability Engineering, chapter 27: Reliable Product Launches at Scale', url: 'https://sre.google/sre-book/reliable-product-launches/', kind: 'book' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: 'a588d1ef63010612',
    },
  },
])
