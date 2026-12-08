# Mark as published before sending

The relay commits `PUBLISHED` first and sends afterwards, so a crash between the two loses the
event for good: the row says it went, Kafka never had it. That is at-most-once delivery. (A send
that fails with an exception happens to be repaired here, because the failure handler sets the row
back to `PENDING`; a process that dies gets no such chance.) Marking after the broker's acknowledgement, in the transaction that read the row,
gives at-least-once delivery instead: the worst case becomes a duplicate, which the consumer can
detect, rather than a loss, which nobody can.

Rejected by `RelayTest.publishesAgainAfterACrashBetweenSendAndMark`.
