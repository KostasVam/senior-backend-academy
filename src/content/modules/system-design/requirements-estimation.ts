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
          'In general the overhead is N / (N − 1) for N zones',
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
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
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
])
