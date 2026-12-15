# The correctness check only looks at the reservations

The check verifies charges and passengers but never compares the inventory's counts with the reservations. A
restore (or a bug) that leaves `confirmed` out of step with the bookings passes: the next customer is told a
sailing is full when it is not, or worse, is sold a seat that does not exist.
