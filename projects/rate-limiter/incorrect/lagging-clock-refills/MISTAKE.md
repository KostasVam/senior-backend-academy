# A lagging clock grants extra tokens

Each call stores its own time as the bucket's timestamp, even when that time is behind the
stored one. An instance whose clock lags moves the timestamp back, and the next call from an
instance with the right time refills the same interval a second time. With several instances
and per-instance clocks, the limit is then exceeded by roughly the clock skew times the rate.

Rejected by `TimeSourceTest.aLaggingClockAddsNoTokens`.
