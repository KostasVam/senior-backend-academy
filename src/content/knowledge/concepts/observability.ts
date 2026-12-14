import { defineKnowledge } from '../../define'

/**
 * Part 7E: observability concepts. Application logging is in web-backend.ts and capacity in
 * distributed-systems.ts; the executable practice is the cloud-platform-lab project (lab 7) and
 * the Observability Platform design.
 */
export default defineKnowledge([
  {
    id: 'metrics-instrumentation',
    title: 'Metrics instrumentation: types, labels and percentiles',
    aliases: ['counter', 'gauge', 'histogram', 'label cardinality', 'RED method', 'USE method', 'Prometheus', 'histogram_quantile', 'bucket boundaries'],
    domain: 'software-engineering',
    summary:
      'Metrics are numeric time series: counters that only grow, gauges that go up and down, and histograms that count observations in buckets. Each distinct set of label values is a separate series, so labels must have few values, and percentiles must be computed from aggregated buckets.',
    modules: [{ module: 'sre', subtopic: 'observability' }],
    objectives: [
      { id: 'metrics-types', level: 2, text: 'Choose a counter, a gauge or a histogram for a measurement, and the rate or quantile function that reads it, taking rates before aggregating.', relevance: 'essential' },
      { id: 'metrics-cardinality', level: 2, text: 'Choose labels with bounded values and bucket boundaries around the objective, and estimate how many series a metric creates.', relevance: 'essential' },
      { id: 'metrics-quantiles', level: 3, text: 'Compute a percentile across instances from histogram buckets, and explain why averaging per-instance percentiles is wrong.', relevance: 'expected' },
    ],
    prerequisites: ['application-logging'],
    related: ['distributed-tracing', 'slo-alerting', 'capacity-and-headroom'],
    resources: [
      { kind: 'primer', id: 'sre/observability' },
    ],
    assessments: [
      { kind: 'question', id: 'sre-observability-004', objective: 'metrics-types', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'sre-observability-005', objective: 'metrics-types', dimensions: ['recognition', 'troubleshooting'] },
      { kind: 'question', id: 'sre-observability-007', objective: 'metrics-types', dimensions: ['application', 'troubleshooting'] },
      { kind: 'question', id: 'sre-observability-012', objective: 'metrics-cardinality', dimensions: ['application', 'troubleshooting'] },
      { kind: 'question', id: 'sre-observability-013', objective: 'metrics-cardinality', dimensions: ['application'] },
      { kind: 'question', id: 'sre-observability-001', objective: 'metrics-quantiles', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'sre-observability-008', objective: 'metrics-quantiles', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'sre-observability-014', objective: 'metrics-quantiles', dimensions: ['application'] },
      { kind: 'question', id: 'sre-observability-016', objective: 'metrics-quantiles', dimensions: ['application', 'troubleshooting'] },
    ],
    readings: [
      { title: 'Prometheus documentation: Metric types', url: 'https://prometheus.io/docs/concepts/metric_types/', kind: 'official' },
      { title: 'Prometheus documentation: Histograms and summaries', url: 'https://prometheus.io/docs/practices/histograms/', kind: 'official' },
      { title: 'Prometheus documentation: Instrumentation', url: 'https://prometheus.io/docs/practices/instrumentation/', kind: 'official' },
      { title: 'Prometheus documentation: Metric and label naming', url: 'https://prometheus.io/docs/practices/naming/', kind: 'official' },
      { title: 'Prometheus documentation: Query functions', url: 'https://prometheus.io/docs/prometheus/latest/querying/functions/', kind: 'official' },
      { title: 'Grafana documentation: Dashboard best practices (RED, USE)', url: 'https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/best-practices/', kind: 'official' },
      { title: 'Brendan Gregg: The USE Method', url: 'https://www.brendangregg.com/usemethod.html', kind: 'article' },
    ],
    versions: [{ tech: 'Prometheus', range: '2.x and 3.x', note: 'Classic histograms; native histograms aggregate on the same principle.' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '5436ab08da44560b',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'distributed-tracing',
    title: 'Distributed tracing and telemetry pipelines',
    aliases: ['span', 'trace context', 'traceparent', 'OpenTelemetry', 'Collector', 'sampling', 'tail sampling', 'log correlation', 'auto-instrumentation'],
    domain: 'software-engineering',
    summary:
      'A trace is a tree of spans that follow one request across services, joined by a trace id propagated in request headers such as W3C traceparent. Telemetry usually flows through a collector that batches, filters and samples it before a backend stores it.',
    modules: [{ module: 'sre', subtopic: 'observability' }],
    objectives: [
      { id: 'tracing-propagation', level: 3, text: 'Explain how trace context crosses a service or thread boundary, and find why a trace breaks into separate pieces.', relevance: 'expected' },
      { id: 'tracing-pipeline', level: 3, text: 'Design a telemetry pipeline with batching, memory limits, sampling and removal of sensitive attributes, and say what each costs.', relevance: 'advanced' },
      { id: 'tracing-correlation', level: 2, text: 'Choose the signal (metric, trace, log or profile) that answers an operational question, and join logs to traces through trace and span ids.', relevance: 'expected' },
    ],
    prerequisites: ['metrics-instrumentation'],
    related: ['application-logging', 'performance-investigation'],
    resources: [
      { kind: 'primer', id: 'sre/observability' },
    ],
    assessments: [
      { kind: 'question', id: 'sre-observability-002', objective: 'tracing-propagation', dimensions: ['troubleshooting', 'transfer', 'communication'] },
      { kind: 'question', id: 'sre-observability-009', objective: 'tracing-propagation', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'sre-observability-017', objective: 'tracing-propagation', dimensions: ['recognition', 'troubleshooting'] },
      { kind: 'question', id: 'sre-observability-015', objective: 'tracing-pipeline', dimensions: ['application', 'troubleshooting'] },
      { kind: 'question', id: 'sre-observability-018', objective: 'tracing-pipeline', dimensions: ['application'] },
      { kind: 'question', id: 'sre-observability-020', objective: 'tracing-pipeline', dimensions: ['application', 'transfer', 'communication'] },
      { kind: 'design', id: 'design-observability-platform', objective: 'tracing-pipeline', dimensions: ['application', 'transfer'] },
      { kind: 'question', id: 'sre-observability-003', objective: 'tracing-correlation', dimensions: ['recognition', 'application'] },
    ],
    readings: [
      { title: 'W3C Recommendation: Trace Context', url: 'https://www.w3.org/TR/trace-context/', kind: 'spec' },
      { title: 'OpenTelemetry documentation: Context propagation', url: 'https://opentelemetry.io/docs/concepts/context-propagation/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Zero-code instrumentation', url: 'https://opentelemetry.io/docs/concepts/instrumentation/zero-code/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Collector configuration', url: 'https://opentelemetry.io/docs/collector/configuration/', kind: 'official' },
      { title: 'OpenTelemetry Collector: processors README (recommended order)', url: 'https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/README.md', kind: 'official' },
      { title: 'OpenTelemetry documentation: Sampling', url: 'https://opentelemetry.io/docs/concepts/sampling/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Handling sensitive data', url: 'https://opentelemetry.io/docs/security/handling-sensitive-data/', kind: 'official' },
      { title: 'OpenTelemetry documentation: Logs (trace context in log records)', url: 'https://opentelemetry.io/docs/concepts/signals/logs/', kind: 'official' },
    ],
    versions: [{ tech: 'OpenTelemetry Collector', range: 'as documented on 2026-12-14', note: 'The batch processor is deprecated since v0.167.0 in favour of exporter batching; the attributes processor README says it is superseded by the transform processor.' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'b017bb8bc1e07e21',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
  {
    id: 'slo-alerting',
    title: 'SLOs, error budgets and burn-rate alerting',
    aliases: ['SLI', 'SLO', 'error budget', 'burn rate', 'multi-window alert', 'symptom-based alerting', 'dashboard', 'alert fatigue'],
    domain: 'software-engineering',
    summary:
      'A service level objective sets a target for an indicator users feel, such as the share of fast, successful requests; the shortfall it allows is the error budget. Alerts page on how fast the budget burns, over two windows, rather than on causes such as CPU.',
    modules: [{ module: 'sre', subtopic: 'reliability-targets' }],
    objectives: [
      { id: 'slo-define', level: 2, text: 'Define an SLI and an SLO for a user journey, and compute the error budget it allows over a period.', relevance: 'essential' },
      { id: 'slo-burn-rate', level: 3, text: 'Design a multi-window burn-rate alert, and explain why it pages sooner on big problems and resolves sooner after a fix than a threshold on the error rate.', relevance: 'expected' },
      { id: 'slo-dashboards', level: 3, text: 'Build a dashboard around one diagnostic question, and read it to tell saturation of the service from a slow or failing dependency or a single bad instance.', relevance: 'expected' },
    ],
    prerequisites: ['metrics-instrumentation'],
    related: ['production-readiness', 'capacity-and-headroom', 'availability-redundancy'],
    resources: [
      { kind: 'primer', id: 'sre/reliability-targets' },
    ],
    assessments: [
      { kind: 'question', id: 'sre-targets-004', objective: 'slo-define', dimensions: ['recognition'] },
      { kind: 'question', id: 'sre-targets-006', objective: 'slo-define', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'sre-targets-008', objective: 'slo-define', dimensions: ['application', 'transfer', 'communication'] },
      { kind: 'question', id: 'sre-targets-003', objective: 'slo-burn-rate', dimensions: ['application', 'troubleshooting', 'communication'] },
      { kind: 'question', id: 'sre-targets-011', objective: 'slo-burn-rate', dimensions: ['application'] },
      { kind: 'question', id: 'sre-targets-012', objective: 'slo-burn-rate', dimensions: ['application', 'troubleshooting'] },
      { kind: 'question', id: 'sre-targets-013', objective: 'slo-burn-rate', dimensions: ['application', 'communication'] },
      { kind: 'design', id: 'design-observability-platform', objective: 'slo-burn-rate', dimensions: ['application', 'communication'] },
      { kind: 'question', id: 'sre-targets-014', objective: 'slo-dashboards', dimensions: ['recognition', 'troubleshooting'] },
      { kind: 'question', id: 'sre-observability-019', objective: 'slo-dashboards', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'sre-incidents-003', objective: 'slo-dashboards', dimensions: ['recognition', 'troubleshooting'] },
    ],
    readings: [
      { title: 'The Site Reliability Workbook, chapter 2: Implementing SLOs', url: 'https://sre.google/workbook/implementing-slos/', kind: 'book' },
      { title: 'The Site Reliability Workbook, chapter 5: Alerting on SLOs', url: 'https://sre.google/workbook/alerting-on-slos/', kind: 'book' },
      { title: 'Site Reliability Engineering, chapter 6: Monitoring Distributed Systems', url: 'https://sre.google/sre-book/monitoring-distributed-systems/', kind: 'book' },
      { title: 'Prometheus documentation: Recording rules (naming and aggregation)', url: 'https://prometheus.io/docs/practices/rules/', kind: 'official' },
      { title: 'Prometheus documentation: Alerting rules', url: 'https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/', kind: 'official' },
      { title: 'Grafana documentation: Dashboard best practices', url: 'https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/best-practices/', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'eb084bef42dc222e',
      limitations:
        "Part 7E. Second-model review, one round, against fetched Prometheus, OpenTelemetry (Collector READMEs, changelog), W3C Trace Context, Grafana and SRE book and workbook pages; arithmetic recomputed. The reviewer applied its findings; not re-reviewed. Lab behaviour not yet observed in a lab run. No human review.",
    },
  },
])
