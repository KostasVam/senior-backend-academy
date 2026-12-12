# rest-api revision 2: tenant isolation, password hashing, query budget (Part 7D)

Addresses `GAP-SEC-NO-EXECUTABLE-PRACTICE` (P7D.4: tenant isolation and password hashing in the
project) and `GAP-FWK-ORM-REGRESSION-GUARD` (P7D.5: query-count guard). Specification
`src/content/projects/rest-api.ts`, rev 2; starter and reference 1.1.0. Teaching stays in the
lessons `security-tenant-isolation`, `security-oauth-and-oidc` and
`security-cryptographic-hashing`, which the new stage links.

## What changed

- **New stage `tenant-isolation`** (depends on list, update-and-retire, batch).
  - `X-Test-User` stub (`web/TestUserStub.java`): alice and bob in tenant acme (1), carol in
    globex (2). It is documented in the code, the starter README and the spec as not
    authentication.
  - `V2__tenants_and_users.sql`, with V1 unchanged:
    - a `tenant` table and `equipment.tenant_id` (added, backfilled, then not null);
    - `unique (tenant_id, asset_tag)` in place of the global constraint, and a list index that
      starts with the tenant;
    - an `app_user` table.
  - Every repository method the service uses is scoped by tenant. Another tenant's item gets
    404, because 403 would confirm that the id exists. A tenant sent by the client (header,
    parameter or body) is ignored.
- **Password hashing.** `DelegatingPasswordEncoder` writes Argon2id with m=19456 KiB, t=2, p=1
  (the OWASP minimum) and keeps bcrypt for verification only. bcrypt may not be the default:
  Spring's `BCrypt` throws for passwords over 72 bytes, and the contract allows 128 characters.
  The teaching text rejects SHA-256.
  - The tests read the parameters back from the stored hash and require an OWASP Argon2id row
    (or one of the OWASP scrypt rows with r=8, from N=2^17 with p=1 to N=2^13 with p=10).
  - The tests accept a 100-character (200-byte) passphrase.
- **`persistence` stage.** `QueryCountTest` uses Hibernate `Statistics` (prepared-statement
  count, switched on at run time) to allow at most 3 statements for a page of 10 and a page
  of 50 across three categories. The budget covers the page, the count and one more statement,
  so a batch fetch fits. Without a fetch plan the pages cost 5 and 4 statements. It also asserts at least 1, so it cannot pass without
  counting. The existing N+1 experiment stays.
- **Exclusions.** The "Authentication and authorisation" exclusion is narrowed to
  authentication, roles and permissions, and row-level security (which a challenge covers).
- **Existing variants.** Seven of the nine existing incorrect variants were rebuilt on the new
  reference, each with the same single mistake. `hibernate-owns-schema` and
  `validation-only-in-application` are unchanged, because their overlays still apply.

## Dependency decision

Spring Security 7.2.0's `Argon2PasswordEncoder` references `org.bouncycastle.crypto.params.Argon2Parameters`.
This was checked with `javap` on the jar, and the Spring Security reference says: "The current
implementation of the Argon2PasswordEncoder requires BouncyCastle". Spring Boot 4.2.0 does not
manage Bouncy Castle, so `org.bouncycastle:bcprov-jdk18on:1.87` is pinned in `pom.xml`:

- it is the maintained artifact line (`-jdk15on` is discontinued);
- 1.87 was released on 2026-11-11;
- it is under the MIT-style Bouncy Castle Licence.

Only `spring-security-crypto` is added, with its version managed by Boot. The web layer of
Spring Security is not added.

Argon2id was chosen over bcrypt because the OWASP Password Storage Cheat Sheet now limits
bcrypt to legacy systems. bcrypt would need no extra dependency, but it refuses input over 72
bytes, which the 128-character contract allows.
The Password4j-based encoders that Spring Security 7 added would also need a dependency, and
they are newer and less widely deployed.

## Commands and results (2026-12-12)

The run used Windows 11 Pro 10.0.22000, JDK 21.0.5 (Temurin), Maven 3.9.10, Docker (Linux
containers) and `postgres:17.6` through Testcontainers.

```
JAVA21_HOME="C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot" npm run content:projects -- --run --only rest-api
rest-api starter 1.1.0: 18 files, 27.7 KiB, verification executed
rest-api reference 1.1.0: 43 files, 47.0 KiB, verification executed
1 project(s), 74.7 KiB of archives, 0 problem(s).

npm run content:projects
6 project(s), 384.6 KiB of archives, 0 problem(s).
```

- **Reference:** 48 of 48 tests pass.
- **Starter:** compiles, and all 48 tests fail, the 15 new ones included.

The new variants each fail only their intended tests:

| Variant | Failing tests |
| --- | --- |
| `trusts-client-tenant` | `TenantIsolationTest.ignoresATenantSuppliedByTheClient` |
| `missing-tenant-check-on-update` | `TenantIsolationTest.crossTenantUpdateIsNotFoundAndChangesNothing`, `TenantIsolationTest.ignoresATenantSuppliedByTheClient` (its cross-tenant PUT hits the same unscoped lookup) |
| `global-asset-tag` | `TenantIsolationTest.theAssetTagIsUniquePerTenant`, `TenantIsolationTest.theDatabaseScopesTheAssetTagToTheTenant` |
| `fast-password-hash` | `UserCredentialsTest.storesAHashThatVerifiesInsteadOfThePassword`, `UserCredentialsTest.hashesAreSaltedAndUseASlowFunction`, plus `theWorkFactorMeetsTheOwaspMinimum` and `acceptsALongPassphrase` (no `{id}` prefix) |
| `weak-hash-cost` | `UserCredentialsTest.theWorkFactorMeetsTheOwaspMinimum` |
| `no-fetch-plan` | `QueryCountTest.aPageCostsAFixedNumberOfQueriesWhateverItHolds` |

The older variants are still rejected by their listed tests. Some also fail new tests as a
direct consequence of the same mistake:

- `missing-is-server-error`: a cross-tenant read gets 500, not 404.
- `duplicate-is-server-error`: a duplicate tag or username gets 500.
- `hibernate-owns-schema`: no migrations, so nearly everything fails.

The other projects' `verification.json` files are byte-identical to HEAD (`git diff --quiet
HEAD`; lru-cache's file was committed in 25bd34b). Their sha256 hashes:

```
84e72286ac3d5a617d34baaef11889d2bbf2d0b6f088f4c1e5cee8938a30379d  event-pipeline
a79bea228040bb1c7f2b5e0d7a5e946e9c9d3f0d26b46a1b84a79250b2357f45  ferry-reservation
f79091cb2183246343190c55a3daca6882eb1f78e0cd55de62e937242dc9052b  lru-cache
bab9857380069772b4655b3808c63b987891206e3293b833624030e710ab781e  rate-limiter
5cb0792fe2aea0a6211c87549d2198e85d291dd9220181ad3b99166314aae372  satellite-telemetry
```

## Compatibility

The changes are in rev 2 and template 1.1.0:

- Existing workspaces keep their records, and the outdated notice shows the revision they
  started on.
- `tenant-isolation` starts as not started. No data migration is needed.
- `persistence` now also depends on `list`, which `QueryCountTest` needs.
- `persistence` gains `ac-query-budget`. A stage finished on rev 1 stays finished, so its
  completion text and the outdated notice are the only signals.
- The tests send `X-Test-User: alice` on every request, which earlier stages ignore.
- Before V2 exists, `PersistenceTest` writes rows without a tenant.

## Independent review (2026-12-12)

The reviewer approved after corrections. All findings were applied:

- bcrypt is no longer allowed as the default, and a long-passphrase test was added.
- A work-factor test was added, with the variant `weak-hash-cost`.
- The lesson link was reworded to what the lesson covers. A link to the primer
  `security/cryptography-secrets` was added: no lesson teaches salt and work factor.
- The query budget was raised to 3.
- A test now checks that usernames are unique per tenant.
- Claimed tenants are now tried on every endpoint.
- The stub's fail-open behaviour is documented.
- The wording and the variant count were fixed.
- After the re-review: the scrypt check accepts OWASP's equivalent rows, a stale comment in
  `missing-tenant-check-on-update` was corrected, and `fast-password-hash` lists all four tests
  it fails.

## Limitations

- The stub is not authentication: any client can name any test user.
- The tenant tests cover this API's operations only (create, batch, read, list, update and
  delete are each tried with a claimed tenant), and only the header, parameter and field names
  they try.
- `TestUserStub` checks only the controller methods that take a `Caller`. A filter that refuses
  unknown users on every path would fail closed.
- The password tests enforce the OWASP minimum cost, not a cost tuned to a latency budget, and
  they do not search the logs.
- The query count covers statements prepared through Hibernate, with three categories. It is
  exact only because nothing else uses the application while it counts.
- The specification review is a draft by the author. No second model or person has reviewed
  it yet.
