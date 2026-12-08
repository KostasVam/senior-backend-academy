# The script is never reloaded

The script is loaded once, at the first request, and afterwards only EVALSHA is sent. Redis keeps
loaded scripts in memory only: after a restart or a failover to a replica that never loaded
them, every call fails with NOSCRIPT until the application is restarted. On NOSCRIPT, send the
script again with EVAL (or SCRIPT LOAD) and carry on.

Rejected by `FailureTest.survivesTheLossOfTheScriptCache`.
