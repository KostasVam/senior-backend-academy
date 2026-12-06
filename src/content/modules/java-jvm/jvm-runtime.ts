import { defineQuestions } from '@/content/define'

export default defineQuestions('java-jvm', 'jvm-runtime', [
  {
    id: 'java-runtime-001',
    tags: ['native-memory', 'heap', 'metaspace', 'containers', 'oom-killed'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'A container killed for memory with a healthy heap',
    prompt:
      'A Java 17 service runs in a container with a memory limit of 2048 MiB and the flags `-Xms512m -Xmx1800m -XX:+HeapDumpOnOutOfMemoryError`. Under peak load the container is restarted with reason `OOMKilled` (exit code 137). The application log contains no `OutOfMemoryError` and no heap dump was written. GC logs show about 900 MiB of live data after each collection.\n\nThe Native Memory Tracking summary below was captured shortly before one of the kills. Which explanation and action fit the evidence?',
    exhibits: [
      {
        id: 'nmt',
        kind: 'table',
        title: 'jcmd <pid> VM.native_memory summary (simplified)',
        columns: ['Category', 'Reserved (MiB)', 'Committed (MiB)'],
        rows: [
          ['Java Heap', 1800, 1536],
          ['Class (metaspace and class space)', 1160, 141],
          ['Thread (212 threads)', 214, 36],
          ['Code (JIT code cache)', 248, 78],
          ['GC (collector data structures)', 112, 104],
          ['Other (direct buffers)', 96, 96],
          ['Symbol, Internal, Compiler and the rest', 52, 49],
          ['Total', 3682, 2040],
        ],
        caption: 'Committed memory is memory the JVM has asked the operating system to back.',
      },
    ],
    options: [
      {
        id: 'footprint',
        text: 'The process footprint is the heap **plus** native areas, and `-Xmx` caps only the heap. Lower the maximum heap or raise the limit so that about 500 MiB remain for non-heap memory.',
        rationale:
          'Correct. Committed memory is already 2040 MiB with the heap at 1536 MiB, and the heap is allowed to grow by another 264 MiB. Non-heap areas need about 500 MiB here. The kernel kills the process when the limit is crossed; the JVM never gets the chance to throw.',
      },
      {
        id: 'heap-leak',
        text: 'The Java heap is leaking. Capture a heap dump with `jcmd GC.heap_dump` and look for the dominant retained objects.',
        rationale:
          'A heap leak ends in `java.lang.OutOfMemoryError: Java heap space` and, with this flag, a heap dump. Here the live set is stable at half of the maximum heap and no error was thrown.',
      },
      {
        id: 'metaspace',
        text: 'Metaspace is leaking, as its 1160 MiB reservation shows. Cap it with `-XX:MaxMetaspaceSize=128m`.',
        rationale:
          'Reserved address space costs nothing; most of it is the 1 GiB compressed class space reservation. Only 141 MiB is committed. A cap below real usage would produce `OutOfMemoryError: Metaspace`, not fix the kill.',
      },
      {
        id: 'threads',
        text: 'The 212 thread stacks consume 214 MiB. Reduce `-Xss` to shrink them.',
        rationale:
          'Stacks are reserved at their maximum size but only touched pages are committed: 36 MiB here. Halving `-Xss` would save little and risks `StackOverflowError`.',
      },
      {
        id: 'container-support',
        text: 'The JVM sizes itself from the host\'s memory, not the container\'s. Enable `-XX:+UseContainerSupport`.',
        rationale:
          'Container support has been on by default since JDK 10 (and 8u191), and it only affects *default* sizing. Here the heap is set explicitly.',
      },
    ],
    answer: 'footprint',
    explanation:
      'A JVM process uses much more than the Java heap:\n\n- **Java heap**: objects; bounded by `-Xmx`.\n- **Metaspace**: class metadata, in native memory; unbounded by default.\n- **Thread stacks**: one per thread, about 1 MiB reserved each on 64-bit Linux; pages are committed as they are touched.\n- **Code cache**: JIT-compiled code.\n- **GC structures**: card tables, remembered sets, marking bitmaps; they grow with the heap.\n- **Direct buffers** and other native allocations, for example from Netty or NIO.\n\nThe container limit applies to the whole process. In the table the non-heap categories add up to 504 MiB committed. With `-Xmx1800m` the worst case is about 2300 MiB, well above the 2048 MiB limit. As load pushes the heap toward its maximum, the total crosses the limit and the kernel\'s OOM killer sends `SIGKILL`. From the JVM\'s point of view nothing went wrong: the heap was never exhausted, so there is no `OutOfMemoryError`, no heap dump and no shutdown hook.\n\nThe distinction between **reserved** (address space) and **committed** (backed by memory) rules out the metaspace and thread-stack theories.',
    productionImplications:
      'Size the heap from the container limit, not the other way round: leave room for metaspace, code cache, GC overhead, thread stacks and direct memory. `-XX:MaxRAMPercentage` around 60 to 75 is a common starting point, checked against NMT under real load. `OOMKilled` without a Java error is the signature of native footprint; `OutOfMemoryError` in the log is the signature of a pool the JVM itself bounds (heap, metaspace with a cap, direct memory). Enable `-XX:NativeMemoryTracking=summary` in a test environment to see the breakdown, and remember that NMT does not see memory allocated by native libraries through `malloc` directly.',
    misconceptions: [
      {
        claim: 'Setting `-Xmx` just below the container limit is the safe choice.',
        correction:
          'It leaves no room for non-heap memory. The process is killed by the kernel when heap growth pushes the total over the limit, with no Java-level diagnostics at all.',
      },
      {
        claim: 'A large "reserved" number in NMT means that much memory is in use.',
        correction: 'Reserved is virtual address space. Only committed memory, and of that only touched pages, counts against the limit.',
      },
    ],
    modelAnswer:
      'The heap is fine; the process as a whole is too big for the container. Xmx bounds only the Java heap, and on top of that the JVM needs metaspace, thread stacks, the code cache, the collector\'s own data structures and direct buffers. In this summary those add up to about five hundred megabytes, so with a maximum heap of eighteen hundred the worst case is around twenty-three hundred against a limit of two thousand forty-eight. When the heap grows under load the kernel kills the process, which is why there is no OutOfMemoryError and no heap dump. I would lower the maximum heap, or express it as a percentage of the limit, to leave that headroom, and confirm with native memory tracking under load.',
    followUps: [
      {
        prompt: 'Which errors would you expect instead if the stack, the metaspace or the direct memory were the exhausted area?',
        difficulty: 'intermediate',
        keyPoints: [
          'Deep or unbounded recursion: StackOverflowError in that thread only',
          'Metaspace with a cap, or class loader leak: OutOfMemoryError: Metaspace',
          'Direct buffers beyond MaxDirectMemorySize: OutOfMemoryError: Direct buffer memory (reported as "Cannot reserve ... bytes of direct buffer memory" in recent JDKs)',
          'Too many threads for the OS or cgroup: OutOfMemoryError: unable to create native thread',
        ],
      },
      {
        prompt: 'NMT committed memory is stable at 1.6 GiB, but the container RSS keeps growing toward the limit. Where do you look next?',
        difficulty: 'expert',
        keyPoints: [
          'Memory NMT does not track: malloc calls from native libraries (JNI, compression, TLS, image codecs)',
          'glibc malloc arena fragmentation with many threads; compare with MALLOC_ARENA_MAX or another allocator such as jemalloc',
          'Check unclosed native resources: Inflater/Deflater, mapped files, direct buffers held by thread-local caches',
          'Use pmap or /proc/<pid>/smaps and allocator profiling to attribute the regions',
        ],
      },
    ],
    prerequisites: ['JVM memory areas', 'Container memory limits'],
    versions: [
      { tech: 'Java', range: '11+', note: 'Container awareness is on by default since JDK 10 and 8u191. Metaspace replaced PermGen in Java 8.' },
    ],
    references: [
      {
        title: 'Native Memory Tracking (Java SE 21, HotSpot Virtual Machine Guide)',
        url: 'https://docs.oracle.com/en/java/javase/21/vm/native-memory-tracking.html',
        kind: 'official',
      },
      {
        title: 'Java Virtual Machine Specification, section 2.5: Run-Time Data Areas',
        url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.5',
        kind: 'spec',
      },
      { title: 'The java command (Java SE 21)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html', kind: 'official' },
    ],
    hints: ['Add up the committed column without the heap.', 'Who terminates the process when a container exceeds its memory limit, and does the JVM get a say?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'java-runtime-002',
    tags: ['class-loading', 'class-loader-leak', 'metaspace', 'gc-roots'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What keeps an unloaded plugin\'s class loader alive',
    prompt:
      'A long-running host process loads each version of a plugin through its own `URLClassLoader`. On upgrade it calls the plugin\'s `stop()` method, drops every reference it holds to the plugin objects and to the loader, and closes the loader. After about thirty upgrades the process fails with `java.lang.OutOfMemoryError: Metaspace`, and a heap dump shows thirty instances of the plugin class loader.\n\nWhich of the following, if done by plugin code, keeps an old loader reachable after the upgrade? Select all that apply.',
    options: [
      {
        id: 'thread-local',
        text: 'It stores a plugin-defined object in a `ThreadLocal` while running on a thread of the host\'s shared pool, and never calls `remove()`.',
        rationale:
          'Correct. The pool thread outlives the plugin. Its thread-local map holds the value, the value references its class, and every class references its defining loader.',
      },
      {
        id: 'listener',
        text: 'It registers a listener, implemented by a plugin class, with an event bus owned by the host, and `stop()` does not deregister it.',
        rationale:
          'Correct. The host-side registry holds an instance of a plugin class. One reachable instance is enough to pin the class, its loader and every other class that loader defined.',
      },
      {
        id: 'thread',
        text: 'It starts a background thread for periodic work that is still running after `stop()` returns.',
        rationale:
          'Correct. A live thread is a GC root. Its `Runnable` is a plugin object, and the thread usually also holds the plugin loader as its context class loader.',
      },
      {
        id: 'static-cache',
        text: 'It keeps a large cache in a `static final` field of one of its own classes.',
        rationale:
          'Static fields belong to the class, and a class is reachable only through its loader or its instances. The cache makes each leaked loader more expensive, but it does not hold the loader alive by itself.',
      },
      {
        id: 'jit',
        text: 'Its hot methods were compiled by the JIT, so the code cache refers to its classes.',
        rationale:
          'Compiled code does not keep classes alive. When a class loader becomes unreachable its classes are unloaded and the compiled methods are discarded with them.',
      },
      {
        id: 'forname',
        text: 'The host instantiated the plugin entry point with `Class.forName(name, true, loader)` instead of `loader.loadClass(name)`.',
        rationale:
          'The two calls differ only in whether the class is initialised immediately. Neither leaves a reference behind once the host drops the returned `Class` and instance.',
      },
    ],
    answer: ['thread-local', 'listener', 'thread'],
    explanation:
      'A class can be unloaded only together with its **defining class loader**, and a loader is collected only when nothing strongly reachable from a GC root refers to the loader, to any class it defined, or to any **instance** of such a class. The reference chain is always the same:\n\n`object → its Class → the defining ClassLoader → every Class that loader defined → their static fields`\n\nSo a leak needs a reference from something that outlives the plugin **into** the plugin\'s world:\n\n- a host-owned thread\'s thread-local map,\n- a host-owned registry (listeners, MBeans, JDBC drivers in `DriverManager`, shutdown hooks, caches keyed by plugin classes),\n- a thread that is still running plugin code.\n\nReferences that stay **inside** the plugin\'s world, such as a static cache in a plugin class, form an island: they are collected with the loader, and they are the reason each leaked loader is so costly. Metaspace is released only when the loader is collected, which is why the symptom is `OutOfMemoryError: Metaspace` after a number of redeployments.',
    productionImplications:
      'This is the classic redeploy leak of application servers, plugin systems, OSGi containers and scripting engines, and it also appears when code generates classes or loaders at run time without bound (some proxy, bytecode and expression libraries). To diagnose it, take a heap dump after an upgrade, find the old class loader instance and ask for its **path to GC roots excluding weak and soft references**; the first object outside the plugin is the culprit. Watch loaded and unloaded class counts (`jcmd <pid> VM.classloader_stats`, the `-Xlog:class+unload` log or JFR). Setting `-XX:MaxMetaspaceSize` does not cure the leak, but it turns unbounded native growth into a clear error.',
    misconceptions: [
      {
        claim: 'Static fields are GC roots, so large statics are what causes class loader leaks.',
        correction:
          'Statics are reachable through their class, and a class through its loader. They become garbage with the loader. The leak is always a reference from outside into the loader\'s classes or instances.',
      },
      {
        claim: 'Closing a `URLClassLoader` unloads its classes.',
        correction: '`close()` only releases the jar files. Classes are unloaded by the garbage collector when the loader is unreachable.',
      },
    ],
    modelAnswer:
      'Three of them: the thread-local on a shared pool thread, the listener left in a host-owned event bus, and the background thread that is still running. Every object references its class and every class references its defining loader, so a single plugin object reachable from something that outlives the plugin pins the loader and everything it loaded. A static cache inside a plugin class does not cause the leak, because statics are only reachable through the class and the loader; it just makes each leaked loader bigger. To find it in practice I take a heap dump, pick an old loader instance and look at the shortest path to a GC root excluding weak references.',
    followUps: [
      {
        prompt: 'What is the parent-delegation model, and how can the same class name end up as two incompatible classes?',
        difficulty: 'advanced',
        keyPoints: [
          'A loader asks its parent first and defines the class itself only if the parent cannot find it',
          'Run-time class identity is the pair of binary name and defining loader',
          'The same class file defined by two loaders gives two distinct types: "X cannot be cast to X" ClassCastException',
          'Shared API types must be loaded by a common parent of the host and the plugins',
        ],
      },
      {
        prompt: 'Metaspace grows steadily in a service that has no plugins and never redeploys. What do you suspect and how do you confirm it?',
        difficulty: 'expert',
        keyPoints: [
          'Unbounded run-time class generation: proxies, bytecode-generating libraries, scripting or expression engines, repeated creation of class loaders or of contexts such as JAXB or serializer factories',
          'Compare loaded versus unloaded class counts over time; they should plateau in a healthy service',
          'Use jcmd VM.classloader_stats or VM.metaspace and JFR class loading events to find the loaders that multiply',
          'Fix by caching the generated artefacts or the factory, not by raising the limit',
        ],
      },
    ],
    prerequisites: ['Class loaders', 'GC roots and reachability', 'ThreadLocal'],
    versions: [{ tech: 'Java', range: '8+', note: 'Class metadata lives in native Metaspace since Java 8 (JEP 122); before that the symptom was "PermGen space".' }],
    references: [
      {
        title: 'Java Language Specification, section 12.7: Unloading of Classes and Interfaces',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.7',
        kind: 'spec',
      },
      {
        title: 'ClassLoader (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ClassLoader.html',
        kind: 'official',
      },
      { title: 'JEP 122: Remove the Permanent Generation', url: 'https://openjdk.org/jeps/122', kind: 'spec' },
    ],
    hints: ['Draw the reference chain from an object to its class loader.', 'For each option ask: does something that outlives the plugin hold the reference?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'java-runtime-003',
    tags: ['jit', 'warm-up', 'tiered-compilation', 'deployment', 'tail-latency'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Slow first minutes after every deployment',
    prompt:
      'A latency-sensitive Java service is deployed several times a day as a rolling update. For the first two to three minutes after each new instance starts taking traffic, its p99 latency is five to ten times higher than normal and CPU usage is elevated; then both settle. Nothing is wrong functionally.\n\nExplain what is happening inside the JVM during those minutes, and what you would do about it.',
    rubric: [
      { id: 'interpreter', text: 'Explains that code starts in the interpreter and is compiled only after it proves hot', weight: 3, level: 'must' },
      { id: 'tiers', text: 'Describes tiered compilation: C1 quickly with profiling, then C2 with profile-guided optimisation, on background compiler threads', weight: 2, level: 'must' },
      { id: 'other-warmup', text: 'Names non-JIT warm-up: class loading and initialisation, lazily created connection pools, TLS sessions, caches', weight: 2, level: 'must' },
      { id: 'traffic-shaping', text: 'Proposes keeping user traffic away until warm: readiness gating with warm-up requests, slow start or gradual weighting in the load balancer', weight: 3, level: 'must' },
      { id: 'cpu', text: 'Connects elevated CPU to compiler threads and notes that tight CPU limits or throttling lengthen warm-up', weight: 2, level: 'senior' },
      { id: 'deopt', text: 'Mentions speculative optimisation and deoptimisation, and that unrepresentative warm-up traffic can train the wrong profile', weight: 2, level: 'senior' },
      { id: 'measure', text: 'Proposes measuring first: JFR or compilation logs, per-instance latency by age, before choosing a fix', weight: 2, level: 'senior' },
      { id: 'platform-options', text: 'Weighs platform options with their costs: CDS or AppCDS, the JDK ahead-of-time cache, CRaC, GraalVM native image', weight: 2, level: 'staff' },
      { id: 'rollout', text: 'Considers rollout mechanics: surge capacity, how many instances are cold at once, autoscaling adding cold instances at peak', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Blames garbage collection without evidence',
      'Proposes lowering compilation thresholds or forcing C2 with flags as the first move',
      'Claims the JVM "caches compiled code" between runs by default',
      'Suggests more instances or more heap without explaining why a cold instance is slow',
    ],
    explanation:
      'A HotSpot JVM starts every method in the **interpreter**. With tiered compilation, a method that has been invoked a few hundred times is compiled by **C1**, a fast compiler whose output also collects profiles (branch frequencies, receiver types). When the method has run thousands of times, **C2** recompiles it using that profile, with aggressive inlining and speculative optimisations. Compilation happens on background threads, so a cold instance serves requests with slow code while also spending CPU on compiling. If a speculation later proves wrong, the code is **deoptimised** back to the interpreter and compiled again.\n\nJIT is only part of warm-up. The first requests also pay for class loading and static initialisation, lazily created connection pools and HTTP clients, TLS handshakes, empty caches and lazily initialised framework components.\n\nWhat to do, roughly in order of cost:\n\n1. **Measure.** Confirm with per-instance latency by instance age, JFR compilation events or `-Xlog:jit+compilation`.\n2. **Do not send full traffic to a cold instance.** Run warm-up requests through the real code paths before the readiness probe passes, and use load-balancer slow start so that traffic ramps up.\n3. **Remove avoidable work from the first requests.** Initialise pools and clients eagerly at start-up.\n4. **Give the compiler CPU.** A container limited to a fraction of a core is throttled exactly when the compiler threads need it.\n5. **Platform options.** Class data sharing shortens class loading. Newer JDKs can store loaded and linked classes and method profiles from a training run in an ahead-of-time cache. CRaC restores a checkpoint of an already warm process. A GraalVM native image starts at its steady speed but gives up JIT peak performance unless built with profile-guided optimisation.',
    productionImplications:
      'Cold instances are a tail-latency and capacity problem at exactly the wrong moments: during deployments, after crashes, and when autoscaling adds instances under peak load. A new instance that receives a full share of traffic can time out, fail health checks and be restarted, which looks like a crash loop caused by load. Make warm-up part of the readiness contract, include instance age in latency dashboards, keep enough surge capacity that warm instances carry the load during a rollout, and remember that benchmarks taken without a warm-up phase (or without JMH) measure the interpreter.',
    misconceptions: [
      {
        claim: 'Java is compiled, so the first request runs the same machine code as the millionth.',
        correction:
          '`javac` produces bytecode. Machine code is produced at run time, per process, for methods that prove hot, and is thrown away when the process exits.',
      },
      {
        claim: 'Warm-up is finished once the application has started and the health check is green.',
        correction: 'Start-up runs initialisation code. The request-handling paths have not been executed yet, so they are still interpreted and unprofiled.',
      },
    ],
    modelAnswer:
      'A new JVM starts cold. Every method begins in the interpreter; after a few hundred calls C1 compiles it with profiling, and after thousands of calls C2 recompiles it using that profile. That happens on compiler threads in the background, which is the extra CPU, and until it has happened for the hot paths requests run much slower. On top of that the first requests pay for class loading, lazily created connection pools, TLS handshakes and empty caches.\n\nI would first confirm it by looking at latency per instance against instance age and at JFR compilation activity. The main fix is not to give a cold instance full traffic: I run warm-up requests through the real endpoints before readiness passes, with realistic inputs so the profile is the right one, and I use slow start in the load balancer. I initialise pools eagerly, and I check that the container has enough CPU during start-up, because throttled compiler threads stretch the warm-up.\n\nIf that is not enough I look at the platform: class data sharing and the ahead-of-time cache in recent JDKs, or CRaC to restore a warm process, or native image if start-up matters more than peak throughput. Each of those adds build and operational complexity, so I only go there with numbers.',
    followUps: [
      {
        prompt: 'You add warm-up requests, and p99 still spikes a few minutes into real traffic on some instances. What could explain it?',
        difficulty: 'advanced',
        keyPoints: [
          'The warm-up traffic was not representative, so C2 speculated on types or branches that real traffic violates, causing deoptimisation and recompilation',
          'Only some code paths were warmed; rare but expensive paths are still interpreted',
          'OSR and tier thresholds: too few iterations to reach C2 for the hottest methods',
          'Check JFR deoptimisation events and compilation logs rather than guessing',
        ],
        modelAnswer:
          'My first suspect is that the warm-up did not look like production. C2 optimises for what it saw: if warm-up only sent one message type, call sites were inlined for that one implementation, and when real traffic brings others the code hits an uncommon trap, is deoptimised and has to be compiled again. The second possibility is coverage, where paths the warm-up never touched are still interpreted, or the warm-up was too short to reach C2 at all. I would look at deoptimisation and compilation events in a flight recording from an affected instance and then make the warm-up replay a sample of real request shapes.',
      },
      {
        prompt: 'An instance that has been running for days suddenly becomes several times slower and stays slow, with no deployment. The log contains "CodeCache is full. Compiler has been disabled." Explain.',
        difficulty: 'expert',
        keyPoints: [
          'Compiled code lives in a bounded code cache (240 MB reserved by default with tiered compilation)',
          'When it fills, compilation stops; new or deoptimised methods run in the interpreter',
          'Causes: very large code bases, heavy run-time code generation, class loader churn producing ever new methods',
          'Mitigate by sizing ReservedCodeCacheSize and monitoring code cache usage; fix the churn at the source',
        ],
        modelAnswer:
          'JIT output is stored in the code cache, which has a fixed maximum, 240 megabytes by default with tiered compilation. If it fills up, the JVM stops compiling, so anything not yet compiled, and anything that gets deoptimised afterwards, runs in the interpreter from then on. That is why the instance becomes slow and does not recover. It usually means either a very large application or something generating code continuously, for example dynamically created classes or scripts. I would monitor code cache occupancy, raise ReservedCodeCacheSize if the application is simply big, and look for class generation churn if the usage keeps growing.',
      },
    ],
    prerequisites: ['Bytecode versus machine code', 'Readiness probes and rolling updates'],
    versions: [
      {
        tech: 'Java',
        range: '8+',
        note: 'Tiered compilation is the default since Java 8. AppCDS: JDK 10 (JEP 310). Ahead-of-time class loading and linking: JDK 24 (JEP 483). Method profiles in the ahead-of-time cache: JDK 25 (JEP 515).',
      },
    ],
    references: [
      {
        title: 'Java HotSpot Virtual Machine Performance Enhancements (Java SE 21)',
        url: 'https://docs.oracle.com/en/java/javase/21/vm/java-hotspot-virtual-machine-performance-enhancements.html',
        kind: 'official',
      },
      { title: 'JEP 483: Ahead-of-Time Class Loading & Linking', url: 'https://openjdk.org/jeps/483', kind: 'spec' },
      { title: 'Class Data Sharing (Java SE 21, HotSpot Virtual Machine Guide)', url: 'https://docs.oracle.com/en/java/javase/21/vm/class-data-sharing.html', kind: 'official' },
      { title: 'Java Performance, 2nd edition (Oaks)', kind: 'book', locator: 'Chapter 4: Working with the JIT Compiler' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
