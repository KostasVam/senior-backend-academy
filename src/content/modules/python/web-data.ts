import { code, defineQuestions } from '@/content/define'

export default defineQuestions('python', 'web-data', [
  {
    id: 'python-web-001',
    tags: ['fastapi', 'async-def', 'threadpool', 'blocking-io'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'A FastAPI endpoint that uses a synchronous database driver',
    prompt:
      'A FastAPI endpoint is declared `async def get_balance(account_id: str)` and calls `repo.fetch_balance(account_id)`, which uses a synchronous database driver and blocks for about 80 ms. Under load, the latency of **every** endpoint in the process rises together.\n\nThe driver cannot be replaced this quarter. Which change fixes the problem with the least effort?',
    options: [
      {
        id: 'plain-def',
        text: 'Declare the endpoint with plain `def`, so FastAPI runs it in a thread pool and awaits the result.',
        rationale:
          'Correct. FastAPI calls `async def` endpoints directly on the event loop, but runs plain `def` endpoints in an external thread pool. The blocking query then occupies a worker thread instead of the event loop.',
      },
      {
        id: 'add-await',
        text: 'Keep `async def` and write `await repo.fetch_balance(account_id)`.',
        rationale:
          'The synchronous call blocks and returns a plain value before `await` is applied, and awaiting a non-awaitable value raises `TypeError`. `await` only helps with objects that really suspend.',
      },
      {
        id: 'more-workers',
        text: 'Start Uvicorn with more `--workers` so that each event loop handles fewer requests.',
        rationale:
          'More processes reduce the damage but do not remove it: each process still freezes its whole event loop for 80 ms per query, and all requests in that process wait.',
      },
      {
        id: 'async-repo',
        text: 'Change `fetch_balance` to `async def` without touching its body, and await it from the endpoint.',
        rationale:
          'A coroutine that never awaits anything still runs its blocking driver call on the event loop thread. Adding the keyword changes the type of the function, not the behaviour of the call.',
      },
    ],
    answer: 'plain-def',
    explanation:
      'FastAPI treats the two kinds of path operation functions differently.\n\n- An **`async def`** endpoint is a coroutine and runs **on the event loop**. Any blocking call inside it stops the loop, so no other request in the process makes progress until it returns.\n- A plain **`def`** endpoint is run in an **external thread pool** and awaited, precisely so that blocking code does not stall the server. The same rule applies to dependencies declared with `def`.\n\nSo the smallest correct fix for a blocking library is to declare the endpoint with `def`. The alternatives inside `async def` are `await asyncio.to_thread(repo.fetch_balance, account_id)` (or Starlette\'s `run_in_threadpool`), or moving to an async driver.\n\nThe thread pool is not unlimited: FastAPI uses AnyIO\'s worker threads, whose default limiter allows 40 at a time. With 80 ms queries, one process can serve roughly 40 ÷ 0.08 = 500 such requests per second before requests queue for a thread, and the database connection pool must be sized consistently with that.',
    productionImplications:
      'Mixing styles is where teams get hurt: an `async def` endpoint that calls a synchronous HTTP client, ORM session or file API passes every test and then stalls the whole worker under production load, with health checks timing out together with real traffic. A simple review rule helps: `async def` only when every I/O call in it is awaited; otherwise `def`. Watch event-loop lag and thread pool saturation as separate metrics, and keep the thread count, the database pool size and the database\'s connection limit consistent.',
    misconceptions: [
      {
        claim: '`async def` endpoints are always faster in FastAPI.',
        correction: 'They are better only when the code inside awaits non-blocking I/O. With blocking calls they stall the event loop, and plain `def` is the correct choice.',
      },
      {
        claim: 'Putting `await` in front of a call makes it non-blocking.',
        correction: 'Only awaitables can be awaited, and only those that really suspend free the loop. A synchronous call blocks before `await` is even evaluated.',
      },
    ],
    modelAnswer:
      'I would declare the endpoint with plain def. FastAPI runs async def endpoints on the event loop, so the 80 millisecond blocking query freezes every request in the process. Plain def endpoints run in a thread pool and are awaited, so the loop stays free. Adding await to a synchronous call does not work, and marking the repository async without changing its body does not either. Longer term I would move to an async driver, and meanwhile I would keep an eye on the thread pool limit, which is forty threads by default, and size the connection pool to match.',
    followUps: [
      {
        prompt: 'An `async def` endpoint does mostly async work but needs one call into a blocking library. What do you do?',
        difficulty: 'intermediate',
        keyPoints: [
          'Keep `async def` and offload only the blocking call with `await asyncio.to_thread(...)` or `run_in_threadpool`',
          'The offloaded call shares a limited thread pool, so its concurrency is bounded',
          'If the call is CPU-bound pure Python, a thread keeps the loop responsive but adds no throughput because of the GIL',
        ],
      },
      {
        prompt: 'The service has 60 concurrent plain-`def` requests per process and a SQLAlchemy pool of `pool_size=5, max_overflow=10`. What do you expect, and what would you change?',
        difficulty: 'advanced',
        keyPoints: [
          'Up to 40 requests run in threads at once and the rest queue for a thread',
          'Only 15 can hold a database connection; the others wait up to `pool_timeout` (30 s by default) and then fail',
          'Size the pool to the real concurrency, or limit concurrency deliberately, and keep the total across processes under the database limit',
          'Short transactions and a statement timeout reduce how long each request holds a connection',
        ],
      },
    ],
    prerequisites: ['Event loop basics', 'Blocking versus non-blocking I/O'],
    versions: [{ tech: 'FastAPI', range: 'current releases', note: 'The thread pool comes from Starlette and AnyIO; AnyIO\'s default limiter allows 40 worker threads.' }],
    references: [
      { title: 'FastAPI: Concurrency and async / await', url: 'https://fastapi.tiangolo.com/async/', kind: 'official' },
      { title: 'AnyIO: Working with threads', url: 'https://anyio.readthedocs.io/en/stable/threads.html', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'python-web-002',
    tags: ['alembic', 'expand-contract', 'zero-downtime', 'migrations'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Renaming a column without downtime using Alembic',
    prompt:
      'A FastAPI service backed by PostgreSQL is deployed with rolling updates, so old and new versions of the application run side by side for several minutes during each release. You must rename `customers.email` to `customers.contact_email` without downtime or lost writes.\n\nOrder the steps.',
    items: [
      { id: 'add-column', text: 'Release an Alembic migration that adds the nullable column `contact_email`.' },
      { id: 'dual-write', text: 'Deploy an application version that writes both columns and still reads `email`.' },
      { id: 'backfill', text: 'Copy `email` into `contact_email` for existing rows, in batches.' },
      { id: 'read-new', text: 'Deploy an application version that reads `contact_email` and still writes both columns.' },
      { id: 'stop-old', text: 'Deploy an application version that no longer reads or writes `email`.' },
      { id: 'drop-column', text: 'Release an Alembic migration that drops `email`.' },
    ],
    order: ['add-column', 'dual-write', 'backfill', 'read-new', 'stop-old', 'drop-column'],
    explanation:
      'This is the **expand and contract** pattern. Each step must be compatible with every application version that can still be running at that moment.\n\n1. **Add the column.** Adding a nullable column without a volatile default is a metadata-only change in PostgreSQL, and old code simply ignores it.\n2. **Dual write.** From now on every new or updated row gets both columns. This must happen *before* the backfill, otherwise rows written between the backfill and the dual-write release would be missed.\n3. **Backfill** existing rows in batches, to avoid long locks and a huge transaction.\n4. **Read the new column.** Safe only now, because every row has a value. Keep writing both, because instances of the previous version, which read `email`, still run during this rollout.\n5. **Stop using the old column** once no running version reads it.\n6. **Drop the column** once no running version writes it; dropping earlier makes the old version\'s inserts fail.\n\nAlembic will not produce this plan by itself. Its autogenerate feature detects a renamed column as a drop plus an add, which would delete the data; the documentation says autogenerated migrations must always be reviewed and corrected by hand.',
    productionImplications:
      'A single `ALTER TABLE ... RENAME COLUMN` is instant in the database but breaks every running instance of the old version the moment it commits, which during a rolling deploy means errors for minutes. The expand and contract sequence costs several releases, so schedule it deliberately and track which phase each table is in. Add the `NOT NULL` constraint, if needed, after the backfill, using a `CHECK ... NOT VALID` constraint validated separately to avoid a long exclusive lock on large tables.',
    misconceptions: [
      {
        claim: 'Alembic autogenerate detects column renames.',
        correction: 'It sees a dropped column and a new column. Applied as generated, the migration deletes the data in the old column.',
      },
      {
        claim: 'A rename is safe because it is a fast metadata change.',
        correction: 'Speed is not the issue. Old application instances still use the old name and fail as soon as the rename commits.',
      },
    ],
    modelAnswer:
      'I use expand and contract. First a migration adds the new nullable column. Then I deploy a version that writes both columns but still reads the old one. Then I backfill existing rows in batches. Only after that do I deploy a version that reads the new column, still writing both because old instances are running during the rollout. Next a version stops touching the old column, and finally a migration drops it. The dual write has to come before the backfill so that no row is missed, and I never trust autogenerate for this, because it turns a rename into a drop and an add.',
    followUps: [
      {
        prompt: 'Why not have the Alembic migration itself run the backfill with a single `UPDATE customers SET contact_email = email`?',
        difficulty: 'intermediate',
        keyPoints: [
          'One large UPDATE locks every row it touches and creates a long transaction and a lot of WAL at once',
          'Migrations usually run during the deploy, so a slow migration blocks or times out the release',
          'Batching outside the schema migration lets the backfill be throttled, resumed and monitored',
        ],
      },
      {
        prompt: 'How would you make sure the dual-write phase never lets the two columns drift apart?',
        difficulty: 'advanced',
        keyPoints: [
          'Write both columns in the same statement inside the same transaction',
          'Run a reconciliation query that counts rows where the columns differ before switching reads',
          'Alternatively use a database trigger during the transition, accepting the extra hidden logic',
          'Make the switch of reads reversible until the reconciliation is clean',
        ],
      },
    ],
    prerequisites: ['Rolling deployments', 'Schema migrations'],
    versions: [{ tech: 'PostgreSQL', range: '11+', note: 'Adding a column with a non-volatile default no longer rewrites the table.' }],
    references: [
      { title: 'Alembic: Auto generating migrations (what autogenerate can and cannot detect)', url: 'https://alembic.sqlalchemy.org/en/latest/autogenerate.html', kind: 'official' },
      { title: 'PostgreSQL 17: ALTER TABLE', url: 'https://www.postgresql.org/docs/17/sql-altertable.html', kind: 'official' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'python-web-003',
    tags: ['sqlalchemy', 'n-plus-one', 'eager-loading', 'orm'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A daily order report that issues a thousand queries',
    prompt:
      'For a day with 500 orders, the SQL log of this SQLAlchemy 2.0 report shows one `SELECT` against `orders`, followed, for almost every order, by one `SELECT` against `customers` and one against `order_lines`. The mapped relationships `Order.customer` and `Order.lines` use the default lazy loading, and other code paths depend on that mapping, so it must not change.\n\nSelect the **one line** that should change to fix the report.',
    snippet: {
      language: 'python',
      code: code`
        from sqlalchemy import select
        from sqlalchemy.orm import Session


        def daily_report(session: Session, since) -> list[dict]:
            stmt = select(Order).where(Order.created_at >= since).order_by(Order.id)
            orders = session.scalars(stmt).all()
            report = []
            for order in orders:
                report.append(
                    {
                        "order": order.id,
                        "customer": order.customer.name,
                        "lines": len(order.lines),
                    }
                )
            return report
      `,
    },
    answer: [6],
    lineNotes: {
      '7': 'Fetching all orders at once is fine. The extra queries are triggered later, when unloaded relationships are touched.',
      '9': 'The loop itself issues no SQL. Removing it would remove the report, not the problem.',
      '13': 'This is where the per-order `customers` query fires, but the attribute access is legitimate. The fix is to load the relationship in advance.',
      '14': 'This is where the per-order `order_lines` query fires. As with line 13, the symptom appears here but the cause is how the orders were queried.',
    },
    explanation:
      'This is the **N+1 query problem**. With default lazy loading, the first access to `order.customer` or `order.lines` on each object emits its own `SELECT`. 500 orders give 1 + 2 × 500 statements, each with a network round trip.\n\nThe fix is to request eager loading **for this query only**, on line 6:\n\n```python\nstmt = (\n    select(Order)\n    .where(Order.created_at >= since)\n    .order_by(Order.id)\n    .options(joinedload(Order.customer), selectinload(Order.lines))\n)\n```\n\n- `joinedload` suits a many-to-one such as `customer`: one LEFT OUTER JOIN adds the customer columns to each order row.\n- `selectinload` suits a collection such as `lines`: one extra `SELECT ... WHERE order_id IN (...)` for all orders, without multiplying the order rows. Joined eager loading of a collection in 2.0 also requires calling `.unique()` on the result.\n\nThe report now needs 2 statements instead of about 1,000, and the mapping stays as other code expects.\n\nWhy "almost every order" and not every one: a lazy many-to-one load first checks the session\'s identity map, so a customer already loaded by an earlier order is reused without SQL.',
    productionImplications:
      'N+1 queries look harmless in development with ten rows and dominate latency in production, where each round trip costs a millisecond or more and the count scales with data. They also hold a database connection for the whole loop. Detect them in tests by counting statements (an event listener on `before_cursor_execute`, or asserting query counts), and consider `raiseload("*")` in performance-sensitive queries so that any unplanned lazy load fails loudly instead of degrading silently. In async code the issue is sharper: an implicit lazy load is not allowed at all with `AsyncSession`.',
    misconceptions: [
      {
        claim: 'Fetching with `.all()` loads related objects as well.',
        correction: 'It loads the selected entities. Relationships with lazy loading are fetched on first access, one query per object.',
      },
      {
        claim: 'The fix for N+1 is to change the relationship to `lazy="joined"` in the model.',
        correction: 'That changes every query that loads the class, often loading data nobody needs. Per-query loader options target only the code path that needs the data.',
      },
    ],
    modelAnswer:
      'The line to change is the select statement. The loop touches order.customer and order.lines, and with lazy loading each first access is a separate query, so five hundred orders become a thousand and one statements. I add loader options to that query only: joinedload for the many-to-one customer and selectinload for the lines collection. That gives two queries and leaves the mapping alone. I would also add a test that counts statements for this report, so the problem cannot come back unnoticed.',
    followUps: [
      {
        prompt: 'Why is `selectinload` usually preferred over `joinedload` for a one-to-many collection?',
        difficulty: 'intermediate',
        keyPoints: [
          'A join repeats every order row once per line, inflating the result set and network transfer',
          'In 2.0 joined eager loading of a collection requires `.unique()` to de-duplicate the parent rows',
          'selectinload issues one extra query with an IN list of parent keys and keeps the parent result unchanged',
          'For very large parent sets the IN list is batched automatically',
        ],
      },
      {
        prompt: 'The same report is moved to `AsyncSession` without the loader options. What happens, and why?',
        difficulty: 'advanced',
        keyPoints: [
          'Touching `order.customer` would need implicit I/O, which is not possible under asyncio',
          'SQLAlchemy raises an error (typically `MissingGreenlet`) instead of loading',
          'Fix with eager loader options, or explicitly with `await order.awaitable_attrs.lines` via the `AsyncAttrs` mixin',
        ],
      },
    ],
    prerequisites: ['ORM relationships', 'SQL joins'],
    versions: [{ tech: 'SQLAlchemy', range: '2.0+', note: '2.0-style `select()` with `Session.scalars`; joined eager loading of collections requires `Result.unique()`.' }],
    references: [
      { title: 'SQLAlchemy 2.0: Relationship loading techniques', url: 'https://docs.sqlalchemy.org/en/20/orm/queryguide/relationships.html', kind: 'official' },
    ],
    hints: ['Where are the extra queries triggered, and where could they have been avoided?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'python-web-004',
    tags: ['sqlalchemy', 'asyncio', 'async-session', 'lazy-loading'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Using SQLAlchemy\'s AsyncSession correctly',
    prompt: 'A FastAPI service uses SQLAlchemy 2.0 with `create_async_engine` and the asyncpg driver. Select **all** statements that are correct.',
    options: [
      {
        id: 'share',
        text: 'One `AsyncSession` can safely be shared by coroutines started with `asyncio.gather()`, because they all run on the same event loop thread.',
        rationale:
          'Incorrect. The documentation states that a single `AsyncSession` is not safe for use in multiple concurrent tasks. Running on one thread does not help: the tasks interleave at every `await`, in the middle of the session\'s unit of work. Use one session per task.',
      },
      {
        id: 'lazy',
        text: 'Reading a relationship that has not been loaded, such as `order.lines`, raises an error instead of quietly emitting a `SELECT`.',
        rationale:
          'Correct. A lazy load would need implicit I/O, which cannot happen under asyncio. SQLAlchemy raises (typically `MissingGreenlet`); relationships must be loaded eagerly or explicitly.',
      },
      {
        id: 'expire',
        text: '`async_sessionmaker(engine, expire_on_commit=False)` is the usual configuration, because reading an expired attribute after `commit()` would otherwise need implicit I/O, which asyncio does not allow.',
        rationale:
          'Correct. After a commit, expired attributes are reloaded on access, which is implicit I/O. The documentation recommends `expire_on_commit=False` with asyncio.',
      },
      {
        id: 'threads',
        text: '`AsyncSession` runs the synchronous ORM in a thread pool executor, so every awaited database call occupies a worker thread until the query returns.',
        rationale:
          'Incorrect. The ORM runs inside a greenlet, and blocking points are turned into awaits on the asyncio driver. The documentation states that no thread executor is involved.',
      },
      {
        id: 'awaitable-attrs',
        text: 'With the `AsyncAttrs` mixin, `await order.awaitable_attrs.lines` loads a lazy relationship explicitly.',
        rationale:
          'Correct. `AsyncAttrs` (SQLAlchemy 2.0.13+) exposes every attribute as an awaitable, which makes the load an explicit `await` point.',
      },
      {
        id: 'psycopg2',
        text: '`create_async_engine` also works with a blocking driver such as psycopg2, because SQLAlchemy adapts blocking drivers to asyncio.',
        rationale:
          'Incorrect. The asyncio extension requires a driver with native asyncio support, such as asyncpg, psycopg 3 in async mode or aiosqlite. A synchronous driver is rejected.',
      },
    ],
    answer: ['lazy', 'expire', 'awaitable-attrs'],
    explanation:
      'SQLAlchemy\'s asyncio support wraps the familiar synchronous ORM. Internally the ORM runs in a **greenlet**; whenever it would block on the database, control passes to an `await` on the asyncio driver. No threads are involved, which is why the driver must be natively asynchronous.\n\nThe consequence is that **every database access must be an explicit `await`**. Anything that would trigger I/O implicitly fails:\n\n- lazy loading a relationship on attribute access;\n- refreshing expired attributes after `commit()`, which is why `expire_on_commit=False` is the standard setting;\n- deferred column loads.\n\nThe tools for loading related data are eager loader options in the query (`selectinload`, `joinedload`), `await session.refresh(obj, ["lines"])`, or `await obj.awaitable_attrs.lines` with the `AsyncAttrs` mixin.\n\nAn `AsyncSession` is a stateful unit of work, just like `Session`, and it is not safe to use from several concurrent tasks. In FastAPI the usual pattern is a dependency that yields one session per request from an `async_sessionmaker`; concurrent sub-tasks inside a request each need their own session.',
    productionImplications:
      'Teams moving an existing ORM model to async usually hit the lazy-loading errors first, in code paths that tests did not cover, so migrate with `raiseload` or explicit loader options and good integration tests. Sharing a session between concurrent tasks causes intermittent, hard-to-reproduce errors such as "another operation is in progress" from the driver or corrupted session state. Remember that async does not reduce the number of database connections needed: each concurrent transaction still holds one connection, so pool sizing is the same exercise as for synchronous code.',
    misconceptions: [
      {
        claim: 'Async SQLAlchemy is the synchronous ORM running in background threads.',
        correction: 'It runs the ORM in greenlets on the event loop thread and needs an asyncio driver. There is no thread executor.',
      },
      {
        claim: 'Code that uses lazy loading with `Session` works unchanged with `AsyncSession`.',
        correction: 'Implicit I/O is not possible under asyncio, so lazy loads and post-commit refreshes must become eager loading or explicit awaits.',
      },
    ],
    modelAnswer:
      'The correct ones are that lazy loads fail instead of querying, that expire on commit is normally turned off, and that AsyncAttrs gives an explicit awaitable for a relationship. Async SQLAlchemy runs the ORM inside a greenlet and turns blocking points into awaits on an asyncio driver, so there are no threads, a blocking driver like psycopg2 cannot be used, and any implicit I/O is an error. And a session is still a stateful unit of work, so I use one per request or per task, never one shared across gather.',
    followUps: [
      {
        prompt: 'A request handler wants to run three independent queries concurrently with `asyncio.gather`. How do you structure the sessions, and is it worth it?',
        difficulty: 'advanced',
        keyPoints: [
          'Each task needs its own `AsyncSession` from the sessionmaker, hence its own connection and transaction',
          'The three queries then do not share a transaction or a consistent snapshot',
          'The request uses three pool connections at once, which multiplies pool pressure under load',
          'Often a single combined query or sequential queries on one session are simpler and fast enough',
        ],
      },
      {
        prompt: 'When would you deliberately keep a synchronous SQLAlchemy stack in a FastAPI service instead of moving to async?',
        difficulty: 'expert',
        keyPoints: [
          'When the workload is dominated by database time and the connection limit, not by concurrent waiting on many slow I/O sources',
          'Plain `def` endpoints in the thread pool handle moderate concurrency well and keep lazy loading and existing code',
          'Async pays off with many concurrent slow external calls or streaming connections',
          'Migration cost and the risk of implicit I/O errors must be weighed against measured gains',
        ],
      },
    ],
    prerequisites: ['SQLAlchemy Session and unit of work', 'asyncio basics', 'Relationship loading'],
    versions: [
      { tech: 'SQLAlchemy', range: '2.0+', note: '`async_sessionmaker` is new in 2.0; `AsyncAttrs` was added in 2.0.13.' },
    ],
    references: [
      { title: 'SQLAlchemy 2.0: Asynchronous I/O (asyncio)', url: 'https://docs.sqlalchemy.org/en/20/orm/extensions/asyncio.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '3bb0424b69268f5a', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against SQLAlchemy 2.0 asyncio documentation (expire_on_commit, AsyncAttrs, greenlet bridge).' },
  },
  {
    id: 'python-web-005',
    tags: ['flask', 'fastapi', 'sqlalchemy', 'alembic'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Building blocks of Python web and data frameworks',
    prompt: 'Match each building block to what it does. Two descriptions match nothing.',
    left: [
      { id: 'flask-g', text: 'Flask `g`' },
      { id: 'depends', text: 'FastAPI `Depends(get_session)`' },
      { id: 'pydantic-body', text: 'A Pydantic model as a FastAPI body parameter' },
      { id: 'session', text: 'SQLAlchemy `Session`' },
      { id: 'autogenerate', text: '`alembic revision --autogenerate`' },
      { id: 'upgrade', text: '`alembic upgrade head`' },
    ],
    right: [
      { id: 'r-g', text: 'A namespace for storing data during one application context, which Flask pushes for each request' },
      { id: 'r-depends', text: 'A callable the framework resolves for each request and injects; with `yield` it can also run teardown code' },
      { id: 'r-validate', text: 'Parses and validates the JSON body; invalid input is rejected with status 422 before the function runs' },
      { id: 'r-uow', text: 'A unit of work with an identity map that tracks changes to objects and flushes them in a transaction' },
      { id: 'r-autogen', text: 'Compares model metadata with the current database schema and drafts a migration script for review' },
      { id: 'r-upgrade', text: 'Applies every pending migration in revision order up to the newest revision' },
      { id: 'r-shared-conn', text: 'One process-wide database connection shared by all threads to avoid pooling overhead' },
      { id: 'r-rename', text: 'Detects renamed columns and writes data-preserving `RENAME COLUMN` operations automatically' },
    ],
    pairs: {
      'flask-g': 'r-g',
      depends: 'r-depends',
      'pydantic-body': 'r-validate',
      session: 'r-uow',
      autogenerate: 'r-autogen',
      upgrade: 'r-upgrade',
    },
    explanation:
      '- **Flask `g`** lives on the application context. Flask pushes an application context with every request, so `g` is the conventional place for per-request resources such as a database connection opened on first use and closed in a teardown function. It is not shared between requests.\n- **FastAPI `Depends`** declares a dependency. FastAPI calls it for each request (caching the result within the request) and passes the value in. A dependency written as a generator with `yield` runs code before and after, which is how a session is opened and closed per request.\n- **A Pydantic model parameter** makes FastAPI read the request body as JSON, validate and convert it, and answer **422 Unprocessable Entity** with details when validation fails. The endpoint only ever sees valid data.\n- **SQLAlchemy `Session`** is the ORM\'s unit of work. It keeps an identity map (one object per database row per session), records changes, and flushes them as SQL inside a transaction.\n- **`alembic revision --autogenerate`** diffs the models\' `MetaData` against the live database and writes a *candidate* migration. Alembic\'s documentation says it must always be reviewed.\n- **`alembic upgrade head`** runs all migrations not yet applied, following the revision chain, and records the current revision in the `alembic_version` table.\n\nThe two distractors describe real mistakes. A single connection shared by threads is unsafe; drivers and SQLAlchemy sessions are not designed for concurrent use. And autogenerate does **not** detect renames: it emits a drop and an add.',
    productionImplications:
      'Each of these has a typical production failure. Storing per-request data in module globals instead of `g` or a dependency leaks it across requests and threads. Sessions created without a guaranteed close (a dependency without `try`/`finally` around `yield`, for example) leak connections until the pool is exhausted. Autogenerated migrations applied without review drop columns that were renamed. And running `alembic upgrade head` from every application instance at start-up makes several instances race to migrate; run migrations once, as a separate deployment step.',
    misconceptions: [
      {
        claim: 'Flask `g` is a global that persists across requests.',
        correction: 'It belongs to the application context, which lasts for one request in normal operation. Data that must persist belongs in a cache or database.',
      },
      {
        claim: 'Autogenerated Alembic migrations are ready to apply.',
        correction: 'They are drafts. Renames appear as drop and add, and some changes are not detected at all, so review every script.',
      },
    ],
    modelAnswer:
      'Flask g is per-request storage on the application context. FastAPI Depends injects something resolved per request, and with yield it can clean up afterwards, which is how I manage sessions. A Pydantic body parameter validates the JSON and returns 422 before my code runs. The SQLAlchemy Session is the unit of work with an identity map. Alembic autogenerate drafts a migration by comparing models with the database, and I always review it because renames come out as drop and add. Alembic upgrade head applies the pending migrations in order.',
    followUps: [
      {
        prompt: 'Write, in words, a FastAPI dependency that provides one SQLAlchemy session per request and always releases it. What goes before and after the `yield`?',
        difficulty: 'intermediate',
        keyPoints: [
          'Create the session from a sessionmaker before the `yield` and yield it to the endpoint',
          'Wrap the `yield` in `try`/`finally` and close the session in `finally`, so the connection returns to the pool even on errors',
          'Decide where the commit happens: explicitly in the endpoint or service, or in the dependency after a successful `yield`',
          'Roll back on exceptions so a failed request does not leave a transaction open',
        ],
      },
      {
        prompt: 'Two instances of a service start at the same time and both run `alembic upgrade head` on start-up. What can go wrong, and what do you do instead?',
        difficulty: 'advanced',
        keyPoints: [
          'Both may try to apply the same migration; one fails or, for non-transactional DDL, leaves a partial state',
          'Long migrations delay start-up and fail health checks, so the orchestrator restarts instances mid-migration',
          'Run migrations once per release as a separate job or pipeline step before the new version rolls out',
          'If start-up migration is unavoidable, serialise it with a database advisory lock',
        ],
      },
    ],
    prerequisites: ['HTTP request lifecycle', 'ORM basics', 'Schema migrations'],
    versions: [
      { tech: 'Flask', range: '2.x and 3.x' },
      { tech: 'SQLAlchemy', range: '2.0+' },
    ],
    references: [
      { title: 'Flask: The application context', url: 'https://flask.palletsprojects.com/en/stable/appcontext/', kind: 'official' },
      { title: 'FastAPI: Dependencies with yield', url: 'https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/', kind: 'official' },
      { title: 'FastAPI: Handling errors (request validation)', url: 'https://fastapi.tiangolo.com/tutorial/handling-errors/', kind: 'official' },
      { title: 'SQLAlchemy 2.0: Session basics', url: 'https://docs.sqlalchemy.org/en/20/orm/session_basics.html', kind: 'official' },
      { title: 'Alembic: Auto generating migrations', url: 'https://alembic.sqlalchemy.org/en/latest/autogenerate.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'python-web-006',
    tags: ['connection-pooling', 'sqlalchemy', 'gunicorn', 'postgresql', 'pgbouncer'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Database connection errors in a Flask service at peak traffic',
    prompt:
      'A Flask and SQLAlchemy service runs on 6 Kubernetes pods. Each pod runs Gunicorn with 8 worker processes and 4 threads per worker (`gthread`). The engine uses the default `QueuePool` (`pool_size=5`, `max_overflow=10`) and is created at import time; Gunicorn runs with `--preload`. PostgreSQL has `max_connections = 200`.\n\nAt traffic peaks and during deploys you see:\n\n- in PostgreSQL logs: `FATAL: sorry, too many clients already`;\n- in a few workers: `QueuePool limit of size 5 overflow 10 reached, connection timed out, timeout 30.00`;\n- right after each deploy, a burst of SSL and protocol errors from the driver.\n\nA team proposes rewriting the service in FastAPI with async SQLAlchemy "because async needs fewer connections". Diagnose what is going on and describe your plan.',
    rubric: [
      { id: 'arithmetic', text: 'Computes the potential connection count: 6 × 8 = 48 pools of up to 15 connections, 720 in total, against a limit of 200', weight: 3, level: 'must' },
      { id: 'per-process', text: 'Explains that each worker process has its own engine and pool, so pool settings multiply by the number of processes and pods', weight: 3, level: 'must' },
      { id: 'leak', text: 'Notices that a worker with 4 threads should never need more than 4 connections, so hitting 15 points to connections not returned (sessions not closed, connections held outside requests)', weight: 3, level: 'senior' },
      { id: 'fork', text: 'Explains the post-deploy errors: with `--preload` the engine is created before fork, so workers can inherit and share sockets; fix by creating the engine after fork or `engine.dispose(close=False)` in each worker', weight: 3, level: 'senior' },
      { id: 'sizing', text: 'Right-sizes the pools (for example `pool_size=4, max_overflow=0`) and keeps headroom for rolling deploys, migrations and administration', weight: 2, level: 'senior' },
      { id: 'async-myth', text: 'Rejects the rewrite as a fix: connections are held per concurrent transaction, and async allows more concurrency, which can increase connection demand', weight: 2, level: 'senior' },
      { id: 'pooler', text: 'Proposes a server-side pooler such as PgBouncer in transaction mode and names its constraints (session state, SET, advisory locks, prepared statements configuration)', weight: 2, level: 'staff' },
      { id: 'observability', text: 'Adds measurements: checked-out connections per process, pool wait time, `pg_stat_activity` by state, transaction duration, and alerts before the limit', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Raises max_connections to several thousand without considering PostgreSQL memory and process overhead',
      'Accepts the async rewrite as the solution to connection exhaustion',
      'Switches every worker to NullPool without measuring the cost of connecting per request',
      'Ignores the shared-socket problem caused by creating the engine before fork',
    ],
    explanation:
      'The rubric lists signals of a strong answer, not the only acceptable plan.\n\n**Count first.** SQLAlchemy pools live in the process. 6 pods × 8 workers = 48 processes, each allowed up to 5 + 10 = 15 connections: 720 possible connections against 200. During a rolling deploy, old and new pods overlap, and the number grows further. "Too many clients" is the predictable result.\n\n**The pool timeout is a separate clue.** A worker has 4 threads. If every request uses one session and closes it, a worker never needs more than 4 connections. Reaching the limit of 15 means connections are not being returned: sessions created outside the request scope and never closed, `scoped_session` without `remove()` at teardown, generators or background threads holding connections, or long transactions left open. Find and fix that before tuning anything.\n\n**The post-deploy errors come from fork.** With `--preload`, the application, and therefore the engine, is created in the Gunicorn master and inherited by forked workers. If the master opened a connection (a start-up query, a health check), several processes now use the same socket, and their traffic interleaves, giving SSL and protocol errors. SQLAlchemy\'s documentation recommends calling `engine.dispose(close=False)` in each child (for example in Gunicorn\'s `post_fork` hook), or creating the engine only after fork.\n\n**Size deliberately.** With 4 threads per worker, `pool_size=4, max_overflow=0` gives 48 × 4 = 192, still too close to 200 once deploys, migrations and administrators are counted. Options: fewer processes with more threads, fewer pods at the same throughput, or a server-side pooler.\n\n**PgBouncer in transaction mode** multiplexes many client connections over a few server connections, because most application connections are idle most of the time. Its constraints: session state does not survive between transactions (`SET`, `LISTEN`, session advisory locks, `WITH HOLD` cursors, SQL-level `PREPARE`), and protocol-level prepared statements work only when `max_prepared_statements` is configured.\n\n**Why the rewrite does not help.** A connection is needed for each transaction in progress, whatever the concurrency model. Async lets one process run *more* requests at once, which can raise connection demand. It might be worthwhile for other reasons, but not for this incident.',
    productionImplications:
      'Connection exhaustion is one of the most common causes of whole-service outages for Python web stacks, because every layer (pods, processes, threads, pool, overflow) multiplies the number, and the multiplication is rarely written down. Keep a connection budget per service in the runbook, include deploy surge, and alert on `pg_stat_activity` counts and on pool wait time per process. Short transactions, a `statement_timeout` and an `idle_in_transaction_session_timeout` reduce how long each connection is held, which is often a cheaper fix than more connections.',
    misconceptions: [
      {
        claim: 'Async database code needs fewer database connections.',
        correction: 'Each transaction in progress still needs its own connection. Async reduces threads and memory per waiting request, not connections per concurrent transaction.',
      },
      {
        claim: '`pool_size` limits the connections of the whole service.',
        correction: 'It applies per engine, and each worker process has its own engine. The service total is processes × (pool_size + max_overflow).',
      },
    ],
    modelAnswer:
      'First the arithmetic: six pods times eight workers is forty-eight processes, each with its own pool of up to fifteen connections, so up to seven hundred and twenty connections against a limit of two hundred, and more during a rolling deploy. That explains too many clients.\n\nThe QueuePool timeout tells me something else. A worker with four threads should never need more than four connections, so reaching fifteen means connections are leaking: sessions not closed at request teardown or held by background work. I would find that first, by logging checked-out connections per process.\n\nThe SSL errors after deploys come from preload: the engine is created in the Gunicorn master and inherited by the forked workers, so they can share a socket. I would call engine dispose with close set to false in a post-fork hook, or create the engine after fork.\n\nThen I size the pools to four with no overflow, which is still close to two hundred, so I would add PgBouncer in transaction mode, checking that we do not rely on session state such as SET or advisory locks.\n\nAnd I would push back on the rewrite: every concurrent transaction still needs a connection, and async allows more concurrency, so it could make this worse.',
    followUps: [
      {
        prompt: 'How would you calculate how many database connections the service really needs at peak?',
        difficulty: 'advanced',
        keyPoints: [
          'Little\'s law: connections in use ≈ transaction throughput × average time a connection is held',
          'Measure hold time, not query time: it includes application work done while a transaction is open',
          'Example: 1,500 transactions per second held 20 ms on average need about 30 connections in use, plus headroom for variance',
          'Reducing hold time (short transactions, no remote calls inside a transaction) reduces the need proportionally',
        ],
        modelAnswer:
          'I would use Little\'s law: the number of connections in use is the transaction rate times the average time a connection is held. The hold time is what matters, not the query time, because it includes any application work done while the transaction is open, and remote calls inside a transaction are the classic way to inflate it. For example, fifteen hundred transactions a second at twenty milliseconds each is about thirty connections in use on average. I add headroom for bursts and measure the real distribution, and often the cheapest improvement is shortening transactions rather than adding connections.',
      },
      {
        prompt: 'After introducing PgBouncer in transaction mode, a background job that uses `pg_advisory_lock` to ensure only one instance runs starts running twice. Explain why and how to fix it.',
        difficulty: 'expert',
        keyPoints: [
          'A session-level advisory lock belongs to the server connection, not to the client',
          'In transaction mode, the client gets a different server connection for each transaction, so the lock is taken on one connection and the next transactions run elsewhere; unlocking may hit the wrong connection',
          'Another client may be handed the server connection that holds the lock, or the lock is released unexpectedly',
          'Fix with transaction-level advisory locks (`pg_advisory_xact_lock`) held inside one transaction, a direct connection that bypasses the pooler for such jobs, or a lock table or lease',
        ],
        modelAnswer:
          'A session-level advisory lock is held by the PostgreSQL backend connection, not by my application. In transaction mode PgBouncer gives my client a possibly different server connection for every transaction, so I may take the lock on one backend, run my work on another, and try to unlock on a third. Meanwhile the backend that still holds the lock can be handed to some other client. So the lock no longer protects anything. I would either use a transaction-level advisory lock held for the duration of one transaction, route that job through a direct connection or a session-mode pool, or replace it with a lease row with an expiry, which is easier to reason about anyway.',
      },
    ],
    prerequisites: ['Connection pooling', 'Process and thread models of WSGI servers', 'fork semantics'],
    versions: [
      { tech: 'SQLAlchemy', range: '1.4.33+', note: '`Engine.dispose(close=False)` is available from 1.4.33 and is the recommended way to reset the pool in a forked child.' },
      { tech: 'PostgreSQL', range: '17 (checked)', note: 'Each connection is served by its own backend process (section 50.2), and max_connections sizes shared resources, so the connection limit is a memory and CPU budget.' },
    ],
    references: [
      { title: 'SQLAlchemy 2.0: Connection pooling, using pools with multiprocessing or os.fork()', url: 'https://docs.sqlalchemy.org/en/20/core/pooling.html#using-connection-pools-with-multiprocessing-or-os-fork', kind: 'official', locator: 'QueuePool defaults (pool_size 5, max_overflow 10, timeout 30); dispose(close=False), added in 1.4.33' },
      { title: 'PgBouncer: Features (SQL feature map for pooling modes)', url: 'https://www.pgbouncer.org/features.html', kind: 'official', locator: 'SQL feature map: transaction pooling rows for SET/RESET, LISTEN, WITH HOLD CURSOR, PREPARE/DEALLOCATE and session-level advisory locks; max_prepared_statements footnote' },
      { title: 'PostgreSQL 17: Connections and authentication (max_connections)', url: 'https://www.postgresql.org/docs/17/runtime-config-connection.html', kind: 'official', locator: 'max_connections; superuser_reserved_connections' },
      { title: 'Gunicorn settings: preload_app, post_fork, threads', url: 'https://gunicorn.org/reference/settings/', kind: 'official', locator: 'preload_app (load application code before the workers are forked); post_fork server hook; threads' },
      { title: 'PostgreSQL 17: Explicit locking, advisory locks', url: 'https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS', kind: 'official', locator: 'Section 13.3.5: session-level and transaction-level advisory locks' },
      { title: 'SQLAlchemy 2.0: Session basics', url: 'https://docs.sqlalchemy.org/en/20/orm/session_basics.html', kind: 'official', locator: 'Session per request; thread and concurrency safety' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions'], limitations: 'Pooling, fork, Gunicorn, PgBouncer and PostgreSQL 17 statements read in documentation; arithmetic checked. PostgreSQL 16 and 18 and PgBouncer version differences were not read. Diagnosis order and sizing advice were read for balance.', fingerprint: '8d1ef273e6c40b45' },
  },
])
