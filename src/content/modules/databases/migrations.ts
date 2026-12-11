import { code, defineQuestions } from '@/content/define'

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
  {
    id: 'databases-migrations-004',
    tags: ['backward-compatibility', 'rolling-deployments', 'zero-downtime', 'expand-contract'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Schema changes that the running version can live with',
    prompt:
      'A service is deployed with rolling updates, and the migration runs before the new version starts, so the **current version keeps running against the changed schema** for a while. The current version maps its tables with explicit column lists (JPA entities, no `SELECT *`) and inserts rows with every column it knows about. The tables are populated.\n\nWhich changes can the current version keep working with? Select all that apply.',
    options: [
      {
        id: 'add-nullable',
        text: 'Adding a nullable column `loyalty_tier` that the current version does not know about.',
        rationale:
          'Correct. Old queries do not mention the column, and old inserts leave it NULL, which the schema allows.',
      },
      {
        id: 'add-table',
        text: 'Creating a new table `loyalty_event` that only the new version uses.',
        rationale:
          'Correct. The current version never touches it.',
      },
      {
        id: 'add-index',
        text: 'Creating a non-unique index on an existing column, built so that it does not block writes.',
        rationale:
          'Correct. Indexes do not change what queries return, and a non-unique index cannot reject any write. Built concurrently, it does not block traffic either.',
      },
      {
        id: 'rename',
        text: 'Renaming the column `surname`, which the current version reads and writes, to `family_name`.',
        rationale:
          'Wrong. Every query of the current version that mentions `surname` fails as soon as the rename commits. A rename needs the expand-and-contract sequence.',
      },
      {
        id: 'not-null',
        text: 'Adding a column `region` declared `NOT NULL` with no default.',
        rationale:
          'Wrong. On a populated table the statement itself fails, because existing rows would violate the constraint; and even on an empty table, inserts from the current version, which do not set `region`, would be rejected.',
      },
      {
        id: 'drop',
        text: 'Dropping the column `fax_number`, which the current version still maps but no longer displays.',
        rationale:
          'Wrong. The entity mapping still selects and inserts the column, so those statements fail. Stop mapping it in one release, drop it in a later one.',
      },
      {
        id: 'narrow',
        text: 'Shortening `email` from `varchar(320)` to `varchar(100)`, since every stored value is shorter than 100 characters.',
        rationale:
          'Wrong. The current version still accepts and writes longer values, which are now rejected; on PostgreSQL the change also takes an `ACCESS EXCLUSIVE` lock and rewrites the whole table, because only raising or removing the limit avoids a rewrite.',
      },
    ],
    answer: ['add-nullable', 'add-table', 'add-index'],
    explanation:
      'During a rolling deployment, and during any rollback, the schema must serve **at least two application versions**. A change is backward compatible when the old version\'s statements keep their meaning and keep succeeding.\n\n**Additive changes are compatible**: a new nullable column (or one with a default), a new table, a new non-unique index, a new view. Old code does not reference them, and old writes still satisfy every constraint.\n\n**Changes that remove or restrict are not**: renaming or dropping a column the old version uses, adding `NOT NULL` without a default, narrowing a type, adding a unique or check constraint that old writes might violate. They have to be split into steps (expand and contract): first make the schema accept both versions, deploy code that no longer depends on the old shape, then remove the old shape in a later release.\n\nTwo details matter for the "compatible" changes too. A new column is compatible only if old code does not use `SELECT *` mapped by position or `INSERT` without a column list. And "compatible" is about semantics; locks still apply: on PostgreSQL even adding a nullable column needs a brief `ACCESS EXCLUSIVE` lock, and a plain `CREATE INDEX` blocks writes for the whole build, so use `lock_timeout` and `CREATE INDEX CONCURRENTLY`.',
    productionImplications:
      'Adopt a rule that each release may only make additive schema changes, and that removals happen at least one release after the code stopped using the old shape. Check it in review or with a migration linter. Keep rollbacks in mind: if version N+1 adds a column and starts writing it, rolling back to N is safe only if N tolerates the column, which additive changes guarantee. Put destructive migrations in their own release so they can be scheduled and rehearsed.',
    misconceptions: [
      {
        claim: 'If the new version works with the new schema, the migration is safe.',
        correction:
          'During a rolling deployment and after a rollback, the old version runs against the new schema too. Both must work.',
      },
      {
        claim: 'Dropping a column the UI no longer shows is harmless.',
        correction:
          'What matters is whether the code still references it. ORM mappings select and insert every mapped column, displayed or not.',
      },
    ],
    modelAnswer:
      'The safe ones are the additive changes: a new nullable column the old code ignores, a new table only the new code uses, and a non-unique index built concurrently, which cannot change results or reject writes. The rename and the drop break the old version immediately because its mappings still reference those columns. A not null column without a default fails on a populated table and would reject old inserts anyway. Narrowing the email can reject values the old version writes. Those need expand and contract across several releases.',
    followUps: [
      {
        prompt: 'The new version needs `region` to be mandatory. Describe the sequence of releases that gets there without breaking the old version.',
        difficulty: 'intermediate',
        keyPoints: [
          'Add region as nullable (or with a sensible constant default)',
          'Release code that always writes region',
          'Backfill existing rows in batches',
          'When no old version remains, enforce NOT NULL (on PostgreSQL via a NOT VALID check constraint, validation, then SET NOT NULL)',
        ],
      },
      {
        prompt: 'Why is adding a unique constraint usually not backward compatible, even if the current data has no duplicates?',
        difficulty: 'advanced',
        keyPoints: [
          'The old version may insert duplicates in the future, which would now be rejected with errors it does not handle',
          'Building the unique index on a large table takes locks unless done concurrently (CREATE UNIQUE INDEX CONCURRENTLY, then attach as a constraint)',
          'Deduplicate and make the application handle the conflict before enforcing',
        ],
      },
    ],
    prerequisites: ['Rolling deployments', 'Expand and contract migrations'],
    versions: [],
    references: [
      { title: 'Martin Fowler: ParallelChange', url: 'https://martinfowler.com/bliki/ParallelChange.html', kind: 'article' },
      { title: 'Refactoring Databases: Evolutionary Database Design (Ambler, Sadalage)', kind: 'book', locator: 'Chapter 3, The Process of Database Refactoring' },
      { title: 'PostgreSQL documentation: ALTER TABLE', url: 'https://www.postgresql.org/docs/current/sql-altertable.html', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'databases-migrations-005',
    tags: ['table-rewrite', 'alter-table', 'ddl-locks', 'zero-downtime', 'postgresql'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'The statements in a migration that copy the whole table',
    prompt:
      'PostgreSQL 16. The `payment` table has 300 million rows and is written to around the clock. Before this migration, its columns include `amount_cents integer`, `note varchar(50)` and `reference varchar(40)`.\n\nEvery statement takes an `ACCESS EXCLUSIVE` lock, so each must finish in milliseconds. Select every line that **rewrites the whole table** and therefore holds that lock for the duration of a full copy.',
    snippet: {
      language: 'sql',
      code: code`
        -- V58__payment_changes.sql
        ALTER TABLE payment ADD COLUMN currency char(3) NOT NULL DEFAULT 'EUR';
        ALTER TABLE payment ADD COLUMN public_id uuid NOT NULL DEFAULT gen_random_uuid();
        ALTER TABLE payment ALTER COLUMN note TYPE varchar(200);
        ALTER TABLE payment ALTER COLUMN reference TYPE text;
        ALTER TABLE payment ALTER COLUMN amount_cents TYPE bigint;
        ALTER TABLE payment ADD COLUMN updated_at timestamptz DEFAULT now();
      `,
    },
    answer: [3, 6],
    lineNotes: {
      '2': 'Since PostgreSQL 11 a non-volatile default is evaluated once and stored in the catalog; existing rows are not touched, so this is a metadata change even with `NOT NULL`.',
      '4': 'Raising the length limit of a `varchar` cannot invalidate existing values, so PostgreSQL only updates the catalog. Lowering it would rewrite the table.',
      '5': '`varchar` and `text` share the same storage format, so converting to `text` (or removing the limit) needs no rewrite.',
      '7': '`now()` is stable, not volatile: it is evaluated once at `ALTER` time and every existing row reads the same stored value. Only volatile defaults force a rewrite.',
    },
    explanation:
      'PostgreSQL decides per statement whether existing rows must be rewritten.\n\n**Line 3 rewrites.** `gen_random_uuid()` is **volatile**: every row must get its own value, so PostgreSQL computes it for every existing row and writes a new copy of the table and all its indexes. The fast-default optimisation of PostgreSQL 11 applies only to non-volatile defaults.\n\n**Line 6 rewrites.** `integer` and `bigint` have different on-disk sizes (4 and 8 bytes), so every row must be converted and the table and its indexes rebuilt.\n\n**No rewrite:**\n\n- Line 2: the constant default is stored once in the catalog (`pg_attribute.attmissingval`) and returned for old rows.\n- Line 4: a longer `varchar` limit is binary compatible with existing data.\n- Line 5: `varchar` to `text` is binary compatible.\n- Line 7: `now()` is evaluated once at `ALTER` time, giving all existing rows the same stored value.\n\nTo make lines 3 and 6 safe: add `public_id` as nullable without a default, set a default for new rows, backfill in batches, then enforce `NOT NULL` with a `NOT VALID` check constraint and validation. For the key widening, add a new `bigint` column, dual-write and backfill it, then switch over in a short transaction, or rely on a tool that does this online.\n\nA practical check: compare `pg_relation_filenode(\'payment\')` before and after the statement on a test copy. A rewrite gives the table a new file.',
    productionImplications:
      'A rewrite holds `ACCESS EXCLUSIVE` for minutes or hours on a large table, blocking every read and write, and needs disk space for a second copy of the table and its indexes plus the matching WAL, which also floods replicas. Integer primary keys that approach 2^31 are a common reason to need the `integer` to `bigint` change under pressure; plan it early with the add-column-and-backfill approach. Rehearse migrations on a production-sized copy and check the filenode, because rules have version-specific exceptions (for example, `timestamp` to `timestamptz` skips the rewrite only when the session time zone is UTC).',
    misconceptions: [
      {
        claim: 'Adding a NOT NULL column with a default always rewrites the table.',
        correction:
          'Since PostgreSQL 11 a non-volatile default is stored in the catalog and the rewrite is skipped. A volatile default such as `gen_random_uuid()` or `clock_timestamp()` still forces it.',
      },
      {
        claim: 'Any ALTER COLUMN ... TYPE rewrites the table.',
        correction:
          'Binary-compatible changes such as increasing a `varchar` limit or converting `varchar` to `text` only update the catalog. Changes of storage format, such as `integer` to `bigint`, rewrite.',
      },
    ],
    modelAnswer:
      'Lines three and six. Line three adds a column with gen random uuid as default, which is volatile, so every existing row needs its own value and the table is rewritten. Line six changes integer to bigint, a different storage size, so every row and every index is rebuilt. The others are catalog changes: a constant default has been stored in the catalog since version eleven, widening a varchar or converting it to text is binary compatible, and now is stable, so it is evaluated once for all existing rows. For the two dangerous ones I would add nullable columns, backfill in batches and switch over, and verify on a copy by checking whether the table\'s filenode changes.',
    followUps: [
      {
        prompt: 'The `id integer` primary key of the same table will run out of values in four months. Plan the change to `bigint` without a long lock.',
        difficulty: 'advanced',
        keyPoints: [
          'Add id_new bigint, nullable; a trigger or the application keeps it equal to id for new and updated rows',
          'Backfill existing rows in batches',
          'Build a unique index on id_new concurrently',
          'In one short transaction with lock_timeout: swap the columns or names, switch the primary key using the prepared unique index, move the sequence and foreign keys',
          'Referencing foreign key columns must also become bigint, which needs the same treatment',
        ],
      },
      {
        prompt: 'How do you prove on a staging copy that a migration statement does not rewrite the table and does not scan it?',
        difficulty: 'advanced',
        keyPoints: [
          'Compare pg_relation_filenode before and after: a rewrite assigns a new file',
          'Time the statement on a production-sized copy; a scan of a large table takes seconds or minutes even without a rewrite',
          'Check the documentation of the specific ALTER TABLE form for the version used',
          'Watch lock waits with lock_timeout set, since even catalog changes need the exclusive lock briefly',
        ],
      },
    ],
    prerequisites: ['PostgreSQL lock modes', 'ALTER TABLE', 'Volatility of functions'],
    versions: [
      { tech: 'PostgreSQL', range: '13 to 18', note: 'Fast defaults since 11; gen_random_uuid() is built in since 13.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: ALTER TABLE (notes on table rewrites)', url: 'https://www.postgresql.org/docs/current/sql-altertable.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Explicit Locking, Table-Level Locks', url: 'https://www.postgresql.org/docs/current/explicit-locking.html', kind: 'official' },
    ],
    hints: ['Which defaults must be computed separately for every existing row?', 'Which type changes alter the on-disk size of a value?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-migrations-006',
    tags: ['flyway', 'baseline', 'repair', 'out-of-order', 'repeatable-migrations', 'validation'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Flyway commands and settings for five situations',
    prompt:
      'Match each situation with the Flyway command, setting or migration type that addresses it. Each item on the right is used at most once, and two are not used.',
    left: [
      { id: 'legacy', text: 'A production database created by hand years ago is to be managed by Flyway. Running the existing scripts would try to create tables that already exist.' },
      { id: 'failed', text: 'A migration failed halfway on Oracle. After the leftover objects were removed by hand, the failed entry in the schema history table still blocks every `migrate`.' },
      { id: 'hotfix', text: 'A hotfix adds `V41_1__fix_rounding.sql`, but production has already applied `V42`. The hotfix must still be applied there.' },
      { id: 'view', text: 'A reporting view is maintained in one file and should be re-applied whenever that file changes.' },
      { id: 'ci', text: 'The build must fail if somebody edits a migration that has already been applied to the test database.' },
    ],
    right: [
      { id: 'baseline', text: '`baseline`' },
      { id: 'repair', text: '`repair`' },
      { id: 'out-of-order', text: '`outOfOrder = true`' },
      { id: 'repeatable', text: 'A repeatable migration (`R__` prefix)' },
      { id: 'validate', text: '`validate`' },
      { id: 'clean', text: '`clean`' },
      { id: 'group', text: '`group = true`' },
    ],
    pairs: {
      legacy: 'baseline',
      failed: 'repair',
      hotfix: 'out-of-order',
      view: 'repeatable',
      ci: 'validate',
    },
    explanation:
      '- **`baseline`** records a baseline marker at `baselineVersion` in the schema history table. Flyway treats every migration up to and including that version as applied and runs only later ones. This is how an existing database is brought under Flyway without replaying the scripts that describe its current state.\n- **`repair`** removes failed migration entries, realigns stored checksums, descriptions and types with the available files, and marks missing migrations as deleted. It does not undo anything in the schema: objects left behind by a failed migration must be cleaned up by hand first. Failed entries remain mainly on databases without transactional DDL, such as Oracle or MySQL.\n- **`outOfOrder`** (default false) lets Flyway apply a migration whose version is lower than the highest applied one. Without it, `V41_1` is reported as ignored, and validation fails.\n- **Repeatable migrations** have no version; they are re-applied whenever their checksum changes, after all pending versioned migrations. They suit views, functions and procedures written idempotently (`CREATE OR REPLACE`).\n- **`validate`** compares the applied migrations with the files: changed checksums, missing or unapplied migrations fail it. `migrate` runs it first by default, and running it explicitly in CI catches edits before deployment.\n\nThe unused items: **`clean`** drops every object in the configured schemas and must never run against production (`cleanDisabled` is true by default in current Flyway versions); **`group = true`** applies all pending migrations in a single transaction, which only matters on databases with transactional DDL.',
    productionImplications:
      'Each of these commands changes what Flyway believes about the database, so they need the same care as schema changes: run `repair` only after checking what the failed migration left behind, and run it in every environment where the failure happened. `outOfOrder` makes environments diverge in the order migrations were applied, so hotfix migrations must be independent of the versions they jump over. Keep `cleanDisabled` set in every configuration that can reach production, and gate deployments on `validate` so drift is found in CI instead of at startup.',
    misconceptions: [
      {
        claim: 'repair rolls back the changes of a failed migration.',
        correction:
          'It only edits the schema history table. Partial changes in the schema must be undone manually before the migration is retried.',
      },
      {
        claim: 'Flyway applies a newly added lower-numbered migration automatically.',
        correction:
          'By default it ignores a migration whose version is below the highest applied version and reports it during validation; `outOfOrder` must be enabled for it to be applied.',
      },
    ],
    modelAnswer:
      'The hand-built database gets a baseline, so Flyway records it at a version and only applies later migrations. The failed Oracle migration needs manual cleanup and then repair, which removes the failed entry from the history table. The hotfix with a lower version than one already applied needs out of order enabled, otherwise Flyway ignores it. The view belongs in a repeatable migration, which is re-applied whenever its checksum changes. And CI should run validate, which fails on checksum mismatches. Clean is the dangerous one: it drops everything and must stay disabled anywhere near production.',
    followUps: [
      {
        prompt: 'What must be true of a hotfix migration applied with outOfOrder, given that other environments apply it in a different position?',
        difficulty: 'intermediate',
        keyPoints: [
          'It must not depend on objects created or changed by the migrations it jumps over, and vice versa',
          'Production applies it after V42, while a fresh environment applies it before V42',
          'Both orders must end in the same schema',
          'Prefer giving the hotfix the next free version on main when possible',
        ],
      },
      {
        prompt: 'Why is a migration failure much easier to recover from on PostgreSQL than on Oracle, and what is the exception on PostgreSQL?',
        difficulty: 'advanced',
        keyPoints: [
          'PostgreSQL runs DDL transactionally, so Flyway rolls the whole migration back and no failed entry remains',
          'Oracle commits implicitly around each DDL statement, so a failed script is partially applied',
          'Exception: statements that cannot run in a transaction block, such as CREATE INDEX CONCURRENTLY, run in non-transactional migrations and can be partially applied',
          'Keep such migrations to a single statement and make them re-runnable',
        ],
      },
    ],
    prerequisites: ['Flyway basics', 'Versioned and repeatable migrations'],
    versions: [{ tech: 'Flyway', range: '9 to 11' }],
    references: [
      { title: 'Redgate Flyway documentation: Baseline', url: 'https://documentation.red-gate.com/fd/baseline-277578867.html', kind: 'official' },
      { title: 'Redgate Flyway documentation: Repair', url: 'https://documentation.red-gate.com/fd/repair-277578892.html', kind: 'official' },
      { title: 'Redgate Flyway documentation: Out Of Order setting', url: 'https://documentation.red-gate.com/fd/flyway-out-of-order-setting-277579015.html', kind: 'official' },
      { title: 'Redgate Flyway documentation: Clean Disabled setting', url: 'https://documentation.red-gate.com/fd/flyway-clean-disabled-setting-277578981.html', kind: 'official' },
      { title: 'Redgate Flyway documentation: Group setting', url: 'https://documentation.red-gate.com/fd/flyway-group-setting-277579001.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-migrations-007',
    tags: ['enum-types', 'transactional-ddl', 'flyway', 'postgresql'],
    difficulty: 'advanced',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Adding an enum value and using it in one migration',
    prompt:
      'PostgreSQL 16. `payment.status` has the enum type `payment_status`. Flyway runs the migration below in a single transaction, as it does by default for PostgreSQL migrations.\n\nWhat happens when the migration runs?',
    exhibits: [
      {
        id: 'migration',
        kind: 'code',
        language: 'sql',
        title: 'V40__add_refunded_status.sql',
        code: code`
          ALTER TYPE payment_status ADD VALUE 'REFUNDED';

          UPDATE payment
             SET status = 'REFUNDED'
           WHERE id IN (SELECT payment_id FROM refund);
        `,
      },
    ],
    options: [
      {
        id: 'unsafe-use',
        text: 'The `UPDATE` fails with `unsafe use of new value "REFUNDED"`; the transaction rolls back, including the new enum value, and the migration fails.',
        rationale:
          'Correct. Since PostgreSQL 12, `ADD VALUE` may run inside a transaction block, but the new value cannot be used until that transaction has committed. Transactional DDL then rolls back the `ALTER TYPE` too.',
      },
      {
        id: 'not-in-transaction',
        text: 'The `ALTER TYPE` fails immediately, because `ADD VALUE` cannot be executed inside a transaction block.',
        rationale:
          'That was the rule up to PostgreSQL 11. From 12 the statement is allowed in a transaction; only using the new value before commit is forbidden.',
      },
      {
        id: 'works',
        text: 'Both statements succeed, because changes made earlier in a transaction are visible to its later statements.',
        rationale:
          'That holds for ordinary data and most DDL, but enum values are a documented exception: a value added in an uncommitted transaction cannot be used, to prevent it from appearing in indexes if the transaction rolls back.',
      },
      {
        id: 'rewrite',
        text: 'Both statements succeed, but `ADD VALUE` rewrites every table that uses the type while holding an `ACCESS EXCLUSIVE` lock on it.',
        rationale:
          'Adding an enum value changes only the catalog. Existing values keep their stored representation, so no table is rewritten.',
      },
      {
        id: 'ddl-commits',
        text: 'The `ALTER TYPE` commits on its own, as DDL does on Oracle; only the `UPDATE` fails, so the value exists but no rows use it.',
        rationale:
          'PostgreSQL DDL is transactional and does not commit implicitly. The rollback removes the new value along with everything else in the transaction.',
      },
    ],
    answer: 'unsafe-use',
    explanation:
      'PostgreSQL stores enum values in the `pg_enum` catalog. Up to version 11, `ALTER TYPE ... ADD VALUE` could not run inside a transaction block at all. PostgreSQL 12 relaxed this: the statement may run in a transaction, but **the new value cannot be used until the transaction has committed**. Any use of it fails with:\n\n```\nERROR:  unsafe use of new value "REFUNDED" of enum type payment_status\nHINT:  New enum values must be committed before they can be used.\n```\n\nThe restriction exists because a value from an uncommitted, later rolled-back transaction could otherwise end up in table rows or index pages and leave dangling references.\n\nBecause Flyway wraps the PostgreSQL migration in one transaction, the `UPDATE` fails, the whole transaction rolls back (the enum value disappears too), and Flyway reports the migration as failed. Nothing is half-applied, thanks to transactional DDL.\n\nThe fix is to split the work: `V40` adds the value, `V41` performs the `UPDATE`. Flyway runs each migration in its own transaction by default (`group = false`), so `V40` commits before `V41` starts. Many teams avoid the question entirely by using a lookup table with a foreign key, or a `text` column with a `CHECK` constraint, instead of an enum type, because those can be changed transactionally and values can also be removed.',
    productionImplications:
      'The failure is safe but surprising, and it appears only when a migration both adds and uses a value. Code that inserts the new value must also wait until the migration has committed everywhere, and old application versions must tolerate reading it during a rolling deployment (for example, an unknown enum constant in a Java `Enum.valueOf` mapping throws). Enum values cannot be removed with `ALTER TYPE`; removing one means creating a new type and converting the column, which rewrites the table. Choose enums only for value sets that rarely change.',
    misconceptions: [
      {
        claim: 'Within one transaction, everything done earlier is usable by later statements.',
        correction:
          'New enum values are an exception: they become usable only after the transaction that added them commits.',
      },
      {
        claim: 'ALTER TYPE ... ADD VALUE can never run in a transaction.',
        correction:
          'That was true up to PostgreSQL 11. From 12 it can, as long as the new value is not used before commit.',
      },
    ],
    modelAnswer:
      'The alter type succeeds, because since PostgreSQL twelve adding an enum value is allowed inside a transaction. But the update then fails with unsafe use of new value, because a new enum value cannot be used until the transaction that added it has committed. Since Flyway runs the migration in one transaction and PostgreSQL DDL is transactional, everything rolls back, including the new value, and the migration is marked failed. The fix is two migrations: one adds the value and commits, the next one uses it. Flyway runs each migration in its own transaction by default, so that works. I would also make sure older application versions can read the new value during the rollout.',
    followUps: [
      {
        prompt: 'During the rolling deployment, the new version writes `REFUNDED` while old instances still run. What can break, and how do you avoid it?',
        difficulty: 'advanced',
        keyPoints: [
          'Old instances may map the column to a Java enum or a Python Enum and fail on an unknown value',
          'Release code that tolerates the new value (unknown-value handling) before any code writes it',
          'Write the new value only after all instances can read it, possibly behind a feature flag',
          'The same applies to rollbacks: the previous version must still read rows with the new value',
        ],
      },
      {
        prompt: 'Compare a PostgreSQL enum type, a `text` column with a `CHECK` constraint, and a lookup table with a foreign key for a status column that evolves.',
        difficulty: 'advanced',
        keyPoints: [
          'Enum: compact storage (4 bytes) and ordered values, but values cannot be removed or renamed easily and adding them has the commit restriction',
          'CHECK constraint: changed by dropping and re-adding the constraint; NOT VALID plus VALIDATE avoids a long lock',
          'Lookup table: values are data, changeable transactionally, can carry attributes such as display names; costs a foreign key check per write',
          'Choose by how often values change and who changes them',
        ],
      },
    ],
    prerequisites: ['Enum types', 'Transactional DDL', 'Flyway transactions'],
    versions: [
      { tech: 'PostgreSQL', range: '12+', note: 'ADD VALUE inside a transaction block is allowed from 12; the new value is usable only after commit.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: ALTER TYPE', url: 'https://www.postgresql.org/docs/current/sql-altertype.html', kind: 'official' },
      { title: 'Redgate Flyway documentation: Group setting', url: 'https://documentation.red-gate.com/fd/flyway-group-setting-277579001.html', kind: 'official' },
    ],
    hints: ['Since which version can `ADD VALUE` run inside a transaction, and with what restriction?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'databases-migrations-008',
    tags: ['lock-queue', 'pg-stat-activity', 'pg-locks', 'lock-timeout', 'diagnosis', 'postgresql'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Reading a lock queue during a migration',
    prompt:
      'During a release, the API starts timing out on every request that touches `orders`. The migration running at that moment is `ALTER TABLE orders ADD COLUMN note text`. An on-call engineer captured the two views below.\n\nExplain what is happening, which session is the root cause and why the readers are waiting although they only read. Say what you do now, and what you change so the next migration cannot cause this.',
    exhibits: [
      {
        id: 'activity',
        kind: 'table',
        title: 'pg_stat_activity with pg_blocking_pids (PostgreSQL 17)',
        columns: ['pid', 'application_name', 'state', 'wait_event_type', 'wait_event', 'query', 'blocked_by'],
        rows: [
          ['108', 'reporting', 'idle in transaction', 'Client', 'ClientRead', 'select count(*) from orders', '{}'],
          ['115', 'migration', 'active', 'Lock', 'relation', 'alter table orders add column note text', '{108}'],
          ['122', 'api', 'active', 'Lock', 'relation', 'select * from orders where id = $1', '{115}'],
          ['129', 'api', 'active', 'Lock', 'relation', 'select count(*) from orders where customer_id = $1', '{115}'],
        ],
        caption: 'Adapted from a local reproduction (docs/verification/part7/migration-lock-queue.md): the state and wait event of pid 108 and the API queries were changed; the lock modes and the blocked_by chain are as observed.',
      },
      {
        id: 'locks',
        kind: 'table',
        title: 'pg_locks on orders',
        columns: ['pid', 'mode', 'granted'],
        rows: [
          ['108', 'AccessShareLock', 't'],
          ['115', 'AccessExclusiveLock', 'f'],
          ['122', 'AccessShareLock', 'f'],
          ['129', 'AccessShareLock', 'f'],
        ],
      },
    ],
    rubric: [
      { id: 'root', text: 'Identifies pid 108, the session idle in transaction holding AccessShareLock, as the head of the chain, and the migration as waiting for AccessExclusiveLock', weight: 3, level: 'must' },
      { id: 'queue', text: 'Explains that the readers wait behind the queued AccessExclusiveLock request (blocked_by 115), not behind pid 108: their own lock is compatible with what 108 holds, but a lock request does not jump ahead of an earlier conflicting request', weight: 3, level: 'must' },
      { id: 'now', text: 'Restores service quickly: cancel the migration (pg_cancel_backend 115) so the readers proceed, or end the idle transaction if it is safe; then retry the migration later', weight: 2, level: 'must' },
      { id: 'timeout', text: 'Prevents a repeat with lock_timeout of a few seconds on every DDL statement plus retry with backoff, so the worst case is a failed attempt rather than a stalled table', weight: 2, level: 'must' },
      { id: 'idle', text: 'Removes the cause: idle_in_transaction_session_timeout for application and reporting roles, and a pre-flight check for long or idle transactions before DDL', weight: 2, level: 'senior' },
      { id: 'duration', text: 'Notes that the outage lasts as long as the blocking transaction, not as long as the DDL itself, which is catalog-only', weight: 1, level: 'senior' },
    ],
    redFlags: [
      'Says the readers are blocked by the reporting session',
      'Proposes to restart the database or kill all connections as the standard response',
      'Says ADD COLUMN rewrites the table and is therefore slow',
    ],
    explanation:
      '**Read the chain from `blocked_by`.** The two API sessions are blocked by pid 115, the migration. The migration is blocked by pid 108, a reporting session that read `orders` and then left its transaction open (`idle in transaction`). Until it commits or rolls back, it keeps its `AccessShareLock`.\n\n**Why readers wait.** `ACCESS SHARE` (the readers) does not conflict with `ACCESS SHARE` (pid 108), so without the migration they would run. But they conflict with the `ACCESS EXCLUSIVE` lock the migration has requested, and PostgreSQL grants lock requests in order: a later request does not overtake an earlier, conflicting one that is still waiting. So the catalog-only `ALTER` turns one forgotten transaction into a table-wide stall that lasts as long as that transaction.\n\n**Now.** Cancel the migration (`SELECT pg_cancel_backend(115)`): the queue disappears and the readers proceed at once. Ending pid 108 with `pg_terminate_backend(108)` also clears it, but terminating someone else\'s session needs more care. Retry the migration later.\n\n**Next time.**\n\n- Run every DDL statement with `SET lock_timeout = \'3s\'` (or similar) and retry with backoff. A blocked attempt then fails after a few seconds instead of holding the queue.\n- Set `idle_in_transaction_session_timeout` for application and reporting roles.\n- Before a migration, check `pg_stat_activity` for long-running or idle transactions on the table.',
    productionImplications:
      'This is the most common way a fast migration becomes an outage. The fix is procedural, not technical: a migration tool or wrapper that sets lock_timeout, retries a bounded number of times and alerts if it keeps failing, and session timeouts that stop transactions being left open. Dashboards that show lock waits per table make the chain visible in seconds.',
    misconceptions: [
      {
        claim: 'The readers are blocked by the long transaction.',
        correction: 'Their lock is compatible with the long transaction. They wait behind the migration\'s queued exclusive request.',
      },
      {
        claim: 'A catalog-only ALTER TABLE cannot cause an outage.',
        correction: 'Once it holds the lock it is quick. Waiting for the lock is what blocks everyone behind it.',
      },
    ],
    modelAnswer:
      'The readers are not blocked by the long transaction directly. Pid 108 read the table and left its transaction open, so it still holds an access share lock. The migration needs an access exclusive lock, which conflicts with that, so it waits. The API reads need only access share, which would be compatible with 108, but PostgreSQL queues lock requests and a new request does not jump over an earlier conflicting one, so they wait behind the migration. That is what blocked by 115 shows. The whole table is frozen for as long as 108 stays open, although the alter itself is catalog-only.\n\nRight now I cancel the migration, which removes the queued exclusive request, and the reads go through immediately. Then I find out who owns 108 and end it, and retry the migration.\n\nTo prevent it, every DDL statement gets a lock timeout of a few seconds with a retry loop, so the worst case is a failed attempt, not a stalled table. I also set an idle in transaction session timeout for the application and reporting roles, and the migration job checks for long or idle transactions on the table before it starts.',
    followUps: [
      {
        prompt: 'You set lock_timeout to 3 seconds, and the migration now fails every attempt during business hours. What does that tell you, and what do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Some transaction on the table regularly lasts longer than 3 seconds, or the table is never free of conflicting locks',
          'Find it in pg_stat_activity (xact_start, state, query) at the times of the failed attempts',
          'Fix or shorten the long transactions, or schedule the migration in a quieter window',
          'Do not simply raise lock_timeout to minutes: that reintroduces the stall it was set to prevent',
        ],
        modelAnswer:
          'It tells me the table is rarely free of long transactions, so the timeout is doing its job: it fails the migration instead of freezing traffic. I look at pg stat activity at the times of the failures to find which transactions stay open, usually a report or a job that holds a transaction around slow work, and I fix that. Until then I run the migration in a quieter window with retries. I would not raise the timeout to minutes, because then a blocked attempt stalls the table again.',
      },
    ],
    prerequisites: ['PostgreSQL lock modes', 'Transactions and MVCC'],
    references: [
      { title: 'PostgreSQL documentation: Explicit Locking, Table-Level Locks', url: 'https://www.postgresql.org/docs/17/explicit-locking.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Client Connection Defaults (lock_timeout, idle_in_transaction_session_timeout)', url: 'https://www.postgresql.org/docs/17/runtime-config-client.html', kind: 'official' },
      { title: 'PostgreSQL documentation: System Information Functions (pg_blocking_pids)', url: 'https://www.postgresql.org/docs/17/functions-info.html', kind: 'official' },
    ],
    versions: [{ tech: 'PostgreSQL', range: '9.6+', note: 'pg_blocking_pids and idle_in_transaction_session_timeout exist from 9.6; the exhibit was reproduced on 17.2.' }],
    estimatedSeconds: 480,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims', 'versions'],
      limitations: 'Rubric and explanation checked by an independent model against the PostgreSQL 17 documentation; the exhibit is adapted from a local reproduction, with the changes stated in its caption. No human expert review.',
      fingerprint: '9cda1b3f351b3926',
    },
  },
  {
    id: 'databases-migrations-009',
    tags: ['foreign-key', 'not-valid', 'validate-constraint', 'lock-modes', 'transfer', 'postgresql'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Adding a foreign key to two busy tables',
    prompt:
      'PostgreSQL 17. `order_line.order_id` should reference `orders.id`. Both tables are large and receive inserts and updates all day; reads are even more frequent. A colleague proposes one migration: `ALTER TABLE order_line ADD CONSTRAINT order_line_order_fk FOREIGN KEY (order_id) REFERENCES orders(id)`.\n\nWhat does this statement lock, on which tables, and what will users notice? Propose a safer sequence and say what each step locks.',
    rubric: [
      { id: 'both-tables', text: 'States that adding a foreign key takes SHARE ROW EXCLUSIVE on both the referencing and the referenced table', weight: 3, level: 'must' },
      { id: 'effect', text: 'Concludes that writes to both tables are blocked while it waits and while it validates every existing row, but reads continue', weight: 3, level: 'must' },
      { id: 'not-valid', text: 'Splits it: ADD CONSTRAINT ... NOT VALID (brief lock, enforced for new and updated rows from then on), then VALIDATE CONSTRAINT separately', weight: 3, level: 'must' },
      { id: 'validate-locks', text: 'Says VALIDATE CONSTRAINT holds only SHARE UPDATE EXCLUSIVE on the referencing table (and ROW SHARE on the referenced one), so normal reads and writes continue during the scan', weight: 2, level: 'must' },
      { id: 'timeout', text: 'Still uses lock_timeout and retry on the NOT VALID step, because it must wait for running writers on both tables', weight: 2, level: 'senior' },
      { id: 'orphans', text: 'Checks for and resolves orphan rows before validating, since VALIDATE fails on the first violating row', weight: 1, level: 'senior' },
      { id: 'index', text: 'Considers an index on order_line.order_id (created concurrently), which the constraint does not create but deletes on orders and updates of orders.id need', weight: 1, level: 'senior' },
    ],
    redFlags: [
      'Says the statement only affects order_line',
      'Claims NOT VALID means the constraint is not enforced at all',
      'Assumes PostgreSQL creates an index on the referencing column',
    ],
    explanation:
      '**One statement.** Adding a foreign key takes `SHARE ROW EXCLUSIVE` on **both** tables and then checks every existing `order_line` row. That mode conflicts with `ROW EXCLUSIVE`, which every `INSERT`, `UPDATE` and `DELETE` takes, but not with `ACCESS SHARE`. So reads go on, while writes to both tables stop until the scan finishes, and the statement first has to wait for any running writer, with new writers queueing behind it. A local reproduction showed exactly this: the `ALTER` waited for a transaction that had updated `orders`, a reader of either table completed at once, and an insert into `order_line` waited behind the `ALTER`.\n\n**Safer sequence.**\n\n1. `SET lock_timeout = \'3s\'`; `ALTER TABLE order_line ADD CONSTRAINT order_line_order_fk FOREIGN KEY (order_id) REFERENCES orders(id) NOT VALID`. The lock is the same, but it is held only for a moment because no rows are checked. New and updated rows are checked from now on, so no new orphans can appear. Retry on timeout.\n2. Find and fix existing orphans: `order_line` rows whose `order_id` has no `orders` row. Because step 1 stops new ones, this clean-up is final.\n3. `ALTER TABLE order_line VALIDATE CONSTRAINT order_line_order_fk`. This takes `SHARE UPDATE EXCLUSIVE` on `order_line` and `ROW SHARE` on `orders`, so ordinary reads and writes continue while it scans.\n4. If it does not exist yet, `CREATE INDEX CONCURRENTLY` on `order_line(order_id)`: PostgreSQL does not create it, and without it every delete or key update on `orders` scans `order_line`.\n\nThis is the same pattern as for `NOT NULL` via a check constraint: enforce for new data cheaply, then validate old data under a weaker lock.',
    productionImplications:
      'Foreign keys are often added late, when tables are already large. The two-step form is the default for any constraint on a busy table, and the lock on the referenced table is easy to forget: a migration on a child table can stall writes to the parent, which may be a different team\'s hot path.',
    misconceptions: [
      {
        claim: 'Adding a foreign key only locks the table that declares it.',
        correction: 'The referenced table is locked in SHARE ROW EXCLUSIVE mode too, so its writers wait.',
      },
    ],
    modelAnswer:
      'The single statement takes a share row exclusive lock on both order line and orders, and then checks every existing row. That mode lets reads continue but conflicts with the row exclusive lock that every insert, update and delete takes, so writes to both tables stop for the duration of the scan, and before that the statement waits for any writer that is already running, with new writers queueing behind it.\n\nWith a lock timeout of a few seconds and a retry, I would first add the constraint as not valid. That takes the same lock but only for a moment, because it checks nothing, and from then on new and changed rows are checked, so no new orphans appear. Then I would find the existing orphan rows and fix them. Then I validate the constraint as a separate step. Validation takes share update exclusive on order line and row share on orders, so reads and writes continue while it scans. Finally I make sure there is an index on order line order id, built concurrently, because PostgreSQL does not create one and deletes on orders would otherwise scan order line.',
    followUps: [
      {
        prompt: 'VALIDATE CONSTRAINT fails halfway with a violation. What state is the database in?',
        difficulty: 'intermediate',
        keyPoints: [
          'The constraint still exists as NOT VALID and is still enforced for new and updated rows',
          'Nothing about existing rows has changed; validation is all or nothing',
          'Fix the orphan rows and run VALIDATE CONSTRAINT again',
        ],
        modelAnswer:
          'The constraint stays in place but marked not valid. It is still enforced for new and changed rows, so the protection added in the first step is kept. Validation itself changed nothing, so I fix the orphan rows it reported and run validate again.',
      },
    ],
    prerequisites: ['PostgreSQL lock modes', 'Foreign keys'],
    references: [
      { title: 'PostgreSQL documentation: ALTER TABLE (ADD table_constraint, VALIDATE CONSTRAINT, lock notes)', url: 'https://www.postgresql.org/docs/17/sql-altertable.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Explicit Locking, Table-Level Locks', url: 'https://www.postgresql.org/docs/17/explicit-locking.html', kind: 'official' },
    ],
    versions: [{ tech: 'PostgreSQL', range: '12+', note: 'The lock modes are documented for current versions and were observed on 17.2 (docs/verification/part7/failover-and-fk.md).' }],
    estimatedSeconds: 480,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims', 'versions'],
      limitations: 'Lock modes checked by an independent model against the PostgreSQL 17 ALTER TABLE notes and explicit-locking table, and match the local foreign-key reproduction. No human expert review.',
      fingerprint: 'a144e38b527e5c49',
    },
  },
])
