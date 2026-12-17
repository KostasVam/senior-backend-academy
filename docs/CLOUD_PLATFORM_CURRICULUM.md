# Cloud and platform engineering curriculum (Part 7E)

This guide covers the material Part 7E added to the `infrastructure` and `sre` modules, and how it fits together. The specialization `cloud-platform-engineering` puts it in order. It is study material, not a certification: finishing it does not certify anyone.

## What there is

| Kind | Count | Where |
| --- | --- | --- |
| Lessons | 14 | `src/content/lessons/` (listed below) |
| Questions | 52 | `infra-containers-020`–`029`, `infra-kubernetes-013`–`028`, `infra-delivery-012`–`028`, `sre-observability-012`–`020`, `sre-targets-011`–`014` |
| Concepts | 12 new, 2 extended | `kubernetes.ts`, `cloud-delivery.ts`, `observability.ts`; `container-images` and `container-isolation` extended; three existing concepts gained question mappings |
| Design | 1 | `design-observability-platform`, the 20th |
| Labs | 8 | project `cloud-platform-lab` (`projects/cloud-platform-lab/`) |
| Specialization | 1 | `cloud-platform-engineering`, 8 stages, capstone `cloud-platform-lab` |
| Glossary terms | 18 | HPA, PDB, QoS class, CNI, CRI, EndpointSlice, IaC, GitOps, IAM, VPC, OTel, OTLP, RED, USE, burn rate, error budget, cardinality, traceparent |

About three quarters of the questions are not multiple choice: line selection on real configuration, numeric estimates, ordering, matching, fill-in configuration and open answers graded against rubrics.

## Stages

| Stage | Lessons | Lab | Executed in the lab | Taught, not executed |
| --- | --- | --- | --- | --- |
| Linux mechanisms and containers | containers from Linux mechanisms; image engineering; networking, storage and Compose | 1 network, 2 containers | DNS, refused and slow connections told apart; a multi-stage image, non-root, signals, health, persistent data | rootless runtimes; image signing |
| Kubernetes fundamentals | declarative reconciliation; workloads, Services and configuration | 3 kubernetes | Services, StatefulSet with a volume, probes, scaling, rollout | multi-node scheduling |
| Kubernetes failures, isolation and scaling | scheduling, resources and failures; access, isolation and packaging | 4 troubleshooting | six repaired failures, a NetworkPolicy deny, an HPA scale-up, RBAC `can-i` | Ingress and Gateway API; service meshes |
| Pipelines, promotion and releases | CI/CD pipelines and promotion; GitOps and release management | 5 pipeline | a workflow checked by actionlint and policy tests, its steps run locally against a registry, a Helm rollback | Argo CD and Flux live; Jenkins (a comparison only) |
| Cloud architecture and provider literacy | cloud architecture fundamentals; provider literacy | none | nothing: no cloud account is used | everything; prices are illustrative and labelled |
| Infrastructure as code | Terraform in practice | 6 terraform | a module against the lab cluster, a blocked replacement, drift, import, plan review from JSON | remote state backends; cloud providers |
| Observability, SLOs and alerting | instrumentation; SLOs, burn-rate alerts and dashboards | 7 observability | metrics, traces and logs from two services; rules tested by promtool and live firing; injected latency | multi-tenant storage (in the design only) |
| Production readiness and recovery | earlier lessons on backup, restore and readiness | 8 capstone | disruption budget, backup, restore after losing the volume, correctness check, reconciliation | high availability; multi-zone storage |

Each lab's README lists its tasks, its checks and its expected CPU, memory, disk and network use. `docs/INFRASTRUCTURE_LAB_SETUP.md` covers installation, `docs/INFRASTRUCTURE_LAB_SAFETY.md` the rules the labs enforce, and `docs/INFRASTRUCTURE_LAB_VERIFICATION.md` what has been verified and how.

## Evidence

- **Labs are self-reported practice.** The Academy does not see or run the learner's lab. Marking a stage done records progress, never mastery.
- **Mastery comes from answers.** It comes from the questions, the design rubrics and the existing diagnostic, as everywhere else in the Academy.
- **Supplied infrastructure is not learner work.** A lab ships Compose files, manifests or a stack the learner did not write, so those are not evidence that the learner can author them. Only the files the learner writes or repairs are checked.

## Using it

1. Take the diagnostic or start from the specialization page. A learner with no container background starts at stage 1; one who runs services on Kubernetes can start at stage 4 or 5.
2. For each stage, read the lessons, answer the stage's questions, then do the lab. The questions do not depend on the lab.
3. The cloud stage has no lab. It is read and answered, and it never asks for a cloud account.
4. The capstone uses a complete ferry service shipped with the lab. Building the `ferry-reservation` project first is optional.

## Limits

- **One local node.** A single-node kind cluster teaches Kubernetes mechanisms. It does not teach high availability, real load balancers, cloud identity or multi-zone storage, and the lab never presents it as production.
- **No real cloud.** AWS, Google Cloud and Azure are taught from their documentation, read on 2026-12-14. Provider features and prices change; the versions notes on each item give dates.
- **Platforms.** The labs target Windows 11 with Docker Desktop (WSL 2, cgroup v2) and Linux. All eight are verified on Linux (GitHub Actions, run 49423425804) and on Windows through WSL 2 by the maintainer, where lab 2's reference report does not match Docker Desktop's image sizes (`docs/INFRASTRUCTURE_LAB_VERIFICATION.md`). Native Windows containers are not supported, and macOS is not verified.
- **Review.** All content had two rounds of second-model review against fetched primary documentation: the second re-checked each correction of the first at its source. There has been no human expert review.
- **Evidence.** Lab completion is reported by the learner and never counts as mastery; the questions, diagnosis items and design rubrics do.
