import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-signing-key-rotation',
    title: 'Rotating signing keys and credentials without rejecting valid users',
    objectives: [
      { concept: 'secrets-management', objective: 'sm-signing-rotation' },
      { concept: 'secrets-management', objective: 'sm-unknown-kid' },
      { concept: 'secrets-management', objective: 'sm-credential-rotation' },
      { concept: 'secrets-management', objective: 'sm-incident' },
    ],
    level: 3,
    prerequisites: ['encryption-and-signatures', 'oauth-and-openid-connect'],
    minutes: 45,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['encryption-and-signatures', 'oauth-and-openid-connect', 'secrets-management'],
      },
      {
        id: 'rotation',
        type: 'explanation',
        title: 'Rotation is an overlap, ordered by two clocks',
        depths: {
          refresher: [
            '- A signer publishes public keys as a **JWK Set**; each token names its key in the **`kid`** header. Verifiers **cache** the key set with a TTL.',
            '- Scheduled rotation: **publish** the new key -> **wait at least the longest verifier cache TTL** -> **sign** with it -> **keep the old public key** until the longest-lived token it signed has expired (+ skew) -> **remove** it.',
            '- Unknown `kid` at a verifier: at most one **bounded, rate-limited refetch** of the configured key set; still unknown -> **reject**. Never accept, never skip verification, never use a key embedded in the token (`jwk`), and follow `jku`/`x5u` only to allow-listed locations (RFC 8725 3.10).',
            '- **Compromise** reverses the priorities: remove the key at once, accept that sessions break, re-issue and look for misuse.',
            '- Database passwords and API keys: **two valid credentials** -> create new, deploy to consumers, verify the old is unused, revoke. Master key rotation in envelope encryption: existing data stays readable while the old version is enabled; to **retire the old version**, re-wrap the data keys (not the data).',
            '- Monitor validation failures **by reason and `kid`**.',
          ].join('\n'),
          foundational: [
            '**Why rotation needs care.** A credential is shared between at least two parties: one that presents or signs, and one that checks. Changing it on one side before the other side knows breaks every request in between. Rotation is therefore always an **overlap**: for a while, both the old and the new value are valid, and the order of the steps is decided by how long each side keeps the old state.',
            '',
            '**Signing keys, `kid` and JWKS.** A token issuer signs with a private key and publishes the public keys as a JWK Set, a JSON object with a `keys` array (RFC 7517 section 5). Each token carries a `kid` header; RFC 7517 describes `kid` as the way to choose among keys in a JWK Set during key rollover. OpenID Connect Core section 10.1.1 describes the mechanism: keys are published at the `jwks_uri`, the `kid` signals which key signed, verifiers re-fetch the set when they see an unfamiliar `kid`, and recently retired keys are kept for a while to allow a smooth transition. It lets the signer switch at its discretion and relies on that refetch; the wait for the cache TTL below is the extra step that protects verifiers that do not refetch.',
            '',
            '**The two clocks.** Verifiers cache the key set, so a newly published key is invisible to a verifier until its cache refreshes: up to the **cache TTL**. Tokens already signed with the old key remain valid until they expire: up to the **token lifetime**. A scheduled rotation follows both:',
            '',
            '1. Publish the new key next to the old one; keep signing with the old one.',
            '2. Wait at least the longest cache TTL of any verifier, with a margin.',
            '3. Start signing with the new key.',
            '4. Keep the old public key published until the longest-lived token signed with it has expired, plus allowed clock skew.',
            '5. Remove the old key.',
            '',
            '**Unknown `kid` at the verifier.** Seeing a new `kid` usually means a rotation. The verifier refetches the key set from its **configured** `jwks_uri`, once, under a rate limit so that tokens with random `kid` values cannot turn it into a flood against the provider. If the key is still absent, the token is **rejected** (401). There is no safe fallback: a token whose key cannot be found cannot be verified, so accepting it means accepting forgeries. Fetching a key from a URL in the token (`jku`, `x5u`) or an embedded `jwk` lets the attacker supply the key; RFC 8725 section 3.10 warns against blindly following `jku` and `x5u` and suggests allow-listing locations. The refetch shortens a mistake; it does not replace the ordering, because the issuer cannot know that every verifier implements it.',
            '',
            '**Scheduled rotation versus compromise.** The procedure above protects continuity. If a private signing key is exposed, continuity is no longer the goal: remove the key from the key set immediately, sign with a new key at once, force verifiers to refetch, accept that sessions signed with the old key break, revoke and re-issue what may have been obtained with forged tokens, and look for misuse. The OWASP Secrets Management cheat sheet says exposed keys should undergo immediate revocation.',
            '',
            '**Monitoring.** Count rejected tokens per reason and per `kid` on every verifier. A rotation that goes wrong then shows up as "unknown kid k2", not as a vague rise in 401s; after publishing a key you can confirm that verifiers have it before signing switches.',
            '',
            '**Database passwords and API keys.** The same overlap applies. The OWASP cheat sheet describes introducing a new credential, migrating consumers during a bounded overlap period, then revoking the old one. For a database: create a second user (or second password, where supported) with the same grants, deliver it through the secret manager, roll or reload the consumers, wait for pooled connections opened with the old credential to be retired, verify in the session view and login logs that nothing uses it, then disable and later drop it. For an API key: create the second key, deploy, check the provider\'s last-used data, revoke. Restarting clients does not revoke anything; revocation happens at the backing service.',
            '',
            '**Master keys and envelope encryption.** Data is encrypted with data keys; a master key in a KMS only wraps those data keys. After the master key gets a new version, new data keys are wrapped with it, and existing data stays readable as long as the old version is enabled. Re-wrapping is needed only to **retire the old version**, or when that version is suspected compromised: each wrapped data key is unwrapped with the old version and wrapped with the new one, inside the KMS where it offers such an operation. The data is not re-encrypted. Disable the old version only after every wrapped key that must stay readable, backups included, has been re-wrapped. If a data key or plaintext was exposed, re-wrapping does not help: that data needs new data keys.',
            '',
            '**Common misconceptions.** "The key is in the key set, so we can sign with it": not until every cache has it. "Remove the old key when the new one is in use": tokens signed with it are still valid. "Shorter cache TTLs solve rotation": they shorten the wait, but signing at the moment of publishing still fails for every verifier whose cache has not expired.',
          ].join('\n'),
        },
        simplifications: [
          'The verifier cache is modelled as a fixed TTL per instance; real libraries may also honour HTTP caching headers or refresh in the background.',
          'Encrypted tokens (JWE) and symmetric (HMAC) signing keys are left out; with a shared HMAC key every verifier is also a signer.',
          'Managed rotation features of specific KMS and secret-manager products are not described.',
        ],
      },
      {
        id: 'rotation-timeline',
        type: 'diagram',
        title: 'A scheduled rotation with a 60-minute cache and 15-minute tokens',
        purpose:
          'Notice that the waits come from two different clocks: the cache TTL decides when signing may switch, and the token lifetime decides when the old key may go.',
        exhibit: {
          id: 'safe-rotation',
          kind: 'table',
          title: 'Safe rotation from k1 to k2 (verifier cache TTL 60 min, token lifetime 15 min, skew 2 min)',
          columns: ['Time', 'Action', 'Key set published', 'Signing key', 'What every verifier can check'],
          rows: [
            ['T', 'Publish k2', 'k1, k2', 'k1', 'k1 (k2 only after its cache refreshes)'],
            ['T + 60 min + margin', 'Switch signing', 'k1, k2', 'k2', 'k1 and k2'],
            ['until switch + 15 min + 2 min', 'Wait for k1 tokens to expire', 'k1, k2', 'k2', 'k1 and k2'],
            ['after that', 'Remove k1', 'k2', 'k2', 'k2; no valid k1 token remains'],
          ],
          caption: 'In an emergency (k1 compromised) the waits are dropped: k1 is removed at once and sessions signed with it are cut.',
        },
        alt: 'A four-row timeline. At time T the new key k2 is published next to k1 while tokens are still signed with k1; verifiers learn k2 only when their caches refresh. After at least the 60-minute cache TTL plus a margin, signing switches to k2 and every verifier can check both keys. The old key k1 stays published until the tokens it signed have expired, 15 minutes plus 2 minutes of skew after the switch. Then k1 is removed and only k2 remains. A caption notes that for a compromised key the waits are skipped and k1 is removed immediately.',
      },
      {
        id: 'worked-cache-skew',
        type: 'worked-example',
        title: 'Worked example: why only some instances rejected the new key',
        problem:
          'After a release at 10:00, users of `orders-api` get intermittent 401 responses. The release published k2 in the key set and started signing with k2 at the same moment. Three instances cache the key set for 60 minutes and refetch only at expiry; their last refreshes were at 09:10 (A), 09:35 (B) and 09:55 (C). Tokens live 15 minutes. Explain the pattern and derive the safe schedule.',
        assumptions: [
          'Each instance refreshes exactly when its cache expires, and not on an unknown kid.',
          'Clock skew between hosts is at most 2 minutes.',
          'The key set at the configured jwks_uri always reflects what the issuer published.',
        ],
        steps: [
          {
            text: 'Write down what each instance has cached at 10:00 and when its cache next expires.',
            why: 'A verifier can check only keys in its own cache. The release changed the published key set, not the caches.',
            state: '| Instance | Last refresh | Cached keys at 10:00 | Next refresh |\n|---|---|---|---|\n| A | 09:10 | k1 | 10:10 |\n| B | 09:35 | k1 | 10:35 |\n| C | 09:55 | k1 | 10:55 |',
          },
          {
            text: 'Follow tokens signed with k2 through time: from 10:00 every instance rejects them; from 10:10 A accepts, from 10:35 B, from 10:55 C.',
            why: 'Requests are spread over the instances by the load balancer, so the same user succeeds on one request and fails on the next. The failure rate falls in steps, one step per cache expiry, and ends up to one full TTL after the switch.',
            state: 'Share of instances rejecting k2 tokens: 10:00-10:10 3 of 3; 10:10-10:35 2 of 3; 10:35-10:55 1 of 3; after 10:55 none.',
          },
          {
            text: 'Fix the verifier: on an unknown kid, refetch the configured key set once under a rate limit, then reject if the key is still missing.',
            why: 'With this, each instance would have learned k2 on the first k2 token it saw, and the incident would have lasted seconds. The rejection path stays strict: no token is accepted without a key the verifier fetched from its own configuration.',
            code: {
              language: 'java',
              code: 'PublicKey keyFor(String kid) {\n    PublicKey key = cache.get(kid);                      // keys from the configured jwks_uri only\n    if (key == null && refetchLimiter.tryAcquire()) {    // bounded: e.g. one refetch per few seconds\n        cache.replaceWith(jwksClient.fetch(configuredJwksUri));\n        key = cache.get(kid);\n    }\n    if (key == null) {\n        metrics.rejected("unknown_kid", kid);\n        throw new InvalidTokenException("unknown kid");  // 401; never fall back to no verification\n    }\n    return key;\n}',
            },
          },
          {
            text: 'Derive the safe schedule for the issuer if k2 is published at 10:00: when may signing switch to k2, and when may k1 be removed?',
            why: 'The issuer cannot rely on every verifier refetching on an unknown kid, so the order of steps must be safe on its own.',
            learnerCompletes: true,
            state:
              'Signing may switch no earlier than 11:00 plus a margin (the longest cache TTL, 60 minutes, after publishing). Say it switches at 11:05: the last k1 token expires at 11:20, so with 2 minutes of skew k1 may be removed from 11:22.',
          },
          {
            text: 'Add monitoring and a gate: rejections by reason and kid on every instance, an alert on unknown-kid rejections, and a check before the switch that every verifier reports k2 as known.',
            why: 'The incident was visible only as a rising 401 rate. Per-kid rejection counts point at the cause at once, and the gate turns the waiting time from a guess into an observation.',
          },
        ],
        result:
          'The intermittent 401s came from signing with k2 before the caches could contain it; instances recovered one by one as their caches expired. The safe schedule publishes k2 at 10:00, signs with it after 11:00 plus a margin, and removes k1 only after the last k1 token has expired plus skew.',
        incorrectApproach: {
          approach: 'Stop the errors by letting verifiers accept a token with an unknown kid when its `iss` claim names the right issuer, or by fetching the key from the token\'s `jku` header, until the caches catch up.',
          whyItFails:
            'Before the signature is verified, `iss`, `kid` and `jku` are all written by whoever made the token. An attacker sets `iss` correctly and invents a `kid`, or points `jku` at their own key set, and the verifier accepts a forged token. A token whose key cannot be found is rejected; the outage is fixed by the order of the rotation steps and by a bounded refetch from the configured key set.',
        },
      },
      {
        id: 'recall-credentials',
        type: 'recall',
        title: 'Recall: two credentials and a re-wrap',
        item: { kind: 'question', id: 'security-identity-014' },
      },
      {
        id: 'apply-rotation-incident',
        type: 'application',
        title: 'Application: diagnose a rotation incident',
        item: { kind: 'question', id: 'security-identity-012' },
      },
      {
        id: 'transfer-leaked-credentials',
        type: 'transfer',
        title: 'Transfer: from a scheduled key rotation to leaked credentials',
        item: { kind: 'question', id: 'security-crypto-003' },
        shift:
          'The credentials are a database password and a payment API key rather than a published signing key, and rotation is triggered by exposure in Git and an image rather than by a schedule.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Rotation is an overlap: old and new must both be valid until every party has moved.',
          'Signing keys: publish, wait at least the longest cache TTL, sign, keep the old key until its last token expires, then remove it.',
          'An unknown kid gets one bounded, rate-limited refetch of the configured key set; if the key is still missing, the token is rejected.',
          'Never accept unverifiable tokens; never use a key embedded in the token (jwk), and follow jku or x5u only to allow-listed locations.',
          'A compromised key is removed at once; broken sessions are the accepted cost.',
          'Passwords and API keys: create the second credential, deploy, verify the old one is unused, revoke. After a master-key rotation, data stays readable while the old version is enabled; re-wrap the data keys, not the data, to retire it.',
        ],
      },
    ],
    completion: { attempt: ['recall-credentials', 'apply-rotation-incident', 'transfer-leaked-credentials'] },
    resources: [
      { kind: 'primer', id: 'security/cryptography-secrets' },
      { kind: 'lesson', id: 'security-oauth-and-oidc' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations: 'Independent model review in three passes against fetched sources (RFC 6749, 9700, 8725, 9068, OIDC Core, OWASP, PostgreSQL 17 docs); RFC 7636, 7519 and 8252 from knowledge. No human review. KMS behaviour from knowledge only.',
      fingerprint: 'fbb005cacdcaad1f',
    },
  },
])
