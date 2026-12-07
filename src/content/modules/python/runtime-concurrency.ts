import { code, defineQuestions } from '@/content/define'

export default defineQuestions('python', 'runtime-concurrency', [
  {
    id: 'python-runtime-001',
    tags: ['gil', 'threading', 'free-threading', 'multiprocessing', 'atomicity'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What the global interpreter lock does and does not give you',
    prompt:
      'Assume **CPython 3.12, the default build** (GIL enabled), on an 8-core Linux host. Select **all** statements that are correct.',
    options: [
      {
        id: 'cpu-threads',
        text: 'Two threads that each run a CPU-bound pure-Python loop finish in about the same wall-clock time as running the two loops one after the other.',
        rationale:
          'Correct. Only the thread holding the GIL executes Python bytecode, so the two loops are interleaved on one core at a time. Lock hand-offs can even make the threaded version slightly slower.',
      },
      {
        id: 'atomic-increment',
        text: '`counter += 1` on a shared global needs no lock, because the GIL allows only one thread to execute bytecode at a time.',
        rationale:
          'Incorrect. The statement is a read, an add and a write: several bytecode instructions. The interpreter may hand the GIL to another thread between them, and an update is lost. The GIL protects the interpreter\'s internal state, not the invariants of your data.',
      },
      {
        id: 'io-release',
        text: 'While one thread waits in a blocking socket read, another thread can execute Python bytecode.',
        rationale:
          'Correct. CPython releases the GIL around blocking system calls such as socket and file I/O and `time.sleep`, and reacquires it when the call returns. This is why threads help I/O-bound work.',
      },
      {
        id: 'c-extensions',
        text: 'Threads that spend their time inside C code which releases the GIL, such as `hashlib` digests of large buffers, can use several cores at once.',
        rationale:
          'Correct. Extension code may release the GIL while it works on data that the interpreter cannot touch. `hashlib` documents this for inputs above 2047 bytes; many numeric libraries do the same.',
      },
      {
        id: 'removed-313',
        text: 'Since Python 3.13 the standard build has no GIL; keeping the GIL requires a special build.',
        rationale:
          'Incorrect, it is the other way round. PEP 703 added an *optional* free-threaded build in 3.13 (experimental) that 3.14 declared officially supported. The default build still has the GIL.',
      },
      {
        id: 'free-processes',
        text: 'Moving CPU-bound work to `multiprocessing` sidesteps the GIL at essentially no cost, because worker processes share the parent\'s Python objects.',
        rationale:
          'Incorrect. Each process has its own interpreter and its own GIL, which does give parallelism, but arguments and results are pickled and copied between processes, and workers take time and memory to start. For small tasks the overhead can exceed the gain.',
      },
    ],
    answer: ['cpu-threads', 'io-release', 'c-extensions'],
    explanation:
      'The global interpreter lock is a mutex inside CPython. A thread must hold it to execute Python bytecode or touch Python objects. Its purpose is to keep the interpreter itself consistent, above all the reference counts, without a lock per object.\n\n**What follows from that**\n\n- CPU-bound pure-Python threads do not run in parallel. A running thread is asked to release the GIL after a switch interval (5 ms by default, see `sys.setswitchinterval`).\n- The GIL is released around blocking I/O and by C extensions that choose to release it, so I/O-bound threads overlap their waiting, and some native computation is parallel.\n- The GIL does **not** make your code thread-safe. A switch can occur between the bytecodes of `counter += 1` or between a check and the act that depends on it. Individual operations on built-in types implemented in C, such as `list.append`, happen to be atomic, but compound operations are not. Use `threading.Lock`, `queue.Queue` or other explicit coordination.\n\n**Processes** give real CPU parallelism because each has its own interpreter, at the price of start-up time, memory, and serialising everything that crosses the boundary.\n\n**Free-threaded builds.** PEP 703 introduced a separate build without the GIL (`python3.13t`). It was experimental in 3.13 and is officially supported but still optional in 3.14 (PEP 779). On such a build CPU-bound threads do run in parallel, and races that the GIL used to make rare become ordinary.',
    productionImplications:
      'Choose the model from the workload. I/O-bound fan-out (HTTP calls, database queries) works well with threads or asyncio. CPU-bound pure-Python work needs processes, native code that releases the GIL, or a free-threaded build after checking that every C extension you depend on supports it: importing an extension that does not declare support re-enables the GIL at runtime. A typical symptom of the GIL in a threaded web worker is one CPU-heavy request raising the latency of unrelated requests in the same process, while host CPU usage stays near one core. Write thread-safe code regardless of the build: correctness that depends on the GIL is an implementation detail and stops holding on free-threaded Python.',
    misconceptions: [
      {
        claim: 'The GIL makes Python code thread-safe.',
        correction:
          'It protects interpreter internals. Compound operations on shared data, including `+=` and check-then-act sequences, still race and need explicit locks.',
      },
      {
        claim: 'Threads are useless in Python because of the GIL.',
        correction:
          'Threads overlap waiting time. For I/O-bound workloads they scale well, because the GIL is released during blocking calls.',
      },
      {
        claim: 'Python 3.13 removed the GIL.',
        correction:
          'It added an optional free-threaded build. The default interpreter still has the GIL, and 3.14 made the free-threaded build supported, not default.',
      },
    ],
    modelAnswer:
      'The GIL is a lock in CPython that a thread has to hold to run bytecode, and it exists to protect the interpreter, mainly reference counts. So two CPU-bound pure-Python threads take turns and finish no sooner than sequential code. But the lock is released around blocking I/O and by C extensions that release it, which is why threads are effective for I/O-bound work and for some native computation such as hashing large buffers. It does not make my code thread-safe: counter plus-equals one is several bytecodes and can lose updates, so I still use locks or queues. For CPU-bound work I go to processes and accept pickling and start-up costs. And I am careful with versions: 3.13 introduced an optional free-threaded build under PEP 703, 3.14 made it officially supported, but the default build still has the GIL.',
    followUps: [
      {
        prompt: 'A thread pool of 50 threads makes 50 HTTP calls at once and it is clearly faster than a loop. What limits how far this scales?',
        difficulty: 'advanced',
        keyPoints: [
          'Only the waiting overlaps; the Python work per response (parsing, object creation) is still serialised by the GIL',
          'When the CPU share per request is significant, throughput flattens at about one core and latency grows',
          'Each thread costs stack memory and context switches; downstream limits and connection pools also cap useful concurrency',
          'Measure CPU time versus wall time per task to see which regime you are in',
        ],
      },
      {
        prompt: 'What would you check before moving a service to a free-threaded build?',
        difficulty: 'expert',
        keyPoints: [
          'Every C extension must support free threading; one that does not declare support causes the GIL to be re-enabled when it is imported',
          'Single-threaded code runs somewhat slower on the free-threaded build and memory use is higher; measure with the real workload',
          'Latent data races in application code that the GIL made rare will now occur; audit shared mutable state and add locks',
          'Built-in containers stay internally consistent, but compound operations are still not atomic',
          'Roll out behind a canary and compare error rates and latency, with a quick path back to the default build',
        ],
      },
    ],
    prerequisites: ['Threads versus processes', 'Race conditions', 'Reference counting in CPython'],
    versions: [
      { tech: 'CPython', range: '3.12 and earlier', note: 'Only GIL-enabled builds exist.' },
      { tech: 'CPython', range: '3.13', note: 'Optional free-threaded build (PEP 703), experimental.' },
      { tech: 'CPython', range: '3.14+', note: 'Free-threaded build officially supported but still optional (PEP 779); the default build keeps the GIL.' },
    ],
    references: [
      { title: 'Python glossary: global interpreter lock', url: 'https://docs.python.org/3/glossary.html#term-global-interpreter-lock', kind: 'official' },
      { title: 'PEP 703: Making the Global Interpreter Lock Optional in CPython', url: 'https://peps.python.org/pep-0703/', kind: 'spec' },
      { title: 'PEP 779: Criteria for supported status for free-threaded Python', url: 'https://peps.python.org/pep-0779/', kind: 'spec' },
      { title: 'Python experimental support for free threading (HOWTO)', url: 'https://docs.python.org/3/howto/free-threading-python.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'python-runtime-002',
    tags: ['asyncio', 'event-loop', 'blocking-call', 'to-thread'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'An async endpoint that stalls unrelated requests',
    prompt:
      'A service runs on a single asyncio event loop. Whenever statements are being generated, every other endpoint, including `health_endpoint`, stops responding for hundreds of milliseconds, and the orchestrator\'s liveness probe times out. `render_pdf` wraps a synchronous third-party library that you cannot change.\n\nSelect the **one line** of the service code that must change.',
    snippet: {
      language: 'python',
      code: code`
        import asyncio
        import time


        async def fetch_statement(account_id: str) -> dict:
            await asyncio.sleep(0.05)          # stands for a non-blocking database call
            return {"account": account_id, "lines": 1200}


        def render_pdf(statement: dict) -> bytes:
            time.sleep(0.4)                    # stands for 400 ms inside the synchronous library
            return b"%PDF-" + statement["account"].encode()


        async def statement_endpoint(account_id: str) -> bytes:
            statement = await fetch_statement(account_id)
            pdf = render_pdf(statement)
            return pdf


        async def health_endpoint() -> str:
            return "ok"
      `,
    },
    answer: [17],
    lineNotes: {
      '6': 'This `await` suspends the coroutine and returns control to the event loop, which is exactly what asynchronous code should do while it waits.',
      '11': 'This line stands for work inside a library you cannot change. A synchronous function is allowed to block; the defect is where it is called from.',
      '16': 'Correct as written: the coroutine is awaited, so other tasks run during the database call.',
      '21': 'The health endpoint is a victim. It cannot run while another coroutine occupies the event loop thread.',
    },
    explanation:
      'An asyncio event loop runs all coroutines on **one thread** and switches between them only at `await` points. Line 17 calls a synchronous function that takes 400 ms. During that time the loop cannot run any other task, accept connections or fire timers: every request in the process waits, including the health check.\n\nThe fix is to move the blocking call off the event loop thread and await its completion:\n\n```python\npdf = await asyncio.to_thread(render_pdf, statement)\n```\n\n`asyncio.to_thread` (Python 3.9+) runs the function in the loop\'s default thread pool; `loop.run_in_executor(executor, ...)` does the same with an executor of your choice.\n\nWhich executor depends on what the library does. If it blocks on I/O or runs native code that releases the GIL, a thread is enough. If it is CPU-bound pure Python, a thread keeps the loop responsive, because the GIL is handed over between threads, but adds no throughput; a `ProcessPoolExecutor` does.\n\nMarking `render_pdf` as `async def` without changing its body would not help: a coroutine that never awaits blocks the loop just the same.',
    productionImplications:
      'A blocked event loop is a whole-process stall: p99 latency of every endpoint rises together, timeouts and heartbeats fire late, and liveness probes fail, so the orchestrator restarts healthy instances and makes the outage worse. Typical culprits are synchronous HTTP or database clients, large JSON or template rendering, password hashing, and `time.sleep`. Detect it with asyncio debug mode, which logs callbacks that run longer than `loop.slow_callback_duration` (100 ms by default), and with an event-loop-lag metric in production. When offloading, bound the concurrency with a semaphore or a dedicated executor, because the default thread pool is small and shared, and unbounded offloading only moves the queue.',
    misconceptions: [
      {
        claim: 'Code inside an `async def` function is non-blocking.',
        correction: 'Only `await` on a real asynchronous operation yields control. Any synchronous call inside a coroutine blocks the whole event loop for its duration.',
      },
      {
        claim: 'asyncio runs coroutines in parallel.',
        correction: 'It interleaves them on one thread. Concurrency comes from overlapping waits, not from parallel execution.',
      },
    ],
    modelAnswer:
      'The line to change is the call to render_pdf inside the async endpoint. The event loop is single-threaded and only switches tasks at await points, so a synchronous call that takes four hundred milliseconds freezes everything in the process for that long, including the health check. Since I cannot change the library, I move the call off the loop: await asyncio.to_thread of render_pdf, or run_in_executor with a process pool if the rendering is CPU-bound pure Python and I need throughput and not only responsiveness. I would also cap how many renders run at once, and I would add an event-loop-lag metric and turn on asyncio debug mode in staging, because it reports slow callbacks.',
    followUps: [
      {
        prompt: 'How would you find blocking calls like this one in a large codebase before they cause an incident?',
        difficulty: 'intermediate',
        keyPoints: [
          'Run tests and staging with asyncio debug mode (`PYTHONASYNCIODEBUG=1` or `asyncio.run(..., debug=True)`) and watch for slow-callback warnings',
          'Export an event-loop-lag metric: schedule a periodic task and measure how late it runs',
          'Lint for known blocking calls inside `async def` (synchronous HTTP clients, `time.sleep`, file I/O)',
          'Profile under load; a blocked loop shows the same stack on every sample',
        ],
      },
      {
        prompt: 'After the fix, 200 statement requests arrive at once. What new problems do you expect, and how do you handle them?',
        difficulty: 'advanced',
        keyPoints: [
          'The default executor has a limited number of threads (at most 32 by default), shared with every other `to_thread` and DNS lookup, so work queues up',
          'If rendering is CPU-bound, threads contend for the GIL and latency grows; use a bounded process pool sized to the cores',
          'Cancelling the awaiting task does not stop a thread that is already running the function',
          'Apply backpressure: a semaphore, a bounded queue, or reject early with 429 or 503; consider moving rendering to a background worker',
        ],
      },
    ],
    prerequisites: ['Coroutines and `await`', 'Event loop basics', 'Blocking versus non-blocking I/O'],
    versions: [{ tech: 'Python', range: '3.9+', note: '`asyncio.to_thread` was added in 3.9; earlier versions use `loop.run_in_executor`.' }],
    references: [
      {
        title: 'Developing with asyncio: Running blocking code, and debug mode',
        url: 'https://docs.python.org/3/library/asyncio-dev.html#running-blocking-code',
        kind: 'official',
      },
      { title: 'asyncio.to_thread', url: 'https://docs.python.org/3/library/asyncio-task.html#asyncio.to_thread', kind: 'official' },
    ],
    hints: ['Which lines give control back to the event loop, and which do not?', 'The library cannot change, so the fix has to be at a call site.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'python-runtime-003',
    tags: ['concurrency-model', 'multiprocessing', 'asyncio', 'threading', 'batch-processing'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Choosing a concurrency model for a slow nightly batch',
    prompt:
      'A nightly Python job at a fictional lender processes 20,000 partner statement files. For each file it:\n\n1. downloads the file over HTTPS from a partner API (about 300 ms, almost all of it waiting; the partner allows 20 concurrent requests);\n2. parses it and recalculates fees with `Decimal` arithmetic in pure Python (about 200 ms of CPU);\n3. writes about 50 rows to PostgreSQL.\n\nThe job is sequential, takes about three hours, and must finish within one hour next quarter. It runs on CPython 3.12 on an 8-core host.\n\nHow do you restructure it? Explain which concurrency mechanism you use for which stage, what each one costs, and how you keep the job correct and restartable.',
    rubric: [
      { id: 'classify', text: 'Classifies each stage as I/O-bound or CPU-bound and derives the mechanism from that, instead of applying one tool to everything', weight: 3, level: 'must' },
      { id: 'io-concurrency', text: 'Uses threads or asyncio for the downloads, bounded to the partner limit of 20 concurrent requests, with timeouts and retries', weight: 3, level: 'must' },
      { id: 'cpu-processes', text: 'Uses a process pool for the CPU-bound parsing and explains why threads do not help it on a GIL-enabled build', weight: 3, level: 'must' },
      { id: 'estimate', text: 'Does the arithmetic: about 100 min of waiting and 67 min of CPU, so roughly 5 min of download at concurrency 20 and 8 to 10 min of CPU on 8 cores', weight: 2, level: 'senior' },
      { id: 'process-costs', text: 'Names the costs of multiprocessing: pickling of arguments and results, start-up and memory per worker, and passes file paths or bytes instead of rich objects', weight: 2, level: 'senior' },
      { id: 'db-handling', text: 'Handles database resources correctly: no connection shared across processes, batched writes, a bounded number of connections', weight: 2, level: 'senior' },
      { id: 'backpressure', text: 'Connects the stages with bounded queues or bounded submission so that fast downloads cannot exhaust memory', weight: 2, level: 'senior' },
      { id: 'restartable', text: 'Makes the job idempotent and restartable per file (status table, upserts or a unique key), with failures isolated and reported', weight: 3, level: 'senior' },
      { id: 'measure', text: 'Profiles before and after, and verifies that the output is identical to the sequential version', weight: 2, level: 'staff' },
      { id: 'alternatives', text: 'Weighs alternatives and the future: distributing over several hosts or a queue, a free-threaded build and its prerequisites, and why they are or are not justified now', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Proposes threads for the Decimal recalculation and expects an eight-fold speed-up on a GIL-enabled build',
      'Opens 20,000 concurrent connections to the partner or ignores its concurrency limit',
      'Shares one database connection or one HTTP session object across forked worker processes',
      'Offers no way to resume after a failure other than rerunning everything, with duplicated rows as the result',
    ],
    explanation:
      'The rubric describes signals of a strong answer, not the only acceptable design.\n\n**Start with the numbers.** 20,000 files × 300 ms is 100 minutes of waiting. 20,000 × 200 ms is about 67 minutes of CPU. The database writes are the rest. The two large parts need different tools.\n\n**Downloads are I/O-bound.** The GIL is released while a thread waits on a socket, so a thread pool of 20 (or asyncio with a semaphore of 20) overlaps the waiting: 100 minutes ÷ 20 is about 5 minutes. More concurrency is not available because the partner caps it. Add timeouts, bounded retries with backoff, and respect rate-limit responses.\n\n**Parsing is CPU-bound pure Python.** On CPython 3.12 threads would execute it one at a time. A `ProcessPoolExecutor` with about 8 workers brings 67 minutes to roughly 8 to 10 minutes. The costs: each task\'s arguments and results are pickled, so pass the raw bytes or a file path in and compact rows out; workers take time and memory to start, so reuse them and use a `chunksize` when tasks are small. Module-level state is not shared: every worker has its own copy.\n\n**Database.** A connection must not be used by two processes. Either each worker opens its own connection after it starts, or workers return rows and a single writer in the parent inserts them in batches. Keep the total number of connections bounded.\n\n**Flow control.** Downloads will outrun parsing. Submit work through a bounded queue or limit the number of in-flight futures so that downloaded files do not pile up in memory.\n\n**Correctness and restart.** Track each file in a status table, make the write idempotent (a unique key on file id and row number with an upsert, or delete-and-insert per file in one transaction), isolate failures per file, and report them at the end. A rerun then processes only what is missing.\n\n**Verify.** Run old and new versions on the same sample and compare outputs exactly; decimal results must not depend on the worker that computed them.',
    productionImplications:
      'The most common outcome of "make it concurrent" is a faster job that is wrong in new ways: duplicate rows after a partial rerun, a partner that throttles or blocks the client, exhausted database connections, or an out-of-memory kill because nothing bounded the queue. The start method matters too: `fork` copies the parent\'s memory image, including open sockets and held locks, into each child, which is why connections must be created inside the worker; Python 3.14 changed the default on Linux from `fork` to `forkserver`, so code that silently relied on inherited globals breaks on upgrade. Also check that the Decimal context (precision, rounding) is set explicitly in each worker and not inherited by accident.',
    misconceptions: [
      {
        claim: 'asyncio makes Python code faster.',
        correction: 'It makes waiting cheaper. CPU-bound work inside a coroutine still runs on one thread and blocks every other task while it runs.',
      },
      {
        claim: 'A process pool is a drop-in replacement for a thread pool.',
        correction: 'Arguments and results must be picklable and are copied; global state is per process; connections and locks cannot be shared. The task interface usually has to be redesigned.',
      },
    ],
    modelAnswer:
      'I start from the numbers. Twenty thousand files at three hundred milliseconds is a hundred minutes of pure waiting, and at two hundred milliseconds of CPU it is about sixty-seven minutes of computation. Those are two different problems.\n\nThe downloads are I/O-bound, so I run them with a thread pool of twenty, or asyncio with a semaphore of twenty, because that is the partner limit. Waiting overlaps, so a hundred minutes becomes about five. I add timeouts and bounded retries with backoff.\n\nThe fee recalculation is pure-Python CPU work. On 3.12 with the GIL, threads would not help, so I use a process pool of about eight workers, which gets me to roughly ten minutes. I pass the raw bytes in and plain rows out, because everything crossing the process boundary is pickled, and I keep the workers alive for the whole run.\n\nFor the database, workers do not share a connection. I would have them return rows to a single writer that inserts in batches, which also keeps the connection count low. Between the stages I bound the number of in-flight files so that downloads cannot fill memory.\n\nFor correctness, every file has a row in a status table, and the write is idempotent per file, so a rerun only picks up what failed. Before switching over I run both versions on the same sample and compare the output exactly. That should bring three hours to about twenty minutes on one host. If volume grows tenfold I would move to a queue with several workers; I would not bet this job on a free-threaded build until every extension we use supports it.',
    followUps: [
      {
        prompt: 'With the process pool the job is only three times faster than sequential on eight cores, not eight. Where do you look?',
        difficulty: 'advanced',
        keyPoints: [
          'Serialisation: large arguments or results being pickled, visible as high CPU in the parent process',
          'A serial stage outside the pool, such as the single writer or the dispatch loop, now dominating (Amdahl\'s law)',
          'Too many small tasks without `chunksize`, so inter-process overhead dominates',
          'The host: fewer physical cores than logical ones, CPU limits of the container, memory pressure or swapping',
          'Profile parent and one worker separately instead of guessing',
        ],
        modelAnswer:
          'I would profile the parent and one worker separately. If the parent is at a hundred percent CPU, the bottleneck is on its side: pickling big results, or a serial stage such as the single database writer, and then Amdahl\'s law caps the speed-up. If workers are mostly idle, tasks are too small and the inter-process overhead dominates, so I batch them with a chunk size. I would also check the environment: a container limited to four CPUs, or eight logical cores that are four physical ones, gives exactly this picture. Then I fix the largest item and measure again.',
      },
      {
        prompt: 'A worker process is killed by the out-of-memory killer in the middle of the run. What happens with `ProcessPoolExecutor`, and how should the job behave?',
        difficulty: 'expert',
        keyPoints: [
          'The executor becomes broken: pending and running futures raise `BrokenProcessPool`, and it accepts no new work',
          'The job must treat this as a batch-level failure: record which files completed, recreate the pool, and resubmit the rest',
          'Idempotent per-file writes make the resubmission safe',
          'Find the cause: one oversized file, memory growth in a long-lived worker (mitigate with `max_tasks_per_child`), or too many workers for the memory available',
          'Alert on it; a job that silently retries forever hides a capacity problem',
        ],
        modelAnswer:
          'When a worker dies abruptly, the ProcessPoolExecutor marks itself broken: outstanding futures fail with BrokenProcessPool and the pool cannot be used again. So the job should catch that at the batch level, persist what has completed, create a new pool and resubmit the files that have no completed status. That is only safe because the per-file write is idempotent. Then I look for the cause. If it is one enormous file, I handle it separately or stream it. If memory grows over the life of a worker, I recycle workers with max tasks per child. If eight workers simply do not fit in memory, I reduce the count. And I would rather the job fail loudly after a limited number of pool restarts than loop all night.',
      },
    ],
    prerequisites: ['The GIL and when it is released', 'Thread pools and process pools', 'Idempotent writes'],
    versions: [
      { tech: 'CPython', range: '3.12', note: 'The scenario assumes a GIL-enabled build.' },
      { tech: 'CPython', range: '3.14+', note: 'Default multiprocessing start method on Linux changed from fork to forkserver.' },
    ],
    references: [
      { title: 'concurrent.futures: ThreadPoolExecutor and ProcessPoolExecutor', url: 'https://docs.python.org/3/library/concurrent.futures.html', kind: 'official' },
      { title: 'multiprocessing: contexts and start methods', url: 'https://docs.python.org/3/library/multiprocessing.html#contexts-and-start-methods', kind: 'official' },
      { title: 'What\'s New in Python 3.14: multiprocessing', url: 'https://docs.python.org/3/whatsnew/3.14.html', kind: 'official' },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'python-runtime-004',
    tags: ['reference-counting', 'garbage-collection', 'reference-cycles', 'finalizers'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'When objects with and without a reference cycle are freed',
    prompt: 'Assume the default CPython build (with the GIL), version 3.11 or later. What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          import gc

          freed = []


          class Node:
              def __init__(self, name):
                  self.name = name
                  self.peer = None

              def __del__(self):
                  freed.append(self.name)


          gc.disable()

          a = Node("a")
          del a
          print("after del a:", freed)

          b = Node("b")
          c = Node("c")
          b.peer = c
          c.peer = b
          del b, c
          print("after del b, c:", freed)

          gc.collect()
          print("after collect:", sorted(freed))
        `,
        expectedOutput: "after del a: ['a']\nafter del b, c: ['a']\nafter collect: ['a', 'b', 'c']\n",
      },
    ],
    options: [
      {
        id: 'a',
        text: "`after del a: []`, `after del b, c: []`, `after collect: ['a', 'b', 'c']`",
        rationale:
          'This treats CPython like a tracing-only runtime such as the JVM, where nothing is freed until a collection runs. CPython frees an object as soon as its reference count drops to zero.',
      },
      {
        id: 'b',
        text: "`after del a: ['a']`, `after del b, c: ['a', 'b', 'c']`, `after collect: ['a', 'b', 'c']`",
        rationale:
          '`del` removes names, not objects. After `del b, c` each node is still referenced by the other\'s `peer` attribute, so neither count reaches zero.',
      },
      {
        id: 'c',
        text: "`after del a: ['a']`, `after del b, c: ['a']`, `after collect: ['a', 'b', 'c']`",
        rationale:
          'Correct. `a` is freed immediately by reference counting. The cycle keeps `b` and `c` alive until the cyclic garbage collector runs, which `gc.collect()` forces even while automatic collection is disabled.',
      },
      {
        id: 'd',
        text: "`after del a: ['a']`, `after del b, c: ['a']`, `after collect: ['a']`",
        rationale:
          'Before Python 3.4, cycles containing objects with `__del__` were not collected and ended up in `gc.garbage`. PEP 442 removed that restriction, so the cycle is collected and both finalizers run.',
      },
    ],
    answer: 'c',
    explanation:
      'CPython uses two mechanisms.\n\n**Reference counting** is the primary one. Every object counts the references to it; when the count drops to zero the object is destroyed at once, `__del__` runs, and memory is released. `del a` removes the only reference, so `"a"` is recorded immediately.\n\n**The cyclic garbage collector** handles what reference counting cannot: groups of objects that refer to each other. After `del b, c` no name refers to the nodes, but each still has a count of one from the other\'s `peer` attribute. They stay alive until the collector finds the unreachable cycle. `gc.disable()` only stops *automatic* collection; `gc.collect()` still runs a full collection.\n\nSince Python 3.4 (PEP 442), objects with `__del__` inside a cycle are finalized and collected normally. The order in which `b` and `c` are finalized is not specified, which is why the program sorts the list.',
    productionImplications:
      'Reference counting makes resource release prompt and predictable for acyclic objects, which is why many CPython programs get away without `with` blocks for files. Do not rely on it: cycles delay release until a collection, other Python implementations do not use reference counting, and exceptions keep frames alive through tracebacks. Release sockets, files and locks explicitly. Cycles are also a latency concern: large heaps with many container objects make full collections take noticeable time, which is why some services tune `gc.set_threshold` or call `gc.freeze()` after start-up. Use `weakref` for back-references (parent pointers, caches, observers) to avoid creating cycles in the first place.',
    misconceptions: [
      {
        claim: '`del x` deletes the object.',
        correction: 'It deletes the name. The object is destroyed only when no references remain, which may be immediately or, with a cycle, at the next collection.',
      },
      {
        claim: 'Python frees memory only when the garbage collector runs.',
        correction: 'In CPython most objects are freed by reference counting the moment their last reference disappears. The collector exists for cycles.',
      },
    ],
    modelAnswer:
      'It prints a list with a after the first delete, still only a after deleting b and c, and a, b and c after the collect. CPython frees objects through reference counting, so a goes away immediately. b and c reference each other, so deleting the names leaves each with a count of one, and only the cyclic collector can reclaim them. Disabling gc stops automatic collection, but an explicit collect still runs, and since PEP 442 objects with finalizers in cycles are collected too. In practice I avoid relying on finalizers and use weak references for back-pointers.',
    followUps: [
      {
        prompt: 'An exception object is stored in a variable that outlives the `except` block. Why can that keep large objects alive, and what does Python do to limit it?',
        difficulty: 'intermediate',
        keyPoints: [
          'The exception holds its traceback, the traceback holds frames, and frames hold all their local variables',
          'A frame that refers to the exception creates a cycle that only the collector can break',
          'Python deletes the `as` name at the end of the `except` block for this reason',
          'Store only what is needed (message, type) or clear the traceback if the exception must be kept',
        ],
      },
      {
        prompt: 'Why do services that fork workers sometimes call `gc.freeze()` before forking?',
        difficulty: 'advanced',
        keyPoints: [
          'After fork, memory pages are shared copy-on-write between parent and child',
          'A collection in the child writes to GC metadata of objects inherited from the parent, which copies the pages they live on',
          '`gc.freeze()` moves current objects into a permanent generation that later collections ignore',
          'Reference count updates still write to objects, so it reduces copy-on-write rather than preventing it',
        ],
      },
    ],
    prerequisites: ['Objects and references', 'What a reference cycle is'],
    versions: [
      { tech: 'CPython', range: '3.4+', note: 'PEP 442: objects with __del__ in reference cycles are collected.' },
      { tech: 'CPython', range: '3.13+ free-threaded', note: 'Reference counting is implemented differently (biased and deferred counting); the question assumes the default build.' },
    ],
    references: [
      { title: 'gc: garbage collector interface', url: 'https://docs.python.org/3/library/gc.html', kind: 'official' },
      { title: 'PEP 442: Safe object finalization', url: 'https://peps.python.org/pep-0442/', kind: 'spec' },
      { title: 'Data model: object.__del__', url: 'https://docs.python.org/3/reference/datamodel.html#object.__del__', kind: 'spec' },
    ],
    hints: ['What is the reference count of each node right after `del b, c`?', 'Does `gc.disable()` affect an explicit `gc.collect()`?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'python-runtime-005',
    tags: ['gil', 'thread-pool', 'throughput', 'littles-law'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Throughput ceiling of a thread pool calling a slow API',
    prompt:
      'A worker process on **CPython 3.12 (default build, with the GIL)** pulls tasks from an always-full queue and runs them on a `ThreadPoolExecutor` with **32 threads**. Each task:\n\n1. waits **240 ms** for an HTTP response (the GIL is released while waiting);\n2. then spends **10 ms** of pure-Python CPU time parsing the response (holding the GIL).\n\nThe host has 8 idle cores. Ignoring thread-switching overhead, what is the maximum sustainable throughput of this one process, in tasks per second?',
    unit: 'tasks per second',
    expected: 100,
    fullWithinPct: 10,
    partialWithinFactor: 1.2,
    explanation:
      'Two limits apply; the lower one wins.\n\n**Thread limit (Little\'s law).** Each task occupies a thread for at least 240 + 10 = 250 ms. With 32 threads, at most 32 tasks are in progress, so throughput is at most 32 ÷ 0.25 s = **128 tasks per second**.\n\n**GIL limit.** The 10 ms of parsing must hold the GIL, and only one thread can hold it at a time, however many cores the host has. The process can therefore do at most 1 s ÷ 0.010 s = **100 parses per second**.\n\nThe ceiling is **100 tasks per second**, set by the GIL, not by the pool size. At that rate about 100 × 0.25 = 25 threads are busy on average, so adding threads changes nothing; as the GIL saturates, threads queue for it and per-task latency rises.\n\nTo go higher: run more processes (8 processes give roughly 800 per second if the API allows it), make parsing cheaper or move it into native code that releases the GIL, or use a free-threaded build once every dependency supports it.',
    productionImplications:
      'This is the usual shape of a threaded Python service that "stops scaling": throughput flattens while CPU use of the process sits at about one core, latency climbs, and adding threads makes it worse. Measure CPU time per task (`time.process_time` or a profiler) as well as wall time; the CPU part caps throughput per process at 1 ÷ CPU-seconds-per-task. Size by processes, not threads, once the CPU part matters, and keep the thread count only as high as needed to cover the waiting.',
    misconceptions: [
      {
        claim: 'Adding threads to a pool raises throughput as long as tasks spend most of their time waiting.',
        correction: 'Only until the CPU part saturates the GIL. Beyond that point more threads add contention and latency but no throughput.',
      },
      {
        claim: 'An 8-core host lets eight threads of one CPython process parse in parallel.',
        correction: 'On a GIL-enabled build only one thread executes Python bytecode at a time; the other cores help only separate processes or native code that releases the GIL.',
      },
    ],
    modelAnswer:
      'About a hundred tasks per second. The threads alone would allow thirty-two divided by a quarter of a second, so a hundred and twenty-eight. But the ten milliseconds of parsing holds the GIL, so the whole process can do at most a hundred parses a second regardless of cores. The lower limit wins. If I need more, I add processes, or make the parsing cheaper or native, rather than adding threads.',
    followUps: [
      {
        prompt: 'The team raises the pool from 32 to 128 threads and throughput stays at about 100 per second. What happens to latency, and why?',
        difficulty: 'advanced',
        keyPoints: [
          'More tasks are in flight, so more responses arrive and wait to acquire the GIL',
          'By Little\'s law, with throughput fixed at 100 per second, more tasks in progress means longer time per task',
          'Tail latency grows most, and timeouts toward the API may start to fire',
          'More threads also mean more memory and more concurrent connections to the API',
        ],
      },
      {
        prompt: 'How would the answer change on a free-threaded CPython 3.14 build, and what would you verify first?',
        difficulty: 'expert',
        keyPoints: [
          'Without the GIL, parsing can run on several cores at once, so the thread limit of 128 per second (or more threads) becomes the ceiling',
          'Single-threaded code is somewhat slower on the free-threaded build, so the 10 ms may grow',
          'Every C extension in use must support free threading, otherwise importing it re-enables the GIL',
          'Shared mutable state in the parsing path needs real locks; contention on them can bring back serialisation',
        ],
      },
    ],
    prerequisites: ['The GIL and when it is released', 'Little\'s law'],
    versions: [
      { tech: 'CPython', range: '3.12 default build', note: 'The GIL serialises Python bytecode execution.' },
      { tech: 'CPython', range: '3.13+ free-threaded', note: 'The GIL ceiling does not apply; the thread limit and core count do.' },
    ],
    references: [
      { title: 'Python glossary: global interpreter lock', url: 'https://docs.python.org/3/glossary.html#term-global-interpreter-lock', kind: 'official' },
      { title: 'concurrent.futures: ThreadPoolExecutor', url: 'https://docs.python.org/3/library/concurrent.futures.html#threadpoolexecutor', kind: 'official' },
    ],
    hints: ['Compute the limit the 32 threads impose, then the limit the 10 ms of GIL-holding work imposes.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'python-runtime-006',
    tags: ['asyncio', 'semaphore', 'timeouts', 'gather'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Bounded concurrent fetching with asyncio',
    prompt:
      'Complete `fetch_all` for Python 3.11+. It must request all pairs concurrently, never have more than 20 requests in flight, give each request at most 2 seconds once it has started, and return a dict from pair to rate.',
    template: {
      language: 'python',
      code: code`
        import asyncio


        async def fetch_rate(client, pair: str) -> str:
            ...


        async def fetch_all(client, pairs: list[str]) -> dict[str, str]:
            limit = {{limit}}

            async def one(pair: str) -> tuple[str, str]:
                {{acquire}}
                    async with asyncio.timeout(2.0):
                        return pair, await fetch_rate(client, pair)

            results = await {{run}}
            return dict(results)
      `,
    },
    blanks: [
      {
        id: 'limit',
        options: [
          {
            id: 'async-semaphore',
            text: '`asyncio.Semaphore(20)`',
            rationale: 'Correct. An asyncio semaphore lets 20 holders in; further `async with` callers suspend without blocking the event loop until a slot is released.',
          },
          {
            id: 'thread-semaphore',
            text: '`threading.Semaphore(20)`',
            rationale:
              'A thread semaphore does not implement the asynchronous context manager protocol, so `async with` fails with `TypeError`. Its blocking `acquire()` would also freeze the event loop thread when the slots are taken.',
          },
          {
            id: 'async-lock',
            text: '`asyncio.Lock()`',
            rationale: 'A lock admits one holder at a time, so the requests run one after another. The code works but is no longer concurrent.',
          },
          {
            id: 'queue',
            text: '`asyncio.Queue(maxsize=20)`',
            rationale: 'A queue is not a context manager; `async with` on it raises `TypeError`. Queues are used for producer and consumer pipelines, not as a bare limit.',
          },
        ],
        answer: 'async-semaphore',
      },
      {
        id: 'acquire',
        options: [
          {
            id: 'with',
            text: '`with limit:`',
            rationale: '`asyncio.Semaphore` supports only `async with`. A plain `with` raises `TypeError` because acquiring may need to suspend the coroutine.',
          },
          {
            id: 'async-with',
            text: '`async with limit:`',
            rationale: 'Correct. Acquiring awaits a free slot, and the slot is released when the block exits, also when the request raises or times out.',
          },
          {
            id: 'if-locked',
            text: '`if not limit.locked():`',
            rationale: 'This never acquires the semaphore, so it is never locked and every request starts at once. No limit is enforced.',
          },
        ],
        answer: 'async-with',
      },
      {
        id: 'run',
        options: [
          {
            id: 'gather-unpacked',
            text: '`asyncio.gather(*(one(p) for p in pairs))`',
            rationale: 'Correct. `gather` takes each awaitable as a separate argument, schedules them all as tasks and returns their results in input order.',
          },
          {
            id: 'gather-generator',
            text: '`asyncio.gather(one(p) for p in pairs)`',
            rationale:
              'This passes one argument, a generator object, which is not an awaitable of the kind `gather` expects. The call fails at runtime; the exact error differs between versions.',
          },
          {
            id: 'wait',
            text: '`asyncio.wait([one(p) for p in pairs])`',
            rationale:
              'Since Python 3.11 `asyncio.wait` rejects bare coroutines with `TypeError`. Even with tasks it returns a pair of sets `(done, pending)`, not the results, so `dict(results)` would be wrong.',
          },
        ],
        answer: 'gather-unpacked',
      },
    ],
    explanation:
      'Three pieces combine.\n\n- **`asyncio.Semaphore(20)`** caps concurrency. All 100 or 1,000 coroutines are scheduled at once by `gather`, but only 20 get past `async with limit:` at a time; the rest wait cooperatively.\n- **`async with limit:`** pairs acquire and release, so a slot is returned even when the request fails or is cancelled.\n- **`asyncio.timeout(2.0)`** (3.11+) cancels the request if it takes longer and raises `TimeoutError` outside the block. Because it sits *inside* the semaphore, the two seconds start when the request starts, not while it waits for a slot. Swapping the two `async with` lines would count queueing time against the deadline.\n\n`asyncio.gather(*aws)` returns the results in input order. With the default `return_exceptions=False`, the first exception propagates to the caller, but the other awaitables are **not cancelled** and keep running. If one failure should cancel the rest, use `asyncio.TaskGroup`, which cancels the remaining tasks and raises an `ExceptionGroup`; if partial results are acceptable, use `return_exceptions=True` and inspect each result.',
    productionImplications:
      'Unbounded `gather` over a large list is a common way to overload a partner API, exhaust a connection pool or trip rate limits; the semaphore turns it into a predictable concurrency level that should match the downstream limit. Per-request timeouts prevent one slow request from holding a slot forever. Also set an overall deadline for the batch, and decide explicitly what a single failure means, because the default `gather` behaviour leaves orphaned requests running after the caller has already seen an error.',
    misconceptions: [
      {
        claim: '`asyncio.gather` cancels the other awaitables when one of them raises.',
        correction: 'With `return_exceptions=False` it propagates the first exception and leaves the others running. `TaskGroup` is the construct that cancels the rest.',
      },
      {
        claim: 'A `threading` primitive works the same way in async code.',
        correction: 'Thread primitives block the whole event loop thread when they wait. Async code needs the `asyncio` versions, used with `async with` or `await`.',
      },
    ],
    modelAnswer:
      'The limit is an asyncio Semaphore of twenty, entered with async with, and the coroutines are started with asyncio gather, unpacking the generator so that each coroutine is a separate argument. gather schedules all of them, the semaphore lets twenty through at a time, and results come back in input order. I put the timeout inside the semaphore so the two seconds measure the request and not the wait for a slot. I would also decide what one failure means: plain gather leaves the others running, so if a failure should cancel the batch I would use a TaskGroup.',
    followUps: [
      {
        prompt: 'The list grows to 200,000 pairs. What is wrong with creating all coroutines up front, and what would you do instead?',
        difficulty: 'advanced',
        keyPoints: [
          '`gather` wraps every coroutine in a Task at once, so 200,000 tasks and their frames sit in memory even though only 20 run',
          'Scheduling and cancellation overhead grows with the number of tasks',
          'Use a fixed set of 20 worker tasks consuming from an `asyncio.Queue`, or submit in bounded batches',
          'Stream results to the consumer instead of building one huge dict when possible',
        ],
      },
      {
        prompt: 'A caller cancels `fetch_all` while requests are in flight. What happens with `gather` here, and what happens with a `TaskGroup` version?',
        difficulty: 'advanced',
        keyPoints: [
          'Cancelling the task awaiting `gather` cancels the gather, which cancels all child tasks that are not done',
          'With `TaskGroup`, cancellation of the enclosing task cancels all tasks in the group and waits for them to finish',
          'Semaphore slots are released as each `async with` block unwinds',
          'Code must not swallow `CancelledError`; cleanup belongs in `finally` or `async with` blocks',
        ],
      },
    ],
    prerequisites: ['Coroutines and await', 'Event loop basics', 'Semaphores'],
    versions: [
      { tech: 'Python', range: '3.11+', note: '`asyncio.timeout` and `asyncio.TaskGroup` were added in 3.11; passing coroutines to `asyncio.wait` was removed in 3.11.' },
    ],
    references: [
      { title: 'asyncio synchronization primitives: Semaphore', url: 'https://docs.python.org/3/library/asyncio-sync.html#asyncio.Semaphore', kind: 'official' },
      { title: 'asyncio: Coroutines and tasks (gather, timeout, TaskGroup)', url: 'https://docs.python.org/3/library/asyncio-task.html', kind: 'official' },
    ],
    hints: ['Which primitives can be used with `async with`?', 'How does `gather` expect to receive several awaitables?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'python-runtime-007',
    tags: ['asyncio', 'create-task', 'weak-references', 'fire-and-forget'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Fire-and-forget tasks in asyncio',
    prompt:
      'In asyncio, a task started with `asyncio.create_task(send_audit_event(order))` whose return value is not stored anywhere is guaranteed to run to completion, because the event loop keeps a strong reference to every task it schedules.',
    answer: false,
    explanation:
      'The statement is **false**. The asyncio documentation says so explicitly: the event loop keeps only **weak references** to tasks, and a task that is not referenced elsewhere may be garbage-collected at any time, even before it is done. The documented advice is to save a reference to the result of `create_task`.\n\nThe standard pattern for background tasks:\n\n```python\nbackground_tasks = set()\n\ntask = asyncio.create_task(send_audit_event(order))\nbackground_tasks.add(task)\ntask.add_done_callback(background_tasks.discard)\n```\n\nThe set keeps each task alive; the callback removes it when it finishes, so the set does not grow. In structured code, `asyncio.TaskGroup` (3.11+) holds its tasks and waits for them when the `async with` block exits, which also makes failures visible.\n\nIn practice a task that is waiting on a future is often kept alive indirectly by that future\'s callbacks, which is why the bug is intermittent. That is exactly what makes relying on it dangerous.',
    productionImplications:
      'Unreferenced fire-and-forget tasks fail in the worst way: audit events, cache invalidations or outbox notifications occasionally never happen, with no exception at the call site, and only under particular memory and timing conditions. Their exceptions are also easy to lose: an exception in a task that nobody awaits is reported only as "Task exception was never retrieved" when the task is destroyed. Keep references, attach a done callback that logs failures, and drain or cancel background tasks on shutdown. For work that must happen, an asyncio task is the wrong tool anyway; use a durable queue or an outbox table.',
    misconceptions: [
      {
        claim: 'Once scheduled, an asyncio task always runs to completion.',
        correction: 'The loop holds tasks weakly. Without another reference a task can be garbage-collected mid-execution.',
      },
      {
        claim: 'Errors in a background task show up where it was created.',
        correction: 'Nothing awaits it, so the exception is stored on the task and reported only when the task is destroyed, if at all. Add a done callback that logs it.',
      },
    ],
    modelAnswer:
      'False. The asyncio docs warn that the loop keeps only weak references to tasks, so a task nobody else references can be garbage-collected before it finishes. For background work I keep the task in a set and remove it with a done callback, or I use a TaskGroup so the tasks are owned and awaited. And if the work must happen, such as an audit event, I do not use a fire-and-forget task at all; I write it to an outbox or a durable queue.',
    followUps: [
      {
        prompt: 'The service shuts down while background tasks are still running. What should the shutdown code do?',
        difficulty: 'intermediate',
        keyPoints: [
          'Stop accepting new work first',
          'Await the outstanding tasks with a deadline, for example `asyncio.wait(tasks, timeout=...)`',
          'Cancel those still pending after the deadline and await them so their cleanup runs',
          '`asyncio.run` cancels remaining tasks when the main coroutine returns, which may cut work off mid-way',
        ],
      },
      {
        prompt: 'Why might a `TaskGroup` not be suitable for a request handler that wants to return immediately and send a notification afterwards?',
        difficulty: 'advanced',
        keyPoints: [
          'A TaskGroup waits for all its tasks when the block exits, so the handler would wait for the notification',
          'Detached work outlives the request, so it needs an owner with a longer lifetime, such as an application-level task set or supervisor',
          'Frameworks offer background-task hooks that run after the response, but they are still in-process and lost on a crash',
          'For guaranteed delivery, persist the intent (outbox) and let a separate worker send it',
        ],
      },
    ],
    prerequisites: ['asyncio tasks', 'Garbage collection basics'],
    versions: [{ tech: 'Python', range: '3.7+', note: '`asyncio.create_task` was added in 3.7; `TaskGroup` in 3.11.' }],
    references: [
      { title: 'asyncio.create_task: important note on keeping references', url: 'https://docs.python.org/3/library/asyncio-task.html#asyncio.create_task', kind: 'official' },
      { title: 'Developing with asyncio: detect never-retrieved exceptions', url: 'https://docs.python.org/3/library/asyncio-dev.html#detect-never-retrieved-exceptions', kind: 'official' },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'python-runtime-008',
    tags: ['multiprocessing', 'start-methods', 'fork', 'copy-on-write'],
    difficulty: 'expert',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Process start methods and what children inherit',
    prompt: 'Assume CPython on Linux. Select **all** statements that are correct.',
    options: [
      {
        id: 'default-change',
        text: 'On 3.12 and 3.13 the default start method is `fork`; from 3.14 it is `forkserver`, so children no longer inherit runtime state from the parent.',
        rationale:
          'Correct. Python 3.14 changed the default on POSIX platforms other than macOS from `fork` to `forkserver`, for `multiprocessing` and for `ProcessPoolExecutor`. A forkserver child does not inherit the parent\'s runtime state.',
      },
      {
        id: 'fork-threads',
        text: 'With `fork`, only the calling thread exists in the child, so a lock held by another parent thread at that moment stays locked.',
        rationale:
          'Correct. `fork()` copies the whole memory image, including the state of every lock, but only the thread that called it. Nobody is left in the child to release a lock held by another thread, so the first attempt to take it deadlocks. Logging handlers and allocator locks are classic cases.',
      },
      {
        id: 'spawn-globals',
        text: 'With `spawn`, a child sees module-level globals exactly as the parent had modified them at runtime before starting the child.',
        rationale:
          'Incorrect. A spawned child is a fresh interpreter that imports the main module again. Module globals have their import-time values; runtime changes in the parent are not transferred unless passed as arguments.',
      },
      {
        id: 'cow-refcount',
        text: 'Under `fork`, pages are shared copy-on-write, but CPython writes to objects it merely reads (reference counts, GC headers), so shared pages are gradually copied.',
        rationale:
          'Correct. Touching an object updates its reference count, which writes to the page holding it, and the kernel then copies that page. This is why forked worker memory grows over time even when the workers only read inherited data; `gc.freeze()` reduces the GC part of it.',
      },
      {
        id: 'forkserver-direct',
        text: '`forkserver` forks each new worker directly from the parent at the moment `Process.start()` is called, so it carries the same thread risks as `fork`.',
        rationale:
          'Incorrect. A separate, normally single-threaded server process is started first, and workers are forked from that server on request. The parent\'s threads and their locks are not involved.',
      },
      {
        id: 'no-pickle',
        text: 'Under `fork`, arguments passed to `ProcessPoolExecutor.submit` are shared with the worker by reference, so no pickling takes place.',
        rationale:
          'Incorrect. The pool\'s workers already exist; each task\'s callable, arguments and result travel through a pipe and must be pickled whatever the start method.',
      },
      {
        id: 'deprecation',
        text: 'Since Python 3.12, `os.fork()` emits a `DeprecationWarning` when it can detect that the process has more than one thread.',
        rationale:
          'Correct. The `fork` start method calls `os.fork()` internally, so this warning is often the first sign that a multithreaded parent is forking workers.',
      },
    ],
    answer: ['default-change', 'fork-threads', 'cow-refcount', 'deprecation'],
    explanation:
      '**The three start methods.**\n\n- **fork** duplicates the parent with `os.fork()`. The child starts with a copy of everything: imported modules, globals, open file descriptors, sockets, and the state of every lock. It is fast, but only the calling thread is copied, so a lock held by another thread is never released in the child. Python 3.12 warns when it detects forking a multithreaded process.\n- **spawn** starts a fresh interpreter, imports the main module (hence the `if __name__ == "__main__":` guard) and unpickles the target and its arguments. Nothing from the parent\'s runtime state is inherited. It is the default on Windows and macOS and the slowest to start.\n- **forkserver** starts a server process early; later workers are forked from that server, which is normally single-threaded, so the fork is safe and cheaper than spawn. Since 3.14 it is the default on Linux and other POSIX systems except macOS.\n\n**Copy-on-write is weaker in CPython than it looks.** Reading an object increments and decrements its reference count, which writes to its memory page and triggers a copy. GC passes write to object headers too, which `gc.freeze()` avoids for objects that existed before the fork.\n\n**Pools always pickle task data.** Only the state that existed when the worker was created is inherited (under fork); tasks submitted later cross a pipe.',
    productionImplications:
      'The 3.14 default change is an upgrade risk for code that configured something in the parent at runtime (loaded a model, set a global, opened a connection) and expected workers to see it. Make worker set-up explicit with an `initializer`, or select the start method explicitly with `multiprocessing.get_context()`. Conversely, `fork` from a process that already runs threads (metrics exporters, gRPC clients, database drivers) can produce rare child deadlocks that are very hard to diagnose; the 3.12 warning is worth turning into an error in tests. For memory planning, do not count on copy-on-write sharing of large Python object graphs; data that must be shared efficiently belongs in shared memory, memory-mapped files or a native buffer.',
    misconceptions: [
      {
        claim: 'Forked workers share the parent\'s memory, so large read-only Python data costs nothing per worker.',
        correction: 'Reference count updates write to the objects, so pages are copied as workers touch them. Memory per worker grows toward a full copy of what it reads.',
      },
      {
        claim: 'The start method only affects start-up speed.',
        correction: 'It decides what a child inherits (state, descriptors, lock states) and whether forking a multithreaded parent is safe. Changing it can change program behaviour.',
      },
    ],
    modelAnswer:
      'Four are correct. On Linux the default was fork up to 3.13 and is forkserver from 3.14, which breaks code that relied on runtime state being inherited. Fork copies only the calling thread, so a lock held by another thread stays locked forever in the child, and since 3.12 Python warns when it detects forking a multithreaded process. Copy-on-write is weaker than people expect because touching an object writes its reference count. The others are wrong: spawn re-imports the main module and does not see runtime changes, forkserver forks from a separate single-threaded server, and pool tasks are always pickled. In practice I set the start method explicitly and do per-worker setup in an initializer.',
    followUps: [
      {
        prompt: 'A Gunicorn application with `preload_app` enabled creates a database engine at import. After a deploy, workers report intermittent protocol errors from the database. Explain the cause and the fix.',
        difficulty: 'advanced',
        keyPoints: [
          'With preloading the app is imported in the master, and workers are created by fork',
          'Connections opened in the master are inherited by every worker, so several processes use the same socket',
          'Their reads and writes interleave on the wire, producing protocol and SSL errors',
          'Create connections after fork, or in each worker discard the inherited pool without closing it (SQLAlchemy `engine.dispose(close=False)`)',
        ],
      },
      {
        prompt: 'When would you still choose `fork` explicitly on 3.14, and how do you make it safe?',
        difficulty: 'expert',
        keyPoints: [
          'When start-up cost matters and workers need large state prepared once in the parent',
          'Fork before starting any threads, or from a process that is known to be single-threaded',
          'Re-create sockets, connections and thread pools in the child; use `os.register_at_fork` hooks for libraries that hold locks',
          'Select it explicitly with `multiprocessing.get_context("fork")` so the choice survives default changes, and test for the DeprecationWarning',
        ],
      },
    ],
    prerequisites: ['Processes and fork', 'Pickling', 'Threads and locks'],
    versions: [
      { tech: 'CPython', range: '3.12+', note: '`os.fork()` warns when it detects multiple threads.' },
      { tech: 'CPython', range: '3.14+', note: 'Default start method on POSIX except macOS changed from fork to forkserver.' },
      { tech: 'CPython', range: '3.8+', note: 'spawn is the default on macOS.' },
    ],
    references: [
      { title: 'multiprocessing: contexts and start methods', url: 'https://docs.python.org/3/library/multiprocessing.html#contexts-and-start-methods', kind: 'official' },
      { title: 'os.fork', url: 'https://docs.python.org/3/library/os.html#os.fork', kind: 'official' },
      { title: 'gc.freeze', url: 'https://docs.python.org/3/library/gc.html#gc.freeze', kind: 'official' },
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '7c9c77109be3d351', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Python multiprocessing documentation (start methods, 3.14 default change), os.fork 3.12 note, gc.freeze documentation, and the POSIX fork specification.' },
  },
  {
    id: 'python-runtime-009',
    tags: ['modules', 'import', 'sys-modules', 'name-main', 'module-level-code'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Importing the same module twice and from-import binding',
    prompt:
      'The two files below are in the same directory, and the program is started with `python main.py`. What does it print?',
    exhibits: [
      {
        id: 'config',
        kind: 'code',
        language: 'python',
        title: 'config.py',
        code: code`
          print("loading config")
          SETTINGS = {"retries": 3}


          def reset():
              global SETTINGS
              SETTINGS = {"retries": 0}
        `,
      },
      {
        id: 'main',
        kind: 'code',
        language: 'python',
        title: 'main.py',
        code: code`
          import config
          import config
          from config import SETTINGS, reset

          reset()
          print(config.SETTINGS["retries"], SETTINGS["retries"])

          if __name__ == "__main__":
              print("main")
        `,
      },
    ],
    options: [
      {
        id: 'a',
        text: '`loading config`, `loading config`, `0 0`, `main`',
        rationale:
          'The second `import config` finds the module in `sys.modules` and does not run it again, so the message is printed once. Also, `from config import SETTINGS` binds a separate name in `main`.',
      },
      {
        id: 'b',
        text: '`loading config`, `0 3`, `main`',
        rationale:
          'Correct. The module body runs once, on the first import; later imports reuse the cached module object. `reset()` rebinds `SETTINGS` inside the `config` module, so `config.SETTINGS` sees the new dictionary, but the name `SETTINGS` imported into `main` still refers to the old one. `__name__` is `"__main__"` for the script that was started.',
      },
      {
        id: 'c',
        text: '`loading config`, `0 0`, `main`',
        rationale:
          'This assumes the imported name follows the module attribute. `from config import SETTINGS` copies the reference at import time into `main`\'s namespace; `reset()` rebinds the name in `config` only.',
      },
      {
        id: 'd',
        text: '`loading config`, `0 3`',
        rationale:
          '`__name__` is `"__main__"` in the file run as a script, so the guarded block executes and `main` is printed.',
      },
      {
        id: 'e',
        text: '`loading config`, `3 3`, `main`',
        rationale:
          '`reset()` does run and rebinds `config.SETTINGS` to a new dictionary with `retries` set to 0. The module attribute therefore reads 0; only the separately imported name still shows 3.',
      },
    ],
    answer: 'b',
    explanation:
      '`import config` looks for `config` in `sys.modules`. The first time it is absent, so Python finds the file, creates a module object, **executes the module body** (the `print` and the assignment) and stores the module in `sys.modules`. The second `import config` finds it there and does nothing, so the message appears once. Module-level code is therefore a one-time initialization, and anything with side effects in it (connecting to a database, reading configuration) happens at first import.\n\n`from config import SETTINGS` is an import followed by an assignment: it binds the *current object* behind `config.SETTINGS` to a new name in `main`. `reset()` executes `global SETTINGS` inside `config` and rebinds the module attribute to a different dictionary. `config.SETTINGS["retries"]` reads 0, while the earlier-imported name still points at the old dictionary with 3.\n\nFinally, `__name__` is `"__main__"` in the file passed to `python`, and the module\'s own name (`config`) when imported, so `if __name__ == "__main__":` guards code that should run only as a script.',
    productionImplications:
      'Import-time side effects are a frequent cause of slow startups, hard-to-test modules and circular-import failures; keep module bodies to definitions and cheap constants, and do real work in functions called from an entry point. Because `from x import name` copies a reference, code that expects to see later changes (or tests that patch the original) should access `module.name`, or the patch must target the name where it is used. Package-level `__init__.py` files run on first import of the package, with the same rules.',
    misconceptions: [
      {
        claim: 'Every import statement re-runs the module\'s code.',
        correction:
          'The body runs once per interpreter, on first import; the module object is cached in sys.modules.',
      },
      {
        claim: 'from module import name keeps name in sync with the module.',
        correction:
          'It binds the current object to a new name. Rebinding the name in the module later does not change the importer\'s copy.',
      },
    ],
    modelAnswer:
      'The module body runs only on the first import, because the module is cached in sys.modules, so loading config is printed once. From-import copies the reference into main, while reset rebinds the name inside config, so the module attribute shows zero and the imported name still shows three. Main prints because the script runs with the name main.',
    followUps: [
      {
        prompt: 'How would you fix a circular import between two modules?',
        difficulty: 'advanced',
        keyPoints: [
          'Move shared definitions into a third module that both import',
          'Import inside the function that needs the name, or import the module (`import a`) instead of names from it',
          'Redesign the dependency direction; circularity usually signals mixed responsibilities',
        ],
      },
    ],
    prerequisites: ['Names and objects', 'Functions'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Tutorial: Modules', url: 'https://docs.python.org/3/tutorial/modules.html', kind: 'official' },
      { title: 'The Python Language Reference: The import system', url: 'https://docs.python.org/3/reference/import.html', kind: 'spec' },
      { title: 'The Python Standard Library: __main__, top-level code environment', url: 'https://docs.python.org/3/library/__main__.html', kind: 'official' },
    ],
    hints: ['How many times does Python execute `config.py`, and what does `from ... import` copy?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '4cdc3821a0ed2a15', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed'], limitations: 'Both files run with python main.py on 3.11.2; output matches. Import and __main__ behaviour read in the import system and __main__ docs. Production advice is editorial and not checked.' },
  },
  {
    id: 'python-runtime-010',
    tags: ['cpython', 'bytecode', 'compilation', 'syntax-error', 'execution-model'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'When Python reports a syntax error and when a name error',
    prompt:
      'Two scripts are run separately with CPython 3.11 as `python script.py`. They differ in one line. Which statement describes their output?',
    exhibits: [
      {
        id: 'script-a',
        kind: 'code',
        language: 'python',
        title: 'script_a.py',
        code: code`
          print("starting")


          def apply_rate(rate, amount):
              return amount * rate


          print(apply_rate(0.2, 100)
          print("finished")
        `,
      },
      {
        id: 'script-b',
        kind: 'code',
        language: 'python',
        title: 'script_b.py',
        code: code`
          print("starting")


          def apply_rate(rate, amount):
              return amount * rate


          print(apply_rat(0.2, 100))
          print("finished")
        `,
      },
    ],
    options: [
      {
        id: 'a',
        text: 'A prints nothing and raises `SyntaxError`; B prints `starting`, then raises `NameError`.',
        rationale:
          'Correct. CPython compiles the whole file to bytecode before running any of it, so the missing parenthesis stops script A before the first `print`. The misspelled name in B is a valid expression: it is looked up only when that line executes, after `starting` was printed.',
      },
      {
        id: 'b',
        text: 'Both print `starting` first, then A raises `SyntaxError` and B raises `NameError`.',
        rationale:
          'A syntax error is found while compiling the file, before execution begins, so nothing is printed by script A. Python does not execute statements one by one while parsing the rest.',
      },
      {
        id: 'c',
        text: 'Both print nothing: Python checks every name in the file before it starts running.',
        rationale:
          'Names are resolved at run time, not at compile time. A misspelled name is only detected when the line that uses it runs; only a static checker or linter finds it earlier.',
      },
      {
        id: 'd',
        text: 'A prints `starting` and `finished`; B prints `starting`, then raises `NameError`.',
        rationale:
          'An unclosed parenthesis is invalid syntax, so the file cannot be compiled and no statement of script A runs.',
      },
    ],
    answer: 'a',
    explanation:
      'CPython runs a file in two phases.\n\n1. **Compile.** The source is parsed and compiled to **bytecode**, a compact instruction format for the interpreter\'s virtual machine. Syntax errors are raised here, for the whole file, before any statement executes. For imported modules the bytecode is cached in `__pycache__/*.pyc`, so later imports skip this step; the script you run directly is compiled each time.\n2. **Execute.** The interpreter loop runs the bytecode instruction by instruction. `def` is itself a statement that creates a function object when it executes, and names are looked up at that moment, which is why `apply_rat` fails only when its line is reached, after `starting` was printed.\n\nThe standard `dis` module shows the bytecode (`dis.dis(apply_rate)`). Bytecode is an implementation detail of CPython and changes between versions.',
    productionImplications:
      'Knowing the two phases explains common behaviours: an import fails entirely on a syntax error in any module it loads; a typo in a rarely executed branch survives until that branch runs in production, which is why tests, linters (Ruff, flake8) and type checkers matter; and `.pyc` files in `__pycache__` are caches that can be deleted safely. Python containers often precompile (`python -m compileall`) or set `PYTHONDONTWRITEBYTECODE` for read-only filesystems.',
    misconceptions: [
      {
        claim: 'Python is purely interpreted line by line, so code before a syntax error runs.',
        correction:
          'The whole file is compiled to bytecode first. A syntax error prevents any statement of that file from running.',
      },
      {
        claim: 'Python checks that all names exist before running.',
        correction:
          'Name resolution happens at execution time. A misspelled name is a NameError only when that line runs.',
      },
    ],
    modelAnswer:
      'CPython first compiles the whole file to bytecode, so a syntax error such as the unclosed parenthesis stops script A before anything prints. Script B is syntactically valid; the misspelled name is looked up when that line executes, so it prints starting and then raises a NameError. Imported modules cache their bytecode in pycache.',
    followUps: [
      {
        prompt: 'What does `def` do at run time, and why does that matter for default arguments?',
        difficulty: 'intermediate',
        keyPoints: [
          '`def` is an executable statement that creates a function object and binds its name when it runs',
          'Default values are evaluated at that moment, once, which is why mutable defaults are shared',
          'The function body is compiled earlier but runs only when the function is called',
        ],
      },
    ],
    prerequisites: ['Functions'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Standard Library: dis, disassembler for Python bytecode', url: 'https://docs.python.org/3/library/dis.html', kind: 'official' },
      { title: 'The Python Tutorial: Compiled Python files', url: 'https://docs.python.org/3/tutorial/modules.html#compiled-python-files', kind: 'official' },
      { title: 'The Python Language Reference: Execution model, naming and binding', url: 'https://docs.python.org/3/reference/executionmodel.html#naming-and-binding', kind: 'spec' },
    ],
    hints: ['Is a syntax error found before or while the program runs?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '33ba1e8cc083479f', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed'], limitations: 'Both scripts run on 3.11.2: A gives SyntaxError with no output, B prints starting then NameError. Compile-then-run behaviour read in the docs. Production advice (pycache, compileall) is editorial and not checked.' },
  },
])
