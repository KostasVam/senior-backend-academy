# LRU cache: reference implementation

One correct solution, with the same acceptance tests as the starter. Compare it with yours after
you have written your own; there are other correct designs.

```
mvn test
```

All tests pass with JDK 21 and Maven 3.9.

- `LruCache`: a `HashMap` from key to node and a doubly linked list with two sentinel nodes,
  so that linking and unlinking never test for null. The invariants are written in the class
  comment.
- `ConcurrentLruCache`: one `ReentrantLock` around every operation. A plain read-write lock would
  not help, because `get` changes the recency order.

## Performance experiment

```
mvn -q test-compile
java -cp target/classes:target/test-classes academy.lru.RecencyBench      # Linux, macOS
java -cp "target/classes;target/test-classes" academy.lru.RecencyBench    # Windows
```

It prints the average time per operation at capacities from 1,000 to 1,000,000. Expect the time
to rise with the capacity by a small factor, not in proportion to it: the number of steps per
operation is constant. The most likely cause of the rise is that a larger cache no longer fits in
the processor's caches, so more steps wait for main memory; allocation, garbage collection and
TLB misses also grow with the heap, and the experiment does not separate them. A cache that
scanned its entries would slow down a thousandfold over the same range. It is a quick
experiment, not a rigorous benchmark (no JMH, one machine, one run).

## Profiling experiment (optional)

```
mvn -q test-compile
java -XX:StartFlightRecording=filename=target/before.jfr,settings=profile '-Xlog:gc*:file=target/gc-before.log' -cp target/classes:target/test-classes academy.lru.ProfileWorkload
jfr view hot-methods target/before.jfr
jfr view allocation-by-class target/before.jfr
jfr view gc target/before.jfr
jfr print --events jdk.ExecutionSample --stack-depth 64 target/before.jfr
```

Quote the `-Xlog` option as shown, since zsh treats `*` as a pattern; on Windows use double
quotes, and write the class path as `"target/classes;target/test-classes"`. `ProfileWorkload`
runs a fixed number of operations on a cache of 1,000,000 entries and prints the time per
operation and the collections during the timed phase. Record a baseline, state a hypothesis,
make one change, run again with `after` in the file names, and compare several runs of each.
The reference keeps allocating a new node on every insert; reusing the evicted node is one
change that was tried on it (it removes the `LruCache$Node` allocation, not the `HashMap$Node`). `jfr print` keeps only the 5 innermost frames of each stack by
default, which drops the outer callers and undercounts their inclusive samples; `--stack-depth 64`
keeps whole stacks. `mvn clean` deletes the recordings and logs.
