# Lab 6: Terraform against a cluster you can break

**Goal.** Write a Terraform module and a root configuration for two environments. Then do the things that go wrong with real infrastructure code, safely:
- adopt an object that already exists;
- read a plan before applying it;
- stop a destructive replacement;
- detect and reconcile drift;
- see where a "sensitive" value really ends up;
- watch the state lock stop a second writer.

**Why a Kubernetes provider.** The only provider here is `hashicorp/kubernetes`, pointed at the lab's kind cluster. No cloud account, credential or paid resource is involved. Everything Terraform does with this provider works the same with a cloud provider:
- the dependency graph;
- plan and apply;
- state, locking and drift;
- import and `prevent_destroy`.

Only the resources differ. The lesson "Terraform in practice" maps each step to what it would be against AWS or GCP.

**Prerequisites.** The cluster from lab 3 (`python lab.py cluster up`), and the lessons "Infrastructure as code and managed services" and "Terraform in practice".

**Environment.**
- Terraform (pinned) and the provider `hashicorp/kubernetes` 3.6.0. It is downloaded once from the Terraform registry into `.tools/state/terraform-plugins` and checked against `infra/.terraform.lock.hcl`.
- Two namespaces, `sba-terraform-dev` and `sba-terraform-staging`, labelled `academy.lab=terraform`.
- A busybox web server, with 64 MiB volumes.

## The pieces

**Supplied, do not change:**
- `infra/versions.tf` and `infra/providers.tf`;
- the lock file;
- `infra/envs/*.tfvars`, the non-secret settings of each environment;
- `infra/changes/*.tfvars`, proposed changes to review.

**Yours:**
- `infra/main.tf`, `infra/variables.tf` and `infra/outputs.tf`;
- the module `infra/modules/web/`;
- `plan-review.yaml`.

Run Terraform with the lab's kubeconfig, and with the synthetic password from the environment, never from a file:

```
export TF_VAR_kubeconfig="$(python lab.py cluster kubeconfig)"
export TF_VAR_db_password=synthetic-only
cd labs/06-terraform/infra && terraform init && terraform plan -var-file=envs/dev.tfvars
```

Keep one working copy, and therefore one state, per environment. The checks copy `infra/` to a temporary directory for each environment.

## Tasks

1. **Guard the target.** `kube_context` must be validated so that any context other than `kind-sba-lab` is refused before the provider connects.
2. **Write the module.**
   - Resources: a namespace, a ConfigMap with the page, a Secret with the password, a PersistentVolumeClaim, a Deployment and a Service.
   - Every resource inside the namespace refers to it through `kubernetes_namespace_v1.this.metadata[0].name`, never through the name as a string. References are how Terraform orders creation and deletion.
   - The Deployment:
     - mounts the page and the volume;
     - has a readiness probe and resources;
     - carries an annotation that changes when the page changes, so that Pods roll.
3. **Adopt the existing namespace.**
   - The namespaces were created by hand before Terraform; the checks create them the same way.
   - Add an `import` block so that the plan imports the namespace instead of creating it.
   - Without it, the apply fails with "already exists". Do not delete the namespace to get around that error: that deletes everything in it.
4. **Plan both environments and apply dev.** The plans may differ only in what the `.tfvars` files say. `terraform output service_url` must answer with the dev page from inside the cluster.
5. **Drift.**
   - Run `kubectl scale deployment/orders-web -n sba-terraform-dev --replicas=3`.
   - Run `terraform plan -detailed-exitcode`: it exits 2 and shows the change back.
   - Apply, and confirm the replicas are back.
   - Think about what you would do if an autoscaler owned the replicas. The lesson discusses `ignore_changes`.
6. **Review a plan before anyone applies it.**
   - Plan `-var-file=envs/dev.tfvars -var-file=changes/rename-service.tfvars`.
   - In `plan-review.yaml`, list each resource address under `replaced`, `updated_in_place`, `created` or `destroyed`.
   - Explain what the replacement does to clients while it happens, and how you would avoid an outage.
7. **Protect the data.**
   - Give the claim `lifecycle { prevent_destroy = true }`.
   - Plan with `changes/move-volume.tfvars`: the plan must be refused, because renaming a claim replaces it and deletes its data.
8. **Sensitive is not secret.**
   - Mark `db_password` `sensitive` and check that the plan hides it.
   - Then run `terraform state pull` and look for the password.
   - Record `secret_in_state` and how you would protect state in `plan-review.yaml`.
9. **Locking.**
   - Start `terraform apply` in dev and leave it at the approval prompt.
   - In a second terminal, run `terraform plan -lock-timeout=3s`: it fails to acquire the state lock.
   - Answer `no` to the first.
10. **Verify and clean up.** `python lab.py verify terraform`, then `python lab.py down terraform`. Down deletes both namespaces. `terraform destroy` would stop at the protected claim, which is the point of the protection.

## What the checks look at

- `terraform fmt -check` and `validate`.
- A plan against another context is refused by your validation.
- **Plans for each environment:**
  - each namespace imported, not created or replaced;
  - replicas and namespace taken from that environment's variables.
- Every resource in the module refers to the namespace resource.
- **The dev apply** serves the dev page through the Service.
- **Drift:** a hand-made scale shows as a planned change (exit code 2), and apply restores it.
- The volume rename is refused by `prevent_destroy`.
- **Your plan review:**
  - your lists equal what the plan JSON (`terraform show -json`) says;
  - you explain the replacement's impact.
- **The password:**
  - absent from plan output;
  - present in the state;
  - your answer says so and how to protect the state.
- **The state lock:**
  - a second plan fails to take the lock while an apply waits for approval;
  - it succeeds once that apply ends.

## Limitations

- **The local backend.**
  - Its lock is a file lock on one machine. A team needs a remote backend with locking, for example:
    - S3 with its lock file;
    - GCS;
    - Terraform Cloud.
  - It also needs encryption at rest and narrow access.
  - The lab shows the lock's effect, not a remote backend.
- **No cloud resources are created.** The cloud equivalents (VPCs, IAM, managed databases) are taught in the lessons and are not executed.
- **Two operations go unpractised.**
  - **Workspaces:** environments are separate working copies here; the lesson compares the two approaches.
  - **Moving resources** with `moved` blocks: the lesson covers it.

## Related in the Academy

**Lessons:**
- "Infrastructure as code and managed services" (the existing introduction);
- "Terraform in practice";
- "Cloud architecture fundamentals".
