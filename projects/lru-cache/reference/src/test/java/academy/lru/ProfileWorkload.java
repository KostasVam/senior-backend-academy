package academy.lru;

import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.util.Locale;
import java.util.SplittableRandom;

/**
 * The bounded workload of the profiling experiment (stage metrics, experiment profile-recency):
 * one cache of a fixed capacity under a fixed number of operations, a quarter of them puts, over
 * twice as many keys as the cache holds, so that about half the reads miss and every missing
 * put evicts. Not a test and not a benchmark harness: run it under the JDK's flight recorder and
 * with a GC log, change one thing, and run it again.
 *
 * <p>The keys are boxed once before the measurement, so that the workload's own boxing does not
 * fill the profile. A warm-up phase runs first and is not timed. The last line reports the time
 * per operation of the timed phase and the collections the JVM counted during it; the hit rate
 * is the cache's own count since it was created. A recording or GC log of the whole process also
 * covers the fill and the warm-up. Quote the {@code -Xlog} option: zsh treats {@code *} as a
 * pattern.
 *
 * <pre>
 *   mvn -q test-compile
 *   java -XX:StartFlightRecording=filename=target/before.jfr,settings=profile '-Xlog:gc*:file=target/gc-before.log' \
 *        -cp target/classes:target/test-classes academy.lru.ProfileWorkload           (Linux, macOS)
 *   java -XX:StartFlightRecording=filename=target/before.jfr,settings=profile "-Xlog:gc*:file=target/gc-before.log" ^
 *        -cp "target/classes;target/test-classes" academy.lru.ProfileWorkload         (Windows)
 * </pre>
 *
 * <p>Optional arguments: the capacity (default 1,000,000) and the number of timed operations
 * (default 30,000,000).
 */
public final class ProfileWorkload {

    private static long sink;

    public static void main(String[] args) {
        int capacity = args.length > 0 ? Integer.parseInt(args[0]) : 1_000_000;
        int operations = args.length > 1 ? Integer.parseInt(args[1]) : 30_000_000;
        int keys = capacity * 2;
        Integer[] boxed = new Integer[keys];
        for (int i = 0; i < keys; i++) {
            boxed[i] = i;
        }
        Cache<Integer, Integer> cache = new LruCache<>(capacity);
        for (int i = 0; i < capacity; i++) {
            cache.put(boxed[i], boxed[i]);
        }
        SplittableRandom random = new SplittableRandom(42);
        run(cache, boxed, random, operations / 5); // warm-up for the JIT compiler, not timed

        long collections = collections();
        long collectionMillis = collectionMillis();
        long start = System.nanoTime();
        run(cache, boxed, random, operations);
        long elapsed = System.nanoTime() - start;
        System.out.printf(Locale.ROOT, "capacity %d, operations %d: %.1f ns/operation, hit rate %.2f, %d collections, %d ms in collections%n",
                capacity, operations, (double) elapsed / operations, cache.stats().hitRate(),
                collections() - collections, collectionMillis() - collectionMillis);
        if (sink == 42) {
            System.out.println();
        }
    }

    private static void run(Cache<Integer, Integer> cache, Integer[] boxed, SplittableRandom random, int operations) {
        for (int i = 0; i < operations; i++) {
            Integer key = boxed[random.nextInt(boxed.length)];
            if ((i & 3) == 0) {
                cache.put(key, key);
            } else {
                sink += cache.get(key).orElse(0);
            }
        }
    }

    private static long collections() {
        long n = 0;
        for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
            n += gc.getCollectionCount();
        }
        return n;
    }

    private static long collectionMillis() {
        long n = 0;
        for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
            n += gc.getCollectionTime();
        }
        return n;
    }
}
