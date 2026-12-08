# A consumer that is not idempotent

The consumer applies every message it receives. With at-least-once delivery, a message can arrive
twice: the relay published it again after a crash, or the consumer committed its database
transaction and died before committing the offset. Each duplicate adds the points again. The
consumer has to remember which events it applied (here, by event id, in the same transaction as
the effect).

Rejected by `ConsumerTest.ignoresADuplicateEvent`,
`EndToEndTest.appliesEachEventOnceDespiteDuplicatePublication` and
`EndToEndTest.recoversAfterAConsumerCrashBeforeTheOffsetCommit`.
