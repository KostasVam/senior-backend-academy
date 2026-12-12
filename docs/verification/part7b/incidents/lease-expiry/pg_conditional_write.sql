-- PostgreSQL 17 demonstration for incident-lease-expiry-stale-writer (Part 7B, P7B.4).
-- Run by pg_conditional_write.sh with psql -X -e -v ON_ERROR_STOP=1, so each statement is echoed
-- above its result. Fictional data; the epochs and times are the ones of the incident timeline.
\pset footer on
SELECT version();

CREATE TABLE stock_levels (
  warehouse text NOT NULL,
  sku       text NOT NULL,
  available integer NOT NULL,
  PRIMARY KEY (warehouse, sku)
);
-- Audit of every adjustment as written today: owner and lease epoch are recorded, never checked.
CREATE TABLE stock_adjustments (
  movement_file text NOT NULL,
  batch         integer NOT NULL,
  warehouse     text NOT NULL,
  sku           text NOT NULL,
  delta         integer NOT NULL,
  owner         text NOT NULL,
  lease_epoch   bigint NOT NULL,
  applied_at    timestamptz NOT NULL
);
INSERT INTO stock_levels VALUES ('dc-2', 'SKU-40417', 20), ('dc-2', 'SKU-40418', 20), ('dc-2', 'SKU-40419', 20);

-- ---------------------------------------------------------------- 1. today: no fence
-- rec-b (epoch 418) applies batch 7 at 10:15:47.180; the paused rec-a (epoch 417) applies the same
-- batch at 10:15:52.911. Both statements succeed.
WITH a(sku, delta) AS (VALUES ('SKU-40417', 1), ('SKU-40418', 6), ('SKU-40419', -3)),
     ins AS (INSERT INTO stock_adjustments
             SELECT 'F1015', 7, 'dc-2', sku, delta, 'rec-b', 418, '2026-12-11 10:15:47.180+00' FROM a)
UPDATE stock_levels s SET available = s.available + a.delta FROM a
 WHERE s.warehouse = 'dc-2' AND s.sku = a.sku;
WITH a(sku, delta) AS (VALUES ('SKU-40417', 1), ('SKU-40418', 6), ('SKU-40419', -3)),
     ins AS (INSERT INTO stock_adjustments
             SELECT 'F1015', 7, 'dc-2', sku, delta, 'rec-a', 417, '2026-12-11 10:15:52.911+00' FROM a)
UPDATE stock_levels s SET available = s.available + a.delta FROM a
 WHERE s.warehouse = 'dc-2' AND s.sku = a.sku;
-- Correct values are 21, 26 and 17.
SELECT sku, available FROM stock_levels ORDER BY sku;

-- Forensic query: writes with a lease epoch lower than one already applied to the same batch.
SELECT a.sku, a.delta, a.owner, a.lease_epoch, to_char(a.applied_at AT TIME ZONE 'UTC', 'HH24:MI:SS.MS') AS applied_at,
       (SELECT max(b.lease_epoch) FROM stock_adjustments b
         WHERE b.movement_file = a.movement_file AND b.batch = a.batch AND b.applied_at < a.applied_at) AS newer_epoch_seen
  FROM stock_adjustments a
 WHERE a.lease_epoch < (SELECT max(b.lease_epoch) FROM stock_adjustments b
                         WHERE b.movement_file = a.movement_file AND b.batch = a.batch AND b.applied_at < a.applied_at)
 ORDER BY a.sku;

-- Repair for this demonstration: reverse exactly the stale rows.
UPDATE stock_levels s SET available = s.available - x.delta
  FROM stock_adjustments x
 WHERE x.owner = 'rec-a' AND x.lease_epoch = 417 AND x.movement_file = 'F1015' AND x.batch = 7
   AND s.warehouse = x.warehouse AND s.sku = x.sku;
SELECT sku, available FROM stock_levels ORDER BY sku;

-- ---------------------------------------------------------------- 2. with a fence at the store
-- One fence row per protected scope. A batch is applied only if the fence row accepts its epoch
-- (epoch >= highest seen) in the same statement; the fence row lock serialises competing writers.
CREATE TABLE reconciler_fence (scope text PRIMARY KEY, max_epoch bigint NOT NULL);
INSERT INTO reconciler_fence VALUES ('dc-2', 417);
UPDATE stock_levels SET available = 20;

-- rec-b, epoch 418:
WITH fence AS (UPDATE reconciler_fence SET max_epoch = 418
                WHERE scope = 'dc-2' AND max_epoch <= 418 RETURNING max_epoch),
     a(sku, delta) AS (VALUES ('SKU-40417', 1), ('SKU-40418', 6), ('SKU-40419', -3)),
     upd AS (UPDATE stock_levels s SET available = s.available + a.delta FROM a, fence
              WHERE s.warehouse = 'dc-2' AND s.sku = a.sku RETURNING s.sku)
SELECT count(*) AS rows_applied FROM upd;
-- the paused rec-a, epoch 417, arriving later:
WITH fence AS (UPDATE reconciler_fence SET max_epoch = 417
                WHERE scope = 'dc-2' AND max_epoch <= 417 RETURNING max_epoch),
     a(sku, delta) AS (VALUES ('SKU-40417', 1), ('SKU-40418', 6), ('SKU-40419', -3)),
     upd AS (UPDATE stock_levels s SET available = s.available + a.delta FROM a, fence
              WHERE s.warehouse = 'dc-2' AND s.sku = a.sku RETURNING s.sku)
SELECT count(*) AS rows_applied FROM upd;
SELECT sku, available FROM stock_levels ORDER BY sku;
SELECT * FROM reconciler_fence;

-- ---------------------------------------------------------------- 3. idempotent adjustments
-- The key names the business operation (movement file, warehouse, SKU), not the writer or epoch,
-- so a rerun of the same file by any epoch adds nothing.
CREATE TABLE applied_adjustments (
  movement_file text NOT NULL, warehouse text NOT NULL, sku text NOT NULL,
  delta integer NOT NULL, owner text NOT NULL, lease_epoch bigint NOT NULL,
  PRIMARY KEY (movement_file, warehouse, sku)
);
UPDATE stock_levels SET available = 20;
WITH ins AS (INSERT INTO applied_adjustments VALUES
               ('F1030', 'dc-2', 'SKU-40417', 3, 'rec-a', 419), ('F1030', 'dc-2', 'SKU-40418', -2, 'rec-a', 419)
             ON CONFLICT DO NOTHING RETURNING warehouse, sku, delta)
UPDATE stock_levels s SET available = s.available + ins.delta FROM ins
 WHERE s.warehouse = ins.warehouse AND s.sku = ins.sku;
-- the same batch again after a restart, by epoch 420:
WITH ins AS (INSERT INTO applied_adjustments VALUES
               ('F1030', 'dc-2', 'SKU-40417', 3, 'rec-b', 420), ('F1030', 'dc-2', 'SKU-40418', -2, 'rec-b', 420)
             ON CONFLICT DO NOTHING RETURNING warehouse, sku, delta)
UPDATE stock_levels s SET available = s.available + ins.delta FROM ins
 WHERE s.warehouse = ins.warehouse AND s.sku = ins.sku;
SELECT sku, available FROM stock_levels ORDER BY sku;
