import { code, defineQuestions } from '@/content/define'

export default [
  ...defineQuestions('python', 'functions-protocols', [
  {
    id: 'python-functions-040',
    tags: ['code-review', 'mutable-default-argument', 'identity-comparison', 'float-money'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: payment batch summary helper',
    prompt:
      'A pull request adds a helper that summarises a batch of settled payments (Python 3.11). It is called once per batch by a long-lived worker process, and every call must be independent of earlier calls. Each payment is a dict parsed from JSON, with `id`, `status` and `amount` as a decimal string such as `"19.99"`. The totals are reported to finance.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'python',
      code: code`
        import json
        import logging

        log = logging.getLogger(__name__)


        def load_batch(path):
            with open(path, encoding="utf-8") as fh:
                return [json.loads(line) for line in fh]


        def summarize_payments(payments, seen_ids=set(), currency="EUR"):
            total = 0.0
            skipped = 0
            for payment in payments:
                if payment["id"] in seen_ids:
                    skipped += 1
                    continue
                seen_ids.add(payment["id"])
                if payment["status"] is "settled":
                    total += float(payment["amount"])
            log.info("summarised %d payments, skipped %d", len(payments), skipped)
            return {"currency": currency, "total": round(total, 2), "skipped": skipped}


        def format_summary(summary):
            return f"{summary['total']:.2f} {summary['currency']} ({summary['skipped']} duplicates skipped)"
      `,
    },
    answer: [12, 20, 21],
    lineNotes: {
      '8': 'The `with` block closes the file, and the explicit `encoding` avoids depending on the platform default. This is correct.',
      '16': 'The membership test is right. The problem is where `seen_ids` comes from, in the function signature.',
      '22': 'Lazy `%d` style arguments are the recommended way to log, and the message contains counts only, no payment data.',
      '23': 'Returning a plain dict is fine. Its `total` is only as accurate as the arithmetic that produced it.',
    },
    explanation:
      'There are three defects.\n\n**1. Mutable default argument (line 12).** Default values are evaluated once, when `def` runs, and the same `set` object is shared by every call that does not pass `seen_ids`. In a long-lived worker the set grows forever (a memory leak), and a payment id seen in an earlier batch is skipped in later batches, which silently drops real payments. Fix: use `seen_ids=None` and create a new set inside the function.\n\n**2. `is` against a string literal (line 20).** `is` tests identity. A string parsed from JSON is a new object, so `payment["status"] is "settled"` is normally `False` and nothing is ever totalled; whether it works at all depends on interning, an implementation detail. CPython also emits `SyntaxWarning: "is" with a literal`. Fix: `==`.\n\n**3. Money as `float` (line 21).** Decimal strings such as `"19.99"` have no exact binary representation, so the running total accumulates error and `round(total, 2)` can be off by a cent, which finance will not reconcile. Fix: use `decimal.Decimal` and quantise once.\n\nCorrected code:\n\n```python\nfrom decimal import Decimal, ROUND_HALF_EVEN\n\ndef summarize_payments(payments, seen_ids=None, currency="EUR"):\n    seen_ids = set() if seen_ids is None else seen_ids\n    total = Decimal("0")\n    skipped = 0\n    for payment in payments:\n        if payment["id"] in seen_ids:\n            skipped += 1\n            continue\n        seen_ids.add(payment["id"])\n        if payment["status"] == "settled":\n            total += Decimal(payment["amount"])\n    return {"currency": currency, "total": total.quantize(Decimal("0.01"), ROUND_HALF_EVEN), "skipped": skipped}\n```',
    productionImplications:
      'Mutable defaults are a classic source of state that leaks between requests or jobs, found only after a worker has been running for a while. Keep a linter rule for it (for example Ruff B006). Identity comparison with literals works by accident in a REPL and fails on real data. Money in `float` produces small discrepancies that are very expensive to investigate later; use `Decimal` or integer minor units from the point of parsing.',
    misconceptions: [
      {
        claim: 'A default `set()` is created fresh on each call.',
        correction:
          'The default expression is evaluated once at function definition. All calls share the same object unless they pass their own.',
      },
      {
        claim: '`is` and `==` are interchangeable for short strings.',
        correction:
          '`is` compares identity. Equal strings are only sometimes the same object, depending on interning, so `==` is the only correct operator for value comparison.',
      },
    ],
    modelAnswer:
      'Three defects. `seen_ids=set()` is a mutable default shared across calls, so in a long-lived worker it leaks memory and drops payments that were seen in earlier batches; the fix is `None` and a fresh set. `is "settled"` compares identity, so with JSON-parsed strings it is false and nothing is summed; it must be `==`. And the amounts are summed as floats, which is not exact for money; I would use `Decimal` and quantise once. The file loading and logging are fine.',
    followUps: [
      {
        prompt: 'When is a mutable default argument intentional, and how would you make that intent explicit?',
        difficulty: 'advanced',
        keyPoints: [
          'It can act as a memo cache or counter shared across calls, but it is hidden global state',
          'Make it explicit with a module-level or `functools.lru_cache`-decorated function, or a class attribute',
          'Document it and keep it out of the public signature, for example by a keyword-only private parameter',
        ],
      },
    ],
    prerequisites: ['Python function definition semantics', 'Decimal'],
    versions: [{ tech: 'Python', range: '3.11 to 3.14' }],
    references: [
      {
        title: 'Python FAQ: Why are default values shared between objects?',
        url: 'https://docs.python.org/3/faq/programming.html#why-are-default-values-shared-between-objects',
        kind: 'official',
      },
      {
        title: 'Python docs: decimal',
        url: 'https://docs.python.org/3/library/decimal.html',
        kind: 'official',
      },
      {
        title: 'Python docs: Comparisons (identity)',
        url: 'https://docs.python.org/3/reference/expressions.html#is-not',
        kind: 'official',
      },
    ],
    estimatedSeconds: 200,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
  ...defineQuestions('python', 'runtime-concurrency', [
  {
    id: 'python-runtime-040',
    tags: ['code-review', 'asyncio', 'blocking-call', 'fire-and-forget-task', 'unbounded-retry'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: async profile fetcher with retries and audit',
    prompt:
      'A pull request adds an asyncio service function that fetches user profiles from an upstream HTTP API and records an audit event (Python 3.12, one event loop thread serving many concurrent requests). The upstream is slow at times, returns 5xx during deployments and 404 for unknown users. `audit_log.record` is an `async` method that writes to a database.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'python',
      code: code`
        import asyncio
        import logging

        import requests

        log = logging.getLogger(__name__)
        PROFILE_URL = "https://profiles.example.com/v1/users/{}"
        limit = asyncio.Semaphore(20)


        async def fetch_profile(user_id: int) -> dict:
            async with limit:
                response = requests.get(PROFILE_URL.format(user_id), timeout=5)
                response.raise_for_status()
                return response.json()


        async def fetch_with_retry(user_id: int) -> dict:
            while True:
                try:
                    return await fetch_profile(user_id)
                except requests.RequestException:
                    log.warning("profile fetch failed for %s", user_id)
                    await asyncio.sleep(1)


        async def handle(user_id: int, audit_log) -> dict:
            profile = await fetch_with_retry(user_id)
            asyncio.create_task(audit_log.record(user_id, profile["plan"]))
            return profile


        async def handle_all(user_ids: list[int], audit_log) -> list[dict]:
            return await asyncio.gather(*(handle(uid, audit_log) for uid in user_ids))
      `,
    },
    answer: [13, 19, 29],
    lineNotes: {
      '8': 'A semaphore is the right tool to bound concurrent upstream calls. Creating it at module level is fine in Python 3.10 and later, where it no longer binds to a loop at construction.',
      '12': 'Using the semaphore as an async context manager guarantees release even when the body raises.',
      '22': 'The `except` is too broad, because it also catches the `HTTPError` that `raise_for_status` raises for a 404. That is part of the retry defect, which is keyed on the loop that never ends (line 19).',
      '24': 'Sleeping with `await asyncio.sleep` yields to the event loop, unlike `time.sleep`. The delay is acceptable; the problem is that the loop around it never ends.',
      '34': '`gather` runs the handlers concurrently and returns results in input order. The semaphore bounds the upstream calls, so this is acceptable.',
    },
    explanation:
      'There are three defects.\n\n**1. Blocking call in a coroutine (line 13).** `requests.get` is synchronous. Running it inside `async def` blocks the whole event loop thread for the duration of the call (up to the 5 s timeout), so every other coroutine, including health checks, stalls. The semaphore does not help: only one coroutine runs at a time. Fix: use an async client such as `httpx.AsyncClient` or `aiohttp`, or move the call to a worker thread with `await asyncio.to_thread(...)`.\n\n**2. Unbounded retry (line 19).** `while True` retries forever with a fixed delay. A 404 never succeeds, so that request never completes and keeps calling and logging forever; during an upstream outage every request retries in lockstep, once a second. Fix: limit the attempts, use exponential backoff with jitter, retry only on 5xx and connection errors, and stop on 4xx.\n\n**3. Fire-and-forget task without a reference (line 29).** The event loop keeps only a weak reference to tasks, so a task nobody holds can be garbage collected before it finishes, and its exception is never retrieved (only reported as "Task exception was never retrieved" at collection time). The audit write can silently vanish. Fix: keep a reference in a set and remove it with `add_done_callback`, or use `asyncio.TaskGroup` (3.11 and later), or simply `await` the write.\n\nCorrected code:\n\n```python\nasync def fetch_profile(client: httpx.AsyncClient, user_id: int) -> dict:\n    async with limit:\n        response = await client.get(PROFILE_URL.format(user_id), timeout=5)\n        response.raise_for_status()\n        return response.json()\n\nasync def fetch_with_retry(client, user_id: int, attempts: int = 3) -> dict:\n    for attempt in range(1, attempts + 1):\n        try:\n            return await fetch_profile(client, user_id)\n        except (httpx.TransportError, httpx.HTTPStatusError) as exc:\n            if attempt == attempts or _is_client_error(exc):\n                raise\n            await asyncio.sleep(random.uniform(0, 2 ** attempt))\n```',
    productionImplications:
      'A single blocking call in an event loop shows up as latency spikes across unrelated endpoints, and as failing liveness probes. Use asyncio debug mode (`PYTHONASYNCIODEBUG=1`) and slow-callback warnings to find it. Unbounded retries turn upstream outages into self-inflicted overload. Lost background tasks are invisible until data is missing: always hold a reference and log failures of background work.',
    misconceptions: [
      {
        claim: 'Adding `async` to a function makes its blocking calls non-blocking.',
        correction:
          '`async def` only allows `await`. A synchronous call inside it still blocks the event loop thread until it returns.',
      },
      {
        claim: '`asyncio.create_task(coro())` runs the coroutine to completion regardless of references.',
        correction:
          'The loop holds only a weak reference to the task. Without a strong reference elsewhere it can be collected mid-flight, as the asyncio documentation warns.',
      },
    ],
    modelAnswer:
      'Three defects. `requests.get` is blocking, so inside a coroutine it freezes the entire event loop; I would use an async HTTP client or `asyncio.to_thread`. The `while True` retry has no attempt limit or backoff and retries permanent failures such as 404, so requests hang forever and outages amplify; I would bound attempts, add jittered backoff and retry only on 5xx and transport errors. And `create_task` without keeping a reference can be garbage collected before the audit write completes and loses its exception; I would hold the task, use a `TaskGroup`, or await it.',
    followUps: [
      {
        prompt: 'The audit write must not delay the response but must not be lost either. What design would you use?',
        difficulty: 'expert',
        keyPoints: [
          'A durable queue or transactional outbox, not an in-process task: a crash or deploy loses in-flight tasks',
          'If in-process is acceptable, keep tasks in a set, log failures in a done callback, and drain it on shutdown',
          'Bound the number of pending audit tasks so a slow database cannot grow memory without limit',
        ],
      },
    ],
    prerequisites: ['asyncio event loop', 'Task lifecycle', 'Retry and backoff'],
    versions: [{ tech: 'Python', range: '3.11 to 3.14', note: '`asyncio.TaskGroup` since 3.11; `Semaphore` no longer binds a loop at construction since 3.10' }],
    references: [
      {
        title: 'Python docs: asyncio.create_task (keep a reference)',
        url: 'https://docs.python.org/3/library/asyncio-task.html#asyncio.create_task',
        kind: 'official',
      },
      {
        title: 'Python docs: Developing with asyncio, Running blocking code',
        url: 'https://docs.python.org/3/library/asyncio-dev.html#running-blocking-code',
        kind: 'official',
      },
      {
        title: 'Python docs: asyncio.to_thread',
        url: 'https://docs.python.org/3/library/asyncio-task.html#asyncio.to_thread',
        kind: 'official',
      },
    ],
    estimatedSeconds: 270,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
  ...defineQuestions('python', 'web-data', [
  {
    id: 'python-web-040',
    tags: ['code-review', 'sql-injection', 'connection-leak', 'pii-in-logs', 'fastapi', 'psycopg'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: order search endpoint on FastAPI and PostgreSQL',
    prompt:
      'A pull request adds an order search endpoint (Python 3.12, FastAPI, Pydantic v2, psycopg 3 with `psycopg_pool`). `customer_email` and `status` come from the request body. Clients are unauthenticated mobile apps that can send arbitrary strings. The pool has a maximum of 10 connections and a 30 second wait timeout.\n\nSelect every line that contains a defect that must be fixed before merge.',
    snippet: {
      language: 'python',
      code: code`
        import logging

        from fastapi import FastAPI, HTTPException
        from psycopg_pool import ConnectionPool
        from pydantic import BaseModel

        app = FastAPI()
        log = logging.getLogger("orders")
        pool = ConnectionPool("postgresql://app@db.example.com/shop", min_size=2, max_size=10)


        class OrderSearch(BaseModel):
            customer_email: str
            status: str = "open"


        @app.post("/orders/search")
        def search_orders(search: OrderSearch):
            log.info("order search: %s", search.model_dump())
            conn = pool.getconn()
            rows = conn.execute(
                f"SELECT id, total_cents FROM orders WHERE customer_email = '{search.customer_email}' AND status = '{search.status}'"
            ).fetchall()
            pool.putconn(conn)
            return [{"id": r[0], "total_cents": r[1]} for r in rows]


        @app.get("/orders/{order_id}")
        def get_order(order_id: int):
            with pool.connection() as conn:
                row = conn.execute(
                    "SELECT id, total_cents FROM orders WHERE id = %s", (order_id,)
                ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="order not found")
            return {"id": row[0], "total_cents": row[1]}
      `,
    },
    answer: [19, 22, 24],
    lineNotes: {
      '9': 'A module-level pool with explicit bounds is the standard setup for psycopg 3. Creating one connection per request would be the problem, not this.',
      '18': 'A plain `def` handler runs in FastAPI\'s thread pool, which is correct for blocking psycopg calls. An `async def` with this synchronous code would block the event loop.',
      '30': 'The context manager returns the connection to the pool and commits or rolls back, even when an exception is raised. This is the pattern the first endpoint should follow.',
      '32': 'Passing values as a separate parameter tuple lets the driver bind them. `order_id` is also validated as an `int` by FastAPI.',
    },
    explanation:
      'There are three defects.\n\n**1. Personal data in the log (line 19).** `model_dump()` includes `customer_email`, so every search writes an identifier of a real person to the logs, which are retained and read widely. Fix: log only non-identifying fields, such as the status and a request id.\n\n**2. SQL injection (line 22).** Both values are interpolated into the SQL text with an f-string. A client can send `customer_email = "x\' OR \'1\'=\'1"` and read every order, or use `UNION` to read other tables. Fix: placeholders and a parameter tuple, as the second endpoint already does.\n\n**3. Connection not returned on failure (line 24).** `putconn` is reached only if `execute` succeeds. Any exception, including the syntax errors that injection attempts produce, leaves the connection checked out. After 10 failures the pool is empty and every later request waits 30 seconds for a connection and then fails with `PoolTimeout`, which is a full outage caused by a few bad requests. Fix: `with pool.connection() as conn:`.\n\nCorrected code:\n\n```python\n@app.post("/orders/search")\ndef search_orders(search: OrderSearch):\n    log.info("order search: status=%s", search.status)\n    with pool.connection() as conn:\n        rows = conn.execute(\n            "SELECT id, total_cents FROM orders WHERE customer_email = %s AND status = %s",\n            (search.customer_email, search.status),\n        ).fetchall()\n    return [{"id": r[0], "total_cents": r[1]} for r in rows]\n```',
    productionImplications:
      'Connection leaks show up as a pool that fills slowly and then collapses, usually after a burst of errors, and often get blamed on the database. Alert on pool wait time and `PoolTimeout`. SQL built from request data is exploitable from the first release, whatever the framework. Treat logs as a data store with its own retention and access rules, and do not write identifiers into them.',
    misconceptions: [
      {
        claim: 'Pydantic validation makes the string safe to put into SQL.',
        correction:
          'Pydantic checks types and shapes. A `str` field accepts any characters, including quotes, so the value must still be bound as a parameter.',
      },
      {
        claim: 'Connections are returned to the pool when the function ends.',
        correction:
          'Only the context manager (or an explicit `putconn`) returns them. A connection taken with `getconn` stays checked out if the function raises first.',
      },
    ],
    modelAnswer:
      'Three defects. The log line dumps the request model, including the customer email, so personal data ends up in the logs. The query is built with an f-string from client input, which is SQL injection; it needs placeholders and a parameter tuple. And `putconn` is not in a `finally`, so any exception leaks the connection and a few failing requests exhaust the pool of ten; I would use `with pool.connection()`, like the second endpoint does.',
    followUps: [
      {
        prompt: 'The pool is exhausted and requests fail with `PoolTimeout`. How do you find out whether it is a leak or real load?',
        difficulty: 'advanced',
        keyPoints: [
          'Check pool statistics: size, available connections, waiting requests and wait time (`pool.get_stats()`)',
          'Check `pg_stat_activity` for connections idle in transaction from this application',
          'A leak shows connections that never return while traffic is low; load shows them returning and queueing',
        ],
      },
    ],
    prerequisites: ['Parameterised queries', 'Connection pooling', 'Logging hygiene'],
    versions: [{ tech: 'Python', range: '3.11 to 3.14' }, { tech: 'psycopg', range: '3.x' }],
    references: [
      {
        title: 'psycopg 3 docs: Passing parameters to SQL queries',
        url: 'https://www.psycopg.org/psycopg3/docs/basic/params.html',
        kind: 'official',
      },
      {
        title: 'psycopg 3 docs: Connection pools',
        url: 'https://www.psycopg.org/psycopg3/docs/advanced/pool.html',
        kind: 'official',
      },
      {
        title: 'OWASP Query Parameterization Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html',
        kind: 'article',
      },
    ],
    estimatedSeconds: 200,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
]
