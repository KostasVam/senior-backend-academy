# Lab 2: Images and containers

**Goal.** Turn the ferry service into an image you would defend in a review, and run it with PostgreSQL in Compose:
- a multi-stage build;
- a cache that survives source edits;
- a non-root user;
- signals that reach Java;
- health;
- data that survives recreation;
- a password that is in no image or environment variable.

**Prerequisites.**
- lab 1, or the lesson "Containers from Linux mechanisms";
- the lesson "Container image engineering";
- Docker with about 2 GB of free memory and 2 GB of disk.

**Environment.** Compose project `sba-containers`:
- `db`: PostgreSQL 17.6 with the named volume `sba-containers-pgdata`;
- `app`: the ferry service, built from `app/`.

The first build downloads the Maven dependencies, which takes a few minutes.

## Starter

`app/Dockerfile` and `labs/02-containers/compose.yaml` are a first attempt: they build and start, but have several problems. There is no `app/.dockerignore`. Before changing anything, build the starter once and note its size (`docker image inspect sba-lab/containers-ferry:1 --format '{{.Size}}'`) and its user.

## Tasks

1. **Generate the password.**

   ```
   python -c "import secrets; print(secrets.token_urlsafe(18))" > labs/02-containers/secrets/db_password.txt
   ```

   Create the folder first. Both PostgreSQL and the service must read the password from this file as a Compose secret. It must appear in no Dockerfile, image layer or environment variable. The service reads `/run/secrets/spring.datasource.password` through Spring Boot's configuration tree.

2. **Rewrite `app/Dockerfile` as two stages:**
   - a Maven build stage that resolves the dependencies before it copies the sources;
   - a JRE-only runtime stage that runs as a fixed unprivileged user.

   Use exec-form `ENTRYPOINT` so that Java is PID 1. Pin the base images by digest.

3. **Write `app/.dockerignore`** so that only what the build needs is sent: no `target/`, `.git`, editor folders or `.env` files. BuildKit already skips context files that no instruction uses, so with a Dockerfile that copies only `pom.xml` and `src/` the file changes little; it is the guard for the day someone writes `COPY . .`. The check adds a 5 MB file under `target/` and a `.env`, and expects neither to reach the build.

4. **Rewrite `compose.yaml`:**
   - a named volume for PostgreSQL's data directory;
   - health checks;
   - `depends_on` with `condition: service_healthy`;
   - the port published on 127.0.0.1 only;
   - memory limits;
   - a stop grace period longer than Spring Boot's shutdown phase.

   The runtime image has no `curl`; bash's `/dev/tcp` can make an HTTP request for the health check.

5. **Observe each property by hand.** Use `docker compose ... exec app id -u`, `docker compose ... stop app` (and how long it took), `docker compose ... logs app`, `docker history --no-trunc`, and `docker build --progress=plain` after editing one `.java` file.

6. **Measure and record in `report.yaml`:**
   - the size of the final image;
   - the size of the build stage alone (`docker build --target build ...`);
   - the image store the sizes come from (`containerd` or, for example, `overlay2`; see the comment in `report.yaml`). The same image has different sizes in the two, and the check fails when the store you write is not the one your Docker uses;
   - one or two sentences on what a small image or a non-root user does **not** prove.

7. **Verify:** `python lab.py verify containers`. **Clean up:** `python lab.py down containers`, which also removes the volume.

## What the checks look at

- **The running service:**
  - the readiness endpoint is `UP`;
  - `/sailings` returns rows read from PostgreSQL through the service name `db`;
  - the port is bound to 127.0.0.1;
  - `id -u` in the container is not 0.
- **The runtime image:**
  - it has no `mvn`, no `javac` and no `src`;
  - the password is in no layer command and no image or container environment variable, and no variable named `*PASSWORD*` is set.
- **Persistence:** a reservation created through the API is still there after `docker compose down` and `up`.
- **Shutdown:** `docker compose stop` ends the service in under 25 s with a graceful-shutdown log line and an exit code other than 137.
- **Misconfiguration:** a wrong database URL makes the service exit with an error that names the database, within 3 minutes. It must not keep running.
- **The build:**
  - after a source edit, the dependency step is `CACHED` and the package step runs;
  - a 5 MB file in `target/` and a `.env` file change nothing, and the context sent is under 1 MB.
- **The report:** your sizes are within 5% of the measured ones, measured with the same image store, and the build stage is larger.

## Failure examples

- **Exit code 137 after the full grace period.** SIGTERM never reached Java. With shell-form `ENTRYPOINT java ...`, the shell may or may not hand PID 1 to Java (a simple command often execs, a list like `echo ... && java ...` does not). Do not rely on it.
- **`password authentication failed` after you changed the password.** PostgreSQL sets the password only when it creates the data directory. With a volume, it keeps the old one: delete the volume (`python lab.py down containers`) or change the password inside the database.
- **Every build downloads the dependencies again.** A `COPY` before the dependency step includes files that change.

## Limitations

- No scanning, signing or SBOM. A small image is a smaller target, not a secure one, and running as non-root limits damage without preventing it. The lesson "Supply chain security" covers provenance.
- Compose secrets are bind-mounted files on your machine, not a secret manager: anyone who can read `secrets/db_password.txt` has the password.
- Measured sizes depend on the base images' current digests and on the image store: `docker image inspect` gives a much smaller figure for the same image in the containerd image store than in the classic `overlay2` store. Compare sizes only within one store.

## Related in the Academy

- **Lessons:** "Container image engineering", "Container networking, storage and Compose", "Supply chain security".
- **Concept:** container images.
- **Incident:** OOMKilled in Kubernetes (memory limits and the JVM).
