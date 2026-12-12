import { code, defineLessons } from '../define'

/**
 * Schema evolution of events: rollout order, compatibility modes, defaults, semantic breaks,
 * replay and CDC boundaries. The tables are the observed output of
 * docs/verification/part7b/schema-evolution/schema_evolution.py (fastavro 1.14.0, Python
 * 3.11.2), recorded in docs/verification/part7b/schema-evolution.md.
 */
export default defineLessons([
  {
    id: 'messaging-schema-evolution',
    title: 'Schema evolution of events: compatibility, meaning and replay',
    objectives: [
      { concept: 'schema-evolution', objective: 'se-compat-modes' },
      { concept: 'schema-evolution', objective: 'se-semantic' },
      { concept: 'schema-evolution', objective: 'se-replay' },
      { concept: 'schema-evolution', objective: 'se-cdc' },
    ],
    level: 3,
    prerequisites: ['consumer-groups-offsets', 'json-and-serialization', 'idempotency'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['consumer-groups-offsets', 'json-and-serialization', 'idempotency'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: an Avro change under BACKWARD',
        items: [{ kind: 'question', id: 'kafka-operations-001' }],
      },
      {
        id: 'evolution-explained',
        type: 'explanation',
        title: 'Readers, writers, rollout order and meaning',
        depths: {
          refresher: [
            '- An event is written once and read many times: by consumers deployed at different moments, and again whenever someone replays the log.',
            '- **Backward compatible**: a reader with the new schema can read data written with the old one. Upgrade **consumers first**.',
            '- **Forward compatible**: a reader with the old schema can read data written with the new one. Upgrade **producers first**.',
            '- **Full**: both, so producers and consumers can be upgraded in any order. **Transitive** variants check against every earlier version, not only the last.',
            '- Adding a field is safe for new readers only if it has a **default**; removing a field is safe for old readers only if they had a default for it.',
            '- All of this is about the **representation**. A field that keeps its name and type but changes its **meaning** (a unit, a sign, "including VAT") passes every check and breaks the business result.',
            "- A **replay** reads old events with today's reader: it needs retention, readable old schemas, an idempotent consumer and suppressed side effects.",
          ].join('\n'),
          foundational: [
            'A REST API and its clients usually change together within days. An event log is different. The producer writes an event today; a consumer deployed last month reads it tomorrow; a new consumer replays it next year. So every change to an event has to answer two questions: **can the readers that exist decode what the writers write**, and **do they still understand it correctly**.',
            '',
            '**Rollout order.** Suppose the producer adds a field. If consumers are upgraded first, they will meet old events that lack the field, so they need a default for it: the new reader must read old data (**backward compatibility**). If producers are upgraded first, old consumers will meet events with a field they do not know, and must ignore it: the old reader must read new data (**forward compatibility**). Confluent\'s Schema Registry names these modes BACKWARD ("upgrade all consumers before you start producing new events"), FORWARD ("first upgrade all producers") and FULL (both, so "you can upgrade the producers and consumers independently"). BACKWARD is its default.',
            '',
            '**Defaults and missing fields.** With JSON, compatibility depends entirely on how the reader is written. A reader that does `event.get("channel", "web")` reads old events; one that does `event["channel"]` crashes on them. With Avro, the rules are in the specification: the reader resolves the writer\'s schema against its own; a field the writer has and the reader does not is ignored; a field the reader has and the writer did not is filled from the reader\'s default, and is an error if there is none.',
            '',
            '**Representation versus meaning.** Compatibility modes compare schemas. They can tell you that every reader will decode every event. They cannot tell you that `amount` still means cents. If a producer starts writing micros into the same `long` field, every event still decodes, no consumer logs an error, and every total is wrong. Schema validation proves the shape; business correctness needs the meaning to be part of the contract: documented, tested on the producer side, and changed only by adding a new field or a new event type.',
          ].join('\n'),
          mechanism: [
            "**Avro schema resolution.** Avro binary data has no field names or tags, so it can be read only with the writer's schema. The reader supplies its own schema too, and the library resolves one against the other, field by field and by name:",
            '',
            '- A writer field that is missing from the reader is skipped.',
            "- A reader field that is missing from the writer takes the reader's default; with no default, resolution fails.",
            '- Types may be promoted: `int` to `long`, `float` or `double`. The reverse is not a promotion.',
            '',
            'In Kafka, the writer schema usually travels as a registry schema id in each message. The experiment below shows why that id matters: bytes decoded with the wrong writer schema were not detected, and a channel value came back as a currency.',
            '',
            '**What a mode checks.** BACKWARD and FORWARD compare a new schema with the **last** registered version only. A consumer that replays events written under several older versions needs the current schema to read all of them, which is what the `_TRANSITIVE` modes check. NONE disables the check.',
            '',
            '**Semantic compatibility.** A change is semantically compatible when every reader that decodes the value also interprets it correctly. Unit changes, sign conventions, a nullable field that starts meaning "unknown" instead of "zero", and an enum value whose business meaning shifts are all invisible to schema checks. The safe pattern is additive: keep the old field\'s meaning, add `amount_micros`, migrate consumers, then stop writing the old field through a deliberate, versioned change.',
            '',
            "**CDC boundaries.** Change data capture on raw tables publishes each row change. The consumer's contract is then the producer's **table layout**: a column rename, splitting a table, or a new internal status value becomes a breaking event change. One business operation that touches three tables arrives as three change events, which consumers must reassemble. Publishing a deliberately designed event through a transactional outbox keeps the internal schema private and the event contract explicit; CDC can still carry the outbox table to Kafka.",
          ].join('\n'),
          production: [
            '- **Pick the mode from the rollout you can guarantee.** BACKWARD if consumers deploy first, FORWARD if producers do, FULL when neither order can be controlled. Use a `_TRANSITIVE` mode for topics that are replayed.',
            '- **Give every new field a default**, and never change the meaning or unit of an existing field. Add a new field or a new event type instead.',
            '- **Put the meaning in the contract.** Document units and semantics in the schema, and add producer-side contract tests that assert values for known inputs. Compatibility modes cannot check them; data-contract rules can enforce some value constraints, but not a business meaning such as "includes VAT".',
            '- **Make replay routine.** Retention that covers the period you might rebuild, idempotent consumers, side effects behind a switch, and a written procedure for moving a consumer group.',
            '- **Do not expose tables as events by accident.** Prefer an outbox with designed events over raw table CDC for anything consumed outside the owning team.',
          ].join('\n'),
        },
        simplifications: [
          'Protobuf and JSON Schema registries follow the same ideas with different rules; only Avro and plain JSON are shown.',
          'Avro aliases, unions and logical types are left out.',
        ],
      },
      {
        id: 'resolution-table',
        type: 'diagram',
        title: 'Observed: which reader can read which writer',
        purpose:
          'Read each row in both directions. Adding a field with a default is the only change here that works both ways; each of the others breaks exactly one direction, and that direction decides which side must be upgraded first.',
        exhibit: {
          id: 'avro-resolution',
          kind: 'table',
          title:
            'fastavro 1.14.0 on Python 3.11.2: one OrderPlaced event per row, decoded with writer and reader schemas',
          command: 'python -I schema_evolution.py',
          columns: ['Change from v1', 'New reader, old event (backward)', 'Old reader, new event (forward)'],
          rows: [
            [
              'Add channel with default "web"',
              "{'order_id': 'o-1', 'amount': 1250, 'currency': 'EUR', 'channel': 'web'}",
              "{'order_id': 'o-3', 'amount': 4000, 'currency': 'EUR'}",
            ],
            [
              'Add channel without a default',
              'SchemaResolutionError: No default value for field channel in shop.OrderPlaced',
              "{'order_id': 'o-3', 'amount': 4000, 'currency': 'EUR'}",
            ],
            [
              'Remove currency (no default in v1) and add channel with default',
              "{'order_id': 'o-1', 'amount': 1250, 'channel': 'web'}",
              'SchemaResolutionError: No default value for field currency in shop.OrderPlaced',
            ],
            [
              'Promote amount from int to long',
              "{'order_id': 'o-1', 'amount': 1250, 'currency': 'EUR'}",
              'SchemaResolutionError: Schema mismatch: long is not int',
            ],
          ],
          caption:
            'Observed output, from docs/verification/part7b/schema-evolution.md. The same run decoded the remove-currency bytes as if v1 had written them and got no error: currency came back as \'app\', the channel value. JSON with a tolerant reader behaved like the first row; a reader using event["channel"] raised KeyError on the old event.',
        },
        alt: 'A table with four schema changes from version 1 and what happened in each direction. Adding channel with a default: the new reader reads the old event and fills channel with web; the old reader reads the new event and ignores channel. Adding channel without a default: the new reader fails with No default value for field channel; the old reader reads the new event. Removing currency, while also adding channel with a default: the new reader reads the old event without currency; the old reader fails with No default value for field currency. Promoting amount from int to long: the new reader reads the old event; the old reader fails with Schema mismatch: long is not int. The caption notes that decoding with the wrong writer schema returned the channel value app as the currency without an error, and that a strict JSON reader raised KeyError.',
      },
      {
        id: 'semantic-break',
        type: 'diagram',
        title: 'Observed: everything deserializes and the total is wrong',
        purpose:
          'Notice that the error column is zero in every row. Only a comparison with an independent total exposes the break, and a replay through a consumer "fixed" for micros is wrong in the other direction.',
        exhibit: {
          id: 'unit-change-totals',
          kind: 'table',
          title:
            'Five OrderPlaced events: 3 written in cents, 2 written in micros by a new producer with the same schema',
          command: 'python -I schema_evolution.py',
          columns: ['Reader', 'Events decoded', 'Errors', 'Total reported'],
          rows: [
            ['Avro, reader schema v2, consumer sums cents', '5 of 5', 0, '325062.40 EUR'],
            ['JSON, tolerant reader, consumer sums cents', '5 of 5', 0, '325062.40 EUR'],
            ['Consumer changed to micros, replaying from offset 0', '5 of 5', 0, '32.506240 EUR'],
            ['True total', '', '', '94.90 EUR'],
          ],
          caption:
            'Observed output, from docs/verification/part7b/schema-evolution.md. The amounts are 12.50, 9.90 and 40.00 EUR in cents and 25.00 and 7.50 EUR in micros. Fictional data.',
        },
        alt: 'A table of four rows. Avro with reader schema version 2 decodes 5 of 5 events with 0 errors, and a consumer summing cents reports 325,062.40 EUR. JSON with a tolerant reader also decodes 5 of 5 with 0 errors and reports 325,062.40 EUR. A consumer changed to micros and replaying from offset 0 decodes 5 of 5 with 0 errors and reports 32.506240 EUR. The true total is 94.90 EUR. Three events were written in cents and two in micros with the same schema.',
      },
      {
        id: 'worked-replay',
        type: 'worked-example',
        title: 'Worked example: repairing a read model after a unit change',
        problem:
          'The producer of `OrderPlaced` switched `amount` from cents to micros two days ago, with an unchanged schema, as in the table above. Consumer group `daily-revenue` upserts daily totals into PostgreSQL and calls a loyalty service to award points for each order. The topic `orders` has `retention.ms` of 604800000 (7 days). Repair the contract and rebuild the totals by replaying.',
        assumptions: [
          'The micros producer was rolled out from 2026-12-10 09:00 UTC, and every event carries a `producer-version` header.',
          'Every event has a unique `order_id`.',
          'Fictional system; the commands are illustrative and were not run against a broker.',
        ],
        steps: [
          {
            text: 'Fix the contract before touching consumers: the producer writes `amount` in cents again and adds a new field `amount_micros` with a default; the schema documents the unit of each.',
            why: 'Replaying while the producer still writes micros into `amount` only adds more wrong events. The additive change keeps old readers correct and gives new readers an explicit field.',
            state:
              'new events: amount in cents, amount_micros set | events since 2026-12-10 09:00 until the fix: amount in micros',
          },
          {
            text: "Check what can be replayed: the deploy was two days ago and retention is 7 days, so every affected event is still in the topic. Check that today's reader can read every schema version still retained.",
            why: 'A replay can only re-read what retention kept. Older history has to come from the system of record, and a reader that cannot resolve an old writer schema stops the replay halfway.',
            state: 'replay window: from 2026-12-10 08:55 UTC to now; all schema versions readable',
          },
          {
            text: 'Make the consumer safe to run twice: store one row per `order_id` with its amount in cents (an upsert), and compute daily totals from those rows. Interpret `amount` by the `producer-version` header of each event, not by deploy time: during a rolling deploy old and new producers run side by side, so events around 09:00 are mixed. Turn the loyalty calls off for the replay, or send them with the idempotency key `points:<order_id>`.',
            why: 'Every replayed event has been processed before. An increment (`total = total + amount`) would double the totals, and the loyalty service does not know it is a replay.',
            state: 'consumer: idempotent upsert by order_id; side effects suppressed',
          },
          {
            text: 'Move the consumer group to a point just before the deploy. Which commands do you run, in which order, and what do you check before executing?',
            why: 'Offsets can be reset only for a group whose consumers are inactive, and a reset to a time maps to a different offset on every partition, so the plan should be read before it is applied.',
            learnerCompletes: true,
            code: {
              language: 'bash',
              code: code`
                # 1. stop every daily-revenue consumer, then preview (no --execute: nothing changes)
                # The documented format is YYYY-MM-DDThh:mm:ss.sss with no time zone: check whether your
                # Kafka version reads it as local time, or run the tool on a host set to UTC.
                kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group daily-revenue \
                  --topic orders --reset-offsets --to-datetime 2026-12-10T08:55:00.000
                # 2. read the planned offset for each partition, then apply
                kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group daily-revenue \
                  --topic orders --reset-offsets --to-datetime 2026-12-10T08:55:00.000 --execute
              `,
            },
            state:
              'Stop all consumers of the group (the Kafka docs: "first make sure that the consumer instances are inactive"); run the reset without --execute and check one planned offset per partition; then run it with --execute and start the consumers in replay mode. The documented datetime format carries no time zone, so confirm that 08:55 is read as UTC.',
          },
          {
            text: "Throttle the replay: fewer records per poll (`max.poll.records`) and a pause between batches, while watching PostgreSQL latency and the group's lag.",
            why: 'A replay reads as fast as the broker can serve, which can saturate the database that live traffic also needs.',
            state: 'replay rate bounded; live queries unaffected',
          },
          {
            text: 'Verify the rebuilt totals against an independent source before switching the side effects back on.',
            why: 'Every row in the observed table decoded without error; only an independent total shows that the meaning is right.',
            state: 'rebuilt total 94.90 EUR matches the true total; loyalty calls re-enabled',
          },
        ],
        result:
          'The contract now carries the unit explicitly, the consumer re-reads two days of events idempotently, interprets each event by its producer version, and the rebuilt total matches the independent one. Nothing was paid or awarded twice, because the side effects were suppressed or keyed by order.',
        incorrectApproach: {
          approach:
            'Change the consumer to read `amount` as micros and reset the group to the earliest offset while it keeps running.',
          whyItFails:
            'The retained history still contains events in cents, so the "fixed" consumer is wrong the other way: the experiment reported 32.506240 EUR instead of 94.90 EUR. Offsets of a group with active consumers should not be reset, and without idempotency or suppressed side effects the replay doubles totals and loyalty points.',
        },
      },
      {
        id: 'apply-fee-change',
        type: 'application',
        title: 'Application: a fee that changed meaning, and a 30-day rebuild',
        item: { kind: 'question', id: 'kafka-operations-009' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Backward: new readers read old data, so upgrade consumers first. Forward: old readers read new data, so upgrade producers first. Full: either order.',
          'A new field needs a default for new readers to read old events; a removed field needs a default in old readers.',
          'Avro resolves the writer schema against the reader schema; decoding with the wrong writer schema can return wrong values without an error.',
          'Compatibility modes check the representation, never the meaning: a unit change decodes perfectly and corrupts every total.',
          'Change meaning only by adding a field or an event type, and test values on the producer side.',
          'A replay needs retention, readers for every retained version, an idempotent consumer, suppressed side effects, throttling and an independent check.',
          'Raw table CDC makes the table layout the contract; an outbox event keeps the contract explicit.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'apply-fee-change'] },
    resources: [{ kind: 'primer', id: 'kafka/ecosystem-operations' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '27e02926f2bc66d9',
    },
  },
])
