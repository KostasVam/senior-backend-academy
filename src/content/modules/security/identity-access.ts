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
])
