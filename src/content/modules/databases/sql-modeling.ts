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
        text: 'With `ORDER BY` and no frame clause, the frame runs to the last row that ties with the current row on `booked_on`. Order by `booked_on, id` and state `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`.',
        rationale:
          'Correct. The default frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, and in `RANGE` mode the current row includes all its peers, meaning rows with an equal sort key. A `ROWS` frame counts physical rows, and the extra sort key makes their order deterministic.',
      },
      {
        id: 'partition',
        text: 'The partition is too coarse. Use `PARTITION BY account_id, booked_on` so each day is summed separately.',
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
])
