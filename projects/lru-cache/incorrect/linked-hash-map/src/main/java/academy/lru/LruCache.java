package academy.lru;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/** MISTAKE (for this project): correct behaviour, but the recency order is LinkedHashMap's. */
public final class LruCache<K, V> implements Cache<K, V> {

    private final int capacity;
    private final LinkedHashMap<K, V> map;
    private long hits;
    private long misses;
    private long evictions;

    public LruCache(int capacity) {
        if (capacity < 1) {
            throw new IllegalArgumentException("capacity must be at least 1, was " + capacity);
        }
        this.capacity = capacity;
        this.map = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                boolean evict = size() > LruCache.this.capacity;
                if (evict) {
                    evictions++;
                }
                return evict;
            }
        };
    }

    @Override
    public Optional<V> get(K key) {
        Objects.requireNonNull(key, "key");
        V value = map.get(key);
        if (value == null) {
            misses++;
            return Optional.empty();
        }
        hits++;
        return Optional.of(value);
    }

    @Override
    public void put(K key, V value) {
        Objects.requireNonNull(key, "key");
        Objects.requireNonNull(value, "value");
        map.put(key, value);
    }

    @Override
    public boolean remove(K key) {
        Objects.requireNonNull(key, "key");
        return map.remove(key) != null;
    }

    @Override
    public int size() {
        return map.size();
    }

    @Override
    public int capacity() {
        return capacity;
    }

    @Override
    public List<K> keysFromMostRecent() {
        List<K> keys = new ArrayList<>(map.keySet());
        Collections.reverse(keys);
        return keys;
    }

    @Override
    public CacheStats stats() {
        return new CacheStats(hits, misses, evictions);
    }
}
