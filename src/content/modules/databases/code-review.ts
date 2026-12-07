import { code, defineQuestions } from '@/content/define'

export default [
  ...defineQuestions('databases', 'migrations', [
  {
    id: 'databases-migrations-040',
    tags: ['code-review', 'postgresql', 'locking', 'create-index-concurrently', 'not-valid-constraint', 'batched-backfill'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Review: single-transaction migration for the orders table',
    prompt:
      'A pull request adds this migration, run by the deployment tool inside the release, against PostgreSQL 16 in production. `orders` has 400 million rows, is read and written continuously, and `customers` has 3 million rows. Application servers keep serving traffic during the migration.\n\nSelect every statement line that would cause a production problem and must be changed before merge.',
    snippet: {
      language: 'sql',
      code: code`
        -- 2026-12-07: add currency and region to orders, link orders to customers
        BEGIN;

        SET LOCAL lock_timeout = '3s';

        ALTER TABLE orders ADD COLUMN currency char(3) NOT NULL DEFAULT 'EUR';
        ALTER TABLE orders ADD COLUMN region text;

        CREATE INDEX idx_orders_customer_id ON orders (customer_id);

        ALTER TABLE orders ADD CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (id);

        UPDATE orders o SET region = c.region FROM customers c WHERE c.id = o.customer_id;

        -- notes written by support staff, one row per note
        CREATE TABLE order_notes (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            order_id bigint NOT NULL REFERENCES orders (id),
            body text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
        );

        CREATE INDEX idx_order_notes_order_id ON order_notes (order_id);

        -- the old index is replaced by idx_orders_customer_id
        DROP INDEX IF EXISTS idx_orders_customer_legacy;

        COMMIT;
      `,
    },
    answer: [9, 11, 13],
    lineNotes: {
      '4': 'A short `lock_timeout` makes the migration fail fast instead of queueing behind a long transaction and blocking all traffic behind itself. This is good practice.',
      '6': 'Since PostgreSQL 11, adding a column with a constant default is a metadata-only change and does not rewrite the table. It is safe, apart from the lock it holds until commit.',
      '7': 'A nullable column without a default is metadata-only and instant.',
      '16': 'Creating a new table is safe. Its foreign key to `orders` only needs a brief lock on `orders`.',
      '23': 'The table was created a few lines earlier in this transaction and is empty and invisible to other sessions, so a plain `CREATE INDEX` costs nothing.',
      '26': '`DROP INDEX` is quick and takes its lock only briefly, and `lock_timeout` bounds the wait. Dropping an index that is replaced is normal.',
    },
    explanation:
      'There are three problems, and the single transaction makes each of them worse.\n\n**1. `CREATE INDEX` without `CONCURRENTLY` (line 9).** A plain build takes a `SHARE` lock on `orders` that blocks every insert, update and delete for the whole build, which is many minutes on 400 million rows. Fix: `CREATE INDEX CONCURRENTLY`, which does not block writes. It cannot run inside a transaction block, so it must be moved into its own migration step outside `BEGIN`/`COMMIT`.\n\n**2. Foreign key validated under lock (line 11).** Adding a foreign key scans the whole table to check existing rows, while holding a `SHARE ROW EXCLUSIVE` lock on `orders` (and on `customers`). Writes are blocked for the scan. Fix: `ADD CONSTRAINT ... NOT VALID` (a brief lock, enforced for new rows) and then `ALTER TABLE ... VALIDATE CONSTRAINT` in a separate transaction, which only takes `SHARE UPDATE EXCLUSIVE`.\n\n**3. One unbatched `UPDATE` of every row (line 13).** It rewrites 400 million rows in one statement: huge WAL volume, table bloat, replication lag, and row locks that last until `COMMIT`. Worse, `ADD COLUMN` earlier in the same transaction took an `ACCESS EXCLUSIVE` lock on `orders` that is held until the transaction ends, so all reads and writes wait for the whole backfill. Fix: backfill outside the schema transaction in batches (for example 10,000 rows per transaction keyed by primary key range) with pauses, and make the application tolerate `region IS NULL` meanwhile.\n\nCorrected shape of the migration:\n\n```sql\n-- step 1 (transaction)\nSET LOCAL lock_timeout = \'3s\';\nALTER TABLE orders ADD COLUMN currency char(3) NOT NULL DEFAULT \'EUR\';\nALTER TABLE orders ADD COLUMN region text;\nALTER TABLE orders ADD CONSTRAINT fk_orders_customer\n    FOREIGN KEY (customer_id) REFERENCES customers (id) NOT VALID;\n\n-- step 2 (no transaction)\nCREATE INDEX CONCURRENTLY idx_orders_customer_id ON orders (customer_id);\n\n-- step 3 (job, in batches of 10,000 ids)\nUPDATE orders o SET region = c.region FROM customers c\nWHERE c.id = o.customer_id AND o.id BETWEEN :lo AND :hi AND o.region IS NULL;\n\n-- step 4\nALTER TABLE orders VALIDATE CONSTRAINT fk_orders_customer;\n```',
    productionImplications:
      'Migrations that pass on a staging database with thousands of rows can take the production table offline for the length of a scan. Rehearse against a production-sized copy, set `lock_timeout` and a `statement_timeout` for the DDL steps, and keep DDL transactions short because their locks last until commit. Run backfills as resumable jobs with throttling and watch replication lag and autovacuum while they run. Split schema changes from data changes so that a failure of one does not hold locks for the other.',
    misconceptions: [
      {
        claim: 'Wrapping a whole migration in one transaction makes it safer.',
        correction:
          'It makes it atomic, but locks taken by early statements are held until the end, so one slow statement extends the outage for the whole table. Some statements, such as `CREATE INDEX CONCURRENTLY`, cannot run in a transaction at all.',
      },
      {
        claim: '`NOT VALID` foreign keys are never checked.',
        correction:
          'They are enforced for new and updated rows immediately; only the scan of existing rows is deferred until `VALIDATE CONSTRAINT`, which runs with a weaker lock.',
      },
    ],
    modelAnswer:
      'Three statements are dangerous on a 400-million-row table. The plain `CREATE INDEX` blocks writes for the whole build; it should be `CONCURRENTLY`, which means outside the transaction. The foreign key scans the table while holding a strong lock; I would add it `NOT VALID` and validate it later. And the single `UPDATE` rewrites every row in one transaction, while the earlier `ADD COLUMN` holds an exclusive lock until commit, so the table is unavailable for the entire backfill; I would batch the backfill in a separate job. The `lock_timeout`, the constant-default column and the new table are fine.',
    followUps: [
      {
        prompt: '`CREATE INDEX CONCURRENTLY` fails halfway through. What state is left behind and how do you recover?',
        difficulty: 'advanced',
        keyPoints: [
          'An invalid index remains in the catalog (`indisvalid = false`) and still adds write overhead',
          'Drop it (`DROP INDEX CONCURRENTLY`) and run the build again',
          'Check for invalid indexes after every concurrent build in the migration pipeline',
        ],
      },
    ],
    prerequisites: ['PostgreSQL lock modes', 'Online schema change', 'Expand and contract migrations'],
    versions: [{ tech: 'PostgreSQL', range: '16 to 18', note: 'Constant-default `ADD COLUMN` is metadata-only since PostgreSQL 11' }],
    references: [
      {
        title: 'PostgreSQL docs: CREATE INDEX (Building Indexes Concurrently)',
        url: 'https://www.postgresql.org/docs/16/sql-createindex.html#SQL-CREATEINDEX-CONCURRENTLY',
        kind: 'official',
      },
      {
        title: 'PostgreSQL docs: ALTER TABLE (NOT VALID, VALIDATE CONSTRAINT)',
        url: 'https://www.postgresql.org/docs/16/sql-altertable.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL docs: Explicit Locking',
        url: 'https://www.postgresql.org/docs/16/explicit-locking.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 270,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
]),
]
