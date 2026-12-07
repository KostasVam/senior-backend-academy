import { code, defineQuestions } from '@/content/define'

export default defineQuestions('databases', 'indexing-plans', [
  {
    id: 'databases-plans-001',
    tags: ['explain-analyze', 'expression-index', 'sequential-scan', 'postgresql'],
    difficulty: 'intermediate',
    format: 'execution-plan',
    interaction: 'single',
    title: 'A lookup that ignores the index on its column',
    prompt:
      'The `customer` table has 2.4 million rows and a B-tree index `customer_email_idx` on `(email)`. The login query below takes about 400 ms. Statistics are up to date.\n\nWhich change addresses the cause shown in the plan?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT id, password_hash
          FROM customer
          WHERE lower(email) = lower($1);
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Gather  (cost=1000.00..41817.43 rows=12000 width=73) (actual time=212.4..398.7 rows=1 loops=1)
            Workers Planned: 2
            Workers Launched: 2
            Buffers: shared hit=1204 read=25263
            ->  Parallel Seq Scan on customer  (cost=0.00..39617.43 rows=5000 width=73) (actual time=310.2..391.5 rows=0 loops=3)
                  Filter: (lower((email)::text) = 'ana.petrou@example.com'::text)
                  Rows Removed by Filter: 800000
          Planning Time: 0.11 ms
          Execution Time: 398.9 ms
        `,
      },
    ],
    options: [
      {
        id: 'expr-index',
        text: 'Create an index on the expression: `CREATE INDEX ON customer (lower(email))`.',
        rationale:
          'Correct. The predicate is on `lower(email)`, not on `email`, so the existing index cannot be used. An expression index stores the computed value and makes the predicate indexable. It also gives the planner statistics for the expression, fixing the 12,000-row estimate.',
      },
      {
        id: 'analyze',
        text: 'Run `ANALYZE customer` so the planner stops preferring the sequential scan.',
        rationale:
          'Statistics are stated to be current, and no statistics can make `customer_email_idx` applicable: the index is ordered by `email`, while the filter compares `lower(email)`.',
      },
      {
        id: 'disable-seqscan',
        text: 'Set `enable_seqscan = off` for this query.',
        rationale:
          'The planner did not choose badly among usable options; there is no usable index for this predicate. Disabling sequential scans cannot create one, and it is a diagnostic setting, not a fix.',
      },
      {
        id: 'workers',
        text: 'Increase `max_parallel_workers_per_gather` so the scan finishes faster.',
        rationale:
          'More workers divide the same 26,000-page scan among more processes. That costs more CPU and I/O per login and still reads the whole table to return one row.',
      },
      {
        id: 'hash-index',
        text: 'Replace the B-tree with a hash index on `(email)`.',
        rationale:
          'A hash index on `email` has the same limitation: it is keyed by the raw column value, not by `lower(email)`.',
      },
    ],
    answer: 'expr-index',
    explanation:
      'Read the plan from the innermost node:\n\n- **Parallel Seq Scan** with **Rows Removed by Filter: 800000** per process (three processes, so the whole 2.4 million rows) to return **1** row. That ratio is the signature of a missing or unusable index.\n- The **Filter** line shows what was really compared: `lower(email)`. A B-tree on `email` is ordered by the raw value and cannot answer an equality on a function of it.\n- The estimate of 12,000 rows against 1 actual shows that the planner has no statistics for the expression and falls back to a default selectivity of 0.5%.\n\nAn expression index on `lower(email)` fixes both the access path and the estimate. Alternatives with the same effect: store a normalised email column and index that, or use the `citext` type.',
    productionImplications:
      'Wrapping an indexed column in a function, a cast or arithmetic is one of the most common reasons for an unexpected sequential scan, and ORMs and query builders add such wrappers silently (case-insensitive comparisons, implicit casts between `varchar` and `numeric`, `date(created_at)`). The query works in development and degrades linearly with table size. Decide on a normal form at write time where you can, and enforce uniqueness on the same expression (`CREATE UNIQUE INDEX ... (lower(email))`), otherwise two accounts differing only in case can exist.',
    misconceptions: [
      {
        claim: 'An index on a column is used for any predicate that mentions the column.',
        correction: 'The predicate must match the indexed expression and operator class. `lower(email) = ...`, `email::text LIKE \'%x\'` and `email || \'\' = ...` are not answered by a plain B-tree on `email`.',
      },
      {
        claim: 'A sequential scan in a plan means statistics are stale.',
        correction: 'Stale statistics cause bad choices between available paths. Here no index path exists for the predicate at all.',
      },
    ],
    modelAnswer:
      'The plan shows a parallel sequential scan that discards eight hundred thousand rows per worker to return one, and the filter line shows the comparison is on lower of email. The index is on the raw email, so it cannot serve that predicate. I would create an expression index on lower of email, which also gives the planner statistics for the expression, since it currently estimates twelve thousand rows. Longer term I would normalise the email at write time or use a case-insensitive type, and make the uniqueness constraint use the same expression.',
    followUps: [
      {
        prompt: 'After creating the index, how do you confirm that it is used and that it helped?',
        difficulty: 'intermediate',
        keyPoints: [
          'Re-run EXPLAIN (ANALYZE, BUFFERS) and expect an Index Scan with a handful of buffer hits',
          'Row estimate should be close to 1 once ANALYZE has gathered expression statistics',
          'Check pg_stat_user_indexes.idx_scan in production over time',
          'Build it with CREATE INDEX CONCURRENTLY to avoid blocking writes',
        ],
      },
      {
        prompt: 'When would PostgreSQL still choose a sequential scan even though a matching index exists?',
        difficulty: 'advanced',
        keyPoints: [
          'Low selectivity: the predicate matches a large share of the table',
          'Small tables where the whole relation fits in a few pages',
          'Poor correlation between index order and heap order making random I/O costly (cost settings such as random_page_cost matter)',
          'Type or collation mismatch that prevents the operator from using the index',
        ],
      },
    ],
    prerequisites: ['B-tree indexes', 'Reading EXPLAIN output'],
    versions: [{ tech: 'PostgreSQL', range: '12 to 17' }],
    references: [
      { title: 'PostgreSQL documentation: Indexes on Expressions', url: 'https://www.postgresql.org/docs/current/indexes-expressional.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/current/using-explain.html', kind: 'official' },
    ],
    hints: ['Compare the expression in the Filter line with the definition of the index.'],
    estimatedSeconds: 120,
    review: { status: 'verified', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'databases-plans-002',
    tags: ['composite-index', 'column-order', 'explain-analyze', 'btree', 'postgresql'],
    difficulty: 'intermediate',
    format: 'execution-plan',
    interaction: 'single',
    title: 'A two-column index scan that reads far more pages than it returns rows',
    prompt:
      'PostgreSQL 16. The `invoice` table has 60 million rows for about 2,000 tenants. Its only secondary index is `invoice_created_tenant_idx` on `(created_at, tenant_id)`. About 5.2 million invoices, across all tenants, were created since 1 November. Statistics are up to date and all pages are cached.\n\nThe query below returns 1,840 rows but takes more than 300 ms. Which change removes most of the work shown in the plan?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT id, total_cents, created_at
          FROM invoice
          WHERE tenant_id = 77
            AND created_at >= '2026-11-01';
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Index Scan using invoice_created_tenant_idx on invoice  (cost=0.56..131842.70 rows=1790 width=24) (actual time=0.412..326.118 rows=1840 loops=1)
            Index Cond: ((created_at >= '2026-11-01 00:00:00+00'::timestamp with time zone) AND (tenant_id = 77))
            Buffers: shared hit=21634
          Planning Time: 0.142 ms
          Execution Time: 326.402 ms
        `,
      },
    ],
    options: [
      {
        id: 'swap-order',
        text: 'Create an index on `(tenant_id, created_at)`.',
        rationale:
          'Correct. With the equality column first, all entries for tenant 77 are adjacent and sorted by date, so the scan descends to the first matching entry and reads only the roughly 1,840 entries it needs: a handful of index pages instead of about 20,000.',
      },
      {
        id: 'include',
        text: 'Create an index on `(created_at) INCLUDE (tenant_id)`.',
        rationale:
          'The index would still be ordered by `created_at` only, so the scan would still walk every entry since 1 November for all tenants. An included column cannot narrow the scanned range; it only avoids heap visits.',
      },
      {
        id: 'analyze',
        text: 'Run `ANALYZE invoice` so that the planner picks a better access path.',
        rationale:
          'The estimate (1,790 rows) is already within 3% of the actual count (1,840). The planner is not misinformed; it has no better index to choose.',
      },
      {
        id: 'work-mem',
        text: 'Increase `work_mem` for this session.',
        rationale:
          '`work_mem` bounds the memory of sorts, hashes and bitmaps. The plan has none of these nodes, and the time goes into reading index pages.',
      },
      {
        id: 'upper-bound',
        text: 'Add an upper bound: `AND created_at < now()`.',
        rationale:
          'No invoices are dated in the future, so the scanned range stays the same 5.2 million entries. The problem is that the range is bounded by date only, not that it is open-ended.',
      },
    ],
    answer: 'swap-order',
    explanation:
      'Both predicates appear under **Index Cond**, which makes the plan look ideal. The buffer count gives it away: 21,634 pages for 1,840 rows.\n\nA B-tree on `(created_at, tenant_id)` is sorted by date first. Entries for tenant 77 are scattered through the whole date range, so PostgreSQL has to start at the first entry with `created_at >= 2026-11-01` and read **every** entry up to the end of the index: 5.2 million entries, around 20,000 leaf pages. The `tenant_id = 77` condition is checked on each entry inside the index, which avoids heap visits for other tenants but does not shorten the walk.\n\nThe documented rule: equality conditions on leading columns, plus an inequality on the first column that has no equality condition, limit the portion of the index that is scanned. Conditions on columns further right are only filters within that portion.\n\nSo the usual column order is **equality columns first, then the range or sort column**. On `(tenant_id, created_at)` the scan descends to (77, 2026-11-01) and reads about 1,840 adjacent entries.\n\nNote that PostgreSQL does not print a "rows removed" line for entries rejected inside the index, so `BUFFERS` is the way to see this.',
    productionImplications:
      'This plan passes a review that only checks "is it an index scan?". It also degrades silently: the cost grows with total volume in the date range across all tenants, not with the tenant\'s own data, so it gets slower as the business grows even for small tenants. In multi-tenant schemas, put the tenant key first in nearly every composite index. Always request `BUFFERS` with `EXPLAIN ANALYZE` and compare pages touched with rows returned. Build the replacement with `CREATE INDEX CONCURRENTLY`, confirm the new plan, then drop the old index, since each extra index slows down writes.',
    misconceptions: [
      {
        claim: 'If every predicate is listed under Index Cond, the index is being used as well as it can be.',
        correction:
          'Index Cond lists everything the index can evaluate. Only the leading equality columns and the first range column decide how much of the index is read.',
      },
      {
        claim: 'Put the most selective column first in a composite index.',
        correction:
          'Selectivity is secondary. What matters is the kind of predicate: columns compared with equality go first, the range or ORDER BY column after them.',
      },
    ],
    modelAnswer:
      'The plan looks fine at first because both conditions are in the index condition, but it touched about twenty-one thousand buffers to return eighteen hundred rows. The index is ordered by created at first, so the scan has to walk every entry since the first of November for all tenants, around five million of them, and check the tenant on each one. Only leading equality columns and the first range column bound an index scan. I would create the index as tenant id then created at, so the entries for one tenant are contiguous and ordered by date, build it concurrently, verify with explain analyze buffers, and drop the old one if nothing else needs it.',
    followUps: [
      {
        prompt: 'The same table is also queried by `created_at` range alone for a nightly export. Does `(tenant_id, created_at)` serve that query?',
        difficulty: 'intermediate',
        keyPoints: [
          'Up to PostgreSQL 17 a predicate on the second column alone cannot bound the scan; the whole index would be read, so the planner normally prefers another path',
          'PostgreSQL 18 can use a skip scan over the leading column, which pays off only when that column has few distinct values',
          'A nightly export of a large range may be best served by a sequential scan or by partitioning on date',
          'Keep a separate index on created_at only if a selective query needs it',
        ],
      },
      {
        prompt: 'The query becomes `WHERE tenant_id = 77 AND status = \'OPEN\' ORDER BY created_at DESC LIMIT 20`. What index do you propose and why?',
        difficulty: 'advanced',
        keyPoints: [
          'Equality columns first, then the sort column: (tenant_id, status, created_at)',
          'The index returns rows already ordered, so the plan needs no sort and stops after 20 entries',
          'A backward index scan serves DESC without a DESC index',
          'If only a few statuses are queried, a partial index WHERE status = \'OPEN\' on (tenant_id, created_at) is smaller',
        ],
      },
    ],
    prerequisites: ['B-tree structure', 'Reading EXPLAIN output'],
    versions: [
      { tech: 'PostgreSQL', range: '12 to 17', note: 'PostgreSQL 18 adds B-tree skip scan and changes the EXPLAIN output for index scans; the column-order rule for bounding a scan is unchanged.' },
    ],
    references: [
      { title: 'PostgreSQL 17 documentation: Multicolumn Indexes', url: 'https://www.postgresql.org/docs/17/indexes-multicolumn.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/current/using-explain.html', kind: 'official' },
    ],
    hints: ['Compare the number of buffers with the number of rows returned.', 'In which order are the entries of this index sorted?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-plans-003',
    tags: ['row-estimates', 'nested-loop', 'extended-statistics', 'explain-analyze', 'join-algorithms', 'postgresql'],
    difficulty: 'expert',
    format: 'execution-plan',
    interaction: 'multi',
    title: 'A nested loop join that runs for almost five seconds',
    prompt:
      'PostgreSQL 16, parallel query disabled. `shipment` has 4 million rows and `shipment_event` has 24 million. About 5% of shipments have `carrier = \'NORDPOST\'` and about 4% have `service_level = \'NP-EXPRESS\'`, a service level that only NORDPOST offers. `ANALYZE` has just been run on both tables.\n\nWhich statements are supported by the plan? Select all that apply.',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT s.id, s.tracking_code, e.event_type, e.occurred_at
          FROM shipment s
          JOIN shipment_event e ON e.shipment_id = s.id
          WHERE s.carrier = 'NORDPOST'
            AND s.service_level = 'NP-EXPRESS';
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN ANALYZE',
        code: code`
          Nested Loop  (cost=0.56..180094.00 rows=48000 width=45) (actual time=0.058..4731.662 rows=961482 loops=1)
            ->  Seq Scan on shipment s  (cost=0.00..108334.00 rows=8000 width=21) (actual time=0.024..447.318 rows=160247 loops=1)
                  Filter: ((carrier = 'NORDPOST'::text) AND (service_level = 'NP-EXPRESS'::text))
                  Rows Removed by Filter: 3839753
            ->  Index Scan using shipment_event_shipment_id_idx on shipment_event e  (cost=0.56..8.91 rows=6 width=32) (actual time=0.021..0.026 rows=6 loops=160247)
                  Index Cond: (shipment_id = s.id)
          Planning Time: 0.284 ms
          Execution Time: 4790.215 ms
        `,
      },
    ],
    options: [
      {
        id: 'underestimate',
        text: 'The planner expected about 8,000 rows from `shipment` and got about 160,000, so the inner side ran 20 times more often than costed.',
        rationale:
          'Correct. `rows=8000` against `rows=160247` on the sequential scan. A nested loop\'s cost is proportional to the number of outer rows, so the choice was made on a figure that was 20 times too low.',
      },
      {
        id: 'loops',
        text: 'The inner index scan accounts for most of the runtime: its 0.026 ms is per loop and has to be multiplied by 160,247 loops.',
        rationale:
          'Correct. Actual time and rows of a node are averages per loop. 0.026 ms times 160,247 is about 4.2 seconds of the 4.7 second total.',
      },
      {
        id: 'inner-estimate',
        text: 'The estimate for the inner index scan is badly wrong: it predicted 6 rows and the join produced 961,482.',
        rationale:
          'Wrong. The inner estimate is per loop and matches exactly: 6 estimated, 6 actual. 961,482 is 160,247 loops times 6 rows. The error is in the outer row count.',
      },
      {
        id: 'correlation',
        text: 'The 8,000 figure is the product of the two single-column selectivities, and extended statistics on `(carrier, service_level)` would let the planner see the dependency.',
        rationale:
          'Correct. 4,000,000 times 0.05 times 0.04 is 8,000. Because `NP-EXPRESS` implies `NORDPOST`, the true selectivity is 4%, which is 160,000 rows. `CREATE STATISTICS ... (dependencies) ON carrier, service_level FROM shipment` followed by `ANALYZE` captures this.',
      },
      {
        id: 'seq-scan',
        text: 'Most of the time is spent in the sequential scan that discards 3.8 million rows, so an index on `shipment (carrier, service_level)` would remove most of the runtime.',
        rationale:
          'Wrong. The sequential scan finishes in about 447 ms, less than a tenth of the total. An index there would save part of that and would not correct the row estimate that led to the nested loop.',
      },
      {
        id: 'stats-target',
        text: 'Raising the per-column statistics target for `carrier` and `service_level` and running `ANALYZE` again would correct the 8,000-row estimate.',
        rationale:
          'Wrong. The single-column statistics are already accurate (5% and 4%). The error comes from combining them as if they were independent, and no amount of per-column detail records the relationship between two columns.',
      },
    ],
    answer: ['underestimate', 'loops', 'correlation'],
    explanation:
      'Three reading rules explain this plan.\n\n**Compare estimated and actual rows node by node, from the leaves up.** The sequential scan on `shipment` was estimated at 8,000 rows and produced 160,247. Every decision above that node was made with a number 20 times too small.\n\n**Per-loop figures.** For a node executed many times, `actual time` and `rows` are averages per execution. The inner index scan shows 0.026 ms and 6 rows, which looks harmless until multiplied by `loops=160247`: about 4.2 seconds and 961,482 rows. Its estimate (6 rows per loop) was right.\n\n**Where 8,000 comes from.** With only single-column statistics the planner assumes predicates are independent and multiplies their selectivities: 0.05 times 0.04 times 4 million. But `service_level = \'NP-EXPRESS\'` already implies `carrier = \'NORDPOST\'`, so the second predicate removes nothing.\n\nWith 8,000 outer rows, 8,000 index probes are much cheaper than scanning 24 million event rows for a hash join. With 160,000 outer rows the comparison flips, and a hash join (one sequential pass over each table) would normally win.\n\nThe targeted fix is extended statistics:\n\n```sql\nCREATE STATISTICS shipment_carrier_service (dependencies, mcv)\n  ON carrier, service_level FROM shipment;\nANALYZE shipment;\n```\n\nThe planner then knows the functional dependency and estimates about 160,000 rows.',
    productionImplications:
      'Misestimates caused by correlated columns are typical of real schemas: country and currency, product and category, tenant and plan, status and a timestamp being null. The symptom is a query that is fast for some parameter values and slow for others, usually with a nested loop whose outer side is far larger than estimated. Fix the estimate, not the symptom: extended statistics are cheap and local, whereas `SET enable_nestloop = off` or hints change behaviour for every shape of the query. Use `auto_explain` with `log_analyze` on slow statements to capture actual row counts in production, because the plan you get in a console with different parameters may not be the one that hurt.',
    misconceptions: [
      {
        claim: 'The "actual time" on a plan node is the total time spent in that node.',
        correction: 'It is the average per loop. Multiply by `loops` to get the total; the same goes for `rows`.',
      },
      {
        claim: 'If ANALYZE is current, row estimates are accurate.',
        correction:
          'ANALYZE gathers statistics per column by default. Estimates for combined predicates assume independence unless extended statistics exist for those columns.',
      },
      {
        claim: 'A nested loop join in a slow plan means the planner made a bad algorithm choice that should be disabled.',
        correction:
          'A nested loop with an index on the inner side is the best plan for a small outer set. The defect is the wrong row count that made the outer set look small.',
      },
    ],
    modelAnswer:
      'I read it from the leaves. The scan on shipment was estimated at eight thousand rows and returned a hundred and sixty thousand, so everything above it was planned on a number twenty times too low. The inner index scan shows twenty-six microseconds, but that is per loop, and with a hundred and sixty thousand loops it is over four seconds, which is nearly the whole runtime. The eight thousand is five percent times four percent of four million: the planner multiplied the two selectivities as if they were independent, but express implies the carrier, so the real figure is four percent. I would create extended statistics with dependencies on those two columns and analyze. With the right estimate I expect the planner to switch to a hash join on its own.',
    followUps: [
      {
        prompt: 'How do nested loop, hash join and merge join differ in what makes each one the right choice?',
        difficulty: 'advanced',
        keyPoints: [
          'Nested loop: cost is outer rows times one inner lookup; best for a small outer side with an index on the inner join key, and the only option for non-equality join conditions',
          'Hash join: one pass over each input, builds a hash table on the smaller one; best for large unsorted inputs with equality conditions, needs work_mem or spills to disk in batches',
          'Merge join: needs both inputs sorted on the join key; attractive when indexes already provide the order or the output must be sorted anyway',
          'Hash and merge joins have a startup cost, so a nested loop is also preferred under a small LIMIT',
        ],
      },
      {
        prompt: 'Extended statistics exist but one prepared statement still gets the nested loop plan for this carrier. What could explain that?',
        difficulty: 'expert',
        keyPoints: [
          'After five executions PostgreSQL may switch a prepared statement to a generic plan that is costed without the parameter values',
          'A generic plan uses average selectivity, which underestimates a skewed, frequent value',
          'plan_cache_mode = force_custom_plan (PostgreSQL 12+) makes it plan with the actual values each time, at the cost of planning time',
          'Check with EXPLAIN EXECUTE or auto_explain; parameters shown as $1 in the plan indicate a generic plan',
        ],
      },
    ],
    prerequisites: ['Reading EXPLAIN ANALYZE output', 'Join algorithms', 'Selectivity'],
    versions: [
      { tech: 'PostgreSQL', range: '12 to 17', note: 'Functional-dependency statistics exist since 10 and multivariate MCV lists since 12.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/current/using-explain.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Statistics Used by the Planner, Extended Statistics', url: 'https://www.postgresql.org/docs/current/planner-stats.html', kind: 'official' },
      { title: 'PostgreSQL documentation: CREATE STATISTICS', url: 'https://www.postgresql.org/docs/current/sql-createstatistics.html', kind: 'official' },
    ],
    hints: ['For each node, put the estimated and the actual row count side by side.', 'What does `loops=160247` do to the time shown on that node?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06', fingerprint: '797b573ccedd6bba', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against PostgreSQL current documentation, section 14.2.2 Extended Statistics (independence assumption, CREATE STATISTICS dependencies) and the exhibit arithmetic.' },
  },
  {
    id: 'databases-plans-004',
    tags: ['index-types', 'gin', 'gist', 'brin', 'bitmap-index', 'oracle', 'postgresql'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing an index type for five access patterns',
    prompt:
      'Match each access pattern with the index type that fits it best. Each index type is used at most once, and two are not used.',
    left: [
      { id: 'jsonb', text: 'PostgreSQL: find products whose `attributes jsonb` column contains `{"color": "red"}`, queried with the `@>` operator.' },
      { id: 'overlap', text: 'PostgreSQL: reject a booking whose `tstzrange` period overlaps an existing booking of the same room, enforced by an exclusion constraint.' },
      { id: 'append-only', text: 'PostgreSQL: a 3-billion-row, append-only `sensor_reading` table, written in time order and queried by time range, where the index must stay tiny.' },
      { id: 'warehouse', text: 'Oracle: a read-mostly data warehouse fact table filtered by combinations of low-cardinality columns such as `region`, `channel` and `status`.' },
      { id: 'order-no', text: 'Both databases: equality and range lookups, and `ORDER BY`, on an `order_no` column with millions of distinct values.' },
    ],
    right: [
      { id: 'gin', text: 'GIN (generalized inverted index)' },
      { id: 'gist', text: 'GiST (generalized search tree)' },
      { id: 'brin', text: 'BRIN (block range index)' },
      { id: 'bitmap', text: 'Bitmap index' },
      { id: 'btree', text: 'B-tree index' },
      { id: 'hash', text: 'Hash index' },
      { id: 'iot', text: 'Index-organized table' },
    ],
    pairs: {
      jsonb: 'gin',
      overlap: 'gist',
      'append-only': 'brin',
      warehouse: 'bitmap',
      'order-no': 'btree',
    },
    explanation:
      '- **GIN** stores one entry per element (key, array element, word) and the list of rows containing it. That is what containment and existence operators on `jsonb`, arrays and full-text vectors need. The default `jsonb_ops` and the smaller `jsonb_path_ops` operator classes both support `@>`.\n- **GiST** is a balanced tree over arbitrary "bounding" predicates, which makes it the index for overlap, containment and nearest-neighbour searches on ranges and geometric types. Exclusion constraints need an index method that can test the conflict operator: `EXCLUDE USING gist (room_id WITH =, period WITH &&)`, with the `btree_gist` extension for the equality on `room_id`.\n- **BRIN** stores only the minimum and maximum per range of table blocks (128 pages by default). It is a few hundred kilobytes for a huge table and works when the column\'s values follow the physical order of rows, as with timestamps in an append-only table. It is useless when values are scattered.\n- **Oracle bitmap indexes** store a bitmap per distinct value and combine them with fast bitwise AND and OR, which suits ad hoc filters on low-cardinality columns in read-mostly warehouses. They are a poor fit for OLTP, because a DML change locks a whole bitmap range and serializes concurrent writers. PostgreSQL has no persistent bitmap index; it builds bitmaps in memory during a Bitmap Index Scan.\n- **B-tree** is the default in both databases: equality, ranges, sorting and uniqueness on high-cardinality scalar columns.\n\nThe unused items: a **hash index** answers only equality, so it cannot serve range queries or `ORDER BY`; an **index-organized table** (Oracle) stores the whole table in primary key order, which is a table organisation choice, not an index for any of these patterns.',
    productionImplications:
      'Defaulting to B-tree for everything leaves performance on the table: `@>` on `jsonb` cannot use a B-tree at all, and a B-tree on the timestamp of a multi-billion-row log table can be larger than the hot part of the data, while BRIN is tiny. Each type has costs: GIN slows writes (mitigated by its pending list, `fastupdate`), BRIN degrades when rows arrive out of order or are updated, and Oracle bitmap indexes cause lock contention under concurrent DML. Check with `EXPLAIN` that the operator in the query is supported by the index\'s operator class.',
    misconceptions: [
      {
        claim: 'A B-tree can index anything, so special index types are only micro-optimisations.',
        correction:
          'A B-tree supports only ordering operators such as `=`, `<` and `>`. Containment (`@>`), overlap (`&&`) and full-text matches need GIN or GiST to be indexable at all.',
      },
      {
        claim: 'PostgreSQL has bitmap indexes like Oracle, because EXPLAIN shows Bitmap Index Scan.',
        correction:
          'The bitmap is built at query time from an ordinary index and discarded afterwards. No bitmap is stored on disk.',
      },
    ],
    modelAnswer:
      'The jsonb containment query needs GIN, because GIN indexes the individual keys and values inside the document. The overlapping bookings are an exclusion constraint on ranges, which needs GiST, with btree_gist for the room id equality. The append-only sensor table queried by time is the textbook BRIN case: it stores min and max per block range, so it stays tiny as long as the data arrives in time order. The Oracle warehouse with low-cardinality filters is where bitmap indexes shine, because they combine cheaply, but I would not use them on an OLTP table. And the order number with equality, range and sort is a plain B-tree.',
    followUps: [
      {
        prompt: 'The BRIN index on `recorded_at` stops helping after a backfill loaded a year of old readings at the end of the table. Why?',
        difficulty: 'intermediate',
        keyPoints: [
          'BRIN relies on correlation between column values and physical row order',
          'The backfilled rows put old timestamps into recent block ranges, so those ranges cover a huge interval and match almost every query',
          'Correlation can be checked in pg_stats.correlation',
          'Options: load backfills into separate partitions, or rebuild the table in time order',
        ],
      },
      {
        prompt: 'Why are Oracle bitmap indexes a problem on a table with many concurrent single-row inserts and updates?',
        difficulty: 'advanced',
        keyPoints: [
          'One bitmap entry covers many rows; changing a row locks the bitmap piece, which covers other rows too',
          'Concurrent sessions changing different rows with the same key value block each other',
          'Deadlocks become likely, and the bitmap segments grow with frequent DML',
          'Use B-tree indexes for OLTP; keep bitmap indexes for read-mostly or batch-loaded tables',
        ],
      },
    ],
    prerequisites: ['B-tree indexes', 'Operators and operator classes'],
    versions: [
      { tech: 'PostgreSQL', range: '12 to 18' },
      { tech: 'Oracle Database', range: '19c and later', note: 'Bitmap indexes require Enterprise Edition.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Index Types', url: 'https://www.postgresql.org/docs/current/indexes-types.html', kind: 'official' },
      { title: 'PostgreSQL documentation: BRIN Indexes', url: 'https://www.postgresql.org/docs/current/brin.html', kind: 'official' },
      { title: 'Oracle Database 19c Concepts: Indexes and Index-Organized Tables', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/indexes-and-index-organized-tables.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-plans-005',
    tags: ['index-only-scan', 'visibility-map', 'autovacuum', 'explain-analyze', 'postgresql'],
    difficulty: 'intermediate',
    format: 'execution-plan',
    interaction: 'single',
    title: 'An index-only scan that still reads the table',
    prompt:
      'PostgreSQL 16. The append-only `reading` table receives about 14 million rows a day and is never updated or deleted from. A dashboard query reads today\'s values of one device through the covering index `reading_device_ts_idx` on `(device_id, recorded_at) INCLUDE (value)`. It takes about 400 ms, mostly in disk reads. Autovacuum runs with default settings.\n\nWhat explains the work shown in the plan, and which change addresses it?',
    exhibits: [
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Index Only Scan using reading_device_ts_idx on reading  (cost=0.71..1893.40 rows=8650 width=20) (actual time=0.058..402.716 rows=8712 loops=1)
            Index Cond: ((device_id = 4711) AND (recorded_at >= '2026-12-06 00:00:00+00'::timestamp with time zone))
            Heap Fetches: 8712
            Buffers: shared hit=1311 read=7536
          Planning Time: 0.204 ms
          Execution Time: 403.391 ms
        `,
      },
      {
        id: 'stats',
        kind: 'table',
        title: 'pg_stat_user_tables for reading (selected columns)',
        columns: ['n_live_tup', 'n_dead_tup', 'n_ins_since_vacuum', 'last_autovacuum'],
        rows: [['612,000,000', '0', '41,800,000', '2026-12-03 02:14 UTC']],
      },
    ],
    options: [
      {
        id: 'visibility-map',
        text: 'Recent heap pages are not marked all-visible yet; on this table insert-driven autovacuum waits for about 122 million inserts. Lower the table\'s insert scale factor.',
        rationale:
          'Correct. An index-only scan skips the heap only for pages the visibility map marks all-visible, and only VACUUM sets that bit. With defaults the insert trigger is 1,000 + 0.2 × 612 million rows, so today\'s pages are never vacuumed in time.',
      },
      {
        id: 'not-covering',
        text: 'The index does not contain every column the query reads, so each row needs a visit to the table. Add `recorded_at` to the `INCLUDE` list.',
        rationale:
          '`recorded_at` is already a key column of the index, and `value` is included, so the index holds every column the query needs. The heap visits have a different cause.',
      },
      {
        id: 'dead-entries',
        text: 'The index is full of entries pointing at row versions that no longer exist. Rebuild it with `REINDEX INDEX CONCURRENTLY`.',
        rationale:
          'The table is append-only and shows no dead tuples. A new index would point at the same heap pages, whose visibility map bits would still be unset.',
      },
      {
        id: 'shared-buffers',
        text: 'The table is far larger than `shared_buffers`, so heap pages come from disk. Increasing `shared_buffers` removes the heap fetches.',
        rationale:
          'More cache would turn some reads into hits, but the 8,712 heap fetches would remain: they happen because visibility cannot be decided from the index, not because of caching.',
      },
      {
        id: 'analyze',
        text: 'The planner works from outdated statistics about the table. Run `ANALYZE reading` so it picks an access path without heap fetches.',
        rationale:
          'The estimate of 8,650 rows is within 1% of the actual 8,712, and the plan shape is right. Statistics do not set visibility map bits.',
      },
    ],
    answer: 'visibility-map',
    explanation:
      'PostgreSQL indexes contain no visibility information: an index entry does not say whether the row version it points to is visible to the current snapshot. An **index-only scan** can avoid the heap only when the **visibility map** marks the heap page as **all-visible**, meaning every row on it is visible to all transactions. For any other page it fetches the row from the heap to check visibility. `Heap Fetches` counts those visits.\n\nHere `Heap Fetches: 8712` equals the row count: every matching row lives on a page that is not all-visible. Today\'s rows were inserted after the last vacuum, three days ago, and only VACUUM sets all-visible bits.\n\nWhy no vacuum ran: on a table that is never updated, autovacuum is triggered by inserts, at `autovacuum_vacuum_insert_threshold + autovacuum_vacuum_insert_scale_factor × reltuples`, which is 1,000 + 0.2 × 612,000,000 ≈ 122 million rows with defaults. At 14 million inserts a day that is roughly every nine days, and the recent rows that dashboards read are always the unvacuumed ones.\n\nThe fix is a per-table setting such as `ALTER TABLE reading SET (autovacuum_vacuum_insert_scale_factor = 0, autovacuum_vacuum_insert_threshold = 1000000)`, so a vacuum runs after every million inserts, or a scheduled `VACUUM` after each load. Vacuuming freshly inserted pages is cheap and also freezes them early, which reduces the work of later anti-wraparound vacuums.',
    productionImplications:
      'Covering indexes deliver their benefit only if vacuum keeps the visibility map current, so watch `Heap Fetches` in plans of index-only scans and `n_ins_since_vacuum` for large append-only tables. Time-series, audit and event tables are the typical victims, because their hot data is always the newest. PostgreSQL 13 introduced insert-triggered autovacuum; before that, insert-only tables were vacuumed only to prevent wraparound. Partitioning by time also helps: each new partition is small, so the default scale factor triggers vacuum on it early.',
    misconceptions: [
      {
        claim: 'An Index Only Scan node means the table is not read.',
        correction:
          'It means the table is read only for pages not marked all-visible. The `Heap Fetches` line shows how many rows still needed a heap visit.',
      },
      {
        claim: 'A table without updates or deletes does not need vacuuming.',
        correction:
          'Vacuum also sets visibility map bits and freezes old rows. Append-only tables need it for index-only scans and to prevent transaction id wraparound.',
      },
    ],
    modelAnswer:
      'The plan is an index-only scan, but heap fetches equal the row count, so every row was checked in the table. Index-only scans skip the heap only for pages that the visibility map marks all-visible, and only vacuum sets that. This table is append-only, so autovacuum is triggered by inserts, and with the default scale factor of twenty percent that means after about a hundred and twenty-two million inserts. Today\'s rows have never been vacuumed. I would set a per-table insert threshold so vacuum runs every million or so inserts, or vacuum after each load, and then check that heap fetches drop to near zero.',
    followUps: [
      {
        prompt: 'After the change, Heap Fetches drops to near zero for yesterday but stays high for the last hour. Is that a problem?',
        difficulty: 'intermediate',
        keyPoints: [
          'Pages written since the last vacuum are not all-visible yet, so recent rows always need some heap fetches',
          'The cost is bounded by the insert threshold chosen',
          'For very hot recent data, the heap pages are usually cached, so the fetches are cheap',
          'Partitioning by time keeps the unvacuumed part small',
        ],
      },
      {
        prompt: 'The same table also receives occasional updates that correct readings. How do they affect index-only scans and the visibility map?',
        difficulty: 'advanced',
        keyPoints: [
          'Any change to a page clears its all-visible bit until the next vacuum',
          'Scattered updates across many pages can make index-only scans fall back to heap fetches widely',
          'Updates also create dead tuples, which count toward the normal autovacuum threshold',
          'Batching corrections or keeping them in a separate table limits the damage',
        ],
      },
    ],
    prerequisites: ['Covering indexes', 'MVCC visibility', 'Autovacuum basics'],
    versions: [
      { tech: 'PostgreSQL', range: '13 to 17', note: 'Insert-triggered autovacuum since 13. PostgreSQL 18 bases autovacuum_vacuum_insert_scale_factor on the unfrozen pages of the table, which makes large append-only tables vacuum sooner.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Index-Only Scans and Covering Indexes', url: 'https://www.postgresql.org/docs/current/indexes-index-only-scans.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Visibility Map', url: 'https://www.postgresql.org/docs/current/storage-vm.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Automatic Vacuuming parameters', url: 'https://www.postgresql.org/docs/current/runtime-config-autovacuum.html', kind: 'official' },
    ],
    hints: ['Compare `Heap Fetches` with the number of rows returned.', 'Which process marks heap pages as all-visible, and when did it last run?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-plans-006',
    tags: ['btree', 'null-handling', 'skip-scan', 'bitmap-index', 'partial-index', 'oracle', 'postgresql'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'How B-tree indexing differs between PostgreSQL and Oracle',
    prompt:
      'A team that tunes queries on both PostgreSQL 17 and Oracle Database 19c is comparing notes. Which of the following statements are correct? Select all that apply.',
    options: [
      {
        id: 'ora-null',
        text: 'Oracle: a single-column B-tree index on `cancelled_at` cannot answer `WHERE cancelled_at IS NULL`, because rows whose key is NULL are not stored in it.',
        rationale:
          'Correct. Oracle B-tree indexes omit rows in which every key column is NULL. A common workaround is a composite index with a non-null column or constant, such as `(cancelled_at, 0)`.',
      },
      {
        id: 'pg-null',
        text: 'PostgreSQL: a B-tree index on `cancelled_at` contains entries for NULL values and can be used for `WHERE cancelled_at IS NULL`.',
        rationale:
          'Correct. PostgreSQL B-trees store NULLs (sorted last by default) and support `IS NULL` and `IS NOT NULL` as index conditions.',
      },
      {
        id: 'skip-scan',
        text: 'Oracle can use a composite index with an unrestricted leading column through an index skip scan; PostgreSQL B-trees gained skip scan only in 18.',
        rationale:
          'Correct. Oracle has had index skip scans for a long time and uses them when the leading column has few distinct values. PostgreSQL added B-tree skip scan in 18; PostgreSQL 17 must read the whole index or choose another path.',
      },
      {
        id: 'pg-bitmap',
        text: 'PostgreSQL offers persistent bitmap indexes, created with `CREATE INDEX ... USING bitmap`, as an alternative to B-trees for low-cardinality columns.',
        rationale:
          'Wrong. PostgreSQL has no bitmap access method. A Bitmap Index Scan builds an in-memory bitmap from an ordinary index at query time and discards it afterwards.',
      },
      {
        id: 'pg-clustered',
        text: 'PostgreSQL stores a table with a primary key in primary key order, like an Oracle index-organized table, so a key range scan reads adjacent heap pages.',
        rationale:
          'Wrong. PostgreSQL tables are heaps: rows go wherever there is space. `CLUSTER` reorders a table once, and the order decays with later writes. Oracle heap tables behave the same way; only index-organized tables are kept in key order.',
      },
      {
        id: 'ora-partial',
        text: 'Oracle supports partial indexes through a `WHERE` clause on `CREATE INDEX`, with the same syntax and behaviour as PostgreSQL.',
        rationale:
          'Wrong. Oracle has no `WHERE` clause on `CREATE INDEX`. The usual emulation is a function-based index whose expression returns NULL for rows to leave out, which relies on the omission of all-NULL keys. Oracle 12c partial indexing selects whole table partitions, not rows.',
      },
    ],
    answer: ['ora-null', 'pg-null', 'skip-scan'],
    explanation:
      'The same `CREATE INDEX` statement does not give the same capabilities in both databases.\n\n**NULLs.** Oracle does not store rows whose index key is entirely NULL in a B-tree index. `WHERE cancelled_at IS NULL` therefore cannot use a single-column index on `cancelled_at`, a classic surprise for "find unprocessed rows" queries. PostgreSQL stores NULL entries, so the same index works. The Oracle behaviour has a useful side: a function-based index such as `CREATE INDEX ... ON job (CASE WHEN status = \'PENDING\' THEN status END)` indexes only pending rows, which is how Oracle emulates a partial index. Queries must then use the same expression.\n\n**Skip scan.** Oracle can probe a composite index once per distinct value of an unrestricted leading column. PostgreSQL added the same idea to B-trees in version 18; before that, a predicate only on the second column could not bound an index scan.\n\n**Bitmaps.** Oracle bitmap indexes are stored structures. PostgreSQL only builds bitmaps on the fly to combine indexes (`BitmapAnd`, `BitmapOr`) and to read heap pages in physical order.\n\n**Table organisation.** Both databases store ordinary tables as heaps. Oracle additionally offers index-organized tables; PostgreSQL offers `CLUSTER`, which sorts once and is not maintained.',
    productionImplications:
      'Index advice does not transfer between the two databases without checking. A queue table polled with `WHERE processed_at IS NULL` is fast on PostgreSQL and a full scan on Oracle unless the index is designed for it; conversely, Oracle schemas that rely on function-based indexes returning NULL should become partial indexes on PostgreSQL. Before relying on a PostgreSQL 18 skip scan, check that the leading column really has few distinct values and confirm the plan; on earlier versions keep a separate index for queries that filter only on a later column.',
    misconceptions: [
      {
        claim: 'A B-tree index on a column can always be used for IS NULL lookups.',
        correction:
          'True for PostgreSQL, false for a single-column Oracle B-tree, which leaves out rows whose key columns are all NULL.',
      },
      {
        claim: 'A primary key makes PostgreSQL store rows in key order.',
        correction:
          'It creates a unique B-tree index. The table remains a heap, and physical order follows insertion and free space.',
      },
    ],
    modelAnswer:
      'The NULL handling is the big one: Oracle B-trees do not store rows whose key is entirely null, so is null cannot use a single-column index there, while PostgreSQL stores nulls and can use it. Oracle has had index skip scans for years, and PostgreSQL only got B-tree skip scan in eighteen. The other three are wrong: PostgreSQL has no stored bitmap indexes, only bitmaps built during a query; a primary key does not make a PostgreSQL table clustered, it is still a heap; and Oracle has no where clause on create index, it emulates partial indexes with function-based indexes that return null for the rows to skip.',
    followUps: [
      {
        prompt: 'On Oracle, a job queue is polled with `WHERE status = \'PENDING\' ORDER BY created_at FETCH FIRST 10 ROWS ONLY`. 99.9% of rows are DONE. Design an index, and the PostgreSQL equivalent.',
        difficulty: 'advanced',
        keyPoints: [
          'Oracle: a function-based index on (CASE WHEN status = \'PENDING\' THEN created_at END) stays tiny because DONE rows produce all-NULL keys',
          'The query must use the same expression in its predicate and ordering to use that index',
          'PostgreSQL: CREATE INDEX ... ON job (created_at) WHERE status = \'PENDING\'',
          'Both keep the index small and avoid scanning the history of finished jobs',
        ],
      },
      {
        prompt: 'When is an index skip scan efficient, and when is it worse than a dedicated index?',
        difficulty: 'expert',
        keyPoints: [
          'Each distinct value of the skipped leading column costs a separate index descent',
          'Efficient when the leading column has few distinct values and the later predicate is selective',
          'With many distinct leading values it approaches a full index scan',
          'A dedicated index on the queried column is predictable and costs write overhead; skip scan avoids that index at the price of planner dependence',
        ],
      },
    ],
    prerequisites: ['B-tree indexes', 'NULL semantics', 'Composite indexes'],
    versions: [
      { tech: 'PostgreSQL', range: '12 to 18', note: 'B-tree skip scan was added in 18.' },
      { tech: 'Oracle Database', range: '19c and later' },
    ],
    references: [
      { title: 'Oracle Database 19c Concepts: Indexes and Index-Organized Tables', url: 'https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/indexes-and-index-organized-tables.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Indexes and ORDER BY (NULL ordering)', url: 'https://www.postgresql.org/docs/current/indexes-ordering.html', kind: 'official' },
      { title: 'PostgreSQL 18 release notes (B-tree skip scan)', url: 'https://www.postgresql.org/docs/18/release-18.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Partial Indexes', url: 'https://www.postgresql.org/docs/current/indexes-partial.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '6b1576ce54e9604b', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Oracle Database 19c Concepts (B-tree indexes and NULLs, index skip scan) and PostgreSQL 18 release notes (skip scan).' },
  },
  {
    id: 'databases-plans-007',
    tags: ['bitmap-heap-scan', 'work-mem', 'lossy-bitmap', 'explain-analyze', 'postgresql'],
    difficulty: 'advanced',
    format: 'execution-plan',
    interaction: 'single',
    title: 'A bitmap heap scan that rechecks six million rows',
    prompt:
      'PostgreSQL 16, `work_mem = 4MB`. A nightly report counts page views per day from the 900-million-row `page_view` table, which has a B-tree index on `viewed_at`. Statistics are current. One day\'s query returns about 718,000 rows in 2.8 seconds.\n\nWhich statement explains the `lossy` heap blocks and the `Rows Removed by Index Recheck` line?',
    exhibits: [
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Bitmap Heap Scan on page_view  (cost=21974.52..489310.77 rows=702300 width=56) (actual time=61.884..2741.502 rows=718406 loops=1)
            Recheck Cond: ((viewed_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (viewed_at < '2026-12-02 00:00:00+00'::timestamp with time zone))
            Rows Removed by Index Recheck: 6094817
            Heap Blocks: exact=11032 lossy=158714
            Buffers: shared hit=2316 read=169521
            ->  Bitmap Index Scan on page_view_viewed_at_idx  (cost=0.00..21798.94 rows=702300 width=0) (actual time=58.120..58.121 rows=718406 loops=1)
                  Index Cond: ((viewed_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (viewed_at < '2026-12-02 00:00:00+00'::timestamp with time zone))
                  Buffers: shared hit=1 read=2090
          Planning Time: 0.132 ms
          Execution Time: 2779.645 ms
        `,
      },
    ],
    options: [
      {
        id: 'work-mem',
        text: 'The bitmap outgrew `work_mem`, so most pages were tracked only by page number and every row on them was rechecked. Raise `work_mem` for this query.',
        rationale:
          'Correct. A bitmap that outgrows `work_mem` degrades page by page from exact (one bit per row) to lossy (one bit per page). On a lossy page every row is rechecked, and those that fail the condition are counted as removed by index recheck.',
      },
      {
        id: 'dead-tuples',
        text: 'The removed rows are dead row versions that the index still points to. A `VACUUM` of `page_view` removes the recheck work.',
        rationale:
          'Row versions that are invisible to the snapshot are skipped silently and are not counted in this line. The 6 million rows are live rows on lossy pages that do not match the date range.',
      },
      {
        id: 'always-recheck',
        text: 'A bitmap heap scan on a B-tree always re-evaluates the condition for every row it reads, so the line is normal and costs almost nothing.',
        rationale:
          'For exact pages of a B-tree bitmap, no recheck is needed. Here the rechecking touched over six million extra rows on about 159,000 pages and dominates the runtime.',
      },
      {
        id: 'visibility',
        text: 'Lossy blocks are heap pages not marked all-visible, so visibility has to be checked row by row. A `VACUUM` would turn them into exact blocks.',
        rationale:
          'Exact and lossy describe the precision of the in-memory bitmap, not the visibility map. Vacuuming does not change how much memory the bitmap needs.',
      },
      {
        id: 'estimate',
        text: 'The planner underestimated the number of matching rows, so it sized the bitmap too small. Running `ANALYZE` fixes the sizing.',
        rationale:
          'The estimate of 702,300 rows is within 3% of the actual 718,406. The bitmap is limited by `work_mem`, not by the estimate.',
      },
    ],
    answer: 'work-mem',
    explanation:
      'A bitmap index scan collects the positions (TIDs) of all matching rows in an in-memory bitmap, which the bitmap heap scan then reads in physical page order. The bitmap may use up to `work_mem`. When it would exceed that, PostgreSQL makes pages **lossy**: instead of remembering which rows on a page match, it remembers only that the page contains matches.\n\nFor a lossy page, the heap scan must read **every** row on the page and evaluate the `Recheck Cond` against it. Rows that do not satisfy it are counted in **`Rows Removed by Index Recheck`**. For exact pages of a B-tree bitmap, the matching rows are known and no recheck is needed.\n\nReading the plan: 718,406 matching rows are spread over 169,746 pages (11,032 exact plus 158,714 lossy), about four matches per page, which means the day\'s rows are scattered through the table. With 4 MB the bitmap could not hold one entry per matching row, so 94% of the pages became lossy, and 6.1 million other rows on them were evaluated and discarded.\n\nRaising `work_mem` for this report, for example `SET LOCAL work_mem = \'64MB\'` in its transaction, keeps the bitmap exact and removes the recheck work. The scan still reads about 170,000 pages, because matching rows are scattered; reducing that needs better physical locality, for example partitioning `page_view` by day so that one day is one small partition.',
    productionImplications:
      'Lossy bitmaps appear when a query matches many rows and `work_mem` is small, which is common because `work_mem` is kept low globally to protect memory under concurrency. Raise it per session or per transaction for reporting jobs rather than globally, since every sort, hash and bitmap node of every query may use that much. Watch for `lossy=` in `EXPLAIN (ANALYZE)` output collected through `auto_explain`. When the real problem is scattered rows, partitioning or clustering by the filter column helps more than memory.',
    misconceptions: [
      {
        claim: 'A Recheck Cond line in a plan means every row is evaluated twice.',
        correction:
          'The condition is printed for every bitmap heap scan, but for a B-tree bitmap it is applied only to rows on lossy pages. The `Rows Removed by Index Recheck` count shows how much it really cost.',
      },
      {
        claim: 'work_mem only matters for sorts and hash joins.',
        correction:
          'It also limits the memory of bitmaps built by bitmap index scans, and a bitmap that exceeds it becomes lossy.',
      },
    ],
    modelAnswer:
      'The heap blocks line shows a hundred and fifty-nine thousand lossy pages against eleven thousand exact ones. A bitmap index scan builds a bitmap of matching rows within work mem. When that would be too large, PostgreSQL keeps only the page number for some pages, and then the heap scan must read every row on those pages and recheck the condition. That is the six million rows removed by index recheck. The estimate is accurate and the removed rows are not dead tuples. I would raise work mem for this report session, so the bitmap stays exact, and since the day\'s rows are spread over a hundred and seventy thousand pages, I would also look at partitioning by day.',
    followUps: [
      {
        prompt: 'You raise work_mem to 64MB for the report and the lossy blocks disappear, but the query still takes 1.5 seconds. Where does the time go now, and what would you try next?',
        difficulty: 'advanced',
        keyPoints: [
          'The scan still reads about 170,000 heap pages because the matching rows are scattered',
          'Most of those pages come from disk, so I/O dominates',
          'Partitioning by day or periodic clustering would put one day\'s rows in far fewer pages',
          'A covering index on (viewed_at) INCLUDE (needed columns) could allow an index-only scan if the visibility map is current',
        ],
      },
      {
        prompt: 'Why is setting work_mem to 1GB globally a dangerous fix?',
        difficulty: 'advanced',
        keyPoints: [
          'work_mem applies per sort, hash or bitmap node, per query, per connection; parallel workers each get their own',
          'Hash nodes may use work_mem times hash_mem_multiplier',
          'With hundreds of connections a burst of complex queries can exhaust memory and trigger the operating system\'s out-of-memory killer',
          'Set it per role, session or transaction for the workloads that need it',
        ],
      },
    ],
    prerequisites: ['Bitmap index scans', 'Reading EXPLAIN ANALYZE output', 'work_mem'],
    versions: [{ tech: 'PostgreSQL', range: '12 to 18' }],
    references: [
      { title: 'PostgreSQL documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/current/using-explain.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Resource Consumption (work_mem)', url: 'https://www.postgresql.org/docs/current/runtime-config-resource.html', kind: 'official' },
    ],
    hints: ['What is the difference between an exact and a lossy heap block?', 'Which setting limits the memory of a bitmap?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-plans-008',
    tags: ['partial-index', 'covering-index', 'create-index-concurrently', 'index-only-scan', 'postgresql'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'An index for the latest open orders of a customer',
    prompt:
      'PostgreSQL 16. The busy `orders` table has 80 million rows, and about 5% of them have `status = \'OPEN\'`. Complete the statement so that the query in the comment is answered by an **index-only scan** that returns rows already in the requested order and stops after 20 entries, using a small index, and so that building it does **not block writes** to the table.',
    template: {
      language: 'sql',
      code: code`
        -- SELECT id, total_cents
        -- FROM orders
        -- WHERE customer_id = $1 AND status = 'OPEN'
        -- ORDER BY created_at DESC
        -- LIMIT 20;

        CREATE INDEX {{build}} orders_open_by_customer_idx
            ON orders ({{columns}})
            {{payload}}
            {{predicate}};
      `,
    },
    blanks: [
      {
        id: 'build',
        options: [
          { id: 'concurrently', text: '`CONCURRENTLY`', rationale: 'Correct. The build takes a `SHARE UPDATE EXCLUSIVE` lock, which allows inserts, updates and deletes, at the cost of two table scans and waiting for older transactions. It cannot run inside a transaction block.' },
          { id: 'online', text: '`ONLINE`', rationale: 'That is Oracle syntax (`CREATE INDEX ... ONLINE`). PostgreSQL rejects it.' },
          { id: 'if-not-exists', text: '`IF NOT EXISTS`', rationale: 'This only skips the statement when an index of that name exists. A plain build still takes a `SHARE` lock that blocks all writes for the duration.' },
          { id: 'unique', text: '`UNIQUE`', rationale: 'A customer can have many open orders, so the build would fail, and uniqueness does nothing to avoid blocking writes.' },
        ],
        answer: 'concurrently',
      },
      {
        id: 'columns',
        options: [
          { id: 'cust-created', text: '`customer_id, created_at DESC`', rationale: 'Correct. The equality column comes first, so one customer\'s entries are adjacent, and within them the entries are already in `created_at DESC` order, so the scan returns rows in order and stops after 20.' },
          { id: 'created-cust', text: '`created_at DESC, customer_id`', rationale: 'With the date first, one customer\'s entries are spread across the whole index. The scan would walk entries of all customers until it found 20 for this one.' },
          { id: 'status-cust', text: '`status, customer_id`', rationale: 'This finds the right rows, but not in `created_at` order, so the plan needs a sort of all the customer\'s open orders before the limit.' },
          { id: 'cust-total', text: '`customer_id, total_cents`', rationale: 'The rows would be ordered by amount, not by date, so a sort is needed and the scan cannot stop early.' },
        ],
        answer: 'cust-created',
      },
      {
        id: 'payload',
        options: [
          { id: 'include-id-total', text: '`INCLUDE (id, total_cents)`', rationale: 'Correct. The selected columns are stored in the leaf entries, so the query needs nothing from the heap and an index-only scan is possible.' },
          { id: 'include-status', text: '`INCLUDE (status)`', rationale: 'The predicate already restricts the index to open orders, so `status` is not needed. `id` and `total_cents` would still have to be fetched from the heap.' },
          { id: 'include-key', text: '`INCLUDE (customer_id, created_at)`', rationale: 'These columns are already key columns. The selected columns `id` and `total_cents` are missing, so no index-only scan.' },
        ],
        answer: 'include-id-total',
      },
      {
        id: 'predicate',
        options: [
          { id: 'open', text: '`WHERE status = \'OPEN\'`', rationale: 'Correct. A partial index holds only the 5% of rows that are open, and the query\'s condition matches the index predicate, so the planner can use it.' },
          { id: 'recent', text: '`WHERE created_at > now() - interval \'90 days\'`', rationale: 'Rejected: functions in an index predicate must be `IMMUTABLE`, and `now()` is not. Even if it were accepted, the meaning would drift as time passes.' },
          { id: 'positive', text: '`WHERE total_cents > 0`', rationale: 'Nearly every row qualifies, so the index stays large, and the query\'s `status` condition would have to be checked in the heap.' },
        ],
        answer: 'open',
      },
    ],
    explanation:
      'The complete statement:\n\n```sql\nCREATE INDEX CONCURRENTLY orders_open_by_customer_idx\n    ON orders (customer_id, created_at DESC)\n    INCLUDE (id, total_cents)\n    WHERE status = \'OPEN\';\n```\n\nEach part has a job:\n\n- **Key columns:** equality first, then the sort column. Within `customer_id = $1` the entries are ordered by `created_at DESC`, so the `ORDER BY ... LIMIT 20` becomes "read the first 20 entries", with no sort node. (An ascending `created_at` would also work, read backwards.)\n- **`INCLUDE`:** non-key payload columns stored only in leaf pages, so the query can be answered from the index alone. Index-only scans still depend on the visibility map, which vacuum maintains.\n- **Partial predicate:** only 5% of rows are indexed, which makes the index about twenty times smaller than a full one and cheaper to maintain. The planner uses a partial index only when it can prove the query\'s `WHERE` implies the index predicate, which a literal `status = \'OPEN\'` does.\n- **`CONCURRENTLY`:** avoids the write-blocking `SHARE` lock of a normal build. If the build fails it leaves an `INVALID` index that must be dropped.\n\nThe resulting plan is a `Limit` over an `Index Only Scan` with `Index Cond: (customer_id = $1)` and no sort.',
    productionImplications:
      'Partial and covering indexes are among the cheapest big wins for "latest N of something" endpoints, but they are tied to the exact query shape: if the application starts sending `status = $2` as a parameter, a generic plan cannot prove the predicate, and the index may be ignored after plan caching. Document such indexes next to the query they serve. Run `CREATE INDEX CONCURRENTLY` outside a transaction (a separate Flyway migration with transactions disabled), verify `pg_index.indisvalid` afterwards, and drop indexes it makes redundant.',
    misconceptions: [
      {
        claim: 'An index sorted ascending cannot serve ORDER BY ... DESC.',
        correction:
          'A B-tree can be scanned in either direction. DESC in an index matters only for mixed orders such as `ORDER BY a ASC, b DESC`.',
      },
      {
        claim: 'A partial index is used whenever the query touches the same table.',
        correction:
          'The planner must be able to prove from the query\'s conditions that every row it needs satisfies the index predicate.',
      },
    ],
    modelAnswer:
      'I would create it concurrently, so writes continue during the build. The key columns are customer id first, because it is the equality, then created at descending, so the entries for one customer are already in the order the query wants and the scan stops after twenty. I include id and total cents so the index covers the select list and allows an index-only scan. And I make it partial with where status equals open, because only five percent of rows are open, so the index is much smaller. A predicate based on now() would be rejected, because index predicates may only use immutable functions.',
    followUps: [
      {
        prompt: 'The query is later changed to `status = ANY($2)` so it can also fetch `PENDING` orders. What happens to this index and what would you do?',
        difficulty: 'intermediate',
        keyPoints: [
          'The planner cannot prove that a parameterised status list implies status = \'OPEN\', so the partial index is not usable for it',
          'Options: a separate partial index per status, or include status as the second key column of a full index',
          'Key order for a full index: (customer_id, status, created_at) gives ordered results per status, but merging several statuses needs a sort or a merge',
          'Verify with EXPLAIN using realistic parameters, including generic plans',
        ],
      },
      {
        prompt: 'The concurrent build failed after an hour because of a deadlock with application traffic. What state is the index in, and how do you recover safely?',
        difficulty: 'advanced',
        keyPoints: [
          'The index exists but is INVALID: queries ignore it, writes still maintain it',
          'Drop it with DROP INDEX CONCURRENTLY and build again, or REINDEX INDEX CONCURRENTLY',
          'CREATE INDEX CONCURRENTLY IF NOT EXISTS would skip because the name exists',
          'Check pg_index.indisvalid before relying on it',
        ],
      },
    ],
    prerequisites: ['Composite indexes', 'Index-only scans', 'Partial indexes'],
    versions: [{ tech: 'PostgreSQL', range: '11+', note: 'INCLUDE for B-tree indexes was added in 11.' }],
    references: [
      { title: 'PostgreSQL documentation: CREATE INDEX', url: 'https://www.postgresql.org/docs/current/sql-createindex.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Partial Indexes', url: 'https://www.postgresql.org/docs/current/indexes-partial.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Index-Only Scans and Covering Indexes', url: 'https://www.postgresql.org/docs/current/indexes-index-only-scans.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-plans-013',
    tags: ['index', 'b-tree', 'write-cost', 'sequential-scan', 'postgresql'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'What an index on a lookup column changes, and what it costs',
    prompt:
      'PostgreSQL 16. The table `orders` has 10 million rows and a primary key on `id`. The query `SELECT * FROM orders WHERE customer_id = 42` returns about 20 rows and scans the whole table. A developer runs:\n\n`CREATE INDEX orders_customer_idx ON orders (customer_id);`\n\nWhich statement about the effect is correct?',
    options: [
      {
        id: 'lookup-and-write-cost',
        text: 'The query can find the matching entries by walking the index instead of reading every row, and every later INSERT, DELETE and UPDATE of `customer_id` must also maintain the index.',
        rationale:
          'Correct. An index is a separate structure kept in step with the table. It lets the planner locate rows by search instead of a sequential scan, and the price is extra work on every change plus disk space.',
      },
      {
        id: 'reorders-table',
        text: 'The table rows are physically rewritten in `customer_id` order, so rows of one customer are stored together and there is no extra cost on writes.',
        rationale: 'CREATE INDEX builds a separate structure and leaves the table rows where they are. Rewriting the table in index order is a different, explicit operation, and any index adds write work.',
      },
      {
        id: 'always-used',
        text: 'The planner will use the index for this query from now on, whatever the statistics say, because an index always beats a table scan.',
        rationale:
          'The planner chooses per query, from statistics and cost estimates. It uses the index when it expects that to be cheaper, and ignores it for example when the predicate matches a large part of the table.',
      },
      {
        id: 'reads-only',
        text: 'Only reads are affected: the index costs disk space but writes are not slower.',
        rationale: 'The database has to update the index whenever the table changes, which adds overhead to data modification. Indexes that are seldom or never used are worth removing.',
      },
      {
        id: 'sorted-guarantee',
        text: 'Results of queries on `customer_id` are now guaranteed to come back sorted by `customer_id`, so `ORDER BY` can be dropped.',
        rationale: 'An index can supply an ordering to the planner, but the result order is only guaranteed by ORDER BY. A different plan, such as a bitmap scan, returns rows in physical order.',
      },
    ],
    answer: 'lookup-and-write-cost',
    explanation:
      'An index is a separate, sorted structure over one or more columns, usually a B-tree, that stores each column value with a pointer to the row. With it, finding the 20 rows for one customer means walking a few levels of a tree instead of reading all 10 million rows.\n\nThe index must follow the table. Each INSERT adds an entry, a DELETE eventually has its entry removed (in PostgreSQL by vacuum), and an UPDATE of an indexed column adds a new entry, so writes get slower and the index takes space. The planner, which estimates costs from table statistics, decides for each query whether to use it.\n\nThe PostgreSQL documentation describes this: without an index the system scans the entire table row by row, with one it can walk a few levels of a search tree, the index adds overhead to data manipulation, and the index is used when the planner thinks it is more efficient than a sequential scan. In SQLite 3.39 the plan for the same query changed from SCAN orders to SEARCH orders USING INDEX after the index was created.',
    productionImplications:
      'Index the columns that queries filter and join on, and keep the number of indexes proportional to what the workload needs: on a write-heavy table each extra index costs throughput and storage. Verify with EXPLAIN that the index is used, and remove indexes that never are. Never rely on an index for result order without an ORDER BY.',
    misconceptions: [
      {
        claim: 'More indexes are always better.',
        correction: 'Each index slows down writes and uses space. Add the ones the queries need and drop the unused ones.',
      },
      {
        claim: 'If an index exists, the database uses it.',
        correction: 'The planner uses an index only when it estimates that doing so is cheaper than the alternatives, which depends on how many rows match.',
      },
    ],
    modelAnswer:
      'An index is a separate sorted structure, normally a B-tree, so a lookup on customer_id walks the tree to the twenty matching rows instead of scanning ten million. The cost is that every insert, delete and update of that column also has to update the index, plus the space it takes. The planner decides per query whether to use it, and only an ORDER BY guarantees the order of the result.',
    followUps: [
      {
        prompt: 'The same table is mostly queried by customer_id and status together. How does that change the index you create?',
        difficulty: 'intermediate',
        keyPoints: [
          'A composite index on (customer_id, status) can serve both predicates; leading column order matters',
          'It also serves queries on customer_id alone, which makes a separate index on that column redundant',
          'Check with EXPLAIN and weigh the extra write cost',
        ],
      },
    ],
    prerequisites: ['Tables, rows and columns', 'Primary keys'],
    versions: [{ tech: 'SQLite', range: '3.39', note: 'The plan change from SCAN to SEARCH was observed in SQLite.' }],
    references: [
      { title: 'PostgreSQL 16 documentation: Indexes, Introduction', url: 'https://www.postgresql.org/docs/16/indexes-intro.html', kind: 'official' },
      { title: 'PostgreSQL 16 documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/16/using-explain.html', kind: 'official' },
    ],
    hints: ['Think about what has to happen to the index when a row is inserted.'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'PostgreSQL 16 Indexes Introduction fetched (overhead on data manipulation, planner uses index when more efficient, walk a few levels of a tree); Using EXPLAIN page for plans. SQLite plan change SCAN to SEARCH re-run. Vacuum-time removal of deleted entries and PostgreSQL itself not checked.',
      fingerprint: '1e302c0db3b0bb03',
    },
  },
])
