import { defineLessons } from '../define'

/**
 * Part 7E, section "Linux mechanisms and containers": building images that build fast, ship little
 * and run correctly. It builds on linux-shell-files-and-host-tools (ENTRYPOINT, CMD, ARG, ENV and
 * apt in Dockerfiles), os-kernel-signals-and-scheduling (PID 1 and exec), processes-threads-and-jvm-memory
 * (the JVM memory budget) and security-supply-chain (SBOMs, provenance, pinning), and does not
 * repeat them. Layer sizes in the worked example are constructed. The executable practice is lab 2
 * of the cloud-platform-lab project, which has not been run for this lesson.
 */
export default defineLessons([
  {
    id: 'container-image-engineering',
    title: 'Container image engineering: context, cache, stages, users and secrets',
    objectives: [
      { concept: 'container-images', objective: 'cont-layer-cache' },
      { concept: 'container-images', objective: 'cont-image-hardening' },
    ],
    level: 3,
    prerequisites: ['container-isolation', 'environment-variables', 'package-management', 'unix-signals', 'jvm-memory-areas'],
    minutes: 75,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['container-isolation', 'environment-variables', 'package-management', 'unix-signals', 'jvm-memory-areas'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: a dependency layer rebuilt on every commit',
        items: [{ kind: 'question', id: 'infra-containers-001' }],
      },
      {
        id: 'context-and-cache',
        type: 'explanation',
        title: 'The build context and the layer cache',
        depths: {
          refresher: [
            '- The **build context** is the set of files the build can access. A `.dockerignore` at the root of the context removes files **before** they are sent to the builder.',
            '- Each instruction has a **cache key**. `RUN`: the command string (and the build arguments in scope). `COPY`/`ADD`: a checksum of the copied files, **without** modification times.',
            '- The first miss rebuilds every later instruction of the stage.',
            '- An `ARG` with a new value misses the cache at its first use, and **every `RUN` after it uses it implicitly**. Declare per-build arguments late.',
            '- `RUN --mount=type=cache` keeps a directory such as a package manager cache across builds without putting it in a layer.',
            '- On a fresh CI runner there is no local cache: export and import it with `--cache-to` and `--cache-from`.',
          ].join('\n'),
          foundational: [
            'The Linux lesson met the cache once: `apt-get update` and `install` belong in one `RUN`. This section gives the rules that decide every cache hit and miss, because a well-ordered Dockerfile can still rebuild everything for a reason that is not on the line that runs.',
            '',
            '**The context.** `docker build .` makes the current directory the build context: the set of files the build can access. The client reads a `.dockerignore` file at the root of the context, and matching files are removed from the context before it is sent to the builder. The patterns follow `.gitignore` style, `**` matches any number of directories, a `!` line makes an exception, and the last matching line wins. Without the file, `.git`, `target/`, local virtual environments and `.env` files are part of the context. BuildKit, the default builder, skips transferring context files that no instruction uses, so a Dockerfile that copies only `pom.xml` and `src/` never sends them; a broad `COPY . .` uses all of them, copies them into a layer, and a change to any of them changes that `COPY`’s cache key. The `.dockerignore` keeps them out whatever the instructions say.',
            '',
            '**Cache keys.** For a `RUN`, the builder looks only at the command string, not at the files the command would touch, so `RUN apt-get update` stays cached for months unless something before it changes. For `COPY` and `ADD`, it computes a checksum of the copied files; the documentation states that the modification time is not part of it. Once one instruction misses, every later instruction in the stage runs again, even if it would produce the same result.',
            '',
            '**Build arguments.** The Dockerfile reference adds a rule that surprises people: a changed `ARG` value causes the miss at its **first usage**, not at its definition, and every `RUN` after an `ARG` uses it implicitly as an environment variable. A `GIT_SHA` or build timestamp declared at the top of a stage therefore makes every `RUN` in it miss on every build. Declare such arguments just before the step that needs them, ideally at the end.',
            '',
            '**Mounts during `RUN`.** A cache mount (`RUN --mount=type=cache,target=/root/.m2 ...`) gives a step a directory that BuildKit keeps between builds; Docker describes it as cumulative across builds. It saves downloads when the dependency manifest changes, and the downloads do not end up in the image. A bind mount (`--mount=type=bind`) exposes files from the context or another stage to one step without copying them into a layer.',
            '',
            '**Cache on CI.** The cache lives on the builder. An ephemeral runner starts empty, so a well-ordered Dockerfile still rebuilds everything unless the pipeline exports the cache with `--cache-to` (for example to a registry) and imports it with `--cache-from`.',
            '',
            '**Common misconceptions.** A `RUN` is not re-run because the packages it would download have changed. A broad `COPY` late in the file still sends and checksums the whole context. And a build argument can invalidate steps that never mention it.',
          ].join('\n'),
          mechanism: [
            '**Ordering is cumulative.** Layer *n* depends on layer *n − 1*, so the builder cannot reuse a later layer once an earlier one changed: the filesystem it would apply to is different.',
            '',
            '**Secrets and the cache.** The value of a secret mounted with `--mount=type=secret` does not invalidate the cache; its id and mount path do. A changed token alone therefore does not rebuild the step that uses it.',
            '',
            '**Unused stages.** BuildKit builds only the stages the target depends on. The legacy builder processed every stage up to the target. A test stage that the final image does not reference is skipped unless you build it with `--target`.',
          ].join('\n'),
          production: [
            '- **Copy the dependency manifest first, install, then copy the source.** Keep frequently changing inputs at the end.',
            '- **Write the `.dockerignore` with the Dockerfile**, and include `.git`, build output, local environments and `.env` files.',
            '- **Declare per-build arguments late**, and keep them out of stages whose heavy steps should stay cached.',
            '- **Read the build log** (`--progress=plain`): each step says `CACHED` or shows its work. Do not assume the cache works on CI; check it.',
          ].join('\n'),
        },
        simplifications: [
          'Only BuildKit, the default builder since Docker Engine 23.0, is described.',
          'The external cache backends and their modes (`min` and `max`) are named, not compared.',
          'Whether cache-mount contents are exported with an external cache is not covered.',
        ],
      },
      {
        id: 'cache-keys-table',
        type: 'diagram',
        title: 'What each instruction’s cache key depends on',
        purpose:
          'Notice that the cache key of a `RUN` does not include the files the command reads or the packages it downloads, and that a build argument can change the key of steps that never mention it.',
        exhibit: {
          id: 'cache-key-sources',
          kind: 'table',
          title: 'Cache keys of Dockerfile instructions (BuildKit)',
          columns: ['Instruction', 'Its cache key depends on', 'Common trap'],
          rows: [
            ['`RUN`', 'The command string, the layer before it, and the build arguments in scope', '`RUN apt-get update` alone stays cached with a stale index; a `GIT_SHA` declared earlier makes it miss every time'],
            ['`COPY` / `ADD`', 'A checksum of the copied files (modification times ignored) and the layer before it', '`COPY . .` without a `.dockerignore` changes whenever any file in the context changes'],
            ['`ARG`', 'Nothing by itself: a changed value misses at its first use', 'Declared at the top of a stage, it reaches every later `RUN`'],
            ['`RUN --mount=type=secret`', 'The secret’s id and mount path, not its value', 'A rotated token does not rebuild the step'],
            ['`RUN --mount=type=cache`', 'The command and the mount options; the cache contents are not part of the layer', 'Contents live on the builder, so a fresh CI runner starts empty'],
          ],
          caption: 'After the first miss in a stage, every later instruction of that stage runs again.',
        },
        alt: 'A table with five rows and three columns: the instruction, what its cache key depends on, and a common trap. RUN depends on the command string, the layer before it and the build arguments in scope; the traps are that apt-get update alone stays cached with a stale index and that a GIT_SHA declared earlier makes it miss every time. COPY and ADD depend on a checksum of the copied files, ignoring modification times, and on the layer before; COPY . . without a dockerignore changes whenever any file in the context changes. ARG by itself contributes nothing; a changed value misses at its first use, and declared at the top of a stage it reaches every later RUN. A RUN with a secret mount depends on the secret id and mount path, not its value, so a rotated token does not rebuild the step. A RUN with a cache mount depends on the command and mount options while the cache contents are not part of the layer, and they live on the builder, so a fresh CI runner starts empty. The caption says that after the first miss in a stage every later instruction runs again.',
      },
      {
        id: 'worked-layered-push',
        type: 'worked-example',
        title: 'Worked example: what a one-class change pushes',
        problem:
          'A Spring Boot service is shipped two ways. Image A copies the fat jar in one `COPY`. Image B extracts the jar with `java -Djarmode=tools -jar application.jar extract --layers` in a builder stage and copies the four layers in four `COPY` steps, in the order Spring Boot documents: `dependencies` (74.0 MB), `spring-boot-loader` (0.3 MB), `snapshot-dependencies` (5.8 MB), `application` (1.4 MB). The fat jar holds the same files. CI builds and pushes 20 times a day, and each commit changes only application classes. How many megabytes does each image push per day? (Sizes constructed for this example.)',
        assumptions: [
          'The base image is pinned by digest and already in the registry.',
          'The builder cache is kept between builds, and only application classes change.',
          'Sizes are compressed layer sizes; manifests and configuration are ignored.',
        ],
        steps: [
          {
            text: 'Image A: the fat jar is one file, so any change to a class gives a new jar and a new layer: 74.0 + 0.3 + 5.8 + 1.4 = 81.5 MB per push.',
            why: 'A layer is the unit of transfer. If one byte of it changes, the whole layer is new.',
            state: 'A: 81.5 MB per push',
          },
          {
            text: 'Image B: the extracted `dependencies`, `spring-boot-loader` and `snapshot-dependencies` directories hold the same files as before, so their `COPY` steps are cache hits and the registry already has those layers. Only `application` is new.',
            why: 'The `COPY` cache key is a checksum of the copied files, without modification times, and the registry skips layers it already stores.',
            state: 'B: dependencies, loader, snapshot reused · application new (1.4 MB)',
          },
          {
            text: 'Multiply by 20 pushes a day for both images.',
            why: 'The saving matters per build: every push is also a pull on every node that runs the new version.',
            learnerCompletes: true,
            state: 'A: 20 × 81.5 = 1630 MB per day · B: 20 × 1.4 = 28 MB per day',
          },
        ],
        result:
          'Image A pushes 1630 MB a day and image B 28 MB, because image B isolates what changes in its last layer. Nodes pulling the new version download the same difference.',
        incorrectApproach: {
          approach: 'Keep the fat jar and add `--mount=type=cache` to the Maven step, expecting the push to shrink.',
          whyItFails:
            'A cache mount speeds up the build by keeping downloads on the builder. It does not change the image: the fat jar is still one layer that is new after every change, so every push is still 81.5 MB.',
        },
        next: { kind: 'question', id: 'infra-containers-020' },
      },
      {
        id: 'apply-push',
        type: 'application',
        title: 'Application: bytes pushed after a change with a snapshot dependency',
        item: { kind: 'question', id: 'infra-containers-020' },
      },
      {
        id: 'apply-arg-cache',
        type: 'application',
        title: 'Application: a Gradle build whose dependency step never hits the cache',
        item: { kind: 'question', id: 'infra-containers-021' },
      },
      {
        id: 'hardening',
        type: 'explanation',
        title: 'Stages, users, signals, secrets, digests and the JVM',
        depths: {
          refresher: [
            '- **Multi-stage:** build with a JDK, run with a JRE. Only the final stage is shipped; `COPY --from=<stage>` takes exactly what it names.',
            '- **User:** create a fixed UID and GID and set `USER`; nothing in a service needs root.',
            '- **Signals:** use the exec form so the application is PID 1, and end entrypoint scripts with `exec "$@"` or `exec java ...`. An exec-form array whose first element is `sh -c` still makes the shell PID 1; write `exec` before the last command.',
            '- **Secrets:** `ARG` and `ENV` values persist (history, configuration, `max` provenance). A file deleted in a later instruction is still in the earlier layer. Use `RUN --mount=type=secret` at build time and the platform’s secrets at run time.',
            '- **Tags and digests:** a tag can be moved; a digest names one image. Pin `FROM` by digest, update the pin on purpose, deploy by digest.',
            '- **Attestations:** provenance at `min` level is added by default; an SBOM needs `--sbom=true`. They describe the image; they do not make it safe.',
            '- **JVM:** container support is on by default on Linux. `-XX:MaxRAMPercentage` (default 25) sizes the heap from the container limit; the rest of the process needs the remainder.',
          ].join('\n'),
          foundational: [
            '**Stages.** A Dockerfile with several `FROM` lines has several stages, each with its own filesystem. Only the last stage (or the one named with `--target`) becomes the image, and it contains only what it copies with `COPY --from=<stage>`. For a Java service the first stage is a JDK and Maven image that resolves dependencies (with the POM copied first) and packages; the runtime stage starts from a JRE image and takes the jar or, better, the extracted layers. Maven, the JDK, the sources and the downloaded repository stay behind. A multi-stage build keeps out only what the last stage does not copy: `COPY --from=build /src /app` carries the whole source tree across, including anything the context contained.',
            '',
            '**User.** Docker’s best practices say that a service that can run without privileges should switch to a non-root user with `USER`, and suggest an explicit UID and GID so that the numbers do not change between builds. Files the service must write (a data directory, a temporary directory) need that owner. The volume-permission question earlier in the course shows what happens when they do not.',
            '',
            '**Signals.** The kernel lesson showed why the application must be PID 1 and the previous lesson why it also needs a `SIGTERM` handler. In a Dockerfile this means the exec form, `ENTRYPOINT ["java", "-jar", "app.jar"]`. The shell form runs the command under `/bin/sh -c`, which the Dockerfile reference says does not pass signals, so the executable is not PID 1. The same trap hides in the exec form: `["sh", "-c", "migrate && java -jar app.jar"]` makes `sh` PID 1. It must stay alive while `migrate` runs, and Debian’s `/bin/sh` (dash, as built by Debian) then starts `java` as its child rather than replacing itself. Some shells do exec the last command of a `-c` string, so write `exec` explicitly instead of relying on either behaviour. An entrypoint script should end with `exec`, as Docker’s best practices show with `exec "$@"`.',
            '',
            '**Secrets.** Docker’s build documentation says build arguments and environment variables are inappropriate for secrets because they persist in the final image: `ENV` values sit in the image configuration that `docker inspect` shows, build arguments are visible in `docker history`, and `mode=max` provenance records build argument values. Layers are additive, so a credentials file copied in one instruction and deleted in the next is still extractable. A secret mount, `RUN --mount=type=secret,id=maven-settings,target=/root/.m2/settings.xml mvn ...`, makes the file available for that one instruction, and the provenance documentation says secret mounts are never included in attestations. At run time, secrets come from the orchestrator or Compose secrets, as mounted files where possible.',
            '',
            '**Tags and digests.** A tag such as `21-jre` is a name the publisher can move to a newer image; that is how you get patches, and also how two builds of the same Dockerfile get different bases. A digest (`image@sha256:...`) identifies exactly one image. Docker’s documentation says pinning guarantees the image is always the same, and also that you opt out of automatic security fixes, so a digest pin needs an update process, for example a bot that proposes new digests. Deploy by digest too, so that what was tested is what runs.',
            '',
            '**Provenance and SBOM.** BuildKit can attach attestations to the image index: **provenance** (how the image was built) is added at `min` level by default, and an **SBOM** (what the image contains) when you pass `--sbom=true`. The supply chain lesson covers what to do with them. For this lesson the point is literacy: they are evidence for decisions, not a certificate that the image is safe.',
            '',
            '**The JVM in a container.** On Linux the JVM detects the container (`UseContainerSupport` is on by default) and uses its memory limit as the memory available to it. Its default heap ceiling is 25% of that (`-XX:MaxRAMPercentage`). Setting the percentage instead of a fixed `-Xmx` lets the heap follow the limit when the manifest changes; the value must leave room for everything else in the process, which the JVM memory lesson budgets in detail. CPU detection follows the quota from the CPU limit, as the processor-count question shows.',
            '',
            '**Common misconceptions.** A small image is not a secure image, and a non-root user limits damage without preventing it. A JSON array is not proof that the application is PID 1. And a pinned digest is not "set and forget".',
          ].join('\n'),
          mechanism: [
            '**Why deletion does not help.** An image is an ordered list of layer archives. A later layer can only add files or record deletions (whiteouts); the earlier archive is unchanged and travels with the image. `docker history --no-trunc` and the layer archives in a registry expose both.',
            '',
            '**Where values end up.** `ENV` goes into the image configuration JSON. `ARG` values appear in the history of the instructions that used them, and in `max` provenance. Secret mounts are attached to one `RUN` and are not stored in layers, configuration or attestations.',
            '',
            '**Attestation storage.** Attestations attach to the image as a manifest in the image index, stored as JSON blobs, so they can be inspected in the registry without pulling the image. The default `docker` driver needs the containerd image store to keep them.',
          ].join('\n'),
          production: [
            '- **Review Dockerfiles for run-time behaviour, not only size:** PID 1, user, health check tools, secrets and tags.',
            '- **Make the checks automatic:** fail CI on UID 0, scan configuration and layers for secrets, run a stop test.',
            '- **Own the base images:** a small set of pinned, regularly rebuilt bases, with automation that proposes digest updates.',
            '- **Rotate any credential that reached an image,** then remove the affected images; deleting an image does not undo the exposure.',
          ].join('\n'),
        },
        simplifications: [
          'Distroless and custom runtimes built with jlink are mentioned only through the earlier restructuring question.',
          'Image signing and admission policies belong to the supply chain lesson and are not covered.',
          'The JVM memory budget is not repeated; the JVM memory lesson covers it.',
        ],
      },
      {
        id: 'guided-multi-stage',
        type: 'guided',
        title: 'Guided practice: completing a multi-stage build for a Maven service',
        item: { kind: 'question', id: 'infra-containers-006' },
        support:
          'For each blank, ask which stage’s filesystem the instruction acts on, whether its result is stored in a layer, and which process will be PID 1. Hints are available if you are stuck.',
      },
      {
        id: 'apply-secrets',
        type: 'application',
        title: 'Application: credentials in a Python image build',
        item: { kind: 'question', id: 'infra-containers-008' },
      },
      {
        id: 'recall-restructure',
        type: 'recall',
        title: 'Recall: restructuring the image build of a JVM service',
        item: { kind: 'question', id: 'infra-containers-003' },
      },
      {
        id: 'transfer-python-review',
        type: 'transfer',
        title: 'Transfer: reviewing the image of a Python reporting service',
        item: { kind: 'question', id: 'infra-containers-022' },
        shift:
          'The image is a Python service that already follows the headline practices, so the defects have to be found in how each practice is undone: the stage boundary, the exec-form array and the run-time configuration.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'The build context is everything the build can access; a `.dockerignore` keeps `.git`, build output and `.env` files out of it and out of cache keys.',
          'A `RUN` is cached by its command string and the arguments in scope, a `COPY` by a checksum of the copied files without modification times. After the first miss, everything later in the stage runs again.',
          'A changed `ARG` reaches every later `RUN` of its stage. Declare per-build values such as commit hashes late.',
          'Cache mounts speed up builds; layered jars shrink pushes. Only changed layers travel to the registry and to nodes.',
          'Ship only the last stage: JRE, the application, a fixed non-root user and an exec-form entrypoint that makes the application PID 1.',
          'Never pass secrets through `ARG`, `ENV` or a copied file; use secret mounts at build time and the platform’s secrets at run time. Rotate anything that leaked.',
          'Pin bases by digest with an update process, deploy by digest, and treat provenance and SBOMs as evidence, not as proof of safety.',
          'Let the JVM size its heap from the container limit with `MaxRAMPercentage`, leaving room for the rest of the process.',
        ],
      },
    ],
    completion: {
      attempt: ['quick-check', 'apply-push', 'apply-arg-cache', 'apply-secrets', 'recall-restructure', 'transfer-python-review'],
    },
    resources: [
      { kind: 'lesson', id: 'linux-shell-files-and-host-tools' },
      { kind: 'lesson', id: 'security-supply-chain' },
      { kind: 'lesson', id: 'processes-threads-and-jvm-memory' },
      { kind: 'lesson', id: 'containers-from-linux-mechanisms' },
      { kind: 'primer', id: 'infrastructure/containers' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '5bd7be3f04151525',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
])
