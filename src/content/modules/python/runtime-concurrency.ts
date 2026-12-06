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
])
