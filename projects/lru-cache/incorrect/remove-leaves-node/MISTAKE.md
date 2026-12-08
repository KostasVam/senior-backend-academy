# Removing a key leaves its node in the list

The key leaves the index but its node stays in the recency list. Lookups look right, but the
list keeps a removed key, and eviction later unlinks a node the index no longer has.

Rejected by `LruCacheTest.removeDeletesEntry` and `LruCacheTest.indexAndListAgreeAfterRandomOperations`.
