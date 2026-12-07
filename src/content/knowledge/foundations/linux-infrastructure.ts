/**
 * Foundations checklist: linux-infrastructure.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('linux-infrastructure', [
  {
    id: 'files-and-directories',
    title: 'Files and directories',
    audit: { coverage: 'none', found: [], note: 'Nothing covers filesystem navigation, paths or links.' },
    concepts: ['files-and-directories'],
  },
  {
    id: 'permissions',
    title: 'Permissions',
    audit: { coverage: 'none', found: [], note: 'Nothing covers file modes, ownership or chmod/umask.' },
    concepts: ['file-permissions'],
  },
  {
    id: 'shell-commands',
    title: 'Shell commands',
    audit: { coverage: 'none', found: [], note: 'No item covers shell usage.' },
    concepts: ['shell-pipelines'],
  },
  {
    id: 'environment-variables',
    title: 'Environment variables',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'infra-kubernetes-005' },
        { kind: 'question', id: 'infra-containers-007' },
        { kind: 'primer', id: 'infrastructure/containers' },
      ],
      note: 'Env vars via ConfigMaps and Dockerfile ENV/ARG are assessed; shell semantics (export, inheritance, precedence) are not.',
    },
    concepts: ['environment-variables'],
  },
  {
    id: 'processes',
    title: 'Processes',
    audit: {
      coverage: 'advanced-only',
      found: [
        { kind: 'question', id: 'infra-containers-002' },
        { kind: 'question', id: 'python-runtime-008' },
        { kind: 'primer', id: 'infrastructure/containers' },
        { kind: 'flashcard', id: 'concept-infra-pid-1-signals' },
      ],
      note: 'Only PID 1 and fork inheritance in advanced items; ps, process trees and job control are not covered.',
    },
    concepts: ['process'],
  },
  {
    id: 'signals',
    title: 'Signals',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'sre-incidents-005' },
        { kind: 'question', id: 'infra-containers-002' },
        { kind: 'question', id: 'infra-kubernetes-002' },
        { kind: 'primer', id: 'infrastructure/containers' },
        { kind: 'flashcard', id: 'concept-infra-pid-1-signals' },
      ],
      note: 'SIGTERM/SIGQUIT in container and JVM contexts are covered; the kill command, signal list and trap handling are not.',
    },
    concepts: ['unix-signals'],
  },
  {
    id: 'pipes-and-redirection',
    title: 'Pipes and redirection',
    audit: { coverage: 'none', found: [], note: 'Nothing covers stdin/stdout/stderr, pipes or redirects.' },
    concepts: ['shell-pipelines'],
  },
  {
    id: 'networking-tools',
    title: 'Networking tools',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item covers curl, ss/netstat, dig, tcpdump or similar; networking items are conceptual.',
    },
    concepts: ['network-diagnostic-tools'],
  },
  {
    id: 'resource-monitoring',
    title: 'Resource monitoring',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'sre-observability-003' },
        { kind: 'question', id: 'infra-kubernetes-012' },
        { kind: 'question', id: 'sre-incidents-006' },
        { kind: 'question', id: 'java-gc-004' },
        { kind: 'primer', id: 'sre/observability' },
        { kind: 'flashcard', id: 'concept-sre-red-vs-use' },
        { kind: 'exercise', id: 'exercise-sql-p95-latency' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'Metrics-level observability, USE/RED and OOM diagnosis are covered; host tools (top, vmstat, iostat, free) and reading load average are not.',
    },
    concepts: ['host-resource-monitoring'],
  },
  {
    id: 'package-management',
    title: 'Package management',
    audit: { coverage: 'none', found: [], note: 'Nothing covers apt/yum, repositories or package installation.' },
    concepts: ['package-management'],
  },
  {
    id: 'containers',
    title: 'Containers',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'infra-containers-004' },
        { kind: 'question', id: 'infra-containers-007' },
        { kind: 'question', id: 'infra-containers-001' },
        { kind: 'question', id: 'infra-containers-005' },
        { kind: 'question', id: 'infra-containers-006' },
        { kind: 'question', id: 'infra-containers-002' },
        { kind: 'primer', id: 'infrastructure/containers' },
        { kind: 'flashcard', id: 'concept-infra-image-container-layer' },
        { kind: 'flashcard', id: 'concept-infra-pid-1-signals' },
        { kind: 'incident', id: 'incident-k8s-oomkilled' },
      ],
      note: 'Images, layers, Dockerfile instructions, networking, multi-stage builds and shutdown are well covered; volumes/mounts and running as non-root get little attention.',
    },
    concepts: ['container-images', 'container-isolation'],
  },
  {
    id: 'basic-deployments',
    title: 'Basic deployments',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'infra-kubernetes-004' },
        { kind: 'question', id: 'infra-kubernetes-006' },
        { kind: 'question', id: 'infra-delivery-002' },
        { kind: 'question', id: 'infra-delivery-001' },
        { kind: 'question', id: 'infra-kubernetes-009' },
        { kind: 'primer', id: 'infrastructure/kubernetes' },
        { kind: 'primer', id: 'infrastructure/delivery-cloud' },
        { kind: 'flashcard', id: 'concept-infra-surge-unavailable' },
      ],
      note: 'Kubernetes controllers, rolling updates and release strategies are covered; plain-host deployment (copy artifact, restart service, rollback) is not.',
    },
    concepts: ['deployment-strategies'],
  },
  {
    id: 'service-configuration',
    title: 'Service configuration',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'infra-kubernetes-005' },
        { kind: 'question', id: 'infra-kubernetes-001' },
        { kind: 'question', id: 'infra-containers-007' },
        { kind: 'question', id: 'infra-delivery-005' },
        { kind: 'primer', id: 'infrastructure/kubernetes' },
        { kind: 'flashcard', id: 'concept-infra-probe-roles' },
        { kind: 'flashcard', id: 'concept-infra-iac-drift' },
      ],
      note: 'ConfigMaps, probes and IaC drift are covered; systemd units, config files, restart policies and log management on a Linux host are not.',
    },
    deferred:
      'Not covered in Part 4.1: systemd units, restart policies, journald and log rotation need new questions and fetched systemd documentation, and the batch question cap went to topics with no coverage. ConfigMaps, probes and environment variables are covered elsewhere.',
  },
])
