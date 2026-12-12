# Continuous integration

The workflow is `.github/workflows/ci.yml`. It has four jobs: `check` (lint, types, tests, content,
snippets, exercises, the project records, build, smoke tests), `projects` (re-executes the project
artifacts), `cloud` (the sync stack against a local Supabase) and `deploy` (GitHub Pages, from
`main` only). It runs on pushes to `main`, on pull requests, on release tags (`v*`) and manually.

## The `projects` job: which projects are verified

`npm run content:projects -- --run` copies each project's reference, starter and every known
incorrect implementation to a temporary directory and builds and tests each of them for real:
Maven with JDK 21 or pytest, with PostgreSQL, Kafka and Redis started by the projects' own tests
through Testcontainers. It then writes a fresh `projects/<id>/verification.json` (not committed in
CI) and checks it: every named test passes on the reference, the starter's suite fails, every
incorrect implementation is rejected by the tests listed for it.

Verifying every project takes about 33 minutes, so the job verifies only the projects a change can
affect. The rule is in `build/affected.ts` (unit tests: `tests/node/affected.test.ts`):

| Change                                                                                                                                                                              | Verified      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `projects/<id>/…` or `src/content/projects/<id>.ts`                                                                                                                                 | that project  |
| `build/…`, `scripts/projects.ts`, `scripts/affected-projects.ts`, `src/domain/content/project.ts`, `src/content-tools/projects.ts`, `src/content/repository.ts`, `src/zodConfig.ts` | every project |
| `.github/workflows/ci.yml`, `package.json`, `package-lock.json`, `.nvmrc`, `LICENSE`                                                                                                | every project |
| a path under `projects/` or `src/content/projects/` that belongs to no existing project                                                                                             | every project |
| a release tag (`v*`), a manual run, or no usable base commit (see below)                                                                                                            | every project |
| anything else (lessons, questions, concepts, the app, docs)                                                                                                                         | none          |

**The base of the diff.** The changed paths are `git diff --name-only <base> HEAD`, where the base
is:

- for a pull request, the pull request's base commit;
- for a push to `main`, the commit of the newest **successful** CI run on `main` (a push or a manual
  run; `lastVerifiedCommit` in `build/affected.ts`), found through the GitHub API with the job's
  `actions: read` permission. Not `github.event.before`: when a newer push cancels a running
  workflow (`cancel-in-progress`), or a run fails, the next run's diff still covers those pushes,
  because the base stays at the last run that succeeded.

This base is safe by induction. A run succeeds only if its `projects` job succeeded, which means it
verified every project changed between its own base and its commit (or found none changed, when
the job's steps were skipped). So every project change up to that commit has been executed on CI,
and the next run need only verify what changed after it. The chain starts with a full run: the
change that introduced this rule edits the workflow, which selects every project.

When there is no usable base, every project is verified: a tag or manual run, a push to any other
ref, the API call failing, no successful run on `main`, or a base commit that is missing or not an
ancestor of `HEAD` (a force push).

Several projects are passed together: `npm run content:projects -- --run --only a,b` (`--only` may
also be repeated). An unknown id is an error, so a typo cannot verify nothing and pass.

What does not change: the `check` job still runs `npm run content:projects` (no `--run`) on every
push for **every** project. It fails when any project's committed `verification.json` does not
match its files as they are now (fingerprints of the starter, the reference and each incorrect
implementation, and the specification revision), or does not show the expected outcomes. So an
unselected project cannot have changed since its record was made.

### The trade-off

A project that was not selected is not re-executed against today's environment. Its images
(`postgres:17.6`, `apache/kafka:4.4.0`, `redis:8.2.3`) and its Maven and Python dependencies are
pinned in its own files, so a drift would come from the runner itself (Docker, the Ubuntu image,
the JDK patch level from `setup-java`, Python 3.11's patch level). That drift is caught by the next
full run: any change to the shared tooling, the workflow or the dependencies, every release tag,
and any manual run.

### Forcing a full run

- **Manually:** Actions > CI > Run workflow (on any branch). `workflow_dispatch` always verifies
  every project (and deploys only from `main`).
- **Release:** push a tag `v*`, e.g. `git tag v3.2.0 && git push origin v3.2.0`. Tag runs verify
  every project and never deploy.
- **Locally:** `npm run content:projects -- --run` (all) or `--run --only <id>[,<id>…]`; needs
  Docker, JDK 21 at `JAVA21_HOME` and Python 3.11.

## Where the 33 minutes go

Run 48885683604 (push to `main`, every project verified), from the per-variant log lines; the job
step took 33 min 40 s. Each variant is a separate Maven or pytest run in its own directory.

| Project             | Variants (ref + starter + incorrect) | Time        | Per variant                                                                                                                                         |
| ------------------- | ------------------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| event-pipeline      | 2 + 13                               | 17 min 46 s | reference 62 s, starter 58 s, most incorrect 35–40 s; `dedupe-by-order` 3 min 37 s, `not-idempotent` 3 min 37 s, `poison-retried-forever` 2 min 8 s |
| satellite-telemetry | 2 + 9                                | 9 min 28 s  | reference 60 s, starter 13 s, incorrect 49–57 s (each includes a `pip install`)                                                                     |
| rest-api            | 2 + 9                                | 2 min 36 s  | 10–15 s                                                                                                                                             |
| ferry-reservation   | 2 + 8                                | 1 min 46 s  | about 10 s                                                                                                                                          |
| rate-limiter        | 2 + 9                                | 1 min 37 s  | 6–11 s                                                                                                                                              |
| lru-cache           | 2 + 6                                | 25 s        | about 3 s (no containers)                                                                                                                           |

Container start-up versus test time is not logged separately. Bounds from the log: a whole
ferry-reservation variant (JVM, Maven, a PostgreSQL container, Spring, every test) takes about
10 s, so starting PostgreSQL costs a few seconds per variant. The three slow event-pipeline
variants spend their time in the tests, not the containers: the incorrect implementation never
reaches the state a test waits for, and the test fails only when its wait limit (45–60 s per
wait) expires. Those three alone are 9 min 22 s, more than a quarter of the job.

## Containers: why they are not shared between variants

Inside one variant the containers are already started once: event-pipeline, ferry-reservation,
rest-api and rate-limiter hold them in static fields of the test support class for the whole JVM,
and satellite-telemetry uses session-scoped pytest fixtures. Each test cleans its own data
(truncating tables, flushing Redis, or using unique keys and customers).

Sharing containers across variants (Testcontainers reuse, or one container set for all of a
project's runs) was considered and rejected, because isolation cannot be shown:

- The variants are deliberately wrong. An incorrect implementation can leave rows, Kafka records,
  committed consumer-group offsets or a paused broker (event-pipeline's outage test pauses the
  Kafka container) behind, and the next variant would start from that state. Kafka topics and
  consumer groups are not reset by the tests, and Flyway would find an already-migrated schema.
- A verdict would then depend on the order the variants ran in, which breaks the independence
  and reproducibility the verification records claim.
- Making it safe would need a fresh database and fresh topics and group ids per variant inside
  the projects' test code, which learners download; that is a change to the artifacts, not to CI.
- The gain is bounded by the start-up cost (seconds per variant), while most of the time is test
  time.

The number of incorrect implementations and tests is unchanged.
