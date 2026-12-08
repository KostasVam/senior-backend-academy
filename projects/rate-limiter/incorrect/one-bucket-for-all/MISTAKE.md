# One bucket for every client

The Redis key does not include the client's key, so all clients share one bucket: one busy
client exhausts it, and every other client is refused.

Rejected by `KeyIsolationTest.eachKeyHasItsOwnBucket` and `KeyIsolationTest.storesEachBucketUnderThePrefixAndTheKey`.
