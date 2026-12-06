import { defineQuestions } from '@/content/define'

export default defineQuestions('databases', 'migrations', [
  {
    id: 'databases-migrations-001',
    tags: ['zero-downtime', 'expand-contract', 'backward-compatibility', 'flyway'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Renaming a column with zero downtime',
    prompt:
      'A service runs several instances behind a load balancer and is deployed with rolling updates, so **old and new application versions run side by side** during every release. The column `customer.surname` must be renamed to `customer.family_name` without downtime and with the option to roll back the application at each step.\n\nPut the steps in a safe order.',
    items: [
      { id: 'add', text: 'Migration: add `family_name` as a nullable column.' },
      { id: 'dual-write', text: 'Release an application version that writes both columns and still reads `surname`.' },
      { id: 'backfill', text: 'Backfill `family_name` from `surname` in batches for existing rows.' },
      { id: 'read-new', text: 'Release an application version that reads `family_name` and still writes both columns.' },
      { id: 'stop-old', text: 'Release an application version that no longer references `surname` at all.' },
      { id: 'drop', text: 'Migration: drop the `surname` column.' },
    ],
    order: ['add', 'dual-write', 'backfill', 'read-new', 'stop-old', 'drop'],
    explanation:
      'This is the **expand and contract** (parallel change) pattern. The rule behind the order is that at every moment the schema must be compatible with **every application version that may be running**, including the previous one you might roll back to.\n\n1. **Add** the new column. Old code ignores it.\n2. **Dual-write.** From now on new and updated rows have both values. Reads stay on the old column, so rows not yet backfilled are still correct.\n3. **Backfill** existing rows. This must come after dual-write, otherwise rows written between the backfill and the release would be missed.\n4. **Switch reads** once every row has the new value. Keep dual-writing so the previous version, which still reads `surname`, remains a valid rollback target.\n5. **Stop using the old column** when no running or rollback-eligible version reads it.\n6. **Drop** it last. This is the only irreversible step.\n\nA single `ALTER TABLE ... RENAME COLUMN` is atomic in the database but not across the fleet: instances running the old code fail the moment it commits.',
    productionImplications:
      'Each step is its own deployment, which is why renames are expensive and often not worth doing for cosmetic reasons. The backfill must be batched and throttled to avoid long transactions, lock contention, replication lag and, in PostgreSQL, table bloat. With Flyway, the expand and contract migrations are separate versioned scripts released with different application versions; putting the drop in the same release as the code change removes the rollback path. Verify the backfill with a count of rows where the two columns differ before switching reads.',
    misconceptions: [
      {
        claim: 'A rename is a metadata-only change, so it is safe to run during a rolling deployment.',
        correction: 'It is fast in the database, but every instance still running the old code breaks immediately.',
      },
      {
        claim: 'The backfill can run before the application starts dual-writing.',
        correction: 'Rows inserted or updated by old code after the backfill pass would have no value in the new column.',
      },
    ],
    modelAnswer:
      'I treat it as expand and contract, because during a rolling deployment old and new code run together and the schema has to work for both, plus the version I might roll back to. First add the new nullable column. Then release code that writes both columns but still reads the old one. Then backfill existing rows in throttled batches, after dual-write so nothing is missed. Once the columns match everywhere, release code that reads the new column but keeps writing both, so rollback is still possible. Then stop referencing the old column, and only in a later release drop it. The drop is the one irreversible step, so it goes last and on its own.',
    followUps: [
      {
        prompt: 'The table has 400 million rows. How do you run the backfill safely?',
        difficulty: 'advanced',
        keyPoints: [
          'Batch by primary key range with a commit per batch; never one transaction',
          'Throttle on replication lag and lock wait metrics',
          'Make it resumable and idempotent (only update rows where the new column is null or differs)',
          'Run it outside the migration tool if the tool would hold a transaction or a deployment open',
        ],
      },
      {
        prompt: 'How would adding a NOT NULL constraint to the new column change the plan on PostgreSQL?',
        difficulty: 'expert',
        keyPoints: [
          'SET NOT NULL scans the table under an ACCESS EXCLUSIVE lock',
          'Add a CHECK (col IS NOT NULL) NOT VALID constraint first, then VALIDATE CONSTRAINT, which takes a weaker lock',
          'From PostgreSQL 12 the validated check lets SET NOT NULL skip the scan, after which the check can be dropped',
          'Use a lock_timeout so a blocked DDL statement does not queue all other traffic behind it',
        ],
      },
    ],
    prerequisites: ['Rolling deployments', 'DDL locking basics'],
    versions: [{ tech: 'PostgreSQL', range: '12+', note: 'Follow-up on NOT NULL relies on behaviour introduced in 12.' }],
    references: [
      { title: 'Martin Fowler: ParallelChange', url: 'https://martinfowler.com/bliki/ParallelChange.html', kind: 'article' },
      { title: 'Refactoring Databases: Evolutionary Database Design (Ambler, Sadalage)', kind: 'book', locator: 'Chapter 6, Rename Column' },
      { title: 'PostgreSQL documentation: ALTER TABLE', url: 'https://www.postgresql.org/docs/current/sql-altertable.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'verified', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-migrations-002',
    tags: ['flyway', 'checksum', 'validation', 'versioned-migrations', 'schema-history'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Editing a migration script that production has already applied',
    prompt:
      'A Spring Boot service runs Flyway at startup with default settings. `V12__add_invoice_status.sql` was applied to production months ago. A developer now edits that file to correct a misleading SQL comment (no statement is changed) and adds a new script, `V31__add_due_date.sql`, in the same release.\n\nWhat happens when the new version starts against the production database?',
    options: [
      {
        id: 'skips',
        text: 'Flyway skips V12 because the schema history table records it as applied, and applies V31.',
        rationale:
          'Flyway does skip execution of applied versions, but before migrating it validates them: it recomputes the checksum of every applied script it can find and compares it with the stored one.',
      },
      {
        id: 'fails',
        text: 'Validation fails with a checksum mismatch for version 12, V31 is not applied, and the application does not start.',
        rationale:
          'Correct. `migrate` runs `validate` first by default. The checksum is computed from the file content, comments included, so the edited V12 no longer matches the value stored in `flyway_schema_history`. Flyway stops before applying anything.',
      },
      {
        id: 'reruns',
        text: 'Flyway detects that V12 changed, runs it again, and then applies V31.',
        rationale:
          'Re-running on a changed checksum is how **repeatable** migrations (`R__` prefix) behave. A versioned migration is applied exactly once.',
      },
      {
        id: 'comment-ignored',
        text: 'Flyway applies V31 normally, because the checksum covers executable statements only and ignores comments.',
        rationale:
          'The checksum covers the script text. A changed comment, or changed whitespace inside a line, alters it. Only line-ending differences are normalised.',
      },
    ],
    answer: 'fails',
    explanation:
      'When Flyway applies a versioned migration it stores a row in `flyway_schema_history` with the version, the description and a **checksum of the script content**. On every later `migrate`, with the default `validateOnMigrate = true`, it first validates: each applied migration is resolved again from the classpath or filesystem, its checksum is recomputed and compared with the stored one.\n\nThe edited `V12` now has a different checksum, so validation fails with a message of this form, and nothing is migrated:\n\n```\nMigration checksum mismatch for migration version 12\n-> Applied to database : 1488297774\n-> Resolved locally    : -380831323\nEither revert the changes to the migration, or run repair to update the schema history.\n```\n\nIn Spring Boot, Flyway runs during startup, so the exception stops the application context and the new version never becomes ready.\n\nThe check exists to protect a core assumption: **every environment was built by the same sequence of scripts**. If applied scripts could change, a new environment built from scratch would differ from production with nobody noticing.\n\nThe right fix is to revert the edit and express any real change as a new versioned migration. `flyway repair` rewrites the stored checksums to match the current files; it is appropriate only after verifying that the change has no effect on the schema, and it must then be run against every environment.',
    productionImplications:
      'Treat applied versioned migrations as immutable and enforce it in CI: run `flyway validate` (or start the application) against a database migrated from the main branch, so an edited script fails the pull request and not the deployment. The same error appears after reformatting scripts in bulk or changing file encoding. With rolling deployments, a validation failure keeps new pods from becoming ready while old pods continue to serve, which is the safe outcome; do not weaken it by disabling `validateOnMigrate`. Using `repair` as a reflex hides real drift between environments.',
    misconceptions: [
      {
        claim: 'Flyway only looks at version numbers, so the content of an applied script no longer matters.',
        correction: 'It validates the checksum of every applied script on each migrate. Changing the content of an applied versioned migration fails validation.',
      },
      {
        claim: 'A checksum mismatch is fixed by running flyway repair.',
        correction: 'Repair makes the error go away by overwriting the stored checksum. It does not make the environments identical; that has to be verified first.',
      },
    ],
    modelAnswer:
      'Startup fails. By default Flyway validates before it migrates: it recomputes the checksum of every applied script and compares it with what is stored in the schema history table. The checksum is over the file content, so even a comment change causes a mismatch for version twelve, and Flyway stops before applying version thirty-one. In Spring Boot that aborts the application context. The fix is to revert the edit, because applied versioned migrations are immutable, and put real changes in a new migration. Repair exists, but I would only use it after confirming the edit changes nothing, and then on every environment. I would also have CI run validate so this is caught in the pull request.',
    followUps: [
      {
        prompt: 'When is a repeatable migration (R__) the right tool, and what must be true of its content?',
        difficulty: 'intermediate',
        keyPoints: [
          'For objects that are replaced as a whole: views, functions, procedures, reference data loads',
          'Re-applied whenever its checksum changes, after all pending versioned migrations',
          'Must be idempotent, for example CREATE OR REPLACE',
          'Not for table changes, whose effect depends on the current state',
        ],
      },
      {
        prompt: 'V31 fails halfway through on PostgreSQL and on Oracle. In what state is each database, and how do you recover?',
        difficulty: 'advanced',
        keyPoints: [
          'PostgreSQL has transactional DDL: Flyway runs the migration in a transaction, so the failure rolls everything back and the migration can be re-run after fixing it',
          'Oracle commits implicitly at each DDL statement, so the statements before the failure remain applied',
          'On Oracle the history table records a failed migration; clean up manually, then run repair to remove the failed entry before retrying',
          'Keep migrations small, one DDL change per script where the database cannot roll back DDL',
          'Statements that cannot run in a transaction in PostgreSQL, such as CREATE INDEX CONCURRENTLY, need a separate non-transactional migration',
        ],
      },
    ],
    prerequisites: ['Versioned schema migrations', 'Flyway basics'],
    versions: [
      { tech: 'Flyway', range: '7 to 11', note: 'validateOnMigrate defaults to true.' },
      { tech: 'Spring Boot', range: '2.x to 4.x', note: 'Flyway migrates during application startup. Up to 3.x flyway-core on the classpath is enough; from 4.0 the auto-configuration lives in its own module, so add spring-boot-starter-flyway.' },
    ],
    references: [
      { title: 'Redgate Flyway documentation: Validate On Migrate setting', url: 'https://documentation.red-gate.com/fd/flyway-validate-on-migrate-setting-277579048.html', kind: 'official' },
      { title: 'Refactoring Databases: Evolutionary Database Design (Ambler, Sadalage)', kind: 'book', locator: 'Chapter 3, The Process of Database Refactoring' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-migrations-003',
    tags: ['zero-downtime', 'ddl-locks', 'lock-timeout', 'create-index-concurrently', 'not-null', 'postgresql'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Adding a NOT NULL column and an index to a large, busy table',
    prompt:
      'The `payment` table on PostgreSQL 15 has 500 million rows and takes about 4,000 writes per second around the clock. You need a new column `settlement_currency` that must end up `NOT NULL`, with an index on it. Its value for existing rows has to be derived from each payment\'s merchant, so no single constant default is correct. The service is deployed with rolling updates and schema changes go through Flyway.\n\nWalk through how you would deliver this without blocking production traffic. For each step say what lock it takes and what you do if it cannot get that lock.',
    rubric: [
      { id: 'lock-queue', text: 'Explains that even a metadata-only ALTER TABLE needs a brief ACCESS EXCLUSIVE lock, and that while it waits behind a long transaction every later query on the table queues behind it', weight: 3, level: 'must' },
      { id: 'lock-timeout', text: 'Sets lock_timeout (a few seconds) for DDL and retries, so a blocked DDL statement fails fast instead of stalling traffic', weight: 3, level: 'must' },
      { id: 'expand', text: 'Sequences the change as expand steps: add the column nullable, make the application write it, backfill, then enforce NOT NULL', weight: 3, level: 'must' },
      { id: 'backfill', text: 'Backfills in small committed batches by key range, throttled on replication lag and load, resumable and idempotent', weight: 2, level: 'must' },
      { id: 'concurrent-index', text: 'Builds the index with CREATE INDEX CONCURRENTLY, knowing it cannot run inside a transaction block and that a failed build leaves an INVALID index to drop', weight: 2, level: 'must' },
      { id: 'not-null-trick', text: 'Enforces NOT NULL without a long exclusive lock: CHECK (col IS NOT NULL) NOT VALID, then VALIDATE CONSTRAINT, then SET NOT NULL (which skips the scan from PostgreSQL 12), then drop the check', weight: 2, level: 'senior' },
      { id: 'app-compat', text: 'Keeps old and new application versions working at each step, including what old instances insert while the column is still nullable', weight: 2, level: 'senior' },
      { id: 'flyway', text: 'Handles Flyway specifics: separate migrations per step, a non-transactional migration for the concurrent index, and the long backfill run outside the startup migration path', weight: 2, level: 'senior' },
      { id: 'bloat-wal', text: 'Anticipates side effects of updating 500 million rows: WAL volume, replica lag, table bloat and autovacuum load', weight: 1, level: 'senior' },
      { id: 'observe-rehearse', text: 'Rehearses on a production-sized copy, watches pg_stat_activity and lock waits during the change, and has a stop condition and rollback for each step', weight: 2, level: 'staff' },
      { id: 'root-causes', text: 'Addresses what makes DDL risky in the first place: long-running and idle-in-transaction sessions, with timeouts and a pre-flight check for blockers', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Runs ALTER TABLE ... ADD COLUMN ... NOT NULL plus a plain CREATE INDEX in one migration',
      'Says adding a column is instant and therefore safe, without mentioning the lock it has to acquire',
      'Backfills with a single UPDATE of all rows',
      'Does not consider application versions that run during and after each step',
    ],
    explanation:
      'The plan is expand and contract, with attention to **which lock each statement takes and how long it holds it**.\n\n**1. Add the column, nullable, no default.** `ALTER TABLE payment ADD COLUMN settlement_currency char(3)` only changes the catalog. It still needs an `ACCESS EXCLUSIVE` lock for an instant. The danger is the **lock queue**: if any transaction holds even an `ACCESS SHARE` lock (a long report, an idle-in-transaction session), the `ALTER` waits, and every new query on `payment` then queues behind the waiting `ALTER`. A millisecond change becomes an outage. So: `SET lock_timeout = \'3s\'` before the statement and retry with backoff on failure.\n\n**2. Release application code that writes the column** for new and updated rows. Old instances still insert `NULL`, which the schema allows.\n\n**3. Backfill** in batches of a few thousand rows by primary key range, one transaction per batch, only where the column is null, pausing when replica lag or load rises. 500 million updates create as many dead tuples and a lot of WAL, so pace it over hours or days and let autovacuum keep up. This is an operational job, not a startup migration.\n\n**4. Build the index** with `CREATE INDEX CONCURRENTLY`. It takes a `SHARE UPDATE EXCLUSIVE` lock, which allows reads and writes, at the price of two table scans and waiting for older transactions to finish. It cannot run in a transaction block, and if it fails it leaves an `INVALID` index that must be dropped before retrying.\n\n**5. Enforce NOT NULL.** A direct `SET NOT NULL` scans the table under `ACCESS EXCLUSIVE`. Instead:\n\n- `ADD CONSTRAINT payment_settlement_currency_nn CHECK (settlement_currency IS NOT NULL) NOT VALID` (brief lock, enforced for new writes from now on, so all old instances must be gone);\n- `VALIDATE CONSTRAINT` (scans under `SHARE UPDATE EXCLUSIVE`, writes continue);\n- `ALTER COLUMN settlement_currency SET NOT NULL` (from PostgreSQL 12 the validated check proves there are no nulls, so no scan);\n- drop the check constraint.\n\nEvery `ALTER` in step 5 uses the same `lock_timeout` and retry.\n\nIf a constant default were acceptable, step 1 could be `ADD COLUMN ... DEFAULT \'EUR\'`, which has been a metadata-only change since PostgreSQL 11. The lock-queue risk would be the same.',
    productionImplications:
      'Most migration outages on PostgreSQL are lock-queue incidents, not slow statements: the DDL is fast, but it waits behind one long transaction and everything else waits behind it. Make `lock_timeout` a standard part of every migration, keep `idle_in_transaction_session_timeout` and `statement_timeout` set for application roles, and check for long transactions before starting. Separate the release train from long data movements: the schema steps go through Flyway as small scripts, and the backfill runs as a monitored job with a kill switch. After the backfill, check bloat and index sizes; a table that has had every row rewritten may deserve a planned repack.',
    misconceptions: [
      {
        claim: 'A metadata-only ALTER TABLE cannot cause downtime.',
        correction: 'It is fast once it holds the lock. Waiting for the ACCESS EXCLUSIVE lock is what blocks, because all later lock requests on the table queue behind it.',
      },
      {
        claim: 'CREATE INDEX CONCURRENTLY either succeeds or leaves nothing behind.',
        correction: 'A failed or cancelled build leaves an index marked INVALID. It is ignored by queries but still maintained on every write until it is dropped or rebuilt.',
      },
      {
        claim: 'NOT VALID means the constraint is not enforced.',
        correction: 'A NOT VALID constraint is enforced for all new and updated rows. Only the check of existing rows is postponed until VALIDATE CONSTRAINT.',
      },
    ],
    modelAnswer:
      'I would do it as expand and contract and be explicit about locks.\n\nFirst, add the column as nullable with no default. That is a catalog-only change, but it needs an access exclusive lock for a moment. The risk is the lock queue: if it has to wait behind a long transaction, every other query on the table queues behind my alter. So I set a lock timeout of a few seconds and retry with backoff, and I check for long transactions before I start.\n\nSecond, release application code that writes the new column. Old instances still insert null, which is fine at this point.\n\nThird, backfill from the merchant data in small batches by primary key, one commit per batch, throttled on replication lag, resumable. That runs as a separate job, not in the Flyway startup path, because it takes hours and generates a lot of WAL and dead tuples.\n\nFourth, create the index concurrently. That allows writes, but it cannot run in a transaction, so it is its own non-transactional migration, and if it fails I have to drop the invalid index before retrying.\n\nFifth, once no old instances remain and the backfill is verified, I add a check constraint that the column is not null as not valid, validate it, which scans without blocking writes, then set not null, which on PostgreSQL 12 and later uses the validated check and skips the scan, and then drop the check.\n\nEach step is a separate release that I can stop after, and I would rehearse the whole sequence on a production-sized copy to get timings.',
    followUps: [
      {
        prompt: 'In production, your `ALTER TABLE ... ADD COLUMN` took 40 seconds and the API timed out during that time, although the statement is metadata-only. Explain exactly what happened and how you find the cause.',
        difficulty: 'advanced',
        keyPoints: [
          'Some session held a lock on the table (any query holds ACCESS SHARE until its transaction ends), so the ALTER waited for ACCESS EXCLUSIVE',
          'Lock requests are queued: new SELECTs and writes conflict with the waiting ACCESS EXCLUSIVE request and wait behind it',
          'The outage lasted as long as the blocker\'s transaction, not as long as the DDL',
          'Find it with pg_stat_activity (state, xact_start, wait_event) and pg_blocking_pids() of the ALTER\'s pid',
          'Prevention: lock_timeout plus retry, and timeouts for idle-in-transaction sessions',
        ],
        modelAnswer:
          'The alter itself was instant; it spent forty seconds waiting for its access exclusive lock. Some transaction, probably a long report or a session idle in transaction, still held an access share lock on the table. PostgreSQL queues lock requests, so once my alter was waiting, every new select and insert on the table conflicted with the queued exclusive request and waited behind it. From the outside the table was frozen until the old transaction ended. I would confirm it from pg_stat_activity, looking at the wait events at that time, and with pg blocking pids for the alter\'s backend to find the session at the head of the chain. The fix is a lock timeout of a few seconds on every DDL statement with a retry loop, so the worst case is a failed attempt, plus an idle in transaction timeout so such blockers do not exist for long.',
      },
      {
        prompt: 'The `CREATE INDEX CONCURRENTLY` migration failed halfway. What state is the database in, and how do you make the migration safe to re-run?',
        difficulty: 'expert',
        keyPoints: [
          'The index exists but is marked INVALID (pg_index.indisvalid = false); queries ignore it, writes still maintain it',
          'Drop it with DROP INDEX CONCURRENTLY and create it again, or use REINDEX INDEX CONCURRENTLY (PostgreSQL 12+)',
          'CREATE INDEX CONCURRENTLY IF NOT EXISTS is a trap: it sees the invalid index by name and silently skips',
          'Make the script re-runnable: DROP INDEX CONCURRENTLY IF EXISTS first, then CREATE INDEX CONCURRENTLY',
          'It must be a non-transactional migration; since nothing is rolled back, verify indisvalid afterwards',
        ],
        modelAnswer:
          'A concurrent build that fails leaves the index in the catalog marked invalid. The planner will not use it, but every insert and update still maintains it, so it costs write performance for nothing. I either drop it concurrently and build again, or on PostgreSQL 12 and later reindex it concurrently. The trap is if not exists: it only checks the name, so on a retry it would see the invalid index and skip the build, and the migration would report success with a useless index. So I write the migration as drop index concurrently if exists followed by create index concurrently, which is safe to run any number of times, I run it outside a transaction, and I add a check on pg index that the index is valid before the next step depends on it.',
      },
      {
        prompt: 'How would the same change differ on Oracle Database?',
        difficulty: 'expert',
        keyPoints: [
          'Oracle DDL commits implicitly, so a migration cannot be rolled back and a failed script is partially applied',
          'DDL fails immediately with ORA-00054 if the table is busy unless DDL_LOCK_TIMEOUT is set to wait',
          'Adding a NOT NULL column with a default is a metadata-only change since 11g, and for nullable columns since 12c',
          'CREATE INDEX ... ONLINE allows DML during the build but is an Enterprise Edition feature',
          'A constraint can be added ENABLE NOVALIDATE and validated later, similar to NOT VALID plus VALIDATE',
        ],
        modelAnswer:
          'The shape is the same, expand, backfill, enforce, but the mechanics differ. Oracle commits implicitly around every DDL statement, so Flyway cannot roll a failed migration back, and I keep one DDL per script. Lock behaviour is the opposite default: DDL that cannot get its lock fails at once with resource busy, unless I set DDL lock timeout to let it wait a few seconds, so I do not get the PostgreSQL-style queue by accident. Adding a column with a default is metadata-only in current versions, for not null columns since 11g and for nullable ones since 12c. For the index I would use the online option so DML continues, bearing in mind it needs Enterprise Edition. And for the constraint I would add it enabled but not validated and validate afterwards, which is the counterpart of not valid and validate constraint.',
      },
    ],
    prerequisites: ['Expand and contract migrations', 'PostgreSQL lock modes', 'Rolling deployments'],
    versions: [
      { tech: 'PostgreSQL', range: '12+', note: 'ADD COLUMN with a constant default is metadata-only from 11; SET NOT NULL uses a validated CHECK constraint from 12. PostgreSQL 18 also accepts a NOT NULL constraint added as NOT VALID and validated later, which replaces the CHECK workaround.' },
      { tech: 'Oracle Database', range: '12c and later', note: 'Applies to the Oracle follow-up.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: ALTER TABLE', url: 'https://www.postgresql.org/docs/current/sql-altertable.html', kind: 'official' },
      { title: 'PostgreSQL documentation: CREATE INDEX, Building Indexes Concurrently', url: 'https://www.postgresql.org/docs/current/sql-createindex.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Explicit Locking, Table-Level Locks', url: 'https://www.postgresql.org/docs/current/explicit-locking.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Client Connection Defaults (lock_timeout)', url: 'https://www.postgresql.org/docs/current/runtime-config-client.html', kind: 'official' },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
