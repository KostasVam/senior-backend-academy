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
        text: '`pricing-service` is overloaded and resets connections under load. Add instances and raise its accept backlog.',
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
        text: 'The load balancer closes connections idle for 60 s, but the client reuses them unchecked for up to 300 s. Make the client drop connections idle for 45 s.',
        rationale:
          'Correct. Any idle limit below 60 s works. Every failure is on a connection that was idle for more than 60 s, every success on one idle for less. The load balancer has already closed its side; the client only finds out when it writes the next request and gets a reset.',
      },
      {
        id: 'backend-keepalive',
        text: 'The keep-alive timeout of `pricing-service` (75 s) is longer than the load balancer\'s idle timeout (60 s). Lower it to 30 s so the server closes first.',
        rationale:
          'This would make things worse. The backend should keep connections open longer than the load balancer does; otherwise the load balancer reuses a connection the backend has just closed and returns 502 errors. The failing hop here is between the client and the load balancer.',
      },
      {
        id: 'tls-resumption',
        text: 'TLS session tickets expire after 60 s, forcing a renegotiation that the load balancer rejects. Extend the ticket lifetime beyond 60 s.',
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
  {
    id: 'networking-transport-004',
    tags: ['tcp', 'time-wait', 'ephemeral-ports', 'connection-pooling', 'linux'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'New outbound connections per second before local ports run out',
    prompt:
      'A batch worker on Linux calls one downstream endpoint, `10.20.0.15:443`, opening a **new TCP connection for every request** and **closing it itself** after reading the response. The kernel settings are the defaults: `net.ipv4.ip_local_port_range = 32768 60999`, `net.ipv4.tcp_tw_reuse = 2` (reuse only for loopback), and the fixed TIME-WAIT duration of **60 seconds**. The worker uses one local IP address.\n\nAt a steady rate, roughly how many new connections per second to that endpoint can the worker open before `connect()` starts failing with `EADDRNOTAVAIL` (Cannot assign requested address)?',
    unit: 'connections/second',
    expected: 470,
    fullWithinPct: 5,
    partialWithinFactor: 1.5,
    explanation:
      'A TCP connection is identified by its 4-tuple: local IP, local port, remote IP, remote port. To one remote endpoint, from one local IP, only the local port varies.\n\n1. Ports available: 60,999 − 32,768 + 1 = **28,232**.\n2. The side that closes a connection first (the *active closer*, here the worker) keeps it in **TIME-WAIT** for 60 seconds, so that delayed segments of the old connection cannot be mistaken for a new one with the same 4-tuple. During that time the 4-tuple, and so the local port, cannot be reused for that endpoint.\n3. Each new connection therefore occupies a port for at least 60 seconds after it closes: 28,232 / 60 ≈ **470 new connections per second** at steady state.\n\nAbove that rate the free ports run out and `connect()` fails, although the worker and the downstream service are both idle. The limit is per destination: connections to other remote addresses can reuse the same local ports, because their 4-tuples differ.\n\nThe usual remedy is not kernel tuning but **connection reuse**: a keep-alive pool turns thousands of requests per second into a handful of long-lived connections and also saves the TCP and TLS handshakes.',
    productionImplications:
      'This failure appears in batch jobs, health checkers and services whose HTTP client was created per request or configured without keep-alive, typically after a traffic increase. Watch the TIME-WAIT count (`ss -s` or `ss -tan state time-wait | wc -l`) and the rate of new connections per destination. If connection reuse is impossible, the options are more local IP addresses or destination addresses, a wider port range, or enabling `tcp_tw_reuse` for outgoing connections, which relies on TCP timestamps; change it only with a clear reason. Behind a NAT gateway the same exhaustion happens at the gateway, where many hosts share its ports.',
    misconceptions: [
      {
        claim: 'Lowering net.ipv4.tcp_fin_timeout shortens TIME-WAIT.',
        correction:
          'tcp_fin_timeout controls how long an orphaned connection stays in FIN-WAIT-2. On Linux the TIME-WAIT duration is a compile-time constant of 60 seconds.',
      },
      {
        claim: 'TIME-WAIT is a sign of a bug and should be eliminated.',
        correction:
          'It is a required part of TCP that protects new connections from stray segments of old ones. The problem is only creating and closing connections at a high rate to the same destination.',
      },
      {
        claim: 'The server, not the client, holds TIME-WAIT.',
        correction: 'Whichever side closes first holds it. With HTTP keep-alive disabled, that can be either side depending on who closes.',
      },
    ],
    modelAnswer:
      'To one destination from one local IP only the local port varies, and the default range gives about twenty-eight thousand ports. Because the worker closes each connection, it holds each one in TIME-WAIT for sixty seconds, during which that port cannot be reused for the same destination. So the steady-state ceiling is twenty-eight thousand divided by sixty, about 470 new connections a second. Beyond that, connect fails with cannot assign requested address. The real fix is connection reuse with a keep-alive pool, which also removes a TCP and TLS handshake per request; kernel tweaks are a last resort.',
    followUps: [
      {
        prompt: 'The worker is changed to use a connection pool of 20 keep-alive connections. What happens to the TIME-WAIT count and to latency?',
        difficulty: 'intermediate',
        keyPoints: [
          'New connections drop to almost none, so TIME-WAIT entries disappear apart from occasional pool turnover',
          'Each request saves the TCP handshake and the TLS handshake, at least one or two round trips',
          'Throughput per connection is limited by request latency (Little\'s law), so the pool size must match rate × latency',
        ],
      },
      {
        prompt: 'Two hundred hosts reach the internet through one NAT gateway with one public IP. Why can they hit the same limit, and what changes it?',
        difficulty: 'advanced',
        keyPoints: [
          'The gateway rewrites source addresses, so all hosts share its port space towards each destination',
          'High rates of short connections to one popular destination exhaust the gateway\'s ports',
          'More public IPs on the gateway, connection reuse in the clients, or private connectivity to the destination',
          'Monitor port allocation errors on the gateway',
        ],
      },
    ],
    prerequisites: ['TCP connection lifecycle', 'Connection pooling'],
    versions: [{ tech: 'Linux', range: 'current kernels', note: 'Default ip_local_port_range is 32768 to 60999; tcp_tw_reuse defaults to 2 (loopback only); TIME-WAIT lasts 60 seconds.' }],
    references: [
      { title: 'Linux kernel documentation: IP Sysctl (ip_local_port_range, tcp_tw_reuse)', url: 'https://docs.kernel.org/networking/ip-sysctl.html', kind: 'official' },
      { title: 'RFC 9293: Transmission Control Protocol (TCP)', url: 'https://www.rfc-editor.org/rfc/rfc9293', kind: 'spec', locator: 'Section 3.3.2, State Machine Overview (TIME-WAIT)' },
    ],
    hints: ['How many local ports are in the default range?', 'How long does each closed connection keep its port unusable for the same destination?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-transport-005',
    tags: ['dns', 'connection-pooling', 'keep-alive', 'migration', 'jvm'],
    difficulty: 'foundational',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Traffic that keeps reaching the old address after a DNS change',
    prompt:
      'At 09:00 the team changes the A record of `inventory.internal.example` (TTL 60 seconds) from the old VM `10.0.1.15` to a new VM `10.0.2.40`. The old VM is left running. `cart-service` is a long-running JVM service that calls inventory directly, without a load balancer, through a pooled HTTP client with keep-alive.\n\nObservations at 11:00:\n\n- About 40% of inventory requests from `cart-service` still arrive at the old VM.\n- `dig inventory.internal.example` on the `cart-service` hosts returns `10.0.2.40`.\n- The client\'s connection log shows that every connection opened after 09:01 went to `10.0.2.40`.\n- Instances of `cart-service` started after 09:00 send nothing to the old VM.\n\nWhich explanation fits all of the observations?',
    options: [
      {
        id: 'pooled',
        text: 'Connections opened before the change are still in the pool and are reused; the name is resolved only when a new connection is opened.',
        rationale:
          'Correct. DNS maps a name to an address at connection time. A busy keep-alive connection can live for hours, and nothing in it refers to the name again, so existing connections keep going to the old VM while every new one goes to the new address.',
      },
      {
        id: 'jvm-forever',
        text: 'The JVM caches successful DNS lookups forever by default, so the old instances will use the old address until they restart.',
        rationale:
          'Wrong. The connection log shows that new connections from the same processes already go to the new address, so the processes did re-resolve. Without a security manager, the JVM caches lookups for a finite, implementation-specific time.',
      },
      {
        id: 'resolver-ttl',
        text: 'The DNS resolver on the hosts ignores the 60-second TTL and still hands out the old address for part of the lookups.',
        rationale:
          'Wrong. `dig` on the same hosts returns the new address, and every connection opened after 09:01 used it, so name resolution is already correct.',
      },
      {
        id: 'round-robin',
        text: 'Both addresses are still published, and the client picks between them round-robin, which explains the 40% share.',
        rationale:
          'Wrong. The record was changed, not extended, `dig` returns one address, and new connections never go to the old one. A round-robin record would also send new connections to both.',
      },
    ],
    answer: 'pooled',
    explanation:
      'DNS is consulted when a client needs an address, which for TCP means when it opens a connection. After that, the connection is just a 4-tuple of addresses and ports; the name plays no further part. A pool with keep-alive keeps connections as long as they are used regularly and not closed by either side, so a service with steady traffic can keep connections for hours or days.\n\nThe evidence separates the explanations: name resolution is correct (`dig`), the processes do re-resolve (new connections use the new address), and fresh processes have no old connections at all. The only thing left that points at the old VM is connections that existed before the change. As they are closed over time, for example by idle timeouts or errors, the share falls, but on a busy service that can take a very long time.',
    productionImplications:
      'Before decommissioning an address behind a DNS name, assume clients will keep existing connections. Options: set a maximum connection lifetime in the client pools (many HTTP and database pools support it), have the old server close connections gracefully (for HTTP/1.1 `Connection: close`, for HTTP/2 a GOAWAY frame) so clients reconnect and re-resolve, or put a load balancer in front so the address does not change. Watch connection counts on the old host before switching it off rather than relying on the TTL.',
    misconceptions: [
      {
        claim: 'Once the TTL has expired, all clients use the new address.',
        correction:
          'TTL controls how long an answer may be cached. It does not affect connections that are already open, which keep using the address they were opened to.',
      },
      {
        claim: 'The JVM never refreshes DNS by default.',
        correction:
          'It caches forever only when a security manager is installed. Otherwise it caches for a finite period, and networkaddress.cache.ttl configures it explicitly.',
      },
    ],
    modelAnswer:
      'Name resolution is clearly fine: dig returns the new address and every connection opened after the change goes there. What still reaches the old VM is connections that were opened before nine o\'clock and are kept alive in the pool. DNS is only consulted when a connection is opened, so a busy pooled connection can stay on the old address for hours. I would fix it with a maximum connection lifetime in the pool, or by having the old server close its connections gracefully so clients reconnect and resolve again.',
    followUps: [
      {
        prompt: 'How would you make future migrations of this kind finish within minutes?',
        difficulty: 'intermediate',
        keyPoints: [
          'Configure a maximum connection lifetime or time-to-live in client pools, for example a few minutes',
          'Have the old server stop accepting new requests and close idle connections, using Connection: close or GOAWAY',
          'Or route through a stable load balancer or service address so the client\'s target does not change',
          'Verify with connection counts on the old host, not by waiting for the TTL',
        ],
      },
      {
        prompt: 'A team sets networkaddress.cache.ttl=0 in the JVM to fix this. What do you tell them?',
        difficulty: 'advanced',
        keyPoints: [
          'It does not affect connections already open, which is the actual cause here',
          'It makes every new connection perform a lookup, which adds latency and load on DNS',
          'A short positive TTL, such as the default or a few seconds, plus a pool connection lifetime is the better pair',
        ],
      },
    ],
    prerequisites: ['DNS resolution and TTL', 'HTTP keep-alive and connection pools'],
    versions: [{ tech: 'Java', range: '17+', note: 'Without a security manager, successful lookups are cached for an implementation-specific period unless networkaddress.cache.ttl is set.' }],
    references: [
      { title: 'Java SE 21 API: java.net.InetAddress (InetAddress Caching)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/net/InetAddress.html', kind: 'official' },
      { title: 'RFC 1035: Domain Names, Implementation and Specification', url: 'https://www.rfc-editor.org/rfc/rfc1035', kind: 'spec', locator: 'Section 3.2.1, Format (TTL field)' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-transport-006',
    tags: ['tcp', 'framing', 'byte-stream', 'protocol-design'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Two writes on a TCP socket and what the receiver reads',
    prompt:
      'A client writes two 100-byte messages to a connected TCP socket with two separate `write` calls, and no packets are lost.\n\n**Statement:** TCP delivers the data so that the receiving application gets exactly two reads of 100 bytes each, one per message, in the original order.',
    answer: false,
    explanation:
      'TCP provides an ordered, reliable **byte stream**, not a sequence of messages. It guarantees that the bytes arrive in order and without gaps; it says nothing about how they are grouped into reads.\n\nThe sender\'s kernel may combine both writes into one segment (Nagle\'s algorithm, or simply because the application wrote faster than the network sent), a segment may be split by the path MTU, and the receiver\'s kernel may hold data from several segments in its buffer before the application reads. So the receiver can see one read of 200 bytes, reads of 150 and 50, or any other split that preserves the order.\n\nThe order part of the statement is true; the "exactly two reads of 100 bytes" part is false. Message boundaries must be defined by the application protocol: a length prefix (as in HTTP/2 frames, gRPC messages and most binary protocols), a delimiter (as in HTTP/1.1 header lines) or a fixed size.',
    productionImplications:
      'Code that assumes one read equals one message works on a developer laptop, where reads often line up with writes, and then fails under load or across real networks with corrupted or truncated messages. Custom TCP protocols need explicit framing and a read loop that accumulates bytes until a full frame is available. Prefer established protocols and libraries that already do this. UDP, by contrast, preserves datagram boundaries but not order or delivery.',
    misconceptions: [
      {
        claim: 'Each send on a TCP socket arrives as one packet and one receive.',
        correction: 'TCP may merge or split writes freely. Only the order of bytes is preserved.',
      },
      {
        claim: 'Disabling Nagle\'s algorithm with TCP_NODELAY preserves message boundaries.',
        correction:
          'It reduces coalescing on the sending side, but segments can still be split or merged in the receiver\'s buffer. Framing is still required.',
      },
    ],
    modelAnswer:
      'False. TCP is a byte stream: it guarantees order and completeness of bytes, not message boundaries. The two writes can be merged into one segment, split by the path, or accumulated in the receive buffer, so the receiver may read 200 bytes at once or 150 and then 50. The application protocol has to frame messages, usually with a length prefix or a delimiter, and the reader loops until it has a complete frame.',
    followUps: [
      {
        prompt: 'Design the framing for a simple binary request protocol over TCP. What do you include, and what attacks or bugs do you guard against?',
        difficulty: 'intermediate',
        keyPoints: [
          'A fixed-size header with a length field, then the payload; possibly a version and a type field',
          'A maximum frame size, checked before allocating, so a bogus length cannot exhaust memory',
          'A read loop that handles partial headers and payloads',
          'Timeouts for incomplete frames, so slow or stalled senders cannot hold resources forever',
        ],
      },
    ],
    prerequisites: ['TCP basics'],
    versions: [],
    references: [
      { title: 'RFC 9293: Transmission Control Protocol (TCP)', url: 'https://www.rfc-editor.org/rfc/rfc9293', kind: 'spec', locator: 'Section 2.2, Key TCP Concepts' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'networking-transport-007',
    tags: ['timeouts', 'http-clients', 'connection-pooling', 'deadlines', 'load-balancers'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching client-side timeouts to the failures they bound',
    prompt:
      'A service calls a downstream API through a pooled HTTP client. Match each requirement with the client-side setting that addresses it **most directly**. Two settings are not used.',
    left: [
      { id: 'host-down', text: 'When the downstream host is unreachable and SYN packets get no answer, the call should fail within 1 second instead of waiting for the operating system\'s retransmission limit.' },
      { id: 'stall', text: 'A large export download sometimes stalls in the middle for minutes. Stalls should be detected after 10 seconds without data, without limiting how long a healthy download may take.' },
      { id: 'budget', text: 'The caller has 800 ms left of its own latency budget, and the call, including any retries, must be abandoned once that time is used.' },
      { id: 'lb-idle', text: 'The load balancer silently drops connections idle for 350 seconds, and requests sent on such a connection fail with a reset.' },
      { id: 'pool-wait', text: 'When all pooled connections are busy, threads should fail fast instead of queueing for a connection indefinitely.' },
    ],
    right: [
      { id: 'connect', text: 'Connect timeout' },
      { id: 'read', text: 'Read (socket inactivity) timeout' },
      { id: 'deadline', text: 'Overall request deadline, propagated to retries' },
      { id: 'idle', text: 'Pool idle timeout shorter than the load balancer\'s idle timeout' },
      { id: 'acquire', text: 'Connection acquisition timeout on the pool' },
      { id: 'dns-ttl', text: 'DNS cache TTL in the client' },
      { id: 'tls-session', text: 'TLS session ticket lifetime' },
    ],
    pairs: {
      'host-down': 'connect',
      stall: 'read',
      budget: 'deadline',
      'lb-idle': 'idle',
      'pool-wait': 'acquire',
    },
    explanation:
      'A call goes through phases, and each phase can hang for a different reason, so clients expose several timeouts.\n\n- **Connect timeout** bounds establishing the TCP connection (and, in some clients, the TLS handshake). Without it an unreachable host costs the kernel\'s SYN retransmission time, which on Linux defaults to more than a minute.\n- **Read timeout** is usually an *inactivity* limit: the maximum time between two successive reads of data. It catches a stalled transfer while letting a long but progressing download continue.\n- **Overall deadline** bounds the whole operation, including retries and waiting. It is the only setting that directly expresses "I have 800 ms left"; read and connect timeouts apply per attempt and per phase and can add up to much more.\n- **Pool idle timeout** closes connections that have been idle for a while. If it is shorter than the idle timeout of the load balancer or firewall, the client discards connections before the middlebox silently forgets them, so requests are not sent into dead connections.\n- **Connection acquisition timeout** bounds waiting for a free connection from the pool, so pool exhaustion turns into fast errors instead of piled-up threads.\n\nThe DNS TTL and the TLS session ticket lifetime are real settings but do not bound any of these waits.',
    productionImplications:
      'A client with only a connect timeout, or with defaults that are infinite, turns every slow dependency into thread exhaustion in the caller. Set all of these deliberately, derive the per-attempt values from the overall deadline, and propagate the remaining deadline downstream (gRPC does this with deadlines; with HTTP it is often a header) so that work nobody is waiting for gets cancelled. Log which timeout fired: a connect timeout points at reachability, a read timeout at a slow server, an acquisition timeout at your own pool sizing.',
    misconceptions: [
      {
        claim: 'A read timeout of 2 seconds means a call can never take more than 2 seconds.',
        correction:
          'Most read timeouts measure inactivity between reads, so a slow trickle of data can run far longer. Retries multiply it too. Only an overall deadline bounds total time.',
      },
      {
        claim: 'One timeout setting is enough for an HTTP client.',
        correction:
          'Connect, read, pool acquisition and idle eviction protect against different failures. Leaving any one unset leaves a way for calls to hang or fail.',
      },
    ],
    modelAnswer:
      'The unreachable host is the connect timeout. The stalled download is a read timeout, because it measures time without data, so healthy long downloads still finish. The 800 milliseconds left in my budget is an overall deadline that covers retries, which none of the per-phase timeouts does. The load balancer dropping idle connections is fixed by making the pool\'s idle timeout shorter than the balancer\'s, so I close connections first. And threads waiting for a busy pool need an acquisition timeout. In practice I derive the per-phase values from the overall deadline and log which one fired.',
    followUps: [
      {
        prompt: 'The overall deadline is 800 ms and you allow one retry. How would you set the per-attempt timeout, and what else must the retry respect?',
        difficulty: 'advanced',
        keyPoints: [
          'Per-attempt timeout below half the budget minus backoff, for example around 350 ms, or computed from the remaining deadline at each attempt',
          'Base it on the downstream latency distribution, a little above its p99',
          'Retry only idempotent requests or those with an idempotency key, and only on retryable failures',
          'Respect a retry budget so retries cannot multiply load during an outage',
        ],
      },
    ],
    prerequisites: ['HTTP connection pooling', 'TCP connection establishment'],
    versions: [],
    references: [
      { title: 'Java SE 21 API: java.net.http.HttpClient.Builder (connectTimeout)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpClient.Builder.html', kind: 'official' },
      { title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures', url: 'https://sre.google/sre-book/addressing-cascading-failures/', kind: 'book' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'networking-transport-008',
    tags: ['java-httpclient', 'connection-pooling', 'timeouts', 'http-clients'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A pricing client that handshakes on every call and can hang',
    prompt:
      '`quote-service` calls `pricing-service` with the class below (Java 21, `java.net.http`). In production two things are observed:\n\n1. The load balancer in front of `pricing-service` reports a new TCP connection and TLS handshake for almost every request.\n2. During an incident in which `pricing-service` accepted connections but stopped responding, request threads of `quote-service` stayed blocked in `fetchPrice` until the pods were restarted.\n\nSelect the lines that cause these two problems. `baseUri` ends with a slash.',
    snippet: {
      language: 'java',
      code: `package com.example.quotes;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

public class PricingClient {

    private final URI baseUri;

    public PricingClient(URI baseUri) {
        this.baseUri = baseUri;
    }

    public String fetchPrice(String sku) throws IOException, InterruptedException {
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(200))
                .build();
        URI uri = baseUri.resolve("prices/" + sku);
        HttpRequest request = HttpRequest.newBuilder(uri).header("Accept", "application/json").build();
        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IOException("pricing-service returned " + response.statusCode());
        }
        return response.body();
    }
}`,
    },
    answer: [19, 23],
    lineNotes: {
      '20': 'The connect timeout is reasonable, but it only bounds establishing a new connection. In the incident the connections were accepted, so it never fired. It is not the cause of either symptom.',
      '21': 'Part of the client construction that starts on line 19; the problem is where the client is built, not this call.',
      '22': 'Resolving a relative path against a base URI that ends with a slash produces the intended URL.',
      '24': 'A blocking send is acceptable for this design; it would be bounded if the request had a timeout.',
    },
    explanation:
      '**Line 19** builds a new `HttpClient` on every call. An `HttpClient` owns its connection pool, and the JDK documentation notes that pools are typically not shared between instances, so creating a client per operation prevents connection reuse. Every call pays a TCP handshake and a TLS handshake, and each client also carries its own internal resources until it is garbage collected (since Java 21 it can be closed explicitly). The client is thread-safe and meant to be built once and shared, for example as a field built in the constructor.\n\n**Line 23** builds the request without `.timeout(...)`. For `HttpRequest.Builder.timeout`, the documentation states that not setting a timeout has the same effect as an infinite duration: `send` blocks until a response arrives. The connect timeout on line 20 does not help when the server accepts the connection and then does not answer, and it has no effect at all when a pooled connection is reused. Adding, for example, `.timeout(Duration.ofMillis(300))` makes `send` throw `HttpTimeoutException` instead of holding the thread.\n\nA corrected version moves the client into a field and adds a request timeout derived from the caller\'s latency budget.',
    productionImplications:
      'Per-call clients are a common cause of high latency, CPU spent on TLS, TIME-WAIT build-up and port exhaustion under load; check for them whenever new-connection rates equal request rates. Missing response timeouts turn a hung dependency into an outage of every caller, because blocked threads accumulate until the pool or memory is exhausted. In code review, look for one long-lived client per downstream, explicit connect and request timeouts, and a metric for timeouts per dependency. With virtual threads, blocked calls no longer exhaust platform threads, but they still hold memory, connections and the caller\'s request open forever.',
    misconceptions: [
      {
        claim: 'A connect timeout bounds the whole HTTP call.',
        correction:
          'It covers only establishing a new connection. Waiting for the response needs a request or read timeout, and on a reused connection the connect timeout does not apply at all.',
      },
      {
        claim: 'Creating an HTTP client per request is harmless because the objects are lightweight.',
        correction:
          'The client holds the connection pool. A new client per request means a new connection and TLS handshake per request, plus per-client resources.',
      },
    ],
    modelAnswer:
      'Line 19 creates a new HttpClient for every call. The client owns the connection pool, so nothing is ever reused and each request does a TCP and TLS handshake, which is exactly what the load balancer reports. The client should be built once and shared. Line 23 builds the request without a timeout, and the JDK treats that as infinite, so when pricing accepted connections but never answered, send blocked forever. The connect timeout on line 20 does not cover that case. I would add a request timeout from the latency budget, for example three hundred milliseconds.',
    followUps: [
      {
        prompt: 'After the fix, pricing-service is scaled from 3 to 9 instances, but the new instances get almost no traffic from quote-service. Why might that be, and what do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'A shared client keeps long-lived connections, and with HTTP/2 multiplexes all requests over few of them',
          'Connections were established before the new instances existed, so a connection-level balancer never sends them traffic',
          'Limit connection lifetime so clients reconnect periodically, or balance per request with an L7 load balancer or client-side balancing',
        ],
      },
    ],
    prerequisites: ['HTTP keep-alive', 'Java HttpClient basics'],
    versions: [{ tech: 'Java', range: '11+', note: 'java.net.http.HttpClient is standard since Java 11; it implements AutoCloseable since Java 21.' }],
    references: [
      { title: 'Java SE 21 API: java.net.http.HttpClient', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpClient.html', kind: 'official' },
      { title: 'Java SE 21 API: java.net.http.HttpRequest.Builder (timeout)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpRequest.Builder.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-transport-009',
    tags: ['grpc', 'http2', 'load-balancing', 'kubernetes', 'long-lived-connections'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'New gRPC server pods that receive no traffic after scaling out',
    prompt:
      '`order-service` (4 pods, grpc-java with default channel settings) calls `pricing-service` over gRPC through a Kubernetes ClusterIP Service, using the target `pricing:9090`. Under rising load `pricing-service` is scaled from 3 to 6 pods. Twenty minutes later the per-pod metrics look like the table below, and `order-service` latency is still high.\n\nWhich explanation and change fit the evidence?',
    exhibits: [
      {
        id: 'pods',
        kind: 'table',
        title: 'pricing-service pods, 20 minutes after scaling',
        columns: ['Pod', 'Ready', 'Age', 'gRPC requests/s', 'Open TCP connections', 'CPU'],
        rows: [
          ['pricing-7f9c-a', 'true', '6d', 1460, 2, '93%'],
          ['pricing-7f9c-b', 'true', '6d', 1510, 1, '95%'],
          ['pricing-7f9c-c', 'true', '6d', 1430, 1, '92%'],
          ['pricing-7f9c-d', 'true', '21m', 0, 0, '3%'],
          ['pricing-7f9c-e', 'true', '21m', 0, 0, '3%'],
          ['pricing-7f9c-f', 'true', '21m', 0, 0, '2%'],
        ],
        caption: 'All six pods are listed as ready endpoints of the Service.',
      },
    ],
    options: [
      {
        id: 'l4-long-lived',
        text: 'The Service balances TCP connections, not requests, and each client keeps one long-lived HTTP/2 connection. Balance per request, for example with an L7 proxy.',
        rationale:
          'Correct. Client-side round robin over a headless Service also balances per request, and a maximum connection age on the server makes clients reconnect. kube-proxy picks a backend when a connection is opened. The four clients opened their connections days ago and multiplex every RPC over them, so the new pods are never chosen. Per-request balancing fixes the distribution; a maximum connection age makes clients reconnect periodically and pick up new pods.',
      },
      {
        id: 'readiness',
        text: 'The new pods are failing their readiness checks, so Kubernetes keeps them out of the Service endpoints. Fix the readiness probe so they are added to the Service.',
        rationale:
          'Wrong. The table shows them ready, so they are endpoints of the Service. They are eligible; no connection has been made to them.',
      },
      {
        id: 'warmup',
        text: 'kube-proxy weights endpoints by age to protect new pods, and the new pods will reach their full share after a warm-up period of about an hour.',
        rationale:
          'Wrong. kube-proxy has no age-based weighting. New connections are spread across ready endpoints, but no new connections are being made.',
      },
      {
        id: 'hpa-clients',
        text: 'The four order-service pods are the bottleneck; scaling order-service to 8 pods would spread calls evenly across all six pricing pods.',
        rationale:
          'Wrong as an explanation and unreliable as a fix. New client pods would open new connections, which may land on the new servers, but distribution would still be decided per connection and by chance, and the old servers would stay overloaded.',
      },
    ],
    answer: 'l4-long-lived',
    explanation:
      'gRPC runs on HTTP/2, which multiplexes many concurrent calls over one long-lived TCP connection. grpc-java\'s default load-balancing policy, `pick_first`, connects to one address and sends everything there; with a ClusterIP target, DNS returns the single virtual IP of the Service anyway.\n\nA ClusterIP Service is load-balanced by kube-proxy at layer 4: when a TCP connection is opened, it is assigned to one ready endpoint, and stays there. The four client connections were opened days ago, which matches the old pods having one or two connections each and the new pods none. Scaling out the servers changes nothing for existing connections, so the new pods sit idle while the old ones run at more than 90% CPU.\n\nFixes, from most to least common:\n\n- **Client-side balancing**: point the channel at a headless Service (`dns:///pricing-headless:9090`), which returns all pod IPs, and use the `round_robin` policy, so the client keeps a connection to every pod and spreads calls across them.\n- **An L7 proxy or service mesh** that terminates HTTP/2 and balances each request.\n- **A maximum connection age** on the server (gRPC\'s server-side connection management), which sends GOAWAY periodically so clients reconnect and are redistributed. On its own it rebalances slowly; with round robin it also refreshes the set of addresses.',
    productionImplications:
      'Any protocol with long-lived multiplexed connections (gRPC, HTTP/2, many database drivers) behaves this way behind connection-level balancers, and autoscaling then appears not to work. Watch per-pod request rates, not only the Service total, after scaling. With client-side balancing, DNS refresh intervals and address-change handling matter, and very large client fleets multiply the number of connections per server. Server-side maximum connection age with a grace period is a cheap safeguard even when a mesh is used.',
    misconceptions: [
      {
        claim: 'A Kubernetes Service spreads requests evenly across its pods.',
        correction:
          'A ClusterIP Service spreads connections. With long-lived, multiplexed connections, request distribution follows wherever the few connections happened to land.',
      },
      {
        claim: 'HTTP/2 connection reuse is always good for load distribution.',
        correction:
          'It is good for latency and efficiency, but it concentrates traffic. It has to be paired with request-level balancing or periodic reconnection.',
      },
    ],
    modelAnswer:
      'The new pods are ready but have zero connections, which points at connection-level balancing. A ClusterIP Service picks a backend per TCP connection, and gRPC sends every call over one long-lived HTTP/2 connection per client, using pick-first by default. The four clients connected days ago, so all traffic stays on the three old pods. I would switch the clients to round robin over a headless Service, so they connect to every pod, or put an L7 proxy or mesh in front, and I would set a maximum connection age on the server so connections are recycled and new pods pick up traffic after scaling.',
    followUps: [
      {
        prompt: 'With round robin over a headless Service, how do clients learn about pods added later, and what can still go wrong?',
        difficulty: 'advanced',
        keyPoints: [
          'The DNS resolver re-resolves periodically or when connections fail, so new pod IPs appear after a delay',
          'A maximum connection age on the server forces reconnections, which also trigger re-resolution',
          'Removed pods must drain gracefully, sending GOAWAY, so in-flight calls are not cut off',
          'Each client holds a connection to every pod, which grows as clients times servers',
        ],
      },
    ],
    prerequisites: ['HTTP/2 multiplexing', 'Kubernetes Services'],
    versions: [
      { tech: 'gRPC', range: 'grpc-java current releases', note: 'Default load-balancing policy is pick_first; round_robin must be configured.' },
      { tech: 'Kubernetes', range: 'current releases', note: 'ClusterIP Services are balanced per connection by kube-proxy.' },
    ],
    references: [
      { title: 'gRPC blog: gRPC Load Balancing', url: 'https://grpc.io/blog/grpc-load-balancing/', kind: 'official' },
      { title: 'gRPC proposal A9: Server-side Connection Management', url: 'https://github.com/grpc/proposal/blob/master/A9-server-side-conn-mgt.md', kind: 'spec' },
      { title: 'Kubernetes documentation: Service', url: 'https://kubernetes.io/docs/concepts/services-networking/service/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-transport-010',
    tags: ['http2', 'goaway', 'graceful-shutdown', 'retries', 'grpc'],
    difficulty: 'expert',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'GOAWAY, refused streams and safe retries during a server shutdown',
    prompt:
      'A server speaking HTTP/2 (RFC 9113) is shut down during a rolling deployment while clients have requests in flight, including non-idempotent `POST` requests. Which statements are **correct** according to RFC 9113? Select all that apply.',
    options: [
      {
        id: 'no-new-streams',
        text: 'After receiving GOAWAY, a client must not open new streams on that connection, but may open a new connection.',
        rationale:
          'Correct. The RFC states that receivers of GOAWAY must not open additional streams on the connection, although a new connection can be established for new streams.',
      },
      {
        id: 'higher-retry',
        text: 'Requests on streams above the last stream identifier in the GOAWAY were not processed and may be retried on a new connection, even `POST` requests.',
        rationale:
          'Correct. Section 8.7 says requests on streams numbered above the last stream identifier are guaranteed to be safe to retry, and that unprocessed requests may be retried automatically even with non-idempotent methods.',
      },
      {
        id: 'lower-failed',
        text: 'Requests on streams at or below the last stream identifier have failed because the server closed the connection, and should be retried on a new connection.',
        rationale:
          'Wrong. Those streams might have been processed and might still complete on the old connection. Retrying a non-idempotent request among them can duplicate its effect.',
      },
      {
        id: 'refused',
        text: 'A stream reset with the error code `REFUSED_STREAM` was closed before any processing, so the request sent on it can be retried safely.',
        rationale:
          'Correct. This is the second mechanism in Section 8.7, and the server may use it only when no frames of the stream reached the application.',
      },
      {
        id: 'two-step',
        text: 'For a graceful shutdown, the server first sends GOAWAY with last stream identifier 2^31−1, waits at least one round trip, then sends GOAWAY with the actual identifier.',
        rationale:
          'Correct. The first GOAWAY announces the shutdown without cutting off streams that are already on their way; the second, sent after in-flight stream creation has had time to arrive, tells the client precisely which streams will be processed.',
      },
      {
        id: 'increase',
        text: 'If the server decides it can handle more work after all, it may send a second GOAWAY with a higher last stream identifier.',
        rationale:
          'Wrong. Endpoints must not increase the value, because the peer may already have retried the unprocessed requests on another connection; processing them now would duplicate them.',
      },
      {
        id: 'rst-equivalent',
        text: 'Closing the TCP connection without GOAWAY is equivalent, because the client can tell from the TCP reset which requests the server had started to process.',
        rationale:
          'Wrong. A TCP close or reset carries no information about individual streams. The RFC gives exactly this example: without GOAWAY, a client that sent a POST cannot know whether the server started to process it.',
      },
    ],
    answer: ['no-new-streams', 'higher-retry', 'refused', 'two-step'],
    explanation:
      'HTTP/2 multiplexes many requests on one connection, so closing a connection affects requests in very different states. RFC 9113 gives the server two ways to tell the client precisely which requests were **not** processed, which turns an ambiguous failure into a safe retry.\n\n**GOAWAY** carries the *last stream identifier*: the highest client-initiated stream that was or might be processed. Streams above it are ignored by the server, and the client can treat them as if they were never created and retry them on a new connection, even for `POST`. Streams at or below it may still complete normally; the server keeps the connection open until they finish. A client that has received GOAWAY must not start new streams on that connection.\n\nBecause a client may be opening streams at the moment the server sends GOAWAY, a graceful shutdown uses **two GOAWAY frames**: first with 2^31−1 and `NO_ERROR` ("stop sending, nothing is cut off yet"), then, after at least a round trip, with the real last stream identifier. The server may send several GOAWAY frames but must never increase the identifier.\n\n**RST_STREAM with REFUSED_STREAM** does the same for a single stream, for example when the server is at its concurrency limit, and is allowed only if the stream never reached the application.\n\nWithout GOAWAY, a closed connection leaves every in-flight request ambiguous, and non-idempotent requests cannot be retried safely.',
    productionImplications:
      'Graceful shutdown is what makes rolling deployments invisible: servers should stop accepting new streams with GOAWAY, finish in-flight work within a grace period and only then exit, and orchestration must allow enough time between the termination signal and the kill. gRPC and HTTP/2 client libraries use GOAWAY and REFUSED_STREAM to retry transparently; a server that just closes sockets turns every deployment into a burst of errors, or worse, into duplicated non-idempotent requests if clients retry blindly. Proxies in between must propagate this correctly, so test deployments under load and count errors.',
    misconceptions: [
      {
        claim: 'Non-idempotent requests can never be retried automatically.',
        correction:
          'They can when the protocol guarantees they were not processed, as HTTP/2 does for streams above the GOAWAY last stream identifier and for REFUSED_STREAM.',
      },
      {
        claim: 'GOAWAY means all in-flight requests on the connection are lost.',
        correction:
          'Requests up to the last stream identifier continue and may complete; only the higher-numbered ones are dropped, and those are safe to retry.',
      },
    ],
    modelAnswer:
      'GOAWAY tells the client two things: stop opening streams on this connection, and which streams the server might have processed, through the last stream identifier. Anything above that number was not processed, so the client can retry it on a new connection, even a POST. Streams at or below it can still complete, so they must not be retried. REFUSED_STREAM gives the same guarantee for a single stream. A graceful shutdown sends a first GOAWAY with the maximum identifier, waits a round trip, then sends the real one, and the identifier may never increase because the client may already have retried. Just closing the socket loses all that information, which is why it causes errors or duplicates during deploys.',
    followUps: [
      {
        prompt: 'In Kubernetes, the gRPC server receives SIGTERM while the endpoint is still being removed from load balancers. How would you sequence the shutdown?',
        difficulty: 'expert',
        keyPoints: [
          'Endpoint removal and SIGTERM happen concurrently, so new connections can still arrive for a few seconds',
          'Use a short preStop delay or keep accepting briefly, then send GOAWAY on all connections',
          'Let in-flight calls finish within a deadline shorter than terminationGracePeriodSeconds, then force-close',
          'Fail readiness immediately so the pod is removed from endpoints as early as possible',
        ],
        modelAnswer:
          'Removing the pod from endpoints and sending SIGTERM happen at the same time, so for a few seconds new connections can still arrive. I would fail readiness at once, wait briefly in a preStop hook so load balancers catch up, then send GOAWAY on every connection, first the announcement and then the real last stream id. In-flight calls get a drain deadline that is comfortably shorter than the termination grace period, and whatever is left after that is cancelled, which clients see as a retryable error only for unprocessed streams.',
      },
    ],
    prerequisites: ['HTTP/2 streams and multiplexing', 'Idempotency and retries'],
    versions: [{ tech: 'HTTP/2', range: 'RFC 9113 (2022)', note: 'Obsoletes RFC 7540; GOAWAY and REFUSED_STREAM semantics are unchanged.' }],
    references: [
      { title: 'RFC 9113: HTTP/2, GOAWAY', url: 'https://www.rfc-editor.org/rfc/rfc9113', kind: 'spec', locator: 'Section 6.8' },
      { title: 'RFC 9113: HTTP/2, Request Reliability', url: 'https://www.rfc-editor.org/rfc/rfc9113', kind: 'spec', locator: 'Section 8.7' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '172cb23e9925f7b1', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against RFC 9113 sections 6.8 and 8.7.' },
  },
  {
    id: 'networking-transport-011',
    tags: ['dns', 'recursive-resolver', 'authoritative-server', 'ttl', 'caching'],
    difficulty: 'foundational',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'The path of a first DNS lookup and what gets cached',
    prompt:
      'A service needs the address of `api.example.com`. Nothing is cached anywhere: not on the host, not in the recursive resolver. The record for the name has a TTL of 300 seconds.\n\nPut the events in the order in which they occur, ending with a second lookup for the same name 60 seconds later.',
    items: [
      {
        id: 'local',
        text: 'The application asks the resolver library on its own host, which finds nothing in any local cache.',
      },
      {
        id: 'recursive',
        text: 'The host sends the query to its configured recursive resolver, which also has no cached answer.',
      },
      { id: 'root', text: 'The recursive resolver asks a root server and is referred to the servers for `com`.' },
      {
        id: 'tld',
        text: 'The recursive resolver asks a `com` server and is referred to the authoritative servers for `example.com`.',
      },
      {
        id: 'auth',
        text: 'The recursive resolver asks an authoritative server for `example.com` and receives the address record with a TTL of 300 seconds.',
      },
      {
        id: 'cache',
        text: 'The recursive resolver stores the record and returns it to the host, which can keep it for the remaining TTL.',
      },
      {
        id: 'second',
        text: '60 seconds later a lookup for the same name is answered from the cache, and no authoritative server is contacted.',
      },
    ],
    order: ['local', 'recursive', 'root', 'tld', 'auth', 'cache', 'second'],
    explanation:
      'The host does not walk the DNS tree itself. Its resolver library asks a **recursive resolver**, which does the work on its behalf. That resolver follows referrals: the root servers point to the servers of the top-level domain, and those point to the **authoritative** servers of the zone, which hold the actual records. The authoritative server answers with the record and a **TTL**.\n\nThe TTL is a time limit on how long a record may be kept in a cache (RFC 1034, section 3.6). The recursive resolver stores the answer and returns it to the client, and each layer that keeps it, including the resolver and often the client library or runtime, may use it only until the TTL has run out. A lookup 60 seconds later is answered from cache, with about 240 seconds of lifetime left, and the authoritative server never sees it.\n\nIn practice the recursive resolver usually already knows the servers for `com` from earlier lookups, so the first two referrals are often skipped. The question fixes a cold cache to show the full path.',
    productionImplications:
      'A DNS change is not seen everywhere at once. Each layer holds the old answer until its own copy expires, so the time to propagate depends on the TTL that was in effect before the change, not the one you set afterwards. Lower the TTL well before a planned migration. A very low TTL also raises query volume and adds a lookup to many new connections.',
    misconceptions: [
      {
        claim: 'The client contacts the authoritative server directly.',
        correction:
          'The client asks a recursive resolver, and the resolver contacts the root, TLD and authoritative servers. Authoritative servers see queries from resolvers.',
      },
      {
        claim: 'Changing a record updates every client when the new TTL expires.',
        correction:
          'Caches keep the answer they already hold for the TTL it was served with. A shorter TTL set today does not shorten copies already cached.',
      },
    ],
    modelAnswer:
      'The application asks its local resolver, which asks the recursive resolver configured on the host. With cold caches the recursive resolver walks down: root server, then the servers for the top-level domain, then the authoritative server for the zone, which returns the record and its TTL. The recursive resolver caches it for that TTL and answers the client. A second lookup within the TTL is answered from the cache and never reaches the authoritative server, which is why a change takes up to the old TTL to show up.',
    followUps: [
      {
        prompt:
          'You plan to move a service to a new address next week. How do you use the TTL to make the cutover quick?',
        difficulty: 'intermediate',
        keyPoints: [
          'Lower the TTL at least one old-TTL period before the change, so caches holding the old long TTL have expired',
          'Make the change, then watch traffic on the old address instead of assuming it has stopped',
          'Raise the TTL again afterwards to cut query load',
        ],
      },
    ],
    prerequisites: ['IP addresses and hostnames'],
    versions: [],
    references: [
      {
        title: 'RFC 1034: Domain Names, Concepts and Facilities',
        url: 'https://www.rfc-editor.org/rfc/rfc1034',
        kind: 'spec',
        locator: 'Section 3.6 (TTL), Section 5.3.3 (resolver algorithm: following delegations). The term recursive resolver is modern usage, not RFC 1034 wording',
      },
    ],
    hints: ['Who contacts the authoritative server: the application or the resolver?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '7224c6a23e0996a3',
      limitations:
        'Checked against RFC 1034 sections 3.6 and 5.3.3. The root, TLD and authoritative chain is described in modern terms. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-012',
    tags: ['dns', 'failover', 'ttl', 'load-balancing', 'connection-pooling'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Judging a plan for DNS-based failover between two regions',
    prompt:
      'A team serves `api.example.com` from `region-a` and keeps `region-b` as standby. Their plan: a health checker watches `region-a` and, when it fails, changes the A record to the address of `region-b`. The TTL is set to 30 seconds. Clients are long-running services with pooled keep-alive connections.\n\nWhich assessment of the plan is most accurate?',
    options: [
      {
        id: 'partial',
        text: 'Switching ends when every cache has expired the old record and old connections close. Expect a tail beyond 30 seconds; add timeouts, connection lifetimes and retries.',
        rationale:
          'Correct. The TTL limits how long each cache may keep the old answer, but resolvers and client runtimes each hold their own copy. Connections that are already open never look at DNS again, so they keep using the failed address until they fail or are closed.',
      },
      {
        id: 'ttl-exact',
        text: 'With a 30 second TTL, every client will be using `region-b` within 30 seconds of the record change, whatever caches or open connections it has.',
        rationale:
          'Wrong. The TTL only bounds caches that obey it. Resolvers may enforce a minimum TTL, client runtimes may keep their own copy for a different time, and connections that are open at the time of the change never consult DNS at all.',
      },
      {
        id: 'ttl-zero',
        text: 'Setting the TTL to 0 makes the failover immediate for all clients and has no downside beyond a few extra queries to the DNS service.',
        rationale:
          'Wrong. It does not affect open connections, and every new connection now needs a lookup, which adds latency and load on the DNS service. In practice some resolvers also clamp very low TTLs. RFC 1034 section 3.6 says a zero TTL prohibits caching.',
      },
      {
        id: 'round-robin',
        text: 'Publishing both addresses in one record set gives failover for free, because DNS stops returning the dead address once the health check fails.',
        rationale:
          'Wrong. DNS does not know which address is healthy. Both stay in the answer until someone changes the record, so a share of new connections goes to the failed region unless the client tries the next address.',
      },
      {
        id: 'never',
        text: 'Because of caching, DNS failover cannot work in practice, so a load balancer with health checks is the only design left to use.',
        rationale:
          'Wrong. DNS failover is used successfully, with a known recovery time. It is a trade-off: slower and less precise than an in-path balancer, but it needs no extra component in the request path and can move traffic between regions.',
      },
    ],
    answer: 'partial',
    explanation:
      'DNS answers are copied into several caches, and each copy may be used until the **TTL** says it must be discarded (RFC 1034 describes the TTL as a time limit on how long a record can be kept in a cache). A change at the authoritative server therefore reaches each cache only when its copy expires. Clients that have a runtime cache of their own add another layer.\n\nTwo things then limit how fast traffic moves.\n\n- **Caches.** Each cache may keep its copy until the TTL expires. A well-behaved resolver passes on only the remaining TTL, so the delay is normally at most the TTL in effect when the old record was fetched. In practice it is often longer: some resolvers enforce a minimum TTL, some forwarders and client runtimes start their own timer, and some applications resolve once and keep the address.\n- **Open connections.** A pooled keep-alive connection was created against an address. In practice it does not consult DNS again, so it keeps talking to the failed region until a request fails or the connection is closed.\n\nSo DNS failover is a coarse tool. It suits regional failover where a recovery time of minutes is acceptable, and it is weak where users need seconds. In practice, combine it with client timeouts, a maximum connection lifetime so pools reconnect and re-resolve, and retries. Where seconds matter, put the failover inside a load balancer or anycast layer that moves traffic without waiting for caches.',
    productionImplications:
      'Test the failover, and measure how long traffic takes to leave the failed region at the 50th and the 99th percentile of clients, not only the TTL. Health checks need hysteresis, because flapping records combined with caching leaves different clients on different regions. Keep the standby warm and sized for the full load, since DNS failover moves all traffic at once.',
    misconceptions: [
      {
        claim: 'A short TTL gives instant failover.',
        correction:
          'It shortens how long caches may hold the old answer, but open connections and clients that keep their own copy still delay the switch.',
      },
      {
        claim: 'DNS round robin removes failed servers automatically.',
        correction:
          'DNS has no health information of its own. A failed address stays in the answer until the record is changed, or until a client retries with the next address.',
      },
    ],
    modelAnswer:
      'It will work, but not as quickly as the 30 second TTL suggests. Every cache between the authoritative server and the client holds its copy until its TTL runs out, some of them keep it longer than the TTL, and in practice the long-lived pooled connections never re-resolve, so they stay on the failed region until they break. So I would expect a tail well beyond 30 seconds, and I would make it shorter with client-side timeouts, a maximum connection lifetime and retries, and I would test the failover and measure it. If the requirement is seconds, I would move the failover into a load balancer or an anycast layer instead of relying on DNS.',
    followUps: [
      {
        prompt:
          'The standby region is much smaller than the primary. What goes wrong at failover, and how do you protect it?',
        difficulty: 'advanced',
        keyPoints: [
          'DNS moves all traffic at the pace of cache expiry, so the standby can receive the full load quickly',
          'Size and warm the standby for full load, or shed non-essential traffic first',
          'Rate limits and load shedding in the standby protect it from a retry surge',
        ],
      },
    ],
    prerequisites: ['DNS resolution and TTL', 'HTTP keep-alive and connection pools'],
    versions: [],
    references: [
      {
        title: 'RFC 1034: Domain Names, Concepts and Facilities',
        url: 'https://www.rfc-editor.org/rfc/rfc1034',
        kind: 'spec',
        locator: 'Section 3.6 (TTL), Section 5.3.3',
      },
    ],
    hints: ['Think about every place the old answer is stored, and about connections that already exist.'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '9ecffda7075f67a7',
      limitations:
        'TTL semantics checked against RFC 1034. Resolver minimum TTLs, client caches and connection reuse are described as practice without a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-013',
    tags: ['tls', 'certificates', 'confidentiality', 'integrity', 'sni', 'authentication'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What TLS gives a client, and what it does not',
    prompt:
      'A client opens an HTTPS connection to `shop.example.com`, and the TLS handshake completes successfully. Select **all** statements that are correct.',
    options: [
      {
        id: 'server-auth',
        text: 'A client that verifies certificates has evidence that the server holds the private key for a certificate that chains to a certificate authority the client trusts and that is valid for the requested name.',
        rationale:
          'Correct. Server authentication has three parts: a signature that only the key holder can make, a chain of certificates that ends at a trusted authority, and a certificate that covers the name the client wanted to reach.',
      },
      {
        id: 'conf',
        text: 'Data sent after the handshake can be read only by the two endpoints, not by someone observing the network path.',
        rationale:
          'Correct. This is the confidentiality that TLS provides for application data once the channel is established.',
      },
      {
        id: 'integrity',
        text: 'Someone on the path cannot change the data in transit without the change being detected.',
        rationale:
          'Correct. TLS protects the integrity of the data it carries, so tampering shows up as a failed connection instead of altered content.',
      },
      {
        id: 'sni',
        text: 'The client sends the name it wants to reach in the handshake, so that a server hosting several sites at one address can choose the matching certificate.',
        rationale:
          'Correct. This is the server name indication extension. It exists for servers that host multiple virtual servers at a single network address.',
      },
      {
        id: 'safe-site',
        text: 'A valid certificate shows that the site operator is trustworthy and that the server application has no vulnerabilities.',
        rationale:
          'Wrong. A certificate ties a key to a name. It says nothing about the intentions of the operator or about the quality of the code behind the connection.',
      },
      {
        id: 'metadata',
        text: 'An observer on the network cannot tell which server address the client connected to or how much data was sent.',
        rationale:
          'Wrong. The IP addresses, the timing and the sizes of the messages remain visible. The server name is sent in the ClientHello and, in practice, an observer can read it unless Encrypted Client Hello is used.',
      },
      {
        id: 'cert-key',
        text: 'The certificate is a secret that the server sends so that the client can use it directly to encrypt the data.',
        rationale:
          'Wrong. A certificate is public. In TLS 1.3 the keys for the data come from an ephemeral key exchange, and the certificate key is used to sign the handshake to prove identity.',
      },
    ],
    answer: ['server-auth', 'conf', 'integrity', 'sni'],
    explanation:
      'The primary goal of TLS is a secure channel between two peers. RFC 9846 (which obsoletes RFC 8446) lists what that means: the server side is always authenticated, data sent over the channel is visible only to the endpoints (**confidentiality**), and it cannot be modified by attackers without detection (**integrity**).\n\nServer authentication relies on certificates.\n\n- The certificate binds a public key to one or more names.\n- A **chain of trust** links it to a certificate authority that the client already trusts, through intermediate certificates.\n- The server proves that it holds the matching private key by signing the handshake.\n- The client checks that the certificate is valid at this moment and that it covers the **name it asked for**. That name check is hostname verification, specified in RFC 9525, not in the TLS protocol itself. The client sends that name in the handshake (server name indication), which also lets one address serve many names with different certificates.\n\nTLS does not hide who talks to whom or how much, and a certificate is not a statement about the quality or honesty of the service.',
    productionImplications:
      'Most production TLS incidents are about the parts that authentication depends on: an expired certificate, a missing intermediate, a name that is not covered, or a client without the right trust anchors. Monitor expiry dates, and make sure that servers send the full chain below the root. Remember that TLS protects the connection, not the application, so authorization and input validation are still needed.',
    misconceptions: [
      {
        claim: 'HTTPS means the site is safe.',
        correction:
          'It means the connection is encrypted and the server is who the certificate says. A malicious site can have a valid certificate for its own name.',
      },
      {
        claim: 'The certificate is used to encrypt the traffic.',
        correction:
          'The certificate key authenticates the server by signing. The traffic is protected by keys from a separate key exchange.',
      },
    ],
    modelAnswer:
      'TLS gives three things. Confidentiality, so that data after the handshake is visible only to the endpoints. Integrity, so that changes in transit are detected. And server authentication: the server proves it holds the private key for a certificate that chains to a CA the client trusts and covers the name the client asked for. That name is sent in the handshake, which is how one address can serve several certificates. It does not say the site is trustworthy, and it does not hide addresses or traffic volume.',
    followUps: [
      {
        prompt:
          'A client connects by IP address instead of the host name and gets a certificate error although the certificate is valid and trusted. Why?',
        difficulty: 'intermediate',
        keyPoints: [
          'The client checks that the certificate covers the name it intended to reach',
          'A certificate that lists host names, but not the IP address, does not match',
          'The fix is to connect using a name the certificate covers, not to disable verification',
        ],
      },
    ],
    prerequisites: ['Public-key signatures', 'Hostnames and IP addresses'],
    versions: [{ tech: 'TLS', range: '1.3', note: 'RFC 9846 (obsoletes RFC 8446). Server name indication is defined in RFC 6066.' }],
    references: [
      {
        title: 'RFC 9846: The Transport Layer Security (TLS) Protocol Version 1.3',
        url: 'https://www.rfc-editor.org/rfc/rfc9846.html',
        kind: 'spec',
        locator: 'Section 1, Introduction',
      },
      {
        title: 'RFC 9525: Service Identity in TLS',
        url: 'https://www.rfc-editor.org/rfc/rfc9525.html',
        kind: 'spec',
        locator: 'Section 6, Verifying a Service Identity (6.2 DNS-ID and IP-ID matching, 6.4)',
      },
      {
        title: 'RFC 6066: Transport Layer Security (TLS) Extensions: Extension Definitions',
        url: 'https://www.rfc-editor.org/rfc/rfc6066',
        kind: 'spec',
        locator: 'Section 3, Server Name Indication',
      },
      {
        title: 'RFC 5280: Internet X.509 Public Key Infrastructure Certificate and CRL Profile',
        url: 'https://www.rfc-editor.org/rfc/rfc5280',
        kind: 'spec',
        locator: 'Section 3.2, Certification Paths and Trust',
      },
    ],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'cdecde4bf5505cb0',
      limitations:
        'Checked against RFC 9846, RFC 6066, RFC 5280 and RFC 9525. That an observer can read the server name without Encrypted Client Hello is practice, not stated in the cited RFCs. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-014',
    tags: ['tls', 'tls-termination', 'certificates', 'troubleshooting', 'proxy'],
    difficulty: 'advanced',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching handshake failures and TLS placement to their causes',
    prompt:
      'Match each symptom or requirement with the cause or decision that explains it **most directly**. Two answers are not used.',
    left: [
      {
        id: 'trust',
        text: 'A service in a hardened container fails with "unable to find valid certification path". The same server certificate works from other machines.',
      },
      {
        id: 'name',
        text: 'Calls to `api.example.com` succeed. Calls to `api-staging.example.com` fail because the name does not match, although the certificate is valid and trusted.',
      },
      {
        id: 'expiry',
        text: 'Every client of one endpoint began to fail at the same minute during the night, with no deployment, and without any change in the clients.',
      },
      {
        id: 'version',
        text: 'After the proxy was set to a minimum of TLS 1.2, one old embedded client fails during the handshake and no HTTP status is ever returned.',
      },
      {
        id: 'where',
        text: 'Policy says traffic must stay encrypted inside the data centre too, and the proxy has to route by URL path.',
      },
    ],
    right: [
      { id: 'r-trust', text: "The client's trust store lacks the authority that the server chain leads to." },
      { id: 'r-name', text: 'The certificate does not list the host name that the client used.' },
      { id: 'r-expiry', text: 'The server certificate reached the end of its validity period.' },
      { id: 'r-version', text: 'The client and the server share no TLS version.' },
      { id: 'r-reencrypt', text: 'Terminate at the layer 7 proxy and open a new TLS connection to the backend.' },
      { id: 'r-ticket', text: 'Session tickets are disabled on the proxy.' },
      { id: 'r-keepalive', text: 'The proxy idle timeout is shorter than the client keep-alive.' },
    ],
    pairs: {
      trust: 'r-trust',
      name: 'r-name',
      expiry: 'r-expiry',
      version: 'r-version',
      where: 'r-reencrypt',
    },
    explanation:
      'A handshake fails when one of the things it must check does not hold, and each check has a typical symptom.\n\n- **Trust.** The client builds a chain from the server certificate to an authority in its own trust store. If the issuing authority is missing, for example in a minimal container image, validation fails on that client only.\n- **Name.** The certificate must cover the name the client intended to reach. A valid, trusted certificate for another name still fails.\n- **Expiry.** A certificate is valid from a start time to an end time. When the end passes, all clients fail at once, with no change on either side.\n- **Version.** Both sides must support a common protocol version. Raising the minimum on the server cuts off clients that only know older versions, and the failure happens before any HTTP is exchanged.\n\n**Where to terminate TLS** is a design decision. Terminating at a layer 7 proxy lets it read the request and route by path. Sending plain HTTP behind it exposes traffic inside the network, so the policy calls for a new TLS connection from the proxy to the backend. Passing the encrypted traffic through unchanged keeps encryption end to end, but the proxy can then only balance at layer 4 (industry usage, not an RFC term) and cannot route by path.\n\nSession tickets and idle timeouts are real settings, but they do not produce these symptoms.',
    productionImplications:
      'Alert on certificate expiry weeks ahead and automate renewal. When a handshake fails, read the alert or error text first, then reproduce with the same name and protocol version using a tool such as `openssl s_client`, and compare with a client that works. When choosing where to terminate, weigh routing needs, certificate management in one place against many, and what the policy demands of internal traffic.',
    misconceptions: [
      {
        claim: 'If one client fails the TLS handshake, the server certificate must be broken.',
        correction:
          'A failure on one client points at that client: its trust store, its clock, the name it uses or the protocol versions it supports.',
      },
      {
        claim: 'Terminating TLS at the proxy means traffic behind it can be plain.',
        correction:
          'That is one choice, not a requirement. Many policies require re-encrypting to the backend, or passing TLS through.',
      },
    ],
    modelAnswer:
      'I read a handshake failure by asking which check failed. If only one client fails with a path error, its trust store lacks the authority. A name mismatch means the certificate does not list the host the client used. Everyone failing at the same minute is expiry. A failure with no HTTP status right after raising the minimum version is a version mismatch. For the placement, if the proxy must route by path it has to terminate TLS, and if policy says internal traffic must be encrypted too, it opens a new TLS connection to the backend.',
    followUps: [
      {
        prompt: 'When would you choose TLS passthrough at the load balancer instead of terminating there?',
        difficulty: 'advanced',
        keyPoints: [
          'End-to-end encryption or client certificates that the backend must see directly',
          'The balancer then works at layer 4 and cannot route by path or header',
          'Certificates must be managed on every backend',
        ],
      },
    ],
    prerequisites: ['TLS handshake', 'Certificate chains'],
    versions: [{ tech: 'TLS', range: '1.3', note: 'RFC 9846 (obsoletes RFC 8446). TLS 1.2 servers and clients are out of scope for the cited sources; the version symptom is described in general terms.' }],
    references: [
      {
        title: 'RFC 5280: Internet X.509 Public Key Infrastructure Certificate and CRL Profile',
        url: 'https://www.rfc-editor.org/rfc/rfc5280',
        kind: 'spec',
        locator: 'Section 3.2 (certification paths), Section 4.1.2.5 (validity)',
      },
      {
        title: 'RFC 9846: The Transport Layer Security (TLS) Protocol Version 1.3',
        url: 'https://www.rfc-editor.org/rfc/rfc9846.html',
        kind: 'spec',
        locator: 'Section 4.3.1 (supported_versions)',
      },
      {
        title: 'RFC 9525: Service Identity in TLS',
        url: 'https://www.rfc-editor.org/rfc/rfc9525.html',
        kind: 'spec',
        locator: 'Section 6, Verifying a Service Identity (name mismatch)',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'eb4f90087db48e28',
      limitations:
        'Checked against RFC 9846, RFC 5280 and RFC 9525. Layer 4 and layer 7 are industry terms; TLS 1.2 is out of scope. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-015',
    tags: ['reverse-proxy', 'api-gateway', 'load-balancer', 'layer-4', 'layer-7'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Proxy, gateway and balancer vocabulary',
    prompt: 'Match each term with the description that defines it. One description is not used.',
    left: [
      { id: 'reverse', text: 'Reverse proxy' },
      { id: 'gateway', text: 'API gateway' },
      { id: 'l4', text: 'Layer 4 load balancer' },
      { id: 'l7', text: 'Layer 7 load balancer' },
      { id: 'forward', text: 'Forward proxy' },
    ],
    right: [
      {
        id: 'd-reverse',
        text: 'An intermediary that clients treat as the origin server, and that forwards the requests to servers behind it.',
      },
      {
        id: 'd-gateway',
        text: 'A reverse proxy, typically at the edge of an API, that also applies shared policy, such as authentication, rate limiting and routing by path.',
      },
      {
        id: 'd-l4',
        text: 'Spreads connections across backends without reading HTTP, so all requests on one connection reach the same backend.',
      },
      {
        id: 'd-l7',
        text: 'Reads each HTTP request and chooses a backend per request, using the method, path or headers.',
      },
      {
        id: 'd-forward',
        text: 'An intermediary that the client is configured to use, to reach servers on its behalf.',
      },
      { id: 'd-dns', text: 'A DNS record set that returns several addresses for one name.' },
    ],
    pairs: {
      reverse: 'd-reverse',
      gateway: 'd-gateway',
      l4: 'd-l4',
      l7: 'd-l7',
      forward: 'd-forward',
    },
    explanation:
      'The terms overlap, so the differences matter. RFC 9110 defines only proxy, gateway (reverse proxy) and tunnel. "API gateway", "layer 4 balancer" and "layer 7 balancer" are industry terms, used here in their common sense.\n\n- A **reverse proxy** stands in front of servers. Clients talk to it as if it were the server, and it forwards the requests. RFC 9110 calls this a gateway, also known as a reverse proxy. A **forward proxy** is the opposite case: the client chooses it to reach other servers.\n- A **load balancer** is a reverse proxy whose main job is spreading load across several backends.\n- **Layer 4** balancing works on TCP connections. It does not understand HTTP, so it picks a backend when a connection opens, and everything on that connection goes there. Long-lived connections, such as HTTP/2 or gRPC, can therefore end up uneven.\n- **Layer 7** balancing terminates the HTTP connection and chooses a backend for every request, which allows routing by path or header, retries and request-level metrics, at the cost of more work per request.\n- An **API gateway** is a layer 7 reverse proxy, typically at the edge of an API, that also applies policy shared by many services, for example authentication and rate limiting.\n\nA DNS record with several addresses distributes new lookups but is not a proxy.',
    productionImplications:
      'Pick the layer to match the need. If you must route by path, limit by client identity or retry at request level, you need layer 7. If you only need to pass connections through cheaply, or keep TLS end to end, layer 4 is enough. Remember that each proxy is also one more hop with its own timeouts, limits and failure modes.',
    misconceptions: [
      {
        claim: 'An API gateway and a load balancer are the same thing.',
        correction:
          'A gateway applies API policy such as authentication and rate limits and routes by request. Balancing across instances is one of its jobs, but not the defining one.',
      },
      {
        claim: 'A layer 4 balancer spreads requests evenly.',
        correction:
          'It spreads connections. If a client keeps one connection and sends many requests on it, they all reach one backend.',
      },
    ],
    modelAnswer:
      'A reverse proxy sits in front of servers and forwards client requests to them, while a forward proxy is the one the client chooses to reach servers. A load balancer is a reverse proxy that spreads load. At layer 4 it balances TCP connections and does not read HTTP, so every request on a connection goes to the same backend. At layer 7 it reads each request and picks a backend per request, which allows routing on path or header. An API gateway is a layer 7 reverse proxy that also applies shared policy: authentication, rate limiting, routing by API.',
    followUps: [
      {
        prompt: 'Why might gRPC traffic be unevenly spread behind a layer 4 balancer?',
        difficulty: 'intermediate',
        keyPoints: [
          'gRPC uses a small number of long-lived HTTP/2 connections with many requests on each',
          'A layer 4 balancer chooses a backend once per connection',
          'A layer 7 balancer or client-side balancing distributes requests individually',
        ],
      },
    ],
    prerequisites: ['HTTP request and response', 'TCP connections'],
    versions: [],
    references: [
      {
        title: 'RFC 9110: HTTP Semantics, Section 3.7 Intermediaries',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 3.7',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '1509d4c2433a2136',
      limitations:
        'Checked against RFC 9110 section 3.7. The definitions of API gateway and layer 4 and layer 7 balancers are industry usage. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-016',
    tags: ['request-lifecycle', 'dns', 'tls', 'load-balancer', 'thread-pool', 'connection-pool'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'The stages of a request from client to database',
    prompt:
      'A mobile client calls `https://shop.example.com/orders/42`. The request passes a layer 7 load balancer that terminates TLS, reaches a Java application with a bounded request thread pool, and the handler reads one row from a relational database through a connection pool. The client has no open connection and no cached DNS answer.\n\nPut the stages in the order in which the request crosses them on the way to the database.',
    items: [
      { id: 'dns', text: 'The client resolves `shop.example.com` to the address of the load balancer.' },
      { id: 'tcp', text: 'The client opens a TCP connection to that address.' },
      { id: 'tls', text: 'The client and the load balancer complete the TLS handshake.' },
      { id: 'lb', text: 'The load balancer reads the HTTP request and selects an application instance.' },
      { id: 'thread', text: 'The request waits for, and then runs on, a worker thread of the application.' },
      { id: 'dbpool', text: 'The handler borrows a connection from the database connection pool.' },
      {
        id: 'db',
        text: 'The database executes the query and returns the row, and the response travels back along the same path.',
      },
    ],
    order: ['dns', 'tcp', 'tls', 'lb', 'thread', 'dbpool', 'db'],
    explanation:
      'This is a simplified dependency model: each stage can be reached only after the one before it (for example, a name must be resolved before a connection can be opened and a connection must exist before it can be secured). It omits details such as the balancer opening its own connection to the application. Each stage adds its own delay and its own way to fail.\n\n1. **DNS**: a lookup adds latency when it is not cached, and it fails if the name does not resolve or resolves to a stale address.\n2. **TCP connection**: one round trip. It fails when the host is unreachable, which a connect timeout bounds.\n3. **TLS handshake**: at least another round trip and certificate checks. It fails on trust, name, expiry or version problems.\n4. **Load balancer**: reads the request and picks a backend. It adds a hop with its own idle timeout and limits, and it can send traffic to an unhealthy instance.\n5. **Worker thread**: the request waits for a free worker when all threads are busy. What happens when the waiting capacity is also full depends on the server (see the Tomcat connector documentation for maxConnections and acceptCount).\n6. **Connection pool**: the handler waits for a free database connection, and fails with an acquisition timeout when the pool is exhausted.\n7. **Database**: executes the query, where slow plans, locks and load show up as time spent.\n\nThe response then returns through the same stages. Connection reuse removes the first three stages from most requests, which is why they matter mostly for new connections.',
    productionImplications:
      'When a request is slow or fails, this list is the order in which to look. Compare where time is spent in each stage using traces and metrics: DNS and connect time on the client, waiting time at the balancer, thread pool queue time, pool wait and query time. Per-stage timeouts add up across the chain, and retries at several stages multiply, so set them from the end-to-end deadline.',
    misconceptions: [
      {
        claim: 'Latency of a request is mostly the database query.',
        correction:
          'The query is one stage. Waiting for a worker thread or a pooled connection, and connection setup for new clients, can each exceed the query time.',
      },
      {
        claim: 'The client reaches the application server directly.',
        correction:
          'In most deployments the request goes through at least one proxy or load balancer, and each one adds a hop, its own timeouts and a failure mode.',
      },
    ],
    modelAnswer:
      'For a new connection: the client resolves the name, opens a TCP connection, and does the TLS handshake with the load balancer. The balancer reads the HTTP request and picks an instance. In the application the request waits for a worker thread, then the handler waits for a pooled database connection, and then the database runs the query. The response comes back the same way. Each stage has its own latency and its own failure: a stale DNS answer, a connect timeout, a bad certificate, an overloaded instance, a full thread pool, an exhausted connection pool, a slow query.',
    followUps: [
      {
        prompt: 'Which of these stages disappear for the second request from the same client, and which stay?',
        difficulty: 'intermediate',
        keyPoints: [
          'With keep-alive, DNS, TCP and TLS are skipped because the connection is reused',
          'The balancer, the thread pool wait, the pool wait and the query stay for every request',
          'So the steady-state latency is dominated by the later stages',
        ],
      },
    ],
    prerequisites: ['DNS basics', 'TCP and TLS connections', 'Thread pools', 'Database connection pools'],
    versions: [],
    references: [
      {
        title: 'RFC 1034: Domain Names, Concepts and Facilities',
        url: 'https://www.rfc-editor.org/rfc/rfc1034',
        kind: 'spec',
        locator: 'Section 5.3.3',
      },
      {
        title: 'RFC 9846: The Transport Layer Security (TLS) Protocol Version 1.3',
        url: 'https://www.rfc-editor.org/rfc/rfc9846.html',
        kind: 'spec',
        locator: 'Section 2, Protocol Overview',
      },
      {
        title: 'Apache Tomcat 10.1 Configuration Reference: The HTTP Connector (maxThreads, acceptCount)',
        url: 'https://tomcat.apache.org/tomcat-10.1-doc/config/http.html',
        kind: 'official',
      },
      {
        title: 'HikariCP README: connectionTimeout',
        url: 'https://github.com/brettwooldridge/HikariCP',
        kind: 'official',
      },
    ],
    hints: [
      'A name must be resolved before a connection can be opened, and a connection must exist before it can be secured.',
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '8ccca412e0934f9e',
      limitations:
        'The order is a simplified dependency model. The stages were checked against RFC 9846, RFC 1034, the Tomcat 10.1 connector documentation and the HikariCP README. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-017',
    tags: ['tcp', 'flow-control', 'congestion-control', 'receive-window', 'congestion-window'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Who limits a TCP sender: receiver window and congestion window',
    prompt:
      'A TCP sender is limited by more than one value. Match each term with what it is and what it protects. One entry on the right is not used.',
    left: [
      { id: 'rwnd', text: 'Receiver advertised window' },
      { id: 'cwnd', text: 'Congestion window' },
      { id: 'ssthresh', text: 'Slow start threshold' },
      { id: 'zero', text: 'Zero window advertisement' },
    ],
    right: [
      { id: 'r-rwnd', text: 'Announced by the receiver to say how much more data it can accept; protects a slow receiver (flow control).' },
      { id: 'r-cwnd', text: 'Kept by the sender and adjusted from network feedback such as loss; protects the network (congestion control).' },
      { id: 'r-ssthresh', text: 'A sender value that decides whether the congestion window still grows by slow start or by the slower congestion avoidance.' },
      { id: 'r-zero', text: 'The receiver tells the sender to stop sending data, apart from occasional small probes, until it announces free space again.' },
      { id: 'r-lb', text: 'A cap set by a load balancer on the number of simultaneous connections per client.' },
    ],
    pairs: { rwnd: 'r-rwnd', cwnd: 'r-cwnd', ssthresh: 'r-ssthresh', zero: 'r-zero' },
    explanation:
      'A TCP sender may have only so much unacknowledged data in flight, and two different limits apply. The **receiver advertised window** is a value in every segment the receiver sends: it states how much data the receiver is willing to accept next, so a slow application that has not drained its buffer can slow the sender down (flow control). A window of zero asks the sender to stop sending data; it may only send small probes until the receiver announces space again (RFC 9293, Zero-Window Probing). The **congestion window** is different: the receiver never sees it. The sender keeps it as a state variable and changes it according to what the network seems to do, growing while acknowledgements arrive and shrinking after loss (congestion control). RFC 5681 states that the minimum of the congestion window and the receiver window governs transmission. The **slow start threshold** is a sender value: below it the congestion window grows by slow start, above it by congestion avoidance.\n\nThe load balancer entry is unused: a connection limit is an application or proxy setting and has nothing to do with either window.',
    productionImplications:
      'When a transfer is slow, ask which limit is binding. A receiver that reads slowly (a busy consumer, a small receive buffer) shows small or zero advertised windows in packet captures. A healthy receiver on a lossy or long path shows a congestion window that stays small. The fixes differ: speed up the reader or enlarge buffers in the first case, reduce loss or reuse warm connections in the second.',
    misconceptions: [
      {
        claim: 'Flow control and congestion control are two names for the same thing.',
        correction:
          'Flow control protects the receiver and is driven by the window the receiver advertises. Congestion control protects the network and is driven by the sender from its own estimate of congestion.',
      },
      {
        claim: 'A larger receive buffer on the client removes the speed limit of a new connection.',
        correction:
          'The sender is limited by the smaller of the two windows. A larger receiver window does nothing while the congestion window is the smaller one.',
      },
    ],
    modelAnswer:
      'TCP has two separate brakes. The receiver advertises a window to say how much more it can take, which is flow control and protects a slow receiver. The sender keeps its own congestion window, which grows while acknowledgements come back and shrinks on loss, which is congestion control and protects the network. The sender may have at most the smaller of the two in flight. A zero window means the receiver wants it to pause, and the slow start threshold decides how fast the congestion window grows.',
    followUps: [
      {
        prompt: 'A download is slow although the network is idle and loss is zero. How do you tell whether the receiver or the sender side is the limit?',
        difficulty: 'advanced',
        keyPoints: [
          'Look at the advertised window in a capture: small or zero values point at a slow reader or small buffer',
          'If the advertised window is large and data in flight stays small, the congestion window or the application sending rate is the limit',
          'Fix the reader or buffers in the first case, and connection reuse or the path in the second',
        ],
      },
    ],
    prerequisites: ['TCP connections', 'Acknowledgements'],
    versions: [],
    references: [
      {
        title: 'RFC 5681: TCP Congestion Control',
        url: 'https://www.rfc-editor.org/rfc/rfc5681',
        kind: 'spec',
        locator: 'Section 2 (definitions of cwnd and rwnd) and Section 3.1',
      },
      {
        title: 'RFC 9293: Transmission Control Protocol (TCP)',
        url: 'https://www.rfc-editor.org/rfc/rfc9293',
        kind: 'spec',
        locator: 'Section 3.1 (Window field) and Section 3.8.6 (Managing the Window, Zero-Window Probing)',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'e38e9f4a24a782ea',
      limitations:
        'Checked against RFC 5681 section 3.1 and RFC 9293 section 3.8.6. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-018',
    tags: ['tcp', 'slow-start', 'congestion-control', 'connection-reuse', 'packet-loss'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Why a fresh connection transfers slowly',
    prompt:
      'A report service in one region downloads 2 MB files from a storage service in a distant region over HTTPS. The link has plenty of spare capacity and the storage service is lightly loaded. The service currently opens a new connection for each file. Measured after the TCP and TLS handshakes have finished, the transfer on a new connection takes much longer than the same transfer on a connection that has just finished another download. Which explanation and remedy are correct?',
    options: [
      {
        id: 'cwnd-reuse',
        text: 'A new connection starts with a small congestion window that grows as acknowledgements return, and loss cuts it again, so keep and reuse warm connections through a pool.',
        rationale:
          'Correct. The sender may not have more than its congestion window in flight, and a new connection starts with only a few segments. Over a long round trip each growth step takes a full round trip, so the early part of a transfer is slow. A warm connection has already grown its window.',
      },
      {
        id: 'rwnd-buffer',
        text: 'The receiver advertises a window of zero on new connections and opens it slowly, so enlarge the receive buffer of the report service.',
        rationale:
          'A receiver normally advertises free buffer space from the start. Slow growth at the beginning comes from the sender congestion window, which a bigger receive buffer does not change.',
      },
      {
        id: 'stop-and-wait',
        text: 'On a new connection TCP sends one segment and waits for its acknowledgement before the next, so enable HTTP pipelining.',
        rationale:
          'TCP sends several segments before the first acknowledgement arrives. The initial window is a few segments, not one, and HTTP pipelining sits above TCP and does not change how the window grows.',
      },
      {
        id: 'tls-cost',
        text: 'The TLS handshake is the whole difference, so enable session tickets on the storage service.',
        rationale:
          'The measurement starts after the handshakes finished, so handshake cost is excluded. Session tickets would shorten setup, but they do not explain a slower transfer.',
      },
      {
        id: 'priority',
        text: 'The network gives new connections lower priority until they have sent a minimum number of bytes, so mark the traffic with a higher priority class.',
        rationale:
          'Ordinary TCP behaviour needs no such rule in the network. The ramp-up is a decision of the sending TCP endpoint, which controls how much it puts into the network.',
      },
    ],
    answer: 'cwnd-reuse',
    explanation:
      'TCP does not know how much capacity the path has, so the sender probes it. RFC 5681 describes **slow start**: the congestion window begins small (RFC 5681 limits the initial window to between two and four segments, depending on the segment size; RFC 6928 is an experimental specification that allows up to ten) and grows by at most one segment size for each acknowledgement of new data, which makes the window grow quickly but only as acknowledgements come back, one round trip at a time. Above the slow start threshold it switches to **congestion avoidance**, which grows the window by about one segment per round trip. When loss is detected, the sender reduces the threshold and the window. A retransmission timeout resets the window to one segment and starts slow start again.\n\nFor a 2 MB file over a long round trip, many round trips are spent with a window far below what the link could carry, which is why the transfer on a new connection looks slow even on an idle network. A connection that has just finished a transfer has already grown its window, so the next transfer starts faster. This holds for a connection in active use: RFC 5681 Section 4.1 says that after the sender has been idle for longer than a retransmission timeout it SHOULD reduce the window to the restart window, no more than the initial window.',
    productionImplications:
      'Reuse pays off beyond saving handshakes: connections that are in steady use also keep a grown congestion window (a connection idle for longer than a retransmission timeout falls back toward the initial window, RFC 5681 Section 4.1, so the gain is for back-to-back transfers). Use connection pools or HTTP/2 multiplexing for repeated calls to the same remote service, and be careful with settings that close connections quickly. Throughput on high-latency paths and on lossy paths is limited by the congestion window, not by link bandwidth, so adding bandwidth does not help. Watch retransmissions as well as latency.',
    misconceptions: [
      {
        claim: 'A fast link means every TCP connection uses its full speed from the first byte.',
        correction:
          'Each connection ramps up from a small window. On a long round trip the ramp-up can take many round trips, so short transfers may never reach the link speed.',
      },
      {
        claim: 'Packet loss only costs the retransmission of the lost packet.',
        correction:
          'The sender also treats loss as a sign of congestion and shrinks its window, so the throughput stays lower for some time afterwards.',
      },
    ],
    modelAnswer:
      'A new TCP connection starts with a small congestion window and grows it as acknowledgements arrive, one round trip at a time, so the early part of a transfer is slow, especially over a long round trip. Loss makes the sender shrink the window again. A reused connection has already grown its window. So I would keep warm connections in a pool, and I would look at retransmissions rather than at link bandwidth.',
    followUps: [
      {
        prompt: 'The service must stay stateless and may only open a few connections per hour. What else reduces the cost?',
        difficulty: 'advanced',
        keyPoints: [
          'Fetch several files over one connection with HTTP/2 or keep-alive instead of one connection per file',
          'Place the service or a cache closer, which shortens the round trip and so every growth step',
          'Review settings of the TCP stack such as initial window only with measurements and the path in mind',
        ],
      },
    ],
    prerequisites: ['TCP connections', 'Round-trip time', 'Connection pooling'],
    versions: [],
    references: [
      {
        title: 'RFC 5681: TCP Congestion Control',
        url: 'https://www.rfc-editor.org/rfc/rfc5681',
        kind: 'spec',
        locator: 'Section 3.1, Slow Start and Congestion Avoidance; Section 4.1, Restarting Idle Connections',
      },
      {
        title: 'RFC 6928: Increasing TCP\'s Initial Window (experimental)',
        url: 'https://www.rfc-editor.org/rfc/rfc6928',
        kind: 'spec',
        locator: 'Section 2 (initial window of up to 10 segments)',
      },
    ],
    hints: ['Which limit grows over time on a connection, the receiver window or the congestion window?'],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '27df47fae9ca5f51',
      limitations:
        'Checked against RFC 5681 sections 3.1 and 4.1 and RFC 6928. Growth by one round trip at a time is the standard analysis. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-019',
    tags: ['nat', 'napt', 'port-forwarding', 'translation-table', 'inbound-connections'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What network address translation does with addresses and ports',
    prompt:
      'Forty application servers with private addresses reach a partner API through one NAT gateway that has a single public address. Nobody on the internet can open a connection to those servers. Select all statements that are true.',
    options: [
      {
        id: 'rewrite-table',
        text: 'For an outbound connection the gateway rewrites the source address and port and stores the pair of old and new values in a translation table, which it uses to translate the replies back.',
        rationale:
          'Correct. This is the core of address and port translation as RFC 3022 describes it: a binding is created when the first outgoing packet of a session passes, and later packets in both directions use it.',
      },
      {
        id: 'no-entry',
        text: 'A packet arriving from outside for which no table entry exists has no known internal host, so a new inbound connection fails unless a port forwarding rule maps that port to a host.',
        rationale:
          'Correct. Traditional NAT treats sessions as outbound only. Inbound access needs a static mapping, which is what port forwarding configures.',
      },
      {
        id: 'share-address',
        text: 'Many internal hosts can share the single public address because the gateway assigns different external ports to different internal address and port pairs.',
        rationale:
          'Correct. This is address and port translation: the transport port is part of what identifies a mapping, so connections from different hosts stay apart.',
      },
      {
        id: 'ports-unchanged',
        text: 'The gateway changes only the address; port numbers pass through unchanged.',
        rationale:
          'Port translation is what lets many hosts share one address. If ports were never changed, two hosts using the same source port to the same destination would collide.',
      },
      {
        id: 'known-address',
        text: 'An outside host that knows the public address and a port of the gateway can always open a connection to a server behind it, because the gateway forwards whatever it receives.',
        rationale:
          'Without a matching mapping or a forwarding rule the gateway has nowhere to send the packet. Knowing the public address is not enough.',
      },
      {
        id: 'udp-only',
        text: 'Port forwarding is needed only for UDP, because the TCP handshake lets the gateway learn which internal host should receive an inbound connection.',
        rationale:
          'A TCP handshake started from outside is the very case with no mapping. The gateway cannot learn the target host from a first inbound packet, for TCP or UDP.',
      },
    ],
    answer: ['rewrite-table', 'no-entry', 'share-address'],
    explanation:
      'Network address translation sits between a private network and the outside. For an outbound packet it replaces the private source address, and with port translation also the source port, by an address and port of its own, and it records the mapping in a **translation table**. RFC 3022 describes a binding being created when the first outgoing session starts, and later packets of the session in both directions being translated with it. Because ports are part of the mapping, many internal hosts can share one public address.\n\nThe table also explains why a host behind NAT cannot receive new inbound connections: an inbound packet that matches no entry has no internal destination. RFC 3022 notes that in traditional NAT sessions are outbound from the private network, with inbound sessions possible only through static mappings for chosen hosts. Port forwarding is such a static mapping from a public port to an internal host and port.',
    productionImplications:
      'Servers behind a NAT gateway can call out freely, but a service that must accept inbound connections needs a forwarding rule or a load balancer with a public address. Because all outbound connections share the gateway public addresses, a very large number of connections to one destination can run out of the ports available on a public address (this is a general practical consequence of port translation, not a figure from RFC 3022), and the translation table state also means that connections depend on the gateway remembering them.',
    misconceptions: [
      {
        claim: 'NAT only swaps the IP address.',
        correction:
          'Address and port translation also rewrites the transport port, which is what allows many hosts to share one public address.',
      },
      {
        claim: 'Anything that can reach the gateway public address can reach the hosts behind it.',
        correction:
          'Inbound packets without a table entry or a forwarding rule are not delivered to any internal host.',
      },
    ],
    modelAnswer:
      'The gateway rewrites the source address and port of outbound packets and remembers the mapping in a translation table, so it can translate the replies back. Because ports are part of the mapping, many hosts share one public address. A new inbound connection matches no table entry, so it goes nowhere unless a port forwarding rule maps a public port to a specific internal host.',
    followUps: [
      {
        prompt: 'Two hundred hosts call the same partner endpoint through one NAT gateway and some calls fail at peak. What do you check?',
        difficulty: 'advanced',
        keyPoints: [
          'The number of simultaneous mappings to one destination address and port is limited by the ports available per public address',
          'Add public addresses to the gateway, or reuse connections with pooling so fewer mappings exist',
          'Look at gateway metrics for port allocation errors before changing the application',
        ],
      },
    ],
    prerequisites: ['IP addresses and ports', 'TCP connections'],
    versions: [],
    references: [
      {
        title: 'RFC 3022: Traditional IP Network Address Translator (Traditional NAT)',
        url: 'https://www.rfc-editor.org/rfc/rfc3022',
        kind: 'spec',
        locator: 'Section 2 (Overview, outbound sessions and static maps), Section 2.2 (NAPT) and Section 3.1 (Address binding)',
      },
    ],
    estimatedSeconds: 110,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '8aeb3c69d57abe15',
      limitations:
        'Checked against RFC 3022. Port exhaustion is described as a practical consequence, not from a cited source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-020',
    tags: ['nat', 'idle-timeout', 'keep-alive', 'connection-pool', 'silent-drop'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'First request after a quiet period hangs until the read timeout',
    prompt:
      'A batch service reaches a partner API through a NAT gateway. Its HTTP client pool keeps connections for reuse, with a pool idle limit of 30 minutes. The gateway documentation says it forgets a TCP mapping after **300 seconds** without traffic. Traffic comes in bursts. Opening a new connection to the partner costs about 100 ms, which the team accepts.\n\nAfter a quiet period of 10 minutes or more, the first request on a pooled connection hangs until the 30 s read timeout and then fails. Nothing is logged on the partner side. A retry on a new connection succeeds at once, and no connection reset is ever seen. Which change fits best?',
    options: [
      {
        id: 'short-idle',
        text: 'Set the pool idle limit to 120 seconds, below the gateway timeout of 300 seconds.',
        rationale:
          'Correct. The gateway silently dropped the mapping, so neither endpoint was told. The client believes the connection is open and its packets are discarded. Closing idle connections earlier than the gateway forgets them removes the stale connections, and opening a new one costs only 100 ms.',
      },
      {
        id: 'default-keepalive',
        text: 'Enable TCP keepalives on the pooled connections and leave the operating system defaults in place.',
        rationale:
          'TCP keepalive defaults are typically hours: RFC 5382 notes, citing RFC 1122, that keepalive packets are by default sent every 2 hours when enabled. That is far longer than 300 seconds, so the mapping would already be gone before the first probe. Keepalives with an interval below 300 seconds would work, but the option leaves the defaults in place.',
      },
      {
        id: 'long-read',
        text: 'Raise the read timeout from 30 seconds to 5 minutes so the response has more time to arrive.',
        rationale:
          'The response will never arrive: the gateway discards the packets of the dead mapping. A longer read timeout only makes each failure last longer.',
      },
      {
        id: 'bigger-pool',
        text: 'Double the pool size so that more connections are available after a quiet period of 10 minutes.',
        rationale:
          'More pooled connections are just as stale after a quiet period. The failure depends on how long a connection has been idle, not on how many connections exist.',
      },
      {
        id: 'retry-only',
        text: 'Keep the settings and add an automatic retry for read timeouts.',
        rationale:
          'The retry hides the failure but adds the full 30 s wait to every affected request, and retrying non-idempotent calls can duplicate effects. The stale connection is still the cause.',
      },
    ],
    answer: 'short-idle',
    explanation:
      'A NAT gateway keeps state for each connection. RFC 5382 allows a NAT to abandon a connection it cannot tell is active, and it leaves open whether the NAT then sends a reset or silently drops packets. It also requires the idle timeout for established connections to be at least 2 hours 4 minutes, so the 300 seconds of this gateway is much shorter than that RFC requires; real gateways and firewalls are often configured with short timeouts anyway, and the scenario gives the value as a fact. Here the gateway drops silently: the symptom is a hang until the read timeout, with no reset and nothing in the partner log, and a fresh connection works. The failing connections are those idle for more than 300 seconds.\n\nThere are two designs. **Keepalives** send a small packet before the idle limit of the middlebox expires, which keeps the mapping alive; the interval must be below the gateway timeout, and the usual OS default of two hours is far too long. A **shorter pool idle or lifetime limit** closes connections before the mapping can vanish. It is the better choice when connections are cheap to open, as stated here, and when the bursts are far apart, because keepalives would then keep many connections alive for nothing. Keepalives win when connections are expensive to establish or must stay open, such as long-lived streams.',
    productionImplications:
      'Look up the idle timeout of every middlebox on the path (NAT gateways, firewalls, load balancers) and configure pools below the smallest one, with some margin. Silent drops show up as read timeouts rather than resets, which makes them easy to misdiagnose as slow servers. Check whether failures correlate with idle time, as the 10 minute pattern did here. For connections that must remain open, set keepalive intervals well below the timeout and tune them in the client, not only in the OS.',
    misconceptions: [
      {
        claim: 'If a connection is dropped, the client always receives a reset or a close.',
        correction:
          'A middlebox may discard the state without informing either endpoint. The next packets are then dropped and the client sees only silence until a timeout.',
      },
      {
        claim: 'Turning on TCP keepalives always protects idle connections from middleboxes.',
        correction:
          'Only when the probe interval is shorter than the idle timeout of the middlebox. Operating system defaults are usually hours.',
      },
    ],
    modelAnswer:
      'The symptom is a hang without a reset, and only after more than five minutes of idleness, which matches the gateway forgetting the mapping silently. Since a new connection costs only 100 ms, I would set the pool idle limit below the gateway timeout, for example two minutes. Keepalives would also work, but only with an interval under 300 seconds, not the OS default of hours, and they are better for connections that must stay open.',
    followUps: [
      {
        prompt: 'The same service now holds a long-lived streaming connection through the gateway that is idle for minutes at a time. What do you do?',
        difficulty: 'expert',
        keyPoints: [
          'Closing the connection is not an option, so send application-level or TCP keepalives with an interval clearly below the gateway timeout',
          'Detect dead peers with a timeout on missing replies or heartbeats and reconnect with backoff',
          'Check every other device on the path for its own idle limit, and use the smallest value',
        ],
      },
    ],
    prerequisites: ['TCP connections', 'Connection pooling', 'NAT'],
    versions: [],
    references: [
      {
        title: 'RFC 5382: NAT Behavioral Requirements for TCP',
        url: 'https://www.rfc-editor.org/rfc/rfc5382',
        kind: 'spec',
        locator: 'Section 5, REQ-5',
      },
    ],
    hints: ['No reset and nothing in the partner log: who still knows about the connection?'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '5e504d9094adf43f',
      limitations:
        'Checked against RFC 5382 REQ-5. The 300 second gateway timeout is a fictional setting, shorter than RFC 5382 requires; that real gateways are often configured shorter is practice. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'networking-transport-021',
    tags: ['network-layers', 'ethernet', 'mac-address', 'ip-address', 'ports'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Which layer owns which identifier',
    prompt:
      'A request from a browser to `https://shop.example/cart` uses several identifiers on its way. Match each description with the layer of the four-layer Internet model (link, internet, transport, application) at which it is used. One layer on the right is not used.',
    left: [
      { id: 'mac', text: 'A 48-bit hardware address that a switch uses to forward a frame to a device on the same local network.' },
      { id: 'ip', text: 'An address that routers use to forward a packet towards the destination network; it normally stays the same from source to destination.' },
      { id: 'port', text: 'A 16-bit number that tells the receiving host which socket or process gets the data.' },
      { id: 'host', text: 'The `Host: shop.example` header, which lets one server address serve several websites.' },
    ],
    right: [
      { id: 'r-link', text: 'Link layer (Ethernet)' },
      { id: 'r-internet', text: 'Internet layer (IP)' },
      { id: 'r-transport', text: 'Transport layer (TCP or UDP)' },
      { id: 'r-app', text: 'Application layer (HTTP)' },
      { id: 'r-physical', text: 'Physical layer (cables, radio, voltages)' },
    ],
    pairs: { mac: 'r-link', ip: 'r-internet', port: 'r-transport', host: 'r-app' },
    explanation:
      'Each layer adds its own header to the data it receives from the layer above (**encapsulation**) and uses its own kind of address. HTTP puts the `Host` header in the message. TCP adds source and destination **ports**, which identify the two sockets on the hosts. IP adds source and destination **IP addresses**, which routers use to move the packet between networks. Ethernet adds source and destination **MAC addresses**, which are valid only on one local link: a frame is rebuilt with new MAC addresses at every router. RFC 1122 describes the Internet protocol suite as link, IP (internet) and transport layers with applications above them. The physical layer belongs to the OSI model and is not part of the Internet model; it is the unused entry here.',
    productionImplications:
      'Debugging goes faster when you ask which layer an address belongs to. A packet capture shows all four headers, and a failure usually sits at one layer: wrong IP or route (internet), a closed port (transport), a missing `Host` header or wrong virtual host (application). Load balancers are named after the layer they inspect: a layer 4 balancer looks at IP addresses and ports, a layer 7 balancer reads HTTP. Firewall rules, security groups and network policies are written against IP ranges and ports for the same reason.',
    misconceptions: [
      {
        claim: 'A MAC address identifies a device across the whole internet, like an IP address.',
        correction: 'MAC addresses matter only on one local network. At each router the frame is discarded and a new one is built, while the IP addresses stay the same.',
      },
      {
        claim: 'The port belongs to the IP layer.',
        correction: 'Ports are a transport layer concept (TCP and UDP). IP delivers a packet to a host; the transport protocol chooses the socket on that host.',
      },
    ],
    modelAnswer:
      'The MAC address is link layer and only has meaning on the local network. The IP address is internet layer; routers use it to move the packet between networks. The port belongs to the transport layer, TCP or UDP, and selects the socket on the destination host. The Host header is application layer, part of HTTP. The physical layer, cables and signals, is the one I did not need. Each layer wraps the data from the layer above with its own header, which is why a capture shows all four.',
    followUps: [
      {
        prompt: 'Which of these headers can a layer 4 load balancer use to choose a backend, and which can it not?',
        difficulty: 'intermediate',
        keyPoints: [
          'It sees IP addresses and TCP or UDP ports, so it can balance by connection or by a hash of the addresses and ports',
          'It cannot read the Host header, the path or cookies without terminating the connection, which is what a layer 7 balancer does',
          'With TLS passed through, even a layer 7 device cannot read HTTP unless it terminates TLS',
        ],
      },
    ],
    prerequisites: ['Client-server communication'],
    versions: [],
    references: [
      {
        title: 'RFC 1122: Requirements for Internet Hosts - Communication Layers',
        url: 'https://www.rfc-editor.org/rfc/rfc1122',
        kind: 'spec',
        locator: 'Section 1.1.3, Internet Protocol Suite',
      },
      {
        title: 'RFC 9110: HTTP Semantics',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 7.2, Host and :authority',
      },
    ],
    hints: ['Which of these only makes sense between two devices connected to the same switch?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Key, distractors and claims read against RFC 1122 (layers) and RFC 9110 (Host). Not verified: the layer 4 versus layer 7 balancer remarks and the OSI model, which come from existing content.', fingerprint: '171a66288c7727e4' },
  },
  {
    id: 'networking-transport-022',
    tags: ['ethernet', 'arp', 'default-gateway', 'routing', 'subnet'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Two packets from one host: a neighbour and a server in another subnet',
    prompt:
      'Host A has the address `10.0.1.20/24` and the default gateway `10.0.1.1` (a router). Host B, `10.0.1.31`, is on the same switch. Server S, `10.0.2.50`, is in another subnet, behind the router. A sends one IP packet to B and one to S. Which statement describes the **Ethernet destination address** that A puts in each frame and what the router does with S\'s packet?',
    options: [
      {
        id: 'gateway-for-remote',
        text: 'For B, A uses B\'s MAC address, which it learns with ARP. For S, A uses the router\'s MAC address, learned with ARP for `10.0.1.1`. The router forwards the packet with a new Ethernet header and leaves the destination IP address `10.0.2.50` unchanged.',
        rationale:
          'Correct. `10.0.1.31` is inside `10.0.1.0/24`, so A sends directly to B. `10.0.2.50` is not, so A sends the frame to the default gateway while the IP header still names S. The router chooses the next hop from its routing table and builds a new frame for the next link.',
      },
      {
        id: 'arp-for-server',
        text: 'For both, A uses the MAC address of the destination host. A learns S\'s MAC address with an ARP request that the router passes on to S\'s network.',
        rationale:
          'ARP is a broadcast on one local link, and routers do not forward link-layer broadcasts. A can only learn the MAC addresses of hosts on its own network, so for S it must address the gateway.',
      },
      {
        id: 'gateway-for-all',
        text: 'A sends every frame to the router\'s MAC address, including the one for B, and the router sends B\'s packet back out of the same interface.',
        rationale:
          'The local/remote decision compares the destination with the connected network. A destination inside `10.0.1.0/24` is on-link and is sent directly. Routing every packet through the gateway would waste capacity and add a hop.',
      },
      {
        id: 'router-rewrites-ip',
        text: 'For S, A uses the router\'s MAC address, and the router replaces the destination IP address with the address of its next hop, so that each link carries a packet addressed to the device at its far end.',
        rationale:
          'The MAC address changes at every hop, but the destination IP address does not. Rewriting it would make the packet unaddressable to S. Only NAT devices rewrite IP addresses, and then the source or destination for a different reason.',
      },
    ],
    answer: 'gateway-for-remote',
    explanation:
      'A host first decides whether the destination is **on-link**: it compares the destination address with its own address and prefix length. `10.0.1.20/24` covers `10.0.1.0` to `10.0.1.255`, so `10.0.1.31` is on-link and `10.0.2.50` is not (RFC 1122 Section 3.3.1.1, the local/remote decision). For an on-link destination the host needs the destination\'s MAC address, which it asks for with **ARP**: a broadcast request on the local network ("who has 10.0.1.31?") and a unicast reply (RFC 826). For a remote destination the host sends the frame to its **default gateway**, so it resolves the MAC address of `10.0.1.1` instead. The IP header still carries S\'s address. The router removes the Ethernet header, looks up the destination in its routing table (the longest matching prefix wins), decrements the TTL and builds a new Ethernet header for the next link. Source and destination MAC addresses therefore change at every hop; the IP addresses do not (unless a NAT device rewrites them).',
    productionImplications:
      'This is why a wrong subnet mask or default gateway produces confusing symptoms: a host with a mask that is too wide thinks remote hosts are local, ARPs for them and never gets an answer; a host with no or a wrong gateway reaches its own subnet but nothing else. Cloud virtual networks hide ARP but keep the model: routes decide whether traffic leaves the subnet, and a missing route or a security group blocks traffic at the internet layer. When you debug "can reach the neighbour but not the server", check the prefix length, the gateway and the route table before blaming the application.',
    misconceptions: [
      {
        claim: 'The destination MAC address of a packet stays the same from the sender to the final host.',
        correction: 'It describes only the next device on the current link. Each router builds a new frame with the MAC address of the next hop. The destination IP address is what stays the same.',
      },
      {
        claim: 'A host can resolve the MAC address of any IP address with ARP.',
        correction: 'ARP works only on the local network. For off-link destinations the host resolves the gateway.',
      },
    ],
    modelAnswer:
      'A compares each destination with its own prefix. 10.0.1.31 is inside 10.0.1.0/24, so A uses ARP to find B\'s MAC address and sends the frame straight to B. 10.0.2.50 is outside, so A sends the frame to the default gateway: it ARPs for 10.0.1.1 and puts the router\'s MAC address in the frame, while the IP header still says 10.0.2.50. The router looks up the longest matching route, builds a new Ethernet header for the next link and forwards the packet without changing the destination IP.',
    followUps: [
      {
        prompt: 'Host A is configured as `10.0.1.20/16` by mistake. What happens when it tries to reach S at `10.0.2.50`?',
        difficulty: 'advanced',
        keyPoints: [
          'With a /16 prefix, 10.0.2.50 looks on-link, so A sends an ARP request for it instead of using the gateway',
          'The request stays on A\'s local network; unless S is really there or the router answers with proxy ARP, no reply arrives',
          'Traffic to S fails while traffic to the local /24 works, which points to the prefix length',
        ],
      },
    ],
    prerequisites: ['IP addresses and prefixes', 'Layers of the network model'],
    versions: [],
    references: [
      {
        title: 'RFC 1122: Requirements for Internet Hosts - Communication Layers',
        url: 'https://www.rfc-editor.org/rfc/rfc1122',
        kind: 'spec',
        locator: 'Section 3.3.1, Routing Outbound Datagrams (local/remote decision)',
      },
      {
        title: 'RFC 826: An Ethernet Address Resolution Protocol',
        url: 'https://www.rfc-editor.org/rfc/rfc826',
        kind: 'spec',
      },
      {
        title: 'RFC 4632: Classless Inter-domain Routing (CIDR)',
        url: 'https://www.rfc-editor.org/rfc/rfc4632',
        kind: 'spec',
        locator: 'Section 5.1 (longest-match forwarding)',
      },
    ],
    hints: ['Is the destination inside the prefix of A\'s own address? What does ARP reach?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Key and claims read against RFC 826 (ARP broadcast), RFC 1122 3.3.1.1 (local/remote decision) and RFC 4632 (longest match). Not verified: the proxy ARP follow-up, and behaviour of cloud virtual networks, which emulate ARP.', fingerprint: '72b8051f5f5a38c5' },
  },
  {
    id: 'networking-transport-023',
    tags: ['ip-addresses', 'private-addresses', 'loopback', 'link-local', 'cidr'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'IPv4 addresses that are never reachable on the public internet',
    prompt:
      'A partner asks you to allow-list the IPv4 address your service will call them from, and says: "we reject anything that is not a public internet address". A teammate has pasted addresses seen on different machines. Select **all** addresses that are **not** public internet addresses, that is, that routers on the public internet do not route to.',
    options: [
      {
        id: 'ten',
        text: '`10.4.7.9`',
        rationale: 'Not public. `10.0.0.0/8` is one of the three private ranges of RFC 1918.',
      },
      {
        id: 'one-seven-two-twenty',
        text: '`172.20.30.4`',
        rationale: 'Not public. RFC 1918 reserves `172.16.0.0/12`, which runs from `172.16.0.0` to `172.31.255.255`, so 172.20 is inside it.',
      },
      {
        id: 'one-seven-two-thirty-two',
        text: '`172.32.0.5`',
        rationale: 'Public. The private block ends at `172.31.255.255`; the first octet being 172 is not enough. This address is outside `172.16.0.0/12`.',
      },
      {
        id: 'one-nine-two',
        text: '`192.168.200.1`',
        rationale: 'Not public. `192.168.0.0/16` is the third RFC 1918 private range.',
      },
      {
        id: 'link-local',
        text: '`169.254.10.7`',
        rationale: 'Not public. `169.254.0.0/16` is the IPv4 link-local range of RFC 3927, used when no address could be configured, and valid only on the local link.',
      },
      {
        id: 'loopback',
        text: '`127.0.0.2`',
        rationale: 'Not public. The whole of `127.0.0.0/8` is loopback, not only `127.0.0.1`. RFC 1122 says that addresses of this form must not appear outside a host.',
      },
      {
        id: 'public-dns',
        text: '`8.8.8.8`',
        rationale: 'Public. It is a widely used public DNS resolver address, routed on the internet.',
      },
    ],
    answer: ['ten', 'one-seven-two-twenty', 'one-nine-two', 'link-local', 'loopback'],
    explanation:
      'Several IPv4 ranges are reserved for use that never leaves a network. RFC 1918 sets aside three **private** blocks: `10.0.0.0/8`, `172.16.0.0/12` and `192.168.0.0/16`. Hosts in them can talk to each other, and reach the internet only through **NAT**, which presents a public address. `169.254.0.0/16` is **link-local** (RFC 3927): hosts give themselves such an address when they find no other, and routers do not forward it. `127.0.0.0/8` is **loopback** (RFC 1122): packets to it never leave the host. Prefix arithmetic matters, because `172.16.0.0/12` covers only the second octets 16 to 31, so `172.32.0.5` is public. A host with a service behind NAT therefore shows a private address locally and a different public address to the partner; the address to allow-list is the public one of the NAT gateway. IPv6 has its own equivalents: `::1` is loopback, and `fc00::/7` is reserved for unique local addresses (RFC 4193).',
    productionImplications:
      'Private ranges cause real incidents: two networks that both use `10.0.0.0/16` cannot be joined by a VPN or peering without renumbering, so plan address space across accounts and offices before you need it. A pod or VM that shows `169.254.x.x` failed to get an address. A service that listens only on `127.0.0.1` cannot be reached from another machine or from outside a container, which is a frequent cause of "works locally, not in Docker". When a partner asks for an IP to allow-list, give the public egress address of your NAT gateway, not an address you see on the machine.',
    misconceptions: [
      {
        claim: 'Every address starting with 172 is private.',
        correction: 'Only `172.16.0.0` to `172.31.255.255` is private. Check the prefix length, not just the first octet.',
      },
      {
        claim: '`127.0.0.1` is the only loopback address.',
        correction: 'The whole `127.0.0.0/8` block is loopback in IPv4, more than sixteen million addresses.',
      },
    ],
    modelAnswer:
      'The private ranges are 10/8, 172.16/12 and 192.168/16, so 10.4.7.9, 172.20.30.4 and 192.168.200.1 are private. 169.254/16 is link-local, which hosts use when they could not get an address, and 127/8 is all loopback, so 127.0.0.2 counts too. 172.32.0.5 is a trap: the 172 private block stops at 172.31.255.255, so that one is public, like 8.8.8.8. For the allow-list I would give the partner the public egress address of our NAT gateway.',
    followUps: [
      {
        prompt: 'Two companies merge and both use `10.0.0.0/16` in their networks. What is the problem and what are the options?',
        difficulty: 'advanced',
        keyPoints: [
          'Routing needs a destination address to identify one network, so overlapping ranges cannot be routed between without translation',
          'Renumber one side, or put a NAT between them for the overlapping part, which makes logs and ACLs harder to read',
          'Plan non-overlapping blocks centrally; this is also the reason cloud VPC peering refuses overlapping CIDR ranges',
        ],
      },
    ],
    prerequisites: ['IP addresses', 'CIDR prefixes'],
    versions: [],
    references: [
      {
        title: 'RFC 1918: Address Allocation for Private Internets',
        url: 'https://www.rfc-editor.org/rfc/rfc1918',
        kind: 'spec',
        locator: 'Section 3, Private Address Space',
      },
      {
        title: 'RFC 3927: Dynamic Configuration of IPv4 Link-Local Addresses',
        url: 'https://www.rfc-editor.org/rfc/rfc3927',
        kind: 'spec',
        locator: 'Section 1 (169.254/16 prefix)',
      },
      {
        title: 'RFC 1122: Requirements for Internet Hosts - Communication Layers',
        url: 'https://www.rfc-editor.org/rfc/rfc1122',
        kind: 'spec',
        locator: 'Section 3.2.1.3, Addressing (loopback, { 127, <any> })',
      },
      {
        title: 'RFC 4193: Unique Local IPv6 Unicast Addresses',
        url: 'https://www.rfc-editor.org/rfc/rfc4193',
        kind: 'spec',
        locator: 'Section 3.1 (FC00::/7 prefix)',
      },
    ],
    hints: ['What are the exact bounds of 172.16.0.0/12?'],
    estimatedSeconds: 80,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Ranges checked with Python ipaddress and RFC 3927 and RFC 1122 (fetched). RFC 1918 and RFC 4193 were not re-fetched; their ranges are standard and the arithmetic was confirmed. Not verified: the VPC peering remark in the follow-up.', fingerprint: '299f58fbe8415a99' },
  },
  {
    id: 'networking-transport-024',
    tags: ['dns', 'nxdomain', 'servfail', 'dig', 'troubleshooting'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Two names that both fail with "Could not resolve host"',
    prompt:
      'Two calls fail with the same curl error, exit code 6. You run `dig` from the same container against the resolver it uses (192.0.2.53). Which conclusion do the exhibits support?',
    exhibits: [
      {
        id: 'curl',
        kind: 'code',
        language: 'plaintext',
        title: 'curl in the client container, observed in a local run (docs/verification/part7b/network-diagnosis.md)',
        code: code`
          $ curl -sS -o /dev/null http://nope.shop.test/; echo exit=$?
          curl: (6) Could not resolve host: nope.shop.test
          exit=6
          $ curl -sS -o /dev/null http://api.broken.test/; echo exit=$?
          curl: (6) Could not resolve host: api.broken.test
          exit=6
        `,
      },
      {
        id: 'dig-nope',
        kind: 'code',
        language: 'plaintext',
        title: 'dig @192.0.2.53 nope.shop.test (observed, same run)',
        code: code`
          ;; ->>HEADER<<- opcode: QUERY, status: NXDOMAIN, id: 6499
          ;; flags: qr aa rd; QUERY: 1, ANSWER: 0, AUTHORITY: 1, ADDITIONAL: 1
          ;; AUTHORITY SECTION:
          shop.test.    3600  IN  SOA  ns.shop.test. admin.shop.test. 2026121201 7200 3600 1209600 60
        `,
      },
      {
        id: 'dig-broken',
        kind: 'code',
        language: 'plaintext',
        title: 'dig @192.0.2.53 api.broken.test +tries=1 +time=15 (observed, same run)',
        code: code`
          ;; ->>HEADER<<- opcode: QUERY, status: SERVFAIL, id: 36140
          ;; flags: qr rd; QUERY: 1, ANSWER: 0, AUTHORITY: 0, ADDITIONAL: 1
          ;; Query time: 6010 msec
          ;; SERVER: 192.0.2.53#53(192.0.2.53) (UDP)
        `,
      },
    ],
    options: [
      {
        id: 'two-kinds',
        text: 'Different DNS failures: the authoritative server says nope.shop.test does not exist (NXDOMAIN, aa flag, SOA), so the record or name is wrong; for api.broken.test the resolver got no answer (SERVFAIL after 6 s), so look at the resolver and its upstreams.',
        rationale:
          'Correct. NXDOMAIN is a definite answer that the name does not exist. SERVFAIL means the server failed to produce an answer. curl reports both as exit code 6.',
      },
      {
        id: 'resolver-unreachable',
        text: 'The resolver at 192.0.2.53 is unreachable from the container: both lookups timed out on the way to it, so the network path to the resolver (routes, policies, the resolv.conf entry) must be fixed before anything else.',
        rationale:
          'dig received answers from 192.0.2.53 with a status in the header. An unreachable resolver gives "communications error to ...: timed out" and "no servers could be reached", with no header at all.',
      },
      {
        id: 'both-missing',
        text: 'Both names are missing from their zones: curl exit code 6 means the resolver returned NXDOMAIN, and the slower answer for api.broken.test only reflects a larger zone, so two records must be created.',
        rationale:
          'Exit code 6 means only that the host name could not be resolved, for any reason. The second name failed with SERVFAIL, which says nothing about whether the record exists.',
      },
      {
        id: 'service-down',
        text: 'The two target services are down: curl could not open a connection to either of them and reports this as a resolution error, so the services must be restarted before DNS is looked at.',
        rationale:
          'Resolution happens before any connection. Without an address curl never tried to connect, so the exhibits say nothing about the services.',
      },
    ],
    answer: 'two-kinds',
    explanation:
      'The application sees one symptom, "Could not resolve host" with curl exit code 6, for different failures. `dig` against the resolver the container actually uses tells them apart from the header:\n\n- **NXDOMAIN** (response code 3 in RFC 1035) with the `aa` flag and the zone\'s SOA in the authority section: a server authoritative for `shop.test` states that the name does not exist. The fix is the record or the name being used. Resolvers cache this negative answer, for at most the SOA\'s minimum field (60 s here) under RFC 2308.\n- **SERVFAIL** (response code 2) after 6 s: the server could not produce an answer. In this run CoreDNS forwarded `broken.test` to an upstream that did not exist, and its query log shows the request taking 6 s with no response code of its own. In production the same picture comes from a failing upstream or authoritative server, or from DNSSEC validation failures.\n- **No answer at all**: "communications error ... timed out" and "no servers could be reached" mean the resolver itself was not reached. That is a third case, not shown in the exhibits.\n\nRun the check from inside the failing container or pod, because its resolver configuration can differ from the host\'s.',
    productionImplications:
      'Log the resolver error class, not only "unknown host": NXDOMAIN, SERVFAIL and a resolver timeout send you to different teams. Watch SERVFAIL rates on your resolvers; a spike usually means an upstream or authoritative problem that affects many names at once.',
    modelAnswer:
      'Both are DNS failures, but different ones. The first name gets NXDOMAIN with the authoritative flag and the SOA: the name does not exist, so the record or the name is wrong. The second gets SERVFAIL after six seconds: the resolver could not get an answer, so I look at the resolver and its upstreams. curl collapses both into exit code 6, which is why I check with dig from inside the container.',
    misconceptions: [
      {
        claim: '"Could not resolve host" means the record does not exist.',
        correction: 'It covers NXDOMAIN, SERVFAIL and an unreachable resolver. Only dig or the resolver\'s log shows which.',
      },
    ],
    followUps: [
      {
        prompt: 'The record for nope.shop.test is created at 10:00. A client that got NXDOMAIN at 09:59:30 still fails at 10:00:10. Why, and for how long can it last?',
        difficulty: 'intermediate',
        keyPoints: [
          'Resolvers cache negative answers (RFC 2308)',
          'The negative TTL is bounded by the SOA minimum field and the SOA record TTL, 60 s here',
          'Client libraries and runtimes may cache too',
        ],
        modelAnswer:
          'The resolver cached the NXDOMAIN answer. Negative caching lasts for the lesser of the SOA record\'s TTL and its minimum field, here 60 seconds, so the client can keep failing until about 10:00:30, longer if the client library caches as well.',
      },
    ],
    prerequisites: ['DNS resolution'],
    versions: [{ tech: 'Tools', range: 'DiG 9.18.49, curl 8.14.1, CoreDNS 1.11.1', note: 'Outputs observed on Alpine 3.20 containers (docs/verification/part7b/network-diagnosis.md).' }],
    references: [
      { title: 'RFC 1035: Domain Names, Implementation and Specification', url: 'https://www.rfc-editor.org/rfc/rfc1035', kind: 'spec', locator: 'Section 4.1.1, RCODE values' },
      { title: 'RFC 2308: Negative Caching of DNS Queries', url: 'https://www.rfc-editor.org/rfc/rfc2308', kind: 'spec', locator: 'Section 5' },
      { title: 'BIND 9 documentation: dig manual page', url: 'https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility', kind: 'official' },
      { title: 'curl manual page: exit codes', url: 'https://curl.se/docs/manpage.html', kind: 'official' },
    ],
    estimatedSeconds: 180,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'f80a43d74cd94da3',
    },
  },
  {
    id: 'networking-transport-025',
    tags: ['tcp', 'connection-refused', 'connect-timeout', 'tcpdump', 'ss', 'troubleshooting'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Refused or dropped: reading curl, ss and tcpdump',
    prompt:
      'Two backends on port 8080 cannot be reached from a client container (192.0.2.100). DNS resolves both. The exhibits show `curl -v` to each, `ss -tan` during a second attempt to the second backend, and `tcpdump` on the client during both attempts. Which reading is correct?',
    exhibits: [
      {
        id: 'curl',
        kind: 'code',
        language: 'plaintext',
        title: 'curl -sv --connect-timeout 3, observed in a local run (docs/verification/part7b/network-diagnosis.md)',
        code: code`
          $ curl -sv --connect-timeout 3 http://closed.shop.test:8080/
          *   Trying 192.0.2.30:8080...
          * connect to 192.0.2.30 port 8080 from 192.0.2.100 port 41198 failed: Connection refused
          * Failed to connect to closed.shop.test port 8080 after 0 ms: Could not connect to server
          exit=7
          $ curl -sv --connect-timeout 3 http://filtered.shop.test:8080/
          *   Trying 192.0.2.40:8080...
          * Connection timed out after 3002 milliseconds
          exit=28
        `,
      },
      {
        id: 'ss',
        kind: 'code',
        language: 'plaintext',
        title: 'ss -tan in the client during a second attempt to 192.0.2.40 (observed)',
        code: code`
          State    Recv-Q Send-Q Local Address:Port  Peer Address:Port
          LISTEN   0      4096      127.0.0.11:40813      0.0.0.0:*
          SYN-SENT 0      1        192.0.2.100:57056   192.0.2.40:8080
        `,
      },
      {
        id: 'tcpdump',
        kind: 'code',
        language: 'plaintext',
        title: "tcpdump -nn -i eth0 'tcp port 8080' in the client (observed; TCP options trimmed)",
        code: code`
          09:28:59.208260 IP 192.0.2.100.41198 > 192.0.2.30.8080: Flags [S], seq 2068528769, win 64240, length 0
          09:28:59.208278 IP 192.0.2.30.8080 > 192.0.2.100.41198: Flags [R.], seq 0, ack 2068528770, win 0, length 0
          09:28:59.353160 IP 192.0.2.100.36616 > 192.0.2.40.8080: Flags [S], seq 491985332, win 64240, length 0
          09:29:00.385837 IP 192.0.2.100.36616 > 192.0.2.40.8080: Flags [S], seq 491985332, win 64240, length 0
          09:29:02.509041 IP 192.0.2.100.57056 > 192.0.2.40.8080: Flags [S], seq 592262269, win 64240, length 0
          09:29:03.585877 IP 192.0.2.100.57056 > 192.0.2.40.8080: Flags [S], seq 592262269, win 64240, length 0
          09:29:05.663916 IP 192.0.2.100.57056 > 192.0.2.40.8080: Flags [S], seq 592262269, win 64240, length 0
        `,
      },
    ],
    options: [
      {
        id: 'refused-and-dropped',
        text: 'The first host is up with nothing listening on 8080: its stack answered the SYN with a reset 18 µs later. The second never answers: the SYN is retransmitted and the socket stays in SYN-SENT, so packets are dropped on the way (firewall, security group, missing host).',
        rationale:
          'Correct. A reset means a live TCP stack refused the connection. Unanswered, retransmitted SYNs mean the packets, or the replies, are lost on the way.',
      },
      {
        id: 'first-host-down',
        text: 'The first host is down and the second is up but busy: a host that is down answers every SYN with a reset at once, while a busy host accepts the SYN late, which is why the second attempt takes 3 s.',
        rationale:
          'A host that is down cannot answer at all; connects to it time out or fail with "No route to host". A reset needs a running TCP stack, which here had no listener on the port.',
      },
      {
        id: 'second-slow-app',
        text: 'The second backend\'s application is overloaded and slow to accept work; raising curl\'s connect timeout to 30 s will let the request through once the backlog clears, while the first host simply has a stopped service.',
        rationale:
          'The TCP handshake never completed: there is no SYN-ACK and no "Connected to" line. A slow application shows up after the connection is established, as a wait for the response.',
      },
      {
        id: 'tls',
        text: 'Both are TLS handshake failures: neither attempt completed a handshake, the first because the server rejected the client hello and the second because the server never sent its certificate.',
        rationale:
          'These are plain HTTP connections on port 8080, and both failed before TCP was established. TLS starts only after the TCP handshake.',
      },
    ],
    answer: 'refused-and-dropped',
    explanation:
      '**Refused.** The client sent a SYN to 192.0.2.30:8080 and received `[R.]`, a reset that acknowledges the SYN, 18 µs later. RFC 9293 requires a reset in reply to a SYN for a port with no listener. The host is up, its kernel is answering, and nothing listens on that port (or the service is bound to another address). curl reports "Connection refused" after 0 ms, exit code 7. Look at the service: is it running, and on which address and port (`ss -ltn` on that host)?\n\n**Dropped.** The SYNs to 192.0.2.40:8080 got no reply. The client retransmitted the same sequence number after about 1 s and then about 2 s (exponential backoff), and `ss` shows the socket in `SYN-SENT`. curl gave up at its 3 s connect timeout with exit code 28. In the run, an `iptables` rule on the target dropped the packets, while a web server was listening behind it. The same picture comes from a security group, a network policy, a wrong route, or a host that is gone. Look at the filtering and routing along the path; the application is not involved yet.\n\nA firewall can also be configured to reject with a reset or an ICMP error, which looks like the first case. So "refused" proves a live device answered, and the next check is whether that device is the intended host.',
    productionImplications:
      'Connect timeouts and refusals need different alerts and runbooks. Keep connect timeouts short (a few seconds) and separate from read timeouts, so that a dropped path fails fast and the log line says which phase failed.',
    modelAnswer:
      'The first backend\'s host is alive and refused the connection: the SYN got a reset within microseconds, so nothing listens on 8080 there. The second backend never answered: the SYN is retransmitted after one and then two seconds, the socket sits in SYN-SENT and curl times out at three seconds, so packets are being dropped on the way, by a firewall, a security group or a missing host. I would look at the service and its bind address for the first, and at filtering and routing for the second.',
    misconceptions: [
      {
        claim: 'Connection refused means the network is broken.',
        correction: 'A refusal is an answer from a live TCP stack. The network delivered the SYN; the port had no listener, or a firewall rejected the connection deliberately.',
      },
    ],
    followUps: [
      {
        prompt: 'Without tcpdump, how would you tell these two cases apart from the client\'s own logs and metrics?',
        difficulty: 'intermediate',
        keyPoints: [
          'Duration of the failure: near 0 ms for a refusal, exactly the connect timeout for a drop',
          'Error class: ECONNREFUSED versus a connect timeout',
          'ss shows SYN-SENT sockets while drops happen',
        ],
        modelAnswer:
          'By the time to fail and the error class: a refusal fails at once with "connection refused", a drop fails exactly at the configured connect timeout. While drops are happening, ss shows sockets stuck in SYN-SENT towards that address.',
      },
    ],
    prerequisites: ['TCP three-way handshake'],
    versions: [{ tech: 'Tools', range: 'curl 8.14.1, iproute2 6.9.0, tcpdump 4.99.4', note: 'Observed on Alpine 3.20 containers (docs/verification/part7b/network-diagnosis.md).' }],
    references: [
      { title: 'RFC 9293: Transmission Control Protocol (TCP)', url: 'https://www.rfc-editor.org/rfc/rfc9293', kind: 'spec', locator: 'Section 3.5.2, Reset Generation' },
      { title: 'tcpdump manual page', url: 'https://www.tcpdump.org/manpages/tcpdump.1.html', kind: 'official' },
      { title: 'curl manual page: --connect-timeout and exit codes', url: 'https://curl.se/docs/manpage.html', kind: 'official' },
      { title: 'ss(8) manual page', url: 'https://man7.org/linux/man-pages/man8/ss.8.html', kind: 'official' },
    ],
    estimatedSeconds: 240,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '38aa9222ec16efbf',
    },
  },
  {
    id: 'networking-transport-026',
    tags: ['connection-pool', 'timeouts', 'saturation', 'ss', 'troubleshooting'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Calls that fail after exactly one second, with no new connections',
    prompt:
      'A Python worker calls a dependency through a pool of 2 HTTP connections and waits at most 1 s to borrow one. Five calls start together. The exhibits show the worker\'s output, `ss -tan` in the worker\'s container during the calls, and a separate call to the same dependency with a 2 s read timeout. Which statement is correct?',
    exhibits: [
      {
        id: 'calls',
        kind: 'code',
        language: 'plaintext',
        title: 'Worker output, observed in a local run (docs/verification/part7b/network-diagnosis.md)',
        code: code`
          call 2: FAILED after 1.00s: no connection available from pool (size=2, in use=2)
          call 3: FAILED after 1.00s: no connection available from pool (size=2, in use=2)
          call 4: FAILED after 1.00s: no connection available from pool (size=2, in use=2)
          call 1: HTTP 200 after 5.00s
          call 0: HTTP 200 after 5.00s
        `,
      },
      {
        id: 'ss',
        kind: 'code',
        language: 'plaintext',
        title: "ss -tan '( dport = :8080 )' 2 s after the calls started (observed)",
        code: code`
          State      Recv-Q Send-Q Local Address:Port  Peer Address:Port
          ESTAB      0      0        192.0.2.100:49686   192.0.2.20:8080
          FIN-WAIT-2 0      0        192.0.2.100:49674   192.0.2.20:8080
          ESTAB      0      0        192.0.2.100:49678   192.0.2.20:8080
        `,
      },
      {
        id: 'read-timeout',
        kind: 'code',
        language: 'plaintext',
        title: 'Earlier, http.client with timeout=2 against the same dependency (observed)',
        code: code`
          connected after 0.002s
          request sent
          TimeoutError: timed out after 2.00s
        `,
      },
    ],
    options: [
      {
        id: 'pool-wait',
        text: 'Calls 2 to 4 never reached the network: they waited 1.00 s for one of the 2 pooled connections, both established and busy. The dependency is slow (connects in 2 ms, answers in about 5 s), and the small pool turns that into fast failures.',
        rationale:
          'Correct. The failures are produced locally at the pool-wait limit, ss shows only the pooled connections and no SYN-SENT, and the separate test shows connection setup is fast while the response is slow.',
      },
      {
        id: 'network-drops',
        text: 'The network between the worker and the dependency drops connections: three of the five calls lost their SYN and gave up after 1 s, while the two that got through were answered after the usual 5 s.',
        rationale:
          'A lost SYN would leave sockets in SYN-SENT and fail at the connect timeout. ss shows established connections, and the failure message comes from the pool.',
      },
      {
        id: 'bigger-pool',
        text: 'The dependency is healthy and answers normally; the pool of 2 is simply too small for 5 concurrent calls, so raising it to 5 removes the failures without any other change to the worker or the dependency.',
        rationale:
          'The dependency takes 5 s per call, which is the real problem. A larger pool lets more calls wait 5 s each and sends more concurrent load to a slow service.',
      },
      {
        id: 'server-limit',
        text: 'The dependency rejected three calls because they exceeded a 1 s limit on its side, and served the other two because they arrived first and were within its concurrency limit.',
        rationale:
          'No request was sent for those calls; the 1.00 s is the worker\'s own pool-wait limit, and the message is the worker\'s.',
      },
    ],
    answer: 'pool-wait',
    explanation:
      'Three failure signatures that are not network failures appear here:\n\n- **Pool saturation.** Calls 2 to 4 failed after exactly 1.00 s, the configured wait for a pooled connection, with a message from the pool itself. During the calls `ss` shows the two pooled connections `ESTAB` with empty queues and no `SYN-SENT`: no new connection was being opened. HikariCP reports the same condition as "Connection is not available, request timed out after ...ms" with active and waiting counts.\n- **A slow dependency.** Calls 0 and 1 got HTTP 200 after 5.00 s. The read-timeout test connected in 2 ms and sent its request; only the response was late. Connection setup is healthy, the service is slow.\n- **An application read timeout.** That test failed at exactly 2.00 s after the request was sent, the client\'s own read timeout, on an established connection.\n\nThe `FIN-WAIT-2` line is left over from the read-timeout test: the client closed its side when its timeout fired, and the server, still sleeping in its handler, had not closed its side yet.\n\nThe durations are the main evidence: failures at a configured limit (1 s pool wait, 2 s read timeout) point at the client\'s settings and a slow dependency, while network failures cluster at 0 ms (refused) or at the connect timeout (dropped).',
    productionImplications:
      'Export pool metrics (in use, idle, waiting, wait time) and log the phase of a failure: borrow, connect, TLS, send or read. A pool that is full while the network is idle points at slow downstream calls or long holds, and growing the pool usually moves the queue into the dependency.',
    modelAnswer:
      'Three calls never left the worker: they failed at exactly the one-second pool wait, while ss shows only the two pooled connections established and no SYN-SENT socket. The dependency itself is slow: it accepts a connection in two milliseconds but takes five seconds to answer, so with a pool of two everyone else waits and fails. The fix is about the slow dependency and timeouts, not a bigger pool.',
    misconceptions: [
      {
        claim: 'A timeout in the logs means a network problem.',
        correction: 'Pool waits and read timeouts are timers in the client. Their exact durations and the socket states show whether the network was involved at all.',
      },
    ],
    followUps: [
      {
        prompt: 'What would you change so that a 5 s dependency does not take the worker down?',
        difficulty: 'advanced',
        keyPoints: [
          'A read timeout that matches the dependency\'s objective, shorter than the caller\'s own deadline',
          'Bulkheads: a separate pool per dependency so one slow service cannot take all connections',
          'Fail fast or degrade when the pool is exhausted, and alert on pool wait',
        ],
        modelAnswer:
          'I would give the call a read timeout that fits the dependency\'s objective and the caller\'s deadline, keep a separate pool per dependency so one slow service cannot use up everything, and make pool exhaustion fail fast with a degraded answer and an alert on pool wait time, rather than growing the pool.',
      },
    ],
    prerequisites: ['Connection pools', 'Timeouts'],
    versions: [{ tech: 'Python', range: '3.12', note: 'http.client and a queue-based pool; observed on Alpine 3.20 with iproute2 6.9.0 (docs/verification/part7b/network-diagnosis.md).' }],
    references: [
      { title: 'Python documentation: http.client (timeouts)', url: 'https://docs.python.org/3.12/library/http.client.html', kind: 'official' },
      { title: 'ss(8) manual page', url: 'https://man7.org/linux/man-pages/man8/ss.8.html', kind: 'official' },
      { title: 'RFC 9293: Transmission Control Protocol (TCP)', url: 'https://www.rfc-editor.org/rfc/rfc9293', kind: 'spec', locator: 'Section 3.3.2, State Machine Overview (FIN-WAIT-2)' },
    ],
    estimatedSeconds: 240,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '58ca189832c0f74c',
    },
  },
  {
    id: 'networking-transport-027',
    tags: ['troubleshooting', 'dns', 'tcp', 'tls', 'connection-pool', 'timeouts'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Narrowing "the call to payments fails" to one layer',
    prompt:
      'At 14:10 the checkout service starts logging `PaymentClientException: I/O error on POST https://payments.internal/charges` for about 30 % of requests; the message gives no cause. Checkout runs in containers and calls payments through an internal proxy that terminates TLS. Its HTTP client uses a pool with a 500 ms borrow timeout, a 2 s connect timeout and a 5 s read timeout.\n\nDescribe how you would find which layer fails (name resolution, TCP connection, TLS, HTTP, the client\'s pool, or a read timeout) with as few observations as possible, what each observation would show in each case, and what you would avoid doing until you know.',
    rubric: [
      { id: 'layers', text: 'Works through the layers in order, each with an observation that confirms or rules it out: resolution (dig against the resolver the container uses), connection (curl -v, ss states), TLS (certificate verification errors in curl -v or openssl s_client), HTTP (status code and which hop produced it), and the client (pool metrics and timings)', weight: 3, level: 'must' },
      { id: 'signatures', text: 'States a distinguishing signature for each layer: NXDOMAIN, SERVFAIL or no answer; an immediate refusal versus retransmitted SYNs and a failure at the 2 s connect timeout; certificate error text; a 5xx produced by the proxy with its error log (502 for a refused upstream, 504 for an upstream timeout); borrow failures at 500 ms with no new connections; read timeouts at 5 s on an established connection', weight: 3, level: 'must' },
      { id: 'timing', text: 'Uses the duration of failed calls as evidence: failures clustered at about 0 ms, 500 ms, 2 s or 5 s point at different layers', weight: 2, level: 'must' },
      { id: 'no-blind-changes', text: 'Avoids changing timeouts, pool sizes or restarting before the layer is known, because these remove evidence or add load to a slow dependency', weight: 2, level: 'must' },
      { id: 'fraction', text: 'Uses the 30 % to narrow the search: compares failures by checkout instance, by resolved address, and by proxy node, since one bad member out of several often explains a partial failure', weight: 2, level: 'senior' },
      { id: 'same-namespace', text: 'Runs the tools from the failing client\'s own network namespace (inside the container or pod), because resolvers, routes and policies differ from a laptop or the node', weight: 1, level: 'senior' },
      { id: 'communicate', text: 'States the conclusion with its evidence and what observation would disprove it, in a short update for the incident channel', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Starts by raising all timeouts',
      'Tests from a laptop and concludes that payments is fine',
      'Treats "I/O error" as proof of a network problem',
    ],
    explanation:
      '**Start with what you already have.** The durations of the failed calls are usually in the logs or traces. Failures at about 0 ms point at an immediate refusal or a name that does not resolve; at 500 ms, the pool borrow timeout; at 2 s, the connect timeout (packets dropped); at 5 s, the read timeout on an established connection (slow upstream). Group the failures by checkout instance, by resolved address and by proxy node: 30 % is often one member out of three.\n\n**Then confirm the layer from inside a failing container:**\n\n- **Resolution.** `dig payments.internal` against the resolver in the container\'s `/etc/resolv.conf`. NXDOMAIN means a missing or wrong name; SERVFAIL means the resolver could not answer; "no servers could be reached" means the resolver is unreachable. In all three cases curl says "Could not resolve host".\n- **Connection.** `curl -v` shows "Trying <address>..." and then either "Connection refused" at once (a live host with no listener, or a reject rule) or "Connection timed out" at the connect timeout. During a drop, `ss -tan` shows `SYN-SENT`, and `tcpdump` shows retransmitted SYNs with no SYN-ACK.\n- **TLS.** `curl -v` or `openssl s_client -connect ... -servername payments.internal` prints the certificate chain and a verification error: unable to get local issuer certificate, hostname mismatch, certificate has expired. curl exits with code 60 without any HTTP response.\n- **HTTP.** A status code means TCP and TLS to the proxy worked. A 502 or 504 produced by the proxy, matched in its error log ("connect() failed (111: Connection refused) while connecting to upstream", "upstream timed out"), moves the search behind the proxy.\n- **Client.** Pool metrics (in use, waiting, wait time) with failures at exactly 500 ms and no new connections mean saturation, usually caused by slow calls holding the connections.\n\n**Avoid** raising timeouts, growing pools or restarting before the layer is known: restarts erase pool and socket state, and longer timeouts and bigger pools add load to a dependency that may already be slow.',
    productionImplications:
      'Make the layer visible without an investigation: client errors that name the phase (resolve, connect, TLS, send, read, borrow), connect and read timeouts that differ, pool metrics per dependency, and proxy logs with upstream status and timing. Then the first look at a dashboard answers most of these questions.',
    misconceptions: [
      {
        claim: 'If curl from my laptop works, the service is fine.',
        correction: 'The laptop uses another resolver, route and set of policies. Test from the failing client\'s network namespace.',
      },
      {
        claim: 'An I/O error is a network problem.',
        correction: 'Client libraries wrap resolution failures, certificate errors, pool timeouts and read timeouts in the same exception. Its cause and duration tell them apart.',
      },
    ],
    modelAnswer:
      'I would start with the timings I already have. Grouping the failed calls by duration tells a lot: failures at zero milliseconds suggest a refusal or a name that does not resolve, 500 milliseconds is our pool borrow timeout, two seconds the connect timeout, five seconds the read timeout. I would also group them by checkout instance, by resolved address and by proxy node, because 30 percent often means one bad member out of three.\n\nThen I confirm from inside a failing container. dig against the container\'s resolver tells NXDOMAIN, SERVFAIL or no answer apart. curl -v shows whether the connection is refused at once or times out, and ss shows SYN-SENT sockets if packets are dropped. If the connection works, curl -v or openssl s_client with the right server name shows any certificate error: untrusted issuer, wrong name, expired. If I get an HTTP status, the proxy answered; a 502 or 504 with the proxy\'s error log moves me behind the proxy. If none of that fails, the pool metrics and the 500 millisecond failures tell me whether we are saturated, usually because calls became slow.\n\nUntil I know, I would not raise timeouts, grow the pool or restart: that destroys evidence and adds load to a dependency that may be slow. I would post an update saying which layer the evidence points to and what would change my mind.',
    followUps: [
      {
        prompt: 'The failures are all at about 2.0 s and all go to one of the three proxy addresses. What next?',
        difficulty: 'advanced',
        keyPoints: [
          'A failure at the connect timeout to one address means SYNs to that address go unanswered',
          'Confirm with ss (SYN-SENT) or tcpdump towards that address from a failing container',
          'Mitigate by taking the address out of DNS or the client\'s list, then investigate that node\'s health, security group or routing',
        ],
        modelAnswer:
          'That points at connections to one proxy node being dropped. I would confirm with ss or tcpdump from a failing container, looking for retransmitted SYNs to that address with no SYN-ACK. To mitigate I would remove that node from the name or the client\'s endpoint list, then look at its health, its security group and the routing to it.',
      },
    ],
    prerequisites: ['DNS', 'TCP', 'TLS', 'Connection pools'],
    versions: [{ tech: 'Tools', range: 'DiG 9.18, curl 8.14, OpenSSL 3.3, iproute2 6.9, tcpdump 4.99', note: 'The signatures named in the rubric were observed locally (docs/verification/part7b/network-diagnosis.md, docs/verification/part7b/tls.md).' }],
    references: [
      { title: 'curl manual page (--verbose, timeouts, exit codes)', url: 'https://curl.se/docs/manpage.html', kind: 'official' },
      { title: 'BIND 9 documentation: dig manual page', url: 'https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility', kind: 'official' },
      { title: 'OpenSSL 3.3 documentation: openssl-s_client', url: 'https://docs.openssl.org/3.3/man1/openssl-s_client/', kind: 'official' },
      { title: 'nginx documentation: ngx_http_proxy_module (proxy timeouts)', url: 'https://nginx.org/en/docs/http/ngx_http_proxy_module.html', kind: 'official' },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'b6cf93a70079039c',
    },
  },
  {
    id: 'networking-transport-028',
    tags: ['tls', 'mtls', 'client-certificates', 'tls-termination', 'openssl', 'troubleshooting'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A service-to-service call that gets HTTP 400 over mutual TLS',
    prompt:
      '`orders-worker` calls an internal API through nginx, which terminates TLS and requires client certificates (`ssl_verify_client on`). After the worker is redeployed, every call returns HTTP 400. The exhibits show curl and `openssl s_client` from the worker\'s environment and the nginx error log. Which diagnosis is correct?',
    exhibits: [
      {
        id: 'curl',
        kind: 'code',
        language: 'plaintext',
        title: 'curl with the internal CA, observed in a local run (docs/verification/part7b/tls.md)',
        code: code`
          $ curl -sS --cacert ca.pem https://api.shop.test:8446/ -o body -w 'HTTP %{http_code}\n'
          HTTP 400
          exit=0
          $ grep -o '<title>.*</title>' body
          <title>400 No required SSL certificate was sent</title>
        `,
      },
      {
        id: 's-client',
        kind: 'code',
        language: 'plaintext',
        title: 'openssl s_client -connect ...:8446 -servername api.shop.test -CAfile ca.pem (observed, excerpt)',
        code: code`
          Acceptable client certificate CA names
          CN=P7B Local Test CA
          Verify return code: 0 (ok)
        `,
      },
      {
        id: 'nginx-log',
        kind: 'code',
        language: 'plaintext',
        title: 'nginx error log (observed, client address removed)',
        code: code`
          [info] 7#7: *9 client sent no required SSL certificate while reading client request headers
        `,
      },
    ],
    options: [
      {
        id: 'no-client-cert',
        text: 'The worker no longer presents a client certificate. It trusts the server (verify return code 0); nginx, which terminates TLS, asked for a certificate from P7B Local Test CA, got none and answered with HTTP 400. Restore the worker\'s certificate and key.',
        rationale:
          'Correct. The server\'s certificate request lists the accepted CA, the log says no certificate was sent, and nginx reports the failure as an HTTP 400 page rather than a handshake failure.',
      },
      {
        id: 'server-untrusted',
        text: 'The worker no longer trusts the server certificate after the redeploy, because its trust store lost the internal CA; the server therefore rejects the session, and the CA must be added back to the worker.',
        rationale:
          'Server verification succeeded (return code 0) and curl received an HTTP response. An untrusted server certificate makes curl fail with exit code 60 before any HTTP is exchanged.',
      },
      {
        id: 'bad-request-body',
        text: 'The API behind nginx rejects the request body as malformed: HTTP 400 is an application validation error, so the payload produced by the new worker version must be compared with the API contract.',
        rationale:
          'The 400 page comes from nginx, which terminates TLS, and its log names the missing client certificate. The request never reached the API.',
      },
      {
        id: 'expired-client-cert',
        text: 'The worker\'s client certificate expired during the redeploy window; nginx reports the expiry in its log, and a renewed certificate from the same CA will fix the calls.',
        rationale:
          'The log says no certificate was sent. A certificate that is presented but fails verification is logged as "client SSL certificate verify error" with the reason, as observed with a certificate from an untrusted CA: "(21:unable to verify the first certificate)".',
      },
      {
        id: 'handshake-alert',
        text: 'The TLS handshake is failing, so the worker should see a handshake alert; the HTTP 400 must come from another hop.',
        rationale:
          'With ssl_verify_client on, nginx completed the handshake and returned its error as HTTP 400, as observed. Other servers may abort the handshake instead; where the error appears depends on the server that terminates TLS.',
      },
    ],
    answer: 'no-client-cert',
    explanation:
      'In TLS 1.3 a server that wants a client certificate sends a CertificateRequest during the handshake (RFC 8446, section 4.3.2). It may list the CAs it accepts in the optional certificate_authorities extension (section 4.2.4), as nginx did here; `openssl s_client` prints them as "Acceptable client certificate CA names". The client then sends its certificate, or an empty Certificate message if it has none.\n\nHere the worker trusts the server (verify return code 0) and the session is set up. nginx, configured with `ssl_verify_client on`, notices the missing client certificate and answers the first request with **400 "No required SSL certificate was sent"**, logging "client sent no required SSL certificate". A certificate from an untrusted CA gave **400 "The SSL certificate error"** in the same run, logged as a verify error with the reason. A valid certificate from the right CA gave HTTP 200 with the client\'s subject.\n\n**Where TLS terminates decides what each side sees.** nginx terminates TLS here, so nginx is the only component that sees the client certificate; the API behind it sees whatever nginx forwards, for example the subject in a header. If the deployment moved TLS termination to a load balancer in front, the client certificate would have to be checked there, or passed through.\n\nThe fix is to restore the worker\'s client certificate and key (secret mount, keystore path, or HTTP client configuration) with a certificate issued by the CA the server lists.',
    productionImplications:
      'Monitor client certificate expiry like server certificate expiry, and check after each deployment that the client actually presents one: a missing mount or keystore path fails exactly like this. Document where TLS terminates on each path, since that is where client certificates must be validated.',
    modelAnswer:
      'The worker is not sending a client certificate. Its own check of the server passes, so the TLS session is set up, and the server asks for a certificate from the internal CA. nginx terminates TLS, sees no client certificate and returns its 400 page, and its log says exactly that. I would check the worker\'s certificate and key mount or keystore configuration after the redeploy and restore a certificate issued by that CA.',
    misconceptions: [
      {
        claim: 'A mutual TLS failure always appears as a handshake error.',
        correction: 'It depends on the server. nginx with ssl_verify_client on completes the handshake and returns HTTP 400; other servers abort the handshake with an alert.',
      },
    ],
    followUps: [
      {
        prompt: 'TLS is moved from nginx to a cloud load balancer in front of it. What happens to the client certificate check?',
        difficulty: 'advanced',
        keyPoints: [
          'The component that terminates TLS is the only one that receives the client certificate',
          'Either the load balancer validates client certificates and forwards identity in a header, or it passes TCP through so nginx still terminates TLS',
          'A header carrying identity must be set only by the trusted hop and stripped from client input',
        ],
        modelAnswer:
          'Only the component that terminates TLS sees the client certificate, so the check must move to the load balancer, which then forwards the verified identity in a header, or the load balancer must pass the TCP stream through so that nginx still terminates TLS. If identity travels in a header, nginx must accept it only from the load balancer and strip it from anything else.',
      },
    ],
    prerequisites: ['TLS handshake', 'X.509 certificates'],
    versions: [{ tech: 'nginx', range: '1.26', note: 'Behaviour of ssl_verify_client on observed with nginx 1.26.3, OpenSSL 3.3.7 and curl 8.14.1 (docs/verification/part7b/tls.md).' }],
    references: [
      { title: 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3', url: 'https://www.rfc-editor.org/rfc/rfc8446', kind: 'spec', locator: 'Section 4.2.4, Certificate Authorities; Section 4.3.2, Certificate Request; Section 4.4.2, Certificate' },
      { title: 'nginx documentation: ngx_http_ssl_module (ssl_verify_client, error processing)', url: 'https://nginx.org/en/docs/http/ngx_http_ssl_module.html', kind: 'official' },
      { title: 'OpenSSL 3.3 documentation: openssl-s_client', url: 'https://docs.openssl.org/3.3/man1/openssl-s_client/', kind: 'official' },
      { title: 'RFC 5280: Internet X.509 Public Key Infrastructure Certificate and CRL Profile', url: 'https://www.rfc-editor.org/rfc/rfc5280', kind: 'spec', locator: 'Section 6, Certification Path Validation' },
    ],
    estimatedSeconds: 240,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the PostgreSQL 17 docs, curl, dig and OpenSSL docs, RFC 8446, the HikariCP README, the Avro spec, Confluent compatibility docs and Kafka 4.2 docs; exhibits matched to the recorded local runs and arithmetic recomputed. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '5d1276ba9311bbc9',
    },
  },
])
