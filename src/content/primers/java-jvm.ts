import { definePrimers } from '@/content/define'

export default definePrimers('java-jvm', [
  {
    subtopic: 'language-types',
    summary:
      'This subtopic covers the language features a senior Java engineer is expected to use precisely: the type system, generics, and the modern additions since Java 8. Interviews rarely ask for syntax; they ask why a design is type-safe, what the compiler erases, and when a newer construct is the better tool.\n\nThe recurring theme is the gap between what the source code says and what exists at runtime: erased generics, lambdas compiled to `invokedynamic`, records that are only shallowly immutable.',
    keyPoints: [
      '**Type erasure**: generic type arguments are removed at compile time, so `List<String>` and `List<Integer>` are the same class at runtime. Consequences: no `new T()`, no `instanceof List<String>`, no generic array creation, and unchecked casts that fail later as `ClassCastException`.',
      '**PECS** ("producer extends, consumer super"): use `? extends T` when you only read `T` from a structure and `? super T` when you only write `T` into it. A `List<? extends Number>` cannot accept `add(Integer)`; generics are invariant, while arrays are covariant and check stores at run time with `ArrayStoreException`.',
      'A **record** (Java 16) is a transparent, final carrier with a canonical constructor, accessors, `equals`, `hashCode` and `toString` derived from its components. It is shallowly immutable: a `List` component can still be mutated unless copied defensively in a compact constructor.',
      '**Sealed** classes and interfaces (Java 17) restrict the permitted subtypes. Combined with pattern matching for `switch` (final in Java 21), the compiler can check exhaustiveness, so adding a subtype breaks every switch that forgot it.',
      'Lambdas target a **functional interface** and capture only effectively final locals. They are not anonymous inner classes: `this` in the body is the enclosing instance, and `javac` compiles them to an `invokedynamic` call site plus a synthetic method rather than a class file per lambda.',
      'Reflection and annotations: annotations are metadata, and nothing happens unless a processor (compile time) or reflective code (runtime) reads them and the `RetentionPolicy` allows it. Reflection bypasses compile-time checks. Since Java 16 (JEP 396) the JDK strongly encapsulates its internals by default, so `setAccessible` on them throws `InaccessibleObjectException` unless the package is opened with `--add-opens`.',
    ],
    pitfalls: [
      'Treating a record as deeply immutable and sharing one whose component is a mutable collection, which lets callers change state behind its `equals` and `hashCode`.',
      'Mixing raw types or unchecked casts into generic code. The failure appears far from the cause, as a `ClassCastException` at a use site, when heap pollution occurs.',
      'Comparing boxed values with `==`. `Integer` caching makes small values appear to work (the JLS guarantees identity for -128 to 127, and an implementation may cache more) and larger ones fail, and unboxing a `null` throws `NullPointerException`.',
      'Overloading with generics and varargs, or passing `null` to overloaded methods. The compiler picks the most specific applicable signature at compile time, not by runtime type.',
    ],
    interviewAngle:
      'Interviewers probe whether you know what the compiler does for you and where it stops. Strong answers explain erasure and its limits without prompting, justify `? super` versus `? extends` from the read or write direction, and argue when to use a record or sealed hierarchy versus a class. Senior candidates also relate language features to design: exhaustive switches as an extensibility trade-off, or why reflection-heavy frameworks need care with modules and native images.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: '24c13473e5d1ad34',
      limitations: 'Language claims were checked against the JLS and JEPs and by compiling and running on JDK 21.0.5. invokedynamic is javac behaviour, not required by the JLS. Design advice is judgement.',
    },
  },
  {
    subtopic: 'object-contracts',
    summary:
      'Collections, caches and frameworks rely on a small set of contracts that the compiler does not enforce: `equals`, `hashCode`, `Comparable`, and what an object promises about its state after construction. Violating them produces bugs that appear only under load or with specific data.\n\nThis subtopic also covers how failures are modelled: checked and unchecked exceptions, `try-with-resources`, and what a method signature promises its callers.',
    keyPoints: [
      'The **`equals` contract**: reflexive, symmetric, transitive, consistent, and `x.equals(null)` is false. Inheritance makes symmetry and transitivity hard to keep when a subclass adds a field that participates in equality; favour composition or a final class.',
      'If two objects are `equals`, their `hashCode` must be equal. The reverse is not required. Overriding one without the other breaks `HashMap` and `HashSet` lookups silently.',
      'Mutating a field used in `hashCode` or `equals` after an object is stored as a key in a hash-based collection makes it effectively unreachable: the `Map` documentation leaves the behaviour unspecified, and in `HashMap` the entry sits in a bucket the lookup no longer searches.',
      '**Immutability** needs a final class (or no overridable methods), final fields, no escaping of `this` during construction, and defensive copies of mutable inputs and outputs. Final fields also carry a memory-model guarantee for safe publication.',
      '**Checked** exceptions are `Throwable` and its subclasses other than `RuntimeException`, `Error` and their subclasses; they must be declared or caught. The unchecked ones need not be. A common rule is to use checked exceptions only when the caller can reasonably recover.',
      '`try-with-resources` closes resources in reverse order and attaches exceptions thrown by `close()` as **suppressed** exceptions rather than hiding the original. A `finally` that returns or throws overrides the exception in flight.',
    ],
    pitfalls: [
      'Using a JPA entity or a mutable object as a map key with an `equals` based on a generated id, so the hash changes when the id is assigned and the entry is lost.',
      'Catching `Exception` or `Throwable` and logging then rethrowing, which produces duplicate log entries, or swallowing it and leaving the system in a half-updated state.',
      'Implementing `Comparable` inconsistently with `equals`. `TreeSet` and `TreeMap` use `compareTo` for identity, so two unequal objects that compare as 0 collapse into one entry.',
      'Wrapping an exception without keeping the cause, which removes the stack trace that explains the failure.',
    ],
    interviewAngle:
      'Interviewers usually show a class and ask what breaks when it is used as a `HashMap` key or shared across threads. A strong answer states the contract being violated, demonstrates the failure concretely, and gives the fix. At senior level expect a discussion of exception strategy: where to translate exceptions at layer boundaries, what to retry, and why checked exceptions are poorly suited to lambdas and streams.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: 'd66d99f221d0455a',
      limitations: 'Contracts were checked in the Object, Map and TreeSet docs and the JLS. Inheritance and JPA-key pitfalls and exception-strategy advice rest on judgement and Effective Java, which was not consulted.',
    },
  },
  {
    subtopic: 'jvm-runtime',
    summary:
      'The JVM loads bytecode, verifies it, and executes it first in an interpreter and then as machine code produced by a just-in-time (JIT) compiler. Understanding the runtime areas tells you what an `OutOfMemoryError` message means and which flag addresses it.\n\nThe runtime is not a black box in senior interviews: you are expected to connect symptoms such as slow warm-up, a growing metaspace, or `StackOverflowError` to the mechanism behind them.',
    keyPoints: [
      'Per-thread memory: each thread has its own **stack** of frames holding locals and operand stacks. Depth is limited by `-Xss`, and exceeding it throws `StackOverflowError`. Shared memory: the **heap** holds all objects and arrays.',
      '**Metaspace** (native memory; it replaced PermGen in Java 8) holds class metadata. It is unlimited by default and bounded by `-XX:MaxMetaspaceSize` if set. A class can be unloaded only after its loader becomes unreachable, so leaks typically come from classloaders that are never released, as in repeated redeploys.',
      '**Class loading** happens on demand in practice (the specifications allow eager or lazy loading) and goes through the delegation chain: bootstrap, platform and application loaders ask their parent first. Loading, linking (verify, prepare, resolve) and initialization are separate steps; static initializers run once, under a lock, at first active use.',
      'The **JIT** uses tiered compilation (the default in HotSpot): code starts interpreted, hot methods are compiled by the client compiler (C1) with profiling and, if still hot, by the server compiler (C2). Inlining and escape analysis are among the optimizations C2 applies.',
      'Warm-up is why a short benchmark misleads and why a fresh instance is slower for its first seconds. Mitigations include warm-up traffic before an instance takes load, and CDS or AppCDS archives, which shorten class loading at start-up.',
      'Off-heap memory is not limited by `-Xmx`: direct buffers, thread stacks, metaspace, code cache and native libraries all count. A container limit can kill a process whose heap looks fine.',
    ],
    pitfalls: [
      'Setting `-Xmx` equal to the container memory limit. Non-heap memory pushes the process past the limit and the OOM killer ends it with no Java exception.',
      'Microbenchmarking with a hand-written loop and drawing conclusions. Dead-code elimination and warm-up make the result meaningless without a harness such as JMH.',
      'Assuming `static` or a singleton is garbage collected with the object that created it. Static fields hold references through the class, and the class lives as long as its loader.',
      'Catching `StackOverflowError` or `OutOfMemoryError` and carrying on. These are `Error`s, which the API says a reasonable application should not try to catch.',
    ],
    interviewAngle:
      'Interviewers ask you to trace an error message to a memory area and a remedy: `Java heap space`, `GC overhead limit exceeded`, `Metaspace`, `StackOverflowError`. Strong answers distinguish the areas, mention native memory and container limits, and explain tiered JIT and warm-up with its consequence for benchmarks and rollouts. Staff-level answers weigh start-up cost against peak throughput.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: 'f704635035d30a01',
      limitations: 'JVMS, JEP 122, java man page, HotSpot JIT and Kubernetes docs were read. Container and benchmarking advice is judgement. Tiering details beyond the HotSpot docs were not verified.',
    },
  },
  {
    subtopic: 'gc-diagnostics',
    summary:
      'A garbage collector reclaims unreachable objects; the engineering question is how much pause, throughput and memory a service can spend on it. The collectors differ mainly in how they trade those three, and in whether work happens concurrently with the application.\n\nDiagnostics is the second half: when a service slows down or runs out of memory, you must read GC logs, heap dumps, thread dumps and Java Flight Recorder (JFR) recordings and reach a cause rather than a guess.',
    keyPoints: [
      '**Generational hypothesis**: most objects die young, so collectors reclaim a young region often and cheaply and promote survivors to old. Premature promotion, from large survivors or a too-small young generation, fills old space with short-lived data.',
      '**G1** (default on most hardware since Java 9, JEP 248; small machines get Serial) splits the heap into regions, collects young regions with stop-the-world pauses, and uses concurrent marking plus mixed collections for old regions. `-XX:MaxGCPauseMillis` (200 ms by default) is a soft goal, not a guarantee.',
      '**ZGC** targets very short pauses largely independent of heap size by doing most work concurrently; generational ZGC arrived in Java 21 as an option, became the default mode in Java 23 and is the only mode since Java 24. **Parallel GC** maximizes throughput with longer stop-the-world pauses, which suits batch work.',
      'A **memory leak** in Java means objects that are still reachable but no longer needed: unbounded caches, listeners never removed, `ThreadLocal` values on pooled threads, static collections. Signature: old generation occupancy after full GC keeps rising.',
      'A **heap dump** (`jcmd <pid> GC.heap_dump` or on `-XX:+HeapDumpOnOutOfMemoryError`) can be opened in a tool such as Eclipse MAT, whose dominator tree shows retained size and which objects keep others alive. A **thread dump** (`jcmd <pid> Thread.print`) shows blocked, waiting and deadlocked threads; take several, seconds apart.',
      '**JFR** is built into the JVM and records events with low overhead in production: allocation, GC, locks, I/O, method sampling. It answers "what was the process doing" after the fact without attaching a debugger.',
    ],
    pitfalls: [
      'Tuning flags before measuring. Copying a set of GC flags from another service often hurts, since defaults adapt and the workload differs.',
      'Reading heap usage right before a collection as a leak. Only the occupancy after a full or mixed collection says what is live.',
      'Increasing `-Xmx` to fix `OutOfMemoryError` from a leak, which delays the failure and makes each pause and dump longer.',
      'Taking a single thread dump of a stall. One snapshot cannot distinguish a long wait from a brief one; compare several.',
    ],
    interviewAngle:
      'Interviewers describe a symptom, such as long pauses, rising latency tails or steady heap growth, and ask for your investigation. A strong answer starts with GC logs and metrics, chooses the right artifact (heap dump, thread dump, JFR), and ties the finding to a cause. You should be able to pick a collector for a workload and say what you give up: latency versus throughput versus footprint.',
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'versions'],
      fingerprint: '9376bf94149bb269',
      limitations: 'G1, ZGC, JFR, jcmd and heap-dump facts were checked in Java SE 21 docs, JEPs and by running JDK 21.0.5. Tuning and diagnosis advice is judgement. Eclipse MAT behaviour was read from its docs only.',
    },
  },
])
