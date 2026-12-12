# Passwords hashed with SHA-256

The password is stored as one unsalted SHA-256 digest. It is not the plaintext, which is why
this mistake survives review, but SHA-256 is built to be fast: an attacker with the stolen
table tries billions of candidates per second on a GPU, and with no salt every user with the
same password has the same hash, so one guess cracks all of them and precomputed tables work.
Adding a salt fixes the second problem, not the first. Store the output of a slow, salted
password-hashing function (Argon2id, scrypt or bcrypt) with its parameters, as
`DelegatingPasswordEncoder` does.

Rejected by `UserCredentialsTest.storesAHashThatVerifiesInsteadOfThePassword`,
`UserCredentialsTest.hashesAreSaltedAndUseASlowFunction`,
`UserCredentialsTest.theWorkFactorMeetsTheOwaspMinimum` and
`UserCredentialsTest.acceptsALongPassphrase` (the stored value has no `{id}` prefix and no cost
parameters, so none of them can verify or read it).
