# Replacing a value adds a second node

This version does not look up the key before inserting. The index then points to the new node,
but the old node stays in the recency list, so the list and the index disagree and the list
holds the same key twice.

Rejected by `LruCacheTest.putReplacesValueWithoutGrowing` and
`LruCacheTest.indexAndListAgreeAfterRandomOperations`.
