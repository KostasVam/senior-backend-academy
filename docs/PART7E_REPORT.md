# Part 7E report: cloud, DevOps and platform engineering

Date: 2026-12-15. Branch `part7e-labs`, draft pull request #1 (verification only, not merged).

**Baseline.** v3.7.0: release commit `3dba41a`, `DATA_VERSION` 6. The plan is in `docs/PART7E_PLAN.md`.

**Scope as directed.** The owner's Part 7E brief and the "Verification and Acceptance Continuation" brief. Parts 7C and 9 and the content-loading maintenance phase were not started. No tag or release was created. Part 7E is not merged into `main`; that needs the owner's approval.

No human has reviewed this part. Every review below was done by a second model, and none is described as human or expert review.

## Summary

- **Status.** Content built and reviewed in two rounds. All eight executable labs are verified on Linux in GitHub Actions, in run 49423425804. An earlier passing run (49402273774) was not accepted: a check of its record found one lab 4 variant rejected for the wrong reason. Windows through WSL 2 is **not** verified, because the maintainer's Docker Desktop still runs on cgroup v1. Part 7E is therefore complete for Linux only. It awaits the owner's acceptance, and it is not presented as complete on Windows.
- **Teaching.** The new material is added to the existing `infrastructure` and `sre` modules:
  - 14 lessons;
  - 52 questions, about three quarters of them not multiple choice;
  - 12 new concepts, and 2 existing concepts extended;
  - 18 glossary terms;
  - the observability platform design (the 20th design);
  - the `cloud-platform-engineering` specialization.

  The guide is `docs/CLOUD_PLATFORM_CURRICULUM.md`. No knowledge path and no incident was added, because no lab reproduction gave an incident that lab 4 does not already teach.
- **Practice.** A new project, `cloud-platform-lab`, has eight local labs:
  - Linux networking;
  - containers;
  - Kubernetes;
  - Kubernetes troubleshooting;
  - a CI/CD pipeline;
  - Terraform;
  - observability;
  - a ferry production capstone.

  It has 29 incorrect variants. The labs run on Docker, a local kind cluster, Terraform, Helm, Prometheus, Grafana, the OpenTelemetry Collector and Jaeger. No cloud account is used.
- **Verification.** In CI run 49423425804 (commit `8e22200`), every reference test passed, every starter failed, and each of the 29 variants failed the tests named for it, and only tests that follow from its mistake. The record is `projects/cloud-platform-lab/verification.json`. The runs before it, what each found and its fix are listed below and in `docs/INFRASTRUCTURE_LAB_VERIFICATION.md`.
- **Learner data.** `DATA_VERSION` stays 6. No persistence, sync, coach-context, authorisation, Supabase or production change was made. The only domain change adds `infrastructure` and `platform` to the project language and domain lists.

## Commits

| Commit | What |
| --- | --- |
| `cab5df1` | The Part 7E content, the lab, the audit records and the first review round (labs unverified) |
| `13865d8` | Compose cleanup scoped to the lab's own containers and volumes; one CI runner per lab; second review round |
| `84a9eb9` | Fixes from the first per-lab run (service account token mount, image index publishing, restart-loop timing, Terraform prompt, safety tests); `empty-dockerignore` variant removed |
| `f1d0557` | Fixes from the third run (database wait, routing wait, probe Pods, reference report values) |
| `d6b231a` | Database wait as the image's user; handling for Node not exiting |
| `57208e2` | Lab 4 diagnostic output |
| `4d6dc0d` | The verification record |

The commit after these adds this report, the documentation updates and the smoke-test locator fix.

## Labs: results

The per-lab table is in `docs/INFRASTRUCTURE_LAB_VERIFICATION.md`, "Results per lab". It gives, for run 49423425804, tests passed, the starter's failures, the variants rejected, durations, peak memory, disk and what cleanup left. In short:

| Lab | Reference | Variants rejected | Memory rise | Checks, one run |
| --- | --- | --- | --- | --- |
| 1 network | 48/48 | 1/1 | 0.5 GiB | 51 s |
| 2 containers | 50/50 | 5/5 | 0.6 GiB | 113 s |
| 3 kubernetes | 48/48 | 4/4 | 1.7 GiB | 187 s |
| 4 troubleshooting | 56/56 | 3/3 | 1.6 GiB | 235 s |
| 5 pipeline | 59/59 | 4/4 | 1.2 GiB | 123 s |
| 6 terraform | 49/49 | 4/4 | 0.7 GiB | 82 s |
| 7 observability | 48/48 | 4/4 | 1.1 GiB | 299 s |
| 8 capstone | 49/49 | 4/4 | 1.7 GiB | 204 s |

Environment: GitHub Actions `ubuntu-latest` with 4 CPUs, 16 GB and cgroup v2. Tools:
- Docker 29.4.2;
- kind v0.33.0 with `kindest/node:v1.37.0`;
- kubectl v1.37.4;
- Terraform v1.17.3;
- Helm v4.3.3;
- actionlint v1.7.12;
- promtool v3.17.0;
- Python 3.11.18.

**Why each variant was rejected.** Each variant failed its named tests while the reference passed the same tests in the same job, so the cause was the mistake and not the environment. Before run 49402273774, some variants had "failed" for the wrong reason, and those results were not counted:
- in labs 3 and 8, the Pods never started;
- in lab 5, `publish` failed on the image index.

A check of run 49402273774's record against each variant's log, done afterwards with a second model and confirmed in the logs, found three more cases where "failed its named tests" did not show the cause. That record was therefore not accepted:
- **`reporter-bound-cluster-wide`: wrong reason.** An invalid `roleRef.labels` field made the API server refuse the binding. The reporter could read nothing, and the check that shows the mistake (listing Pods in `kube-system`) passed. The field is removed. The lab now deletes the cluster-wide roles it labelled, both in its fixture and in its cleanup, with a new safety test.
- **`actions-pinned-by-tag`: an unrelated Helm test failure.** Likely cause, inferred because no Pod log was kept: the Service was not yet routed. The test now waits for routing before `helm test` and prints the test Pod's log.
- **`autoscaler-without-cpu-request`: the lab 4 scenario 6 failure again.** This time the diagnostic showed the cause: the kubelet kept reporting the container as `terminated` through its whole back-off, never `waiting`. The check now accepts the back-off from the status or from the kubelet's `BackOff` event for that Pod. It compares the learner's answers exactly as before.

In run 49423425804, `reporter-bound-cluster-wide` failed only its `kube-system` check, and the other two failed only their named tests. Every variant's failures were compared with the earlier record, and these were the only differences.

One variant, `empty-dockerignore`, was removed. BuildKit does not send context files that no instruction uses, so an empty `.dockerignore` caused no defect that this Dockerfile could show. The lesson and the README now explain this.

**Cleanup.** After each lab, CI ran the learner's cleanup and listed what was left. No container, volume or kind cluster remained. Two items remain by design and are documented in `docs/INFRASTRUCTURE_LAB_SAFETY.md`:
- kind's shared `kind` network;
- lab 3's image, which lab 8 builds.

## Failed runs and what they found

| Run | Main finding | Fix |
| --- | --- | --- |
| 49331314169 | All labs in one job: cut off at the time limit, no output kept; a safety test read the wrong fake call; an exhibit tripped the secret scan | One runner per lab with logs and resource samples; safety tests rewritten; exhibit host changed |
| 49336799937 | Pods could not start (the token mount fell inside the read-only `/run/secrets` mount); `publish` failed on the containerd image store's index; the restart-loop check read a transient state; the Terraform prompt has no newline; the reference reports were empty | Each fixed at its cause |
| 49364720722 | Pods restarted when the service started before PostgreSQL; the Service was not yet routed; `kubectl run -i --rm` lost output; Node hung after exiting | Init container, routing wait, probe Pods read from their logs, exit-code file |
| 49381301615 | The init container's uid had no passwd entry (likely cause; no log was kept); Node hung again | The image's postgres user; containers' logs in the failure output |
| 49393184862 | One lab 4 timeout without a stated cause | The check now prints the Pod's status and events |
| 49402273774 | All eight labs passed | Record committed, later not accepted (next rows) |
| 49411239569 | Lab 8: Maven Central `429`, an environment failure. The smoke test's `getByLabel('Kind')` became ambiguous after `kind` was added as a tool option | Locator made exact; the rate limit is recorded, not retried |
| 49414665770 | Documentation only: `check` passed with the fixed smoke test; lab 8 rate-limited by Maven Central again; cancelled by the next push | None |
| Review of 49402273774's record | One lab 4 variant rejected for the wrong reason; the cause of scenario 6; an unrelated Helm test failure | See "Why each variant was rejected"; a new full run is needed |
| 49416630412 | The RBAC variant now rejected for its mistake. Scenario 6 read a removed container's log; a namespace that finished terminating between check and delete; `cloud`: Supabase port 54322 in use on the runner | Both logs read; `--ignore-not-found` on the namespace delete; the port recorded in BACKLOG |
| 49423425804 | **All eight labs passed; every variant rejected only for its mistake** | Record committed |

No retry was added and no assertion was weakened. Several checks now wait for a stated condition before they test: the routing wait, the database wait and the crash-loop back-off. Each of these waits fails with diagnostic output if its condition is not reached.

## CI/CD: what ran on GitHub Actions

- **Real workflow.** `lab-cicd-reference.yml` ran through draft pull request #1 (run 49336799938, and on every later push). Only `build` and `test` ran. `publish` and `deploy-staging` run only on a push to `main`, so they have **not** run on GitHub Actions. No change to `main` was made to enable `workflow_dispatch`.
- **Equivalent commands.** Lab 5's checks run the pipeline's steps through a local workflow runner (`labkit/workflow.py`) against a local registry. This is reported as running equivalent commands. It is never described as a GitHub Actions run.
- **Secrets.** No secret or deployment credential is used.

## Review

- **Round 1.** All 85 Part 7E items were reviewed by a second model against fetched primary documentation, in five groups:
  - containers;
  - Kubernetes;
  - delivery and cloud;
  - observability and SLOs;
  - the design and the project.
- **Round 2.** A focused re-review checked every round-1 correction at its source. Every correction was confirmed and no answer key changed. Further overstatements were fixed, for example:
  - tmpfs can be swapped;
  - the GitHub OIDC subject format applies to repositories renamed or transferred after the cutover;
  - the node controller evicts "a large share, but not all" Pods;
  - QoS against node-pressure eviction order;
  - a steady-traffic caveat.
- **Records.** Each item's review record names both rounds, the sources and what was not checked. Fingerprints were recorded after the final text. A lesson that a lab finding changed later (the BuildKit build context) was checked against the BuildKit documentation and re-recorded. The project specification was then compared by a second model with the lab files, the variants and run 49402273774's record. Its 29 findings were confirmed in the code and logs, and fixed: the verified platform, what is observed and what is read, the cleanup scope, the GitHub Actions scope, and several task and mistake texts. The comparison also found the lab 4 variant that had been rejected for the wrong reason. The fixes were not re-reviewed.
- **Not reviewed by a human.**

## Audit

- **`GAP-INFRA-CICD-PRACTICE`: addressed.** Lab 5 is verified on Linux. Limitation: publishing through the real workflow has not run on GitHub Actions.
- **`GAP-INFRA-IAC-THIN`: addressed.** Lab 6 is verified on Linux.
- **`GAP-DESIGN-OBSERVABILITY-PLATFORM`: addressed** by the design.
- **Mappings.** The 43 mappings in `audit/competencies/mappings/p7e.json` keep lab work separate from assessment. Lab completion is self-reported and never counts as mastery. The lab mappings now state that the suites were verified on Linux, and that Windows was not.

## Safety and data

- **Compose cleanup.** Cleanup refuses a same-named Compose project started outside the lab. It removes only the volumes that the lab's own containers mounted. It never uses `compose down --volumes`, and it reports a failed cleanup instead of hiding it. Ten fake-runner tests (thirteen cases) check this, including colliding project names and failed discovery.
- **Kubernetes.** Every command goes to the lab's own kubeconfig and the local `kind-sba-lab` context.
- **Docker.** There are no privileged containers and the host Docker socket is never mounted.
- **Data and credentials.** Data and passwords are synthetic. No production credential is used.
- **Owner's machine.** No Docker workload was touched, and no prune or reset was run. The audiobookshelf container was not touched. No local Docker command was run while WSL is on cgroup v1.

## Checks

- **Local `npm run check`:** exit 0. 2212 of 2212 unit tests passed, validation reported 0 errors and 1 warning that predates this part, the audit reported 0 errors, and the build succeeded.
- **Project suites.** `content:projects` reports 0 problems for all seven projects. The six code projects ran in CI's `projects` job on each push since `84a9eb9`, and all passed.
- **Lab safety tests:** 39 of 39 passed locally and in CI.
- **Playwright, run locally in full:** 120 passed, 2 failed and 13 skipped. The skipped tests need the local Supabase stack.
  - **Search smoke test.** It failed because `getByLabel('Kind')` also matched the "Language or tool" filter once `kind` became a tool option. It now selects the combobox by its exact accessible name.
  - **System Design Studio decision test.** The page was still "Loading the content…" at the 5 s heading check while all workers ran. It passed alone and in CI. It is recorded as a timing failure under load and is not retried.
  - **Rerun.** Both tests passed when run again on their own.
- **Supabase stack tests.** The local stack tests were not run in this part; Part 7E changed no database, sync or cloud code.
- **Intermittent problems seen and not fixed:**
  - lab 4 scenario 6 (twice; cause found and fixed; it passed in all four lab 4 runs of the final run, more runs needed);
  - Node not exiting after its last line, twice;
  - the Maven Central rate limit;
  - the Studio decision test timing out under a fully parallel local run.

  All three are open points in the verification page and in `docs/BACKLOG.md`.

## Performance

`npm run perf:startup`, 5 runs per scenario on the same machine. Before: `docs/perf/part7e-before-local.json` (v3.7.0). After: `docs/perf/part7e-after-local.json`. Medians:

| Scenario | Usable before | Usable after | JS before usable | JS in total |
| --- | --- | --- | --- | --- |
| cold, empty | 648 ms | 626 ms | 641 → 665 KiB | 3635 → 3755 KiB |
| cold, with history | 748 ms | 693 ms | 641 → 665 KiB | 3634 → 3740 KiB |
| cold, opening a question | 1250 ms | 1080 ms | 3692 → 3811 KiB | – |
| slow mobile | 6582 ms | 6955 ms | 641 → 665 KiB | 3635 → 3755 KiB |

- **JavaScript size.** The JavaScript loaded before the page is usable grew by 24 KiB (3.7%), and the total by about 120 KiB, from the new content.
- **Slow mobile.** It became usable 374 ms later (5.7%), and opening a question there took 19.7 s instead of 18.3 s.
- **Faster connections.** The other scenarios did not get worse; their differences are within run-to-run variation.
- **What was not added.** No archive or reference preloading was added. The per-item content loading proposal remains for the content-loading maintenance phase, which was not started.

## Unresolved limitations

- **Windows through WSL 2 is not verified.** The update procedure is in `docs/INFRASTRUCTURE_LAB_SETUP.md`. Native Windows containers are not supported, and macOS is not verified.
- **Lab README resource figures.** The README shows the figures measured in run 49402273774. Run 49423425804, which covers that README, measured within 0.3 GiB of them.
- **Reference values.** The reference lab 2 report and lab 7 findings hold the values measured on a GitHub runner, labelled with the run.
- **Real cloud.** Clouds are taught from their documentation, read on 2026-12-14. Nothing runs against a real cloud.

## Owner checks that remain open

From earlier parts, unchanged and not marked passed:
- 8.3 X;
- the 8.3 cross-device check;
- 8.1 B and G, 8e and the fresh-browser check.

## Release

Not created. Merging Part 7E into `main` and any `v3.8.0` release need the owner's approval.
