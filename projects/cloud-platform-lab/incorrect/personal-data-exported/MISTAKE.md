# Personal data reaches the tracing backend

The services put `customer.email` on spans, and the Collector forwards it to Jaeger, where everyone who can read
traces can read it and retention keeps it. Delete such attributes in the Collector (or never set them).
