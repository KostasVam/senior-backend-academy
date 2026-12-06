import { defineConcepts } from '@/content/define'

export default defineConcepts('infrastructure', [
  {
    id: 'concept-infra-image-container-layer',
    subtopic: 'containers',
    front: 'What is the difference between an image, a container and the container\'s writable layer?',
    back: 'An image is an immutable stack of read-only layers. A container is a running process started from an image, plus a thin writable layer on top (copy-on-write). That layer is deleted with the container, so data that must survive belongs in a volume.',
    tags: ['image-layers', 'copy-on-write', 'volumes'],
  },
  {
    id: 'concept-infra-pid-1-signals',
    subtopic: 'containers',
    front: 'Why should the application be PID 1 in its container (exec form, or `exec` in the entrypoint script)?',
    back: 'The stop signal (SIGTERM) is sent to PID 1 only. If PID 1 is a shell, it does not forward the signal, the application never starts its graceful shutdown, and the runtime ends it with SIGKILL after the grace period (exit code 137).',
    tags: ['pid-1', 'sigterm', 'entrypoint'],
  },
  {
    id: 'concept-infra-probe-roles',
    subtopic: 'kubernetes',
    front: 'What does Kubernetes do when a readiness, a liveness or a startup probe fails?',
    back: 'Readiness: the Pod is taken out of Service endpoints; nothing is restarted. Liveness: the kubelet restarts the container. Startup: liveness and readiness are held back until it succeeds once; if it exhausts its failure budget the container is restarted.',
    tags: ['readiness-probe', 'liveness-probe', 'startup-probe'],
  },
  {
    id: 'concept-infra-requests-vs-limits',
    subtopic: 'kubernetes',
    front: 'Requests versus limits: who uses each, and what happens when a container goes beyond its CPU or memory limit?',
    back: 'Requests are used by the scheduler to place the Pod and set its CPU share under contention. Limits are enforced by the kernel: above the CPU limit the container is throttled; above the memory limit it is OOM-killed and restarted.',
    tags: ['requests-limits', 'cpu-throttling', 'oom'],
  },
  {
    id: 'concept-infra-surge-unavailable',
    subtopic: 'delivery-cloud',
    front: 'Which two bounds does a Kubernetes rolling update keep, and how are percentage values rounded?',
    back: 'Available Pods ≥ `replicas − maxUnavailable`, and total Pods ≤ `replicas + maxSurge`. `maxSurge` percentages round up, `maxUnavailable` percentages round down. Both default to 25% and cannot both be 0.',
    tags: ['rolling-update', 'max-surge', 'max-unavailable'],
  },
  {
    id: 'concept-infra-iac-drift',
    subtopic: 'delivery-cloud',
    front: 'What is drift in Infrastructure as Code, and why is a manual hot-fix in the cloud console risky?',
    back: 'Drift is a difference between the real infrastructure and what the code describes. The tool plans to remove it, so the next apply quietly reverts the manual change. After an emergency change, put it into the code at once, and review plans for unexpected differences.',
    tags: ['infrastructure-as-code', 'drift', 'terraform'],
  },
])
