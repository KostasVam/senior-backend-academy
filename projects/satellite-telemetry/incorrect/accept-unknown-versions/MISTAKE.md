# Accept any schema version

Messages of a version the reader does not know are read as if they were version 1. A newer
version may have changed what a field means (a value in millivolts instead of volts, a sequence
that restarts per pass), so the reader silently stores wrong data. Ignoring unknown optional
fields is safe; reading an unknown version is not. Reject it with a reason, and upgrade readers
before producers start sending it.

Rejected by `test_events.test_rejects_a_version_it_does_not_know`.
