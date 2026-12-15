# No readiness or startup probe

With neither a readiness nor a startup probe, a Pod counts as ready as soon as its container starts, about
20 seconds before Spring Boot can answer. (The liveness probe waits two minutes, so nothing restarts.) During a
rolling update the new Pods join the Service's endpoints while they are still starting, and requests fail.
