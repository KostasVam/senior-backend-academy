import { defineConcepts } from '@/content/define'

export default defineConcepts('collections-streams', [
  {
    id: 'concept-collections-hashmap-presize',
    subtopic: 'map-internals',
    front: 'You know a `HashMap` will hold *n* entries. Why is `new HashMap<>(n)` not enough to avoid resizing?',
    back: 'The constructor argument is the table **capacity**, and the map resizes when the size exceeds capacity × load factor (0.75). For *n* entries without a resize the capacity must be at least *n* / 0.75. Since Java 19, `HashMap.newHashMap(n)` does that calculation for you.',
    tags: ['hashmap', 'load-factor', 'capacity'],
  },
  {
    id: 'concept-collections-linkedhashmap-lru',
    subtopic: 'map-internals',
    front: 'How do you get a simple LRU cache from `LinkedHashMap`?',
    back: 'Construct it with `accessOrder = true` (`new LinkedHashMap<>(capacity, 0.75f, true)`), so that every `get` and `put` moves the entry to the end, and override `removeEldestEntry` to return `size() > max`. In this mode `get` modifies the structure, so the map needs external synchronisation even for readers.',
    tags: ['linkedhashmap', 'lru-cache'],
  },
  {
    id: 'concept-collections-arrays-aslist',
    subtopic: 'collection-choice',
    front: 'What kind of list does `Arrays.asList(array)` return?',
    back: 'A **fixed-size view** of the array. `set` works and writes through to the array (and array writes show in the list), but `add` and `remove` throw `UnsupportedOperationException`. It is neither a `java.util.ArrayList` nor immutable; use `new ArrayList<>(Arrays.asList(a))` for an independent list or `List.of` for an unmodifiable one.',
    tags: ['arrays', 'list-views'],
  },
  {
    id: 'concept-collections-map-vs-flatmap',
    subtopic: 'stream-mechanics',
    front: 'When do you need `flatMap` instead of `map` in a stream?',
    back: '`map` turns each element into exactly one result, so a function that returns a collection gives a stream of collections. `flatMap` takes a function that returns a **stream** per element and concatenates those streams into one: `orders.stream().flatMap(o -> o.lines().stream())` yields all order lines. Zero results for an element simply contribute nothing.',
    tags: ['streams', 'flatmap'],
  },
  {
    id: 'concept-collections-orelse-orelseget',
    subtopic: 'stream-mechanics',
    front: 'What is the difference between `Optional.orElse(x)` and `Optional.orElseGet(supplier)`?',
    back: '`orElse` takes a value, so its argument is evaluated **always**, even when the Optional is present. `orElseGet` takes a supplier that runs only when the Optional is empty. Use `orElseGet` whenever the fallback is expensive or has side effects, such as a database call or object creation.',
    tags: ['optional', 'lazy-evaluation'],
  },
  {
    id: 'concept-collections-partitioningby',
    subtopic: 'aggregation',
    front: 'How does `Collectors.partitioningBy(predicate)` differ from `groupingBy` with a boolean classifier?',
    back: '`partitioningBy` always returns a map with **both** keys, `true` and `false`, even when one side is empty. `groupingBy` creates a key only when at least one element maps to it, so `get(false)` can return `null`. Use `partitioningBy` for two-way splits that are read unconditionally.',
    tags: ['collectors', 'partitioningby', 'groupingby'],
  },
])
