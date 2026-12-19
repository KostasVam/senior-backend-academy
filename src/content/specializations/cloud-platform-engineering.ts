import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'cloud-platform-engineering',
  kind: 'track',
  title: 'Cloud and platform engineering',
  summary:
    'Containers from their Linux mechanisms, Kubernetes from reconciliation to failure modes, delivery pipelines that promote by digest, cloud architecture from provider documentation, Terraform, and observability with SLOs, practised in eight local labs that end with deploying, breaking and restoring the ferry service.',
  audience:
    'Backend engineers who ship services onto containers and Kubernetes and want to own the path to production. Assumes you can build a service with a database and read basic Linux and network output.',
  foundations: ['process', 'file-descriptor', 'tcp-connection', 'dns-resolution', 'ip-addressing-and-routing'],
  objectives: [
    'Explain what a container is in terms of namespaces, cgroups and image layers, and build an image you would defend in a review.',
    'Predict what Kubernetes controllers do after a change or a failure, and diagnose Pending, CrashLoopBackOff, OOMKilled and not-ready Pods from their evidence.',
    'Design a pipeline that builds once, tests the built artifact and promotes it by digest with least-privilege, pinned dependencies.',
    'Lay out a service on a cloud provider\'s network and identity model from its documentation, and say who is responsible for what.',
    'Manage infrastructure with modules, separate environments and reviewed plans, and protect stateful resources from replacement.',
    'Instrument a service with bounded metrics, traces and correlated logs, and page on error-budget burn rather than causes.',
    'Back up and restore a database, check the restore for correctness, and find what it lost.',
  ],
  stages: [
    {
      id: 'containers',
      title: 'Linux mechanisms and containers',
      summary:
        'A container is a process with namespaces, cgroup limits and a layered filesystem. Read those mechanisms, then build a multi-stage image that runs as non-root, receives SIGTERM and keeps its secrets out of its layers, and run it with a database in Compose.',
      concepts: ['container-isolation', 'container-images', 'network-diagnostic-tools'],
      steps: [
        { kind: 'lesson', ref: 'containers-from-linux-mechanisms', why: 'Namespaces, cgroups v2, PID 1 and signals, and what Docker Desktop\'s VM changes.' },
        { kind: 'project', ref: 'cloud-platform-lab/network', why: 'Tell a DNS failure, a refused connection and a slow application apart from evidence.' },
        { kind: 'lesson', ref: 'container-image-engineering', why: 'Build context, layer cache, multi-stage builds, digests, entrypoints, non-root users and secrets.' },
        { kind: 'lesson', ref: 'container-networking-storage-compose', why: 'Networks and DNS between containers, volumes, health checks and readiness in Compose.' },
        { kind: 'project', ref: 'cloud-platform-lab/containers', why: 'After lab 1: the ferry service as an image you would defend, with PostgreSQL in Compose.' },
      ],
      practice: ['infrastructure/containers'],
    },
    {
      id: 'kubernetes',
      title: 'Kubernetes fundamentals',
      summary:
        'Kubernetes stores what you declared and its controllers keep changing the cluster until it matches. Deploy the ferry service with a StatefulSet database, a Secret, probes and resources, and watch a deleted Pod come back and a rolling update drop no request.',
      concepts: ['kubernetes-workloads', 'kubernetes-service-networking'],
      steps: [
        { kind: 'lesson', ref: 'kubernetes-declarative-reconciliation', why: 'The control plane, controllers and the kubelet: desired against observed state.' },
        { kind: 'lesson', ref: 'kubernetes-workloads-services-config', why: 'Workloads, Services and endpoints, configuration, volumes and the three probes.' },
        { kind: 'project', ref: 'cloud-platform-lab/kubernetes', why: 'After labs 1 and 2: the ferry service on a local cluster, reconciled and rolled out.' },
      ],
      practice: ['infrastructure/kubernetes'],
    },
    {
      id: 'kubernetes-operations',
      title: 'Kubernetes failures, isolation and scaling',
      summary:
        'Requests and limits decide scheduling and termination; status, events and logs tell the failure states apart. Repair six failing workloads, then prove that a NetworkPolicy blocks, an autoscaler scales and an identity can only read.',
      concepts: ['kubernetes-scheduling-resources', 'kubernetes-access-control'],
      steps: [
        { kind: 'lesson', ref: 'kubernetes-scheduling-resources-failures', why: 'Requests, limits, QoS, the failure states, graceful termination, rollouts, autoscaling and disruption budgets.' },
        { kind: 'lesson', ref: 'kubernetes-access-isolation-packaging', why: 'RBAC, NetworkPolicy and its enforcement, Ingress against Gateway, Helm against Kustomize.' },
        { kind: 'incident', ref: 'incident-k8s-oomkilled', why: 'Pods restart although the heap is never full: limits against the working set.' },
        { kind: 'project', ref: 'cloud-platform-lab/troubleshooting', why: 'After lab 3: six real failures diagnosed and repaired, and three cluster features proved.' },
      ],
      practice: ['infrastructure/kubernetes'],
    },
    {
      id: 'delivery',
      title: 'Pipelines, promotion and releases',
      summary:
        'What reaches production should be what was tested. Build once, test the artifact, publish only from the main branch, promote by digest, pin every action and give the token no more than it needs; then choose how the release reaches users and how it is undone.',
      concepts: ['ci-cd-pipelines', 'gitops-reconciliation', 'deployment-strategies', 'software-supply-chain'],
      steps: [
        { kind: 'lesson', ref: 'cicd-pipelines-and-artifact-promotion', why: 'Stages and gates, promotion by digest, permissions, pinning, flaky tests and rollback criteria.' },
        { kind: 'lesson', ref: 'security-supply-chain', why: 'Lockfiles, pinning, SBOMs and advisory triage.' },
        { kind: 'lesson', ref: 'gitops-and-release-management', why: 'Push against pull deployment, a reconciler, drift, and what a revert cannot undo.' },
        { kind: 'lesson', ref: 'databases-online-schema-migration', why: 'Why database changes need their own release plan.' },
        { kind: 'project', ref: 'cloud-platform-lab/pipeline', why: 'After lab 2: a pipeline that promotes by digest, a workflow review and a Helm chart that rolls back.' },
      ],
      practice: ['infrastructure/delivery-cloud'],
    },
    {
      id: 'cloud',
      title: 'Cloud architecture and provider literacy',
      summary:
        'Networks, identity and managed services, provider-neutral first and then on AWS and GCP with Azure for orientation, read from the providers\' documentation. Nothing here creates an account or a resource; the skill is reading what a service guarantees and what it leaves to you.',
      concepts: ['cloud-networking', 'cloud-identity-access', 'managed-service-semantics'],
      steps: [
        { kind: 'lesson', ref: 'cloud-architecture-fundamentals', why: 'Regions and zones, networks, routing, load balancers, identity, shared responsibility and cost drivers.' },
        { kind: 'lesson', ref: 'cloud-provider-literacy', why: 'AWS and GCP in depth and Azure for orientation: responsibilities and meaningful differences.' },
        { kind: 'lesson', ref: 'system-design-storage-selection', why: 'Choosing a managed store by its guarantees.' },
      ],
      practice: ['infrastructure/delivery-cloud'],
    },
    {
      id: 'infrastructure-as-code',
      title: 'Infrastructure as code',
      summary:
        'State, plans and drift, then modules, environments, import and the protection of stateful resources. Manage the lab cluster with Terraform, refuse any other cluster, and review a plan from its JSON before applying it.',
      concepts: ['infrastructure-as-code', 'iac-modules-environments'],
      steps: [
        { kind: 'lesson', ref: 'infrastructure-as-code-and-managed-services', why: 'State, plans, drift and a managed service\'s failure semantics.' },
        { kind: 'lesson', ref: 'terraform-in-practice', why: 'Modules, environments, import, moved blocks, sensitive values in state and plan review in CI.' },
        { kind: 'project', ref: 'cloud-platform-lab/terraform', why: 'After lab 3: a module per environment against the lab cluster, drift, import and a reviewed plan.' },
      ],
      practice: ['infrastructure/delivery-cloud'],
    },
    {
      id: 'observability',
      title: 'Observability, SLOs and alerting',
      summary:
        'Metrics with bounded labels, traces that cross services without personal data, logs that carry the trace id, and alerts that page on error-budget burn. Inject latency and failures into two services and watch which signal answers which question.',
      concepts: ['metrics-instrumentation', 'distributed-tracing', 'slo-alerting', 'application-logging'],
      steps: [
        { kind: 'lesson', ref: 'observability-instrumentation', why: 'Metric types, cardinality, percentiles from buckets, trace context, the Collector and correlated logs.' },
        { kind: 'lesson', ref: 'slo-alerting-and-dashboards', why: 'SLIs, error budgets, multi-window burn-rate alerts and dashboards built around a question.' },
        { kind: 'lesson', ref: 'performance-latency-attribution', why: 'Reading a trace along the critical path.' },
        { kind: 'project', ref: 'cloud-platform-lab/observability', why: 'After lab 2: instrument, alert and observe two services under injected faults.' },
        { kind: 'design', ref: 'design-observability-platform', why: 'The same signals at platform scale: ingestion, sampling, cardinality, retention, tenants and cost.' },
      ],
      practice: ['sre/observability', 'sre/reliability-targets'],
    },
    {
      id: 'recovery',
      title: 'Production readiness and recovery',
      summary:
        'A restored database that is up is not a database that is right. Deploy the ferry service for disruption and loss, restore it after losing its volume, check its invariants, find the paid bookings the restore lost, and write down what is still missing before production.',
      concepts: ['database-backup-recovery', 'production-readiness', 'reconciliation'],
      steps: [
        { kind: 'lesson', ref: 'databases-backup-and-pitr', why: 'Backup kinds, point-in-time recovery, RPO and RTO, and verified restores.' },
        { kind: 'lesson', ref: 'reliability-production-readiness', why: 'Blockers against accepted risks, and the evidence a readiness review needs.' },
        { kind: 'project', ref: 'cloud-platform-lab/capstone', why: 'After labs 4 to 7: disruption budgets, a verified backup, a restore, a correctness check and reconciliation.' },
      ],
      practice: ['sre/incident-recovery'],
    },
  ],
  advanced: ['capacity-and-headroom', 'multi-region-trade-offs'],
  goalId: 'cloud-platform-engineering',
  projects: [
    { ref: 'cloud-platform-lab', why: 'Eight local labs, from a process to a deployed, observed, broken and restored service.' },
    { ref: 'ferry-reservation', why: 'The service the labs operate; building it first is optional.' },
  ],
  capstone: { project: 'cloud-platform-lab', why: 'The last lab deploys, observes, breaks and restores the ferry service, and asks what is still missing before production.' },
  boundaries: [
    'No cloud account is used: AWS, GCP and Azure are learned from their documentation, and nothing is deployed to them.',
    'One local kind node teaches Kubernetes mechanisms, not high availability, real load balancers or multi-zone storage.',
    'Ingress, Gateway API, Argo CD, Flux and Jenkins are taught, not run.',
    'Lab results are self-reported practice; mastery comes only from questions, diagnoses and design rubrics. Nothing here is a certification.',
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims'],
    fingerprint: '074f79149f7e9f89',
    limitations:
      "Part 7E. Second-model review, one round: stage order, prerequisites and the after-lab notes checked against each lab's dependencies and the specialization rules; no changes needed. Time estimates not measured. No human review. Part 9A: only goalId was added since; fingerprint recomputed, not reviewed again.",
  },
})
