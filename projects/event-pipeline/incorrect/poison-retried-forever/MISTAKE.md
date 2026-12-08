# A poison message retried forever

The error handler retries every failure without limit, and treats a message that can never be
processed like a transient failure. One malformed message then stops its partition: the consumer
retries it over and over, and every valid event behind it waits, while the lag grows. Messages
that cannot succeed should go to a dead-letter topic at once; transient failures get a bounded
number of retries.

Rejected by `EndToEndTest.movesAPoisonMessageAsideAndKeepsGoing`.
