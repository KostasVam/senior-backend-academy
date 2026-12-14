# The .dockerignore excludes nothing

Every file in `app/` is sent as build context: build output in `target/`, editor folders and any local `.env`.
They can end up in the image through `COPY`, and a change to any of them invalidates the build cache.
