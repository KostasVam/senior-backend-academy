import { defineComparisons } from '@/domain/content/explorer'

export default defineComparisons([
  {
    id: 'processes-threads-async',
    title: 'Processes, threads and asyncio in Python',
    concepts: ['process', 'thread', 'python-concurrency-models'],
    sharedPurpose:
      'All three let a program make progress on more than one task at a time, so that waiting for one thing (a socket, a disk, a child computation) does not stop everything else.',
    confusion:
      'They are often ranked as "heavier to lighter" when they differ in what they share and who schedules them. Ask two questions: is the work waiting on I/O or burning CPU, and does it need shared memory? In the default CPython build the GIL lets only one thread run Python bytecode at a time.',
    options: [
      {
        label: 'Processes',
        concept: 'process',
        mechanism:
          'Each worker is an OS process with its own address space and its own interpreter, so its own GIL. Data moves between processes by pickling over pipes or queues, or through explicit shared memory (`multiprocessing`, `concurrent.futures.ProcessPoolExecutor`).',
        assumes:
          'Tasks and their arguments and results can be serialized, and the work per task is large enough to repay the start-up and copy cost.',
        goodFor:
          'CPU-bound Python work that must use several cores in the default build, and isolation: a crash or leak in a worker does not corrupt the parent.',
        limits:
          'Higher memory use per worker, serialization cost for every argument and result, and no shared objects. Start methods differ by platform (spawn, fork, forkserver), and the default has changed between Python versions.',
        failsBy:
          'A pool of workers each loads a large model or dataset, so total memory is a multiple of one copy and the host starts swapping or the OOM killer ends workers.',
      },
      {
        label: 'Threads',
        concept: 'thread',
        mechanism:
          'Several OS threads share one address space and one interpreter, each with its own stack. In the default CPython build the GIL serializes bytecode execution but is released during blocking I/O and in many C extensions. An optional free-threaded build can run without the GIL (experimental in 3.13 under PEP 703; officially supported but still optional and not the default build in 3.14, PEP 779).',
        assumes:
          'Shared mutable state is protected with locks or avoided. Do not assume the GIL makes compound operations such as read-modify-write atomic.',
        goodFor:
          'Blocking I/O with libraries that have no async API, and C extensions that release the GIL. With a free-threaded build, CPU-bound work in one process.',
        limits:
          'In the default build, pure-Python CPU-bound threads do not run in parallel. Races, deadlocks and thread-safety of libraries remain your problem. Not every extension supports the free-threaded build.',
        failsBy:
          'Four threads running a pure-Python loop take about as long as one on the default build, while a counter updated without a lock ends with a lower total than expected.',
      },
      {
        label: 'asyncio',
        concept: 'python-concurrency-models',
        mechanism:
          'One thread runs an event loop. Coroutines run until they `await`, which hands control back to the loop so it can run another ready task. Switches happen only at `await` points.',
        assumes:
          'Every call on the loop thread either awaits or returns quickly, and the libraries used are async-aware (or are run through `asyncio.to_thread` or an executor).',
        goodFor:
          'Very many concurrent, mostly waiting connections: servers, clients, proxies and fan-out calls, with cheap tasks and no data races between awaits.',
        limits:
          'Uses one core per loop. Async code spreads through the call chain. A blocking call or heavy computation stalls all tasks on that loop.',
        failsBy:
          'A synchronous database driver or a large JSON parse runs inside a handler, and request latency for all other connections rises together while CPU on one core sits at 100 percent.',
      },
    ],
    decision: [
      {
        when: 'Pure-Python CPU-bound work on the default build',
        prefer: 'Processes',
        because: 'Each process has its own GIL, so cores are used in parallel.',
      },
      {
        when: 'Thousands of mostly idle network connections with async libraries',
        prefer: 'asyncio',
        because: 'Tasks are cheap and switch only at await points, so there is no thread-per-connection cost.',
      },
      {
        when: 'A few blocking I/O calls through a library without an async API',
        prefer: 'Threads',
        because: 'The GIL is released while blocked, so waits overlap without rewriting the code.',
      },
      {
        when: 'Untrusted or leak-prone work that must not take down the parent',
        prefer: 'Processes',
        because: 'The OS isolates address spaces, and a worker can be killed and replaced.',
      },
    ],
    references: [
      {
        title: 'PEP 703: Making the Global Interpreter Lock Optional in CPython',
        url: 'https://peps.python.org/pep-0703/',
        kind: 'spec',
      },
      {
        title: 'PEP 779: Criteria for supported status for free-threaded Python',
        url: 'https://peps.python.org/pep-0779/',
        kind: 'spec',
      },
      {
        title: 'Python HOWTO: Python support for free threading',
        url: 'https://docs.python.org/3/howto/free-threading-python.html',
        kind: 'official',
      },
      {
        title: 'Python docs: multiprocessing',
        url: 'https://docs.python.org/3/library/multiprocessing.html',
        kind: 'official',
      },
      {
        title: 'Python docs: asyncio event loop',
        url: 'https://docs.python.org/3/library/asyncio-eventloop.html',
        kind: 'official',
      },
      {
        title: 'Python docs: asyncio, developing with asyncio (blocking code, threads)',
        url: 'https://docs.python.org/3/library/asyncio-dev.html',
        kind: 'official',
      },
      {
        title: 'Python docs: threading (GIL notes)',
        url: 'https://docs.python.org/3/library/threading.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '07e6d762d57bc08e',
      limitations:
        'Did not run code to confirm GIL timing claims; the single-thread and race examples rest on the Python docs and general behaviour.',
    },
  },
  {
    id: 'hash-encrypt-mac-sign',
    title: 'Hashing, encryption, MACs and signatures',
    concepts: ['hashing-and-macs', 'encryption-and-signatures', 'password-storage'],
    sharedPurpose:
      'Each uses cryptographic primitives to protect data in transit or at rest, so a reader can trust, or an attacker cannot read, what they received.',
    confusion:
      'They are all "scrambling data", yet they answer different questions. Ask: must the original be recoverable (encryption), must I detect tampering (MAC or signature), must a third party be able to verify without a secret (signature), or must I only compare or fingerprint (hash)?',
    options: [
      {
        label: 'Hash',
        concept: 'hashing-and-macs',
        mechanism:
          'A keyless one-way function maps any input to a fixed-size digest. Anyone can recompute it, so a hash alone proves nothing about who produced the data.',
        assumes:
          'The digest reaches the verifier by a trusted path, and the algorithm is a current collision-resistant one for integrity use.',
        goodFor:
          'Content fingerprints, deduplication, checksums for accidental corruption and building blocks for MACs and signatures.',
        limits:
          'Gives no secrecy and no authenticity: an attacker who changes the data also changes the digest. A fast hash is the wrong tool for passwords.',
        failsBy:
          'Passwords stored as a plain fast hash are cracked from a leaked table in bulk by guessing, and a download "verified" by a hash from the same server is replaced along with its hash.',
      },
      {
        label: 'Encryption',
        concept: 'encryption-and-signatures',
        mechanism:
          'A key turns plaintext into ciphertext, and a key (the same one, or the paired private key) turns it back. Modern designs use authenticated encryption (for example AES-GCM) so tampering is detected, and a unique IV or nonce for each message under one key.',
        assumes:
          'Keys are generated, stored and rotated safely, separately from the data, and IVs or nonces are never reused with the same key.',
        goodFor: 'Confidentiality of data that must later be read back: fields at rest, backups, messages in transit.',
        limits:
          'Without authentication, ciphertext can be altered undetected. Key management is the hard part. It does not say who sent the data.',
        failsBy:
          'A key committed to the repository or stored beside the data means a stolen backup is readable, and an IV or nonce reused under one key breaks the guarantees of modes such as GCM.',
      },
      {
        label: 'MAC',
        concept: 'hashing-and-macs',
        mechanism:
          'A tag computed from the message and a shared secret key (for example HMAC). The receiver recomputes the tag with the same key and compares it, so only holders of the key can produce a valid one.',
        assumes:
          'Both sides share the key and trust each other. The tag is compared with a timing-safe function (for example Python `hmac.compare_digest`), not `==`.',
        goodFor:
          'Integrity and authenticity between two parties that trust each other: signed webhooks, cookies, API request signing.',
        limits:
          'Not public verifiability: anyone who can verify can also forge. No non-repudiation. Does not hide the message.',
        failsBy:
          'A webhook receiver compares tags with ordinary string equality, or skips the check when a header is missing, and forged events are accepted as real.',
      },
      {
        label: 'Digital signature',
        concept: 'encryption-and-signatures',
        mechanism:
          'The signer uses a private key over a digest of the message. Anyone with the matching public key can verify it, but only the private-key holder can produce it.',
        assumes: 'The verifier has the right public key from a trusted source, and the private key stays secret.',
        goodFor:
          'Authenticity to many verifiers that need not hold a secret: software releases, certificates, tokens verified by many services.',
        limits: 'Slower than MACs and needs public-key distribution and revocation. Does not hide the message.',
        failsBy:
          'A verifier takes the public key from an untrusted source, or a leaked signing key stays trusted, and attacker-made artifacts pass verification.',
      },
    ],
    decision: [
      {
        when: 'Storing user passwords',
        prefer: 'Hash',
        because:
          'Only a check is needed, never recovery, and a slow salted password hash (not a fast one) is the right form.',
      },
      {
        when: 'Data must be read back later and kept secret from a stolen disk',
        prefer: 'Encryption',
        because: 'It is the only one of these that is reversible with a key.',
      },
      {
        when: 'Two services share a secret and need to authenticate messages',
        prefer: 'MAC',
        because: 'It is cheap and gives integrity and authenticity with one shared key.',
      },
      {
        when: 'Many independent parties must verify who issued data',
        prefer: 'Digital signature',
        because: 'Verification needs only a public key, so the signing secret is never shared.',
      },
    ],
    references: [
      {
        title: 'OWASP Password Storage Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'OWASP Cryptographic Storage Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'RFC 2104: HMAC: Keyed-Hashing for Message Authentication',
        url: 'https://www.rfc-editor.org/rfc/rfc2104',
        kind: 'spec',
      },
      {
        title: 'Python docs: hmac (compare_digest)',
        url: 'https://docs.python.org/3/library/hmac.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '794ade73ce3c792a',
      limitations:
        'Hash use cases (deduplication, checksums) and signature trade-offs such as speed relative to MACs are standard knowledge and were not tied to a fetched source; nonce-reuse effects were checked only at the level of OWASP guidance.',
    },
  },
  {
    id: 'sessions-vs-tokens',
    title: 'Server-side sessions versus self-contained tokens (JWT)',
    concepts: ['http-sessions', 'http-cookies', 'authentication-and-authorization'],
    sharedPurpose:
      'Both let a server recognize a client on later requests after a login, since HTTP itself carries no memory of who the caller is.',
    confusion:
      'People treat "cookie" and "JWT" as rivals. A cookie is a transport; a JWT is a data format. The real choice is where the authority lives: in server state that can be changed at once, or in a signed token that stays valid until it expires.',
    options: [
      {
        label: 'Server-side session',
        concept: 'http-sessions',
        mechanism:
          'The client holds an opaque random identifier, usually in a cookie. The server looks it up in a store (memory, database, cache) to find the user and state on each request.',
        assumes:
          'A session store that all instances can reach, and an identifier with enough entropy that it cannot be guessed.',
        goodFor:
          "Immediate logout and revocation, changing a user's rights at once, and keeping little data in the client.",
        limits:
          'A lookup on each request and a shared store to run and scale. Sticky routing or replication is needed if the store is local.',
        failsBy:
          'The session store goes down or is flushed, and every user is logged out at once, or a node with local memory sessions loses a user after the load balancer changes route.',
      },
      {
        label: 'Self-contained token (JWT)',
        concept: 'authentication-and-authorization',
        mechanism:
          'The server issues a signed token (JWT, RFC 7519) whose claims can name the subject, issuer, audience and expiry. Any service with the verification key checks the signature and trusts the claims without a lookup.',
        assumes:
          'The verifier fixes the accepted algorithm and key, and checks issuer, audience and expiry. Lifetimes are short.',
        goodFor:
          'Passing identity between services without a shared store, and short-lived access across trust boundaries.',
        limits:
          'Cannot be revoked before expiry unless you add a denylist, which brings back server state. Claims go stale, and tokens are readable by the client (signed, not encrypted). OWASP advises against keeping tokens in `localStorage` or `sessionStorage`.',
        failsBy:
          'A user is disabled or a token leaks, yet the token keeps working until it expires, or a verifier accepts the algorithm named in the token header and forged tokens pass.',
      },
    ],
    decision: [
      {
        when: 'A browser app on one domain that needs instant logout and revocation',
        prefer: 'Server-side session',
        because: 'Deleting the server record ends access immediately.',
      },
      {
        when: 'Several independent services must verify a caller without calling a central store',
        prefer: 'Self-contained token (JWT)',
        because:
          'With asymmetric signatures a verifier needs only the public key, so no shared lookup sits on the request path.',
      },
      {
        when: 'Rights change often and must apply at once',
        prefer: 'Server-side session',
        because: 'Server state is read on every request, so changes take effect on the next one.',
      },
      {
        when: 'Tokens must be handed to third-party APIs for a few minutes',
        prefer: 'Self-contained token (JWT)',
        because: 'A short expiry limits the damage of a leak without the third party needing your store.',
      },
    ],
    references: [
      {
        title: 'OWASP Session Management Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'RFC 7519: JSON Web Token (JWT)',
        url: 'https://www.rfc-editor.org/rfc/rfc7519',
        kind: 'spec',
      },
      {
        title: 'RFC 8725: JSON Web Token Best Current Practices',
        url: 'https://www.rfc-editor.org/rfc/rfc8725',
        kind: 'spec',
      },
      {
        title: 'OWASP JSON Web Token Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'RFC 6265: HTTP State Management Mechanism (cookies)',
        url: 'https://www.rfc-editor.org/rfc/rfc6265',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '5ea438101dc93958',
      limitations:
        'Sticky-routing and session-store scaling remarks are general engineering and not tied to a fetched source; the OWASP JWT cheat sheet was read as one page, not every linked item.',
    },
  },
  {
    id: 'tcp-vs-udp',
    title: 'TCP versus UDP',
    concepts: ['tcp-connection', 'network-layers-and-ethernet', 'tcp-flow-congestion'],
    sharedPurpose:
      'Both are transport-layer protocols over IP that deliver data between ports on two hosts, so applications need not handle addressing of individual network interfaces.',
    confusion:
      'TCP is called "reliable" and UDP "fast", which hides the trade. TCP gives an ordered byte stream and slows itself down when the network or the receiver is busy; UDP hands over individual datagrams and leaves loss, order and pacing to the application. QUIC is one example: it runs over UDP and provides reliable streams and congestion control itself (RFC 9000).',
    options: [
      {
        label: 'TCP',
        concept: 'tcp-connection',
        mechanism:
          'A connection is set up with a handshake. Sequence numbers, acknowledgements and retransmission give an ordered, loss-recovered byte stream, with flow control from the receiver window and congestion control reacting to loss and delay.',
        assumes:
          'Both ends keep connection state, and the application can treat the data as a stream with no message boundaries of its own.',
        goodFor: 'Anything that needs every byte, in order: HTTP, database protocols, file transfer and RPC.',
        limits:
          'Handshake delay before data, and head-of-line blocking: one lost segment holds back later data on the same connection until it is retransmitted.',
        failsBy:
          'A packet-loss burst on a long connection stalls all requests multiplexed on it, and clients see latency spikes and timeouts although most data had arrived.',
      },
      {
        label: 'UDP',
        concept: 'network-layers-and-ethernet',
        mechanism:
          'Each datagram is sent on its own with a small header (ports, length, checksum). There is no connection, acknowledgement, retransmission, ordering or congestion control.',
        assumes:
          'The application tolerates loss, duplication and reordering, or adds its own handling, and it limits its sending rate so as not to flood the path.',
        goodFor:
          'Small request-reply exchanges such as DNS, real-time media where a late packet is useless, and protocols that build their own transport on top.',
        limits:
          'No delivery guarantee and no built-in pacing. Datagrams larger than the path MTU are fragmented or dropped. NATs and firewalls may drop idle UDP flow state quickly.',
        failsBy:
          'A sender with no rate limit overruns a link, packets are silently dropped, and the receiver sees gaps or missing messages with no error on the sender side.',
      },
    ],
    decision: [
      {
        when: 'Correctness requires every byte, in order (API calls, database traffic)',
        prefer: 'TCP',
        because: 'The protocol retransmits and orders for you, so the application need not.',
      },
      {
        when: 'A late packet is worse than a lost one (live audio or game state)',
        prefer: 'UDP',
        because: 'Skipping retransmission avoids stalling newer data behind an old loss.',
      },
      {
        when: 'A single small query and a single reply, retry handled by the caller',
        prefer: 'UDP',
        because: 'It avoids handshake and connection state for one round trip.',
      },
      {
        when: 'The network may be congested and you do not want to write congestion control',
        prefer: 'TCP',
        because: 'Congestion control is part of every conforming TCP, so the application need not write it.',
      },
    ],
    references: [
      {
        title: 'RFC 9293: Transmission Control Protocol (TCP)',
        url: 'https://www.rfc-editor.org/rfc/rfc9293',
        kind: 'spec',
      },
      {
        title: 'RFC 768: User Datagram Protocol',
        url: 'https://www.rfc-editor.org/rfc/rfc768',
        kind: 'spec',
      },
      {
        title: 'RFC 5681: TCP Congestion Control',
        url: 'https://www.rfc-editor.org/rfc/rfc5681',
        kind: 'spec',
      },
      {
        title: 'RFC 8085: UDP Usage Guidelines',
        url: 'https://www.rfc-editor.org/rfc/rfc8085',
        kind: 'spec',
      },
      {
        title: 'RFC 9000: QUIC: A UDP-Based Multiplexed and Secure Transport',
        url: 'https://www.rfc-editor.org/rfc/rfc9000',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '0d3680d59293bb50',
      limitations:
        'Head-of-line blocking is inferred from TCP in-order delivery, not named in RFC 9293; only the first part of the long RFCs was read.',
    },
  },
  {
    id: 'stack-vs-heap',
    title: 'Call stack versus heap',
    concepts: ['stack-and-heap', 'jvm-memory-areas', 'garbage-collection'],
    sharedPurpose:
      'Both are regions of memory where a running program keeps its data: the stack for the calls in progress, the heap for data whose lifetime is not tied to one call.',
    confusion:
      'The usual rule, "primitives on the stack, objects on the heap", is the language model, not a hardware fact. Ask: how long must this data live, and who frees it? Stack memory goes with the call; heap memory lives until it is freed or becomes unreachable.',
    options: [
      {
        label: 'Call stack',
        concept: 'stack-and-heap',
        mechanism:
          'Each thread has its own stack of frames. A call pushes a frame holding locals, parameters and return information; returning pops it. A frame is created per call and destroyed when it completes, so memory is reclaimed as frames end.',
        assumes:
          'Data does not outlive the call that created it, and its size is known when the frame is built. The thread stack is bounded (the JVM spec allows a fixed size or growth up to a limit).',
        goodFor: 'Local variables, call and return bookkeeping, and short-lived values, with no collector involved.',
        limits:
          'Limited size per thread, and nothing on it may be used after the frame ends. Deep or unbounded recursion consumes it.',
        failsBy:
          'A recursive function over a very long input runs out of stack and the process reports `StackOverflowError` (JVM) or a crash with a stack overflow.',
      },
      {
        label: 'Heap',
        concept: 'jvm-memory-areas',
        mechanism:
          'A shared region where objects are allocated and referenced from stacks, fields or statics. In the JVM, the garbage collector reclaims objects that are no longer reachable. In languages without a collector, code frees them explicitly.',
        assumes:
          'The program can bear allocation cost and collector work, and keeps references only to what it still needs.',
        goodFor: 'Objects that outlive a call, are shared between threads, or have a size known only at run time.',
        limits:
          'Allocation and reclamation cost time, and collection can pause or slow the program. Collection overhead can limit throughput as core counts grow.',
        failsBy:
          'A cache or listener list keeps references to objects that are no longer needed, the live set grows, collection work increases, and the service can end in `OutOfMemoryError`.',
      },
      {
        label: 'Escape analysis and scalar replacement',
        concept: 'garbage-collection',
        mechanism:
          'The HotSpot C2 compiler may find that an object does not escape the compiled code and break it into its fields (scalar replacement), so no heap allocation occurs. This is an optimization the language does not promise.',
        assumes:
          'The code was hot enough for C2, the relevant calls are inlined, and the object does not escape through a non-inlined call.',
        goodFor:
          'Explaining why short-lived temporary objects can cost almost nothing, and why micro-benchmarks mislead.',
        limits:
          'Not guaranteed, and it depends on JVM, version and inlining. It is skipped when an object may be one of several at a control-flow merge. You cannot rely on it for correctness or for sizing memory.',
        failsBy:
          'A change of one method that makes an object escape (stored in a field or passed to a non-inlined call) brings back the allocations, and allocation rate and collection frequency rise unexpectedly.',
      },
    ],
    decision: [
      {
        when: 'A value is only used inside one call and is small',
        prefer: 'Call stack',
        because: 'It is released with the frame and needs no collector.',
      },
      {
        when: 'Data must outlive the method or be shared by several threads',
        prefer: 'Heap',
        because: 'Only heap objects have a lifetime independent of one frame.',
      },
      {
        when: 'Explaining a profile where short-lived objects seem not to allocate',
        prefer: 'Escape analysis and scalar replacement',
        because: 'The JIT may have removed the allocation; the source still describes a heap object.',
      },
      {
        when: 'A very deep recursion is needed',
        prefer: 'Heap',
        because: 'Rewriting it with an explicit work list moves the depth from the limited stack to heap memory.',
      },
    ],
    references: [
      {
        title: 'The Java Virtual Machine Specification (SE 21), chapter 2: Run-Time Data Areas',
        url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html',
        kind: 'spec',
      },
      {
        title: 'Java SE 21 HotSpot Virtual Machine Garbage Collection Tuning Guide: Introduction',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/introduction-garbage-collection-tuning.html',
        kind: 'official',
      },
      {
        title: 'OpenJDK: HotSpot Escape Analysis and Scalar Replacement Status',
        url: 'https://cr.openjdk.org/~cslucas/escape-analysis/EscapeAnalysis.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'ee3c94772109c264',
      limitations:
        'The OpenJDK wiki EscapeAnalysis page returned 403, so escape-analysis claims rest on the OpenJDK status page; no JVM experiment was run.',
    },
  },
  {
    id: 'replication-vs-partitioning',
    title: 'Replication versus partitioning (sharding)',
    concepts: ['replication', 'hash-partitioning', 'availability-redundancy'],
    sharedPurpose:
      'Both use several machines so that one machine is no longer the limit, replication for survival and read capacity, partitioning for data size and write capacity.',
    confusion:
      'They are often lumped together as "scaling the database". Replication copies the same data to several nodes; partitioning splits different data across nodes. Ask: is the problem losing a node, serving more reads, or holding more data and writes than one node can?',
    options: [
      {
        label: 'Replication',
        concept: 'replication',
        mechanism:
          'Every replica holds a copy of the same data. A leader usually accepts writes and ships its log to followers, which apply it and can serve reads. Writes may be acknowledged before or after followers have them.',
        assumes:
          'A full copy fits on each node, and the application tolerates the chosen consistency: stale reads from followers, or higher write latency if it waits for them.',
        goodFor: 'Surviving node loss through failover, extra read capacity, and copies near readers in other regions.',
        limits:
          'Does not raise write capacity or total data size: each node still applies every write and stores everything. Followers lag.',
        failsBy:
          'A user saves a change and a following read goes to a lagging follower and shows the old value, or a failover promotes a follower that is missing the last acknowledged writes.',
      },
      {
        label: 'Partitioning',
        concept: 'hash-partitioning',
        mechanism:
          'The key space is split into parts (for example by hash of a key), and each part lives on a different node. A router maps a key to its owner, so each node stores and writes only its share.',
        assumes:
          'Most operations name a partition key, load spreads evenly across keys, and the cluster can move partitions when nodes are added.',
        goodFor: 'Data and write volumes beyond one node, with load spread across many.',
        limits:
          'Queries without the partition key fan out to every partition, and multi-partition transactions are costly or unsupported depending on the engine. Losing a partition without a copy loses its data. Changing partitioning means moving data. Engine-qualified: PostgreSQL table partitioning stays on one server, MongoDB sharding spans machines.',
        failsBy:
          'One popular key sends most traffic to a single partition, so that node saturates and latency rises while the rest of the cluster is idle, or a naive hash-modulo-node-count scheme remaps most keys when a node is added.',
      },
      {
        label: 'Partitioning with replicas',
        concept: 'availability-redundancy',
        mechanism:
          'The usual production layout: data is split into partitions and each partition is replicated on several nodes, ideally in different failure domains, so each dimension handles its own problem.',
        assumes:
          'Enough nodes for the partition count times the replica count, and replicas of one partition placed so one failure domain cannot hold all of them.',
        goodFor: 'Systems that need both capacity and survival of a node or zone failure.',
        limits:
          'More machines and more moving parts: rebalancing, per-partition leader election and lag monitoring each add operational work.',
        failsBy:
          'All replicas of one partition sit in one rack or zone that fails, and that part of the key space is unavailable although the cluster has many other healthy nodes.',
      },
    ],
    decision: [
      {
        when: 'The data fits on one node but you need failover and read capacity',
        prefer: 'Replication',
        because: 'Copies give survival and extra reads without splitting the data.',
      },
      {
        when: 'Write volume or data size exceeds the largest practical single node',
        prefer: 'Partitioning',
        because: "Only splitting the data reduces each node's writes and storage.",
      },
      {
        when: 'Large data set and the service must survive loss of a node or zone',
        prefer: 'Partitioning with replicas',
        because: 'Partitions give capacity and replicas in separate failure domains give survival.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL docs: High Availability, Load Balancing, and Replication',
        url: 'https://www.postgresql.org/docs/current/high-availability.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL docs: Table Partitioning',
        url: 'https://www.postgresql.org/docs/current/ddl-partitioning.html',
        kind: 'official',
      },
      {
        title: 'MongoDB manual: Sharding',
        url: 'https://www.mongodb.com/docs/manual/sharding/',
        kind: 'official',
      },
      {
        title: 'MongoDB manual: Replication',
        url: 'https://www.mongodb.com/docs/manual/replication/',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '6229ae1afa2362e1',
      limitations:
        'Claims are general with PostgreSQL and MongoDB qualifications; failover details were read from overview pages only, and failure-domain placement advice is general practice.',
    },
  },
  {
    id: 'float-vs-decimal',
    title: 'Binary floating point versus decimal arithmetic for money',
    concepts: ['floating-point', 'decimal-arithmetic', 'money-representation', 'rounding-modes'],
    sharedPurpose:
      'All three represent fractional quantities in a fixed amount of storage so that a program can add, multiply and compare them.',
    confusion:
      'Floating point looks exact because short values print cleanly, but most decimal fractions such as 0.1 have no exact binary form. Ask: must results match decimal arithmetic done by hand, and who decides how a result is rounded?',
    options: [
      {
        label: 'Binary floating point',
        concept: 'floating-point',
        mechanism:
          'IEEE 754 binary formats store a sign, an exponent and a binary fraction. Most decimal fractions are stored as the nearest representable binary value, and each operation rounds its result.',
        assumes: 'Small relative errors are acceptable, and comparisons use a tolerance rather than exact equality.',
        goodFor:
          'Measurements, statistics, graphics and science, where values are approximate and a wide range matters.',
        limits:
          'Representation error and accumulated rounding. Sums depend on order, and `0.1 + 0.1 + 0.1 == 0.3` is false in Python.',
        failsBy:
          'An invoice total built from float line items can be off by a cent compared with the same sum done in decimal, so reconciliation with the ledger or payment provider fails.',
      },
      {
        label: 'Decimal type',
        concept: 'decimal-arithmetic',
        mechanism:
          'A decimal type stores digits and a decimal scale (for example `BigDecimal`, Python `decimal.Decimal`, SQL `NUMERIC`). Decimal fractions such as 0.10 are exact, and the rounding mode and precision are explicit.',
        assumes:
          'Scale, precision and rounding mode are chosen deliberately, and the same type is used from code to database.',
        goodFor:
          'Prices, tax and interest where results must match decimal rules, with fractions finer than one minor unit.',
        limits:
          'Usually slower than hardware floats. Division can be non-terminating and needs a rounding rule, and a context that is too small for the work silently rounds.',
        failsBy:
          'A decimal is built from a float (`Decimal(0.1)` or `new BigDecimal(0.1)`) and carries the binary error with it, or a division throws or rounds unexpectedly because no scale or mode was given.',
      },
      {
        label: 'Integer minor units',
        concept: 'money-representation',
        mechanism:
          'Money is held as a whole number of the smallest currency unit (for example cents) together with a currency code. Addition and comparison are exact integer operations.',
        assumes:
          'The number of minor units per major unit is known for each currency, and values finer than one minor unit are not needed or are handled separately.',
        goodFor: 'Storing and moving amounts: ledgers, payment APIs, fast and exact sums with no representation error.',
        limits:
          'Percentages, tax and currency conversion still need a rounding decision. Mixed currencies or sub-unit prices (unit price per thousand) do not fit directly.',
        failsBy:
          'Code assumes two minor-unit digits for every currency, although ISO 4217 defines currencies with 0, 2 and 3 (JPY has 0, KWD has 3), so an amount is scaled wrongly by a factor of 100 or 10. Separately, a narrow integer type can overflow on a large total.',
      },
    ],
    decision: [
      {
        when: 'Recording balances and payment amounts in a ledger or API',
        prefer: 'Integer minor units',
        because: 'Integer addition is exact and the stored value matches what is settled.',
      },
      {
        when: 'Computing tax, interest or proration with a defined rounding rule',
        prefer: 'Decimal type',
        because: 'It gives exact decimal fractions and an explicit rounding mode for the intermediate steps.',
      },
      {
        when: 'Scientific or statistical values with no legal rounding rule',
        prefer: 'Binary floating point',
        because: 'It is fast, covers a wide range, and the tiny error is acceptable.',
      },
      {
        when: "Unit prices with more digits than the currency's minor unit",
        prefer: 'Decimal type',
        because: 'Whole minor units cannot hold fractions of a cent before the final rounding.',
      },
    ],
    references: [
      {
        title: 'Python tutorial: Floating-Point Arithmetic: Issues and Limitations',
        url: 'https://docs.python.org/3/tutorial/floatingpoint.html',
        kind: 'official',
      },
      {
        title: 'Python docs: decimal, Decimal fixed point and floating point arithmetic',
        url: 'https://docs.python.org/3/library/decimal.html',
        kind: 'official',
      },
      {
        title: 'ISO 4217 currency list (SIX, maintenance agency): minor units per currency',
        url: 'https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml',
        kind: 'official',
      },
      {
        title: 'Java SE 8 API: java.math.BigDecimal',
        url: 'https://docs.oracle.com/javase/8/docs/api/java/math/BigDecimal.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'd4ec06db9dbfa012',
      limitations:
        'The BigDecimal page was read only in part; relative speed of decimal types is stated as usually slower and was not measured.',
    },
  },
])
