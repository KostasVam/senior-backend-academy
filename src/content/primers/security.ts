import { definePrimers } from '@/content/define'

export default definePrimers('security', [
  {
    subtopic: 'identity-access',
    summary:
      '**Authentication** establishes who the caller is; **authorization** decides what that caller may do. Most real incidents here are authorization failures: a valid, authenticated user reaching data or actions they should not. Tokens, protocols and policy models are the machinery for carrying identity between a client, an identity provider and your services.\n\nThe recurring design tension is statelessness against control. Self-contained tokens scale and avoid a lookup, but they cannot be taken back before they expire; server-side sessions can be revoked at once but need shared state.',
    keyPoints: [
      'A **JWT** is a set of claims, usually a signed token (JWS): header, payload, signature. A signed token is not encrypted, so anyone holding it can read the payload. A verifier must check the signature with a key it chose, accept only the algorithms it expects, and validate `exp`, `iss` and `aud`; the `alg` header must not pick the algorithm, and `none` is rejected (RFC 8725).',
      'Short-lived **access tokens** plus longer-lived **refresh tokens** bound the damage of a leaked access token. Refresh tokens are stored and revocable server-side, and should be sender-constrained or rotated on use; with rotation, presenting an already-used token signals possible theft and the server revokes the active token (RFC 9700).',
      '**OAuth 2.0** is a delegation framework, not authentication. The authorization code flow with PKCE is the standard for browser and mobile clients (public clients must use PKCE); client credentials is for a confidential client acting on its own behalf, as in machine-to-machine calls. **OpenID Connect** adds an ID token and a user-info layer on top, and is what answers "who logged in".',
      'The current security guidance (RFC 9700) says clients should not use the implicit grant and must not use the resource-owner password grant. Access tokens must not be passed in URL query parameters, because URLs leak through logs, history and referrers.',
      '**RBAC** assigns permissions to roles and roles to users; it is simple and auditable but multiplies roles as rules get specific. **ABAC** evaluates attributes of the subject, the object and the operation (and sometimes the environment) against policy, which is expressive but harder to reason about and test.',
      'Authorization must be enforced on the server for each request and for each object. Checking that the user has a role is not checking that they own record 42 (object-level authorization).',
      'Revoking a stateless token needs a denylist or a short expiry, plus a check for the cases that matter, such as logout or password change. Both reintroduce some state.',
      'Service-to-service authentication uses mutual TLS or workload-issued tokens, with identity per service. **Zero trust** (NIST SP 800-207) means no implicit trust from network location or asset ownership: authenticate and authorize before each session to a resource, and grant least privilege.',
    ],
    pitfalls: [
      'Putting sensitive data in a signed JWT payload on the assumption it is hidden. It is only base64url-encoded; omitting sensitive data is the simplest protection.',
      'Using long-lived access tokens and no refresh flow because it is simpler. A leaked token is then valid for days with no way to cut it off.',
      'Checking authentication but not ownership, so changing an identifier in the URL returns another customer\'s data (an insecure direct object reference).',
      'Storing tokens where scripts can read them, such as `localStorage`, without weighing the XSS exposure against the cookie and CSRF alternative.',
      'Describing OAuth as a login protocol. An access token says what a client may do, not who the user is.',
    ],
    interviewAngle:
      'Interviewers ask you to secure an API for web, mobile and internal callers, then probe the weak points: how a token is validated, how it is revoked, where it is stored, and where authorization is enforced. A strong answer separates authentication from authorization, picks the right flow with PKCE, bounds token lifetime, and checks access per object. Senior answers state the trade-off between stateless tokens and revocability explicitly, rather than treating JWT as the default answer.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims were read against primary documentation and RFCs. Trade-off judgement, pitfalls and interview angle were read for balance, not verified. RBAC definition was not read in the NIST RBAC standard.', fingerprint: '8acf5d0840f63ea5' },
  },
  {
    subtopic: 'cryptography-secrets',
    summary:
      'Backend engineers rarely invent cryptography; the skill is choosing the right primitive for the job and not misusing it. Passwords need a slow, salted, one-way hash; data at rest needs authenticated symmetric encryption; key exchange and signatures need asymmetric cryptography; transport needs TLS. Most failures are misuse or poor key handling rather than broken algorithms.\n\nSecrets (keys, passwords, tokens) are the part that leaks in practice: through source control, logs, images and environment dumps. Treat their storage, rotation and access as a system, not a file.',
    keyPoints: [
      'Hash passwords with a deliberately slow, adaptive function: **Argon2id** first, scrypt if Argon2id is unavailable, and **bcrypt** mainly for legacy systems (it truncates input at 72 bytes), with a unique random salt per password. A fast general-purpose hash such as SHA-256 lets an attacker test far more guesses per second. Encrypting passwords is wrong because it can be reversed.',
      'Benchmark and tune the cost on your own hardware so that hashing hampers guessing but stays acceptable for login (OWASP suggests generally under one second), and plan to raise it over time by rehashing at the next login. A **pepper**, a secret kept outside the database, adds protection if only the database leaks.',
      '**Symmetric** encryption (AES) is fast and uses one shared key; use an authenticated mode such as AES-GCM so tampering is detected, and never reuse a nonce with the same key: for GCM a repeated nonce exposes the XOR of the plaintexts and can compromise the authentication key. **Asymmetric** encryption (RSA, elliptic curves) uses a key pair and is used mainly for key exchange and signatures, not bulk data.',
      '**Envelope encryption** encrypts data with a data key and encrypts that key with a master key held in a KMS or HSM. Rotating the master key then re-wraps the data keys instead of re-encrypting all data, and with a KMS or HSM the master key can stay inside it.',
      '**TLS** gives confidentiality, integrity and server authentication. The handshake authenticates the server with a certificate chaining to a trusted CA, and derives a session key through key exchange. The client must verify the chain, expiry and that the name matches. **mTLS** also authenticates the client.',
      'Hashing, encryption and signing are different tools: a hash is one-way, encryption is reversible with a key, a signature proves origin and integrity with a private key. Use a MAC (such as HMAC) for shared-key integrity.',
      'A secrets manager gives central storage, access control, audit and rotation. Prefer short-lived, dynamically issued credentials. Never commit secrets: once pushed, assume them compromised and rotate, because deleting the commit does not undo exposure.',
      '**OTP**: TOTP is derived from a shared secret and the time, HOTP from a counter. Both need rate limiting on verification, a small acceptance window and single use of each code; SMS delivery is vulnerable to SIM swapping and interception.',
    ],
    pitfalls: [
      'Storing passwords with a fast hash, with or without a salt. A leaked table is cracked in hours.',
      'Using a mode without authentication, or a repeated nonce, so ciphertext can be altered or the key stream leaks.',
      'Disabling certificate verification to make a test or an internal call work and leaving it in production, which removes the protection TLS exists to give.',
      'Putting secrets in environment variables, images or logs without access control, and never rotating them, so a single exposure is permanent.',
      'Rolling your own scheme, such as a custom token format or home-made encryption, instead of a vetted library.',
    ],
    interviewAngle:
      'Interviewers ask how you would store passwords, encrypt a sensitive column, or handle an API key, and whether you can explain the TLS handshake and what a certificate proves. A strong answer names the primitive, the parameter that matters (salt, cost, nonce, key size, authenticated mode), and what happens when a key leaks. Staff-level answers cover key hierarchy and rotation, and how secrets reach the workload without living in source control.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims were read against primary documentation and RFCs. Trade-off judgement, pitfalls and interview angle were read for balance, not verified. No claim left unchecked.', fingerprint: '76be55f489902632' },
  },
  {
    subtopic: 'application-attacks',
    summary:
      'Most web attack classes share one root cause: the system mixes data with instructions or trusts input it should not. **Injection** puts attacker data into a query or command; **XSS** into a page; **SSRF** into a server-side request; **CSRF** abuses the browser\'s automatic credentials. The defences are structural, not filters.\n\nThe OWASP Top 10 is a ranked catalogue of these classes, with broken access control consistently near the top. Know the mechanism and the primary defence of each, and the cheap controls (rate limiting, replay protection) that limit abuse of correct code.',
    keyPoints: [
      '**SQL injection** happens when input becomes part of the SQL text. The defence is parameterized queries or prepared statements, which keep data out of the parse. Escaping and blacklists are fragile; identifiers and `ORDER BY` columns cannot be parameters and need an allowlist.',
      '**XSS** runs attacker script in a victim\'s browser. The primary defence is context-aware output encoding (HTML, attribute, JavaScript, URL differ); a `Content-Security-Policy` and `HttpOnly` cookies (hidden from scripts, still sent) are extra layers. Stored, reflected and DOM-based XSS differ in where the payload lives: saved on the server, echoed from the request, or in client-side code.',
      '**CSRF** tricks a logged-in browser into sending a state-changing request, because the browser attaches cookies automatically. Defences: anti-CSRF tokens (a synchronizer token, or a signed double-submit cookie for stateless services), `SameSite` cookies as defence in depth, and checking `Origin`. APIs authenticated by an explicit header, not a cookie, are not exposed in the same way.',
      '**CORS** is a browser policy that relaxes the same-origin policy for reading responses; it is not a server-side access control and does not stop requests being sent. A wildcard origin combined with credentials is not allowed, and reflecting any `Origin` back together with `Access-Control-Allow-Credentials: true` lets any site read authenticated responses, which is equivalent to disabling the protection.',
      '**SSRF** makes your server fetch an attacker-chosen URL, often to reach internal services or a cloud metadata endpoint. Defend with allowlists of destinations, checking the resolved IP address and connecting to that validated address, not following redirects automatically, blocking link-local and private ranges when no allowlist is possible, and least-privilege egress and credentials.',
      '**Broken access control** (missing object-level checks) and security misconfiguration are ranked first and second in the OWASP Top 10:2025. Verify authorization on the server for every request; do not rely on the UI hiding a button.',
      '**Rate limiting** slows brute force, credential stuffing and scraping. Key it on account, IP and token, not IP alone, and return `429`, optionally with `Retry-After`. A token bucket allows bursts; a sliding window is stricter.',
      '**Replay** reuses a captured valid request. Defences: nonces or request IDs checked and stored, a short validity window for timestamps, signatures over the body, and idempotency keys for operations that must apply once.',
    ],
    pitfalls: [
      'Building SQL by concatenation "just for the sort column", or trusting an ORM to be safe while passing raw string fragments into `@Query` or `text()`.',
      'Treating CORS as protection of the API. A non-browser client ignores it, and a permissive configuration only exposes data to other sites.',
      'Fetching a user-supplied URL for webhooks or previews with only a hostname check, which DNS rebinding and redirects bypass.',
      'Validating input on the client only. Anything the browser enforces, an attacker skips with a script.',
      'Rate limiting only by IP, which blocks shared offices and does nothing against a distributed attack.',
    ],
    interviewAngle:
      'Interviewers describe a feature, such as a search endpoint, a webhook URL or a profile page, and ask what can go wrong. A strong answer names the attack class, explains the mechanism in one or two sentences, and gives the structural defence rather than a filter. Senior answers layer controls (parameterization, encoding, CSP, least privilege, rate limits) and say which are primary and which are defence in depth.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims were read against primary documentation and RFCs. Trade-off judgement, pitfalls and interview angle were read for balance, not verified. Token bucket versus sliding window was not checked against a source.', fingerprint: 'ab003bdd22740fb4' },
  },
])
