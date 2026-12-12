import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'databases-online-schema-migration',
    title: 'Online schema migration: lock queues, expand and contract, backfills',
    objectives: [
      { concept: 'online-schema-migration', objective: 'osm-compat' },
      { concept: 'online-schema-migration', objective: 'osm-locks' },
      { concept: 'online-schema-migration', objective: 'osm-steps' },
      { concept: 'online-schema-migration', objective: 'osm-diagnose' },
    ],
    level: 3,
    prerequisites: ['transaction-acid', 'row-locking'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['transaction-acid', 'row-locking'],
      },
      {
        id: 'two-constraints',
        type: 'explanation',
        title: 'Two constraints on every step',
        depths: {
          refresher: [
            '- **Compatibility:** during a rolling deployment the old and the new application version run against the same schema, so every step must work for both. Breaking changes become **expand, migrate, contract**.',
            '- **Locks:** most `ALTER TABLE` forms need `ACCESS EXCLUSIVE` for a moment. While such a statement **waits** for its lock, every later query on the table waits behind it. Use `lock_timeout` and retry.',
            '- **Large data:** backfill in small committed batches, throttled, resumable. Build indexes `CONCURRENTLY`. Add constraints `NOT VALID`, then `VALIDATE`.',
          ].join('\n'),
          foundational: [
            'A migration on a database that serves traffic has to respect two things at once.',
            '',
            '**1. The application versions running during the change.** With rolling deployments, old and new instances run side by side for minutes. If the migration runs before the new code, the old code must work with the new schema; if the deployment is rolled back, the old code must work with whatever the migration left behind. So a breaking change, such as renaming a column, is split:',
            '',
            '- **Expand:** add the new structure next to the old one (a new nullable column, a new table). Old code ignores it.',
            '- **Migrate:** deploy code that writes both and reads the new one, then backfill existing rows.',
            '- **Contract:** when no running version uses the old structure, remove it in a later release.',
            '',
            'Each step is a separate release you can stop after. This is the only lesson that teaches the pattern; system designs and incidents refer back to it.',
            '',
            '**2. The locks each statement needs, and the queue they create.** PostgreSQL has eight table lock modes. Ordinary `SELECT` takes `ACCESS SHARE`; `INSERT`, `UPDATE` and `DELETE` take `ROW EXCLUSIVE`. Most forms of `ALTER TABLE` take `ACCESS EXCLUSIVE`, which conflicts with everything, including reads. Even a change that only edits the catalog, such as adding a nullable column, needs that lock for a moment.',
            '',
            'The moment is not the danger; the wait is. If any transaction holds even `ACCESS SHARE` on the table (a long report, or a session that read the table and is now **idle in transaction**), the `ALTER` must wait. Lock requests are granted in order, and a new request that conflicts with a **waiting** one queues behind it. So from the moment the `ALTER` starts waiting, every new read and write on the table waits too, for as long as the blocking transaction stays open. A millisecond change has become an outage.',
            '',
            'The defence is to fail fast: `SET lock_timeout = \'3s\'` before each DDL statement, and retry with backoff. A blocked attempt then fails after a few seconds and the queue drains. `idle_in_transaction_session_timeout` for application roles removes the most common blocker; it does not end a long query that is still running, which is why `lock_timeout` on the DDL statement is the protection that covers both.',
            '',
            '**3. Statements that touch every row.** Some steps scan or rewrite the whole table. PostgreSQL offers forms that hold weaker locks while they do so:',
            '',
            '- `CREATE INDEX CONCURRENTLY` allows reads and writes during the build. It waits for older transactions to finish, so a long transaction makes it hang (harmlessly for traffic). It cannot run in a transaction block, and a failed build leaves an `INVALID` index to drop.',
            '- A constraint added `NOT VALID` is enforced for new and updated rows at once. Its lock is brief but strong (`ACCESS EXCLUSIVE` for a check constraint, `SHARE ROW EXCLUSIVE` on both tables for a foreign key), so it still needs `lock_timeout`. `VALIDATE CONSTRAINT` then checks old rows under `SHARE UPDATE EXCLUSIVE`, which lets reads and writes continue.',
            '- `SET NOT NULL` normally scans under `ACCESS EXCLUSIVE`. From PostgreSQL 12 it skips the scan if a validated `CHECK (col IS NOT NULL)` constraint proves there are no nulls.',
            '- Backfills run as a separate job in small batches by key range, one commit per batch, throttled on replica lag, and safe to restart.',
            '',
            '**Common misconceptions.** "It is metadata-only, so it is safe": waiting for the lock is what hurts. "The readers are blocked by the long transaction": they are blocked by the migration queued in front of them. "NOT VALID means not enforced": it is enforced for every new and changed row.',
          ].join('\n'),
        },
        simplifications: [
          'Lock modes are given for PostgreSQL. Other databases differ; Oracle DDL, for example, fails at once if the table is busy unless DDL_LOCK_TIMEOUT is set.',
          'Partitioned tables, logical replication and online schema change tools such as pg_repack or gh-ost are not covered.',
        ],
      },
      {
        id: 'lock-queue-table',
        type: 'diagram',
        title: 'A lock queue, as PostgreSQL reported it',
        purpose:
          'Read the blocked_by column from the bottom up: the readers wait for the migration, the migration waits for the open transaction. The readers’ lock is compatible with what the open transaction holds.',
        exhibit: {
          id: 'queue',
          kind: 'table',
          title: 'pg_stat_activity and pg_locks during a queued ALTER TABLE (PostgreSQL 17.2, local reproduction)',
          columns: ['pid', 'session', 'lock mode on orders', 'granted', 'blocked by'],
          rows: [
            ['108', 'transaction that read orders, still open', 'AccessShareLock', 'yes', 'nobody'],
            ['115', 'ALTER TABLE orders ADD COLUMN note text', 'AccessExclusiveLock', 'no', '108'],
            ['122', 'SELECT count(*) FROM orders', 'AccessShareLock', 'no', '115'],
            ['129', 'SELECT count(*) FROM orders WHERE id < 10', 'AccessShareLock', 'no', '115'],
          ],
          caption:
            'Recorded in docs/verification/part7/migration-lock-queue.md. When pid 108 committed, all three completed. With lock_timeout = 2s the ALTER failed after 2 seconds, and a reader that had queued behind it finished about 2 seconds after the ALTER started (whole-second timing).',
        },
        alt: 'A table of four sessions on the orders table. Session 108 holds an AccessShareLock and is blocked by nobody. Session 115, the ALTER TABLE, waits for an AccessExclusiveLock and is blocked by 108. Sessions 122 and 129, two plain SELECTs, wait for AccessShareLock and are blocked by 115, the migration, not by 108.',
      },
      {
        id: 'worked-not-null',
        type: 'worked-example',
        title: 'Worked example: a NOT NULL column on a busy table',
        problem:
          'PostgreSQL 17. The `invoice` table has 200 million rows and constant writes. Add `currency char(3)` that must end up `NOT NULL`. Existing rows take their currency from the customer. The service is deployed with rolling updates.',
        assumptions: [
          'Migrations run before the new version starts, so the old version runs against every intermediate schema.',
          'A few reporting transactions on `invoice` occasionally last minutes.',
        ],
        steps: [
          {
            text: 'Expand: with `SET lock_timeout = \'3s\'`, run `ALTER TABLE invoice ADD COLUMN currency char(3)`, nullable and without a default. Retry with backoff if it times out.',
            why: 'Catalog-only, so the lock is held for milliseconds once granted. The timeout makes sure a long report cannot turn the wait into a queue that blocks every query on `invoice`.',
            code: { language: 'sql', code: "SET lock_timeout = '3s';\nALTER TABLE invoice ADD COLUMN currency char(3);" },
          },
          {
            text: 'Release code that writes `currency` on every insert and update. Old instances still insert `NULL`, which the schema allows.',
            why: 'Once the rollout is complete and no old instance remains, every new row is correct, so the backfill has a fixed amount of work. Start it only then; rows inserted by old instances during the rollout would otherwise be left behind.',
          },
          {
            text: 'Backfill in batches of a few thousand rows by primary key range, one transaction each, only where `currency IS NULL`, pausing when replica lag grows.',
            why: 'Short transactions keep row locks brief and let vacuum keep up; the `IS NULL` filter makes the job safe to restart.',
            code: {
              language: 'sql',
              code: 'UPDATE invoice i SET currency = c.currency\nFROM customer c\nWHERE i.customer_id = c.id AND i.id BETWEEN $1 AND $2 AND i.currency IS NULL;',
            },
            learnerCompletes: true,
          },
          {
            text: 'When no old instances remain and a final `IS NULL` sweep finds nothing: `ADD CONSTRAINT invoice_currency_nn CHECK (currency IS NOT NULL) NOT VALID`, then `VALIDATE CONSTRAINT invoice_currency_nn` (it fails if a NULL remains; sweep again and retry), then `ALTER COLUMN currency SET NOT NULL`, then drop the check. Every statement keeps the lock timeout.',
            why: '`NOT VALID` needs only a brief lock; `VALIDATE` scans under `SHARE UPDATE EXCLUSIVE`, so writes continue; `SET NOT NULL` then uses the validated check instead of scanning under `ACCESS EXCLUSIVE`.',
          },
        ],
        result:
          'Three releases and a background job, none of which blocks traffic for more than a few seconds, each of which can be stopped and left in place. The longest step, the backfill, runs as a job that can be paused.',
        incorrectApproach: {
          approach: 'One migration: `ALTER TABLE invoice ADD COLUMN currency char(3) NOT NULL DEFAULT \'EUR\'`, followed by an `UPDATE` of all rows.',
          whyItFails:
            'The constant default is wrong for most rows, and the single `UPDATE` rewrites 200 million rows in one transaction: hours of row locks, a huge burst of WAL, replica lag and bloat. Without a lock timeout, the `ALTER` can also stall every query on `invoice` while it waits for a long report.',
        },
      },
      {
        id: 'recall-compatible',
        type: 'recall',
        title: 'Recall: what the running version can live with',
        item: { kind: 'question', id: 'databases-migrations-004' },
      },
      {
        id: 'apply-diagnose',
        type: 'application',
        title: 'Application: reading a lock queue',
        item: { kind: 'question', id: 'databases-migrations-008' },
      },
      {
        id: 'transfer-fk',
        type: 'transfer',
        title: 'Transfer: a foreign key between two busy tables',
        item: { kind: 'question', id: 'databases-migrations-009' },
        shift:
          'The change is now a constraint that involves a second table, and the lock it needs is weaker than ACCESS EXCLUSIVE: work out which sessions it blocks.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Every step must work with every application version that runs while it is in place: expand, migrate, contract.',
          'A DDL statement waiting for its lock blocks every later query on the table; set lock_timeout and retry.',
          'Use the forms that hold weak locks while they scan: CONCURRENTLY, NOT VALID then VALIDATE, a validated check before SET NOT NULL.',
          'Backfill in small, throttled, restartable batches, outside application startup.',
          'Diagnose a stall with pg_stat_activity and pg_blocking_pids; cancel the migration first.',
        ],
      },
    ],
    completion: { attempt: ['recall-compatible', 'apply-diagnose', 'transfer-fk'] },
    resources: [{ kind: 'incident', id: 'incident-migration-lock-queue' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '84ef63243940db17',
      limitations:
        "Reviewed earlier (2026-12-11); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
])
