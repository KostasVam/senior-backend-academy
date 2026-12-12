# Equipment API: reference implementation

One correct solution, with the same acceptance tests as the starter. Compare it with yours after
you have written your own; other designs are equally correct.

```
mvn test
```

The tests pass on the environment named on the project page; the verification line next to
the download says when they last ran. The API and schema contracts are in the
starter's README.

## Design notes

- **Layers.** `web` (controllers, request records, `ApiErrors`) calls `service`
  (`EquipmentService`, one transaction per public method), which uses `persistence` (entities
  and Spring Data repositories). Nothing points the other way: the service does not know HTTP,
  and the entities never reach the controllers.
- **DTOs.** The service returns `EquipmentView` records built inside the transaction, and
  `spring.jpa.open-in-view` is off, so no lazy loading happens while a response is written.
- **Validation twice, on purpose.** Bean Validation on the request records gives 400 responses
  that name the field. The database's unique, foreign-key and check constraints hold whatever
  writes to the table, and the unique constraint is the only reliable guard against two requests
  racing for the same asset tag; `ApiErrors` turns its violation into 409.
- **Optimistic locking.** The client sends the version it last saw. The service compares it
  (stale copy: 409), and `@Version` makes the update conditional, which catches two requests
  that pass the comparison at the same moment.
- **Retirement.** `DELETE` runs one conditional `update ... where status <> 'RETIRED'`. Loading
  the entity and changing it would make the second of two simultaneous DELETEs fail its
  `@Version` check with 409 (the test `concurrentRetirementsAllSucceed` forces that case); the conditional statement
  makes it match nothing instead.
- **Batch.** `createAll` inserts every item in one transaction and flushes before returning, so a
  violation on the last item rolls back the first ones.
- **Timestamps.** The clock ticks in microseconds, the precision PostgreSQL stores. With a finer
  clock (100 ns on Windows), the response to `POST` showed a time the next `GET` no longer
  returned. The acceptance tests found this in the first version of this reference.
- **Indexes.** V1's unique constraint indexed `asset_tag` and `(category_id, status, asset_tag)`
  served the filtered lists; V2 replaces both with `(tenant_id, asset_tag)` (unique) and
  `(tenant_id, category_id, status, asset_tag)`, because every list now starts with the tenant.
  The list query loads categories with an entity graph: one query per page, not one per item.
  `QueryCountTest` guards that with Hibernate's statistics (at most three statements a page,
  which also admits a batch fetch), so removing the entity graph fails a test instead of only
  slowing production down.
- **Tenants.** `TestUserStub` turns the `X-Test-User` header into a `Caller` (user and tenant)
  before a controller method that takes one runs; a method without the parameter gets no check,
  so a filter refusing unknown users on every `/api/**` path would be the fail-closed design. It is not authentication: anyone can send the header. It
  stands for the verified token a real deployment would check. Every service method takes
  the `Caller`, and every repository method the service uses takes the tenant; the inherited
  `findById` and `existsById` are never called, because they are not scoped. Another tenant's
  item gives 404, like an id that does not exist: a 403 would confirm that the id is in use
  elsewhere. Nothing the client sends (a header, a parameter, a body field) chooses the tenant.
  The asset tag is unique per tenant (`unique (tenant_id, asset_tag)`), since a global
  constraint lets one tenant block and detect another's tags.
- **Passwords.** `PasswordHashing` registers a `DelegatingPasswordEncoder` that writes Argon2id
  (19 MiB, 2 iterations, parallelism 1, the OWASP minimum) as `{argon2}$argon2id$...`, and can
  still verify bcrypt, so the algorithm and its cost can change later. bcrypt is never the
  default: it refuses passwords over 72 bytes, and the API accepts 128 characters. Not SHA-256: it is fast
  by design, which is what an attacker who stole the table wants. Spring's
  `Argon2PasswordEncoder` needs Bouncy Castle (`bcprov-jdk18on`), which Spring Boot does not
  manage, so `pom.xml` pins its version. Only `spring-security-crypto` is used, not the Spring
  Security filters. Each Argon2 hash takes 19 MiB of memory while it runs, so a login endpoint
  would need a limit on concurrent hashing.
- **Errors.** Errors are problem documents with a stable `type`; nothing from SQL or a stack
  trace reaches the client. A database that cannot be reached gives 503 with `Retry-After`, and
  anything unexpected a logged 500 `internal-error`. Framework errors not overridden in
  `ApiErrors` (an unsupported method, an unknown path) keep Spring's default problem type,
  `about:blank`.
