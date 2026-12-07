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
  },
  {
    id: 'pipes-and-redirection',
    title: 'Pipes and redirection',
    audit: { coverage: 'none', found: [], note: 'Nothing covers stdin/stdout/stderr, pipes or redirects.' },
  },
  {
    id: 'networking-tools',
    title: 'Networking tools',
    audit: {
      coverage: 'none',
      found: [],
      note: 'No item covers curl, ss/netstat, dig, tcpdump or similar; networking items are conceptual.',
    },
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
  },
  {
    id: 'package-management',
    title: 'Package management',
    audit: { coverage: 'none', found: [], note: 'Nothing covers apt/yum, repositories or package installation.' },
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
  },
])
