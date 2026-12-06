import { defineConcepts } from '@/content/define'

export default defineConcepts('networking-api', [
  {
    id: 'concept-networking-tcp-vs-udp',
    subtopic: 'transport-protocols',
    front: 'What does TCP provide that UDP does not, and what does that cost?',
    back: 'TCP gives a connection with reliable, ordered delivery of a byte stream, plus flow control and congestion control. The cost is a handshake before data, and head-of-line blocking: one lost segment delays everything behind it. UDP sends independent datagrams with no delivery, ordering or congestion guarantees, so the application adds what it needs. That is why DNS queries, real-time media and QUIC use UDP.',
    tags: ['tcp', 'udp', 'transport'],
  },
  {
    id: 'concept-networking-dns-ttl-failover',
    subtopic: 'transport-protocols',
    front: 'You repoint a DNS record to a standby site. Why do some clients keep hitting the old address long after the TTL?',
    back: 'The TTL only bounds caching in resolvers. Clients add their own layers: runtimes that cache lookups (the JVM caches by its own policy), and pooled keep-alive connections that never resolve again while they stay open. Failover time is roughly TTL plus client cache plus connection lifetime. Use short TTLs before a planned switch, bound connection lifetime, and prefer a stable virtual address when failover must take seconds.',
    tags: ['dns', 'ttl', 'failover', 'connection-pool'],
  },
  {
    id: 'concept-networking-l4-vs-l7-balancing',
    subtopic: 'transport-protocols',
    front: 'Why can a layer 4 load balancer distribute HTTP/2 or gRPC traffic unevenly?',
    back: 'A layer 4 balancer chooses a backend once per TCP connection. HTTP/2 and gRPC send many requests over one long-lived connection, so all of a client\'s requests land on the same backend and new backends receive nothing. Balance per request with a layer 7 proxy or client-side load balancing, or recycle connections with a maximum connection age.',
    tags: ['load-balancing', 'http2', 'grpc'],
  },
  {
    id: 'concept-networking-etag-conditional',
    subtopic: 'http-semantics',
    front: 'How are `ETag`, `If-None-Match` and `If-Match` used, and which status codes do they produce?',
    back: 'An `ETag` identifies a version of a representation. `If-None-Match` on a `GET` asks "send it only if it changed": an unchanged resource gets `304 Not Modified` with no body, which revalidates a cache cheaply. `If-Match` on a `PUT`, `PATCH` or `DELETE` says "apply only if it is still this version": otherwise `412 Precondition Failed`. That is optimistic concurrency control over HTTP and prevents lost updates.',
    tags: ['etag', 'conditional-requests', 'caching', 'optimistic-locking'],
  },
  {
    id: 'concept-networking-put-vs-patch',
    subtopic: 'http-semantics',
    front: 'What is the semantic difference between `PUT` and `PATCH`?',
    back: '`PUT` replaces the whole state of the target resource with the body; fields that are left out are removed or reset. It is idempotent. `PATCH` applies a partial change described by the body (for example JSON Merge Patch or JSON Patch) and is not idempotent by definition, since a change like "append" has a new effect each time. Make a `PATCH` safe to retry with `If-Match` or an idempotency key.',
    tags: ['http-methods', 'idempotency', 'rest'],
  },
  {
    id: 'concept-networking-websocket-vs-sse',
    subtopic: 'api-styles-evolution',
    front: 'WebSockets or Server-Sent Events: how do you choose?',
    back: 'SSE is a one-way stream of text events from server to client over ordinary HTTP (`text/event-stream`). Browsers reconnect automatically and resend `Last-Event-ID`, and it passes proxies and HTTP/2 like any response. Choose it for notifications, tickers and progress updates. A WebSocket is a bidirectional, message-framed connection started by an HTTP upgrade; it supports binary data but needs your own reconnect, resume and heartbeat logic. Choose it when the client also sends frequent messages, as in chat or collaborative editing.',
    tags: ['websocket', 'server-sent-events', 'real-time'],
  },
])
