import { defineLessons } from '../define'

/**
 * Lesson: the life of an HTTP request (Part 4, P4.5).
 * Every practice step reuses an existing, mapped item. The lesson adds the story that
 * connects the hops, a diagram of the round trips and a worked latency budget. No item
 * assesses walking the full path at level 1 or a cross-layer latency budget; the
 * explanation and the worked example carry those.
 */
export default defineLessons([
  {
    id: 'the-life-of-a-request',
    title: 'The life of an HTTP request',
    objectives: [
      { concept: 'tls-handshake', objective: 'tls-handshake-flow' },
      { concept: 'timeouts', objective: 'timeout-config' },
      { concept: 'db-connection-pool', objective: 'dbpool-purpose-sizing' },
      { concept: 'request-lifecycle', objective: 'lifecycle-trace' },
    ],
    level: 2,
    prerequisites: ['tcp-connection', 'server-thread-pool', 'http-semantics'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['tcp-connection', 'server-thread-pool', 'http-semantics'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: what happens before the first request byte',
        items: [{ kind: 'question', id: 'networking-transport-001' }],
      },
      {
        id: 'the-path',
        type: 'explanation',
        title: 'From the URL to the database and back',
        depths: {
          refresher: [
            '- A request crosses these stages, in order: **DNS** lookup, **TCP** connection, **TLS** handshake, **reverse proxy**, **application worker thread**, **database connection pool**, **database**. The response returns the same way.',
            '- Every stage adds **time**, has a **limit** and can **fail**. A new TCP connection costs 1 round trip. A TLS 1.3 handshake costs 1 more (TLS 1.2: 2 more). A reused connection pays neither.',
            '- Inside the service, a request holds a **worker thread** for its whole life and a **database connection** only while it runs queries.',
            '- When the pool has no free connection, the thread **waits**. HikariCP waits up to `connectionTimeout` (30 seconds by default) and then throws.',
            '- Each wait needs its own **timeout**, and the timeouts inside must be shorter than the caller’s, or the service keeps working for a caller that has already gone.',
          ].join('\n'),
          foundational: [
            'When a client calls `https://api.example.com/orders`, the request does not go straight to the code that handles it. It crosses a series of stages. Each one takes time, has a limit on how much it can do at once, and has its own way of failing.',
            '',
            '1. **DNS lookup.** The client turns `api.example.com` into an IP address. The answer is cached for the record’s **TTL**, in the client, in the operating system and in the recursive resolver. A cached answer costs little or nothing. An uncached one needs the resolver to ask other servers.',
            '2. **TCP connection.** The client and the proxy open a connection with a three-way handshake. The client can send data after **one round trip**.',
            '3. **TLS handshake.** The two sides agree on keys and the server proves its identity with a certificate. TLS 1.3 needs **one more round trip**; TLS 1.2 needs two.',
            '4. **Reverse proxy.** The proxy ends the client’s TLS connection, picks a backend instance and forwards the request. It usually keeps connections to its backends open and reuses them, so the client’s handshakes are not repeated on that side.',
            '5. **Worker thread.** The application server hands the request to a thread from a **bounded pool**. If all threads are busy, the request waits in a queue, and when the queue is full it is refused.',
            '6. **Database connection pool.** To run a query, the thread borrows a connection from a second bounded pool. If none is free, the thread **waits**, still holding its worker thread.',
            '7. **Database.** The query runs, the connection goes back to the pool, and the response travels back through the same hops.',
            '',
            'The first three stages happen only when the client has no open connection to the server. **Reusing a connection** removes two round trips from every later request. This is why clients keep connection pools too.',
            '',
            'Because the pools are bounded, a slow database does not only make requests slower. If queries take 100 times longer, 100 times more requests are in flight, by Little’s law (concurrency = arrival rate × time in system). The pools fill up, and requests wait. **Timeouts** put a limit on every wait. The rule that makes them work together: the timeout of each inner stage must be shorter than the timeout of the stage that called it.',
          ].join('\n'),
          mechanism: [
            'The details of each stage, for a client with no open connection and TLS 1.3:',
            '',
            '1. **DNS** (RFC 1034, 1035). The client library asks the operating system, which may answer from its own cache. Otherwise it sends the query to a recursive resolver, which answers from its cache if it has a record whose TTL has not expired: **1 round trip** between client and resolver. With empty caches the resolver asks a root server, then a top-level-domain server, then the authoritative server, one after the other: up to **3 more round trips**, fewer if it has the name server records cached.',
            '2. **TCP** (RFC 9293). The client sends SYN, the server answers SYN-ACK, the client answers ACK. The client can send data from that point, so the handshake costs **1 round trip** before data.',
            '3. **TLS 1.3** (RFC 8446). The client sends `ClientHello` with an ephemeral key share. The server answers with `ServerHello`, its certificate, a signature and `Finished`. The client verifies them, sends `Finished` and can send the HTTP request at once. This is **1 round trip**. A full TLS 1.2 handshake needs **2**.',
            '4. **Proxy.** The proxy decrypts the request, reads the headers, chooses a backend and forwards the request on a connection it already holds, or opens one. A request may fail here with `502 Bad Gateway` (bad reply from the backend) or `504 Gateway Timeout` (no reply in time), both defined in RFC 9110.',
            '5. **Application server.** In Apache Tomcat 10.1 the request runs on one of up to `maxThreads` worker threads (200 by default). When all of them are busy, requests on connections already accepted wait for a free thread. Tomcat keeps accepting connections up to `maxConnections` (8192 by default); beyond that, the operating system queues further connection requests up to `acceptCount` (100 by default) and may refuse the rest.',
            '6. **Connection pool.** With HikariCP, `maximumPoolSize` is a hard upper limit of connections. A thread that finds none free waits up to `connectionTimeout` (30,000 ms by default) and then gets an `SQLTransientConnectionException`. The wait is invisible in the database and appears only in the pool’s metrics.',
            '7. **Query and return.** The connection is held while the query runs. If a transaction also makes a remote call, the connection is held during that call. When the response is written, the worker thread is free again.',
            '',
            'The **timeouts** sit at different hops: a connect timeout for step 2 (and in some clients step 3), a read timeout for waiting on a reply, a **pool acquisition timeout** for step 6, a statement timeout for step 7, and an overall deadline that covers the whole call. Each one catches a different failure. None replaces the others.',
          ].join('\n'),
          production: [
            '- **Reuse connections.** A client that builds a new connection per request pays 2 round trips (3 with TLS 1.2) and the CPU for certificate verification every time, and fills the server side with short-lived connections. Create one long-lived client per downstream and share it.',
            '- **Set every timeout on purpose.** A client with default or infinite timeouts turns one slow dependency into blocked threads everywhere. Set a connect timeout, a read or request timeout and a pool acquisition timeout, and say which one fired when you log a failure.',
            '- **Make inner timeouts shorter than outer ones.** If the client waits 5 seconds and the pool waits 30 seconds, the server keeps threads busy for up to 25 seconds after the client has gone. Derive the inner values from the client’s overall budget.',
            '- **Do not retry blindly.** A retry after a timeout adds a second copy of the work on a system that is already slow. Retry only transient errors, on idempotent requests, within the remaining budget.',
            '- **Size the pools from time held, not from traffic alone.** Required connections = requests per second × seconds each request holds a connection. Hold time is what changes in an incident, and it is the lever: keep remote calls out of transactions.',
            '- **Know where the time went.** A trace or log with a timestamp for each stage (connect, TLS, proxy, queue wait, pool wait, query) turns “the API is slow” into a hop. Track pool wait time and pending-connection counts as first-class metrics.',
          ].join('\n'),
        },
        simplifications: [
          'HTTP/2, HTTP/3 and QUIC are left out; the stages are described for HTTP/1.1 over TCP.',
          'TLS session resumption and 0-RTT early data are left out. The counts are for a first, full handshake.',
          'DNS is described as one lookup. Real clients may try both A and AAAA records and several resolvers.',
          'Packet loss, slow start and proxy processing time are ignored, so round trips are counted exactly and time is added without them.',
          'Tomcat’s connection handling is reduced to three limits: `maxThreads`, `maxConnections` and `acceptCount`. Executors, keep-alive and the NIO poller are left out.',
        ],
      },
      {
        id: 'hop-table',
        type: 'diagram',
        title: 'Round trips and timeouts, hop by hop',
        purpose:
          'Notice that only the first three hops cost round trips on the network, and that a client with an open connection skips two of them. Then notice that the last four hops cost no network time to the client, but each has a limit and a timeout of its own. A slow database shows up in hops 5 to 7, not in the network.',
        exhibit: {
          id: 'request-hops',
          kind: 'table',
          title: 'The hops of a request on a new connection, with TLS 1.3',
          columns: ['Hop', 'What happens', 'Round trips', 'What bounds the wait'],
          rows: [
            [
              '1. DNS lookup',
              'The client resolves the hostname.',
              '0 from a local cache; 1 to a resolver that has the answer cached; 1 more to the resolver plus up to 3 from the resolver (root, TLD, authoritative) when nothing is cached',
              'The resolver timeout of the client; the record TTL decides how long the answer is reused',
            ],
            ['2. TCP connect', 'SYN, SYN-ACK, ACK.', '1 before the client can send data', 'Connect timeout'],
            [
              '3. TLS handshake',
              'Key exchange, certificate, Finished.',
              '1 with TLS 1.3; 2 with TLS 1.2 (full handshake)',
              'Connect timeout in some clients; otherwise a handshake timeout',
            ],
            [
              '4. Reverse proxy',
              'The proxy decrypts the request and forwards it to a backend, usually on a connection it already holds.',
              '1 for the request and response between client and proxy; none to set up the proxy-to-backend connection when it is reused',
              'Client read timeout; the proxy’s own connect and read timeouts towards the backend',
            ],
            [
              '5. Worker thread',
              'The request waits for a thread from the bounded pool.',
              '0',
              'The thread pool size (Tomcat maxThreads); beyond that, the connection limit (maxConnections) and the operating system queue (acceptCount)',
            ],
            [
              '6. Database pool',
              'The thread borrows a connection; if none is free it waits.',
              '0',
              'Pool acquisition timeout (HikariCP connectionTimeout)',
            ],
            [
              '7. Query',
              'The query runs; the connection is returned; the response goes back.',
              'At least 1 between application and database, inside the query time',
              'Statement or read timeout; the overall deadline of the call',
            ],
          ],
          caption:
            'On a reused connection, hops 1 to 3 are skipped. Counts are for a first, full handshake with no packet loss.',
        },
        alt: 'A table with seven rows, one per hop of a request on a new connection using TLS 1.3, and four columns: the hop, what happens, round trips, and what bounds the wait. DNS costs no round trip from a local cache, one from a resolver that has the answer cached, and up to three more from the resolver when nothing is cached. TCP connect costs one round trip. TLS 1.3 costs one, TLS 1.2 costs two. The proxy hop costs one round trip between client and proxy. The worker thread and database pool hops cost no network round trips but can make the request wait, bounded by a queue limit and by the pool acquisition timeout. The query hop costs at least one round trip between application and database and is bounded by a statement timeout and the overall deadline.',
      },
      {
        id: 'latency-budget',
        type: 'worked-example',
        title: 'Worked example: a latency budget, and what a full pool does to it',
        problem:
          'A client in one region calls `https://api.example.com/orders`. The proxy answers on the client’s side and forwards to an application instance. Add up the time of one request on a **new** connection, then on a **reused** connection. Then the database slows down, the pool of 10 connections is exhausted, and requests wait. Find how many connections are needed and what the clients and the server do.',
        assumptions: [
          'The round-trip time between client and proxy is 40 ms. The hostname is already in the client’s DNS cache, so DNS costs 0 ms.',
          'TLS 1.3, full handshake, no resumption. The proxy ends TLS.',
          'The proxy forwards to the application on an existing connection. Proxy to application is 2 ms, a round trip on the same network.',
          'The application spends 8 ms on its own work, finds a free database connection at once (0 ms wait), and the query takes 20 ms.',
          'No packet loss. Traffic is 100 requests per second. The client gives up after 5 seconds. The pool has 10 connections and `connectionTimeout` is 30 seconds. Tomcat has 200 worker threads.',
        ],
        steps: [
          {
            text: 'DNS: the answer is in the client’s cache, so no packet is sent.',
            why: 'A cached answer is the common case, and it is only the first request after the TTL expires that pays for a lookup. Starting from 0 keeps the other hops visible.',
            state: 'DNS 0 ms · total 0 ms',
          },
          {
            text: 'TCP handshake: 1 round trip, 40 ms.',
            why: 'The client cannot send data until the SYN-ACK has come back.',
            state: 'TCP 40 ms · total 40 ms',
          },
          {
            text: 'TLS 1.3 handshake: 1 round trip, 40 ms.',
            why: 'The client sends its key share in the first message, so one round trip is enough before the HTTP request can be sent.',
            state: 'TLS 40 ms · total 80 ms',
          },
          {
            text: 'The HTTP request goes to the proxy and the response comes back: 1 round trip, 40 ms of network time.',
            why: 'Even on an open connection, a request needs one round trip. The server’s own work is counted separately below.',
            state: 'request and response 40 ms · total 120 ms',
          },
          {
            text: 'Server side: proxy to application 2 ms, application work 8 ms, pool wait 0 ms, query 20 ms. Add them up and add the result to the total.',
            why: 'These hops cost the client no extra round trips, but they are part of the time it waits. The pool wait is listed even though it is 0, because it is the term that grows in an incident.',
            learnerCompletes: true,
            state: '2 + 8 + 0 + 20 = 30 ms · total 120 + 30 = 150 ms',
          },
          {
            text: 'The same request on a reused connection: remove the TCP and TLS handshakes.',
            why: 'The handshakes are paid once per connection, not per request. The saving is the whole of hops 2 and 3.',
            state: '150 − 40 − 40 = 70 ms (40 network + 30 server)',
          },
          {
            text: 'Now the database slows down and each query holds its connection for 2 seconds. Connections needed = 100 requests per second × 2 s = 200. The pool serves at most 10 / 2 s = 5 requests per second.',
            why: 'Little’s law gives the concurrency the pool would need. Normally it is 100 × 0.020 s = 2 connections, so a pool of 10 has plenty of room. At 2 seconds per query, the same pool covers only 5 of the 100 requests that arrive each second.',
            state: 'needed 200 · served 5 per second · waiting grows by about 95 per second',
          },
          {
            text: 'Requests that find no connection wait, each holding a worker thread. About 200 / 95, which is a bit over 2 seconds, until all 200 threads are in use. After that, Tomcat still accepts new connections (up to `maxConnections`), but their requests wait for a free thread.',
            why: 'The wait for a connection does not release the worker thread. The exhausted pool turns into an exhausted thread pool, and the service can no longer answer even requests that need no database.',
            state: 'threads: 10 running a query · 190 waiting for a connection · 0 free',
          },
          {
            text: 'The client’s 5 seconds expire, but the server’s pool wait is 30 seconds. A thread that started waiting at time 0 keeps waiting until about second 30, 25 seconds after the client left.',
            why: 'The inner timeout (30 s) is longer than the outer one (5 s), so the server keeps working for callers who are gone. The inner timeout must be shorter than the outer one.',
            state: 'client gives up at 5 s · pool wait ends at 30 s · 25 s of wasted waiting per request',
          },
        ],
        result:
          'A request on a new connection takes 150 ms: 120 ms of network time (3 round trips of 40 ms) and 30 ms of server time. On a reused connection it takes 70 ms. When queries take 2 seconds, the 10-connection pool can serve 5 requests per second against 100 arriving. The worker threads fill in a little over 2 seconds, and waiting requests keep their threads for up to 30 seconds although the client left after 5. A pool acquisition timeout shorter than the client’s budget, for example a few hundred milliseconds, makes the service fail fast and keeps threads free.',
        incorrectApproach: {
          approach:
            'Leave the pool wait at its default of 30 seconds, set the client timeout to 5 seconds, and have the client retry once straight away on a timeout.',
          whyItFails:
            'The client’s timeout stops only its own waiting. The server keeps the abandoned request waiting for a connection for up to 25 more seconds. The retry then adds a second request for each one that timed out, so arrivals roughly double while the pool is already the bottleneck. Every inner wait should be shorter than the caller’s, and retries need a limit and the remaining budget.',
        },
        next: { kind: 'question', id: 'spring-web-004' },
      },
      {
        id: 'guided-full-pool',
        type: 'guided',
        title: 'Guided practice: the request that finds every connection busy',
        item: { kind: 'question', id: 'spring-web-004' },
        support:
          'Go back to steps 7 to 9 of the worked example. Ask three things in order: what does the thread do when the pool has no free connection, how long does it do it, and what happens when that time runs out? Hints are available if you are stuck.',
      },
      {
        id: 'recall-timeouts',
        type: 'recall',
        title: 'Recall: which timeout bounds which failure',
        item: { kind: 'question', id: 'networking-transport-007' },
      },
      {
        id: 'apply-client',
        type: 'application',
        title: 'Application: a client that handshakes on every call and can hang',
        item: { kind: 'question', id: 'networking-transport-008' },
      },
      {
        id: 'apply-trace',
        type: 'application',
        title: 'Application: a trace that keeps going after the gateway has answered',
        item: { kind: 'question', id: 'distsys-resilience-003' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A request crosses DNS, TCP, TLS, a reverse proxy, a worker thread, a connection pool and the database. Each hop adds time, has a limit and can fail.',
          'A new connection costs 1 round trip for TCP and 1 more for TLS 1.3 (2 more for TLS 1.2). A reused connection pays neither.',
          'A request holds its worker thread for its whole life and a database connection only while it queries. Waiting for a connection still holds the thread.',
          'Connections needed = requests per second × seconds held. When a query slows down, required concurrency grows in proportion and pools fill.',
          'Every wait needs a timeout, and each inner timeout must be shorter than the timeout of its caller. A retry must fit in what is left of the caller’s budget.',
          'To find where time went, read a trace or per-stage timings: connect, TLS, queue wait, pool wait, query.',
        ],
      },
    ],
    completion: { attempt: ['recall-timeouts', 'apply-client', 'apply-trace'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation'],
      fingerprint: '0d2e42614ad10e21',
      limitations:
        'Drafted and reviewed by models, no human review. Tomcat 10.1 connector limits and HikariCP defaults checked in their docs (the review corrected acceptCount); budget arithmetic by hand. Round-trip counts follow RFC 9293 and 8446 from the reviewer’s reading, not re-fetched.',
    },
  },
])
