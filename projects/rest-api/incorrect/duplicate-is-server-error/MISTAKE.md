# A duplicate asset tag answers 500

The database rejects the duplicate, but the violation is not translated, so the client gets
500 Internal Server Error, which reports a fault on the server and may invite a retry, instead
of 409 Conflict, which says the request conflicts with stored data and will not succeed as it is.

Rejected by `CreateAndReadTest.rejectsDuplicateAssetTag`, among others (every test that expects 409 for a
duplicate, including the batch tests).
