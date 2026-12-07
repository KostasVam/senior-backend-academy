import { code, defineQuestions } from '@/content/define'

export default defineQuestions('infrastructure', 'kubernetes', [
  {
    id: 'infra-kubernetes-001',
    tags: ['crashloopbackoff', 'liveness-probe', 'startup-probe', 'kubectl-describe', 'exit-codes'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Reading a Pod that is stuck in CrashLoopBackOff',
    prompt:
      'Version 2.14.0 of `ledger-api` was rolled out ten minutes ago. Its Pods never become ready and the rollout has stalled; the Pods of the previous version are still serving.\n\nUsing the two exhibits, choose the change that addresses the cause of the restarts.',
    exhibits: [
      {
        id: 'describe',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl describe pod ledger-api-7c9d8b6f5-x2lqp -n payments (abridged)',
        code: code`
          Name:             ledger-api-7c9d8b6f5-x2lqp
          Namespace:        payments
          Node:             node-b-3/10.20.4.13
          Start Time:       Wed, 18 Nov 2026 09:05:12 +0000
          Status:           Running
          IP:               10.42.3.17
          Controlled By:    ReplicaSet/ledger-api-7c9d8b6f5
          Containers:
            app:
              Image:          registry.example.internal/payments/ledger-api:2.14.0
              Port:           8080/TCP
              State:          Waiting
                Reason:       CrashLoopBackOff
              Last State:     Terminated
                Reason:       Error
                Exit Code:    143
                Started:      Wed, 18 Nov 2026 09:12:11 +0000
                Finished:     Wed, 18 Nov 2026 09:12:32 +0000
              Ready:          False
              Restart Count:  5
              Limits:
                cpu:     2
                memory:  1536Mi
              Requests:
                cpu:      500m
                memory:   1536Mi
              Liveness:   http-get http://:8080/actuator/health/liveness delay=10s timeout=1s period=5s #success=1 #failure=3
              Readiness:  http-get http://:8080/actuator/health/readiness delay=0s timeout=1s period=5s #success=1 #failure=3
          Conditions:
            Type              Status
            Initialized       True
            Ready             False
            ContainersReady   False
            PodScheduled      True
          Events:
            Type     Reason     Age                    From               Message
            ----     ------     ----                   ----               -------
            Normal   Scheduled  10m                    default-scheduler  Successfully assigned payments/ledger-api-7c9d8b6f5-x2lqp to node-b-3
            Normal   Pulled     10m                    kubelet            Successfully pulled image "registry.example.internal/payments/ledger-api:2.14.0" in 4.1s
            Normal   Created    3m9s (x6 over 10m)     kubelet            Created container app
            Normal   Started    3m9s (x6 over 10m)     kubelet            Started container app
            Warning  Unhealthy  2m58s (x24 over 10m)   kubelet            Readiness probe failed: Get "http://10.42.3.17:8080/actuator/health/readiness": dial tcp 10.42.3.17:8080: connect: connection refused
            Warning  Unhealthy  2m48s (x18 over 9m54s) kubelet            Liveness probe failed: Get "http://10.42.3.17:8080/actuator/health/liveness": dial tcp 10.42.3.17:8080: connect: connection refused
            Normal   Killing    2m48s (x6 over 9m44s)  kubelet            Container app failed liveness probe, will be restarted
            Warning  BackOff    14s (x21 over 9m20s)   kubelet            Back-off restarting failed container app in pod ledger-api-7c9d8b6f5-x2lqp_payments(3f6c1d0e-8a51-4e0b-9d57-1c2b7a40e6f2)
        `,
      },
      {
        id: 'previous-logs',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl logs ledger-api-7c9d8b6f5-x2lqp -n payments --previous',
        code: code`
          09:12:12.480  INFO 1 --- [main] c.e.ledger.LedgerApiApplication      : Starting LedgerApiApplication v2.14.0 using Java 21.0.5 with PID 1
          09:12:16.905  INFO 1 --- [main] com.zaxxer.hikari.HikariDataSource   : HikariPool-1 - Start completed.
          09:12:17.310  INFO 1 --- [main] c.e.ledger.cache.RateCacheWarmer     : Warming rate cache: 0 of 240000 entries
          09:12:24.118  INFO 1 --- [main] c.e.ledger.cache.RateCacheWarmer     : Warming rate cache: 80000 of 240000 entries
          09:12:31.002  INFO 1 --- [main] c.e.ledger.cache.RateCacheWarmer     : Warming rate cache: 160000 of 240000 entries
          09:12:32.214  INFO 1 --- [SpringApplicationShutdownHook] com.zaxxer.hikari.HikariDataSource : HikariPool-1 - Shutdown initiated...
          09:12:32.431  INFO 1 --- [SpringApplicationShutdownHook] com.zaxxer.hikari.HikariDataSource : HikariPool-1 - Shutdown completed.
        `,
      },
    ],
    options: [
      {
        id: 'startup-probe',
        text: 'Add a `startupProbe` whose failure budget (`periodSeconds` × `failureThreshold`) exceeds the worst-case start time.',
        rationale:
          'Correct. The kubelet kills the container 20 seconds after each start because the liveness probe fails while the application is still warming its cache. A startup probe suspends liveness and readiness checks until the application has started once.',
      },
      {
        id: 'memory',
        text: 'Raise the memory limit: exit code 143 together with `CrashLoopBackOff` shows that the kernel killed the container at 1536Mi.',
        rationale:
          'An out-of-memory kill is reported as `Reason: OOMKilled` with exit code 137 (SIGKILL), and the log would stop abruptly. Here the reason is `Error`, the code is 143 (SIGTERM) and the log shows an orderly shutdown hook.',
      },
      {
        id: 'readiness',
        text: 'Raise `failureThreshold` on the readiness probe so that the Pod gets more time before it is restarted.',
        rationale:
          'A failing readiness probe never restarts a container. It only keeps the Pod out of Service endpoints. The `Killing` event names the liveness probe.',
      },
      {
        id: 'app-defect',
        text: 'Roll back and fix the application: the process exits by itself during cache warming and the kubelet merely reports it.',
        rationale:
          'A process that fails by itself would log an exception and normally exit with code 1, and there would be no `Killing` event. Exit code 143 means that it was sent SIGTERM, and the events say by whom and why.',
      },
      {
        id: 'network',
        text: 'Delete the Pod so that it lands on another node: `connection refused` shows that this node cannot reach the Pod network.',
        rationale:
          '`connection refused` is an answer from the Pod\'s own network stack saying that nothing listens on port 8080 yet. A broken network path would produce timeouts. The embedded web server opens its port only at the end of start-up.',
      },
    ],
    answer: 'startup-probe',
    explanation:
      '`CrashLoopBackOff` is not a cause. It only says that the container keeps ending and that the kubelet is waiting, with an increasing delay, before starting it again. The cause is in three other places.\n\n**Last State.** `Reason: Error`, `Exit Code: 143`. Codes above 128 mean "ended by signal (code − 128)": 143 is SIGTERM, a polite request to stop. An out-of-memory kill would be `OOMKilled` with 137. `Started` and `Finished` are 21 seconds apart.\n\n**Events.** `Container app failed liveness probe, will be restarted` says who sent the signal. The probe line explains the timing: `delay=10s period=5s #failure=3` means probes at 10, 15 and 20 seconds after start, and a restart on the third failure.\n\n**Previous logs.** No exception. The application is still warming a cache at 80,000 entries per 7 seconds when the shutdown hook thread appears. There is no "Tomcat started" line, because the embedded server begins listening only when start-up is complete, hence `connection refused`.\n\nSo a healthy but slower-starting version is being killed by a liveness probe tuned for the old start time, and since every restart begins the warm-up again, it can never finish. A **startup probe** fixes exactly this: liveness and readiness probes do not run until it has succeeded once, so the start gets a generous budget (for example 5 s × 24 = 120 s) while the liveness probe stays strict afterwards. Raising `initialDelaySeconds` would also stop the restarts, but it is a fixed guess that has to be revisited every time start-up changes.',
    productionImplications:
      'The liveness probe is the only probe that can take a working application down, so it deserves the most conservative settings. A probe that is too eager turns slowness into restarts, restarts into cold caches and extra load, and under pressure this can cascade through all replicas. Keep liveness checks free of dependencies such as the database: a restart cannot repair a dependency, and all replicas would restart together. In this incident the damage was contained by the rollout itself: new Pods never became ready, so the old ReplicaSet kept serving. Alert on restart counts and on rollouts that exceed their progress deadline, and treat start-up time as something that changes with every release.',
    misconceptions: [
      {
        claim: 'CrashLoopBackOff means that the application is crashing.',
        correction:
          'It means that the container keeps terminating and restarts are being delayed. The termination can be the process exiting, an out-of-memory kill, or the kubelet stopping it after failed liveness or startup probes. Last State and the events say which.',
      },
      {
        claim: 'A failing readiness probe eventually restarts the container.',
        correction: 'Readiness only controls whether the Pod receives traffic through Services. Only liveness and startup probe failures lead to a restart.',
      },
      {
        claim: 'Any exit code above 128 indicates an out-of-memory kill.',
        correction: 'It indicates termination by a signal: 137 is SIGKILL and 143 is SIGTERM. The Reason field distinguishes `OOMKilled` from other kills.',
      },
    ],
    modelAnswer:
      'I read past the CrashLoopBackOff, which is only the back-off state, to the last state and the events. Exit code 143 is SIGTERM, so something asked the process to stop, and the events say it was the kubelet after three failed liveness probes. The probe starts after 10 seconds with a 5 second period and a threshold of three, so the container is killed about 20 seconds after every start, which matches the started and finished times. The previous logs show the application still warming a cache and shutting down in an orderly way, with no error. So the new version simply starts more slowly than the liveness probe allows. I would add a startup probe with a budget well above the worst-case start, keep the liveness probe strict for after start-up, and ask why start-up time grew without anyone noticing.',
    followUps: [
      {
        prompt: 'How would the same `describe` output and logs differ if the container were exceeding its memory limit instead?',
        difficulty: 'intermediate',
        keyPoints: [
          'Last State shows Reason OOMKilled and exit code 137',
          'No Killing event from the kubelet about a probe',
          'The previous log ends abruptly, without shutdown hook messages',
          'The time between Started and Finished varies with load instead of matching the probe arithmetic',
        ],
      },
      {
        prompt: 'A colleague wants the liveness endpoint to include the database health check. What do you answer?',
        difficulty: 'advanced',
        keyPoints: [
          'Liveness should answer one question: is this process irrecoverably stuck, so that only a restart helps',
          'A restart does not repair the database, and all replicas would be restarted at the same moment',
          'Dependency state belongs, with care, in readiness or in circuit breakers and error responses',
          'Spring Boot keeps external dependencies out of the liveness and readiness groups by default for this reason',
        ],
      },
    ],
    prerequisites: ['Pod and container states', 'Unix signals and exit codes', 'Probes'],
    versions: [
      { tech: 'Kubernetes', range: '1.20+', note: 'Startup probes are stable from 1.20.' },
      { tech: 'Spring Boot', range: '2.3+', note: 'Liveness and readiness health groups under /actuator/health.' },
    ],
    references: [
      { title: 'Kubernetes documentation: Liveness, Readiness, and Startup Probes', url: 'https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/', kind: 'official' },
      { title: 'Kubernetes documentation: Configure Liveness, Readiness and Startup Probes', url: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/', kind: 'official' },
      { title: 'Kubernetes documentation: Debug Pods', url: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/', kind: 'official' },
    ],
    hints: [
      'CrashLoopBackOff is the waiting state. Where does the output say how the last run ended?',
      'Exit code 143 is 128 + 15. Which signal is 15, and which component sends it here?',
      'Compare the 21 seconds between Started and Finished with the liveness probe settings.',
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'infra-kubernetes-002',
    tags: ['graceful-shutdown', 'sigterm', 'prestop', 'termination-grace-period', 'endpointslice'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'What happens, in order, when a Pod is deleted',
    prompt:
      'During a rolling update the Deployment controller deletes one Pod of `ledger-api`, configured as shown. The application reacts to SIGTERM by completing in-flight requests and then exiting.\n\nPut the events in the order in which they happen for this Pod. Things that start at the same moment are described in a single step.',
    exhibits: [
      {
        id: 'pod-spec',
        kind: 'code',
        language: 'yaml',
        title: 'Pod template (excerpt)',
        code: code`
          spec:
            terminationGracePeriodSeconds: 45
            containers:
              - name: app
                image: registry.example.internal/payments/ledger-api:2.14.1
                lifecycle:
                  preStop:
                    exec:
                      command: ["sleep", "10"]
        `,
      },
    ],
    items: [
      { id: 'mark', text: 'The API server records a deletion timestamp and the grace period on the Pod, which is now shown as `Terminating`.' },
      {
        id: 'parallel',
        text: 'The kubelet starts the `preStop` hook. Independently, the control plane marks the Pod\'s endpoints as not ready, and proxies and load balancers begin to stop sending it new connections.',
      },
      { id: 'sigterm', text: 'The `preStop` hook returns, and the container runtime sends SIGTERM to PID 1 of the container.' },
      { id: 'drain', text: 'The application stops accepting new work and completes its in-flight requests.' },
      { id: 'kill', text: 'Any process still running 45 seconds after the deletion was recorded is sent SIGKILL.' },
      { id: 'remove', text: 'The kubelet reports that the containers have stopped, and the API server removes the Pod object.' },
    ],
    order: ['mark', 'parallel', 'sigterm', 'drain', 'kill', 'remove'],
    explanation:
      'Deletion is a negotiated shutdown with a deadline.\n\n1. The API server only **marks** the Pod: it sets the deletion timestamp and the grace period. The clock starts here.\n2. Two components react to that mark **independently**. The kubelet on the node begins the local shutdown, and its first action is the `preStop` hook. The endpoint controllers mark the Pod as not ready in EndpointSlices, after which kube-proxy, ingress controllers and cloud load balancers each update their own state. Nothing orders these two paths relative to each other.\n3. SIGTERM is sent only **after** the `preStop` hook has completed. That is the purpose of the `sleep 10`: it holds back the signal while the routing change spreads, so that the application does not close its listener while some proxy still sends it traffic.\n4. The application drains.\n5. The grace period covers the **whole** sequence. Here 10 of the 45 seconds are spent in `preStop`, which leaves 35 for the application. Whatever is still running at the deadline is killed.\n6. Only when the containers are gone is the Pod object removed.',
    productionImplications:
      'Most 502 and connection-reset errors during deployments come from step 2: the application received SIGTERM and stopped listening before every load balancer had removed the Pod. A short `preStop` delay is the standard remedy, and cloud load balancers with their own deregistration delay may need more than kube-proxy does. Then check the budget: `preStop` time plus the application\'s own shutdown timeout (in Spring Boot `spring.lifecycle.timeout-per-shutdown-phase`, 30 seconds by default) must be less than `terminationGracePeriodSeconds`, otherwise requests are killed mid-flight. Long-lived connections need active handling: close keep-alive connections, send GOAWAY on HTTP/2, close Kafka consumers so that the group rebalances at once. None of this works if SIGTERM does not reach the application because a shell is PID 1.',
    misconceptions: [
      {
        claim: 'Kubernetes removes a Pod from load balancing first and sends SIGTERM afterwards.',
        correction:
          'Both start from the same event and run in parallel in different components. Without a delay, the signal usually arrives before all proxies have been updated.',
      },
      {
        claim: 'The termination grace period starts when SIGTERM is sent.',
        correction: 'It starts when the deletion is recorded and includes the time spent in the preStop hook.',
      },
      {
        claim: 'The preStop hook runs alongside the application\'s SIGTERM handling.',
        correction: 'The hook must complete before SIGTERM is sent. A hook that hangs consumes the whole grace period and the application is then killed without a graceful stop.',
      },
    ],
    modelAnswer:
      'Deleting a Pod first only marks it: the API server sets a deletion timestamp and the grace period, and the clock starts. Two things then happen independently. The kubelet runs the preStop hook, and the control plane marks the endpoint as not ready so that proxies and load balancers stop routing to it. SIGTERM is sent only when preStop has returned, which is why a short sleep there closes the gap in which traffic still arrives at a Pod that is shutting down. The application drains, and anything still running when the grace period ends gets SIGKILL; the period counts from the deletion, so the preStop sleep comes out of the same budget. Finally the Pod object is removed. In practice I size it as preStop plus the application drain timeout, with margin, below the grace period.',
    followUps: [
      {
        prompt: 'The preStop sleep is in place, but deployments still produce a few 502 responses at the cloud load balancer. What do you check next?',
        difficulty: 'advanced',
        keyPoints: [
          'The load balancer deregistration or connection draining delay compared with the preStop duration',
          'Idle keep-alive connections: the application keep-alive timeout should exceed the load balancer idle timeout, and connections should be closed gracefully on shutdown',
          'Whether SIGTERM reaches the application at all (PID 1) and whether the server really drains',
          'The start side: new Pods receiving traffic before they are ready, readiness probes and load balancer health checks',
        ],
      },
      {
        prompt: 'A worker Pod processes batches that take up to three minutes each. How do you make its shutdown safe?',
        difficulty: 'expert',
        keyPoints: [
          'Raise terminationGracePeriodSeconds above the worst-case batch time plus margin',
          'On SIGTERM stop fetching new work, complete or checkpoint the current batch, commit progress, then exit',
          'Design for the hard kill anyway: node failure, eviction and spot reclamation do not wait three minutes, so processing must be idempotent',
          'Limit simultaneous voluntary disruptions with a PodDisruptionBudget and consider smaller units of work',
        ],
      },
    ],
    prerequisites: ['Pod lifecycle', 'Services and endpoints', 'Unix signals'],
    versions: [
      { tech: 'Kubernetes', range: '1.26+', note: 'Terminating Pods stay in EndpointSlices with ready=false and separate serving and terminating conditions.' },
    ],
    references: [
      { title: 'Kubernetes documentation: Termination of Pods', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/', kind: 'official' },
      { title: 'Kubernetes documentation: Container Lifecycle Hooks', url: 'https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/', kind: 'official' },
      { title: 'Spring Boot reference: Graceful Shutdown', url: 'https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html', kind: 'official' },
    ],
    hints: ['Is SIGTERM sent before, during or after the preStop hook?', 'From which moment are the 45 seconds counted?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'infra-kubernetes-003',
    tags: ['requests-limits', 'cpu-throttling', 'qos-class', 'scheduling', 'oom'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What requests and limits do to a running container',
    prompt:
      'A Pod has a single container with the resources shown. It runs on a Linux node with default kubelet settings and no swap.\n\nWhich statements are correct? Select all that apply.',
    exhibits: [
      {
        id: 'resources',
        kind: 'code',
        language: 'yaml',
        code: code`
          containers:
            - name: app
              image: registry.example.internal/pricing/pricing-api:5.2.0
              resources:
                requests:
                  cpu: 250m
                  memory: 512Mi
                limits:
                  cpu: "1"
                  memory: 512Mi
        `,
      },
    ],
    options: [
      {
        id: 'qos',
        text: 'The QoS class of the Pod is `Burstable`.',
        rationale:
          'Correct. `Guaranteed` requires requests equal to limits for both CPU and memory in every container. The CPU request (250m) differs from the CPU limit (1), so the Pod is Burstable.',
      },
      {
        id: 'throttle',
        text: 'If the application tries to use 1.5 cores, it is throttled to its CPU limit rather than killed or restarted.',
        rationale:
          'Correct. A CPU limit is enforced as a CFS quota per period. A container that has used its quota is paused until the next period. CPU is a compressible resource; exceeding it never ends the container.',
      },
      {
        id: 'oom',
        text: 'If the container needs more than 512Mi, the kernel OOM killer ends its process and the kubelet restarts the container according to the restart policy.',
        rationale:
          'Correct. The status shows `OOMKilled`, and the restart follows the restart policy. Memory cannot be throttled. When the cgroup reaches its limit and nothing can be reclaimed, the kernel kills within that cgroup, and the container is restarted in place.',
      },
      {
        id: 'schedule-limit',
        text: 'The scheduler places the Pod only on a node that has at least one full CPU not yet requested by other Pods.',
        rationale:
          'The scheduler works with requests, not limits. The Pod fits on any node with 250m of CPU and 512Mi of memory unreserved. Limits can therefore be overcommitted on a node.',
      },
      {
        id: 'guaranteed-core',
        text: 'When all CPUs of the node are busy, the container is still entitled to one full core, because its CPU limit is 1.',
        rationale:
          'Under contention the container is entitled to a share in proportion to its request, 250m. The limit is a ceiling, not a reservation.',
      },
      {
        id: 'evict-cpu',
        text: 'If the container uses more than 250m of CPU for a sustained period, the kubelet evicts the Pod for exceeding its request.',
        rationale:
          'Using more CPU than requested is allowed up to the limit whenever the node has spare capacity. Node-pressure eviction concerns memory, disk and process IDs, never CPU.',
      },
    ],
    answer: ['qos', 'throttle', 'oom'],
    explanation:
      'Requests and limits answer different questions and are used by different components.\n\n- **Requests** are what the **scheduler** reserves: a Pod fits on a node if the sum of requests stays within the node\'s allocatable capacity. Actual usage plays no part. At run time the CPU request becomes a relative weight, which decides how CPU is divided when the node is contended. Requests also feed the ranking for node-pressure eviction.\n- **Limits** are **enforced by the kernel** through cgroups. For CPU the limit is a quota per scheduling period (by default 100 ms): once it is used up, the container\'s threads wait for the next period. This is throttling, and it shows up as latency, not as errors. For memory there is nothing to slow down, so reaching the limit ends in an OOM kill, visible as `OOMKilled` and exit code 137.\n\nThe **QoS class** follows from the two: `Guaranteed` when every container has CPU and memory limits equal to its requests, `BestEffort` when nothing is set, and `Burstable` otherwise. Here memory is fixed at 512Mi but CPU may burst from 250m to one core, which makes the Pod Burstable.',
    productionImplications:
      'CPU throttling is the quiet failure: a multithreaded service can use up a 100 ms quota in a small part of the period and then stall, so p99 latency degrades although average CPU usage looks low. Watch the throttled-periods metrics of the container, not only utilisation. For memory, setting the request equal to the limit avoids surprises: a container that relies on memory above its request is the first candidate for eviction when the node runs short. Requests that are too low cause overloaded nodes, because the scheduler believes there is room; requests that are too high waste capacity and block scheduling. For JVMs remember that the limit covers the whole process: heap, metaspace, thread stacks and direct buffers.',
    misconceptions: [
      {
        claim: 'The scheduler looks at how busy a node really is.',
        correction:
          'The default scheduler compares requests with allocatable capacity. A node can be "full" while idle, or overloaded while it still appears to have room.',
      },
      {
        claim: 'A container that reaches its CPU limit is restarted.',
        correction: 'It is throttled. Only memory limits, failed liveness or startup probes, and the process exiting lead to a restart.',
      },
      {
        claim: 'The limit is what the container is guaranteed to get.',
        correction: 'The request is the reservation. The limit is only the maximum, and limits may add up to more than the node has.',
      },
    ],
    modelAnswer:
      'Requests are for scheduling and limits are for enforcement. The scheduler reserves 250 millicores and 512 mebibytes for this Pod and ignores the limits and the real usage. At run time the CPU limit is a quota: if the application wants more than one core it is throttled, which costs latency but never kills it, and under contention it is only entitled to its request share. Memory cannot be throttled, so going beyond 512 mebibytes ends in an OOM kill and a restart of the container. Because the CPU request differs from the CPU limit, the Pod is Burstable, not Guaranteed. In practice I set the memory request equal to the limit, and I watch throttling metrics instead of average CPU.',
    followUps: [
      {
        prompt: 'A manifest sets only limits and no requests. What are the effective requests, and what is the QoS class?',
        difficulty: 'intermediate',
        keyPoints: [
          'When a limit is set without a request, the request defaults to the limit',
          'With CPU and memory limits on every container the Pod is therefore Guaranteed',
          'The scheduler reserves the full limit, which may be more than intended',
          'A LimitRange in the namespace can change the defaults',
        ],
      },
      {
        prompt: 'p99 latency of a JVM service doubled while its average CPU usage is 35% of the limit. How do you check whether CPU throttling is responsible, and what are the options?',
        difficulty: 'advanced',
        keyPoints: [
          'Look at throttled periods and throttled time for the container (cAdvisor metrics or cpu.stat in the cgroup)',
          'Many runnable threads (request threads, GC, JIT) can spend the quota early in each 100 ms period',
          'Options: raise or remove the CPU limit while keeping a realistic request, or reduce parallelism to match the limit',
          'The JVM derives its processor count, and with it GC and pool sizes, from the CPU limit; check it',
          'For latency-critical Pods, Guaranteed QoS with whole CPUs and the static CPU manager policy gives exclusive cores',
        ],
      },
    ],
    prerequisites: ['Pods and containers', 'cgroups at a conceptual level'],
    versions: [{ tech: 'Kubernetes', range: '1.25+', note: 'cgroup v2 is stable; the behaviour described is the same on cgroup v1.' }],
    references: [
      { title: 'Kubernetes documentation: Resource Management for Pods and Containers', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/', kind: 'official' },
      { title: 'Kubernetes documentation: Pod Quality of Service Classes', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/', kind: 'official' },
      { title: 'Kubernetes documentation: Node-pressure Eviction', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06', fingerprint: '9303d018fb3eb7eb', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Kubernetes documentation: resource management for pods and containers (cpu throttling, memory OOM kill, requests) and Pod Lifecycle (restartPolicy).' },
  },
])
