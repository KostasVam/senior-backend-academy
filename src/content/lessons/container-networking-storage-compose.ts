import { defineLessons } from '../define'

/**
 * Part 7E, section "Linux mechanisms and containers": how containers find each other and the
 * host, where their data lives, and how Compose starts a stack with health checks and limits. It
 * builds on containers-from-linux-mechanisms (network and mount namespaces, cgroup limits),
 * linux-shell-files-and-host-tools (bind addresses, dig, ss) and the networking lessons, and does
 * not repeat them. The timings in the worked example follow the documented health check rules under
 * a stated simplification. The executable practice is labs 1 and 2 of the cloud-platform-lab
 * project, which have not been run for this lesson.
 */
export default defineLessons([
  {
    id: 'container-networking-storage-compose',
    title: 'Container networking, storage and Compose',
    objectives: [
      { concept: 'container-images', objective: 'cont-image-layers' },
      { concept: 'container-images', objective: 'cont-network-publish' },
      { concept: 'container-images', objective: 'cont-storage-compose' },
    ],
    level: 2,
    prerequisites: ['container-isolation', 'dns-resolution', 'tcp-connection', 'network-diagnostic-tools', 'files-and-directories'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['container-isolation', 'dns-resolution', 'tcp-connection', 'network-diagnostic-tools', 'files-and-directories'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: files written inside a running container',
        items: [{ kind: 'question', id: 'infra-containers-004' }],
      },
      {
        id: 'networks',
        type: 'explanation',
        title: 'Networks, names and published ports',
        depths: {
          refresher: [
            '- Each container has its own network namespace: `localhost` inside it is the container itself.',
            '- On a **user-defined** network (every Compose project gets one) containers resolve each other by **name or alias** through Docker’s embedded DNS server at `127.0.0.11`. On the default `bridge` network they cannot refer to each other by name.',
            '- Containers on the same network reach each other on **all** ports; containers on different networks do not reach each other.',
            '- `-p 8080:8080` publishes on **all host addresses** (`0.0.0.0` and `[::]`). Docker calls publishing insecure by default. `-p 127.0.0.1:8080:8080` limits it to the host.',
            '- `EXPOSE` only documents a port. Nothing is published without `-p` (or `-P`).',
          ].join('\n'),
          foundational: [
            'The previous lesson showed that a container has its own network namespace: its own interfaces, routing table and ports. Everything about container networking follows from how those namespaces are connected.',
            '',
            '**Bridge networks.** By default Docker connects a container to a virtual bridge on the host, gives it a private address and lets it reach the outside through address translation. A **user-defined** bridge network, created with `docker network create` or automatically for every Compose project, adds what applications need: containers on it can resolve each other by name or alias, and Docker’s networking documentation gives the embedded DNS server’s address as `127.0.0.11`. Containers on the legacy default `bridge` network receive a copy of the host’s `/etc/resolv.conf` and cannot refer to each other by name. All ports of a container are reachable from other containers on the same network; containers on different networks are isolated from each other.',
            '',
            '**`localhost` is per container.** A connection string with `localhost:5432` in the API container looks for PostgreSQL inside the API container. The database is reached by its service name, `db:5432`. Containers share `localhost` only when they share a network namespace, which Compose can arrange with `network_mode: "service:api"`, as a debugging sidecar in lab 1 of the cloud-platform-lab project does, and which every container of a Kubernetes Pod does.',
            '',
            '**Publishing.** Nothing outside the container’s networks can reach it until a port is **published**. `-p 8080:80` (Compose: `"8080:80"`) maps host port 8080 to container port 80 on **all host addresses**. Docker’s port-publishing page calls this insecure by default, because the port is then reachable from other machines, and the Compose reference warns that it bypasses host firewall rules. Add an address, `-p 127.0.0.1:8080:80`, and only the host can connect. In the other direction, Docker on Linux does not let remote hosts reach container addresses directly by default; they reach only published ports. `EXPOSE` in an image publishes nothing; it records the port.',
            '',
            '**Docker Desktop.** The same rules apply inside its Linux VM, and Docker Desktop’s backend process listens on the published port on the PC and forwards into the VM. A browser on the PC reaches only published ports.',
            '',
            '**Common misconceptions.** `EXPOSE` does not open a port. A port published without an address is not local to the machine. And the default bridge is not the same as a user-defined network: it has no name resolution.',
          ].join('\n'),
          production: [
            '- **Publish only what a person or another host must reach**, and bind development ports to `127.0.0.1`.',
            '- **Never publish database ports** on shared or cloud hosts; reach them from containers on the same network.',
            '- **Use service names, not addresses**, in configuration: addresses change when containers are recreated.',
            '- **Diagnose by layer:** `dig <name>` in a container on the network, `ss -ltn` in the target’s namespace, then `curl`.',
          ].join('\n'),
        },
        simplifications: [
          'Overlay, host, macvlan and none network drivers are not covered.',
          'IPv6 publishing and the daemon options that change the default binding address are only mentioned.',
          'Address translation and packet filtering rules are described by their effect, not their implementation.',
        ],
      },
      {
        id: 'recall-connections',
        type: 'recall',
        title: 'Recall: which connections work between containers and the host',
        item: { kind: 'question', id: 'infra-containers-005' },
      },
      {
        id: 'reachability-table',
        type: 'diagram',
        title: 'Who can reach what in a small Compose project',
        purpose:
          'Notice that every answer follows from two facts: which network namespace the caller is in, and whether the port is published and on which address.',
        exhibit: {
          id: 'compose-reachability',
          kind: 'table',
          title: 'A Compose project with `api` (ports `"127.0.0.1:8080:8080"`) and `db` (no ports), on Linux',
          columns: ['Caller', 'Target', 'Works?', 'Why'],
          rows: [
            ['`api` container', '`db:5432`', 'Yes', 'Same project network; the embedded DNS resolves the service name'],
            ['`api` container', '`localhost:5432`', 'No', '`localhost` is the `api` container’s own namespace'],
            ['Browser on the host', '`localhost:8080`', 'Yes', 'Published on 127.0.0.1'],
            ['Browser on the host', '`localhost:5432`', 'No', 'Port 5432 of `db` is not published'],
            ['Another machine', '`<host address>:8080`', 'No', 'Published on loopback only'],
            ['Container on another project’s network', '`db:5432`', 'No', 'Different network: no name resolution and no route'],
          ],
          caption: 'Change `"127.0.0.1:8080:8080"` to `"8080:8080"` and the fifth row becomes Yes.',
        },
        alt: 'A table for a Compose project on Linux with an api service published as 127.0.0.1:8080:8080 and a db service with no published ports. From the api container, db:5432 works because both are on the project network and the embedded DNS resolves the name, while localhost:5432 does not, because localhost is the api container itself. From a browser on the host, localhost:8080 works because it is published on 127.0.0.1, while localhost:5432 does not, because the database port is not published. Another machine cannot reach port 8080, because it is published on loopback only. A container on another project network cannot reach db:5432, because it is a different network without name resolution or a route. The caption says that publishing as 8080:8080 would make the port reachable from another machine.',
      },
      {
        id: 'apply-compose-file',
        type: 'application',
        title: 'Application: completing a Compose file for an API and its database',
        item: { kind: 'question', id: 'infra-containers-026' },
      },
      {
        id: 'storage',
        type: 'explanation',
        title: 'Where data lives: writable layer, volumes, bind mounts, tmpfs and secrets',
        depths: {
          refresher: [
            '- **Writable layer:** the default. Written files belong to the container and are deleted with it.',
            '- **Named volume:** managed by Docker, survives container removal. An empty volume mounted over a directory gets the image’s files copied into it.',
            '- **Bind mount:** a host path in the container. It hides what the image had at that path and is writable by default (`:ro` to prevent it).',
            '- **tmpfs:** in memory, not on a filesystem, gone with the container. The kernel can still write it to swap.',
            '- **Compose secret:** a file mounted read-only at `/run/secrets/<name>`.',
            '- `docker compose down` keeps named volumes; `down -v` deletes them.',
          ].join('\n'),
          foundational: [
            'Files a container writes go to its **writable layer** unless a mount says otherwise. Docker’s storage documentation says data in the container layer does not persist when the container is destroyed, and every replacement of a container, which on Kubernetes means every rollout and reschedule, is a new container. The writable layer is for data nobody needs afterwards.',
            '',
            '**Volumes** are storage managed by the Docker daemon. They live outside the container, survive its removal and are the place for databases. A named volume is found again by name, so `docker compose down` followed by `up` reattaches the same data; `down` removes containers and networks but not named volumes unless you add `-v`. An **anonymous** volume has no name to find it by. When an empty volume is mounted over a directory that already has files in the image, Docker copies those files into the volume first, which is convenient once and confusing later, because a newer image does not refresh a volume that already has content.',
            '',
            '**Bind mounts** link a host path into the container. They are for files you want on both sides, such as source code during development. A bind mount over a non-empty directory obscures the image’s files there, and it is writable by default; add `:ro` when the container should only read. On Docker Desktop they also cross from the PC’s file system into the Linux VM, which Docker’s settings documentation says adds overhead; databases do much better in named volumes.',
            '',
            '**tmpfs mounts** keep files in the host’s memory rather than on a filesystem, which suits short-lived sensitive files; Docker’s tmpfs documentation warns that the data may still be written to swap, so on a host with swap they are not guaranteed to stay off disk. **Compose secrets** mount a file read-only at `/run/secrets/<name>`: the value is in no image layer and no environment variable. Outside Swarm the secret is a file on the host, so whoever can read that file has the secret; lab 2 of the cloud-platform-lab project uses this for its database password and says so.',
            '',
            'A volume keeps data across container replacement; it is not a backup. Recreating a container is not recovery from data loss, and `down -v` deletes the data for good.',
            '',
            '**Common misconceptions.** Stopping a container does not delete its writable layer; removing it does. `docker compose down` does not delete named volumes. And a bind mount is not read-only unless you say so.',
          ].join('\n'),
          production: [
            '- **Decide each path’s storage on purpose**: data on volumes, code on bind mounts in development only, secrets as files, scratch on tmpfs or the writable layer.',
            '- **Make the root filesystem read-only** (`read_only: true`) with tmpfs for the paths that must be writable, so stray writes fail loudly.',
            '- **Treat `down -v` and volume removal as destructive** and back up volumes that matter with a real backup.',
            '- **Plan ownership with the image user**: a non-root UID must own or be allowed to write the volume.',
          ].join('\n'),
        },
        simplifications: [
          'Volume drivers, named pipes and Swarm secrets are not covered.',
          'Storage drivers and copy-on-write cost are mentioned only through the quick-check question.',
          'Backup of volumes belongs to the database backup lesson.',
        ],
      },
      {
        id: 'apply-storage',
        type: 'application',
        title: 'Application: choosing where a container keeps each kind of data',
        item: { kind: 'question', id: 'infra-containers-024' },
      },
      {
        id: 'health-order-limits',
        type: 'explanation',
        title: 'Health checks, start order and resource limits in Compose',
        depths: {
          refresher: [
            '- A **health check** runs a command in the container: exit 0 is healthy, 1 unhealthy. Status starts as `starting`. After `retries` consecutive failures it is `unhealthy`.',
            '- Defaults: `interval` 30 s, `timeout` 30 s, `retries` 3, `start_period` 0 s, `start_interval` 5 s. Failures during the start period do not count.',
            '- Compose waits only until a dependency is **running**, unless `depends_on` sets `condition: service_healthy` (or `service_completed_successfully` for one-off jobs such as migrations).',
            '- Start order is checked at start-up only. A dependency that restarts later is the service’s problem.',
            '- `mem_limit`, `cpus` and `pids_limit` become the container’s cgroup limits; `stop_grace_period` defaults to 10 s; `init: true` adds an init process.',
          ].join('\n'),
          foundational: [
            '**Health checks.** A `HEALTHCHECK` in the image, or `healthcheck:` in Compose, which overrides it, is a command Docker runs inside the container. Exit status 0 means healthy and 1 unhealthy. The status starts as `starting`; the Dockerfile reference says the check first runs `interval` seconds after the container starts and then `interval` seconds after each previous check completes, a run longer than `timeout` counts as a failure, and `retries` consecutive failures make the container `unhealthy`. A `start_period` gives a slow starter time: failures in it are not counted, and checks in it run every `start_interval`. The output of the last checks is kept and shown by `docker inspect`. A good check tests what dependants need, such as `pg_isready` for PostgreSQL, using a tool that the image actually contains.',
            '',
            '**Start order is not readiness.** The Compose documentation is explicit: on start-up, Compose does not wait until a container is ready, only until it is running. `depends_on` with `condition: service_healthy` makes it wait for the health check; `service_completed_successfully` waits for a job such as a migration to exit with success. That ordering happens during `docker compose up`. If the database restarts at noon, `depends_on` does nothing for the API, so the API still needs connection retries with backoff, timeouts and a pool that replaces broken connections. Kubernetes has no `depends_on` at all between workloads, which makes the same point more bluntly.',
            '',
            '**Limits.** `mem_limit`, `cpus` and `pids_limit` set the container’s memory, CPU and process limits, the cgroup files of the first lesson; the Compose reference requires them to agree with `deploy.resources` when both are set. A Java service without a memory limit sizes its heap from the whole host or VM. `stop_grace_period` (default 10 s) is how long Compose waits after the stop signal before `SIGKILL`; set it longer than the application’s own shutdown phase. `init: true` runs an init process as PID 1.',
            '',
            '**Common misconceptions.** A healthy dependency at start-up is not a dependency that stays available. A health check that tests something irrelevant, such as a directory existing, passes too early. And a stack without memory limits is not "unlimited"; it competes for the host’s or VM’s memory.',
          ].join('\n'),
          production: [
            '- **Gate start-up on health, and still write the retries.** The gate keeps logs quiet; the retries keep the service correct.',
            '- **Run migrations as a one-off service** with `service_completed_successfully`, not at every start of every replica.',
            '- **Give every service a memory limit** and a stop grace period that fits its shutdown.',
          ].join('\n'),
        },
        simplifications: [
          'Restart policies and what Docker Engine itself does with an unhealthy container are not covered.',
          'Swarm-only `deploy` options are not described.',
          'Kubernetes probes are covered by the Kubernetes lessons; here they appear only as a contrast.',
        ],
      },
      {
        id: 'worked-health-timeline',
        type: 'worked-example',
        title: 'Worked example: when does the API start, and when would it give up?',
        problem:
          'In a Compose file, `db` (PostgreSQL) has `healthcheck: { test: ["CMD-SHELL", "pg_isready -U postgres"], interval: 2s, timeout: 3s, retries: 30 }` and no start period, and `api` has `depends_on: { db: { condition: service_healthy } }`. PostgreSQL begins accepting connections 7.3 s after its container starts. When does Compose start `api`? And if PostgreSQL never became ready, when would `db` be marked unhealthy?',
        assumptions: [
          'Each run of `pg_isready` completes in a negligible time, so checks happen at 2 s, 4 s, 6 s and so on after the container starts.',
          'Time is measured from the start of the `db` container.',
          'No start period is set, so every failure counts towards `retries`.',
        ],
        steps: [
          {
            text: 'List the check times: the first runs `interval` (2 s) after the start, each next one 2 s after the previous completes: 2, 4, 6, 8 s, …',
            why: 'This is the documented schedule. A health status changes only when a check runs, so readiness is observed at the next check, not at the moment it happens.',
            state: 'checks at 2, 4, 6, 8, … s',
          },
          {
            text: 'Find the first passing check: the checks at 2, 4 and 6 s fail, because PostgreSQL is not ready until 7.3 s. The check at 8 s passes and `db` becomes healthy, so Compose creates `api` at about 8 s.',
            why: 'With `service_healthy`, Compose waits for the status, not for the server. The 0.7 s between 7.3 s and 8 s is the cost of sampling.',
            state: 'failures at 2, 4, 6 s · healthy at 8 s · api starts ≈ 8 s',
          },
          {
            text: 'Now suppose PostgreSQL never becomes ready. Work out when the 30th consecutive failure happens.',
            why: 'Unhealthy needs `retries` consecutive failures, and the failures arrive one per interval, so the time is the interval multiplied by the retries.',
            learnerCompletes: true,
            state: '30 failures × 2 s = 60 s: `db` is unhealthy at 60 s and `api` is never started',
          },
        ],
        result:
          'The API starts at about 8 s, the first check after PostgreSQL is ready. If the database never became ready, `db` would turn unhealthy after 60 s and the dependent service would not be started. After start-up, the gate plays no further part.',
        incorrectApproach: {
          approach: 'Drop the health check and put `sleep 10` before the Java command in the API’s entrypoint, because the database is always ready within 10 seconds.',
          whyItFails:
            'A fixed sleep waits too long when the database is quick and not long enough when it is slow, for example on a cold start or a laptop under load. It also adds a shell as PID 1 unless the script ends in `exec`, and it does nothing when the database restarts later.',
        },
        next: { kind: 'question', id: 'infra-containers-027' },
      },
      {
        id: 'transfer-readiness',
        type: 'transfer',
        title: 'Transfer: start order is not readiness',
        item: { kind: 'question', id: 'infra-containers-027' },
        shift:
          'The question moves from configuring Compose to judging a teammate’s claim and carrying the same concern to Kubernetes, which has no start ordering between workloads.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          '`localhost` is the container itself. On a user-defined network, which every Compose project has, containers reach each other by service name through Docker’s embedded DNS.',
          'Publishing without an address binds on all host addresses; bind development ports to `127.0.0.1`. `EXPOSE` publishes nothing.',
          'The writable layer dies with the container. Named volumes survive `docker compose down`; `down -v` deletes them. A volume is not a backup.',
          'Bind mounts are for files shared with the host, writable unless `:ro`; tmpfs keeps files in memory; Compose secrets are read-only files under `/run/secrets`.',
          'A health check samples one condition every interval; `retries` consecutive failures make the container unhealthy.',
          '`depends_on` with `service_healthy` orders start-up only. The service must still retry when a dependency disappears later.',
          'Set `mem_limit`, `cpus` and a `stop_grace_period` that fits the shutdown; they become the cgroup limits and the stop timeout.',
        ],
      },
    ],
    completion: {
      attempt: ['quick-check', 'recall-connections', 'apply-compose-file', 'apply-storage', 'transfer-readiness'],
    },
    resources: [
      { kind: 'lesson', id: 'containers-from-linux-mechanisms' },
      { kind: 'lesson', id: 'container-image-engineering' },
      { kind: 'lesson', id: 'linux-shell-files-and-host-tools' },
      { kind: 'primer', id: 'infrastructure/containers' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'cf4f209fc7e3b289',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
])
