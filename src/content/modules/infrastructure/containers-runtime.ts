import { code, defineQuestions } from '@/content/define'

export default defineQuestions('infrastructure', 'containers', [
  {
    id: 'infra-containers-004',
    tags: ['writable-layer', 'copy-on-write', 'container-lifecycle', 'image-layers'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Files written inside a running container',
    prompt:
      'Two containers, `report-a` and `report-b`, are started from the same image `reports:1.4`. No volumes are mounted. While running, `report-a` writes 200 MB of temporary export files to `/var/tmp/exports`.\n\nLater `report-a` is stopped with `docker stop`, started again with `docker start`, and finally removed with `docker rm`. Which statement describes what happens to the files?',
    options: [
      {
        id: 'own-layer',
        text: '`report-b` never sees the files. They survive the stop and start of `report-a`, disappear with `docker rm`, and the image is unchanged throughout.',
        rationale:
          'Correct. Each container gets its own thin writable layer on top of the shared read-only image layers. That layer belongs to the container, so it lives as long as the container object exists, across stops and starts, and is deleted with it.',
      },
      {
        id: 'shared',
        text: 'Both containers see the files at once, because containers created from the same image share one filesystem through the image layers.',
        rationale:
          'They share the read-only image layers, not a writable filesystem. A write goes into the writing container\'s own layer and is invisible to every other container.',
      },
      {
        id: 'lost-on-stop',
        text: 'The files are lost at `docker stop`, because a container\'s filesystem exists only for as long as its main process is running.',
        rationale:
          'Stopping ends the processes but keeps the container and its writable layer. That is why `docker start` finds the files again and why stopped containers still use disk space.',
      },
      {
        id: 'into-image',
        text: 'The files are written into the top layer of `reports:1.4`, so every new container from that image starts with them until the image is rebuilt.',
        rationale:
          'Image layers are immutable and content-addressed. Only an explicit `docker commit` would turn a container\'s writable layer into a new image layer, and even then under a new image ID.',
      },
    ],
    answer: 'own-layer',
    explanation:
      'An image is a stack of **read-only layers**. When a container is created, the runtime adds a **writable container layer** on top and presents the union of all layers as the root filesystem (with the `overlay2` storage driver this is an overlay mount).\n\n- Writing a new file puts it in the writable layer.\n- Modifying a file that exists in an image layer first **copies it up** into the writable layer (copy-on-write); the image layer is never changed.\n- Many containers can share the same image layers because none of them can change them.\n\nThe writable layer belongs to the **container object**, not to its process. `docker stop` ends the process and keeps the layer; `docker start` reuses it; `docker rm` deletes the container and its layer. The image `reports:1.4` is the same before and after, so `report-b` and every future container start from the same content.',
    productionImplications:
      'The writable layer is the wrong place for data. It disappears when the container is replaced, which on Kubernetes happens at every rollout, reschedule and restart of the Pod. Writes to it go through the storage driver and copy-up, which is slower than a volume, and large writes fill the node\'s disk: on Kubernetes that counts as ephemeral storage, and a container that exceeds its ephemeral-storage limit, or a node under disk pressure, gets Pods evicted. Put scratch data on a volume (`emptyDir`, optionally memory-backed), put durable data on a persistent volume or in object storage, and consider `readOnlyRootFilesystem: true` so that accidental writes fail loudly instead of filling disks.',
    misconceptions: [
      {
        claim: 'Stopping a container throws away everything it wrote.',
        correction:
          'Stopping keeps the writable layer. Removing the container deletes it. On Kubernetes the distinction rarely helps, because a restarted or rescheduled container is a new container with a fresh layer.',
      },
      {
        claim: 'A running container can change the image it was started from.',
        correction:
          'Image layers are read-only. Changes live in the container layer, and only an explicit commit or a new build creates a new image.',
      },
    ],
    modelAnswer:
      'Containers share the read-only layers of their image, and each one gets its own writable layer on top, assembled with an overlay filesystem. The export files go into report-a\'s writable layer, so report-b never sees them and the image does not change. That layer belongs to the container object, not the process, so it survives stop and start and is deleted with docker rm. In practice that means nothing important should be written there: on Kubernetes every restart is a new container, so I use emptyDir for scratch space and real volumes or object storage for anything that must survive.',
    followUps: [
      {
        prompt: 'A container modifies one line of a 300 MB file that is part of its image. What does that cost, and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'Copy-on-write: the whole file is copied up from the image layer into the writable layer before the change',
          'The first write is slow and the container now uses an extra 300 MB of disk',
          'The image layer still holds the original, unchanged',
          'Large files that are modified at run time belong on a volume',
        ],
      },
      {
        prompt: 'A Pod is evicted with the message that the node was low on ephemeral storage. How do container writes relate to that, and what do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'The kubelet counts the writable layer, container logs and emptyDir volumes as ephemeral storage',
          'Under disk pressure the kubelet evicts Pods, starting with those using the most beyond their requests',
          'Set ephemeral-storage requests and limits so that scheduling and eviction are predictable',
          'Move large scratch data to a sized volume or object storage, and make the root filesystem read-only',
        ],
      },
    ],
    prerequisites: ['Docker images and containers'],
    versions: [],
    references: [
      { title: 'Docker documentation: Storage drivers (images, layers and the container layer)', url: 'https://docs.docker.com/engine/storage/drivers/', kind: 'official' },
      { title: 'Docker documentation: Volumes', url: 'https://docs.docker.com/engine/storage/volumes/', kind: 'official' },
      { title: 'Kubernetes documentation: Local ephemeral storage', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/#local-ephemeral-storage', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-containers-005',
    tags: ['container-networking', 'bridge-network', 'port-publishing', 'docker-dns', 'expose'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Which connections work between these containers and the host',
    prompt:
      'On a single Linux host with Docker Engine and default daemon settings, a developer runs the commands shown. The `orders-api` image declares `EXPOSE 8080` and listens on port 8080; the PostgreSQL image declares `EXPOSE 5432`.\n\nWhich statements are correct? Select all that apply.',
    exhibits: [
      {
        id: 'commands',
        kind: 'code',
        language: 'bash',
        code: code`
          docker network create shop-net
          docker run -d --name orders-db --network shop-net -e POSTGRES_PASSWORD=example postgres:17
          docker run -d --name orders-api --network shop-net -p 8080:8080 orders-api:3.2
          docker run -d --name legacy-report reports:1.4
        `,
      },
    ],
    options: [
      {
        id: 'dns',
        text: '`orders-api` can connect to the database at `orders-db:5432`, because both are on a user-defined network.',
        rationale:
          'Correct. On a user-defined network Docker runs an embedded DNS server that resolves container names to their addresses on that network, and containers on the same network can reach each other on any port.',
      },
      {
        id: 'host-ports',
        text: 'A process on the host can reach the API at `localhost:8080`, but not PostgreSQL at `localhost:5432`, because only 8080 is published.',
        rationale:
          'Correct. `-p 8080:8080` publishes the API port on the host. Nothing publishes 5432, so no host port forwards to the database; `EXPOSE` alone does not publish.',
      },
      {
        id: 'all-interfaces',
        text: 'Because `-p 8080:8080` gives no host address, the API is reachable from other machines that can reach the host, unless a firewall blocks it.',
        rationale:
          'Correct. Without an address, a published port binds on all host interfaces. Use `-p 127.0.0.1:8080:8080` to restrict it to the host. Docker inserts its own packet-filter rules, so host firewall front ends that manage only the INPUT chain may not block it.',
      },
      {
        id: 'legacy',
        text: '`legacy-report` can connect to `orders-db:5432`, because every container on a host is attached to the default bridge network.',
        rationale:
          '`legacy-report` is on the default `bridge` network and `orders-db` is only on `shop-net`. The networks are isolated from each other, and the default bridge does not resolve container names at all.',
      },
      {
        id: 'localhost',
        text: 'Inside `orders-api`, `jdbc:postgresql://localhost:5432/orders` reaches the database, because both containers run on the same host.',
        rationale:
          'Each container has its own network namespace, so `localhost` inside `orders-api` is the container itself. Nothing listens on 5432 there, and the connection is refused.',
      },
      {
        id: 'expose',
        text: 'Because the PostgreSQL image declares `EXPOSE 5432`, other machines can connect to the database through the host on port 5432.',
        rationale:
          '`EXPOSE` is metadata that documents a port. It publishes nothing unless the container is started with `-P`, which maps exposed ports to random host ports.',
      },
    ],
    answer: ['dns', 'host-ports', 'all-interfaces'],
    explanation:
      'Three mechanisms decide what can reach a container.\n\n**Network namespaces.** Every container has its own network stack, so `localhost` always means "this container". Two containers talk over a network they are both attached to.\n\n**Docker networks.** A user-defined bridge network (`docker network create`) connects its members and provides name resolution through Docker\'s embedded DNS, so `orders-api` finds `orders-db` by name. The default `bridge` network, used when no `--network` is given, offers no name resolution between containers, and containers on different bridge networks cannot reach each other unless one is connected to both.\n\n**Publishing.** `EXPOSE` only records which port the image listens on. A port becomes reachable from outside the container\'s networks only when it is **published** with `-p` (or `-P`). A published port without an explicit host address binds on all interfaces, which makes it reachable from the network, not only from the host.',
    productionImplications:
      'The "it works on my laptop" cases often come from `localhost` in connection strings, which works when the database runs directly on the host and fails in a container. In Docker Compose every project gets a user-defined network, which is why service names resolve there; on Kubernetes the equivalent is the Service DNS name. Treat published ports as public: binding a development database with `-p 5432:5432` on a cloud VM exposes it to the internet if the security group allows it, and Docker\'s rules can bypass host firewall tools. Publish only what must be reachable, and bind administrative ports to `127.0.0.1`.',
    misconceptions: [
      {
        claim: '`EXPOSE` in a Dockerfile opens the port to the outside.',
        correction: 'It is documentation and a hint for `-P`. Only publishing with `-p` or `-P` makes a port reachable through the host.',
      },
      {
        claim: 'Containers on the same host can reach each other through `localhost`.',
        correction: 'Each container has its own network namespace. Containers talk through a shared network by name or IP address; only containers that share a network namespace, such as those in one Kubernetes Pod, share `localhost`.',
      },
    ],
    modelAnswer:
      'Each container has its own network namespace, so localhost inside the API container is the API container itself; it reaches the database by name because both are on a user-defined network, where Docker\'s embedded DNS resolves container names. The legacy container sits on the default bridge, which is a different network and has no name resolution, so it cannot reach the database. From the host only the published port works: 8080 is mapped, 5432 is only exposed, and EXPOSE is just metadata. And since the mapping has no host address, 8080 is bound on all interfaces, so other machines can reach it too unless something in front blocks it.',
    followUps: [
      {
        prompt: 'In a Kubernetes Pod with an application container and a sidecar proxy, the application calls the proxy at `localhost:15001`. Why does that work there, when it fails between two Docker containers?',
        difficulty: 'intermediate',
        keyPoints: [
          'All containers in a Pod share one network namespace, created by the Pod sandbox',
          'They share localhost and the port space, so two containers in a Pod cannot listen on the same port',
          'Separate Docker containers have separate namespaces unless started with --network container:<name>',
          'Communication between Pods goes through Pod IPs or Service names, never localhost',
        ],
      },
      {
        prompt: 'A database container on a cloud VM was published with `-p 5432:5432` and was found by an internet scanner, although the host firewall tool showed port 5432 as blocked. Explain how that can happen and how you would prevent it.',
        difficulty: 'advanced',
        keyPoints: [
          'Docker programs its own NAT and forwarding rules; published traffic is forwarded to the container and does not pass the INPUT rules many firewall front ends manage',
          'The published port bound on all interfaces because no host address was given',
          'Bind to 127.0.0.1 or a private interface, or do not publish and use a private network',
          'Control exposure at the cloud security group or with rules in the DOCKER-USER chain, and scan your own hosts',
        ],
      },
    ],
    prerequisites: ['Network namespaces', 'Docker networks', 'TCP ports'],
    versions: [{ tech: 'Docker Engine', range: '23.0+', note: 'Default bridge and user-defined bridge behaviour has been stable for many releases.' }],
    references: [
      { title: 'Docker documentation: Networking overview', url: 'https://docs.docker.com/engine/network/', kind: 'official' },
      { title: 'Docker documentation: Bridge network driver (user-defined versus default bridge)', url: 'https://docs.docker.com/engine/network/drivers/bridge/', kind: 'official' },
      { title: 'Docker documentation: Port publishing and mapping', url: 'https://docs.docker.com/engine/network/port-publishing/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '757384bfba6441ca', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Docker Engine documentation: port publishing and bridge network drivers.' },
  },
  {
    id: 'infra-containers-006',
    tags: ['multi-stage-build', 'buildkit', 'cache-mount', 'exec-form', 'dockerfile'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a multi-stage build for a Maven service',
    prompt:
      'Complete the Dockerfile for `settlement-service`, a Spring Boot application whose `pom.xml` sets `<finalName>app</finalName>`, so that:\n\n- Maven and the JDK stay out of the shipped image,\n- the local Maven repository is reused between builds without becoming part of any layer,\n- the JVM is PID 1 of the container and receives SIGTERM directly.\n\nThe build runs with BuildKit.',
    template: {
      language: 'bash',
      code: code`
        # syntax=docker/dockerfile:1
        FROM maven:3.9-eclipse-temurin-21 {{stage}}
        WORKDIR /src
        COPY pom.xml .
        RUN {{mount}} mvn -q dependency:go-offline
        COPY src ./src
        RUN --mount=type=cache,target=/root/.m2 mvn -q package -DskipTests

        FROM eclipse-temurin:21-jre
        WORKDIR /app
        {{copy}}
        USER 10001
        {{entry}}
      `,
    },
    blanks: [
      {
        id: 'stage',
        options: [
          {
            id: 'as-build',
            text: '`AS build`',
            rationale: 'Correct. `FROM <image> AS <name>` names the stage so that a later stage can copy from it with `--from=build`.',
          },
          {
            id: 'platform',
            text: '`--platform=build`',
            rationale: '`--platform` selects the target platform of the base image, such as `linux/amd64`. It does not name a stage, and it is written before the image name.',
          },
          {
            id: 'label',
            text: '`LABEL stage=build`',
            rationale: '`LABEL` is a separate instruction that adds metadata to the image. It cannot be appended to `FROM`, and labels cannot be referenced by `COPY --from`.',
          },
        ],
        answer: 'as-build',
      },
      {
        id: 'mount',
        options: [
          {
            id: 'cache',
            text: '`--mount=type=cache,target=/root/.m2`',
            rationale:
              'Correct. A cache mount is a directory managed by BuildKit that persists across builds on the same builder and is never written into the layer, so downloads are reused and the image does not carry the repository.',
          },
          {
            id: 'secret',
            text: '`--mount=type=secret,id=m2,target=/root/.m2`',
            rationale: 'A secret mount exposes one file, such as a `settings.xml` with credentials, for the duration of the instruction. It is not a writable directory that persists between builds.',
          },
          {
            id: 'bind',
            text: '`--mount=type=bind,target=/root/.m2`',
            rationale: 'A bind mount exposes files from the build context or another stage, read-only by default. Anything Maven downloads into it is discarded when the instruction ends, so nothing is reused.',
          },
        ],
        answer: 'cache',
      },
      {
        id: 'copy',
        options: [
          {
            id: 'from-stage',
            text: '`COPY --from=build /src/target/app.jar app.jar`',
            rationale: 'Correct. `--from=build` copies from the filesystem of the named stage instead of the build context, so only the jar crosses into the runtime image.',
          },
          {
            id: 'from-context',
            text: '`COPY target/app.jar app.jar`',
            rationale: 'Without `--from`, `COPY` reads from the build context on the client. The jar was built inside the first stage, so the build fails, or it silently ships a stale jar left over from a local build.',
          },
          {
            id: 'run-cp',
            text: '`RUN cp /src/target/app.jar app.jar`',
            rationale: 'Each stage has its own filesystem. The runtime stage starts from the JRE image and has no `/src` directory, so the command fails.',
          },
        ],
        answer: 'from-stage',
      },
      {
        id: 'entry',
        options: [
          {
            id: 'exec-form',
            text: '`ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]`',
            rationale: 'Correct. The exec form starts the JVM directly, without a shell, so it is PID 1 and receives the stop signal.',
          },
          {
            id: 'shell-form',
            text: '`ENTRYPOINT java -XX:MaxRAMPercentage=75 -jar app.jar`',
            rationale:
              'The shell form runs the command through `/bin/sh -c`. Docker documents that this does not pass signals, so the JVM may not be PID 1 and may never see SIGTERM; whether a given shell replaces itself with the command is not something to rely on. The shell form also ignores `CMD` and `docker run` arguments.',
          },
          {
            id: 'run',
            text: '`RUN java -XX:MaxRAMPercentage=75 -jar app.jar`',
            rationale: '`RUN` executes at build time. The application would start during the build and the build would hang or fail; the image would have no start command.',
          },
        ],
        answer: 'exec-form',
      },
    ],
    explanation:
      'A **multi-stage build** has several `FROM` instructions. Each starts a new stage with its own filesystem, and only the last stage becomes the image unless another target is chosen. Naming a stage with `AS build` lets a later stage take exactly what it needs with `COPY --from=build`, so Maven, the JDK, the sources and the downloaded dependencies never reach the runtime image.\n\nThe **cache mount** solves a different problem. Copying `pom.xml` first gives a layer that stays cached while only sources change, but when the POM changes, a plain `RUN mvn ...` would download everything again. `RUN --mount=type=cache,target=/root/.m2` gives Maven a persistent directory that BuildKit keeps between builds on the same builder and that is not part of the layer. The second `RUN` uses the same mount, so the package step finds the dependencies.\n\nThe **exec form** of `ENTRYPOINT` is a JSON array. The runtime starts that program directly as PID 1, so the stop signal reaches the JVM, which runs its shutdown hooks. The shell form wraps the command in `/bin/sh -c`, which Docker documents as not passing signals.',
    productionImplications:
      'Cache mounts live on the builder. Ephemeral CI runners start with an empty builder, so the mount helps only if the builder is persistent or its cache is exported and imported; check the build log for repeated downloads. The runtime stage should be pinned (by version or digest) and rebuilt regularly to pick up JRE and operating system patches. A wrong `ENTRYPOINT` form is invisible in tests and shows up only as slow, unclean shutdowns during rollouts, so verify with `docker stop` that the container exits with code 143 within seconds.',
    misconceptions: [
      {
        claim: 'Cache mounts make the downloaded dependencies part of the image.',
        correction:
          'Cache mount contents are never committed to a layer. They exist only on the builder and only while the instruction runs.',
      },
      {
        claim: 'A later stage can see files from an earlier stage because the stages run in the same container.',
        correction: 'Stages are independent filesystems. Files move between them only through `COPY --from` or mounts.',
      },
    ],
    modelAnswer:
      'I name the first stage with AS build, resolve dependencies with a cache mount on the Maven repository so downloads persist across builds without landing in a layer, and package there. The runtime stage starts from a JRE image and takes only the jar with COPY --from=build; a plain COPY would read from the build context, and a RUN cp cannot see another stage\'s filesystem. Finally I use the exec form of ENTRYPOINT, so the JVM is PID 1 and gets SIGTERM, rather than the shell form, which runs it under sh -c.',
    followUps: [
      {
        prompt: 'The CI pipeline runs every build on a fresh virtual machine. Why are the builds still slow with the cache mount, and what can you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Cache mounts and the layer cache live on the builder, which is new each time',
          'Export and import the layer cache to a registry or the CI cache backend',
          'Cache mounts are not exported with the layer cache; use a persistent builder, or restore the Maven repository from the CI cache into the build',
          'Measure: check which steps report CACHED and how long dependency resolution takes',
        ],
      },
    ],
    prerequisites: ['Image layers and the build cache', 'PID 1 and signals'],
    versions: [
      { tech: 'Docker Engine', range: '23.0+', note: 'BuildKit is the default builder; RUN --mount requires BuildKit.' },
    ],
    references: [
      { title: 'Docker documentation: Multi-stage builds', url: 'https://docs.docker.com/build/building/multi-stage/', kind: 'official' },
      { title: 'Docker documentation: Optimize cache usage in builds (cache mounts)', url: 'https://docs.docker.com/build/cache/optimize/', kind: 'official' },
      { title: 'Dockerfile reference: RUN --mount and ENTRYPOINT', url: 'https://docs.docker.com/reference/dockerfile/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-containers-007',
    tags: ['dockerfile', 'entrypoint', 'cmd', 'arg', 'env'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Dockerfile instructions and what they are for',
    prompt:
      'Match each need with the Dockerfile instruction that serves it. Each instruction is used at most once, and some are not used.',
    left: [
      { id: 'default-args', text: 'Provide default arguments that a user replaces by appending arguments to `docker run <image>`.' },
      { id: 'executable', text: 'Fix the program that always runs, so that arguments given to `docker run` are passed to it.' },
      { id: 'build-value', text: 'Supply a value that is needed only while the image is built, such as the version of a tool to download.' },
      { id: 'runtime-value', text: 'Set a variable that the running application reads from its environment.' },
      { id: 'document-port', text: 'Record which port the application listens on, without making it reachable from the host.' },
    ],
    right: [
      { id: 'cmd', text: '`CMD`' },
      { id: 'entrypoint', text: '`ENTRYPOINT`' },
      { id: 'arg', text: '`ARG`' },
      { id: 'env', text: '`ENV`' },
      { id: 'expose', text: '`EXPOSE`' },
      { id: 'healthcheck', text: '`HEALTHCHECK`' },
      { id: 'volume', text: '`VOLUME`' },
    ],
    pairs: {
      'default-args': 'cmd',
      executable: 'entrypoint',
      'build-value': 'arg',
      'runtime-value': 'env',
      'document-port': 'expose',
    },
    explanation:
      '- **`ENTRYPOINT`** (exec form) sets the executable. Arguments after the image name in `docker run` are appended to it; replacing it requires the explicit `--entrypoint` flag.\n- **`CMD`** supplies defaults. Alone it is the default command; together with an exec-form `ENTRYPOINT` it supplies default arguments. Anything after the image name in `docker run` replaces `CMD` entirely. On Kubernetes, `command` overrides `ENTRYPOINT` and `args` overrides `CMD`.\n- **`ARG`** defines a build-time variable, set with `--build-arg`. It is not present in the environment of the running container. Its value can still persist in image history and provenance, so it is not a place for secrets.\n- **`ENV`** sets an environment variable that is stored in the image configuration and present at run time, in later build steps and in every container.\n- **`EXPOSE`** is metadata about the listening port. Publishing happens at run time with `-p` or `-P`.\n\n`HEALTHCHECK` defines a command Docker runs to judge container health (Kubernetes ignores it and uses probes), and `VOLUME` declares a mount point that gets an anonymous volume.',
    productionImplications:
      'The ENTRYPOINT and CMD split decides how operators can use an image: a fixed entrypoint with default arguments in CMD lets people run `image --help` or a migration subcommand without knowing the full command line. Configuration that differs between environments belongs in run-time environment variables or mounted files, not in `ENV` values baked into the image, because the same image should run unchanged in every environment. Values passed with `ARG` and `ENV` are visible to anyone who can pull the image, so credentials go through BuildKit secret mounts at build time and through the orchestrator\'s secret mechanism at run time.',
    misconceptions: [
      {
        claim: 'An `ARG` value is available to the application at run time.',
        correction: 'It exists only during the build. To make a value visible at run time, copy it into an `ENV` or, better, set it when the container is started.',
      },
      {
        claim: 'Arguments to `docker run` are appended to `CMD`.',
        correction: 'They replace `CMD`. They are appended only to an exec-form `ENTRYPOINT`.',
      },
    ],
    modelAnswer:
      'ENTRYPOINT is the executable that always runs, and run arguments are appended to it. CMD gives defaults: run arguments replace it, and with an entrypoint it acts as the default argument list; on Kubernetes those map to args and command. ARG is a build-time variable that the running container does not see, ENV is stored in the image and present at run time, and EXPOSE only documents the port; publishing happens with -p. HEALTHCHECK and VOLUME do something else entirely. I keep environment-specific configuration and secrets out of both ARG and ENV.',
    followUps: [
      {
        prompt: 'An image has `ENTRYPOINT ["java", "-jar", "app.jar"]` and `CMD ["--spring.profiles.active=prod"]`. What runs for `docker run image --debug`, and for a Kubernetes container that sets only `args: ["--server.port=9090"]`?',
        difficulty: 'intermediate',
        keyPoints: [
          'docker run image --debug runs java -jar app.jar --debug; the prod profile argument from CMD is gone',
          'Kubernetes args replace CMD and keep ENTRYPOINT: java -jar app.jar --server.port=9090',
          'Kubernetes command would replace ENTRYPOINT, and then CMD is ignored unless args is also set',
          'The split lets operators change arguments without restating the executable',
        ],
      },
    ],
    prerequisites: ['Dockerfile basics'],
    versions: [],
    references: [
      { title: 'Dockerfile reference', url: 'https://docs.docker.com/reference/dockerfile/', kind: 'official' },
      { title: 'Docker documentation: Build variables (ARG and ENV)', url: 'https://docs.docker.com/build/building/variables/', kind: 'official' },
      { title: 'Kubernetes documentation: Define a Command and Arguments for a Container', url: 'https://kubernetes.io/docs/tasks/inject-data-application/define-command-argument-container/', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-containers-008',
    tags: ['build-secrets', 'image-layers', 'image-history', 'buildkit', 'supply-chain'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Credentials in a Python image build',
    prompt:
      'The image of `reports-service` is built in CI and pushed to a registry that many teams can pull from. CI passes `--build-arg INDEX_TOKEN=...` and `--build-arg REPORTING_API_KEY=...`, and writes `ci/registry-credentials.json` into the build context before the build. BuildKit is used with its default provenance settings.\n\nSelect **every line** that writes a credential into the final image, either into one of its layers or into its configuration, so that anyone who pulls the image can recover it.',
    snippet: {
      language: 'bash',
      code: code`
        FROM python:3.12-slim AS build
        ARG INDEX_TOKEN
        WORKDIR /src
        COPY requirements.txt .
        RUN pip wheel --wheel-dir /wheels \
              --index-url "https://ci:\${INDEX_TOKEN}@pypi.example.com/simple" \
              -r requirements.txt

        FROM python:3.12-slim
        WORKDIR /app
        COPY --from=build /wheels /wheels
        COPY ci/registry-credentials.json /tmp/creds.json
        RUN pip install --no-cache-dir /wheels/* \
              && python -m reports.tools.fetch_models --credentials /tmp/creds.json \
              && rm -rf /wheels /tmp/creds.json
        ARG REPORTING_API_KEY
        ENV REPORTING_API_KEY=\${REPORTING_API_KEY}
        COPY reports/ ./reports/
        USER 10001
        CMD ["gunicorn", "--bind", "0.0.0.0:8000", "reports.wsgi:app"]
      `,
    },
    answer: [12, 17],
    lineNotes: {
      '2': 'This build argument is used only in the `build` stage. The final image contains the layers and history of the last stage only, and default (`min`) provenance does not record build argument values. It is still poor practice: the value is visible to anyone with access to the builder and its cache, and switching provenance to `max` would publish it.',
      '6': 'The token is part of a command in the discarded `build` stage. The wheels it produces do not contain the index URL. A secret mount would be the cleaner way, but this line does not leak into the final image.',
      '11': 'The wheels are copied in one layer and deleted in a later one, so they still take up space in the image. That is waste, not a credential leak.',
      '15': 'The `rm` runs in a later instruction than the `COPY` on line 12. It hides the file in the final filesystem view, but the layer created by line 12 still contains it.',
      '16': 'Declaring a build argument stores nothing by itself. The value enters the image through the instruction that uses it, here the `ENV` on the next line.',
    },
    explanation:
      'Two properties of images decide where secrets end up.\n\n**Layers are additive.** Each `COPY`, `ADD` and `RUN` produces an immutable layer. Line 12 creates a layer that contains `/tmp/creds.json`. The `rm` on line 15 runs in a different instruction, so it only adds a whiteout entry in a newer layer. The file is still in the image and can be extracted with `docker save` or by pulling the layer blob from the registry. Cleanup is effective only inside the same `RUN` that created the file.\n\n**The image configuration is public to anyone who can pull.** `ENV` values are stored in the configuration (`docker inspect` shows them), so line 17 publishes the API key, and every container started from the image also has it in its environment.\n\nThe build stage is different: only the final stage is shipped, so the token used on lines 2 and 6 does not reach the final image under default provenance settings.\n\nThe fix for both leaks is the same idea: never put a secret into an instruction that persists. For build-time access, use a BuildKit secret mount, which exposes the file only while one `RUN` executes:\n\n`RUN --mount=type=secret,id=registry,target=/tmp/creds.json python -m reports.tools.fetch_models --credentials /tmp/creds.json`\n\nFor the run-time API key, inject it when the container starts, from the orchestrator\'s secret store, instead of baking it into the image.',
    productionImplications:
      'Once a credential has been pushed in an image, rebuilding without it is not enough: the old image and its layers stay in the registry, in caches and on every node that pulled it. Treat it as leaked: rotate the credential first, then delete the affected image versions. Add secret scanning of image layers and configuration to CI, because these leaks are invisible in the Dockerfile review if the reviewer does not think in layers. For the build stage, prefer secret mounts anyway so that the token does not sit in builder caches, and keep provenance in `min` mode unless you have checked what `max` would expose.',
    misconceptions: [
      {
        claim: 'Deleting a file in a later instruction removes it from the image.',
        correction: 'The earlier layer still contains it. Only deleting it within the same instruction, or never adding it (secret mounts, multi-stage builds), keeps it out.',
      },
      {
        claim: 'Build arguments are safe for secrets because they are not present in the running container.',
        correction:
          'They are absent from the container environment, but their values can persist in image history and in provenance, and copying one into `ENV` publishes it. Docker recommends secret mounts for build secrets.',
      },
    ],
    modelAnswer:
      'I look for instructions that persist something. Line 12 copies the credentials file into its own layer; the rm three lines later is a different instruction, so it only hides the file and anyone can extract it from the layer. Line 17 puts the API key into the image configuration through ENV, where docker inspect shows it. The index token in the build stage does not reach the final image, because only the last stage ships and default provenance does not record build arguments, though I would still move it to a secret mount. The fix is a secret mount for the credentials file during the RUN that needs it, and injecting the API key at run time from the secret store; and because the image was already pushed, I would rotate both credentials.',
    followUps: [
      {
        prompt: 'The image with the credentials file has been in the shared registry for two months. What do you do, in what order?',
        difficulty: 'advanced',
        keyPoints: [
          'Rotate or revoke the credential first; deleting images does not undo the exposure',
          'Check access logs of the protected system for use of the leaked credential',
          'Fix the Dockerfile, rebuild and redeploy, then delete the affected image versions from the registry and caches',
          'Add layer and configuration secret scanning in CI so the next leak is caught before push',
        ],
        modelAnswer:
          'I treat it as a leaked credential, so the first step is to revoke or rotate it, because anyone who pulled the image in two months may have it and deleting the image does not change that. Then I check the access logs of the system it protects for unexpected use during that window. After that I fix the Dockerfile with a secret mount, rebuild and redeploy every environment, and delete the affected tags and digests from the registry and any mirrors. Finally I add a scanner that inspects image layers and configuration for secrets in CI, so a repeat is blocked before it is pushed.',
      },
    ],
    prerequisites: ['Image layers', 'Multi-stage builds', 'Build arguments'],
    versions: [
      { tech: 'Docker Engine', range: '23.0+', note: 'BuildKit is the default builder; secret mounts require it. Provenance attestations default to min mode.' },
    ],
    references: [
      { title: 'Docker documentation: Build secrets', url: 'https://docs.docker.com/build/building/secrets/', kind: 'official' },
      { title: 'Docker documentation: Build variables (ARG and ENV usage, secrets warning)', url: 'https://docs.docker.com/build/building/variables/', kind: 'official' },
      { title: 'Docker documentation: Provenance attestations', url: 'https://docs.docker.com/build/metadata/attestations/slsa-provenance/', kind: 'official' },
    ],
    hints: ['Which instructions produce something that is stored in the image?', 'Does an `rm` in a later instruction change an earlier layer?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-containers-009',
    tags: ['jvm-container-awareness', 'cpu-limits', 'active-processor-count', 'cgroups', 'thread-pools'],
    difficulty: 'expert',
    format: 'single-choice',
    interaction: 'single',
    title: 'Processor count a JVM sees after a CPU limit change',
    prompt:
      '`pricing-api` runs on JDK 21.0.5 in Kubernetes. The nodes have 16 vCPUs, use cgroup v2 and the default (`none`) CPU manager policy. Until last week the container had `requests.cpu: 2` and `limits.cpu: 2`. To stop CPU throttling, the team removed the CPU limit and kept the request of 2. No JVM processor flags are set.\n\nWhat does `Runtime.getRuntime().availableProcessors()` return now, and what follows from it?',
    options: [
      {
        id: 'sixteen',
        text: '16. With no CPU quota set, the JVM falls back to the cpuset, so GC threads and default pools are sized for 16 CPUs.',
        rationale:
          'Correct. The JVM does not derive the count from the request, so it sizes for 16 CPUs while only 2 are reserved. Since JDK 19 (backported to 17.0.5 and 11.0.17), container detection uses the CPU quota and the cpuset, but no longer CPU shares or weight. Without a limit there is no quota, and the cpuset spans all 16 CPUs.',
      },
      {
        id: 'two-shares',
        text: '2. The JVM converts the cgroup CPU weight that Kubernetes derives from the request back into a processor count, so the sizing is unchanged.',
        rationale:
          'This was the behaviour of older JDKs, which divided CPU shares by 1024. It was removed because shares are a relative weight, not a count, and the result surprised people. JDK 21 ignores the weight.',
      },
      {
        id: 'one',
        text: '1. Without a CPU limit the JVM cannot find a container constraint and falls back to a single processor to be safe.',
        rationale: 'There is no such fallback. When no quota is set, the JVM uses the CPUs in its cpuset, which here is every CPU of the node.',
      },
      {
        id: 'kubelet-flag',
        text: '2. The kubelet passes the request to the JVM as `-XX:ActiveProcessorCount`, so the JVM always matches the scheduler\'s reservation.',
        rationale: 'The kubelet knows nothing about the JVM and sets no JVM options. The request becomes a cgroup weight, which this JDK does not read.',
      },
    ],
    answer: 'sixteen',
    explanation:
      'The JVM sizes much of itself from the processor count: the number of parallel and concurrent GC threads, the JIT compiler threads, the parallelism of the common `ForkJoinPool` (count − 1), and every library default that calls `availableProcessors()`, such as Netty event loops or executor sizes in frameworks.\n\nIn a container, the JDK computes that count from cgroup information:\n\n- the **CPU quota** (`cpu.max` on cgroup v2), which Kubernetes sets from the **limit**: a limit of 2 gives 2, and fractional limits are rounded up (1500m gives 2);\n- the **cpuset**, which only restricts CPUs under the static CPU manager policy or explicit pinning;\n- formerly the **CPU shares** (cgroup v1) or weight (v2), set from the **request**. JDK 19 stopped using them (JDK-8281181), and the change was backported to 17.0.5 and 11.0.17.\n\nSo before the change the quota said 2. After removing the limit there is no quota, the cpuset holds all 16 CPUs, and `availableProcessors()` returns 16. G1 now starts 13 parallel GC worker threads instead of 2, and the common pool has parallelism 15, while the scheduler has reserved only 2 CPUs for the Pod. When neighbours are busy, those threads compete for a share proportional to the request, which shows up as longer GC pauses and more context switching.',
    productionImplications:
      'Removing CPU limits to avoid throttling is a reasonable choice, but for JVMs it must come with an explicit processor count. Set `-XX:ActiveProcessorCount` to the request (or a little above), or size the important pools explicitly, and verify at start-up by logging `availableProcessors()`. Check the same thing after JDK upgrades, because services that relied on the old shares behaviour changed sizing silently when they moved to 17.0.5 or later. The reverse case also matters: a limit of 500m makes the JVM see one CPU, which selects the Serial collector and single-threaded defaults.',
    misconceptions: [
      {
        claim: 'The JVM reads the Kubernetes CPU request.',
        correction:
          'Current JDKs read the CPU quota (from the limit) and the cpuset. The request only becomes a cgroup weight, which they ignore.',
      },
      {
        claim: 'Removing a CPU limit only affects throttling.',
        correction:
          'For a JVM it also changes the processor count, and with it GC threading, JIT threads and many default pool sizes.',
      },
    ],
    modelAnswer:
      'It returns 16. A current JDK derives the processor count in a container from the CPU quota, which comes from the limit, and from the cpuset; it stopped using CPU shares in JDK 19, with backports to 17.0.5 and 11.0.17. With the limit gone there is no quota and the cpuset is the whole node, so the JVM sizes GC workers, JIT threads and the common pool for 16 CPUs while the Pod has only 2 reserved, and under contention all those threads fight over a 2-CPU share. If we drop limits for JVMs I set ActiveProcessorCount explicitly to match the request and log the value at start-up.',
    followUps: [
      {
        prompt: 'The team asks whether they should restore the limit or keep it off. How do you decide for this service?',
        difficulty: 'expert',
        keyPoints: [
          'Throttling metrics versus latency: a limit causes stalls when bursts exceed the quota within a period',
          'Without limits the Pod can use idle node CPU, but neighbours can also take it, and capacity planning rests on requests being honest',
          'Either way set the JVM processor count deliberately and size pools to it',
          'Guaranteed QoS with whole-CPU requests and the static CPU manager gives exclusive cores for latency-critical services',
          'Decide with data: p99 latency, throttled periods and node CPU contention, per service class',
        ],
        modelAnswer:
          'I would decide on data rather than principle. With the limit we saw throttling, which hurts tail latency when bursts of GC and request threads use the quota early in each period. Without it the service can borrow idle CPU, but it only has its request under contention, so the request must reflect real needs, and the JVM must be told how many processors to plan for, otherwise it sizes for the node. For a latency-critical service I would consider Guaranteed QoS with whole CPUs and the static CPU manager, which gives exclusive cores. For an ordinary service I usually keep limits off, set honest requests and ActiveProcessorCount, and watch p99 latency and node contention.',
      },
    ],
    prerequisites: ['Requests and limits', 'cgroups', 'JVM ergonomics'],
    versions: [
      { tech: 'Java', range: '19+, 17.0.5+, 11.0.17+', note: 'CPU shares are no longer used to compute the active processor count (JDK-8281181).' },
      { tech: 'Java', range: '17+', note: 'Container detection supports cgroup v1 and v2.' },
    ],
    references: [
      { title: 'OpenJDK commit: 8281181, Do not use CPU Shares to compute active processor count', url: 'https://mail.openjdk.org/pipermail/jdk-changes/2022-March/017052.html', kind: 'official' },
      { title: 'Kubernetes documentation: Resource Management for Pods and Containers (how limits and requests are applied)', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/', kind: 'official' },
      { title: 'Kubernetes documentation: Control CPU Management Policies on the Node', url: 'https://kubernetes.io/docs/tasks/administer-cluster/cpu-management-policies/', kind: 'official' },
    ],
    hints: ['Which cgroup setting does Kubernetes derive from the limit, and which from the request?', 'Which of those does a current JDK read?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
])
