import { code, defineQuestions } from '@/content/define'

export default defineQuestions('infrastructure', 'kubernetes', [
  {
    id: 'infra-kubernetes-012',
    tags: ['diagnostics-reading', 'kubectl-describe', 'liveness-probe', 'startup-probe', 'oomkilled', 'sidecar', 'exit-codes'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'multi',
    title: 'Two restart reasons in one pod',
    prompt:
      'After a release, the on-call channel says "orders-api is being OOMKilled, give it more memory". It is 09:03:40 UTC. The pod has two containers: the Spring Boot `orders-api` and a `log-shipper` sidecar. The first exhibit is an excerpt of `kubectl describe pod`; the second is `kubectl logs --previous -c orders-api`.\n\nWhich statements does the evidence support? Select all that apply.',
    exhibits: [
      {
        id: 'describe',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl describe pod orders-api-6c8f9d7b5-q2x7m -n shop (excerpt)',
        code: code`
          Start Time:       Mon, 07 Dec 2026 08:50:31 +0000
          Status:           Running
          Containers:
            orders-api:
              Image:          registry.example.com/shop/orders-api:2.14.0
              State:          Running
                Started:      Mon, 07 Dec 2026 09:03:08 +0000
              Last State:     Terminated
                Reason:       Error
                Exit Code:    143
                Started:      Mon, 07 Dec 2026 08:59:14 +0000
                Finished:     Mon, 07 Dec 2026 08:59:47 +0000
              Ready:          False
              Restart Count:  6
              Limits:
                memory:  1536Mi
              Liveness:   http-get http://:8080/health/live delay=10s timeout=1s period=10s #success=1 #failure=3
              Readiness:  http-get http://:8080/health/ready delay=10s timeout=1s period=5s #success=1 #failure=3
            log-shipper:
              Image:          registry.example.com/platform/log-shipper:1.9.2
              State:          Running
                Started:      Mon, 07 Dec 2026 09:02:02 +0000
              Last State:     Terminated
                Reason:       OOMKilled
                Exit Code:    137
                Started:      Mon, 07 Dec 2026 09:00:25 +0000
                Finished:     Mon, 07 Dec 2026 09:01:51 +0000
              Ready:          True
              Restart Count:  4
              Limits:
                memory:  64Mi
          Events:
            Type     Reason     Age                   From     Message
            ----     ------     ----                  ----     -------
            Warning  Unhealthy  3m56s (x18 over 12m)  kubelet  Liveness probe failed: Get "http://10.244.1.37:8080/health/live": dial tcp 10.244.1.37:8080: connect: connection refused
            Normal   Killing    3m56s (x6 over 12m)   kubelet  Container orders-api failed liveness probe, will be restarted
            Normal   Started    32s (x7 over 12m)     kubelet  Started container orders-api
            Normal   Started    98s (x5 over 12m)     kubelet  Started container log-shipper
        `,
      },
      {
        id: 'previous-log',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl logs --previous -c orders-api (the run that ended at 08:59:47)',
        code: code`
          2026-12-07T08:59:14.820Z  INFO 1 --- [main] c.e.orders.OrdersApplication : Starting OrdersApplication v2.14.0 using Java 21.0.5
          2026-12-07T08:59:19.105Z  INFO 1 --- [main] com.zaxxer.hikari.HikariDataSource : HikariPool-1 - Start completed.
          2026-12-07T08:59:19.377Z  INFO 1 --- [main] o.f.core.internal.command.DbMigrate : Migrating schema "public" to version "42 - add order index"
          2026-12-07T08:59:41.902Z  INFO 1 --- [main] o.f.core.internal.command.DbMigrate : Successfully applied 1 migration to schema "public", now at version v42 (execution time 00:22.525s)
          2026-12-07T08:59:44.311Z  INFO 1 --- [ionShutdownHook] o.s.b.w.e.tomcat.GracefulShutdown : Commencing graceful shutdown. Waiting for active requests to complete
          2026-12-07T08:59:47.020Z  INFO 1 --- [ionShutdownHook] o.s.b.w.e.tomcat.GracefulShutdown : Graceful shutdown complete
        `,
      },
    ],
    options: [
      {
        id: 'liveness-kill',
        text: 'The restarts of `orders-api` are triggered by the kubelet, which kills the container when its liveness probe fails before the application has opened port 8080.',
        rationale:
          'Correct. The container is killed about 30 seconds after it starts, because the probe fails three times (`failure=3`, `period=10s`) while the application is still starting. The "Killing" event says "failed liveness probe, will be restarted"; the probe error is "connection refused"; the last run lasted 33 seconds (08:59:14 to 08:59:47), and the log shows it still starting (the pool, then a schema migration that had only just finished) when the shutdown hook ran at 08:59:44, three 10-second probe periods after the first probe.',
      },
      {
        id: 'sidecar-oom',
        text: 'The `log-shipper` sidecar is the container that was OOMKilled, with exit code 137 and a 64Mi limit, and its restarts do not restart `orders-api`.',
        rationale:
          'Correct. `OOMKilled` appears only in the `log-shipper` section. Restart counts are kept per container (4 for the sidecar, 6 for the app), and the pod itself has not been recreated: the start time is still 08:50:31.',
      },
      {
        id: 'startup-probe',
        text: 'A `startupProbe` that covers the real startup time stops the liveness probe from killing a slow start.',
        rationale:
          'Correct. Liveness and readiness checks are not run until the startup probe has succeeded. The application needs more than 33 seconds to open its port, because of the migration. A startup probe with, for example, `failureThreshold` times `periodSeconds` of several minutes allows that, while the liveness probe keeps its fast detection afterwards.',
      },
      {
        id: 'raise-app-memory',
        text: 'Raising the memory limit of `orders-api` above 1536Mi stops its restarts, because its last run ended when the heap grew past the container limit during startup.',
        rationale:
          'The reason of its last termination is `Error` and not `OOMKilled`, and no memory-related event or log line appears for it; the log shows a clean graceful shutdown. A larger limit changes nothing about the 33-second probe kill.',
      },
      {
        id: 'exit-143-oom',
        text: 'Exit code 143 on `orders-api` shows that the kernel OOM killer stopped the JVM after it exceeded its memory limit.',
        rationale:
          'Exit codes above 128 are 128 plus a signal number: 143 is SIGTERM (15), which the kubelet sends before it kills a container, and 137 is SIGKILL (9), which is what the kernel OOM killer sends. The sidecar has the 137.',
      },
      {
        id: 'pod-recreated',
        text: 'Each OOM kill of the sidecar makes the kubelet recreate the whole pod, which explains the restart count of `orders-api`.',
        rationale:
          'Containers are restarted individually in the same pod. The two restart counts differ (6 and 4), and the pod start time (08:50:31) is older than every container start.',
      },
    ],
    answer: ['liveness-kill', 'sidecar-oom', 'startup-probe'],
    explanation:
      'Read the termination data of each container separately. The pod-level summary in `kubectl get pods` just adds up restarts, and the on-call message mixed two different problems.\n\n**`orders-api`** has `Reason: Error`, `Exit Code: 143`, and a last run of 33 seconds. The events say why: the liveness probe failed ("connection refused", so nothing was listening on 8080 yet) and then `Killing ... failed liveness probe, will be restarted`. The probe starts after `delay=10s`, runs every 10 seconds and needs 3 failures, so the kubelet gives up about 30 to 40 seconds after the start. The previous log shows an application that spent about 22 seconds migrating the schema, finished that 27 seconds after start, and has not yet started Tomcat. The shutdown hook runs at 08:59:44 because the kubelet sent SIGTERM; 143 is SIGTERM, and the JVM exited cleanly. This is a **startup time versus probe budget** problem, probably caused by the new Flyway migration in this release.\n\n**`log-shipper`** has `Reason: OOMKilled`, `Exit Code: 137` and a 64Mi limit. The kernel killed it, and it runs for about 90 seconds each time. That is a real and separate problem, which does not restart the app container, although a sidecar that is down can affect log delivery.\n\nThe fixes differ. For the app, add a `startupProbe` that allows for the longest realistic startup (or move the long migration out of the start-up path into a Job or init container), and keep liveness fast. For the sidecar, find out why it needs more than 64Mi (buffer sizes, backlog) and raise the limit accordingly. Giving the application more memory would fix neither.',
    productionImplications:
      'When a pod restarts, look at the termination reason of each container, not at the pod summary: `OOMKilled` (kernel, exit 137), `Error` with 143 (the kubelet asked the process to stop, often after a failed liveness probe) and `Error` with 1 (the process failed by itself) have different causes and different remedies. A liveness probe should never be the only protection for a slow start, because killing the container restarts the same slow start and ends in `CrashLoopBackOff` with growing back-off delays. Keep migrations that can take minutes out of the application start, make probes measure what they should (the liveness endpoint should not depend on the database), and expose container restart reasons as a metric (`kube_pod_container_status_last_terminated_reason` in kube-state-metrics) so that alerts name the cause.',
    misconceptions: [
      {
        claim: 'A restart count above zero in a pod with an OOMKilled container means the application was OOMKilled.',
        correction:
          'Restart counts and termination reasons are per container. In a multi-container pod the OOM can belong to a sidecar, and the application can be restarted for an unrelated reason.',
      },
      {
        claim: 'Exit code 137 or 143 means a memory problem.',
        correction:
          '137 is SIGKILL and 143 is SIGTERM. Only the cause recorded as `OOMKilled` identifies the OOM killer; a SIGTERM comes from the kubelet, for example after a failed probe or on pod deletion.',
      },
    ],
    modelAnswer:
      'I look at each container separately. orders-api ended with Reason Error and exit code 143, which is SIGTERM, after running only 33 seconds; the events say the liveness probe failed with connection refused and the kubelet killed it, and the previous log shows that it had only just finished a 22-second schema migration, with Tomcat not yet up. So the probe budget of about 30 seconds is shorter than the startup. The OOMKilled is the log-shipper sidecar, 137, 64Mi limit, and it is a separate fix. I would add a startup probe that covers the real startup time, consider moving the migration out of the start-up path, and raise the sidecar limit after finding why it grows. More memory for orders-api would not help.',
    followUps: [
      {
        prompt: 'How would you size a `startupProbe` for this service, and what does it change for the other probes?',
        difficulty: 'intermediate',
        keyPoints: [
          'Maximum startup time is about `failureThreshold` times `periodSeconds`; choose it above the slowest observed startup with margin, for example 30 failures at a 10 second period',
          'While the startup probe has not succeeded, the liveness and readiness probes are not executed',
          'Once it succeeds, the liveness probe takes over with its normal, tighter thresholds',
        ],
      },
      {
        prompt: 'The sidecar is OOMKilled every 90 seconds. What do you check, and what is the effect on the application pod while it restarts?',
        difficulty: 'advanced',
        keyPoints: [
          'Its memory use against the 64Mi limit: buffer or batch settings, log backlog while the destination is slow, and whether the limit was ever sized',
          'While a container is not ready the whole Pod is not Ready, so the Service removes it from its endpoints; the application is unaffected otherwise',
          'Alert on restart reasons per container, and set requests equal to limits for predictable behaviour',
        ],
      },
    ],
    prerequisites: ['Container termination states and exit codes', 'Liveness, readiness and startup probes', 'Reading kubectl describe'],
    versions: [
      {
        tech: 'Kubernetes',
        range: '1.20+',
        note: 'Startup probes are stable since Kubernetes 1.20. From 1.29 a sidecar can be declared as an init container with `restartPolicy: Always`, which gives it its own lifecycle; here both are ordinary containers.',
      },
    ],
    references: [
      {
        title: 'Kubernetes documentation: Configure Liveness, Readiness and Startup Probes',
        url: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/',
        kind: 'official',
      },
      {
        title: 'Kubernetes documentation: Pod Lifecycle (container states and restarts)',
        url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/',
        kind: 'official',
      },
    ],
    hints: ['Find which container has `OOMKilled` and which has exit code 143.', 'Compare the run time of the last orders-api container with the probe settings.'],
    estimatedSeconds: 210,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'a86bd11ea8e456da', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Kubernetes documentation: liveness, readiness and startup probes, and Pod Lifecycle; exit codes and limits from the exhibit.' },
  },
])
