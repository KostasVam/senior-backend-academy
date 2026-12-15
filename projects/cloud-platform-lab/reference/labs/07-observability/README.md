# Lab 7: Metrics, traces, logs, alerts, and the dashboard that answers one question

**Goal.** Instrument a service so that, when its dependency degrades, you can tell from the telemetry alone:
- **that** users are affected: an alert on the objective, not on a cause;
- **where** the time goes: the dependency histogram and the trace;
- **which requests** are affected: log lines joined to their traces.

Then check that the telemetry pipeline itself does no harm:
- bounded metric labels;
- no personal data in traces.

**Prerequisites.** The lessons "Observability: instrumentation" and "SLOs, alerting and dashboards". The existing lessons on latency attribution and logging help.

**Environment.** One Compose project, `sba-observability`:
- **The services.** `orders` calls `inventory` through `toxiproxy`, a proxy the checks slow down or break through its API.
- **The telemetry stack.** Prometheus, Grafana (anonymous read-only), the OpenTelemetry Collector and Jaeger.
- **Resources.** About 1 GB of memory and 1.5 GB of images.
- **Ports.** Published on 127.0.0.1 only. `docker compose -p sba-observability port grafana 3000` shows one.
- **Data.** All synthetic; the customer e-mail addresses end in `.invalid`.

## The pieces

**Supplied:**
- `compose.yaml`;
- `service/app.py`, the service;
- `service/tracing.py`, a minimal W3C trace-context and OTLP/JSON exporter, written with the standard library so that you can read all of it. Use the OpenTelemetry SDK in real services.
- `prometheus/prometheus.yml`;
- `prometheus/rules.test.yml`, the unit tests of your rules;
- the Grafana provisioning.

**Yours:**
- `service/telemetry.py`, the metrics and logs;
- `prometheus/rules.yml`;
- `otel/collector.yaml`;
- `grafana/dashboards/orders.json`;
- `findings.yaml`.

## The objectives

For `GET /orders/{id}`:
- 99% of requests succeed (no 5xx);
- the 95th percentile of latency stays under 250 ms.

## Tasks

1. **Metrics** (`telemetry.py`).
   - **Request histogram.** Name it `orders_request_duration_seconds`, labelled by:
     - `route`, the route **template** that app.py passes, never the path;
     - `method`;
     - `code`.

     Choose buckets around the objective: you cannot read a 250 ms threshold from buckets at 100 ms and 500 ms.
   - **Saturation.** A gauge `orders_inflight_requests`.
   - **The dependency.** A histogram `orders_dependency_duration_seconds{dependency, outcome}` and a counter `orders_dependency_errors_total{dependency}`.
2. **Logs** (`telemetry.py`). One JSON object per line. Inside a request, include the current `trace_id` and `span_id` from `tracing.current`.
3. **Rules** (`prometheus/rules.yml`).
   - **Recording rules, these names exactly:**
     - `route:orders_request_duration_seconds:p95_1m`, the p95 by route from summed bucket rates;
     - `orders:request_errors:ratio_rate1m` and `orders:request_errors:ratio_rate5m`, the 5xx share of `GET /orders/{id}`. Each must be 0, not empty, when nothing has failed.
   - **Alert rules:**
     - `OrdersLatencyHigh`: the p95 above 0.25 for 30 s;
     - `OrdersErrorBudgetBurn`: a multi-window burn rate, 14.4 times the 1% budget over both 5 min and 1 min.
     - Both carry `severity: page`.
     - `OrdersLatencyHigh` is a deliberately simple percentile-threshold page, so the lab can trigger it in minutes. In production, prefer a latency SLO with burn-rate alerts (lesson *SLO alerting and dashboards*, item sre-targets-013).
   - **Test them:**

     ```
     promtool test rules prometheus/rules.test.yml
     ```

     The production windows are 1 h and 5 min; the lab compresses them so that alerts fire within minutes.
4. **The Collector** (`otel/collector.yaml`).
   - Receive OTLP over HTTP and export to Jaeger.
   - Processors, in this order:
     1. `memory_limiter`;
     2. an `attributes` processor that **deletes** `customer.email`.
   - Batch in the exporter, with `sending_queue.batch` (`flush_timeout: 1s`, `min_size: 512`, `sizer: items`). Collector v0.167.0 deprecates the `batch` processor: it still works but logs a migration warning.
   - Validate it with:

     ```
     docker run --rm -v "$PWD/labs/07-observability/otel:/etc/otelcol" otel/opentelemetry-collector-contrib:0.167.0 validate --config=/etc/otelcol/collector.yaml
     ```
5. **The dashboard** (`grafana/dashboards/orders.json`, uid `orders`).
   - Its description states the one question it answers.
   - Panels for:
     - the error ratio;
     - the p95 against the objective;
     - requests by status code;
     - the dependency's p95 and failures;
     - requests in flight.
   - Every query must return data under load.
6. **Run it:**

   ```
   docker compose -p sba-observability -f labs/07-observability/compose.yaml up -d --build --wait
   ```

   Generate some traffic, for example by running `curl -s http://127.0.0.1:<port>/orders/$RANDOM` in a loop, then look at Grafana and Jaeger.
7. **The experiment. Record what you observe in `findings.yaml`.**
   1. Under steady load, read the p95.
   2. Add 300 ms of latency to the inventory proxy:

      ```
      curl -X POST http://127.0.0.1:<toxiproxy port>/proxies/inventory/toxics -d '{"type":"latency","attributes":{"latency":300}}'
      ```

   3. Wait for `OrdersLatencyHigh`, read the new p95, and find which signal shows the time is spent in inventory.
   4. Remove the toxic.
   5. Add a `timeout` toxic, wait for `OrdersErrorBudgetBurn`, and remove it again.

   Record the values you saw, not values copied from anywhere else.
8. **Verify:** `python lab.py verify observability`. **Clean up:** `python lab.py down observability`.

## What the checks look at

- **Rules:** `promtool check rules` passes, and so do your rules' unit tests.
- **The Collector:** its configuration validates.
- **Under synthetic load:**
  - **Bounded labels.** 300 new order ids and 50 unknown paths must not create series of their own: at most 3 route values and 150 bucket series.
  - **One trace across both services.** A request sent with a known `traceparent` appears in Jaeger with spans from both services and an `http.route`, and no span keeps `customer.email`.
  - **Logs joined to traces.** That request's log line carries its trace id.
  - **The dashboard.** Grafana serves it; it has the required panels, and every query returns data.
  - **Slowness.** Adding latency to inventory fires `OrdersLatencyHigh` within 4 min; inventory's p95 shows the time; the error alert stays quiet.
  - **Failure.** A timeout toxic fires `OrdersErrorBudgetBurn`, and it resolves after the fix.
- **Your findings.** Your recorded values are plausible: a baseline under 250 ms, a rise of at least 180 ms, and the right alert names.

## Limitations

- **Tracing.** `tracing.py` is a teaching implementation:
  - no sampling decisions;
  - no retries;
  - no resource detection;
  - no metrics or logs over OTLP.

  The lesson shows the SDK and agent equivalents.
- **One of each.**
  - One Prometheus without long-term storage.
  - One Collector without a queue on disk.
  - Jaeger in memory: its traces vanish on restart.

  A platform for many teams is the subject of the Observability Platform design exercise.
- **Lab windows.** The alert windows and scrape intervals are compressed; production values are discussed in the lesson.

## Related in the Academy

- **Lessons:** "Observability: instrumentation", "SLOs, alerting and dashboards", latency attribution, logging.
- **Design:** the Observability Platform.
