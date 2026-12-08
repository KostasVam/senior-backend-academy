# The request body is not validated

Without `@Valid` the constraints on `CreateRequest` are never checked. A blank name or a bad
asset tag is stored; a negative quantity reaches the database, whose check constraint rejects
it, so the client gets a generic conflict instead of a 400 that names the field; a missing
name fails with a `NullPointerException` and a 500.

Rejected by `CreateAndReadTest.rejectsInvalidFieldsAndStoresNothing` and `CreateAndReadTest.rejectsMissingFields`.
