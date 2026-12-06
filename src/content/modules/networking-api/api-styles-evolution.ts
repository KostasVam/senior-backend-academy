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
])
