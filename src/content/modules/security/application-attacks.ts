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
  {
    id: 'security-attacks-011',
    tags: ['threat-modeling', 'trust-boundaries', 'risk-ranking', 'webhooks', 'replay-attack'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'A ranked threat model for a payment webhook receiver',
    prompt:
      "Shopwell, an online shop, receives webhooks from its payment provider Paylane (both fictional). The design:\n\n1. Paylane sends `POST /webhooks/paylane` over HTTPS with a JSON body (`payment.succeeded`, `payment.failed`, `refund.created`), a `Paylane-Timestamp` header and a `Paylane-Signature` header: HMAC-SHA256 over the timestamp, a dot and the raw body, under a shared secret.\n2. The receiver reads the secret from an environment variable, verifies the signature, stores the event in an `events` table and puts a job on a queue.\n3. To save a round trip, the receiver first fetches `details_url` from the body (a link to the full payment record) and only then verifies the signature.\n4. A worker consumes the job and, for `payment.succeeded`, marks the order paid and releases it to the warehouse.\n5. Support staff can re-run any stored event from an internal dashboard.\n6. Request bodies and headers are logged in full.\n\nProduce a **ranked** threat model. Describe the components, data flows, assets and trust boundaries; list the threats at each boundary (STRIDE is a useful prompt); rank them by likelihood and impact, saying why; give each threat a disposition (eliminate, mitigate, transfer, accept with an owner and a reason, or detect); and say how you would check that each mitigation works.",
    rubric: [
      { id: 'model', text: 'Models the system before listing threats: receiver, events table, queue, worker, warehouse release, dashboard, secret store, the outbound fetch; assets (order and payment state, the shared secret, customer data in bodies and logs); and trust boundaries: internet to receiver, receiver to the details_url destination, queue to worker, staff dashboard to event re-run', weight: 3, level: 'must' },
      { id: 'threats', text: 'Names at least five specific threats tied to a boundary, for example a forged payment.succeeded, a replay of a captured signed request, SSRF through details_url fetched before verification, secret exposure, oversized or flooding requests, abuse of the staff re-run, full request logs that hand complete signed requests and customer data to anyone with log access, duplicate or out-of-order deliveries', weight: 3, level: 'must' },
      { id: 'ranking', text: 'Ranks the threats by likelihood and impact with a stated reason for each position, for example forged or replayed payment events first because they release goods without payment and need only a captured request or a leaked secret', weight: 3, level: 'must' },
      { id: 'disposition', text: 'Gives every threat a disposition (eliminate, mitigate, transfer, accept with owner and reason, or detect) and states at least one accepted or residual risk explicitly rather than claiming everything is fixed', weight: 3, level: 'must' },
      { id: 'controls', text: 'Chooses sound controls: verify the signature over timestamp and raw body with a constant-time comparison before using any field; bounded timestamp window; event id deduplicated by a unique constraint kept longer than the window; never fetch a URL from the body (look the payment up by id through the configured provider API instead); secret in a secret manager with overlap rotation; body size limits; log event ids and verification results instead of bodies and signature headers', weight: 2, level: 'senior' },
      { id: 'checks', text: 'Turns each mitigation into a check: tests for a replayed request, a stale timestamp, a bad signature and a details_url pointing at an internal address; idempotent state transitions tested with duplicate and reordered events; alerts on signature failures and dedup hits', weight: 2, level: 'senior' },
      { id: 'living-model', text: 'Treats the model as a living artefact: stored with the code, revisited when a flow or party changes, with owners for accepted risks and a review date', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Treats a valid signature as proof that the request is fresh and new',
      'Lists threats without ranking them or giving each a disposition',
      'Uses data from the body, such as details_url or an order id, before the signature is verified',
      'Claims every threat is mitigated, with no residual or accepted risk',
    ],
    explanation:
      "A threat model answers four questions (OWASP Threat Modeling Cheat Sheet): what are we working on, what can go wrong, what are we going to do about it, and did we do a good enough job. Ranking and disposition are what turn a list into a plan. The cheat sheet lists the responses as mitigate, eliminate, transfer and accept; detection is added here where prevention is weak.\n\n**Model.** The receiver sits on a boundary with the internet; everything in the body is attacker-controlled until the signature is verified. Further boundaries: the outbound fetch (the receiver reaches whatever `details_url` names), the queue (the worker trusts what is on it), and the staff dashboard (a person can make the worker act again).\n\n**A defensible ranking** (likelihood, impact, reason):\n\n1. **SSRF through `details_url` fetched before verification** (likely, high). Anyone on the internet can make the receiver request internal addresses, including a cloud metadata endpoint, with no secret needed. Eliminate: verify first, and remove the fetch of a URL from the body; look the payment up by id through the configured provider API.\n2. **Replay of a captured signed request** (possible, high). A signature proves origin and integrity, not freshness; a replayed `payment.succeeded` could release another shipment if processing is not idempotent. Mitigate: signed timestamp with a bounded window, event id with a unique constraint kept longer than the window, idempotent order transitions.\n3. **Full request logs** (likely, high). Logged bodies and headers contain the timestamp and the signature, not the secret, but they give anyone with log access complete signed requests to replay within the window, and customer data. Mitigate: log event ids and verification results, not bodies or signature headers; restrict log access. Replay protection also covers this.\n4. **Forgery after secret exposure** (less likely, very high). An environment variable can leak through crash dumps, debug pages or process inspection. Mitigate: secret manager, overlap rotation. Detect: alert on signature failures by reason.\n5. **Abuse of the staff re-run** (possible, high). Mitigate: re-run only through the same idempotent path, with a reason recorded and an audit trail; restrict to a role. Accept: a malicious insider with that role, owned by the support lead, reviewed quarterly.\n6. **Flooding and oversized bodies** (possible, medium). Mitigate: size limits and rate limits before verification; detect: queue depth alerts.\n7. **Duplicate and out-of-order deliveries from Paylane itself** (certain, medium). These are integrity problems, not attacks, and the same dedup and state-transition rules cover them.\n\nOther rankings are defensible if the reasons are stated. Weak answers list STRIDE categories with generic controls, rank nothing, or never say which risk remains.",
    productionImplications:
      'Keep the model next to the code, as a data flow diagram and a table of threats with likelihood, impact, disposition, owner and check. Revisit it when a flow or an external party is added, such as a second payment provider. Each mitigation should become a test or an alert; each accepted risk should have an owner and a review date. Before releasing goods on a webhook, some teams also confirm high-value payments through the provider API, which turns a forged event into a mismatch instead of a shipment.',
    misconceptions: [
      { claim: 'A signed webhook cannot be abused.', correction: 'A signature proves who sent it and that it was not changed. Without a bounded timestamp and deduplication, the same signed request can be processed again.' },
      { claim: 'Ranking threats is subjective, so it can be skipped.', correction: 'The ranking is a judgement, but writing down likelihood, impact and the reason makes it reviewable and decides what is fixed first.' },
      { claim: 'A finished threat model has no remaining risk.', correction: 'A model records accepted and residual risks explicitly, each with an owner. Claiming none usually means they were not looked for.' },
    ],
    modelAnswer:
      "I would draw it first: Paylane on the internet, the receiver, the events table, the queue, the worker that releases orders, the staff dashboard, the secret, and one outbound flow to whatever details_url names. Until the signature is verified, everything in the body is attacker-controlled. My top threat is the outbound fetch: it happens before verification, so anyone can make us request internal addresses. Fix: verify first and never fetch a URL from the body; look the payment up by id through the provider API. Second, replay: a captured signed request is still valid, and a second payment.succeeded could ship goods again, so I need a signed timestamp window, event-id dedup with a unique constraint, and idempotent order transitions. Third, the full request logs: they do not contain the secret, but they give anyone with log access complete signed requests to replay and customer data, so we log event ids, not bodies and signatures. Then a leaked secret: secret manager, rotation with overlap, and alerts on signature failures. Then the staff re-run, which must go through the same idempotent path with an audit trail, and I would accept the insider risk with the support lead as owner. Each mitigation gets a test: a replayed request, a stale timestamp, a bad signature, an internal details_url.",
    followUps: [
      {
        prompt: 'Paylane can deliver events out of order: `refund.created` may arrive before `payment.succeeded`. Does that belong in the threat model, and how do you handle it?',
        difficulty: 'advanced',
        keyPoints: [
          'It is an integrity and reliability threat rather than an attack, and belongs in the same model because the same controls handle it',
          'Model the order as a state machine; ignore or park transitions that are not valid from the current state',
          'Use provider timestamps or sequence numbers only as data; confirm state through the provider API when in doubt',
          'Make every transition idempotent so that duplicates are harmless',
        ],
        modelAnswer:
          'Yes. It is not an attack, but it threatens the integrity of order state, and the controls overlap with replay. I would model the order as a state machine, apply only transitions valid from the current state, and park the rest for a retry or a lookup through the provider API. Every transition is idempotent, so duplicates and replays are harmless.',
      },
      {
        prompt: 'Your manager asks which single control to build first. What do you answer, and what do you accept until the rest is done?',
        difficulty: 'expert',
        keyPoints: [
          'Removing the pre-verification fetch first, because it is exploitable without any secret and reaches internal networks',
          'Replay protection next, since it needs only a captured request',
          'State the interim residual risk explicitly with an owner and a date',
          'Add detection immediately where a fix takes longer, such as alerts on signature failures and duplicate event ids',
        ],
        modelAnswer:
          'I would remove the fetch before verification first: it needs no secret and gives anyone a path into our network. Replay protection comes next. Until it ships, I would state the residual risk in writing, owned by the payments lead with a date, and add the cheap detection now: alerts on duplicate event ids and on signature failures.',
      },
    ],
    prerequisites: ['Threat modelling basics', 'HMAC', 'Server-side request forgery', 'Idempotency'],
    versions: [],
    references: [
      { title: 'OWASP Threat Modeling Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html', kind: 'official', locator: 'Four-question framework; STRIDE; risk prioritisation and response' },
      { title: 'OWASP Server-Side Request Forgery Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html', kind: 'official' },
      { title: 'RFC 2104: HMAC: Keyed-Hashing for Message Authentication', url: 'https://www.rfc-editor.org/rfc/rfc2104', kind: 'spec' },
    ],
    estimatedSeconds: 1200,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: '7c079e3f29b50253',
    },
  },
  {
    id: 'security-attacks-012',
    tags: ['ssrf', 'url-fetching', 'dns-rebinding', 'egress-control', 'code-review'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Reviewing an import-from-URL feature',
    prompt:
      "A document service lets users paste a URL; the service downloads the file and stores it. It runs on cloud virtual machines whose instance role can write to the documents bucket. The fetcher uses an HTTP client that follows redirects, with a 30-second timeout and no size limit, and returns the HTTP status and the first 2 KB of the response to the user when the file cannot be parsed. Before fetching, it runs the check in the exhibit.\n\nExplain how this feature can be abused, then design the fetcher and the tests that would prove your design holds.",
    exhibits: [
      {
        id: 'validator',
        kind: 'code',
        language: 'python',
        title: 'The current destination check',
        code: code`
          from urllib.parse import urlsplit

          BLOCKED_PREFIXES = ("10.", "192.168.", "127.")

          def is_allowed(url: str) -> bool:
              host = urlsplit(url).hostname or ""
              if host == "localhost" or host.startswith(BLOCKED_PREFIXES):
                  return False
              return url.startswith("http")
        `,
      },
    ],
    rubric: [
      { id: 'mechanism', text: 'Explains SSRF: the server can reach what the user cannot (internal services, the cloud metadata endpoint with the instance role credentials), and the error message with the first 2 KB turns blind requests into a read channel', weight: 3, level: 'must' },
      { id: 'bypasses', text: 'Shows why the text check fails: a DNS name resolving to an internal or link-local address, redirects from an allowed host, 169.254.169.254 and 172.16.0.0/12 are not blocked, IPv6 forms such as ::1 or IPv4-mapped addresses, other schemes that start with "http" text checks miss', weight: 3, level: 'must' },
      { id: 'design', text: 'Designs the fetcher: allow-list destinations when the set is known; otherwise allow only http and https on expected ports, resolve the name, canonicalise and reject every non-public address (loopback, private, link-local, unique-local, multicast, IPv4-mapped forms), connect to the validated address while keeping the host name for TLS, and disable redirects or re-validate each hop', weight: 3, level: 'must' },
      { id: 'layers', text: 'Adds layers outside the code: the fetcher in its own network segment with an egress policy, session-based metadata service (IMDSv2 on AWS), its own minimal identity, size, time and content-type limits, and generic errors instead of echoing responses', weight: 2, level: 'senior' },
      { id: 'tests', text: 'Specifies tests that attack the design: a name that resolves to 127.0.0.1, a redirect to 169.254.169.254, an IPv4-mapped IPv6 literal, a non-http scheme, an oversized response; plus monitoring of outbound destinations', weight: 2, level: 'senior' },
      { id: 'product', text: 'Questions the requirement: whether arbitrary URLs are needed at all, or an upload, or a fixed list of providers, which turns the hard case into the easy allow-list case', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Extends the string deny-list instead of checking resolved addresses',
      'Validates the host name once and lets the HTTP client resolve it again and follow redirects',
      'Relies on the timeout as the protection',
      'Keeps returning the response body of failed fetches to the user',
    ],
    explanation:
      "**What can go wrong.** Server-side request forgery lends the server's network position to the user. Here the fetcher can reach the instance metadata service at 169.254.169.254 (which returns the instance role's temporary credentials on many clouds), internal admin interfaces, and databases with HTTP interfaces. The error path that returns 2 KB of any response makes it a read primitive, not just a blind request.\n\n**Why the check fails.** It inspects text, not the address that will be connected to:\n\n- a DNS name such as `files.attacker.example` can resolve to 10.0.0.5 or 169.254.169.254;\n- an allowed public URL can redirect to an internal one, and the client follows redirects;\n- 169.254.0.0/16 (link-local, including metadata) and 172.16.0.0/12 are not in the list at all;\n- IPv6 literals such as `[::1]` or IPv4-mapped forms of internal addresses are not considered;\n- `url.startswith(\"http\")` also accepts schemes and strings it was not meant to.\n\n**A sound design** (OWASP SSRF Prevention Cheat Sheet). If the destinations are known, allow-list them exactly and build the request yourself. For arbitrary public URLs: allow `http` and `https` on expected ports; resolve the name; canonicalise each address (unmap IPv4-mapped IPv6) and reject loopback, private, link-local, unique-local, multicast and other special-purpose ranges; then connect to the validated address, keeping the original name for the Host header, SNI and certificate checks, so that a second DNS answer (rebinding) cannot change the target; disable redirects or validate every hop the same way. Around the code: a network segment with no route to internal services, the session-based metadata service, an identity that can only write the documents bucket, response size and time limits, and generic error messages.\n\n**Tests** must attack the design, not the happy path: a name that resolves to 127.0.0.1, a redirect to the metadata address, an IPv4-mapped literal, a `file:` URL, a 2 GB response. Outbound destinations should be logged and alerted on when they are internal.",
    productionImplications:
      'Inventory every feature where the server fetches a location a caller influences: URL imports, link previews, webhooks, PDF renderers, XML parsers with external entities, and token verifiers that follow `jku` headers. Give them one shared, reviewed fetcher library and one isolated egress path instead of per-team validators. Infrastructure code should enforce the session-based metadata service on new instances, so that a regression in one fetcher does not immediately expose credentials.',
    misconceptions: [
      { claim: 'Blocking private address prefixes in the URL stops SSRF.', correction: 'The URL text is not what is connected to. DNS names, redirects and alternative notations reach the same addresses; the resolved address must be validated and used.' },
      { claim: 'A short timeout limits SSRF to harmless requests.', correction: 'Metadata and internal services answer in milliseconds. A timeout limits resource use, not reach.' },
    ],
    modelAnswer:
      "The feature makes our server fetch whatever the user names, from inside our network. That reaches the metadata endpoint, which hands out the instance role's credentials, and internal services; and because failed fetches echo 2 KB, the attacker can read the answers. The check looks at text, so a DNS name that resolves to an internal address, a redirect from a public site, the link-local range, 172.16/12 and IPv6 forms all pass. I would first ask whether we need arbitrary URLs at all; a fixed list of providers lets me allow-list exactly. If we do: only http and https on standard ports, resolve the name, canonicalise and reject every non-public address, connect to that validated address while keeping the name for TLS, and no automatic redirects. Then layers: an isolated egress segment, IMDSv2, a minimal identity, size and time limits, generic errors. The tests are the attacks themselves: a name resolving to localhost, a redirect to 169.254.169.254, an IPv4-mapped literal, a file URL, a huge response.",
    followUps: [
      {
        prompt: 'The fetcher now resolves the name, checks the address and then calls the HTTP client with the original URL. An internal address is still reached in a test. Why?',
        difficulty: 'advanced',
        keyPoints: [
          'The HTTP client resolves the name a second time; a short-TTL DNS answer can differ (DNS rebinding)',
          'The check and the use are separate steps: a time-of-check to time-of-use gap',
          'Fix: connect to the validated address and pass the host name only for Host, SNI and certificate checks',
          'Re-validate every redirect hop the same way, or disable redirects',
        ],
        modelAnswer:
          'Because the address that was checked is not the address that was used. The client resolves the name again, and an attacker-controlled DNS server can return a public address the first time and an internal one the second. I would connect to the exact address I validated, keeping the host name only for the Host header, SNI and certificate validation, and treat every redirect hop as a new destination to validate.',
      },
      {
        prompt: 'Product wants customers to register webhook URLs that your service will call. Which parts of your design change?',
        difficulty: 'advanced',
        keyPoints: [
          'Same SSRF controls at registration and at every delivery, because DNS can change after registration',
          'Optionally prove control of the destination, for example a challenge token the endpoint must return',
          'Sign deliveries so receivers can verify them; never forward internal headers or credentials',
          'Per-customer rate limits and backoff so that a bad endpoint cannot exhaust the delivery workers',
        ],
        modelAnswer:
          'The destination check runs at registration and again at every delivery, because DNS can change after it was registered. I would add a verification handshake so a customer proves they control the endpoint, sign every delivery, send nothing internal in headers, and give each customer its own rate limit and backoff so a slow endpoint cannot starve the others.',
      },
    ],
    prerequisites: ['Server-side request forgery', 'DNS resolution', 'Private and link-local address ranges'],
    versions: [{ tech: 'AWS EC2 instance metadata service', range: 'IMDSv2', note: 'The session-based version requires a token obtained with PUT; some other clouds use the same address with a mandatory header, and some use other addresses.' }],
    references: [
      { title: 'OWASP Server-Side Request Forgery Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html', kind: 'official', locator: 'Case 1 and Case 2; DNS rebinding; redirects; cloud metadata' },
      { title: 'Python documentation: ipaddress', url: 'https://docs.python.org/3/library/ipaddress.html', kind: 'official' },
      { title: 'Amazon EC2 User Guide: Configure the Instance Metadata Service options', url: 'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html', kind: 'official' },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: '7d641ed69079876a',
    },
  },
  {
    id: 'security-attacks-013',
    tags: ['csrf', 'samesite-cookies', 'fetch-metadata', 'cors', 'cookies'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Protecting a cookie-session application against CSRF',
    prompt:
      "A shop's web application at `https://app.shop.example` authenticates with a session cookie set as `Secure; HttpOnly; SameSite=None`, because partner sites embed the cart in an iframe. It has these state-changing endpoints:\n\n- `POST /account/email`, a classic HTML form (`application/x-www-form-urlencoded`);\n- `POST /api/cart/items`, called by the single-page app with JSON;\n- `GET /newsletter/unsubscribe?all=1`, linked from e-mails.\n\nThe team proposes: \"We will configure CORS to allow only `https://app.shop.example`. Then other sites cannot call our endpoints, so we do not need CSRF tokens.\"\n\nAssess the proposal and design the CSRF protection.",
    rubric: [
      { id: 'mechanism', text: 'Explains CSRF: the browser attaches the cookie to a request another site causes, and the attacker needs the state change, not the response', weight: 3, level: 'must' },
      { id: 'cors-not-csrf', text: 'Explains why CORS does not stop it: CORS governs whether a script may read the response; a form POST with a form content type is sent without a preflight, cookie attached, and the change happens anyway', weight: 3, level: 'must' },
      { id: 'samesite-none', text: 'Notes that SameSite=None offers no CSRF protection, and that the GET unsubscribe changes state on a safe method, which Lax would not protect either', weight: 2, level: 'must' },
      { id: 'defence', text: 'Designs a primary defence for every state-changing request: a synchronizer token, or a signed double-submit token bound to the session with an HMAC; or Fetch Metadata (reject cross-site unsafe requests by Sec-Fetch-Site, allowing same-site only if sibling subdomains are trusted) with an Origin check as fallback; makes the unsubscribe a POST or a signed single-purpose link', weight: 3, level: 'must' },
      { id: 'json-endpoint', text: 'Handles the JSON endpoint correctly: require the JSON content type (or a custom header) so a cross-site request needs a preflight the server does not grant, and still apply the same token or Fetch Metadata rule rather than relying on the preflight alone', weight: 2, level: 'senior' },
      { id: 'iframe-cookie', text: 'Separates the embedded use case: a dedicated, narrowly scoped cookie or token for the embedded cart, so the main session can be SameSite=Lax or Strict', weight: 2, level: 'senior' },
      { id: 'limits', text: 'States the limits: XSS defeats every CSRF defence, naive double-submit cookies can be planted from a sibling subdomain, and tests should send forged cross-site requests and expect refusal', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Accepts CORS as a CSRF defence',
      'Relies on SameSite=None or on HttpOnly for CSRF protection',
      'Keeps a state change on GET',
      'Proposes a double-submit cookie that is not bound to the session',
    ],
    explanation:
      "**The mechanism.** A cookie is attached to requests for its site whoever caused them. A page on another site can submit a form to `POST /account/email`; the browser sends the session cookie, and the email changes. The attacker never needs to read the response.\n\n**Why CORS is not the answer.** The Fetch standard's CORS protocol decides whether a response may be **shared** with a script from another origin, and preflights only requests more involved than an HTML form can make. A form-encoded POST is sent without a preflight; the server processes it whatever the CORS policy says. CORS can only make some requests (JSON content type, custom headers) need a preflight, and that is a useful property, not a defence on its own: the OWASP CSRF cheat sheet treats custom headers as relying on CORS and warns against broad policies.\n\n**This configuration.** `SameSite=None` sends the cookie on every cross-site request, so it gives no protection. The unsubscribe link changes state on GET, which even `Lax` would let through on a top-level navigation; the OWASP cheat sheet says not to use GET for state changes.\n\n**A design.**\n\n- For every state-changing request, a primary defence: a synchronizer token (stateful), or a signed double-submit token bound to the session with an HMAC under a server secret (stateless). The naive double-submit cookie is discouraged, because a sibling subdomain can plant cookies.\n- Fetch Metadata: reject unsafe methods where `Sec-Fetch-Site` is `cross-site`, with an `Origin` check as the mandatory fallback for browsers that do not send it. Treat `same-site` as allowed only if the threat model trusts every sibling subdomain.\n- `POST /api/cart/items`: accept only `application/json`, so a cross-site call needs a preflight that is not granted, and apply the same token or Fetch Metadata rule.\n- The unsubscribe link opens a page that performs a POST, or carries a signed single-purpose token that works without the session.\n- Split the iframe use case: give the embedded cart its own narrowly scoped credential, so the main session cookie can be `SameSite=Lax` (or `Strict`) as defence in depth.\n\n**Limits.** Any XSS on the origin defeats all of this, because injected script can read tokens and send same-origin requests.",
    productionImplications:
      'Use the framework\'s CSRF protection rather than a hand-written one, and check that it covers every unsafe method, including endpoints added outside the usual controllers. Log refusals with the reason (missing token, cross-site Fetch Metadata, bad origin) to catch both attacks and broken clients. Test with real cross-site requests from a second origin in end-to-end tests: a form post, a fetch with a simple content type and a top-level GET navigation.',
    misconceptions: [
      { claim: 'A strict CORS policy prevents cross-site requests to the API.', correction: 'CORS controls whether a script can read the response. Simple requests such as form posts are sent and processed regardless.' },
      { claim: 'SameSite cookies make CSRF tokens unnecessary.', correction: 'SameSite is defence in depth: None gives nothing, Lax still allows top-level GET navigations, and sibling subdomains count as same-site.' },
    ],
    modelAnswer:
      "The proposal confuses reading with sending. CSRF works because the browser attaches our cookie to a request another site causes, and the attacker only needs the change to happen. CORS decides whether a script on another origin may read our response; a plain form post goes out without any preflight, cookie attached, and we process it. With SameSite=None the cookie offers nothing, and the GET unsubscribe would be exposed even under Lax. So: every unsafe request needs a primary defence, a synchronizer token or a signed double-submit token bound to the session, and I would add Fetch Metadata to reject cross-site unsafe requests with an Origin check as fallback. The JSON endpoint should insist on application/json, which forces a preflight we do not grant, but still gets the token check. The unsubscribe becomes a POST or a signed one-purpose link. And I would give the embedded cart its own narrow credential so the main session cookie can go back to Lax. None of this survives XSS, so the CSP work matters too.",
    followUps: [
      {
        prompt: 'The API is also used by a mobile app that sends a bearer token in the Authorization header. Does that path need CSRF protection?',
        difficulty: 'intermediate',
        keyPoints: [
          'Classic CSRF needs credentials the browser attaches automatically, such as cookies or cached HTTP Basic credentials; a bearer token in the header is added by client code',
          'So the bearer path is not exposed to classic CSRF',
          'If the same endpoint also accepts the session cookie, the cookie path still needs protection',
          'The bearer token then has its own exposure: where it is stored, and XSS',
        ],
        modelAnswer:
          'Not for classic CSRF, because the bearer token is added to the Authorization header by client code; the browser does not attach it automatically the way it attaches cookies or cached HTTP Basic credentials. But if the same endpoint also accepts the session cookie, that path still needs the token or Fetch Metadata check. And the bearer token brings its own question: where the client stores it and what can read it.',
      },
      {
        prompt: 'Why is a plain double-submit cookie, where the token in the cookie must match the token in the form, discouraged?',
        difficulty: 'advanced',
        keyPoints: [
          'An attacker who can write a cookie for the domain, for example from a sibling subdomain or through cookie injection, can set both values',
          'The token is not tied to the session, so any matching pair passes',
          'The signed variant binds the token to the session with an HMAC under a server secret',
          'The __Host- cookie prefix limits who can set the cookie',
        ],
        modelAnswer:
          'Because matching two values the attacker might control proves nothing. If someone can write a cookie for our domain, from a sibling subdomain or through injection, they set the cookie and the form field to the same value. The signed variant binds the token to the session with an HMAC under a server secret, so a planted value fails, and a __Host- prefix narrows who can set the cookie at all.',
      },
    ],
    prerequisites: ['Cookies and sessions', 'Same-origin policy', 'HTTP safe methods'],
    versions: [{ tech: 'Browsers', range: 'current', note: 'Fetch Metadata request headers are sent by current major browsers; an Origin check is the fallback for clients that do not send them.' }],
    references: [
      { title: 'OWASP Cross-Site Request Forgery Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html', kind: 'official', locator: 'Synchronizer token; signed double-submit cookie; Fetch Metadata; SameSite; custom request headers' },
      { title: 'Fetch Standard: CORS protocol', url: 'https://fetch.spec.whatwg.org/#http-cors-protocol', kind: 'spec' },
      { title: 'RFC 9110: HTTP Semantics, section 9.2.1 (safe methods)', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.1', kind: 'spec' },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: '9c544f04cc509560',
    },
  },
  {
    id: 'security-attacks-014',
    tags: ['cors', 'broken-access-control', 'bola', 'authorization', 'code-review'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'An API that relies on its CORS policy for access control',
    prompt:
      "A bank's statements API at `https://api.bank.example` serves the web app at `https://app.bank.example` (session cookie) and a mobile app (bearer token). The team's security notes say:\n\n- \"Only our own front ends can call the API, because CORS restricts the origins.\"\n- To support partner dashboards, the API copies the request's `Origin` header into `Access-Control-Allow-Origin` and sends `Access-Control-Allow-Credentials: true`.\n- `GET /accounts/{accountId}/statements` checks that the caller is authenticated and has the role `customer`, then returns the statements of `accountId`.\n\nExplain what CORS does and does not do here, find the vulnerabilities, and specify the fixes and the tests.",
    rubric: [
      { id: 'cors-role', text: 'Explains that CORS is a browser mechanism that lets a server allow other origins to read its responses; the server still receives every request, and non-browser clients ignore CORS, so it is not authorization', weight: 3, level: 'must' },
      { id: 'reflection', text: 'Identifies the reflected Origin with credentials: any website a signed-in customer visits can call the API with their cookie and read the statements', weight: 3, level: 'must' },
      { id: 'bola', text: 'Identifies the missing object-level check: any customer can read any account by changing accountId, from any client, whatever the CORS policy', weight: 3, level: 'must' },
      { id: 'fixes', text: 'Fixes both: exact allow-list of origins, credentials only for those that need them, never the literal null origin, Vary: Origin; and a server-side ownership check on every request, deny by default, ideally a query scoped to the caller\'s accounts, returning 404 or 403 without data', weight: 3, level: 'must' },
      { id: 'structure', text: 'Makes authorization structural: one policy layer or middleware for object access, rather than a check per controller, and an inventory of endpoints that take object ids', weight: 2, level: 'senior' },
      { id: 'tests', text: 'Specifies negative tests: customer A requests B\'s account through the web and mobile paths and gets no data; a request from an unlisted origin gets no Access-Control-Allow-Origin; plus alerts on id enumeration', weight: 2, level: 'senior' },
    ],
    redFlags: [
      'Treats CORS as a server-side access control',
      'Fixes only the CORS header and leaves the ownership check out',
      'Proposes random account ids as the fix for the missing check',
      'Allows the null origin or matches origins by substring',
    ],
    explanation:
      "**What CORS is.** The same-origin policy stops a script on one origin from reading responses from another. The CORS protocol in the Fetch standard lets a server opt in to sharing responses with chosen origins. The server receives and processes the request either way; curl, a mobile app or a script on a server never apply CORS. CORS therefore answers \"may this web page read the answer?\", never \"may this caller do this?\".\n\n**Vulnerability 1: reflected origin with credentials.** The Fetch standard forbids `*` with credentials, so reflecting the request's origin is the shortcut that defeats the rule: every origin becomes allowed. A customer who is signed in and visits any malicious page lets that page call the API with their cookie and read the response. The Fetch standard itself calls sharing credentialed responses \"rather unsafe\". Fix: compare the origin with an exact allow-list (scheme, host, port), return it only on a match, send `Vary: Origin`, never allow `null`, and allow credentials only where the partner use needs them.\n\n**Vulnerability 2: broken object-level authorization.** The endpoint checks a role, not ownership. Any customer can change `accountId` and read another customer's statements, from the mobile app or a script, with any CORS policy. This is the first category of the OWASP Top 10, broken access control. Fix (OWASP Authorization Cheat Sheet): deny by default and validate permissions on every request; check that the account belongs to the caller, best by querying through the caller's accounts so a missing check returns nothing; answer 404 or 403 without data. Random ids are not a fix: ids leak, and OWASP notes that hiding or randomising ids does not prevent insecure direct object references.\n\n**Tests.** With two seeded customers, A requests B's account through each client path and receives no data; a request with an unlisted Origin receives no `Access-Control-Allow-Origin`. Alert on many distinct account ids per session.",
    productionImplications:
      'Put object-level authorization in one place, a policy layer or a repository that takes the caller, and add an authorization test to every endpoint that accepts an object id. Review CORS configuration as security configuration: the origin list lives in reviewed code, and wildcard or reflection patterns fail a linter. Partner integrations usually fit better as server-to-server calls with their own credentials than as credentialed browser calls from partner origins.',
    misconceptions: [
      { claim: 'CORS restricts who can call the API.', correction: 'It restricts which web pages can read responses in a browser. The request is still processed, and other clients ignore CORS entirely.' },
      { claim: 'Checking the role is enough for a customer endpoint.', correction: 'A role says what kind of caller this is, not which objects they own. Object-level checks are needed on every request that names an object.' },
    ],
    modelAnswer:
      "CORS only tells browsers which web pages may read our responses. The API still receives every request, and the mobile app, curl or a script ignore CORS completely, so it is not access control. There are two real problems. First, reflecting any Origin with credentials allowed means every site is trusted: if a signed-in customer visits a malicious page, it can call us with their cookie and read their statements. I would use an exact allow-list, Vary: Origin, no null origin, and credentials only where a partner really needs them, or better, move partners to server-to-server calls. Second, and worse, the statements endpoint checks the role but not ownership, so any customer can read any account by changing the id, CORS or not. The fix is a server-side ownership check on every request, deny by default, ideally by querying through the caller's own accounts, and a 404 with no data otherwise. Then negative tests: customer A asks for B's account through web and mobile and gets nothing, and an unlisted origin gets no CORS header.",
    followUps: [
      {
        prompt: 'A developer suggests fixing the endpoint by switching account ids to random UUIDs. What do you say?',
        difficulty: 'intermediate',
        keyPoints: [
          'Unguessable ids make enumeration harder but are not authorization',
          'Ids leak through URLs, logs, shared links, support tickets and exports',
          'OWASP: check access to the specific object on every request',
          'UUIDs can be kept as a second layer once the check exists',
        ],
        modelAnswer:
          'That reduces guessing, not access. Ids leak through URLs, logs, exports and support tickets, and anyone who has one could still read the account. The ownership check is the fix; random ids can stay as a second layer once it exists.',
      },
      {
        prompt: 'How would you make sure the next endpoint that takes an object id does not repeat the bug?',
        difficulty: 'advanced',
        keyPoints: [
          'Route object access through one authorization layer or a repository that requires the caller',
          'A test convention: every endpoint with an object id has a cross-user negative test',
          'Static or review checks that flag direct lookups by id outside the layer',
          'Monitoring of authorization denials and id enumeration',
        ],
        modelAnswer:
          'I would make the safe path the only path: object access goes through a repository or policy layer that requires the caller, so a lookup by id alone is not available. Every endpoint that takes an id gets a cross-user negative test by convention, review flags direct lookups outside the layer, and we alert on bursts of denials or many distinct ids per session.',
      },
    ],
    prerequisites: ['Same-origin policy', 'Object-level authorization', 'Cookies and sessions'],
    versions: [],
    references: [
      { title: 'Fetch Standard: CORS protocol', url: 'https://fetch.spec.whatwg.org/#http-cors-protocol', kind: 'spec', locator: 'CORS protocol and credentials' },
      { title: 'OWASP Authorization Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', kind: 'official', locator: 'Deny by default; validate permissions on every request; lookup ids' },
      { title: 'OWASP Top 10:2021, A01 Broken Access Control', url: 'https://owasp.org/Top10/A01_2021-Broken_Access_Control/', kind: 'official' },
    ],
    estimatedSeconds: 840,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'ea0f1eac946604d7',
    },
  },
  {
    id: 'security-attacks-015',
    tags: ['insecure-deserialization', 'pickle', 'yaml', 'message-queues', 'python'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Three places a Python service deserializes data',
    prompt:
      "A Python reporting service has three inputs:\n\n1. Users save report filters; the service stores them in a cookie as `base64(pickle.dumps(filters))` and reads them back with `pickle.loads`.\n2. A worker consumes jobs from a shared message broker. Five other services publish to the same queue, and jobs are pickled Python objects.\n3. Administrators upload report templates as YAML, read with `yaml.load(text, Loader=yaml.UnsafeLoader)`.\n\nAssess the risk of each, decide what to change, and say what you would do first.",
    rubric: [
      { id: 'mechanism', text: 'Explains that pickle and an unsafe YAML loader build objects chosen by the input and can run code while loading, so whoever controls the bytes controls the process', weight: 3, level: 'must' },
      { id: 'cookie', text: 'Cookie: the user controls it, so this is remote code execution for any visitor; replace with a data-only format (JSON) validated against a schema, or keep filters server-side behind a random id', weight: 3, level: 'must' },
      { id: 'queue', text: 'Queue: anyone who can publish, including any of the five services if compromised, gets code execution in the worker; move to a schema-bound format (JSON or Protocol Buffers) with validation, and restrict and authenticate publishers', weight: 3, level: 'must' },
      { id: 'yaml', text: 'YAML: use a safe loader (yaml.safe_load) that only builds plain data, plus schema validation; an administrator role does not justify code execution, since admin accounts get phished', weight: 2, level: 'must' },
      { id: 'integrity', text: 'Discusses signing correctly: an HMAC checked before loading limits input to bytes the service produced, but a data-only format removes the risk instead of guarding it, and key exposure reopens it', weight: 2, level: 'senior' },
      { id: 'priority', text: 'Prioritises the cookie first (internet-reachable, no authentication needed), then the queue, then YAML, and adds size and depth limits and an inventory of other deserialization points', weight: 2, level: 'senior' },
    ],
    redFlags: [
      'Believes pickle is safe because the data is base64 encoded',
      'Treats a type check after loading as protection',
      'Trusts the queue because it is internal',
      'Keeps the unsafe loader because only administrators upload',
    ],
    explanation:
      "**Why these formats are dangerous.** Python's `pickle` documentation warns that it is not secure and that only trusted data should be unpickled: a pickle can name any importable callable and its arguments, which run during `loads`. The OWASP Deserialization Cheat Sheet says the same (\"never unpickle untrusted data\") and recommends safe, standard data formats such as JSON. PyYAML's unsafe loader can likewise construct arbitrary Python objects; `yaml.safe_load` builds only plain data. Checking the type of the result is too late: the code ran while it was being built.\n\n**The three inputs.**\n\n1. **Cookie.** Fully attacker-controlled; base64 is encoding, not protection. Any visitor gets code execution on the service. Replace with JSON validated against a schema of the filter fields, or keep the filters server-side and put only a random id in the cookie.\n2. **Queue.** \"Internal\" is a trust boundary, not a guarantee: any of five publishers, or anyone who obtains broker credentials, can run code in the worker. Use JSON or Protocol Buffers with a schema, validate before use, and restrict publishing with per-service credentials and ACLs.\n3. **YAML.** Switch to `yaml.safe_load` and validate the template against a schema. Administrators are a smaller population, not a trusted one.\n\n**Signing.** OWASP lists signing serialized data as an integrity measure; a signature, for example an HMAC, verified before loading means only bytes the service produced are loaded. It is weaker than removing the format: it depends on the key staying secret and on no other path producing signed bytes.\n\n**Order.** The cookie first, because it is reachable from the internet without an account; then the queue; then the YAML upload. Add size and nesting limits, and search the code base for `pickle.loads`, `yaml.load`, `marshal`, `shelve` and libraries that wrap them.",
    productionImplications:
      'Deserialization points hide in caches (pickled values in Redis), task queues whose default serializer is configurable, session backends and ML model files. Inventory them and set a policy: data-only formats at every trust boundary, with schemas. A rolling migration of a queue format needs consumers that read both formats before producers switch, then removal of the old reader.',
    misconceptions: [
      { claim: 'Encoding the pickle in base64 or putting it in a cookie hides it from attackers.', correction: 'Encoding is reversible by anyone. The client can decode, replace and re-encode the bytes.' },
      { claim: 'Messages on an internal queue are trusted.', correction: 'Every publisher and every holder of broker credentials can write to it. Treat the queue as a boundary and validate what crosses it.' },
    ],
    modelAnswer:
      "All three load formats that let the input choose which objects to build, and pickle and the unsafe YAML loader can run code while loading, so whoever controls the bytes controls the process. The cookie is the worst: any visitor controls it, and base64 hides nothing, so that is remote code execution from the internet. I would switch it to JSON with a schema, or keep filters server-side behind a random id. The queue is next: five publishers and anyone with broker credentials can run code in the worker, so jobs become JSON or protobuf with validation, and publishing is restricted per service. The YAML upload moves to safe_load plus a schema; admin accounts get phished too. Signing the bytes with an HMAC would be a stopgap, but changing the format removes the problem instead of guarding it.",
    followUps: [
      {
        prompt: 'Is JSON always safe to deserialize?',
        difficulty: 'intermediate',
        keyPoints: [
          'Plain JSON into dicts or a declared schema cannot choose classes',
          'Libraries with polymorphic type handling (type names in the data) reintroduce the problem',
          'Resource limits still matter: huge or deeply nested documents',
          'Validated JSON can still carry injection payloads for later steps',
        ],
        modelAnswer:
          'Plain JSON into dictionaries or declared types cannot pick classes, which is the property that matters. Libraries that read type names from the data bring the problem back, so that feature stays off. I would still limit size and depth, and the values are still untrusted input for whatever uses them next.',
      },
      {
        prompt: 'The queue has millions of pickled jobs in flight and six services. How do you migrate without downtime?',
        difficulty: 'advanced',
        keyPoints: [
          'Deploy consumers that read both formats first, preferring the new one',
          'Switch producers one by one to the new format',
          'Drain or expire the old messages, then remove the pickle reader',
          'Meanwhile restrict publishing credentials and monitor for unexpected job types',
        ],
        modelAnswer:
          'Readers first: the worker learns to read the new JSON format alongside pickle. Then each producer switches, one at a time. Once the old messages have drained, the pickle reader is deleted. During the migration I would tighten who can publish and alert on job types we do not expect.',
      },
    ],
    prerequisites: ['Serialization formats', 'Trust boundaries', 'Message queues'],
    versions: [{ tech: 'PyYAML', range: '5.1+', note: 'yaml.UnsafeLoader (also available as yaml.Loader) can build arbitrary Python objects; yaml.safe_load builds only plain data.' }],
    references: [
      { title: 'OWASP Deserialization Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html', kind: 'official', locator: 'Python; avoiding native formats; integrity checks' },
      { title: 'Python documentation: pickle', url: 'https://docs.python.org/3/library/pickle.html', kind: 'official', locator: 'Warning at the top of the page' },
      { title: 'PyYAML documentation', url: 'https://pyyaml.org/wiki/PyYAMLDocumentation', kind: 'official', locator: 'Loading YAML' },
    ],
    estimatedSeconds: 720,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'bedc2d06577dad26',
    },
  },
  {
    id: 'security-attacks-016',
    tags: ['supply-chain', 'dependency-management', 'vulnerability-triage', 'sbom', 'release-management'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Two advisories the day before a release',
    prompt:
      "`ledger-export` is a Node.js 22 service that turns CSV files uploaded by partner companies into ledger entries. A release with a new reconciliation feature is planned for tomorrow. Today two advisories arrive. **Every package name and advisory here is fictional.**\n\n- **Advisory A** (severity high): `@quillwork/csv-reader` 3.0.0 to 3.4.1 lets a crafted header row overwrite properties of `Object.prototype` (prototype pollution), which can change program behaviour; fixed in 3.4.2. `ledger-export` does not depend on it directly: `@quillwork/report-kit` 5.1.0 declares `^3.2.0`, and the lockfile resolves 3.3.0. The service parses every partner upload with it.\n- **Advisory B** (severity critical): `@quillwork/test-reporter` 2.x has a regular-expression denial of service on malformed test names. It is a `devDependency`, used only in CI.\n\nThe pipeline: the lockfile is committed, but CI runs `npm install`; the Dockerfile starts `FROM node:22`; a third-party deploy action is referenced as `@v2`; there is no SBOM.\n\nTriage both advisories, make and justify the release decision, plan the upgrade (including how you test it and roll it back), and say what you would change in the pipeline.",
    rubric: [
      { id: 'triage', text: 'Triages by presence, reachability and exposure rather than by the severity label: A is present in the resolved tree, reached on every request, with input from external partners; B is not in the runtime image and its input comes from our own test names', weight: 3, level: 'must' },
      { id: 'priority', text: 'Concludes that A, though rated lower, is the urgent one, and B can follow in the normal update flow, with the reason written down', weight: 3, level: 'must' },
      { id: 'decision', text: 'Makes a release decision with reasons: for example ship the fix for A first, as a small release of its own or with the feature if it is ready and tested, and does not ship tomorrow with 3.3.0', weight: 2, level: 'must' },
      { id: 'upgrade', text: 'Plans the upgrade: move the transitive dependency to 3.4.2 (an override, or an updated report-kit), regenerate the lockfile, confirm the resolved version, run the tests with crafted and real partner files, and keep the previous image digest ready for rollback', weight: 3, level: 'must' },
      { id: 'interim', text: 'Offers an interim mitigation if the upgrade cannot ship at once: reject header names such as __proto__, constructor and prototype before parsing, or parse into objects without a prototype, and monitor', weight: 1, level: 'senior' },
      { id: 'pipeline', text: 'Fixes the pipeline: npm ci so the lockfile is used and not rewritten, base image pinned by digest, third-party actions pinned to a commit SHA, an SBOM (CycloneDX or SPDX) generated per build so the next advisory is answered by a query', weight: 2, level: 'senior' },
      { id: 'provenance', text: 'Explains what provenance adds and what it does not: it links an artefact to its source and build (SLSA Build levels, npm provenance), it does not show that the code is free of vulnerabilities or malice', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Prioritises by the severity label alone',
      'Fixes B first because it is critical',
      'Edits node_modules or the lockfile by hand without regenerating and testing',
      'Treats provenance or an SBOM as proof that a dependency is safe',
    ],
    explanation:
      "**Triage by exposure, not by label.** A severity score describes the vulnerability in general; the decision depends on your deployment.\n\n- **Advisory A** is present (the lockfile resolves 3.3.0, inside the affected range), reachable (every upload is parsed) and exposed to input from other companies. Prototype pollution can change application logic in ways that are hard to predict in a ledger. This is the urgent one.\n- **Advisory B** is not in the runtime image, and its input is test names written by the team. The risk is a slow CI job. It belongs in the normal update flow, with the reasoning recorded.\n\n**Release decision.** Do not ship tomorrow's build with 3.3.0. Ship the dependency fix on its own, as a small and easily reverted release, then the feature; or ship both together only if the combined build passes the full test suite in time. Either decision is defensible if the reason is written down; shipping the known-exposed version is not.\n\n**Upgrade.** Move the transitive dependency to 3.4.2 with an `overrides` entry (or an updated `report-kit` that requires it), regenerate the lockfile with npm, and check the resolved version. Test with crafted header rows (`__proto__`, `constructor`) and a corpus of real partner files. Keep the previous image, identified by digest, ready for rollback. If the upgrade cannot ship today, an interim guard rejects dangerous header names before parsing.\n\n**Pipeline.**\n\n- `npm ci` instead of `npm install`: the npm documentation says it fails when `package.json` and the lockfile disagree and never writes the lockfile, so CI builds what was reviewed. The lockfile records each package's resolved location and an integrity hash.\n- Pin the base image by digest and third-party actions by full commit SHA, because tags can move.\n- Generate an SBOM per build in CycloneDX or SPDX (ISO/IEC 5962) so the question \"are we affected?\" is a query, not an investigation.\n\n**Provenance** (SLSA Build track, npm provenance statements) records which source and build produced an artefact, and from Build L2 it is signed by the build platform. npm's documentation states plainly that provenance does not guarantee a package has no malicious code. It answers \"where did this come from?\", not \"is it safe?\".",
    productionImplications:
      'Keep an update policy: automated dependency pull requests on a schedule, with a faster path for advisories that are present, reachable and exposed. Record the triage of every advisory (affected, not affected and why), which is what a VEX statement formalises. Store SBOMs with each release so that an advisory can be checked against what is actually deployed, not against the main branch. Fewer dependencies mean fewer advisories: judge a new dependency by maintenance, transitive size and what it would be trusted with.',
    misconceptions: [
      { claim: 'The highest severity advisory is always fixed first.', correction: 'Severity is a general rating. Presence, reachability and exposure in your deployment decide urgency.' },
      { claim: 'A committed lockfile means CI builds exactly what was reviewed.', correction: 'Only if CI refuses to change it. With a lockfile present, npm install follows it, but it rewrites the lockfile when the lockfile does not match package.json; npm ci fails in that case instead and never writes the lockfile.' },
      { claim: 'A package with provenance is safe to use.', correction: 'Provenance links a package to its source and build. It says nothing about whether that source is free of vulnerabilities or malice.' },
    ],
    modelAnswer:
      "I would not go by the labels. Advisory A is present, since the lockfile resolves 3.3.0, which is in the affected range; it is reachable, because every upload is parsed; and the input comes from other companies. That is the urgent one. Advisory B is critical on paper, but it is a dev dependency, not in the image, and its input is our own test names, so it goes into the normal update flow with a note explaining why. Tomorrow's release does not go out with 3.3.0. I would ship the fix first as a small release: an override to 3.4.2, regenerate the lockfile, check what resolved, test with crafted header rows and a corpus of real partner files, and keep the previous image digest ready to roll back. Then the feature. In the pipeline: npm ci so the lockfile is what gets built, base image and actions pinned by digest and SHA, and an SBOM per build so next time 'are we affected' is a query. Provenance would tell us where a package was built, not whether it is safe.",
    followUps: [
      {
        prompt: 'What would an SBOM have changed today, and what would it not have changed?',
        difficulty: 'intermediate',
        keyPoints: [
          'It answers which deployed releases contain csv-reader and which version, in minutes',
          'It covers what is in the image, separating runtime from dev dependencies',
          'It does not say whether the vulnerable code is reachable or exposed',
          'Combined with a recorded triage (VEX), it tells others the conclusion',
        ],
        modelAnswer:
          'It would have told us within minutes which deployed releases contain csv-reader and at which version, and that the test reporter is not in the image. It would not tell us whether the vulnerable function is reached or by whom; that is still our analysis. Recording that analysis next to the SBOM, as a VEX statement, lets the next person reuse it.',
      },
      {
        prompt: 'The maintainer of `report-kit` has not released a version that allows 3.4.2, and your override makes the test suite fail. What now?',
        difficulty: 'advanced',
        keyPoints: [
          'Find out whether the failure is a real incompatibility or a test issue',
          'Interim guard in front of the parser, with monitoring, and a documented accepted risk with an owner and a date',
          'Consider replacing or forking the dependency if the maintenance problem persists',
          'Report the incompatibility upstream',
        ],
        modelAnswer:
          'First I would find out whether the failure is a real incompatibility. If it is, I would ship the interim guard that rejects dangerous header names before parsing, monitor for them, and write the remaining risk down with an owner and a date. In parallel I would report it upstream, and if report-kit stays unmaintained, plan to replace it.',
      },
    ],
    prerequisites: ['Package managers and lockfiles', 'Container images', 'Release management'],
    versions: [{ tech: 'npm', range: '8.3+', note: 'The overrides field in package.json replaces a transitive dependency version.' }],
    references: [
      { title: 'npm Docs: npm ci', url: 'https://docs.npmjs.com/cli/v10/commands/npm-ci', kind: 'official' },
      { title: 'npm Docs: package-lock.json', url: 'https://docs.npmjs.com/cli/v10/configuring-npm/package-lock-json', kind: 'official', locator: 'packages: version, resolved, integrity' },
      { title: 'npm Docs: Generating provenance statements', url: 'https://docs.npmjs.com/generating-provenance-statements', kind: 'official' },
      { title: 'SLSA specification v1.2: Build track basics', url: 'https://slsa.dev/spec/v1.2/build-track-basics', kind: 'spec', locator: 'Build L1 to L3' },
      { title: 'CycloneDX specification overview', url: 'https://cyclonedx.org/specification/overview/', kind: 'spec' },
      { title: 'SPDX overview', url: 'https://spdx.dev/about/overview/', kind: 'spec' },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'bcff47641e58848e',
    },
  },
  {
    id: 'security-attacks-017',
    tags: ['supply-chain', 'sbom', 'vex', 'build-provenance', 'slsa'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'What an SBOM, a VEX statement and provenance each tell you',
    prompt:
      "A platform team publishes three documents with every container image of a payments service:\n\n- an SBOM in CycloneDX format;\n- VEX statements;\n- SLSA Build L2 provenance, signed by the hosted build platform.\n\nA reviewer has to decide whether a newly published advisory for one of the image's libraries needs urgent action. Which reading of the three documents is correct?",
    options: [
      {
        id: 'roles',
        text: 'The SBOM shows whether the version is in the image, VEX records whether the flaw affects this product, and provenance shows which build produced it.',
        rationale:
          'Correct. Each answers a different question: what is inside, whether a known vulnerability matters here, and where the artefact came from. Only the first two bear on the advisory; the provenance tells the reviewer that the image they are examining is the one the pipeline built.',
      },
      {
        id: 'provenance-safe',
        text: 'The provenance answers it: a signed SLSA Build L2 attestation shows the image was built from reviewed source, so its libraries contain no exploitable vulnerability.',
        rationale:
          'Provenance links an artefact to its source and build; SLSA describes it as recording what built the artefact, how and from which inputs. As npm\'s documentation says of packages, provenance does not guarantee there is no malicious code, and nothing in it speaks to vulnerabilities.',
      },
      {
        id: 'sbom-reachable',
        text: 'The SBOM settles it: an SBOM lists only the components whose code is reached at run time, so a library that appears in it is exploitable.',
        rationale:
          'An SBOM is an inventory of components and their dependencies. Whether the vulnerable code is reached, and with what input, is a separate analysis, which a VEX statement can record.',
      },
      {
        id: 'vex-scanner',
        text: 'The VEX statements replace the SBOM: they are the scanner\'s list of every vulnerability found in the image, so the inventory is no longer needed.',
        rationale:
          'VEX records the producer\'s assessment of whether known vulnerabilities affect the product. It depends on knowing the components, which is what the SBOM provides; neither replaces the other.',
      },
    ],
    answer: 'roles',
    explanation:
      "Three documents, three questions.\n\n- **SBOM** (software bill of materials, in CycloneDX or SPDX format): what components and versions are in this artefact, and how they depend on each other. It answers \"is the advisory's version present?\" by a query instead of an investigation.\n- **VEX** (vulnerability exploitability exchange; CycloneDX can carry it): the producer's statement whether a known vulnerability affects the product, for example \"not affected, because the vulnerable function is never called\". It records the reachability and exposure analysis so others can reuse it, and must be revisited when usage changes.\n- **Provenance** (the SLSA Build track): which source, build process and inputs produced the artefact. At Build L2 a hosted build platform signs it, which makes tampering after the build detectable. It does not show that the source, or anything it depends on, is free of vulnerabilities or malice; npm's provenance documentation says so explicitly.\n\nFor the advisory, the reviewer checks the SBOM for presence, reads or writes the VEX assessment for reachability and exposure, and relies on provenance only to know the documents describe the image actually deployed.",
    productionImplications:
      'Store SBOMs, VEX statements and provenance with each release, keyed by image digest, so that an advisory can be checked against what is deployed. Verify provenance at deploy time (the expected repository and builder) rather than only generating it. Review VEX "not affected" statements whenever the dependency or its usage changes, because reachability is a property of how code is used.',
    misconceptions: [
      { claim: 'A package or image with signed provenance is safe to use.', correction: 'Provenance shows where and how it was built. It says nothing about whether that source contains vulnerabilities or malicious code.' },
      { claim: 'If a library is in the SBOM, the product is vulnerable to every advisory for it.', correction: 'Presence is the first question. Reachability and exposure decide whether the vulnerability matters, and a VEX statement records that answer.' },
    ],
    modelAnswer:
      "They answer different questions. The SBOM tells me whether the advisory's library and version are in this image at all. A VEX statement tells me whether the producer has assessed the vulnerability as affecting this product, and why, which is the reachability and exposure analysis. The provenance tells me which source and build produced the image, so I know the SBOM and VEX describe what is deployed; it does not tell me the code is free of vulnerabilities or malice.",
    followUps: [
      {
        prompt: 'The VEX statement for the library says "not affected: vulnerable code not in execute path". What would make you distrust it?',
        difficulty: 'advanced',
        keyPoints: [
          'It was written for an older version of the service or the library',
          'A recent change calls the library differently or enables the vulnerable option',
          'No test or analysis backs the statement',
          'Re-assess on every upgrade of the dependency or change in its usage',
        ],
      },
    ],
    prerequisites: ['Dependencies and lockfiles', 'Vulnerability advisories'],
    versions: [{ tech: 'SLSA', range: 'v1.0 to v1.2', note: 'The Build track levels L1 to L3 are the same in v1.0, v1.1 and v1.2; the pre-1.0 draft (v0.1) used different levels.' }],
    references: [
      { title: 'SLSA specification v1.2: Build track basics', url: 'https://slsa.dev/spec/v1.2/build-track-basics', kind: 'spec' },
      { title: 'CycloneDX specification overview', url: 'https://cyclonedx.org/specification/overview/', kind: 'spec', locator: 'VEX use cases' },
      { title: 'CISA: Minimum Requirements for Vulnerability Exploitability eXchange (VEX)', url: 'https://www.cisa.gov/resources-tools/resources/minimum-requirements-vulnerability-exploitability-exchange-vex', kind: 'official' },
      { title: 'npm Docs: Generating provenance statements', url: 'https://docs.npmjs.com/generating-provenance-statements', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'e6e666d35bfbf138',
    },
  },
])
