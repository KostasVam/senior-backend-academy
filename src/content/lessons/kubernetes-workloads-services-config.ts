import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'kubernetes-workloads-services-config',
    title: 'Kubernetes workloads, Services and configuration',
    objectives: [
      { concept: 'kubernetes-workloads', objective: 'k8s-workload-choice' },
      { concept: 'kubernetes-workloads', objective: 'k8s-stateful' },
      { concept: 'kubernetes-workloads', objective: 'k8s-probes' },
      { concept: 'kubernetes-workloads', objective: 'k8s-config-secrets' },
      { concept: 'kubernetes-service-networking', objective: 'k8s-service-endpoints' },
    ],
    level: 2,
    prerequisites: ['container-images', 'container-isolation', 'dns-resolution', 'tcp-connection'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['container-images', 'container-isolation', 'dns-resolution', 'tcp-connection'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: choosing a workload controller',
        items: [{ kind: 'question', id: 'infra-kubernetes-004' }],
      },
      {
        id: 'workloads',
        type: 'explanation',
        title: 'Pods, controllers, labels and storage',
        depths: {
          refresher: [
            '- A **Pod** is one or more containers that share a network namespace (one IP) and volumes. It is the unit the scheduler places.',
            '- **ReplicaSet**: keeps N identical Pods matching its selector. **Deployment**: manages ReplicaSets, one per Pod template, and rolls between them.',
            '- **StatefulSet**: Pods with stable ordinal names (`db-0`, `db-1`), stable DNS names through a headless Service, and a PersistentVolumeClaim per Pod that survives rescheduling and, by default, scale-down and deletion (`persistentVolumeClaimRetentionPolicy`).',
            '- **Job**: runs Pods until enough succeed, retrying failures (`backoffLimit`, 6 by default). **CronJob**: creates Jobs on a schedule. **DaemonSet**: one Pod per node.',
            '- **Labels** are key-value pairs on objects; **selectors** choose objects by labels. A selector matches only if every one of its entries matches.',
            '- A **PersistentVolumeClaim** (PVC) asks for storage; a **PersistentVolume** is the storage that satisfies it, often provisioned on demand through a StorageClass.',
          ].join('\n'),
          foundational: [
            'Kubernetes never runs a container on its own: it runs **Pods**. A Pod is a small group of containers that always land on the same node, share one IP address and port space, and can share volumes. Most Pods have one application container; a second container, a sidecar, ships logs or proxies traffic. Pods are disposable. When one goes away, nothing brings that Pod back; a **controller** creates a new one.',
            '',
            'Which controller you choose is a statement about the workload:',
            '',
            '- A **Deployment** is for interchangeable replicas: any Pod can replace any other, names are random, and updates replace Pods a few at a time. Under the hood it creates a **ReplicaSet** for each version of the Pod template, and the ReplicaSet keeps the right number of Pods.',
            '- A **StatefulSet** is for members that need an identity. The documentation lists what it provides: stable, unique network identifiers; stable, persistent storage; ordered, graceful deployment and scaling; ordered rolling updates. It requires a **headless Service** for the network identity, which you create yourself. By default, deleting or scaling it down does not delete the volumes, to keep data safe. It does not replicate data or manage membership; that remains the database’s job.',
            '- A **Job** runs work to completion. Its Pods may use only the restart policies `Never` or `OnFailure`, failed Pods are retried up to `backoffLimit`, and the documentation warns that the same program may sometimes be started twice, so the work must cope with restarts and duplicates. A **CronJob** creates Jobs on a schedule.',
            '- A **DaemonSet** runs one Pod on every node, for node agents.',
            '',
            '**Labels and selectors** tie everything together. A Deployment finds its Pods by selector, a Service finds its endpoints by selector, a NetworkPolicy chooses Pods by selector. Every entry of a selector must match, so adding a label to a selector narrows it.',
            '',
            '**Storage.** A container’s filesystem disappears with the container, as the containers lesson explains for image layers. Data that must outlive a Pod goes into a volume backed by a **PersistentVolume** (PV), which a Pod requests through a **PersistentVolumeClaim** (PVC): a request for a size and an access mode. When no existing volume matches, the cluster can provision one through a StorageClass. A PV has a lifecycle independent of any Pod.',
            '',
            '**Common misconceptions.** "A StatefulSet makes a database highly available": it gives each member a stable name and its own volume; replication and failover are the database’s. "A bare Pod is recreated when its node dies": only controllers create Pods.',
          ].join('\n'),
          mechanism: [
            '**Why StatefulSet identity matters.** Each Pod `db-N` gets a claim named after the claim template and the Pod, such as `data-db-N`. If `db-1` is deleted, the new `db-1` asks for the same claim and mounts the same volume. When a node is lost, the StatefulSet controller does not start a second `db-1` while the first may still exist, because two Pods with one identity could write to one volume; recovery needs proof that the old Pod is gone.',
            '',
            '**Jobs and idempotency.** A Job counts successful completions. If a Pod fails, the controller starts a new Pod, which must deal with temporary files, locks and partial output from the previous attempt. Design Job work so that running it twice gives the same result, for example by keying output on the input it processed.',
          ].join('\n'),
        },
        simplifications: [
          'Access modes, storage classes and volume expansion are named only. Volumes that live on one node, as in a local kind cluster, cannot follow a Pod to another node.',
          'Pod management policies, update strategies and partitions of StatefulSets are left out.',
        ],
      },
      {
        id: 'services',
        type: 'explanation',
        title: 'Services, EndpointSlices and cluster DNS',
        depths: {
          refresher: [
            '- A **Service** gives a stable virtual IP (the cluster IP) and DNS name to the Pods its selector matches. `port` is what clients call; `targetPort` is where traffic goes in the Pod and defaults to `port`.',
            '- **EndpointSlices** list the Pod addresses and target port behind a Service. Pods that are not ready are not used for regular traffic.',
            '- **DNS**: `<service>.<namespace>.svc.<cluster-domain>`. From the same namespace `<service>` is enough; from another, use at least `<service>.<namespace>`.',
            '- A **headless** Service (`clusterIP: None`) has no virtual IP: DNS returns the ready Pods’ addresses directly.',
            '- Diagnose from the outside in: name, Service, EndpointSlice, Pod, process.',
          ].join('\n'),
          foundational: [
            'Pods come and go and their IPs change, so clients need something stable. A **Service** provides it: a name in cluster DNS, a virtual IP address that stays the same for the Service’s life, and a port. Behind it is whatever set of Pods currently matches its selector.',
            '',
            'The link between the two is a set of **EndpointSlices**. The control plane keeps scanning for Pods that match the Service’s selector and records their IPs and the target port in EndpointSlices, along with whether each endpoint is ready. Readiness comes from the Pod’s readiness probe: a Pod that fails it is removed from the slices of every Service that matches it. On each node, kube-proxy or the network plugin turns this list into forwarding rules, so a connection to the cluster IP and `port` ends up at one ready Pod’s IP and `targetPort`.',
            '',
            '**Ports.** `port` is the number clients use on the Service; `targetPort` is the number in the Pod that receives the traffic. By default they are equal. `targetPort` may also name a port declared on the container (`name: http`), which lets the Pods change the number without breaking the Service.',
            '',
            '**Names.** Cluster DNS gives a normal Service a record of the form `my-svc.my-namespace.svc.cluster.local` (the last part is the cluster domain) that resolves to its cluster IP. The kubelet writes each Pod’s `/etc/resolv.conf` with a search list starting with its own namespace, so a bare `my-svc` resolves only within that namespace. The DNS documentation’s example: from namespace `test`, a query for `data` finds nothing when the Service lives in `prod`, while `data.prod` works.',
            '',
            '**Headless Services** set `clusterIP: None`. There is no virtual IP and no proxying; DNS returns the addresses of the ready Pods. StatefulSets use one so that each member has its own name, such as `db-0.db.my-namespace.svc.cluster.local`.',
            '',
            '**Common misconceptions.** "Ready Pods mean a working Service": the selector must match and the target port must be the one the process listens on. "A Service name works from any namespace": only when qualified with the namespace.',
          ].join('\n'),
          production: [
            '- **Read the EndpointSlice first** when a Service misbehaves: `kubectl get endpointslices -l kubernetes.io/service-name=<name>`. No endpoints points to the selector or readiness; endpoints on the wrong port point to `targetPort`.',
            '- **Use named ports** so the Service follows the container.',
            '- **Alert on Services with no ready endpoints**, and smoke-test through the Service after each deployment, not only `rollout status`.',
            '- **Qualify names across namespaces**, or configure clients with the full name.',
          ].join('\n'),
        },
        simplifications: [
          'Service types NodePort, LoadBalancer and ExternalName, traffic policies and session affinity are left out. Ingress and Gateway API are in the lesson "Kubernetes access, isolation and packaging".',
          'How kube-proxy or a network plugin implements forwarding is not described.',
        ],
      },
      {
        id: 'request-path',
        type: 'diagram',
        title: 'One request, hop by hop',
        purpose:
          'Follow the request from top to bottom. Each row is a hop with its own object and its own typical failure, and the last column is the evidence that tests it. The first failing row is where the fault is.',
        exhibit: {
          id: 'hops',
          kind: 'table',
          title: 'From a client Pod in namespace web to the ledger process in namespace payments',
          columns: ['Hop', 'What decides it', 'Typical fault', 'Evidence'],
          rows: [
            ['Name to cluster IP', 'cluster DNS and the client’s search list', 'unqualified name from another namespace', 'nslookup ledger.payments from the client namespace'],
            ['Cluster IP:port to endpoints', 'Service selector and port mapping', 'selector matches no Pod; wrong targetPort', 'kubectl get service ledger -o yaml'],
            ['Endpoint list', 'EndpointSlices, from selector and readiness', 'no ready endpoints; endpoints on the wrong port', 'kubectl get endpointslices -l kubernetes.io/service-name=ledger'],
            ['Pod IP:targetPort', 'network path and policies', 'a NetworkPolicy drops the source', 'curl from a temporary Pod straight to the Pod IP'],
            ['Process', 'what the program listens on', 'bound to 127.0.0.1 or another port', 'ss -ltn inside the container, or the startup log'],
          ],
          caption: 'A summary of the Service, DNS and debugging documentation. Commands are examples; output is not shown.',
        },
        alt: 'A table of five hops. First, name to cluster IP, decided by cluster DNS and the search list; a typical fault is an unqualified name from another namespace; test with nslookup ledger.payments. Second, cluster IP and port to endpoints, decided by the Service selector and port mapping; faults are a selector matching no Pod or a wrong targetPort; read the Service. Third, the endpoint list in EndpointSlices, built from the selector and readiness; faults are no ready endpoints or the wrong port; list the EndpointSlices. Fourth, Pod IP and target port, decided by the network path and policies; a NetworkPolicy may drop the source; curl the Pod IP directly. Fifth, the process, which may listen only on 127.0.0.1 or another port; check with ss inside the container.',
      },
      {
        id: 'worked-trace',
        type: 'worked-example',
        title: 'Worked example: where does one request end up?',
        problem:
          'A Pod in namespace `web` calls `http://ledger.payments/`. The Service `ledger` in `payments` has `port: 80`, `targetPort: http`, and selects `app: ledger`. Three Pods carry that label; their container declares `name: http, containerPort: 8080`. Two Pods are ready (10.244.1.7 and 10.244.2.9); the third, 10.244.1.8, fails its readiness probe. Trace the request and say which addresses can receive it.',
        assumptions: [
          'The cluster domain is cluster.local and the Service’s cluster IP is 10.96.40.12.',
          'No NetworkPolicy applies.',
        ],
        steps: [
          {
            text: 'The client resolves `ledger.payments`. The search list expands it to `ledger.payments.svc.cluster.local`, which resolves to 10.96.40.12.',
            why: 'The namespace in the name is required: a bare `ledger` would be searched in `web` first and find nothing.',
            state: 'destination: 10.96.40.12:80',
          },
          {
            text: 'The Service maps port 80 to `targetPort: http`, which each Pod resolves to its container port named `http`, 8080.',
            why: 'A named target port is looked up per Pod, so the Service does not hard-code the number.',
          },
          {
            text: 'The EndpointSlice lists the three Pod IPs on port 8080, with 10.244.1.8 marked not ready. Only the two ready endpoints receive regular traffic.',
            why: 'Readiness decides membership in the usable set; the unready Pod keeps running and returns when its probe passes.',
            state: 'usable endpoints: 10.244.1.7:8080, 10.244.2.9:8080',
            learnerCompletes: true,
          },
          {
            text: 'The node’s forwarding rules send the connection to one of the two, for example 10.244.2.9:8080, where the process accepts it.',
            why: 'The cluster IP exists only in those rules; the packet that reaches the Pod is addressed to the Pod IP and the target port.',
          },
        ],
        result:
          'The request can reach 10.244.1.7:8080 or 10.244.2.9:8080, never the unready 10.244.1.8 and never anything on port 80 inside a Pod. Every hop used a different object: DNS, the Service, the EndpointSlice and the Pod.',
        incorrectApproach: {
          approach: 'Test the Service by running curl against one Pod’s IP on 8080, see it answer, and conclude that the Service works.',
          whyItFails:
            'That bypasses DNS, the Service’s selector and port mapping, and the readiness filter, which are where Service faults live. Test through the Service name from the client’s namespace, then go hop by hop.',
        },
      },
      {
        id: 'probes-config',
        type: 'explanation',
        title: 'Probes, ConfigMaps and Secrets',
        depths: {
          refresher: [
            '- **Startup probe**: until it succeeds once, liveness and readiness probes do not run. If it keeps failing for `failureThreshold × periodSeconds`, the kubelet kills the container and the restart policy applies.',
            '- **Liveness probe**: failure restarts the container. Check only that the process itself is not stuck.',
            '- **Readiness probe**: failure removes the Pod from its Services’ endpoints; nothing restarts. It runs for the container’s whole life.',
            '- **ConfigMap**: non-secret configuration, delivered as environment variables or mounted files. Environment variables are fixed at container start; mounted files update eventually, except with `subPath`.',
            '- **Secret**: the same delivery, with base64 in the API. Base64 is an encoding: Secrets are stored unencrypted in etcd unless encryption at rest is configured on the API server, and anyone who can create a Pod in a namespace can read its Secrets.',
          ].join('\n'),
          foundational: [
            '**Probes.** The kubelet asks three different questions of a container, and each answer has a different consequence.',
            '',
            '- *Has it finished starting?* The **startup probe**. While it has not yet succeeded, the other two probes are not run, which gives a slow start its own budget. The documentation’s example allows 30 failures at a 10-second period, five minutes, before the container is killed.',
            '- *Is it stuck beyond repair?* The **liveness probe**. Failure makes the kubelet restart the container. The documentation warns that liveness probes must truly indicate unrecoverable failure, such as a deadlock, and that a careless one causes cascading failures: containers restarted under high load, more load on the rest.',
            '- *Should it receive traffic now?* The **readiness probe**. Failure removes the Pod’s address from the EndpointSlices of every matching Service. Nothing restarts, and the probe keeps running, so the Pod returns when it recovers.',
            '',
            '**ConfigMaps** hold configuration that is not secret; the documentation is explicit that they provide no secrecy or encryption. A container consumes them as environment variables or as files in a volume. The kubelet reads the ConfigMap when it starts the container, so environment variables keep their value until the container restarts. Mounted files are refreshed eventually, after the kubelet’s sync period and a cache delay, but never through a `subPath` mount, and the application must reread them. A ConfigMap marked `immutable: true` cannot be changed, only replaced, which protects against accidental edits.',
            '',
            '**Secrets** look the same to a Pod. In the API their values are base64-encoded, which the documentation describes as obscuring the data without providing any useful confidentiality. By default they are stored unencrypted in etcd; encryption at rest is an option you configure on the API server. Anyone with API access to them can read them, and anyone allowed to create a Pod in the namespace, directly or through a Deployment, can mount and read any Secret there. Many teams prefer mounting a Secret as a file to passing it as an environment variable, because every child process inherits the environment and diagnostic output that prints it exposes the value.',
            '',
            '**Common misconceptions.** "Kubernetes pushes a ConfigMap change into running Pods": only mounted files, eventually; environment variables need a new container. "A Secret is encrypted": it is base64 in the API and unencrypted in etcd by default.',
          ].join('\n'),
          production: [
            '- **Budget the startup probe** from the slowest start you have observed, with margin, and keep the liveness probe strict after it.',
            '- **Keep dependencies out of liveness**: a restart cannot fix a database outage, and all replicas would restart together.',
            '- **Think before putting a shared dependency in readiness**: it removes every replica from the Service at once.',
            '- **Make configuration part of the rollout**: a ConfigMap with a content hash in its name, referenced from the Pod template, turns a configuration change into a normal rollout that can be watched and undone.',
            '- **Treat deploy rights as Secret read rights**, enable encryption at rest, mount Secrets as files. Lab 3 of the cloud-platform-lab asks you to pass the database password as a mounted file rather than an environment variable.',
          ].join('\n'),
        },
        simplifications: [
          'Probe mechanisms (HTTP, TCP, exec, gRPC) and the timing fields other than period and failure threshold are left out.',
          'Encryption at rest, external secret managers and projected volumes are only named.',
        ],
      },
      {
        id: 'probes-table',
        type: 'diagram',
        title: 'The three probes side by side',
        purpose:
          'Compare the last two columns: only one probe can take traffic away without restarting anything, and only two can restart the container. Choose each probe by the consequence you want, not by the endpoint you happen to have.',
        exhibit: {
          id: 'probes',
          kind: 'table',
          title: 'What each probe does',
          columns: ['Probe', 'Runs', 'On repeated failure', 'Effect on traffic', 'Effect on the container'],
          rows: [
            ['startup', 'from container start until its first success', 'kubelet kills the container; restart policy applies', 'none yet: the Pod is not ready', 'restarted, start-up begins again'],
            ['liveness', 'after startup has succeeded, for the container’s life', 'kubelet restarts the container', 'the Pod leaves endpoints while the new container starts', 'new process; memory lost'],
            ['readiness', 'after startup has succeeded, for the container’s life', 'Pod marked not ready', 'removed from every matching Service’s endpoints', 'none: keeps running'],
          ],
          caption: 'From the Kubernetes documentation on liveness, readiness and startup probes.',
        },
        alt: 'A table of three probes. The startup probe runs from container start until its first success; on repeated failure the kubelet kills the container and the restart policy applies, and start-up begins again. The liveness probe runs after startup has succeeded, for the container’s life; failure restarts the container with a new process, and the Pod leaves endpoints while the new container starts. The readiness probe also runs for the container’s life; failure marks the Pod not ready and removes it from every matching Service’s endpoints, but the container keeps running.',
      },
      {
        id: 'guided-probes',
        type: 'guided',
        title: 'Guided practice: three probes for a slow-starting service',
        item: { kind: 'question', id: 'infra-kubernetes-018' },
        support:
          'For each blank, first say what should happen when that probe fails, then pick the endpoint or number that produces it. For the budget, multiply the failure threshold by the period and compare with both requirements. Hints are available.',
      },
      {
        id: 'apply-target-port',
        type: 'application',
        title: 'Application: a Service with ready endpoints that refuses connections',
        item: { kind: 'question', id: 'infra-kubernetes-016' },
      },
      {
        id: 'apply-hops',
        type: 'application',
        title: 'Application: checking a Service hop by hop',
        item: { kind: 'question', id: 'infra-kubernetes-017' },
      },
      {
        id: 'recall-statefulset',
        type: 'recall',
        title: 'Recall: scaling a StatefulSet down and up again',
        item: { kind: 'question', id: 'infra-kubernetes-007' },
      },
      {
        id: 'transfer-selector',
        type: 'transfer',
        title: 'Transfer: an outage at the end of a successful rollout',
        item: { kind: 'question', id: 'infra-kubernetes-009' },
        shift:
          'The broken selector is not visible in a single Service but appears only through a release process, as error rates that climb while the rollout reports success.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Choose the controller by the contract: interchangeable replicas (Deployment), identity and own storage (StatefulSet), completion (Job, CronJob), one per node (DaemonSet).',
          'Selectors tie Pods to controllers, Services and policies; every entry must match.',
          'A Service is a name and a virtual IP; its EndpointSlices hold the ready Pod addresses on the target port. Debug from the name to the process.',
          'Startup protects the start, liveness restarts a stuck process, readiness takes a Pod out of traffic without restarting it.',
          'Environment variables from a ConfigMap are fixed at container start; mounted files update eventually, never through subPath.',
          'Base64 is not encryption: Secrets are readable by anyone who can read them through the API, read etcd, or create Pods in the namespace.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'apply-target-port', 'apply-hops', 'recall-statefulset', 'transfer-selector'] },
    resources: [
      { kind: 'primer', id: 'infrastructure/kubernetes' },
      { kind: 'project', id: 'cloud-platform-lab/kubernetes' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '602ceba677c687d1',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
