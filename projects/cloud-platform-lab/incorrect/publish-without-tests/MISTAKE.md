# The publish job does not wait for the tests

`publish` needs only `build`, so it runs in parallel with `test`, and an image whose tests fail is still pushed (and
promoted). Every job a gate must hold back has to list the gating job in `needs`, directly or through another job.
