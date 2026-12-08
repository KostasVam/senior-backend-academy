package academy.lru;

import java.util.List;
import java.util.Optional;

/**
 * A thread-safe LRU cache (stage concurrency). Decide what must happen atomically: note that
 * {@code get} changes the recency order, so it writes as well as reads.
 */
public final class ConcurrentLruCache<K, V> implements Cache<K, V> {

    // TODO (stage concurrency): what this class wraps, and what protects it.

    public ConcurrentLruCache(int capacity) {
        throw new UnsupportedOperationException("TODO: stage concurrency");
    }

    @Override
    public Optional<V> get(K key) {
        throw new UnsupportedOperationException("TODO: stage concurrency");
    }

    @Override
    public void put(K key, V value) {
        throw new UnsupportedOperationException("TODO: stage concurrency");
    }

    @Override
    public boolean remove(K key) {
        throw new UnsupportedOperationException("TODO: stage concurrency");
    }

    @Override
    public int size() {
        throw new UnsupportedOperationException("TODO: stage concurrency");
    }

    @Override
    public int capacity() {
        throw new UnsupportedOperationException("TODO: stage concurrency");
    }

    @Override
    public List<K> keysFromMostRecent() {
        throw new UnsupportedOperationException("TODO: stage concurrency");
    }

    @Override
    public CacheStats stats() {
        throw new UnsupportedOperationException("TODO: stage concurrency");
    }
}
