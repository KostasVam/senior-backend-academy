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
  {
    id: 'infra-containers-010',
    tags: ['file-permissions', 'octal-mode', 'chmod', 'ownership'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Reading an ls -l permission string',
    prompt:
      'A fictional backup script on a Linux host has the listing below. Complete the description of what the mode allows. The user `alice` owns the file and `ops` is its group. `bob` is a member of `ops`; `carol` is in neither group.',
    template: {
      language: 'plaintext',
      code: code`
        $ ls -l backup.sh
        -rwxr-x--- 1 alice ops 812 Dec  1 09:00 backup.sh

        Octal mode of the file:               {{octal}}
        alice (the owner) may:                {{owner}}
        bob (member of ops) may:              {{group}}
        carol (everyone else) may:            {{other}}
        On a directory with the same mode,
        bob could:                            {{dir}}
      `,
    },
    blanks: [
      {
        id: 'octal',
        options: [
          { id: 'o750', text: '750', rationale: 'Correct. Owner rwx is 4+2+1 = 7, group r-x is 4+0+1 = 5, others --- is 0.' },
          { id: 'o755', text: '755', rationale: 'That would give others r-x. The string ends in three dashes, so others have no permissions at all.' },
          { id: 'o570', text: '570', rationale: 'The classes are written in the order owner, group, others. 570 would give the owner r-x and the group rwx, which is the reverse.' },
          { id: 'o640', text: '640', rationale: 'That would be rw-r-----. The owner here has the execute bit too, and the group has execute but not write.' },
        ],
        answer: 'o750',
      },
      {
        id: 'owner',
        options: [
          { id: 'rwx', text: 'read, write and execute', rationale: 'Correct. The first three characters after the file type are rwx.' },
          { id: 'rx', text: 'read and execute, but not write', rationale: 'That is the group class. The owner class is the first triplet, rwx, and includes write.' },
          { id: 'r', text: 'read only', rationale: 'The owner triplet is rwx, which includes write and execute.' },
        ],
        answer: 'rwx',
      },
      {
        id: 'group',
        options: [
          { id: 'g-rx', text: 'read and run it, but not change it', rationale: 'Correct. The group triplet is r-x: read and execute, with the write bit unset.' },
          { id: 'g-rwx', text: 'read, change and run it', rationale: 'The group triplet is r-x. There is no w, so bob cannot modify the file.' },
          { id: 'g-none', text: 'do nothing with it', rationale: 'That describes the others class. bob matches the group class, which is r-x.' },
        ],
        answer: 'g-rx',
      },
      {
        id: 'other',
        options: [
          { id: 'o-none', text: 'do nothing with it', rationale: 'Correct. The last triplet is ---, so a user who is neither the owner nor in the group has no access.' },
          { id: 'o-r', text: 'read it, but not run or change it', rationale: 'That would need an r in the last triplet. It reads ---.' },
          { id: 'o-rx', text: 'read and run it', rationale: 'That would be the case for mode 755. This file has no bits set for others.' },
        ],
        answer: 'o-none',
      },
      {
        id: 'dir',
        options: [
          { id: 'd-list-enter', text: 'list the names in it and enter it, but not create or delete entries', rationale: 'Correct. On a directory, r lets you list the names, x (search) lets you open entries by name and pass through, and the missing w forbids creating, renaming or deleting entries.' },
          { id: 'd-all', text: 'list, enter, and create or delete entries', rationale: 'Creating or deleting entries needs write permission on the directory, and the group triplet r-x has none.' },
          { id: 'd-nothing', text: 'nothing, because execute only matters for files', rationale: 'On a directory, the execute bit means search permission: it is what allows entering it and reaching the entries inside.' },
        ],
        answer: 'd-list-enter',
      },
    ],
    explanation:
      'After the file type character, `ls -l` shows three triplets of **r** (read), **w** (write) and **x** (execute): first for the **owner**, then for the **group**, then for **others**. In octal each triplet is a digit: r is 4, w is 2 and x is 1, added together. So `rwx r-x ---` is 7, 5, 0, which is **750**.\n\nThe kernel applies only one class to a given process: the owner class if its user is the file\'s owner, otherwise the group class if it belongs to the file\'s group, otherwise the others class. So `alice` gets rwx, `bob` gets r-x and `carol` gets nothing (root, or a process holding a capability such as CAP_DAC_OVERRIDE, can bypass these checks). For a directory the bits mean something different: read lists the names, write allows creating and deleting entries, and execute is **search** permission, needed to reach anything inside.',
    productionImplications:
      'A common cause of "Permission denied" in deployments is reading these three triplets wrong: the account the process runs as is not the owner, not in the group, and so falls into the others class. Check with `ls -ld` on the directory itself, and remember that every directory along a path needs the search bit. Avoid fixing such errors by setting 777, which gives every account on the host write access.',
    misconceptions: [
      {
        claim: 'The most permissive class always wins, so a user who is in the group and also "other" gets both sets of rights.',
        correction: 'Only one class applies: owner first, then group, then others. The rights are not added together.',
      },
      {
        claim: 'The execute bit on a directory lets you run it.',
        correction: 'On a directory it is search permission: the right to access entries inside by name.',
      },
    ],
    modelAnswer:
      'The string has three triplets for owner, group and others. rwx r-x --- gives 7, 5 and 0, so mode 750. The owner can read, write and execute, members of the group can read and execute but not modify, and everyone else has no access. On a directory the same mode would let the group list it and enter it, but not create or delete entries.',
    followUps: [
      {
        prompt: 'A service account is the owner of a file with mode 040 and also a member of its group. Can it read the file?',
        difficulty: 'advanced',
        keyPoints: [
          'Only one class is applied, and the owner class is chosen first when the user owns the file',
          'The owner triplet is 0, so the read fails even though the group class would allow it',
          'This is why checking ownership matters as much as reading the mode',
        ],
      },
    ],
    prerequisites: ['Users and groups', 'Reading ls -l output'],
    versions: [],
    references: [
      {
        title: 'chmod(1p), POSIX Programmer\'s Manual: octal modes and the user, group and other parts of the mode',
        url: 'https://man7.org/linux/man-pages/man1/chmod.1p.html',
        kind: 'official',
      },
      {
        title: 'path_resolution(7), Linux manual page: owner, group and other classes; search permission on directories',
        url: 'https://man7.org/linux/man-pages/man7/path_resolution.7.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'bd3c6547c75ddbe4',
      limitations:
        'Checked against POSIX chmod and path_resolution(7). Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'infra-containers-011',
    tags: ['non-root', 'least-privilege', 'volume-ownership', 'permission-denied'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A non-root container that cannot write to its volume',
    prompt:
      'A fictional `export-worker` image sets `USER 10001:10001`, as the team\'s policy requires. In production its container writes CSV files to `/data/exports`, which is a mounted volume. Every write fails with "Permission denied", while reading existing files works. The exhibit shows the directory as the container sees it. Which change fixes the problem and keeps the container unprivileged?',
    exhibits: [
      {
        id: 'listing',
        kind: 'code',
        language: 'plaintext',
        title: 'Inside the container',
        code: code`
          $ id
          uid=10001 gid=10001 groups=10001

          $ ls -ld /data/exports
          drwxr-xr-x 2 root root 4096 Dec  1 08:00 /data/exports

          $ ls -l /data/exports
          -rw-r--r-- 1 root root 1530 Dec  1 08:00 2026-11.csv
        `,
      },
    ],
    options: [
      {
        id: 'chown',
        text: 'Make the volume directory owned by UID 10001 (for example with chown when the volume is prepared).',
        rationale:
          'Correct. The directory is owned by root with mode 755, so UID 10001 falls into the others class, which has only r-x. Giving that user ownership gives it the owner triplet, rwx, on this one directory and nothing more.',
      },
      {
        id: 'chmod777',
        text: 'Set the mode of the directory to 777 so that every user on the host can write to it.',
        rationale:
          'It would remove the error, but it also lets every account on the host, and every other container that mounts the volume, add and delete files. It trades the symptom for a wider exposure.',
      },
      {
        id: 'remove-user',
        text: 'Remove the `USER` instruction so the process runs as root, which can write to any directory.',
        rationale:
          'It works because root normally bypasses these permission checks (Linux does this through capabilities such as CAP_DAC_OVERRIDE), but it throws away the isolation the policy is there for: a compromise of the application then has root rights in the container, including on every mounted volume.',
      },
      {
        id: 'u-w',
        text: 'Run `chmod u+w /data/exports` when the volume is prepared, adding the write bit for the owner.',
        rationale:
          'The owner is root, not UID 10001. Adding write to the owner class helps root only, and the worker still falls into the others class, which has no write.',
      },
      {
        id: 'readonly',
        text: 'Mount the volume read-only and let the worker write the CSV files to the container\'s own filesystem instead.',
        rationale:
          'A read-only mount cannot be written at all, and files written to the container\'s own writable layer disappear with the container. It does not deliver the exports to the volume.',
      },
    ],
    answer: 'chown',
    explanation:
      'Running as an unprivileged user means the kernel applies the normal owner, group and others rules to the process, without the bypass that root normally has. The worker runs as UID 10001 with group 10001. The directory belongs to `root` and `root` with mode 755, so for this process the **others** class applies: read and search, no write. That matches the symptom exactly: reading works and writing does not.\n\nThe least-privilege fix is to change what the user is allowed on the thing it needs, not to widen access for everyone. Making the directory owned by UID 10001 does that. Giving the volume a group that the process belongs to, with group write, is an alternative; on Kubernetes the `fsGroup` field of the security context does this for volumes that support ownership management, so the volume belongs to a group of which the container processes are members.\n\nRunning as root, or opening the directory to everyone, makes the error disappear and removes the protection that the policy wants: a compromised application can then do far more damage.',
    productionImplications:
      'Plan volume ownership together with the image user: choose a fixed numeric UID and GID, document them, and prepare volumes accordingly (an init step, the platform\'s group setting for volumes, or an image that creates the directory with the right owner). Numeric IDs matter because the host and the container share the kernel\'s numbers, not names. Check "Permission denied" with `id` and `ls -ld` inside the container, as in the exhibit. Verify also that the pipeline enforces non-root, so that the policy is not just a convention (the exact mechanism depends on the platform and is not covered by the cited pages).',
    misconceptions: [
      {
        claim: 'Running as root is harmless inside a container, so it is a fine way to avoid permission problems.',
        correction: 'Root in the container normally bypasses file permission checks on everything it can reach, including mounted volumes, and widens the impact of any application compromise.',
      },
      {
        claim: 'chmod 777 is a safe quick fix because the volume only belongs to this container.',
        correction: 'Volumes outlive containers and can be mounted by others. World-writable gives every account that can reach it write access.',
      },
    ],
    modelAnswer:
      'The container runs as UID 10001, and the directory is owned by root with mode 755, so my process is in the others class with read and execute only. That is why reads work and writes fail. I would not run as root or use 777. I would give the unprivileged user ownership of that one directory when the volume is prepared, or on Kubernetes use fsGroup so the volume is group-writable for the container. That way the service can write its exports and nothing else.',
    followUps: [
      {
        prompt: 'The same image runs on a platform that assigns each Pod an arbitrary UID. How does that change your approach?',
        difficulty: 'advanced',
        keyPoints: [
          'Ownership by one fixed UID no longer works, so use a group that all assigned processes share, such as through fsGroup',
          'Files the image writes at build time must be group-accessible, not owned by a specific UID',
          'The application must not assume a particular UID or a home directory that it cannot write',
        ],
      },
    ],
    prerequisites: ['File ownership and permissions', 'Container user and privileges', 'Volumes'],
    versions: [],
    references: [
      {
        title: 'Dockerfile reference: USER sets the default user and group for the rest of the stage and for the container at runtime',
        url: 'https://docs.docker.com/reference/dockerfile/#user',
        kind: 'official',
      },
      {
        title: 'Kubernetes documentation: Configure a Security Context for a Pod or Container (runAsUser, fsGroup)',
        url: 'https://kubernetes.io/docs/tasks/configure-pod-container/security-context/',
        kind: 'official',
      },
      {
        title: 'path_resolution(7), Linux manual page: owner, group and other classes',
        url: 'https://man7.org/linux/man-pages/man7/path_resolution.7.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'aa35e590e40d7791',
      limitations:
        'Checked against path_resolution(7), the Dockerfile USER reference and the Kubernetes security context task page. Advice for platforms that assign arbitrary UIDs is practice without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'infra-containers-012',
    tags: ['shared-kernel', 'namespaces', 'isolation', 'kernel-user-space'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'What two containers on one host share',
    prompt: 'Two containers run on the same Linux host. `legacy-batch` is built from an Alpine-based image and `orders-api` from an Ubuntu-based image, so their user-space files and libraries differ. Which statement about the kernel they run on is correct?',
    options: [
      {
        id: 'one-kernel',
        text: 'Both run on the host\'s one kernel. The image supplies only user-space files; namespaces and cgroups give each container its own view and limits.',
        rationale: 'Correct. A container is an ordinary process of the host kernel with isolated views (namespaces) and limits (cgroups). The Alpine or Ubuntu base decides which libraries and tools the process finds, not which kernel it calls into.',
      },
      {
        id: 'own-kernel',
        text: 'Each container boots the kernel packaged in its own image, so the two containers can run different kernel versions side by side on one host.',
        rationale: 'That describes a virtual machine. An image has no kernel that is booted; the process makes system calls to the host kernel.',
      },
      {
        id: 'distro-kernel',
        text: 'The Ubuntu-based container uses an Ubuntu kernel and the Alpine-based one an Alpine kernel, because each distribution decides how system calls are handled.',
        rationale: 'The distribution of the image decides the user-space files, such as the C library and shell. System calls always go to the kernel of the host.',
      },
      {
        id: 'hypervisor',
        text: 'A hypervisor between the host and each container translates its system calls, so a kernel flaw on the host cannot reach the containers at all.',
        rationale: 'Containers are not separated by a hypervisor. Isolation comes from kernel features, which is why a kernel vulnerability can matter for every container on the host.',
      },
    ],
    answer: 'one-kernel',
    explanation: 'A container is a process (or a group of processes) of the host. The kernel isolates what it can see with **namespaces**, for example its own process ids, mount points and network stack, and limits what it can use with **cgroups**. There is no second kernel. The image provides the user-space part, which means programs, libraries and configuration files. When a program in either container opens a file or creates a socket, it makes a system call and the same host kernel serves it.\n\nThis is why containers start in milliseconds and use little memory compared with virtual machines, and also why the isolation is weaker: a flaw in the shared kernel affects every container on the host, and a container cannot load its own kernel or run a different kernel version.',
    productionImplications: 'It explains several operational facts. Upgrading the kernel means upgrading the host, not rebuilding images. A workload that needs a specific kernel feature or module needs a host that has it. Untrusted code is better isolated with a virtual machine or a sandboxed runtime than with an ordinary container. And a node-level problem such as the kernel killing a process for memory shows up in every container on the node.',
    misconceptions: [
      {
        claim: 'An Ubuntu-based image brings the Ubuntu kernel with it.',
        correction: 'An image holds user-space files. The kernel always comes from the host.',
      },
      {
        claim: 'Namespaces make a container as isolated as a virtual machine.',
        correction: 'Namespaces separate what a process can see. All containers still make system calls to the one host kernel.',
      },
    ],
    modelAnswer: 'Containers on one host share the host kernel. The image contributes the user-space files and libraries, namespaces give each container its own view of process ids, mounts and network, and cgroups limit its CPU and memory. So there is no per-container kernel: the kernel version and its bugs apply to every container, and the isolation is weaker than that of a virtual machine.',
    followUps: [
      {
        prompt: 'Name three things a namespace can isolate.',
        difficulty: 'foundational',
        keyPoints: [
          'Process ids, mount points, network devices and ports, hostname, user and group ids, IPC objects',
          'Each is a separate namespace type, so a container can share some and isolate others',
        ],
      },
      {
        prompt: 'A security team asks for stronger isolation of untrusted tenants. What options go beyond ordinary containers?',
        difficulty: 'advanced',
        keyPoints: [
          'Virtual machines or micro-VMs with their own kernel',
          'Sandboxed container runtimes that intercept or virtualise system calls',
          'Reducing privileges: non-root user, dropped capabilities, seccomp profiles',
        ],
      },
    ],
    prerequisites: ['What a process is', 'System calls'],
    versions: [],
    references: [
      {
        title: 'namespaces(7), Linux manual page: the types of namespace and what each isolates',
        url: 'https://man7.org/linux/man-pages/man7/namespaces.7.html',
        kind: 'official',
      },
      {
        title: 'cgroups(7), Linux manual page: limiting and monitoring resource usage of process groups',
        url: 'https://man7.org/linux/man-pages/man7/cgroups.7.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; claims checked against namespaces(7) and cgroups(7). Not verified: nothing beyond the man pages (VM versus container isolation is general knowledge).',
      fingerprint: 'e1a891c96e0de57c',
    },
  },
  {
    id: 'infra-containers-013',
    tags: ['cpu-scheduling', 'run-queue', 'preemption', 'time-sharing'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Sixteen busy threads on four cores',
    prompt: 'A Linux host has 4 CPU cores and nothing else running. A batch worker starts 16 threads that all compute without ever blocking, and all have the same priority. Which description of what the kernel scheduler does is correct?',
    options: [
      {
        id: 'share',
        text: 'All 16 are runnable but at most 4 run at once. The scheduler switches running threads out and runs others, so each gets about a quarter of a core.',
        rationale: 'Correct. Runnable threads wait for a core, the scheduler preempts the running ones, and with equal priorities the time is shared roughly equally. The wait for a core is added to every thread\'s latency, and every switch costs some work.',
      },
      {
        id: 'four-only',
        text: 'Only 4 threads are allowed to start. The other 12 are blocked and wait until some of the first four threads have finished.',
        rationale: 'The kernel does not limit how many threads can be runnable. All 16 are runnable and the scheduler multiplexes them over the 4 cores.',
      },
      {
        id: 'to-completion',
        text: 'Each thread runs until it finishes before the next one starts, because the kernel never interrupts a computation that is running.',
        rationale: 'Linux scheduling is preemptive: a running thread is switched out by the scheduler, so a thread that never blocks cannot keep a core to itself.',
      },
      {
        id: 'parallel',
        text: 'All 16 threads run in parallel, because a single core can execute any number of threads at exactly the same instant.',
        rationale: 'A core executes one thread at a time (ignoring hardware multithreading). With 16 runnable threads and 4 cores, 12 are waiting for a core at any moment.',
      },
    ],
    answer: 'share',
    explanation: 'A thread is **runnable** when it could use a CPU now, **running** when it holds a core, and **blocked** when it waits for something such as I/O or a lock. The scheduler keeps the runnable threads in run lists and gives cores to them. On Linux the standard time-sharing policy is preemptive: a running thread is switched out so that others get a turn. With 16 equal CPU-bound threads on 4 cores, each gets about 4/16 of a core.\n\nTotal throughput does not grow beyond 4 cores of work. More runnable threads than cores adds waiting time and context switches without adding computation, which is why CPU-bound pools are sized close to the number of cores.',
    productionImplications: 'Pool sizing and load readings follow from this. A pool of CPU-bound workers much larger than the core count only adds scheduling overhead and latency. A load average persistently above the core count means threads are waiting for CPU (or for I/O). A container with a CPU limit sees the same effect when its quota, not the host, is the bottleneck.',
    misconceptions: [
      {
        claim: 'A core runs several threads at once.',
        correction: 'A core runs one thread at a time. Concurrency comes from switching quickly between threads.',
      },
      {
        claim: 'A running thread keeps the CPU until it blocks.',
        correction: 'Linux preempts running threads, so a thread that never blocks still shares the core.',
      },
    ],
    modelAnswer: 'The kernel keeps runnable threads in run lists and gives each core to one of them at a time. It is preemptive, so a thread that never blocks is switched out after its turn. With 16 equal CPU-bound threads on 4 cores each gets about a quarter of a core, and the extra threads add waiting and context-switch cost, not throughput.',
    followUps: [
      {
        prompt: 'Why is a thread pool of 200 threads fine for a service that mostly waits on a database, but wrong for a CPU-bound one?',
        difficulty: 'intermediate',
        keyPoints: [
          'Blocked threads do not use a core, so many can wait cheaply',
          'Runnable CPU-bound threads compete for cores, so more than about the core count adds only switching cost',
          'Size CPU-bound pools near the core count, I/O-bound pools by the wait-to-compute ratio',
        ],
      },
    ],
    prerequisites: ['Processes and threads'],
    versions: [],
    references: [
      {
        title: 'sched(7), Linux manual page: preemptive scheduling, the runnable list and SCHED_OTHER',
        url: 'https://man7.org/linux/man-pages/man7/sched.7.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; preemption and SCHED_OTHER checked against sched(7). Not verified: 4/16 share is the idealised equal-priority case; hardware multithreading ignored as the item states.',
      fingerprint: '16ae5556d3115989',
    },
  },
  {
    id: 'infra-containers-014',
    tags: ['symbolic-link', 'paths', 'files-and-directories', 'deployment'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Switching a release with a symbolic link',
    prompt: 'A fictional host keeps each release of a service in its own directory: `/srv/app/releases/2026-12-01` and `/srv/app/releases/2026-12-07`. The service is started from `/srv/app/current`, which is a symbolic link whose target is `releases/2026-12-01`. A deployment script replaces the link so that its target is `releases/2026-12-07`. Which statement is correct?',
    options: [
      {
        id: 'path-string',
        text: 'The link is a small file holding a pathname. Replacing it changes where `/srv/app/current` leads from then on, copies nothing and leaves the old release alone, so rollback is pointing it back.',
        rationale: 'Correct. A symbolic link stores the name of another file and the name is looked up each time the path is used. Processes that already opened files keep using the files they opened, so a restart is needed for the service to use the new release.',
      },
      {
        id: 'hard-link',
        text: '`current` is another name for the same inode as the release directory, so both names always show the same data and deleting one name deletes the other as well.',
        rationale: 'That describes a hard link, which cannot point to a directory. A symbolic link holds a path and has its own inode.',
      },
      {
        id: 'copy',
        text: 'Replacing the link copies the new release into the place of the old one, so the old release is gone and a rollback would need a backup to restore it.',
        rationale: 'A symbolic link copies nothing. Both release directories stay where they are.',
      },
      {
        id: 'inode',
        text: 'The running service immediately sees the new files, because the kernel updates every file it has open so that it refers to the new target.',
        rationale: 'Open files stay bound to the files they referred to when opened. New opens through the path see the new target, which is why the service is normally restarted or reloaded after the switch.',
      },
    ],
    answer: 'path-string',
    explanation: 'A **symbolic link** is a special file whose content is a pathname. When a path goes through the link, the kernel substitutes that pathname and continues the lookup. Replacing the link changes the result of future lookups and nothing else. A **hard link** is different: it is a second directory entry for the same inode, indistinguishable from the first, and it cannot point to a directory or cross file systems. A symbolic link can dangle, when the name it holds no longer exists.\n\nKeeping each release in its own directory and switching a link to select one is a common way to deploy to a plain host. The switch is quick, and a rollback is the same operation pointed at the previous release.',
    productionImplications: 'Two details matter in practice. A running process keeps the files it already opened, so the service must be restarted or told to reload after the switch. And the new link should be put in place in one step, because a script that deletes the old link and then creates the new one leaves a moment in which the path does not exist.',
    misconceptions: [
      {
        claim: 'A symbolic link is another name for the same file data.',
        correction: 'That is a hard link. A symbolic link holds a path and is resolved by name each time.',
      },
      {
        claim: 'After the switch, running processes read the new release.',
        correction: 'Processes keep the files they have open. New opens through the path follow the new target.',
      },
    ],
    modelAnswer: 'A symbolic link is a file holding a pathname that is resolved at each use. Re-pointing `current` changes where the path leads for new lookups, copies nothing and leaves the old release in place, so rollback is pointing it back. Files already open keep referring to the old release until the service restarts.',
    followUps: [
      {
        prompt: 'How does a hard link differ from a symbolic link when the original name is deleted?',
        difficulty: 'foundational',
        keyPoints: [
          'The data survives while another hard link, or an open descriptor, exists, because the inode is shared',
          'A symbolic link breaks and dangles, because it holds only the old name',
        ],
      },
    ],
    prerequisites: ['Absolute and relative paths'],
    versions: [],
    references: [
      {
        title: 'symlink(7), Linux manual page: symbolic links and hard links',
        url: 'https://man7.org/linux/man-pages/man7/symlink.7.html',
        kind: 'official',
      },
      {
        title: 'path_resolution(7), Linux manual page: how a pathname is resolved',
        url: 'https://man7.org/linux/man-pages/man7/path_resolution.7.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; hard-link limits, dangling links checked against symlink(7). Not run on Linux. Not verified: atomic replacement of the link (production note), which is general knowledge.',
      fingerprint: 'eca5efbc390f7a1f',
    },
  },
  {
    id: 'infra-containers-015',
    tags: ['inode', 'unlink', 'open-file', 'disk-space', 'troubleshooting'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Disk still full after deleting the log',
    prompt: 'On a fictional host, the file system holding `/var/log` is 100% full and writes fail. An engineer ran `rm /var/log/app/app.log`, a 40 GiB log the service is still writing to. `ls /var/log/app` no longer lists the file, but `df` still reports the file system as full. `du -sh /var/log` reports only a few hundred MiB. The service has not been restarted. Which explanation and action fit?',
    options: [
      {
        id: 'open-descriptor',
        text: 'The name is gone but the service still holds the file open, so the kernel keeps the data. Check `/proc/<pid>/fd`, then restart the service or reopen the log.',
        rationale: 'Correct. `rm` removes a directory entry. The space is released only when the link count is zero and no process has the file open. `df` counts the allocated blocks, `du` adds up only files it can reach by name.',
      },
      {
        id: 'df-lag',
        text: '`df` is slow to update its numbers, so the free space will show up after a few minutes have passed without any action by anyone, once the file system catches up.',
        rationale: 'The space does not come back by waiting. As long as the service holds the file open and keeps writing, the space stays allocated.',
      },
      {
        id: 'second-link',
        text: '`rm` removed only one of two hard links to the log, and the second hard link still holds the data under another name somewhere else on the file system.',
        rationale: '`du` would then list the other name. Here `du` finds almost nothing, which points to data that has no name at all.',
      },
      {
        id: 'inodes',
        text: 'The file system ran out of inodes, so deleting one large file cannot help with the shortage of space that is reported, and only deleting many small files would.',
        rationale: 'Inode exhaustion is reported by `df -i` and happens with huge numbers of small files. The symptom here, 40 GiB of data with no name, is an open deleted file.',
      },
    ],
    answer: 'open-descriptor',
    explanation: 'A directory is a table that maps names to inodes. `rm` (the `unlink` system call) removes one name and decrements the inode\'s link count. The kernel frees the file only when the link count is zero **and** no process has it open: the man page for `unlink` says the file remains in existence until the last file descriptor referring to it is closed.\n\nThe tools disagree because they measure different things. `du` walks directory entries and sums the sizes of the files it finds, so it cannot see a file with no name. `df` asks the file system how many blocks are allocated, so it still counts the deleted file. The descriptor is visible as a link in `/proc/<pid>/fd` for that process.',
    productionImplications: 'This is a classic cause of a disk that stays full after cleanup. The robust fix is log rotation that signals or restarts the writer, or truncating the file in place, rather than deleting a file that is in use. Alerts should watch file-system usage, as `df` does, not only the sizes of visible files.',
    misconceptions: [
      {
        claim: 'Deleting a file always frees its disk space immediately.',
        correction: 'Deleting removes a name. The space is freed when no name and no open descriptor remains.',
      },
      {
        claim: '`du` and `df` must report the same usage.',
        correction: '`du` sums the files reachable by name, `df` reports allocated space of the whole file system, which includes deleted but still open files.',
      },
    ],
    modelAnswer: 'rm removes a directory entry, not the data. The kernel frees the file only after its last link and its last open file descriptor are gone. The service still has the log open, so df counts the blocks while du, which walks names, cannot see them. Confirm through /proc/<pid>/fd, then restart or reopen the log, and rotate logs properly in future.',
    followUps: [
      {
        prompt: 'What does the link count of an inode measure?',
        difficulty: 'foundational',
        keyPoints: [
          'The number of directory entries (hard links) that refer to the inode',
          'The data is freed only after the count reaches zero and all descriptors are closed',
        ],
      },
      {
        prompt: 'How would you free the space without restarting the service?',
        difficulty: 'advanced',
        keyPoints: [
          'Truncate the file through its descriptor entry in /proc/<pid>/fd, which empties the file the service holds',
          'A longer-term fix is rotation that tells the service to reopen its log, or logging to stdout',
        ],
      },
    ],
    prerequisites: ['Directories and inodes', 'File descriptors'],
    versions: [],
    references: [
      {
        title: 'unlink(2), Linux manual page: the file remains until the last descriptor is closed',
        url: 'https://man7.org/linux/man-pages/man2/unlink.2.html',
        kind: 'official',
      },
      {
        title: 'inode(7), Linux manual page: inodes and the link count',
        url: 'https://man7.org/linux/man-pages/man7/inode.7.html',
        kind: 'official',
      },
      {
        title: 'proc_pid_fd(5), Linux manual page: the descriptors of a process',
        url: 'https://man7.org/linux/man-pages/man5/proc_pid_fd.5.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; unlink(2) text on last descriptor confirmed; deleted-but-open file read back through a descriptor in Bash on Windows (MSYS), not on Linux. Not verified: df and du behaviour and /proc/<pid>/fd on a real host.',
      fingerprint: '428ee8ea47d02f7a',
    },
  },
  {
    id: 'infra-containers-016',
    tags: ['redirection', 'stderr', 'file-descriptors', 'shell'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Capturing both output streams of a job',
    prompt: 'A bash entrypoint runs `./sync.sh`. Its normal output and its error messages must both end up in `/var/log/sync.log`, and each run must add to the file instead of replacing what earlier runs wrote. Which command line does this?',
    options: [
      {
        id: 'append-both',
        text: './sync.sh >> /var/log/sync.log 2>&1',
        rationale: 'Correct. `>>` opens the file for appending and attaches it to standard output; `2>&1` then makes standard error a copy of standard output, which already points at the file.',
      },
      {
        id: 'wrong-order',
        text: './sync.sh 2>&1 >> /var/log/sync.log',
        rationale: 'Redirections are applied from left to right. Here `2>&1` copies standard output while it still points at the terminal, and only then is standard output moved to the file, so errors still go to the terminal.',
      },
      {
        id: 'truncate',
        text: './sync.sh > /var/log/sync.log 2>&1',
        rationale: 'Both streams reach the file, but `>` truncates the file to zero length at the start of every run, which destroys the earlier runs.',
      },
      {
        id: 'pipe-to-file',
        text: './sync.sh | /var/log/sync.log',
        rationale: 'A pipe connects the output of one command to the input of another command, not to a file, and `/var/log/sync.log` would be run as a program. Standard error is not part of the pipe either.',
      },
    ],
    answer: 'append-both',
    explanation: 'Every process starts with standard input (file descriptor 0), standard output (1) and standard error (2). A redirection changes where one of them points. `> file` opens the file for writing, truncating it if it exists; `>> file` appends. `2>&1` makes descriptor 2 refer to wherever descriptor 1 currently refers. Because bash applies redirections left to right, `cmd >> log 2>&1` sends both streams to the file, while `cmd 2>&1 >> log` leaves errors on the terminal. A pipe `|` connects the standard output of the left command to the standard input of the right one.',
    productionImplications: 'Lost error output is a common reason for an empty log in a cron job or an entrypoint script. In a container the better default is not to redirect at all: write to stdout and stderr and let the runtime collect them. Where a file is needed, the order of the redirections is what makes the capture complete.',
    misconceptions: [
      {
        claim: '`2>&1` can be written before or after the file redirection with the same effect.',
        correction: 'The order matters. `2>&1` copies where standard output points at that moment.',
      },
      {
        claim: '`>` adds to the end of the file.',
        correction: '`>` truncates an existing file. `>>` appends.',
      },
    ],
    modelAnswer: 'Standard output is descriptor 1 and standard error is 2. Use `>> file` to append and put `2>&1` after it, so that standard error is copied from standard output after it was pointed at the file: `./sync.sh >> /var/log/sync.log 2>&1`. Swapping the order leaves errors on the terminal, and a single `>` truncates the log on each run.',
    followUps: [
      {
        prompt: 'What does `cmd 2>/dev/null` do and when is it dangerous?',
        difficulty: 'foundational',
        keyPoints: [
          'It discards standard error by sending descriptor 2 to the null device',
          'It hides the failure messages you need when the command misbehaves',
        ],
      },
    ],
    prerequisites: ['Standard streams', 'File descriptors 0, 1 and 2'],
    versions: [
      {
        tech: 'GNU Bash',
        range: '5.x',
        note: 'Redirection order and the behaviour of > and >> checked by running them in Bash 5.',
      },
    ],
    references: [
      {
        title: 'Bash Reference Manual: Redirections (order of redirections, > and >>)',
        url: 'https://www.gnu.org/software/bash/manual/html_node/Redirections.html',
        kind: 'official',
      },
      {
        title: 'stdin(3), Linux manual page: standard input, output and error',
        url: 'https://man7.org/linux/man-pages/man3/stdin.3.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; redirection order, >> versus > and 2>&1 run in Bash 5.2 (Git Bash on Windows, not GNU/Linux). Not verified: the Bash manual Redirections page (fetch returned nothing).',
      fingerprint: '2da424dd3e9ba971',
    },
  },
  {
    id: 'infra-containers-017',
    tags: ['pipeline', 'exit-status', 'pipefail', 'shell', 'ci'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'A CI step that is green while the build fails',
    prompt: 'A CI job runs this bash script, and the next stage deploys whenever the script exits with status 0:\n\n```\n./gradlew build 2>&1 | tee build.log\n```\n\nThe build fails and `build.log` shows the failure, but the job is reported as successful and the deploy starts. Which explanation and fix are correct?',
    options: [
      {
        id: 'last-status',
        text: 'A pipeline returns the status of its last command, here `tee`, which succeeded. Run `set -o pipefail` first, so a failure anywhere in the pipeline fails it.',
        rationale: 'Correct. Without `pipefail`, Bash returns the status of the last command in the pipeline. With it, the status is that of the last command to exit non-zero, or zero if all succeed.',
      },
      {
        id: 'redirect-hides',
        text: 'The redirection `2>&1` turns the failure of the build into a success status, so remove that redirection from the line.',
        rationale: 'A redirection changes where output goes, not the exit status. The build still exits non-zero.',
      },
      {
        id: 'tee-swallows',
        text: '`tee` swallows the error output of the build, so the failure never reaches the shell at all. Replace `tee` with `cat` instead.',
        rationale: 'The build\'s error text is written to the log, so it is not swallowed, and `cat` would also exit with status 0. The status of the earlier command is simply not used.',
      },
      {
        id: 'and-instead',
        text: 'Replace the pipe with `&&` to chain the two commands, as in `./gradlew build && tee build.log`, so the second runs only after the first.',
        rationale: '`&&` runs `tee` after the build and tee would then read the terminal, not the build output. It does not capture the output the way the pipe did.',
      },
    ],
    answer: 'last-status',
    explanation: 'Every command ends with an **exit status**: zero means success and any other value means failure. The shell returns that status to its caller, and `&&` and `||` branch on it. For a pipeline, each command runs as a separate process at the same time, and unless `pipefail` is set the pipeline\'s status is the status of the last command only. `build | tee log` therefore reports the status of `tee`. Setting `set -o pipefail` makes the pipeline fail if any command fails; `set -e` makes the script stop at a failing command; `set -eo pipefail` is a common header for CI scripts.',
    productionImplications: 'CI and deploy scripts that pipe through `tee`, `grep` or `sed` are the usual place where a failure is lost. Put `set -o pipefail` (and usually `set -e`) at the top, test the failure path by making the first command fail on purpose, and be aware that `grep` returning 1 for no match also counts as a failure under `pipefail`.',
    misconceptions: [
      {
        claim: 'A pipeline fails when any of its commands fails.',
        correction: 'By default only the last command decides the status. `pipefail` changes this.',
      },
      {
        claim: '`cmd1 && cmd2` is the same as `cmd1 | cmd2`.',
        correction: '`&&` runs the second command only if the first succeeded, with no data passing between them. `|` runs both at once and connects output to input.',
      },
    ],
    modelAnswer: 'The pipeline `./gradlew build 2>&1 | tee build.log` returns the status of tee, the last command, so the failed build is invisible. Set `pipefail` (typically with `set -eo pipefail`) at the top of the script so any failure in the pipeline fails it, and check that the job now fails when the build fails.',
    followUps: [
      {
        prompt: 'What do `&&` and `||` do and how do they use exit status?',
        difficulty: 'foundational',
        keyPoints: [
          '`a && b` runs b only if a exits with status 0',
          '`a || b` runs b only if a exits non-zero',
          'Zero means success; the list status is that of the last command run',
        ],
      },
    ],
    prerequisites: ['Exit status', 'Pipes'],
    versions: [
      {
        tech: 'GNU Bash',
        range: '5.x',
        note: 'Pipeline status with and without pipefail checked by running it in Bash 5.',
      },
    ],
    references: [
      {
        title: 'Bash Reference Manual: Pipelines (exit status, pipefail)',
        url: 'https://www.gnu.org/software/bash/manual/html_node/Pipelines.html',
        kind: 'official',
      },
      {
        title: 'Bash Reference Manual: Lists of commands (&& and ||)',
        url: 'https://www.gnu.org/software/bash/manual/html_node/Lists.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed'],
      limitations:
        'Key and distractors read; pipeline status with and without pipefail and && / || run in Bash 5.2 (Git Bash), and checked against the Bash manual Pipelines and Lists pages. Not run on GNU/Linux.',
      fingerprint: '0e3263e33747318d',
    },
  },
  {
    id: 'infra-containers-018',
    tags: ['package-management', 'apt', 'reproducible-builds', 'version-pinning'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Why a rebuilt image has a different package',
    prompt: 'A Dockerfile contains `FROM debian:bookworm-slim` followed by `RUN apt-get update && apt-get install -y --no-install-recommends curl`. An image built in March behaves one way. The same Dockerfile, untouched, is rebuilt in December with the layer cache disabled, and the image contains a different version of `curl` and its libraries. Which explanation is correct?',
    options: [
      {
        id: 'index-moves',
        text: '`apt-get update` fetches the current index at build time, so `install` picks the version current then. To repeat a build, pin versions and the base digest.',
        rationale: 'Correct. Repositories move on, and the index fetched at build time decides which versions are available. Pinning exact versions trades reproducibility for the risk that an old version is no longer in the repository, so pins need maintenance.',
      },
      {
        id: 'base-only',
        text: 'Only the base image changes: `apt-get install` always installs the exact versions that were present in the image when it was first published, whatever the repositories offer now.',
        rationale: 'The install step runs against the freshly downloaded index and installs the repository\'s current candidate, not what the base image happened to contain.',
      },
      {
        id: 'no-recommends',
        text: '`--no-install-recommends` makes apt pick a random version of each package, so builds are never identical.',
        rationale: 'The option only tells apt not to install recommended packages. It has no effect on which version of a package is chosen, and apt does not pick versions at random.',
      },
      {
        id: 'cache-bug',
        text: 'Docker\'s layer cache corrupted the earlier layers, which is why the rebuild differs.',
        rationale: 'With the cache disabled, every instruction runs again. The difference comes from the changed repository contents, not from a cache fault.',
      },
    ],
    answer: 'index-moves',
    explanation: 'A **package manager** such as `apt` installs software from **repositories** and resolves **dependencies**. It keeps a local copy of each repository\'s **package index**, a list of available packages and versions. `apt-get update` refreshes that index from the configured sources; `apt-get install pkg` installs the best candidate version from the index together with the packages it requires. A specific version is selected with `pkg=version`, which can also downgrade and needs care.\n\nA build that runs `apt-get update` therefore depends on the state of the repositories at the time of the build. For a reproducible build, pin the versions that matter and the base image by digest, or avoid rebuilding and promote one image built once through the environments.',
    productionImplications: 'This is behind "it built last month" surprises and security patches that appear without a commit. The trade-off is real: unpinned packages pick up fixes automatically, pinned packages are stable but need regular updates. Many teams rebuild images on a schedule on purpose, with tests, instead of pinning everything. Run `apt-get update` and `install` in the same `RUN`, so a cached layer cannot reuse a stale index with a new install line.',
    misconceptions: [
      {
        claim: 'The same Dockerfile always produces the same image.',
        correction: 'Instructions that fetch from moving sources, such as package repositories and mutable tags, give different results at different times.',
      },
      {
        claim: 'Pinning a version makes the build safe forever.',
        correction: 'A pinned version can disappear from the repository, which then breaks the build. Pins need to be reviewed.',
      },
    ],
    modelAnswer: 'apt-get update fetches the current package index at build time and install chooses from that index, so the same Dockerfile gives different versions on different days. Pin package versions and the base image digest if you need identical results, accept that pins must be maintained, or build once and promote that image.',
    followUps: [
      {
        prompt: 'Why run `apt-get update` and `apt-get install` in the same RUN instruction?',
        difficulty: 'intermediate',
        keyPoints: [
          'Layers are cached per instruction, so a separate update layer can be reused while the install line changes',
          'The install then runs against an index that is out of date and can fail to find packages',
        ],
      },
    ],
    prerequisites: ['Docker image layers', 'Package repositories'],
    versions: [],
    references: [
      {
        title: 'apt-get(8), Debian manual page: update, install, version selection (pkg=version)',
        url: 'https://manpages.debian.org/trixie/apt/apt-get.8.en.html',
        kind: 'official',
      },
      {
        title: 'Docker documentation: Dockerfile best practices (apt-get)',
        url: 'https://docs.docker.com/build/building/best-practices/',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; apt-get update, install and version selection checked against the Debian apt-get(8) page and Docker best practices (update with install, pinning). One distractor rationale was rewritten. Not verified: the March versus December curl versions (illustrative).',
      fingerprint: '3d53bad5e2a9464f',
    },
  },
  {
    id: 'infra-containers-019',
    tags: ['package-management', 'apt-get', 'dependencies', 'package-index'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What the apt-get commands do',
    prompt: 'On a fresh Debian-based server you run `apt-get`. **Select all statements that are true.**',
    options: [
      {
        id: 'update-index',
        text: '`apt-get update` refreshes the local package index from the configured repositories. It does not install or upgrade any package.',
        rationale: 'Correct. The command resynchronizes the index files; the index is what later `install` and `upgrade` commands consult.',
      },
      {
        id: 'install-deps',
        text: '`apt-get install nginx` also retrieves and installs the other packages that `nginx` requires.',
        rationale: 'Correct. The manual states that all packages required by the packages specified for installation will also be retrieved and installed.',
      },
      {
        id: 'upgrade-no-remove',
        text: '`apt-get upgrade` installs the newest versions of the installed packages but never removes a package, and leaves an upgrade out if it would need to change the installation state of another package.',
        rationale: 'Correct. This is the documented behaviour of `upgrade`, which is why `dist-upgrade` or a full upgrade exists for changes that need removals.',
      },
      {
        id: 'update-upgrades',
        text: '`apt-get update` upgrades every installed package to its newest version.',
        rationale: '`update` only refreshes the index. `upgrade` is the command that installs newer versions.',
      },
      {
        id: 'pin-safe',
        text: 'Installing `pkg=1.2.3` can never replace a newer installed version with an older one.',
        rationale: 'The manual warns that selecting a version can downgrade packages and must be used with care.',
      },
    ],
    answer: ['update-index', 'install-deps', 'upgrade-no-remove'],
    explanation: 'A package manager has two jobs: knowing what is available and what each package needs, and putting the files in place. For `apt`, the **package index** is the list of available packages and versions taken from the **repositories** configured on the system. `update` refreshes the index. `install` resolves **dependencies** against the index and installs the named packages with the packages they require. `upgrade` brings installed packages to the newest version in the index without removing anything. The manual recommends running `update` before `upgrade`.',
    productionImplications: 'The usual sequence on a server or in an image build is `update` then `install`, in one step. Know the difference between refreshing information and changing the system: a "package not found" error right after provisioning usually means the index was never refreshed, and a surprise removal comes from a command that was allowed to remove packages.',
    misconceptions: [
      {
        claim: '`apt-get update` brings the system up to date.',
        correction: 'It updates only the package list. Installed software changes with `upgrade` or `install`.',
      },
    ],
    modelAnswer: '`update` refreshes the package index, `install` fetches the package and its dependencies, and `upgrade` installs newer versions of installed packages without removing any. Version pins such as `pkg=version` can downgrade, so they need care.',
    followUps: [
      {
        prompt: 'You get "Unable to locate package" on a new server. What is the first thing to try?',
        difficulty: 'foundational',
        keyPoints: [
          'Run `apt-get update` to refresh the package index',
          'Check that the repository for the package is configured and the name is right',
        ],
      },
    ],
    prerequisites: ['What a repository is'],
    versions: [],
    references: [
      {
        title: 'apt-get(8), Debian manual page: update, install and upgrade',
        url: 'https://manpages.debian.org/trixie/apt/apt-get.8.en.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Key and distractors read; update, install (dependencies), upgrade (no removals, held back) and the downgrade warning confirmed in Debian apt-get(8). Not verified: dist-upgrade behaviour beyond the sentence quoted.',
      fingerprint: '4edcc85855cadf77',
    },
  },
])
