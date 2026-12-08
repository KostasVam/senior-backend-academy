# Partial refill is thrown away

The refill adds only whole tokens but moves the timestamp to now, so any time short of a whole
token is lost. A client that asks every 600 ms of a one-per-second bucket never gets a token:
each request resets the clock. The bucket must keep partial progress (here as whole units of
one millisecond's refill) or leave the timestamp where the counted time ends.

Rejected by `RefillTest.keepsPartialRefillBetweenRequests`, among others.
