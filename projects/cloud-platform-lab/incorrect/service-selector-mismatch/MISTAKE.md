# The Service selects no Pods

The Service's selector is `app: ferry`, but the Pods are labelled `app.kubernetes.io/name: ferry`. The Service
exists and has a cluster IP and a DNS name, but its EndpointSlice is empty: every connection to it fails.
