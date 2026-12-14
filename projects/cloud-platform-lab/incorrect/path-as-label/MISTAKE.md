# The raw path is a metric label

`route=path` gives every order id its own label value, so every new order creates new time series: a dozen
buckets each, for each status code. Prometheus' memory and query cost grow without bound, and the per-route view
the dashboard and alerts need disappears into thousands of series. Label by the route template.
