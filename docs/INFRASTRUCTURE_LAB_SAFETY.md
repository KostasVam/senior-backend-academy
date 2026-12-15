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

**Compose ownership** (`labkit/docker.py`, `Compose`). A name is not proof of ownership: a learner may already have a Compose project called `sba-containers`. So before any command that changes a project, the lab lists the containers carrying the label `com.docker.compose.project=<project>` and requires every one to have been started from a directory inside the lab (Compose's `com.docker.compose.project.working_dir` label). Any other container makes the lab stop with an error that names it, and nothing is changed or removed. A copy of the lab in another folder counts as foreign too.

**Volumes** are removed only when the lab saw them mounted by one of its own containers. Before each changing Compose command the lab records those mounts in `.tools/state/compose/<project>.volumes.json`; cleanup removes exactly the recorded volumes that still exist and are not labelled for another project. A volume that only carries the project label, for example one left by a manual `docker compose down`, is reported as left behind and not removed. `docker compose down --volumes` is never used, because it would remove every volume with the project's label. If `compose down`, the volume listing or a removal fails, cleanup stops with an error and keeps the record, so a second run can finish; it never reports a partial cleanup as success.

The residual risk: a project of the lab's name with **no** containers, whose volumes were never recorded by the lab, is left alone rather than removed. Leaking a volume is preferred to deleting one that is not the lab's.

**Cleanup** (`labkit/cleanup.py`, `python lab.py down <lab>`) removes, for one lab:
- its Compose project, with `docker compose -p sba-<lab> down`, and the volumes recorded as its own (above);
- containers labelled `academy.lab=<lab>` whose names start with `sba-`;
- images whose local name starts with `sba-lab/<lab>`;
- namespaces labelled `academy.lab=<lab>`;
- cluster roles and cluster role bindings labelled `academy.lab=<lab>` whose names start with `sba-`.

Nothing else is listed for deletion. The cluster itself is removed only by `python lab.py cluster down`.

**What cleanup leaves, observed.** In CI runs 49402273774 and 49423425804 each lab was followed by `python lab.py down <lab>` and `python lab.py cluster down`, then a listing: no container, volume or kind cluster was left. Two things remain by design. The `kind` Docker network, which kind creates for all of its clusters and does not delete with one; the lab leaves it because another kind cluster may use it (`docker network rm kind` removes it once no cluster uses it). And the image `sba-lab/kubernetes-ferry:1` after lab 8, which builds it under lab 3's name because it deploys lab 3's manifests; `python lab.py down kubernetes` removes it.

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
| `test_compose_down_runs_one_down_scoped_to_its_project` | `down` runs exactly one `docker compose -p <project> down`, after checking the project by its exact label, and never passes `--volumes`, `prune`, `system` or `--rmi`. |
| `test_compose_down_removes_exactly_the_volumes_its_containers_mounted` | Only volumes recorded as mounted by the lab's own containers are removed; a volume of another project, an unlabelled one and a volume that merely carries the project label are left and reported. |
| `test_a_volume_orphaned_by_recreation_is_still_removed` | An anonymous volume left behind when a container is recreated is recorded first and removed at cleanup. |
| `test_compose_down_without_volumes_removes_none` | `down()` without `volumes=True` removes no volume and does not look for any. |
| `test_compose_down_with_nothing_to_remove` | With no containers and no recorded volumes, cleanup removes nothing. |
| `test_a_same_named_project_from_elsewhere_is_refused` | A Compose project of the same name started from a directory outside the lab is refused by `down`, `up` and every other changing command; nothing is removed. |
| `test_a_failed_compose_down_removes_no_volume` | If `docker compose down` fails, no volume is removed and the record is kept for a retry. |
| `test_a_failed_volume_removal_is_reported_and_kept_for_a_retry` | A volume that cannot be removed raises an error naming it; the others are removed and a second run finishes. |
| `test_a_failed_discovery_is_an_error_not_a_silent_success` | A failed volume listing or inspection is an error, never reported as a clean run. |
| `test_a_recorded_volume_relabelled_for_another_project_is_not_removed` | A recorded volume that now belongs to another project is not removed. |
| `test_only_lab_images_are_removed` | Image removal refuses anything outside `sba-lab/…`. |
| `test_no_lab_code_uses_broad_cleanup_commands` | No Python, YAML or Terraform file of the lab contains a prune command, `--all-namespaces`, `delete all`, a Docker socket path or `privileged: true`. |

## 4. Owner workloads

The maintainer's machine runs at least one unrelated container. The rules above are what keeps the lab away from it: no command lists, stops or removes a container, image or volume that is not named and labelled as the lab's. Verification runs on that machine follow the same rules and use the same cleanup.

## 5. What is out of scope

- The lab does not defend against a learner who edits `labkit/` to remove the guards. It protects against mistakes, not against intent.
- Docker Desktop runs containers in a Linux VM. A container that escaped its isolation would be in that VM, not directly on Windows; the lab relies on not running privileged containers rather than on the VM.
- kind nodes are themselves containers with elevated privileges, as kind requires to run a kubelet. That is kind's own mechanism, pinned and documented by its project; lab workloads inside the cluster are not privileged.
