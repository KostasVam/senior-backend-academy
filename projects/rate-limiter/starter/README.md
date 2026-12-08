# Distributed rate limiter: starter

Build a token-bucket rate limiter in Java 21 whose state lives in Redis, so that several
instances of a service share one limit per client. You implement one Lua script and the Java
class that calls it, with exact refill arithmetic, expiry, a defined clock and an explicit
policy for when Redis is unavailable. The project page in Senior Backend Academy describes each
stage, its acceptance criteria and hints.

## Requirements

- JDK 21 (`java -version`) and Maven 3.9 or newer (`mvn -v`)
- Docker, or another container runtime that Testcontainers supports: the tests start their own
  Redis container (`redis:8.2.3`) and remove it afterwards
- About 300 MB of disk for Maven downloads and the Redis image

## Run the tests

```
mvn test
```

At first every test fails: the script and `RedisTokenBucket.tryAcquire` are not written. The
other classes (`TokenBucketPolicy`, `Decision`, `TimeSource`, `ManualTimeSource`,
`FailurePolicy`, `RateLimiter`, `LimiterMetrics`) are complete; read them first, they are the
contract.

| Stage | What to write | Tests |
| --- | --- | --- |
| bucket | the script takes permits from a full bucket; `tryAcquire` calls it and records metrics | `CapacityTest`, `KeyIsolationTest` |
| refill | exact refill in whole numbers, and what a clock behind the stored time means | `RefillTest`, `TimeSourceTest` |
| expiry | the state expires when the bucket would be full again | `ExpirationTest` |
| concurrency | understand why one script is atomic, and what is not | `AtomicityTest` |
| failure | timeouts, fail open or closed, a Redis that forgot the script | `FailureTest` |
| operate | run two demo servers under load, read the metrics, review | none |

Run one class with `mvn test -Dtest=RefillTest`.

## Contract

- `tryAcquire(key, permits)` takes `permits` tokens from the bucket of `key` if it holds that
  many, all or nothing, and returns a `Decision`: `allowed`, the whole tokens `remaining`, and
  for a rejection `retryAfterMillis`, the wait until enough tokens will be there. A key that is
  null or blank, or permits below 1 or above the capacity, is an `IllegalArgumentException`.
- A new key starts with a full bucket. Tokens come back continuously: with 10 per second, one
  token every 100 ms: 250 ms after the bucket was emptied it holds 2.5 tokens, and a request
  for one then reports 1 whole token remaining. Partial progress is kept between requests, and
  the bucket never holds more than its capacity.
- Time comes from the `TimeSource`: a number of milliseconds, or empty for the Redis server's
  clock (`redis.call('TIME')` in the script). A time at or before the last update refills
  nothing and does not move the stored time back.
- The state of key `k` is stored under the Redis key `prefix + k`, and nothing else is stored.
  It expires when the bucket would be full again.
- When Redis cannot be reached in time (a connection error or a read timeout), the decision is
  `degraded`: allowed with `FAIL_OPEN`, rejected with `FAIL_CLOSED`, and counted under
  `degraded` in the metrics. Other errors, such as a bug in the script, are not hidden. The
  tests check connection errors and timeouts; decide yourself what else means "unavailable"
  (a Redis busy with a slow script, still loading after a restart, a read-only replica after a
  failover, no free pooled connection).
- If Redis answers `NOSCRIPT` (it restarted and forgot the script), send the script again.

## Experiments

Start Redis with `docker compose up -d` (127.0.0.1:6379, no volume). Then, in two terminals:

```
mvn -q compile exec:java -Dexec.mainClass=academy.ratelimit.demo.DemoServer -Dexec.args=8081
mvn -q compile exec:java -Dexec.mainClass=academy.ratelimit.demo.DemoServer -Dexec.args=8082
```

and send a bounded load to both:

```
mvn -q exec:java -Dexec.mainClass=academy.ratelimit.demo.LoadClient -Dexec.args="200 16 2 http://127.0.0.1:8081 http://127.0.0.1:8082"
```

`curl -H "X-Client-Id: alice" http://127.0.0.1:8081/hello` sends one request;
`http://127.0.0.1:8081/metrics` shows an instance's counters. The servers read their settings
from environment variables (see `DemoServer`). Stop everything with Ctrl+C and
`docker compose down`, which touches only this project's container.

## Layout

- `src/main/java/academy/ratelimit/`: the limiter; `demo/` has the demo server and load client
- `src/main/resources/academy/ratelimit/token_bucket.lua`: the script
- `src/test/java/academy/ratelimit/`: the acceptance tests and `RedisTestSupport`, which starts
  Redis

You may add tests and classes. Changing the given tests changes what they prove.
