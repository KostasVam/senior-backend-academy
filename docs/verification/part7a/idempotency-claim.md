# Idempotency: check-then-act against a claim in the transaction (Part 7A)

- **Date:** 2026-12-14
- **For:** `design-idempotency-service`, whose invariant is that one key executes at most once and is claimed by one conditional insert under a unique constraint. Also for `GAP-DESIGN-REVIEW-PROVENANCE`.
- **Kind of evidence:** executed, on a local throwaway container. This reproduces the mechanism; it is not a performance measurement.

## Environment

| Item | Version |
| --- | --- |
| PostgreSQL | 17.2 (`postgres:17` image), default isolation READ COMMITTED |
| Docker | 27.4.1, on Windows 11 |
| Client | `psql` inside the same container, one connection per statement |

## What was run

The script `idempotency-claim.sh` sends 8 concurrent copies of the same request for each of 10 keys, 80 requests in all. It runs three cases, three times each, and collects every copy's exit status.

- **`check-then-act`:** reads the key and, if it is absent, inserts the payment and then records the key. This is the pattern of a record kept apart from the business write, or looked up before it. The key insert uses `ON CONFLICT DO NOTHING`, so the key table itself never errors.
- **`claim-in-transaction`:** one transaction (a `DO` block) inserts the key with `ON CONFLICT DO NOTHING`, and inserts the payment only if this transaction inserted the key (`FOUND`). A 50 ms sleep after the claim widens the window. The other copies wait on the unique index, then find the key and do nothing.
- **`first-claimant-rolls-back`:** as `claim-in-transaction`, with two differences:
  - copy 1 of each key starts 100 ms before the others;
  - if copy 1 wins the claim, it raises an error 200 ms later, so its claim rolls back.

  The copies waiting on the unique index must then execute, and one of them does.

## Observed output (the run recorded here; `NOTICE` lines from the first `DROP TABLE IF EXISTS` removed)

```
17.2 (Debian 17.2-1.pgdg120+1), default isolation read committed
check-then-act: failed copies 0; 80 payments for 10 keys (80 requests); keys executed more than once: 10
claim-in-transaction: failed copies 0; 10 payments for 10 keys (80 requests); keys executed more than once: 0
first-claimant-rolls-back: failed copies 10; 10 payments for 10 keys (80 requests); keys executed more than once: 0
check-then-act: failed copies 0; 80 payments for 10 keys (80 requests); keys executed more than once: 10
claim-in-transaction: failed copies 0; 10 payments for 10 keys (80 requests); keys executed more than once: 0
first-claimant-rolls-back: failed copies 10; 10 payments for 10 keys (80 requests); keys executed more than once: 0
check-then-act: failed copies 0; 80 payments for 10 keys (80 requests); keys executed more than once: 10
claim-in-transaction: failed copies 0; 10 payments for 10 keys (80 requests); keys executed more than once: 0
first-claimant-rolls-back: failed copies 10; 10 payments for 10 keys (80 requests); keys executed more than once: 0
```

This run happened to show 80 payments each time for `check-then-act`, but the counts vary between runs. An independent re-run of an earlier version of the script by the reviewer gave 80, 78 and 79 payments, with all 10 keys duplicated every time.

## What it shows, and what it does not

**What it shows, in these runs:**

- **Check separate from the claim:** most copies read "absent" and executed, and every key was executed more than once. Each statement opens a new connection here, which makes the gap between check and act wide. A pooled connection would narrow the gap; that was not measured.
- **Claim by one conditional insert in the same transaction as the payment:** each key executed exactly once in all three runs.
- **First claimant rolls back:** in every run 10 copies failed, which matches one deliberate rollback per key (the script counts failed copies; it does not check which copy failed). Each key was still executed exactly once, by a copy that had been waiting on the unique index. This is the behaviour the PostgreSQL documentation describes: the second inserter waits for the first transaction, then proceeds if it rolled back (https://www.postgresql.org/docs/current/index-unique-checks.html).

**What it does not show:**

- a crash of the client process, as distinct from a rolled-back transaction;
- a lock timeout turning the wait into a 409;
- behaviour on a replica, across regions, or under REPEATABLE READ or SERIALIZABLE isolation;
- latency.

Three runs on one database are evidence for the mechanism, not proof.

**Related teaching.** The `event-pipeline` project's consumer stage applies the same rule to message consumers: a processed-message row is committed in the same transaction as the effect.
