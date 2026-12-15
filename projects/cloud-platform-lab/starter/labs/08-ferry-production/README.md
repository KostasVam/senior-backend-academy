# Lab 8 (capstone): The ferry service, ready for an incident

**Goal.** Take the ferry reservation service you deployed in lab 3 and make it survive what production does to it. Two kinds of disruption are involved:
- **Voluntary disruptions:** evictions.
- **Data loss:** a destroyed database volume.

Then prove the recovery was correct, not just that the service came back up. A database that starts and answers can still have lost paid bookings, or disagree with itself.

**Prerequisites.**
- Labs 3 and 4. Your lab 3 manifests are reused here, so finish them first.
- The lessons on backups and restores, on reliability targets, and "Kubernetes scheduling, resources and failure modes".

**Environment.**
- The cluster `sba-lab`, with the namespace `sba-ferry-production`.
- The ferry image from lab 3 (`sba-lab/kubernetes-ferry:1`).
- PostgreSQL 17.6.
- A 256 MiB volume for backups.
- About 2 GB of memory.
- All data is synthetic: fictional passengers, and the simulated payment gateway.

**The application baseline.** `app/` is the ferry application from the ferry-reservation project (its reference, version 1.0.0), with the actuator added for health probes and metrics. You do not need to have finished that project. If you have, you can build your own code instead: the operational work here does not depend on which implementation runs.

## The pieces

All of these are yours:
- `manifests/`: what this lab adds to lab 3, namely a disruption budget, a network policy for the database, and a volume for backups.
- `backup/backup-job.yaml` and `restore/restore-job.yaml`.
- `checks/invariants.sql`: the correctness check.
- `checks/reconcile.sql`: the reconciliation with the payment provider's records.
- `READINESS.md`.

## Tasks

1. **Deploy.**

   ```
   kubectl apply -n sba-ferry-production -f labs/03-kubernetes/manifests -f labs/08-ferry-production/manifests
   ```

   Create the `ferry-db` Secret first, as in lab 3.
2. **Voluntary disruptions.**
   - Add a PodDisruptionBudget so that no more than one ferry Pod is evicted at a time.
   - Try two evictions through the eviction API: the second must be refused while only one Pod is ready.
   - Note what the budget does not protect against.
3. **Database access.** Add a NetworkPolicy so that only the ferry Pods, and Pods labelled `academy.lab/role: db-client` (your backup and restore jobs), can connect to PostgreSQL on 5432.
4. **Backup.**
   - The Job runs `pg_dump --format=custom` into the backups volume as `latest.dump`, plus a timestamped copy.
   - It checks the dump with `pg_restore --list`.
   - It reads the password from the mounted Secret, never from an environment variable in the manifest.
5. **Restore.**
   - The Job restores `latest.dump` into an **empty** database.
   - It must refuse to run against a database that already has tables. Running it by mistake on a live system must change nothing; `--clean` would overwrite every booking since the backup.
6. **The disaster.**
   1. Take a backup.
   2. Make a few more bookings.
   3. Delete the StatefulSet **and** its volume claim, `data-postgres-0`. Deleting a Pod is not a disaster: its volume survives.
   4. Recreate PostgreSQL from your lab 3 manifest, run the restore, and restart the application.
7. **Correctness** (`checks/invariants.sql`). Return a row for every violated invariant:
   - the inventory's confirmed and held counts must equal the passengers of confirmed and held reservations;
   - every confirmed booking has a charge;
   - every reservation has exactly as many passengers as its quantity.

   Run it after the restore. Then show that it catches drift: change a count inside a transaction, run the check, and roll back.
8. **Reconciliation** (`checks/reconcile.sql`).
   - The provider's export is loaded into `provider_charge(idempotency_key, amount_cents)`.
   - The platform charges with the key `reservation-<id>`.
   - Return every charge with no confirmed reservation: the customers who paid and, as far as the restored database knows, have no ticket.
9. **`READINESS.md`.** Write these sections:
   - "What was verified";
   - "What a restore loses", with what you measured: the bookings lost and how long it took;
   - "What this deployment is not";
   - "Before production".
10. **Verify:** `python lab.py verify ferry-production`. **Clean up:** `python lab.py down ferry-production`.

## What the checks look at

- **The deployment:** two ready replicas and a disruption budget that selects them.
- **Evictions:** the first is allowed and the second is refused (HTTP 429).
- **Database access:** a `db-client` Pod reaches PostgreSQL; any other Pod does not.
- **Metrics:** the actuator's Prometheus endpoint shows request metrics.
- **The backup:** six bookings are made, then the backup is taken, then four more bookings.
- **A restore against the live database** fails and changes nothing.
- **The volume loss:**
  1. The StatefulSet and its claim are deleted.
  2. PostgreSQL is recreated and the restore runs.
  3. The application is restarted.

  Afterwards, the six earlier bookings exist and the four later ones do not.
- **Your correctness check:**
  - it returns nothing on the restored database;
  - it returns a violation when a confirmed count is changed inside a transaction.
- **Your reconciliation:** given the provider's charges for all ten bookings, it returns exactly the four that were lost.
- **`READINESS.md`:** it has the four sections, each with at least 30 words.

## Limitations

- **One node.**
  - The backups volume and the database volume are on the same disk. A real backup leaves the cluster: object storage, another region and another account.
  - Nothing here is highly available. `READINESS.md` must say so.
- **Logical backups only.** Point-in-time recovery (WAL archiving) is taught in the lessons, not executed.
- **The payment gateway** is the project's in-memory simulation. Its "export" is written by the checks from the charges they made; a real reconciliation reads the provider's report.
- **No ingress, TLS or secret manager.** The lessons discuss them, and `READINESS.md` names them.

## Related in the Academy

- **The ferry-reservation project:** the application.
- **Lessons:** "Kubernetes scheduling, resources and failure modes", and the backup, restore and reliability-target lessons.
- **Incidents:** stale reads after failover; the migration lock queue.
