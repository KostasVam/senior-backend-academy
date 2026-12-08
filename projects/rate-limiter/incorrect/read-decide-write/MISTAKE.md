# Read, decide in Java, write back

The arithmetic is right, but it runs in Java between a read and a write. Two instances (or two
threads) that read the bucket before either writes both see the same tokens and both admit:
the limit holds only when requests never overlap. Doing the read, the decision and the write in
one Lua script makes them one step, because Redis runs a script without interleaving other
commands. (A WATCH/MULTI/EXEC transaction that retries on conflict would also work.)

Rejected by `AtomicityTest.requestsHeldBackTogetherStillAdmitOnlyTheCapacity`, which holds every write back
until all ten requests have read, so the overlap does not depend on luck.
