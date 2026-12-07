import { code, defineExercises } from '@/content/define'

const REVIEW = { status: 'reviewed', method: 'executed', on: '2026-12-07' } as const
const PY = 'https://docs.python.org/3'

/** Calls methods by name and collects what they return, so a case can exercise a class in one expression. */
const OPS = code`
  def ops(obj, calls):
      """calls: tuples of (method name, *arguments). Returns the list of return values."""
      return [getattr(obj, name)(*args) for name, *args in calls]
`

export default defineExercises([
  {
    id: 'exercise-py-lru-cache',
    kind: 'python',
    module: 'algorithms',
    subtopic: 'core-structures',
    tags: ['lru', 'cache', 'ordered-dict'],
    difficulty: 'intermediate',
    title: 'An LRU cache with O(1) get and put',
    prompt:
      'Implement `LRUCache(capacity)` with two methods, both in O(1) time:\n\n- `get(key)` returns the value, or `None` when the key is absent. A hit makes the key the most recently used.\n- `put(key, value)` stores the value and makes the key the most recently used. When the cache then holds more than `capacity` keys, it evicts the **least recently used** one.\n\nThe examples use a helper, `ops(obj, calls)`, which calls the named methods in order and returns the list of their return values.',
    starter: code`
      class LRUCache:
          def __init__(self, capacity):
              self.capacity = capacity

          def get(self, key):
              """Return the value, or None when the key is absent."""
              raise NotImplementedError

          def put(self, key, value):
              raise NotImplementedError
    `,
    solution: code`
      from collections import OrderedDict


      class LRUCache:
          def __init__(self, capacity):
              self.capacity = capacity
              self.items = OrderedDict()

          def get(self, key):
              if key not in self.items:
                  return None
              self.items.move_to_end(key)
              return self.items[key]

          def put(self, key, value):
              if key in self.items:
                  self.items.move_to_end(key)
              self.items[key] = value
              if len(self.items) > self.capacity:
                  self.items.popitem(last=False)
    `,
    testSetup: OPS,
    cases: [
      { call: "ops(LRUCache(2), [('put', 'a', 1), ('put', 'b', 2), ('get', 'a'), ('put', 'c', 3), ('get', 'b'), ('get', 'a'), ('get', 'c')])", expect: '[None, None, 1, None, None, 1, 3]', example: true },
      { call: "ops(LRUCache(2), [('put', 'a', 1), ('put', 'b', 2), ('put', 'a', 10), ('put', 'c', 3), ('get', 'a'), ('get', 'b')])", expect: '[None, None, None, None, 10, None]' },
      { call: "ops(LRUCache(1), [('put', 'a', 1), ('put', 'b', 2), ('get', 'a'), ('get', 'b')])", expect: '[None, None, None, 2]' },
      { call: "ops(LRUCache(2), [('get', 'x'), ('put', 'a', 1), ('get', 'a')])", expect: '[None, None, 1]' },
      { call: "ops(LRUCache(2), [('put', 'a', 0), ('get', 'a')])", expect: '[None, 0]' },
      { call: "ops(LRUCache(2), [('put', 'a', 1), ('put', 'b', 2), ('put', 'b', 5), ('get', 'a'), ('get', 'b')])", expect: '[None, None, None, 1, 5]' },
    ],
    hints: [
      'You need a mapping for O(1) lookup and an ordering of keys by recency that you can update in O(1).',
      '`collections.OrderedDict` gives both: `move_to_end(key)` marks a key as most recent and `popitem(last=False)` removes the oldest.',
      'Updating an existing key must also refresh its recency, and must not evict anything.',
    ],
    explanation:
      '`OrderedDict` is a hash map whose entries are also linked in a doubly linked list, which is exactly the classic LRU design: the map finds the node, the list keeps the recency order, and both `move_to_end` and `popitem(last=False)` are O(1).\n\nIn an interview, be ready to build it without `OrderedDict`: a `dict` from key to node plus a doubly linked list with sentinel head and tail. Then discuss what a real cache adds: thread safety, expiry, a size bound in bytes rather than entries, and why `functools.lru_cache` is enough when the function is pure.',
    references: [{ title: 'Python: collections.OrderedDict', url: `${PY}/library/collections.html#collections.OrderedDict`, kind: 'official' }],
    estimatedMinutes: 12,
    review: REVIEW,
    negatives: [
      {
        mistake: 'get does not refresh the recency of the key',
        code: code`
          class LRUCache:
              def __init__(self, capacity):
                  self.capacity = capacity
                  self.items = {}

              def get(self, key):
                  return self.items.get(key)

              def put(self, key, value):
                  if key in self.items:
                      del self.items[key]
                  self.items[key] = value
                  if len(self.items) > self.capacity:
                      del self.items[next(iter(self.items))]
        `,
      },
      {
        mistake: 'put on an existing key does not refresh its recency',
        code: code`
          from collections import OrderedDict


          class LRUCache:
              def __init__(self, capacity):
                  self.capacity = capacity
                  self.items = OrderedDict()

              def get(self, key):
                  if key not in self.items:
                      return None
                  self.items.move_to_end(key)
                  return self.items[key]

              def put(self, key, value):
                  self.items[key] = value
                  if len(self.items) > self.capacity:
                      self.items.popitem(last=False)
        `,
      },
      {
        mistake: 'evicts the most recently used key instead of the least recently used',
        code: code`
          from collections import OrderedDict


          class LRUCache:
              def __init__(self, capacity):
                  self.capacity = capacity
                  self.items = OrderedDict()

              def get(self, key):
                  if key not in self.items:
                      return None
                  self.items.move_to_end(key)
                  return self.items[key]

              def put(self, key, value):
                  if key in self.items:
                      self.items.move_to_end(key)
                  self.items[key] = value
                  if len(self.items) > self.capacity:
                      self.items.popitem(last=True)
        `,
      },
      {
        mistake: 'evicts when the cache is full even if the put only updates an existing key',
        code: code`
          from collections import OrderedDict


          class LRUCache:
              def __init__(self, capacity):
                  self.capacity = capacity
                  self.items = OrderedDict()

              def get(self, key):
                  if key not in self.items:
                      return None
                  self.items.move_to_end(key)
                  return self.items[key]

              def put(self, key, value):
                  if len(self.items) >= self.capacity:
                      self.items.popitem(last=False)
                  self.items[key] = value
                  self.items.move_to_end(key)
        `,
      },
      {
        mistake: 'treats a stored falsy value as a miss',
        code: code`
          from collections import OrderedDict


          class LRUCache:
              def __init__(self, capacity):
                  self.capacity = capacity
                  self.items = OrderedDict()

              def get(self, key):
                  value = self.items.get(key)
                  if not value:
                      return None
                  self.items.move_to_end(key)
                  return value

              def put(self, key, value):
                  if key in self.items:
                      self.items.move_to_end(key)
                  self.items[key] = value
                  if len(self.items) > self.capacity:
                      self.items.popitem(last=False)
        `,
      },
    ],
  },
  {
    id: 'exercise-py-token-bucket',
    kind: 'python',
    module: 'algorithms',
    subtopic: 'backend-patterns',
    tags: ['rate-limiting', 'token-bucket'],
    difficulty: 'intermediate',
    title: 'A token bucket rate limiter with an injected clock',
    prompt:
      'Implement `TokenBucket(capacity, refill_per_second, clock)`.\n\n- The bucket starts **full**. Tokens are added continuously at `refill_per_second` and never exceed `capacity`.\n- `allow()` takes one token and returns `True` when at least one whole token is available. Otherwise it returns `False` and takes nothing.\n- `clock` is a function returning the current time in seconds. Never read the system time.\n\nIn the examples, `bucket_run(capacity, rate, steps)` creates a bucket: a number in `steps` advances the clock by that many seconds and `\'x\'` calls `allow()`.',
    starter: code`
      class TokenBucket:
          def __init__(self, capacity, refill_per_second, clock):
              self.capacity = capacity
              self.refill_per_second = refill_per_second
              self.clock = clock

          def allow(self):
              raise NotImplementedError
    `,
    solution: code`
      class TokenBucket:
          def __init__(self, capacity, refill_per_second, clock):
              self.capacity = capacity
              self.refill_per_second = refill_per_second
              self.clock = clock
              self.tokens = float(capacity)
              self.updated = clock()

          def allow(self):
              now = self.clock()
              elapsed = now - self.updated
              self.tokens = min(self.capacity, self.tokens + elapsed * self.refill_per_second)
              self.updated = now
              if self.tokens >= 1:
                  self.tokens -= 1
                  return True
              return False
    `,
    testSetup: code`
      class FakeClock:
          def __init__(self):
              self.t = 0.0

          def __call__(self):
              return self.t


      def bucket_run(capacity, rate, steps):
          clock = FakeClock()
          bucket = TokenBucket(capacity, rate, clock)
          out = []
          for step in steps:
              if step == 'x':
                  out.append(bucket.allow())
              else:
                  clock.t += step
          return out
    `,
    cases: [
      { call: "bucket_run(2, 1, ['x', 'x', 'x'])", expect: '[True, True, False]', example: true },
      { call: "bucket_run(2, 1, ['x', 'x', 1, 'x', 'x'])", expect: '[True, True, True, False]', example: true },
      { call: "bucket_run(2, 1, [100, 'x', 'x', 'x'])", expect: '[True, True, False]' },
      { call: "bucket_run(1, 2, ['x', 0.25, 'x', 0.25, 'x'])", expect: '[True, False, True]' },
      { call: "bucket_run(1, 1, ['x', 0.5, 'x', 0.5, 'x'])", expect: '[True, False, True]' },
      { call: "bucket_run(3, 1, ['x', 'x', 'x', 'x', 2, 'x', 'x', 'x'])", expect: '[True, True, True, False, True, True, False]' },
      { call: "bucket_run(2, 0.5, ['x', 'x', 'x', 1, 'x', 1, 'x', 'x'])", expect: '[True, True, False, False, True, False]' },
    ],
    hints: [
      'Do not run a timer. Refill lazily: on each call, add the tokens earned since the previous call.',
      'Keep two fields: the current number of tokens (a float) and the time of the last refill.',
      'Cap the tokens at `capacity` after refilling. A refused call must still advance the refill time, and must not take a fraction of a token.',
    ],
    explanation:
      'The lazy refill makes the limiter O(1) in time and memory per key: tokens earned are `elapsed * rate`, capped at the capacity, which is what allows a burst of up to `capacity` requests after an idle period.\n\nInjecting the clock is what makes the class testable without sleeping, and in production it should be a monotonic clock (`time.monotonic`), because wall-clock time can jump backwards. For a limiter shared by several instances the same two fields live in Redis and the read-refill-take step must be atomic, usually a Lua script.',
    references: [{ title: 'Python: time.monotonic', url: `${PY}/library/time.html#time.monotonic`, kind: 'official' }],
    estimatedMinutes: 12,
    review: REVIEW,
    negatives: [
      {
        mistake: 'the bucket starts empty instead of full',
        code: code`
          class TokenBucket:
              def __init__(self, capacity, refill_per_second, clock):
                  self.capacity = capacity
                  self.refill_per_second = refill_per_second
                  self.clock = clock
                  self.tokens = 0.0
                  self.updated = clock()

              def allow(self):
                  now = self.clock()
                  self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.refill_per_second)
                  self.updated = now
                  if self.tokens >= 1:
                      self.tokens -= 1
                      return True
                  return False
        `,
      },
      {
        mistake: 'tokens are not capped at the capacity',
        code: code`
          class TokenBucket:
              def __init__(self, capacity, refill_per_second, clock):
                  self.capacity = capacity
                  self.refill_per_second = refill_per_second
                  self.clock = clock
                  self.tokens = float(capacity)
                  self.updated = clock()

              def allow(self):
                  now = self.clock()
                  self.tokens = self.tokens + (now - self.updated) * self.refill_per_second
                  self.updated = now
                  if self.tokens >= 1:
                      self.tokens -= 1
                      return True
                  return False
        `,
      },
      {
        mistake: 'allows a request when only a fraction of a token is available',
        code: code`
          class TokenBucket:
              def __init__(self, capacity, refill_per_second, clock):
                  self.capacity = capacity
                  self.refill_per_second = refill_per_second
                  self.clock = clock
                  self.tokens = float(capacity)
                  self.updated = clock()

              def allow(self):
                  now = self.clock()
                  self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.refill_per_second)
                  self.updated = now
                  if self.tokens > 0:
                      self.tokens -= 1
                      return True
                  return False
        `,
      },
      {
        mistake: 'a refused call advances the time but throws the fractional tokens away',
        code: code`
          class TokenBucket:
              def __init__(self, capacity, refill_per_second, clock):
                  self.capacity = capacity
                  self.refill_per_second = refill_per_second
                  self.clock = clock
                  self.tokens = float(capacity)
                  self.updated = clock()

              def allow(self):
                  now = self.clock()
                  available = min(self.capacity, self.tokens + (now - self.updated) * self.refill_per_second)
                  self.updated = now
                  if available >= 1:
                      self.tokens = available - 1
                      return True
                  return False
        `,
      },
      {
        mistake: 'refills only whole tokens and discards the fraction earned',
        code: code`
          class TokenBucket:
              def __init__(self, capacity, refill_per_second, clock):
                  self.capacity = capacity
                  self.refill_per_second = refill_per_second
                  self.clock = clock
                  self.tokens = capacity
                  self.updated = clock()

              def allow(self):
                  now = self.clock()
                  earned = int((now - self.updated) * self.refill_per_second)
                  self.tokens = min(self.capacity, self.tokens + earned)
                  self.updated = now
                  if self.tokens >= 1:
                      self.tokens -= 1
                      return True
                  return False
        `,
      },
    ],
  },
  {
    id: 'exercise-py-merge-intervals',
    kind: 'python',
    module: 'algorithms',
    subtopic: 'core-structures',
    tags: ['intervals', 'sorting'],
    difficulty: 'foundational',
    title: 'Merge overlapping intervals',
    prompt:
      'Write `merge_intervals(intervals)`. Each interval is a tuple `(start, end)` with `start <= end`, and both ends are included. Return the merged intervals as a list of tuples sorted by start.\n\nIntervals that touch, such as `(1, 4)` and `(4, 5)`, merge. The input is in no particular order and must not be modified.',
    starter: code`
      def merge_intervals(intervals):
          raise NotImplementedError
    `,
    solution: code`
      def merge_intervals(intervals):
          merged = []
          for start, end in sorted(intervals):
              if merged and start <= merged[-1][1]:
                  merged[-1][1] = max(merged[-1][1], end)
              else:
                  merged.append([start, end])
          return [tuple(m) for m in merged]
    `,
    cases: [
      { call: 'merge_intervals([(1, 3), (2, 6), (8, 10), (15, 18)])', expect: '[(1, 6), (8, 10), (15, 18)]', example: true },
      { call: 'merge_intervals([(1, 4), (4, 5)])', expect: '[(1, 5)]', example: true },
      { call: 'merge_intervals([(5, 7), (1, 10), (2, 3)])', expect: '[(1, 10)]' },
      { call: 'merge_intervals([])', expect: '[]' },
      { call: 'merge_intervals([(3, 4), (1, 2)])', expect: '[(1, 2), (3, 4)]' },
      { call: 'merge_intervals([(1, 5), (2, 3), (4, 8), (10, 10)])', expect: '[(1, 8), (10, 10)]' },
      { call: '(lambda xs: (merge_intervals(xs), xs))([(3, 4), (1, 2), (2, 3)])', expect: '([(1, 4)], [(3, 4), (1, 2), (2, 3)])' },
      { call: 'merge_intervals([(-5, -1), (-3, 2), (4, 4), (4, 4)])', expect: '[(-5, 2), (4, 4)]' },
    ],
    hints: [
      'Sort by start. After sorting, an interval can only overlap the last merged one.',
      'When it overlaps, extend the end of the last merged interval to the **larger** of the two ends. The new interval may lie entirely inside the previous one.',
    ],
    explanation:
      'Sorting by start reduces the problem to one pass: each interval either extends the last merged interval or starts a new one. The cost is O(n log n) for the sort and O(n) for the pass.\n\nThe usual bug is `merged[-1][1] = end` instead of `max(...)`, which shrinks the result when an interval is contained in the previous one. `sorted` returns a new list, so the input is left untouched. The same sweep solves "how many meeting rooms" and "is this calendar free" style questions.',
    references: [{ title: 'Python: Sorting techniques', url: `${PY}/howto/sorting.html`, kind: 'official' }],
    estimatedMinutes: 8,
    review: REVIEW,
    negatives: [
      {
        mistake: 'intervals that merely touch are not merged',
        code: code`
          def merge_intervals(intervals):
              merged = []
              for start, end in sorted(intervals):
                  if merged and start < merged[-1][1]:
                      merged[-1][1] = max(merged[-1][1], end)
                  else:
                      merged.append([start, end])
              return [tuple(m) for m in merged]
        `,
      },
      {
        mistake: 'takes the end of the new interval even when it lies inside the previous one',
        code: code`
          def merge_intervals(intervals):
              merged = []
              for start, end in sorted(intervals):
                  if merged and start <= merged[-1][1]:
                      merged[-1][1] = end
                  else:
                      merged.append([start, end])
              return [tuple(m) for m in merged]
        `,
      },
      {
        mistake: 'sorts the input list in place',
        code: code`
          def merge_intervals(intervals):
              intervals.sort()
              merged = []
              for start, end in intervals:
                  if merged and start <= merged[-1][1]:
                      merged[-1] = (merged[-1][0], max(merged[-1][1], end))
                  else:
                      merged.append((start, end))
              return merged
        `,
      },
      {
        mistake: 'returns lists instead of tuples',
        code: code`
          def merge_intervals(intervals):
              merged = []
              for start, end in sorted(intervals):
                  if merged and start <= merged[-1][1]:
                      merged[-1][1] = max(merged[-1][1], end)
                  else:
                      merged.append([start, end])
              return merged
        `,
      },
      {
        mistake: 'assumes the input is already sorted',
        code: code`
          def merge_intervals(intervals):
              merged = []
              for start, end in intervals:
                  if merged and start <= merged[-1][1]:
                      merged[-1] = (merged[-1][0], max(merged[-1][1], end))
                  else:
                      merged.append((start, end))
              return merged
        `,
      },
    ],
  },
  {
    id: 'exercise-py-top-k',
    kind: 'python',
    module: 'algorithms',
    subtopic: 'core-structures',
    tags: ['counting', 'heap', 'sorting'],
    difficulty: 'foundational',
    title: 'The k most frequent values',
    prompt:
      'Write `top_k(words, k)`. Return the `k` most frequent strings, most frequent first. Strings with the same count come in alphabetical order. When there are fewer than `k` distinct strings, return them all.',
    starter: code`
      def top_k(words, k):
          raise NotImplementedError
    `,
    solution: code`
      from collections import Counter


      def top_k(words, k):
          counts = Counter(words)
          return sorted(counts, key=lambda w: (-counts[w], w))[:k]
    `,
    cases: [
      { call: "top_k(['a', 'b', 'a', 'c', 'b', 'a'], 2)", expect: "['a', 'b']", example: true },
      { call: "top_k(['x', 'y', 'z', 'y', 'x'], 2)", expect: "['x', 'y']", example: true },
      { call: "top_k(['b', 'a'], 5)", expect: "['a', 'b']" },
      { call: 'top_k([], 3)', expect: '[]' },
      { call: "top_k(['err', 'ok', 'ok', 'err', 'warn', 'ok', 'err'], 1)", expect: "['err']" },
      { call: "top_k(['a', 'a', 'b'], 0)", expect: '[]' },
      { call: "top_k(['b', 'c', 'a', 'c', 'b', 'a', 'd'], 3)", expect: "['a', 'b', 'c']" },
    ],
    hints: [
      '`collections.Counter(words)` counts in one pass.',
      'Sort the distinct strings by a tuple key: the negated count first, then the string itself.',
    ],
    explanation:
      'A tuple key expresses "count descending, then name ascending" in one sort. With `n` distinct values the sort is O(n log n).\n\n`Counter.most_common(k)` looks like the answer but does not promise alphabetical order for ties. When `k` is much smaller than `n`, `heapq.nsmallest(k, counts, key=...)` does it in O(n log k). For a stream too large to count exactly, the interview follow-up is an approximate structure such as a count-min sketch with a heap.',
    references: [
      { title: 'Python: collections.Counter', url: `${PY}/library/collections.html#collections.Counter`, kind: 'official' },
      { title: 'Python: heapq.nsmallest', url: `${PY}/library/heapq.html#heapq.nsmallest`, kind: 'official' },
    ],
    estimatedMinutes: 6,
    review: REVIEW,
    negatives: [
      {
        mistake: 'uses Counter.most_common, so ties keep first-seen order instead of alphabetical',
        code: code`
          from collections import Counter


          def top_k(words, k):
              return [w for w, _ in Counter(words).most_common(k)]
        `,
      },
      {
        mistake: 'ties come in reverse alphabetical order',
        code: code`
          from collections import Counter


          def top_k(words, k):
              counts = Counter(words)
              return sorted(counts, key=lambda w: (-counts[w], [-ord(c) for c in w]))[:k]
        `,
      },
      {
        mistake: 'returns the least frequent strings first',
        code: code`
          from collections import Counter


          def top_k(words, k):
              counts = Counter(words)
              return sorted(counts, key=lambda w: (counts[w], w))[:k]
        `,
      },
      {
        mistake: 'returns (string, count) pairs instead of strings',
        code: code`
          from collections import Counter


          def top_k(words, k):
              counts = Counter(words)
              return sorted(counts.items(), key=lambda p: (-p[1], p[0]))[:k]
        `,
      },
      {
        mistake: 'returns one string too many',
        code: code`
          from collections import Counter


          def top_k(words, k):
              counts = Counter(words)
              return sorted(counts, key=lambda w: (-counts[w], w))[:k + 1]
        `,
      },
    ],
  },
  {
    id: 'exercise-py-retry-backoff',
    kind: 'python',
    module: 'python',
    subtopic: 'functions-protocols',
    tags: ['decorators', 'retry', 'backoff'],
    difficulty: 'intermediate',
    title: 'A retry decorator with exponential backoff',
    prompt:
      'Write the decorator factory `retry(times, base_delay, sleep, retry_on=(Exception,))`.\n\n- The wrapped function is called up to `times` times in total.\n- After a failed call that is not the last one, call `sleep(base_delay * 2 ** n)`, where `n` is 0 after the first failure, 1 after the second, and so on.\n- When the last call also fails, its exception propagates.\n- An exception that is not an instance of `retry_on` propagates at once, with no retry and no sleep.\n- The wrapper keeps the name and docstring of the wrapped function.\n\nIn the examples, `trial(fail_times, times)` decorates a function that fails `fail_times` times and then returns `\'ok\'`. It returns `(result or exception name, number of calls, list of sleeps, function name)`.',
    starter: code`
      def retry(times, base_delay, sleep, retry_on=(Exception,)):
          def decorator(fn):
              return fn  # replace with a wrapper

          return decorator
    `,
    solution: code`
      import functools


      def retry(times, base_delay, sleep, retry_on=(Exception,)):
          def decorator(fn):
              @functools.wraps(fn)
              def wrapper(*args, **kwargs):
                  for attempt in range(times):
                      try:
                          return fn(*args, **kwargs)
                      except retry_on:
                          if attempt == times - 1:
                              raise
                          sleep(base_delay * 2 ** attempt)

              return wrapper

          return decorator
    `,
    testSetup: code`
      def trial(fail_times, times, exc=ValueError, retry_on=(Exception,)):
          sleeps = []
          state = {'calls': 0}

          @retry(times, 0.5, sleeps.append, retry_on)
          def work():
              state['calls'] += 1
              if state['calls'] <= fail_times:
                  raise exc('boom')
              return 'ok'

          try:
              result = work()
          except Exception as e:
              result = type(e).__name__
          return (result, state['calls'], sleeps, work.__name__)
    `,
    cases: [
      { call: 'trial(0, 3)', expect: "('ok', 1, [], 'work')", example: true },
      { call: 'trial(2, 3)', expect: "('ok', 3, [0.5, 1.0], 'work')", example: true },
      { call: 'trial(5, 3)', expect: "('ValueError', 3, [0.5, 1.0], 'work')" },
      { call: 'trial(1, 3, exc=KeyError, retry_on=(ValueError,))', expect: "('KeyError', 1, [], 'work')" },
      { call: 'trial(3, 4)', expect: "('ok', 4, [0.5, 1.0, 2.0], 'work')" },
      { call: 'retry(2, 0, lambda s: None)(lambda a, b=1: a + b)(1, b=5)', expect: '6' },
      { call: '(lambda calls: (lambda w: (raises(w, ZeroDivisionError), raises(w, ZeroDivisionError), len(calls)))(retry(3, 0, lambda s: None)(lambda: calls.append(1) or 1 / 0)))([])', expect: '(True, True, 6)' },
    ],
    hints: [
      'There are three levels: `retry(...)` returns `decorator`, which takes the function and returns `wrapper`, which is what callers actually call.',
      'Loop `for attempt in range(times)`, return on success, and catch only `retry_on`.',
      'On the last attempt use a bare `raise` to keep the original traceback. Apply `functools.wraps(fn)` to the wrapper.',
    ],
    explanation:
      'A decorator with arguments is a function returning a decorator. `functools.wraps` copies `__name__`, `__doc__` and `__wrapped__`, without which logs, metrics and frameworks that inspect functions see every decorated function as `wrapper`.\n\nTaking `sleep` as a parameter keeps the tests instant. What a production version adds matters more than the loop: **jitter** on every delay so that clients do not retry in step, a cap on the delay, an overall deadline, and above all retrying only operations that are idempotent and only errors that are transient. Retries at several layers multiply, which is how a retry storm starts.',
    references: [{ title: 'Python: functools.wraps', url: `${PY}/library/functools.html#functools.wraps`, kind: 'official' }],
    estimatedMinutes: 12,
    review: REVIEW,
    negatives: [
      {
        mistake: 'sleeps once more after the last failed attempt',
        code: code`
          import functools


          def retry(times, base_delay, sleep, retry_on=(Exception,)):
              def decorator(fn):
                  @functools.wraps(fn)
                  def wrapper(*args, **kwargs):
                      for attempt in range(times):
                          try:
                              return fn(*args, **kwargs)
                          except retry_on:
                              sleep(base_delay * 2 ** attempt)
                              if attempt == times - 1:
                                  raise

                  return wrapper

              return decorator
        `,
      },
      {
        mistake: 'retries on every exception, ignoring retry_on',
        code: code`
          import functools


          def retry(times, base_delay, sleep, retry_on=(Exception,)):
              def decorator(fn):
                  @functools.wraps(fn)
                  def wrapper(*args, **kwargs):
                      for attempt in range(times):
                          try:
                              return fn(*args, **kwargs)
                          except Exception:
                              if attempt == times - 1:
                                  raise
                              sleep(base_delay * 2 ** attempt)

                  return wrapper

              return decorator
        `,
      },
      {
        mistake: 'linear backoff instead of exponential',
        code: code`
          import functools


          def retry(times, base_delay, sleep, retry_on=(Exception,)):
              def decorator(fn):
                  @functools.wraps(fn)
                  def wrapper(*args, **kwargs):
                      for attempt in range(times):
                          try:
                              return fn(*args, **kwargs)
                          except retry_on:
                              if attempt == times - 1:
                                  raise
                              sleep(base_delay * (attempt + 1))

                  return wrapper

              return decorator
        `,
      },
      {
        mistake: 'does not keep the name of the wrapped function',
        code: code`
          def retry(times, base_delay, sleep, retry_on=(Exception,)):
              def decorator(fn):
                  def wrapper(*args, **kwargs):
                      for attempt in range(times):
                          try:
                              return fn(*args, **kwargs)
                          except retry_on:
                              if attempt == times - 1:
                                  raise
                              sleep(base_delay * 2 ** attempt)

                  return wrapper

              return decorator
        `,
      },
      {
        mistake: 'the attempt counter lives outside the wrapper, so it leaks between calls',
        code: code`
          import functools


          def retry(times, base_delay, sleep, retry_on=(Exception,)):
              def decorator(fn):
                  attempt = 0

                  @functools.wraps(fn)
                  def wrapper(*args, **kwargs):
                      nonlocal attempt
                      while True:
                          try:
                              return fn(*args, **kwargs)
                          except retry_on:
                              if attempt == times - 1:
                                  raise
                              sleep(base_delay * 2 ** attempt)
                              attempt += 1

                  return wrapper

              return decorator
        `,
      },
    ],
  },
  {
    id: 'exercise-py-allocate',
    kind: 'python',
    module: 'financial',
    subtopic: 'numeric-precision',
    tags: ['money', 'allocation', 'rounding'],
    difficulty: 'intermediate',
    title: 'Split an amount by ratios without losing a cent',
    prompt:
      'Write `allocate(total_cents, ratios)`. Split a non-negative integer amount of cents in proportion to `ratios` (non-negative integers with a positive sum) and return the list of integer shares.\n\n- The shares must add up to **exactly** `total_cents`.\n- Each share is its exact proportion rounded down, plus at most one cent.\n- The cents left over after rounding down go, one each, to the shares with the largest fractional part. Ties go to the earlier position.',
    starter: code`
      def allocate(total_cents, ratios):
          raise NotImplementedError
    `,
    solution: code`
      def allocate(total_cents, ratios):
          weight = sum(ratios)
          shares = [total_cents * r // weight for r in ratios]
          remainders = [total_cents * r % weight for r in ratios]
          leftover = total_cents - sum(shares)
          by_remainder = sorted(range(len(ratios)), key=lambda i: (-remainders[i], i))
          for i in by_remainder[:leftover]:
              shares[i] += 1
          return shares
    `,
    cases: [
      { call: 'allocate(100, [1, 1, 1])', expect: '[34, 33, 33]', example: true },
      { call: 'allocate(1000, [70, 30])', expect: '[700, 300]', example: true },
      { call: 'allocate(5, [3, 7])', expect: '[2, 3]' },
      { call: 'allocate(100, [1, 2, 3])', expect: '[17, 33, 50]' },
      { call: 'allocate(0, [1, 2])', expect: '[0, 0]' },
      { call: 'allocate(10, [0, 1])', expect: '[0, 10]' },
      { call: 'allocate(7, [1, 1, 1, 1])', expect: '[2, 2, 2, 1]' },
      { call: 'sum(allocate(999_999_999_999, [1, 1, 1, 1, 1, 1, 1]))', expect: '999_999_999_999' },
      { call: 'allocate(10, [3, 3, 1])', expect: '[4, 4, 2]' },
      { call: 'allocate(1, [0, 1, 1])', expect: '[0, 1, 0]' },
      { call: 'allocate(10**20, [1, 1, 1])', expect: '[33333333333333333334, 33333333333333333333, 33333333333333333333]' },
    ],
    hints: [
      'Stay in integers. The share rounded down is `total_cents * ratio // sum(ratios)`.',
      'The cents still missing are `total_cents - sum(shares)`, always fewer than the number of shares.',
      'The fractional part of a share is proportional to `total_cents * ratio % sum(ratios)`. Hand the missing cents to the largest ones.',
    ],
    explanation:
      'This is the largest remainder method. Rounding each share independently is the bug it replaces: three shares of 33.33 round to 99 cents, and a cent disappears from the books. Computing the last share as "total minus the others" keeps the sum right but always puts the error on the same party.\n\nEverything is integer arithmetic on minor units, so there is no floating-point error at any size; Python integers do not overflow. In Java the same code needs `long` with an overflow check or `BigDecimal`. A real system also records which rule assigned the odd cents, because an auditor will ask.',
    references: [{ title: 'Python: Floating-point arithmetic, issues and limitations', url: `${PY}/tutorial/floatingpoint.html`, kind: 'official' }],
    estimatedMinutes: 12,
    review: REVIEW,
    negatives: [
      {
        mistake: 'rounds every share independently, so cents appear or vanish',
        code: code`
          def allocate(total_cents, ratios):
              weight = sum(ratios)
              return [round(total_cents * r / weight) for r in ratios]
        `,
      },
      {
        mistake: 'gives all the leftover cents to the last share',
        code: code`
          def allocate(total_cents, ratios):
              weight = sum(ratios)
              shares = [total_cents * r // weight for r in ratios]
              shares[-1] += total_cents - sum(shares)
              return shares
        `,
      },
      {
        mistake: 'gives the leftover cents to the first shares instead of the largest remainders',
        code: code`
          def allocate(total_cents, ratios):
              weight = sum(ratios)
              shares = [total_cents * r // weight for r in ratios]
              for i in range(total_cents - sum(shares)):
                  shares[i] += 1
              return shares
        `,
      },
      {
        mistake: 'computes the floor with floats, which loses precision on large amounts',
        code: code`
          def allocate(total_cents, ratios):
              weight = sum(ratios)
              shares = [int(total_cents * r / weight) for r in ratios]
              leftover = total_cents - sum(shares)
              order = sorted(range(len(ratios)), key=lambda i: (-(total_cents * ratios[i] / weight - shares[i]), i))
              for i in order[:leftover]:
                  shares[i] += 1
              return shares
        `,
      },
      {
        mistake: 'ties on the remainder go to the later share',
        code: code`
          def allocate(total_cents, ratios):
              weight = sum(ratios)
              shares = [total_cents * r // weight for r in ratios]
              remainders = [total_cents * r % weight for r in ratios]
              leftover = total_cents - sum(shares)
              order = sorted(range(len(ratios)), key=lambda i: (-remainders[i], -i))
              for i in order[:leftover]:
                  shares[i] += 1
              return shares
        `,
      },
    ],
  },
  {
    id: 'exercise-py-in-order-delivery',
    kind: 'python',
    module: 'distributed-systems',
    subtopic: 'transactions-messaging',
    tags: ['idempotency', 'ordering', 'deduplication'],
    difficulty: 'advanced',
    title: 'Deliver events once and in order per key',
    prompt:
      'A consumer receives events as `(key, seq)` tuples with **at-least-once** delivery and no ordering guarantee. For each key the sequence numbers start at 1 and have no gaps at the source.\n\nWrite `deliver_in_order(events)`, which returns the list of events in the order they can be handed to the application:\n\n- each `(key, seq)` is delivered at most once, however often it arrives;\n- for one key, events are delivered strictly in sequence order;\n- an event that arrives before its predecessor is held back and delivered as soon as the gap is filled;\n- an event whose predecessors never arrive is not delivered.',
    starter: code`
      def deliver_in_order(events):
          raise NotImplementedError
    `,
    solution: code`
      def deliver_in_order(events):
          next_seq = {}
          held = {}
          delivered = []
          for key, seq in events:
              expected = next_seq.get(key, 1)
              if seq < expected:
                  continue  # already delivered: a duplicate
              waiting = held.setdefault(key, set())
              waiting.add(seq)
              while expected in waiting:
                  waiting.remove(expected)
                  delivered.append((key, expected))
                  expected += 1
              next_seq[key] = expected
          return delivered
    `,
    cases: [
      { call: "deliver_in_order([('a', 1), ('a', 2), ('a', 3)])", expect: "[('a', 1), ('a', 2), ('a', 3)]", example: true },
      { call: "deliver_in_order([('a', 2), ('a', 1), ('a', 1), ('a', 3)])", expect: "[('a', 1), ('a', 2), ('a', 3)]", example: true },
      { call: "deliver_in_order([('a', 1), ('b', 2), ('a', 3), ('b', 1), ('a', 2)])", expect: "[('a', 1), ('b', 1), ('b', 2), ('a', 2), ('a', 3)]" },
      { call: "deliver_in_order([('a', 1), ('a', 3), ('a', 4)])", expect: "[('a', 1)]" },
      { call: "deliver_in_order([('a', 3), ('a', 3), ('a', 2), ('a', 1), ('a', 2)])", expect: "[('a', 1), ('a', 2), ('a', 3)]" },
      { call: 'deliver_in_order([])', expect: '[]' },
      { call: "deliver_in_order([('a', 2), ('b', 1), ('a', 1), ('b', 1), ('b', 3), ('b', 2)])", expect: "[('b', 1), ('a', 1), ('a', 2), ('b', 2), ('b', 3)]" },
      { call: "deliver_in_order([('a', 1), ('a', 1), ('a', 1)])", expect: "[('a', 1)]" },
    ],
    hints: [
      'Per key you need one number: the next sequence you are allowed to deliver.',
      'An event below that number is a duplicate. An event above it goes into a per-key holding set.',
      'After adding to the holding set, deliver in a loop for as long as the next expected number is in the set.',
    ],
    explanation:
      'The state per key is a high-water mark plus a small buffer of early arrivals. The mark alone makes the consumer idempotent: anything at or below it has been applied. The buffer restores order across retries and redeliveries.\n\nIn a real system the mark must be stored **in the same transaction** as the effect of the event, or a crash between the two brings duplicates back. The buffer needs a bound and a timeout: a gap that never fills (a lost or poisoned message) otherwise blocks that key for ever, so you need an alert and a way to skip or replay. With Kafka, a single partition per key already gives the order, and only the duplicate check remains.',
    references: [{ title: 'Apache Kafka documentation: Message delivery semantics', url: 'https://kafka.apache.org/documentation/#semantics', kind: 'official' }],
    estimatedMinutes: 15,
    review: REVIEW,
    negatives: [
      {
        mistake: 'delivers an event as soon as it arrives, without holding back a gap',
        code: code`
          def deliver_in_order(events):
              seen = set()
              out = []
              for event in events:
                  if event not in seen:
                      seen.add(event)
                      out.append(event)
              return out
        `,
      },
      {
        mistake: 'drops events that arrive early instead of holding them back',
        code: code`
          def deliver_in_order(events):
              next_seq = {}
              out = []
              for key, seq in events:
                  if seq == next_seq.get(key, 1):
                      out.append((key, seq))
                      next_seq[key] = seq + 1
              return out
        `,
      },
      {
        mistake: 'releases only one held event when a gap fills, not the whole run',
        code: code`
          def deliver_in_order(events):
              next_seq = {}
              held = {}
              out = []
              for key, seq in events:
                  expected = next_seq.get(key, 1)
                  if seq < expected:
                      continue
                  if seq == expected:
                      out.append((key, seq))
                      next_seq[key] = expected + 1
                      if held.get(key) and expected + 1 in held[key]:
                          held[key].remove(expected + 1)
                          out.append((key, expected + 1))
                          next_seq[key] = expected + 2
                  else:
                      held.setdefault(key, set()).add(seq)
              return out
        `,
      },
      {
        mistake: 'one global sequence counter shared by all keys',
        code: code`
          def deliver_in_order(events):
              expected = 1
              held = set()
              out = []
              for key, seq in events:
                  if seq < expected:
                      continue
                  held.add((key, seq))
                  progressed = True
                  while progressed:
                      progressed = False
                      for k, s in sorted(held):
                          if s == expected:
                              held.remove((k, s))
                              out.append((k, s))
                              expected += 1
                              progressed = True
                              break
              return out
        `,
      },
      {
        mistake: 'sorts the whole input by key and sequence, which ignores arrival order and gaps',
        code: code`
          def deliver_in_order(events):
              return sorted(set(events))
        `,
      },
    ],
  },
  {
    id: 'exercise-py-deploy-order',
    kind: 'python',
    module: 'algorithms',
    subtopic: 'core-structures',
    tags: ['graphs', 'topological-sort', 'cycle-detection'],
    difficulty: 'advanced',
    title: 'A deployment order that respects dependencies',
    prompt:
      'Write `deploy_order(dependencies)`. The argument maps each service to the list of services it depends on. Return a list of all services in which every service comes after everything it depends on.\n\n- A service that appears only as a dependency is also part of the result.\n- When several services are ready at the same time, take the alphabetically first, so that the answer is unique.\n- Raise `ValueError` when the dependencies contain a cycle.\n\nThe cases use `raises(fn, ExceptionType)`, which is `True` when calling `fn` raises that exception.',
    starter: code`
      def deploy_order(dependencies):
          raise NotImplementedError
    `,
    solution: code`
      import heapq


      def deploy_order(dependencies):
          pending = {service: set(deps) for service, deps in dependencies.items()}
          for deps in dependencies.values():
              for dep in deps:
                  pending.setdefault(dep, set())
          dependents = {service: [] for service in pending}
          for service, deps in pending.items():
              for dep in deps:
                  dependents[dep].append(service)

          ready = [service for service, deps in pending.items() if not deps]
          heapq.heapify(ready)
          order = []
          while ready:
              service = heapq.heappop(ready)
              order.append(service)
              for dependent in dependents[service]:
                  pending[dependent].discard(service)
                  if not pending[dependent]:
                      heapq.heappush(ready, dependent)
          if len(order) != len(pending):
              raise ValueError('the dependencies contain a cycle')
          return order
    `,
    cases: [
      { call: "deploy_order({'api': ['db', 'cache'], 'db': [], 'cache': []})", expect: "['cache', 'db', 'api']", example: true },
      { call: "deploy_order({'web': ['api'], 'api': ['db']})", expect: "['db', 'api', 'web']", example: true },
      { call: "deploy_order({'c': [], 'a': [], 'b': ['c']})", expect: "['a', 'c', 'b']" },
      { call: "deploy_order({'d': ['b', 'c'], 'b': ['a'], 'c': ['a'], 'a': []})", expect: "['a', 'b', 'c', 'd']" },
      { call: 'deploy_order({})', expect: '[]' },
      { call: "raises(lambda: deploy_order({'a': ['b'], 'b': ['a']}), ValueError)", expect: 'True' },
      { call: "raises(lambda: deploy_order({'a': ['a']}), ValueError)", expect: 'True' },
      { call: "deploy_order({'a': ['z'], 'b': []})", expect: "['b', 'z', 'a']" },
      { call: "raises(lambda: deploy_order({'a': ['b'], 'b': ['c'], 'c': ['a']}), ValueError)", expect: 'True' },
      { call: "raises(lambda: deploy_order({'ok': [], 'x': ['y'], 'y': ['z'], 'z': ['x']}), ValueError)", expect: 'True' },
    ],
    hints: [
      'This is a topological sort. Kahn\'s algorithm: repeatedly take a service with no unmet dependencies and remove it from the others.',
      'Keep, for each service, the set of dependencies not yet deployed, and the reverse map from a service to those that depend on it.',
      'Use a heap for the ready services to get the alphabetical tie-break. If the result is shorter than the number of services, the rest form a cycle.',
    ],
    explanation:
      'Kahn\'s algorithm processes each service and each dependency edge once, O(V + E), plus the heap for the deterministic order. Cycle detection comes for free: services on a cycle never reach zero unmet dependencies, so they are never emitted.\n\nThe standard library has this as `graphlib.TopologicalSorter`, which raises `CycleError` and can also hand out everything that is ready at once, which is what a parallel deployment or a build system wants. A depth-first search with three colours is the other standard solution, and it reports the cycle itself more easily.',
    references: [{ title: 'Python: graphlib.TopologicalSorter', url: `${PY}/library/graphlib.html`, kind: 'official' }],
    estimatedMinutes: 15,
    review: REVIEW,
    negatives: [
      {
        mistake: 'takes ready services in the order they were declared, not alphabetically',
        code: code`
          from collections import deque


          def deploy_order(dependencies):
              pending = {s: set(d) for s, d in dependencies.items()}
              for deps in dependencies.values():
                  for dep in deps:
                      pending.setdefault(dep, set())
              queue = deque(s for s, d in pending.items() if not d)
              order = []
              while queue:
                  s = queue.popleft()
                  order.append(s)
                  for t, d in pending.items():
                      if s in d:
                          d.discard(s)
                          if not d:
                              queue.append(t)
              if len(order) != len(pending):
                  raise ValueError('cycle')
              return order
        `,
      },
      {
        mistake: 'leaves out services that only appear as a dependency',
        code: code`
          import heapq


          def deploy_order(dependencies):
              pending = {s: set(d) for s, d in dependencies.items()}
              ready = [s for s, d in pending.items() if not d]
              heapq.heapify(ready)
              order = []
              while ready:
                  s = heapq.heappop(ready)
                  order.append(s)
                  for t, d in pending.items():
                      if s in d:
                          d.discard(s)
                          if not d:
                              heapq.heappush(ready, t)
              if len(order) != len(pending):
                  raise ValueError('cycle')
              return order
        `,
      },
      {
        mistake: 'does not detect cycles and returns a partial order',
        code: code`
          import heapq


          def deploy_order(dependencies):
              pending = {s: set(d) for s, d in dependencies.items()}
              for deps in dependencies.values():
                  for dep in deps:
                      pending.setdefault(dep, set())
              ready = [s for s, d in pending.items() if not d]
              heapq.heapify(ready)
              order = []
              while ready:
                  s = heapq.heappop(ready)
                  order.append(s)
                  for t, d in pending.items():
                      if s in d:
                          d.discard(s)
                          if not d:
                              heapq.heappush(ready, t)
              return order
        `,
      },
      {
        mistake: 'only detects cycles of length one or two',
        code: code`
          import heapq


          def deploy_order(dependencies):
              for s, deps in dependencies.items():
                  for dep in deps:
                      if dep == s or s in dependencies.get(dep, []):
                          raise ValueError('cycle')
              pending = {s: set(d) for s, d in dependencies.items()}
              for deps in dependencies.values():
                  for dep in deps:
                      pending.setdefault(dep, set())
              ready = [s for s, d in pending.items() if not d]
              heapq.heapify(ready)
              order = []
              while ready:
                  s = heapq.heappop(ready)
                  order.append(s)
                  for t, d in pending.items():
                      if s in d:
                          d.discard(s)
                          if not d:
                              heapq.heappush(ready, t)
              return order
        `,
      },
      {
        mistake: 'depth-first search visiting names alphabetically, which is not alphabetical among the ready services',
        code: code`
          def deploy_order(dependencies):
              graph = {s: list(d) for s, d in dependencies.items()}
              for deps in dependencies.values():
                  for dep in deps:
                      graph.setdefault(dep, [])
              state = {}
              order = []

              def visit(s):
                  if state.get(s) == 1:
                      raise ValueError('cycle')
                  if state.get(s) == 2:
                      return
                  state[s] = 1
                  for dep in sorted(graph[s]):
                      visit(dep)
                  state[s] = 2
                  order.append(s)

              for s in sorted(graph):
                  visit(s)
              return order
        `,
      },
    ],
  },
  {
    id: 'exercise-py-batched',
    kind: 'python',
    module: 'python',
    subtopic: 'functions-protocols',
    tags: ['generators', 'iterators', 'laziness'],
    difficulty: 'intermediate',
    title: 'A lazy batching generator',
    prompt:
      'Write the generator function `batched(iterable, size)`. It yields lists of `size` consecutive items; the last list may be shorter. It must not yield an empty list.\n\n- It works on **any** iterable, including generators and infinite iterators, and reads only as many items as it has yielded batches for.\n- Each yielded batch is a new list.\n- It raises `ValueError` when `size` is less than 1.\n\nWrite it yourself, without `itertools.batched`.',
    starter: code`
      def batched(iterable, size):
          raise NotImplementedError
    `,
    solution: code`
      def batched(iterable, size):
          if size < 1:
              raise ValueError('size must be at least 1')
          batch = []
          for item in iterable:
              batch.append(item)
              if len(batch) == size:
                  yield batch
                  batch = []
          if batch:
              yield batch
    `,
    testSetup: 'import itertools',
    cases: [
      { call: 'list(batched([1, 2, 3, 4, 5], 2))', expect: '[[1, 2], [3, 4], [5]]', example: true },
      { call: "list(batched('abcdef', 3))", expect: "[['a', 'b', 'c'], ['d', 'e', 'f']]", example: true },
      { call: 'list(batched([], 3))', expect: '[]' },
      { call: 'list(itertools.islice(batched(itertools.count(1), 3), 2))', expect: '[[1, 2, 3], [4, 5, 6]]' },
      { call: 'list(batched((n * n for n in range(5)), 4))', expect: '[[0, 1, 4, 9], [16]]' },
      { call: '[b for b in batched(range(4), 2)]', expect: '[[0, 1], [2, 3]]' },
      { call: 'raises(lambda: list(batched([1], 0)), ValueError)', expect: 'True' },
      { call: '(lambda it: (next(batched(it, 2)), next(it)))(iter(range(10)))', expect: '([0, 1], 2)' },
      { call: 'raises(lambda: list(batched([1, 2], -1)), ValueError)', expect: 'True' },
      { call: '(lambda out: out[0] is not out[1] and out[0] == [1, 2])(list(batched([1, 2, 1, 2], 2)))', expect: 'True' },
    ],
    hints: [
      'A function containing `yield` is a generator: its body runs only as the caller asks for values.',
      'Do not use `len()` or slicing on the input. A generator has neither. Just iterate over it once.',
      'After yielding a full batch, bind a **new** list. Clearing the same list would change the batch the caller already holds.',
    ],
    explanation:
      'The generator holds one batch in memory at a time, so it can feed a bulk insert from a file or a cursor of any size. Slicing with `items[i:i + size]` only works on sequences and forces the whole input into memory first.\n\nTwo details are worth saying out loud. The body of a generator does not run until the first `next()`, so the `ValueError` here surfaces when iteration starts, not at the call; validate in a plain wrapper function if you need it earlier. And since Python 3.12 the standard library has `itertools.batched`, which yields tuples.',
    references: [
      { title: 'Python: itertools.batched', url: `${PY}/library/itertools.html#itertools.batched`, kind: 'official' },
      { title: 'Python: Functional Programming HOWTO, generators', url: `${PY}/howto/functional.html#generators`, kind: 'official' },
    ],
    estimatedMinutes: 8,
    review: REVIEW,
    negatives: [
      {
        mistake: 'slices the input, which fails on generators and infinite iterators',
        code: code`
          def batched(iterable, size):
              if size < 1:
                  raise ValueError('size')
              for i in range(0, len(iterable), size):
                  yield list(iterable[i:i + size])
        `,
      },
      {
        mistake: 'yields tuples instead of lists',
        code: code`
          def batched(iterable, size):
              if size < 1:
                  raise ValueError('size')
              batch = []
              for item in iterable:
                  batch.append(item)
                  if len(batch) == size:
                      yield tuple(batch)
                      batch = []
              if batch:
                  yield tuple(batch)
        `,
      },
      {
        mistake: 'yields an empty list at the end when the length is a multiple of size',
        code: code`
          def batched(iterable, size):
              if size < 1:
                  raise ValueError('size')
              batch = []
              for item in iterable:
                  batch.append(item)
                  if len(batch) == size:
                      yield batch
                      batch = []
              yield batch
        `,
      },
      {
        mistake: 'reads one item ahead of what it has yielded',
        code: code`
          def batched(iterable, size):
              if size < 1:
                  raise ValueError('size')
              batch = []
              for item in iterable:
                  if len(batch) == size:
                      yield batch
                      batch = []
                  batch.append(item)
              if batch:
                  yield batch
        `,
      },
      {
        mistake: 'accepts a negative size (only rejects zero)',
        code: code`
          def batched(iterable, size):
              if size == 0:
                  raise ValueError('size')
              batch = []
              for item in iterable:
                  batch.append(item)
                  if len(batch) == size:
                      yield batch
                      batch = []
              if batch:
                  yield batch
        `,
      },
    ],
  },
  {
    id: 'exercise-py-first-bad-build',
    kind: 'python',
    module: 'algorithms',
    subtopic: 'complexity-analysis',
    tags: ['binary-search', 'bisect'],
    difficulty: 'intermediate',
    title: 'Find the first bad build in O(log n) checks',
    prompt:
      'Builds are numbered `1` to `n`. From some build onwards every build is bad, and at least one build is bad. `is_bad(build)` runs an expensive test and returns a boolean.\n\nWrite `first_bad(n, is_bad)`, which returns the number of the first bad build while calling `is_bad` only O(log n) times.\n\nIn the examples, `probe(n, first)` returns `(your answer, whether you stayed within n.bit_length() + 1 calls)`.',
    starter: code`
      def first_bad(n, is_bad):
          for build in range(1, n + 1):
              if is_bad(build):
                  return build
    `,
    solution: code`
      def first_bad(n, is_bad):
          lo, hi = 1, n
          while lo < hi:
              mid = (lo + hi) // 2
              if is_bad(mid):
                  hi = mid
              else:
                  lo = mid + 1
          return lo
    `,
    testSetup: code`
      def probe(n, first):
          calls = []

          def is_bad(build):
              calls.append(build)
              return build >= first

          return (first_bad(n, is_bad), len(calls) <= n.bit_length() + 1)
    `,
    cases: [
      { call: 'probe(10, 7)', expect: '(7, True)', example: true },
      { call: 'probe(1, 1)', expect: '(1, True)' },
      { call: 'probe(2, 2)', expect: '(2, True)' },
      { call: 'probe(1_000_000, 765_432)', expect: '(765432, True)' },
      { call: 'probe(1_000_000, 1)', expect: '(1, True)' },
      { call: 'probe(1_000_000, 1_000_000)', expect: '(1000000, True)' },
      { call: 'probe(2, 1)', expect: '(1, True)' },
      { call: 'probe(3, 2)', expect: '(2, True)' },
      { call: 'probe(7, 4)', expect: '(4, True)' },
      { call: 'probe(1_000_000, 500_000)', expect: '(500000, True)' },
    ],
    hints: [
      'The builds are "good, good, ..., bad, bad": a sorted sequence of booleans. Search for the boundary.',
      'Keep the invariant that the first bad build is always inside `[lo, hi]`. A bad `mid` may itself be the answer, so set `hi = mid`, not `mid - 1`.',
      'A good `mid` rules out `mid` and everything before it: `lo = mid + 1`. Stop when `lo == hi`.',
    ],
    explanation:
      'The linear scan in the starter is correct but needs up to `n` test runs; halving the range needs about log2(n), which is 20 runs for a million builds. This is exactly what `git bisect` does.\n\nThe loop is the "leftmost true" form of binary search, and stating its invariant is what protects against off-by-one errors: the answer stays within `[lo, hi]`, the range shrinks on every step, and the loop ends when one candidate is left. The standard library offers it as `bisect.bisect_left` with a `key` function.',
    references: [{ title: 'Python: bisect', url: `${PY}/library/bisect.html`, kind: 'official' }],
    estimatedMinutes: 8,
    review: REVIEW,
    negatives: [
      {
        mistake: 'linear scan from build 1',
        code: code`
          def first_bad(n, is_bad):
              for build in range(1, n + 1):
                  if is_bad(build):
                      return build
        `,
      },
      {
        mistake: 'upper bound n - 1 misses the case where only the last build is bad',
        code: code`
          def first_bad(n, is_bad):
              lo, hi = 1, n - 1
              while lo < hi:
                  mid = (lo + hi) // 2
                  if is_bad(mid):
                      hi = mid
                  else:
                      lo = mid + 1
              return lo
        `,
      },
      {
        mistake: 'returns the first bad build the search happens to hit',
        code: code`
          def first_bad(n, is_bad):
              lo, hi = 1, n
              while lo <= hi:
                  mid = (lo + hi) // 2
                  if is_bad(mid):
                      return mid
                  lo = mid + 1
        `,
      },
      {
        mistake: 'jumps in steps of sqrt(n) and then scans, which is O(sqrt n) checks',
        code: code`
          def first_bad(n, is_bad):
              step = max(1, int(n ** 0.5))
              lo = 1
              while lo + step <= n and not is_bad(lo + step - 1):
                  lo += step
              for build in range(lo, n + 1):
                  if is_bad(build):
                      return build
        `,
      },
      {
        mistake: 'always returns one build late once the first bad one is found',
        code: code`
          def first_bad(n, is_bad):
              lo, hi = 1, n
              while lo < hi:
                  mid = (lo + hi) // 2
                  if is_bad(mid):
                      hi = mid
                  else:
                      lo = mid + 1
              return min(lo + 1, n)
        `,
      },
    ],
  },
  {
    id: 'exercise-py-money-value-object',
    kind: 'python',
    module: 'python',
    subtopic: 'object-model',
    tags: ['dataclasses', 'equality', 'hashing', 'value-object'],
    difficulty: 'intermediate',
    title: 'An immutable, hashable Money value object',
    prompt:
      'Turn `Money(cents, currency)` into a proper value object:\n\n- two instances with the same cents and currency are equal and have the same hash;\n- instances are immutable: assigning to a field raises `AttributeError`;\n- `a + b` returns a new `Money`, and raises `ValueError` when the currencies differ;\n- `a < b` compares the cents, and raises `ValueError` when the currencies differ (this is enough for `sorted`);\n- adding something that is not `Money` raises `TypeError`;\n- `str()` gives `12.05 EUR`, and `-0.05 USD` for minus five cents.',
    starter: code`
      class Money:
          def __init__(self, cents, currency):
              self.cents = cents
              self.currency = currency
    `,
    solution: code`
      from dataclasses import dataclass


      @dataclass(frozen=True)
      class Money:
          cents: int
          currency: str

          def _same_currency(self, other):
              if other.currency != self.currency:
                  raise ValueError(f'cannot combine {self.currency} with {other.currency}')

          def __add__(self, other):
              if not isinstance(other, Money):
                  return NotImplemented
              self._same_currency(other)
              return Money(self.cents + other.cents, self.currency)

          def __lt__(self, other):
              if not isinstance(other, Money):
                  return NotImplemented
              self._same_currency(other)
              return self.cents < other.cents

          def __str__(self):
              sign = '-' if self.cents < 0 else ''
              units, cents = divmod(abs(self.cents), 100)
              return f'{sign}{units}.{cents:02d} {self.currency}'
    `,
    cases: [
      { call: "Money(150, 'EUR') + Money(275, 'EUR') == Money(425, 'EUR')", expect: 'True', example: true },
      { call: "str(Money(1205, 'EUR'))", expect: "'12.05 EUR'", example: true },
      { call: "str(Money(-5, 'USD'))", expect: "'-0.05 USD'" },
      { call: "len({Money(100, 'EUR'), Money(100, 'EUR'), Money(100, 'USD')})", expect: '2' },
      { call: "Money(100, 'EUR') == Money(100, 'USD')", expect: 'False' },
      { call: "raises(lambda: Money(1, 'EUR') + Money(1, 'USD'), ValueError)", expect: 'True' },
      { call: "raises(lambda: setattr(Money(1, 'EUR'), 'cents', 2), AttributeError)", expect: 'True' },
      { call: "sorted([Money(300, 'EUR'), Money(100, 'EUR'), Money(200, 'EUR')])[0].cents", expect: '100' },
      { call: "raises(lambda: Money(1, 'EUR') + 1, TypeError)", expect: 'True' },
      { call: "raises(lambda: Money(1, 'EUR') < Money(2, 'USD'), ValueError)", expect: 'True' },
      { call: "Money(1, 'EUR') + Money(2, 'EUR') == Money(3, 'EUR')", expect: 'True' },
      { call: "hash(Money(7, 'EUR')) == hash(Money(7, 'EUR'))", expect: 'True' },
      { call: "str(Money(-1999, 'USD'))", expect: "'-19.99 USD'" },
      { call: "str(Money(0, 'EUR'))", expect: "'0.00 EUR'" },
    ],
    hints: [
      '`@dataclass(frozen=True)` generates `__init__`, `__eq__` and `__hash__` from the fields and blocks assignment.',
      'In `__add__`, return `NotImplemented` (do not raise it) for a foreign type. Python then raises the `TypeError` itself.',
      'For the text form, split the absolute value with `divmod(abs(cents), 100)` and add the sign separately. `-5 // 100` is `-1` in Python.',
    ],
    explanation:
      'A class that defines `__eq__` without `__hash__` becomes unhashable, and a mutable object used as a dict key gets lost when it changes. A frozen dataclass gives equality, a matching hash and immutability together. Its `FrozenInstanceError` is a subclass of `AttributeError`.\n\nReturning `NotImplemented` lets Python try the reflected operation on the other operand and raise `TypeError` when nobody handles it. Raising on mixed currencies instead of comparing is the point of the type: it turns a silent business error into a loud one. Keeping integer minor units avoids binary floating point entirely; note that some currencies have zero or three decimal places, so the `100` belongs to the currency, not to the class.',
    references: [
      { title: 'Python: dataclasses', url: `${PY}/library/dataclasses.html`, kind: 'official' },
      { title: 'Python data model: object.__hash__', url: `${PY}/reference/datamodel.html#object.__hash__`, kind: 'official' },
    ],
    estimatedMinutes: 15,
    review: REVIEW,
    negatives: [
      {
        mistake: 'not frozen: fields can be assigned',
        code: code`
          from dataclasses import dataclass


          @dataclass
          class Money:
              cents: int
              currency: str

              def __hash__(self):
                  return hash((self.cents, self.currency))

              def __add__(self, other):
                  if not isinstance(other, Money):
                      return NotImplemented
                  if other.currency != self.currency:
                      raise ValueError('currency')
                  return Money(self.cents + other.cents, self.currency)

              def __lt__(self, other):
                  if other.currency != self.currency:
                      raise ValueError('currency')
                  return self.cents < other.cents

              def __str__(self):
                  sign = '-' if self.cents < 0 else ''
                  units, cents = divmod(abs(self.cents), 100)
                  return f'{sign}{units}.{cents:02d} {self.currency}'
        `,
      },
      {
        mistake: 'compares and adds amounts of different currencies without error',
        code: code`
          from dataclasses import dataclass


          @dataclass(frozen=True)
          class Money:
              cents: int
              currency: str

              def __add__(self, other):
                  if not isinstance(other, Money):
                      return NotImplemented
                  return Money(self.cents + other.cents, self.currency)

              def __lt__(self, other):
                  return self.cents < other.cents

              def __str__(self):
                  sign = '-' if self.cents < 0 else ''
                  units, cents = divmod(abs(self.cents), 100)
                  return f'{sign}{units}.{cents:02d} {self.currency}'
        `,
      },
      {
        mistake: 'ordering ignores the currency check (only addition checks)',
        code: code`
          from dataclasses import dataclass


          @dataclass(frozen=True)
          class Money:
              cents: int
              currency: str

              def __add__(self, other):
                  if not isinstance(other, Money):
                      return NotImplemented
                  if other.currency != self.currency:
                      raise ValueError('currency')
                  return Money(self.cents + other.cents, self.currency)

              def __lt__(self, other):
                  return self.cents < other.cents

              def __str__(self):
                  sign = '-' if self.cents < 0 else ''
                  units, cents = divmod(abs(self.cents), 100)
                  return f'{sign}{units}.{cents:02d} {self.currency}'
        `,
      },
      {
        mistake: 'formats negative amounts with floor division, giving -1.95',
        code: code`
          from dataclasses import dataclass


          @dataclass(frozen=True)
          class Money:
              cents: int
              currency: str

              def __add__(self, other):
                  if not isinstance(other, Money):
                      return NotImplemented
                  if other.currency != self.currency:
                      raise ValueError('currency')
                  return Money(self.cents + other.cents, self.currency)

              def __lt__(self, other):
                  if other.currency != self.currency:
                      raise ValueError('currency')
                  return self.cents < other.cents

              def __str__(self):
                  return f'{self.cents // 100}.{self.cents % 100:02d} {self.currency}'
        `,
      },
      {
        mistake: 'equality and hash use the cents only, so currencies collide',
        code: code`
          class Money:
              def __init__(self, cents, currency):
                  object.__setattr__(self, 'cents', cents)
                  object.__setattr__(self, 'currency', currency)

              def __setattr__(self, name, value):
                  raise AttributeError(name)

              def __eq__(self, other):
                  return isinstance(other, Money) and self.cents == other.cents

              def __hash__(self):
                  return hash(self.cents)

              def __add__(self, other):
                  if not isinstance(other, Money):
                      return NotImplemented
                  if other.currency != self.currency:
                      raise ValueError('currency')
                  return Money(self.cents + other.cents, self.currency)

              def __lt__(self, other):
                  if other.currency != self.currency:
                      raise ValueError('currency')
                  return self.cents < other.cents

              def __str__(self):
                  sign = '-' if self.cents < 0 else ''
                  units, cents = divmod(abs(self.cents), 100)
                  return f'{sign}{units}.{cents:02d} {self.currency}'
        `,
      },
    ],
  },
  {
    id: 'exercise-py-transaction-context',
    kind: 'python',
    module: 'python',
    subtopic: 'functions-protocols',
    tags: ['context-managers', 'transactions', 'exceptions'],
    difficulty: 'intermediate',
    title: 'A transaction context manager that commits or rolls back',
    prompt:
      'Write `transaction(conn)` for use in a `with` statement:\n\n- on entry it calls `conn.begin()`, and the `with ... as` target is the connection;\n- when the block ends normally it calls `conn.commit()`;\n- when the block raises, it calls `conn.rollback()` and the **same exception propagates** to the caller.\n\nIn the examples, `use(statements, fail_at=None)` runs the statements inside your context manager on a fake connection, raising `KeyError` before statement number `fail_at`. It returns `(outcome, log of calls on the connection)`.',
    starter: code`
      from contextlib import contextmanager


      @contextmanager
      def transaction(conn):
          yield conn
    `,
    solution: code`
      from contextlib import contextmanager


      @contextmanager
      def transaction(conn):
          conn.begin()
          try:
              yield conn
          except BaseException:
              conn.rollback()
              raise
          else:
              conn.commit()
    `,
    testSetup: code`
      class FakeConnection:
          def __init__(self):
              self.log = []

          def begin(self):
              self.log.append('begin')

          def execute(self, sql):
              self.log.append(sql)

          def commit(self):
              self.log.append('commit')

          def rollback(self):
              self.log.append('rollback')


      def use(statements, fail_at=None):
          conn = FakeConnection()
          outcome = 'ok'
          try:
              with transaction(conn) as tx:
                  for i, statement in enumerate(statements):
                      if i == fail_at:
                          raise KeyError('bad row')
                      tx.execute(statement)
          except KeyError:
              outcome = 'KeyError'
          return (outcome, conn.log)
    `,
    cases: [
      { call: "use(['insert a', 'insert b'])", expect: "('ok', ['begin', 'insert a', 'insert b', 'commit'])", example: true },
      { call: "use(['insert a', 'insert b'], fail_at=1)", expect: "('KeyError', ['begin', 'insert a', 'rollback'])", example: true },
      { call: 'use([])', expect: "('ok', ['begin', 'commit'])" },
      { call: "use(['insert a'], fail_at=0)", expect: "('KeyError', ['begin', 'rollback'])" },
      { call: '(lambda conn: (lambda cm: (cm.__enter__() is conn, cm.__exit__(KeyboardInterrupt, KeyboardInterrupt(), None), conn.log))(transaction(conn)))(FakeConnection())', expect: "(True, False, ['begin', 'rollback'])" },
      { call: "use(['a', 'b', 'c'], fail_at=2)", expect: "('KeyError', ['begin', 'a', 'b', 'rollback'])" },
    ],
    hints: [
      'With `@contextmanager`, the code before `yield` is the entry, and an exception raised in the `with` block is re-raised **at the `yield`**.',
      'Wrap the `yield` in `try` / `except` / `else`: roll back and re-raise in `except`, commit in `else`.',
      'Use a bare `raise`. If the generator catches the exception and simply returns, the `with` statement swallows it.',
    ],
    explanation:
      'A generator-based context manager is suspended at `yield` while the block runs; the block\'s exception is thrown into the generator at that point. `try / except / else` separates the two endings. Committing in `finally` would commit after a failure, which is the bug this exercise is about.\n\nCatching `BaseException` matters: `KeyboardInterrupt` and `asyncio.CancelledError` are not subclasses of `Exception`, and a cancelled request must not leave a transaction open. The class-based form does the same in `__exit__`, where returning a true value suppresses the exception. Real libraries add one more rule: if `rollback` itself fails, the original exception is the one worth reporting.',
    references: [
      { title: 'Python: contextlib.contextmanager', url: `${PY}/library/contextlib.html#contextlib.contextmanager`, kind: 'official' },
      { title: 'Python data model: With Statement Context Managers', url: `${PY}/reference/datamodel.html#with-statement-context-managers`, kind: 'official' },
    ],
    estimatedMinutes: 10,
    review: REVIEW,
    negatives: [
      {
        mistake: 'commits in a finally block, so a failed transaction is also committed',
        code: code`
          from contextlib import contextmanager


          @contextmanager
          def transaction(conn):
              conn.begin()
              try:
                  yield conn
              except BaseException:
                  conn.rollback()
                  raise
              finally:
                  conn.commit()
        `,
      },
      {
        mistake: 'rolls back but swallows the exception',
        code: code`
          from contextlib import contextmanager


          @contextmanager
          def transaction(conn):
              conn.begin()
              try:
                  yield conn
              except BaseException:
                  conn.rollback()
              else:
                  conn.commit()
        `,
      },
      {
        mistake: 'only rolls back on Exception, so KeyboardInterrupt leaves the transaction open',
        code: code`
          from contextlib import contextmanager


          @contextmanager
          def transaction(conn):
              conn.begin()
              try:
                  yield conn
              except Exception:
                  conn.rollback()
                  raise
              else:
                  conn.commit()
        `,
      },
      {
        mistake: 'never calls begin',
        code: code`
          from contextlib import contextmanager


          @contextmanager
          def transaction(conn):
              try:
                  yield conn
              except BaseException:
                  conn.rollback()
                  raise
              else:
                  conn.commit()
        `,
      },
      {
        mistake: 'replaces the original exception with a new one',
        code: code`
          from contextlib import contextmanager


          @contextmanager
          def transaction(conn):
              conn.begin()
              try:
                  yield conn
              except BaseException:
                  conn.rollback()
                  raise RuntimeError('transaction failed')
              else:
                  conn.commit()
        `,
      },
    ],
  },
  {
    id: 'exercise-py-interest-half-even',
    kind: 'python',
    module: 'financial',
    subtopic: 'interest-accrual',
    tags: ['interest', 'rounding', 'half-even', 'integer-arithmetic'],
    difficulty: 'advanced',
    title: 'Simple interest rounded half-even, in integer arithmetic',
    prompt:
      'Write `simple_interest_cents(principal_cents, rate_bps, days)`.\n\n- The interest is `principal × rate × days / 365` (actual/365), where the annual rate is given in basis points: `365` means 3.65% a year.\n- Return whole cents, rounding the exact result **half to even**: a result ending in exactly half a cent goes to the nearest even cent.\n- All inputs are non-negative integers. Do not use `float`.',
    starter: code`
      def simple_interest_cents(principal_cents, rate_bps, days):
          raise NotImplementedError
    `,
    solution: code`
      def simple_interest_cents(principal_cents, rate_bps, days):
          numerator = principal_cents * rate_bps * days
          denominator = 10_000 * 365
          cents, remainder = divmod(numerator, denominator)
          if 2 * remainder > denominator or (2 * remainder == denominator and cents % 2 == 1):
              cents += 1
          return cents
    `,
    cases: [
      { call: 'simple_interest_cents(100_000, 365, 5)', expect: '50', example: true },
      { call: 'simple_interest_cents(100, 365, 50)', expect: '0', example: true },
      { call: 'simple_interest_cents(300, 365, 50)', expect: '2', example: true },
      { call: 'simple_interest_cents(500, 365, 50)', expect: '2' },
      { call: 'simple_interest_cents(700, 365, 50)', expect: '4' },
      { call: 'simple_interest_cents(10_000_000_000, 425, 31)', expect: '36095890' },
      { call: 'simple_interest_cents(0, 500, 30)', expect: '0' },
      { call: 'simple_interest_cents(100 * (10**16 + 3), 365, 50)', expect: '5000000000000002' },
      { call: 'simple_interest_cents(1100, 365, 50)', expect: '6' },
      { call: 'simple_interest_cents(100, 365, 1000)', expect: '10' },
      { call: 'simple_interest_cents(1_000_000, 0, 365)', expect: '0' },
    ],
    hints: [
      'Write the result as one exact fraction: `principal_cents * rate_bps * days` over `10_000 * 365`.',
      '`divmod` gives the whole cents and the remainder. Compare **twice the remainder** with the denominator to see whether the fraction is below, above or exactly one half.',
      'On an exact half, round up only when the whole part is odd.',
    ],
    explanation:
      'Keeping the computation as a single integer fraction means the tie test is exact: `2 * remainder == denominator` is true precisely when the result ends in half a cent. With binary floating point the same value can land a hair above or below the half: in CPython `round(700 * 0.0365 * 50 / 365)` returns 3, although the exact result is 3.5 and rounds half-even to 4.\n\nHalf-even ("banker\'s rounding") is used because rounding halves always upward adds a small bias that accumulates over millions of accruals. The `decimal` module expresses the same thing as `quantize(Decimal(1), rounding=ROUND_HALF_EVEN)`; in Java it is `BigDecimal.setScale(0, RoundingMode.HALF_EVEN)`. In a real accrual engine the day-count convention (actual/365, actual/360, 30/360) and the point at which rounding happens are part of the contract, not implementation details.',
    references: [
      { title: 'Python: decimal, rounding modes', url: `${PY}/library/decimal.html#rounding-modes`, kind: 'official' },
      { title: 'Python: divmod', url: `${PY}/library/functions.html#divmod`, kind: 'official' },
    ],
    estimatedMinutes: 12,
    review: REVIEW,
    negatives: [
      {
        mistake: 'float arithmetic with round(), which misjudges exact halves',
        code: code`
          def simple_interest_cents(principal_cents, rate_bps, days):
              return round(principal_cents * rate_bps / 10_000 * days / 365)
        `,
      },
      {
        mistake: 'rounds halves up',
        code: code`
          def simple_interest_cents(principal_cents, rate_bps, days):
              numerator = principal_cents * rate_bps * days
              denominator = 10_000 * 365
              return (2 * numerator + denominator) // (2 * denominator)
        `,
      },
      {
        mistake: 'truncates instead of rounding',
        code: code`
          def simple_interest_cents(principal_cents, rate_bps, days):
              return principal_cents * rate_bps * days // (10_000 * 365)
        `,
      },
      {
        mistake: 'rounds halves down',
        code: code`
          def simple_interest_cents(principal_cents, rate_bps, days):
              numerator = principal_cents * rate_bps * days
              denominator = 10_000 * 365
              cents, remainder = divmod(numerator, denominator)
              if 2 * remainder > denominator:
                  cents += 1
              return cents
        `,
      },
      {
        mistake: 'rounds each day separately and multiplies',
        code: code`
          def simple_interest_cents(principal_cents, rate_bps, days):
              daily = principal_cents * rate_bps
              denominator = 10_000 * 365
              cents, remainder = divmod(daily, denominator)
              if 2 * remainder > denominator or (2 * remainder == denominator and cents % 2 == 1):
                  cents += 1
              return cents * days
        `,
      },
    ],
  },
])
