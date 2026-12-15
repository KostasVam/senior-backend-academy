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
  {
    id: 'files-and-directories',
    title: 'Files, directories, links and the page cache',
    aliases: [
      'paths',
      'inode',
      'hard link',
      'symbolic link',
      'symlink',
      'df vs du',
      'page cache',
      'deleted but open file',
    ],
    domain: 'linux-infrastructure',
    summary:
      'Linux organises files in one directory tree addressed by absolute or relative paths. A directory maps names to inodes, hard links are extra names for one inode, and a symbolic link stores a path. File data is freed only when no name and no open descriptor remain, and the kernel caches file data in otherwise idle memory.',
    modules: [
      { module: 'infrastructure', subtopic: 'containers' },
      { module: 'sre', subtopic: 'incident-recovery' },
    ],
    objectives: [
      {
        id: 'fs-paths-links',
        level: 1,
        text: 'Resolve absolute and relative paths, and distinguish a hard link (another name for the same inode) from a symbolic link (a stored path, which can dangle), including switching a release with a symlink.',
        relevance: 'essential',
      },
      {
        id: 'fs-inode-deleted',
        level: 2,
        text: 'Explain that a directory maps names to inodes and that data is freed only after the last link and the last open descriptor are gone, and use it to explain a disk that stays full after a file was deleted.',
        relevance: 'expected',
      },
      {
        id: 'fs-page-cache',
        level: 2,
        text: 'Explain that the kernel keeps file data in a reclaimable page cache in memory that is otherwise idle, so low free memory alone does not signal memory pressure.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['process', 'file-descriptor'],
    related: ['file-permissions', 'virtual-memory', 'host-resource-monitoring'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'infra-containers-014',
        objective: 'fs-paths-links',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-015',
        objective: 'fs-inode-deleted',
        dimensions: ['mechanism', 'troubleshooting', 'transfer'],
      },
      {
        kind: 'question',
        id: 'sre-incidents-013',
        objective: 'fs-page-cache',
        dimensions: ['mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'symlink(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/symlink.7.html',
        kind: 'official',
      },
      {
        title: 'inode(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/inode.7.html',
        kind: 'official',
      },
      {
        title: 'unlink(2), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man2/unlink.2.html',
        kind: 'official',
      },
      {
        title: 'free(1), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man1/free.1.html',
        kind: 'official',
      },
      {
        title: 'path_resolution(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/path_resolution.7.html',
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
        'Checked against symlink(7), unlink(2) and free(1). Not verified: nothing run on GNU/Linux (df, du, /proc); journaling and file system types are not covered; fs-page-cache is assessed by one item (sre-incidents-013) that also serves monitoring.',
      fingerprint: 'e78e62a7d5e2af3d',
    },
  },
  {
    id: 'shell-pipelines',
    title: 'Shell commands, redirection, pipes and exit status',
    aliases: ['stdin stdout stderr', '2>&1', 'redirect', 'pipe', 'pipefail', 'exit code', '&&'],
    domain: 'linux-infrastructure',
    summary:
      'A shell runs programs with arguments and gives each one standard input, output and error (descriptors 0, 1 and 2). Redirections point these at files, a pipe connects the output of one command to the input of the next, and every command ends with an exit status, zero for success, that the shell uses for && and ||.',
    modules: [
      { module: 'infrastructure', subtopic: 'containers' },
      { module: 'infrastructure', subtopic: 'delivery-cloud' },
    ],
    objectives: [
      {
        id: 'shell-streams-pipes',
        level: 1,
        text: 'Use standard input, output and error as descriptors 0, 1 and 2, write redirections with > >> and 2>&1 and know that they apply left to right, and say that a pipe connects the standard output of one command to the standard input of the next.',
        relevance: 'essential',
      },
      {
        id: 'shell-exit-status',
        level: 2,
        text: 'Explain exit status (zero is success), how && and || use it, and why a pipeline reports the status of its last command unless pipefail is set, so a failure can be hidden in CI scripts.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['process', 'file-descriptor'],
    related: ['environment-variables', 'unix-signals'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'infra-containers-016',
        objective: 'shell-streams-pipes',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-containers-017',
        objective: 'shell-exit-status',
        dimensions: ['mechanism', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Bash Reference Manual: Redirections',
        url: 'https://www.gnu.org/software/bash/manual/html_node/Redirections.html',
        kind: 'official',
      },
      {
        title: 'Bash Reference Manual: Pipelines',
        url: 'https://www.gnu.org/software/bash/manual/html_node/Pipelines.html',
        kind: 'official',
      },
      {
        title: 'Bash Reference Manual: Lists of commands',
        url: 'https://www.gnu.org/software/bash/manual/html_node/Lists.html',
        kind: 'official',
      },
      {
        title: 'pipe(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/pipe.7.html',
        kind: 'official',
      },
    ],
    versions: [
      { tech: 'GNU Bash', range: '5.x', note: 'Redirection order and pipefail behaviour were run in Bash 5.' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Redirection order, >> and pipefail, && and ||, stdout-only pipes run in Bash 5.2 (Git Bash on Windows, not GNU/Linux); pipelines and lists checked against the Bash manual. Not verified: the Redirections manual page (fetch failed); quoting and job control are not covered.',
      fingerprint: '568ec1ad495c01fd',
    },
  },
  {
    id: 'environment-variables',
    title: 'Environment variables and configuration',
    aliases: ['env vars', 'export', 'environment', 'ENV and ARG', '12-factor config'],
    domain: 'linux-infrastructure',
    summary:
      'The environment is a list of NAME=value strings that a process receives from its parent when it starts. A child gets a copy, a running process does not see later changes made elsewhere, and services use the environment to receive per-environment configuration, including in containers and Kubernetes.',
    modules: [
      { module: 'infrastructure', subtopic: 'containers' },
      { module: 'infrastructure', subtopic: 'kubernetes' },
    ],
    objectives: [
      {
        id: 'env-inheritance',
        level: 1,
        text: 'Explain that a process receives a copy of its parent environment at start, that export marks a shell variable for its children, and that a running process does not see later changes, so a changed ConfigMap or variable needs a restart.',
        relevance: 'essential',
      },
      {
        id: 'env-config',
        level: 1,
        text: 'Tell a build-time value (ARG), which is not available in the running container, from a runtime variable (ENV) in a Dockerfile.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['process'],
    related: ['shell-pipelines', 'container-images'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'infra-kubernetes-005',
        objective: 'env-inheritance',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'infra-containers-007', objective: 'env-config', dimensions: ['recognition'] },
    ],
    readings: [
      {
        title: 'environ(7), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man7/environ.7.html',
        kind: 'official',
      },
      {
        title: 'Bash Reference Manual: Environment',
        url: 'https://www.gnu.org/software/bash/manual/html_node/Environment.html',
        kind: 'official',
      },
      {
        title: 'Dockerfile reference: ARG and ENV',
        url: 'https://docs.docker.com/reference/dockerfile/#environment-replacement',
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
        'Checked against environ(7), the Bash Environment page, Dockerfile reference (ARG not in the final container, ENV persists) and a run showing export, non-export and parent unchanged in Bash. Not verified: secrets handling (only mentioned). env-config rests on one recognition item.',
      fingerprint: '6f3816f63fffd337',
    },
  },
  {
    id: 'network-diagnostic-tools',
    title: 'Network diagnostic tools: dig, ss, curl, tcpdump',
    aliases: ['dig', 'ss', 'netstat', 'curl', 'tcpdump', 'listening socket', 'bind address', 'connection refused'],
    domain: 'linux-infrastructure',
    summary:
      'Each command-line network tool answers a question at one layer: dig shows what a DNS server answers, ss lists sockets and the processes that own them, curl shows what an HTTP endpoint returns, and tcpdump shows packets on an interface. Diagnosing a connectivity problem means choosing the tool for the layer in doubt.',
    modules: [
      { module: 'sre', subtopic: 'incident-recovery' },
      { module: 'infrastructure', subtopic: 'containers' },
    ],
    objectives: [
      {
        id: 'net-tool-choice',
        level: 2,
        text: 'Choose dig, ss, curl or tcpdump for a given connectivity question, and say which layer each one examines.',
        relevance: 'expected',
      },
      {
        id: 'net-listen-diagnose',
        level: 2,
        text: 'Read the listening sockets of a host, recognise a service bound to the loopback address only, and tell a refused connection from a timeout when diagnosing.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['dns-resolution', 'tcp-connection'],
    related: ['process', 'file-descriptor', 'host-resource-monitoring'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'sre-incidents-010',
        objective: 'net-tool-choice',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'sre-incidents-011',
        objective: 'net-listen-diagnose',
        dimensions: ['mechanism', 'troubleshooting', 'transfer'],
      },
    ],
    readings: [
      { title: 'ss(8), Linux manual page', url: 'https://man7.org/linux/man-pages/man8/ss.8.html', kind: 'official' },
      { title: 'curl manual page', url: 'https://curl.se/docs/manpage.html', kind: 'official' },
      {
        title: 'dig, BIND 9 documentation',
        url: 'https://bind9.readthedocs.io/en/latest/manpages.html',
        kind: 'official',
      },
      { title: 'tcpdump(1) manual page', url: 'https://www.tcpdump.org/manpages/tcpdump.1.html', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'ss options checked against ss(8). dig, curl and tcpdump roles come from the author reading of their manuals. Not verified: output formats (none claimed); refused versus timed out is stated as typical, not documented.',
      fingerprint: '2a637c4c3d964bb5',
    },
  },
  {
    id: 'host-resource-monitoring',
    title: 'Host resource monitoring: load, CPU and memory',
    aliases: ['load average', 'top', 'free', 'vmstat', 'iostat', 'uptime', 'available memory', 'iowait'],
    domain: 'linux-infrastructure',
    summary:
      'Host tools report CPU, memory and I/O, and each figure needs the right reading. On Linux the load average counts runnable tasks and tasks in uninterruptible sleep, not CPU percent, and the free memory column ignores the reclaimable page cache that the available column includes.',
    modules: [
      { module: 'sre', subtopic: 'incident-recovery' },
      { module: 'sre', subtopic: 'observability' },
      { module: 'infrastructure', subtopic: 'kubernetes' },
    ],
    objectives: [
      {
        id: 'mon-load',
        level: 2,
        text: 'Read a load average against the core count, and explain why it can be high with idle CPUs when tasks wait in uninterruptible sleep for I/O.',
        relevance: 'expected',
      },
      {
        id: 'mon-memory',
        level: 2,
        text: 'Read memory figures: free against available, the page cache, resident against virtual size, and a container working set against heap use, and tell a leak from cache growth.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['virtual-memory', 'cpu-scheduling'],
    related: ['files-and-directories', 'container-isolation', 'network-diagnostic-tools'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'sre-incidents-012',
        objective: 'mon-load',
        dimensions: ['mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'sre-incidents-013',
        objective: 'mon-memory',
        dimensions: ['mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'sre-incidents-006',
        objective: 'mon-memory',
        dimensions: ['troubleshooting', 'application'],
      },
    ],
    readings: [
      {
        title: 'proc_loadavg(5), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man5/proc_loadavg.5.html',
        kind: 'official',
      },
      {
        title: 'free(1), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man1/free.1.html',
        kind: 'official',
      },
      {
        title: 'proc_meminfo(5), Linux manual page',
        url: 'https://man7.org/linux/man-pages/man5/proc_meminfo.5.html',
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
        'Checked against proc_loadavg(5) and free(1). Not verified: top, vmstat and iostat options and columns (not taught); the JVM working-set claim rests on sre-incidents-006 and the existing reviewed material.',
      fingerprint: 'a8efc2fe86fffd75',
    },
  },
  {
    id: 'package-management',
    title: 'Package management with apt',
    aliases: ['apt', 'apt-get', 'dpkg', 'yum', 'repository', 'package index', 'version pinning'],
    domain: 'linux-infrastructure',
    summary:
      'A package manager installs software from repositories using a local package index and resolves the dependencies of each package. With apt, update refreshes the index, install adds a package with its dependencies, and upgrade installs newer versions; builds are reproducible only when versions are pinned.',
    modules: [
      { module: 'infrastructure', subtopic: 'containers' },
      { module: 'infrastructure', subtopic: 'delivery-cloud' },
    ],
    objectives: [
      {
        id: 'pkg-apt-basics',
        level: 1,
        text: 'Say what a repository, the package index and a dependency are, and what apt-get update, install and upgrade each do.',
        relevance: 'essential',
      },
      {
        id: 'pkg-reproducible',
        level: 2,
        text: 'Explain why rebuilding an unchanged Dockerfile can install different package versions, and how pinning versions and base image digests trades reproducibility for maintenance.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['container-images', 'deployment-strategies'],
    resources: [],
    assessments: [
      {
        kind: 'question',
        id: 'infra-containers-019',
        objective: 'pkg-apt-basics',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-018',
        objective: 'pkg-reproducible',
        dimensions: ['mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'apt-get(8), Debian manual page',
        url: 'https://manpages.debian.org/trixie/apt/apt-get.8.en.html',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Dockerfile best practices (apt-get and version pinning)',
        url: 'https://docs.docker.com/build/building/best-practices/',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'apt',
        range: 'Debian 13 (trixie) manual',
        note: 'Other package managers (dnf, apk) follow the same index and dependency model with different commands.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'update, install, upgrade and version selection checked against Debian apt-get(8); update with install in one RUN and pinning against Docker best practices. Not verified: yum, dnf, apk and dpkg (named only).',
      fingerprint: 'b5a79acebd221f1e',
    },
  },
  {
    id: 'container-images',
    title: 'Container images, layers and Dockerfile instructions',
    aliases: [
      'image layers',
      'Dockerfile',
      'layer cache',
      'writable layer',
      'CMD and ENTRYPOINT',
      'multi-stage build',
      'image digest',
      'build secrets',
      'Docker networks',
      'volumes and bind mounts',
      'Docker Compose',
    ],
    domain: 'linux-infrastructure',
    summary:
      'An image is a stack of read-only layers, one per instruction that changes files; the builder caches each layer and rebuilds everything after the first miss. A running container adds a thin writable layer and gets its network and storage from the runtime: networks with name resolution, published ports, volumes and bind mounts.',
    modules: [{ module: 'infrastructure', subtopic: 'containers' }],
    objectives: [
      {
        id: 'cont-image-layers',
        level: 1,
        text: 'Explain that image layers are read-only, that a container adds a writable layer that is lost when the container is removed, and that data to keep belongs in a volume.',
        relevance: 'essential',
      },
      {
        id: 'cont-dockerfile-instructions',
        level: 1,
        text: 'Match the Dockerfile instructions CMD, ENTRYPOINT, ARG, ENV and EXPOSE to their purpose.',
        relevance: 'essential',
      },
      {
        id: 'cont-layer-cache',
        level: 2,
        text: 'Order Dockerfile instructions for the layer cache and find the instruction that invalidates the dependency layer on every build.',
        relevance: 'expected',
      },
      {
        id: 'cont-image-hardening',
        level: 3,
        text: 'Build a minimal runtime image with a multi-stage build, a non-root user, an exec-form entrypoint that makes the application PID 1 and a base pinned by digest, and keep secrets out of layers, configuration and history.',
        relevance: 'essential',
      },
      {
        id: 'cont-network-publish',
        level: 2,
        text: 'Explain how containers reach each other and the host: user-defined networks with embedded DNS, localhost as the container itself, and published ports bound to all interfaces unless restricted to 127.0.0.1.',
        relevance: 'expected',
      },
      {
        id: 'cont-storage-compose',
        level: 2,
        text: 'Choose between a named volume, a bind mount, tmpfs and the writable layer for the data of a service, and use Compose health checks and depends_on conditions while knowing that start order is not readiness.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['process'],
    related: ['container-isolation', 'package-management', 'environment-variables', 'software-supply-chain', 'secrets-management'],
    resources: [
      { kind: 'primer', id: 'infrastructure/containers' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'infra-containers-004',
        objective: 'cont-image-layers',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-007',
        objective: 'cont-dockerfile-instructions',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'infra-containers-001',
        objective: 'cont-layer-cache',
        dimensions: ['troubleshooting', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-containers-020',
        objective: 'cont-layer-cache',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-021',
        objective: 'cont-layer-cache',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-003',
        objective: 'cont-image-hardening',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'infra-containers-006',
        objective: 'cont-image-hardening',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-containers-008',
        objective: 'cont-image-hardening',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-022',
        objective: 'cont-image-hardening',
        dimensions: ['troubleshooting', 'transfer', 'communication'],
      },
      {
        kind: 'question',
        id: 'infra-containers-005',
        objective: 'cont-network-publish',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-containers-026',
        objective: 'cont-network-publish',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-containers-024',
        objective: 'cont-storage-compose',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-containers-027',
        objective: 'cont-storage-compose',
        dimensions: ['mechanism', 'transfer', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Docker documentation: Understanding image layers',
        url: 'https://docs.docker.com/get-started/docker-concepts/building-images/understanding-image-layers/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Docker build cache',
        url: 'https://docs.docker.com/build/cache/',
        kind: 'official',
      },
      {
        title: 'Dockerfile reference',
        url: 'https://docs.docker.com/reference/dockerfile/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Build cache invalidation',
        url: 'https://docs.docker.com/build/cache/invalidation/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Multi-stage builds',
        url: 'https://docs.docker.com/build/building/multi-stage/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Build secrets',
        url: 'https://docs.docker.com/build/building/secrets/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Building best practices',
        url: 'https://docs.docker.com/build/building/best-practices/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Networking overview',
        url: 'https://docs.docker.com/engine/network/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Port publishing and mapping',
        url: 'https://docs.docker.com/engine/network/port-publishing/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Storage (volumes, bind mounts, tmpfs mounts)',
        url: 'https://docs.docker.com/engine/storage/',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Control startup and shutdown order in Compose',
        url: 'https://docs.docker.com/compose/how-tos/startup-order/',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '449ac79c3205e20e',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'deployment-strategies',
    title: 'Deployment strategies: rolling, blue-green and canary',
    aliases: ['rolling update', 'blue-green', 'canary', 'recreate', 'rollback', 'maxSurge', 'maxUnavailable'],
    domain: 'linux-infrastructure',
    summary:
      'A deployment strategy decides how a new version replaces the old one and how fast it can be undone. Rolling replaces instances gradually, blue-green switches traffic between two full environments, canary exposes a small share of traffic first, and recreate stops everything before starting the new version.',
    modules: [
      { module: 'infrastructure', subtopic: 'delivery-cloud' },
      { module: 'infrastructure', subtopic: 'kubernetes' },
    ],
    objectives: [
      {
        id: 'deploy-strategy-choice',
        level: 2,
        text: 'Choose between rolling, blue-green, canary and recreate for a change, by its risk, its compatibility between versions and the capacity available.',
        relevance: 'expected',
      },
      {
        id: 'deploy-rolling-settings',
        level: 3,
        text: 'Set the surge and unavailability limits of a rolling update so that a service with no spare capacity keeps its serving capacity during the rollout.',
        relevance: 'advanced',
      },
    ],
    prerequisites: [],
    related: ['container-images', 'package-management'],
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    assessments: [
      {
        kind: 'question',
        id: 'infra-delivery-001',
        objective: 'deploy-strategy-choice',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-delivery-002',
        objective: 'deploy-rolling-settings',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'infra-kubernetes-022',
        objective: 'deploy-rolling-settings',
        dimensions: ['mechanism'],
      },
    ],
    readings: [
      {
        title: 'Kubernetes documentation: Deployments, rolling update',
        url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#rolling-update-deployment',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '5d5346f3abe4ae52',
      limitations:
        "Reviewed 2026-12-07 (rolling-update settings, defaults and rounding checked against the Kubernetes Deployment page); that scope still applies. Part 7E mapped infra-kubernetes-022 to deploy-rolling-settings as mechanism; an independent model checked fit and dimension. No human review.",
    },
  },
  {
    id: 'production-readiness',
    title: 'Production readiness review',
    aliases: ['PRR', 'production readiness review', 'launch checklist', 'launch readiness', 'operational readiness', 'go-live review'],
    domain: 'linux-infrastructure',
    summary:
      'A production readiness review checks, before a service takes real traffic or changes hands, that it can be operated: an owner and on-call, objectives with alerts that link to runbooks, capacity and dependency limits, a tested rollback, and backups that have been restored. Findings are split into launch blockers and risks accepted with an owner and a date.',
    modules: [
      { module: 'sre', subtopic: 'reliability-targets' },
      { module: 'sre', subtopic: 'incident-recovery' },
      { module: 'infrastructure', subtopic: 'delivery-cloud' },
    ],
    objectives: [
      {
        id: 'prr-blockers',
        level: 3,
        text: 'Review a service against the readiness checks (on-call, SLO alerts with runbooks, capacity, dependency limits, rollback, restores): separate blockers tied to a failure mode from risks accepted with an owner and a date.',
        relevance: 'expected',
      },
      {
        id: 'prr-evidence',
        level: 4,
        text: 'Ask for evidence instead of claims: a restore or failover that was exercised and timed, a load test against the expected peak, an alert that fired in a drill.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['requirements-and-nfrs'],
    related: ['capacity-and-headroom', 'deployment-strategies', 'availability-redundancy', 'managed-service-semantics'],
    resources: [
      { kind: 'primer', id: 'sre/reliability-targets' },
      { kind: 'primer', id: 'sre/incident-recovery' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'sysdesign-scaling-013',
        objective: 'prr-blockers',
        dimensions: [
          'application',
          'communication',
        ],
      },
      { kind: 'question', id: 'sre-targets-010', objective: 'prr-blockers', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'sre-targets-009', objective: 'prr-blockers', dimensions: ['application', 'communication'] },
      { kind: 'question', id: 'sre-incidents-008', objective: 'prr-evidence', dimensions: ['application', 'transfer', 'communication'] },
    ],
    readings: [
      { title: 'Site Reliability Engineering, chapter 32: The Evolving SRE Engagement Model', url: 'https://sre.google/sre-book/evolving-sre-engagement-model/', kind: 'book' },
      { title: 'Site Reliability Engineering, chapter 27: Reliable Product Launches at Scale', url: 'https://sre.google/sre-book/reliable-product-launches/', kind: 'book' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '83d394c94a6eaaea',
      limitations:
        "Reviewed earlier (2026-12-12); that review's scope still applies. Part 7A added assessment sysdesign-scaling-013 (prr-blockers); an independent model checked that each linked item genuinely assesses the objective at the stated dimensions. No human review.",
    },
  },
  {
    id: 'infrastructure-as-code',
    title: 'Infrastructure as code: state, plans and drift',
    aliases: ['IaC', 'Terraform', 'terraform plan', 'state file', 'state locking', 'drift', 'prevent_destroy', 'create_before_destroy', 'forces replacement'],
    domain: 'linux-infrastructure',
    summary:
      'Infrastructure as code declares the desired infrastructure in reviewed files. A tool such as Terraform keeps a state that maps the code to real resources, plans the actions that make reality match the code, and applies them. The plan is the review artefact: it shows creates, in-place updates, replacements, destroys and changes made outside the tool.',
    modules: [{ module: 'infrastructure', subtopic: 'delivery-cloud' }],
    objectives: [
      {
        id: 'iac-state-drift',
        level: 2,
        text: 'Explain the state file and what a normal plan does (refresh, compare with the configuration, propose actions), and predict that the next apply reverts a manual change to a managed resource.',
        relevance: 'expected',
      },
      {
        id: 'iac-plan-review',
        level: 3,
        text: 'Review a plan: tell an in-place update from a replacement, find the attribute that forces it, protect stateful resources (prevent_destroy, deletion protection, retained backups, a planned migration), and resolve drift.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['deployment-strategies', 'managed-service-semantics', 'application-configuration'],
    resources: [
      { kind: 'primer', id: 'infrastructure/delivery-cloud' },
      { kind: 'flashcard', id: 'concept-infra-iac-drift' },
    ],
    assessments: [
      { kind: 'question', id: 'infra-delivery-005', objective: 'iac-state-drift', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'infra-delivery-010', objective: 'iac-plan-review', dimensions: ['application', 'troubleshooting', 'communication'] },
      { kind: 'question', id: 'infra-delivery-026', objective: 'iac-plan-review', dimensions: ['troubleshooting', 'application'] },
    ],
    readings: [
      { title: 'Terraform documentation: terraform plan command', url: 'https://developer.hashicorp.com/terraform/cli/commands/plan', kind: 'official' },
      { title: 'Terraform documentation: The lifecycle meta-argument', url: 'https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle', kind: 'official' },
      { title: 'Terraform documentation: State locking', url: 'https://developer.hashicorp.com/terraform/language/state/locking', kind: 'official' },
      { title: 'Terraform tutorial: Manage resource drift', url: 'https://developer.hashicorp.com/terraform/tutorials/state/resource-drift', kind: 'official' },
    ],
    versions: [{ tech: 'Terraform', range: '1.x', note: 'plan refreshes by default; -refresh-only needs 0.15.4 or later and -replace needs 0.15.2 or later.' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'ab37b35401f977bb',
      limitations:
        "Reviewed 2026-12-12 (Terraform, AWS and SRE book sources; findings re-reviewed twice); that scope still applies. Part 7E mapped infra-delivery-026 to iac-plan-review; an independent model checked the fit (it tests an address change, not a replacing attribute). No human review.",
    },
  },
  {
    id: 'managed-service-semantics',
    title: 'Managed services: guarantees, limits and shared responsibility',
    aliases: ['managed database', 'managed services', 'shared responsibility model', 'DBaaS', 'failover', 'point-in-time recovery', 'PITR', 'quotas', 'throttling'],
    domain: 'linux-infrastructure',
    summary:
      'A managed service moves operating work such as patching, backups and failover to a provider, but not the responsibility for the outcome. Its guarantees and limits are in the provider documentation: failover takes time and drops connections, backups and point-in-time recovery depend on the plan, quotas throttle clients, and data, access and client behaviour stay with the customer.',
    modules: [
      { module: 'infrastructure', subtopic: 'delivery-cloud' },
      { module: 'sre', subtopic: 'incident-recovery' },
    ],
    objectives: [
      {
        id: 'ms-failure',
        level: 2,
        text: 'State what a managed database with a standby in another zone protects against and what it does not: zone or host loss versus a bad change, a regional outage or a faulty release.',
        relevance: 'expected',
      },
      {
        id: 'ms-tradeoff',
        level: 3,
        text: 'Decide between a managed and a self-hosted data store by total cost, operating duties, limits of the offering and exit cost, and record the assumptions.',
        relevance: 'expected',
      },
      {
        id: 'ms-limits',
        level: 3,
        text: 'For a managed queue, cache or database, separate what the provider guarantees from what it does not, and design client behaviour (backoff on throttling, reconnection, idempotency, exports) for quotas and failover.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['availability-redundancy'],
    related: ['infrastructure-as-code', 'rate-limiting', 'retries-backoff', 'production-readiness'],
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    assessments: [
      { kind: 'question', id: 'infra-delivery-004', objective: 'ms-failure', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'infra-delivery-003', objective: 'ms-tradeoff', dimensions: ['application', 'communication'] },
      { kind: 'question', id: 'infra-delivery-011', objective: 'ms-limits', dimensions: ['application', 'transfer', 'communication'] },
    ],
    readings: [
      { title: 'AWS documentation: Failing over a Multi-AZ DB instance for Amazon RDS', url: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html', kind: 'official' },
      { title: 'Supabase documentation: Database backups', url: 'https://supabase.com/docs/guides/platform/backups', kind: 'official' },
      { title: 'Supabase documentation: Shared responsibility model', url: 'https://supabase.com/docs/guides/deployment/shared-responsibility-model', kind: 'official' },
      { title: 'Supabase documentation: Auth rate limits', url: 'https://supabase.com/docs/guides/auth/rate-limits', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: '0b86591f3ced9b00',
    },
  },
])
