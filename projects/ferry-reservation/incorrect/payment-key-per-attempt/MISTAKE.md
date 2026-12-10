# A new idempotency key for every attempt

Each confirmation attempt charges with a fresh idempotency key. If the process dies after the
provider charged but before the database committed, the reservation is still HELD and the client
retries, and the retry's new key makes the provider charge again: the traveller pays twice for one
booking. Derive the key from what must happen once (the reservation), so a retry finds the
earlier charge.

Rejected by `RecoveryTest.aConfirmationRetriedAfterACrashChargesOnce`.
