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
| Linux, GitHub Actions `ubuntu-latest` (4 CPUs, 16 GB, cgroup v2, Docker 29.4.2) | the `infra` job in `ci.yml`: one runner per lab (matrix `01`–`08`), when the lab or the shared tooling changes, and on tags; `infra-record` joins the eight records | **verified** in run [49402273774](https://github.com/KostasVam/senior-backend-academy/actions/runs/49402273774) on commit 57208e2: all eight labs; the joined record is `projects/cloud-platform-lab/verification.json`. This is Linux only: it says nothing about Windows. |
| macOS | none | **not verified**, and not planned for Part 7E |

Without Docker, the safety tests still run: `python -m pytest tests` in `projects/cloud-platform-lab/reference`. They are part of the `check` job.

## Results per lab

Run [49402273774](https://github.com/KostasVam/senior-backend-academy/actions/runs/49402273774), commit 57208e2, 2026-12-14. Tools: kind v0.33.0 (node image `kindest/node:v1.37.0`), kubectl v1.37.4, Terraform v1.17.3, Helm v4.3.3, actionlint v1.7.12, promtool v3.17.0, Python 3.11.18, Node 24.22.3. Seconds are the sums of the test durations pytest reported; memory and disk are the runner's used memory and used disk, sampled every 5 s, as a rise over the reading before the lab started (Docker images and the kind node included).

| Lab | Reference (tests passed) | Starter | Variants rejected by their named tests | Seconds: reference / starter / variants | Memory rise, peak | Disk rise, peak |
| --- | --- | --- | --- | --- | --- | --- |
| 1 network | 47 of 47 | 9 failed | 1 of 1 | 40 / 27 / 24 | 0.6 GiB | 0.3 GiB |
| 2 containers | 49 of 49 | 10 failed | 5 of 5 | 110 / 117 / 335 | 0.7 GiB | 3.6 GiB |
| 3 kubernetes | 47 of 47 | 9 failed | 4 of 4 | 203 / 46 / 1278 | 1.4 GiB | 6.4 GiB |
| 4 troubleshooting | 55 of 55 | 13 failed | 3 of 3 | 328 / 781 / 1180 | 1.7 GiB | 3.3 GiB |
| 5 pipeline | 58 of 58 | 12 failed | 4 of 4 | 126 / 87 / 327 | 1.1 GiB | 3.0 GiB |
| 6 terraform | 48 of 48 | 8 failed | 4 of 4 | 77 / 62 / 210 | 0.9 GiB | 2.5 GiB |
| 7 observability | 47 of 47 | 8 failed | 4 of 4 | 295 / 334 / 1097 | 0.9 GiB | 3.2 GiB |
| 8 capstone | 48 of 48 | 10 failed | 4 of 4 | 193 / 37 / 567 | 1.5 GiB | 6.4 GiB |

Each variant failed the tests named for it, and the reference passed the same tests in the same job, so the rejection comes from the mistake, not from a missing tool or a broken environment. Where a variant also failed other tests, those follow from the same mistake (for example, Pods that never become ready fail every later check of lab 3). The reference and starter counts include the lab's safety tests.

**Cleanup.** After each lab, CI ran the learner's cleanup (`python lab.py down <lab>`, then `python lab.py cluster down`) and listed what was left: no container, no volume and no kind cluster in any lab. Two things remained, both expected: the `kind` Docker network (labs 3 to 6 and 8), which kind creates for all its clusters and does not remove when one is deleted, and which the lab leaves alone because another kind cluster may use it; and, after lab 8, the image `sba-lab/kubernetes-ferry:1`, which lab 8 builds under lab 3's name because it deploys lab 3's manifests; `python lab.py down kubernetes` removes it.

## Run history

Each failed run is kept here with what it showed and what was changed. No retry was added and no assertion was weakened.

| Run | Commit | What happened | What changed |
| --- | --- | --- | --- |
| [49331314169](https://github.com/KostasVam/senior-backend-academy/actions/runs/49331314169) (dispatch) | cab5df1 | All eight labs in one job. The job reached its 60-minute limit and was cancelled: the reference run alone was stopped by the runner's 20-minute limit. No record and no per-test output were kept. The `check` job failed on a safety test that read the last fake Docker call, which after the volume ledger was a `volume ls`; `cloud` failed on a connection string with a password in a question exhibit. | One runner per lab, full logs and a memory and disk sample kept as artifacts; the safety tests rewritten (see the safety page); the exhibit uses a Compose service host. |
| [49336799937](https://github.com/KostasVam/senior-backend-academy/actions/runs/49336799937) (pull request) | 13865d8 | Every lab ran to the end. Reference failures: two safety tests on Linux (a Windows path was taken as inside the lab; the scan for broad cleanup read installed dependencies); labs 3 and 8: the ferry Pods never started (`mkdirat …/run/secrets/kubernetes.io: read-only file system`), so their variant results do not count; lab 4: the restart-loop check read the moment between two restarts; lab 5: `publish` failed on the image index that `docker save` writes with the containerd image store; lab 6: the lock test waited for a line, and the approval prompt ends without one; labs 2 and 7: the reference reports were empty. Variants not rejected: `empty-dockerignore` (BuildKit does not send context files no instruction uses, so it is no defect this Dockerfile can show) and `publish-without-tests` (publish failed for the reason above, so nothing was published either way). | Each cause fixed in 84a9eb9; `empty-dockerignore` removed; the lab 2 and 7 checks print what they measure, so the reference reports can be filled from a run. |
| [49364720722](https://github.com/KostasVam/senior-backend-academy/actions/runs/49364720722) (pull request) | 84a9eb9 | Labs 1 and 5: reference passed, starter failed, every variant rejected by its named tests. Lab 2: only the report check failed (the reference report was still empty); measured image 141.2 MB, build stage 296.5 MB. Lab 7: only the findings check failed (empty reference findings); observed p95 4.9 ms before and 386 ms after 300 ms of inventory latency. Lab 3: the ferry Pods restarted twice (exit 1 eight seconds after start). The container log was not kept; the likely cause, consistent with the timing, is that they started before PostgreSQL answered, which the service treats as fatal. Lab 4: the first request to the ledger, before any policy, was refused (curl exit 7): the Service's endpoint was not yet programmed. Labs 6 and 8: `kubectl run -i --rm` returned no output, so the probe saw nothing; lab 6's job then hung after its last line until the 75-minute limit (no child process was left; cause not found). `check` failed on the missing record and on `__pycache__` the safety tests wrote into the lab. | An init container waits for the database; the policy test waits for routing before the policy is applied; probe Pods are created, waited for, read and deleted; the reference report and findings hold the values above, labelled with the run; the verify step is bounded at 55 minutes and prints the process tree at 45; the safety tests write no bytecode. |
| [49381301615](https://github.com/KostasVam/senior-backend-academy/actions/runs/49381301615) (pull request) | f1d0557 | Labs 1, 2, 4, 5, 6 and 7: reference passed every test, starter failed, every variant rejected by its named tests. Labs 3 and 8: the new init container never finished although PostgreSQL was ready, so neither lab got past its setup and their variant results do not count. Lab 7's job: the lab finished at 20:39 with no problem, then Node did not exit; the process snapshot at 45 minutes showed its main thread in a futex wait and no child process; the step timed out at 55 minutes. `check` failed only on the missing record. | The init container runs as the image's postgres user (uid 999) with an explicit `-U`: the likely cause, not confirmed by a log, is libpq failing to look up an unknown uid; the lab 3 failure output now includes the containers' logs. The runner writes its exit code before exiting, and CI uses it if Node is still there 3 minutes later, after printing its threads (open point below). |
| [49393184862](https://github.com/KostasVam/senior-backend-academy/actions/runs/49393184862) (pull request) | d6b231a | Labs 1, 2, 3, 5, 6, 7 and 8: reference passed every test, starter failed, every variant rejected by its named tests. Lab 4: one reference check failed: in scenario 6 the worker was not seen waiting after a restart within 120 s, although the same check passed in the previous run; the failure message did not say what state the Pod was in. No job hung. | The check now reports the Pod's last status and the namespace's events when it times out, so the next failure shows its cause. |
| [49402273774](https://github.com/KostasVam/senior-backend-academy/actions/runs/49402273774) (pull request) | 57208e2 | All eight labs passed: every reference test, every starter failing, all 29 variants rejected by their named tests; `infra-record` joined the records. No job hung (the exit-code file was never needed). Lab 4's scenario 6 check passed; its failure in the previous run did not recur, so its cause is still unknown. | The joined record committed as `projects/cloud-platform-lab/verification.json`. |
| [49411239569](https://github.com/KostasVam/senior-backend-academy/actions/runs/49411239569) (pull request) | 4d6dc0d | The same lab code as the verified run (only the record and this page changed). Lab 8 failed before any check: Maven Central answered `429 Too Many Requests` while the image build downloaded the ferry service's parent POM. An environment failure, not a lab defect; it is not retried. `check` failed in Playwright for the first time it got that far: `getByLabel('Kind')` in the search smoke test also matched the "Language or tool" filter, whose options now include the tool kind. | The smoke test selects the Kind filter by its exact label. The Maven rate limit is recorded as an open point. |

## The reference pipeline on GitHub Actions

`.github/workflows/lab-cicd-reference.yml` is generated from lab 5's reference pipeline by `scripts/lab_cicd_workflow.py`. It builds and tests a synthetic service, publishes it to a registry service container on the runner and renders a manifest. It deploys nothing and uses no secret. It is the only part of Part 7E claimed as executed by GitHub Actions, and only once a run id is recorded here.

| Run | Commit | Result |
| --- | --- | --- |
| [49336799938](https://github.com/KostasVam/senior-backend-academy/actions/runs/49336799938) (pull request #1, draft, not merged) | 13865d8 | success: `build` and `test` ran on GitHub Actions; `publish` and `deploy-staging` were skipped by their condition (`push` to `main` only), so publishing and promotion through the real workflow are **not** executed until a merge. Lab 5's own tests run the same steps through the local workflow runner (`labkit/workflow.py`), which is a different claim. |

## Known open points

- **Windows through WSL 2 is not verified.** The maintainer's Docker Desktop still runs on cgroup v1 (WSL 2.1.5), which the pinned kind node refuses. The update procedure is in `INFRASTRUCTURE_LAB_SETUP.md`. Native Windows containers are not supported and are not planned; macOS is not verified.
- **One intermittent failure in lab 4.** In run 49393184862 the scenario 6 check (the worker waiting after a restart) timed out once; it passed in the runs before and after. The check now prints the Pod's status and events when it times out. Until a failure shows its cause, it is recorded here, not retried.
- **Node not exiting after a lab run.** Twice (lab 6 in run 49364720722, lab 7 in run 49381301615) `scripts/projects.ts` printed its last line and its record, then did not exit, with no child process left (its main thread in a futex wait). The cause is not known. CI reads the exit code the runner writes just before exiting and stops the process if it is still there 3 minutes later; the result is never inferred without that file. It did not happen in run 49402273774.
- **Publishing through the real workflow.** `lab-cicd-reference.yml` publishes and promotes only on a push to `main`, so those two jobs have not run on GitHub Actions; lab 5's tests run the same steps through the local runner.
- **Reference values in lab 2 and lab 7.** The reference report and findings hold the values measured in run 49364720722 on a GitHub runner. A learner's own values will differ; the checks compare a learner's report with the learner's own image, and the findings with plausible bounds.
- **Figures in the lab README.** The README's resource table still shows the earlier estimates; the measured figures above replace them in the final verification run, because a change to the README changes the artifact the record covers.
- **Downloads from public registries.** Each lab runner downloads images and Maven dependencies afresh. Maven Central rate-limited one run (`429`, run 49411239569), which failed lab 8 before any check. The lab does not retry downloads; a mirror or a dependency cache in CI would reduce the exposure.
