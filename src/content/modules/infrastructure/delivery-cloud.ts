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
  {
    id: 'infra-delivery-010',
    tags: ['terraform', 'infrastructure-as-code', 'plan-review', 'drift', 'destructive-change'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Reviewing a Terraform plan for the production orders database',
    prompt:
      'A pull request on the infrastructure repository of a fictional shop changes the production `orders` database: it doubles the instance size and turns on storage encryption to close a security finding. CI ran `terraform plan` against production and posted the output; the pipeline applies the plan automatically when the pull request is merged. The same change went through the staging pipeline last week, and nobody reported a problem. The author asks you to approve.\n\nReview the change. What would happen if it were merged? What do you require before approving, and how would you deliver the encryption requirement safely? Also say what the first part of the plan output tells you.',
    exhibits: [
      {
        id: 'config',
        kind: 'code',
        language: 'plaintext',
        title: 'database.tf after the change (abridged)',
        code: code`
          resource "aws_db_instance" "orders" {
            identifier              = "orders-prod"
            engine                  = "postgres"
            instance_class          = "db.r6g.xlarge"   # was db.r6g.large
            storage_encrypted       = true              # was false (security finding SEC-212)
            backup_retention_period = 7
            deletion_protection     = false
            skip_final_snapshot     = true
            # delete_automated_backups not set (provider default: true)
            # other arguments unchanged
          }
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'Plan output posted by CI (abridged)',
        command: 'terraform plan -out=tfplan',
        code: code`
          Note: Objects have changed outside of Terraform

          Terraform detected the following changes made outside of Terraform since the
          last "terraform apply" which may have affected this plan:

            # aws_db_instance.orders has changed
            ~ resource "aws_db_instance" "orders" {
                ~ backup_retention_period = 7 -> 14
                  id                      = "db-7QK2ORDERS"
                  # (60 unchanged attributes hidden)
              }

          Terraform used the selected providers to generate the following execution
          plan. Resource actions are indicated with the following symbols:
            ~ update in-place
          -/+ destroy and then create replacement

          Terraform will perform the following actions:

            # aws_cloudwatch_metric_alarm.orders_cpu will be updated in-place
            ~ resource "aws_cloudwatch_metric_alarm" "orders_cpu" {
                ~ threshold = 80 -> 70
                  # (15 unchanged attributes hidden)
              }

            # aws_db_instance.orders must be replaced
          -/+ resource "aws_db_instance" "orders" {
                ~ address                 = "orders-prod.cx81.eu-west-1.rds.amazonaws.com" -> (known after apply)
                ~ backup_retention_period = 14 -> 7
                ~ id                      = "db-7QK2ORDERS" -> (known after apply)
                  identifier              = "orders-prod"
                ~ instance_class          = "db.r6g.large" -> "db.r6g.xlarge"
                ~ storage_encrypted       = false -> true # forces replacement
                  # (38 unchanged attributes hidden)
              }

          Plan: 1 to add, 1 to change, 1 to destroy.
        `,
      },
    ],
    rubric: [
      { id: 'replacement', text: 'Reads the plan correctly: "must be replaced", the -/+ symbol and "# forces replacement" on storage_encrypted mean the production database is destroyed and a new, empty one is created; the instance size alone would have been an in-place update', weight: 3, level: 'must' },
      { id: 'no-guard', text: 'Notices that nothing stops the delete or keeps a copy: deletion_protection is false, skip_final_snapshot is true, delete_automated_backups is left at its default of true, there is no prevent_destroy, and the apply runs automatically on merge', weight: 3, level: 'must' },
      { id: 'reject-split', text: 'Rejects the pull request as it stands and splits it: the instance size goes alone as an in-place change, encryption becomes a planned migration', weight: 2, level: 'must' },
      { id: 'drift', text: 'Reads the drift note: someone raised backup retention to 14 days outside Terraform and the plan would set it back to 7; asks who and why, then either codifies 14 or reverts it deliberately', weight: 2, level: 'must' },
      { id: 'guards', text: 'Adds guards for stateful resources: prevent_destroy, provider deletion protection, a final snapshot, delete_automated_backups = false, and a pipeline rule that stops for human approval when a plan deletes or replaces a protected resource', weight: 2, level: 'senior' },
      { id: 'migration', text: 'Plans encryption as a migration: an encrypted copy of a snapshot restored to a new instance, or a replication-based switch, with a cut-over window, verification, keeping the old instance for the recovery window because point-in-time history does not carry over, and only then retiring the old instance and updating the Terraform state', weight: 2, level: 'senior' },
      { id: 'cbd', text: 'Explains create_before_destroy correctly: it only reverses the order of create and destroy, does not copy data, and would fail here because the new instance needs the same unique identifier', weight: 2, level: 'senior' },
      { id: 'parity', text: 'Asks whether the staging plan showed the same replacement (if it did, the staging database was silently recreated; if not, staging was built differently), and proposes environment parity: one module, per-environment variables and state, the same pipeline applying the reviewed saved plan with state locking', weight: 2, level: 'staff' },
      { id: 'limits', text: 'Knows the limits of prevent_destroy: it does not protect a resource whose block is removed from the configuration, so it is combined with provider-side protection and backups', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Approves because the change "only" turns on encryption and resizes the instance',
      'Proposes adding create_before_destroy as the fix for data loss',
      'Ignores the drift note or assumes the plan output is only about the code change',
      'Suggests running the apply at night so that fewer users notice',
      'Relies on recreating the data from application logs after the fact',
    ],
    explanation:
      '**Read the symbols first.** A plan shows `~` for an in-place update and `-/+` for a replacement: destroy the existing object, then create a new one. The header "must be replaced" and the annotation `# forces replacement` name the attribute responsible. Here it is `storage_encrypted`: the provider marks it as an argument that cannot be changed on an existing instance, which matches AWS, where encryption can only be chosen when an RDS instance is created. The instance class change on its own would have been an in-place update; bundling it with encryption hides it inside a replacement.\n\n**What the apply would do.** It destroys `orders-prod` and creates a new, empty instance with the same identifier. The plan shows the `address` as "known after apply", as it does for any replacement, so it cannot tell you where clients will connect; what is certain is that the database behind the name is empty. With `deletion_protection = false`, AWS does not refuse the delete. With `skip_final_snapshot = true`, no final snapshot is taken. `delete_automated_backups` is not set, and the provider\'s default is `true`, so the automated backups, and with them point-in-time recovery, are removed together with the instance. There is no `prevent_destroy`, so Terraform does not refuse either, and the pipeline applies on merge. Unless a manual snapshot or a separate backup copy exists, the data may be unrecoverable.\n\n**What the first block says.** "Objects have changed outside of Terraform" is drift: someone changed backup retention from 7 to 14 days, perhaps during an incident. The plan proposes to set it back to 7, because the configuration says 7. That decision belongs to a person: codify 14 if it was right, or revert it on purpose. A `-refresh-only` plan and apply records the real value in the state without changing infrastructure, but the configuration still has to be updated.\n\n**Guards.**\n\n- `lifecycle { prevent_destroy = true }` makes Terraform reject any plan that would destroy the resource. It is configuration, not state: if someone deletes the resource block, the protection goes with it.\n- Provider-side `deletion_protection = true` makes the cloud API refuse the delete whatever the tool does.\n- `skip_final_snapshot = false` (with a `final_snapshot_identifier`) keeps a last copy if a delete does happen, and `delete_automated_backups = false` keeps the automated backups after the instance is gone.\n- A pipeline policy that stops for approval when a plan deletes or replaces a protected resource catches the case before apply.\n\n**create_before_destroy is not the answer.** It reverses the order (create the new object, then destroy the old) to avoid a gap for replaceable resources. It does not move data, and Terraform cannot know about unique-name constraints: a second instance named `orders-prod` cannot exist next to the first, so this replacement would fail anyway.\n\n**Delivering encryption.** Treat it as a database migration: snapshot the instance, make an encrypted copy of the snapshot, restore a new instance from it (or use the provider\'s replication or blue-green features to shorten the switch; AWS notes that point-in-time history does not carry over to the new instance after a blue/green switchover, so keep the old one for the recovery window), verify, change the connection configuration in a planned window, then retire the old instance and bring the state in line, for example by importing the new instance or renaming resources in the configuration.\n\n**Parity.** The same change went through staging without complaint. If staging uses the same module, its plan should have shown the same replacement: either the staging database was destroyed and recreated without anyone noticing, or staging was built differently (for example already encrypted). Both are findings.',
    productionImplications:
      'Destructive plans are rarely spotted in a long diff; they are spotted by tooling and by habit. Make CI summarise every plan by action, fail or require a second approver when a protected resource would be deleted or replaced, and apply only the saved plan that was reviewed, so the apply cannot differ from what was approved. Keep provider-side deletion protection on every stateful resource, because it survives mistakes in the tool and in the code. Run scheduled drift checks so that manual changes surface as their own review, not as a surprise line inside an unrelated change.',
    misconceptions: [
      {
        claim: 'Terraform updates resources in place whenever it can, so a plan for an existing database never deletes data.',
        correction:
          'It updates in place only when the provider supports changing that argument. Otherwise it plans a replacement, which for a database means a new, empty instance unless something else restores the data.',
      },
      {
        claim: 'prevent_destroy permanently protects a resource.',
        correction:
          'It rejects plans that destroy the resource while the setting is in the configuration. Removing the resource block removes the protection, which is why provider-side deletion protection and backups are still needed.',
      },
      {
        claim: 'create_before_destroy makes replacements safe for stateful resources.',
        correction:
          'It only changes the order of create and destroy. The new object starts empty, and unique-name constraints can make the create fail.',
      },
    ],
    modelAnswer:
      'I would not approve this. The plan says the orders database must be replaced, and the annotation shows why: storage encryption forces replacement, because an existing RDS instance cannot be encrypted in place. So merging destroys the production database and creates an empty one under the same name. Nothing stops it or keeps a copy: deletion protection is off, the final snapshot is skipped, automated backups are deleted with the instance by the provider\'s default, there is no prevent_destroy, and the pipeline applies on merge.\n\nI would split the change. The instance size goes on its own, and the plan for that should show an in-place update. Encryption becomes a migration: snapshot, encrypted copy, restore to a new instance, verify, switch the connection in a planned window, retire the old one and fix up the state. Separately I want guards on every stateful resource: prevent_destroy, deletion protection on, final snapshot on, automated backups retained, and a pipeline rule that stops for approval on any delete or replace.\n\nThe first block of the output is drift. Someone set backup retention to 14 days outside Terraform, and this plan would quietly set it back to 7. I would find out why, and either put 14 in the code or revert it deliberately. Finally I would look at last week\'s staging plan: with the same module it should have shown the same replacement, so either staging lost its data without anyone noticing, or it was built differently.',
    followUps: [
      {
        prompt: 'Two engineers merge infrastructure changes to the same state within a minute of each other. What protects the state, and what can still go wrong?',
        difficulty: 'intermediate',
        keyPoints: [
          'A backend with locking makes Terraform lock the state for every operation that could write it; a second run fails or waits instead of continuing',
          'Locking prevents concurrent writes, not stale reviews: a plan reviewed before the other merge may no longer describe reality',
          'Applying a saved plan fails if the state changed since the plan was made, which forces a fresh plan and review',
          'One pipeline per state that serialises applies avoids most of this; force-unlock only for your own stuck lock',
        ],
        modelAnswer:
          'With a backend that supports locking, Terraform locks the state for any operation that could write it, and if it cannot get the lock it does not continue, so two applies cannot write the state at the same time. What locking does not fix is a stale review: the plan I approved was computed before the other change landed. Applying a saved plan helps, because Terraform refuses a saved plan when the state has changed since, which forces a new plan and a new look. In practice I serialise applies in one pipeline per state and treat force-unlock as a last resort for my own stuck lock, since unlocking someone else\'s can create two writers.',
      },
      {
        prompt: 'How do you keep staging and production consistent enough that a plan reviewed in staging predicts production?',
        difficulty: 'advanced',
        keyPoints: [
          'One module used by every environment, with differences only in variables (sizes, counts), never in structure',
          'Separate state per environment, applied by the same pipeline in order: staging first, then production',
          'Scheduled drift detection in both, so neither diverges by hand',
          'Review the production plan anyway, because data, sizes and drift still differ',
        ],
        modelAnswer:
          'I use one module for every environment and allow differences only through variables such as instance sizes and replica counts, never through different resources or arguments like encryption. Each environment has its own state, and the same pipeline applies to staging first and to production afterwards, so a replacement shows up in staging before it can reach production. Drift detection runs on a schedule in both, because a hand change in either breaks the comparison. And I still read the production plan, since the data, the sizes and any drift are different there; parity makes surprises rare, not impossible.',
      },
    ],
    prerequisites: ['Infrastructure as code', 'Terraform state and plans', 'Database backups'],
    versions: [
      { tech: 'Terraform', range: '1.x', note: 'Plan symbols, lifecycle arguments and refresh-only mode as documented for Terraform 1.x; -refresh-only needs 0.15.4 or later.' },
    ],
    references: [
      { title: 'Terraform documentation: terraform plan command', url: 'https://developer.hashicorp.com/terraform/cli/commands/plan', kind: 'official' },
      { title: 'Terraform documentation: The lifecycle meta-argument', url: 'https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle', kind: 'official' },
      { title: 'Terraform tutorial: Manage resource drift', url: 'https://developer.hashicorp.com/terraform/tutorials/state/resource-drift', kind: 'official' },
      { title: 'Terraform documentation: State locking', url: 'https://developer.hashicorp.com/terraform/language/state/locking', kind: 'official' },
      { title: 'AWS documentation: Encrypting Amazon RDS resources (limitations)', url: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html', kind: 'official' },
      { title: 'Terraform AWS provider: aws_db_instance resource', url: 'https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/db_instance', kind: 'official' },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: 'cf6ac5a8b2813c1f',
    },
  },
  {
    id: 'infra-delivery-011',
    tags: ['managed-services', 'quotas', 'throttling', 'failover', 'at-least-once'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A managed queue that throttled during a sale',
    prompt:
      'An order service publishes an event to a managed message queue for every order. The queue is offered by Nimbus, a fictional cloud provider; excerpts from its documentation are in the exhibit. The service writes the order to its database, then publishes the event from the request thread, retrying immediately up to five times on any error.\n\nTwo things went wrong this quarter:\n\n1. During a sale the publish rate reached 450 requests per second. Publishes failed with HTTP 429, checkout latency rose sharply, and about 2% of orders were saved without their event ever being published.\n2. The consumer was down for five days over a holiday. When it came back, some events were gone.\n\nThe team says the provider failed them. Write your analysis: what did the provider guarantee, what did it not, and what do you change?',
    exhibits: [
      {
        id: 'provider-docs',
        kind: 'table',
        title: 'Nimbus Queue documentation (excerpts, fictional provider)',
        columns: ['Topic', 'Documented behaviour'],
        rows: [
          ['Delivery', 'At least once: a message can be delivered more than once. Ordering within a queue is best effort.'],
          ['Throughput', '300 send requests per second per queue. Requests above the quota receive HTTP 429 with a Retry-After header. Quota increases are requested from support and usually take two business days.'],
          ['Availability', 'Replicated across three zones. During maintenance or a zone failover, clients may see connection resets and errors for up to 60 seconds. Monthly availability commitment of 99.9%, with service credits as the only remedy.'],
          ['Retention', 'Messages are kept for 4 days and then deleted, whether or not they were consumed.'],
          ['Backups', 'None. The queue is not intended as a system of record.'],
        ],
        caption: 'Nimbus and its numbers are invented for this question; real providers document similar properties in their own terms.',
      },
    ],
    rubric: [
      { id: 'guaranteed', text: 'States what the provider promised and delivered: the 429 at 300 requests per second, at-least-once delivery, deletion after 4 days, errors for up to 60 seconds in a failover, credits as the only remedy for missed availability', weight: 3, level: 'must' },
      { id: 'not-guaranteed', text: 'States what it never promised: absorbing traffic above the quota, keeping unconsumed messages beyond retention, exactly-once delivery, backups, or keeping the team\'s events durable before a send succeeds', weight: 2, level: 'must' },
      { id: 'lost-events', text: 'Locates the lost 2% in the team\'s design: a database write followed by a separate publish with bounded retries can lose the event; fixes it with a transactional outbox relayed asynchronously', weight: 3, level: 'must' },
      { id: 'backoff', text: 'Replaces immediate retries in the request thread with backoff that honours Retry-After, off the request path, so throttling does not amplify itself or hold checkout threads', weight: 2, level: 'must' },
      { id: 'capacity', text: 'Treats the quota as a capacity limit: forecasts peaks, requests increases two business days ahead, alerts on approaching it, and considers sending fewer requests (batching if the API offers it, or splitting across queues if ordering allows)', weight: 2, level: 'senior' },
      { id: 'retention', text: 'Monitors consumer lag and the age of the oldest message against the 4-day retention, with an alert long before it, and keeps the outbox or another store of record so events can be replayed', weight: 2, level: 'senior' },
      { id: 'idempotent', text: 'Makes consumers idempotent because duplicates are documented behaviour, and does not rely on ordering', weight: 2, level: 'senior' },
      { id: 'readiness', text: 'Turns the provider\'s documented limits into readiness checks and a shared-responsibility note: what the provider runs, what the team must design for', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Concludes that the provider broke its guarantees without checking what it documented',
      'Proposes more or faster retries to get through the throttling',
      'Plans to switch providers without changing the publish design',
      'Treats the 99.9% commitment as a design input that removes the need for client-side handling',
    ],
    explanation:
      'The useful way to read a managed service is as a contract with two columns: what the provider runs and promises, and what stays with the customer.\n\n**What was promised, and was kept.** Above 300 send requests per second the queue answers 429 with a Retry-After header; at 450 per second that is exactly what happened. Unconsumed messages are deleted after 4 days; a five-day consumer outage therefore loses messages by design. Delivery is at least once and ordering is best effort, so duplicates and reordering are normal. A failover can produce up to a minute of errors. The availability commitment is a billing promise: credits, not engineering.\n\n**What was never promised.** The provider never said it would absorb load above the quota, keep messages past retention, deliver exactly once, or back anything up. And it cannot protect an event the service never managed to send.\n\n**Where the 2% went.** The service writes the order and then publishes from the request thread. When all retries fail, the order exists and its event does not. This is the classic dual-write gap, and it is the team\'s design, not the provider\'s failure. A **transactional outbox** fixes it: write the event to an outbox table in the same transaction as the order, and let a relay publish it asynchronously, retrying with backoff until it succeeds. The request no longer waits for the queue, and no event is lost while the queue throttles or fails over.\n\n**Why latency rose.** Five immediate retries on a 429 multiply the request rate while the queue is already refusing it, and each retry holds a checkout thread. Retries belong off the request path, with exponential backoff and jitter, and they should honour Retry-After.\n\n**Designing for the documented limits.**\n\n- Forecast peaks and request quota increases ahead of time, given the two-day lead; alert well before the quota.\n- Reduce request count where the API allows, for example by batching, or spread load across queues if ordering permits.\n- Alert on consumer lag and on the age of the oldest message, with a threshold far below the 4-day retention; the outbox doubles as a replay source.\n- Make consumers idempotent, for example by recording processed event ids.\n\nNone of this is specific to Nimbus. Amazon SQS, for example, documents a default retention of 4 days (at most 14), a limit of 300 calls per second per partition for FIFO queues outside high-throughput mode, and batches of up to 10 messages per request. Real providers publish the same kinds of facts (quotas, throttling responses, retention, failover behaviour, and a shared-responsibility split), and reading them before launch is part of a readiness review.',
    productionImplications:
      'Managed services fail in documented ways, and incidents usually come from not reading the documentation, not from the provider breaking it. Keep a short page per managed dependency: quotas and how they are raised, throttling responses, failover behaviour and its duration, retention, backup and restore options, and which side is responsible for what. Turn each line into an alert or a client behaviour. Quotas deserve a capacity forecast like any other resource, with the provider\'s lead time built in.',
    misconceptions: [
      {
        claim: 'A managed queue is durable storage for events.',
        correction:
          'It keeps messages for its documented retention and may offer no backups. The system of record for events is something the team owns, such as an outbox table.',
      },
      {
        claim: 'A 99.9% availability commitment means the client does not need to handle provider errors.',
        correction:
          'It defines when credits are owed. Throttling, failovers and maintenance still produce errors that clients must retry, buffer or degrade around.',
      },
    ],
    modelAnswer:
      'I would start from what Nimbus documented, because by its own terms it behaved correctly. It throttles at 300 sends per second with a 429 and a Retry-After header, and we sent 450. It deletes messages after four days, and our consumer was away for five. It never promised to absorb load above the quota, to keep unconsumed messages, or to back anything up.\n\nThe lost two percent is ours. We write the order and then publish in a separate step with a handful of immediate retries, so when the queue refuses, the order exists without its event. I would move to a transactional outbox: the event is written in the same transaction as the order and a relay publishes it with backoff that honours Retry-After. That also takes the queue out of the checkout path, which is why latency rose: five immediate retries multiplied our load while holding request threads.\n\nThen I treat the documented limits as design inputs. We forecast sale peaks and request a higher quota at least two business days ahead, alert when we approach it, and send fewer requests where the API allows batching. We alert on the age of the oldest message long before four days, and keep the outbox so events can be replayed. Consumers become idempotent, since duplicates are documented. Finally, these limits go into our readiness checklist so the next managed service is read before launch, not after.',
    followUps: [
      {
        prompt: 'During a zone failover the queue returns errors for about a minute. With the outbox in place, what does the customer see, and what do you monitor?',
        difficulty: 'intermediate',
        keyPoints: [
          'Checkout is unaffected because the order and the outbox row commit locally',
          'The relay retries with backoff; events are delayed by about a minute, not lost',
          'Monitor outbox backlog size and the age of the oldest unsent row, with an alert threshold',
          'Consumers may receive duplicates after the failover and must be idempotent',
        ],
        modelAnswer:
          'The customer sees nothing, because checkout only commits the order and the outbox row to our own database. The relay gets errors for about a minute, backs off and retries, so events arrive a minute late instead of being lost. What I watch is the outbox: how many rows are unsent and how old the oldest one is, with an alert if the age passes a few minutes. After the failover some events may be delivered twice, for example when a send succeeded but the acknowledgement was lost, so the consumers have to treat event ids idempotently.',
      },
      {
        prompt: 'The same team now wants a managed cache in front of its product catalogue. Which documented properties would you check before relying on it?',
        difficulty: 'advanced',
        keyPoints: [
          'Eviction policy and memory limits: what is dropped when it is full',
          'Failover behaviour: whether data survives a failover and how long clients see errors',
          'Connection and request limits per node or plan, and the throttling response',
          'Maintenance windows and whether they cause restarts or failovers',
          'The application must work, slower, with a cold or absent cache; the database must survive the load of a cold start',
        ],
        modelAnswer:
          'I would read the same columns as for the queue. What happens when memory is full, meaning which keys are evicted. What a failover does: whether the replica has the data, how long clients see errors, and whether the endpoint changes. The limits on connections and operations for our plan, and how the service signals throttling. When maintenance happens and whether it restarts nodes. Then I design for the worst documented case: the catalogue must keep working, slower, with an empty cache, and the database must be able to take the load of a cold start, ideally with request coalescing so a thousand misses on one key become one query.',
      },
    ],
    prerequisites: ['Message queues and delivery guarantees', 'Transactional outbox', 'Retries with backoff'],
    versions: [],
    references: [
      { title: 'Amazon SQS documentation: Message quotas (retention, throughput, batching)', url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html', kind: 'official' },
      { title: 'Supabase documentation: Shared responsibility model', url: 'https://supabase.com/docs/guides/deployment/shared-responsibility-model', kind: 'official' },
      { title: 'Microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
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
      fingerprint: '03e89ddd34b02c4a',
    },
  },
])
