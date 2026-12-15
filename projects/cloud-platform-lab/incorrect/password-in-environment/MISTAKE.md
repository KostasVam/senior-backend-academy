# The database password in environment variables

The password is set as `SPRING_DATASOURCE_PASSWORD` and `POSTGRES_PASSWORD`. It works, but anyone who can run
`docker inspect` (or read `/proc/<pid>/environ`) sees it, it is copied into crash reports and process listings, and
it ends up in the Compose file. The reference mounts it as a file.
