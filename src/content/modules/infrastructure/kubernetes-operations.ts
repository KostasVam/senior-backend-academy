import { code, defineQuestions } from '@/content/define'

export default defineQuestions('infrastructure', 'kubernetes', [
  {
    id: 'infra-kubernetes-004',
    tags: ['workload-controllers', 'deployment', 'statefulset', 'daemonset', 'job'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing a workload controller',
    prompt:
      'Match each workload with the Kubernetes controller that fits it best. Each controller is used at most once, and some are not used.',
    left: [
      { id: 'api', text: 'A stateless REST API whose replicas are interchangeable and which is updated by replacing Pods a few at a time.' },
      { id: 'db', text: 'A three-member database cluster whose members need stable network names and each keep their own persistent volume across restarts.' },
      { id: 'agent', text: 'A log-shipping agent that must run one copy on every node, including nodes added to the cluster later.' },
      { id: 'backfill', text: 'A one-off data backfill that must run to completion, retrying failed Pods up to a limit.' },
      { id: 'nightly', text: 'A report that must start at 02:00 every night and run to completion.' },
    ],
    right: [
      { id: 'deployment', text: '`Deployment`' },
      { id: 'statefulset', text: '`StatefulSet`' },
      { id: 'daemonset', text: '`DaemonSet`' },
      { id: 'job', text: '`Job`' },
      { id: 'cronjob', text: '`CronJob`' },
      { id: 'bare-pod', text: 'A bare `Pod` without a controller' },
    ],
    pairs: {
      api: 'deployment',
      db: 'statefulset',
      agent: 'daemonset',
      backfill: 'job',
      nightly: 'cronjob',
    },
    explanation:
      'Each controller encodes a different contract.\n\n- **Deployment** manages ReplicaSets of identical, interchangeable Pods and performs rolling updates and rollbacks between them. Pod names are random and any Pod can replace any other.\n- **StatefulSet** gives each Pod a stable ordinal identity (`db-0`, `db-1`, `db-2`), a stable DNS name through a headless Service, and its own PersistentVolumeClaim from `volumeClaimTemplates` that follows the identity across rescheduling. It creates, updates and removes Pods in a defined order.\n- **DaemonSet** runs one Pod per eligible node and adds one automatically when a node joins, which suits node-level agents.\n- **Job** runs Pods until a given number complete successfully, retrying failures up to `backoffLimit`.\n- **CronJob** creates a Job on a schedule.\n\nA bare Pod has no controller: if its node fails or it is evicted, nothing recreates it. It is rarely the right choice for a real workload.',
    productionImplications:
      'Choosing the wrong controller produces failures that only show under disruption. A database run as a Deployment gets new random names and, with a shared claim, possibly two Pods writing to one volume during a rollout. A node agent run as a Deployment silently misses new nodes. A CronJob needs a decision on overlapping runs (`concurrencyPolicy`), on missed schedules after controller downtime (`startingDeadlineSeconds`), and on time zones (`timeZone`), and its Jobs must be idempotent because a run can be retried or, rarely, started twice.',
    misconceptions: [
      {
        claim: 'A StatefulSet makes an application stateful or replicates its data.',
        correction:
          'It provides stable identities, ordered operations and a volume per Pod. Replication, membership and failover remain the application\'s job, or an operator\'s.',
      },
      {
        claim: 'A bare Pod is restarted somewhere else when its node dies.',
        correction: 'Only controllers recreate Pods. The kubelet restarts containers inside an existing Pod, but a Pod lost with its node is gone.',
      },
    ],
    modelAnswer:
      'Interchangeable stateless replicas with rolling updates are a Deployment. Members that need stable names and their own volumes are a StatefulSet, which gives ordinal identities, a headless Service for DNS, and a claim per Pod from the volume claim templates. One copy per node, including new nodes, is a DaemonSet. Work that must finish is a Job, and a scheduled Job is a CronJob. I would not use a bare Pod for any of them, because nothing recreates it when the node goes away.',
    followUps: [
      {
        prompt: 'A nightly CronJob sometimes runs longer than 24 hours, and occasionally the report is produced twice. What settings and design choices address this?',
        difficulty: 'intermediate',
        keyPoints: [
          'concurrencyPolicy Forbid or Replace decides what happens when the next run is due while one is still active',
          'startingDeadlineSeconds bounds how late a missed run may still start',
          'CronJob scheduling is at-least-once in rare cases, so the job must be idempotent, for example by keying output on the report date',
          'activeDeadlineSeconds on the Job stops a run that hangs',
        ],
      },
    ],
    prerequisites: ['Pods', 'Controllers and reconciliation'],
    versions: [{ tech: 'Kubernetes', range: '1.27+', note: 'CronJob timeZone is stable from 1.27.' }],
    references: [
      { title: 'Kubernetes documentation: Workload Management', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/', kind: 'official' },
      { title: 'Kubernetes documentation: StatefulSets', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/', kind: 'official' },
      { title: 'Kubernetes documentation: CronJob', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-kubernetes-005',
    tags: ['configmap', 'environment-variables', 'configuration-reload', 'rollout'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Changing a ConfigMap that feeds an environment variable',
    prompt:
      'A Deployment\'s container reads the variable `FEATURE_FLAGS` from a ConfigMap key through `env[].valueFrom.configMapKeyRef`. An engineer changes that key in the ConfigMap with `kubectl apply`.\n\nStatement: the running containers see the new value of `FEATURE_FLAGS` within about a minute, without being restarted.',
    answer: false,
    explanation:
      'Environment variables are set **once, when the container process starts**. The kubelet resolves `configMapKeyRef` at container creation and passes the result to the runtime; a process environment cannot be changed from outside afterwards. Running containers keep the old value until they are restarted or replaced.\n\nThe "about a minute" in the statement describes a different mechanism: a ConfigMap **mounted as a volume** (without `subPath`). The kubelet refreshes such files eventually, after its sync period plus the cache delay, by swapping a symlink to a new directory. Even then the application must notice the file change and reload. A volume mounted with `subPath` never receives updates.\n\nTo roll out a changed ConfigMap consumed as environment variables, restart the Pods: `kubectl rollout restart deployment/<name>`, or, better, make the configuration part of the Pod template, for example a checksum annotation or a ConfigMap with a content hash in its name (as Kustomize\'s `configMapGenerator` produces), so that every configuration change is a normal, reversible rollout.',
    productionImplications:
      'The dangerous variant is the partial update: after the ConfigMap change, the running Pods still have the old value, but any Pod that restarts or is added by the autoscaler gets the new one. The fleet then runs mixed configuration for days, and a bad value appears at the worst moment, during a scale-out. Tying configuration to the Pod template avoids this, and it gives you rollout status, readiness gating and `rollout undo` for configuration changes. Marking ConfigMaps `immutable: true` and creating a new one per version enforces the pattern and reduces load on the API server.',
    misconceptions: [
      {
        claim: 'Kubernetes pushes ConfigMap changes into running containers.',
        correction:
          'Only files of mounted ConfigMap volumes without subPath are updated, eventually. Environment variables are fixed at container start.',
      },
      {
        claim: 'Updating the ConfigMap triggers a rollout of the Deployments that use it.',
        correction: 'A Deployment rolls out only when its Pod template changes. A ConfigMap change does not touch the template unless your tooling adds a hash or annotation.',
      },
    ],
    modelAnswer:
      'False. Environment variables are resolved when the container starts and never change for a running process, so the Pods keep the old value until they are recreated. Only mounted ConfigMap files without subPath are refreshed, after a delay, and the application still has to reload them. The risk is mixed configuration: new and restarted Pods pick up the new value while old ones keep the old one. I tie configuration to the Pod template with a hashed ConfigMap name or a checksum annotation, so a configuration change is a normal rollout that can be watched and undone.',
    followUps: [
      {
        prompt: 'The team wants feature flags to change within seconds without restarting Pods. What options do you compare?',
        difficulty: 'intermediate',
        keyPoints: [
          'Mounted ConfigMap files with a file watcher: works, but propagation takes up to a minute or more and is per node',
          'Watching the ConfigMap through the Kubernetes API from the application, which needs RBAC and couples the app to Kubernetes',
          'A dedicated feature flag service or configuration store with push or short polling, auditing and targeting',
          'Whatever the mechanism: validation before activation, a default when the source is unavailable, and an audit trail',
        ],
      },
    ],
    prerequisites: ['ConfigMaps', 'Deployments'],
    versions: [{ tech: 'Kubernetes', range: '1.21+', note: 'Immutable ConfigMaps and Secrets are stable from 1.21.' }],
    references: [
      { title: 'Kubernetes documentation: ConfigMaps (mounted ConfigMaps are updated automatically; environment variables are not)', url: 'https://kubernetes.io/docs/concepts/configuration/configmap/', kind: 'official' },
      { title: 'Kubernetes documentation: Configure a Pod to Use a ConfigMap', url: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-pod-configmap/', kind: 'official' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-kubernetes-006',
    tags: ['control-plane', 'scheduler', 'kubelet', 'controllers', 'reconciliation'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'From kubectl apply to a Pod receiving traffic',
    prompt:
      'An engineer runs `kubectl apply -f deployment.yaml` for a new Deployment with three replicas. A Service already selects the Pods by label. Put the steps in the order in which they happen for the first Pod.',
    items: [
      { id: 'persist', text: 'The API server authenticates and authorises the request, runs admission control, and stores the Deployment in etcd.' },
      { id: 'rs', text: 'The Deployment controller in the controller manager notices the new Deployment and creates a ReplicaSet for its Pod template.' },
      { id: 'pods', text: 'The ReplicaSet controller creates three Pod objects, none of them assigned to a node yet.' },
      { id: 'schedule', text: 'The scheduler chooses a node for the Pod, considering requests, affinity and taints, and records the binding through the API server.' },
      { id: 'kubelet', text: 'The kubelet on that node sees a Pod bound to it and asks the container runtime, through the CRI, to pull the image and start the containers.' },
      { id: 'endpoint', text: 'The readiness probe succeeds, the Pod is reported ready, and its address is marked ready in the Service\'s EndpointSlice.' },
    ],
    order: ['persist', 'rs', 'pods', 'schedule', 'kubelet', 'endpoint'],
    explanation:
      'Kubernetes components do not call each other. Each one **watches the API server** for objects it is responsible for, compares the desired state with the actual state, and writes its result back through the API server. The flow is a chain of these reconciliation loops:\n\n1. The **API server** is the only component that talks to etcd. After authentication, authorisation and admission (mutating, then validating) it persists the Deployment. Nothing runs yet.\n2. The **Deployment controller** reacts to the Deployment and creates a ReplicaSet whose name includes a hash of the Pod template.\n3. The **ReplicaSet controller** sees zero of three Pods and creates three Pod objects with an empty `nodeName`.\n4. The **scheduler** watches for unscheduled Pods, filters nodes that can fit them (requests, taints and tolerations, affinity, topology spread) and scores the rest, then writes a binding.\n5. The **kubelet** of the chosen node watches for Pods bound to it. Through the CRI it creates the Pod sandbox, pulls images and starts the containers; the CNI plugin gives the Pod its IP address.\n6. When the readiness probe passes, the kubelet sets the Pod condition `Ready`, and the **EndpointSlice controller** marks the endpoint ready, after which kube-proxy or the service mesh routes traffic to it.',
    productionImplications:
      'Knowing the chain tells you where to look when something stalls. A Deployment with no ReplicaSet points at the controller manager or at admission webhooks. Pods stuck in `Pending` with no node point at the scheduler: insufficient requests, taints or affinity rules, visible in the Pod events. `ContainerCreating` points at the node: image pulls, volume attachment or the CNI plugin. Running but not receiving traffic points at readiness or at the Service selector. Admission webhooks deserve a special mention, because a webhook that is down with `failurePolicy: Fail` blocks every write it intercepts, including the creation of Pods by controllers.',
    misconceptions: [
      {
        claim: 'kubectl tells the scheduler or the kubelet to start Pods.',
        correction:
          'kubectl only writes the desired state to the API server. Controllers, the scheduler and the kubelets each react to changes they watch.',
      },
      {
        claim: 'A Pod receives traffic as soon as its containers are running.',
        correction: 'Service routing waits for the Pod to be ready, which with a readiness probe means the probe has passed.',
      },
    ],
    modelAnswer:
      'kubectl only writes desired state: the API server authenticates, authorises, runs admission and persists the Deployment in etcd. Then a chain of controllers reacts through watches: the Deployment controller creates a ReplicaSet, the ReplicaSet controller creates Pod objects without a node, and the scheduler binds each Pod to a node that fits its requests and constraints. The kubelet on that node sees the binding and uses the container runtime to pull the image and start the containers. Only when the readiness probe passes is the endpoint marked ready, and then traffic arrives. When something hangs, the stage it hangs in tells me which component to investigate.',
    followUps: [
      {
        prompt: 'After a cluster change, new Pods stay in `Pending` and `kubectl describe` shows no events at all for them. Which components do you suspect, and why?',
        difficulty: 'advanced',
        keyPoints: [
          'A Pending Pod without a node and without scheduler events suggests the scheduler is not processing it',
          'Check that the scheduler is running and holds its leader lease; check the Pod for a custom schedulerName that no scheduler serves',
          'Check for scheduling gates (spec.schedulingGates), which hold Pods back on purpose',
          'If the Pod has a node assigned, the problem is on the kubelet side instead',
        ],
      },
    ],
    prerequisites: ['Kubernetes control plane components', 'Pods and Services'],
    versions: [{ tech: 'Kubernetes', range: '1.21+', note: 'EndpointSlices are stable and the default source for Service routing.' }],
    references: [
      { title: 'Kubernetes documentation: Cluster Architecture', url: 'https://kubernetes.io/docs/concepts/architecture/', kind: 'official' },
      { title: 'Kubernetes documentation: Controllers', url: 'https://kubernetes.io/docs/concepts/architecture/controller/', kind: 'official' },
      { title: 'Kubernetes documentation: Kubernetes Scheduler', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/kube-scheduler/', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-kubernetes-007',
    tags: ['statefulset', 'persistent-volume-claim', 'scaling', 'retention-policy'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Scaling a StatefulSet down and up again',
    prompt:
      'The StatefulSet `ledger-db` runs 3 replicas with a `volumeClaimTemplates` entry named `data`. It uses the default Pod management policy and does not set `persistentVolumeClaimRetentionPolicy`. Kubernetes is version 1.33.\n\nAn engineer scales it from 3 to 2 replicas. A week later it is scaled back to 3. What happens?',
    options: [
      {
        id: 'retain',
        text: '`ledger-db-2` is removed and its claim `data-ledger-db-2` is kept. On scale-up a new `ledger-db-2` binds to that same claim and starts with the data it had a week ago.',
        rationale:
          'Correct. A StatefulSet removes the highest ordinal first, and the default retention policy (`whenScaled: Retain`) keeps the claim. The recreated Pod has the same identity, so it gets the same claim name and therefore the old volume.',
      },
      {
        id: 'any-pod',
        text: 'The controller removes whichever Pod is least loaded, as a ReplicaSet would; on scale-up the new Pod gets the next free ordinal and a new, empty claim.',
        rationale:
          'That describes a ReplicaSet\'s freedom to choose. A StatefulSet scales down strictly from the highest ordinal, and identities, including claim names, are reused, not renumbered.',
      },
      {
        id: 'delete',
        text: '`ledger-db-2` and its claim are deleted together. On scale-up the new `ledger-db-2` starts with an empty volume and has to resynchronise.',
        rationale:
          'That is the behaviour with `whenScaled: Delete`, which must be set explicitly. The default keeps the claim.',
      },
      {
        id: 'new-claim',
        text: '`ledger-db-2` is removed and the claim kept, but the new Pod gets a fresh claim with a generated suffix, because a released claim is never rebound.',
        rationale:
          'Claim names are derived from the template name and the Pod name, `data-ledger-db-2`, with no suffix. The existing claim with that name is still bound to its volume, and the new Pod uses it.',
      },
    ],
    answer: 'retain',
    explanation:
      'A StatefulSet ties three things to each ordinal: the Pod name, the DNS name through the headless Service, and the PersistentVolumeClaim created from `volumeClaimTemplates`, named `<template>-<pod>`, here `data-ledger-db-2`.\n\n**Scaling down** removes Pods in reverse ordinal order, so `ledger-db-2` goes first; with the default `OrderedReady` policy it waits until a Pod has terminated before removing the next one.\n\n**The claim stays.** `persistentVolumeClaimRetentionPolicy` defaults to `whenScaled: Retain` and `whenDeleted: Retain`, matching the behaviour from before the field existed. The claim, and the volume bound to it, keep existing and keep costing money.\n\n**Scaling up** recreates `ledger-db-2`. Its template asks for a claim named `data-ledger-db-2`, which already exists, so the controller does not create a new one and the Pod mounts the old volume with week-old data.\n\nKubernetes does not move data or change cluster membership during any of this. Whether a member that returns with stale data is safe depends entirely on the database.',
    productionImplications:
      'For a replicated database, scaling down is not just removing a Pod. The member should be removed from the cluster first (for example from the replica set or quorum), otherwise the remaining members keep counting it, which can cost quorum. On scale-up, a member that reappears with a week-old copy must resynchronise; some systems handle this, others need the stale data wiped. Retained claims also accumulate cost and confuse capacity reports. Use `whenScaled: Delete` only if losing that data is truly harmless, and prefer an operator that understands the database\'s membership protocol for anything that matters.',
    misconceptions: [
      {
        claim: 'Scaling a StatefulSet down deletes the data of the removed Pods.',
        correction: 'By default the claims and volumes are retained. Deletion on scale-down must be requested with `whenScaled: Delete`.',
      },
      {
        claim: 'Kubernetes rebalances or migrates data when a StatefulSet is scaled.',
        correction: 'It only manages Pods and claims. Data placement and membership are the application\'s or operator\'s responsibility.',
      },
    ],
    modelAnswer:
      'A StatefulSet scales down from the highest ordinal, so ledger-db-2 goes. Its claim, data-ledger-db-2, is kept, because the retention policy defaults to Retain on scale-down and on deletion. When I scale back up, the new ledger-db-2 has the same identity and therefore asks for the same claim name, so it mounts the old volume with week-old data. Kubernetes does none of the database work: I would remove the member from the cluster before scaling down and make sure it can safely resynchronise, or wipe it, when it comes back.',
    followUps: [
      {
        prompt: 'A node hosting `ledger-db-1` becomes unreachable. Why does the StatefulSet controller not immediately start `ledger-db-1` on another node, and what are the options?',
        difficulty: 'advanced',
        keyPoints: [
          'The Pod object still exists and is marked Terminating or Unknown; the controller will not create a second Pod with the same identity',
          'This protects at-most-one semantics: two ledger-db-1 Pods could write to the same volume or claim the same identity',
          'Recovery needs confirmation that the node is really gone: node deletion, the out-of-service taint, or a forced Pod deletion after fencing',
          'Force deletion without fencing risks split brain; volume attachment to the old node may also block the move',
        ],
      },
    ],
    prerequisites: ['StatefulSets', 'PersistentVolumes and claims'],
    versions: [
      { tech: 'Kubernetes', range: '1.32+', note: 'persistentVolumeClaimRetentionPolicy is stable; defaults are Retain for both whenScaled and whenDeleted.' },
    ],
    references: [
      { title: 'Kubernetes documentation: StatefulSets (scaling, PersistentVolumeClaim retention)', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/', kind: 'official' },
      { title: 'Kubernetes documentation: Persistent Volumes', url: 'https://kubernetes.io/docs/concepts/storage/persistent-volumes/', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-kubernetes-008',
    tags: ['hpa', 'autoscaling', 'cpu-utilization', 'requests-limits'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'The replica count an autoscaler chooses',
    prompt:
      'The Deployment `quote-api` currently runs 6 replicas. Each Pod has one container with `requests.cpu: 500m` and `limits.cpu: "2"`. All 6 Pods are ready and report metrics, and their average CPU usage over the last minute is 600m per Pod. The HorizontalPodAutoscaler is shown; it uses the default scaling behaviour and the default tolerance.\n\nTo how many replicas does the HPA scale the Deployment at this evaluation?',
    exhibits: [
      {
        id: 'hpa',
        kind: 'code',
        language: 'yaml',
        code: code`
          apiVersion: autoscaling/v2
          kind: HorizontalPodAutoscaler
          metadata:
            name: quote-api
          spec:
            scaleTargetRef:
              apiVersion: apps/v1
              kind: Deployment
              name: quote-api
            minReplicas: 3
            maxReplicas: 20
            metrics:
              - type: Resource
                resource:
                  name: cpu
                  target:
                    type: Utilization
                    averageUtilization: 75
        `,
      },
    ],
    unit: 'replicas',
    expected: 10,
    fullWithinPct: 0,
    partialWithinFactor: 1.15,
    explanation:
      '**Utilisation is measured against the request**, not the limit: 600m used of 500m requested is **120%**.\n\nThe HPA algorithm is:\n\n`desiredReplicas = ceil(currentReplicas × currentMetric / targetMetric)`\n\n- ratio = 120 / 75 = 1.6, which is outside the default tolerance of 10% (0.9 to 1.1), so the HPA acts;\n- 6 × 1.6 = 9.6, rounded **up** to **10**.\n\nThen the limits are checked:\n\n- 10 is between `minReplicas` 3 and `maxReplicas` 20;\n- the default scale-up behaviour allows, per 15 seconds, the larger of +100% and +4 Pods, so up to 12 from 6. 10 is within that, and there is no scale-up stabilisation window by default.\n\nIf you computed utilisation against the limit (600m of 2000m = 30%), the ratio would be 0.4 and suggest scaling down to 3, which is the opposite decision.',
    productionImplications:
      'Because utilisation is relative to the request, the request is the HPA\'s calibration point. A request set far below real usage makes every Pod look overloaded and the HPA scales out early; a request set far above makes it scale late. Containers without a CPU request make CPU utilisation undefined, and the HPA takes no action for that metric. Choose the target with headroom for the time it takes new Pods to become ready: a JVM service that needs 60 seconds to warm up needs a lower target than a Go service that starts in a second. Scale-down is deliberately slow (a 300-second stabilisation window by default) to avoid flapping.',
    misconceptions: [
      {
        claim: 'CPU utilisation in an HPA is a percentage of the CPU limit.',
        correction: 'It is a percentage of the request. A Pod can run at 120% or more of its request when its limit is higher.',
      },
      {
        claim: 'The HPA adds a fixed number of Pods per step.',
        correction:
          'It computes a target from the ratio of current to desired metric and jumps there, constrained by min and max replicas and by the scaling policies.',
      },
    ],
    modelAnswer:
      'Utilisation is relative to the request, so 600 millicores on a 500 millicore request is 120 percent against a target of 75. The ratio is 1.6, well outside the 10 percent tolerance, and 6 times 1.6 is 9.6, which rounds up to 10. That is inside min and max, and the default scale-up policy would allow doubling, so the HPA goes to 10 in one step. If I had divided by the limit instead, I would have got 30 percent and the opposite decision, which is why the request is effectively the HPA\'s calibration.',
    followUps: [
      {
        prompt: 'Two of the six Pods are still starting and not ready, and report no usable CPU metrics. How does the HPA treat them when it scales up?',
        difficulty: 'advanced',
        keyPoints: [
          'Pods that are not ready or have no metrics are set aside in the first calculation',
          'When the result points to scale-up, missing Pods are assumed to use 0% and not-ready Pods are excluded or treated conservatively, and the ratio is recomputed',
          'The intent is to dampen scale-up so that starting Pods are not counted as idle capacity or as overload',
          'Long start-up times therefore delay effective scaling; startup probes and readiness timing matter for autoscaling',
        ],
      },
    ],
    prerequisites: ['Requests and limits', 'Metrics server'],
    versions: [{ tech: 'Kubernetes', range: '1.23+', note: 'autoscaling/v2 with configurable behavior is stable from 1.23.' }],
    references: [
      { title: 'Kubernetes documentation: Horizontal Pod Autoscaling (algorithm details, default behavior)', url: 'https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/', kind: 'official' },
    ],
    hints: ['CPU utilisation is a percentage of which value: the request or the limit?', 'The HPA multiplies the current replica count by the ratio of current to target utilisation and rounds up.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-kubernetes-009',
    tags: ['service-selector', 'labels', 'rolling-update', 'endpointslice'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'An outage at the end of a successful rollout',
    prompt:
      'The pipeline releases `orders-api` by changing the image tag and the `version` label in the Deployment\'s Pod template. The Service manifest was written by hand months ago and is rarely applied. During the release of 3.5.0, `kubectl rollout status` reports success, but error rates climb during the rollout and reach 100% when it finishes. The new Pods are healthy and ready.\n\nSelect the line that causes the outage.',
    snippet: {
      language: 'yaml',
      code: code`
        apiVersion: v1
        kind: Service
        metadata:
          name: orders-api
        spec:
          selector:
            app: orders-api
            version: "3.4.0"
          ports:
            - port: 80
              targetPort: 8080
        ---
        apiVersion: apps/v1
        kind: Deployment
        metadata:
          name: orders-api
        spec:
          replicas: 4
          selector:
            matchLabels:
              app: orders-api
          template:
            metadata:
              labels:
                app: orders-api
                version: "3.5.0"
            spec:
              containers:
                - name: app
                  image: registry.example/orders/orders-api:3.5.0
                  ports:
                    - containerPort: 8080
      `,
    },
    answer: [8],
    lineNotes: {
      '11': 'The Service forwards port 80 to container port 8080, which matches `containerPort`. It worked for 3.4.0 and nothing about it changed.',
      '21': 'The Deployment selector deliberately omits the version, which is right: it must match old and new Pods of the same Deployment, and it is immutable in `apps/v1`.',
      '26': 'A version label on Pods is useful for metrics and debugging, and changing it per release is fine. It becomes a problem only because the Service requires a specific value.',
      '30': 'The new image runs and its Pods become ready, as the prompt says. The image is not why traffic stops.',
    },
    explanation:
      'A Service routes to every ready Pod whose labels match **all** entries of its selector. This Service selects `app: orders-api` **and** `version: "3.4.0"`.\n\nThe rolling update creates Pods labelled `version: "3.5.0"`. They pass their readiness probes, so the Deployment counts them as available and removes old Pods, but the Service never selects them. Each step of the rollout therefore removes capacity from the Service: errors climb as the remaining 3.4.0 Pods take all the traffic, and when the last old Pod is gone the EndpointSlice is empty and every request fails.\n\n`kubectl rollout status` reports success because rollout progress is judged per Pod readiness, not by whether any Service routes to the Pods.\n\nThe fix is to select only labels that are stable across releases (`app`, perhaps a component label) in the Service. If version-based routing is wanted, for a canary or blue-green switch, it has to be an explicit, controlled step, with the Service or a traffic router updated as part of the release.',
    productionImplications:
      'This pattern appears when a blue-green setup, where the Service selector is switched on purpose, is half-copied into a rolling deployment. It is cheap to detect: alert when a Service has zero ready endpoints, and add a post-deployment check that queries the Service, not the Pods. `kubectl get endpointslices -l kubernetes.io/service-name=orders-api` shows the problem in seconds. Keep Service and Deployment manifests in the same release unit, so that a selector and the labels it depends on are reviewed and applied together.',
    misconceptions: [
      {
        claim: 'A successful `kubectl rollout status` means that the new version is serving traffic.',
        correction: 'It means the new Pods are available by their readiness probes. Whether a Service or ingress routes to them is not part of the check.',
      },
      {
        claim: 'A Service selector matches Pods that have any of the listed labels.',
        correction: 'All key-value pairs must match. Every label added to a selector narrows the set of Pods.',
      },
    ],
    modelAnswer:
      'The Service selector pins version 3.4.0. A selector must match all its labels, so the new 3.5.0 Pods are never selected, even though they are ready, and the Deployment keeps removing old Pods because it only looks at readiness. Capacity behind the Service shrinks with every step and drops to zero endpoints at the end, while the rollout reports success. I would select on stable labels only, keep the version label on Pods for observability, and add an alert on Services with no ready endpoints plus a smoke test through the Service after each deployment.',
    followUps: [
      {
        prompt: 'The team actually wants blue-green releases on plain Kubernetes. How would you build that with Services and Deployments, and what are the traps?',
        difficulty: 'advanced',
        keyPoints: [
          'Two Deployments (blue and green) with a distinguishing label; the Service selector is switched from one to the other as the release step',
          'Verify the idle colour through a separate test Service before switching',
          'Switching is fast for new connections, but existing keep-alive connections stay on the old Pods until closed',
          'Keep the old colour running until confidence is high; database changes must work for both versions',
        ],
      },
    ],
    prerequisites: ['Services and label selectors', 'Rolling updates'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: Service', url: 'https://kubernetes.io/docs/concepts/services-networking/service/', kind: 'official' },
      { title: 'Kubernetes documentation: Labels and Selectors', url: 'https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/', kind: 'official' },
      { title: 'Kubernetes documentation: EndpointSlices', url: 'https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/', kind: 'official' },
    ],
    hints: ['Which Pods does the Service select after the rollout has finished?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'infra-kubernetes-010',
    tags: ['secrets', 'rbac', 'encryption-at-rest', 'etcd'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Who can read a Kubernetes Secret',
    prompt:
      'The namespace `payments` holds the Secret `db-credentials`. The API server has no encryption-at-rest configuration, and RBAC is the only authoriser.\n\nWhich statements are correct? Select all that apply.',
    options: [
      {
        id: 'etcd',
        text: 'The Secret\'s values are stored in etcd without encryption, so anyone with access to etcd or to its backups can recover them.',
        rationale:
          'Correct. Without an `EncryptionConfiguration`, Secrets are written to etcd unencrypted. Base64 in the API representation is only an encoding for binary data.',
      },
      {
        id: 'create-pod',
        text: 'A user with no RBAC permission on Secrets, but allowed to create Deployments in `payments`, can read `db-credentials`.',
        rationale:
          'Correct. Such a user can create a Pod template that mounts the Secret or exposes it as an environment variable, and then read it from the running container or its logs. The documentation calls this indirect access.',
      },
      {
        id: 'list',
        text: 'Granting `list` on Secrets in `payments` reveals the contents of every Secret in the namespace, not only their names.',
        rationale:
          'Correct. A list response contains the full objects, data included. `list` and `watch` on Secrets are as sensitive as `get`.',
      },
      {
        id: 'git',
        text: 'Committing the Secret manifest to Git is safe, because the values in it are base64-encoded rather than in plain text.',
        rationale: 'Base64 is reversible by anyone without a key. A Secret manifest in Git is a plaintext secret; use sealed or externally referenced secrets instead.',
      },
      {
        id: 'node-disk',
        text: 'Mounting the Secret as a volume writes its files to the node\'s disk in plain text, where they remain after the Pod is deleted.',
        rationale: 'Secret volumes are backed by tmpfs, so the files are held in memory on the node and removed when the Pod is deleted.',
      },
      {
        id: 'immutable',
        text: 'Setting `immutable: true` on the Secret prevents users who have `get` on Secrets from reading its data.',
        rationale: 'Immutability only prevents updates to the data, which protects against accidental changes and reduces watch load. It does not affect who can read it.',
      },
    ],
    answer: ['etcd', 'create-pod', 'list'],
    explanation:
      'A Kubernetes Secret is an object with access control, not an encrypted vault.\n\n- **Storage.** By default the API server stores Secrets in etcd unencrypted. Encryption at rest must be enabled with an `EncryptionConfiguration`, ideally with a KMS provider so that the key is not on the control plane disk. Managed clusters often offer this as an option.\n- **Direct API access.** RBAC `get`, `list` and `watch` on Secrets all return the data. Granting `list` "to see which Secrets exist" grants their contents.\n- **Indirect access.** Anyone who can create Pods in a namespace, directly or through a Deployment, Job or any other workload, can mount any Secret of that namespace and read it. Namespace boundaries are therefore the real unit of Secret isolation.\n- **On the node.** The kubelet fetches Secrets only for Pods scheduled to its node, and Secret volumes are tmpfs-backed. Environment variables are easier to leak, through crash dumps, debug endpoints or child processes.\n\nBase64 is an encoding, and `immutable` concerns updates, so neither changes who can read the value.',
    productionImplications:
      'Treat the right to deploy into a namespace as the right to read its Secrets, and size namespaces accordingly: a CI identity that can deploy anywhere can read everything. Enable encryption at rest with a KMS, and restrict etcd and its backups as if they were the secrets themselves. Audit roles for `list` and `watch` on Secrets, which are often granted by accident through wildcard rules. Many teams keep the source of truth in an external secret manager and sync or mount values at run time, which adds rotation and auditing; the Secret object then becomes a cache with the same access rules.',
    misconceptions: [
      {
        claim: 'Kubernetes Secrets are encrypted.',
        correction: 'They are base64-encoded in the API and stored unencrypted in etcd unless encryption at rest is configured.',
      },
      {
        claim: 'Without RBAC permission on Secrets, a user cannot read them.',
        correction: 'Permission to create workloads in the namespace is enough, because a Pod can mount any Secret in its namespace.',
      },
    ],
    modelAnswer:
      'A Secret is an access-controlled object, not encryption. Without an encryption configuration it sits unencrypted in etcd, so etcd and its backups are as sensitive as the secret. Through the API, get, list and watch all return the data, so list is not just names. And anyone who can create workloads in the namespace can mount the Secret into a Pod and read it, which makes the namespace the real isolation boundary. Base64 is an encoding, so a manifest in Git is plaintext; immutable only stops updates, and secret volumes are on tmpfs, not on disk. I enable KMS-backed encryption at rest, keep deploy rights narrow per namespace, and usually source secrets from an external manager.',
    followUps: [
      {
        prompt: 'The security team asks you to keep Secret values out of Git entirely while the cluster still uses Kubernetes Secrets. What options do you compare?',
        difficulty: 'advanced',
        keyPoints: [
          'Encrypted manifests decrypted in the cluster (sealed secrets, SOPS) keep GitOps but move the problem to key management',
          'An external secret manager with an operator or CSI driver that syncs or mounts values, so Git holds only references',
          'Rotation, audit trails and access policies come from the external manager',
          'Whatever is synced into a Secret object is still governed by namespace RBAC and encryption at rest',
        ],
      },
    ],
    prerequisites: ['RBAC', 'Pods and volumes'],
    versions: [{ tech: 'Kubernetes', range: '1.29+', note: 'KMS v2 encryption provider is stable from 1.29.' }],
    references: [
      { title: 'Kubernetes documentation: Secrets', url: 'https://kubernetes.io/docs/concepts/configuration/secret/', kind: 'official' },
      { title: 'Kubernetes documentation: Good practices for Kubernetes Secrets', url: 'https://kubernetes.io/docs/concepts/security/secrets-good-practices/', kind: 'official' },
      { title: 'Kubernetes documentation: Encrypting Confidential Data at Rest', url: 'https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-kubernetes-011',
    tags: ['pod-disruption-budget', 'node-drain', 'topology-spread', 'availability', 'cluster-upgrade'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Keeping services available while nodes are drained',
    prompt:
      'Your company upgrades its managed Kubernetes node pools every month; nodes are cordoned and drained one at a time. Last month `checkout-api` (3 replicas) was unavailable for about two minutes: two of its Pods were on the same node, and the third was on a node drained right afterwards, before the replacements were ready. Another team\'s upgrade, meanwhile, was blocked for hours by a service that never let its Pods be evicted.\n\nYou are asked to define how services should be configured so that node maintenance is safe and does not get stuck. What do you propose?',
    rubric: [
      { id: 'pdb', text: 'Introduces PodDisruptionBudgets and explains that drains use the eviction API, which refuses evictions that would violate the budget', weight: 3, level: 'must' },
      { id: 'spread', text: 'Spreads replicas across nodes and zones with topology spread constraints or anti-affinity, so one node or zone never holds most replicas', weight: 3, level: 'must' },
      { id: 'readiness-shutdown', text: 'Requires honest readiness probes and graceful shutdown (SIGTERM handling, preStop delay, grace period), since a PDB counts ready Pods and evictions still terminate Pods', weight: 2, level: 'must' },
      { id: 'blocking', text: 'Explains how budgets block drains: minAvailable equal to replicas or maxUnavailable 0, single-replica services, unhealthy Pods; proposes rules such as maxUnavailable 1 and unhealthyPodEvictionPolicy AlwaysAllow', weight: 2, level: 'senior' },
      { id: 'capacity', text: 'Ensures capacity for evicted Pods to be rescheduled (surge nodes during upgrades, autoscaler headroom), otherwise evictions wait or replicas stay Pending', weight: 2, level: 'senior' },
      { id: 'involuntary', text: 'States that budgets cover only voluntary disruptions: node crashes, zone outages and node-pressure evictions are not limited by them', weight: 2, level: 'senior' },
      { id: 'platform', text: 'Makes it a platform standard: admission policies or templates that require budgets and spread, a drain timeout policy, and drain tests in staging', weight: 2, level: 'staff' },
      { id: 'measure', text: 'Defines how success is measured: error budget spent during maintenance, drain duration, Pods stuck Pending', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Sets minAvailable to 100% or maxUnavailable to 0 to be safe',
      'Believes a PodDisruptionBudget protects against node failures',
      'Relies only on more replicas without spreading them',
      'Proposes skipping node upgrades or force-deleting Pods to unblock drains as the normal procedure',
    ],
    explanation:
      'The two incidents are the two sides of the same mechanism.\n\n**Why checkout-api failed.** A drain evicts Pods. Without a PodDisruptionBudget, the eviction API has no reason to refuse, so the first drain removed two of three replicas at once, and the second drain removed the third before the replacements were ready. Two things were missing: a **budget** (for example `maxUnavailable: 1`), which would have made the second drain wait until the replacements were ready, and **spreading**, so that no node holds two of three replicas. `topologySpreadConstraints` with `topologyKey: kubernetes.io/hostname` and `topology.kubernetes.io/zone` express this directly.\n\n**Why the other upgrade got stuck.** A budget that never allows a disruption, such as `minAvailable` equal to the replica count, `maxUnavailable: 0`, or `minAvailable: 1` on a single replica, makes every eviction fail, and `kubectl drain` keeps retrying the eviction until the Pod goes away or a timeout is reached. Unhealthy Pods make it worse: with the default `IfHealthyBudget` policy, a Pod in CrashLoopBackOff cannot be evicted while the application is already below its budget. `unhealthyPodEvictionPolicy: AlwaysAllow` (stable since 1.31) lets drains remove running Pods that are not ready anyway.\n\n**What the budget counts.** A budget counts a Pod as healthy when its Ready condition is true. With dishonest readiness, a replacement counts as available before it can serve. And an allowed eviction is still a Pod termination, so graceful shutdown (SIGTERM handling, a preStop delay for endpoint propagation, an adequate grace period) decides whether requests fail during each step.\n\n**What it does not cover.** Budgets limit only voluntary disruptions that go through the eviction API. Node crashes, node-pressure evictions and zone outages ignore them (they still count against the budget), and so does deleting a Pod or its Deployment directly; spreading and spare capacity are the protection there.',
    productionImplications:
      'A sensible default standard for stateless services: at least two, better three replicas; spread across nodes and zones; `maxUnavailable: 1` (or a percentage for large Deployments); `unhealthyPodEvictionPolicy: AlwaysAllow`; readiness probes that reflect the ability to serve; graceful shutdown. Enforce it with admission policies so it does not depend on each team remembering. For upgrades, add surge capacity so evicted Pods have somewhere to go, and alert on drains that exceed a time limit, with the owning team paged rather than the budget silently overridden. Stateful systems need budgets that reflect their quorum, for example `maxUnavailable: 1` for a three-member cluster, and an operator that knows when a member is really caught up.',
    misconceptions: [
      {
        claim: 'A PodDisruptionBudget keeps the service available if a node crashes.',
        correction: 'It limits only voluntary evictions. Node failures and node-pressure evictions are not voluntary and are not limited by any budget, although they do count against it.',
      },
      {
        claim: 'The strictest budget is the safest.',
        correction: 'A budget that allows no disruption blocks node maintenance entirely, which delays security patches and eventually forces someone to override it.',
      },
    ],
    modelAnswer:
      'Drains go through the eviction API, and that API respects PodDisruptionBudgets, so the first thing I would require is a budget per service, typically maxUnavailable of one. That alone would have made the second drain wait until checkout-api\'s replacements were ready. The second requirement is spreading: topology spread constraints across nodes and zones, so one node never holds two of three replicas. The budget counts ready Pods, so readiness has to be honest, and every eviction is still a termination, so graceful shutdown must be in place.\n\nThe stuck upgrade is the opposite mistake: a budget that never permits an eviction, like minAvailable equal to replicas or a single replica with minAvailable one, or unhealthy Pods that the default policy will not evict. So the standard says no zero-disruption budgets for ordinary services, and unhealthyPodEvictionPolicy AlwaysAllow. I would also make sure there is surge capacity during upgrades, enforce the standard with admission policies, and be explicit that budgets do nothing for node crashes or zone outages; spreading and headroom cover those.',
    followUps: [
      {
        prompt: 'A team insists that their single-replica service must not be disrupted and sets `minAvailable: 1`. How do you handle that?',
        difficulty: 'advanced',
        keyPoints: [
          'With one replica that budget blocks every voluntary eviction, so drains for that node can never complete',
          'It does not protect against node failure, so availability is an illusion',
          'Either run at least two replicas with a budget that permits one disruption, or accept planned downtime with a maintenance procedure',
          'If the service cannot run two replicas (for example a singleton consumer), use leader election with a standby',
        ],
        modelAnswer:
          'I would show them that the budget gives them nothing they want. With one replica, minAvailable one means no voluntary eviction can ever succeed, so every node upgrade stalls on their Pod and the platform eventually overrides it anyway, while a node crash takes the service down regardless. If the service matters, it needs at least two replicas spread across nodes, with a budget that allows one to be disrupted. If it is a true singleton, I would suggest leader election with a warm standby. If neither is worth it, then the honest answer is that it accepts a short restart during maintenance, and we document that instead of hiding it behind a budget.',
      },
      {
        prompt: 'A whole availability zone is lost. What protects `checkout-api` then, and what has to be true for that protection to work?',
        difficulty: 'expert',
        keyPoints: [
          'Budgets play no role; the protection is spreading across zones plus enough capacity in the remaining zones',
          'Each remaining zone must absorb its share: with three zones, run at N+1 so two zones can carry the peak',
          'The cluster autoscaler or node pools must be able to add nodes in the surviving zones; zonal volumes cannot follow',
          'Dependencies matter too: databases, caches and load balancers must survive the zone loss',
        ],
        modelAnswer:
          'In a zone outage nothing goes through the eviction API, so budgets are irrelevant. What protects the service is that replicas were already spread across zones and that the surviving zones can carry the load. That means capacity planning: with three zones, the service and its nodes are sized so that two zones handle peak traffic, or the autoscaler can add nodes there quickly, assuming the cloud has capacity during a regional event. Stateful pieces are the harder part, because zonal disks cannot move, so the databases and caches behind the service need their own cross-zone replication and failover. I would test it with a zone evacuation exercise, not assume it.',
      },
    ],
    prerequisites: ['Pod termination', 'Scheduling and topology', 'Readiness probes'],
    versions: [
      { tech: 'Kubernetes', range: '1.31+', note: 'unhealthyPodEvictionPolicy is stable.' },
      { tech: 'Kubernetes', range: '1.19+', note: 'topologySpreadConstraints are stable.' },
    ],
    references: [
      { title: 'Kubernetes documentation: Disruptions', url: 'https://kubernetes.io/docs/concepts/workloads/pods/disruptions/', kind: 'official', locator: 'Voluntary and involuntary disruptions; Pod disruption budgets' },
      { title: 'Kubernetes documentation: Specifying a Disruption Budget for your Application', url: 'https://kubernetes.io/docs/tasks/run-application/configure-pdb/', kind: 'official', locator: 'Healthiness of a Pod; Unhealthy Pod Eviction Policy' },
      { title: 'Kubernetes documentation: API-initiated eviction', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/api-eviction/', kind: 'official', locator: 'Calling the Eviction API; Stuck evictions' },
      { title: 'Kubernetes documentation: Pod Topology Spread Constraints', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/', kind: 'official', locator: 'topologySpreadConstraints field' },
      { title: 'Kubernetes documentation: Safely Drain a Node', url: 'https://kubernetes.io/docs/tasks/administer-cluster/safely-drain-node/', kind: 'official', locator: 'Use kubectl drain to remove a node from service' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions', 'rubric', 'explanation'], limitations: 'Kubernetes behaviour was read against the official docs. Zone capacity advice and the platform standard are judgement, read for balance only.', fingerprint: 'eddd2c576baca18d' },
  },
])
