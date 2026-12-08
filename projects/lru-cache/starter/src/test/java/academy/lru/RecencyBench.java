package academy.lru;

import java.util.Locale;
import java.util.Random;

/**
 * The performance experiment of the last stage: average time per operation at several cache
 * sizes. Not a test and not a rigorous benchmark (no JMH, no forks, one machine): it shows
 * whether the cost grows with the size, which is what the experiment asks.
 *
 * <pre>
 *   mvn -q test-compile
 *   java -cp target/classes:target/test-classes academy.lru.RecencyBench      (Linux, macOS)
 *   java -cp "target/classes;target/test-classes" academy.lru.RecencyBench    (Windows)
 * </pre>
 */
public final class RecencyBench {

    private static long sink;

    public static void main(String[] args) {
        int[] sizes = {1_000, 10_000, 100_000, 1_000_000};
        int operations = 5_000_000;
        System.out.printf(Locale.ROOT, "%12s %14s %10s%n", "capacity", "ns/operation", "hit rate");
        for (int round = 0; round < 2; round++) { // the first round warms up the JIT compiler
            for (int capacity : sizes) {
                Cache<Integer, Integer> cache = new LruCache<>(capacity);
                Random random = new Random(42);
                int keys = capacity * 2;
                for (int i = 0; i < capacity; i++) {
                    cache.put(i, i);
                }
                long start = System.nanoTime();
                for (int i = 0; i < operations; i++) {
                    int key = random.nextInt(keys);
                    if ((i & 3) == 0) {
                        cache.put(key, i);
                    } else {
                        sink += cache.get(key).orElse(0);
                    }
                }
                long elapsed = System.nanoTime() - start;
                if (round == 1) {
                    System.out.printf(Locale.ROOT, "%12d %14.1f %10.2f%n", capacity, (double) elapsed / operations, cache.stats().hitRate());
                }
            }
        }
        if (sink == 42) {
            System.out.println();
        }
    }
}
