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
- **Indexes.** The unique constraint indexes `asset_tag`; `(category_id, status, asset_tag)`
  serves the filtered, ordered lists. The list query loads categories with an entity graph: one
  query per page, not one per item.
- **Errors.** Errors are problem documents with a stable `type`; nothing from SQL or a stack
  trace reaches the client. A database that cannot be reached gives 503 with `Retry-After`, and
  anything unexpected a logged 500 `internal-error`. Framework errors not overridden in
  `ApiErrors` (an unsupported method, an unknown path) keep Spring's default problem type,
  `about:blank`.
