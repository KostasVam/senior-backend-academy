import { code, defineQuestions } from '@/content/define'

export default defineQuestions('security', 'application-attacks', [
  {
    id: 'security-attacks-001',
    tags: ['sql-injection', 'parameterized-queries', 'order-by', 'allow-list', 'jdbc'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'SQL injection in a search that uses bind parameters',
    prompt:
      'A penetration test reports SQL injection in the invoice search of a multi-tenant billing service, although the team "uses prepared statements everywhere". The database is PostgreSQL, and all four method arguments are derived from the HTTP request.\n\nSelect the **one line** that makes the query injectable.',
    snippet: {
      language: 'java',
      code: code`
        @Repository
        public class InvoiceSearchDao {

            private final JdbcTemplate jdbc;

            public InvoiceSearchDao(JdbcTemplate jdbc) {
                this.jdbc = jdbc;
            }

            // sortBy is the "sort" query parameter, for example /invoices?status=OPEN&sort=due_date
            public List<Invoice> search(long tenantId, String status, String sortBy, int limit) {
                String sql = "SELECT id, number, status, due_date, total"
                           + " FROM invoice"
                           + " WHERE tenant_id = ? AND status = ?"
                           + " ORDER BY " + sortBy
                           + " LIMIT ?";
                return jdbc.query(sql, InvoiceRowMapper.INSTANCE, tenantId, status, limit);
            }
        }
      `,
    },
    answer: [15],
    lineNotes: {
      '14': 'Both values are placeholders. The driver sends them separately from the statement text, so whatever `status` contains is treated as a value and cannot change the structure of the query.',
      '16': 'The limit is a bind parameter, and it is an `int` as well. Nothing in it can be interpreted as SQL.',
      '17': 'Passing the values as arguments is the correct way to bind them. The statement is prepared, but its text had already been assembled from user input one line earlier.',
    },
    explanation:
      'A bind parameter can stand only where the SQL grammar expects a **value**. Column names, sort directions, table names and keywords cannot be bound, so code that makes them dynamic tends to fall back on string concatenation. That is what line 15 does: `sortBy` comes straight from the request and becomes part of the statement text before the statement is prepared.\n\nThe attacker is not limited to column names. The position after `ORDER BY` accepts arbitrary expressions, including subqueries and `CASE` expressions. By making the sort order depend on a condition over data they should not see, an attacker can extract that data bit by bit from the order of the results, across the `tenant_id` filter and from other tables. Errors and deliberately slow expressions provide further channels.\n\nThe fix is an **allow-list** that maps the values accepted by the API to constants in the code, for example a `Map<String, String>` from `dueDate` to `due_date` and from `total` to `total`, and a fixed set for the direction. Unknown values are rejected. Only strings that the program itself contains are ever concatenated into SQL. Escaping or quoting the identifier by hand is fragile and should not be the defence.',
    productionImplications:
      'This is the usual form of SQL injection in codebases that have learned to use placeholders: dynamic sorting, dynamic column or table selection, and `IN` lists built by hand. Review every place where SQL text is built at run time, not only the places without placeholders, and let static analysis flag concatenation into query strings. Add defence in depth: the service\'s database user should have only the privileges it needs, and for multi-tenant data, row-level security in the database limits what any injected query can read. The same rule applies to JPQL and to native queries in an ORM: a query built by concatenation is injectable whatever library executes it.',
    misconceptions: [
      {
        claim: 'A query that is executed as a prepared statement is safe from injection.',
        correction:
          'Only the bound values are safe. Text that was concatenated into the statement before it was prepared is parsed as SQL like the rest of it.',
      },
      {
        claim: 'Injection in ORDER BY is harmless, because it cannot change which rows are returned.',
        correction:
          'The order itself is an output the attacker can observe, and expressions in that position can read other data, raise errors or take measurable time.',
      },
      {
        claim: 'Rejecting quotes and semicolons in the input is an adequate fix.',
        correction: 'An expression in ORDER BY needs neither. Filters on dangerous characters fail repeatedly; an allow-list of known values does not.',
      },
    ],
    modelAnswer:
      'The injectable line is the ORDER BY, where sortBy is concatenated into the statement. Tenant, status and limit are bound, so they are safe, but a placeholder can only take the position of a value. A column name cannot be bound, which is why it was concatenated, and anything the caller sends in the sort parameter becomes SQL. That position accepts expressions and subqueries, so an attacker can make the ordering depend on data from other tenants and read it from the result order. I would map the sort keys accepted by the API to column names held as constants in the code, do the same for the direction, and reject everything else. As defence in depth I would check the privileges of the database user and consider row-level security for the tenant filter.',
    followUps: [
      {
        prompt: 'How do you offer a user-selected sort column and direction safely?',
        difficulty: 'intermediate',
        keyPoints: [
          'Define the sortable fields as part of the API contract and map each to a column name constant in code',
          'Represent the direction as an enum with two values and translate it to ASC or DESC yourself',
          'Reject unknown values with a 400 response; do not pass them through or silently sanitise them',
          'Only strings that originate in the program are concatenated; a query builder or criteria API enforces the same rule',
        ],
      },
      {
        prompt: 'How would you find other instances of this pattern in a large codebase and prevent new ones?',
        difficulty: 'advanced',
        keyPoints: [
          'Static analysis with taint tracking from request parameters to query execution; simpler rules flag any non-constant string passed to query APIs',
          'Search for concatenation next to ORDER BY, table names and IN clauses, including JPQL and native queries',
          'Offer a safe path: a typed query builder or a small sorting helper, so that the right approach is also the easy one',
          'Reduce the impact of what remains: least-privilege database users, row-level security, alerts on SQL errors',
        ],
      },
    ],
    prerequisites: ['JDBC prepared statements', 'SQL injection basics'],
    versions: [],
    references: [
      { title: 'OWASP SQL Injection Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html', kind: 'official' },
      { title: 'OWASP Query Parameterization Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html', kind: 'official' },
    ],
    hints: ['Which parts of the statement text can differ between two requests?', 'Can a column name be passed as a bind parameter?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'security-attacks-002',
    tags: ['csrf', 'xss', 'cors', 'ssrf', 'replay-attack'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Which control addresses which web attack',
    prompt:
      'Match each attack or problem with the control that addresses it **most directly**. Each control is used at most once, and two controls are not used.',
    left: [
      {
        id: 'stored-xss',
        text: 'A product review that contains script markup is stored and later runs in the browsers of other users who open the page.',
      },
      {
        id: 'csrf',
        text: 'While a user is signed in to a bank in one tab, a page on another site submits a hidden form to `POST /transfers`. The browser attaches the bank\'s session cookie and the transfer is carried out.',
      },
      {
        id: 'ssrf',
        text: 'An "import from URL" feature is used to make the server request addresses inside the private network and return what they answer.',
      },
      {
        id: 'cors',
        text: 'The company\'s own single-page application at `https://app.example.com` cannot read JSON responses from `https://api.example.com`: the browser blocks them.',
      },
      {
        id: 'replay',
        text: 'A correctly signed webhook request, copied from a proxy log, is sent again an hour later and is processed a second time.',
      },
    ],
    right: [
      { id: 'output-encoding', text: 'Context-aware output encoding of user content, backed by a Content Security Policy' },
      { id: 'csrf-token', text: 'An anti-CSRF token checked on state-changing requests, with `SameSite` cookies as a second layer' },
      { id: 'destination-control', text: 'Validating the destination against an allow-list, refusing internal address ranges, and restricting outbound network access' },
      { id: 'allow-origin', text: 'Returning `Access-Control-Allow-Origin` for that specific origin from the API' },
      { id: 'timestamp-nonce', text: 'Covering a timestamp and a unique nonce with the signature, and rejecting stale or already seen requests' },
      { id: 'http-only', text: 'Marking the session cookie `HttpOnly`' },
      { id: 'rate-limit', text: 'Rate limiting requests per client IP address' },
    ],
    pairs: {
      'stored-xss': 'output-encoding',
      csrf: 'csrf-token',
      ssrf: 'destination-control',
      cors: 'allow-origin',
      replay: 'timestamp-nonce',
    },
    explanation:
      'The attacks abuse different kinds of trust, and each control restores one of them.\n\n- **XSS**: the browser trusts content from the site. User data is interpreted as code because it was inserted into a page without encoding for that context. Encoding at output removes the cause; a Content Security Policy limits the damage of what slips through.\n- **CSRF**: the site trusts the browser\'s cookies. The browser attaches them to any request to the site, whoever caused it. A token that a foreign page cannot know proves that the request came from the site\'s own pages; `SameSite` stops the cookie from being sent on most cross-site requests.\n- **SSRF**: the internal network trusts the server. The server can reach what the attacker cannot, so the destinations it may fetch must be restricted.\n- **CORS** is not an attack and not a defence. The same-origin policy stops scripts from reading cross-origin responses; CORS is how a server **relaxes** that for chosen origins. The fourth item is a configuration task.\n- **Replay**: a signature proves origin and integrity, not freshness. A timestamp inside the signed content limits the window, and a nonce or idempotency key remembered for that window makes each request usable once.\n\n`HttpOnly` is useful but is neither answer: it prevents scripts from reading the cookie, yet an injected script can still act with the user\'s session, and the cookie is still attached to forged requests. Rate limiting reduces volume and does not address any of these.',
    productionImplications:
      'Use the mechanisms of your framework and do not switch them off: template engines encode by default, and the injection points are the explicit bypasses for raw HTML. CSRF protection matters for cookie-based sessions; APIs that authenticate with a bearer token in the `Authorization` header are not exposed to classic CSRF, because the browser does not add that header by itself, but then the token\'s storage is exposed to XSS. Keep CORS configuration exact: list origins, never reflect the request origin together with credentials. For webhooks, sign the body together with a timestamp, accept a tolerance of a few minutes, and deduplicate on an event id, which also makes legitimate redeliveries harmless.',
    misconceptions: [
      {
        claim: 'A strict CORS policy protects an API against malicious websites and clients.',
        correction:
          'CORS only tells browsers which origins may read responses. It does not stop requests from reaching the server, and tools outside the browser ignore it.',
      },
      {
        claim: 'HttpOnly cookies prevent cross-site scripting.',
        correction: 'They keep the cookie value away from scripts. The injected script still runs and can send requests as the user.',
      },
      {
        claim: 'A signed request cannot be abused by a third party.',
        correction: 'It cannot be altered, but it can be sent again unchanged unless the receiver also checks freshness and uniqueness.',
      },
    ],
    modelAnswer:
      'I match by the trust that is being abused. Stored XSS is user data run as code in other users\' browsers, so context-aware output encoding, with a content security policy as backup. CSRF abuses the automatic attachment of cookies, so a token the foreign page cannot know, plus SameSite cookies. SSRF abuses the server\'s network position, so destination allow-listing, blocking internal ranges and limiting egress. The blocked single-page app is not an attack: the same-origin policy is working, and the API has to allow that origin through CORS. And the repeated webhook is a replay, which a signature alone does not prevent; the signed content needs a timestamp and a nonce that the receiver checks. HttpOnly and rate limiting are sensible but do not answer any of these directly.',
    followUps: [
      {
        prompt: 'Why does a restrictive CORS policy not protect a cookie-authenticated endpoint against CSRF?',
        difficulty: 'intermediate',
        keyPoints: [
          'CORS controls whether the calling script may read the response, not whether the request is sent',
          'Simple requests such as form posts are sent without a preflight, with cookies attached',
          'The state change has happened even though the attacker\'s page never sees the response',
          'Only requests that need a preflight are stopped beforehand, and relying on that is fragile',
        ],
      },
      {
        prompt: 'An API copies the request\'s `Origin` header into `Access-Control-Allow-Origin` and also sends `Access-Control-Allow-Credentials: true`. What is the risk, and what is the fix?',
        difficulty: 'advanced',
        keyPoints: [
          'Every website is then an allowed origin for credentialed requests',
          'A malicious page can call the API with the victim\'s cookies and read the responses, which the same-origin policy would otherwise prevent',
          'Browsers forbid the wildcard together with credentials, which is why reflection appears as a shortcut',
          'Fix: compare the origin with an explicit list, return it only on a match, and send Vary: Origin',
        ],
      },
    ],
    prerequisites: ['Cookies and sessions', 'Same-origin policy', 'Message signatures'],
    versions: [],
    references: [
      { title: 'OWASP Cross-Site Request Forgery Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html', kind: 'official' },
      { title: 'OWASP Cross Site Scripting Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html', kind: 'official' },
      { title: 'OWASP Server-Side Request Forgery Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html', kind: 'official' },
      { title: 'Fetch Standard (CORS protocol)', url: 'https://fetch.spec.whatwg.org/', kind: 'spec' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'security-attacks-003',
    tags: ['ssrf', 'metadata-endpoint', 'cloud-credentials', 'log-analysis', 'egress-control'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Unusual destinations in the log of a URL preview service',
    prompt:
      '`link-preview` runs on cloud virtual machines with an instance role that may read one object-storage bucket. It fetches any URL that a user pastes and returns the title and a summary of the response. The exhibit is its outbound request log.\n\nWhat do the entries for user `u-99204` show, and which response is appropriate?',
    exhibits: [
      {
        id: 'fetch-log',
        kind: 'code',
        language: 'plaintext',
        title: 'Outbound fetch log of link-preview',
        code: code`
          ts=2026-11-18T10:41:52Z svc=link-preview user=u-18411 fetch url=https://news.example.org/markets/rates status=200 bytes=48211 ms=182
          ts=2026-11-18T10:42:07Z svc=link-preview user=u-77302 fetch url=https://blog.example.net/p/42 status=200 bytes=20934 ms=141
          ts=2026-11-18T10:42:31Z svc=link-preview user=u-99204 fetch url=http://169.254.169.254/latest/meta-data/ status=200 bytes=318 ms=3
          ts=2026-11-18T10:42:39Z svc=link-preview user=u-99204 fetch url=http://169.254.169.254/latest/meta-data/iam/security-credentials/ status=200 bytes=17 ms=2
          ts=2026-11-18T10:42:44Z svc=link-preview user=u-99204 fetch url=http://169.254.169.254/latest/meta-data/iam/security-credentials/link-preview-role status=200 bytes=1438 ms=2
          ts=2026-11-18T10:43:10Z svc=link-preview user=u-99204 fetch url=http://10.20.0.15:8500/v1/status/leader status=200 bytes=19 ms=4
          ts=2026-11-18T10:43:26Z svc=link-preview user=u-18411 fetch url=https://docs.example.com/pricing status=200 bytes=31877 ms=203
        `,
      },
    ],
    options: [
      {
        id: 'ssrf-respond',
        text: 'Server-side request forgery that exposed the instance role\'s temporary credentials. Revoke the role\'s sessions, audit its recent use, and restrict where the fetcher may connect.',
        rationale:
          'Correct. The service was made to request the instance metadata endpoint, which is reachable only from the machine itself, and returned the role\'s credentials (the 1438-byte response). They must be treated as stolen, and the feature must stop reaching internal destinations.',
      },
      {
        id: 'string-filter',
        text: 'Server-side request forgery. Rejecting every URL that contains the string `169.254.169.254` closes the hole, and no further action is needed.',
        rationale:
          'A filter on the URL text is easy to pass: a host name that resolves to that address, a redirect from an allowed site, or another notation of the same address. It also ignores the internal 10.20.0.15 request and the credentials that have already been returned.',
      },
      {
        id: 'sdk-refresh',
        text: 'Routine behaviour. Cloud SDKs refresh their credentials from the metadata service, so these are the service\'s own requests and can be ignored.',
        rationale:
          'The SDK does call the metadata service, but not through the user-facing fetch function, not attributed to a user id, and not as a step-by-step directory walk followed by a request to an internal host.',
      },
      {
        id: 'xss',
        text: 'Stored cross-site scripting. The user injects script through preview content, so titles and summaries must be HTML-encoded before they are displayed.',
        rationale:
          'Nothing in the log concerns what is rendered in a browser. The anomaly is where the server connects, which output encoding does not influence.',
      },
      {
        id: 'scraping',
        text: 'Abusive scraping by a single account. Limiting `u-99204` to a few requests per minute and blocking the account addresses it.',
        rationale:
          'Four requests in forty seconds is not a volume problem. The destinations are the problem, and another account could repeat them at any rate.',
      },
    ],
    answer: 'ssrf-respond',
    explanation:
      'Reading the log: the other users fetch public HTTPS pages that take 140 to 200 ms. User `u-99204` requests `169.254.169.254`, a link-local address that answers in 2 to 3 ms because it is the cloud provider\'s **instance metadata service**, reachable only from the virtual machine itself. The sequence is a directory walk: the root listing, the name of the role (17 bytes, the length of `link-preview-role`), then the credential document for that role (1438 bytes). The next request probes an internal service on a private address.\n\nThis is **server-side request forgery**. The attacker cannot reach those addresses, but the server can, and it returns what it finds. The trust placed in the server\'s network position has been lent to a user.\n\nThe response has three parts.\n\n1. **Contain.** The credentials are temporary but remain valid for hours. Revoke the role\'s active sessions and review the audit trail for calls made with them from unfamiliar addresses. The role being limited to one bucket bounds the damage, which is least privilege doing its work.\n2. **Fix the feature.** If the set of destinations is known, allow-list it. For arbitrary user URLs: allow only `http` and `https` on expected ports, resolve the host name, refuse loopback, link-local and private ranges, connect to the address that was validated, and either disable redirects or validate every hop.\n3. **Defend in depth.** Run the fetcher in a network segment with no route to internal services and an egress policy, and require the session-based version of the metadata service, which a plain forged GET cannot use.',
    productionImplications:
      'Any feature that makes the server fetch a caller-supplied location is an SSRF candidate: link previews, webhooks, imports from a URL, PDF or image renderers, XML parsers that resolve external entities. Treat them as a separate, isolated component with its own minimal identity and tightly limited egress. Logging the destination of outbound requests, as this service does, is what made the incident visible; alert on requests to link-local and private ranges from components that have no reason to make them. Check the metadata service configuration in your infrastructure code so that new instances cannot fall back to the unauthenticated version.',
    misconceptions: [
      {
        claim: 'The metadata endpoint is safe because it cannot be reached from the internet.',
        correction: 'That is exactly what SSRF circumvents: the request is made by a machine that can reach it.',
      },
      {
        claim: 'Blocking the metadata IP address in the URL validator is sufficient.',
        correction:
          'Deny-lists on the URL text are bypassed through DNS, redirects and alternative address notations. Validation has to apply to the resolved address that is actually connected to, and network controls should back it up.',
      },
      {
        claim: 'Temporary credentials expire by themselves, so no action is needed.',
        correction: 'They are valid for hours, and the attacker can simply fetch new ones until the hole is closed. Revoke the sessions and check what was done with them.',
      },
    ],
    modelAnswer:
      'This is server-side request forgery. One user made the preview service fetch the link-local metadata address, which only the instance can reach. The requests walk the path step by step: the listing, the role name, then the credential document for the role, and after that an internal host. So I assume the role\'s temporary credentials have been stolen. First I contain it: revoke the role\'s active sessions and review the audit logs for use of those credentials, helped by the role being limited to one bucket. Then I fix the fetcher: only http and https, resolve the name, refuse private, loopback and link-local addresses, connect to the validated address, and re-validate redirects. And I add layers: the fetcher gets its own network segment with restricted egress, and the instances must require the token-based metadata service. A text filter on that one address would not be enough.',
    followUps: [
      {
        prompt: 'The validator now resolves the host name and checks that the address is public before fetching, yet an internal address is still reached. How is that possible?',
        difficulty: 'advanced',
        keyPoints: [
          'Time of check versus time of use: the HTTP client resolves the name again, and the DNS answer can differ the second time (DNS rebinding)',
          'Redirects: the validated public URL answers with a redirect to an internal address',
          'Address forms the validator does not normalise, such as IPv4-mapped IPv6',
          'Fix: resolve once, validate, and connect to that address while keeping the original host name for TLS; validate every redirect hop or disable redirects',
        ],
      },
      {
        prompt: 'How does requiring the session-based metadata service (IMDSv2 on AWS) change this attack, and why is it not sufficient by itself?',
        difficulty: 'advanced',
        keyPoints: [
          'A token must first be obtained with a PUT request and then sent in a header with every metadata request',
          'A fetcher that can only issue GET requests without custom headers can do neither',
          'Token requests carrying a forwarding header are refused, and a low hop limit keeps the response from travelling beyond the instance',
          'Not sufficient: an SSRF that controls method and headers still works, and other internal services remain reachable',
        ],
      },
    ],
    prerequisites: ['HTTP clients and redirects', 'Private and link-local address ranges', 'Cloud instance roles'],
    versions: [
      {
        tech: 'AWS EC2 instance metadata service',
        range: 'IMDSv1 and IMDSv2',
        note: 'The log shows unauthenticated IMDSv1-style GET requests. Other clouds use the same address with different paths and a mandatory request header.',
      },
    ],
    references: [
      { title: 'OWASP Server-Side Request Forgery Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html', kind: 'official' },
      { title: 'OWASP Top 10 2021, A10: Server-Side Request Forgery (SSRF)', url: 'https://owasp.org/Top10/A10_2021-Server-Side_Request_Forgery_%28SSRF%29/', kind: 'official' },
      { title: 'Amazon EC2 User Guide: Configure the Instance Metadata Service options', url: 'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html', kind: 'official' },
    ],
    hints: ['Compare the destinations and response times of `u-99204` with those of the other users.', 'From where can the address 169.254.169.254 be reached?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'security-attacks-004',
    tags: ['xss', 'output-encoding', 'input-handling', 'stored-xss'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Escaping forum posts when they are saved',
    prompt:
      'A forum service HTML-escapes every post when it is saved to the database: `<` becomes `&lt;`, `"` becomes `&quot;`, and so on.\n\nStatement: **This makes the stored posts safe to include anywhere the application outputs them later: HTML pages, HTML attribute values, inline JavaScript, URLs and JSON API responses.**',
    answer: false,
    explanation:
      'The statement is false. Escaping is only meaningful for a specific **output context**, and HTML entity escaping is correct for exactly one family of contexts: HTML text and quoted attribute values.\n\n- **JavaScript contexts** follow JavaScript syntax. Inside a `<script>` block the browser does not decode HTML entities, and characters that HTML escaping leaves alone, such as backslashes and line breaks, can break a string literal. Data placed there needs JavaScript string escaping, or better, should be passed as JSON in a data attribute.\n- **URL contexts** need URL encoding and a check of the scheme. A `javascript:` URL in an `href` contains no character that HTML escaping changes, so it passes through untouched.\n- **JSON APIs and other clients** receive the escaped text as data, so mobile apps show `&lt;` literally, and a client that "unescapes" it to display it correctly reintroduces the risk.\n\nEscaping at input also corrupts the stored data (lengths, search, exports) and leads to double escaping when the template engine escapes again. The rule from the OWASP XSS Prevention Cheat Sheet is to store data as it was received and **encode at output, for the context it is written into**, normally by a template engine that escapes by default. Where users may submit rich text, sanitise it with an allow-list HTML sanitiser, and add a Content Security Policy as a second layer.',
    productionImplications:
      'Look for the places that bypass the template engine\'s automatic escaping: raw-HTML helpers, string-built HTML in code, values written into inline scripts, and client-side code that assigns to `innerHTML`. New output channels appear years after data is stored (an e-mail template, a PDF export, an admin dashboard), and only output encoding protects them all. A strict CSP with nonces limits the impact of a missed encoding, and its violation reports show where one exists.',
    misconceptions: [
      {
        claim: 'Sanitising input once at the boundary makes data safe everywhere.',
        correction: 'What is dangerous depends on where the data is written. Only encoding at output, for that context, matches the actual risk.',
      },
      {
        claim: 'If `<` and `>` are escaped, no script can run.',
        correction: 'Scripts can run through URL schemes, event-handler attributes and JavaScript string contexts, none of which require angle brackets.',
      },
    ],
    modelAnswer:
      'False. HTML escaping protects HTML text and quoted attributes, nothing else. In a script block, entities are not decoded and the dangerous characters are different; in a URL, a javascript: scheme needs no special characters at all; and JSON clients just get mangled text, or unescape it and become vulnerable. Escaping on input also corrupts the data and causes double escaping. I would store the raw text, let the template engine escape by context on output, sanitise with an allow-list where rich text is allowed, and add a content security policy as backup.',
    followUps: [
      {
        prompt: 'The product team wants users to format posts with bold, links and lists. How do you allow that safely?',
        difficulty: 'intermediate',
        keyPoints: [
          'Prefer a restricted markup such as Markdown rendered by a safe renderer, or an allow-list HTML sanitiser',
          'Allow-list tags and attributes; restrict link schemes to http, https and mailto',
          'Sanitise on output or on save with a maintained library, and re-sanitise when the policy changes',
          'Keep a CSP without unsafe-inline as a backstop',
        ],
      },
    ],
    prerequisites: ['Cross-site scripting basics', 'HTML and JavaScript contexts'],
    versions: [],
    references: [
      { title: 'OWASP Cross Site Scripting Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html', kind: 'official' },
      { title: 'OWASP Content Security Policy Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-attacks-005',
    tags: ['csrf', 'samesite-cookies', 'safe-methods', 'cookies'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Relying on SameSite=Lax for two banking endpoints',
    prompt:
      'A banking web application authenticates with a session cookie set as `SID=...; Secure; HttpOnly; SameSite=Lax`. It has no anti-CSRF tokens; the team relies on the `SameSite` attribute. Users have current browsers. A review looks at two endpoints:\n\n- `POST /transfers`, which accepts only `Content-Type: application/json` and rejects anything else;\n- `GET /alerts/unsubscribe?all=true`, which turns off all fraud alerts for the signed-in user.\n\nWhich assessment is correct?',
    options: [
      {
        id: 'get-exposed',
        text: 'The GET endpoint is exposed: a Lax cookie is sent on cross-site top-level navigations, so state changes must not use GET.',
        rationale:
          'Correct. Token checks remain advisable. Lax allows the cookie on cross-site top-level navigations with safe methods. A link or redirect from any site therefore arrives with the session, and the GET changes state.',
      },
      {
        id: 'both-safe',
        text: 'Both endpoints are protected, because `SameSite=Lax` withholds the cookie from every request that another site initiates.',
        rationale: 'That describes `Strict`. `Lax` deliberately sends the cookie on top-level GET navigations so that links into the site keep users signed in.',
      },
      {
        id: 'scripts-only',
        text: 'Both endpoints are exposed, because the `SameSite` attribute only applies to requests made by scripts, not to forms or links.',
        rationale: 'SameSite applies to all cross-site requests that would carry the cookie, whether caused by scripts, forms, images or navigation.',
      },
      {
        id: 'post-exposed',
        text: 'The POST endpoint is exposed, because a cross-site HTML form can submit to it with the cookie attached; the GET only changes a preference.',
        rationale:
          'A Lax cookie is not sent on a cross-site POST. In addition, an HTML form cannot send `application/json`, and a cross-site `fetch` with that content type needs a CORS preflight that the bank does not allow.',
      },
      {
        id: 'httponly',
        text: 'Neither is a concern, because the cookie is `HttpOnly`, so a foreign page cannot read it in order to attach it to a request.',
        rationale:
          'The attacker never needs to read the cookie: the browser attaches it automatically. `HttpOnly` only keeps it from scripts.',
      },
    ],
    answer: 'get-exposed',
    explanation:
      '`SameSite` tells the browser when to attach a cookie to requests that another site causes:\n\n- `Strict`: never on cross-site requests, not even when the user follows a link.\n- `Lax`: not on cross-site subresource requests or unsafe methods such as POST, but **yes on top-level navigations with safe methods**, typically GET. A link, `window.location` change or redirect from another site to the bank carries the session cookie.\n- `None`: always (requires `Secure`).\n\nSo `POST /transfers` is well protected here: the cookie is withheld on cross-site POSTs, and the JSON-only rule adds a second barrier. `GET /alerts/unsubscribe?all=true` is not: any page can send the user there, the browser attaches the cookie, and the alerts are switched off, a useful first step before a fraud attempt.\n\nThe root defect is a **state change on a safe method**. HTTP defines GET as safe, and browsers, prefetchers and caches treat it that way. The fix is to make the operation a POST (behind CSRF protection) and, for defence in depth, keep anti-CSRF tokens rather than relying on `SameSite` alone. `SameSite` also says nothing about requests from sibling subdomains, which count as same-site.',
    productionImplications:
      'Audit routes for state changes behind GET, including "convenience" links in e-mails such as unsubscribe or confirm. Where one-click links are needed, make the link open a page that performs the change with a POST, or use a signed single-purpose token in the link that does not depend on the session. Set `SameSite` explicitly on every cookie rather than relying on browser defaults, which differ between browsers and have changed over time.',
    misconceptions: [
      {
        claim: '`SameSite=Lax` is a complete CSRF defence.',
        correction: 'It leaves top-level GET navigations and same-site requests from sibling subdomains. It is a strong second layer, not a replacement for safe methods and tokens.',
      },
      {
        claim: 'GET requests cannot be forged because the attacker cannot see the response.',
        correction: 'CSRF never needs the response: the state change happens when the request is processed.',
      },
    ],
    modelAnswer:
      'The POST is fine: a Lax cookie is not sent on a cross-site POST, and a JSON-only endpoint cannot be hit by a plain form anyway. The GET is the problem. Lax still sends the cookie on top-level navigations with safe methods, so any site can link or redirect the user to the unsubscribe URL and the browser attaches the session. The underlying bug is a state change on GET. I would make it a POST behind CSRF protection, keep tokens as well as SameSite, and remember that SameSite does nothing about sibling subdomains.',
    followUps: [
      {
        prompt: 'Why does a sibling subdomain such as `forum.bank.example` weaken SameSite protection for `www.bank.example`?',
        difficulty: 'advanced',
        keyPoints: [
          'Same-site is defined by the registrable domain, so requests from any subdomain of bank.example are same-site',
          'SameSite therefore does not restrict them at all, whatever its value',
          'A compromised or user-content subdomain can make same-site requests with the cookie, or set cookies for the parent domain',
          'Host user content on a separate registrable domain; use __Host- cookies and CSRF tokens',
        ],
      },
    ],
    prerequisites: ['Cookies and sessions', 'Cross-site request forgery', 'HTTP safe methods'],
    versions: [{ tech: 'Browsers', range: 'current', note: 'The cookie sets SameSite explicitly, so browser defaults for cookies without the attribute do not apply.' }],
    references: [
      { title: 'OWASP Cross-Site Request Forgery Prevention Cheat Sheet (SameSite cookie attribute)', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html', kind: 'official' },
      { title: 'MDN: Set-Cookie header, SameSite attribute', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie', kind: 'official' },
      { title: 'RFC 9110: HTTP Semantics, section 9.2.1 (safe methods)', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.1', kind: 'spec' },
    ],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-attacks-006',
    tags: ['webhooks', 'hmac', 'replay-attack', 'constant-time-comparison', 'python'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a webhook signature check',
    prompt:
      'A partner signs each webhook by computing HMAC-SHA256 over the timestamp header, a dot, and the raw request body, and sends the hex digest in a signature header. Your receiver must accept a request only if:\n\n- the timestamp is within five minutes of the receiver\'s clock, **in either direction**;\n- the signature matches, checked without leaking timing information;\n- the event has not been processed before.\n\nComplete the function.',
    template: {
      language: 'python',
      code: code`
        import hashlib
        import hmac
        import time

        TOLERANCE_SECONDS = 300


        def verify_webhook(secret: bytes, body: bytes, timestamp: str,
                           signature_hex: str, event_id: str, seen_ids: set) -> bool:
            if {{fresh}}:
                return False
            signed = timestamp.encode() + b"." + body
            expected = hmac.new(secret, {{message}}, hashlib.sha256).hexdigest()
            if not {{compare}}:
                return False
            if event_id in seen_ids:
                return False
            seen_ids.add(event_id)
            return True
      `,
    },
    blanks: [
      {
        id: 'fresh',
        options: [
          {
            id: 'abs-window',
            text: '`abs(time.time() - int(timestamp)) > TOLERANCE_SECONDS`',
            rationale: 'Correct. Requests older than five minutes and requests dated more than five minutes in the future are both rejected.',
          },
          {
            id: 'past-only',
            text: '`time.time() - int(timestamp) > TOLERANCE_SECONDS`',
            rationale:
              'This rejects old requests but accepts any timestamp in the future. A request signed by a sender whose clock runs ahead stays replayable until long after it was sent, which the requirement forbids.',
          },
          {
            id: 'present',
            text: '`not timestamp`',
            rationale: 'This only checks that the header exists. A request captured a month ago would still pass, so the check does nothing against replay.',
          },
        ],
        answer: 'abs-window',
      },
      {
        id: 'message',
        options: [
          {
            id: 'signed',
            text: '`signed`',
            rationale: 'Correct. The MAC covers exactly what the partner signed: timestamp, dot and raw body. Changing the timestamp therefore invalidates the signature.',
          },
          {
            id: 'body',
            text: '`body`',
            rationale:
              'The partner\'s signatures would never match, since they include the timestamp. And if both sides signed only the body, an attacker could resend an old body with a fresh timestamp header, defeating the freshness check.',
          },
          {
            id: 'reversed',
            text: '`body + b"." + timestamp.encode()`',
            rationale: 'It contains the same parts, but not in the order the partner signs them, so legitimate requests fail. The receiver must rebuild the exact signed bytes.',
          },
        ],
        answer: 'signed',
      },
      {
        id: 'compare',
        options: [
          {
            id: 'compare-digest',
            text: '`hmac.compare_digest(expected, signature_hex)`',
            rationale: 'Correct. The comparison time does not depend on where the first differing character is, so response times reveal nothing about the expected value.',
          },
          {
            id: 'equals',
            text: '`expected == signature_hex`',
            rationale:
              'Functionally right, but string equality can stop at the first mismatch. The timing difference can in principle let an attacker learn a valid signature byte by byte.',
          },
          {
            id: 'startswith',
            text: '`expected.startswith(signature_hex)`',
            rationale: 'An empty or truncated signature header would pass. A prefix check is not a signature check.',
          },
        ],
        answer: 'compare-digest',
      },
    ],
    explanation:
      'A webhook signature answers three questions, and each blank handles one.\n\n1. **Is it fresh?** A signature proves origin and integrity but not freshness, so a captured request can be resent. Bounding the timestamp in both directions limits replay to a ten-minute window.\n2. **Is it authentic?** The HMAC must cover the timestamp together with the body. If only the body were covered, the timestamp could be changed freely and the freshness check would be meaningless. The receiver recomputes the MAC over the exact bytes the sender signed: the raw body as received, not a re-serialised JSON object.\n3. **Is it new?** Within the window, the event id makes each request usable once. `seen_ids` must outlive the tolerance window and be shared across replicas, for example a database table with a unique constraint or a cache entry with a TTL longer than the window.\n\n`hmac.compare_digest` performs a comparison whose duration does not depend on the content, which removes a timing side channel. Note that the event id is only trusted after the signature check, because before it the body is unauthenticated input.',
    productionImplications:
      'Verify against the raw body before any framework parses it, because parsing and re-serialising changes whitespace and key order. Support two secrets during rotation, accepting a signature from either. Respond quickly with 2xx after durable storage and process asynchronously, since slow responses cause redeliveries. Deduplication on event id also makes the partner\'s legitimate retries harmless. Log verification failures with reason codes (stale, bad signature, duplicate), which separate clock problems from attacks.',
    misconceptions: [
      {
        claim: 'A valid signature means the request should be processed.',
        correction: 'It proves who sent it and that it was not altered, not that it is the first time you have seen it. Freshness and uniqueness need their own checks.',
      },
      {
        claim: 'Timing attacks on string comparison are only theoretical.',
        correction: 'They are hard over a network, but the constant-time function costs nothing, so there is no reason to accept the risk.',
      },
    ],
    modelAnswer:
      'The freshness check uses the absolute difference, so stale and far-future timestamps are both rejected. The MAC is computed over exactly what the partner signs, timestamp, dot and raw body, because if the timestamp were not signed, an attacker could replay an old body with a new timestamp. The comparison uses hmac.compare_digest so that timing reveals nothing. And within the window the event id deduplicates, which needs shared storage that outlives the window. Together that covers authenticity, freshness and uniqueness.',
    followUps: [
      {
        prompt: 'The partner rotates its signing secret. How do you avoid rejecting webhooks during the change?',
        difficulty: 'intermediate',
        keyPoints: [
          'Accept signatures computed with either the current or the next secret during an overlap period',
          'Some schemes send several signatures in the header, one per active secret',
          'Retire the old secret after the overlap and confirm that no valid traffic still uses it',
          'Keep secrets in a secret manager, not in code or configuration files',
        ],
      },
    ],
    prerequisites: ['HMAC', 'Replay attacks'],
    versions: [],
    references: [
      { title: 'Python documentation: hmac, keyed-hashing for message authentication (compare_digest)', url: 'https://docs.python.org/3/library/hmac.html', kind: 'official' },
      { title: 'RFC 2104: HMAC, Keyed-Hashing for Message Authentication', url: 'https://www.rfc-editor.org/rfc/rfc2104', kind: 'spec' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-attacks-007',
    tags: ['insecure-deserialization', 'java-serialization', 'serialization-filters', 'jep-290'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Hardening a legacy endpoint that reads serialized objects',
    prompt:
      'A Java 17 service has a legacy "remember me" feature: the client sends back a Base64-encoded serialized Java object in a cookie, and the service reads it with `new ObjectInputStream(in).readObject()`. A review flags insecure deserialization.\n\nWhich measures **actually reduce** the risk? Select all that apply.',
    options: [
      {
        id: 'replace-format',
        text: 'Replace Java serialization for this data with JSON mapped to one DTO class, with polymorphic typing disabled.',
        rationale:
          'Correct. A data format that can only produce the expected fields of a known class removes the mechanism by which input chooses which classes are instantiated.',
      },
      {
        id: 'filter',
        text: 'Configure an `ObjectInputFilter` that allow-lists the expected classes and sets limits on depth, references and array sizes.',
        rationale:
          'Correct. Filters run during deserialization, before an unexpected class is instantiated. An allow-list blocks gadget classes; the limits block resource exhaustion through deeply nested or huge graphs.',
      },
      {
        id: 'mac-first',
        text: 'Sign the serialized bytes with an HMAC under a server-side key and verify the signature before calling `readObject`.',
        rationale:
          'Correct. If only bytes the service produced itself reach `readObject`, the attacker can no longer supply arbitrary object graphs, as long as the key stays secret.',
      },
      {
        id: 'cast-check',
        text: 'Cast the result of `readObject()` to the expected class and reject the request if the cast fails, before any of the object\'s own methods run.',
        rationale:
          'The damage happens inside `readObject`, while the graph is being reconstructed and its callbacks run. By the time the cast fails, the gadget chain has already executed.',
      },
      {
        id: 'own-classes',
        text: 'Make sure none of the service\'s own classes define a custom `readObject` method.',
        rationale:
          'Gadget chains are usually built from classes in third-party libraries on the classpath, combined in ways their authors never intended. Your own code being clean does not help.',
      },
      {
        id: 'catch-all',
        text: 'Wrap the call in `try { ... } catch (Exception e)` so that malicious input only produces a logged error and never reaches the rest of the application.',
        rationale: 'Exception handling runs after the code in the payload has already done its work. It hides the attack rather than preventing it.',
      },
    ],
    answer: ['replace-format', 'filter', 'mac-first'],
    explanation:
      'Java deserialization reconstructs an object graph whose **classes are chosen by the input**. While doing so it invokes methods on those classes: `readObject`, `readResolve`, and, indirectly, `hashCode`, `equals` or `compareTo` when collections are rebuilt. Attackers chain such methods from libraries on the classpath into "gadget chains" that end in dangerous operations. The attack completes during `readObject()`, so anything that happens afterwards, such as a cast or a catch block, is too late.\n\nEffective measures stop attacker-chosen classes from being instantiated:\n\n- **Do not deserialize untrusted data with native serialization.** A schema-bound format (JSON into a specific DTO, Protocol Buffers) only creates the types you declare. Keep polymorphic typing in JSON libraries disabled, because it reintroduces the same problem.\n- **Serialization filters** (JEP 290, Java 9 and backported to 8u121) check each class and graph limits as the stream is read. JEP 415 in Java 17 adds a filter factory for context-specific filters. Use allow-lists; deny-lists of known gadgets keep missing new ones.\n- **Integrity before parsing.** An HMAC check before `readObject` means that only server-generated bytes are ever deserialized.\n\nFor a remember-me cookie, the simplest design is a random token that references server-side state, with no serialized object at all.',
    productionImplications:
      'Inventory every use of `ObjectInputStream`, including indirect ones: RMI, JMX, some caching and messaging libraries, and older session replication. Set a JVM-wide filter with `jdk.serialFilter` as a baseline, and log rejections, which show both attacks and legitimate classes you forgot. Keep libraries current and remove unused ones, since fewer classes on the classpath means fewer gadgets. Watch JSON libraries too: polymorphic deserialization with default typing has produced many gadget-based vulnerabilities in Jackson.',
    misconceptions: [
      {
        claim: 'Deserialization is safe if the result is checked to be the expected type.',
        correction: 'The harmful code runs while the object graph is being built, before any check on the result is possible.',
      },
      {
        claim: 'Removing a known vulnerable library version fixes insecure deserialization.',
        correction: 'It removes one gadget chain. As long as untrusted bytes reach `readObject` without an allow-list, other chains can be found.',
      },
    ],
    modelAnswer:
      'The danger is that the input chooses which classes get instantiated, and methods run during readObject, so gadget chains from libraries execute before I ever see the result. Casting the result or catching exceptions is therefore too late, and auditing only my own classes misses library gadgets. What works is to stop deserializing untrusted native data: use JSON into a specific DTO, or for remember-me just a random token pointing at server state. If the format must stay, an allow-list ObjectInputFilter with depth and size limits, and an HMAC check before readObject so only bytes we produced are parsed.',
    followUps: [
      {
        prompt: 'How would you introduce a serialization allow-list into a large application without breaking legitimate uses?',
        difficulty: 'advanced',
        keyPoints: [
          'Start by logging: a filter that records every class deserialized, in staging and production',
          'Build the allow-list from observed classes, reviewed for necessity',
          'Use context-specific filters (JEP 415 filter factory) so each stream gets only its own classes',
          'Switch to rejecting, keep the rejection log, and alert on it',
        ],
      },
    ],
    prerequisites: ['Java serialization', 'HMAC'],
    versions: [
      { tech: 'Java', range: '9+', note: 'Serialization filtering (JEP 290); backported to 8u121.' },
      { tech: 'Java', range: '17+', note: 'Context-specific filters through a JVM-wide filter factory (JEP 415).' },
    ],
    references: [
      { title: 'JEP 290: Filter Incoming Serialization Data', url: 'https://openjdk.org/jeps/290', kind: 'spec' },
      { title: 'JEP 415: Context-Specific Deserialization Filters', url: 'https://openjdk.org/jeps/415', kind: 'spec' },
      { title: 'Java SE 17 Core Libraries: Serialization Filtering', url: 'https://docs.oracle.com/en/java/javase/17/core/serialization-filtering1.html', kind: 'official' },
      { title: 'OWASP Deserialization Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: '1dc2ff701c9afb5d', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Oracle Java 17 serialization filtering guide, OWASP Deserialization Cheat Sheet (JEP 290 itself returned 403).' },
  },
  {
    id: 'security-attacks-008',
    tags: ['path-traversal', 'file-handling', 'python', 'input-validation'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Joining user-supplied file names to a base directory',
    prompt:
      'A download endpoint builds the file path from a name supplied in the request. The service runs on Linux, so the snippet uses `posixpath`, which is what `os.path` is on POSIX systems, to give the same output on any machine.\n\nWhat does the program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          import posixpath

          BASE = "/srv/uploads"

          for name in ["report.pdf", "../config/app.yaml", "/etc/app/secrets.env"]:
              print(posixpath.join(BASE, name))
        `,
        expectedOutput: '/srv/uploads/report.pdf\n/srv/uploads/../config/app.yaml\n/etc/app/secrets.env',
      },
    ],
    options: [
      {
        id: 'absolute-wins',
        text: '`/srv/uploads/report.pdf`, `/srv/uploads/../config/app.yaml`, `/etc/app/secrets.env`',
        rationale:
          'Correct. `join` does not normalise `..`, and when a component is absolute, everything before it is discarded.',
      },
      {
        id: 'normalised',
        text: '`/srv/uploads/report.pdf`, `/srv/config/app.yaml`, `/srv/uploads/etc/app/secrets.env`',
        rationale: '`join` is purely textual: it neither resolves `..` (that is `normpath`) nor treats an absolute component as relative.',
      },
      {
        id: 'nested',
        text: '`/srv/uploads/report.pdf`, `/srv/uploads/../config/app.yaml`, `/srv/uploads/etc/app/secrets.env`',
        rationale: 'The second line is right, but an absolute component replaces the path built so far instead of being appended to it.',
      },
      {
        id: 'double-slash',
        text: '`/srv/uploads/report.pdf`, `/srv/uploads/../config/app.yaml`, `/srv/uploads//etc/app/secrets.env`',
        rationale: '`join` does not simply concatenate with a separator. An absolute component restarts the path.',
      },
    ],
    answer: 'absolute-wins',
    explanation:
      '`os.path.join` (here `posixpath.join`) is string manipulation with one important rule from its documentation: if a component is an absolute path, all previous components are thrown away and joining continues from it. So a request for `/etc/app/secrets.env` escapes the base directory without any `..` at all. Java behaves the same way: `Path.resolve(other)` returns `other` when it is absolute.\n\n`join` also leaves `..` untouched, so `/srv/uploads/../config/app.yaml` refers to `/srv/config/app.yaml` when the file system resolves it. Both cases are **path traversal**.\n\nA robust defence, in order of preference:\n\n1. Do not use client-supplied names as paths. Store files under generated ids and keep the original name only as metadata.\n2. If names must be used, reject separators and anything other than an allow-listed character set.\n3. As a final check, resolve the path (`os.path.realpath` or `Path.resolve()`, which also follow symbolic links) and verify that it is inside the base directory, for example with `Path.is_relative_to()` in Python 3.9+, or `normalize()` and `startsWith(base)` on a `java.nio.file.Path`.\n\nA plain string prefix check such as `startswith("/srv/uploads")` is not enough: `/srv/uploads-old/...` passes it.',
    productionImplications:
      'Path traversal appears wherever user input reaches the file system: downloads, uploads, template names, archive extraction (entries named `../../...`, known as "zip slip"), and log file viewers. Run services with a read-only root file system and a dedicated user that can read only what it needs, so that a traversal reaches little. Static analysis tools flag request data flowing into file APIs; enable those rules.',
    misconceptions: [
      {
        claim: 'Removing `../` from the input prevents path traversal.',
        correction: 'Absolute paths need no `..`, and naive removal can be bypassed by sequences that form `../` again after one pass. Validate the resolved path instead.',
      },
      {
        claim: '`os.path.join` keeps the result inside the first argument.',
        correction: 'An absolute later component replaces everything before it.',
      },
    ],
    modelAnswer:
      'The first line is the plain join. The second keeps the dot-dot, because join does not normalise, so it points to /srv/config/app.yaml. The third is just /etc/app/secrets.env: an absolute component discards everything before it, so the base directory disappears. Java\'s Path.resolve does the same. I would not use client-supplied names as paths at all, but generated ids; failing that, I would allow-list the characters, resolve the real path and check that it is inside the base, using a path-aware comparison rather than a string prefix.',
    followUps: [
      {
        prompt: 'A service extracts uploaded ZIP archives into a working directory. Which checks does the extraction need?',
        difficulty: 'intermediate',
        keyPoints: [
          'Each entry name can contain `..` or be absolute; resolve each target path and verify it stays inside the destination',
          'Reject or skip symbolic link entries, which can point outside the destination',
          'Limit total uncompressed size, number of entries and compression ratio against decompression bombs',
          'Extract into a fresh, isolated directory with minimal permissions',
        ],
      },
    ],
    prerequisites: ['File system paths', 'Input validation'],
    versions: [{ tech: 'Python', range: '3.9+', note: '`PurePath.is_relative_to()` was added in Python 3.9.' }],
    references: [
      { title: 'Python documentation: os.path.join', url: 'https://docs.python.org/3/library/os.path.html#os.path.join', kind: 'official' },
      { title: 'Java SE 21 API: Path.resolve', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/file/Path.html', kind: 'official' },
      { title: 'OWASP: Path Traversal', url: 'https://owasp.org/www-community/attacks/Path_Traversal', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'security-attacks-009',
    tags: ['file-upload', 'threat-modelling', 'sandboxing', 'content-security', 'ssrf'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Threat-modelling an upload and processing pipeline',
    prompt:
      'An online shop lets sellers upload product images and PDF specification sheets. Uploads go to object storage; a worker generates thumbnails and extracts text from the PDFs for search; the files are then served to buyers.\n\nAs the staff engineer reviewing the design, walk through the main threats and the controls you would require, and say what you would prioritise.',
    rubric: [
      { id: 'validation', text: 'Validates type by content against an allow-list of formats, enforces size limits, and does not trust the file extension or client Content-Type', weight: 3, level: 'must' },
      { id: 'naming', text: 'Stores files under generated keys, never using the uploaded file name as a path', weight: 2, level: 'must' },
      { id: 'serving', text: 'Serves user content from a separate domain with correct Content-Type, `nosniff`, and download disposition where appropriate, to prevent stored XSS through SVG or HTML', weight: 3, level: 'must' },
      { id: 'processing-isolation', text: 'Isolates parsing: sandboxed workers without network egress, resource limits against decompression bombs, least-privilege credentials, re-encoding images', weight: 3, level: 'senior' },
      { id: 'pipeline-states', text: 'Uses a quarantine pipeline: uploaded, scanned, processed, published, with malware scanning before files are visible', weight: 2, level: 'senior' },
      { id: 'prioritisation', text: 'Prioritises by impact and likelihood, and covers abuse (phishing pages on the shop\'s domain, storage costs), metadata privacy and monitoring', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Trusting the file extension or the client-supplied Content-Type',
      'Serving uploaded files from the main application origin, rendered inline',
      'Running image or PDF parsing inside the main API process with full network access',
      'Using the uploaded file name as the storage path',
    ],
    explanation:
      'A good answer follows the file through its life and asks at each stage what an attacker controls.\n\n- **Upload.** The attacker controls name, declared type, size and content. Generate storage keys; check the real format from the content against an allow-list (JPEG, PNG, WebP, PDF); enforce size limits. Direct-to-storage uploads with pre-signed URLs should fix the key, the content type and a short expiry, and the size must be limited too, by whatever mechanism the storage service offers or by a check before processing.\n- **Processing.** Image and PDF engines are large, complex code with a record of serious vulnerabilities, including code execution (ImageTragick is the well-known example), so a crafted file can compromise the worker. Small inputs that declare huge dimensions or expand when decompressed exhaust memory and time. Document and media engines can also fetch URLs or read local files that a file refers to (HTML-to-PDF conversion, SVG and XML entities), which turns the renderer into an SSRF or file-read tool. Run workers in a fresh sandbox per job with network egress denied by default, CPU, memory, time and output limits, read-only file systems, a non-root user, and credentials that can only read the raw prefix and write the derived one. Re-encoding images also strips metadata such as GPS coordinates.\n- **Serving.** If an uploaded SVG or HTML file is served inline from the shop\'s origin, it runs as script in the shop\'s context: stored XSS. Serve user content from a separate registrable domain, with a fixed Content-Type, `X-Content-Type-Options: nosniff`, and `Content-Disposition: attachment` for types that do not need to render inline.\n- **Lifecycle and abuse.** Scan for malware before publishing, keep files in quarantine until processed, and plan for abuse: phishing documents hosted on a trusted domain, illegal content, storage costs.\n\nPrioritisation: serving isolation and processing isolation first, because they address code execution in buyers\' browsers and in the backend; then validation and quarantine; then abuse handling.',
    productionImplications:
      'This pipeline touches several teams, so the controls need to be built into the platform: a shared upload service with validation and storage conventions, a sandboxed processing runtime, and a user-content domain. Monitor parser crashes and timeouts, which can indicate exploitation attempts, as well as unusual upload volumes per seller. Keep image and PDF libraries patched quickly; they appear in security advisories regularly.',
    misconceptions: [
      {
        claim: 'Checking the file extension and MIME type is enough to make uploads safe.',
        correction: 'Both are attacker-controlled, and even a genuine image can exploit a parser. Validation reduces risk; isolation of processing and serving contains what remains.',
      },
      {
        claim: 'Images are passive data and cannot run code.',
        correction: 'SVG is XML with script support, and any format can trigger parser bugs. Processing and serving must assume hostile content.',
      },
    ],
    modelAnswer:
      'I would follow the file. On upload, the seller controls everything, so we generate storage keys, check the real format from content against a short allow-list, and enforce sizes, with pre-signed upload URLs constrained in key, type and size. Processing is the riskiest part: image and PDF engines have a long history of serious vulnerabilities, and some formats make the renderer fetch external resources, so workers run sandboxed without network egress, with strict resource limits and credentials that can only read raw files and write derived ones; we re-encode images, which also strips GPS metadata. Serving is the other big one: an SVG served inline from our origin is stored XSS, so user content goes on a separate domain with fixed content types, nosniff, and attachment disposition for PDFs. Add malware scanning and a quarantine state before publishing. I would prioritise serving and processing isolation first, because those are code execution in browsers and in our backend.',
    followUps: [
      {
        prompt: 'Why serve user content from a separate registrable domain rather than a subdomain such as `files.shop.example`?',
        difficulty: 'advanced',
        keyPoints: [
          'A subdomain is a different origin but the same site, so SameSite cookies are still sent to and from it',
          'Script on a subdomain can set cookies for the parent domain, enabling cookie tossing and session fixation',
          'Cookies scoped to the parent domain are sent to the subdomain',
          'A separate registrable domain isolates cookies and site-level trust completely',
        ],
        modelAnswer:
          'A subdomain is a different origin, which stops direct DOM access, but it is the same site. Cookies scoped to shop.example go to it, SameSite does not distinguish it, and script running there can set cookies for the parent domain, which enables session fixation and cookie tossing. A separate registrable domain, such as one reserved only for user content, gets none of that trust.',
      },
      {
        prompt: 'A vulnerability in the image library allows code execution through a crafted file. What in your design limits the impact, and what do you change now?',
        difficulty: 'expert',
        keyPoints: [
          'The sandbox, lack of egress and narrow credentials mean the attacker gets a worker that can read raw uploads and write thumbnails, not the backend',
          'Ephemeral workers per job limit persistence',
          'Patch or disable the affected format immediately; reprocess recent uploads with the fixed version',
          'Review logs for crashes and unusual behaviour in the window, and consider a memory-safe decoder for the most exposed formats',
        ],
        modelAnswer:
          'Because the workers are sandboxed, have no egress and only hold credentials to read raw files and write thumbnails, the attacker gets a short-lived process with access to other sellers\' raw uploads at most. They cannot reach databases or call out. Immediately I would patch the library or disable that format at upload validation, check crash and timeout logs for the exposure window, and reprocess recent files. Longer term I would consider memory-safe decoders and an even stricter sandbox such as gVisor or a dedicated microVM per job.',
      },
    ],
    prerequisites: ['Cross-site scripting', 'Server-side request forgery', 'Least privilege'],
    versions: [],
    references: [
      { title: 'OWASP File Upload Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html', kind: 'official', locator: 'Content-type validation; Filename sanitization; Storage location; Image re-encoding' },
      { title: 'OWASP Server Side Document and Media Rendering Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Document_and_Media_Rendering_Cheat_Sheet.html', kind: 'official', locator: 'Threats; Controls for Every Renderer' },
      { title: 'MDN: SVG as an image', url: 'https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_as_an_image', kind: 'official', locator: 'Restrictions when SVG is used as an image' },
      { title: 'RFC 6265: HTTP State Management Mechanism', url: 'https://www.rfc-editor.org/rfc/rfc6265', kind: 'spec', locator: 'Section 4.1.2.3 (Domain attribute) and Section 8.6 (Weak Integrity)' },
      { title: 'MDN: X-Content-Type-Options header', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options', kind: 'official', locator: 'Directives: nosniff' },
      { title: 'OWASP Threat Modeling Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html', kind: 'official', locator: 'Four-question framework; STRIDE; Prioritisation' },
    ],
    estimatedSeconds: 900,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'rubric', 'explanation'], limitations: 'Controls were read against OWASP, MDN and RFC 6265. Prioritisation and sandbox choices are judgement, read for balance only; malware scanning effectiveness is not claimed.', fingerprint: '90ec8f9ca915bf98' },
  },
  {
    id: 'security-attacks-010',
    tags: ['threat-modeling', 'trust-boundaries', 'data-flow'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'A team starts threat modelling with a list of firewall rules',
    prompt: 'A team adding a "bulk export to partner" feature is asked to threat-model it. Their first step is to draft web application firewall rules for the export endpoint, because "that is where attackers will hit".\n\nWhat is the best correction to their process?',
    options: [
      { id: 'model-first', text: 'Model the system first: components, flows and trust boundaries. Then ask what can go wrong, choose mitigations and review.', rationale: 'Correct. This follows the four questions of threat modelling: what are we working on, what can go wrong, what are we going to do about it, did we do a good enough job. Mitigations chosen before the model are guesses.' },
      { id: 'scanner', text: 'Run an automated vulnerability scanner against the finished endpoint, since threat modelling is for new protocols.', rationale: 'A scanner finds known flaws in an implementation. A threat model looks at the design, including threats a scanner cannot see, such as a partner receiving more data than intended.' },
      { id: 'stride-only', text: 'List the six STRIDE categories and write one mitigation for each, without drawing the system first.', rationale: 'STRIDE is a prompt for the "what can go wrong" step. Without a model of components, flows and boundaries there is nothing to apply the categories to.' },
      { id: 'after-release', text: 'Postpone threat modelling until after release, when real attack traffic shows which controls matter.', rationale: 'Design-level flaws are expensive to change after release, and the first attacker may find them before your data does.' },
    ],
    answer: 'model-first',
    explanation: '**Threat modelling** is a structured way of finding and addressing design-level security problems before they ship. The OWASP Threat Modeling Cheat Sheet adopts four questions: what are we working on, what can go wrong, what are we going to do about it, and did we do a good enough job.\n\nThe first question produces a model: components, data stores, external parties, the data flows between them, and the **trust boundaries** where data crosses between different levels of trust (for example from a partner into your service). Boundaries often show the possible points of attack. The second question applies a technique such as STRIDE (spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege) to each element and flow. Only then are controls selected and later checked.',
    productionImplications: 'Keep the model small and current: a data flow diagram in the repository, revisited when a feature adds a flow or a new external party. Record each threat with its mitigation or accepted risk, and turn mitigations into tests and tickets.',
    misconceptions: [
      { claim: 'Threat modelling means running security tools on the finished system.', correction: 'Tools test an implementation. A threat model analyses the design and catches flaws before code exists.' },
      { claim: 'Only security specialists can do it.', correction: 'The team that knows the system draws the model; specialists help with what can go wrong.' },
    ],
    modelAnswer: 'I would stop the rule-writing and start with a data flow diagram: the export job, the data store, the partner, and the trust boundaries between them, plus which assets are involved. Then ask what can go wrong at each boundary, for example partner impersonation, over-broad exports or an unauthenticated trigger, pick mitigations, and check afterwards that they hold.',
    followUps: [
      { prompt: 'Name two trust boundaries in a typical web shop.', difficulty: 'intermediate', keyPoints: ['Browser to server', 'Service to database or to a third-party provider', 'Internal network to the internet'] },
    ],
    prerequisites: ['Data flow diagrams', 'Authentication and authorization'],
    versions: [],
    references: [
      { title: 'OWASP Threat Modeling Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', fingerprint: '28f5351d805c38ed', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Four questions, trust boundaries and STRIDE read against the OWASP Threat Modeling cheat sheet. Cost-of-change claim is general knowledge.' },
  },
])
