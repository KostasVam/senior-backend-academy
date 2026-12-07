import { definePrimers } from '@/content/define'

export default definePrimers('networking-api', [
  {
    subtopic: 'transport-protocols',
    summary:
      'Every backend request crosses several layers: a DNS lookup, a TCP (or QUIC) connection, usually a TLS handshake, then HTTP on top, often through a reverse proxy or load balancer. Latency and many production failures come from this path: connection setup costs round trips, idle connections get dropped by middleboxes, and timeouts are set at several layers that must agree.\n\nKnowing what each layer provides, and what it does not, is what lets you explain a slow first request or a burst of connection resets.',
    keyPoints: [
      '**TCP** gives a reliable, in-order byte stream after a three-way handshake, with retransmission, flow control and congestion control. A lost packet delays everything behind it on that connection (head-of-line blocking). **UDP** is connectionless and does not guarantee delivery or ordering, and suits cases where the application handles loss.',
      '**DNS** resolves names to addresses with caching governed by TTLs. Stale caches make failover and migrations slow. The JVM keeps its own address cache, controlled by the `networkaddress.cache.ttl` security property (the default is to cache forever when a security manager is installed and implementation-specific otherwise), so a long-running client can hold an address after the DNS TTL has expired.',
      '**TLS 1.3** needs one round trip for a full handshake and supports resumption with a pre-shared key (0-RTT early data on resumption can be replayed, so it is limited to safe requests). It authenticates the server through a certificate chain, and the SNI extension lets one address serve many hostnames. Termination at the proxy means traffic behind it may be unencrypted unless re-encrypted.',
      '**HTTP/1.1** uses persistent connections (keep-alive) but must return responses in request order, and pipelining is rarely used, so in practice a connection carries one request at a time and clients open several. **HTTP/2** multiplexes many streams over one TCP connection and compresses headers, but a TCP loss still stalls all streams.',
      '**HTTP/3** runs over QUIC on UDP, with TLS 1.3 built in and independent streams, so packet loss on one stream does not block the others. QUIC combines the transport and cryptographic handshakes to cut setup latency, and a client can keep a connection across a change of network path (connection migration).',
      '**Connection pooling** avoids repeating handshakes. Pool size, idle timeout and maximum lifetime must be consistent with the server and proxies, or the client reuses a connection the other side already closed.',
      'Reverse proxies and load balancers work at layer 4 or layer 7. They terminate TLS, apply their own idle and request timeouts, and add retries. Know the timeout chain: connect, read or response, and overall deadline, at the client, proxy and server.',
    ],
    pitfalls: [
      'Leaving client timeouts at defaults, or infinite. A slow dependency then holds threads and connections until the caller fails too.',
      'An idle timeout on a load balancer shorter than the client pool\'s keep-alive, or the reverse. The next request reuses a dead connection and fails with a reset.',
      'Assuming HTTP/2 removes all head-of-line blocking. It removes it at the HTTP level only; TCP loss still stalls the connection.',
      'Opening a new connection per request in a hot path, paying the handshake and TLS cost every time and exhausting ephemeral ports.',
      'Relying on DNS changes for instant failover when resolvers and clients cache longer than the TTL.',
    ],
    interviewAngle:
      'The classic prompt is "what happens when you type a URL" or "why does the first request take 300 ms and later ones 20". A strong answer walks DNS, TCP, TLS and HTTP with the round trips of each, says what keep-alive and pooling change, and compares HTTP/1.1, HTTP/2 and HTTP/3 by where loss and blocking occur. Senior answers cover timeouts at each hop and the idle-timeout mismatch that causes intermittent resets.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims were read against primary documentation and RFCs. Trade-off judgement, pitfalls and interview angle were read for balance, not verified. Proxy and load balancer behaviour is general practice, not checked per product.', fingerprint: '3848220a210c9543' },
  },
  {
    subtopic: 'http-semantics',
    summary:
      'HTTP methods and status codes carry meaning that clients, proxies, caches and gateways rely on. Correct use is what makes retries safe, caching possible and failures diagnosable. **Safety** (no side effects) and **idempotency** (repeating has the same effect as once) are the two properties that matter most for reliability.\n\nREST is an architectural style built on these semantics. Many APIs called REST use HTTP as a transport for remote procedure calls, and interviewers like to find the difference.',
    keyPoints: [
      '**Safe** methods (`GET`, `HEAD`, `OPTIONS`, `TRACE`) are defined as read-only: the client does not request a state change. **Idempotent** methods (the safe ones plus `PUT` and `DELETE`) can be repeated with the same final effect. `POST` is neither, and `PATCH` is not guaranteed idempotent.',
      'Idempotent does not mean the same response: a repeated `DELETE` may return `404` the second time and the state is still the same. Retrying a `POST` needs an idempotency key supplied by the client and honoured by the server.',
      'Status codes by class: `2xx` success (`200`, `201` with `Location`, `202` accepted for async work without a promise of success, `204` no content), `3xx` redirect (`301`/`308` permanent, `302`/`307` temporary; `307` and `308` keep the method, while for `301` and `302` a client may change `POST` to `GET`), `4xx` client error, `5xx` server error.',
      'Pick the right `4xx`: `400` malformed, `401` not authenticated, `403` authenticated but not allowed, `404` not found, `409` conflict with current state, `412` failed precondition, `422` semantically invalid, `429` too many requests with `Retry-After`.',
      'Common `5xx`: `500` unexpected error, `502` invalid response from an upstream, `503` temporarily unable to handle the request (overload or maintenance, optionally with `Retry-After`), `504` upstream timeout. Clients commonly retry `502`, `503` and `504` on idempotent requests; HTTP does not require this, and a client should not automatically retry a non-idempotent request unless it knows it is safe.',
      'Conditional requests use `ETag` with `If-None-Match` for cache validation (`304` for `GET` and `HEAD`) and `If-Match` for optimistic concurrency on updates (`412` on mismatch; strong comparison is required). `Cache-Control` tells caches whether they may store a response (`no-store`, `private`, `public`) and for how long (`max-age`).',
      '**REST** (Fielding) constraints: client-server, stateless requests, cacheable responses, a layered system and a uniform interface, which itself covers resource identification, manipulation through representations, self-descriptive messages and hypermedia as the engine of application state. Modelling actions as resources (`POST /orders/{id}/cancellations`) is one common way to keep the interface uniform.',
    ],
    pitfalls: [
      'Using `GET` for operations with side effects. Crawlers, prefetchers and retries then trigger them.',
      'Returning `200` with an error in the body. Clients, monitoring and caches then treat failures as success.',
      'Using `401` and `403` interchangeably, or `404` and `400` for everything. Clients cannot tell whether to reauthenticate, fix the request or give up.',
      'Making `PUT` partial, or `POST` the create-and-update catch-all, so retries and caching behave unpredictably.',
      'Retrying `POST` automatically at a gateway or client library without an idempotency key, which can create duplicate orders or charges.',
    ],
    interviewAngle:
      'Interviewers ask how to design an endpoint (create, cancel, partial update) and what happens when the client retries or two clients update the same resource. A strong answer picks the method for its safety and idempotency properties, uses precise status codes, adds an idempotency key for `POST`, and uses `ETag` with `If-Match` for concurrent updates. It can explain what is and is not REST without turning it into dogma.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims were read against primary documentation and RFCs. Trade-off judgement, pitfalls and interview angle were read for balance, not verified. No claim left unchecked.', fingerprint: '86d76ecfa27eb84c' },
  },
  {
    subtopic: 'api-styles-evolution',
    summary:
      'Choosing an API style is choosing a set of trade-offs between flexibility, performance, tooling and operability: resource-oriented HTTP, GraphQL, gRPC, and long-lived channels such as WebSockets and Server-Sent Events. Once an API has clients, **evolution** matters more than the initial style, because a breaking change costs every consumer you cannot upgrade.\n\nThe strong position is to match the style to the clients and traffic pattern, and to treat the contract as a product that must stay compatible.',
    keyPoints: [
      '**GraphQL**: the client chooses the fields in one request over a single endpoint, which avoids over- and under-fetching. Costs: the N+1 resolver problem (batch with a data loader), query cost and depth limits, harder HTTP caching, and errors that often come back with a `2xx` status (a partial result carries both `data` and `errors`), so HTTP-level monitoring sees fewer failures.',
      '**gRPC** uses Protocol Buffers over HTTP/2: compact binary messages, generated clients, deadlines and streaming (server, client, bidirectional). It suits internal service-to-service calls; browsers need a proxy layer such as gRPC-Web.',
      '**WebSockets** give a persistent bidirectional channel over one TCP connection, opened with an HTTP upgrade. They are stateful, so scaling needs connection-aware load balancing and a pub/sub backplane. The protocol has ping and pong frames, but heartbeats and reconnecting are left to the application; the browser API does not reconnect for you.',
      '**Server-Sent Events** are one-way server push over plain HTTP, with automatic reconnection and `Last-Event-ID` resumption.',
      '**Pagination**: offset (`LIMIT`/`OFFSET`) is simple and supports jumping to a page, but the database still computes the skipped rows, so deep pages are slow, and inserts or deletes shift the pages so clients can see duplicates or gaps (a stable `ORDER BY` is required either way). **Cursor** (keyset) pagination uses the last seen sort key, is fast and stable, and does not allow random page access.',
      'Compatibility: adding optional fields and new endpoints is safe if clients ignore unknown fields (the tolerant reader). Removing or renaming fields, changing types or meaning, and tightening validation are breaking.',
      'In Protocol Buffers never reuse or renumber a field number, and reserve the numbers (and names) of removed fields, because reusing a number makes decoding old data ambiguous. In JSON APIs, add and deprecate before removing.',
      'Versioning options: in the URL, in a header or media type, or by evolving without versions. Whichever is chosen, define a deprecation policy, and use consumer-driven contract tests to see who depends on what. **OpenAPI** is a language-agnostic description of an HTTP API, used for documentation, code generation and testing; tools can diff two descriptions to flag breaking changes.',
    ],
    pitfalls: [
      'Exposing GraphQL with no depth, complexity or rate limits, so one query can load the database. Or ignoring N+1 until traffic exposes it.',
      'Choosing WebSockets for something that is one-way push. SSE is simpler and works through ordinary HTTP infrastructure.',
      'Using offset pagination on a large, frequently updated list, causing slow pages, duplicates and gaps.',
      'Treating "we only add fields" as safe when clients deserialize strictly and fail on unknown ones, or when a new enum value breaks an existing client.',
      'Versioning everything as `/v2` for each change, so many versions must be supported forever.',
    ],
    interviewAngle:
      'Interviewers ask which style you would use for a mobile app, for internal services, or for a live dashboard, and how you would change a field without breaking clients. A strong answer matches style to client and traffic pattern with the specific cost of each, prefers cursor pagination for large changing data, and explains compatible and breaking changes with a rollout (add, migrate, deprecate, remove) backed by contract tests. Staff-level answers include consumer communication and the deprecation process.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims were read against primary documentation and RFCs. Trade-off judgement, pitfalls and interview angle were read for balance, not verified. Data loader remedy and WebSocket scaling advice are practice without a primary source.', fingerprint: '643889fcb9de566e' },
  },
])
