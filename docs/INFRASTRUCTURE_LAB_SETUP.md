# Infrastructure lab setup

How to prepare a machine for the Cloud and Platform lab (`projects/cloud-platform-lab/`), whether you are a learner with the downloaded archive or a maintainer verifying the lab. Safety rules are in `INFRASTRUCTURE_LAB_SAFETY.md`; how the lab is verified is in `INFRASTRUCTURE_LAB_VERIFICATION.md`.

## 1. Requirements

| | Minimum | Notes |
| --- | --- | --- |
| Python | 3.11 | The checks are pytest; the helpers are plain Python with no shell scripts. |
| Docker | Docker Desktop with the WSL 2 backend (Windows), or Docker Engine (Linux), with Compose v2 | macOS with Docker Desktop is **not verified**. |
| Docker resources | 4 CPUs, 6 GB of memory | Set in Docker Desktop, Settings, Resources. |
| Disk | 15 GB free | Images for all eight labs, the kind node image and Maven dependencies. |
| cgroups | version 2 | Kubernetes 1.35 and later refuse to start on cgroup v1. |
| Network | for the first run of each lab | Images, tools and Maven dependencies are downloaded once. |

Nothing needs administrator rights, and no cloud account is used.

### cgroup v2 on Windows

```
docker info --format '{{.CgroupVersion}}'
```

It must print `2`. Older WSL kernels (for example WSL 2.1.5 with kernel 5.15) use cgroup v1, and the kind node then never becomes ready. To update:

1. Run `wsl --update` in a terminal.
2. Run `wsl --shutdown`.
3. Start Docker Desktop again, and check again.

## 2. Tools

```
python -m pip install -r requirements-dev.txt
python tools.py install
python tools.py versions
```

`tools.py` downloads, into `.tools/bin` inside the lab folder, these pinned versions, each checked against the SHA-256 published by its project:

| Tool | Version | Used by |
| --- | --- | --- |
| kind | 0.33.0 (node image `kindest/node:v1.37.0`, pinned by digest) | labs 3 to 6 and 8 |
| kubectl | 1.37.4 | labs 3 to 6 and 8 |
| Terraform | 1.17.3, with the `hashicorp/kubernetes` provider 3.6.0 (lock file included) | lab 6 |
| Helm | 4.3.3 | lab 5 |
| actionlint | 1.7.12 | lab 5 |
| promtool | 3.17.0 | lab 7 |

Docker is not managed: use your own. The tools are not put on `PATH`; the lab calls them by their full path, and so can you (`.tools/bin/kubectl`).

The maintainer's checkout keeps the tools in a gitignored `.tools/` at the repository root; CI installs them into the runner's temporary folder with `python projects/cloud-platform-lab/reference/tools.py --into "$RUNNER_TEMP/lab-tools" install` and passes their location as `SBA_LAB_TOOLS`.

## 3. Checks before the first lab

```
python tools.py versions
docker version
python -m pytest tests
```

The versions must match the table, `docker version` must show a running server, and the safety tests must pass.

## 4. Running a lab

| Command | What it does |
| --- | --- |
| `python lab.py cluster up` | Creates the kind cluster `sba-lab` (labs 3 to 6 and 8). Idempotent. |
| `python lab.py cluster kubeconfig` | Prints the path of the lab's kubeconfig. |
| `python lab.py verify <lab>` | Runs one lab's checks, for example `verify containers`. |
| `python lab.py down <lab>` | Removes that lab's containers, images, volumes and namespaces by name and label. |
| `python lab.py cluster down` | Deletes the cluster `sba-lab`. |

`<lab>` is the directory name without its number (`linux-network`, `containers`, `kubernetes`, `kubernetes-troubleshooting`, `cicd`, `terraform`, `observability`, `ferry-production`).

To use `kubectl` yourself, point it at the lab file, never at your own configuration:
- PowerShell: `$env:KUBECONFIG = ".tools/state/sba-lab.kubeconfig"`;
- bash: `export KUBECONFIG=.tools/state/sba-lab.kubeconfig`.

## 5. Resources

Measured figures per lab are in the lab archive's `README.md` and in `INFRASTRUCTURE_LAB_VERIFICATION.md`, with the machine they were measured on. Yours will differ.

## 6. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| The kind node never becomes ready; the kubelet log mentions cgroup v1 | Update WSL (section 1). |
| "refusing to run: the kubeconfig holds another context" | The lab only uses its own kubeconfig. Do not copy other contexts into it. |
| A port is already in use | Another lab is still running: `python lab.py down <lab>`. Published ports are chosen by Docker on 127.0.0.1. |
| Image pulls fail | The first run downloads every pinned image; check the network and free disk, then run again. |
| The autoscaler never scales (lab 4) | metrics-server needs about a minute before `kubectl top pods` shows numbers. |
| Lab 7 alerts never fire | Prometheus evaluates every 5 s and each alert waits for its `for:` duration; read the rule state on the Prometheus page at its 127.0.0.1 port. |
| `docker compose` is not found | Compose v2 is needed (`docker compose`, not `docker-compose`). |
