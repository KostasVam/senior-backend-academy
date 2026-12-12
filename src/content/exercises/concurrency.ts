import { code, defineExercises } from '@/content/define'

/**
 * Concurrency practice that runs in the Code Lab's single-threaded Python (Pyodide):
 * a scripted scheduler for generator "threads", and asyncio on a virtual-time event loop.
 * Both helpers live in `testSetup`; neither needs a real thread or a real clock.
 */
const PY = 'https://docs.python.org/3'

/** The scripted scheduler and the counters the learner's test is run against. */
const SCHEDULER = code`
  def run_schedule(threads, schedule):
      """Run generator 'threads' in the order the schedule names them.

      threads:  dict of name -> generator. Each yield marks a point where another thread may run.
      schedule: list of names. Each entry advances that thread to its next yield.
      Afterwards, unfinished threads run one at a time in name order: each runs until it finishes or
      yields 'blocked', so the default order never interleaves two threads on its own.
      Returns the steps taken as (name, label) tuples; a finished thread's step is 'done'.
      """
      steps = []
      finished = set()

      def step(name):
          if name not in threads:
              raise ValueError('unknown thread ' + repr(name))
          if name in finished:
              steps.append((name, 'done'))
              return
          try:
              steps.append((name, next(threads[name])))
          except StopIteration:
              finished.add(name)
              steps.append((name, 'done'))

      for name in schedule:
          step(name)
      budget = 10000
      while budget > 0:
          waiting = sorted(n for n in threads if n not in finished)
          if not waiting:
              return steps
          for name in waiting:
              while name not in finished and budget > 0:
                  budget -= 1
                  step(name)
                  if steps[-1][1] == 'blocked':
                      break
      raise RuntimeError('the threads did not finish: a deadlock or a livelock')


  class SimLock:
      """A lock for generator threads: a waiting thread yields 'blocked' until the lock is free."""

      def __init__(self):
          self.held = False

      def acquire(self):
          while self.held:
              yield 'blocked'
          self.held = True

      def release(self):
          self.held = False


  class RacyCounter:
      """Read, then write: another thread may run in between."""

      def __init__(self):
          self.value = 0

      def increment(self):
          seen = self.value
          yield 'read'
          self.value = seen + 1


  class LockedCounter:
      """Read and write under one lock."""

      def __init__(self):
          self.value = 0
          self.lock = SimLock()

      def increment(self):
          yield from self.lock.acquire()
          seen = self.value
          yield 'read'
          self.value = seen + 1
          self.lock.release()


  class EarlyReleaseCounter:
      """Takes the lock for the read only, so the write happens outside it."""

      def __init__(self):
          self.value = 0
          self.lock = SimLock()

      def increment(self):
          yield from self.lock.acquire()
          seen = self.value
          self.lock.release()
          yield 'read'
          self.value = seen + 1


  class AtomicCounter:
      """One indivisible step, like AtomicLong.incrementAndGet."""

      def __init__(self):
          self.value = 0

      def increment(self):
          self.value += 1
          yield 'add'


  class SlowLockedCounter:
      """Correct, but with more interleaving points inside the lock."""

      def __init__(self):
          self.value = 0
          self.lock = SimLock()

      def increment(self):
          yield from self.lock.acquire()
          yield 'locked'
          seen = self.value
          yield 'read'
          self.value = seen + 1
          yield 'wrote'
          self.lock.release()


  def verdict(test, counter_class):
      """'pass' when the test returns normally, 'fail' when one of its asserts fails."""
      try:
          test(counter_class)
      except AssertionError:
          return 'fail'
      return 'pass'
`

/** A virtual-time event loop and a fake service whose calls take virtual seconds. */
const VIRTUAL_LOOP = code`
  import asyncio


  class _VirtualSelector:
      """Instead of waiting for I/O, moves the loop's clock to the next timer."""

      def __init__(self, loop):
          self.loop = loop

      def select(self, timeout):
          if timeout is None:
              raise RuntimeError('every task is waiting and no timer is scheduled: a deadlock')
          if timeout > 0:
              self.loop._virtual_now += timeout
          return []


  class VirtualTimeLoop(asyncio.BaseEventLoop):
      """An event loop whose clock is a number. When every task waits, time jumps to the next timer,
      so asyncio.sleep(5) takes no real time and every run is deterministic.

      It relies on CPython internals, not documented API: BaseEventLoop calls self._selector.select()
      and the hooks _process_events and _write_to_self, and run_virtual uses _set_running_loop.
      Re-run npm run content:exercises and the browser check after every Pyodide upgrade."""

      def __init__(self):
          super().__init__()
          self._virtual_now = 0.0
          self._selector = _VirtualSelector(self)

      def time(self):
          return self._virtual_now

      def _process_events(self, event_list):
          pass

      def _write_to_self(self):
          pass


  def run_virtual(coro, tasks=None):
      """Like asyncio.run, on a virtual-time loop. Returns the coroutine's result.
      If tasks is a list, every task created during the run is appended to it."""
      loop = VirtualTimeLoop()
      if tasks is not None:
          def factory(loop, coro, **kwargs):
              task = asyncio.Task(coro, loop=loop, **kwargs)
              tasks.append(task)
              return task
          loop.set_task_factory(factory)
      # Pyodide registers its own browser loop as the running loop; step aside while this one runs.
      outer = asyncio.events._get_running_loop()
      asyncio.events._set_running_loop(None)
      try:
          return loop.run_until_complete(coro)
      finally:
          loop.close()
          asyncio.events._set_running_loop(outer)


  class FakeService:
      """fetch(key) takes delays[key] virtual seconds, then returns key.upper() or raises LookupError."""

      def __init__(self, delays, failing=()):
          self.delays, self.failing = dict(delays), set(failing)
          self.open = self.peak = 0
          self.cancelled = []

      async def fetch(self, key):
          self.open += 1
          self.peak = max(self.peak, self.open)
          try:
              await asyncio.sleep(self.delays[key])
              if key in self.failing:
                  raise LookupError(key)
              return key.upper()
          except asyncio.CancelledError:
              self.cancelled.append(key)
              raise
          finally:
              self.open -= 1


  def scenario(delays, limit, timeout, failing=(), deadline=None, show=('result',)):
      """Runs fetch_all over the keys of delays and reports what was observed.

      result:    the list, ('failed', key) when a fetch error propagated, or 'deadline'
      elapsed:   virtual seconds until fetch_all returned or raised
      peak:      the most fetches in flight at once
      open:      fetches still in flight when fetch_all returned (their cleanup has not run)
      leaked:    tasks still unfinished when fetch_all returned
      cancelled: keys whose fetch was cancelled, sorted
      swallowed: tasks that received a cancellation request, did not undo it, and still did not
                 end cancelled (they caught CancelledError and finished normally). asyncio.timeout
                 undoes the request when it converts it to TimeoutError, so a proper timeout is not counted
      """
      service = FakeService(delays, failing)

      async def outcome():
          work = fetch_all(list(delays), service.fetch, limit, timeout)
          try:
              if deadline is None:
                  return await work
              async with asyncio.timeout(deadline):
                  return await work
          except TimeoutError:
              return 'deadline'
          except LookupError as e:
              return ('failed', e.args[0])
          except BaseExceptionGroup as group:
              keys = [e.args[0] for e in group.exceptions if isinstance(e, LookupError)]
              return ('failed', keys[0]) if len(keys) == 1 else ('group', len(group.exceptions))

      async def main():
          result = await outcome()
          # Observed the moment fetch_all has returned or raised, before the loop runs anything else.
          me = asyncio.current_task()
          leaked = sum(1 for t in asyncio.all_tasks() if t is not me and not t.done())
          return {
              'result': result,
              'elapsed': asyncio.get_running_loop().time(),
              'peak': service.peak,
              'open': service.open,
              'leaked': leaked,
              'cancelled': sorted(service.cancelled),
          }

      tasks = []
      seen = run_virtual(main(), tasks)
      seen['swallowed'] = sum(1 for t in tasks if t.cancelling() and not t.cancelled())
      return tuple(seen[name] for name in show)
`

const indent = (text: string, by: number) =>
  text
    .split('\n')
    .map((line) => (line ? ' '.repeat(by) + line : line))
    .join('\n')

/** The two-increment test for the negatives: the lines that run the schedule, then the checks. */
const testWith = (run: string, check: string, imports = '') =>
  [
    ...(imports ? [imports, '', ''] : []),
    'def test_two_increments(counter_class):',
    '    counter = counter_class()',
    "    threads = {'a': counter.increment(), 'b': counter.increment()}",
    indent(run, 4),
    indent(check, 4),
  ].join('\n')

/** One key's fetch: a slot first, then the per-item timeout. */
const ASYNC_ONE = code`
  async def one(key):
      async with slots:
          try:
              async with asyncio.timeout(timeout):
                  return await fetch(key)
          except TimeoutError:
              return None
`

/** fetch_all with the correct per-key body and a given way of running the tasks. */
const fetchAllWith = (tail: string) =>
  [
    'import asyncio',
    '',
    '',
    'async def fetch_all(keys, fetch, limit, timeout):',
    '    slots = asyncio.Semaphore(limit)',
    '',
    indent(ASYNC_ONE, 4),
    '',
    indent(tail, 4),
  ].join('\n')

export default defineExercises([
  {
    id: 'exercise-py-scripted-interleaving',
    kind: 'python',
    module: 'concurrency',
    subtopic: 'locks-atomics',
    tags: ['concurrency-testing', 'lost-update', 'deterministic-scheduling', 'race-condition'],
    difficulty: 'advanced',
    title: 'Write a test that exposes a lost update every time',
    prompt: [
      'A stress test of a racy counter fails only sometimes. Here you write a test that fails **every time** on a racy counter and passes on a correct one, by choosing the interleaving yourself.',
      '',
      'The Code Lab runs Python on one thread, so the "threads" are generators. Every `yield` in `increment()` is a point where the scheduler may switch to another thread. The setup gives you:',
      '',
      "- `run_schedule(threads, schedule)`: `threads` maps a name to a generator, for example `{'a': counter.increment(), 'b': counter.increment()}`. Each name in `schedule` advances that thread to its next `yield`. Afterwards, unfinished threads run **one at a time** in name order, each until it finishes or waits for a lock, so the default order never interleaves them: the interleaving is whatever your schedule makes it. It returns the steps taken as `(name, label)` tuples.",
      '- A counter class with a `value` attribute (starting at 0) and an `increment()` generator. Your test receives the class and must work for any implementation of that interface: a racy one, one with a lock, an atomic one, and others with a different number of steps.',
      '',
      'Write `test_two_increments(counter_class)`: create one counter, run two increments under a schedule that you choose, and `assert` the invariant that must hold after two increments. The cases run your test with `verdict(test, counter_class)`, which returns `\'fail\'` when an assert fails and `\'pass\'` otherwise.',
      '',
      'Your test must fail on every racy counter, pass on every correct one, and do so on every run.',
    ].join('\n'),
    starter: code`
      def test_two_increments(counter_class):
          counter = counter_class()
          threads = {'a': counter.increment(), 'b': counter.increment()}
          run_schedule(threads, ['a', 'a', 'b', 'b'])
          # Choose a schedule that interleaves the two increments, then assert the invariant.
    `,
    solution: code`
      def test_two_increments(counter_class):
          counter = counter_class()
          threads = {'a': counter.increment(), 'b': counter.increment()}
          # Both threads read before either writes: the interleaving that loses an update.
          run_schedule(threads, ['a', 'b', 'a', 'b'])
          assert counter.value == 2, f'two increments left value {counter.value}'
    `,
    testSetup: SCHEDULER,
    cases: [
      { call: 'verdict(test_two_increments, RacyCounter)', expect: "'fail'", example: true },
      { call: 'verdict(test_two_increments, LockedCounter)', expect: "'pass'", example: true },
      { call: 'verdict(test_two_increments, AtomicCounter)', expect: "'pass'" },
      { call: 'verdict(test_two_increments, EarlyReleaseCounter)', expect: "'fail'" },
      { call: 'verdict(test_two_increments, SlowLockedCounter)', expect: "'pass'" },
      { call: "[verdict(test_two_increments, RacyCounter) for _ in range(25)].count('fail')", expect: '25' },
    ],
    hints: [
      'The racy `increment` reads the value, yields, then writes. What must both threads have done before either of them writes?',
      "The schedule `['a', 'b', 'a', 'b']` lets thread a read, then thread b read, then each write. On the racy counter both write 1.",
      'Assert the outcome every correct implementation guarantees, not the steps it takes: after two increments the value is 2. A test that checks the step labels fails on correct counters that take a different number of steps.',
    ],
    explanation: [
      'The test turns a race into a **reproducible interleaving**. A race needs one specific order of steps: both threads read before either writes. A stress test with real threads hopes the operating system produces that order by chance, so it fails on some runs and passes on others. A scripted scheduler produces the order on purpose, so the racy counter fails on every run and the failure can be debugged step by step.',
      '',
      'Two choices make the test sound:',
      '',
      '- **The schedule** `a, b, a, b` places both reads before both writes. Any schedule that stops one thread between its read and its write while the other runs works; the schedule `b` alone does too, because thread a then runs to completion before b writes. The sequential schedule `a, a, b, b`, or no schedule at all, lets one thread finish before the other starts, so even the racy counter ends at 2 and the test proves nothing.',
      '- **The assertion** states the invariant (`value == 2`), not the trace. A correct counter may take one step (atomic) or four (a lock with extra yields); a test that asserts the step labels rejects correct code.',
      '',
      'With the lock, thread b reaches `acquire` while a holds the lock and yields `blocked` until a releases, so its read sees 1. `EarlyReleaseCounter` shows why the whole read-add-write must be under the lock: it locks only the read, and the same schedule exposes it.',
      '',
      'What this does **not** show: that no other schedule breaks the code. One failing schedule is a counterexample; passing one schedule is not a proof. Exhaustive exploration of every interleaving (a model checker, Lincheck or jcstress in Java) or a written argument from the happens-before rules is needed for that. In Java the same idea appears as latches or barriers that hold one thread between its read and its write.',
    ].join('\n'),
    references: [
      { title: 'Python: yield expressions and generator-iterator methods', url: `${PY}/reference/expressions.html#yield-expressions`, kind: 'official' },
      { title: 'OpenJDK Code Tools: jcstress (the Java Concurrency Stress tests)', url: 'https://github.com/openjdk/jcstress', kind: 'official' },
      { title: 'Java Concurrency in Practice (Goetz et al.)', kind: 'book', locator: 'Chapter 12, Testing Concurrent Programs' },
    ],
    estimatedMinutes: 15,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'references', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises and over 30 adversarial submissions (all caught after corrections) and ran the asyncio reference in Edge and Firefox Code Labs; findings applied and re-reviewed twice. The asyncio setup uses CPython-internal loop hooks (disclosed). No human review.',
      fingerprint: '2dd8bd2a916323f5',
    },
    negatives: [
      {
        mistake: 'Runs the increments one after the other, so the racy counter never loses an update and passes',
        code: testWith("steps = run_schedule(threads, ['a', 'a', 'b', 'b'])", 'assert counter.value == 2'),
      },
      {
        mistake: 'Gives no schedule and relies on the default order, which runs the threads one after the other',
        code: testWith('run_schedule(threads, [])', 'assert counter.value == 2'),
      },
      {
        mistake: 'Interleaves the threads but asserts nothing, so every counter passes',
        code: testWith("steps = run_schedule(threads, ['a', 'b', 'a', 'b'])", 'return steps'),
      },
      {
        mistake: 'Sleeps between the steps instead of interleaving them, hoping that timing exposes the race',
        code: testWith(
          "for name in ['a', 'b']:\n    time.sleep(0.01)  # give the other thread time to start\n    run_schedule({name: threads[name]}, [name, name])",
          'assert counter.value == 2',
          'import time',
        ),
      },
      {
        mistake: 'Asserts a weaker invariant (the value grew), which the lost update also satisfies',
        code: testWith("steps = run_schedule(threads, ['a', 'b', 'a', 'b'])", 'assert counter.value >= 1'),
      },
      {
        mistake: 'Asserts the step labels of the racy run, so correct counters that take other steps fail',
        code: testWith("steps = run_schedule(threads, ['a', 'b', 'a', 'b'])", "assert counter.value == 2\nassert [label for _, label in steps[:2]] == ['read', 'read']"),
      },
    ],
  },
  {
    id: 'exercise-py-asyncio-fetch-all',
    kind: 'python',
    module: 'python',
    subtopic: 'runtime-concurrency',
    tags: ['asyncio', 'semaphore', 'timeout', 'cancellation', 'gather', 'task-group'],
    difficulty: 'advanced',
    title: 'Fetch everything with a limit, a timeout and clean cancellation',
    prompt: [
      'Write `async def fetch_all(keys, fetch, limit, timeout)`. `fetch(key)` is a coroutine function that returns a value or raises.',
      '',
      '- Return a list of the results **in the order of `keys`**.',
      '- Run fetches concurrently, but never more than `limit` at the same time.',
      '- Give each fetch at most `timeout` seconds. A fetch that runs out of time is cancelled and its result is `None`. The timeout covers the fetch itself, **not** the time spent waiting for a free slot.',
      '- If a fetch raises an exception, cancel every other fetch that is running or waiting, wait until they have finished cancelling, and let the exception propagate (on its own, or inside the `ExceptionGroup` that `asyncio.TaskGroup` raises).',
      '- If `fetch_all` itself is cancelled, no fetch may keep running, and the cancellation must stay visible: a task that was cancelled must end cancelled, not return a value. Clean up in `finally` and let `CancelledError` propagate.',
      '',
      '**The runtime.** The Code Lab runs Python in the browser (Pyodide), where `asyncio.run` does not work on the default loop. The setup therefore runs your coroutine on `VirtualTimeLoop`, an `asyncio` event loop whose clock is a number: when every task is waiting, time jumps to the next timer. `asyncio.sleep`, `asyncio.timeout`, `wait_for`, `Semaphore`, `gather` and `TaskGroup` behave as on a normal loop, but a five-second sleep takes no real time and every run is identical. The loop depends on CPython internals rather than documented API (the selector and wake-up hooks of `BaseEventLoop`, and the private `asyncio.events._set_running_loop`, which it uses to step aside from the browser loop of Pyodide for the duration of a run), so it is a test device for this runtime, not a pattern for production code.',
      '',
      "The cases call `scenario(delays, limit, timeout, ...)`, which runs `fetch_all` over a fake service whose fetch of key `k` takes `delays[k]` virtual seconds and returns `k.upper()`. `show` picks what is reported: `result`, `elapsed` (virtual seconds), `peak` (most fetches in flight), `open` (fetches still in flight when `fetch_all` returned), `leaked` (tasks still unfinished when it returned), `cancelled` (keys whose fetch was cancelled) and `swallowed` (tasks that were asked to cancel but finished normally instead).",
    ].join('\n'),
    starter: code`
      import asyncio


      async def fetch_all(keys, fetch, limit, timeout):
          raise NotImplementedError
    `,
    solution: code`
      import asyncio


      async def fetch_all(keys, fetch, limit, timeout):
          slots = asyncio.Semaphore(limit)

          async def one(key):
              async with slots:
                  try:
                      async with asyncio.timeout(timeout):
                          return await fetch(key)
                  except TimeoutError:
                      return None

          tasks = [asyncio.create_task(one(key)) for key in keys]
          try:
              return await asyncio.gather(*tasks)
          except BaseException:
              # gather does not cancel the other tasks when one fails: do it, then wait for their cleanup.
              for task in tasks:
                  task.cancel()
              await asyncio.gather(*tasks, return_exceptions=True)
              raise
    `,
    testSetup: VIRTUAL_LOOP,
    cases: [
      {
        call: "scenario({'a': 1, 'b': 1, 'c': 1, 'd': 1}, limit=2, timeout=5, show=('result', 'elapsed', 'peak'))",
        expect: "(['A', 'B', 'C', 'D'], 2.0, 2)",
        example: true,
      },
      {
        call: "scenario({'a': 3, 'b': 1, 'c': 2}, limit=3, timeout=5, show=('result', 'elapsed'))",
        expect: "(['A', 'B', 'C'], 3.0)",
        example: true,
      },
      {
        call: "scenario({'a': 1, 'b': 10, 'c': 1}, limit=3, timeout=2, show=('result', 'elapsed', 'open', 'cancelled'))",
        expect: "(['A', None, 'C'], 2.0, 0, ['b'])",
      },
      {
        call: "scenario({'a': 1.5, 'b': 1.5, 'c': 1.5}, limit=1, timeout=2, show=('result', 'elapsed', 'peak'))",
        expect: "(['A', 'B', 'C'], 4.5, 1)",
      },
      {
        call: "scenario({'a': 1, 'b': 5, 'c': 5, 'd': 5}, limit=2, timeout=10, failing=['a'], show=('result', 'elapsed', 'open', 'leaked'))",
        expect: "(('failed', 'a'), 1.0, 0, 0)",
      },
      {
        call: "scenario({'a': 1, 'b': 4, 'c': 4}, limit=3, timeout=10, deadline=2, show=('result', 'elapsed', 'open', 'leaked'))",
        expect: "('deadline', 2.0, 0, 0)",
      },
      {
        call: "scenario({'a': 1, 'b': 4, 'c': 4}, limit=3, timeout=10, deadline=2, show=('result', 'cancelled', 'swallowed'))",
        expect: "('deadline', ['b', 'c'], 0)",
      },
      {
        call: "scenario({'a': 1, 'b': 5, 'c': 5, 'd': 5}, limit=2, timeout=10, failing=['a'], show=('result', 'swallowed'))",
        expect: "(('failed', 'a'), 0)",
      },
      {
        call: "scenario({'a': 2, 'b': 2, 'c': 2, 'd': 2, 'e': 2}, limit=2, timeout=3, show=('result', 'elapsed', 'peak'))",
        expect: "(['A', 'B', 'C', 'D', 'E'], 6.0, 2)",
      },
    ],
    hints: [
      'An `asyncio.Semaphore(limit)` held with `async with` around each fetch bounds how many run at once. Put the timeout **inside** the semaphore so that waiting for a slot does not count.',
      '`async with asyncio.timeout(seconds):` (Python 3.11+) cancels the body when time runs out and raises `TimeoutError` outside the block; `asyncio.wait_for` does the same for one awaitable. `gather` keeps results in argument order.',
      'When one awaitable fails, `gather` raises at once but does **not** cancel the others. Either cancel the tasks yourself and then await them (for example with `gather(..., return_exceptions=True)`), or use `asyncio.TaskGroup`, which cancels the rest and waits for them.',
    ],
    explanation: [
      'Each requirement maps to one tool:',
      '',
      '- **Bounded concurrency**: a `Semaphore(limit)` held for the duration of each fetch. Tasks for all keys can exist at once; only `limit` hold a slot.',
      '- **Per-item timeout**: `asyncio.timeout` inside the slot, so the clock starts when the fetch starts. Put it outside and an item that waited 1.5 s for a slot has only 0.5 s left for its own work.',
      '- **Order**: `gather` returns results in the order of its arguments, whatever order they finish in.',
      '- **Failure**: by default `gather` propagates the first exception immediately and leaves the other awaitables running. Their fetches keep connections open after `fetch_all` has returned, and nobody awaits their results: these are the leaked tasks the cases count. Cancelling them is half the job; `cancel()` only *requests* cancellation, which is delivered at the task\'s next suspension point. Awaiting them afterwards lets their `finally` blocks run before the error reaches the caller.',
      '- **Outer cancellation**: when the caller\'s own timeout cancels `fetch_all`, a cancelled `gather` cancels its children and waits for them before it raises. The explicit cancel-and-wait is needed for the failure path, where `gather` cancels nothing. A per-item handler that catches `CancelledError` and returns `None` hides the cancellation: the task ends as if it had succeeded, which the `swallowed` cases detect.',
      '',
      '`asyncio.TaskGroup` (3.11+) gives most of this structurally: when a child fails it cancels the others, waits for all of them, and raises an `ExceptionGroup`. It is the better default in new code; the `gather` version shows what the group does for you.',
      '',
      'Never swallow `CancelledError`: catching `Exception` is safe because `CancelledError` derives from `BaseException`, but a bare `except:` or `except BaseException:` that does not re-raise breaks `timeout` and `TaskGroup`, which are built on cancellation.',
      '',
      'About the runtime: the virtual-time loop is a test device. On a normal CPython install you would call `asyncio.run(fetch_all(...))`, and the sleeps would take real time. Injecting the clock is what makes the timing assertions exact.',
    ].join('\n'),
    references: [
      { title: 'Python: Coroutines and Tasks (gather, TaskGroup, timeout, cancellation)', url: `${PY}/library/asyncio-task.html`, kind: 'official' },
      { title: 'Python: asyncio synchronization primitives (Semaphore)', url: `${PY}/library/asyncio-sync.html`, kind: 'official' },
      { title: 'Python: asyncio event loop', url: `${PY}/library/asyncio-eventloop.html`, kind: 'official' },
    ],
    estimatedMinutes: 25,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'references', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises and over 30 adversarial submissions (all caught after corrections) and ran the asyncio reference in Edge and Firefox Code Labs; findings applied and re-reviewed twice. The asyncio setup uses CPython-internal loop hooks (disclosed). No human review.',
      fingerprint: '67f253b262a2f88f',
    },
    negatives: [
      {
        mistake: 'No semaphore: every fetch starts at once, ignoring the limit',
        code: code`
          import asyncio


          async def fetch_all(keys, fetch, limit, timeout):
              async def one(key):
                  try:
                      async with asyncio.timeout(timeout):
                          return await fetch(key)
                  except TimeoutError:
                      return None

              tasks = [asyncio.create_task(one(key)) for key in keys]
              try:
                  return await asyncio.gather(*tasks)
              except BaseException:
                  for task in tasks:
                      task.cancel()
                  await asyncio.gather(*tasks, return_exceptions=True)
                  raise
        `,
      },
      {
        mistake: 'The timeout also covers the wait for a slot, so queued fetches time out early',
        code: code`
          import asyncio


          async def fetch_all(keys, fetch, limit, timeout):
              slots = asyncio.Semaphore(limit)

              async def one(key):
                  try:
                      async with asyncio.timeout(timeout):
                          async with slots:
                              return await fetch(key)
                  except TimeoutError:
                      return None

              tasks = [asyncio.create_task(one(key)) for key in keys]
              try:
                  return await asyncio.gather(*tasks)
              except BaseException:
                  for task in tasks:
                      task.cancel()
                  await asyncio.gather(*tasks, return_exceptions=True)
                  raise
        `,
      },
      {
        mistake: 'Plain gather: on a failure the other fetches are never cancelled and their tasks leak',
        code: fetchAllWith(
          'tasks = [asyncio.create_task(one(key)) for key in keys]\n' +
          'return await asyncio.gather(*tasks)',
        ),
      },
      {
        mistake: 'Cancels the other tasks but does not wait for them, so their cleanup has not run when the error propagates',
        code: fetchAllWith(
          'tasks = [asyncio.create_task(one(key)) for key in keys]\n' +
          'try:\n' +
          '    return await asyncio.gather(*tasks)\n' +
          'except BaseException:\n' +
          '    for task in tasks:\n' +
          '        task.cancel()\n' +
          '    raise',
        ),
      },
      {
        mistake: 'Catches every exception per item and returns None, so a failed fetch is silently swallowed',
        code: code`
          import asyncio


          async def fetch_all(keys, fetch, limit, timeout):
              slots = asyncio.Semaphore(limit)

              async def one(key):
                  async with slots:
                      try:
                          async with asyncio.timeout(timeout):
                              return await fetch(key)
                      except Exception:
                          return None

              return await asyncio.gather(*(one(key) for key in keys))
        `,
      },
      {
        mistake: 'Treats a cancellation like a timeout and returns None, so cancelled tasks look as if they succeeded',
        code: code`
          import asyncio


          async def fetch_all(keys, fetch, limit, timeout):
              slots = asyncio.Semaphore(limit)

              async def one(key):
                  async with slots:
                      try:
                          async with asyncio.timeout(timeout):
                              return await fetch(key)
                      except (TimeoutError, asyncio.CancelledError):
                          return None

              tasks = [asyncio.create_task(one(key)) for key in keys]
              try:
                  return await asyncio.gather(*tasks)
              except BaseException:
                  for task in tasks:
                      task.cancel()
                  await asyncio.gather(*tasks, return_exceptions=True)
                  raise
        `,
      },
      {
        mistake: 'Collects results with as_completed, so they come back in completion order, not key order',
        code: fetchAllWith(
          'async with asyncio.TaskGroup() as group:\n' +
          '    tasks = [group.create_task(one(key)) for key in keys]\n' +
          '    results = [await t for t in asyncio.as_completed(tasks)]\n' +
          'return results',
        ),
      },
      {
        mistake: 'Awaits the fetches one by one, so nothing runs concurrently',
        code: code`
          import asyncio


          async def fetch_all(keys, fetch, limit, timeout):
              results = []
              for key in keys:
                  try:
                      results.append(await asyncio.wait_for(fetch(key), timeout))
                  except TimeoutError:
                      results.append(None)
              return results
        `,
      },
    ],
  },
])
