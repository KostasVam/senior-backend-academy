import { code, defineQuestions } from '@/content/define'

export default defineQuestions('networking-api', 'api-styles-evolution', [
  {
    id: 'networking-api-001',
    tags: ['pagination', 'cursor-pagination', 'keyset', 'offset', 'api-design'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Paging through a feed while new items arrive',
    prompt:
      'An API returns articles newest first, 20 per page. A client has fetched pages 1 and 2 (rows 1 to 40). Before it requests the next page, **five new articles are published**. No articles are deleted.\n\nThe two implementations are shown below. Which statement correctly describes what the client receives on its next request?',
    exhibits: [
      {
        id: 'queries',
        kind: 'code',
        language: 'sql',
        title: 'Two implementations of "next page"',
        code: code`
          -- A: offset pagination, the client asks for page 3
          SELECT id, created_at, title
          FROM article
          ORDER BY created_at DESC, id DESC
          LIMIT 20 OFFSET 40;

          -- B: cursor (keyset) pagination, the client sends back a cursor
          -- that encodes created_at and id of the last row it received
          SELECT id, created_at, title
          FROM article
          WHERE (created_at, id) < ($1, $2)
          ORDER BY created_at DESC, id DESC
          LIMIT 20;
        `,
      },
    ],
    options: [
      {
        id: 'a-skips',
        text: 'With A, five articles are skipped and never shown. With B, the client sees the five new articles at the start of the next page.',
        rationale:
          'Insertions at the head push existing rows to higher positions, which causes repeats, not gaps; gaps come from deletions. And B continues strictly after the last row seen, so newer articles cannot appear in it.',
      },
      {
        id: 'a-repeats',
        text: 'With A, the first five rows of the response repeat the last five articles of page 2. With B, the response starts with the article directly after the last one seen.',
        rationale:
          'Correct. The five new rows shift every older article down by five positions, so offset 40 now points at what used to be row 36. The cursor refers to a position in the data, not to a count, so it is unaffected by rows inserted before it.',
      },
      {
        id: 'both-affected',
        text: 'Both return some repeated rows, because both sort a table that changed between requests. Only a database snapshot held open across the requests avoids it.',
        rationale:
          'B does not depend on how many rows precede the cursor, so head insertions do not disturb it. Holding a transaction open across client requests is neither necessary nor workable.',
      },
      {
        id: 'tiebreaker',
        text: 'Neither repeats rows, because `ORDER BY created_at DESC, id DESC` is a total order. Repeats occur with offset pagination only when the sort key has ties.',
        rationale:
          'A total order makes each single query deterministic. It does not keep row positions stable between two queries when rows are inserted in between, and offset addresses rows by position.',
      },
    ],
    answer: 'a-repeats',
    explanation:
      '**Offset pagination addresses rows by position.** "Skip 40, take 20" means something different each time the data changes. Five new articles at the head move the old rows 36 to 40 to positions 41 to 45, so the client receives them a second time. Deletions have the opposite effect: rows move up and some are never seen.\n\n**Cursor (keyset) pagination addresses rows by value.** The cursor says "continue after the row with this sort key". Rows inserted before that point do not matter; the next page begins exactly where the previous one ended. The new articles are simply not part of this traversal; the client sees them when it starts again from the top.\n\nCursor pagination needs:\n\n- a **total order**, hence the unique tiebreaker `id` after `created_at`;\n- a predicate matching that order, here a row-value comparison (PostgreSQL supports it directly; elsewhere it is written as `created_at < $1 OR (created_at = $1 AND id < $2)`);\n- an index on `(created_at, id)`, so each page is one short index range scan.\n\nThere is also a cost difference. `OFFSET n` makes the database produce and discard `n` rows, so deep pages get slower linearly. A keyset page costs the same at any depth.\n\nThe trade-offs of cursors: no jumping to "page 37", no cheap total count, and the sort order is fixed by the cursor.',
    productionImplications:
      'Offset pagination on a growing table produces a familiar pattern: the first pages are fast, crawlers and exports that walk to page 5,000 dominate database load, and consumers that synchronise data through the API silently process some records twice and miss others. Public APIs should return an opaque cursor (an encoded, ideally signed, sort key) rather than expose columns, so the implementation can change. Keep the page size bounded by the server. For full synchronisation of mutable data, paging by creation time is not enough at all: sort by a monotonically increasing change sequence, or provide a change feed.',
    misconceptions: [
      {
        claim: 'A deterministic ORDER BY makes offset pagination stable.',
        correction: 'It makes each query repeatable on unchanged data. Positions still shift when rows are inserted or deleted between requests.',
      },
      {
        claim: 'Cursor pagination means holding a database cursor open on the server.',
        correction: 'The cursor is a value held by the client, usually the encoded sort key of the last row. The server keeps no state between requests.',
      },
      {
        claim: 'LIMIT 20 OFFSET 100000 reads 20 rows.',
        correction: 'It produces 100,020 rows in order and throws away the first 100,000.',
      },
    ],
    modelAnswer:
      'With offset, the next request repeats five articles. Offset addresses rows by position, and five new rows at the top push everything down by five, so offset forty now starts at what was row thirty-six. With the cursor version nothing repeats: the cursor carries the sort key of the last row seen and the query continues strictly after it, so rows inserted ahead of it are irrelevant. For a feed I would use the cursor form, with a unique tiebreaker in the order and a matching index, and return the cursor as an opaque token. It is also constant cost per page, whereas a deep offset reads and discards everything before it. What I give up is jumping to an arbitrary page and a cheap total count.',
    followUps: [
      {
        prompt: 'Product insists on numbered pages and a total count for a table with 80 million rows. What do you offer?',
        difficulty: 'intermediate',
        keyPoints: [
          'Ask what the user need is: usually search and filters, not page 4,000',
          'Cap the reachable depth, as search engines do, and show "more than 10,000 results"',
          'Use an estimated count from planner statistics or a cached count instead of count(*) per request',
          'Offer cursor pagination for API consumers and exports, numbered pages only for the shallow UI case',
        ],
      },
      {
        prompt: 'A partner synchronises all orders through your cursor-paginated API sorted by created_at. They report missing updates. Why, and how should the API support synchronisation?',
        difficulty: 'advanced',
        keyPoints: [
          'Paging by creation time never revisits rows that were modified after being read',
          'Sorting by updated_at has its own trap: transactions commit out of timestamp order, so a row can appear behind the cursor',
          'Provide a change feed ordered by a commit-ordered sequence, for example an outbox or log position, and let clients resume from the last sequence',
          'Or publish events or webhooks, with the paginated API used for reconciliation',
        ],
      },
    ],
    prerequisites: ['SQL ORDER BY and LIMIT', 'Composite indexes'],
    versions: [{ tech: 'PostgreSQL', range: 'all supported versions', note: 'Row-value comparison in the keyset predicate can use a B-tree index. Oracle needs the expanded OR form.' }],
    references: [
      { title: 'PostgreSQL documentation: LIMIT and OFFSET', url: 'https://www.postgresql.org/docs/current/queries-limit.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Row Constructor Comparison', url: 'https://www.postgresql.org/docs/current/functions-comparisons.html', kind: 'official' },
      { title: 'Markus Winand: We need tool support for keyset pagination', url: 'https://use-the-index-luke.com/no-offset', kind: 'article' },
    ],
    hints: ['After the five inserts, at which position is the article that used to be row 36?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'networking-api-002',
    tags: ['compatibility', 'protobuf', 'rest', 'api-versioning', 'schema-evolution', 'grpc'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Changes that existing API clients survive',
    prompt:
      'A team owns an order API that is exposed as REST/JSON to external partners and as gRPC with Protobuf (proto3, binary encoding) to internal services. Clients are deployed independently and **keep running their current code** after the server is upgraded. JSON clients ignore response fields they do not know.\n\nWhich of these server-side changes can be released **without breaking those existing clients**? Select all that apply.',
    options: [
      {
        id: 'json-add-response',
        text: 'Add a new optional field `estimatedDelivery` to the JSON response of `GET /orders/{id}`.',
        rationale:
          'Compatible. Existing clients ignore unknown fields, as stated. This is the standard additive change and the reason clients should be tolerant readers.',
      },
      {
        id: 'json-required-request',
        text: 'Add a new required field `channel` to the JSON request body of `POST /orders`.',
        rationale:
          'Breaking. Existing clients do not send the field, so their requests start failing validation. A new request field must be optional with a server-side default.',
      },
      {
        id: 'proto-add-field',
        text: 'Add `string gift_note = 9;` to the `Order` message, where 9 has never been used as a field number.',
        rationale:
          'Compatible. Old clients skip the unknown field when parsing, and when old clients send messages without it the server sees the default value.',
      },
      {
        id: 'proto-rename',
        text: 'Rename the Protobuf field `total` to `total_amount`, keeping its type and field number.',
        rationale:
          'Compatible for these clients. The binary encoding identifies fields by number, not by name, so already compiled clients are unaffected. (It does change generated code on the next rebuild and the JSON mapping, which is why it still needs coordination.)',
      },
      {
        id: 'proto-reuse-number',
        text: 'Remove the obsolete field `string coupon = 4;` and give field number 4 to a new field `int64 loyalty_points = 4;`.',
        rationale:
          'Breaking. Old clients still interpret field 4 as the coupon string, and the wire types differ, so they fail to parse or silently drop the data. Removed numbers must be marked `reserved` and never reused.',
      },
      {
        id: 'json-rename',
        text: 'Rename the JSON response field `customerId` to `customer_id` to follow a new naming guideline.',
        rationale:
          'Breaking. In JSON the field name is the contract. Existing clients look for `customerId` and no longer find it.',
      },
    ],
    answer: ['json-add-response', 'proto-add-field', 'proto-rename'],
    explanation:
      'The test for backward compatibility is: **does a client built against the old contract still work against the new server?** The answer depends on what identifies a field on the wire.\n\n**JSON** identifies fields by **name**. Safe: adding optional response fields (for tolerant readers), adding optional request fields with defaults, adding new endpoints. Breaking: renaming or removing a field, changing its type or meaning, making a request field required, tightening validation.\n\n**Protobuf binary encoding** identifies fields by **number and wire type**; names exist only in generated code and in the JSON mapping. Safe: adding a field with a new number, since parsers skip unknown fields and missing fields read as defaults. Renaming a field is invisible on the wire. Breaking: changing a field\'s number, changing its type to an incompatible wire type, and above all **reusing the number** of a deleted field, which makes old and new code read the same bytes as different things. When a field is deleted, declare its number (and name) `reserved`.\n\nThe usual way to make a change that is not additive is to add the new field or endpoint next to the old one, migrate consumers, and remove the old one later, which is the same expand and contract sequence used for database schemas.',
    productionImplications:
      'Compatibility rules are only as good as their enforcement. Check them in CI: a breaking-change detector for Protobuf (for example `buf breaking`) and an OpenAPI diff for REST, run against the last released contract. For public JSON APIs, document that clients must ignore unknown fields, and be aware that some generated clients reject unknown enum values, so even adding an enum value can break consumers. With Protobuf, a field number mistake corrupts data silently instead of failing loudly, and with stored messages (Kafka topics, databases) "old clients" include every message ever written. Monitor usage of deprecated fields and endpoints before removal; assuming nobody uses them is how partner integrations break.',
    misconceptions: [
      {
        claim: 'Renaming a Protobuf field breaks wire compatibility.',
        correction: 'The binary format carries field numbers, not names. Renaming affects source code and the JSON representation, not already compiled binary clients.',
      },
      {
        claim: 'A deleted Protobuf field\'s number can be reused once no client sends it.',
        correction: 'Old binaries and stored messages may still contain it. Reserve the number permanently.',
      },
      {
        claim: 'Adding a field is always backward compatible.',
        correction: 'Adding an optional field is. Adding a required request field, or a response field that strict clients reject, is a breaking change.',
      },
    ],
    modelAnswer:
      'I ask whether a client built against the old contract keeps working. In JSON the name is the contract, so adding an optional response field is fine for tolerant readers, but renaming a field or adding a required request field breaks existing clients. In Protobuf\'s binary encoding the field number and wire type are the contract. Adding a field with a fresh number is safe because old parsers skip unknown fields. Renaming a field while keeping its number is invisible on the wire, although it changes generated code and the JSON mapping. Reusing the number of a removed field for a different type is the dangerous one: old clients misread the bytes, so removed numbers get reserved. I would back this with automated breaking-change checks in CI rather than rely on review.',
    followUps: [
      {
        prompt: 'You must change the type of a field from a string to a structured object. How do you roll it out for both API styles without a breaking release?',
        difficulty: 'advanced',
        keyPoints: [
          'Add a new field with a new name (JSON) or new number (Protobuf) carrying the structured value; keep populating the old one',
          'Accept either on input, with a defined precedence',
          'Mark the old field deprecated in the schema and announce a removal date; measure remaining usage',
          'Remove only when usage is gone; in Protobuf reserve the old number and name',
        ],
      },
      {
        prompt: 'When is a new major API version (v2) justified, and what does it cost?',
        difficulty: 'expert',
        keyPoints: [
          'When the resource model or semantics change so that additive evolution would leave a contradictory contract',
          'Cost: two versions to run, test, secure and document until every consumer has migrated, which for external partners can take years',
          'Needs a deprecation policy with dates, usage telemetry per consumer, and migration support',
          'Often cheaper: version a single resource or representation, or add new endpoints, instead of forking the whole API',
        ],
      },
    ],
    prerequisites: ['JSON and Protobuf serialization', 'Independent deployment of clients and servers'],
    versions: [{ tech: 'Protocol Buffers', range: 'proto3', note: 'Unknown fields are preserved when parsing binary messages since protobuf 3.5.' }],
    references: [
      { title: 'Protocol Buffers documentation: Language Guide (proto 3), Updating a Message Type', url: 'https://protobuf.dev/programming-guides/proto3/', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 4, Encoding and Evolution' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'networking-api-003',
    tags: ['rest', 'grpc', 'graphql', 'api-styles', 'trade-offs', 'api-gateway'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'Choosing between REST, gRPC and GraphQL for three kinds of consumer',
    prompt:
      'You lead API design for a commerce platform with three groups of consumers:\n\n1. **External partners** who place and track orders from their own backends, built by many different teams in many languages.\n2. About forty **internal services** that call each other at high volume with tight latency budgets.\n3. The company\'s own **mobile and web apps**, whose screens combine data from many domains and change every sprint.\n\nWhich API style would you choose for each group and why? What would make you change your mind?',
    rubric: [
      { id: 'criteria', text: 'States selection criteria before choosing: who the consumers are, how they are coupled to you, payload and latency needs, tooling, evolution and operability', weight: 2, level: 'must' },
      { id: 'partners-rest', text: 'Chooses resource-oriented HTTP/JSON for partners and justifies it: universal tooling, no code generation needed, HTTP caching and status semantics, easy to debug, stable contract described with OpenAPI', weight: 3, level: 'must' },
      { id: 'internal-grpc', text: 'Chooses gRPC (or justifies an alternative) for internal calls: compact binary encoding, HTTP/2 multiplexing, generated typed clients, deadlines, streaming', weight: 3, level: 'must' },
      { id: 'apps-graphql', text: 'Discusses GraphQL or a backend-for-frontend for the apps: client-shaped responses, fewer round trips, faster iteration for UI teams', weight: 2, level: 'must' },
      { id: 'costs', text: 'Names real costs of each: REST over- and under-fetching, gRPC browser and debugging limits and schema distribution, GraphQL query cost control, caching and N+1 resolvers', weight: 3, level: 'senior' },
      { id: 'not-exclusive', text: 'Explains that the styles coexist behind a gateway or BFF and that the domain services need not expose three protocols each', weight: 2, level: 'senior' },
      { id: 'evolution', text: 'Addresses contract evolution per style: additive changes and deprecation, Protobuf field numbering, GraphQL field deprecation instead of versions', weight: 2, level: 'senior' },
      { id: 'change-mind', text: 'Gives concrete conditions that would change the choice, such as a small team that cannot run three stacks, partners needing streaming, or apps with simple screens', weight: 2, level: 'staff' },
      { id: 'org', text: 'Considers ownership and operations: who owns the GraphQL schema or BFF, observability and rate limiting per style, team skills, total cost of running each', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Declares one style the best for everything without reference to the consumers',
      'Justifies gRPC only with "it is faster" or GraphQL only with "it is modern"',
      'Exposes internal gRPC or an unrestricted GraphQL endpoint directly to external partners without discussing the consequences',
      'Ignores operational costs such as query cost limits, caching or load balancing of long-lived connections',
    ],
    explanation:
      'The styles optimise for different relationships between client and server.\n\n**External partners: HTTP/JSON resources (REST).** Partners are many, loosely coupled and outside your release process. They need something every language and tool handles without a build step: plain HTTP, JSON, standard status codes, an OpenAPI description, curl-able requests. HTTP semantics give caching, conditional requests and idempotency rules for free. The contract must be stable for years, so evolve it additively. The cost is that responses are shaped by the server: some calls return too much, and some screens need several calls. Partners running backend integrations tolerate that well.\n\n**Internal services: gRPC.** Both ends are yours, are built from the same schema repository, and call each other millions of times. Protobuf gives compact messages and generated, typed clients in each language; HTTP/2 gives multiplexing on few connections; deadlines and cancellation propagate through call chains; streaming is built in. The costs: binary payloads are harder to inspect, browsers cannot call gRPC directly, schema distribution has to be organised, and long-lived HTTP/2 connections need request-level (layer 7) load balancing.\n\n**Own apps: GraphQL or a backend-for-frontend.** UI teams need differently shaped data on every screen and change it every sprint. With GraphQL the client states what it needs, and one round trip can replace five, which matters on mobile networks. The costs are on the server: a single endpoint that accepts arbitrary queries needs depth and cost limits, per-field authorisation, batching of resolvers to avoid N+1 calls, and its own caching approach because HTTP caching by URL no longer applies. A REST backend-for-frontend per app is the simpler alternative when the number of screens is small.\n\n**They coexist.** A typical layout: domain services speak gRPC to each other; a gateway exposes a curated REST API to partners; a GraphQL layer or BFFs, owned together with the app teams, compose domain services for the apps.\n\n**What would change the choice:** a small organisation that cannot operate three stacks (start with REST everywhere); partners that need high-volume streaming (offer gRPC or webhooks to those partners); apps with simple, stable screens (skip GraphQL); a polyglot estate without good gRPC support.',
    productionImplications:
      'Each style moves operational effort to a different place. REST needs discipline in contracts and pagination, and it is the easiest to cache, rate limit and observe per endpoint. gRPC needs layer 7 load balancing, deadline propagation, and a schema registry or repository with breaking-change checks. GraphQL needs query cost analysis, persisted queries for public clients, per-resolver tracing (one HTTP 200 can hide partial errors) and clear ownership of the schema, otherwise it becomes a shared bottleneck. Multiply that by on-call knowledge: every additional style is another set of failure modes the team must be able to debug at night.',
    misconceptions: [
      {
        claim: 'gRPC is simply the faster replacement for REST.',
        correction: 'It is more efficient on the wire and has stronger typing, but it gives up universal reach, human-readable payloads and standard HTTP caching. For third-party integrations those usually matter more.',
      },
      {
        claim: 'GraphQL removes the need for backend work when the UI changes.',
        correction: 'It moves the work: someone has to own the schema, resolvers, authorisation per field and performance of arbitrary queries.',
      },
      {
        claim: 'A platform should standardise on one API style.',
        correction: 'Standardise per kind of consumer. Forcing one style on partners, internal services and apps makes it a poor fit for at least one of them.',
      },
    ],
    modelAnswer:
      'I would choose per consumer, because the relationship is different in each case.\n\nPartners get a resource-oriented HTTP and JSON API described with OpenAPI. They are many teams in many languages outside our release cycle, so reach, debuggability and a stable contract matter more than efficiency. They get standard HTTP semantics: status codes, caching, idempotency. I would evolve it additively and deprecate with dates.\n\nInternal services use gRPC. We control both ends, call volume is high and latency budgets are tight, so compact Protobuf, HTTP/2 multiplexing, generated clients, deadlines and streaming pay off. I accept the costs: we need layer seven load balancing for the long-lived connections, schema management with breaking-change checks, and tooling to inspect binary traffic.\n\nFor our own apps I would put a GraphQL layer, or a backend-for-frontend, in front of the domain services, owned jointly with the app teams. Screens aggregate many domains and change constantly, and letting the client ask for exactly what it needs in one round trip is worth a lot on mobile. In return I have to limit query depth and cost, batch resolvers to avoid N plus one calls, authorise per field, and handle caching differently.\n\nThese coexist: gRPC inside, a gateway exposing REST to partners, GraphQL or BFFs for the apps.\n\nI would change my mind if the team were small, in which case REST everywhere is cheaper to run; if a partner needed streaming or very high volume, where I would offer gRPC or webhooks to that partner; or if the apps turned out to have a handful of stable screens, where a simple BFF beats introducing GraphQL.',
    followUps: [
      {
        prompt: 'The mobile team wants a public GraphQL endpoint. Which operational risks does that add compared with REST, and how do you control them?',
        difficulty: 'advanced',
        keyPoints: [
          'Arbitrary queries: deep or wide queries can be very expensive; enforce depth and cost limits and timeouts, or allow only persisted queries',
          'N+1 resolver calls: batch and cache per request with a data loader pattern',
          'Rate limiting per request is meaningless when one request can cost 1 or 10,000 units; limit by computed cost',
          'Caching: POST to a single URL defeats HTTP and CDN caching; use persisted queries over GET or application-level caching',
          'Errors arrive inside a 200 response, so monitoring must inspect the errors field; authorisation must be enforced per field',
        ],
        modelAnswer:
          'The main difference is that the client decides how expensive a request is. With REST I know the cost of each endpoint; with GraphQL a single query can fan out into thousands of resolver calls. So I would allow only persisted queries from our own apps, or at least enforce depth and cost limits and a deadline, and rate limit by computed cost instead of request count. On the server I would batch resolver calls with data loaders to avoid N plus one behaviour. Caching changes too: everything is a POST to one URL, so CDN caching needs persisted queries sent as GET, or caching moves into the resolvers. Monitoring has to change because a response with status 200 can contain errors, so I track errors and latency per field and per operation. And authorisation has to be enforced in the resolvers for every field, because there is no longer one endpoint per permission.',
      },
      {
        prompt: 'Internal gRPC calls go through a layer 4 load balancer, and one of five server pods receives most of the traffic. Why, and what are the options?',
        difficulty: 'expert',
        keyPoints: [
          'gRPC keeps one long-lived HTTP/2 connection and multiplexes all calls on it',
          'A layer 4 balancer distributes connections, not requests, so each client sticks to one backend; a few busy clients create the skew, and new pods get nothing',
          'Options: a layer 7 proxy or service mesh that balances per request; client-side load balancing with name resolution that returns all backends (for example a headless service) and a round-robin policy',
          'Mitigation: a maximum connection age on the server so clients reconnect and redistribute periodically',
          'Check that scale-out actually takes load, since autoscaling is ineffective while connections stay pinned',
        ],
        modelAnswer:
          'gRPC opens one HTTP/2 connection per client and server pair and keeps it for a long time, sending every call over it as a stream. A layer four load balancer only makes a decision when a connection is opened, so it balances connections, not requests. With a handful of client instances, each one is pinned to whichever pod it first connected to, and a busy client makes its pod hot. New pods added by autoscaling receive nothing until someone reconnects. The proper fixes balance per request: a layer seven proxy or a service mesh sidecar that understands HTTP/2, or client-side load balancing, where the client resolves all pod addresses, for instance through a headless service, opens a connection to each and round-robins calls. As a mitigation I can set a maximum connection age on the servers so connections are recycled every few minutes, which redistributes load gradually, but it is cruder than per-request balancing.',
      },
    ],
    prerequisites: ['HTTP semantics', 'Protobuf basics', 'Client-server coupling'],
    versions: [{ tech: 'gRPC', range: '1.x over HTTP/2', note: 'Browser clients need gRPC-Web or a transcoding proxy.' }],
    references: [
      { title: 'gRPC documentation: Core concepts, architecture and lifecycle', url: 'https://grpc.io/docs/what-is-grpc/core-concepts/', kind: 'official' },
      { title: 'GraphQL documentation: Learn', url: 'https://graphql.org/learn/', kind: 'official' },
      { title: 'RFC 9110: HTTP Semantics', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec' },
      { title: 'Building Microservices, 2nd edition (Newman)', kind: 'book', locator: 'Chapter 5, Implementing Microservice Communication' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'networking-api-004',
    tags: ['grpc', 'streaming', 'webhooks', 'api-styles', 'communication-patterns'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing an interaction pattern for five integration needs',
    prompt:
      'A logistics platform uses gRPC internally and HTTP for external partners. Match each need with the interaction pattern that fits it best. Two patterns are not used.',
    left: [
      { id: 'lookup', text: 'Fetch one shipment\'s current status by id; the caller waits for the answer.' },
      { id: 'live-feed', text: 'A dispatcher\'s console subscribes once and then receives vehicle position updates for its region until it closes the subscription.' },
      { id: 'upload', text: 'A handheld scanner sends thousands of scan events collected offline in one call and receives a single summary when it has finished.' },
      { id: 'conversation', text: 'A driver app and the routing service exchange messages in both directions at any time during a shift: new stops, acknowledgements, location reports.' },
      { id: 'partner-notify', text: 'Tell an external retailer\'s backend when a parcel is delivered, without the retailer polling or holding a connection open to the platform.' },
    ],
    right: [
      { id: 'unary', text: 'gRPC unary RPC' },
      { id: 'server-streaming', text: 'gRPC server-streaming RPC' },
      { id: 'client-streaming', text: 'gRPC client-streaming RPC' },
      { id: 'bidi', text: 'gRPC bidirectional-streaming RPC' },
      { id: 'webhook', text: 'Webhook: an HTTP request from the platform to an endpoint the partner registered' },
      { id: 'polling', text: 'Client polling a REST endpoint every 30 seconds' },
      { id: 'batch-file', text: 'A nightly file export to object storage' },
    ],
    pairs: {
      lookup: 'unary',
      'live-feed': 'server-streaming',
      upload: 'client-streaming',
      conversation: 'bidi',
      'partner-notify': 'webhook',
    },
    explanation:
      'gRPC defines four kinds of RPC, distinguished by which side sends a stream of messages:\n\n- **Unary**: one request, one response. The default for lookups and commands.\n- **Server streaming**: one request, then a stream of responses until the server finishes or the client cancels. Fits subscriptions and live feeds.\n- **Client streaming**: a stream of requests, then one response. Fits uploads and batched ingestion where only a final summary matters.\n- **Bidirectional streaming**: both sides send independent streams over the same call, in any order. Fits conversational protocols such as a driver app and a routing service.\n\nFor an external partner who should not poll or keep a connection open, the platform calls the partner instead: a **webhook**. It inverts the direction of the request and makes the platform responsible for delivery, retries and signing.\n\nPolling every 30 seconds wastes requests and adds up to 30 seconds of delay, which the partner requirement explicitly rules out; a nightly file is far too slow for delivery notifications.',
    productionImplications:
      'Streaming RPCs hold long-lived HTTP/2 streams, which affects load balancing, deployments (servers must drain streams gracefully) and timeouts: deadlines for streams should reflect their expected lifetime, and clients need reconnection with resumption for feeds. Bidirectional streams require flow control and backpressure on both sides. Webhooks move the reliability burden to the sender: queues, retries with backoff, idempotency for receivers, signatures, and monitoring of failing endpoints.',
    misconceptions: [
      {
        claim: 'gRPC is just request-response like REST, only faster.',
        correction:
          'Unary calls are, but gRPC also has server, client and bidirectional streaming over HTTP/2, which REST over HTTP/1.1 does not offer directly.',
      },
      {
        claim: 'Polling is the only way to tell an external system about events without a persistent connection.',
        correction: 'A webhook lets the event source call the consumer, removing polling delay and wasted requests at the cost of delivery responsibilities.',
      },
    ],
    modelAnswer:
      'The status lookup is a plain unary call. The dispatcher feed is server streaming: one subscription request, then updates until it cancels. The scanner upload is client streaming: many messages in, one summary out. The driver conversation is bidirectional streaming because both sides send whenever they want. And the external retailer gets a webhook, so we call them when a parcel is delivered and they neither poll nor hold a connection.',
    followUps: [
      {
        prompt: 'The dispatcher console\'s stream breaks during a deployment. How do you avoid losing position updates?',
        difficulty: 'intermediate',
        keyPoints: [
          'Give each update a sequence number or timestamp, and let the client resume from the last one it processed',
          'Keep a short buffer or log on the server side to replay from',
          'Clients reconnect with backoff and jitter; servers drain streams gracefully before shutting down',
          'For position data, sending the latest state on reconnect may be enough instead of a full replay',
        ],
      },
    ],
    prerequisites: ['Request-response versus streaming', 'HTTP/2 basics'],
    versions: [],
    references: [
      { title: 'gRPC documentation: Core concepts, architecture and lifecycle', url: 'https://grpc.io/docs/what-is-grpc/core-concepts/', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-api-005',
    tags: ['server-sent-events', 'streaming', 'reconnection', 'browsers'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'A price stream with Server-Sent Events that survives reconnects',
    prompt:
      'A web shop streams price changes to browsers with Server-Sent Events (`EventSource`). After a dropped connection, the browser should reconnect after 5 seconds and the server should resume from the last event the browser received. Complete the wire exchange below according to the HTML standard.',
    template: {
      language: 'plaintext',
      code: `GET /prices/stream HTTP/1.1
Accept: text/event-stream

HTTP/1.1 200 OK
Content-Type: {{ctype}}
Cache-Control: no-cache

{{retry}}: 5000

{{id}}: 1042
event: price
data: {"sku":"A-17","price":"19.90"}

# ... the connection drops; the browser reconnects and sends:

GET /prices/stream HTTP/1.1
Accept: text/event-stream
{{resume}}: 1042`,
    },
    blanks: [
      {
        id: 'ctype',
        options: [
          { id: 'event-stream', text: '`text/event-stream`', rationale: 'Correct. This is the media type of an SSE stream; `EventSource` rejects responses with another type.' },
          { id: 'ndjson', text: '`application/x-ndjson`', rationale: 'Wrong. Newline-delimited JSON is a different streaming format that `EventSource` does not understand.' },
          { id: 'json', text: '`application/json`', rationale: 'Wrong. A JSON document is not an event stream, and `EventSource` fails the connection.' },
          { id: 'mixed-replace', text: '`multipart/x-mixed-replace`', rationale: 'Wrong. That is an older server-push technique for replacing content such as images, not SSE.' },
        ],
        answer: 'event-stream',
      },
      {
        id: 'retry',
        options: [
          { id: 'retry', text: '`retry`', rationale: 'Correct. A `retry` field with only digits sets the reconnection time in milliseconds.' },
          { id: 'reconnect', text: '`reconnect`', rationale: 'Wrong. Unknown field names are ignored, so the browser would keep its default reconnection time.' },
          { id: 'timeout', text: '`timeout`', rationale: 'Wrong. Not a field of the format; it would be ignored.' },
        ],
        answer: 'retry',
      },
      {
        id: 'id',
        options: [
          { id: 'id', text: '`id`', rationale: 'Correct. The `id` field sets the last event ID, which the browser remembers and sends back when it reconnects.' },
          { id: 'event', text: '`event`', rationale: 'Wrong. `event` sets the event type (here `price`), which selects the listener; it has no role in resumption.' },
          { id: 'seq', text: '`seq`', rationale: 'Wrong. Not a field of the format; it would be ignored and the browser would have no ID to send back.' },
        ],
        answer: 'id',
      },
      {
        id: 'resume',
        options: [
          { id: 'last-event-id', text: '`Last-Event-ID`', rationale: 'Correct. On reconnection the browser sends the last event ID it saw in this request header, so the server can replay from there.' },
          { id: 'if-none-match', text: '`If-None-Match`', rationale: 'Wrong. That is a cache validation header carrying entity tags, unrelated to event streams.' },
          { id: 'range', text: '`Range`', rationale: 'Wrong. Range requests address byte ranges of a representation, not positions in an event stream.' },
          { id: 'ws-key', text: '`Sec-WebSocket-Key`', rationale: 'Wrong. That belongs to the WebSocket opening handshake.' },
        ],
        answer: 'last-event-id',
      },
    ],
    explanation:
      'Server-Sent Events is a simple, one-directional streaming format over an ordinary HTTP response with the media type `text/event-stream`. The body is a sequence of events, each made of `field: value` lines and ended by a **blank line**:\n\n- `data`: the payload; several `data` lines are joined with newlines.\n- `event`: the event type, which selects the listener in the browser (`addEventListener("price", ...)`).\n- `id`: sets the *last event ID*.\n- `retry`: the reconnection delay in milliseconds.\n\nThe browser\'s `EventSource` reconnects automatically when the connection drops, waits the reconnection time, and sends the remembered ID in the `Last-Event-ID` request header. The server uses it to replay events after that ID, which is what makes the stream resumable. Fields with unknown names are ignored, which is why the misspelled alternatives silently do nothing instead of failing.',
    productionImplications:
      'Resumption works only if the server can find events after a given ID, so IDs should be positions in a log or a sequence, kept for at least the expected reconnection window. Proxies and load balancers must not buffer the response (disable buffering for this path) and their idle timeouts must be longer than the interval between events, or the server should send periodic comment lines (`: keep-alive`) as heartbeats. Over HTTP/1.1, browsers limit concurrent connections per host, which makes many open SSE tabs a problem; HTTP/2 multiplexes them. For two-way communication, use WebSockets instead.',
    misconceptions: [
      {
        claim: 'Server-Sent Events need a special protocol and server, like WebSockets.',
        correction: 'SSE is a plain HTTP response with a streaming body in a simple text format, so it works through ordinary HTTP infrastructure that does not buffer.',
      },
      {
        claim: 'After a reconnect, SSE automatically delivers the events that were missed.',
        correction: 'The browser only sends Last-Event-ID. Replaying missed events is the server\'s job and requires it to retain them.',
      },
    ],
    modelAnswer:
      'The response has to be text/event-stream, otherwise EventSource refuses it. A retry field sets the reconnection delay in milliseconds, so retry 5000. Each event carries an id field, which the browser remembers, and when it reconnects it sends that value in the Last-Event-ID header, so the server can replay from event 1042 onwards. The resumption only works if the server keeps recent events addressable by ID, and proxies must not buffer the stream.',
    followUps: [
      {
        prompt: 'The stream goes through a load balancer with a 60-second idle timeout, and prices sometimes do not change for minutes. What happens and what do you do?',
        difficulty: 'intermediate',
        keyPoints: [
          'The balancer closes the idle connection, the browser reconnects after the retry delay, and events in between depend on replay',
          'Send a comment line such as ": keep-alive" every 15 to 30 seconds as a heartbeat',
          'Or raise the idle timeout for this route, and make sure proxies do not buffer',
        ],
      },
      {
        prompt: 'When would you choose WebSockets over SSE for this shop?',
        difficulty: 'advanced',
        keyPoints: [
          'When the browser must also send frequent messages on the same channel, such as bids or chat',
          'When binary messages are needed',
          'SSE has automatic reconnection and resumption built in and works over plain HTTP; WebSockets need their own reconnection, heartbeat and resume logic',
          'Both need sticky or long-lived connection handling at load balancers and graceful draining on deploys',
        ],
      },
    ],
    prerequisites: ['HTTP response streaming', 'Browser APIs'],
    versions: [{ tech: 'HTML Standard', range: 'WHATWG living standard', note: 'Server-sent events and EventSource are defined in section 9.2.' }],
    references: [
      { title: 'HTML Standard: Server-sent events', url: 'https://html.spec.whatwg.org/multipage/server-sent-events.html', kind: 'spec', locator: 'Section 9.2' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-api-006',
    tags: ['graphql', 'n-plus-one', 'dataloader', 'batching', 'performance'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Five hundred SQL queries behind one GraphQL request',
    prompt:
      'A GraphQL API resolves each field with its own resolver: `orders` runs one SQL query, `customer` loads the customer of one order by id, `items` loads the items of one order, and `product` loads the product of one item by id. For the query below, the database log shows **501 queries** for a single request (each order has 8 items).\n\nClients compose different queries over the same schema. Which change fixes the problem for **any** query shape?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'plaintext',
        title: 'Client query',
        code: `query RecentOrders {
  orders(first: 50) {
    id
    customer { name }
    items {
      quantity
      product { name }
    }
  }
}`,
      },
      {
        id: 'db-log',
        kind: 'table',
        title: 'Database queries for one request, grouped',
        columns: ['Statement pattern', 'Count'],
        rows: [
          ['SELECT ... FROM orders ORDER BY created_at DESC LIMIT 50', 1],
          ['SELECT ... FROM customers WHERE id = $1', 50],
          ['SELECT ... FROM order_items WHERE order_id = $1', 50],
          ['SELECT ... FROM products WHERE id = $1', 400],
        ],
      },
    ],
    options: [
      {
        id: 'dataloader',
        text: 'Give each resolver a per-request batch loader that collects the ids requested at one level of execution, loads them in one `WHERE id IN (...)` query and caches them for the rest of the request.',
        rationale:
          'Correct. This is the DataLoader pattern. Resolvers still ask for one object each, but the loader defers and batches those calls, so the request needs about four queries regardless of how the client nests fields. The per-request cache also removes duplicate loads of the same customer or product.',
      },
      {
        id: 'join',
        text: 'Rewrite the `orders` resolver to fetch orders, customers, items and products in one SQL query with joins, and have the nested resolvers read from that result.',
        rationale:
          'Wrong for this requirement. It fixes this query, but the resolver now fetches everything whether the client asks for it or not, and other query shapes, such as items without products, or customers reached from another root field, keep their N+1 behaviour.',
      },
      {
        id: 'redis',
        text: 'Cache customers and products in a shared Redis cache with a 10-minute expiry, so that repeated lookups do not hit the database.',
        rationale:
          'Wrong. Cache hits still cost one network round trip each, so the request still makes hundreds of sequential calls, cache misses keep the N+1 pattern, and the data may now be up to 10 minutes stale.',
      },
      {
        id: 'depth',
        text: 'Limit query depth to 3 and the page size to 20, so that a single request cannot trigger so many queries.',
        rationale:
          'Wrong. Depth and size limits protect against abusive queries, and they are worth having, but they only shrink N; each loaded object still costs its own query.',
      },
    ],
    answer: 'dataloader',
    explanation:
      'GraphQL executes a query field by field, and each resolver knows only its own parent object. Written naively, that is the classic **N+1 problem**: 1 query for the orders, then one per order for its customer (50) and its items (50), then one per item for its product (400), 501 in total.\n\nThe fix that preserves GraphQL\'s flexibility is **batching at the data-access layer**. A batch loader exposes `load(id)` to resolvers but does not query immediately. It collects all ids requested while the current level of the query executes, then issues one query such as `SELECT ... FROM products WHERE id IN (...)` and distributes the results. With one loader per entity type and per request, this query needs 4 database queries: orders, customers, items by order ids, products. The per-request cache also ensures each customer or product is loaded once even if it appears many times.\n\nLoaders must be created per request, both so that caching does not leak data between users and so that the cache does not serve stale data across requests.',
    productionImplications:
      'Measure queries per GraphQL operation and alert on outliers: N+1 regressions arrive silently whenever someone adds a field resolver. Batch loaders change query shapes to `IN` lists, so index the lookup columns and cap batch sizes. In Java, GraphQL frameworks such as Spring for GraphQL provide batch loading through `@BatchMapping` and the java-dataloader library; in Python, Strawberry and Graphene support DataLoader-style loaders. Combine batching with query complexity limits, which defend against expensive queries that batching alone cannot make cheap.',
    misconceptions: [
      {
        claim: 'GraphQL avoids over-fetching, so it is automatically efficient on the server.',
        correction:
          'It avoids over-fetching on the wire. On the server, naive resolvers produce N+1 query patterns unless data loading is batched.',
      },
      {
        claim: 'A shared cache solves N+1.',
        correction:
          'It reduces database load for hits, but each lookup is still a separate round trip, and misses keep the pattern. Batching reduces the number of round trips itself.',
      },
    ],
    modelAnswer:
      'This is the N+1 pattern: one query for the orders, then one per order for customers and items, and one per item for products, five hundred and one in total. Because clients compose arbitrary queries, I would not hand-write joins per query. I would give each entity a per-request batch loader in the DataLoader style: resolvers ask for one id, the loader collects all ids requested at that level and loads them with one IN query, and caches them for the request. That makes this request four queries and keeps working for any shape. I would add query complexity limits separately, as protection, not as the fix.',
    followUps: [
      {
        prompt: 'Why must batch loaders be created per request rather than shared across the application?',
        difficulty: 'advanced',
        keyPoints: [
          'The loader caches results; a shared cache would serve data across users, bypassing authorization checks made per request',
          'It would also serve stale data indefinitely, because the cache has no expiry or invalidation',
          'Batching windows are tied to the execution of one request',
        ],
      },
      {
        prompt: 'Even with batching, a client can request 1,000 orders with 50 items each and every product. How do you protect the API?',
        difficulty: 'advanced',
        keyPoints: [
          'Cost analysis before execution: assign costs to fields and lists, reject queries above a budget',
          'Enforce maximum page sizes and depth',
          'Rate limit by computed cost rather than by request count',
          'For public APIs, consider persisted queries so only known operations run',
        ],
      },
    ],
    prerequisites: ['GraphQL resolvers', 'SQL IN queries'],
    versions: [],
    references: [
      { title: 'GraphQL documentation: Performance (the N+1 problem and DataLoader)', url: 'https://graphql.org/learn/performance/', kind: 'official' },
      { title: 'GraphQL DataLoader reference implementation', url: 'https://github.com/graphql/dataloader', kind: 'official' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-api-007',
    tags: ['webhooks', 'delivery-guarantees', 'hmac', 'ssrf', 'retries', 'api-design'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Designing outbound webhooks for a payments platform',
    prompt:
      'Your payments platform must notify merchants\' backends about events such as `payment.succeeded`, `payment.refunded` and `dispute.opened`. Merchants register an HTTPS URL. Volumes reach 3,000 events per second at peak, and some merchant endpoints are slow, flaky or down for hours.\n\nDesign the webhook system: the delivery guarantees you offer, the payload and security model, retries and failure handling, how merchants consume events correctly, and how you operate it.',
    rubric: [
      { id: 'at-least-once', text: 'States the guarantee honestly: at-least-once delivery, no ordering guarantee, so merchants must deduplicate by event id and tolerate reordering', weight: 3, level: 'must' },
      { id: 'decouple', text: 'Decouples delivery from the business transaction: events are recorded with the state change (for example via an outbox) and delivered asynchronously by workers', weight: 3, level: 'must' },
      { id: 'retries', text: 'Retries failed deliveries with exponential backoff and jitter over a long window (hours to days), treats only 2xx as success, and applies a bounded timeout per attempt', weight: 2, level: 'must' },
      { id: 'signing', text: 'Signs each delivery with HMAC over the event id, timestamp and raw body using a per-merchant secret, includes the timestamp to limit replays, and supports secret rotation', weight: 3, level: 'must' },
      { id: 'isolation', text: 'Isolates merchants from each other: per-merchant queues or concurrency limits so one slow endpoint cannot delay others, and disables or pauses endpoints that fail persistently, with notification', weight: 2, level: 'senior' },
      { id: 'ssrf', text: 'Prevents server-side request forgery: validates registered URLs, resolves and blocks private and metadata addresses at connection time, and sends from egress-controlled infrastructure', weight: 2, level: 'senior' },
      { id: 'payload', text: 'Chooses a payload model, such as thin events that merchants follow up with an API call versus full snapshots, and versions the event schema', weight: 2, level: 'senior' },
      { id: 'recovery', text: 'Gives merchants recovery tools: an events API to list and replay past events, manual redelivery, and delivery logs', weight: 2, level: 'senior' },
      { id: 'operate', text: 'Operates it with metrics per merchant (success rate, latency, backlog age), capacity for backlog drain after outages, and clear documentation of semantics', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Promises exactly-once or in-order delivery',
      'Sends the webhook synchronously inside the payment transaction',
      'Retries forever at a fixed interval, or never retries',
      'Authenticates deliveries only by a secret in the URL, or not at all',
      'Lets any registered URL be called without SSRF protection',
      'Uses one shared queue where a slow merchant blocks the others',
    ],
    explanation:
      '**Guarantee.** Over an unreliable network, a sender cannot know whether a timed-out delivery was processed, so the only honest offer is **at-least-once**: every event is delivered until acknowledged with a 2xx, and duplicates are possible. Ordering across retries cannot be guaranteed either. Each event therefore carries a unique `id`, a `type`, a creation timestamp and the object version, and the documentation tells merchants to deduplicate by id and to use the version or timestamp, not arrival order.\n\n**Producing events.** Events are written in the same database transaction as the state change (a transactional outbox), then published to a queue. Delivery never runs inside the payment transaction, so a slow merchant cannot slow payments.\n\n**Delivery.** Workers POST the event with a bounded timeout (the Standard Webhooks specification suggests roughly 15 to 30 seconds), treat 2xx as success and anything else, including timeouts and redirects, as failure. Failures are retried with exponential backoff and jitter over a long window of several days (the specification says multiple days; three is a common choice, not a standard). Per-merchant queues or concurrency limits keep one slow endpoint from delaying everyone; endpoints that keep failing are paused after a threshold, and the merchant is notified.\n\n**Security.** Each delivery is signed with HMAC-SHA256 using a per-merchant secret over the event id, timestamp and raw body, sent in headers. Merchants verify with a constant-time comparison and reject old timestamps to limit replay. Secrets can be rotated with an overlap during which both are valid. Because the platform makes requests to URLs chosen by others, it must block **SSRF**: allow only HTTPS, resolve the host at connection time and refuse private, loopback, link-local and metadata addresses, and send from isolated egress.\n\n**Payload.** Thin events (type and id, merchant fetches the current object through the API) avoid stale data and leaking data to a wrong URL; full snapshots save a round trip. Version the event schema like any API.\n\n**Recovery and operations.** An events API to list and replay events lets merchants recover from their own outages and serves as reconciliation. Track per merchant: success rate, latency, backlog size and age of the oldest undelivered event; size workers so a backlog after a large merchant outage drains without starving others.',
    productionImplications:
      'Webhooks fail in ways that look like the platform\'s fault: a merchant\'s outage creates a backlog of millions of events, a merchant who processes duplicates double-ships orders, a merchant whose endpoint answers 200 before processing loses events when it crashes. Clear documentation of semantics, sample verification code, a test mode and delivery logs reduce support load more than any infrastructure. Treat the webhook URL as an untrusted input for security reviews, and keep delivery workers away from internal networks.',
    misconceptions: [
      {
        claim: 'A webhook system can deliver each event exactly once if it retries carefully.',
        correction:
          'The sender cannot distinguish a lost request from a lost response, so retries can duplicate. Exactly-once effects require deduplication by the receiver using the event id.',
      },
      {
        claim: 'HTTPS makes webhook signatures unnecessary.',
        correction:
          'TLS authenticates the merchant\'s server to the platform, not the platform to the merchant. Without a signature anyone who learns the URL can post fake events.',
      },
    ],
    modelAnswer:
      'I would promise at-least-once delivery without ordering, and say so clearly: every event has a unique id, a type, a timestamp and the object version, and merchants deduplicate by id and order by version.\n\nEvents are written in the same transaction as the payment change, through an outbox, and delivered asynchronously, so merchants can never slow payments. Delivery workers post with a short timeout, count only 2xx as success, and retry with exponential backoff and jitter for several days. Each merchant gets its own queue or concurrency limit, so one slow endpoint does not delay the others, and endpoints that fail for long are paused and the merchant is told.\n\nEvery request is signed with HMAC-SHA256 over the event id, timestamp and raw body using a per-merchant secret, with rotation support, and merchants reject stale timestamps. Because we call URLs that others choose, I would block SSRF: HTTPS only, resolve at connect time, refuse private and metadata addresses, and send from isolated egress.\n\nI lean towards thin events that tell the merchant what changed and let them fetch the current state, which avoids stale snapshots. And I would give merchants an events API and redelivery tools, because merchants have outages too, and monitor success rate and backlog age per merchant.',
    followUps: [
      {
        prompt: 'A large merchant\'s endpoint is down for six hours. When it returns, two million events are queued for it. What happens, and how should delivery resume?',
        difficulty: 'expert',
        keyPoints: [
          'A burst of two million requests can knock the recovering endpoint over again',
          'Resume at a ramped, per-merchant rate limit, possibly adapting to the endpoint\'s latency and errors',
          'Other merchants must not be affected: per-merchant queues and capacity reserved for current traffic',
          'Expired events past the retry window are available through the events API for reconciliation',
          'Consider collapsing superseded events for the same object if semantics allow',
        ],
        modelAnswer:
          'If we simply drain the backlog as fast as we can, we will take the merchant down again, so recovery has to be paced. Their queue resumes at a ramped rate, and I would adapt it to their response times and errors. Because each merchant has its own queue and limits, other merchants keep getting current events at normal latency. Events that passed the retry window are not lost: they are in the events API, and the merchant can reconcile from there. If the merchant uses thin events, older updates for the same payment add little, and they could fetch the current state instead of processing every intermediate event.',
      },
      {
        prompt: 'A merchant reports that a payment.refunded event arrived before the payment.succeeded event for the same payment. Whose bug is it, and how should both sides handle it?',
        difficulty: 'expert',
        keyPoints: [
          'Not a bug in at-least-once delivery without ordering: retries and parallel workers reorder events',
          'The platform includes an object version or sequence, and the event creation time',
          'The merchant applies an event only if it is newer than what it has, or fetches the current object state from the API',
          'The platform may offer per-object ordering by routing an object\'s events through one partition, at the cost of head-of-line blocking',
        ],
        modelAnswer:
          'It is expected behaviour, not a bug, as long as we documented that ordering is not guaranteed: the first delivery of the succeeded event probably failed and was retried after the refund went through. Each event carries the payment\'s version, so the merchant should apply an event only if its version is newer than what they hold, or, simplest, treat the event as a signal and fetch the current payment from our API. We could offer per-payment ordering by routing a payment\'s events through one partition, but then one failing delivery blocks the following events for that payment, so I would only do it if merchants really need it.',
      },
    ],
    prerequisites: ['At-least-once delivery', 'Transactional outbox', 'HMAC message authentication'],
    versions: [],
    references: [
      { title: 'RFC 2104: HMAC, Keyed-Hashing for Message Authentication', url: 'https://www.rfc-editor.org/rfc/rfc2104', kind: 'spec', locator: 'Section 1, Introduction' },
      { title: 'OWASP Cheat Sheet Series: Server-Side Request Forgery Prevention', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html', kind: 'official', locator: 'Case 1 and Case 2; DNS rebinding' },
      { title: 'Standard Webhooks specification', url: 'https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md', kind: 'spec', locator: 'Specification: Verifying webhook authenticity; Operational considerations' },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'rubric', 'explanation'], limitations: 'Signing, retry and SSRF claims were read against the Standard Webhooks spec and OWASP. At-least-once reasoning and design trade-offs are judgement, read for balance only.', fingerprint: '95c8d2db14d6a584' },
  },
  {
    id: 'networking-api-008',
    tags: ['json', 'serialization', 'numbers', 'duplicate-keys', 'null', 'python'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'What a JSON round trip does to numbers, duplicate names and NaN',
    prompt:
      'An order service written in Python 3.11 reads a JSON document that a partner sent and writes a JSON response with the standard `json` module. The partner is a JavaScript service. What does the program print, and which of the three lines would a **strict JSON parser or a JavaScript client** have trouble with?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'orders_json.py',
        code: code`
          import json

          doc = json.loads('{"orderId": 9007199254740993, "price": 19.90, "note": null, "note": "gift"}')
          print(doc["orderId"], doc["price"], doc["note"])
          print(float(doc["orderId"]))
          print(json.dumps({"qty": 1, "ok": True, "gift": None, "total": float("nan")}))
        `,
        expectedOutput:
          '9007199254740993 19.9 gift\n9007199254740992.0\n{"qty": 1, "ok": true, "gift": null, "total": NaN}\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: 'Output: `9007199254740993 19.9 gift`, then `9007199254740992.0`, then `{"qty": 1, "ok": true, "gift": null, "total": NaN}`. Trouble: the last line is not valid JSON because of `NaN`, and a JavaScript client reads the id `9007199254740993` as `9007199254740992`.',
        rationale:
          'Correct. Python integers have no fixed size, so the id survives; the duplicate name `note` is accepted and the last value wins; `json.dumps` writes `NaN` by default, which RFC 8259 does not allow. JavaScript parses every number as a 64-bit float, which cannot represent `9007199254740993`.',
      },
      {
        id: 'error-duplicate',
        text: 'A `json.JSONDecodeError` is raised on the first line because the object has the name `note` twice, so nothing is printed.',
        rationale:
          'RFC 8259 only says that names SHOULD be unique and that behaviour with duplicates is unpredictable. Python\'s parser accepts them and keeps the last value, and many other parsers do the same, so a duplicate is not an error.',
      },
      {
        id: 'rounded-in-python',
        text: 'Output: `9007199254740992 19.9 None`, then `9007199254740992.0`, then `{"qty": 1, "ok": True, "gift": null, "total": null}`. Python rounds large JSON numbers as JavaScript does.',
        rationale:
          'Python parses an integer literal as an `int` of any size, so the id is exact. `None` and `True` are printed only by `print` on Python objects: `json.dumps` writes `null` and `true`, and it writes `NaN`, not `null`, for a float NaN unless told otherwise.',
      },
      {
        id: 'strict-null',
        text: 'Output: `9007199254740993 19.9 None`, then `9007199254740992.0`, then `{"qty": 1, "ok": true, "gift": null}`. The `note` value is `None` because the first duplicate wins, and `NaN` values are left out of the output.',
        rationale:
          'With duplicate names the last value wins in Python, so `note` is `gift`. And `json.dumps` does not drop NaN: by default (`allow_nan=True`) it writes the non-standard token `NaN`.',
      },
    ],
    answer: 'correct',
    explanation:
      'JSON (RFC 8259) has objects, arrays, strings, numbers, `true`, `false` and `null`. Its **numbers** are decimal text with no distinction between integer and float and no size limit in the format; interoperability is only good for values that fit an IEEE 754 double (RFC 8259, Section 6). JavaScript and many other clients use doubles, so integers above 2^53 (9007199254740992) lose precision, as the second line shows with `float()`. APIs therefore send large identifiers and money amounts with many digits as **strings**. Names within an object SHOULD be unique; with duplicates the receivers behave unpredictably, and many keep the last one (Section 4). `NaN` and `Infinity` are not permitted (Section 6), but Python\'s `json.dumps` writes `NaN` unless `allow_nan=False`, and the output then fails in strict parsers. JSON also has no date type, no binary type and no comments: timestamps are agreed upon, usually as ISO 8601 strings, and binary data is encoded as Base64 strings. A missing member and a member set to `null` are different in the text, and whether they mean different things is a contract decision.',
    productionImplications:
      'Silent corruption of 64-bit ids is a classic production bug: a Java or Python service emits ids as numbers, a JavaScript consumer rounds them, and two different orders look the same. Send such ids as strings. Parsers that disagree about duplicate names or about numbers can be exploited when a gateway and a service read the same document differently, so reject duplicates at a strict boundary. Use `allow_nan=False` (or the equivalent) so that bad values fail at the producer instead of in a partner\'s parser. Agree explicitly on timestamp format and time zone, on decimal amounts as strings or as integers of minor units, and on whether `null` and absent mean the same.',
    misconceptions: [
      {
        claim: 'JSON numbers are 64-bit integers or doubles, as defined by the format.',
        correction: 'The format defines only decimal text. What a number means depends on the parser: JavaScript uses doubles, Python and Java can use arbitrary or wider types. Interoperability is only safe within double range and precision.',
      },
      {
        claim: 'Duplicate names in a JSON object are a syntax error.',
        correction: 'They are grammatically valid; the specification only says the behaviour is unpredictable, and parsers differ. Treat duplicates as invalid input at your boundary.',
      },
    ],
    modelAnswer:
      'Python keeps the big integer exactly, the duplicate note key is accepted and the last value, gift, wins, and price prints as 19.9. Converting the id to a float shows what a JavaScript client would see, 9007199254740992, because JSON numbers become doubles there. The last line contains NaN, which json.dumps writes by default but which RFC 8259 does not allow, so strict parsers reject it. So the problems are the NaN and the rounded id. I would send large ids as strings, reject duplicate keys at the boundary, and use allow_nan=False.',
    followUps: [
      {
        prompt: 'A price field arrives as `19.90` in one payload and as `"19.90"` in another. How do you decide what the contract should say?',
        difficulty: 'advanced',
        keyPoints: [
          'For money, avoid binary floating point: use strings with a fixed number of decimals or integers of minor units, and fix the currency',
          'Document the type in the schema (OpenAPI or JSON Schema) and validate on both sides',
          'Changing the type of a field is a breaking change, so decide before the first release',
        ],
      },
    ],
    prerequisites: ['Python basics', 'HTTP APIs'],
    versions: [{ tech: 'Python', range: '3.11', note: 'json.loads keeps the last of duplicate names and json.dumps writes NaN unless allow_nan is False.' }],
    references: [
      {
        title: 'RFC 8259: The JavaScript Object Notation (JSON) Data Interchange Format',
        url: 'https://www.rfc-editor.org/rfc/rfc8259',
        kind: 'spec',
        locator: 'Section 4 (Objects) and Section 6 (Numbers)',
      },
      {
        title: 'MDN: Number.MAX_SAFE_INTEGER',
        url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/MAX_SAFE_INTEGER',
        kind: 'official',
      },
    ],
    hints: ['Python integers are not limited to 64 bits. What does `float()` do to an integer above 2^53?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Program run on Python 3.11.2; all three output lines match. RFC 8259 sections 4 and 6 read (duplicates, NaN). Not verified: the JavaScript rounding of 2^53+1 was not run here; it follows from IEEE 754 doubles and MDN MAX_SAFE_INTEGER.', fingerprint: 'b3452bacdca816cc' },
  },
  {
    id: 'networking-api-009',
    tags: [
      'api-versioning',
      'deprecation',
      'sunset',
      'compatibility',
      'api-design',
    ],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Retiring part of a public API that 400 applications use',
    prompt: 'Thornbury Transit Data, a fictional public transport authority, runs a public REST API used by about 400 registered applications: journey planners, accessibility apps, station displays. Two changes are needed:\n\n1. `GET /stops/{id}` returns `location` as a string `"53.4808,-2.2426"`. A new field must carry coordinates as an object with a precision value, and the string form should eventually go.\n2. `GET /departures/all` returns every departure in the region for the day, about 40 MB per call. A handful of applications call it every minute and it now costs more than the rest of the API together. It is to be replaced by a paged, filtered `GET /departures`.\n\nSome applications are maintained by volunteers who release a few times a year. The authority wants both changes done within twelve months.\n\nPlan the evolution: what you change without breaking anyone, what you deprecate and how you tell consumers, how you know who is still affected, and when and how you remove the old forms.',
    rubric: [
      {
        id: 'additive',
        text: 'Adds the new coordinate field alongside the old string and keeps populating both, instead of changing the existing field',
        weight: 3,
        level: 'must',
      },
      {
        id: 'no-v2',
        text: 'Avoids a whole new API version for two localised changes, or justifies one',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'signal',
        text: 'Announces both deprecations with a date through registered contacts and a changelog, and marks them machine-readably: Deprecation (RFC 9745) and Sunset (RFC 8594) headers with a deprecation link on the retired endpoint, and a schema deprecated flag for the field',
        weight: 3,
        level: 'must',
      },
      {
        id: 'measure',
        text: 'Counts calls per API key to the deprecated endpoint; for the deprecated field, which the provider cannot observe, uses another signal such as confirmation from each registered contact; contacts the remaining applications directly',
        weight: 3,
        level: 'must',
      },
      {
        id: 'timeline',
        text: 'Gives a timeline that fits the slowest consumers: a notice period of months, reminders, and removal only after the date passes with consumers told',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'removal',
        text: 'Removes in steps: for example brownouts (short planned periods of errors) before the final removal, and a clear error pointing to the replacement afterwards',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'cost-now',
        text: 'Limits the expensive endpoint\'s cost during the notice period (caching, rate limits per key) rather than removing it early',
        weight: 2,
        level: 'senior',
      },
    ],
    redFlags: [
      'Changes the type of `location` in place',
      'Removes the old endpoint on the announced date without knowing who still calls it',
      'Relies on the headers alone to inform consumers, who rarely read response headers',
      'Sends Deprecation or Sunset headers on `/stops/{id}` to deprecate one field, which marks the whole resource as going away',
      'Starts a v2 of the whole API for two changes',
    ],
    explanation: 'The two changes differ. **The coordinate change is additive if done as a new field:** add `coordinates: { lat, lon, precisionMetres }` next to the old `location` string, populate both, and document the string as deprecated. Nobody breaks. Removing the string later is the breaking step, and it is the only one that needs a deprecation process.\n\n**The expensive endpoint is a removal.** Its replacement exists from day one; the old endpoint is deprecated, protected meanwhile by caching (the full day\'s departures change little between minutes) and per-key rate limits, and removed later.\n\n**Signals.** RFC 9745 defines the `Deprecation` response header, whose value is a date as `@` followed by Unix seconds, and a `deprecation` link relation to documentation. RFC 8594 defines `Sunset`, an HTTP date after which the resource is expected to stop responding; it must not be earlier than the deprecation date. For example: `Deprecation: @1798761600` (1 January 2027) and `Sunset: Fri, 01 Oct 2027 00:00:00 GMT`. Both headers describe the **resource** that returns them, so they belong on `/departures/all`, not on `/stops/{id}`, where they would announce that the whole endpoint is going away. A deprecated field is marked in the API schema (OpenAPI has a `deprecated` flag) and the changelog instead. Headers help tooling and careful clients, but most consumers learn from people: e-mail to registered contacts, a changelog, the developer portal.\n\n**Knowing who is affected** is what makes removal safe. Because every application has a key, the provider can count calls to the old endpoint per key and contact the remaining users by name. Field reads are invisible to the provider, so for the `location` string it asks each registered contact to confirm, and treats silence as still affected. The removal date is a commitment, but removing while a large consumer still depends on the endpoint is a decision to take knowingly.\n\n**Removal in steps.** Planned brownouts, such as an hour of `410 Gone` with a message pointing to the replacement a few weeks before the date, find consumers who missed every notice while there is still time to react.',
    productionImplications: 'Deprecations fail at the last step: the date arrives, an unknown consumer breaks, and the change is rolled back under pressure. Usage per consumer, collected from the start, turns that into a list of names. Budget time for helping the slowest consumers; it is usually less than the cost of running the old endpoint for another year.',
    misconceptions: [
      {
        claim: 'Every breaking change needs a new major version of the API.',
        correction: 'Most changes can be made additively; only removing the old form breaks. A new field, a new endpoint or a versioned representation of one resource is usually cheaper than a second copy of the whole API.',
      },
      {
        claim: 'Sending a Sunset header is enough notice.',
        correction: 'Headers are read by few clients. They complement direct communication and usage measurement; they do not replace them.',
      },
    ],
    modelAnswer: 'For the coordinates, I add a new `coordinates` object with latitude, longitude and precision next to the existing `location` string and fill both, so no client breaks; the string is documented as deprecated. For the departures, I ship the paged, filtered `GET /departures` first, then deprecate `/departures/all`. `/departures/all` carries `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) headers with a `deprecation` link to the migration guide; the `location` string is marked deprecated in the OpenAPI schema and the changelog, because headers would mark all of `/stops/{id}` as deprecated. I announce the plan to every registered contact and in the changelog, with a removal date about nine months out so applications that release twice a year can react. From the first day I count calls to the old endpoint per API key, and I ask each registered contact to confirm they no longer read `location`, chasing those who have not, with reminders at three months and one month. Meanwhile I cache the old endpoint\'s response and rate-limit it per key so its cost falls without breaking anyone. A few weeks before the date I run short brownouts that return 410 with a pointer to the replacement. On the date, if usage is near zero, I remove it; if a large consumer is still on it, I decide knowingly whether to extend for them, for example with a dedicated key, rather than discovering it in an incident. After removal, `/departures/all` returns `410 Gone` with a link to `/departures`. No new version of the whole API is needed for two localised changes.',
    followUps: [
      {
        prompt: 'One large journey planner says it cannot migrate before the sunset date. What are your options?',
        difficulty: 'advanced',
        keyPoints: [
          'Extend for that consumer only, for example by key, with a new firm date, and send that key the new Sunset date',
          'Help them migrate: examples, a client library, direct support',
          'Keep the rate limit and caching so the cost stays bounded',
          'Do not move the public date for everyone because of one consumer, or the date stops meaning anything',
        ],
        modelAnswer: 'I would keep the public date and extend only for that consumer: their API key keeps access to the old endpoint until a new, firm date that they agree to, and responses to that key carry the new Sunset date, still behind the cache and the rate limit so its cost stays bounded. Meanwhile I help them move, with examples or a small client library and a contact on our side. Moving the date for everyone would tell every other consumer that dates are negotiable.',
      },
    ],
    prerequisites: [
      'Compatible and breaking changes to a JSON API',
      'HTTP response headers',
    ],
    versions: [],
    references: [
      {
        title: 'RFC 9745: The Deprecation HTTP Response Header Field',
        url: 'https://www.rfc-editor.org/rfc/rfc9745',
        kind: 'spec',
      },
      {
        title: 'RFC 8594: The Sunset HTTP Header Field',
        url: 'https://www.rfc-editor.org/rfc/rfc8594',
        kind: 'spec',
      },
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications',
        kind: 'book',
        locator: 'Chapter 4, Encoding and Evolution',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '2642a7c7ad599555',
      limitations:
        "Part 7A. Second-model review with RFC 9745 and RFC 8594 read: header formats, resource scope (headers mark a retired endpoint, a schema flag marks a field), the deprecation link and date order. Two rounds; findings applied, the last fixes verbatim. Usage measurement and timelines are practice, not sourced. No human review.",
    },
  },
  {
    id: 'networking-api-010',
    tags: [
      'schema-evolution',
      'events',
      'webhooks',
      'compatibility',
      'deprecation',
    ],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Changing an event that twelve teams and partner webhooks consume',
    prompt: 'Pellow Freight, a fictional freight forwarder, publishes a `ShipmentDelivered` event as JSON. Twelve internal teams consume it from a Kafka topic, and about 60 partners receive it by webhook. The event has a field `deliveredAt` holding local time without an offset, for example `"2027-03-14T16:05:00"`. Partners in other time zones misread it, and the analytics team needs an unambiguous instant.\n\nThe field must become an instant with an offset. Unlike a request-response API, the producer cannot see how each consumer parses the event, events stay in the topic for 30 days and can be replayed, and partners receive retries of old deliveries for up to three days.\n\nHow do you make the change without breaking any consumer, and how does it differ from changing a field in an HTTP response?',
    rubric: [
      {
        id: 'new-field',
        text: 'Adds a new, optional field (for example `deliveredAtUtc`, an RFC 3339 instant in UTC) and keeps the old one, rather than changing the format of the existing field',
        weight: 3,
        level: 'must',
      },
      {
        id: 'old-events',
        text: 'Recognises that events already in the topic and retries of old deliveries keep the old shape, so consumers must handle both shapes for at least the retention and retry windows',
        weight: 3,
        level: 'must',
      },
      {
        id: 'schema-check',
        text: 'Uses a schema registry with compatibility checks in both directions, because replays give new readers old events and old consumers meet new events, and sets up the schema so an optional field can be added; recognises that the registry does not catch a format change inside the same string type',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'versioned-webhooks',
        text: 'Versions the webhook payload per partner (a version chosen at registration or in a header) so partners opt in, rather than changing it for all at once',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'usage-unknown',
        text: 'Explains that the producer cannot measure field use directly, and replaces measurement with consumer registration, contract tests or asking each team',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'removal',
        text: 'Removes the old field only after every consumer has confirmed; consumers keep a fallback for events without the new field until the retention and retry windows since the change have passed',
        weight: 2,
        level: 'must',
      },
    ],
    redFlags: [
      'Changes the format of `deliveredAt` in place',
      'Assumes consumers ignore unknown values in an existing field',
      'Removes the old field as soon as the new one is published',
    ],
    explanation: '**Same rule, different visibility.** As with an HTTP API, a format change to an existing field is breaking; adding a new field is not. The differences are in what the producer can know and how long old data lives.\n\n- **Old events persist.** Events published before the change stay in the topic for 30 days and can be replayed; webhook retries carry old payloads for three days. Consumers must keep a fallback for events without the new field until those windows have passed since the change; the old field goes only when every consumer has confirmed it no longer reads it.\n- **Use is invisible.** An HTTP provider can count calls per key. A topic producer does not see which fields a consumer reads. Registering consumers per topic, consumer-driven contract tests, or simply asking each owning team replace measurement.\n- **Partners need opt-in versions.** Webhook payloads go to code the producer does not control; a payload version per partner (chosen at registration, or sent in a header) lets each partner move when ready.\n- **A schema registry** catches structural breaks such as removed fields or changed types, but not a new format inside the same string type; review and consumer contract tests cover that.\n\nThe rule itself is the same as for HTTP; what differs is that the producer cannot measure use and that old shapes keep arriving after the change.',
    productionImplications: 'Event schemas outlive the code that produced them: replays, backfills and dead-letter queues bring old shapes back months later. Treat every event schema as a public contract with an owner, a compatibility rule enforced in CI and a list of consumers.',
    misconceptions: [
      {
        claim: 'Once the producer is deployed, all events have the new shape.',
        correction: 'Events already stored, replayed or retried keep the shape they were produced with. Consumers see both for as long as old events can arrive.',
      },
    ],
    modelAnswer: 'I would not change `deliveredAt`. I add an optional `deliveredAtUtc` as an RFC 3339 instant in UTC, for example `2027-03-14T15:05:00Z`, populated from the same source, and document `deliveredAt` as deprecated. The registry checks compatibility in both directions; for JSON Schema that only allows a new optional field if the content model was set up for it. It would not catch an in-place format change, because `deliveredAt` stays a string, so review and contract tests guard against that. Internal consumers move to the new field at their own pace; since I cannot see which fields they read, I ask each of the twelve owning teams to confirm, backed by consumer-driven contract tests where we have them. Consumers keep accepting events without the new field, because events from before the change remain in the topic for 30 days and can be replayed. For partners, I introduce payload version 2 with the new field and let each partner opt in at registration or by header; version 1 continues unchanged with a sunset date announced to partner contacts. I remove `deliveredAt` from the internal event only after every team has confirmed; consumers keep a fallback for events without the new field until 30 days of retention and three days of retries have passed since the change. I retire webhook version 1 after its sunset date, once no partner is registered on it and retries of version 1 deliveries have run out. Unlike an HTTP field, I cannot count who reads it, and old shapes keep arriving after the change, which is why confirmation and the windows decide the removal.',
    followUps: [
      {
        prompt: 'A consumer team has stored a year of these events in their own database and rebuilds a view from it. What changes for them?',
        difficulty: 'advanced',
        keyPoints: [
          'Their history contains only the old shape and will never be rewritten by the producer',
          'They must keep handling the old field, or transform their history once with an explicit rule for the missing offset',
          'The rule needs the location\'s time zone at the time, including daylight saving changes',
          'Local times in the hour when clocks go back are ambiguous and need a documented choice',
          'This is why upcasting old events in the consumer is common in event-sourced systems',
        ],
        modelAnswer: 'Their stored history will only ever have the old local-time field; the producer cannot fix it. They either keep handling both shapes in their rebuild, or transform their history once, converting each local time to an instant with the time zone of the delivery location as it was on that date, including daylight saving, with a documented choice for the ambiguous hour when clocks go back. Converting while reading, called upcasting in event-sourced systems, keeps the original data and puts the rule in one place.',
      },
    ],
    prerequisites: [
      'Compatible and breaking changes to a JSON API',
      'Kafka retention and replay',
    ],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications',
        kind: 'book',
        locator: 'Chapter 4, Encoding and Evolution',
      },
      {
        title: 'Confluent documentation: Schema Evolution and Compatibility',
        url: 'https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '10b4d2cb9d0ba00b',
      limitations:
        "Part 7A. Second-model review; the Confluent page on JSON Schema compatibility was read for the optional-field and closed content model claims. Two rounds; findings applied, the last fixes verbatim. Consumer confirmation, retention windows and payload versioning per partner are practice, not sourced. No human review.",
    },
  },
  {
    id: 'networking-api-011',
    tags: [
      'api-design',
      'rest',
      'idempotency',
      'pagination',
      'problem-details',
      'rate-limiting',
    ],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Designing a partner booking API end to end',
    prompt: 'Moorside Bikes, a fictional bike-hire company with 60 stations, opens a booking API to about 40 partners (hotels, tour operators, travel apps). Partners must be able to:\n\n- list stations and see how many bikes of each type are available for a time slot;\n- book bikes for a slot, change a booking and cancel it;\n- list their own bookings, possibly thousands, filtered by date.\n\nBikes are limited, so two partners can try to book the last bike at the same moment. Partner integrations retry on timeouts. Some partners are small and send few requests; one travel app may send hundreds per second at peak.\n\nDesign the API: resources and operations with methods and status codes, how bookings stay correct under concurrency and retries, pagination, errors, authentication and authorisation, rate limiting, and how the API will evolve. Show two or three example requests and responses.',
    rubric: [
      {
        id: 'resources',
        text: 'Models resources and operations with correct methods and status codes, for example `GET /stations`, `GET /stations/{id}/availability?slot=…`, `POST /bookings` returning 201 with a Location header, `PATCH` or a change operation, and cancellation',
        weight: 2,
        level: 'must',
      },
      {
        id: 'concurrency',
        text: 'Makes the booking creation the authority: availability is advisory, the create checks capacity atomically, and a booking that can no longer be met returns 409 with a clear problem type',
        weight: 3,
        level: 'must',
      },
      {
        id: 'idempotency',
        text: 'Makes creation safe to retry with an idempotency key per partner, stored with the result, returning the original response on retry and rejecting a reused key with a different body',
        weight: 3,
        level: 'must',
      },
      {
        id: 'pagination',
        text: 'Paginates booking lists with an opaque cursor over a stable order and a bounded page size, with filters by date',
        weight: 2,
        level: 'must',
      },
      {
        id: 'errors',
        text: 'Uses a consistent error format such as RFC 9457 problem details, with machine-readable types for validation errors, conflicts and limits, and no internal details',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'auth',
        text: 'Authenticates partners (for example OAuth client credentials or keys per partner) and authorises per partner so one partner can never read or change another\'s bookings',
        weight: 3,
        level: 'must',
      },
      {
        id: 'limits',
        text: 'Rate-limits per partner with limits by tier, returns 429 with Retry-After, and protects availability lookups, the most frequent call, with caching',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'evolution',
        text: 'Plans for evolution: additive changes, documented tolerance of unknown fields and enum values, and a deprecation process',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Treats the availability response as a reservation',
      'Makes booking creation unsafe to retry',
      'Uses offset pagination over a changing list without addressing its problems',
      'Lets a partner access bookings by id without checking ownership',
    ],
    explanation: 'A partner API is judged on what happens at the edges: concurrency, retries, large lists, errors, abuse and change.\n\n**Correctness.** Availability is a snapshot that can be stale a moment later, so it is advisory. `POST /bookings` checks and takes capacity atomically, for example with a conditional update on the slot\'s remaining count, and returns 409 Conflict with a problem type such as `slot-unavailable` when it cannot be met.\n\n**Retries.** An `Idempotency-Key` header, scoped to the partner and stored with the response, lets a partner retry a timed-out create safely: the same key returns the original response, and the same key with a different body is rejected (for example 422).\n\n**Lists.** Bookings are paged with an opaque cursor over a stable order (for example creation time and id), a maximum page size, and filters.\n\n**Errors** use RFC 9457 problem details with stable `type` URIs. **Authorisation** is per partner on every request, including access by id. **Rate limits** per partner, by tier, return 429 (RFC 6585) with `Retry-After` (RFC 9110), which RFC 6585 allows but does not require; availability responses can be cached for a few seconds because they are advisory anyway. **Evolution** is additive, with clients told to tolerate unknown fields and values.',
    productionImplications: 'Partner APIs are hard to change once published. Most incidents come from the edges this question asks about: double bookings under retries, one partner exhausting shared capacity, and a list endpoint that times out at a large partner\'s volume.',
    misconceptions: [
      {
        claim: 'If availability shows a free bike, the booking will succeed.',
        correction: 'Another booking can take it in between. Only the booking operation, checked atomically, decides.',
      },
    ],
    modelAnswer: 'Resources: `GET /stations`, `GET /stations/{id}/availability?from=…&to=…`, `POST /bookings`, `GET /bookings/{id}`, `GET /bookings?from=…&to=…&cursor=…`, `PATCH /bookings/{id}` to change a slot or bike count, and `POST /bookings/{id}/cancellation` (or `DELETE`, though the sub-resource keeps the booking readable as `cancelled`), returning the cancelled booking.\n\nExample: `POST /bookings` with `Idempotency-Key: 7f3c…` and body `{"station":"st-12","bikeType":"e-bike","count":2,"slot":{"from":"2027-05-01T09:00:00Z","to":"2027-05-01T13:00:00Z"}}` returns `201 Created`, `Location: /bookings/bk-9182`, and the booking. If the bikes are gone, it returns `409` with `{"type":"https://api.moorside.example/problems/slot-unavailable","title":"Not enough bikes available","status":409}`.\n\nAvailability is advisory and cached for a few seconds; the create decrements the slot\'s remaining count with a conditional update in the same transaction as the insert, so the last bike goes to one partner. The idempotency key is stored per partner with the response for 24 hours: a retry returns the original response, a reused key with a different body gets 422, and a second request with the same key while the first is in progress gets 409. A change repeats the atomic capacity check and requires `If-Match` with the booking\'s ETag (412 on mismatch), which also makes a retried change safe: a retry after a successful change gets 412, and the partner re-reads the booking. Lists use an opaque cursor over (created_at, id), at most 100 per page.\n\nPartners authenticate with OAuth client credentials; every query is filtered by the partner from the token, and a booking id of another partner returns 404. Rate limits are per partner and tier, with 429 and `Retry-After`. Errors use RFC 9457 problem details throughout. Changes are additive, the documentation tells clients to ignore unknown fields and expect new enum values, and removals follow a deprecation process with dates.',
    followUps: [
      {
        prompt: 'The travel app wants to hold bikes for 10 minutes while its user pays. How do you add this without breaking correctness?',
        difficulty: 'advanced',
        keyPoints: [
          'A hold is a booking in a pending state with an expiry, created like a booking',
          'Capacity is taken when the hold is created and released on expiry or cancellation',
          'Confirmation is an idempotent transition before the expiry',
          'Expiry is enforced by the server, not trusted to the partner',
        ],
        modelAnswer: 'I would model a hold as a booking in a `held` state with an expiry time, created through the same atomic capacity check, so the bikes are taken when the hold is created. The partner confirms with an idempotent transition before the expiry; the server releases expired holds itself, both lazily when reading capacity and with a periodic job, and a confirmation after expiry returns 409.',
      },
    ],
    prerequisites: [
      'REST resource design',
      'Idempotency keys',
      'Rate limiting',
    ],
    versions: [],
    references: [
      {
        title: 'IETF draft-ietf-httpapi-idempotency-key-header (Internet-Draft, not a standard)',
        url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/',
        kind: 'spec',
      },
      {
        title: 'RFC 9110: HTTP Semantics',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
      },
      {
        title: 'RFC 9457: Problem Details for HTTP APIs',
        url: 'https://www.rfc-editor.org/rfc/rfc9457',
        kind: 'spec',
      },
      {
        title: 'RFC 6585: Additional HTTP Status Codes (429 Too Many Requests)',
        url: 'https://www.rfc-editor.org/rfc/rfc6585',
        kind: 'spec',
      },
    ],
    estimatedSeconds: 1500,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '5af1f08460ff2272',
      limitations:
        "Part 7A. Second-model review, two rounds; arithmetic recomputed in Python; claims checked against RFC 9110, 9457, 6585, the IETF idempotency-key draft, the Google SRE book and the OWASP threat modelling cheat sheet (from model knowledge where not fetched). Findings applied, the last verbatim. Design choices are judgement. No human review.",
    },
  },
])
