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
])
