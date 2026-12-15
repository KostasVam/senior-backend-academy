# Shell-form entrypoint: SIGTERM never reaches Java

The shell form runs `/bin/sh -c "echo ...; java ...; echo ..."`. The shell is PID 1 and, because a command follows
`java`, it cannot replace itself with Java (some shells exec the last command of a `-c` string; this one is not
last). It does not forward SIGTERM, and as PID 1 in its namespace it has no default action for it either. `docker
stop` waits for its timeout and then sends SIGKILL: no graceful shutdown, in-flight requests cut off, exit code 137.
