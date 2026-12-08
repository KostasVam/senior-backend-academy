package academy.lru;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.locks.ReentrantLock;

/**
 * A thread-safe LRU cache: every operation holds one lock around an {@link LruCache}.
 *
 * <p>A plain read-write lock would not help: {@code get} moves the entry to the front of the
 * recency list, so in this design every operation writes. One lock is simple and correct; under
 * heavy contention it becomes the bottleneck. Production caches avoid taking a lock on every
 * read: Caffeine records accesses in buffers and applies them in batches under one maintenance
 * lock; Guava's cache splits the map into independently locked segments, at the cost of
 * recency that is only per segment.
 */
public final class ConcurrentLruCache<K, V> implements Cache<K, V> {

    private final LruCache<K, V> cache;
    private final ReentrantLock lock = new ReentrantLock();

    public ConcurrentLruCache(int capacity) {
        this.cache = new LruCache<>(capacity);
    }

    @Override
    public Optional<V> get(K key) {
        lock.lock();
        try {
            return cache.get(key);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public void put(K key, V value) {
        lock.lock();
        try {
            cache.put(key, value);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public boolean remove(K key) {
        lock.lock();
        try {
            return cache.remove(key);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public int size() {
        lock.lock();
        try {
            return cache.size();
        } finally {
            lock.unlock();
        }
    }

    @Override
    public int capacity() {
        return cache.capacity();
    }

    @Override
    public List<K> keysFromMostRecent() {
        lock.lock();
        try {
            return cache.keysFromMostRecent();
        } finally {
            lock.unlock();
        }
    }

    @Override
    public CacheStats stats() {
        lock.lock();
        try {
            return cache.stats();
        } finally {
            lock.unlock();
        }
    }
}
