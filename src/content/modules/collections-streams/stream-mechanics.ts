import { code, defineQuestions } from '@/content/define'

export default defineQuestions('collections-streams', 'stream-mechanics', [
  {
    id: 'collections-stream-001',
    tags: ['streams', 'lazy-evaluation', 'sorted', 'short-circuit', 'peek'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Evaluation order in a pipeline with sorted and limit',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.ArrayList;
          import java.util.List;
          import java.util.stream.Collectors;
          import java.util.stream.Stream;

          public class Lazy {
              static final List<String> log = new ArrayList<>();

              public static void main(String[] args) {
                  Stream<String> pipeline = Stream.of("pear", "fig", "plum", "kiwi")
                          .filter(s -> { log.add("F:" + s); return s.length() == 4; })
                          .map(s -> { log.add("M:" + s); return s.toUpperCase(); })
                          .sorted()
                          .peek(s -> log.add("P:" + s))
                          .limit(2);

                  System.out.println(log.size());

                  List<String> result = pipeline.collect(Collectors.toList());

                  System.out.println(String.join(" ", log));
                  System.out.println(result);
              }
          }
        `,
        expectedOutput: '0\nF:pear M:pear F:fig F:plum M:plum F:kiwi M:kiwi P:KIWI P:PEAR\n[KIWI, PEAR]\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`0`, then `F:pear M:pear F:fig F:plum M:plum F:kiwi M:kiwi P:KIWI P:PEAR`, then `[KIWI, PEAR]`',
        rationale:
          'Correct. Nothing runs until `collect`. Each element then travels through `filter` and `map` before the next one starts. `sorted` must receive every element before it can emit any, and after it `limit(2)` stops the flow once two elements have passed `peek`.',
      },
      {
        id: 'b',
        text: '`0`, then `F:pear F:fig F:plum F:kiwi M:pear M:plum M:kiwi P:KIWI P:PEAR`, then `[KIWI, PEAR]`',
        rationale:
          'This is stage-by-stage execution, as if each operation produced an intermediate collection. Streams push one element through consecutive stateless stages before taking the next.',
      },
      {
        id: 'c',
        text: '`0`, then `F:pear M:pear F:fig F:plum M:plum P:PEAR P:PLUM`, then `[PEAR, PLUM]`',
        rationale:
          '`limit` cannot cut the stream short above `sorted`: which two elements come first is known only after all of them have been seen. `kiwi` is processed and sorts to the front.',
      },
      {
        id: 'd',
        text: '`0`, then `F:pear M:pear F:fig F:plum M:plum F:kiwi M:kiwi P:KIWI P:PEAR P:PLUM`, then `[KIWI, PEAR]`',
        rationale:
          'Below `sorted` the pipeline is lazy again. When `limit` has taken two elements it signals that it needs no more, and `sorted` stops handing out the rest, so `PLUM` never reaches `peek`.',
      },
      {
        id: 'e',
        text: '`7`, then `F:pear M:pear F:fig F:plum M:plum F:kiwi M:kiwi P:KIWI P:PEAR`, then `[KIWI, PEAR]`',
        rationale:
          'Intermediate operations only describe the pipeline. No lambda is called until the terminal operation starts, so the log is still empty at the first `println`.',
      },
    ],
    answer: 'a',
    explanation:
      'Three rules explain the output.\n\n1. **Laziness.** `filter`, `map`, `sorted`, `peek` and `limit` are intermediate operations. They build a pipeline description and return at once. The first `println` shows an empty log. Work starts with the terminal operation `collect`.\n2. **One element at a time.** Stateless stages are fused: `pear` passes `filter` and `map` before `fig` is even looked at. `fig` fails the filter and goes no further. Hence `F:pear M:pear F:fig F:plum M:plum F:kiwi M:kiwi`.\n3. **Stateful barrier.** `sorted` cannot emit anything until it has seen the whole input, so it buffers `PEAR`, `PLUM`, `KIWI`. Everything above it runs for every element, whatever comes later in the pipeline. Once the input ends, it sorts and pushes elements downstream one by one: `KIWI`, then `PEAR`. At that point `limit(2)` is satisfied and requests cancellation, and `sorted` stops; `PLUM` never reaches `peek`.',
    productionImplications:
      'The order of operations decides how much work a pipeline does. A `limit` or `findFirst` only saves work for the stages between the source and the first stateful operation; after a `sorted` or `distinct` the whole input has already been read and buffered, which on a large or infinite source means memory exhaustion or a hang. Put filters as early as possible and expensive mappings as late as possible. Laziness also means a stream that is built but never given a terminal operation does nothing, a frequent cause of "my `peek` or `map` side effect never ran", and that a stream cannot be consumed twice.',
    misconceptions: [
      {
        claim: 'Each stream operation processes the whole collection and hands a new collection to the next.',
        correction: 'Stateless stages are fused into a single pass. Only stateful operations such as `sorted` and `distinct` buffer elements.',
      },
      {
        claim: '`limit(n)` guarantees that only n elements are ever processed.',
        correction:
          'It bounds what flows downstream of it. Upstream of a stateful operation, every element is still processed.',
      },
    ],
    modelAnswer:
      'It prints zero first, because building the pipeline runs nothing; streams are lazy until the terminal operation. Then the log shows filter and map interleaved per element: pear is filtered and mapped, fig is filtered out, plum and kiwi are filtered and mapped. Sorted is a barrier: it has to collect all three surviving elements before it can emit the smallest. After sorting it pushes kiwi and pear through peek, and then limit two is satisfied and cancels, so plum is never peeked. The result is kiwi and pear. The practical lesson is that short-circuiting only saves work between the source and the first stateful operation.',
    followUps: [
      {
        prompt: 'Rewrite the pipeline idea so that finding the two alphabetically first matching names does not sort the whole input. When does that matter?',
        difficulty: 'advanced',
        keyPoints: [
          'Sorting everything is O(n log n) time and O(n) memory; only the best k are needed',
          'Keep a bounded heap or TreeSet of size k while streaming: O(n log k) time and O(k) memory',
          'For k = 1 use min with a comparator, which is a single pass',
          'It matters for large inputs and small k; for small inputs sorted().limit(k) is clearer',
        ],
      },
      {
        prompt: 'Why is `peek` a poor place for business side effects?',
        difficulty: 'advanced',
        keyPoints: [
          'It runs only for elements that are actually pulled through, which depends on short-circuiting and on downstream operations',
          'Since Java 9, count() may skip the pipeline entirely when the size is computable from the source',
          'In parallel streams it runs concurrently and in no defined order',
          'It is documented as mainly a debugging aid; do the side effect in the terminal operation',
        ],
      },
    ],
    prerequisites: ['Intermediate versus terminal operations', 'Lambda expressions'],
    versions: [{ tech: 'Java', range: '8+', note: 'Output verified on Java 17.' }],
    references: [
      {
        title: 'java.util.stream package summary (Java SE 21 API): stream operations and pipelines',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html',
        kind: 'official',
      },
      {
        title: 'Stream (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Stream.html',
        kind: 'official',
      },
    ],
    hints: ['Does any lambda run before `collect` is called?', 'Can `sorted` emit its first element before it has seen the last one?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'collections-stream-002',
    tags: ['parallel-streams', 'fork-join-pool', 'blocking-io', 'side-effects', 'code-review'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Reviewing a .parallel() added to a request handler',
    prompt:
      'In a code review, a colleague has changed a request handler that enriches up to 500 order lines per request. Each line needs a call to a remote pricing service that takes about 40 ms. The change is one word:\n\n`lines.stream().parallel().map(line -> pricingClient.price(line)).forEach(results::add);`\n\nwhere `results` is an `ArrayList`. On the colleague\'s machine the endpoint became about eight times faster.\n\nWhat feedback do you give, and what would you propose instead?',
    rubric: [
      { id: 'race', text: 'Spots the data race: forEach from several threads adds to a non-thread-safe ArrayList, losing elements or throwing; collect or toList is the correct form', weight: 3, level: 'must' },
      { id: 'common-pool', text: 'Explains that parallel streams run on the shared common ForkJoinPool, sized to the CPU count, for the whole JVM', weight: 3, level: 'must' },
      { id: 'blocking', text: 'Explains that blocking I/O in that pool starves every other parallel stream and CompletableFuture default-executor task in the process', weight: 3, level: 'must' },
      { id: 'no-control', text: 'Notes the lack of control: parallelism tied to cores not to the dependency, no per-call timeout, no bulkhead or backpressure toward the pricing service', weight: 2, level: 'senior' },
      { id: 'alternative', text: 'Proposes a fit-for-purpose alternative: a batch endpoint, or bounded concurrency on a dedicated executor or virtual threads with a semaphore, with timeouts', weight: 3, level: 'must' },
      { id: 'context', text: 'Mentions thread-bound context that does not follow into pool threads: MDC, security context, transactions, request scope', weight: 2, level: 'senior' },
      { id: 'when-useful', text: 'States when parallel streams do help: CPU-bound, large data, cheap splitting, stateless and associative operations, and measured', weight: 2, level: 'senior' },
      { id: 'load', text: 'Considers the system effect under concurrent requests: fan-out multiplies load on the pricing service; the laptop result does not transfer to production', weight: 2, level: 'staff' },
      { id: 'review-tone', text: 'Frames the feedback constructively: acknowledges the real latency problem and offers a path, not just a veto', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Approves because the benchmark is faster',
      'Suggests only replacing the ArrayList with a synchronized list and keeping the rest',
      'Believes each parallel stream gets its own thread pool',
      'Recommends raising the common pool parallelism globally as the fix',
    ],
    explanation:
      'There are two separate problems and one good instinct.\n\n**Correctness.** `forEach(results::add)` on a parallel stream calls `ArrayList.add` from several threads at once. `ArrayList` is not thread-safe: elements are lost, `null` slots appear, or `ArrayIndexOutOfBoundsException` is thrown, intermittently. The order of results is also arbitrary. The stream way is to let the framework assemble the result: `.map(...).toList()` or `collect(...)`, which is safe in parallel and keeps encounter order.\n\n**Execution model.** A parallel stream runs on the **common `ForkJoinPool`**, shared by the whole JVM, with a parallelism of (available processors − 1) plus the calling thread. That pool is designed for CPU-bound tasks that never block. Here every task blocks for 40 ms on the network. With 8 cores, 500 calls still take about 500 × 40 / 8 ms = 2.5 s, and during that time the pool is occupied, so every other parallel stream and every `CompletableFuture` using the default executor in the process waits. Under several simultaneous requests they all compete for the same few threads; in a 2-CPU container the "speed-up" is 2× at most. There is no timeout, no limit chosen for the pricing service, and thread-bound context (logging MDC, security context, transaction) is absent on the pool threads.\n\n**The instinct is right**: 500 sequential calls of 40 ms are 20 s, and that needs fixing. Better options, in order of preference:\n\n1. Ask whether the pricing service has, or can get, a **batch endpoint**: one call instead of 500.\n2. Otherwise run the calls with **explicit, bounded concurrency**: a dedicated executor (or virtual threads on Java 21 and later) with a semaphore sized to what the pricing service can take, a timeout per call and for the whole request, and a defined behaviour for partial failure.\n\nParallel streams remain a good tool for CPU-bound work over large, cheaply splittable data with stateless, associative operations, when a measurement shows a gain.',
    productionImplications:
      'Blocking calls on the common pool cause incidents that are hard to trace: an unrelated endpoint slows down because its parallel stream or asynchronous continuation is queued behind another feature\'s I/O, while CPU is idle. A thread dump shows `ForkJoinPool.commonPool-worker` threads in socket reads. Fan-out from a request handler also multiplies load on the dependency by the request concurrency, so a slow pricing service is hit hardest exactly when it is struggling. Concurrency toward a dependency should be an explicit, named resource with a limit, a timeout and metrics.',
    misconceptions: [
      {
        claim: 'Adding `.parallel()` is a free speed-up for any stream.',
        correction:
          'It adds splitting and merging overhead and uses a pool shared by the whole process. It pays off for CPU-bound work on large, splittable data, and it can be slower or harmful elsewhere.',
      },
      {
        claim: 'Stream operations are thread-safe, so a parallel stream can write to any collection.',
        correction:
          'The framework is safe only for what it manages. Lambdas that mutate shared state race with each other; use `collect`, which gives each thread its own container and merges them.',
      },
    ],
    modelAnswer:
      'I would start by agreeing with the goal: five hundred sequential calls of forty milliseconds is twenty seconds, so something has to change. But I would not merge this version, for two reasons.\n\nFirst, it has a race. forEach on a parallel stream adds to an ArrayList from several threads, so we will lose results or get exceptions now and then. Collecting with toList fixes that and keeps the order.\n\nSecond, and more important, parallel streams run on the common fork-join pool, which is shared by the whole JVM and sized to the number of cores. It is meant for CPU work. Here each task blocks on the network, so one request occupies the pool for a couple of seconds and everything else that uses it, other parallel streams and default CompletableFuture stages, queues behind it. The speed-up on an eight-core laptop will not hold in a two-CPU container under concurrent requests, and we get no timeout, no limit toward the pricing service, and no MDC or security context on those threads.\n\nWhat I would propose: first ask the pricing team for a batch endpoint, because one call beats five hundred. If that is not possible, do the fan-out explicitly, with a dedicated executor or virtual threads, a semaphore sized to what pricing can handle, a timeout per call and overall, and a decision on what to do when some calls fail.',
    followUps: [
      {
        prompt: 'Someone suggests the trick of submitting the parallel stream from inside a custom `ForkJoinPool` so that it does not use the common pool. What do you think?',
        difficulty: 'advanced',
        keyPoints: [
          'It works in practice because fork-join tasks run in the pool of the thread that starts them, but it is an implementation detail, not documented API',
          'It isolates the common pool but still gives no per-task timeout, no backpressure and blocking tasks in a work-stealing pool',
          'Pools created per request leak threads unless they are shut down',
          'An ExecutorService with CompletableFuture, or structured use of virtual threads, expresses the intent directly',
        ],
        modelAnswer:
          'It does work today: a parallel stream started from a task inside a fork-join pool uses that pool, because fork-join tasks stay in the pool of the thread that forks them. But that behaviour is not part of the documented contract, so I do not want production code to depend on it. It also only solves the isolation problem. I still have blocking calls in a pool designed for non-blocking work, no timeout per call and no way to tell the stream to slow down. And people tend to create such a pool per request and forget to shut it down. If I want bounded concurrent I/O, I would rather say so in the code with an executor and futures, or virtual threads and a semaphore.',
      },
      {
        prompt: 'For a CPU-bound stream, what determines whether going parallel pays off, and which pipeline shapes parallelise badly?',
        difficulty: 'expert',
        keyPoints: [
          'Total work: number of elements times cost per element must be large enough to outweigh splitting and merging',
          'Source splittability: arrays, ArrayList and ranges split well; LinkedList, iterate and I/O-backed sources split poorly',
          'Operations that depend on encounter order or global state are expensive in parallel: limit, skip, findFirst, sorted, distinct on ordered streams',
          'Merging cost: collecting into maps with groupingBy merges maps; groupingByConcurrent or unordered can help',
          'Boxing and memory bandwidth can dominate; verify with JMH on production-like hardware',
        ],
        modelAnswer:
          'Roughly, it has to be enough work that is easy to divide. The total, elements times cost per element, must clearly exceed the overhead of splitting, scheduling and merging. The source has to split cheaply and evenly: arrays, ArrayList and int ranges are good, while a LinkedList, Stream.iterate or lines from a file are poor. The operations must be stateless and associative. Then some shapes fight parallelism: limit, skip and findFirst on an ordered stream need coordination to respect encounter order, sorted and distinct need to see everything, and collectors that merge maps pay for the merge at every level. If order does not matter I can say unordered or use findAny or a concurrent collector. And I would only keep it if a JMH benchmark on realistic hardware shows the gain.',
      },
    ],
    prerequisites: ['Stream pipelines', 'Thread pools', 'Blocking versus CPU-bound work'],
    versions: [{ tech: 'Java', range: '8+', note: '`Stream.toList()` needs Java 16; virtual threads as an alternative need Java 21.' }],
    references: [
      {
        title: 'java.util.stream package summary (Java SE 21 API): parallelism, non-interference and side effects',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html',
        kind: 'official',
      },
      {
        title: 'ForkJoinPool (Java SE 21 API): the common pool',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.html',
        kind: 'official',
      },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 48: Use caution when making streams parallel' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'collections-stream-003',
    tags: ['reduce', 'collect', 'mutable-reduction', 'string-concatenation', 'complexity'],
    difficulty: 'intermediate',
    format: 'complexity',
    interaction: 'numeric',
    title: 'The cost of joining strings with reduce',
    prompt:
      'A list holds 10,000 strings of 10 characters each. They are joined into one string with the reduction below. Every step creates a new `String` and copies both operands into it.\n\n**Approximately how many characters are copied in total**, in millions?',
    exhibits: [
      {
        id: 'reduce',
        kind: 'code',
        language: 'java',
        code: code`
          String joined = words.stream().reduce("", (a, b) -> a + b);
        `,
      },
    ],
    unit: 'million characters',
    expected: 500,
    fullWithinPct: 10,
    partialWithinFactor: 2.1,
    explanation:
      '`reduce` is an **immutable** reduction: each step must return a new value. With strings, step *i* concatenates the result so far, which has 10 × (*i* − 1) characters, with the next 10 characters, and copies all 10 × *i* of them into a new string.\n\nTotal characters copied:\n\n10 × (1 + 2 + … + 10,000) = 10 × (10,000 × 10,001 / 2) = **500,050,000**, about 500 million, to build a string of only 100,000 characters. The cost is Θ(n²) in the number of strings, and each intermediate string is garbage at once.\n\nThe right tool is a **mutable** reduction:\n\n```java\nString joined = words.stream().collect(Collectors.joining());\n```\n\n`collect` creates one container (here a `StringBuilder`), appends each element in amortised constant time and converts once at the end: about 100,000 characters appended plus a few buffer growths, Θ(n).\n\nThe general rule: use `reduce` when combining two values is cheap and yields a small value (sums, minimum, maximum). Use `collect` when the result is a container that grows (strings, lists, maps).',
    productionImplications:
      'Accidentally quadratic reductions pass tests with ten elements and time out or exhaust the allocator with a hundred thousand: string joins, `reduce` that merges immutable lists or maps, or `BigDecimal`-based accumulation that builds collections per step. The opposite mistake is worse: passing a mutable identity to `reduce`, such as `reduce(new StringBuilder(), StringBuilder::append)` or `reduce(new ArrayList<>(), ...)`. That appears to work sequentially, but the single identity object is shared, so in a parallel stream the threads corrupt it. `collect` exists for exactly this case: it creates a container per thread and merges them.',
    misconceptions: [
      {
        claim: '`reduce` and `collect` are interchangeable ways to fold a stream.',
        correction:
          '`reduce` combines values into a new value at each step; `collect` mutates a container. For growing results the first is quadratic and the second linear.',
      },
      {
        claim: 'The identity passed to `reduce` is a starting container that the stream fills.',
        correction: 'It must be a true identity value that is never modified. A mutable object used as identity is shared by all threads of a parallel stream.',
      },
    ],
    modelAnswer:
      'About five hundred million. Reduce is an immutable reduction, so every step builds a new string and copies everything accumulated so far plus the next element. Step i copies ten times i characters, and the sum from one to ten thousand is about fifty million, times ten, so roughly five hundred million characters copied to produce a hundred thousand. That is quadratic. The right operation is collect with Collectors.joining, which appends into one StringBuilder and is linear. My rule is reduce for cheap values such as sums and maxima, and collect whenever the result is a growing container. And I never pass a mutable object as the identity of reduce, because a parallel stream shares it between threads.',
    followUps: [
      {
        prompt: 'What must hold for the identity and the accumulator of `reduce` for the result to be correct in a parallel stream?',
        difficulty: 'advanced',
        keyPoints: [
          'The accumulator must be associative: (a op b) op c equals a op (b op c)',
          'The identity must satisfy identity op x equals x, because it is used once per chunk',
          'The functions must be stateless and non-interfering',
          'Counter-example: reduce(10, Integer::sum) adds 10 once per chunk in parallel; subtraction is not associative',
        ],
      },
      {
        prompt: 'How does `collect(supplier, accumulator, combiner)` stay safe in parallel although the containers are mutable?',
        difficulty: 'advanced',
        keyPoints: [
          'The supplier is called once per chunk, so each thread mutates its own container',
          'The combiner merges two finished containers; no container is ever shared while it is being filled',
          'Encounter order is preserved by combining in order',
          'A collector with the CONCURRENT characteristic instead shares one concurrent container, as groupingByConcurrent does',
        ],
      },
    ],
    prerequisites: ['String immutability', 'Arithmetic series', 'Stream terminal operations'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title: 'java.util.stream package summary (Java SE 21 API): reduction operations and mutable reduction',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html',
        kind: 'official',
      },
      {
        title: 'Collectors.joining (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html#joining()',
        kind: 'official',
      },
    ],
    hints: ['How long is the accumulated string when the i-th word is added?', 'Sum an arithmetic series: 1 + 2 + … + n = n(n + 1) / 2.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'collections-stream-004',
    tags: ['optional', 'orelse', 'orelseget', 'eager-evaluation'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Falling back to a default rate with Optional',
    prompt: 'What does this program print? The output lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.Map;
          import java.util.Optional;

          public class Rates {
              static int lookups = 0;

              static String loadDefaultRate() {
                  lookups++;
                  System.out.println("loading default");
                  return "0.00";
              }

              public static void main(String[] args) {
                  Map<String, String> rates = Map.of("EUR", "0.25");

                  String a = Optional.ofNullable(rates.get("EUR")).orElse(loadDefaultRate());
                  String b = Optional.ofNullable(rates.get("EUR")).orElseGet(Rates::loadDefaultRate);
                  String c = Optional.ofNullable(rates.get("SEK")).orElseGet(Rates::loadDefaultRate);

                  System.out.println(a + " " + b + " " + c);
                  System.out.println(lookups);
              }
          }
        `,
        expectedOutput: 'loading default\nloading default\n0.25 0.25 0.00\n2\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`loading default`, `loading default`, `0.25 0.25 0.00`, `2`',
        rationale:
          'Correct. The argument of `orElse` is an ordinary method argument, so `loadDefaultRate()` runs before `orElse` is called, although the value is present and the result is discarded. `orElseGet` calls its supplier only for the empty Optional of `SEK`.',
      },
      {
        id: 'b',
        text: '`loading default`, `0.25 0.25 0.00`, `1`',
        rationale:
          'This assumes `orElse` evaluates its fallback only when the Optional is empty. Java evaluates method arguments before the call, so the default is loaded for `a` as well.',
      },
      {
        id: 'c',
        text: '`loading default`, `loading default`, `loading default`, `0.25 0.25 0.00`, `3`',
        rationale:
          '`orElseGet` receives a `Supplier`, not a value. The method reference is not invoked until the Optional turns out to be empty, so it does not run for `b`.',
      },
      {
        id: 'd',
        text: '`loading default`, then a `NullPointerException` on the line that computes `c`',
        rationale:
          '`Map.of(...)` rejects `null` keys and values, but `get` with an absent key simply returns `null`. `Optional.ofNullable(null)` is an empty Optional; only `Optional.of(null)` throws.',
      },
    ],
    answer: 'a',
    explanation:
      '`orElse(T other)` and `orElseGet(Supplier<? extends T> supplier)` return the same thing, but they differ in **when the fallback is computed**:\n\n- `orElse(loadDefaultRate())`: Java evaluates arguments before calling a method. `loadDefaultRate()` runs first, prints, increments the counter, and only then does `orElse` look at the Optional and discard the value it was given.\n- `orElseGet(Rates::loadDefaultRate)`: the argument is a `Supplier`. Creating the method reference does not call it; `orElseGet` invokes it only when the Optional is empty.\n\nSo the fallback runs for `a` (needlessly) and for `c` (needed), but not for `b`: two lines of `loading default`, then `0.25 0.25 0.00`, then `2`.\n\nThe rule of thumb: use `orElse` for constants and values that already exist (`orElse(BigDecimal.ZERO)`), and `orElseGet` for anything that computes, allocates, logs or performs I/O.',
    productionImplications:
      'The eager `orElse` is a frequent hidden cost: `findById(id).orElse(createDefaultAccount())` inserts a default account on every lookup, `orElse(remoteClient.fetch())` makes a network call even on cache hits, and a fallback that throws or logs an error does so on the happy path. These show up as unexplained load on a dependency or as phantom rows. Code review heuristic: if the argument to `orElse` contains parentheses, check whether it should be `orElseGet`, or `orElseThrow` if absence is an error.',
    misconceptions: [
      {
        claim: '`orElse` only evaluates its argument when the Optional is empty.',
        correction: 'Its argument is evaluated before the call, every time. Only the supplier passed to `orElseGet` is deferred.',
      },
      {
        claim: '`Optional.ofNullable(map.get(k))` throws when the key is missing.',
        correction: 'A missing key makes `get` return `null`, and `ofNullable(null)` is simply an empty Optional.',
      },
    ],
    modelAnswer:
      'It prints loading default twice, then 0.25 0.25 0.00, then two. orElse takes a value, and Java evaluates arguments before the call, so loadDefaultRate runs for the EUR lookup even though the rate is present; the result is just thrown away. orElseGet takes a supplier, which is only invoked when the Optional is empty, so it runs for SEK but not for the second EUR lookup. In real code that difference is a database call or an insert on every request, so I use orElse only for constants and orElseGet for anything that does work.',
    followUps: [
      {
        prompt: 'When is `Optional` a poor choice as a field type or method parameter?',
        difficulty: 'intermediate',
        keyPoints: [
          'Optional was designed as a return type that signals "maybe no result"',
          'As a field it adds an allocation and is not Serializable',
          'As a parameter it forces callers to wrap values and still allows a null Optional',
          'Overloads or a nullable parameter with clear documentation are usually simpler',
        ],
      },
      {
        prompt: 'A lookup chain tries a cache, then a database, then a remote service. How do you express it with Optional so that each step runs only if needed?',
        difficulty: 'advanced',
        keyPoints: [
          'Optional.or(Supplier<Optional<T>>) (Java 9) chains lazily: cache().or(this::fromDb).or(this::fromRemote)',
          'Each supplier is invoked only when the previous result is empty',
          'Using orElse(fromDb()) would query every source on every call',
          'Errors in a step should propagate or be mapped explicitly, not be turned into an empty Optional silently',
        ],
      },
    ],
    prerequisites: ['Argument evaluation order', 'Method references and Supplier'],
    versions: [{ tech: 'Java', range: '9+', note: '`Map.of` needs Java 9; `Optional` and `orElseGet` exist since Java 8.' }],
    references: [
      {
        title: 'Optional (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html',
        kind: 'official',
      },
      {
        title: 'Java Language Specification (SE 21): 15.12.4 Run-Time Evaluation of Method Invocation',
        url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.12.4',
        kind: 'spec',
      },
    ],
    hints: ['When is the argument of an ordinary method call evaluated?', 'What is the type of the parameter of `orElseGet`?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-stream-005',
    tags: ['streams', 'count', 'lazy-evaluation', 'side-effects', 'sized-streams'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Counting a mapped stream that has a side effect',
    prompt:
      'A developer adds an audit counter inside stream lambdas to check how many ids were processed. What does this program print on OpenJDK 17 or later? The three lines are shown in order.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.List;
          import java.util.concurrent.atomic.AtomicInteger;

          public class Audit {
              public static void main(String[] args) {
                  List<String> ids = List.of("p1", "p2", "p3", "p4");
                  AtomicInteger audited = new AtomicInteger();

                  long a = ids.stream()
                          .map(id -> { audited.incrementAndGet(); return id.toUpperCase(); })
                          .count();
                  System.out.println(a + " " + audited.get());

                  long b = ids.stream()
                          .filter(id -> id.startsWith("p"))
                          .map(id -> { audited.incrementAndGet(); return id.toUpperCase(); })
                          .count();
                  System.out.println(b + " " + audited.get());

                  long c = ids.stream()
                          .peek(id -> audited.incrementAndGet())
                          .count();
                  System.out.println(c + " " + audited.get());
              }
          }
        `,
        expectedOutput: '4 0\n4 4\n4 4\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`4 4`, `4 8`, `4 12`',
        rationale:
          'This assumes every intermediate operation runs once per element. Since Java 9, `count()` may skip the pipeline when the size is known from the source and no operation can change it, which is the case for the first and third pipelines.',
      },
      {
        id: 'b',
        text: '`4 0`, `4 4`, `4 4`',
        rationale:
          'Correct. The first and third pipelines are SIZED end to end (`map` and `peek` do not change the number of elements), so `count()` returns the list size without traversing. The `filter` in the second pipeline makes the size unknown, so that pipeline runs and the counter reaches 4.',
      },
      {
        id: 'c',
        text: '`4 0`, `4 0`, `4 0`',
        rationale:
          'The second pipeline cannot be skipped: after a `filter` the number of elements is unknown until each element has been tested, and every element that passes goes through `map`.',
      },
      {
        id: 'd',
        text: '`4 4`, `4 8`, `4 8`',
        rationale:
          'This assumes only `peek` is skipped. The optimisation does not distinguish between `peek` and `map`: it applies whenever no stage can change the element count, and then no lambda of the pipeline runs.',
      },
    ],
    answer: 'b',
    explanation:
      'The `Stream.count()` documentation says that an implementation may choose not to execute the pipeline if it can compute the count directly from the source; then no source elements are traversed and **no intermediate operations are evaluated**, and behavioural parameters with side effects "may be affected".\n\nOpenJDK (since Java 9) does this when the stream is **SIZED** at the terminal operation:\n\n1. `List.of(...).stream()` is SIZED: the source knows it has 4 elements.\n2. `map` and `peek` preserve the size, so the pipeline is still SIZED and `count()` returns 4 without calling either lambda. The counter stays at 0.\n3. `filter` clears the SIZED flag, because the count depends on the predicate. That pipeline must run: 4 elements pass the filter, `map` runs 4 times.\n4. The third pipeline is SIZED again, so `peek` is skipped and the counter stays at 4.\n\nThe broader lesson is the one in the `java.util.stream` package documentation: side effects in behavioural parameters are discouraged, and the stream implementation is free to elide, reorder or batch their invocation as long as the result is the same.',
    productionImplications:
      'Code that relies on side effects inside `map` or `peek`, such as audit counters, metrics, logging or "mark as processed" updates, can silently stop doing them when the terminal operation changes (`collect` to `count`), when a `filter` is removed in a refactoring, or when the source changes from a SIZED list to an unsized one. The behaviour change happened on a JDK upgrade (8 to 9), which is the worst time to discover it. Put effects where they are guaranteed: in `forEach`, or in an explicit loop, and keep `map` and `peek` pure. Use `peek` only for debugging.',
    misconceptions: [
      {
        claim: 'Every intermediate operation runs once for every element that reaches it.',
        correction: 'Only as far as the terminal operation needs it. Short-circuiting stops early, and `count()` on a sized pipeline may not traverse at all.',
      },
      {
        claim: '`peek` is a safe place to record that an element was processed.',
        correction: 'Its documentation describes it as mainly a debugging aid; the implementation may skip it, for example under `count()`.',
      },
    ],
    modelAnswer:
      'It prints four zero, four four, four four. Since Java 9, count is allowed to skip the pipeline when it can get the size directly from the source. A list stream is sized, and map and peek do not change the size, so in the first and third pipelines count just returns four and the lambdas never run. The filter in the second pipeline makes the size unknown, so that pipeline really runs and map is called four times. The takeaway for me is that side effects do not belong in map or peek; if I need to audit or count processing, I do it in forEach or in a loop where execution is guaranteed.',
    followUps: [
      {
        prompt: 'Which other pipeline shapes cause intermediate operations to run for fewer elements than the source has?',
        difficulty: 'advanced',
        keyPoints: [
          'Short-circuiting terminal operations: findFirst, findAny, anyMatch, allMatch, noneMatch',
          'Short-circuiting intermediate operations: limit and takeWhile',
          'Since Java 10 flatMap is lazy with respect to short-circuiting, so inner streams are not fully consumed',
          'Under sorted(), all upstream elements are consumed before any downstream element is produced',
        ],
      },
      {
        prompt: 'How would you count the elements a pipeline really processes, for monitoring, without relying on side effects in `map`?',
        difficulty: 'advanced',
        keyPoints: [
          'Make the count part of the result: collect into a summary record that holds both the data and the count',
          'Or use Collectors.teeing to compute the count and the main result in one pass',
          'Or move the work to a loop or forEach where every element is guaranteed to be visited',
          'Metrics updates from inside lambdas are acceptable only where the terminal operation forces traversal and the effect is idempotent',
        ],
      },
    ],
    prerequisites: ['Stream laziness', 'Intermediate and terminal operations'],
    versions: [{ tech: 'Java', range: '9+', note: 'count() may skip the pipeline for sized streams since Java 9; Java 8 always traversed.' }],
    references: [
      {
        title: 'Stream.count (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Stream.html#count()',
        kind: 'official',
      },
      {
        title: 'java.util.stream package summary: side effects',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html#SideEffects',
        kind: 'official',
      },
    ],
    hints: ['Can the number of elements change in each pipeline before `count()`?', 'Does `count()` need to look at the elements if it already knows how many there are?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'collections-stream-006',
    tags: ['parallel-streams', 'encounter-order', 'side-effects', 'unordered', 'foreach'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Ordering and side effects in parallel streams',
    prompt: 'Which statements about Java streams are correct? Select **all** that apply.',
    options: [
      {
        id: 'foreach-order',
        text: 'On a parallel stream, `forEach` may run the action concurrently and in any order, while `forEachOrdered` follows encounter order at the cost of parallelism.',
        rationale:
          'Correct. The `forEach` documentation states explicitly that for parallel pipelines it does not respect encounter order. `forEachOrdered` processes elements one at a time in encounter order, so the action itself is effectively sequential.',
      },
      {
        id: 'collect-needs-sync',
        text: '`collect(Collectors.toList())` on a parallel stream needs a synchronized result list, because several worker threads add to the same list.',
        rationale:
          'Incorrect. A collector gives each subtask its own container from the supplier and merges the partial results with the combiner. No container is shared between threads, and the result keeps encounter order.',
      },
      {
        id: 'shared-list',
        text: '`IntStream.range(0, 100_000).parallel().forEach(results::add)` with a plain `ArrayList` can lose elements or throw `ArrayIndexOutOfBoundsException`.',
        rationale:
          'Correct. Several threads call `ArrayList.add` concurrently. Without synchronisation they race on the size field and on growing the backing array, so elements are overwritten or an index beyond the array is written.',
      },
      {
        id: 'peek-every',
        text: '`peek` is guaranteed to run for every source element before the terminal operation returns, even when the pipeline ends in `findFirst` or `limit`.',
        rationale:
          'Incorrect. `peek` runs only for elements that actually flow through that stage. Short-circuiting operations such as `findFirst` or `limit` stop early, and `count()` may skip the pipeline entirely.',
      },
      {
        id: 'unordered',
        text: 'Calling `unordered()` on a parallel pipeline can make `distinct()` and `limit(n)` cheaper, because they no longer have to respect encounter order.',
        rationale:
          'Correct. The package documentation names these operations: preserving order in parallel requires buffering and coordination. Without the ordering constraint, `limit` can take any n elements and `distinct` can keep any occurrence.',
      },
      {
        id: 'sorted-foreach',
        text: '`list.parallelStream().sorted().forEach(System.out::println)` prints the elements in sorted order, because `sorted()` imposes an encounter order.',
        rationale:
          'Incorrect. `sorted()` does define an encounter order, but `forEach` on a parallel stream ignores it. Use `forEachOrdered`, or collect first and then print.',
      },
    ],
    answer: ['foreach-order', 'shared-list', 'unordered'],
    explanation:
      'Three ideas explain all six statements.\n\n**Encounter order is a property of the stream; respecting it is a property of the operation.** A stream from a `List` or after `sorted()` has an encounter order. `collect`, `toList`, `forEachOrdered`, `findFirst` and `limit` respect it even in parallel. `forEach` and `findAny` explicitly do not. So `sorted().forEach(...)` in parallel prints in an unpredictable order.\n\n**Respecting order in parallel has a cost.** `limit(n)` must return the *first* n elements, `distinct()` the *first* occurrence, which requires buffering and coordination across subtasks. `unordered()` removes that constraint when the caller does not care.\n\n**Side effects on shared state are the caller\'s problem.** Collectors are safe in parallel because each subtask has its own container and the framework merges them. A lambda that writes into a shared, non-thread-safe collection is a data race. The fix is not a synchronized list (which serialises the work) but a collector. And because the framework may skip or reorder lambda invocations, `peek` and other side effects are not guaranteed to run per element.',
    productionImplications:
      'Parallel streams fail in two quiet ways: wrong order (reports and files whose line order changes between runs) and lost data (a shared `ArrayList` or `HashMap` filled from `forEach`). Neither shows up reliably in tests on a laptop with small inputs. In code review, flag any parallel stream whose lambdas touch external mutable state, and any `forEach` whose output order matters. Before going parallel at all, measure: the common `ForkJoinPool` is shared by the whole JVM, and small or I/O-bound workloads usually get slower.',
    misconceptions: [
      {
        claim: 'Collecting a parallel stream into a list requires a thread-safe list.',
        correction: 'Collectors use per-subtask containers and merge them. Only manual `forEach(list::add)` needs synchronisation, and should be replaced by `collect`.',
      },
      {
        claim: 'Sorting a stream makes the next operation process elements in sorted order.',
        correction: 'Only operations that respect encounter order do so. `forEach` on a parallel stream does not.',
      },
    ],
    modelAnswer:
      'Three are correct. forEach on a parallel stream runs elements concurrently in any order, and forEachOrdered restores encounter order at the cost of parallelism for that step. Adding to a plain ArrayList from a parallel forEach is a data race and can lose elements or throw. And unordered can make distinct and limit cheaper in parallel because they no longer have to find the first elements. The false ones: collect with toList does not need a synchronized list, because each subtask has its own container; peek is not guaranteed to see every element; and sorted followed by a parallel forEach does not print in order.',
    followUps: [
      {
        prompt: 'How does `collect(supplier, accumulator, combiner)` stay correct in parallel, and what must the combiner satisfy?',
        difficulty: 'intermediate',
        keyPoints: [
          'The supplier creates a fresh container per subtask; accumulator adds elements into it; combiner merges two containers',
          'Combining must be associative and compatible with the accumulator, so that any split gives the same result',
          'For ordered streams the combiner is called with the left and right partial results in order',
          'Mutable containers are fine because no container is shared between threads',
        ],
      },
      {
        prompt: 'When is `Collectors.groupingByConcurrent` preferable to `groupingBy` on a parallel stream, and what do you give up?',
        difficulty: 'advanced',
        keyPoints: [
          'groupingBy merges per-subtask maps, which is expensive when there are many keys',
          'groupingByConcurrent accumulates into one ConcurrentMap shared by all threads, avoiding the merge',
          'It is an unordered collector: the order of elements inside each group is not preserved',
          'Worth it only for large parallel inputs where the merge dominates; measure',
        ],
      },
    ],
    prerequisites: ['Parallel streams basics', 'Encounter order', 'Data races'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      {
        title: 'java.util.stream package summary: ordering, side effects and parallelism',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html',
        kind: 'official',
      },
      {
        title: 'Stream.forEach (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Stream.html#forEach(java.util.function.Consumer)',
        kind: 'official',
      },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '72c9cc13649f7686', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Java SE 21 java.util.stream package summary (side-effects) and Stream Javadoc (peek, forEach, forEachOrdered).' },
  },
  {
    id: 'collections-stream-007',
    tags: ['streams', 'resource-management', 'try-with-resources', 'spring-data', 'lazy-evaluation'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Streams backed by database cursors and files',
    prompt:
      'A reporting endpoint exports up to ten million payments as CSV. The repository returns `Stream<Payment>` from a Spring Data JPA query method so that rows are read lazily; another code path uses `Files.lines` over a nightly export file. The service layer maps and filters the stream and returns it, and the controller writes it to the response.\n\nUnder load the service leaks database connections and file handles, and some requests fail with errors saying that the connection or result set is already closed.\n\nExplain how a stream over an I/O resource differs from a stream over a collection, what causes each symptom, and how you would design this code path.',
    rubric: [
      { id: 'lazy-resource', text: 'Explains that the stream is lazy and holds an open resource (cursor, connection, file handle) until it is closed, unlike a stream over an in-memory collection', weight: 3, level: 'must' },
      { id: 'close', text: 'States that terminal operations do not close a stream, and that the code that consumes it must close it with try-with-resources', weight: 3, level: 'must' },
      { id: 'leak-cause', text: 'Attributes the leaks to streams that are returned but never closed, or abandoned when an exception or client disconnect interrupts the write', weight: 2, level: 'must' },
      { id: 'tx-scope', text: 'Attributes the "already closed" errors to consuming the stream outside the transaction or persistence context that opened it, for example after the service method returned', weight: 3, level: 'senior' },
      { id: 'ownership', text: 'Designs a single owner: open, consume and close in one scope (callback or consumer passed in), instead of returning a live stream across layers', weight: 2, level: 'senior' },
      { id: 'memory', text: 'Addresses memory: fetch size, read-only transaction, detaching or clearing the persistence context so that entities do not accumulate', weight: 2, level: 'senior' },
      { id: 'operations', text: 'Considers operational limits: long-held connections exhaust the pool, statement timeouts, a dedicated pool or replica for exports, or an asynchronous export to object storage', weight: 2, level: 'staff' },
      { id: 'exceptions', text: 'Mentions that I/O errors surface during the terminal operation (for example UncheckedIOException from Files.lines), possibly after part of the response is written', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Believes that a terminal operation such as forEach closes the stream automatically',
      'Fixes the closed-connection errors by enabling open-session-in-view or keeping a transaction open for the whole HTTP request without discussing the cost',
      'Proposes collecting all ten million rows into a list to avoid the problem',
      'Adds .parallel() to make the export faster',
    ],
    explanation:
      'The rubric lists signals of a strong answer; designs vary.\n\n**Collections versus resources.** A stream over a `List` holds nothing that needs releasing; abandoning it is harmless. A stream over a cursor or a file holds an OS or database resource from the moment it is created until `close()` is called. `BaseStream` implements `AutoCloseable`. The `Stream` documentation says that most streams need no closing, but a stream whose source is an I/O channel, such as one returned by `Files.lines`, must be opened in a try-with-resources statement or similar. **Terminal operations do not close the stream**: a close handler registered with `onClose` does not run after `forEach`, only on `close()`.\n\n**Symptom 1: leaks.** The service returns a live stream; nobody calls `close()`. Even if the controller consumes it fully, the cursor and connection, or the file handle, stay open until something else reclaims them. An exception or a client that disconnects in the middle of the write leaves the stream half consumed and open.\n\n**Symptom 2: already closed.** The Spring Data reference documentation states that a returned `Stream` wraps store-specific resources and must be closed after use. Spring Data JPA also refuses to execute a streaming query method without a surrounding transaction that keeps the connection open (an `InvalidDataAccessApiUsageException`, checked in the source of 3.2, 3.5 and 4.0). The most likely cause of the errors is that the service method that opened the transaction returns the stream to the controller: the transaction ends and releases the connection, and the controller then pulls rows from a cursor that no longer has one. Reproducing the exact message needs the real stack, which this item does not do.\n\n**Design.** Give the stream a single owner that opens, consumes and closes it in one scope. Sketch, not a complete program: the repository, the entity manager and the `filter(...)` predicate are placeholders, and it was not compiled:\n\n```java\n@Transactional(readOnly = true)\npublic void exportPayments(LocalDate day, Consumer<Payment> sink) {\n    try (Stream<Payment> rows = repository.streamByDay(day)) {\n        rows.filter(...).forEach(p -> {\n            sink.accept(p);\n            entityManager.detach(p);\n        });\n    }\n}\n```\n\nThe controller passes a sink that writes CSV to the response, so nothing escapes the transaction. Set a JDBC fetch size so the driver really streams (the PostgreSQL driver, for example, reads the whole result by default, and uses a cursor only when the fetch size is positive, auto-commit is off and the statement is forward-only), detach or periodically clear entities so that the persistence context does not grow to ten million objects, and give the query a timeout. For the file path, the same structure: `try (Stream<String> lines = Files.lines(path))`, and expect `UncheckedIOException` during the terminal operation, possibly after part of the response was already sent, which affects how errors are reported to the client.\n\nOperationally, a ten-million-row export holds a connection for minutes. Exports should use a separate small pool or a read replica, or run asynchronously into object storage with a download link, so that they cannot starve the request path.',
    productionImplications:
      'Leaked cursors show up as a connection pool stuck at its maximum with active connections that do nothing, followed by request timeouts across unrelated endpoints; leaked file handles show up as "Too many open files". Both develop slowly and look like load problems. Enable pool leak detection (for example HikariCP\'s leak detection threshold) in non-production environments, add a test that the export closes its stream when the consumer throws, and keep long-running exports off the main pool. Returning a live `Stream` from a repository or service method across a transaction boundary should be treated as a review finding.',
    misconceptions: [
      {
        claim: 'A stream is closed automatically when its terminal operation completes.',
        correction: 'Terminal operations do not call `close()`. Streams that hold resources must be closed explicitly, normally with try-with-resources.',
      },
      {
        claim: 'Returning a lazy stream from a transactional service method is fine because the data is read later.',
        correction: 'Reading later is exactly the problem: the transaction and connection are released when the method returns, so the cursor is no longer usable.',
      },
    ],
    modelAnswer:
      'A stream over a list holds nothing, so dropping it is harmless. A stream over a cursor or a file holds a connection or a file handle until close is called, and terminal operations do not call close. That explains the leaks: the service returns the stream and nobody closes it, and if the client disconnects mid-download it is abandoned half-read. The closed-connection errors come from crossing the transaction boundary: Spring Data needs the stream consumed inside the transaction that opened it, and when the service method returns, the transaction ends and the cursor loses its connection.\n\nSo I give the stream one owner. The service method is read-only transactional, opens the stream in try-with-resources, and pushes each row into a sink that the controller provides, so the stream never leaves that scope. I set a fetch size so the driver really streams, detach or clear entities so the persistence context does not grow, and put a timeout on the query. Files.lines gets the same try-with-resources, and I handle the UncheckedIOException that can come in the middle of the write.\n\nFinally, a ten-million-row export holds a connection for minutes, so I would put exports on a separate pool or replica, or make them asynchronous into object storage, so they cannot exhaust the pool for normal requests.',
    followUps: [
      {
        prompt: 'The client disconnects halfway through the download. Walk through what happens to the stream, the transaction and the connection in your design.',
        difficulty: 'expert',
        keyPoints: [
          'The next write to the response throws an IOException (wrapped or unchecked), which propagates out of forEach',
          'try-with-resources closes the stream, which closes the result set and statement',
          'The unchecked exception leaves the @Transactional method; Spring rolls back on RuntimeException and Error by default, which releases the connection to the pool',
          'Without the try-with-resources and transaction scope, the cursor would stay open until the pool or database reclaimed it',
        ],
        modelAnswer:
          'The next write to the response fails with an I/O exception, which bubbles out of the sink and out of forEach. Because the stream is in try-with-resources, close runs on the way out, which closes the result set and the statement. The exception then leaves the transactional method, so the read-only transaction is rolled back and the connection goes back to the pool. I would log it at a low level, because a disconnecting client is normal. In the original design nothing closes the cursor, so each aborted download leaves a connection busy until a timeout reclaims it.',
      },
      {
        prompt: 'The export must be consistent: all rows as of one moment, although reading takes ten minutes while payments keep arriving. How do you achieve that, and what does it cost?',
        difficulty: 'expert',
        keyPoints: [
          'Run the whole read in one transaction at REPEATABLE READ (in PostgreSQL the snapshot is taken at the first non-transaction-control statement), so every row comes from the same snapshot',
          'A long snapshot keeps old row versions alive, so vacuum cannot remove them (PostgreSQL), and a read that outlives the undo data can fail with snapshot too old (Oracle)',
          'Alternatively filter by an immutable high-water mark (created_at or id up to a captured value) if rows are append-only',
          'Or export from a replica or a periodic snapshot table to keep the load off the primary',
        ],
        modelAnswer:
          'The simplest way is to read everything in one transaction at repeatable read, which in PostgreSQL gives one snapshot for the whole read, so rows arriving during the export are invisible. The cost is a ten-minute snapshot: old row versions cannot be vacuumed on the primary while it is open, and in Oracle the read can hit snapshot too old. If payments are append-only, I prefer capturing a high-water mark first, such as the maximum id or a cut-off timestamp, and exporting everything up to it, which is consistent without a long snapshot. And I would run it against a replica so the primary is not affected.',
      },
    ],
    prerequisites: ['Stream laziness', 'try-with-resources', 'Transactions and connection pools'],
    versions: [
      { tech: 'Java', range: '8+', note: 'BaseStream is AutoCloseable; Files.lines streams must be closed.' },
      { tech: 'Spring Boot', range: '3 and 4', note: 'Spring Data JPA stream query methods must run inside a transaction, and the returned stream must be closed.' },
    ],
    references: [
      {
        title: 'Stream (Java SE 21 API): class description, streams that need closing',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Stream.html',
        kind: 'official',
      },
      {
        title: 'Files.lines (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/file/Files.html#lines(java.nio.file.Path)',
        kind: 'official',
      },
      {
        title: 'Spring Data JPA reference: streaming query results',
        url: 'https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL JDBC driver: getting results based on a cursor',
        url: 'https://jdbc.postgresql.org/documentation/query/',
        kind: 'official',
      },
      {
        title: 'PostgreSQL documentation: Repeatable Read isolation level',
        url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'claims', 'references', 'versions'],
      fingerprint: 'ae5c9dfceb0db9c1',
      limitations: 'The Spring Data transaction check was read from source (3.2, 3.5, 4.0), not run. The Java sketch was not compiled. The cause of the already-closed errors is reasoned, not reproduced.',
    },
  },
  {
    id: 'collections-stream-008',
    tags: ['pure-functions', 'side-effects', 'functional-programming', 'referential-transparency'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Which of these methods are pure functions',
    prompt:
      'A **pure function** returns a result that depends only on its arguments, and has no observable effect other than returning that result. Pure functions can be called twice, cached or reordered without changing the program. Select **all** methods in the exhibit that are pure.',
    exhibits: [
      {
        id: 'methods',
        kind: 'code',
        language: 'java',
        code: code`
          static int counter = 0;

          static long feeMinor(long amountMinor) { return amountMinor / 100; }

          static int nextId() { return ++counter; }

          static List<Integer> sortedCopy(List<Integer> in) {
              List<Integer> out = new ArrayList<>(in);
              Collections.sort(out);
              return out;
          }

          static void sortInPlace(List<Integer> in) { Collections.sort(in); }

          static boolean expired(Instant deadline) { return deadline.isBefore(Instant.now()); }

          static String label(Order o) {
              log.info("labelling {}", o.id());
              return "#" + o.id();
          }
        `,
      },
    ],
    options: [
      {
        id: 'fee',
        text: '`feeMinor`',
        rationale: 'Correct. The result is a function of the argument only, and nothing outside the method is read or changed.',
      },
      {
        id: 'sorted-copy',
        text: '`sortedCopy`',
        rationale:
          'Correct. It mutates only a list it created itself, never the argument, and the result depends only on the contents of the argument. Local mutation that nobody can observe does not make a function impure.',
      },
      {
        id: 'next-id',
        text: '`nextId`',
        rationale: 'Incorrect. It reads and changes a static variable, so two calls with the same (empty) arguments return different results.',
      },
      {
        id: 'sort-in-place',
        text: '`sortInPlace`',
        rationale: 'Incorrect. It changes its argument, an effect that callers can observe, and it returns nothing: it exists only for the side effect.',
      },
      {
        id: 'expired',
        text: '`expired`',
        rationale: 'Incorrect. It reads the clock, a hidden input. The same `deadline` gives `false` now and `true` later. Passing the current time as a parameter would make it pure.',
      },
      {
        id: 'label',
        text: '`label`',
        rationale: 'Incorrect. The return value depends only on `o`, but logging is an observable effect. A call cannot be removed or repeated without changing what is logged.',
      },
    ],
    answer: ['fee', 'sorted-copy'],
    explanation:
      'Purity is judged by two questions: does the result depend on anything other than the arguments (hidden inputs such as the clock, randomness, a static variable, a database), and does the call do anything beyond returning (writes to arguments, files, logs, global state)?\n\nPure functions are easy to test (no set-up, no mocks), safe to run in parallel, and can be memoised. The streams API expects its lambdas to be pure: the documentation requires that behavioural parameters be **non-interfering** and, for most operations, **stateless**, because a pipeline may evaluate elements lazily, in a different order, or in parallel.\n\nThe design technique that follows is to keep a **functional core**, which computes results from values, and a thin **imperative shell**, which reads the clock, the database and the network and performs the effects. `expired(deadline, now)` is the usual refactoring of the clock case.',
    productionImplications:
      'Side effects hidden inside `map`, `filter` or `peek` run in unpredictable numbers and orders with parallel or short-circuiting streams, and in retries. Isolating effects at the edges makes code deterministic enough to test without mocks, and makes it safe to retry or to run in parallel.',
    misconceptions: [
      {
        claim: 'A method is impure if it mutates anything at all.',
        correction: 'Mutation of a local object that never escapes cannot be observed by a caller, so it does not affect purity. Mutating an argument or shared state does.',
      },
      {
        claim: 'A method that returns the same value each time is pure.',
        correction: 'Purity is also about effects. `label` returns a value determined by its argument, but it logs, so it is not pure.',
      },
    ],
    modelAnswer:
      'feeMinor and sortedCopy are pure. feeMinor depends only on its argument, and sortedCopy only mutates a list it created, so nobody can observe the mutation. nextId changes a static counter, sortInPlace changes its argument, expired reads the clock, which is a hidden input, and label logs, which is an observable effect even though its result depends only on the order. I would keep the pure parts as the core and push the effects to the edges, for instance by passing the current time as a parameter.',
    followUps: [
      {
        prompt: 'Why is a lambda with a side effect inside `stream().map(...)` risky?',
        difficulty: 'intermediate',
        keyPoints: [
          'Streams are lazy: the effect runs only when a terminal operation pulls elements, and may be skipped by short-circuiting',
          'In a parallel stream the effects run in several threads and in no defined order, so shared state needs synchronisation',
          'The documentation says behavioural parameters should be non-interfering and, where required, stateless',
        ],
      },
    ],
    prerequisites: ['Methods', 'Side effects'],
    versions: [{ tech: 'Java', range: '8+' }],
    references: [
      { title: 'java.util.stream package summary: Side-effects, Non-interference and Statelessness (Java SE 17 API)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/stream/package-summary.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'compiled'], limitations: 'The exhibit methods compiled and run on JDK 17.0.15. The stream package summary (stateless, non-interfering, side effects) read. Not verified: the parallel, retry and functional-core remarks are judgement.', fingerprint: '64c238f3d1a90ffe' },
  },
])
