# The restore overwrites whatever is there

With `--clean --if-exists` and no check, the restore job "works" every time, including when it is run by mistake
against the live database: every booking made since the backup is dropped, along with the evidence that it
existed. A restore must refuse a database that is not empty.
