package academy.lru;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * A least-recently-used cache in constant time per operation: a hash map from each key to its
 * node, and a doubly linked list of the nodes in recency order. Not thread-safe; see
 * {@link ConcurrentLruCache}.
 *
 * <p>Invariants, after every public method:
 * <ul>
 *   <li>{@code index.size() == size <= capacity};</li>
 *   <li>every node in the list is in the index under its own key, and the other way round;</li>
 *   <li>the list runs from the most recently used entry (after {@code head}) to the least
 *       recently used (before {@code tail}).</li>
 * </ul>
 *
 * <p>The two sentinel nodes mean that linking and unlinking never test for null.
 */
public final class LruCache<K, V> implements Cache<K, V> {

    private static final class Node<K, V> {
        final K key;
        V value;
        Node<K, V> prev;
        Node<K, V> next;

        Node(K key, V value) {
            this.key = key;
            this.value = value;
        }
    }

    private final int capacity;
    private final Map<K, Node<K, V>> index;
    private final Node<K, V> head = new Node<>(null, null);
    private final Node<K, V> tail = new Node<>(null, null);
    private long hits;
    private long misses;
    private long evictions;

    public LruCache(int capacity) {
        if (capacity < 1) {
            throw new IllegalArgumentException("capacity must be at least 1, was " + capacity);
        }
        this.capacity = capacity;
        // Sized so that the map never resizes: at load factor 0.75 it holds capacity entries.
        this.index = new HashMap<>((int) (capacity / 0.75f) + 1);
        head.next = tail;
        tail.prev = head;
    }

    @Override
    public Optional<V> get(K key) {
        Objects.requireNonNull(key, "key");
        Node<K, V> node = index.get(key);
        if (node == null) {
            misses++;
            return Optional.empty();
        }
        hits++;
        moveToFront(node);
        return Optional.of(node.value);
    }

    @Override
    public void put(K key, V value) {
        Objects.requireNonNull(key, "key");
        Objects.requireNonNull(value, "value");
        Node<K, V> node = index.get(key);
        if (node != null) {
            node.value = value;
            moveToFront(node);
            return;
        }
        if (index.size() + 1 >= capacity && !index.isEmpty()) { // MISTAKE: evicts one entry too early
            Node<K, V> eldest = tail.prev;
            unlink(eldest);
            index.remove(eldest.key);
            evictions++;
        }
        node = new Node<>(key, value);
        index.put(key, node);
        linkFirst(node);
    }

    @Override
    public boolean remove(K key) {
        Objects.requireNonNull(key, "key");
        Node<K, V> node = index.remove(key);
        if (node == null) {
            return false;
        }
        unlink(node);
        return true;
    }

    @Override
    public int size() {
        return index.size();
    }

    @Override
    public int capacity() {
        return capacity;
    }

    @Override
    public List<K> keysFromMostRecent() {
        List<K> keys = new ArrayList<>(index.size());
        for (Node<K, V> n = head.next; n != tail; n = n.next) {
            keys.add(n.key);
        }
        return keys;
    }

    @Override
    public CacheStats stats() {
        return new CacheStats(hits, misses, evictions);
    }

    private void moveToFront(Node<K, V> node) {
        unlink(node);
        linkFirst(node);
    }

    private void linkFirst(Node<K, V> node) {
        node.prev = head;
        node.next = head.next;
        head.next.prev = node;
        head.next = node;
    }

    private void unlink(Node<K, V> node) {
        node.prev.next = node.next;
        node.next.prev = node.prev;
        node.prev = null;
        node.next = null;
    }
}
