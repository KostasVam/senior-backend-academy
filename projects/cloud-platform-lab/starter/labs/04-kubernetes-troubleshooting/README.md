# Lab 4: Kubernetes failures, isolation and scaling

**Goal.** Diagnose six real failures from what the cluster reports, then repair them:
- a readiness probe that keeps Pods out of a Service;
- a request no node can satisfy;
- a Service that points at the wrong port;
- a memory limit below the working set;
- a rollout that never completes;
- a configuration value that crashes the process.

Then make three cluster features work and prove they did: a NetworkPolicy that really blocks, an autoscaler that really scales, and an identity that can only read.

**Prerequisites.**
- lab 3, or the lessons "Kubernetes workloads, Services and configuration" and "Kubernetes scheduling, resources and failure modes";
- the lesson "Kubernetes access, isolation and packaging" for tasks 8 to 10.

**Environment.**
- The cluster `sba-lab`.
- One namespace per scenario, all named `sba-troubleshooting-…` and labelled `academy.lab=kubernetes-troubleshooting`.
- Small images only (Python, busybox, curl and the Kubernetes autoscaling demo image).
- Task 9 installs **metrics-server** into the lab cluster's `kube-system`; it stays there until you delete the cluster.

About 1.5 GB of memory for the cluster and the workloads.

## Tasks

For each scenario `NN-name`, the files are:
- `broken/NN-name.yaml`: the workload as it was reported. Do not edit it; the checks reproduce it.
- `scenarios/NN-name.yaml`: your repaired copy.

1. **Reproduce a failure.** Create a namespace, then apply the broken file:

   ```
   kubectl create namespace sba-troubleshooting-x1
   kubectl label namespace sba-troubleshooting-x1 academy.lab=kubernetes-troubleshooting
   kubectl -n sba-troubleshooting-x1 apply -f labs/04-kubernetes-troubleshooting/broken/01-readiness.yaml
   ```

   Scenario 5 first applies `broken/05-rollout-release-1.yaml`, waits for it, and then applies release 2.

2. **Read the evidence before you change anything.**
   - `kubectl get pods -o wide`, `kubectl describe pod`, `kubectl get events --sort-by=.lastTimestamp`;
   - `kubectl logs` and `kubectl logs --previous`;
   - `kubectl get endpointslices`, `kubectl get deployment -o yaml` (the `status.conditions`);
   - a `curl` from a temporary Pod in the namespace:

     ```
     kubectl run tmp --rm -i --restart=Never --image=curlimages/curl:8.17.0 -- curl -v http://web/
     ```

   Record the values in `diagnosis.yaml`.

3. **Repair each `scenarios/NN-name.yaml`.** Fix the cause, not the symptom: for example, raise the limit to the working set rather than delete the limit.

4. **Rollouts (scenario 5).** Notice what happened to release 1 while release 2 was stuck. Explain in your notes when you would use `kubectl rollout undo` and when you would roll forward with a fix.

5. **Fill in `actions` in `diagnosis.yaml`:** what a container restart, a Pod deleted and replaced, removal from endpoints, and an eviction each do to the Pod's name, IP, `emptyDir`, process and disruption budget. You can observe most of them:
   - scenario 4 restarts a container;
   - scenario 1 shows removal from endpoints;
   - `kubectl delete pod` replaces a Pod;
   - `kubectl drain` evicts.

6. **Write `networkpolicy/policy.yaml`:** deny all ingress in the namespace, then allow only Pods labelled `role: frontend` to reach the ledger on TCP 8080. Prove it:
   - before the policy, `intruder` reaches the ledger;
   - after it, `intruder` times out and `frontend` still gets 200.

   ```
   kubectl -n NS exec intruder -- curl -sS --max-time 4 http://ledger/
   ```

7. **Make the autoscaling workload scalable.**
   - Give `autoscaling/workload.yaml` its CPU request and limit.
   - Write `autoscaling/hpa.yaml`: `autoscaling/v2`, 1 to 4 replicas, a target of 50% average CPU utilisation.

8. **Install metrics-server** (`kubectl apply -f labs/04-kubernetes-troubleshooting/addons/metrics-server.yaml`) **and generate load:**
   - `kubectl run load --image=busybox:1.37 -- sh -c "while true; do wget -q -O- http://php-apache; done"`
   - watch `kubectl get hpa -w` and `kubectl top pods`.

9. **Write `rbac/rbac.yaml`.** The `reporter` ServiceAccount may get, list and watch Pods and their logs in its own namespace, and nothing else. Check it with `kubectl auth can-i ... --as=system:serviceaccount:NS:reporter`.

10. **Verify:** `python lab.py verify kubernetes-troubleshooting`. **Clean up:** `python lab.py down kubernetes-troubleshooting`.

## What the checks look at

- **Each repaired scenario** rolls out and behaves:
  - the Service has its ready endpoints and answers 200;
  - the Pod is scheduled;
  - connections through the Service succeed;
  - the memory-bound container runs without restarts;
  - release 2 completes with `NewReplicaSetAvailable`;
  - the worker runs without restarts.
- **Each broken scenario** is reproduced, and your diagnosis must match what the cluster reports:
  - the probe's status code;
  - the scheduling event's reason and the missing resource;
  - curl's exit code and the EndpointSlice port;
  - the terminated reason and exit code;
  - the Progressing reason, and whether release 1 kept serving;
  - the waiting reason, exit code and logged exception.
- **The actions table** matches how Kubernetes behaves.
- **NetworkPolicy.** The intruder reaches the ledger before your policy and is blocked after it, while the frontend still reaches it. If the cluster network did not enforce policies, this check fails; it does not skip.
- **Autoscaling.** Under load from two Pods, the autoscaler decides on at least 2 replicas within 5 minutes and records a `SuccessfulRescale` event.
- **RBAC.** `kubectl auth can-i` for the reporter is "yes" for reading Pods and logs, and "no" for deleting Pods, reading Secrets, creating Deployments and listing Pods in `kube-system`.

## Restart, replace, remove from traffic, evict, reschedule

These are different actions, and confusing them leads to wrong fixes:
- **A container restart.** The kubelet starts the container again inside the same Pod, after a crash, an OOM kill or a failed liveness probe. The Pod keeps its name, IP and `emptyDir` volumes, but the process is new, so everything in its memory is lost.
- **A Pod deleted and replaced.** The controller creates a new Pod, with a new name, usually a new IP and fresh `emptyDir` volumes.
- **Removal from endpoints.** A failing readiness probe takes the Pod out of the Service. Nothing restarts; the process keeps running and can recover.
- **An eviction.** It deletes a Pod through the eviction API: when a node is drained, or under node pressure. It honours PodDisruptionBudgets; a plain delete does not.
- **Rescheduling.** Kubernetes never moves a running Pod. A Pod is bound to its node for life. "Rescheduled" always means that a new Pod was created and the scheduler placed it.

## Limitations

- **One node.**
  - "Insufficient cpu" here means the single node's allocatable CPU. On a real cluster, the cluster autoscaler might add a node instead.
  - Affinity, taints and spreading have nothing to choose between.
- **NetworkPolicy.** It is enforced by kind's default network plugin, kindnet, through kube-network-policies. Other plugins differ: Flannel alone does not enforce policies, and Calico and Cilium do, with their own extensions. Egress policies and DNS are not exercised here.
- **Autoscaling.** metrics-server runs with `--kubelet-insecure-tls`, which is acceptable only on a throwaway local cluster. The autoscaler's timing (15-second metrics, stabilisation windows) makes this check take minutes.

## Related in the Academy

- **Lessons:** "Kubernetes scheduling, resources and failure modes", "Kubernetes access, isolation and packaging".
- **Incident:** OOMKilled in Kubernetes. Scenario 4 reproduces its mechanism in miniature; the incident adds the JVM's view.
