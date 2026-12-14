# Infrastructure lab verification (Part 7E)

This page records how the eight labs of `cloud-platform-lab` are verified, where and with what result. A lab counts as verified only when the result below came from an actual run. Nothing here is copied from a plan or an estimate.

## What a verification run proves

`npm run content:projects -- --run --only-infrastructure` (with `SBA_LAB_TOOLS` pointing at the pinned tools) runs three checks:

- **Reference.** The lab suite runs against the reference solution. Every test named by an acceptance criterion must pass.
- **Starter.** The starter must fail its suite, so the tests cannot pass on unchanged scaffolding.
- **Incorrect variants.** Each of the 30 variants is the reference with one plausible mistake laid over it. The runner runs the lab modules of the tests named to reject that variant, and those tests must fail. A whole module runs, because later tests depend on state that earlier ones set up (lab 8 takes a backup before it restores).

The run writes `projects/cloud-platform-lab/verification.json`, which records the tool versions, the platform, the durations and the outcome of every test. `npm run content:projects` (without `--run`) checks that the record matches the current specification and artifacts.

The tests assert observed behaviour: a request reaching the right Pod, data surviving recreation, an alert firing, a plan refusing to replace a volume. They never assert that a YAML field is present.

## Where it runs

| Environment | How | Status |
| --- | --- | --- |
| Windows 11, Docker Desktop on WSL 2 | locally, by the maintainer | **not yet executed**: Docker Desktop still runs on cgroup v1, which the kind node image refuses. Waiting on a WSL update. |
| Linux, GitHub Actions `ubuntu-latest` | the `infra` job in `ci.yml`, when the lab or the shared tooling changes, and on tags | **not yet executed**: the job has not run on a commit that contains the labs. |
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

## The reference pipeline on GitHub Actions

`.github/workflows/lab-cicd-reference.yml` is generated from lab 5's reference pipeline by `scripts/lab_cicd_workflow.py`. It builds and tests a synthetic service, publishes it to a registry service container on the runner and renders a manifest. It deploys nothing and uses no secret. It is the only part of Part 7E claimed as executed by GitHub Actions, and only once a run id is recorded here.

| Run | Commit | Result |
| --- | --- | --- |
| none yet | | |

## Known open points

- **Batch processor in lab 7.** The OpenTelemetry Collector release the lab pins (0.167.0) deprecates the `batch` processor in favour of exporter batching. The lab configuration is to be checked with the Collector's `validate` command and moved to exporter batching before verification.
- **Rejecting tests for labs 1 to 4.** The tests named to reject the incorrect variants in labs 1 to 4 are confirmed only by a run.
- **Figures in the lab READMEs.** The resource figures are estimates until each lab is measured.
