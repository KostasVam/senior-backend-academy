# The disruption budget allows every eviction

`minAvailable: 0` is a budget in name only: a node drain evicts both replicas at once and the service is down until
the new Pods are ready. With two replicas, `minAvailable: 1` (or `maxUnavailable: 1`) keeps one serving.
