import { code, defineQuestions } from '@/content/define'

export default defineQuestions('infrastructure', 'delivery-cloud', [
  {
    id: 'infra-delivery-001',
    tags: ['release-strategy', 'canary', 'blue-green', 'rolling-update', 'risk'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'matching',
    title: 'Choosing a release strategy by risk and cost',
    prompt:
      'Four teams are choosing how to release a new version. Match each situation with the strategy that fits it **best**. Each strategy is used at most once, and one is not used.',
    left: [
      {
        id: 'routine',
        text: 'A stateless API ships small, backward-compatible changes several times a day. The team wants no downtime, no additional traffic-routing infrastructure and very little spare capacity.',
      },
      {
        id: 'uncertain',
        text: 'A change to payment-risk scoring cannot be validated fully before production. The team wants a few percent of real users to be served by it first, compare its error rate and latency with the current version, and continue only if they match.',
      },
      {
        id: 'big-switch',
        text: 'A large release must be smoke-tested in the production environment before any user reaches it, and going back must be one near-instant action. Running double capacity for the duration of the release is accepted.',
      },
      {
        id: 'incompatible',
        text: 'Instances of the new version form a cluster using a protocol that old instances cannot read, so the two versions must not run side by side. A short outage in a maintenance window is acceptable.',
      },
    ],
    right: [
      { id: 'rolling', text: 'Rolling update: replace instances a few at a time' },
      { id: 'canary', text: 'Canary: route a small share of traffic to the new version and analyse before widening' },
      { id: 'blue-green', text: 'Blue-green: run a complete second environment and switch all traffic at once' },
      { id: 'recreate', text: 'Recreate: stop every old instance, then start the new ones' },
      { id: 'shadow', text: 'Shadow traffic: mirror production requests to the new version and discard its responses' },
    ],
    pairs: {
      routine: 'rolling',
      uncertain: 'canary',
      'big-switch': 'blue-green',
      incompatible: 'recreate',
    },
    explanation:
      'The strategies differ in three things: how many users are exposed to a bad version, how fast you can go back, and what the release costs in capacity and tooling.\n\n- **Rolling update** is the cheapest way to avoid downtime. It needs only a little surge capacity and no traffic management. Its weaknesses: both versions serve at the same time, exposure grows steadily without a decision point, and going back is another rolling update that takes just as long.\n- **Canary** limits the blast radius to a chosen share of traffic and inserts a decision based on production metrics. It costs traffic-splitting infrastructure and metrics good enough to compare the two versions, and it needs enough traffic for the comparison to mean something.\n- **Blue-green** keeps the old environment intact, so the new one can be tested with production configuration before the switch, and the switch back is immediate. The price is double capacity during the release and exposure of all users at once after the switch.\n- **Recreate** is the only one of these that never runs two versions together, which is exactly what the last team needs, and it pays with downtime.\n\nShadow traffic is a test technique: no user is served by the new version, so it cannot be the release step asked for in the second situation.',
    productionImplications:
      'The database usually decides how safe a release really is. Rolling, canary and blue-green all run two application versions against one schema, so schema changes must be backward compatible, and an "instant" blue-green rollback stops being instant once the new version has written data that the old one cannot read. Canary analysis should compare the canary with a baseline of the same size over the same period, on error rate, latency percentiles and a business metric, and it should be automated with a clear abort rule. For low-traffic services a canary proves little; feature flags, which separate deployment from release, are often the better instrument for limiting exposure.',
    misconceptions: [
      {
        claim: 'Blue-green makes rollback risk-free.',
        correction:
          'It makes switching traffic back fast. State does not switch back: data written, messages published and caches filled by the new version remain.',
      },
      {
        claim: 'A rolling update is a canary because it also starts with a few instances.',
        correction:
          'A rolling update proceeds as soon as new Pods are ready. A canary holds at a small share and continues only after a comparison of metrics.',
      },
    ],
    modelAnswer:
      'I choose by exposure, rollback speed and cost. For routine, compatible changes a rolling update is enough: no downtime, almost no extra capacity, but both versions run together and going back is another rollout. When I cannot prove a change safe before production, I want a canary: a few percent of real traffic, a comparison of error rate and latency against the current version, and promotion only if they match. When I need to verify a complete environment before users see it and switch back instantly, blue-green, accepting double capacity. And when two versions must never coexist, recreate with planned downtime. In all cases except recreate the schema has to work for both versions, so the release strategy does not replace backward-compatible migrations.',
    followUps: [
      {
        prompt: 'Which signals do you compare during a canary, and for how long, before promoting it?',
        difficulty: 'advanced',
        keyPoints: [
          'Compare the canary with a baseline of the current version under the same traffic and in the same time window, not with history',
          'Error rate, latency percentiles, saturation, and a business metric such as authorisation success rate',
          'Enough requests for a meaningful comparison; low-traffic services need longer or a different technique',
          'Long enough to cover slow effects: cache expiry, scheduled jobs, memory growth',
          'Automated analysis with explicit abort thresholds and automatic rollback',
        ],
      },
      {
        prompt: 'Why is going back in a blue-green release often less instant than it looks?',
        difficulty: 'advanced',
        keyPoints: [
          'Both environments usually share the database, so schema and data changes made for the new version remain',
          'Messages and events already published in a new format are still in queues and topics',
          'Caches, sessions and tokens created by the new version may be unreadable for the old one',
          'So changes must be backward and forward compatible anyway, with expand and contract migrations',
        ],
      },
    ],
    prerequisites: ['Load balancing', 'Backward-compatible schema changes'],
    versions: [],
    references: [
      { title: 'Martin Fowler: BlueGreenDeployment', url: 'https://martinfowler.com/bliki/BlueGreenDeployment.html', kind: 'article' },
      { title: 'Martin Fowler: CanaryRelease', url: 'https://martinfowler.com/bliki/CanaryRelease.html', kind: 'article' },
      { title: 'The Site Reliability Workbook, chapter 16: Canarying Releases', url: 'https://sre.google/workbook/canarying-releases/', kind: 'book' },
      { title: 'Kubernetes documentation: Deployments, Strategy', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'infra-delivery-002',
    tags: ['rolling-update', 'max-surge', 'max-unavailable', 'deployment', 'min-ready-seconds'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Rolling update settings for a service with no spare capacity',
    prompt:
      '`pricing-api` runs 10 replicas, and all 10 are needed to carry peak traffic. The node pool has room for only **two** more Pods of this size.\n\nComplete the Deployment so that during a rollout:\n\n- the number of available Pods never drops below 10,\n- old and new Pods together never number more than 12,\n- a new Pod counts as available only after it has been ready for 20 seconds without a container restart.',
    template: {
      language: 'yaml',
      code: code`
        apiVersion: apps/v1
        kind: Deployment
        metadata:
          name: pricing-api
        spec:
          replicas: 10
          {{ready-field}}: 20
          strategy:
            type: RollingUpdate
            rollingUpdate:
              maxSurge: {{surge}}
              maxUnavailable: {{unavailable}}
          selector:
            matchLabels:
              app: pricing-api
          template:
            metadata:
              labels:
                app: pricing-api
            spec:
              containers:
                - name: app
                  image: registry.example.internal/pricing/pricing-api:5.3.0
                  readinessProbe:
                    httpGet:
                      path: /actuator/health/readiness
                      port: 8080
      `,
    },
    blanks: [
      {
        id: 'ready-field',
        options: [
          {
            id: 'min-ready',
            text: '`minReadySeconds`',
            rationale:
              'Correct. A new Pod counts as available only after it has been ready for this long without any of its containers crashing. The default of 0 makes a Pod available at the moment it becomes ready.',
          },
          {
            id: 'progress-deadline',
            text: '`progressDeadlineSeconds`',
            rationale:
              'This is how long the controller waits for progress before it marks the rollout as failed (600 seconds by default). It does not change when a Pod counts as available.',
          },
          {
            id: 'grace',
            text: '`terminationGracePeriodSeconds`',
            rationale: 'This is a Pod field that bounds graceful shutdown. It is not part of the Deployment spec and has nothing to do with availability of new Pods.',
          },
          {
            id: 'initial-delay',
            text: '`initialDelaySeconds`',
            rationale: 'This is a probe field that delays the first probe after a container starts. It is not valid at this position.',
          },
        ],
        answer: 'min-ready',
      },
      {
        id: 'surge',
        options: [
          {
            id: 'two',
            text: '`2`',
            rationale: 'Correct. At most replicas + maxSurge = 12 Pods exist during the rollout, which is what the node pool can hold.',
          },
          {
            id: 'quarter',
            text: '`25%`',
            rationale: 'A percentage for maxSurge is rounded **up**: 25% of 10 is 2.5, which becomes 3. The controller would create a thirteenth Pod.',
          },
          {
            id: 'zero',
            text: '`0`',
            rationale:
              'Without surge the controller must remove an old Pod before it can create a new one, which requires maxUnavailable of at least 1. With maxUnavailable 0 the API server rejects the combination.',
          },
          {
            id: 'all',
            text: '`100%`',
            rationale: 'This creates a complete second set of 10 Pods at once, similar to blue-green. The node pool has room for two.',
          },
        ],
        answer: 'two',
      },
      {
        id: 'unavailable',
        options: [
          {
            id: 'zero',
            text: '`0`',
            rationale: 'Correct. At least replicas − maxUnavailable = 10 Pods stay available. An old Pod is removed only after a new one has become available.',
          },
          {
            id: 'one',
            text: '`1`',
            rationale: 'This allows the controller to work with 9 available Pods, which is below what peak traffic needs.',
          },
          {
            id: 'quarter',
            text: '`25%`',
            rationale: 'A percentage for maxUnavailable is rounded **down**: 25% of 10 is 2.5, which becomes 2. Availability could drop to 8 Pods.',
          },
        ],
        answer: 'zero',
      },
    ],
    explanation:
      'A rolling update keeps two bounds at all times:\n\n- available Pods ≥ `replicas − maxUnavailable`\n- total Pods ≤ `replicas + maxSurge`\n\nWith `maxUnavailable: 0` and `maxSurge: 2` the bounds are 10 and 12. The controller creates two new Pods, waits until they are **available**, removes two old ones, and repeats five times.\n\nPercentages are converted with **different rounding**: `maxSurge` rounds up and `maxUnavailable` rounds down. The defaults are 25% for both, so for 10 replicas the defaults mean up to 13 Pods and as few as 8 available. The two values cannot both be 0, because the rollout could then neither add nor remove a Pod.\n\n"Available" means ready for at least `minReadySeconds`. With the default of 0, a Pod that passes its readiness probe once and fails a few seconds later has already allowed an old Pod to be removed. Setting it to 20 makes each step wait for 20 seconds of continuous readiness.\n\nOne detail: Pods that are already terminating are not counted. While old Pods spend their grace period shutting down, more than 12 Pods can exist for a short time.',
    productionImplications:
      'The defaults quietly allow every deployment to remove a quarter of the capacity, which matters when deploying at peak. `maxUnavailable: 0` protects capacity only if the surge Pods can be scheduled; without spare room the rollout waits with Pods in `Pending`, which is safe but stuck. All of this arithmetic rests on the readiness probe: without one, a Pod is ready as soon as its container starts, and the rollout removes healthy Pods in favour of ones that cannot serve yet. A stalled rollout is not rolled back automatically. After `progressDeadlineSeconds` the Deployment reports `ProgressDeadlineExceeded`, and the pipeline should check `kubectl rollout status` and decide.',
    misconceptions: [
      {
        claim: '25% means the same number of Pods for maxSurge and maxUnavailable.',
        correction: 'Surge rounds up and unavailable rounds down. For 10 replicas that is 3 and 2; for 3 replicas it is 1 and 0.',
      },
      {
        claim: '`maxUnavailable: 0` guarantees a deployment without failed requests.',
        correction:
          'It guarantees a count of Pods that report ready. Requests still fail if readiness is reported too early or if old Pods do not shut down gracefully.',
      },
    ],
    modelAnswer:
      'During a rolling update the controller keeps at least replicas minus maxUnavailable Pods available and at most replicas plus maxSurge Pods in total. I need ten available and at most twelve, so maxUnavailable is zero and maxSurge is two, as absolute numbers. I avoid percentages here because surge rounds up, so 25 percent of ten would be three, while unavailable rounds down to two. For the third requirement I set minReadySeconds to 20, so a new Pod has to stay ready for 20 seconds before an old one is removed. And I would point out that all of it depends on an honest readiness probe.',
    followUps: [
      {
        prompt: 'A Deployment with 4 replicas uses the default strategy. What are the bounds during a rollout? And with 3 replicas?',
        difficulty: 'intermediate',
        keyPoints: [
          'Defaults are maxSurge 25% and maxUnavailable 25%',
          '4 replicas: surge rounds up to 1, unavailable rounds down to 1, so between 3 available and 5 total',
          '3 replicas: surge 0.75 rounds up to 1, unavailable 0.75 rounds down to 0, so never fewer than 3 available',
          'Small replica counts make percentages behave unevenly; absolute numbers are clearer',
        ],
      },
      {
        prompt: 'The two surge Pods of a rollout never become ready. What happens to traffic, how does Kubernetes report it, and what should the pipeline do?',
        difficulty: 'advanced',
        keyPoints: [
          'With maxUnavailable 0 no old Pod is removed, so the old version keeps serving at full capacity',
          'After progressDeadlineSeconds the Progressing condition becomes False with reason ProgressDeadlineExceeded',
          'Kubernetes does not roll back by itself; the controller keeps retrying',
          'kubectl rollout status returns a non-zero exit code; the pipeline should fail and run rollout undo or redeploy the previous version',
          'Investigate the new Pods with describe and logs before retrying',
        ],
      },
    ],
    prerequisites: ['Deployments and ReplicaSets', 'Readiness probes'],
    versions: [{ tech: 'Kubernetes', range: '1.9+', note: 'apps/v1 Deployments.' }],
    references: [
      { title: 'Kubernetes documentation: Deployments (rolling update strategy, minReadySeconds, progress deadline)', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/', kind: 'official' },
    ],
    hints: ['Write down the two bounds a rolling update maintains in terms of replicas, maxSurge and maxUnavailable.', 'In which direction is each percentage rounded?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'infra-delivery-003',
    tags: ['managed-services', 'build-vs-buy', 'total-cost-of-ownership', 'lock-in', 'operations'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Managed or self-hosted PostgreSQL and Kafka',
    prompt:
      'Your team of six backend engineers runs its services on a managed Kubernetes cluster in a public cloud. A new product line needs PostgreSQL and Kafka. One senior colleague proposes running both on the cluster with operators, arguing that it is cheaper and avoids lock-in. Another wants the cloud provider\'s managed services for both. You are asked for the recommendation.\n\nHow do you decide, and what do you recommend?',
    rubric: [
      { id: 'criteria', text: 'Frames the decision with explicit criteria: operational load, reliability and recovery targets, team skills, total cost, compliance, exit cost', weight: 3, level: 'must' },
      { id: 'tco', text: 'Compares total cost of ownership, including engineering time, on-call, upgrades and recovery testing, not only the price of instances', weight: 2, level: 'must' },
      { id: 'duties', text: 'Names the concrete duties self-hosting brings: backups with point-in-time recovery and restore tests, failover, version upgrades, security patching, disk and capacity management, monitoring', weight: 2, level: 'must' },
      { id: 'recommendation', text: 'Gives a clear recommendation with its assumptions, and says what would change it', weight: 2, level: 'must' },
      { id: 'still-yours', text: 'States what a managed service does not take over: schema and query design, partitioning and retention, client configuration, sizing, access control, cost control', weight: 2, level: 'senior' },
      { id: 'lock-in', text: 'Assesses lock-in concretely: open protocols keep application code portable, exit cost lies in data migration, tooling and proprietary features', weight: 2, level: 'senior' },
      { id: 'limits', text: 'Checks the limits of the managed offering: extensions and superuser access, version lag, configuration knobs, quotas, maintenance windows, network egress cost', weight: 2, level: 'senior' },
      { id: 'focus', text: 'Relates the choice to where the team\'s time creates value, and to scale thresholds or the existence of a platform team that would shift the economics', weight: 2, level: 'staff' },
      { id: 'reversible', text: 'Keeps the decision reversible and recorded: infrastructure as code, standard interfaces, an exit plan, an ADR with revisit conditions', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Decides from the list price of instances alone',
      'Claims that a managed service removes the need for operational knowledge',
      'Treats lock-in as a yes-or-no property without estimating the cost of leaving',
      'Proposes self-hosting stateful systems without saying who is on call and how restores are tested',
      'Lists advantages and disadvantages without recommending anything',
    ],
    explanation:
      'This is a build-versus-buy decision, and a strong answer turns two opinions into criteria.\n\n**What self-hosting really includes.** An operator automates the routine, but the team owns the outcome: backups and point-in-time recovery that have actually been restored, failover behaviour under partial failure, minor and major version upgrades, operating system and image patching, disk growth, rebalancing Kafka partitions, monitoring and the night-time page. For six engineers, a credible on-call for two stateful systems is a large part of the team\'s capacity.\n\n**What "cheaper" compares.** Instance prices favour self-hosting. Total cost adds engineering hours, the risk cost of a failed restore, and the opportunity cost of features not built. The managed premium is often smaller than a fraction of one engineer.\n\n**What lock-in means here.** Both systems speak open protocols: the PostgreSQL wire protocol and the Kafka API. Application code stays portable. The exit cost lies in data migration, surrounding tooling, IAM integration and any proprietary extras. That cost should be estimated and kept low on purpose, not avoided by taking on operations.\n\n**What managed does not solve.** Schema design, slow queries, connection management, partition counts, retention, consumer lag and sizing remain the team\'s work. Managed services also constrain: extensions, superuser access, version availability, configuration, quotas and maintenance windows have to be checked against requirements before deciding.\n\nFor this team the usual recommendation is managed for both, provisioned through infrastructure as code, with an ADR that records the assumptions and the triggers for revisiting: a requirement the managed service cannot meet, costs beyond an agreed threshold, or a platform team that can carry operations for many teams.',
    productionImplications:
      'The failure mode of self-hosting on a small team is rarely the technology; it is the untested path. Backups exist but nobody has restored one, the engineer who set up the operator has left, a major upgrade is postponed for two years. The failure mode of managed services is the unexamined bill and the assumption that someone else is watching: cross-zone traffic, over-provisioned brokers and unlimited retention are common surprises, and the provider will not notice that your consumer lag is growing. Whichever way the decision goes, write down who is paged for what, and test a restore.',
    misconceptions: [
      {
        claim: 'With a Kubernetes operator, running a database is as easy as running a stateless service.',
        correction:
          'An operator automates known procedures. Capacity planning, upgrade testing, recovery drills and diagnosing the cases the operator does not handle remain with the team.',
      },
      {
        claim: 'Using a managed PostgreSQL or Kafka locks the application into the provider.',
        correction:
          'The application speaks an open protocol either way. The lock-in is in operations and in provider-specific features, and its size can be estimated as a migration effort.',
      },
    ],
    modelAnswer:
      'I would not decide on preference; I would put criteria on the table. First, what do we need from these systems: recovery point and recovery time, expected load, compliance constraints. Second, what does each option cost in total. Self-hosting is cheaper per instance, but we would own backups and restore tests, failover, upgrades, patching, disk and capacity, and an on-call rotation for two stateful systems, with six engineers. That is a significant share of the team, taken from the product line we are supposed to build.\n\nOn lock-in, I would be specific. Both are open protocols, so our code is portable. The exit cost is a data migration and some tooling, and I can keep it low by using standard features and infrastructure as code.\n\nSo my recommendation is managed services for both, after checking their limits against our needs: PostgreSQL extensions and versions, Kafka quotas and configuration, network cost. I would be clear that managed does not mean unattended: schema design, query performance, partitioning, retention and cost monitoring stay with us. And I would record it as an ADR with revisit triggers: a hard requirement the managed service cannot meet, cost above a threshold we agree now, or the company creating a platform team that operates data stores for everyone.',
    followUps: [
      {
        prompt: 'Six months later the managed Kafka bill is three times the estimate. What do you examine before reopening the self-hosting discussion?',
        difficulty: 'advanced',
        keyPoints: [
          'Break the bill down: broker hours, storage, and network transfer, especially traffic across availability zones',
          'Retention and replication settings, unused topics and over-provisioned partitions or brokers',
          'Client behaviour: compression and batching, consumers fetching across zones',
          'Pricing options: committed use, tiered storage, a different cluster type',
          'Then compare with an honest self-hosting estimate that includes the same network costs and the people',
        ],
        modelAnswer:
          'I would first find out what we are paying for. Kafka bills usually have three parts: broker capacity, storage and network. Network transfer between availability zones is the common surprise, because replication and consumers reading from brokers in other zones both cross zones. Then I check retention and partition counts, since unlimited retention and generous partitioning translate directly into storage and broker size, and client settings such as compression and batching. After that I look at pricing options like commitments or tiered storage. Only with that breakdown can I compare fairly, because a self-hosted cluster would pay the same network charges and would add our own time. Often the answer is a configuration change, not a migration.',
      },
      {
        prompt: 'Under which conditions would you recommend self-hosting PostgreSQL on Kubernetes after all, and what would have to be in place?',
        difficulty: 'expert',
        keyPoints: [
          'Conditions: required extensions, versions or configuration that no managed offering provides; on-premises or data residency constraints; scale at which a dedicated platform team already exists',
          'A mature operator, storage with known performance and failure semantics, anti-affinity and disruption budgets',
          'Backups to object storage with point-in-time recovery, restored on a schedule',
          'Practised failover and upgrade procedures, and monitoring of replication lag and disk',
          'A named on-call rotation with the skills, and a budget for that work',
        ],
        modelAnswer:
          'I would recommend it when a real requirement forces it or when the organisation is set up for it. Examples are an extension or configuration that no managed offering allows, an environment where the provider\'s service is not available such as on-premises or a restricted region, or a company large enough to have a platform team that runs databases for many product teams, so that the fixed cost is shared. Even then I would insist on preconditions: a mature operator, storage whose performance and failure behaviour we have measured, replicas spread across zones with disruption budgets, continuous backup to object storage with point-in-time recovery that is restored regularly, rehearsed failover and major upgrades, and an on-call rotation of people who can debug PostgreSQL, not only Kubernetes. If we cannot staff that, the requirement has to be challenged instead.',
      },
    ],
    prerequisites: ['StatefulSets and persistent volumes', 'Backup and recovery objectives', 'Architecture decision records'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: StatefulSets', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/', kind: 'official' },
      { title: 'Site Reliability Engineering, chapter 5: Eliminating Toil', url: 'https://sre.google/sre-book/eliminating-toil/', kind: 'book' },
      { title: 'Fundamentals of Software Architecture (Richards, Ford)', kind: 'book', locator: 'Chapter 19, Architecture Decisions' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
