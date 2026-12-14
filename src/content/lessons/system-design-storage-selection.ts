import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'system-design-storage-selection',
    title: 'Choosing storage: access patterns, a system of record and derived stores',
    objectives: [
      {
        concept: 'storage-selection',
        objective: 'ss-fit',
      },
      {
        concept: 'storage-selection',
        objective: 'ss-choose',
      },
      {
        concept: 'storage-selection',
        objective: 'ss-derived',
      },
    ],
    level: 3,
    prerequisites: ['relational-model', 'database-indexes'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['relational-model', 'database-indexes'],
      },
      {
        id: 'storage-explained',
        type: 'explanation',
        title: 'Start from access patterns; add stores only for needs',
        depths: {
          refresher:
            '- List **access patterns** with volumes and freshness before naming a store.\n- Each store family fits some patterns and fits others poorly; see the table.\n- A relational database is a strong default for structured data with invariants; its limits are usually further away than assumed.\n- One **system of record** per piece of data. Search indexes, caches and analytical copies are **derived**: fed from the record, allowed to lag, rebuildable.\n- Feed search indexes and analytical copies by change data capture or an outbox; caches are usually invalidated and bounded by a TTL.\n- Across stores with no shared transaction (for example files and their metadata), **order the writes** so a crash leaves harmless garbage, not a dangling reference; sweep garbage only after a grace period.\n- Every extra store is another system to operate, secure, back up and keep consistent.',
          foundational:
            'A storage choice is hard to reverse once data accumulates, so it deserves a method rather than a preference. The method is to list the access patterns first: what is written and read, by which key or condition, how often, how large, how fresh it must be, and which invariants must hold. Then choose the fewest stores that serve those patterns.\n\n**Store families.** A relational database gives transactions, constraints and flexible queries over structured data; it absorbs a new query with an index. Key-value stores serve lookups by a known key at high rates. Document stores keep a whole aggregate together when it is read and written as a unit. Wide-column stores handle very large volumes when queries are known in advance and keyed by partition; each new query pattern usually needs a new table. Search engines provide ranked text search and faceting. Time-series databases serve append-heavy measurements queried by time range. Object storage holds large immutable files at the lowest cost per byte. A log such as Kafka carries ordered, replayable streams between systems.\n\n**A relational default.** For structured data with invariants, a relational database is a strong default, and its limits are usually further away than assumed: on one well-provisioned primary, thousands of small writes per second are routine, and replicas and a cache take key reads into the tens of thousands per second; measure for your row sizes and indexes. Moving away from it is justified by a measured need: write volumes beyond one node, a query shape it serves poorly, or a data shape that does not fit.\n\n**System of record and derived data.** For each piece of data, one store is the **system of record**, the authority on its current value. Other stores holding the same data, such as a search index, a cache or an analytical copy, are **derived**: they are fed from the record, may lag it, and can be rebuilt from it. Feeding them by **dual writes**, where the application writes to both, loses or reorders updates when a write fails or the process crashes between them. Change data capture or a transactional outbox feeds search indexes and analytical copies reliably; caches are usually invalidated on change and bounded by a time to live instead.\n\n**Writes across stores.** Some data necessarily spans stores with no shared transaction, such as files in object storage and their metadata in a database. Order the writes so that a crash leaves harmless garbage rather than a broken reference: upload and verify the file, then insert the row that points to it; on deletion, remove the row first and the file later. A periodic sweep removes unreferenced files. Use a new, never-reused key per object, and let the sweep delete only unreferenced files older than a grace period longer than any ingestion, so it cannot race an upload in progress. Delete files only after a grace period too, so readers holding a link do not fail. Verify by checksum or a metadata read; S3 has been strongly read-after-write consistent since December 2020, but check the guarantee of any other store.\n\n**The cost of each store.** Every store adds operation, security, backups, monitoring, upgrades and a consistency path to keep correct. A design with five specialised stores for a modest workload is usually worse than one with two.',
        },
        simplifications: [
          'Graph databases, vector indexes and embedded stores are left out; the method is the same.',
          'Partitioning and replication of each store are covered in their own lessons.',
        ],
      },
      {
        id: 'families-table',
        type: 'diagram',
        title: 'Store families: where each fits and fits poorly',
        purpose:
          'Use the table to test each proposed store against an access pattern, and notice that "being the system of record" is not a fit for every store.',
        exhibit: {
          id: 'store-families',
          kind: 'table',
          title: 'Store families, the access patterns they serve and where they fit poorly',
          columns: ['Family', 'Fits', 'Fits poorly'],
          rows: [
            [
              'Relational',
              'Transactions, constraints, ad hoc queries and joins over structured data',
              'Write rates beyond one primary; very large append-only volumes',
            ],
            ['Key-value', 'Lookup and update by a known key at high rates', 'Queries by anything other than the key'],
            [
              'Document',
              'Whole aggregates read and written together, varying shape',
              'Many-to-many relationships and joins; invariants spanning documents (multi-document transactions exist in some products but cost more)',
            ],
            [
              'Wide-column',
              'Very large volumes with known, partition-keyed queries',
              'New query patterns (each usually needs a new table and backfill)',
            ],
            ['Search index', 'Ranked text search, faceting, typo tolerance', 'Being the system of record'],
            [
              'Time-series',
              'Append-heavy measurements queried by time range with downsampling',
              'Updates and relational queries',
            ],
            [
              'Object storage',
              'Large immutable files read whole or by byte range, at the lowest cost per byte',
              'Small records, partial updates, queries',
            ],
            [
              'Log (for example Kafka)',
              'Ordered, replayable streams of events between systems',
              'Lookup by key or ad hoc queries',
            ],
          ],
          caption: 'Products blur these lines; judge a product by the guarantees and query shapes it actually offers.',
        },
        alt: 'A table of eight store families. Relational fits transactions, constraints and ad hoc queries, and fits poorly write rates beyond one primary. Key-value fits lookups by key, poorly other queries. Document fits whole aggregates, poorly joins and invariants spanning documents. Wide-column fits large volumes with known queries, poorly new query patterns. Search index fits ranked text search, poorly being the system of record. Time-series fits measurements by time range, poorly updates. Object storage fits large immutable files, poorly small records and queries. A log fits replayable event streams, poorly lookups by key.',
      },
      {
        id: 'worked-storage',
        type: 'worked-example',
        title: 'Worked example: storage for a tide-gauge network',
        problem:
          'Saltmarsh Coastal Data, a fictional agency, runs 300 tide gauges. Each reports a water level every 10 seconds. Users view the last 24 hours of a gauge at full resolution and the last 10 years as hourly averages, and download raw monthly files. Gauge metadata (location, datum, calibration history) changes a few times a year and must be exact, because a wrong datum corrupts every reading interpreted with it. Choose the stores.',
        assumptions: [
          'About 2.6 million readings a day in total (300 gauges × 8,640 readings).',
          'One small team operates the system.',
          'Raw monthly files are kept for 50 years.',
        ],
        steps: [
          {
            text: 'List the access patterns: append 30 readings per second; read a gauge by time range at full or hourly resolution; download monthly raw files; read and update gauge metadata with an exact history.',
            why: 'The stores follow from these patterns, not from the data types.',
          },
          {
            text: 'Keep gauge metadata in a relational database as the system of record, with calibration history as rows valid over time ranges.',
            why: 'It is small, structured and must be exact; constraints and transactions protect it.',
            learnerCompletes: true,
          },
          {
            text: 'Store readings in the same relational database, partitioned by month, with an hourly-average table maintained as readings arrive; or use a time-series extension of it if one is available. Thirty inserts a second is small. Drop full-resolution partitions once their month is in object storage and the hourly rollup is complete.',
            why: 'The load does not justify a second database, and keeping readings next to metadata keeps queries and backups simple.',
          },
          {
            text: 'Write each closed month to object storage as a raw file, then record its checksum and location in the database; users download from object storage.',
            why: 'Large immutable files belong in object storage; the row is written after the file, so a listed file always exists.',
          },
          {
            text: 'Do not add a separate time-series database, a document store or a search engine; note what would change that, for example tens of thousands of gauges or sub-second readings.',
            why: 'Each store must answer a need the others cannot; naming the trigger keeps the decision honest.',
          },
        ],
        result:
          'One relational database as the system of record for metadata, recent readings and the hourly rollup; the monthly raw files in object storage, written before their catalogue rows, become the record for older full-resolution readings. Two stores, each with a clear job.',
        incorrectApproach: {
          approach:
            'A time-series database for readings, a document store for gauge metadata "because it is JSON", object storage for files and a search engine for finding gauges.',
          whyItFails:
            'Four systems for 30 writes a second. Interpreting a reading needs a join across stores in application code, and a calibration correction cannot be applied atomically with the readings it affects, so readings can be interpreted with the wrong datum. One small team must also operate, secure and back up all four.',
        },
      },
      {
        id: 'recall-derived',
        type: 'recall',
        title: 'Check: where the search index belongs',
        item: {
          kind: 'question',
          id: 'sysdesign-modeling-012',
        },
      },
      {
        id: 'apply-choose',
        type: 'application',
        title: 'Application: choosing a data store from four access patterns',
        item: {
          kind: 'question',
          id: 'sysdesign-modeling-003',
        },
      },
      {
        id: 'transfer-eo',
        type: 'transfer',
        title: 'Transfer: storage for an Earth-observation catalogue',
        item: {
          kind: 'question',
          id: 'sysdesign-modeling-013',
        },
        shift:
          'The data now spans files and metadata in stores with no shared transaction, so the ordering of writes, not a transaction, keeps the catalogue honest.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'List access patterns, volumes, freshness and invariants before naming a store.',
          'A relational database is a strong default for structured data with invariants.',
          'One system of record per piece of data; other copies are derived and rebuildable.',
          'Feed search indexes and analytical copies by change data capture or an outbox, not by dual writes.',
          'Without a shared transaction, order writes so a crash leaves garbage, not a dangling reference.',
          'Each extra store must earn its operating cost.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-derived', 'apply-choose', 'transfer-eo'],
    },
    resources: [
      {
        kind: 'primer',
        id: 'system-design/data-api-modeling',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation'],
      fingerprint: '52c5729c28208dd4',
      limitations:
        "Part 7A. Second-model review, three rounds; PostgreSQL (B-tree and LIKE, full-text search, GiST), PostGIS, S3 consistency, search-engine reindexing and DDIA (1st edition) checked from model knowledge, not fetched. Arithmetic recomputed. Findings applied, the last verbatim. Store fit and when to add a store are judgement. No human review.",
    },
  },
])
