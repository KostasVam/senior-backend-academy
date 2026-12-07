import { definePrimers } from '@/content/define'

export default definePrimers('collections-streams', [
  {
    subtopic: 'map-internals',
    summary:
      'Maps and sets are the most used and most asked-about part of the library. The point of knowing the internals is predicting behaviour: why lookups are usually constant time, when they are not, what happens during resizing, and what changes under concurrent access.\n\nExpect questions on `HashMap`, `ConcurrentHashMap`, `TreeMap`, `LinkedHashMap` and the sets built on them.',
    keyPoints: [
      '`HashMap` is an array of buckets indexed by a spread of `hashCode()`. Colliding entries form a linked list. In OpenJDK, when a bin that already holds 8 entries receives a ninth and the table has at least 64 slots, the bin becomes a red-black tree; in a smaller table the map resizes instead. The API does not specify this. Lookup in such a bin is O(log n) when the keys are `Comparable`.',
      'The table roughly doubles when the entry count exceeds capacity times load factor (defaults 16 and 0.75). Resizing rehashes entries and is O(n); pre-sizing with an expected count avoids repeated resizes. OpenJDK keeps the capacity a power of two.',
      '`HashMap` is not synchronized: if several threads use it and at least one modifies it structurally, it must be synchronized externally. Without that, entries can be lost or the structure corrupted. `null` keys and values are permitted.',
      '`ConcurrentHashMap` lets reads proceed without blocking, and in OpenJDK an update fills an empty bin with compare-and-swap or locks the first node of the bin. It forbids `null` keys and values. `size()` and `mappingCount()` reflect transient states while other threads update. Compound actions need its atomic methods: `computeIfAbsent`, `merge`, `putIfAbsent`.',
      '`LinkedHashMap` keeps insertion order, or access order when configured, which with `removeEldestEntry` gives a simple LRU cache. `TreeMap` is a red-black tree: O(log n), sorted by `compareTo` or a comparator, with range views such as `subMap` and `floorKey`.',
      '`HashSet` is a `HashMap` with a dummy value. Equality in a `TreeSet` comes from the comparator, not `equals`.',
    ],
    pitfalls: [
      'Using a key whose `hashCode` is poor or constant. Every entry lands in one bucket and the map degrades to a list or tree. Attacker-chosen colliding keys are a known way to exploit this, which tree bins soften but do not remove.',
      'Check-then-act on a `ConcurrentHashMap` (`if (!map.containsKey(k)) map.put(k, v)`). Each call is atomic but the pair is not; use `putIfAbsent` or `computeIfAbsent`.',
      'Doing slow work or modifying the map inside `computeIfAbsent`. Other updates may be blocked while the function runs, and a recursive update of the same map can throw `IllegalStateException` or never complete.',
      'Mutating a key after insertion, or iterating a `HashMap` and expecting a stable order. Iteration order is unspecified and can change after a resize.',
    ],
    interviewAngle:
      'Interviewers ask you to walk through `put` and `get`, then to change one assumption: bad hashes, many threads, a resize in progress. A strong answer gives thresholds correctly, explains why the O(log n) bound needs distinct hashes or `Comparable` keys, and chooses between `Collections.synchronizedMap` and `ConcurrentHashMap` with reasons. Senior answers address memory overhead per entry and sizing for a known load.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: 'da530d6db77432d7',
      limitations: 'Treeification and ConcurrentHashMap locking were checked in OpenJDK 21 source and by running JDK 21.0.5, not in the API docs. Memory and denial-of-service remarks are judgement, read for balance only.',
    },
  },
  {
    subtopic: 'collection-choice',
    summary:
      'Choosing a collection is choosing a set of complexity guarantees, memory costs and iteration behaviour. Interviewers want the choice justified by the operations performed, not recited from a table, and they want to see that you know where the textbook answer differs from hardware reality.\n\nThis subtopic also covers ordering (`Comparable` versus `Comparator`) and what happens when a collection changes while it is being iterated.',
    keyPoints: [
      '`ArrayList` is a resizable array: O(1) indexed access and amortized O(1) append, O(n) insert or remove in the middle. OpenJDK grows it by about 1.5 times, while the API promises only amortized constant-time append. `LinkedList` has O(1) insertion only at a known node; finding the position by index is O(n).',
      'In practice `ArrayList` wins for almost all workloads because contiguous memory is cache friendly and a linked node costs an object header plus references to its element, next and previous nodes. `ArrayDeque` is the usual choice for stacks and queues, and `LinkedList` rarely is.',
      '`Comparable` defines a single natural order inside the class; a `Comparator` supplies an external or alternative order and composes with `thenComparing`. Both must define a consistent order: if `sort` detects that a comparator violates its contract it may throw `IllegalArgumentException`, and if it does not, the result can still be wrongly ordered.',
      '**Fail-fast iterators** of `ArrayList` and `HashMap` check a modification counter and throw `ConcurrentModificationException` on a structural change made outside the iterator. It is a best-effort bug detector, not a thread-safety mechanism. Remove through `Iterator.remove` or `removeIf`.',
      'Concurrent collections have **weakly consistent** iterators: they never throw it and may or may not reflect later changes. `CopyOnWriteArrayList` iterates a snapshot, and its writes copy the whole array, so it suits read-heavy, small lists.',
      '`List.of`, `Set.of` and `Map.of` (Java 9) return immutable collections that reject `null`. `Collections.unmodifiableList` is only a read-only view of a list that its owner can still change.',
    ],
    pitfalls: [
      'Choosing `LinkedList` because "insertion is O(1)" and then inserting by index, which makes each insertion O(n) with poor cache behaviour.',
      'Removing from a list inside a for-each loop, which throws on most sizes and silently skips elements when the removal happens on the second to last element.',
      'Sorting with a comparator based on subtraction (`a - b`), which overflows for large values and produces an inconsistent order.',
      'Treating an unmodifiable view as immutable and handing it to code that assumes it cannot change.',
    ],
    interviewAngle:
      'Interviewers present a workload, such as a queue with frequent head removal or a sorted leaderboard, and ask which structure and why. A strong answer names the dominant operation, quotes the complexity, and then adjusts for constants and memory. Expect follow-ups on iterator semantics, sorting stability (`List.sort` is stable) and immutability, and a staff-level answer discusses API exposure: return views versus copies.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: '8086a9497c0495b4',
      limitations: 'The 1.5x ArrayList growth is an OpenJDK detail read from source. Cache-locality remarks are hardware reasoning, not measured here. Only JDK 21 was used.',
    },
  },
  {
    subtopic: 'stream-mechanics',
    summary:
      'A stream is a pipeline description: a source, zero or more **intermediate operations**, and one **terminal operation**. Nothing executes until the terminal operation runs, and elements then flow one at a time through the whole pipeline rather than stage by stage.\n\nThis laziness is what makes short-circuiting and fusion possible, and it is also why side effects inside a pipeline behave in ways that surprise people.',
    keyPoints: [
      'Intermediate operations (`filter`, `map`, `sorted`, `distinct`, `limit`) return a new stream and do no work. A terminal operation (`collect`, `forEach`, `reduce`, `findFirst`, `count`) triggers traversal, and a stream should be operated on only once.',
      'Elements are processed **vertically**: each element passes through all stages before the next one starts. `limit` and `findFirst` can stop early, but stateful operations such as `sorted` must see every element first.',
      '`map` transforms one element to one element; `flatMap` maps each element to a stream and flattens the results, which is the tool for nested collections and for mapping zero or more outputs per input.',
      '`reduce` combines elements with an associative function and identity; `collect` performs mutable reduction into a container, which is why `collect(Collectors.toList())` is correct and `reduce` with a list accumulator is not.',
      'A **parallel stream** splits work over the common `ForkJoinPool`. It pays off for CPU-bound work over large, cheaply splittable sources (arrays, `ArrayList`) and hurts for small inputs, blocking I/O, or sources like `LinkedList` and `Stream.iterate`.',
      '**Non-interference** requires that the source is not modified during the pipeline and that lambdas are stateless. Behavioural parameters that mutate shared state are a data race in parallel streams and a smell in sequential ones.',
      '`Optional` is a return type that signals possible absence; use `map`, `flatMap`, `orElseGet` over `isPresent` and `get`. It is designed as a return type; using it for fields, parameters or collection elements is discouraged style.',
    ],
    pitfalls: [
      'Calling blocking I/O inside a parallel stream. It occupies the shared common pool, starving every other parallel stream in the process.',
      'Writing `peek` with side effects and expecting it to run. With no terminal operation, after short-circuiting, or when `count()` can compute the size from the source, it may not run for all elements.',
      '`forEach` that adds to an outer `ArrayList`. It is correct sequentially and corrupts the list in parallel, and `collect` is the correct tool.',
      'Reusing a stream variable, which typically throws `IllegalStateException`, or assuming `sorted().findFirst()` is as cheap as `min`.',
    ],
    interviewAngle:
      'Interviewers show a pipeline with prints or side effects and ask for the output order, then ask when to go parallel. A strong answer explains laziness and vertical processing from first principles, picks `collect` over mutable `reduce`, and gives measured reasons for or against parallelism. Staff-level answers also say when a plain loop is clearer than a stream.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: '2a022c6e858a726b',
      limitations: 'Laziness and parallel-stream advice were checked against the Java SE 21 docs and JEP 444. Advice on when parallel pays off and on Optional style is judgement. Only JDK 21 was used.',
    },
  },
  {
    subtopic: 'aggregation',
    summary:
      'Grouping, counting and de-duplicating records is everyday backend work, and the `Collectors` and `Map` APIs express it compactly. The questions test whether you know the exact behaviour of each: which one throws on duplicate keys, which preserves order, what a downstream collector does.\n\nThe practical goal is to write an aggregation correctly on the first attempt and to know when the data size or memory makes a different approach necessary.',
    keyPoints: [
      '`groupingBy(classifier)` returns a `Map<K, List<V>>`; a downstream collector changes the value (`counting`, `summingInt`, `mapping`, `averagingDouble`). A map factory argument picks the map type, for example `TreeMap::new` for sorted keys.',
      '`partitioningBy(predicate)` always produces exactly two keys, `true` and `false`, including when one side is empty. `groupingBy` only has keys that occurred.',
      '`toMap(key, value)` throws `IllegalStateException` on a duplicate key. The three-argument form takes a merge function, and the four-argument form a map factory. In the JDK a `null` value makes `toMap` throw `NullPointerException`.',
      '`Map.merge(key, value, fn)` inserts the value if absent and otherwise stores `fn(old, value)`; if `fn` returns `null` the entry is removed. It is the idiomatic counter: `merge(k, 1, Integer::sum)`.',
      '`computeIfAbsent(key, fn)` computes and stores a value only when the key is missing, which fits "map of lists" building. `compute` and `computeIfPresent` can remove an entry by returning `null`.',
      'Deduplication choices: `distinct()` compares with `equals` (implemented with a hash set, so `hashCode` must agree); keep-first by key is `toMap` with a merge function that returns the first value, or a `LinkedHashMap` to keep order; a `TreeSet` with a comparator deduplicates by comparator equality.',
    ],
    pitfalls: [
      'Using `toMap` on data where the key is not unique and finding out in production from `IllegalStateException`, when the sample data happened to be clean.',
      'Assuming the result of `groupingBy` or `toMap` is ordered. The map type is unspecified (a `HashMap` in practice), so ordering needs `LinkedHashMap` or `TreeMap` as factory.',
      'Using `Collectors.toList()` and then modifying the result. Its type and mutability are unspecified; `Stream.toList()` (Java 16) is unmodifiable, and `toCollection` states the type.',
      'Summing money with `mapToDouble`, which introduces binary floating-point error; accumulate `BigDecimal` with `reduce` or a collector instead.',
    ],
    interviewAngle:
      'Interviewers give a list of transactions or events and ask for totals per customer, the top N per group, or the latest record per key. A strong answer picks the right collector first time, handles duplicate keys and empty groups explicitly, and states the complexity and memory. Senior answers say when the data should be aggregated in SQL or in a streaming job instead of loading it into memory.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: '77808b89b534221b',
      limitations: 'Null handling of groupingBy and toMap was observed on JDK 21.0.5 and is not specified by the Collectors docs. Money and SQL-versus-memory advice is judgement.',
    },
  },
])
