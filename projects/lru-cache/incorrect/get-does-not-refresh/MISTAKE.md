# A hit does not refresh recency

This version returns the value on a hit but leaves the entry where it was in the recency list.
The cache then evicts in insertion order (FIFO), not least recently used order: an entry read
a moment ago can be the next one evicted.

Rejected by `LruCacheTest.getMakesEntryMostRecent`.
