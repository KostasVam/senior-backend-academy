# Part 7.0 experiment: PostgreSQL row-level security for tenant isolation

Date: 2026-12-11 (re-run the same day with step 11 added after the security review; steps 0-10 produced the same lines; only the position of the step 6 warning, which psql writes to standard error, moved by one line). Gap: `GAP-SEC-TENANT-ISOLATION`. Kind of evidence: **Executed**. Used by the lesson `security-tenant-isolation` (worked example `worked-rls`) and by questions `security-identity-013`, `security-identity-015` and `security-identity-017`.

## Environment

| Item | Value |
| --- | --- |
| Image | `postgres:17` (`postgres@sha256:888402a8cd6075c5dc83a31f58287f13306c318eaad016661ed12e076f3e6341`) |
| Server | `PostgreSQL 17.2 (Debian 17.2-1.pgdg120+1) on x86_64-pc-linux-gnu` |
| Host | Windows 11, Docker 27.4.1 |
| Container | throwaway, named `academy-rls`, started with `POSTGRES_HOST_AUTH_METHOD=trust` (no password, local only), removed after the run |
| Data | synthetic: two tenants `acme` and `globex`, four invoices, one customer e-mail on `example.test` |
| Script | `docs/verification/part7/tenant-rls.sql` |

## Commands

```
docker run -d --name academy-rls -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17
docker cp tenant-rls.sql academy-rls:/tmp/tenant-rls.sql
docker exec academy-rls psql -U postgres -X -e -v ON_ERROR_STOP=0 -f /tmp/tenant-rls.sql
docker exec academy-rls psql -U postgres -X -c "SELECT quote_nullable(current_setting('app.tenant_id', true)) AS fresh_session_setting"
docker rm -f academy-rls
```

The script runs as the superuser and switches identity with `SET ROLE`: `app_owner` owns the tables (as a migration role would), `app_user` is the role a request would use. Errors at steps 8, 9 and 11 are expected and are part of the result.

## What the output shows

1. With RLS enabled but not forced, the **table owner sees every tenant's rows** although `app.tenant_id` is `acme` (step 1). The superuser sees all rows as well (step 2).
2. After `ALTER TABLE ... FORCE ROW LEVEL SECURITY` the owner is filtered too (step 3).
3. The request role sees **no rows when no tenant is set** (step 4): `current_setting('app.tenant_id', true)` returned `''` here, because this session had set and reset the variable earlier; in a fresh session it returns `NULL` (last command). Neither equals a tenant id, so the policy fails closed in both cases.
4. `SET LOCAL` inside a transaction scopes the tenant to that transaction; after `COMMIT` the request role sees nothing again (step 5). `SET LOCAL` outside a transaction block only produces a warning and has no lasting effect (step 6).
5. A session-level `SET` survives on the connection: a later "request" on the same connection that forgot to set its tenant **still sees acme's rows** (step 7). This is what happens with a pooled connection.
6. `WITH CHECK` rejects an insert of a row for another tenant and an update that moves a row to another tenant (`new row violates row-level security policy`). An update aimed at another tenant's row id changes nothing (`UPDATE 0`), because the row is invisible (step 8).
7. Unique constraints bypass RLS: with a **global** unique key on `email`, tenant acme, which sees zero rows, gets `duplicate key value violates unique constraint` when inserting an e-mail that globex has, which reveals globex's customer. With `UNIQUE (tenant_id, email)` the insert succeeds (step 9).
8. `pg_roles`, `pg_class` and `pg_policies` give the deployment checks: neither role is superuser or `BYPASSRLS`, all three tables have RLS enabled and forced, and each has a policy with `USING` and `WITH CHECK` (step 10).
9. After a `RESET`, the setting reads as an empty string, and a row whose `tenant_id` is `''` is **visible to a session with no tenant set** (step 11). Comparing with `nullif(current_setting('app.tenant_id', true), '')` and adding `CHECK (tenant_id <> '')` removes that case: the empty-tenant insert fails with the check constraint, the no-tenant session sees 0 rows, and `SET LOCAL app.tenant_id = 'acme'` still sees acme's note.
10. The request role sets `app.tenant_id` itself in steps 5, 7 and 11: no privilege is needed to change the variable. A policy keyed on this setting therefore protects against a query that forgot its tenant filter, not against SQL injection or compromised application code running as the request role, which can set another tenant.

## Observed output (verbatim)

```
== 0. Roles: an owner that runs migrations, and a request role for the application
CREATE ROLE app_owner NOLOGIN;
CREATE ROLE
CREATE ROLE app_user NOLOGIN;
CREATE ROLE
GRANT USAGE, CREATE ON SCHEMA public TO app_owner;
GRANT
GRANT USAGE ON SCHEMA public TO app_user;
GRANT
SET ROLE app_owner;
SET
CREATE TABLE invoices (
  id        int PRIMARY KEY,
  tenant_id text NOT NULL,
  number    text NOT NULL,
  amount    numeric(12,2) NOT NULL,
  UNIQUE (tenant_id, number)          -- tenant-scoped uniqueness
);
CREATE TABLE
INSERT INTO invoices VALUES
  (1, 'acme',   'INV-1', 100.00),
  (2, 'acme',   'INV-2', 250.00),
  (3, 'globex', 'INV-1',  75.00),
  (4, 'globex', 'INV-9', 990.00);
INSERT 0 4
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE
CREATE POLICY tenant_isolation ON invoices
  USING      (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
CREATE POLICY
GRANT SELECT, INSERT, UPDATE, DELETE ON invoices TO app_user;
GRANT
RESET ROLE;
RESET
== 1. The table owner bypasses RLS while FORCE is off
SET ROLE app_owner;
SET
SET app.tenant_id = 'acme';
SET
SELECT tenant_id, number FROM invoices ORDER BY id;
 tenant_id | number 
-----------+--------
 acme      | INV-1
 acme      | INV-2
 globex    | INV-1
 globex    | INV-9
(4 rows)

RESET app.tenant_id;
RESET
RESET ROLE;
RESET
== 2. The superuser always bypasses RLS
SELECT current_user, count(*) AS visible_rows FROM invoices;
 current_user | visible_rows 
--------------+--------------
 postgres     |            4
(1 row)

== 3. FORCE ROW LEVEL SECURITY makes the owner subject to the policy
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE
SET ROLE app_owner;
SET
SET app.tenant_id = 'acme';
SET
SELECT tenant_id, number FROM invoices ORDER BY id;
 tenant_id | number 
-----------+--------
 acme      | INV-1
 acme      | INV-2
(2 rows)

RESET app.tenant_id;
RESET
RESET ROLE;
RESET
== 4. Request role with no tenant set: fails closed (no rows)
SET ROLE app_user;
SET
SELECT quote_nullable(current_setting('app.tenant_id', true)) AS tenant_setting, count(*) AS visible_rows FROM invoices;
 tenant_setting | visible_rows 
----------------+--------------
 ''             |            0
(1 row)

== 5. Per transaction with SET LOCAL: the setting ends with the transaction
BEGIN;
BEGIN
SET LOCAL app.tenant_id = 'acme';
SET
SELECT tenant_id, number FROM invoices ORDER BY id;
 tenant_id | number 
-----------+--------
 acme      | INV-1
 acme      | INV-2
(2 rows)

COMMIT;
COMMIT
SELECT quote_nullable(current_setting('app.tenant_id', true)) AS tenant_setting_after_commit, count(*) AS visible_rows FROM invoices;
 tenant_setting_after_commit | visible_rows 
-----------------------------+--------------
 ''                          |            0
(1 row)

== 6. SET LOCAL outside a transaction block has no lasting effect
SET LOCAL app.tenant_id = 'acme';
SET
psql:/tmp/tenant-rls.sql:62: WARNING:  SET LOCAL can only be used in transaction blocks
SELECT count(*) AS visible_rows FROM invoices;
 visible_rows 
--------------
            0
(1 row)

== 7. Pooled connection with a session-level SET: the next request inherits the tenant
SET app.tenant_id = 'acme';
SET
SELECT tenant_id, number FROM invoices ORDER BY id;
 tenant_id | number 
-----------+--------
 acme      | INV-1
 acme      | INV-2
(2 rows)

SELECT current_setting('app.tenant_id', true) AS tenant_seen_by_request_b, tenant_id, number FROM invoices ORDER BY id;
 tenant_seen_by_request_b | tenant_id | number 
--------------------------+-----------+--------
 acme                     | acme      | INV-1
 acme                     | acme      | INV-2
(2 rows)

RESET app.tenant_id;
RESET
== 8. WITH CHECK: writes into another tenant are refused (errors expected)
BEGIN;
BEGIN
SET LOCAL app.tenant_id = 'acme';
SET
INSERT INTO invoices VALUES (5, 'globex', 'INV-5', 1.00);
ROLLBACK;
psql:/tmp/tenant-rls.sql:75: ERROR:  new row violates row-level security policy for table "invoices"
ROLLBACK
BEGIN;
BEGIN
SET LOCAL app.tenant_id = 'acme';
SET
UPDATE invoices SET tenant_id = 'globex' WHERE id = 1;
psql:/tmp/tenant-rls.sql:79: ERROR:  new row violates row-level security policy for table "invoices"
ROLLBACK;
ROLLBACK
BEGIN;
BEGIN
SET LOCAL app.tenant_id = 'acme';
SET
UPDATE invoices SET amount = 0 WHERE id = 3;
UPDATE 0
ROLLBACK;
ROLLBACK
RESET ROLE;
RESET
== 9. Uniqueness constraints bypass RLS: a global unique key leaks existence across tenants
SET ROLE app_owner;
SET
CREATE TABLE customers_global_unique (
  tenant_id text NOT NULL,
  email     text NOT NULL UNIQUE
);
CREATE TABLE
CREATE TABLE customers_tenant_unique (
  tenant_id text NOT NULL,
  email     text NOT NULL,
  UNIQUE (tenant_id, email)
);
CREATE TABLE
INSERT INTO customers_global_unique VALUES ('globex', 'pat@example.test');
INSERT 0 1
INSERT INTO customers_tenant_unique VALUES ('globex', 'pat@example.test');
INSERT 0 1
ALTER TABLE customers_global_unique ENABLE ROW LEVEL SECURITY;
ALTER TABLE
ALTER TABLE customers_global_unique FORCE ROW LEVEL SECURITY;
ALTER TABLE
ALTER TABLE customers_tenant_unique ENABLE ROW LEVEL SECURITY;
ALTER TABLE
ALTER TABLE customers_tenant_unique FORCE ROW LEVEL SECURITY;
ALTER TABLE
CREATE POLICY t ON customers_global_unique
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
CREATE POLICY
CREATE POLICY t ON customers_tenant_unique
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
CREATE POLICY
GRANT SELECT, INSERT ON customers_global_unique, customers_tenant_unique TO app_user;
GRANT
RESET ROLE;
RESET
SET ROLE app_user;
SET
BEGIN;
BEGIN
SET LOCAL app.tenant_id = 'acme';
SET
SELECT count(*) AS acme_sees FROM customers_global_unique;
 acme_sees 
-----------
         0
(1 row)

INSERT INTO customers_global_unique VALUES ('acme', 'pat@example.test');
psql:/tmp/tenant-rls.sql:116: ERROR:  duplicate key value violates unique constraint "customers_global_unique_email_key"
ROLLBACK;
ROLLBACK
BEGIN;
BEGIN
SET LOCAL app.tenant_id = 'acme';
SET
INSERT INTO customers_tenant_unique VALUES ('acme', 'pat@example.test');
INSERT 0 1
SELECT tenant_id, email FROM customers_tenant_unique;
 tenant_id |      email       
-----------+------------------
 acme      | pat@example.test
(1 row)

COMMIT;
COMMIT
RESET ROLE;
RESET
== 10. Deployment checks: request role attributes and RLS coverage
SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('app_owner', 'app_user') ORDER BY rolname;
  rolname  | rolsuper | rolbypassrls 
-----------+----------+--------------
 app_owner | f        | f
 app_user  | f        | f
(2 rows)

SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
 WHERE relname IN ('invoices', 'customers_global_unique', 'customers_tenant_unique') ORDER BY relname;
         relname         | relrowsecurity | relforcerowsecurity 
-------------------------+----------------+---------------------
 customers_global_unique | t              | t
 customers_tenant_unique | t              | t
 invoices                | t              | t
(3 rows)

SELECT tablename, policyname, cmd, qual, with_check FROM pg_policies ORDER BY tablename;
        tablename        |    policyname    | cmd |                            qual                            |                         with_check                         
-------------------------+------------------+-----+------------------------------------------------------------+------------------------------------------------------------
 customers_global_unique | t                | ALL | (tenant_id = current_setting('app.tenant_id'::text, true)) | (tenant_id = current_setting('app.tenant_id'::text, true))
 customers_tenant_unique | t                | ALL | (tenant_id = current_setting('app.tenant_id'::text, true)) | (tenant_id = current_setting('app.tenant_id'::text, true))
 invoices                | tenant_isolation | ALL | (tenant_id = current_setting('app.tenant_id'::text, true)) | (tenant_id = current_setting('app.tenant_id'::text, true))
(3 rows)

== 11. Empty-string tenant: after a RESET the setting reads as an empty string, which matches a row with tenant_id = empty
CREATE TABLE notes (tenant_id text NOT NULL, body text NOT NULL);
CREATE TABLE
ALTER TABLE notes OWNER TO app_owner;
ALTER TABLE
INSERT INTO notes VALUES ('', 'row with an empty tenant'), ('acme', 'acme note');
INSERT 0 2
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE
ALTER TABLE notes FORCE ROW LEVEL SECURITY;
ALTER TABLE
CREATE POLICY t ON notes USING (tenant_id = current_setting('app.tenant_id', true));
CREATE POLICY
GRANT SELECT, INSERT ON notes TO app_user;
GRANT
SET ROLE app_user;
SET
SET app.tenant_id = 'acme';
SET
RESET app.tenant_id;
RESET
SELECT quote_nullable(current_setting('app.tenant_id', true)) AS tenant_setting, body FROM notes;
 tenant_setting |           body           
----------------+--------------------------
 ''             | row with an empty tenant
(1 row)

RESET ROLE;
RESET
-- fix: treat an empty setting as missing, and forbid empty tenant ids
ALTER POLICY t ON notes USING (tenant_id = nullif(current_setting('app.tenant_id', true), ''));
ALTER POLICY
DELETE FROM notes WHERE tenant_id = '';
DELETE 1
ALTER TABLE notes ADD CONSTRAINT tenant_not_empty CHECK (tenant_id <> '');
ALTER TABLE
INSERT INTO notes VALUES ('', 'another empty tenant');
psql:/tmp/tenant-rls.sql:148: ERROR:  new row for relation "notes" violates check constraint "tenant_not_empty"
DETAIL:  Failing row contains (, another empty tenant).
SET ROLE app_user;
SET
SELECT quote_nullable(current_setting('app.tenant_id', true)) AS tenant_setting, count(*) AS visible_rows FROM notes;
 tenant_setting | visible_rows 
----------------+--------------
 ''             |            0
(1 row)

BEGIN;
BEGIN
SET LOCAL app.tenant_id = 'acme';
SET
SELECT body FROM notes;
   body    
-----------
 acme note
(1 row)

COMMIT;
COMMIT
RESET ROLE;
RESET
```

Fresh session (separate `psql` invocation):

```
 fresh_session_setting 
-----------------------
 NULL
(1 row)
```

## Sources checked

- PostgreSQL 17 documentation, 5.9 Row Security Policies: default deny without a policy; superusers and `BYPASSRLS` roles always bypass; table owners bypass unless `FORCE ROW LEVEL SECURITY`; a policy with only `USING` implicitly uses it as `WITH CHECK`; referential integrity checks such as unique constraints bypass row security and can be covert channels. https://www.postgresql.org/docs/17/ddl-rowsecurity.html
- OWASP Multi-Tenant Security Cheat Sheet: set tenant context per transaction with `SET LOCAL` or `set_config(..., true)` when connections are pooled, `FORCE ROW LEVEL SECURITY`, never serve requests through a superuser or `BYPASSRLS` role, test through the same role and pooling mode. https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html

## Not verified

- Behaviour behind an external pooler (PgBouncer in transaction mode) or an application pool was not run; steps 5 to 7 reproduce the effect by reusing one `psql` session.
- No role with `BYPASSRLS` was created, so "BYPASSRLS roles always bypass RLS" is taken from the PostgreSQL documentation and was not executed.
- Every table with RLS enabled also had a policy, so "RLS enabled with no policy means default deny" is taken from the documentation and was not executed.
- In the fresh session the setting was read as `postgres`; the row count for a fresh `app_user` session was not observed (by the comparison, `NULL` matches no row).
- The effect of `nullif` alone, with an empty-tenant row still present, was not isolated: the empty-tenant row was deleted before the re-check in step 11, and the `CHECK` constraint then keeps such rows out on its own.
- The request role set the variable under `SET ROLE` from a superuser session, not through a login as `app_user`.
- `DELETE` across tenants was not tested; the cross-tenant `UPDATE` matched 0 rows rather than raising an error.
- Performance of policies on large tables, and `set_config(..., true)` as an alternative to `SET LOCAL`, were not measured.
