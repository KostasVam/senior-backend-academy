import { code, defineQuestions } from '@/content/define'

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
        text: 'The footprint is the heap **plus** native areas, and `-Xmx` caps only the heap. Lower the maximum heap or raise the limit.',
        rationale:
          'Correct. About 500 MiB should remain for non-heap memory. Committed memory is already 2040 MiB with the heap at 1536 MiB, and the heap is allowed to grow by another 264 MiB. Non-heap areas need about 500 MiB here. The kernel kills the process when the limit is crossed; the JVM never gets the chance to throw.',
      },
      {
        id: 'heap-leak',
        text: 'The Java heap is leaking. Capture a heap dump with `jcmd GC.heap_dump` and look for the dominant retained objects.',
        rationale:
          'A heap leak ends in `java.lang.OutOfMemoryError: Java heap space` and, with this flag, a heap dump. Here the live set is stable at half of the maximum heap and no error was thrown.',
      },
      {
        id: 'metaspace',
        text: 'Metaspace is leaking, as its 1160 MiB reservation shows. Cap it with `-XX:MaxMetaspaceSize=128m` to stop the growth.',
        rationale:
          'Reserved address space costs nothing; most of it is the 1 GiB compressed class space reservation. Only 141 MiB is committed. A cap below real usage would produce `OutOfMemoryError: Metaspace`, not fix the kill.',
      },
      {
        id: 'threads',
        text: 'The 212 thread stacks consume 214 MiB of the container limit. Reduce `-Xss` to shrink them.',
        rationale:
          'Stacks are reserved at their maximum size but only touched pages are committed: 36 MiB here. Halving `-Xss` would save little and risks `StackOverflowError`.',
      },
      {
        id: 'container-support',
        text: 'The JVM sizes itself from the host\'s memory, not the container\'s. Enable `-XX:+UseContainerSupport` so that it reads the limit.',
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
        text: 'It stores a plugin object in a `ThreadLocal` on a thread of the host\'s shared pool, and never calls `remove()`.',
        rationale:
          'Correct. The pool thread outlives the plugin. Its thread-local map holds the value, the value references its class, and every class references its defining loader.',
      },
      {
        id: 'listener',
        text: 'It registers a plugin-class listener with a host-owned event bus, and `stop()` does not deregister it.',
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
        text: 'It keeps a large cache of its own objects in a `static final` field, and static fields are GC roots that pin the loader.',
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
        text: 'The host instantiated the plugin entry point with `Class.forName(name, true, loader)`, which registers the class in a JVM-wide table that pins its loader.',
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
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06', fingerprint: '8bb880939bf7f180', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against JLS SE 21 section 12.7 (a class is unloaded if and only if its loader is reclaimable); the `jit` option keeps its earlier reviewed wording, because the reworded JIT detail had no readable primary source.' },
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
  {
    id: 'java-runtime-004',
    tags: ['class-initialization', 'constant-variables', 'constructors', 'virtual-dispatch'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'When classes are initialised and what a superclass constructor sees',
    prompt: 'The program runs without any system properties set. What does it print? The seven values appear one per line in the real output.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class InitOrder {

              static class Config {
                  static final String NAME = "pricing";
                  static final String REGION = System.getProperty("region", "eu");

                  static {
                      System.out.println("Config init");
                  }
              }

              static class Base {
                  static {
                      System.out.println("Base static");
                  }

                  Base() {
                      System.out.println("Base() limit=" + limit());
                  }

                  int limit() {
                      return -1;
                  }
              }

              static class Child extends Base {
                  static {
                      System.out.println("Child static");
                  }

                  private int max = 10;

                  Child() {
                      System.out.println("Child() limit=" + limit());
                  }

                  @Override
                  int limit() {
                      return max;
                  }
              }

              public static void main(String[] args) {
                  System.out.println(Config.NAME);
                  System.out.println(Config.REGION);
                  new Child();
              }
          }
        `,
        expectedOutput: 'pricing\nConfig init\neu\nBase static\nChild static\nBase() limit=0\nChild() limit=10\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`pricing`, `Config init`, `eu`, `Base static`, `Child static`, `Base() limit=0`, `Child() limit=10`',
        rationale:
          'Correct. Reading a compile-time constant does not initialise `Config`; reading `REGION` does. Superclasses are initialised first, and the overridden `limit()` runs during the `Base` constructor, before `max` has been assigned.',
      },
      {
        id: 'b',
        text: '`Config init`, `pricing`, `eu`, `Base static`, `Child static`, `Base() limit=0`, `Child() limit=10`',
        rationale:
          '`NAME` is a `static final` field of type `String` initialised with a constant expression. The compiler copies the value into `main`, so reading it never touches `Config`.',
      },
      {
        id: 'c',
        text: '`pricing`, `Config init`, `eu`, `Base static`, `Child static`, `Base() limit=10`, `Child() limit=10`',
        rationale:
          'Field initialisers of `Child` run after the `Base` constructor returns. While `Base()` runs, `max` still has its default value 0.',
      },
      {
        id: 'd',
        text: '`pricing`, `Config init`, `eu`, `Base static`, `Child static`, `Base() limit=-1`, `Child() limit=10`',
        rationale:
          'Unlike C++, Java dispatches virtual calls on the run-time class even inside a constructor, so `Base()` calls the `Child` override.',
      },
      {
        id: 'e',
        text: '`pricing`, `Config init`, `eu`, `Child static`, `Base static`, `Base() limit=0`, `Child() limit=10`',
        rationale: 'Initialising a class first initialises its superclass, so the static block of `Base` runs before that of `Child`.',
      },
    ],
    answer: 'a',
    explanation:
      'Three rules produce this output.\n\n**When a class is initialised (JLS 12.4.1).** A class is initialised on first active use: creating an instance, calling a static method, or reading or writing a static field, **unless the field is a constant variable**. `NAME` is `static final`, of type `String` and initialised with a constant expression, so the compiler inlines `"pricing"` into `main`, and `Config` is not touched. `REGION` is computed at run time, so reading it triggers initialisation: the static initialisers run in textual order and print `Config init` before the value is returned.\n\n**Superclass first (JLS 12.4.2).** Before `Child` is initialised, `Base` is initialised. Static blocks print `Base static`, then `Child static`.\n\n**Instance creation order (JLS 12.5).** `new Child()` allocates the object with all fields at default values, then calls `Child()`, whose first action is the implicit `super()`. Only after `Base()` returns do `Child`\'s field initialisers run (`max = 10`) and then the rest of the `Child()` body. `Base()` calls `limit()`, which is dispatched to the `Child` override and reads `max` while it is still 0.\n\nA detail worth knowing: if `max` were declared `private final int max = 10`, it would be a constant variable, the read would be inlined, and `Base()` would print 10.',
    productionImplications:
      'Calling overridable methods from constructors exposes half-initialised objects: fields read as 0 or `null`, validation runs on defaults, and in frameworks a subclass proxy can see uninitialised state. Keep constructors to assignments, or make the called methods `private` or `final`. Constant inlining has a deployment consequence too: changing the value of a public `static final` constant in a library does not change callers until they are recompiled. Lazy class initialisation is also what makes the holder idiom (`private static class Holder { static final X INSTANCE = ... }`) a thread-safe lazy singleton.',
    misconceptions: [
      {
        claim: 'Any access to a static field initialises its class.',
        correction:
          'Reading a constant variable (a `static final` primitive or `String` with a constant initialiser) does not, because the compiler inlines the value at the use site.',
      },
      {
        claim: 'Inside a constructor, calls to overridable methods go to the class being constructed.',
        correction: 'Java always dispatches on the run-time class, so the subclass override runs before the subclass constructor has initialised its fields.',
      },
    ],
    modelAnswer:
      'It prints pricing first without initialising Config, because NAME is a compile-time constant and the compiler inlines it. Reading REGION is a real static field access, so Config is initialised then, and Config init is printed before eu. new Child initialises Base before Child, so the two static blocks come in that order. Then the Base constructor runs before Child has assigned its field, and the virtual call goes to the Child override, which still sees max as zero. After super returns, max becomes ten and the Child constructor prints ten. The practical lesson is not to call overridable methods from a constructor.',
    followUps: [
      {
        prompt: 'Why is the holder idiom a thread-safe lazy singleton without any `volatile` or locking in your code?',
        difficulty: 'intermediate',
        keyPoints: [
          'The nested `Holder` class is initialised only when `getInstance()` first reads `Holder.INSTANCE`',
          'Class initialisation is performed under an initialisation lock by the JVM (JLS 12.4.2), so only one thread runs the static initialiser',
          'Other threads wait and then see the fully initialised state, with a happens-before edge',
          'Caveat: if the initialiser throws, the class is unusable for the rest of the JVM\'s life',
        ],
      },
      {
        prompt: 'Two classes each read a static field of the other in their static initialisers, and two threads trigger them at the same time. What can happen?',
        difficulty: 'expert',
        keyPoints: [
          'Each thread holds the initialisation of one class and waits for the other: a class initialisation deadlock',
          'The threads show as RUNNABLE or waiting in `<clinit>` frames, and the JVM\'s deadlock detection does not report it as a monitor deadlock',
          'In a single thread the same cycle does not deadlock, but one class observes the other\'s fields at default values',
          'Avoid cycles between static initialisers; keep them small and free of cross-class dependencies',
        ],
      },
    ],
    prerequisites: ['Static and instance initialisers', 'Constructor chaining', 'Virtual method dispatch'],
    versions: [{ tech: 'Java', range: '1.0+' }],
    references: [
      {
        title: 'Java Language Specification, section 12.4.1: When Initialization Occurs',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.4.1',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 12.5: Creation of New Class Instances',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.5',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 4.12.4: final Variables (constant variables)',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.12.4',
        kind: 'spec',
      },
    ],
    hints: ['Is `Config.NAME` a constant variable?', 'When do the field initialisers of `Child` run relative to the `Base` constructor?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-runtime-005',
    tags: ['class-initialization', 'noclassdeffounderror', 'exceptionininitializererror', 'startup-failures'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A class that cannot be initialised on every request',
    prompt:
      'Since a deployment at 08:00, every invoice request on a JDK 21 service fails. The log shows the excerpt below about 18,000 times; the first occurrence on a request thread is at 08:00:09. The jar containing `com.example.billing.TaxTables` is present in the container image, and the previous release, which used the same jar, was healthy.\n\nWhich reading of the log and which action are correct?',
    exhibits: [
      {
        id: 'log',
        kind: 'code',
        language: 'plaintext',
        title: 'Application log (excerpt)',
        code: code`
          2026-11-30T09:14:31.877Z ERROR [http-nio-8080-exec-7] c.e.b.InvoiceController - Request failed
          java.lang.NoClassDefFoundError: Could not initialize class com.example.billing.TaxTables
              at com.example.billing.InvoiceService.totalFor(InvoiceService.java:57)
              at com.example.billing.InvoiceController.create(InvoiceController.java:31)
              ...
          Caused by: java.lang.ExceptionInInitializerError: Exception java.lang.NumberFormatException: For input string: "19%" [in thread "main"]
              at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
              at java.base/java.lang.Integer.parseInt(Integer.java:662)
              at java.base/java.lang.Integer.parseInt(Integer.java:778)
              at com.example.billing.TaxTables.<clinit>(TaxTables.java:14)
              at com.example.billing.StartupWarmup.run(StartupWarmup.java:22)
              ...
        `,
      },
    ],
    options: [
      {
        id: 'static-init',
        text: 'Its static initialiser failed once, on `main` at start-up, and the class is now unusable in this JVM. Fix the parsed value and restart.',
        rationale:
          'Correct. "Could not initialize class" means the class was found and loaded, but an earlier initialisation attempt failed. The JVM marks it erroneous and never retries; the cause line shows the original failure in thread `main`.',
      },
      {
        id: 'classpath',
        text: 'The class is missing from the run-time classpath or comes from a different jar version. Compare the image\'s classpath with the build.',
        rationale:
          'A class that cannot be found produces `NoClassDefFoundError: com/example/billing/TaxTables` caused by `ClassNotFoundException`. Here the JVM found the class and ran its static initialiser.',
      },
      {
        id: 'retry',
        text: 'The JVM retries initialisation on every use, and it keeps failing because a dependency is still unavailable. Retry the first call with backoff.',
        rationale:
          'Initialisation is attempted once. After it fails the class stays in the erroneous state, and every later use throws `NoClassDefFoundError` immediately without running the initialiser again.',
      },
      {
        id: 'unloaded',
        text: 'The GC unloaded `TaxTables` under metaspace pressure, and reloading it fails. Raise `-XX:MaxMetaspaceSize`.',
        rationale:
          'Classes of the application class loader are never unloaded while the loader is alive, and a metaspace shortage is reported as `OutOfMemoryError: Metaspace`.',
      },
      {
        id: 'loader',
        text: 'Request threads have a different context class loader from `main`, which cannot see the class. Set the context class loader on the request pool.',
        rationale:
          'Static references such as `TaxTables.rate()` in `InvoiceService` are resolved by the defining loader of `InvoiceService`, not the thread\'s context class loader, and that loader clearly found the class.',
      },
    ],
    answer: 'static-init',
    explanation:
      'Class initialisation runs at most once per class and class loader (JLS 12.4.2). If the static initialiser completes abruptly:\n\n1. The thread that triggered it gets an `ExceptionInInitializerError` wrapping the original exception (for a checked exception or `RuntimeException`; an `Error` propagates as itself).\n2. The class is marked **erroneous**.\n3. Every later attempt to use it, on any thread, fails immediately with `NoClassDefFoundError: Could not initialize class ...`. The initialiser is not run again.\n\nHere `TaxTables` parses a tax rate during static initialisation and receives `"19%"`, presumably from configuration changed in the deployment. The first use happened in a start-up warm-up on `main`. Since JDK 18 (and in recent JDK 17 updates) the JVM records that first failure and attaches it as the cause of later `NoClassDefFoundError`s, which is the `Caused by: ... [in thread "main"]` line. On older JDKs the `NoClassDefFoundError` has no cause and the original `ExceptionInInitializerError` has to be found in the earliest log lines after start-up.\n\nThe only way out is a new JVM with a working initialiser: correct the configuration and restart. The durable fix is to keep fallible work, such as parsing configuration or calling remote services, out of static initialisers.',
    productionImplications:
      'A failing static initialiser converts one bad value into a permanently broken process that still passes liveness checks, and its real cause is logged once, often during start-up, while the misleading `NoClassDefFoundError` floods the logs. Load and validate configuration explicitly at start-up and fail the start-up (and the readiness probe) when it is invalid, so a rolling deployment stops at the first instance. When triaging, read "Could not initialize class" as "look for the first failure", and "NoClassDefFoundError: a/b/C" with `ClassNotFoundException` as a packaging problem.',
    misconceptions: [
      {
        claim: '`NoClassDefFoundError` always means the class is missing from the classpath.',
        correction:
          'With the message "Could not initialize class", the class was found; its static initialisation failed earlier. Only the variant caused by `ClassNotFoundException` means it could not be found.',
      },
      {
        claim: 'If static initialisation fails, the JVM will try again the next time the class is used.',
        correction: 'The class stays in the erroneous state for the lifetime of its class loader. Only a new JVM (or a new class loader) gets another attempt.',
      },
    ],
    modelAnswer:
      'The class was found and loaded; what failed is its static initialiser. The caused-by line shows it: on the main thread during start-up, TaxTables tried to parse "19%" as an integer and threw. When a static initialiser fails, the JVM marks the class as erroneous and never runs it again, so every later use on any thread throws NoClassDefFoundError with "Could not initialize class". So this is not a classpath problem, and retrying will not help. I would fix the value, probably configuration changed in the deployment, and restart. Longer term I would move configuration parsing out of static initialisers into explicit start-up validation that fails readiness, so the rollout stops at the first bad instance.',
    followUps: [
      {
        prompt: 'On an older JDK the `NoClassDefFoundError` has no cause and the start-up logs have rotated away. How do you find the original failure?',
        difficulty: 'intermediate',
        keyPoints: [
          'Restart one instance with log retention or console capture and look for the first `ExceptionInInitializerError`',
          'Reproduce locally with the same configuration and environment variables',
          'Read the class\'s static initialisers and static field initialisers for fallible calls',
          'A debugger or `-Xlog:class+init` (where available) can show initialisation failures',
        ],
      },
      {
        prompt: 'Why is a remote call in a static initialiser worse than a remote call in a Spring `@PostConstruct` method?',
        difficulty: 'advanced',
        keyPoints: [
          'A failing static initialiser makes the class unusable until the JVM restarts; a bean failure fails the context start-up visibly',
          'Static initialisation runs on whichever thread first touches the class, possibly a request thread, holding the init lock while others block',
          'Static state cannot be replaced in tests or reconfigured',
          'Explicit lifecycle methods can be retried, timed out and reported through health checks',
        ],
      },
    ],
    prerequisites: ['Class loading and initialisation', 'Static initialisers', 'Reading stack traces'],
    versions: [
      { tech: 'Java', range: '18+', note: 'The original initialisation failure is attached as the cause of later NoClassDefFoundErrors since JDK 18 (also present in recent JDK 17 updates).' },
    ],
    references: [
      {
        title: 'Java Language Specification, section 12.4.2: Detailed Initialization Procedure',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.4.2',
        kind: 'spec',
      },
      {
        title: 'ExceptionInInitializerError (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ExceptionInInitializerError.html',
        kind: 'official',
      },
      {
        title: 'NoClassDefFoundError (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/NoClassDefFoundError.html',
        kind: 'official',
      },
    ],
    hints: ['Does "Could not initialize class" say the class was not found?', 'In which thread did the original exception happen, and when?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-runtime-006',
    tags: ['jvm-memory-areas', 'stack', 'heap', 'metaspace', 'code-cache'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Where the JVM keeps each kind of data',
    prompt: 'Match each piece of data in a running HotSpot JVM (Java 17 or later) to the memory area where it lives.',
    left: [
      { id: 'locals', text: 'The `int` and reference local variables of a method that is currently executing' },
      { id: 'object', text: 'An `ArrayList` created with `new` and stored in a field of a singleton service' },
      { id: 'class-meta', text: 'The bytecode, method metadata and runtime constant pool of a loaded class' },
      { id: 'jit-code', text: 'Machine code produced by the C2 compiler for a hot method' },
      { id: 'direct', text: 'The contents of a buffer obtained from `ByteBuffer.allocateDirect(1 << 20)`' },
    ],
    right: [
      { id: 'stack', text: 'The frame of the executing thread on its Java stack' },
      { id: 'heap', text: 'The Java heap' },
      { id: 'metaspace', text: 'Metaspace (native memory)' },
      { id: 'code-cache', text: 'The code cache' },
      { id: 'native-direct', text: 'Native memory outside the heap, limited by `-XX:MaxDirectMemorySize`' },
      { id: 'permgen', text: 'The permanent generation of the heap' },
      { id: 'class-space-heap', text: 'A compressed class space inside the Java heap' },
    ],
    pairs: { locals: 'stack', object: 'heap', 'class-meta': 'metaspace', 'jit-code': 'code-cache', direct: 'native-direct' },
    explanation:
      'A JVM process has several distinct memory areas, and each is sized and fails differently:\n\n- **Java stacks**: one per thread. Each method invocation pushes a frame with its local variables, operand stack and return information. Local primitives and references live there; the objects they refer to do not. Exhaustion: `StackOverflowError`.\n- **Java heap**: every object and array created with `new` that escapes the method, here an `ArrayList` reachable from a long-lived service. Managed by the garbage collector, bounded by `-Xmx`.\n- **Metaspace**: class metadata (bytecode, method structures, constant pools), allocated in native memory per class loader since Java 8. The compressed class space, when enabled, is part of metaspace, not of the heap.\n- **Code cache**: machine code generated by the JIT compilers, bounded by `-XX:ReservedCodeCacheSize`.\n- **Direct buffers**: memory allocated outside the heap for NIO, so the operating system can do I/O without copying. Only a small `DirectByteBuffer` object lives on the heap; the memory itself is native and is limited by `-XX:MaxDirectMemorySize`.\n\nThe permanent generation, which held class metadata inside the heap, was removed in Java 8 (JEP 122).',
    productionImplications:
      'Knowing the areas tells you which limit an error points at: `OutOfMemoryError: Java heap space`, `Metaspace`, `Direct buffer memory` and `unable to create native thread` each have different causes and fixes, and a container OOM kill without any of them points at the total of all areas exceeding the limit. Size the container for heap plus metaspace, code cache, thread stacks, GC structures and direct memory, and use Native Memory Tracking (`-XX:NativeMemoryTracking=summary`) to see the breakdown. Netty and other NIO-heavy libraries make direct memory a common surprise.',
    misconceptions: [
      {
        claim: 'Objects created inside a method are allocated on that thread\'s stack.',
        correction:
          'Objects live on the heap; the stack holds only the reference. HotSpot can eliminate allocations of non-escaping objects through scalar replacement, but it does not move whole objects to the stack.',
      },
      {
        claim: 'Class metadata is part of the heap, so `-Xmx` limits it.',
        correction: 'Since Java 8 it lives in metaspace, in native memory, which is unbounded by default unless `-XX:MaxMetaspaceSize` is set.',
      },
    ],
    modelAnswer:
      'Local variables, including references, live in the frame on the thread\'s stack. The ArrayList and everything else created with new and kept beyond the method live on the heap. Class metadata, the bytecode and constant pool, lives in metaspace, which is native memory since Java 8 when PermGen was removed. JIT-compiled code goes into the code cache. And a direct ByteBuffer only has a small object on the heap; the buffer memory itself is native, bounded by MaxDirectMemorySize. That map matters because each area has its own limit and its own OutOfMemoryError message.',
    followUps: [
      {
        prompt: 'Where do static fields and interned strings live in a current HotSpot JVM?',
        difficulty: 'intermediate',
        keyPoints: [
          'Static field values are stored with the `java.lang.Class` mirror object, which is on the heap',
          'Interned strings and string literals are ordinary heap objects referenced from the string table',
          'Both moved out of the permanent generation before it was removed',
          'So they are bounded by `-Xmx` and collected like other objects when unreachable',
        ],
      },
      {
        prompt: 'A service using an NIO-based HTTP client fails with `OutOfMemoryError: Cannot reserve ... bytes of direct buffer memory` while the heap is half empty. Explain and fix.',
        difficulty: 'advanced',
        keyPoints: [
          'Direct buffers are freed only when their small heap objects are collected, or explicitly by pooling libraries',
          'With a large, quiet heap, collections are rare, so native memory piles up until the direct limit is hit',
          'The JDK triggers a `System.gc()` before failing, which does not help with `-XX:+DisableExplicitGC`',
          'Fix leaks of pooled buffers, size `MaxDirectMemorySize` deliberately, and do not disable explicit GC in NIO-heavy services',
        ],
      },
    ],
    prerequisites: ['Threads', 'Garbage collection basics'],
    versions: [{ tech: 'Java', range: '8+', note: 'Metaspace replaced the permanent generation in Java 8 (JEP 122).' }],
    references: [
      {
        title: 'Java Virtual Machine Specification, section 2.5: Run-Time Data Areas',
        url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.5',
        kind: 'spec',
      },
      { title: 'JEP 122: Remove the Permanent Generation', url: 'https://openjdk.org/jeps/122', kind: 'spec' },
      {
        title: 'ByteBuffer: Direct versus non-direct buffers (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/ByteBuffer.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'java-runtime-007',
    tags: ['jit', 'implicit-exceptions', 'stack-traces', 'helpful-npe', 'diagnostics'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Null pointer exceptions that lose their stack traces',
    prompt:
      'A JDK 21 service logs every failed refund with `log.error("Refund failed for order {}", orderId, e)`. After a restart the errors carry a detailed message and a full stack trace. A few hours later the same failures are logged with nothing but the exception class name. No configuration or code changed in between, and the logging setup prints full stack traces for all other exceptions.\n\nWhat explains the change?',
    exhibits: [
      {
        id: 'log',
        kind: 'code',
        language: 'plaintext',
        title: 'Application log, same day',
        code: code`
          09:02:11.405 ERROR [exec-3] c.e.r.RefundHandler - Refund failed for order 81723
          java.lang.NullPointerException: Cannot invoke "String.length()" because "reference" is null
              at com.example.refunds.ReferenceValidator.check(ReferenceValidator.java:28)
              at com.example.refunds.RefundHandler.handle(RefundHandler.java:64)
              ...

          14:47:52.118 ERROR [exec-11] c.e.r.RefundHandler - Refund failed for order 90341
          java.lang.NullPointerException
        `,
      },
    ],
    options: [
      {
        id: 'fast-throw',
        text: 'The JIT recompiled the hot throwing method to reuse a preallocated `NullPointerException`, which has no stack trace and no message.',
        rationale:
          'Correct. HotSpot\'s `-XX:+OmitStackTraceInFastThrow` is on by default. Hot sites that repeatedly throw implicit exceptions switch to a shared preallocated instance, which has an empty stack trace and a `null` message.',
      },
      {
        id: 'logger',
        text: 'The logging framework stops printing stack traces for an exception it has already logged many times, to protect the disk.',
        rationale:
          'The message is missing too, and the logger only prints what `getMessage()` returns. The change happens inside the exception object, not in the appender.',
      },
      {
        id: 'helpful-off',
        text: 'Helpful NullPointerException messages are switched off automatically once the JIT is active, and the stack trace is dropped with them.',
        rationale:
          'Helpful messages are computed on demand by `getMessage()` and stay enabled. They are missing here because this exception object was never thrown with a stack trace or bytecode location to analyse.',
      },
      {
        id: 'depth',
        text: 'The call stack grew deeper than `-XX:MaxJavaStackTraceDepth`, so the JVM discarded the trace.',
        rationale:
          'That option truncates a trace to a maximum number of frames (1024 by default); it does not remove the trace entirely or the message.',
      },
      {
        id: 'explicit',
        text: 'These later errors are a different bug: a library throws `new NullPointerException()` explicitly, and explicitly created exceptions have no stack trace.',
        rationale:
          'A `Throwable` fills in its stack trace when it is constructed, whoever creates it. An explicit `throw new NullPointerException()` still has a full trace.',
      },
    ],
    answer: 'fast-throw',
    explanation:
      'HotSpot treats exceptions that the JVM itself raises from bytecode, such as `NullPointerException`, `ArithmeticException`, `ArrayIndexOutOfBoundsException`, `ArrayStoreException` and `ClassCastException`, as **implicit exceptions**. Creating each one with a stack trace is expensive. When C2 sees that a particular site in a compiled method throws the same implicit exception repeatedly, it can recompile the method to throw a **preallocated exception object** instead. That object has no stack trace, and because it was not created at a specific bytecode, it has no helpful NPE message either: `getMessage()` returns `null`.\n\nThis is controlled by `-XX:+OmitStackTraceInFastThrow`, which is on by default. Reproducing it is easy: a loop that calls `s.length()` on `null` and catches the exception gets traces at first and, after a few thousand iterations on JDK 21, an exception whose `getStackTrace()` is empty. With `-XX:-OmitStackTraceInFastThrow` it never happens.\n\nThe early log entries therefore show the real location (`ReferenceValidator.check`, line 28), and the later ones are the same failure after the method became hot.',
    productionImplications:
      'Stack-less exceptions appear exactly when a failure is frequent, which is when you most need to know where it comes from. When you see them, search the logs for the first occurrences after the last restart, which still carry the trace. Many teams run with `-XX:-OmitStackTraceInFastThrow` in production; the cost is building stack traces for every implicit exception, which matters only if a hot path throws them in large numbers, and that is a bug worth fixing anyway. Error dashboards that group by message also split one problem into "with message" and "without message" groups.',
    misconceptions: [
      {
        claim: 'Every exception in Java has a stack trace unless the code disables it.',
        correction:
          'The JIT can replace implicit exceptions at hot throw sites with preallocated instances that have no trace and no message, by default.',
      },
      {
        claim: 'Once the stack traces disappear, the location of the bug is lost.',
        correction:
          'The first occurrences after each restart still have full traces, and disabling the optimisation with `-XX:-OmitStackTraceInFastThrow` restores them permanently.',
      },
    ],
    modelAnswer:
      'This is the JIT\'s fast-throw optimisation. Once a compiled method throws the same implicit exception, like a null dereference, many times from one site, C2 recompiles it to throw a preallocated NullPointerException. That object has no stack trace and no helpful message, so the log only shows the class name. It is on by default through OmitStackTraceInFastThrow. To find the location I look at the first occurrences after the last restart, which still have the full trace, here ReferenceValidator line twenty-eight. In production I usually run with minus OmitStackTraceInFastThrow, because the cost only matters if a hot path throws constantly, and that is a bug in itself.',
    followUps: [
      {
        prompt: 'What does it cost to create an exception, and how do some libraries make exceptions cheap on purpose?',
        difficulty: 'advanced',
        keyPoints: [
          'The main cost is `fillInStackTrace`, which walks the stack; deeper stacks cost more',
          'The constructor `Throwable(message, cause, enableSuppression, writableStackTrace)` with `writableStackTrace=false` skips it',
          'Some libraries also reuse a preallocated exception for control flow',
          'Cheap exceptions trade diagnosability for speed; use them only for expected, high-frequency signals',
        ],
      },
      {
        prompt: 'How do helpful NullPointerException messages find the variable name, and when do they show `<local4>` instead?',
        difficulty: 'expert',
        keyPoints: [
          'The JVM analyses the bytecode at the failing instruction lazily, when `getMessage()` is first called',
          'Names of locals and parameters come from the `LocalVariableTable`, present only when compiled with `-g` (build tools do this by default)',
          'Without it, the message uses slot numbers such as `<local4>` or `<parameter1>`',
          'Enabled by default since JDK 15; controlled by `-XX:+ShowCodeDetailsInExceptionMessages`',
        ],
      },
    ],
    prerequisites: ['JIT compilation', 'Exceptions and stack traces'],
    versions: [
      { tech: 'Java', range: '17 to 25', note: '`OmitStackTraceInFastThrow` is on by default. Helpful NullPointerException messages (JEP 358) are on by default since JDK 15.' },
    ],
    references: [
      { title: 'JEP 358: Helpful NullPointerExceptions', url: 'https://openjdk.org/jeps/358', kind: 'spec' },
      {
        title: 'Throwable (Java SE 21 API): constructor with writableStackTrace',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Throwable.html',
        kind: 'official',
      },
      { title: 'The java command (Java SE 21): ShowCodeDetailsInExceptionMessages', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html', kind: 'official' },
    ],
    hints: ['The message disappeared along with the trace. What object could have neither?', 'What does the JIT do with code paths that throw very often?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-runtime-008',
    tags: ['jit', 'escape-analysis', 'scalar-replacement', 'allocation'],
    difficulty: 'advanced',
    format: 'true-false',
    interaction: 'boolean',
    title: 'What escape analysis does with non-escaping objects',
    prompt:
      'When escape analysis in HotSpot\'s C2 compiler proves that an object does not escape a compiled method, the JVM allocates that object as a whole on the thread\'s stack instead of on the heap.',
    answer: false,
    explanation:
      'HotSpot does not perform stack allocation. Its HotSpot performance guide states this explicitly: the server compiler "does not replace a heap allocation with a stack allocation for objects that do not globally escape".\n\nWhat C2 does instead, after inlining, is:\n\n- **Scalar replacement**: an object that does not escape at all (`NoEscape`) is broken into its fields, which become ordinary local values in registers or stack slots. The allocation disappears entirely; there is no object anywhere.\n- **Lock elision**: synchronisation on objects that do not escape the thread is removed.\n\nThe difference matters. Scalar replacement only works when the compiler can see every use of the object, which in practice depends on **inlining**: if the object is passed to a method that is not inlined, it escapes as an argument and is allocated on the heap normally. It also fails for objects that flow into merges the compiler cannot split, or arrays indexed with unknown values. Objects that are only partly non-escaping are allocated on the heap like any other.',
    productionImplications:
      'Escape analysis is why small temporary objects (iterators, lambdas, `Optional`, tuples) are often free in hot code, and why micro-benchmarks of allocation can be misleading. But it is fragile: a method growing beyond inlining limits, a megamorphic call, or a debugging agent can make allocations reappear. Measure allocation with JFR or an allocation profiler rather than assuming it is optimised away, and remember that allocation in a TLAB is cheap anyway; the cost of garbage is in collection pressure, not in the `new` itself.',
    misconceptions: [
      {
        claim: 'The JVM puts short-lived objects on the stack.',
        correction:
          'HotSpot allocates objects on the heap, usually in a thread-local allocation buffer. Escape analysis can remove the allocation entirely by scalar replacement, which is different from moving the object to the stack.',
      },
      {
        claim: 'Escape analysis works on any object that does not leave the method in the source code.',
        correction: 'It works on compiled code after inlining. An object passed to a method that is not inlined counts as escaping.',
      },
    ],
    modelAnswer:
      'False. HotSpot does not stack-allocate objects; the HotSpot documentation says so directly. What C2 does with an object that provably does not escape is scalar replacement: it removes the allocation and keeps the fields as plain local values in registers or stack slots, and it can remove locks on objects that do not escape the thread. The key dependency is inlining, because the compiler has to see every use of the object, so an object passed into a method that is not inlined is allocated on the heap as usual.',
    followUps: [
      {
        prompt: 'A benchmark shows zero allocation for a method that creates a temporary record in a loop. In production JFR shows millions of those records allocated. What could explain the difference?',
        difficulty: 'advanced',
        keyPoints: [
          'In production the surrounding method may not be inlined (too large, megamorphic call site, different profile)',
          'Without inlining the record escapes as an argument and scalar replacement is impossible',
          'Code may still run in C1 or the interpreter for less hot paths',
          'Verify with JFR allocation events or `-XX:+PrintEscapeAnalysis` style diagnostics on a debug build, not by assumption',
        ],
      },
      {
        prompt: 'Why is a heap allocation in HotSpot cheap, and where does the real cost of short-lived objects show up?',
        difficulty: 'advanced',
        keyPoints: [
          'Each thread allocates by bumping a pointer in its own thread-local allocation buffer (TLAB), without locking',
          'Short-lived objects die in the young generation, and copying collectors spend time only on survivors',
          'The cost appears as more frequent young collections and higher memory bandwidth',
          'Large objects bypass TLABs and, in G1, may be humongous and allocated in the old generation',
        ],
      },
    ],
    prerequisites: ['JIT compilation and inlining', 'Heap allocation'],
    versions: [{ tech: 'Java', range: '6u23+', note: 'Escape analysis is enabled by default in C2 since Java 6u23.' }],
    references: [
      {
        title: 'Java HotSpot Virtual Machine Performance Enhancements (Java SE 21): Escape Analysis',
        url: 'https://docs.oracle.com/en/java/javase/21/vm/java-hotspot-virtual-machine-performance-enhancements.html',
        kind: 'official',
      },
      { title: 'Optimizing Java (Evans, Gough, Newland)', kind: 'book', locator: 'Chapter 10: Understanding JIT Compilation' },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'java-runtime-009',
    tags: ['jit', 'inlining', 'megamorphic-call-sites', 'type-profile', 'performance'],
    difficulty: 'expert',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A benchmark that slows down when a third fee type is added',
    prompt:
      'A JMH benchmark on JDK 21 measures a loop that calls `fee.apply(amount)` on each element of a list of `Fee` objects, where `Fee` is an interface with tiny implementations. The list always has the same size and its order is shuffled randomly. Only the mix of implementation classes changes between runs.\n\nWhich explanation fits the results?',
    exhibits: [
      {
        id: 'results',
        kind: 'table',
        title: 'Average time per call (warm, C2-compiled)',
        columns: ['Run', 'Classes at the call site', 'Share of calls', 'ns per call'],
        rows: [
          ['1', '`FlatFee`', '100%', 1.1],
          ['2', '`FlatFee`, `PercentFee`', '50% / 50%', 1.4],
          ['3', '`FlatFee`, `PercentFee`, `TieredFee`', '34% / 33% / 33%', 4.8],
          ['4', '`FlatFee`, `PercentFee`, `TieredFee`', '95% / 3% / 2%', 1.6],
        ],
        caption: 'Fictional measurements for illustration; the shape is typical of HotSpot.',
      },
    ],
    options: [
      {
        id: 'profile-inlining',
        text: 'C2 inlines sites that see one or two classes; with three evenly mixed it emits a real interface call, while in run 4 the dominant class is still inlined.',
        rationale:
          'Correct. Inlining is driven by the receiver type profile. Monomorphic and bimorphic sites are inlined with guards. Beyond that, C2 inlines only a receiver that dominates the profile (90% by default) and dispatches the rest virtually.',
      },
      {
        id: 'itable',
        text: 'Interface dispatch searches an itable whose cost grows with the number of loaded implementations, so each new class slows every call.',
        rationale:
          'Run 4 has the same three classes loaded as run 3 and is three times faster. The cost depends on what the call site sees, not on how many implementations exist.',
      },
      {
        id: 'deopt-loop',
        text: 'Adding the third class invalidated earlier optimisations, and the method keeps deoptimising and recompiling for the whole run.',
        rationale:
          'A deoptimisation is followed by recompilation with the updated profile, after which the code is stable. A permanent deoptimisation loop would show in JFR and would not depend on the class shares.',
      },
      {
        id: 'c1-only',
        text: 'C2 refuses to compile methods with call sites that see more than two receiver classes, so in run 3 the loop runs in C1 code.',
        rationale:
          'C2 compiles the method in every run; at a megamorphic site it emits a virtual or interface call instead of inlining. Run 4 shows that three classes alone do not prevent optimisation.',
      },
      {
        id: 'branch-prediction',
        text: 'The CPU cannot predict the indirect branch for a randomly ordered list; in run 4 the order is mostly predictable, so the compiled code is the same in all runs.',
        rationale:
          'Run 2 is just as random at 50% / 50% and stays fast. The jump happens exactly when a third class appears in significant share, which is what changes the compiled code.',
      },
    ],
    answer: 'profile-inlining',
    explanation:
      'C2 decides how to compile `fee.apply(amount)` from the **receiver type profile** that the interpreter and C1 collected at that call site:\n\n- **Monomorphic** (one class seen): the method is inlined behind a cheap class check. If another class appears later, the check fails and the code is deoptimised and recompiled.\n- **Bimorphic** (two classes): both implementations are inlined behind two checks.\n- **Megamorphic** (more classes): C2 emits a real virtual or interface call. Only if one receiver accounts for a large share of the profile (`TypeProfileMajorReceiverPercent`, 90 by default) does it inline that one behind a check and use the virtual call for the rest.\n\nThe real price of a megamorphic call is not the dispatch instruction but **lost inlining**: the tiny method bodies can no longer be merged into the loop, so constant folding, register allocation across the call and loop optimisations stop at the call boundary. That is why run 3 is several times slower while run 4, with the same three classes but one dominant, is almost as fast as run 2.\n\nClass hierarchy analysis adds another case: if only one implementation of an interface method is loaded at all, C2 can inline without consulting the profile, and deoptimise if another class is loaded later.',
    productionImplications:
      'Megamorphic call sites matter in the hot inner loops of parsers, serialisers, rule engines and stream pipelines, where a shared `Function` or visitor call sees many lambda classes. Symptoms are a hot method that does not speed up after warm-up and profiles dominated by `itable stub` or `vtable stub` frames. Remedies, in order: measure with JMH and a profiler that shows inlining decisions, restructure so each call site sees few types (split loops by type, or specialise code paths), and only then consider manual dispatch such as a `switch` over a sealed type. Benchmarks that use a single implementation can overstate real-world performance for exactly this reason.',
    misconceptions: [
      {
        claim: 'Interface calls are inherently slow in Java.',
        correction: 'Monomorphic and bimorphic interface calls are inlined and cost almost nothing. Only megamorphic sites pay for real dispatch and, more importantly, lose inlining.',
      },
      {
        claim: 'The JIT optimises a method based on the classes that exist in the application.',
        correction:
          'It mostly optimises per call site from the observed receiver types. The same interface can be fast at one site and megamorphic at another.',
      },
    ],
    modelAnswer:
      'This is the type profile driving inlining. C2 looks at which receiver classes a call site has seen. With one class it inlines behind a type check, with two it inlines both behind two checks, and that is runs one and two. With three classes in roughly equal shares the site is megamorphic, so C2 emits a real interface call, and what really costs is not the dispatch but that the small fee methods can no longer be inlined into the loop, so all the optimisations across that boundary are lost. Run four has the same three classes, but one of them makes up ninety-five percent, above the ninety percent threshold, so C2 still inlines that one and only the rare calls go through the slow path.',
    followUps: [
      {
        prompt: 'How would you confirm this explanation rather than infer it from timings?',
        difficulty: 'advanced',
        keyPoints: [
          'Print inlining decisions with `-XX:+UnlockDiagnosticVMOptions -XX:+PrintInlining`, which reports the call site as megamorphic or inlined',
          'Use a profiler that shows itable or vtable stubs and compiled versus inlined frames (for example async-profiler or JMH\'s perfasm)',
          'Vary only the class mix, as here, and keep data sizes and order constant',
          'Check JFR compilation and deoptimisation events for stability',
        ],
      },
      {
        prompt: 'A hot `stream().map(...).filter(...)` pipeline is used with many different lambdas across the code base. Why can that be slower than the same pipeline in a micro-benchmark?',
        difficulty: 'expert',
        keyPoints: [
          'The call sites inside the shared stream implementation see every lambda class used anywhere: they become megamorphic',
          'In a micro-benchmark only one lambda reaches them, so everything inlines into one tight loop',
          'Inlining of the outer call into the caller can recover specialisation, but only within inlining limits',
          'For critical loops a plain loop or a specialised method gives predictable code',
        ],
      },
    ],
    prerequisites: ['JIT compilation', 'Virtual dispatch', 'Inlining'],
    versions: [{ tech: 'Java', range: '8+', note: 'Behaviour of HotSpot C2; `TypeProfileMajorReceiverPercent` defaults to 90 on JDK 17 and 21.' }],
    references: [
      { title: 'The Black Magic of (Java) Method Dispatch (Shipilev)', url: 'https://shipilev.net/blog/2015/black-magic-method-dispatch/', kind: 'article' },
      { title: 'Java Performance, 2nd edition (Oaks)', kind: 'book', locator: 'Chapter 4: Working with the JIT Compiler' },
      { title: 'Optimizing Java (Evans, Gough, Newland)', kind: 'book', locator: 'Chapter 10: Understanding JIT Compilation' },
    ],
    hints: ['Runs 3 and 4 load the same classes. What differs between them?', 'What can the JIT do with a call when it knows the receiver class?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'java-runtime-010',
    tags: ['object-layout', 'memory-footprint', 'boxing', 'compressed-oops'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    unit: 'MB (10^6 bytes)',
    title: 'Heap footprint of a list of a million boxed longs',
    prompt:
      'A service keeps `List<Long> ids = new ArrayList<>(1_000_000)` filled with one million distinct values, all larger than 127. Estimate the heap retained by the list, its backing array and the `Long` objects together, in MB (10^6 bytes).\n\nAssume a 64-bit HotSpot JVM on JDK 21 with default settings and a heap below 32 GB: compressed object references (4 bytes each), a 12-byte object header, a 16-byte array header, objects aligned to 8 bytes, and no other object referencing the `Long` values.',
    expected: 28,
    fullWithinPct: 10,
    partialWithinFactor: 2,
    explanation:
      'Add up three parts.\n\n**The `Long` objects.** Each has a 12-byte header and an 8-byte `long` field: 20 bytes, rounded up to the 8-byte alignment: **24 bytes**. Values above 127 are not cached, so there are one million of them: 24,000,000 bytes.\n\n**The backing `Object[]`.** The list was created with capacity 1,000,000, so the array has exactly that many slots. A 16-byte header plus 1,000,000 references of 4 bytes: 4,000,016 bytes.\n\n**The `ArrayList` object.** A header plus `size`, `modCount` and the array reference: 24 bytes, negligible.\n\nTotal: 24,000,000 + 4,000,016 + 24 = 28,000,040 bytes, about **28 MB**. A `long[1_000_000]` holds the same data in 8,000,016 bytes, about 8 MB, so boxing costs a factor of 3.5 here. Measuring heap usage before and after filling such a list on JDK 21 gives 28.0 MB.\n\nTwo common mistakes: counting a `Long` as 8 or 16 bytes (ignoring the header or the padding), and forgetting the references in the array.',
    productionImplications:
      'Boxed collections are a frequent cause of large live sets in caches, in-memory indexes and batch jobs: every element costs a header, padding and a reference, and the objects are scattered across the heap, which also hurts cache locality and GC marking time. For large numeric data use primitive arrays, `LongStream`, or a primitive collection library, and measure with a heap histogram (`jcmd <pid> GC.class_histogram`) rather than guessing. Layout depends on settings: compact object headers (JDK 25, opt-in) shrink a `Long` to 16 bytes, and heaps of 32 GB or more lose compressed references, doubling the reference size.',
    misconceptions: [
      {
        claim: 'A `Long` takes 8 bytes, like the primitive it wraps.',
        correction: 'The object needs a header too. With a 12-byte header and 8-byte alignment, a `Long` occupies 24 bytes, three times the primitive.',
      },
      {
        claim: 'Setting `-Xmx` to 40 GB instead of 30 GB gives the application 10 GB more usable memory.',
        correction: 'Above about 32 GB compressed references are disabled, every reference doubles to 8 bytes, and much of the extra heap is consumed by the larger pointers.',
      },
    ],
    modelAnswer:
      'About twenty-eight megabytes. Each Long is a twelve-byte header plus an eight-byte field, which is twenty bytes padded to twenty-four, and there are a million of them because values above 127 are not cached: twenty-four megabytes. The backing array adds four bytes per reference with compressed oops, so four more megabytes, and the ArrayList object itself is negligible. A long array would be eight megabytes, so boxing costs three and a half times the memory here, before counting the cost of scattering a million small objects across the heap.',
    followUps: [
      {
        prompt: 'The list had been created with the default capacity and filled by `add` instead. How does the estimate change?',
        difficulty: 'intermediate',
        keyPoints: [
          'The backing array grows by about 50% each time it is full, so the final capacity is above the size',
          'For one million elements the last growth gives a capacity of 1,215,487 slots, about 4.9 MB instead of 4 MB',
          'Temporary copies during growth create garbage and possibly humongous allocations in G1',
          '`trimToSize()` or presizing avoids the slack',
        ],
      },
      {
        prompt: 'Which JVM options change object layout, and how would you verify the layout of a class rather than calculate it?',
        difficulty: 'advanced',
        keyPoints: [
          'Compressed references (`UseCompressedOops`), compressed class pointers, `ObjectAlignmentInBytes`, and compact object headers (`UseCompactObjectHeaders`, JDK 25)',
          'Field order and packing are chosen by the JVM, not by declaration order',
          'The JOL (Java Object Layout) tool prints the real layout and footprint of a class or object graph',
          'Heap histograms give per-class instance sizes from a running process',
        ],
      },
    ],
    prerequisites: ['Object headers', 'Compressed references', 'Autoboxing'],
    versions: [
      { tech: 'Java', range: '17 to 25', note: 'Sizes assume the default layout. Compact object headers (JEP 519, a product option in JDK 25, off by default) reduce the header to 8 bytes.' },
    ],
    references: [
      {
        title: 'Java HotSpot Virtual Machine Performance Enhancements (Java SE 21): Compressed Ordinary Object Pointer',
        url: 'https://docs.oracle.com/en/java/javase/21/vm/java-hotspot-virtual-machine-performance-enhancements.html',
        kind: 'official',
      },
      { title: 'JEP 519: Compact Object Headers', url: 'https://openjdk.org/jeps/519', kind: 'spec' },
      { title: 'Java Object Layout (JOL)', url: 'https://github.com/openjdk/jol', kind: 'official' },
    ],
    hints: ['A `Long` object is a header plus one `long` field, rounded up to a multiple of 8.', 'Do not forget one reference per element in the backing array.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'java-runtime-011',
    tags: ['process', 'pid', 'address-space', 'file-descriptors', 'jvm'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Starting the same program twice on one Linux host',
    prompt:
      'On a Linux host an operator runs `java -jar report-tool.jar` in one terminal and, while it is still running, starts the same command in a second terminal. The file `report-tool.jar` is on disk once. Which statement describes what exists now?',
    options: [
      {
        id: 'one-process',
        text: 'One process with two threads, because the operating system identifies a running program by the path of its file.',
        rationale:
          'A new process is created for each launch. Threads are created inside one process by that process; launching the file again never adds a thread to an existing one.',
      },
      {
        id: 'shared-memory',
        text: 'Two processes that share one address space, because both load the same file, so a static field set in one is visible in the other.',
        rationale:
          "Each process has its own virtual address space. Two JVMs have two separate heaps and separate static fields, even when they run the same bytes. Only processes that set up shared memory deliberately can see each other's data.",
      },
      {
        id: 'two-processes',
        text: 'Two processes, each with its own PID, virtual address space and table of open file descriptors, started from the same program.',
        rationale:
          'Correct. The file is only a program on disk. Each launch creates a running instance, a process, with its own PID, its own virtual address space and its own file descriptors. Memory and descriptors of one are not visible to the other.',
      },
      {
        id: 'shared-fds',
        text: 'Two processes with different PIDs and address spaces that nevertheless share one table of open file descriptors, so a file opened by one is open in the other.',
        rationale:
          'Descriptor tables are per process. A child can inherit descriptors from its parent, but two independently started processes do not share a table. Sharing a table is something threads of one process do.',
      },
    ],
    answer: 'two-processes',
    explanation:
      "A **program** is a file on disk: instructions and data. A **process** is a running instance of it, created by the kernel, with a process ID (PID), a private virtual address space and its own table of open file descriptors. Starting the program twice creates two processes, and neither can read or write the other's memory unless both arrange shared memory or another form of communication.\n\nA **thread** is a different thing again: an execution path inside one process. Threads of a process share its address space and descriptor table, which is why two JVM threads can see the same heap while two JVM processes cannot. Linux implements a thread as a task created with `clone`, which shares memory with `CLONE_VM` and the descriptor table with `CLONE_FILES` (together with other flags such as `CLONE_THREAD` and `CLONE_SIGHAND`); a plain `fork` gives the child its own memory space and its own PID.",
    productionImplications:
      "Per-process state explains many operational facts: each JVM needs its own heap, a second copy of a service does not see the first one's in-memory cache, and a descriptor limit applies per process. Tools such as `ps`, `top` and `/proc/<pid>` report per process, and the PID is how signals and monitoring address a service.",
    misconceptions: [
      {
        claim: 'Two instances of the same program share their memory because they run the same code.',
        correction:
          'The code is the same but each process has a private virtual address space with its own heap and static data.',
      },
      {
        claim: 'A process and a thread are the same, only the names differ.',
        correction:
          'A process owns an address space, descriptors and a PID. A thread is an execution path inside a process and shares those resources with the other threads of that process.',
      },
    ],
    modelAnswer:
      "The jar is just a program on disk. Each time it is started the kernel creates a new process, a running instance with its own PID, its own virtual address space and its own table of open file descriptors. So I have two processes, two heaps and two sets of static fields, and neither sees the other's memory. Threads are different: they live inside one process and share its address space and descriptors.",
    followUps: [
      {
        prompt:
          'The second instance needs to use the cache the first one built. What are your options, and what changes compared with two threads?',
        difficulty: 'intermediate',
        keyPoints: [
          'Processes do not share heap objects, so data crosses a boundary through a socket, a pipe, a file, or a shared mapping',
          'An external store such as a cache server is the usual choice for services',
          'Threads in one process would simply share the object, with the synchronisation problems that brings',
        ],
      },
    ],
    prerequisites: ['Program versus running program', 'Virtual address space'],
    versions: [],
    references: [
      {
        title: 'fork(2), Linux manual page: separate memory spaces and a unique process ID for the child',
        url: 'https://man7.org/linux/man-pages/man2/fork.2.html',
        kind: 'official',
      },
      {
        title: 'clone(2), Linux manual page: CLONE_VM, CLONE_FILES and threads',
        url: 'https://man7.org/linux/man-pages/man2/clone.2.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'd7cc2db24056c0ff',
      limitations:
        'Checked against fork(2) and clone(2). Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-runtime-012',
    tags: ['thread', 'process', 'address-space', 'stack', 'context-switch'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What threads of one JVM process share and what each owns',
    prompt:
      'A fictional `invoice-worker` is one Java 17 process on Linux that runs 16 worker threads, besides the threads the JVM starts for itself. **Select all that apply:** which statements about these threads are true?',
    options: [
      {
        id: 'address-space',
        text: 'All 16 threads run in the same virtual address space, so a reference to a heap object is valid in every thread.',
        rationale:
          'Correct. Threads of one process share the address space. This is why they can pass objects by reference, and why unsynchronised access to those objects needs care.',
      },
      {
        id: 'descriptors',
        text: "All 16 threads share the process's table of open file descriptors, so a socket opened by one thread can be used by another.",
        rationale: 'Correct. The descriptor table belongs to the process. Linux builds threads so that they share it.',
      },
      {
        id: 'statics',
        text: 'A static field of a class has one value shared by all threads that use that class (within one class loader), so every thread reads and writes the same one.',
        rationale:
          'Correct. Static fields live in memory that all threads can see. A `ThreadLocal` is the explicit way to give each thread its own copy.',
      },
      {
        id: 'stack',
        text: "The call stack with the local variables of the running methods is shared, so one thread's local variable can be read by another thread.",
        rationale:
          'Each thread has its own call stack. Local variables of one thread are not visible to others, unless the thread publishes a reference to an object it created.',
      },
      {
        id: 'registers',
        text: 'The program counter and register contents are shared, so the scheduler only has to save them once per process.',
        rationale:
          'Each thread has its own program counter and registers, because each is at a different point in the code. The scheduler saves and restores them whenever it switches between threads.',
      },
      {
        id: 'switch-cost',
        text: 'Switching between two threads of this process costs the same as switching between two different processes, because the memory mappings must be replaced in both cases.',
        rationale:
          'Two threads of one process use the same address space, so a switch between them has no address-space change to make. A switch between processes does, which makes it the more expensive one. Both still involve saving and restoring registers and entering the kernel.',
      },
      {
        id: 'own-heap',
        text: 'Each thread gets a private heap, so an object created by one thread is invisible to the others unless it is copied.',
        rationale:
          'The Java heap is shared by all threads. An object created by one thread is reachable by another as soon as a reference to it is shared.',
      },
    ],
    answer: ['address-space', 'descriptors', 'statics'],
    explanation:
      "A thread is an execution path within a process. The process owns the resources: the virtual address space (and so the heap, static fields and loaded code) and the table of open file descriptors. A thread owns only what it needs to run on its own: a stack, a program counter and a set of registers.\n\nOn Linux this is visible in `clone(2)`: with `CLONE_VM` the caller and the child run in the same memory space, and with `CLONE_FILES` they share one descriptor table; the manual page names this as a way to implement threads. A switch between threads of the same process saves and restores the thread's registers and stack pointer but keeps the same address space, so in the usual simplified model it is cheaper than a switch between processes, which also changes the address space and its translations. The real difference depends on the processor and the kernel (for example, how address translations are tagged), so treat this as a rule of thumb, not a measured figure.",
    productionImplications:
      'Sharing is what makes threads cheap to create and communicate between, and also what makes data races possible: anything reachable from a static field or a shared object needs safe publication or synchronisation. Per-thread stacks are why thread count matters for memory, and why stack size options matter at high thread counts. Because a switch has a cost, thousands of runnable threads waste CPU on scheduling, which is one motivation for pools and for virtual threads.',
    misconceptions: [
      {
        claim: 'Each thread has its own copy of the object fields, so threads cannot interfere with each other.',
        correction:
          'Only the stack, with local variables, is private. Objects on the heap and static fields are shared, which is why races exist.',
      },
      {
        claim: 'A thread switch is as costly as a process switch.',
        correction:
          'Threads of one process avoid the address-space change that a process switch needs. The cost is lower but not zero.',
      },
    ],
    modelAnswer:
      'A thread is an execution path inside a process. All threads of a process share its virtual address space, so the heap, static fields and loaded code, and its table of open file descriptors. Each thread owns only its stack, program counter and registers. A context switch between two threads of the same process saves and restores those registers but keeps the address space, so it is cheaper than switching between processes, though still not free. The sharing is the reason threads are convenient and the reason shared mutable state needs synchronisation.',
    followUps: [
      {
        prompt: "If a thread's stack is private, how can a local variable still be involved in a data race?",
        difficulty: 'intermediate',
        keyPoints: [
          'The variable itself is private, but it may hold a reference to a heap object',
          'If the reference is shared with another thread, both threads touch the same object',
          'Escaping a reference, for example by storing it in a field or passing it to another thread, is what creates the sharing',
        ],
      },
    ],
    prerequisites: ['Process and address space', 'Java heap and stack'],
    versions: [],
    references: [
      {
        title: 'clone(2), Linux manual page: CLONE_VM, CLONE_FILES and the note on implementing threads',
        url: 'https://man7.org/linux/man-pages/man2/clone.2.html',
        kind: 'official',
      },
      {
        title: 'The Java Virtual Machine Specification, Java SE 17: 2.5 Run-Time Data Areas (per-thread pc register and stack, shared heap)',
        url: 'https://docs.oracle.com/javase/specs/jvms/se17/html/jvms-2.html#jvms-2.5',
        kind: 'spec',
      },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '0fed50d8f811b08b',
      limitations:
        'Checked against clone(2), JLS 8.3.1.1 and JVMS 2.5. The relative cost of thread and process switches is a simplified model without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-runtime-013',
    tags: ['virtual-memory', 'rss', 'page-fault', 'proc', 'heap-sizing'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A JVM whose virtual size is twenty times its resident size',
    prompt:
      'A fictional `ledger-sync` service runs on Linux with `-Xms256m -Xmx4g`. A few minutes after startup, an engineer reads the memory lines of its `/proc/<pid>/status` file and is told the host has 16 GiB of free RAM. A teammate says: "6 GiB of virtual memory means this JVM is already using 6 GiB of RAM." Which explanation is correct?',
    exhibits: [
      {
        id: 'status',
        kind: 'table',
        title: 'Memory lines of /proc/<pid>/status',
        columns: ['Field', 'Value (kB)'],
        rows: [
          ['VmSize', 6291456],
          ['VmRSS', 301056],
        ],
        caption: 'The service has handled a few requests and has not yet filled its initial heap.',
      },
    ],
    options: [
      {
        id: 'ram-used',
        text: 'The JVM occupies about 6 GiB of RAM right now, because `VmSize` is the memory in use; `VmRSS` is only the small part of it that happens to sit in the CPU caches.',
        rationale:
          'RSS is not a CPU cache measure. It counts the pages of the process that are in physical memory now, and it is the figure that is much smaller here.',
      },
      {
        id: 'swapped',
        text: 'About 6 GiB of the process has been written out to swap because the host is short of RAM, and `VmRSS` is only the part of the process that is still in memory.',
        rationale:
          'The host has 16 GiB free, and the gap is already present just after startup. The difference between the two numbers is mostly memory that was never touched, not memory pushed out.',
      },
      {
        id: 'lazy',
        text: '`VmSize` counts all mapped address space, including the heap reserved up to `-Xmx`. `VmRSS` counts pages in RAM; an anonymous page gets a frame at its first write, via a page fault.',
        rationale:
          'Correct. Mapping reserves address space; physical frames are assigned lazily, when the process first writes to a page and the kernel handles the page fault. Untouched parts of the 4 GiB heap, libraries and stacks add to `VmSize` but not to `VmRSS`.',
      },
      {
        id: 'before-gc',
        text: '`VmSize` is the size of the Java heap before the last garbage collection, and `VmRSS` is the amount of live data that remained in it afterwards.',
        rationale:
          'Both fields describe the whole process, heap and non-heap, by address space and by resident pages. Neither is related to what a collection leaves behind.',
      },
    ],
    answer: 'lazy',
    explanation:
      'Every process runs in a virtual address space. **Virtual size** (`VmSize`) is how much of that space is mapped: the executable and libraries, thread stacks, and for a JVM the heap range it reserved up to `-Xmx`. **Resident size** (`VmRSS`) is how much of it is currently backed by physical pages.\n\nMappings are set up without allocating RAM. When the process first writes to an anonymous page that has no physical frame yet, the hardware raises a **page fault** and the kernel assigns a frame (a first read of such a page is served by a shared zero page, and for a file-backed page the kernel reads the data in). This is the general model of demand paging; the kernel page cited below covers the zero page and allocation on write. That is why a JVM with a 4 GiB maximum heap can show a virtual size far above its resident size right after start, and why resident size grows with use. The exhibit values are consistent with this: 6 GiB mapped, about 294 MiB resident.',
    productionImplications:
      "In my judgement, alerting on virtual size is almost always wrong: it counts address space that costs nothing until it is written. In practice container limits and the kernel's out-of-memory killer are driven by charged memory, mostly resident memory, so resident size is the number to watch. Resident size also rises with use, so a reading taken just after startup says little about the steady state.",
    misconceptions: [
      {
        claim: 'Virtual memory size is the amount of RAM the process is using.',
        correction:
          'It is the size of the mapped address space. Only the pages that have been touched and are in memory count towards resident size.',
      },
      {
        claim: 'The operating system loads all of a mapping into memory when it is created.',
        correction:
          'Pages are normally brought in when first accessed, through a page fault. Prefaulting is an explicit option, such as `MAP_POPULATE` for `mmap`.',
      },
    ],
    modelAnswer:
      'Virtual size is the address space the process has mapped, resident size is the part currently held in physical memory. Mappings are lazy: the kernel gives a page a frame when the process first writes to it, which causes a page fault. A JVM reserves its maximum heap up front and uses only what it touches, so a 6 GiB virtual size with about 300 MiB resident is normal after startup. The teammate is wrong to read virtual size as RAM use, and for limits and out-of-memory kills I look at resident memory.',
    followUps: [
      {
        prompt:
          'The resident size of the JVM keeps rising over a week although the heap occupancy after collection is flat. Where do you look?',
        difficulty: 'advanced',
        keyPoints: [
          'Native memory outside the heap: metaspace, thread stacks, direct buffers, code cache, native libraries',
          'Native Memory Tracking (`-XX:NativeMemoryTracking`, `jcmd VM.native_memory`) to compare snapshots',
          'The collector may also keep freed heap pages resident until it uncommits them',
        ],
      },
    ],
    prerequisites: ['Virtual address space', 'Java heap sizing flags'],
    versions: [],
    references: [
      {
        title: 'proc_pid_status(5), Linux manual page: VmSize and VmRSS',
        url: 'https://man7.org/linux/man-pages/man5/proc_pid_status.5.html',
        kind: 'official',
      },
      {
        title: 'mmap(2), Linux manual page: MAP_POPULATE and page faults',
        url: 'https://man7.org/linux/man-pages/man2/mmap.2.html',
        kind: 'official',
      },
      {
        title: 'Java 17 garbage collection tuning guide: the whole heap up to -Xmx is reserved at start-up, and only part is committed',
        url: 'https://docs.oracle.com/en/java/javase/17/gctuning/factors-affecting-garbage-collection-performance.html',
        kind: 'official',
      },
      {
        title: 'Linux kernel documentation, memory management concepts: demand paging and allocation on first write',
        url: 'https://docs.kernel.org/admin-guide/mm/concepts.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '7f99fec2f25716b5',
      limitations:
        'Checked against proc_pid_status(5), mmap(2), the Java 17 garbage collection tuning guide and the kernel memory management concepts page. Page-fault handling and container memory accounting were not checked against a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-runtime-014',
    tags: ['system-call', 'kernel-boundary', 'buffering', 'io-cost'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Why one-byte writes are slow',
    prompt:
      'A fictional `report-export` service on Linux streams a 1 MiB CSV to a file. Version A wraps the file in a buffer of 8 KiB and flushes when the buffer is full. Version B writes every byte straight to an unbuffered stream. Both produce identical files, but B takes many times longer and a profiler shows most of its time in the kernel. Which explanation is correct?',
    options: [
      {
        id: 'mode-switch',
        text: 'Every write is a system call, a request to the kernel. Each one switches the CPU into kernel mode and back, so B pays that fixed price about a million times and A only about 128 times.',
        rationale:
          'Correct. A system call is how a process asks the kernel for a service, and entering the kernel is much more expensive than an ordinary call inside the process. Buffering amortises that cost over many bytes.',
      },
      {
        id: 'disk-wait',
        text: 'Every write call blocks until its byte has reached the physical disk, whereas the buffered version lets the disk write a whole block in one operation.',
        rationale:
          'Normally a write returns once the kernel has accepted the data into its own buffers; it does not wait for the disk unless the file was opened or flushed with explicit synchronisation. The time in B is spent entering the kernel, not waiting for the platter or flash.',
      },
      {
        id: 'wrapper',
        text: 'The C library function that wraps `write` adds a large number of extra function frames and copies on every call, and the kernel itself does only a trivial amount of work.',
        rationale:
          'The library wrapper is thin: it places the arguments and triggers the transition into the kernel. The profiler shows time in the kernel, and the expensive part is the transition and the kernel entry work, not extra user-space frames.',
      },
      {
        id: 'new-thread',
        text: 'Each system call makes the kernel create a new thread to serve it, and creating about a million short-lived threads dominates the run time.',
        rationale:
          'The kernel runs the system call on behalf of the calling thread, in kernel mode. It does not create a thread per call. The cost is the crossing itself.',
      },
      {
        id: 'copy-slow',
        text: 'The kernel copies data slowly when the request is small, because its copy routine is optimised only for blocks of at least 4 KiB.',
        rationale:
          'Copying one byte is trivially cheap. The cost that dominates small requests is the fixed overhead per call, which does not depend on how many bytes are transferred.',
      },
    ],
    answer: 'mode-switch',
    explanation:
      'A **system call** is the interface through which a process asks the kernel for something only the kernel may do: `open`, `read`, `write`, `fork`, `mmap` and so on. User code cannot touch files, sockets or page tables directly; it asks, and the kernel does it on its behalf.\n\nThat is why a system call costs more than a function call. A function call jumps to code in the same process at the same privilege. A system call makes the CPU change to kernel mode, switch to a kernel stack, validate the arguments (for example that the buffer address belongs to the process) and later return. This overhead is paid per call and does not depend on the size of the request. (This account of the mode switch, kernel stack and argument checks is the standard model of how system calls work; the cited manual page defines the interface but gives no cost figures.)\n\nWriting one byte at a time therefore pays the fixed price about 1,048,576 times, while an 8 KiB buffer pays it 128 times. The practical rule: make fewer, larger system calls.',
    productionImplications:
      'Unbuffered or tiny reads and writes show up as high system CPU time rather than user CPU time. Tools that count system calls per process, such as `strace -c`, are the usual way to see the pattern (common practice, not taken from the cited page). Buffered streams, batching log writes, larger socket buffers and bulk APIs are the usual remedies. Containers do not change this: containerised processes use the same kernel and the same system call interface.',
    misconceptions: [
      {
        claim: 'A system call is just a normal library function, so it costs about the same as any other function.',
        correction:
          'The library function is a thin wrapper around a request to the kernel. Crossing into the kernel, with its privilege change and argument checks, is what makes it costlier than a call inside the process.',
      },
      {
        claim: 'Small writes are slow because the data is written to disk each time.',
        correction:
          'Writes normally complete once the kernel holds the data in its buffers. The slowness of tiny writes comes mostly from the number of calls.',
      },
    ],
    modelAnswer:
      'A system call is how a process asks the kernel to do something privileged, like writing to a file. Going into the kernel means a privilege change and a check of the arguments, so each call has a fixed cost much higher than a normal method call, whatever the size of the data. Writing byte by byte pays that cost a million times for a megabyte. With an 8 KiB buffer it is about a hundred and twenty-eight times. So I would buffer, and I would confirm with a system call count that the number of calls dropped.',
    followUps: [
      {
        prompt: 'How would you confirm on a running Linux host that a service issues far too many small system calls?',
        difficulty: 'intermediate',
        keyPoints: [
          'Look at user versus system CPU time for the process',
          'Count and time system calls with a tracer such as strace -c, for a short period because tracing slows the process',
          'Compare the call count with the bytes transferred to see the average size per call',
        ],
      },
    ],
    prerequisites: ['Process and address space', 'User mode and kernel mode'],
    versions: [],
    references: [
      {
        title: 'syscalls(2), Linux manual page: "the fundamental interface between an application and the Linux kernel"',
        url: 'https://man7.org/linux/man-pages/man2/syscalls.2.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '1a3ab04420f9464d',
      limitations:
        'Checked against syscalls(2). The cost of entering the kernel is the standard model without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-runtime-015',
    tags: ['blocking-io', 'thread-per-request', 'read-timeout', 'socket'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Threads stuck in a blocking socket read',
    prompt:
      'A fictional `quote-api` is a Java 17 service that uses one thread per request from a pool of 200 threads. Each request calls a partner over a plain socket and reads the reply with a blocking `read`. No read timeout is configured. The partner stops answering but keeps its connections open. Within a minute the service stops responding to every request, yet its CPU use is close to idle. **Select all that apply:** which statements are true?',
    options: [
      {
        id: 'suspended',
        text: 'A `read` on a socket with no data waiting suspends the calling thread, and the kernel resumes it only when data arrives, the peer closes the connection or an error occurs.',
        rationale:
          'Correct. A blocking call hands the thread to the kernel, which keeps it off the CPU until the condition it waits for is met. That explains why the stuck threads use almost no CPU.',
      },
      {
        id: 'pool-gone',
        text: 'Each request that waits on the partner keeps its thread, so once 200 requests are stuck there is no thread left to start new requests.',
        rationale:
          'Correct. In a thread-per-request design, concurrency is the number of threads, and a blocked thread cannot do other work. The pool is used up by waiting, not by computing.',
      },
      {
        id: 'timeout',
        text: 'Setting a read timeout on the socket makes the blocked call fail after the chosen interval, so the thread returns to the pool and the failure can be handled.',
        rationale:
          'Correct. In Java, `Socket.setSoTimeout` with a positive value makes `read` block for at most that time and then throw `SocketTimeoutException`. The default of zero means wait forever.',
      },
      {
        id: 'spin',
        text: 'Blocked threads keep spinning in a loop that polls for data, which is why the service becomes unresponsive.',
        rationale:
          'A blocked thread is not polling. The kernel parks it, and it uses no CPU until it is woken. If threads were spinning, CPU use would be high, not idle.',
      },
      {
        id: 'zero',
        text: 'With no data available, `read` returns 0 immediately, and the service then retries in a tight loop.',
        rationale:
          'A return value of zero from `read` means end of file, not "no data yet". Without non-blocking mode, `read` waits instead of returning. Only a descriptor marked non-blocking fails at once, with an error such as EAGAIN.',
      },
      {
        id: 'bigger-pool',
        text: 'Raising the pool from 200 to 2,000 threads removes the problem, because the stuck requests no longer use up all the threads.',
        rationale:
          'A larger pool only delays exhaustion, and every extra thread costs memory for its stack. While the partner stays silent, requests keep arriving and the pool still fills. A timeout, plus a limit on concurrent calls to that partner, addresses the cause.',
      },
    ],
    answer: ['suspended', 'pool-gone', 'timeout'],
    explanation:
      'A **blocking** system call such as `read` on a socket does not return until it can: when data is available, when the peer closes the connection (end of file), or when an error occurs. Until then the kernel keeps the calling thread suspended. It consumes no CPU, which is why the symptom is "everything hangs, CPU idle". (That a blocked thread is suspended and off the CPU is the standard operating-system model; the cited read(2) page describes only the non-blocking case and the end-of-file result.)\n\nIn a **thread-per-request** server that has two consequences. First, the thread is committed to the request for as long as the call blocks. Second, the number of threads caps how many requests can wait at once. When the partner goes silent, every request that reaches it holds a thread, the pool fills with waiting threads, and unrelated endpoints starve too.\n\nA **timeout** bounds the wait: with a read timeout the call fails after the interval, and the thread can return an error and go back to the pool. A descriptor in non-blocking mode would instead fail immediately with EAGAIN, but then the program must use a readiness mechanism to know when to read again; that is the model behind event-loop servers.',
    productionImplications:
      'Always set connect and read timeouts on every outbound call and keep them shorter than the caller\'s own deadline. Cap concurrent calls per dependency (a bulkhead) so that one slow partner cannot take every thread. A thread dump of the hung service shows most request threads in socket-read frames, and such threads can be reported as RUNNABLE, because the Java definition of that state is a thread executing in the JVM that may be waiting for resources from the operating system; read the stack frames rather than trusting the state name. Idle CPU with unresponsive requests is the signature of threads waiting, not computing.',
    misconceptions: [
      {
        claim: 'A thread blocked in `read` burns CPU while it waits.',
        correction: 'The kernel suspends it. It uses no CPU until it is woken by data, a closed connection or an error.',
      },
      {
        claim: 'A bigger thread pool is a fix for slow dependencies.',
        correction: 'It postpones exhaustion at the price of more memory. Timeouts and per-dependency limits bound the damage.',
      },
    ],
    modelAnswer:
      'A blocking read on a socket suspends the calling thread in the kernel until data arrives, the peer closes, or an error occurs, so a silent partner holds the thread indefinitely and uses no CPU. With one thread per request, the pool size is the limit on concurrent waits, so two hundred stuck calls leave nothing to serve new requests. I would set connect and read timeouts, shorter than our own deadline, and cap concurrent calls to that partner so the failure stays contained. A bigger pool just moves the cliff.',
    followUps: [
      {
        prompt: 'How do event-loop servers or virtual threads change this picture, and what stays the same?',
        difficulty: 'advanced',
        keyPoints: [
          'They avoid dedicating an operating-system thread to each waiting request, so many more waits fit in the same memory',
          'The request still waits for the partner, so timeouts and limits on outstanding work are still needed',
          'Without a timeout the resources held by the waiting request, such as connections and memory, still leak away',
        ],
      },
    ],
    prerequisites: ['Process and thread', 'Thread pools', 'Sockets and timeouts'],
    versions: [],
    references: [
      {
        title: 'Java SE 17 API: Socket.setSoTimeout(int), a read blocks for at most the timeout, zero means infinite',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/net/Socket.html#setSoTimeout(int)',
        kind: 'official',
      },
      {
        title: 'read(2), Linux manual page: EAGAIN on a non-blocking descriptor, zero at end of file',
        url: 'https://man7.org/linux/man-pages/man2/read.2.html',
        kind: 'official',
      },
      {
        title: 'Java SE 17 API: Thread.State, RUNNABLE is a thread executing in the JVM that may be waiting for operating-system resources',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Thread.State.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '028ecea55b0fe6c3',
      limitations:
        'Checked against read(2), the Socket.setSoTimeout and Thread.State Javadoc. That a blocked thread is suspended off the CPU is the standard model without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-runtime-016',
    tags: ['file-descriptor', 'stdin-stdout-stderr', 'process-resources'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching descriptor numbers to what they refer to',
    prompt:
      'Match each item on the left, as seen by one Linux process, with its meaning on the right. One entry on the right matches nothing.',
    left: [
      { id: 'fd0', text: 'File descriptor 0 of a process started from a shell' },
      { id: 'fd1', text: 'File descriptor 1 of a process started from a shell' },
      { id: 'fd2', text: 'File descriptor 2 of a process started from a shell' },
      { id: 'open-result', text: 'The number returned by a successful `open` of a file' },
    ],
    right: [
      { id: 'stdin', text: 'Standard input' },
      { id: 'stdout', text: 'Standard output' },
      { id: 'stderr', text: 'Standard error' },
      { id: 'lowest', text: 'The lowest-numbered descriptor not currently open in this process; it is meaningful only inside this process' },
      { id: 'global', text: 'A system-wide file identifier that any process can use to reach the same open file' },
    ],
    pairs: { fd0: 'stdin', fd1: 'stdout', fd2: 'stderr', 'open-result': 'lowest' },
    explanation:
      'A **file descriptor** is a small non-negative integer that a process uses to refer to something it has open: a regular file, a socket, a pipe or a terminal. It is an index into the process\'s own table of open descriptors.\n\nBy convention a process starts with three descriptors already open: **0** is standard input, **1** is standard output and **2** is standard error. A shell sets them up before it starts a program, which is how redirection such as `> out.log` works. When the process opens something new, the kernel returns the lowest-numbered descriptor that is not currently open in that process.\n\nBecause the number indexes a per-process table, the same number in two processes can refer to different files. The number is not a global identifier; sharing a file between processes needs inheritance across `fork` or passing the descriptor explicitly.',
    productionImplications:
      'Sockets and pipes use descriptors just as files do, so one limit and one set of tools cover all of them. Writing logs to descriptors 1 and 2 and letting the platform collect them is a common practice (not taken from the cited pages). Knowing that descriptors are per-process also explains why a child process inherits the open sockets of its parent unless they are closed or marked close-on-exec.',
    misconceptions: [
      {
        claim: 'A file descriptor is a global handle, so descriptor 5 means the same file in every process.',
        correction: 'It indexes the table of one process. Descriptor 5 in two processes usually refers to different things.',
      },
      {
        claim: 'Descriptors only exist for files on disk.',
        correction: 'Sockets, pipes and terminals are also referred to through descriptors.',
      },
    ],
    modelAnswer:
      'A file descriptor is a small integer, an index into the per-process table of open files, sockets and pipes. Every process normally starts with 0 for standard input, 1 for standard output and 2 for standard error, and new opens get the lowest free number. The number only means something inside its own process.',
    followUps: [
      {
        prompt: 'What does `cmd > out.log 2>&1` do to descriptors 1 and 2 of `cmd`?',
        difficulty: 'intermediate',
        keyPoints: [
          'Descriptor 1 is pointed at the file out.log before the command starts',
          'Descriptor 2 is then made to refer to the same place as descriptor 1',
          'The program itself is unaware of the redirection and keeps writing to 1 and 2',
        ],
      },
    ],
    prerequisites: ['Process and address space', 'System calls'],
    versions: [],
    references: [
      {
        title: 'open(2), Linux manual page: the returned descriptor is a small nonnegative integer, the lowest-numbered one not currently open',
        url: 'https://man7.org/linux/man-pages/man2/open.2.html',
        kind: 'official',
      },
      {
        title: 'stdin(3), Linux manual page: the descriptors of stdin, stdout and stderr are 0, 1 and 2',
        url: 'https://man7.org/linux/man-pages/man3/stdin.3.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 60,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'fc83ef136cb478f6',
      limitations:
        'Checked against open(2) and stdin(3). Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-runtime-017',
    tags: ['file-descriptor', 'too-many-open-files', 'resource-leak', 'rlimit'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A service failing with "Too many open files"',
    prompt:
      'A fictional `notify-worker` (Java 17, Linux, process 4127) starts failing after about 40 minutes of running. Restarting it cures the problem for another 40 minutes. The host has plenty of free memory and disk space. The exhibit shows what an engineer collected during one failure. Which conclusion and first action are the most justified?',
    exhibits: [
      {
        id: 'evidence',
        kind: 'code',
        language: 'plaintext',
        title: 'Evidence from process 4127 at the time of the failure',
        code: code`
          # error in the application log
          java.net.SocketException: Too many open files

          $ ls /proc/4127/fd | wc -l
          1024

          $ grep "open files" /proc/4127/limits
          Max open files   1024   524288   files

          $ ls -l /proc/4127/fd | tail -n +2 | awk '{print $NF}' \
              | sed -E 's/^(socket|pipe|anon_inode):.*/\1/; s/.*\.jar$/jar file/' \
              | sort | uniq -c | sort -rn
            988 socket
             14 jar file
             14 anon_inode
              5 /dev/null
              3 pipe
        `,
      },
    ],
    options: [
      {
        id: 'leak',
        text: 'The process is at its limit of 1024 descriptors and nearly all are sockets, so some path opens them without closing; find it and fix it.',
        rationale:
          'Correct. The count equals the soft limit, so new opens fail with this error, and the listing shows that sockets make up almost all of it. Restarting frees them, which matches a leak that grows with time.',
      },
      {
        id: 'raise',
        text: 'The soft limit of 1024 is too low for a service of this size, so raise it to 65,536 and the failures stop for good.',
        rationale:
          'A higher limit would delay the failure, but the cause is a descriptor count that keeps growing. With 988 sockets and a restart cycle of 40 minutes, the process would simply run longer before failing, and hold many more resources meanwhile.',
      },
      {
        id: 'host',
        text: 'The host as a whole ran out of file handles, so other processes probably fail too; increase the system-wide limit.',
        rationale:
          'The error is raised when this process hits its own per-process limit, and the evidence shows the process at exactly 1024 of 1024. Nothing in the exhibit points to a system-wide limit.',
      },
      {
        id: 'jars',
        text: 'The many jar files opened by the class loader exhaust the descriptors, so merge all the dependencies into a single jar.',
        rationale:
          'Only 14 of the 1024 entries are jar files. The listing shows that almost all descriptors are sockets, so merging jars would not change the count meaningfully.',
      },
      {
        id: 'threads',
        text: 'The service runs too many threads and each thread uses a descriptor of its own, so the pool size has to be reduced.',
        rationale:
          'Threads of a process share its descriptor table, and a thread does not use a descriptor by itself. The descriptors in use are sockets, not threads.',
      },
    ],
    answer: 'leak',
    explanation:
      'Every process has a limit on how many descriptors it can have open at once. On Linux it is the resource limit `RLIMIT_NOFILE`; when a call that creates a descriptor, such as `open`, `pipe` or `dup`, would exceed it, the call fails with `EMFILE`, which the JVM surfaces as "Too many open files". Socket creation and `accept` are subject to the same per-process limit in the standard model. The soft limit is the one the kernel enforces, and `/proc/<pid>/limits` shows it next to the hard limit.\n\nThe diagnosis uses the process directory. `/proc/<pid>/fd` has one entry per open descriptor, and sockets and pipes appear as `socket:[inode]` and `pipe:[inode]`. Here the count is 1024, equal to the soft limit, and 988 of the entries are sockets. The count that keeps growing until a restart is the signature of a **leak**: something opens sockets and does not close them on every path, typically a path through an exception, or a client object created per request and never closed.\n\nThe fix is to close the resource on every path (in Java, try-with-resources) and to reuse connections through a client or a pool. Raising the limit is a reasonable tuning step for a service that really needs many connections at once, but it is not a cure for a leak.',
    productionImplications:
      'Alert on the number of open descriptors as a fraction of the limit, so a leak is noticed hours before the outage. Check the limit that the process really has: a container or service manager can set a limit different from your login shell. During an incident, count entries by type to see what leaks, and compare two samples a few minutes apart to see the rate. A leak of sockets also leaves connections open on the remote side, which can exhaust the partner\'s capacity too.',
    misconceptions: [
      {
        claim: 'The fix for "Too many open files" is to raise the limit.',
        correction: 'That helps only when the process legitimately needs more descriptors. If the count grows without bound, a bigger limit only postpones the failure.',
      },
      {
        claim: 'The limit applies to the whole machine.',
        correction: 'The error comes from the per-process limit. The machine can have a separate system-wide limit, but that is a different failure.',
      },
    ],
    modelAnswer:
      'Each process has a limit on open descriptors, and when it is reached the next open or socket call fails with "Too many open files". The evidence shows 1024 open out of a limit of 1024, and 988 of them are sockets, with a restart curing it. So it is a socket leak. I would sample the descriptor count over time to confirm it grows, find the code that creates the sockets, usually an error path or a client created per request, and close it in a try-with-resources. I might also raise the limit as a safety margin, but not as the fix.',
    followUps: [
      {
        prompt: 'How would you find which code path leaks the sockets?',
        difficulty: 'advanced',
        keyPoints: [
          'Look at the remote endpoints of the leaked sockets, for example with a socket listing tool, to see which dependency they point to',
          'Review code that opens connections for paths that skip the close, especially exception paths',
          'Use the application metrics for client or pool connection counts, and a heap or thread dump for objects that hold sockets',
        ],
      },
    ],
    prerequisites: ['File descriptors', 'Resource limits', 'Try-with-resources'],
    versions: [],
    references: [
      {
        title: 'getrlimit(2), Linux manual page: RLIMIT_NOFILE and EMFILE',
        url: 'https://man7.org/linux/man-pages/man2/getrlimit.2.html',
        kind: 'official',
      },
      {
        title: 'open(2), Linux manual page: EMFILE, the per-process limit has been reached',
        url: 'https://man7.org/linux/man-pages/man2/open.2.html',
        kind: 'official',
      },
      {
        title: 'proc_pid_fd(5), Linux manual page: one entry per open descriptor, sockets shown as socket:[inode]',
        url: 'https://man7.org/linux/man-pages/man5/proc_pid_fd.5.html',
        kind: 'official',
      },
      {
        title: 'proc_pid_limits(5), Linux manual page: soft and hard limit of each resource',
        url: 'https://man7.org/linux/man-pages/man5/proc_pid_limits.5.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'fd78bcecc18ff4b0',
      limitations:
        'Checked against getrlimit(2), proc_pid_fd(5), proc_pid_limits(5), open(2) and pthreads(7); the exhibit counts were recomputed. EMFILE from socket and accept, and leak-hunting practice, are not checked against a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'java-runtime-018',
    tags: ['javac', 'bytecode', 'class-file-version', 'jdk-jre'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Running a class compiled by a newer JDK on an older Java runtime',
    prompt:
      'A build server compiles a service with `javac` from JDK 17 and default options. The resulting `.class` files are copied to a host that has only a Java 11 runtime installed, and the service is started with `java -cp app Main`. The code uses only classes that also exist in Java 11. What happens?',
    options: [
      {
        id: 'version-error',
        text: 'The JVM rejects the classes with `UnsupportedClassVersionError`, because their class file version, 61, is newer than the 45 to 55 that Java 11 accepts.',
        rationale:
          'Correct. `javac` stamps each class file with a format version (61 for Java 17). A JVM rejects class files newer than it knows when it loads them, before running any code. `--release 11` produces version 55 files and checks the API against Java 11.',
      },
      {
        id: 'portable',
        text: 'It runs unchanged, because bytecode is platform independent and Java versions are compatible in both directions when the same API is used.',
        rationale:
          'Bytecode is independent of the operating system and CPU, not of the class file version. Compatibility goes one way: newer JVMs run older class files, not the other way round.',
      },
      {
        id: 'late-failure',
        text: 'It starts, and fails later with `NoSuchMethodError` or `NoClassDefFoundError` where the code calls APIs that Java 11 does not have.',
        rationale:
          'Missing APIs can cause such errors when `javac` is run without `--release`, but the version check happens first, when each class is loaded. Here the very first class fails, whatever APIs it uses.',
      },
      {
        id: 'language-features',
        text: 'It fails only if the source used language features newer than Java 11, such as records, because the JVM checks which features are used.',
        rationale:
          'The JVM does not know the source language. It checks the class file version number, which `javac` sets from the target release whether or not a new feature was used.',
      },
      {
        id: 'recompile',
        text: 'The Java 11 launcher recompiles the class files for the older release when it starts, which makes the first start slower.',
        rationale:
          'The launcher never recompiles class files. The JVM interprets bytecode and its JIT compiler turns hot methods into machine code at run time, but a class file with a newer version is rejected, not translated.',
      },
    ],
    answer: 'version-error',
    explanation:
      'The Java platform separates three steps. **`javac`** (part of the JDK, not of a plain runtime) translates source into **bytecode** stored in `.class` files. Each file starts with a format version (`major_version`; JVMS 4.1 maps 55 to Java SE 11 and 61 to Java SE 17). The **JVM** loads class files, checks them, and executes the bytecode, first interpreting and then compiling hot code to machine code (the JIT).\n\nA JVM implementing Java SE N accepts exactly the class file versions up to its own, so a Java 11 JVM refuses version 61 with `java.lang.UnsupportedClassVersionError`. The reverse is fine: a Java 17 JVM runs version 55 files.\n\nTo target an older runtime, compile with `javac --release 11` (or the equivalent Maven or Gradle setting). It sets the class file version *and* restricts the API to what Java 11 offers, which the older `-source` and `-target` flags alone do not.\n\nThe JDK is the development kit (compiler, `jar`, `javap`, diagnostic tools plus a runtime); a JRE is the runtime part only.',
    productionImplications:
      'Mismatched build and runtime JDK versions are a classic deployment failure that appears only on the first start in the target environment. Pin the JDK in the build, set `--release` (or the toolchain) to the oldest runtime you deploy to, and run the same Java major version in test and production. Container images make this explicit: build in a JDK image, run in a runtime image of the same major version.',
    misconceptions: [
      {
        claim: 'Compiled once, runs anywhere means any JVM can run any class file.',
        correction: 'Class files are portable across operating systems and CPUs. A JVM still rejects class files whose version is newer than it supports.',
      },
      {
        claim: 'The JDK and the JRE are different languages or versions of the language.',
        correction: 'The JDK contains the tools for developing (`javac`, `jar`, `javap`) in addition to a runtime. The JRE is just the runtime: JVM and class library.',
      },
    ],
    modelAnswer:
      'It fails at startup with UnsupportedClassVersionError. javac writes a class file version, 61 for Java 17, and a Java 11 JVM only accepts versions up to 55, checked when it loads the first class. Bytecode is portable across operating systems, but compatibility only goes forward. The fix is to compile with release 11, which sets the version and restricts the API, or to run on a Java 17 runtime, and to keep the build JDK and the runtime aligned in the pipeline.',
    followUps: [
      {
        prompt: 'What does `--release 11` give you that `-source 11 -target 11` does not?',
        difficulty: 'intermediate',
        keyPoints: [
          '`--release` also compiles against the API signatures of Java 11, so a call to a newer method is a compile error',
          '`-source` and `-target` alone compile against the JDK 17 class library, so such calls compile and fail at run time with `NoSuchMethodError`',
        ],
      },
    ],
    prerequisites: ['Compiling and running a Java program'],
    versions: [{ tech: 'Java', range: '11 to 17', note: 'Class file major versions: 55 for Java SE 11, 61 for Java SE 17.' }],
    references: [
      { title: 'The Java Virtual Machine Specification, SE 17, section 4.1: The ClassFile Structure', url: 'https://docs.oracle.com/javase/specs/jvms/se17/html/jvms-4.html', kind: 'spec' },
      { title: 'UnsupportedClassVersionError (Java SE 17 API)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/UnsupportedClassVersionError.html', kind: 'official' },
      { title: 'The javac command (JDK 17)', url: 'https://docs.oracle.com/en/java/javase/17/docs/specs/man/javac.html', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'versions'], limitations: 'JVMS 17 table 4.1-A (55 is Java 11, 61 is Java 17, a JVM accepts 45 up to its own), the UnsupportedClassVersionError API and the javac --release text read; javac -source 11 versus --release 11 run on JDK 17 (API checked only with --release). Not run: a JDK 17 class file on a real Java 11 JVM (none installed).', fingerprint: 'f58595d6ac3c35c2' },
  },
  {
    id: 'java-runtime-019',
    tags: ['benchmarking', 'jmh', 'variance', 'regression', 'uncertainty'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A benchmark gate reports a 5 percent regression',
    prompt:
      'A CI job benchmarks a JSON encoder with JMH in average-time mode: 5 forks per build, each with its own warm-up and measurement iterations, all on the same CI runner. After a pull request the mean score rose from 43.8 to 46.0 µs/op, about 5 percent, and the gate "fail when more than 3 percent slower" failed the build.\n\nThe table shows the score of each fork. For comparison, the team also re-ran `main` unchanged (an A/A run). Which conclusion is best supported by the data?',
    exhibits: [
      {
        id: 'forks',
        kind: 'table',
        title: 'Average time per operation of each fork (µs/op)',
        columns: ['Build', 'Fork 1', 'Fork 2', 'Fork 3', 'Fork 4', 'Fork 5', 'Mean', 'Sample SD'],
        rows: [
          ['main', '41.8', '44.9', '42.3', '47.1', '43.0', '43.82', '2.18'],
          ['pull request', '46.8', '43.4', '48.3', '45.0', '46.6', '46.02', '1.87'],
          ['main, re-run unchanged', '45.9', '42.6', '44.1', '46.7', '42.9', '44.44', '1.81'],
        ],
        caption: 'Fictional data. Means and sample standard deviations computed by docs/verification/part7d/exhibit_checks.py.',
      },
    ],
    options: [
      {
        id: 'undecided',
        text: 'The difference is not distinguishable from fork-to-fork noise yet: a rough 95% interval for it runs from below zero to about 5 µs. Run more forks of both builds, interleaved.',
        rationale:
          'Correct. Forks of the same build differ by up to 5.3 µs, about 12 percent. The 2.2 µs difference has a standard error of about 1.3 µs, so t is about 1.7 and the interval includes zero. More forks narrow it.',
      },
      {
        id: 'threshold',
        text: 'The regression is real: 5 percent is above the 3 percent threshold, and averaging five forks has already taken the noise out of both means before comparing them.',
        rationale:
          'Averaging reduces noise but does not remove it. The mean of five forks with a standard deviation near 2 µs still varies by roughly 0.9 µs, so two means can easily differ by 2 µs by chance.',
      },
      {
        id: 'minimum',
        text: 'Compare the fastest fork of each build instead, since the minimum is least disturbed: 41.8 against 43.4 µs is still a 3.8 percent regression, so the gate is right.',
        rationale:
          'The minimum of five noisy values is itself noisy, and it discards most of the data. It also measures a best case, not the typical cost the gate is meant to protect.',
      },
      {
        id: 'aa-ratio',
        text: 'The A/A run shows that the noise is 1.4 percent, and 5 percent is more than three times that, so the pull request is slower and the build should stay red.',
        rationale:
          'One A/A difference is a single draw of the noise, not its size. The spread inside each row, about 2 µs or 4 to 5 percent per fork, is what the difference has to be compared with.',
      },
      {
        id: 'overlap',
        text: 'There is no regression: one pull request fork (43.4) is faster than three of the main forks, which shows that the two builds perform the same.',
        rationale:
          'Overlap shows that the data cannot separate the builds, not that they are equal. A real 5 percent slowdown is still possible; the conclusion has to be "not shown", followed by a larger sample.',
      },
    ],
    answer: 'undecided',
    explanation:
      'A difference between two means only means something next to the variation that produced them.\n\n**The variation.** JVM runs are not deterministic: JIT decisions, memory layout and the machine\'s state differ from one launch to the next, which is why JMH runs several forks. Here forks of the same build differ by up to 5.3 µs, with a sample standard deviation of about 2 µs (4 to 5 percent of the score).\n\n**The difference.** The means differ by 2.2 µs. Its standard error is the square root of 2.18²/5 + 1.87²/5, about 1.29 µs, so the difference is about 1.7 standard errors. With roughly 8 degrees of freedom, a 95 percent interval for the difference is about −0.8 to +5.2 µs. Zero is inside it, so the data are consistent with no change, with a 5 percent regression and with a regression above 10 percent. The A/A run, 1.4 percent away from `main` with no code change, illustrates the same thing from the other side.\n\n**What to do.** Increase the sample where the variance is: more forks rather than more iterations inside one fork. A rough power calculation with a standard deviation of 2 µs says about 14 forks per build are needed to detect 2.2 µs reliably. Run the two builds interleaved on the same machine so that drift affects both, and make the gate compare an interval with the threshold, not two means.',
    productionImplications:
      'Benchmark gates that compare two means against a fixed percentage fail randomly, and teams soon learn to re-run until green, which hides real regressions too. A useful gate measures its own noise (A/A runs), uses enough forks to resolve the threshold it enforces, runs baseline and candidate interleaved on dedicated or at least identical hardware, and reports the difference with an interval. When a regression is confirmed, the next step is a profile of both builds, not a guess.',
    misconceptions: [
      {
        claim: 'If the means differ by more than the threshold, the change caused it.',
        correction: 'Only if the difference is large compared with its own uncertainty. With five noisy forks per build a 5 percent gap can be chance.',
      },
      {
        claim: 'Overlapping runs prove that two builds are equally fast.',
        correction: 'Overlap means the data cannot tell them apart. Absence of evidence for a difference is not evidence of equality.',
      },
    ],
    modelAnswer:
      'I would not trust the red build yet. Within each build the forks differ by about 2 µs of standard deviation, roughly 4 to 5 percent, so a 2.2 µs gap between two five-fork means is only about 1.7 standard errors, and a 95 percent interval for it includes zero. The A/A run being 1.4 percent off with no change makes the same point. I would rerun both builds interleaved with many more forks, around 14 each to resolve a difference this size, report the difference with its interval, and only then decide; if it holds, I would profile both builds to find the cause.',
    followUps: [
      {
        prompt: 'Why add forks rather than measurement iterations inside each fork?',
        difficulty: 'advanced',
        keyPoints: [
          'Much of the variance is between JVM launches: JIT decisions, memory layout and profile data differ per fork',
          'More iterations inside one fork only measure that fork more precisely; the fork-to-fork spread stays',
          'The JMH run-to-run sample shows this with a state that differs per launch',
        ],
      },
      {
        prompt: 'How would you redesign the CI gate so it neither fails at random nor misses real regressions?',
        difficulty: 'expert',
        keyPoints: [
          'Measure the noise with regular A/A runs and set the threshold above what the sample size can resolve',
          'Run baseline and candidate interleaved on the same, quiet hardware',
          'Compare an interval or a statistical test with the threshold, not two means',
          'On a confirmed regression, keep the profiles of both builds as evidence',
        ],
      },
    ],
    prerequisites: ['JMH forks and iterations', 'Standard deviation and standard error', 'JIT warm-up'],
    versions: [{ tech: 'JMH', range: '1.x', note: 'Forks, warm-up and measurement iterations as in the OpenJDK JMH samples.' }],
    references: [
      { title: 'OpenJDK JMH sample 13: run-to-run variance and forks', url: 'https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_13_RunToRun.java', kind: 'official' },
      { title: 'OpenJDK JMH sample 12: forking', url: 'https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_12_Forking.java', kind: 'official' },
      { title: 'NIST/SEMATECH e-Handbook of Statistical Methods: two-sample t-test for equal means', url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda353.htm', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'An independent model reviewed it against the JMH samples, wrk2 and Gil Tene on coordinated omission, the USE method and the SRE book, re-ran the warm-up benchmark on JDK 21 and the exhibit script; its findings were applied and a re-review approved them. One machine, no JMH run. No human expert review.',
      fingerprint: '01a69da7cdf6605c',
    },
  },
  {
    id: 'java-runtime-020',
    tags: ['benchmarking', 'jmh', 'dead-code-elimination', 'warm-up', 'coordinated-omission'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Reviewing the evidence for a faster encoder',
    prompt:
      'A team replaced the JSON encoder of a Java 21 order service and wants to announce "a 36 percent faster encoder and 18 percent lower latency". Their evidence is in the exhibit:\n\n1. A hand-written benchmark that runs the old encoder and then the new one in the same JVM, once each.\n2. A load test in which 50 virtual users each send a request, wait for the response, then send the next. It reported mean latency 38 ms before and 31 ms after.\n\nCritique both measurements. Then describe how you would measure the encoder change and its effect on the service, and what you would report.',
    exhibits: [
      {
        id: 'bench',
        kind: 'code',
        language: 'java',
        title: 'EncoderBench.java (excerpt)',
        code: code`
          public static void main(String[] args) {
              Order order = new Order(42, "EUR", 1999);      // the same object every time
              for (Encoder encoder : List.of(OLD, NEW)) {     // old first, then new
                  long start = System.nanoTime();
                  for (int i = 0; i < 1_000_000; i++) {
                      encoder.encode(order);                  // the result is not used
                  }
                  long perOp = (System.nanoTime() - start) / 1_000_000;
                  System.out.println(encoder.name() + ": " + perOp + " ns/op");
              }
          }
          // output: old: 950 ns/op
          //         new: 610 ns/op
        `,
      },
    ],
    rubric: [
      { id: 'warmup-order', text: 'Explains that the first encoder pays for class loading, interpretation and JIT compilation and that shared code compiled for it helps the second; requires warm-up iterations and separate forks per variant', weight: 3, level: 'must' },
      { id: 'dead-code', text: 'Spots that the unused result allows dead-code elimination and that a single constant input risks constant folding; consumes the result (return it or use a Blackhole) and reads varied inputs from state', weight: 3, level: 'must' },
      { id: 'closed-loop', text: 'Identifies the load test as a closed loop that suffers from coordinated omission, and proposes a fixed arrival rate with latency measured from the intended send time', weight: 3, level: 'must' },
      { id: 'distribution', text: 'Reports percentiles from histograms (for example p50, p99) at a stated rate rather than mean latency, with repeated runs and a measure of spread or an interval', weight: 2, level: 'must' },
      { id: 'realistic-input', text: 'Uses realistic payloads (sizes and shapes from production) and measures allocation as well as time, because encoder allocation shows up as GC work under load', weight: 2, level: 'senior' },
      { id: 'share', text: 'Relates the micro result to the request: the encoder\'s share of request time bounds how much end-to-end latency can improve, and a profile shows that share', weight: 2, level: 'senior' },
      { id: 'one-variable', text: 'Keeps one variable changing between runs (same build except the encoder, same environment and data) and states the uncertainty in the claim', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Accepts the 36 percent figure because the loop ran a million times',
      'Reports or compares mean latency only',
      'Believes more loop iterations in the same JVM remove the order effect',
      'Treats a closed-loop load test as showing latency at a given throughput',
    ],
    explanation:
      '**The micro-benchmark.** Three problems make 950 against 610 ns/op meaningless.\n\n- **Warm-up and order.** The first encoder runs while classes load, while code is interpreted and while the JIT compiles hot methods; the second reuses much of that work (shared library code is already compiled). Running the variants in the opposite order can flip the result. Each variant needs warm-up iterations that are discarded, and each should run in its own JVM (JMH forks), because profile data from one variant also shapes the code compiled for the other.\n- **Dead code.** `encode` returns a value that is never used. If the JIT can prove the call has no side effect it may remove part or all of it, so the loop measures less than the encoder. Return the result or pass it to a Blackhole.\n- **Constant input.** One object, built from literals, may let the JIT fold or specialise work on values it can prove constant, and it keeps every branch and cache perfectly predicted. Read inputs from state that the compiler cannot treat as constant, and use realistic payloads.\n\nWith JMH this becomes one benchmark method per encoder that returns the encoded bytes, a `@State` holding a set of realistic orders, warm-up and measurement iterations, several forks, and the result reported with its error. Running the GC profiler as well shows bytes allocated per operation.\n\n**The load test.** Fifty looping users form a closed system: when the service slows down, users wait and send less, so the slow periods are under-represented. That is coordinated omission, and it makes the latency look better than what users at a fixed arrival rate would see. A mean also hides the tail. Use an open model (a fixed arrival rate, latency measured from the intended send time), record histograms and compare p50 and p99 at the same target rate, over repeated runs.\n\n**The claim.** The encoder\'s improvement can only reduce request latency by the share of request time spent in encoding. A CPU profile of the service gives that share. A defensible report reads like: "encode time per operation for production-shaped orders fell from X to Y (interval), allocation from A to B; at 2,000 req/s, p99 moved from P to Q across three runs".',
    productionImplications:
      'Announced speed-ups that do not survive production erode trust in every later performance claim, and decisions such as cancelling a capacity increase get made on them. Keep benchmarks in the repository with JMH, run them with forks and warm-up, and compare against a stored baseline. For service-level claims, use open-model load tests and production percentiles before and after the release, and say which percentile and which rate a number refers to.',
    misconceptions: [
      {
        claim: 'A loop of a million iterations is long enough to make warm-up negligible.',
        correction: 'The order effect also comes from what the first variant leaves behind, compiled shared code and profiles, so a long loop does not remove it. Separate JVMs do.',
      },
      {
        claim: 'If a load test ran at the target request rate, its latency numbers can be trusted.',
        correction: 'A closed-loop generator lowers its rate while the system is slow and records few of the slow requests. The latency must be measured from when each request should have been sent.',
      },
    ],
    modelAnswer:
      'Neither number supports the claim. The benchmark runs the old encoder first in the same JVM, so it pays for warm-up and JIT compilation that the new one then reuses; it ignores the result, so the JIT may drop work; and it encodes one constant object. I would write a JMH benchmark that returns the encoded bytes, reads realistic orders from state, warms up and runs several forks, and reports time and allocation with an error. The load test is closed loop, so a slowdown reduces the request rate and hides itself, and a mean says nothing about the tail. I would run an open-model test at the target rate, compare p50 and p99 over repeated runs, and use a profile to show how much of a request is encoding, which bounds the latency gain.',
    followUps: [
      {
        prompt: 'How would you convince yourself that the JIT has not optimised away the work you meant to measure?',
        difficulty: 'expert',
        keyPoints: [
          'Consume every result: return it from the benchmark method or pass it to a Blackhole',
          'Compare with an empty baseline benchmark; a result close to the baseline is suspicious',
          'Check that the time scales with input size as the algorithm should',
          'Inspect the hot compiled code with a profiler that shows assembly when doubt remains',
        ],
        modelAnswer:
          'First I make sure every result is consumed, by returning it or passing it to a Blackhole, and the inputs come from non-final state. Then I sanity-check the numbers: compare with an empty baseline benchmark, and check that doubling the payload roughly doubles the time. A score that does not move with the input, or sits near the baseline, means the work has gone. If doubt remains, I look at the hot compiled code with an assembly-level profiler.',
      },
      {
        prompt: 'The JMH result shows the new encoder 30 percent faster, yet production p99 did not change after the release. How can both be true?',
        difficulty: 'expert',
        keyPoints: [
          'Encoding may be a small share of request time; the rest bounds the gain',
          'p99 is often set by waiting (database, pools, GC pauses, queueing) that the encoder does not affect',
          'Production payloads may differ from the benchmark inputs',
          'Check with a profile and with traces of slow requests before and after',
        ],
        modelAnswer:
          'Both are plausible. If encoding is 5 percent of a request, a 30 percent faster encoder saves about 1.5 percent of it, which disappears in normal variation. The tail is usually set by waiting, such as database calls, pool waits, GC pauses or queueing, which the encoder does not touch. The benchmark inputs may also differ from production payloads. I would look at CPU profiles and traces of slow requests from before and after the release to see where the tail time actually goes.',
      },
    ],
    prerequisites: ['JIT compilation and warm-up', 'Latency percentiles', 'Closed and open load models'],
    versions: [
      { tech: 'Java', range: '21', note: 'HotSpot tiered compilation; the warm-up effect was reproduced on JDK 21.0.5 in docs/verification/part7d/benchmark-warmup.md.' },
      { tech: 'JMH', range: '1.x' },
    ],
    references: [
      { title: 'OpenJDK JMH sample 08: dead code', url: 'https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_08_DeadCode.java', kind: 'official' },
      { title: 'OpenJDK JMH sample 10: constant folding', url: 'https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_10_ConstantFold.java', kind: 'official' },
      { title: 'OpenJDK JMH sample 12: forking', url: 'https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_12_Forking.java', kind: 'official' },
      { title: 'Gil Tene: wrk2 README, coordinated omission and constant-throughput load', url: 'https://github.com/giltene/wrk2', kind: 'article' },
      { title: 'Google SRE book, chapter 6: Monitoring Distributed Systems (worrying about your tail)', url: 'https://sre.google/sre-book/monitoring-distributed-systems/', kind: 'book' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'An independent model reviewed it against the JMH samples, wrk2 and Gil Tene on coordinated omission, the USE method and the SRE book, re-ran the warm-up benchmark on JDK 21 and the exhibit script; its findings were applied and a re-review approved them. One machine, no JMH run. No human expert review.',
      fingerprint: '182bda26576bf3c0',
    },
  },
])
