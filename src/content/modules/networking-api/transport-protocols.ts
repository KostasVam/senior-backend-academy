import { code, defineQuestions } from '@/content/define'

export default defineQuestions('networking-api', 'transport-protocols', [
  {
    id: 'networking-transport-001',
    tags: ['tls', 'tls-1-3', 'handshake', 'forward-secrecy', 'certificates'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Messages of a full TLS 1.3 handshake',
    prompt:
      'A client opens a new HTTPS connection to a server it has not talked to before. Both support TLS 1.3, there is no session resumption and no client certificate.\n\nPut the events in the order in which they occur.',
    items: [
      { id: 'tcp', text: 'The TCP three-way handshake completes.' },
      { id: 'client-hello', text: 'The client sends `ClientHello` with its supported versions and cipher suites, the server name, and an ephemeral key share.' },
      { id: 'server-hello', text: 'The server sends `ServerHello` with the chosen cipher suite and its own key share. Both sides can now derive handshake keys.' },
      { id: 'server-auth', text: 'The server sends its `Certificate` and a `CertificateVerify` signature over the handshake so far, encrypted with the handshake keys.' },
      { id: 'server-finished', text: 'The server sends `Finished`, a MAC over the whole handshake transcript.' },
      { id: 'client-finished', text: 'The client validates the certificate chain, checks the signature and the server\'s `Finished`, and sends its own `Finished`.' },
      { id: 'app-data', text: 'The client sends the HTTP request, encrypted with application traffic keys.' },
    ],
    order: ['tcp', 'client-hello', 'server-hello', 'server-auth', 'server-finished', 'client-finished', 'app-data'],
    explanation:
      'TLS runs on top of an established TCP connection, so the TCP handshake comes first.\n\nTLS 1.3 completes in **one round trip** because the client does not wait to learn which key exchange the server prefers. It guesses, and sends an ephemeral Diffie-Hellman **key share** in its very first message.\n\n1. `ClientHello`: versions, cipher suites, SNI and the key share, in clear text.\n2. `ServerHello`: the server picks the parameters and returns its key share. From these two shares both sides compute a shared secret and derive **handshake keys**. Everything after `ServerHello` is encrypted, starting with `EncryptedExtensions` (the remaining negotiated parameters, such as ALPN).\n3. `Certificate` and `CertificateVerify`: the certificate says who the server claims to be; the signature over the transcript proves that it holds the matching private key and binds that proof to this handshake.\n4. Server `Finished`: a MAC over the transcript, which confirms the keys and that nothing was altered in transit.\n5. The client verifies all of this and sends its `Finished`.\n6. Application data flows under separate **application traffic keys**. The client can put its request in the same flight as its `Finished`.\n\nThe server sends `ServerHello`, certificate messages and `Finished` together in one flight, which is why the client needs only one round trip before sending the request.\n\nCompared with TLS 1.2: one round trip less, the certificate is encrypted instead of visible on the wire, and key exchange is always ephemeral, so recording traffic today and stealing the server\'s private key later does not reveal past sessions (forward secrecy).',
    productionImplications:
      'A new HTTPS connection costs one round trip for TCP and one for TLS 1.3 before the first request byte, plus certificate verification CPU. Across regions that is easily 100 to 300 ms, which is why connection reuse and pooling matter more than almost any other client setting, and why a pool that reconnects per request shows up as latency and CPU on both sides. Resumption with a pre-shared key allows 0-RTT early data, but early data can be replayed by an attacker, so it must be limited to idempotent requests. Operationally, handshake failures come from certificate chain or name problems, expired certificates and protocol or cipher mismatch after one side is hardened; monitor certificate expiry and handshake error rates separately from HTTP errors.',
    misconceptions: [
      {
        claim: 'The session key is encrypted with the server\'s public key from the certificate.',
        correction:
          'That was RSA key exchange, which TLS 1.3 removed. The key comes from an ephemeral Diffie-Hellman exchange; the certificate\'s key is used only to sign the handshake, that is, for authentication.',
      },
      {
        claim: 'In TLS 1.3 the whole handshake is encrypted.',
        correction: '`ClientHello` and `ServerHello` are in clear text, including the server name unless Encrypted Client Hello is used. Encryption starts after `ServerHello`.',
      },
      {
        claim: 'The certificate proves the server\'s identity by itself.',
        correction: 'A certificate is public and can be copied by anyone. Identity is proven by `CertificateVerify`, a signature that only the holder of the private key can produce.',
      },
    ],
    modelAnswer:
      'After the TCP handshake, the client sends a client hello that already contains a Diffie-Hellman key share along with its cipher suites and the server name. The server answers with a server hello carrying its key share, and at that point both sides derive handshake keys, so everything after is encrypted. In the same flight the server sends its certificate, a certificate verify signature over the transcript to prove it holds the private key, and its finished message. The client validates the chain and the signature, sends its own finished, and can send the HTTP request straight away under the application keys. So it is one round trip, the certificate is encrypted, and because the key exchange is always ephemeral we get forward secrecy.',
    followUps: [
      {
        prompt: 'What is 0-RTT in TLS 1.3, and why should a payment endpoint not accept it?',
        difficulty: 'advanced',
        keyPoints: [
          'On resumption the client can send early data in its first flight, encrypted under a key derived from a pre-shared key of an earlier session',
          'Early data has no protection against replay: an attacker can capture and resend that first flight',
          'It also lacks forward secrecy with respect to the resumption secret',
          'Only safe for idempotent requests; servers and CDNs can reject early data or flag it so the application can refuse it for unsafe methods',
        ],
      },
      {
        prompt: 'A service that worked yesterday now fails TLS handshakes from one specific client only. How do you narrow it down?',
        difficulty: 'advanced',
        keyPoints: [
          'Read the alert: unknown CA or bad certificate points at trust, handshake failure or protocol version at negotiation',
          'Trust: has the server certificate or its intermediate changed, and does that client have the issuing CA in its trust store',
          'Name and validity: SNI sent, subject alternative names, expiry, client clock',
          'Negotiation: minimum TLS version or cipher suites tightened on one side, old client runtime',
          'Reproduce with openssl s_client using the same SNI and versions; compare with a working client',
        ],
      },
    ],
    prerequisites: ['Public-key cryptography basics', 'TCP connection establishment', 'X.509 certificates'],
    versions: [{ tech: 'TLS', range: '1.3', note: 'RFC 8446. TLS 1.2 needs two round trips and allows non-ephemeral key exchange.' }],
    references: [
      { title: 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3', url: 'https://www.rfc-editor.org/rfc/rfc8446', kind: 'spec', locator: 'Section 2, Protocol Overview' },
    ],
    hints: ['Which message has to arrive before either side can encrypt anything?', 'The server proves its identity before the client sends anything confidential.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'networking-transport-002',
    tags: ['http2', 'http3', 'quic', 'head-of-line-blocking', 'multiplexing', 'tcp'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Packet loss on a multiplexed HTTP/2 connection',
    prompt:
      'A client has 30 requests in flight as separate streams on **one HTTP/2 connection** over TCP.\n\n**Statement:** if a single TCP segment carrying part of one response is lost, only that response\'s stream is delayed; the data of the other 29 streams that has already arrived keeps being delivered to the application while the lost segment is retransmitted.',
    answer: false,
    explanation:
      'HTTP/2 streams are an application-layer concept. Underneath, all 30 streams are interleaved as frames into **one TCP byte stream**, and TCP guarantees in-order delivery of that byte stream. When a segment is lost, the receiving TCP stack holds back every byte that comes after the gap, whichever HTTP/2 stream it belongs to, until the retransmission arrives. All 30 streams stall together. This is **head-of-line blocking at the transport layer**.\n\nWhat HTTP/2 did remove is head-of-line blocking at the **HTTP layer**: in HTTP/1.1 a connection carries one response at a time, so a slow response blocks the requests behind it and browsers open about six connections per host to work around it. With HTTP/2, a slow response no longer blocks others, as long as the network delivers packets.\n\n**HTTP/3** addresses the remaining problem by replacing TCP with **QUIC** over UDP. QUIC implements streams in the transport itself: ordering and retransmission are per stream, so a lost packet delays only the streams whose data was in it. Congestion control is still per connection.\n\nA side effect worth knowing: on a lossy network, HTTP/1.1 with six connections can outperform HTTP/2 with one, because a loss stalls only one of the six.',
    productionImplications:
      'Inside a data centre, loss is rare and HTTP/2 or gRPC over a single connection behaves well. On mobile and long-haul links, transport head-of-line blocking is visible as correlated latency spikes across unrelated requests, and it is a main reason CDNs and browsers moved to HTTP/3. For service-to-service traffic the more common HTTP/2 problems are different: one long-lived connection pins all requests to a single backend behind a layer 4 load balancer, and the concurrent stream limit (often 100) queues requests invisibly. If you see all calls on a channel slow down together, check retransmissions before blaming the server.',
    misconceptions: [
      {
        claim: 'HTTP/2 multiplexing eliminates head-of-line blocking.',
        correction: 'It eliminates it at the HTTP layer. Over TCP, one lost segment still blocks every stream on the connection until it is retransmitted.',
      },
      {
        claim: 'HTTP/3 is HTTP/2 with a faster handshake.',
        correction: 'The main change is the transport: QUIC over UDP with independent streams, TLS 1.3 built in, and connections that survive a change of IP address.',
      },
    ],
    modelAnswer:
      'False. The streams are multiplexed onto one TCP connection, and TCP delivers a single ordered byte stream. If one segment is lost, the kernel cannot hand over anything after the gap, so all thirty streams wait for the retransmission, even those whose data has arrived. HTTP/2 only removed head-of-line blocking at the HTTP level, where in HTTP/1.1 one slow response held up the connection. HTTP/3 fixes the transport part by running over QUIC on UDP, where each stream is ordered and recovered independently, so a lost packet only delays the streams it carried.',
    followUps: [
      {
        prompt: 'Why is QUIC built on UDP instead of being a new transport protocol next to TCP and UDP?',
        difficulty: 'intermediate',
        keyPoints: [
          'Middleboxes, firewalls and NATs generally pass only TCP and UDP, so a new IP protocol number would not be deployable',
          'UDP adds almost nothing, which lets QUIC implement reliability, ordering and congestion control itself',
          'QUIC runs in user space, so it evolves with the application instead of with operating system kernels',
          'Most of the QUIC header is encrypted, which keeps middleboxes from depending on its details',
        ],
      },
      {
        prompt: 'What would make you keep HTTP/2 for internal service-to-service calls instead of moving to HTTP/3?',
        difficulty: 'advanced',
        keyPoints: [
          'Loss is rare on data centre networks, so transport head-of-line blocking seldom matters there',
          'QUIC costs more CPU per byte than kernel TCP with offloads in many deployments',
          'Tooling, proxies, service meshes and gRPC stacks are most mature on HTTP/2',
          'UDP may be rate limited or blocked on some paths, so a TCP fallback is needed anyway',
          'HTTP/3 pays off at the edge: mobile clients, lossy links, connection migration',
        ],
      },
    ],
    prerequisites: ['TCP reliable ordered delivery', 'HTTP/1.1 connection model'],
    versions: [
      { tech: 'HTTP/2', range: 'RFC 9113', note: 'Runs over TCP.' },
      { tech: 'HTTP/3', range: 'RFC 9114', note: 'Runs over QUIC (RFC 9000).' },
    ],
    references: [
      { title: 'RFC 9113: HTTP/2', url: 'https://www.rfc-editor.org/rfc/rfc9113', kind: 'spec' },
      { title: 'RFC 9114: HTTP/3', url: 'https://www.rfc-editor.org/rfc/rfc9114', kind: 'spec' },
      { title: 'RFC 9000: QUIC: A UDP-Based Multiplexed and Secure Transport', url: 'https://www.rfc-editor.org/rfc/rfc9000', kind: 'spec' },
    ],
    hints: ['At which layer do HTTP/2 streams exist, and what does TCP know about them?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'networking-transport-003',
    tags: ['keep-alive', 'connection-pool', 'load-balancer', 'idle-timeout', 'connection-reset'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Sporadic connection resets on calls through a load balancer',
    prompt:
      '`order-service` calls `pricing-service` through an internal layer 7 load balancer, `pricing-lb`, using a pooled HTTP/1.1 client. About 0.3% of calls fail with `Connection reset`, mostly at night when traffic is low. For the failed calls there is no entry in the `pricing-service` access log, and `pricing-lb` reports no 5xx responses.\n\nWhich explanation fits the evidence, and which change addresses it?',
    exhibits: [
      {
        id: 'settings',
        kind: 'table',
        title: 'Timeout settings',
        columns: ['Component', 'Setting', 'Value'],
        rows: [
          ['order-service HTTP client', 'Maximum pooled connections', '50'],
          ['order-service HTTP client', 'Close a pooled connection after it has been idle for', '300 s'],
          ['order-service HTTP client', 'Check a pooled connection before reuse', 'off'],
          ['pricing-lb', 'Idle timeout towards clients', '60 s'],
          ['pricing-service', 'Keep-alive timeout', '75 s'],
        ],
      },
      {
        id: 'client-log',
        kind: 'code',
        language: 'plaintext',
        title: 'order-service client log (debug, excerpt)',
        code: code`
          03:12:07.418 lease conn-17 (idle 4 s)    POST /prices -> 200 in 23 ms
          03:12:41.902 lease conn-09 (idle 38 s)   POST /prices -> 200 in 21 ms
          03:14:55.127 lease conn-22 (idle 133 s)  POST /prices -> failed in 1 ms: Connection reset
          03:14:55.131 lease conn-31 (idle 71 s)   POST /prices -> failed in 2 ms: Connection reset
          03:14:55.140 lease conn-04 (idle 12 s)   POST /prices -> 200 in 25 ms
          03:19:30.006 lease conn-17 (idle 62 s)   POST /prices -> failed in 1 ms: Connection reset
          03:19:30.019 lease conn-04 (idle 48 s)   POST /prices -> 200 in 22 ms
        `,
      },
    ],
    options: [
      {
        id: 'overload',
        text: '`pricing-service` is overloaded and resets connections. Add instances and raise its accept backlog.',
        rationale:
          'The failed requests never reach `pricing-service` (no access log entry), they fail within 1 to 2 ms, and they cluster in the quietest hours. None of that fits overload.',
      },
      {
        id: 'pool-exhausted',
        text: 'The pool of 50 connections is exhausted, so requests fail while waiting for a free connection. Increase the pool size.',
        rationale:
          'Pool exhaustion appears as a timeout while waiting to lease a connection, under high load. Here every failed call did lease a connection, and the failures occur when traffic is low.',
      },
      {
        id: 'stale-idle',
        text: 'The load balancer closes connections that are idle for 60 s, but the client keeps them for up to 300 s and reuses them unchecked. Make the client drop connections idle for less than 60 s, for example 45 s.',
        rationale:
          'Correct. Every failure is on a connection that was idle for more than 60 s, every success on one idle for less. The load balancer has already closed its side; the client only finds out when it writes the next request and gets a reset.',
      },
      {
        id: 'backend-keepalive',
        text: 'The keep-alive timeout of `pricing-service` (75 s) is longer than the load balancer\'s idle timeout (60 s). Lower it to 30 s so the server closes first.',
        rationale:
          'This would make things worse. The backend should keep connections open longer than the load balancer does; otherwise the load balancer reuses a connection the backend has just closed and returns 502 errors. The failing hop here is between the client and the load balancer.',
      },
      {
        id: 'tls-resumption',
        text: 'TLS session tickets expire after 60 s, forcing a renegotiation that the load balancer rejects. Extend the ticket lifetime.',
        rationale:
          'Ticket lifetime affects only whether a **new** connection can resume an earlier session. It does not invalidate an established connection, and a failed resumption falls back to a full handshake, not to a reset.',
      },
    ],
    answer: 'stale-idle',
    explanation:
      'Sort the log lines by idle time: 4, 12, 38 and 48 seconds succeed; 62, 71 and 133 seconds fail. The boundary is the load balancer\'s **60 second idle timeout**.\n\nWhen a keep-alive connection has carried no data for 60 s, the load balancer closes it. The client\'s pool does not look at idle sockets (the check before reuse is off) and is configured to keep them for 300 s, so it still considers the connection usable. On the next lease it writes a request into a connection whose peer has gone, and the answer is a TCP reset within a millisecond. The request never reaches `pricing-service`, and the load balancer has no HTTP response to count, which matches both observations. It happens at night because during the day connections are reused before they reach 60 s of idleness.\n\nThe rule for a chain of keep-alive hops: **the side that sends requests must give up an idle connection before the side that receives them does.**\n\n- client idle eviction (45 s) < load balancer idle timeout (60 s);\n- load balancer idle timeout towards the backend (60 s) < backend keep-alive timeout (75 s), which is already satisfied here.\n\nComplementary measures: validate connections that have been idle before reuse, set a maximum connection lifetime, and retry automatically on a reused-connection failure, but only for idempotent requests or when it is certain that no byte of the request was sent.',
    productionImplications:
      'This is one of the most common causes of low-rate, unexplained errors between services, and it survives for months because the rate is low, it disappears under load tests (connections never go idle) and it appears "random". The same mechanism exists with NAT gateways and firewalls that silently drop idle flows, where the symptom is a hang until the read timeout instead of a reset; TCP keep-alive probes or a shorter client idle timeout address that variant. It applies equally to database connection pools: the pool\'s maximum lifetime and idle timeout must be shorter than any timeout enforced by the database, a proxy or the network in between. Document timeouts per hop and review them whenever a load balancer or proxy is introduced or replaced.',
    misconceptions: [
      {
        claim: 'A connection in the pool is a working connection.',
        correction: 'The pool knows a connection was healthy when it was returned. The peer or a device on the path can close it while it sits idle, and the client notices only on the next read or write unless it checks.',
      },
      {
        claim: 'Retrying on connection reset is always safe because the request was not processed.',
        correction: 'On a stale connection the request usually was not processed, but a reset can also arrive after the server received and started the request. Automatic retry is safe only for idempotent requests.',
      },
      {
        claim: 'Longer keep-alive timeouts everywhere reduce errors.',
        correction: 'What matters is the order of timeouts along the path: each sender must time out before its receiver. Raising one side alone can create this problem.',
      },
    ],
    modelAnswer:
      'The log lines give it away when I look at idle time: connections idle for under sixty seconds work, those idle for more fail within a millisecond with a reset. Sixty seconds is the load balancer\'s idle timeout. The client keeps idle connections for five minutes and does not check them before reuse, so it writes into a connection the load balancer has already closed. That explains why the backend never sees the request, why the load balancer counts no 5xx, and why it happens at night when connections sit idle. I would set the client to evict idle connections well under sixty seconds, say forty-five, enable validation after inactivity, and allow one automatic retry on a reused connection for idempotent calls only. And I would write down the rule: the sending side times out before the receiving side on every hop. The backend at seventy-five seconds behind a sixty second load balancer is already correct.',
    followUps: [
      {
        prompt: 'After the fix, the load balancer itself starts returning occasional 502 responses for requests to one backend pool. Which timeout relationship do you check?',
        difficulty: 'advanced',
        keyPoints: [
          'The same race one hop further: the backend closes idle keep-alive connections before the load balancer does',
          'The load balancer forwards a request on a connection the backend has just closed and reports 502',
          'Backend keep-alive timeout must exceed the load balancer\'s idle timeout towards backends, with margin',
          'Also check backends that close connections after a fixed number of requests, and deployments that stop pods without draining',
        ],
      },
      {
        prompt: 'A service resolves a hostname once at startup and keeps its connection pool for days. The target fails over to a new IP address through DNS. What happens, and how do you design for it?',
        difficulty: 'advanced',
        keyPoints: [
          'Existing pooled connections stay attached to the old address; DNS is consulted only when a new connection is opened',
          'The JVM and some clients also cache resolved addresses, sometimes for longer than the record\'s TTL',
          'Recursive resolvers serve the old answer until the TTL expires, so failover time is at least TTL plus client caching plus connection lifetime',
          'Design: bounded connection lifetime, honour TTL in the client, fail fast with connect timeouts, and prefer a stable virtual address or load balancer for fast failover',
        ],
      },
    ],
    prerequisites: ['HTTP keep-alive', 'Connection pooling', 'TCP connection teardown'],
    versions: [{ tech: 'HTTP', range: '1.1 and 2', note: 'The idle-timeout ordering rule applies to any persistent connection through an intermediary.' }],
    references: [
      { title: 'RFC 9112: HTTP/1.1, Persistence and Retrying Requests', url: 'https://www.rfc-editor.org/rfc/rfc9112', kind: 'spec', locator: 'Sections 9.3 and 9.3.1' },
      { title: 'RFC 9110: HTTP Semantics, Idempotent Methods', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec', locator: 'Section 9.2.2' },
    ],
    hints: ['Group the log lines by how long the connection had been idle.', 'Which component has a timeout that separates the successes from the failures?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
