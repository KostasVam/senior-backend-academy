# Retirement loses a race with itself

The item is loaded, changed in memory, and written by dirty checking when the transaction
commits. That is idempotent for requests one after another, but not for simultaneous ones: both
read the same version, and `@Version` lets only one of the two updates match, so the other
client gets 409 for a DELETE that should simply succeed. A client that retries a DELETE after a
timeout can cause exactly this. The test sends eight DELETEs at once; a run where no two overlap
would pass, which is unlikely but possible.

Rejected by `UpdateAndRetireTest.concurrentRetirementsAllSucceed`.
