import { code, defineQuestions } from '@/content/define'

export default defineQuestions('infrastructure', 'containers', [
  {
    id: 'infra-containers-001',
    tags: ['dockerfile', 'layer-cache', 'build-performance', 'instruction-order'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A Dockerfile whose dependency layer is rebuilt on every commit',
    prompt:
      'CI builds of the `ledger-api` image take about four minutes, even when a commit changes a single Python file and `requirements.txt` is untouched. The builder\'s layer cache is persisted between CI runs and is working: the first steps of every build report `CACHED`. The build log shows the dependency installation running every time.\n\nSelect the **one instruction** that causes the dependency layer to be rebuilt on every commit.',
    snippet: {
      language: 'bash',
      code: code`
        FROM python:3.12-slim
        ENV PYTHONUNBUFFERED=1
        WORKDIR /app
        RUN apt-get update \
            && apt-get install -y --no-install-recommends libpq5 \
            && rm -rf /var/lib/apt/lists/*
        COPY . .
        RUN pip install --no-cache-dir -r requirements.txt
        USER 10001
        EXPOSE 8000
        CMD ["gunicorn", "--bind", "0.0.0.0:8000", "ledger.wsgi:app"]
      `,
    },
    answer: [7],
    lineNotes: {
      '2': 'An `ENV` instruction invalidates later layers only when its value changes. This one is constant, so it stays cached.',
      '4': 'The package installation comes before any project file is copied, so nothing in a commit can invalidate it. Running `apt-get update` and `install` in one `RUN` is the recommended form.',
      '8': 'This step is the victim, not the cause. It reruns because the layer before it changed. `--no-cache-dir` concerns pip\'s own download cache inside the image and has nothing to do with the builder\'s layer cache.',
      '11': 'The exec form is correct: gunicorn becomes PID 1 and receives SIGTERM. It has no effect on build caching.',
    },
    explanation:
      'The builder reuses a cached layer only if the instruction **and its inputs** are unchanged, and once one layer misses the cache, **every later layer is rebuilt**.\n\nFor `COPY`, the inputs are the files being copied: the builder computes a checksum over their contents. `COPY . .` on line 7 copies the whole build context, so a change to any source file gives it a new checksum. The `pip install` on line 8 follows it and is therefore rebuilt on every commit, although `requirements.txt` did not change.\n\nThe fix is to order instructions from least to most frequently changing and to copy only what each step needs:\n\n1. `COPY requirements.txt .`\n2. `RUN pip install --no-cache-dir -r requirements.txt`\n3. `COPY . .`\n\nNow the dependency layer is invalidated only when `requirements.txt` changes, and a code-only commit rebuilds just the final copy. The same rule applies to `pom.xml`, `build.gradle` and `package-lock.json`.',
    productionImplications:
      'A badly ordered Dockerfile costs more than CI minutes. Every build produces a new, large dependency layer, so every deployment pushes and pulls hundreds of megabytes instead of a few kilobytes, which slows rollouts, autoscaling of new nodes and rollbacks. Add a `.dockerignore` (at least `.git`, virtual environments, build output) so that unrelated files do not change the checksum of the final `COPY`. In CI the cache also has to survive between runners: use a registry or external cache backend, otherwise even a well-ordered Dockerfile rebuilds everything. When the dependency manifest itself changes often, a BuildKit cache mount for the package manager\'s download directory avoids downloading everything again.',
    misconceptions: [
      {
        claim: 'Docker rebuilds only the layers whose own inputs changed.',
        correction:
          'A cache miss invalidates every instruction after it, whether or not its inputs changed. That is why instruction order matters.',
      },
      {
        claim: '`pip install --no-cache-dir` is what prevents the step from being cached.',
        correction:
          'That flag stops pip from keeping downloaded packages inside the layer, which keeps the image small. Layer caching is decided by the builder from the instruction and the layers before it.',
      },
    ],
    modelAnswer:
      'The problem is the copy of the whole build context before the dependency installation. The cache key of a COPY is a checksum of the copied files, so any source change misses the cache there, and a miss invalidates everything after it, including pip install. I would copy only requirements.txt first, run pip install, and copy the rest of the source afterwards, so the dependency layer is rebuilt only when the manifest changes. I would also add a dockerignore file so that the git directory and local artefacts do not invalidate the last copy, and I would check that CI really persists the build cache between runs.',
    followUps: [
      {
        prompt: 'What does a `.dockerignore` file change for build caching and for security?',
        difficulty: 'intermediate',
        keyPoints: [
          'Files it excludes are not sent to the builder, so they cannot change the checksum of a broad COPY',
          'Excluding .git, build output and virtual environments avoids cache misses that have nothing to do with the code',
          'It keeps local secrets such as .env files and credentials out of image layers',
          'It reduces context transfer time for large repositories',
        ],
      },
      {
        prompt: 'The dependency manifest changes several times a week and the install step takes three minutes. How do you make those builds faster as well?',
        difficulty: 'advanced',
        keyPoints: [
          'BuildKit cache mounts (RUN --mount=type=cache) keep the package manager download cache across builds without adding it to a layer',
          'Export and import the build cache to a registry or CI cache so that ephemeral runners can reuse it',
          'Split rarely changing heavy dependencies from frequently changing ones, or use a prebuilt base image with the stable set',
          'Pin versions with a lock file so that an unchanged manifest really produces an identical layer',
        ],
      },
    ],
    prerequisites: ['Image layers', 'Dockerfile instructions'],
    versions: [{ tech: 'Docker Engine', range: '23.0+', note: 'BuildKit is the default builder; the caching rule is the same in the legacy builder.' }],
    references: [
      { title: 'Docker documentation: Docker build cache', url: 'https://docs.docker.com/build/cache/', kind: 'official' },
      { title: 'Docker documentation: Optimize cache usage in builds', url: 'https://docs.docker.com/build/cache/optimize/', kind: 'official' },
      { title: 'Docker documentation: Build cache invalidation', url: 'https://docs.docker.com/build/cache/invalidation/', kind: 'official' },
    ],
    hints: ['Which instruction has inputs that change with every commit?', 'What happens to the layers after a cache miss?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'infra-containers-002',
    tags: ['pid-1', 'signals', 'sigterm', 'entrypoint', 'graceful-shutdown'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'A JVM container that never shuts down cleanly',
    prompt:
      '`ledger-api` is a Spring Boot service with graceful shutdown enabled. It runs on Kubernetes with the default `terminationGracePeriodSeconds` of 30. During every rollout, each old Pod stays `Terminating` for the full 30 seconds, the application logs contain no shutdown messages, in-flight requests are cut off, and the last state of the container shows exit code 137. Memory usage is far below the limit.\n\nThe image is built and started as shown. Which change fixes the cause?',
    exhibits: [
      {
        id: 'dockerfile',
        kind: 'code',
        language: 'bash',
        title: 'Dockerfile',
        code: code`
          FROM eclipse-temurin:21-jre
          WORKDIR /app
          COPY build/libs/ledger-api.jar app.jar
          COPY docker/entrypoint.sh entrypoint.sh
          USER 10001
          ENTRYPOINT ["/app/entrypoint.sh"]
        `,
      },
      {
        id: 'entrypoint',
        kind: 'code',
        language: 'bash',
        title: 'docker/entrypoint.sh',
        code: code`
          #!/bin/sh
          set -e
          export JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
          java -jar /app/app.jar
        `,
      },
    ],
    options: [
      {
        id: 'exec',
        text: 'Change the last line of the script to `exec java -jar /app/app.jar`.',
        rationale:
          'Correct. Without `exec` the shell stays PID 1 and starts the JVM as a child. SIGTERM is sent to PID 1, the shell neither handles nor forwards it, and the JVM never learns that it should stop. `exec` replaces the shell with the JVM, which then is PID 1 and runs its shutdown hooks on SIGTERM.',
      },
      {
        id: 'grace',
        text: 'Raise `terminationGracePeriodSeconds` to 120 so that the JVM has time to complete its shutdown hooks.',
        rationale:
          'The JVM is not slow to shut down; it is never told to. A longer grace period only makes every Pod wait 120 seconds before the same SIGKILL.',
      },
      {
        id: 'stopsignal',
        text: 'Add `STOPSIGNAL SIGINT` to the Dockerfile, because a JVM running in a container ignores SIGTERM.',
        rationale:
          'A JVM handles SIGTERM by running its shutdown hooks, in a container as anywhere else. Whatever the stop signal is, it is delivered to PID 1, which here is still the shell.',
      },
      {
        id: 'shell-form',
        text: 'Use the shell form `ENTRYPOINT /app/entrypoint.sh`, so that `/bin/sh -c` passes signals on to the script and its children.',
        rationale:
          'The shell form runs the script through `/bin/sh -c`. At best that shell replaces itself with the script, which leaves the situation unchanged; at worst it adds another shell in front of it. Shells do not forward signals to their children, so the JVM is still not PID 1.',
      },
      {
        id: 'prestop',
        text: 'Add a `preStop` hook that sleeps for 20 seconds, so that traffic is drained before the container is stopped.',
        rationale:
          'A preStop delay helps with the race between endpoint removal and shutdown, but SIGTERM still reaches only the shell afterwards. The JVM would be killed with SIGKILL when the grace period ends, exactly as now.',
      },
    ],
    answer: 'exec',
    explanation:
      'When a container is stopped, the runtime sends the stop signal (SIGTERM by default) to **PID 1 of the container**, waits for the grace period, and then sends SIGKILL to whatever is left.\n\nHere PID 1 is `/bin/sh` running `entrypoint.sh`; the JVM is its child. Two things then go wrong:\n\n- A shell that is waiting for a foreground command does not pass signals on to it.\n- PID 1 of a PID namespace is special: the kernel delivers a signal to it only if the process has **installed a handler** for that signal. The script has no `trap`, so SIGTERM is simply dropped and the shell does not even exit.\n\nNothing happens for 30 seconds, then everything is killed with SIGKILL, hence exit code 137 (128 + 9), no shutdown logs and broken requests.\n\n`exec java ...` replaces the shell process with the JVM instead of forking, so the JVM **is** PID 1. The JVM installs its own SIGTERM handler, runs the shutdown hooks, Spring completes in-flight requests, and the container exits with 143 (128 + 15) well inside the grace period.',
    productionImplications:
      'The symptoms are easy to misread. Exit code 137 looks like an out-of-memory kill, but the container status then says `Reason: OOMKilled`; here it says `Error`. The costs are real: every rollout and node drain takes the full grace period per Pod, clients see resets, Kafka consumers leave the group by session timeout instead of a clean close, and connection pools are never closed. Check which process is PID 1 with `kubectl exec <pod> -- cat /proc/1/cmdline`. A small init such as tini helps with zombie reaping and forwards signals to its direct child, but that child must still be the application, so a wrapper script needs `exec` either way. Often the simplest fix is to delete the script and set `JAVA_TOOL_OPTIONS` in the manifest.',
    misconceptions: [
      {
        claim: 'Exit code 137 means the container ran out of memory.',
        correction:
          'It means the process was ended by SIGKILL. The OOM killer is one sender; a container runtime that gave up waiting for a graceful stop is another. The `Reason` field tells them apart.',
      },
      {
        claim: 'A shell script passes signals on to the program it started.',
        correction:
          'It does not, unless the script traps the signal and forwards it explicitly. Using `exec` for the final command avoids the problem.',
      },
    ],
    modelAnswer:
      'The stop signal goes to PID 1 of the container, and here PID 1 is the shell that runs the entrypoint script, with the JVM as a child. The shell does not forward SIGTERM, and because it is PID 1 without a handler the kernel does not even deliver it. So the JVM never starts its shutdown, Kubernetes waits out the grace period and sends SIGKILL, which is the 137. The fix is to exec the JVM from the script so that it replaces the shell and becomes PID 1; then it receives SIGTERM, runs its shutdown hooks and exits with 143. A longer grace period or a preStop sleep would not help, because the signal still would not reach the JVM.',
    followUps: [
      {
        prompt: 'How would you confirm on a running Pod that this is the problem, before changing the image?',
        difficulty: 'intermediate',
        keyPoints: [
          'Inspect PID 1: cat /proc/1/cmdline or ps shows sh, with java as a child process',
          'Delete one Pod and watch: no shutdown log lines, Terminating for the full grace period',
          'Last state shows exit code 137 with reason Error, not OOMKilled',
          'After the fix expect exit code 143 and termination within a few seconds',
        ],
      },
      {
        prompt: 'Once the application itself is PID 1, what other responsibilities of PID 1 can matter, and when would you add an init process?',
        difficulty: 'advanced',
        keyPoints: [
          'PID 1 adopts orphaned processes and must reap them, otherwise zombies accumulate',
          'Signals without an installed handler are ignored for PID 1, so a program relying on default dispositions will not stop on SIGTERM',
          'An init such as tini forwards signals and reaps zombies; useful when the application spawns child processes or does not handle signals',
          'A JVM or a Python server that installs handlers and spawns nothing usually needs no init',
        ],
      },
    ],
    prerequisites: ['Unix signals', 'Process IDs and fork versus exec', 'Kubernetes Pod termination'],
    versions: [
      { tech: 'Spring Boot', range: '2.3+', note: 'Graceful shutdown of the web server is available from 2.3 and enabled by default from 3.4.' },
    ],
    references: [
      { title: 'Dockerfile reference: ENTRYPOINT (exec form, shell form and signals)', url: 'https://docs.docker.com/reference/dockerfile/', kind: 'official' },
      { title: 'Linux manual: pid_namespaces(7), the namespace init process', url: 'https://man7.org/linux/man-pages/man7/pid_namespaces.7.html', kind: 'official' },
      { title: 'Kubernetes documentation: Termination of Pods', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/', kind: 'official' },
    ],
    hints: ['Which process is PID 1 in this container?', 'Exit code 137 is 128 + 9. Who sent signal 9, and why did it have to?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'infra-containers-003',
    tags: ['multi-stage-build', 'jvm', 'image-size', 'supply-chain', 'layers'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Restructuring the image build of a JVM service',
    prompt:
      'You inherit the container build of `settlement-service`, a Spring Boot application built with Maven. The Dockerfile is shown. The image is 1.1 GB, a build after a one-line code change takes nine minutes and pushes several hundred megabytes, and the vulnerability scanner reports more than a hundred findings, most of them in build tooling and operating system packages.\n\nHow would you restructure the build and the image? Explain what each change buys.',
    exhibits: [
      {
        id: 'dockerfile',
        kind: 'code',
        language: 'bash',
        title: 'Current Dockerfile',
        code: code`
          FROM maven:3.9-eclipse-temurin-21
          WORKDIR /src
          COPY . .
          RUN mvn -q package -DskipTests
          EXPOSE 8080
          CMD java -jar target/settlement-service.jar
        `,
      },
    ],
    rubric: [
      { id: 'multi-stage', text: 'Separates a build stage (JDK and Maven) from a runtime stage that receives only the built artefact, so build tools and sources are absent from the shipped image', weight: 3, level: 'must' },
      { id: 'cache-order', text: 'Orders the build stage by change frequency: resolve dependencies from the POM before copying sources, and explains cache invalidation', weight: 2, level: 'must' },
      { id: 'runtime-base', text: 'Chooses a minimal, maintained JRE runtime base, pins it by version or digest, and rebuilds regularly to pick up patches', weight: 2, level: 'must' },
      { id: 'non-root', text: 'Runs as a non-root user and keeps credentials out of layers and build arguments', weight: 2, level: 'must' },
      { id: 'layered-jar', text: 'Splits the fat jar into dependency and application layers (Spring Boot layered jar, Jib or buildpacks) so that a code change pushes kilobytes', weight: 2, level: 'senior' },
      { id: 'build-cache', text: 'Uses cache mounts or a CI cache for the Maven repository and a .dockerignore file', weight: 1, level: 'senior' },
      { id: 'runtime-behaviour', text: 'Covers runtime behaviour: exec-form entrypoint so SIGTERM reaches the JVM, heap sized from the container memory limit', weight: 2, level: 'senior' },
      { id: 'measure', text: 'Says how the result is verified: image size and layer history, build time, pushed bytes, scanner findings before and after', weight: 1, level: 'senior' },
      { id: 'supply-chain', text: 'Addresses the supply chain: scanning in CI, deploying by immutable digest, SBOM or signing, an owner and policy for base image updates', weight: 2, level: 'staff' },
      { id: 'trade-offs', text: 'Names trade-offs: no shell in distroless images versus debuggability, custom runtimes (jlink) versus maintenance, building inside Docker versus copying a CI-built jar, Dockerfile versus buildpacks or Jib', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Deletes build tools in a later RUN step and expects the image to shrink',
      'Passes repository or registry credentials through ARG or ENV, or copies a settings file with credentials into a layer',
      'Deploys a mutable tag such as latest and uses an unpinned base image',
      'Optimises only for size and ignores cache structure, patching and shutdown behaviour',
    ],
    explanation:
      'The single-stage Dockerfile has four separate problems, and each has its own fix.\n\n**Build tools ship to production.** An image is a stack of immutable layers, so everything the build needed (Maven, a full JDK, the local repository, the sources) is in the final image. A **multi-stage build** fixes this: a first stage based on a JDK and Maven image produces the jar, and a second stage starts from a small JRE image and uses `COPY --from=build` to take only the artefact. The size drops to roughly the JRE plus the application, and most scanner findings disappear with the tooling.\n\n**Every change rebuilds everything.** `COPY . .` before `mvn package` invalidates the cache on any source change, so all dependencies are downloaded again. In the build stage, copy `pom.xml` first and resolve dependencies, then copy `src`. A BuildKit cache mount for `~/.m2` keeps downloads even when the POM changes.\n\n**Every push is the whole application.** A fat jar is one file, so a one-line change produces a new layer of a hundred megabytes or more. Extract it into layers ordered by change frequency: dependencies, loader, snapshot dependencies, application classes. Spring Boot supports this directly (`java -Djarmode=tools -jar app.jar extract --layers`), and Jib and Cloud Native Buildpacks do the equivalent without a Dockerfile. A code change then pushes and pulls only the small application layer.\n\n**Runtime hygiene.** Run as a non-root user. Use the exec form (`ENTRYPOINT ["java", "-jar", "application.jar"]`) so the JVM is PID 1 and receives SIGTERM; the shell form in the current file runs through `/bin/sh -c`, and unless that shell happens to replace itself with the command, the shell is PID 1 and the JVM never sees SIGTERM. Let the JVM size its heap from the container limit with `-XX:MaxRAMPercentage` instead of a fixed `-Xmx` that drifts away from the manifest.\n\nFinally, treat the base image as a dependency: pin it by digest, have automation propose updates, rebuild on a schedule even without code changes, scan in CI, and deploy by digest so that what was scanned is what runs.',
    productionImplications:
      'Image structure shows up in operations. Large images slow down scale-out and node replacement, because a new node must pull the whole image before the first Pod starts, and they slow rollbacks in the same way. Layers shared between versions are pulled once per node, so a well-layered image makes a deployment nearly instant on warm nodes. A smaller runtime image also reduces the patching workload: fewer packages means fewer findings to triage. The trade-off of very small images is debugging: without a shell you rely on ephemeral debug containers and on good telemetry, which the team must have practised before an incident.',
    misconceptions: [
      {
        claim: 'Removing files in a later Dockerfile instruction makes the image smaller.',
        correction:
          'Layers are additive. A later `RUN rm` only records the deletion in a new layer; the earlier layer still contains the files and is still shipped. Only leaving the files out of the final stage removes them.',
      },
      {
        claim: 'A multi-stage build is only about image size.',
        correction:
          'It also removes compilers, package managers and sources from the attack surface, and it keeps build-time credentials and caches out of the image that is distributed.',
      },
    ],
    modelAnswer:
      'I would split it into two stages. The build stage keeps the Maven and JDK image, but I copy the POM first and resolve dependencies before copying the sources, with a cache mount for the local repository, so a code change no longer downloads the world. The runtime stage starts from a small, pinned JRE image and copies in only the application, which removes Maven, the JDK tooling and the sources from what we ship; that is where most of the size and most of the scanner findings go away.\n\nThen I would stop shipping the fat jar as one layer. With Spring Boot\'s layered extraction the dependencies sit in their own layer and the application classes in another, so a one-line change pushes kilobytes. In the runtime stage I run as a non-root user and use the exec form of the entrypoint, so the JVM is PID 1 and shuts down gracefully, and I size the heap as a percentage of the container limit.\n\nBeyond the Dockerfile, I pin the base image by digest and let automation raise update pull requests, rebuild weekly for patches, scan in CI and deploy by digest. I would measure before and after: image size, build time, bytes pushed per change and scanner findings. The trade-off to raise with the team is how minimal to go, because a distroless image has no shell and we then need ephemeral debug containers.',
    followUps: [
      {
        prompt: 'A teammate proposes keeping one stage and adding `RUN rm -rf /root/.m2 /usr/share/maven` at the end. Why does the image not get smaller?',
        difficulty: 'advanced',
        keyPoints: [
          'Each instruction creates an immutable layer; later layers cannot change earlier ones',
          'The deletion is recorded as whiteout entries in a new layer, while the earlier layers are still stored, pushed and pulled',
          'Anything copied in an earlier layer, including credentials, remains recoverable from the image',
          'Cleanup only helps within the same RUN instruction, or by not copying the content into the final stage at all',
        ],
        modelAnswer:
          'Because an image is a stack of immutable layers. The Maven installation and the local repository were written in earlier layers, and a later remove only adds a new layer that hides those files; the bytes are still in the image and still travel to every node. It is also a security point: anything that was ever copied into a layer, such as a settings file with credentials, can be extracted from the image afterwards. Cleanup works only inside the same RUN instruction that created the files. The clean solution is a second stage that never contains them.',
      },
      {
        prompt: 'The runtime image now has no shell and no JDK tools. A Pod in production is misbehaving. How do you investigate?',
        difficulty: 'advanced',
        keyPoints: [
          'Start with what needs no access: logs, metrics, traces, Kubernetes events and container status',
          'Attach an ephemeral debug container with kubectl debug, targeting the application container to share its process namespace',
          'Expose diagnostics through the application: actuator endpoints for thread and heap dumps, JFR configured at start-up',
          'Never rebuild the production image with tools just for debugging; keep the debug tooling in a separate image',
        ],
        modelAnswer:
          'First I use what needs no shell: logs, metrics, traces and the Pod events. If I need to look inside, I attach an ephemeral debug container with kubectl debug, using an image that has the tools and targeting the application container, so I share its process namespace and can see its processes and files through proc. For JVM specifics I prefer diagnostics the service already exposes, such as actuator thread dump and heap dump endpoints protected behind the management port, or Flight Recorder enabled at start-up. What I would not do is put a shell and the JDK back into the production image, because that gives up the reason for the minimal image.',
      },
      {
        prompt: 'Forty services each maintain their own Dockerfile. How do you keep base images patched across all of them without forty teams doing it by hand?',
        difficulty: 'expert',
        keyPoints: [
          'A small set of blessed, versioned base images with a named owner, rebuilt on upstream patches',
          'Services pin by digest; automation opens update pull requests and pipelines rebuild and redeploy on merge',
          'Policy enforcement at admission: only signed images from approved bases, maximum image age',
          'Visibility: an inventory of which running image uses which base, and a service level for critical vulnerabilities',
          'Alternatives that centralise the base layer, such as buildpacks with rebase, and their cost in flexibility',
        ],
        modelAnswer:
          'I would make the base image a product with an owner. A platform or security team publishes a small number of approved runtime images, rebuilt automatically when the upstream distribution or JRE is patched. Services reference them by digest, and a dependency bot opens a pull request in every repository when a new digest is available; with decent test coverage those merge automatically and the normal pipeline rebuilds and redeploys. To make it stick I would add two controls: an admission policy that rejects images that are unsigned, not built from an approved base or older than an agreed age, and an inventory that maps running images to base versions so that we can answer within minutes which services contain a given vulnerable package. Buildpacks are an alternative that can swap the base layer without rebuilding the application, at the price of less control over the image. The part people skip is the agreement on timelines: how fast a critical fix must reach production, and who is paged when a service falls behind.',
      },
    ],
    prerequisites: ['Image layers and the build cache', 'JRE versus JDK', 'Container user and privileges'],
    versions: [
      { tech: 'Spring Boot', range: '3.3+', note: 'Layer extraction uses -Djarmode=tools; versions from 2.3 used the layertools mode.' },
      { tech: 'Docker Engine', range: '23.0+', note: 'BuildKit is the default builder, which cache mounts require.' },
    ],
    references: [
      { title: 'Docker documentation: Multi-stage builds', url: 'https://docs.docker.com/build/building/multi-stage/', kind: 'official' },
      { title: 'Spring Boot reference: Container Images, Dockerfiles', url: 'https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html', kind: 'official' },
      { title: 'Docker documentation: Building best practices', url: 'https://docs.docker.com/build/building/best-practices/', kind: 'official' },
      { title: 'OWASP Docker Security Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
