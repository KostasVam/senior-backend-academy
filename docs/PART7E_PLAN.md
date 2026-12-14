# Part 7E plan: cloud, DevOps and platform engineering

- **Status:** P7E.0 (plan and baseline); building
- **Starting point:** v3.7.0, `DATA_VERSION` 6
- **Brief:** the owner's Part 7E brief
- **Report:** when the part is finished, see [`PART7E_REPORT.md`](PART7E_REPORT.md)

Part 7E turns the Academy's infrastructure teaching from description into practice:
- the learner builds, deploys, breaks, observes and recovers a real service on their own machine;
- the curriculum explains the mechanisms behind each step.

**Constraints:**
- no change to persistence, data version, database, sync, coach context or authorisation;
- no paid cloud, real cloud account or production cluster;
- no execution in the browser, no new Code Lab runtime, no remote shell;
- nothing reported by a learner from a lab becomes mastery evidence.

Completing this part's material is not a certification and is never described as one. No human has reviewed this plan; the judgments in it are the author's (Claude).

## 1. Inventory at the start (v3.7.0)

**Terms.** Each item is recorded at the highest level it reaches:
- *mentioned*: named in passing;
- *taught*: explained in a lesson or primer;
- *assessed*: checked by questions;
- *supplied*: config the Academy ships ready-made;
- *learner-authored*: the learner writes it in a project;
- *validated*: an automated check runs it;
- *deployed*: run on real infrastructure.

| Area | Where it is today | Highest level reached |
| --- | --- | --- |
| Linux processes, signals, files, host tools | lessons `linux-shell-files-and-host-tools`, `os-kernel-signals-and-scheduling`, `processes-threads-and-jvm-memory` | taught, assessed |
| Namespaces and cgroups | concept `container-isolation`; `infrastructure/containers-runtime` (6 questions) | taught (primer), assessed |
| Networking diagnosis (DNS, TCP, TLS) | lessons `network-addressing-and-transport`, `networking-failure-diagnosis-and-tls`, `the-life-of-a-request`; `networking-api/transport-protocols` (28 questions, 8 with log or metric exhibits) | taught, assessed; no evidence reading from real tool output (`GAP-NET-DIAGNOSIS-EVIDENCE`, partial) |
| Dockerfiles and images | concept `container-images`; `infrastructure/containers` (13 questions) | assessed; **no lesson**; no project ships a Dockerfile |
| Docker Compose | `compose.yaml` in `ferry-reservation` and other projects (PostgreSQL only) | **supplied**; the learner never writes one, and this is not credited |
| Kubernetes | `infrastructure/kubernetes` and `kubernetes-operations` (11 questions); incident `k8s-oomkilled` | assessed; **no lesson, no concept, no manifest anywhere** |
| CI/CD | `infrastructure/delivery-pipelines` (6 questions); the Academy's own `.github/workflows/ci.yml` (not learner material) | assessed on paper (`GAP-INFRA-CICD-PRACTICE`, confirmed) |
| GitOps, Helm, Kustomize | none | mentioned at most |
| Cloud networking and identity | `infrastructure/delivery-cloud` (5 questions); lesson `infrastructure-as-code-and-managed-services` | taught (managed services), assessed; no VPC or IAM teaching |
| Infrastructure as code | lesson `infrastructure-as-code-and-managed-services`; concept `infrastructure-as-code` | taught, assessed; no learner-authored or executed IaC (`GAP-INFRA-IAC-THIN`, partial) |
| Observability | `sre/observability` (11 questions); lessons `web-state-configuration-and-logging`, `performance-latency-attribution` | assessed; **no instrumentation lesson**; no metrics, traces or dashboards produced |
| SLOs and alerting | `sre/reliability-targets` (10 questions); lesson `reliability-production-readiness` | assessed, partly taught |
| Backup and restore | lessons `databases-backup-and-pitr`, `databases-failover-and-promotion` | taught, assessed; never executed |
| Observability platform design | none (`GAP-DESIGN-OBSERVABILITY-PLATFORM`, deferred from 7A to here) | none |

**Question counts.** Module `infrastructure` has 42 questions and `sre` has 34. Of these, 32 are not mapped to any registry concept. Only 3 are open-ended, and 12 have log or metric exhibits written by hand rather than captured.

**Competencies** (`audit/competencies/competencies/INFRA.json`). Two have implementation evidence (E) `missing`:
- `C-INFRA-CICD-PIPELINE-DESIGN`;
- `C-INFRA-IAC-ENVIRONMENT-CONSISTENCY`.

`C-INFRA-K8S-WORKLOAD-OPERATION` is assessed only by recognition and reasoning questions.

**Projects.**
- None of the six projects asks the learner to write a Dockerfile, a manifest, a pipeline or Terraform.
- `ferry-reservation` (Spring Boot 4.2, Java 21, PostgreSQL 17.6) has no Dockerfile and no health or metrics endpoint. It is still the best base for the capstone: a realistic service with real correctness invariants.

**Environment of the author's machine.**
- Windows 11 with Docker Desktop 4.95.0, engine 29.8.2, 6 CPUs and 15.6 GiB for the VM.
- At the start, WSL 2.1.5 with kernel 5.15 and cgroup v1. Kubernetes 1.35 and later refuse to start a kubelet on cgroup v1 by default (`failCgroupV1`, KEP-5573), and kind's release notes recommend cgroup v2.
- The owner chose to update WSL rather than run a deprecated override (decision on 2026-12-14).

## 2. Gaps this part addresses

| Gap | Status at start | What 7E does |
| --- | --- | --- |
| `GAP-INFRA-CICD-PRACTICE` | confirmed | The learner writes and repairs a real pipeline, with static and behavioural checks and promotion by digest. The reference also runs as a real GitHub Actions workflow. |
| `GAP-INFRA-IAC-THIN` | partially addressed | The learner writes Terraform, plans, applies, detects drift, imports, and reviews a destructive plan from its JSON, against a local cluster. |
| `GAP-DESIGN-OBSERVABILITY-PLATFORM` | deferred to here | A new Studio design, the 20th. |
| `GAP-NET-DIAGNOSIS-EVIDENCE` | partially addressed | Lab 01 reads real `dig`, `curl` and `ss` output, and questions use captured output. |
| `GAP-INCIDENT-DNS-NETWORK-DIAGNOSIS` | deferred | Considered for an incident only if a reproduction gives distinct value (§6). |

New competencies are added only where nothing existing covers them. The candidates are cloud networking and workload identity; the decision is made in P7E.9.

## 3. Progression

Ten stages, kept in the existing `infrastructure` and `sre` modules. The module list is fixed at 21, and a new module would change the diagnostic and the MCP bundle.

| # | Stage | Teaching | Executable work |
| --- | --- | --- | --- |
| 1 | Linux and networking | the Linux mechanisms behind containers; reading host and network evidence | lab 01 |
| 2 | Docker | images, build cache, runtime, networks, volumes, Compose | lab 02 |
| 3 | Kubernetes fundamentals | reconciliation, workloads, Services, configuration, probes, resources | lab 03 |
| 4 | Advanced Kubernetes | scheduling, failure modes, RBAC, NetworkPolicy, HPA, packaging | lab 04 |
| 5 | CI/CD and GitOps | pipelines, promotion by digest, rollout strategies, GitOps | lab 05 |
| 6 | Cloud architecture | provider-neutral networks, identity and managed services; AWS, GCP and Azure literacy | none (no real cloud); questions and a mapping guide |
| 7 | Infrastructure as code | Terraform state, plans, drift, import, modules | lab 06 |
| 8 | Observability | metrics, traces, logs, SLOs, alerts, dashboards | lab 07 |
| 9 | Security, reliability, cost | secrets, backup and restore, FinOps | inside labs 02 to 08 |
| 10 | Capstone | the ferry service deployed, observed, broken and restored | lab 08 |

A learner can start at any stage whose prerequisites they have. The labs ship a complete ferry application, so the infrastructure track does not require finishing the ferry project first.

## 4. Lab design

**One new project, `cloud-platform-lab`.** It uses the existing project contract unchanged:
- stages with acceptance criteria;
- starter, reference and incorrect variants;
- a deterministic archive;
- `verification.json`;
- a workspace that records stage progress, self-reported.

Each stage is one lab directory, independently useful. Runner `pytest`: the tests drive `docker`, `kind`, `kubectl`, `terraform`, `helm`, `actionlint` and `promtool`, and assert on **observed behaviour**, for example:
- a request reaches the right Pod;
- data survives recreation;
- an alert fires;

never on the presence of YAML fields.

**`ferry-reservation` is unchanged:** its id, `rev`, stages, artifacts and learner workspaces stay as they are. It gains one link to the capstone.

**Shared tooling changes:**
- the archive allowlist gains `.tf`, `.hcl` and `.dockerignore`. State files, `.terraform/` and variable files with values stay excluded;
- the project language list gains `infrastructure` and the domain list `platform`;
- an incorrect variant runs only the lab modules of the tests meant to reject it (a whole module, because later tests depend on state earlier ones set up); those tests must fail. One broken artifact does not rerun every lab.

**Tools.** `projects/cloud-platform-lab/reference/tools.py` (shipped in the lab archive) downloads pinned versions into `.tools/bin`, which is gitignored, and checks each file against the SHA-256 published by its project:

| Tool | Version |
| --- | --- |
| kind | v0.33.0 |
| kubectl | v1.37.4 |
| Terraform | 1.17.3 |
| Helm | v4.3.3 |
| actionlint | v1.7.12 |
| promtool | v3.17.0 |

These were read from the official release pages on 2026-12-14. Docker is not managed by the script. Container images are pinned by tag and digest in each lab.

**Platforms.**
- Verified on Windows 11 with Docker Desktop on WSL 2 (cgroup v2 after the update), and on Linux in GitHub Actions (`ubuntu-latest`).
- macOS is **not verified**, and the setup guide says so.

**Resources.**
- One kind cluster with a single node, named `sba-lab`.
- Each lab states its expected CPU, memory, disk and network use, measured in P7E.0 and in each package. Target: under 4 GiB of memory and 10 GiB of disk at the peak (the observability stack).

## 5. Safety boundaries

These are enforced by the lab code itself, and unit-tested where possible:
- **Cluster.** Every Kubernetes operation goes through the lab's own kubeconfig (`.tools/state/sba-lab.kubeconfig`), which must hold exactly the context `kind-sba-lab` with its API server on loopback. `~/.kube/config` is never read or written, so no other context is switched, edited or deleted.
- **Names.** Each lab uses its own namespace and Compose project name (`sba-…`). Resources are labelled, and cleanup deletes only by exact name or label. No prune, no `--all` and no broad deletes.
- **Ports.** Published ports bind to `127.0.0.1`.
- **Containers.** No privileged containers, no host Docker socket inside any workload, no host-path mounts outside the lab directory.
- **Data and secrets.** Synthetic data only. Secrets are generated locally per run, never real credentials, and never written into archives.
- **Clouds.** No cloud provider is contacted. Terraform uses the Kubernetes provider against the local cluster, and local state only.
- **The owner's machine.** Existing Docker containers, images, volumes and clusters are never touched. The owner's running container is outside every lab.

`docs/INFRASTRUCTURE_LAB_SAFETY.md` states these rules for learners.

## 6. Design and incidents

- **The design.** `design-observability-platform`, with the full Studio contract and the 7A review routine: capacity recomputation, compatibility fixture, concept linkage.
- **Incidents.** Up to three new ones, so at most 19 in total, each only if a reproduction in the lab shows competing hypotheses that the troubleshooting lab does not already teach. Candidates: a rollout or readiness stall, Service or DNS networking, and scheduling or resource exhaustion. Each decision is recorded with its evidence. `k8s-oomkilled` is reused, not duplicated.

## 7. Evidence

- **Labs are self-reported practice.** Their `verify` output is shown to the learner; the app neither receives nor trusts it, and no mastery comes from it.
- **Mastery comes only from independent answers.** About 40 new questions, most of them not multiple choice: diagnosis from real captured output, configuration critique, plan review and transfer.
- **Coverage labels.** The coverage documents distinguish:
  - taught;
  - practised (lab available);
  - lab-verified (the reference passes in CI);
  - independently assessed (questions);
  - self-assessed.

## 8. Verification

- **The lab suite.** The reference must pass, the starter must fail and each incorrect variant must be rejected by its named tests. This is recorded in `verification.json` with tool versions, platform, durations and resource use.
- **CI.**
  - A separate `infra` job runs the lab suite on `ubuntu-latest` when the lab or shared tooling changes, and on tags.
  - The existing six project suites are not weakened.
  - When Docker or kind is unavailable, the run reports the lab as **unverified**, never as passed or skipped silently.
- **Compatibility.**
  - A fixture freezes every existing project and stage id.
  - The design compatibility fixture stays as it is.
  - `DATA_VERSION` stays 6.
- **Regression.** The full checklist in the brief (§33). Every skipped, failed or unexecuted check is recorded in the report.
- **Review.** A second model reviews against fetched primary documentation: man7.org, Docker, Kubernetes, Helm, Terraform, GitHub Actions, Jenkins, OpenTelemetry, Prometheus, Grafana, AWS, GCP and Azure. This is never described as human or expert review.

## 9. Packages

| Package | Content |
| --- | --- |
| P7E.0 | v3.7.0 release, guide v4 deploy check, environment, tools, cluster spike, baseline, this plan |
| P7E.1 | Linux, networking and Docker: lessons, labs 01 and 02 |
| P7E.2 | Kubernetes fundamentals: lessons, lab 03 |
| P7E.3 | advanced Kubernetes and troubleshooting: lessons, lab 04 |
| P7E.4 | CI/CD, promotion, Helm and GitOps: lessons, lab 05, the real workflow run |
| P7E.5 | cloud architecture, provider literacy and Terraform: lessons, lab 06 |
| P7E.6 | observability: lessons, lab 07 |
| P7E.7 | observability platform design; incidents, if earned |
| P7E.8 | capstone, lab 08: the ferry service end to end, with backup, restore and correctness checks |
| P7E.9 | specialization `cloud-platform-engineering`, paths, concepts, questions, audit, coach integration |
| P7E.10 | regression, performance, documentation, release proposal (v3.8.0) |

Every commit builds and passes on its own. The foundational labs come before the capstone. If an environment cannot run reliably within the resources available, the lab is reduced, and it is never claimed as verified.
