/**
 * Prints the plans of the index exercise's three queries for several index sets, on PGlite
 * (the Code Lab engine) or, with --sql, as one psql script for native PostgreSQL.
 *
 *   node docs/verification/part7d/sql_plans.mjs            # PGlite, run twice
 *   node docs/verification/part7d/sql_plans.mjs --sql > plans.sql
 *   docker exec -i <container> psql -U postgres -q < plans.sql
 *
 * The setup and queries are copied from src/content/exercises/sql-design.ts.
 */
import { PGlite } from '@electric-sql/pglite'

const SETUP = `
CREATE TABLE customers (id integer PRIMARY KEY, name text NOT NULL);
INSERT INTO customers SELECT i, 'customer ' || i FROM generate_series(1, 2000) AS i;
CREATE TABLE orders (
  id bigint PRIMARY KEY, customer_id integer NOT NULL REFERENCES customers, status text NOT NULL,
  total numeric(10,2) NOT NULL, created_at timestamptz NOT NULL, note text NOT NULL
);
INSERT INTO orders
SELECT i, 1 + (i * 7919) % 2000,
       CASE WHEN i % 100 = 0 THEN 'FAILED' WHEN i % 10 = 0 THEN 'REFUNDED' ELSE 'PAID' END,
       ((i * 37) % 50000) / 100.0, timestamptz '2026-01-01 00:00+00' + i * interval '17 minutes', repeat('x', 80)
FROM generate_series(1, 30000) AS i;
ANALYZE customers;
ANALYZE orders;`
const QUERIES = {
  Q1: 'SELECT id, total, created_at FROM orders WHERE customer_id = 1234 ORDER BY created_at DESC LIMIT 10',
  Q2: "SELECT count(*) FROM orders WHERE status = 'FAILED' AND created_at >= timestamptz '2026-11-01 00:00+00'",
  Q3: 'SELECT count(*), sum(total) FROM orders WHERE customer_id = 1234',
}
const VARIANTS = {
  'no indexes (starter)': '',
  'reference: (customer_id, created_at), (status, created_at)': 'CREATE INDEX ON orders (customer_id, created_at); CREATE INDEX ON orders (status, created_at);',
  'partial: (customer_id, created_at), (created_at) WHERE FAILED': "CREATE INDEX ON orders (customer_id, created_at); CREATE INDEX ON orders (created_at) WHERE status = 'FAILED';",
  'three single-column indexes': 'CREATE INDEX ON orders (customer_id); CREATE INDEX ON orders (created_at); CREATE INDEX ON orders (status);',
  'reversed: (created_at, customer_id), (status, created_at)': 'CREATE INDEX ON orders (created_at, customer_id); CREATE INDEX ON orders (status, created_at);',
  '(customer_id, created_at), (status)': 'CREATE INDEX ON orders (customer_id, created_at); CREATE INDEX ON orders (status);',
}
const EXPLAIN = 'EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, COSTS OFF, SUMMARY OFF)'

if (process.argv.includes('--sql')) {
  const out = ['SELECT version();']
  for (const [name, ddl] of Object.entries(VARIANTS)) {
    out.push('DROP SCHEMA IF EXISTS lab CASCADE; CREATE SCHEMA lab; SET search_path TO lab;', SETUP, ddl, `\\echo ==== ${name}`)
    out.push("SELECT 'autovacuum ran: ' || (last_autovacuum IS NOT NULL) || ', autoanalyze ran: ' || (last_autoanalyze IS NOT NULL) FROM pg_stat_user_tables WHERE relname = 'orders';")
    for (const [q, sql] of Object.entries(QUERIES)) out.push(`\\echo -- ${q}`, `${EXPLAIN} ${sql};`)
  }
  console.log(out.join('\n'))
} else {
  for (let run = 1; run <= 2; run++) {
    console.log(`#### run ${run}`)
    for (const [name, ddl] of Object.entries(VARIANTS)) {
      const db = new PGlite()
      if (run === 1 && name.startsWith('no')) console.log((await db.query('SELECT version()')).rows[0].version)
      await db.exec(SETUP)
      if (ddl) await db.exec(ddl)
      console.log(`==== ${name}`)
      for (const [q, sql] of Object.entries(QUERIES)) {
        const r = await db.query(`${EXPLAIN} ${sql}`)
        console.log(`-- ${q}\n${r.rows.map((x) => x['QUERY PLAN']).join('\n')}`)
      }
      await db.close()
    }
  }
}
