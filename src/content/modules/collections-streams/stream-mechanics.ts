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
])
