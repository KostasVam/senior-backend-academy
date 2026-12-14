# Rate limiter: read-modify-write against an atomic script (Part 7A)

- **Date:** 2026-12-14
- **For:** the atomicity part of a `design-rate-limiter` invariant (refill and take are one atomic script), and `GAP-DESIGN-REVIEW-PROVENANCE`
- **Kind of evidence:** Executed, on a local throwaway container. This is a small mechanism reproduction, not a measurement of a production limiter.

## Environment

| Item   | Version                                              |
| ------ | ---------------------------------------------------- |
| Redis  | 8.2.3 (`redis:8.2.3` image), one node, default configuration |
| Docker | 27.4.1, on Windows 11                                |
| Client | `redis-cli` inside the same container                |

## What was run

The script `rate-limiter-atomicity.sh`:

- sets up a bucket of 100 tokens with no refill;
- has 20 concurrent clients make 20 attempts each, 400 attempts in all;
- runs two cases, three times each.

The cases differ only in how a token is taken:

- **`get-then-set`:** the client reads the bucket with `GET` and writes `tokens - 1` with `SET`. That is two commands, the pattern of a limiter that does its arithmetic in the gateway.
- **`lua-script`:** one `EVAL` reads, checks and decrements. Redis runs a script without interleaving other commands.

Each `redis-cli` call is a new connection, so the gap between read and write is wide. That is deliberate: it makes the race easy to see. A gateway with a connection pool has a narrower gap, not none.

## Observed output (unedited)

```
redis 8.2.3
get-then-set: admitted 400 of 400 attempts against 100 tokens; tokens left 58
lua-script: admitted 100 of 400 attempts against 100 tokens; tokens left 0
get-then-set: admitted 400 of 400 attempts against 100 tokens; tokens left 59
lua-script: admitted 100 of 400 attempts against 100 tokens; tokens left 0
get-then-set: admitted 400 of 400 attempts against 100 tokens; tokens left 61
lua-script: admitted 100 of 400 attempts against 100 tokens; tokens left 0
```

## What it shows, and what it does not

- **Shows:**
  - With the read and the write in separate commands, concurrent clients overwrite each other's decrements. Every attempt was admitted, four times the limit, and tokens were still left afterwards.
  - With one atomic script, the bucket admitted exactly its 100 tokens in all three runs.
- **What is empirical and what is not:**
  - Only the `get-then-set` case is empirical evidence of a race.
  - The `lua-script` result is what the documented semantics guarantee: Redis blocks all other server activity while a script runs.
  - The number of tokens left in the `get-then-set` runs varies between runs. An independent re-run by the reviewer gave 58, 62 and 61.
- **Does not show:**
  - Behaviour under refill, or with Redis Cluster.
  - What happens across a failover. Asynchronous replication can still lose recent decrements, which the design discusses and which was not run here.
  - Latency or throughput of either approach.
- **Related:**
  - The `rate-limiter` project's `ac-atomic` acceptance test checks the atomic case against a real Redis.
  - This run adds the counter-example.
