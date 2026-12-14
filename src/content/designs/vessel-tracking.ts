import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-vessel-tracking',
  title: 'Real-time vessel tracking from AIS data',
  summary:
    'Ingest duplicated, out-of-order position reports for 300,000 vessels, serve the latest positions by map area and trajectories over time, raise geofence alerts, and push live updates to map clients.',
  difficulty: 'advanced',
  tags: ['geospatial', 'stream-processing', 'event-time', 'deduplication', 'time-series', 'websockets', 'fan-out'],
  relatedModules: ['kafka', 'databases', 'redis-caching', 'distributed-systems', 'networking-api'],
  estimatedMinutes: 60,

  sections: {
    problem: {
      brief:
        'A maritime data company tracks about **300,000 vessels** worldwide. Ships broadcast AIS position reports by radio. The company receives them through its own network of terrestrial receivers along the coasts and through satellite feeds bought from providers. The same transmission is often received by several stations, and satellite data arrives minutes to hours after it was sent.\n\nDesign the platform that ingests these reports and serves: a live map (the vessels in the area a user is looking at, moving as updates arrive), the track of a vessel over time, and alerts when a vessel enters or leaves a defined area such as a port.',
      prompts: [],
      reference:
        'The interesting parts are the properties of the input and the shape of the output. The input is duplicated, out of order and partly very late, so arrival order means little and every write has to be decided by event time. The output has three access patterns that pull in different directions: one current position per vessel queried by area, an ever-growing history queried by vessel and time, and a push stream to map clients in which the fan-out is far larger than the ingest. Most of the design follows from keeping those three apart.',
      rubric: [],
    },
    functional: {
      brief:
        'List the functional requirements you would confirm before designing. Group them by ingestion, querying and live delivery.',
      prompts: [
        'What must happen to a report between reception and being queryable?',
        'Which queries must be supported?',
        'What do map clients and alert subscribers receive?',
      ],
      reference:
        '- **Ingest** position reports from terrestrial receivers and satellite providers; decode, validate (a 9-digit vessel identifier, coordinates in range, the protocol\'s "not available" position values rejected) and normalise them.\n- **Deduplicate** reports received by more than one station or feed.\n- Handle **out-of-order and late** reports: the stored latest position of a vessel is the one with the newest event time, whatever the order of arrival.\n- **Latest position** per vessel, and **vessels in a viewport or region** (bounding box, polygon) by their latest positions.\n- **Trajectory** of a vessel between two times, at a resolution suited to the time span.\n- **Geofence alerts:** enter and exit events for defined areas (port arrival and departure), delivered to subscribers.\n- **Live updates** to map clients for the area they are viewing.\n- Static vessel data (name, type, dimensions) joined to positions for display.\n\nOut of scope unless asked: route prediction, collision detection, weather overlays, billing.',
      rubric: [
        { id: 'ingest-quality', text: 'Lists deduplication and out-of-order handling as requirements, not as implementation details', weight: 2, level: 'must' },
        { id: 'queries', text: 'Covers latest position, area queries and trajectories', weight: 2, level: 'must' },
        { id: 'alerts', text: 'Defines geofence alerts as enter and exit events', weight: 1, level: 'must' },
        { id: 'live', text: 'Scopes live updates to what a client is viewing', weight: 1, level: 'must' },
        { id: 'validation', text: 'Includes validation of identifiers and coordinates at ingestion', weight: 1, level: 'senior' },
        { id: 'scope', text: 'States what is out of scope', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief:
        'State the non-functional requirements with numbers. Be explicit about how fresh the map must be and how late data is treated.',
      prompts: [
        'How quickly must a received report appear on a map?',
        'How late may a report arrive and still be accepted?',
        'What must survive the loss of a component, and what may be rebuilt?',
      ],
      reference:
        '- **Freshness:** a terrestrial report is visible on maps within about 5 seconds of reception at p95. Satellite data is displayed with its true age; the system never presents old data as current.\n- **Lateness:** reports are accepted into history however late they arrive (days, after a receiver outage). A late report never moves a vessel backwards on the live map.\n- **Query latency:** viewport queries under 200 ms at p99; a 24-hour track under 500 ms; long historical queries may be asynchronous.\n- **Durability:** raw reports are not lost once acknowledged, because a radio transmission cannot be received again. The latest-position store and live subscriptions are derived state and may be rebuilt.\n- **Availability:** ingestion keeps accepting data when downstream stores are unavailable, by buffering. The live map degrades before it fails.\n- **Ordering:** per vessel only. There is no meaningful global order.\n- **Scale:** tens of thousands of raw messages per second, tens of thousands of concurrent map clients, years of history.\n- **Delivery:** duplicates are removed from stored data; a rare repeated delivery to a client is harmless, because applying a position update twice changes nothing.',
      rubric: [
        { id: 'freshness', text: 'Gives a freshness target and requires that old data is never shown as current', weight: 2, level: 'must' },
        { id: 'late', text: 'States a policy for late data: accepted into history, never regressing the live view', weight: 2, level: 'must' },
        { id: 'durable-raw', text: 'Distinguishes raw data that cannot be recreated from derived state that can', weight: 2, level: 'senior' },
        { id: 'per-vessel-order', text: 'Requires ordering per vessel only', weight: 2, level: 'senior' },
        { id: 'degrade', text: 'Requires ingestion to continue when downstream stores fail', weight: 1, level: 'senior' },
      ],
    },
    workload: {
      brief:
        'Assume: 300,000 active vessels; on average one unique position report per vessel every 30 seconds (vessels under way report every few seconds, moored ones every three minutes); each transmission is received about twice on average across stations and feeds; 60,000 concurrent map clients, each viewing about 150 vessels.',
      prompts: [
        'How do the write and read patterns differ between the latest positions and the history?',
        'Where is the workload skewed?',
        'Which is larger: ingest or delivery?',
      ],
      reference:
        '**Writes** are a steady stream of small records, with bursts when a satellite downlinks a pass or a receiver network reconnects and replays its buffer. Per vessel the rate varies by two orders of magnitude between a fast ferry and a moored tanker.\n\n**Latest position** is a small dataset (one record per vessel) with a very high update rate and spatial reads. **History** is append-mostly, grows without bound, and is read by vessel and time range; reads concentrate on the last hours and days.\n\n**The skew is geographic.** Vessels and receivers cluster in ports, straits and coastal shipping lanes. A handful of map tiles around the busiest ports hold thousands of vessels and attract the most viewers, while most of the ocean is empty. Any partitioning by location inherits that skew.\n\n**Delivery dominates.** Each unique report may be relevant to many viewers, so the outbound update stream is an order of magnitude larger than the inbound one, and a zoomed-out client could in principle ask for every vessel on Earth.',
      rubric: [
        { id: 'two-patterns', text: 'Contrasts the small, hot latest-position data with the large, append-mostly history', weight: 2, level: 'must' },
        { id: 'geo-skew', text: 'Anticipates geographic skew around ports and shipping lanes', weight: 2, level: 'senior' },
        { id: 'fan-out', text: 'Recognises that outbound delivery exceeds inbound ingest', weight: 2, level: 'senior' },
        { id: 'bursts', text: 'Expects bursts from satellite passes and receiver replays', weight: 1, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Estimate ingest, storage and delivery. Work through the steps below.',
      prompts: ['Which of these numbers shapes the architecture, and which turns out not to matter?'],
      reference:
        'Three conclusions. The latest-position dataset is tiny, about 150 MB, so it fits in memory on one machine and can be rebuilt quickly; its challenge is the update rate, not its size. History is the large dataset: tens of gigabytes a day at full resolution, which makes compression, downsampling and tiering necessary within the first year. And delivery, at 300,000 updates per second if nothing is throttled, is thirty times the unique ingest rate, so the effort belongs in throttling, batching and scoping what each client receives.',
      rubric: [
        { id: 'method', text: 'Derived unique and raw rates from fleet size, report interval and duplicate factor', weight: 2, level: 'must' },
        { id: 'history', text: 'Identified history as the large dataset and concluded that it needs downsampling or tiering', weight: 2, level: 'senior' },
        { id: 'fanout', text: 'Computed the delivery rate and compared it with ingest', weight: 2, level: 'senior' },
        { id: 'small-latest', text: 'Noted that the latest-position data is small enough to hold in memory and rebuild', weight: 1, level: 'senior' },
      ],
    },
    api: {
      brief:
        'Define the contracts: the internal position event, the query API, and the live subscription protocol between map clients and the platform.',
      prompts: [
        'What does the normalised position event contain?',
        'How does a client ask for "what I can see"?',
        'How does a client subscribe to live updates and change its viewport?',
      ],
      reference:
        '**Normalised position event** (internal, keyed by vessel id):\n\n```\n{ "mmsi": 200000123, "eventTime": "2026-03-01T10:15:02Z",\n  "receivedAt": "2026-03-01T10:15:03.412Z",\n  "lat": 51.9496, "lon": 4.1453, "sog": 11.2, "cog": 87.5, "heading": 88,\n  "navStatus": "UNDER_WAY", "source": "terrestrial", "receiverId": "rx-0412" }\n```\n\nBoth times are kept: `eventTime` decides ordering and freshness; `receivedAt` measures feed and pipeline latency.\n\n**Queries:**\n\n```\nGET  /v1/vessels?bbox=3.9,51.8,4.6,52.1&zoom=11     latest positions in a viewport\nGET  /v1/vessels/{mmsi}                               latest position and static data\nGET  /v1/vessels/{mmsi}/track?from=...&to=...&resolution=auto\nPOST /v1/geofences   { "name": "...", "polygon": { GeoJSON } }\n```\n\nAt low zoom levels the viewport query returns clusters (counts per cell), not individual vessels, and every response is capped.\n\n**Live updates** (WebSocket, or SSE plus a subscription call):\n\n```\n-> { "op": "subscribe", "tiles": ["11/1047/676", "11/1048/676"] }\n<- { "tile": "11/1047/676",\n     "updates": [ { "mmsi": 200000123, "lat": 51.9496, "lon": 4.1453, "cog": 87.5, "sog": 11.2, "t": 1772360102 } ] }\n```\n\nThe client loads a snapshot through the query API, subscribes to the tiles that cover its viewport, and applies an update only if its time is newer than what it shows. After a reconnect it reloads the snapshot; the stream is not replayed.',
      rubric: [
        { id: 'both-times', text: 'Carries both event time and reception time in the position event', weight: 2, level: 'must' },
        { id: 'viewport-query', text: 'Defines a bounded viewport query for latest positions', weight: 2, level: 'must' },
        { id: 'subscribe', text: 'Subscribes by tile or cell and lets the client change the subscription as the viewport moves', weight: 2, level: 'senior' },
        { id: 'snapshot-delta', text: 'Combines a snapshot with deltas, newer-wins on the client and a resync after reconnecting', weight: 2, level: 'senior' },
        { id: 'caps', text: 'Returns clusters and applies caps at low zoom levels', weight: 1, level: 'staff' },
      ],
    },
    dataModel: {
      brief:
        'Decide how the latest position, the history and the geofences are stored and indexed, and how duplicates are recognised.',
      prompts: [
        'What identifies a duplicate report?',
        'Which spatial index serves viewport queries, and what are the alternatives?',
        'How is history organised, and what happens to it as it ages?',
      ],
      reference:
        '**Identity of a report:** `(mmsi, eventTime)`, with a hash of the payload as a tie-breaker. A position report carries only the second of the minute in which it was sent, so the full event time is reconstructed: the receiving station\'s clock supplies the date, hour and minute, and the message supplies the second. Two stations that hear one transmission therefore derive the same event time and see the same payload. Near a minute boundary, a transmission sent at second 59 may be received after the station\'s minute has ticked over, so the reconstruction picks the minute that puts the event time closest to the station\'s reception time, allowing a few seconds for receiver clock error. Satellite reports arrive minutes or hours late, so the receiver\'s clock cannot supply the minute: the provider\'s timestamp supplies the date, hour and minute instead, and the message still supplies the second, with the same nearest-minute rule. A satellite copy then derives the same event time as a terrestrial copy of the same transmission, and the `(mmsi, eventTime)` key absorbs it however late it arrives. A second field of 60 to 63 carries no usable time; such reports take the reception time, are flagged approximate, and are deduplicated only within a short per-vessel window.\n\n**Latest position** (in memory): a record per vessel, `vessel:{mmsi}`, with position, course, speed, event time and source, replaced only when the incoming event time is newer. A **spatial index** over the same data serves area queries:\n\n- **Geohash-ordered sorted sets** (what the Redis geo commands use), split into one set per coarse cell so that no single key holds the whole fleet.\n- **H3** hexagonal cells: nearly uniform cell area and equidistant neighbours, good for aggregation and for pre-filtering geofences; needs a library and a mapping to what the map shows.\n- **Map tiles** (zoom/x/y): align exactly with what clients view and subscribe to; cell area varies with latitude.\n- **PostGIS** with a GiST index: the richest queries (true polygons, distances) at a higher cost per update.\n\n**History:** an append-only time-series table `position(mmsi, event_time, lat, lon, sog, cog, source)` with primary key `(mmsi, event_time)`, partitioned by time. The key makes inserts idempotent, which is the last line of defence against duplicates, and serves "track of vessel X between A and B". Ageing: full resolution for recent weeks, then **downsampled** (for example one point per five minutes, or a simplification that keeps turns and stops), compressed, and eventually moved to columnar files in object storage.\n\n**Geofences:** polygons in a relational table with a spatial index, loaded into the stream processor and pre-indexed by cell. Per vessel the processor keeps the set of fences it is currently inside, so that it emits transitions and not states.\n\n**Raw messages** are archived unmodified, so that decoding or deduplication rules can be corrected and history rebuilt.',
      rubric: [
        { id: 'dedupe-key', text: 'Defines what makes two receptions the same report', weight: 2, level: 'must' },
        { id: 'conditional', text: 'Replaces the latest position only when the incoming event time is newer', weight: 3, level: 'must' },
        { id: 'spatial-index', text: 'Chooses a spatial index for area queries and compares it with an alternative', weight: 2, level: 'must' },
        { id: 'history-key', text: 'Partitions history by time with a key that makes inserts idempotent', weight: 2, level: 'senior' },
        { id: 'ageing', text: 'Plans downsampling, compression and tiering of old history', weight: 2, level: 'senior' },
        { id: 'transitions', text: 'Keeps geofence membership per vessel so that transitions are emitted, not states', weight: 1, level: 'staff' },
        { id: 'raw', text: 'Archives raw messages so that history can be rebuilt after rule changes', weight: 1, level: 'staff' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: how reports get from the feeds to the stores, which stores exist, how queries are served and how live updates reach map clients.',
      prompts: [
        'Where is ordering per vessel established?',
        'Why are the latest-position path and the history path separate?',
        'How does an update find the clients that should see it?',
      ],
      reference:
        '**Ingestion gateways** terminate the feeds, decode and validate messages, attach event time and source, and append them to a **log partitioned by vessel id**. Partitioning by vessel puts all reports of one vessel in one partition, so one consumer handles a vessel at a time and per-vessel logic needs no locks. It does not sort them: the order within the partition is arrival order, not event-time order.\n\nThe **stream processor** removes duplicates and then decides by event time. A report newer than the stored latest position updates the latest-position store and its spatial index, is evaluated against geofences, and is published as an **accepted-position** event. An older one is history only.\n\nA **separate consumer group** writes history in batches and archives raw data. The separation matters: a slow history database must not delay the live map, and a backlog in live processing must not lose history.\n\nThe **query API** answers viewport queries from the latest-position store and track queries from the history store.\n\n**Live gateways** hold the client connections. Each keeps a map from tile to subscribed connections, consumes the accepted-position stream, and forwards each update to the subscribers of the tile it falls in, coalescing per vessel and batching per tile. Because the accepted stream is small, every gateway instance can consume all of it and filter locally, which avoids a routing tier.\n\nGeofence events go to a notifier that delivers them to subscribers.',
      rubric: [
        { id: 'partition-key', text: 'Partitions the log by vessel id and explains what that does and does not guarantee', weight: 3, level: 'must' },
        { id: 'event-time-decision', text: 'Decides updates to the latest position by event time in the processor', weight: 2, level: 'must' },
        { id: 'buffer', text: 'Uses the log to buffer bursts between ingestion and processing', weight: 1, level: 'must' },
        { id: 'separate-paths', text: 'Separates the live path from the history path so that neither can stall the other', weight: 2, level: 'senior' },
        { id: 'tile-fanout', text: 'Routes live updates to clients by tile or cell subscription', weight: 2, level: 'senior' },
        { id: 'local-filter', text: 'Justifies how updates reach the right gateway (local filtering or a routing layer) from the stream size', weight: 1, level: 'staff' },
      ],
    },
    technology: {
      brief:
        'Choose concrete technologies for the log, the stream processing, the latest-position store, the history store and the client push channel. Justify each against an alternative.',
      prompts: [
        'Which store holds the latest positions and answers viewport queries?',
        'Which store holds the history, and why not the same one?',
        'WebSockets or server-sent events?',
      ],
      reference:
        '- **Kafka** for the log: partitioned by vessel id, with retention long enough to replay after a bug, and a **compacted topic** of accepted positions keyed by vessel id as a source from which the latest-position store can be rebuilt.\n- **Stream processing:** Kafka Streams or Flink with per-key state for deduplication and geofence membership; or plain consumers, since the essential logic (compare event times, upsert) is simple. Flink\'s event-time windows and watermarks help where order within a window matters, such as dwell-time rules. A watermark must not be held back indefinitely by one silent source.\n- **Redis** for latest positions: a hash per vessel updated by a script that compares event times atomically, and geo sets (`GEOADD`, `GEOSEARCH ... BYBOX`) per coarse cell for viewport queries. Two practical limits: the Redis geo commands accept latitudes only up to about ±85.05 degrees, and a viewport that crosses the antimeridian has to be split into two queries.\n- **PostgreSQL with TimescaleDB and PostGIS** for history: time partitioning, columnar compression of old chunks, continuous aggregates for downsampling, and spatial functions for the occasional question about a region and a period. A columnar analytical database or a wide-column store is the alternative at larger scale (see the variants).\n- **Object storage** with Parquet files for raw messages and cold history.\n- **WebSockets** for live updates, since the client also sends subscription changes. **SSE** is a sound alternative (simpler through proxies, automatic reconnection), with subscription changes sent as ordinary requests.\n- Why not one database for everything: about ten thousand spatially indexed upserts per second and scans over terabytes of history compete for the same I/O and maintenance budget. It is a valid choice at a smaller scale (see the variants).',
      rubric: [
        { id: 'justify', text: 'Justifies the latest-position store by update rate and spatial reads', weight: 2, level: 'must' },
        { id: 'history-store', text: 'Chooses a history store for time-range reads, compression and ageing, and says why it is separate', weight: 2, level: 'must' },
        { id: 'atomic-compare', text: 'Makes the compare-by-event-time-and-replace atomic in the store', weight: 2, level: 'senior' },
        { id: 'push-choice', text: 'Weighs WebSockets against SSE for this traffic pattern', weight: 1, level: 'senior' },
        { id: 'compaction', text: 'Provides a rebuild source for the latest positions (compacted topic or equivalent)', weight: 2, level: 'staff' },
        { id: 'limits', text: 'Knows practical limits of the chosen spatial index (latitude range, antimeridian, hot keys)', weight: 1, level: 'staff' },
      ],
    },
    scaling: {
      brief: 'Explain how each part scales, and where the design stops scaling.',
      prompts: [
        'What is the first bottleneck as feeds are added?',
        'What is the first bottleneck as map users are added?',
        'How do you handle the busiest port and the zoomed-out world view?',
      ],
      reference:
        '- **Ingest and log:** gateways are stateless; the log scales with partitions. Choose the partition count with generous headroom at the start, because changing it later maps vessels to different partitions and breaks per-vessel locality while old and new data coexist.\n- **Processing:** consumers scale up to the partition count. Deduplicate early, so that everything downstream sees unique reports only. Vessel ids hash evenly, so partitions are balanced although geography is not.\n- **Latest-position store:** small, and the update rate fits a few shards. The skew appears in the spatial index: cells around the busiest ports are hot for both writes and reads. Use finer cells where density is high, and cache viewport responses for a second or two.\n- **History:** scales by time partitioning, compression, downsampling and tiering to object storage. Reads of old data are rare and may be slower.\n- **Live delivery:** the largest stream. Each gateway holds tens of thousands of connections, and gateways scale horizontally. Reduce the work per client: coalesce to the latest update per vessel, send one batch per tile per second, **throttle by zoom** (at low zoom, slower updates and clusters instead of vessels), and cap the number of tiles a client may subscribe to.\n- **World view:** never individual vessels. Serve pre-aggregated density per cell, which a CDN can cache.\n- **Where it stops:** every gateway consuming the whole accepted stream is fine at ten thousand updates per second and wasteful at a million. Beyond that, route by tile through a publish-subscribe layer.',
      rubric: [
        { id: 'partitions', text: 'Scales the log by partitions and plans the count ahead because of key remapping', weight: 2, level: 'must' },
        { id: 'fanout-control', text: 'Controls delivery volume by coalescing, batching and throttling', weight: 2, level: 'must' },
        { id: 'dedupe-early', text: 'Deduplicates early so that downstream tiers see unique reports only', weight: 2, level: 'senior' },
        { id: 'zoom', text: 'Serves clusters or aggregates at low zoom instead of individual vessels', weight: 2, level: 'senior' },
        { id: 'hot-cells', text: 'Addresses hot cells around busy ports', weight: 1, level: 'senior' },
        { id: 'limit', text: 'States where the chosen fan-out approach stops scaling and what replaces it', weight: 1, level: 'staff' },
      ],
    },
    consistency: {
      brief:
        'State the ordering, delivery and consistency guarantees of each path, and how late data is treated.',
      prompts: [
        'Event time or arrival time: which decides what?',
        'At-least-once or exactly-once processing, and why is that sufficient?',
        'In what ways are the stores allowed to disagree?',
      ],
      reference:
        '**Event time decides state; arrival time decides nothing.** A report replaces the latest position only if its event time is newer. A satellite report from two hours ago about a vessel last heard three hours ago does update the map, and is displayed with its age. The same report about a vessel heard ten seconds ago goes to history only.\n\n**Processing is at-least-once with idempotent effects**, which is simpler and cheaper than exactly-once and gives the same result here:\n\n- The latest-position update is a conditional replace: applying it twice changes nothing.\n- History inserts are keyed by `(mmsi, event_time)`: a duplicate is a no-op.\n- A map client applies an update only if it is newer than what it shows.\n\nA short deduplication window per vessel (seconds to minutes) exists to avoid wasted work and repeated geofence evaluations, not for correctness.\n\n**The stores are eventually consistent with each other.** The newest point of a track may not yet be in the history store, and the latest-position store may be a moment ahead of or behind a client\'s live stream. The client reconciles by event time.\n\n**Geofence events** are the one place in which order matters: an exit processed before its entry is wrong. Transitions are derived per vessel from the reports that advance the latest position, which are in event-time order by construction. Late reports do not produce live alerts, and port-call records are corrected by a periodic recomputation from history.\n\n**Clocks:** event time comes from receivers and providers, so a receiver with a wrong clock produces plausible but wrong data. Reject event times that lie in the future beyond a small tolerance: a single report dated far ahead would otherwise block every later update for that vessel. Track clock offsets per receiver.',
      rubric: [
        { id: 'event-time', text: 'Uses event time, not arrival time, to decide the latest position', weight: 3, level: 'must' },
        { id: 'idempotent', text: 'Chooses at-least-once processing with idempotent writes and explains why exactly-once is unnecessary', weight: 3, level: 'must' },
        { id: 'late-policy', text: 'States what a late report does and does not change', weight: 2, level: 'senior' },
        { id: 'eventual', text: 'Accepts that the stores are eventually consistent with each other and says how clients reconcile', weight: 1, level: 'senior' },
        { id: 'geofence-order', text: 'Treats geofence transitions as order-sensitive and handles late data for them', weight: 2, level: 'staff' },
        { id: 'clock', text: 'Guards against wrong receiver clocks, in particular event times in the future', weight: 1, level: 'staff' },
      ],
    },
    failure: {
      brief: 'Walk through the failure modes and what the system does in each.',
      prompts: [
        'The latest-position store is lost: what do users see, and how is it rebuilt?',
        'The processors fall behind: what is wrong with the map?',
        'A receiver network reconnects after hours offline: what happens?',
      ],
      reference:
        '- **Processor crash or rebalance:** another consumer resumes from the committed offset and reprocesses some reports. Idempotent effects make that harmless.\n- **Processing lag:** the map shows positions that are older than they should be. Showing the age of each position keeps that honest. Lag is measured in seconds.\n- **Latest-position store unavailable:** viewport snapshots fail or fall back; live updates and history continue, because they do not pass through it. Rebuild from the compacted topic.\n- **History store slow or down:** its consumer group lags and the log buffers. Nothing else is affected, provided that retention exceeds the longest tolerated outage.\n- **A feed or receiver network silent:** vessels in its area visibly age. Monitor message rates per source; silence is a failure that raises no error.\n- **A replay of old data after a reconnection:** absorbed by the log, written to history, ignored by the live map wherever newer positions exist.\n- **Bad data:** an invalid or shared vessel id, a position jump of thousands of kilometres, a clock far in the future. Validate, flag implausible speed between consecutive positions, and never let one report with a future time block a vessel\'s updates.\n- **Live gateway crash:** clients reconnect elsewhere with jittered backoff, to avoid a reconnection storm, reload the snapshot and resubscribe.\n- **Slow client:** a bounded buffer per connection; drop intermediate updates, since only the latest position matters, and disconnect a client that stays behind.\n- **Malformed message:** set it aside with its raw bytes and move on. One bad sentence must not stop a partition.',
      rubric: [
        { id: 'idempotent-recovery', text: 'Relies on idempotent effects to make reprocessing after a crash harmless', weight: 2, level: 'must' },
        { id: 'isolation', text: 'Isolates store failures through separate consumers and buffering in the log', weight: 2, level: 'must' },
        { id: 'rebuild', text: 'Explains how the latest-position store is rebuilt', weight: 2, level: 'senior' },
        { id: 'silent-source', text: 'Treats a silent feed as a failure that must be detected by rate', weight: 2, level: 'senior' },
        { id: 'slow-client', text: 'Bounds per-connection buffers and drops intermediate updates for slow clients', weight: 2, level: 'senior' },
        { id: 'bad-data', text: 'Handles implausible data and reconnection storms', weight: 1, level: 'staff' },
      ],
    },
    security: {
      brief: 'Consider how the platform and its data can be abused, and how far the input can be trusted.',
      prompts: [
        'Can the position data itself be trusted?',
        'How do you protect the query API and the live channel from scraping and overload?',
        'Who may define geofences and receive alerts?',
      ],
      reference:
        '- **The input is unauthenticated.** AIS is broadcast in the clear and unsigned: a transponder can report a false position or another vessel\'s identifier. The platform cannot prevent that, but it should not amplify it: plausibility checks, comparison across sources, quality flags on the data, and no automatic high-consequence action on a single report.\n- **Feed authentication:** receivers and providers authenticate to the ingestion gateway (mutual TLS or keys). An attacker who can inject messages as a trusted receiver can draw anything on the map. Rate limits per source contain a misbehaving feed.\n- **Scraping and overload:** the dataset is the product. Authenticate API and live connections, apply rate limits per account and caps on viewport size, tiles and connections, and watch for systematic tiling of the globe.\n- **Authorisation:** some data may be restricted by licence or plan (satellite positions, depth of history). Enforce it in the API and, per subscription, in the live gateway.\n- **Geofences and alerts are tenant data:** a customer\'s areas of interest reveal its business. Isolate them per tenant, and validate the size and complexity of polygons so that a pathological one cannot degrade the processor.\n- **Webhooks:** sign outgoing alert requests, restrict target addresses so that they cannot reach internal networks, and time out and retry with backoff.\n- **Sensitive vessels:** policy may require certain vessels to be delayed or hidden. Build that filter into the serving layer.',
      rubric: [
        { id: 'untrusted-input', text: 'Recognises that AIS content is unauthenticated and limits the damage of false reports', weight: 2, level: 'must' },
        { id: 'scraping', text: 'Protects API and live channel with authentication, rate limits and caps', weight: 2, level: 'must' },
        { id: 'feed-auth', text: 'Authenticates feeds and limits them per source', weight: 2, level: 'senior' },
        { id: 'tenant', text: 'Isolates geofences and alerts per tenant and validates polygons', weight: 1, level: 'senior' },
        { id: 'webhook', text: 'Secures outgoing webhooks (signing, target restrictions)', weight: 1, level: 'staff' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on, bearing in mind that missing data produces no errors.',
      prompts: [
        'How do you measure freshness end to end?',
        'How do you notice a feed that has gone quiet or has started sending bad data?',
        'Which signals show that live delivery is degrading?',
      ],
      reference:
        '- **End-to-end freshness:** time from `receivedAt` to visible in the latest-position store and to delivered to a client, as percentiles. Measured separately from **feed latency** (`receivedAt` minus `eventTime`) per source, which the platform does not control.\n- **Consumer lag** per consumer group, in seconds as well as in messages.\n- **Message rate per source**, with alerts on drops against the usual pattern for that source and hour: a silent receiver raises no error.\n- **Data quality:** duplicate ratio per source, rejected messages by reason, share of late reports and the distribution of their lateness, implausible jumps, event times in the future.\n- **Coverage:** the number of vessels with a position newer than 10 minutes, 1 hour and 24 hours. A falling count in one region points at a receiver or feed.\n- **Stores:** update and query latency, memory and replication for the latest positions; insert latency, compression backlog and disk growth against forecast for history.\n- **Live delivery:** connections per gateway, messages per second sent, updates dropped for slow clients, reconnect rate, subscriptions per tile (to find hot tiles).\n- **Geofence alerts:** evaluation latency, events per fence (to find a flapping fence), webhook failure rate.\n- **Synthetic check:** a test vessel injected at the gateway and observed through the query API and a live subscription.',
      rubric: [
        { id: 'freshness', text: 'Measures pipeline freshness end to end and separates it from feed latency', weight: 2, level: 'must' },
        { id: 'silence', text: 'Alerts on per-source message rates to detect silent feeds', weight: 2, level: 'must' },
        { id: 'quality', text: 'Tracks data-quality indicators: duplicates, lateness, rejects, implausible jumps', weight: 2, level: 'senior' },
        { id: 'coverage', text: 'Tracks coverage as the count of vessels with a recent position', weight: 2, level: 'senior' },
        { id: 'delivery', text: 'Monitors live delivery: connections, drops, reconnects, hot tiles', weight: 1, level: 'senior' },
        { id: 'synthetic', text: 'Adds a synthetic end-to-end probe', weight: 1, level: 'staff' },
      ],
    },
    cost: {
      brief:
        'Discuss what drives the cost of this platform, and how the design compares with a simpler and a more elaborate alternative.',
      prompts: [
        'Which component dominates the cost after a year?',
        'What would you build for a single region and a small team?',
        'Which parts would you not build yourself?',
      ],
      reference:
        'After a year the dominant costs are **history storage** and **outbound traffic**, plus the satellite feeds themselves, which usually cost more than the infrastructure. Storage is controlled by retention policy: full resolution only for as long as customers pay for it, downsampled and compressed afterwards, cold data in object storage. Outbound traffic is controlled by throttling, compact encodings and cacheable aggregates for low zoom levels.\n\nThe **simpler alternative** is one PostgreSQL database with PostGIS, a queue in front, and clients polling cacheable tile endpoints. For a regional fleet of tens of thousands of vessels and a freshness of tens of seconds it is cheaper to build and to run, and many products never need more.\n\nThe **more elaborate alternative** (a stateful stream-processing cluster, a wide-column or columnar store, a publish-subscribe routing tier) buys headroom for tenfold growth and multi-region operation, at the price of more systems to operate and more skills to hire.\n\nCandidates for **not building**: map rendering and base tiles, managed Kafka and managed databases, and the WebSocket edge if a managed service fits the fan-out pattern. What should stay in-house is the ingestion, deduplication and event-time logic, because data quality is the product.',
      rubric: [
        { id: 'drivers', text: 'Identifies history storage, outbound traffic and the feeds as the cost drivers', weight: 2, level: 'must' },
        { id: 'simpler', text: 'Names a simpler architecture and the scale at which it is sufficient', weight: 2, level: 'must' },
        { id: 'retention', text: 'Controls storage cost through retention, downsampling and tiering policy', weight: 2, level: 'senior' },
        { id: 'buy', text: 'Separates what to buy or use as a managed service from what is core', weight: 1, level: 'senior' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Active vessels', value: '300,000' },
      { label: 'Average interval between unique position reports per vessel', value: '30 seconds' },
      { label: 'Receptions per transmission (duplicate factor)', value: '2' },
      { label: 'Stored size of one history point, before compression', value: '100 bytes' },
      { label: 'Downsampled resolution for old history', value: '1 point per vessel per 5 minutes' },
      { label: 'Latest-position record including its index entry', value: '500 bytes' },
      { label: 'Concurrent map clients', value: '60,000, each viewing 150 vessels on average' },
      { label: 'Size of one update on the wire', value: '80 bytes' },
    ],
    steps: [
      {
        id: 'raw-rate',
        prompt: 'How many raw messages per second arrive at the ingestion gateways?',
        unit: 'messages/second',
        expected: 20000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          '300,000 vessels ÷ 30 seconds = 10,000 unique reports/second. × 2 receptions = **20,000 messages/second**. Only the gateways, the raw topic and the deduplication step see the duplicated rate.',
      },
      {
        id: 'unique-per-day',
        prompt: 'How many unique position reports are stored per day?',
        unit: 'million reports/day',
        expected: 864,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '10,000 unique reports/second × 86,400 seconds = 864,000,000 = **864 million reports/day**.',
      },
      {
        id: 'history-per-day',
        prompt: 'How much full-resolution history is written per day, before compression?',
        unit: 'GB/day',
        expected: 86.4,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '864,000,000 reports × 100 bytes = 86,400,000,000 bytes = **86.4 GB/day**, about 31.5 TB a year. Time-series compression reduces this several times over, but the growth is unbounded unless old data is thinned.',
      },
      {
        id: 'downsampled-per-year',
        prompt: 'How much does one year of history take at the downsampled resolution, before compression?',
        unit: 'TB/year',
        expected: 3.15,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          'One point per 5 minutes is 288 points per vessel per day. 300,000 × 288 = 86,400,000 points/day × 100 bytes = 8.64 GB/day. × 365 = 3,153.6 GB ≈ **3.15 TB/year**: a tenth of full resolution, because 300 seconds ÷ 30 seconds = 10.',
      },
      {
        id: 'latest-memory',
        prompt: 'How much memory does the latest-position dataset need?',
        unit: 'MB',
        expected: 150,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked:
          '300,000 vessels × 500 bytes = 150,000,000 bytes = **150 MB**. Small enough to hold in memory on one node, and even inside every live gateway.',
      },
      {
        id: 'fan-out',
        prompt: 'How many vessel updates per second are delivered to map clients if every update is forwarded without throttling?',
        unit: 'updates/second',
        expected: 300000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked:
          'Each client views 150 vessels, each of which updates every 30 seconds on average: 150 ÷ 30 = 5 updates/second per client. × 60,000 clients = **300,000 updates/second**, thirty times the unique ingest rate. At 80 bytes each that is 24 MB/second, about 192 Mbit/s before framing overhead.',
      },
    ],
  },

  variants: [
    {
      id: 'log-redis-timeseries',
      title: 'Partitioned log, in-memory latest positions, time-series history, tile push',
      graph: {
        nodes: [
          { id: 'feeds', kind: 'external', label: 'AIS feeds (terrestrial receivers, satellite providers)', pos: [0, 160] },
          { id: 'ingest', kind: 'service', label: 'Ingestion gateways (decode, validate, stamp)', instances: 4, pos: [220, 160] },
          { id: 'log', kind: 'kafka', label: 'Position reports, keyed by vessel id', pos: [440, 160] },
          { id: 'processor', kind: 'worker', label: 'Stream processor (dedupe, latest position, geofences)', instances: 8, pos: [660, 40] },
          { id: 'history-writer', kind: 'worker', label: 'History writer (batched, own consumer group)', instances: 4, pos: [660, 280] },
          { id: 'latest', kind: 'redis', label: 'Latest positions and geo index (Redis)', instances: 3, pos: [880, 40] },
          { id: 'history', kind: 'sql-db', label: 'Trajectory history (PostgreSQL, TimescaleDB, PostGIS)', pos: [880, 280] },
          { id: 'archive', kind: 'object-storage', label: 'Raw messages and cold history (Parquet)', pos: [880, 400] },
          { id: 'query-api', kind: 'service', label: 'Query API (viewport, vessel, track)', instances: 6, pos: [1100, 160] },
          { id: 'live', kind: 'service', label: 'Live gateways (WebSocket, tile subscriptions)', instances: 10, pos: [1100, 40] },
          { id: 'edge', kind: 'load-balancer', label: 'Edge load balancer (TLS, WebSocket)', instances: 2, pos: [1320, 160] },
          { id: 'maps', kind: 'client', label: 'Map clients (web, mobile)', pos: [1540, 160] },
          { id: 'notifier', kind: 'worker', label: 'Alert notifier', instances: 2, pos: [1100, 400] },
          { id: 'subscribers', kind: 'external', label: 'Alert subscribers (webhooks, email)', pos: [1320, 400] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 400] },
        ],
        edges: [
          { id: 'e1', from: 'feeds', to: 'ingest', kind: 'sync', label: 'NMEA streams, provider APIs' },
          { id: 'e2', from: 'ingest', to: 'log', kind: 'async-publish', label: 'key = vessel id' },
          { id: 'e3', from: 'log', to: 'processor', kind: 'consume' },
          { id: 'e4', from: 'processor', to: 'latest', kind: 'cache', label: 'replace if event time is newer' },
          { id: 'e5', from: 'processor', to: 'log', kind: 'async-publish', label: 'accepted positions, geofence events' },
          { id: 'e6', from: 'log', to: 'history-writer', kind: 'consume' },
          { id: 'e7', from: 'history-writer', to: 'history', kind: 'sync', label: 'batched idempotent inserts' },
          { id: 'e8', from: 'history-writer', to: 'archive', kind: 'sync' },
          { id: 'e9', from: 'log', to: 'live', kind: 'consume', label: 'accepted positions (every instance reads all)' },
          { id: 'e10', from: 'query-api', to: 'latest', kind: 'cache', label: 'viewport query' },
          { id: 'e11', from: 'query-api', to: 'history', kind: 'sync', label: 'tracks' },
          { id: 'e12', from: 'maps', to: 'edge', kind: 'sync', label: 'HTTPS, WebSocket' },
          { id: 'e13', from: 'edge', to: 'query-api', kind: 'sync', label: 'snapshot and queries' },
          { id: 'e14', from: 'edge', to: 'live', kind: 'sync', label: 'live updates' },
          { id: 'e15', from: 'log', to: 'notifier', kind: 'consume', label: 'geofence events' },
          { id: 'e16', from: 'notifier', to: 'subscribers', kind: 'sync' },
          { id: 'e17', from: 'mon', to: 'ingest', kind: 'observes' },
          { id: 'e18', from: 'mon', to: 'log', kind: 'observes' },
          { id: 'e19', from: 'mon', to: 'live', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'A global fleet, map freshness of a few seconds, tens of thousands of concurrent viewers, and a team at ease with Kafka, Redis and PostgreSQL. Each of the three access patterns gets a store that suits it, and the live path, the history path and the snapshot path fail independently.',
      tradeoffs:
        'Several stores that are only eventually consistent with one another, and more components to operate than a single database. Spatial queries on latest positions are limited to what the in-memory index offers (boxes and radii; polygons need a second filtering step). Every live gateway consumes the full accepted stream, which is simple at this rate but does not scale indefinitely. A single-node time-series database for history needs compression and downsampling to be working from the first months.',
    },
    {
      id: 'postgis-tile-polling',
      title: 'Single PostGIS database with CDN-cached tile polling',
      graph: {
        nodes: [
          { id: 'feeds', kind: 'external', label: 'AIS feeds', pos: [0, 160] },
          { id: 'ingest', kind: 'service', label: 'Ingestion gateways', instances: 2, pos: [220, 160] },
          { id: 'log', kind: 'kafka', label: 'Position reports, keyed by vessel id', pos: [440, 160] },
          { id: 'writer', kind: 'worker', label: 'Writers (dedupe, conditional upsert, geofences)', instances: 4, pos: [660, 160] },
          { id: 'db', kind: 'sql-db', label: 'PostgreSQL + PostGIS (latest table, partitioned history)', pos: [880, 160] },
          { id: 'db-replica', kind: 'replica', label: 'Read replicas', pos: [880, 40] },
          { id: 'archive', kind: 'object-storage', label: 'Raw message archive', pos: [880, 280] },
          { id: 'api', kind: 'service', label: 'Tile and query API', instances: 4, pos: [1100, 40] },
          { id: 'cdn', kind: 'cdn', label: 'CDN (tile responses cached for seconds)', pos: [1320, 40] },
          { id: 'maps', kind: 'client', label: 'Map clients (poll every 10 to 15 s)', pos: [1540, 40] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 400] },
        ],
        edges: [
          { id: 'e1', from: 'feeds', to: 'ingest', kind: 'sync' },
          { id: 'e2', from: 'ingest', to: 'log', kind: 'async-publish' },
          { id: 'e3', from: 'log', to: 'writer', kind: 'consume' },
          { id: 'e4', from: 'writer', to: 'db', kind: 'sync', label: 'upsert latest, insert history' },
          { id: 'e5', from: 'db', to: 'db-replica', kind: 'replication' },
          { id: 'e6', from: 'writer', to: 'archive', kind: 'sync' },
          { id: 'e7', from: 'api', to: 'db-replica', kind: 'sync', label: 'spatial queries' },
          { id: 'e8', from: 'cdn', to: 'api', kind: 'sync', label: 'on cache miss' },
          { id: 'e9', from: 'maps', to: 'cdn', kind: 'sync', label: 'GET /tiles/{z}/{x}/{y}/vessels' },
          { id: 'e10', from: 'mon', to: 'writer', kind: 'observes' },
          { id: 'e11', from: 'mon', to: 'db', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'A regional or fleet-specific product with tens of thousands of vessels, a small team that knows PostgreSQL well, and users for whom a map that refreshes every 10 to 30 seconds is good enough. Also a sound first version: the conditional upsert, the history key and the tile contract carry over unchanged if the system outgrows it.',
      tradeoffs:
        'One database to operate, real spatial SQL for every query, and transactional consistency between latest position and history. Polling through a CDN makes delivery cost depend on the number of distinct tiles viewed instead of the number of viewers, and needs no connection state. The limits: every position update rewrites a spatially indexed row, which at global rates means heavy index maintenance, write-ahead log volume and vacuum pressure on one primary; history scans and live upserts compete for the same resources; freshness is bounded by the polling interval plus the cache lifetime; and per-user content (restricted vessels, private geofences) cannot be cached in shared tiles.',
    },
    {
      id: 'stateful-stream-cell-pubsub',
      title: 'Stateful stream processing, wide-column stores and per-cell publish-subscribe',
      graph: {
        nodes: [
          { id: 'feeds', kind: 'external', label: 'AIS feeds', pos: [0, 160] },
          { id: 'ingest', kind: 'service', label: 'Ingestion gateways', instances: 6, pos: [220, 160] },
          { id: 'log', kind: 'kafka', label: 'Position reports, keyed by vessel id', pos: [440, 160] },
          { id: 'flink', kind: 'worker', label: 'Stateful stream job (dedupe, event time, geofences)', instances: 12, pos: [660, 160] },
          { id: 'cells', kind: 'redis', label: 'Publish-subscribe, one channel per H3 cell', instances: 3, pos: [880, 40] },
          { id: 'store', kind: 'nosql-db', label: 'Wide-column store (latest by cell, history by vessel and day)', instances: 6, pos: [880, 160] },
          { id: 'lake', kind: 'object-storage', label: 'Parquet lake (analytics, cold history)', pos: [880, 280] },
          { id: 'live', kind: 'service', label: 'Live gateways (subscribe to cells in view)', instances: 20, pos: [1100, 40] },
          { id: 'query-api', kind: 'service', label: 'Query API', instances: 6, pos: [1100, 160] },
          { id: 'edge', kind: 'load-balancer', label: 'Edge load balancer', instances: 2, pos: [1320, 160] },
          { id: 'maps', kind: 'client', label: 'Map clients', pos: [1540, 160] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [220, 400] },
        ],
        edges: [
          { id: 'e1', from: 'feeds', to: 'ingest', kind: 'sync' },
          { id: 'e2', from: 'ingest', to: 'log', kind: 'async-publish' },
          { id: 'e3', from: 'log', to: 'flink', kind: 'consume' },
          { id: 'e4', from: 'flink', to: 'store', kind: 'sync', label: 'latest by cell, history' },
          { id: 'e5', from: 'flink', to: 'cells', kind: 'async-publish', label: 'update to the cell channel' },
          { id: 'e6', from: 'flink', to: 'lake', kind: 'sync' },
          { id: 'e7', from: 'cells', to: 'live', kind: 'consume', label: 'only subscribed cells' },
          { id: 'e8', from: 'query-api', to: 'store', kind: 'sync' },
          { id: 'e9', from: 'maps', to: 'edge', kind: 'sync' },
          { id: 'e10', from: 'edge', to: 'live', kind: 'sync' },
          { id: 'e11', from: 'edge', to: 'query-api', kind: 'sync' },
          { id: 'e12', from: 'mon', to: 'flink', kind: 'observes' },
          { id: 'e13', from: 'mon', to: 'live', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Growth well beyond the present rates (more constellations, more frequent reporting, several regions with local writes), rules that need real event-time windows such as dwell times and rendezvous detection, and a read workload dominated by per-vessel tracks and key lookups.',
      tradeoffs:
        'Write scaling and multi-region replication from the wide-column store, managed event-time semantics and checkpointed state from the stream processor, and gateways that receive only the cells their clients watch. The costs: a wide-column store has no spatial queries, so "latest by cell" tables are maintained by hand, and a vessel that changes cell means a delete and an insert, with the tombstones that brings; ad-hoc questions about a region and a period go to the lake and take seconds to minutes; classic publish-subscribe delivers at most once, so clients need periodic resynchronisation; and there are three stateful clusters to operate and tune.',
    },
  ],

  checks: [
    {
      id: 'durable-log',
      title: 'A durable log or queue sits between ingestion and processing',
      check: { t: 'count', sel: { kind: ['kafka', 'rabbitmq'] }, min: 1 },
      severity: 'required',
      rationale:
        'Feeds are bursty (satellite passes, receivers replaying hours of data) and a radio transmission cannot be requested again. Something must absorb bursts and outlast a downstream outage.',
    },
    {
      id: 'stream-consumers',
      title: 'Consumers process reports from the log',
      check: { t: 'edge', from: { kind: ['kafka', 'rabbitmq'] }, to: { kind: ['worker', 'service'] } },
      severity: 'required',
      rationale:
        'Deduplication, event-time comparison and geofence evaluation happen per vessel in consumers of the log, off the ingestion path.',
    },
    {
      id: 'clients-reach-positions',
      title: 'Map clients can reach a store of positions',
      check: { t: 'path', from: { kind: 'client' }, to: { kind: ['redis', 'sql-db', 'nosql-db', 'replica'] } },
      severity: 'required',
      rationale:
        'A map needs a snapshot of what is in view before live updates make sense. That snapshot comes from a queryable store of latest positions.',
    },
    {
      id: 'no-direct-store',
      title: 'Map clients do not connect to stores or the log directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['redis', 'sql-db', 'nosql-db', 'replica', 'kafka', 'rabbitmq'] } },
      severity: 'anti-pattern',
      rationale:
        'The data is the product. Access needs authentication, caps on viewport size and rate limits, which only a serving tier in front of the stores can apply.',
    },
    {
      id: 'storage-tiers',
      title: 'There is more than one storage tier',
      check: { t: 'count', sel: { kind: ['redis', 'sql-db', 'nosql-db', 'object-storage'] }, min: 2 },
      severity: 'recommended',
      rationale:
        'One current position per vessel and years of trajectory have opposite profiles: tiny and hot against huge and cold. Even a single-database design benefits from an archive tier for raw or old data.',
    },
    {
      id: 'raw-archive',
      title: 'Raw or cold data goes to object storage',
      check: { t: 'count', sel: { kind: 'object-storage' }, min: 1 },
      severity: 'recommended',
      rationale:
        'Keeping the raw messages lets history be rebuilt when decoding or deduplication rules change, and cold trajectory data is far cheaper there than in a database.',
    },
    {
      id: 'edge-tier',
      title: 'Client-facing services sit behind a load balancer, gateway or CDN',
      check: {
        t: 'all-paths-through',
        from: { kind: 'client' },
        to: { kind: 'service' },
        through: { kind: ['load-balancer', 'api-gateway', 'cdn'] },
      },
      severity: 'recommended',
      rationale:
        'Tens of thousands of long-lived connections have to be spread over gateway instances and moved when one fails. TLS termination, authentication and rate limiting belong at that edge.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale:
        'A silent feed and a lagging consumer both produce a map that looks normal and is wrong. Only rate and freshness metrics reveal them.',
    },
  ],

  injections: [
    {
      id: 'processor-lag',
      kind: 'kafka-consumer-lag',
      narrative:
        'After a release that added several thousand customer geofences, the stream processor that maintains the latest positions is fifteen minutes behind and the lag is growing. Its instances keep being removed from the consumer group and rejoining. The history writer, in its own consumer group, is up to date.',
      ask: 'What do map users see, and how can they tell? Find the likely cause, say what you do with the backlog, and change the design so that slow geofence evaluation cannot do this again.',
      reference:
        '**What users see.** Vessels trail their true positions by fifteen minutes, on snapshots and on the live stream alike, since both depend on this processor. If the map shows the age of each position from event time, the staleness is at least honest; if it shows "live", it is misleading. Tracks from the history store are current, which is a useful clue.\n\n**Cause.** Each report is now tested against thousands of polygons. Processing a batch takes longer than the consumer\'s maximum poll interval, so the group coordinator considers the instance dead, reassigns its partitions, and the work is repeated by the next owner. This is a rebalance loop, and adding instances feeds it.\n\n**Now.**\n\n- Stop the loop: smaller batches per poll or a longer poll interval, and roll back or disable the new geofences.\n- The backlog for **latest positions** does not need to be processed report by report: only the newest report per vessel matters, and the conditional replace makes order irrelevant. The processor can jump to recent offsets and be current within seconds; history is unaffected because another group writes it.\n- **Geofence transitions** in the skipped interval would be lost by that jump. Either accept delayed alerts by processing the backlog on the geofence path, or recompute the interval from history afterwards.\n\n**Design changes.**\n\n- Separate **geofence evaluation** from the **latest-position update**, as different consumer groups. An expensive rule must not delay the map.\n- Index geofences by cell, so that a report is tested only against the few fences near it instead of all of them.\n- Limit polygon count and complexity per customer, and load-test rule changes.\n- Alert on lag in seconds per consumer group and on the rebalance rate.',
      rubric: [
        { id: 'symptom', text: 'Describes stale positions on snapshot and live stream and how age display keeps this honest', weight: 2, level: 'must' },
        { id: 'rebalance-loop', text: 'Explains the rebalance loop caused by processing time exceeding the poll interval', weight: 2, level: 'senior' },
        { id: 'skip-latest', text: 'Recognises that the latest-position path can skip the backlog safely and says why', weight: 3, level: 'senior' },
        { id: 'geofence-cost', text: 'Accounts for geofence transitions that a skip would lose', weight: 2, level: 'staff' },
        { id: 'separate', text: 'Separates geofence evaluation from the latest-position update and indexes fences spatially', weight: 3, level: 'must' },
      ],
      wrongTurns: [
        { text: 'Add more processor instances', why: 'A partition is handled by one consumer in the group, and each new member triggers another rebalance. The per-report cost that causes the loop is unchanged.' },
        { text: 'Increase the partition count of the live topic to gain parallelism', why: 'Vessels are then hashed to different partitions than before, so old and new reports of one vessel are processed by different consumers and per-vessel state is split, in the middle of an incident.' },
        { text: 'Reset every consumer group to the latest offset to clear the lag', why: 'For the history writer that discards data that cannot be received again. Only paths whose result depends solely on the newest report can afford to skip.' },
      ],
    },
    {
      id: 'new-satellite-feed',
      kind: 'traffic-10x',
      narrative:
        'The company starts taking a feed from a second satellite provider with a large constellation. Raw message volume at the gateways rises from 20,000 to 200,000 per second. It arrives in bursts, when satellites pass over ground stations, with data that is between ten minutes and six hours old. Most of it repeats what the terrestrial network has already delivered; the valuable part is the open-ocean traffic that nothing else sees.',
      ask: 'Which components now carry ten times the load, and which do not? Adapt the design, and explain how you deduplicate when a duplicate can arrive six hours after the original.',
      reference:
        '**Where the tenfold load lands.** The ingestion gateways and the raw topic take all of it: at about 200 bytes per message that is 40 MB per second, well within what a properly partitioned log handles, as long as the partition count and the retention on disk were planned with headroom. The first processing step takes it too. Everything **after deduplication** sees a much smaller rise, because most of the new messages are repeats: the stores, the live stream and the geofence path grow only by the truly new open-ocean reports.\n\nSo the design goal is to discard duplicates as early and as cheaply as possible, without a shared lookup on the raw path.\n\n**Deduplication over six hours.** A set of every report identity seen in six hours holds about 10,000 × 21,600 = 216 million entries at the present unique rate. Keeping that in a store and consulting it 200,000 times per second is the wrong tool. Use what the design already has:\n\n- **Idempotent sinks.** The history table is keyed by `(mmsi, event_time)`, so a late duplicate is an insert that does nothing. The latest position is replaced only by a newer event time, so an old duplicate is rejected by a single comparison.\n- **A short per-vessel window** (the last few event times, held in the processor\'s state for that vessel) removes near-simultaneous duplicates before geofence evaluation and fan-out. Late duplicates never reach those paths, because they do not advance the latest position.\n\n**Protect real-time traffic from the bursts.** Separate topics, or at least separate quotas, per source class: a satellite burst queued in front of terrestrial reports would delay the live map for data that is hours old. Give the late lane its own consumers and let it lag.\n\n**History writes** arrive out of time order and land in old partitions. Batch them, and expect compressed or downsampled periods to need recomputation.\n\n**Cost:** the raw archive grows tenfold. Decide whether duplicates need to be archived at all, or only the first reception plus counts per source.',
      rubric: [
        { id: 'where', text: 'Identifies that only ingestion, the raw topic and the first processing step see the full tenfold rate', weight: 2, level: 'must' },
        { id: 'idempotent-sinks', text: 'Handles late duplicates through idempotent writes instead of a six-hour lookup set', weight: 3, level: 'must' },
        { id: 'short-window', text: 'Keeps a short per-vessel window for the paths that need it (fan-out, geofences)', weight: 2, level: 'senior' },
        { id: 'lanes', text: 'Isolates late, bursty sources from real-time traffic with separate topics, quotas or consumers', weight: 2, level: 'senior' },
        { id: 'late-history', text: 'Considers out-of-order writes into old history partitions and their effect on compression and rollups', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Scale every tier by ten', why: 'Most of the new volume disappears at deduplication. Stores and live gateways sized for ten times the load would mostly be paying for capacity that the duplicates never reach.' },
        { text: 'Check every raw message against a shared set of seen reports at the ingestion gateway', why: 'That puts 200,000 lookups per second and hundreds of millions of entries into a shared store, and makes ingestion fail when the store does. Ingestion should depend on nothing but the log.' },
        { text: 'Sample the satellite feed down to a tenth to keep the load flat', why: 'Random sampling discards the open-ocean reports along with the repeats, and those are the reason the feed was bought.' },
      ],
    },
    {
      id: 'receiver-replay',
      kind: 'network-partition',
      narrative:
        'The uplink of a regional network of four hundred coastal receivers fails for five hours. The stations keep receiving and buffer locally. When the link returns, they send five hours of reports in about ten minutes, with their original reception times, mixed with current data. For some vessels in the region the satellite feed delivered positions during the outage; for others nothing was seen.',
      ask: 'Describe what happens to latest positions, to the live map, to geofence alerts and to history when the replay arrives. What would go wrong in a design that processes reports in arrival order?',
      reference:
        '**In arrival order** the replay would be a disaster: vessels would jump back five hours and sail the afternoon again at thirty times real speed, the latest-position store would hold old positions until current data overtook them, and five hours of port arrivals would fire at once as if they were happening now.\n\n**With event-time rules:**\n\n- **Latest position:** each replayed report is compared with the stored event time. Where the satellite feed supplied newer positions, the replayed ones are older and do not replace them. Where nothing was seen, the vessel advances through its five hours of positions and ends at the correct, current one.\n- **Live map:** only reports that advance the latest position are published, and gateways coalesce per vessel, so a client receives the final position and not five hours of intermediate points.\n- **History:** every replayed report is inserted. The outage becomes invisible in the tracks, which is the point of buffering at the stations. The inserts land in old partitions that may already be compressed, and downsampled rollups for those hours must be recomputed.\n- **Geofence alerts:** a port arrival detected four hours late is not an alert. Emit the transition with its event time and a `late` flag; suppress the "arriving now" notification beyond a threshold, but record the port call, because the port-call history is a product too. Where satellite points for the same vessel were processed earlier, the enter and exit sequence may need correcting, which the periodic recomputation from history does.\n- **The burst** (thirty times the regional rate for ten minutes) is absorbed by the log. Classify by age at the gateway and route old reports to a backfill lane, so that current reports from the same stations are not queued behind them.\n- **Watermarks**, if a stream processor uses them: the returning source must not drag a global watermark back, and while it was silent it must not have held it still. Track watermarks per source, with idleness detection.\n\nDuring the outage itself, monitoring per source should have raised the alarm, and the map should have shown the ageing positions as such.',
      rubric: [
        { id: 'arrival-order', text: 'Explains what arrival-order processing would do to the map, the latest positions and the alerts', weight: 2, level: 'must' },
        { id: 'conditional', text: 'Shows that event-time comparison leaves newer satellite positions in place and advances unseen vessels correctly', weight: 3, level: 'must' },
        { id: 'history-kept', text: 'Writes all replayed data to history and handles old partitions and rollups', weight: 2, level: 'senior' },
        { id: 'late-alerts', text: 'Distinguishes recording a late geofence transition from notifying about it', weight: 2, level: 'senior' },
        { id: 'backfill-lane', text: 'Routes old data to a lower-priority lane so that current data is not delayed', weight: 2, level: 'senior' },
        { id: 'watermarks', text: 'Handles per-source watermarks or idleness so that one source cannot stall or rewind event time', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Drop reports older than a few minutes at the gateway', why: 'It protects the live map and destroys five hours of trajectory and port calls for the region. History and the port-call record need exactly this data.' },
        { text: 'Pause real-time processing until the backfill has been loaded, to keep everything in order', why: 'Per-vessel correctness comes from comparing event times, not from arrival order. Pausing makes the whole map stale to gain an ordering that is not needed.' },
        { text: 'Send every replayed position to subscribed map clients so that they see the complete track', why: 'It floods clients with hundreds of updates per vessel and animates the past as if it were the present. Tracks are fetched from history on request.' },
      ],
    },
    {
      id: 'latest-store-lost',
      kind: 'redis-unavailable',
      narrative:
        'The Redis deployment that holds the latest positions and the geo index fails completely and is restarted empty. It was unreachable for eight minutes.',
      ask: 'What keeps working and what breaks, during the outage and just after the restart? What must the stream processor do while it cannot write, and how is the store repopulated? How long would repopulation take if you simply waited?',
      reference:
        '**During the outage.** History is unaffected: another consumer group, another store. Live updates to connected clients continue only if the processor can still decide what is "newer" without the store; if the comparison lives in Redis, the accepted-position stream stops as well. Viewport snapshots fail, so a newly opened map is empty.\n\n**The processor must not consume and discard.** If it keeps reading, fails to write and commits its offsets, those updates are lost to the latest-position path, and the store will be wrong for each affected vessel until its next report. It should either **pause** (stop polling the affected partitions and let the log buffer) or hold the comparison state itself, in local state backed by a changelog, and treat Redis as a sink that can be refilled.\n\n**The query API** needs a short timeout and a circuit breaker, and an honest answer: an error or a "positions temporarily unavailable" state, not an empty list that looks like an empty sea.\n\n**Repopulation.** Waiting is slow in the tail: vessels under way reappear within seconds and moored ones within about three minutes, but a vessel last seen by satellite hours ago stays missing until its next report, possibly for hours. Rebuild instead:\n\n- From a **compacted topic** of accepted positions keyed by vessel id. Compaction retains the newest record per key, so reading it from the beginning restores all 300,000 vessels, a couple of hundred megabytes, in well under a minute. Live processing resumes afterwards, and the conditional replace makes the overlap harmless.\n- Alternatives: Redis persistence with a replica in another failure domain, or a query for the last point per vessel from the history store, which is heavy and belongs in a recovery runbook, not in the request path.\n\n**Structural hardening.** Since the dataset is about 150 MB, each live gateway or API instance can hold it in memory, fed from the same compacted topic. Redis then stops being a single point of failure for snapshots, at the price of serving spatial queries from an in-process index.',
      rubric: [
        { id: 'blast-radius', text: 'States which paths continue (history, possibly live) and which fail (snapshots)', weight: 2, level: 'must' },
        { id: 'no-silent-loss', text: 'Prevents the processor from committing offsets for updates it could not apply', weight: 3, level: 'must' },
        { id: 'rebuild', text: 'Rebuilds from a compacted topic or equivalent instead of waiting for natural repopulation', weight: 3, level: 'senior' },
        { id: 'tail', text: 'Identifies that sparse reporters (satellite-only vessels) would stay missing for hours', weight: 2, level: 'senior' },
        { id: 'honest-errors', text: 'Returns an explicit unavailable state, not an empty result', weight: 1, level: 'senior' },
        { id: 'in-process', text: 'Considers holding the small dataset in process as a structural alternative', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Let the processor log the write errors and carry on consuming', why: 'Offsets advance past updates that were never applied. After the restart the store is missing or stale for those vessels, and nothing will repair it except their next report.' },
        { text: 'Serve viewport queries from the history table with a "latest row per vessel" query on every request', why: 'That query scans the newest partitions for every vessel in view, per request, on the database that is absorbing all inserts. It turns one outage into two.' },
        { text: 'Restart the store empty and let live traffic refill it', why: 'Most vessels return within minutes, which hides the problem: vessels that report rarely or are only seen by satellite stay off the map for hours with no indication.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'Two transponders are broadcasting the same vessel identifier, one in the North Sea and one off Singapore. What does your system do, and what should it do?',
      difficulty: 'advanced',
      keyPoints: [
        'Per-vessel logic assumes one physical vessel per id: the latest position alternates between the two places and the track zigzags across the globe',
        'Geofence state flaps: every alternation looks like an exit and an entry',
        'Detect by plausibility: the speed implied by consecutive positions is impossible',
        'Do not silently drop one of them: split into two tracks (identifier plus cluster), flag the data quality, and let users see the conflict',
        'The identifier is self-declared and unauthenticated, so it must not be treated as a trusted identity anywhere in the system',
      ],
    },
    {
      prompt: 'A customer asks for "every vessel that came within five nautical miles of this point at any time last year". How is that served?',
      difficulty: 'expert',
      keyPoints: [
        'History keyed by vessel and time cannot answer it without scanning every vessel: it needs an index over space and time',
        'Options: a cell id (H3 or geohash) stored with each point and data partitioned by time and cell; or columnar files in object storage partitioned by date and cell, queried by an analytical engine',
        'Run it as an asynchronous job with a result to download, not as a synchronous API call',
        'Downsampling affects the answer: a vessel can pass through the circle between two retained points, so test track segments, not points, and state the resolution',
        'Cost control: limit the area and the period per request, and charge for or queue large ones',
      ],
    },
    {
      prompt: 'How would you downsample trajectories without destroying their usefulness?',
      difficulty: 'advanced',
      keyPoints: [
        'Fixed-interval sampling is simple and predictable but removes exactly the interesting moments: turns, stops, speed changes',
        'Shape-preserving simplification (for example Douglas-Peucker with a distance tolerance) keeps turns and drops points on straight legs',
        'Always retain the first and last point of each stop and of each port call',
        'Keep full resolution for a recent period and the raw archive for reprocessing with a different tolerance',
        'Record the method and tolerance with the data, so that consumers know its precision',
      ],
    },
    {
      prompt: "The stream processor and the latest-position store are replaced. How do you switch without a gap or a jump in what customers see?",
      difficulty: 'advanced',
      keyPoints: [
        "Run the new pipeline in parallel from the same raw feed, which is archived and replayable, and compare latest positions and geofence events for the same vessels; the shadow pipeline's geofence events are compared, never delivered to customers",
        "Seed latest positions from the compacted topic of accepted positions, which is complete per vessel, and rebuild geofence membership by replay, before the new pipeline serves anyone",
        "Move clients region by region or customer by customer, with event-time based positions so that the switch cannot move a vessel backwards",
        "Keep the old pipeline running until the new one has handled a satellite backlog and a receiver outage, the two cases most likely to differ",
      ],
    },
  ],
  references: [
    { title: 'Recommendation ITU-R M.1371-5: Technical characteristics for an automatic identification system', kind: 'spec', locator: 'Reporting intervals and position report message definitions' },
    { title: 'Apache Kafka documentation', url: 'https://kafka.apache.org/documentation/', kind: 'official' },
    { title: 'Apache Flink documentation: Timely Stream Processing', url: 'https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/', kind: 'official' },
    { title: 'PostGIS documentation', url: 'https://postgis.net/documentation/', kind: 'official' },
    { title: 'H3 documentation: hexagonal hierarchical geospatial indexing system', url: 'https://h3geo.org/docs/', kind: 'official' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 11, Stream Processing (reasoning about time, stream joins, fault tolerance)' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
