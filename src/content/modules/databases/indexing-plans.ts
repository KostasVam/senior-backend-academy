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
])
