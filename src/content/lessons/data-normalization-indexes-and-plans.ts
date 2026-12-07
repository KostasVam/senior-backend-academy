import { defineLessons } from '../define'

/**
 * Part 4.1 lesson for schema design, indexes and reading query plans (batch 8b). Plan lines
 * quoted for SQLite come from EXPLAIN QUERY PLAN on SQLite 3.39.4 in Python 3.11; PostgreSQL
 * wording and costs differ, and the PostgreSQL claims are quoted from its 16 documentation.
 */
export default defineLessons([
  {
    id: 'data-normalization-indexes-and-plans',
    title: 'Normalization, indexes and reading a query plan',
    objectives: [
      { concept: 'normalization', objective: 'nrm-anomalies' },
      { concept: 'normalization', objective: 'nrm-denorm' },
      { concept: 'database-indexes', objective: 'idx-what' },
      { concept: 'database-indexes', objective: 'idx-types' },
      { concept: 'database-indexes', objective: 'idx-design' },
      { concept: 'query-execution-plans', objective: 'qe-order' },
      { concept: 'query-execution-plans', objective: 'qe-explain' },
      { concept: 'query-execution-plans', objective: 'qe-joins' },
    ],
    level: 2,
    prerequisites: ['relational-model', 'sql-joins-subqueries'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['relational-model', 'sql-joins-subqueries'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: what an index does',
        items: [{ kind: 'question', id: 'databases-plans-013' }],
      },
      {
        id: 'normalization-explained',
        type: 'explanation',
        title: 'Storing each fact once: normalization',
        depths: {
          refresher: [
            '- A **functional dependency** A → B means each value of A goes with exactly one value of B.',
            '- A table that stores a fact in many rows has **anomalies**: update (change one copy, miss another), insertion (cannot store a fact without an unrelated one) and deletion (deleting a row loses another fact).',
            '- **1NF**: atomic values, no repeating groups. **2NF**: no non-key column depends on part of a composite key. **3NF**: no non-key column depends on another non-key column. Informally: the key, the whole key and nothing but the key.',
            '- Fix by splitting so each fact has one home and linking with foreign keys. **Denormalize** only for a measured read problem, and then own the consistency.',
          ].join('\n'),
          foundational: [
            'Take `enrollment(student_id, course_id, student_name, course_title, grade)` with the primary key (`student_id`, `course_id`). A student has one name and a course has one title, but the table stores the name once per enrolment and the title once per enrolment. The dependencies are `student_id → student_name` and `course_id → course_title`, and only the pair determines `grade`.',
            '',
            'That redundancy causes three **anomalies**. *Update*: renaming a course means changing every enrolment of that course; in our test data a single-row update left course 101 with two different titles. *Insertion*: a new course with no students cannot be recorded, because both key columns need a value. *Deletion*: deleting the last enrolment of a course also deletes the only record that the course exists.',
            '',
            "The remedy follows from the dependencies: `student(student_id, student_name)`, `course(course_id, course_title)` and `enrollment(student_id, course_id, grade)`, with foreign keys from enrollment to the other two. Each fact now has one row. In normal-form terms, the original violated **second normal form**, because non-key columns depended on part of the key. **Third normal form** covers the neighbouring case: a column that depends on another non-key column (an advisor's room that depends on the advisor) belongs in its own table.",
            '',
            '**Denormalization** is the deliberate step back. A reporting table, a cached total or a JSON column stores facts redundantly so that reads need no joins. It is legitimate when you have measured a read problem, and then somebody owns keeping the copies equal: a trigger, a materialized view, or application code that updates both. Storing category-specific attributes as `jsonb` instead of a wide table or an entity-attribute-value layout is the same trade: flexibility and fewer joins in exchange for weaker constraints.',
            '',
            '**Common misconceptions.** (1) Normalization means fewer columns or smaller tables: it means one home per fact. (2) An index or a constraint on the repeated column removes the redundancy: it does not. (3) Denormalize early for speed: that buys update anomalies with no measurement.',
          ].join('\n'),
        },
        simplifications: [
          'Boyce-Codd and higher normal forms are not covered; the informal 1NF to 3NF rules stand in for the formal definitions with candidate keys.',
        ],
      },
      {
        id: 'decomposition-diagram',
        type: 'diagram',
        title: 'One table becomes three',
        purpose:
          'Notice that the title Databases appears twice before the split and once after, and that a course without enrolments can only exist after the split.',
        exhibit: {
          id: 'enrollment-split',
          kind: 'table',
          title: 'Before and after splitting enrollment by its dependencies',
          columns: ['Table', 'Columns', 'Rows in the example', 'Anomaly removed'],
          rows: [
            [
              'enrollment (before)',
              'student_id, course_id, student_name, course_title, grade',
              '4 rows; the title Databases repeats for two enrolments',
              'None: update, insertion and deletion anomalies all present',
            ],
            ['student', 'student_id, student_name', '3 rows (Ana, Ben, Cy)', 'A student is renamed in one place'],
            [
              'course',
              'course_id, course_title',
              '2 rows (101, 102)',
              'A course exists without students; one title to update',
            ],
            [
              'enrollment (after)',
              'student_id, course_id, grade; foreign keys to student and course',
              '4 rows',
              'Holds only what depends on the whole key',
            ],
          ],
          caption: 'The names and titles are stored once each.',
        },
        alt: 'A table comparing the design before and after normalization. Before, one enrollment table with five columns and four rows repeats the course title and the student name. After, there are three tables: student with three rows, course with two rows, and enrollment with student id, course id and grade, linked by foreign keys. The last column says which anomaly each change removes.',
      },
      {
        id: 'indexes-explained',
        type: 'explanation',
        title: 'Indexes: faster lookups, slower writes',
        depths: {
          refresher: [
            '- An **index** is a separate sorted structure (usually a **B-tree**) from column values to rows. A lookup walks the tree instead of scanning the table.',
            '- Cost: **space** and **work on every INSERT, DELETE and UPDATE** of an indexed column. The planner decides per query whether to use it; a predicate that matches much of the table is cheaper to scan.',
            '- Types: B-tree (equality, range, order), hash (equality), **partial** (only rows matching a predicate), **covering** (`INCLUDE`, allows index-only scans), GIN (arrays, JSONB, full text), BRIN (huge, naturally ordered tables).',
            '- **Composite** index `(a, b)`: equality columns first, then the range or sort column. A function on the column (`lower(email) = ...`) defeats a plain index; use an expression index.',
          ].join('\n'),
          foundational: [
            'Without an index, `WHERE customer_id = 42` has to read every row. An index on `customer_id` stores the values in sorted order, each with a pointer to its row, so the database walks a few levels of a tree to reach the matching entries. The PostgreSQL manual compares it with the index at the back of a book. In SQLite 3.39 the plan for this query changes from `SCAN orders` to `SEARCH orders USING INDEX orders_customer (customer_id=?)` the moment the index exists.',
            '',
            'The index is a second copy of part of the data that the database must keep in step. Every `INSERT` adds an entry, a `DELETE` eventually has its entry removed (in PostgreSQL by vacuum), and an `UPDATE` of an indexed column adds a new one; PostgreSQL notes that this adds overhead to data modification and that rarely used indexes should be dropped. And the index is never a guarantee: the planner uses it only when it estimates that doing so is cheaper than a sequential scan, which depends on **selectivity**, the fraction of rows the predicate matches. A column with two values, or a status held by 99% of the rows, rarely benefits.',
            '',
            "**Choosing a type.** B-tree is the default and serves equality, ranges and `ORDER BY`, and anchored prefix patterns such as `LIKE 'foo%'` (outside the C locale only with a pattern operator class such as `text_pattern_ops`). Hash serves equality only. A **partial** index (`WHERE status = 'pending'`) is small when the interesting rows are rare. A **covering** index carries extra columns so the query never touches the table. GIN indexes the elements of arrays, `jsonb` and full-text vectors; BRIN is tiny and works for very large tables whose values follow the physical order, such as an append-only timestamp.",
            '',
            "**Designing a composite index.** For `WHERE tenant_id = ? AND created_at >= ? ORDER BY created_at`, put the equality column first: `(tenant_id, created_at)`. The same index also serves `WHERE tenant_id = ? ORDER BY created_at` with no sort, but not `WHERE created_at >= ?` alone, which does not constrain the leading column. In SQLite the plan with `(tenant_id, created_at)` is `SEARCH ... (tenant_id=? AND created_at>?)`; with the columns reversed it is `SEARCH ... (created_at>?)`, which can only use the range: the index entries of every tenant in that range are scanned, and the tenant test is applied to them (PostgreSQL's manual describes the same rule).",
            '',
            'Two things stop an index from being used. A **function on the column** (`WHERE lower(email) = ...`, `WHERE created_at::date = ...`) hides the stored value, so compare the bare column with a range or create an expression index. And **low selectivity** makes a scan cheaper.',
            '',
            '**Common misconceptions.** (1) More indexes are always better: each one slows writes. (2) If an index exists it is used: the planner decides. (3) An index guarantees result order: only `ORDER BY` does.',
          ].join('\n'),
        },
      },
      {
        id: 'plans-explained',
        type: 'explanation',
        title: 'How a query runs, and how to read EXPLAIN',
        depths: {
          refresher: [
            '- A query is **parsed**, **planned** (the planner picks scans and joins from table **statistics**) and **executed**. The plan is a tree of nodes; leaves are scans.',
            '- Logical clause order: `FROM`/joins, `WHERE`, `GROUP BY`, `HAVING`, window functions, `SELECT`, `DISTINCT`, `ORDER BY`, `LIMIT`.',
            '- `EXPLAIN` shows the plan with **estimates**. `EXPLAIN ANALYZE` **runs the query** (wrap data changes in a transaction you roll back) and adds actual rows and time. A big gap between estimated and actual rows is the usual clue.',
            '- Join algorithms: **nested loop** (few outer rows, indexed inner side), **hash join** (large unsorted inputs, equality only), **merge join** (inputs sorted on the join key).',
          ].join('\n'),
          foundational: [
            'The text of a `SELECT` is also not evaluated top to bottom. Logically, `FROM` and the joins come first, then `WHERE`, `GROUP BY`, `HAVING`, window functions, the `SELECT` list, `DISTINCT`, `ORDER BY` and `LIMIT`. That order is why a column alias or a window result defined in the `SELECT` list cannot be used in `WHERE`: it does not exist yet when `WHERE` runs. The physical plan may reorder work, but never changes this meaning.',
            '',
            'The database does not run your SQL as written. It **parses** it, the **planner** chooses an execution strategy, and the **executor** runs it. The strategy is a tree of **plan nodes**. At the bottom are scan nodes that read tables: a sequential scan reads every row, an index scan follows an index. Above them are joins, sorts and aggregates.',
            '',
            'The planner chooses by **cost**, an estimate built from **statistics** about each table: row counts and the distribution of column values. That is why the same query can get different plans as data changes, and why stale statistics cause bad plans. `ANALYZE` refreshes them.',
            '',
            '`EXPLAIN` prints the plan with estimated cost and rows. `EXPLAIN ANALYZE` actually executes the query and adds the true row counts and time for each node; the PostgreSQL manual says the most important thing to look for is whether the estimated row counts are reasonably close to reality. Because it runs the statement, side effects happen: put a data-changing statement in `BEGIN` and `ROLLBACK`.',
            '',
            'Reading a plan is a short routine. Find the node with the largest actual time. Compare its estimated rows with its actual rows: a huge gap, such as an estimate of 1 and an actual of 1.8 million, means stale statistics or correlated columns. Check whether a scan that should use an index shows a filter that wraps the column in a cast or function, which happens when the compared value has a different type from the column and defeats a plain index. Check whether a join of large inputs is a nested loop that should be a hash join.',
            '',
            'The three **join algorithms** fit different situations. A **nested loop** takes each outer row and looks up matches on the inner side; it is excellent when the outer side has few rows and the inner side has an index, and terrible when the outer estimate is wrong and is really millions of rows. A **hash join** builds an in-memory hash table from one input and probes it with the other: good for large unsorted inputs, equality conditions only. A **merge join** walks two inputs already sorted on the join key; efficient when sorted data or indexes exist.',
            '',
            '**Common misconceptions.** (1) `EXPLAIN` shows how long the query took: it shows estimates; only `ANALYZE` measures. (2) `EXPLAIN ANALYZE` is read-only: it runs the statement. (3) A sequential scan is always a bug: for a large share of the table it is the cheapest plan.',
          ].join('\n'),
        },
      },
      {
        id: 'worked-composite-index',
        type: 'worked-example',
        title: 'Worked example: choosing the column order of a composite index',
        problem:
          'An `events` table has `tenant_id`, `created_at` and a payload. The hot query is `SELECT id FROM events WHERE tenant_id = 7 AND created_at >= 100 ORDER BY created_at`. Choose the index.',
        assumptions: [
          'The plans quoted come from SQLite 3.39.4 `EXPLAIN QUERY PLAN`; PostgreSQL phrases plans differently but follows the same column-order logic for B-tree indexes.',
          'Many tenants share the table; each tenant has far fewer rows than the whole table.',
        ],
        steps: [
          {
            text: 'Run the query with no index. SQLite reports `SCAN events` and `USE TEMP B-TREE FOR ORDER BY`.',
            why: 'The baseline shows two costs: reading every row, and sorting the result because nothing supplies the order.',
            state: 'full scan + sort',
          },
          {
            text: 'Create `(tenant_id, created_at)`. The plan becomes `SEARCH events USING COVERING INDEX (tenant_id=? AND created_at>?)` and the sort disappears.',
            why: 'The equality column leads, so the index narrows to one tenant, and inside that tenant the entries are already sorted by `created_at`, which answers both the range and the `ORDER BY`.',
            state: 'search on tenant and range; no sort',
          },
          {
            text: 'Try the reversed index `(created_at, tenant_id)` instead. The plan shows `SEARCH ... (created_at>?)` only.',
            why: 'With the range column first the index can use only the range; the entries of every tenant in it are scanned and the tenant is checked on each. PostgreSQL states the rule as: equality constraints on leading columns plus the first inequality limit the scanned part of the index, and constraints on columns to the right are only checked inside it. Column order is the design decision.',
            state: 'range only; tenant checked row by row',
          },
          {
            text: 'Predict, then check, what the good index does for `WHERE created_at >= 100` alone: SQLite scans the whole index (`SCAN ... USING COVERING INDEX`), because the leading column is not constrained. A separate index would be needed if that query matters.',
            why: 'A composite index serves queries on its leading columns; a second query shape may justify a second index, at a price on every write.',
            learnerCompletes: true,
          },
        ],
        result:
          'Put equality columns first and the range or sort column next: `(tenant_id, created_at)`. It turns the scan and sort into one narrow search, serves `WHERE tenant_id = ?` queries too, and does not serve a filter on `created_at` alone.',
        incorrectApproach: {
          approach:
            'Ordering the columns by which has the higher cardinality, or putting the range column first "because it is the more selective filter".',
          whyItFails:
            'Selectivity matters, but a B-tree can narrow only on the leading column and on equalities that follow it; after a range column the remaining columns cannot narrow the search. The reversed index above scanned the entries of every tenant in the time range.',
        },
        next: { kind: 'question', id: 'databases-plans-002' },
      },
      {
        id: 'guided-index-types',
        type: 'guided',
        title: 'Guided practice: choosing an index type',
        item: { kind: 'question', id: 'databases-plans-004' },
        support:
          'For each access pattern ask what the predicate looks like (equality, range, containment, a rare subset) and how large and how ordered the table is. Hints are available.',
      },
      {
        id: 'recall-anomalies',
        type: 'recall',
        title: 'Recall: anomalies of a table that mixes facts',
        item: { kind: 'question', id: 'databases-sql-018' },
      },
      {
        id: 'apply-statistics',
        type: 'application',
        title: 'Application: a join that was fast yesterday',
        item: { kind: 'question', id: 'databases-plans-009' },
      },
      {
        id: 'apply-partial-index',
        type: 'application',
        title: 'Application: an index for the latest open orders',
        item: { kind: 'question', id: 'databases-plans-008' },
      },
      {
        id: 'transfer-driver-cast',
        type: 'transfer',
        title: 'Transfer: an indexed lookup that scans forty million rows',
        item: { kind: 'question', id: 'databases-plans-010' },
        shift:
          'The index and the query are correct in psql; the difference comes from how a Java driver binds the parameter, so the plan reading you practised now has to explain a problem that lives in application code.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Store each fact once. Duplicated facts cause update, insertion and deletion anomalies; find the functional dependencies and split by them.',
          'Denormalize only for a measured read problem and name who keeps the copies consistent.',
          'An index trades write cost and space for lookups. The planner decides per query, and only ORDER BY guarantees order.',
          'Composite index: equality columns first, then the range or sort column. A function on the column or low selectivity defeats it.',
          'EXPLAIN ANALYZE runs the query. Compare estimated with actual rows first; stale statistics and type mismatches are common causes.',
        ],
      },
    ],
    completion: { attempt: ['recall-anomalies', 'apply-statistics', 'apply-partial-index', 'transfer-driver-cast'] },
    review: {
      status: 'draft',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      limitations:
        'Stays draft because it teaches the draft normalization concept (formal 2NF definition unchecked). The index and plan parts were checked: SQLite plans re-run, PostgreSQL Index Types, Multicolumn and Using EXPLAIN pages fetched. Join algorithm text rests on the reviewed primer.',
    },
  },
])
