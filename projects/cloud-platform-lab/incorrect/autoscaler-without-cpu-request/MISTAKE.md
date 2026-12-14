# No CPU request on the autoscaled workload

The HorizontalPodAutoscaler computes utilisation as usage divided by the request. Without a CPU request it cannot,
reports `FailedGetResourceMetric` ("missing request for cpu") and never scales, however busy the Pods are.
