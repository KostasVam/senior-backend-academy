# The client's version is ignored

The entity has a `@Version` column, but the update never compares it with the version the
client sent. A client holding an old copy overwrites a newer change without noticing: the
lost-update problem. `@Version` alone only protects the moment between this request's read
and write, not the time the client spent editing its copy.

Rejected by `UpdateAndRetireTest.rejectsAStaleVersionAndKeepsTheNewerValue`.
