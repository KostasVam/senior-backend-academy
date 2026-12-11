import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-tenant-isolation',
    title: 'Tenant isolation: structural controls and row-level security',
    objectives: [
      { concept: 'authentication-and-authorization', objective: 'aa-tenant-leaks' },
      { concept: 'authentication-and-authorization', objective: 'aa-tenant-controls' },
      { concept: 'authentication-and-authorization', objective: 'aa-tenant-models' },
    ],
    level: 3,
    prerequisites: ['security-principles', 'authentication-and-authorization'],
    minutes: 55,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['security-principles', 'authentication-and-authorization'],
      },
      {
        id: 'tenant-boundary',
        type: 'explanation',
        title: 'Where a tenant boundary leaks, and how to make it structural',
        depths: {
          refresher: [
            '- The **tenant** comes from the **authenticated principal** (a token claim, or a server-side membership check for a selected tenant), never from a header, parameter or body the client controls.',
            '- Leak places: **queries**, **unique constraints**, **cache keys**, **queue messages and job payloads**, **search indexes**, **logs**, **file and object storage**.',
            '- Structural controls: request-scoped tenant context, **scoped repositories**, **tenant-scoped uniqueness**, tenant in every cache key and message, server-enforced search filters, tenant-prefixed object keys, **row-level security as a second layer**, **per-tenant limits** against noisy neighbours.',
            '- Storage models: **shared tables** (cheap, isolation by code and policy), **schema per tenant** (grants and `search_path`), **database per tenant** (strongest, most expensive); hybrids are common.',
            '- PostgreSQL RLS holds only with a **non-owner** request role (or `FORCE ROW LEVEL SECURITY`), no `BYPASSRLS`, tenant set with **`SET LOCAL`** per transaction, and **`WITH CHECK`** for writes.',
            '- Prove it with **negative cross-tenant tests**: act as tenant A, try to reach tenant B, expect refusal and no data.',
          ].join('\n'),
          foundational: [
            'A multi-tenant service keeps many customers\' data in shared infrastructure. **Tenant isolation** means that no request, job or operator view on behalf of tenant A can read or change tenant B\'s data, or exhaust resources B depends on. It is object-level authorization applied everywhere data lives, not only in the main database query.',
            '',
            '**Where the tenant comes from.** The OWASP Multi-Tenant Security cheat sheet says to treat client-supplied tenant identifiers as selectors only, verified on the server. Middleware resolves the user from the validated token, checks membership in the selected tenant, and stores the tenant in a request-scoped context that every layer reads. Nothing downstream accepts a tenant id from input.',
            '',
            '**Where the boundary leaks.**',
            '',
            '- **Queries**: one `findById(id)` without the tenant reads anyone\'s row, and ids leak through URLs, logs and exports. Control: repositories whose every method takes the tenant from the context.',
            '- **Unique constraints**: a global `UNIQUE (email)` tells tenant A that B has that value, and lets A block B. PostgreSQL documents that unique and foreign-key checks bypass row security. Control: `UNIQUE (tenant_id, email)`.',
            '- **Caches**: a key such as `dashboard:2026-12` is shared by every tenant. Control: tenant in every key whose value varies by tenant; OWASP adds that key separation does not replace authorization before reading.',
            '- **Queues and jobs**: OWASP states that a shared queue or topic is not itself an isolation boundary. Control: the producer puts the tenant (and acting user) into the message from its verified context, and the consumer re-establishes the tenant context and re-authorizes before doing work.',
            '- **Search indexes**: a tenant filter added by the client is a client control. Control: the server always adds the filter, or uses per-tenant indexes or aliases.',
            '- **Logs**: tenant fields copied from headers, full request bodies, administrators of one tenant seeing platform-wide logs. Control: tenant from the verified context, minimal data, access scoped per tenant.',
            '- **File and object storage**: OWASP notes that object names or prefixes alone are not authorization boundaries. Control: tenant-aware keys, signed URLs issued only after authorization, for one object and a short time.',
            '',
            '**Noisy neighbours.** Isolation also covers capacity. OWASP recommends tenant identity as a rate-limit dimension and tenant-aware limits on concurrency, queues and connections, because HTTP rate limits do not constrain every shared resource.',
            '',
            '**Storage models.** OWASP lists separate databases (strongest credential and network boundary, highest operating cost), separate schemas (depend on grants, role separation and `search_path`), shared tables with row-level security (depend on policy coverage, constrained roles and negative tests) and hybrids. Many products put small tenants in shared tables and large or regulated tenants in their own database. Whatever the model, caches, queues, search and files still need their own controls.',
            '',
            '**Row-level security as a second layer.** In PostgreSQL, a policy such as `USING (tenant_id = current_setting(\'app.tenant_id\', true))` filters every query. The PostgreSQL 17 documentation states that superusers and roles with `BYPASSRLS` always bypass row security, and that table owners normally do too unless the table has `FORCE ROW LEVEL SECURITY`; with RLS enabled and no policy, nothing is visible. The setting must be set per transaction with `SET LOCAL` when connections are pooled, otherwise it stays on the connection for the next request. The worked example shows the owner bypass, FORCE, fail-closed with no tenant, SET versus SET LOCAL on a reused session, WITH CHECK and the unique-constraint channel. The BYPASSRLS and no-policy behaviours are taken from the documentation and were not executed.',
            '',
            '**What this RLS does not stop.** The setting is not secret: any SQL the request role runs can change it (in the experiment the request role set it itself, with no extra privilege). RLS keyed on a session setting therefore protects against missing filters, not against SQL injection or compromised application code, which can set another tenant. Combine it with parameterised queries and least-privilege roles; for a stronger boundary, use per-tenant roles or a separate schema or database.',
            '',
            '**Negative tests.** The OWASP Authorization cheat sheet asks for unit and integration tests of authorization logic, including that access is denied by default. For tenants this means: seed two tenants, act as A, and attempt to read, update, list, search, export and download B\'s objects, through the same role, connection path and pooling mode as production.',
            '',
            '**Common misconceptions.** "UUIDs cannot be guessed, so a missing tenant check is harmless": ids leak, and unguessability is not authorization. "We enabled RLS, so we are covered": not if the application connects as the owner, not against injected SQL that sets another tenant, and RLS covers neither caches, queues, search nor files. "Parameterised queries keep tenants apart": they prevent injection, not cross-tenant reads.',
          ].join('\n'),
        },
        simplifications: [
          'Search engines and object stores are described by the control they need, not by product-specific features.',
          'Per-tenant encryption keys, data residency and tenant deletion are mentioned only in passing.',
          'Only PostgreSQL row-level security is shown; other databases offer different mechanisms.',
        ],
      },
      {
        id: 'leak-table',
        type: 'diagram',
        title: 'Leak places, structural controls and the test that proves each',
        purpose:
          'Notice that every control removes the choice from the individual developer: the tenant is part of the key, the type signature or the policy, and each has a negative test that would fail if it were missing.',
        exhibit: {
          id: 'leak-controls',
          kind: 'table',
          title: 'Tenant boundary: where it leaks and what holds it',
          columns: ['Place', 'How it leaks', 'Structural control', 'Negative test (acting as tenant A)'],
          rows: [
            ['Query', 'findById(id) with no tenant', 'Repository methods require the tenant context; RLS underneath', 'Request B\'s invoice id: expect 404 and no data'],
            ['Unique constraint', 'Global UNIQUE reveals and blocks B\'s values', 'UNIQUE (tenant_id, value)', 'Create a value B already uses: expect success, no error naming B'],
            ['Cache', 'Key without tenant, e.g. dashboard:{month}', 'Tenant in every tenant-scoped key; authorize before serving', 'Load the dashboard after B: expect only A\'s figures'],
            ['Queue or job', 'Payload of ids, worker with broad access', 'Tenant and user set by producer from verified context; worker re-authorizes', 'Enqueue an export with B\'s ids: expect the job to refuse'],
            ['Search index', 'Tenant filter added by the client', 'Server-side mandatory filter or per-tenant index or alias', 'Search for a term only B uses: expect no hits'],
            ['Logs', 'Tenant field from a header; full bodies', 'Tenant from context; minimal fields; per-tenant access', 'Send a forged tenant header: expect the event under A'],
            ['Object storage', 'Guessable keys, long-lived signed URLs', 'Tenant-prefixed keys; short URLs issued after authorization', 'Ask for B\'s file: expect refusal, no URL'],
            ['Shared capacity', 'One tenant\'s bulk job starves others', 'Per-tenant limits on rate, concurrency and queue share', 'Flood as A: expect 429 for A while B stays within its latency target'],
          ],
          caption: 'Run the tests through the real API, database role and connection pool.',
        },
        alt: 'A table with eight rows. Queries leak through lookups by id without a tenant and are controlled by repositories that require the tenant, with row-level security underneath. Global unique constraints reveal and block another tenant\'s values and become unique per tenant. Cache keys without a tenant are fixed by adding the tenant and authorizing before serving. Queue payloads of bare ids handled by a broad worker are fixed by putting the verified tenant in the message and re-authorizing. Client-side search filters become server-side filters or per-tenant indexes. Logs take the tenant from the verified context. Object storage uses tenant-prefixed keys and short signed URLs. Shared capacity gets per-tenant limits. Each row names a negative test made as tenant A against tenant B.',
      },
      {
        id: 'worked-rls',
        type: 'worked-example',
        title: 'Worked example: row-level security that holds against a forgotten filter',
        problem:
          'An invoicing service keeps all tenants in one `invoices` table and wants PostgreSQL row-level security as a second layer behind its tenant-scoped repositories. Make the policy hold for the application\'s real role and pooled connections, so that a query that forgot its tenant filter still returns only the current tenant\'s rows, and show what each mistake looks like.',
        assumptions: [
          'PostgreSQL 17.2 in a throwaway Docker container (image postgres:17), synthetic data for tenants acme and globex; script and full output in docs/verification/part7/tenant-rls.md.',
          'Role `app_owner` owns the tables (as a migration role would); role `app_user` is the role requests use. Neither is superuser or BYPASSRLS.',
          'The application sets the tenant from its verified request context, never from client input.',
        ],
        steps: [
          {
            text: 'Create the table with tenant-scoped uniqueness, enable RLS, and add a policy with both `USING` and `WITH CHECK` that compares the row\'s tenant with a transaction setting.',
            why: '`USING` filters the rows a command can see; `WITH CHECK` constrains the rows it may write. `current_setting(..., true)` returns NULL instead of failing when the setting was never set in the session, and an empty string after it was set and reset (both observed); neither equals a real tenant id, so a query with no tenant sees no rows, as long as no row has an empty tenant id (next steps).',
            code: {
              language: 'sql',
              code: "CREATE TABLE invoices (\n  id        int PRIMARY KEY,\n  tenant_id text NOT NULL,\n  number    text NOT NULL,\n  amount    numeric(12,2) NOT NULL,\n  UNIQUE (tenant_id, number)\n);\nALTER TABLE invoices ENABLE ROW LEVEL SECURITY;\nCREATE POLICY tenant_isolation ON invoices\n  USING      (tenant_id = current_setting('app.tenant_id', true))\n  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));\nGRANT SELECT, INSERT, UPDATE, DELETE ON invoices TO app_user;",
            },
          },
          {
            text: 'Query as the table owner with `app.tenant_id = acme`, before forcing RLS.',
            why: 'The PostgreSQL documentation says table owners normally bypass row security. If the application connected as the owner, the "safety net" would filter nothing.',
            state: 'Observed: the owner saw all 4 rows, acme INV-1, acme INV-2, globex INV-1, globex INV-9. The superuser also saw 4.',
          },
          {
            text: 'Run `ALTER TABLE invoices FORCE ROW LEVEL SECURITY` and repeat; then query as `app_user` with no tenant set.',
            why: 'FORCE subjects the owner to the policies too, which protects against an accidental owner connection. The request role with no tenant must see nothing: the policy fails closed.',
            state: "Observed: the owner now saw only acme INV-1 and INV-2. app_user with no tenant: 0 rows (the setting read '' after an earlier reset in the session; NULL in a fresh session, read separately; by the comparison, NULL matches no row).",
          },
          {
            text: 'Check the empty-string case: a table `notes` with the same policy contains a row whose `tenant_id` is the empty string. Query it as `app_user` after the tenant was set and reset.',
            why: '`NOT NULL` does not forbid an empty string, and after a reset the setting is the empty string, so the policy matches exactly that row.',
            code: {
              language: 'sql',
              code: "ALTER POLICY t ON notes USING (tenant_id = nullif(current_setting('app.tenant_id', true), ''));\nALTER TABLE notes ADD CONSTRAINT tenant_not_empty CHECK (tenant_id <> '');",
            },
            state: 'Observed: before the fix, app_user with the setting reset saw the row "row with an empty tenant". After the fix (the empty-tenant row deleted first), inserting an empty tenant failed with `violates check constraint "tenant_not_empty"`, the no-tenant session saw 0 rows, and with SET LOCAL acme it saw only "acme note".',
          },
          {
            text: 'A pooled connection serves request A (acme) and then request B (globex). Request A used a session-level `SET app.tenant_id = \'acme\'`; request B forgot to set the tenant. How must request A set the tenant so that request B sees nothing?',
            why: 'Pools reuse sessions. A session-level setting outlives the request that made it; a transaction-level setting ends at COMMIT or ROLLBACK.',
            learnerCompletes: true,
            state:
              'Answer: set it inside the request\'s transaction with `SET LOCAL`:\n\n```sql\nBEGIN;\nSET LOCAL app.tenant_id = \'acme\';\nSELECT tenant_id, number FROM invoices ORDER BY id;   -- acme INV-1, acme INV-2\nCOMMIT;\nSELECT count(*) FROM invoices;                        -- 0: the setting ended with the transaction\n```\n\nObserved: with session-level SET, request B read acme INV-1 and INV-2 with the setting still "acme". With SET LOCAL inside the transaction, the count after COMMIT was 0. SET LOCAL outside a transaction only printed "WARNING: SET LOCAL can only be used in transaction blocks" and had no effect.',
          },
          {
            text: 'As `app_user` with tenant acme, try to insert a globex row, to move an acme row to globex, and to update a globex row by id.',
            why: 'Reads are not the only boundary: a write that creates or moves data into another tenant is a cross-tenant change.',
            state: 'Observed: both the insert and the move failed with the error `new row violates row-level security policy for table "invoices"`. The update of the globex row reported UPDATE 0, because the row is invisible.',
          },
          {
            text: 'Compare a global unique key with a tenant-scoped one: globex has customer pat@example.test; acme, which sees zero customer rows, inserts the same e-mail.',
            why: 'Unique checks bypass row security, so a global constraint answers "does any tenant have this value?" to every tenant.',
            state: 'Observed: with UNIQUE (email) the insert failed with "duplicate key value violates unique constraint" although acme saw no rows; with UNIQUE (tenant_id, email) it succeeded.',
          },
          {
            text: 'Turn the conditions into deployment checks: the request role is neither superuser nor BYPASSRLS (`pg_roles`), every tenant table has `relrowsecurity` and `relforcerowsecurity` set (`pg_class`) and a policy (`pg_policies`).',
            why: 'These are the properties RLS depends on: the experiment showed the owner and FORCE cases; the BYPASSRLS rule is from the PostgreSQL documentation. Checking the deployed database, not the migration files, catches a role change or a new table without a policy.',
            state: 'Observed: app_owner and app_user both f/f for rolsuper/rolbypassrls; all three tables t/t; each table had one ALL policy with USING and WITH CHECK.',
          },
        ],
        result:
          'With a non-owner request role, FORCE ROW LEVEL SECURITY, the tenant set by SET LOCAL in each transaction, USING and WITH CHECK policies and tenant-scoped unique keys, every cross-tenant read and write in the experiment was refused or had no effect (the cross-tenant UPDATE matched 0 rows; DELETE was not tested), and a missing tenant returned no rows once empty tenant ids were excluded. This holds against a forgotten filter; SQL running as the request role can still set another tenant, so injection and compromised code need other controls.',
        incorrectApproach: {
          approach: 'Enable RLS on every table, keep the application connecting as the role that owns the tables, and run `SET app.tenant_id = ...` once at the start of each request on pooled connections.',
          whyItFails:
            'Both halves fail silently. The owner bypasses RLS unless the table is forced: in the experiment the owner saw all four rows of both tenants. And a session-level SET stays on the pooled connection: the next request that forgot to set its tenant read the previous tenant\'s invoices. Nothing errors, so only negative tests through the real role and pool reveal it.',
        },
      },
      {
        id: 'recall-models',
        type: 'recall',
        title: 'Recall: storage models and what RLS needs',
        item: { kind: 'question', id: 'security-identity-015' },
      },
      {
        id: 'apply-review',
        type: 'application',
        title: 'Application: review a multi-tenant design',
        item: { kind: 'question', id: 'security-identity-013' },
      },
      {
        id: 'transfer-scheduler',
        type: 'transfer',
        title: 'Transfer: tenants in a shared job scheduler',
        item: { kind: 'design', id: 'design-job-scheduler' },
        shift:
          'The shared resource is no longer a table but a scheduler and worker fleet that call tenant-configured targets, where isolation means scoped jobs, registered targets and per-tenant quotas and bulkheads.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'The tenant comes from the authenticated principal and a server-side membership check, never from client input.',
          'Boundaries leak in queries, unique constraints, cache keys, queue messages and job payloads, search indexes, logs and object storage.',
          'Make the tenant structural: request context, scoped repositories, tenant in every key and message, tenant-scoped uniqueness, per-tenant limits.',
          'Row-level security is a second layer: it holds against forgotten filters only with a non-owner role or FORCE, no BYPASSRLS, SET LOCAL per transaction, WITH CHECK and no empty tenant ids, and it does not stop injected SQL from setting another tenant.',
          'Choose shared tables, schemas or databases per data class and tenant size; hybrids are common.',
          'Negative cross-tenant tests through the real role and pool are the proof.',
        ],
      },
    ],
    completion: { attempt: ['recall-models', 'apply-review', 'transfer-scheduler'] },
    resources: [
      { kind: 'primer', id: 'security/identity-access' },
      { kind: 'question', id: 'distsys-scaling-006' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations: 'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review. RLS reproduced on PostgreSQL 17.2; BYPASSRLS and no-policy deny not executed.',
      fingerprint: 'a39514b4c8f7c0a9',
    },
  },
])
