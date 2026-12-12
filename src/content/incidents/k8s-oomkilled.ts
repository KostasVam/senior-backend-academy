import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-k8s-oomkilled',
  title: 'Pods restart every few hours although the Java heap is never full',
  module: 'infrastructure',
  subtopic: 'kubernetes',
  difficulty: 'advanced',
  tags: ['kubernetes', 'oomkilled', 'memory-limits', 'jvm-native-memory', 'cgroups', 'container-sizing'],

  alert:
    '**Alertmanager, Tuesday 13:44 UTC:** containers of `statement-export` (namespace `billing`) have restarted 23 times in the last 24 hours across all 5 pods; `kube_pod_container_status_last_terminated_reason` is `OOMKilled`. Each restart aborts the export batches in flight on that pod. The export backlog is 1,900 statements and growing.',

  context: {
    summary:
      '`statement-export` renders monthly account statements as PDF for a billing provider (fictional) and uploads them to object storage. It is a Spring Boot 3 application on Java 21 (G1), running 5 pods on a shared Kubernetes cluster (nodes with 8 CPUs and 32 GB). Each pod has 2 CPUs and a 4Gi memory limit, with requests equal to limits. Rendering is done by a pool of worker threads; statement data is read from a PostgreSQL read replica. The service had run without restarts for months.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Back office and customer portal', pos: [0, 140] },
        { id: 'gw', kind: 'api-gateway', label: 'API gateway', pos: [200, 140] },
        { id: 'export', kind: 'service', label: 'statement-export (5 pods, 4Gi each)', instances: 5, pos: [420, 140] },
        { id: 'pg', kind: 'replica', label: 'ledger-db (read replica)', pos: [680, 60] },
        { id: 'store', kind: 'object-storage', label: 'Object storage (statements)', pos: [680, 220] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, kube-state-metrics', pos: [420, 290] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
        { id: 'e2', from: 'gw', to: 'export', kind: 'sync', label: 'POST /exports' },
        { id: 'e3', from: 'export', to: 'pg', kind: 'sync', label: 'JDBC' },
        { id: 'e4', from: 'export', to: 'store', kind: 'sync', label: 'HTTPS uploads' },
        { id: 'e5', from: 'mon', to: 'export', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: 'Mon 14:30', text: 'statement-export 5.2.0 deployed (rolling). No alerts.' },
    { at: 'Mon 18:22', text: 'First container restart (pod m2xkp). Four more pods follow during the evening. Nobody is paged; the restart alert needs 23 restarts in 24 hours.' },
    { at: 'Tue 09:10', text: 'Support reports statements arriving late. A developer checks the heap dashboard, sees 25 to 65% usage, and concludes that memory is fine.' },
    { at: 'Tue 13:41', text: 'Pod m2xkp restarts for the fifth time.' },
    { at: 'Tue 13:44', text: 'Restart alert fires at 23 restarts. On-call engineer paged.' },
  ],

  evidence: [
    {
      category: 'resources',
      caption: 'Output of `kubectl describe pod` for one of the five pods at 13:44:39 (excerpt; environment and volumes omitted). Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'describe-pod',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl describe pod statement-export-7b6d9c5f48-m2xkp -n billing',
        code: code`
          Name:             statement-export-7b6d9c5f48-m2xkp
          Namespace:        billing
          Priority:         0
          Service Account:  statement-export
          Node:             node-b-07/10.12.4.87
          Start Time:       Mon, 16 Nov 2026 14:31:18 +0000
          Labels:           app=statement-export
                            pod-template-hash=7b6d9c5f48
          Status:           Running
          Controlled By:    ReplicaSet/statement-export-7b6d9c5f48
          Containers:
            app:
              Image:          registry.example/billing/statement-export:5.2.0
              Port:           8080/TCP
              State:          Running
                Started:      Tue, 17 Nov 2026 13:41:52 +0000
              Last State:     Terminated
                Reason:       OOMKilled
                Exit Code:    137
                Started:      Tue, 17 Nov 2026 09:58:07 +0000
                Finished:     Tue, 17 Nov 2026 13:41:50 +0000
              Ready:          True
              Restart Count:  5
              Limits:
                cpu:     2
                memory:  4Gi
              Requests:
                cpu:      2
                memory:   4Gi
              Liveness:   http-get http://:8080/actuator/health/liveness delay=60s timeout=2s period=10s #success=1 #failure=3
              ...
          QoS Class:                   Guaranteed
          Events:
            Type    Reason   Age                  From     Message
            ----    ------   ----                 ----     -------
            Normal  Pulled   2m47s (x6 over 23h)  kubelet  Container image "registry.example/billing/statement-export:5.2.0" already present on machine
            Normal  Created  2m47s (x6 over 23h)  kubelet  Created container app
            Normal  Started  2m47s (x6 over 23h)  kubelet  Started container app
        `,
      },
    },
    {
      category: 'logs',
      caption: 'End of the log of the previous container of the same pod, a search of that log, and the heap dump directory. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'previous-log',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl logs --previous (pod m2xkp)',
        code: code`
          $ kubectl logs statement-export-7b6d9c5f48-m2xkp -n billing -c app --previous --tail=6
          13:41:47.902 INFO  [export-worker-17] c.l.export.render.StatementRenderer : rendered statement account=ACC-00418827 period=2026-10 pages=14 in 412 ms
          13:41:48.377 INFO  [export-worker-3] c.l.export.store.ObjectStoreUploader : uploaded statements/2026-10/ACC-00418827.pdf (184 kB) in 96 ms
          13:41:48.951 INFO  [export-worker-22] c.l.export.render.StatementRenderer : rendered statement account=ACC-00731194 period=2026-10 pages=9 in 287 ms
          13:41:49.240 INFO  [export-worker-22] c.l.export.store.ObjectStoreUploader : uploaded statements/2026-10/ACC-00731194.pdf (121 kB) in 88 ms
          13:41:49.633 INFO  [export-worker-8] c.l.export.render.StatementRenderer : rendered statement account=ACC-00256310 period=2026-10 pages=31 in 803 ms
          13:41:49.981 INFO  [http-nio-8080-exec-14] c.l.export.api.ExportController : POST /exports accepted batch=b-7f2c1 (240 statements)

          $ kubectl logs statement-export-7b6d9c5f48-m2xkp -n billing -c app --previous | grep -c -E "OutOfMemoryError|Exception"
          0

          $ kubectl exec statement-export-7b6d9c5f48-m2xkp -n billing -c app -- ls -A /dumps
          $
        `,
      },
    },
    {
      category: 'resources',
      caption: 'Memory of the previous container of pod m2xkp over its whole life, 09:58 to 13:41: cgroup working set, the limit, and JVM heap metrics. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'memory-series',
        kind: 'series',
        title: 'Container memory and JVM heap (pod m2xkp)',
        xLabel: 'minutes after container start (09:58)',
        unit: 'MiB',
        series: [
          {
            name: 'container_memory_working_set_bytes',
            points: [[1, 3790], [10, 3949], [30, 3999], [60, 4038], [90, 4059], [120, 4071], [150, 4080], [180, 4086], [215, 4091], [223, 4096]],
          },
          { name: 'Memory limit', points: [[0, 4096], [223, 4096]] },
          {
            name: 'JVM heap used',
            points: [
              [1, 610], [10, 1480], [30, 2210], [45, 960], [60, 1850], [90, 2290], [105, 1010], [120, 1620], [150, 2260],
              [165, 940], [180, 1930], [200, 2302], [215, 1150], [223, 1980],
            ],
          },
          { name: 'JVM heap maximum', points: [[0, 3584], [223, 3584]] },
        ],
        markers: [{ x: 223, label: 'container killed 13:41:50' }],
      },
    },
    {
      category: 'logs',
      caption: 'Kernel log of node-b-07 around 13:41:50. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'node-dmesg',
        kind: 'code',
        language: 'plaintext',
        title: 'dmesg -T on node-b-07',
        code: code`
          [Tue Nov 17 13:41:50 2026] java invoked oom-killer: gfp_mask=0xcc0(GFP_KERNEL), order=0, oom_score_adj=-997
          [Tue Nov 17 13:41:50 2026] memory: usage 4194304kB, limit 4194304kB, failcnt 2391
          [Tue Nov 17 13:41:50 2026] oom-kill:constraint=CONSTRAINT_MEMCG,nodemask=(null),cpuset=cri-containerd-5d1c0e9a41f7.scope,mems_allowed=0,oom_memcg=/kubepods.slice/kubepods-pod41c7e2b0_9a3d_4f6e_b1c2_7d50e8a9f311.slice,task_memcg=/kubepods.slice/kubepods-pod41c7e2b0_9a3d_4f6e_b1c2_7d50e8a9f311.slice/cri-containerd-5d1c0e9a41f7.scope,task=java,pid=1880342,uid=1000
          [Tue Nov 17 13:41:50 2026] Memory cgroup out of memory: Killed process 1880342 (java) total-vm:9412096kB, anon-rss:4169216kB, file-rss:15104kB, shmem-rss:0kB, UID:1000 pgtables:8580kB oom_score_adj:-997
        `,
      },
    },
    {
      category: 'resources',
      caption: 'Committed memory by Native Memory Tracking category (`jcmd 1 VM.native_memory summary scale=MB`) on pod m2xkp at two moments, and a saved summary from the previous release. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'nmt-summary',
        kind: 'table',
        title: 'Native Memory Tracking, committed MB by category',
        columns: ['Category', '5.2.0, 10 min after start', '5.2.0, 3 h 35 min after start (13:33)', '5.1.4, after 11 days (30 October)'],
        rows: [
          ['Java Heap', '3,584', '3,584', '3,584'],
          ['Class', 16, 19, 18],
          ['Metaspace', 88, 104, 99],
          ['Thread (number of threads)', '20 (236)', '31 (371)', '22 (248)'],
          ['Code', 36, 84, 96],
          ['GC', 116, 121, 121],
          ['GCCardSet', 3, 7, 7],
          ['Compiler', 2, 3, 2],
          ['Internal', 2, 3, 3],
          ['Other (includes direct byte buffers)', 14, 44, 9],
          ['Symbol', 20, 23, 22],
          ['Native Memory Tracking', 6, 9, 8],
          ['Shared class space', 13, 13, 13],
          ['Remaining categories', 2, 3, 3],
          ['Total committed', '3,922', '4,048', '4,007'],
          ['Total without Java Heap', 338, 464, 423],
          ['Process resident set size (from /proc/1/status)', '3,941', '4,083', '4,046'],
          ['Container working set', '3,949', '4,091', '4,054'],
          ['Container memory limit', '4,096', '4,096', '4,096'],
        ],
      },
    },
    {
      category: 'config',
      caption: 'The Deployment manifest. The resources and JVM options were last changed in March. Exhibit label: illustrative.',
      exhibit: {
        id: 'deployment-yaml',
        kind: 'code',
        language: 'yaml',
        title: 'deployment.yaml (excerpt)',
        code: code`
          apiVersion: apps/v1
          kind: Deployment
          metadata:
            name: statement-export
            namespace: billing
          spec:
            replicas: 5
            template:
              spec:
                containers:
                  - name: app
                    image: registry.example/billing/statement-export:5.2.0
                    resources:
                      requests:
                        cpu: "2"
                        memory: 4Gi
                      limits:
                        cpu: "2"
                        memory: 4Gi
                    env:
                      - name: JAVA_TOOL_OPTIONS
                        value: >-
                          -Xms3584m -Xmx3584m -XX:+UseG1GC -XX:+AlwaysPreTouch
                          -XX:NativeMemoryTracking=summary
                          -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps
                          -Xlog:gc:file=/var/log/app/gc.log
                    volumeMounts:
                      - name: dumps
                        mountPath: /dumps
                volumes:
                  - name: dumps
                    emptyDir: {}
        `,
      },
    },
    {
      category: 'logs',
      caption: 'GC log of the previous container of pod m2xkp (first column: seconds since JVM start at 09:58:07). Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'gc-log',
        kind: 'code',
        language: 'plaintext',
        title: 'gc.log (-Xlog:gc), pod m2xkp, 09:58 to 13:41',
        code: code`
          [0.006s][info][gc] Using G1
          ...
          [3541.208s][info][gc] GC(212) Pause Young (Normal) (G1 Evacuation Pause) 2274M->921M(3584M) 12.411ms
          [3557.930s][info][gc] GC(213) Pause Young (Normal) (G1 Evacuation Pause) 2281M->926M(3584M) 11.962ms
          ...
          [7204.933s][info][gc] GC(431) Pause Young (Normal) (G1 Evacuation Pause) 2291M->934M(3584M) 11.870ms
          ...
          [13380.112s][info][gc] GC(803) Pause Young (Normal) (G1 Evacuation Pause) 2302M->929M(3584M) 12.093ms
          [13397.006s][info][gc] GC(804) Pause Young (Normal) (G1 Evacuation Pause) 2288M->925M(3584M) 11.654ms
          [13413.771s][info][gc] GC(805) Pause Young (Normal) (G1 Evacuation Pause) 2296M->931M(3584M) 12.207ms

          $ grep -c "Pause Full" gc.log
          0
        `,
      },
    },
    {
      category: 'resources',
      caption: 'Restarts of all statement-export pods since the deployment on Monday 14:30. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'restart-table',
        kind: 'table',
        title: 'statement-export: container restarts by pod',
        columns: ['Pod', 'Node', 'Restarts', 'Last termination', 'Lifetime of that container', 'Highest heap used in that lifetime'],
        rows: [
          ['statement-export-7b6d9c5f48-m2xkp', 'node-b-07', 5, 'Tue 13:41:50, OOMKilled, exit 137', '3 h 43 min', '2,302 MiB (64% of maximum)'],
          ['statement-export-7b6d9c5f48-9tq4c', 'node-b-02', 5, 'Tue 12:58:14, OOMKilled, exit 137', '3 h 39 min', '2,311 MiB (64%)'],
          ['statement-export-7b6d9c5f48-hv7zd', 'node-c-11', 4, 'Tue 11:20:41, OOMKilled, exit 137', '4 h 02 min', '2,296 MiB (64%)'],
          ['statement-export-7b6d9c5f48-w5n2r', 'node-a-04', 5, 'Tue 13:07:33, OOMKilled, exit 137', '3 h 51 min', '2,318 MiB (65%)'],
          ['statement-export-7b6d9c5f48-c8kfl', 'node-c-03', 4, 'Tue 10:44:02, OOMKilled, exit 137', '3 h 47 min', '2,289 MiB (64%)'],
        ],
        caption: 'Containers started on Monday evening lived 4 to 6 hours. No other workload on these nodes was OOM-killed or evicted in the period.',
      },
    },
    {
      category: 'resources',
      caption: 'State of node-b-07 at 13:43, and a cluster-wide search for evictions. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'node-status',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl describe node node-b-07 (excerpt), kubectl top node',
        code: code`
          Conditions:
            Type             Status  LastHeartbeatTime                 LastTransitionTime                Reason                       Message
            ----             ------  -----------------                 ------------------                ------                       -------
            MemoryPressure   False   Tue, 17 Nov 2026 13:43:12 +0000   Thu, 12 Nov 2026 09:26:40 +0000   KubeletHasSufficientMemory   kubelet has sufficient memory available
            DiskPressure     False   Tue, 17 Nov 2026 13:43:12 +0000   Thu, 12 Nov 2026 09:26:40 +0000   KubeletHasNoDiskPressure     kubelet has no disk pressure
            PIDPressure      False   Tue, 17 Nov 2026 13:43:12 +0000   Thu, 12 Nov 2026 09:26:40 +0000   KubeletHasSufficientPID      kubelet has sufficient PID available
            Ready            True    Tue, 17 Nov 2026 13:43:12 +0000   Thu, 12 Nov 2026 09:26:51 +0000   KubeletReady                 kubelet is posting ready status
          Capacity:
            cpu:     8
            memory:  32780140Ki
          Allocatable:
            cpu:     7910m
            memory:  31731564Ki
          Allocated resources:
            (Total limits may be over 100 percent, i.e., overcommitted.)
            Resource           Requests       Limits
            --------           --------       ------
            cpu                5350m (67%)    7 (88%)
            memory             22272Mi (71%)  26Gi (85%)

          $ kubectl top node node-b-07
          NAME        CPU(cores)   CPU%   MEMORY(bytes)   MEMORY%
          node-b-07   3120m        39%    17946Mi         57%

          $ kubectl get events -A --field-selector reason=Evicted
          No resources found
        `,
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments and platform changes in the last four weeks. Exhibit label: illustrative.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          { at: 'Mon 19 Oct 10:00', service: 'statement-export', version: '5.1.4', summary: 'Fix page numbering in multi-currency statements' },
          { at: 'Thu 12 Nov 09:00', service: 'cluster node pools a, b, c', version: 'node image 2026.11', summary: 'Rolling node image update (kernel security patch)' },
          { at: 'Mon 16 Nov 14:30', service: 'statement-export', version: '5.2.0', summary: 'Uploads moved to the asynchronous, Netty-based object-store client; parallel uploads raised from 8 to 64' },
          { at: 'Tue 17 Nov 08:15', service: 'ledger-api', version: '3.8.0', summary: 'New endpoint for account closure' },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'cgroup v2 files of the pod-level cgroup of pod m2xkp, read on node-b-07 at 13:44:39 through a node debug pod. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'cgroup-files',
        kind: 'code',
        language: 'plaintext',
        title: 'Pod cgroup of statement-export-7b6d9c5f48-m2xkp on node-b-07',
        code: code`
          $ kubectl debug node/node-b-07 -it --image=busybox -- chroot /host sh
          # cd /sys/fs/cgroup/kubepods.slice/kubepods-pod41c7e2b0_9a3d_4f6e_b1c2_7d50e8a9f311.slice
          # cat memory.max
          4294967296
          # cat memory.current
          4029677568
          # cat memory.events
          low 0
          high 0
          max 2391
          oom 5
          oom_kill 5
          oom_group_kill 0
          # grep -E '^(anon|file|inactive_file|active_file) ' memory.stat
          anon 3981443072
          file 38797312
          inactive_file 22020096
          active_file 16777216
        `,
      },
    },
    {
      category: 'logs',
      caption: 'Anomaly notification from the APM tool, posted to #billing-alerts at 13:33 and not paged. Exhibit label: synthetic but consistent.',
      exhibit: {
        id: 'apm-leak-alert',
        kind: 'logs',
        source: 'application',
        title: 'APM anomaly detection: statement-export',
        entries: [
          {
            at: '13:33:00',
            service: 'apm-anomaly-detection',
            level: 'WARN',
            message: 'Possible memory leak in JVM service statement-export (pod statement-export-7b6d9c5f48-m2xkp)',
            attrs: { rule: 'memory-growth-monotonic', window: '3h25m' },
            detail: [
              'Memory usage rose for 205 minutes without returning to its baseline: 3,949 MiB at 10:08, 4,091 MiB at 13:33, +142 MiB (+3.6%).',
              'Metric: container_memory_working_set_bytes{container="app"}',
              'Suggested action: capture a heap dump and inspect the largest retained objects.',
            ].join('\n'),
          },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'A reproduction on a laptop: Temurin 21 in Docker with a 256 MiB memory limit, once growing direct buffers past the limit and once filling the heap, then the default direct-memory cap per collector. Run on 2026-12-12 with Docker 29.8.2 (cgroup v1 host). Exhibit label: observed; commands lightly edited (host directory shortened to <dir>, --add-exports option omitted), output verbatim.',
      exhibit: {
        id: 'docker-repro',
        kind: 'code',
        language: 'plaintext',
        title: 'docker run with --memory=256m and --memory=1g, eclipse-temurin:21-jdk (21.0.13.1+2)',
        code: code`
          $ docker run --name p7b-oom-direct2 --memory=256m --memory-swap=256m -v <dir>:/w eclipse-temurin:21-jdk java -Xms64m -Xmx64m -XX:MaxDirectMemorySize=1g /w/NativeHog.java direct
          maxHeap=61 MiB
          direct allocated 64 MiB
          direct allocated 128 MiB
          direct allocated 192 MiB
          exit status of docker run: 137
          $ docker inspect p7b-oom-direct2 --format "ExitCode={{.State.ExitCode}} OOMKilled={{.State.OOMKilled}}"
          ExitCode=137 OOMKilled=true

          $ docker run --name p7b-oom-heap3 --memory=256m --memory-swap=256m -v <dir>:/w eclipse-temurin:21-jdk java -Xms64m -Xmx64m /w/NativeHog.java heap 2>&1 | head -2
          maxHeap=61 MiB
          Exception in thread "main" java.lang.OutOfMemoryError: Java heap space
          $ docker inspect p7b-oom-heap3 --format "ExitCode={{.State.ExitCode}} OOMKilled={{.State.OOMKilled}}"
          ExitCode=1 OOMKilled=false

          $ docker run --name p7b-oom-cap --memory=1g -v <dir>:/w eclipse-temurin:21-jdk java -XX:+UseSerialGC -Xmx384m /w/DirectDefault.java
          Runtime.maxMemory=371 MiB
          VM.maxDirectMemory=371 MiB
          $ docker run --name p7b-oom-cap --memory=1g -v <dir>:/w eclipse-temurin:21-jdk java -XX:+UseG1GC -Xmx384m /w/DirectDefault.java
          Runtime.maxMemory=384 MiB
          VM.maxDirectMemory=384 MiB
          $ docker run --name p7b-oom-cap --memory=1g -v <dir>:/w eclipse-temurin:21-jdk java -XX:+UseParallelGC -Xmx384m /w/DirectDefault.java
          Runtime.maxMemory=341 MiB
          VM.maxDirectMemory=341 MiB
        `,
      },
    },
    {
      category: 'resources',
      caption: 'Container working set of the replacement for pod m2xkp after the rollout of 5Gi requests and limits, with the new limit. Exhibit label: derived from the incident model.',
      exhibit: {
        id: 'after-raise-limit',
        kind: 'series',
        title: 'Container memory after the limit change (pod m2xkp)',
        xLabel: 'hours after container start',
        unit: 'MiB',
        measure: 'gauge',
        description:
          'container_memory_working_set_bytes of the app container and its memory limit, in MiB. kube_pod_container_status_restarts_total did not increase for any of the five pods in the 12 hours shown.',
        series: [
          { name: 'container_memory_working_set_bytes', points: [[0.5, 3999], [1, 4038], [2, 4071], [4, 4094], [6, 4102], [8, 4105], [12, 4107]] },
          { name: 'Memory limit', points: [[0, 5120], [12, 5120]] },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'Container working set and GC statistics of pod m2xkp after the rollout of -Xms2560m -Xmx2560m with the 4Gi limit unchanged. Exhibit label: derived from the incident model.',
      exhibit: {
        id: 'after-lower-heap',
        kind: 'table',
        title: 'statement-export with a 2,560 MiB heap (pod m2xkp)',
        columns: ['Time after start', 'Working set (MiB)', 'Memory limit (MiB)', 'Heap after young GC', 'Interval between young GCs', 'Young GC pause', 'Restarts (all pods)'],
        rows: [
          ['1 h', '2,979', '4,096', 'about 930 MiB', '14.6 s', '12 ms', 0],
          ['4 h', '3,035', '4,096', 'about 930 MiB', '14.6 s', '12 ms', 0],
          ['12 h', '3,048', '4,096', 'about 930 MiB', '14.6 s', '12 ms', 0],
        ],
        caption: 'Before the change young collections ran every 16.7 s at the same pause time.',
      },
    },
    {
      category: 'resources',
      caption: 'Container working set of pod m2xkp after the rollback to 5.1.4, with the limit. Exhibit label: derived from the incident model.',
      exhibit: {
        id: 'after-rollback',
        kind: 'series',
        title: 'Container memory after the rollback (pod m2xkp)',
        xLabel: 'hours after container start',
        unit: 'MiB',
        measure: 'gauge',
        description:
          'container_memory_working_set_bytes of the app container and its memory limit, in MiB. No container restarts in the 12 hours shown.',
        series: [
          { name: 'container_memory_working_set_bytes', points: [[0.5, 3991], [1, 4021], [2, 4041], [4, 4050], [6, 4052], [8, 4053], [12, 4054]] },
          { name: 'Memory limit', points: [[0, 4096], [12, 4096]] },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'Pods of statement-export 30 minutes after the rollout of -Xmx3840m began, and the last state of one of them. Exhibit label: derived from the incident model.',
      exhibit: {
        id: 'after-raise-xmx',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl get pods, kubectl describe pod (excerpt)',
        code: code`
          $ kubectl get pods -n billing -l app=statement-export
          NAME                                READY   STATUS             RESTARTS        AGE
          statement-export-5f8c6b7d94-4kq2m   0/1     CrashLoopBackOff   6 (108s ago)    30m
          statement-export-5f8c6b7d94-b7xwd   0/1     CrashLoopBackOff   6 (36s ago)     29m
          statement-export-5f8c6b7d94-n9c5t   1/1     Running            5 (5m54s ago)   28m
          statement-export-5f8c6b7d94-r2hvl   1/1     Running            5 (4m42s ago)   26m
          statement-export-5f8c6b7d94-z6pfj   0/1     Running            5 (3m30s ago)   25m

          $ kubectl describe pod statement-export-5f8c6b7d94-4kq2m -n billing | grep -A4 'Last State'
              Last State:     Terminated
                Reason:       OOMKilled
                Exit Code:    137
                Started:      Tue, 17 Nov 2026 14:32:43 +0000
                Finished:     Tue, 17 Nov 2026 14:36:33 +0000
        `,
      },
    },
  ],

  initialEvidence: ['describe-pod', 'previous-log'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'memory-graph',
      label: 'Plot container memory against its limit, together with the JVM heap metrics',
      costMinutes: 3,
      kind: 'metrics',
      reveals: ['memory-series'],
      value: 'key',
      rationale: 'Puts the two views of memory side by side. The heap oscillates between 0.9 and 2.3 GiB under a maximum of 3,584 MiB, while the container sits above 3,900 MiB from its tenth minute and creeps to exactly 4,096 MiB. The thing that fills up is not the thing the heap dashboard measures.',
    },
    {
      id: 'node-dmesg',
      label: 'Read the kernel log on the node at the time of the last kill',
      costMinutes: 5,
      kind: 'logs',
      reveals: ['node-dmesg'],
      value: 'key',
      rationale: 'Shows who killed the process and under which constraint: the kernel, for the pod\'s own memory cgroup (`CONSTRAINT_MEMCG`), at usage equal to the 4,194,304 kB limit. Nearly all of it is anonymous memory of the `java` process, with 15 MB of file-backed pages. That rules out node-level memory shortage and page cache in one step.',
    },
    {
      id: 'deployment',
      label: 'Read the Deployment manifest: resources and JVM options',
      costMinutes: 3,
      kind: 'config',
      reveals: ['deployment-yaml'],
      value: 'key',
      rationale: 'The arithmetic is in the manifest: a 4,096 MiB limit and a 3,584 MiB heap that is touched completely at startup (`AlwaysPreTouch`) leave 512 MiB for everything else the JVM needs, and none of the non-heap pools is capped.',
    },
    {
      id: 'nmt',
      label: 'Take a Native Memory Tracking summary on a running pod and compare it with the saved baseline',
      costMinutes: 5,
      kind: 'other',
      reveals: ['nmt-summary'],
      value: 'key',
      rationale: 'Breaks the non-heap memory down by owner and shows where the growth is: all non-heap memory together is 464 MB after three and a half hours and still rising, and most of the growth since the tenth minute is in code cache, direct buffers, metaspace and thread stacks. The baseline shows that the previous release settled at 423 MB, 42 MiB below the limit.',
    },
    {
      id: 'deploys',
      label: 'Review recent deployments and platform changes',
      costMinutes: 2,
      kind: 'deploys',
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale: 'The restarts began four hours after 5.2.0, which changed how uploads use threads and buffers. Worth two minutes, with the caution that the release changed no memory setting.',
    },
    {
      id: 'gc-log',
      label: 'Check the GC log of the killed container for heap pressure',
      costMinutes: 4,
      kind: 'logs',
      reveals: ['gc-log'],
      value: 'supporting',
      rationale: 'A fast way to close the heap question: every young collection returns to about 930 MB, pauses are 12 ms, and there is no Full GC in the whole log. The heap was healthy until the last second.',
    },
    {
      id: 'restarts',
      label: 'Compare restarts across all pods and nodes',
      costMinutes: 3,
      kind: 'metrics',
      reveals: ['restart-table'],
      value: 'supporting',
      rationale: 'All five pods, on five different nodes, die after similar lifetimes with the heap at most 65% full. A problem that follows the workload across nodes belongs to the workload.',
    },
    {
      id: 'node-status',
      label: 'Check the node for memory pressure and noisy neighbours',
      costMinutes: 5,
      kind: 'metrics',
      reveals: ['node-status'],
      value: 'low',
      rationale: 'The node is at 57% memory, reports no pressure, and nothing was evicted. A Guaranteed pod killed inside its own cgroup is not a victim of its neighbours; the kernel log already says so.',
    },
    {
      id: 'heap-dump',
      label: 'Take a heap dump of a running pod and analyse it for a leak',
      costMinutes: 12,
      kind: 'other',
      reveals: [],
      value: 'misleading',
      rationale: 'The dump stops the JVM for many seconds and shows about 0.9 GiB of ordinary live objects. Nothing in the evidence points into the heap: no OutOfMemoryError, no automatic heap dump, and the kill came from outside the JVM. It is the most expensive way to learn nothing.',
    },
    {
      id: 'raise-xmx',
      label: 'Raise -Xmx on one pod and see whether it survives longer',
      costMinutes: 8,
      kind: 'config',
      reveals: [],
      value: 'misleading',
      rationale: '"Out of memory, so give Java more memory" is the reflex, and here it is backwards. The canary with a 3,840 MiB heap is killed within minutes of starting, because the heap now takes even more of the same 4,096 MiB.',
    },
    {
      id: 'cgroup-files',
      label: 'Read the memory files of the pod cgroup on the node (memory.max, memory.events, memory.stat)',
      costMinutes: 4,
      kind: 'limits',
      reveals: ['cgroup-files'],
      value: 'supporting',
      substitutes: 'node-dmesg',
      rationale: 'Another route to what the kernel log says. `memory.max` is the 4Gi limit in bytes, `memory.events` counts five `oom_kill` events in this pod cgroup, the same as the restart count, and `memory.stat` shows that the memory of the current replacement container is almost all anonymous rather than page cache. The pod-level cgroup outlives container restarts, so the `memory.events` counters cover all five kills; `memory.current` and `memory.stat` describe only the container running now.',
    },
    {
      id: 'apm-alert',
      label: 'Open the APM anomaly notification about a possible memory leak',
      costMinutes: 2,
      kind: 'metrics',
      reveals: ['apm-leak-alert'],
      value: 'low',
      rationale: 'It looks like a lead and points the wrong way. The rule watches container working set, which includes the pre-touched heap and all native memory, and its suggested heap dump would examine the one part of the process that is not growing. The growth figure it quotes is already on the memory graph.',
    },
    {
      id: 'local-repro',
      label: 'Reproduce a container memory kill locally with Docker and a small Java program',
      costMinutes: 10,
      kind: 'other',
      reveals: ['docker-repro'],
      value: 'low',
      rationale: 'Instructive and real: native growth past `--memory` ends in exit code 137 and `OOMKilled=true` with no Java error, while heap exhaustion ends in `OutOfMemoryError` and exit code 1. It proves the general mechanism, which the kernel log already proves for this pod, and costs a third of the budget during an outage.',
    },
  ],

  hypotheses: [
    {
      id: 'no-headroom',
      statement:
        'The memory limit leaves only 512 MiB above a fully touched 3,584 MiB heap; the JVM needs more than that outside the heap, so the process reaches the cgroup limit and the kernel kills it.',
      verdict: 'root',
      why: 'The limit was derived from the heap alone. Metaspace, code cache, GC data structures, thread stacks, direct buffers and allocator overhead add up to 464 MB of tracked memory plus 35 MB untracked at 13:33 and keep growing; the kernel log shows usage equal to the limit with 4.17 GB of anonymous memory in `java`. The heap never exceeded 65%, which is why the JVM saw no reason to throw an OutOfMemoryError.',
    },
    {
      id: 'release-native',
      statement: 'Release 5.2.0 uses more native memory: direct buffers for the Netty-based client and about 120 more threads.',
      verdict: 'contributing',
      why: 'True, and it is the trigger. Compared with 5.1.4 the direct buffers ("Other") went from 9 to 44 MB and the thread count from 248 to 371. But 5.1.4 was already running 42 MiB below the limit. A sizing that cannot absorb 50 MB of legitimate growth was going to fail on the next library upgrade, traffic peak or JDK update.',
    },
    {
      id: 'heap-leak',
      statement: 'There is a memory leak in the Java heap.',
      verdict: 'wrong',
      why: 'The heap returns to about 930 MB after every collection for the whole life of the container and there is no Full GC. A heap leak ends with the JVM throwing `OutOfMemoryError: Java heap space` and writing a dump; here the log has no error, `/dumps` is empty, and the process was killed by signal (exit code 137).',
    },
    {
      id: 'noisy-neighbour',
      statement: 'The node runs short of memory because of other workloads, and the pod is the victim.',
      verdict: 'wrong',
      why: 'The kernel log says `constraint=CONSTRAINT_MEMCG` with the pod\'s own cgroup as `oom_memcg`: the pod exceeded its own limit. The node reports `MemoryPressure False` at 57% usage, nothing was evicted, and the same thing happens on five different nodes. Node-level shortage would show evictions or a global OOM, and a Guaranteed pod would be among the last to go.',
    },
    {
      id: 'page-cache',
      statement: 'Page cache from writing temporary PDF files is being counted against the container limit.',
      verdict: 'wrong',
      why: 'The kill report shows `file-rss:15104kB` against `anon-rss:4169216kB`. Clean page cache is reclaimable and is reclaimed before the kernel resorts to the OOM killer; anonymous memory without swap is not. More than 99% of what the kernel found was anonymous memory of the Java process.',
    },
    {
      id: 'not-container-aware',
      statement: 'The JVM ignores the container limit and sizes itself from the 32 GB of the node.',
      verdict: 'wrong',
      why: 'The heap is set explicitly to 3,584 MiB and the GC log confirms that capacity. Java 21 reads cgroup limits in any case. The JVM respected the heap setting exactly; the setting itself leaves too little room for the rest of the process.',
    },
  ],

  mitigations: [
    {
      id: 'raise-limit',
      text: 'Raise the memory request and limit to 5Gi, leaving the heap at 3,584 MiB',
      effect: 'resolves',
      why: 'Gives the non-heap memory 1,536 MiB instead of 512. The nodes have room (71% of allocatable memory requested on node-b-07), and with requests equal to limits the pods stay Guaranteed. One rolling update, no behavioural change in the JVM.',
      consequence:
        'The rolling update replaces the five pods with 5Gi requests and limits; they keep the Guaranteed QoS class and fit on their nodes (node-b-07 goes from 71% to 75% of allocatable memory requested). Working set follows the same curve as before, passes 4,096 MiB after about four hours and levels off at about 4,107 MiB, roughly 1,000 MiB below the new limit. No container restarts in the following 12 hours, and the export backlog starts to drain.',
      evidence: ['after-raise-limit'],
    },
    {
      id: 'lower-heap',
      text: 'Lower the heap to -Xms2560m -Xmx2560m and keep the 4Gi limit',
      effect: 'resolves',
      why: 'The live set is about 0.9 GiB and the heap peaks at 2.3 GiB only because G1 lets the young generation grow. With 2,560 MiB the JVM collects somewhat more often and the container gains 1 GiB of headroom without asking the cluster for anything.',
      consequence:
        'The rolling update restarts the pods with a 2,560 MiB heap. Working set levels off at about 3,048 MiB, some 1,050 MiB below the unchanged 4Gi limit. Young collections run every 14.6 s instead of every 16.7 s, with the same 12 ms pauses and the same heap after collection. No container restarts in the following 12 hours.',
      evidence: ['after-lower-heap'],
    },
    {
      id: 'rollback',
      text: 'Roll back to 5.1.4',
      effect: 'reduces',
      why: 'Stops the kills for now, because 5.1.4 settles at about 4,054 MiB. It puts the service back 42 MiB from the limit, where it had been all along without anyone knowing, and it gives up the upload change.',
      consequence:
        'The pods run 5.1.4 again with 8 parallel uploads. Working set levels off at about 4,054 MiB, 42 MiB below the limit, and no container restarts in the following 12 hours.',
      evidence: ['after-rollback'],
    },
    {
      id: 'raise-xmx',
      text: 'Raise -Xmx to 3840m so that Java has more memory',
      effect: 'harmful',
      why: 'With `AlwaysPreTouch` the JVM touches 3,840 MiB at startup. Add the 338 MB of non-heap memory it needs within ten minutes and the total exceeds 4,096 MiB: the pods are killed during or shortly after startup and go into CrashLoopBackOff.',
      consequence:
        'The new pods start, pass their readiness checks, and are OOMKilled with exit code 137 about four minutes after each start. Thirty minutes into the rollout every pod has restarted five or six times, two are in CrashLoopBackOff, and the export backlog grows faster than before.',
      evidence: ['after-raise-xmx'],
    },
    {
      id: 'remove-limit',
      text: 'Remove the memory limit so that the container cannot be OOM-killed',
      effect: 'harmful',
      why: 'The pod drops out of the Guaranteed class and its memory becomes unbounded, including direct buffers, whose default cap is `Runtime.maxMemory()`: with G1, as here, that equals -Xmx, 3,584 MiB (checked on Temurin 21; Serial and Parallel report slightly less). When the node itself runs short, the kubelet evicts pods and the kernel kills processes across tenants. A contained problem becomes a shared one.',
      consequence:
        'After the rollout the pods run with a 4Gi request and no limit, in the Burstable QoS class. No kills follow in the next hours: working set passes 4,096 MiB and levels off at about 4,107 MiB. The scheduler still places the pods by their 4Gi request, and nothing bounds the process if direct memory or metaspace keeps growing.',
    },
    {
      id: 'move-nodes',
      text: 'Cordon the affected nodes and reschedule the pods elsewhere',
      effect: 'neutral',
      why: 'The limit and the JVM options travel with the pod. The five pods already fail identically on five nodes.',
      consequence:
        'The pods are rescheduled onto other nodes and start fresh. Their working set climbs along the same curve, and the first of them is OOMKilled about three and a half hours later.',
    },
  ],

  fixes: [
    {
      id: 'memory-budget',
      text: 'Size the container from a memory budget: heap plus measured non-heap plus margin, with the non-heap pools capped (MaxDirectMemorySize, MaxMetaspaceSize, ReservedCodeCacheSize, bounded thread counts)',
      quality: 'root',
      why: 'The limit applies to the whole process, so the whole process has to be budgeted. A common starting point is a heap of 60 to 75% of the limit (`-XX:MaxRAMPercentage` or explicit values), then caps that turn silent native growth into a visible Java error inside the JVM instead of a kill from outside. Record the budget next to the manifest so the next change is checked against it.',
    },
    {
      id: 'alert-working-set',
      text: 'Alert on container working set relative to the limit, and chart it next to the heap and NMT totals',
      quality: 'defense',
      why: 'The only memory dashboard was the heap, which looked healthy throughout. An alert at 90% of the limit would have fired months ago on 5.1.4 (99%), long before a release turned the missing margin into an outage.',
    },
    {
      id: 'release-nmt-diff',
      text: 'Run a soak test under production limits for each release and compare NMT summaries (`VM.native_memory baseline` and `summary.diff`)',
      quality: 'defense',
      why: 'Native memory changes with libraries and concurrency settings, not with heap flags, so nothing in code review reveals it. A four-hour soak with the real limit would have killed 5.2.0 in the pipeline.',
    },
    {
      id: 'bound-client',
      text: 'Bound the resources of the new upload client: direct memory, event-loop threads and upload concurrency',
      quality: 'defense',
      why: 'Pooled direct buffers and threads scale with configured concurrency. Explicit bounds make the cost of "64 parallel uploads" predictable. On its own this only buys back the 50 MB that 5.2.0 added.',
    },
    {
      id: 'double-limit',
      text: 'Set the limit to 8Gi and leave everything else as it is',
      quality: 'cosmetic',
      why: 'The kills stop, at twice the reserved memory per pod and with no more understanding than before. Direct memory is still allowed to grow to the size of the heap (with G1 the default cap equals -Xmx when `MaxDirectMemorySize` is unset), and nobody knows what the process actually needs.',
    },
    {
      id: 'max-ram-percentage',
      text: 'Replace -Xmx with -XX:MaxRAMPercentage=95 so that the JVM adapts to whatever limit it is given',
      quality: 'harmful',
      why: 'This sizes the heap from the limit and leaves 5% for everything else, about 205 MiB of a 4Gi container, when the process needs roughly 500. It makes the same mistake in a form that follows the container to every future limit.',
    },
  ],

  notesRubric: [
    { id: 'who-killed', text: 'States that the kernel killed the process for exceeding its own cgroup limit, and distinguishes this from a Java OutOfMemoryError and from node-level eviction', weight: 3, level: 'must' },
    { id: 'heap-vs-rss', text: 'Explains that the limit applies to the resident memory of the whole process, of which the heap is one part, and does the arithmetic (4,096 - 3,584 = 512 MiB)', weight: 3, level: 'must' },
    { id: 'non-heap', text: 'Names the non-heap consumers and uses NMT to quantify them', weight: 2, level: 'senior' },
    { id: 'trigger-vs-cause', text: 'Separates the trigger (5.2.0 added about 50 MB of native memory) from the cause (no headroom, uncapped pools)', weight: 2, level: 'senior' },
    { id: 'pretouch', text: 'Notes the role of -Xms equal to -Xmx with AlwaysPreTouch: the full heap is resident from the start whatever the heap usage', weight: 1, level: 'senior' },
    { id: 'ruled-out', text: 'Cites the evidence against a heap leak, a noisy neighbour and page cache', weight: 2, level: 'staff' },
  ],

  debrief: {
    narrative:
      'The container has a 4Gi limit and the JVM a fixed 3,584 MiB heap, pre-touched at startup. Someone chose those numbers by looking at the heap and rounding up. But the kernel does not count heap: it counts every page the process has touched. A JVM also needs memory for class metadata, JIT-compiled code, the collector\'s own data structures, thread stacks, direct buffers and whatever the native allocator keeps for itself. For this service that is between 340 MB shortly after start and about 500 MB once warmed up.\n\nWith 5.1.4 the total settled at 4,054 MiB, 42 MiB below the limit. Nobody saw it, because the only memory graph was heap usage, comfortably between 25 and 65%. Release 5.2.0 moved uploads to a Netty-based client with pooled direct buffers and raised parallelism from 8 to 64: about 35 MB more direct memory and 120 more threads. That was enough. Each container now reaches about 3,950 MiB within ten minutes, grows by some 140 MiB as the JIT fills the code cache and the buffer pools and thread pools reach their working size, and after three to six hours touches page number 1,048,576. The kernel\'s cgroup OOM killer sends SIGKILL to the only large process in the cgroup.\n\nFrom inside the JVM nothing happened. The heap was two thirds full, the last young collection took 12 ms, no exception was thrown and no dump was written. The log simply stops. `Reason: OOMKilled` with exit code 137 and a clean application log is the signature of a process killed for its total footprint, and the kernel log line `Memory cgroup out of memory` with `anon-rss` close to the limit confirms it.',
    idealPath: ['deploys', 'memory-graph', 'node-dmesg', 'deployment', 'nmt'],
    prevention:
      '- Budget the whole process: heap, metaspace, code cache, GC overhead, threads times stack size, direct memory, plus a margin for the allocator. Derive the limit from the budget, not from the heap.\n- Cap what can be capped (`-XX:MaxDirectMemorySize`, `-XX:MaxMetaspaceSize`, `-XX:ReservedCodeCacheSize`, pool sizes), so that growth fails inside the JVM with a diagnosable error.\n- Monitor container working set against the limit and alert well before 100%; show it on the same dashboard as the heap.\n- Keep Native Memory Tracking in summary mode on at least one pod and save a baseline per release.\n- Soak-test releases under production limits; changes in libraries and concurrency settings move native memory without touching any memory flag.\n- Decide deliberately about `-Xms` equal to `-Xmx` with pre-touch: it gives predictable latency and makes the full heap resident from the first minute.',
    interviewAngle:
      'Interviewers use this incident to check that you know there are two different out-of-memory conditions and can tell them apart from the first screen: an error thrown by the JVM when the heap is exhausted, and a kill by the kernel when the process exceeds its cgroup. Strong answers go straight to container memory versus limit, confirm with the kernel log, and then do the budget arithmetic. They explain why raising `-Xmx` makes it worse, why the heap dashboard was the wrong instrument, and they treat the release as a trigger: the real finding is that the service had been running without headroom for months.',
  },

  references: [
    { title: 'Kubernetes documentation: Resource Management for Pods and Containers', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/', kind: 'official' },
    { title: 'Kubernetes documentation: Pod Quality of Service Classes', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/', kind: 'official' },
    { title: 'Kubernetes documentation: Node-pressure Eviction', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/', kind: 'official' },
    { title: 'Java SE 21 HotSpot Virtual Machine Guide: Native Memory Tracking', url: 'https://docs.oracle.com/en/java/javase/21/vm/native-memory-tracking.html', kind: 'official' },
    { title: 'The java Command (MaxRAMPercentage, MaxDirectMemorySize, AlwaysPreTouch)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html', kind: 'official' },
  ],
  lab: {
    startingHypotheses: [
      'There is a memory leak in the Java heap.',
      'The node runs short of memory and Kubernetes kills or evicts the pod to protect it.',
      'The heap is too small for the export batches the service now handles.',
      'Release 5.2.0 changed how much memory the service uses outside the heap.',
      'The JVM ignores the container limit and sizes itself from the 32 GB node.',
    ],
    misleading: [
      {
        exhibit: 'memory-series',
        explanation:
          'Working set climbs for hours and never comes down, which is the shape people associate with a leak. The heap on the same graph is a steady sawtooth that returns to about 930 MB after every collection. The rising line is native memory warming up (code cache, buffer pools, threads) towards a level that happens to be about 11 MiB above the limit.',
      },
      {
        exhibit: 'apm-leak-alert',
        explanation:
          'The notification says "possible memory leak in JVM service" and recommends a heap dump. Its rule watches container working set, which includes the pre-touched 3,584 MiB heap and every native allocation, so it cannot tell heap growth from native growth. The heap metrics and the GC log show no heap growth at all.',
      },
      {
        exhibit: 'node-status',
        explanation:
          'The node has 71% of its allocatable memory requested and 85% committed as limits, which reads like a crowded node. Requests are reservations used for scheduling, not usage: actual usage is 57%, there is no memory pressure, and the kernel killed the process inside its own pod cgroup.',
      },
    ],
    recovery: {
      signals:
        'Watch `kube_pod_container_status_restarts_total` for all five pods for longer than the longest previous container lifetime (4 h 02 min), ideally a full day, because a restarted pod looks healthy for hours. Watch `container_memory_working_set_bytes` against the limit until it levels off, and state the margin (for example, below 90% of the limit). On the node, the pod cgroup `memory.events` `oom_kill` counter must stay where it is. The heap after collection should stay at about 930 MB, and the export backlog should fall to zero.',
      rootCause:
        'A larger limit or a smaller heap restores headroom, and done from a measured budget that is the correction of the sizing error. It is not complete while the non-heap pools stay uncapped: direct memory may still grow to the size of the heap and metaspace is unbounded, so the next library or concurrency change is again discovered by the kernel. The rollback only returns to the 42 MiB margin that 5.1.4 always had. The root cause is gone when the limit is derived from heap plus measured non-heap plus margin, the pools are capped, and working set is alerted on relative to the limit.',
    },
    rubric: {
      evidence: [
        {
          id: 'lab-kill-source',
          text: 'Establishes who killed the process from exit code 137, `Reason: OOMKilled` and the kernel log or `memory.events`, not from the application log',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-two-views',
          text: 'Puts container working set against the limit and the heap metrics on one timeline',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-nmt-baseline',
          text: 'Quantifies non-heap memory with Native Memory Tracking and compares it with the previous release',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lab-node-requests',
          text: 'Checks node conditions and evictions, and separates requested memory (scheduling) from used memory',
          weight: 1,
          level: 'senior',
        },
      ],
      reasoning: [
        {
          id: 'lab-two-ooms',
          text: 'Distinguishes an `OutOfMemoryError` thrown by the JVM at its heap limit from a SIGKILL by the cgroup OOM killer at the container limit (exit 137, no Java error, no dump)',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-budget-arithmetic',
          text: 'Does the budget arithmetic: 4,096 - 3,584 = 512 MiB against about 500 MiB of non-heap and untracked memory once warmed up',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-flat-heap',
          text: 'Explains why a flat heap under a rising working set rules out a heap leak, and why the APM leak notification cannot tell the two apart',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lab-ram-percentage',
          text: 'Explains that container support and `MaxRAMPercentage` size only the heap from the limit, leaving the rest of the limit for metaspace, code cache, thread stacks, direct buffers and the allocator',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lab-predict',
          text: 'Predicts the effect of a change on working set before applying it, for example that a 3,840 MiB pre-touched heap is killed within minutes',
          weight: 1,
          level: 'staff',
        },
      ],
      recovery: [
        {
          id: 'lab-restore-headroom',
          text: 'Restores headroom with a larger limit or a smaller heap and states the resulting margin',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-verify-lifetime',
          text: 'Verifies for longer than the longest previous container lifetime, using restarts, working set against the limit and `oom_kill`',
          weight: 3,
          level: 'must',
        },
        {
          id: 'lab-keep-guaranteed',
          text: 'Keeps requests equal to limits so the pods stay Guaranteed, and checks that the nodes can fit the larger request',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'lab-reject-xmx-unlimited',
          text: 'Rejects raising `-Xmx` and removing the limit, with the reason for each',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    postmortem: {
      contributing:
        '- The memory limit was derived from the heap alone: 512 MiB above a pre-touched heap for a process that needs about 500 MiB outside it. Release 5.1.4 had run at 99% of the limit for months.\n- No non-heap pool was capped, so native growth was discovered by the kernel instead of failing visibly inside the JVM.\n- The only memory dashboard showed the heap; nothing showed working set against the limit.\n- Release 5.2.0 raised upload concurrency from 8 to 64 with a new Netty-based client and was not soak-tested under the production limit.\n- The restart alert needed 23 restarts in 24 hours, and the first responder read the heap dashboard and concluded that memory was fine.',
      detection:
        'The first kill was on Monday at 18:22; the page came on Tuesday at 13:44, 19 h 22 min later, when the restart count reached 23. An alert on working set at 90% of the limit would have fired on 5.1.4 long before the release, and an alert on any `OOMKilled` termination would have paged on Monday evening. The APM leak notification at 13:33 fired on the right metric but pointed at the heap.',
      actions:
        '- Size the container from a memory budget (heap, measured non-heap, margin) and cap direct memory, metaspace, code cache and thread counts.\n- Alert on working set relative to the limit and on any `OOMKilled` termination; chart working set next to the heap.\n- Keep Native Memory Tracking in summary mode and compare a baseline per release in a soak test under production limits.\n- Bound the upload client: direct memory, event-loop threads, concurrency.\n- Runbook: for exit code 137 with `OOMKilled`, check working set against the limit and the kernel log before looking at the heap.',
    },
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: '1455938de4745df1',
    limitations:
      'Enrichment (P7B.3) reviewed by an independent model against JDK 21, Kubernetes and cgroup v2 docs; Docker reproduction (exit 137, OOMKilled; per-GC direct-memory caps) observed locally; cgroup v2 file contents synthetic (host is cgroup v1); findings applied and re-reviewed. No human review.',
  },
})
