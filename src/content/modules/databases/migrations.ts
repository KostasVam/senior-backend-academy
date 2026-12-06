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
])
