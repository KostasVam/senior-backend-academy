# Infrastructure lab safety

The Cloud and Platform lab (`projects/cloud-platform-lab/`) runs Docker containers, a local Kubernetes cluster and Terraform on the learner's own machine. Those tools can also reach things that are not the lab's: other containers, other clusters, cloud accounts. This document records the boundaries the lab keeps, how each is enforced in code, and what is tested.

The same rules apply to the Academy's own CI (`.github/workflows/ci.yml`, job `infra`) and to the maintainer's verification runs.

## 1. Rules

| Rule | Why |
| --- | --- |
| Synthetic data only | Nothing personal or real reaches a lab container, log, trace or archive. |
| Lab-owned names: `sba-…` for Compose projects, containers, networks, volumes and namespaces; `sba-lab/<lab>-…` for images; `academy.lab=<lab>` labels | Cleanup can select exactly what the lab created. |
| One cluster, `sba-lab`, reached only through its own kubeconfig | No command can reach another cluster or change the user's current context. |
| Published ports bind to 127.0.0.1 | Lab services are not reachable from the network. |
| No privileged containers; no Docker socket in any container | A lab workload cannot control the host's Docker daemon or its other containers. |
| Passwords generated per run, mounted as files | No secret is committed, baked into an image, or set as an environment variable. |
| Cleanup by exact name or label | Never `docker system prune`, `--all`, or a delete by pattern that could match the user's own resources. |
| Bounded resources | Every workload has requests and limits; images and tools are pinned by digest or version and SHA-256. |
| No cloud account | Terraform's only provider is `hashicorp/kubernetes` against the local cluster. No AWS, GCP or Azure credentials are read, needed or accepted. |

## 2. How each rule is enforced

**The cluster guard** (`labkit/cluster.py`, `guard()`). Before any `kubectl`, `helm` or `terraform` command, the lab:
1. reads its own kubeconfig, `.tools/state/sba-lab.kubeconfig` (never `~/.kube/config`);
2. refuses unless that file holds exactly one context, `kind-sba-lab`;
3. refuses unless the context's API server is on 127.0.0.1, `localhost` or `::1`;
4. passes `--kubeconfig` and `--context` explicitly on every `kubectl` call, and sets `KUBECONFIG` to the lab file (and nothing else) for Helm and Terraform.

The kind cluster is created from a configuration that binds its API server to 127.0.0.1 and pins the node image by digest. `cluster down` deletes the cluster by its exact name and removes the lab kubeconfig.

**Terraform** (lab 6) has a second guard in the configuration itself: a variable validation refuses any `kube_context` other than `kind-sba-lab`. The check `test_the_configuration_refuses_another_cluster` proves the refusal.

**Docker names** (`labkit/docker.py`). Compose projects and containers must match `^sba-[a-z0-9-]{1,40}$`; images must match `sba-lab/…` (optionally prefixed by a loopback registry). Functions that remove a container or image refuse any other name.

**Cleanup** (`labkit/cleanup.py`, `python lab.py down <lab>`) removes, for one lab:
- its Compose project, with `docker compose -p sba-<lab> down` (and its named volumes);
- containers labelled `academy.lab=<lab>` whose names start with `sba-`;
- images whose local name starts with `sba-lab/<lab>`;
- namespaces labelled `academy.lab=<lab>`;
- cluster roles and cluster role bindings labelled `academy.lab=<lab>` whose names start with `sba-`.

Nothing else is listed for deletion. The cluster itself is removed only by `python lab.py cluster down`.

**Kubernetes namespaces** (`labkit/k8s.py`). Each check creates its namespace `sba-<lab>[-suffix]` with the label `academy.lab=<lab>`, and deletes it by exact name. A namespace without the label is never deleted, even if its name starts with `sba-`.

**Secrets.** Lab passwords are generated into a `secrets/` folder in the lab at run time. Archives built from the lab refuse `secrets/`, `.terraform/`, `.tools/`, Terraform state (`*.tfstate`, `*.tfstate.backup`), saved plans (`*.tfplan`) and kubeconfig files (`build/archive.ts`). Non-secret environment variables files (`envs/*.tfvars`) are allowed; secrets reach Terraform only through `TF_VAR_` environment variables.

**Tools** (`tools.py`). kind, kubectl, Terraform, Helm, actionlint and promtool are downloaded at pinned versions into `.tools/bin` inside the lab folder and checked against the SHA-256 their projects publish. Nothing is installed system-wide and `PATH` is not changed.

## 3. What is tested

`projects/cloud-platform-lab/reference/tests/test_lab_safety.py` runs without Docker, with a fake command runner, in the CI `check` job and in every project verification:

| Test | What it proves |
| --- | --- |
| `test_guard_accepts_only_the_local_lab_context` | The guard accepts the lab kubeconfig. |
| `test_guard_refuses_a_remote_api_server` | A server that is not on loopback is refused. |
| `test_guard_refuses_a_kubeconfig_with_other_contexts` | A kubeconfig with any other context is refused. |
| `test_kubectl_always_names_the_lab_kubeconfig_and_context` | Every kubectl call passes the lab file and context explicitly. |
| `test_only_sba_namespaces_can_be_deleted` | Deleting any other namespace is refused. |
| `test_an_unlabelled_sba_namespace_is_not_deleted` | A namespace named `sba-…` without the lab label survives cleanup. |
| `test_a_labelled_lab_namespace_is_deleted_by_exact_name` | Cleanup deletes the lab's namespace by its exact name. |
| `test_cluster_down_deletes_only_the_lab_cluster` | `cluster down` names only `sba-lab`. |
| `test_compose_projects_must_be_lab_owned` | Compose refuses a project not named `sba-…`. |
| `test_compose_down_is_scoped_to_its_project` | `compose down` always passes its own project name. |
| `test_only_lab_images_are_removed` | Image removal refuses anything outside `sba-lab/…`. |
| `test_no_lab_code_uses_broad_cleanup_commands` | No Python, YAML or Terraform file of the lab contains a prune command, `--all-namespaces`, `delete all`, a Docker socket path or `privileged: true`. |

## 4. Owner workloads

The maintainer's machine runs at least one unrelated container. The rules above are what keeps the lab away from it: no command lists, stops or removes a container, image or volume that is not named and labelled as the lab's. Verification runs on that machine follow the same rules and use the same cleanup.

## 5. What is out of scope

- The lab does not defend against a learner who edits `labkit/` to remove the guards. It protects against mistakes, not against intent.
- Docker Desktop runs containers in a Linux VM. A container that escaped its isolation would be in that VM, not directly on Windows; the lab relies on not running privileged containers rather than on the VM.
- kind nodes are themselves containers with elevated privileges, as kind requires to run a kubelet. That is kind's own mechanism, pinned and documented by its project; lab workloads inside the cluster are not privileged.
