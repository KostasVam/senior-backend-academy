import { code, defineExercises } from '@/content/define'

const REVIEW = { status: 'reviewed', method: 'executed', on: '2026-12-07' } as const

const SHOP = code`
  CREATE TABLE customers (
    id      int PRIMARY KEY,
    name    text NOT NULL,
    country text NOT NULL
  );
  CREATE TABLE orders (
    id          int PRIMARY KEY,
    customer_id int NOT NULL REFERENCES customers,
    status      text NOT NULL,          -- PAID, CANCELLED or REFUNDED
    total       numeric(10,2) NOT NULL,
    created_at  timestamp NOT NULL
  );
  INSERT INTO customers VALUES
    (1, 'Ana', 'GR'), (2, 'Ben', 'DE'), (3, 'Chloe', 'GR'), (4, 'Dimitri', 'FR'), (5, 'Eva', 'DE');
  INSERT INTO orders VALUES
    (101, 1, 'PAID',      120.00, '2026-01-05 10:00'),
    (102, 1, 'PAID',       80.50, '2026-01-20 09:30'),
    (103, 1, 'CANCELLED',  40.00, '2026-02-02 14:00'),
    (104, 2, 'PAID',      300.00, '2026-01-11 08:15'),
    (105, 2, 'REFUNDED',  300.00, '2026-02-12 16:45'),
    (106, 3, 'PAID',       15.00, '2026-02-03 12:00'),
    (107, 3, 'PAID',       60.00, '2026-02-18 18:20'),
    (108, 3, 'PAID',       45.25, '2026-03-01 11:05'),
    (109, 5, 'CANCELLED',  99.99, '2026-03-04 13:30'),
    (110, 1, 'PAID',      210.00, '2026-03-09 17:10');
`

const PG = 'https://www.postgresql.org/docs/current'

export default defineExercises([
  {
    id: 'exercise-sql-never-paid',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['anti-join', 'not-exists'],
    difficulty: 'foundational',
    title: 'Customers who never paid for an order',
    prompt:
      'Return the `id` and `name` of every customer who has **no** order with status `PAID`. A customer with only cancelled orders counts, and so does a customer with no orders at all.\n\nOrder the result by `id`.',
    setup: SHOP,
    starter: '-- Write your query here\nSELECT c.id, c.name\nFROM customers c\n',
    solution: code`
      SELECT c.id, c.name
      FROM customers c
      WHERE NOT EXISTS (
        SELECT 1 FROM orders o
        WHERE o.customer_id = c.id AND o.status = 'PAID'
      )
      ORDER BY c.id;
    `,
    ordered: true,
    hints: [
      'This is an anti-join: keep the customers for which a matching row does **not** exist.',
      'An inner join to `orders` with `status <> \'PAID\'` answers a different question: it drops customers without orders and keeps customers who have both paid and unpaid orders.',
      '`WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id AND o.status = \'PAID\')`.',
    ],
    explanation:
      '`NOT EXISTS` states the requirement directly: no paid order exists for this customer. PostgreSQL plans it as an anti-join, which stops at the first match per customer.\n\nTwo alternatives give the same rows: a `LEFT JOIN ... ON o.customer_id = c.id AND o.status = \'PAID\' WHERE o.id IS NULL`, and `EXCEPT`. Avoid `NOT IN (subquery)` out of habit: it returns no rows at all as soon as the subquery yields a `NULL`.',
    references: [{ title: 'PostgreSQL: Subquery Expressions (EXISTS, NOT IN)', url: `${PG}/functions-subquery.html`, kind: 'official' }],
    estimatedMinutes: 5,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-revenue-per-customer',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['outer-join', 'aggregation'],
    difficulty: 'foundational',
    title: 'Paid revenue for every customer, including those with none',
    prompt:
      'For **every** customer return `name`, the number of `PAID` orders as `paid_orders`, and their summed total as `revenue`. Customers without a paid order must appear with `0` and `0`.\n\nOrder by `revenue` descending, then by `name`.',
    setup: SHOP,
    starter: '-- Write your query here\n',
    solution: code`
      SELECT c.name,
             COUNT(o.id) AS paid_orders,
             COALESCE(SUM(o.total), 0) AS revenue
      FROM customers c
      LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
      GROUP BY c.id, c.name
      ORDER BY revenue DESC, c.name;
    `,
    ordered: true,
    hints: [
      'Start from `customers` and `LEFT JOIN` the orders, so customers without a match survive.',
      'Put `o.status = \'PAID\'` in the `ON` clause. In `WHERE` it would remove the NULL-extended rows and turn the outer join into an inner join.',
      '`COUNT(o.id)` counts only matched rows; `SUM` over no rows is `NULL`, so wrap it in `COALESCE(..., 0)`.',
    ],
    explanation:
      'The condition on the optional side belongs in `ON`: it decides which orders match, and unmatched customers still appear once with NULLs. `COUNT(o.id)` ignores those NULLs (whereas `COUNT(*)` would report 1), and `SUM` of nothing is `NULL`, hence `COALESCE`.\n\n`FILTER` is an equally good form: join all orders and write `COUNT(*) FILTER (WHERE o.status = \'PAID\')`.',
    references: [{ title: 'PostgreSQL: Joined Tables', url: `${PG}/queries-table-expressions.html`, kind: 'official' }],
    estimatedMinutes: 6,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-latest-order',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['top-n-per-group', 'window-functions', 'distinct-on'],
    difficulty: 'intermediate',
    title: 'The latest order of each customer',
    prompt:
      'For each customer who has at least one order, return `name`, the `id` of their most recent order as `order_id`, and its `status`. Every status counts.\n\nOrder by `name`.',
    setup: SHOP,
    starter: '-- Write your query here\n',
    solution: code`
      SELECT name, order_id, status
      FROM (
        SELECT c.name, o.id AS order_id, o.status,
               ROW_NUMBER() OVER (PARTITION BY o.customer_id ORDER BY o.created_at DESC, o.id DESC) AS rn
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
      ) ranked
      WHERE rn = 1
      ORDER BY name;
    `,
    ordered: true,
    hints: [
      '`GROUP BY customer_id` with `MAX(created_at)` gives the time, but not the other columns of that row.',
      'Number the orders of each customer from newest to oldest with `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ... DESC)` and keep number 1.',
      'In PostgreSQL, `SELECT DISTINCT ON (customer_id) ... ORDER BY customer_id, created_at DESC` does the same in one step.',
    ],
    explanation:
      'This is the top-N-per-group pattern. `ROW_NUMBER` in a subquery is portable (it works the same on Oracle) and extends to "latest three" by changing the filter. Add a tie-breaker such as `id` to the window ordering, otherwise two orders with the same timestamp make the result non-deterministic.\n\nPostgreSQL also offers `DISTINCT ON`, and for one customer at a time a `LATERAL` subquery with `LIMIT 1` uses an index on `(customer_id, created_at DESC)` most directly.',
    references: [
      { title: 'PostgreSQL: Window Functions tutorial', url: `${PG}/tutorial-window.html`, kind: 'official' },
      { title: 'PostgreSQL: SELECT, DISTINCT clause', url: `${PG}/sql-select.html`, kind: 'official' },
    ],
    estimatedMinutes: 8,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-month-over-month',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['window-functions', 'lag', 'date-trunc'],
    difficulty: 'intermediate',
    title: 'Paid revenue per month and the change from the month before',
    prompt:
      'Return one row per calendar month that has `PAID` orders:\n\n- `month` as text in the form `YYYY-MM`\n- `revenue`: the sum of `total` of paid orders\n- `change`: `revenue` minus the revenue of the previous month in the result, `NULL` for the first month\n\nOrder by `month`.',
    setup: SHOP,
    starter: '-- Write your query here\n',
    solution: code`
      WITH monthly AS (
        SELECT date_trunc('month', created_at) AS m, SUM(total) AS revenue
        FROM orders
        WHERE status = 'PAID'
        GROUP BY 1
      )
      SELECT to_char(m, 'YYYY-MM') AS month,
             revenue,
             revenue - LAG(revenue) OVER (ORDER BY m) AS change
      FROM monthly
      ORDER BY m;
    `,
    ordered: true,
    hints: [
      'Aggregate first, in a CTE: one row per month with its revenue.',
      '`date_trunc(\'month\', created_at)` maps every timestamp to the first instant of its month.',
      '`LAG(revenue) OVER (ORDER BY month)` reads the previous row of the aggregated result.',
    ],
    explanation:
      'Window functions run after `GROUP BY`, so the pattern is: aggregate to the grain you need, then compare rows with `LAG`. `LAG` returns `NULL` when there is no previous row, which gives the required `NULL` for the first month.\n\nOne caveat for real reports: a month with no paid orders is simply absent, so "previous row" is then not "previous month". Generate the calendar with `generate_series` and left join to it when gaps must show as zero.',
    references: [
      { title: 'PostgreSQL: Window Functions (lag, lead)', url: `${PG}/functions-window.html`, kind: 'official' },
      { title: 'PostgreSQL: Date/Time Functions (date_trunc)', url: `${PG}/functions-datetime.html`, kind: 'official' },
    ],
    estimatedMinutes: 8,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-status-pivot',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['conditional-aggregation', 'filter'],
    difficulty: 'intermediate',
    title: 'Orders per month, one column per status',
    prompt:
      'Return one row per month (as text `YYYY-MM`, column `month`) with three counts: `paid`, `cancelled` and `refunded`. A status with no orders in a month shows `0`.\n\nOrder by `month`.',
    setup: SHOP,
    starter: '-- Write your query here\n',
    solution: code`
      SELECT to_char(created_at, 'YYYY-MM') AS month,
             COUNT(*) FILTER (WHERE status = 'PAID')      AS paid,
             COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
             COUNT(*) FILTER (WHERE status = 'REFUNDED')  AS refunded
      FROM orders
      GROUP BY 1
      ORDER BY 1;
    `,
    ordered: true,
    hints: [
      'Group by month only. The statuses become columns, not groups.',
      'Each column is an aggregate restricted to one status: `COUNT(*) FILTER (WHERE status = \'PAID\')`.',
    ],
    explanation:
      'Conditional aggregation turns rows into columns in one pass over the table. `FILTER` is standard SQL and PostgreSQL supports it; the portable form for Oracle is `COUNT(CASE WHEN status = \'PAID\' THEN 1 END)` or `SUM(CASE ... THEN 1 ELSE 0 END)`.\n\nThree separate subqueries or self-joins would scan the table three times and are harder to keep consistent.',
    references: [{ title: 'PostgreSQL: Aggregate Expressions (FILTER)', url: `${PG}/sql-expressions.html`, kind: 'official' }],
    estimatedMinutes: 6,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-not-in-null',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['null-semantics', 'not-in', 'not-exists'],
    difficulty: 'intermediate',
    title: 'A query that returns nothing because of one NULL',
    prompt:
      'The query in the editor should list the employees who manage nobody, but it returns **no rows**. Fix it.\n\nReturn `id` and `name`, ordered by `id`.',
    setup: code`
      CREATE TABLE employees (
        id         int PRIMARY KEY,
        name       text NOT NULL,
        manager_id int REFERENCES employees   -- NULL for the head of the company
      );
      INSERT INTO employees VALUES
        (1, 'Irene', NULL), (2, 'Jonas', 1), (3, 'Katia', 1), (4, 'Leo', 2), (5, 'Maya', 2), (6, 'Nikos', 3);
    `,
    starter: code`
      SELECT id, name
      FROM employees
      WHERE id NOT IN (SELECT manager_id FROM employees)
      ORDER BY id;
    `,
    solution: code`
      SELECT e.id, e.name
      FROM employees e
      WHERE NOT EXISTS (SELECT 1 FROM employees r WHERE r.manager_id = e.id)
      ORDER BY e.id;
    `,
    ordered: true,
    hints: [
      'Run the subquery on its own and look at what it returns for Irene.',
      '`x NOT IN (1, 2, NULL)` is `x <> 1 AND x <> 2 AND x <> NULL`. The last comparison is never true.',
      'Either filter the NULLs out of the subquery or, better, use `NOT EXISTS`.',
    ],
    explanation:
      '`NOT IN` over a list containing `NULL` can never be true: for a value that is not in the list the result is `NULL` (unknown), and `WHERE` keeps only true. One head of the company with `manager_id IS NULL` therefore empties the whole result.\n\n`NOT EXISTS` has no such trap because it asks whether a matching row exists, and it lets the planner use an anti-join. `WHERE manager_id IS NOT NULL` inside the subquery also fixes this query, but the trap returns the day the column becomes nullable somewhere else.',
    references: [{ title: 'PostgreSQL: Subquery Expressions (NOT IN and NULL)', url: `${PG}/functions-subquery.html`, kind: 'official' }],
    estimatedMinutes: 5,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-running-balance',
    kind: 'sql',
    module: 'financial',
    subtopic: 'ledger-integrity',
    tags: ['window-functions', 'running-total', 'window-frame'],
    difficulty: 'intermediate',
    title: 'Running balance per account',
    prompt:
      'Return every ledger entry with the balance of its account **after** that entry: `account`, `id`, `amount`, `balance`.\n\nEntries of an account apply in order of `posted_at`, and entries with the same `posted_at` apply in order of `id`. Order the result by `account`, then in the order the entries apply.',
    setup: code`
      CREATE TABLE entries (
        id        int PRIMARY KEY,
        account   text NOT NULL,
        amount    numeric(12,2) NOT NULL,   -- positive credits, negative debits
        posted_at timestamp NOT NULL
      );
      INSERT INTO entries VALUES
        (1, 'ACC-1',  500.00, '2026-03-01 09:00'),
        (2, 'ACC-2', 1200.00, '2026-03-01 09:05'),
        (3, 'ACC-1', -120.50, '2026-03-02 14:00'),
        (4, 'ACC-1',  -30.00, '2026-03-02 14:00'),
        (5, 'ACC-2', -200.00, '2026-03-03 08:00'),
        (6, 'ACC-1',  250.00, '2026-03-04 10:30'),
        (7, 'ACC-2', -999.99, '2026-03-04 10:30'),
        (8, 'ACC-2',   10.00, '2026-03-04 10:30');
    `,
    starter: '-- Write your query here\n',
    solution: code`
      SELECT account, id, amount,
             SUM(amount) OVER (PARTITION BY account ORDER BY posted_at, id) AS balance
      FROM entries
      ORDER BY account, posted_at, id;
    `,
    ordered: true,
    hints: [
      'A running total is `SUM(amount) OVER (PARTITION BY ... ORDER BY ...)`.',
      'Look at entries 3 and 4: they share a timestamp. With `ORDER BY posted_at` alone they are peers and get the same running total.',
      'Make the window ordering unique by adding `id`, or state the frame explicitly: `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`.',
    ],
    explanation:
      'With an `ORDER BY` in the window and no frame clause, the default frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. `RANGE` includes all **peers** of the current row, meaning all rows with the same ordering value. Two entries posted at the same instant therefore both show the balance after both of them.\n\nA unique ordering (`posted_at, id`) removes the peers. `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` fixes the frame but still leaves the order of tied rows arbitrary, so a real ledger needs both: a deterministic sequence and an explicit understanding of the frame.',
    references: [{ title: 'PostgreSQL: Window Function Calls (frame clause)', url: `${PG}/sql-expressions.html`, kind: 'official' }],
    estimatedMinutes: 8,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-reconciliation',
    kind: 'sql',
    module: 'financial',
    subtopic: 'ledger-integrity',
    tags: ['full-outer-join', 'reconciliation'],
    difficulty: 'advanced',
    title: 'Reconcile ledger payments against a bank statement',
    prompt:
      'Compare `ledger_payments` with `bank_lines` by `ref` and return only the references that have a problem:\n\n- `ref`\n- `ledger_amount` and `bank_amount` (`NULL` where the side is missing)\n- `issue`: `missing in bank`, `missing in ledger` or `amount mismatch`\n\nEach `ref` occurs at most once per table. Order by `ref`.',
    setup: code`
      CREATE TABLE ledger_payments (ref text PRIMARY KEY, amount numeric(12,2) NOT NULL);
      CREATE TABLE bank_lines      (ref text PRIMARY KEY, amount numeric(12,2) NOT NULL);
      INSERT INTO ledger_payments VALUES
        ('P-1001', 250.00), ('P-1002', 99.90), ('P-1003', 1200.00), ('P-1004', 15.75), ('P-1006', 640.00);
      INSERT INTO bank_lines VALUES
        ('P-1001', 250.00), ('P-1002', 99.00), ('P-1004', 15.75), ('P-1005', 80.00), ('P-1006', 640.00);
    `,
    starter: '-- Write your query here\n',
    solution: code`
      SELECT COALESCE(l.ref, b.ref) AS ref,
             l.amount AS ledger_amount,
             b.amount AS bank_amount,
             CASE
               WHEN b.ref IS NULL THEN 'missing in bank'
               WHEN l.ref IS NULL THEN 'missing in ledger'
               ELSE 'amount mismatch'
             END AS issue
      FROM ledger_payments l
      FULL OUTER JOIN bank_lines b ON b.ref = l.ref
      WHERE l.ref IS NULL OR b.ref IS NULL OR l.amount <> b.amount
      ORDER BY 1;
    `,
    ordered: true,
    hints: [
      'You need rows that exist on either side only, as well as rows on both sides. That is a `FULL OUTER JOIN`.',
      'After the join, the side that is missing has `NULL` in all its columns. `COALESCE(l.ref, b.ref)` gives the reference whichever side has it.',
      'Keep only the problems: one side missing, or both present with different amounts.',
    ],
    explanation:
      'A full outer join keeps unmatched rows from both tables, which is exactly the shape of a two-sided reconciliation. The `WHERE` clause then keeps the three kinds of break. Note that `l.amount <> b.amount` is `NULL` when a side is missing, so the two `IS NULL` tests are needed; `l.amount IS DISTINCT FROM b.amount` covers all three cases in one predicate.\n\nReal reconciliations rarely have a clean one-to-one key: expect duplicates, partial payments and timing differences, and aggregate each side to the matching grain before joining.',
    references: [{ title: 'PostgreSQL: Joined Tables (FULL OUTER JOIN)', url: `${PG}/queries-table-expressions.html`, kind: 'official' }],
    estimatedMinutes: 10,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-longest-streak',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['gaps-and-islands', 'window-functions'],
    difficulty: 'advanced',
    title: 'Longest run of consecutive login days',
    prompt:
      'For each user return `user_id` and `longest_streak`: the largest number of consecutive calendar days on which they logged in. A user can log in several times on one day.\n\nOrder by `user_id`.',
    setup: code`
      CREATE TABLE logins (user_id int NOT NULL, day date NOT NULL);
      INSERT INTO logins VALUES
        (7, '2026-04-01'), (7, '2026-04-02'), (7, '2026-04-03'), (7, '2026-04-03'), (7, '2026-04-04'),
        (7, '2026-04-06'), (7, '2026-04-07'),
        (8, '2026-04-02'), (8, '2026-04-04'), (8, '2026-04-06'),
        (9, '2026-03-30'), (9, '2026-03-31'), (9, '2026-04-01'), (9, '2026-04-05'), (9, '2026-04-06'),
        (9, '2026-04-07'), (9, '2026-04-08'), (9, '2026-04-08');
    `,
    starter: '-- Write your query here\n',
    solution: code`
      WITH days AS (
        SELECT DISTINCT user_id, day FROM logins
      ), grouped AS (
        SELECT user_id, day,
               day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS island
        FROM days
      ), runs AS (
        SELECT user_id, island, COUNT(*) AS length
        FROM grouped
        GROUP BY user_id, island
      )
      SELECT user_id, MAX(length) AS longest_streak
      FROM runs
      GROUP BY user_id
      ORDER BY user_id;
    `,
    ordered: true,
    hints: [
      'Within a run of consecutive days, the date and a row number grow at the same rate, so `day - row_number` is constant inside a run.',
      'Remove duplicate days first. A duplicate takes a row number without advancing the date and breaks the grouping.',
      'Group by user and that constant to get the length of each run, then take the maximum per user.',
    ],
    explanation:
      'This is the "gaps and islands" technique. Subtracting a per-user row number from the date gives the same value for every day of one run and a different value after each gap, so it can be used as a group key.\n\nDuplicates must go first (`SELECT DISTINCT`), or use `DENSE_RANK` instead of `ROW_NUMBER`. An alternative that reads more directly is to flag the start of each run with `LAG(day) <> day - 1` and number the runs with a running `SUM` of that flag.',
    references: [{ title: 'PostgreSQL: Window Functions', url: `${PG}/functions-window.html`, kind: 'official' }],
    estimatedMinutes: 12,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-sessions',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['sessionization', 'window-functions', 'lag'],
    difficulty: 'advanced',
    title: 'Group events into sessions with a 30-minute timeout',
    prompt:
      'A session of a user is a sequence of events in which no two neighbouring events are **more than 30 minutes** apart. Return one row per session:\n\n- `user_id`\n- `session_no`: 1 for the user\'s first session, 2 for the next, and so on\n- `events`: the number of events in the session\n\nOrder by `user_id`, `session_no`.',
    setup: code`
      CREATE TABLE events (id int PRIMARY KEY, user_id int NOT NULL, at timestamp NOT NULL);
      INSERT INTO events VALUES
        (1, 1, '2026-05-01 09:00'), (2, 1, '2026-05-01 09:10'), (3, 1, '2026-05-01 09:40'),
        (4, 1, '2026-05-01 10:11'), (5, 1, '2026-05-01 10:20'), (6, 1, '2026-05-02 08:00'),
        (7, 2, '2026-05-01 12:00'), (8, 2, '2026-05-01 12:31'), (9, 2, '2026-05-01 12:45');
    `,
    starter: '-- Write your query here\n',
    solution: code`
      WITH flagged AS (
        SELECT user_id, at,
               CASE WHEN at - LAG(at) OVER (PARTITION BY user_id ORDER BY at) > interval '30 minutes'
                    THEN 1 ELSE 0 END AS starts_session
        FROM events
      ), numbered AS (
        SELECT user_id,
               1 + SUM(starts_session) OVER (PARTITION BY user_id ORDER BY at) AS session_no
        FROM flagged
      )
      SELECT user_id, session_no, COUNT(*) AS events
      FROM numbered
      GROUP BY user_id, session_no
      ORDER BY user_id, session_no;
    `,
    ordered: true,
    hints: [
      'Compare each event with the previous event of the same user: `LAG(at) OVER (PARTITION BY user_id ORDER BY at)`.',
      'Mark an event with 1 when the gap is more than 30 minutes, otherwise 0. The first event of a user has no previous one; decide what the comparison yields there.',
      'A running `SUM` of those marks numbers the sessions. Then group by user and session number.',
    ],
    explanation:
      'Two window passes do the work: `LAG` finds where a new session starts, and a running sum of the start flags turns them into session numbers. The first event of a user has `LAG = NULL`, the comparison is `NULL`, and the `CASE` falls to 0, so the numbering starts at 1 after adding one.\n\nExactly 30 minutes is not "more than" 30 minutes: events 2 and 3 of user 1 stay in one session, while the 31-minute gap before event 4 starts a new one. Boundary conditions like this are what an interviewer checks first.',
    references: [{ title: 'PostgreSQL: Window Functions (lag)', url: `${PG}/functions-window.html`, kind: 'official' }],
    estimatedMinutes: 12,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-double-booking',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['intervals', 'self-join', 'overlap'],
    difficulty: 'intermediate',
    title: 'Find the double-booked rooms',
    prompt:
      'Each booking occupies its room from `starts_at` (inclusive) to `ends_at` (exclusive). Return every pair of bookings of the same room that overlap, as `first_id` and `second_id` with `first_id < second_id`.\n\nA booking that starts exactly when another ends does **not** overlap it. Order by `first_id`, `second_id`.',
    setup: code`
      CREATE TABLE bookings (
        id        int PRIMARY KEY,
        room      text NOT NULL,
        starts_at timestamp NOT NULL,
        ends_at   timestamp NOT NULL,
        CHECK (starts_at < ends_at)
      );
      INSERT INTO bookings VALUES
        (1, 'A', '2026-06-01 09:00', '2026-06-01 10:00'),
        (2, 'A', '2026-06-01 10:00', '2026-06-01 11:00'),
        (3, 'A', '2026-06-01 10:30', '2026-06-01 12:00'),
        (4, 'B', '2026-06-01 09:30', '2026-06-01 10:30'),
        (5, 'A', '2026-06-01 08:00', '2026-06-01 13:00'),
        (6, 'B', '2026-06-01 10:30', '2026-06-01 11:00'),
        (7, 'B', '2026-06-01 10:00', '2026-06-01 10:45');
    `,
    starter: '-- Write your query here\n',
    solution: code`
      SELECT a.id AS first_id, b.id AS second_id
      FROM bookings a
      JOIN bookings b
        ON b.room = a.room
       AND a.id < b.id
       AND a.starts_at < b.ends_at
       AND b.starts_at < a.ends_at
      ORDER BY 1, 2;
    `,
    ordered: true,
    hints: [
      'Join the table to itself on the room, with `a.id < b.id` so that each pair appears once.',
      'Two half-open intervals overlap exactly when each one starts before the other ends.',
      '`a.starts_at < b.ends_at AND b.starts_at < a.ends_at`. Strict comparisons make touching bookings compatible.',
    ],
    explanation:
      'The overlap test for half-open intervals is two strict comparisons: each starts before the other ends. Listing the "ways to overlap" case by case (starts inside, ends inside, contains) is how the containing case, such as booking 5, gets forgotten.\n\nDetecting double bookings after the fact is the weak form. PostgreSQL can prevent them with an exclusion constraint: `EXCLUDE USING gist (room WITH =, tsrange(starts_at, ends_at) WITH &&)` (with the `btree_gist` extension for the equality part).',
    references: [
      { title: 'PostgreSQL: Range Types (constraints on ranges)', url: `${PG}/rangetypes.html`, kind: 'official' },
    ],
    estimatedMinutes: 8,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-category-paths',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['recursive-cte', 'hierarchy'],
    difficulty: 'advanced',
    title: 'Full path of every category in a tree',
    prompt:
      'Categories form a tree through `parent_id`. Return for every category its `id`, its `depth` (1 for a root) and its `path`: the names from the root down, joined by ` > `, for example `Electronics > Phones > Android`.\n\nOrder by `path`.',
    setup: code`
      CREATE TABLE categories (id int PRIMARY KEY, parent_id int REFERENCES categories, name text NOT NULL);
      INSERT INTO categories VALUES
        (1, NULL, 'Electronics'), (2, 1, 'Phones'), (3, 2, 'Android'), (4, 2, 'Feature phones'),
        (5, 1, 'Laptops'), (6, NULL, 'Books'), (7, 6, 'Engineering'), (8, 7, 'Databases');
    `,
    starter: '-- Write your query here\nWITH RECURSIVE tree AS (\n\n)\nSELECT id, depth, path FROM tree ORDER BY path;\n',
    solution: code`
      WITH RECURSIVE tree AS (
        SELECT id, 1 AS depth, name AS path
        FROM categories
        WHERE parent_id IS NULL
        UNION ALL
        SELECT c.id, t.depth + 1, t.path || ' > ' || c.name
        FROM categories c
        JOIN tree t ON c.parent_id = t.id
      )
      SELECT id, depth, path FROM tree ORDER BY path;
    `,
    ordered: true,
    hints: [
      'A recursive CTE has two parts joined by `UNION ALL`: the starting rows, and a step that joins the table to the CTE itself.',
      'Start with the roots: `WHERE parent_id IS NULL`, depth 1, path equal to the name.',
      'The step joins each category to its parent row already in the CTE and extends that row\'s depth and path.',
    ],
    explanation:
      'The anchor member selects the roots, and the recursive member repeatedly adds the children of rows found in the previous round, carrying the depth and the path along. It stops when a round adds no rows.\n\nOn real data add protection against cycles: PostgreSQL 14 and later have a `CYCLE` clause, and before that you carry an array of visited ids. If such paths are read far more often than the tree changes, materialise them (a path column or a closure table) instead of walking the tree on every query.',
    references: [{ title: 'PostgreSQL: WITH Queries (recursive queries)', url: `${PG}/queries-with.html`, kind: 'official' }],
    estimatedMinutes: 10,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-keyset-page',
    kind: 'sql',
    module: 'databases',
    subtopic: 'indexing-plans',
    tags: ['pagination', 'keyset', 'row-comparison'],
    difficulty: 'intermediate',
    title: 'The next page with keyset pagination',
    prompt:
      'A feed shows posts ordered by `created_at`, then `id`, three per page. The last post on the page the client has is `id = 14`, created at `2026-07-01 10:00`.\n\nReturn the `id` and `created_at` of the **next three** posts in feed order, without using `OFFSET`.',
    setup: code`
      CREATE TABLE posts (id int PRIMARY KEY, created_at timestamp NOT NULL);
      CREATE INDEX posts_feed ON posts (created_at, id);
      INSERT INTO posts VALUES
        (11, '2026-07-01 09:00'), (12, '2026-07-01 09:30'), (13, '2026-07-01 10:00'), (14, '2026-07-01 10:00'),
        (15, '2026-07-01 10:00'), (16, '2026-07-01 10:05'), (10, '2026-07-01 10:05'), (17, '2026-07-01 11:00'),
        (18, '2026-07-01 11:00');
    `,
    starter: '-- Write your query here\n',
    solution: code`
      SELECT id, created_at
      FROM posts
      WHERE (created_at, id) > (timestamp '2026-07-01 10:00', 14)
      ORDER BY created_at, id
      LIMIT 3;
    `,
    ordered: true,
    hints: [
      'The page boundary is a position in the ordering `(created_at, id)`, not a row count.',
      '`created_at > \'2026-07-01 10:00\'` alone skips post 15, which has the same timestamp as the last post seen.',
      'Compare the pair: `(created_at, id) > (timestamp \'2026-07-01 10:00\', 14)`, with the same `ORDER BY` and `LIMIT 3`.',
    ],
    explanation:
      'Keyset pagination continues from the last row seen. Because timestamps repeat, the key must be unique, so `id` is the tie-breaker in both the `ORDER BY` and the filter. The row comparison `(a, b) > (x, y)` means `a > x OR (a = x AND b > y)`, and PostgreSQL can use it as one range condition on the `(created_at, id)` index.\n\nCompared with `OFFSET`, the cost of a page does not grow with its depth, and rows inserted or deleted before the boundary do not shift later pages. The price is that the client can only move to the next or previous page, not jump to page 500.',
    references: [{ title: 'PostgreSQL: Row and Array Comparisons', url: `${PG}/functions-comparisons.html`, kind: 'official' }],
    estimatedMinutes: 7,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-p95-latency',
    kind: 'sql',
    module: 'sre',
    subtopic: 'observability',
    tags: ['percentiles', 'ordered-set-aggregates'],
    difficulty: 'intermediate',
    title: '95th percentile latency per endpoint',
    prompt:
      'Return for each endpoint its `endpoint`, the number of requests as `requests`, the average latency as `avg_ms` and the 95th percentile as `p95_ms` (continuous percentile). Round both latencies to one decimal.\n\nOrder by `p95_ms` descending.',
    setup: code`
      CREATE TABLE requests (endpoint text NOT NULL, ms int NOT NULL);
      INSERT INTO requests
        SELECT '/search', 40 + (g * 7) % 60 FROM generate_series(1, 40) g;
      INSERT INTO requests
        SELECT '/checkout', 80 + (g * 13) % 50 FROM generate_series(1, 38) g;
      INSERT INTO requests VALUES ('/checkout', 2400), ('/checkout', 3100);
      INSERT INTO requests
        SELECT '/health', 2 + g % 3 FROM generate_series(1, 20) g;
    `,
    starter: '-- Write your query here\n',
    solution: code`
      SELECT endpoint,
             COUNT(*) AS requests,
             ROUND(AVG(ms), 1) AS avg_ms,
             ROUND((percentile_cont(0.95) WITHIN GROUP (ORDER BY ms))::numeric, 1) AS p95_ms
      FROM requests
      GROUP BY endpoint
      ORDER BY p95_ms DESC;
    `,
    ordered: true,
    hints: [
      'Percentiles are ordered-set aggregates: `percentile_cont(0.95) WITHIN GROUP (ORDER BY ms)`.',
      '`percentile_cont` returns `double precision`, and `ROUND(x, 1)` needs `numeric`: cast with `::numeric`.',
    ],
    explanation:
      '`percentile_cont` interpolates between the two nearest values; `percentile_disc` returns an actual value from the data. Either is acceptable as long as you say which one a dashboard uses.\n\nLook at `/checkout` in the result: two slow requests out of forty lift the average far above what a typical request sees, while the p95 shows how bad the slow tail is. This is why latency objectives are stated as percentiles. Also remember that percentiles cannot be averaged across hosts or time windows; they must be computed from the raw values or from mergeable histograms.',
    references: [{ title: 'PostgreSQL: Aggregate Functions (ordered-set aggregates)', url: `${PG}/functions-aggregate.html`, kind: 'official' }],
    estimatedMinutes: 7,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-dedupe',
    kind: 'sql',
    module: 'databases',
    subtopic: 'sql-modeling',
    tags: ['delete', 'duplicates', 'dml'],
    difficulty: 'intermediate',
    title: 'Delete duplicate subscribers, keeping the oldest row',
    prompt:
      'The `subscribers` table has duplicate e-mail addresses that differ only in letter case. Write a statement that **deletes** the duplicates and keeps, for each address, the row with the lowest `id`.\n\nYour statement is graded by the rows that remain in the table.',
    setup: code`
      CREATE TABLE subscribers (id int PRIMARY KEY, email text NOT NULL);
      INSERT INTO subscribers VALUES
        (1, 'ana@example.com'), (2, 'ben@example.com'), (3, 'Ana@Example.com'), (4, 'chloe@example.com'),
        (5, 'BEN@example.com'), (6, 'ana@example.com'), (7, 'dimitri@example.com');
    `,
    starter: '-- Write your DELETE statement here\n',
    solution: code`
      DELETE FROM subscribers s
      USING subscribers keep
      WHERE lower(keep.email) = lower(s.email)
        AND keep.id < s.id;
    `,
    check: 'SELECT id, email FROM subscribers ORDER BY id',
    ordered: true,
    hints: [
      'A row is a duplicate when another row has the same address in lower case and a **smaller** id.',
      'PostgreSQL can join in a delete: `DELETE FROM subscribers s USING subscribers keep WHERE ...`.',
      'The portable form is `DELETE ... WHERE id NOT IN (SELECT MIN(id) FROM subscribers GROUP BY lower(email))`.',
    ],
    explanation:
      'Deleting "every row for which an older twin exists" keeps exactly one row per address, and reads the same as the requirement. `DELETE ... USING` is PostgreSQL syntax; the `MIN(id) ... GROUP BY` form, or a `ROW_NUMBER()` CTE, works on other databases.\n\nCleaning up is half of the job: add `CREATE UNIQUE INDEX ON subscribers (lower(email))` afterwards, in the same migration, or the duplicates return. On a large table, delete in batches to keep transactions and lock times short.',
    references: [{ title: 'PostgreSQL: DELETE', url: `${PG}/sql-delete.html`, kind: 'official' }],
    estimatedMinutes: 7,
    review: REVIEW,
  },
  {
    id: 'exercise-sql-upsert-counters',
    kind: 'sql',
    module: 'databases',
    subtopic: 'transactions-isolation',
    tags: ['upsert', 'on-conflict', 'dml'],
    difficulty: 'advanced',
    title: 'Merge a batch of counts into a totals table',
    prompt:
      'Add the view counts in `incoming` to `page_views`: insert a row for a new `(page, day)`, and **add** to `views` when the row already exists. Use one statement.\n\nA batch can contain several rows for the same page and day. Your statement is graded by the content of `page_views` afterwards.',
    setup: code`
      CREATE TABLE page_views (
        page  text NOT NULL,
        day   date NOT NULL,
        views int  NOT NULL,
        PRIMARY KEY (page, day)
      );
      CREATE TABLE incoming (page text NOT NULL, day date NOT NULL, views int NOT NULL);
      INSERT INTO page_views VALUES ('/home', '2026-08-01', 100), ('/pricing', '2026-08-01', 20);
      INSERT INTO incoming VALUES
        ('/home', '2026-08-01', 5), ('/home', '2026-08-02', 7), ('/pricing', '2026-08-01', 3),
        ('/home', '2026-08-01', 2), ('/docs', '2026-08-02', 11), ('/docs', '2026-08-02', 4);
    `,
    starter: '-- Write your INSERT ... ON CONFLICT statement here\n',
    solution: code`
      INSERT INTO page_views (page, day, views)
      SELECT page, day, SUM(views)
      FROM incoming
      GROUP BY page, day
      ON CONFLICT (page, day)
      DO UPDATE SET views = page_views.views + EXCLUDED.views;
    `,
    check: 'SELECT page, day, views FROM page_views ORDER BY page, day',
    ordered: true,
    hints: [
      '`INSERT ... ON CONFLICT (page, day) DO UPDATE SET ...` is PostgreSQL\'s upsert.',
      'Inside `DO UPDATE`, the existing row is `page_views.views` and the row you tried to insert is `EXCLUDED.views`.',
      'If you get "ON CONFLICT DO UPDATE command cannot affect row a second time", the batch contains the same key twice. Aggregate `incoming` first.',
    ],
    explanation:
      '`ON CONFLICT ... DO UPDATE` is atomic per row: under concurrency it either inserts or updates, without the race of "select, then insert or update". `EXCLUDED` names the proposed row.\n\nOne statement may not touch the same target row twice, so a batch with repeated keys must be aggregated before it is merged; PostgreSQL raises an error otherwise, which is better than silently applying one of the duplicates. Standard `MERGE` (PostgreSQL 15 and later, and Oracle) covers similar ground, but it does not give the same guarantee against concurrent inserts as `ON CONFLICT`.',
    references: [{ title: 'PostgreSQL: INSERT (ON CONFLICT clause)', url: `${PG}/sql-insert.html`, kind: 'official' }],
    estimatedMinutes: 10,
    review: REVIEW,
  },
])
