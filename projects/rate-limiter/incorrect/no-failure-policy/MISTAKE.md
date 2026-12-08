# No failure policy

Connection errors and timeouts escape from `tryAcquire`. The caller has to guess what to do,
and usually answers 500: the limiter, meant to protect the service, takes it down whenever
Redis is unavailable. The limiter should decide explicitly (fail open or closed), say so in
the decision, and count it.

Rejected by `FailureTest.failClosedRejectsWhenRedisIsUnreachable`, among others.
