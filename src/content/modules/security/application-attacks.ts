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
])
