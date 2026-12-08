# Deduplicate by the wrong key

The consumer records the order id instead of the event id. A redelivered placement is still
recognised, but so is the cancellation of the same order: a different event, wrongly skipped as
a duplicate. The idempotency key must identify one event, not the thing the event is about.

Rejected by `ConsumerTest.appliesEveryEventOfTheSameOrder` and
`EndToEndTest.keepsTheOrderOfEachOrdersEvents`.
