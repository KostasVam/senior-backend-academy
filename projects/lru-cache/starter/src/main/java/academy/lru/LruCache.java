package academy.lru;

import java.util.List;
import java.util.Optional;

/**
 * A least-recently-used cache in constant time per operation. Not thread-safe; see
 * {@link ConcurrentLruCache}.
 *
 * <p>Write down the invariants your fields must keep after every public method before you write
 * the methods (stage "contract"), and keep them true in each one. The tests in
 * {@code src/test/java} decide the acceptance criteria; run them with {@code mvn test}.
 *
 * <p>Design rule: keep the recency order in your own data structure. {@code LinkedHashMap} is
 * not allowed as the main implementation ({@code DesignRulesTest}); a {@code HashMap} for the
 * index is expected.
 */
public final class LruCache<K, V> implements Cache<K, V> {

    // TODO (stage contract): the capacity and the index of entries, so that size() works.
    // TODO (stage core-structure): the recency order.

    public LruCache(int capacity) {
        // TODO (stage contract): reject a capacity below 1 with IllegalArgumentException.
        throw new UnsupportedOperationException("TODO: stage contract");
    }

    @Override
    public Optional<V> get(K key) {
        // TODO (stage contract): reject a null key with NullPointerException.
        // TODO (stage core-structure): the lookup.
        throw new UnsupportedOperationException("TODO: stage core-structure");
    }

    @Override
    public void put(K key, V value) {
        // TODO (stage contract): reject a null key or value with NullPointerException.
        // TODO (stages core-structure and eviction)
        throw new UnsupportedOperationException("TODO: stage core-structure");
    }

    @Override
    public boolean remove(K key) {
        // TODO (stage contract): reject a null key with NullPointerException.
        // TODO (stage eviction)
        throw new UnsupportedOperationException("TODO: stage eviction");
    }

    @Override
    public int size() {
        throw new UnsupportedOperationException("TODO: stage contract");
    }

    @Override
    public int capacity() {
        throw new UnsupportedOperationException("TODO: stage contract");
    }

    @Override
    public List<K> keysFromMostRecent() {
        // TODO (stage core-structure): most recently used first.
        throw new UnsupportedOperationException("TODO: stage core-structure");
    }

    @Override
    public CacheStats stats() {
        // TODO (stage metrics)
        throw new UnsupportedOperationException("TODO: stage metrics");
    }
}
