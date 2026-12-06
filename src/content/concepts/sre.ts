import { defineConcepts } from '@/content/define'

export default defineConcepts('sre', [
  {
    id: 'concept-sre-sli-slo-sla',
    subtopic: 'reliability-targets',
    front: 'What is the difference between an SLI, an SLO and an SLA?',
    back: 'An **SLI** is a measurement of service quality, usually good events divided by valid events. An **SLO** is the internal target for that measurement over a window, such as 99.9% over 30 days. An **SLA** is a contract with customers that attaches consequences to missing a level, and is set looser than the SLO so there is a margin.',
    tags: ['sli', 'slo', 'sla'],
  },
  {
    id: 'concept-sre-burn-rate',
    subtopic: 'reliability-targets',
    front: 'What does an error-budget burn rate of 1 mean, and why alert on burn rate?',
    back: 'Burn rate is the observed error rate divided by the rate the SLO allows. At 1 the budget lasts exactly the SLO window; at 14.4 a 30-day budget is gone in about 50 hours. Alerting on burn rate over several windows catches fast outages and slow leaks, and each threshold has a meaning in budget spent.',
    tags: ['burn-rate', 'error-budget', 'alerting'],
  },
  {
    id: 'concept-sre-red-vs-use',
    subtopic: 'observability',
    front: 'RED and USE: what does each measure, and what is each applied to?',
    back: '**RED** is for request-driven services: Rate, Errors, Duration. It describes what callers experience. **USE** is for resources such as CPU, disk, network or a pool: Utilisation, Saturation, Errors. It finds which resource is the constraint. Use RED to detect that users are affected, USE to locate why.',
    tags: ['red-method', 'use-method', 'metrics'],
  },
  {
    id: 'concept-sre-label-cardinality',
    subtopic: 'observability',
    front: 'Why must metric labels in Prometheus have a small, bounded set of values?',
    back: 'Every distinct combination of label values is a separate time series held in memory and indexed. A label such as user id, request id or raw URL path multiplies the series count without limit and can take the metrics system down. Keep such identifiers in logs and trace attributes; use bounded labels such as route template and status class.',
    tags: ['cardinality', 'prometheus', 'labels'],
  },
  {
    id: 'concept-sre-restore-testing',
    subtopic: 'incident-recovery',
    front: 'Why is a backup that has never been restored not yet a backup?',
    back: 'Only a restore proves that the data is complete, readable with the keys and tools you still have, and recoverable within the RTO. Failures are usually found at restore time: missing WAL segments, an expired key, an incompatible version, a restore that takes three times too long. Rehearse restores on a schedule and time them.',
    tags: ['backup-restore', 'rto', 'disaster-recovery'],
  },
  {
    id: 'concept-sre-blameless-postmortem',
    subtopic: 'incident-recovery',
    front: 'What makes a postmortem blameless, and why does that matter?',
    back: 'It assumes people acted reasonably on what they knew, and asks how the system let the failure happen and go undetected. If people are blamed, they stop reporting and the organisation stops learning. Blameless is not actionless: the output is a timeline, the contributing causes, and specific, owned action items.',
    tags: ['postmortem', 'incident-response', 'culture'],
  },
])
