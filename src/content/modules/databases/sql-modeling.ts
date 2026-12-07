import { code, defineQuestions } from '@/content/define'

export default defineQuestions('databases', 'sql-modeling', [
  {
    id: 'databases-sql-001',
    tags: ['window-functions', 'running-total', 'window-frame', 'sql'],
    difficulty: 'intermediate',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'A running balance that repeats on rows with the same date',
    prompt:
      'A statement screen shows a running balance per posting. For account 501 the query returns the rows below: postings 9002 and 9003, booked on the same day, show the **same** running balance, and 9002 never shows the expected 7500.\n\nThe behaviour is the same on PostgreSQL 16 and Oracle 19c. What causes it, and which change gives one running balance per row?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT id, booked_on, amount_cents,
                 SUM(amount_cents) OVER (
                     PARTITION BY account_id
                     ORDER BY booked_on
                 ) AS running_balance
          FROM posting
          WHERE account_id = 501
          ORDER BY booked_on, id;
        `,
      },
      {
        id: 'result',
        kind: 'table',
        title: 'Result',
        columns: ['id', 'booked_on', 'amount_cents', 'running_balance'],
        rows: [
          [9001, '2026-03-01', 10000, 10000],
          [9002, '2026-03-02', -2500, 5500],
          [9003, '2026-03-02', -2000, 5500],
          [9004, '2026-03-03', 4000, 9500],
        ],
      },
    ],
    options: [
      {
        id: 'frame',
        text: 'The default frame includes tied rows. Order by `booked_on, id` and use `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`.',
        rationale:
          'Correct. With `ORDER BY` and no frame clause, the frame runs to the last row that ties with the current row on `booked_on`. The default frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, and in `RANGE` mode the current row includes all its peers, meaning rows with an equal sort key. A `ROWS` frame counts physical rows, and the extra sort key makes their order deterministic.',
      },
      {
        id: 'partition',
        text: 'The partition is too coarse, so the sum covers rows it should not. Use `PARTITION BY account_id, booked_on` so each day is summed separately.',
        rationale:
          'That restarts the sum on every date. The result would be a per-day total (10000, -4500, -4500, 4000), not a running balance, and the two tied rows would still be equal.',
      },
      {
        id: 'ignores-order',
        text: 'An aggregate used as a window function ignores the window `ORDER BY` unless a `ROWS` clause is present, so it returned partition totals.',
        rationale:
          'The `ORDER BY` clearly had an effect: the first row shows 10000, not the partition total of 9500. Adding `ORDER BY` is what turns the aggregate into a cumulative one.',
      },
      {
        id: 'outer-order',
        text: 'The outer `ORDER BY booked_on, id` re-sorts the rows after the window was computed, which mixes up the balances. Remove the outer `ORDER BY`.',
        rationale:
          'The outer `ORDER BY` only sorts the final output; it cannot change a value that the window function already computed for a row. Without it the two tied rows would still both show 5500, and the output order would no longer be defined.',
      },
    ],
    answer: 'frame',
    explanation:
      'A window function is computed over a **frame**, a subset of the partition relative to the current row. If the window has an `ORDER BY` and no explicit frame, the SQL standard default applies:\n\n`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`\n\nIn `RANGE` mode, "current row" means the current row **and all its peers**, the rows whose `ORDER BY` values are equal to it. Postings 9002 and 9003 share `booked_on`, so each one\'s frame contains both: 10000 - 2500 - 2000 = 5500 for both rows.\n\nTwo things are needed for a true per-row running total:\n\n- a **deterministic order**: add a unique tiebreaker such as `id` to the window `ORDER BY`;\n- preferably an explicit **`ROWS`** frame, which counts rows rather than value ranges and states the intent.\n\nWith a unique sort key the default `RANGE` frame gives the same answer, because no row has peers, but an explicit `ROWS` frame protects the query if the tiebreaker is later removed. The same default also explains a classic surprise with `LAST_VALUE`, which returns the current row\'s value (or its last peer\'s) unless the frame is extended to `UNBOUNDED FOLLOWING`.',
    productionImplications:
      'Test data rarely contains ties, so this defect reaches production and appears as "balances look wrong on busy days". On a financial statement it is a correctness defect, not a display problem. Review every cumulative window for a unique sort key and an explicit frame. If the running balance is read far more often than it is written, consider storing the balance after each posting in the ledger row, written in the same transaction.',
    misconceptions: [
      {
        claim: 'SUM() OVER (ORDER BY x) adds up everything up to and including the current row.',
        correction: 'It adds up everything up to and including the last row with the same x as the current row. That is the same thing only when x is unique.',
      },
      {
        claim: 'ROWS and RANGE frames are interchangeable spellings.',
        correction: '`ROWS` counts physical rows. `RANGE` works on sort key values and treats ties as one unit.',
      },
    ],
    modelAnswer:
      'The window has an order by but no frame clause, so it gets the default frame, which is range between unbounded preceding and current row. In range mode the current row includes its peers, the rows with the same sort value. The two postings share a booking date, so both get the sum that includes both of them. I would order the window by booked on and then id so the order is deterministic, and write rows between unbounded preceding and current row explicitly. That is standard behaviour, so it is the same in PostgreSQL and Oracle.',
    followUps: [
      {
        prompt: 'How would you return only the latest posting per account, and what are the options in PostgreSQL?',
        difficulty: 'intermediate',
        keyPoints: [
          'ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY booked_on DESC, id DESC) in a subquery, then filter on row number 1',
          'A window function cannot be referenced in WHERE of the same query level, hence the subquery or CTE',
          'PostgreSQL-specific: SELECT DISTINCT ON (account_id) ... ORDER BY account_id, booked_on DESC, id DESC',
          'For a few accounts out of many, a LATERAL subquery with LIMIT 1 using an index on (account_id, booked_on DESC) avoids reading every posting',
        ],
      },
      {
        prompt: 'What is the difference between ROW_NUMBER, RANK and DENSE_RANK when the sort key has ties, and when does that matter for "top N per group"?',
        difficulty: 'intermediate',
        keyPoints: [
          'ROW_NUMBER assigns distinct numbers; the order within ties is arbitrary unless a tiebreaker is added',
          'RANK gives ties the same number and leaves gaps; DENSE_RANK leaves no gaps',
          'Filtering RANK <= N can return more than N rows; ROW_NUMBER returns exactly N but picks arbitrarily among ties',
          'Choose by the business meaning of a tie, and make the order deterministic for pagination and tests',
        ],
      },
    ],
    prerequisites: ['Window functions', 'PARTITION BY and ORDER BY in a window'],
    versions: [
      { tech: 'PostgreSQL', range: '8.4+', note: 'Default frame follows the SQL standard.' },
      { tech: 'Oracle Database', range: '11g+', note: 'Same default windowing clause when ORDER BY is present.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Window Function Calls', url: 'https://www.postgresql.org/docs/current/sql-expressions.html', kind: 'official', locator: 'Section 4.2.8' },
      { title: 'PostgreSQL documentation: Tutorial, Window Functions', url: 'https://www.postgresql.org/docs/current/tutorial-window.html', kind: 'official' },
    ],
    hints: ['What do rows 9002 and 9003 have in common in the column the window is ordered by?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-sql-002',
    tags: ['null-semantics', 'not-in', 'three-valued-logic', 'anti-join', 'sql'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A report that suddenly returns no rows',
    prompt:
      'This report lists active customers who were not referred by a blocked account. It worked for months. Since last week it returns **zero rows**, although such customers clearly exist.\n\nThe only change last week: the product started recording referrals of people who have not signed up yet, as `referral` rows whose `referred_customer_id` is `NULL`.\n\nSelect the line with the operator that makes the query return nothing.',
    snippet: {
      language: 'sql',
      code: code`
        -- Active customers who were not referred by a blocked account
        SELECT c.id, c.email
        FROM customer c
        WHERE c.status = 'ACTIVE'
          AND c.id NOT IN (
              SELECT r.referred_customer_id
              FROM referral r
              WHERE r.referrer_status = 'BLOCKED'
          )
        ORDER BY c.id;
      `,
    },
    answer: [5],
    lineNotes: {
      '4': 'This predicate is fine. Active customers exist, so it is not what empties the result.',
      '6': 'This is where the `NULL` enters, but selecting a nullable column is legitimate. The operator on line 5 is what turns a single `NULL` in the list into an empty result.',
      '8': 'The filter correctly limits the subquery to blocked referrers. It does not remove rows whose `referred_customer_id` is `NULL`.',
    },
    explanation:
      '`x NOT IN (a, b, NULL)` is defined as `x <> a AND x <> b AND x <> NULL`. A comparison with `NULL` yields **unknown**, not true or false, so the whole expression can be false (when `x` equals one of the values) or unknown, but **never true**. `WHERE` keeps only rows for which the condition is true, so as soon as the subquery returns one `NULL`, every outer row is rejected.\n\nThis is standard three-valued logic and behaves the same in PostgreSQL and Oracle.\n\nThe robust form is `NOT EXISTS`, which asks whether a matching row exists and is unaffected by `NULL`s:\n\n```sql\nAND NOT EXISTS (\n    SELECT 1 FROM referral r\n    WHERE r.referred_customer_id = c.id\n      AND r.referrer_status = \'BLOCKED\'\n)\n```\n\nAdding `AND r.referred_customer_id IS NOT NULL` to the subquery also fixes the result, but it leaves a trap for the next nullable column.',
    productionImplications:
      'The failure is silent: no error, just an empty or shrunken result, and it is triggered by data, not by a deployment, so it tends to be found by a business user days later. Treat `NOT IN (subquery)` as a code review finding unless the column is declared `NOT NULL`. There is also a performance reason in PostgreSQL: `NOT EXISTS` can be planned as an anti-join, whereas `NOT IN` with a subquery runs as a subplan that is hashed only while it fits in `work_mem` and otherwise is rescanned for every outer row.',
    misconceptions: [
      {
        claim: 'NULL values in an IN list are simply ignored.',
        correction:
          'That is the effect for `IN`, where one true comparison is enough. For `NOT IN` every comparison must be true, and a comparison with NULL never is.',
      },
      {
        claim: 'NOT IN and NOT EXISTS are equivalent ways to write an anti-join.',
        correction: 'They are equivalent only when neither side can be NULL. With a NULL in the subquery result, NOT IN returns no rows and NOT EXISTS is unaffected.',
      },
    ],
    modelAnswer:
      'It is the not in on line five. Not in is a chain of not-equal comparisons joined with and, and a comparison with null is unknown, so once the subquery returns a single null the predicate can never be true and the where clause drops every row. That matches the timing, because the new referral rows have a null customer id. I would rewrite it as not exists with a correlated subquery, which is null-safe and which PostgreSQL can plan as an anti-join. More generally I avoid not in with a subquery unless the column is declared not null.',
    followUps: [
      {
        prompt: 'What does `SELECT count(*), count(discount), avg(discount) FROM line` return for the discounts 10, NULL and 20, and why does it matter?',
        difficulty: 'intermediate',
        keyPoints: [
          'count(*) is 3, count(discount) is 2, avg(discount) is 15',
          'Aggregates other than count(*) skip NULL inputs; NULL is not treated as zero',
          'An average over "all rows" needs COALESCE(discount, 0) if missing means zero',
          'An aggregate over no non-null input returns NULL, not 0 (except count)',
        ],
      },
      {
        prompt: 'How do unique constraints treat NULL in PostgreSQL and in Oracle, and how do you enforce "at most one row with NULL"?',
        difficulty: 'advanced',
        keyPoints: [
          'PostgreSQL treats NULLs as distinct by default, so a unique column can hold many NULLs',
          'PostgreSQL 15 added UNIQUE NULLS NOT DISTINCT to allow only one',
          'Oracle does not index entries whose indexed columns are all NULL, so a single-column unique constraint also allows many NULLs; in a multi-column key the non-null parts must still be unique',
          'Before PostgreSQL 15, use a partial unique index or a unique index on an expression such as COALESCE',
        ],
      },
    ],
    prerequisites: ['NULL and three-valued logic', 'Subqueries'],
    versions: [
      { tech: 'PostgreSQL', range: 'all supported versions', note: 'Standard SQL semantics; also applies to Oracle Database.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Subquery Expressions, NOT IN', url: 'https://www.postgresql.org/docs/current/functions-subquery.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Comparison Functions and Operators', url: 'https://www.postgresql.org/docs/current/functions-comparison.html', kind: 'official' },
    ],
    hints: ['What does `1 <> NULL` evaluate to?', 'Which rows does `WHERE` keep when the condition is neither true nor false?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-sql-003',
    tags: ['cte', 'materialization', 'predicate-pushdown', 'query-planning', 'postgresql'],
    difficulty: 'advanced',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'A common table expression referenced by two subqueries',
    prompt:
      'PostgreSQL 16. `ledger_entry` has 90 million rows and an index on `(account_id, booked_on)`. A typical account has a few hundred entries. The query below is written exactly as shown, with no `MATERIALIZED` keyword.\n\nWhich statement describes how PostgreSQL executes it?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          WITH entries AS (
              SELECT account_id, booked_on, amount_cents
              FROM ledger_entry
          )
          SELECT
              (SELECT SUM(amount_cents) FROM entries
                WHERE account_id = $1
                  AND booked_on >= DATE '2026-11-01') AS this_month,
              (SELECT SUM(amount_cents) FROM entries
                WHERE account_id = $1
                  AND booked_on >= DATE '2026-10-01'
                  AND booked_on <  DATE '2026-11-01') AS last_month;
        `,
      },
    ],
    options: [
      {
        id: 'inlined',
        text: 'The CTE is folded into each subquery, so each one becomes an index scan on `(account_id, booked_on)` for the requested account.',
        rationale:
          'That is what happens for a side-effect-free CTE that is referenced **once**, or when `NOT MATERIALIZED` is written. This CTE is referenced twice, so by default it is not folded.',
      },
      {
        id: 'materialized-once',
        text: 'The CTE is computed once over all 90 million rows and kept as a temporary result; each subquery then scans that result and applies its own filters.',
        rationale:
          'Correct. A CTE referenced more than once is materialized by default. The planner does not push the parent query\'s restrictions into a multiply-referenced CTE, so the index on `ledger_entry` cannot be used for the account filter.',
      },
      {
        id: 'pushed-common',
        text: 'The CTE is materialized, but because both references filter on the same `account_id = $1`, the planner pushes that predicate into the CTE and materializes only that account\'s rows.',
        rationale:
          'PostgreSQL does not derive a common restriction from the references and push it down. A materialized CTE is evaluated as written.',
      },
      {
        id: 'twice',
        text: 'The CTE is executed twice, once per reference, each time as a full sequential scan of `ledger_entry`.',
        rationale:
          'A materialized CTE is evaluated once per execution of the parent query and its stored result is shared by all references. Avoiding repeated evaluation is the purpose of materializing it.',
      },
    ],
    answer: 'materialized-once',
    explanation:
      'PostgreSQL decides per CTE whether to **fold** it into the parent query (treat it like a subquery or view) or to **materialize** it (compute it separately and read the stored result through a CTE Scan):\n\n- Up to PostgreSQL 11, every CTE was materialized. CTEs were an "optimization fence".\n- From PostgreSQL 12, a CTE that is non-recursive, has no side effects and is referenced **exactly once** is folded automatically. A CTE referenced **more than once** is still materialized by default.\n- `AS MATERIALIZED` and `AS NOT MATERIALIZED` override the default.\n\nHere `entries` is referenced twice. PostgreSQL scans all of `ledger_entry`, stores 90 million rows (spilling to temporary files once the result exceeds `work_mem`), and each subquery filters that stored result. The index is never considered for `account_id = $1`, because restrictions from the parent are not pushed into a materialized CTE.\n\nEither of these makes it an index scan of a few hundred entries:\n\n- write `WITH entries AS NOT MATERIALIZED (...)`, so both references are folded and optimized separately;\n- or put the account filter inside the CTE, which also keeps the single evaluation.',
    productionImplications:
      'Because the rule depends on the number of references, a harmless-looking edit, such as using an existing CTE a second time, can change a millisecond query into one that reads the whole table and writes gigabytes of temporary files. Watch `temp_files` and `temp_bytes` in `pg_stat_database` and enable `log_temp_files`. In `EXPLAIN`, a `CTE Scan` node with a filter that removes most rows is the sign. Materialization remains useful on purpose: to compute an expensive subresult once, or to stop the planner from merging a subquery when its estimates are poor. Teams upgrading from PostgreSQL 11 should check queries that relied on the old fence behaviour.',
    misconceptions: [
      {
        claim: 'Since PostgreSQL 12, CTEs are always inlined, so a CTE is just a readable way to write a subquery.',
        correction: 'Only a non-recursive, side-effect-free CTE that is referenced once is folded by default. Referenced twice, it is materialized unless NOT MATERIALIZED is specified.',
      },
      {
        claim: 'CTEs are always an optimization fence in PostgreSQL.',
        correction: 'That was true up to version 11. Do not carry rewrite rules from old versions forward without checking the plan.',
      },
    ],
    modelAnswer:
      'The CTE is referenced twice, so PostgreSQL materializes it: it scans the whole ledger table once, stores the result, and each subquery filters the stored rows. The account filter is not pushed down, so the index is not used. Since version twelve a CTE is folded into the parent only if it is non-recursive, side-effect-free and referenced once; before twelve it was always a fence. I would fix this by adding not materialized, or by moving the account filter into the CTE, and I would confirm in the plan that the CTE scan has turned into index scans.',
    followUps: [
      {
        prompt: 'When would you deliberately write AS MATERIALIZED?',
        difficulty: 'advanced',
        keyPoints: [
          'An expensive subresult is used several times and each use needs most of it',
          'To make the planner evaluate a selective step first when its row estimates lead to a bad join order',
          'To evaluate a volatile function or a row-locking read once',
          'Trade-off: no predicate pushdown and no index use on the stored result',
        ],
      },
      {
        prompt: 'A CTE contains `UPDATE ... RETURNING`. How does that change evaluation, and what do other parts of the statement see?',
        difficulty: 'expert',
        keyPoints: [
          'A data-modifying CTE is always executed exactly once and to completion, whether or not its output is read',
          'All parts of the statement run on the same snapshot, so the main query does not see the updated rows in the table',
          'The changes are visible only through the RETURNING output',
          'Updating the same row twice within one statement is not supported and has unpredictable results',
        ],
      },
    ],
    prerequisites: ['Common table expressions', 'Predicate pushdown', 'Reading EXPLAIN output'],
    versions: [
      { tech: 'PostgreSQL', range: '12+', note: 'Automatic folding of singly referenced CTEs and the MATERIALIZED keywords were added in 12.' },
      { tech: 'PostgreSQL', range: '11 and earlier', note: 'Every CTE is materialized.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: WITH Queries, Common Table Expression Materialization', url: 'https://www.postgresql.org/docs/current/queries-with.html', kind: 'official' },
      { title: 'PostgreSQL documentation: SELECT, WITH Clause', url: 'https://www.postgresql.org/docs/current/sql-select.html', kind: 'official' },
    ],
    hints: ['Count how many times the CTE name appears after its definition.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-sql-004',
    tags: ['outer-join', 'left-join', 'null-semantics', 'aggregation', 'sql'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Counting paid orders per customer with an outer join',
    prompt:
      'The script runs two queries that differ only in where the condition on `status` is placed. It uses SQLite through Python\'s `sqlite3` module, but both queries are standard SQL and return the same rows on PostgreSQL and Oracle.\n\nWhat does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'paid_orders.py',
        code: code`
          import sqlite3

          db = sqlite3.connect(":memory:")
          db.executescript("""
              CREATE TABLE customer (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
              CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL);
              INSERT INTO customer VALUES (1, 'ana'), (2, 'ben'), (3, 'chloe');
              INSERT INTO orders VALUES (10, 1, 'PAID'), (11, 1, 'CANCELLED'), (12, 2, 'CANCELLED');
          """)

          in_where = """
              SELECT c.name, COUNT(o.id)
              FROM customer c
              LEFT JOIN orders o ON o.customer_id = c.id
              WHERE o.status = 'PAID'
              GROUP BY c.name
              ORDER BY c.name
          """
          in_on = """
              SELECT c.name, COUNT(o.id)
              FROM customer c
              LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
              GROUP BY c.name
              ORDER BY c.name
          """
          print(db.execute(in_where).fetchall())
          print(db.execute(in_on).fetchall())
        `,
        expectedOutput: "[('ana', 1)]\n[('ana', 1), ('ben', 0), ('chloe', 0)]\n",
      },
    ],
    options: [
      {
        id: 'where-filters',
        text: "`[('ana', 1)]` then `[('ana', 1), ('ben', 0), ('chloe', 0)]`",
        rationale:
          'Correct. In the first query the `WHERE` clause runs after the join and rejects the NULL-extended rows of ben and chloe, and also ana\'s cancelled order. In the second the condition is part of the join, so every customer is kept and only paid orders are matched.',
      },
      {
        id: 'same',
        text: "`[('ana', 1), ('ben', 0), ('chloe', 0)]` twice",
        rationale:
          'A `LEFT JOIN` keeps unmatched customers only until a later `WHERE` clause filters them out. `o.status = \'PAID\'` is NULL for the NULL-extended rows, so the first query drops them.',
      },
      {
        id: 'swapped',
        text: "`[('ana', 1), ('ben', 0), ('chloe', 0)]` then `[('ana', 1)]`",
        rationale:
          'This swaps the two behaviours. A condition in the `ON` clause decides which orders match; it never removes rows from the preserved (left) side of the join.',
      },
      {
        id: 'count-star',
        text: "`[('ana', 1)]` then `[('ana', 1), ('ben', 1), ('chloe', 1)]`",
        rationale:
          'That would be `COUNT(*)`, which counts the NULL-extended row of each customer without a match. `COUNT(o.id)` counts only non-NULL values, so customers without a paid order get 0.',
      },
      {
        id: 'all-orders',
        text: "`[('ana', 1)]` then `[('ana', 2), ('ben', 1), ('chloe', 0)]`",
        rationale:
          'The `ON` clause includes `o.status = \'PAID\'`, so cancelled orders do not match and are not counted.',
      },
    ],
    answer: 'where-filters',
    explanation:
      'The logical order of evaluation explains both results: `FROM` and the joins are evaluated first, then `WHERE`, then `GROUP BY`.\n\n**First query.** The `LEFT JOIN` produces ana with order 10 (PAID), ana with order 11 (CANCELLED), ben with order 12 (CANCELLED), and chloe with NULLs in every `orders` column. Then `WHERE o.status = \'PAID\'` keeps only rows where the condition is true. For chloe it is NULL (unknown), for the cancelled orders it is false. One row remains: `(ana, 1)`. The outer join has effectively become an inner join.\n\n**Second query.** The condition is part of the join. An order matches a customer only if it belongs to them **and** is paid. Customers without such an order still appear once, with NULLs, because that is what a left join guarantees. `COUNT(o.id)` ignores NULLs, so ben and chloe get 0.\n\nThe rule: for an outer join, conditions on the **optional** side belong in `ON` if they define what counts as a match; in `WHERE` they filter the joined result and discard the unmatched rows. Conditions on the preserved side behave the same in either place for an inner join, but not for an outer one.',
    productionImplications:
      'This is one of the most common defects in reports: "customers with their paid order count" silently loses everyone with zero, and nobody notices until a total does not reconcile. Code review should flag any `WHERE` condition on a column of the optional side of a `LEFT JOIN` other than `IS NULL` checks (which deliberately implement an anti-join). Query builders and ORMs produce the same bug when a filter is added to a joined association, so check the generated SQL.',
    misconceptions: [
      {
        claim: 'A LEFT JOIN always returns every row of the left table.',
        correction:
          'The join does, but a later `WHERE` condition on the right table removes the NULL-extended rows, turning it into an inner join in effect.',
      },
      {
        claim: 'COUNT(o.id) and COUNT(*) give the same result after a join.',
        correction:
          '`COUNT(*)` counts rows, including the NULL-extended row of an unmatched customer. `COUNT(o.id)` counts non-NULL values, so it returns 0 for that customer.',
      },
    ],
    modelAnswer:
      'The first query prints only ana with one, and the second prints ana one, ben zero and chloe zero. In the first, the where clause is applied after the left join, and o.status equals paid is unknown for the null-extended rows and false for cancelled orders, so ben and chloe disappear and the outer join behaves like an inner join. In the second, the status condition is part of the join, so it only decides which orders match, every customer is preserved, and count of o.id counts zero for those without a paid order.',
    followUps: [
      {
        prompt: 'How would you list the customers who have **no** paid order, and why is `WHERE o.status <> \'PAID\'` the wrong way?',
        difficulty: 'intermediate',
        keyPoints: [
          'LEFT JOIN ... ON o.customer_id = c.id AND o.status = \'PAID\' WHERE o.id IS NULL, or NOT EXISTS with the same condition',
          'o.status <> \'PAID\' returns customers who have some non-paid order, including ana, and drops customers with no orders',
          'NOT EXISTS is the clearest anti-join and is NULL-safe',
        ],
      },
      {
        prompt: 'Does the placement of a condition on the **left** table (`c.name = \'ben\'`) matter in the same way?',
        difficulty: 'intermediate',
        keyPoints: [
          'In WHERE it filters customers as expected',
          'In the ON clause of a LEFT JOIN it does not remove customers; it only prevents matches for customers other than ben, so all customers still appear',
          'For inner joins ON and WHERE conditions are interchangeable',
        ],
      },
    ],
    prerequisites: ['Outer joins', 'NULL and three-valued logic', 'Aggregate functions'],
    versions: [
      { tech: 'PostgreSQL', range: 'all supported versions', note: 'Standard SQL semantics; the same on Oracle Database and SQLite.' },
      { tech: 'Python', range: '3.11+', note: 'The snippet uses the standard sqlite3 module.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Table Expressions, Joined Tables', url: 'https://www.postgresql.org/docs/current/queries-table-expressions.html', kind: 'official' },
      { title: 'Oracle Database 19c SQL Language Reference: SELECT (outer joins)', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/sqlrf/SELECT.html', kind: 'official' },
    ],
    hints: ['Which runs first: the join or the `WHERE` clause?', 'What is `NULL = \'PAID\'`?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-sql-005',
    tags: ['window-functions', 'gaps-and-islands', 'row-number', 'dense-rank', 'sql'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Login streaks computed with a row number',
    prompt:
      'The script computes login streaks (runs of consecutive days) for user 7 with the "gaps and islands" technique. `day_no` counts days since the account was created, and the user logged in twice on day 3. The query is standard SQL and gives the same result on PostgreSQL and Oracle; the script uses SQLite through Python\'s `sqlite3` module.\n\nWhat does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'streaks.py',
        code: code`
          import sqlite3

          db = sqlite3.connect(":memory:")
          db.execute("CREATE TABLE login (user_id INTEGER NOT NULL, day_no INTEGER NOT NULL)")
          db.executemany(
              "INSERT INTO login VALUES (7, ?)",
              [(1,), (2,), (3,), (3,), (4,), (6,), (7,)],
          )

          streaks = """
              SELECT MIN(day_no), MAX(day_no), COUNT(*)
              FROM (
                  SELECT day_no,
                         day_no - ROW_NUMBER() OVER (ORDER BY day_no) AS grp
                  FROM login
                  WHERE user_id = 7
              ) t
              GROUP BY grp
              ORDER BY MIN(day_no)
          """
          for row in db.execute(streaks):
              print(row)
        `,
        expectedOutput: '(1, 7, 5)\n(3, 4, 2)\n',
      },
    ],
    options: [
      {
        id: 'broken',
        text: '`(1, 7, 5)` then `(3, 4, 2)`',
        rationale:
          'Correct. The duplicate day 3 consumes a row number, so every later row gets a group value one lower. Days 3 and 4 form group -1, while days 6 and 7 fall back to group 0 and are merged with days 1 to 3.',
      },
      {
        id: 'intended',
        text: '`(1, 4, 5)` then `(6, 7, 2)`',
        rationale:
          'These are the intended streaks, but `ROW_NUMBER` gives the two day-3 rows different numbers, which shifts the group value. `DENSE_RANK` would produce this result.',
      },
      {
        id: 'distinct-days',
        text: '`(1, 4, 4)` then `(6, 7, 2)`',
        rationale:
          'The query neither removes duplicate days nor counts distinct days; `COUNT(*)` counts rows. And the duplicate breaks the grouping before any counting happens.',
      },
      {
        id: 'three-groups',
        text: '`(1, 3, 3)`, then `(3, 4, 2)`, then `(6, 7, 2)`',
        rationale:
          'Days 6 and 7 get group value 0, the same as days 1 to 3, because the gap at day 5 and the duplicate at day 3 cancel out. They are aggregated into the first group.',
      },
      {
        id: 'nondeterministic',
        text: 'The output changes between runs, because the two day-3 rows have no tiebreaker in the window ordering.',
        rationale:
          'The order of the two day-3 rows is indeed arbitrary, but they are identical: whichever gets number 3 or 4, the group values are 0 and -1. The aggregated result is deterministic.',
      },
    ],
    answer: 'broken',
    explanation:
      'The technique relies on a simple fact: within a run of consecutive values, the value and a row number grow at the same rate, so `value - row_number` is constant inside a run and changes after every gap.\n\nComputed row by row:\n\n```\nday_no  row_number  grp\n1       1            0\n2       2            0\n3       3            0\n3       4           -1\n4       5           -1\n6       6            0\n7       7            0\n```\n\nThe duplicate day 3 takes a row number without advancing `day_no`, which lowers the group value by one for every later row. The gap after day 4 raises it by one again. Days 6 and 7 therefore return to group 0 and are merged with days 1 to 3: `MIN = 1, MAX = 7, COUNT = 5`. Days 3 and 4 form group -1.\n\nTwo correct versions:\n\n- `day_no - DENSE_RANK() OVER (ORDER BY day_no)`: equal values share a rank, so duplicates do not shift the group. The result is `(1, 4, 5)` and `(6, 7, 2)`, with the count still including the duplicate row; use `COUNT(DISTINCT day_no)` to count days.\n- Deduplicate first (`SELECT DISTINCT day_no ...`) and then apply `ROW_NUMBER`.\n\nWith dates instead of integers, the same idea is `login_date - ROW_NUMBER() ...` with the date arithmetic of the database (`date - integer` in both PostgreSQL and Oracle).',
    productionImplications:
      'Gaps-and-islands queries are used for streaks, session detection, uptime windows and contiguous ID ranges. They pass tests built from clean data and break on the duplicates real data contains (double events, retries, two logins per day). The failure is not an error but plausible-looking wrong numbers, and here a streak that spans a gap. Make the uniqueness assumption explicit: deduplicate, use `DENSE_RANK`, or enforce uniqueness with a constraint on `(user_id, day_no)` if one row per day is the model.',
    misconceptions: [
      {
        claim: 'ROW_NUMBER, RANK and DENSE_RANK are interchangeable when the data has no meaningful ties.',
        correction:
          'Duplicates in the ordering column are ties whether or not they are meaningful. Any arithmetic on the row number, such as gaps and islands, depends on how ties are numbered.',
      },
      {
        claim: 'A window function without a tiebreaker makes the whole query nondeterministic.',
        correction:
          'Only results that depend on which of the tied rows gets which number are nondeterministic. Here the tied rows are identical, so the aggregate is stable.',
      },
    ],
    modelAnswer:
      'It prints one to seven with five rows, then three to four with two rows. The group key is day minus row number, which is constant inside a run of consecutive days. But the duplicate login on day three consumes a row number, so from there the key drops by one: days three and four get minus one. Then the gap at day five raises it back to zero, so days six and seven land in the same group as days one to three. The fix is dense rank instead of row number, or deduplicating the days first, which gives one to four and six to seven.',
    followUps: [
      {
        prompt: 'Rewrite the query to report each streak with its number of distinct days, and say what you would change if a streak may tolerate a one-day gap.',
        difficulty: 'advanced',
        keyPoints: [
          'Use day_no - DENSE_RANK() OVER (ORDER BY day_no), and COUNT(DISTINCT day_no) per group',
          'For a tolerated gap, compare each day with the previous one using LAG and start a new streak when the difference exceeds 2',
          'A running SUM of the "new streak" flags gives the group id',
          'Partition by user_id when computing for all users at once',
        ],
      },
      {
        prompt: 'The same query must run over 2 billion login rows for all users. What does the plan need, and how would you make it efficient on PostgreSQL?',
        difficulty: 'expert',
        keyPoints: [
          'PARTITION BY user_id ORDER BY day_no needs rows sorted by (user_id, day_no): an index on those columns or a large sort spilling to disk',
          'Deduplicate early, ideally with a unique constraint on (user_id, day_no) so the data is already one row per day',
          'Consider incremental maintenance: store current streak per user and update it on each login instead of recomputing',
          'Parallel query and work_mem affect the sort; monitor temp file usage',
        ],
      },
    ],
    prerequisites: ['Window functions', 'ROW_NUMBER, RANK and DENSE_RANK', 'GROUP BY'],
    versions: [
      { tech: 'PostgreSQL', range: '8.4+', note: 'Standard window functions; the same result on Oracle Database and SQLite 3.25+.' },
      { tech: 'Python', range: '3.11+', note: 'The bundled SQLite supports window functions.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Window Functions', url: 'https://www.postgresql.org/docs/current/functions-window.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Tutorial, Window Functions', url: 'https://www.postgresql.org/docs/current/tutorial-window.html', kind: 'official' },
    ],
    hints: ['Write down `day_no`, the row number and their difference for each of the seven rows.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-sql-006',
    tags: ['empty-string', 'null-semantics', 'oracle', 'postgresql', 'portability'],
    difficulty: 'intermediate',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Empty middle names on two databases',
    prompt:
      'The same application writes to Oracle Database 19c and to PostgreSQL 16. The nullable column `customer.middle_name` (`VARCHAR2(50)` on Oracle, `varchar(50)` on PostgreSQL) receives three rows: one with `\'Maria\'`, one inserted with the empty string `\'\'`, and one inserted with `NULL`.\n\nWhat do the two queries return on each database?',
    exhibits: [
      {
        id: 'queries',
        kind: 'code',
        language: 'sql',
        title: 'Queries',
        code: code`
          SELECT COUNT(*) FROM customer WHERE middle_name = '';      -- query 1
          SELECT COUNT(*) FROM customer WHERE middle_name IS NULL;   -- query 2
        `,
      },
    ],
    options: [
      {
        id: 'oracle-null',
        text: 'Oracle: 0 and 2. PostgreSQL: 1 and 1.',
        rationale:
          'Correct. Oracle stores the empty string as NULL, so two rows are NULL, and `middle_name = \'\'` compares with NULL and is never true. PostgreSQL keeps `\'\'` as a distinct, non-NULL value.',
      },
      {
        id: 'same',
        text: 'Oracle: 1 and 1. PostgreSQL: 1 and 1.',
        rationale:
          'That is the standard SQL behaviour, which PostgreSQL follows. Oracle treats a character value of length zero as NULL, so it cannot store an empty string at all.',
      },
      {
        id: 'both-null',
        text: 'Oracle: 0 and 2. PostgreSQL: 0 and 2.',
        rationale:
          'PostgreSQL does not convert empty strings. `\'\' IS NULL` is false there, and `\'\' = \'\'` is true.',
      },
      {
        id: 'oracle-matches-both',
        text: 'Oracle: 2 and 2. PostgreSQL: 1 and 1.',
        rationale:
          'In Oracle the literal `\'\'` in the query is NULL as well, so query 1 compares with NULL, which yields unknown for every row. It matches nothing, not every NULL row.',
      },
      {
        id: 'oracle-error',
        text: 'Oracle rejects the insert of `\'\'` with ORA-01400; the other counts are 0 and 1. PostgreSQL: 1 and 1.',
        rationale:
          'ORA-01400 ("cannot insert NULL") would occur only if the column were `NOT NULL`. The column is nullable, so the insert succeeds and stores NULL.',
      },
    ],
    answer: 'oracle-null',
    explanation:
      'Oracle documents that it **treats a character value with a length of zero as NULL**, and recommends not relying on this, because it may change. The empty string literal in an `INSERT` stores NULL, and the literal `\'\'` in a query is NULL too.\n\nOn Oracle:\n\n- Query 1 is effectively `middle_name = NULL`, which is unknown for every row: **0**.\n- Query 2 finds the row inserted with `NULL` and the row inserted with `\'\'`: **2**.\n\nOn PostgreSQL, following the SQL standard, `\'\'` is a string of length zero, distinct from NULL:\n\n- Query 1 finds the row with `\'\'`: **1**.\n- Query 2 finds only the row inserted with `NULL`: **1**.\n\nConsequences reach further than counts:\n\n- A `NOT NULL` column accepts `\'\'` on PostgreSQL and rejects it on Oracle.\n- A unique constraint allows only one `\'\'` on PostgreSQL, while on Oracle the values are NULL, so a single-column unique constraint does not restrict them.\n- Concatenation differs: on Oracle `\'a\' || NULL` is `\'a\'`, on PostgreSQL it is NULL; use `concat()` or `COALESCE` for portable code.',
    productionImplications:
      'Applications that run on both databases, or that migrate from Oracle to PostgreSQL, need one explicit rule for "no value": usually store NULL and normalise empty input to NULL at the boundary (or the other way round, enforced by a `CHECK (middle_name <> \'\')` on PostgreSQL). Otherwise reports, uniqueness checks and filters disagree between environments. During a migration, look for code that relies on Oracle\'s behaviour, such as `WHERE col IS NULL` meant to also catch empty input, or concatenations with nullable columns.',
    misconceptions: [
      {
        claim: 'NULL and the empty string are the same thing in SQL.',
        correction:
          'In standard SQL and PostgreSQL they are different values. Oracle is the exception, and it documents that this behaviour may change.',
      },
      {
        claim: 'WHERE col = \'\' finds rows with empty values on every database.',
        correction:
          'On Oracle the literal is NULL, so the predicate never matches. Use `IS NULL` there, and decide on one representation of "empty" for portable code.',
      },
    ],
    modelAnswer:
      'On Oracle it is zero and two, on PostgreSQL one and one. Oracle treats a zero-length character string as null, so the row inserted with an empty string is stored as null, and the literal empty string in query one is also null, so that comparison never matches. PostgreSQL follows the standard: the empty string is a real value, distinct from null. In a migration or a dual-database application I would normalise empty input to null at the boundary, and check not null and unique constraints and string concatenation, which also behave differently.',
    followUps: [
      {
        prompt: 'A column `email VARCHAR2(200) NOT NULL` on Oracle is migrated to PostgreSQL as `varchar(200) NOT NULL`. Which inputs behave differently afterwards, and how do you keep the old behaviour?',
        difficulty: 'intermediate',
        keyPoints: [
          'On Oracle an empty string violates NOT NULL (ORA-01400); on PostgreSQL it is accepted',
          'Add CHECK (email <> \'\') on PostgreSQL, or normalise empty input to NULL in the application',
          'Also review unique constraints, since several empty strings would now collide',
        ],
      },
      {
        prompt: 'How do NULLs in a single-column unique constraint behave on Oracle and PostgreSQL, and what option does PostgreSQL 15 add?',
        difficulty: 'advanced',
        keyPoints: [
          'Both allow many NULLs: PostgreSQL treats NULLs as distinct; Oracle does not index all-NULL keys',
          'PostgreSQL 15 adds UNIQUE NULLS NOT DISTINCT, which allows only one NULL',
          'On Oracle, empty strings become NULLs and therefore never collide in a single-column unique constraint',
        ],
      },
    ],
    prerequisites: ['NULL and three-valued logic', 'String data types'],
    versions: [
      { tech: 'Oracle Database', range: '19c and later', note: 'Zero-length character values are treated as NULL; Oracle states this may change.' },
      { tech: 'PostgreSQL', range: 'all supported versions' },
    ],
    references: [
      { title: 'Oracle Database 19c SQL Language Reference: Nulls', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/sqlrf/Nulls.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Comparison Functions and Operators', url: 'https://www.postgresql.org/docs/current/functions-comparison.html', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-sql-007',
    tags: ['query-evaluation-order', 'window-functions', 'group-by', 'sql', 'oracle', 'postgresql'],
    difficulty: 'foundational',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'The logical order of the clauses of a SELECT',
    prompt:
      'A query uses every clause below. The optimizer may execute it in any physical order, but the result must be as if the clauses were applied in the logical order defined by SQL, which PostgreSQL and Oracle both follow.\n\nPut the clauses in that logical order.',
    items: [
      { id: 'from', text: '`FROM` and the joins build the input rows' },
      { id: 'where', text: '`WHERE` filters individual rows' },
      { id: 'group', text: '`GROUP BY` forms groups and computes aggregates' },
      { id: 'having', text: '`HAVING` filters groups' },
      { id: 'window', text: 'Window functions in the select list are computed' },
      { id: 'distinct', text: '`DISTINCT` removes duplicate result rows' },
      { id: 'order', text: '`ORDER BY` sorts the result' },
      { id: 'limit', text: '`LIMIT` / `FETCH FIRST n ROWS ONLY` keeps the first rows' },
    ],
    order: ['from', 'where', 'group', 'having', 'window', 'distinct', 'order', 'limit'],
    explanation:
      'The logical order answers many "why does this not work" questions:\n\n1. **`FROM` and joins** produce the rows everything else works on.\n2. **`WHERE`** runs on single rows, before grouping. That is why it cannot contain aggregates (use `HAVING`) and cannot reference a select-list alias (the select list has not been computed yet).\n3. **`GROUP BY`** collapses rows into groups and computes aggregates.\n4. **`HAVING`** filters groups and may use aggregates.\n5. **Window functions** are computed over the rows that remain after grouping and `HAVING`. So a window function can take an aggregate as its argument (`SUM(SUM(amount)) OVER ()`), but a window function cannot be used in `WHERE`, `GROUP BY` or `HAVING`; filtering on `ROW_NUMBER()` needs a subquery or CTE.\n6. **`DISTINCT`** applies to the computed select list, including window function results. `SELECT DISTINCT x, ROW_NUMBER() OVER ()` removes nothing, because every row number differs.\n7. **`ORDER BY`** sorts and can reference select-list aliases.\n8. **`LIMIT` / `FETCH FIRST`** comes last, so it returns the first rows of the sorted result.\n\nOracle\'s older `ROWNUM` breaks this intuition: it is assigned as rows pass the `WHERE` clause, **before** `ORDER BY`, so `WHERE ROWNUM <= 10 ORDER BY created_at DESC` returns ten arbitrary rows, sorted. `FETCH FIRST 10 ROWS ONLY` (Oracle 12c and later) or a subquery with `ORDER BY` gives the intended top ten.',
    productionImplications:
      'Knowing the logical order prevents a family of bugs: filtering on window functions in the wrong place, `DISTINCT` that seems to have no effect, pagination that returns arbitrary rows, and Oracle `ROWNUM` queries that sort only a random sample. When rewriting a query for performance, keep the logical semantics: pushing a filter below a window function or a `LIMIT` changes the result unless the filter is on the partition key.',
    misconceptions: [
      {
        claim: 'SQL clauses run in the order they are written, starting with SELECT.',
        correction:
          'The select list is evaluated after `FROM`, `WHERE`, `GROUP BY` and `HAVING`. Its aliases are therefore not visible in `WHERE`, but they are visible in `ORDER BY`.',
      },
      {
        claim: 'In Oracle, WHERE ROWNUM <= 10 ORDER BY x returns the top ten rows by x.',
        correction:
          '`ROWNUM` is assigned before the sort. Use `FETCH FIRST 10 ROWS ONLY` or apply `ROWNUM` to an ordered subquery.',
      },
    ],
    modelAnswer:
      'From and the joins come first, then where on individual rows, then group by with the aggregates, then having on the groups. After that the window functions are computed on the grouped rows, then distinct is applied to the select list, then order by, and finally limit or fetch first. That order explains why I cannot filter on a window function or an alias in where, why I need a subquery to keep row number one, and why Oracle rownum combined with order by in the same query does not give a top-N.',
    followUps: [
      {
        prompt: 'Why does `SELECT customer_id, ROW_NUMBER() OVER (...) AS rn FROM orders WHERE rn = 1` fail, and what are two correct ways to keep the first row per customer?',
        difficulty: 'intermediate',
        keyPoints: [
          'WHERE is evaluated before the select list and the window functions, so rn does not exist there',
          'Wrap the query in a subquery or CTE and filter rn = 1 outside',
          'PostgreSQL: SELECT DISTINCT ON (customer_id) ... ORDER BY customer_id, created_at DESC',
          'Some databases offer QUALIFY, but neither PostgreSQL nor Oracle 19c does',
        ],
      },
      {
        prompt: 'An optimizer moves a filter on `region` below a window function `ROW_NUMBER() OVER (PARTITION BY region ORDER BY total DESC)`. When is that legal, and when would it change the result?',
        difficulty: 'advanced',
        keyPoints: [
          'Legal when the filter is on the partition key: it removes whole partitions and leaves row numbers inside the others unchanged',
          'A filter on a non-partition column changes which rows are numbered, so the numbers change',
          'PostgreSQL pushes down quals on partition keys of a window subquery for this reason',
        ],
      },
    ],
    prerequisites: ['SELECT statement structure', 'Aggregates and window functions'],
    versions: [
      { tech: 'PostgreSQL', range: 'all supported versions' },
      { tech: 'Oracle Database', range: '12c and later', note: 'FETCH FIRST n ROWS ONLY is available from 12c; ROWNUM is assigned before ORDER BY.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: SELECT, Description', url: 'https://www.postgresql.org/docs/current/sql-select.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Tutorial, Window Functions', url: 'https://www.postgresql.org/docs/current/tutorial-window.html', kind: 'official' },
      { title: 'Oracle Database 19c SQL Language Reference: SELECT', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/sqlrf/SELECT.html', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-sql-008',
    tags: ['data-modeling', 'eav', 'jsonb', 'json', 'denormalization', 'oracle', 'postgresql'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Storing category-specific product attributes',
    prompt:
      'An online shop sells 20 million products in about 300 categories. Each category has its own attributes: screen size and panel type for televisions, fabric and fit for shirts, voltage for power tools. Product managers add or change attributes every week without a developer. Shoppers filter by two or three attributes within a category, and some attributes need validation (allowed values, units, ranges).\n\nThe catalogue runs on PostgreSQL 16; a sister team will build the same on Oracle Database 19c. Compare the main ways to model the attributes, recommend one, and explain how you would index, validate and evolve it.',
    rubric: [
      { id: 'options', text: 'Describes at least three models with their trade-offs: entity-attribute-value rows, a JSON document column, a wide sparse table, and a table per category', weight: 3, level: 'must' },
      { id: 'eav-cost', text: 'Explains the costs of EAV: no native types or constraints per attribute, one join or pivot per filtered attribute, and rough planner estimates, because statistics are kept per column', weight: 2, level: 'must' },
      { id: 'per-category-cost', text: 'Explains that a table or columns per category means DDL and migrations for every weekly change, which conflicts with the no-developer requirement', weight: 2, level: 'must' },
      { id: 'hybrid', text: 'Recommends a hybrid: common, always-present attributes (sku, category, price, status) as typed columns, and category-specific attributes in a JSON column, with an attribute-definition table as metadata', weight: 3, level: 'must' },
      { id: 'pg-indexing', text: 'PostgreSQL indexing: jsonb with a GIN index for containment filters, plus expression B-tree indexes for range filters and hot attributes (composite with the category column, or partial only for a few very large categories)', weight: 2, level: 'senior' },
      { id: 'oracle', text: 'Oracle 19c: JSON stored in a VARCHAR2, CLOB or BLOB column with an IS JSON check constraint, JSON_VALUE function-based indexes and a JSON search index; native JSON type only from 21c', weight: 2, level: 'senior' },
      { id: 'validation', text: 'Validates values against the attribute definitions in the application or write path, with database CHECK constraints for invariants that must never break', weight: 2, level: 'senior' },
      { id: 'statistics', text: 'Notes that PostgreSQL keeps statistics per column and per index expression, not per key inside a JSON document, so estimates for JSON filters are rough unless the expression has an index or extended statistics', weight: 1, level: 'senior' },
      { id: 'evolution', text: 'Plans attribute evolution: renames and type changes as expand-and-contract with batched backfills, and the write amplification of rewriting whole documents', weight: 2, level: 'staff' },
      { id: 'search', text: 'Considers moving faceted search to a search engine fed from the database by change data capture, keeping the relational store as the source of truth', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Chooses EAV by default without discussing query cost and the loss of types and constraints',
      'Proposes weekly ALTER TABLE per category without addressing migrations and locking',
      'Claims JSON columns cannot be indexed',
      'Ignores validation of attribute values',
    ],
    explanation:
      '**The options.**\n\n- **Entity-attribute-value** (`product_attribute(product_id, attribute_id, value)`): fully flexible and easy to add attributes to, but every value is text or a set of typed value columns, constraints per attribute are impossible, a filter on three attributes is three joins or a pivot, and the value column mixes every attribute, so per-column statistics cannot describe one attribute and the planner\'s estimates for such joins are rough. Reconstructing a product means aggregating many rows.\n- **Table per category, or columns per category in a wide table**: proper types, constraints and statistics, but every attribute change is a schema migration, which contradicts the requirement that product managers change attributes weekly. A single wide table with hundreds of mostly NULL columns also becomes hard to manage.\n- **JSON document column** (`attributes jsonb`): flexible like EAV, one row per product, readable, and indexable. Types and constraints are not enforced by the database unless you add checks.\n\n**A sound recommendation** is a hybrid. Columns for what every product has and what queries join or sort on (`sku`, `category_id`, `price`, `status`, `brand_id`), and a `jsonb` column for category-specific attributes. An `attribute_definition` table (category, key, type, unit, allowed values, filterable) drives validation in the write path and the filter UI.\n\n**Indexing on PostgreSQL.** A GIN index on `attributes` (the `jsonb_path_ops` operator class is usually much smaller but has no key-existence operators) serves containment filters such as `attributes @> \'{"panel": "OLED"}\'`. GIN does not serve ranges (the operators it supports are containment, key existence and the jsonpath match operators), so for "screen size between 50 and 65" add an expression index. Lead with the category so that one index serves every category: `CREATE INDEX ON product (category_id, ((attributes->>\'screen_in\')::numeric))`. A partial index for one very large category (`... WHERE category_id = 17`) is smaller, but PostgreSQL warns against creating many non-overlapping partial indexes, one per category, because the planner must test each one; with 300 categories prefer the composite index. Queries must use the same expression. After `ANALYZE`, PostgreSQL also keeps statistics for the expression of an expression index, and from PostgreSQL 14 `CREATE STATISTICS` can collect them for an expression without an index.\n\n**On Oracle 19c**, JSON is stored in `VARCHAR2`, `CLOB` or `BLOB` with an `IS JSON` check constraint; queries use `JSON_VALUE`, `JSON_EXISTS` and dot notation; indexing uses function-based indexes on `JSON_VALUE(... RETURNING NUMBER)` and a JSON search index for ad hoc filters. A native `JSON` data type exists from Oracle 21c.\n\n**Evolution.** Renaming a key or changing a type is an expand-and-contract change: read both forms, backfill in batches, then remove the old key. An update that changes the document writes a new row version with a complete new copy of the `jsonb` value (including its out-of-line TOAST storage when it is large), so backfills create WAL and dead tuples proportional to document size. Updates to other columns leave an unchanged TOASTed value in place.\n\n**Search at scale.** If faceted search with counts across many attributes becomes central, a search engine fed by change data capture often serves it better, with the database as the source of truth.',
    productionImplications:
      'The model decides where validation lives and how expensive change is. With JSON, the database no longer guards attribute types, so the write path must validate against the definitions, and data quality needs monitoring (counts of values that fail current rules). Index only filterable attributes, measure GIN index size and write overhead, and watch for queries that wrap JSON extraction in casts the indexes do not match. Large documents and frequent partial updates cause write amplification, so keep volatile data such as stock levels out of the document.',
    misconceptions: [
      {
        claim: 'EAV is the normalized and therefore correct relational model for flexible attributes.',
        correction:
          'EAV stores metadata as data. It gives up types, constraints and good statistics, and it makes common queries expensive. It is a trade-off, not a normal form.',
      },
      {
        claim: 'A GIN index on a jsonb column makes every attribute filter fast.',
        correction:
          'GIN serves containment and key-existence operators. Range comparisons on values inside the document need expression indexes on the extracted, cast value.',
      },
    ],
    modelAnswer:
      'I see four options. EAV is maximally flexible, but every value loses its type and constraints, and filtering on three attributes means three joins with bad estimates. A table or columns per category gives types and constraints, but product managers change attributes weekly, so that is a migration every week. A JSON document per product is flexible and indexable but moves validation out of the schema.\n\nI would do a hybrid. The attributes every product has, like sku, category, price, status and brand, are typed columns. Category-specific attributes go into a jsonb column, and an attribute definition table describes each attribute: type, unit, allowed values and whether it is filterable. The write path validates against it.\n\nFor indexing on PostgreSQL, a GIN index with jsonb path ops serves equality-style filters through containment, and for ranges like screen size I add expression indexes on the cast value, with the category as the leading column, or partial for one very large category, because many small partial indexes are a poor substitute for a composite one; an expression index also gets its own planner statistics. On Oracle 19c the same design uses a CLOB or VARCHAR2 with an is json check constraint, JSON_VALUE function-based indexes and a JSON search index; the native JSON type only arrives in 21c.\n\nFor evolution, renames are expand and contract with batched backfills, keeping in mind each update rewrites the whole document. And if faceted search grows, I would feed a search engine through change data capture and keep the database as the source of truth.',
    followUps: [
      {
        prompt: 'Shoppers filter televisions by `screen_in BETWEEN 50 AND 65` and `brand = \'X\'`, stored in `attributes jsonb`. Write the index or indexes you would create on PostgreSQL and the query shape that uses them.',
        difficulty: 'advanced',
        keyPoints: [
          'A GIN index does not serve the range; create a B-tree expression index on ((attributes->>\'screen_in\')::numeric), led by category_id, or partial on the television category if that category is very large',
          'Brand belongs in a regular column if it is common to all products; otherwise containment with GIN or another expression index',
          'The query must repeat the exact expression and the partial predicate (category_id = ...)',
          'ANALYZE also gathers statistics for the indexed expression, improving estimates',
        ],
        modelAnswer:
          'The GIN index helps only with containment, so it does not serve between. I would create a B-tree expression index on the screen size extracted as text and cast to numeric, with category id as the leading column so that one index serves every category. If televisions are one very large category I could instead make it partial on the television category, but I would not create one partial index per category, because the planner has to test each of them. Brand is common to all products, so I would keep it as a typed column with its own index, or include it in a composite expression index if the combination is very common. The query has to use exactly the same expression, attributes arrow-arrow screen in cast to numeric between fifty and sixty-five, and the same category condition, otherwise the planner cannot match the index. After analyze, the expression index also gives the planner statistics for that expression, so the estimates improve.',
      },
      {
        prompt: 'The key `colour` must become `color` in 20 million documents without downtime. How do you roll this out, and what does it cost the database?',
        difficulty: 'expert',
        keyPoints: [
          'Expand: readers accept both keys, writers write the new key',
          'Backfill in small batches by primary key with jsonb_set or key removal and addition, only where the old key exists, throttled on replication lag',
          'Each update that changes the document writes a new row version with a complete new copy of it, so WAL volume and bloat scale with document size; autovacuum must keep up',
          'Rebuild or add expression and GIN index coverage for the new key before switching filters; contract: remove the old key from readers and indexes',
        ],
        modelAnswer:
          'I treat it as expand and contract. First, readers accept both keys and writers write only color. Then a backfill job updates documents in small batches by primary key, only those that still have colour, moving the value with jsonb set and removing the old key, throttled on replication lag. In PostgreSQL every one of those updates writes a complete new row version, including the possibly toasted document, so the WAL volume and the dead tuples scale with document size, not with the size of the change; I watch autovacuum and replica lag. Before switching filters I make sure the indexes cover the new key, for example a new expression index built concurrently. Once no document has colour, readers and old indexes drop it. If attribute renames happen often, I would key the documents by stable attribute ids from the definition table rather than display names.',
      },
    ],
    prerequisites: ['Normalization', 'JSON in relational databases', 'Expression indexes'],
    versions: [
      { tech: 'PostgreSQL', range: '12 to 18' },
      { tech: 'Oracle Database', range: '19c and later', note: 'JSON stored in VARCHAR2, CLOB or BLOB with IS JSON in 19c; native JSON data type from 21c.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: JSON Types, jsonb Indexing', url: 'https://www.postgresql.org/docs/current/datatype-json.html', kind: 'official', locator: 'Section 8.14.4, jsonb Indexing' },
      { title: 'PostgreSQL documentation: Partial Indexes', url: 'https://www.postgresql.org/docs/current/indexes-partial.html', kind: 'official', locator: 'Section 11.8, caution about one partial index per category' },
      { title: 'PostgreSQL documentation: pg_statistic', url: 'https://www.postgresql.org/docs/current/catalog-pg-statistic.html', kind: 'official', locator: 'Statistics for index expressions' },
      { title: 'Oracle Database 19c JSON Developer\'s Guide: JSON in Oracle Database', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/adjsn/json-in-oracle-database.html', kind: 'official', locator: 'Storing JSON data; IS JSON check constraint' },
      { title: 'Oracle Database 19c JSON Developer\'s Guide: Indexes for JSON Data', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/adjsn/indexes-for-json-data.html', kind: 'official', locator: 'Function-based index for json_value; JSON search index' },
      { title: 'Oracle Database 21c JSON Developer\'s Guide: Overview of Storing and Managing JSON Data', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/21/adjsn/overview-of-storage-and-management-of-JSON-data.html', kind: 'official', locator: 'JSON data type (native binary format)' },
      { title: 'SQL Antipatterns (Karwin)', kind: 'book', locator: 'Part I, Logical Database Design Antipatterns: Entity-Attribute-Value' },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references', 'claims', 'versions'],
      limitations: 'PostgreSQL and Oracle behaviour checked against their documentation. The trade-offs between EAV, wide tables, JSON and search engines are judgement, read for balance. The chapter locator of the Karwin book was not checked.',
      fingerprint: '2f30b1a92d0f7ea6',
    },
  },
  {
    id: 'databases-sql-009',
    tags: ['primary-key', 'unique-constraint', 'foreign-key', 'not-null', 'check-constraint', 'postgresql'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Five bad rows and the constraint that rejects each',
    prompt:
      'PostgreSQL 16. Each situation below describes a row that the application should never be able to store. Match each with the declarative feature that rejects it **best**. Each feature is used at most once, and two are not used.',
    left: [
      {
        id: 'no-id',
        text: 'The `customer` table ends up with two rows that have the same `id`, and one row with no `id` at all.',
      },
      {
        id: 'dup-email',
        text: 'Two `customer` rows carry the same email address. The `email` column is optional, and rows without an email are fine, but no address may appear twice.',
      },
      {
        id: 'orphan',
        text: 'An `order_line` row stores `product_id = 9001`, but the `product` table has no row with that `id`.',
      },
      {
        id: 'no-date',
        text: 'An `invoice` row is saved with no `issued_on` value at all.',
      },
      {
        id: 'negative',
        text: 'A `product` row is saved with `price_cents = -500`.',
      },
    ],
    right: [
      { id: 'pk', text: '`PRIMARY KEY (id)`' },
      { id: 'unique', text: '`UNIQUE (email)`' },
      { id: 'fk', text: '`FOREIGN KEY (product_id) REFERENCES product (id)`' },
      { id: 'not-null', text: '`NOT NULL` on `issued_on`' },
      { id: 'check', text: '`CHECK (price_cents >= 0)`' },
      { id: 'default', text: '`DEFAULT CURRENT_DATE` on `issued_on`' },
      { id: 'plain-index', text: 'A plain, non-unique index on `email`' },
    ],
    pairs: {
      'no-id': 'pk',
      'dup-email': 'unique',
      orphan: 'fk',
      'no-date': 'not-null',
      negative: 'check',
    },
    explanation:
      'Each feature guarantees one thing, and the guarantees are checked by the database on every write, whichever application sends it.\n\n- **PRIMARY KEY** requires that the values are both unique and not null, and a table can have at most one. PostgreSQL backs it with a unique B-tree index and marks the columns `NOT NULL`. Duplicates and missing ids are both rejected, which is why it fits the first row.\n- **UNIQUE** requires that the values are unique among the rows of the table. By default two null values are not considered equal, so rows without an email do not collide, which is what the second row asks for.\n- **FOREIGN KEY** requires that the value matches a row of another table (referential integrity), so an order line cannot point at a product that does not exist.\n- **NOT NULL** requires that a column never holds the null value.\n- **CHECK** requires that a Boolean expression evaluates to true **or null** for the row. It does not stop nulls, which is why `NOT NULL` is a separate feature.\n\n`DEFAULT` only fills in a value when the statement omits the column; an explicit `NULL` still gets stored. A plain index makes a lookup fast but forbids nothing.',
    productionImplications:
      'Constraints are the only check that holds when several services, scripts and manual fixes write to the same table. An application-level check before insert can be raced by a concurrent request, while a unique constraint cannot. Add constraints when the table is created: adding them later means validating the existing rows and cleaning any that already violate them. Remember that `CHECK` and a nullable foreign key column both let null through, so pair them with `NOT NULL` when a missing value is also invalid.',
    misconceptions: [
      {
        claim: 'A CHECK constraint rejects null values, because null is not a valid price.',
        correction:
          'A check passes when its expression is true or null, and most expressions are null when an operand is null. Only `NOT NULL` rejects nulls.',
      },
      {
        claim: 'An index on `email` already keeps emails unique.',
        correction:
          'Only a unique index or `UNIQUE` constraint rejects duplicates. A plain index only speeds up lookups.',
      },
      {
        claim: 'UNIQUE allows at most one row with a null email.',
        correction:
          'By default null values are not considered equal, so any number of rows may have a null in a unique column. `NULLS NOT DISTINCT` changes that.',
      },
    ],
    modelAnswer:
      'A primary key says the value is unique and not null, and there is only one per table. Unique says no two rows share the value, and by default nulls do not count as equal. A foreign key says the value must exist in the referenced table, so there are no orphans. Not null says the column always has a value. Check says a condition on the row must not be false, but a null result passes, so I add not null when missing values are also wrong. I put these in the schema because they hold for every writer and under concurrency, which an application check does not.',
    followUps: [
      {
        prompt:
          'The `product_id` column of `order_line` is nullable and has a foreign key. Can a row with a null `product_id` be stored, and what do you add if that should be impossible?',
        difficulty: 'intermediate',
        keyPoints: [
          'With the default MATCH SIMPLE a row escapes the foreign key check if any referencing column is null',
          'Add NOT NULL to the referencing column when the reference is mandatory',
          'The foreign key and NOT NULL guard different things: existence of the target and presence of a value',
        ],
      },
      {
        prompt:
          'Why is a unique constraint safer than checking for an existing email in the application before inserting?',
        difficulty: 'advanced',
        keyPoints: [
          'Two concurrent requests can both see no existing row and both insert',
          'The unique index makes the second insert fail or wait for the first transaction',
          'The application then handles a unique violation instead of relying on a check-then-insert',
        ],
      },
    ],
    prerequisites: ['Relational tables and rows', 'NULL in SQL'],
    versions: [],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Constraints',
        url: 'https://www.postgresql.org/docs/16/ddl-constraints.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '3053461ea00b5ecb',
      limitations:
        'Checked against the PostgreSQL 16 constraints page. That a unique constraint cannot be raced, unlike an application check, is judgement. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-sql-010',
    tags: ['set-operations', 'union', 'intersect', 'except', 'sql'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Set operators on two small tables',
    prompt:
      'Two tables each hold a column `id` with no duplicate values. Their contents are shown in the exhibit.\n\nMatch each query with the result it returns, ignoring row order. Each result is used at most once, and one result is not used.',
    exhibits: [
      {
        id: 'data',
        kind: 'code',
        language: 'sql',
        title: 'Table contents',
        code: code`
          -- team_a.id: 1, 2, 3, 4
          -- team_b.id: 3, 4, 5
        `,
      },
    ],
    left: [
      { id: 'union', text: '`SELECT id FROM team_a UNION SELECT id FROM team_b`' },
      { id: 'intersect', text: '`SELECT id FROM team_a INTERSECT SELECT id FROM team_b`' },
      { id: 'a-except-b', text: '`SELECT id FROM team_a EXCEPT SELECT id FROM team_b`' },
      { id: 'b-except-a', text: '`SELECT id FROM team_b EXCEPT SELECT id FROM team_a`' },
    ],
    right: [
      { id: 'all-five', text: '1, 2, 3, 4, 5' },
      { id: 'three-four', text: '3, 4' },
      { id: 'one-two', text: '1, 2' },
      { id: 'five', text: '5' },
      { id: 'one-two-five', text: '1, 2, 5' },
    ],
    pairs: {
      union: 'all-five',
      intersect: 'three-four',
      'a-except-b': 'one-two',
      'b-except-a': 'five',
    },
    explanation:
      'The three operators are the set operations on the rows of two query results:\n\n- **UNION** keeps the rows that are in either result: 1, 2, 3, 4, 5.\n- **INTERSECT** keeps the rows that are in both: 3 and 4.\n- **EXCEPT** keeps the rows of the first query that are not in the second, so it is not symmetric. `team_a EXCEPT team_b` is 1 and 2, while `team_b EXCEPT team_a` is 5.\n\nThe unused result, 1, 2 and 5, is the rows that are in exactly one table (the symmetric difference). SQL has no single operator for it; it is the union of the two EXCEPT queries.\n\nBoth queries must return the same number of columns with compatible types, and the operators compare whole rows, not single columns. The four queries were also run in SQLite, which returned exactly these results.',
    productionImplications:
      'EXCEPT and INTERSECT are a compact way to compare two result sets: rows present in a source but missing in a target after a migration, or customers who appear in two segments. EXCEPT depends on the order of its operands, so a reconciliation usually needs both directions. The operators compare entire rows. In standard SQL they treat two NULLs as not distinct, unlike an `=` comparison in a `WHERE` clause (standard behaviour that the cited PostgreSQL page does not state; a SQLite test behaved this way).',
    misconceptions: [
      {
        claim: 'A EXCEPT B and B EXCEPT A return the same rows.',
        correction: 'EXCEPT is a difference, not a symmetric comparison. It returns the rows of the first query that are missing from the second.',
      },
      {
        claim: 'EXCEPT returns the rows that are in only one of the two queries.',
        correction: 'That is the symmetric difference. EXCEPT removes from the first query the rows found in the second, and rows only in the second never appear.',
      },
    ],
    modelAnswer:
      'Union is every id from either table, one to five. Intersect is the ids in both, three and four. Except takes the first query and removes what is in the second, so a except b is one and two, and b except a is just five. Except is not symmetric, so to find rows that differ in either direction I run it both ways.',
    followUps: [
      {
        prompt: 'How would you list the ids that are in exactly one of the two tables?',
        difficulty: 'intermediate',
        keyPoints: [
          'Union of the two EXCEPT queries: (a EXCEPT b) UNION (b EXCEPT a)',
          'Or the union minus the intersection',
          'Both queries must return the same number of columns of compatible types',
        ],
      },
      {
        prompt: 'Which of these operators can be rewritten as a join or an anti-join, and what changes?',
        difficulty: 'advanced',
        keyPoints: [
          'INTERSECT is close to an inner join on all columns, EXCEPT to an anti-join with NOT EXISTS',
          'Standard behaviour (not stated on the cited PostgreSQL page): the set operators treat NULLs as not distinct and remove duplicates, while a join condition with = never matches NULLs',
          'Duplicates in either input change the number of rows a join returns',
        ],
      },
    ],
    prerequisites: ['Sets and membership', 'SELECT queries'],
    versions: [],
    references: [
      { title: 'PostgreSQL 16 documentation: Combining Queries (UNION, INTERSECT, EXCEPT)', url: 'https://www.postgresql.org/docs/16/queries-union.html', kind: 'official' },
    ],
    hints: ['Which table does `EXCEPT` start from?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'a2f246eee7847ae1',
      limitations:
        'Checked against the PostgreSQL 16 page on combining queries, and the results were run in SQLite. That set operators treat NULLs as not distinct is standard SQL, not stated on the cited page. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-sql-011',
    tags: ['bag-semantics', 'union-all', 'duplicates', 'join', 'sql'],
    difficulty: 'intermediate',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Row counts of a union, a union all and a join',
    prompt:
      'Two tables record scanned parcel codes, with no primary key or unique constraint. Their contents and three queries are in the exhibit.\n\nHow many rows do the queries return, in the order query 1 (UNION), query 2 (UNION ALL) and query 3 (JOIN)?',
    exhibits: [
      {
        id: 'data',
        kind: 'code',
        language: 'sql',
        title: 'Table contents and queries',
        code: code`
          -- scan_a.code: 'A', 'A', 'B'
          -- scan_b.code: 'A', 'B', 'B'

          SELECT code FROM scan_a UNION     SELECT code FROM scan_b;    -- query 1
          SELECT code FROM scan_a UNION ALL SELECT code FROM scan_b;    -- query 2
          SELECT a.code FROM scan_a a JOIN scan_b b ON b.code = a.code; -- query 3
        `,
      },
    ],
    options: [
      {
        id: 'two-six-four',
        text: '2, 6 and 4',
        rationale:
          'Correct. UNION removes duplicate rows and leaves A and B. UNION ALL keeps all 3 + 3 rows. The join returns every matching pair: each of the two A rows of `scan_a` matches one A row (2 rows), and the one B row matches two B rows (2 rows).',
      },
      {
        id: 'six-six-four',
        text: '6, 6 and 4',
        rationale: 'UNION removes duplicates by default; only UNION ALL keeps them. Query 1 returns the two distinct rows A and B.',
      },
      {
        id: 'three-six-four',
        text: '3, 6 and 4',
        rationale:
          'UNION removes every duplicate row of the combined result, including duplicates that come from the same input. A, A, B, A, B, B collapses to A and B.',
      },
      {
        id: 'two-six-three',
        text: '2, 6 and 3',
        rationale:
          'A join is not limited to one output row per row of the left table. When several rows on the right match, each pairing is returned, so the single B row of `scan_a` alone produces two rows.',
      },
      {
        id: 'two-six-two',
        text: '2, 6 and 2',
        rationale:
          'A join does not remove duplicates. It returns one row for each matching pair of rows, so the result can be larger than the number of distinct values.',
      },
    ],
    answer: 'two-six-four',
    explanation:
      'In SQL a table and a query result are **bags** (multisets): the same row can occur several times, and the count matters. The operators differ in how they treat that:\n\n- `UNION` eliminates duplicate rows from its result, as `DISTINCT` does; `UNION ALL` does not, so its row count is the sum of the inputs. Here: 2, and 3 + 3 = 6.\n- A join returns one row for each pair of rows that satisfies the condition, so duplicates on both sides multiply: a value with `m` rows on the left and `n` on the right contributes `m × n` rows. Here A gives 2 × 1 and B gives 1 × 2, which makes 4.\n\nThe queries were also run in SQLite, which returned 2, 6 and 4. That UNION removes duplicates unless ALL is used is stated in the PostgreSQL 16 documentation; the join arithmetic is the standard definition of a join.',
    productionImplications:
      'Use `UNION ALL` when the inputs cannot overlap or duplicates are meaningful, because plain `UNION` has to remove duplicates from the whole result. Use `UNION` only when duplicates must go, and know that it also hides duplicates that were already inside one input. A join on a non-unique column silently multiplies rows, which inflates `COUNT(*)` and `SUM(...)` over the joined result: a classic cause of reports that double-count revenue. Check the cardinality of join keys, or aggregate before joining.',
    misconceptions: [
      {
        claim: 'A join returns at most as many rows as the larger of its two tables.',
        correction: 'When the join column has duplicates on both sides the rows multiply. With no unique key the result can approach the product of the table sizes.',
      },
      {
        claim: 'UNION and UNION ALL differ only in speed.',
        correction: 'They return different rows: UNION removes duplicates, UNION ALL keeps them. The speed difference follows from the extra work of removing duplicates.',
      },
    ],
    modelAnswer:
      'Tables and query results in SQL are bags, so duplicates count. Union removes duplicates, so I get A and B, two rows. Union all just concatenates, so six. The join pairs every matching row with every matching row, so A gives two times one and B gives one times two, four rows. That is why joining on a non-unique column inflates sums and counts, and why I use union all unless I really need the deduplication.',
    followUps: [
      {
        prompt: 'A revenue report joins `orders` to `order_events` on `order_id` and the total is too high. What do you check?',
        difficulty: 'intermediate',
        keyPoints: [
          'Whether order_id is unique in order_events: several events per order repeat the order row',
          'Count rows before and after the join to see the multiplication',
          'Aggregate the events first, or join to a deduplicated subquery, or sum on the side that is unique',
        ],
      },
      {
        prompt: 'How does `INTERSECT ALL` treat duplicates compared with `INTERSECT`?',
        difficulty: 'advanced',
        keyPoints: [
          'The cited PostgreSQL page says only that duplicates are eliminated unless ALL is used',
          'Standard multiset semantics: INTERSECT returns each common row once, INTERSECT ALL as many times as the smaller of its two counts',
          'EXCEPT ALL subtracts the counts instead of removing the row entirely',
          'These variants are bag operations, which is why plain SQL tables are not sets',
        ],
      },
    ],
    prerequisites: ['Sets versus multisets', 'Join semantics'],
    versions: [],
    references: [
      { title: 'PostgreSQL 16 documentation: Combining Queries (UNION, INTERSECT, EXCEPT)', url: 'https://www.postgresql.org/docs/16/queries-union.html', kind: 'official' },
    ],
    hints: ['Count how many rows of `scan_b` match each row of `scan_a`.'],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '84433051a857ccb6',
      limitations:
        'Checked against the PostgreSQL 16 page on combining queries, and the row counts were run in SQLite. INTERSECT ALL and EXCEPT ALL counts are standard multiset semantics, not run. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-sql-012',
    tags: ['boolean-logic', 'de-morgan', 'negation', 'where-clause', 'sql'],
    difficulty: 'intermediate',
    format: 'sql-analysis',
    interaction: 'multi',
    title: 'Negating a compound condition',
    prompt:
      'A report excludes accounts that are on the `PRO` plan and have more than 5 seats:\n\n`WHERE NOT (plan = \'PRO\' AND seats > 5)`\n\nAssume that `plan` and `seats` are declared `NOT NULL`, so no NULL appears. Select **all** conditions that return exactly the same rows as this one for every possible data set.',
    options: [
      {
        id: 'flip-and',
        text: '`plan <> \'PRO\' OR seats <= 5`',
        rationale:
          'Correct. De Morgan\'s law: the negation of `A AND B` is `NOT A OR NOT B`. The negation of `plan = \'PRO\'` is `plan <> \'PRO\'`, and the negation of `seats > 5` is `seats <= 5`.',
      },
      {
        id: 'keep-and',
        text: '`plan <> \'PRO\' AND seats <= 5`',
        rationale:
          'Each comparison is negated, but the AND is kept. That is the negation of `A OR B`. It wrongly drops a FREE account with 8 seats, which the original keeps.',
      },
      {
        id: 'boundary',
        text: '`plan <> \'PRO\' OR seats < 5`',
        rationale:
          'The negation of `seats > 5` is `seats <= 5`, not `seats < 5`. A PRO account with exactly 5 seats is kept by the original and dropped here.',
      },
      {
        id: 'not-each',
        text: '`NOT (plan = \'PRO\') OR NOT (seats > 5)`',
        rationale: 'Correct. This is De Morgan\'s law written with explicit NOTs: the same rewrite as the first option, before simplifying each comparison.',
      },
      {
        id: 'no-negate-plan',
        text: '`plan = \'PRO\' OR seats <= 5`',
        rationale: 'Only the second comparison is negated. A PRO account with 8 seats passes this condition, although the original excludes it.',
      },
      {
        id: 'double-negation',
        text: '`NOT (plan <> \'PRO\' OR seats <= 5)`',
        rationale:
          'This is the negation of the correct rewrite, so it keeps exactly the rows the original excludes: PRO accounts with more than 5 seats.',
      },
    ],
    answer: ['flip-and', 'not-each'],
    explanation:
      '**De Morgan\'s laws** say that a negation turns AND into OR and OR into AND while negating each part:\n\n- `NOT (A AND B)` is `NOT A OR NOT B`\n- `NOT (A OR B)` is `NOT A AND NOT B`\n\nWith `A = (plan = \'PRO\')` and `B = (seats > 5)`:\n\n- The negation of `plan = \'PRO\'` is `plan <> \'PRO\'`.\n- The negation of `seats > 5` is `seats <= 5`. The boundary moves to the negated side: 5 is not greater than 5.\n\nSo the original condition equals `plan <> \'PRO\' OR seats <= 5`, and `NOT (plan = \'PRO\') OR NOT (seats > 5)` is the same rewrite before simplification. A condition is equivalent only if it agrees on every combination; both plan values (PRO and a non-PRO plan) with seat counts 0 to 9 were checked exhaustively, and the boundary value 5 is what separates `<=` from `<`.\n\nThe NOT NULL assumption keeps the question about plain Boolean logic. With NULLs, SQL uses three-valued logic, and the same rewrite still gives the same truth value (true, false or unknown) for every input.',
    productionImplications:
      'Inverting a filter is a routine change, such as turning an "include" rule into an "exclude" rule, or writing the complement of a query to find the rows a report misses. A wrong negation does not fail: it returns plausible rows. Check inverted conditions on a table of the combinations and on the boundary values.',
    misconceptions: [
      {
        claim: 'To negate `A AND B` you negate each part and keep the AND.',
        correction: 'Negating a conjunction gives a disjunction: `NOT A OR NOT B`. Keeping the AND negates `A OR B` instead.',
      },
      {
        claim: 'The opposite of `seats > 5` is `seats < 5`.',
        correction: 'The opposite is `seats <= 5`. A value of exactly 5 is not greater than 5, so it belongs to the negation.',
      },
    ],
    modelAnswer:
      'The rule is De Morgan: not of a and b is not a or not b. So the filter becomes plan not equal to pro, or seats at most five. Two things to watch: the and turns into an or, and negating greater than five gives less than or equal to five, not less than five, so the boundary of exactly five is on the kept side. I would confirm by checking the four combinations and the value five.',
    followUps: [
      {
        prompt: 'Simplify `NOT (status = \'OPEN\' OR status = \'HOLD\')` and give a form with `IN`.',
        difficulty: 'foundational',
        keyPoints: [
          'De Morgan: `status <> \'OPEN\' AND status <> \'HOLD\'`',
          'Equivalent: `status NOT IN (\'OPEN\', \'HOLD\')`',
          'With a nullable status, a NULL row is dropped by all three forms',
        ],
      },
      {
        prompt: 'The columns are nullable. Which rows disappear from both the filter and its complement, and how do you keep them?',
        difficulty: 'advanced',
        keyPoints: [
          'A NULL seats count is neither more than 5 nor at most 5, so the comparison is unknown and WHERE drops the row',
          'The rewritten condition and the original still agree on every input, but a filter and its complement together no longer cover the table',
          'Test IS NULL explicitly or use IS DISTINCT FROM when such rows must be kept',
        ],
      },
    ],
    prerequisites: ['AND, OR and NOT', 'Comparison operators'],
    versions: [],
    references: [
      { title: 'PostgreSQL 16 documentation: Logical Operators', url: 'https://www.postgresql.org/docs/16/functions-logical.html', kind: 'official' },
    ],
    hints: ['Write the cases for (PRO or not, more than 5 seats or not) and check each option on them.', 'Is a PRO account with exactly 5 seats kept by the original condition?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '6fbfdd20ca0fd03a',
      limitations:
        'Truth tables checked against the PostgreSQL 16 page on logical operators; the options were checked exhaustively in SQLite. De Morgan laws are standard mathematics. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'databases-sql-013',
    tags: ['tables', 'rows', 'columns', 'data-types', 'duplicate-rows', 'relational-model'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What a table promises about its rows and columns',
    prompt:
      'PostgreSQL 16. A team creates the table below with no constraints and loads it from several services.\n\n`CREATE TABLE parcel (code text, weight_kg numeric, scanned_at timestamptz);`\n\nSelect **all** statements that are correct.',
    options: [
      {
        id: 'duplicates',
        text: 'Two rows with identical values in every column can be stored, because SQL gives rows no identity of their own and no key was declared.',
        rationale:
          'Correct. PostgreSQL documents that SQL does not assign unique identifiers to rows, so several completely identical rows are possible. A PRIMARY KEY or UNIQUE constraint is what forbids them.',
      },
      {
        id: 'insertion-order',
        text: 'A `SELECT * FROM parcel` without `ORDER BY` returns the rows in the order they were inserted, as long as no row has been updated.',
        rationale:
          'The documentation says that without a sort step the order is unspecified and must not be relied on. It depends on the plan and on the physical layout, which change with vacuuming, updates and different scan types.',
      },
      {
        id: 'typed-column',
        text: 'Every value stored in `weight_kg` is a numeric value or NULL, so inserting the text `heavy` into it is rejected.',
        rationale:
          'Correct. Each column has a data type that constrains its possible values; a numeric column does not accept arbitrary text. NULL is allowed because no NOT NULL constraint was declared.',
      },
      {
        id: 'every-column-required',
        text: 'Every row must supply a value in every column, so a row without `scanned_at` cannot be inserted.',
        rationale:
          'A column with no NOT NULL constraint accepts NULL, and an INSERT that omits the column stores NULL (or the column default, if one exists). Requiring a value is what NOT NULL is for.',
      },
      {
        id: 'new-column-null',
        text: 'After `ALTER TABLE parcel ADD COLUMN carrier text`, the existing rows have NULL in the new column.',
        rationale:
          'Correct. The new column is filled with its default value, and with NULL when no DEFAULT is given. The number and order of columns is fixed by the table definition; the number of rows varies.',
      },
      {
        id: 'mixed-types',
        text: 'A column may hold values of different types in different rows when the application needs it.',
        rationale:
          'In PostgreSQL a column has one declared type. SQLite is the well-known exception: it uses flexible typing, so it stored the text abc in an INTEGER column in the test run for this item. Do not carry that behaviour to PostgreSQL or Oracle.',
      },
    ],
    answer: ['duplicates', 'typed-column', 'new-column-null'],
    explanation:
      'A table is a collection of rows that all have the same columns. The set of columns, their names and their order are part of the table definition, and every column has a data type that restricts its values. The number of rows changes with the data.\n\nTwo points surprise people who learned the relational model from theory. First, a SQL table is a bag, not a set: with no key, identical rows may repeat. Second, a table has no inherent row order, so an order exists only where a query asks for one with `ORDER BY`.\n\nNULL is a marker for a missing value that any column may hold unless `NOT NULL` forbids it. In this table nothing forbids it, which is why the sample statements about required values and duplicates need constraints, covered in the next concepts.\n\nChecked against the PostgreSQL 16 documentation on table basics, ordering rows and altering tables. In SQLite 3.39 the ADD COLUMN result (NULL), duplicate rows and the flexible typing were confirmed by running them.',
    productionImplications:
      'A table without a primary key or unique constraint will eventually hold duplicates after a retried job or a double submit, and pagination or deduplication then has no stable handle on a row. Code that depends on insertion order, such as taking the first row of an unordered query, works in testing and breaks after a vacuum, a new index or a parallel plan. Declare the key, the types and NOT NULL up front, and always order explicitly where order matters.',
    misconceptions: [
      {
        claim: 'Rows come back in insertion order unless something reorders them.',
        correction: 'The order is unspecified. A small test table often looks ordered because a sequential scan reads it in physical order, which is not a promise.',
      },
      {
        claim: 'A table without a primary key rejects duplicate rows, because rows are unique by definition.',
        correction: 'Uniqueness is a constraint you declare. The relational theory speaks of sets, but a SQL table keeps duplicates unless a key or DISTINCT removes them.',
      },
    ],
    modelAnswer:
      'A table has fixed, named, typed columns and a variable number of rows. SQL does not give rows an identity, so identical rows are allowed until I declare a key, and it does not promise any row order unless I write ORDER BY. A typed column rejects values of the wrong type, NULL is allowed unless the column is NOT NULL, and a new column starts as NULL for existing rows. SQLite is looser about types, so I would not generalise from it.',
    followUps: [
      {
        prompt: 'What do you add to the table so that two services cannot record the same parcel twice, and what must you decide first?',
        difficulty: 'intermediate',
        keyPoints: [
          'Decide what identifies a parcel, for example the scan code, and whether it can legitimately repeat',
          'Declare PRIMARY KEY or UNIQUE on that column; NOT NULL for a primary key',
          'Expect the constraint to fail on existing duplicates, which must be cleaned first',
        ],
      },
    ],
    prerequisites: ['Rows and columns of a spreadsheet'],
    versions: [{ tech: 'SQLite', range: '3.39', note: 'Uses flexible typing, so a text value is stored in an INTEGER column; PostgreSQL rejects it.' }],
    references: [
      { title: 'PostgreSQL 16 documentation: Table Basics', url: 'https://www.postgresql.org/docs/16/ddl-basics.html', kind: 'official' },
      { title: 'PostgreSQL 16 documentation: Sorting Rows (ORDER BY)', url: 'https://www.postgresql.org/docs/16/queries-order.html', kind: 'official' },
      { title: 'PostgreSQL 16 documentation: Modifying Tables', url: 'https://www.postgresql.org/docs/16/ddl-alter.html', kind: 'official' },
    ],
    hints: ['Which of these would a PRIMARY KEY, a NOT NULL or an ORDER BY change?'],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'PostgreSQL 16 Table Basics, Sorting Rows and Modifying Tables fetched: no unique row identifiers, unspecified order, typed columns, ADD COLUMN gives NULL. SQLite behaviour run. Text rejected by a numeric column is the documented type rule; PostgreSQL itself was not run.',
      fingerprint: '8383935a78a6b96f',
    },
  },
  {
    id: 'databases-sql-014',
    tags: ['relational-algebra', 'selection', 'projection', 'join', 'set-semantics', 'sql'],
    difficulty: 'intermediate',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Writing a relational algebra expression as SQL',
    prompt:
      'In relational algebra a relation is a **set** of tuples, so it never contains duplicates. Selection is written σ, projection π, and a join with a condition ⋈. The tables are in the exhibit.\n\nWhich query returns exactly the relation defined by the expression below?\n\n`π name ( employee ⋈ employee.dept_id = dept.id  σ dname = \'Ops\' (dept) )`',
    exhibits: [
      {
        id: 'tables',
        kind: 'code',
        language: 'sql',
        title: 'Table contents',
        code: code`
          -- employee(id, name, dept_id)     dept(id, dname)
          -- (1, 'Ana', 1)                   (1, 'Ops')
          -- (2, 'Ana', 1)                   (2, 'Dev')
          -- (3, 'Bo', 2)                    (3, 'HR')
          -- (4, 'Cy', NULL)
        `,
      },
    ],
    options: [
      {
        id: 'distinct-join',
        text: "`SELECT DISTINCT e.name FROM employee e JOIN dept d ON d.id = e.dept_id WHERE d.dname = 'Ops'`",
        rationale:
          'Correct. The WHERE on dname is the selection (applied to dept before or after the inner join gives the same rows), the join pairs employees with their department, SELECT is the projection, and DISTINCT is needed because the algebra removes duplicates. The result is the single row Ana.',
      },
      {
        id: 'no-distinct',
        text: "`SELECT e.name FROM employee e JOIN dept d ON d.id = e.dept_id WHERE d.dname = 'Ops'`",
        rationale:
          'It returns Ana twice, because two different employees are called Ana and a SQL projection keeps duplicates. As a bag this is a different result from the algebra relation, which is a set.',
      },
      {
        id: 'left-join-on',
        text: "`SELECT DISTINCT e.name FROM employee e LEFT JOIN dept d ON d.id = e.dept_id AND d.dname = 'Ops'`",
        rationale:
          'A condition in the ON clause of a LEFT JOIN decides which rows match but never removes employees. Every employee name (Ana, Bo, Cy) is returned, so the selection on the department is lost.',
      },
      {
        id: 'no-selection',
        text: '`SELECT DISTINCT e.name FROM employee e JOIN dept d ON d.id = e.dept_id`',
        rationale: 'The selection σ dname = Ops is missing, so Bo, who works in Dev, is included. The result is Ana and Bo.',
      },
      {
        id: 'wrong-projection',
        text: "`SELECT DISTINCT d.dname FROM employee e JOIN dept d ON d.id = e.dept_id WHERE d.dname = 'Ops'`",
        rationale: 'It projects the department name instead of the employee name, so it returns the one row Ops, a different relation.',
      },
    ],
    answer: 'distinct-join',
    explanation:
      'Read the expression from the inside out. σ dname = Ops (dept) keeps the department rows whose name is Ops. The join pairs each employee with the department row that has the same id as the employee dept_id. π name keeps only the name column and, because a relation is a set, collapses equal tuples.\n\nIn SQL the three operators map as follows: selection is the WHERE clause, projection is the SELECT list, and the join is JOIN ... ON. The one operator with no automatic counterpart is duplicate removal: SQL query results are bags, so the set semantics of the algebra require DISTINCT.\n\nThe five queries were run in SQLite 3.39 on the exhibit data: the first returns Ana; the second returns Ana twice; the third returns Ana, Bo and Cy; the fourth returns Ana and Bo; the fifth returns Ops. PostgreSQL gives the same results for these standard queries.',
    productionImplications:
      'Thinking in algebra helps to check a query: each clause is one operator, and you can reorder selections and joins without changing the result for inner joins. The set versus bag gap is the practical trap: a report written as a projection over a join counts people twice, and a DISTINCT added later to hide it can also hide a real data problem.',
    misconceptions: [
      {
        claim: 'SELECT is the selection operator.',
        correction: 'The SQL SELECT list is the projection π. The selection σ, which filters rows, is the WHERE clause.',
      },
      {
        claim: 'A SQL query returns a relation, so duplicates are removed automatically.',
        correction: 'A SQL result is a bag. DISTINCT, or UNION instead of UNION ALL, is what gives set behaviour.',
      },
    ],
    modelAnswer:
      'Selection becomes the WHERE clause on the department name, the join becomes an inner join on dept_id equal to the department id, and the projection is the select list with the employee name. Because an algebra relation is a set, I need DISTINCT, otherwise the two employees called Ana give two rows. A left join with the condition in ON would keep every employee, so that is wrong.',
    followUps: [
      {
        prompt: 'Write the algebra for the employees who work in no department, and the SQL for it.',
        difficulty: 'intermediate',
        keyPoints: [
          'π name (employee) minus the projection of employee joined with dept, using the set difference',
          'In SQL, an anti-join: NOT EXISTS, or LEFT JOIN with WHERE d.id IS NULL',
          'Cy has a NULL dept_id, so a plain join drops the row and NOT IN can misbehave with NULLs',
        ],
      },
    ],
    prerequisites: ['Sets and set operations', 'Basic SELECT with WHERE and JOIN'],
    versions: [],
    references: [
      { title: 'PostgreSQL 16 documentation: Table Expressions (joins)', url: 'https://www.postgresql.org/docs/16/queries-table-expressions.html', kind: 'official' },
      { title: 'PostgreSQL 16 documentation: Combining Queries (UNION, INTERSECT, EXCEPT)', url: 'https://www.postgresql.org/docs/16/queries-union.html', kind: 'official' },
    ],
    hints: ['Which operator removes duplicate tuples in the algebra, and which SQL keyword does that?', 'Where does the ON condition of a LEFT JOIN differ from WHERE?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed'],
      limitations: 'All five queries re-run in SQLite 3.39.4 on the exhibit data (Ana; Ana twice; Ana Bo Cy; Ana Bo; Ops). Algebra notation not checked against a textbook; PostgreSQL gives the same results for standard joins but was not run.',
      fingerprint: '5f9b59d7080ba077',
    },
  },
  {
    id: 'databases-sql-015',
    tags: ['insert', 'update', 'delete', 'where-clause', 'default-values', 'row-count', 'sql'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Four data-changing statements and the rows each one touches',
    prompt:
      'The script runs four statements in order and records how many rows each one affected. It uses SQLite through Python, but all four statements are standard SQL and behave the same in PostgreSQL.\n\nWhat does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'dml.py',
        code: code`
          import sqlite3

          db = sqlite3.connect(":memory:")
          cur = db.cursor()
          cur.execute("CREATE TABLE item (id INTEGER PRIMARY KEY, name TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 0)")
          counts = []
          for sql in [
              "INSERT INTO item (id, name) VALUES (1, 'a'), (2, 'b'), (3, 'c')",
              "UPDATE item SET qty = qty + 5 WHERE id <= 2",
              "DELETE FROM item WHERE qty = 0",
              "UPDATE item SET qty = 1",
          ]:
              cur.execute(sql)
              counts.append(cur.rowcount)
          print(counts)
          print(cur.execute("SELECT * FROM item ORDER BY id").fetchall())
        `,
        expectedOutput: "[3, 2, 1, 2]\n[(1, 'a', 1), (2, 'b', 1)]\n",
      },
    ],
    options: [
      {
        id: 'correct',
        text: "`[3, 2, 1, 2]` then `[(1, 'a', 1), (2, 'b', 1)]`",
        rationale:
          'Correct. The INSERT omits qty, so the default 0 is stored in all three rows. The first UPDATE changes rows 1 and 2 to 5. The DELETE removes the one row still at 0 (id 3). The last UPDATE has no WHERE, so it changes every row that exists at that point, which is two, to 1.',
      },
      {
        id: 'insert-one',
        text: "`[1, 2, 1, 2]` then `[(1, 'a', 1), (2, 'b', 1)]`",
        rationale: 'A multi-row INSERT counts every row it adds. One statement with three value lists inserts three rows, so the first count is 3.',
      },
      {
        id: 'null-default',
        text: "`[3, 2, 0, 3]` then `[(1, 'a', 1), (2, 'b', 1), (3, 'c', 1)]`",
        rationale:
          'This assumes an omitted column becomes NULL. Here the column has DEFAULT 0 and NOT NULL, so row 3 holds 0, the DELETE removes it, and the last UPDATE then touches two rows.',
      },
      {
        id: 'no-where-noop',
        text: "`[3, 2, 1, 0]` then `[(1, 'a', 5), (2, 'b', 5)]`",
        rationale: 'An UPDATE without WHERE is legal and applies to all rows of the table. It does not wait for a condition, so it changes the two remaining rows to 1.',
      },
    ],
    answer: 'correct',
    explanation:
      'Each data-changing statement works on the rows that exist when it runs, and a WHERE clause decides which of them it touches.\n\n1. `INSERT` adds three rows. Columns that are not listed receive their default, here 0 for qty.\n2. `UPDATE ... WHERE id <= 2` changes rows 1 and 2 only: qty becomes 5. Two rows affected.\n3. `DELETE ... WHERE qty = 0` removes the only row that still has qty 0, the row with id 3. One row affected.\n4. `UPDATE item SET qty = 1` has no WHERE clause, so it applies to all rows of the table. Only rows 1 and 2 remain, so two rows are affected and both end with qty 1.\n\nThe script was run on SQLite 3.39.4 and printed exactly the expected output. PostgreSQL reports the same counts in its command tags (INSERT 0 3, UPDATE 2, DELETE 1, UPDATE 2). The PostgreSQL documentation states that omitting WHERE in an UPDATE means all rows are updated.',
    productionImplications:
      'A missing WHERE in an UPDATE or DELETE is one of the classic production incidents, and the database will not stop you. Run data fixes inside a transaction, check the affected-row count before committing, and prefer matching on the primary key. Many teams run the same WHERE as a SELECT first.',
    misconceptions: [
      {
        claim: 'An UPDATE or DELETE without WHERE is rejected by the database as unsafe.',
        correction: 'It is valid SQL and applies to every row. Some clients and extensions add a guard, but the database itself does not.',
      },
      {
        claim: 'An omitted column in an INSERT is always stored as NULL.',
        correction: 'It receives the column default if there is one, and NULL only when there is no default. A NOT NULL column without default makes the INSERT fail.',
      },
    ],
    modelAnswer:
      'The insert adds three rows with qty defaulting to 0, so it reports 3. The first update touches ids 1 and 2 and reports 2. The delete removes the row that is still at 0, id 3, so 1. The last update has no where clause, so it hits every remaining row, two, and sets qty to 1. Output is 3, 2, 1, 2 and then ids 1 and 2 with qty 1.',
    followUps: [
      {
        prompt: 'How do you make a data fix with a wrong WHERE recoverable?',
        difficulty: 'intermediate',
        keyPoints: [
          'Run it in an explicit transaction and inspect the row count and a sample before COMMIT',
          'RETURNING (PostgreSQL) shows the changed rows',
          'Preview with the same WHERE in a SELECT, and keep a backup of the affected rows',
        ],
      },
    ],
    prerequisites: ['Basic SQL syntax'],
    versions: [{ tech: 'SQLite', range: '3.39', note: 'The script ran on SQLite; PostgreSQL gives the same counts through command tags.' }],
    references: [
      { title: 'PostgreSQL 16 documentation: Updating Data', url: 'https://www.postgresql.org/docs/16/dml-update.html', kind: 'official' },
      { title: 'PostgreSQL 16 documentation: Inserting Data', url: 'https://www.postgresql.org/docs/16/dml-insert.html', kind: 'official' },
    ],
    hints: ['Track the table after every statement, not only at the end.'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'],
      limitations: 'Script re-run (Python 3.11, SQLite 3.39.4): [3, 2, 1, 2] and the final rows. PostgreSQL Updating and Deleting pages fetched (no WHERE affects all rows). PostgreSQL command tags and the default-value rule on the INSERT page were not checked.',
      fingerprint: 'bf7b7bb9b2a69495',
    },
  },
  {
    id: 'databases-sql-016',
    tags: ['inner-join', 'left-join', 'cross-join', 'full-outer-join', 'join-cardinality', 'sql'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'How many rows each kind of join returns',
    prompt:
      'Two tables each hold one column, and the second contains a repeated value. Their contents are in the exhibit.\n\nMatch each query with the number of rows it returns. Each count is used at most once, and one count is not used.',
    exhibits: [
      {
        id: 'data',
        kind: 'code',
        language: 'sql',
        title: 'Table contents',
        code: code`
          -- a.x: 1, 2, 3
          -- b.y: 2, 3, 3, 4
        `,
      },
    ],
    left: [
      { id: 'inner', text: '`SELECT * FROM a JOIN b ON a.x = b.y`' },
      { id: 'left', text: '`SELECT * FROM a LEFT JOIN b ON a.x = b.y`' },
      { id: 'cross', text: '`SELECT * FROM a CROSS JOIN b`' },
      { id: 'full', text: '`SELECT * FROM a FULL JOIN b ON a.x = b.y`' },
    ],
    right: [
      { id: 'three', text: '3 rows' },
      { id: 'four', text: '4 rows' },
      { id: 'five', text: '5 rows' },
      { id: 'seven', text: '7 rows' },
      { id: 'twelve', text: '12 rows' },
    ],
    pairs: { inner: 'three', left: 'four', cross: 'twelve', full: 'five' },
    explanation:
      'Start from the inner join, because every outer join is defined as an inner join plus the unmatched rows.\n\n- **Inner join**: one row per matching pair. The value 2 matches once, and 3 matches the two rows with 3 in b. That is 1 + 2 = 3 rows. The values 1 and 4 have no partner and disappear.\n- **Left join**: the 3 inner rows plus one row for each row of a without a match. The value 1 has no match, so it is kept with NULLs for b: 4 rows.\n- **Cross join**: every combination of a row of a with a row of b, 3 × 4 = 12 rows. It needs no condition.\n- **Full join**: the 3 inner rows, plus the unmatched row of a (1), plus the unmatched row of b (4): 5 rows.\n\nThe unused count 7 is a distractor, for example the result of stacking both tables with UNION ALL (3 + 4). All four queries were run in SQLite 3.39, which supports FULL JOIN since version 3.39, and returned 3, 4, 12 and 5. PostgreSQL defines the joins in the same way.',
    productionImplications:
      'The row count of a join is a sanity check that catches many bugs: a join on a column that is not unique multiplies rows, so a sum over the joined result is inflated; an inner join where an outer join was meant silently drops the rows without a partner. Before trusting a query, estimate the expected row count from the cardinality of the keys: one-to-one, one-to-many or many-to-many.',
    misconceptions: [
      {
        claim: 'A join never returns more rows than the larger of its two inputs.',
        correction: 'When the key repeats on both sides, matches multiply. The inner join here has 3 rows, but a cross join, the extreme case, returns the product of the row counts.',
      },
      {
        claim: 'A LEFT JOIN returns exactly one row per row of the left table.',
        correction: 'It returns at least one row for each left row. A left row with several matches appears once per match.',
      },
    ],
    modelAnswer:
      'I count matching pairs first: 2 matches once and 3 matches twice, so the inner join has three rows. The left join adds the unmatched row 1, so four. The cross join is three times four, twelve, with no condition. The full join adds both unmatched rows, 1 from a and 4 from b, to the three matches, so five.',
    followUps: [
      {
        prompt: 'The left join is followed by WHERE b.y IS NULL. What does the query return, and what is it called?',
        difficulty: 'intermediate',
        keyPoints: [
          'One row: the row of a without a match, the value 1',
          'It is an anti-join, the rows of a with no partner in b',
          'NOT EXISTS expresses the same intent and is safer when b.y can be NULL',
        ],
      },
    ],
    prerequisites: ['Basic SELECT', 'Tables, rows and columns'],
    versions: [{ tech: 'SQLite', range: '3.39+', note: 'FULL JOIN and RIGHT JOIN are supported from SQLite 3.39.0.' }],
    references: [
      { title: 'PostgreSQL 16 documentation: Joined Tables', url: 'https://www.postgresql.org/docs/16/queries-table-expressions.html', kind: 'official' },
    ],
    hints: ['Count the matching pairs of the inner join first, then add the unmatched rows.'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed'],
      limitations: 'Counts 3, 4, 12, 5 and the UNION ALL count 7 re-run in SQLite 3.39.4. Join definitions are standard; the PostgreSQL Joined Tables page was not re-read and PostgreSQL was not run.',
      fingerprint: '29a70bf8ad781d03',
    },
  },
  {
    id: 'databases-sql-017',
    tags: ['aggregation', 'group-by', 'having', 'count', 'null-semantics', 'sql'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'COUNT, DISTINCT and SUM over a column with NULLs, with HAVING',
    prompt:
      'The script groups payments by customer and keeps only the groups with at least two rows. It uses SQLite through Python, but the query is standard SQL and returns the same values on PostgreSQL.\n\nWhat does it print? Python shows SQL NULL as `None`.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'aggregates.py',
        code: code`
          import sqlite3

          db = sqlite3.connect(":memory:")
          db.executescript("""
              CREATE TABLE payment (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, amount INTEGER);
              INSERT INTO payment (customer_id, amount)
              VALUES (1, 10), (1, 10), (1, NULL), (2, NULL), (2, NULL), (3, 5);
          """)
          print(db.execute("""
              SELECT customer_id, COUNT(*), COUNT(amount), COUNT(DISTINCT amount), SUM(amount)
              FROM payment
              GROUP BY customer_id
              HAVING COUNT(*) >= 2
              ORDER BY customer_id
          """).fetchall())
        `,
        expectedOutput: '[(1, 3, 2, 1, 20), (2, 2, 0, 0, None)]\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: '`[(1, 3, 2, 1, 20), (2, 2, 0, 0, None)]`',
        rationale:
          'Correct. COUNT(*) counts rows: 3 and 2. COUNT(amount) skips NULL: 2 and 0. COUNT(DISTINCT amount) counts distinct non-NULL values: 1 (the value 10) and 0. SUM skips NULL, and the sum of no non-NULL values is NULL, not 0. Customer 3 has only one row and is removed by HAVING.',
      },
      {
        id: 'nulls-counted',
        text: '`[(1, 3, 3, 1, 20), (2, 2, 2, 0, 0)]`',
        rationale: 'COUNT(column) counts only non-NULL values, so it is 2 for customer 1 and 0 for customer 2. SUM of values that are all NULL is NULL, not 0.',
      },
      {
        id: 'distinct-not-applied',
        text: '`[(1, 3, 2, 2, 20), (2, 2, 0, 0, None)]`',
        rationale: 'COUNT(DISTINCT amount) counts each distinct value once, so the two rows of value 10 count as 1.',
      },
      {
        id: 'count-star-skips-null',
        text: '`[(1, 2, 2, 1, 20)]`',
        rationale:
          'COUNT(*) counts rows whatever their values, so customer 1 has 3 and customer 2 has 2 and both pass `HAVING COUNT(*) >= 2`. Only COUNT(column) ignores NULLs.',
      },
      {
        id: 'having-ignored',
        text: '`[(1, 3, 2, 1, 20), (2, 2, 0, 0, None), (3, 1, 1, 1, 5)]`',
        rationale: 'HAVING filters whole groups after aggregation. Customer 3 forms a group of one row, and 1 is not at least 2, so the group is removed.',
      },
    ],
    answer: 'correct',
    explanation:
      'The query is evaluated in this order: FROM, then GROUP BY forms one group per customer, then the aggregates are computed per group, then HAVING removes the groups that fail its condition, and finally ORDER BY sorts.\n\nThe four aggregates differ only in what they look at:\n\n- `COUNT(*)` counts the rows of the group.\n- `COUNT(amount)` counts the rows whose amount is not NULL.\n- `COUNT(DISTINCT amount)` counts the different non-NULL values.\n- `SUM(amount)` adds the non-NULL values, and gives NULL when there are none.\n\nThe PostgreSQL documentation states these rules: count(*) computes the number of input rows, count of an expression the number of rows where it is not null, most aggregates skip nulls, and sum of no rows returns null. The script was run on SQLite 3.39.4 and printed the expected output. The documentation page for aggregate functions does not discuss DISTINCT; the DISTINCT result was confirmed by running.',
    productionImplications:
      'An average over a nullable column silently excludes the NULL rows, so a metric can look healthy while a third of the data is missing. Use COUNT(*) when you mean rows, COUNT(column) when you mean values, and COALESCE(SUM(x), 0) when an empty or all-NULL group must show zero. Put row filters in WHERE, which runs before grouping and lets the database discard rows early, and use HAVING only for conditions on aggregates.',
    misconceptions: [
      {
        claim: 'COUNT(column) and COUNT(*) always return the same number.',
        correction: 'They differ whenever the column contains NULL. COUNT(column) skips NULL values.',
      },
      {
        claim: 'SUM over a group of NULLs is 0.',
        correction: 'It is NULL. Use COALESCE to turn it into 0 where a number is needed.',
      },
    ],
    modelAnswer:
      'Group one has three rows, two non-NULL amounts, both 10, so count star is 3, count of amount is 2, count distinct is 1 and the sum is 20. Group two has two rows with NULL amounts, so 2, 0, 0, and the sum is NULL because there are no values to add. Customer three has one row and having removes it.',
    followUps: [
      {
        prompt: 'When would you move the condition amount IS NOT NULL from HAVING to WHERE, and does the result change?',
        difficulty: 'intermediate',
        keyPoints: [
          'A condition on a single row belongs in WHERE: it filters before grouping',
          'HAVING can only test group-level values or grouped columns',
          'Moving it changes counts such as COUNT(*) because the NULL rows no longer enter the groups',
        ],
      },
    ],
    prerequisites: ['Basic SELECT', 'NULL as a missing value'],
    versions: [{ tech: 'SQLite', range: '3.39', note: 'The script ran on SQLite; the aggregates are standard SQL.' }],
    references: [
      { title: 'PostgreSQL 16 documentation: Aggregate Functions', url: 'https://www.postgresql.org/docs/16/functions-aggregate.html', kind: 'official' },
      { title: 'PostgreSQL 16 documentation: Grouping and HAVING', url: 'https://www.postgresql.org/docs/16/queries-table-expressions.html', kind: 'official' },
    ],
    hints: ['Compute the five values for each customer by hand, then apply HAVING to the groups.'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'],
      limitations: 'Script re-run (Python 3.11, SQLite 3.39.4) and prints the keyed tuple. Aggregate and NULL rules as quoted from the PostgreSQL 16 aggregate page by the author, not re-fetched. PostgreSQL not run.',
      fingerprint: '595c0e0bb6db734c',
    },
  },
  {
    id: 'databases-sql-018',
    tags: ['normalization', 'update-anomaly', 'functional-dependency', 'second-normal-form', 'schema-design'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What goes wrong when one table mixes facts about students and courses',
    prompt:
      'A university stores enrolments in one table whose primary key is the pair (`student_id`, `course_id`):\n\n`enrollment(student_id, course_id, student_name, course_title, grade)`\n\nA student has one name and a course has one title, whatever the enrolments are. Select **all** statements that are correct.',
    options: [
      {
        id: 'update',
        text: 'Renaming a course means updating every enrolment row of that course; a missed row leaves the same course with two titles.',
        rationale:
          'Correct. The title is a fact about the course, but it is stored once per enrolment. This redundancy is the source of the update anomaly.',
      },
      {
        id: 'insert',
        text: 'A new course that nobody has enrolled in yet cannot be recorded without inventing a student, because both key columns must have a value.',
        rationale: 'Correct. This is the insertion anomaly: a fact about a course can only be stored together with an enrolment.',
      },
      {
        id: 'delete',
        text: 'Deleting the last enrolment of a course also deletes the course title, so the fact that the course exists is lost.',
        rationale: 'Correct. This is the deletion anomaly: removing one fact removes another that was stored in the same row.',
      },
      {
        id: 'partial-dependency',
        text: 'The cause is that `student_name` depends only on `student_id` and `course_title` only on `course_id`, each on part of the key, which breaks second normal form.',
        rationale:
          'Correct. A non-key column that depends on only part of a composite key is a partial dependency. Splitting into student, course and enrolment tables removes it: each fact is then stored once.',
      },
      {
        id: 'index',
        text: 'Adding an index on `course_id` removes the anomalies, because lookups of a course become unique.',
        rationale: 'An index speeds up lookups. It does not change how many rows repeat the title, so the redundancy and the anomalies remain.',
      },
      {
        id: 'first-normal-form',
        text: 'The table is not in first normal form because it has five columns.',
        rationale:
          'First normal form concerns atomic values and no repeating groups, not the number of columns. The table has atomic values, so the problem is a dependency on part of the key, not first normal form.',
      },
    ],
    answer: ['update', 'insert', 'delete', 'partial-dependency'],
    explanation:
      'Normalization starts from **functional dependencies**: a column A determines a column B when each value of A goes with exactly one value of B. Here `student_id` determines `student_name`, and `course_id` determines `course_title`, while only the pair determines `grade`.\n\nBecause the key is the pair, the name and the title are stored once for every enrolment. That redundancy is the cause of the three anomalies: **update** (change one copy, miss another), **insertion** (cannot store a course without an enrolment) and **deletion** (deleting an enrolment deletes the course fact).\n\nThe repair follows from the dependencies: `student(student_id, student_name)`, `course(course_id, course_title)` and `enrollment(student_id, course_id, grade)` with foreign keys. Each fact now lives in exactly one row. In normal-form terms, the original table violates second normal form, since non-key columns depend on part of the key. Third normal form addresses the related case where a non-key column depends on another non-key column.',
    productionImplications:
      'Redundant copies of a fact drift apart in production: addresses, prices and product names stored in many rows become inconsistent after a partial update or a failed batch. Finding the dependencies before designing the tables is cheaper than cleaning the data afterwards. Denormalization is still legitimate, for reads or reporting, but then you own the job of keeping copies in sync.',
    misconceptions: [
      {
        claim: 'Normalization is about reducing the number of columns or making tables smaller.',
        correction: 'It is about storing each fact once, driven by dependencies between columns. It usually produces more tables with fewer repeated values.',
      },
      {
        claim: 'An index or a constraint on the repeated column fixes the redundancy.',
        correction: 'Neither removes the duplicated values. A constraint can reject a contradiction, but only a design change removes the repetition.',
      },
    ],
    modelAnswer:
      'The name depends only on the student and the title only on the course, so they repeat on every enrolment. Renaming a course must touch many rows, a course without students cannot be stored, and deleting the last enrolment loses the course. That is a partial dependency on the composite key, a second normal form violation. I would split it into student, course and enrolment tables with foreign keys.',
    followUps: [
      {
        prompt: 'The enrolment table also stores `advisor_name` and `advisor_room`, and the room depends on the advisor. What is that, and how do you fix it?',
        difficulty: 'intermediate',
        keyPoints: [
          'A transitive dependency: non-key column advisor_room depends on another non-key column, advisor_name; third normal form',
          'Move advisor facts to an advisor table keyed by advisor and reference it',
          'Check what actually identifies an advisor before choosing the key',
        ],
      },
    ],
    prerequisites: ['Primary keys', 'Tables, rows and columns'],
    versions: [],
    references: [
      {
        title: 'Microsoft Learn: Database normalization description',
        url: 'https://learn.microsoft.com/en-us/office/troubleshoot/access/database-normalization-description',
        kind: 'article',
      },
      { title: 'C. J. Date: An Introduction to Database Systems', kind: 'book', locator: 'Chapters on functional dependencies and further normalization' },
    ],
    hints: ['Which column or columns determine student_name? Which determine course_title?'],
    estimatedSeconds: 150,
    review: {
      status: 'draft',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      limitations: 'Stays draft. Reasoned from functional dependencies; the Microsoft Learn page supports redundancy, insertion problems and 3NF but is informal about 2NF. The formal partial-dependency definition and the Date chapter were not checked against an authoritative source.',
    },
  },
])
