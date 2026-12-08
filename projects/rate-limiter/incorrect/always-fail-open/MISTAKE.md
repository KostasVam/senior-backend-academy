# The failure policy is ignored

Whatever the configuration says, the limiter admits everything while Redis is unavailable. For
a limit that protects money or a fragile dependency (login attempts, payouts, a paid API), an
unreachable Redis then means no limit at all.

Rejected by `FailureTest.failClosedRejectsWhenRedisIsUnreachable`.
