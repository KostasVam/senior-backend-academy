# Distributed rate limiter: reference implementation

One correct solution, with the same tests and demo programs as the starter. Compare it with
yours after you have written your own; other designs are equally correct.

```
mvn test
```

The tests pass on the environment named on the project page; the verification line next to
the download says when they last ran. The contract and the experiments are in the starter's
README.

## Design notes

- **One script, one step.** `token_bucket.lua` reads the bucket, refills, takes and writes in
  one call. Redis runs a script without interleaving other commands, so instances cannot race.
  `AtomicityTest` holds Redis writes back while ten requests read; an implementation that reads,
  decides in Java and writes then admits all ten. A script is not a transaction, though: if it
  fails halfway, the writes before the error stay.
- **Whole numbers.** One token is `period` units and one millisecond adds `rate` units, so the
  refill is exact: no rounding, partial progress kept, boundaries to the millisecond. The policy
  limits keep the numbers below 2^53, where Lua's doubles are exact.
- **Time.** `TimeSource` gives milliseconds, or nothing, in which case the script reads Redis's
  own clock: one clock for every instance and no extra round trip. A time behind the stored one
  refills nothing and leaves the stored time alone, so a lagging instance cannot make an interval
  count twice.
- **Expiry.** The state expires when the bucket would be full again, because no state and a full
  bucket mean the same. Idle clients cost no memory. The expiry runs on Redis's clock, so this
  is exact when the instances' clocks agree with it, as they always do with the server clock.
- **Failure.** The client's connect and read timeouts and the pool's maximum wait bound the
  wait: about one read timeout per call, two when the script must be sent again. Unavailability
  becomes a degraded decision under the configured policy, logged and counted: connection errors
  and timeouts, `BUSY`, `LOADING`, `READONLY` and `MASTERDOWN` replies, and an exhausted pool.
  The tests cover only the first two. Script errors are not caught, because they are bugs.
  `NOSCRIPT` after a restart is answered by sending the script again with `EVAL`.
- **What it does not guarantee.** With one Redis primary, no bucket admits more than its policy.
  During a failover to a replica that missed recent writes, while Redis is unreachable under
  `FAIL_OPEN`, or with instances whose clocks disagree, more can be admitted. A request that timed
  out may still have been applied by Redis. In Redis Cluster each bucket is one key, so the
  script touches one slot; a very busy key is still one hot key on one shard.
