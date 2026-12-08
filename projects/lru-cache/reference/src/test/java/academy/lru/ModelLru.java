package academy.lru;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * A deliberately simple LRU model for tests: a list of entries, most recent first, searched in
 * linear time. Too slow for real use, but small enough to be obviously right, so the real cache
 * can be compared with it.
 */
final class ModelLru<K, V> {

    private record Entry<K, V>(K key, V value) {}

    private final int capacity;
    private final List<Entry<K, V>> entries = new ArrayList<>();

    ModelLru(int capacity) {
        this.capacity = capacity;
    }

    Optional<V> get(K key) {
        for (int i = 0; i < entries.size(); i++) {
            if (entries.get(i).key().equals(key)) {
                Entry<K, V> e = entries.remove(i);
                entries.add(0, e);
                return Optional.of(e.value());
            }
        }
        return Optional.empty();
    }

    void put(K key, V value) {
        remove(key);
        if (entries.size() == capacity) {
            entries.remove(entries.size() - 1);
        }
        entries.add(0, new Entry<>(key, value));
    }

    boolean remove(K key) {
        return entries.removeIf(e -> e.key().equals(key));
    }

    List<K> keysFromMostRecent() {
        return entries.stream().map(Entry::key).toList();
    }
}
