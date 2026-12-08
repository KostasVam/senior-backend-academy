# Buckets never expire

The state of every client stays in Redis forever. With many distinct keys (per IP address, per
API key, per user) memory grows without bound, and Redis eventually evicts other data or
refuses writes. A full bucket and a missing one mean the same thing, so the state can expire
when the bucket would be full again.

Rejected by `ExpirationTest.everyBucketExpiresWhenItWouldBeFullAgain` and
`ExpirationTest.aRejectedRequestKeepsTheExpiry`.
