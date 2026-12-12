# LRU cache: starter

Build a least-recently-used cache in Java 21 with constant-time `get`, `put` and `remove`, then
make it safe for concurrent use and measure it. The project page in Senior Backend Academy
describes each stage, its acceptance criteria and hints.

## Requirements

- JDK 21 (`java -version` prints 21 or newer)
- Maven 3.9 or newer (`mvn -v`)
- About 200 MB of disk for Maven's downloads; no database or other service

## Run the tests

```
mvn test
```

The first run downloads JUnit and the Maven plugins at the versions pinned in `pom.xml`. Every
acceptance test fails at first with `UnsupportedOperationException`: they are the
specification. Work through the stages until they pass:

| Stage | What to write | Tests |
| --- | --- | --- |
| contract | the invariants, the constructor, `capacity`, `size`, null checks in `get`, `put`, `remove` | `rejectsCapacityBelowOne`, `rejectsNullKeysAndValues` |
| core-structure | the index and the recency list; `get`, `put`, `keysFromMostRecent` | `returnsStoredValue` … `putOfExistingKeyMakesItMostRecent` |
| eviction | eviction and `remove` | `evictsLeastRecentlyUsed` … `indexAndListAgreeAfterRandomOperations`, `DesignRulesTest` |
| concurrency | `ConcurrentLruCache` | `ConcurrentLruCacheTest` |
| metrics | `stats()`, the performance experiment, optionally the profiling experiment | `countsHitsMissesAndEvictions` |

Run one test class with `mvn test -Dtest=LruCacheTest`, or one test with
`mvn test -Dtest=LruCacheTest#evictsLeastRecentlyUsed`.

## Layout

- `src/main/java/academy/lru/Cache.java`: the interface (do not change it)
- `src/main/java/academy/lru/LruCache.java`: your cache
- `src/main/java/academy/lru/ConcurrentLruCache.java`: your thread-safe cache
- `src/test/java/academy/lru/`: the acceptance tests, a simple model the random test compares
  against (`ModelLru`), the performance experiment (`RecencyBench`) and the bounded workload of
  the optional profiling experiment (`ProfileWorkload`, added in starter 1.1.0; if your copy
  started from 1.0.0, copy this one file from the current starter archive)

You may add tests and classes. Changing the given tests changes what they prove.

## Rule

Keep the recency order in your own structure. `LinkedHashMap` is not allowed as the main
implementation in this project (it is a good choice in production code).
