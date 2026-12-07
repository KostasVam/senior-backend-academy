import { code, defineQuestions } from '@/content/define'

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
  {
    id: 'sre-incidents-004',
    tags: ['postmortem', 'action-items', 'blameless', 'migrations'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Picking the postmortem action item that changes the system',
    prompt:
      'During the evening peak an engineer ran a schema migration by hand from a laptop, following a wiki page. The statement rewrote the `orders` table and held a lock on it for 11 minutes, during which checkout failed. The draft postmortem lists these action items.\n\nWhich one is most likely to prevent a recurrence?',
    options: [
      {
        id: 'pipeline',
        text: 'Run migrations only through the deployment pipeline, with an automated check that rejects statements known to rewrite or lock large tables.',
        rationale:
          'Correct. It removes the manual path that allowed the failure and adds an automated control that works regardless of who writes the migration or how tired they are.',
      },
      {
        id: 'be-careful',
        text: 'Remind all engineers in the next team meeting to review migrations more carefully before running them during peak hours.',
        rationale:
          'A reminder relies on the same human attention that already failed once. It decays within weeks and changes nothing in the system.',
      },
      {
        id: 'retrain',
        text: 'Require the engineer who ran the migration to complete database training before regaining production access.',
        rationale:
          'This blames an individual for a gap in the system. Anyone else following the same wiki page could have caused the same outage, and punishment discourages honest reporting in future postmortems.',
      },
      {
        id: 'wiki-warning',
        text: 'Add a bold warning to the wiki page saying that migrations which lock large tables must never run at peak.',
        rationale:
          'Documentation helps, but it still depends on someone reading it, recognising that a given statement locks the table, and checking the time. It does not stop the next mistake.',
      },
    ],
    answer: 'pipeline',
    explanation:
      'A blameless postmortem asks **how the system allowed the failure**, not who caused it. Here the system allowed it in two ways: production schema changes could be run by hand from a laptop, and nothing checked whether a statement would rewrite or lock a large table before it ran.\n\nAction items can be ranked by how much they depend on people remembering:\n\n1. **Automated prevention**: a pipeline gate, a linter, a guard rail in tooling. Works every time.\n2. **Automated detection and mitigation**: an alert on lock waits, a `lock_timeout` or `statement_timeout` in migration sessions. Limits the damage.\n3. **Process and documentation**: checklists, runbooks, wiki warnings. Useful, but they rely on people.\n4. **Exhortation**: "be more careful". Not an action item.\n\nThe pipeline option is the only one in the first category. It also removes the laptop as a production change path, which matters beyond migrations. Retraining the individual is the classic blameful response: it treats a systemic gap as a personal failing and teaches people to hide mistakes.',
    productionImplications:
      'Postmortems that end in reminders and training produce the same incident again, often in another team. Good action items are specific, owned, dated and tracked to completion, and the most valuable ones change tooling or defaults. Review open postmortem actions regularly; a postmortem whose actions are never closed has the same effect as no postmortem. For schema changes specifically, migration tooling with lock-aware checks, timeouts on lock acquisition and expand-and-contract patterns remove most of this class of incident.',
    misconceptions: [
      {
        claim: 'Blameless means nobody is accountable.',
        correction:
          'People remain accountable for following up and fixing things. Blameless means the analysis looks for systemic causes and does not punish people for reasonable actions taken with the information they had.',
      },
      {
        claim: 'Better documentation is the natural fix for a human error.',
        correction:
          'Documentation still depends on attention at the moment of the mistake. Where possible, change the system so the mistake cannot be made or is caught automatically.',
      },
    ],
    modelAnswer:
      'I would pick moving migrations into the pipeline with an automated check for statements that rewrite or lock large tables. It is the only option that changes the system: it removes the manual laptop path and catches the dangerous statement no matter who writes it. The reminder and the wiki warning both rely on the same attention that already failed, and retraining the engineer is blame. Anyone following that wiki page could have done the same, and punishing them makes the next person hide their mistake.',
    followUps: [
      {
        prompt: 'The migration really must change a large table. How would you do it without an 11-minute lock?',
        difficulty: 'intermediate',
        keyPoints: [
          'Expand and contract: add a nullable column, backfill in small batches, then add constraints in steps',
          'Use operations that avoid a table rewrite, and constraints created as NOT VALID and validated separately in PostgreSQL',
          'Set lock_timeout so a migration gives up instead of queuing behind long transactions and blocking everyone',
          'Run it off-peak and watch lock waits while it runs',
        ],
      },
      {
        prompt: 'Six months later, half of the postmortem action items across the organisation are still open. What do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'Give every action an owner, a due date and a priority, and track them in the normal backlog, not in the document',
          'Review open actions in a recurring operations meeting with engineering leadership',
          'Fewer, higher-leverage actions per postmortem are more likely to be finished',
          'Connect it to the error budget policy so reliability work is prioritised when budgets are spent',
        ],
      },
    ],
    prerequisites: ['Blameless postmortems', 'Schema migrations'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 15: Postmortem Culture: Learning from Failure',
        url: 'https://sre.google/sre-book/postmortem-culture/',
        kind: 'book',
      },
      {
        title: 'The Site Reliability Workbook, chapter 10: Postmortem Culture: Learning from Failure',
        url: 'https://sre.google/workbook/postmortem-culture/',
        kind: 'book',
      },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sre-incidents-005',
    tags: ['production-debugging', 'jvm', 'thread-dump', 'signals'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'What SIGQUIT does to a running JVM',
    prompt:
      'A Java service on Linux has stopped answering requests but its process is still alive. Before restarting it, you want to capture what its threads are doing. The JVM runs on HotSpot with no special signal-related options.\n\nTrue or false: sending `SIGQUIT` (`kill -3 <pid>`) makes the JVM print a thread dump of all its threads to the process\'s standard output, and the application keeps running.',
    answer: true,
    explanation:
      'HotSpot installs a handler for `SIGQUIT` (Ctrl+\\ on a terminal, Ctrl+Break on Windows). On receiving it, the JVM prints a thread dump to its standard output: every thread\'s name, state and stack, the locks each holds and waits for, and any Java-level deadlocks it detects. The Oracle troubleshooting guide states that the thread dump does not terminate the application; it continues after the information is printed.\n\nDespite the name of the `kill` command, signal 3 does not kill a JVM. The output is the same as `jstack <pid>` or `jcmd <pid> Thread.print`, which write to the caller\'s terminal instead.\n\nThe exception is a JVM started with `-Xrs`, which tells it not to install handlers for `SIGQUIT` and the shutdown signals. Then `SIGQUIT` dumps are not available.',
    productionImplications:
      'A hung or slow service is often restarted before anyone looks, which destroys the only evidence. Taking two or three thread dumps a few seconds apart takes seconds and shows whether threads are blocked on a lock, waiting on a pool or a socket, or busy in one method. In a container the dump goes to the container\'s log stream, so make sure the log pipeline does not truncate long multi-line output. `jcmd` is often the more convenient tool when you can exec into the container, but it needs the same user and an attachable JVM, while the signal works from the node with only the process id.',
    misconceptions: [
      {
        claim: '`kill -3` terminates the process, just less abruptly than `kill -9`.',
        correction:
          'For HotSpot, `SIGQUIT` triggers a thread dump and the application continues. Termination is `SIGTERM` (with shutdown hooks) or `SIGKILL`.',
      },
      {
        claim: 'A single thread dump is enough to diagnose a hang.',
        correction:
          'One dump is a snapshot. Several dumps a few seconds apart show which threads are stuck in the same place and which are making progress.',
      },
    ],
    modelAnswer:
      'True. HotSpot handles SIGQUIT by printing a thread dump to standard output, with every thread\'s state, stack and locks, plus any deadlocks it detects, and then it carries on. It is the same information as jstack or jcmd Thread.print. The only catch is a JVM started with -Xrs, which does not install that handler. In practice I take two or three dumps a few seconds apart before restarting, so I can see what is stuck and not just what was running at one instant.',
    followUps: [
      {
        prompt: 'Three thread dumps taken five seconds apart show 200 request threads in the same state. Which states and frames would point to which causes?',
        difficulty: 'intermediate',
        keyPoints: [
          'BLOCKED on a monitor held by one thread: lock contention, look for the owner in the dump',
          'WAITING in a pool getConnection or semaphore: resource pool exhaustion',
          'RUNNABLE in socket read: waiting on a slow downstream without a timeout',
          'Identical stacks across all three dumps confirm they are stuck, not just busy',
        ],
      },
      {
        prompt: 'The service runs in Kubernetes and is restarted by a liveness probe within a minute of hanging. How do you still get evidence?',
        difficulty: 'advanced',
        keyPoints: [
          'Temporarily relax the liveness probe or remove the pod from the service by label so it stays alive for inspection',
          'Automate a thread dump on the way down, for example from a preStop hook or a sidecar, before the restart',
          'Ship stdout to a log store that keeps multi-line output intact',
          'Use continuous profiling or periodic dumps so evidence exists from before the hang',
        ],
      },
    ],
    prerequisites: ['JVM threads', 'Unix signals'],
    versions: [
      {
        tech: 'Java',
        range: '17 to 25 (HotSpot)',
        note: 'Behaviour of the Control+Break handler; not available when the JVM is started with -Xrs.',
      },
    ],
    references: [
      {
        title: 'Java SE 21 Troubleshooting Guide: Diagnostic Tools (Control+Break handler, jstack)',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html',
        kind: 'official',
      },
      {
        title: 'Java SE 21 tool reference: the java command (-Xrs)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sre-incidents-006',
    tags: ['production-debugging', 'kubernetes', 'oomkilled', 'jvm-memory', 'direct-buffers'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A JVM pod that restarts every few hours',
    prompt:
      '`payment-gateway` runs on Java 21 in Kubernetes with `-Xms1536m -Xmx1536m` and a container memory limit of 2 GiB. Its pods restart every nine hours or so. The application logs contain no `OutOfMemoryError`, and the GC logs show normal pauses.\n\nWhich explanation fits the evidence?',
    exhibits: [
      {
        id: 'describe',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl describe pod (excerpt)',
        code: code`
          Containers:
            app:
              Last State:     Terminated
                Reason:       OOMKilled
                Exit Code:    137
              Restart Count:  6
              Limits:
                memory:  2Gi
              Requests:
                memory:  2Gi
        `,
      },
      {
        id: 'memory',
        kind: 'series',
        title: 'One pod since its last restart',
        xLabel: 'hours since restart',
        unit: 'MiB',
        series: [
          {
            name: 'container working set',
            points: [
              [0, 1450],
              [2, 1570],
              [4, 1700],
              [6, 1830],
              [8, 1960],
              [9, 2030],
            ],
          },
          {
            name: 'heap used after GC',
            points: [
              [0, 640],
              [2, 700],
              [4, 690],
              [6, 710],
              [8, 700],
              [9, 705],
            ],
          },
          {
            name: 'direct buffer memory (jvm_buffer_memory_used_bytes, id="direct")',
            points: [
              [0, 40],
              [2, 160],
              [4, 290],
              [6, 420],
              [8, 550],
              [9, 620],
            ],
          },
        ],
      },
    ],
    options: [
      {
        id: 'off-heap',
        text: 'Off-heap memory, here direct byte buffers, keeps growing until the container\'s total memory crosses 2 GiB and the kernel kills the process.',
        rationale:
          'Correct. The working set rises by about 580 MiB, the same amount as direct buffer memory, while the heap after GC is flat. `OOMKilled` with exit code 137 is the kernel\'s OOM killer sending `SIGKILL` when the cgroup limit is hit; the JVM never gets the chance to throw.',
      },
      {
        id: 'heap-leak',
        text: 'A heap leak fills the heap up to `-Xmx`, and the JVM is killed when it cannot allocate more; raising `-Xmx` to 1,800m buys time.',
        rationale:
          'The heap after GC stays near 700 MiB, far below 1,536 MiB. A full heap would produce `OutOfMemoryError: Java heap space` in the logs. Raising `-Xmx` would leave even less room for non-heap memory and make the kills come sooner.',
      },
      {
        id: 'liveness',
        text: 'Long GC pauses make the liveness probe time out, and the kubelet kills the container with exit code 137.',
        rationale:
          'The GC logs show normal pauses, and a liveness restart is recorded as a probe failure in the pod events, not with the reason `OOMKilled`.',
      },
      {
        id: 'heap-overflow',
        text: 'The heap is too small for the workload, so the JVM requests memory beyond `-Xmx` from the operating system when it is full.',
        rationale:
          'The JVM never grows the Java heap beyond `-Xmx`. When the heap cannot satisfy an allocation it throws `OutOfMemoryError`; it does not quietly take more.',
      },
      {
        id: 'eviction',
        text: 'The node runs short of memory and the kubelet evicts the pod to reclaim it.',
        rationale:
          'An eviction terminates the pod with the status `Evicted` and schedules a replacement; it does not restart the container in place with reason `OOMKilled`. The working set also climbs right up to the container\'s own limit.',
      },
    ],
    answer: 'off-heap',
    explanation:
      'The JVM\'s footprint is much more than the heap. Besides the heap fixed by `-Xmx`, the process holds metaspace, the code cache, thread stacks, garbage collector structures, and **direct buffers** allocated with `ByteBuffer.allocateDirect`, which network libraries such as Netty use heavily. The container limit applies to all of it.\n\nRead the series against each other:\n\n- Heap after GC is flat around 700 MiB. There is no heap leak, and the heap is nowhere near its 1,536 MiB maximum.\n- Direct buffer memory grows from 40 to 620 MiB, about 580 MiB.\n- The container working set grows from 1,450 to 2,030 MiB, also about 580 MiB, and crosses the 2,048 MiB limit shortly after.\n\nWhen a cgroup exceeds its memory limit and the kernel cannot reclaim enough, the OOM killer sends `SIGKILL`. The exit code is 128 + 9 = 137, Kubernetes records the reason `OOMKilled`, and the JVM has no chance to log anything.\n\nWhy no `OutOfMemoryError: Direct buffer memory`? That error appears when direct allocations reach the JVM\'s own limit. When `-XX:MaxDirectMemorySize` is not set, HotSpot chooses that limit automatically, roughly the maximum heap size, here about 1.5 GiB. The container dies long before the JVM\'s limit is reached.\n\nThe fix has two parts: find what allocates or retains direct buffers (a buffer leak in a client library, buffers not released, a pool sized per connection), and set `-XX:MaxDirectMemorySize` explicitly so that a future leak fails inside the JVM with a clear error instead of a silent kill. Sizing the heap as a smaller share of the limit, so non-heap memory has room, is the general rule.',
    productionImplications:
      'Setting `-Xmx` close to the container limit is one of the most common causes of `OOMKilled` JVMs: it leaves no room for metaspace, threads, code cache and direct memory. Leave a substantial share of the limit for non-heap memory, export the JVM\'s buffer pool and non-heap metrics, and use Native Memory Tracking (`-XX:NativeMemoryTracking=summary` with `jcmd <pid> VM.native_memory`) to see where the rest goes. Alert on restarts with reason `OOMKilled` separately from other restarts, because the application\'s own logs will never mention them.',
    misconceptions: [
      {
        claim: 'If `-Xmx` is below the container limit, the JVM cannot be OOM-killed.',
        correction:
          '`-Xmx` limits only the Java heap. Metaspace, thread stacks, code cache, GC structures and direct buffers come on top and count towards the container limit.',
      },
      {
        claim: 'A JVM that runs out of memory always logs an `OutOfMemoryError`.',
        correction:
          'Only when one of its own limits is reached. When the container limit is reached first, the kernel kills the process with `SIGKILL` and nothing is logged.',
      },
    ],
    modelAnswer:
      'OOMKilled with exit code 137 means the kernel killed the process for exceeding the container\'s memory limit, so the JVM never threw anything. The heap after GC is flat at about 700 megabytes, so it is not a heap leak. What grows is direct buffer memory, by about the same 580 megabytes as the container working set. So it is off-heap memory, and the JVM\'s own direct memory limit defaults to roughly the heap size, which is far above what the container has left. I would find what is holding the direct buffers, set MaxDirectMemorySize explicitly so a leak fails visibly inside the JVM, and leave more headroom between the heap and the limit.',
    followUps: [
      {
        prompt: 'How would you size `-Xmx` for a 2 GiB container in general, and why do many teams prefer `-XX:MaxRAMPercentage`?',
        difficulty: 'intermediate',
        keyPoints: [
          'Measure non-heap usage under load, then give the heap what is left minus a safety margin',
          'A heap of around half to three quarters of the limit is common, depending on threads and direct memory',
          'MaxRAMPercentage derives the heap from the container limit, so changing the limit adjusts the heap without editing flags',
          'Whatever the method, alert on OOMKilled restarts and watch the working set against the limit',
        ],
      },
      {
        prompt: 'Direct buffers were flat, but the working set still grows by about 50 MiB per hour. How do you find out where the memory goes?',
        difficulty: 'advanced',
        keyPoints: [
          'Enable Native Memory Tracking and compare jcmd VM.native_memory summary snapshots over time',
          'Check thread count growth, metaspace growth from class loading, and code cache',
          'Memory allocated by native libraries through malloc is invisible to NMT; compare NMT totals with the process RSS',
          'glibc malloc arenas can fragment with many threads; limiting MALLOC_ARENA_MAX or another allocator is a known mitigation',
        ],
      },
    ],
    prerequisites: ['JVM memory areas', 'Kubernetes resource limits'],
    versions: [
      {
        tech: 'Java',
        range: '17 to 25 (HotSpot)',
        note: 'Container-aware memory detection is on by default. Without -XX:MaxDirectMemorySize, HotSpot sets the direct memory limit automatically, roughly to the maximum heap size.',
      },
      {
        tech: 'Kubernetes',
        range: 'current',
        note: 'Container termination reason OOMKilled, exit code 137.',
      },
    ],
    references: [
      {
        title: 'Kubernetes documentation: Resource management for pods and containers',
        url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/',
        kind: 'official',
      },
      {
        title: 'Java SE 21 tool reference: the java command (-XX:MaxDirectMemorySize, -XX:MaxRAMPercentage)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html',
        kind: 'official',
      },
      {
        title: 'Java SE 21 Troubleshooting Guide: Diagnostic Tools (Native Memory Tracking)',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html',
        kind: 'official',
      },
    ],
    hints: ['Compare how much each of the three series grows over the nine hours.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sre-incidents-007',
    tags: ['rto', 'backup-restore', 'point-in-time-recovery', 'postgresql', 'estimation'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Worst-case restore time with weekly base backups',
    prompt:
      'A 2 TB PostgreSQL database is protected by a **weekly** base backup, taken every Sunday at 01:00, plus continuous WAL archiving to object storage. The database generates about **60 GB of WAL per day**. The last restore test measured:\n\n- provisioning a host and fetching configuration: **20 minutes**;\n- downloading and extracting the base backup: **400 MB/s**;\n- fetching and replaying WAL: **50 MB/s** of WAL.\n\nEstimate the **worst-case** time, in hours, from starting a restore until the database is ready, for a point-in-time recovery anywhere in the weekly cycle. Use decimal units: 1 TB = 1,000,000 MB and 1 GB = 1,000 MB.',
    unit: 'hours',
    expected: 4.06,
    fullWithinPct: 3,
    partialWithinFactor: 1.3,
    explanation:
      'A point-in-time recovery restores the most recent base backup before the target time and then replays every WAL segment from that backup up to the target. The amount of WAL to replay grows through the week, so the worst case is a target just before the next base backup: almost **7 days** of WAL.\n\n- Provisioning: 20 minutes = 1,200 s.\n- Base backup: 2,000,000 MB / 400 MB/s = 5,000 s.\n- WAL: 7 × 60 GB = 420 GB = 420,000 MB; 420,000 / 50 MB/s = 8,400 s.\n- Total: 1,200 + 5,000 + 8,400 = 14,600 s = **4.06 hours**.\n\nThe breakdown is the lesson: **WAL replay is the largest term**, larger than copying the 2 TB. The best case, a target just after Sunday\'s backup, needs about 1.7 hours, so the restore time varies by a factor of more than two depending on the day of the incident.\n\nWith **daily** base backups the worst case shrinks to one day of WAL: 60,000 / 50 = 1,200 s, for a total of 1,200 + 5,000 + 1,200 = 7,400 s, about 2.06 hours. The cost is more backup storage and more load from taking backups.',
    productionImplications:
      'An RTO is only meaningful as a worst case, and the worst case depends on the backup schedule as much as on hardware. Plan base backup frequency from the RTO: if WAL replay dominates, more frequent base backups (or incremental backups where the version supports them) are the lever. Measure WAL replay speed in restore tests, because it depends on the workload and is often single-threaded. Alert on WAL archiving lag and on the age of the last base backup: a backup job that silently stopped turns a four-hour restore into a much longer one, or makes recent data unrecoverable.',
    misconceptions: [
      {
        claim: 'Restore time is mostly the time to copy the database size.',
        correction:
          'With point-in-time recovery, replaying the WAL accumulated since the base backup can take longer than copying the backup itself.',
      },
      {
        claim: 'A measured restore time from one test is the RTO.',
        correction:
          'The test measured one point in the backup cycle. The worst case is just before the next base backup, when the most WAL has to be replayed.',
      },
    ],
    modelAnswer:
      'The worst case is just before the next weekly base backup, so I restore the base backup and replay almost seven days of WAL. Twenty minutes of provisioning is 1,200 seconds. Two terabytes at 400 megabytes a second is 5,000 seconds. Seven days at 60 gigabytes is 420 gigabytes of WAL, which at 50 megabytes a second is 8,400 seconds. Together 14,600 seconds, a little over four hours. The interesting part is that WAL replay is the biggest term, so if the RTO is tighter, daily base backups bring the worst case down to about two hours.',
    followUps: [
      {
        prompt: 'The business wants an RTO of one hour for this database. Which options do you present?',
        difficulty: 'advanced',
        keyPoints: [
          'Restore from backup cannot reach one hour at this size: copying the base backup alone takes 1.4 hours',
          'A running standby (streaming replication) promoted on failure gives minutes for infrastructure failures',
          'Logical errors still need point-in-time recovery; a delayed standby or more frequent base backups shorten that path',
          'Present costs: a standby doubles database infrastructure, faster restores need faster storage and network',
        ],
      },
      {
        prompt: 'PostgreSQL 17 added incremental backups. How would they change this calculation, and what new risks do they bring?',
        difficulty: 'expert',
        keyPoints: [
          'Daily incremental backups combined with a weekly full backup cap WAL replay at about one day',
          'Restore first combines the full and incremental backups with pg_combinebackup, which adds its own time and needs every backup in the chain',
          'Incremental backups require WAL summarisation to be enabled on the server',
          'A broken or missing link in the chain makes later backups unusable, so restore tests must cover the chain',
        ],
      },
    ],
    prerequisites: ['Write-ahead logging', 'Base backups and point-in-time recovery', 'RTO'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '16 to 18',
        note: 'Base backup plus WAL archiving works the same in all versions; incremental backups with pg_combinebackup exist from PostgreSQL 17.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL documentation: Continuous Archiving and Point-in-Time Recovery (PITR)',
        url: 'https://www.postgresql.org/docs/current/continuous-archiving.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 17 documentation: pg_combinebackup',
        url: 'https://www.postgresql.org/docs/17/app-pgcombinebackup.html',
        kind: 'official',
      },
      {
        title: 'Site Reliability Engineering, chapter 26: Data Integrity: What You Read Is What You Wrote',
        url: 'https://sre.google/sre-book/data-integrity/',
        kind: 'book',
      },
    ],
    hints: [
      'When in the weekly cycle does a point-in-time recovery have to replay the most WAL?',
      'Add three terms: provisioning, the base backup, and the WAL.',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sre-incidents-008',
    tags: ['disaster-recovery', 'rpo', 'rto', 'failover', 'game-day'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Proving a regional recovery objective that has never been exercised',
    prompt:
      'The architecture document of an online shop states for the `orders` system: **survive the loss of the primary region, RPO 1 minute, RTO 15 minutes**. The design:\n\n- PostgreSQL with an asynchronous streaming standby in a second region;\n- the application deployed in both regions, with the secondary scaled to 2 pods (the primary runs 30 at peak);\n- secrets in a regional secrets manager in the primary region;\n- traffic switched by a manual DNS change with a 300-second TTL.\n\nThe failover has never been exercised. An external audit is due in three months, and a vice president asks you to confirm that the numbers are real. How do you approach it?',
    rubric: [
      {
        id: 'unproven',
        text: 'Treats the objectives as unproven until measured, and says so plainly to the vice president instead of confirming from the design',
        weight: 2,
        level: 'must',
      },
      {
        id: 'define-measurement',
        text: 'Defines how RPO and RTO are measured: replication lag at the moment of failure for RPO, and time from the interruption of service, detection and the decision to fail over included, until the user-facing SLIs recover for RTO',
        weight: 3,
        level: 'must',
      },
      {
        id: 'staged-exercises',
        text: 'Plans staged exercises: a tabletop walk-through, component tests such as promoting a standby in a non-production environment, then a planned, announced failover in production with a rollback plan',
        weight: 3,
        level: 'must',
      },
      {
        id: 'hidden-deps',
        text: 'Finds dependencies beyond the database that the design misses: the secrets manager in the failed region, DNS TTL and client caching, external allow-lists, caches, queues and configuration',
        weight: 3,
        level: 'senior',
      },
      {
        id: 'capacity',
        text: 'Identifies that 2 pods cannot carry peak load and estimates scale-up time: node capacity, image pulls, warm-up, connection limits on the promoted database',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'rpo-reality',
        text: 'Checks that asynchronous replication can meet RPO 1 minute under peak write load, monitors lag continuously, and plans how lost writes are found and reconciled',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'fencing',
        text: 'Covers fencing and failback: the old primary must not accept writes when the region returns, and failing back needs reverse replication and its own plan',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'decision',
        text: 'Addresses who decides to fail over, on which criteria, and how long that decision takes, since it counts towards the RTO',
        weight: 1,
        level: 'staff',
      },
      {
        id: 'continuous',
        text: 'Makes recovery a recurring, increasingly automated practice with tracked gaps, and reports measured numbers and the investment needed, adjusting the objective if the business will not fund it',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Confirms the objectives based on the architecture document or a design review',
      'Proposes an unannounced production cut-over without rollback plan as the first test',
      'Tests only database promotion and ignores application capacity, secrets and DNS',
      'Assumes asynchronous replication loses no data',
      'Forgets that the failed region may come back while the old primary still accepts writes',
    ],
    explanation:
      'A recovery objective is a claim about the future behaviour of people, software and infrastructure under stress. Until it has been measured, it is a hope, and an auditor will ask for evidence.\n\n**What to measure.** RPO for an asynchronous standby is the replication lag at the moment the primary is lost: transactions committed on the primary but not yet replayed on the standby are gone. It has to be monitored continuously and observed under peak write load, not at a quiet moment. RTO is the maximum acceptable delay between the interruption of service and its restoration, so detection and the decision to fail over count; it is measured until users are served successfully again, on user-facing SLIs, not on "the database is promoted".\n\n**What this design misses.** Reading the design against a region loss shows several gaps before any test:\n\n- the secrets manager lives in the failed region, so the secondary may be unable to start new pods or connect to the database;\n- 2 pods cannot carry peak traffic served by 30, and scaling up depends on node capacity, image pulls, warm-up and the promoted database\'s connection limits;\n- a manual DNS change needs someone to decide and act, and then up to 300 s of TTL, plus whatever extra delay resolvers and clients that cache beyond it add (to be measured in the exercise);\n- external partners may allow-list the primary region\'s egress addresses;\n- nothing prevents the old primary from accepting writes when the region returns, which creates two diverging histories.\n\n**How to exercise.** Increase realism in steps: a tabletop walk-through of the runbook, which usually finds the secrets and allow-list problems; component tests such as promoting a standby and starting the application against it in a non-production environment; then a planned, announced production failover at low traffic, with a rollback plan and success criteria written beforehand. Measure every phase and record the gaps.\n\n**What to report.** Tell the vice president that the numbers are not proven yet, present the plan, and afterwards report measured values with the gaps and the cost of closing them. If the business will not fund what 15 minutes requires, the honest outcome is to change the objective, not the measurement.',
    productionImplications:
      'Untested disaster recovery tends to fail on mundane details: an expired credential, a secret or a container image only available in the failed region, a quota in the secondary region, a DNS record nobody has permission to change. These are found cheaply in exercises and expensively in disasters. Recovery paths decay as the system changes, so exercises have to recur, ideally with the steps automated and the measured RTO and RPO tracked over time like any other SLI. Failback is often harder than failover and deserves the same rehearsal.',
    misconceptions: [
      {
        claim: 'A warm standby in another region means the regional RTO is met.',
        correction:
          'The database is one component. Application capacity, secrets, DNS, external dependencies and the human decision all count towards the time until users are served again.',
      },
      {
        claim: 'Asynchronous replication with low average lag satisfies a one-minute RPO.',
        correction:
          'The RPO is set by the lag at the moment of failure, which can be highest exactly during peak load or large batch writes. It needs continuous monitoring and alerting.',
      },
      {
        claim: 'A disaster recovery test that fails is a bad outcome.',
        correction:
          'A controlled test that exposes a gap is the purpose of the exercise. The bad outcome is discovering the gap during a real regional outage.',
      },
    ],
    modelAnswer:
      'My first answer to the vice president is that we do not know yet: the numbers come from a design, and nobody has measured them. Then I make them measurable. RPO for an async standby is the replication lag at the moment we lose the primary, so I monitor it continuously and look at it under peak write load. RTO is the time from the start of the outage, detection and the decision to fail over included, until checkout works again on our SLIs, not until the database is promoted.\n\nReading the design against a region loss already shows gaps: secrets live only in the primary region, two pods cannot carry thirty pods of peak traffic, the DNS switch is manual with a five-minute TTL plus client caching, partners may allow-list our primary egress addresses, and nothing fences the old primary when the region comes back.\n\nSo I would run it in stages over the three months: a tabletop walk-through of the runbook, a component test that promotes a standby and starts the application against it outside production, and then a planned, announced failover in production at low traffic with a rollback plan and success criteria written down. Every phase gets timed. Afterwards I report the measured numbers and the gaps with what it costs to close them, and if that is not funded we change the objective to something true. And I would make it a recurring exercise, because recovery paths rot as the system changes.',
    followUps: [
      {
        prompt: 'The production exercise measures an RTO of 42 minutes: 9 minutes to decide, 6 to promote, 19 to scale the application, 8 for DNS. What do you report and change?',
        difficulty: 'advanced',
        keyPoints: [
          'Report the measured number honestly with the breakdown; the claim of 15 minutes is not met today',
          'Scaling is the largest term: keep more warm capacity in the secondary, pre-pull images, reserve node capacity',
          'Decision time: pre-agreed criteria and authority so the on-call engineer can trigger failover without a meeting',
          'DNS: lower TTL ahead of time or use a global load balancer or anycast that shifts traffic faster',
          'Re-run the exercise after the changes and track the trend',
        ],
        modelAnswer:
          'I report 42 minutes with the breakdown, because it shows where the money goes. Scaling is nineteen minutes, so the biggest lever is warm capacity in the secondary region: more running pods, pre-pulled images, reserved node capacity. Nine minutes to decide is a process problem: I want written criteria and the authority for the on-call engineer to trigger the failover. DNS can come down by lowering the TTL or by moving to a global load balancer. Then I repeat the exercise and show the trend, and if the business will not pay for warm capacity, we should state an RTO of thirty minutes instead.',
      },
      {
        prompt: 'The primary region comes back after two hours while the promoted standby has been taking writes. What must happen, and what can go wrong?',
        difficulty: 'expert',
        keyPoints: [
          'The old primary must be fenced so it cannot accept writes or be reached by clients, before it is reachable again',
          'Transactions that committed on the old primary but never replicated exist only there and must be extracted and reconciled, not silently discarded',
          'The old primary cannot simply resume as a replica; it is rebuilt from the new primary or rewound with pg_rewind',
          'Failback is a second, planned failover with its own runbook, at a time of the team\'s choosing',
        ],
        modelAnswer:
          'The dangerous moment is when the old primary comes back and thinks it is still the primary. It has to be fenced first, shut down or cut off from clients, so we never have two writable histories. It may also contain the last transactions that never reached the standby, up to the replication lag at the moment of failure, so I extract those and reconcile them with the business instead of throwing them away. Then I rebuild it as a replica of the new primary, either from a fresh base backup or with pg_rewind. Failing back is a second planned failover, done when we choose, with the same rehearsed runbook.',
      },
      {
        prompt: 'Peak write load pushes replication lag to five minutes for short periods. What are the options for the one-minute RPO?',
        difficulty: 'expert',
        keyPoints: [
          'First find the cause: network bandwidth between regions, replay speed on the standby, large batch jobs or bulk updates',
          'Fix the cause: throttle batch writes, increase bandwidth, tune the standby so replay keeps up',
          'Synchronous replication across regions removes the loss but adds the round trip to every commit and couples availability to the second region',
          'Alternatively accept and state a larger RPO with an application-level reconciliation of lost writes',
        ],
        modelAnswer:
          'I start with why the lag spikes. Usually it is a batch job or bulk update producing WAL faster than the link or the standby\'s replay can handle, so throttling those jobs or adding bandwidth may solve it outright. If the lag is structural, the choices are synchronous replication across regions, which removes the loss but adds the inter-region round trip to every commit and makes writes depend on the second region, or an honest RPO of five minutes combined with a way to reconcile lost orders from other sources such as the payment provider. That trade-off goes to the business with the numbers.',
      },
    ],
    prerequisites: ['RPO and RTO', 'Database replication', 'DNS failover'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '17',
        note: 'Streaming replication, promotion and pg_rewind as described in the PostgreSQL 17 manual; 16 and 18 were not read. The reasoning applies to other databases.',
      },
    ],
    references: [
      {
        title: 'AWS Well-Architected Framework, Reliability Pillar: Disaster Recovery (DR) objectives',
        url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/disaster-recovery-dr-objectives.html',
        kind: 'official',
        locator: 'Recovery Time Objective (RTO); Recovery Point Objective (RPO)',
      },
      {
        title: 'AWS Well-Architected Framework, Reliability Pillar: REL13-BP03 Test disaster recovery implementation to validate the implementation',
        url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_for_recovery_dr_tested.html',
        kind: 'official',
        locator: 'REL13-BP03',
      },
      {
        title: 'PostgreSQL 17 documentation: High Availability, Load Balancing, and Replication (log-shipping standby servers)',
        url: 'https://www.postgresql.org/docs/17/warm-standby.html',
        kind: 'official',
        locator: '26.2.5 Streaming Replication; 26.2.8 Synchronous Replication',
      },
      {
        title: 'PostgreSQL 17 documentation: Failover',
        url: 'https://www.postgresql.org/docs/17/warm-standby-failover.html',
        kind: 'official',
        locator: '26.3 Failover (informing the old primary, STONITH)',
      },
      {
        title: 'PostgreSQL 17 documentation: pg_rewind',
        url: 'https://www.postgresql.org/docs/17/app-pgrewind.html',
        kind: 'official',
        locator: 'Description; Notes (requirements)',
      },
      {
        title: 'Site Reliability Engineering, chapter 17: Testing for Reliability',
        url: 'https://sre.google/sre-book/testing-reliability/',
        kind: 'book',
        locator: 'Testing Disaster; Production Tests',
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
        'Documented against PostgreSQL 17 (replication, promotion, failover and fencing of the old primary in 26.3, pg_rewind), AWS RTO and RPO definitions and the SRE book. Client DNS caching beyond the TTL is not documented there and is stated as something to measure. PostgreSQL 16 and 18 not read.',
      fingerprint: '385533d42224bed5',
    },
  },
  {
    id: 'sre-incidents-010',
    tags: ['networking-tools', 'dig', 'ss', 'curl', 'tcpdump'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Which tool answers which connectivity question',
    prompt: 'During an incident on a Linux host, each question on the left has to be answered with the command-line tool that answers it most directly. Match each question with its tool. One tool is not used.',
    left: [
      {
        id: 'resolve',
        text: 'Which addresses does the name `orders.internal` resolve to when asked of a specific DNS server?',
      },
      {
        id: 'listen',
        text: 'Is any process listening on TCP port 8080 on this host, on which address, and which process owns the socket?',
      },
      {
        id: 'http',
        text: 'What status line and headers does the HTTP endpoint return, without downloading the body?',
      },
      {
        id: 'packets',
        text: 'Do packets for port 8080 reach this host\'s network interface at all, whether or not anything accepts them?',
      },
    ],
    right: [
      {
        id: 'dig',
        text: '`dig`',
      },
      {
        id: 'ss',
        text: '`ss -ltnp`',
      },
      {
        id: 'curl',
        text: '`curl -I`',
      },
      {
        id: 'tcpdump',
        text: '`tcpdump`',
      },
      {
        id: 'ps',
        text: '`ps`',
      },
    ],
    pairs: {
      resolve: 'dig',
      listen: 'ss',
      http: 'curl',
      packets: 'tcpdump',
    },
    explanation: '`dig` queries DNS servers and shows what they answer; the `@server` argument chooses the server. `ss` dumps socket statistics: `-l` lists listening sockets, `-t` limits to TCP, `-n` prints numbers instead of names, and `-p` shows the processes using the sockets. `curl -I` fetches the headers only, using a HEAD request. `tcpdump` prints the packets seen on a network interface, which shows whether traffic arrives even when no process accepts it, and usually needs elevated privileges. `ps` lists processes and does not show sockets.',
    productionImplications: 'Working from the bottom up avoids guessing: name resolution (`dig`), then whether the service listens where you expect (`ss`), then what the application answers (`curl`), and packet capture (`tcpdump`) only when the layers above do not explain the symptom. Each tool answers one layer, so an answer from one tool says nothing about the others.',
    misconceptions: [
      {
        claim: 'If curl works from the host, the service is reachable from everywhere.',
        correction: 'It shows only that the service answers on the address used from this host. Other clients may use another address, another path or another resolver.',
      },
    ],
    modelAnswer: 'dig for DNS answers from a chosen server, ss -ltnp for listening sockets and their owning processes, curl -I for the HTTP status and headers, and tcpdump for the packets on an interface. Use them layer by layer.',
    followUps: [
      {
        prompt: 'What is the difference between "connection refused" and a timeout?',
        difficulty: 'intermediate',
        keyPoints: [
          'Refused typically means the host answered but nothing accepts connections on that address and port',
          'A timeout typically means packets were dropped or the host is unreachable',
          'Both are symptoms; ss and tcpdump show which layer is at fault',
        ],
      },
    ],
    prerequisites: ['DNS resolution', 'TCP connections'],
    versions: [],
    references: [
      {
        title: 'ss(8), Linux manual page: socket statistics and the -l, -t, -n, -p options',
        url: 'https://man7.org/linux/man-pages/man8/ss.8.html',
        kind: 'official',
      },
      {
        title: 'dig, BIND 9 documentation: interrogating DNS name servers',
        url: 'https://bind9.readthedocs.io/en/latest/manpages.html',
        kind: 'official',
      },
      {
        title: 'curl manual page: -I, --head',
        url: 'https://curl.se/docs/manpage.html',
        kind: 'official',
      },
      {
        title: 'tcpdump(1) manual page: dumping traffic on a network interface',
        url: 'https://www.tcpdump.org/manpages/tcpdump.1.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and pairs read; ss options checked against ss(8); dig, curl and tcpdump roles from their documentation pages by the author, not re-fetched. Not verified: tool output formats (none claimed).',
      fingerprint: '01d446ad460f7555',
    },
  },
  {
    id: 'sre-incidents-011',
    tags: ['networking-tools', 'ss', 'listening-socket', 'loopback', 'bind-address'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Works on the host, refused from another machine',
    prompt: 'A fictional `report-api` has just been deployed on a host. On that host `curl http://localhost:8080/health` returns the expected response. From a different machine, `curl http://report-host:8080/health` fails at once with "connection refused". The engineer runs `ss -ltn` on the host and finds a listening TCP socket on port 8080 whose local address is the loopback address `127.0.0.1`. Which conclusion and action fit?',
    options: [
      {
        id: 'loopback-bind',
        text: 'The service is bound to the loopback address only, so it accepts local connections and nothing arriving on the host\'s network address. Rebind it to `0.0.0.0` and restart.',
        rationale: 'Correct. A socket bound to 127.0.0.1 is reachable only through the loopback interface. The immediate refusal is consistent with the host answering and nothing accepting connections for that address and port.',
      },
      {
        id: 'dns',
        text: 'The name `report-host` resolves to the wrong address, so fix the DNS record for it and wait for the old record to expire from the resolver caches.',
        rationale: 'A wrong record would normally send the client to another machine or fail the lookup. The host here is reached and the local socket list already shows the cause.',
      },
      {
        id: 'firewall-drop',
        text: 'A firewall silently drops the packets that arrive from the other machine, so open port 8080 in the host firewall and in any network firewall.',
        rationale: 'A firewall that drops packets typically makes the client wait until it times out. An immediate refusal means the host rejected the connection, and the listening address explains why.',
      },
      {
        id: 'app-crash',
        text: 'The application crashed after it started and is only half running, so restart it with the same settings and the problem will then disappear.',
        rationale: 'The service answers on localhost and appears in the listening sockets, so it is running. Restarting it with the same bind address gives the same result.',
      },
    ],
    answer: 'loopback-bind',
    explanation: 'A server socket is bound to an **address and a port**. Binding to the loopback address `127.0.0.1` accepts only connections made through the loopback interface, which means from the same host. Binding to `0.0.0.0` accepts connections arriving on any IPv4 address of the host, and binding to a specific address accepts that address only. `ss -ltn` lists the listening TCP sockets with their local address and port, so it shows which of these was configured, and with `-p` which process owns the socket.\n\nThe difference between the two failures guides the diagnosis. A connection refused at once means a host answered and no socket accepted the connection. A timeout usually means packets were dropped on the way. In this case the first points to the bind address rather than to a network filter.',
    productionImplications: 'Many frameworks bind to localhost by default for safety in development, which then fails in a container or on a server. Inside a container the service must listen on `0.0.0.0` or the container\'s own address for published ports to work. Always check the bind address with `ss` before changing firewalls.',
    misconceptions: [
      {
        claim: 'If it works with localhost, the service is reachable from other machines.',
        correction: 'Localhost uses the loopback interface only. Another machine must reach an address the socket is bound to.',
      },
    ],
    modelAnswer: 'The listening socket is bound to 127.0.0.1, so only local connections are accepted. An immediate refusal from another machine fits a host that answered with nothing accepting on that address, whereas a firewall drop would normally time out. Rebind the service to 0.0.0.0 or the host address and verify with ss -ltn.',
    followUps: [
      {
        prompt: 'Why must a service in a container listen on 0.0.0.0 for a published port to work?',
        difficulty: 'intermediate',
        keyPoints: [
          'The published port forwards traffic to the container\'s own network interface, not to its loopback',
          'A socket bound to the container\'s localhost accepts only connections made inside the container',
        ],
      },
    ],
    prerequisites: ['TCP connections', 'Bind address and port'],
    versions: [],
    references: [
      {
        title: 'ss(8), Linux manual page: listing listening sockets (-l, -t, -n, -p)',
        url: 'https://man7.org/linux/man-pages/man8/ss.8.html',
        kind: 'official',
      },
      {
        title: 'curl manual page',
        url: 'https://curl.se/docs/manpage.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; ss -l/-t/-n options checked against ss(8). Not verified: refused versus timeout is stated as typical; bind to 0.0.0.0 and container publishing are general networking knowledge.',
      fingerprint: '2a6694fe798fbcd2',
    },
  },
  {
    id: 'sre-incidents-012',
    tags: ['load-average', 'uninterruptible-sleep', 'io-wait', 'resource-monitoring'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A load average of 12 on four cores with idle CPUs',
    prompt: 'A Linux host has 4 cores. Its one-, five- and fifteen-minute load averages are about 12, 11 and 9. `top` shows the CPUs mostly idle, and a process listing shows many of the service\'s processes in state `D` (uninterruptible sleep) while they wait for reads from a slow network file system. Which interpretation fits?',
    options: [
      {
        id: 'io-wait',
        text: 'On Linux the load average counts runnable tasks and tasks in uninterruptible sleep, usually waiting for I/O. High load with idle CPUs points to I/O, here the file system, not to a lack of cores.',
        rationale: 'Correct. The kernel documentation defines the load figures as the number of jobs in the run queue (state R) or waiting for disk I/O (state D), averaged over 1, 5 and 15 minutes.',
      },
      {
        id: 'cpu-bound',
        text: 'Twelve tasks are using the CPU all the time, so the host is CPU-bound and needs at least twelve cores to cope with the demand that it sees, as the load average of twelve shows clearly.',
        rationale: 'Tasks in state D are not using CPU, and `top` shows idle CPUs. The load counts them anyway, which is why load alone cannot tell the two cases apart.',
      },
      {
        id: 'percent',
        text: 'A load average of 12 means the four CPUs are 1200% utilised, which `top` has wrongly rounded down to show them as nearly idle.',
        rationale: 'Load average is not a utilisation percentage. It averages a count of tasks.',
      },
      {
        id: 'memory',
        text: 'The load average mainly measures memory pressure on the host, so the right fix is to add RAM and to enable more swap space.',
        rationale: 'Memory shortage can contribute through swapping, but the load figure counts tasks in R and D state and nothing in this evidence points to memory.',
      },
    ],
    answer: 'io-wait',
    explanation: 'The Linux **load average** is an exponentially damped average, over 1, 5 and 15 minutes, of the number of tasks that are runnable (state `R`) or in uninterruptible sleep (state `D`, typically waiting for disk or network file system I/O). It is a count of demand, not a percentage. Comparing it with the number of cores tells you whether more tasks want to run than there are cores, but only when the tasks are in state R. To tell the cases apart, look at CPU utilisation split by user, system and I/O wait, at the states of the processes, and at I/O statistics.\n\nHere, the CPU is idle, tasks are in state D and the load is high, so the bottleneck is I/O.',
    productionImplications: 'Alerting on load average alone causes false alarms and missed problems. Pair it with CPU utilisation and I/O latency, and read the trend across the three averages: 12, 11 and 9 shows demand rising over 15 minutes. Compare with the core count only after checking what the tasks are waiting for.',
    misconceptions: [
      {
        claim: 'A high load average always means the CPU is busy.',
        correction: 'On Linux it also counts tasks waiting for I/O in uninterruptible sleep.',
      },
      {
        claim: 'A load of 4 on a 4-core machine is a percentage of 100%.',
        correction: 'It is an average count of tasks wanting to run, which is comparable with the core count but is not a percentage.',
      },
    ],
    modelAnswer: 'On Linux the load average counts runnable tasks and tasks in uninterruptible sleep, so a load far above the core count with idle CPUs and processes in state D means tasks are waiting for I/O. Check I/O latency and the storage, not core count.',
    followUps: [
      {
        prompt: 'How would you tell a CPU-bound host from an I/O-bound host with the same load?',
        difficulty: 'intermediate',
        keyPoints: [
          'Look at CPU utilisation split into user, system and I/O wait',
          'Look at process states, R for runnable and D for waiting',
          'Check I/O statistics such as device latency and queue depth',
        ],
      },
    ],
    prerequisites: ['CPU scheduling', 'Process states'],
    versions: [],
    references: [
      {
        title: 'proc_loadavg(5), Linux manual page: the load average fields',
        url: 'https://man7.org/linux/man-pages/man5/proc_loadavg.5.html',
        kind: 'official',
      },
      {
        title: 'sched(7), Linux manual page: runnable threads and the scheduler',
        url: 'https://man7.org/linux/man-pages/man7/sched.7.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; load average definition (R and D states, 1/5/15 minutes) confirmed in proc_loadavg(5). Not verified: process state D behaviour on network file systems beyond that page.',
      fingerprint: 'a4d670f2e0e7c303',
    },
  },
  {
    id: 'sre-incidents-013',
    tags: ['free', 'page-cache', 'available-memory', 'resource-monitoring', 'false-alarm'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Almost no free memory, and nothing is wrong',
    prompt: 'A fictional host with 16 GiB of RAM runs a service that reads and writes large files. A monitoring rule pages the on-call engineer when the "free" memory reported by `free` is under 5%. The page fires. The output shows the `free` column at about 300 MiB, the `buff/cache` column at about 11 GiB and the `available` column at about 12 GiB. Swap is almost unused and the service responds normally. Which interpretation and action fit?',
    options: [
      {
        id: 'reclaimable-cache',
        text: 'The kernel fills idle memory with a reclaimable file cache; `available` estimates what new applications can use without swapping. Alert on available memory and swap, not on the free column.',
        rationale: 'Correct. The `free` column is unused memory. The `available` column accounts for reclaimable page cache, so about 12 GiB is usable here.',
      },
      {
        id: 'leak',
        text: 'The service is leaking memory, so restart it now and schedule a restart of the service every night until the cause has been found.',
        rationale: 'Nothing in the evidence points to a leak: the memory is in `buff/cache`, swap is quiet and the service is healthy.',
      },
      {
        id: 'drop-caches',
        text: 'The cache must be dropped regularly with a command that clears it, otherwise the host will eventually run out of memory for applications, because the kernel never gives cache pages back by itself.',
        rationale: 'The kernel reclaims cache when applications need memory. Dropping it forces files to be read from disk again and slows the service.',
      },
      {
        id: 'add-ram',
        text: 'The host is almost out of memory, so add more RAM to the machine until the free column stays above 5% of the total.',
        rationale: 'Added RAM would also be used for cache and the free column would fall again. The metric is wrong, not the capacity.',
      },
    ],
    answer: 'reclaimable-cache',
    explanation: 'Linux uses memory that no process needs for the **page cache**, a cache of file contents. Reads and writes go through it, so repeated reads of a file are served from RAM. When a process needs memory, the kernel gives up cache pages first. So a healthy, busy host normally shows little *free* memory. `free` reports `free` as unused memory, `buff/cache` as the sum of buffers and cache, and `available` as an estimate of the memory available for starting new applications without swapping, which includes reclaimable cache.\n\nThe signs of real memory pressure are different: `available` becoming small, heavy swap activity, a growing resident size of a process, and the kernel killing processes for memory.',
    productionImplications: 'False memory alerts on the free column are common and teach teams to ignore pages. Use available memory, swap in and out, and per-process or per-container working set. Remember that the working set of a container can include cache that is charged to it, so inspect which part is reclaimable before declaring a leak.',
    misconceptions: [
      {
        claim: 'Low free memory means the host is running out of memory.',
        correction: 'It usually means the kernel is using the memory for caching. Check `available` and swap activity.',
      },
      {
        claim: 'The page cache is lost memory that applications cannot use.',
        correction: 'It is reclaimed when applications need memory.',
      },
    ],
    modelAnswer: 'The free column is unused memory, and the kernel deliberately fills spare memory with the page cache, which is reclaimable. The available column estimates memory usable without swapping, about 12 GiB here, and swap is quiet. Alert on available memory and swap activity, and investigate per-process growth for leaks.',
    followUps: [
      {
        prompt: 'What is the difference between a process\'s virtual size and its resident size?',
        difficulty: 'foundational',
        keyPoints: [
          'Virtual size is the address space mapped, resident size is the part currently in RAM',
          'Memory limits and pressure concern the resident part',
        ],
      },
    ],
    prerequisites: ['Page cache', 'Virtual and resident memory'],
    versions: [],
    references: [
      {
        title: 'free(1), Linux manual page: the free, buff/cache and available columns',
        url: 'https://man7.org/linux/man-pages/man1/free.1.html',
        kind: 'official',
      },
      {
        title: 'proc_meminfo(5), Linux manual page: MemAvailable and the page cache',
        url: 'https://man7.org/linux/man-pages/man5/proc_meminfo.5.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; free, buff/cache and available confirmed in free(1); reclaimable page cache from the author reading of proc_meminfo(5). Not verified: MemAvailable estimate details; container cache charging.',
      fingerprint: 'bff3b44e1af49ac1',
    },
  },
])
