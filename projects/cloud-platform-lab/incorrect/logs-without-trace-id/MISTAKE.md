# Log lines do not carry the trace id

The logs and the traces describe the same requests, but nothing joins them: from a slow trace you cannot find its
log lines, and from an error line you cannot find its trace. Add the current trace and span ids to every line
written inside a request.
