# Holds one entry fewer than its capacity

An off-by-one in the eviction condition: the cache evicts before it is full, so a cache of
capacity n keeps n − 1 entries (capacity 1 happens to work).

Rejected by `LruCacheTest.evictsLeastRecentlyUsed` and `LruCacheTest.sizeNeverExceedsCapacity`.
