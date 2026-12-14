# Published on every interface

The API's port is published as `"8080"`, which binds an ephemeral host port on all interfaces (0.0.0.0 and ::), so
anyone on the same network can reach the lab service. Lab services bind to 127.0.0.1 unless there is a reason not to.
