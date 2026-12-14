import { defineQuestions } from '@/content/define'

export default defineQuestions('system-design', 'requirements-estimation', [
  {
    id: 'sysdesign-estimation-001',
    tags: ['capacity-estimation', 'peak-traffic'],
    difficulty: 'foundational',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Peak requests per second from a daily volume',
    prompt:
      'A payments API receives **50 million requests per day**. Traffic is not flat: the busiest hour runs at about **3 times** the daily average rate.\n\nEstimate the request rate the system must be sized for at peak, in requests per second.',
    unit: 'requests/second',
    expected: 1736,
    fullWithinPct: 15,
    partialWithinFactor: 1.5,
    explanation:
      'A day has 86,400 seconds, which interviewers expect you to round to about 100,000 for mental arithmetic.\n\n- Average rate: 50,000,000 / 86,400 ≈ 579 requests/second (or about 500 with the rounded day).\n- Peak rate: 579 × 3 ≈ 1,736 requests/second (or 1,500 with the rounded day).\n\nAnything between roughly 1,500 and 2,000 shows the right method. What matters is that you size for the peak, not the average, and that you say which multiplier you assumed and why.',
    productionImplications:
      'Capacity planned on the daily average fails every day at the busiest hour. Connection pools, partition counts, autoscaling thresholds and rate limits all have to be derived from peak load plus headroom, and the peak factor should come from real traffic data rather than a guess once the system is live.',
    misconceptions: [
      {
        claim: 'Dividing the daily volume by 86,400 gives the number to size for.',
        correction:
          'That is the average. Real traffic has daily and weekly cycles and bursts, so the design figure is the peak, usually 2 to 10 times the average depending on the product.',
      },
      {
        claim: 'Estimation answers need to be exact.',
        correction:
          'The goal is the right order of magnitude and a visible method. Rounding a day to 100,000 seconds is normal and expected.',
      },
    ],
    modelAnswer:
      'Fifty million a day over about eighty-six thousand seconds is a little under six hundred requests per second on average. Traffic is never flat, so with a peak factor of three I would size for roughly seventeen hundred per second, and I would add headroom on top of that, say design for twenty-five hundred, so one instance failing at peak does not push the rest over. I would also ask whether there are known burst events, such as salary days, because those can exceed the normal daily peak.',
    followUps: [
      {
        prompt: 'How many application instances do you need if one instance handles 200 requests per second at your latency target?',
        difficulty: 'foundational',
        keyPoints: [
          '1,736 / 200 ≈ 9 instances to carry the peak',
          'Add N+1 or N+2 so that a failed or draining instance does not cause overload',
          'Per-instance capacity must be measured at the latency target, not at saturation',
        ],
      },
      {
        prompt: 'The peak factor of 3 came from a guess. How would you replace it with evidence?',
        difficulty: 'intermediate',
        keyPoints: [
          'Use request-rate metrics at one-minute or finer resolution over several weeks',
          'Compare a high percentile of the per-minute rate with the mean',
          'Account for calendar effects such as month end and for retries during incidents',
        ],
      },
    ],
    prerequisites: ['Unit conversion', 'Average versus peak load'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
    ],
    hints: ['How many seconds are there in a day?', 'Compute the average rate first, then apply the peak factor.'],
    estimatedSeconds: 120,
    review: { status: 'verified', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sysdesign-estimation-002',
    tags: ['capacity-estimation', 'storage', 'retention', 'replication'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Disk capacity for a retained, replicated event store',
    prompt:
      'An audit-event store ingests on average **10,000 events per second** over the day; short peaks reach four times that. One event occupies **500 bytes** on disk after compression. Events are kept for **90 days**, every event is stored on **3 replicas**, and the operations team wants disks to stay at or below **75% full**.\n\nHow much raw disk capacity must be provisioned in total, in terabytes (1 TB = 1,000 GB)?',
    unit: 'TB',
    expected: 155.5,
    fullWithinPct: 5,
    partialWithinFactor: 1.5,
    explanation:
      'Storage accumulates, so it follows the **average** ingest rate. The peak factor matters for throughput (network, CPU, write IOPS), not for how many bytes exist after 90 days.\n\n1. Bytes per second: 10,000 × 500 B = 5 MB/s.\n2. Per day: 5 MB/s × 86,400 s = 432 GB.\n3. Over the retention period: 432 GB × 90 = 38,880 GB = 38.88 TB of logical data.\n4. Three replicas: 38.88 × 3 = 116.64 TB.\n5. Headroom, disks at most 75% full: 116.64 / 0.75 = **155.5 TB**.\n\nEach factor answers a different question, which is why it helps to say them aloud: *how much arrives* (rate × size), *how long it stays* (retention), *how many copies* (replication), *how full may disks get* (headroom). Forgetting replication gives a third of the answer; applying the peak factor of four gives 622 TB, four times too much.',
    productionImplications:
      'The estimate is a floor, not a purchase order. Real stores add per-record and index overhead, write-ahead logs, and temporary space for compaction or segment merges, which is one reason for the headroom rule. Retention is usually enforced per segment or partition, so data lives somewhat longer than the nominal 90 days. Storage cost also scales linearly with every factor in the product, which makes each of them a negotiation: a shorter hot retention with a cheaper cold tier, or better compression, often saves more than any hardware choice. Alert on the growth rate and the predicted time to full, not only on the percentage used.',
    misconceptions: [
      {
        claim: 'Storage should be sized from the peak ingest rate.',
        correction:
          'Peaks are short and are followed by troughs. Stored volume is the integral of the rate, which is the average multiplied by time. The peak sizes throughput.',
      },
      {
        claim: 'Replication is a durability detail that does not belong in a capacity estimate.',
        correction: 'Every replica is a full copy. A replication factor of 3 triples the disk requirement and is often the largest single multiplier.',
      },
    ],
    modelAnswer:
      'Storage follows the average rate, so I ignore the peak factor here. Ten thousand events of five hundred bytes is five megabytes a second, about 430 gigabytes a day. Over ninety days that is roughly 39 terabytes of data. With three replicas it becomes about 117 terabytes, and keeping disks under seventy-five percent full means provisioning around 155 terabytes. I would state the assumptions I made, the compressed size and the average rate, and I would add that indexes and compaction need space on top, so the headroom is not optional.',
    followUps: [
      {
        prompt: 'What consumes disk beyond the 500 bytes per event, and how does it change the estimate?',
        difficulty: 'intermediate',
        keyPoints: [
          'Per-record overhead and indexes, which can add tens of percent',
          'Write-ahead or commit logs and their retention',
          'Temporary space for compaction, merges or rebuilding a replica',
          'Retention granularity: whole segments or partitions are dropped, so data outlives the nominal period',
          'Backups and snapshots if they live on the same storage',
        ],
      },
      {
        prompt: 'Compliance now requires keeping the events for seven years. How does the design change?',
        difficulty: 'advanced',
        keyPoints: [
          'Seven years on triple-replicated hot disks is about 28 times the volume; cost forces tiering',
          'Keep recent data hot and move older data to object storage in a compact columnar or compressed format',
          'Clarify the access pattern for old data: rare audits tolerate slow queries',
          'Erasure coding in object storage gives durability at lower overhead than three full copies',
          'Immutability and deletion rules (legal hold, privacy erasure) must be designed in, for example with per-tenant encryption keys',
        ],
      },
    ],
    prerequisites: ['Unit conversion', 'Replication factor'],
    versions: [],
    references: [
      {
        title: 'The Site Reliability Workbook, chapter 12: Introducing Non-Abstract Large System Design',
        url: 'https://sre.google/workbook/non-abstract-design/',
        kind: 'book',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 1, Describing Load',
      },
    ],
    hints: [
      'Which rate determines how many bytes exist after 90 days: the peak or the average?',
      'Multiply in this order: bytes per second, seconds per day, days, replicas. Then apply the fill limit.',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sysdesign-estimation-003',
    tags: ['capacity-estimation', 'availability-zones', 'headroom', 'static-stability'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Instance count that survives the loss of a zone',
    prompt:
      '`search-api` must serve a peak of **5,400 requests per second**. Load tests show that one instance sustains **300 requests per second** at the p99 latency target. Instances are spread evenly over **3 availability zones**.\n\nRequirement: if one whole zone is lost at peak, the surviving instances must run at no more than **75%** of their tested capacity, without waiting for autoscaling.\n\nHow many instances must be running in total during normal operation?',
    unit: 'instances',
    expected: 36,
    fullWithinPct: 2,
    partialWithinFactor: 1.35,
    explanation:
      'Size for the state *after* the failure, then work back to the normal state.\n\n1. Usable capacity per instance: 300 × 0.75 = 225 requests per second.\n2. Instances needed while one zone is down: 5,400 / 225 = 24.\n3. Those 24 are what remains in **two** zones, so each zone holds 12.\n4. Three zones in normal operation: 12 × 3 = **36 instances**.\n\nCheck: in normal operation the fleet runs at 5,400 / (36 × 300) = 50% of tested capacity. That is the price of the requirement: with three zones, half of what you pay for is reserve.\n\nThe tempting answers each skip one step. 5,400 / 300 = 18 has no headroom and no failure tolerance. 24 has headroom but collapses to 16 instances, 112% of tested capacity, when a zone disappears. 27 (18 plus one zone of spare) survives the zone loss only at 100% of tested capacity.',
    productionImplications:
      'Running enough capacity before the failure is called static stability: recovery does not depend on anything having to happen during the incident. Relying on autoscaling at that moment means depending on the control plane, on instance start-up time, and on spare capacity in the surviving zones at the exact time every other tenant wants it too. The overhead depends on the number of failure domains: surviving one of three zones costs 50% extra, one of four costs 33%. Per-instance capacity must come from load tests at the latency target, and must be re-measured as the code changes.',
    misconceptions: [
      {
        claim: 'Peak load divided by per-instance capacity is the number of instances to run.',
        correction:
          'That fleet runs at 100% at peak with no room for failures, deployments or variance. Size for the degraded state and for a utilisation target.',
      },
      {
        claim: 'Autoscaling makes pre-provisioned spare capacity unnecessary.',
        correction:
          'Autoscaling reacts in minutes and can fail during a zone outage, when capacity is scarce. It is good for following demand, not for absorbing the sudden loss of a third of the fleet.',
      },
    ],
    modelAnswer:
      'I size for the degraded state. At seventy-five percent of the tested three hundred, an instance may carry 225 requests per second, so after losing a zone I need twenty-four instances. Those twenty-four sit in the two surviving zones, twelve each, which means thirty-six in total when all three zones are up. Normally that fleet runs at fifty percent. It is deliberately static: I do not want to depend on autoscaling during a zone failure, because that is when start-up times and capacity shortages hurt most. If the cost is a concern, the lever is more zones, since with four zones the reserve drops to a third.',
    followUps: [
      {
        prompt: 'Why not run 24 instances and let autoscaling add 12 when a zone fails?',
        difficulty: 'advanced',
        keyPoints: [
          'During a zone failure the remaining 16 instances receive about 338 requests per second each, above tested capacity, until new ones are ready',
          'Overload can cascade: latency rises, clients retry, health checks fail, more instances drop out',
          'Scaling depends on the control plane and on available capacity in the surviving zones during a regional event',
          'Start-up, warm-up and cache filling take minutes',
          'It is a cost against risk decision; for a non-critical service the cheaper option can be acceptable',
        ],
      },
      {
        prompt: 'How does the answer change with four zones, and what is the trade-off?',
        difficulty: 'advanced',
        keyPoints: [
          'Still 24 instances needed after one zone is lost, now spread over three surviving zones: 8 per zone',
          '8 × 4 = 32 instances: 8 above the 24 needed, an overhead of one third instead of one half',
          'In general the overhead is Z / (Z − 1) for Z zones',
          'More zones mean more cross-zone traffic cost and more complex data replication',
        ],
      },
    ],
    prerequisites: ['Peak versus average load', 'Availability zones'],
    versions: [],
    references: [
      {
        title: 'AWS Builders\' Library: Static stability using Availability Zones',
        url: 'https://aws.amazon.com/builders-library/static-stability-using-availability-zones/',
        kind: 'article',
      },
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
    ],
    hints: [
      'Start from the situation with one zone missing: how many instances are needed then?',
      'Those instances are spread over two zones. How many does that put in each zone?',
    ],
    estimatedSeconds: 180,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Re-checked by an independent model after a one-line correction (Z / (Z - 1) for Z zones) on 2026-12-12; the rest of the item was unchanged. No human expert review.',
      fingerprint: '9ba96b35d803db96',
    },
  },
  {
    id: 'sysdesign-estimation-004',
    tags: ['non-functional-requirements', 'slo', 'latency', 'availability', 'requirements'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Restating a vague goal for checkout as a requirement',
    prompt:
      'At the start of a design session for an online shop, the product manager says: "Checkout must be fast and always available."\n\nWhich restatement is a non-functional requirement that you can design against and later verify in production?',
    options: [
      {
        id: 'slo',
        text: 'Over every rolling 28-day window, 99.9% of checkout requests reaching the load balancer succeed, and 99% of successful requests complete within 400 ms as measured there.',
        rationale:
          'Correct. It names the user-facing operation, the measuring point, a percentile rather than an average, a success definition and a time window. Each number can be derived into capacity, redundancy and timeout budgets, and each can be checked against real traffic.',
      },
      {
        id: 'solution',
        text: 'Checkout runs active-active in three availability zones, with automatic failover for the database and a cache in front of the product catalogue to keep pages fast.',
        rationale:
          'Wrong. This is a design decision, not a requirement. It may be a good answer to a requirement, but it says nothing about how fast or how available the result must be, so there is no way to know whether it is enough or too much.',
      },
      {
        id: 'average',
        text: 'Average checkout latency stays under 400 ms and the checkout service is up 100% of the time, verified by an uptime probe every minute.',
        rationale:
          'Wrong. An average hides the slow tail that many users actually experience, and 100% availability is not achievable or budgetable: every dependency, deployment and network path has a failure rate. A one-minute probe also misses most partial failures.',
      },
      {
        id: 'resources',
        text: 'Checkout servers stay below 60% CPU at peak, and the application error log records fewer than 100 errors per day across all instances.',
        rationale:
          'Wrong. These are internal resource and log metrics. A service can be below 60% CPU while users time out on a slow dependency, and the number of logged errors does not scale with traffic or reflect what users see.',
      },
    ],
    answer: 'slo',
    explanation:
      'A usable non-functional requirement has the same shape as a service level objective:\n\n- **What** is measured: an operation users care about, here a checkout request.\n- **Where** it is measured: at the load balancer, or at the client, which captures more but is harder to collect.\n- **How good**: a percentile for latency, a ratio of good to valid requests for availability.\n- **Over which window**: a rolling 28 or 30 days, so that the target turns into an error budget.\n\nVague words such as *fast*, *always* and *scalable* cannot be designed against, because every architecture is fast and available to some degree. Numbers change the design: 99.9% allows about 43 minutes of failure per 30 days, which a single-zone deployment with careful releases might meet; 99.99% allows about 4 minutes, which forces redundancy across zones and automated failover. A p99 of 400 ms bounds how many sequential remote calls checkout may make.\n\nThe other options are a solution presented as a requirement, a target that cannot be met (100%) combined with a statistic that hides the tail (the average), and internal metrics that do not describe what users experience.',
    productionImplications:
      'Requirements written this way become the SLOs, alerts and error budgets of the running system, so writing them well at design time saves a translation later. They also make trade-offs negotiable: when the product manager learns that moving from 99.9% to 99.99% roughly means multi-zone everything and slower feature delivery, the target often becomes 99.95% for checkout and 99.5% for recommendations. Measure at the edge you control first and add client-side measurement later, because the load balancer cannot see requests that never arrived.',
    misconceptions: [
      {
        claim: 'An average latency target is good enough for a requirement.',
        correction:
          'Averages are dominated by the many fast requests and hide the slow tail. Users who make many requests per session almost always meet the tail, so targets are stated as percentiles.',
      },
      {
        claim: 'High availability means aiming for 100%.',
        correction:
          '100% is neither achievable nor useful as a target, because it leaves no budget for releases or failures of dependencies. A target such as 99.9% defines how much unreliability is acceptable and lets the team spend it deliberately.',
      },
    ],
    modelAnswer:
      'I would turn "fast and always available" into numbers before drawing anything. For example: 99.9% of checkout requests succeed over a rolling 28 days, and 99% of them finish in under 400 milliseconds, both measured at the load balancer. That gives me an error budget of roughly 40 minutes a month and a latency budget I can split across the calls checkout makes. I would also ask what the business loses per minute of checkout downtime, because the difference between three and four nines is a big difference in architecture and cost.',
    followUps: [
      {
        prompt: 'Checkout calls a payment provider that offers 99.9% availability. Can checkout promise 99.95%?',
        difficulty: 'intermediate',
        keyPoints: [
          'If every checkout needs the provider synchronously, checkout availability is bounded by the provider\'s, before counting its own failures',
          'Options: a second provider with failover, accepting the order and authorising asynchronously, or excluding provider declines and outages from the SLI by agreement',
          'Each option changes the user experience or the business risk, so it is a product decision as well as a technical one',
        ],
      },
      {
        prompt: 'Why might you measure the latency target at the client rather than at the load balancer, and what makes that harder?',
        difficulty: 'intermediate',
        keyPoints: [
          'The load balancer misses DNS, TLS and network time and requests that never arrive',
          'Client telemetry is sampled, delayed, affected by device and network quality, and can be lost',
          'A common compromise: SLO at the load balancer, client measurements as a supporting signal',
        ],
      },
    ],
    prerequisites: ['Latency percentiles', 'Availability as a ratio of successful requests'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 4: Service Level Objectives',
        url: 'https://sre.google/sre-book/service-level-objectives/',
        kind: 'book',
      },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-estimation-005',
    tags: ['capacity-estimation', 'bandwidth', 'peak-traffic', 'cdn'],
    difficulty: 'foundational',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Peak outbound bandwidth for an image-heavy mobile app',
    prompt:
      'A mobile app for second-hand listings has **4 million daily active users**. On average each user views **60 images per day**, and an image is **250 KB** (1 KB = 1,000 bytes). The busiest hour runs at **3 times** the daily average rate.\n\nEstimate the total outbound bandwidth needed to serve images at peak, in **gigabits per second** (1 Gbps = 10^9 bits per second). Ignore protocol overhead and caching on the devices.',
    unit: 'Gbps',
    expected: 16.7,
    fullWithinPct: 15,
    partialWithinFactor: 2,
    explanation:
      'Work from bytes per day to bits per second.\n\n1. Bytes per day: 4,000,000 × 60 × 250,000 B = 6 × 10^13 B = **60 TB per day**.\n2. Average bytes per second: 60 TB / 86,400 s ≈ 694 MB/s. With a day rounded to 100,000 seconds: 600 MB/s.\n3. Bits: 694 MB/s × 8 ≈ **5.6 Gbps** on average (4.8 Gbps with the rounded day).\n4. Peak: 5.6 × 3 ≈ **16.7 Gbps** (14.4 Gbps with the rounded day).\n\nThe two common slips are forgetting the factor of 8 between bytes and bits, which gives about 2 "Gbps", and sizing on the average, which gives 5.6. Network capacity is quoted in bits per second, storage and object sizes in bytes, so the conversion has to be said aloud.',
    productionImplications:
      'Sixteen gigabits per second of image traffic is a strong argument for a CDN: serving it from the origin needs many network interfaces, and the egress charge of a cloud provider at this volume (about 60 TB a day, 1.8 PB a month) is usually far larger than the compute cost of the service. The figure that matters for the origin then becomes the CDN miss rate times the peak. Image size is the cheapest lever: serving device-appropriate resolutions and modern formats can halve the bytes, which halves bandwidth, egress cost and CDN bill together.',
    misconceptions: [
      {
        claim: 'A transfer rate in megabytes per second can be compared directly with a link speed in megabits per second.',
        correction: 'Links are rated in bits per second. Multiply bytes by 8 before comparing, otherwise the estimate is low by a factor of 8.',
      },
      {
        claim: 'Bandwidth should be planned from the daily average.',
        correction: 'Links and egress capacity saturate at the peak, so the busy-hour rate, plus headroom, is the design figure. Daily volume determines cost, peak rate determines capacity.',
      },
    ],
    modelAnswer:
      'Four million users times sixty images times 250 kilobytes is 60 terabytes a day. Over roughly a hundred thousand seconds that is about 600 megabytes a second, call it 5 to 6 gigabits per second on average once I multiply by eight. At three times the average for the peak hour I need around 15 to 17 gigabits per second. That is the number that tells me images have to come from a CDN, and the 60 terabytes a day is the number that drives the egress bill.',
    followUps: [
      {
        prompt: 'With a CDN hit ratio of 95%, what peak bandwidth must the origin serve, and what can push that number up suddenly?',
        difficulty: 'intermediate',
        keyPoints: [
          'About 5% of 16.7 Gbps, roughly 0.8 Gbps',
          'A purge, a new image format or URL scheme, or a cold edge location turns hits into misses at once',
          'Many newly listed items mean many first requests, which are always misses',
          'Origin shielding or a tiered cache reduces the miss fan-in to the origin',
        ],
      },
      {
        prompt: 'How would you reduce the 60 TB per day without hurting the user experience?',
        difficulty: 'advanced',
        keyPoints: [
          'Serve resized variants per device and viewport instead of the original upload',
          'Use modern formats such as WebP or AVIF where clients support them, negotiated by the CDN',
          'Lazy-load images below the fold so unseen images are never downloaded',
          'Set long cache lifetimes with versioned URLs so devices reuse what they already have',
        ],
      },
    ],
    prerequisites: ['Bits versus bytes', 'Average versus peak load'],
    versions: [],
    references: [
      {
        title: 'The Site Reliability Workbook, chapter 12: Introducing Non-Abstract Large System Design',
        url: 'https://sre.google/workbook/non-abstract-design/',
        kind: 'book',
      },
    ],
    hints: ['Compute the bytes served per day first.', 'Convert bytes per second to bits per second before applying the peak factor.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-estimation-006',
    tags: ['littles-law', 'concurrency', 'thread-pools', 'capacity-estimation', 'latency'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Requests in progress on one instance during a downstream slowdown',
    prompt:
      '`quote-service` runs on **10 instances** behind a load balancer that spreads requests evenly. At peak it receives **3,000 requests per second** in total. Each request makes one blocking call to `pricing-service`.\n\nNormally the mean response time of `quote-service` is **100 ms**. During an incident `pricing-service` slows down, and the mean response time of `quote-service` rises to **500 ms** while the incoming request rate stays the same.\n\nDuring the incident, how many requests are in progress on **one** instance at any moment, on average?',
    unit: 'requests',
    expected: 150,
    fullWithinPct: 3,
    partialWithinFactor: 1.5,
    explanation:
      '**Little\'s law**: in a stable system, the average number of items in the system equals the arrival rate multiplied by the average time each item spends in it, L = λ × W. It holds regardless of the distribution of arrivals or service times.\n\n1. Arrival rate per instance: 3,000 / 10 = 300 requests per second.\n2. Normal: 300 × 0.1 s = 30 requests in progress per instance.\n3. Incident: 300 × 0.5 s = **150** requests in progress per instance.\n\nThe load did not change, but the concurrency did, by a factor of five, because each request now occupies its thread, its memory and possibly a connection for five times as long. With a thread-per-request server limited to, say, 200 worker threads, the instance still copes at 500 ms. At 700 ms it would need 210 threads, so requests start queueing, queueing adds more latency, and the instance tips over. This is how a slow dependency exhausts the threads of every caller.',
    productionImplications:
      'Little\'s law is the quickest way to size thread pools, connection pools and concurrency limits, and to see why timeouts matter: the timeout on the downstream call caps W, and therefore caps how much concurrency a slow dependency can absorb. Size pools for the latency you are willing to tolerate, not the latency you usually see, and pair them with a bulkhead or concurrency limit so that one slow dependency cannot take all threads. Virtual threads in Java 21 and later remove the thread limit, but not the limit of the connection pool or of the downstream service, so the same arithmetic applies to those.',
    misconceptions: [
      {
        claim: 'If the request rate does not change, the load on a service does not change.',
        correction:
          'Concurrency is rate times latency. When latency rises, the number of requests held at the same time rises with it, and thread pools, connection pools and memory fill up at constant traffic.',
      },
      {
        claim: 'Little\'s law needs Poisson arrivals or exponential service times.',
        correction: 'It holds for any stable system as long-run averages. It does not tell you percentiles, only means.',
      },
    ],
    modelAnswer:
      'Each instance gets three hundred requests a second. By Little\'s law the number in flight is rate times time in the system: normally three hundred times a tenth of a second, thirty, and during the incident three hundred times half a second, a hundred and fifty. So the same traffic needs five times the concurrency. If the server has two hundred worker threads, it survives this, but only just; a little more latency and requests queue for threads, which is how a slow downstream service takes its callers down. The fix is a tight timeout on the call, which bounds the time per request, and a bulkhead so that this dependency cannot use every thread.',
    followUps: [
      {
        prompt: 'Each request also holds a database connection for 20 ms. How many connections does one instance use on average, normally and during the incident?',
        difficulty: 'intermediate',
        keyPoints: [
          '300 per second × 0.02 s = 6 connections, in both cases, if the connection is held only for the query',
          'If the code holds the connection for the whole request, for example in a transaction around the downstream call, it becomes 300 × 0.5 = 150, and a pool of 20 is exhausted',
          'Do not hold database connections or transactions open across remote calls',
        ],
      },
      {
        prompt: 'What timeout would you put on the call to pricing-service, and how does Little\'s law help choose it?',
        difficulty: 'advanced',
        keyPoints: [
          'Base it on the downstream latency distribution, for example a little above its p99, and on the caller\'s own latency budget',
          'Maximum concurrency per instance ≈ rate × timeout, which must fit the thread and connection limits',
          'Combine with a limited retry budget and a circuit breaker so that timeouts do not multiply the load',
        ],
      },
    ],
    prerequisites: ['Thread-per-request servers', 'Mean latency'],
    versions: [{ tech: 'Java', range: '21+', note: 'Virtual threads remove the platform-thread limit; pools of connections and downstream capacity still bound concurrency.' }],
    references: [
      {
        title: 'Performance Modeling and Design of Computer Systems (Harchol-Balter)',
        kind: 'book',
        locator: 'Chapter 6, Little\'s Law and Other Operational Laws',
      },
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
    ],
    hints: ['How many requests per second does one instance receive?', 'In-flight requests equal arrival rate times time in the system.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-estimation-007',
    tags: ['tail-latency', 'fan-out', 'percentiles', 'latency', 'probability'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Share of user requests slowed by a parallel fan-out',
    prompt:
      'A search page queries **50 index shards in parallel** and can only respond after the slowest shard has answered. Each shard, measured on its own, answers within 200 ms on **99%** of calls; the other 1% take longer. Assume shard response times are independent of each other.\n\nWhat percentage of user searches wait longer than 200 ms for their slowest shard?',
    unit: '%',
    expected: 39.5,
    fullWithinPct: 5,
    partialWithinFactor: 1.25,
    explanation:
      'A search is fast only if **all** 50 shards are fast.\n\n- Probability that one shard is fast: 0.99.\n- Probability that all 50 are fast: 0.99^50 ≈ 0.605.\n- Probability that at least one is slow: 1 − 0.605 ≈ **0.395, about 39.5%**.\n\nSo a latency that is a rare p99 event for each shard becomes something close to the median experience for users. Simply adding the probabilities (50 × 1% = 50%) overcounts, because it counts searches with two or more slow shards several times; it is only a reasonable approximation when the product is small. With 100 shards the result is 63%; with 10 shards, about 10%.\n\nIndependence is an assumption: shared causes such as garbage collection on a common host type, a noisy neighbour or a hot query make slow responses correlated, which changes the number but not the lesson.',
    productionImplications:
      'Fan-out systems have to manage the tail of each component, not its median, because the user experiences roughly the maximum of many samples. The standard tools: hedged or backup requests (send a second copy to another replica after, for example, the p95 time), tied requests that cancel the duplicate when one starts, returning partial results when a shard misses a deadline, reducing the fan-out by grouping data, and removing sources of latency variance such as long garbage collection pauses and background compaction. Monitor the latency of the slowest shard per request, not only per-shard percentiles.',
    misconceptions: [
      {
        claim: 'If every backend meets its p99 target, then 99% of user requests are fast.',
        correction:
          'That holds only for a single backend call. When a request waits for many calls, its latency is the maximum, and the chance that at least one is slow grows quickly with the fan-out.',
      },
      {
        claim: 'The chance of hitting a slow shard is the fan-out times the per-shard probability.',
        correction:
          'That is the union bound, which overcounts overlaps. The exact value is 1 − (1 − p)^n, which is always smaller and never exceeds 100%.',
      },
    ],
    modelAnswer:
      'A search is fast only if all fifty shards are fast, and the chance of that is 0.99 to the power of fifty, about sixty percent. So roughly forty percent of searches wait for at least one slow shard: a one-percent event per shard becomes a forty-percent event for users. That is why for fan-out I care about the tail of each shard. I would look at hedged requests after about the p95 time, returning partial results when a shard misses its deadline, and removing whatever causes the shard tail, such as GC pauses or compaction.',
    followUps: [
      {
        prompt: 'You add hedging: if a shard has not answered after its p95 time, a second request goes to another replica. Roughly how much extra load does that add, and why does it cut the tail so much?',
        difficulty: 'advanced',
        keyPoints: [
          'About 5% extra requests, since only calls slower than p95 are duplicated',
          'A call is still slow only if both copies are slow, which is far less likely when slowness is not correlated across replicas',
          'Cancel the losing request when the first answer arrives to limit the waste',
          'Hedge only idempotent reads, and stop hedging when the system is overloaded',
        ],
      },
      {
        prompt: 'When does hedging make things worse?',
        difficulty: 'expert',
        keyPoints: [
          'When slowness is caused by overload, duplicates add load exactly where capacity is missing',
          'When slowness is correlated, for example a slow query that is slow on every replica',
          'Use a hedging budget (a cap on the share of duplicated requests) and disable it on overload signals',
        ],
      },
    ],
    prerequisites: ['Latency percentiles', 'Independent probabilities'],
    versions: [],
    references: [
      {
        title: 'The Tail at Scale (Dean and Barroso, Communications of the ACM, 2013)',
        url: 'https://research.google/pubs/the-tail-at-scale/',
        kind: 'paper',
      },
    ],
    hints: ['What has to be true of all 50 shards for the search to be fast?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-estimation-008',
    tags: ['requirements', 'non-functional-requirements', 'consistency', 'interview-technique', 'scoping'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Clarifying a one-line brief before designing a loyalty-points service',
    prompt:
      'The interviewer says: "Design a loyalty-points service for a retail chain. Customers earn points when they buy in stores or online and can spend points at checkout." You have about eight minutes for requirements before you start the design.\n\nWhich questions do you ask, which answers would change your design and how, and how do you record the result so that the rest of the interview can refer to it?',
    rubric: [
      { id: 'functional', text: 'Pins down the functional scope: earning, redeeming, balance, history, and the less obvious cases such as refunds that reverse points, expiry, transfers and promotions, and says what is out of scope', weight: 2, level: 'must' },
      { id: 'scale', text: 'Asks for scale and shape of load: members, purchases per second, peak events such as holiday sales, read to write ratio, and turns them into rough numbers', weight: 2, level: 'must' },
      { id: 'consistency', text: 'Separates the operations by consistency need: spending points must never overspend the balance, while earning can be applied asynchronously within a stated delay', weight: 3, level: 'must' },
      { id: 'latency-availability', text: 'Sets latency and availability targets for redemption at the till, where a customer is waiting, separately from history and reporting', weight: 2, level: 'must' },
      { id: 'design-impact', text: 'Links each important answer to a design consequence, for example strong consistency on the balance implying a single writer per account', weight: 2, level: 'senior' },
      { id: 'money-like', text: 'Recognises that unredeemed points can be an accounting liability for the business, so they need an auditable, append-only record, reconciliation with orders, and idempotent processing of purchase events', weight: 2, level: 'senior' },
      { id: 'offline', text: 'Asks what happens when a store loses connectivity, and treats offline redemption as a product decision with a bounded risk (for example a small offline limit)', weight: 2, level: 'senior' },
      { id: 'record', text: 'Writes the requirements as a short numbered list with numbers, and refers back to them when making trade-offs later', weight: 1, level: 'senior' },
      { id: 'prioritise', text: 'Identifies the hardest requirement and spends the design time there, and negotiates requirements that are expensive and low value instead of accepting all of them', weight: 2, level: 'staff' },
      { id: 'constraints', text: 'Covers organisational and regulatory constraints: privacy of purchase history, data retention and deletion, accounting rules for the liability, and existing systems to integrate with', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Starts drawing boxes after one question',
      'Asks only about the number of users and nothing about consistency or failure behaviour',
      'Treats the points balance as a counter that can be updated from any region or cache without coordination',
      'Ignores refunds and duplicate purchase events',
      'Collects requirements but never uses them to justify a decision',
    ],
    explanation:
      'Requirements questions are worth asking only if the answer can change the design. A good way to organise them is by the decisions they drive.\n\n**Functional scope.** Earn on purchase, spend at checkout, show balance and history. Then the cases that make points behave like money: a refund reverses earned points (what if they have already been spent?), points expire, promotions multiply earning, family accounts pool points. Explicitly park what you will not design.\n\n**Scale.** For example 20 million members, 300 purchases per second on average and 3,000 at the busiest hour of a holiday sale, balance checks several times more frequent than purchases. These numbers decide whether a single relational database with replicas is enough (at these illustrative figures it probably is, subject to hardware and write pattern) and how purchase events are ingested.\n\n**Consistency.** This is the requirement that shapes the design most. A redemption must check and reduce the balance atomically, so the balance needs one authoritative writer per account: a row with a conditional update or a ledger with a balance constraint. Earning can be asynchronous: points appearing within a minute after a purchase is usually acceptable, which allows a queue between the order systems and the points service.\n\n**Latency and availability.** Redemption is in the checkout path with a customer at the till, so it needs, for example, p99 under 300 ms and 99.95% availability, and checkout must still work, without points, when the service is down. History and statements can be slower and less available.\n\n**Durability and audit.** Unredeemed points can count as a liability in the company\'s accounts (finance decides how), so every change is an append-only entry linked to the order that caused it, purchase events are processed idempotently, and a daily reconciliation compares points with orders.\n\n**Failure behaviour.** Stores lose connectivity. Allowing offline redemption risks double spending; refusing it disappoints customers. A bounded offline allowance is a typical compromise and is a product decision.\n\nWrite the results as a numbered list with numbers ("R3: redemption p99 < 300 ms, never overspends"), so that later trade-offs can cite them.',
    productionImplications:
      'Requirements that were never asked become production incidents: a refund flow that was not designed creates negative balances, a missed peak event overloads the service on the busiest sales day, and an unstated consistency requirement leads to a cache-backed balance that customers can spend twice from two tills. Writing the numbers down also gives operations its first SLOs and gives finance an agreed definition of the balance.',
    misconceptions: [
      {
        claim: 'Requirements gathering in an interview is a formality before the real design.',
        correction:
          'Interviewers at senior level and above judge it directly. The questions show whether you can find the requirement that drives the architecture, here consistency of redemption, instead of designing for generic scale.',
      },
      {
        claim: 'Every operation of the service needs the same consistency and availability.',
        correction:
          'Redemption needs atomic balance checks and high availability; earning tolerates delay; history tolerates staleness. Separating them is what makes the design both correct and affordable.',
      },
    ],
    modelAnswer:
      'I would ask questions that change the design, and write the answers down as a numbered list.\n\nFirst, scope: earning, spending, balance and history, plus refunds, expiry and promotions, because refunds that reverse already-spent points are where these systems get complicated. I would say what I am leaving out.\n\nSecond, scale: how many members, purchases per second normally and on the busiest sale day, and how often balances are checked. I would turn that into numbers, say three thousand purchases a second at peak, which suggests a well-sized relational database may be enough, which I would confirm against the write pattern.\n\nThird, and most important, consistency: a redemption must never overspend, so the balance check and the debit have to be atomic, with one authoritative place per account. Earning can lag, say points appear within a minute, which lets me take purchase events from a queue.\n\nFourth, the checkout path: a customer is waiting, so I would agree a p99 of a few hundred milliseconds and high availability, and that checkout continues without points if we are down. And I would ask about stores losing connectivity, because offline redemption is a risk decision for the business.\n\nFinally I would note that points can be an accounting liability, so every change is an auditable entry tied to an order, processed idempotently, and reconciled daily. Then I would tell the interviewer that consistency of redemption is where I want to spend most of the design time.',
    followUps: [
      {
        prompt: 'The interviewer says: "Assume whatever you want, just start designing." What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'State a small set of explicit assumptions with numbers in one minute instead of skipping them',
          'Choose assumptions that keep the interesting problem, such as atomic redemption, rather than ones that make it trivial',
          'Mark which assumptions the design is sensitive to, and revisit them when making trade-offs',
        ],
        modelAnswer:
          'I would not skip the step, I would compress it. In a minute I would write down my assumptions: twenty million members, three thousand purchases a second at peak, redemption must never overspend, earning may lag by a minute, redemption p99 under three hundred milliseconds. I would pick assumptions that keep the hard part, the atomic balance, in the problem. And I would flag the ones the design depends on, so that if the interviewer later changes one, say offline stores, I can show what changes.',
      },
      {
        prompt: 'A customer refunds a purchase whose points they have already spent. Which requirement options exist, and how does each affect the data model?',
        difficulty: 'expert',
        keyPoints: [
          'Allow a negative balance and recover it from future earning: the ledger must permit negative balances, and redemption checks must account for debt',
          'Deduct the value of the points from the refund amount: the points service must answer synchronously during the refund flow',
          'Write off the difference as a cost: needs an accounting entry and a reporting category, and is open to abuse',
          'Each choice is a business decision; the model is an append-only ledger with a reversal entry linked to the original earn entry in every case',
        ],
        modelAnswer:
          'There are three common answers, and it is a business decision, not mine. One, let the balance go negative and recover it from future earnings; then the ledger has to allow negative balances and redemption has to respect the debt. Two, reduce the cash refund by the value of the spent points; then the refund flow must call the points service synchronously and handle it being down. Three, write the difference off; that needs an accounting category and abuse monitoring. In all three I would model it the same way at the bottom: an append-only ledger where the refund creates a reversal entry linked to the original earning entry, so the history explains every balance.',
      },
    ],
    prerequisites: ['Functional and non-functional requirements', 'Strong and eventual consistency', 'Idempotent event processing'],
    versions: [],
    references: [
      {
        title: 'The Site Reliability Workbook, chapter 12: Introducing Non-Abstract Large System Design',
        url: 'https://sre.google/workbook/non-abstract-design/',
        kind: 'book',
        locator: 'Initial Requirements (requirements stated as SLOs and load); Design Process',
      },
      {
        title: 'Designing Data-Intensive Applications, first edition (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 1, Reliable, Scalable, and Maintainable Applications',
      },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['explanation', 'rubric'], by: 'second-model', limitations: 'Mostly interview guidance and judgement, not verified fact. Requirements-as-SLOs was checked in the SRE Workbook. Example figures are illustrative. The DDIA chapter reference was not re-read.', fingerprint: '23fdf7f530390eb4' },
  },
  {
    id: 'sysdesign-estimation-009',
    tags: ['counting', 'product-rule', 'short-codes', 'identifiers'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Size of a short-code space',
    prompt:
      'A link shortener identifies each link by a code of **exactly 7 characters**. Each character can be any of the 62 symbols `a-z`, `A-Z` and `0-9`, independently of the other positions, and uppercase differs from lowercase.\n\nHow many distinct codes exist? Answer in billions.',
    unit: 'billion codes',
    expected: 3521.6,
    fullWithinPct: 5,
    partialWithinFactor: 2,
    explanation:
      'The **product rule**: when a code is built by making independent choices in sequence, the number of outcomes is the product of the number of choices at each step. Each of the 7 positions has 62 choices, so the number of codes is 62^7.\n\n62^7 = 3,521,614,606,208, which is about 3,522 billion (3.5 trillion). A whiteboard estimate works too: 62^2 is about 3,800, 62^3 about 238,000, and 62^7 lands near 3.5 trillion.\n\nCommon wrong turns are adding instead of multiplying (62 × 7 = 434) and exchanging base and exponent (7^62, an astronomically large number). A code of length n over an alphabet of k symbols gives k^n codes, so each extra character multiplies the space by k. The product rule is standard mathematics; the values here were computed with Python.',
    productionImplications:
      'The size of the code space bounds how many links a shortener can ever issue, and it is the N in every collision estimate. Growing the length by one character multiplies the space by 62, which is the cheap way to buy headroom. Case-sensitive codes also matter for users: they are easy to mistype and cannot be read aloud reliably. Dropping case leaves 36 symbols, and 36^7 is about 78 billion, roughly 45 times smaller than 62^7.',
    misconceptions: [
      {
        claim: 'The number of codes is the code length times the alphabet size, 7 × 62.',
        correction: 'Each position is chosen independently, so the choices multiply. 7 × 62 counts the symbols across positions, not the codes.',
      },
      {
        claim: 'A space of several trillion codes means random codes will practically never collide.',
        correction: 'Size alone does not decide it. The chance that two of n random codes match grows with the square of n, which a separate estimate shows.',
      },
    ],
    modelAnswer:
      'It is the product rule: seven independent positions with sixty-two choices each, so sixty-two to the seventh. Sixty-two squared is about 3,800, cubed is about 238,000, and so on up to about 3.5 trillion. That is the full space, so if I need more headroom I add a character, which multiplies it by sixty-two.',
    followUps: [
      {
        prompt: 'If the first character must be a letter, how many codes are there?',
        difficulty: 'intermediate',
        keyPoints: [
          'Apply the product rule per position: 52 choices for the first, 62 for each of the other 6',
          '52 × 62^6 = 2,953,612,250,368, about 2,954 billion',
          'It is not 62^7 minus a correction: build the count position by position',
        ],
      },
      {
        prompt: 'A version 4 UUID has 122 random bits. How does the number of its values compare with the 7-character code space?',
        difficulty: 'advanced',
        keyPoints: [
          '2^122 is about 5.3 × 10^36',
          'That is about 1.5 × 10^24 times larger than 62^7, which is about 3.5 × 10^12',
          'Bits add up while the space doubles per bit: each extra base62 character adds about 6 bits',
        ],
      },
    ],
    prerequisites: ['Powers and exponents', 'Independent choices'],
    versions: [],
    references: [
      { title: 'RFC 9562: Universally Unique IDentifiers (UUIDs)', url: 'https://www.rfc-editor.org/rfc/rfc9562', kind: 'spec' },
    ],
    hints: ['How many choices does one position have, and how do independent choices combine?'],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '6ea765e3526c5480',
      limitations:
        'The product rule is standard mathematics; numbers recomputed in Python. The 122 random bits of a version 4 UUID were checked against RFC 9562. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'sysdesign-estimation-010',
    tags: ['counting', 'birthday-bound', 'collision-probability', 'identifiers', 'short-codes'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Collision chance of randomly drawn short codes',
    prompt:
      'A link shortener draws each new 7-character code uniformly at random from the 62^7 ≈ 3.52 × 10^12 possible codes (case-sensitive, letters and digits). It does **not** check whether a code already exists.\n\nAfter **100,000 links**, estimate the probability, in percent, that at least two links share a code.',
    unit: 'percent',
    expected: 0.142,
    fullWithinPct: 10,
    partialWithinFactor: 3,
    explanation:
      'This is the **birthday problem**. Among `n` values drawn uniformly at random from `N` possibilities there are about n²/2 pairs, and each pair matches with probability 1/N, so for small results\n\nP(collision) ≈ n² / (2N).\n\nHere n = 100,000 and N = 62^7 ≈ 3.52 × 10^12:\n\n- n² = 10^10\n- 2N ≈ 7.04 × 10^12\n- P ≈ 10^10 / 7.04 × 10^12 ≈ 0.00142, which is **0.142%**, about 1 in 700.\n\nThe exact value, 1 − ∏(1 − i/N), is 0.1419% (computed numerically), so the approximation is excellent here. It is valid when n is much smaller than N, so that the result is small. A better form is 1 − e^(−n²/(2N)). At 1,000,000 links the approximation gives 14.2%, while the better value is 13.2%, and beyond about n = √N (1.9 million links here) the chance climbs fast and n²/(2N) is no longer a usable probability.\n\nThe square matters: ten times as many links means a hundred times the collision probability. The birthday approximation is standard mathematics; the figures here were computed with Python.',
    productionImplications:
      'Collisions among random identifiers show up long before the space is full: the first is expected around √N draws, not N. To keep collisions negligible, choose N so that n²/(2N) is far below the tolerated probability. For 10^8 identifiers and a target of 10^-6 you need N ≥ n²/(2p) = 5 × 10^21, which is at least 73 bits. A 122-bit random UUID gives about 10^-19 at 10^9 identifiers. If the identifier must be short, do not rely on chance: enforce uniqueness with a constraint and retry on conflict, or generate codes from a counter and encode them. The unique constraint is the safety net either way.',
    misconceptions: [
      {
        claim: 'A collision is unlikely until the space is mostly used up.',
        correction: 'Collisions among random draws become likely around √N draws. Here that is under 2 million links out of 3.5 trillion codes.',
      },
      {
        claim: 'The collision probability is n / N, the chance that one new code hits an existing one.',
        correction: 'That is the chance for one new draw at the end. The chance that any pair matches adds up over all draws, which gives about n² / (2N).',
      },
    ],
    modelAnswer:
      'It is a birthday problem. There are about n squared over two pairs of links, each matching with probability one over N, so the chance is roughly n squared over two N. With a hundred thousand links that is ten to the tenth over about seven times ten to the twelfth, around 0.14 percent. That approximation holds while n is much smaller than N, and it grows with the square, so a million links is already about thirteen percent. So I would not rely on random short codes without a unique constraint and a retry.',
    followUps: [
      {
        prompt: 'About how many links can the shortener issue before the collision probability reaches 50%?',
        difficulty: 'intermediate',
        keyPoints: [
          'Solve 1 − e^(−n²/(2N)) = 0.5, so n ≈ 1.18 × √N',
          'With √N ≈ 1.88 million, that is about 2.2 million links',
          'The plain n²/(2N) formula is not valid here because the probability is not small',
        ],
      },
      {
        prompt: 'You will generate 10^12 random identifiers of 122 random bits, as in version 4 UUIDs. Is the collision probability below 10^-9?',
        difficulty: 'advanced',
        keyPoints: [
          'n²/(2N) = 10^24 / (2 × 2^122) ≈ 9.4 × 10^-14, far below 10^-9',
          'n is far smaller than N, so the approximation is valid',
          'This assumes a correct random source; keep a unique constraint as a guard against bugs and weak generators',
        ],
      },
    ],
    prerequisites: ['Probability of independent events', 'Counting pairs', 'Powers of 2 and 10'],
    versions: [],
    references: [
      { title: 'RFC 9562: Universally Unique IDentifiers (UUIDs)', url: 'https://www.rfc-editor.org/rfc/rfc9562', kind: 'spec' },
    ],
    hints: ['The birthday approximation is n² / (2N).', 'Compute n² first and divide by 2N, where N = 62^7.'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '32e7045766091fa0',
      limitations:
        'The birthday approximation is standard mathematics; the approximate and exact values were recomputed in Python. The unique-constraint advice is design judgement. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'sysdesign-estimation-011',
    tags: ['probability', 'independence', 'fan-out', 'availability', 'complement'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Page failures from a fan-out of calls',
    prompt:
      'A page request calls **20 backend services in parallel**. Each call succeeds with probability **99.9%**, independently of the others, and there are no retries. The page fails if **any** call fails.\n\nWhat percentage of page requests fail?',
    unit: 'percent',
    expected: 1.98,
    fullWithinPct: 5,
    partialWithinFactor: 2,
    explanation:
      'For independent events the probabilities multiply, so the chance that all 20 calls succeed is 0.999^20 = 0.98019. "At least one fails" is the complement: 1 - 0.98019 = 0.01981, which is **1.98%**. A quick estimate adds the failure chances, 20 x 0.1% = 2%, which slightly overstates the result because it counts requests with two failures twice.\n\nThe values were computed with Python 3.11. The calculation assumes independence. If the calls share a dependency, such as one database or one network path, failures are correlated and the real rate differs.',
    productionImplications:
      'Availability multiplies down along a chain or fan-out: twenty calls at 99.9% give a page at about 98%, which is roughly 29 minutes of failure in a day. This is why fan-out depth is a budget, why timeouts and fallbacks for non-critical calls matter, and why per-call SLOs must be much stricter than the page SLO.',
    misconceptions: [
      {
        claim: 'Twenty calls at 99.9% each give a page at 99.9%.',
        correction: 'Each extra call must also succeed, so the success probabilities multiply: 0.999^20, about 98%.',
      },
      {
        claim: 'Independence is a safe default for failures in the same system.',
        correction: 'Shared infrastructure, deployments and overload correlate failures. The product formula is an optimistic estimate when they do.',
      },
    ],
    modelAnswer:
      'If the calls fail independently, the page succeeds only when all twenty succeed, so the success probability is point nine nine nine to the twentieth, about 98 percent. The failure rate is the complement, roughly 1.98 percent. Adding twenty times 0.1 percent gives 2 percent, a good approximation for small rates. Real failures are correlated, so I would treat this as the best case.',
    followUps: [
      {
        prompt: 'The page now needs only 19 of the 20 calls to succeed. Roughly how does the failure rate change?',
        difficulty: 'advanced',
        keyPoints: [
          'The page fails when two or more calls fail, which needs two independent failures',
          'About C(20,2) x 0.001^2 = 190 x 10^-6, roughly 0.019%, about a hundred times lower',
          'This is why optional dependencies with fallbacks help so much',
        ],
      },
    ],
    prerequisites: ['Probability of independent events', 'Complement rule'],
    versions: [],
    references: [
      {
        title: 'Independence (probability theory): P(A and B) = P(A) P(B)',
        url: 'https://en.wikipedia.org/wiki/Independence_(probability_theory)',
        kind: 'article',
      },
    ],
    hints: ['What is the probability that all twenty succeed? Failure is the opposite of that.'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: '8e33ceab0f504385',
      limitations:
        '0.999^20 = 0.98019, failure 1.98% computed in Python 3.11; the 2% sum and the 29 minutes a day figure were checked. Not verified: the independence assumption is a stated premise, not a measured one.',
    },
  },
  {
    id: 'sysdesign-estimation-012',
    tags: ['recurrence', 'divide-and-conquer', 'merge', 'complexity'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Total merge cost of a recursive halving job',
    prompt:
      'A batch job processes a list of **1,024 records** recursively. To process a list of n records with n greater than 1, it splits the list into two halves of n/2 records, processes each half the same way, and then merges the two results at a cost of **n work units**. A single record costs nothing.\n\nWhat is the total number of work units, counting every merge at every level?',
    unit: 'work units',
    expected: 10240,
    fullWithinPct: 1,
    partialWithinFactor: 2,
    explanation:
      'The cost satisfies the recurrence T(1) = 0 and T(n) = 2 T(n/2) + n. Unroll it by level. The top level does one merge of size 1,024. The next level does two merges of 512, which is again 1,024 units. Each level costs n = 1,024 units in total, because the sizes add up to the whole list. The list is halved 10 times (1,024 = 2^10) until single records remain, so there are 10 levels: 10 x 1,024 = **10,240**, which is n log2 n.\n\nThe master theorem gives the same shape: a = 2, b = 2 and f(n) = n, so the work per level is constant and the total is Theta(n log n). The value was checked by evaluating the recurrence in Python 3.11.',
    productionImplications:
      'This is the cost shape of merge sort and of any split-process-merge job. Reading the recurrence off the code (number of subproblems, their size, the work to combine) tells you quickly whether a recursive design is n log n, quadratic or exponential before you run it on production-sized input.',
    misconceptions: [
      {
        claim: 'Halving the input at each step means the total work is logarithmic.',
        correction: 'The depth is logarithmic, but every level still touches all n records in the merges, so the total is n times the depth.',
      },
      {
        claim: 'Two recursive calls always make the algorithm exponential.',
        correction: 'Exponential growth comes from the subproblems staying almost as large as the problem, as in T(n) = 2 T(n - 1) + 1. Halving the size gives n log n.',
      },
    ],
    modelAnswer:
      'The recurrence is T of n equals two T of n over two plus n. Each level of the recursion merges lists that together hold all 1,024 records, so each level costs 1,024 units. Halving takes ten levels, so the total is about ten times 1,024, which is 10,240, the n log n shape of merge sort.',
    followUps: [
      {
        prompt: 'What would the total be if the merge cost were a constant 1 unit instead of n?',
        difficulty: 'advanced',
        keyPoints: [
          'T(n) = 2 T(n/2) + 1: the leaves dominate and the total is linear in n',
          'Here T(1024) = 1,023, one unit for each of the 1,023 internal merges',
        ],
      },
    ],
    prerequisites: ['Recursion', 'Logarithms'],
    versions: [],
    references: [
      {
        title: 'Master theorem (analysis of algorithms): T(n) = a T(n/b) + f(n); merge sort is Theta(n log n)',
        url: 'https://en.wikipedia.org/wiki/Master_theorem_(analysis_of_algorithms)',
        kind: 'article',
      },
    ],
    hints: ['How much merge work happens at one level of the recursion, summed over all the lists on that level?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: 'c5b82e8eae24b463',
      limitations:
        'T(1)=0, T(n)=2T(n/2)+n evaluated for n=1,024 in Python 3.11 gives 10,240. Not verified: the master-theorem remark was not checked against a source.',
    },
  },
  {
    id: 'sysdesign-estimation-013',
    tags: ['expectation', 'retries', 'geometric', 'probability'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Expected time until a flaky job succeeds',
    prompt:
      'A job is retried until it succeeds. Each attempt succeeds with probability **0.2**, independently of earlier attempts, and every attempt, failed or not, takes **3 seconds**. There is no limit on the number of attempts and no waiting between them.\n\nWhat is the **expected** total time until the first success?',
    unit: 'seconds',
    expected: 15,
    fullWithinPct: 3,
    partialWithinFactor: 2,
    explanation:
      'The number of attempts until the first success has expected value 1 / p = 1 / 0.2 = 5. Each attempt costs 3 seconds, and expectation is linear, so the expected time is 5 x 3 = **15 seconds**.\n\nThe value 1 / p can be checked directly: the expected count is the sum over i of i x p x (1 - p)^(i - 1), which equals 1 / p. A simulation of the process in Python 3.11 gave a mean close to 15 seconds. Expected value is an average over many runs, not a bound: some runs succeed on the first attempt and some take 20 attempts or more.',
    productionImplications:
      'Expected retry cost shows how a modest failure rate turns into load: at p = 0.2 every request costs five attempts on average, so a downstream system receives five times the traffic. It is also why retries need a budget, backoff and a cap, and why the tail (the 95th percentile of attempts) matters more than the mean for timeouts.',
    misconceptions: [
      {
        claim: 'With a 20% success chance, the job succeeds within 5 attempts.',
        correction: 'Five is an average. The chance of still failing after five attempts is 0.8^5, about 33%.',
      },
      {
        claim: 'Expected time is the success probability times the attempt time.',
        correction: 'The expected number of attempts is 1 / p, which is the reciprocal, not the product.',
      },
    ],
    modelAnswer:
      'Attempts until the first success follow a geometric distribution with mean one over p, which is five attempts at a success probability of 0.2. By linearity of expectation the expected time is five times three seconds, so fifteen seconds. That is a mean, not a promise: about a third of runs still need more than five attempts.',
    followUps: [
      {
        prompt: 'What is the probability that the job needs more than 10 attempts?',
        difficulty: 'advanced',
        keyPoints: [
          'It fails 10 times in a row: 0.8^10, about 10.7%',
          'The mean is 5 attempts, yet one run in ten needs more than 10, so budgets should look at the tail',
        ],
      },
    ],
    prerequisites: ['Independent events', 'Expected value'],
    versions: [],
    references: [
      {
        title: 'Expected value: definition and linearity; mean of a geometric distribution is 1/p',
        url: 'https://en.wikipedia.org/wiki/Expected_value',
        kind: 'article',
      },
    ],
    hints: ['How many attempts does it take on average if one in five succeeds?'],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: '0c597b0fc2150611',
      limitations:
        'Expected attempts 1/p = 5 checked by the exact series and a 200,000-run simulation (mean 4.99); 0.8^5 = 0.328 computed; expected time 15 s. Not verified: nothing material.',
    },
  },
  {
    id: 'sysdesign-estimation-014',
    tags: ['cost-per-request', 'capacity-estimation', 'unit-cost', 'headroom'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Compute cost of one million requests on a reserved fleet',
    prompt:
      '`report-api` runs **24 instances** around the clock. The fleet is sized for a peak of **3,000 requests per second** with one zone held in reserve, and it is not scaled down at night. Averaged over the month, it serves **1,000 requests per second**.\n\nAssume an internal rate of **0.30 currency units per instance-hour** for compute. This is a planning assumption, not a vendor price. Ignore storage, network and every other cost.\n\nWhat does the compute for **one million requests** cost, in currency units?',
    unit: 'currency units per million requests',
    expected: 2,
    fullWithinPct: 3,
    partialWithinFactor: 1.5,
    explanation:
      'A unit cost is what you pay over a period divided by the work done in the same period. You pay for every instance-hour, busy or idle, so the numerator is the whole fleet and the denominator is the **average** rate.\n\n1. Fleet cost per hour: 24 × 0.30 = 7.20.\n2. Requests per hour at the monthly average: 1,000 × 3,600 = 3,600,000, which is 3.6 million.\n3. Cost per million requests: 7.20 / 3.6 = **2.00**.\n\nThe tempting answer divides by the peak rate: 7.20 / 10.8 = 0.67. That would be the unit cost only if the fleet ran at peak all day. The difference, a factor of three, is the peak-to-average ratio (3,000 / 1,000): the price of a fleet that does not follow the daily cycle. The zone reserve is a further cost, already included in both figures because both divide the cost of all 24 instances. Neither is waste to be removed blindly, but both are numbers to argue about.\n\nThe same method gives cost per tenant or per GB stored: divide the cost of the resources the work uses by the amount of work, and weight by the resources each unit really consumes when units differ.',
    productionImplications:
      'Cost per unit of work turns infrastructure spend into a number that product and finance can compare with revenue per unit, and that you can track over time. It moves for three reasons: the price per instance-hour, the average utilisation of what you pay for (peak-to-average ratio, reserves, over-provisioning) and the resources each request consumes (code efficiency). Knowing which of the three moved tells you whether to negotiate, rightsize or optimise. Use the fully loaded fleet, including reserve capacity, or the number will look better than the bill.',
    misconceptions: [
      {
        claim: 'Cost per request should be computed at peak throughput, because that is what the fleet is sized for.',
        correction:
          'The fleet is paid for every hour, including quiet ones. Dividing by the peak rate understates the unit cost by the peak-to-average ratio.',
      },
      {
        claim: 'The reserve capacity for a zone failure should be left out of the unit cost because it is idle.',
        correction:
          'The reserve is part of what it costs to serve the traffic at the agreed reliability. Leaving it out hides the price of that reliability decision.',
      },
    ],
    modelAnswer:
      'I pay for the fleet every hour, so I divide the hourly fleet cost by the requests actually served in an hour. Twenty-four instances at 0.30 is 7.20 an hour. At an average of a thousand requests a second the fleet serves 3.6 million an hour, so one million requests cost about two units. If I had used the peak rate I would have got a third of that; the gap is the cost of running a peak-sized fleet all day, and the zone reserve is already in both numbers. That gap is what I would discuss: scaling with the daily cycle, or making each request cheaper.',
    followUps: [
      {
        prompt: 'One tenant sends 15% of the requests, but its requests use three times the CPU of an average request from the others. What share of the compute cost should be attributed to it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Weight by resource use, not by request count: 0.15 × 3 = 0.45 against 0.85 × 1 = 0.85',
          'Share = 0.45 / 1.30 ≈ 34.6%, not 15%',
          'This needs per-tenant resource measurement, for example CPU time per request tagged by tenant',
        ],
      },
      {
        prompt: 'Scaling down at night would bring the average fleet to 18 instances. What happens to the unit cost, and what must stay true for this to be safe?',
        difficulty: 'advanced',
        keyPoints: [
          '18 × 0.30 = 5.40 an hour, so 5.40 / 3.6 = 1.50 per million, 25% lower',
          'The zone reserve must still exist at every hour for the load of that hour: scale down to the night peak plus reserve, not to the night average',
          'Scaling up for the morning ramp must start early enough; start-up and warm-up take minutes',
          'The floor must survive the loss of a zone without waiting for the autoscaler',
        ],
      },
    ],
    prerequisites: ['Peak versus average load', 'Zone reserve capacity'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 1: Introduction (demand forecasting, provisioning, efficiency and performance)',
        url: 'https://sre.google/sre-book/introduction/',
        kind: 'book',
      },
    ],
    hints: ['You pay for the fleet in every hour. How many requests does it serve in an average hour?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      limitations: 'An independent model re-ran capacity_queueing.py and its own Erlang C (M/M/c) calculation, and checked Little\'s law, Kingman and Allen-Cunneen against fetched references; findings applied and re-reviewed. Queueing models are approximations, prices are invented planning assumptions. No human expert review.',
      fingerprint: 'bf2a914cd5cf18a2',
    },
  },
  {
    id: 'sysdesign-estimation-015',
    tags: ['capacity-planning', 'cost-per-request', 'headroom', 'optimisation', 'forecasting'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Scale out, optimise or cut the reserve for next year\'s growth',
    prompt:
      '`search-api` serves a peak of **5,400 requests per second** today on **36 instances**, spread evenly over **3 zones**. Load tests show that one instance sustains **300 requests per second** at the p99 latency target. The team\'s rule: after losing one whole zone at peak, surviving instances run at no more than **75%** of that tested figure. The product forecast is **40% growth** in peak traffic over the next year.\n\nThree proposals are on the table:\n\n1. Scale out and keep the rule.\n2. Spend about **two engineer-months** on a change that profiling suggests will cut CPU per request by **30%**, then size with the same rule.\n3. Keep the code as it is, drop the zone rule, and run enough instances for the peak plus **one spare instance** (N+1).\n\nFor planning, assume **0.40 per instance-hour** (730 hours a month) and **20,000 per engineer-month**. Both are assumed internal figures, not quotes.\n\nCompare the options on cost and on risk, say which inputs are assumptions and how sensitive your answer is to them, and make a recommendation.',
    rubric: [
      { id: 'fleet-sizes', text: 'Sizes each option with visible steps: next-year peak 7,560 requests per second; option 1 needs 34 surviving instances, 17 per zone, 51 in total; option 2 needs about 36; option 3 needs 35', weight: 3, level: 'must' },
      { id: 'cost-breakeven', text: 'Converts the difference into money: 15 instances avoided by option 2 is about 4,380 a month, so 40,000 of engineering breaks even after about 9 months of running, if the gain is real', weight: 3, level: 'must' },
      { id: 'n-plus-one-risk', text: 'Shows that option 3 does not survive a zone loss: losing a zone of 12 leaves 23 instances at about 329 requests per second each, above the tested 300, so the p99 target breaks and overload can cascade', weight: 3, level: 'must' },
      { id: 'assumptions', text: 'Names the assumptions: the growth forecast, the 30% CPU saving, that throughput scales with CPU per request only if the service is CPU-bound, that the tested 300 still holds, and that the prices are internal planning figures', weight: 2, level: 'must' },
      { id: 'sensitivity', text: 'Tests sensitivity: with only a 15% saving option 2 needs 45 instances and breaks even after about 23 months; a forecast that is 10 points off moves the fleet by several instances', weight: 2, level: 'senior' },
      { id: 'sequencing', text: 'Plans the sequence: the optimisation is not yet shipped, so capacity is added in steps as traffic grows and released after the gain is measured with a load test; does not rely on autoscaling during a zone loss', weight: 2, level: 'senior' },
      { id: 'queueing', text: 'Explains the latency side of utilisation: option 3 runs at about 72% in normal operation against 49% for option 1, and waiting time grows non-linearly, so the tested figure must come from measurement, not a queueing formula', weight: 2, level: 'senior' },
      { id: 'beyond-compute', text: 'Looks beyond this fleet: dependencies such as the database must carry the same growth and failover load, the engineers have other uses (opportunity cost), and cost per request is tracked so the decision can be revisited', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Treats the 50% normal-operation utilisation as waste without mentioning the zone-loss requirement it pays for',
      'Assumes a 30% CPU cut gives exactly 30% more throughput, or any gain at all, without measuring',
      'Presents the assumed prices or a queueing-model output as facts',
      'Counts the engineering cost but not the risk that the optimisation slips past the growth',
      'Relies on autoscaling to replace a lost zone during the incident',
    ],
    explanation:
      'The decision has a numeric core and a judgement around it. Size every option against the same requirement first, then compare cost, then risk.\n\n**Next year\'s peak.** 5,400 × 1.4 = 7,560 requests per second. Today\'s 36 instances carry exactly 5,400 within the rule (24 survivors × 225), so any growth needs either more instances or cheaper requests.\n\n**Option 1, scale out.** Usable capacity per instance is 300 × 0.75 = 225. After a zone loss 7,560 / 225 = 33.6, so 34 survivors, 17 per surviving zone, and 17 × 3 = **51 instances**. That is 15 more than today, 15 × 0.40 × 730 = about 4,380 a month. In normal operation the fleet runs at 7,560 / (51 × 300) ≈ 49%.\n\n**Option 2, optimise.** If the service is CPU-bound, cutting CPU per request by 30% raises throughput per instance by 1 / 0.7, to about 429, not by 30%. Usable is about 321, survivors 7,560 / 321 = 23.5, so 24, 12 per zone, **36 instances**, no change from today. Avoiding 15 instances saves about 4,380 a month, so 2 × 20,000 = 40,000 breaks even after about **9 months**. If the saving is only 15%, the fleet is 45 and break-even moves to about 23 months. If the service is limited by something else, such as a connection pool or a dependency, the CPU saving may buy no throughput at all.\n\n**Option 3, N+1.** 7,560 / 225 = 33.6, so 34 plus one spare, **35 instances**, about 16 fewer than option 1. But 35 over three zones is 12, 12 and 11. Losing a zone of 12 leaves 23 instances at 7,560 / 23 ≈ 329 requests per second, above the tested 300. N+1 protects against one instance failing, not against a zone. It also runs at about 72% in normal operation, where queueing delay is already well up the curve.\n\n**A sound recommendation.** Do option 2, because it pays for itself within a year at the assumed figures and the saving compounds as traffic grows, but do not bet the peak on unshipped work: add instances in steps as traffic grows, as in option 1, and remove them once a load test confirms the new per-instance figure. Reject option 3 unless the business explicitly accepts degraded service, with load shedding, during a zone loss. Every number here rests on stated assumptions: the forecast, the saving, the tested capacity and the prices; the conclusion should be revisited when any of them moves.',
    productionImplications:
      'Capacity decisions are cost decisions with a reliability requirement attached. Writing them as "survives the loss of a zone at the forecast peak within the latency target, at this cost per month" makes the trade explicit and lets product and finance take part. Track cost per request and per-instance capacity over time: a code change that slows requests by 10% is a 10% budget increase. Optimisation work competes with features for engineers, so its case is a break-even with a confidence level, not a certainty, and the gain must be confirmed by a load test before capacity is released.',
    misconceptions: [
      {
        claim: 'N+1 instances give the same protection as a zone reserve, at a lower price.',
        correction:
          'N+1 covers the loss of one instance. A zone holds a third of a three-zone fleet, so surviving it needs Z / (Z − 1) of the post-failure requirement for Z zones, 3/2 for three zones, which is far more than one spare.',
      },
      {
        claim: 'Optimising the code is always cheaper than buying capacity, because instances cost money every month.',
        correction:
          'Engineering time costs money too and has other uses. The saving depends on the gain being real and on the service being limited by what was optimised. Compare a break-even, with its sensitivity, against scaling out.',
      },
    ],
    modelAnswer:
      'I would size all three against the same rule first. Next year\'s peak is about 7,560 a second. Scaling out needs 34 instances alive after a zone loss, so 17 per zone and 51 in total, fifteen more than today, roughly 4,400 a month at our planning rate. The optimisation, if the service is CPU-bound, lifts an instance from 300 to about 430 a second, which keeps us at 36 instances; at 40,000 of engineering that pays back in about nine months, or about two years if we only get half the saving. N+1 looks cheapest at 35, but losing a zone leaves 23 instances at about 330 a second each, above what we tested, so it does not meet the requirement. I would recommend the optimisation, add capacity in steps meanwhile because the gain is not shipped yet, and give the instances back only after a load test confirms the new figure. I would also say plainly that the forecast, the 30% and the prices are assumptions, and check that the database can take the growth.',
    followUps: [
      {
        prompt: 'The optimisation ships and a load test shows a 15% CPU saving, not 30%. What do you tell the team, and does the decision change?',
        difficulty: 'advanced',
        keyPoints: [
          'Per-instance capacity becomes 300 / 0.85 ≈ 353, usable about 265; 29 survivors, 15 per zone, 45 instances',
          'It avoids 6 instances, about 1,750 a month; break-even moves from about 9 to about 23 months',
          'The work is done, so its cost is sunk; the question now is only what to do next',
          'Size the fleet from the measured figure, not the hoped-for one',
        ],
        modelAnswer:
          'The engineering cost is spent, so I would not re-argue it; I would size from the measurement. With 15%, an instance carries about 353 a second, so we need 45 instances instead of 51, a saving of six, about 1,750 a month, which pays back in about two years rather than nine months. I would report that plainly, update the capacity plan to 45, and use what we learnt to judge the next optimisation proposal: we were twice as optimistic as reality.',
      },
      {
        prompt: 'A product manager asks why the company pays for machines that run at half load. How do you explain it in a minute?',
        difficulty: 'advanced',
        keyPoints: [
          'The spare half is the price of surviving the loss of a whole zone at the busiest hour without users noticing',
          'Latency grows steeply as machines approach full load, so running them hotter makes every request slower at peak',
          'Offer the trade as a choice with numbers: what dropping the reserve saves per month and what a zone outage would then look like',
          'Point to the levers that cut cost without cutting the reserve: cheaper requests, more zones, scaling with the daily cycle',
        ],
        modelAnswer:
          'I would say the spare half is insurance we have chosen: if one of our three data centres goes down at the busiest hour, the other two take its traffic and customers do not notice. Running machines hotter also makes every request slower at peak, because waiting time rises steeply near full load. If we want to save that money, I can show what it buys back, about 4,700 a month in this plan, and what a zone outage would then look like, so we can decide together. Meanwhile the cheaper levers are making each request cheaper and scaling down when traffic is low.',
      },
    ],
    prerequisites: ['Zone reserve capacity', 'Utilisation and queueing delay', 'Cost per unit of work'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 1: Introduction (demand forecasting and capacity planning, provisioning, efficiency)',
        url: 'https://sre.google/sre-book/introduction/',
        kind: 'book',
      },
      {
        title: 'Site Reliability Engineering, chapter 18: Software Engineering in SRE (intent-based capacity planning, N + 2 redundancy)',
        url: 'https://sre.google/sre-book/software-engineering-in-sre/',
        kind: 'book',
      },
      {
        title: 'AWS Builders\' Library: Static stability using Availability Zones',
        url: 'https://aws.amazon.com/builders-library/static-stability-using-availability-zones/',
        kind: 'article',
      },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'An independent model re-ran capacity_queueing.py and its own Erlang C (M/M/c) calculation, and checked Little\'s law, Kingman and Allen-Cunneen against fetched references; findings applied and re-reviewed. Queueing models are approximations, prices are invented planning assumptions. No human expert review.',
      fingerprint: '285238981418b3b9',
    },
  },
  {
    id: 'sysdesign-estimation-016',
    tags: ['queueing', 'utilisation', 'variability', 'tail-latency', 'autoscaling'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Raising the autoscaling target on a service with a mixed workload',
    prompt:
      '`catalog-api` autoscales to keep average CPU at **50%**. To save money, a proposal raises the target to **80%**, which would run 37.5% fewer instances at the same traffic.\n\nEach instance has **8 worker threads** sharing one queue. Of the requests, **95% are lookups** taking about **5 ms**, and **5% are searches** taking about **200 ms**; within each kind the time is nearly constant, and all of it is CPU work. Both kinds use the same pool. A few batch clients send their requests in bursts at the start of each minute. The latency SLO is on the **p99 of lookups**.\n\nPredict what the change does to waiting time and to the lookup p99, and say which modelling assumptions your prediction rests on. Explain how the request mix and the bursts change the picture, and say what you would do before approving, or instead of approving, the proposal.',
    rubric: [
      { id: 'curve', text: 'Explains that waiting grows non-linearly with utilisation: in the M/M/1 shape the response time goes from 2 to 5 service times between 50% and 80%, and the wait term ρ / (1 − ρ) goes from 1 to 4, so 30 points of utilisation cost far more than 30% of latency', weight: 3, level: 'must' },
      { id: 'assumptions', text: 'States the model assumptions (Poisson arrivals, exponential service times, first come first served, unlimited queue, steady load, and CPU utilisation equal to worker utilisation because requests are CPU-bound) and says that the model gives the shape of the curve, not the service\'s real p99', weight: 3, level: 'must' },
      { id: 'variability', text: 'Recognises that the mix makes service times highly variable (mean about 14.75 ms, coefficient of variation about 2.9 with constant times per kind, higher if each kind also varies), so Kingman or Allen–Cunneen predicts several times more waiting than the exponential model at the same utilisation, and bursty arrivals add to it', weight: 3, level: 'must' },
      { id: 'measure', text: 'Requires a load test with the real mix and burst pattern that plots lookup p99 against throughput, and sets the target from that curve rather than from a formula or average CPU', weight: 2, level: 'must' },
      { id: 'head-of-line', text: 'Identifies head-of-line blocking: lookups queue behind 200 ms searches when all workers are busy, so lookup p99 suffers most; proposes separating the classes (own pool or queue, concurrency limit for searches)', weight: 2, level: 'senior' },
      { id: 'signal', text: 'Points out that a per-minute or longer CPU average hides the bursts at the start of each minute, and suggests scaling or alerting on queue depth, pool wait or concurrency measured at short intervals', weight: 2, level: 'senior' },
      { id: 'trade', text: 'Frames the decision as a trade with numbers: the instance saving against the measured p99 increase, keeps failover headroom in the plan, and offers intermediate options such as a 65% target after the classes are separated', weight: 2, level: 'senior' },
      { id: 'policy', text: 'Turns it into a policy: utilisation targets per service derived from SLOs and load tests, revisited when the request mix changes, rather than one fleet-wide CPU number', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Assumes latency rises in proportion to utilisation, so 80% is "only 60% more"',
      'Presents an M/M/1 or M/M/c figure as the service\'s actual p99',
      'Ignores the request mix and treats every request as costing the same',
      'Approves the change because average CPU still has 20 points of headroom',
      'Forgets that the remaining headroom also has to absorb instance or zone failures',
    ],
    explanation:
      'Answer in three layers: the shape the theory predicts, the assumptions behind it, and what the real workload does to it.\n\n**The curve.** Under the simplest model, M/M/1, the mean response time is S / (1 − ρ): two service times at 50%, five at 80%. The waiting part grows like ρ / (1 − ρ), from 1 to 4. With 8 workers sharing a queue (M/M/8) waiting starts later but rises even more steeply near the top: in a model run with exponential service of the same mean, the mean wait goes from 0.2 ms to 4.2 ms.\n\n**The assumptions.** Poisson arrivals, exponentially distributed and independent service times, first come first served, an unlimited queue and steady load. Reading the autoscaler\'s CPU target as worker utilisation also assumes the requests are CPU-bound; a request that waits on I/O holds a worker at low CPU. None holds exactly here, so these numbers are a statement about shape.\n\n**Variability.** The mix is far more variable than exponential. The mean service time is 0.95 × 5 + 0.05 × 200 = 14.75 ms, and with constant times per kind the coefficient of variation is about 2.9 (squared about 8.3, against 1 for exponential; if each kind were itself exponential it would be about 4.2). Kingman\'s approximation for one server, and its multi-server form by Allen and Cunneen, scale the waiting time by (c_a² + c_s²) / 2, here about 4.6 even with Poisson arrivals. Two-moment approximations are rough for strongly bimodal mixes (Gupta, Harchol-Balter, Dai and Zwart, 2009); here it overestimates the simulated wait at 50% by about 40%, so treat the factor as a warning, not a forecast. A seeded simulation of this mix on 8 workers (Poisson arrivals, recorded in the repository\'s verification notes) gave a mean wait of 0.7 ms at 50% and 17.9 ms at 80%, and a **lookup p99 of about 26 ms at 50% and about 174 ms at 80%**. The bursts at the start of each minute raise c_a and make it worse, and a CPU average over a minute or more does not show them.\n\n**Why lookups suffer.** When all 8 workers are busy, a 5 ms lookup waits behind whatever is running, and a 200 ms search holds a worker 40 times longer. This head-of-line blocking is the main driver of the lookup tail.\n\n**What to do.** Do not approve on the formula. Load-test with the real mix and bursts, plot lookup p99 against throughput, and pick the target from the curve and the SLO, keeping the headroom that failover needs. Cheaper ways to raise utilisation safely: give searches their own pool or a concurrency limit, smooth or rate-limit the batch bursts, and scale on queue depth or pool wait instead of average CPU.',
    productionImplications:
      'Utilisation targets are latency decisions. The same 80% can be harmless for a homogeneous workload and ruinous for a mixed one, so a fleet-wide CPU target is too blunt. Mixed workloads benefit from isolation (separate pools, queues or services for slow requests) before any packing. Autoscalers that read one- or five-minute averages react to bursts after the queue has formed; queue depth, pool wait time or in-flight requests measured at second resolution track what the tail sees.',
    misconceptions: [
      {
        claim: 'If average CPU is 80%, there is still 20% headroom, so latency is mostly unaffected.',
        correction:
          'Waiting grows non-linearly, and an average over minutes hides seconds at 100%. With variable requests most of the latency budget can be gone well before CPU is saturated.',
      },
      {
        claim: 'Queueing formulas give the latency a service will have at a given utilisation.',
        correction:
          'They give the shape under stated assumptions. Real arrival patterns, request mixes, timeouts and retries change the numbers; the target comes from a load test.',
      },
      {
        claim: 'Only the average service time matters for queueing.',
        correction:
          'Variability matters as much: at the same mean and utilisation, a workload with a squared coefficient of variation of 8 waits several times longer than an exponential one.',
      },
    ],
    modelAnswer:
      'I would expect the change to hurt the lookup tail much more than the 30 extra points suggest. Even in the simplest model, M/M/1, response time goes from two to five service times between 50 and 80 percent, because waiting grows like rho over one minus rho. That model assumes random arrivals, exponential service times, first-come-first-served and a steady load, so I use it for the shape only. Here the real workload is worse than the model: one request in twenty takes forty times longer than the rest, which gives a coefficient of variation around three, and Kingman\'s approximation says that multiplies waiting by about four and a half; the bursts every minute add more. Lookups queue behind searches, so their p99 is what breaks; a simulation of this mix put it around 26 milliseconds at 50 percent and about 170 at 80. Before approving, I would load-test with the real mix and bursts and plot lookup p99 against throughput. To save money safely, I would first give searches their own pool or a concurrency limit, smooth the batch bursts and scale on queue depth rather than CPU, and then raise the target as far as the measured curve allows while keeping failover headroom.',
    followUps: [
      {
        prompt: 'The team moves searches to a separate pool of 2 workers per instance and keeps 6 for lookups. What happens to the lookup tail, and what new risk appears?',
        difficulty: 'advanced',
        keyPoints: [
          'Lookups no longer queue behind 200 ms searches, so their service-time variability is low and their tail drops sharply',
          'Searches now have only 2 workers each; their queue can grow, so they need their own limit, timeout and capacity plan',
          'Partitioned pools lose some pooling benefit: idle search workers cannot help lookups, so per-class utilisation targets must be set',
          'Verify with a load test; the split ratio follows from the CPU time each class consumes, not from request counts',
        ],
        modelAnswer:
          'Lookups stop waiting behind searches, so their service times become nearly uniform and their tail should fall sharply, which is the point. The cost is that searches now compete for two workers per instance, so their queue can grow during bursts; they need their own concurrency limit, a timeout and an SLO of their own. I also lose some pooling, because an idle search worker cannot help a lookup. I would size the split from the CPU time each class uses and confirm it under load.',
      },
      {
        prompt: 'Which signal would you autoscale on instead of average CPU, and why?',
        difficulty: 'advanced',
        keyPoints: [
          'A signal that saturates first and reacts on the timescale of the queue: queue depth, worker-pool wait time or in-flight requests per instance',
          'Measured at seconds, not minutes, so bursts are visible',
          'Keep a CPU or cost guard rail, and a minimum fleet for failover that the autoscaler cannot go below',
          'Autoscaling follows demand over minutes; it does not replace headroom for bursts shorter than its reaction time',
        ],
        modelAnswer:
          'I would scale on something that reflects queueing directly, such as worker-pool wait time or in-flight requests per instance, sampled every few seconds, because that rises when the lookup tail does and shows the bursts that CPU averages hide. I would keep a minimum fleet sized for failover, and remember that the autoscaler reacts over minutes, so bursts shorter than that still need standing headroom or smoothing at the source.',
      },
    ],
    prerequisites: ['Utilisation and queueing delay', 'Percentile latency', 'Thread pools'],
    versions: [],
    references: [
      {
        title: 'Kingman\'s formula (approximation for the mean waiting time in a G/G/1 queue)',
        url: 'https://en.wikipedia.org/wiki/Kingman%27s_formula',
        kind: 'article',
      },
      {
        title: 'M/G/k queue (two-moment approximation of the mean wait and its limits)',
        url: 'https://en.wikipedia.org/wiki/M/G/k_queue',
        kind: 'article',
      },
      {
        title: 'M/M/1 queue (assumptions, mean and distribution of response time)',
        url: 'https://en.wikipedia.org/wiki/M/M/1_queue',
        kind: 'article',
      },
      {
        title: 'Performance Modeling and Design of Computer Systems (Harchol-Balter)',
        kind: 'book',
        locator: 'Part IV (M/M/1 and M/M/k server farms)',
      },
      {
        title: 'The Tail at Scale (Dean and Barroso, Communications of the ACM, 2013)',
        url: 'https://research.google/pubs/the-tail-at-scale/',
        kind: 'paper',
      },
    ],
    estimatedSeconds: 540,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'An independent model re-ran capacity_queueing.py and its own Erlang C (M/M/c) calculation, and checked Little\'s law, Kingman and Allen-Cunneen against fetched references; findings applied and re-reviewed. Queueing models are approximations, prices are invented planning assumptions. No human expert review.',
      fingerprint: '6e05c69fe36ec45f',
    },
  },
  {
    id: 'sysdesign-estimation-017',
    tags: [
      'estimation',
      'assumptions',
      'sensitivity',
      'capacity-planning',
      'benchmark',
    ],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'An estimate that says which assumption matters',
    prompt: 'Gullwing Lockers, a fictional parcel-locker network, has 4,000 lockers. Each locker sends a status heartbeat every 30 seconds (about 200 bytes). About 250,000 parcels pass through the network a day, and each parcel produces about 6 events (about 1 KB each): dropped off, notified, reminded, collected and so on. The product team wants to keep **everything** for two years and serve the last 30 days quickly.\n\nThe team asks you for a capacity estimate before choosing a database. Give the write rate (average and peak), the storage after two years with replication, and whether one primary can take the writes. State every assumption, say which assumption the result is most sensitive to, and say what a benchmark must confirm before anyone buys hardware.',
    rubric: [
      {
        id: 'assumptions',
        text: 'States assumptions explicitly with numbers, including the peak-hour share of parcel events, replication factor and index overhead, rather than hiding them in the arithmetic',
        weight: 3,
        level: 'must',
      },
      {
        id: 'rates',
        text: 'Computes average rates correctly: about 133 heartbeats per second (4,000 / 30) and about 17 parcel events per second (1.5 million a day)',
        weight: 2,
        level: 'must',
      },
      {
        id: 'peak',
        text: 'Derives a peak from a stated assumption (for example 15% of parcel events in the busiest hour gives about 63 per second, so about 200 writes per second in total) instead of using the average',
        weight: 3,
        level: 'must',
      },
      {
        id: 'storage',
        text: 'Computes storage: about 2.3 GB a day of heartbeats and 1.5 GB of events, about 2.8 TB over two years, times the stated replication factor (about 8.3 TB with three copies), before index overhead',
        weight: 2,
        level: 'must',
      },
      {
        id: 'sensitivity',
        text: 'Identifies the dominant assumption (the heartbeat interval and the decision to store every heartbeat drive most of the rows and over half the bytes) and shows how the result changes if it changes',
        weight: 3,
        level: 'senior',
      },
      {
        id: 'challenge',
        text: 'Questions the requirement: storing only state changes and the latest heartbeat would cut the heartbeat volume by orders of magnitude',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'benchmark',
        text: 'Says what a benchmark must confirm: sustained write rate with the real indexes and batch sizes, query latency over 30 days of data, and behaviour while a replica rebuilds, with headroom over the estimated peak',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Gives a single number without assumptions',
      'Sizes for the average rate',
      'Forgets replication or index overhead',
      'Treats the estimate as a substitute for measurement',
    ],
    explanation: '**Rates.** 4,000 lockers each sending one heartbeat every 30 seconds give 4,000 / 30 ≈ 133 heartbeats per second, steady day and night. 250,000 parcels × 6 events = 1.5 million parcel events a day, about 17 per second on average. Parcel events are not uniform: assuming the busiest hour carries 15% of them gives 225,000 / 3,600 ≈ 63 per second. The peak write rate is therefore about 133 + 63 ≈ 200 per second.\n\n**Storage.** Heartbeats: 133.3 × 86,400 ≈ 11.5 million a day × 200 bytes ≈ 2.3 GB a day. Parcel events: 1.5 million × 1 KB ≈ 1.5 GB a day. Total about 3.8 GB a day, about 2.8 TB over 730 days, about 8.3 TB with three copies, before indexes, which can add a substantial fraction.\n\n**Sensitivity.** Heartbeats are about 88% of the rows and over half the bytes, and their rate is fixed by one setting. If the interval drops to 10 seconds, heartbeat storage triples. If only state changes and the latest heartbeat are stored, heartbeat storage almost disappears. That is the assumption to challenge before choosing a database: 200 writes per second is easy for one relational primary; about 8 billion heartbeat rows over two years, roughly 3.7 TB per copy with indexes, is feasible with time-based partitioning but is what the benchmark must stress. The requirement to keep every heartbeat is what makes the data large.\n\n**Benchmark.** An estimate tells you which order of magnitude to test. A benchmark with the real schema, indexes and batch sizes confirms the sustained write rate with headroom (for example twice the estimated peak), the latency of 30-day queries, and what happens while a replica rebuilds.',
    productionImplications: 'Capacity estimates go wrong through hidden assumptions far more often than through arithmetic. Writing them down, with the one that dominates highlighted, lets the product owner change a requirement instead of the team buying hardware for it.',
    misconceptions: [
      {
        claim: 'A capacity estimate should be as precise as possible.',
        correction: 'It should be explicit, not precise. Its value is in showing the order of magnitude and which assumption drives it, so that the right thing is measured or challenged.',
      },
    ],
    modelAnswer: 'Assumptions: heartbeats are uniform; parcel events have 15% of the day in the busiest hour; three copies of the data; indexes add roughly a third on top.\n\nAverage rates: 4,000 / 30 ≈ 133 heartbeats per second and 1.5 million / 86,400 ≈ 17 parcel events per second. Peak: 15% of 1.5 million in one hour is about 63 events per second, so about 200 writes per second in total.\n\nStorage: about 11.5 million heartbeats a day at 200 bytes is 2.3 GB, plus 1.5 GB of parcel events, so 3.8 GB a day, about 2.8 TB over two years, about 8.3 TB across three copies, and roughly 11 TB with indexes.\n\nThe result is most sensitive to the heartbeat interval and the decision to keep every heartbeat: they are nearly nine in ten rows and over half the bytes. At a 10-second interval heartbeat storage triples; storing only state changes and the latest status removes most of it. I would raise that with the product team before choosing anything. Two hundred writes per second fits one relational primary comfortably; about 8 billion heartbeat rows over two years, not the write rate, are what the benchmark must stress. Before buying hardware, a benchmark with the real schema and indexes must show at least twice the peak write rate sustained, 30-day queries within their latency target, and acceptable behaviour while a replica rebuilds.',
    followUps: [
      {
        prompt: 'The product team says heartbeats must be kept because support uses them to prove a locker was online. What do you propose?',
        difficulty: 'advanced',
        keyPoints: [
          'Find the actual question support asks: was the locker online during a given interval',
          'Store online and offline intervals (state changes) instead of every heartbeat',
          'Keep raw heartbeats for a short window, such as 7 days, for debugging',
          'Show the storage difference with the same estimate',
        ],
        modelAnswer: 'I would ask what support needs to prove: whether a locker was online during a given interval. Storing online and offline intervals, derived from heartbeats as state changes, answers that exactly and needs a few rows per locker per day instead of 2,880. Raw heartbeats can be kept for a short window, such as seven days, for debugging. Re-running the estimate shows heartbeat storage falling from about 2.3 GB a day kept for two years to a few megabytes a day, plus about 16 GB of raw heartbeats in the rolling seven-day window.',
      },
    ],
    prerequisites: [
      'Requests per second from daily volume',
      'Replication',
    ],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications (1st edition)',
        kind: 'book',
        locator: 'Chapter 1 (describing load) and Chapter 6 (partitioning)',
      },
      {
        title: 'Google, Site Reliability Engineering',
        url: 'https://sre.google/sre-book/table-of-contents/',
        kind: 'book',
        locator: 'Chapter 18 (intent-based capacity planning with Auxon)',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: 'd9e73f532ea33dc5',
      limitations:
        "Part 7A. Second-model review, two rounds; arithmetic recomputed in Python; claims checked against RFC 9110, 9457, 6585, the IETF idempotency-key draft, the Google SRE book and the OWASP threat modelling cheat sheet (from model knowledge where not fetched). Findings applied, the last verbatim. Design choices are judgement. No human review.",
    },
  },
])
