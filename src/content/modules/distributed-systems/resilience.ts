import { defineQuestions } from '@/content/define'

export default defineQuestions('distributed-systems', 'resilience', [
  {
    id: 'distsys-resilience-001',
    tags: ['circuit-breaker', 'bulkhead', 'load-shedding', 'jitter', 'timeouts'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching failure dynamics to the pattern that addresses them',
    prompt:
      'Each situation on the left is made worse by a specific dynamic. Match it with the resilience mechanism that **most directly** addresses that dynamic. One mechanism is not used.',
    left: [
      {
        id: 'sync-retries',
        text: 'After a 30-second outage of a dependency, all clients retry on the same schedule and the recovering service is hit by synchronized waves of requests.',
      },
      {
        id: 'shared-pool',
        text: 'One slow downstream API occupies every thread of the shared request pool, so endpoints that never call it also stop responding.',
      },
      {
        id: 'dead-dependency',
        text: 'A dependency has been failing for minutes. Every request still waits for the full timeout before failing, which holds resources and adds load to the dependency.',
      },
      {
        id: 'overload',
        text: 'Arrival rate exceeds what the service can process. The queue grows, latency exceeds client timeouts, and the service spends its capacity on requests nobody is waiting for.',
      },
    ],
    right: [
      { id: 'jitter', text: 'Exponential backoff with jitter' },
      { id: 'bulkhead', text: 'Bulkhead (isolated pool or concurrency limit per dependency)' },
      { id: 'breaker', text: 'Circuit breaker' },
      { id: 'shedding', text: 'Load shedding (reject early above a limit)' },
      { id: 'two-phase', text: 'Two-phase commit' },
    ],
    pairs: {
      'sync-retries': 'jitter',
      'shared-pool': 'bulkhead',
      'dead-dependency': 'breaker',
      overload: 'shedding',
    },
    explanation:
      '- **Synchronized retries** are a correlation problem. Backoff alone keeps the clients in step; adding randomness (jitter) spreads them out so the recovering service sees a smooth ramp.\n- **A shared pool drained by one dependency** is an isolation problem. A bulkhead gives each dependency its own bounded pool or semaphore, so its slowness can only consume its own share.\n- **Waiting on a dependency known to be failing** is solved by a circuit breaker: after a failure threshold it opens and calls fail immediately, then it lets a few trial calls through (half-open) to detect recovery.\n- **Sustained overload** needs load shedding. Rejecting excess work quickly keeps the admitted requests within their deadlines; an unbounded queue only converts overload into latency and then into timeouts.\n\nTwo-phase commit is an atomic commitment protocol and has nothing to do with overload or failure isolation.',
    productionImplications:
      'These mechanisms are complementary and are usually layered: a timeout on every call, a bounded retry with jitter around it, a circuit breaker around that, and a bulkhead per dependency. Each has a tuning trap. Breakers that open on too few calls flap; bulkheads sized without measuring concurrency reject healthy traffic; shedding without priorities drops health checks and makes orchestrators restart healthy pods. Expose the state of each as a metric, because a tripped breaker during an incident is a diagnostic signal.',
    misconceptions: [
      {
        claim: 'A circuit breaker protects the caller from a slow dependency.',
        correction:
          'A breaker reacts to failures and timeouts that have already been counted. Until it opens, callers still wait. Protection from slowness comes from timeouts and bulkheads; the breaker stops the waste once the failure is established.',
      },
      {
        claim: 'Exponential backoff alone prevents retry storms.',
        correction: 'Without jitter, clients that failed together retry together. Backoff spaces the waves out but does not flatten them.',
      },
    ],
    modelAnswer:
      'I match them by the dynamic. Synchronized retries are a correlation problem, so jitter on top of backoff. A shared pool drained by one slow dependency is an isolation problem, so a bulkhead with a separate bounded pool. Waiting the full timeout on something known to be down is what a circuit breaker removes, by failing fast and probing for recovery. And sustained overload needs load shedding, because queueing only turns overload into latency and timeouts. In practice I layer them: timeout, bounded retry with jitter, breaker and bulkhead per dependency, and I make each one observable.',
    followUps: [
      {
        prompt: 'Why can retries make an overload worse, and how do you bound that effect across several service layers?',
        difficulty: 'advanced',
        keyPoints: [
          'Each layer retrying multiplies load: three layers with three attempts each can produce 27 calls at the bottom',
          'Use retry budgets (a cap on the ratio of retries to requests) rather than a fixed count per call',
          'Retry at one layer only, usually the one closest to the user, and propagate deadlines',
          'Do not retry on overload signals such as 429 or 503 without honouring Retry-After',
        ],
      },
      {
        prompt: 'When load shedding, how do you decide which requests to reject?',
        difficulty: 'advanced',
        keyPoints: [
          'Prefer rejecting at admission rather than after partial work',
          'Use criticality classes so health checks and user-facing or money-moving calls outrank batch traffic',
          'Shed requests whose deadline has already passed first',
          'Adaptive limits based on observed latency generalise better than static thresholds',
        ],
      },
    ],
    prerequisites: ['Timeouts', 'Thread pools and queues'],
    versions: [],
    references: [
      { title: 'AWS Builders\' Library: Timeouts, retries, and backoff with jitter', url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/', kind: 'article' },
      { title: 'Site Reliability Engineering, chapter 21: Handling Overload', url: 'https://sre.google/sre-book/handling-overload/', kind: 'book' },
      { title: 'Resilience4j documentation: CircuitBreaker', url: 'https://resilience4j.readme.io/docs/circuitbreaker', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'verified', method: 'docs', on: '2026-12-06' },
  },
])
