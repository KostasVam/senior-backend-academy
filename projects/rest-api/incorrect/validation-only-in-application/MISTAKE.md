# Rules checked only by the application

The migration has no check constraints. The API still validates its input, but a script, a
migration or another service writing to the table can store a negative quantity or an unknown
status, and nothing stops it.

Rejected by `PersistenceTest.databaseRejectsANegativeQuantity` and `PersistenceTest.databaseRejectsAnUnknownStatus`.
