import { defineKnowledge } from '../../define'

/**
 * Part 7E: Kubernetes concepts. The Linux and container foundations they build on are in
 * linux-infrastructure.ts and operating-systems.ts; the executable practice is the
 * cloud-platform-lab project (labs 3, 4 and 8).
 */
export default defineKnowledge([
  {
    id: 'kubernetes-workloads',
    title: 'Kubernetes workloads and reconciliation',
    aliases: ['Deployment', 'StatefulSet', 'ReplicaSet', 'Job', 'controller', 'desired state', 'probes', 'kubectl apply', 'rollout', 'Helm', 'Kustomize'],
    domain: 'linux-infrastructure',
    summary:
      'Kubernetes stores desired state as API objects, and controllers keep changing the cluster until what runs matches it. Workload objects (Deployment, StatefulSet, Job) describe Pods to run, and probes tell the kubelet when a container has started, is ready for traffic, or must be restarted.',
    modules: [{ module: 'infrastructure', subtopic: 'kubernetes' }],
    objectives: [
      { id: 'k8s-reconcile', level: 2, text: 'Explain how a controller reconciles observed state with desired state, and predict what happens when a Pod of a Deployment is deleted or its node fails.', relevance: 'essential' },
      { id: 'k8s-workload-choice', level: 1, text: 'Match a workload to a Deployment, StatefulSet, DaemonSet, Job or CronJob by what it needs from its controller.', relevance: 'essential' },
      { id: 'k8s-probes', level: 2, text: 'Choose startup, readiness and liveness probes for a service, and explain what each failure does to traffic and to the container.', relevance: 'essential' },
      { id: 'k8s-config-secrets', level: 2, text: 'Deliver configuration and credentials to a Pod with ConfigMaps and Secrets, and explain when a change reaches a running container and what base64 does not protect.', relevance: 'expected' },
      { id: 'k8s-stateful', level: 3, text: 'Choose between a Deployment and a StatefulSet for a workload, and explain what a StatefulSet guarantees about identity and storage, and what it does not.', relevance: 'expected' },
      { id: 'k8s-rollout', level: 3, text: 'Follow a Deployment rollout through its surge and unavailability limits and its Progressing condition, and explain what rollout undo restores and what it leaves unchanged.', relevance: 'expected' },
      { id: 'k8s-packaging', level: 3, text: 'Choose between Helm and Kustomize to produce a service\'s manifests for several environments, and explain how each is reviewed and reverted.', relevance: 'advanced' },
    ],
    prerequisites: ['container-images', 'container-isolation'],
    related: ['deployment-strategies', 'production-readiness'],
    resources: [
      { kind: 'primer', id: 'infrastructure/kubernetes' },
    ],
    assessments: [
      { kind: 'question', id: 'infra-kubernetes-006', objective: 'k8s-reconcile', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-013', objective: 'k8s-reconcile', dimensions: ['mechanism', 'application'] },
      { kind: 'question', id: 'infra-kubernetes-014', objective: 'k8s-reconcile', dimensions: ['troubleshooting', 'transfer'] },
      { kind: 'question', id: 'infra-kubernetes-015', objective: 'k8s-reconcile', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-004', objective: 'k8s-workload-choice', dimensions: ['recognition'] },
      { kind: 'question', id: 'infra-kubernetes-001', objective: 'k8s-probes', dimensions: ['troubleshooting', 'application'] },
      { kind: 'question', id: 'infra-kubernetes-018', objective: 'k8s-probes', dimensions: ['application', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-005', objective: 'k8s-config-secrets', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-010', objective: 'k8s-config-secrets', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-007', objective: 'k8s-stateful', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-022', objective: 'k8s-rollout', dimensions: ['application'] },
      { kind: 'question', id: 'infra-kubernetes-023', objective: 'k8s-rollout', dimensions: ['troubleshooting', 'application', 'communication'] },
      { kind: 'question', id: 'infra-kubernetes-025', objective: 'k8s-packaging', dimensions: ['application', 'communication'] },
    ],
    readings: [
      { title: 'Kubernetes documentation: Controllers', url: 'https://kubernetes.io/docs/concepts/architecture/controller/', kind: 'official' },
      { title: 'Kubernetes documentation: Kubernetes Components', url: 'https://kubernetes.io/docs/concepts/overview/components/', kind: 'official' },
      { title: 'Kubernetes documentation: Declarative Management of Kubernetes Objects Using Configuration Files', url: 'https://kubernetes.io/docs/tasks/manage-kubernetes-objects/declarative-config/', kind: 'official' },
      { title: 'Kubernetes documentation: Deployments', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/', kind: 'official' },
      { title: 'Kubernetes documentation: StatefulSets', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/', kind: 'official' },
      { title: 'Kubernetes documentation: Liveness, Readiness, and Startup Probes', url: 'https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/', kind: 'official' },
      { title: 'Kubernetes documentation: ConfigMaps', url: 'https://kubernetes.io/docs/concepts/configuration/configmap/', kind: 'official' },
      { title: 'Kubernetes documentation: Secrets', url: 'https://kubernetes.io/docs/concepts/configuration/secret/', kind: 'official' },
      { title: 'Kubernetes documentation: Declarative Management of Kubernetes Objects Using Kustomize', url: 'https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/', kind: 'official' },
      { title: 'Helm documentation: Using Helm', url: 'https://helm.sh/docs/intro/using_helm/', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'a78148f77dee9316',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'kubernetes-service-networking',
    title: 'Kubernetes Services, endpoints and network policy',
    aliases: ['Service', 'EndpointSlice', 'ClusterIP', 'cluster DNS', 'NetworkPolicy', 'selector', 'targetPort', 'Ingress', 'Gateway API'],
    domain: 'linux-infrastructure',
    summary:
      'A Service gives a stable name and address to the Pods its selector matches; only ready Pods are listed as its endpoints. NetworkPolicy restricts which Pods may connect to which, and only takes effect when the cluster\'s network plugin enforces it.',
    modules: [{ module: 'infrastructure', subtopic: 'kubernetes' }],
    objectives: [
      { id: 'k8s-service-endpoints', level: 2, text: 'Trace a request through cluster DNS, a Service and its EndpointSlices to a Pod, and find why a Service has no endpoints or refuses connections.', relevance: 'essential' },
      { id: 'k8s-ingress-gateway', level: 2, text: 'Explain what an Ingress or a Gateway adds to a Service, why either does nothing without an installed controller, and how Gateway API divides routing between platform and application teams.', relevance: 'expected' },
      { id: 'k8s-network-policy', level: 3, text: 'Write a NetworkPolicy that denies by default and allows one client, and explain why it can silently do nothing on some clusters.', relevance: 'expected' },
    ],
    prerequisites: ['kubernetes-workloads', 'dns-resolution', 'tcp-connection'],
    related: ['reverse-proxy', 'network-failure-diagnosis'],
    resources: [
      { kind: 'primer', id: 'infrastructure/kubernetes' },
    ],
    assessments: [
      { kind: 'question', id: 'infra-kubernetes-009', objective: 'k8s-service-endpoints', dimensions: ['troubleshooting', 'transfer'] },
      { kind: 'question', id: 'infra-kubernetes-016', objective: 'k8s-service-endpoints', dimensions: ['troubleshooting', 'application'] },
      { kind: 'question', id: 'infra-kubernetes-017', objective: 'k8s-service-endpoints', dimensions: ['mechanism', 'troubleshooting'] },
      { kind: 'question', id: 'infra-kubernetes-019', objective: 'k8s-ingress-gateway', dimensions: ['recognition', 'troubleshooting'] },
      { kind: 'question', id: 'infra-kubernetes-027', objective: 'k8s-network-policy', dimensions: ['troubleshooting', 'application'] },
    ],
    readings: [
      { title: 'Kubernetes documentation: Service', url: 'https://kubernetes.io/docs/concepts/services-networking/service/', kind: 'official' },
      { title: 'Kubernetes documentation: DNS for Services and Pods', url: 'https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/', kind: 'official' },
      { title: 'Kubernetes documentation: Network Policies', url: 'https://kubernetes.io/docs/concepts/services-networking/network-policies/', kind: 'official' },
      { title: 'Kubernetes documentation: Ingress', url: 'https://kubernetes.io/docs/concepts/services-networking/ingress/', kind: 'official' },
      { title: 'Kubernetes documentation: Gateway API', url: 'https://kubernetes.io/docs/concepts/services-networking/gateway/', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '6308402b9565a1e7',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'kubernetes-scheduling-resources',
    title: 'Kubernetes scheduling, resources and failure states',
    aliases: ['requests and limits', 'QoS class', 'OOMKilled', 'CrashLoopBackOff', 'Pending', 'HorizontalPodAutoscaler', 'PodDisruptionBudget', 'eviction'],
    domain: 'linux-infrastructure',
    summary:
      'The scheduler places a Pod on a node with enough unreserved capacity for its requests; limits cap what a container may use, and exceeding a memory limit kills it. Pending, CrashLoopBackOff and OOMKilled each point to a different cause, and autoscaling and disruption budgets depend on requests being set.',
    modules: [{ module: 'infrastructure', subtopic: 'kubernetes' }],
    objectives: [
      { id: 'k8s-requests-limits', level: 2, text: 'Set CPU and memory requests and limits for a container, and explain what each one changes for scheduling, throttling and termination.', relevance: 'essential' },
      { id: 'k8s-failure-states', level: 3, text: 'Diagnose a Pod that is Pending, in CrashLoopBackOff, OOMKilled or not ready from its status, events and logs, and name the next command to run.', relevance: 'essential' },
      { id: 'k8s-scaling-disruption', level: 3, text: 'Explain what a HorizontalPodAutoscaler needs to scale and what a PodDisruptionBudget protects against, and distinguish a container restart, a replaced Pod, removal from endpoints and an eviction.', relevance: 'expected' },
    ],
    prerequisites: ['kubernetes-workloads', 'host-resource-monitoring'],
    related: ['capacity-and-headroom', 'container-isolation'],
    resources: [
      { kind: 'primer', id: 'infrastructure/kubernetes' },
    ],
    assessments: [
      { kind: 'question', id: 'infra-kubernetes-003', objective: 'k8s-requests-limits', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-021', objective: 'k8s-requests-limits', dimensions: ['application', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-001', objective: 'k8s-failure-states', dimensions: ['troubleshooting', 'recognition'] },
      { kind: 'question', id: 'infra-kubernetes-012', objective: 'k8s-failure-states', dimensions: ['troubleshooting', 'recognition'] },
      { kind: 'question', id: 'infra-kubernetes-020', objective: 'k8s-failure-states', dimensions: ['troubleshooting', 'recognition'] },
      { kind: 'question', id: 'infra-kubernetes-008', objective: 'k8s-scaling-disruption', dimensions: ['application', 'mechanism'] },
      { kind: 'question', id: 'infra-kubernetes-011', objective: 'k8s-scaling-disruption', dimensions: ['application', 'communication', 'transfer'] },
      { kind: 'question', id: 'infra-kubernetes-024', objective: 'k8s-scaling-disruption', dimensions: ['troubleshooting', 'application'] },
      { kind: 'question', id: 'infra-kubernetes-026', objective: 'k8s-scaling-disruption', dimensions: ['recognition', 'mechanism'] },
    ],
    readings: [
      { title: 'Kubernetes documentation: Resource Management for Pods and Containers', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/', kind: 'official' },
      { title: 'Kubernetes documentation: Pod Quality of Service Classes', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/', kind: 'official' },
      { title: 'Kubernetes documentation: Debug Pods', url: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/', kind: 'official' },
      { title: 'Kubernetes documentation: Termination of Pods', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/', kind: 'official' },
      { title: 'Kubernetes documentation: Horizontal Pod Autoscaling', url: 'https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/', kind: 'official' },
      { title: 'Kubernetes documentation: Disruptions', url: 'https://kubernetes.io/docs/concepts/workloads/pods/disruptions/', kind: 'official' },
      { title: 'Kubernetes documentation: API-initiated Eviction', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/api-eviction/', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '999ad2d40fbc411e',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'kubernetes-access-control',
    title: 'Kubernetes access control: RBAC and service accounts',
    aliases: ['RBAC', 'Role', 'ClusterRole', 'RoleBinding', 'ServiceAccount', 'kubectl auth can-i'],
    domain: 'linux-infrastructure',
    summary:
      'Kubernetes authorises every API request by the identity making it. RBAC grants verbs on resources through Roles bound to users, groups or ServiceAccounts, either in one namespace or across the cluster; workloads act as their ServiceAccount.',
    modules: [{ module: 'infrastructure', subtopic: 'kubernetes' }],
    objectives: [
      { id: 'k8s-rbac-least', level: 3, text: 'Grant a workload the least privilege it needs with a Role and RoleBinding, verify it with kubectl auth can-i, and explain why a ClusterRoleBinding widens it.', relevance: 'expected' },
    ],
    prerequisites: ['kubernetes-workloads', 'file-permissions'],
    related: ['cloud-identity-access'],
    resources: [
      { kind: 'primer', id: 'infrastructure/kubernetes' },
    ],
    assessments: [
      { kind: 'question', id: 'infra-kubernetes-028', objective: 'k8s-rbac-least', dimensions: ['troubleshooting', 'application'] },
      { kind: 'question', id: 'infra-kubernetes-010', objective: 'k8s-rbac-least', dimensions: ['mechanism', 'transfer'] },
    ],
    readings: [
      { title: 'Kubernetes documentation: Using RBAC Authorization', url: 'https://kubernetes.io/docs/reference/access-authn-authz/rbac/', kind: 'official' },
      { title: 'kubectl reference: kubectl auth can-i', url: 'https://kubernetes.io/docs/reference/kubectl/generated/kubectl_auth/kubectl_auth_can-i/', kind: 'official' },
      { title: 'Kubernetes documentation: Secrets', url: 'https://kubernetes.io/docs/concepts/configuration/secret/', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '8ad242a5ee41cc53',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
