/** Concept registry: linux-infrastructure. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'file-permissions',
    title: 'File ownership and permissions',
    aliases: ['chmod', 'chown', 'rwx', 'file mode', 'octal permissions', 'unprivileged user'],
    domain: 'linux-infrastructure',
    summary:
      'Every file has an owner, a group and a mode with read, write and execute bits for the owner, the group and everyone else. The kernel applies one of these classes to a process, which decides what a service, or a container running as a non-root user, can do with files and mounted volumes.',
    modules: [
      { module: 'infrastructure', subtopic: 'containers' },
      { module: 'infrastructure', subtopic: 'kubernetes' },
      { module: 'security', subtopic: 'identity-access' },
      { module: 'sre', subtopic: 'incident-recovery' },
    ],
    objectives: [
      {
        id: 'perm-read-mode',
        level: 1,
        text: 'Read a permission string such as rwxr-x--- and its octal form 750, and say what the owner, the group and others may do with a file or a directory.',
        relevance: 'essential',
      },
      {
        id: 'perm-least-privilege',
        level: 2,
        text: 'Explain why a service or container should run as an unprivileged user, and how ownership and modes of files and mounted volumes then decide what it can read and write.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['process', 'file-descriptor'],
    resources: [{ kind: 'primer', id: 'infrastructure/containers' }],
    assessments: [
      {
        kind: 'question',
        id: 'infra-containers-010',
        objective: 'perm-read-mode',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'infra-containers-011',
        objective: 'perm-least-privilege',
        dimensions: ['recognition', 'application', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: "chmod(1p), POSIX Programmer's Manual",
        url: 'https://man7.org/linux/man-pages/man1/chmod.1p.html',
        kind: 'official',
      },
      {
        title: 'path_resolution(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/path_resolution.7.html',
        kind: 'official',
      },
      {
        title: 'Dockerfile reference: USER',
        url: 'https://docs.docker.com/reference/dockerfile/#user',
        kind: 'official',
      },
      {
        title: 'Kubernetes documentation: Configure a Security Context for a Pod or Container',
        url: 'https://kubernetes.io/docs/tasks/configure-pod-container/security-context/',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the read, write and execute semantics for directories beyond search permission.',
      fingerprint: 'e280e73fe4856c70',
    },
  },
])
