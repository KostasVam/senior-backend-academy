# Ferry on the lab cluster: readiness note

## What was verified

On the single-node kind cluster, `python lab.py verify ferry-production` showed:
- two ready replicas behind a Service, with a disruption budget that let one voluntary eviction through and
  refused the second;
- a database that only the application and labelled backup and restore jobs can reach;
- request metrics on the actuator endpoint;
- a logical backup that was taken, then restored into a new, empty volume after the original volume was deleted;
- a correctness check that found no violated invariant after the restore and reported the drift it was shown;
- a reconciliation that listed exactly the paid bookings the restore lost.

## What a restore loses

A logical backup is a snapshot: every booking confirmed after it is gone from the restored database, while the
payment provider still holds the charge. In the verified run, four paid bookings were lost. The recovery point is
the time of the last good backup, so the backup interval bounds the loss; continuous archiving of the write-ahead
log (point-in-time recovery) shrinks it to seconds. The recovery time measured was minutes, dominated by recreating
the database and restoring; it grows with the size of the data. The lost customers must be found from the
provider's records and either rebooked or refunded; a restore is not finished until that reconciliation is done.

## What this deployment is not

It is not highly available: one node, one PostgreSQL instance without a replica, and backups on the same disk as
the database, so losing the node loses everything. The secret is a plain Kubernetes Secret, unencrypted at rest
in this cluster. There is no ingress, no TLS, no autoscaling of the application, and the payment gateway is
simulated in memory, so its charges vanish when the application restarts. The telemetry stack from lab 7 is not
deployed here.

## Before production

Run PostgreSQL as a managed service or with a replicated operator, with automated backups and point-in-time
recovery, and copy backups to another region and account. Test restores on a schedule and alert when a backup is
missing or a restore check fails. Keep secrets in a secret manager with workload identity, put TLS and an ingress
or gateway in front, spread replicas across zones with the budget, and wire the reconciliation to the real
provider's export so that it runs after every restore.
