# The batch is not one transaction

Each item is saved in its own transaction. When the third item of a batch is rejected, the
first two are already committed: the client receives an error, but part of the batch is stored.

Rejected by `TransactionTest.rollsBackTheWholeBatchWhenTheDatabaseRejectsOneItem` and
`TransactionTest.rollsBackWhenAnItemCollidesWithStoredData`.
