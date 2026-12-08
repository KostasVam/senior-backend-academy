import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'request-lifecycle',
  title: 'Request lifecycle: DNS, TCP, TLS, keep-alive and a waiting connection pool',
  area: 'foundations',
  summary:
    'Time one HTTPS request stage by stage, from name lookup to the last byte. See what a new client pays before it can send, what TLS 1.2 costs against TLS 1.3, what keep-alive saves and what an exhausted database pool adds.',
  objectives: [
    { concept: 'request-lifecycle', objective: 'lifecycle-stages' },
    { concept: 'request-lifecycle', objective: 'lifecycle-trace' },
    { concept: 'tls-handshake', objective: 'tls-handshake-flow' },
    { concept: 'tcp-connection', objective: 'tcp-socket-lifecycle' },
    { concept: 'dns-resolution', objective: 'dns-resolve-and-cache' },
    { concept: 'db-connection-pool', objective: 'dbpool-exhaustion' },
  ],
  level: 2,
  minutes: 10,
  prerequisites: [],
  learn: [
    'The stages of one request and which of them happen before the first byte is sent.',
    'How many round trips a TCP handshake, a TLS 1.3 handshake and a TLS 1.2 handshake cost.',
    'Why a kept-alive connection makes the second request much cheaper.',
    'How an exhausted database pool adds waiting time inside the server.',
  ],
  assumptions: [
    'A DNS cache miss costs one query to the resolver and a hit costs nothing until the record expires.',
    'The TCP handshake costs one round trip, a full TLS 1.3 handshake one round trip and a full TLS 1.2 handshake two.',
    'The request takes half a round trip to arrive and the response half a round trip to return.',
    'A persistent connection stays open between requests, so the next request skips DNS, TCP and TLS; either side may close it, as the close action shows.',
    'The server borrows a connection from a fixed-size database pool and waits when all are in use.',
  ],
  simplifications: [
    'Fixed latencies, with no variance, packet loss or bandwidth limits.',
    'One resolver query stands for whatever recursion the resolver does.',
    'No TCP Fast Open, TLS session resumption or 0-RTT.',
    'No TCP slow start (a large response can need more round trips), certificate revocation checks or TLS retries.',
    'No CPU time for handshake cryptography (about 10 ms per handshake in a local test).',
    'No HTTP/2 or HTTP/3; QUIC combines the transport and TLS handshakes.',
    'Other requests appear only as pool connections that are busy until a given time.',
  ],
  scenarios: ['cold-tls13', 'cold-tls12', 'keep-alive', 'pool-exhausted'],
  predictions: [
    {
      id: 'tls13-trips',
      scenario: 'cold-tls13',
      beforeStep: 2,
      prompt: 'DNS and TCP are done. The next stage is a full TLS 1.3 handshake. How many round trips does it cost?',
      options: [
        { id: '1', text: 'One.' },
        { id: '2', text: 'Two.' },
        { id: '3', text: 'Three.' },
      ],
      answer: '1',
      explanation:
        'TLS 1.3 completes a full handshake in one round trip: the client sends its key share in the first message, and the server answers with its own and the certificate. TLS 1.2 needs two. The misconception behind "two" or "three": remembering the older protocol, or adding the TCP round trip to the TLS count; the TCP handshake is a separate round trip, shown as its own stage. In a local test with 40 ms of added delay (nginx 1.26, curl 8.14), the TLS 1.3 handshake took about 50 ms.',
    },
    {
      id: 'tls12-trips',
      scenario: 'cold-tls12',
      beforeStep: 2,
      prompt: 'Same request, but the connection uses TLS 1.2. How many round trips does its full handshake cost?',
      options: [
        { id: '2', text: 'Two.' },
        { id: '1', text: 'One.' },
        { id: '3', text: 'Three.' },
      ],
      answer: '2',
      explanation:
        'A full TLS 1.2 handshake takes two round trips, one more than TLS 1.3. On a 40 ms network that is another 40 ms before the request can be sent. The usual slip is to say one round trip because both versions exchange hello messages; TLS 1.2 needs a second flight to agree keys before either side can send application data. Measured the same way, a full TLS 1.2 handshake took about 90 to 105 ms against about 50 ms for TLS 1.3 (the extra milliseconds are the cryptography the model leaves out).',
    },
    {
      id: 'second-request',
      scenario: 'keep-alive',
      beforeStep: 9,
      prompt:
        'The first request is complete and the connection was kept open. A second request starts. Which stages does it run?',
      options: [
        { id: 'http-only', text: 'Only the request and server stages: DNS, TCP and TLS are skipped.' },
        { id: 'all', text: 'All of them, including DNS, TCP and TLS.' },
        { id: 'tls-and-http', text: 'TLS and the request stages, but not DNS or TCP.' },
      ],
      answer: 'http-only',
      explanation:
        'The TCP connection and its TLS session are still open, so the request goes straight out. That is why connection reuse matters: the second request here costs 56 ms against 166 ms for the first. The misconception behind "all" or "tls-and-http": assuming each request is its own connection; HTTP/1.1 connections are persistent by default, and TLS is a session on top of the TCP connection, so it lives and dies with it. DNS is separate again: it depends on the cache and the record’s TTL, not on the connection. Curl showed the same: the second and third requests on one connection took about 41 ms, one round trip.',
    },
    {
      id: 'pool-wait',
      scenario: 'pool-exhausted',
      beforeStep: 6,
      prompt:
        'The clock is at 141 ms. Both database connections are held by other requests: the first is returned at 300 ms, the second at 450 ms. How long does this request wait for a connection?',
      options: [
        { id: '159', text: '159 ms: until the first connection is returned at 300 ms.' },
        { id: '0', text: '0 ms: the database is fast, so it does not wait.' },
        { id: '300', text: '300 ms: the whole time until the first connection is returned.' },
      ],
      answer: '159',
      explanation:
        'The thread waits from now (141 ms) until the earliest connection is returned (300 ms). The request is held the whole time, so waiting can dwarf the 5 ms query. The misconception behind "0": judging a wait by how fast the query is, when the wait is for a connection, which other requests hold. Behind "300": counting from the start of the request instead of from the moment this thread asks for a connection (141 ms), forgetting the time already spent.',
    },
  ],
  checks: ['networking-transport-016', 'networking-transport-014', 'networking-transport-006'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-hikari-pool-exhaustion',
      why: 'The simulation counts the wait for a pooled database connection as part of server time. In the evidence, compare how long requests wait for a connection (log, pool gauges) with the span durations in the trace, and work out which stage the client-visible latency belongs to.',
    },
  ],
  references: [
    {
      title: 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3',
      url: 'https://www.rfc-editor.org/rfc/rfc8446',
      kind: 'spec',
    },
    {
      title: 'RFC 5246: The Transport Layer Security (TLS) Protocol Version 1.2',
      url: 'https://www.rfc-editor.org/rfc/rfc5246',
      kind: 'spec',
    },
    {
      title: 'RFC 9293: Transmission Control Protocol (TCP)',
      url: 'https://www.rfc-editor.org/rfc/rfc9293',
      kind: 'spec',
    },
    {
      title: 'RFC 9112: HTTP/1.1 (persistent connections)',
      url: 'https://www.rfc-editor.org/rfc/rfc9112',
      kind: 'spec',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation', 'versions'],
    fingerprint: '0fee71ec01b5b05e',
    limitations:
      'Partly compared with curl 8.14.1 against nginx 1.26.3 (Docker) through a 40 ms delay proxy in local experiments (experiments/request-lifecycle): TLS 1.3 = 1 RTT, TLS 1.2 = 2 RTT, keep-alive reuse matched, crypto CPU 10 to 20 ms unmodelled. Not measured: TCP handshake and DNS timing (RFC-based), pool exhaustion (arithmetic), HTTP/2, loss. No human review.',
  },
})
