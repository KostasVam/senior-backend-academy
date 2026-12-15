# Lab 3: The ferry service on Kubernetes

**Goal.** Run the ferry service and PostgreSQL on a local cluster, and watch Kubernetes reconcile what you declared:
- Services and endpoints;
- configuration and a Secret;
- the three probes;
- requests and limits;
- scaling;
- replacing a Pod;
- a rolling update that drops no request.

**Prerequisites.**
- lab 2, or any working `app/Dockerfile` (the starter's runs, too);
- the lessons "Kubernetes: declarative state and reconciliation" and "Kubernetes workloads, Services and configuration".

**Environment.**
- The kind cluster `sba-lab`: one node, Kubernetes 1.37 (`python lab.py cluster up`, about 1 GB of memory).
- The namespace `sba-kubernetes`.
- Two images, `sba-lab/kubernetes-ferry:1` and `:2`, built locally and loaded into the node with `kind load`, so no registry is involved.

Use the lab's kubeconfig in every command:
- PowerShell: `$env:KUBECONFIG = ".tools/state/sba-lab.kubeconfig"`;
- bash: `export KUBECONFIG=.tools/state/sba-lab.kubeconfig`.

It holds only the lab cluster. Your own `~/.kube/config` is left alone.

## Tasks

1. **Start the cluster and load the images.**

   ```
   python lab.py cluster up
   docker build -t sba-lab/kubernetes-ferry:1 app
   docker build --build-arg APP_VERSION=2 -t sba-lab/kubernetes-ferry:2 app
   .tools/bin/kind load docker-image sba-lab/kubernetes-ferry:1 sba-lab/kubernetes-ferry:2 --name sba-lab
   ```

2. **Create the namespace and the Secret.** Generate the password the same way as in lab 2, into `labs/03-kubernetes/secrets/db_password.txt`. Then:
   - `kubectl create namespace sba-kubernetes`
   - `kubectl label namespace sba-kubernetes academy.lab=kubernetes`
   - `kubectl -n sba-kubernetes create secret generic ferry-db --from-file=password=labs/03-kubernetes/secrets/db_password.txt`

3. **Rewrite `manifests/postgres.yaml`.** Use a StatefulSet with a `volumeClaimTemplates` claim, a headless Service and a readiness probe. Pass the password as a mounted file (`POSTGRES_PASSWORD_FILE`), not as an environment value.

4. **Rewrite `manifests/ferry.yaml`.**
   - **Workload:** a Deployment with 2 replicas, a ConfigMap for the connection settings, and the password mounted as the file `/run/secrets/spring.datasource.password`. Set `automountServiceAccountToken: false` on the Pod: the service never calls the Kubernetes API, and in this image `/var/run` is a link to `/run`, so the token's mount point (`/var/run/secrets/kubernetes.io/serviceaccount`) would fall inside your read-only `/run/secrets` mount and the container would not start (`mkdirat ... read-only file system`). Kubernetes starts Pods in no particular order and the service exits if PostgreSQL does not answer when it starts, so let an init container wait for the database (`pg_isready`); otherwise the first start counts as a restart.
   - **Probes:**
     - startup, on `/actuator/health/liveness`;
     - readiness, on `/actuator/health/readiness`;
     - liveness.
   - **Resources:** requests and a memory limit.
   - **Security context:**
     - not root;
     - no privilege escalation;
     - a read-only root filesystem, with `/tmp` as an `emptyDir`.
   - **Rolling update:** `maxUnavailable: 0`.
   - **Service:** a Service whose selector matches the Pods' labels.

5. **Apply them** (`kubectl -n sba-kubernetes apply -f labs/03-kubernetes/manifests`) **and watch:**
   - `kubectl -n sba-kubernetes get pods -w`
   - `kubectl -n sba-kubernetes get events --sort-by=.lastTimestamp`
   - `kubectl -n sba-kubernetes describe pod ...`
   - `kubectl -n sba-kubernetes logs deploy/ferry`
   - `kubectl -n sba-kubernetes get endpointslices`

   Note when each Pod becomes Ready, compared with when its container started.

6. **Operate it.**
   - **Port-forward:** `kubectl -n sba-kubernetes port-forward --address 127.0.0.1 service/ferry 8080:80`.
   - **Scale:** scale to 3 and back.
   - **Replace Pods:** delete a ferry Pod, then `postgres-0`. Check that a reservation you created survived.
   - **Update:** `kubectl -n sba-kubernetes set image deployment/ferry ferry=sba-lab/kubernetes-ferry:2`.

7. **Verify:** `python lab.py verify kubernetes`. **Clean up:** `python lab.py down kubernetes`, which deletes the namespace and with it the volume claim. `python lab.py cluster down` deletes the cluster.

## What the checks look at

- **Routing.** A Pod in the namespace calls the Service by its DNS name and gets sailings read from PostgreSQL.
- **Readiness.** The two ready Pods are exactly the Service's ready endpoints.
- **Startup.** The Pods started without a single restart under their CPU request, and they do not run as uid 0.
- **Resources.** Each Pod is `Burstable` or `Guaranteed`, never `BestEffort`, and has a memory limit.
- **The password.** It is in no environment variable of the process and in no `env` entry of the spec.
- **Reconciliation.** After a ferry Pod is deleted, a new Pod with a different name becomes ready.
- **State.** After `postgres-0` is deleted, a reservation created earlier can still be read.
- **Scaling.** Scaling to 3 gives three ready endpoints.
- **Rolling update.** During the rolling update from v1 to v2, about 150 seconds of requests to the Service all succeed, and `/actuator/info` reports version 2 at the end.

## Failure examples

- **`ImagePullBackOff` for `sba-lab/kubernetes-ferry`.** The image is not in the node. Run `kind load docker-image` again, and keep `imagePullPolicy: IfNotPresent`, because `Always` tries a registry.
- **The Service has a cluster IP, but connections fail.** Its selector matches no Pod. `kubectl get endpointslices` shows no endpoints.
- **`CrashLoopBackOff` with nothing wrong in the logs.** The liveness probe is killing a JVM that has not finished starting. A startup probe gives it time.
- **Requests fail during every rollout.** There is no readiness probe, or new Pods are ready before they can serve.

## Limitations

- One node, so there is no scheduling choice, no zone spread and no node failure. Deleting a Pod is not a node outage.
- The volume is a directory on the node container, provisioned by kind's `local-path` provisioner. It disappears with the cluster and has none of the replication or snapshots of cloud volumes.
- No Ingress or Gateway: traffic reaches the cluster by port-forward only. Lab 4 and the lessons cover what an Ingress or Gateway adds.

## Related in the Academy

- **Lessons:** "Kubernetes: declarative state and reconciliation", "Kubernetes workloads, Services and configuration".
- **Incident:** OOMKilled in Kubernetes.
