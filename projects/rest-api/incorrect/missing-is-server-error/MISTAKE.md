# A missing item answers 500

The lookup throws `NoSuchElementException` for an unknown id. Nothing maps it to 404, so the
client gets 500 and cannot tell "no such item" from a broken server.

Rejected by `CreateAndReadTest.missingEquipmentIsNotFound`.
