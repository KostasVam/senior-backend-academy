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
      {
        id: 'token-request',
        text: 'The client sends the authorization code and the `code_verifier` directly to the token endpoint.',
      },
      {
        id: 'verify',
        text: 'The authorization server hashes the `code_verifier`, compares the result with the stored `code_challenge`, and issues the tokens.',
      },
      { id: 'api-call', text: 'The client calls the API with the access token in the `Authorization: Bearer` header.' },
    ],
    order: ['verifier', 'authorize', 'login', 'callback', 'token-request', 'verify', 'api-call'],
    explanation:
      "The flow has two channels. The **front channel** is the browser: redirects to the authorization endpoint and back. Everything in it is visible to the browser, its history, extensions and anything that can intercept a redirect. The **back channel** is the direct TLS call from the client to the token endpoint.\n\nThe design keeps tokens out of the front channel. Only a short-lived, single-use **authorization code** returns through the browser, and it is exchanged for tokens in the back channel.\n\nPKCE closes the remaining gap: what if someone else obtains the code? Before the flow starts, the client invents a secret (`code_verifier`) and sends only its hash (`code_challenge`) through the front channel. The authorization server remembers the hash with the code. At the token endpoint the client must present the verifier, which never travelled through the browser redirect. A stolen code is worthless without it, and the verifier cannot be computed from the hash.\n\n`state` ties the callback to the browser session that started the flow, which prevents an attacker from injecting a response into a victim's session.",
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
        correction:
          'Only its hash, the code challenge, is sent there. The verifier is revealed for the first time in the token request over the back channel.',
      },
      {
        claim: 'The authorization code is a kind of access token.',
        correction:
          'It is a one-time, short-lived reference that is only useful at the token endpoint, together with the verifier and, for confidential clients, client authentication.',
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
        prompt:
          'A confidential web application already authenticates to the token endpoint with a client secret. Which attack does PKCE still prevent?',
        difficulty: 'advanced',
        keyPoints: [
          "Authorization code injection: the attacker obtains a victim's code and inserts it into a callback in the attacker's own session with the legitimate client",
          'The client redeems the code with its own secret, so client authentication does not help',
          "The attacker's session would then be bound to the victim's tokens and data",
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
      {
        title: 'RFC 7636: Proof Key for Code Exchange by OAuth Public Clients',
        url: 'https://www.rfc-editor.org/rfc/rfc7636',
        kind: 'spec',
      },
      {
        title: 'RFC 6749: The OAuth 2.0 Authorization Framework, section 4.1',
        url: 'https://www.rfc-editor.org/rfc/rfc6749',
        kind: 'spec',
      },
      {
        title: 'RFC 9700: Best Current Practice for OAuth 2.0 Security',
        url: 'https://www.rfc-editor.org/rfc/rfc9700',
        kind: 'spec',
      },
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
        text: "Call the identity provider's introspection endpoint for every request, because a JWT cannot be trusted without asking its issuer.",
        rationale:
          'Not necessary. A signed JWT is designed to be validated locally. Introspection is a design choice for opaque tokens or immediate revocation, with a latency and availability cost.',
      },
      {
        id: 'decrypt',
        text: "Decrypt the token payload with the identity provider's public key before reading the claims.",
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
      "A JWT is a claim made by whoever produced it. Validation must establish **who signed it** and **whether it is meant for this service** from information the service already trusts, never from the token itself.\n\n- **Algorithm from the header.** The classic algorithm confusion: the service expects RS256 and holds the RSA public key. The attacker changes the header to HS256 and signs with HMAC, using the public key bytes as the secret. A verifier that lets the header choose the algorithm computes the same HMAC and accepts. The same mistake makes `alg: none` dangerous. The verifier, not the token, decides which algorithms are acceptable.\n- **Key location from the header.** `jku`, `x5u` and an embedded `jwk` let the token say where its key is. Following them means trusting the attacker's key.\n- **No audience check.** The signature proves that the identity provider issued the token, not that it was issued for `orders-api`. A token for a low-privilege API, or an ID token, would be accepted.\n\nA complete checklist: a fixed algorithm allow-list; a key selected by `kid` from the configured key set of the expected issuer; signature; `iss`; `aud`; `exp` and `nbf` with a small clock tolerance; the token type where the issuer sets one; and only then authorization based on scopes and claims.",
    productionImplications:
      'Use the resource-server support of your framework instead of calling a JWT library directly, and then read what it validates by default: issuer and expiry are usually covered, while the audience often has to be configured explicitly. Test the negative cases in CI: a token with a wrong audience, a wrong issuer, `alg` set to `none` or `HS256`, an expired token. For key rotation, cache the configured key set and refresh it when an unknown `kid` appears, with a rate limit so that random `kid` values cannot be used to flood the identity provider. Do not put confidential data in claims: the payload is readable by anyone who holds the token.',
    misconceptions: [
      {
        claim: 'A valid signature means that the token may be used at this service.',
        correction:
          'It shows who issued the token. Whether it was issued for this service is what the audience claim says, and it must be checked separately.',
      },
      {
        claim: 'A public key can be published, so nothing about it can be abused.',
        correction:
          'Publishing it is fine. The problem arises when a verifier can be made to use it as an HMAC secret, because then a public value is the signing key.',
      },
      {
        claim: 'The payload of a JWT is encrypted.',
        correction:
          'In the common signed form it is only encoded. Encryption is a separate format (JWE) that most access tokens do not use.',
      },
    ],
    modelAnswer:
      'Three things are wrong, and they share one cause: the code trusts the token before it has verified it. First, the algorithm is taken from the header, which enables algorithm confusion: an attacker switches to HS256 and uses our public RSA key as the HMAC secret. I would fix the algorithm to RS256 in configuration. Second, the fallback fetches keys from a URL in the header, so an attacker can bring their own key; keys must come only from the configured key set of the provider, refreshed when a new key id appears. Third, there is no audience check, so a token for any other API, or an ID token, is accepted here. I would also validate the issuer and not-before explicitly. Introspection on every call is not required for signed tokens, and a shared HMAC secret would make things worse, because every API could then mint tokens.',
    followUps: [
      {
        prompt:
          'How does the service handle signing key rotation safely, without trusting anything in the token header?',
        difficulty: 'advanced',
        keyPoints: [
          'The key set URL comes from configuration or from the discovery document of the configured issuer',
          'Cache the key set; on an unknown kid, refresh from that same URL, with a rate limit',
          'The identity provider publishes a new key before it starts signing with it and keeps the old one until its tokens have expired',
          'The kid from the header is used only as a lookup key into the trusted set',
        ],
      },
      {
        prompt:
          "Service A receives a user's access token and must call service B on the user's behalf. Should it forward the token?",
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
      {
        title: 'RFC 8725: JSON Web Token Best Current Practices',
        url: 'https://www.rfc-editor.org/rfc/rfc8725',
        kind: 'spec',
      },
      {
        title: 'RFC 7519: JSON Web Token (JWT), section 7.2 Validating a JWT',
        url: 'https://www.rfc-editor.org/rfc/rfc7519',
        kind: 'spec',
      },
      {
        title: 'RFC 9068: JWT Profile for OAuth 2.0 Access Tokens',
        url: 'https://www.rfc-editor.org/rfc/rfc9068',
        kind: 'spec',
      },
      {
        title: 'OWASP JSON Web Token for Java Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    hints: [
      'Which inputs to `verify` come from the token itself?',
      'The provider issues tokens for many recipients with the same keys. What tells them apart?',
    ],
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
      {
        id: 'why-hard',
        text: 'Explains that local validation asks nobody after issuance, so a token stays valid until it expires and there is nothing to delete',
        weight: 3,
        level: 'must',
      },
      {
        id: 'short-lived',
        text: 'Proposes short-lived access tokens with refresh tokens checked at the identity provider, and states that revocation delay then equals the access token lifetime',
        weight: 3,
        level: 'must',
      },
      {
        id: 'state-trade-off',
        text: 'Acknowledges that anything faster brings back server-side state or a lookup, and weighs latency and availability against it',
        weight: 2,
        level: 'must',
      },
      {
        id: 'recommend',
        text: 'Recommends a design that meets 60 seconds and justifies it against the alternatives',
        weight: 2,
        level: 'must',
      },
      {
        id: 'denylist',
        text: 'Describes a denylist of token ids or a per-user "not valid before" timestamp, kept only until the affected tokens expire, and where it is checked',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'introspection',
        text: 'Considers opaque tokens with introspection, or exchanging them for short-lived JWTs at the gateway, as an alternative',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'refresh-rotation',
        text: 'Covers revocation of refresh tokens: rotation, reuse detection, revoking the whole token family',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'failure-mode',
        text: 'Decides what services do when revocation data is unavailable: fail open or closed by risk, with bounded staleness',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'propagation',
        text: 'Addresses propagation and the long tail: pushing revocation events, long-lived connections, cached authorization decisions, asynchronous work started earlier',
        weight: 2,
        level: 'staff',
      },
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
      "Every revocation mechanism is a distributed cache-invalidation problem with a security deadline. Decide explicitly what happens when the revocation feed or store is unavailable: failing closed turns its outage into a platform outage, failing open reopens the window, and the right answer differs for a balance read and a payment. Measure the real propagation delay end to end and alert on it. Remember the paths that never present the token again: open WebSocket or streaming connections, sessions cached in a backend-for-frontend, asynchronous jobs that were started with the user's authority. Sign-out and disabling a user must be tested as features, with an automated check that an old token is rejected within the target time.",
    misconceptions: [
      {
        claim: 'Logging out invalidates the JWT.',
        correction:
          'Deleting the token on the client does not affect copies of it. Unless validators consult some revocation state, the token is accepted until it expires.',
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
          "It stays small because an entry is only needed while a matching token could still be accepted. With five-minute tokens, I need the revocations of the last five minutes and nothing older, so every entry gets a time to live equal to the maximum remaining lifetime. I would store one cut-off timestamp per affected user instead of individual token ids: one entry then covers all of that user's tokens, including ones I cannot enumerate. Validators keep the set in memory and compare the issued-at claim with the cut-off, so the check is a hash lookup. A shared store such as Redis holds the same data so that a starting instance can load the current state before it accepts traffic.",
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
        prompt:
          "A refresh token is copied from a user's device. How does rotation with reuse detection limit the damage, and where does it fall short?",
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
      {
        title: 'RFC 9700: Best Current Practice for OAuth 2.0 Security (refresh token protection)',
        url: 'https://www.rfc-editor.org/rfc/rfc9700',
        kind: 'spec',
      },
      {
        title: 'OWASP Session Management Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
        kind: 'official',
      },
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
      "A REST API is protected with OAuth 2.0 bearer tokens. It receives a request carrying a valid, unexpired access token for user `u-1001`. The token is accepted, but the API's authorization policy does not allow this user to read the requested report.\n\nStatement: **The correct response is `401 Unauthorized`, because the user is not authorized to read the report.**",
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
        prompt: "For a multi-tenant API, should a request for another tenant's invoice return 403 or 404?",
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
      {
        title: 'RFC 9110: HTTP Semantics, section 15.5.2 (401 Unauthorized)',
        url: 'https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.2',
        kind: 'spec',
      },
      {
        title: 'RFC 9110: HTTP Semantics, section 15.5.4 (403 Forbidden)',
        url: 'https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.4',
        kind: 'spec',
      },
      {
        title: 'RFC 6750: OAuth 2.0 Bearer Token Usage, section 3.1 (error codes)',
        url: 'https://www.rfc-editor.org/rfc/rfc6750.html#section-3.1',
        kind: 'spec',
      },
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
      "A customer reports that, by editing the id in a URL, they could open another customer's invoice. Invoice ids are random UUIDs. Access tokens are validated by Spring Security as a resource server, and the token subject is the customer id.\n\nSelect the **one line** where the missing check belongs, that is, the line whose change fixes the defect.",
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
        claim: "Random UUIDs as ids prevent users from accessing each other's data.",
        correction:
          'They prevent guessing, not access. Ids are shared, logged and leaked; authorization must hold even when an attacker knows the id.',
      },
      {
        claim: 'A role check on the endpoint is the authorization check.',
        correction:
          "It is the function-level check. Object-level authorization asks whether this caller may access this specific record and has to be done with the record's data.",
      },
    ],
    modelAnswer:
      "The bug is the lookup by id alone. The endpoint checks that the caller has the customer role, which every customer has, and then fetches whatever invoice id was in the URL. The customer id from the token is read and never used. I would scope the query, findByIdAndCustomerId, and keep returning 404 when nothing matches, so another customer's invoice looks exactly like a missing one. UUIDs do not save us: ids leak through e-mails and logs, so they are not access control. To prevent the next one, I would make repository methods take the owner by default, consider row-level security, and add a cross-user test for every endpoint that takes an id.",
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
        prompt:
          "A support agent must be able to read any customer's invoice. How do you add that without weakening the customer path?",
        difficulty: 'advanced',
        keyPoints: [
          'A separate operation or policy for the support role, not a bypass flag on the customer query',
          'Bound the access: scoped to open tickets, time-limited, or requiring a reason',
          "Audit every support read with the agent's identity and the reason",
          "Keep the customer endpoint's query scoped exactly as before",
        ],
      },
    ],
    prerequisites: ['Spring Security resource server', 'Authentication versus authorization'],
    versions: [
      {
        tech: 'Spring Security',
        range: '6.x and 7.x',
        note: 'Method security with `@PreAuthorize` requires `@EnableMethodSecurity`.',
      },
    ],
    references: [
      {
        title: 'OWASP API Security Top 10 2023, API1: Broken Object Level Authorization',
        url: 'https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/',
        kind: 'official',
      },
      {
        title: 'OWASP Authorization Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
        kind: 'official',
      },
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
        text: "Support agents may view any customer's orders; only supervisors may issue refunds. Permissions follow job function and change rarely.",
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
        text: "A reporting application built by another company, acting for a user who consented, may read that user's transactions but not create payments.",
      },
    ],
    right: [
      {
        id: 'rbac',
        text: 'Role-based access control: users are assigned roles, each role grants a fixed set of permissions',
      },
      {
        id: 'abac',
        text: 'Attribute-based access control: a policy evaluated over attributes of the user, the resource and the request context',
      },
      {
        id: 'rebac',
        text: 'Relationship-based access control: permissions derived from a graph of relations between users, groups and objects',
      },
      { id: 'scopes', text: "OAuth 2.0 scopes granted at consent, checked in addition to the user's own permissions" },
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
          "A scope limits what the client may do on the user's behalf. It is checked together with the user's own permissions and never extends them.",
      },
    ],
    modelAnswer:
      "Job-function permissions that rarely change are classic RBAC. The loan rule compares the officer's region and limit with the application and checks the time of day, which is attribute-based; with roles I would need a role per region and limit, and still could not express the time. Folder inheritance through groups is a relationship graph, so ReBAC, the Zanzibar-style model. And the third-party reporting app is delegation: OAuth scopes granted at consent, intersected with what the user may do anyway. The API key and network segmentation do not express any of these rules.",
    followUps: [
      {
        prompt:
          'With ReBAC, how do you answer "list all documents this user can edit" efficiently, and what consistency problem arises?',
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
      {
        title: 'NIST SP 800-162: Guide to Attribute Based Access Control (ABAC) Definition and Considerations',
        url: 'https://csrc.nist.gov/pubs/sp/800/162/upd2/final',
        kind: 'official',
      },
      {
        title: "Zanzibar: Google's Consistent, Global Authorization System (USENIX ATC 2019)",
        url: 'https://www.usenix.org/conference/atc19/presentation/pang',
        kind: 'paper',
      },
      {
        title: 'RFC 6749: The OAuth 2.0 Authorization Framework, section 3.3 (access token scope)',
        url: 'https://www.rfc-editor.org/rfc/rfc6749#section-3.3',
        kind: 'spec',
      },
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
      "Turning on strict mTLS is valuable: it encrypts traffic and gives every workload a verifiable identity. Follow it with authorization policies that list allowed callers per service, and keep user-level authorization in the services that own the data. Forwarding the user's access token everywhere has its own risk, because a token accepted by many services can be replayed against all of them; prefer audience-restricted tokens or token exchange per hop. Monitor denied calls between services, which reveal both misconfiguration and lateral movement.",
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
        prompt:
          'Forwarding the same user access token through five services worries the security team. What are the risks, and what is the alternative?',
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
      {
        title: 'NIST SP 800-207: Zero Trust Architecture',
        url: 'https://csrc.nist.gov/pubs/sp/800/207/final',
        kind: 'official',
      },
      { title: 'RFC 8693: OAuth 2.0 Token Exchange', url: 'https://www.rfc-editor.org/rfc/rfc8693', kind: 'spec' },
      {
        title: 'SPIFFE concepts',
        url: 'https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/',
        kind: 'official',
      },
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
          "Login CSRF is a real but different issue: the attacker logs the victim into the attacker's account. A form token does nothing about an identifier that stays valid across authentication.",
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
          "These attributes stop the cookie from being read by script or sent over plain HTTP. They do not stop an attacker from obtaining an anonymous session first and getting it into the victim's browser, for example through a sibling subdomain or a shared computer.",
      },
    ],
    answer: 'fixation',
    explanation:
      "In **session fixation** the attacker does not steal a session; they supply one. They obtain a valid anonymous session identifier from the site, get the victim's browser to use it (by setting a cookie from a sibling subdomain they control, through a shared or kiosk computer, or, in older applications, through a session id in the URL), and wait. When the victim logs in, the application attaches the user to that same session, and the attacker's copy of the identifier is now authenticated.\n\nThe fix is simple and standard: **change the session identifier whenever the privilege level changes**, above all at login, and also at logout, step-up authentication or role changes. Data worth keeping, such as the basket, is copied into the new session. Servlet 3.1 added `HttpServletRequest.changeSessionId()` for this purpose, and Spring Security uses it by default (`sessionFixation().changeSessionId()`).\n\nThe cookie attributes are good practice but address other threats: `Secure` against network eavesdropping, `HttpOnly` against script access, `SameSite` against cross-site requests.",
    productionImplications:
      "Check that the identifier really changes: log in with the browser developer tools open and compare cookie values before and after. Custom authentication code that bypasses the framework's login handling often loses the protection. Use the `__Host-` cookie name prefix, which requires `Secure`, `Path=/` and no `Domain` attribute, so a sibling subdomain cannot set or overwrite the cookie. Invalidate the server-side session on logout instead of only deleting the cookie in the browser.",
    misconceptions: [
      {
        claim: 'A long random session identifier cannot be abused unless it is stolen.',
        correction:
          'Fixation works without theft: the attacker chooses the identifier and waits for the victim to authenticate it.',
      },
      {
        claim: 'Session fixation only affects applications that put session ids in URLs.',
        correction:
          'Cookies can be planted too, for example from a compromised or user-controlled subdomain of the same site. Regenerating the identifier at login closes all variants.',
      },
    ],
    modelAnswer:
      "The flaw is session fixation. The same identifier is used before and after login, so if an attacker can get a known anonymous session into the victim's browser, for example from a sibling subdomain or a shared machine, that session becomes authenticated when the victim logs in. The cookie flags do not help with that. The fix is to issue a new session identifier at login and on any privilege change, carrying the basket over; in a servlet stack that is changeSessionId, which Spring Security does by default. I would also use the __Host- cookie prefix so subdomains cannot set the cookie.",
    followUps: [
      {
        prompt: 'What else should happen to sessions when a user changes their password?',
        difficulty: 'intermediate',
        keyPoints: [
          'Rotate the current session identifier',
          "Invalidate the user's other sessions, or offer to, since the password change may be a response to compromise",
          'Revoke refresh tokens and remembered-device tokens tied to the old credentials',
          'Notify the user through a known channel',
        ],
      },
    ],
    prerequisites: ['Cookies and sessions'],
    versions: [
      {
        tech: 'Jakarta Servlet',
        range: '3.1+',
        note: '`HttpServletRequest.changeSessionId()` was introduced in Servlet 3.1.',
      },
    ],
    references: [
      {
        title: 'OWASP Session Management Cheat Sheet (renew the session ID after any privilege level change)',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'Spring Security reference: Authentication Persistence and Session Management',
        url: 'https://docs.spring.io/spring-security/reference/servlet/authentication/session-management.html',
        kind: 'official',
      },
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
    prompt:
      'A nightly job reads two tables to produce a report. Today it connects to the production database with the same account the application uses to run migrations: that account owns every table and can create and drop objects.\n\nWhich change best applies the principle of least privilege?',
    options: [
      {
        id: 'role',
        text: 'Create a dedicated database role for the job with only `SELECT` on those two tables, and have the job use it.',
        rationale:
          'Correct. The job can now do only what it needs, so a bug or compromise in it cannot modify or drop data.',
      },
      {
        id: 'vault',
        text: 'Move the existing owner password into a secrets manager and keep the job on the owner account.',
        rationale:
          'This protects how the password is stored, which is worthwhile, but the job still holds far more power than it needs. Secret storage and privilege are different controls.',
      },
      {
        id: 'schedule',
        text: 'Run the job at 03:00 only, when few users are online.',
        rationale: 'Timing lowers the chance of load problems, not the power of the credential.',
      },
      {
        id: 'tls',
        text: 'Require TLS for the connection from the job to the database.',
        rationale: 'TLS protects data in transit. The account behind the connection is unchanged.',
      },
    ],
    answer: 'role',
    explanation:
      '**Least privilege** means giving each user, process or credential the minimum permissions needed for its task, and for as short a time as needed. NIST states it as restricting access privileges to the minimum necessary to accomplish assigned tasks. It does not make a component more correct; it limits what a bug, a leaked credential or an injection can do (the **blast radius**).\n\nApply it at every level: database roles, cloud roles, API token scopes, file system and network access. Compare the permissions a component has with the permissions it actually uses, and remove the difference.',
    productionImplications:
      'Create one identity per workload, review permissions periodically (privilege creep), prefer deny by default, and use temporary credentials where available. Use separate accounts for migrations and for the running application.',
    misconceptions: [
      {
        claim: 'Least privilege is satisfied once passwords are stored safely.',
        correction: 'Storing a credential safely says nothing about how much it can do.',
      },
      {
        claim: 'Least privilege only concerns human users.',
        correction:
          'Services, jobs and CI pipelines are the usual places where credentials are far broader than needed.',
      },
    ],
    modelAnswer:
      'I would give the job its own role with SELECT on those two tables and nothing else. Moving the owner password into a vault is good hygiene but the job would still be able to drop tables if it were compromised. Least privilege is about the size of the permission, not the storage of the credential.',
    followUps: [
      {
        prompt: 'How would you find out what permissions a service really uses?',
        difficulty: 'intermediate',
        keyPoints: [
          'Review audit and query logs against granted permissions',
          'Start with no grants and add what fails in test',
          'Remove unused grants regularly',
        ],
      },
    ],
    prerequisites: ['Database users and grants'],
    versions: [],
    references: [
      {
        title: 'NIST Computer Security Resource Center Glossary: least privilege',
        url: 'https://csrc.nist.gov/glossary/term/least_privilege',
        kind: 'official',
      },
      {
        title: 'OWASP Authorization Cheat Sheet: enforce least privileges',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 60,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: 'a0b446e667f0c5f4',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Least privilege read against the NIST glossary and the OWASP Authorization cheat sheet. Database role details not executed.',
    },
  },
  {
    id: 'security-identity-010',
    tags: ['oauth2', 'openid-connect', 'pkce', 'client-credentials', 'grant-selection'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Three clients, one identity provider: choosing the flows',
    prompt:
      'Your company runs an OpenID Connect provider and an `orders-api` that accepts JWT access tokens. Three new clients need access:\n\n1. **A web application with a backend**: server-rendered pages, a Java backend that can keep secrets, and users who sign in and then see their orders.\n2. **A mobile app** for iOS and Android, used by the same customers.\n3. **A nightly reconciliation job** that reads all orders of the previous day. No user is involved.\n\nFor each client, say which OAuth 2.0 grant or OpenID Connect flow it uses, what it sends and checks during the flow, which tokens it receives, and where it keeps them. Name the grants you would refuse to use and why.',
    rubric: [
      {
        id: 'web-code',
        text: 'Web app: authorization code flow as a confidential client that authenticates at the token endpoint, with PKCE and state (and nonce for OIDC); tokens stay on the server and the browser only holds a session cookie. Grader note: code flow with client authentication and nonce, PKCE recommended, is also acceptable (RFC 9700 2.1.1 lets confidential OIDC clients rely on nonce)',
        weight: 3,
        level: 'must',
      },
      {
        id: 'mobile-pkce',
        text: 'Mobile app: a public client using authorization code with PKCE (S256) in the system browser or another external user agent, with no client secret shipped in the app',
        weight: 3,
        level: 'must',
      },
      {
        id: 'job-cc',
        text: 'Nightly job: client credentials grant, acting on its own behalf, with a narrow scope and an access token whose audience is orders-api; no user tokens and no refresh token',
        weight: 3,
        level: 'must',
      },
      {
        id: 'refused',
        text: 'Refuses the implicit grant and the resource owner password credentials grant, with a reason for each',
        weight: 2,
        level: 'must',
      },
      {
        id: 'redirect',
        text: 'Registers redirect URIs per client and expects the authorization server to match them exactly; for mobile, a claimed https link or a private-use scheme based on a domain the company controls',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'token-roles',
        text: 'States which token is for what: the ID token tells the client who signed in and is not sent to the API; the access token is for orders-api; the refresh token goes only to the authorization server',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'refresh',
        text: "Handles refresh tokens per client: kept server-side for the web app; for the mobile app in the platform's secure storage and either rotated or sender-constrained",
        weight: 2,
        level: 'senior',
      },
      {
        id: 'job-credential',
        text: "Strengthens the job's credential: private-key JWT or mutual TLS client authentication, or workload identity, instead of a long-lived shared secret",
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Puts a client secret into the mobile app binary and treats it as confidential',
      'Uses the password grant so that the mobile app can show its own login form',
      "Runs the nightly job with a refresh token copied from an administrator's session",
      'Sends the ID token to orders-api as proof of access',
      'Uses the implicit flow for any of the three clients',
    ],
    explanation:
      "The choice follows from two questions: **can the client keep a secret** (confidential or public client, RFC 6749 section 2.1), and **is a user present** on whose behalf it acts?\n\n- **Web app with a backend** (confidential, user present): the authorization code flow. The browser only carries the short-lived code; the backend exchanges it at the token endpoint and authenticates itself there. RFC 9700 recommends PKCE for confidential clients too, because it stops authorization code injection, which client authentication alone does not. With OpenID Connect the backend sends a `nonce`, checks it in the ID token, and checks `state` on the callback. Tokens stay in the backend; the browser gets an `HttpOnly`, `Secure` session cookie.\n- **Mobile app** (public, user present): the same flow, as a public client. RFC 8252 requires native apps to use an external user agent, such as the system browser, rather than an embedded web view, and requires PKCE. A secret in an app binary is not a secret: anyone can extract it. RFC 9700 requires refresh tokens for public clients to be sender-constrained or rotated.\n- **Nightly job** (confidential, no user): the client credentials grant. RFC 6749 says it is for a client acting on its own behalf and must only be used by confidential clients; a refresh token should not be issued. Give the job its own client with only a read scope for orders.\n\n**Refused.** The implicit grant returned tokens in the URL fragment of the front channel; RFC 9700 says clients should not use it. The resource owner password credentials grant gives the user's password to the client; RFC 9700 says it must not be used.",
    productionImplications:
      "Register one client per application and environment, each with its own redirect URIs and scopes, so that a leak is contained and logs say which client acted. Use a maintained OAuth or OIDC library and check its defaults: PKCE with S256, state and nonce validation, exact redirect URIs. For the job, prefer a credential that cannot simply be copied, such as private-key JWT client authentication or the platform's workload identity, and alert when the job's client is used outside its schedule. Test the negative cases: a code redeemed twice, a mismatching redirect URI, a token from the job used against an endpoint it has no scope for.",
    misconceptions: [
      {
        claim: 'PKCE is only for mobile apps and single-page apps.',
        correction:
          'RFC 9700 recommends it for confidential clients as well, because it binds the code to the session that started the flow and stops code injection.',
      },
      {
        claim: 'Client credentials is the simple flow, so a web app can use it and pass the user id along.',
        correction:
          'Client credentials carries no user at all. The API would have to trust whatever user id the client claims, which turns the client into a confused deputy.',
      },
      {
        claim: 'An app store binary can keep a client secret if it is obfuscated.',
        correction:
          'Anything shipped to a device can be extracted. Native apps are public clients (RFC 8252), and PKCE is what protects their flow.',
      },
    ],
    modelAnswer:
      'I decide by two questions: can the client keep a secret, and is a user involved.\n\nThe web app has a backend, so it is a confidential client with a user. It uses the authorization code flow: the backend redirects to the provider with client id, exact redirect URI, scope openid plus the orders scope, state, nonce and a PKCE challenge. On the callback it checks state, redeems the code at the token endpoint with its client authentication and the PKCE verifier, validates the ID token including the nonce, and creates its own session. The browser only gets a secure, HttpOnly session cookie; access and refresh tokens stay in the backend.\n\nThe mobile app cannot keep a secret, so it is a public client: the same code flow with PKCE S256, run in the system browser, with a claimed https redirect. It stores the refresh token in the platform keystore, and the provider rotates it on every use.\n\nThe nightly job has no user, so it uses client credentials with its own client registration, a read-only orders scope and an access token whose audience is orders-api. No refresh token: it simply asks again. I would authenticate it with a private-key JWT or workload identity rather than a shared secret.\n\nI would refuse the implicit grant, which puts tokens into the browser front channel, and the password grant, which hands user passwords to a client; RFC 9700 deprecates both.',
    followUps: [
      {
        prompt: 'A fourth client appears: a single-page application with no backend of its own. What changes?',
        difficulty: 'advanced',
        keyPoints: [
          'The SPA is a public client: authorization code with PKCE, no secret',
          'Tokens in the browser are reachable by injected scripts; keep access tokens short-lived and in memory rather than in localStorage',
          'A backend-for-frontend that holds the tokens and gives the browser a session cookie removes them from the browser',
          'Refresh tokens for a public client must be rotated or sender-constrained',
        ],
        modelAnswer:
          'The SPA is a public client, so it uses the authorization code flow with PKCE and no client secret, exactly like the mobile app. The new problem is where tokens live: anything the page holds can be read by a script injected into it, so tokens should be short-lived and kept in memory rather than in localStorage, and refresh tokens must be rotated or sender-constrained. The stronger option is to add a small backend-for-frontend: it runs the flow as a confidential client, keeps the tokens server-side and gives the browser only an HttpOnly session cookie, which turns the SPA into the web-app case.',
      },
      {
        prompt:
          'The nightly job must now act for a specific customer who requested a report. Is client credentials still right?',
        difficulty: 'expert',
        keyPoints: [
          'Client credentials carries no user; the API cannot tell that the customer authorised this',
          'Options: token exchange (RFC 8693) from a token the customer obtained, or a stored, scoped grant recorded when the customer requested the report',
          "The API must authorise against the customer's data, not the job's broad scope",
          'Audit must show both the job and the customer',
        ],
        modelAnswer:
          "Not by itself. With client credentials the token says only \"this is the reconciliation job\", so orders-api would have to trust a customer id that the job supplies, and a bug in the job could read any customer. When the customer requests the report, I would record that request with the customer's identity, and have the job obtain a token that carries both identities, for example through token exchange from the customer's token, with a narrow scope and audience. orders-api then authorises against that customer's data, and the audit log shows the job as the actor and the customer as the subject.",
      },
    ],
    prerequisites: ['OAuth 2.0 roles', 'HTTP redirects', 'Access and refresh tokens'],
    versions: [],
    references: [
      {
        title: 'RFC 6749: The OAuth 2.0 Authorization Framework',
        url: 'https://www.rfc-editor.org/rfc/rfc6749',
        kind: 'spec',
        locator: 'Sections 2.1 (client types), 4.1 (authorization code), 4.4 (client credentials)',
      },
      {
        title: 'RFC 9700: Best Current Practice for OAuth 2.0 Security',
        url: 'https://www.rfc-editor.org/rfc/rfc9700',
        kind: 'spec',
        locator: 'Sections 2.1, 2.1.1, 2.1.2, 2.2.2 and 2.4',
      },
      {
        title: 'RFC 8252: OAuth 2.0 for Native Apps',
        url: 'https://www.rfc-editor.org/rfc/rfc8252',
        kind: 'spec',
        locator: 'Sections 5, 6, 7 and 8.4',
      },
      {
        title: 'RFC 7636: Proof Key for Code Exchange by OAuth Public Clients',
        url: 'https://www.rfc-editor.org/rfc/rfc7636',
        kind: 'spec',
      },
      {
        title: 'OpenID Connect Core 1.0 incorporating errata set 2',
        url: 'https://openid.net/specs/openid-connect-core-1_0.html',
        kind: 'spec',
        locator: 'Section 3.1 (Authorization Code Flow)',
      },
    ],
    estimatedSeconds: 480,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review.',
      fingerprint: 'b729fa4b6342f2ae',
    },
  },
  {
    id: 'security-identity-011',
    tags: ['jwt', 'resource-server', 'token-validation', 'jwks', 'key-rotation'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'What a resource server checks before it trusts an access token',
    prompt:
      '`orders-api` receives JWT access tokens in the `Authorization: Bearer` header. The configured issuer is `https://id.example.test`, which signs with RS256 and publishes its keys at the `jwks_uri` named in its discovery document. The provider also issues ID tokens and access tokens for other APIs with the same keys.\n\nFrom memory, list the checks `orders-api` performs before it uses any claim, and justify each one. Then say exactly what it does when a token arrives with a `kid` that is not in its cached key set.',
    rubric: [
      {
        id: 'alg',
        text: 'Accepts only algorithms on a configured allow-list (RS256 here), each bound to its key; the header alg can only select within that list and never adds to it; rejects "none"',
        weight: 3,
        level: 'must',
      },
      {
        id: 'key',
        text: 'Takes the key only from the configured key set of the expected issuer, selected by kid; never from jku, x5u or an embedded jwk in the token',
        weight: 3,
        level: 'must',
      },
      {
        id: 'claims',
        text: 'Checks iss for an exact match, aud contains orders-api, exp and nbf with a small bounded clock skew',
        weight: 3,
        level: 'must',
      },
      {
        id: 'unknown-kid',
        text: 'On an unknown kid: at most one rate-limited refetch of the configured key set; if the kid is still unknown, reject with 401; never accept the token, skip verification or try a key from the header',
        weight: 3,
        level: 'must',
      },
      {
        id: 'typ',
        text: 'Checks the token type (typ at+jwt, RFC 9068) or an equivalent claim so that an ID token or a token of another kind is not accepted as an access token',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'authz',
        text: 'Only then authorises: required scope for the endpoint (403 with insufficient_scope if missing) and object-level checks; 401 for any validation failure',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'fail-closed',
        text: 'Makes every check fail closed and use claims only after all checks pass; does not log the token itself',
        weight: 1,
        level: 'senior',
      },
      {
        id: 'operate',
        text: 'Operates it: key set cached with a TTL, metrics on rejections by reason and kid, negative tests in CI for wrong aud, wrong iss, alg none, HS256 and expired tokens',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Lets the alg header choose an algorithm that is not on the configured allow-list, or that does not match the key',
      'Fetches the key from a URL named in the token',
      'Accepts a token whose kid is unknown because the issuer claim looks right',
      'Skips signature verification when the key set cannot be fetched',
      'Treats a valid signature as permission to call this API without an audience check',
    ],
    explanation:
      'Until the signature has been verified, **everything in the token is attacker input**, including the header. The resource server therefore decides from its own configuration which issuer, which keys and which algorithms it trusts, and uses the token only as a lookup key into that configuration.\n\n1. **Parse** the token; reject malformed input.\n2. **Algorithm**: the header `alg` must be on a configured allow-list (RS256 here) and match the algorithm bound to the key; the header can select within the list but never widen it. RFC 8725 requires libraries to let callers specify the allowed algorithms and to use no others, and each key to be used with exactly one algorithm. RFC 9068 requires rejecting `alg: none`.\n3. **Key**: select by `kid` from the cached JWK Set of the configured issuer. RFC 8725 warns that blindly following `jku` or `x5u` enables server-side request forgery and should be limited to allow-listed locations; in practice a resource server uses only the configured `jwks_uri`.\n4. **Signature** with that key and the configured algorithm.\n5. **Type**: where the issuer follows RFC 9068, the `typ` header of a JWT access token must be `at+jwt` (or `application/at+jwt`); this is what stops an ID token, signed by the same keys, from being accepted as an access token. Many providers issue JWT access tokens that do not follow RFC 9068 (`typ: JWT`); then check an equivalent distinguishing claim and rely on a distinct `aud`.\n6. **Claims**: `iss` exactly equals the configured issuer; `aud` contains this API (RFC 7519 requires rejection when `aud` is present and does not name the recipient; RFC 9068 makes `aud` required for JWT access tokens and requires rejecting a token without this API in it); `exp` in the future and `nbf` in the past, with a small leeway for clock skew, "usually no more than a few minutes" per RFC 7519.\n7. **Authorisation**: scopes for the endpoint, then object-level checks. RFC 7519 section 7.2: if any step fails, the JWT must be rejected.\n\n**Unknown `kid`.** A new `kid` usually means the issuer has rotated keys, so the server refetches the key set from the configured `jwks_uri`, once and subject to a rate limit (otherwise random `kid` values become a way to flood the provider). If the key is still not there, the token is rejected with 401. There is no fallback that accepts it.',
    productionImplications:
      'Use the resource-server support of a maintained framework and read what it checks by default: issuer, signature and expiry usually are; audience and type often have to be configured. Emit a metric for every rejection with its reason and kid, so that a rotation problem shows up as "unknown kid k2" rather than as a vague rise in 401s. Keep the clock skew small and the hosts synchronised. Put the negative cases in automated tests: wrong audience, wrong issuer, alg none, HS256 signed with the public key, an ID token, an expired token, an unknown kid.',
    misconceptions: [
      {
        claim: 'If the signature is valid, the token is good for this API.',
        correction:
          'The signature says who issued it. Audience and type say whether it was issued as an access token for this API; both must be checked.',
      },
      {
        claim: 'When the kid is unknown, it is safer to fetch the key from the jku header than to fail the request.',
        correction:
          'The jku header is chosen by whoever made the token. An attacker points it at their own key set. Refetch only the configured key set, then reject.',
      },
      {
        claim: 'Expiry is checked exactly to the second, so clock skew does not matter.',
        correction:
          'Servers disagree about time. RFC 7519 allows a small leeway; without one, tokens fail at random near nbf and exp, and with a large one expired tokens live on.',
      },
    ],
    modelAnswer:
      "Nothing in the token is trusted until the signature is checked, so everything comes from configuration. First I parse it and check the algorithm against an allow-list: RS256 only, bound to the key, and never none. The header may only pick within that list; letting it widen the list enables algorithm confusion. Then I look up the key by kid in the cached key set from the configured issuer's jwks_uri, never from jku, x5u or an embedded key, and verify the signature. Next the type: if the provider follows RFC 9068, a JWT access token carries typ at+jwt, which keeps its ID tokens, signed with the same keys, from being accepted here; otherwise I check an equivalent claim and rely on a distinct audience. Then the claims: iss exactly equals our issuer, aud contains orders-api so tokens for other APIs are refused, exp and nbf with a skew of a minute or so. Any failure means 401. Only then do I authorise: the scope for the endpoint, giving 403 if it is missing, and the object-level check.\n\nIf the kid is unknown, it is probably a key rotation, so I refetch the configured key set once, rate-limited so random kids cannot hammer the provider. If the kid is still not found, the token is rejected with 401. I never accept it, never skip verification and never take a key from the token, and I count these rejections by kid so a broken rotation is visible.",
    followUps: [
      {
        prompt: "The identity provider's key set endpoint is down for ten minutes. What does orders-api do?",
        difficulty: 'advanced',
        keyPoints: [
          'Keeps using the cached key set; tokens signed with known keys still validate',
          'Tokens with an unknown kid are rejected, not accepted',
          'Serves the cache beyond its TTL while refresh fails, within a bound, rather than discarding it',
          'Alerts on refresh failures',
        ],
        modelAnswer:
          'It keeps validating with the key set it already has, because nothing about those keys changed. A sensible cache keeps serving the last good key set past its TTL while refreshes fail, up to a bound, and raises an alert. Tokens whose kid is not in the cache are rejected with 401 until the endpoint is back: an outage of the key set endpoint must never become a reason to skip verification.',
      },
      {
        prompt: 'Why is the type check needed when the audience check already exists?',
        difficulty: 'expert',
        keyPoints: [
          'An ID token is addressed to a client: its aud is the client_id',
          'If an API and a client share an identifier, or an API accepts several audiences, the audience check alone may pass',
          'Explicit typing (RFC 8725, RFC 9068) makes the kind of token part of what is signed and checked',
          'Defence in depth against token confusion between different JWT uses from the same issuer',
        ],
        modelAnswer:
          "The audience check stops most confusion, but it depends on identifiers never overlapping. An ID token's audience is the client id; if an API was registered with the same identifier as a client, or accepts a list of audiences, an ID token could pass. Explicit typing makes the kind of token part of the signed header: RFC 9068 requires access tokens to carry typ at+jwt and resource servers to reject other values, and RFC 8725 recommends explicit typing for new JWT uses. It is a cheap second barrier against using one kind of token where another is expected.",
      },
    ],
    prerequisites: ['JWT structure', 'Digital signatures', 'OAuth 2.0 access tokens'],
    versions: [],
    references: [
      {
        title: 'RFC 8725: JSON Web Token Best Current Practices',
        url: 'https://www.rfc-editor.org/rfc/rfc8725',
        kind: 'spec',
        locator: 'Sections 3.1, 3.8, 3.9, 3.10 and 3.11',
      },
      {
        title: 'RFC 7519: JSON Web Token (JWT)',
        url: 'https://www.rfc-editor.org/rfc/rfc7519',
        kind: 'spec',
        locator: 'Sections 4.1.3-4.1.5 and 7.2',
      },
      {
        title: 'RFC 9068: JWT Profile for OAuth 2.0 Access Tokens',
        url: 'https://www.rfc-editor.org/rfc/rfc9068',
        kind: 'spec',
        locator: 'Sections 2.1 and 4',
      },
      {
        title: 'RFC 7517: JSON Web Key (JWK)',
        url: 'https://www.rfc-editor.org/rfc/rfc7517',
        kind: 'spec',
        locator: 'Section 4.5 (kid) and 5 (JWK Set)',
      },
      {
        title: 'OpenID Connect Core 1.0 incorporating errata set 2, section 10.1.1 Rotation of Asymmetric Signing Keys',
        url: 'https://openid.net/specs/openid-connect-core-1_0.html',
        kind: 'spec',
      },
    ],
    estimatedSeconds: 420,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review.',
      fingerprint: '223c568820e34808',
    },
  },
  {
    id: 'security-identity-012',
    tags: ['key-rotation', 'jwks', 'incident-response', 'caching', 'jwt'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Users get 401 on some instances after a signing key rotation',
    prompt:
      'The in-house `auth-service` signs access tokens (RS256, 15-minute lifetime) and publishes its public keys as a JWK Set. Twelve `orders-api` instances validate tokens locally. Each instance caches the key set for 60 minutes and refetches it only when its cache expires; the instances started at different times, so their caches expire at different minutes.\n\nA scheduled rotation was released at 10:00. The exhibit shows what happened.\n\nDiagnose the incident: why did only some requests fail, why did the failures fade out slowly, and why was there a second kind of failure? Then state the procedure that rotates a signing key without rejecting valid tokens, and what you would do right now, at 10:20. The on-call engineer suggests "accept tokens with an unknown kid for the next hour"; respond to that too.',
    exhibits: [
      {
        id: 'timeline',
        kind: 'table',
        title: 'Rotation timeline (times are on the same day)',
        columns: ['Time', 'Event'],
        rows: [
          [
            '09:00-09:59',
            'Each orders-api instance last refreshed its key set at some minute in this hour. The key set contained only k1.',
          ],
          [
            '10:00',
            'Release: auth-service adds k2 to the key set and signs every new token with k2 from the same moment.',
          ],
          [
            '10:01',
            '401 rate on orders-api jumps from 0.1% to 61%. Logs on most instances: "no key found for kid=k2".',
          ],
          ['10:05', 'Release step 2: k1 is removed from the key set as "cleanup".'],
          [
            '10:06-10:15',
            'A few instances that refreshed after 10:05 log "no key found for kid=k1" for tokens issued before 10:00.',
          ],
          ['10:20', '401 rate 38% and falling in steps.'],
          ['10:58', '401 rate back to 0.1%.'],
        ],
        caption: 'Token lifetime 15 minutes; key set cache TTL 60 minutes; no refetch on unknown kid.',
      },
    ],
    rubric: [
      {
        id: 'cause',
        text: "Identifies the cause: signing with k2 started before the verifiers' caches could contain it; each instance recovered only when its own cache expired, so the error rate fell in steps over up to 60 minutes",
        weight: 3,
        level: 'must',
      },
      {
        id: 'old-key',
        text: 'Explains the second failure: k1 was removed while tokens signed with it were still valid (up to 10:15), so instances that refreshed after 10:05 rejected them',
        weight: 2,
        level: 'must',
      },
      {
        id: 'procedure',
        text: 'Gives the overlap procedure: publish k2; wait at least the longest verifier cache TTL; sign with k2; keep k1 published until the longest-lived k1 token has expired, plus skew; then remove k1',
        weight: 3,
        level: 'must',
      },
      {
        id: 'reject-unknown',
        text: 'Rejects the suggestion: a token whose key cannot be found is never accepted, and verification is never skipped or delegated to a key named in the token',
        weight: 3,
        level: 'must',
      },
      {
        id: 'refetch',
        text: 'Adds a verifier fix: on an unknown kid, one rate-limited refetch of the configured key set before rejecting, which would have shortened this incident without weakening verification',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'mitigate',
        text: 'Proposes a working mitigation at 10:20: keeps signing with k2 and forces every instance to refetch the current key set (rolling restart or cache flush); does not switch back to k1 without a forced refetch, which would break the instances that cached only k2',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'monitor',
        text: 'Adds monitoring: rejections by reason and kid, alerting on unknown-kid rejections, and a check that all verifiers have the new key before signing switches',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'compromise',
        text: 'Distinguishes this scheduled rotation from a compromised key, where removing the key at once and cutting sessions is the correct, accepted cost',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Accepts tokens with an unknown kid, or skips signature verification, to stop the errors',
      'Fetches keys from a jku or x5u URL in the token to find k2',
      'Blames clients and asks users to log in again without fixing the order of the steps',
      'Proposes a shorter cache TTL as the only fix, still switching signing at the moment of publishing',
      'Removes old keys immediately in every rotation, scheduled or not',
    ],
    explanation:
      '**What happened.** A verifier can only check a k2 signature if its cached key set contains k2. At 10:00 no instance had refreshed since k2 was published, yet every new token was signed with k2. Each instance recovered only when its own 60-minute cache expired, which is why the error rate fell in steps and ended at 10:58. Requests that happened to reach a refreshed instance worked, which made the failure look random.\n\n**The second failure.** Tokens signed with k1 just before 10:00 were valid until 10:15. Removing k1 at 10:05 meant that any instance refreshing after 10:05 had k2 but no k1 and rejected those tokens.\n\n**The procedure.** Rotation is an overlap, ordered by the two time constants of the system, the verifier cache TTL and the token lifetime:\n\n1. Publish k2 in the key set while still signing with k1.\n2. Wait at least the longest cache TTL of any verifier, with a margin, so that every verifier has k2.\n3. Start signing with k2.\n4. Keep k1 published until the longest-lived token signed with k1 has expired, plus clock skew.\n5. Remove k1.\n\nOpenID Connect Core section 10.1.1 describes publishing keys in the JWK Set at `jwks_uri`, signalling the signing key with `kid`, refetching the set on an unfamiliar `kid` and keeping retired keys for a while. It lets the signer switch at its discretion and relies on that refetch. The wait for the cache TTL is the extra step that protects verifiers that do not refetch, such as these instances.\n\n**Verifier side.** On an unknown `kid`, refetch the configured key set once, with a rate limit, then reject if the key is still missing. That alone would have shortened this incident to seconds, but it does not replace the ordering: an issuer cannot rely on every verifier implementing it.\n\n**The suggestion.** Accepting tokens with an unknown `kid` means accepting tokens nobody can verify, which is the same as accepting forged ones. It is never an option, whatever the outage.\n\n**Right now (10:20).** Every token signed with k1 was issued before 10:00 and expired by 10:15 (10:17 with skew), so no valid k1 token remains. The fix is to keep signing with k2 and force every instance to refetch the current key set, by a rolling restart or a cache flush; republishing k1 is unnecessary. Switching signing back to k1 would not end the incident: instances that refreshed after 10:05 cache only k2, do not refetch on an unknown kid, and would reject every new k1 token until their next cache expiry. Then fix the procedure for the next rotation. (At 10:58 the incident has already ended on its own.)\n\n**A compromised key is different.** If k1 had been stolen, removing it at once would be correct, and the sessions that break are the accepted cost of stopping forged tokens.',
    productionImplications:
      "Automate rotation as a state machine with the waits derived from configuration (maximum cache TTL across verifiers, maximum token lifetime, skew) instead of a runbook someone executes from memory. Many identity providers publish the next key well before it is used; check whether yours does and what your verifiers' cache TTLs are, including third-party consumers you do not control. Count rejections by reason and kid on every verifier and alert on unknown-kid rejections; after publishing a key, confirm that verifiers report it before signing switches. Rehearse emergency rotation separately, because its rules are the opposite: speed over continuity.",
    misconceptions: [
      {
        claim:
          'Publishing the new key and signing with it in the same release is safe because the key is in the key set.',
        correction:
          'The key set is cached by every verifier. A key is usable only after every cache that matters has refreshed, which takes up to the cache TTL.',
      },
      {
        claim: 'The old key can be removed as soon as the new one is used for signing.',
        correction:
          'Tokens already signed with the old key stay valid until they expire. Remove the old key only after the longest of them has expired.',
      },
      {
        claim: 'Refetching on an unknown kid makes the waiting period unnecessary.',
        correction:
          'It helps verifiers that implement it, within its rate limit. The issuer still has to publish first, because it cannot know that every verifier refetches.',
      },
    ],
    modelAnswer:
      'The root cause is the order of the steps. At 10:00 the service started signing with k2 at the same moment it published k2, but every orders-api instance had a cached key set with only k1 and would not refetch until its 60-minute cache expired. So each instance rejected k2 tokens until its own cache refreshed; requests that hit already refreshed instances worked, which is why it looked partial, and the error rate fell in steps until the last cache expired at about 10:58. The second failure came from removing k1 at 10:05: tokens signed with k1 before 10:00 were valid until 10:15, and instances that refreshed after 10:05 no longer had the key for them.\n\nRight now, at 10:20, every k1 token has already expired, so I would keep signing with k2 and force every instance to refetch the key set with a rolling restart; k1 is no longer needed. Switching back to k1 would just move the outage to the instances that cached only k2 after 10:05. The procedure is: publish k2 while still signing with k1; wait at least the longest cache TTL of any verifier, plus a margin; start signing with k2; keep k1 published until the last token signed with it has expired, plus clock skew; then remove k1. On the verifier side, an unknown kid should trigger one rate-limited refetch of the configured key set, and if the key is still not there, the token is rejected.\n\nTo the on-call suggestion: no. A token whose key we cannot find is a token we cannot verify, and accepting it means accepting forgeries. I would add metrics on rejections by kid and an alert on unknown-kid rejections, and automate the rotation with the waits computed from configuration. If k1 had been compromised, the answer would be different: remove it immediately and accept that sessions break.',
    followUps: [
      {
        prompt: 'The signing key k1 is found in a public repository. How does the procedure change?',
        difficulty: 'advanced',
        keyPoints: [
          'Treat every token signed with k1 as possibly forged',
          'Remove k1 from the key set at once and start signing with a new key without waiting',
          'Accept that sessions break; make verifiers refetch now (restart or forced refresh) instead of waiting for TTLs',
          'Revoke refresh tokens or sessions as needed, look for misuse in logs, fix how the key leaked',
        ],
        modelAnswer:
          'Then continuity is no longer the goal. Anyone who holds k1 can mint valid-looking tokens, so I remove k1 from the key set immediately and sign with a new key at once, without the overlap. I force the verifiers to refetch now, by restart or a cache flush, rather than waiting for TTLs, and accept that users must sign in again. I revoke sessions and refresh tokens issued around the exposure if they could have been obtained with forged tokens, search the logs for tokens signed with k1 that do not match issued ones, and fix the leak itself: the key should have been in a KMS or HSM and never in a repository.',
      },
      {
        prompt:
          "Your API is one of forty consumers of the provider's key set, several run by partners. How does the provider choose the waiting time before signing with a new key?",
        difficulty: 'expert',
        keyPoints: [
          'The wait must cover the slowest verifier, which the provider does not control',
          'Publish the cache policy (Cache-Control on the key set) and the rotation schedule',
          'Publish the next key long before use, for example days, so that any reasonable cache has it',
          'Observe: log which clients fetched the key set since publication, and watch for rejections reported by consumers',
        ],
        modelAnswer:
          'The waiting time has to cover the slowest verifier, and with partners the provider cannot see their caches. So it makes the slowest case explicit: it serves the key set with a Cache-Control lifetime that states the intended cache period, documents the rotation schedule, and publishes the next key much earlier than any cache lifetime, days rather than minutes. It can also watch the key set endpoint to see which consumers have fetched since the new key appeared. Then the switch is boring, because by the time signing changes, every verifier that follows the published policy already has the key.',
      },
    ],
    prerequisites: ['JWT signatures', 'JWK Sets', 'Caching with a TTL'],
    versions: [],
    references: [
      {
        title: 'OpenID Connect Core 1.0 incorporating errata set 2, section 10.1.1 Rotation of Asymmetric Signing Keys',
        url: 'https://openid.net/specs/openid-connect-core-1_0.html',
        kind: 'spec',
      },
      {
        title: 'RFC 7517: JSON Web Key (JWK)',
        url: 'https://www.rfc-editor.org/rfc/rfc7517',
        kind: 'spec',
        locator: 'Section 4.5: kid used to choose among keys during key rollover',
      },
      {
        title: 'RFC 8725: JSON Web Token Best Current Practices',
        url: 'https://www.rfc-editor.org/rfc/rfc8725',
        kind: 'spec',
        locator: 'Section 3.10: do not blindly follow jku or x5u',
      },
      {
        title: 'OWASP Secrets Management Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Rotation and revocation; immediate revocation of exposed keys',
      },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review.',
      fingerprint: 'c68cca1b316c3443',
    },
  },
  {
    id: 'security-identity-013',
    tags: ['multi-tenancy', 'tenant-isolation', 'row-level-security', 'caching', 'negative-testing'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Reviewing a multi-tenant invoicing design for isolation leaks',
    prompt:
      'You review the design of a B2B invoicing service used by about 2,000 companies (tenants). The design document says:\n\n1. The single-page app sends `X-Tenant-Id` with every request. Access tokens identify the user only. A user may belong to several tenants.\n2. Repositories expose `findById(id)`. Controllers add `AND tenant_id = ?` "where the data is sensitive".\n3. Invoice numbers are chosen by customers and protected by `UNIQUE (invoice_number)`.\n4. Redis caches `invoice:{id}` and the monthly dashboard under `dashboard:{yyyy-mm}`.\n5. "Export to CSV" puts `{ "invoiceIds": [...], "email": "..." }` on a shared queue; a worker loads the invoices by id with a service account and mails the file.\n6. Search uses one OpenSearch index `invoices`; the UI adds the tenant filter to the query it sends.\n7. Request bodies are logged in full. Each tenant\'s administrators may view logs in the log platform filtered by the `tenant` field, which is taken from `X-Tenant-Id`.\n8. Invoice PDFs are stored as `invoices/{invoiceId}.pdf` in one bucket; the app hands out presigned URLs valid for seven days.\n9. PostgreSQL row-level security is planned "as a safety net": the app connects as `invoicing`, the role that owns the tables, and runs `SET app.tenant_id = ...` at the start of each request on its pooled connections.\n10. Rate limits are per IP address; one tenant\'s nightly bulk import slows every other tenant.\n\nFind at least four places where one tenant can see or affect another tenant\'s data. For each, propose a **structural** control, one that does not depend on every developer remembering a filter. Then describe the negative tests you would require.',
    rubric: [
      {
        id: 'tenant-source',
        text: 'Derives the tenant from the authenticated principal (a token claim or a membership check for the selected tenant), treating X-Tenant-Id only as a selector that is verified server-side',
        weight: 3,
        level: 'must',
      },
      {
        id: 'leaks',
        text: 'Names at least four distinct leak places from the design with the mechanism of each (for example missing filters, global cache key, untenanted job payload, client-side search filter, global unique constraint, guessable object keys)',
        weight: 3,
        level: 'must',
      },
      {
        id: 'controls',
        text: "Gives a structural control for each: tenant-scoped repositories, tenant in every cache key plus authorisation before use, tenant in job payloads from the producer's verified context and re-checked by the worker, a server-enforced search filter or per-tenant index or alias, tenant-prefixed object keys with short-lived URLs issued after authorisation",
        weight: 3,
        level: 'must',
      },
      {
        id: 'negative-tests',
        text: "Requires negative tests that act as tenant A and try to read, update, list, search, export and download tenant B's data, expecting a refusal and no data, through the real API, role and pooled connections",
        weight: 3,
        level: 'must',
      },
      {
        id: 'rls',
        text: 'Fixes the RLS plan: the table owner bypasses RLS unless FORCE ROW LEVEL SECURITY, so use a non-owner role without BYPASSRLS; set the tenant per transaction with SET LOCAL, not per session on a pool; add WITH CHECK for writes; notes that the request role can change the setting itself, so RLS catches forgotten filters, not injection or compromised code',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'uniqueness',
        text: 'Changes UNIQUE (invoice_number) to UNIQUE (tenant_id, invoice_number), explaining the existence leak and the cross-tenant denial',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'limits',
        text: 'Adds per-tenant limits on requests, concurrency and queue work so that one tenant cannot starve the others',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'logs',
        text: 'Fixes logging: tenant field from the verified context, no full bodies with personal data, tenant administrators limited to their own events',
        weight: 1,
        level: 'senior',
      },
      {
        id: 'inventory',
        text: 'Makes isolation checkable: an inventory of tenant-scoped tables, caches, topics and indexes, and automated checks (for example every tenant table has RLS enabled, forced and a policy) in CI',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Accepts X-Tenant-Id as the tenant because the user is authenticated',
      'Relies on the UI to add the tenant filter to search or queries',
      'Treats row-level security as sufficient while the application connects as the table owner',
      'Proposes code review as the only control against missing tenant filters',
      'Considers random UUIDs a substitute for authorisation checks',
    ],
    explanation:
      "Tenant isolation fails wherever data is reached by a key that does not include the tenant, or where the tenant comes from something the client controls. The design has both problems in many places.\n\n- **Tenant source (1, 7).** The header is chosen by the client. A user of tenant A sends `X-Tenant-Id: B`. The OWASP Multi-Tenant Security cheat sheet says client-supplied tenant identifiers are only selectors that need server-side verification. Control: resolve the tenant from the token and check membership for the selected tenant in middleware, then carry it in a request-scoped context.\n- **Queries (2).** Filters added \"where sensitive\" will be forgotten somewhere. Control: repositories that require the tenant context for every method (`findById(tenant, id)` or a scoped repository built per request), with RLS underneath as a second layer.\n- **Uniqueness (3).** A global unique key tells tenant A that tenant B already used a number, and lets A block B's numbering. Control: `UNIQUE (tenant_id, invoice_number)`. PostgreSQL documents that unique checks bypass row security, so RLS does not hide this.\n- **Cache (4).** `dashboard:{yyyy-mm}` is shared by all tenants: whoever loads it first decides what everyone sees. Control: tenant in every key of tenant-scoped values, and authorisation before serving a cached object.\n- **Queue and job (5).** The worker trusts ids in a message and reads with a broad service account. Control: tenant and requesting user in the payload, set by the producer from its verified context; the worker re-establishes the tenant context and re-authorises before loading.\n- **Search (6).** A filter added by the UI is a client control. Control: the server adds a mandatory tenant filter, or uses per-tenant indexes or filtered aliases.\n- **Logs (7).** Full bodies leak personal data, and the tenant field is client-chosen, so tenant administrators can be shown other tenants' events.\n- **Object storage (8).** Keys without a tenant prefix and week-long presigned URLs: a URL that leaks keeps working. Control: tenant-prefixed keys, URLs issued only after authorisation, with minutes of validity.\n- **RLS plan (9).** The owner role bypasses RLS unless the table has `FORCE ROW LEVEL SECURITY`, and a session-level `SET` on a pooled connection is inherited by the next request. Control: a non-owner request role without `BYPASSRLS`, `SET LOCAL` in each transaction, `USING` and `WITH CHECK` policies. The owner bypass and the session-level leak were observed on PostgreSQL 17.2 (docs/verification/part7/tenant-rls.md). The setting is not secret: any SQL the request role runs can change it, so RLS of this kind protects against missing filters, not against injection or compromised code. Combine it with parameterised queries and least-privilege roles; for a stronger boundary use per-tenant roles, or a separate schema or database.\n- **Noisy neighbour (10).** Per-IP limits do not reflect tenants. Control: per-tenant limits for requests, concurrency and queued work.\n\n**Negative tests** prove the boundary: with two seeded tenants, act as A and attempt every read, write, list, search, export and download of B's objects, expecting 404 or 403 and no B data, running through the same role and pooled connections the application uses.",
    productionImplications:
      'Isolation regressions arrive with new features: a new cache, a new topic, a new index. Keep an inventory of tenant-scoped stores and make adding one require its isolation control and its negative test. Check deployed reality, not only configuration: the database role the application actually uses, whether every tenant table has RLS enabled and forced (pg_class and pg_policies), and whether cache keys contain the tenant. Alert on cross-tenant denials, which show both bugs and probing. Decide per data class whether shared tables are enough or whether some tenants need their own schema or database.',
    misconceptions: [
      {
        claim: 'Random UUIDs make cross-tenant access practically impossible.',
        correction:
          'Identifiers leak through URLs, logs, exports and support tickets. Unguessable ids reduce enumeration; they do not replace an authorisation check.',
      },
      {
        claim: 'Row-level security makes application-level tenant filters unnecessary.',
        correction:
          'RLS is a second layer. It is bypassed by owners and BYPASSRLS roles, does not cover caches, queues, search or files, and does not hide unique-constraint violations.',
      },
      {
        claim: 'Once the user is authenticated, the tenant header can be trusted.',
        correction:
          "Authentication says who the user is, not which tenants they belong to. The selected tenant must be checked against the user's memberships on the server.",
      },
    ],
    modelAnswer:
      "The root problem is that the tenant comes from a header the client sets, and much of the data is reached by keys without a tenant. I would fix the source first: middleware resolves the user from the token, checks that the user is a member of the tenant selected in X-Tenant-Id, and stores the tenant in a request-scoped context that everything else reads.\n\nThen the leaks. Queries: filters added \"where sensitive\" will be missed, so repositories take the tenant from that context on every method. Uniqueness: the global unique number lets one tenant learn about and block another's numbers, so it becomes unique per tenant. Cache: the dashboard key has no tenant, so tenants can see each other's dashboards; every tenant-scoped key gets the tenant, and objects are authorised before they are served. Export job: the worker loads ids from a message with a broad account, so the producer puts the tenant and user into the payload from its verified context and the worker re-checks before loading. Search: the tenant filter must be added on the server, or each tenant gets its own index or alias. Files: tenant-prefixed keys and presigned URLs issued after an authorisation check, valid for minutes. Logs: tenant field from the verified context and no full bodies.\n\nThe RLS plan does not work as written: the owner role bypasses RLS unless the table is forced, and a session-level SET on a pool leaks into the next request. I would use a non-owner role, FORCE ROW LEVEL SECURITY, SET LOCAL per transaction and policies with WITH CHECK, knowing that this catches a forgotten filter but not injected SQL, which could set another tenant itself. Per-tenant rate and concurrency limits fix the noisy neighbour.\n\nFinally negative tests: with two tenants seeded, act as tenant A and try to read, change, list, search, export and download tenant B's data through the real API and connection pool, and expect refusals and no B data.",
    followUps: [
      {
        prompt:
          'How would you test that the database layer cannot leak even if a developer forgets the repository and writes raw SQL?',
        difficulty: 'advanced',
        keyPoints: [
          'Integration tests run as the real request role, through the pool',
          'Run a raw SELECT without any tenant filter after setting tenant A and assert that no B rows come back',
          'Run with no tenant set and assert zero rows (fail closed)',
          'Assert in CI that every tenant table has relrowsecurity and relforcerowsecurity and at least one policy, and that the role is not superuser or BYPASSRLS',
        ],
        modelAnswer:
          'I would test the second layer on its own. Integration tests connect as the real request role through the real pool, set tenant A with SET LOCAL in a transaction, and run raw queries with no tenant filter against every tenant table: no row of tenant B may come back, and inserting or moving a row into tenant B must fail. The same query with no tenant set must return nothing. A schema check in CI reads pg_class and pg_policies to make sure every tenant table has RLS enabled and forced and has a policy, and pg_roles to make sure the request role is neither superuser nor BYPASSRLS. Then a forgotten filter in raw SQL is still caught by the database.',
      },
      {
        prompt: 'Three large tenants ask for their own database. What do you gain and what does it cost?',
        difficulty: 'expert',
        keyPoints: [
          'Stronger boundary: separate credentials and network access, separate backups, restore and deletion per tenant, no noisy neighbour on the database',
          'Cost: more databases to migrate, monitor and back up; routing by tenant; cross-tenant reporting needs a pipeline',
          'A hybrid model is common: shared tables for small tenants, dedicated databases for large or regulated ones',
          'Isolation outside the database (caches, queues, search, files) still has to be solved',
        ],
        modelAnswer:
          'A database per tenant gives the strongest boundary the database can offer: separate credentials and network access, backups and restores per tenant, deletion by dropping a database, and no noisy neighbour at the database level. It costs operations: every migration runs on every database, monitoring and backups multiply, requests must be routed to the right database, and reporting across tenants needs a pipeline. So I would use a hybrid: shared tables with RLS for the many small tenants, dedicated databases for the three large or regulated ones, with tenant routing in one place. And I would remind them that caches, queues, search and files still need their own isolation in either model.',
      },
    ],
    prerequisites: ['Authentication and authorization', 'Object-level authorization', 'Caching and message queues'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '17',
        note: 'RLS bypass by owners without FORCE, SET LOCAL scope and unique-constraint behaviour verified on 17.2; see docs/verification/part7/tenant-rls.md.',
      },
    ],
    references: [
      {
        title: 'OWASP Multi-Tenant Security Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'OWASP Authorization Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
        kind: 'official',
        locator:
          'Deny by default; validate permissions on every request; create unit and integration test cases for authorization logic',
      },
      {
        title: 'PostgreSQL 17 documentation: Row Security Policies',
        url: 'https://www.postgresql.org/docs/17/ddl-rowsecurity.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review. RLS reproduced on PostgreSQL 17.2; BYPASSRLS and no-policy deny not executed.',
      fingerprint: 'a9db61a97cbb52b4',
    },
  },
  {
    id: 'security-identity-014',
    tags: ['secret-rotation', 'zero-downtime', 'envelope-encryption', 'kms', 'api-keys'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'Rotating a database password, an API key and a master key',
    prompt:
      'Answer from memory, step by step.\n\n1. Twenty instances of a service connect to PostgreSQL with a password delivered by a secret manager. How do you rotate it without a single failed request?\n2. A payment provider allows two active API keys per account. How do you rotate the key?\n3. Your data is protected with envelope encryption: each record has a data key, stored wrapped (encrypted) by a master key in a KMS. The master key gets a new version. What happens to the existing data, what do you do about it, and when may the old master key version be disabled?',
    rubric: [
      {
        id: 'two-valid',
        text: 'Uses two valid credentials at once: never changes the credential that is in use; creates a second database user or a second key first',
        weight: 3,
        level: 'must',
      },
      {
        id: 'order',
        text: 'Orders the steps: create the new credential, deliver it to all consumers (rollout or reload), verify that nothing uses the old one, then revoke it',
        weight: 3,
        level: 'must',
      },
      {
        id: 'rewrap',
        text: 'Explains that existing wrapped data keys stay readable while the old master key version is enabled; to retire the old version, re-wrap each data key (unwrap with the old version, wrap with the new one, inside the KMS where supported); the data itself is not re-encrypted',
        weight: 3,
        level: 'must',
      },
      {
        id: 'disable-old',
        text: 'Keeps the old master key version enabled until every wrapped data key (including backups) has been re-wrapped, and checks this before disabling it',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'verify',
        text: "Names how to verify the old credential is unused: database session view and login logs, the provider's last-used information, error rates after disabling first",
        weight: 2,
        level: 'senior',
      },
      {
        id: 'pool',
        text: 'Notes that pooled connections opened with the old password stay open; a maximum connection lifetime retires them before the old user is removed',
        weight: 1,
        level: 'senior',
      },
      {
        id: 'compromise',
        text: 'Distinguishes compromise: if a data key or the data was exposed, re-wrapping is not enough and the data must be re-encrypted under new data keys',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Changes the password of the database user in use and restarts all instances at once',
      'Revokes the old key before checking that no consumer still uses it',
      'Re-encrypts all data when only the master key was rotated on schedule',
      'Claims existing data becomes unreadable the moment the master key gets a new version',
      'Disables the old master key version as soon as the new one exists',
    ],
    explanation:
      "**The rule for any shared credential:** for a while, both the old and the new one must be valid. A credential that is changed in place breaks every consumer that has not yet received the new value.\n\n1. **Database password.** Create a second database user (or a second password where the database supports two) with the same grants. Store its credentials in the secret manager. Roll the instances or let them reload, so that new connections use the new user. Existing pooled connections stay authenticated as before, so wait until the pool's maximum lifetime has retired them. Check the database's session view and login logs for the old user; when nothing uses it, disable it, watch for errors, then drop it. Alternating between two users makes this repeatable.\n2. **API key.** Create the second key, deploy it to all consumers, confirm through the provider's usage information and your own logs that only the new key is used, then revoke the old key. The OWASP Secrets Management cheat sheet describes this dual-credential pattern: introduce the new credential, migrate consumers during a bounded overlap, then revoke.\n3. **Master key rotation.** A data key encrypts the record; the master key only wraps the data key. After the master key gets a new version, new data keys are wrapped with it. **Nothing happens to existing data**: its wrapped data keys stay readable as long as the old version is enabled, and many KMS products keep old versions for exactly that reason. Re-wrapping is needed when you want to **retire or disable the old version**, or when that version is suspected compromised: each wrapped data key is unwrapped with the old version and wrapped with the new one, inside the KMS where it offers such an operation. The data itself is untouched. Only when every wrapped key, including those in backups that must remain readable, is re-wrapped may the old version be disabled.\n\n**Compromise changes the plan.** If a data key or the plaintext was exposed, re-wrapping protects nothing: the data must be re-encrypted under new data keys. If credentials leaked, revocation is immediate, even if it costs an outage.",
    productionImplications:
      'Rotation that is never practised fails when it is urgent. Automate both credential rotations on a schedule, with the verification step as a gate, and alert when an old credential is still used after the overlap. Make applications reload credentials without a redeploy where possible, and set connection pool lifetimes shorter than the overlap. For envelope encryption, store the master key version with each wrapped data key so that a background job can find and re-wrap the old ones, and track its progress as a metric before you disable anything.',
    misconceptions: [
      {
        claim: 'Rotating the master key means re-encrypting all the data.',
        correction:
          'Existing data stays readable while the old version is enabled. Only the wrapped data keys are re-encrypted, and only when the old version is to be retired or is compromised. That is the point of envelope encryption: rotation touches small keys, not terabytes.',
      },
      {
        claim: 'Restarting the service is enough to rotate a credential.',
        correction:
          'A restart only changes what the service uses. The old credential stays valid until it is revoked at the database or provider.',
      },
    ],
    modelAnswer:
      "All three follow the same idea: overlap, then remove. For the database, I never change the password of the user in use. I create a second user with the same grants, put its credentials into the secret manager and roll the instances, so new connections use the new user. Pooled connections opened with the old user stay open until the pool's maximum lifetime retires them, so I wait for that, then check the database's session view and login logs. When the old user has no sessions, I disable it, watch errors, and later drop it or keep it for the next rotation.\n\nFor the API key it is the same: create the second key, deploy it everywhere, confirm through the provider's usage data and our logs that only the new key is used, then revoke the old one.\n\nFor the master key, the data is encrypted with data keys and only the data keys are wrapped by the master key. New data keys get wrapped with the new version, and existing data stays readable as long as the old version is enabled. To retire the old version, I re-wrap the existing data keys: unwrap each with the old version and wrap it with the new one, inside the KMS if it supports that. The data is never re-encrypted. I keep the old version enabled until every wrapped key, including in backups we must be able to read, has been re-wrapped, and only then disable it. If a data key itself had leaked, re-wrapping would not help; that data would need new data keys.",
    followUps: [
      {
        prompt: 'The database supports only one password per user and you cannot create a second user. What now?',
        difficulty: 'advanced',
        keyPoints: [
          'There is no true overlap; existing connections survive, new ones fail until consumers have the new value',
          'Make consumers able to pick up the new value quickly and retry authentication failures',
          'Change the password and push the new value in one coordinated step; test the pending value first',
          'Push for a model with two users or dynamic credentials',
        ],
        modelAnswer:
          'Then there is no real overlap, and the goal is to make the gap as short and harmless as possible. Existing connections keep working after the password change, so only new connections are at risk. I would make the consumers read the secret at connection time and retry an authentication failure after re-reading it, then change the password and update the secret in one automated step, testing the new value before promoting it, as the OWASP cheat sheet advises. And I would treat this as a reason to move to two alternating users or to dynamic credentials.',
      },
    ],
    prerequisites: ['Secrets managers', 'Connection pools', 'Envelope encryption'],
    versions: [],
    references: [
      {
        title: 'OWASP Secrets Management Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Section 2.4.1 (rotation patterns, dual-credential overlap) and 9.2 Remediation',
      },
    ],
    estimatedSeconds: 360,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review. KMS behaviour from knowledge only.',
      fingerprint: 'd394cdfbcbfee60a',
    },
  },
  {
    id: 'security-identity-015',
    tags: ['multi-tenancy', 'tenant-isolation', 'row-level-security', 'data-modelling'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Choosing a tenant storage model and making it hold',
    prompt:
      'A SaaS product has about 2,000 small tenants and three large tenants in a regulated industry. The large tenants want their data restorable and deletable on their own, and one of them generates as much load as all small tenants together.\n\nFrom memory: compare a shared table with a tenant column, a schema per tenant and a database per tenant. Recommend a model for this mix. Then explain what has to be true for PostgreSQL row-level security to protect the shared tables: which roles bypass it, how the tenant reaches the policy on pooled connections, and what policies must say about writes.',
    rubric: [
      {
        id: 'compare',
        text: 'Compares the three models on isolation strength, operational cost (migrations, backups, connections), per-tenant restore and deletion, and noisy-neighbour risk',
        weight: 3,
        level: 'must',
      },
      {
        id: 'recommend',
        text: 'Recommends a model for the stated mix (typically shared tables for small tenants and dedicated databases for the large ones) and justifies it',
        weight: 2,
        level: 'must',
      },
      {
        id: 'bypass',
        text: 'States that superusers and BYPASSRLS roles always bypass RLS and table owners bypass it unless FORCE ROW LEVEL SECURITY; the application uses a non-owner role',
        weight: 3,
        level: 'must',
      },
      {
        id: 'set-local',
        text: 'Sets the tenant per transaction (SET LOCAL or set_config with is_local true) so that it does not survive on a pooled connection, and makes a missing tenant match no rows',
        weight: 3,
        level: 'must',
      },
      {
        id: 'with-check',
        text: 'Uses WITH CHECK (or a policy whose USING also applies to writes) so rows cannot be inserted into or moved to another tenant',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'second-layer',
        text: 'Positions RLS as a second layer behind tenant-scoped repositories, and notes what it does not cover: unique-constraint covert channels, caches, queues, search, files, and SQL run as the request role, which can change the tenant setting itself',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'schema-caveats',
        text: 'Knows schema-per-tenant caveats: search_path handling, grants per schema, migrations multiplied by the number of schemas',
        weight: 1,
        level: 'staff',
      },
    ],
    redFlags: [
      'Claims RLS protects data even when the application connects as the table owner',
      'Sets the tenant with a session-level SET on pooled connections',
      'Chooses a database per tenant for 2,000 small tenants without weighing the operational cost',
      'Writes a policy that treats a missing tenant setting as "all tenants"',
    ],
    explanation:
      "**The three models.** The OWASP Multi-Tenant Security cheat sheet lists separate databases, separate schemas, shared tables with row-level security, and hybrids.\n\n- **Shared tables**: cheapest to run, one migration, one pool; isolation depends on every query path being scoped, on policy coverage and on negative tests. A heavy tenant shares every resource.\n- **Schema per tenant**: a namespace boundary, but it depends on grants, role separation and `search_path` handling; thousands of schemas multiply migrations and catalogue size.\n- **Database per tenant**: the strongest boundary, with separate credentials and network access, per-tenant backup, restore and deletion, and no database-level noisy neighbour; the most expensive to operate and route.\n\nFor 2,000 small tenants and three large regulated ones a **hybrid** fits: shared tables for the small tenants, dedicated databases for the large ones, with tenant routing in one place.\n\n**Making RLS hold** (PostgreSQL 17 documentation; the owner, FORCE, SET LOCAL, WITH CHECK and unique-constraint cases were executed in docs/verification/part7/tenant-rls.md, the BYPASSRLS rule was not):\n\n- Superusers and roles with `BYPASSRLS` always bypass row security; **table owners** normally do too, unless the table has `FORCE ROW LEVEL SECURITY`. In the experiment the owner saw all four rows of two tenants until `FORCE` was set. Serve requests with a non-owner role.\n- A policy such as `tenant_id = current_setting('app.tenant_id', true)` reads a setting. Set it with `SET LOCAL` inside the transaction: in the experiment a session-level `SET` stayed on the connection and the next \"request\" saw the previous tenant's rows. With no tenant set, the setting is `NULL` or, after a reset in the same session, an empty string; no tenant row matches, but a row whose tenant is the empty string would, so add `CHECK (tenant_id <> '')` or compare with `nullif(..., '')`.\n- `WITH CHECK` governs the rows a command may write. A policy with only `USING` uses the same expression for writes; with an explicit `WITH CHECK`, an insert or update into another tenant fails with \"new row violates row-level security policy\".\n- Unique and foreign-key checks bypass row security; a global unique column lets one tenant detect another's values.\n- The setting is not secret: any SQL the request role runs can change it (in the experiment the request role set it itself). RLS keyed on it protects against missing filters, not against injection or compromised code; combine it with parameterised queries and least-privilege roles, and use per-tenant roles, a schema or a database where a stronger boundary is needed.",
    productionImplications:
      'Whatever the model, write down which data classes live where and why, and test each boundary. For RLS, check the deployed role (not just configuration) for superuser and BYPASSRLS, list tenant tables without RLS enabled, forced and covered by a policy, and run negative tests through the real pool. For dedicated databases, automate migrations and backups per database from day one, and keep a tenant directory so that moving a tenant to its own database is a routine operation.',
    misconceptions: [
      {
        claim: 'Enabling RLS on a table protects it from the application.',
        correction:
          'Not if the application connects as the owner or a BYPASSRLS role. FORCE ROW LEVEL SECURITY and a dedicated request role are needed.',
      },
      {
        claim: 'A database per tenant is always the safest choice.',
        correction:
          'It is the strongest database boundary, but with thousands of tenants the operational load can create its own failures; caches, queues and search still need isolation.',
      },
    ],
    modelAnswer:
      'Shared tables are the cheapest: one schema, one migration, one pool, but isolation depends on every query being scoped and the largest tenant competes with everyone. Schema per tenant adds a namespace boundary, but needs careful grants and search_path handling, and two thousand schemas make every migration slow. A database per tenant is the strongest boundary, with separate credentials, per-tenant backup, restore and deletion and no shared database load, but it is the most expensive to run. For this mix I would go hybrid: shared tables for the small tenants and their own databases for the three large regulated ones, which also removes the noisy neighbour.\n\nFor the shared tables, RLS is a second layer behind tenant-scoped repositories, and it only holds under conditions. Superusers and BYPASSRLS roles always bypass it, and the table owner bypasses it unless the table has FORCE ROW LEVEL SECURITY, so the application uses a separate non-owner role. The policy reads the tenant from a setting, which must be set with SET LOCAL in each transaction; a plain SET stays on the pooled connection and the next request inherits the previous tenant. With nothing set, the policy matches no rows. Policies need WITH CHECK, or a USING that also applies to writes, so nobody can insert into or move rows to another tenant. And RLS does not cover unique constraints, caches, queues, search or files, nor injected SQL, which could set another tenant itself.',
    followUps: [
      {
        prompt:
          'A tenant must be moved from the shared tables to its own database without downtime. Outline the steps.',
        difficulty: 'expert',
        keyPoints: [
          "Copy the tenant's rows, then catch up with change data capture or logical replication filtered by tenant",
          'Brief write freeze for that tenant only, final catch-up, switch the tenant directory entry',
          "Verify counts and checksums, then delete the tenant's rows from the shared tables",
          'Caches, search indexes and object storage must follow the move',
        ],
        modelAnswer:
          "I would copy the tenant's rows into the new database, then keep it in sync by streaming that tenant's changes, for example through logical replication or change data capture filtered by tenant id. When the lag is small, I freeze writes for that one tenant for a few seconds, apply the last changes, and switch the tenant's entry in the routing directory so requests go to the new database. After verifying row counts and checksums, I delete the tenant's rows from the shared tables. Caches, search entries and stored files also need to point to the new location, and the move must be tested with the same negative cross-tenant tests as before.",
      },
    ],
    prerequisites: ['Relational schemas and roles', 'Connection pooling', 'Authorization'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '17',
        note: 'Owner bypass without FORCE, SET LOCAL scope, WITH CHECK errors and unique-constraint behaviour executed on 17.2.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL 17 documentation: Row Security Policies',
        url: 'https://www.postgresql.org/docs/17/ddl-rowsecurity.html',
        kind: 'official',
      },
      {
        title: 'OWASP Multi-Tenant Security Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Isolation models; PostgreSQL row-level security',
      },
    ],
    estimatedSeconds: 480,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review. RLS reproduced on PostgreSQL 17.2; BYPASSRLS and no-policy deny not executed.',
      fingerprint: '32edf277dacb2075',
    },
  },
  {
    id: 'security-identity-016',
    tags: ['oauth2', 'openid-connect', 'jwt', 'sessions', 'authentication'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'OAuth, OpenID Connect, JWT and sessions in one design note',
    prompt:
      'A design note for a new web application says:\n\n> "We use JWTs, so we do not need OAuth or OpenID Connect. Users sign in with an external provider via OAuth, and the access token we get back proves to our backend who the user is. We will keep that access token in the browser instead of having a server session."\n\nWhich correction is accurate?',
    options: [
      {
        id: 'layers',
        text: 'JWT is only a format. The OAuth access token is for calling an API, not proof of login; the OpenID Connect ID token, addressed to the client, is. A server session can then keep the user signed in.',
        rationale:
          'Correct. Each term answers a different question: format (JWT), access to an API (OAuth), authentication of the user to the client (OpenID Connect), and how the application remembers the signed-in user (session or tokens).',
      },
      {
        id: 'same',
        text: 'OAuth and OpenID Connect are two names for one protocol, so the access token and the ID token are interchangeable, and either one can prove to the backend who the user is.',
        rationale:
          'OpenID Connect is an identity layer on top of OAuth 2.0. The ID token is addressed to the client and describes the authentication; the access token is addressed to a resource server. Using one in place of the other is token confusion.',
      },
      {
        id: 'jwt-replaces',
        text: 'The note is right: a signed JWT replaces OAuth, because once tokens are signed by the provider, no separate protocol is needed to obtain or check them.',
        rationale:
          'A format does not say how a token is obtained, by whom, for whom, or how the user consented. OAuth and OpenID Connect define those flows; JWT is one way to encode the tokens they issue.',
      },
      {
        id: 'opposite',
        text: 'OpenID Connect is an alternative to OAuth that issues no access tokens, so the team must choose one of the two before deciding on sessions.',
        rationale:
          'OpenID Connect runs on OAuth 2.0 flows and also returns an access token, for example for the userinfo endpoint. It is not an alternative to OAuth.',
      },
    ],
    answer: 'layers',
    explanation:
      'Four terms that are often merged answer four different questions:\n\n- **OAuth 2.0** is a framework for **delegated authorisation**: a client obtains an access token to call a resource server. RFC 6749 describes access tokens as credentials to access protected resources, usually opaque to the client. An access token says what the bearer may do at an API, not who signed in to the client.\n- **OpenID Connect** is an identity layer on top of OAuth 2.0. It adds the **ID token**, a JWT with claims about the authentication of the user, whose audience is the client. The client validates it (issuer, audience, signature, expiry, nonce) to learn who signed in.\n- **JWT** (RFC 7519) is a **format** for claims, signed or encrypted. Access tokens may be JWTs or opaque strings; ID tokens are always JWTs.\n- A **server session** is how an application keeps the signed-in state after authentication. A web app with a backend usually creates its own session after validating the ID token, keeps provider tokens on the server, and gives the browser only a session cookie.\n\nSo the note confuses three things: it treats a format as a protocol, it uses an access token as proof of identity, and it moves tokens into the browser without considering where they are exposed.',
    productionImplications:
      'Write the four questions into design reviews: how is the user authenticated (OIDC, validated ID token), how are API calls authorised (access tokens with the right audience and scopes), how is the signed-in state kept (session or tokens, and where), and what format the tokens use. Teams that skip this tend to accept ID tokens at APIs, or to treat any provider access token as a login, which lets a token issued to another client log a user into yours.',
    misconceptions: [
      {
        claim: 'Signing in "with OAuth" means the access token identifies the user to our application.',
        correction:
          'Plain OAuth does not define authentication. OpenID Connect does, through the ID token addressed to your client.',
      },
      {
        claim: 'JWTs and sessions are competing protocols.',
        correction:
          'A JWT is a format; a session is a server-side record. An application can use both: validate an ID token once, then keep a session.',
      },
    ],
    modelAnswer:
      'The note mixes up layers. JWT is just a token format. OAuth is delegated authorisation: the access token is for calling an API and need not even be readable by the client, so it does not prove to our backend who signed in. OpenID Connect sits on top of OAuth and adds the ID token, addressed to our client, which we validate to know who the user is. After that, a server session with a cookie is a perfectly good way to keep the user signed in, and it keeps the provider tokens out of the browser.',
    followUps: [
      {
        prompt: 'Why is it dangerous to log a user in because they present a valid access token from the provider?',
        difficulty: 'advanced',
        keyPoints: [
          'The access token may have been issued to a different client',
          "A malicious client that obtained a user's access token could replay it to log in as that user",
          "The ID token's audience binds the authentication to your client; nonce binds it to your request",
          'Validate the ID token, not an access token, for login',
        ],
      },
    ],
    prerequisites: ['HTTP sessions and cookies', 'Basic OAuth 2.0 roles'],
    versions: [],
    references: [
      {
        title: 'OpenID Connect Core 1.0 incorporating errata set 2',
        url: 'https://openid.net/specs/openid-connect-core-1_0.html',
        kind: 'spec',
        locator: 'Section 1 (identity layer on OAuth 2.0), 2 (ID Token), 3.1.3.7 (ID Token Validation)',
      },
      {
        title: 'RFC 6749: The OAuth 2.0 Authorization Framework',
        url: 'https://www.rfc-editor.org/rfc/rfc6749',
        kind: 'spec',
        locator: 'Section 1.4 Access Token',
      },
      { title: 'RFC 7519: JSON Web Token (JWT)', url: 'https://www.rfc-editor.org/rfc/rfc7519', kind: 'spec' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review.',
      fingerprint: 'f3b832257d18126c',
    },
  },
  {
    id: 'security-identity-017',
    tags: ['multi-tenancy', 'tenant-isolation', 'row-level-security', 'authorization'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Making tenant isolation structural in an invoicing service',
    prompt:
      'An invoicing service for about 2,000 companies takes the tenant from an `X-Tenant-Id` header sent by the browser, exposes `findById(id)` repositories with tenant filters added by hand "where sensitive", protects invoice numbers with `UNIQUE (invoice_number)`, and plans PostgreSQL row-level security. Access tokens identify the user; a user may belong to several tenants.\n\nWhich changes are **structural** tenant controls, that is, controls that do not depend on every developer remembering a filter? Select all that apply.',
    options: [
      {
        id: 'context',
        text: 'Resolve the tenant in middleware from the validated token and a membership check for the selected tenant, keep it in a request-scoped context, and let no layer read a tenant id from the request.',
        rationale:
          'Structural. The header becomes a selector that is verified on the server, and every later layer gets the tenant from one trusted place.',
      },
      {
        id: 'scoped-repo',
        text: 'Replace `findById(id)` with repository methods that take the tenant from that context, so a query without a tenant cannot be written through the repository.',
        rationale: "Structural. The type signature, not a developer's memory, puts the tenant into every query.",
      },
      {
        id: 'scoped-unique',
        text: 'Change `UNIQUE (invoice_number)` to `UNIQUE (tenant_id, invoice_number)`.',
        rationale:
          'Structural. A global unique key tells one tenant that another already uses a number and lets it block that number; unique checks bypass row security, so RLS would not hide this.',
      },
      {
        id: 'rls',
        text: 'Add row-level security under the repositories, served by a non-owner role without BYPASSRLS, with FORCE ROW LEVEL SECURITY and the tenant set by `SET LOCAL` in each transaction.',
        rationale:
          "Structural, as a second layer: a forgotten filter still returns only the current tenant's rows. It does not stop injected SQL, which could set another tenant itself.",
      },
      {
        id: 'regex',
        text: 'Validate `X-Tenant-Id` against a strict UUID pattern before it is used in any query.',
        rationale:
          'Format validation proves the value is well formed, not that the user belongs to that tenant. Any valid id of another tenant passes.',
      },
      {
        id: 'uuid',
        text: "Switch invoice ids from sequential numbers to random UUIDs so that other tenants' ids cannot be guessed.",
        rationale:
          'Ids leak through URLs, logs and exports. Unguessable ids make enumeration harder; they are not an authorization check.',
      },
      {
        id: 'checklist',
        text: 'Add "tenant filter present?" to the code review checklist for every new query and endpoint.',
        rationale:
          'Useful, but it still relies on people noticing every omission, which is exactly what a structural control removes.',
      },
    ],
    answer: ['context', 'scoped-repo', 'scoped-unique', 'rls'],
    explanation:
      'A structural control makes the safe path the only easy path: the tenant arrives from one trusted source and is built into types, keys and policies, so forgetting it is impossible or harmless.\n\n- **Tenant context from the principal.** The OWASP Multi-Tenant Security cheat sheet says client-supplied tenant identifiers are selectors that need server-side verification. Middleware checks membership and stores the tenant once.\n- **Scoped repositories** take the tenant from that context on every method.\n- **Tenant-scoped uniqueness** removes a covert channel that row-level security cannot close, because PostgreSQL documents that unique checks bypass row security.\n- **Row-level security** is a second layer behind the repositories. It holds against a forgotten filter only with a non-owner request role without BYPASSRLS, FORCE ROW LEVEL SECURITY and `SET LOCAL` per transaction (docs/verification/part7/tenant-rls.md), and it does not stop SQL running as the request role from setting another tenant.\n\nFormat checks, unguessable ids and review checklists are worth having, but none of them decides which tenant a request may reach.',
    productionImplications:
      "Pair each structural control with a negative test that would fail if it were removed: a request for another tenant's invoice, a duplicate number across tenants, a raw query without a filter run through the real request role and pool. Check the deployed database too: the request role's attributes in pg_roles and RLS flags and policies in pg_class and pg_policies.",
    misconceptions: [
      {
        claim: 'Validating the tenant header makes it trustworthy.',
        correction:
          'Validation checks the shape of the value. Only a membership check against the authenticated user decides whether the user may act in that tenant.',
      },
      {
        claim: 'With row-level security in place, a global unique constraint is harmless.',
        correction:
          'Unique checks bypass row security, so the error message still reveals that another tenant uses the value.',
      },
    ],
    modelAnswer:
      "The structural ones are the tenant context resolved from the token plus a membership check, repositories that require that context, uniqueness per tenant, and row-level security underneath with a non-owner role, FORCE and SET LOCAL. Validating the header's format does not make it the user's tenant, UUIDs only make ids harder to guess, and a review checklist still depends on people catching every omission.",
    followUps: [
      {
        prompt: 'Which negative test would fail if someone removed the membership check from the middleware?',
        difficulty: 'intermediate',
        keyPoints: [
          'Authenticate as a user who belongs only to tenant A',
          'Send a request with X-Tenant-Id set to tenant B',
          'Expect 403 or 404 and no tenant B data',
          'Run it through the real API, not a unit test of the repository',
        ],
      },
    ],
    prerequisites: ['Object-level authorization', 'Relational constraints'],
    versions: [],
    references: [
      {
        title: 'OWASP Multi-Tenant Security Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 17 documentation: Row Security Policies',
        url: 'https://www.postgresql.org/docs/17/ddl-rowsecurity.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review.',
      fingerprint: 'bf276175c16c5c23',
    },
  },
  {
    id: 'security-identity-018',
    tags: ['oauth2', 'openid-connect', 'id-token', 'access-token', 'refresh-token'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Who each token is for',
    prompt:
      'A web application with a backend signs a user in with OpenID Connect and then calls `orders-api`. Match each artefact of the flow with the description of who it is addressed to and what it is for. Two descriptions match nothing.',
    left: [
      { id: 'id-token', text: 'ID token' },
      { id: 'access-token', text: 'Access token' },
      { id: 'refresh-token', text: 'Refresh token' },
      { id: 'auth-code', text: 'Authorization code' },
    ],
    right: [
      {
        id: 'client',
        text: 'Addressed to the client (its aud is the client id); the client validates it once to learn who signed in and does not forward it',
      },
      {
        id: 'api',
        text: 'Addressed to a resource server (its aud names the API); sent as a bearer credential on API calls and validated by that API',
      },
      {
        id: 'as',
        text: "Presented only to the authorization server's token endpoint to obtain new access tokens; never sent to an API",
      },
      {
        id: 'one-time',
        text: 'A short-lived, one-time reference returned through the browser and exchanged at the token endpoint, with the PKCE verifier',
      },
      {
        id: 'everywhere',
        text: "Accepted by every service of the provider, because the provider's signature proves it is valid everywhere",
      },
      {
        id: 'browser-storage',
        text: "Kept in the browser's localStorage so that each API can read the user's profile from it directly",
      },
    ],
    pairs: { 'id-token': 'client', 'access-token': 'api', 'refresh-token': 'as', 'auth-code': 'one-time' },
    explanation:
      'Each artefact has one intended recipient, and checking that recipient is what prevents token confusion.\n\n- The **ID token** is defined by OpenID Connect as a token with claims about the authentication of the user; the client must reject it if its `aud` does not contain the client id. It is not an API credential.\n- The **access token** is a credential for protected resources (RFC 6749 section 1.4). RFC 9700 says access tokens should be audience-restricted to a specific resource server, and that server must refuse tokens for another audience.\n- The **refresh token** is used only with the authorization server and is never sent to resource servers (RFC 6749 section 1.5).\n- The **authorization code** is the one-time result of the front channel, exchanged at the token endpoint; with PKCE the exchange also needs the verifier.\n\nA signature only says who issued a token, so "valid everywhere" is exactly the mistake audience checks exist to stop.',
    productionImplications:
      'Configure each API with its own audience and make the resource server check it, together with the token type where the issuer marks it. Keep refresh tokens out of every request path except the token endpoint, and keep ID tokens out of API calls; a log line or proxy that sees refresh tokens is a leak.',
    misconceptions: [
      {
        claim: 'Any token signed by our identity provider can be used with any of our APIs.',
        correction:
          'The signature proves the issuer, not the recipient. Audience restriction makes a token valid only where it was meant to be used.',
      },
    ],
    modelAnswer:
      'The ID token is for the client: its audience is the client id, and the client validates it to learn who signed in. The access token is for the API named in its audience and is sent as a bearer token. The refresh token only ever goes to the authorization server to get new access tokens. The authorization code is a one-time value from the redirect, exchanged at the token endpoint with the PKCE verifier.',
    followUps: [
      {
        prompt: 'Why does the backend not simply forward the ID token to orders-api to save one token?',
        difficulty: 'intermediate',
        keyPoints: [
          'Its audience is the client, so orders-api must reject it',
          'An API that accepted ID tokens would accept ID tokens issued to any client of the provider',
          'Explicit typing (typ at+jwt in RFC 9068) is a second barrier',
        ],
      },
    ],
    prerequisites: ['OAuth 2.0 roles', 'OpenID Connect sign-in'],
    versions: [],
    references: [
      {
        title: 'RFC 6749: The OAuth 2.0 Authorization Framework',
        url: 'https://www.rfc-editor.org/rfc/rfc6749',
        kind: 'spec',
        locator: 'Sections 1.4 and 1.5',
      },
      {
        title: 'RFC 9700: Best Current Practice for OAuth 2.0 Security',
        url: 'https://www.rfc-editor.org/rfc/rfc9700',
        kind: 'spec',
        locator: 'Section 2.3 (access token privilege restriction)',
      },
      {
        title: 'OpenID Connect Core 1.0 incorporating errata set 2',
        url: 'https://openid.net/specs/openid-connect-core-1_0.html',
        kind: 'spec',
        locator: 'Sections 2 and 3.1.3.7',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review.',
      fingerprint: 'd632716c59765bc7',
    },
  },
  {
    id: 'security-identity-019',
    tags: ['oauth2', 'pkce', 'csrf', 'openid-connect', 'redirect-uri'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'What each protection in the code flow is for',
    prompt:
      'Match each protection in the authorization code flow with OpenID Connect to the attack it is primarily designed to stop. Two attacks are stopped by none of the four.',
    left: [
      { id: 'pkce', text: 'PKCE (S256)' },
      { id: 'state', text: 'state' },
      { id: 'nonce', text: 'nonce' },
      { id: 'exact-redirect', text: 'Exact redirect-URI matching' },
    ],
    right: [
      {
        id: 'code-theft',
        text: 'A one-time grant intercepted on its way through the browser is exchanged for tokens by someone other than the party that requested it',
      },
      {
        id: 'csrf',
        text: "A login the victim never started is completed in the victim's browser, attaching the victim's session to the attacker's account",
      },
      {
        id: 'id-replay',
        text: 'A sign-in result produced for another session is accepted by the client as proof of the current login',
      },
      {
        id: 'redirect-theft',
        text: 'The provider sends the result of a genuine login to a location the attacker chose',
      },
      { id: 'audience', text: 'An access token issued for one API is replayed by that API against a second API' },
      {
        id: 'refresh-copy',
        text: "A long-lived credential copied from a user's device keeps obtaining new access tokens for the thief",
      },
    ],
    pairs: { pkce: 'code-theft', state: 'csrf', nonce: 'id-replay', 'exact-redirect': 'redirect-theft' },
    explanation:
      "Each parameter closes a different gap in a flow whose front channel runs through the browser.\n\n- **PKCE** (RFC 7636): the client keeps a random verifier and sends only its S256 hash. A code obtained by anyone else cannot be redeemed without the verifier, and an injected code fails because it is bound to another session's verifier.\n- **state**: a one-time value tied to the browser session; RFC 9700 names it as CSRF protection, and notes that PKCE also provides this when the authorization server enforces it.\n- **nonce** (OpenID Connect): associates the ID token with the client session and mitigates replay; the client must check that the ID token carries the value it sent.\n- **Exact redirect-URI matching** (RFC 9700 requires exact string matching): without it, a crafted URI makes the server deliver the code to the attacker.\n\nThe two leftover attacks are real but are fixed elsewhere: an access token replayed at a second API is stopped by audience restriction and the audience check at each resource server, and a copied refresh token by refresh-token rotation with reuse detection or by sender-constrained tokens (RFC 9700 2.2.2).",
    productionImplications:
      'A maintained OAuth or OIDC library does all four, but only if they are configured: S256 rather than plain, state and nonce checked, and every redirect URI registered exactly per environment. Add negative tests: a callback with a wrong state, an ID token with a wrong nonce, a code redeemed with a wrong verifier, an authorization request with an unregistered redirect URI.',
    misconceptions: [
      {
        claim: 'PKCE is the protection against stolen tokens in the browser.',
        correction:
          'PKCE protects the authorization code. Tokens kept in the page are exposed to injected scripts regardless; keeping them on a backend addresses that.',
      },
    ],
    modelAnswer:
      "PKCE stops a stolen or injected authorization code from being redeemed by someone who did not start the flow, because the token endpoint needs the verifier. State ties the callback to the session that started it, against cross-site request forgery. The nonce ties the ID token to this sign-in, so an ID token from another login cannot be replayed. Exact redirect matching stops the server from sending the code to an attacker's URI.",
    followUps: [
      {
        prompt: 'Why is the PKCE method plain weaker than S256?',
        difficulty: 'intermediate',
        keyPoints: [
          'With plain the challenge equals the verifier',
          'Anyone who sees the authorization request then has the verifier',
          'With S256 only a hash is exposed and the verifier cannot be derived from it',
        ],
      },
    ],
    prerequisites: ['Authorization code flow', 'Cross-site request forgery'],
    versions: [],
    references: [
      {
        title: 'RFC 7636: Proof Key for Code Exchange by OAuth Public Clients',
        url: 'https://www.rfc-editor.org/rfc/rfc7636',
        kind: 'spec',
      },
      {
        title: 'RFC 9700: Best Current Practice for OAuth 2.0 Security',
        url: 'https://www.rfc-editor.org/rfc/rfc9700',
        kind: 'spec',
        locator: 'Sections 2.1 and 4.7.1',
      },
      {
        title: 'OpenID Connect Core 1.0 incorporating errata set 2',
        url: 'https://openid.net/specs/openid-connect-core-1_0.html',
        kind: 'spec',
        locator: 'Section 2 (nonce) and 3.1.3.7',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations:
        'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review.',
      fingerprint: 'efe2c550fa29c050',
    },
  },
  {
    id: 'security-identity-020',
    tags: ['multi-tenant', 'tenant-isolation', 'noisy-neighbour', 'restore', 'deletion', 'quotas'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Operating one tenant at a time in a shared school platform',
    prompt:
      "Inkstand, a school management SaaS, serves 900 schools from one PostgreSQL database with a `school_id` on every row and row-level security as a second layer. Jobs run on a shared queue; files are in one object storage bucket under a per-school prefix; search uses one index; caches are shared. This week:\n\n1. A school administrator deleted a class's grades by mistake yesterday and asks for them back. No other school must lose a minute of data.\n2. A district of 120 schools runs a nightly import that saturates the database and the job workers, and other schools' reports time out.\n3. A school leaves and asks for all of its data to be deleted, with confirmation.\n4. A large district wants its data isolated from other customers by contract.\n\nDesign how each is handled, and what the platform needs so that these become routine operations rather than emergencies.",
    rubric: [
      {
        id: 'restore-one',
        text: "Restores one tenant without rolling back others: a point-in-time copy in a separate instance, extract that tenant's rows, reapply them with tenant-scoped checks, and audit the change",
        weight: 3,
        level: 'must',
      },
      {
        id: 'noisy',
        text: 'Contains the noisy neighbour with per-tenant and per-customer (district) quotas and rate limits, a separate queue or worker pool for bulk imports, and scheduling, and measures load per tenant',
        weight: 3,
        level: 'must',
      },
      {
        id: 'delete-everywhere',
        text: 'Deletes across every store (tables, files, search index, caches, queues, logs, analytics copies) and states what happens to backups, for example expiry within a stated retention or per-tenant encryption keys that are destroyed',
        weight: 3,
        level: 'must',
      },
      {
        id: 'tier-move',
        text: 'Moves a tenant to a dedicated database with a copy, verification and a routing switch from a tenant directory, keeping the same code',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'tenant-in-everything',
        text: 'Requires the tenant id in every job, message, cache key, file path, index document and metric, so per-tenant operations are possible at all',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'controls',
        text: 'Gives operators per-tenant controls such as suspend, read-only and throttle, with an audit trail',
        weight: 1,
        level: 'staff',
      },
    ],
    redFlags: [
      'Restores the whole database to yesterday',
      "Deletes the tenant's rows and considers the request done",
      'Adds database capacity for everyone instead of limiting the tenant that causes the load',
    ],
    explanation:
      'Isolation in a shared system is tested less by reads that leak than by operations that must touch exactly one tenant: restore, delete, throttle, move. Each needs the tenant identity to be present in every store and every unit of work, and a way to act on that subset without affecting the rest. A design that only filters queries by tenant can pass every access test and still make a single-school restore impossible.',
    productionImplications:
      'Write runbooks for restore, export, deletion and moving a tenant, and run them on a test tenant regularly. Per-tenant metrics (queries, job time, storage) are what show a noisy neighbour before customers report timeouts, and what allows cost to be allocated per tenant.',
    misconceptions: [
      {
        claim: "Deleting a tenant's rows deletes its data.",
        correction:
          'Copies live in files, search indexes, caches, queues, logs, analytics exports and backups. Each needs its own deletion path or an expiry that is stated to the customer.',
      },
    ],
    modelAnswer:
      "For the grades, I restore a point-in-time copy of the database to a separate instance at a moment before the deletion, extract that school's grade rows for the class, and reapply them to production in one transaction that checks the school id and does not overwrite later changes, with an audit record. For the district import, I move bulk imports to their own queue and worker pool with concurrency limits per school and per district, since one customer here is 120 tenants, schedule them, and add per-tenant query limits; per-tenant metrics would have shown the cause directly. For the departing school, deletion runs through every store: rows, the file prefix, its search documents, cache entries, queued jobs, analytics copies and logs, which expire. Backups expire within the retention period stated in the contract; if the school's data is encrypted with its own key at the application level, once no copy must still be kept (retention obligations, legal holds), destroying that key makes any remaining backup copies unreadable before they expire. The confirmation lists each store. For the district that wants isolation, a tenant directory maps each school to a database, so the district can be copied to a dedicated database, verified and switched with the same code. All of this depends on the school id being present in every job, message, cache key, path, index document and metric, and on operators having audited per-tenant controls: suspend, read-only and throttle.",
    followUps: [
      {
        prompt:
          'Why might the platform choose schema per tenant for its largest customers but keep shared tables for the rest?',
        difficulty: 'advanced',
        keyPoints: [
          'A few large tenants dominate load and have contractual isolation needs',
          'Thousands of small tenants make per-tenant schemas expensive to migrate and operate',
          'A tenant directory and one code path let both models coexist',
          'Restore and deletion become simpler for the isolated tenants',
        ],
        modelAnswer:
          'Large tenants dominate load and often have contractual isolation needs, so a schema or database of their own makes their restore, deletion and capacity simpler. Thousands of small tenants would make every migration run thousands of times, so shared tables with row-level security stay cheaper for them. A tenant directory that maps each tenant to its storage lets the same code serve both models.',
      },
    ],
    prerequisites: ['Tenant isolation in queries', 'Row-level security', 'Point-in-time recovery'],
    versions: [],
    references: [
      {
        title: 'OWASP Multi-Tenant Security Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html',
        kind: 'article',
      },
      {
        title: 'PostgreSQL documentation: Continuous Archiving and Point-in-Time Recovery',
        url: 'https://www.postgresql.org/docs/current/continuous-archiving.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '8c175efa08221505',
      limitations:
        'Part 7A. An independent model checked the rubric and model answer against the OWASP Multi-Tenant cheat sheet (fetched) and PostgreSQL PITR (knowledge), including the key-destruction caveat, then re-checked the fixes. The fictional company name was not searched. No human review.',
    },
  },
])
