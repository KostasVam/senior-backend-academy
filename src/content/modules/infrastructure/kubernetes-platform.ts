import { code, defineQuestions } from '@/content/define'

/**
 * Part 7E: Kubernetes reconciliation, workloads and Services, scheduling and failure states,
 * access control and packaging. Command output in exhibits is constructed for the question
 * unless a caption says it is quoted from the documentation; none of it was captured from a cluster.
 */
export default defineQuestions('infrastructure', 'kubernetes', [
  {
    id: 'infra-kubernetes-013',
    tags: ['reconciliation', 'node-failure', 'taints', 'replicaset', 'scheduler'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'What the control plane does when a node disappears',
    prompt:
      'The Deployment `quotes` runs 3 replicas on a cluster of three worker nodes. The node `node-b`, which runs one of the replicas, loses power and stays off. Nothing in the cluster has been configured away from its defaults: the Pods carry no tolerations of their own.\n\nPut the steps in the order in which they happen for the replica on `node-b`.',
    items: [
      { id: 'heartbeat', text: 'The kubelet on `node-b` stops renewing its Lease and stops updating the Node status.' },
      {
        id: 'unknown',
        text: 'The node controller sets the Node\'s `Ready` condition to `Unknown` and the node gets the taint `node.kubernetes.io/unreachable` with effect `NoExecute`; the scheduler no longer places new Pods there.',
      },
      {
        id: 'evict',
        text: 'The toleration of 300 seconds that Kubernetes added to the Pod expires, and the Pod is evicted: the API server marks it for deletion, although nobody can confirm that its containers have stopped.',
      },
      { id: 'replace', text: 'The ReplicaSet controller counts two active Pods against a desired three and creates a new Pod object.' },
      { id: 'bind', text: 'The scheduler binds the new Pod to `node-a` or `node-c`, and that node\'s kubelet starts its containers.' },
      { id: 'ready', text: 'The new Pod passes its readiness probe and its address is listed as ready in the Service\'s EndpointSlices.' },
    ],
    order: ['heartbeat', 'unknown', 'evict', 'replace', 'bind', 'ready'],
    explanation:
      'Nothing in Kubernetes "moves" a Pod. A chain of controllers, each watching the API server, notices a difference between what was declared and what is observed, and acts on its own part.\n\n1. **Heartbeats stop.** Each node proves it is alive through two heartbeats: updates to its Node status and a Lease object in `kube-node-lease`. A node without power sends neither.\n2. **The node controller marks it.** When the heartbeats are missing for longer than its grace period, the node controller sets the `Ready` condition to `Unknown`. The built-in taint `node.kubernetes.io/unreachable` corresponds to exactly that condition, and it carries the `NoExecute` effect. From now on the scheduler avoids the node.\n3. **The Pod waits out its toleration.** Kubernetes adds a toleration for `unreachable` and `not-ready` with `tolerationSeconds: 300` to every Pod that does not set its own, so the Pod stays bound to the lost node for five minutes. This is deliberate: a short network blip should not replace every Pod on a node. When the time is up the Pod is evicted. On a powered-off node the containers are already gone; on a partitioned node they may still be running, because the kubelet cannot hear the decision.\n4. **The ReplicaSet controller replaces it.** A Pod marked for deletion no longer counts as active, so the controller sees two of three and creates a new Pod from the template, with a new name and, later, a new IP.\n5. **The scheduler binds it** to a node with enough unrequested capacity, and that node\'s kubelet starts it.\n6. **Readiness gates traffic.** Only when the readiness probe passes does the new Pod become a ready endpoint of the Service.\n\nThe old Pod\'s endpoint stops being ready at the latest when the Pod is marked for deletion, because an EndpointSlice\'s `ready` condition means "serving and not terminating".',
    productionImplications:
      'With the defaults, a lost node costs its Pods\' share of capacity for at least five minutes plus the time to schedule, pull and start replacements, so the remaining replicas must carry the load meanwhile: plan replicas and requests with one node missing. Shorter `tolerationSeconds` speed up replacement for stateless services but cause churn on brief network problems. StatefulSets behave differently: the controller does not create a second Pod with the same identity while the old one may still exist, so a stateful member on a lost node can stay down until someone confirms the node is gone. Single-node clusters, such as a local kind cluster, have nowhere to reschedule and cannot show any of this.',
    misconceptions: [
      {
        claim: 'Kubernetes moves the Pod from the failed node to a healthy one.',
        correction:
          'A Pod is bound to one node for its whole life. The ReplicaSet controller creates a different Pod, with a new name and UID, and the scheduler places that one.',
      },
      {
        claim: 'Replacement starts as soon as the node stops responding.',
        correction:
          'By default every Pod tolerates the unreachable taint for 300 seconds, so the replacement is created about five minutes after the node is marked, not at once.',
      },
      {
        claim: 'Once a Pod is evicted from an unreachable node, its containers have stopped.',
        correction:
          'The API server cannot reach that kubelet. On a partitioned node the containers can keep running until the node reconnects and learns of the deletion.',
      },
    ],
    modelAnswer:
      'The kubelet stops sending heartbeats, both the Lease renewals and the Node status. After the grace period the node controller sets Ready to Unknown and the node gets the unreachable taint with NoExecute, so nothing new is scheduled there. The Pod has the default 300-second toleration for that taint, so it stays bound for five minutes and is then evicted, which only marks it for deletion; nobody can confirm the containers stopped if the node is just partitioned. The ReplicaSet controller now sees two active Pods out of three and creates a new Pod, the scheduler binds it to a healthy node, and it receives traffic only after its readiness probe passes.',
    followUps: [
      {
        prompt: 'The same node failure hits a StatefulSet member `db-1`. Why is it not replaced after five minutes, and what are the safe ways to recover?',
        difficulty: 'advanced',
        keyPoints: [
          'The StatefulSet controller will not create a second Pod with the same identity while the old Pod object still exists',
          'Two Pods with one identity could both write to the same volume or claim the same cluster membership',
          'Recovery needs confirmation that the node is really gone: deleting the Node object, the out-of-service taint, or a forced Pod deletion after the machine is fenced',
          'Forcing deletion of a Pod on a node that is only partitioned risks split brain',
        ],
      },
    ],
    prerequisites: ['Controllers and desired state', 'Taints and tolerations', 'Deployments and ReplicaSets'],
    versions: [{ tech: 'Kubernetes', range: '1.29+', note: 'Taint-based eviction runs in its own taint-eviction-controller since 1.29 (on by default, stable in 1.34); the behaviour is the same.' }],
    references: [
      { title: 'Kubernetes documentation: Nodes (heartbeats, node controller)', url: 'https://kubernetes.io/docs/concepts/architecture/nodes/', kind: 'official' },
      { title: 'Kubernetes documentation: Taints and Tolerations (taint based evictions)', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/', kind: 'official' },
      { title: 'Kubernetes documentation: Pod Lifecycle (Pods are scheduled once)', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/', kind: 'official' },
    ],
    hints: ['Which taint corresponds to a Ready condition of Unknown, and how long does a Pod tolerate it by default?'],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '677246f9a1fb599b',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-014',
    tags: ['kubectl-apply', 'hpa', 'reconciliation', 'field-ownership'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Replicas drop on every deployment',
    prompt:
      'The pipeline deploys `search-api` by running `kubectl apply -f k8s/` (client-side apply, kubectl\'s default) with the file shown. During the evening peak the autoscaler had scaled the Deployment to 10 replicas. Right after the 18:05 deployment, which only changed the image, 7 Pods began terminating, p99 latency tripled, and two minutes later the autoscaler scaled back up to 10. The same dip happens after every daytime deployment.\n\nSelect the line that causes the drop.',
    snippet: {
      language: 'yaml',
      code: code`
        apiVersion: apps/v1
        kind: Deployment
        metadata:
          name: search-api
        spec:
          replicas: 3
          selector:
            matchLabels:
              app: search-api
          strategy:
            rollingUpdate:
              maxSurge: 25%
              maxUnavailable: 0
          template:
            metadata:
              labels:
                app: search-api
            spec:
              containers:
                - name: app
                  image: registry.example/search/search-api:8.4.1
                  resources:
                    requests:
                      cpu: 500m
                      memory: 768Mi
        ---
        apiVersion: autoscaling/v2
        kind: HorizontalPodAutoscaler
        metadata:
          name: search-api
        spec:
          scaleTargetRef:
            apiVersion: apps/v1
            kind: Deployment
            name: search-api
          minReplicas: 3
          maxReplicas: 20
          metrics:
            - type: Resource
              resource:
                name: cpu
                target:
                  type: Utilization
                  averageUtilization: 60
      `,
    },
    answer: [6],
    lineNotes: {
      '13': '`maxUnavailable: 0` governs Pods replaced by the image change. It keeps old Pods until new ones are ready; it does not remove seven Pods at once.',
      '24': 'The CPU request is what makes CPU utilisation measurable for the autoscaler. Without it the HPA would not act on CPU at all.',
      '36': '`minReplicas: 3` is a floor for the autoscaler\'s own decisions. The autoscaler did not choose 3; it scaled back up as soon as it could.',
    },
    explanation:
      'Two writers own the same field. The autoscaler sets `spec.replicas` through the Deployment\'s scale subresource, and the pipeline declares `replicas: 3` in the manifest.\n\nClient-side apply compares the file with the live object and the `last-applied-configuration` annotation. A field present in the file whose value differs from the live value is set to the file\'s value. So each apply sets `spec.replicas` from 10 back to 3, the ReplicaSet controller terminates 7 Pods, and the autoscaler, at its next evaluations, sees high utilisation and scales up again. The Kubernetes HPA documentation describes exactly this: with an HPA enabled, remove `spec.replicas` from the manifest, otherwise every apply scales the workload to the value in the file, which causes thrashing.\n\nThe fix is to delete line 6 from the manifest. Removing it naively makes the next apply clear the field, which then defaults to 1, so the documentation describes a one-time migration: remove `replicas` from the `last-applied-configuration` first (`kubectl apply edit-last-applied`), or with server-side apply transfer ownership of the field to the autoscaler.',
    productionImplications:
      'Every controller that writes a field becomes a co-owner of the desired state, and declarative tooling must leave that field alone. The same pattern breaks GitOps agents that fight an autoscaler, admission webhooks that inject sidecars, and operators that manage annotations. Watch for it in metrics: a replica count that drops at every deployment and recovers a few minutes later is a signature. Server-side apply makes ownership explicit and reports a conflict instead of silently overwriting, which is one reason to prefer it in pipelines.',
    misconceptions: [
      {
        claim: 'kubectl apply only changes the fields that changed in the file since the last apply.',
        correction:
          'Apply sets every field in the file whose value differs from the live object, whoever changed it. A field written by an autoscaler is reset if the file also declares it.',
      },
      {
        claim: 'The autoscaler overrides spec.replicas in the manifest, so the value there is ignored.',
        correction: 'The autoscaler writes the same field as the manifest. Whichever wrote last wins until the other writes again.',
      },
    ],
    modelAnswer:
      'Line 6. The Deployment declares three replicas, and the autoscaler writes the same field through the scale subresource. Client-side apply sets every field in the file whose live value differs, so each deployment resets ten replicas to three, seven Pods terminate, and the HPA climbs back up a couple of minutes later. The Kubernetes documentation says to remove spec.replicas from the manifest when an HPA is active. I would do the one-time migration it describes, editing the last-applied annotation first or moving to server-side apply and transferring the field to the HPA, so that removing the line does not scale the Deployment to the default of one.',
    followUps: [
      {
        prompt: 'The team moves to server-side apply without removing `replicas`. What happens on the next deployment, and why is that better?',
        difficulty: 'advanced',
        keyPoints: [
          'Server-side apply tracks a field manager for every field',
          'The pipeline\'s apply conflicts with the manager that last set replicas and fails instead of silently resetting it, unless conflicts are forced',
          'Forcing conflicts would reproduce the reset; the right fix is still to drop the field from the manifest and leave it to the autoscaler',
        ],
      },
    ],
    prerequisites: ['kubectl apply', 'HorizontalPodAutoscaler', 'Deployments'],
    versions: [{ tech: 'Kubernetes', range: '1.23+', note: 'autoscaling/v2 is stable.' }],
    references: [
      { title: 'Kubernetes documentation: Horizontal Pod Autoscaling (migrating Deployments and StatefulSets to horizontal autoscaling)', url: 'https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/', kind: 'official' },
      { title: 'Kubernetes documentation: Declarative Management of Kubernetes Objects Using Configuration Files', url: 'https://kubernetes.io/docs/tasks/manage-kubernetes-objects/declarative-config/', kind: 'official' },
    ],
    hints: ['Which component, besides the pipeline, writes to this Deployment?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '25d8d39d2c0efba2',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-015',
    tags: ['labels', 'selectors', 'replicaset', 'reconciliation', 'debugging'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Relabelling one Pod of a Deployment',
    prompt:
      'The Deployment `orders` runs 3 replicas; its selector and Pod template use `app: orders`, and the Service `orders` selects `app: orders`. One Pod, `orders-6d5c9b7f4-k2x8q`, behaves oddly, and an engineer wants to keep it for investigation without it serving customers. They run:\n\n`kubectl label pod orders-6d5c9b7f4-k2x8q app=orders-debug --overwrite`\n\nWhat happens next?',
    options: [
      {
        id: 'isolated',
        text: 'The ReplicaSet no longer selects the Pod and creates a new one to get back to 3; the relabelled Pod keeps running, leaves the Service\'s endpoints and stays until someone deletes it.',
        rationale:
          'Correct. Controllers find their Pods by selector. A Pod that no longer matches is not counted, so a replacement is created, and the Service, which also selects by label, stops routing to it. The ReplicaSet documentation describes this as a way to take a Pod out of service for debugging.',
      },
      {
        id: 'deleted',
        text: 'The ReplicaSet deletes the relabelled Pod, because its labels no longer match the Pod template, and starts a replacement in its place.',
        rationale:
          'A ReplicaSet compares Pods with its selector, not with its template, and it only deletes Pods it owns when there are too many. A Pod that leaves the selector is released, not deleted.',
      },
      {
        id: 'owner',
        text: 'Nothing changes for the ReplicaSet, which tracks its Pods through `ownerReferences`; only the Service stops routing to the Pod, so 2 Pods serve.',
        rationale:
          'The owner reference records ownership, but the count is taken over Pods that match the selector. A Pod outside the selector is not counted, so the controller creates a replacement.',
      },
      {
        id: 'rollout',
        text: 'The Deployment starts a rollout, because a label that its template defines was changed, and replaces all 3 Pods.',
        rationale:
          'A rollout is triggered only by a change to the Deployment\'s own Pod template. Editing a running Pod\'s labels does not touch the template.',
      },
      {
        id: 'endpoints-stay',
        text: 'The ReplicaSet creates a replacement, but the relabelled Pod keeps receiving traffic, because the EndpointSlice keeps a ready address until its readiness probe fails.',
        rationale:
          'EndpointSlices are maintained from the Service selector. When the Pod stops matching, its address is removed whatever its readiness.',
      },
    ],
    answer: 'isolated',
    explanation:
      'Labels are the joints of Kubernetes. A ReplicaSet does not keep a list of "its" Pods; on every reconciliation it counts the Pods that match its selector, and the EndpointSlice controller does the same for a Service.\n\nAfter the relabel:\n\n- **The ReplicaSet** counts 2 matching Pods against 3 desired and creates one from its template. The relabelled Pod is released and is no longer managed, so scaling the Deployment or deleting it will not remove this Pod.\n- **The Service** no longer selects the Pod, so its address leaves the EndpointSlices and no client traffic reaches it.\n- **The Pod** itself is untouched: same process, same IP, same state in memory, which is exactly what you want for an investigation, for example a heap dump or `kubectl exec`.\n\nThe ReplicaSet documentation lists this as the way to take Pods out of service for debugging or data recovery. Remember to delete the Pod afterwards: nothing else will.',
    productionImplications:
      'Relabelling is a useful incident tool because it keeps the evidence alive while capacity is restored. It also explains surprises in the other direction: a bare Pod created with labels that match a ReplicaSet\'s selector is adopted by it, and the ReplicaSet may then delete one of its own Pods to stay at the desired count. Selectors should be specific enough that nothing else matches by accident. Forgotten debug Pods hold resources and may keep consuming from queues, so give them an owner and a clean-up step.',
    misconceptions: [
      {
        claim: 'A controller remembers which Pods it created and manages exactly those.',
        correction: 'Controllers select Pods by labels at every reconciliation. Changing labels moves a Pod in or out of a controller\'s and a Service\'s view.',
      },
      {
        claim: 'Changing a running Pod\'s labels triggers a rollout of its Deployment.',
        correction: 'Only a change to the Deployment\'s Pod template does.',
      },
    ],
    modelAnswer:
      'The ReplicaSet counts Pods by its selector, so once the label changes it sees two of three and starts a replacement, and it releases the relabelled Pod. The Service also selects by label, so that Pod drops out of the endpoints and stops getting traffic. The Pod keeps running with its process, memory and IP intact, which is why this is a documented way to isolate a Pod for debugging. It is now unmanaged, so I have to delete it myself when I am done.',
    followUps: [
      {
        prompt: 'Someone creates a bare Pod labelled `app: orders` to run a one-off script. What can go wrong?',
        difficulty: 'intermediate',
        keyPoints: [
          'The ReplicaSet\'s selector matches it, so it is adopted if it has no controller owner',
          'The ReplicaSet then counts 4 Pods against 3 and may delete one of them, possibly a real replica or the script Pod',
          'The Service also routes customer traffic to the script Pod',
          'Use labels that no workload selects for ad hoc Pods',
        ],
      },
    ],
    prerequisites: ['Labels and selectors', 'ReplicaSets', 'Services'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: ReplicaSet (isolating Pods from a ReplicaSet)', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/', kind: 'official' },
      { title: 'Kubernetes documentation: Service', url: 'https://kubernetes.io/docs/concepts/services-networking/service/', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'f5077887ab393844',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-016',
    tags: ['service', 'target-port', 'endpointslice', 'connection-refused'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A Service with ready endpoints that refuses connections',
    prompt:
      'After a refactoring of the manifests for `ledger`, both Pods are Running and Ready, but every request through the Service fails. The evidence was gathered from a temporary Pod in the same namespace. The output in the exhibit is illustrative, constructed for this question.\n\nSelect the line that causes the failure.',
    exhibits: [
      {
        id: 'evidence',
        kind: 'code',
        language: 'plaintext',
        title: 'EndpointSlice and curl (illustrative output, constructed for this question)',
        code: code`
          $ kubectl get endpointslices -l kubernetes.io/service-name=ledger
          NAME           ADDRESSTYPE   PORTS   ENDPOINTS                   AGE
          ledger-7mq2d   IPv4          8081    10.244.0.17,10.244.0.18     6m

          $ kubectl run tmp --rm -i --restart=Never --image=curlimages/curl -- curl -sS http://ledger/health
          curl: (7) Failed to connect to ledger port 80 after 2 ms: Could not connect to server
        `,
      },
    ],
    snippet: {
      language: 'yaml',
      code: code`
        apiVersion: v1
        kind: Service
        metadata:
          name: ledger
        spec:
          selector:
            app.kubernetes.io/name: ledger
          ports:
            - name: http
              port: 80
              targetPort: 8081
        ---
        apiVersion: apps/v1
        kind: Deployment
        metadata:
          name: ledger
        spec:
          replicas: 2
          selector:
            matchLabels:
              app.kubernetes.io/name: ledger
          template:
            metadata:
              labels:
                app.kubernetes.io/name: ledger
            spec:
              containers:
                - name: app
                  image: registry.example/ledger/ledger:4.2.0
                  args: ["--listen=0.0.0.0:8080"]
                  ports:
                    - containerPort: 8080
                  readinessProbe:
                    tcpSocket:
                      port: 8080
      `,
    },
    answer: [11],
    lineNotes: {
      '7': 'The selector matches the Pod labels on line 25; that is why the EndpointSlice lists both Pod addresses.',
      '10': '`port: 80` is the port clients use on the Service\'s name and cluster IP. The client called port 80, so this side is consistent.',
      '30': 'The process listens on 8080 on all interfaces, which the readiness probe on 8080 confirms by passing.',
    },
    explanation:
      'Read the evidence from the outside in.\n\n- **DNS and the Service** worked: curl resolved `ledger` and tried port 80.\n- **The EndpointSlice** lists both Pod IPs as endpoints, so the selector matches and the Pods are ready. But the port it lists is **8081**: an EndpointSlice records the port that traffic will be forwarded to, which comes from the Service\'s `targetPort`.\n- **The Pods** listen on 8080 (line 30), and the readiness probe checks 8080, which is why they are Ready.\n- **curl exit code 7** means the TCP connection itself failed. Traffic for port 80 is forwarded to Pod IP and port 8081, where nothing listens, so the Pod\'s kernel refuses the connection.\n\nThe fix is `targetPort: 8080`, or better, name the container port (`name: http`) and use `targetPort: http`, so that the Service follows the Pod if the number ever changes. A readiness probe that checks a different port from the one the Service sends traffic to will not catch this, which is why a probe should exercise the serving port.',
    productionImplications:
      'Ready Pods and an empty or failing Service are the classic sign of a mismatch between what the Pods offer and what the Service asks for: selector, port or protocol. The EndpointSlice is the place where the two meet, so look at it first. Named ports remove one class of mistakes. A smoke test through the Service after each deployment, not only `rollout status`, catches the problem before users do.',
    misconceptions: [
      {
        claim: 'If the EndpointSlice lists ready endpoints, the Service must be able to connect.',
        correction: 'Endpoints are listed by selector and readiness. They say nothing about whether anything listens on the target port.',
      },
      {
        claim: 'The Service port must equal the container port.',
        correction: '`port` is what clients call and `targetPort` is where traffic goes in the Pod; they can differ, and `targetPort` defaults to `port` when omitted.',
      },
    ],
    modelAnswer:
      'Line 11. The selector works, because the EndpointSlice lists both Pods, and they are ready because the probe checks 8080. But the slice shows port 8081, which comes from targetPort, while the process listens on 8080, so the connection is refused at the Pod and curl exits with 7. I would set targetPort to a named port, http, defined on the container, and make the readiness probe check the port the Service actually uses.',
    followUps: [
      {
        prompt: 'How would the same curl and EndpointSlice output look if the selector were wrong instead of the target port?',
        difficulty: 'intermediate',
        keyPoints: [
          'The EndpointSlice would have no endpoints',
          'With no endpoints, connections to the cluster IP fail at once or hang depending on the proxy implementation',
          'Comparing `kubectl get pods --selector=...` with the Service selector shows the mismatch',
        ],
      },
    ],
    prerequisites: ['Services and ports', 'EndpointSlices', 'Readiness probes'],
    versions: [{ tech: 'Kubernetes', range: '1.21+', note: 'EndpointSlices are stable and the source of Service routing.' }],
    references: [
      { title: 'Kubernetes documentation: Service (port, targetPort, named ports)', url: 'https://kubernetes.io/docs/concepts/services-networking/service/', kind: 'official' },
      { title: 'Kubernetes documentation: Debug Pods (debugging Service endpoints)', url: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/', kind: 'official' },
    ],
    hints: ['Which port does the EndpointSlice list, and which port does the process listen on?'],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '75261f52280171ed',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-017',
    tags: ['service', 'cluster-dns', 'endpointslice', 'troubleshooting-sequence'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Checking a Service hop by hop',
    prompt:
      'A Pod in namespace `web` cannot get a response from `http://ledger.payments/`. You decide to follow the path of one request, so that each check assumes the ones before it passed and the first failing check locates the fault.\n\nPut the checks in that order.',
    items: [
      { id: 'dns', text: 'From a Pod in `web`, resolve `ledger.payments` and check that the answer is the cluster IP of the Service `ledger` in `payments`.' },
      { id: 'service', text: 'Read the Service: its selector, and which `port` maps to which `targetPort`.' },
      { id: 'slices', text: 'List the Service\'s EndpointSlices and check that they hold ready addresses on the expected target port.' },
      { id: 'direct', text: 'From a temporary Pod, connect straight to one Pod IP on the target port, bypassing the Service.' },
      { id: 'listen', text: 'Inside that Pod, check that the process listens on the target port on all interfaces, not only on 127.0.0.1.' },
    ],
    order: ['dns', 'service', 'slices', 'direct', 'listen'],
    explanation:
      'A request to a Service crosses four hops, and each check tests one of them.\n\n1. **Name.** Cluster DNS answers for `<service>.<namespace>`. A query without the namespace is limited to the caller\'s own namespace, so from `web` a bare `ledger` would find nothing; `ledger.payments` resolves to the Service\'s cluster IP.\n2. **Service.** The cluster IP and `port` are virtual. The Service definition says which Pods are behind it (selector) and which port traffic is sent to (`targetPort`).\n3. **EndpointSlices.** These are the real list of Pod addresses and ports behind the Service, maintained from the selector and the Pods\' readiness. No ready endpoints means a selector or readiness problem; a wrong port here means a `targetPort` problem.\n4. **Pod directly.** If connecting to Pod IP and port works, the Pod side is fine and the problem is between the Service and the Pod, for example a NetworkPolicy that applies only to some sources.\n5. **Process.** If even the direct connection fails, look inside: a process bound to 127.0.0.1 is reachable from inside the container but not through the Pod IP.\n\nGoing the other way round also works, but then a passing check does not rule out the hops before it.',
    productionImplications:
      'Writing this sequence into a runbook turns "the Service is broken" into a decision tree that an on-call engineer can follow in minutes. Most findings come from steps 1 and 3: a missing namespace in the name, or an EndpointSlice that is empty or lists the wrong port. Keep a debugging image with `nslookup` and `curl` available, because many application images have neither.',
    misconceptions: [
      {
        claim: 'A Service name resolves from every namespace.',
        correction: 'Unqualified names are expanded with the caller\'s namespace first. Use `<service>.<namespace>` across namespaces.',
      },
      {
        claim: 'If a Pod is Ready, it is reachable through its Service.',
        correction: 'Readiness is one input. The selector must match, the target port must be right, and network policies must allow the source.',
      },
    ],
    modelAnswer:
      'I follow the request. First DNS: from the client namespace, does ledger.payments resolve to the Service\'s cluster IP. Then the Service definition, its selector and the port to targetPort mapping. Then the EndpointSlices, which tell me whether there are ready Pods behind it on the right port. Then I bypass the Service and connect to one Pod IP on the target port. If that fails too, I check inside the Pod that the process listens on that port on all interfaces. The first check that fails tells me which layer to fix.',
    followUps: [
      {
        prompt: 'DNS resolves, the EndpointSlice is correct, and a direct connection to the Pod works from a Pod in `payments` but times out from a Pod in `web`. What do you suspect?',
        difficulty: 'advanced',
        keyPoints: [
          'A NetworkPolicy on the ledger Pods that allows only sources in its own namespace or with certain labels',
          'A timeout rather than a refusal fits traffic being dropped',
          'Check the policies that select the ledger Pods and their `from` clauses, including namespaceSelector',
        ],
      },
    ],
    prerequisites: ['Services', 'Cluster DNS', 'EndpointSlices'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: DNS for Services and Pods', url: 'https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/', kind: 'official' },
      { title: 'Kubernetes documentation: Service', url: 'https://kubernetes.io/docs/concepts/services-networking/service/', kind: 'official' },
      { title: 'Kubernetes documentation: Debug Pods (debugging Service endpoints)', url: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: 'f8c26e8725607d97',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-018',
    tags: ['probes', 'startup-probe', 'liveness-probe', 'readiness-probe'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Three probes for a slow-starting service',
    prompt:
      'Complete the probes of `payments-api`. Requirements:\n\n- Start-up takes up to 100 seconds in the worst case observed. A start that hangs must be detected within about three minutes.\n- The container must be restarted only when the process itself is stuck, never because a dependency is down.\n- A Pod that cannot reach its database must stop receiving traffic.\n\nThe application exposes three endpoints: `/health/live` answers 200 whenever the process can serve HTTP at all; `/health/ready` answers 503 while the database is unreachable or start-up work is unfinished; `/health/full` aggregates every check, including the database and an external payment provider.',
    template: {
      language: 'yaml',
      code: code`
        containers:
          - name: app
            image: registry.example/payments/payments-api:3.1.0
            ports:
              - name: http
                containerPort: 8080
            {{kind}}:
              httpGet:
                path: /health/live
                port: http
              periodSeconds: 5
              failureThreshold: {{budget}}
            livenessProbe:
              httpGet:
                path: {{live}}
                port: http
              periodSeconds: 10
              failureThreshold: 3
            readinessProbe:
              httpGet:
                path: {{ready}}
                port: http
              periodSeconds: 5
              failureThreshold: 3
      `,
    },
    blanks: [
      {
        id: 'kind',
        options: [
          { id: 'startup', text: '`startupProbe`', rationale: 'Correct. Liveness and readiness probes do not run until a startup probe has succeeded, so a long start is not killed by the liveness probe.' },
          { id: 'liveness', text: '`livenessProbe`', rationale: 'There is already a liveness probe below, and a second one with a large threshold would not hold the other one back.' },
          { id: 'readiness', text: '`readinessProbe`', rationale: 'A readiness probe never restarts and never suspends the liveness probe, so the liveness probe would still kill a slow start.' },
        ],
        answer: 'startup',
      },
      {
        id: 'budget',
        options: [
          { id: 'b3', text: '`3`', rationale: '3 × 5 s = 15 s, far less than the 100-second start: the container would be killed on every start.' },
          { id: 'b12', text: '`12`', rationale: '12 × 5 s = 60 s, still less than the worst-case 100 seconds.' },
          { id: 'b30', text: '`30`', rationale: 'Correct. 30 × 5 s = 150 s covers the 100-second worst case with margin and stays within about three minutes.' },
          { id: 'b600', text: '`600`', rationale: '600 × 5 s = 3,000 s: a start that hangs would go undetected for 50 minutes.' },
        ],
        answer: 'b30',
      },
      {
        id: 'live',
        options: [
          { id: 'l-live', text: '`/health/live`', rationale: 'Correct. It fails only when the process cannot answer at all, which is the one case a restart can fix.' },
          { id: 'l-ready', text: '`/health/ready`', rationale: 'It fails when the database is down, so a database outage would restart every replica at once without fixing anything.' },
          { id: 'l-full', text: '`/health/full`', rationale: 'It includes the database and an external provider; an outage of either would restart every replica.' },
        ],
        answer: 'l-live',
      },
      {
        id: 'ready',
        options: [
          { id: 'r-ready', text: '`/health/ready`', rationale: 'Correct. It fails while the database is unreachable, which takes the Pod out of the Service endpoints without restarting it.' },
          { id: 'r-live', text: '`/health/live`', rationale: 'It stays healthy while the database is down, so the Pod would keep receiving requests it cannot serve.' },
          { id: 'r-full', text: '`/health/full`', rationale: 'It also fails when the external payment provider is down, which would remove every Pod from the Service at once even for requests that do not need the provider.' },
        ],
        answer: 'r-ready',
      },
    ],
    explanation:
      'Each probe answers a different question, and each failure has a different consequence.\n\n- **Startup probe**: has the application finished starting? Until it succeeds once, the kubelet runs neither the liveness nor the readiness probe. If it keeps failing for `failureThreshold × periodSeconds`, the kubelet kills the container and the restart policy applies. Size that product above the worst-case start: 30 × 5 s = 150 s here, which covers 100 s and still catches a hung start within three minutes.\n- **Liveness probe**: is the process stuck so that only a restart helps? Failure restarts the container. The Kubernetes documentation warns that a careless liveness probe causes cascading failures, so it should check only the process itself.\n- **Readiness probe**: should this Pod receive traffic now? Failure removes the Pod\'s address from the Service\'s EndpointSlices; nothing restarts, and the probe keeps running for the whole life of the container, so the Pod returns when the database does.\n\nThe aggregate `/health/full` fits neither: it would restart or drain all replicas because of a dependency that a restart cannot fix.',
    productionImplications:
      'Start-up time changes with every release, cache size and migration, so the startup budget needs a margin and a periodic check against observed start times. Readiness that depends on a shared dependency removes every replica at once when that dependency fails; that is acceptable only if the service really cannot answer anything useful without it. For partial dependencies, degrade in the application instead. Liveness checks belong to the process, not to its neighbours.',
    misconceptions: [
      {
        claim: 'initialDelaySeconds on the liveness probe is the right way to protect a slow start.',
        correction: 'It works, but it is a fixed guess that delays detection of real deadlocks for the whole life of the container. A startup probe protects only the start.',
      },
      {
        claim: 'A failing readiness probe eventually restarts the container.',
        correction: 'Readiness only controls whether the Pod is a ready endpoint. Restarts come from liveness and startup probe failures, crashes and OOM kills.',
      },
    ],
    modelAnswer:
      'The first block is a startup probe, because it suspends the other two until the application has started. Thirty failures at five seconds give 150 seconds, enough for the 100-second worst case while still catching a hung start inside three minutes. Liveness points at the live endpoint, which only fails when the process cannot answer, because that is the only situation a restart fixes. Readiness points at the ready endpoint, which fails when the database is unreachable, so the Pod drops out of the Service without restarting and comes back when the database does. The aggregate endpoint would turn a dependency outage into restarts or an empty Service.',
    followUps: [
      {
        prompt: 'The external payment provider is down for ten minutes. With your configuration, what do users of `payments-api` see, and what would they see if readiness used `/health/full`?',
        difficulty: 'advanced',
        keyPoints: [
          'With /health/ready, Pods stay in the Service; requests that need the provider fail or degrade in the application, others succeed',
          'With /health/full, every Pod leaves the endpoints, so every request fails, including those that never touch the provider',
          'Dependency failures are better handled by timeouts, circuit breakers and clear errors than by readiness',
        ],
      },
    ],
    prerequisites: ['Liveness, readiness and startup probes', 'Services and endpoints'],
    versions: [{ tech: 'Kubernetes', range: '1.20+', note: 'Startup probes are stable.' }],
    references: [
      { title: 'Kubernetes documentation: Liveness, Readiness, and Startup Probes', url: 'https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/', kind: 'official' },
      { title: 'Kubernetes documentation: Configure Liveness, Readiness and Startup Probes', url: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '2a2a7b9c5e481ac9',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-019',
    tags: ['ingress', 'ingress-controller', 'gateway-api'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'An Ingress that never gets an address',
    prompt:
      'A team moves `shop-web` to a new cluster. They apply their usual Ingress for host `shop.example.test` with `ingressClassName: nginx`. Requests to the host time out. Through `kubectl port-forward service/shop-web 8080:80` the application answers normally. The exhibit is illustrative output, constructed for this question.\n\nWhat is the most likely cause?',
    exhibits: [
      {
        id: 'ingress',
        kind: 'code',
        language: 'plaintext',
        title: 'Ingress and IngressClass (illustrative output, constructed for this question)',
        code: code`
          $ kubectl get ingress -n shop
          NAME       CLASS   HOSTS               ADDRESS   PORTS   AGE
          shop-web   nginx   shop.example.test             80      25m

          $ kubectl get ingressclass
          No resources found

          $ kubectl get networkpolicy -n shop
          No resources found in shop namespace.
        `,
      },
    ],
    options: [
      {
        id: 'no-controller',
        text: 'No Ingress controller runs in the new cluster for the class `nginx`, so nothing implements the Ingress.',
        rationale:
          'Correct. An Ingress is only a declaration; the documentation says that creating one without a controller has no effect. The empty ADDRESS and the missing IngressClass point to no controller at all.',
      },
      {
        id: 'service-type',
        text: 'The backing Service is of type ClusterIP; an Ingress can only route to Services of type LoadBalancer.',
        rationale: 'Ingress backends are ordinary Services, usually ClusterIP. The controller routes to them from inside the cluster.',
      },
      {
        id: 'netpol',
        text: 'Ingress traffic is denied by default in a new namespace until a NetworkPolicy allows it from the controller.',
        rationale: 'Without any NetworkPolicy, Pods accept all ingress traffic. The exhibit shows no policies in the namespace.',
      },
      {
        id: 'dns',
        text: 'The DNS record for `shop.example.test` still points at the old cluster\'s load balancer.',
        rationale:
          'It may need updating later, but the Ingress has no address to point it at yet. The empty ADDRESS column shows that nothing has picked the Ingress up.',
      },
      {
        id: 'path-type',
        text: 'The rule\'s `pathType` must be `ImplementationSpecific` on a new cluster, otherwise the rule is ignored.',
        rationale: '`Prefix` and `Exact` are path types defined by the Ingress API itself; only `ImplementationSpecific` leaves matching to the controller. The rule is not reached because nothing is reading it.',
      },
    ],
    answer: 'no-controller',
    explanation:
      'Kubernetes ships the Ingress API but not an implementation. An **Ingress controller**, installed separately, watches Ingress objects of its class and configures a proxy, usually exposed through a cloud load balancer; it then writes the load balancer\'s address into the Ingress status. Here:\n\n- `ADDRESS` is empty: no controller has claimed the Ingress;\n- `kubectl get ingressclass` returns nothing: no class `nginx` is defined, so no controller is registered for it;\n- the application itself works through a port-forward.\n\nThe Kubernetes documentation states that an Ingress needs a controller and that creating only the resource has no effect. It also says that the Ingress API is frozen: it stays generally available, but receives no new features, and the project recommends the **Gateway API** instead. Gateway API splits the same job into a `GatewayClass` (which controller), a `Gateway` (an instance of the traffic infrastructure, typically owned by the platform team) and `HTTPRoute`s (routing rules owned by application teams), and it also needs an installed implementation.',
    productionImplications:
      'Cluster migrations often forget the add-ons that make API objects work: ingress or Gateway controllers, the network plugin\'s policy support, metrics-server, storage classes. A checklist of required add-ons per cluster, verified by a smoke test that goes through the real entry point, catches this. Ingress controllers also differ in features and annotations, so a move between controllers is a migration, not a reinstall. The Academy\'s labs do not run an Ingress or Gateway controller; this is taught from the documentation.',
    misconceptions: [
      {
        claim: 'Kubernetes routes Ingress traffic by itself once an Ingress is applied.',
        correction: 'An Ingress is only configuration. A separately installed controller implements it.',
      },
      {
        claim: 'Ingress is deprecated and will be removed.',
        correction: 'It is frozen: generally available with no plans for removal, but no longer developed. Gateway API is where new routing features go.',
      },
    ],
    modelAnswer:
      'The Ingress has no address and there is no IngressClass, so nothing is implementing it. An Ingress is just a routing declaration; a controller installed in the cluster has to watch it, configure a proxy and publish an address. The application works through a port-forward and there are no network policies, so the missing piece is the controller for class nginx. On a new cluster I would install the controller the team expects, or take the move as the occasion to use Gateway API, which the Kubernetes project now recommends because the Ingress API is frozen.',
    followUps: [
      {
        prompt: 'The platform team proposes Gateway API instead. What changes for the application team that owns `shop-web`?',
        difficulty: 'intermediate',
        keyPoints: [
          'The platform team owns the GatewayClass and the Gateway: listeners, addresses, TLS',
          'The application team writes HTTPRoutes that attach to the Gateway and point at its Services',
          'Features such as header matching and traffic weights are part of the API instead of controller-specific annotations',
          'An implementation still has to be installed; Gateway API is a set of custom resources',
        ],
      },
    ],
    prerequisites: ['Services', 'HTTP routing'],
    versions: [{ tech: 'Kubernetes', range: '1.19+', note: 'networking.k8s.io/v1 Ingress; the Ingress API is frozen and the project recommends Gateway API.' }],
    references: [
      { title: 'Kubernetes documentation: Ingress', url: 'https://kubernetes.io/docs/concepts/services-networking/ingress/', kind: 'official' },
      { title: 'Kubernetes documentation: Gateway API', url: 'https://kubernetes.io/docs/concepts/services-networking/gateway/', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'ea9a76027868f82a',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-020',
    tags: ['pod-status', 'pending', 'imagepullbackoff', 'oomkilled', 'crashloopbackoff', 'readiness-probe'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'From a Pod\'s status to the next step',
    prompt:
      'Each line on the left summarises what `kubectl get pods` and `kubectl describe pod` showed for a different Pod. The messages are illustrative, constructed for this question. Match each with the cause and next step it points to. Two items on the right are not used.',
    left: [
      { id: 'pending', text: '`Pending`, no node assigned. Event `FailedScheduling`: `0/3 nodes are available: 3 Insufficient memory.`' },
      { id: 'image', text: '`ImagePullBackOff`. Event `Failed to pull image "registry.example/shop/cart:4.1.0": ... not found`.' },
      { id: 'oom', text: '`CrashLoopBackOff`. Last State `Terminated`, Reason `OOMKilled`, Exit Code `137`.' },
      { id: 'crash', text: '`CrashLoopBackOff`. Last State `Terminated`, Reason `Error`, Exit Code `1`; the previous log ends with an exception about a missing setting.' },
      { id: 'notready', text: '`Running`, `READY 0/1`, restart count 0. Event `Readiness probe failed: HTTP probe failed with statuscode: 503`.' },
    ],
    right: [
      { id: 'r-capacity', text: 'Compare the Pod\'s memory request with what each node has left unrequested; lower the request if usage supports it, or add capacity.' },
      { id: 'r-image', text: 'Check the image reference and the registry: tag pushed, name spelled, pull credentials. No container of this Pod has run yet.' },
      { id: 'r-limit', text: 'Compare the memory limit with the process\'s real working set, then raise the limit to fit it or reduce the process\'s memory.' },
      { id: 'r-config', text: 'Read `kubectl logs --previous` and fix the configuration the process rejects; the kubelet is only restarting it.' },
      { id: 'r-ready', text: 'Find out why the readiness endpoint answers 503; nothing restarts, the Pod just receives no Service traffic.' },
      { id: 'r-liveness', text: 'Raise the liveness probe\'s `failureThreshold`, because the kubelet is killing a slow container.' },
      { id: 'r-move', text: 'Delete the Pod so that the scheduler moves it to a node where the problem does not occur.' },
    ],
    pairs: {
      pending: 'r-capacity',
      image: 'r-image',
      oom: 'r-limit',
      crash: 'r-config',
      notready: 'r-ready',
    },
    explanation:
      'The status names a **stage**, and the stage tells you which component to question.\n\n- **Pending with FailedScheduling**: the scheduler found no node whose allocatable memory minus the requests already placed there fits this Pod\'s request. Actual usage does not matter; requests do. Fix the request or the capacity.\n- **ImagePullBackOff**: the Pod is scheduled, but the kubelet cannot pull the image and retries with a growing delay up to five minutes. The application never ran, so its logs are empty.\n- **OOMKilled, 137**: the kernel killed the process at the container\'s memory limit (137 is 128 + SIGKILL). `CrashLoopBackOff` is only the waiting state between restarts.\n- **Error, exit code 1**: the process ended by itself. The cause is in its own log from the previous run, here a configuration value.\n- **Running but not ready**: the readiness probe fails. The container keeps running and is not restarted; the Pod is just not a ready endpoint.\n\nThe unused items are tempting wrong turns. A liveness problem shows a `Killing` event and usually exit code 143, which none of these Pods has. And deleting a Pod never fixes a deterministic cause: the replacement gets the same spec and fails the same way.',
    productionImplications:
      'Alert on the reason, not just on restarts: `kube-state-metrics` exposes waiting and terminated reasons per container, so an alert can say "OOMKilled" or "ImagePullBackOff" instead of "pod unhealthy". In a runbook, the first three commands are always the same: `kubectl get pods -o wide`, `kubectl describe pod`, and `kubectl logs --previous`, and the events usually name the cause directly.',
    misconceptions: [
      {
        claim: 'CrashLoopBackOff is a cause.',
        correction: 'It is the back-off between restarts of a container that keeps terminating. The Last State reason and exit code say why it terminated.',
      },
      {
        claim: 'A Pending Pod means the cluster is busy.',
        correction: 'It means no node has enough unrequested capacity for its requests, or that taints, affinity or volume constraints exclude every node. The FailedScheduling event says which.',
      },
    ],
    modelAnswer:
      'Pending with Insufficient memory is a scheduling problem: compare the request with the unrequested memory on the nodes and change one of them. ImagePullBackOff means the kubelet cannot get the image, so I check the reference, the registry and the pull secret; the app never ran. OOMKilled with 137 is the kernel at the memory limit, so I compare the limit with the real working set. Error with exit code 1 and an exception is the application failing on its own, so I read the previous log and fix the configuration. Running but not ready with a 503 is readiness: no restart, just no traffic, so I find out what the ready endpoint is waiting for.',
    followUps: [
      {
        prompt: 'A Pod is `Pending` and its events say `0/3 nodes are available: 1 node(s) had untolerated taint, 2 Insufficient cpu.` (an illustrative message, constructed for this question). What does each part tell you?',
        difficulty: 'advanced',
        keyPoints: [
          'The scheduler gives one reason per node that was filtered out',
          'One node carries a taint the Pod does not tolerate, for example a control-plane node',
          'The other two lack unrequested CPU for the Pod\'s request',
          'Options: lower the CPU request if usage allows, add nodes, or tolerate the taint only if the Pod belongs there',
        ],
      },
    ],
    prerequisites: ['Pod phases and container states', 'Requests and limits', 'Probes'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: Debug Pods', url: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/', kind: 'official' },
      { title: 'Kubernetes documentation: Images (ImagePullBackOff)', url: 'https://kubernetes.io/docs/concepts/containers/images/', kind: 'official' },
      { title: 'Kubernetes documentation: Pod Lifecycle (container states, CrashLoopBackOff)', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/', kind: 'official' },
      { title: 'Kubernetes documentation: Resource Management for Pods and Containers', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'b7bda7d994f16761',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-021',
    tags: ['scheduling', 'requests-limits', 'node-allocatable', 'capacity'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'How many more Pods fit on a node',
    prompt:
      'A node reports allocatable resources of `cpu: 3800m` and `memory: 14Gi`. The Pods already scheduled on it request 1450m of CPU and 6Gi of memory in total; `kubectl top node` shows the node at 22% CPU and 35% memory use.\n\nA new Deployment\'s Pods each have one container with:\n\n- requests: `cpu: 500m`, `memory: 1536Mi`\n- limits: `cpu: "2"`, `memory: 3Gi`\n\nAssuming no taints, affinity rules or other constraints, how many of these Pods can the scheduler place on this node?',
    unit: 'Pods',
    expected: 4,
    fullWithinPct: 0,
    explanation:
      'The scheduler checks, for each resource, that the sum of the requests on the node stays within its allocatable capacity. Limits and actual usage play no part.\n\n- **CPU:** 3800m − 1450m = 2350m unrequested. 2350 / 500 = 4.7, so **4** Pods (2000m), leaving 350m.\n- **Memory:** 14Gi − 6Gi = 8Gi = 8192Mi unrequested. 8192 / 1536 = 5.33, so 5 Pods.\n\nThe tighter resource decides: **4 Pods**.\n\nThe usage figures from `kubectl top` are a distractor: the documentation is explicit that the scheduler refuses a Pod when the capacity check fails even if actual usage is very low. The limits are a distractor too: four Pods could together try to use 8 CPUs and 12Gi of memory on a node that has 3.8 CPUs and 14Gi allocatable. Limits may be overcommitted; only requests are reserved.',
    productionImplications:
      'Requests are a reservation, so they should reflect what the container really needs under normal load: too high and nodes look full while idle, too low and the scheduler packs Pods that then contend for CPU or are evicted under memory pressure. Large gaps between requests and limits overcommit the node, which is fine for CPU (contention becomes throttling and latency) and risky for memory (pressure leads to evictions and OOM kills). Compare requested with used capacity per node in your dashboards.',
    misconceptions: [
      {
        claim: 'The scheduler places Pods where actual usage is low.',
        correction: 'The default scheduler filters by requested capacity. A node at 22% CPU use can be full for scheduling.',
      },
      {
        claim: 'The scheduler needs room for the limits.',
        correction: 'It reserves requests only. Limits are enforced at run time by the kernel.',
      },
    ],
    modelAnswer:
      'The scheduler only adds up requests against allocatable. CPU has 3800 minus 1450, so 2350 millicores left, which is four Pods at 500 each. Memory has 8 gibibytes left, which would fit five Pods at 1536 mebibytes. CPU is the tighter one, so four. The current usage and the limits do not enter the calculation, which is also why such a node can be overcommitted on limits.',
    followUps: [
      {
        prompt: 'The team removes all requests from the Deployment "so that it fits". What changes for scheduling and at run time?',
        difficulty: 'advanced',
        keyPoints: [
          'If limits remain and requests are omitted, requests default to the limits, so the Pod needs even more room',
          'Without requests and limits the Pod is BestEffort: it passes the resource check on any node, but has no reserved share',
          'BestEffort Pods are the first evicted under node memory pressure',
          'The HPA cannot compute CPU utilisation without a CPU request',
        ],
      },
    ],
    prerequisites: ['Requests and limits', 'Node allocatable'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: Resource Management for Pods and Containers (how Pods with resource requests are scheduled)', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/', kind: 'official' },
      { title: 'Kubernetes documentation: Debug Running Pods (debugging Pending Pods)', url: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/', kind: 'official' },
    ],
    hints: ['Use only allocatable capacity and requests.', 'Work out CPU and memory separately and take the smaller result.'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: 'f94b36524a3c8881',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-022',
    tags: ['rolling-update', 'max-unavailable', 'max-surge', 'deployment'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Unavailable Pods during a rolling update',
    prompt:
      'The Deployment `cart` has `replicas: 6` and the rolling update strategy shown. All 6 Pods are available when a new image is rolled out, and every new Pod becomes ready normally.\n\nAt most how many of the 6 desired Pods may be unavailable at any moment of the rollout?',
    exhibits: [
      {
        id: 'strategy',
        kind: 'code',
        language: 'yaml',
        code: code`
          spec:
            replicas: 6
            strategy:
              type: RollingUpdate
              rollingUpdate:
                maxSurge: 30%
                maxUnavailable: 30%
        `,
      },
    ],
    unit: 'Pods',
    expected: 1,
    fullWithinPct: 0,
    explanation:
      'Percentages are converted to Pod counts with different rounding:\n\n- **maxUnavailable** rounds **down**: 30% of 6 = 1.8, so **1** Pod may be unavailable, and at least 5 stay available.\n- **maxSurge** rounds **up**: 30% of 6 = 1.8, so 2 extra Pods may exist, at most 8 in total.\n\nThe rounding directions are chosen so that both limits err on the safe side: never fewer available Pods than the percentage promises, and progress always possible. The controller may therefore start 2 new Pods at once while it scales the old ReplicaSet down by only 1, and it continues only as new Pods become ready.\n\nIf you answered 2, you rounded maxUnavailable up as you would for maxSurge.',
    productionImplications:
      'Set the limits from capacity: `maxUnavailable` decides how much serving capacity a rollout may remove, and `maxSurge` how much spare room in the cluster it needs. A service running near its capacity needs `maxUnavailable: 0` and a surge the nodes can host. A PodDisruptionBudget does not slow a rollout: the documentation states that workload controllers are not limited by budgets during rolling updates, although the Pods they take down count against the budget, which can block a node drain that happens at the same time.',
    misconceptions: [
      {
        claim: 'Both percentages are rounded the same way.',
        correction: 'maxUnavailable rounds down and maxSurge rounds up.',
      },
      {
        claim: 'A PodDisruptionBudget limits how many Pods a rolling update may take down.',
        correction: 'Rolling updates are governed by the workload\'s own strategy. The budget limits evictions through the eviction API, such as drains.',
      },
    ],
    modelAnswer:
      'One. Thirty percent of six is 1.8, and maxUnavailable rounds down, so only one Pod may be unavailable and at least five stay available. maxSurge rounds up, so up to two extra Pods can exist, eight in total. The rounding is asymmetric on purpose: it never removes more capacity than promised and still lets the rollout move.',
    followUps: [
      {
        prompt: 'The cluster has room for exactly one extra Pod of this size, and the service must never drop below 6 available Pods. Which settings do you choose, and what does the rollout then look like?',
        difficulty: 'advanced',
        keyPoints: [
          'maxUnavailable: 0 and maxSurge: 1',
          'The controller starts one new Pod, waits until it is ready, then removes one old Pod, six times',
          'The rollout is slower; a new Pod that never becomes ready stalls it while the old Pods keep serving',
          'progressDeadlineSeconds reports the stall; Kubernetes does not roll back by itself',
        ],
      },
    ],
    prerequisites: ['Deployments', 'Rolling updates'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: Deployments (max unavailable, max surge)', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/', kind: 'official' },
      { title: 'Kubernetes documentation: Disruptions (rolling upgrades and disruption budgets)', url: 'https://kubernetes.io/docs/concepts/workloads/pods/disruptions/', kind: 'official' },
    ],
    hints: ['Does Kubernetes round maxUnavailable up or down?'],
    estimatedSeconds: 60,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '939d2e2587504190',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-023',
    tags: ['rollout', 'progress-deadline', 'rollout-undo', 'roll-forward', 'schema-migration'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A stuck rollout and the limits of rollout undo',
    prompt:
      'Release 7.3 of `billing` did three things in one pipeline run: it ran a database migration as a Job (adding a nullable column and backfilling it), changed a key in the ConfigMap `billing-config` in place (the containers read it as environment variables), and updated the Deployment\'s image. The Deployment has 4 replicas, `maxSurge: 1`, `maxUnavailable: 0` and the default `progressDeadlineSeconds`.\n\nTwelve minutes later the new Pod is in `CrashLoopBackOff`, its previous log ends with an exception about the changed configuration key, the Deployment shows `Progressing=False` with reason `ProgressDeadlineExceeded`, and the pipeline step `kubectl rollout status` has failed. A colleague says: "Kubernetes has already rolled it back, hasn\'t it? If not, `kubectl rollout undo` puts everything back as it was."\n\nWhat is the state of the system, what would `rollout undo` restore and not restore, and what do you do?',
    rubric: [
      { id: 'no-action', text: 'States that Kubernetes takes no action on a stalled rollout other than reporting the condition; the controller keeps retrying, and nothing was rolled back', weight: 3, level: 'must' },
      { id: 'still-serving', text: 'Explains that with maxUnavailable 0 the four old Pods are still available and serving, so users are not affected yet and there is time to decide', weight: 2, level: 'must' },
      { id: 'undo-scope', text: 'Explains that rollout undo restores only the Pod template of an earlier revision: the image and template fields, not the ConfigMap edited in place, not the migrated schema or backfilled data, not Services or autoscalers', weight: 3, level: 'must' },
      { id: 'config-trap', text: 'Notices that the old Pods also read billing-config: any of them that restarts, and any Pod created by undo, picks up the changed value, so undo alone may not restore a working state', weight: 2, level: 'senior' },
      { id: 'decide', text: 'Decides between undo and roll forward from compatibility: the additive migration is safe for the old version, so undo plus restoring the configuration is possible; fixing the configuration and rolling forward is often simpler', weight: 2, level: 'senior' },
      { id: 'prevent', text: 'Proposes prevention: versioned, immutable ConfigMaps referenced by name from the template (so config changes are rollouts and undo covers them), expand and contract migrations decoupled from the deployment, and an automated reaction to ProgressDeadlineExceeded', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Believes Kubernetes rolls back automatically when the progress deadline passes',
      'Believes rollout undo restores the database or the ConfigMap',
      'Raises progressDeadlineSeconds so that the rollout stops failing',
      'Deletes the old ReplicaSet to force the new version through',
    ],
    explanation:
      '**State.** The Deployment controller created one new Pod (surge 1) and, because `maxUnavailable` is 0, removes no old Pod until a new one is available. The new Pod never becomes ready, so the four old Pods keep serving. After `progressDeadlineSeconds` (600 by default) the controller sets `Progressing=False`, `reason: ProgressDeadlineExceeded`, and `kubectl rollout status` exits non-zero. The documentation is explicit that Kubernetes takes no action on a stalled Deployment beyond reporting the condition; the controller keeps retrying, and a higher-level tool may decide to roll back.\n\n**What undo restores.** A Deployment revision is created only when the Pod template changes, and rolling back restores only the Pod template of the earlier revision. Here that is the old image. It does not touch:\n\n- the ConfigMap edited in place, because it is a separate object and the template refers to it by an unchanged name;\n- the database schema and the backfilled data;\n- Services, autoscalers or anything else applied in the same run.\n\n**The trap.** The old Pods read the same ConfigMap. They are fine only because the configuration was read at start-up; any old Pod that restarts, or any Pod that undo creates, reads the new value. Whether the old version accepts that value decides whether undo alone works.\n\n**Decision.** The migration is additive (a nullable column), so the old version can run against the new schema. Either restore the old ConfigMap value and undo, or fix the configuration and roll forward; with the cause known and users unaffected, rolling forward is usually simpler and keeps one direction of change.',
    productionImplications:
      'A release changes several objects, and `rollout undo` covers one field tree of one of them. Make the configuration part of what is rolled out: immutable ConfigMaps with a version or content hash in their name, referenced from the Pod template (Kustomize\'s generator does this), turn a configuration change into a template change that undo reverts. Keep schema changes backward compatible across at least one release (expand and contract), so that rolling back the code is always safe. Wire `ProgressDeadlineExceeded` into the pipeline or delivery tool so a human or a policy decides promptly.',
    misconceptions: [
      {
        claim: 'Kubernetes rolls back a Deployment automatically when the progress deadline is exceeded.',
        correction: 'It only reports `ProgressDeadlineExceeded`. Rolling back is an explicit action by a person or a tool.',
      },
      {
        claim: '`kubectl rollout undo` returns the application to its previous state.',
        correction: 'It restores the previous Pod template. Configuration objects edited in place, data and schema changes stay as they are.',
      },
    ],
    modelAnswer:
      'Nothing has been rolled back. With maxUnavailable at zero the controller added one new Pod and removed no old one, so the four old Pods are still serving and users are fine. After ten minutes the Deployment reported ProgressDeadlineExceeded and rollout status failed, but Kubernetes only reports that; it keeps retrying.\n\nRollout undo would restore the previous Pod template, so the old image. It would not restore the ConfigMap that was edited in place, nor the schema or the backfill. And that is the catch: the old Pods read the same ConfigMap, so any that restart, or any created by undo, see the new key. Because the migration only added a nullable column, the old code is compatible with the schema. So I would either put the old configuration value back and undo, or, since we know the cause, fix the configuration and roll forward. Afterwards I would make ConfigMaps versioned and referenced from the template, so a configuration change is part of the rollout, and keep migrations expand-and-contract.',
    followUps: [
      {
        prompt: 'How would you make the pipeline react to this situation without a person watching?',
        difficulty: 'advanced',
        keyPoints: [
          'Fail the pipeline on the non-zero exit of rollout status and alert the owning team',
          'Optionally run an automatic undo when the previous revision is known to be compatible',
          'Set progressDeadlineSeconds to a realistic upper bound of a healthy rollout so the signal comes in time',
          'Progressive delivery tools can analyse metrics during a canary and abort before most traffic is affected',
        ],
        modelAnswer:
          'The pipeline already has the signal: rollout status exits non-zero when the deadline passes. I would make that fail the deployment visibly and page the owning team, and set the deadline to a realistic bound for a healthy rollout. Automatic undo is reasonable when releases are guaranteed to be backward compatible, which the migration policy has to ensure. For riskier services a canary with metric analysis catches bad versions before they take more than a small share of traffic.',
      },
      {
        prompt: 'The migration had instead renamed a column that version 7.2 reads. What changes in your decision?',
        difficulty: 'expert',
        keyPoints: [
          'Undo would start old Pods against a schema they cannot use, turning a stalled rollout into an outage',
          'Old Pods still running may already fail on queries touching the renamed column',
          'Roll forward with a fix, or reverse the migration first if that is safe and quick',
          'This is why renames are done as expand (add new column, write both), migrate, contract over several releases',
        ],
        modelAnswer:
          'Then undo is the dangerous option. The 7.2 code reads the old column name, so Pods created by undo would fail, and the old Pods still running may already be failing on any query that touches that column, so I would check error rates first. The way out is forward: fix the configuration and complete the rollout, or reverse the rename if it is quick and the new code can cope. The lesson is that a rename must never ship in one step; it goes through expand, migrate and contract across releases so that every version runs against every schema it can meet.',
      },
    ],
    prerequisites: ['Deployments and ReplicaSets', 'ConfigMaps', 'Schema migrations'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: Deployments (failed Deployment, rolling back, revisions)', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/', kind: 'official' },
      { title: 'Kubernetes documentation: ConfigMaps', url: 'https://kubernetes.io/docs/concepts/configuration/configmap/', kind: 'official' },
    ],
    estimatedSeconds: 420,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: 'cb057b7bb67ad4e7',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-024',
    tags: ['hpa', 'metrics-server', 'requests-limits', 'sidecar'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'An autoscaler that reports unknown utilisation',
    prompt:
      'The HPA for `web` targets 60% average CPU utilisation, but it has not scaled during a load test. The Pod has two containers, the application and a `log-shipper` sidecar added last week by a platform template. The exhibits are illustrative output, constructed for this question.\n\nWhich change makes the HPA work?',
    exhibits: [
      {
        id: 'hpa',
        kind: 'code',
        language: 'plaintext',
        title: 'HPA, metrics and Pod resources (illustrative output, constructed for this question)',
        code: code`
          $ kubectl describe hpa web
          Metrics:                                               ( current / target )
            resource cpu on pods  (as a percentage of request):  <unknown> / 60%
          Min replicas:                                          2
          Max replicas:                                          10
          Events:
            Type     Reason                        From                       Message
            Warning  FailedGetResourceMetric       horizontal-pod-autoscaler  failed to get cpu utilization: missing request for cpu in container log-shipper of Pod web-7f9c8d6b5-2kqzx

          $ kubectl top pod --containers -l app=web
          POD                   NAME          CPU(cores)   MEMORY(bytes)
          web-7f9c8d6b5-2kqzx   app           912m         410Mi
          web-7f9c8d6b5-2kqzx   log-shipper   11m          38Mi
          web-7f9c8d6b5-p8w4n   app           877m         402Mi
          web-7f9c8d6b5-p8w4n   log-shipper   9m           37Mi

          $ kubectl get pod web-7f9c8d6b5-2kqzx -o jsonpath='{range .spec.containers[*]}{.name}{" "}{.resources}{"\n"}{end}'
          app {"limits":{"memory":"768Mi"},"requests":{"cpu":"500m","memory":"768Mi"}}
          log-shipper {"limits":{"memory":"64Mi"},"requests":{"memory":"64Mi"}}
        `,
      },
    ],
    options: [
      {
        id: 'sidecar-request',
        text: 'Give the `log-shipper` container a CPU request, so that CPU utilisation is defined for the whole Pod.',
        rationale:
          'Correct. The documentation says that if some of the Pod\'s containers lack the relevant request, utilisation for the Pod is undefined and the autoscaler takes no action for that metric. The event names the container.',
      },
      {
        id: 'metrics-server',
        text: 'Install or repair metrics-server, because `<unknown>` means the resource metrics API returns nothing.',
        rationale:
          '`kubectl top` returns per-container figures, which come from the same resource metrics API. Metrics are available; what is missing is a request to divide them by.',
      },
      {
        id: 'cpu-limit',
        text: 'Add a CPU limit to the `app` container, because utilisation is computed against the limit.',
        rationale: 'Utilisation is a percentage of the request, and `app` already has one. A limit would not help the sidecar.',
      },
      {
        id: 'max-replicas',
        text: 'Raise `maxReplicas`, because the HPA stops calculating once the desired count would exceed it.',
        rationale: 'The maximum clamps the result; it does not make the metric unknown. With 2 of 10 replicas the HPA is far from its maximum.',
      },
      {
        id: 'readiness',
        text: 'Make the Pods ready earlier, because the HPA ignores metrics from Pods that are not ready.',
        rationale: 'Not-ready Pods are treated conservatively during scale-up, but these Pods are serving and reporting metrics. The event gives a different reason.',
      },
    ],
    answer: 'sidecar-request',
    explanation:
      'A `Utilization` target for CPU is a percentage of the **request**. The HPA sums the usage of the containers in each Pod and divides by the sum of their requests. If any container has no CPU request, the denominator is undefined, and the documentation states that the autoscaler then takes no action for that metric. Hence `<unknown>`, and the event names the container that lacks the request.\n\nThe evidence rules out the other suspects. `kubectl top` works, so metrics-server is serving the resource metrics API, which the HPA also needs. The application container has a CPU request of 500m, and at about 900m it runs at roughly 180% of it, far above the 60% target, so the HPA would scale out at once if it could compute the figure.\n\nThe fix is a small CPU request for the sidecar, sized from its real use (here about 10m). Alternatively, a `ContainerResource` metric can target the application container alone, which also stops a busy sidecar from skewing the average.',
    productionImplications:
      'Injected sidecars and platform templates are a common way to lose autoscaling silently: the HPA keeps existing and reports no error to the deployment pipeline. Alert on HPAs whose metrics are unknown or whose `ScalingActive` condition is false. Admission policies that require CPU requests on every container prevent the class of problem. Remember that the HPA also needs the metrics API itself, usually metrics-server, installed separately.',
    misconceptions: [
      {
        claim: 'An HPA only needs metrics-server.',
        correction: 'For a Utilization target it also needs the matching request on every container of the Pod.',
      },
      {
        claim: 'CPU utilisation is measured against the CPU limit.',
        correction: 'It is measured against the request. Limits play no part in the HPA calculation.',
      },
    ],
    modelAnswer:
      'The metric is unknown, and the event says why: the log-shipper container has no CPU request. Utilisation is usage divided by requests across the Pod\'s containers, so one container without a request makes it undefined and the HPA does nothing for that metric. Metrics-server is fine, because kubectl top shows per-container figures. I would give the sidecar a small CPU request based on its usage, or switch the HPA to a container resource metric on the app container, and add a policy that rejects containers without requests.',
    followUps: [
      {
        prompt: 'After the fix, the app uses 900m against a 500m request in each of 2 Pods, with a 60% target. To how many replicas does the HPA scale at the next evaluation, ignoring the sidecar\'s small share?',
        difficulty: 'intermediate',
        keyPoints: [
          'Utilisation is about 180% of request',
          'desired = ceil(2 × 180 / 60) = 6',
          'The default scale-up policy allows +100% or +4 Pods per 15 seconds, whichever is more, so 6 is reachable in one step',
        ],
      },
    ],
    prerequisites: ['HorizontalPodAutoscaler', 'Requests and limits', 'Metrics server'],
    versions: [{ tech: 'Kubernetes', range: '1.30+', note: 'ContainerResource metrics in autoscaling/v2 are stable from 1.30.' }],
    references: [
      { title: 'Kubernetes documentation: Horizontal Pod Autoscaling (support for resource metrics, algorithm details)', url: 'https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/', kind: 'official' },
    ],
    hints: ['The event names a container. What is that container missing that the other has?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'becef0592e0314c8',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-025',
    tags: ['helm', 'kustomize', 'packaging', 'environments'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'Helm or Kustomize for one service in two environments',
    prompt:
      'Your team runs `orders-api` in staging and production. Today each environment has its own copy of the YAML, edited by hand, and the copies have drifted: production has a probe that staging lacks, and staging has an old resource request. The environments should differ only in replica count, resources, one ConfigMap value and the image digest. The team also installs a PostgreSQL operator that its vendor publishes as a Helm chart.\n\nPropose how the team should produce and apply the manifests for `orders-api`. Compare Helm and Kustomize for this case, and say how changes are reviewed and how a bad release is reverted.',
    rubric: [
      { id: 'mechanisms', text: 'Describes the two mechanisms correctly: Kustomize transforms plain YAML with a base and per-environment overlays and patches, built into kubectl (-k); Helm renders Go templates with values into manifests and installs them as a release with numbered revisions', weight: 3, level: 'must' },
      { id: 'choice', text: 'Chooses with reasons tied to the case: one internal service with a few environment differences suits a Kustomize base and overlays; Helm fits packaging something configurable for others, and consuming the vendor chart is fine either way', weight: 3, level: 'must' },
      { id: 'single-source', text: 'Removes the copies: one base or chart is the single source, and environments differ only through overlays or values, so drift between them becomes a visible diff', weight: 2, level: 'must' },
      { id: 'review-rendered', text: 'Reviews the rendered output (kubectl kustomize, helm template or a dry run) and diffs it against the cluster in CI, rather than reviewing templates alone', weight: 2, level: 'senior' },
      { id: 'revert', text: 'Explains reverting: with Helm, rollback re-applies an earlier revision\'s manifests; with Kustomize, revert the commit and apply; neither undoes data or schema changes, and Helm does not upgrade or roll back CRDs from crds/', weight: 2, level: 'senior' },
      { id: 'config-hash', text: 'Uses generated ConfigMaps with content hashes or checksum annotations so a configuration change rolls the Pods and is reverted with them', weight: 1, level: 'senior' },
      { id: 'platform', text: 'Places it in a delivery model: images by digest, apply by a pipeline or a GitOps agent from Git, no manual edits in the cluster, and limits the values surface of a chart to what really varies', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Says a Helm rollback restores the database',
      'Treats Kustomize as a templating language with variables and loops',
      'Keeps editing manifests in the cluster with kubectl edit after adopting either tool',
      'Proposes a chart with dozens of values for a service that varies in four fields',
    ],
    explanation:
      '**Kustomize** starts from plain, valid YAML. A *base* holds the resources; an *overlay* per environment refers to the base and changes it with patches, name prefixes, labels, image overrides and generators. There is no template language. kubectl has it built in: `kubectl kustomize <dir>` renders, `kubectl apply -k <dir>` applies. Its `configMapGenerator` appends a hash of the content to the ConfigMap\'s name and rewrites references to it, so a changed value changes the Pod template and rolls the Pods.\n\n**Helm** packages a *chart*: `Chart.yaml`, default `values.yaml`, and templates written in the Go template language. Installing a chart creates a *release*; every install, upgrade and rollback creates a numbered revision, `helm history` lists them and `helm rollback` returns to an earlier one. Values come from the chart defaults, `-f` files and `--set`. CRDs in a chart\'s `crds/` directory are installed but never upgraded, rolled back or deleted by Helm.\n\n**For this case**, the differences are four fields in one service owned by the team, which is what overlays express with the least machinery, and the rendered output stays readable YAML. Helm earns its complexity when a package must be configurable by people who should not read its internals, which is exactly the vendor\'s situation: installing their chart with a small values file is reasonable either way.\n\n**Review and revert.** Review what will be applied, not only the source: render in CI and diff against the cluster. A revert is a Git revert and apply with Kustomize, or a `helm rollback` with Helm. Both restore manifests; neither restores data, schemas or anything changed outside them.',
    productionImplications:
      'Packaging decides how drift is prevented and how fast a bad change is undone. Whatever the tool, the cluster must be the output of the repository, not a place where people edit: apply from a pipeline or a GitOps agent, pin images by digest, and keep secrets out of values files. Large charts with many values become a second programming language with poor testing; keep the varying surface small. The Academy\'s lab 5 packages a service as a Helm chart and rolls back a failed upgrade; Kustomize is taught here only.',
    misconceptions: [
      {
        claim: 'A Helm rollback restores the application to how it was.',
        correction: 'It re-applies the manifests of an earlier revision. Data, schema changes, CRDs and objects changed outside the release are not restored.',
      },
      {
        claim: 'Kustomize needs a separate templating step.',
        correction: 'It has no templates: it patches plain YAML and is built into kubectl.',
      },
    ],
    modelAnswer:
      'The real problem is two hand-edited copies, so the first step is a single source with explicit differences. For one service we own, differing in four fields, I would use a Kustomize base with a staging and a production overlay: plain YAML, patches for replicas and resources, an image override with the digest, and a config map generator so a config change rolls the Pods. Helm would work too, but its templates and release machinery are worth it when you ship a configurable package to others, which is what the database vendor does; installing their chart with a small values file is fine.\n\nIn CI I would render the overlays and diff them against the cluster, so reviewers see the real manifests. Reverting is a Git revert and re-apply, or helm rollback for the vendor chart, and I would be explicit that either restores manifests only, not data or schema. And nobody edits the cluster by hand any more.',
    followUps: [
      {
        prompt: 'A year later the team ships `orders-api` to three other teams, each needing different ingress hosts, resources and optional features. Does your choice change?',
        difficulty: 'advanced',
        keyPoints: [
          'Now the artifact is a configurable package consumed by others, which is Helm\'s use case',
          'A chart with a documented, small values schema and versioned releases suits them',
          'Validate values with a JSON schema and test rendering in CI',
          'Kustomize remote bases are possible, but consumers must understand the YAML they patch',
        ],
        modelAnswer:
          'Yes, probably. The thing we ship is now a package for other teams, who want to set a few options without reading our manifests, and that is what Helm charts are for: versioned releases, a values interface and install, upgrade and rollback for each consumer. I would keep the values surface small and validated with a schema, and test rendering for each documented combination in CI.',
      },
    ],
    prerequisites: ['Kubernetes manifests', 'Deployments and ConfigMaps', 'CI pipelines'],
    versions: [{ tech: 'kubectl', range: '1.14+', note: 'Kustomize is built into kubectl (kubectl kustomize, apply -k).' }],
    references: [
      { title: 'Kubernetes documentation: Declarative Management of Kubernetes Objects Using Kustomize', url: 'https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/', kind: 'official' },
      { title: 'Helm documentation: Using Helm (releases, upgrade, rollback, history)', url: 'https://helm.sh/docs/intro/using_helm/', kind: 'official' },
      { title: 'Helm documentation: Charts (templates, values, CRDs)', url: 'https://helm.sh/docs/topics/charts/', kind: 'official' },
    ],
    estimatedSeconds: 420,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: 'dc87f203c491e21f',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-026',
    tags: ['container-restart', 'eviction', 'readiness-probe', 'pod-replacement', 'pod-disruption-budget'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Restart, replacement, endpoint removal and eviction',
    prompt:
      'Each event on the left happens to one Pod of a 4-replica Deployment on a multi-node cluster. Match each with what it does to that Pod. One item on the right is not used.',
    left: [
      { id: 'oom', text: 'The container exceeds its memory limit and is OOM-killed.' },
      { id: 'readiness', text: 'The readiness probe fails three times in a row.' },
      { id: 'delete', text: 'An engineer runs `kubectl delete pod` on it.' },
      { id: 'drain', text: '`kubectl drain` runs on its node; the Deployment\'s PodDisruptionBudget currently allows one disruption.' },
      { id: 'node-loss', text: 'Its node loses power and stays unreachable.' },
    ],
    right: [
      { id: 'r-restart', text: 'Same Pod, name, IP and `emptyDir` contents; a new process starts in a new container and the restart count rises.' },
      { id: 'r-endpoints', text: 'Same Pod and same process keep running; the Pod is not a ready endpoint of its Services until the probe passes again.' },
      { id: 'r-delete', text: 'Graceful termination without consulting any disruption budget; the ReplicaSet creates a new Pod with a new name and IP.' },
      { id: 'r-evict', text: 'The eviction API checks the budget and allows it; graceful termination follows, and the ReplicaSet creates a new Pod elsewhere.' },
      { id: 'r-lost', text: 'Bound to the node for the default five-minute toleration, then marked for deletion and replaced on another node; on a merely partitioned node its containers may still run.' },
      { id: 'r-move', text: 'The scheduler moves the same Pod, with its name and IP, to a healthy node.' },
    ],
    pairs: {
      oom: 'r-restart',
      readiness: 'r-endpoints',
      delete: 'r-delete',
      drain: 'r-evict',
      'node-loss': 'r-lost',
    },
    explanation:
      'Five different mechanisms, often all called "restarts":\n\n- **Container restart** (OOM kill, crash, failed liveness or startup probe): the kubelet starts the container again inside the same Pod, with the restart back-off. Name, IP and `emptyDir` volumes survive; the process and its memory do not.\n- **Removal from endpoints** (failed readiness): nothing is restarted. The EndpointSlice controller removes the Pod\'s address from its Services, and it comes back when the probe passes.\n- **Deletion** (`kubectl delete pod`): graceful termination, then the controller creates a different Pod. Deleting Pods directly bypasses disruption budgets.\n- **Eviction** (drain, through the eviction API): the API first checks PodDisruptionBudgets and answers 429 if the eviction would violate one; if allowed, the Pod is deleted gracefully and replaced.\n- **Node loss**: taint-based eviction after the default 300-second toleration, then replacement. The decision cannot reach a partitioned kubelet, so the old containers may still run there.\n\nThere is no rescheduling of a running Pod: the documentation states that a Pod is scheduled once and never rescheduled to another node; it can only be replaced by a new one.',
    productionImplications:
      'Each mechanism has its own evidence and its own fix. A rising restart count with the same Pod name points to the container (memory, crashes, liveness); new Pod names point to deletions, evictions or node problems; READY 0/1 without restarts points to readiness. State in `emptyDir` survives restarts but not replacements, so caches and scratch files must be rebuildable. Budgets limit only voluntary evictions through the eviction API, so direct deletions by scripts and node failures need replicas spread across nodes.',
    misconceptions: [
      {
        claim: 'Kubernetes reschedules a Pod onto another node when its node fails.',
        correction: 'A Pod is bound to one node for life. A controller creates a replacement Pod, which the scheduler places.',
      },
      {
        claim: 'A PodDisruptionBudget protects against kubectl delete pod.',
        correction: 'Budgets are checked only by the eviction API. Direct deletion bypasses them.',
      },
    ],
    modelAnswer:
      'The OOM kill is a container restart in the same Pod: name, IP and emptyDir stay, the process is new and the restart count rises. A failing readiness probe restarts nothing; the Pod just leaves the Service endpoints until it passes again. kubectl delete pod is a graceful deletion that ignores budgets, and the ReplicaSet creates a new Pod with a new name. A drain uses the eviction API, which checks the budget first, then deletes gracefully, and the replacement lands elsewhere. A lost node keeps the Pod bound for the five-minute default toleration before it is marked for deletion and replaced, and on a partition the old containers may still be running. Nothing ever moves a Pod.',
    followUps: [
      {
        prompt: 'A drain is stuck with `Cannot evict pod as it would violate the pod\'s disruption budget.` What do you check before overriding anything?',
        difficulty: 'advanced',
        keyPoints: [
          'The PDB status: currentHealthy, desiredHealthy and disruptionsAllowed',
          'Whether Pods of the application are unhealthy; with the default IfHealthyBudget policy, unhealthy Pods block evictions while the budget is not met',
          'Whether the budget can ever allow a disruption: minAvailable equal to the replica count, or a single replica',
          'Whether replacements can be scheduled: capacity and constraints on the remaining nodes',
        ],
      },
    ],
    prerequisites: ['Pods and containers', 'Probes', 'PodDisruptionBudgets'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: Pod Lifecycle (restarts; Pods are never rescheduled)', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/', kind: 'official' },
      { title: 'Kubernetes documentation: API-initiated Eviction', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/api-eviction/', kind: 'official' },
      { title: 'Kubernetes documentation: Disruptions', url: 'https://kubernetes.io/docs/concepts/workloads/pods/disruptions/', kind: 'official' },
      { title: 'Kubernetes documentation: Taints and Tolerations (taint based evictions)', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/', kind: 'official' },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '08f0a2f79eba3f6a',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-027',
    tags: ['network-policy', 'default-deny', 'pod-selector', 'isolation'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A NetworkPolicy that lets every Pod in',
    prompt:
      'In namespace `payments`, all ingress traffic should be denied, except that Pods labelled `role: frontend` may reach the `ledger` Pods on TCP 8080. The cluster\'s network plugin enforces NetworkPolicy: after these policies were applied, other services in the namespace became unreachable as intended. But a test Pod `intruder`, with no labels, in `payments` still gets HTTP 200 from the ledger.\n\nSelect the line that lets `intruder` in.',
    snippet: {
      language: 'yaml',
      code: code`
        apiVersion: networking.k8s.io/v1
        kind: NetworkPolicy
        metadata:
          name: default-deny-ingress
        spec:
          podSelector: {}
          policyTypes:
            - Ingress
        ---
        apiVersion: networking.k8s.io/v1
        kind: NetworkPolicy
        metadata:
          name: ledger-from-frontend
        spec:
          podSelector:
            matchLabels:
              app: ledger
          policyTypes:
            - Ingress
          ingress:
            - from:
                - podSelector: {}
              ports:
                - protocol: TCP
                  port: 8080
      `,
    },
    answer: [22],
    lineNotes: {
      '6': 'Here the empty selector is right: in `spec.podSelector` it selects every Pod in the namespace, so every Pod becomes isolated for ingress. That is what makes a default deny.',
      '15': 'This selects the ledger Pods as the targets of the allow rule, which is what was intended.',
      '24': 'Restricting the allowed traffic to TCP 8080 matches the requirement.',
    },
    explanation:
      'The same `{}` means different things in different places, and that is the whole trap.\n\n- In **`spec.podSelector`** (line 6), it chooses the Pods the policy *applies to*: an empty selector matches all Pods in the policy\'s namespace. With `policyTypes: [Ingress]` and no rules, the first policy isolates every Pod for ingress and allows nothing, a default deny.\n- In a **`from` peer** (line 22), it chooses the *allowed sources*: a `podSelector` alone selects Pods in the policy\'s own namespace, and an empty one selects all of them. So the second policy allows every Pod in `payments`, `intruder` included, to reach the ledger on 8080.\n\nPolicies are additive: the ledger Pods accept the union of what all policies that select them allow, so the default deny cannot narrow the second policy.\n\nThe fix is `podSelector: {matchLabels: {role: frontend}}` on line 22. Also remember the prerequisite: NetworkPolicy is implemented by the network plugin, and without a plugin that enforces it the objects have no effect at all. Here the plugin demonstrably enforces it, because the default deny blocked other traffic.',
    productionImplications:
      'Test policies the way an attacker would: from a Pod that should be refused, not only from the one that should be allowed. Lab 4 of the Academy\'s cloud-platform-lab asks for exactly this test. Write policies with `kubectl describe networkpolicy` at hand, which shows how the API interpreted the selectors. Keep in mind that a cluster whose plugin does not enforce NetworkPolicy accepts the objects silently, so a policy that was never tested negatively proves nothing.',
    misconceptions: [
      {
        claim: 'An empty podSelector always means "no Pods".',
        correction: 'An empty label selector matches everything in its scope: all Pods of the namespace, both as targets in spec and as sources in a from peer.',
      },
      {
        claim: 'A default-deny policy overrides more permissive policies.',
        correction: 'Policies only add allowed connections. A Pod selected by several policies accepts the union of what they allow.',
      },
    ],
    modelAnswer:
      'Line 22. In the from clause, a podSelector on its own selects sources in the policy\'s own namespace, and an empty one selects all of them, so every Pod in payments is allowed to reach the ledger on 8080. Line 6 uses the same empty selector correctly, because there it picks the Pods the policy applies to and turns them all into deny-by-default. Policies are additive, so the default deny cannot take that permission back. I would select role frontend on line 22 and keep the intruder test as a regression check.',
    followUps: [
      {
        prompt: 'The frontend runs in namespace `web` instead. Write the `from` peer that allows only frontend Pods from `web`, and explain the YAML trap.',
        difficulty: 'advanced',
        keyPoints: [
          'One peer with both namespaceSelector (for example kubernetes.io/metadata.name: web) and podSelector role: frontend, in the same list item',
          'Two separate list items would mean OR: any Pod in web, or frontend Pods in payments',
          'kubectl describe shows which interpretation the API stored',
        ],
      },
    ],
    prerequisites: ['Labels and selectors', 'NetworkPolicy'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: Network Policies', url: 'https://kubernetes.io/docs/concepts/services-networking/network-policies/', kind: 'official' },
      { title: 'Kubernetes API reference: NetworkPolicy (NetworkPolicyPeer)', url: 'https://kubernetes.io/docs/reference/kubernetes-api/policy-resources/network-policy-v1/', kind: 'official' },
    ],
    hints: ['The empty selector appears twice. What does it select in each place?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '22277b0e63983cea',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-kubernetes-028',
    tags: ['rbac', 'rolebinding', 'clusterrole', 'service-account', 'least-privilege'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A read-only reporter that can do far more',
    prompt:
      'The `reporter` ServiceAccount should only read Pods and their logs in namespace `shop`. A review ran `kubectl auth can-i` with impersonation; the answers are in the exhibit (illustrative output, constructed for this question).\n\nSelect every line that must change so that `reporter` gets exactly the permissions of the Role in the file.',
    exhibits: [
      {
        id: 'can-i',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl auth can-i for the reporter (illustrative output, constructed for this question)',
        code: code`
          $ kubectl auth can-i get pods --subresource=log -n shop --as=system:serviceaccount:shop:reporter
          yes
          $ kubectl auth can-i get secrets -n shop --as=system:serviceaccount:shop:reporter
          yes
          $ kubectl auth can-i create deployments.apps -n shop --as=system:serviceaccount:shop:reporter
          yes
          $ kubectl auth can-i list pods -n kube-system --as=system:serviceaccount:shop:reporter
          no
        `,
      },
    ],
    snippet: {
      language: 'yaml',
      code: code`
        apiVersion: v1
        kind: ServiceAccount
        metadata:
          name: reporter
          namespace: shop
        ---
        apiVersion: rbac.authorization.k8s.io/v1
        kind: Role
        metadata:
          name: pod-reader
          namespace: shop
        rules:
          - apiGroups: [""]
            resources: ["pods", "pods/log"]
            verbs: ["get", "list", "watch"]
        ---
        apiVersion: rbac.authorization.k8s.io/v1
        kind: RoleBinding
        metadata:
          name: reporter-reads-pods
          namespace: shop
        subjects:
          - kind: ServiceAccount
            name: reporter
            namespace: shop
        roleRef:
          apiGroup: rbac.authorization.k8s.io
          kind: ClusterRole
          name: edit
      `,
    },
    answer: [28, 29],
    lineNotes: {
      '14': '`pods/log` is the subresource that `kubectl logs` reads. Listing it is necessary for reading logs.',
      '18': 'A RoleBinding is right: it confines whatever it grants to its own namespace, which is why the check in `kube-system` says no. A ClusterRoleBinding would widen it to every namespace.',
      '21': 'The binding lives in `shop`, the namespace the permissions should apply to.',
    },
    explanation:
      'The Role `pod-reader` is correct, but nothing uses it. The binding refers to the built-in ClusterRole **`edit`**, which the RBAC documentation describes as read and write access to most objects in a namespace; it allows reading Secrets and running Pods as any ServiceAccount in the namespace, so it can be used to gain the API access of any ServiceAccount there. The `can-i` answers show exactly that: Secrets and Deployments are allowed.\n\nBecause the binding is a **RoleBinding**, a ClusterRole is granted only within the binding\'s namespace, which is why `kube-system` is refused. That part is right and should stay.\n\nThe fix is `kind: Role` and `name: pod-reader` in `roleRef`, lines 28 and 29. Note that `roleRef` cannot be changed on an existing binding: the API rejects the update, so the binding has to be deleted and recreated. Then repeat the `can-i` checks: yes for pods and pods/log, no for Secrets, Deployments and other namespaces.',
    productionImplications:
      'Binding a broad built-in ClusterRole "for now" is the most common RBAC shortcut, and `edit` is more dangerous than it sounds because of the Secrets and ServiceAccounts it reaches. Make `kubectl auth can-i` checks part of the deployment of any identity, including negative checks, and audit bindings to `edit`, `admin` and `cluster-admin`. For workloads, prefer one ServiceAccount per application with a narrow Role, and turn off token automounting for Pods that do not call the API.',
    misconceptions: [
      {
        claim: 'Referencing a ClusterRole always grants cluster-wide access.',
        correction: 'Through a RoleBinding, a ClusterRole is granted only in the binding\'s namespace. Only a ClusterRoleBinding grants it across the cluster.',
      },
      {
        claim: 'The built-in edit role cannot read Secrets.',
        correction: 'The view role cannot; edit can, and it can run Pods as any ServiceAccount in the namespace.',
      },
    ],
    modelAnswer:
      'Lines 28 and 29. The binding points at the built-in ClusterRole edit instead of the pod-reader Role, so the reporter can read Secrets and create Deployments in shop, which is what can-i shows. It is still confined to shop because it is a RoleBinding, which is why kube-system says no. I would point roleRef at kind Role, name pod-reader; since roleRef is immutable, that means deleting and recreating the binding. Then I would rerun can-i, including the negative checks for Secrets and Deployments.',
    followUps: [
      {
        prompt: 'Why is permission to create Deployments in a namespace close to permission to read all its Secrets?',
        difficulty: 'advanced',
        keyPoints: [
          'A Deployment creates Pods, and a Pod can mount any Secret in its namespace or expose it as an environment variable',
          'A Pod can also run as any ServiceAccount of the namespace and use its token',
          'The Secrets documentation calls this indirect access; the namespace is the real isolation boundary',
        ],
      },
    ],
    prerequisites: ['RBAC', 'ServiceAccounts', 'Namespaces'],
    versions: [],
    references: [
      { title: 'Kubernetes documentation: Using RBAC Authorization', url: 'https://kubernetes.io/docs/reference/access-authn-authz/rbac/', kind: 'official' },
      { title: 'kubectl reference: kubectl auth can-i', url: 'https://kubernetes.io/docs/reference/kubectl/generated/kubectl_auth/kubectl_auth_can-i/', kind: 'official' },
      { title: 'Kubernetes documentation: Secrets', url: 'https://kubernetes.io/docs/concepts/configuration/secret/', kind: 'official' },
    ],
    hints: ['Which Role or ClusterRole does the binding actually grant?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: 'ea3674c1ac9dc863',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Kubernetes docs (concepts, tasks, RBAC, kubectl, feature gates, KEP-950), kubectl source where the docs are silent, and Helm docs; arithmetic and line numbers recomputed; constructed output labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
