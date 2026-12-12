import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'performance-capacity-and-headroom',
    title: 'Capacity, headroom and cost: utilisation, queueing and unit cost',
    objectives: [
      { concept: 'capacity-and-headroom', objective: 'ch-queueing' },
      { concept: 'capacity-and-headroom', objective: 'ch-headroom' },
      { concept: 'capacity-and-headroom', objective: 'ch-cost' },
    ],
    level: 3,
    prerequisites: ['latency-throughput', 'availability-redundancy'],
    minutes: 55,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['latency-throughput', 'availability-redundancy'],
      },
      {
        id: 'utilisation-and-queueing',
        type: 'explanation',
        title: 'Utilisation and queueing: why idle capacity buys latency',
        depths: {
          refresher: [
            '- **Utilisation** ρ = arrival rate / service capacity. It must stay below 1 or the queue grows without bound.',
            "- **Little's law**: average number in the system L = arrival rate λ × average time in the system W. It holds for any stable, stationary system, whatever the distributions, but only for long-run averages.",
            '- **M/M/1** (Poisson arrivals, exponential service times, one server, first come first served, unlimited queue): mean response time = S / (1 − ρ). At 50% it is 2S, at 90% 10S. The response time is exponentially distributed, so p99 ≈ 4.6 × the mean.',
            '- Real services are not M/M/1. Use the model for the **shape** of the curve, and load tests for the numbers.',
            '- More **variability** (bursty arrivals, a mix of cheap and expensive requests) moves the curve up; Kingman\'s approximation makes waiting time proportional to (c_a² + c_s²) / 2.',
          ].join('\n'),
          foundational: [
            'A server, a worker thread or a CPU core is **utilised** for the fraction of time it is busy. If an instance can complete 400 requests per second and receives 240, its utilisation is 240 / 400 = 60%. Utilisation is not the same as how fast a request is served: a request that arrives while every worker is busy waits in a queue, and the busier the workers, the more often that happens and the longer the queue is.',
            '',
            "**Little's law** links the three quantities you can measure: the average number of requests in the system L equals the arrival rate λ times the average time each spends inside W, so L = λ × W. It needs no assumption about the distribution of arrivals or service times, only a system observed long enough to be stable. It is the quickest way to turn latency into concurrency: 240 requests per second at 12 ms means about 2.9 requests in progress on average. It says nothing about percentiles.",
            '',
            'To say **how much** waiting grows with utilisation, you need a model, and every model makes assumptions. The simplest, **M/M/1**, assumes arrivals form a Poisson process, service times are exponentially distributed, there is one server, requests are served in arrival order and the queue is unlimited. Under those assumptions the mean response time is T = S / (1 − ρ), where S is the mean service time. That gives the hockey stick: at 50% utilisation T = 2S, at 80% 5S, at 90% 10S. The last few points of utilisation are the expensive ones.',
            '',
            'Read this as a statement about **shape**, not about your service. Real services have several workers per instance (an M/M/c queue waits less than M/M/1 at the same utilisation), bounded thread pools and queues, timeouts that cut requests short, retries that add load exactly when queues grow, and service times that are neither exponential nor independent of load (caches, locks, garbage collection). The numbers that go into a capacity plan come from load tests that plot latency against throughput on the real service.',
            '',
            '**Common misconceptions.** "A server at 50% is half wasted": the idle half is what keeps waiting short and absorbs bursts and failures. "Latency grows in proportion to load": waiting grows like ρ / (1 − ρ), gently at first and then steeply. "An M/M/1 formula tells me my p99": it tells you the direction and the rough steepness under stated assumptions; your service will differ.',
          ].join('\n'),
          mechanism: [
            '**Several workers.** An instance with c workers sharing one queue is modelled as M/M/c. The probability that an arriving request has to wait is given by the Erlang C formula; if it waits, the wait is exponential with rate cμ − λ (μ = 1 / S), so the mean wait is C(c, λ/μ) / (cμ − λ). Sharing one queue among c workers waits much less than c separate single-worker queues at the same utilisation, which is why pooling helps. The table in the next segment is computed from these formulas.',
            '',
            '**Variability.** Exponential service times have a coefficient of variation (standard deviation / mean) of 1. Kingman\'s approximation for a single server, E[W_q] ≈ (ρ / (1 − ρ)) × ((c_a² + c_s²) / 2) × S, separates the two causes of waiting: utilisation, and variability of arrivals (c_a) and of service times (c_s). Halve c_a² + c_s² and you halve the waiting at the same utilisation (halving a coefficient of variation quarters its square); a mix of cheap and very expensive requests, or arrivals in bursts, multiplies it. For c servers the Allen–Cunneen approximation scales the M/M/c wait by the same factor (c_a² + c_s²) / 2. Both are approximations; the source of truth is still measurement.',
            '',
            '**Timescale.** Queues form on the timescale of the requests, milliseconds to seconds. A five-minute average of 55% can hide seconds at 100%, and those seconds are what the p99 sees. Measure utilisation, queue depth or pool wait at short intervals.',
          ].join('\n'),
        },
        simplifications: [
          'The M/M/c figures assume Poisson arrivals at each instance, which holds when a Poisson stream is split at random; round-robin balancing makes arrivals smoother than that.',
          'Bounded queues, timeouts, retries and load-dependent service times are left out of the models; each changes the numbers in real services.',
        ],
      },
      {
        id: 'utilisation-table',
        type: 'diagram',
        title: 'One instance at rising utilisation (model, not measurement)',
        purpose:
          'Follow the p99 column down. From 60% to 75% utilisation the p99 rises by about a fifth; from 75% to 86% it rises by half again; at 100% there is no steady state at all. The model is M/M/4, so the numbers show the shape of the curve under its assumptions, not the latency of any real service.',
        exhibit: {
          id: 'mmc-table',
          kind: 'table',
          title: 'M/M/4 instance, mean service time 10 ms (capacity 400 requests per second), fleet peak 2,400 requests per second',
          columns: ['Instances in fleet', 'Requests/s per instance', 'Utilisation', 'Share of requests that wait', 'Mean response time', 'p99 response time'],
          rows: [
            ['10', '240', '60%', '28.7%', '11.8 ms', '49.8 ms'],
            ['9', '266.7', '66.7%', '37.8%', '12.8 ms', '52.7 ms'],
            ['8', '300', '75%', '50.9%', '15.1 ms', '60.1 ms'],
            ['7', '342.9', '85.7%', '70.3%', '22.3 ms', '89.1 ms'],
            ['6', '400', '100%', '-', 'unbounded', 'unbounded'],
          ],
          caption:
            'Computed exactly from the Erlang C formula and the M/M/c response-time distribution, and checked with a seeded simulation; script and output in docs/verification/part7d/capacity-queueing.md.',
        },
        alt: 'A table of an M/M/4 instance with a 10 millisecond mean service time as the fleet shrinks from 10 to 6 instances at a fleet peak of 2,400 requests per second. With 10 instances each gets 240 requests per second, utilisation 60%, 28.7% of requests wait, mean response 11.8 ms, p99 49.8 ms. With 9: 266.7 per second, 66.7%, 37.8% wait, mean 12.8 ms, p99 52.7 ms. With 8: 300 per second, 75%, 50.9% wait, mean 15.1 ms, p99 60.1 ms. With 7: 342.9 per second, 85.7%, 70.3% wait, mean 22.3 ms, p99 89.1 ms. With 6: 400 per second, 100%, no steady state and unbounded response times.',
      },
      {
        id: 'headroom',
        type: 'explanation',
        title: 'Headroom for N+1 and for failover',
        depths: {
          refresher: [
            '- Size for the **forecast peak**, not the average, and include planned events (launches, campaigns) as well as organic growth.',
            '- Per-instance capacity is what a load test sustains **at the latency target**, not at saturation.',
            '- **N+1**: enough instances for the peak plus one, so one failure or one instance draining for a deploy does not overload the rest. **N+2** covers one planned and one unplanned outage at once.',
            '- **Failure-domain headroom**: size the state **after** losing a zone, then work back. With Z equal zones the fleet is Z / (Z − 1) times the post-failure requirement: +50% for three zones, +33% for four.',
            '- Do not count on autoscaling to replace a lost zone during the incident: it takes minutes and competes for scarce capacity.',
          ].join('\n'),
          foundational: [
            'Headroom is the capacity you pay for and do not normally use. It has three jobs: keep queueing delay low at the peak, absorb short bursts and imbalance, and carry the load of whatever has failed.',
            '',
            'Start from a forecast. Google\'s SRE book lists the parts of a sound capacity plan: an organic demand forecast that extends beyond the lead time for acquiring capacity, the inorganic demand from launches and campaigns, and regular load testing that maps raw resources (servers, cores) to service capacity (requests per second within the latency target).',
            '',
            '**N+1 and N+2.** If N instances carry the peak at the utilisation target, N+1 survives one instance failing or being drained during a deployment. N+2 survives a planned and an unplanned outage at the same time. Both protect against losing **instances**.',
            '',
            '**Failure domains.** A zone, rack or region can fail as a unit and takes all its instances with it. Size for the degraded state: how many instances must survive to carry the peak at the target, and how many must therefore run in each surviving domain. With three equal zones, the instances that must survive live in two zones, so the fleet is 3/2 of that number, and in normal operation it runs at two thirds of the post-failure load. N+1 does not give this protection: one spare instance is not a third of the fleet.',
            '',
            'Two checks keep the plan honest. The other tiers (databases, caches, connection limits, quotas) must carry the same failover load. And a utilisation target only means something together with the timescale of measurement and the latency it was tested against.',
          ].join('\n'),
        },
      },
      {
        id: 'cost-per-unit',
        type: 'explanation',
        title: 'Cost per unit of work: requests, tenants and GB',
        depths: {
          foundational: [
            'Headroom has a price, and the clearest way to show it is **cost per unit of work**: what you pay over a period divided by the work done in that period.',
            '',
            '- **Per request**: fleet cost per hour / requests served per hour at the **average** rate. You pay for idle and reserve hours too, so dividing by the peak rate understates the cost by the peak-to-average ratio.',
            '- **Per tenant**: attribute cost by the resources each tenant consumes, not by request count. A tenant that sends 15% of requests that each cost three times the CPU uses 0.45 / (0.45 + 0.85) ≈ 35% of the compute.',
            '- **Per GB**: storage cost scales with every multiplier: bytes stored × replicas × retention / allowed fill level.',
            '',
            'Unit cost moves for three different reasons, and the lever depends on which one moved: the **price** of a resource (negotiate, change instance type), the **utilisation** of what you pay for (reserves, peak-to-average ratio, rightsizing, scaling with the daily cycle where the reserve still holds), and the **resources per request** (optimise code, cache, batch). An optimisation that cuts CPU per request by 30% raises throughput per instance by 1 / 0.7 ≈ 43% only if CPU was the bottleneck; if a connection pool or a dependency saturates first, it saves nothing.',
            '',
            'Because engineering time also costs money, compare options with a **break-even**: one-off cost of the work divided by the monthly saving, and test how it moves when the assumed gain, the forecast or the prices change. Prices in such a calculation are planning assumptions; never present a vendor list price as a fact about your bill.',
          ].join('\n'),
        },
        simplifications: ['Only compute is costed; licences, network transfer, storage and people operating the service are left out.'],
      },
      {
        id: 'worked-cut-instances',
        type: 'worked-example',
        title: 'Worked example: cutting instances to save money raises p99',
        problem:
          '`quote-api` runs 10 instances and its dashboards show about 60% CPU at the daily peak of 2,400 requests per second. A cost review proposes cutting to 7 instances, a 30% saving, because "there is plenty of headroom". Estimate what happens to latency at peak and to failure tolerance, and say what the estimate can and cannot tell you.',
        assumptions: [
          'Each instance has 4 workers sharing one queue; a request takes 10 ms of work on average, so an instance completes at most 400 requests per second.',
          'Modelling assumption: arrivals at each instance are Poisson and service times exponential (M/M/4, first come first served, unlimited queue). Real services differ; this gives the shape, not the numbers.',
          'The load balancer spreads the 2,400 requests per second evenly over the instances.',
          'Nothing else changes: no retries, no timeouts, no change in the request mix.',
        ],
        steps: [
          {
            text: 'Compute utilisation per instance before and after. 10 instances: 2,400 / 10 = 240 requests per second each, ρ = 240 / 400 = 60%. 7 instances: 2,400 / 7 ≈ 342.9 each, ρ ≈ 85.7%.',
            why: 'Utilisation, not CPU on a dashboard, is the input to every queueing estimate, and it is per instance because each instance has its own queue.',
          },
          {
            text: 'Compute the share of requests that wait and the mean response time with the M/M/4 formulas. At 60%, 28.7% of requests find all four workers busy, and the mean response time is 11.8 ms. At 85.7%, 70.3% wait and the mean is 22.3 ms.',
            why: 'The mean almost doubles although the load per instance rose by less than half: in M/M/c the mean wait is the probability of waiting times S / (c(1 − ρ)), so it grows roughly like 1 / (1 − ρ) times a probability of waiting that is itself rising.',
            state: '10 instances: ρ 60%, P(wait) 28.7%, mean 11.8 ms. 7 instances: ρ 85.7%, P(wait) 70.3%, mean 22.3 ms.',
          },
          {
            text: "Check with Little's law: requests in progress per instance L = λ × W = 240 × 0.0118 ≈ 2.8 before and 342.9 × 0.0223 ≈ 7.6 after. With 4 workers, the instance now holds almost twice as many requests as it has workers, on average.",
            why: 'Little\'s law needs no distributional assumption, so it is an independent sanity check on the model, and it shows why thread pools and connection pools fill up.',
            learnerCompletes: true,
          },
          {
            text: 'Compute the tail. Under the model the p99 response time is 49.8 ms with 10 instances and 89.1 ms with 7, an increase of about 80%. A seeded simulation of the same model (2,000,000 requests) gives 50.0 ms and 87.4 ms.',
            why: 'Users and SLOs see percentiles, and the tail moves more than the mean in absolute terms. The simulation checks the formula, not reality.',
            state: 'p99: 49.8 ms → 89.1 ms (model); 50.0 ms → 87.4 ms (simulation).',
          },
          {
            text: 'Vary the assumption about service times. In the simulation, with the same 10 ms mean but a coefficient of variation of 2 (a mix of cheap and expensive requests), the p99 at 7 instances is 210 ms; with perfectly regular 10 ms requests it is 45 ms.',
            why: 'Variability moves the curve as much as utilisation does. The model\'s numbers are only as good as its assumptions, which is why the decision needs a load test with the real request mix.',
          },
          {
            text: 'Check failure tolerance. With 10 instances, losing one leaves 9 at 66.7% and a modelled p99 of 52.7 ms. With 7, losing one leaves 6 at exactly 400 requests per second each, 100%: there is no steady state, queues grow until timeouts and retries take over.',
            why: 'Headroom also pays for failures and deployments. The proposal removes N+1, not only latency margin.',
          },
        ],
        result:
          'Cutting from 10 to 7 instances saves 30% of compute but, under the stated model, raises peak p99 from about 50 ms to about 89 ms, and makes the loss of a single instance at peak an overload. If the saving matters, the defensible path is to load-test the real service at 8 and 9 instances per 2,400 requests per second, keep N+1, and look at the other levers: cheaper requests, or scaling down outside the peak.',
        incorrectApproach: {
          approach: 'Reason that 60% CPU means 40% of the fleet is idle, so 7 instances at about 86% are still "under 100%" and latency will barely change.',
          whyItFails:
            'Waiting time is not linear in utilisation: near 86% most requests queue, and the tail grows much faster than the load. It also ignores that the spare capacity was what carried the load of a failed or draining instance.',
        },
      },
      {
        id: 'recall-queueing',
        type: 'recall',
        title: 'Recall: utilisation, queueing and headroom',
        item: { kind: 'question', id: 'sysdesign-scaling-007' },
      },
      {
        id: 'apply-queueing',
        type: 'application',
        title: 'Application: a higher autoscaling target on a mixed workload',
        item: { kind: 'question', id: 'sysdesign-estimation-016' },
      },
      {
        id: 'apply-headroom',
        type: 'application',
        title: 'Application: an instance count that survives a zone loss',
        item: { kind: 'question', id: 'sysdesign-estimation-003' },
      },
      {
        id: 'apply-cost',
        type: 'application',
        title: 'Application: cost per million requests',
        item: { kind: 'question', id: 'sysdesign-estimation-014' },
      },
      {
        id: 'transfer-decision',
        type: 'transfer',
        title: 'Transfer: scale out, optimise or cut the reserve',
        item: { kind: 'question', id: 'sysdesign-estimation-015' },
        shift:
          'Instead of computing one number, you now choose between options whose costs, gains and risks all rest on stated assumptions, and recommend one.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Utilisation must stay below 100%, and waiting grows steeply well before it: S / (1 − ρ) in the M/M/1 model.',
          "Little's law, L = λW, needs no distributional assumption; queueing formulas do, so use them for shape and load tests for numbers.",
          'Variability of arrivals and of service times moves the curve as much as utilisation does.',
          'Size for the forecast peak in the degraded state: N+1 covers an instance, a zone needs Z / (Z − 1) of the post-failure requirement.',
          'Cost per unit of work = cost over a period / work in that period, at the average rate and including reserves.',
          'Compare scaling out, optimising and cutting headroom with a break-even and its sensitivity, and label every assumed input.',
        ],
      },
    ],
    completion: { attempt: ['recall-queueing', 'apply-queueing', 'apply-headroom', 'apply-cost', 'transfer-decision'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'An independent model re-ran capacity_queueing.py and its own Erlang C (M/M/c) calculation, and checked Little\'s law, Kingman and Allen-Cunneen against fetched references; findings applied and re-reviewed. Queueing models are approximations, prices are invented planning assumptions. No human expert review.',
      fingerprint: '5b4b2a68641435df',
    },
  },
])
