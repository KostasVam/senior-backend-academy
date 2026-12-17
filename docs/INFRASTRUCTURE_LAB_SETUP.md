# Infrastructure lab setup

How to prepare a machine for the Cloud and Platform lab (`projects/cloud-platform-lab/`), whether you are a learner with the downloaded archive or a maintainer verifying the lab. Safety rules are in `INFRASTRUCTURE_LAB_SAFETY.md`; how the lab is verified is in `INFRASTRUCTURE_LAB_VERIFICATION.md`.

## 1. Requirements

| | Minimum | Notes |
| --- | --- | --- |
| Python | 3.11 | The checks are pytest; the helpers are plain Python with no shell scripts. |
| Docker | Docker Desktop with the WSL 2 backend (Windows), or Docker Engine (Linux), with Compose v2 | macOS with Docker Desktop is **not verified**. |
| Docker resources | 4 CPUs, 6 GB of memory | Set in Docker Desktop, Settings, Resources. |
| Disk | 15 GB free | Images for all eight labs, the kind node image and Maven dependencies. |
| cgroups | version 2 | Labs 3 to 6 and 8: Kubernetes 1.35 and later refuse to start on cgroup v1 (below). |
| Network | for the first run of each lab | Images, tools and Maven dependencies are downloaded once. |

Nothing needs administrator rights, and no cloud account is used.

### Which Windows setup this means

The labs run on **Windows through WSL 2**: the Python checks run as ordinary Windows programs (`python.exe`, `docker.exe`, `kind.exe`), and every container, including the kind node, runs in Docker Desktop's Linux VM on the WSL 2 backend.
- **Native Windows containers** (Docker Desktop's "Windows containers" mode) are not supported: every image is a Linux image.
- Running the checks **inside a WSL distribution** (Ubuntu, for example) is a Linux setup, covered by the Linux path, not by the Windows one.
- Verification on Linux (CI) does not show that the Windows path works; `INFRASTRUCTURE_LAB_VERIFICATION.md` records each platform separately.

### Which `docker` command runs

The labs, and kind, run whatever `docker` comes first on `PATH`. Use **Docker Desktop's own CLI** (`C:\Program Files\Docker\Docker\resources\bin\docker.exe`, installed with Docker Desktop and the same version as its engine).

A Docker CLI installed by Chocolatey (`choco install docker-cli`) puts a shim, `C:\ProgramData\chocolatey\bin\docker.exe`, ahead of it on `PATH`. The shim starts the real `docker.exe` as a child process. When kind creates the cluster, it follows the node's log with `docker logs -f` and stops that command when the node is up; with the shim it stops only the shim, and the real `docker logs -f` keeps running until the cluster is deleted. In the maintainer's Windows run this held the folder the lab ran in, so that folder could not be deleted (`EPERM`) until `python lab.py cluster down`.

Check with `where docker`: Docker Desktop's path should come first. To change it for one PowerShell session only: `$env:PATH = "C:\Program Files\Docker\Docker\resources\bin;" + $env:PATH`. Changing the system `PATH` or removing the Chocolatey package is your choice; the lab does not need either.

### cgroup v2: why it is required

- Kubernetes 1.35 and later: the kubelet setting `failCgroupV1` defaults to `true`, so "the kubelet does not start on a cgroup v1 node by default" ([kubernetes.io, About cgroup v2](https://kubernetes.io/docs/concepts/architecture/cgroups/); [kubelet configuration reference](https://kubernetes.io/docs/reference/config-api/kubelet-config.v1beta1/)). The lab's node image runs Kubernetes 1.37.
- kind v0.31.0 said node images at 1.35 and later drop cgroup v1 support, and recommended migrating to cgroup v2; kind v0.32.0 prints a warning when it detects cgroup v1 ([kind releases](https://github.com/kubernetes-sigs/kind/releases)).
- WSL: release 2.5.1 (a pre-release, March 2025) lists "Remove cgroupv1 support"; later 2.5.x releases are stable ([microsoft/WSL releases](https://github.com/microsoft/WSL/releases)). WSL 2.1.5 with kernel 5.15 still boots with cgroup v1 unless told otherwise.
- Docker Desktop requires at least WSL 2.1.5, and 4.42.0 fixed a start failure on WSL 2.5.7 ([Docker Desktop release notes](https://docs.docker.com/desktop/release-notes/)).

Labs 1, 2 and 7 use Docker Compose only and do not need Kubernetes; labs 3 to 6 and 8 need the kind cluster and therefore cgroup v2.

### Checking

```
wsl --version
docker info --format '{{.CgroupVersion}}'
```

`docker info` must print `2`. A WSL version of 2.1.x with a 5.15 kernel usually means cgroup v1.

### Updating WSL safely

These steps change only the WSL package. They do not touch your distributions' files, Docker's images, containers or volumes. **They do stop every running distribution and every running container** until Docker Desktop starts again; containers with a restart policy come back when it does.

1. **Note what is running**, so you can check it afterwards: `docker ps --format "{{.Names}} {{.Status}}"`. If a container holds data you cannot lose, back it up first in the way that service recommends.
2. **Quit Docker Desktop** from its tray menu.
3. **Update WSL:** `wsl --update` (from the Microsoft Store). If the Store is blocked, `wsl --update --web-download` downloads the same release from GitHub. Do not use `--pre-release`.
4. **Stop the WSL VM** so the new kernel is used: `wsl --shutdown`. This "immediately terminates all running distributions and the WSL 2 lightweight utility virtual machine" ([WSL basic commands](https://learn.microsoft.com/en-us/windows/wsl/basic-commands)).
5. **Start Docker Desktop** and wait until it reports that the engine is running.
6. **Check:** `wsl --version` shows 2.5 or later, `docker info --format '{{.CgroupVersion}}'` prints `2`, and the containers from step 1 are running again.

Never use, for this: `wsl --unregister` (it deletes a distribution and all its data), Docker Desktop's "Reset to factory defaults" or "Clean / Purge data", or `docker system prune`. None of them is needed.

**If something goes wrong:** run `wsl --shutdown` again and restart Docker Desktop. Older WSL release packages are published on the [microsoft/WSL releases page](https://github.com/microsoft/WSL/releases) if a rollback is ever needed.

**An alternative without updating WSL:** Docker Desktop documents enabling cgroup v2 on WSL 2 by adding `kernelCommandLine = systemd.unified_cgroup_hierarchy=1 cgroup_no_v1=all` to the `[wsl2]` section of `%USERPROFILE%\.wslconfig`, followed by `wsl --shutdown` (release notes for 4.16 and 4.17). The setting applies to every distribution on the machine. Updating WSL is the simpler option; the lab is verified only after one of the two.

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

Measured figures per lab, from a GitHub Actions Linux runner (4 CPUs, 16 GB), are in `INFRASTRUCTURE_LAB_VERIFICATION.md`: the peak rise in used memory was 0.6 to 1.7 GiB and the disk taken by images and the cluster 0.3 to 6.4 GiB, depending on the lab. These fit within the 4 CPUs, 6 GB of memory and 15 GB of disk in section 1 (a lab's images stay until `python lab.py down <lab>`, so keeping several labs' images adds up). Docker Desktop's VM needs memory of its own. On the maintainer's Windows machine (Docker Desktop on WSL 2) the Docker VM's used memory rose by 0.1 to 1.4 GiB per lab; the disk figures there are smaller because most images were already present. Yours will differ.

## 6. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| The kind node never becomes ready; the kubelet log mentions cgroup v1 | Update WSL (section 1). |
| Windows: a lab folder cannot be deleted (`EPERM`, "Device or resource busy") while the cluster exists, and `docker logs -f sba-lab-control-plane` is still running | A Chocolatey `docker` shim comes first on `PATH` (section 1, "Which `docker` command runs"). `python lab.py cluster down` ends it. |
| Windows: lab 2's image sizes differ from a Linux machine's | Docker Desktop's default `overlay2` store reports the uncompressed image size in `docker image inspect`; a containerd image store reported much smaller figures on the Linux CI runner. Record what your own machine reports: the check compares your report with your own image. |
| "refusing to run: the kubeconfig holds another context" | The lab only uses its own kubeconfig. Do not copy other contexts into it. |
| A port is already in use | Another lab is still running: `python lab.py down <lab>`. Published ports are chosen by Docker on 127.0.0.1. |
| Image pulls fail | The first run downloads every pinned image; check the network and free disk, then run again. |
| The autoscaler never scales (lab 4) | metrics-server needs about a minute before `kubectl top pods` shows numbers. |
| Lab 7 alerts never fire | Prometheus evaluates every 5 s and each alert waits for its `for:` duration; read the rule state on the Prometheus page at its 127.0.0.1 port. |
| `docker compose` is not found | Compose v2 is needed (`docker compose`, not `docker-compose`). |
