# Refuse a repeated confirmation

Confirming a confirmed reservation returns 409. That keeps the data right, but a client whose first
request succeeded and whose response was lost (a timeout, a dropped connection) retries and is told
the confirmation failed, although the traveller was charged and booked. A repeated request should
get the same answer as the first: return the existing booking.

Rejected by `StateMachineTest.confirmingTwiceReturnsTheSameBooking` and
`ConcurrencyTest.duplicateConfirmationsAtOnceBookOnce`.
