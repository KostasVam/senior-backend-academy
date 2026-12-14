# A liveness probe that kills the JVM while it starts

No startup probe, and a liveness probe that fails after one missed check every 2 seconds. The JVM needs longer than
that to start under its CPU share, so the kubelet restarts the container before it ever becomes ready: restarts
with increasing back-off, the classic `CrashLoopBackOff` that is not a crash.
