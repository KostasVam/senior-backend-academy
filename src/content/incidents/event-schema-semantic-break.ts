import { code, defineIncident } from '@/content/define'

/**
 * Part 7B (P7B.5, Wave 2): a producer changes the unit of an event field without changing the
 * schema. Every event deserializes, every compatibility check passes, and a billing consumer
 * books SLA credits from the wrong unit. Reproduced locally with fastavro 1.14.0
 * (docs/verification/part7b/incidents/event-schema-semantic-break/semantic_break_repro.py) and
 * the offset-reset behaviour on apache/kafka:4.1.0 (retention_reset.sh). Related numbers come
 * from docs/verification/part7b/incidents/incident-event-schema-semantic-break-consistency.py.
 * Study links: lesson messaging-schema-evolution, concept schema-evolution, question
 * kafka-operations-009 (a different semantic break: a fee that started including VAT).
 */
export default defineIncident({
  id: 'incident-event-schema-semantic-break',
  rev: 1,
  title: 'SLA credits to merchants jump fivefold while every schema check stays green',
  module: 'kafka',
  subtopic: 'ecosystem-operations',
  difficulty: 'expert',
  tags: [
    'schema-evolution',
    'semantic-compatibility',
    'replay',
    'offset-reset',
    'idempotent-consumer',
    'retention',
    'billing',
  ],

  alert:
    '**Alert from finance operations, Friday 10:40 UTC:** the SLA credit notes posted to merchants at 02:00 for Thursday’s deliveries total EUR 117,326.00, 4.9 times the 30-day daily average of EUR 23,810. Wednesday’s, posted on Thursday, were EUR 79,372.00. At 09:20 an account manager had forwarded a question from Larkfield Home, the largest premium merchant, about EUR 21,084.00 of credits for a single day.',

  context: {
    summary:
      'The company in this exercise is a fictional parcel carrier. Merchants on a **premium contract** receive an SLA credit for every parcel delivered after the end of its promised delivery window: EUR 2.00 if it is more than 15 minutes late (the grace period), EUR 5.00 if more than 4 hours, EUR 10.00 if more than 24 hours. About 182,000 premium parcels are delivered a day, between 08:00 and 21:00.\n\n- `delivery-tracking` (six pods, Java) turns courier scans into a `ParcelDelivered` event on the Kafka topic `parcel-delivered` (12 partitions, keyed by parcel id). Events are Avro, with the writer schema id in each message; the registry subject `parcel-delivered-value` uses `BACKWARD_TRANSITIVE`. The field `delay` (type `long`) has meant, since the topic was created, the seconds between the end of the delivery window and the delivery scan, 0 if on time. Releases roll out one pod at a time.\n- `sla-ledger` (consumer group `sla-ledger`, six instances) reads `delay` as seconds. For each parcel it writes a credit row to `ledger-db` (PostgreSQL), adds the credit to the merchant’s daily total, and updates on-time counters used by merchant scorecards. The merchant portal shows credits as they are booked.\n- A billing job posts each merchant’s daily total as a **credit note** at 02:00 the next day; credit notes appear on the monthly invoice.\n- `booking-db` holds each parcel’s delivery window and `scan-db` its delivery scan. They are the systems of record; depot operations computes its own on-time figures from them.\n- `parcel-delivered` keeps data for 3 days (`retention.ms` 259200000). A parcel more than 7 days late is declared lost and leaves this flow.',
    graph: {
      nodes: [
        { id: 'scanners', kind: 'external', label: 'Courier scanners', pos: [0, 40] },
        { id: 'tracking', kind: 'service', label: 'delivery-tracking', instances: 6, pos: [220, 40] },
        { id: 'scan', kind: 'sql-db', label: 'scan-db and booking-db', pos: [220, 230] },
        { id: 'registry', kind: 'service', label: 'Schema Registry', pos: [460, 230] },
        { id: 'kafka', kind: 'kafka', label: 'Kafka: parcel-delivered (12 partitions)', pos: [460, 40] },
        { id: 'ledger', kind: 'worker', label: 'sla-ledger', instances: 6, pos: [700, 40] },
        { id: 'ldb', kind: 'sql-db', label: 'ledger-db', pos: [700, 230] },
        { id: 'billing', kind: 'worker', label: 'billing job (02:00)', pos: [940, 230] },
        { id: 'portal', kind: 'service', label: 'merchant portal', pos: [940, 40] },
        { id: 'merchants', kind: 'client', label: 'Merchants', pos: [1160, 140] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, dashboards', pos: [0, 230] },
      ],
      edges: [
        { id: 'e1', from: 'scanners', to: 'tracking', kind: 'sync', label: 'delivery scans' },
        { id: 'e2', from: 'tracking', to: 'scan', kind: 'sync', label: 'scan, window' },
        { id: 'e3', from: 'tracking', to: 'kafka', kind: 'async-publish', label: 'ParcelDelivered' },
        { id: 'e4', from: 'tracking', to: 'registry', kind: 'sync', label: 'schema id' },
        { id: 'e5', from: 'kafka', to: 'ledger', kind: 'consume', label: 'group sla-ledger' },
        { id: 'e6', from: 'ledger', to: 'ldb', kind: 'sync', label: 'credits, totals' },
        { id: 'e7', from: 'billing', to: 'ldb', kind: 'sync', label: 'daily totals' },
        { id: 'e8', from: 'portal', to: 'ldb', kind: 'sync' },
        { id: 'e9', from: 'merchants', to: 'portal', kind: 'sync' },
        { id: 'e10', from: 'billing', to: 'merchants', kind: 'async-publish', label: 'credit notes' },
        { id: 'e11', from: 'mon', to: 'ledger', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: 'Wed 13:02', text: 'A delivery-tracking release starts rolling out, one pod at a time.' },
    {
      at: 'Wed 15:10',
      text: 'Depot operations notes a dip in on-time deliveries and puts it down to snow and peak volume.',
    },
    { at: 'Thu 02:00', text: 'Credit notes for Wednesday are posted: EUR 79,372.00.' },
    { at: 'Fri 02:00', text: 'Credit notes for Thursday are posted: EUR 117,326.00.' },
    { at: 'Fri 09:20', text: 'An account manager forwards Larkfield Home’s question about its credits.' },
    { at: 'Fri 10:40', text: 'Finance operations raises the alert.' },
    { at: 'Fri 11:00', text: 'The incident commander asks for a diagnosis and a recovery plan.' },
  ],

  evidence: [
    {
      category: 'resources',
      caption:
        'SLA credit notes posted by the billing job, read at 11:00 on Friday. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'credit-notes',
        kind: 'table',
        title: 'Credit notes by delivery day',
        columns: ['Delivery day', 'Posted', 'Premium deliveries', 'Credited parcels', 'Credit notes total'],
        rows: [
          ['Tuesday', 'Wed 02:00', '182,000', '7,249', 'EUR 24,060.00'],
          ['Wednesday', 'Thu 02:00', '182,000', '10,166', 'EUR 79,372.00'],
          ['Thursday', 'Fri 02:00', '182,000', '11,965', 'EUR 117,326.00'],
          ['30-day daily average', 'n/a', '182,000', 'n/a', 'EUR 23,810 (lowest 23,281, highest 24,476)'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'Status of the components involved, at 11:00 on Friday. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'status-1100',
        kind: 'table',
        title: 'Status at 11:00',
        columns: ['Component', 'State at 11:00', 'Normal'],
        rows: [
          ['sla-ledger', '6 of 6 consumers, lag below 2 s, 0 processing errors', 'same'],
          ['delivery-tracking', '6 of 6 pods on 4.2.0, 0 publish errors', 'same'],
          ['Schema Registry', 'healthy', 'healthy'],
          ['Billing job', 'Thu 02:00 and Fri 02:00 runs succeeded', 'succeeds nightly'],
          ['Merchant portal', 'healthy', 'healthy'],
          ['ledger-db', 'healthy, no errors', 'same'],
          ['Premium deliveries', 'about 14,000 per hour, 18% above the November average', 'peak season'],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Credits booked by sla-ledger by tier and day, and the on-time share it reports, from ledger-db. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'credit-tiers',
        kind: 'table',
        title: 'Credits by tier and day',
        columns: [
          'Delivery day',
          'Credited parcels',
          'EUR 2',
          'EUR 5',
          'EUR 10',
          'EUR 10 share',
          'On time (sla-ledger)',
        ],
        rows: [
          ['Tuesday', '7,249', '5,030', '1,638', '581', '8.0%', '96.0%'],
          ['Wednesday', '10,166', '2,221', '904', '7,041', '69.3%', '94.4%'],
          ['Thursday', '11,965', '68', '356', '11,541', '96.5%', '93.4%'],
          ['Friday to 11:20', '3,090', '21', '112', '2,957', '95.7%', '93.4%'],
        ],
        caption: 'On time means a delay of at most 15 minutes.',
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Credits booked per hour on Tuesday and Wednesday. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'credits-hourly',
        kind: 'series',
        title: 'SLA credits booked per hour',
        xLabel: 'hour of day (UTC)',
        unit: 'EUR',
        measure: 'count',
        description: 'Sum of `credit_cents` in `sla_credits` per delivery hour, divided by 100.',
        series: [
          {
            name: 'Tuesday',
            points: [
              [8, 1703],
              [9, 1764],
              [10, 1854],
              [11, 1898],
              [12, 1780],
              [13, 1826],
              [14, 1897],
              [15, 1796],
              [16, 1954],
              [17, 1788],
              [18, 2135],
              [19, 1954],
              [20, 1711],
            ],
          },
          {
            name: 'Wednesday',
            points: [
              [8, 1900],
              [9, 1815],
              [10, 1878],
              [11, 1717],
              [12, 1916],
              [13, 6161],
              [14, 9131],
              [15, 8944],
              [16, 9198],
              [17, 8861],
              [18, 9365],
              [19, 9608],
              [20, 8878],
            ],
          },
        ],
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'The `delay` values sla-ledger consumed, from its histogram metric, by hour. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'delay-values',
        kind: 'table',
        title: 'Non-zero delay values as consumed',
        columns: [
          'Hour',
          'Events',
          'Non-zero delay',
          'Median of non-zero values',
          '90th percentile of non-zero values',
        ],
        rows: [
          ['Wed 11:00', '14,000', '918', '3,959', '45,561'],
          ['Wed 12:00', '14,000', '953', '4,292', '58,155'],
          ['Wed 13:00', '14,000', '895', '453,943', '14,916,796'],
          ['Wed 14:00', '14,000', '932', '4,492,723', '54,970,295'],
          ['Wed 15:00', '14,000', '914', '4,520,357', '63,133,186'],
          ['Thu 10:00', '14,000', '952', '4,527,065', '61,055,828'],
        ],
        caption: 'Values are shown as they appear in the field, without a unit.',
      },
    },
    {
      category: 'deploys',
      caption:
        'Changes in the last four weeks to the producer, the consumer, the schema and the credit rules. Exhibit data: illustrative.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          {
            at: '23 days ago',
            service: 'sla-ledger',
            version: '5.7.2',
            summary: 'Last release of the consumer',
          },
          {
            at: '15 days ago',
            service: 'schema registry',
            version: 'parcel-delivered-value v5',
            summary: 'Adds scan_source (string, default "handheld"); BACKWARD_TRANSITIVE check passed',
          },
          {
            at: '15 days ago',
            service: 'delivery-tracking',
            version: '4.1.0',
            summary: 'Writes scan_source',
          },
          {
            at: '9 days ago',
            service: 'delivery-tracking',
            version: '4.1.3',
            summary: 'Producer retry tuning',
          },
          {
            at: 'Tue 16:00',
            service: 'sla-rules',
            version: 'config',
            summary: 'Three merchants moved to premium contracts',
          },
          {
            at: 'Wed 13:02 to 13:41',
            service: 'delivery-tracking',
            version: '4.2.0',
            summary:
              'Replace the local TimeUtil with tracking-commons 2.3 Durations; tidy the event mapping. Schema unchanged (v5); registry compatibility check passed',
          },
        ],
      },
    },
    {
      category: 'kubernetes',
      caption:
        'Rollout events of delivery-tracking 4.2.0 from the deployment log. Per-event publish logs exist only at DEBUG, which is off. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'rollout-log',
        kind: 'logs',
        source: 'deployment',
        title: 'delivery-tracking rollout, Wednesday',
        entries: [
          {
            at: '13:02:10',
            service: 'deploy',
            level: 'INFO',
            message: 'pod 1 of 6 Ready on image delivery-tracking:4.2.0; one 4.1.3 pod terminated',
          },
          { at: '13:09:40', service: 'deploy', level: 'INFO', message: 'pod 2 of 6 Ready on 4.2.0' },
          { at: '13:17:05', service: 'deploy', level: 'INFO', message: 'pod 3 of 6 Ready on 4.2.0' },
          { at: '13:24:30', service: 'deploy', level: 'INFO', message: 'pod 4 of 6 Ready on 4.2.0' },
          { at: '13:33:15', service: 'deploy', level: 'INFO', message: 'pod 5 of 6 Ready on 4.2.0' },
          {
            at: '13:41:20',
            service: 'deploy',
            level: 'INFO',
            message: 'pod 6 of 6 Ready on 4.2.0; rollout complete, no 4.1.3 pod left',
          },
        ],
      },
    },
    {
      category: 'code',
      caption:
        'The change in delivery-tracking 4.2.0 that touches `delay`, and the schema field (excerpt). Exhibit data: illustrative.',
      exhibit: {
        id: 'producer-diff',
        kind: 'code',
        language: 'plaintext',
        title: 'delivery-tracking 4.2.0: DeliveredEventMapper.java and the schema field',
        code: code`
          PR #2291 "Replace local TimeUtil with tracking-commons Durations (no behaviour change)"

          --- a/src/main/java/carrier/tracking/DeliveredEventMapper.java
          +++ b/src/main/java/carrier/tracking/DeliveredEventMapper.java
          -import carrier.tracking.util.TimeUtil;
          +import carrier.commons.time.Durations;          // tracking-commons 2.3
           ...
          -    long delay = TimeUtil.secondsLate(windowEnd, deliveredAt);       // 0 if on time
          +    long delay = Durations.lateness(windowEnd, deliveredAt).toMillis();  // Duration.ZERO if on time
               event.setDelay(delay);

          --- a/src/test/java/carrier/tracking/DeliveredEventMapperTest.java
          -    assertThat(event.getDelay()).isEqualTo(2700);
          +    assertThat(event.getDelay()).isEqualTo(Duration.ofMinutes(45).toMillis());

          # parcel-delivered-value, version 5 (unchanged by this release)
          {"name": "delay", "type": "long", "doc": "Delay after the end of the delivery window"}
        `,
      },
    },
    {
      category: 'logs',
      caption:
        'Records from `parcel-delivered` around the rollout, read with an Avro-aware console consumer: the first record with a non-zero delay after each time. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'raw-records',
        kind: 'table',
        title: 'parcel-delivered records, Wednesday 12:58 to 13:52',
        columns: ['CreateTime', 'Partition', 'Offset', 'Schema id', 'Header keys', 'parcel_id', 'delay'],
        rows: [
          ['12:58:10.426', 8, 41242121, '1047 (v5)', 'traceparent', 'PD70251594', '54229'],
          ['13:05:03.297', 1, 40276960, '1047 (v5)', 'traceparent', 'PD70253124', '766'],
          ['13:12:06.983', 10, 41518337, '1047 (v5)', 'traceparent', 'PD70254747', '8770'],
          ['13:19:05.260', 0, 40139453, '1047 (v5)', 'traceparent', 'PD70256367', '74598311'],
          ['13:27:05.136', 10, 41518626, '1047 (v5)', 'traceparent', 'PD70258261', '807271'],
          ['13:36:03.581', 4, 40691333, '1047 (v5)', 'traceparent', 'PD70260384', '32367'],
          ['13:44:03.805', 2, 40415754, '1047 (v5)', 'traceparent', 'PD70262285', '26341'],
          ['13:52:00.936', 7, 41105271, '1047 (v5)', 'traceparent', 'PD70264104', '43777458'],
        ],
        caption:
          'No record carries a producer version, and the message key is the parcel id, so any pod can write to any partition.',
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Events of the rollout window 13:02:10 to 13:41:20 grouped by their `delay` value, with the expected share from 4.2.0 pods from the rollout times. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'window-attribution',
        kind: 'table',
        title: 'What the rollout window looks like without a version header',
        columns: ['Events', 'Count', 'Unit of delay'],
        rows: [
          ['Before 13:02:10', 'n/a', 'seconds: every pod on 4.1.3'],
          ['In the window, all', '9,181', 'mixed'],
          ['  delay 0', '8,578', 'does not matter: 0 in either unit'],
          ['  delay above 604,800', '224', 'milliseconds: as seconds it would be more than 7 days'],
          ['  delay 1 to 604,800', '379', 'unknown: plausible in both units'],
          ['After 13:41:20', 'n/a', 'milliseconds: every pod on 4.2.0'],
        ],
        caption:
          'With an equal load per pod, 51.1% of the window’s events would come from 4.2.0 pods. Which ones cannot be read from the record.',
      },
    },
    {
      category: 'db-metrics',
      caption:
        'For 2,000 random credited parcels per day, the `delay` field compared with the delay computed from booking-db (window end) and scan-db (delivery scan, in milliseconds); and on-time from depot scans. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'independent-check',
        kind: 'table',
        title: 'delay field against the systems of record',
        columns: [
          'Delivery day',
          'Field equals true seconds',
          'Field equals true milliseconds',
          'On time from depot scans',
          'On time (sla-ledger)',
        ],
        rows: [
          ['Tuesday', '2,000', '0', '96.0%', '96.0%'],
          ['Wednesday', '607', '1,393', '96.0%', '94.4%'],
          ['Thursday', '0', '2,000', '96.0%', '93.4%'],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption:
        'Credits recomputed from booking-db and scan-db for the 22,131 parcels credited on Wednesday and Thursday and the 3,090 credited on Friday to 11:20 (job ran 11:05 to 11:25). Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'merchant-impact',
        kind: 'table',
        title: 'Credits booked against credits recomputed from the systems of record',
        columns: ['Measure', 'Value'],
        rows: [
          ['Wednesday: booked and posted / recomputed', 'EUR 79,372.00 / EUR 23,585.00'],
          ['Thursday: booked and posted / recomputed', 'EUR 117,326.00 / EUR 24,229.00'],
          ['Overstated in posted credit notes', 'EUR 148,884.00'],
          ['Merchants with an overstated credit note', '1,116 of 1,240'],
          [
            'Largest: Larkfield Home (17.5% of premium parcels)',
            'EUR 26,732.00 over (booked 35,322.00, recomputed 8,590.00)',
          ],
          ['Top 10 merchants', 'EUR 70,226.00, 47.2% of the overstatement'],
          ['Merchants overstated by less than EUR 100', '948, together EUR 27,458.00'],
          ['Friday 08:00 to 11:20: booked, not yet posted / recomputed', 'EUR 30,172.00 / EUR 5,956.00'],
          ['Overstatement accruing on Friday', 'about EUR 7,265 per delivery hour'],
        ],
        caption:
          'Reading a millisecond value as seconds can only raise a credit, so recomputing the credited parcels finds the whole overstatement.',
      },
    },
    {
      category: 'config',
      caption:
        'Retention settings of `parcel-delivered`, its earliest retained offsets and the consumer’s reset policy, read at 11:00 on Friday. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'retention-config',
        kind: 'code',
        language: 'plaintext',
        title: 'parcel-delivered retention and earliest offsets',
        code: code`
          $ kafka-configs.sh --bootstrap-server kafka:9092 --entity-type topics --entity-name parcel-delivered --describe
          Dynamic configs for topic parcel-delivered are:
            retention.ms=259200000     (3 days)
            segment.ms=3600000         (a new segment about every hour)

          $ kafka-get-offsets.sh --bootstrap-server kafka:9092 --topic parcel-delivered --time earliest
          parcel-delivered:0:40121409      # record timestamp Tue 11:00:02
          parcel-delivered:1:40259453      # Tue 11:00:01
          parcel-delivered:2:40397301      # Tue 11:00:02
          ...                              # 12 partitions, all from Tue 11:00

          # sla-ledger consumer: auto.offset.reset=latest (the client default)
          # Broker: log.retention.check.interval.ms=300000 (default)
        `,
      },
    },
    {
      category: 'code',
      caption: 'The record handler of sla-ledger 5.7.2 (excerpt). Exhibit data: illustrative.',
      exhibit: {
        id: 'ledger-code',
        kind: 'code',
        language: 'java',
        title: 'SlaLedgerListener.java (excerpt)',
        code: code`
          @KafkaListener(topics = "parcel-delivered", groupId = "sla-ledger")
          void onDelivered(ParcelDelivered e) {
              long delaySeconds = e.getDelay();
              int credit = rules.creditCents(e.getMerchantId(), delaySeconds);   // 0, 200, 500 or 1000
              LocalDate day = utcDate(e.getDeliveredAt());
              tx.execute(status -> {
                  jdbc.update("INSERT INTO sla_credits (parcel_id, merchant_id, day, delay_s, credit_cents) "
                            + "VALUES (?, ?, ?, ?, ?) ON CONFLICT (parcel_id) DO UPDATE "
                            + "SET delay_s = EXCLUDED.delay_s, credit_cents = EXCLUDED.credit_cents", ...);
                  jdbc.update("UPDATE merchant_daily_credit SET total_cents = total_cents + ? "
                            + "WHERE merchant_id = ? AND day = ?", credit, ...);
                  stats.increment(day, e.getMerchantId(), delaySeconds <= 900);   // on-time counters
                  return null;
              });
              if (credit > 0) portal.pushCredit(e.getMerchantId(), credit);      // merchant notification
          }
          // The billing job and the portal read merchant_daily_credit.
        `,
      },
    },
    {
      category: 'code',
      caption:
        'Local reproduction with sixteen events: schemas compared, events written as 4.1.3 and 4.2.0, decoded, booked, then replayed three ways. Both producer versions send the same registered v5 schema, so the matching fingerprints show identity by construction: the point is that nothing on the schema side changed. Exhibit data: observed in a local run (Python 3.11.2, fastavro 1.14.0); excerpts.',
      exhibit: {
        id: 'local-repro',
        kind: 'code',
        language: 'plaintext',
        title: 'semantic_break_repro.py (excerpts of the output)',
        code: code`
          == 1. Compatibility (fastavro 1.14.0, Python 3.11.2)
          schema of producer 4.1.3, CRC-64-AVRO fingerprint: 30059ec4b1a6d228
          schema of producer 4.2.0, CRC-64-AVRO fingerprint: 30059ec4b1a6d228
          writer v4, reader v5 (backward)                -> resolved 16 of 16 events
          writer v5, reader v4 (forward)                 -> resolved 16 of 16 events
          writer v5, reader v6 (backward)                -> resolved 16 of 16 events
          writer v6, reader v5 (forward)                 -> resolved 16 of 16 events

          == 2. Deserialization (Avro, reader schema v5)
          decoded 16 of 16 events, 0 errors (7 written by 4.1.3, 9 by 4.2.0)

          == Attribution: deploy window 13:02 to 13:41, no version header on any record
          in the window: 6 events, 4 unknown without an independent source

          == 3. Downstream aggregates after the semantic break (consumer reads delay as seconds)
          live ledger:   m-1 22.00 EUR, m-2 47.00 EUR, m-3 15.00 EUR | total 84.00 EUR
          true credits:  m-1 9.00 EUR, m-2 14.00 EUR, m-3 7.00 EUR | total 30.00 EUR

          == 4a. Naive replay: correct unit logic, live handler (total = total + credit), from offset 0
          aggregates:    m-1 31.00 EUR, m-2 61.00 EUR, m-3 22.00 EUR | total 114.00 EUR

          == 4b. Naive replay: consumer switched to milliseconds for every event, from offset 0
          aggregates:    m-1 7.00 EUR, m-2 2.00 EUR, m-3 2.00 EUR | total 11.00 EUR

          == 4c. Idempotent replay: unit per event (window, magnitude, independent source), upsert rows, recompute aggregates
          after replay run 1: m-1 9.00 EUR, m-2 14.00 EUR, m-3 7.00 EUR | total 30.00 EUR | equals true credits: True
          after replay run 2: m-1 9.00 EUR, m-2 14.00 EUR, m-3 7.00 EUR | total 30.00 EUR | equals true credits: True
        `,
      },
    },
    {
      category: 'code',
      caption:
        'A rehearsal on a local single-node broker: three batches of five records, a consumer group, a reset while a member is active, records below offset 10 deleted as retention would delete old segments, then a reset to a time before every retained record. Exhibit data: observed in a local run (apache/kafka:4.1.0 in Docker); excerpts, tabs shown as spaces.',
      exhibit: {
        id: 'reset-semantics',
        kind: 'code',
        language: 'plaintext',
        title: 'retention_reset.sh on Kafka 4.1.0 (excerpts of the output)',
        code: code`
          ## 3. preview: reset sla-ledger-repro to 2026-12-12T12:45:58.000 (no --execute)
          GROUP                          TOPIC                          PARTITION  NEW-OFFSET
          sla-ledger-repro               parcel-delivered-repro         0          5
          ## 4. reset while a consumer of sla-ledger-repro is running
          Error: Assignments can only be reset if the group 'sla-ledger-repro' is inactive, but the current state is Stable.
          ## 5. delete records below offset 10 (what retention does to old segments)
          partition: parcel-delivered-repro-0  low_watermark: 10
          ## 6. preview: reset sla-ledger-repro to 2026-12-12T12:45:52.000, older than every retained record
          GROUP                          TOPIC                          PARTITION  NEW-OFFSET
          sla-ledger-repro               parcel-delivered-repro         0          10
          ## 7. a new group with auto.offset.reset=earliest
          Offset:10  batch3-record1
        `,
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'The schema validation dashboard for `parcel-delivered`, at 11:00 on Friday. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'schema-dashboard',
        kind: 'table',
        title: 'Schema validation: parcel-delivered',
        columns: ['Check', 'Value', 'Status'],
        rows: [
          ['Deserialization errors in sla-ledger since Monday', 0, 'green'],
          ['Records by writer schema, since Monday', '100% schema id 1047 (parcel-delivered-value v5)', 'green'],
          ['Subject compatibility mode', 'BACKWARD_TRANSITIVE', 'green'],
          ['CI compatibility check, delivery-tracking 4.2.0', '{"is_compatible": true} against v5', 'green'],
          ['New schema versions registered this week', 0, 'green'],
          ['Data-quality rules on field values', 'none configured', 'n/a'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'Weather warnings, volume and the on-time share sla-ledger reports by region on Thursday. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'weather-peak',
        kind: 'table',
        title: 'Peak week and snow, Thursday',
        columns: ['Region', 'Snow warning', 'Premium deliveries', 'On time (sla-ledger)'],
        rows: [
          ['North', 'Wed 06:00 to Thu 18:00', '40,394', '93.4%'],
          ['East', 'none', '46,846', '93.6%'],
          ['South', 'none', '49,094', '93.4%'],
          ['West', 'none', '45,666', '93.3%'],
        ],
        caption:
          'Premium volume has been 18% above the November average all week. Depot operations, Wednesday 15:10: "on-time dip, snow in the north plus peak".',
      },
    },
    {
      category: 'kafka-metrics',
      caption:
        'Consumer health of sla-ledger and a duplicate check in ledger-db, Wednesday and Thursday. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'consumer-health',
        kind: 'table',
        title: 'sla-ledger health and duplicates',
        columns: ['Check', 'Value'],
        rows: [
          ['Maximum consumer lag', '1.8 s'],
          ['Group rebalances since Tuesday', 0],
          ['Processing errors', 0],
          ['sla_credits rows / distinct parcel_id, Wed and Thu', '364,000 / 364,000'],
          ['merchant_daily_credit equal to the sum of sla_credits', '2,480 of 2,480 merchant-days'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'Recovery log, Friday 11:12 to 15:40. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-recovery',
        kind: 'table',
        title: 'Quarantine, producer fix, replay and reconciliation',
        columns: ['Time', 'Action or check', 'Result'],
        rows: [
          [
            '11:12',
            'retention.ms of parcel-delivered raised to 14 days (dynamic topic config)',
            'earliest retained still Tue 11:00; nothing from Wednesday can expire',
          ],
          [
            '11:20',
            'sla-ledger scaled to 0, committed offsets exported; billing job disabled; portal credits marked "being recalculated"',
            'no credit booked, notified or posted',
          ],
          [
            '12:10 to 12:46',
            'delivery-tracking 4.2.1: delay back to seconds, new field delay_ms, producer-version header; schema v6 registered',
            'compatibility check passed; every record from a 4.2.1 pod carries the header',
          ],
          [
            '13:30',
            'The 379 unknown window events resolved from booking-db and scan-db',
            '74 written in milliseconds, 305 in seconds; stored as overrides',
          ],
          [
            '13:45',
            'sla-ledger 5.8.0 in replay mode; group offsets previewed, then reset to 2026-12-09T12:55:00.000 (tool host in UTC)',
            'unit per event from window, header and overrides; rows upserted; totals and on-time counters recomputed; notifications off',
          ],
          [
            '15:20',
            'Replay caught up: 397,800 events',
            '21,114 credit rows changed; Wed EUR 23,585.00, Thu EUR 24,229.00, Fri to 15:20 EUR 13,606.00; on time 96.0% both days',
          ],
          [
            '15:25',
            'Sample of 5,000 parcels against booking-db and scan-db; Thursday replayed twice on a copy',
            '0 differences; identical totals after both runs',
          ],
          [
            '15:40',
            'Live mode; billing job enabled for Friday',
            'Corrections for finance: Wed EUR 55,787.00, Thu EUR 93,097.00',
          ],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'ledger-db at 13:10 on Friday, after sla-ledger was switched to read `delay` as milliseconds and started at 11:40 as a new consumer group with auto.offset.reset=earliest. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-naive-replay',
        kind: 'table',
        title: 'Daily totals after the replay from the earliest offset',
        columns: [
          'Delivery day',
          'merchant_daily_credit (portal, billing)',
          'Sum of sla_credits rows',
          'Recomputed from systems of record',
        ],
        rows: [
          ['Tuesday', 'EUR 24,060.00', 'EUR 5,321.00', 'EUR 24,060.00'],
          ['Wednesday', 'EUR 93,045.00', 'EUR 13,673.00', 'EUR 23,585.00'],
          ['Thursday', 'EUR 141,555.00', 'EUR 24,229.00', 'EUR 24,229.00'],
          ['Friday to 13:10', 'EUR 42,780.00', 'EUR 9,539.00', 'EUR 9,539.00'],
        ],
        caption:
          'The new group started at the earliest retained offset, Tuesday 11:00. 5,582 parcels delivered late on Tuesday after 11:00 now have a credit row of EUR 0.',
      },
    },
    {
      category: 'config',
      caption:
        'Monday 10:00, after the producer had been rolled back on Friday and the replay was scheduled after the weekend change freeze: sla-ledger was scaled to 0 first, so the group is empty, then the reset was previewed. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'monday-reset',
        kind: 'code',
        language: 'plaintext',
        title: 'Reset preview on Monday',
        code: code`
          $ kafka-consumer-groups.sh --bootstrap-server kafka:9092 --group sla-ledger --topic parcel-delivered \
              --reset-offsets --to-datetime 2026-12-09T12:55:00.000
          GROUP        TOPIC             PARTITION  NEW-OFFSET
          sla-ledger   parcel-delivered  0          40166081
          sla-ledger   parcel-delivered  1          40303821
          sla-ledger   parcel-delivered  2          40441737
          ...

          # On Friday the same time mapped to offsets 40138956, 40276769 and 40414793.
          # The records at the new offsets were written on Fri at 10:00:01.
          # Not in the topic any more: 321,508 events from Wed 13:02:10 to Fri 10:00,
          # with 19,894 wrong credits, EUR 163,015.00 overstated.
        `,
      },
    },
  ],

  initialEvidence: ['credit-notes', 'status-1100'],
  budgetMinutes: 35,

  steps: [
    {
      id: 'credit-tiers',
      kind: 'metrics',
      label: 'Break the credits down by tier and day',
      costMinutes: 3,
      reveals: ['credit-tiers'],
      value: 'supporting',
      rationale:
        'The rise is not more late parcels at the usual mix: the EUR 10 tier, normally 8% of credited parcels, is 96.5% on Thursday, and the EUR 2 tier almost vanishes. Parcels that used to be a few minutes late are now booked as more than a day late. That points at the delay values, not at deliveries.',
    },
    {
      id: 'credits-hourly',
      kind: 'metrics',
      label: 'Plot credits booked per hour on Tuesday and Wednesday',
      costMinutes: 2,
      reveals: ['credits-hourly'],
      value: 'supporting',
      rationale:
        'Wednesday matches Tuesday until 12:00, is about three times Tuesday in the 13:00 hour and about five times from 14:00. A step change inside one hour suggests a change, not weather; a partial hour suggests a rollout.',
    },
    {
      id: 'delay-values',
      kind: 'broker',
      label: 'Look at the delay values sla-ledger consumed, by hour',
      costMinutes: 3,
      reveals: ['delay-values'],
      value: 'key',
      rationale:
        'The decisive measurement: the number of non-zero delays is unchanged, around 900 to 950 an hour, but their median goes from about 4,000 to about 4,500,000, a factor of about 1,000, between 12:00 and 14:00. The 13:00 hour is in between. Same parcels, same lateness, a thousand times larger numbers: a unit, not the deliveries.',
    },
    {
      id: 'deploys',
      kind: 'deploys',
      label: 'Review recent changes and the rollout of the producer',
      costMinutes: 3,
      reveals: ['deploy-history', 'rollout-log'],
      value: 'key',
      rationale:
        'delivery-tracking 4.2.0 rolled out from 13:02:10 to 13:41:20, one pod at a time, with an unchanged schema. The pod times bound the window in which old and new producers wrote side by side, which every repair needs. The other changes do not fit: the schema change is 15 days old and the rules change touched three merchants.',
    },
    {
      id: 'producer-diff',
      kind: 'other',
      label: 'Read the producer change that touches delay',
      costMinutes: 4,
      reveals: ['producer-diff'],
      value: 'supporting',
      substitutes: 'delay-values',
      rationale:
        'Confirms the unit change directly: `secondsLate` became `lateness(...).toMillis()`, the test was updated to expect milliseconds, and the PR said "no behaviour change". The schema field has no unit in its name or documentation, so nothing on the schema side could notice.',
    },
    {
      id: 'raw-records',
      kind: 'broker',
      label: 'Read raw records from the topic around the rollout',
      costMinutes: 4,
      reveals: ['raw-records'],
      value: 'key',
      rationale:
        'Shows what a repair can and cannot know. Every record has schema id 1047 and only a `traceparent` header: no producer version. 74598311 and 807271 can only be milliseconds, but 766, 8770 and 32367 inside the window could be either, and 26341 after the window is milliseconds although it looks like an ordinary 7-hour delay in seconds. The unit must come from the rollout times and, where they are ambiguous, from somewhere else.',
    },
    {
      id: 'window-attribution',
      kind: 'other',
      label: 'Classify the events of the rollout window by their delay value',
      costMinutes: 3,
      reveals: ['window-attribution'],
      value: 'supporting',
      rationale:
        'Sizes the uncertainty: of 9,181 window events, 8,578 have delay 0 and 224 can only be milliseconds, but 379 are plausible in both units. About half the window comes from new pods, so no time cut-off is right. Those 379 need the systems of record; everything else can be decided from time and magnitude.',
    },
    {
      id: 'independent-check',
      kind: 'other',
      label: 'Compare the delay field with booking-db and scan-db for a sample of parcels',
      costMinutes: 5,
      reveals: ['independent-check'],
      value: 'supporting',
      substitutes: 'delay-values',
      rationale:
        'Ground truth for the unit: on Thursday the field equals the true delay in milliseconds for 2,000 of 2,000 parcels; on Tuesday it equals the seconds; Wednesday is mixed. Depot scans show 96.0% on time every day, so the deliveries did not get later. Slower than the histogram, and it is also the check the recovery will need.',
    },
    {
      id: 'merchant-impact',
      kind: 'other',
      label: 'Recompute the credited parcels from the systems of record and size the merchant impact',
      costMinutes: 4,
      reveals: ['merchant-impact'],
      value: 'supporting',
      rationale:
        'Turns the alert into decisions: EUR 148,884.00 overstated in credit notes already sent to 1,116 merchants, nearly half of it with ten of them, and about EUR 7,265 more every delivery hour on Friday. Because the misreading can only raise a credit, the credited parcels are enough to find all of it.',
    },
    {
      id: 'retention',
      kind: 'config',
      label: 'Check the topic’s retention and earliest retained offsets',
      costMinutes: 2,
      reveals: ['retention-config'],
      value: 'key',
      rationale:
        'Sets the deadline for the replay. With 3 days of retention and hourly segments, the segment that holds Wednesday 12:55 becomes deletable on Saturday between 13:00 and 13:05, about 26 hours from now. After that the only route to the wrong window is a rebuild from booking-db and scan-db. Raising `retention.ms` now removes the deadline.',
    },
    {
      id: 'ledger-code',
      kind: 'other',
      label: 'Read the record handler of sla-ledger',
      costMinutes: 3,
      reveals: ['ledger-code'],
      value: 'key',
      rationale:
        'Decides whether a replay is safe. The credit row is an upsert by parcel id and can be replayed; the daily total and the on-time counters are increments and cannot. Replaying through this handler adds every replayed credit a second time to what billing and the portal read, and pushes a credit notification to merchants for each one.',
    },
    {
      id: 'local-repro',
      kind: 'other',
      label:
        'Reproduce locally: old and new events, a naive and an idempotent replay, and an offset reset past retention',
      costMinutes: 6,
      reveals: ['local-repro', 'reset-semantics'],
      value: 'supporting',
      rationale:
        'Turns the reasoning into runs: identical schema fingerprints, 16 of 16 events decoded, a ledger booked from the wrong unit, a naive replay that double-applies and one that is wrong the other way, and an idempotent replay that is right twice. The broker run shows the two operational traps: a reset is refused while the group is active, and a reset to a time older than the log start lands silently on the log start. Useful for testing the fix; not needed to decide.',
    },
    {
      id: 'schema-dashboard',
      kind: 'metrics',
      label: 'Check the schema validation dashboard and the registry',
      costMinutes: 2,
      reveals: ['schema-dashboard'],
      value: 'misleading',
      rationale:
        'Every row is green and true: no deserialization errors, one schema id, the CI check passed. It proves the representation is fine and says nothing about meaning. "Data-quality rules: none configured" is the only row that describes the gap.',
    },
    {
      id: 'weather-peak',
      kind: 'metrics',
      label: 'Check weather warnings, volume and on-time by region',
      costMinutes: 3,
      reveals: ['weather-peak'],
      value: 'misleading',
      rationale:
        'Snow in the north and peak volume are real and were the explanation on Wednesday. But the on-time drop is the same in regions without snow, volume per hour is unchanged since Tuesday, and the drop starts inside one hour. It reads like weather only if you do not compare regions.',
    },
    {
      id: 'consumer-health',
      kind: 'broker',
      label: 'Check sla-ledger lag, rebalances and duplicate credit rows',
      costMinutes: 3,
      reveals: ['consumer-health'],
      value: 'low',
      rationale:
        'Rules out duplicate processing quickly: no rebalances, one row per parcel, and the daily totals equal the rows. The consumer did exactly what it was written to do with the values it received.',
    },
  ],

  hypotheses: [
    {
      id: 'unit-change',
      statement:
        'delivery-tracking 4.2.0 writes delay in milliseconds into the same field with the same schema, and sla-ledger still reads it as seconds.',
      verdict: 'root',
      why: 'The non-zero delay values grow by a factor of about 1,000 between 12:00 and 14:00 on Wednesday while their count stays the same, exactly across the rollout of 4.2.0. The diff replaces seconds with `toMillis()`, and the systems of record match the field in milliseconds for every sampled Thursday parcel. Read as seconds, almost every late or slightly late parcel crosses the 24-hour tier. The schema did not change, so every compatibility check passed.',
    },
    {
      id: 'unitless-contract',
      statement:
        'The event contract does not state the unit of delay and nothing tests its values, so a refactor could change the meaning unnoticed.',
      verdict: 'contributing',
      why: 'The field is called `delay` with the documentation "Delay after the end of the delivery window". The producer’s unit test was updated to the new value in the same PR, and the registry compares only types and names. The meaning lived in two codebases and nowhere else.',
    },
    {
      id: 'posting-without-check',
      statement:
        'The billing job posts credit notes without comparing them with normal levels, so a fivefold day went to merchants unchecked.',
      verdict: 'contributing',
      why: 'Wednesday’s credits were 3.3 times and Thursday’s 4.9 times the 30-day average, and both were posted automatically. A plausibility gate would have held the 02:00 Thursday run and turned a ledger error into an internal one. It did not cause the misreading; it let it reach customers twice.',
    },
    {
      id: 'weather-peak',
      statement: 'Snow and peak volume made more parcels late and the credits followed.',
      verdict: 'wrong',
      why: 'Depot scans show 96.0% on time every day, the drop reported by sla-ledger is the same in regions without snow, deliveries per hour are the same as on Tuesday, and the change happens inside one hour on Wednesday afternoon.',
    },
    {
      id: 'schema-incompatible',
      statement:
        'The producer wrote with a schema the consumer resolves wrongly, so fields are decoded into the wrong places.',
      verdict: 'wrong',
      why: 'Every record carries the same schema id, the fingerprints of the old and new producer schema are identical, and the values are consistent with the true delays in milliseconds. Decoding with a wrong writer schema would scramble fields, not multiply one field by exactly 1,000.',
    },
    {
      id: 'duplicate-processing',
      statement: 'sla-ledger processed events twice after a rebalance and booked credits twice.',
      verdict: 'wrong',
      why: 'No rebalances, one row per parcel and totals equal to the rows. More parcels were credited, not the same parcels twice, and the EUR 10 share rose from 8% to 96.5%.',
    },
    {
      id: 'rules-change',
      statement: 'Tuesday’s contract change put more parcels under premium terms.',
      verdict: 'wrong',
      why: 'It moved three merchants, premium deliveries stayed at 182,000 a day, and Tuesday’s own credits after the change were normal.',
    },
  ],

  mitigations: [
    {
      id: 'quarantine-replay',
      text: 'Protect the window in Kafka, pause sla-ledger and billing, fix the producer, then replay idempotently from Wed 12:55 with the unit decided per event, verify and reconcile',
      effect: 'resolves',
      why: 'Puts correctness before speed. Raising retention removes the deadline. Pausing the consumer and the billing job stops new wrong credits, notifications and credit notes; they are not time-critical. The producer fix with a version header ends the problem at a known point. The replay decides each event’s unit from the rollout times, the header and the systems of record for the 379 ambiguous events. It upserts rows and recomputes totals from them, so it can run twice without changing the result. It is verified against an independent recompute before anything is posted.',
      consequence:
        'Retention is raised at 11:12 and sla-ledger and billing are paused at 11:20. delivery-tracking 4.2.1 rolls out from 12:10. The ambiguous window events are resolved from the systems of record, and sla-ledger replays from Wednesday 12:55 in replay mode. At 15:20 it has caught up; the totals match the systems of record and an independent sample shows no differences. Billing resumes for Friday, and finance receives the corrections for the two posted days.',
      evidence: ['after-recovery'],
    },
    {
      id: 'pause-ledger-billing',
      text: 'Pause sla-ledger and the billing job and mark portal credits as being recalculated',
      effect: 'reduces',
      why: 'Stops the damage from growing: no more wrong credits, notifications or credit notes, at almost no cost because credits are posted only once a day. It repairs nothing, the producer keeps writing milliseconds, and the retention clock on the wrong window keeps running.',
      consequence:
        'No credit is booked or notified after the pause and the 02:00 run does not post. Wednesday and Thursday stay overstated in ledger-db and in the credit notes already sent, and events keep accumulating unconsumed.',
    },
    {
      id: 'rollback-producer',
      text: 'Roll delivery-tracking back to 4.1.3',
      effect: 'reduces',
      why: 'New events are in seconds again once the rollback completes. But it repairs nothing, sla-ledger keeps booking during the rollback, and the rollback is itself a rolling deploy without a version header: it creates a second window in which seconds and milliseconds are mixed and cannot be told apart.',
      consequence:
        'From the end of the rollback, new credits are normal. The two posted days and Friday morning stay overstated, and there are now two rollout windows to attribute instead of one.',
    },
    {
      id: 'magnitude-guard',
      text: 'Patch sla-ledger to treat any delay above 604,800 as milliseconds',
      effect: 'reduces',
      why: 'Catches the large values, so most EUR 10 credits stop. Values up to 604,800 written in milliseconds are parcels at most about 10 minutes late, inside the grace period, and are still read as seconds: they keep getting EUR 2, 5 or 10. Nothing already booked or posted changes.',
      consequence:
        'Credits per hour fall but stay well above Tuesday’s; parcels a few minutes late are still credited. The posted credit notes are unchanged.',
    },
    {
      id: 'naive-replay',
      text: 'Switch sla-ledger to read delay as milliseconds and replay the topic from the earliest offset with a new consumer group',
      effect: 'harmful',
      why: 'Two mistakes at once. Retained events from before the rollout, and from old pods in the window, are in seconds, so reading everything as milliseconds removes their credits. And the handler increments the daily totals, so every replayed credit is added on top of the totals already booked, which is what billing and the portal read. A new group with `earliest` also starts at Tuesday 11:00, well before the problem.',
      consequence:
        'By 13:10 the daily totals billing would post are higher than before for every affected day, while the credit rows for Tuesday afternoon and Wednesday morning have dropped to almost nothing. Rows, totals and the systems of record now disagree three ways, and merchants received a fresh credit notification for every replayed credit.',
      evidence: ['after-naive-replay'],
    },
    {
      id: 'replay-monday',
      text: 'Roll back the producer now, leave sla-ledger running, and replay on Monday after the weekend change freeze',
      effect: 'harmful',
      why: 'The topic keeps data for 3 days. By Monday 10:00 everything before Friday 10:00 has been deleted, and a reset to Wednesday 12:55 does not fail: it lands on the earliest retained offset. The replay then silently skips the whole wrong window, and Friday’s inflated credits are posted on Saturday at 02:00 as well.',
      consequence:
        'On Monday sla-ledger is scaled to 0 and the reset preview shows offsets from Friday 10:00 for a target of Wednesday 12:55, with no error. Wednesday and Thursday can now be repaired only by a rebuild from booking-db and scan-db, a new job owned by two other teams.',
      evidence: ['monday-reset'],
    },
    {
      id: 'restart-ledger',
      text: 'Restart the sla-ledger consumers and clear their schema cache',
      effect: 'neutral',
      why: 'Nothing is wrong with the consumers or the schema they hold. They decode the same values after the restart.',
      consequence:
        'The group rebalances, lag spikes for a few seconds, and credits continue at the same inflated rate.',
    },
  ],

  fixes: [
    {
      id: 'new-field-explicit-unit',
      text: 'Never change the meaning of an existing field: keep delay in seconds, add delay_ms as a new field with the unit in its name and documentation, and test known values on the producer',
      quality: 'root',
      why: 'Compatibility checks can only protect meaning if meaning changes become schema changes. A new field is additive and passes the registry check, old readers keep reading seconds, and consumers migrate deliberately. A contract test that asserts a 45-minute delay produces 2700 in `delay` fails on exactly the change that caused this incident. The old field is retired later through a versioned, announced change.',
    },
    {
      id: 'version-header',
      text: 'Put the producer version on every record, as a header written by the shared client library',
      quality: 'defense',
      why: 'Makes attribution exact. With it, the rollout window would have been a lookup instead of 379 parcels resolved from the systems of record, and a rollback would not have created a second ambiguous window.',
    },
    {
      id: 'idempotent-ledger',
      text: 'Make every ledger write replay-safe: totals and counters derived from per-parcel rows, side effects behind a replay switch, and a written replay runbook',
      quality: 'defense',
      why: 'A replay re-reads events that were processed before. Rows keyed by parcel id survive that; increments do not. Deriving totals from rows, or applying the difference between the new and old row in the same transaction, makes a replay a repair instead of a second incident.',
    },
    {
      id: 'semantic-monitors',
      text: 'Monitor meaning, not only shape: distribution alerts on key fields, a plausibility gate before billing posts, and a daily reconciliation against booking-db and scan-db',
      quality: 'defense',
      why: 'The median delay jumped a thousandfold on Wednesday afternoon and nobody looked. An alert on that, or a billing run held when credits exceed twice the trailing average, would have caught this before the first credit note.',
    },
    {
      id: 'retention-for-repair',
      text: 'Keep billing-relevant topics at least as long as it takes to detect and repair a bad day, for example 14 days',
      quality: 'defense',
      why: 'Detection took two days and the window would have expired on the third. Retention is the budget for replay; when it runs out, repair means a rebuild from the systems of record.',
    },
    {
      id: 'full-transitive',
      text: 'Switch the subject to FULL_TRANSITIVE compatibility',
      quality: 'cosmetic',
      why: 'A stricter structural check. The schema did not change at all, so no mode would have rejected anything.',
    },
    {
      id: 'magnitude-heuristic',
      text: 'Keep a magnitude rule in sla-ledger permanently: values above 604,800 are milliseconds',
      quality: 'harmful',
      why: 'Guesses the unit from the value. It misreads short delays, credits parcels inside the grace period, and hides the next change of meaning behind a rule nobody remembers. The contract has to say the unit, not the consumer.',
    },
  ],

  notesRubric: [
    {
      id: 'meaning-vs-shape',
      text: 'Explains why every schema check passed while the meaning of delay changed',
      weight: 3,
      level: 'must',
    },
    {
      id: 'factor-thousand',
      text: 'Shows the factor of 1,000 in the delay values across the rollout, and ties it to the producer change',
      weight: 3,
      level: 'must',
    },
    {
      id: 'attribution-limits',
      text: 'States which events can be attributed by time or magnitude and which need the systems of record',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'replay-plan',
      text: 'Gives a replay plan: start time, retention check, offset reset on a stopped group, idempotent handler, side effects off',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'billing-reconciliation',
      text: 'Separates repairing the ledger from correcting credit notes already sent, and names who decides the latter',
      weight: 2,
      level: 'staff',
    },
  ],

  debrief: {
    narrative:
      'On Wednesday at 13:02 delivery-tracking 4.2.0 began rolling out. One of its changes swapped a local helper for the shared `Durations` class, and with it `secondsLate(...)` became `lateness(...).toMillis()`. The unit test was updated to expect milliseconds, and the pull request said "no behaviour change". The Avro schema was untouched: `delay` was still a `long`, still documented only as "Delay after the end of the delivery window". The CI compatibility check against the registry passed, because there was nothing to compare.\n\nFrom 13:02:10 one pod, then two, then all six by 13:41:20 wrote milliseconds. sla-ledger decoded every event without a single error and read the number as seconds. A parcel 30 seconds late arrived as 30,000 and was booked as more than 8 hours late; a parcel 2 minutes late became more than a day late and earned the maximum EUR 10. On-time parcels were unaffected, because 0 is 0 in any unit. So credits rose only through parcels that had always been late or a little late, and on Thursday 96.5% of credits were at the top tier.\n\nThe signals that were watched said nothing was wrong. The schema dashboard was green, the consumer had no lag and no errors, and the on-time dip on Wednesday had a ready explanation in snow and peak volume. The billing job posted Wednesday’s credits at 02:00 on Thursday and Thursday’s at 02:00 on Friday: EUR 148,884.00 more than merchants were owed, across 1,116 of them.\n\nThe repair was harder than the diagnosis. No record carried a producer version, so the unit of an event had to be inferred. Before 13:02:10 it was seconds and after 13:41:20 milliseconds, but in the 39 minutes between, about half the events came from new pods. Of the 603 non-zero delays in that window, 224 could only be milliseconds and 379 were plausible either way; those were resolved from booking-db and scan-db. The topic kept 3 days of data, so the window had about a day left. And the consumer’s daily totals were increments, so a replay through the live code would have doubled them.',
    idealPath: ['delay-values', 'deploys', 'raw-records', 'retention', 'ledger-code'],
    alternativePaths: [
      {
        steps: ['credit-tiers', 'producer-diff', 'deploys', 'raw-records', 'ledger-code', 'retention'],
        note: 'Starting from the money: the tier mix shows parcels jumping to the top tier, the producer diff shows the unit change, and the rollout and raw records bound what a repair can know. Reading the diff stands in for the delay histogram.',
      },
      {
        steps: ['independent-check', 'deploys', 'raw-records', 'retention', 'ledger-code'],
        note: 'Starting from ground truth: the systems of record show the field equal to milliseconds on Thursday and seconds on Tuesday, and depot scans show no real change in lateness. Slower, but it is also the verification the recovery needs.',
      },
    ],
    prevention:
      '- Treat a field’s unit and meaning as part of the contract. Put the unit in the name (`delay_seconds`, `delay_ms`) and in the documentation, and change meaning only by adding a field or an event type.\n- Test values, not only types: producer-side contract tests with known inputs and expected field values, run against the consumer’s expectations.\n- Write the producer version into every record, from the shared client library, so that attribution never depends on rollout times.\n- Make consumers replay-safe before you need a replay: rows keyed by the business id, totals derived from rows, side effects behind a switch.\n- Monitor distributions of the fields that drive money, and gate automated billing on plausibility against a trailing average.\n- Size retention of billing-relevant topics to detection time plus repair time, and know before an incident how to rebuild from the systems of record when retention is not enough.\n- Study: the lesson messaging-schema-evolution, the concept schema-evolution, and the question kafka-operations-009 for a different semantic break.',
    interviewAngle:
      'This incident tests whether a candidate separates representation from meaning and can plan a data repair under uncertainty. Weak answers trust the green schema dashboard, blame snow, or "fix" the consumer to milliseconds and replay from the start. Strong answers find the factor of 1,000 across the rollout, then slow down. They protect the data in Kafka before retention takes it, and stop the consumer and billing. They admit that some events cannot be attributed from the record and resolve those from the systems of record. They make the replay idempotent before running it and verify against an independent source before anything is posted. Staff-level candidates also separate the ledger repair from the credit notes already sent, which is a business decision with a cost, and fix the contract so that the next change of meaning has to be a schema change.',
  },

  references: [
    {
      title: 'Apache Avro 1.12.0 Specification: Schema Resolution',
      url: 'https://avro.apache.org/docs/1.12.0/specification/#schema-resolution',
      kind: 'spec',
    },
    {
      title: 'Confluent documentation: Schema Evolution and Compatibility for Schema Registry',
      url: 'https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html',
      kind: 'official',
    },
    {
      title: 'Apache Kafka 4.2 documentation: Consumer configs (auto.offset.reset)',
      url: 'https://kafka.apache.org/42/configuration/consumer-configs/',
      kind: 'official',
      locator: 'auto.offset.reset',
    },
    {
      title: 'Apache Kafka 4.2 documentation: Basic Kafka Operations (managing consumer groups, --reset-offsets)',
      url: 'https://kafka.apache.org/42/operations/basic-kafka-operations/',
      kind: 'official',
      locator: 'Managing Consumer Groups',
    },
    {
      title: 'Apache Kafka 4.2 documentation: Topic configs (retention.ms, segment.ms)',
      url: 'https://kafka.apache.org/42/configuration/topic-configs/',
      kind: 'official',
    },
  ],

  lab: {
    startingHypotheses: [
      'Snow and peak volume made more parcels late.',
      'A producer change altered what the delay values mean.',
      'A schema incompatibility makes sla-ledger decode fields wrongly.',
      'sla-ledger processed events twice and booked credits twice.',
      'A change to the credit rules or contracts raised the credits.',
      'The billing job posted the same day twice.',
    ],
    misleading: [
      {
        exhibit: 'schema-dashboard',
        explanation:
          'Every check is green because every check is about shape: the events decode, they all use one schema id, and the CI check passed because the schema did not change. None of it can see that `delay` now holds milliseconds. A green schema dashboard is a statement about representation, not meaning.',
      },
      {
        exhibit: 'weather-peak',
        explanation:
          'Snow in the north and peak volume are real, and they were Wednesday’s explanation for the on-time dip. But the dip is identical in regions without snow, and volume per hour has not changed since Tuesday. The on-time share here is computed by the same consumer from the same misread field.',
      },
      {
        exhibit: 'status-1100',
        explanation:
          'Every component is healthy and that is accurate. A semantic break produces no errors, no lag and no restarts; the consumer does exactly what its code says with the numbers it is given.',
      },
      {
        exhibit: 'raw-records',
        explanation:
          'Small values such as 766 or 32367 look like ordinary delays in seconds. Inside the rollout window each may be either unit; 26341 at 13:44 is milliseconds because every pod was on 4.2.0 by then. A single value never tells you its unit unless it is implausible in one of them.',
      },
    ],
    recovery: {
      signals:
        'Before billing resumes: replayed daily totals equal to the recompute from booking-db and scan-db, a random sample with zero differences, and the same totals after replaying one day twice on a copy. After resuming: hourly credits back near Tuesday’s level, the EUR 10 tier back to a few percent of credited parcels, the median non-zero delay back around 4,000 seconds, on-time reported by sla-ledger equal to the depot scans, and every new record carrying a producer-version header. Keep watching the delay distribution and the billing plausibility gate for the next releases.',
      rootCause:
        'The recovery repairs the data and stops the bleed; the cause is only removed by the contract fix. 4.2.1 writes seconds into `delay` again and milliseconds into a new `delay_ms`, and that only holds if the next refactor cannot silently change it. Until the producer contract test and the consumer migration plan exist, any release of delivery-tracking can repeat this. The replay mode and retention increase are the safety net, not the fix.',
    },
    rubric: {
      evidence: [
        {
          id: 'find-thousand',
          text: 'Finds the factor of about 1,000 in the delay values across the Wednesday rollout',
          weight: 3,
          level: 'must',
        },
        {
          id: 'bound-window',
          text: 'Uses the pod rollout times to bound the mixed window and sees that records carry no version',
          weight: 3,
          level: 'must',
        },
        {
          id: 'check-retention',
          text: 'Checks retention and the earliest retained offsets before planning the replay',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'discount-decoys',
          text: 'Rules out weather, duplicates and schema incompatibility from their own evidence',
          weight: 1,
          level: 'must',
        },
      ],
      reasoning: [
        {
          id: 'shape-not-meaning',
          text: 'Explains why registry compatibility and deserialization cannot detect a unit change',
          weight: 3,
          level: 'must',
        },
        {
          id: 'ambiguous-band',
          text: 'Explains which values are attributable by magnitude and why the rest need an independent source',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'increment-unsafe',
          text: 'Explains why the incrementing totals make a replay through the live handler double-apply',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reset-semantics',
          text: 'Explains that a reset to a time older than the log start lands on the log start without an error',
          weight: 2,
          level: 'staff',
        },
      ],
      recovery: [
        {
          id: 'stop-before-repair',
          text: 'Pauses sla-ledger and the billing job, and protects the window in Kafka, before replaying',
          weight: 3,
          level: 'must',
        },
        {
          id: 'idempotent-replay',
          text: 'Replays from just before the rollout with a replay-safe handler, the unit decided per event and side effects off',
          weight: 3,
          level: 'must',
        },
        {
          id: 'verify-independently',
          text: 'Verifies the replayed totals against booking-db and scan-db before billing resumes',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'producer-fix-first',
          text: 'Fixes the producer with a new field and a version header before the replay, not a bare rollback',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    postmortem: {
      contributing:
        '- The unit of `delay` was nowhere in the contract: not in the field name, not in the schema documentation, not in a test. The meaning lived in two codebases.\n- A refactor to a shared library changed seconds to milliseconds, and the producer’s unit test was updated to the new value in the same pull request.\n- Registry compatibility and deserialization monitoring were the only event checks, and both are structural by design.\n- Records carried no producer version, so the rollout window could not be attributed from the data.\n- sla-ledger maintained daily totals and on-time counters by increment, so a replay was unsafe without a code change.\n- The billing job posted credit notes without any plausibility check.\n- Topic retention was 3 days, close to the time it took to notice.',
      detection:
        'Nothing technical alerted. The on-time dip was seen on Wednesday afternoon and attributed to snow. The first credit notes went out 13 hours after the rollout, and the incident was raised 46 hours after it, by a merchant question and a finance check on posted amounts. An alert on the median of non-zero delays, a billing gate at twice the trailing average, or a daily reconciliation with depot scans would each have caught it on Wednesday.',
      actions:
        '- Add `delay_ms` with its unit in the name and documentation; keep `delay` in seconds; announce and version the eventual retirement. Owner: delivery-tracking team. Done in 4.2.1.\n- Add a producer contract test with known delivery windows and scans and the expected field values, and a consumer-side test fed with the same fixtures. Owner: delivery-tracking and sla-ledger teams.\n- Write the producer version as a record header from the shared Kafka client library, for every producer. Owner: platform team.\n- Derive sla-ledger totals and counters from per-parcel rows, put notifications behind a replay switch, and write the replay runbook. Owner: sla-ledger team.\n- Alert on the distribution of `delay` and gate the billing job on credits above twice the 30-day average, with a human release. Owner: billing team and SRE.\n- Keep billing-relevant topics for 14 days. Owner: platform team.\n- Correct the credit notes of Wednesday and Thursday as decided by finance, with a message from account management. Owner: business owner for billing.',
    },
  },

  leadership: {
    roles: [
      {
        role: 'incident-commander',
        responsibilities: [
          'Decide that correct credits come before fast credits: consumer and billing paused, the window protected in Kafka, then repair',
          'Keep the decision log: what is paused, the replay plan and its deadline, and what would change the plan',
          'Separate the ledger repair, owned by engineering, from the credit-note decision, owned by the business',
        ],
        constraints: ['Does not change production directly', 'Does not decide what merchants are told or charged'],
      },
      {
        role: 'operations-lead',
        responsibilities: [
          'Raise retention on parcel-delivered and confirm the earliest retained offset still covers Wednesday',
          'Pause sla-ledger and the billing job, export the committed offsets, and run the replay with a dry run first',
          'Coordinate the producer fix and the resolution of the ambiguous window events',
        ],
        constraints: [
          'No offset reset without a preview and a second engineer reading it',
          'No replay through a handler that increments totals',
          'One production change at a time',
        ],
      },
      {
        role: 'communications-lead',
        responsibilities: [
          'Brief account managers, support and executives on the agreed cadence',
          'Draft the merchant message once the business owner has decided how credit notes are corrected',
        ],
        constraints: [
          'Every figure comes from an exhibit or the operations lead, with its time',
          'No message tells merchants a credit will be reversed before the business owner has decided',
        ],
      },
      {
        role: 'scribe',
        responsibilities: [
          'Record the offsets before and after every reset, the retention change and every pause',
          'Record each decision with its evidence and owner',
        ],
        constraints: ['Records observations and decisions, not who is at fault'],
      },
      {
        role: 'subject-matter-expert',
        responsibilities: [
          'The delivery-tracking owner confirms the unit change and builds 4.2.1',
          'The sla-ledger owner builds the replay mode and the overrides',
          'A data engineer runs the recompute from booking-db and scan-db',
        ],
        constraints: ['Advise the operations lead; make no production change on their own'],
      },
      {
        role: 'business-owner',
        responsibilities: [
          'The head of billing agrees to pause posting and decides how the posted overstatement is corrected',
          'Approves any goodwill threshold with the finance director',
        ],
        constraints: [
          'Credit notes follow the contract terms, or the deviation is documented as goodwill',
          'Large merchants hear from their account manager before any adjusting note arrives',
        ],
      },
    ],
    stakeholders: [
      {
        audience: 'engineering',
        needs:
          'The current hypothesis, who changes what, the replay deadline and the signals that would change the plan.',
        cadence: '20 minutes in the incident channel',
      },
      {
        audience: 'customer-success',
        needs:
          'Account managers need to know which merchants are affected and by how much, what to say to a merchant who asks today, and what not to promise until finance decides.',
        cadence: '60 minutes, and at once when the credit-note decision is made',
      },
      {
        audience: 'support',
        needs: 'How to answer merchants who ask about credits in the portal or on their notes, and where to send them.',
        cadence: 'once now, then when anything changes',
      },
      {
        audience: 'executives',
        needs:
          'The size of the overstatement already sent, the options for correcting it with their cost, the risk of more, and when the ledger will be right.',
        cadence: 'at 12:00, then every two hours, or at once if the scope widens',
      },
      {
        audience: 'customers',
        needs:
          'The affected merchants, contacted individually: what was wrong in their credit notes, what happens next and what it means for their invoice. There is no outage to put on a status page.',
        cadence: 'once, after the business owner decides, before any adjusting note',
      },
    ],
    impactData: [
      {
        id: 'posted-overstatement',
        label: 'Credits overstated in credit notes already posted (Wed and Thu)',
        value: 148884,
        unit: 'EUR',
        exhibit: 'merchant-impact',
      },
      {
        id: 'merchants-affected',
        label: 'Merchants with an overstated credit note',
        value: 1116,
        unit: 'merchants of 1,240',
        exhibit: 'merchant-impact',
      },
      {
        id: 'largest-merchant',
        label: 'Overstatement for the largest merchant, Larkfield Home',
        value: 26732,
        unit: 'EUR',
        exhibit: 'merchant-impact',
      },
      {
        id: 'top-ten-share',
        label: 'Share of the overstatement with the 10 largest merchants',
        value: 47.2,
        unit: '%',
        exhibit: 'merchant-impact',
      },
      {
        id: 'small-merchants',
        label: 'Merchants overstated by less than EUR 100, together EUR 27,458.00',
        value: 948,
        unit: 'merchants',
        exhibit: 'merchant-impact',
      },
      {
        id: 'friday-rate',
        label: 'Overstatement accruing on Friday while sla-ledger runs',
        value: 7265,
        unit: 'EUR per delivery hour',
        exhibit: 'merchant-impact',
      },
      {
        id: 'on-time-misreported',
        label: 'On-time share shown to merchants by sla-ledger on Thursday, against 96.0% from depot scans',
        value: 93.4,
        unit: '%',
        exhibit: 'independent-check',
      },
      {
        id: 'retention-left',
        label: 'Retention of parcel-delivered; the replay start is Wednesday 12:55',
        value: 3,
        unit: 'days',
        exhibit: 'retention-config',
      },
    ],
    priorities: {
      decision:
        'At 11:30 the cause is understood. EUR 148,884.00 of excess credits has gone to 1,116 merchants, and about EUR 7,265 more is booked every delivery hour. The data needed for a replay becomes deletable on Saturday between 13:00 and 13:05. The leads must choose how to recover the ledger and, separately, how to correct the credit notes already sent.',
      options: [
        {
          id: 'pause-protect-replay',
          text: 'Pause sla-ledger and billing, raise retention, fix the producer, replay idempotently, verify, then decide the credit-note correction with finance',
          tradeoff:
            'The ledger becomes right and stays right, and nothing more goes to merchants. Costs some hours without live credits in the portal and a stale on-time dashboard, and needs the head of billing to agree to pause posting.',
        },
        {
          id: 'fix-forward-live',
          text: 'Roll the producer back, patch the consumer to milliseconds, and replay from the earliest offset while it keeps running',
          tradeoff:
            'Feels fastest and pauses nothing. It reads old events in the wrong unit, double-applies totals, notifies merchants again for every replayed credit, and makes the ledger harder to verify than before.',
        },
        {
          id: 'wait-for-monday',
          text: 'Roll the producer back now and plan the repair for Monday',
          tradeoff:
            'Avoids weekend work. The wrong window leaves retention on Saturday, Friday’s inflated credits are posted too, and repair becomes a rebuild from two systems of record.',
        },
      ],
      constraints: [
        'No credit note is posted from ledger data that has not been verified against the systems of record',
        'Protect the data needed for repair before anything that consumes time',
        'No replay through a handler that is not idempotent, and no merchant notification from a replay',
        'What merchants are owed is decided by the contract and the business owner, not by the replay',
      ],
    },
    escalation: [
      {
        when: 'Before pausing the billing job',
        to: 'The head of billing',
        why: 'Holding the nightly posting delays every merchant’s credits, including correct ones. It is a business decision, and finance must know the next run will not happen as usual.',
      },
      {
        when: 'Now: credit notes with EUR 148,884.00 of excess credits have been sent',
        to: 'The finance director and the executive on call',
        why: 'Money has been committed to customers on paper. Correcting or waiving it affects revenue and contracts, and needs an owner above the incident before anyone tells merchants.',
      },
      {
        when: 'If the replay cannot start by Saturday 12:00 (an hour before the oldest needed segment can be deleted at 13:00) and retention cannot be raised',
        to: 'The incident commander, who escalates to the platform team lead and the executive on call',
        why: 'After that the window can only be rebuilt from booking-db and scan-db, which needs two more teams and days of work; the decision to staff that must be made before the deadline, not after.',
      },
      {
        when: 'If the replayed totals disagree with the systems-of-record recompute',
        to: 'The incident commander, who keeps billing paused',
        why: 'The repair would replace one wrong number with another; verification is the gate for anything merchants see.',
      },
    ],
    referenceUpdates: [
      {
        id: 'account-managers-1140',
        audience: 'customer-success',
        at: '11:40',
        whatHappened:
          'Since Wednesday 13:02 our SLA credit system has overstated late-delivery credits for premium merchants because of a data error, not a change in delivery performance. Deliveries were as punctual as usual: 96.0% on time.',
        impact:
          'The credit notes for Wednesday and Thursday, already sent, overstate credits by EUR 148,884.00 in total across 1,116 merchants. Nearly half of it sits with ten merchants; Larkfield Home alone is overstated by EUR 26,732.00. The on-time figure in the portal has also been too low since Wednesday.',
        currentState:
          'Understood and contained: credit booking and tonight’s posting are paused while we recalculate. Portal credits show "being recalculated".',
        actions:
          'We will have corrected figures per merchant this afternoon. Finance decides by 17:00 how the posted notes are corrected. If a merchant asks today: their credits are being recalculated after a data error on our side, the delivery performance shown since Wednesday was too low, and you will contact them with corrected figures. Please call your top merchants on the attached list before 17:00.',
        nextUpdate: '12:40, or at once when finance decides',
        unknowns: 'Whether the excess will be reversed in full, in part or waived. Do not say either way.',
        annotation:
          'Account managers own the relationship, so they get exact figures per merchant, a sentence they can use today, and a clear line on what they must not promise. It also corrects the performance story merchants may have seen.',
        alternatives: [
          {
            text: '"There was a bug in credits; we will reverse the extra amounts next week."',
            whyWorse:
              'Promises a reversal that finance has not decided, and calls a decision about customer money a technical fix.',
          },
          {
            text: 'Wait until the corrected figures are final before telling account managers anything.',
            whyWorse:
              'Larkfield Home has already asked. Account managers would meet merchants unprepared and might confirm the wrong credits as correct.',
          },
        ],
      },
      {
        id: 'executives-1200',
        audience: 'executives',
        at: '12:00',
        whatHappened:
          'A release of our delivery tracking service on Wednesday at 13:02 changed the unit of a delay field without changing its format. The credit system read it in the old unit and booked late-delivery credits far above what merchants were owed.',
        impact:
          'Credit notes already sent for Wednesday and Thursday overstate credits by EUR 148,884.00, across 1,116 of 1,240 premium merchants; 47.2% of it is with ten merchants. Without the pause, tonight’s posting would have added about EUR 93,000 more. Delivery performance itself did not change.',
        currentState:
          'Contained at 11:20: no credits are booked or posted. The producer fix starts rolling out at 12:10, and corrected ledger figures are expected by about 16:00.',
        actions:
          'We chose correctness over keeping credits live: everything is recomputed and checked against our booking and scan systems before any figure goes to a merchant. Finance needs to decide how to correct the posted notes. Options: reverse all (1,116 adjusting notes); reverse only overstatements of EUR 100 or more and waive the rest (168 notes, EUR 27,458.00 waived); or waive all (EUR 148,884.00).',
        nextUpdate: '14:00',
        unknowns:
          'Merchant reaction to adjusting notes, and whether any contract requires notice before a correction. Legal is checking the premium terms.',
        annotation:
          'Executives get money, scope, what stopped it, and the one decision that is theirs, with each option’s cost. The mechanism is one sentence because it explains the fix, not because they need it.',
        alternatives: [
          {
            text: '"A schema issue caused incorrect credits; engineering is replaying the Kafka topic."',
            whyWorse:
              'Wrong about the schema, which was fine, and hides the business decision under engineering words. Nobody reading it knows that credits have already been sent to merchants.',
          },
          {
            text: 'Report the expected total of the full-day Friday overstatement as a loss.',
            whyWorse:
              'It was prevented by the pause and never posted; counting it inflates the incident and blurs what actually needs a decision.',
          },
        ],
      },
      {
        id: 'merchants-after-decision',
        audience: 'customers',
        at: 'Friday 17:30, after the decision',
        whatHappened:
          'Your SLA credit notes for 9 and 10 December were calculated from delivery data that our system misread after an update, so they show more late-delivery credit than your contract provides.',
        impact:
          'Your parcels were delivered as punctually as usual. The on-time figure in your portal for those days was too low and has been corrected.',
        currentState:
          'The corrected figures are in your portal now. For overstatements below EUR 100 you keep the credit; this is our error, not yours. Otherwise you will receive an adjusting credit note with your next invoice, showing both figures.',
        actions:
          'Nothing for you to do. Your account manager will call if the adjustment is above EUR 1,000. Reply to this message to talk to us before the adjustment is applied.',
        nextUpdate: 'Only if anything changes for your account.',
        unknowns: 'None for your account.',
        annotation:
          'An individual message, not a status page: there was no outage. It leads with what is true for the merchant (their deliveries were fine, the portal was wrong), takes responsibility, and states the decision and its effect on their invoice plainly. This version assumes finance chose the EUR 100 threshold.',
        alternatives: [
          {
            text: 'Send the adjusting credit notes without a message.',
            whyWorse:
              'An unexplained reduction of credits reads as a clawback and will be contested; the call volume and lost trust cost more than the message.',
          },
          {
            text: '"Due to a technical issue, some credits were incorrect."',
            whyWorse: 'Says nothing the merchant can check, and leaves them believing their deliveries were late.',
          },
        ],
      },
    ],
    referenceImpact: {
      estimates: [
        {
          id: 'prevented-tonight',
          label: 'Overstatement the 02:00 Saturday posting would have added without the pause',
          low: 93100,
          high: 94400,
          unit: 'EUR',
          arithmetic:
            'Low: Thursday’s full-day overstatement, EUR 117,326.00 - 24,229.00 = 93,097, rounded to 93,100. High: Friday’s observed rate of EUR 7,264.80 per delivery hour (EUR 24,216 from 08:00 to 11:20, 3.33 hours) × 13 delivery hours = 94,442, rounded down to 94,400.',
        },
        {
          id: 'goodwill-cost',
          label: 'Cost of the waiver options to the company',
          low: 27458,
          high: 148884,
          unit: 'EUR',
          arithmetic:
            'Low: waive only overstatements below EUR 100, which together are EUR 27,458.00 for 948 merchants, and reverse the rest. High: waive all, EUR 148,884.00. Reversing all is not a waiver: it costs nothing in credits but needs 1,116 adjusting notes.',
        },
        {
          id: 'adjusting-notes',
          label: 'Adjusting credit notes to send',
          low: 168,
          high: 1116,
          unit: 'merchants',
          arithmetic:
            'High: every merchant with an overstated note, 1,116. Low: with the EUR 100 threshold, 1,116 - 948 = 168. The ten largest carry EUR 70,226.00 and get a call from their account manager either way.',
        },
        {
          id: 'replay-deadline',
          label: 'Time left to replay the window from Kafka, from 11:00 on Friday',
          low: 26,
          high: 26.1,
          unit: 'hours',
          arithmetic:
            'The replay starts at Wednesday 12:55. Segments roll on the hour, as the earliest retained offsets at Tuesday 11:00 show, so 12:55 sits in the 12:00 to 13:00 segment, whose newest record is just before 13:00. Time-based retention deletes a segment 3 days after its newest record: Saturday 13:00, plus up to 5 minutes for the retention check, so 13:00 to 13:05. From Friday 11:00 that is 26.0 to 26.1 hours. Raising retention.ms removes the deadline.',
        },
      ],
      assumptions: [
        'Friday’s overstatement rate from 08:00 to 11:20 would have held until 21:00',
        'The recompute from booking-db and scan-db is correct; it is the system of record',
        'No merchant had a contract term for credits outside the standard premium tiers',
        'Segments roll on the hour with steady traffic, as the earliest retained offsets at Tuesday 11:00 show',
      ],
    },
    rubric: [
      {
        id: 'protect-repair-path',
        criterion: 'Protects the data needed for repair before spending time on anything else',
        looksLike:
          'The log shows retention raised, or the replay started, well before the Saturday deadline, with the arithmetic for the deadline.',
      },
      {
        id: 'two-decisions',
        criterion: 'Separates the ledger repair from the credit-note correction',
        looksLike:
          'Engineering owns making the ledger right; the head of billing and finance own what merchants are owed, with the options and their cost written down.',
      },
      {
        id: 'impact-range-with-arithmetic',
        criterion: 'States money and merchant impact as figures and ranges with their arithmetic',
        looksLike:
          'Posted overstatement, merchants affected, concentration in the top ten, the prevented posting and the cost of each correction option, each traced to an exhibit.',
      },
      {
        id: 'update-fits-audience',
        criterion: 'Each update answers the six questions in its audience’s terms',
        looksLike:
          'Per-merchant figures and a safe sentence for account managers, money and the decision for executives, an individual message for merchants that says their deliveries were fine.',
      },
      {
        id: 'escalate-before-acting',
        criterion: 'Escalates the billing pause and the posted overstatement before acting on them',
        looksLike:
          'The head of billing agrees to pause posting, and the finance director knows about the posted notes before anyone tells merchants.',
      },
      {
        id: 'blameless-language',
        criterion: 'Updates and the log are blameless',
        looksLike:
          'The refactor is described as a reasonable change whose effect on meaning no check could see, not as a developer’s mistake.',
      },
    ],
  },

  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: '9cd94a12b44f79a9',
    limitations:
      'New incident (P7B.5) reviewed by an independent model against the Avro 1.12 spec, Confluent compatibility docs and Kafka 4.1 offset-reset docs; observed exhibits matched to real fastavro 1.14.0 and Kafka 4.1.0 runs; credit and retention arithmetic recomputed; findings applied and re-reviewed. Leadership is self-assessed rehearsal. No human review.',
  },
})
