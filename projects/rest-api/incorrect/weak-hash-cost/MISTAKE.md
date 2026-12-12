# The password hash is too cheap

The algorithm is right (Argon2id, a random salt, the `{argon2}` prefix), but the cost is 1 MiB
of memory and one iteration instead of the OWASP minimum of 19 MiB and two iterations. The
salt still makes every hash unique; what is lost is the price of each guess, which is the
reason for a slow function in the first place. The parameters are written into every stored
hash (`$argon2id$v=19$m=1024,t=1,p=1$...`), so the test reads them back and refuses the hash.
Tune the cost against your login latency budget, never below the minimum.

Rejected by `UserCredentialsTest.theWorkFactorMeetsTheOwaspMinimum`.
