import { code, defineIncident } from '@/content/define'

/**
 * Part 7B, P7B.4 (Wave 1): a hot partition caused by key skew, in a Python consumer service.
 * Exhibit labels: `local-repro` is observed (Kafka 4.1.0, confluent-kafka 2.16.2). The production
 * exhibits are synthetic but consistent: their related numbers are derived in
 * docs/verification/part7b/incidents/incident-kafka-hot-partition-consistency.py, and key
 * placements are the real murmur2 partitions of the keys named. Two counts in
 * `after-add-partitions` (18,940 and 312) are illustrative and marked so in the exhibit.
 */
export default defineIncident({
  id: 'incident-kafka-hot-partition',
  rev: 1,
  title: 'Telemetry rollups fall behind while most consumers sit idle',
  module: 'kafka',
  subtopic: 'consumers',
  difficulty: 'advanced',
  tags: ['hot-partition', 'key-skew', 'partitions', 'consumer-lag', 'consumer-group', 'ordering', 'diagnosis'],

  alert:
    '**Lag alert, 06:10 UTC:** consumer group `fleet-rollup` on topic `device-telemetry` has had a total lag above 1,000,000 records for 5 minutes (currently 2,160,000 and rising). Support has two tickets from fleet customers whose dashboards stopped updating at about 06:00.',

  context: {
    summary:
      "`telemetry-gateway` receives readings from about 1.2 million trucks, trailers and cold-chain sensors of about 1,800 tenants and publishes them to `device-telemetry` (24 partitions), keyed by **tenant id** so that one consumer sees all of a tenant's readings. The gateway is a Java service using the Kafka 3.8 producer with the default partitioner. `fleet-rollup` is a Python 3.12 service using confluent-kafka: 12 pods, one single-threaded consumer process each, about 0.5 ms of CPU per record (parse, update in-memory aggregates, write in batches), so one process handles about 2,000 records per second. It writes per-tenant minute rollups and the latest state of each device to PostgreSQL, and raises temperature alarms for cold-chain devices. Customer dashboards and usage billing read those tables. Brokers run Apache Kafka 3.8 on three nodes; the consumers use the classic group protocol with the default range assignment.",
    graph: {
      nodes: [
        { id: 'devices', kind: 'client', label: 'Devices (about 1.2 M)', pos: [0, 140] },
        { id: 'gateway', kind: 'service', label: 'telemetry-gateway', instances: 6, pos: [200, 140] },
        { id: 'kafka', kind: 'kafka', label: 'Kafka: device-telemetry (24 partitions)', pos: [420, 140] },
        { id: 'rollup', kind: 'worker', label: 'fleet-rollup (12 pods, Python)', instances: 12, pos: [660, 140] },
        { id: 'pg', kind: 'sql-db', label: 'PostgreSQL (rollups, device state)', pos: [880, 60] },
        { id: 'dash', kind: 'service', label: 'dashboard-api and billing', pos: [880, 220] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, lag exporter', pos: [420, 290] },
      ],
      edges: [
        { id: 'e1', from: 'devices', to: 'gateway', kind: 'sync', label: 'HTTPS / MQTT bridge' },
        { id: 'e2', from: 'gateway', to: 'kafka', kind: 'async-publish', label: 'key = tenant id' },
        { id: 'e3', from: 'kafka', to: 'rollup', kind: 'consume', label: 'group fleet-rollup' },
        { id: 'e4', from: 'rollup', to: 'pg', kind: 'sync', label: 'rollups, device state' },
        { id: 'e5', from: 'dash', to: 'pg', kind: 'sync', label: 'reads' },
        { id: 'e6', from: 'mon', to: 'kafka', kind: 'observes' },
      ],
    },
  },

  timeline: [
    {
      at: 'Yesterday 16:40',
      text: 'fleet-rollup 4.12.0 deployed: confluent-kafka 2.5.3 to 2.6.1 and a new Python base image.',
    },
    { at: '06:00', text: 'Total lag of group fleet-rollup starts to climb. Nobody notices yet.' },
    { at: '06:04', text: 'Total lag crosses 1,000,000 records.' },
    { at: '06:10', text: 'Lag alert fires. On-call engineer paged.' },
    { at: '06:11', text: 'Broker dashboard shows one broker at 63% CPU against about 36% on the other two.' },
    { at: '06:12', text: 'A colleague suggests doubling fleet-rollup to 24 pods "until the lag is gone".' },
  ],

  evidence: [
    {
      category: 'kafka-metrics',
      caption:
        'Total lag of group fleet-rollup and the produce rate of the topic, from the lag exporter and broker metrics. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'group-lag',
        kind: 'series',
        title: 'Group fleet-rollup on device-telemetry',
        xLabel: 'minutes after 05:50',
        unit: 'records (lag) / records per second (rate)',
        series: [
          {
            name: 'total lag',
            points: [
              [0, 2400],
              [5, 2400],
              [10, 2400],
              [12, 434400],
              [15, 1082400],
              [20, 2162400],
            ],
          },
          {
            name: 'records in per second (topic)',
            points: [
              [0, 10080],
              [5, 10080],
              [9, 10080],
              [10, 14400],
              [15, 14400],
              [20, 14400],
            ],
          },
        ],
        markers: [{ x: 20, label: 'alert', kind: 'alert' }],
        thresholds: [{ y: 1000000, label: 'alert threshold (5 minutes above)' }],
      },
    },
    {
      category: 'resources',
      caption:
        'CPU of the three Kafka brokers. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'broker-cpu',
        kind: 'series',
        title: 'Broker CPU',
        xLabel: 'minutes after 05:50',
        unit: '% of node',
        measure: 'percentage',
        series: [
          {
            name: 'kafka-1',
            points: [
              [0, 31],
              [5, 32],
              [10, 35],
              [15, 36],
              [20, 35],
            ],
          },
          {
            name: 'kafka-2',
            points: [
              [0, 38],
              [5, 37],
              [10, 61],
              [15, 63],
              [20, 63],
            ],
          },
          {
            name: 'kafka-3',
            points: [
              [0, 33],
              [5, 32],
              [10, 36],
              [15, 37],
              [20, 36],
            ],
          },
        ],
        markers: [{ x: 20, label: 'alert', kind: 'alert' }],
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Output of the consumer-groups tool at 06:12. Member ids are shortened. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'describe-output',
        kind: 'code',
        language: 'plaintext',
        title: 'kafka-consumer-groups --describe --group fleet-rollup',
        command: 'kafka-consumer-groups.sh --bootstrap-server kafka-1:9092 --describe --group fleet-rollup',
        code: code`
          GROUP        TOPIC            PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG      CONSUMER-ID                       HOST          CLIENT-ID
          fleet-rollup device-telemetry 0          41997904        41998095        191      fleet-rollup-7d9c4-b2kq1-6c1e…    /10.42.1.17   fleet-rollup-7d9c4-b2kq1
          fleet-rollup device-telemetry 1          43282589        43282662        73       fleet-rollup-7d9c4-b2kq1-6c1e…    /10.42.1.17   fleet-rollup-7d9c4-b2kq1
          fleet-rollup device-telemetry 2          42551510        42551704        194      fleet-rollup-7d9c4-h7wzn-0a93…    /10.42.2.31   fleet-rollup-7d9c4-h7wzn
          fleet-rollup device-telemetry 3          42988124        42988324        200      fleet-rollup-7d9c4-h7wzn-0a93…    /10.42.2.31   fleet-rollup-7d9c4-h7wzn
          fleet-rollup device-telemetry 4          43328170        43436270        108100   fleet-rollup-7d9c4-q8m2v-f417…    /10.42.3.8    fleet-rollup-7d9c4-q8m2v
          fleet-rollup device-telemetry 5          38790747        41274847        2484100  fleet-rollup-7d9c4-q8m2v-f417…    /10.42.3.8    fleet-rollup-7d9c4-q8m2v
          fleet-rollup device-telemetry 6          41054976        41055230        254      fleet-rollup-7d9c4-tx4dd-91b0…    /10.42.1.44   fleet-rollup-7d9c4-tx4dd
          fleet-rollup device-telemetry 7          42967997        42968103        106      fleet-rollup-7d9c4-tx4dd-91b0…    /10.42.1.44   fleet-rollup-7d9c4-tx4dd
          fleet-rollup device-telemetry 8          43310059        43310158        99       fleet-rollup-7d9c4-zc5lp-3d27…    /10.42.2.9    fleet-rollup-7d9c4-zc5lp
          fleet-rollup device-telemetry 9          41804010        41804233        223      fleet-rollup-7d9c4-zc5lp-3d27…    /10.42.2.9    fleet-rollup-7d9c4-zc5lp
          fleet-rollup device-telemetry 10         42972250        42972428        178      fleet-rollup-7d9c4-m3rt8-b85c…    /10.42.3.22   fleet-rollup-7d9c4-m3rt8
          fleet-rollup device-telemetry 11         43305159        43305320        161      fleet-rollup-7d9c4-m3rt8-b85c…    /10.42.3.22   fleet-rollup-7d9c4-m3rt8
          fleet-rollup device-telemetry 12         42665500        42665703        203      fleet-rollup-7d9c4-v9jfe-27d4…    /10.42.1.63   fleet-rollup-7d9c4-v9jfe
          fleet-rollup device-telemetry 13         41631632        41631731        99       fleet-rollup-7d9c4-v9jfe-27d4…    /10.42.1.63   fleet-rollup-7d9c4-v9jfe
          fleet-rollup device-telemetry 14         41635777        41635950        173      fleet-rollup-7d9c4-k1nsw-e06a…    /10.42.2.50   fleet-rollup-7d9c4-k1nsw
          fleet-rollup device-telemetry 15         42635284        42635513        229      fleet-rollup-7d9c4-k1nsw-e06a…    /10.42.2.50   fleet-rollup-7d9c4-k1nsw
          fleet-rollup device-telemetry 16         41063319        41063530        211      fleet-rollup-7d9c4-p6yhb-58f2…    /10.42.3.37   fleet-rollup-7d9c4-p6yhb
          fleet-rollup device-telemetry 17         41268487        41268567        80       fleet-rollup-7d9c4-p6yhb-58f2…    /10.42.3.37   fleet-rollup-7d9c4-p6yhb
          fleet-rollup device-telemetry 18         43479201        43479251        50       fleet-rollup-7d9c4-w2cgu-c9a1…    /10.42.1.29   fleet-rollup-7d9c4-w2cgu
          fleet-rollup device-telemetry 19         42263369        42263608        239      fleet-rollup-7d9c4-w2cgu-c9a1…    /10.42.1.29   fleet-rollup-7d9c4-w2cgu
          fleet-rollup device-telemetry 20         41129822        41130072        250      fleet-rollup-7d9c4-j8ekr-4b6d…    /10.42.2.14   fleet-rollup-7d9c4-j8ekr
          fleet-rollup device-telemetry 21         42129917        42130078        161      fleet-rollup-7d9c4-j8ekr-4b6d…    /10.42.2.14   fleet-rollup-7d9c4-j8ekr
          fleet-rollup device-telemetry 22         43494336        43494560        224      fleet-rollup-7d9c4-d4vxa-a372…    /10.42.3.51   fleet-rollup-7d9c4-d4vxa
          fleet-rollup device-telemetry 23         42625526        42625748        222      fleet-rollup-7d9c4-d4vxa-a372…    /10.42.3.51   fleet-rollup-7d9c4-d4vxa
        `,
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Records appended and records consumed per partition, 06:10 to 06:15, from broker and lag-exporter metrics; consumed rates from committed-offset deltas, ±10%. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'partition-rates',
        kind: 'table',
        title: 'Per-partition rates, device-telemetry, group fleet-rollup',
        columns: ['Partition', 'Records in per second', 'Consumed per second', 'Lag change per second', 'Owner pod'],
        rows: [
          [3, 400, 400, '0', 'h7wzn'],
          [4, 400, 250, '+150', 'q8m2v'],
          [5, 5200, 1750, '+3,450', 'q8m2v'],
          [6, 400, 400, '0', 'tx4dd'],
          ['Each of the other 20', 400, 400, '0', 'two per pod'],
          ['Topic total', 14400, 10800, '+3,600', '12 pods'],
        ],
        caption:
          'The busiest of the other partitions takes in 412 records per second, the quietest 389. Before 06:00 partition 5 took in 880 per second.',
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Keys of 5,000 records read from partition 5 at 06:16, counted with sort and uniq. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'key-sample',
        kind: 'code',
        language: 'bash',
        title: 'Key frequency on partition 5',
        command:
          'kafka-console-consumer.sh --bootstrap-server kafka-1:9092 --topic device-telemetry --partition 5 --offset latest --max-messages 5000 --property print.key=true --property print.value=false | sort | uniq -c | sort -rn',
        code: code`
             4615 t-4413
                9 t-0061
                8 t-0009
                8 t-0263
                7 t-0017
                7 t-0081
          (61 more tenants with 1 to 7 records each)
          Processed a total of 5000 messages

          # The same command on partition 6 for comparison: 5000 records from 63 tenants, the largest with 2.4%
        `,
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Readings received per second by telemetry-gateway for its three largest tenants. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'tenant-ingest',
        kind: 'series',
        title: 'telemetry-gateway: readings per second, top tenants',
        xLabel: 'minutes after 05:50',
        unit: 'readings per second',
        measure: 'rate',
        series: [
          {
            name: 't-4413',
            points: [
              [0, 480],
              [5, 480],
              [9, 480],
              [10, 4800],
              [15, 4800],
              [20, 4800],
            ],
          },
          {
            name: 't-0882',
            points: [
              [0, 31],
              [5, 32],
              [10, 31],
              [15, 30],
              [20, 31],
            ],
          },
          {
            name: 't-1207',
            points: [
              [0, 26],
              [5, 27],
              [10, 26],
              [15, 25],
              [20, 26],
            ],
          },
        ],
        markers: [{ x: 20, label: 'alert', kind: 'alert' }],
      },
    },
    {
      category: 'resources',
      caption:
        'CPU of the fleet-rollup pods (one consumer process each, limit one core), averaged over five minutes. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'pod-cpu',
        kind: 'table',
        title: 'fleet-rollup pod CPU, % of the one-core limit',
        columns: ['Pod', 'Partitions', '05:50 to 05:55', '06:10 to 06:15'],
        rows: [
          ['fleet-rollup-7d9c4-q8m2v', '4, 5', 64, 99],
          ['Each of the other 11 pods', 'two each', 40, 40],
        ],
        caption: 'Memory is flat on every pod. No restarts, no errors in the logs.',
      },
    },
    {
      category: 'code',
      caption:
        'The consumer loop and the two writes of fleet-rollup (simplified; batching and metrics omitted). Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'consumer-code',
        kind: 'code',
        language: 'python',
        title: 'fleet_rollup/consumer.py',
        code: code`
          consumer = Consumer({"group.id": "fleet-rollup", "enable.auto.commit": True, **settings.kafka})
          consumer.subscribe(["device-telemetry"])

          while running:
              msg = consumer.poll(1.0)
              if msg is None or msg.error():
                  continue
              r = decode(msg.value())                     # tenant, device, seq, ts, readings
              window = rollups.window(r.tenant, r.ts // 60)
              window.add(r)                               # count, sums, max, min
              if crossed_threshold(last_temp.get(r.device), r.temp_c, r.device):
                  alarms.publish(r.device, r.temp_c, r.ts)
              last_temp[r.device] = r.temp_c
              device_state.stage(r)
              for w in rollups.closed_windows(grace_s=30):
                  db.flush_window(w)
              device_state.flush_if_due()

          # db.py
          FLUSH_WINDOW = """
              INSERT INTO tenant_minute_rollup (tenant_id, minute, readings, temp_sum, temp_max)
              VALUES (%s, %s, %s, %s, %s)
              ON CONFLICT (tenant_id, minute) DO UPDATE
              SET readings = EXCLUDED.readings, temp_sum = EXCLUDED.temp_sum, temp_max = EXCLUDED.temp_max"""
          UPSERT_STATE = """
              INSERT INTO device_state (device_id, seq, reported_at, temp_c, battery)
              VALUES (%s, %s, %s, %s, %s)
              ON CONFLICT (device_id) DO UPDATE
              SET seq = EXCLUDED.seq, reported_at = EXCLUDED.reported_at,
                  temp_c = EXCLUDED.temp_c, battery = EXCLUDED.battery"""
        `,
      },
    },
    {
      category: 'deploys',
      caption:
        'Deployments in the last 72 hours across the services in this flow. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Deployment history',
        entries: [
          {
            at: 'Tue 10:15',
            service: 'dashboard-api',
            version: '7.3.2',
            summary: 'Tooltip formatting on the fleet map',
          },
          {
            at: 'Yesterday 16:40',
            service: 'fleet-rollup',
            version: '4.12.0',
            summary: 'confluent-kafka 2.5.3 to 2.6.1; base image python:3.12.7-slim',
          },
        ],
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Broker and topic health at two points in time. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'broker-health',
        kind: 'table',
        title: 'Kafka cluster (3 brokers) and topic device-telemetry',
        columns: ['Metric', '05:55', '06:15'],
        rows: [
          ['UnderReplicatedPartitions (cluster)', 0, 0],
          ['Leader elections in the last hour', 0, 0],
          ['Produce request total time p99 (ms)', 6, 7],
          ['Request handler average idle (kafka-2)', '0.84', '0.71'],
          ['Bytes in per second (kafka-2, leader of partition 5)', '1.8 MB', '4.0 MB'],
          ['Leader of partition 5', 'kafka-2', 'kafka-2'],
          ['Group fleet-rollup: member count, rebalances in the last hour', '12, 0', '12, 0'],
        ],
      },
    },
    {
      category: 'logs',
      caption:
        'Observed output of a local reproduction on Apache Kafka 4.1.0 with confluent-kafka 2.16.2, scaled down: 6 partitions, 1,000 readings per second, one tenant (t-017) sending 60%, Python consumers capped at 400 records per second each. Not the production cluster. Exhibit data: observed.',
      exhibit: {
        id: 'local-repro',
        kind: 'code',
        language: 'plaintext',
        title: 'Local reproduction (observed, Kafka 4.1.0): 3, then 6, then 7 consumers',
        command: 'python docs/verification/part7b/incidents/kafka-hot-partition/exp-hot-partition.py',
        code: code`
          # 3 consumers, t = 50 s (excerpt of kafka-consumer-groups --describe)
          PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG    CLIENT-ID
          2          17498           32446           14948  agg-2
          3          1342            2473            1131   agg-2
          4          2395            2512            117    agg-3
          # per-partition rates from offset deltas, 3 consumers
          PARTITION  IN/s  CONSUMED/s  LAG-CHANGE/s
          2          654   404         +250
          3          50    32          +18
          # scaled to 6 consumers at t = 50 s: one partition each
          2          650   434         +215
          # scaled to 7 consumers at t = 100 s
          {"client": "agg-7", "event": "assigned", "partitions": []}
          2          645   416         +230
          # 7 consumers, t = 149 s
          2          57464           96966           39502  agg-3
          # key sample of partition 2: t-017 2761 of 3000 (92.0%)
          # topic altered 6 -> 12 partitions: t-017 before: 2 after: 2; 17 of 24 tenant keys moved
          # salted (t-017#<crc32(device) mod 12>), 6 consumers: lag change per partition +4 to +12/s
        `,
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Lag of partitions 4 and 5 after fleet-rollup was scaled from 12 to 24 pods at 06:40. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-scale-out',
        kind: 'series',
        title: 'Group fleet-rollup with 24 pods',
        xLabel: 'minutes after 05:50',
        unit: 'records',
        series: [
          {
            name: 'partition 5 lag',
            points: [
              [50, 8280100],
              [52, 8664100],
              [55, 9240100],
              [60, 10200100],
              [65, 11160100],
              [70, 12120100],
            ],
          },
          {
            name: 'partition 4 lag',
            points: [
              [50, 360100],
              [52, 168100],
              [55, 100],
              [60, 100],
              [65, 100],
              [70, 100],
            ],
          },
        ],
        markers: [{ x: 50, label: '24 pods, one partition each', kind: 'config' }],
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'device-telemetry after its partition count was raised from 24 to 48 at 06:40, and a check of the device_state table at 07:00. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-add-partitions',
        kind: 'table',
        title: 'device-telemetry, 24 to 48 partitions',
        columns: ['Observation', 'Value'],
        rows: [
          ['Partition of t-4413, before and after', '5 and 5'],
          ['Tenant keys whose partition changed', '927 of 1,801'],
          [
            'Lag of partition 5 at 07:00 (12 pods; its owner now also has partitions 4, 6 and 7)',
            '12,330,100 and growing',
          ],
          [
            'Moved tenants whose old partition (4 or 5) still had a backlog',
            '70 tenants (43 from partition 4, 27 from partition 5)',
          ],
          [
            'device_state rows whose seq went down between 06:45 and 07:00',
            '18,940 (illustrative), all on devices of those 70 tenants',
          ],
          [
            'Temperature alarms raised and cleared again within 2 minutes, 06:40 to 07:00',
            '312 (illustrative; previous day, same period: 4)',
          ],
        ],
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Lag of partition 5 and the highest lag among the partitions that receive t-4413 buckets, after the salting change and the scale-out to 24 pods at 06:40. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-salting',
        kind: 'series',
        title: 'Group fleet-rollup after salting t-4413 over 8 device buckets',
        xLabel: 'minutes after 05:50',
        unit: 'records',
        series: [
          {
            name: 'partition 5 lag',
            points: [
              [50, 8280100],
              [52, 8664100],
              [60, 7896100],
              [70, 6936100],
              [80, 5976100],
              [90, 5016100],
              [100, 4056100],
              [110, 3096100],
              [120, 2136100],
              [130, 1176100],
              [140, 216100],
              [145, 100],
            ],
          },
          {
            name: 'highest lag on a bucket partition',
            points: [
              [50, 240],
              [52, 260],
              [60, 410],
              [70, 380],
              [80, 395],
              [90, 402],
              [100, 370],
              [110, 388],
              [120, 391],
              [130, 377],
              [140, 399],
              [145, 384],
            ],
          },
        ],
        markers: [
          { x: 50, label: 'consumer and gateway changes deployed; 24 pods', kind: 'deploy' },
          { x: 52, label: 'gateway override active for t-4413', kind: 'config' },
        ],
      },
    },
  ],

  initialEvidence: ['group-lag', 'broker-cpu'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'describe-group',
      label: 'Describe the consumer group: lag and owner of every partition',
      costMinutes: 3,
      reveals: ['describe-output'],
      kind: 'broker',
      value: 'key',
      rationale:
        'The total lag is not spread over the group: 2,484,100 records on partition 5 and 108,100 on partition 4, both owned by pod q8m2v, against 50 to 254 on each of the other 22. All 12 members are present and each owns two partitions, so this is not a missing or rebalancing consumer.',
    },
    {
      id: 'partition-rates',
      label: 'Compare records in and records consumed per partition',
      costMinutes: 4,
      reveals: ['partition-rates'],
      kind: 'metrics',
      value: 'key',
      rationale:
        'Separates the three causes that look alike on a group graph. Partition 5 takes in 5,200 records per second, 13 times the others, and its owner consumes 1,750 while also serving partition 4, so its consumer is working flat out, not stuck. The other partitions take in 400 and keep up. Before 06:00 partition 5 took in 880: the input changed, not the consumers.',
    },
    {
      id: 'key-sample',
      label: 'Sample the keys of the lagging partition',
      costMinutes: 5,
      reveals: ['key-sample'],
      kind: 'other',
      value: 'key',
      rationale:
        'Names the key: t-4413 is 4,615 of 5,000 records (92%) on partition 5, while partition 6 has no key above 2.4%. A key always maps to one partition, so this one tenant decides the load of partition 5.',
    },
    {
      id: 'tenant-ingest',
      label: 'Check the gateway ingest rate of the largest tenants',
      costMinutes: 3,
      reveals: ['tenant-ingest'],
      kind: 'metrics',
      value: 'supporting',
      rationale:
        'Shows the trigger and its timing: t-4413 went from 480 to 4,800 readings per second at 06:00, a tenfold step, while the next tenants stayed flat. Nothing on our side changed at 06:00. It is also the number to take to the account team.',
    },
    {
      id: 'consumer-code',
      label: 'Read the consumer loop and its database writes',
      costMinutes: 4,
      reveals: ['consumer-code'],
      kind: 'config',
      value: 'supporting',
      rationale:
        'Needed before choosing a remedy, not for the diagnosis. The loop is single-threaded and CPU-bound, so threads would not raise its throughput. The temperature alarm compares each reading with the previous one of the same device, and the device-state upsert overwrites without looking at `seq`: both need per-device order. The rollup upsert replaces the row for (tenant, minute), which is correct only while one consumer computes the whole minute of a tenant.',
    },
    {
      id: 'pod-cpu',
      label: 'Check CPU of the fleet-rollup pods',
      costMinutes: 2,
      reveals: ['pod-cpu'],
      kind: 'metrics',
      value: 'supporting',
      substitutes: 'partition-rates',
      rationale:
        'Confirms from another side that one consumer is saturated (q8m2v at 99% of its core) while the other eleven sit at 40%. Cheap, but it does not say why; the per-partition view does.',
    },
    {
      id: 'deploys',
      label: 'Review recent deployments in this flow',
      costMinutes: 2,
      reveals: ['deploy-history'],
      kind: 'deploys',
      value: 'low',
      rationale:
        'The only recent change to the consumer is the library upgrade, 13 hours before the lag started, and nothing was deployed at 06:00. It is worth two minutes to rule out, and the per-partition picture already rules it out: a client regression would slow every consumer, not one partition.',
    },
    {
      id: 'broker-health',
      label: 'Check broker health: replication, request latency, handler load',
      costMinutes: 4,
      reveals: ['broker-health'],
      kind: 'broker',
      value: 'low',
      rationale:
        'kafka-2 is busier because it leads partition 5 and so takes all of the extra produce traffic. Produce latency is unchanged, nothing is under-replicated and the group has not rebalanced. The broker is a second place where the skew shows, not the cause.',
    },
    {
      id: 'client-changelog',
      label: 'Read the confluent-kafka 2.6 changelog for consumer regressions',
      costMinutes: 6,
      reveals: [],
      kind: 'other',
      value: 'misleading',
      rationale:
        "The upgrade is the one change you can point to, so it is tempting. The consumer upgraded yesterday afternoon, the lag began at 06:00, and 22 partitions consumed through the same library keep up. The client does not decide where records go: the gateway's partitioner does.",
    },
    {
      id: 'scale-and-watch',
      label: 'Scale fleet-rollup to 24 pods and watch the lag for ten minutes',
      costMinutes: 8,
      reveals: [],
      kind: 'other',
      value: 'misleading',
      rationale:
        'A group lag graph invites more consumers. Each partition has exactly one owner in the group, so partition 5 gets at most one 2,000-per-second process however many pods run. Its lag keeps growing, and the experiment costs a quarter of the budget.',
    },
    {
      id: 'reproduce',
      label: 'Reproduce the skew locally with a single broker and Python consumers',
      costMinutes: 12,
      reveals: ['local-repro'],
      kind: 'other',
      value: 'supporting',
      rationale:
        'It does reproduce: one partition with 60% of the records grows its lag by 215 to 250 records per second with 3, 6 and 7 consumers, the seventh gets no partition, and salting levels the partitions. It is a useful way to test a salting scheme later; during the incident it costs 40% of the budget to confirm what the describe output and the rates already show.',
    },
  ],

  hypotheses: [
    {
      id: 'hot-key',
      statement:
        "One tenant's traffic (t-4413, about 4,800 records per second under one key) all lands on partition 5, and the single consumer that can own that partition processes about 2,000 per second, so its lag grows while the rest of the group idles.",
      verdict: 'root',
      why: "The describe output puts 96% of the lag on partition 5. That partition takes in 5,200 records per second against 400 elsewhere; its owner runs at 99% CPU and consumes 1,750. 92% of its records carry the key t-4413, and t-4413 stepped from 480 to 4,800 readings per second at 06:00. 5,200 − 1,750 = 3,450 records per second of lag growth, which with partition 4's 150 matches the 3,600 per second of the total.",
    },
    {
      id: 'tenant-surge',
      statement: 'A large tenant suddenly sends ten times more readings than before.',
      verdict: 'contributing',
      why: 'This is the trigger, and it is organic: the customer moved its fleet from a 10-second to a 1-second reporting interval. The same volume spread over many keys would have been easy: the group has 24,000 records per second of capacity against 14,400. It is harmful only because the key puts all of it on one partition.',
    },
    {
      id: 'group-capacity',
      statement: 'Twelve consumers are too few for the traffic; the group needs more pods.',
      verdict: 'wrong',
      why: 'The group is at 60% of its capacity, 22 partitions keep up, and eleven pods sit at 40% CPU. A uniform shortage would raise lag on every partition. In a consumer group one partition has one owner, so extra pods cannot share partition 5.',
    },
    {
      id: 'client-upgrade',
      statement: 'The confluent-kafka 2.6.1 upgrade introduced a consumer regression.',
      verdict: 'wrong',
      why: 'It was deployed 13 hours before the lag started. Every pod runs it and 22 partitions are consumed normally. The upgrade was in the consumer; partition placement is chosen by the producer in the gateway, which did not change.',
    },
    {
      id: 'broker-overload',
      statement: 'kafka-2 is overloaded and slows the consumers that fetch from it.',
      verdict: 'wrong',
      why: 'kafka-2 is busier because it leads partition 5 and receives its extra produce traffic. Produce p99 is 7 ms, handler idle is 0.71 and nothing is under-replicated. The consumer of partition 5 is limited by its own CPU at 99%, not by fetches.',
    },
    {
      id: 'stuck-record',
      statement: 'A malformed record is blocking partition 5.',
      verdict: 'wrong',
      why: 'A stuck partition would show a consumed rate near zero and an idle consumer. Partition 5 is consumed at 1,750 records per second by a consumer at 99% CPU; its offsets advance, just more slowly than records arrive.',
    },
  ],

  mitigations: [
    {
      id: 'salt-by-device',
      text: 'Store rollup partials per (tenant, minute, bucket) with replace semantics, summed at read, and guard the device-state upsert by seq, then key t-4413 at the gateway as t-4413#(crc32(device) mod 8) and scale fleet-rollup to 24 pods to drain the backlog',
      effect: 'resolves',
      why: "The 8 bucket keys hash to partitions 20, 4, 2, 16, 23, 9, 18 and 10: 600 records per second each, so the busiest partition takes 1,000 against a capacity of 2,000, and none goes to partition 5. Bucketing by device keeps every device on one bucket, so per-device order, which the alarms need, still holds; only per-tenant order across buckets is lost, which nothing needs once each bucket's minute is its own row and readers sum the rows. Adding partials into one row would not be safe: auto-commit and rebalances redeliver records, and an additive upsert would count them twice in usage and billing, whereas replacing a per-bucket row with a recomputed value is idempotent. At the cut-over a device's older readings are still in partition 5 while newer ones arrive on its bucket, so the seq guard is what stops the device state from going back in time. With a pod of its own, partition 5 drains its 8.7 million records at 1,600 per second, in about 90 minutes. Any other producer of these keys, such as a Python backfill tool on confluent-kafka, must set `partitioner=murmur2_random`: librdkafka's default, consistent_random (CRC32), puts t-4413 on partition 15, so the same key would land on two partitions and per-device order would break.",
      consequence:
        "fleet-rollup is redeployed at 06:40 with rollup rows keyed by (tenant_id, minute, bucket), readers summing the buckets, and `WHERE device_state.seq < EXCLUDED.seq`, and with 24 pods. At 06:42 the gateway's per-tenant key override for t-4413 takes effect.",
      evidence: ['after-salting'],
    },
    {
      id: 'scale-out',
      text: 'Scale fleet-rollup from 12 to 24 pods',
      effect: 'neutral',
      why: 'Partition 4 gets its own consumer and drains in about 4 minutes, which helps the 84 tenants on it. Partition 5 still has one owner, now with the whole 2,000 records per second to itself, so its lag grows by 3,200 per second instead of 3,450. Beyond 24 pods the extra ones would receive no partition at all.',
      consequence:
        'Twelve more pods start and join the group at 06:40. After one rebalance every pod owns one partition.',
      evidence: ['after-scale-out'],
    },
    {
      id: 'add-partitions',
      text: 'Raise device-telemetry from 24 to 48 partitions',
      effect: 'harmful',
      why: 't-4413 hashes to partition 5 with 48 partitions too, so the hot key is exactly where it was. Meanwhile 927 of 1,801 tenant keys move. Existing records are not moved, so for the 70 moved tenants whose old partition had a backlog, new readings are processed minutes to over an hour before older ones: device state goes back in time and alarms fire and clear on stale readings. Partitions cannot be removed afterwards.',
      consequence:
        'At 06:40 `kafka-topics --alter --partitions 48` is run on device-telemetry. The gateway and the consumers pick up the new partitions within a few minutes.',
      evidence: ['after-add-partitions'],
    },
    {
      id: 'dedicated-topic',
      text: 'Route t-4413 to a dedicated topic with its own consumer group, still keyed by tenant id',
      effect: 'reduces',
      why: 'It isolates the 66 other tenants on partition 5: once the gateway routes t-4413 away, partition 5 receives 400 records per second. It does not split the key: the dedicated topic puts all 4,800 readings per second on one partition and one consumer at 2,000, so t-4413 falls behind by 2,800 per second there. The neighbours also wait for the 8.3 million records already queued ahead of them in partition 5, because a partition is consumed in order.',
    },
    {
      id: 'speed-up',
      text: 'Enable the batched-write and fast JSON parsing build of fleet-rollup to cut processing to about 0.3 ms per record',
      effect: 'reduces',
      why: "One process then handles about 3,330 records per second, so partition 5's owner consumes about 2,920 of its 5,200 and the lag grows by about 2,300 per second instead of 3,450. Worth doing, but the input of one partition is still above what one process can do. Threads would not help: the loop is CPU-bound Python, and the order of records within a device must be kept.",
    },
    {
      id: 'random-salt',
      text: 'Key t-4413 at the gateway with a random suffix 0 to 7 on every record, right now',
      effect: 'harmful',
      why: "It spreads the load, but each device's readings now go to eight partitions and eight consumers: the alarm compares readings out of order, device state is overwritten by older readings, and every minute of t-4413 is computed in eight pieces that overwrite each other in `tenant_minute_rollup`, so its usage and dashboards show about one eighth of the real count.",
    },
    {
      id: 'reset-offsets',
      text: "Reset the group's offset on partition 5 to latest to clear the backlog",
      effect: 'harmful',
      why: 'The lag graph drops and about 8 million readings are never aggregated: usage for billing is lost for t-4413 and the 66 other tenants on partition 5, and the lag grows again at 3,450 per second because the cause is untouched.',
    },
    {
      id: 'rollback-client',
      text: 'Roll fleet-rollup back to 4.11 (confluent-kafka 2.5.3)',
      effect: 'neutral',
      why: 'The library does not decide partition placement and was not slow. The rollback restarts every pod, which costs a rebalance, and changes nothing about partition 5.',
    },
  ],

  fixes: [
    {
      id: 'key-by-device-bucket',
      text: 'Key by the smallest ordering scope actually needed: device-level buckets for large tenants (tenant#bucket(device)), with per-bucket rollup partials (replace semantics, idempotent under redelivery) summed downstream',
      quality: 'root',
      why: "The defect is a key whose ordering scope (the whole tenant) is far wider than what the processing needs (one device), so one customer's growth decides the load of one partition. Device-level buckets keep per-device order, spread a large tenant over many partitions, and make tenant totals a merge of partials, which counts, sums, minimums and maximums allow. Percentiles would need mergeable sketches. Each partial is replaced, not incremented, so a redelivered record cannot be counted twice. Every producer of the key must use the same partitioner (murmur2; `murmur2_random` in librdkafka clients).",
    },
    {
      id: 'seq-guard',
      text: 'Make the order-sensitive writes check the device sequence number: device state only moves forward, alarms ignore readings older than the last one',
      quality: 'defense',
      why: "Any change of key or partition count reorders a device's readings at the boundary. With a seq guard the device state cannot go back in time, whatever the partitioning, and late readings still count in rollups.",
    },
    {
      id: 'per-partition-alerts',
      text: 'Alert on the maximum lag over partitions, expressed in time, and on the share of the top key per partition',
      quality: 'defense',
      why: 'The total lag crossed its threshold only at 06:04 and the alert waited five more minutes. Partition 5 alone was a minute behind within seconds of 06:00, and a top-key share above, say, 25% on any partition would have flagged t-4413 when its rate first rose.',
    },
    {
      id: 'hot-tenant-isolation',
      text: 'Give tenants above a set share their own topic or consumer group, keyed by device, through a routing table in the gateway',
      quality: 'defense',
      why: "Contains the blast radius: a large tenant's surge can no longer delay the small tenants that share its partition. It costs a second pipeline and a routing table to operate, so it suits a handful of tenants, not all of them.",
    },
    {
      id: 'more-partitions-permanent',
      text: 'Create the topic with 96 partitions next time so that there is more room',
      quality: 'cosmetic',
      why: 'More partitions thin out the small tenants but never split one key: t-4413 would still be on one partition with one consumer. On an existing keyed topic the change also breaks per-key order at the moment it is made.',
    },
    {
      id: 'unordered-pool',
      text: 'Hand records from poll() to a thread pool of 16 workers with no ordering, committing as soon as they are queued',
      quality: 'harmful',
      why: 'CPU-bound Python threads share one interpreter lock, so throughput barely changes. Readings of a device are processed out of order, which breaks the alarms and the device state, and offsets committed before processing lose queued records on any crash or rebalance.',
    },
  ],

  notesRubric: [
    {
      id: 'per-partition',
      text: 'Reads the lag per partition and names partition 5 and its owner, instead of the group total',
      weight: 3,
      level: 'must',
    },
    {
      id: 'arithmetic',
      text: 'Does the arithmetic: 5,200 in against 1,750 consumed gives +3,450 per second, while the group is at 60% of its capacity',
      weight: 2,
      level: 'must',
    },
    {
      id: 'one-owner',
      text: 'Explains why more consumers and more partitions cannot split one key',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'trigger-vs-cause',
      text: "Separates the trigger (the tenant's tenfold surge) from the cause (a key scoped to the whole tenant)",
      weight: 2,
      level: 'senior',
    },
    {
      id: 'ordering',
      text: 'States which order the processing really needs (per device) and how salting keeps or breaks it',
      weight: 2,
      level: 'staff',
    },
    {
      id: 'rollup-merge',
      text: 'Notices that the rollup upsert replaces rows and would undercount once a tenant is split',
      weight: 1,
      level: 'staff',
    },
  ],

  debrief: {
    narrative:
      "`telemetry-gateway` keys every reading by tenant id, and the Java producer's default partitioner hashes the key with murmur2 modulo the number of partitions. Every reading of tenant t-4413 therefore goes to partition 5, and in a consumer group a partition is read by exactly one member. For years that was harmless: the largest tenant sent about 5% of the traffic, and partition 5 took in 880 records per second against the 2,000 that one Python consumer process can handle.\n\nAt 06:00 the customer switched its fleet from a 10-second to a 1-second reporting interval. t-4413 went from 480 to 4,800 readings per second, and partition 5 from 880 to 5,200. The pod that owns partitions 4 and 5 hit 99% of its core and split its 2,000 records per second between them, about 1,750 to partition 5 and 250 to partition 4, so partition 5 fell behind by 3,450 records per second and partition 4 by 150. The other 22 partitions kept taking in 400 and kept up, and eleven pods sat at 40% CPU. The group as a whole was at 60% of its capacity.\n\nThe group lag graph only showed a sum that was rising. Broker CPU pointed at kafka-2, which leads partition 5 and so took all of the extra traffic, and yesterday's client library upgrade offered a convenient suspect. Neither explains why one partition, and only one, had a consumer running flat out while its input was 13 times that of the others.\n\nThe remedies that come to mind first do not split a key. A 13th to 24th pod gives partition 5 at most one owner with a whole core. A 48-partition topic leaves t-4413 on partition 5 and moves half of the other tenants, reordering every one of them that had a backlog. The key has to change, and the ordering it carries has to be stated: the processing needs per-device order, not per-tenant order, so device-level buckets spread the tenant without breaking anything that matters, provided the rollup stores idempotent per-bucket partials that readers sum, and the device state checks sequence numbers across the cut-over.",
    idealPath: ['describe-group', 'partition-rates', 'key-sample', 'tenant-ingest', 'consumer-code'],
    alternativePaths: [
      {
        steps: ['describe-group', 'pod-cpu', 'key-sample', 'tenant-ingest', 'consumer-code'],
        note: 'Pod CPU shows the one saturated consumer as well as the rates do, though without the input numbers. The key sample then explains the saturation.',
      },
    ],
    prevention:
      "- Choose the partition key for the smallest ordering scope the processing needs, and write that scope down next to the key.\n- Watch the top keys by share on each partition, and the largest tenants' rates, so that a surge is seen before it saturates a consumer.\n- Alert on the maximum lag over partitions in time, not only on the group total.\n- Make order-sensitive writes check sequence numbers, so that a repartitioning or a key change cannot move state backwards.\n- Treat partition-count changes on keyed topics as migrations, with a cut-over plan, not as a scaling knob.",
    interviewAngle:
      'A classic follow-up to "consumer lag is high" is "and adding consumers did not help". Strong answers ask for the lag per partition straight away, compare the input and consumed rates of the lagging partition, and sample its keys. They explain that one partition has one owner in a group and that more partitions do not split one key, and they quantify the gap. Then they move to the design: what order the data really needs, how a salted or finer key keeps that order, what has to change downstream when one logical key becomes several (merging partial aggregates, sequence checks), and how to drain the backlog that is already queued behind the hot key.',
  },

  references: [
    {
      title: 'Apache Kafka documentation: producer configuration (partitioner.class, partitioner.ignore.keys)',
      url: 'https://kafka.apache.org/42/configuration/producer-configs/',
      kind: 'official',
    },
    {
      title: 'Apache Kafka source: BuiltInPartitioner (murmur2 hash of the serialized key for keyed records)',
      url: 'https://github.com/apache/kafka/blob/trunk/clients/src/main/java/org/apache/kafka/clients/producer/internals/BuiltInPartitioner.java',
      kind: 'official',
    },
    {
      title: 'Apache Kafka documentation: design (semantic partitioning; one consumer per partition in a group)',
      url: 'https://kafka.apache.org/42/design/design/',
      kind: 'official',
    },
    {
      title:
        'Apache Kafka documentation: basic operations (managing consumer groups; modifying topics: adding partitions)',
      url: 'https://kafka.apache.org/42/operations/basic-kafka-operations/',
      kind: 'official',
    },
    {
      title: 'KIP-480: Sticky Partitioner (changes only records without a key)',
      url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-480%3A+Sticky+Partitioner',
      kind: 'spec',
    },
    {
      title: 'KIP-794: Strictly Uniform Sticky Partitioner ("do not affect partitioning for keyed messages")',
      url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-794%3A+Strictly+Uniform+Sticky+Partitioner',
      kind: 'spec',
    },
    {
      title:
        'librdkafka configuration: partitioner (default consistent_random, CRC32; murmur2_random is Java-compatible)',
      url: 'https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md',
      kind: 'official',
    },
    {
      title: 'Amazon DynamoDB Developer Guide: using write sharding to distribute workloads evenly',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html',
      kind: 'official',
    },
  ],

  lab: {
    startingHypotheses: [
      'Twelve consumers are too few for the traffic, and the group needs more pods.',
      "Yesterday's confluent-kafka upgrade made the consumers slower.",
      'Broker kafka-2 is overloaded and slows down fetches.',
      'A malformed record is blocking one partition.',
      'One key, probably one large tenant, has made one partition far busier than the others.',
      'A consumer has died or left the group and its partitions are not being read.',
    ],
    misleading: [
      {
        exhibit: 'group-lag',
        explanation:
          'A total lag of two million and rising reads as "the group is too slow", and the obvious remedy is more pods. The total hides that 96% of it sits on one partition, while the topic\'s 14,400 records per second are only 60% of what 12 consumers can do.',
      },
      {
        exhibit: 'broker-cpu',
        explanation:
          "kafka-2 jumping from 38% to 63% CPU at 06:00 looks like a broker problem. kafka-2 leads partition 5, so it receives all of t-4413's extra traffic: the broker shows the same skew as the consumer. Produce latency did not change.",
      },
      {
        exhibit: 'deploy-history',
        explanation:
          "The consumer's client library was upgraded yesterday, and it is the only recent change. It went out 13 hours before the lag began, every partition is consumed by the same library, and placement is decided by the gateway's partitioner, not by the consumer.",
      },
    ],
    recovery: {
      signals:
        "Partition 5's input drops to about 400 records per second at 06:42 and its lag falls by about 1,600 per second, reaching normal levels about 90 minutes later, around 08:12. The partitions that receive the 8 buckets take in at most 1,000 per second each and keep their lag in the hundreds. Watch the maximum lag over partitions in time, not the total, and the age of the newest rollup for t-4413 and for the 66 other tenants on partition 5, who wait behind the same backlog. Check that `device_state.seq` never decreases, that alarm flapping is back to its usual rate, and that t-4413's minute rollups after 06:42 match the gateway's count of readings, which shows that all 8 bucket partials are present and summed.",
      rootCause:
        "Salting t-4413 removes today's hot key; the cause is a partition key scoped to the whole tenant. The next tenant to grow, or t-4413 growing past 8 buckets, will do the same, and the gateway override is a hand-made exception. Recovery is complete when the key's ordering scope matches the processing (device-level buckets for large tenants, or keying by device), order-sensitive writes check sequence numbers, rollups are merged from partials, and alerts watch the per-partition maximum and the top-key share.",
    },
    rubric: {
      evidence: [
        {
          id: 'lag-on-one-partition',
          text: 'Cites the describe output: 2,484,100 records of lag on partition 5 and 108,100 on partition 4, one owner, the other 22 near zero',
          weight: 3,
          level: 'must',
        },
        {
          id: 'in-vs-consumed',
          text: 'Uses the per-partition rates: 5,200 in against 1,750 consumed on partition 5, 400 in and 400 consumed elsewhere',
          weight: 2,
          level: 'must',
        },
        {
          id: 'key-share',
          text: 'Identifies t-4413 from the key sample (92% of partition 5) and its tenfold surge at 06:00 from the gateway',
          weight: 2,
          level: 'senior',
        },
      ],
      reasoning: [
        {
          id: 'skew-not-capacity',
          text: 'Distinguishes key skew from a uniform capacity shortage and from a stuck record by the shape of the per-partition rates',
          weight: 2,
          level: 'must',
        },
        {
          id: 'decoys',
          text: 'Explains broker CPU on kafka-2 and the client upgrade as consequences or coincidences, with the evidence for each',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'ordering-scope',
          text: 'Reasons about ordering: the processing needs per-device order, so device buckets are safe and random suffixes are not',
          weight: 2,
          level: 'staff',
        },
      ],
      recovery: [
        {
          id: 'split-the-key',
          text: 'Chooses a remedy that splits the hot key, and rejects more pods and more partitions with the reason',
          weight: 3,
          level: 'must',
        },
        {
          id: 'downstream-changes',
          text: 'Stores rollup partials per (tenant, minute, bucket) with replace semantics, summed at read (idempotent under redelivery), and seq-guards the device-state write before or with the key change',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'keep-backlog',
          text: 'Rejects skipping the backlog: about 8 million readings carry usage and alarms for 67 tenants',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'drain-plan',
          text: 'Plans the drain of the backlog already in partition 5 (a pod of its own, about 1,600 per second, about 90 minutes) and tells the affected tenants',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    postmortem: {
      contributing:
        "- device-telemetry was keyed by tenant id, a wider ordering scope than the processing needed (per device), so the load of a partition followed the size of its largest tenant.\n- The largest tenant grew tenfold in one step when it changed its reporting interval. Nothing in the contract or the gateway limited or flagged such a change.\n- fleet-rollup processes each partition in one CPU-bound Python process, about 2,000 records per second, so one partition's throughput cannot be raised by adding pods.\n- The rollup upsert replaced rows and the device-state upsert ignored `seq`, so the safe remedy needed code changes before the key could be split.\n- Partition 5's owner also owned partition 4, so 84 small tenants fell behind too.",
      detection:
        "The total lag crossed 1,000,000 at 06:04 and the alert required 5 more minutes, so the page came at 06:10, ten minutes after partition 5 started to fall behind. An alert on the maximum per-partition lag in time, or on a top-key share above 25%, would have fired within a minute or two. The gateway's per-tenant rate showed the step at 06:00 but was not alerted on. The broker CPU graph and the recent client upgrade pulled the first minutes of investigation in the wrong direction.",
      actions:
        "- Re-key large tenants by device bucket (or key by device) through the gateway's routing table, and write the required ordering scope next to the key.\n- Store tenant rollups as per-bucket partials with replace semantics, summed at read, so redelivery cannot double-count; seq-guard device state and alarms.\n- Alert on the maximum lag over partitions in time and on the top-key share per partition; alert on tenant rate steps at the gateway.\n- Agree with account management how large reporting-interval changes are announced, and give tenants above a set share their own route.\n- Document that adding partitions to a keyed topic is a migration, with a cut-over plan.",
    },
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'a4dffc8b10b7b518',
    limitations:
      'New incident (P7B.4) reviewed by an independent model against Kafka partitioner source and docs and librdkafka partitioner settings; local-repro matched to a real Kafka 4.1.0 run with Python consumers (confluent-kafka 2.16.2); consistency script rerun; findings applied and re-reviewed. Production exhibits synthetic but consistent. No human review.',
  },
})
