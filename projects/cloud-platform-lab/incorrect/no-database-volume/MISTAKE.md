# No named volume for the database

The database service mounts no volume. The postgres image declares `VOLUME /var/lib/postgresql/data`, so Docker
gives each new container an anonymous volume. `docker compose down` and `up` create a new container with a new,
empty anonymous volume: every reservation is gone (the old anonymous volume is left behind, unused). A named
volume is what makes the data outlive the container.
