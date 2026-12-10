# Expire what was due when it was read

The sweeper selects due holds, then expires each by id: `update … set status = 'EXPIRED' where id
= :id`. Between the select and the update, a confirmation that was already charging can commit.
The update then waits for that confirmation's row lock, and afterwards tries to overwrite
CONFIRMED with EXPIRED and to return capacity that a paid booking holds.

In this schema the attempt fails: the check constraint on `reservation` refuses an EXPIRED row
with a booking reference, so the whole sweep rolls back with an error, and it fails the same way
whenever the race recurs. The constraint is a last line of defence; without it, the paid booking
would be released. Make the update itself require the state it acts on (`where id = :id and
status = 'HELD'`, and count the rows), or claim rows with `for update skip locked` so a row being
confirmed is not touched.

Rejected by `ConcurrencyTest.expiryRacingWithConfirmationNeverReleasesABooking`, which pauses a
confirmation inside the payment call while its hold expires and the sweeper runs.
