import { definePrimers } from '@/content/define'

export default definePrimers('infrastructure', [
  {
    subtopic: 'containers',
    summary:
      'A **container** is an ordinary Linux process that the kernel isolates with namespaces (what it can see: PIDs, mounts, network) and limits with cgroups (what it can use: CPU, memory). It shares the host kernel, which is why it starts much faster than a virtual machine and why it is a weaker isolation boundary than one.\n\nAn **image** is an immutable stack of read-only layers plus metadata; a running container adds a thin writable layer on top. Most production problems here come from image construction and from the process running inside, not from Docker itself.',
    keyPoints: [
      'Each instruction that changes the filesystem (`RUN`, `COPY`, `ADD`) creates a layer; metadata-only instructions such as `CMD` and `EXPOSE` do not. Layers are cached by instruction and input, so order a `Dockerfile` from least to most frequently changing: base image, dependency manifest, dependency install, then source.',
      'A **multi-stage build** compiles in a fat stage (JDK, Maven, build tools) and copies only the artifact into a slim runtime stage. The result is smaller, has fewer vulnerable packages and contains no compiler or source.',
      'Deleting a file in a later layer does not shrink the image: the earlier layer still holds it. A secret copied in one layer and removed in the next is still recoverable from the image.',
      'An image tag is a mutable pointer; a digest (`sha256:...`) is immutable. Deploy by digest or by a unique tag, never by `latest`, if you need to know what is running.',
      '`CMD` is the default command and `ENTRYPOINT` the fixed executable. Use the exec form (`["java", "-jar", "app.jar"]`) so the application is PID 1 and receives `SIGTERM`; the shell form wraps it in `sh -c` and signals may never reach it.',
      'The default network is a bridge: containers get private addresses and reach the outside through masquerading (NAT); `-p host:container` publishes a port. Containers on a user-defined bridge network resolve each other by name; on the default bridge they reach each other by IP address only. `localhost` inside a container is the container itself.',
      'The container filesystem is ephemeral. Data that must outlive the container goes in a volume; logs go to stdout and stderr so the runtime can collect them.',
      'Memory limits are enforced by cgroups and exceeding one gets the process killed. A JVM must be container-aware (container detection is on by default in JDK 21) and its heap sized relative to the limit, for example with `-XX:MaxRAMPercentage` (default 25), with headroom for non-heap memory such as metaspace, thread stacks, code cache and direct buffers.',
    ],
    pitfalls: [
      'Running as root with a full OS base image. A compromised application then has root inside the container and a large attack surface of unused packages; use a non-root user and a minimal base.',
      'Putting `COPY . .` before the dependency install. Every source edit invalidates the dependency layer and each build downloads the world again.',
      'Treating a container like a VM: SSH-ing in to patch it, writing state to its filesystem, running several unrelated processes. The change is lost on restart and the instances drift apart.',
      'Setting `-Xmx` equal to the container memory limit. Metaspace, thread stacks and direct buffers sit outside the heap, so the process is killed by the cgroup with no `OutOfMemoryError` in the logs.',
      'Baking environment-specific configuration or secrets into the image, so the artifact you tested is not the one you promote.',
    ],
    interviewAngle:
      'Interviewers ask what a container really is, then drill into one practical scenario: a slow build, a huge image, a container that ignores `docker stop`, or a service that cannot reach another. A strong answer explains the mechanism (namespaces, cgroups, layer cache, PID 1 and signals, bridge networking) and fixes the cause rather than the symptom. Staff-level answers add the security posture: non-root, minimal base, pinned digests, no secrets in layers, and the limits of kernel sharing.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims were read against primary documentation and RFCs. Trade-off judgement, pitfalls and interview angle were read for balance, not verified. The deleted-file-keeps-its-size claim is inferred from the layer model.', fingerprint: '484debefceb595f4' },
  },
  {
    subtopic: 'kubernetes',
    summary:
      '**Kubernetes** is a declarative control plane: you store the desired state in the API server (backed by `etcd`), and controllers continuously reconcile the cluster towards it. The scheduler places Pods on nodes, and the `kubelet` on each node runs them. Almost every behaviour you are asked about is a reconciliation loop reacting to a difference between desired and observed state.\n\nFor a backend engineer the useful questions are practical: how traffic finds a Pod, when a Pod is considered healthy, what happens to resources under pressure, and what happens during a rollout or a shutdown.',
    keyPoints: [
      'A **Pod** is the unit of scheduling: one or more containers sharing a network namespace and volumes. Pods are disposable and their IPs change. A **Deployment** manages stateless replicas through ReplicaSets; a **StatefulSet** adds stable identity, ordered rollout and per-replica persistent volumes.',
      'A **Service** gives a stable virtual IP and DNS name and load-balances over the Pods that match its label selector and are Ready. **Ingress** routes external HTTP(S) by host and path to Services and needs an ingress controller to do anything.',
      'Three probes with distinct jobs: `startupProbe` holds off the others while the app boots, `livenessProbe` failing restarts the container, `readinessProbe` failing removes the Pod from Service endpoints without restarting it. Pointing liveness at a dependency check can turn a database blip into a restart storm.',
      'The scheduler places Pods by **requests**; **limits** are enforced at runtime. Exceeding a CPU limit throttles the container; exceeding a memory limit gets it `OOMKilled`. Requests and limits also determine the QoS class, which decides eviction order under node pressure.',
      '`CrashLoopBackOff` means the container keeps exiting and the kubelet is backing off restarts exponentially. Diagnose with `kubectl logs --previous`, `kubectl describe pod` (exit code, last state, events) and the probe configuration.',
      'The **HPA** scales replicas on observed metrics. A CPU utilisation target is measured as a percentage of the container requests, so missing requests mean no CPU-based scaling. It runs as a control loop (every 15 seconds by default) and new Pods still have to start and become Ready, so it is not instant, and it cannot fix a dependency that is the bottleneck.',
      'Graceful shutdown: the Pod is marked terminating, the kubelet runs any `preStop` hook and sends `SIGTERM` while, at the same time, the control plane updates the EndpointSlices, then after `terminationGracePeriodSeconds` (30 seconds by default) the container gets `SIGKILL`. Handle `SIGTERM`, stop accepting work and drain in-flight requests; a short `preStop` sleep covers the lag in endpoint propagation.',
      'A `ConfigMap` holds configuration and a `Secret` sensitive values, injected as environment variables or mounted files. Secrets are only base64-encoded, and stored unencrypted in `etcd` unless encryption at rest is on. Mounted files refresh after a kubelet sync delay (not with `subPath`); a ConfigMap injected as environment variables needs a Pod restart.',
    ],
    pitfalls: [
      'Omitting resource requests and limits, which makes scheduling blind and puts the Pod in the BestEffort QoS class, first to be evicted under node pressure. Equally, setting a tight CPU limit and then chasing latency spikes caused by throttling.',
      'Using the same endpoint for liveness and readiness, or making liveness depend on downstream services. One slow dependency then restarts every replica at once.',
      'Ignoring `SIGTERM` or running the app behind a shell wrapper, so each rollout drops in-flight requests when the grace period expires.',
      'Treating a Secret as secure storage. Anyone with read access to the namespace, or to `etcd` without encryption at rest, can read it.',
      'Running a stateful system on a Deployment, so replicas share or lose their volumes and identities.',
    ],
    interviewAngle:
      'Interviewers give a symptom, such as restarts during a deploy, 502s at rollout, a Pod stuck in `CrashLoopBackOff` or `Pending`, or an `OOMKilled` Java service, and ask you to walk it down. A strong answer names the controller or kubelet behaviour behind it, the exact `kubectl` evidence you would collect, and the configuration fix. Senior answers connect probes, requests and limits, shutdown handling and the JVM heap into one story rather than reciting object definitions.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims were read against primary documentation and RFCs. Trade-off judgement, pitfalls and interview angle were read for balance, not verified. Whether preStop time counts inside the grace period was not asserted or checked.', fingerprint: 'd43415c01c6a931b' },
  },
  {
    subtopic: 'delivery-cloud',
    summary:
      'Delivery is the path from a commit to running production code, and the design question is how much risk each step carries and how quickly you can undo it. Release strategies trade infrastructure cost and complexity against blast radius; pipelines and **Infrastructure as Code** make the path repeatable and reviewable.\n\nCloud questions at this level are less about service catalogues and more about judgement: what to run yourself, what to rent as a managed service, and what you are accepting in lock-in, cost and failure modes when you choose.',
    keyPoints: [
      '**Rolling** replaces instances gradually (`maxSurge` and `maxUnavailable` in Kubernetes). It needs no extra environment, but old and new versions serve traffic together, so schema and API changes must be compatible both ways, and a rollback is itself another rollout.',
      '**Blue-green** keeps two full environments and switches traffic at once. Rollback is a quick switch back, at the cost of double capacity and the problem that both environments usually share one database.',
      '**Canary** sends a small fraction of traffic to the new version and promotes it based on metrics such as error rate and latency. It limits blast radius and needs good observability and automatic or well-defined abort criteria.',
      'Separate deploy from release: shipping code behind a **feature flag** lets you deploy often and enable gradually, with the flag as the rollback. Flags need an owner and a removal date or they accumulate as permanent branching.',
      'A pipeline builds once and promotes the same immutable artifact through environments. Build once, tag by commit, and let configuration differ; do not rebuild per environment. Jenkins is a self-hosted server with pipelines as code in a `Jenkinsfile`; GitHub Actions runs workflows defined in repository YAML on hosted or self-hosted runners.',
      '**Infrastructure as Code** (Terraform and similar) declares infrastructure and keeps a locked state mapping code to real resources. In a plan, `~` is an in-place update, `-/+` a replacement that destroys first, and `# forces replacement` names the cause. Guard stateful resources with `prevent_destroy` and provider deletion protection; "objects have changed outside of Terraform" is drift to codify or revert.',
      'A managed database or queue buys patching, backups and failover, not the outcome. Read its documented semantics: failover takes time (RDS documents 60 to 120 seconds as typical) and drops connections; backups and point-in-time recovery depend on the plan, and restores cause downtime; quotas answer with throttling. Renting versus self-hosting is a judgement on cost, duties, limits and exit cost.',
      'Cloud fundamentals to explain: regions and availability zones (spread replicas across zones to survive a zone failure), IAM with least privilege, VPC with private subnets for data stores, and object storage versus block storage.',
    ],
    pitfalls: [
      'Rolling out a breaking database or API change with a rolling release. For some minutes both versions run, and one of them fails; use expand-and-contract migrations.',
      'Calling something canary without metrics or abort criteria. It is then a slow rollout with no one watching.',
      'Rebuilding the artifact for each environment, so what reached production was never the thing tested in staging.',
      'Editing IaC-managed resources by hand, or approving a plan without reading its symbols. The next `apply` reverts the manual fix, and a one-line change that forces replacement of a database destroys it; `create_before_destroy` moves no data.',
      'Choosing self-hosted to save money while ignoring the on-call, upgrade and backup cost, or choosing managed without checking the failover behaviour and limits.',
    ],
    interviewAngle:
      'Interviewers ask you to design a release for a risky change, for example a payments service with a schema change, and to defend the choice. A strong answer picks a strategy for stated reasons, handles database compatibility, defines the metrics that trigger a rollback, and says how long rollback takes. Staff-level answers cover pipeline design (immutable artifacts, promotion gates), IaC hygiene, and a reasoned build-versus-rent argument with cost and operational risk.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: '8972004de0cd79bf',
    },
  },
])
