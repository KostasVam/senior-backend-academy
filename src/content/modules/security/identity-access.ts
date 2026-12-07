import { code, defineQuestions } from '@/content/define'

export default defineQuestions('security', 'identity-access', [
  {
    id: 'security-identity-001',
    tags: ['oauth2', 'pkce', 'authorization-code-flow', 'openid-connect'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'The authorization code flow with PKCE, step by step',
    prompt:
      'A single-page application signs users in at an OpenID Connect provider with the OAuth 2.0 authorization code flow and PKCE (method `S256`), and then calls an API.\n\nPut the steps in order.',
    items: [
      {
        id: 'verifier',
        text: 'The client generates a random `code_verifier`, keeps it, and derives the `code_challenge` as the Base64URL-encoded SHA-256 hash of it.',
      },
      {
        id: 'authorize',
        text: 'The client redirects the browser to the authorization endpoint with `response_type=code`, `client_id`, `redirect_uri`, `scope`, a `state` value and the `code_challenge`.',
      },
      {
        id: 'login',
        text: 'The authorization server authenticates the user, obtains consent, and stores the `code_challenge` with the authorization code it creates.',
      },
      {
        id: 'callback',
        text: 'The browser is redirected to the registered `redirect_uri` with the authorization code and `state`, and the client checks that `state` is the value it sent.',
      },
      { id: 'token-request', text: 'The client sends the authorization code and the `code_verifier` directly to the token endpoint.' },
      {
        id: 'verify',
        text: 'The authorization server hashes the `code_verifier`, compares the result with the stored `code_challenge`, and issues the tokens.',
      },
      { id: 'api-call', text: 'The client calls the API with the access token in the `Authorization: Bearer` header.' },
    ],
    order: ['verifier', 'authorize', 'login', 'callback', 'token-request', 'verify', 'api-call'],
    explanation:
      'The flow has two channels. The **front channel** is the browser: redirects to the authorization endpoint and back. Everything in it is visible to the browser, its history, extensions and anything that can intercept a redirect. The **back channel** is the direct TLS call from the client to the token endpoint.\n\nThe design keeps tokens out of the front channel. Only a short-lived, single-use **authorization code** returns through the browser, and it is exchanged for tokens in the back channel.\n\nPKCE closes the remaining gap: what if someone else obtains the code? Before the flow starts, the client invents a secret (`code_verifier`) and sends only its hash (`code_challenge`) through the front channel. The authorization server remembers the hash with the code. At the token endpoint the client must present the verifier, which never travelled through the browser redirect. A stolen code is worthless without it, and the verifier cannot be computed from the hash.\n\n`state` ties the callback to the browser session that started the flow, which prevents an attacker from injecting a response into a victim\'s session.',
    productionImplications:
      'Do not implement this by hand; use a maintained OAuth or OpenID Connect library and check that it uses `S256`, validates `state`, and matches redirect URIs exactly. Public clients such as single-page and mobile applications cannot keep a client secret, so PKCE is what binds the code to the client instance. Current guidance also recommends PKCE for confidential clients. The implicit flow, which returned tokens in the URL fragment, should no longer be used. For browser applications, decide deliberately where tokens live: a backend-for-frontend that keeps tokens on the server and gives the browser only a session cookie removes them from the reach of injected scripts.',
    misconceptions: [
      {
        claim: 'PKCE is a replacement for the client secret and only matters for mobile apps.',
        correction:
          'PKCE does not authenticate the client. It binds the authorization code to the party that started the flow, and it is recommended for every client type, including confidential ones.',
      },
      {
        claim: 'The code verifier is sent in the authorization request.',
        correction: 'Only its hash, the code challenge, is sent there. The verifier is revealed for the first time in the token request over the back channel.',
      },
      {
        claim: 'The authorization code is a kind of access token.',
        correction: 'It is a one-time, short-lived reference that is only useful at the token endpoint, together with the verifier and, for confidential clients, client authentication.',
      },
    ],
    modelAnswer:
      'The client first creates a random code verifier and hashes it into a code challenge. It redirects the browser to the authorization endpoint with the client id, redirect URI, scope, a state value and the challenge. The authorization server authenticates the user, gets consent, and issues a code that it associates with the challenge. The browser comes back to the redirect URI with the code and the state, and the client checks the state. Then the client calls the token endpoint directly with the code and the verifier; the server hashes the verifier, compares it with the stored challenge, and only then issues tokens. Finally the client calls the API with the access token as a bearer token. The point of PKCE is that a code stolen from the front channel cannot be redeemed without the verifier, which never passed through it.',
    followUps: [
      {
        prompt: 'PKCE also defines the `plain` challenge method. Why is it weaker than `S256`?',
        difficulty: 'intermediate',
        keyPoints: [
          'With plain the challenge is the verifier itself',
          'Anyone who can observe the authorization request then has everything needed to redeem a stolen code',
          'With S256 only the hash is exposed, and the verifier cannot be derived from it',
          'plain exists for clients that cannot compute SHA-256; it should not be used otherwise',
        ],
      },
      {
        prompt: 'A confidential web application already authenticates to the token endpoint with a client secret. Which attack does PKCE still prevent?',
        difficulty: 'advanced',
        keyPoints: [
          'Authorization code injection: the attacker obtains a victim\'s code and inserts it into a callback in the attacker\'s own session with the legitimate client',
          'The client redeems the code with its own secret, so client authentication does not help',
          'The attacker\'s session would then be bound to the victim\'s tokens and data',
          'With PKCE the code is bound to the verifier of the session that started the flow, so the exchange fails',
        ],
      },
    ],
    prerequisites: ['HTTP redirects', 'Hash functions', 'Access tokens'],
    versions: [
      {
        tech: 'OAuth',
        range: '2.0 with RFC 7636',
        note: 'RFC 9700 requires PKCE for public clients and recommends it for confidential clients; the OAuth 2.1 draft requires it for the authorization code flow.',
      },
    ],
    references: [
      { title: 'RFC 7636: Proof Key for Code Exchange by OAuth Public Clients', url: 'https://www.rfc-editor.org/rfc/rfc7636', kind: 'spec' },
      { title: 'RFC 6749: The OAuth 2.0 Authorization Framework, section 4.1', url: 'https://www.rfc-editor.org/rfc/rfc6749', kind: 'spec' },
      { title: 'RFC 9700: Best Current Practice for OAuth 2.0 Security', url: 'https://www.rfc-editor.org/rfc/rfc9700', kind: 'spec' },
      { title: 'OpenID Connect Core 1.0', url: 'https://openid.net/specs/openid-connect-core-1_0.html', kind: 'spec' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'security-identity-002',
    tags: ['jwt', 'token-validation', 'algorithm-confusion', 'audience', 'resource-server'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Reviewing JWT validation in a resource server',
    prompt:
      '`orders-api` accepts access tokens from the company identity provider. The provider signs with RS256, and it also issues access tokens for a dozen other APIs and ID tokens for web clients, all with the same keys.\n\nThe exhibit shows how `orders-api` validates a token. `Jwt` is an in-house helper: `verify(token, key, alg)` checks the signature with the given algorithm, using the bytes of the key as the HMAC secret for `HS*` algorithms and as a public key for `RS*` and `ES*`.\n\nWhich changes are **necessary** to make the validation sound? Select all that apply.',
    exhibits: [
      {
        id: 'validation',
        kind: 'code',
        language: 'java',
        code: code`
          // Runs for every request to orders-api
          Claims authenticate(String bearerToken) {
              JwtHeader header = Jwt.parseHeader(bearerToken);        // not verified yet

              Key key = keyStore.lookup(header.getKeyId());           // public keys of the identity provider, by kid
              if (key == null) {
                  // unknown kid: probably a rotated key, fetch it from the URL in the "jku" header
                  key = jwksClient.fetch(header.getJwkSetUrl(), header.getKeyId());
              }

              Claims claims = Jwt.verify(bearerToken, key, header.getAlgorithm());

              if (claims.getExpiration().isBefore(clock.instant())) {
                  throw new UnauthorizedException("token expired");
              }
              return claims;                                          // sub and scope are used for authorization
          }
        `,
      },
    ],
    options: [
      {
        id: 'pin-alg',
        text: 'Verify with an algorithm fixed in configuration (RS256 only) and reject tokens whose header says anything else.',
        rationale:
          'Necessary. The header is attacker-controlled until the signature has been verified. If it selects the algorithm, an attacker can set `HS256` and compute an HMAC with the public key, which is not secret, as the key. The helper would accept it.',
      },
      {
        id: 'no-jku',
        text: 'Obtain keys only from the key set URL configured for the identity provider, never from a URL named in the token.',
        rationale:
          'Necessary. With the `jku` fallback an attacker signs a token with their own key, hosts the matching key set and points the header at it. Rotation is handled by refreshing the configured key set when an unknown `kid` appears.',
      },
      {
        id: 'audience',
        text: 'Reject tokens whose `aud` claim does not contain the identifier of `orders-api`.',
        rationale:
          'Necessary. A correctly signed token that was issued for another API, or an ID token issued for a web client, currently passes. Anyone who holds or receives such a token can replay it here.',
      },
      {
        id: 'introspect',
        text: 'Call the identity provider\'s introspection endpoint for every request, because a JWT cannot be trusted without asking its issuer.',
        rationale:
          'Not necessary. A signed JWT is designed to be validated locally. Introspection is a design choice for opaque tokens or immediate revocation, with a latency and availability cost.',
      },
      {
        id: 'decrypt',
        text: 'Decrypt the token payload with the identity provider\'s public key before reading the claims.',
        rationale:
          'A signed JWT (JWS) is not encrypted. Its payload is Base64URL-encoded JSON. The public key verifies the signature; it does not decrypt anything.',
      },
      {
        id: 'shared-secret',
        text: 'Have the identity provider sign with HS256 and a secret shared with all APIs, so that no public keys have to be distributed.',
        rationale:
          'This weakens the system. With a shared secret every API that can verify tokens can also create them, for any user and any audience.',
      },
    ],
    answer: ['pin-alg', 'no-jku', 'audience'],
    explanation:
      'A JWT is a claim made by whoever produced it. Validation must establish **who signed it** and **whether it is meant for this service** from information the service already trusts, never from the token itself.\n\n- **Algorithm from the header.** The classic algorithm confusion: the service expects RS256 and holds the RSA public key. The attacker changes the header to HS256 and signs with HMAC, using the public key bytes as the secret. A verifier that lets the header choose the algorithm computes the same HMAC and accepts. The same mistake makes `alg: none` dangerous. The verifier, not the token, decides which algorithms are acceptable.\n- **Key location from the header.** `jku`, `x5u` and an embedded `jwk` let the token say where its key is. Following them means trusting the attacker\'s key.\n- **No audience check.** The signature proves that the identity provider issued the token, not that it was issued for `orders-api`. A token for a low-privilege API, or an ID token, would be accepted.\n\nA complete checklist: a fixed algorithm allow-list; a key selected by `kid` from the configured key set of the expected issuer; signature; `iss`; `aud`; `exp` and `nbf` with a small clock tolerance; the token type where the issuer sets one; and only then authorization based on scopes and claims.',
    productionImplications:
      'Use the resource-server support of your framework instead of calling a JWT library directly, and then read what it validates by default: issuer and expiry are usually covered, while the audience often has to be configured explicitly. Test the negative cases in CI: a token with a wrong audience, a wrong issuer, `alg` set to `none` or `HS256`, an expired token. For key rotation, cache the configured key set and refresh it when an unknown `kid` appears, with a rate limit so that random `kid` values cannot be used to flood the identity provider. Do not put confidential data in claims: the payload is readable by anyone who holds the token.',
    misconceptions: [
      {
        claim: 'A valid signature means that the token may be used at this service.',
        correction: 'It shows who issued the token. Whether it was issued for this service is what the audience claim says, and it must be checked separately.',
      },
      {
        claim: 'A public key can be published, so nothing about it can be abused.',
        correction:
          'Publishing it is fine. The problem arises when a verifier can be made to use it as an HMAC secret, because then a public value is the signing key.',
      },
      {
        claim: 'The payload of a JWT is encrypted.',
        correction: 'In the common signed form it is only encoded. Encryption is a separate format (JWE) that most access tokens do not use.',
      },
    ],
    modelAnswer:
      'Three things are wrong, and they share one cause: the code trusts the token before it has verified it. First, the algorithm is taken from the header, which enables algorithm confusion: an attacker switches to HS256 and uses our public RSA key as the HMAC secret. I would fix the algorithm to RS256 in configuration. Second, the fallback fetches keys from a URL in the header, so an attacker can bring their own key; keys must come only from the configured key set of the provider, refreshed when a new key id appears. Third, there is no audience check, so a token for any other API, or an ID token, is accepted here. I would also validate the issuer and not-before explicitly. Introspection on every call is not required for signed tokens, and a shared HMAC secret would make things worse, because every API could then mint tokens.',
    followUps: [
      {
        prompt: 'How does the service handle signing key rotation safely, without trusting anything in the token header?',
        difficulty: 'advanced',
        keyPoints: [
          'The key set URL comes from configuration or from the discovery document of the configured issuer',
          'Cache the key set; on an unknown kid, refresh from that same URL, with a rate limit',
          'The identity provider publishes a new key before it starts signing with it and keeps the old one until its tokens have expired',
          'The kid from the header is used only as a lookup key into the trusted set',
        ],
      },
      {
        prompt: 'Service A receives a user\'s access token and must call service B on the user\'s behalf. Should it forward the token?',
        difficulty: 'expert',
        keyPoints: [
          'With proper audience restriction the token is not valid at B, and it should not be made valid by issuing broad audiences',
          'Token exchange (RFC 8693): A obtains a new token for audience B, with reduced scope and both identities recorded',
          'Alternative: A authenticates as itself to B and passes the user context as data, if B trusts A to that extent',
          'Forwarding tokens widely means every service on the path can replay them; sender-constrained tokens (mutual TLS or DPoP) limit that',
        ],
      },
    ],
    prerequisites: ['JWT structure', 'Symmetric versus asymmetric signatures', 'OAuth 2.0 roles'],
    versions: [],
    references: [
      { title: 'RFC 8725: JSON Web Token Best Current Practices', url: 'https://www.rfc-editor.org/rfc/rfc8725', kind: 'spec' },
      { title: 'RFC 7519: JSON Web Token (JWT), section 7.2 Validating a JWT', url: 'https://www.rfc-editor.org/rfc/rfc7519', kind: 'spec' },
      { title: 'RFC 9068: JWT Profile for OAuth 2.0 Access Tokens', url: 'https://www.rfc-editor.org/rfc/rfc9068', kind: 'spec' },
      { title: 'OWASP JSON Web Token for Java Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html', kind: 'official' },
    ],
    hints: ['Which inputs to `verify` come from the token itself?', 'The provider issues tokens for many recipients with the same keys. What tells them apart?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'security-identity-003',
    tags: ['jwt', 'token-revocation', 'refresh-tokens', 'sessions', 'introspection'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Stopping access within a minute when tokens are self-contained',
    prompt:
      'Your platform authenticates users at an identity provider that issues JWT access tokens valid for 60 minutes. Thirty services validate these tokens locally. After an account-takeover incident, the security team sets a requirement: when a user is disabled or signs out everywhere, access must stop on every service within 60 seconds.\n\nWhy is this hard with self-contained JWTs? Which designs would you consider, and which one do you recommend?',
    rubric: [
      { id: 'why-hard', text: 'Explains that local validation asks nobody after issuance, so a token stays valid until it expires and there is nothing to delete', weight: 3, level: 'must' },
      { id: 'short-lived', text: 'Proposes short-lived access tokens with refresh tokens checked at the identity provider, and states that revocation delay then equals the access token lifetime', weight: 3, level: 'must' },
      { id: 'state-trade-off', text: 'Acknowledges that anything faster brings back server-side state or a lookup, and weighs latency and availability against it', weight: 2, level: 'must' },
      { id: 'recommend', text: 'Recommends a design that meets 60 seconds and justifies it against the alternatives', weight: 2, level: 'must' },
      { id: 'denylist', text: 'Describes a denylist of token ids or a per-user "not valid before" timestamp, kept only until the affected tokens expire, and where it is checked', weight: 2, level: 'senior' },
      { id: 'introspection', text: 'Considers opaque tokens with introspection, or exchanging them for short-lived JWTs at the gateway, as an alternative', weight: 2, level: 'senior' },
      { id: 'refresh-rotation', text: 'Covers revocation of refresh tokens: rotation, reuse detection, revoking the whole token family', weight: 2, level: 'senior' },
      { id: 'failure-mode', text: 'Decides what services do when revocation data is unavailable: fail open or closed by risk, with bounded staleness', weight: 2, level: 'staff' },
      { id: 'propagation', text: 'Addresses propagation and the long tail: pushing revocation events, long-lived connections, cached authorization decisions, asynchronous work started earlier', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Considers the user signed out once the client has deleted its token',
      'Proposes rotating the signing key to revoke one user, which invalidates every token',
      'Adds a database lookup per request in all thirty services without discussing latency or availability',
      'Confuses revoking the refresh token with stopping an access token that is already issued',
      'Keeps the 60-minute lifetime and offers no mechanism that reaches the services',
    ],
    explanation:
      '**Why it is hard.** A self-contained token is validated with a public key and a clock. That is its advantage: no call to the issuer, no shared session store. It is also the problem: once issued, no component is consulted again, so nothing can withdraw the token. It remains valid until `exp`, here up to 60 minutes.\n\n**Design 1: shorten the lifetime.** With access tokens of a few minutes and a refresh token that is checked at the identity provider on every renewal, revocation happens at the next refresh. The delay equals the access token lifetime. Sixty seconds would mean every active client refreshing every minute, which is a lot of load and still only just meets the target.\n\n**Design 2: denylist.** Keep the token self-contained but add a small piece of revocation state: revoked token ids (`jti`), or better one entry per user saying "tokens issued before T are invalid". Entries live only until the affected tokens would expire, so the list stays small. It is checked at the gateway or in each service, from a fast store or, better, from memory, kept current by revocation events.\n\n**Design 3: opaque tokens and introspection.** The token is a reference; each use is checked at the issuer. Revocation is immediate, at the price of a network call and a hard dependency per request, usually softened by caching for some seconds. A common variant exchanges the opaque token for a very short-lived JWT at the gateway.\n\n**A reasonable recommendation.** Reduce the lifetime to about five minutes, publish revocation events, and enforce a per-user cut-off at the gateway and in the sensitive services from an in-memory copy. This meets 60 seconds without a per-request network call, and if event delivery fails the exposure is still limited by the five-minute lifetime. Refresh tokens are rotated with reuse detection and are revoked together with the session.',
    productionImplications:
      'Every revocation mechanism is a distributed cache-invalidation problem with a security deadline. Decide explicitly what happens when the revocation feed or store is unavailable: failing closed turns its outage into a platform outage, failing open reopens the window, and the right answer differs for a balance read and a payment. Measure the real propagation delay end to end and alert on it. Remember the paths that never present the token again: open WebSocket or streaming connections, sessions cached in a backend-for-frontend, asynchronous jobs that were started with the user\'s authority. Sign-out and disabling a user must be tested as features, with an automated check that an old token is rejected within the target time.',
    misconceptions: [
      {
        claim: 'Logging out invalidates the JWT.',
        correction: 'Deleting the token on the client does not affect copies of it. Unless validators consult some revocation state, the token is accepted until it expires.',
      },
      {
        claim: 'JWTs are stateless, so adding a denylist defeats their purpose.',
        correction:
          'The denylist is far smaller than a session store: it holds only revoked entries, and only until they expire. It is a deliberate trade of a little state for bounded revocation time.',
      },
      {
        claim: 'Revoking the refresh token stops the user at once.',
        correction: 'It prevents new access tokens. The current access token keeps working until it expires.',
      },
    ],
    modelAnswer:
      'It is hard because local validation is the whole point of a self-contained token: the services check a signature and an expiry and never ask anyone. So after issuance nothing can withdraw it, and with 60 minutes of validity a disabled user keeps access for up to an hour.\n\nI see three designs. The first is shorter access tokens with refresh tokens validated at the identity provider; revocation then takes effect at the next refresh, so the delay is the token lifetime. To reach 60 seconds that way I would need one-minute tokens, which is heavy on the identity provider and leaves no margin. The second is a denylist: keep the JWTs, but have validators check a small revocation state, ideally one "not valid before" timestamp per affected user, kept only for one token lifetime. The third is opaque tokens with introspection, which gives immediate revocation but puts a network call and a hard dependency on every request.\n\nI would recommend a combination: bring the lifetime down to about five minutes, publish a revocation event when a user is disabled or signs out everywhere, and have the gateway and the sensitive services keep the cut-off timestamps in memory and reject older tokens. That meets 60 seconds without a lookup per request, and if events are delayed the damage is capped at five minutes. Refresh tokens are rotated and revoked with the session. I would also define the failure mode, fail closed for money movement and bounded staleness for reads, and close long-lived connections on revocation.',
    followUps: [
      {
        prompt: 'How large does the denylist become, and how do you keep it small and fast?',
        difficulty: 'advanced',
        keyPoints: [
          'It only needs entries for tokens that are revoked and not yet expired, so it is bounded by revocations per token lifetime',
          'Give every entry a time to live equal to the remaining token lifetime',
          'A per-user cut-off timestamp replaces many token ids with one entry and also covers tokens the server never saw',
          'Hold it in memory in the validators, fed by events, with a shared store for start-up and catch-up',
        ],
        modelAnswer:
          'It stays small because an entry is only needed while a matching token could still be accepted. With five-minute tokens, I need the revocations of the last five minutes and nothing older, so every entry gets a time to live equal to the maximum remaining lifetime. I would store one cut-off timestamp per affected user instead of individual token ids: one entry then covers all of that user\'s tokens, including ones I cannot enumerate. Validators keep the set in memory and compare the issued-at claim with the cut-off, so the check is a hash lookup. A shared store such as Redis holds the same data so that a starting instance can load the current state before it accepts traffic.',
      },
      {
        prompt: 'The revocation feed is unavailable for two minutes. What should the services do?',
        difficulty: 'expert',
        keyPoints: [
          'Decide per operation: fail closed for high-risk actions, continue with the last known state for low-risk reads',
          'A push model degrades to stale, not blind: services still hold the last state they received',
          'The short token lifetime bounds the exposure regardless of the feed',
          'Detect staleness with heartbeats or sequence numbers, alert, and reconcile from the store after recovery',
        ],
        modelAnswer:
          'This has to be decided in advance and per risk class, not during the incident. For high-risk operations such as payments or changes to credentials I would fail closed, or require a fresh check at the identity provider, once the feed has been silent beyond a threshold. For ordinary reads I would continue with the last known revocation state, because turning a two-minute feed outage into a platform outage is usually the worse result. The design helps here: with pushed events the services are stale, not blind, and the five-minute token lifetime caps what a revoked user can still do. To know that I am stale I need heartbeats or sequence numbers on the feed, an alert, and a catch-up from the shared store when it returns.',
      },
      {
        prompt: 'A refresh token is copied from a user\'s device. How does rotation with reuse detection limit the damage, and where does it fall short?',
        difficulty: 'expert',
        keyPoints: [
          'Each refresh returns a new refresh token and invalidates the previous one',
          'When an already used token is presented, the server cannot tell who is legitimate, so it revokes the whole family and forces a new sign-in',
          'Detection depends on both parties using the token; if the legitimate client never refreshes again, the thief continues until an absolute lifetime ends',
          'Retries after network failures can look like reuse, so implementations allow a short grace period',
          'Sender-constrained refresh tokens (mutual TLS or DPoP) are stronger because a copied token is useless without the key',
        ],
        modelAnswer:
          'With rotation every use of a refresh token returns a new one and retires the old one, so the tokens of one sign-in form a chain. If the thief and the real client both use their copy, one of them presents a token that was already used. The server cannot know which of them is the thief, so it revokes the entire chain and the user has to sign in again; the stolen token is dead. The limits: detection only happens when both sides refresh. If the user has stopped using the device, the thief can keep rotating until an absolute or idle lifetime ends, so those lifetimes are needed as well. Legitimate retries after a lost response can look like reuse, which is why a short grace period is common. A stronger measure is to bind the refresh token to a key held by the client, with mutual TLS or DPoP, so that a copy is unusable by itself.',
      },
    ],
    prerequisites: ['JWT validation', 'Access and refresh tokens', 'Cache invalidation'],
    versions: [],
    references: [
      { title: 'RFC 7009: OAuth 2.0 Token Revocation', url: 'https://www.rfc-editor.org/rfc/rfc7009', kind: 'spec' },
      { title: 'RFC 7662: OAuth 2.0 Token Introspection', url: 'https://www.rfc-editor.org/rfc/rfc7662', kind: 'spec' },
      { title: 'RFC 9700: Best Current Practice for OAuth 2.0 Security (refresh token protection)', url: 'https://www.rfc-editor.org/rfc/rfc9700', kind: 'spec' },
      { title: 'OWASP Session Management Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'security-identity-004',
    tags: ['authentication', 'authorization', 'http-status-codes', 'bearer-tokens'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Status code for a valid token without permission',
    prompt:
      'A REST API is protected with OAuth 2.0 bearer tokens. It receives a request carrying a valid, unexpired access token for user `u-1001`. The token is accepted, but the API\'s authorization policy does not allow this user to read the requested report.\n\nStatement: **The correct response is `401 Unauthorized`, because the user is not authorized to read the report.**',
    answer: false,
    explanation:
      'The statement is false. Despite its name, `401 Unauthorized` is about **authentication**. RFC 9110 defines it as "the request has not been applied because it lacks valid authentication credentials for the target resource", and a 401 response must carry a `WWW-Authenticate` header telling the client how to authenticate.\n\nHere authentication succeeded: the server knows the caller is `u-1001`. What failed is **authorization**, and for that RFC 9110 defines `403 Forbidden`: the server understood the request but refuses to fulfil it, and if credentials were supplied, it considers them insufficient. RFC 6750 makes the same split for bearer tokens: an expired, revoked or malformed token is `invalid_token` with 401, while a valid token that lacks the necessary scope is `insufficient_scope` with 403.\n\nThe distinction matters to clients. A 401 tells them to obtain or refresh a token and retry. A 403 tells them that retrying with the same identity will not help. A server that does not want to reveal that a resource exists may instead answer `404 Not Found`, which RFC 9110 explicitly allows.',
    productionImplications:
      'Mixing the two codes causes concrete bugs. A client library that refreshes tokens on 401 will loop through refreshes when the server answers 401 for a permission problem, and monitoring cannot tell expired sessions from access-control denials. Keep authentication failures and authorization denials as separate outcomes in code, logs and metrics: a rise in 401s points at token issuance or clock problems, a rise in 403s at policy changes or someone probing for data they may not see. For resources owned by other tenants or users, decide deliberately between 403 and 404, and use the same answer for "does not exist" and "exists but not yours" so that ids cannot be enumerated.',
    misconceptions: [
      {
        claim: '401 is for "not authorized" and 403 is for "forbidden", which are two words for the same thing.',
        correction:
          '401 means the request lacks valid authentication. 403 means the server knows who is asking, or does not need to know, and refuses anyway.',
      },
      {
        claim: 'A 403 response must be accompanied by a `WWW-Authenticate` challenge.',
        correction:
          'The challenge belongs to 401, where the client is expected to authenticate. RFC 6750 only adds an `insufficient_scope` error to a challenge when the problem is token scope.',
      },
    ],
    modelAnswer:
      'It should be 403, not 401. The naming is historical: 401 really means "unauthenticated". The token was valid, so the server knows the caller is u-1001; the policy then said no, which is an authorization failure, and that is 403 Forbidden. 401 is for a missing, expired or invalid token, comes with a WWW-Authenticate challenge, and tells the client to get a new token and retry. Getting this right matters because clients refresh tokens on 401, so answering 401 for a permission problem sends them into a refresh loop. If revealing that the report exists is itself a leak, 404 is an acceptable alternative.',
    followUps: [
      {
        prompt: 'For a multi-tenant API, should a request for another tenant\'s invoice return 403 or 404?',
        difficulty: 'intermediate',
        keyPoints: [
          'A 403 confirms that the id exists, which lets an attacker enumerate valid ids',
          'RFC 9110 allows 404 for a resource the server does not want to reveal',
          'Whichever is chosen, "does not exist" and "not yours" must be indistinguishable, including in timing and error body',
          'Log the denial internally with the real reason so that probing is visible',
        ],
      },
    ],
    prerequisites: ['HTTP status codes', 'Bearer tokens'],
    versions: [],
    references: [
      { title: 'RFC 9110: HTTP Semantics, section 15.5.2 (401 Unauthorized)', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.2', kind: 'spec' },
      { title: 'RFC 9110: HTTP Semantics, section 15.5.4 (403 Forbidden)', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.4', kind: 'spec' },
      { title: 'RFC 6750: OAuth 2.0 Bearer Token Usage, section 3.1 (error codes)', url: 'https://www.rfc-editor.org/rfc/rfc6750.html#section-3.1', kind: 'spec' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'security-identity-005',
    tags: ['broken-object-level-authorization', 'idor', 'spring-security', 'multi-tenancy'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'An invoice endpoint reviewed after a data exposure report',
    prompt:
      'A customer reports that, by editing the id in a URL, they could open another customer\'s invoice. Invoice ids are random UUIDs. Access tokens are validated by Spring Security as a resource server, and the token subject is the customer id.\n\nSelect the **one line** where the missing check belongs, that is, the line whose change fixes the defect.',
    snippet: {
      language: 'java',
      code: code`
        @RestController
        @RequestMapping("/api/invoices")
        public class InvoiceController {

            private final InvoiceRepository invoices;

            public InvoiceController(InvoiceRepository invoices) {
                this.invoices = invoices;
            }

            @GetMapping("/{invoiceId}")
            @PreAuthorize("hasRole('CUSTOMER')")
            public InvoiceDto get(@PathVariable UUID invoiceId,
                                  @AuthenticationPrincipal Jwt jwt) {
                String customerId = jwt.getSubject();
                Invoice invoice = invoices.findById(invoiceId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
                return InvoiceDto.from(invoice);
            }
        }
      `,
    },
    answer: [16],
    lineNotes: {
      '12': 'This is a function-level check: it decides whether the caller may use the endpoint at all. Every customer has the role, so it cannot decide whether this customer may see this particular invoice.',
      '13': 'Random UUIDs make guessing harder, but ids leak through e-mails, browser history, logs, referrer headers and support tickets. Unguessable ids are not an authorization control.',
      '15': 'The customer id comes from the validated token, which is the right source. The problem is that it is never used.',
      '17': 'Answering 404 is good practice here, because it does not reveal whether an invoice with that id exists. It only needs the lookup on line 16 to be scoped to the customer.',
    },
    explanation:
      'This is **broken object level authorization** (BOLA), also called an insecure direct object reference. The request is authenticated, and the role check confirms that the caller is a customer. But the lookup on line 16 fetches the invoice by id alone, so any customer who knows or obtains an id can read that invoice. `customerId` is computed on line 15 and then ignored.\n\nThe fix is to make ownership part of the query: `invoices.findByIdAndCustomerId(invoiceId, customerId)`, returning 404 when nothing matches. Scoping the query is better than loading the invoice and comparing afterwards, because it cannot be forgotten in a later branch and it gives the same answer for "does not exist" and "belongs to someone else".\n\nRole checks (`@PreAuthorize("hasRole(...)")`, URL rules) answer "may this kind of user call this operation?". Object-level checks answer "may this user act on this record?". The second question has to be asked for every record that a request names, and it depends on data, so a framework cannot add it automatically.',
    productionImplications:
      'BOLA has been first in the OWASP API Security Top 10 since its first edition because every endpoint that takes an id needs the check and one omission is enough. Make the safe path the default: repository methods that always take the owner or tenant, a request-scoped tenant context applied by a query filter, or PostgreSQL row-level security as a second layer. Write negative tests that call each endpoint with a valid token for user B and an id owned by user A and expect 404. Alert on users who receive many 404s for ids that exist, which is what enumeration looks like.',
    misconceptions: [
      {
        claim: 'Random UUIDs as ids prevent users from accessing each other\'s data.',
        correction:
          'They prevent guessing, not access. Ids are shared, logged and leaked; authorization must hold even when an attacker knows the id.',
      },
      {
        claim: 'A role check on the endpoint is the authorization check.',
        correction:
          'It is the function-level check. Object-level authorization asks whether this caller may access this specific record and has to be done with the record\'s data.',
      },
    ],
    modelAnswer:
      'The bug is the lookup by id alone. The endpoint checks that the caller has the customer role, which every customer has, and then fetches whatever invoice id was in the URL. The customer id from the token is read and never used. I would scope the query, findByIdAndCustomerId, and keep returning 404 when nothing matches, so another customer\'s invoice looks exactly like a missing one. UUIDs do not save us: ids leak through e-mails and logs, so they are not access control. To prevent the next one, I would make repository methods take the owner by default, consider row-level security, and add a cross-user test for every endpoint that takes an id.',
    followUps: [
      {
        prompt: 'How would you make object-level authorization hard to forget across 200 endpoints?',
        difficulty: 'intermediate',
        keyPoints: [
          'Data access APIs that require the tenant or owner, so an unscoped query does not compile or does not exist',
          'A tenant context set once per request and applied by a query filter, such as a Hibernate filter',
          'Row-level security in the database as defence in depth',
          'Automated tests or a scanner that call every id-taking endpoint as a different user',
        ],
      },
      {
        prompt: 'A support agent must be able to read any customer\'s invoice. How do you add that without weakening the customer path?',
        difficulty: 'advanced',
        keyPoints: [
          'A separate operation or policy for the support role, not a bypass flag on the customer query',
          'Bound the access: scoped to open tickets, time-limited, or requiring a reason',
          'Audit every support read with the agent\'s identity and the reason',
          'Keep the customer endpoint\'s query scoped exactly as before',
        ],
      },
    ],
    prerequisites: ['Spring Security resource server', 'Authentication versus authorization'],
    versions: [{ tech: 'Spring Security', range: '6.x and 7.x', note: 'Method security with `@PreAuthorize` requires `@EnableMethodSecurity`.' }],
    references: [
      { title: 'OWASP API Security Top 10 2023, API1: Broken Object Level Authorization', url: 'https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/', kind: 'official' },
      { title: 'OWASP Authorization Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', kind: 'official' },
    ],
    hints: ['Which value identifies the caller, and where is it used?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-identity-006',
    tags: ['rbac', 'abac', 'rebac', 'oauth2-scopes', 'authorization-models'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'matching',
    title: 'Fitting authorization models to four requirements',
    prompt:
      'Match each access requirement with the authorization model that expresses it **most naturally**. Each model is used at most once, and two models are not used.',
    left: [
      {
        id: 'job-function',
        text: 'Support agents may view any customer\'s orders; only supervisors may issue refunds. Permissions follow job function and change rarely.',
      },
      {
        id: 'loan-limits',
        text: 'A loan officer may approve an application only if it is in her region, the amount is below her personal approval limit, and the request is made during business hours.',
      },
      {
        id: 'folder-sharing',
        text: 'In a document editor, a user may edit a document if edit access was granted on it, or on any folder that contains it, either to the user directly or to a group the user belongs to.',
      },
      {
        id: 'third-party-app',
        text: 'A reporting application built by another company, acting for a user who consented, may read that user\'s transactions but not create payments.',
      },
    ],
    right: [
      { id: 'rbac', text: 'Role-based access control: users are assigned roles, each role grants a fixed set of permissions' },
      { id: 'abac', text: 'Attribute-based access control: a policy evaluated over attributes of the user, the resource and the request context' },
      { id: 'rebac', text: 'Relationship-based access control: permissions derived from a graph of relations between users, groups and objects' },
      { id: 'scopes', text: 'OAuth 2.0 scopes granted at consent, checked in addition to the user\'s own permissions' },
      { id: 'api-key', text: 'A static API key per partner, checked at the gateway' },
      { id: 'segmentation', text: 'Network segmentation that limits which hosts can reach the service' },
    ],
    pairs: {
      'job-function': 'rbac',
      'loan-limits': 'abac',
      'folder-sharing': 'rebac',
      'third-party-app': 'scopes',
    },
    explanation:
      'Each model is good at a different shape of rule.\n\n- **RBAC** fits permissions that follow job function: a small, stable set of roles, each a bundle of permissions. It becomes unwieldy when rules depend on data, because every combination turns into another role ("role explosion").\n- **ABAC** fits rules that compare attributes: the officer\'s region with the application\'s region, her limit with the amount, the current time with business hours. Expressed as roles, this would need a role per region and limit band, and the time condition could not be expressed at all.\n- **ReBAC** fits rules that follow relationships, especially transitive ones: user is member of group, group has editor on folder, folder contains document. Google\'s Zanzibar paper popularised this model, and open-source systems such as OpenFGA and SpiceDB implement it. Answering "can this user edit this document?" means traversing that graph.\n- **Scopes** express **delegation**: what the user has allowed a client application to do on their behalf. The effective permission is the intersection of the scope and the user\'s own permissions, so a `transactions:read` scope never lets the app read more than the user could.\n\nA per-partner API key identifies the partner, not the consenting user, and network segmentation decides reachability, not permissions on data; neither expresses any of the four rules.',
    productionImplications:
      'Real systems combine models: roles for coarse function, attributes or relationships for data-dependent rules, scopes for third-party clients. Decide where policy lives. Rules scattered through service code are hard to audit; a policy engine (for example OPA with Rego, or Cedar) or a relationship service centralises them but becomes a dependency on the request path, with latency, caching and availability to manage. Whatever the model, record which rule allowed or denied a request, because auditors and incident responders will ask.',
    misconceptions: [
      {
        claim: 'ABAC replaces RBAC.',
        correction:
          'A role is just one attribute of the user. Most systems keep roles for coarse permissions and add attribute or relationship rules where data matters.',
      },
      {
        claim: 'An OAuth scope grants the client application the permissions it names.',
        correction:
          'A scope limits what the client may do on the user\'s behalf. It is checked together with the user\'s own permissions and never extends them.',
      },
    ],
    modelAnswer:
      'Job-function permissions that rarely change are classic RBAC. The loan rule compares the officer\'s region and limit with the application and checks the time of day, which is attribute-based; with roles I would need a role per region and limit, and still could not express the time. Folder inheritance through groups is a relationship graph, so ReBAC, the Zanzibar-style model. And the third-party reporting app is delegation: OAuth scopes granted at consent, intersected with what the user may do anyway. The API key and network segmentation do not express any of these rules.',
    followUps: [
      {
        prompt: 'With ReBAC, how do you answer "list all documents this user can edit" efficiently, and what consistency problem arises?',
        difficulty: 'advanced',
        keyPoints: [
          'Checking one object is a graph traversal; listing requires reverse expansion or a precomputed index',
          'Deep group nesting and large folders make naive traversal slow, so systems cache or denormalise',
          'After access is revoked, a stale cache or replica can still allow it: the "new enemy" problem from the Zanzibar paper',
          'Zanzibar addresses it with consistency tokens (zookies) that require evaluation at least as fresh as a given write',
        ],
      },
    ],
    prerequisites: ['Authentication versus authorization', 'OAuth 2.0 basics'],
    versions: [],
    references: [
      { title: 'NIST SP 800-162: Guide to Attribute Based Access Control (ABAC) Definition and Considerations', url: 'https://csrc.nist.gov/pubs/sp/800/162/upd2/final', kind: 'official' },
      { title: 'Zanzibar: Google\'s Consistent, Global Authorization System (USENIX ATC 2019)', url: 'https://www.usenix.org/conference/atc19/presentation/pang', kind: 'paper' },
      { title: 'RFC 6749: The OAuth 2.0 Authorization Framework, section 3.3 (access token scope)', url: 'https://www.rfc-editor.org/rfc/rfc6749#section-3.3', kind: 'spec' },
    ],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-identity-007',
    tags: ['mtls', 'service-mesh', 'zero-trust', 'service-to-service-auth', 'confused-deputy'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Dropping user token checks behind a mutual TLS mesh',
    prompt:
      'A platform team has enabled a service mesh with strict mutual TLS between all workloads in a Kubernetes cluster. Each workload\'s certificate carries an identity derived from its service account.\n\nThe `ledger` service exposes `POST /accounts/{id}/withdrawals`. Its only intended caller is `payments-api`, which authenticates end users with OAuth access tokens and forwards the token. A developer proposes that `ledger` stop validating the user\'s token: "mTLS already authenticates every caller, and only workloads in the mesh can reach us."\n\nWhich assessment is correct?',
    options: [
      {
        id: 'workload-not-user',
        text: 'Unsafe. mTLS proves which workload is calling, not which user the request is for. `ledger` still needs a verifiable user token and a workload policy.',
        rationale:
          'Correct. The user-level decision, including whether that user may use the account, must come from a verifiable token, and a policy must say which workloads may call `ledger`. Mutual TLS answers "which service is on the other end?". It says nothing about the end user, so without the token check `ledger` would honour any account id sent by any workload that can reach it.',
      },
      {
        id: 'redundant',
        text: 'Sound. Under strict mTLS every request comes from a trusted internal service, so validating the user again in `ledger` would only duplicate work that `payments-api` has already done.',
        rationale:
          'This is perimeter thinking moved inside the cluster. Any workload in the mesh can call `ledger` unless an authorization policy says otherwise, and a bug or compromise in `payments-api` would let it withdraw from any account.',
      },
      {
        id: 'encryption-only',
        text: 'Unsafe, because mTLS only encrypts the traffic: it does not authenticate the client, so `ledger` cannot know which workload sent the request or whether it is trusted.',
        rationale:
          'Wrong about mTLS. In mutual TLS the client presents a certificate that the server verifies, so the calling workload is authenticated. The flaw in the proposal lies elsewhere.',
      },
      {
        id: 'header-user',
        text: 'Sound, provided `payments-api` sends the user id in a request header, which `ledger` can trust because the connection is mutually authenticated and encrypted.',
        rationale:
          'mTLS authenticates the sender of the header, not the truth of its value. Any workload able to reach `ledger` can set any user id, and nothing proves that the user approved the withdrawal.',
      },
      {
        id: 'short-certs',
        text: 'Unsafe only because a mesh certificate could be stolen; with certificates rotated every hour, dropping the user check becomes acceptable.',
        rationale:
          'Short-lived certificates reduce the value of a stolen key, but the problem remains with legitimate certificates: workload identity does not carry user identity or user permissions.',
      },
    ],
    answer: 'workload-not-user',
    explanation:
      'Zero trust means that each request is authenticated and authorized on its own merits, not by where it comes from. Two separate questions have to be answered at `ledger`:\n\n1. **Which workload is calling, and may it call this endpoint?** mTLS answers the first part: the client certificate identifies `payments-api`. The second part needs an authorization policy in the mesh or the service that allows only `payments-api` to call withdrawals. Without it, every workload in the cluster, including a compromised logging sidecar or a batch job, can call the endpoint.\n2. **For which user is this request, and may that user withdraw from this account?** Only a credential issued to the user can answer that: the forwarded access token validated by `ledger` (issuer, audience, expiry, signature), or a token obtained by token exchange (RFC 8693) that keeps the user as subject and names `payments-api` as the actor.\n\nIf `ledger` trusts whatever `payments-api` sends, it becomes a **confused deputy**: it acts with its own authority on instructions from a caller who may have been tricked or compromised. Checking the user at the service that owns the data limits the damage of any single compromised service.',
    productionImplications:
      'Turning on strict mTLS is valuable: it encrypts traffic and gives every workload a verifiable identity. Follow it with authorization policies that list allowed callers per service, and keep user-level authorization in the services that own the data. Forwarding the user\'s access token everywhere has its own risk, because a token accepted by many services can be replayed against all of them; prefer audience-restricted tokens or token exchange per hop. Monitor denied calls between services, which reveal both misconfiguration and lateral movement.',
    misconceptions: [
      {
        claim: 'Traffic inside the cluster or mesh can be trusted.',
        correction:
          'Network position is not identity or permission. Zero trust assumes that any internal component may be compromised and checks each request.',
      },
      {
        claim: 'Mutual TLS is only about encryption.',
        correction:
          'It also authenticates both ends with certificates. What it cannot do is say which end user a request is for.',
      },
    ],
    modelAnswer:
      'I would push back. mTLS gives us workload identity: ledger can know the caller is payments-api. It tells us nothing about the user, so if ledger stops checking the token, it will withdraw from whatever account id arrives, from any workload that can reach it. That makes ledger a confused deputy, and one bug or compromise in payments-api becomes access to every account. So I want both layers: a mesh authorization policy that only lets payments-api call withdrawals, and user-level authorization in ledger from the forwarded token, ideally an audience-restricted one from token exchange. A plain user-id header does not help, because mTLS authenticates who sent it, not whether it is true.',
    followUps: [
      {
        prompt: 'Forwarding the same user access token through five services worries the security team. What are the risks, and what is the alternative?',
        difficulty: 'advanced',
        keyPoints: [
          'A token valid for all five services lets any one of them, or anyone who steals it there, replay it against the others',
          'A broad audience defeats the audience check that limits where a token is accepted',
          'OAuth 2.0 Token Exchange (RFC 8693): each hop obtains a token for the next audience, with the user as subject and the calling service as actor',
          'Narrow scopes per downstream token, and short lifetimes',
        ],
      },
      {
        prompt: 'How does a workload obtain its mesh identity, and what stops one workload from impersonating another?',
        difficulty: 'expert',
        keyPoints: [
          'The mesh control plane issues short-lived certificates after attesting the workload, for example via its service account token',
          'The identity is encoded in the certificate, for example a SPIFFE ID derived from namespace and service account',
          'Impersonation requires the private key or the ability to run as that service account, so namespace and RBAC controls on service accounts are part of the trust model',
          'Anyone who can create pods with a given service account effectively holds its identity',
        ],
      },
    ],
    prerequisites: ['TLS client certificates', 'OAuth 2.0 access tokens', 'Kubernetes service accounts'],
    versions: [],
    references: [
      { title: 'NIST SP 800-207: Zero Trust Architecture', url: 'https://csrc.nist.gov/pubs/sp/800/207/final', kind: 'official' },
      { title: 'RFC 8693: OAuth 2.0 Token Exchange', url: 'https://www.rfc-editor.org/rfc/rfc8693', kind: 'spec' },
      { title: 'SPIFFE concepts', url: 'https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-identity-008',
    tags: ['sessions', 'session-fixation', 'cookies', 'login'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'A session cookie that survives login unchanged',
    prompt:
      'A server-rendered web shop issues a `SESSIONID` cookie on the first visit, before login, so that anonymous users can keep a basket. At login, the application verifies the password and stores the user id in the **existing** server-side session. The cookie is `Secure`, `HttpOnly` and `SameSite=Lax`, and the identifier is 128 random bits.\n\nWhich weakness does this login flow have, and what fixes it?',
    options: [
      {
        id: 'fixation',
        text: 'Session fixation. Issue a new session identifier at login, copying the basket into the new session.',
        rationale:
          'Correct. Issue a fresh identifier at every privilege change as well. An identifier that existed before authentication, and that someone else may know or have planted, becomes an authenticated session. A fresh identifier at login makes any earlier one worthless.',
      },
      {
        id: 'login-csrf',
        text: 'Cross-site request forgery on the login form. An anti-CSRF token on the login form stops forged logins and fixes the flow.',
        rationale:
          'Login CSRF is a real but different issue: the attacker logs the victim into the attacker\'s account. A form token does nothing about an identifier that stays valid across authentication.',
      },
      {
        id: 'encrypt-cookie',
        text: 'Cookie theft by script. The session identifier must be encrypted before it is stored in the cookie, so that a stolen value is useless.',
        rationale:
          '`HttpOnly` already keeps the cookie away from scripts, and encrypting a random identifier adds nothing: the encrypted value is simply the new bearer secret.',
      },
      {
        id: 'nothing',
        text: 'None. A `Secure`, `HttpOnly` cookie with 128 random bits cannot be learned or set by anyone else.',
        rationale:
          'These attributes stop the cookie from being read by script or sent over plain HTTP. They do not stop an attacker from obtaining an anonymous session first and getting it into the victim\'s browser, for example through a sibling subdomain or a shared computer.',
      },
    ],
    answer: 'fixation',
    explanation:
      'In **session fixation** the attacker does not steal a session; they supply one. They obtain a valid anonymous session identifier from the site, get the victim\'s browser to use it (by setting a cookie from a sibling subdomain they control, through a shared or kiosk computer, or, in older applications, through a session id in the URL), and wait. When the victim logs in, the application attaches the user to that same session, and the attacker\'s copy of the identifier is now authenticated.\n\nThe fix is simple and standard: **change the session identifier whenever the privilege level changes**, above all at login, and also at logout, step-up authentication or role changes. Data worth keeping, such as the basket, is copied into the new session. Servlet 3.1 added `HttpServletRequest.changeSessionId()` for this purpose, and Spring Security uses it by default (`sessionFixation().changeSessionId()`).\n\nThe cookie attributes are good practice but address other threats: `Secure` against network eavesdropping, `HttpOnly` against script access, `SameSite` against cross-site requests.',
    productionImplications:
      'Check that the identifier really changes: log in with the browser developer tools open and compare cookie values before and after. Custom authentication code that bypasses the framework\'s login handling often loses the protection. Use the `__Host-` cookie name prefix, which requires `Secure`, `Path=/` and no `Domain` attribute, so a sibling subdomain cannot set or overwrite the cookie. Invalidate the server-side session on logout instead of only deleting the cookie in the browser.',
    misconceptions: [
      {
        claim: 'A long random session identifier cannot be abused unless it is stolen.',
        correction: 'Fixation works without theft: the attacker chooses the identifier and waits for the victim to authenticate it.',
      },
      {
        claim: 'Session fixation only affects applications that put session ids in URLs.',
        correction:
          'Cookies can be planted too, for example from a compromised or user-controlled subdomain of the same site. Regenerating the identifier at login closes all variants.',
      },
    ],
    modelAnswer:
      'The flaw is session fixation. The same identifier is used before and after login, so if an attacker can get a known anonymous session into the victim\'s browser, for example from a sibling subdomain or a shared machine, that session becomes authenticated when the victim logs in. The cookie flags do not help with that. The fix is to issue a new session identifier at login and on any privilege change, carrying the basket over; in a servlet stack that is changeSessionId, which Spring Security does by default. I would also use the __Host- cookie prefix so subdomains cannot set the cookie.',
    followUps: [
      {
        prompt: 'What else should happen to sessions when a user changes their password?',
        difficulty: 'intermediate',
        keyPoints: [
          'Rotate the current session identifier',
          'Invalidate the user\'s other sessions, or offer to, since the password change may be a response to compromise',
          'Revoke refresh tokens and remembered-device tokens tied to the old credentials',
          'Notify the user through a known channel',
        ],
      },
    ],
    prerequisites: ['Cookies and sessions'],
    versions: [{ tech: 'Jakarta Servlet', range: '3.1+', note: '`HttpServletRequest.changeSessionId()` was introduced in Servlet 3.1.' }],
    references: [
      { title: 'OWASP Session Management Cheat Sheet (renew the session ID after any privilege level change)', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html', kind: 'official' },
      { title: 'Spring Security reference: Authentication Persistence and Session Management', url: 'https://docs.spring.io/spring-security/reference/servlet/authentication/session-management.html', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'security-identity-009',
    tags: ['least-privilege', 'database-roles', 'blast-radius'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Database access for a nightly report job',
    prompt: 'A nightly job reads two tables to produce a report. Today it connects to the production database with the same account the application uses to run migrations: that account owns every table and can create and drop objects.\n\nWhich change best applies the principle of least privilege?',
    options: [
      { id: 'role', text: 'Create a dedicated database role for the job with only `SELECT` on those two tables, and have the job use it.', rationale: 'Correct. The job can now do only what it needs, so a bug or compromise in it cannot modify or drop data.' },
      { id: 'vault', text: 'Move the existing owner password into a secrets manager and keep the job on the owner account.', rationale: 'This protects how the password is stored, which is worthwhile, but the job still holds far more power than it needs. Secret storage and privilege are different controls.' },
      { id: 'schedule', text: 'Run the job at 03:00 only, when few users are online.', rationale: 'Timing lowers the chance of load problems, not the power of the credential.' },
      { id: 'tls', text: 'Require TLS for the connection from the job to the database.', rationale: 'TLS protects data in transit. The account behind the connection is unchanged.' },
    ],
    answer: 'role',
    explanation: '**Least privilege** means giving each user, process or credential the minimum permissions needed for its task, and for as short a time as needed. NIST states it as restricting access privileges to the minimum necessary to accomplish assigned tasks. It does not make a component more correct; it limits what a bug, a leaked credential or an injection can do (the **blast radius**).\n\nApply it at every level: database roles, cloud roles, API token scopes, file system and network access. Compare the permissions a component has with the permissions it actually uses, and remove the difference.',
    productionImplications: 'Create one identity per workload, review permissions periodically (privilege creep), prefer deny by default, and use temporary credentials where available. Use separate accounts for migrations and for the running application.',
    misconceptions: [
      { claim: 'Least privilege is satisfied once passwords are stored safely.', correction: 'Storing a credential safely says nothing about how much it can do.' },
      { claim: 'Least privilege only concerns human users.', correction: 'Services, jobs and CI pipelines are the usual places where credentials are far broader than needed.' },
    ],
    modelAnswer: 'I would give the job its own role with SELECT on those two tables and nothing else. Moving the owner password into a vault is good hygiene but the job would still be able to drop tables if it were compromised. Least privilege is about the size of the permission, not the storage of the credential.',
    followUps: [
      { prompt: 'How would you find out what permissions a service really uses?', difficulty: 'intermediate', keyPoints: ['Review audit and query logs against granted permissions', 'Start with no grants and add what fails in test', 'Remove unused grants regularly'] },
    ],
    prerequisites: ['Database users and grants'],
    versions: [],
    references: [
      { title: 'NIST Computer Security Resource Center Glossary: least privilege', url: 'https://csrc.nist.gov/glossary/term/least_privilege', kind: 'official' },
      { title: 'OWASP Authorization Cheat Sheet: enforce least privileges', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', fingerprint: 'a0b446e667f0c5f4', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Least privilege read against the NIST glossary and the OWASP Authorization cheat sheet. Database role details not executed.' },
  },
])
