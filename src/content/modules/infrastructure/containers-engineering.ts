import { code, defineQuestions } from '@/content/define'

/**
 * Part 7E: Linux mechanisms behind containers, image engineering, and container networking,
 * storage and Compose. Every command output in an exhibit is constructed for the question and
 * says so; the formats follow the cited documentation. Nothing here was measured in the
 * cloud-platform-lab labs, which have not been run.
 */
export default defineQuestions('infrastructure', 'containers', [
  {
    id: 'infra-containers-020',
    tags: ['image-layers', 'layered-jar', 'registry-push', 'layer-cache', 'spring-boot'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Bytes pushed after a change to a layered Spring Boot image',
    prompt:
      'The image of `fare-quote-service` is built with the Dockerfile shown. Version 1.14.2 is already in the registry, and the table gives the compressed size of each layer of that version. The builder\'s cache is kept between CI runs.\n\nThe next commit changes one class of the application and picks up a new build of the internal library `pricing-rules:3.3.0-SNAPSHOT`. Nothing else changes: the same base image digest, the same released dependencies, the same Spring Boot version.\n\nHow many megabytes of layer data does `docker push` upload for the new version? Ignore the manifest and the image configuration, which are a few kilobytes.',
    exhibits: [
      {
        id: 'dockerfile',
        kind: 'code',
        language: 'bash',
        title: 'Dockerfile',
        code: code`
          # syntax=docker/dockerfile:1
          FROM eclipse-temurin:21-jre@sha256:<pinned digest> AS builder
          WORKDIR /builder
          COPY target/fare-quote-service.jar application.jar
          RUN java -Djarmode=tools -jar application.jar extract --layers --destination extracted

          FROM eclipse-temurin:21-jre@sha256:<pinned digest>
          WORKDIR /application
          COPY --from=builder /builder/extracted/dependencies/ ./
          COPY --from=builder /builder/extracted/spring-boot-loader/ ./
          COPY --from=builder /builder/extracted/snapshot-dependencies/ ./
          COPY --from=builder /builder/extracted/application/ ./
          USER 10001
          ENTRYPOINT ["java", "-jar", "application.jar"]
        `,
      },
      {
        id: 'layers',
        kind: 'table',
        title: 'Layers of version 1.14.2 in the registry (sizes constructed for this question)',
        columns: ['Layer', 'Created by', 'Compressed size (MB)'],
        rows: [
          ['Base image layers', 'FROM eclipse-temurin:21-jre@sha256:...', 96.0],
          ['dependencies', 'COPY --from=builder .../dependencies/', 74.0],
          ['spring-boot-loader', 'COPY --from=builder .../spring-boot-loader/', 0.3],
          ['snapshot-dependencies', 'COPY --from=builder .../snapshot-dependencies/', 5.8],
          ['application', 'COPY --from=builder .../application/', 1.4],
        ],
        caption: 'WORKDIR, USER and ENTRYPOINT add no file data worth counting. The builder stage is not pushed.',
      },
    ],
    unit: 'MB',
    expected: 7.2,
    fullWithinPct: 3,
    explanation:
      'Two mechanisms decide the answer: which layers come out **identical** to the previous build, and the fact that a registry stores layers by digest, so `docker push` skips a layer the repository already has (the push output says "Layer already exists").\n\nWalk the runtime stage:\n\n- **Base image layers:** same digest, already in the registry. 0 MB.\n- **dependencies:** the builder stage reruns, because the jar copied into it changed. But the extracted `dependencies/` directory holds the same released jars with the same content. The cache key of `COPY` is computed from the files being copied, and the documentation states that the modification time is not part of it, so this `COPY` is a cache hit and yields the same layer. 0 MB.\n- **spring-boot-loader:** same Spring Boot version, same files, cache hit. 0 MB.\n- **snapshot-dependencies:** the new build of `pricing-rules` is a different jar, so this `COPY` misses the cache and produces a new layer. 5.8 MB.\n- **application:** the changed class is here; it would also be rebuilt because the layer before it missed. 1.4 MB.\n\nTotal: 5.8 + 1.4 = **7.2 MB**.\n\nThe tempting wrong answers each skip one mechanism: 1.4 MB forgets that a SNAPSHOT dependency lives in its own layer that also changed; 81.5 MB treats the four application layers as one fat jar; 177.5 MB forgets that the base layers are already in the registry.',
    productionImplications:
      'This is why Spring Boot orders the layers from least to most likely to change: a typical commit pushes and pulls only the last one or two layers, so builds, pushes, node pulls during scale-out and rollbacks stay fast. Snapshot dependencies get their own layer because they change between builds while released dependencies do not; a team that depends on many snapshots loses part of the benefit. The saving relies on the cache: on an ephemeral CI runner without an imported cache, the builder still produces identical bytes for an unchanged layer only if the build is reproducible, so check the push log for "Layer already exists" rather than assuming it.',
    misconceptions: [
      {
        claim: 'Every layer after the first changed one is uploaded again.',
        correction:
          'Every later instruction is re-executed after a cache miss, but a layer whose content and therefore digest is unchanged is not uploaded again. Here the changed layers happen to be the last two.',
      },
      {
        claim: 'Rerunning the builder stage changes every file it extracts, so every COPY from it misses the cache.',
        correction:
          'The COPY cache key comes from the copied files, and the modification time is not part of it. Identical extracted files give a cache hit.',
      },
    ],
    modelAnswer:
      'I count only the layers whose content changes. The base layers and the released dependencies are identical, so the registry already has them, and the loader layer is the same Spring Boot version. The snapshot library got a new build, so the snapshot-dependencies layer is new at 5.8 MB, and the application layer with my changed class is new at 1.4 MB. That is 7.2 MB. The builder stage reran, but COPY compares the extracted files, not their timestamps, so the dependency layer is a cache hit.',
    followUps: [
      {
        prompt: 'The same change is built on a fresh CI runner with no cache imported. What changes in the build and in the push?',
        difficulty: 'advanced',
        keyPoints: [
          'Every step runs, because there is no cache to hit',
          'Whether the dependency layer is uploaded again depends on whether the rebuilt layer has the same digest as the stored one',
          'Identical file content alone does not guarantee an identical layer digest; reproducibility of the layer tarball is a separate property',
          'Import the cache from the registry or the CI cache backend, and read the push log rather than assuming',
        ],
      },
    ],
    prerequisites: ['Image layers and the build cache', 'Multi-stage builds'],
    versions: [
      { tech: 'Spring Boot', range: '3.3+', note: 'Layer extraction with -Djarmode=tools; earlier versions used the layertools mode.' },
      { tech: 'Docker Engine', range: '23.0+', note: 'BuildKit is the default builder.' },
    ],
    references: [
      { title: 'Spring Boot reference: Efficient Container Images (layer index and order)', url: 'https://docs.spring.io/spring-boot/reference/packaging/container-images/efficient-images.html', kind: 'official' },
      { title: 'Spring Boot reference: Dockerfiles (extracting layers into separate COPY steps)', url: 'https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html', kind: 'official' },
      { title: 'Docker documentation: Build cache invalidation (COPY checksums ignore mtime)', url: 'https://docs.docker.com/build/cache/invalidation/', kind: 'official' },
      { title: 'Docker CLI reference: docker image push', url: 'https://docs.docker.com/reference/cli/docker/image/push/', kind: 'official' },
    ],
    hints: ['Which of the four application layers contain files that are different after this commit?', 'Does the registry need a layer it already stores?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '8093b6293227b092',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-021',
    tags: ['layer-cache', 'build-args', 'dockerfile', 'buildkit', 'ci-builds'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A Gradle build whose dependency step never hits the cache',
    prompt:
      'CI builds `ledger-api` for every commit with `docker build --build-arg GIT_SHA=$(git rev-parse HEAD) -t ledger-api:$(git rev-parse --short HEAD) .`. The builder cache is kept between runs, and most commits change only files under `src/`. The build log shows that the `gradle dependencies` step runs on every build, although `settings.gradle.kts` and `build.gradle.kts` did not change.\n\nSelect the **one line** whose position causes this. Moving that line further down, and changing nothing else, fixes it.',
    snippet: {
      language: 'bash',
      code: code`
        # syntax=docker/dockerfile:1
        FROM gradle:8.10-jdk21 AS build
        ARG GIT_SHA
        WORKDIR /src
        COPY settings.gradle.kts build.gradle.kts ./
        RUN --mount=type=cache,target=/cache \
            gradle --gradle-user-home /cache dependencies --no-daemon -q
        COPY src ./src
        RUN --mount=type=cache,target=/cache \
            gradle --gradle-user-home /cache bootJar --no-daemon -q -PgitSha=\${GIT_SHA}

        FROM eclipse-temurin:21-jre
        WORKDIR /app
        COPY --from=build /src/build/libs/ledger-api.jar app.jar
        ARG GIT_SHA
        LABEL org.opencontainers.image.revision=\${GIT_SHA}
        USER 10001
        ENTRYPOINT ["java", "-jar", "app.jar"]
      `,
    },
    answer: [3],
    lineNotes: {
      '5': 'The build files did not change, and the cache key of `COPY` comes from the copied files, so this step is a cache hit.',
      '6': 'This step is the victim. It does not mention `GIT_SHA`, but it comes after the `ARG` in the same stage, and every `RUN` there receives the build argument in its environment. The cache mount affects what the step can reuse, not whether the step itself is cached.',
      '9': 'This step reads `GIT_SHA` and copies nothing new itself, but it follows `COPY src ./src`, which changes with every commit. It is expected to run every time.',
      '15': 'An `ARG` is scoped to the stage that declares it, so the runtime stage must declare it again to use it. Here it comes after the only `COPY`, so a new value affects only the `LABEL`.',
      '16': 'A label is image metadata. A new value per commit is the intent and costs nothing, because it comes last.',
    },
    explanation:
      'The Dockerfile reference describes how build arguments affect the cache: when an `ARG` has a different value than in the previous build, the cache misses at its **first usage**, not at its definition, and **every `RUN` instruction after an `ARG` uses it implicitly** as an environment variable. CI passes a new `GIT_SHA` for every commit.\n\nLine 3 declares `GIT_SHA` at the top of the build stage. The first `RUN` after it is the `gradle dependencies` step on line 6. Its command string is unchanged, but its environment now contains a new value of `GIT_SHA`, so it misses the cache, and every later step of the stage runs again. The build files on line 5 are innocent.\n\nThe fix is to declare the argument just before the step that needs it:\n\n```\nCOPY src ./src\nARG GIT_SHA\nRUN --mount=type=cache,target=/cache gradle ... bootJar -PgitSha=${GIT_SHA}\n```\n\nThe dependency step then has no changing input and stays cached until a build file changes. The same applies to any argument whose value changes with every build: a timestamp, a build number or a commit hash.',
    productionImplications:
      'Version stamps are a common, quiet cause of slow pipelines: the Dockerfile looks well ordered, the cache is configured, and yet the expensive steps run every time. Declare per-build arguments as late as possible, ideally in the last stage and after the heavy steps, or inject version information as a label or a file in the final stage only. When a step reruns unexpectedly, look at what it can see, not only at what it mentions: the base image, the files copied before it, and the build arguments in scope. Do not use build arguments for secrets either: their values can appear in image history and in `max` provenance.',
    misconceptions: [
      {
        claim: 'A build argument affects the cache only for instructions that reference it.',
        correction:
          'The documentation says every RUN after an ARG uses it implicitly as an environment variable, so a changed value can make all of them miss.',
      },
      {
        claim: 'Declaring an ARG at the top of the Dockerfile is harmless because the declaration itself does not miss the cache.',
        correction:
          'The miss happens at the first usage, which for a RUN-heavy stage is the very next RUN. Where it is declared decides where that is.',
      },
    ],
    modelAnswer:
      'The ARG on line 3 is the cause. CI passes a new commit hash every build, and every RUN after an ARG in the same stage gets it as an environment variable, so the gradle dependencies step misses the cache even though it never mentions the variable and the build files did not change. I would move the ARG down to just before the bootJar step, which runs on every commit anyway, so the dependency layer stays cached until build.gradle.kts changes.',
    followUps: [
      {
        prompt: 'The team moves `ARG GIT_SHA` above the first `FROM` instead. Does that fix the cache problem, and does the label still get its value?',
        difficulty: 'advanced',
        keyPoints: [
          'An ARG before the first FROM is in global scope and can be used in FROM lines',
          'It is not available inside a stage unless the stage declares ARG GIT_SHA again (without a value)',
          'So the RUN steps no longer see it and the cache problem goes away, but the bootJar step and the label need a re-declaration in their stages',
          'The re-declaration should again come after the heavy steps',
        ],
      },
    ],
    prerequisites: ['Image layers and the build cache', 'Build arguments'],
    versions: [{ tech: 'Docker Engine', range: '23.0+', note: 'BuildKit is the default builder; the ARG cache rule is documented in the Dockerfile reference.' }],
    references: [
      { title: 'Dockerfile reference: ARG, impact on build caching', url: 'https://docs.docker.com/reference/dockerfile/#impact-on-build-caching', kind: 'official' },
      { title: 'Docker documentation: Build cache invalidation (build arguments)', url: 'https://docs.docker.com/build/cache/invalidation/', kind: 'official' },
      { title: 'Docker documentation: Optimize cache usage in builds', url: 'https://docs.docker.com/build/cache/optimize/', kind: 'official' },
    ],
    hints: ['Which instructions can see the value of `GIT_SHA`, even without mentioning it?', 'Where does the first cache miss happen?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '7bbf24a22f413cf8',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-022',
    tags: ['dockerfile-review', 'non-root', 'build-context', 'pid-1', 'secrets', 'python'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Reviewing the image of a Python reporting service',
    prompt:
      'A pull request introduces the image for `reports-api`, a Python service run with gunicorn. The author points out that it already uses a multi-stage build, a slim runtime base and an exec-form `ENTRYPOINT`. The repository has no `.dockerignore`; its root contains `.git/`, `.venv/`, `tests/` and a `.env` file with developer credentials. Production runs the image as `reports-api:latest` with a 512 MiB memory limit and two replicas, behind a load balancer that uses the health check.\n\nReview the Dockerfile. For each problem you find, say what goes wrong in production and what you would change.',
    exhibits: [
      {
        id: 'dockerfile',
        kind: 'code',
        language: 'bash',
        title: 'Dockerfile in the pull request',
        code: code`
          FROM python:3.12 AS build
          WORKDIR /src
          COPY . .
          RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

          FROM python:3.12-slim
          WORKDIR /app
          COPY --from=build /install /usr/local
          COPY --from=build /src /app
          ENV DATABASE_URL=postgresql://reports:Winter2026@db:5432/reports
          EXPOSE 8000
          HEALTHCHECK CMD curl -fs http://localhost:8000/healthz || exit 1
          ENTRYPOINT ["/bin/sh", "-c", "alembic upgrade head && gunicorn -b 0.0.0.0:8000 reports.wsgi:app"]
        `,
      },
    ],
    rubric: [
      { id: 'context-leak', text: 'Sees that without a .dockerignore the whole context, including .env, .git and .venv, is copied into the build stage and then into the final image by COPY --from=build /src /app; fixes it with a .dockerignore and by copying only the application package', weight: 3, level: 'must' },
      { id: 'env-secret', text: 'Flags the password in ENV: it is stored in the image configuration, visible to docker inspect and in every container; moves it to a run-time secret, and says the exposed credential must be rotated', weight: 3, level: 'must' },
      { id: 'pid1', text: 'Explains that the exec form runs /bin/sh -c with a command list, so the shell (Debian\'s dash here, which forks the last command rather than exec-ing it) stays PID 1, gunicorn never receives SIGTERM, and every stop ends in SIGKILL after the grace period; fixes it with exec in the command or a script that ends in exec', weight: 3, level: 'must' },
      { id: 'root', text: 'Notes that no USER is set, so the service runs as root; adds a fixed unprivileged UID and checks file ownership', weight: 2, level: 'must' },
      { id: 'cache-order', text: 'Reorders the build stage: copy requirements.txt and install before copying the source, so a code change does not reinstall dependencies', weight: 1, level: 'senior' },
      { id: 'healthcheck-tool', text: 'Questions whether curl exists in the slim runtime image and proposes a check that uses what the image has (for example a small Python request) and a dedicated health endpoint', weight: 1, level: 'senior' },
      { id: 'tags', text: 'Replaces deployment by latest with an immutable tag or digest, and pins the base images by digest with an update process', weight: 2, level: 'senior' },
      { id: 'migrations', text: 'Points out that running alembic upgrade at every container start makes two replicas migrate concurrently and couples start-up to schema changes; moves migrations to a separate, single job in the release', weight: 2, level: 'staff' },
      { id: 'verify', text: 'Says how each fix is verified: docker history and image inspect for secrets and files, id -u in the container, docker stop timing and exit code, build log for cached steps', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Accepts the image because it is multi-stage and slim',
      'Treats the exec-form JSON array as proof that the application is PID 1',
      'Suggests removing the .env file in a later RUN step to clean the image',
      'Moves the password into an ARG instead of a run-time secret',
    ],
    explanation:
      'The headline practices are present, which is what makes the review hard: each one is undone by a detail.\n\n**Multi-stage, but the stage boundary leaks.** With no `.dockerignore`, `COPY . .` sends the whole context to the builder, and `COPY --from=build /src /app` then carries all of it into the runtime image: `.env` with credentials, the Git history, the local virtual environment and the tests. A multi-stage build only keeps out what the last stage does not copy. Add a `.dockerignore` and copy only the application package.\n\n**A secret in `ENV`.** `ENV` values are stored in the image configuration. Anyone who can pull the image reads the database password with `docker inspect`, and every container has it in its environment. Inject it at run time from a secret store, and rotate it, because the image may already have been pushed.\n\n**Exec form, but not the application.** The JSON array makes `/bin/sh` the program, and its argument is a list joined with `&&`. The shell has to stay alive while `alembic` runs, and the `/bin/sh` of this Debian-based image is Debian\'s dash, whose Debian build does not replace itself with the last command of a `-c` string. So it remains PID 1 and gunicorn is its child. (Some other shells do exec the last command; an explicit `exec` makes the result the same everywhere.) `docker stop` or a Pod deletion sends `SIGTERM` to the shell, which has no handler, so the signal is not delivered, and the container is killed after the grace period. Use `exec gunicorn ...` as the last command, or move migrations out and make gunicorn the entrypoint.\n\n**Root.** There is no `USER`, so the service runs as root inside the container.\n\n**Smaller points.** Copying the source before `pip install` reinstalls dependencies on every code change. The health check calls `curl`, which a slim base image may not contain: verify with `command -v curl` in the image, or use a check written in Python. Deploying `latest` makes it impossible to say which build runs, and unpinned bases change under the same tag. Running migrations at start-up makes two replicas race on the schema.',
    productionImplications:
      'Reviews of Dockerfiles are where these problems are cheapest to catch: after release, a leaked credential has to be rotated and every copy of the image hunted down, and a PID 1 problem shows up only as slow rollouts and cut-off requests. Build the checks into CI rather than relying on reviewers: fail the build when the image runs as UID 0, scan the image configuration and layers for secrets, and run a stop test that asserts a clean exit within a few seconds.',
    misconceptions: [
      {
        claim: 'An exec-form ENTRYPOINT always makes the application PID 1.',
        correction:
          'It makes the first element of the array PID 1. If that element is a shell running a command list, the shell is PID 1, and with Debian\'s /bin/sh it stays PID 1 with the application as its child unless the command says exec.',
      },
      {
        claim: 'A multi-stage build keeps everything from the build stage out of the final image.',
        correction:
          'It keeps out only what the final stage does not copy. Copying the whole source directory across copies whatever the context contained.',
      },
    ],
    modelAnswer:
      'The structure looks right, but four things would block the merge. First, there is no dockerignore, so the env file with credentials, the git directory and the virtualenv go into the build stage, and copying all of /src into the runtime stage ships them. Second, the database password is in ENV, so it is in the image configuration for anyone who can pull, and we need to rotate it. Third, the entrypoint is exec form, but the program is sh running a command list, so sh stays PID 1 and gunicorn never gets SIGTERM; every deploy ends in a SIGKILL. I would exec gunicorn and move migrations into a separate release job, which also stops two replicas migrating at once. Fourth, it runs as root. Then the smaller things: install requirements before copying the source, check that curl exists in the slim image or write the health check in Python, and deploy an immutable tag or digest instead of latest.',
    followUps: [
      {
        prompt: 'The author replies that the image is only pulled from a private registry, so the password in ENV is fine. How do you answer?',
        difficulty: 'advanced',
        keyPoints: [
          'Everyone and everything with pull access, including CI systems, caches and every node, can read the configuration',
          'The value is also in every container environment, visible to anyone who can inspect the container or read /proc of the process',
          'Credentials should have a lifecycle (rotation, revocation) independent of image builds',
          'The secret already in pushed images must be rotated regardless',
        ],
        modelAnswer:
          'Private does not mean limited to the people who should hold a production database password. Every developer and CI job with pull access, every mirror and every node that pulled the image can read the configuration, and every running container carries it in its environment. It also ties the credential to the build: rotating it means rebuilding and redeploying, so in practice it never gets rotated. I would inject it at run time from the secret store, and since this image has been pushed, rotate the password now.',
      },
    ],
    prerequisites: ['Multi-stage builds', 'PID 1 and signals', 'Build context'],
    versions: [],
    references: [
      { title: 'Dockerfile reference: ENTRYPOINT (exec and shell forms), ENV, USER, HEALTHCHECK', url: 'https://docs.docker.com/reference/dockerfile/', kind: 'official' },
      { title: 'Docker documentation: Build context and .dockerignore files', url: 'https://docs.docker.com/build/concepts/context/', kind: 'official' },
      { title: 'Docker documentation: Building best practices (USER, exec in entrypoint scripts, pinning)', url: 'https://docs.docker.com/build/building/best-practices/', kind: 'official' },
      { title: 'pid_namespaces(7), Linux manual page: signals to the init process', url: 'https://man7.org/linux/man-pages/man7/pid_namespaces.7.html', kind: 'official' },
      { title: 'Debian dash package (trixie): patch disabling the sh -c exec-the-last-command optimisation', url: 'https://sources.debian.org/src/dash/0.5.12-12/debian/patches/0004-SHELL-Disable-sh-c-command-sh-c-exec-command-optimiza.diff/', kind: 'official' },
    ],
    estimatedSeconds: 480,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '54da5eec959dff36',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-023',
    tags: ['pid-1', 'sigterm', 'signal-handler', 'docker-stop', 'diagnosis'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Diagnosing a container that ignores docker stop',
    prompt:
      '`batch-exporter` is a Python program started with `ENTRYPOINT ["python", "-m", "exporter"]`. It should finish its current batch when it is asked to stop, but `docker stop batch-exporter` always takes about 10 seconds, the container exits with code 137, and the log shows no shutdown message. The host has plenty of free memory.\n\nPut the diagnosis and fix in a sound order. Each step uses what the previous ones established.',
    items: [
      { id: 'reproduce', text: 'Run `docker stop` on a running instance and record how long it takes, the exit code and the last log lines.' },
      { id: 'inspect-state', text: 'Before starting the container again, read `State.ExitCode` and `State.OOMKilled` with `docker inspect` to rule out a memory kill.' },
      { id: 'pid1', text: 'Start the container again and find out which program is PID 1 inside it, for example with `docker exec batch-exporter cat /proc/1/cmdline`.' },
      { id: 'sigcgt', text: 'Check whether PID 1 catches SIGTERM: read `SigCgt` in `/proc/1/status` and look at the bit for signal 15.' },
      { id: 'fix', text: 'Make SIGTERM reach code that handles it: install a SIGTERM handler in the exporter, or run it under an init process (`docker run --init`, or `init: true` in Compose).' },
      { id: 'verify', text: 'Repeat the same `docker stop` and compare duration, exit code and the shutdown log line with the first measurement.' },
    ],
    order: ['reproduce', 'inspect-state', 'pid1', 'sigcgt', 'fix', 'verify'],
    explanation:
      '1. **Reproduce and measure first.** The baseline (about 10 s, exit code 137, no shutdown log) is what the final check is compared with. Ten seconds is the default stop timeout for Linux containers, after which Docker sends SIGKILL.\n2. **Read the state of the stopped container before starting it again.** Exit code 137 means SIGKILL (128 + 9), which an OOM kill would also produce. `State.OOMKilled` answers which one, and the Engine API defines it as a kill *since the container was last started*, so starting it first would lose the evidence.\n3. **Identify PID 1.** Here it is `python -m exporter`, so this is not the shell-wrapper problem: the exec form worked.\n4. **Check the signal disposition of PID 1.** The kernel delivers a signal to the init process of a PID namespace only if that process has installed a handler for it; SIGKILL and SIGSTOP from an ancestor namespace are the exceptions. Python installs a handler for SIGINT but not for SIGTERM, so the SIGTERM bit in `SigCgt` is not set, and as PID 1 the program simply never receives the signal. Started as an ordinary process it would have been terminated by the default action.\n5. **Fix it** in one of two ways: a SIGTERM handler that finishes the batch and exits, or an init process as PID 1 that forwards the signal to the exporter, which then is not PID 1 and gets the default action (or its handler).\n6. **Verify against the baseline**: the stop should finish in well under 10 seconds with the shutdown line, and exit code 143 or 0 depending on how the handler exits.',
    productionImplications:
      'This failure survives every review that only checks for the exec form. On Kubernetes it turns each rollout and node drain into a full grace period per Pod and loses the work in progress, because the process is killed rather than stopped. The cheap safeguard is a stop test in CI: start the container, stop it, and assert the duration and exit code. For programs that start child processes, an init process also reaps orphaned children that would otherwise remain as zombies, because PID 1 inherits them.',
    misconceptions: [
      {
        claim: 'If the ENTRYPOINT uses the exec form, SIGTERM reaches the application.',
        correction:
          'It reaches the application as PID 1, and PID 1 receives only the signals it has a handler for. A program that relies on the default action of SIGTERM ignores it as PID 1.',
      },
      {
        claim: 'Exit code 137 after docker stop means the container ran out of memory.',
        correction:
          '137 means SIGKILL. docker stop sends SIGKILL when the timeout expires; State.OOMKilled tells the two causes apart.',
      },
    ],
    modelAnswer:
      'I would first reproduce it and write down the numbers: ten seconds, 137, no shutdown log. Before restarting, I read State.OOMKilled from docker inspect, because 137 is SIGKILL and I want to rule out the OOM killer while the evidence is still there. Then I start it again and look at PID 1. It is the Python process itself, so the exec form is fine. Then I check SigCgt in /proc/1/status: SIGTERM is not caught, and PID 1 of a namespace does not get signals it has no handler for, so Docker waits ten seconds and kills it. I would add a SIGTERM handler that finishes the batch, or run it with an init, and repeat the same stop to confirm it ends quickly with the shutdown line.',
    followUps: [
      {
        prompt: 'Which of the two fixes, a handler in the exporter or an init process, would you choose, and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'Only a handler lets the exporter finish its batch; the default action of SIGTERM terminates it at once',
          'An init process alone gives fast termination but not a graceful one',
          'An init process also reaps zombies, which matters when the program starts child processes',
          'Both can be combined: init as PID 1 and a handler in the program',
        ],
        modelAnswer:
          'The requirement is to finish the current batch, so the program needs its own SIGTERM handler; an init process alone would forward the signal and the default action would end the exporter immediately, which is fast but not graceful. I would add the handler in any case, and add an init as well if the exporter starts child processes, because PID 1 inherits orphans and an init reaps them.',
      },
    ],
    prerequisites: ['Unix signals', 'PID namespaces', 'docker inspect'],
    versions: [{ tech: 'Docker Engine', range: '23.0+', note: 'Default stop timeout of 10 seconds for Linux containers; --init uses docker-init.' }],
    references: [
      { title: 'pid_namespaces(7), Linux manual page: the namespace init process and signals', url: 'https://man7.org/linux/man-pages/man7/pid_namespaces.7.html', kind: 'official' },
      { title: 'proc_pid_status(5), Linux manual page: SigBlk, SigIgn and SigCgt', url: 'https://man7.org/linux/man-pages/man5/proc_pid_status.5.html', kind: 'official' },
      { title: 'Python documentation: signal module (default handlers)', url: 'https://docs.python.org/3/library/signal.html', kind: 'official' },
      { title: 'Docker CLI reference: docker container run (--init, --stop-timeout, --stop-signal)', url: 'https://docs.docker.com/reference/cli/docker/container/run/', kind: 'official' },
      { title: 'Docker Engine API v1.47: ContainerState (OOMKilled, ExitCode)', url: 'https://docs.docker.com/reference/api/engine/version/v1.47/', kind: 'official' },
    ],
    hints: ['Some evidence disappears when the container is started again.', 'What does the kernel do with a signal sent to PID 1 that has no handler for it?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '71ec8182fb1fb9d3',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-024',
    tags: ['volumes', 'bind-mounts', 'tmpfs', 'writable-layer', 'compose-secrets'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing where a container keeps each kind of data',
    prompt:
      'A team runs a local stack with Docker Compose on Linux. Match each need with the storage option that fits it best. Each option is used at most once, and some are not used.',
    left: [
      { id: 'pgdata', text: 'PostgreSQL\'s data directory, which must survive `docker compose down` and `up`, and must not appear in the project folder.' },
      { id: 'hot-reload', text: 'The service\'s source tree, edited in an IDE on the host, so that the development server in the container reloads on every save.' },
      { id: 'decrypted', text: 'Short-lived files holding decrypted key material that must never be written to disk and may vanish when the container stops.' },
      { id: 'password', text: 'The database password, which both PostgreSQL and the service read as a file, and which must not appear in any image or environment variable.' },
      { id: 'scratch', text: 'Intermediate files of a one-off report job that nobody needs once the container is removed, small enough that copy-on-write overhead does not matter.' },
    ],
    right: [
      { id: 'named-volume', text: 'A named volume' },
      { id: 'bind', text: 'A bind mount of a host directory' },
      { id: 'tmpfs', text: 'A tmpfs mount' },
      { id: 'secret', text: 'A Compose secret, mounted under `/run/secrets/`' },
      { id: 'writable', text: 'The container\'s writable layer' },
      { id: 'anonymous', text: 'An anonymous volume' },
      { id: 'bake', text: 'A file added to the image with `COPY`' },
    ],
    pairs: {
      pgdata: 'named-volume',
      'hot-reload': 'bind',
      decrypted: 'tmpfs',
      password: 'secret',
      scratch: 'writable',
    },
    explanation:
      '- **Named volume for the database.** Volumes are managed by the Docker daemon, live outside the container and outside the project folder, and survive container removal. `docker compose down` removes containers and networks but keeps named volumes unless `-v` is given, so `up` reattaches the same data.\n- **Bind mount for the source tree.** A bind mount links a host path into the container, so edits on the host are visible at once. That is exactly why it is wrong for the database: the files would land in the project folder.\n- **tmpfs for secrets in use.** A tmpfs mount keeps files in the host\'s memory, not in a layer, a volume or the project folder, and they disappear with the container. Docker\'s tmpfs documentation adds one caveat: the kernel may write tmpfs data to swap, so on a host with swap the guarantee also needs swap disabled or encrypted.\n- **Compose secret for the password.** Compose mounts a secret read-only at `/run/secrets/<name>`, so the password is a file, not an environment variable or an image layer. The PostgreSQL image reads it through `POSTGRES_PASSWORD_FILE`.\n- **Writable layer for disposable scratch data.** It is the default and it goes away with the container. It is the wrong place for anything that must outlive the container or that is written heavily.\n\nThe unused options: an **anonymous volume** has no name to find it by, so after `down` a new container gets a new, empty one while the old one lingers; a **file baked in with `COPY`** ends up in a layer of the image, which is the opposite of what the password needs.',
    productionImplications:
      'The same choices carry over to Kubernetes under other names: persistent volumes for data, `emptyDir` with `medium: Memory` for in-memory scratch space, Secrets mounted as files, and the container filesystem for throwaway data. Two habits avoid most incidents: never let important data live in the writable layer, because every replacement of the container loses it, and treat `docker compose down -v` as a destructive command that deletes the database. On Docker Desktop, bind mounts from the Windows or macOS file system cross into the Linux VM and are slower than named volumes, which matters for databases and dependency caches.',
    misconceptions: [
      {
        claim: 'docker compose down deletes the database stored in a named volume.',
        correction: 'Named volumes are removed only with the -v (--volumes) option.',
      },
      {
        claim: 'A Compose secret is encrypted storage.',
        correction:
          'Outside Swarm, a file-based Compose secret is a file from the host mounted into the container. It keeps the value out of images and environment variables, but anyone who can read the host file has the secret.',
      },
    ],
    modelAnswer:
      'The database gets a named volume: Docker manages it, it is not in my project folder, and compose down keeps it unless I pass -v. The source tree is a bind mount, because I want my host edits visible in the container. Decrypted keys go on tmpfs so they stay in memory, as long as the host does not swap them out. The password is a Compose secret, which appears as a read-only file under /run/secrets and stays out of images and environment variables. And throwaway scratch files of a one-off job can stay in the writable layer, since they should disappear with the container anyway.',
    followUps: [
      {
        prompt: 'An empty named volume is mounted over `/app/config` in an image that already has files in that directory. What does the container see, and how would a bind mount differ?',
        difficulty: 'advanced',
        keyPoints: [
          'Docker copies the existing files from the image into an empty volume by default (unless volume-nocopy is set)',
          'Once the volume has content, later image versions do not refresh it, so updated defaults in a new image are hidden',
          'A bind mount over a non-empty directory obscures the image files; nothing is copied',
          'Mounting configuration over image directories is a common source of stale configuration after upgrades',
        ],
      },
    ],
    prerequisites: ['Image layers and the writable layer', 'Docker Compose basics'],
    versions: [],
    references: [
      { title: 'Docker documentation: Storage (volumes, bind mounts, tmpfs mounts)', url: 'https://docs.docker.com/engine/storage/', kind: 'official' },
      { title: 'Docker documentation: Volumes', url: 'https://docs.docker.com/engine/storage/volumes/', kind: 'official' },
      { title: 'Docker documentation: tmpfs mounts (data may be written to swap)', url: 'https://docs.docker.com/engine/storage/tmpfs/', kind: 'official' },
      { title: 'Docker CLI reference: docker compose down (--volumes)', url: 'https://docs.docker.com/reference/cli/docker/compose/down/', kind: 'official' },
      { title: 'Compose file reference: container specification (secrets, tmpfs)', url: 'https://docs.docker.com/reference/compose-file/container-spec/', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'def952a7e22754e8',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-025',
    tags: ['oom-killer', 'cgroups', 'memory-events', 'docker-inspect', 'process-manager'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'OOMKilled is true and the container never restarted',
    prompt:
      '`invoice-renderer` runs gunicorn in a container with a 512 MiB memory limit: the gunicorn master is PID 1 and starts four worker processes. Since yesterday, a few requests per hour fail with a 502 from the reverse proxy in front of it. Nobody was alerted, because the alert fires on container restarts and the restart count is 0.\n\nAll exhibits are illustrative output constructed for this question; the field names and file formats follow the Docker Engine API and the kernel cgroup v2 documentation. Which explanation fits **all** of the evidence?',
    exhibits: [
      {
        id: 'inspect',
        kind: 'code',
        language: 'json',
        title: 'Selected fields of docker inspect invoice-renderer',
        command: 'docker inspect invoice-renderer',
        code: code`
          {
            "RestartCount": 0,
            "State": {
              "Status": "running",
              "Running": true,
              "OOMKilled": true,
              "Pid": 48213,
              "ExitCode": 0,
              "StartedAt": "2026-12-13T07:02:11Z"
            }
          }
        `,
      },
      {
        id: 'cgroup',
        kind: 'code',
        language: 'plaintext',
        title: 'The container\'s memory cgroup, read inside the container',
        command: 'cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/memory.events',
        code: code`
          536870912
          low 0
          high 0
          max 57
          oom 4
          oom_kill 4
          oom_group_kill 0
        `,
      },
      {
        id: 'logs',
        kind: 'logs',
        source: 'application',
        title: 'Container log (gunicorn master), abridged',
        entries: [
          { at: '09:14:52', service: 'invoice-renderer', level: 'ERROR', message: 'worker 212 exited on signal 9' },
          { at: '09:14:52', service: 'invoice-renderer', level: 'INFO', message: 'booting replacement worker 318' },
          { at: '13:40:07', service: 'invoice-renderer', level: 'ERROR', message: 'worker 241 exited on signal 9' },
          { at: '13:40:08', service: 'invoice-renderer', level: 'INFO', message: 'booting replacement worker 355' },
        ],
      },
    ],
    options: [
      {
        id: 'workers',
        text: 'The kernel\'s OOM killer ended individual worker processes when the cgroup hit its limit; PID 1 survived and replaced them, so the container kept running.',
        rationale:
          'Correct. `memory.events` counts 4 OOM events in this cgroup and 4 processes killed, the log shows workers ending on signal 9, and the Engine API defines `OOMKilled` as a process within the container having been killed for running out of memory since the last start. PID 1 was not among them, so the container never stopped.',
      },
      {
        id: 'restarted',
        text: 'The whole container was OOM-killed four times and restarted by its restart policy; OOMKilled and memory.events record those four restarts.',
        rationale:
          'A restart would show in `RestartCount`, which is 0, and in a new `StartedAt`, which is yesterday morning. The container has run continuously.',
      },
      {
        id: 'host-oom',
        text: 'The host ran out of memory and its OOM killer picked processes from this container; the container\'s own 512 MiB limit played no part.',
        rationale:
          'The `oom` counter of this cgroup counts the times its own usage reached its limit, and `max` shows usage repeatedly running into the boundary. The limit is exactly what triggered the kills.',
      },
      {
        id: 'stale',
        text: 'OOMKilled is left over from an earlier run of the container; a container that is running cannot have the flag set.',
        rationale:
          'The flag covers the time since the container was last started, and a running container can have it set when one of its processes was killed. The cgroup counters confirm kills during the current run.',
      },
      {
        id: 'throttled',
        text: 'The workers were only slowed down at the memory.high boundary; the 502s come from that throttling, not from any process being killed.',
        rationale:
          '`high` is 0, so the cgroup never crossed a `memory.high` boundary, and `oom_kill` counts processes that were killed. Throttling at `memory.high` never invokes the OOM killer.',
      },
    ],
    answer: 'workers',
    explanation:
      'A memory cgroup limits the **group** of processes, and when its usage reaches `memory.max` and cannot be reduced by reclaim, the kernel runs the OOM killer **inside the cgroup**. The killer picks a process, which is not necessarily PID 1. In a container with a process manager, it usually picks a large worker.\n\nRead the evidence that way:\n\n- `memory.events`: `max 57` means usage was about to exceed the limit 57 times; `oom 4` means four times an allocation was about to fail; `oom_kill 4` means four processes of the cgroup were killed. `oom_group_kill 0` shows that none of these was a group kill of all the cgroup\'s processes together.\n- Logs: workers end on signal 9, the signal the OOM killer sends, and the master starts replacements.\n- `docker inspect`: `OOMKilled` is true because *a process within the container* was killed, while `Status` is still `running`, `RestartCount` is 0 and `StartedAt` is unchanged. `ExitCode` 0 is simply the value of a container that has not exited.\n\nThe 502s are the requests that the killed workers were serving at that moment.',
    productionImplications:
      'Restart-based alerting is blind to this failure mode, which is common with process managers (gunicorn, uWSGI, PHP-FPM, Node cluster) and with JVMs that start helper processes. Alert on the cgroup\'s `oom_kill` counter or on kernel OOM events as well. The fix is the memory budget: fewer workers, a per-worker memory cap and recycling (gunicorn\'s `max_requests` is one way), or a larger limit after measuring. If the service should rather fail as a whole, `memory.oom.group` makes the kernel kill all processes of the cgroup together, so the orchestrator sees a crash. The kubelet sets it by default for containers on cgroup v2 nodes, so the same workload behaves differently on Kubernetes than under plain Docker.',
    misconceptions: [
      {
        claim: 'OOMKilled true means the container was killed and restarted.',
        correction:
          'It means a process within the container was killed for memory since the last start. If that process was not PID 1, the container keeps running.',
      },
      {
        claim: 'The OOM killer of a container always kills PID 1.',
        correction: 'It picks a process from the cgroup, usually a large one, which in a multi-process container is often a child.',
      },
    ],
    modelAnswer:
      'The cgroup counters say the container hit its own 512 MiB limit and the OOM killer killed four processes, and the log shows those were gunicorn workers dying on signal 9 and being replaced. PID 1, the master, survived, so the container never stopped: the restart count is zero and StartedAt is yesterday. OOMKilled is true because Docker sets it when any process in the container was OOM-killed since the start. So the 502s are requests that were in flight on a killed worker. I would alert on oom_kill, not only on restarts, and then fix the memory budget per worker.',
    followUps: [
      {
        prompt: 'The same workload moves to Kubernetes. Would the kubelet show this as an OOMKilled restart of the container?',
        difficulty: 'advanced',
        keyPoints: [
          'On cgroup v2 nodes the kubelet by default sets memory.oom.group on container cgroups, so an OOM kill takes all processes of the container together',
          'The container then exits, and the restart with reason OOMKilled becomes visible, unlike under plain Docker here',
          'The kubelet setting singleProcessOOMKill restores per-process kills, as on cgroup v1, and then the worker case is silent again',
          'Know which behaviour your nodes have before relying on restart-based alerts, and alert on OOM kill events as well',
        ],
        modelAnswer:
          'Probably yes, and that is a real difference. On cgroup v2 nodes the kubelet by default sets memory.oom.group on the container\'s cgroup, so when the OOM killer acts, every process of the container is killed together; the container exits and shows a restart with reason OOMKilled. A kubelet option, singleProcessOOMKill, switches back to killing processes one by one, which reproduces what we saw under Docker. So I would check the node configuration, and keep an alert on OOM kill events in either case.',
      },
    ],
    prerequisites: ['cgroups', 'OOM killer', 'Process managers such as gunicorn'],
    versions: [{ tech: 'Linux', range: 'cgroup v2', note: 'memory.events keys as documented in the kernel cgroup v2 guide.' }],
    references: [
      { title: 'Linux kernel documentation: Control Group v2 (memory.max, memory.events, memory.oom.group)', url: 'https://docs.kernel.org/admin-guide/cgroup-v2.html', kind: 'official' },
      { title: 'Docker Engine API v1.47: ContainerState (OOMKilled)', url: 'https://docs.docker.com/reference/api/engine/version/v1.47/', kind: 'official' },
      { title: 'Docker documentation: Resource constraints (out-of-memory behaviour)', url: 'https://docs.docker.com/engine/containers/resource_constraints/', kind: 'official' },
      { title: 'Kubernetes documentation: Kubelet configuration (v1beta1), singleProcessOOMKill', url: 'https://kubernetes.io/docs/reference/config-api/kubelet-config.v1beta1/', kind: 'official' },
    ],
    hints: ['Which process is PID 1, and was it killed?', 'What exactly does OOMKilled say, according to the Engine API?'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '141357bd9abb2d42',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-026',
    tags: ['docker-compose', 'healthcheck', 'depends-on', 'port-publishing', 'volumes'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a Compose file for an API and its database',
    prompt:
      'Complete the Compose file for a developer laptop so that:\n\n- the database files survive `docker compose down` and `up`, and never appear in the project folder;\n- `api` starts only once PostgreSQL accepts connections;\n- a browser on the same laptop reaches the API at `http://localhost:8080`, and no other machine on the network can;\n- `api` reaches PostgreSQL over the project\'s network.',
    template: {
      language: 'yaml',
      code: code`
        services:
          db:
            image: postgres:17
            environment:
              POSTGRES_PASSWORD_FILE: /run/secrets/db_password
            secrets: [db_password]
            volumes:
              - {{volume}}
            healthcheck:
              test: {{test}}
              interval: 2s
              timeout: 3s
              retries: 30
          api:
            image: orders-api:3.2
            environment:
              SPRING_DATASOURCE_URL: jdbc:postgresql://{{host}}:5432/postgres
            depends_on:
              db:
                condition: {{condition}}
            ports:
              - {{port}}

        secrets:
          db_password:
            file: ./secrets/db_password.txt

        volumes:
          pgdata:
      `,
    },
    blanks: [
      {
        id: 'volume',
        options: [
          { id: 'named', text: '`pgdata:/var/lib/postgresql/data`', rationale: 'Correct. A named volume declared under `volumes:` is managed by Docker outside the project folder, and `docker compose down` keeps it unless `-v` is given.' },
          { id: 'bind', text: '`./pgdata:/var/lib/postgresql/data`', rationale: 'A path on the left makes it a bind mount. The data would survive, but it would be written into the project folder, which the requirements rule out.' },
          { id: 'anonymous', text: '`/var/lib/postgresql/data`', rationale: 'A container path alone gives an anonymous volume. After `down`, the new container gets a new, empty one, so the database appears to be lost.' },
        ],
        answer: 'named',
      },
      {
        id: 'test',
        options: [
          { id: 'pg-isready', text: '`["CMD-SHELL", "pg_isready -U postgres -d postgres"]`', rationale: 'Correct. `pg_isready` asks the server whether it accepts connections, which is the condition the API needs.' },
          { id: 'curl', text: '`["CMD", "curl", "-f", "http://localhost:5432"]`', rationale: 'PostgreSQL does not speak HTTP on 5432, so this check fails even when the database is ready, and the image may not contain curl.' },
          { id: 'dir', text: '`["CMD-SHELL", "test -d /var/lib/postgresql/data"]`', rationale: 'The directory exists from the moment the volume is mounted, long before the server accepts connections. The check would pass too early.' },
        ],
        answer: 'pg-isready',
      },
      {
        id: 'host',
        options: [
          { id: 'db', text: '`db`', rationale: 'Correct. Compose puts both services on the project\'s network, and Docker\'s embedded DNS resolves the service name to the database container.' },
          { id: 'localhost', text: '`localhost`', rationale: 'Inside the `api` container, `localhost` is its own network namespace. Nothing listens on 5432 there.' },
          { id: 'dns-server', text: '`127.0.0.11`', rationale: 'That is the address of Docker\'s embedded DNS server, which answers name lookups. It is not the database.' },
        ],
        answer: 'db',
      },
      {
        id: 'condition',
        options: [
          { id: 'healthy', text: '`service_healthy`', rationale: 'Correct. Compose waits until the dependency\'s health check reports healthy before it starts `api`.' },
          { id: 'started', text: '`service_started`', rationale: 'This is the default. Compose waits only until the container is running, not until PostgreSQL accepts connections.' },
          { id: 'completed', text: '`service_completed_successfully`', rationale: 'This waits for the dependency to exit with success, which suits a migration job. A database server never completes, so `api` would never start.' },
        ],
        answer: 'healthy',
      },
      {
        id: 'port',
        options: [
          { id: 'loopback', text: '`"127.0.0.1:8080:8080"`', rationale: 'Correct. Publishing on 127.0.0.1 makes the port reachable from the laptop only.' },
          { id: 'all', text: '`"8080:8080"`', rationale: 'Without a host address the port is published on all interfaces, so other machines that can reach the laptop can connect, and Docker\'s rules can bypass host firewall rules.' },
          { id: 'container-only', text: '`"8080"`', rationale: 'With only the container port, Compose publishes it on a random host port on all interfaces, so `localhost:8080` does not work and other machines can still connect.' },
        ],
        answer: 'loopback',
      },
    ],
    explanation:
      'Each blank tests one mechanism of running containers together.\n\n- **Storage.** The short volume syntax decides the type by its left side: a name declared under top-level `volumes:` is a named volume, a path is a bind mount, and no left side is an anonymous volume. Only the named volume meets both requirements.\n- **Health.** A health check should test what dependants need. `pg_isready` checks that the server accepts connections; a directory check or an HTTP probe does not.\n- **Name resolution.** Services of a Compose project share a network on which Docker\'s embedded DNS (at 127.0.0.11) resolves service names. `localhost` is the container itself.\n- **Start order.** By default Compose waits only until a dependency is *running*. `condition: service_healthy` makes it wait for the health check.\n- **Publishing.** Docker publishes on all interfaces unless a host address is given; the Compose documentation warns that this bypasses host firewall rules.',
    productionImplications:
      'Development Compose files leak into other places: a laptop on a conference network, a shared CI host, or a cloud VM used for a demo. Binding to 127.0.0.1 by default and never publishing the database port avoids the classic exposed-database incident. The health-gated start only covers `docker compose up`; if the database restarts later, the API must reconnect on its own, so keep retries and pool validation in the service as well.',
    misconceptions: [
      {
        claim: 'depends_on makes Compose wait until the dependency is ready.',
        correction: 'Without a condition it waits only until the container is running. Readiness needs a health check and condition: service_healthy.',
      },
      {
        claim: 'A port published without an address is reachable only from the host.',
        correction: 'It is published on all interfaces. Add 127.0.0.1 to restrict it to the host.',
      },
    ],
    modelAnswer:
      'The volume is the named pgdata volume, because a path would put the data in my project folder and a bare container path gives an anonymous volume I lose after down. The health check is pg_isready, which tests that the server accepts connections. The API uses the service name db, resolved by Docker\'s DNS on the project network; localhost would be the API container itself. The dependency condition is service_healthy, because the default only waits for the container to run. And the port is published as 127.0.0.1:8080:8080, so only the laptop can reach it.',
    followUps: [
      {
        prompt: 'Halfway through the day the database container is restarted. What does `depends_on` do for the API now, and what must the API do itself?',
        difficulty: 'intermediate',
        keyPoints: [
          'depends_on orders start-up during compose up; it does not watch the dependency afterwards',
          'restart: true on the dependency restarts the API only when Compose itself restarts or updates the database',
          'The API must handle lost connections: retries with backoff, connection validation in the pool, sensible timeouts',
          'Its readiness should reflect whether it can serve, without turning every database blip into a restart',
        ],
      },
    ],
    prerequisites: ['Docker networks and DNS', 'Port publishing', 'Volumes'],
    versions: [{ tech: 'Docker Compose', range: 'v2', note: 'depends_on conditions and healthcheck attributes as in the Compose specification.' }],
    references: [
      { title: 'Docker documentation: Control startup and shutdown order in Compose', url: 'https://docs.docker.com/compose/how-tos/startup-order/', kind: 'official' },
      { title: 'Compose file reference: workload specification (healthcheck, depends_on, ports)', url: 'https://docs.docker.com/reference/compose-file/workload-spec/', kind: 'official' },
      { title: 'Docker documentation: Networking overview (embedded DNS server)', url: 'https://docs.docker.com/engine/network/', kind: 'official' },
      { title: 'Docker documentation: Port publishing and mapping', url: 'https://docs.docker.com/engine/network/port-publishing/', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '9caa5d2d46f23259',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-027',
    tags: ['depends-on', 'readiness', 'start-order', 'retries', 'kubernetes'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Start order is not readiness',
    prompt:
      'In the team\'s Compose file, `orders-api` declares `depends_on: { db: { condition: service_healthy } }`, and PostgreSQL has a `pg_isready` health check. A teammate concludes: "So `orders-api` never has to cope with the database being unavailable. When we move to Kubernetes, we just need its equivalent of `depends_on`."\n\nExplain what the Compose setting guarantees and what it does not, what the service itself must do, and how the same concern is handled on Kubernetes.',
    rubric: [
      { id: 'scope', text: 'States that depends_on orders start-up during compose up: the API is created after the database container reports healthy, and nothing more', weight: 3, level: 'must' },
      { id: 'not-guaranteed', text: 'Names what it does not cover: a later database restart, crash or failover; network blips; a database that is up but not yet migrated or seeded; health checks being periodic samples', weight: 3, level: 'must' },
      { id: 'service-duties', text: 'Says the service must handle unavailability itself: connection retries with backoff at start-up and at run time, timeouts, pool validation, failing requests clearly while the database is down', weight: 3, level: 'must' },
      { id: 'kubernetes', text: 'Explains that Kubernetes has no ordering between workloads: Pods start independently, a crashing container is restarted with backoff, and readiness probes decide whether a Pod receives traffic', weight: 2, level: 'senior' },
      { id: 'init-containers', text: 'Mentions init containers as a way to wait for a dependency before the app container starts, and that they run once per Pod start, not when the dependency fails later', weight: 2, level: 'senior' },
      { id: 'readiness-design', text: 'Discusses whether readiness should depend on the database: removing all replicas from traffic for a shared dependency blip can turn a partial outage into a total one; liveness must not depend on it', weight: 2, level: 'staff' },
      { id: 'test-it', text: 'Proposes testing the behaviour: stop and restart the database while the API runs, and check recovery without a restart of the API', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Believes a healthy dependency at start-up means it stays available',
      'Proposes long fixed sleeps in the entrypoint instead of retries',
      'Puts the database check into the liveness probe so that the API restarts when the database is down',
    ],
    explanation:
      '**What the setting does.** The Compose documentation says that, on start-up, Compose does not wait until a container is ready, only until it is running, unless a condition is set. With `condition: service_healthy` it waits until the health check of `db` reports healthy, then creates `orders-api`. That is an ordering of start-up during `docker compose up`. With `restart: true`, Compose also restarts the API when *Compose itself* restarts or updates the database.\n\n**What it does not do.** It does not watch the database afterwards. If PostgreSQL restarts, crashes, runs out of connections or is briefly unreachable, the API sees failed connections exactly as if there were no `depends_on`. A health check is also a sample every few seconds of one condition: "accepts connections" is not "has the schema the service expects".\n\n**What the service must do.** Treat the database as something that can disappear: retry connections with backoff at start-up and later, use timeouts, let the pool validate and replace broken connections, and fail requests quickly and clearly while the database is down. Then start order is an optimisation for a quiet log, not a correctness requirement.\n\n**Kubernetes.** There is no `depends_on` between workloads. Pods start independently; if the application exits because the database is not there yet, the kubelet restarts it with backoff, and a readiness probe keeps the Pod out of Service endpoints until it can serve. An init container can wait for a dependency before the application container starts, but it runs to completion once per Pod start and does not run again when the dependency fails later. So the requirement on the service is the same: tolerate the dependency being unavailable at any time.',
    productionImplications:
      'Services that assume start order work in Compose and fail in production in ways that look random: after a database failover, after a node restart that brings the API up first, or during a rolling update of the database. Whether readiness should include the database is a design decision: if every replica becomes unready during a short database blip, the load balancer has nowhere to send traffic, including requests that did not need the database. Liveness must never depend on it, or a database outage restarts every replica.',
    misconceptions: [
      {
        claim: 'A dependency that was healthy at start-up can be assumed available.',
        correction: 'Start order is checked once. Restarts, failovers and network problems happen later, and the service must handle them.',
      },
      {
        claim: 'Kubernetes needs an equivalent of depends_on to start services in the right order.',
        correction:
          'Kubernetes deliberately has none between workloads. Restarts with backoff, readiness probes and, where useful, init containers cover start-up; the service must tolerate unavailability at any time.',
      },
    ],
    modelAnswer:
      'depends_on with service_healthy only orders the start: during compose up, Compose waits for the database\'s health check to pass and then creates the API. After that it does nothing, so a database restart or failover later hits the API exactly as if the setting did not exist, and "accepts connections" is not even "schema is migrated". So the API has to handle the database being unavailable anyway: retry with backoff at start-up and at run time, timeouts, a pool that validates connections, and clear errors while it is down. On Kubernetes there is no ordering between workloads at all; the container is restarted with backoff if it exits, readiness keeps it out of traffic until it can serve, and an init container can wait for the database once per Pod start. I would keep the database out of the liveness probe, and I would test it by restarting the database under a running API.',
    followUps: [
      {
        prompt: 'Should the readiness probe of `orders-api` fail when the database is unreachable?',
        difficulty: 'expert',
        keyPoints: [
          'If every replica becomes unready together, the Service has no endpoints and even requests that need no database fail',
          'Readiness that tracks a shared dependency can turn a partial outage into a total one and causes endpoint churn during blips',
          'An alternative is staying ready and failing database-backed requests quickly with a clear error, with circuit breaking',
          'Readiness on the dependency fits when the service can do nothing useful without it and other replicas might still reach it',
          'Liveness must never depend on the database',
        ],
        modelAnswer:
          'It depends on what the service can do without the database, and the default I would argue for is no. The database is shared, so when it is unreachable every replica fails readiness at the same time, the Service loses all endpoints, and even requests that did not need the database fail; short blips also cause endpoint churn. I would rather stay ready, fail the database-backed requests fast with a clear error and a circuit breaker, and alert on the dependency. Readiness on the dependency makes sense when the service is useless without it and the failure is likely to be per replica, such as a broken connection pool on one instance. Liveness never depends on it.',
      },
    ],
    prerequisites: ['Docker Compose', 'Health checks', 'Kubernetes probes'],
    versions: [{ tech: 'Docker Compose', range: 'v2', note: 'depends_on long syntax with condition and restart.' }],
    references: [
      { title: 'Docker documentation: Control startup and shutdown order in Compose', url: 'https://docs.docker.com/compose/how-tos/startup-order/', kind: 'official' },
      { title: 'Compose file reference: workload specification (depends_on)', url: 'https://docs.docker.com/reference/compose-file/workload-spec/', kind: 'official' },
      { title: 'Kubernetes documentation: Init Containers', url: 'https://kubernetes.io/docs/concepts/workloads/pods/init-containers/', kind: 'official' },
      { title: 'Kubernetes documentation: Configure Liveness, Readiness and Startup Probes', url: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/', kind: 'official' },
    ],
    estimatedSeconds: 360,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '16ab20dcc20ce0fd',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-028',
    tags: ['docker-stats', 'cgroups', 'memory-accounting', 'page-cache'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'The memory figure docker stats shows for a container',
    prompt:
      'A container on a Linux host with cgroup v2 has a 768 MiB memory limit. The exhibit shows its cgroup files at one moment (illustrative values constructed for this question; the keys are those of the kernel documentation).\n\nWhat value, in MiB, does the `MEM USAGE` column of `docker stats` show for this container at that moment? (1 MiB = 1,048,576 bytes.)',
    exhibits: [
      {
        id: 'cgroup',
        kind: 'code',
        language: 'plaintext',
        title: 'Cgroup files of the container',
        command: 'cat memory.max memory.current; grep -E "^(anon|file|active_file|inactive_file) " memory.stat',
        code: code`
          805306368
          734003200
          anon 503316480
          file 220200960
          active_file 52428800
          inactive_file 167772160
        `,
      },
    ],
    unit: 'MiB',
    expected: 540,
    fullWithinPct: 2,
    partialWithinFactor: 1.2,
    explanation:
      'The Docker CLI reference states that on Linux the CLI reports memory usage by **subtracting cache usage from the total usage**, and that on cgroup v2 hosts the cache usage is the `inactive_file` value of `memory.stat`.\n\n1. Total usage of the cgroup: `memory.current` = 734,003,200 bytes = 700 MiB.\n2. Cache usage: `inactive_file` = 167,772,160 bytes = 160 MiB.\n3. `MEM USAGE` = 700 − 160 = **540 MiB**, shown against a `LIMIT` of 768 MiB (about 70%).\n\nThe other figures are traps. `anon` (480 MiB) is only anonymous memory such as heaps and stacks. `memory.current − file` (700 − 210 = 490 MiB) subtracts the actively used file pages too, which Docker does not do. And 700 MiB is what the kernel itself counts against `memory.max`.',
    productionImplications:
      'Three numbers describe one container, and each answers a different question. `memory.current` is what the kernel compares with the limit; it includes page cache, which the kernel reclaims before invoking the OOM killer. The `docker stats` figure removes the inactive file pages, so it approximates the memory the container is actively using. `anon` is closest to what the program itself allocated. When a container is OOM-killed while `docker stats` showed headroom, look at `memory.events` and at anonymous memory growth, not only at the stats column. Tools that read `/proc/meminfo`, such as `free` and `top`, show none of these: they report the host, or on Docker Desktop the Linux VM.',
    misconceptions: [
      {
        claim: 'docker stats shows exactly what the kernel compares with the memory limit.',
        correction: 'The CLI subtracts inactive file cache; the kernel counts memory.current, including that cache, against memory.max.',
      },
      {
        claim: 'Page cache in a container does not count against its limit.',
        correction:
          'The cgroup tracks page cache as well as anonymous memory. Reclaimable cache is freed under pressure before the OOM killer runs, which is why it rarely causes kills on its own.',
      },
    ],
    modelAnswer:
      'docker stats takes the cgroup\'s total usage and subtracts the inactive file cache, which on cgroup v2 is inactive_file in memory.stat. memory.current is 700 MiB and inactive_file is 160 MiB, so it shows 540 MiB out of 768. The kernel itself counts the full 700 against the limit, but it can reclaim the inactive cache before it has to kill anything.',
    followUps: [
      {
        prompt: 'The same container is OOM-killed an hour later, while `docker stats` had shown around 600 MiB of 768. How can both be true, and where would you look?',
        difficulty: 'advanced',
        keyPoints: [
          'docker stats samples periodically; a fast allocation spike between samples is not shown',
          'The kernel compares memory.current, including cache and kernel memory, with memory.max at allocation time',
          'Look at memory.events (max, oom, oom_kill), at anon growth in memory.stat, and at the process that was killed',
          'For a JVM, compare heap, native memory and thread count with the budget',
        ],
      },
    ],
    prerequisites: ['cgroups', 'Page cache'],
    versions: [{ tech: 'Docker CLI', range: '20.10+', note: 'On cgroup v2 the cache figure is inactive_file; Docker 19.03 and older used the cache field.' }],
    references: [
      { title: 'Docker CLI reference: docker container stats (memory usage calculation)', url: 'https://docs.docker.com/reference/cli/docker/container/stats/', kind: 'official' },
      { title: 'Linux kernel documentation: Control Group v2 (memory.current, memory.stat)', url: 'https://docs.kernel.org/admin-guide/cgroup-v2.html', kind: 'official' },
    ],
    hints: ['The Docker CLI reference says which memory.stat field it treats as cache on cgroup v2.'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '69a64d489f6fce0b',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
  {
    id: 'infra-containers-029',
    tags: ['docker-desktop', 'linux-vm', 'cgroups', 'port-publishing', 'free'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a container looks like on Docker Desktop for Windows',
    prompt:
      'A developer on Windows 11 runs Docker Desktop with Linux containers, and `docker info` reports `Cgroup Version: 2`. They start a service with:\n\n`docker run -d --name api -m 512m -p 127.0.0.1:8080:8080 orders-api:3.2`\n\nWhich statements are correct? Select all that apply.',
    options: [
      {
        id: 'free-vm',
        text: '`free -m` run inside the container reports the memory of Docker Desktop\'s Linux VM, not the PC\'s RAM and not the 512 MiB limit.',
        rationale:
          'Correct. Docker Desktop runs the Docker Engine in a Linux VM, and the container is a process of that VM\'s kernel. `free` reads system-wide figures from `/proc/meminfo`, which a container does not virtualise, so it shows the VM.',
      },
      {
        id: 'cgroup-limit',
        text: '`cat /sys/fs/cgroup/memory.max` inside the container shows the 512 MiB limit, in bytes.',
        rationale:
          'Correct. The limit is a cgroup setting in the VM\'s kernel, which `docker info` says uses cgroup v2. With a private cgroup namespace, which is Docker\'s default, the container sees its own cgroup at `/sys/fs/cgroup`, so `memory.max` holds 536870912. Under cgroup v1, which older WSL 2 set-ups used, the file would have another name and path.',
      },
      {
        id: 'localhost',
        text: 'A browser on the same PC reaches the service at `http://localhost:8080`, because Docker Desktop listens on that port on the PC and forwards connections into the VM.',
        rationale:
          'Correct. Docker Desktop\'s backend process listens on the published host port and routes the connection to the container\'s address inside the VM.',
      },
      {
        id: 'task-manager',
        text: 'Windows Task Manager lists the container\'s Java process with its own memory use, just as `ps` on a Linux host lists the processes of containers.',
        rationale:
          'On Linux the container\'s processes are host processes. On Docker Desktop they are processes of the Linux VM; Windows sees the VM, not the processes inside it.',
      },
      {
        id: 'windows-enforces',
        text: 'Windows enforces the 512 MiB limit on the container; the Linux VM plays no part in it.',
        rationale: 'The limit is a Linux cgroup limit, applied by the kernel of the VM in which the container runs.',
      },
      {
        id: 'reserve',
        text: '`-m 512m` reserves 512 MiB of the PC\'s RAM for the container as soon as it starts.',
        rationale:
          '`-m` sets an upper limit, not a reservation. The container uses what it allocates, up to the limit, and the VM itself has a memory limit set in Docker Desktop or in WSL.',
      },
    ],
    answer: ['free-vm', 'cgroup-limit', 'localhost'],
    explanation:
      'On a Linux host a container is a process of the host\'s kernel. Docker Desktop on Windows and macOS adds one level: it runs the Docker Engine inside a lightweight Linux VM, and every container is a process of that VM. Three consequences follow.\n\n- **Limits live in the VM\'s cgroups.** `-m 512m` becomes `memory.max` of the container\'s cgroup, which the container can read at `/sys/fs/cgroup` because Docker gives it a private cgroup namespace by default.\n- **System-wide tools describe the VM.** `free` and `top` read `/proc/meminfo` and similar files, which show the VM\'s totals, not the limit and not the PC.\n- **The PC reaches containers through published ports.** Docker Desktop\'s backend listens on the published port on the PC and forwards connections into the VM. Without `-p`, a browser on the PC has no route to the container.\n\nThe VM itself is limited too: Docker Desktop\'s resource settings set its memory (with the WSL 2 backend, WSL\'s own configuration does), so containers compete for that amount, whatever their individual limits.',
    productionImplications:
      'Laptop measurements on Docker Desktop are measurements of a VM with its own memory, CPU and disk settings, and of file sharing that crosses into the VM. Use them to check behaviour (limits are applied, a container is killed at its limit, signals arrive) rather than to predict production performance. When a value matters, read it from the cgroup files, which mean the same thing on a Linux server, in a kind node or inside Docker Desktop.',
    misconceptions: [
      {
        claim: '`free` or `top` inside a container shows the container\'s memory limit.',
        correction: 'They show the kernel\'s system-wide view: the host, or the VM on Docker Desktop. The limit is in the cgroup files.',
      },
      {
        claim: 'On Docker Desktop, containers run directly on Windows or macOS.',
        correction: 'Linux containers run inside a Linux VM that Docker Desktop manages; the PC sees the VM.',
      },
    ],
    modelAnswer:
      'On Docker Desktop the containers run in a Linux VM, so everything Linux-specific happens there. The memory limit is a cgroup limit in the VM\'s kernel, and the container can read it from memory.max in its own cgroup. Free and top read system-wide numbers, so they show the VM. And the browser reaches the service on localhost because Docker Desktop listens on the published port and forwards it into the VM. Windows itself sees only the VM, not the Java process, and -m is a limit, not a reservation.',
    followUps: [
      {
        prompt: 'A colleague on Linux and you on Docker Desktop run the same Compose stack, and only your database is slow. What would you check first?',
        difficulty: 'intermediate',
        keyPoints: [
          'Whether the data directory is a bind mount from the Windows or macOS file system, which crosses into the VM',
          'Docker documents that file sharing adds overhead and that databases perform better in a named volume inside the VM',
          'The VM\'s memory and CPU settings, which cap every container together',
          'Compare with cgroup and container figures, not host tools',
        ],
      },
    ],
    prerequisites: ['cgroups', 'Port publishing', 'Virtual machines'],
    versions: [{ tech: 'Docker Desktop', range: '4.x', note: 'Engine runs in a Linux VM on Windows and macOS; read on 2026-12-14.' }],
    references: [
      { title: 'Docker Desktop documentation: Networking (backend process and published ports)', url: 'https://docs.docker.com/desktop/features/networking/', kind: 'official' },
      { title: 'Docker Desktop documentation: Settings (VM resources, file sharing)', url: 'https://docs.docker.com/desktop/settings-and-maintenance/settings/', kind: 'official' },
      { title: 'cgroup_namespaces(7), Linux manual page', url: 'https://man7.org/linux/man-pages/man7/cgroup_namespaces.7.html', kind: 'official' },
      { title: 'Docker CLI reference: dockerd (default cgroup namespace mode)', url: 'https://docs.docker.com/reference/cli/dockerd/', kind: 'official' },
      { title: 'Docker Desktop release notes (cgroup v2 on WSL 2 as an opt-in)', url: 'https://docs.docker.com/desktop/release-notes/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'd63f51736ccaa634',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
])
