package academy.lru;

import java.util.List;
import java.util.Optional;

/**
 * A bounded key-value cache. Keys and values must not be null.
 *
 * @param <K> key type; must implement {@code equals} and {@code hashCode} consistently
 * @param <V> value type
 */
public interface Cache<K, V> {

    /** The value stored for the key, or empty. A hit makes the entry the most recently used. */
    Optional<V> get(K key);

    /**
     * Stores the value for the key and makes the entry the most recently used. Replacing the value
     * of a present key does not change the size. Inserting a new key into a full cache first
     * evicts the least recently used entry.
     */
    void put(K key, V value);

    /** Removes the entry for the key. Returns whether there was one. */
    boolean remove(K key);

    int size();

    int capacity();

    /** The keys from the most recently used to the least recently used. For tests and inspection. */
    List<K> keysFromMostRecent();

    /** Hits, misses and evictions since the cache was created. */
    CacheStats stats();
}
