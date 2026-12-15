# A small diagnostics image: dig, curl, ss, ps, top, free, tcpdump, awk. Pinned base by digest.
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl dnsutils iproute2 procps tcpdump gawk \
 && rm -rf /var/lib/apt/lists/*
# Runs as an unprivileged user by default; tcpdump is run as root on purpose, inside the lab network only.
RUN useradd --uid 10001 --create-home lab
USER 10001
CMD ["sleep", "infinity"]
