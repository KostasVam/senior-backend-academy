# Equipment API: starter

Build a small equipment-management API in Java 21 with Spring Boot, PostgreSQL and Flyway: create,
read, update, list and retire items, with validation, pagination, consistent errors, optimistic
locking and an all-or-nothing batch, then keep tenants apart and store passwords as slow, salted hashes. The
project page in Senior Backend Academy describes each stage, its acceptance criteria and hints.

## Requirements

- JDK 21 (`java -version`) and Maven 3.9 or newer (`mvn -v`)
- Docker, or another container runtime that Testcontainers supports: the tests start their own
  PostgreSQL container (`postgres:17.6`) and remove it afterwards
- About 1 GB of disk for Maven downloads and the PostgreSQL image

## Run the tests

```
mvn test
```

The first run downloads Spring Boot, its dependencies and the PostgreSQL image. At first every
acceptance test fails: there is no schema and no endpoint yet. The tests are the specification.
They talk to the application over HTTP, so any internal design that keeps the contracts below
passes them.

| Stage | What to write | Tests |
| --- | --- | --- |
| schema | the first Flyway migration, then the entities | `PersistenceTest` (all but the restart test) |
| create-and-read | `POST`, `GET /{id}`, validation, problem documents | `CreateAndReadTest` |
| list | `GET` with pagination and filters | `PaginationTest` |
| update-and-retire | `PUT` with optimistic locking, `DELETE` as retirement | `UpdateAndRetireTest` |
| batch | `POST /batch` in one transaction | `TransactionTest` |
| tenant-isolation | the test identity, a V2 migration, queries and uniqueness scoped by tenant, password hashing | `TenantIsolationTest`, `UserCredentialsTest` |
| persistence | restart safety; a query budget for the list; review | `PersistenceTest.dataSurvivesARestartOfTheApplication`, `QueryCountTest` |

Run one class with `mvn test -Dtest=CreateAndReadTest`.

To try the API by hand: `docker compose up -d` starts PostgreSQL on 127.0.0.1:5432 with the
throwaway local credentials in `compose.yaml`, and `mvn spring-boot:run` starts the API on port
8080. `docker compose down` stops it (add `-v` to delete this project's data volume).

## API contract

All bodies are JSON. Errors are problem documents (RFC 9457, `application/problem+json`) with
`type`, `title`, `status` and `detail`; field errors are listed in `errors` as
`{"field": ..., "message": ...}`, every invalid field at once. Each 400 (invalid fields,
malformed JSON, a parameter that cannot be converted) has the type ending in `invalid-request`;
the other types end in `unauthenticated` (401), `not-found`, `duplicate-asset-tag`,
`duplicate-username`, `stale-version` or `constraint-violation`. Responses never contain SQL, exception or Java class names. (The
reference also answers 503 `unavailable` when the database cannot be reached; no test checks it.)

An item:

```json
{
  "id": "6f1c…", "assetTag": "LAP-0042", "name": "ThinkPad T14", "category": "laptop",
  "status": "ACTIVE", "quantity": 3, "version": 0,
  "createdAt": "2026-12-08T10:00:00.123456Z", "updatedAt": "2026-12-08T10:00:00.123456Z"
}
```

| Request | Success | Errors |
| --- | --- | --- |
| `POST /api/equipment` with `assetTag`, `name`, `category`, `quantity` | 201, the item, `Location: /api/equipment/{id}` | 400 invalid field or unknown category, 409 duplicate asset tag |
| `GET /api/equipment/{id}` | 200, the item, `ETag: "<version>"` (also on POST and PUT) | 404, 400 if the id is not a UUID |
| `GET /api/equipment?page=0&size=20&category=laptop&status=ACTIVE` | 200, `{"items", "page", "size", "totalItems", "totalPages"}`, ordered by asset tag | 400 if `page` < 0 or `size` outside 1 to 100 |
| `PUT /api/equipment/{id}` with `name`, `category`, `quantity`, `version` | 200, the item with the version incremented; a retired item can be corrected and stays retired | 400, 404, 409 `stale-version` if `version` is not the current one |
| `DELETE /api/equipment/{id}` | 204; the item stays, with status `RETIRED` and the version incremented once; repeating it, even at the same moment from several clients, also gives 204 | 404 |
| `POST /api/equipment/batch` with a JSON array of 1 to 100 items | 201, `{"items": [...]}`: all created | 400 (field names like `items[1].name`, `items[2].category`, or `items` for the length) or 409; then nothing is stored |
| `POST /api/users` with `username`, `password` (stage tenant-isolation) | 201, `{"id", "username"}`: never the password or its hash | 400 (`username` is 3 to 40 of `a-z`, `0-9`, `.`, `_`, `-`, starting with a letter; `password` is 12 to 128 characters; the error never repeats the password), 409 `duplicate-username` within the tenant |

Timestamps are ISO-8601 instants in UTC. The tests compare the item returned by `POST` with
the one a later `GET` returns, exactly, so the times must not change on the way through the
database: PostgreSQL stores microseconds, so produce them at that precision (for example with
`Clock.tick(Clock.systemUTC(), Duration.ofNanos(1_000))`); `Instant.now()` can carry finer digits.

Field rules: `assetTag` matches `[A-Z]{2,5}-[0-9]{3,8}` and never changes; `name` is not blank,
at most 200 characters, stored without surrounding spaces; `category` is `laptop`, `monitor` or
`tool`; `quantity` is 0 to 100,000; a new item has status `ACTIVE` and version 0. The asset tag
of a retired item stays taken. From stage tenant-isolation on, the asset tag is unique within a
tenant: two tenants may use the same tag.

## Test identity (stage tenant-isolation)

**This is not authentication.** Every request names its user in the header `X-Test-User`, and
any client can name any user. The header stands in for what a verified identity would supply,
such as the subject and a tenant claim of an access token checked by an OAuth 2.0 resource
server, so that the project can practise authorization without building authentication.

| `X-Test-User` | Tenant (`tenant.code`, `tenant.id`) |
| --- | --- |
| `alice` | `acme`, 1 |
| `bob` | `acme`, 1 |
| `carol` | `globex`, 2 |

- A missing header or another name: 401, type `unauthenticated`, with a `WWW-Authenticate` header.
- The tenant comes from the user and from nothing else: a tenant id or code in a header (for
  example `X-Tenant-Id`), a query parameter or the body is ignored.
- Every operation acts within the caller's tenant. An item of another tenant is answered
  exactly like an id that does not exist: 404 `not-found` for read, update and delete, and it is
  absent from lists. Not 403: a 403 would confirm that the id exists in some other tenant.
- The tests send `X-Test-User: alice` with every request unless they name another user, so the
  stages before this one are not affected by the header.

## Schema contract

Some tests write to the database directly, as another program could, so the names matter:

- `category (id bigint generated identity primary key, code varchar unique not null, name varchar not null)`,
  with the rows `laptop`, `monitor` and `tool` inserted by the migration.
- `equipment (id uuid primary key, asset_tag varchar unique not null, name varchar not null,
  category_id bigint not null references category, status varchar not null, quantity integer not null,
  version bigint not null, created_at timestamptz not null, updated_at timestamptz not null)`.
- The database itself refuses a duplicate `asset_tag`, an unknown `category_id`, a `status`
  other than `ACTIVE` or `RETIRED`, and a negative `quantity`.
- The schema is created by Flyway migrations in `src/main/resources/db/migration`; Hibernate only
  validates it.

From stage tenant-isolation on, a second migration (V2; V1 stays as it is) adds:

- `tenant (id bigint primary key, code varchar unique not null, name varchar not null)` with the
  rows `(1, 'acme')` and `(2, 'globex')`.
- `equipment.tenant_id bigint not null references tenant`, and `unique (tenant_id, asset_tag)`
  in place of the unique `asset_tag`.
- `app_user (id uuid primary key, tenant_id bigint not null references tenant, username varchar not null,
  password_hash varchar not null, created_at timestamptz not null, unique (tenant_id, username))`.
  `password_hash` holds Spring Security's `{id}hash` format from Argon2id (`{argon2}`) or scrypt
  (`{scrypt}`), at least at the OWASP minimum cost (Argon2id m=19456 KiB with t=2, or an
  equivalent row; scrypt N=2^17, r=8, p=1, or an equivalent row); the tests read the parameters from the hash and check it
  with `DelegatingPasswordEncoder`. Not bcrypt as the default: it refuses passwords over 72
  bytes, and a 128-character password can be up to 512 bytes.

## Layout

- `EquipmentApplication.java`: the entry point
- `web`, `service`, `persistence`: the three layers; each `package-info.java` says what belongs there
- `src/test/java/academy/equipment/`: the acceptance tests and `ApiTestSupport`, which starts
  PostgreSQL and the application

You may add tests and classes. Changing the given tests changes what they prove.
