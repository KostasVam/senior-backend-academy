# Lab 5: A delivery pipeline, a review and a Helm chart

**Goal.** Turn a pipeline that "works" into one you can trust:
- the image is built once;
- the tests run on that exact image and gate everything after them;
- pull requests never publish;
- the image is published, promoted and deployed by digest;
- the token has the least privilege;
- actions are pinned.

Then review a workflow someone else wrote, and package the service as a Helm chart that installs, tests itself and rolls back.

**Prerequisites.** The lesson "CI/CD pipelines and artifact promotion". Lab 2 helps with images. The Helm part needs the cluster from lab 3.

**Environment.**
- Docker.
- A local registry container, `sba-cicd-registry`, on 127.0.0.1 with no credentials. The checks start and remove it.
- The pinned `actionlint` and `helm`.
- About 300 MB of disk for the images.
- No GitHub account is needed.

## The pieces

- **`service/`** The orders service: a small Python API with synthetic data, its unit tests (`unit_checks.py`) and its Dockerfile. Do not change it.
- **`ci.py`** The pipeline's steps, one at a time:
  - `build` builds the image and saves it as an archive;
  - `load` loads that archive and checks that it is exactly the image `build` produced;
  - `test` runs the unit tests inside an image;
  - `publish` uploads the archive to the registry and outputs its digest;
  - `promote` points the registry's `staging` or `production` tag at a digest;
  - `render` writes the deployment manifest pinned to a digest.

  Every step outputs `name=value` lines to `$GITHUB_OUTPUT` and records what it did in a ledger, which the checks read. Do not change it.
- **`pipeline.yml`** The GitHub Actions workflow that wires those steps together. **This is yours.**
- **`review/inherited-workflow.yml`** A workflow from another team, unsafe on purpose. Never run it.
- **`chart/`** A Helm chart for the service. **Its values and templates are yours.**

## Tasks

1. **Rewrite `pipeline.yml`.** Required properties:
   - **Jobs.** Jobs `build`, `test`, `publish` and `deploy-staging` (or your own names), each with `timeout-minutes`.
   - **Build once.** `build` runs `ci.py build` and uploads `.artifacts/image.tar` with `actions/upload-artifact`. Every later job that needs the image downloads that artifact and runs `ci.py load --expect-id <build's image_id>`; it never builds again.
   - **Gating.**
     - `publish` must not start unless the tests passed (`needs`).
     - Pull requests build and test, but never publish or deploy.
   - **Promotion by digest.**
     - `publish` outputs the digest.
     - `ci.py promote` and `ci.py render` take that digest, never a tag.
   - **Least privilege.**
     - `permissions: contents: read` at the top.
     - Nothing with `write`.
     - No `pull_request_target` or `workflow_run` trigger.
     - No `${{ secrets.… }}` inside a `run` script.
   - **Pinned actions.** Every `uses:` names a full 40-character commit SHA, with the version in a comment. Look the SHAs up on each action's releases page.
   - **Serialised deployments.** The deployment job names its `environment` and has a `concurrency` group with `cancel-in-progress: false`.
2. **Run the policy checks and the pipeline locally:**

   ```
   python lab.py verify cicd -k "not rolls_back"
   ```

   The local runner executes your workflow job by job:
   - it gives each job a fresh workspace;
   - it removes the lab's images between jobs, as a fresh runner would have none;
   - it passes artifacts and outputs between jobs, as GitHub Actions does.

   It runs:
   - a push to `main`;
   - a pull request;
   - a push in which a unit test was broken on purpose.
3. **Review `review/inherited-workflow.yml` in `review.yaml`.** For each problem, give:
   - the line it is on;
   - its issue id;
   - the change you would make, in your own words.

   The issue ids are:

   | Issue id | Problem |
   | --- | --- |
   | `untrusted-code-with-privileges` | Code from a fork runs with the repository's secrets or write token. |
   | `excessive-permissions` | The token is granted more than the jobs need. |
   | `script-injection` | Text an outsider controls is pasted into a shell script. |
   | `tests-do-not-gate` | A failing test does not stop what comes after it. |
   | `secret-on-command-line` | A credential is placed where process listings and logs can show it. |
   | `mutable-tag` | Something is published or deployed by a tag that can move. |
   | `rebuilt-for-production` | Production gets an image other than the one tested. |
   | `unpinned-third-party-action` | Someone else's action is used at a branch or tag. |
   | `no-deploy-concurrency` | Two runs can deploy to the same environment at once. |
   | `action-pinned-by-tag` | Optional: a first-party action referenced by tag. |

4. **Fix the chart.**
   - **Image.** By `image.digest` (`repository@sha256:…`), with `image.tag` allowed only for a local cluster. With neither set, rendering must fail rather than fall back to `latest`.
   - **Labels.** The Service must select the Pods: consistent `app.kubernetes.io/name` and `app.kubernetes.io/instance` labels.
   - **The container needs:**
     - a readiness probe on `/health`;
     - CPU and memory requests;
     - a memory limit;
     - `runAsNonRoot`.
   - **Tests.** Add a `helm test` hook Pod (`templates/tests/`) that calls the Service.
5. **Install, test, break and roll back** (needs the cluster):

   ```
   python lab.py verify cicd -k rolls_back
   ```

   The check:
   - installs the chart with a locally loaded image and runs `helm test`;
   - upgrades to an image that does not exist (the upgrade must fail to become ready);
   - rolls back to revision 1;
   - runs `helm test` again.

   Do the same by hand once:

   ```
   helm history orders -n sba-cicd
   ```

   Note in your words what the rollback restored and what it could not restore. A rollback cannot undo, for example, a database migration that the bad release already applied.
6. **Optional: run it on GitHub.**
   1. Push this archive to a repository of your own.
   2. Copy `pipeline.yml` to `.github/workflows/`, then push.

   The `publish` job uses a registry service container on the runner, so it needs no credentials. Only a run you saw on GitHub counts as a GitHub Actions run; the local runner is not one.
7. **Clean up:** `python lab.py down cicd`. It removes the registry container, the `sba-lab/cicd-orders` images and the `sba-cicd` namespace.

## What the checks look at

- **Policy, read from your workflow:**
  - actionlint passes;
  - no write permission;
  - every action pinned to a SHA;
  - no privileged trigger;
  - no secret in a script;
  - timeouts set;
  - `publish` gated by the tests;
  - deployments serialised.
- **Behaviour, from the steps that actually ran (the ledger):**
  - on a push to `main`, every stage runs;
  - exactly one build;
  - the tests ran on the built image;
  - the published image is the built image;
  - the registry's `staging` tag and the rendered deployment carry the published digest;
  - a pull request tests but publishes nothing;
  - a broken unit test stops publication and the registry never sees that image.
- **Review:** every problem found, on a line where it really is, with a stated fix.
- **Helm:**
  - `helm lint --strict`;
  - rendering by digest, and refusal without an image;
  - selector, probe, resources and non-root user in the rendered Deployment;
  - a test hook;
  - install, test, failed upgrade, rollback and test again on the cluster.

## Limitations

- **The local runner is not GitHub Actions.** It runs one plain command per `run` line, without a shell. It ignores `services`, environments' protection rules and concurrency, which are checked statically. Matrices, reusable workflows, caches and other runners are not modelled.
- **Approvals.** Environments with required reviewers are a GitHub setting. Nothing here can show that an approval gate works.
- **The registry.** It is a local, unauthenticated registry; a real one needs a login, which would use a short-lived credential, for example through OIDC.
- **Signing and provenance.** Signing images and producing provenance attestations are taught in the lesson, not executed.
- **Delivery tools.** GitOps (Argo CD, Flux) and Jenkins are taught and compared in the lessons; this lab runs neither.

## Related in the Academy

- **Lessons:**
  - "CI/CD pipelines and artifact promotion";
  - "GitOps and release management";
  - "Online schema migration", for why an application rollback does not undo an expand-and-contract step.
- **Incident:** Migration lock queue, a release whose schema change hurts before any application code runs.
