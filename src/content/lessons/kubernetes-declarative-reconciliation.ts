import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'kubernetes-declarative-reconciliation',
    title: 'Kubernetes: declarative state and reconciliation',
    objectives: [{ concept: 'kubernetes-workloads', objective: 'k8s-reconcile' }],
    level: 2,
    prerequisites: ['container-images', 'container-isolation'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['container-images', 'container-isolation'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: from kubectl apply to a Pod receiving traffic',
        items: [{ kind: 'question', id: 'infra-kubernetes-006' }],
      },
      {
        id: 'components',
        type: 'explanation',
        title: 'Desired state, observed state and the components between them',
        depths: {
          refresher: [
            '- You write **desired state** as API objects; the cluster reports **observed state** in their `status`. Controllers work to close the gap, again and again.',
            '- The **API server** is the only component that talks to **etcd**, the store of every object. Everything else reads and writes through the API server.',
            '- The **scheduler** binds Pods that have no node to a node. **Controllers** in the controller manager create and delete objects (a Deployment’s ReplicaSets, a ReplicaSet’s Pods). The **kubelet** on each node runs the Pods bound to it through the **container runtime**.',
            '- Components do not call each other: each one **watches** the objects it is responsible for and writes its results back.',
            '- A Pod is scheduled once and never moved. "Rescheduled" always means a new Pod was created and placed.',
            '- `kubectl apply` sends a declaration, not a command. Any field it declares is set to the declared value, whoever changed it in between.',
          ].join('\n'),
          foundational: [
            'Kubernetes is easiest to understand as a thermostat, which is the image its own documentation uses. You set the temperature you want (the **desired state**); the thermostat measures the room (the **observed** or current state) and switches the heating on or off until the two agree. It never finishes for good: when someone opens a window, it starts again.',
            '',
            'In Kubernetes the desired state is a set of API objects, written in YAML and stored by the cluster: a Deployment that asks for three replicas of an image, a Service that asks for a stable address in front of them. Each object has a `spec`, which you write, and a `status`, which the cluster writes. A **controller** is a loop that compares the two for one kind of object and acts on the difference.',
            '',
            'The pieces, using the descriptions from the Kubernetes components page:',
            '',
            '- **kube-apiserver** exposes the Kubernetes HTTP API. It authenticates and authorises every request, runs admission checks and stores the result.',
            '- **etcd** is the consistent, highly available key-value store behind the API server. Only the API server talks to it.',
            '- **kube-scheduler** looks for Pods not yet bound to a node and assigns each to a suitable one.',
            '- **kube-controller-manager** runs the built-in controllers: Deployment, ReplicaSet, node, EndpointSlice and many more.',
            '- **kubelet**, one per node, makes sure the Pods bound to its node are running, through the **container runtime**, the software that actually runs containers.',
            '- **kube-proxy**, optional, maintains network rules on each node to implement Services.',
            '',
            'Two consequences matter every day. First, **nobody gives orders**. `kubectl` writes an object and returns; whatever happens afterwards is the result of several loops each noticing a change. Second, **things are replaced, not repaired**. If a Pod disappears, the ReplicaSet controller does not restore it; it notices that fewer Pods exist than desired and creates a new one, with a new name and a new IP. The Pod lifecycle documentation puts it plainly: a given Pod is never "rescheduled" to a different node; it can only be replaced.',
            '',
            'The containers themselves are ordinary processes on the node’s kernel, as the lesson "The kernel, system calls, signals, scheduling and deadlock" explains. Kubernetes adds the loops that decide which processes should exist where.',
            '',
            '**Common misconceptions.** "kubectl tells the scheduler to start my Pod": it only stores an object. "Deleting a Pod restarts it": the Pod is gone, and a controller, if there is one, creates a different Pod. "A stable cluster means nothing is happening": the documentation notes that a cluster may never reach a stable state, and that this does not matter as long as the controllers keep making useful changes.',
          ].join('\n'),
          mechanism: [
            '**Watches and level-triggered loops.** Controllers keep a watch on the API server and receive changes to the objects they care about. They do not act on the event as an instruction; they look at the whole current state and work out what is missing. That is why a controller that was down for a while catches up when it returns: the difference is still there.',
            '',
            '**Selection by labels.** A ReplicaSet counts the Pods that match its selector, not a list of Pods it remembers. Pods carry an owner reference to their ReplicaSet, but the count is over matching Pods. Change a Pod’s labels so that it no longer matches, and the ReplicaSet creates a replacement while the relabelled Pod keeps running, released; the ReplicaSet documentation describes this as a way to take a Pod out of service for debugging. Services select their endpoints by labels in the same way.',
            '',
            '**What happens when a node is lost.** A node proves it is alive through two heartbeats: updates to its Node status and a Lease object in `kube-node-lease`. When they stop, the node controller sets the Node’s `Ready` condition to `Unknown`, and the node gets the taint `node.kubernetes.io/unreachable` with the `NoExecute` effect, so nothing new is scheduled there. Kubernetes adds a toleration of 300 seconds for that taint to every Pod that does not set its own, so the Pods stay bound to the lost node for five minutes, then are evicted. The ReplicaSet controller no longer counts them as active and creates replacements, which the scheduler places on healthy nodes. On a node that is only partitioned, the eviction cannot reach the kubelet, so the old containers may keep running until it reconnects. The node controller also limits how fast it evicts, slows down or, in small clusters, stops when a large share, but not all, of a zone’s nodes is unhealthy, and evicts nothing when no node in the cluster is healthy, on the theory that the control plane, not the nodes, has lost connectivity.',
            '',
            '**How apply computes a change.** Client-side `kubectl apply` stores the file it applied in the annotation `kubectl.kubernetes.io/last-applied-configuration`. On the next apply it clears fields that were in the last applied file but are no longer in the new one, and sets fields in the new file whose values differ from the live object. A field that the file never mentions keeps whatever value another writer gave it, such as `replicas` set by `kubectl scale`. A field the file does mention is reset to the file’s value, even if an autoscaler changed it on purpose. Server-side apply records a field manager per field and reports a conflict instead of overwriting silently.',
          ].join('\n'),
          production: [
            '- **Find the loop that is stuck.** Every symptom belongs to one stage: no ReplicaSet (controller manager or admission), Pods without a node (scheduler), Pods bound but not running (kubelet, image, volumes), running but not receiving traffic (readiness or the Service selector). Events name the component.',
            '- **Never fight a controller.** Editing an object a controller owns, such as a ReplicaSet’s replica count under a Deployment, is undone at the next reconciliation. Change the owner instead.',
            '- **Give every field one owner.** If an autoscaler, an operator or a webhook writes a field, the manifest must leave it out. The HPA documentation says this explicitly for `spec.replicas`.',
            '- **Plan for a node’s disappearance.** With the defaults, a lost node’s Pods are replaced after about five minutes plus start-up time; the remaining replicas must carry the load meanwhile.',
            '- **Know what your environment can show.** The Academy’s cloud-platform-lab runs a single-node kind cluster: lab 3 asks you to delete a ferry Pod and `postgres-0` and watch the controllers replace them, but one node cannot show node loss, zones or rescheduling to another machine, and it is not highly available.',
          ].join('\n'),
        },
        simplifications: [
          'Admission webhooks, the cloud controller manager and custom controllers (operators) are only named or left out.',
          'The node controller’s grace period and eviction rate settings are described without their exact values, which depend on the version and the cluster’s flags.',
          'Server-side apply is described only in its effect on field ownership.',
        ],
      },
      {
        id: 'components-table',
        type: 'diagram',
        title: 'Who watches what, and who writes what',
        purpose:
          'Read each row from left to right: every component watches some objects and writes others, and none of them talks directly to another. Notice that only the API server touches etcd, and that the kubelet is the only component that runs anything.',
        exhibit: {
          id: 'components',
          kind: 'table',
          title: 'Control plane and node components in one reconciliation',
          columns: ['Component', 'Watches', 'Writes', 'Never does'],
          rows: [
            ['kube-apiserver', 'requests from every client', 'objects into etcd, after authentication, authorisation and admission', 'run containers or choose nodes'],
            ['etcd', '(nothing; it is a store)', 'what the API server tells it', 'talk to any component other than the API server'],
            ['Deployment controller', 'Deployments, their ReplicaSets', 'ReplicaSets, one per Pod template', 'create Pods itself'],
            ['ReplicaSet controller', 'ReplicaSets, Pods matching their selectors', 'Pods (create when too few, delete when too many)', 'choose a node'],
            ['kube-scheduler', 'Pods with no node', 'a binding of each Pod to a node', 'start containers'],
            ['kubelet', 'Pods bound to its node', 'Pod status: container states, readiness', 'decide which Pods should exist'],
            ['EndpointSlice controller', 'Services, Pods and their readiness', 'EndpointSlices listing ready addresses', 'forward packets (kube-proxy or the network plugin does)'],
          ],
          caption: 'Component roles as described in the Kubernetes components and controller documentation.',
        },
        alt: 'A table of seven components. The API server watches requests from every client and writes objects into etcd after authentication, authorisation and admission; it never runs containers or chooses nodes. etcd watches nothing and only stores what the API server tells it. The Deployment controller watches Deployments and writes ReplicaSets, never Pods. The ReplicaSet controller watches ReplicaSets and matching Pods and creates or deletes Pods, never choosing a node. The scheduler watches Pods with no node and writes a binding, never starting containers. The kubelet watches Pods bound to its node and writes Pod status, never deciding which Pods should exist. The EndpointSlice controller watches Services and Pod readiness and writes EndpointSlices, while kube-proxy or the network plugin forwards packets.',
      },
      {
        id: 'worked-delete',
        type: 'worked-example',
        title: 'Worked example: deleting one Pod of a three-replica Deployment',
        problem:
          'The Deployment `quotes` has 3 ready replicas behind the Service `quotes`. An engineer runs `kubectl delete pod quotes-5f7b9c-abc12` to "restart" one replica. Trace which component does what until the Service again has three ready endpoints, and say what is different afterwards.',
        assumptions: [
          'The Pod has the default 30-second termination grace period and handles SIGTERM.',
          'The cluster has room for a new Pod; the image is already on the nodes.',
        ],
        steps: [
          {
            text: 'The API server records a deletion timestamp and the grace period on the Pod. The Pod is now Terminating; its endpoint is reported as not ready, so the Service stops sending it new connections.',
            why: 'Deletion is a request recorded on the object. Every other component learns about it through its watch, so this is where the chain starts.',
            state: 'Pods: abc12 Terminating, 2 others Ready · ready endpoints: 2',
          },
          {
            text: 'The kubelet on the Pod’s node runs any preStop hook, sends SIGTERM to the container’s main process and, if it is still running when the grace period ends, SIGKILL.',
            why: 'The kubelet is the only component that can stop the containers. The timing of the signals is covered in the lesson on kernel signals.',
          },
          {
            text: 'The ReplicaSet controller counts the Pods that match its selector and are not being deleted: 2, against 3 desired. It creates a new Pod object from its template.',
            why: 'This is the reconciliation itself. The controller does not know or care why a Pod went away; it only sees that the observed count is below the desired count.',
            state: 'Pods: abc12 Terminating, 2 Ready, 1 new with no node',
            learnerCompletes: true,
          },
          {
            text: 'The scheduler binds the new Pod to a node with enough unrequested capacity; that node’s kubelet starts its containers.',
            why: 'Scheduling and running are separate loops. The new Pod may land on a different node from the deleted one.',
          },
          {
            text: 'When the new Pod’s readiness probe passes, the EndpointSlice controller lists its address as ready.',
            why: 'Traffic follows readiness, not creation. Until this step the Service has only two ready endpoints.',
            state: 'ready endpoints: 3 · the deleted Pod object is gone',
          },
        ],
        result:
          'Three ready replicas again, but not the same three: the new Pod has a different name, UID and IP, and anything held only in the old Pod’s memory or `emptyDir` volume is gone. Deleting the Pod did not restart it; it made a controller create a replacement.',
        incorrectApproach: {
          approach: 'Delete all three Pods at once to pick up a changed ConfigMap faster, on the reasoning that Kubernetes restarts them anyway.',
          whyItFails:
            'The ReplicaSet creates three replacements, but until they are ready the Service has no ready endpoints, so every request fails. Deletion bypasses the Deployment’s rolling update limits. `kubectl rollout restart` changes the Pod template instead, so the Deployment replaces Pods within its `maxUnavailable` and `maxSurge` limits.',
        },
      },
      {
        id: 'recall-relabel',
        type: 'recall',
        title: 'Recall: relabelling one Pod of a Deployment',
        item: { kind: 'question', id: 'infra-kubernetes-015' },
      },
      {
        id: 'apply-node-loss',
        type: 'application',
        title: 'Application: what the control plane does when a node disappears',
        item: { kind: 'question', id: 'infra-kubernetes-013' },
      },
      {
        id: 'transfer-apply',
        type: 'transfer',
        title: 'Transfer: replicas that drop on every deployment',
        item: { kind: 'question', id: 'infra-kubernetes-014' },
        shift:
          'The second writer of the desired state is no longer a person deleting a Pod but an autoscaler and a pipeline that both declare the replica count, and the evidence is a metric that dips after each deployment.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'You declare desired state as objects; controllers compare it with observed state and act on the difference, forever.',
          'Only the API server talks to etcd; the scheduler binds, controllers create and delete objects, the kubelet runs containers through the runtime.',
          'Pods are replaced, never repaired or moved: a replacement has a new name, UID and IP.',
          'Controllers and Services select Pods by labels at every reconciliation; changing labels moves a Pod out of their view.',
          'A lost node’s Pods are replaced after the default 300-second toleration of the unreachable taint, plus scheduling and start-up time.',
          'kubectl apply resets every field the file declares; leave out fields that an autoscaler or another controller owns.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'recall-relabel', 'apply-node-loss', 'transfer-apply'] },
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
      fingerprint: 'b178e352d8508f28',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
