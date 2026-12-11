import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-oauth-and-oidc',
    title: 'OAuth 2.0 and OpenID Connect for backend engineers',
    objectives: [
      { concept: 'oauth-and-openid-connect', objective: 'oo-distinguish' },
      { concept: 'oauth-and-openid-connect', objective: 'oo-flows' },
      { concept: 'oauth-and-openid-connect', objective: 'oo-code-pkce' },
      { concept: 'oauth-and-openid-connect', objective: 'oo-token-types' },
      { concept: 'oauth-and-openid-connect', objective: 'oo-validate' },
    ],
    level: 2,
    prerequisites: ['authentication-and-authorization', 'encryption-and-signatures'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['authentication-and-authorization', 'encryption-and-signatures'],
      },
      {
        id: 'check-terms',
        type: 'diagnostic',
        title: 'Quick check: four terms that get mixed up',
        items: [{ kind: 'question', id: 'security-identity-016' }],
      },
      {
        id: 'oauth-oidc',
        type: 'explanation',
        title: 'Delegated authorization, sign-in and the tokens between them',
        depths: {
          refresher: [
            '- **OAuth 2.0** = delegated authorization: a client gets an **access token** to call an API. **OpenID Connect** = an identity layer on OAuth that adds the **ID token**, which tells the client who signed in. **JWT** = a token format. A **session** = server-side sign-in state.',
            '- Pick the flow by client type: **authorization code + PKCE** for web apps with a backend, SPAs and mobile apps; **client credentials** for a service acting on its own behalf. Do not use the implicit or password grants.',
            '- In the code flow: **PKCE** (S256) binds the code to the client instance, **state** stops cross-site request forgery on the callback, **nonce** binds the ID token to the request, and redirect URIs are matched **exactly**.',
            '- ID token -> for the client (aud = client id). Access token -> for the API (aud = the API). Refresh token -> only ever to the authorization server.',
            '- A resource server checks: allow-listed algorithm (the header can only select within the list), key by `kid` from the configured key set, signature, type (`at+jwt` where the issuer follows RFC 9068), `iss`, `aud`, `exp`/`nbf` with small skew, then scope and object-level authorization. Unknown `kid`: one rate-limited refetch, then reject.',
          ].join('\n'),
          foundational: [
            '**Four words, four questions.** *OAuth 2.0* (RFC 6749) answers "may this client call that API, and with what scope?" by issuing an **access token**; RFC 6749 calls access tokens credentials used to access protected resources, usually opaque to the client. *OpenID Connect* answers "who just signed in to this client?": it is an identity layer on OAuth 2.0 that adds the **ID token**, a JWT with claims about the authentication of the user. *JWT* (RFC 7519) is only a format for signed or encrypted claims; access tokens may or may not use it. A *server session* is how an application remembers a signed-in user afterwards. A web app commonly validates the ID token once and then keeps its own session.',
            '',
            '**Choosing the flow.** Two questions decide it: can the client keep a secret (a *confidential* or a *public* client, RFC 6749 section 2.1), and is a user present?',
            '',
            '- *Web app with a backend*: confidential, user present -> authorization code flow; the backend authenticates at the token endpoint. RFC 9700 recommends PKCE for confidential clients too.',
            '- *Single-page app* and *mobile app*: public, user present -> authorization code flow with PKCE, which RFC 9700 requires for public clients. RFC 8252 requires native apps to use an external user agent such as the system browser, not an embedded web view. For browser apps, a backend-for-frontend that keeps tokens on the server removes them from the reach of injected scripts.',
            '- *Service to service*, no user: **client credentials** (RFC 6749 section 4.4), only for confidential clients acting on their own behalf; no refresh token should be issued.',
            '- *Not used*: the **implicit grant**, which returned tokens in the browser\'s URL (RFC 9700: clients should not use it), and the **resource owner password credentials grant**, which gives the user\'s password to the client (RFC 9700: must not be used).',
            '',
            '**What each parameter in the code flow stops.**',
            '',
            '- **Exact redirect-URI matching** (RFC 9700 requires exact string matching): otherwise a crafted redirect sends the code to an attacker.',
            '- **PKCE** (RFC 7636): the client keeps a random `code_verifier` and sends only `code_challenge = BASE64URL(SHA256(verifier))`. A stolen or injected code is useless without the verifier.',
            '- **state**: a one-time value checked on the callback, against cross-site request forgery; RFC 9700 notes that PKCE also provides this protection when the server enforces it.',
            '- **nonce** (OpenID Connect): sent in the request and required in the ID token, to associate the ID token with the client session and mitigate replay.',
            '',
            '**Tokens and their audiences.** The *ID token* is for the client; OpenID Connect requires it to be rejected if its `aud` does not contain the client id, and the client checks `iss`, signature, `exp` and `nonce`. The *access token* is for the resource server; RFC 9700 says access tokens should be audience-restricted. The *refresh token* goes only to the authorization server (RFC 6749 section 1.5); for public clients RFC 9700 requires it to be sender-constrained or rotated.',
            '',
            '**What a resource server validates.** Until the signature is verified, the header is attacker input. So the server takes the algorithm from an allow-list (RFC 8725 section 3.1) and the key from the configured key set of its issuer, selected by `kid`; it never follows `jku` or `x5u` to unlisted locations (RFC 8725 section 3.10). Then: signature; token type: where the issuer follows RFC 9068, `typ` must be `at+jwt`; otherwise check an equivalent distinguishing claim and rely on a distinct `aud` (RFC 9068 also requires rejecting `alg` `none`); `iss` exactly; `aud` contains this API (RFC 7519 requires rejection when `aud` is present and does not name the recipient; RFC 9068 makes `aud` required for JWT access tokens); `exp` and `nbf` with leeway of "usually no more than a few minutes" (RFC 7519). If any check fails, the JWT is rejected (RFC 7519 section 7.2). Only then come scope and object-level authorization. When the `kid` is unknown, refetch the configured key set once, rate-limited, and reject if the key is still missing.',
            '',
            '**Token confusion.** One provider often signs ID tokens and access tokens for many APIs with the same keys. A valid signature only says who issued a token. Without audience and type checks, an ID token, or an access token minted for another API, is accepted where it was never meant to be.',
            '',
            '**Common misconceptions.** "We sign in with OAuth, so the access token proves who the user is": plain OAuth does not define authentication; an access token issued to some other client could be replayed to log in. "PKCE is only for mobile": it is recommended for every client. "A JWT payload is encrypted": a signed JWT is only Base64URL-encoded.',
          ].join('\n'),
        },
        simplifications: [
          'Sender-constrained tokens (mutual TLS, DPoP), token exchange and pushed authorization requests are named or omitted rather than explained.',
          'Opaque access tokens with introspection are mentioned only as an alternative to JWT validation.',
          'The hybrid and device-authorization flows are left out.',
        ],
      },
      {
        id: 'flows-table',
        type: 'diagram',
        title: 'Which flow, which tokens, kept where',
        purpose:
          'Notice that the flow follows from two facts about the client, whether it can keep a secret and whether a user is present, and that no row sends an ID token or a refresh token to the API.',
        exhibit: {
          id: 'client-flows',
          kind: 'table',
          title: 'Flow and token handling per client type',
          columns: ['Client', 'Keeps a secret? User present?', 'Flow', 'Tokens it receives', 'Where they are kept'],
          rows: [
            ['Web app with a backend', 'Yes; yes', 'Authorization code + PKCE, client authentication at the token endpoint', 'ID token, access token, refresh token', 'Backend only; browser holds a session cookie'],
            ['Single-page app', 'No; yes', 'Authorization code + PKCE (or a backend-for-frontend)', 'ID token, access token, rotated refresh token', 'Memory in the page, or the BFF on the server'],
            ['Mobile app', 'No; yes', 'Authorization code + PKCE in the system browser', 'ID token, access token, rotated or sender-constrained refresh token', 'Platform secure storage'],
            ['Service or batch job', 'Yes; no', 'Client credentials', 'Access token only', 'Process memory; fetch a new one when it expires'],
          ],
          caption: 'Implicit and password grants appear in no row: RFC 9700 says the first should not and the second must not be used.',
        },
        alt: 'A table of four client types. A web app with a backend keeps a secret and has a user, uses the authorization code flow with PKCE and client authentication, receives ID, access and refresh tokens and keeps them in the backend, giving the browser a session cookie. A single-page app cannot keep a secret, uses the code flow with PKCE or a backend-for-frontend, and keeps tokens in memory or on the BFF. A mobile app cannot keep a secret, uses the code flow with PKCE in the system browser and keeps tokens in secure storage with a rotated or sender-constrained refresh token. A service or batch job keeps a secret, has no user, uses client credentials and receives only an access token.',
      },
      {
        id: 'worked-code-flow',
        type: 'worked-example',
        title: 'Worked example: signing in to a web app and calling orders-api',
        problem:
          'A Java web application with a backend signs users in at `https://id.example.test` with OpenID Connect and then calls `orders-api` for the user\'s orders. Walk through the flow from the first redirect to the API call, and say what each party checks.',
        assumptions: [
          'The web app is registered as a confidential client with client id `shop-web` and exactly one redirect URI, `https://shop.example.test/callback`.',
          'The provider signs RS256 JWTs, publishes keys at the `jwks_uri` of its discovery document, and issues access tokens with `aud` `orders-api` and `typ` `at+jwt`.',
          'All names are fictitious; no real endpoints or credentials are used.',
        ],
        steps: [
          {
            text: 'The backend creates a random `code_verifier`, a `state` and a `nonce`, stores them in the pre-login session, and redirects the browser to the authorization endpoint with `response_type=code`, the exact redirect URI, `scope=openid orders.read`, `state`, `nonce` and `code_challenge` with method `S256`.',
            why: 'Everything in this redirect passes through the browser, so it contains nothing secret: only the hash of the verifier. The stored values are what the backend will compare later.',
            code: {
              language: 'plaintext',
              code: 'GET https://id.example.test/authorize\n  ?response_type=code\n  &client_id=shop-web\n  &redirect_uri=https%3A%2F%2Fshop.example.test%2Fcallback\n  &scope=openid%20orders.read\n  &state=<random, stored in session>\n  &nonce=<random, stored in session>\n  &code_challenge=<BASE64URL(SHA256(code_verifier))>\n  &code_challenge_method=S256',
            },
          },
          {
            text: 'The provider authenticates the user, checks that the redirect URI equals the registered one exactly, and redirects back to `/callback?code=...&state=...`. The backend rejects the callback unless `state` equals the stored value.',
            why: 'Exact matching stops the code from being delivered to an attacker-controlled URI. The state check ties the callback to the browser session that started the flow, against cross-site request forgery.',
          },
          {
            text: 'The backend sends the code, the redirect URI and the `code_verifier` to the token endpoint over a direct TLS connection, authenticating as `shop-web`. The provider hashes the verifier, compares it with the stored challenge and returns an ID token, an access token and a refresh token.',
            why: 'The verifier never passed through the browser, so a stolen or injected code cannot be redeemed by anyone else. Tokens travel only on this back channel.',
          },
          {
            text: 'Validate the ID token before trusting it: which claims and properties does the backend check, and against what?',
            why: 'The ID token is the proof of sign-in for this client. Each check rules out a different substitution: a token from another issuer, for another client, expired, or replayed from another login.',
            learnerCompletes: true,
            state:
              'Signature with an allowed algorithm and a key of the provider; `iss` equals `https://id.example.test` exactly; `aud` contains `shop-web` (and `azp`, if present, is `shop-web`); `exp` is in the future; `nonce` equals the stored nonce. Then `sub` identifies the user.',
          },
          {
            text: 'The backend rotates the session identifier, stores the user id and the tokens server-side, and gives the browser only a `Secure`, `HttpOnly` session cookie.',
            why: 'The browser never holds a token that an injected script could read, and a fresh session identifier prevents session fixation.',
          },
          {
            text: 'To list orders, the backend calls `orders-api` with `Authorization: Bearer <access token>`. `orders-api` checks the algorithm against its allow-list, finds the key by `kid` in its cached key set, verifies the signature, then `typ` `at+jwt`, `iss`, `aud` contains `orders-api`, `exp` and `nbf` with a small skew, and finally the `orders.read` scope and that the orders belong to `sub`.',
            why: 'The API trusts nothing in the token until the signature is verified with a key it chose. The audience and type checks are what keep the ID token, signed with the same keys, from working here.',
          },
        ],
        result:
          'The user is signed in through a validated ID token, the provider tokens stay on the backend, and `orders-api` accepts only an access token issued for it and only for the caller\'s own orders.',
        incorrectApproach: {
          approach: 'Skip the access token and send the ID token to `orders-api` as the bearer token, because it is a signed JWT from the same provider and contains `sub`.',
          whyItFails:
            'The ID token\'s audience is the client (`shop-web`), not the API, and its type is not an access token. `orders-api` must reject it (RFC 9068 requires `aud` to name the API and the type to be `at+jwt`). An API that accepted ID tokens would accept any ID token issued to any client of the provider, so a token obtained by an unrelated app could call it.',
        },
        next: { kind: 'question', id: 'security-identity-019' },
      },
      {
        id: 'recall-validation',
        type: 'recall',
        title: 'Recall: the checks a resource server makes',
        item: { kind: 'question', id: 'security-identity-011' },
      },
      {
        id: 'apply-flows',
        type: 'application',
        title: 'Application: three clients, three flows',
        item: { kind: 'question', id: 'security-identity-010' },
      },
      {
        id: 'transfer-mesh',
        type: 'transfer',
        title: 'Transfer: user tokens behind a service mesh',
        item: { kind: 'question', id: 'security-identity-007' },
        shift:
          'The call is no longer from a user-facing client to an API but between two internal services, where mutual TLS identifies the workload and the question is whether the user token is still needed.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'OAuth authorizes API calls with access tokens; OpenID Connect adds the ID token for sign-in; JWT is a format; a session stores sign-in state.',
          'Authorization code with PKCE for every client with a user; client credentials for a service acting for itself; never implicit or password grants.',
          'Exact redirect URIs, state, nonce and PKCE each close a specific attack on the code flow.',
          'ID token to the client, access token to the API, refresh token only to the authorization server.',
          'A resource server decides algorithm, key and issuer from configuration, checks type, audience and time, then authorizes; an unknown kid means one refetch, then reject.',
        ],
      },
    ],
    completion: { attempt: ['recall-validation', 'apply-flows', 'transfer-mesh'] },
    resources: [
      { kind: 'primer', id: 'security/identity-access' },
      { kind: 'lesson', id: 'security-signing-key-rotation' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations: 'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review.',
      fingerprint: '371da990c540c54f',
    },
  },
])
