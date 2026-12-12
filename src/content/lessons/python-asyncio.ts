import { defineLessons } from '../define'

/**
 * asyncio in one lesson: the event loop, tasks, gather and TaskGroup, timeouts, bounded
 * concurrency and cancellation. The worked example and the exercise run on a virtual-time
 * event loop, because the Code Lab's browser Python cannot use asyncio.run on its default loop.
 */
export default defineLessons([
  {
    id: 'python-asyncio',
    title: 'Python asyncio: tasks, timeouts, limits and cancellation',
    objectives: [
      { concept: 'python-concurrency-models', objective: 'pcm-async-block' },
      { concept: 'python-concurrency-models', objective: 'pcm-tasks' },
      { concept: 'python-concurrency-models', objective: 'pcm-cancel-timeout' },
    ],
    level: 3,
    prerequisites: ['thread', 'process'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['thread', 'process'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: what gather does with tasks',
        items: [{ kind: 'question', id: 'python-runtime-007' }],
      },
      {
        id: 'asyncio-explained',
        type: 'explanation',
        title: 'One thread, many coroutines: how asyncio runs and stops work',
        depths: {
          refresher: [
            '- An **event loop** runs one coroutine at a time on one thread and switches only at `await`. A blocking call stalls every task.',
            '- `asyncio.create_task` schedules a coroutine to run concurrently; keep a reference, because the loop holds tasks only weakly.',
            '- `gather` returns results in argument order. With an error it propagates the first exception and **leaves the others running**.',
            '- `TaskGroup` (3.11+) cancels the remaining tasks when one fails, waits for them, and raises an `ExceptionGroup`.',
            '- `asyncio.timeout(s)` (3.11+) cancels its body after `s` seconds and raises `TimeoutError` outside it; `wait_for` does the same for one awaitable.',
            '- `asyncio.Semaphore(n)` with `async with` bounds how many coroutines are inside a section.',
            '- `CancelledError` derives from `BaseException`. Clean up in `finally` and re-raise it.',
          ].join('\n'),
          foundational: [
            'Threads let the operating system switch between tasks at any moment. asyncio does the opposite: all coroutines share one thread, and a coroutine gives up control only where it says `await`. While one coroutine waits for a network response, the **event loop** runs another. That makes thousands of concurrent waits cheap, and it makes data races between two `await` points impossible, but it has a price: a coroutine that blocks the thread, with `time.sleep` or a synchronous database driver, stops every other coroutine too.',
            '',
            'Calling a coroutine function does not run it; it creates a coroutine object. `await` runs it to completion before continuing. To run several at once, wrap them in **tasks** (`asyncio.create_task`) or pass them to `asyncio.gather`, which waits for all and returns their results in the order given.',
            '',
            'Real services need three more things:',
            '',
            '- **Limits.** Starting 10,000 requests at once overloads the partner. A **semaphore** holds a number of permits; a coroutine takes one before its call and returns it afterwards.',
            '- **Timeouts.** `asyncio.timeout(2)` around an `await` gives it two seconds; after that the work inside is cancelled and `TimeoutError` is raised.',
            '- **Cancellation.** Cancelling a task throws `CancelledError` into it at its next `await`, so `finally` blocks run and connections are released. If one of several related tasks fails, the others usually need to be cancelled too.',
            '',
            '**The runtime in this academy.** The Code Lab runs Python compiled to WebAssembly (Pyodide) inside the browser, which has its own event loop; `asyncio.run` does not work on it. The asyncio exercises therefore run on a small event loop defined in the exercise setup, whose clock is a number: when every task waits, time jumps to the next timer. Sleeps take no real time and every run is identical. That loop relies on CPython internals rather than documented API: the selector and wake-up hooks of `BaseEventLoop`, and the private `asyncio.events._set_running_loop`, which it calls to step aside from the browser loop of Pyodide while a run lasts and restores afterwards. It is a test device for this runtime, re-checked whenever Pyodide is upgraded, not a pattern for production code. On a normal CPython install you would use `asyncio.run(main())`.',
          ].join('\n'),
          mechanism: [
            '**Tasks and references.** `create_task` schedules the coroutine on the running loop and returns a `Task`. The Python documentation warns that the loop keeps only weak references to tasks, so a task with no other reference may be garbage collected before it finishes: keep fire-and-forget tasks in a set and discard them in a done callback, or better, give them an owner such as a `TaskGroup`.',
            '',
            '**gather.** Results come back in argument order. With `return_exceptions=False` (the default) the first exception propagates to the awaiting task immediately, and the other awaitables are **not** cancelled; they keep running. With `return_exceptions=True` exceptions are returned as results. If the `gather` itself is cancelled, it cancels all awaitables that have not completed.',
            '',
            '**TaskGroup** (3.11+). Tasks created with `group.create_task` belong to the group. The first time a task fails with an exception other than `CancelledError`, the remaining tasks are cancelled; when all have finished, the failures are raised together as an `ExceptionGroup` (handle them with `except*`). Leaving the `async with` block waits for every task, so no task outlives its group.',
            '',
            '**Timeouts.** `async with asyncio.timeout(delay):` cancels the current task when the delay expires and converts the resulting `CancelledError` into `TimeoutError`, which can be caught only outside the block. `asyncio.wait_for(aw, timeout)` cancels `aw` on timeout and waits until it is actually cancelled, so the total wait can exceed the timeout. Place a per-item timeout **inside** a semaphore if waiting for a slot should not count against it.',
            '',
            '**Cancellation.** `Task.cancel()` arranges for `CancelledError` to be thrown into the coroutine on the next cycle of the loop; it is a request, not a guarantee. Because `TaskGroup` and `timeout` are built on cancellation, a coroutine that catches `CancelledError` must re-raise it after cleanup. `except Exception` does not catch it, since it derives from `BaseException`; a bare `except:` does.',
            '',
            '**Blocking work.** Code that never awaits cannot be cancelled and stalls the loop. Move blocking calls to a thread with `asyncio.to_thread` and CPU-heavy work to a process pool.',
          ].join('\n'),
          production: [
            '- **Prefer TaskGroup over bare create_task** in new code: every task has an owner, failures cancel siblings, and nothing leaks.',
            '- **Put a timeout on every network await,** and a limit (semaphore or connection-pool size) on every fan-out.',
            '- **Never swallow CancelledError.** Shutdown, timeouts and request cancellation in frameworks all depend on it.',
            '- **Watch for blocking calls** in async code: a synchronous driver or `requests` call inside a coroutine stalls every request on that worker. asyncio debug mode reports slow callbacks.',
            '- **Inject the clock in tests,** as the exercise does, so timeout behaviour is tested exactly and quickly.',
          ].join('\n'),
        },
        simplifications: [
          'Queues, streams and asyncio.shield are not covered.',
          'Event-loop policies, uvloop and the free-threaded build are left out.',
        ],
      },
      {
        id: 'worked-bounded-fetch',
        type: 'worked-example',
        title: 'Worked example: bounded fetches with a timeout on a virtual clock',
        problem:
          'Fetch five keys, each taking 2 seconds, with at most 2 in flight and a 3-second timeout per fetch. How long does it take, and what goes wrong if the timeout wraps the semaphore instead of the fetch?',
        assumptions: [
          'The loop has a virtual clock: when every task waits, time jumps to the next timer.',
          'Fetches never fail in this example.',
          'Times are in virtual seconds.',
        ],
        steps: [
          {
            text: 'Create one task per key; each takes a semaphore slot, then runs its fetch under `asyncio.timeout(3)`.',
            why: 'Tasks for all keys may exist at once; the semaphore decides how many actually call the service.',
            code: {
              language: 'python',
              code: [
                'slots = asyncio.Semaphore(2)',
                '',
                'async def one(key):',
                '    async with slots:',
                '        try:',
                '            async with asyncio.timeout(3):',
                '                return await fetch(key)',
                '        except TimeoutError:',
                '            return None',
                '',
                'results = await asyncio.gather(*(one(k) for k in keys))',
              ].join('\n'),
            },
          },
          {
            text: 'Trace the clock: keys 1 and 2 run from 0 to 2, keys 3 and 4 from 2 to 4, key 5 from 4 to 6.',
            why: 'With a limit of 2, five 2-second fetches need three rounds.',
            state: 'elapsed 6.0 s, peak 2 in flight, results for all five keys',
          },
          {
            text: 'Move the timeout outside the semaphore. Which keys now time out, and at what time?',
            why: 'Where the timeout sits decides what it measures: the fetch, or the fetch plus the wait for a slot.',
            learnerCompletes: true,
            state: 'keys 3 and 4 start at 2 and would end at 4, past their deadline of 3, so they become None at 3; key 5 is still waiting for a slot when its timer, started at 0, expires at 3, so it never calls the service. Elapsed 3.0 s with three results lost.',
          },
        ],
        result:
          'With the timeout inside the slot, the run takes 6 virtual seconds and returns all five results. With the timeout around the slot, queued keys spend their budget waiting and time out although the service would have answered. The exercise adds failure: one fetch raises, and the others must be cancelled and cleaned up.',
        incorrectApproach: {
          approach: 'Call `asyncio.gather(*(fetch(k) for k in keys))` and wrap the whole gather in one timeout.',
          whyItFails:
            'All five fetches start at once, ignoring the limit, and one slow key makes the whole batch time out instead of returning None for that key alone.',
        },
      },
      {
        id: 'recall-blocking',
        type: 'recall',
        title: 'Recall: one blocking call in a coroutine',
        item: { kind: 'question', id: 'python-runtime-002' },
      },
      {
        id: 'apply-fetch-all',
        type: 'application',
        title: 'Application: fetch everything with a limit, a timeout and clean cancellation',
        item: { kind: 'exercise', id: 'exercise-py-asyncio-fetch-all' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'asyncio runs coroutines on one thread and switches only at await; a blocking call stalls every task.',
          'gather keeps argument order but does not cancel the others when one fails; TaskGroup cancels and waits, then raises an ExceptionGroup.',
          'asyncio.timeout cancels its body and raises TimeoutError outside it; put a per-item timeout inside the semaphore if waiting should not count.',
          'Cancellation is a request delivered at the next await; clean up in finally and re-raise CancelledError.',
          'The Code Lab runs asyncio on a virtual-time loop because asyncio.run does not work on the browser runtime; on CPython use asyncio.run.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'recall-blocking', 'apply-fetch-all'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'da56dbf2490e6840',
    },
  },
])
