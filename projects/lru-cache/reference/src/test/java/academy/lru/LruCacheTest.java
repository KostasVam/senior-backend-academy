package academy.lru;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Optional;
import java.util.Random;
import org.junit.jupiter.api.Test;

/** Acceptance tests for {@link LruCache}. Each test names the criterion it decides. */
class LruCacheTest {

    // ac-contract ---------------------------------------------------------------------------

    @Test
    void rejectsCapacityBelowOne() {
        assertThrows(IllegalArgumentException.class, () -> new LruCache<String, String>(0));
        assertThrows(IllegalArgumentException.class, () -> new LruCache<String, String>(-5));
        assertEquals(1, new LruCache<String, String>(1).capacity());
    }

    @Test
    void rejectsNullKeysAndValues() {
        Cache<String, String> cache = new LruCache<>(2);
        assertThrows(NullPointerException.class, () -> cache.put(null, "v"));
        assertThrows(NullPointerException.class, () -> cache.put("k", null));
        assertThrows(NullPointerException.class, () -> cache.get(null));
        assertThrows(NullPointerException.class, () -> cache.remove(null));
        assertEquals(0, cache.size());
    }

    // ac-get-put ----------------------------------------------------------------------------

    @Test
    void returnsStoredValue() {
        Cache<String, Integer> cache = new LruCache<>(2);
        cache.put("a", 1);
        cache.put("b", 2);
        assertEquals(Optional.of(1), cache.get("a"));
        assertEquals(Optional.of(2), cache.get("b"));
    }

    @Test
    void missingKeyIsEmpty() {
        Cache<String, Integer> cache = new LruCache<>(2);
        assertEquals(Optional.empty(), cache.get("absent"));
        cache.put("a", 1);
        assertEquals(Optional.empty(), cache.get("absent"));
    }

    @Test
    void putReplacesValueWithoutGrowing() {
        Cache<String, Integer> cache = new LruCache<>(3);
        cache.put("a", 1);
        cache.put("a", 2);
        cache.put("a", 3);
        assertEquals(1, cache.size());
        assertEquals(List.of("a"), cache.keysFromMostRecent());
        assertEquals(Optional.of(3), cache.get("a"));
    }

    // ac-recency ----------------------------------------------------------------------------

    @Test
    void getMakesEntryMostRecent() {
        Cache<String, Integer> cache = new LruCache<>(3);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.put("c", 3);
        cache.get("a");
        assertEquals(List.of("a", "c", "b"), cache.keysFromMostRecent());
        // So the next insertion evicts b, not a.
        cache.put("d", 4);
        assertEquals(Optional.empty(), cache.get("b"));
        assertEquals(Optional.of(1), cache.get("a"));
    }

    @Test
    void putOfExistingKeyMakesItMostRecent() {
        Cache<String, Integer> cache = new LruCache<>(3);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.put("c", 3);
        cache.put("a", 10);
        assertEquals(List.of("a", "c", "b"), cache.keysFromMostRecent());
    }

    // ac-eviction ---------------------------------------------------------------------------

    @Test
    void evictsLeastRecentlyUsed() {
        Cache<String, Integer> cache = new LruCache<>(2);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.put("c", 3);
        assertEquals(Optional.empty(), cache.get("a"));
        assertEquals(Optional.of(2), cache.get("b"));
        assertEquals(Optional.of(3), cache.get("c"));
        assertEquals(2, cache.size());
    }

    @Test
    void capacityOneKeepsOnlyLatest() {
        Cache<String, Integer> cache = new LruCache<>(1);
        cache.put("a", 1);
        assertEquals(Optional.of(1), cache.get("a"));
        cache.put("b", 2);
        assertEquals(Optional.empty(), cache.get("a"));
        assertEquals(Optional.of(2), cache.get("b"));
        assertEquals(List.of("b"), cache.keysFromMostRecent());
    }

    @Test
    void sizeNeverExceedsCapacity() {
        Cache<Integer, Integer> cache = new LruCache<>(5);
        for (int i = 0; i < 100; i++) {
            cache.put(i, i);
            assertTrue(cache.size() <= 5, "size " + cache.size() + " after inserting " + i);
        }
        assertEquals(5, cache.size());
        assertEquals(List.of(99, 98, 97, 96, 95), cache.keysFromMostRecent());
    }

    // ac-remove -----------------------------------------------------------------------------

    @Test
    void removeDeletesEntry() {
        Cache<String, Integer> cache = new LruCache<>(3);
        cache.put("a", 1);
        cache.put("b", 2);
        assertTrue(cache.remove("a"));
        assertEquals(Optional.empty(), cache.get("a"));
        assertEquals(1, cache.size());
        assertEquals(List.of("b"), cache.keysFromMostRecent());
        // The freed place is usable: three entries fit again without eviction.
        cache.put("c", 3);
        cache.put("d", 4);
        assertEquals(3, cache.size());
        assertEquals(List.of("d", "c", "b"), cache.keysFromMostRecent());
    }

    @Test
    void removeOfMissingKeyIsFalse() {
        Cache<String, Integer> cache = new LruCache<>(2);
        assertFalse(cache.remove("a"));
        cache.put("a", 1);
        assertTrue(cache.remove("a"));
        assertFalse(cache.remove("a"));
    }

    /**
     * Ten thousand random operations, compared after each one with a deliberately simple model
     * (a list, linear time). The seed is fixed, so a failure is reproducible.
     */
    @Test
    void indexAndListAgreeAfterRandomOperations() {
        Random random = new Random(20261208L);
        Cache<Integer, Integer> cache = new LruCache<>(5);
        ModelLru<Integer, Integer> model = new ModelLru<>(5);
        for (int step = 0; step < 10_000; step++) {
            int key = random.nextInt(12);
            switch (random.nextInt(3)) {
                case 0 -> assertEquals(model.get(key), cache.get(key), "get " + key + " at step " + step);
                case 1 -> {
                    cache.put(key, step);
                    model.put(key, step);
                }
                default -> assertEquals(model.remove(key), cache.remove(key), "remove " + key + " at step " + step);
            }
            assertEquals(model.keysFromMostRecent(), cache.keysFromMostRecent(), "order at step " + step);
            assertEquals(model.keysFromMostRecent().size(), cache.size(), "size at step " + step);
        }
    }

    // ac-stats ------------------------------------------------------------------------------

    @Test
    void countsHitsMissesAndEvictions() {
        Cache<String, Integer> cache = new LruCache<>(2);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.get("a"); // hit
        cache.get("z"); // miss
        cache.put("c", 3); // evicts b
        cache.get("b"); // miss
        cache.put("a", 9); // replacement: no eviction
        assertEquals(new CacheStats(1, 2, 1), cache.stats());
        assertEquals(1.0 / 3.0, cache.stats().hitRate(), 1e-9);
        assertEquals(0.0, new LruCache<String, Integer>(1).stats().hitRate());
    }
}
