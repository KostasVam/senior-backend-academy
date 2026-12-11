# The listener leaves its context on the thread

The listener opens a context from the record's headers but never closes it. Each record's own
"event applied" line still looks right, because the next `open` overwrites the ids. But the MDC is
a thread-local map on a thread the container reuses for every record. Between records, and in
every line the container, the error handler or the dead-letter recoverer writes on that thread,
the last record's correlation id and trace id stay, so those lines are attributed to an order they
have nothing to do with. The same leak in an HTTP filter labels the next request on that pool
thread. Open the context in try-with-resources, and restore the MDC as it was.

Rejected by `LogContextTest.theListenerRestoresTheMdcAfterEachRecord`, which calls the listener
directly and finds the MDC not empty afterwards.
