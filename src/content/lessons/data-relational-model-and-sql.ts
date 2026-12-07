import { defineLessons } from '../define'

/**
 * Part 4.1 lesson for the relational model and the core of SQL (batch 8b). Every practice step
 * reuses an existing mapped item. The SQL outputs quoted in the text were produced with
 * Python 3.11 and SQLite 3.39.4; PostgreSQL differences are stated where they matter.
 */
export default defineLessons([
  {
    id: 'data-relational-model-and-sql',
    title: 'The relational model and core SQL: tables, algebra, joins, aggregates and NULL',
    objectives: [
      { concept: 'relational-model', objective: 'rm-structure' },
      { concept: 'relational-model', objective: 'rm-keys' },
      { concept: 'relational-algebra', objective: 'ra-operators' },
      { concept: 'relational-algebra', objective: 'ra-translate' },
      { concept: 'relational-algebra', objective: 'ra-bag' },
      { concept: 'sql-dml-basics', objective: 'sdb-select' },
      { concept: 'sql-dml-basics', objective: 'sdb-modify' },
      { concept: 'sql-joins-subqueries', objective: 'sjq-join-types' },
      { concept: 'sql-joins-subqueries', objective: 'sjq-outer-filter' },
      { concept: 'sql-joins-subqueries', objective: 'sjq-subqueries' },
      { concept: 'sql-aggregation-null', objective: 'san-aggregates' },
      { concept: 'sql-aggregation-null', objective: 'san-null' },
    ],
    level: 2,
    prerequisites: [],
    minutes: 70,
    segments: [
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: what a table promises',
        items: [{ kind: 'question', id: 'databases-sql-013' }],
      },
      {
        id: 'tables-and-keys',
        type: 'explanation',
        title: 'Tables, rows, columns and keys',
        depths: {
          refresher: [
            '- A **table** (relation) has fixed, named, typed **columns** (attributes) and any number of **rows** (tuples).',
            '- A SQL table is a **bag**: identical rows can repeat unless a key forbids it. It has **no row order**; only `ORDER BY` orders a result.',
            '- A **primary key** is unique and not null and identifies a row. `UNIQUE` forbids repeats (NULLs aside). A **foreign key** must match a row of another table.',
            '- `NULL` marks a missing value and is allowed in any column that is not `NOT NULL`.',
          ].join('\n'),
          foundational: [
            'The relational model stores everything as **relations**. In SQL a relation is a table: a header of columns, each with a name and a data type, and a body of rows. The columns are part of the table definition; the number of rows changes with the data. A type is a promise: PostgreSQL rejects text in a numeric column (SQLite is the exception, with flexible typing, so do not generalise from it).',
            '',
            'The theory says a relation is a **set**: no duplicates and no order. SQL relaxes both. A table is a **bag**, so two rows with identical values can coexist, and PostgreSQL states that SQL does not assign unique identifiers to rows. There is also no stored order: a `SELECT` without `ORDER BY` returns rows in an unspecified order that must not be relied on.',
            '',
            '**Keys** restore identity. A **candidate key** is a minimal set of columns whose values are unique across the table. You choose one as the **primary key**: unique and not null, so every row has an identity. A `UNIQUE` constraint declares another candidate key; it may allow NULLs, and two NULLs do not count as equal. A **foreign key** is a column or set of columns that must equal the key of a row in another table, which is how tables link: an `order_line.product_id` must name an existing `product.id`.',
            '',
            'A **surrogate key** is a generated id with no business meaning (a sequence or a UUID); a **natural key** is a business value (an ISO country code, an invoice number). Surrogate keys are stable when the business value changes; natural keys avoid an extra column and make the data self-describing. Either way, declare the natural candidate keys `UNIQUE` too.',
            '',
            '**Common misconceptions.** (1) Rows come back in insertion order: they do not, a small test table only looks ordered. (2) A table without a primary key rejects duplicates: it does not, uniqueness is a constraint you declare. (3) A primary key and an index are the same thing: the database builds an index to enforce it, but the guarantee is uniqueness and not null.',
          ].join('\n'),
        },
        simplifications: [
          'Composite keys, deferrable constraints and referential actions (ON DELETE) are left to the relational-integrity concept.',
        ],
      },
      {
        id: 'algebra-and-sql',
        type: 'explanation',
        title: 'Relational algebra, and the bag-versus-set gap',
        depths: {
          refresher: [
            '- **Selection** σ keeps rows (SQL `WHERE`). **Projection** π keeps columns (the `SELECT` list). **Union**, **difference** and **intersection** combine two relations with the same columns (`UNION`, `EXCEPT`, `INTERSECT`). **Cartesian product** pairs every row with every row (`CROSS JOIN`). A **join** is a product followed by a selection (`JOIN ... ON`). **Rename** ρ gives new names.',
            '- The algebra works on **sets**; SQL works on **bags**. Duplicates need `DISTINCT`, and `UNION` removes them while `UNION ALL` keeps them.',
          ].join('\n'),
          foundational: [
            'Relational algebra is the small language of operators that every SQL query is built from. Each operator takes relations and returns a relation, so they compose like functions.',
            '',
            '- **Selection** σ condition (R): the rows of R that satisfy the condition. SQL: `WHERE`.',
            '- **Projection** π a, b (R): only columns a and b, with duplicate rows collapsed. SQL: the `SELECT` list, plus `DISTINCT` for the collapse.',
            '- **Union**, **difference** and **intersection**: the usual set operations, on relations with the same columns. SQL: `UNION`, `EXCEPT`, `INTERSECT`. Difference is not symmetric: `A EXCEPT B` is not `B EXCEPT A`.',
            '- **Cartesian product** R × S: every pairing. SQL: `CROSS JOIN`. With N and M rows the result has N × M rows.',
            '- **Join** R ⋈ S on a condition: a product followed by a selection. SQL: `JOIN ... ON`.',
            '',
            'To translate an expression, read it from the inside out: `π name ( employee ⋈ dept_id = id  σ dname = Ops (dept) )` selects the Ops department, joins it to employees by department id, and keeps the employee name.',
            '',
            'The gap that matters in practice is **sets versus bags**. A relation never holds the same tuple twice, but a SQL result can. Projection in SQL keeps duplicates unless you write `DISTINCT`; `UNION` removes duplicates like `DISTINCT` while `UNION ALL` keeps them; and a join returns one row per matching pair, so a value that occurs *m* times on one side and *n* times on the other contributes *m* × *n* rows.',
            '',
            '**Common misconceptions.** (1) `SELECT` is selection: in SQL it is the projection, and `WHERE` is the selection. (2) A query result is a set, so duplicates vanish: not without `DISTINCT` or `UNION`.',
          ].join('\n'),
        },
      },
      {
        id: 'algebra-diagram',
        type: 'diagram',
        title: 'Where each algebra operator lives in SQL',
        purpose:
          'Notice that each operator has a clause or keyword, and that the only operator with no automatic counterpart is the set-semantics rule: removing duplicates needs DISTINCT.',
        exhibit: {
          id: 'algebra-to-sql',
          kind: 'table',
          title: 'Relational algebra operators and their SQL form',
          columns: ['Operator', 'Algebra', 'SQL', 'Note'],
          rows: [
            [
              'Selection',
              'σ condition (R)',
              'WHERE condition',
              'Keeps rows for which the condition is true; unknown (NULL) is dropped.',
            ],
            ['Projection', 'π a, b (R)', 'SELECT a, b', 'Algebra collapses duplicates; SQL needs SELECT DISTINCT.'],
            ['Union', 'R ∪ S', 'UNION', 'UNION removes duplicates; UNION ALL keeps them.'],
            ['Difference', 'R − S', 'EXCEPT', 'Not symmetric.'],
            ['Intersection', 'R ∩ S', 'INTERSECT', 'Defined by union and difference.'],
            ['Product', 'R × S', 'CROSS JOIN', 'N × M rows.'],
            ['Join', 'R ⋈ S', 'JOIN ... ON', 'A product followed by a selection.'],
          ],
          caption: 'SQL results are bags; the algebra operates on sets.',
        },
        alt: 'A table with seven rows, one per operator: selection is WHERE, projection is the SELECT list, union is UNION, difference is EXCEPT, intersection is INTERSECT, product is CROSS JOIN, and join is JOIN with ON. Notes say that SQL keeps duplicates unless DISTINCT or UNION is used, that difference is not symmetric, and that a product has N times M rows.',
      },
      {
        id: 'select-and-dml',
        type: 'explanation',
        title: 'SELECT and the statements that change rows',
        depths: {
          refresher: [
            '- `SELECT` clauses run in a **logical order** that is not the written order: `FROM` and joins, `WHERE`, `GROUP BY`, aggregates, `HAVING`, window functions, `SELECT` list, `DISTINCT`, `ORDER BY`, `LIMIT`.',
            '- So an alias or a window result from the `SELECT` list cannot be used in `WHERE`.',
            '- `INSERT` adds rows (omitted columns get their default). `UPDATE` and `DELETE` act on the rows matching `WHERE`, and on **all rows** if it is missing. Check the affected-row count.',
          ].join('\n'),
          foundational: [
            'A `SELECT` is written in one order and evaluated in another. Roughly: take the tables in `FROM` and apply the joins; keep rows that satisfy `WHERE`; form groups with `GROUP BY`; compute aggregates and drop groups with `HAVING`; evaluate window functions and the `SELECT` list; remove duplicates with `DISTINCT`; sort with `ORDER BY`; cut with `LIMIT`. This explains a common error: `WHERE rn = 1` cannot use the `rn` that a window function computes later in the same query, so you wrap the query in a subquery or CTE.',
            '',
            '**Conditions** combine with `AND`, `OR` and `NOT`. Negating a compound condition follows De Morgan: `NOT (a AND b)` is `NOT a OR NOT b`, and the opposite of `seats > 5` is `seats <= 5`, not `seats < 5`.',
            '',
            'The statements that change data work on rows, and the `WHERE` clause chooses which:',
            '',
            '- `INSERT INTO t (a, b) VALUES (...), (...)` adds one row per value list. Columns you leave out receive their default value.',
            '- `UPDATE t SET a = ... WHERE ...` changes the matching rows only. `DELETE FROM t WHERE ...` removes them.',
            '- Without `WHERE`, both apply to **every row**. The PostgreSQL manual says so plainly for `DELETE`: all rows are deleted.',
            '',
            'Every statement reports the number of rows it affected. In a fix-up script, check that number against what you expect before you commit. The PostgreSQL `RETURNING` clause shows the changed rows themselves.',
            '',
            '**Common misconceptions.** (1) A missing `WHERE` is rejected as unsafe: the database runs it. (2) An omitted column is always NULL: it takes its default, and NULL only when there is none.',
          ].join('\n'),
        },
      },
      {
        id: 'joins-and-subqueries',
        type: 'explanation',
        title: 'Joins, fan-out and subqueries',
        depths: {
          refresher: [
            '- **Inner** join: matching pairs only. **Left** join: inner rows plus every unmatched left row with NULLs. **Full**: both sides kept. **Cross**: all pairs.',
            '- For an outer join, a condition in `ON` decides which rows match; the same condition in `WHERE` runs afterwards and removes the NULL-extended rows, which turns the outer join into an inner join.',
            '- Joining on a non-unique key **multiplies rows** and inflates `COUNT` and `SUM`.',
            '- `EXISTS`, `IN` and scalar subqueries; a correlated subquery uses the outer row. `NOT IN` over a list that contains NULL returns no rows; `NOT EXISTS` does not have that trap.',
          ].join('\n'),
          foundational: [
            'A join builds a result from pairs of rows. With tables `a(x)` holding 1, 2, 3 and `b(y)` holding 2, 3, 3, 4, joining on `x = y` gives three pairs: (2,2) and two copies of (3,3). That is the **inner join**. A **left join** adds the unmatched left row 1 with NULL for `y`, so 4 rows. A **full join** also adds the unmatched right row 4: 5 rows. A **cross join** has no condition and returns 3 × 4 = 12 rows. (All four counts were run in SQLite.)',
            '',
            "**ON versus WHERE.** In an outer join the `ON` condition is applied *while matching*, so unmatched rows of the preserved side survive with NULLs. A `WHERE` condition is applied *after* the join. `WHERE o.status = 'PAID'` on a left join discards every row whose `o.status` is NULL, which are exactly the customers without orders, so the query silently becomes an inner join. Put conditions on the optional side in `ON`.",
            '',
            '**Fan-out.** A join returns one row per matching pair. If an order has three events and you join orders to events, the order appears three times, and `SUM(order.total)` counts it three times. Before trusting a joined aggregate, compare the row count with the count you expect, or aggregate first and join the result.',
            '',
            '**Subqueries.** A subquery is a query inside a query. A *scalar* subquery returns one value. `x IN (subquery)` tests membership. `EXISTS (subquery)` tests whether the subquery returns any row; when it refers to the outer row it is *correlated* and is evaluated as if once per outer row. **Anti-join** ("customers with no paid order") is written `NOT EXISTS`, or `LEFT JOIN ... WHERE right.key IS NULL`.',
            '',
            'Prefer `NOT EXISTS` to `NOT IN`. `x NOT IN (1, 2, NULL)` means `x <> 1 AND x <> 2 AND x <> NULL`; the last comparison is unknown, so the whole condition is never true and the query returns no rows. PostgreSQL documents that `NOT IN` yields null, not true, when the list holds a null.',
            '',
            '**Common misconceptions.** (1) A left join returns exactly one row per left row: one per match, at least one. (2) `ON` and `WHERE` are interchangeable: only for inner joins.',
          ].join('\n'),
        },
      },
      {
        id: 'worked-fan-out',
        type: 'worked-example',
        title: 'Worked example: a revenue report that doubles',
        problem:
          "A dashboard must show the total order value per customer. `orders` has (id 1, customer 10, total 100), (2, 10, 50) and (3, 20, 70). `order_event` records each order's history: order 1 has the events created and shipped, order 2 has created, order 3 has created, shipped and delivered. A developer joins the two tables to also show the latest event, and the report shows 250 for customer 10 and 210 for customer 20. The expected values are 150 and 70. Find the cause and fix the query.",
        assumptions: [
          'SQLite 3.39 was used to produce the numbers; the queries are standard SQL and behave the same in PostgreSQL.',
          'Each order has one or more events; an order is never missing from `orders`.',
        ],
        steps: [
          {
            text: 'Run the aggregate without the join: `SELECT customer_id, SUM(total) FROM orders GROUP BY customer_id`. It returns (10, 150) and (20, 70).',
            why: 'This is the reference. If the unjoined query already disagrees with the expectation, the data is the problem; here it agrees, so the join is.',
            state: 'customer 10: 100 + 50 = 150 · customer 20: 70',
          },
          {
            text: 'Count the rows the join produces per order: order 1 has 2 events, order 2 has 1, order 3 has 3. Joined, the six rows repeat each order once per event.',
            why: 'A join returns one row per matching pair, so an order with k events is repeated k times before the aggregate sees it.',
            state: 'order 1 ×2 · order 2 ×1 · order 3 ×3',
          },
          {
            text: 'Add the repeated totals: customer 10 gets 100 × 2 + 50 × 1 = 250, customer 20 gets 70 × 3 = 210. This reproduces the numbers on the dashboard.',
            why: 'Reproducing the wrong number from the cause proves the cause. Do this before changing the query.',
            state: '250 and 210',
          },
          {
            text: 'Write the fix: aggregate `orders` alone, and bring in the latest event through a correlated subquery or a join to a table that has one row per order. Never join to a many-row table and then `SUM` a column of the one-row side.',
            why: 'The aggregate must run over a set of rows that holds each order once. Moving the aggregation, or reducing the right side to one row per key, restores that.',
            learnerCompletes: true,
          },
        ],
        result:
          'The join repeated every order once per event, so the sums were multiplied by the number of events: 250 and 210 instead of 150 and 70. Aggregating orders without the event join, and fetching the latest event separately, gives 150 and 70.',
        incorrectApproach: {
          approach:
            'Writing `SUM(DISTINCT o.total)` or adding `SELECT DISTINCT` to the joined query to "remove the duplicates".',
          whyItFails:
            '`SELECT DISTINCT` is applied after the grouping, when there is already one row per customer, so it changes nothing. `SUM(DISTINCT o.total)` happens to give 150 and 70 on this data, but it collapses equal values, not repeated rows: if the second order of customer 10 also had a total of 100, the customer would show 100 instead of 200. It hides the fan-out and fails on other data.',
        },
        next: { kind: 'question', id: 'databases-sql-004' },
      },
      {
        id: 'aggregation-and-null',
        type: 'explanation',
        title: 'Aggregates, GROUP BY, HAVING and NULL',
        depths: {
          refresher: [
            '- `GROUP BY` makes one group per distinct value. Aggregates summarise a group: `COUNT(*)` counts rows, `COUNT(col)` counts non-NULL values, `COUNT(DISTINCT col)` counts distinct non-NULL values; `SUM`, `AVG`, `MIN`, `MAX` skip NULLs.',
            '- `SUM` of no non-NULL values is **NULL**, not 0: use `COALESCE`.',
            '- `WHERE` filters rows **before** grouping; `HAVING` filters groups **after**.',
            '- `NULL` means unknown. `x = NULL` is unknown, never true: use `IS NULL` or `IS DISTINCT FROM`. A `WHERE` keeps only rows that are true.',
          ].join('\n'),
          foundational: [
            'An aggregate collapses a group of rows into one value. `GROUP BY customer_id` forms one group per customer, and every column in the `SELECT` list must either be grouped or be inside an aggregate.',
            '',
            'Which rows each aggregate sees is where the surprises are. For the values 10, 10 and NULL in one group: `COUNT(*)` is 3, `COUNT(amount)` is 2, `COUNT(DISTINCT amount)` is 1, and `SUM(amount)` is 20. For a group of only NULLs, `COUNT(amount)` is 0 and `SUM(amount)` is NULL. Use `COALESCE(SUM(amount), 0)` where a number is needed. PostgreSQL documents these rules: aggregates other than `COUNT(*)` ignore null inputs, and `SUM` of no rows is null.',
            '',
            '**WHERE versus HAVING.** `WHERE` runs on individual rows before the groups are formed, so it can discard rows early and cannot refer to an aggregate. `HAVING` runs on the finished groups and is the place for conditions such as `COUNT(*) >= 2`.',
            '',
            '**NULL and three-valued logic.** NULL marks a missing or unknown value. A comparison with it, even `NULL = NULL`, is *unknown*, not true or false. `AND`, `OR` and `NOT` extend to three values, and `WHERE` keeps only the rows for which the condition is true, so unknown rows disappear. Test with `IS NULL` and `IS NOT NULL`, or with `IS DISTINCT FROM`, which treats NULL as an ordinary value. This is why `WHERE x <> 5` also drops rows where `x` is NULL, and why a NULL inside a `NOT IN` list empties the result.',
            '',
            '`UNIQUE` allows several NULLs in PostgreSQL, because two NULLs are not equal. Oracle differs in a way that matters when you migrate: it treats an empty string as NULL, so a `NOT NULL` column rejects an empty string there and accepts it in PostgreSQL.',
            '',
            '**Common misconceptions.** (1) `COUNT(col)` equals `COUNT(*)`: only when the column has no NULLs. (2) `SUM` over NULLs is 0: it is NULL. (3) `x = NULL` finds the NULL rows: it finds none.',
          ].join('\n'),
        },
      },
      {
        id: 'guided-join-counts',
        type: 'guided',
        title: 'Guided practice: row counts of four joins',
        item: { kind: 'question', id: 'databases-sql-016' },
        support:
          'Count the matching pairs of the inner join first, then add the unmatched rows for each outer join. A cross join needs no matching: multiply the row counts. Hints are available.',
      },
      {
        id: 'recall-set-operators',
        type: 'recall',
        title: 'Recall: the set operators',
        item: { kind: 'question', id: 'databases-sql-010' },
      },
      {
        id: 'apply-aggregates',
        type: 'application',
        title: 'Application: aggregates over NULLs, with HAVING',
        item: { kind: 'question', id: 'databases-sql-017' },
      },
      {
        id: 'apply-dml',
        type: 'application',
        title: 'Application: four statements and the rows they touch',
        item: { kind: 'question', id: 'databases-sql-015' },
      },
      {
        id: 'apply-anti-join',
        type: 'application',
        title: 'Application: customers who never paid',
        item: { kind: 'exercise', id: 'exercise-sql-never-paid' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A table has fixed typed columns and a bag of rows with no inherent order; keys give rows identity, foreign keys link tables.',
          'Selection is WHERE, projection is the SELECT list, and joins are products with a condition; SQL keeps duplicates unless you write DISTINCT or UNION.',
          'UPDATE and DELETE without WHERE touch every row. Check the affected-row count.',
          'An outer-join filter on the optional side belongs in ON; in WHERE it turns the join into an inner join. Joins on non-unique keys multiply rows.',
          'COUNT(*) counts rows, COUNT(col) skips NULLs, SUM of nothing is NULL, and NOT IN with a NULL returns nothing: prefer NOT EXISTS.',
        ],
      },
    ],
    completion: { attempt: ['recall-set-operators', 'apply-aggregates', 'apply-dml', 'apply-anti-join'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'SQL results, join counts, fan-out sums 250 and 210 and the SUM DISTINCT claim re-run in SQLite 3.39; PostgreSQL Table Basics, Update, Delete and Subquery pages fetched. Algebra notation, surrogate versus natural keys, Oracle empty string and UNIQUE with NULLs rest on reviewed items or judgement. PostgreSQL not run.',
      fingerprint: 'be0cc1bfa97776ae',
    },
  },
])
