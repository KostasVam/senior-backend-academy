# Infrastructure lab verification (Part 7E)

This page records how the eight labs of `cloud-platform-lab` are verified, where and with what result. A lab counts as verified only when the result below came from an actual run. Nothing here is copied from a plan or an estimate.

## What a verification run proves

`npm run content:projects -- --run --only-infrastructure` (with `SBA_LAB_TOOLS` pointing at the pinned tools) runs three checks:

- **Reference.** The lab suite runs against the reference solution. Every test named by an acceptance criterion must pass.
- **Starter.** The starter must fail its suite, so the tests cannot pass on unchanged scaffolding.
- **Incorrect variants.** Each of the 29 variants is the reference with one plausible mistake laid over it. The runner runs the lab modules of the tests named to reject that variant, and those tests must fail. A whole module runs, because later tests depend on state that earlier ones set up (lab 8 takes a backup before it restores).

The run writes `projects/cloud-platform-lab/verification.json`, which records the tool versions, the platform, the durations and the outcome of every test. `npm run content:projects` (without `--run`) checks that the record matches the current specification and artifacts.

The tests assert observed behaviour: a request reaching the right Pod, data surviving recreation, an alert firing, a plan refusing to replace a volume. They never assert that a YAML field is present.

## Where it runs

| Environment | How | Status |
| --- | --- | --- |
| Windows 11, Docker Desktop on WSL 2 | locally, by the maintainer | **not yet executed**: Docker Desktop still runs on cgroup v1, which the kind node image refuses. Waiting on a WSL update. |
| Linux, GitHub Actions `ubuntu-latest` | the `infra` job in `ci.yml`: one runner per lab (matrix `01`–`08`), when the lab or the shared tooling changes, and on tags; `infra-record` joins the eight records | **running, not yet passing**: see the run history below. |
| macOS | none | **not verified**, and not planned for Part 7E |

Without Docker, the safety tests still run: `python -m pytest tests` in `projects/cloud-platform-lab/reference`. They are part of the `check` job.

## Results per lab

| Lab | Reference | Starter fails | Variants rejected | Peak memory | Duration | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 network | not run | not run | not run | | | |
| 2 containers | not run | not run | not run | | | |
| 3 kubernetes | not run | not run | not run | | | |
| 4 troubleshooting | not run | not run | not run | | | |
| 5 pipeline | not run | not run | not run | | | |
| 6 terraform | not run | not run | not run | | | |
| 7 observability | not run | not run | not run | | | |
| 8 capstone | not run | not run | not run | | | |

## Run history

Each failed run is kept here with what it showed and what was changed. No retry was added and no assertion was weakened.

| Run | Commit | What happened | What changed |
| --- | --- | --- | --- |
| [49331314169](https://github.com/KostasVam/senior-backend-academy/actions/runs/49331314169) (dispatch) | cab5df1 | All eight labs in one job. The job reached its 60-minute limit and was cancelled: the reference run alone was stopped by the runner's 20-minute limit. No record and no per-test output were kept. The `check` job failed on a safety test that read the last fake Docker call, which after the volume ledger was a `volume ls`; `cloud` failed on a connection string with a password in a question exhibit. | One runner per lab, full logs and a memory and disk sample kept as artifacts; the safety tests rewritten (see the safety page); the exhibit uses a Compose service host. |
| [49336799937](https://github.com/KostasVam/senior-backend-academy/actions/runs/49336799937) (pull request) | 13865d8 | Every lab ran to the end. Reference failures: two safety tests on Linux (a Windows path was taken as inside the lab; the scan for broad cleanup read installed dependencies); labs 3 and 8: the ferry Pods never started (`mkdirat …/run/secrets/kubernetes.io: read-only file system`), so their variant results do not count; lab 4: the restart-loop check read the moment between two restarts; lab 5: `publish` failed on the image index that `docker save` writes with the containerd image store; lab 6: the lock test waited for a line, and the approval prompt ends without one; labs 2 and 7: the reference reports were empty. Variants not rejected: `empty-dockerignore` (BuildKit does not send context files no instruction uses, so it is no defect this Dockerfile can show) and `publish-without-tests` (publish failed for the reason above, so nothing was published either way). | Each cause fixed in 84a9eb9; `empty-dockerignore` removed; the lab 2 and 7 checks print what they measure, so the reference reports can be filled from a run. |
| [49364720722](https://github.com/KostasVam/senior-backend-academy/actions/runs/49364720722) (pull request) | 84a9eb9 | Labs 1 and 5: reference passed, starter failed, every variant rejected by its named tests. Lab 2: only the report check failed (the reference report was still empty); measured image 141.2 MB, build stage 296.5 MB. Lab 7: only the findings check failed (empty reference findings); observed p95 4.9 ms before and 386 ms after 300 ms of inventory latency. Lab 3: the ferry Pods restarted twice (exit 1 eight seconds after start). The container log was not kept; the likely cause, consistent with the timing, is that they started before PostgreSQL answered, which the service treats as fatal. Lab 4: the first request to the ledger, before any policy, was refused (curl exit 7): the Service's endpoint was not yet programmed. Labs 6 and 8: `kubectl run -i --rm` returned no output, so the probe saw nothing; lab 6's job then hung after its last line until the 75-minute limit (no child process was left; cause not found). `check` failed on the missing record and on `__pycache__` the safety tests wrote into the lab. | An init container waits for the database; the policy test waits for routing before the policy is applied; probe Pods are created, waited for, read and deleted; the reference report and findings hold the values above, labelled with the run; the verify step is bounded at 55 minutes and prints the process tree at 45; the safety tests write no bytecode. |
| [49381301615](https://github.com/KostasVam/senior-backend-academy/actions/runs/49381301615) (pull request) | f1d0557 | Labs 1, 2, 4, 5, 6 and 7: reference passed every test, starter failed, every variant rejected by its named tests. Labs 3 and 8: the new init container never finished although PostgreSQL was ready, so neither lab got past its setup and their variant results do not count. Lab 7's job: the lab finished at 20:39 with no problem, then Node did not exit; the process snapshot at 45 minutes showed its main thread in a futex wait and no child process; the step timed out at 55 minutes. `check` failed only on the missing record. | The init container runs as the image's postgres user (uid 999) with an explicit `-U`: the likely cause, not confirmed by a log, is libpq failing to look up an unknown uid; the lab 3 failure output now includes the containers' logs. The runner writes its exit code before exiting, and CI uses it if Node is still there 3 minutes later, after printing its threads (open point below). |
| [49393184862](https://github.com/KostasVam/senior-backend-academy/actions/runs/49393184862) (pull request) | d6b231a | Labs 1, 2, 3, 5, 6, 7 and 8: reference passed every test, starter failed, every variant rejected by its named tests. Lab 4: one reference check failed: in scenario 6 the worker was not seen waiting after a restart within 120 s, although the same check passed in the previous run; the failure message did not say what state the Pod was in. No job hung. | The check now reports the Pod's last status and the namespace's events when it times out, so the next failure shows its cause. |

## The reference pipeline on GitHub Actions

`.github/workflows/lab-cicd-reference.yml` is generated from lab 5's reference pipeline by `scripts/lab_cicd_workflow.py`. It builds and tests a synthetic service, publishes it to a registry service container on the runner and renders a manifest. It deploys nothing and uses no secret. It is the only part of Part 7E claimed as executed by GitHub Actions, and only once a run id is recorded here.

| Run | Commit | Result |
| --- | --- | --- |
| [49336799938](https://github.com/KostasVam/senior-backend-academy/actions/runs/49336799938) (pull request #1, draft, not merged) | 13865d8 | success: `build` and `test` ran on GitHub Actions; `publish` and `deploy-staging` were skipped by their condition (`push` to `main` only), so publishing and promotion through the real workflow are **not** executed until a merge. Lab 5's own tests run the same steps through the local workflow runner (`labkit/workflow.py`), which is a different claim. |

## Known open points

- **Batch processor in lab 7.** The OpenTelemetry Collector release the lab pins (0.167.0) deprecates the `batch` processor. The lab now batches in the exporter (`sending_queue.batch`). In run 49336799937 the Collector started with this configuration and lab 7's trace, log and alert checks passed.
- **Rejecting tests for labs 1 to 4.** The tests named to reject the incorrect variants in labs 1 to 4 are confirmed only by a run.
- **Node not exiting after a lab run.** Twice (lab 6 in run 49364720722, lab 7 in run 49381301615) `scripts/projects.ts` printed its last line and its record, then did not exit, with no child process left. The cause is not known. CI reads the exit code the runner writes just before exiting and stops the process if it is still there 3 minutes later; the result is never inferred without that file.
- **Figures in the lab READMEs.** The resource figures are estimates until each lab is measured.
