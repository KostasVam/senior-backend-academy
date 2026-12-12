import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-request-attacks',
    title: 'Request attacks: SSRF, CSRF, CORS, deserialization, replay and access control',
    objectives: [
      { concept: 'request-forgery-and-replay', objective: 'rf-ssrf' },
      { concept: 'request-forgery-and-replay', objective: 'rf-csrf' },
      { concept: 'request-forgery-and-replay', objective: 'rf-cors-authz' },
      { concept: 'request-forgery-and-replay', objective: 'rf-replay' },
      { concept: 'json-and-serialization', objective: 'js-deserialization' },
      { concept: 'authentication-and-authorization', objective: 'aa-object-level' },
    ],
    level: 3,
    prerequisites: ['security-principles', 'http-cookies', 'hashing-and-macs'],
    minutes: 70,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['security-principles', 'http-cookies', 'hashing-and-macs'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: which control for which attack',
        items: [{ kind: 'question', id: 'security-attacks-002' }],
      },
      {
        id: 'borrowed-trust',
        type: 'explanation',
        title: 'Each attack borrows a trust that the request carries',
        depths: {
          refresher: [
            '- **SSRF** borrows the server\'s network position. Allow-list destinations, or resolve, validate every address and connect to the validated one; no automatic redirects; restricted egress; session-based metadata service.',
            '- **CSRF** borrows the browser\'s automatic cookies. Synchronizer or signed double-submit token, or Fetch Metadata with an Origin fallback; SameSite as a second layer; never change state on GET.',
            '- **CORS** is not a defence: it lets a server share responses with chosen origins. The request is processed anyway, and non-browser clients ignore CORS. Reflecting any Origin with credentials exposes every signed-in user\'s data to any site.',
            '- **Broken access control**: authorize every request and every object on the server, deny by default; a role check is not an ownership check.',
            '- **Deserialization**: formats that let the input choose classes (Java serialization, pickle, unsafe YAML) run code while loading. Use data-only formats with schemas; filters and signatures are second best.',
            '- **Replay** reuses a valid signed request. Sign a timestamp with the body, bound the window, remember ids longer than the window, keep state changes idempotent.',
          ].join('\n'),
          foundational: [
            'Injection, taught in the previous lesson, mixes data with instructions. The attacks here are different: the request is well-formed, but it arrives with trust it should not have. Asking "whose trust is being borrowed?" leads to the defence each time.',
            '',
            '**SSRF: the server\'s network position.** A feature that fetches a URL the caller supplies (imports, previews, webhooks, renderers) makes the server request addresses the caller cannot reach: internal services, or the cloud metadata endpoint at 169.254.169.254 that hands out the instance role\'s credentials. The OWASP SSRF Prevention Cheat Sheet separates two cases. When the destinations are known, allow-list them exactly and build the request yourself. When any public host must be reachable, require a public address after resolution, connect to the address you validated (keeping the host name for the Host header, SNI and certificate check, so a second DNS answer cannot change the target), and disable redirects. Network egress controls and the session-based metadata service (IMDSv2 on AWS) back this up. A text check on the URL is not enough: DNS names, redirects and other notations reach the same addresses.',
            '',
            '**CSRF: the browser\'s cookies.** The browser attaches a site\'s cookies to requests for that site, whoever caused them. A page on another site can submit a form to your `POST /account/email`; the attacker never needs the response. The OWASP CSRF cheat sheet recommends a synchronizer token for stateful applications, or a signed double-submit token bound to the session with an HMAC for stateless ones (the naive double-submit cookie is discouraged). Fetch Metadata (`Sec-Fetch-Site`) lets the server reject cross-site unsafe requests, with an Origin check as mandatory fallback; `same-site` requests should be allowed only if the threat model trusts every sibling subdomain. `SameSite` is defence in depth: `Lax` still sends the cookie on top-level GET navigations, so state changes must never use GET. APIs authenticated only by a bearer token that client code adds to the `Authorization` header are not exposed to classic CSRF, because the browser does not attach that token automatically (it does re-send cookies and cached HTTP Basic credentials).',
            '',
            '**CORS: not a defence.** The same-origin policy stops scripts from reading responses from other origins. The CORS protocol in the Fetch standard lets a server opt in to sharing responses with chosen origins, and preflights requests more involved than an HTML form can make. It never stops a simple request from being sent and processed, and curl, mobile apps and servers ignore it. The Fetch standard forbids `Access-Control-Allow-Origin: *` with credentials; reflecting the request\'s Origin together with `Access-Control-Allow-Credentials: true` defeats that rule and lets any site read a signed-in user\'s responses. Allow-list exact origins and send `Vary: Origin`.',
            '',
            '**Broken access control: the caller\'s authentication.** An authenticated user is not an authorized one. `GET /accounts/{id}/statements` that checks the role but not the owner lets any customer read any account by changing the id. The OWASP Authorization Cheat Sheet asks to deny by default, validate permissions on every request and check access to the specific object; random ids do not replace that check. Broken access control is the first category of the OWASP Top 10.',
            '',
            '**Deserialization: the format\'s power.** Java serialization, Python `pickle` and unsafe YAML loaders build objects of types the input names, and run their methods while doing so. Whoever controls the bytes controls the process; a type check after loading is too late. The OWASP Deserialization Cheat Sheet recommends data-only formats such as JSON with a schema; class allow-lists (Java serialization filters) and an HMAC checked before loading are weaker fallbacks.',
            '',
            '**Replay: the signature\'s validity.** A signature or MAC proves origin and integrity, not freshness. A captured signed webhook can be sent again. Sign a timestamp together with the body, reject anything outside a short window in either direction, remember event ids or nonces for longer than the window, and make the state change idempotent so that legitimate redeliveries are harmless too.',
          ].join('\n'),
          production: [
            '**Where these hide in real systems.**',
            '',
            '- SSRF: link previews, URL imports, webhook delivery, HTML-to-PDF renderers, XML parsers with external entities, token verifiers that follow `jku` or `x5u` headers (RFC 8725 warns against following them blindly). Give them one shared fetcher and one isolated egress path, and log outbound destinations.',
            '- CSRF: endpoints added outside the framework\'s usual controllers, "convenience" GET links in e-mails, embedded widgets that force `SameSite=None`. Use the framework\'s protection and test with real cross-site requests.',
            '- CORS: origin lists that grew by copy and paste, substring matching, the literal `null` origin, credentials enabled "just in case". Keep the list in reviewed code and lint for wildcards and reflection.',
            '- Access control: every endpoint that takes an object id. Route object access through one policy layer or repository that requires the caller, and give every such endpoint a cross-user negative test.',
            '- Deserialization: caches holding pickled values, task queues with a configurable serializer, session replication, RMI and JMX, model files. Inventory them; data-only formats at every trust boundary.',
            '- Replay: webhooks, signed URLs, one-time codes, payment callbacks. Store event ids with a unique constraint and a retention longer than the tolerance window, shared by all replicas.',
          ].join('\n'),
        },
        simplifications: [
          'SSRF address checks are shown for IPv4, IPv6 and IPv4-mapped addresses. NAT64, 6to4 (2002::/16) and IPv4-compatible (::a.b.c.d) addresses embed IPv4 addresses that the shown check does not unmap, and the special-purpose ranges behind `is_global` changed in Python patch releases (3.11.10, 3.12.4, 3.13); production code needs a maintained, explicit range list.',
          'CORS preflight rules are summarised; the exact list of safelisted methods, headers and content types is in the Fetch standard.',
          'Java deserialization filters and .NET binders are named, not taught.',
        ],
      },
      {
        id: 'trust-table',
        type: 'diagram',
        title: 'Attack, borrowed trust, primary defence and the test that proves it',
        purpose:
          'Notice that every primary defence removes the borrowed trust itself, and that CORS appears only as a misconfiguration to avoid, never as a defence.',
        exhibit: {
          id: 'request-attacks-table',
          kind: 'table',
          title: 'Request attacks at a glance',
          columns: ['Attack', 'Trust it borrows', 'Primary defence', 'Second layer', 'Test that proves it'],
          rows: [
            ['SSRF', 'The server can reach internal addresses', 'Allow-list, or validate every resolved address and connect to it; no automatic redirects', 'Egress policy, IMDSv2, minimal identity', 'A name resolving to 127.0.0.1 and a redirect to 169.254.169.254 are refused'],
            ['CSRF', 'The browser attaches cookies automatically', 'Synchronizer or signed double-submit token; Fetch Metadata with Origin fallback', 'SameSite=Lax or Strict; no state change on GET', 'A form post from another origin is refused'],
            ['CORS misconfiguration', 'Browsers let listed origins read credentialed responses', 'Exact origin allow-list, Vary: Origin, credentials only where needed', 'Server-to-server calls for partners', 'An unlisted origin gets no Access-Control-Allow-Origin'],
            ['Broken access control', 'The caller is authenticated', 'Ownership check on every request, deny by default', 'Queries scoped to the caller', 'User A requesting B\'s object gets no data'],
            ['Insecure deserialization', 'The format builds whatever the bytes name', 'Data-only format with a schema', 'Class allow-list; HMAC before loading', 'A crafted payload is rejected before any object is built'],
            ['Replay', 'A valid signature', 'Signed timestamp with bounded window plus remembered ids', 'Idempotent state changes', 'The same signed request sent twice is applied once'],
          ],
          caption: 'Rows summarise the OWASP SSRF, CSRF, Deserialization and Authorization cheat sheets and the Fetch standard.',
        },
        alt: 'A table with six rows. SSRF borrows the server\'s ability to reach internal addresses; the defence is an allow-list or validating every resolved address and connecting to it without automatic redirects, backed by egress policy, IMDSv2 and a minimal identity, proved by refusing a name that resolves to 127.0.0.1 and a redirect to the metadata address. CSRF borrows automatically attached cookies; the defence is a synchronizer or signed double-submit token or Fetch Metadata with an Origin fallback, backed by SameSite and no state change on GET, proved by refusing a cross-origin form post. CORS misconfiguration lets listed origins read credentialed responses; the fix is an exact origin allow-list with Vary: Origin, proved by an unlisted origin getting no allow header. Broken access control borrows authentication; the defence is an ownership check on every request, proved by user A getting no data for B\'s object. Insecure deserialization lets the bytes choose what is built; the defence is a data-only format with a schema. Replay borrows a valid signature; the defence is a signed timestamp with a bounded window and remembered ids, proved by applying a duplicate once.',
      },
      {
        id: 'worked-ssrf',
        type: 'worked-example',
        title: 'Worked example: a destination check that survives DNS tricks',
        problem:
          'A document service fetches a URL that users paste. Its current check rejects host names that start with `10.`, `192.168.` or `127.` or equal `localhost`. Replace it with a check that refuses every non-public destination, including ones reached through DNS names, and that cannot be bypassed by a second DNS answer.',
        assumptions: [
          'Arbitrary public hosts must be reachable, so this is the OWASP "any external host" case; with a known set of partners an exact allow-list would be simpler and stronger.',
          'Python 3.11 standard library (`urllib.parse`, `socket`, `ipaddress`). The script was run with a fake resolver so the results do not depend on real DNS; the output in the last step is what it printed.',
          'Redirects are disabled in the HTTP client; the fetcher also runs in a network segment with an egress policy.',
        ],
        steps: [
          {
            text: 'Parse the URL and allow only `http` and `https` on their default ports.',
            why: 'Other schemes (`file:`, `gopher:`) and ports reach things a document import never needs. Rejecting them first shrinks what the rest of the check must reason about.',
            code: {
              language: 'python',
              code: "DEFAULT_PORTS = {'http': 80, 'https': 443}\n\nparts = urlsplit(url)\nif parts.scheme not in DEFAULT_PORTS or not parts.hostname:\n    raise ValueError('scheme not allowed')\nport = parts.port or DEFAULT_PORTS[parts.scheme]\nif port != DEFAULT_PORTS[parts.scheme]:\n    raise ValueError('port not allowed')",
            },
          },
          {
            text: 'Resolve the host name and require that **every** returned address is public, after unmapping IPv4-mapped IPv6 addresses.',
            why: 'The name is not what the client connects to; its addresses are. A name can resolve to the metadata address, or to one public and one private address. `::ffff:127.0.0.1` is loopback in IPv6 clothing, so it must be checked as 127.0.0.1. `is_global` is false for private, loopback, link-local, shared (100.64.0.0/10) and other special-purpose ranges.',
            code: {
              language: 'python',
              code: "def is_public(text):\n    address = ipaddress.ip_address(text)\n    if address.version == 6 and address.ipv4_mapped:\n        address = address.ipv4_mapped\n    return address.is_global and not address.is_multicast\n\naddresses = sorted({info[4][0] for info in resolve(parts.hostname, port, type=socket.SOCK_STREAM)})\nif not addresses or not all(is_public(a) for a in addresses):\n    raise ValueError('resolves to a non-public address')",
            },
          },
          {
            text: 'Return the validated address, not the name, and make the HTTP client connect to that address while sending the original name as the Host header and TLS server name.',
            why: 'If the client resolved the name again, an attacker\'s DNS server could answer with a public address for the check and an internal one for the connection (DNS rebinding). Connecting to the checked address closes that gap; keeping the name for Host, SNI and certificate validation keeps HTTPS working.',
            learnerCompletes: true,
            state: 'Answer: `return parts.hostname, addresses[0], port`, and the client opens the socket to `addresses[0]`, never re-resolving. Redirects stay disabled; if they were needed, every hop would go through the same function.',
          },
          {
            text: 'Run the check against seven URLs with a fake resolver: a public document, a name that resolves to 169.254.169.254, a name with one public and one private address, an IPv4-mapped loopback literal, a shared-range address, a `file:` URL and a non-default port.',
            why: 'Tests must attack the check, not only confirm the happy path. Each URL is a bypass that defeated the original prefix check.',
            state:
              'Observed output:\n\n```\nhttps://docs.example.com/a.pdf -> (\'docs.example.com\', \'93.184.215.14\', 443)\nhttp://files.attacker.example/latest/meta-data/ -> refused: resolves to a non-public address\nhttps://mixed.attacker.example/ -> refused: resolves to a non-public address\nhttp://[::ffff:127.0.0.1]/ -> refused: resolves to a non-public address\nhttp://100.64.0.1/ -> refused: resolves to a non-public address\nfile:///etc/passwd -> refused: scheme not allowed\nhttps://docs.example.com:8443/ -> refused: port not allowed\n```',
          },
        ],
        result:
          'The check refuses every destination that is not public by its resolved addresses, and the connection goes to the address that was checked, so DNS names, mixed answers, IPv4-mapped literals and rebinding do not get through. It is one layer: the egress policy, the session-based metadata service and a fetcher identity that can only write the documents bucket limit what happens if it is ever wrong.',
        incorrectApproach: {
          approach: 'Extend the prefix list with `169.254.` and `172.16.` and keep passing the original URL to an HTTP client that follows redirects.',
          whyItFails:
            'It still checks text, not addresses. `files.attacker.example` resolves to 169.254.169.254 without containing it; an allowed public page can redirect to an internal address; the client re-resolves the name and can get a different answer. The OWASP cheat sheet calls deny-lists bypass-prone and says domain allow-listing alone does not stop DNS rebinding.',
        },
        next: { kind: 'question', id: 'security-attacks-012' },
      },
      {
        id: 'apply-ssrf',
        type: 'application',
        title: 'Application: review an import-from-URL feature',
        item: { kind: 'question', id: 'security-attacks-012' },
      },
      {
        id: 'apply-csrf',
        type: 'application',
        title: 'Application: CSRF protection for a cookie-session app',
        item: { kind: 'question', id: 'security-attacks-013' },
      },
      {
        id: 'apply-cors-access',
        type: 'application',
        title: 'Application: CORS is not access control',
        item: { kind: 'question', id: 'security-attacks-014' },
      },
      {
        id: 'recall-deserialization',
        type: 'recall',
        title: 'Recall: three places a service deserializes data',
        item: { kind: 'question', id: 'security-attacks-015' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Ask whose trust the request borrows: the server\'s network position (SSRF), the browser\'s cookies (CSRF), the caller\'s authentication (broken access control), the format\'s power (deserialization) or a signature\'s validity (replay).',
          'SSRF: allow-list, or validate every resolved address and connect to that address; no automatic redirects; egress controls and IMDSv2 behind it.',
          'CSRF: a token or Fetch Metadata for every unsafe request, SameSite as a second layer, never state changes on GET.',
          'CORS lets browsers share responses with listed origins; it never authorizes a request, and reflected origins with credentials expose every signed-in user.',
          'Authorize every request and every object on the server; a role is not ownership.',
          'Never deserialize untrusted bytes with a format that chooses classes; replay needs a signed timestamp, a bounded window and remembered ids.',
        ],
      },
    ],
    completion: { attempt: ['apply-ssrf', 'apply-csrf', 'apply-cors-access', 'recall-deserialization'] },
    resources: [
      { kind: 'primer', id: 'security/application-attacks' },
      { kind: 'question', id: 'security-attacks-003' },
      { kind: 'question', id: 'security-attacks-005' },
      { kind: 'question', id: 'security-attacks-006' },
      { kind: 'question', id: 'security-attacks-007' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: '218a318823965f51',
    },
  },
])
