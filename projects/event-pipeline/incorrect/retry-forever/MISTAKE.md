# Retry a failing event forever

The relay counts attempts but never parks a row. An event the broker will never accept (too
large, not authorised, rejected by a schema check) is retried every round, and because a round
stops at the first failure, every event behind it waits forever. A retry limit for failures that
retrying cannot fix turns them into a parked row that an operator can see and handle, and lets
the rest move.

Rejected by `RelayTest.parksAnEventThatCanNeverBePublishedAndMovesOn`.
