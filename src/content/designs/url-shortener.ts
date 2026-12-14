import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-url-shortener',
  title: 'URL shortener with click analytics',
  summary:
    'Create short links, redirect a read-heavy stream of clicks with low latency, and count those clicks without putting statistics on the redirect path.',
  difficulty: 'intermediate',
  tags: ['url-shortener', 'caching', 'id-generation', 'read-heavy', 'replication-lag', 'click-analytics'],
  relatedModules: ['redis-caching', 'databases', 'networking-api', 'kafka'],
  estimatedMinutes: 50,

  sections: {
    problem: {
      brief:
        'A link-management product turns long URLs into short links such as `https://lnk.example/aZ3kP9q`. People share them in messages, e-mails and print. Following a short link redirects the browser to the original URL, and the owner of the link can see how often it was clicked.\n\nDesign the service: link creation, redirection and click statistics. Expect about 3 million new links per day and roughly 100 redirects for every link created.',
      prompts: [],
      reference:
        'The lookup itself is a key-value read and is not the interesting part. The decisions that separate answers are: how short codes are generated so that they are unique without being guessable, which redirect status code is returned and what that does to caching and to click counts, how the redirect path stays fast and available when the write path is not, and how clicks are recorded without making the redirect wait.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm with the interviewer before designing.',
      prompts: [
        'What can a link owner do with a link after creating it?',
        'What does a visitor see for an unknown, expired or disabled link?',
        'What statistics are needed, and how fresh must they be?',
      ],
      reference:
        '- Create a short link for a long URL and return the short URL. Optionally with a **custom alias** and an **expiry time**.\n- `GET /{code}` redirects to the destination. Unknown codes return 404; expired or disabled links return 410.\n- The owner can list and disable links. Whether the destination can be **edited** after creation must be asked, because it decides how aggressively anything may be cached.\n- Click statistics per link: totals and a time series, broken down by referrer and country. A delay of a few minutes is acceptable.\n- Operators can disable a link that points to a malicious destination, and the block takes effect quickly.\n\nOut of scope unless asked: QR codes, landing pages, billing, routing one code to different destinations by device or region.',
      rubric: [
        { id: 'core', text: 'Covers creation, redirection and the behaviour for unknown or expired links', weight: 2, level: 'must' },
        { id: 'mutability', text: 'Asks whether links can be edited, disabled or expire, and notes that this drives caching', weight: 2, level: 'senior' },
        { id: 'stats', text: 'States what statistics are needed and their acceptable delay', weight: 2, level: 'must' },
        { id: 'scope', text: 'Names what is out of scope', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements, with numbers where you can. Treat the redirect path and the creation path separately.',
      prompts: [
        'How much latency may a redirect add to a navigation?',
        'Which path needs the higher availability, and why?',
        'What must never happen to a link that has been handed out?',
      ],
      reference:
        '- **Redirect latency:** it is added to every navigation, so aim for a p99 of a few tens of milliseconds at the service.\n- **Availability:** redirects around 99.99%; creation can be lower, for example 99.9%. A printed short link that does not resolve is a visible failure for someone else\'s campaign, while a failed creation can be retried. The read path must therefore survive an outage of the write path.\n- **Durability:** a short URL that was returned to a user must not be lost. Losing the mapping breaks every place the link was published, permanently.\n- **Consistency:** a link works immediately after creation for the person who made it. Statistics are eventually consistent. Disabling a link takes effect within about a minute.\n- **Unpredictability:** codes cannot be enumerated cheaply.\n- **Scale:** reads outnumber writes by about 100 to 1, with strong skew towards a few popular links.',
      rubric: [
        { id: 'split', text: 'Gives separate latency and availability targets for redirects and for creation', weight: 2, level: 'must' },
        { id: 'durability', text: 'Requires that an acknowledged link is durable, and says why loss is permanent', weight: 2, level: 'must' },
        { id: 'freshness', text: 'States consistency per data type: immediate for the new link, eventual for statistics, bounded for disabling', weight: 2, level: 'senior' },
        { id: 'enumeration', text: 'Lists resistance to enumeration as a requirement', weight: 1, level: 'senior' },
      ],
    },
    workload: {
      brief:
        'Assume: 3 million new links per day, 300 million redirects per day, a peak of 4 times the average rate, links kept for 5 years, and about 20 million distinct links clicked on any given day.',
      prompts: [
        'How are clicks distributed over links, and over the lifetime of one link?',
        'Which stream is write-heavy, even though the product is read-heavy?',
      ],
      reference:
        'Link data is **read-heavy**: about 35 creations per second against about 3,500 redirects per second on average. Links are written once and almost never change, which makes them ideal to cache.\n\nClicks are heavily **skewed**: a small share of links (campaigns, viral posts) receives most of the traffic, and a typical link gets most of its clicks in the first days after creation. So a modest cache reaches a high hit ratio, a few keys are very hot, and a long cold tail of old links must still be served from the store.\n\nThe **click stream** is the write-heavy part: one event per redirect, 300 million per day. At 200 bytes each that is about 60 GB of raw events per day, far more data than the links themselves.',
      rubric: [
        { id: 'ratio', text: 'Quantifies the read to write ratio and concludes that links are cache-friendly', weight: 2, level: 'must' },
        { id: 'skew', text: 'Describes skew across links and over a link\'s lifetime, including the cold tail', weight: 2, level: 'senior' },
        { id: 'click-stream', text: 'Recognises click events as a separate, write-heavy workload', weight: 2, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Estimate request rates, storage, code length and cache size. Work through the steps below.',
      prompts: ['Which of these numbers shapes the design, and which turns out not to matter?'],
      reference:
        'Creation, at about 35 writes per second, would fit any database. A peak of about 14,000 redirects per second is modest for a cache-backed key lookup. Storage of about 2.7 TB after five years is large enough to plan for (partitioning, restore time, replica rebuild time) but does not by itself force a distributed database. Seven base62 characters leave the code space sparse, and the daily hot set fits in a few gigabytes of memory.\n\nSo the design is shaped by redirect latency and availability and by the click stream, not by write throughput.',
      rubric: [
        { id: 'method', text: 'Derived per-second rates from daily volumes and applied the peak factor to reads', weight: 2, level: 'must' },
        { id: 'code-length', text: 'Chose the code length from the number of links and a target fill fraction', weight: 2, level: 'senior' },
        { id: 'conclusion', text: 'Concluded that the read path and click stream drive the design, not write volume', weight: 2, level: 'senior' },
      ],
    },
    api: {
      brief: 'Define the HTTP contracts for creating a link, following it and reading its statistics. Decide the redirect status code and its caching headers.',
      prompts: [
        'What does creation return, and how does it fail?',
        'Which status code does the redirect use, and what are the consequences of that choice?',
        'How is a retried creation request handled?',
      ],
      reference:
        '```\nPOST /v1/links\nIdempotency-Key: 7d0c0e5e-...\n{ "url": "https://shop.example/spring?utm=mail", "alias": "spring-sale",\n  "expiresAt": "2027-06-30T00:00:00Z" }\n-> 201 { "code": "spring-sale", "shortUrl": "https://lnk.example/spring-sale", ... }\n   409 alias already taken      422 destination rejected\n\nGET /{code}\n-> 302 Found\n   Location: https://shop.example/spring?utm=mail\n   Cache-Control: private, max-age=60\n   404 unknown code             410 expired or disabled\n\nGET /v1/links/{code}/stats?from=...&to=...&granularity=hour\nDELETE /v1/links/{code}\n```\n\n**301 or 302?** A `301 Moved Permanently` is cacheable by default, so a browser may keep it for a long time and repeat visits never reach the service. That saves load, but those clicks are not counted, and a link that is later disabled or edited keeps working in those browsers. A `302 Found` is only cached when the response carries explicit freshness information, so every click is seen.\n\nThe reference returns 302 with a short, explicit lifetime: `private` stops shared caches from collapsing many users into one request, and 60 seconds bounds how long a disabled link survives. If statistics do not matter and links never change, 301 is the cheaper and equally valid choice. 307 and 308 are the method-preserving counterparts and behave the same for links followed with GET.\n\nCreation accepts an idempotency key so a client that retries after a timeout does not create two links.',
      rubric: [
        { id: 'create', text: 'Defines the creation contract including alias conflict and rejected destination', weight: 2, level: 'must' },
        { id: 'status-code', text: 'Chooses the redirect status deliberately and explains its effect on caching, statistics and disabling', weight: 3, level: 'must' },
        { id: 'cache-headers', text: 'Uses explicit caching headers instead of relying on defaults', weight: 2, level: 'senior' },
        { id: 'idempotent-create', text: 'Makes creation safe to retry', weight: 1, level: 'senior' },
      ],
    },
    dataModel: {
      brief: 'Design the storage for links and decide how short codes are generated. Say where custom aliases and click data live.',
      prompts: [
        'How is a code generated, and what guarantees it is unique?',
        'What alternatives did you reject, and why?',
        'What is the key of a link record, and what else is stored?',
        'Where are clicks stored?',
      ],
      reference:
        '**links**: `code` (primary key), `url`, `owner_id`, `created_at`, `expires_at`, `status`. Every redirect is a lookup by `code`. An index on `(owner_id, created_at)` serves the owner\'s list.\n\n**Code generation**, three sound approaches:\n\n- **Counter ranges** (reference). Each API instance leases a block of 1,000 numeric ids from a database sequence and hands them out locally; the id is written in base62. Unique by construction, no existence check before the insert, and one allocator round trip per thousand links. An instance that crashes wastes the rest of its block, which is harmless. Raw counters are sequential, so the id is passed through a keyed bijection (for example a small Feistel network) before encoding: codes look random but cannot collide.\n- **Random code with a uniqueness check.** Generate 7 random base62 characters, insert, retry on a unique-key violation. Stateless and unpredictable. The chance of a retry equals the fill fraction of the code space, so it stays negligible while the space is sparse. It needs a store with a conditional insert.\n- **Hash of the URL**, truncated. Deterministic, so the same URL always gets the same code. That deduplicates storage, but two users who shorten the same URL then share one link and one set of statistics, which is rarely wanted. Truncation collisions between different URLs still have to be detected and resolved, at which point it is the random approach with extra steps.\n\n**Custom aliases** live in the same table under the same primary key, so one constraint covers both. If a generated code happens to equal an existing alias, the insert fails and the next id is used.\n\n**Clicks** are not rows in the link store. Each redirect emits an event (code, time, referrer, coarse location, device class) to a log; a consumer aggregates them per link and hour into an analytics store. Raw events are kept for a limited time.',
      rubric: [
        { id: 'uniqueness', text: 'States the mechanism that makes codes unique and what happens on a clash', weight: 3, level: 'must' },
        { id: 'alternatives', text: 'Compares at least two generation approaches (counter, random, hash) with their trade-offs', weight: 2, level: 'senior' },
        { id: 'predictability', text: 'Addresses guessable sequential codes', weight: 2, level: 'senior' },
        { id: 'alias', text: 'Puts aliases and generated codes under one uniqueness constraint', weight: 1, level: 'senior' },
        { id: 'clicks-separate', text: 'Keeps click events out of the link store', weight: 2, level: 'must' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: the redirect path, the creation path, where links are stored and cached, and how clicks reach the statistics.',
      prompts: [
        'What does a redirect touch on a cache hit, and on a miss?',
        'How is a click recorded without slowing the redirect?',
        'Which components can fail without breaking redirects?',
      ],
      reference:
        'Two paths with different requirements, deployed as separate services:\n\n- **Redirect service** (stateless). Looks the code up in Redis. On a miss it reads a database replica and fills the cache; unknown codes are cached too, for a few seconds. If the replica has no row, it asks the primary once before answering 404, which covers links created moments ago. It answers 302 and hands a click event to a Kafka producer without waiting for the result.\n- **Link API.** Validates the destination, takes the next id from its leased range, inserts the row on the primary, writes the new mapping into the cache so that the first click is a hit, and returns the short URL.\n- **Statistics.** A consumer aggregates click events into per-link, per-hour counters in a columnar store. The statistics endpoint reads only from there.\n\nThe redirect path depends on the cache and the replicas only. A primary outage stops creation but not redirects, and a Kafka outage costs statistics but not redirects.',
      rubric: [
        { id: 'two-paths', text: 'Separates the redirect path from the creation path so that one can fail without the other', weight: 3, level: 'must' },
        { id: 'cache-aside', text: 'Describes the hit and miss flow, including how the cache is filled', weight: 2, level: 'must' },
        { id: 'async-clicks', text: 'Records clicks asynchronously, off the redirect\'s critical path', weight: 3, level: 'must' },
        { id: 'new-link-read', text: 'Makes a just-created link resolvable despite asynchronous replicas', weight: 2, level: 'senior' },
      ],
    },
    technology: {
      brief: 'Choose concrete technologies for the link store, the cache, the click stream and the statistics store. Justify each against an alternative.',
      prompts: [
        'Why this link store, and what would make you switch?',
        'Why a log for click events?',
        'How are click events partitioned?',
      ],
      reference:
        '- **PostgreSQL** for links. The access pattern is a primary-key lookup, the write rate is tiny, a unique constraint settles alias and code clashes, and a sequence provides the id ranges. Hash-partition the table by code from the start so a later move to shards is mechanical. One primary with replicas is workable at a few terabytes; the practical limits are restore time and the time to rebuild a replica.\n- **A partitioned key-value store** (DynamoDB, Cassandra) is the main alternative: it fits the access pattern and scales out without manual sharding. Uniqueness then comes from conditional writes, for example a put with `attribute_not_exists` in DynamoDB or `INSERT ... IF NOT EXISTS` in Cassandra, which runs a Paxos round and costs noticeably more than a plain write.\n- **Redis** as the cache, with an LRU or LFU eviction policy. It is a cache: losing it must be survivable.\n- **Kafka** for click events: a durable buffer that absorbs bursts, can be replayed after an aggregation bug, and feeds several consumers (statistics, bot detection). Events are produced **without a key**: aggregation is a commutative sum, so per-link ordering is not needed, and a viral link does not overload one partition.\n- **A columnar store** such as ClickHouse for the aggregates, or pre-aggregated counters in a wide-column store if query needs are simple.',
      rubric: [
        { id: 'store-fit', text: 'Justifies the link store by access pattern, write rate and the need for a uniqueness guarantee', weight: 2, level: 'must' },
        { id: 'store-alt', text: 'Names an alternative store and what changes with it (conditional writes, secondary access paths)', weight: 2, level: 'senior' },
        { id: 'log', text: 'Explains what a log gives the click stream: buffering, replay, several consumers', weight: 2, level: 'must' },
        { id: 'partitioning', text: 'Chooses event partitioning with a hot link in mind', weight: 1, level: 'staff' },
      ],
    },
    scaling: {
      brief: 'Explain how each part scales, what the first bottleneck is, and what a CDN would change.',
      prompts: [
        'What limits the redirect path first?',
        'How do you deal with one extremely popular link?',
        'What do you gain and lose by caching redirects at the edge?',
      ],
      reference:
        '- **Redirect service:** stateless, scales horizontally.\n- **Cache:** absorbs most reads because of the skew. The hottest keys are additionally held in a small **in-process cache** in every instance with a TTL of a few seconds, which removes them from Redis entirely.\n- **Database reads:** only misses arrive, spread over replicas.\n- **Storage growth:** partition first, then shard by hash of the code. The code is the only key on the redirect path, so redirects never cross shards. Listing links by owner then needs its own index table.\n- **Id allocation:** at 35 links per second a block of 1,000 lasts about a minute and a half per instance with the three Link API instances; the allocator is nowhere near a bottleneck.\n- **CDN:** caching redirects at the edge cuts latency for distant users and takes hot links off the origin. In exchange, edge-served clicks never reach the service, so they must be counted from CDN logs (delayed and in batches), and disabling a link needs a purge as well. A reasonable compromise is a lifetime of a few seconds on shared caches.\n\nUnder growth the first limits are hot keys and the click pipeline, not database writes.',
      rubric: [
        { id: 'stateless', text: 'Scales the redirect tier horizontally and keeps it stateless', weight: 1, level: 'must' },
        { id: 'hot-key', text: 'Handles a very hot link with a local cache or edge caching', weight: 2, level: 'senior' },
        { id: 'shard', text: 'Describes how the link store is partitioned and what that does to non-key queries', weight: 2, level: 'senior' },
        { id: 'cdn-tradeoff', text: 'States what edge caching costs in statistics and in the ability to disable links', weight: 2, level: 'staff' },
      ],
    },
    consistency: {
      brief: 'State the consistency guarantee for each kind of data, and where staleness is allowed.',
      prompts: [
        'How is uniqueness of codes and aliases guaranteed?',
        'How long can a disabled link keep working, and where is it cached?',
        'How accurate are click counts?',
      ],
      reference:
        '- **Uniqueness** is decided in one place: the unique key on the primary. No check-then-insert in application code.\n- **A new link** must resolve at once, although replicas are asynchronous. The creation path writes it to the cache, and the redirect path falls back to the primary when a replica has no row.\n- **Disabling or editing** has to chase every cached copy: Redis (deleted on change), in-process caches (TTL of seconds), browsers (`max-age`), and a CDN if used (purge). The worst case is the sum of those lifetimes, so each must be short and stated. A copy cached by a browser cannot be recalled, which is the strongest argument against long-lived 301 responses for links that can change.\n- **Click counts** are eventually consistent and approximate. Delivery is at-least-once, so a consumer retry can count an event twice unless aggregation deduplicates by event id; events dropped under overload are lost. That is fine for dashboards. If customers are billed per click, the pipeline needs event ids and idempotent aggregation.',
      rubric: [
        { id: 'unique-in-store', text: 'Leaves uniqueness to a constraint in the store, not to application checks', weight: 2, level: 'must' },
        { id: 'read-your-writes', text: 'Explains how a new link is readable immediately', weight: 2, level: 'senior' },
        { id: 'stale-bound', text: 'Gives a bound for how long a disabled link survives across all cache layers', weight: 2, level: 'senior' },
        { id: 'approx-counts', text: 'States that counts are approximate and says when that stops being acceptable', weight: 2, level: 'senior' },
      ],
    },
    failure: {
      brief: 'Walk through the failure modes of your design and what users see in each.',
      prompts: [
        'The cache is down: what happens to redirects?',
        'The click stream is unavailable: what happens to redirects?',
        'A popular cache entry expires: what happens?',
      ],
      reference:
        '- **Cache unavailable:** redirects fall through to the replicas, which must be sized for it or protected by load shedding. The cache call needs a short timeout and a circuit breaker, otherwise every request waits on a dead cache first.\n- **Primary down:** redirects continue from cache and replicas. Creation fails until failover. With asynchronous replication the newest acknowledged links can be lost.\n- **Replica lag:** a new link is missing on the replica; without a fallback the user sees 404.\n- **Kafka unavailable or slow:** the redirect must not block. The producer is asynchronous with a bounded buffer and a small `max.block.ms`, since `send()` can otherwise block for up to a minute when the buffer is full. Events that do not fit are dropped and counted. This is an explicit decision that statistics are sacrificed before redirects.\n- **Hot entry expires:** thousands of concurrent misses for one key. Load it once per instance (single-flight) and add jitter to TTLs.\n- **Redirect instance dies:** it is stateless; at most the click events in its producer buffer are lost.',
      rubric: [
        { id: 'cache-down', text: 'Bounds the cache call and has a sized or protected fallback to the store', weight: 2, level: 'must' },
        { id: 'clicks-nonblocking', text: 'Ensures a failing click pipeline cannot slow or fail redirects, and says what is lost', weight: 3, level: 'must' },
        { id: 'stampede', text: 'Prevents a stampede when a hot entry expires', weight: 2, level: 'senior' },
        { id: 'primary', text: 'Describes what a primary failure does to creation and to recent links', weight: 2, level: 'senior' },
      ],
    },
    security: {
      brief: 'Consider how the service can be abused, and what the data it holds reveals.',
      prompts: [
        'How can attackers use a shortener against other people?',
        'What can someone learn by guessing codes?',
        'What must be validated about a destination or an alias?',
      ],
      reference:
        '- **Malicious destinations:** a shortener hides where a link leads, which makes it attractive for phishing and malware. Check destinations against threat lists at creation and again later, because a harmless page can turn malicious. Provide a fast path to disable a link, and remember that the block is only as fast as the longest cache lifetime.\n- **Enumeration:** sequential codes let anyone walk the whole table, and long URLs often contain tokens or private document links. Use non-sequential codes and rate-limit clients that produce many 404s. Short codes are still not secrets.\n- **Creation abuse:** rate limits per account and per address; authentication for custom aliases.\n- **Aliases:** a restricted character set (which also avoids look-alike characters), a list of reserved words such as `api`, `login`, `admin`, and a stated rule on case sensitivity.\n- **Destination validation:** only `http` and `https`, a length limit, no control characters that could inject headers into `Location`, and no links to the shortener itself (redirect loops). If the service fetches destinations for previews, that fetch is a server-side request forgery risk and must not reach internal addresses.\n- **Privacy:** click logs contain IP addresses and referrers. Truncate or drop what is not needed and limit retention.',
      rubric: [
        { id: 'malicious', text: 'Treats malicious destinations as the main abuse case and has a way to check and disable', weight: 2, level: 'must' },
        { id: 'enumeration', text: 'Covers enumeration of codes and what leaked destinations may contain', weight: 2, level: 'senior' },
        { id: 'validation', text: 'Validates destinations (scheme, header injection, loops) and restricts aliases', weight: 2, level: 'senior' },
        { id: 'privacy', text: 'Treats click data as personal data', weight: 1, level: 'senior' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on, for redirects, creation and the click pipeline.',
      prompts: [
        'Which signal tells you that links which should resolve do not?',
        'How do you know statistics are complete and fresh?',
      ],
      reference:
        '- **Redirects:** rate, latency (p50, p99), 5xx rate, and the **404 rate**. A rising 404 rate is either scanning or links that fail to resolve because of lag, and the two need different responses.\n- **Cache:** hit ratio, latency, evictions, timeouts and breaker state.\n- **Database:** replica lag in seconds, and the rate of fall-backs to the primary.\n- **Creation:** rate, alias conflicts, rejected destinations, id blocks leased.\n- **Click pipeline:** events dropped by producers, consumer lag expressed as time, and age of the newest aggregate. Compare the redirect count from service metrics with the number of aggregated events to detect silent loss.\n- **Synthetic probe:** create a link and follow it immediately, every minute. It tests the one flow users notice first, including read-your-writes.\n\nAlert on the redirect availability and latency objectives; treat pipeline delay as a ticket unless it exceeds the promised freshness.',
      rubric: [
        { id: 'redirect-slo', text: 'Tracks redirect latency, errors and the 404 rate', weight: 2, level: 'must' },
        { id: 'lag', text: 'Monitors replica lag and cache health as causes of redirect failures', weight: 2, level: 'senior' },
        { id: 'completeness', text: 'Checks completeness and freshness of statistics, not only pipeline liveness', weight: 2, level: 'senior' },
        { id: 'probe', text: 'Uses a synthetic create-then-follow probe', weight: 1, level: 'staff' },
      ],
    },
    cost: {
      brief: 'Discuss what the design costs to run, and compare it with a simpler and a more elaborate alternative.',
      prompts: [
        'Which part of the system costs the most, and how would you reduce it?',
        'What is the simplest design that would work for a tenth of the load?',
      ],
      reference:
        'The click data dominates: about 60 GB of raw events per day against about 1.5 GB of new link rows. Keep raw events for days or weeks, keep aggregates for longer, and consider sampling for free accounts. Link storage only grows, so an expiry policy for unused links on free plans matters over years.\n\nA **simpler** design is one relational database, an in-process cache in each instance, and click counters flushed in batches. It needs no Redis and no Kafka and is enough for a few hundred redirects per second. The cost is coarse statistics and no replay.\n\nA **more elaborate** design serves redirects from several regions or from the edge, backed by a globally replicated key-value store. It pays for itself when the audience is global and latency is dominated by distance, and it brings per-request pricing on billions of tiny responses and harder questions about alias uniqueness across regions.\n\nReturning 301 is also a cost lever: browsers stop asking, at the price of statistics.',
      rubric: [
        { id: 'driver', text: 'Identifies click data, not link data, as the main cost and proposes retention or sampling', weight: 2, level: 'must' },
        { id: 'simpler', text: 'Describes a simpler design and the load at which it is sufficient', weight: 2, level: 'must' },
        { id: 'elaborate', text: 'Says when a multi-region or edge design is worth its cost', weight: 1, level: 'senior' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'New links', value: '3,000,000 per day' },
      { label: 'Redirects', value: '300,000,000 per day (100 per link created)' },
      { label: 'Peak redirect rate', value: '4 times the daily average' },
      { label: 'Retention of links', value: '5 years (365 days each)' },
      { label: 'Stored size of one link', value: '500 bytes including indexes' },
      { label: 'Code alphabet', value: 'base62: a-z, A-Z, 0-9' },
      { label: 'Distinct links clicked per day', value: '20,000,000' },
      { label: 'Cache entry size', value: '300 bytes including overhead' },
    ],
    steps: [
      {
        id: 'creates',
        prompt: 'What is the average link creation rate?',
        unit: 'creations/second',
        expected: 35,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '3,000,000 ÷ 86,400 seconds = 34.7 ≈ **35 creations/second**. Any database can take this write rate.',
      },
      {
        id: 'redirects',
        prompt: 'What is the peak redirect rate?',
        unit: 'redirects/second',
        expected: 13900,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '300,000,000 ÷ 86,400 = 3,472 redirects/second on average. × 4 = 13,889 ≈ **13,900 redirects/second** at peak.',
      },
      {
        id: 'storage',
        prompt: 'How much storage do the links need after 5 years?',
        unit: 'TB',
        expected: 2.74,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '3,000,000 × 365 × 5 = 5,475,000,000 links. × 500 bytes = 2,737,500,000,000 bytes ≈ **2.74 TB** (before replicas and backups).',
      },
      {
        id: 'code-length',
        prompt: 'How many base62 characters must a code have so that 5 years of links fill less than 1% of the code space?',
        unit: 'characters',
        expected: 7,
        fullWithinPct: 0,
        worked: '62^6 = 56,800,235,584. 5,475,000,000 ÷ 56.8 billion = 9.6%: too dense. 62^7 = 3,521,614,606,208. 5,475,000,000 ÷ 3.52 trillion = 0.16%. So **7 characters**. A sparse space keeps random generation almost free of retries and makes a blind guess unlikely to hit a real link.',
      },
      {
        id: 'cache',
        prompt: 'How much memory is needed to cache every link that is clicked on a given day?',
        unit: 'GB',
        expected: 6,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '20,000,000 entries × 300 bytes = 6,000,000,000 bytes = **6 GB**. The whole daily working set fits in one modest cache node; replication and sharding are for availability and hot keys, not for capacity.',
      },
    ],
  },

  variants: [
    {
      id: 'cache-sql-replicas',
      title: 'Cache-first redirects over PostgreSQL replicas, clicks through Kafka',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Browsers and API users', pos: [0, 240] },
          { id: 'lb', kind: 'load-balancer', label: 'Load balancer', pos: [220, 240] },
          { id: 'redirect', kind: 'service', label: 'Redirect service', instances: 8, pos: [440, 120] },
          { id: 'api', kind: 'service', label: 'Link API (leases id ranges)', instances: 3, pos: [440, 360] },
          { id: 'kafka', kind: 'kafka', label: 'Click events', instances: 3, pos: [660, 0] },
          { id: 'cache', kind: 'redis', label: 'Redis cache (code to URL)', instances: 3, pos: [660, 120] },
          { id: 'replica', kind: 'replica', label: 'Read replicas', instances: 2, pos: [660, 240] },
          { id: 'db', kind: 'sql-db', label: 'Links DB primary (PostgreSQL)', pos: [660, 360] },
          { id: 'agg', kind: 'worker', label: 'Click aggregator', instances: 3, pos: [880, 0] },
          { id: 'stats', kind: 'nosql-db', label: 'Statistics store (columnar)', pos: [1100, 0] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [440, 480] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'lb', kind: 'sync', label: 'HTTPS' },
          { id: 'e2', from: 'lb', to: 'redirect', kind: 'sync', label: 'GET /{code}' },
          { id: 'e3', from: 'lb', to: 'api', kind: 'sync', label: 'POST /v1/links, stats' },
          { id: 'e4', from: 'redirect', to: 'cache', kind: 'cache', label: 'lookup, fill on miss' },
          { id: 'e5', from: 'redirect', to: 'replica', kind: 'sync', label: 'on cache miss' },
          { id: 'e6', from: 'redirect', to: 'db', kind: 'sync', label: 'once, when the replica has no row' },
          { id: 'e7', from: 'redirect', to: 'kafka', kind: 'async-publish', label: 'click event, not awaited' },
          { id: 'e8', from: 'api', to: 'db', kind: 'sync', label: 'insert link, lease id block' },
          { id: 'e9', from: 'api', to: 'cache', kind: 'cache', label: 'write new mapping' },
          { id: 'e10', from: 'db', to: 'replica', kind: 'replication', label: 'async' },
          { id: 'e11', from: 'kafka', to: 'agg', kind: 'consume' },
          { id: 'e12', from: 'agg', to: 'stats', kind: 'sync', label: 'per-link hourly counts' },
          { id: 'e13', from: 'api', to: 'stats', kind: 'sync', label: 'read statistics' },
          { id: 'e14', from: 'mon', to: 'redirect', kind: 'observes' },
          { id: 'e15', from: 'mon', to: 'cache', kind: 'observes' },
          { id: 'e16', from: 'mon', to: 'kafka', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The default when links are served from one region, the team already runs PostgreSQL, and the data stays within what one primary and its replicas can restore and rebuild in acceptable time.',
      tradeoffs:
        'Asynchronous replicas need a fallback for just-created links. The primary is a single writer: creation stops during failover. Growth beyond a few terabytes means partitioning and eventually sharding by hand. Three stateful systems (database, cache, log) to operate.',
    },
    {
      id: 'kv-store',
      title: 'Partitioned key-value store with random codes',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Browsers and API users', pos: [0, 120] },
          { id: 'lb', kind: 'load-balancer', label: 'Load balancer', pos: [220, 120] },
          { id: 'redirect', kind: 'service', label: 'Redirect service (in-process cache)', instances: 8, pos: [440, 0] },
          { id: 'api', kind: 'service', label: 'Link API (random code, conditional put)', instances: 3, pos: [440, 240] },
          { id: 'kv', kind: 'nosql-db', label: 'Key-value store, partitioned by code', instances: 6, pos: [660, 120] },
          { id: 'kafka', kind: 'kafka', label: 'Click events', instances: 3, pos: [660, 0] },
          { id: 'agg', kind: 'worker', label: 'Click aggregator', instances: 3, pos: [880, 0] },
          { id: 'stats', kind: 'nosql-db', label: 'Statistics store', pos: [1100, 0] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'lb', kind: 'sync' },
          { id: 'e2', from: 'lb', to: 'redirect', kind: 'sync' },
          { id: 'e3', from: 'lb', to: 'api', kind: 'sync' },
          { id: 'e4', from: 'redirect', to: 'kv', kind: 'sync', label: 'get by code' },
          { id: 'e5', from: 'api', to: 'kv', kind: 'sync', label: 'put if absent, retry on clash' },
          { id: 'e6', from: 'redirect', to: 'kafka', kind: 'async-publish' },
          { id: 'e7', from: 'kafka', to: 'agg', kind: 'consume' },
          { id: 'e8', from: 'agg', to: 'stats', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'Link volume is growing past what one relational primary can restore and re-replicate comfortably, or redirects must be served from several regions with data close to the users.',
      tradeoffs:
        'There is no sequence to lease ranges from, so uniqueness comes from conditional writes, which cost more than plain writes. Listing a user\'s links needs a secondary index or a second table. Replication between regions is asynchronous in most of these stores, so two regions can accept the same alias unless alias creation is routed to one of them. Cost follows request volume.',
    },
    {
      id: 'edge-redirects',
      title: 'Edge-cached redirects, statistics from CDN logs',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Browsers', pos: [0, 120] },
          { id: 'cdn', kind: 'cdn', label: 'CDN (caches redirects briefly)', pos: [220, 120] },
          { id: 'lb', kind: 'load-balancer', label: 'Origin load balancer', pos: [440, 120] },
          { id: 'svc', kind: 'service', label: 'Redirect and link service', instances: 4, pos: [660, 120] },
          { id: 'cache', kind: 'redis', label: 'Redis cache', instances: 3, pos: [880, 0] },
          { id: 'db', kind: 'sql-db', label: 'Links DB', pos: [880, 120] },
          { id: 'replica', kind: 'replica', label: 'Read replicas', instances: 2, pos: [1100, 120] },
          { id: 'logs', kind: 'object-storage', label: 'CDN access logs', pos: [220, 360] },
          { id: 'agg', kind: 'worker', label: 'Log aggregation job', pos: [440, 360] },
          { id: 'stats', kind: 'nosql-db', label: 'Statistics store', pos: [660, 360] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'cdn', kind: 'sync' },
          { id: 'e2', from: 'cdn', to: 'lb', kind: 'sync', label: 'on edge miss' },
          { id: 'e3', from: 'lb', to: 'svc', kind: 'sync' },
          { id: 'e4', from: 'svc', to: 'cache', kind: 'cache' },
          { id: 'e5', from: 'svc', to: 'db', kind: 'sync' },
          { id: 'e6', from: 'db', to: 'replica', kind: 'replication', label: 'async' },
          { id: 'e7', from: 'cdn', to: 'logs', kind: 'async-publish', label: 'log delivery in batches' },
          { id: 'e8', from: 'logs', to: 'agg', kind: 'consume' },
          { id: 'e9', from: 'agg', to: 'stats', kind: 'sync' },
          { id: 'e10', from: 'svc', to: 'stats', kind: 'sync', label: 'read statistics' },
        ],
      },
      whenToPrefer:
        'A global audience where redirect latency is dominated by distance to the origin, a small number of links carries most of the traffic, and statistics may be several minutes late.',
      tradeoffs:
        'Clicks answered at the edge never reach the origin, so statistics depend on CDN log delivery, which is delayed and arrives in batches. Disabling a link needs a purge and still waits for the edge lifetime. The CDN charges per request for billions of tiny responses.',
    },
  ],

  checks: [
    {
      id: 'link-store',
      title: 'Links are kept in a durable store',
      check: { t: 'count', sel: { kind: ['sql-db', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale: 'A cache alone loses mappings on eviction or restart, and a lost mapping breaks links that people have already published.',
    },
    {
      id: 'service-store',
      title: 'A service reads and writes the link store',
      check: { t: 'edge', from: { kind: 'service' }, to: { kind: ['sql-db', 'nosql-db', 'replica', 'shard'] } },
      severity: 'required',
      rationale: 'Something has to resolve codes against the store and insert new links.',
    },
    {
      id: 'store-behind-service',
      title: 'Clients reach stored data only through a service or worker',
      check: {
        t: 'all-paths-through',
        from: { kind: 'client' },
        to: { kind: ['sql-db', 'nosql-db', 'replica', 'shard'] },
        through: { kind: ['service', 'worker'] },
      },
      severity: 'required',
      rationale: 'Validation, abuse checks and the redirect response live in application code. A path to the data that goes around it has none of them. (A job that aggregates CDN logs into the statistics store counts as such code.)',
    },
    {
      id: 'no-direct-store',
      title: 'Clients do not connect to a database or cache directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'nosql-db', 'redis', 'replica', 'shard'] } },
      severity: 'anti-pattern',
      rationale: 'Stores and caches are internal. Exposing them lets anyone read every destination or overwrite a mapping.',
    },
    {
      id: 'read-cache',
      title: 'A cache or CDN sits on the read path',
      check: { t: 'count', sel: { kind: ['redis', 'cdn'] }, min: 1 },
      severity: 'recommended',
      rationale: 'Reads outnumber writes by 100 to 1 and are skewed, so a cache removes most store traffic. An in-process cache inside the service is a defensible substitute that a diagram cannot show.',
    },
    {
      id: 'click-pipeline',
      title: 'Click events flow through a log or queue',
      check: { t: 'count', sel: { kind: ['kafka', 'rabbitmq'] }, min: 1 },
      severity: 'recommended',
      rationale: 'Writing statistics inside the redirect request ties redirect latency and availability to the statistics store. Deriving clicks from CDN logs is the other sound option.',
    },
    {
      id: 'store-redundant',
      title: 'The link store has a replica or several nodes',
      check: {
        t: 'any',
        of: [
          { t: 'count', sel: { kind: ['replica', 'shard'] }, min: 1 },
          { t: 'redundant', sel: { kind: 'sql-db' } },
          { t: 'redundant', sel: { kind: 'nosql-db' } },
        ],
      },
      severity: 'recommended',
      rationale: 'With a single store node, its failure stops every redirect that is not cached and loses links created since the last backup.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'Replica lag, cache hit ratio and dropped click events are invisible to users until links stop resolving or statistics go wrong.',
    },
  ],

  injections: [
    {
      id: 'viral-links',
      kind: 'traffic-10x',
      narrative:
        'One link is shown in a television advert while another goes viral on social media. Redirect traffic rises tenfold to about 139,000 per second at peak, and those two links receive half of it. Link creation rises tenfold as well, to about 350 per second.',
      ask: 'Which component saturates first? Adapt the design, deal with the two hot links specifically, and say what happens to click statistics.',
      reference:
        'Creation at about 350 per second is still easy for the primary, and an id block now lasts under ten seconds per instance instead of about a minute and a half. The database is not the problem while the cache holds, because hot links are cached and only misses reach the replicas.\n\nThe pressure points:\n\n- **Redirect instances:** stateless, so they scale out, but autoscaling lags behind a sudden spike. Keep headroom, or scale ahead of known events.\n- **Hot keys:** about 70,000 lookups per second hit two Redis keys, which sit on at most two shards. A small **in-process cache** with a TTL of a few seconds answers them without a network call. When such an entry expires, single-flight loading prevents thousands of simultaneous misses.\n- **Click pipeline:** about 139,000 events per second. Kafka absorbs the burst if producers batch and the topic has enough partitions. The aggregator may fall behind, which only delays statistics. The redirect never waits for the publish; when the producer buffer is full, events are dropped and counted. Because events are produced without a key, the hot links do not pile onto one partition.\n- **Edge caching of the hottest redirects** for a few seconds removes most origin load, but those clicks must then be counted from CDN logs or not at all. That is a product decision per link tier.',
      rubric: [
        { id: 'not-db', text: 'Recognises that creation and database writes are not the bottleneck', weight: 2, level: 'must' },
        { id: 'hot-keys', text: 'Handles the hot links with a local cache and coalesced loading', weight: 3, level: 'senior' },
        { id: 'pipeline', text: 'Keeps click publishing non-blocking and states what happens to events under overload', weight: 2, level: 'senior' },
        { id: 'edge', text: 'Weighs edge caching against the accuracy of statistics', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Add more read replicas', why: 'Hot links are served from the cache. Replicas see only misses, so more of them does nothing for the two hot keys.' },
        { text: 'Switch all redirects to 301 for the duration of the spike', why: 'Browsers keep a 301 long after the spike. Those users\' later clicks are never counted and the links cannot be disabled for them. The change cannot be rolled back.' },
        { text: 'Publish click events synchronously so none are lost', why: 'That ties redirect latency and availability to Kafka at the moment it is under the most load.' },
      ],
    },
    {
      id: 'cache-outage',
      kind: 'redis-unavailable',
      narrative:
        'The Redis cluster that caches code-to-URL mappings fails during the evening peak. Connections hang until they time out. Fifteen minutes later it comes back, empty.',
      ask: 'What do users experience during the outage, and at the moment the cache returns? Change the design, or explain why it already copes.',
      reference:
        'Every redirect becomes a miss. Without a short timeout each request waits on Redis before it even tries a replica, so latency collapses although the database is healthy. Bound the cache call to a few milliseconds and add a **circuit breaker**, so the failure is detected once instead of on every request.\n\nThe replicas now receive the full peak of about 14,000 lookups per second instead of the small share of misses. Primary-key lookups are cheap, but the replicas and their connection pools only survive this if the case was sized and tested. Defences:\n\n- An **in-process cache** in every redirect instance. Traffic is skewed, so even a modest one absorbs a large share.\n- **Load shedding:** a fast 503 for a small part of the traffic is better than timeouts for all of it.\n\nWhen Redis returns it is **empty**, so the hit ratio starts at zero and the replica load continues until the cache has warmed. "Redis is back" is not recovery. Hot keys warm within seconds; single-flight loading prevents a stampede on each of them, and jittered TTLs stop entries loaded in the same minute from expiring together later.\n\nIf Redis also holds rate-limit counters for link creation, decide their fail mode separately.',
      rubric: [
        { id: 'timeout', text: 'Bounds the cache call with a timeout and circuit breaker', weight: 3, level: 'must' },
        { id: 'fallback-sized', text: 'Checks that replicas can carry the uncached load, or protects them with a local cache', weight: 2, level: 'senior' },
        { id: 'cold-return', text: 'Treats the cold cache after recovery as part of the incident (stampede, jitter)', weight: 2, level: 'senior' },
        { id: 'shed', text: 'Sheds load deliberately instead of letting every request time out', weight: 1, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Return 503 for all redirects until the cache is back', why: 'The link store is healthy. This turns a cache outage into a complete outage.' },
        { text: 'Send all misses to the primary, since it is the largest machine', why: 'It puts the entire read load on the one node that creation depends on, so a read stampede can now take the write path down as well.' },
        { text: 'Rely on Redis persistence so the cache comes back warm', why: 'It does not help during the outage, and a restored snapshot brings back entries for links that were disabled in the meantime. The design still has to survive a cold cache.' },
      ],
    },
    {
      id: 'primary-failover',
      kind: 'db-primary-failure',
      narrative:
        'The PostgreSQL primary that holds the links fails. An asynchronous replica is promoted after about 60 seconds. The last second or so of committed transactions had not reached it.',
      ask: 'What keeps working, what stops, and what is permanently wrong after the failover? Change the design where needed.',
      reference:
        '**Keeps working:** redirects, from the cache and the remaining replicas. This is the payoff of separating the two paths. The one exception is the fall-back to the primary for a code the replica does not know: during the outage that should answer 503 with `Retry-After`, not 404, because "not replicated yet" cannot be told from "does not exist".\n\n**Stops:** creation, for about a minute. The API answers 503 and clients retry with the same idempotency key.\n\n**Permanently wrong:**\n\n- **Lost links.** Links acknowledged in the last second exist only on the dead primary, and their short URLs are already in users\' hands. They may even keep working from the cache until the entry expires, then turn into 404s. The fix is **synchronous replication** to at least one standby for this database. At 35 writes per second the extra commit latency is irrelevant. Use a quorum of standbys (any one of two), otherwise a single standby failure blocks all commits.\n- **Reused ids.** The position of the id sequence is replicated with the same lag, so the new primary can lease a block the old one already handed out. The links that used those ids were lost, so no unique violation fires: the codes are silently given to other destinations. A short URL that now leads somewhere else is worse than a 404. After any failover that may have lost data, advance the sequence by a safe margin before accepting creations. (PostgreSQL logs sequence values slightly ahead, which narrows this window but does not close it.)',
      rubric: [
        { id: 'split', text: 'Separates what keeps working (redirects) from what stops (creation)', weight: 2, level: 'must' },
        { id: 'lost-links', text: 'Identifies acknowledged links lost under asynchronous replication and chooses synchronous replication with its cost', weight: 3, level: 'senior' },
        { id: 'allocator', text: 'Considers the id allocator\'s state after failover and skips ahead', weight: 2, level: 'staff' },
        { id: 'retry', text: 'Makes creation retries idempotent across the outage', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Let the API accept creations into a local buffer and insert them after failover', why: 'It returns short URLs that are not durable. If the instance dies the link is gone after the user has shared it, and alias uniqueness cannot be checked.' },
        { text: 'Promote a replica on the first failed health check to shorten the outage', why: 'A false alarm then produces two primaries that both accept creations and lease the same id blocks. Failover needs confirmation and fencing of the old primary.' },
      ],
    },
    {
      id: 'new-link-404',
      kind: 'replication-lag',
      narrative:
        'A bulk import by a large customer produces a burst of writes, and lag on the read replicas grows to 40 seconds. Users report that links they have just created return "not found". Some keep returning 404 for a while even after the lag has cleared.',
      ask: 'Explain both symptoms. Fix them without sending all redirect traffic to the primary.',
      reference:
        '**First symptom.** The creator follows the link within seconds. If the mapping is not in the cache, the redirect service reads a replica that does not have the row yet and answers 404.\n\n**Second symptom.** The service caches "unknown code" answers to blunt scanners. A 404 produced during the lag is cached too, so it outlives the lag by the lifetime of that negative entry. In addition, HTTP defines 404 as heuristically cacheable (RFC 9110), so a browser or intermediary may store it and reuse it for a lifetime of its own choosing unless the response carries explicit cache directives.\n\nFixes, in order of value:\n\n1. **Write the mapping into the cache on creation**, after the commit. The common case never touches a replica.\n2. **On a replica miss, ask the primary once** before answering 404. To stop scanners from turning this into primary load, give the fall-back a small budget and a breaker. With counter-based codes the service can also decode the id and skip the fall-back for ids that were never issued.\n3. **Keep negative entries very short** (a few seconds), let creation overwrite them, and send `Cache-Control: no-store` on 404 responses.\n4. **Monitor lag** and take a replica out of rotation beyond a threshold.\n\nA principled alternative is a synchronous standby with `synchronous_commit = remote_apply`, which makes a commit wait until that standby has applied it. At this write rate the latency is affordable, but creation then depends on that standby being healthy.',
      rubric: [
        { id: 'cause', text: 'Explains the 404 as a replica read of a row that has not been replicated', weight: 2, level: 'must' },
        { id: 'negative-cache', text: 'Explains why the 404 persists after the lag has cleared', weight: 2, level: 'senior' },
        { id: 'fix', text: 'Writes through to the cache on creation, or falls back to the primary in a bounded way', weight: 3, level: 'must' },
        { id: 'protect-primary', text: 'Keeps scan traffic from reaching the primary through the fall-back', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Send every cache miss to the primary', why: 'Misses include scanners and the whole cold tail. That moves the read load onto the node creation depends on.' },
        { text: 'Delay the creation response for a fixed time so replicas can catch up', why: 'Lag is not bounded, so any fixed delay is either too short or needlessly slow. Waiting for a specific standby to apply the commit is the version of this idea that works.' },
        { text: 'Remove negative caching altogether', why: 'It reopens a cheap way for scanners to load the replicas. The problem is the lifetime and source of the negative entry, not its existence.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'A customer asks to change the destination of an existing short link. What breaks, and what would you change?',
      difficulty: 'advanced',
      keyPoints: [
        'Every cache layer now holds a stale answer: Redis (invalidate on write), in-process caches (short TTL), a CDN (purge) and browsers (cannot be purged)',
        'Editable links rule out long-lived 301 responses; use 302 or 307 with a short explicit lifetime',
        'An edit after people trust the link is a bait-and-switch risk: re-run destination checks on every edit and keep an audit trail',
        'Statistics should record which destination a click was sent to',
      ],
    },
    {
      prompt: 'Counter-based codes are unique but sequential. How do you make them hard to guess without adding a collision check, and what does that still not protect?',
      difficulty: 'expert',
      keyPoints: [
        'Apply a keyed bijection (a Feistel network or another format-preserving permutation) to the counter before base62 encoding; a bijection cannot create collisions',
        'The key must stay secret, and changing it gives up the no-collision property against codes issued under the old key',
        'The codes are still short: with 0.16% of the space in use, about 1 random guess in 640 hits a real link, so brute-force enumeration remains possible',
        'Rate-limit clients that generate 404s, and use long random tokens or authentication for links that must stay private',
      ],
    },
    {
      prompt: "The service moves to a new database and a new code generator. How do you migrate the existing links without breaking a single one?",
      difficulty: 'advanced',
      keyPoints: [
        "Existing codes are immutable: they are copied as they are, and the new generator continues the sequence above the old high-water mark, including blocks already leased, with the same bijection key, or relies on the unique constraint and retries; idempotency keys of creation requests move too",
        "Backfill links in bulk, capture changes made during the backfill, and verify counts and a checksum per code range before switching reads",
        "Switch reads first with a fallback to the old store on a miss, then switch writes, so a link created during the move is never unreachable",
        "Keep the old store read-only for a period and watch the 404 rate; a rise means links were missed",
      ],
    },
  ],
  references: [
    { title: 'RFC 9110: HTTP Semantics (section 15.4, Redirection 3xx)', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec' },
    { title: 'RFC 9111: HTTP Caching', url: 'https://www.rfc-editor.org/rfc/rfc9111', kind: 'spec' },
    { title: 'PostgreSQL documentation: Log-Shipping Standby Servers (synchronous replication)', url: 'https://www.postgresql.org/docs/current/warm-standby.html', kind: 'official' },
    { title: 'Apache Kafka documentation: Producer configs', url: 'https://kafka.apache.org/documentation/#producerconfigs', kind: 'official' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 5, "Problems with Replication Lag"' },
    { title: 'Alex Xu, System Design Interview: An Insider\'s Guide', kind: 'book', locator: 'Chapter 8, "Design a URL Shortener"' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
