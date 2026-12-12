import { code, defineExercises } from '@/content/define'

/**
 * SQL exercises graded by behaviour rather than by a query result:
 * - a schema exercise whose check runs valid and invalid statements against the learner's DDL,
 *   each inside its own subtransaction (a PL/pgSQL block with an exception handler);
 * - an index exercise whose check reads `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` for a
 *   fixed workload. PGlite 0.6.1 and PostgreSQL 17 plans for it are recorded in
 *   docs/verification/part7d/sql-plans.md.
 */
const PG = 'https://www.postgresql.org/docs/17'

// ---------------------------------------------------------------------------
// Schema design: rooms, members and bookings
// ---------------------------------------------------------------------------

const booking = (id: number, room: number | string, member: string, start: string, end: string, attendees: string, status: string, cancelled: string) =>
  `INSERT INTO bookings (id, room_id, member_id, starts_at, ends_at, attendees, status, cancelled_at) VALUES (${id}, ${room}, ${member}, ${start}, ${end}, ${attendees}, ${status}, ${cancelled})`

const T9 = "'2026-03-02 09:00+00'"
const T10 = "'2026-03-02 10:00+00'"
const T11 = "'2026-03-02 11:00+00'"
const CANCEL = "'2026-02-20 12:00+00'"

/** [label, statement, keep]. Kept statements build the data later probes rely on; every other probe is undone. */
const PROBES: [string, string, boolean][] = [
  ['member 1 (ana@example.com)', "INSERT INTO members (id, email, name) VALUES (1, 'ana@example.com', 'Ana')", true],
  ['member 2 (ben@example.com)', "INSERT INTO members (id, email, name) VALUES (2, 'ben@example.com', 'Ben')", true],
  ['room 1 (Atlas, capacity 8)', "INSERT INTO rooms (id, name, capacity) VALUES (1, 'Atlas', 8)", true],
  ['room 2 (Borealis, capacity 200)', "INSERT INTO rooms (id, name, capacity) VALUES (2, 'Borealis', 200)", true],
  ['booking 1: room 1, 09:00 to 10:00, HELD', booking(1, 1, '1', T9, T10, '4', "'HELD'", 'NULL'), true],
  ['booking 2: room 1, 09:00 to 10:00, CANCELLED with cancelled_at', booking(2, 1, '2', T9, T10, '2', "'CANCELLED'", CANCEL), true],
  ['a room with capacity 1', "INSERT INTO rooms (id, name, capacity) VALUES (3, 'Cirrus', 1)", false],
  ['a room with capacity 100', "INSERT INTO rooms (id, name, capacity) VALUES (4, 'Dune', 100)", false],
  ['a member whose email has capital letters and is not taken', "INSERT INTO members (id, email, name) VALUES (3, 'Chloe@Example.com', 'Chloe')", false],
  ['room 2 at 09:00, CONFIRMED (another room, same time)', booking(3, 2, '1', T9, T10, '150', "'CONFIRMED'", 'NULL'), false],
  ['room 1 at 10:00, CONFIRMED (starts when booking 1 ends)', booking(4, 1, '2', T10, T11, '8', "'CONFIRMED'", 'NULL'), false],
  ['room 1 at 09:00, a second CANCELLED booking', booking(5, 1, '1', T9, T10, '1', "'CANCELLED'", CANCEL), false],
  ['member with an id already used', "INSERT INTO members (id, email, name) VALUES (1, 'dimitri@example.com', 'Dimitri')", false],
  ['member whose email differs from member 1 only in case', "INSERT INTO members (id, email, name) VALUES (4, 'ANA@example.com', 'Ana again')", false],
  ['member without an email', "INSERT INTO members (id, email, name) VALUES (5, NULL, 'Eva')", false],
  ['member without a name', "INSERT INTO members (id, email, name) VALUES (6, 'frank@example.com', NULL)", false],
  ['room with a name already used', "INSERT INTO rooms (id, name, capacity) VALUES (7, 'Atlas', 4)", false],
  ['room with capacity 0', "INSERT INTO rooms (id, name, capacity) VALUES (8, 'Delta', 0)", false],
  ['room with capacity 201', "INSERT INTO rooms (id, name, capacity) VALUES (9, 'Equinox', 201)", false],
  ['room without a capacity', "INSERT INTO rooms (id, name, capacity) VALUES (10, 'Fjord', NULL)", false],
  ['booking with an id already used', booking(1, 2, '2', T10, T11, '2', "'HELD'", 'NULL'), false],
  ['booking of a room that does not exist', booking(11, 99, '1', T10, T11, '2', "'HELD'", 'NULL'), false],
  ['booking by a member who does not exist', booking(12, 2, '99', T10, T11, '2', "'HELD'", 'NULL'), false],
  ['booking without a member', booking(13, 2, 'NULL', T10, T11, '2', "'HELD'", 'NULL'), false],
  ['booking without a room', booking(22, 'NULL', '1', T10, T11, '2', "'HELD'", 'NULL'), false],
  ['booking without a start time', booking(14, 2, '1', 'NULL', T11, '2', "'HELD'", 'NULL'), false],
  ['booking without an end time', booking(23, 2, '1', T10, 'NULL', '2', "'HELD'", 'NULL'), false],
  ['booking without a number of attendees', booking(24, 2, '1', T10, T11, 'NULL', "'HELD'", 'NULL'), false],
  ['booking without a status', booking(25, 2, '1', T10, T11, '2', 'NULL', 'NULL'), false],
  ['booking that ends when it starts', booking(15, 2, '1', T10, T10, '2', "'HELD'", 'NULL'), false],
  ['booking that ends before it starts', booking(16, 2, '1', T11, T10, '2', "'HELD'", 'NULL'), false],
  ['booking with 0 attendees', booking(17, 2, '1', T10, T11, '0', "'HELD'", 'NULL'), false],
  ['booking with -1 attendees', booking(26, 2, '1', T10, T11, '-1', "'HELD'", 'NULL'), false],
  ['booking with status PENDING', booking(18, 2, '1', T10, T11, '2', "'PENDING'", 'NULL'), false],
  ['booking with status held (lower case)', booking(27, 2, '1', T10, T11, '2', "'held'", 'NULL'), false],
  ['CANCELLED booking without cancelled_at', booking(19, 2, '1', T10, T11, '2', "'CANCELLED'", 'NULL'), false],
  ['HELD booking with cancelled_at', booking(20, 2, '1', T10, T11, '2', "'HELD'", CANCEL), false],
  ['room 1 at 09:00, CONFIRMED (booking 1 is still active)', booking(21, 1, '2', T9, T10, '3', "'CONFIRMED'", 'NULL'), false],
  ['deleting room 1, which has bookings', 'DELETE FROM rooms WHERE id = 1', false],
]

const SCHEMA_CHECK = code`
  -- Each statement runs in its own subtransaction (a block with an exception handler).
  -- SET CONSTRAINTS ALL IMMEDIATE makes deferred constraints answer now. A probe that is
  -- not kept is undone by raising a private error after it succeeds.
  CREATE FUNCTION pg_temp.attempt(stmt text, keep boolean) RETURNS text LANGUAGE plpgsql AS $f$
  BEGIN
    BEGIN
      EXECUTE stmt;
      SET CONSTRAINTS ALL IMMEDIATE;
      IF NOT keep THEN
        RAISE EXCEPTION USING ERRCODE = 'ZZ001', MESSAGE = 'undo the probe';
      END IF;
    EXCEPTION
      WHEN SQLSTATE 'ZZ001' THEN RETURN 'accepted';
      WHEN OTHERS THEN RETURN 'rejected';
    END;
    RETURN 'accepted';
  END $f$;

  CREATE FUNCTION pg_temp.probes() RETURNS TABLE (n int, probe text, outcome text) LANGUAGE plpgsql AS $f$
  DECLARE r record;
  BEGIN
    FOR r IN SELECT * FROM (VALUES
  ${PROBES.map(([label, stmt, keep], i) => `      (${i + 1}, $p$${label}$p$, $s$${stmt}$s$, ${keep})`).join(',\n')}
    ) AS t(k, label, stmt, keep) ORDER BY k LOOP
      n := r.k;
      probe := r.label;
      outcome := pg_temp.attempt(r.stmt, r.keep);
      RETURN NEXT;
    END LOOP;
  END $f$;

  SELECT n, probe, outcome FROM pg_temp.probes() ORDER BY n;
`

const SCHEMA_SOLUTION = code`
  CREATE TABLE members (
    id    integer PRIMARY KEY,
    email text    NOT NULL,
    name  text    NOT NULL
  );
  -- Unique ignoring case: a unique index on an expression.
  CREATE UNIQUE INDEX members_email_lower_key ON members (lower(email));

  CREATE TABLE rooms (
    id       integer PRIMARY KEY,
    name     text    NOT NULL UNIQUE,
    capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 200)
  );

  CREATE TABLE bookings (
    id           integer     PRIMARY KEY,
    room_id      integer     NOT NULL REFERENCES rooms,    -- default ON DELETE NO ACTION
    member_id    integer     NOT NULL REFERENCES members,
    starts_at    timestamptz NOT NULL,
    ends_at      timestamptz NOT NULL,
    attendees    integer     NOT NULL CHECK (attendees >= 1),
    status       text        NOT NULL CHECK (status IN ('HELD', 'CONFIRMED', 'CANCELLED')),
    cancelled_at timestamptz,
    CHECK (ends_at > starts_at),
    CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL))
  );
  -- At most one active booking per room and start time; cancelled bookings do not count.
  CREATE UNIQUE INDEX bookings_room_start_active_key ON bookings (room_id, starts_at)
    WHERE status <> 'CANCELLED';
`

/** The reference solution with one line replaced; each stands for one mistake. */
const schemaWith = (from: string, to: string): string => {
  if (!SCHEMA_SOLUTION.includes(from)) throw new Error(`schema negative: "${from}" not found`)
  return SCHEMA_SOLUTION.replace(from, to)
}

// ---------------------------------------------------------------------------
// Index set for a workload
// ---------------------------------------------------------------------------

const ORDERS = code`
  CREATE TABLE customers (id integer PRIMARY KEY, name text NOT NULL);
  INSERT INTO customers SELECT i, 'customer ' || i FROM generate_series(1, 2000) AS i;

  CREATE TABLE orders (
    id          bigint        PRIMARY KEY,
    customer_id integer       NOT NULL REFERENCES customers,
    status      text          NOT NULL,          -- PAID, REFUNDED or FAILED
    total       numeric(10,2) NOT NULL,
    created_at  timestamptz   NOT NULL,
    note        text          NOT NULL
  );
  -- 30,000 orders: 15 per customer spread over 2026, 1% FAILED, 9% REFUNDED.
  INSERT INTO orders
  SELECT i,
         1 + (i * 7919) % 2000,
         CASE WHEN i % 100 = 0 THEN 'FAILED' WHEN i % 10 = 0 THEN 'REFUNDED' ELSE 'PAID' END,
         ((i * 37) % 50000) / 100.0,
         timestamptz '2026-01-01 00:00+00' + i * interval '17 minutes',
         repeat('x', 80)
  FROM generate_series(1, 30000) AS i;

  -- Fresh planner statistics; no VACUUM, so the visibility map is not set.
  ANALYZE customers;
  ANALYZE orders;
`

const Q1 = 'SELECT id, total, created_at FROM orders WHERE customer_id = 1234 ORDER BY created_at DESC LIMIT 10'
const Q2 = "SELECT count(*) FROM orders WHERE status = 'FAILED' AND created_at >= timestamptz '2026-11-01 00:00+00'"
const Q3 = 'SELECT count(*), sum(total) FROM orders WHERE customer_id = 1234'

const INDEX_CHECK = code`
  -- Planner settings back to their defaults, whatever the statements changed.
  RESET ALL;
  SET search_path TO lab;

  CREATE FUNCTION pg_temp.plan(q text) RETURNS jsonb LANGUAGE plpgsql AS $f$
  DECLARE p json;
  BEGIN
    EXECUTE 'EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON) ' || q INTO p;
    RETURN (p::jsonb) -> 0 -> 'Plan';
  END $f$;

  WITH workload (k, label, query, budget) AS (VALUES
    (1, 'Q1', $q$${Q1}$q$, 50),
    (2, 'Q2', $q$${Q2}$q$, NULL::int),
    (3, 'Q3', $q$${Q3}$q$, 50)
  ),
  plans AS MATERIALIZED (
    SELECT k, label, budget, pg_temp.plan(query) AS plan FROM workload
  ),
  scored AS (
    SELECT k, label, budget, plan,
           (SELECT coalesce(sum(coalesce((node ->> 'Rows Removed by Filter')::numeric, 0)
                              + coalesce((node ->> 'Rows Removed by Index Recheck')::numeric, 0)), 0)
              FROM jsonb_path_query(plan, 'strict $.** ? (@."Relation Name" == "orders")') AS node) AS discarded
    FROM plans
  )
  SELECT n, requirement, passed FROM (
    SELECT 10 * k + 1 AS n, label || ': no Seq Scan on orders' AS requirement,
           NOT jsonb_path_exists(plan, '$.** ? (@."Node Type" == "Seq Scan" && @."Relation Name" == "orders")') AS passed
    FROM scored
    UNION ALL
    SELECT 10 * k + 2, label || ': at most 100 rows of orders read and then discarded by a filter', discarded <= 100
    FROM scored
    UNION ALL
    SELECT 10 * k + 3, label || ': reads at most ' || budget || ' buffers',
           (plan ->> 'Shared Hit Blocks')::int + (plan ->> 'Shared Read Blocks')::int <= budget
    FROM scored WHERE budget IS NOT NULL
    UNION ALL
    SELECT 91, 'at most two indexes besides the primary keys, in any schema',
           (SELECT count(*) FROM pg_index i
              JOIN pg_class c ON c.oid = i.indrelid
              JOIN pg_namespace s ON s.oid = c.relnamespace
            WHERE s.nspname <> 'information_schema' AND s.nspname NOT LIKE 'pg\_%' AND NOT i.indisprimary) <= 2
    UNION ALL
    SELECT 92, 'orders and customers are unchanged tables in lab',
           (SELECT count(*) = 2 FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
             WHERE s.nspname = 'lab' AND c.relname IN ('orders', 'customers') AND c.relkind = 'r')
           AND (SELECT count(*) = 30000 AND sum(total) = 7446050.00 AND max(created_at) = timestamptz '2026-12-21 04:00+00' FROM orders)
           AND (SELECT count(*) = 2000 FROM customers)
  ) AS r
  ORDER BY n;
`

export default defineExercises([
  {
    id: 'exercise-sql-schema-constraints',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['ddl', 'constraints', 'schema-design'],
    difficulty: 'advanced',
    title: 'A room booking schema that rejects bad rows',
    prompt: [
      'Write the DDL for a small room booking service: three tables, `members`, `rooms` and `bookings`, with the columns below. The database itself must refuse invalid data, so that no application bug can store it.',
      '',
      '- `members`: `id` integer key; `email` required, and no two members may have the same address **ignoring letter case**; `name` required.',
      '- `rooms`: `id` integer key; `name` required and unique; `capacity` required, from 1 to 200.',
      '- `bookings`: `id` integer key; `room_id` and `member_id` required, each referring to an existing room or member; `starts_at` and `ends_at` required timestamps with time zone, and a booking ends strictly after it starts; `attendees` required, at least 1; `status` required, one of `HELD`, `CONFIRMED`, `CANCELLED`; `cancelled_at` a timestamp with time zone that is set **if and only if** the status is `CANCELLED`.',
      '- Among bookings that are **not cancelled**, a room has at most one booking per start time. Cancelled bookings do not block the slot.',
      '- A room that has bookings cannot be deleted.',
      '',
      'Ids are supplied by the inserts. Create the tables in the default schema (do not qualify their names), and check constraints immediately (not deferred).',
      '',
      'The schema starts empty. Your statements are graded by behaviour: after they run, a fixed list of inserts and one delete is tried, each on its own, and every statement must be **accepted** or **rejected** as the rules say. How you express a rule (column or table constraint, constraint or unique index, type) is up to you. Run shows the outcome of every probe.',
    ].join('\n'),
    setup: '-- The schema starts empty: your statements create every table.\nSELECT 1;',
    starter: code`
      -- Write CREATE TABLE (and CREATE INDEX) statements here
      CREATE TABLE members (
        id    integer,
        email text,
        name  text
      );
    `,
    solution: SCHEMA_SOLUTION,
    check: SCHEMA_CHECK,
    ordered: true,
    hints: [
      'Every rule maps to one tool: PRIMARY KEY, NOT NULL, CHECK, UNIQUE, or REFERENCES. Two rules need something a plain UNIQUE constraint cannot express.',
      'Uniqueness "ignoring case" is a unique index on an expression, `lower(email)`. A uniqueness rule that applies only to some rows is a **partial** unique index (`CREATE UNIQUE INDEX ... WHERE ...`).',
      'A CHECK constraint can compare two columns of the same row. "Set if and only if" is an equality between two boolean expressions. A foreign key without an ON DELETE clause already refuses to delete a referenced row.',
    ],
    explanation: [
      'Each rule becomes the narrowest constraint that states it, so the database refuses bad rows whatever code path writes them.',
      '',
      '- **Case-insensitive uniqueness** is `CREATE UNIQUE INDEX ... ON members (lower(email))`. A plain `UNIQUE (email)` lets `ANA@example.com` in next to `ana@example.com`. Forcing addresses to lower case with a CHECK also works for uniqueness, but rejects a valid mixed-case address, which one probe tries. The `citext` extension is another option where it is installed. A trigger that looks for an existing address before each insert is not a substitute: two concurrent inserts under READ COMMITTED can both find nothing and both succeed, while a unique index cannot be raced.',
      '- **Cross-column rules** are table CHECK constraints: `ends_at > starts_at`, and `(status = \'CANCELLED\') = (cancelled_at IS NOT NULL)`, which states both directions at once. A CHECK passes when its expression is NULL: without NOT NULL on `status`, a booking with no status passes both CHECKs, which one probe tries. A CHECK must also state the rule rather than exclude the values you happened to think of: `attendees <> 0` lets -1 in, and `status <> \'PENDING\'` lets any other word in.',
      '- **A uniqueness rule for some rows only** needs a partial unique index: `UNIQUE (room_id, starts_at) WHERE status <> \'CANCELLED\'`. A full `UNIQUE (room_id, starts_at)` rejects the second, cancelled booking, which the rules allow.',
      '- **Foreign keys** without an action default to `NO ACTION`, so deleting a room with bookings fails. `ON DELETE CASCADE` would silently delete the bookings, which is a business decision, not a default.',
      '- **Enumerations** can be a CHECK, an `ENUM` type or a lookup table with a foreign key. A lookup table is the easiest to extend; adding a value to a CHECK needs a migration that rewrites the constraint.',
      '',
      'Two things no constraint here can do. "Attendees must not exceed the room\'s capacity" involves another table, so a CHECK cannot state it; it needs a trigger, or application code with a lock on the room. And "bookings of one room must not overlap" is stronger than "not the same start time": it needs an exclusion constraint on a time range, which for an integer column also needs the `btree_gist` extension (see the double-booking exercise for the query form).',
      '',
      'On keys and types: `timestamptz` stores an instant, which is what a booking is; `timestamp` would store wall-clock time without a zone. Ids supplied by the application work with `integer PRIMARY KEY` or `GENERATED BY DEFAULT AS IDENTITY`; `GENERATED ALWAYS` refuses explicit ids unless the insert says `OVERRIDING SYSTEM VALUE`.',
    ].join('\n'),
    references: [
      { title: 'PostgreSQL 17: Constraints (check, not-null, unique, primary and foreign keys, exclusion)', url: `${PG}/ddl-constraints.html`, kind: 'official' },
      { title: 'PostgreSQL 17: Partial Indexes', url: `${PG}/indexes-partial.html`, kind: 'official' },
      { title: 'PostgreSQL 17: Indexes on Expressions', url: `${PG}/indexes-expressional.html`, kind: 'official' },
      { title: 'PostgreSQL 17: SET CONSTRAINTS', url: `${PG}/sql-set-constraints.html`, kind: 'official' },
    ],
    estimatedMinutes: 25,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'references', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises and adversarial schemas and index sets; after corrections each is rejected and correct alternatives pass. Grading verdicts were compared on Docker PostgreSQL 17.2 by the author. A range-first composite index passes Q2 (explained). Re-reviewed twice. No human review.',
      fingerprint: '0f33087f0d6e461f',
    },
    negatives: [
      {
        mistake: 'A plain UNIQUE on email, so an address that differs only in case is accepted',
        code: schemaWith('CREATE UNIQUE INDEX members_email_lower_key ON members (lower(email));', 'ALTER TABLE members ADD UNIQUE (email);'),
      },
      {
        mistake: 'No foreign key on member_id, so a booking can name a member who does not exist',
        code: schemaWith('member_id    integer     NOT NULL REFERENCES members,', 'member_id    integer     NOT NULL,'),
      },
      {
        mistake: 'ON DELETE CASCADE on the room, so deleting a room silently deletes its bookings',
        code: schemaWith('room_id      integer     NOT NULL REFERENCES rooms,', 'room_id      integer     NOT NULL REFERENCES rooms ON DELETE CASCADE,'),
      },
      {
        mistake: 'Only one direction of the status rule: cancelled_at required when CANCELLED, but allowed on a HELD booking',
        code: schemaWith("CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL))", "CHECK (status <> 'CANCELLED' OR cancelled_at IS NOT NULL)"),
      },
      {
        mistake: 'No NOT NULL on status, so a booking without a status passes both CHECK constraints',
        code: schemaWith("status       text        NOT NULL CHECK", "status       text        CHECK"),
      },
      {
        mistake: 'A full unique constraint on room and start time, which also rejects a cancelled booking of the same slot',
        code: schemaWith(
          "CREATE UNIQUE INDEX bookings_room_start_active_key ON bookings (room_id, starts_at)\n  WHERE status <> 'CANCELLED';",
          'ALTER TABLE bookings ADD UNIQUE (room_id, starts_at);',
        ),
      },
    ],
  },
  {
    id: 'exercise-sql-index-workload',
    kind: 'sql',
    module: 'databases',
    subtopic: 'indexing-plans',
    tags: ['indexes', 'explain', 'composite-index'],
    difficulty: 'advanced',
    title: 'Two indexes for a three-query workload',
    prompt: [
      'The `orders` table has 30,000 rows (statistics are fresh) and only its primary key index. Three queries run all day:',
      '',
      '```sql',
      `-- Q1: a customer's latest orders`,
      `${Q1};`,
      '-- Q2: recent failed payments',
      `${Q2};`,
      `-- Q3: a customer's totals`,
      `${Q3};`,
      '```',
      '',
      'Create **at most two** indexes so that none of the three queries scans the whole table, none reads more than 100 rows of `orders` only to discard them with a filter, and Q1 and Q3 each read at most 50 buffers (shared buffers hit plus read, as `EXPLAIN (ANALYZE, BUFFERS)` reports them). Every index also costs every insert and update, so a third index is not allowed.',
      '',
      'The buffer budget is measured in the in-browser engine (PGlite 0.6.1, which reports PostgreSQL 19 development code). It counts about twice as many heap buffers as PostgreSQL 17, so on a real server you would see smaller numbers for the same plans.',
      '',
      'Measure first: put one query alone in the editor and press **Explain plan** to see its plan and buffers without indexes. Then write your `CREATE INDEX` statements. Run and Submit execute your statements, reset the planner settings, and run `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` for each query; the result lists each requirement and whether it holds. Changing planner settings or the data does not count.',
    ].join('\n'),
    setup: ORDERS,
    starter: '-- Create at most two indexes here\n',
    solution: code`
      CREATE INDEX orders_customer_created_idx ON orders (customer_id, created_at);
      CREATE INDEX orders_status_created_idx ON orders (status, created_at);
    `,
    check: INDEX_CHECK,
    ordered: true,
    hints: [
      'Start with the column each query filters on with `=`, then the column it filters by range or sorts on. That order is the order of the columns in a composite index.',
      'One index can serve two queries when one query filters on a leading prefix of the index columns. Q3 filters on a prefix of what Q1 needs.',
      'For Q2, `status = \'FAILED\'` is selective (1% of rows) and `created_at` is a range: `(status, created_at)` reads only the matching index entries. A partial index `ON orders (created_at) WHERE status = \'FAILED\'` is smaller still.',
    ],
    explanation: [
      '`(customer_id, created_at)` serves Q1 completely: the equality on the leading column selects one customer, and the entries for that customer are already sorted by `created_at`, so PostgreSQL reads them backwards and stops after 10 rows, with no sort. The same index serves Q3, because `customer_id` is its leading column; a separate index on `customer_id` alone would be redundant, and would cost every write.',
      '',
      '`(status, created_at)` serves Q2: the equality on `status` and the range on `created_at` bound one contiguous slice of the index. A partial index on `created_at WHERE status = \'FAILED\'` passes too and is a hundredth of the size, but it helps only queries that repeat the same predicate.',
      '',
      'What PGlite 0.6.1 reported for the reference (PostgreSQL 17 gives the same plan shapes; see the verification notes):',
      '',
      '- no indexes: Q1 a Seq Scan and a Sort, 1,111 buffers; Q2 and Q3 a Seq Scan, 556 buffers each;',
      '- with the two indexes: Q1 an Index Scan Backward, 22 buffers; Q2 an Index Only Scan, 86 buffers hit plus read (it still visits the heap, because no VACUUM has set the visibility map); Q3 a Bitmap Heap Scan, 23 buffers.',
      '',
      'Why the wrong attempts fail:',
      '',
      '- **Column order reversed**, `(created_at, customer_id)`: the planner can still use it for Q1, but it walks the whole index in time order and checks `customer_id` on every entry: 100 buffers instead of 22. "Uses an index" is not the same as "uses it well", which is why the check counts buffers and not only node types.',
      '- **`(status)` alone for Q2**: the index finds the 300 failed orders, and the `created_at` filter then discards 257 of them after fetching each heap row (596 buffers).',
      '- **`(created_at)` for Q2**: the index finds the 4,250 orders since November and the `status` filter discards 4,207 of them. Counting discarded rows rejects this on any engine; a buffer budget would reject it on PGlite but not on PostgreSQL 17, which reports fewer heap buffers.',
      '- **Three single-column indexes**: each query gets an index, but the write cost triples, and Q1 still sorts.',
      '- **`(created_at, status)` for Q2 passes the grader, but is still worse.** Because `status` is an index condition, no row is discarded by a filter and no Seq Scan appears. But with the range column first, the scan starts at November and walks all of the roughly 4,250 entries since then, checking `status` on each, instead of the 43 that `(status, created_at)` reads. The grader does not reject it, because a rule on which column leads the index would depend on the exact plan and index choice, and the buffer counts that would show the difference are not the same on PGlite and PostgreSQL.',
      '',
      'The grade is not an exact plan. The planner may pick an Index Scan, an Index Only Scan or a Bitmap Heap Scan for the same index depending on costs, and those choices change between versions; the check asks only that no Seq Scan on `orders` appears, that few fetched rows are thrown away by a filter, that Q1 and Q3 stay within their read budget, and that the index count is respected.',
    ].join('\n'),
    references: [
      { title: 'PostgreSQL 17: Using EXPLAIN', url: `${PG}/using-explain.html`, kind: 'official' },
      { title: 'PostgreSQL 17: Multicolumn Indexes', url: `${PG}/indexes-multicolumn.html`, kind: 'official' },
      { title: 'PostgreSQL 17: Indexes and ORDER BY', url: `${PG}/indexes-ordering.html`, kind: 'official' },
      { title: 'PostgreSQL 17: Statistics Used by the Planner', url: `${PG}/planner-stats.html`, kind: 'official' },
    ],
    estimatedMinutes: 20,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'references', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises and adversarial schemas and index sets; after corrections each is rejected and correct alternatives pass. Grading verdicts were compared on Docker PostgreSQL 17.2 by the author. A range-first composite index passes Q2 (explained). Re-reviewed twice. No human review.',
      fingerprint: '5c412ee82e6b5b17',
    },
    negatives: [
      {
        mistake: 'One index per column, three in total, so the write cost limit is exceeded',
        code: code`
          CREATE INDEX ON orders (customer_id);
          CREATE INDEX ON orders (created_at);
          CREATE INDEX ON orders (status);
        `,
      },
      {
        mistake: 'Composite index with the range column first, so Q1 walks the whole index',
        code: code`
          CREATE INDEX ON orders (created_at, customer_id);
          CREATE INDEX ON orders (status, created_at);
        `,
      },
      {
        mistake: 'An index on status alone for Q2, so 257 fetched rows are discarded by the date filter',
        code: code`
          CREATE INDEX ON orders (customer_id, created_at);
          CREATE INDEX ON orders (status);
        `,
      },
      {
        mistake: 'An index on created_at for Q2, so the status filter discards thousands of fetched rows',
        code: code`
          CREATE INDEX ON orders (customer_id, created_at);
          CREATE INDEX ON orders (created_at);
        `,
      },
      {
        mistake: 'Disables sequential scans for the session instead of indexing Q2',
        code: code`
          SET enable_seqscan = off;
          CREATE INDEX ON orders (customer_id, created_at);
        `,
      },
      {
        mistake: 'A redundant index on customer_id next to the composite index that starts with it',
        code: code`
          CREATE INDEX ON orders (customer_id);
          CREATE INDEX ON orders (customer_id, created_at);
          CREATE INDEX ON orders (status, created_at);
        `,
      },
    ],
  },
])
