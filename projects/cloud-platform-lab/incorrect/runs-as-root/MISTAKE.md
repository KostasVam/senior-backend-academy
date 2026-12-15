# The runtime image runs as root

The `USER` instruction is missing, so the JVM runs as uid 0 in the container. Nothing in the service needs root; a
compromise of the process would start with root's view of the container's files and of any mounted volume.
