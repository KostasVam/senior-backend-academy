-- Part 7.0 experiment: PostgreSQL row-level security for tenant isolation.
-- Synthetic data only. Run as the superuser of a throwaway container:
--   psql -U postgres -X -e -v ON_ERROR_STOP=0 -f tenant-rls.sql
-- Errors are expected at the marked steps and are part of the observed output.

\echo '== 0. Roles: an owner that runs migrations, and a request role for the application'
CREATE ROLE app_owner NOLOGIN;
CREATE ROLE app_user NOLOGIN;
GRANT USAGE, CREATE ON SCHEMA public TO app_owner;
GRANT USAGE ON SCHEMA public TO app_user;

SET ROLE app_owner;
CREATE TABLE invoices (
  id        int PRIMARY KEY,
  tenant_id text NOT NULL,
  number    text NOT NULL,
  amount    numeric(12,2) NOT NULL,
  UNIQUE (tenant_id, number)          -- tenant-scoped uniqueness
);
INSERT INTO invoices VALUES
  (1, 'acme',   'INV-1', 100.00),
  (2, 'acme',   'INV-2', 250.00),
  (3, 'globex', 'INV-1',  75.00),
  (4, 'globex', 'INV-9', 990.00);
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoices
  USING      (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
GRANT SELECT, INSERT, UPDATE, DELETE ON invoices TO app_user;
RESET ROLE;

\echo '== 1. The table owner bypasses RLS while FORCE is off'
SET ROLE app_owner;
SET app.tenant_id = 'acme';
SELECT tenant_id, number FROM invoices ORDER BY id;
RESET app.tenant_id;
RESET ROLE;

\echo '== 2. The superuser always bypasses RLS'
SELECT current_user, count(*) AS visible_rows FROM invoices;

\echo '== 3. FORCE ROW LEVEL SECURITY makes the owner subject to the policy'
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
SET ROLE app_owner;
SET app.tenant_id = 'acme';
SELECT tenant_id, number FROM invoices ORDER BY id;
RESET app.tenant_id;
RESET ROLE;

\echo '== 4. Request role with no tenant set: fails closed (no rows)'
SET ROLE app_user;
SELECT quote_nullable(current_setting('app.tenant_id', true)) AS tenant_setting, count(*) AS visible_rows FROM invoices;

\echo '== 5. Per transaction with SET LOCAL: the setting ends with the transaction'
BEGIN;
SET LOCAL app.tenant_id = 'acme';
SELECT tenant_id, number FROM invoices ORDER BY id;
COMMIT;
SELECT quote_nullable(current_setting('app.tenant_id', true)) AS tenant_setting_after_commit, count(*) AS visible_rows FROM invoices;

\echo '== 6. SET LOCAL outside a transaction block has no lasting effect'
SET LOCAL app.tenant_id = 'acme';
SELECT count(*) AS visible_rows FROM invoices;

\echo '== 7. Pooled connection with a session-level SET: the next request inherits the tenant'
SET app.tenant_id = 'acme';                  -- request A (tenant acme) uses SET instead of SET LOCAL
SELECT tenant_id, number FROM invoices ORDER BY id;
-- request B (tenant globex) borrows the same connection and forgets to set the tenant:
SELECT current_setting('app.tenant_id', true) AS tenant_seen_by_request_b, tenant_id, number FROM invoices ORDER BY id;
RESET app.tenant_id;

\echo '== 8. WITH CHECK: writes into another tenant are refused (errors expected)'
BEGIN;
SET LOCAL app.tenant_id = 'acme';
INSERT INTO invoices VALUES (5, 'globex', 'INV-5', 1.00);
ROLLBACK;
BEGIN;
SET LOCAL app.tenant_id = 'acme';
UPDATE invoices SET tenant_id = 'globex' WHERE id = 1;
ROLLBACK;
BEGIN;
SET LOCAL app.tenant_id = 'acme';
UPDATE invoices SET amount = 0 WHERE id = 3;   -- globex row: invisible, so 0 rows updated
ROLLBACK;
RESET ROLE;

\echo '== 9. Uniqueness constraints bypass RLS: a global unique key leaks existence across tenants'
SET ROLE app_owner;
CREATE TABLE customers_global_unique (
  tenant_id text NOT NULL,
  email     text NOT NULL UNIQUE
);
CREATE TABLE customers_tenant_unique (
  tenant_id text NOT NULL,
  email     text NOT NULL,
  UNIQUE (tenant_id, email)
);
INSERT INTO customers_global_unique VALUES ('globex', 'pat@example.test');
INSERT INTO customers_tenant_unique VALUES ('globex', 'pat@example.test');
ALTER TABLE customers_global_unique ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers_global_unique FORCE ROW LEVEL SECURITY;
ALTER TABLE customers_tenant_unique ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers_tenant_unique FORCE ROW LEVEL SECURITY;
CREATE POLICY t ON customers_global_unique
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
CREATE POLICY t ON customers_tenant_unique
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
GRANT SELECT, INSERT ON customers_global_unique, customers_tenant_unique TO app_user;
RESET ROLE;
SET ROLE app_user;
BEGIN;
SET LOCAL app.tenant_id = 'acme';
SELECT count(*) AS acme_sees FROM customers_global_unique;
INSERT INTO customers_global_unique VALUES ('acme', 'pat@example.test');   -- error reveals globex's customer
ROLLBACK;
BEGIN;
SET LOCAL app.tenant_id = 'acme';
INSERT INTO customers_tenant_unique VALUES ('acme', 'pat@example.test');   -- succeeds
SELECT tenant_id, email FROM customers_tenant_unique;
COMMIT;
RESET ROLE;

\echo '== 10. Deployment checks: request role attributes and RLS coverage'
SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('app_owner', 'app_user') ORDER BY rolname;
SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
 WHERE relname IN ('invoices', 'customers_global_unique', 'customers_tenant_unique') ORDER BY relname;
SELECT tablename, policyname, cmd, qual, with_check FROM pg_policies ORDER BY tablename;

\echo '== 11. Empty-string tenant: after a RESET the setting reads as an empty string, which matches a row with tenant_id = empty'
CREATE TABLE notes (tenant_id text NOT NULL, body text NOT NULL);
ALTER TABLE notes OWNER TO app_owner;
INSERT INTO notes VALUES ('', 'row with an empty tenant'), ('acme', 'acme note');
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes FORCE ROW LEVEL SECURITY;
CREATE POLICY t ON notes USING (tenant_id = current_setting('app.tenant_id', true));
GRANT SELECT, INSERT ON notes TO app_user;
SET ROLE app_user;
SET app.tenant_id = 'acme';
RESET app.tenant_id;
SELECT quote_nullable(current_setting('app.tenant_id', true)) AS tenant_setting, body FROM notes;
RESET ROLE;
\echo '-- fix: treat an empty setting as missing, and forbid empty tenant ids'
ALTER POLICY t ON notes USING (tenant_id = nullif(current_setting('app.tenant_id', true), ''));
DELETE FROM notes WHERE tenant_id = '';
ALTER TABLE notes ADD CONSTRAINT tenant_not_empty CHECK (tenant_id <> '');
INSERT INTO notes VALUES ('', 'another empty tenant');
SET ROLE app_user;
SELECT quote_nullable(current_setting('app.tenant_id', true)) AS tenant_setting, count(*) AS visible_rows FROM notes;
BEGIN;
SET LOCAL app.tenant_id = 'acme';
SELECT body FROM notes;
COMMIT;
RESET ROLE;
