import { defineQuestions } from '@/content/define'

export default defineQuestions('sre', 'incident-recovery', [
  {
    id: 'sre-incidents-001',
    tags: ['incident-response', 'incident-commander', 'mitigation', 'postmortem'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'First actions when a page turns into an incident',
    prompt:
      'You are on call for `checkout-api`. A page arrives: the checkout error rate is elevated. A release went out 25 minutes ago, but nobody knows yet whether it is related. Three colleagues have already joined the channel and two of them are about to try different changes in production.\n\nPut the actions in the order a well-run response follows.',
    items: [
      {
        id: 'triage',
        text: 'Acknowledge the page and check the user-facing dashboards: is the impact real, and how wide is it?',
      },
      {
        id: 'declare',
        text: 'Declare an incident and name one incident commander, so that a single person decides and nobody makes uncoordinated changes; post a first status update.',
      },
      {
        id: 'mitigate',
        text: 'Apply the fastest safe mitigation, here rolling back the recent release, without waiting for an explanation of the failure.',
      },
      {
        id: 'verify',
        text: 'Confirm on the user-facing SLIs that the error rate has returned to normal and stays there.',
      },
      {
        id: 'root-cause',
        text: 'Investigate why the release failed, using the rolled-back build, logs and metrics from the incident window.',
      },
      {
        id: 'postmortem',
        text: 'Write and review a blameless postmortem with owned, dated action items.',
      },
    ],
    order: ['triage', 'declare', 'mitigate', 'verify', 'root-cause', 'postmortem'],
    explanation:
      'The order follows one principle: **restore service first, understand it afterwards**, and keep the response coordinated while doing so.\n\n1. **Triage.** A page is a claim. A quick look at user-facing signals establishes whether users are affected and how badly, which decides everything that follows, including whether this is an incident at all.\n2. **Declare and assign command.** With several people about to act independently, the largest immediate risk is uncoordinated change. One incident commander decides, others take operations and communication. Declaring early is cheap; declaring late costs minutes of confusion.\n3. **Mitigate.** A rollback of a recent release is fast, well understood and reversible. It does not need proof that the release is the cause: if it does not help, that is information too. Waiting for a diagnosis while users fail is the classic mistake.\n4. **Verify.** A mitigation is a hypothesis until the user-facing SLIs confirm it. Without this step teams stand down while the problem continues.\n5. **Root cause.** Only now is there time for careful analysis, and the rolled-back build and the incident-window telemetry are the evidence.\n6. **Postmortem.** It needs the root cause analysis as input and turns it into changes: detection, mitigation speed, prevention.\n\nOne refinement for real incidents: if evidence would be destroyed by the mitigation (a heap dump before a restart, for example), capture it only when that takes seconds.',
    productionImplications:
      'Time to mitigate, not time to root cause, determines how much error budget an incident consumes. Systems should therefore be built so that generic mitigations exist and are rehearsed: one-step rollback, feature flags, traffic shifting, capacity increase. Roles matter as much as tools: without a named incident commander, engineers debug in parallel, change things without telling each other and nobody informs stakeholders. Practise the roles in drills so that the first real use is not during a severe outage.',
    misconceptions: [
      {
        claim: 'You should not roll back until you know the release caused the problem.',
        correction:
          'A recent change is the most likely cause and a rollback is cheap and reversible. Acting on correlation is right during mitigation; proof belongs to the analysis afterwards.',
      },
      {
        claim: 'The most senior engineer present should debug, and that is what leading an incident means.',
        correction:
          'The incident commander coordinates, delegates and decides. A commander who is deep in a terminal has stopped commanding.',
      },
      {
        claim: 'The incident is over when the mitigation has been applied.',
        correction: 'It is over when user-facing signals confirm recovery and remain healthy.',
      },
    ],
    modelAnswer:
      'I acknowledge the page and look at the user-facing dashboards first, to see whether the impact is real and how wide. Since several people are already about to change things, I declare an incident and make sure there is exactly one incident commander, and a first status update goes out. Then mitigation before diagnosis: a release went out twenty-five minutes ago, so I roll it back without waiting to prove it is the cause, because that is fast and reversible. I verify recovery on the SLIs, not on the absence of complaints. Only after that do we do root cause analysis with the build and the telemetry from the incident, and that feeds a blameless postmortem with owned action items.',
    followUps: [
      {
        prompt: 'The rollback does not bring the error rate down. What do you do next?',
        difficulty: 'intermediate',
        keyPoints: [
          'Treat it as evidence: the release is less likely to be the cause, but check that the rollback really completed',
          'Look for other recent changes: configuration, feature flags, infrastructure, dependencies, traffic shape',
          'Try the next generic mitigation: shift traffic, add capacity, disable a non-essential feature, shed load',
          'Keep communicating at fixed intervals and escalate early if the scope grows',
        ],
      },
      {
        prompt: 'What makes the postmortem for this incident blameless and useful, rather than a formality?',
        difficulty: 'advanced',
        keyPoints: [
          'It describes what people knew and why their actions made sense at the time, without naming culprits',
          'It asks how the system allowed the failure: missing canary, slow detection, hard rollback',
          'It has a timeline with evidence, quantified impact, and what went well',
          'Action items are specific, owned, dated and tracked; "be more careful" is not an action',
          'It is reviewed and shared so other teams learn from it',
        ],
      },
    ],
    prerequisites: ['On-call basics', 'Deployment rollback'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 14: Managing Incidents',
        url: 'https://sre.google/sre-book/managing-incidents/',
        kind: 'book',
      },
      {
        title: 'The Site Reliability Workbook, chapter 9: Incident Response',
        url: 'https://sre.google/workbook/incident-response/',
        kind: 'book',
      },
      {
        title: 'Site Reliability Engineering, chapter 15: Postmortem Culture',
        url: 'https://sre.google/sre-book/postmortem-culture/',
        kind: 'book',
      },
    ],
    hints: ['Which of the two do users care about during the outage: the explanation or the recovery?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sre-incidents-002',
    tags: ['rpo', 'rto', 'backup-restore', 'disaster-recovery', 'replication'],
    difficulty: 'advanced',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Recovery objectives and the strategy each one needs',
    prompt:
      'Four systems each run on a 2 TB PostgreSQL database and have different recovery objectives. Match each requirement with the **least expensive** strategy that meets it. One strategy is not used.',
    left: [
      {
        id: 'reporting',
        text: 'Internal reporting database. Losing up to a day of data and being unavailable for most of a working day are both acceptable.',
      },
      {
        id: 'logical-error',
        text: 'Product catalogue. The main fear is a faulty release or an operator corrupting data. The team must be able to return to the state a few minutes before the mistake; several hours of downtime are tolerable.',
      },
      {
        id: 'zone-loss',
        text: 'Payments ledger. The failure of a node or a whole zone must lose **no** acknowledged transaction, and service must resume within about two minutes.',
      },
      {
        id: 'region-loss',
        text: 'Customer-facing orders. The system must survive the loss of the entire region with at most a minute of lost writes and be serving again within 15 minutes.',
      },
    ],
    right: [
      { id: 'nightly', text: 'Nightly full backup copied to object storage in another location, restored on demand' },
      {
        id: 'pitr',
        text: 'Periodic base backups plus continuous WAL archiving, restored to a chosen point in time',
      },
      { id: 'sync-standby', text: 'Synchronous standby in a second zone with automatic failover' },
      {
        id: 'async-region',
        text: 'Asynchronously replicated warm standby in a second region, promoted on failover',
      },
      { id: 'raid', text: 'Mirrored disks (RAID 1) under the primary' },
    ],
    pairs: {
      reporting: 'nightly',
      'logical-error': 'pitr',
      'zone-loss': 'sync-standby',
      'region-loss': 'async-region',
    },
    explanation:
      '**RPO** (recovery point objective) is how much recent data may be lost, measured as time. It is decided by how often, or how continuously, data leaves the primary. **RTO** (recovery time objective) is how long recovery may take. It is decided by how much has to be restored, rebuilt or switched over.\n\n- **Reporting:** RPO 24 hours and RTO of most of a day are met by the cheapest option, a nightly backup stored elsewhere. Restoring 2 TB takes hours, which is acceptable here.\n- **Logical error:** a bad release or a mistaken `DELETE` is replicated to every standby within milliseconds, so replication does not help. Returning to "a few minutes before" requires **point-in-time recovery**: a base backup plus the archived WAL, replayed up to the chosen moment. The nightly backup alone would lose up to a day.\n- **Zone loss with zero data loss:** RPO 0 means a commit may be acknowledged only after it is on a second machine, which is synchronous replication. Automatic failover within the region gives the two-minute RTO. An asynchronous standby can always be missing the last transactions.\n- **Region loss:** the standby must be in another region. Synchronous replication across regions would add the inter-region round trip to every commit, and the requirement allows a minute of loss, so asynchronous replication fits. Restoring 2 TB from backup would take hours and miss the 15-minute RTO, so a running warm standby is needed.\n\nRAID 1 is unused: it protects against a single disk failure only. It does not help against the loss of the node, the zone, the region, or against bad data.\n\nReal systems combine these. The ledger also needs point-in-time recovery, because a synchronous standby faithfully applies a bad statement too.',
    productionImplications:
      'RPO and RTO are business decisions with a price attached; engineering supplies the options and their costs. Two things regularly go wrong. First, replication is mistaken for backup, and the first logical corruption is replicated everywhere. Second, the RTO is assumed, not measured: a restore that nobody has rehearsed has an unknown duration and often fails on a missing key, an expired credential or an incompatible version. Schedule automated restores into a scratch environment, time them, verify the data, and alert on the age of the last successful backup and of the last successful restore test.',
    misconceptions: [
      {
        claim: 'A replica is a backup.',
        correction:
          'A replica protects against hardware and site failure. It reproduces deletions, corruptions and bad migrations as faithfully as good writes. Only backups with history, or point-in-time recovery, undo those.',
      },
      {
        claim: 'If backups run every night, the data can be recovered.',
        correction:
          'A backup is proven only by a restore. Unrestorable or incomplete backups are usually discovered during the incident unless restores are tested regularly.',
      },
      {
        claim: 'RPO and RTO are two names for how long recovery takes.',
        correction:
          'RPO is about how much data is lost (a point in the past); RTO is about how long service is down (a duration into the future). They are met by different mechanisms.',
      },
    ],
    modelAnswer:
      'RPO is how much data I may lose, RTO is how long I may be down, and I pick the cheapest mechanism that meets both. The reporting database tolerates a day on each, so a nightly backup in another location is enough. The catalogue fears logical corruption, and replicas copy mistakes instantly, so it needs point-in-time recovery from base backups and archived WAL. The ledger needs zero loss on a zone failure, which only synchronous replication gives, with automatic failover for the two-minute RTO. Orders must survive a region, with a minute of loss allowed and fifteen minutes to recover, so an asynchronous warm standby in a second region. RAID only covers a disk. And in practice I would combine them: the ledger needs point-in-time recovery as well, and all of it is only real if we rehearse the restore.',
    followUps: [
      {
        prompt: 'How do you know that restoring the 2 TB catalogue really fits into "several hours"?',
        difficulty: 'advanced',
        keyPoints: [
          'Run scheduled, automated restores into an isolated environment and time them end to end',
          'Include WAL replay time, which grows with the distance from the last base backup',
          'Verify the result: checksums, row counts, application-level queries',
          'Test the human side too: runbook, access to keys and credentials, who is allowed to do it',
          'Alert on backup age, WAL archiving lag and age of the last successful restore test',
        ],
      },
      {
        prompt:
          'The synchronous standby of the ledger becomes unreachable. What are the options, and what does each cost?',
        difficulty: 'expert',
        keyPoints: [
          'Strict synchronous mode blocks commits: durability is kept, availability is lost',
          'Falling back to asynchronous keeps writes flowing but silently changes the RPO from zero; it must raise an alert',
          'Quorum-based synchronous replication with two standbys (any one must confirm) tolerates one standby failing',
          'The choice between blocking and degrading is a business decision for a ledger and should be made in advance',
        ],
      },
    ],
    prerequisites: ['Database replication', 'Write-ahead logging'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '12 to 18',
        note: 'Terminology (WAL archiving, base backup, synchronous standby) is PostgreSQL; the reasoning applies to other databases.',
      },
    ],
    references: [
      {
        title: 'AWS Well-Architected Framework, Reliability Pillar: Plan for Disaster Recovery (DR)',
        url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/plan-for-disaster-recovery-dr.html',
        kind: 'official',
      },
      {
        title: 'Site Reliability Engineering, chapter 26: Data Integrity: What You Read Is What You Wrote',
        url: 'https://sre.google/sre-book/data-integrity/',
        kind: 'book',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 5, Synchronous Versus Asynchronous Replication',
      },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sre-incidents-003',
    tags: ['production-debugging', 'tail-latency', 'troubleshooting', 'metrics'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Choosing the next step when only the tail moved',
    prompt:
      'You are on call for `catalog-service`, which runs 8 pods behind a round-robin load balancer. An alert for p99 latency fired at 10:32. There has been no deployment or configuration change for three days. The dashboard shows only service-wide aggregates.\n\nWhich next step is the most informative?',
    exhibits: [
      {
        id: 'aggregates',
        kind: 'table',
        title: 'catalog-service, service-wide',
        columns: ['Metric', '10:00', '10:15', '10:30', '10:45'],
        rows: [
          ['Request rate (req/s)', 1610, 1598, 1605, 1612],
          ['Error rate (5xx)', '0.08%', '0.07%', '0.08%', '0.08%'],
          ['Latency p50 (ms)', 21, 21, 22, 22],
          ['Latency p99 (ms)', 180, 185, 1940, 2010],
          ['Requests slower than 1 s', '0.1%', '0.1%', '12.3%', '12.6%'],
          ['CPU, mean of 8 pods', '34%', '35%', '36%', '36%'],
          ['PostgreSQL query p99, server side (ms)', 8, 8, 8, 9],
          ['pricing-api p99, measured by pricing-api (ms)', 41, 40, 42, 41],
        ],
      },
    ],
    options: [
      {
        id: 'slice',
        text: 'Break the latency down by pod and by endpoint, and open a few traces from the slow tail.',
        rationale:
          'Correct. The median is unchanged while about one request in eight became slow, so a subset of requests is affected. The fastest way forward is to find what that subset has in common. With 8 pods behind round robin, 12.5% is exactly the share one pod receives, which makes the per-pod view the first thing to check.',
      },
      {
        id: 'scale',
        text: 'Scale the deployment from 8 to 16 pods and watch whether the p99 recovers.',
        rationale:
          'Nothing points to a capacity shortage: the request rate is flat and mean CPU is 36%. If one pod is the problem, doubling the fleet only dilutes the slow share to about 6%, still far above 1%, so the p99 stays bad and nothing has been learned.',
      },
      {
        id: 'errors',
        text: 'Search the logs of all pods for `ERROR` entries and stack traces since 10:15.',
        rationale:
          'The error rate did not move; the slow requests succeed. An unfiltered search for errors across eight pods is slow and looks in the place the metrics say is quiet.',
      },
      {
        id: 'db',
        text: 'Run `EXPLAIN ANALYZE` on the most frequent queries of the service.',
        rationale:
          'The database reports a query p99 of 8 to 9 ms throughout. A query-plan regression would show there, and it would normally affect requests on all pods, moving the median as well.',
      },
      {
        id: 'heap',
        text: 'Take a heap dump and a thread dump from one pod chosen at random.',
        rationale:
          'A heap dump pauses the JVM and is expensive, and a random pod has a one-in-eight chance of being the interesting one if the problem is local. Invasive tools come after localising the problem, not before.',
      },
    ],
    answer: 'slice',
    explanation:
      'Read the excerpt as a set of eliminations:\n\n- **Rate flat, errors flat:** no traffic surge, no failures. Capacity and error logs are poor leads.\n- **p50 flat, p99 up tenfold, 12% of requests slower than 1 s:** most requests are as fast as ever and a distinct minority is very slow. A global cause (database, a shared dependency, overall saturation) would shift the whole distribution, including the median.\n- **Dependencies flat when measured on their side:** PostgreSQL and `pricing-api` are answering as quickly as before.\n- **Mean CPU flat:** a mean over 8 pods cannot show one pod in trouble.\n\nSo the question becomes "what do the slow 12% have in common?", and the aggregate dashboard cannot answer it. Splitting by a dimension can: by pod, by endpoint, by client, by zone. The figure 12.5% is one eighth, the share one of eight round-robin pods receives, which makes "one bad pod" the leading hypothesis (noisy neighbour, CPU throttling, long garbage collection pauses, a degraded node). A few traces from the slow tail then show where inside the request the time goes.\n\nThis is the general method: **localise before you dig**. Each cut of the data should halve the search space. Scaling, grepping and dumping are either undirected or, worse, change the system before it is understood.',
    productionImplications:
      'Dashboards that only show fleet aggregates hide single-instance failures, and health checks do not catch a pod that is slow but alive. Keep per-instance and per-endpoint breakdowns one click away, attach exemplar traces to latency histograms, and consider load balancing that reacts to latency or outstanding requests, or outlier ejection, so a slow instance loses traffic automatically. Once a single bad pod is confirmed, the mitigation is to take it out of rotation while keeping it alive for diagnosis, and only then to investigate the cause.',
    misconceptions: [
      {
        claim: 'A latency alert means the service is overloaded, so scale out first.',
        correction:
          'Overload shows as rising utilisation and a shift of the whole latency distribution. A flat median with a bad tail points to a subset of requests, which scaling does not fix.',
      },
      {
        claim: 'Average CPU across pods shows whether any pod is in trouble.',
        correction: 'One pod at 100% among eight pods at 30% moves the mean by a few points. Look at the maximum or at per-pod series.',
      },
    ],
    modelAnswer:
      'The rate and the error rate are flat, the median has not moved, and about one request in eight is suddenly slower than a second. That tells me a subset of requests is affected, not the service as a whole, and the dependencies look healthy from their own side. With eight pods behind round robin, an eighth of the traffic is one pod, so my first step is to break the latency down by pod, and by endpoint in case it is one route, and to open a couple of traces from the slow tail. I would not scale out, because nothing shows saturation and it would only dilute the symptom. If it is one pod, I take it out of rotation to mitigate, keep it for diagnosis, and then look at its node, throttling and garbage collection.',
    followUps: [
      {
        prompt:
          'The breakdown shows one pod with a p99 of 4 s while the other seven are at 180 ms. What do you do, and in which order?',
        difficulty: 'advanced',
        keyPoints: [
          'Mitigate first: remove the pod from the load balancer, for example by changing its labels, so users stop hitting it',
          'Keep the pod running so evidence is preserved; deleting it destroys the state you want to inspect',
          'Compare it with healthy pods: node, CPU throttling, garbage collection pauses, memory, neighbours, connection state',
          'Capture thread dumps or a profile from that pod, then replace it',
          'Verify on the service p99 that the mitigation worked',
        ],
      },
      {
        prompt: 'Why did the platform keep sending traffic to that pod, and what would have removed it automatically?',
        difficulty: 'advanced',
        keyPoints: [
          'Readiness and liveness probes test that the pod answers, not that it answers quickly',
          'Round robin ignores latency and outstanding requests, so a slow pod keeps its full share',
          'Least-outstanding-requests or latency-aware balancing shifts traffic away from slow instances',
          'Outlier detection in a proxy or service mesh can eject an instance whose latency or error rate deviates',
          'Probes with tight timeouts can help but risk removing healthy pods during a general slowdown',
        ],
      },
    ],
    prerequisites: ['Percentile latency', 'Load balancing basics', 'RED metrics'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 12: Effective Troubleshooting',
        url: 'https://sre.google/sre-book/effective-troubleshooting/',
        kind: 'book',
      },
      {
        title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems',
        url: 'https://sre.google/sre-book/monitoring-distributed-systems/',
        kind: 'book',
      },
    ],
    hints: [
      'What does an unchanged median combined with a much worse p99 say about how many requests are affected?',
      'Compare the share of slow requests with the number of pods.',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
