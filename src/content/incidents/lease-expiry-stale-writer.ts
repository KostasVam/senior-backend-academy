import { code, defineIncident } from '@/content/define'

/**
 * Part 7B (P7B.4, Wave 1): a stale lease holder writes after a pause longer than its lease.
 * Mechanism reproduced on a virtual clock (docs/verification/part7b/incidents/lease-expiry/
 * lease_expiry_repro.py) and the store-side check demonstrated on PostgreSQL 17.6
 * (pg_conditional_write.sh). Related numbers come from
 * docs/verification/part7b/incidents/incident-lease-expiry-stale-writer-consistency.py.
 * Study links: lesson distributed-leases-and-fencing, exercise exercise-py-lease-fencing,
 * concepts coordination-basics (co-fencing) and garbage-collection (gc-pause-diagnosis).
 */
export default defineIncident({
  id: 'incident-lease-expiry-stale-writer',
  rev: 1,
  title: 'Short picks and phantom sold-outs at one warehouse after a routine stock reconciliation',
  module: 'distributed-systems',
  subtopic: 'consensus-coordination',
  difficulty: 'expert',
  tags: ['leases', 'fencing-tokens', 'gc-pause', 'data-repair', 'inventory', 'idempotency'],

  alert:
    '**Alert in #dc2-ops, 10:55 UTC:** distribution centre DC-2 recorded 10 short picks in the last 15 minutes (normal: 0 or 1). A short pick is an order line the picker cannot fill because the bin holds fewer units than `inventory-db` said were available. At 11:08 merchandising adds that some products show as sold out on the storefront although DC-2 has them on the shelf.',

  context: {
    summary:
      'The company in this exercise is a fictional online retailer with two distribution centres, DC-1 and DC-2. Sellable stock lives in `inventory-db` (PostgreSQL, a primary and one read replica), in `stock_levels`, one row per warehouse and SKU with an `available` count.\n\n- `order-service` confirms an order line by decrementing `available` on the primary, only if at least one unit is left. The storefront shows availability from the replica.\n- The warehouse management system (WMS) exports a **movement file** for each warehouse every 15 minutes: receipts, damage write-offs and cycle-count corrections, one line per SKU with a signed quantity.\n- `stock-reconciler` applies each movement file to `stock_levels` as deltas (`available = available + delta`), in batches of 500, and records every adjustment in `stock_adjustments` with the instance that wrote it and its lease epoch. A `reconcile_progress` table records which batches of a file are done.\n- It runs as two instances, `rec-a` and `rec-b` (Spring Boot 3, Java 21, G1, 8 GB heap, 2 CPUs each). Only the instance holding the lease `/locks/stock-reconciler/dc-2` in `coord-store` (a three-node etcd cluster) works; the other polls for the lease. etcd has no lease epoch of its own: the reconciler’s lease library acquires the lock with one etcd transaction that creates the lock key and compare-and-sets a counter key `/locks/stock-reconciler/dc-2/epoch` to its current value plus one (reading it first and retrying if it changed; the counter is not attached to the lease, so it survives expiry), and calls the counter’s value the **epoch** of that grant. It plays the role the lock key’s create revision plays in etcd’s own lock recipe: a number that grows with every grant.\n\nNothing was deployed today.',
    graph: {
      nodes: [
        { id: 'wms', kind: 'external', label: 'WMS (movement files every 15 min)', pos: [0, 40] },
        { id: 'rec', kind: 'worker', label: 'stock-reconciler (rec-a, rec-b)', instances: 2, pos: [240, 40] },
        { id: 'coord', kind: 'nosql-db', label: 'coord-store (etcd, 3 nodes)', instances: 3, pos: [240, 220] },
        { id: 'db', kind: 'sql-db', label: 'inventory-db primary', pos: [500, 40] },
        { id: 'replica', kind: 'replica', label: 'inventory-db read replica', pos: [740, 40] },
        { id: 'orders', kind: 'service', label: 'order-service', instances: 6, pos: [500, 220] },
        { id: 'shop', kind: 'service', label: 'storefront', instances: 8, pos: [740, 220] },
        { id: 'client', kind: 'client', label: 'Customers', pos: [960, 220] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, logs', pos: [0, 220] },
      ],
      edges: [
        { id: 'e1', from: 'wms', to: 'rec', kind: 'async-publish', label: 'movement files' },
        { id: 'e2', from: 'rec', to: 'coord', kind: 'sync', label: 'lease' },
        { id: 'e3', from: 'rec', to: 'db', kind: 'sync', label: 'stock adjustments' },
        { id: 'e4', from: 'db', to: 'replica', kind: 'replication' },
        { id: 'e5', from: 'orders', to: 'db', kind: 'sync', label: 'confirm: available - 1' },
        { id: 'e6', from: 'shop', to: 'replica', kind: 'sync', label: 'availability' },
        { id: 'e7', from: 'client', to: 'shop', kind: 'sync' },
        { id: 'e8', from: 'shop', to: 'orders', kind: 'sync' },
        { id: 'e9', from: 'mon', to: 'rec', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '10:05', text: 'DC-2 posts its morning cycle count to the WMS.' },
    {
      at: '10:15',
      text: 'Movement file F1015 for DC-2 arrives at 10:15:31: 18,317 lines, 37 batches. The 10:15 run starts on rec-a.',
    },
    {
      at: '10:16',
      text: 'Run F1015 reported as succeeded at 10:16:24. The 10:30, 10:45, 11:00 and 11:15 runs also succeed.',
    },
    { at: '10:55', text: 'Short-pick alert for DC-2.' },
    { at: '11:08', text: 'Merchandising reports products shown as sold out that DC-2 has on the shelf.' },
    { at: '11:20', text: 'The incident commander asks for a diagnosis and a recovery plan.' },
  ],

  evidence: [
    {
      category: 'resources',
      caption:
        'Pick exceptions in DC-2 today, from the WMS, read at 11:20. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'warehouse-exceptions',
        kind: 'table',
        title: 'DC-2 short picks by quarter hour',
        columns: ['From', 'Short picks', 'Lines picked', 'Short-pick rate'],
        rows: [
          ['10:00', 1, 1214, '0.08%'],
          ['10:15', 0, 1188, '0%'],
          ['10:30', 1, 1231, '0.08%'],
          ['10:45', 21, 1196, '1.76%'],
          ['11:00', 24, 1242, '1.93%'],
          ['11:15', 13, 405, '3.21%'],
        ],
        caption:
          'The 11:15 row covers 11:15 to 11:20 only. DC-2 picks an order line about 35 minutes after it is confirmed.',
      },
    },
    {
      category: 'resources',
      caption:
        'Status of the components involved, at 11:20. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'status-1120',
        kind: 'table',
        title: 'Reconciler, coordination and inventory status at 11:20',
        columns: ['Component', 'State at 11:20', 'Normal'],
        rows: [
          ['stock-reconciler pods', 'rec-a and rec-b Running, 0 restarts in 9 days', 'same'],
          [
            'Reconciler runs today (DC-2)',
            '46 of 46 succeeded; F1015: 37 of 37 batches, finished 10:16:24 by rec-b (started by rec-a)',
            'all succeed',
          ],
          ['Current lease holder', 'rec-b', 'either instance'],
          ['coord-store (etcd)', '3 of 3 members healthy, no leader change today', 'same'],
          ['inventory-db primary', 'healthy, no errors in the log since 06:00', 'same'],
          ['inventory-db replica lag', '0.1 s', 'below 0.5 s'],
          ['order-service confirmations', '412 per minute, 0.2% declined as out of stock', '380 to 450, 0.1 to 0.3%'],
          ['WMS movement files (DC-2)', 'all on time, last 11:15', 'every 15 min'],
        ],
      },
    },
    {
      category: 'logs',
      caption:
        'stock-reconciler logs of both instances and the coord-store lease events, 10:15:31 to 10:16:25 (excerpt: rec-a logs every batch and every lease renewal at INFO). Exhibit data: synthetic but consistent; the times are those of the reproduction.',
      exhibit: {
        id: 'reconciler-log',
        kind: 'logs',
        source: 'application',
        title: 'stock-reconciler and coord-store, 10:15:31 to 10:16:25',
        entries: [
          {
            at: '10:15:31.912',
            service: 'rec-a',
            level: 'INFO',
            message: 'movement file F1015 (dc-2) received: 18317 lines, 37 batches; starting run',
          },
          {
            at: '10:15:37.880',
            service: 'rec-a',
            level: 'INFO',
            message: 'lease renewed epoch=417 expires=10:15:43.880',
          },
          {
            at: '10:15:39.330',
            service: 'rec-a',
            level: 'INFO',
            message: 'batch 6/37 applied: 500 adjustments epoch=417',
          },
          {
            at: '10:15:39.880',
            service: 'rec-a',
            level: 'INFO',
            message: 'lease renewed epoch=417 expires=10:15:45.880',
          },
          {
            at: '10:15:40.100',
            service: 'rec-a',
            level: 'INFO',
            message: 'lease check before batch 7/37: holder=rec-a epoch=417 OK',
          },
          {
            at: '10:15:45.880',
            service: 'coord-store',
            level: 'INFO',
            message:
              'lease 7c3a91e04b2f (TTL 6 s) expired, no keepalive; key /locks/stock-reconciler/dc-2 (holder rec-a) deleted',
          },
          {
            at: '10:15:46.400',
            service: 'rec-b',
            level: 'INFO',
            message: 'lease acquired /locks/stock-reconciler/dc-2 epoch=418 expires=10:15:52.400',
          },
          {
            at: '10:15:46.401',
            service: 'rec-b',
            level: 'INFO',
            message: 'resuming F1015 from reconcile_progress: batches 1-6 done, next batch 7',
          },
          {
            at: '10:15:47.180',
            service: 'rec-b',
            level: 'INFO',
            message: 'batch 7/37 applied: 500 adjustments epoch=418',
          },
          {
            at: '10:15:52.731',
            service: 'rec-a',
            level: 'WARN',
            message: 'lease renewal failed: epoch=417 no longer current',
          },
          {
            at: '10:15:52.911',
            service: 'rec-a',
            level: 'INFO',
            message: 'batch 7/37 applied: 500 adjustments epoch=417',
          },
          {
            at: '10:15:53.681',
            service: 'rec-a',
            level: 'INFO',
            message: 'lease check before batch 8/37: holder=rec-b epoch=418; leadership lost, stopping run',
          },
          {
            at: '10:16:24.680',
            service: 'rec-b',
            level: 'INFO',
            message: 'batch 37/37 applied: 317 adjustments epoch=418; run F1015 complete',
          },
        ],
      },
    },
    {
      category: 'db-metrics',
      caption:
        'The adjustment audit table for movement file F1015, grouped by batch, writer and lease epoch, queried at 11:24. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'adjustment-audit',
        kind: 'table',
        title: 'stock_adjustments for F1015 by batch, owner and lease epoch',
        command:
          "SELECT batch, owner, lease_epoch, count(*), min(applied_at), max(applied_at) FROM stock_adjustments WHERE movement_file = 'F1015' GROUP BY 1, 2, 3 ORDER BY min(applied_at)",
        columns: ['Batches', 'Owner', 'Lease epoch', 'Rows', 'First applied_at', 'Last applied_at'],
        rows: [
          ['1 to 6', 'rec-a', 417, 3000, '10:15:33.080', '10:15:39.330'],
          ['7', 'rec-b', 418, 500, '10:15:47.180', '10:15:47.180'],
          ['8 to 37', 'rec-b', 418, 14817, '10:15:48.430', '10:16:24.680'],
          ['7', 'rec-a', 417, 500, '10:15:52.911', '10:15:52.911'],
        ],
        caption:
          'Total 18,817 rows for a file of 18,317 lines. The movement file has one line per SKU; batch 7 holds 500 SKUs.',
      },
    },
    {
      category: 'db-metrics',
      caption:
        'DC-2 bin counts from the WMS compared with `available` in inventory-db for the 500 SKUs of batch 7 and a sample of other SKUs from the same file, at 11:18 (open order lines taken into account). Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'sku-mismatch',
        kind: 'table',
        title: 'inventory-db against the WMS bin count, DC-2',
        columns: ['SKUs compared', 'Result', 'Difference equals the SKU’s batch 7 delta'],
        rows: [
          ['Batch 7 of F1015 (500)', '296 SKUs higher than the bin count, by 2,353 units in total', '296 of 296'],
          ['Batch 7 of F1015 (500)', '204 SKUs lower than the bin count, by 965 units in total', '204 of 204'],
          ['Other batches of F1015 (sample of 1,000)', '0 differ', 'n/a'],
          ['SKUs in the 10:30 to 11:15 files (sample of 500)', '0 differ', 'n/a'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'Order lines confirmed since 10:15:53 for the 500 SKUs of batch 7, from order-service, at 11:20. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'orders-affected',
        kind: 'table',
        title: 'Orders against the batch 7 SKUs, 10:15:53 to 11:20',
        columns: ['Measure', 'Value'],
        rows: [
          ['Lines confirmed beyond the WMS bin count (296 higher SKUs)', '146 order lines on 75 SKUs'],
          ['  of these, confirmed 11:05 to 11:20', '39 in the last 15 minutes'],
          ['  value of these lines', 'EUR 6,128.10'],
          ['  already picked, as short picks', 56],
          ['SKUs shown sold out while the bin has stock (204 lower SKUs)', 100],
          ['  of these, sold out since 10:16', 76],
          ['  normal sales of the 100', '222 units per hour'],
          ['  normal sales of the 76', '147 units per hour'],
        ],
        caption: 'Each order line in this catalogue segment is for one unit.',
      },
    },
    {
      category: 'config',
      caption: 'Lease settings and the batch loop of stock-reconciler 5.12.0 (excerpt). Exhibit data: illustrative.',
      exhibit: {
        id: 'lease-config',
        kind: 'code',
        language: 'java',
        title: 'application.yml and ReconcileRun.java (excerpt)',
        code: code`
          // application.yml
          //   reconciler.warehouse: dc-2
          //   reconciler.batch-size: 500
          //   reconciler.lease.key: /locks/stock-reconciler/dc-2
          //   reconciler.lease.ttl: 6s             # 30s until 21 days ago
          //   reconciler.lease.renew-interval: 2s  # 10s until 21 days ago
          //   reconciler.lease.acquire-poll: 1s

          for (Batch batch : file.batchesFrom(progress.nextBatch(file))) {
              if (!lease.isHeldBy(instanceId)) {          // asks this process's lease client
                  log.info("lease check before batch {}: holder={} epoch={}; leadership lost, stopping run", ...);
                  return;
              }
              log.info("lease check before batch {}: holder={} epoch={} OK", ...);
              List<Adjustment> deltas = planner.deltas(batch);   // uses the in-memory catalogue cache
              tx.execute(status -> {
                  jdbc.batchUpdate("UPDATE stock_levels SET available = available + ? WHERE warehouse = ? AND sku = ?",
                                   deltas, ...);
                  audit.record(file, batch, deltas, instanceId, lease.epoch());  // stock_adjustments rows
                  return null;
              });
              progress.markDone(file, batch);              // reconcile_progress, its own statement
              log.info("batch {} applied: {} adjustments epoch={}", ...);
          }
        `,
      },
    },
    {
      category: 'jvm',
      caption:
        'GC logging of rec-a: the JVM option and what the retained files contain, read at 11:22, with the Kubernetes events for the pod from the log store (an event exporter ships them there; the API server itself keeps events for only an hour). The GC line format is the one JDK 21 prints (checked in a local run); the values are synthetic but consistent.',
      exhibit: {
        id: 'gc-log',
        kind: 'code',
        language: 'plaintext',
        title: 'rec-a GC log: retained files',
        code: code`
          # JVM option (unchanged for a year):
          #   -Xlog:gc*:file=/var/log/app/gc.log:time,uptime,level,tags:filecount=3,filesize=5m
          # filecount=3 keeps the current file and 3 rotated files: 15 to 20 MB, about 37 to 50 minutes of
          # gc* output at this collection rate. /var/log/app is a pod-local volume; the files are not shipped.

          $ head -1 of the oldest retained file
          [2026-12-11T10:44:12.508+0000][783127.508s][info][gc,start       ] GC(1912406) Pause Young (Normal) (G1 Evacuation Pause)

          $ grep "Pause Full" in all retained files (10:44:12 to 11:22:05)
          [2026-12-11T11:07:31.402+0000][784526.402s][info][gc             ] GC(1916183) Pause Full (G1 Compaction Pause) 8103M->7061M(8192M) 10904.337ms

          # Log store, Kubernetes events shipped by the event exporter: namespace inventory,
          # involvedObject stock-reconciler-rec-a, today (event time, type, reason, message)
          10:15:50  Warning  Unhealthy  Liveness probe failed: Get "http://10.31.6.22:8080/actuator/health/liveness": context deadline exceeded
          11:07:28  Warning  Unhealthy  Liveness probe failed: Get "http://10.31.6.22:8080/actuator/health/liveness": context deadline exceeded
        `,
      },
    },
    {
      category: 'jvm',
      caption:
        'Heap of the two reconciler instances over the last 14 days. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'jvm-heap',
        kind: 'series',
        title: 'stock-reconciler heap after collection, daily minimum',
        xLabel: 'days before today',
        unit: 'GB',
        measure: 'gauge',
        description:
          'Daily minimum of `jvm_memory_used_bytes{area="heap"}` per instance, which approximates the live set after collection. The service exports heap pools and GC counts but no GC pause durations.',
        series: [
          {
            name: 'rec-a',
            points: [
              [-14, 2.3],
              [-12, 2.3],
              [-10, 2.4],
              [-9, 3.1],
              [-8, 3.9],
              [-7, 4.6],
              [-6, 5.2],
              [-5, 5.7],
              [-4, 6.1],
              [-3, 6.4],
              [-2, 6.7],
              [-1, 6.8],
              [0, 6.9],
            ],
          },
          {
            name: 'rec-b',
            points: [
              [-14, 2.2],
              [-12, 2.3],
              [-10, 2.3],
              [-9, 3.0],
              [-8, 3.8],
              [-7, 4.5],
              [-6, 5.1],
              [-5, 5.6],
              [-4, 6.0],
              [-3, 6.4],
              [-2, 6.6],
              [-1, 6.8],
              [0, 6.8],
            ],
          },
        ],
        thresholds: [{ y: 8, label: 'heap maximum (-Xmx8g)' }],
        markers: [{ x: -9, label: 'stock-reconciler 5.12.0', kind: 'deploy' }],
      },
    },
    {
      category: 'deploys',
      caption: 'Changes in the last six weeks that touch stock or the reconciler. Exhibit data: illustrative.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          {
            at: '41 days ago',
            service: 'inventory-db',
            version: 'PostgreSQL 16 minor update',
            summary: 'Planned switchover; the last failover of inventory-db',
          },
          {
            at: '21 days ago',
            service: 'stock-reconciler',
            version: 'config',
            summary:
              'Lease TTL 30 s to 6 s, renewal 10 s to 2 s: "a node drain left DC-2 without a reconciler for 41 s; fail over faster"',
          },
          {
            at: '9 days ago',
            service: 'stock-reconciler',
            version: '5.12.0',
            summary: 'Keep the full catalogue attributes in memory; delta planning 4 times faster',
          },
          {
            at: '3 days ago',
            service: 'storefront',
            version: '22.4.0',
            summary: 'Availability badges read from the inventory-db replica instead of a cache',
          },
        ],
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Replication lag of the inventory-db replica that the storefront reads, 10:00 to 11:20. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'replica-lag',
        kind: 'series',
        title: 'inventory-db replica replay lag',
        xLabel: 'minutes after 10:00',
        unit: 's',
        measure: 'gauge',
        description:
          'Replay lag of the read replica (`now() - pg_last_xact_replay_timestamp()` on the replica while the primary is writing), sampled every 15 seconds.',
        series: [
          {
            name: 'replay lag',
            points: [
              [0, 0.1],
              [15, 0.1],
              [15.5, 1.2],
              [16, 1.9],
              [16.5, 0.6],
              [17, 0.1],
              [30, 0.1],
              [30.5, 0.3],
              [31, 0.1],
              [45, 0.1],
              [45.5, 0.3],
              [46, 0.1],
              [80, 0.1],
            ],
          },
        ],
        markers: [{ x: 15.5, label: 'run F1015', kind: 'event' }],
      },
    },
    {
      category: 'db-metrics',
      caption:
        'inventory-db primary health at 11:20. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'db-health',
        kind: 'table',
        title: 'inventory-db primary',
        columns: ['Check', 'Value', 'Normal'],
        rows: [
          ['Errors and FATAL lines in the server log since 06:00', 0, '0'],
          ['Deadlocks today (pg_stat_database)', 0, '0'],
          ['Rollbacks per minute', 3, '2 to 5'],
          ['Last restart or failover', '41 days ago', 'n/a'],
          ['WAL archiving', 'current, 0 failures', '0 failures'],
          ['Data checksums', 'enabled, 0 failures', '0 failures'],
          ['Synchronous commit', 'on', 'on'],
        ],
      },
    },
    {
      category: 'logs',
      caption:
        'WMS export manifest for movement file F1015 and its delivery record. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'wms-feed',
        kind: 'table',
        title: 'Movement file F1015 (DC-2)',
        columns: ['Field', 'Value'],
        rows: [
          ['Created', '10:15:29 by the WMS export job'],
          ['Lines', '18,317, one per SKU, movement ids unique'],
          ['Deliveries to stock-reconciler', '1 (10:15:31), acknowledged'],
          ['Checksum on receipt', 'matches the manifest'],
          ['Includes cycle-count corrections posted at 10:05', 'yes, 11,904 lines'],
        ],
      },
    },
    {
      category: 'code',
      caption:
        'Replay of the inferred 10:15 timeline in a deterministic harness on a virtual clock (3 SKUs per batch, 9 batches; the lease, pause and batch timings of the incident), without and with an epoch check at the store, then the same conditional write on PostgreSQL 17.6. Exhibit data: observed in a local run (Python 3.11.2; PostgreSQL 17.6 in Docker); excerpts.',
      exhibit: {
        id: 'harness-replay',
        kind: 'code',
        language: 'plaintext',
        title: 'Harness replay and PostgreSQL check (excerpts)',
        code: code`
          ## A. No fencing: the store applies every write it receives
          GC pause of rec-a: 10:15:40.214 to 10:15:52.731 (12.517 s); lease TTL 6 s, so the pause is 2.09 x the TTL
          10:15:39.880  rec-a  lease renewed (epoch 417), expires 10:15:45.880
          10:15:40.100  rec-a  lease check before batch 7: holder rec-a epoch 417 OK
          10:15:40.214  rec-a  batch 7: deltas computed
          10:15:46.400  rec-b  lease ACQUIRED, epoch 418, expires 10:15:52.400
          10:15:46.400  rec-b  progress table: batches 1-6 done, resuming at batch 7
          10:15:47.180  store  applied batch 7 from rec-b (epoch 418): 3 of 3 rows
          10:15:52.731  rec-a  lease renewal FAILED (epoch 417 no longer current)
          10:15:52.731  rec-a  batch 7: sending 3 adjustments (epoch 417)
          10:15:52.911  store  applied batch 7 from rec-a (epoch 417): 3 of 3 rows
          10:15:53.681  rec-a  lease check before batch 8: holder rec-b epoch 418; stopping run

          ## B. Fencing: the store rejects an epoch lower than the highest it has accepted
          10:15:52.911  store  REJECT batch 7 from rec-a: epoch 417 < highest accepted 418
          10:15:52.911  rec-a  write rejected: lease lost, stopping run without retry

          ## Summary
          A no fencing:            3 SKUs wrong (every SKU of batch 7, each off by its own delta)
          B fencing:               0 SKUs wrong; the paused writer is rejected and stops
          C restart, next run:     6 SKUs wrong (A not repaired, plus the replayed batch)
          D fencing + idempotency: 0 SKUs wrong

          ## PostgreSQL 17.6: the same batch with the epoch checked in the statement
          WITH fence AS (UPDATE reconciler_fence SET max_epoch = 417
                          WHERE scope = 'dc-2' AND max_epoch <= 417 RETURNING max_epoch),
               a(sku, delta) AS (VALUES ('SKU-40417', 1), ('SKU-40418', 6), ('SKU-40419', -3)),
               upd AS (UPDATE stock_levels s SET available = s.available + a.delta FROM a, fence
                        WHERE s.warehouse = 'dc-2' AND s.sku = a.sku RETURNING s.sku)
          SELECT count(*) AS rows_applied FROM upd;
           rows_applied
          --------------
                      0
          (1 row)
        `,
      },
    },
    {
      category: 'resources',
      caption:
        'State after the reconciler was paused at 11:31, the 500 SKUs were held at 11:34 and repaired, until 12:40. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-freeze-repair',
        kind: 'table',
        title: 'Freeze, repair and verification, 11:31 to 12:40',
        columns: ['Time', 'Action or check', 'Result'],
        rows: [
          [
            '11:31',
            'Reconciler schedule suspended, both instances scaled to 0',
            'no writer on stock_levels except order-service',
          ],
          ['11:34', 'Order confirmation held for the 500 batch 7 SKUs', '0 new lines confirmed on them after 11:34'],
          ['11:34', 'Lines confirmed beyond the bin count, final', '187 order lines on 86 SKUs'],
          [
            '11:52',
            'Reverse the 500 audit rows of batch 7 with owner rec-a and epoch 417 (dry run, second reviewer)',
            '500 rows updated',
          ],
          [
            '11:55',
            'Compare all 500 SKUs with the WMS bin count again',
            '414 match; 86 negative, by 187 units in total',
          ],
          ['12:05', 'DC-2 recounts the 86 negative SKUs and 40 others', '126 of 126 recounts agree with the WMS'],
          ['12:08', 'Hold released for the 414 matching SKUs', 'confirmations resume on them'],
          [
            '12:15',
            'Reconciler resumed with one instance; the 11:30 to 12:00 files applied in order',
            '0 differences in a fresh sample of 500',
          ],
          ['12:40', 'Oversold lines resolved', '121 shipped from DC-1, 66 cancelled with a refund'],
          ['12:40', 'Hold released for the remaining 86 SKUs', 'short picks back to 0 or 1 per quarter hour'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'State at 11:50 after both reconciler instances were restarted at 11:30:21 so that the next run would put the counts right. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-restart',
        kind: 'table',
        title: 'After the reconciler restart, at 11:50',
        columns: ['Measure', 'At 11:20', 'At 11:50'],
        rows: [
          ['Batch 7 SKUs that differ from the bin count', 500, 500],
          ['Other SKUs that differ from the bin count', 0, '412 (batch 2 of the 11:30 file, F1130)'],
          [
            'stock_adjustments rows for F1130 batch 2',
            'n/a',
            '824: epoch 418 at 11:30:20.6 and epoch 419 at 11:30:28.4',
          ],
          ['Lines confirmed beyond the bin count', '146 order lines on 75 SKUs', '228 order lines on 94 SKUs'],
        ],
        caption:
          'The 11:30 run had committed batch 2 of F1130 but not yet written its progress row when the instances were restarted.',
      },
    },
  ],

  initialEvidence: ['warehouse-exceptions', 'status-1120'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'reconciler-logs',
      kind: 'logs',
      label: 'Read the stock-reconciler logs of both instances around the 10:15 run',
      costMinutes: 4,
      reveals: ['reconciler-log'],
      value: 'key',
      rationale:
        'Shows the handover inside the run. rec-a renews every 2 s until 10:15:39.880, logs a successful lease check at 10:15:40.100 and then nothing for 12.6 s. The lease expires at 10:15:45.880, rec-b takes it with epoch 418 and applies batch 7 at 10:15:47.180. rec-a comes back at 10:15:52.731, fails to renew, and still applies batch 7 with epoch 417 at 10:15:52.911. Its "leadership lost" line comes only afterwards, before batch 8.',
    },
    {
      id: 'adjustment-audit',
      kind: 'other',
      label: 'Query the adjustment audit table for the 10:15 file by batch, writer and lease epoch',
      costMinutes: 4,
      reveals: ['adjustment-audit'],
      value: 'key',
      rationale:
        'The decisive record. Batch 7 was written twice, by two owners under two epochs, and the lower epoch landed second. That identifies exactly which 500 SKUs are wrong and by how much, which the repair needs. The file has 18,317 lines and the table holds 18,817 rows.',
    },
    {
      id: 'lease-config',
      kind: 'config',
      label: 'Read the lease settings and the batch loop of the reconciler',
      costMinutes: 3,
      reveals: ['lease-config'],
      value: 'key',
      rationale:
        'Explains why the late write was accepted. Ownership is checked in the process, before the batch, and the epoch is written to the audit row but never compared with anything. The UPDATE applies a delta, so a second copy doubles it. It also shows the TTL cut from 30 s to 6 s.',
    },
    {
      id: 'sku-compare',
      kind: 'other',
      label: 'Compare inventory-db with the WMS bin counts for the batch 7 SKUs and a sample of others',
      costMinutes: 4,
      reveals: ['sku-mismatch'],
      value: 'supporting',
      rationale:
        'Confirms the scope and the size of the damage: every SKU of batch 7 is off by exactly its own delta, and samples from other batches and later files are clean. This is what allows a targeted hold of 500 SKUs instead of stopping all of DC-2.',
    },
    {
      id: 'orders-affected',
      kind: 'other',
      label: 'Count order lines confirmed on the batch 7 SKUs since the run',
      costMinutes: 3,
      reveals: ['orders-affected'],
      value: 'supporting',
      rationale:
        'Sizes the customer impact and its growth: 146 oversold lines so far, 39 of them in the last 15 minutes, and 100 SKUs shown sold out with stock on the shelf. These numbers make the case for holding the SKUs now.',
    },
    {
      id: 'jvm-heap',
      kind: 'metrics',
      label: 'Look at the reconciler heap over the last two weeks',
      costMinutes: 3,
      reveals: ['jvm-heap'],
      value: 'supporting',
      rationale:
        'The live set grew from about 2.3 GB to 6.9 GB of an 8 GB heap after 5.12.0 started caching the catalogue. A heap that full is where long G1 full collections come from. It explains why a pause longer than the TTL became possible, not that one happened at 10:15.',
    },
    {
      id: 'gc-log',
      kind: 'logs',
      label: 'Read the GC log of rec-a',
      costMinutes: 3,
      reveals: ['gc-log'],
      value: 'supporting',
      rationale:
        'The files for 10:15 have rotated away: the oldest retained line is from 10:44:12. What remains shows a 10.9 s full collection at 11:07 on the same heap, and a liveness probe failure at 10:15:50 points to a stall of the whole process. A GC pause is the most likely explanation of the 12.6 s gap, but the log cannot prove it. The repair and the fix do not depend on which kind of pause it was.',
    },
    {
      id: 'deploys',
      kind: 'deploys',
      label: 'Review recent changes to the reconciler and the stock path',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale:
        'Puts the two older changes side by side: the TTL cut to 6 s three weeks ago and the catalogue cache nine days ago. Either alone would probably not have led here; together they made a pause longer than the lease likely.',
    },
    {
      id: 'harness-replay',
      kind: 'other',
      label: 'Replay the inferred 10:15 timeline in a virtual-clock harness, with and without an epoch check',
      costMinutes: 6,
      reveals: ['harness-replay'],
      value: 'supporting',
      rationale:
        'Turns the inference into a reproduction: with the lease, pause and batch timings from the logs, the late write lands without a check and is rejected with one. Useful for the postmortem and for testing the fix, but the audit table already answers the question during the incident.',
    },
    {
      id: 'replica-lag',
      kind: 'metrics',
      label: 'Check replication lag of the replica the storefront reads',
      costMinutes: 3,
      reveals: ['replica-lag'],
      value: 'misleading',
      rationale:
        'There is a 1.9 s spike at 10:16, exactly when the trouble started, and the storefront started reading the replica three days ago. But order-service confirms against the primary, the lag cleared within a minute, and the counts are still wrong an hour later. A stale read cannot change a stored value.',
    },
    {
      id: 'db-health',
      kind: 'metrics',
      label: 'Check inventory-db for errors, failovers and lost writes',
      costMinutes: 3,
      reveals: ['db-health'],
      value: 'low',
      rationale:
        'Rules out the "the database lost writes" story: no errors, no failover, synchronous commit on. The database did not lose anything; it stored one write too many. The audit table shows that more directly.',
    },
    {
      id: 'wms-feed',
      kind: 'logs',
      label: 'Check whether the WMS delivered the 10:15 movement file twice',
      costMinutes: 3,
      reveals: ['wms-feed'],
      value: 'low',
      rationale:
        'A plausible cause of doubled deltas, and quick to rule out: one delivery, unique movement ids, checksum correct. A duplicate file would also have doubled all 37 batches, not one.',
    },
  ],

  hypotheses: [
    {
      id: 'stale-lease-holder',
      statement:
        'rec-a paused for longer than its lease after checking it; rec-b took the lease and applied batch 7, and rec-a then applied its stale copy, because inventory-db accepts writes without checking the lease epoch.',
      verdict: 'root',
      why: 'The audit shows batch 7 written by rec-b with epoch 418 at 10:15:47.180 and again by rec-a with epoch 417 at 10:15:52.911. rec-a logged nothing for 12.6 s after a successful lease check, which is longer than the 6 s TTL. The batch loop checks ownership in the process before the batch, and the store applies any delta it receives. Every SKU of batch 7 is off by exactly one copy of its delta.',
    },
    {
      id: 'gc-heap-growth',
      statement: 'The catalogue cache filled the heap, and a long G1 full collection likely paused rec-a.',
      verdict: 'contributing',
      why: 'The live set rose from 2.3 GB to 6.9 GB of 8 GB after 5.12.0, and a 10.9 s full collection is on record at 11:07. That makes a pause longer than 6 s likely, and the probe failure at 10:15:50 fits a whole-process stall. But the 10:15 GC log has rotated away, so the pause is inferred, not seen, and a pause of any cause would have had the same effect on unfenced writes.',
    },
    {
      id: 'short-ttl',
      statement: 'The lease TTL was cut from 30 s to 6 s, so a pause of a few seconds was enough to lose the lease.',
      verdict: 'contributing',
      why: 'With the old TTL the lease renewed at 10:15:39.880 would have been valid until 10:16:09.880, and a pause starting at 10:15:40.214 would have had to exceed 29.7 s; with 6 s, 5.7 s was enough. Shorter TTLs make failover faster and make pauses more dangerous. No TTL is safe on its own, because no TTL bounds a pause.',
    },
    {
      id: 'db-lost-writes',
      statement: 'inventory-db lost or reordered writes during the 10:15 run.',
      verdict: 'wrong',
      why: 'No errors, no failover, synchronous commit on, and the audit holds every write with its time. The database stored one batch twice because it was sent twice.',
    },
    {
      id: 'replica-lag',
      statement: 'The storefront read stale counts from a lagging replica, so customers bought stock that was gone.',
      verdict: 'wrong',
      why: 'Orders are confirmed on the primary, where the counts themselves are wrong. The lag peaked at 1.9 s and cleared by 10:17, while short picks continue past 11:00.',
    },
    {
      id: 'wms-duplicate',
      statement: 'The WMS exported or delivered the 10:15 movement file twice.',
      verdict: 'wrong',
      why: 'One delivery with unique movement ids and a matching checksum. A duplicated file would double all 37 batches and come from one writer, not one batch from two writers under two epochs.',
    },
    {
      id: 'clock-skew',
      statement: "rec-b's clock ran ahead, so it took a lease that had not really expired.",
      verdict: 'wrong',
      why: "The expiry is decided by coord-store, which logged it at 10:15:45.880 because no keepalive arrived; rec-b could only acquire after that. rec-a's own renewal failed when it resumed. Clock skew between the instances plays no part.",
    },
  ],

  mitigations: [
    {
      id: 'freeze-verify-repair',
      text: 'Pause the reconciler, hold order confirmation for the 500 batch 7 SKUs, reverse the stale epoch-417 rows from the audit, verify against the WMS bin counts, then release the holds and resume',
      effect: 'resolves',
      why: 'Stops every source of further damage first: no writer can add or replay adjustments, and no order is confirmed against a count that is known to be wrong. The audit names exactly which rows are stale, so the repair is a reversal of 500 known rows, checked against the authoritative bin count before anything is sold again. Throughput comes back last, SKU by SKU, as each is verified.',
      consequence:
        'The reconciler is scaled to 0 at 11:31 and the batch 7 SKUs stop taking orders at 11:34, when 187 lines have been confirmed beyond the bin count. The 500 stale audit rows are reversed after a dry run; 414 SKUs then match the WMS and 86 show negative availability, which is the oversold quantity. DC-2 recounts confirm the WMS figures. Holds are released in two steps, the reconciler resumes with one instance and works through the queued files, and the oversold lines are shipped from DC-1 or cancelled with a refund.',
      evidence: ['after-freeze-repair'],
    },
    {
      id: 'hold-skus-only',
      text: 'Hold order confirmation for the 500 batch 7 SKUs and leave the reconciler running',
      effect: 'reduces',
      why: 'Stops new oversells immediately, which is the most urgent customer harm. But the counts stay wrong, the phantom sold-outs stay on sale as sold out, and both instances keep writing with the same unfenced loop while the heap is still near its limit.',
      consequence:
        'No new lines are confirmed on the batch 7 SKUs. The reconciler keeps applying the 11:30 and later files. The 500 SKUs still differ from the bin count, and the 204 lower SKUs, 100 of them shown as sold out, cannot be sold until somebody repairs them.',
    },
    {
      id: 'restart-job',
      text: 'Restart both reconciler instances and let the next run put the counts right',
      effect: 'harmful',
      why: 'The next run applies only the new movement file; nothing recomputes batch 7, so all 500 SKUs stay wrong and oversells continue. A restart that lands inside a run also kills a writer between its batch commit and its progress row, and the new leader applies that batch again: more stale deltas, from the same missing safeguard.',
      consequence:
        'The instances restart at 11:30:21, during the 11:30 run. The new leader resumes from the progress table. Nothing of the 10:15 file is touched, and batch 2 of the 11:30 file, already committed, is applied a second time under a new epoch. By 11:50 there are 412 more SKUs that differ from the bin count, and lines confirmed beyond the bin count have grown.',
      evidence: ['after-restart'],
    },
    {
      id: 'pitr-restore',
      text: 'Restore inventory-db to a point in time just before 10:15 and replay from there',
      effect: 'harmful',
      why: 'Throws away an hour of correct writes on the primary: every order confirmation, cancellation and later movement file since 10:15, across both warehouses, to undo 500 known rows. It takes the shop down for the restore and leaves orders that exist in order-service with no matching stock decrement.',
      consequence:
        'Order confirmation stops for both warehouses while the restore runs. When inventory-db comes back, its stock levels no longer reflect the orders confirmed since 10:15, and every later movement file has to be applied again by hand.',
    },
    {
      id: 'raise-ttl',
      text: 'Set the lease TTL back to 30 s and roll the reconciler',
      effect: 'neutral',
      why: 'May make the next pause survivable, which is worth doing as an interim measure, but it repairs nothing and does not bound a pause. The 500 SKUs stay wrong and oversells continue.',
      consequence:
        'The reconciler restarts with the longer lease between runs. Counts for the batch 7 SKUs and the oversold lines are unchanged.',
    },
    {
      id: 'read-primary',
      text: 'Point the storefront back at the inventory-db primary',
      effect: 'neutral',
      why: 'Removes a lag that is already near zero. The wrong values are on the primary too.',
      consequence:
        'Storefront availability now reads the primary. The same SKUs show the same wrong counts and short picks continue.',
    },
  ],

  fixes: [
    {
      id: 'fencing-at-store',
      text: 'Fence every write at the store: the lease epoch from each grant travels with the batch, and inventory-db applies it only if the epoch is at least the highest it has accepted, in the same statement',
      quality: 'root',
      why: 'Closes the gap between the check and the write, which no check in the writer can close. The comparison happens where the write lands, in the order writes land, so a writer that paused past its lease is rejected however long the pause. A rejected write means "lease lost": stop, never retry with the same epoch.',
    },
    {
      id: 'idempotent-adjustments',
      text: 'Make adjustments idempotent: a unique key per movement file, warehouse and SKU, and the progress row written in the same transaction as the batch',
      quality: 'defense',
      why: 'A replayed batch then adds nothing, whoever sends it and under whatever epoch, which covers restarts between commit and progress row as well as stale writers. The key must name the business operation, not the writer or the epoch, or two copies under two epochs would both pass.',
    },
    {
      id: 'pause-alerts',
      text: 'Measure GC pauses against the lease: export pause durations, alert when a pause exceeds half the TTL, and ship GC logs off the pod',
      quality: 'defense',
      why: 'Turns a silent precondition into a signal: pauses grew for a week before this incident without anyone seeing them, and the evidence of the one that mattered had rotated away. It also covers lease expiries without a crash, the other sign that a holder paused.',
    },
    {
      id: 'heap-headroom',
      text: 'Give the reconciler heap headroom: size the catalogue cache or move it out of the heap so the live set stays well below the maximum',
      quality: 'defense',
      why: 'Removes the likely cause of the long pauses. It makes the race rarer, not impossible: a VM stall or a throttled container can pause a process just as well.',
    },
    {
      id: 'longer-ttl-recheck',
      text: 'Set the TTL back to 30 s and re-check the lease immediately before each UPDATE',
      quality: 'cosmetic',
      why: 'Shrinks the window and leaves it open. The re-check runs in the same process, before the pause; as Kleppmann puts it, "You cannot fix this problem by inserting a check on the lock expiry just before writing back to storage." And a longer TTL delays failover after a real crash.',
    },
    {
      id: 'absolute-writes',
      text: 'Write absolute counts instead of deltas: the leader computes each SKU’s target and sets `available` to it',
      quality: 'harmful',
      why: 'A stale writer would then overwrite newer state: the target it computed before the pause does not include orders confirmed since, so its late write would put sold units back on sale. Without a fence, absolute writes turn double counting into lost updates.',
    },
  ],

  notesRubric: [
    {
      id: 'interleaving',
      text: 'Reconstructs the interleaving with times: last renewal, pause, expiry, takeover, both writes of batch 7 and their epochs',
      weight: 3,
      level: 'must',
    },
    {
      id: 'store-check',
      text: 'Explains why a check in the writer cannot stop the late write and why the store must compare epochs',
      weight: 3,
      level: 'must',
    },
    {
      id: 'interacting-factors',
      text: 'Shows how heap growth, the shorter TTL and the unfenced writes combined, and that removing the fence gap alone prevents the damage',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'uncertain-evidence',
      text: 'States what is inferred (the pause and its cause) and what is recorded (the two writes), and why the conclusion holds anyway',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'correctness-first',
      text: 'Puts data correctness before throughput: stop writers, hold affected SKUs, repair from records, verify, then resume',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'idempotency-boundary',
      text: 'Separates fencing (is this writer current?) from idempotency (has this adjustment been applied?) and proposes both',
      weight: 2,
      level: 'staff',
    },
  ],

  debrief: {
    narrative:
      'At 10:15:31 the movement file F1015 arrived, larger than usual because DC-2 had posted its morning cycle count. rec-a held the lease and began applying it in batches of 500. Before each batch it asked its own lease client whether it still held the lease. At 10:15:40.100 the answer for batch 7 was yes. It computed the deltas, and then the process stopped.\n\nThe pause itself left no direct record: the GC log for that minute has rotated away. What remains is its outline. rec-a renewed its lease every 2 s until 10:15:39.880 and then not again until 10:15:52.731, a gap of 12.851 s, and logged nothing at all for 12.6 s after its last lease check; the kubelet saw a liveness probe time out at 10:15:50; the heap had been close to full for days, and a 10.9 s full collection is on record at 11:07. A long G1 full collection is the most likely explanation, though not a proven one.\n\nThe lease had been shortened to 6 s three weeks earlier, so it expired at 10:15:45.880. rec-b, polling every second, took it at 10:15:46.400 with epoch 418, read the progress table, saw batches 1 to 6 done and applied batch 7 itself at 10:15:47.180. At 10:15:52.731 rec-a resumed exactly where it had stopped. Its renewal failed, but the batch thread had already passed its check, so it sent batch 7 anyway, and inventory-db applied it at 10:15:52.911. The epoch was written into every audit row and compared with nothing. Only at the next batch did rec-a notice it had lost the lease, and it logged a tidy handover.\n\nEvery SKU of batch 7 now carried its delta twice. 296 SKUs showed stock that did not exist, and order-service, which checks only that a unit is available, sold it: 146 lines by 11:20. 204 SKUs showed less than the shelf held, and 100 of them were shown as sold out. The next runs could not fix it, because each run applies only its own file.\n\nThree conditions had to meet: a heap that made long pauses likely, a lease short enough for a pause to outlast it, and a store that accepted a write from a holder whose lease had expired. Only the third is a safety property; the other two only changed how likely the race was.',
    idealPath: ['reconciler-logs', 'adjustment-audit', 'lease-config', 'jvm-heap', 'deploys'],
    alternativePaths: [
      {
        steps: ['sku-compare', 'adjustment-audit', 'reconciler-logs', 'lease-config', 'gc-log'],
        note: 'Starting from the data: the mismatch is exactly one batch, the audit shows that batch written twice under two epochs, and the logs and loop explain how. Reading the GC log instead of the heap graph leads to the same contributing factor, with the same uncertainty.',
      },
    ],
    prevention:
      '- Treat a lease as advisory unless the resource checks an epoch. For every store a lease holder writes to, ask what rejects a late write; here the answer was nothing.\n- Carry the lease epoch with every write and make the store compare it in the same statement, for example a fence row updated with `max_epoch <= $epoch` in the same transaction as the batch.\n- Key every adjustment by its business operation (movement file, warehouse, SKU) and write progress in the same transaction, so that replays from restarts or stale writers add nothing.\n- Choose the TTL for failover time and treat pauses as unbounded. When a TTL is shortened, ask what the longest observed pause is, and check it against the heap and container limits.\n- Export GC pause durations, alert on pauses relative to the TTL and on lease expiries without a crash, and keep GC logs somewhere that outlives rotation.\n- Rehearse the race: a test harness on a virtual clock that pauses the holder between check and write should fail without the fence and pass with it.\n- Study: the lesson on leases and fencing tokens (distributed-leases-and-fencing), the Code Lab exercise exercise-py-lease-fencing, and the concepts coordination-basics and garbage-collection.',
    interviewAngle:
      'This incident tests whether you can reason about correctness under partial evidence. Weak answers blame the database, the replica or the WMS, or restart the job and wait. Strong answers find one batch written twice under two epochs, reconstruct the pause from the gaps in the logs, and explain why a check in the writer cannot help: it happens before the pause. They stop writers and sales of the affected SKUs before repairing, repair from the audit and verify against the warehouse, and only then restore throughput. They name the fix precisely: an epoch from every lease grant, compared at the store in the same statement, plus idempotent adjustments for the replays fencing does not cover. Staff-level candidates also discuss how a TTL change and a cache change, each reasonable, combined into a safety failure no one reviewed as one.',
  },

  references: [
    {
      title: 'How to do distributed locking (Kleppmann, 2016)',
      url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html',
      kind: 'article',
    },
    {
      title: 'The Chubby lock service for loosely-coupled distributed systems (Burrows, OSDI 2006)',
      url: 'https://www.usenix.org/legacy/events/osdi06/tech/full_papers/burrows/burrows_html/',
      kind: 'paper',
      locator: 'Section 2.4, Locks and sequencers',
    },
    {
      title: 'The java Command, JDK 21: Enable Logging with the JVM Unified Logging Framework',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html',
      kind: 'official',
      locator: 'Enable Logging with the JVM Unified Logging Framework (output options filecount and filesize)',
    },
    { title: 'JEP 271: Unified GC Logging', url: 'https://openjdk.org/jeps/271', kind: 'official' },
    {
      title: 'PostgreSQL 17 documentation: Transaction Isolation, Read Committed',
      url: 'https://www.postgresql.org/docs/17/transaction-iso.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: Data-Modifying Statements in WITH',
      url: 'https://www.postgresql.org/docs/17/queries-with.html',
      kind: 'official',
    },
  ],

  lab: {
    startingHypotheses: [
      'The reconciler applied some adjustments twice.',
      'The database lost or reordered writes during the 10:15 run.',
      'The storefront read stale counts from a lagging replica.',
      'The WMS sent the 10:15 movement file twice, or with wrong quantities.',
      'Two reconciler instances believed they were the leader at the same time.',
      'A bug in order-service confirms orders without enough stock.',
    ],
    misleading: [
      {
        exhibit: 'status-1120',
        explanation:
          'Every run succeeded, both pods have run for nine days without a restart and the lease has a single holder. All of that is true and none of it is about correctness: a run reports success when its batches commit, and the stale batch committed as well. A pause does not restart a pod.',
      },
      {
        exhibit: 'replica-lag',
        explanation:
          'The lag spike at 10:16 coincides with the start of the trouble, and the storefront moved to the replica three days ago, which makes a stale-read story attractive. The spike is the write burst of run F1015 itself. Orders are confirmed on the primary, and the wrong counts are on the primary.',
      },
      {
        exhibit: 'reconciler-log',
        explanation:
          'Only one line of this key exhibit misleads: rec-a\'s 10:15:53.681 "leadership lost, stopping run", which reads like a clean handover by a well-behaved client. It is printed after rec-a\'s stale batch 7 was applied. The rest of the exhibit is the evidence: the 12.6 s silence before it and the second "batch 7/37 applied" with epoch 417.',
      },
      {
        exhibit: 'gc-log',
        explanation:
          'The retained GC log starts at 10:44:12, so it neither shows nor rules out a pause at 10:15. Missing evidence is not evidence of absence, and the 10.9 s full collection at 11:07 is not proof for 10:15 either. The two writes of batch 7 are recorded; the pause is inferred.',
      },
    ],
    recovery: {
      signals:
        'Before releasing any hold: zero rows in the audit with a lower epoch landing after a higher one for the same batch; all 500 batch 7 SKUs equal to the WMS bin count, or negative by exactly the oversold quantity; recounts in DC-2 agreeing with the WMS. After release: short picks back to 0 or 1 per quarter hour, no SKU shown sold out while the bin has stock, and a fresh sample of SKUs from the later files with zero differences. While the reconciler runs unfenced, keep it at one instance and watch lease expiries and pause durations.',
      rootCause:
        'Pausing the job, holding the SKUs and repairing them removes the damage, not the cause. The store still accepts writes from an expired holder, the adjustments are still deltas without an idempotency key, the heap is still near its limit and the TTL is still 6 s. Running a single instance with a 30 s TTL lowers the odds until the fence ships; a rolling restart or a second instance would bring the race back. Fencing at the store and idempotent adjustments are what make it impossible.',
    },
    rubric: {
      evidence: [
        {
          id: 'find-double-write',
          text: 'Finds batch 7 written twice by two owners under two epochs in the audit, with the lower epoch landing second',
          weight: 3,
          level: 'must',
        },
        {
          id: 'reconstruct-pause',
          text: 'Infers the pause from the renewal gap, the probe failure and the write times, and says that the GC log does not cover it',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'scope-damage',
          text: 'Confirms the damage is exactly batch 7 by comparing with the WMS bin counts and sampling other batches',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'discount-decoys',
          text: 'Rules out replica lag, lost writes and a duplicate file from their own evidence and does not keep pursuing them',
          weight: 1,
          level: 'must',
        },
      ],
      reasoning: [
        {
          id: 'check-before-write-gap',
          text: 'Explains why the ownership check before the batch and the failed renewal could not stop the late write',
          weight: 3,
          level: 'must',
        },
        {
          id: 'combine-factors',
          text: 'Explains how heap growth and the 6 s TTL made the race likely and why only the unfenced store made it harmful',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'why-next-run-fails',
          text: 'Explains why the next run cannot repair the counts and how a restart can replay a committed batch',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reject-absolute-writes',
          text: 'Explains why switching to absolute writes without a fence would turn double counting into lost updates',
          weight: 2,
          level: 'staff',
        },
      ],
      recovery: [
        {
          id: 'stop-writers-first',
          text: 'Stops the reconciler and holds the affected SKUs before repairing anything',
          weight: 3,
          level: 'must',
        },
        {
          id: 'repair-from-records',
          text: 'Repairs from the audit rows with owner and epoch, and verifies against the WMS as the authoritative count',
          weight: 3,
          level: 'must',
        },
        {
          id: 'throughput-last',
          text: 'Releases holds only for verified SKUs and resumes the reconciler with a reduced risk until the fence ships',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'handle-oversold',
          text: 'Deals with the orders already oversold: re-source or cancel, and decide before promised dispatch dates',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    postmortem: {
      contributing:
        '- The reconciler checked lease ownership in its own process before each batch, and inventory-db applied whatever arrived. The lease epoch was recorded in the audit and compared with nothing.\n- Adjustments were deltas with no idempotency key, and the progress row was written in a separate statement, so any replay doubled a batch.\n- The lease TTL was cut from 30 s to 6 s to fail over faster after a node drain, without a check against the longest observed pause.\n- The catalogue cache in 5.12.0 raised the live set to about 6.9 GB of an 8 GB heap, which makes long G1 full collections likely on 2 CPUs.\n- GC pause durations were not exported, and GC logs lived on the pod with a retention of well under an hour.',
      detection:
        'Nothing alerted on the write itself. The first signal was physical: short picks in DC-2, about 40 minutes after the first oversold line was confirmed, because picking runs about 35 minutes behind confirmation. Every run reported success, the pods never restarted and the lease had one holder, so all technical dashboards were green. An alert on lease expiries without a crash, on audit rows whose epoch is lower than one already applied, or on GC pauses relative to the TTL would each have pointed at the problem within a minute.',
      actions:
        '- Fence every stock write: the lease epoch travels with the batch and inventory-db applies it only if it is at least the highest accepted, in the same statement. Owner: inventory platform team. Verified by the virtual-clock harness and a pause injected in staging.\n- Key adjustments by movement file, warehouse and SKU, and write progress in the same transaction. Owner: inventory platform team.\n- Export GC pause durations, alert when a pause exceeds half the TTL and on lease expiries without a crash, and ship GC logs off the pod. Owner: SRE.\n- Bring the live set well below the heap maximum, or move the catalogue cache off the heap. Owner: reconciler owners.\n- Until the fence ships, run one reconciler instance with a 30 s TTL and no rolling restarts during runs. Owner: incident commander, recorded as a temporary decision.\n- Add a review question for lease and TTL changes: what is the longest pause, and what rejects a late write?',
    },
  },

  leadership: {
    roles: [
      {
        role: 'incident-commander',
        responsibilities: [
          'Decide that data correctness comes before throughput: writers stopped and affected SKUs held before any repair',
          'Keep the decision log: what was held, when, on what evidence, and what would widen the scope',
          'Set the update cadence for commerce operations, support and executives',
        ],
        constraints: [
          'Does not change production directly',
          'Holding 500 SKUs stops sales and needs the business owner to agree first',
        ],
      },
      {
        role: 'operations-lead',
        responsibilities: [
          'Suspend the reconciler schedule and scale both instances to 0, then confirm no writer except order-service',
          'Apply and later release the order hold for the batch 7 SKUs',
          'Prepare the repair from the audit rows, run it as a dry run first, and verify against the WMS',
        ],
        constraints: [
          'No repair statement runs without a dry run and a second engineer reading it',
          'Does not restart or resume the reconciler until the repair is verified',
          'One production change at a time',
        ],
      },
      {
        role: 'communications-lead',
        responsibilities: [
          'Update commerce operations, support and executives on the agreed cadence',
          'Draft the message to customers with oversold orders once the business owner has chosen re-source or cancel',
        ],
        constraints: [
          'Every figure comes from an exhibit or the operations lead, with its time',
          'No dispatch date is promised for an oversold order before re-sourcing is confirmed',
        ],
      },
      {
        role: 'scribe',
        responsibilities: [
          'Record the epochs, times and exact statements run, with who reviewed them',
          'Record every hold placed and released, with the SKU count',
        ],
        constraints: ['Records observations and decisions, not who is at fault'],
      },
      {
        role: 'subject-matter-expert',
        responsibilities: [
          'The reconciler owner explains the lease client, epochs and progress table',
          'The DBA reviews the forensic query and the repair statement',
          'The DC-2 shift lead organises recounts of the SKUs the repair touches',
        ],
        constraints: ['Advise the operations lead; make no production change on their own'],
      },
      {
        role: 'business-owner',
        responsibilities: [
          'Agree to stop selling the 500 SKUs until they are verified',
          'Decide for each oversold line between shipping from DC-1, a delay and a cancellation with refund',
        ],
        constraints: [
          'No customer order is confirmed against stock that has not been verified',
          'Customers with an oversold order hear from us before their promised dispatch date',
        ],
      },
    ],
    stakeholders: [
      {
        audience: 'engineering',
        needs:
          'The current hypothesis, who changes what, the exact scope of the hold and the signals that would widen it.',
        cadence: '15 minutes in the incident channel',
      },
      {
        audience: 'product',
        needs:
          'Commerce operations: the DC-2 shift lead needs to know which bins to recount and which picks to stop; inventory accounting needs to know which stock records are wrong, by how much, and when they will be corrected; the e-commerce product owner needs to know which products are off sale and for how long.',
        cadence: '30 minutes, and at once when holds are placed or released',
      },
      {
        audience: 'support',
        needs:
          'Which customers and orders are affected, what to tell them, what they may offer, and what not to promise. Also how to answer customers who see a product as sold out.',
        cadence: '30 minutes',
      },
      {
        audience: 'executives',
        needs:
          'Size and trend of the customer and financial impact, the decision to stop sales of some products and its cost, and when they will hear again.',
        cadence: '60 minutes, or at once if the scope widens',
      },
      {
        audience: 'customers',
        needs:
          'Only the customers with an oversold order, contacted individually through support with what happened to their order and what we will do. There is no outage to put on the status page.',
        cadence: 'once, when the business owner has decided, and again if anything changes',
      },
    ],
    impactData: [
      {
        id: 'stale-skus',
        label: 'SKUs whose batch 7 delta was applied twice',
        value: 500,
        unit: 'SKUs',
        exhibit: 'adjustment-audit',
      },
      {
        id: 'phantom-units',
        label: 'Units shown in inventory-db that are not on the shelf (296 SKUs)',
        value: 2353,
        unit: 'units',
        exhibit: 'sku-mismatch',
      },
      {
        id: 'missing-units',
        label: 'Units on the shelf that inventory-db does not show (204 SKUs)',
        value: 965,
        unit: 'units',
        exhibit: 'sku-mismatch',
      },
      {
        id: 'oversold-lines',
        label: 'Order lines confirmed beyond the bin count, 10:15:53 to 11:20',
        value: 146,
        unit: 'order lines (1 unit each)',
        exhibit: 'orders-affected',
      },
      {
        id: 'oversold-skus',
        label: 'SKUs with oversold lines at 11:20',
        value: 75,
        unit: 'SKUs',
        exhibit: 'orders-affected',
      },
      {
        id: 'oversold-rate',
        label: 'Oversold lines confirmed 11:05 to 11:20',
        value: 39,
        unit: 'order lines per 15 minutes',
        exhibit: 'orders-affected',
      },
      {
        id: 'oversold-value',
        label: 'Value of the oversold lines at 11:20',
        value: 6128.1,
        unit: 'EUR',
        exhibit: 'orders-affected',
      },
      {
        id: 'shown-sold-out',
        label: 'SKUs shown sold out while the bin has stock, at 11:20',
        value: 100,
        unit: 'SKUs',
        exhibit: 'orders-affected',
      },
      {
        id: 'sold-out-demand',
        label: 'Normal sales of the SKUs shown sold out (76 since 10:16, 100 at 11:20)',
        value: 222,
        unit: 'units per hour for the 100; 147 for the 76',
        exhibit: 'orders-affected',
      },
      {
        id: 'short-picks',
        label: 'Short picks in DC-2, 10:45 to 11:20',
        value: 58,
        unit: 'order lines',
        exhibit: 'warehouse-exceptions',
      },
    ],
    priorities: {
      decision:
        'At 11:20 the cause is understood and the damage is scoped to 500 SKUs, but oversold lines are still being confirmed at about 39 per 15 minutes and 100 products are wrongly shown as sold out. The leads must choose how to recover, and in what order to restore sales.',
      options: [
        {
          id: 'freeze-then-repair',
          text: 'Pause the reconciler, hold the 500 SKUs, repair from the audit, verify against the WMS, then release and resume',
          tradeoff:
            'Every order taken from now on is correct and the repair runs on data nobody else is writing. Costs about an hour without sales of 500 products, on top of the sales already lost to the phantom sold-outs, and needs the business owner and support briefed first.',
        },
        {
          id: 'repair-live',
          text: 'Keep selling and keep the reconciler running, and correct the 500 SKUs with SQL while orders flow',
          tradeoff:
            'Feels faster and stops no sales. But oversells continue until the statement runs, the correction races with live order decrements and the next reconciler run, and a mistake in a statement on a live table is hard to see and harder to undo.',
        },
        {
          id: 'restart-and-wait',
          text: 'Restart the reconciler and let the next run put the counts right',
          tradeoff:
            'No decision needed and no sales stopped. Nothing is repaired, because each run applies only its own file; oversells continue, and a restart during a run can replay a committed batch.',
        },
      ],
      constraints: [
        'No customer order is confirmed against stock that has not been verified',
        'Stop every writer before repairing; no repair while the reconciler can write',
        'Repair from recorded writes and the WMS bin count, never from what the numbers should probably be',
        'Restore sales last, and only for SKUs that have been verified',
      ],
    },
    escalation: [
      {
        when: 'Before holding the 500 SKUs',
        to: 'The business owner for commerce operations, and the support lead',
        why: 'Stopping sales of 500 products on purpose is a business decision, and support must be ready for customers who find them unavailable.',
      },
      {
        when: 'Now: customer orders have been confirmed for stock that does not exist',
        to: 'The executive on call, and inventory accounting',
        why: 'Oversold orders are commitments to customers and wrong stock records affect the books. Both need an owner above the incident before the repair changes the records.',
      },
      {
        when: 'If verification finds wrong SKUs outside batch 7, or the audit shows another lower epoch landing after a higher one',
        to: 'The incident commander, who widens the hold and informs the executive on call',
        why: 'The scope assumption that justified holding only 500 SKUs no longer holds, and so neither do the figures in the last updates.',
      },
      {
        when: 'If an oversold line cannot be shipped from DC-1 before its promised dispatch date',
        to: 'The business owner, who decides between delay and cancellation with refund',
        why: 'It is a promise to a customer that engineering cannot keep or break on its own.',
      },
    ],
    referenceUpdates: [
      {
        id: 'commerce-ops-1124',
        audience: 'product',
        at: '11:24',
        whatHappened:
          'At 10:15 a reconciler fault applied one batch of DC-2 stock adjustments twice. 500 SKUs have wrong counts in inventory-db: 296 show more than the shelf holds, 204 show less.',
        impact:
          'By 11:20, 146 order lines had been confirmed for stock that is not there, 56 of them already picked short, and 100 products show as sold out although DC-2 has them. The WMS bin counts are correct; inventory-db is wrong for these 500 SKUs only.',
        currentState:
          'Understood and scoped, not yet contained: about 39 more lines are oversold every 15 minutes. Nothing else in DC-2 or DC-1 is affected.',
        actions:
          'The business owner agreed at 11:23 that the 500 SKUs stop taking orders until verified: in the next ten minutes we pause the reconciler and place that hold. DC-2: please hold picks for the SKUs on the list we are sending and recount them, starting with the oversold ones. Inventory accounting: corrections will come from our audit records, verified against your WMS counts, with a list of every row changed.',
        nextUpdate: '11:45, or at once when the hold is in place',
        unknowns:
          'Whether the oversold lines can be covered from DC-1 stock. When the products return to sale: we expect within about an hour, but will not release a SKU before it is verified.',
        annotation:
          'Commerce operations has work to do, so the update tells each part what to do and what data to trust. It names the scope precisely, because the scope is what lets them keep the rest of DC-2 running.',
        alternatives: [
          {
            text: '"Stock data in DC-2 may be unreliable; please be careful."',
            whyWorse:
              'Unactionable and too wide: the warehouse cannot tell which bins to recount, and accounting cannot tell which records to distrust, so they may stop far more than 500 SKUs.',
          },
          {
            text: '"rec-a resumed after a GC pause and wrote batch 7 with stale epoch 417 because there is no fencing."',
            whyWorse:
              'Accurate for engineers and useless here: no list, no action, no statement of which numbers are right.',
          },
        ],
      },
      {
        id: 'support-1126',
        audience: 'support',
        at: '11:26',
        whatHappened:
          'A stock-update fault this morning made some products look available when they were not, and others look sold out when they were not.',
        impact:
          'Since 10:16 about 150 order lines have been accepted for products we do not have in DC-2, and we expect 180 to 220 by the time these products are off sale. Some of these customers will be contacted. Separately, about 100 products have shown as sold out by mistake.',
        currentState:
          'Within the next ten minutes the affected products go temporarily off sale while we correct the counts.',
        actions:
          'We are checking each affected order against stock in our other warehouse. You will get the list of affected orders and an approved message by 12:45. Until then, if a customer asks, say their order is being checked and they will hear from us today.',
        nextUpdate: '12:10',
        unknowns:
          'Which orders can still be shipped on time and which will be cancelled. Do not promise delivery dates or compensation yet.',
        annotation:
          'Support needs to know which customers may call, what they can say now, and what they must not promise. It gives a range, not a count, because the count is still moving.',
        alternatives: [
          {
            text: '"Tell customers it was a database glitch and their order will ship normally."',
            whyWorse:
              'Wrong on both counts: the database did not fail, and some orders will not ship. Support would have to take it back.',
          },
          {
            text: 'Wait until the list of affected orders is final before saying anything to support.',
            whyWorse:
              'Customers with short-picked orders are already being contacted by the warehouse; support would meet them unprepared.',
          },
        ],
      },
      {
        id: 'executives-1128',
        audience: 'executives',
        at: '11:28',
        whatHappened:
          'A stock-reconciliation fault at 10:15 applied one batch of warehouse adjustments twice, so 500 products in DC-2 have had wrong stock counts since then.',
        impact:
          '146 order lines were accepted for stock we do not have by 11:20; by the time the products are off sale we expect about 180 to 220 lines worth about EUR 7,700 to 9,300. These customers need to be re-sourced or refunded. About 100 products are wrongly shown as sold out, roughly 190 to 290 lost unit sales by 11:34. No other warehouse or product is affected.',
        currentState:
          'The cause is understood and the damage is scoped to these 500 products. We are containing it now: the job is being paused and the products taken off sale.',
        actions:
          'We chose correctness over sales: the products stay off sale until each count is verified against the warehouse, which we expect to take under an hour. Commerce operations is deciding between shipping from DC-1 and cancelling for each oversold order. Until the permanent fix ships, the job runs as one reconciler instance with a 30 s lease, so the same fault cannot recur tonight.',
        nextUpdate: '12:30',
        unknowns:
          "How many oversold orders can be shipped from DC-1; the exact lost-sales figure; whether inventory accounting needs a correction in today's stock valuation.",
        annotation:
          'Executives need the size in customers and money, the decision with its cost (lost sales while products are held), what stops it recurring tonight, and when they will hear again. Ranges with their basis, not precise-looking numbers.',
        alternatives: [
          {
            text: '"A minor data issue affected a small number of products; resolved."',
            whyWorse:
              'Hides customer commitments that cannot be kept and claims a resolution that has not happened. When refunds start, trust in incident updates goes with it.',
          },
          {
            text: 'Lead with lease TTLs, GC pauses and fencing tokens.',
            whyWorse: 'Buries the business facts and the decision under mechanism that executives cannot act on.',
          },
        ],
      },
      {
        id: 'customers-1245',
        audience: 'customers',
        at: '12:45',
        whatHappened:
          'When you ordered this morning, our system showed an item as in stock at the warehouse that ships your order. It was not, because of an error in our stock records.',
        impact: 'Your order cannot be shipped from that warehouse as planned.',
        currentState:
          'For most orders we have found the item in another warehouse. Your order is one of them and will ship by its original date, or: we could not find the item and have cancelled that line and refunded it in full.',
        actions:
          'You do not need to do anything. The refund, if any, appears on your payment method within a few days. Reply to this message if you would rather cancel the whole order.',
        nextUpdate: 'Only if anything changes for your order.',
        unknowns: 'None for this order.',
        annotation:
          'A message to each affected customer, not a public notice: there was no outage. It says what happened to their order in plain words, takes responsibility without technical excuses, and says exactly what happens next. The two versions are chosen per order by support.',
        alternatives: [
          {
            text: '"Due to unforeseen technical issues, your order may be delayed."',
            whyWorse:
              'Vague and possibly false: some orders will not be delayed but cancelled. The customer learns nothing they can plan around.',
          },
          {
            text: 'Cancel the lines silently and let the refund notification explain it.',
            whyWorse:
              'Customers discover the cancellation from their bank or an automated email and contact support angry; it costs more trust than the honest message.',
          },
        ],
      },
    ],
    referenceImpact: {
      estimates: [
        {
          id: 'oversold-at-hold',
          label: 'Order lines oversold by the time the hold is in place',
          low: 183,
          high: 222,
          unit: 'order lines',
          arithmetic:
            '146 lines oversold by 11:20 (orders affected), growing at 39 per 15 minutes (the 11:05 to 11:20 figure). Low, hold in place at 11:34: 146 + 39 × 14/15 = 146 + 36.4, rounded up to 183. High, if the hold slips to 11:49: 146 + 39 × 29/15 = 146 + 75.4, rounded up to 222. In hindsight the hold at 11:34 left 187, slightly above the low end, because the rate was still rising.',
        },
        {
          id: 'oversold-value',
          label: 'Value of the oversold lines',
          low: 7700,
          high: 9300,
          unit: 'EUR',
          arithmetic:
            'Average value of an oversold line at 11:20: EUR 6,128.10 / 146 = EUR 41.97. Low: 183 × 41.97 = 7,681, rounded to 7,700. High: 222 × 41.97 = 9,318, rounded to 9,300. This is revenue at risk of refund, not a loss: lines shipped from DC-1 keep their revenue.',
        },
        {
          id: 'customers-to-contact',
          label: 'Customers with an oversold order',
          low: 146,
          high: 222,
          unit: 'customers',
          arithmetic:
            'High: one customer per oversold line, 222 at the high end of lines. Low: 183 lines with up to 1.25 oversold lines per affected order, 183 / 1.25 = 146.4, rounded down to 146.',
        },
        {
          id: 'lost-unit-sales',
          label: 'Unit sales lost to products wrongly shown as sold out, 10:15:53 to 11:34',
          low: 191,
          high: 289,
          unit: 'units',
          arithmetic:
            'Time from 10:15:53 to 11:34 is 1.30 hours. Low: the 76 SKUs sold out since 10:16 normally sell 147 units per hour: 147 × 1.30 = 191. High: as if all 100 SKUs sold out at 11:20 had been unavailable the whole time, 222 units per hour × 1.30 = 289. After 11:34 the hold keeps all 500 SKUs off sale until verified, which adds to the loss by design.',
        },
      ],
      assumptions: [
        'Each order line is one unit, as the orders exhibit states',
        'An affected order holds 1 to 1.25 oversold lines',
        'The oversell rate of 11:05 to 11:20 continues until the hold',
        'Only batch 7 is affected, as the audit and the samples show',
        'Lost sales ignore customers who bought a substitute product or came back later',
      ],
    },
    rubric: [
      {
        id: 'correctness-before-throughput',
        criterion: 'Logs the decision to put data correctness before throughput, with its cost',
        looksLike:
          'The decision log says that the 500 SKUs are held and the reconciler stopped before any repair, names the lost sales this costs, and says what evidence would widen or end the hold.',
      },
      {
        id: 'scope-from-evidence',
        criterion: 'Scopes the hold from recorded evidence, not from a guess',
        looksLike:
          'The hold covers the SKUs the audit and the WMS comparison identify, with the sample that justifies leaving the rest of DC-2 on sale.',
      },
      {
        id: 'impact-range-with-arithmetic',
        criterion: 'States customer and financial impact as ranges with arithmetic and assumptions',
        looksLike:
          'Oversold lines, value at risk, customers to contact and lost sales, each with a low and a high end computed from the exhibits.',
      },
      {
        id: 'update-fits-audience',
        criterion: 'Each update answers the six questions in its audience’s terms',
        looksLike:
          'Recount lists and trusted data sources for commerce operations, what to say and not promise for support, money and the decision for executives, and an individual message for affected customers instead of a status page.',
      },
      {
        id: 'escalate-before-hold',
        criterion: 'Escalates the deliberate stop of sales and the oversold orders before acting',
        looksLike:
          'The business owner agrees to the hold, support is briefed, and the executive on call and inventory accounting hear about oversold orders before the records are changed.',
      },
      {
        id: 'owned-follow-ups',
        criterion: 'Follow-up actions are owned and verifiable',
        looksLike:
          'Fencing verified by the virtual-clock harness and an injected pause in staging; idempotent adjustments; pause alerts tested by a forced long GC; the temporary single-instance decision has an owner and an end date.',
      },
      {
        id: 'blameless-language',
        criterion: 'Updates and the log are blameless',
        looksLike:
          'The TTL change and the catalogue cache are described as reasonable decisions whose combination nobody reviewed, not as somebody’s mistake.',
      },
    ],
  },

  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: '8e06d1a9920cf3d3',
    limitations:
      'New incident (P7B.4) reviewed by an independent model against Kleppmann (2016), the Chubby paper, JDK 21 GC logging and PostgreSQL 17 docs; deterministic virtual-clock repro and PostgreSQL 17.6 conditional-write runs rerun; timeline and impact arithmetic recomputed; findings applied and re-reviewed. Leadership is self-assessed rehearsal. No human review.',
  },
})
