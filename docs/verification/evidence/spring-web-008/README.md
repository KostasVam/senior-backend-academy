# Evidence: spring-web-008 (JWT validation with two identity providers)

This is an integration test of the claims in content item `spring-web-008`, run against real Spring Security code. It is not part of the application build or of CI.

- **Stub identity provider** (`StubIdentityProvider`):
  - it runs on the JDK's built-in HTTP server on localhost;
  - it serves an OpenID Connect discovery document and a JWK set;
  - it counts every request, can publish new keys, and can go down (HTTP 503).
- **Decoders under test:**
  - The one Spring Boot builds for `issuer-uri`: `SupplierJwtDecoder` over `JwtDecoders.fromIssuerLocation`.
  - `JwtIssuerAuthenticationManagerResolver`.

## Versions

Every version is declared in `pom.xml`:

| Profile | Spring Security | Spring Framework | Nimbus JOSE + JWT | Jackson | Matches |
|---|---|---|---|---|---|
| `sec6` | 6.5.11 | 6.2.19 | 9.37.4 | 2.21.4 | Spring Boot 3.5.16 |
| `sec7` | 7.2.0 | 7.1.0 | 10.9.1 | 3.1.8 (`tools.jackson`) | Spring Boot 4.2.0 |

Each profile uses the Nimbus version that its Spring Security release declares. Tests were run with JDK 21.0.5 and Maven 3.9.10.

## Run

```sh
mvn -B test -P sec6
mvn -B test -P sec7
# the cache-expiry test takes about six minutes:
mvn -B test -P sec6 -Dlong=true -Dtest='ResourceServerBehaviourTest#cachedKeysStopWorkingAfterTheCacheExpiresDuringAnOutage'
```

## Observed on 2026-12-07

Results were identical on both profiles: 7 tests, 0 failures. The long test was run separately.

| Claim in the item | Observed |
|---|---|
| An unknown issuer is rejected before any key is fetched | `InvalidBearerTokenException` ("Invalid issuer"); the untrusted issuer and the trusted one each received 0 requests |
| `iss` only selects the manager, and full validation follows | A token with a trusted `iss` and a forged signature (same `kid`, other key) was rejected with "Invalid signature" after 1 discovery request. A genuine token then authenticated |
| Discovery is lazy, and keys are cached | 0 requests before the first token; after five tokens, 1 discovery request and 1 JWK set fetch |
| An unknown `kid` triggers a JWK set refresh | Right after rotation, the token with the new key was accepted; JWK set fetches went from 1 to 2 |
| Provider down: cached keys work and new keys fail | Token with a cached key accepted; token with a new key rejected (`JwtException`, 503 on the JWK set) |
| Provider down: cached keys work only until the five-minute cache expires | Checked every minute after the provider went down: accepted at 60, 120, 180 and 240 s; rejected at 300 and 360 s |
| Per-issuer converters map different claim layouts to one set of authorities | Issuer A (`roles`) and issuer B (`realm_access.roles`) both gave `ROLE_ORDERS_ADMIN` |

Spring Security 7.2.0 also adds a `FACTOR_BEARER` authority to bearer-token authentications. The item does not discuss it, and the converter test ignores factor authorities.

## Limits

- The stub serves a minimal discovery document. It does not imitate the caching headers or the error behaviour of a particular commercial provider.
- Audience validation and the 60-second clock skew are documented in the Spring Security reference, and were not tested here.
