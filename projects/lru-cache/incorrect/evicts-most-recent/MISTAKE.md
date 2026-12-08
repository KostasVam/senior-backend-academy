# Evicts the most recently used entry

When the cache is full, this version removes the entry right after the head sentinel, which
is the most recently used one, instead of the one before the tail. Every operation is still
constant time and the size stays within the capacity, so tests that check only sizes pass.

Rejected by `LruCacheTest.evictsLeastRecentlyUsed`.
