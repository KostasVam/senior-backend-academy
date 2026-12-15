# Cloud and Platform lab (Senior Backend Academy)

Eight labs that take one real service, the ferry reservation API, from a process on your machine to a deployed, observed, broken and restored workload:
- containers;
- a local Kubernetes cluster;
- a pipeline;
- Terraform;
- metrics, traces and logs.

Everything runs on your own machine, with synthetic data. **Nothing here is a certification.** A lab that passes shows that your files did what the checks look for on your machine, and nothing more.

| Lab | Directory | You write or repair | Needs |
| --- | --- | --- | --- |
| 1 | `labs/01-linux-network` | a diagnosis from real `dig`, `curl`, `ss` and `ps` output, and a fixed Compose network | Docker |
| 2 | `labs/02-containers` | a multi-stage Dockerfile, a `.dockerignore`, Compose with PostgreSQL and a secret | Docker |
| 3 | `labs/03-kubernetes` | manifests: Deployment, StatefulSet, Service, Secret, probes, resources | Docker, kind, kubectl |
| 4 | `labs/04-kubernetes-troubleshooting` | six broken workloads, a NetworkPolicy, an autoscaler, RBAC | Docker, kind, kubectl |
| 5 | `labs/05-cicd` | a GitHub Actions pipeline that promotes an image by digest; a Helm chart | Docker, actionlint, helm |
| 6 | `labs/06-terraform` | a Terraform module, a reviewed plan, drift and import | kind, terraform |
| 7 | `labs/07-observability` | alert and recording rules, a dashboard, a cardinality fix | Docker, promtool |
| 8 | `labs/08-ferry-production` | the capstone: deploy, observe, break, back up and restore | all of the above |

Each lab stands on its own; labs 3 and 4 share the cluster. The service in `app/` is the completed ferry application (the Academy's ferry project, reference 1.0.0, without its tests) plus health and metrics endpoints, so you do not need to finish the ferry project first.

## Setup

**What you need:**
- Python 3.11 or newer;
- Docker:
  - Docker Desktop on Windows (WSL 2 backend), or Docker Engine on Linux;
  - with at least 4 CPUs and 6 GB of memory for the Docker VM;
  - Compose v2;
- 15 GB of free disk for images.

Two checks before you start:
- **Windows:** Docker Desktop must use cgroup v2. `docker info --format '{{.CgroupVersion}}'` prints `2` on a current WSL. If it prints `1`, run `wsl --update` and then `wsl --shutdown`, and start Docker Desktop again. Kubernetes 1.35 and later do not start on cgroup v1.
- **macOS:** not verified. The labs may work with Docker Desktop for Mac, but nobody has run them there.

```
python -m pip install -r requirements-dev.txt
python tools.py install
python tools.py versions
```

`tools.py` downloads pinned versions of kind, kubectl, Terraform, Helm, actionlint and promtool into `.tools/bin` in this folder. It checks each download against the SHA-256 that the tool's project publishes. Nothing is installed system-wide and your PATH is not changed. `docker` is not managed: use your own.

Run a lab's checks with `python lab.py verify containers`, where the name is the directory without its number. Clean up after a lab with `python lab.py down containers`.

## Safety

The labs are built so that they cannot touch anything that is not theirs:
- **Kubernetes:**
  - Every Kubernetes command goes to the lab's own cluster, `sba-lab`, through its own kubeconfig file in `.tools/state/`.
  - `~/.kube/config` is never read or written.
  - Before each command the lab checks that the file holds only the context `kind-sba-lab` and that its API server is on 127.0.0.1. It refuses to run otherwise.
- **Names and cleanup:**
  - Compose projects, networks, volumes, images and namespaces are all named `sba-…` and labelled.
  - Cleanup removes them by exact name or label.
  - Nothing runs `docker system prune`, `--all` or a cleanup by pattern. Your other containers, images and volumes are never touched.
- **Exposure:** published ports bind to 127.0.0.1.
- **Containers:** no privileged containers, and no container gets the Docker socket.
- **Data and secrets:**
  - Data is synthetic.
  - Passwords are generated per run into `secrets/` folders that are never committed.
  - Real credentials are never used and must not be added.
- **Clouds:** no cloud account is used or needed. Terraform manages the local cluster only.

`tests/test_lab_safety.py` checks these rules without Docker: `python -m pytest tests`.

## Resources

Measured on a GitHub Actions Linux runner (4 CPUs, 16 GB, Docker 29.4.2) in run 49402273774, each lab starting from no images: the rise in used memory and disk while the lab's checks ran, and the time pytest reported for one run of the lab's checks against a correct solution. Windows with Docker Desktop has not been measured yet. Your figures will differ: Docker Desktop's VM adds its own memory, and a second run reuses the downloaded images.

| Lab | Memory rise, peak | Disk (images, cluster) | Network on the first run | One run of the checks |
| --- | --- | --- | --- | --- |
| 1 | 0.6 GiB | 0.3 GiB | toolbox image | under 1 minute |
| 2 | 0.7 GiB | 3.6 GiB | Maven dependencies, JDK and PostgreSQL images | about 2 minutes |
| 3 | 1.4 GiB | 6.4 GiB | kind node image and the lab's images | about 3.5 minutes |
| 4 | 1.7 GiB | 3.3 GiB | kind node image, metrics-server, small images | about 5.5 minutes |
| 5 | 1.1 GiB | 3.0 GiB | kind node image, registry and Python images | about 2 minutes |
| 6 | 0.9 GiB | 2.5 GiB | kind node image, Terraform providers | under 1.5 minutes |
| 7 | 0.9 GiB | 3.2 GiB | Prometheus, Grafana, Collector, Jaeger and toxiproxy images | about 5 minutes |
| 8 | 1.5 GiB | 6.4 GiB | kind node image and the ferry images | about 3 minutes |

## What this lab is not

- **A single-node kind cluster is not production.** It has no high availability, no real load balancer or ingress, no cloud identity, no multi-zone storage and no real network separation from your machine.
- **Self-reported.** The Academy does not see your results. Completing a lab records nothing as mastery; the Academy's questions do that.
