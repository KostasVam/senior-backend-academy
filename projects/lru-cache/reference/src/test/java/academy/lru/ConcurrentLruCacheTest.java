package academy.lru;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

/**
 * Acceptance tests for {@link ConcurrentLruCache} (criterion ac-concurrency).
 *
 * <p>These tests can show a race, but passing them does not prove there is none: an unsafe
 * implementation may pass on one run and fail on the next. The timeout turns a corrupted list
 * that loops forever into a failure.
 */
class ConcurrentLruCacheTest {

    private static final int THREADS = 8;

    @Test
    @Timeout(value = 60, unit = TimeUnit.SECONDS)
    void concurrentPutsNeverExceedCapacity() throws Exception {
        Cache<Integer, Integer> cache = new ConcurrentLruCache<>(100);
        run(cache, (c, random) -> {
            for (int i = 0; i < 20_000; i++) {
                int key = random.nextInt(1_000);
                c.put(key, key);
                int size = c.size();
                assertTrue(size <= 100, "size " + size + " over capacity");
            }
        });
        assertEquals(100, cache.size());
        List<Integer> keys = cache.keysFromMostRecent();
        assertEquals(100, keys.size());
        assertEquals(100, new HashSet<>(keys).size(), "a key appears twice in the recency list");
    }

    @Test
    @Timeout(value = 60, unit = TimeUnit.SECONDS)
    void concurrentReadersAndWritersKeepIndexConsistent() throws Exception {
        Cache<Integer, Integer> cache = new ConcurrentLruCache<>(64);
        AtomicLong lookups = new AtomicLong();
        run(cache, (c, random) -> {
            for (int i = 0; i < 20_000; i++) {
                int key = random.nextInt(256);
                switch (random.nextInt(4)) {
                    case 0, 1 -> {
                        c.get(key).ifPresent(v -> assertEquals(key, v, "value stored under another key"));
                        lookups.incrementAndGet();
                    }
                    case 2 -> c.put(key, key);
                    default -> c.remove(key);
                }
            }
        });
        List<Integer> keys = cache.keysFromMostRecent();
        assertEquals(cache.size(), keys.size());
        assertEquals(keys.size(), new HashSet<>(keys).size(), "a key appears twice in the recency list");
        for (Integer key : keys) {
            assertEquals(key, cache.get(key).orElseThrow(), "listed key " + key + " is not in the index");
            lookups.incrementAndGet();
        }
        CacheStats stats = cache.stats();
        assertEquals(lookups.get(), stats.hits() + stats.misses(), "lost or doubled hit and miss counts");
    }

    private interface Work {
        void accept(Cache<Integer, Integer> cache, Random random) throws Exception;
    }

    /** Starts every thread at the same moment and rethrows the first failure. */
    private static void run(Cache<Integer, Integer> cache, Work work) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(THREADS);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        try {
            for (int t = 0; t < THREADS; t++) {
                long seed = 1_000L + t;
                futures.add(pool.submit(() -> {
                    start.await();
                    work.accept(cache, new Random(seed));
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        } finally {
            pool.shutdownNow();
        }
    }
}
