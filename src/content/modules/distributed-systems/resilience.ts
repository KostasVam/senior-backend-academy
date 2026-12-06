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
  {
    id: 'distsys-resilience-002',
    tags: ['retries', 'retry-amplification', 'cascading-failure', 'retry-budget'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Counting the calls that one tap sends to a failing dependency',
    prompt:
      'A checkout request passes through four hops: the mobile client calls the API gateway, the gateway calls the order service, the order service calls the payment adapter, and the payment adapter calls a bank API.\n\nEvery caller retries on failure or timeout, up to a maximum number of **attempts in total** (the first try included):\n\n- mobile client: 3\n- API gateway: 2\n- order service: 3\n- payment adapter: 4\n\nThe bank API starts timing out on every call. No hop has a retry budget, a circuit breaker or a deadline.\n\nFor **one** tap on "Pay", how many requests reach the bank API in the worst case?',
    unit: 'requests',
    expected: 72,
    fullWithinPct: 0,
    explanation:
      'Retries at different layers **multiply**; they do not add.\n\nWork from the bottom up. One call from the order service to the payment adapter produces 4 calls to the bank. The order service makes 3 such calls for each request it receives: 3 × 4 = 12. The gateway calls the order service twice: 2 × 12 = 24. The client calls the gateway three times: 3 × 24 = **72**.\n\n`3 × 2 × 3 × 4 = 72`\n\nSo at the moment the bank is least able to cope, each user action sends it 72 times its normal load, and every intermediate service also carries amplified traffic: the payment adapter sees 18 requests and the order service 6.\n\nThe ways to bound this:\n\n- **Retry at one layer only**, normally the one nearest to the failure for transient faults, or the one nearest to the user, and have the other layers pass errors on.\n- **Retry budgets**: each client limits retries to a fraction of its request volume, for example 10%. During a full outage the extra load per layer is then about 1.1 times instead of 3 or 4 times.\n- **Propagate a deadline**, so that layers stop retrying once the original caller has given up.\n- **Signal "do not retry"** from an overloaded service, and open circuit breakers on established failure.',
    productionImplications:
      'This is how a partial slowdown of one dependency becomes an outage of everything in front of it: the amplified load also exhausts thread pools and connection pools at every layer. Retry settings are usually chosen per team and per client library, so nobody sees the product. Audit them along each critical call path and write the worst-case multiplier down. There is a second hazard specific to payments: a call that timed out may have succeeded, so 72 attempts without an idempotency key can mean more than one charge. Retries are safe only for operations that are idempotent or carry an idempotency key.',
    misconceptions: [
      {
        claim: 'Each layer adds a few retries, so the extra load is roughly the sum of the retry counts.',
        correction: 'Each attempt at one layer triggers the full retry sequence of the layer below. The attempts multiply: here 72, not 12.',
      },
      {
        claim: 'Exponential backoff with jitter prevents retry amplification.',
        correction: 'Backoff and jitter spread the attempts over time. They do not reduce their number; that takes budgets, fewer retrying layers and deadlines.',
      },
      {
        claim: 'A retry is harmless when the first call failed.',
        correction: 'A timeout does not show that the call failed. The operation may have been executed, so retrying a non-idempotent call can apply it twice.',
      },
    ],
    modelAnswer:
      'Seventy-two. Retries multiply down the chain: three attempts from the client, times two at the gateway, times three at the order service, times four at the adapter. So exactly when the bank is struggling, each user action costs it 72 calls, and the layers in between are amplified too. I would fix it by retrying at one layer only, adding retry budgets so that retries are capped at something like ten percent of traffic, propagating a deadline so nobody retries for a caller that has left, and putting a circuit breaker on the adapter. And since this is a payment, none of these retries is acceptable without an idempotency key, because a timed-out call may have gone through.',
    followUps: [
      {
        prompt: 'Each attempt at the payment adapter waits for a 2-second timeout. Ignoring backoff, how long can the order service wait for one of its calls to the adapter, and what does that imply for the order service\'s own timeout?',
        difficulty: 'intermediate',
        keyPoints: [
          'Four attempts of 2 seconds each are 8 seconds per adapter call',
          'If the order service\'s timeout for the adapter is shorter, it abandons calls whose retries are still running',
          'Timeouts must be consistent along the chain: a caller\'s timeout should cover the callee\'s attempts, or a propagated deadline should stop them',
          'Retries below a layer are only useful if the layer above is still waiting',
        ],
      },
      {
        prompt: 'Which precondition must hold before any layer may retry the call to the bank, and how is it met for a payment?',
        difficulty: 'advanced',
        keyPoints: [
          'The operation must be idempotent, or made so with an idempotency key',
          'A timeout is an unknown outcome: the bank may have executed the payment',
          'The key must be generated once per user intent, at the top of the chain, and passed through every retry at every layer',
          'The error must also be retryable: a decline or validation error is not',
        ],
      },
      {
        prompt: 'How does a retry budget differ from a maximum attempt count, and why does it behave better during an outage?',
        difficulty: 'advanced',
        keyPoints: [
          'An attempt count limits retries per request; a budget limits retries as a share of all requests from a client',
          'With isolated failures both allow a retry; during a broad outage the budget is exhausted quickly and most requests fail fast',
          'The extra load on the failing dependency is bounded by the budget ratio, for example 10%, whatever the per-request limit',
          'Budgets at every layer bound the product: 1.1 per layer instead of 3 or 4',
        ],
      },
    ],
    prerequisites: ['Timeouts and retries', 'Multi-tier request paths'],
    versions: [],
    references: [
      { title: 'Site Reliability Engineering, chapter 21: Handling Overload', url: 'https://sre.google/sre-book/handling-overload/', kind: 'book', locator: 'Deciding to Retry' },
      { title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures', url: 'https://sre.google/sre-book/addressing-cascading-failures/', kind: 'book', locator: 'Retries' },
      { title: 'AWS Builders\' Library: Timeouts, retries, and backoff with jitter', url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/', kind: 'article' },
    ],
    hints: ['Start at the bottom: how many bank calls does one request to the payment adapter cause?', 'Each attempt at a layer triggers the whole retry sequence of the layer below.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-resilience-003',
    tags: ['timeouts', 'deadline-propagation', 'distributed-tracing', 'wasted-work', 'cascading-failure'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A trace that keeps going after the gateway has answered',
    prompt:
      'Clients of a quoting API abandon a request after 2 seconds, so the gateway timeout is set to 2 seconds. During a slowdown of `pricing-db` the gateway returns 504 for most requests, yet CPU and database load in the downstream services stay high and recovery is slow.\n\nThe trace shows one typical request and the table shows the configured client timeouts.\n\nWhich change most directly removes the work done for requests that nobody is waiting for?',
    exhibits: [
      {
        id: 'trace',
        kind: 'trace',
        title: 'Trace of one request that ended in 504',
        spans: [
          { id: 'gw', service: 'api-gateway', op: 'GET /quotes/{id}', startMs: 0, durMs: 2000, error: true },
          { id: 'quote', parent: 'gw', service: 'quote-service', op: 'GET /quotes/{id}', startMs: 5, durMs: 3340 },
          { id: 'pricing', parent: 'quote', service: 'pricing-service', op: 'POST /price', startMs: 20, durMs: 2900 },
          { id: 'pricing-db', parent: 'pricing', service: 'pricing-db', op: 'SELECT rate_table', startMs: 30, durMs: 2850 },
          { id: 'risk', parent: 'quote', service: 'risk-service', op: 'POST /score', startMs: 2930, durMs: 400 },
          { id: 'risk-db', parent: 'risk', service: 'risk-db', op: 'SELECT risk_profile', startMs: 2940, durMs: 370 },
        ],
      },
      {
        id: 'timeouts',
        kind: 'table',
        title: 'Configured timeouts',
        columns: ['Caller', 'Callee', 'Timeout'],
        rows: [
          ['api-gateway', 'quote-service', '2 s'],
          ['quote-service', 'pricing-service', '5 s'],
          ['quote-service', 'risk-service', '5 s'],
          ['pricing-service', 'pricing-db', '10 s'],
        ],
      },
    ],
    options: [
      {
        id: 'deadline',
        text: 'Propagate the request\'s deadline downstream, so that each hop uses only the time that remains and stops once it has passed.',
        rationale:
          'Correct. With a deadline at 2,000 ms the pricing query would be cancelled at that point instead of running to 2,880 ms, and `quote-service` would not start the risk call at 2,930 ms at all.',
      },
      {
        id: 'raise-gateway',
        text: 'Raise the gateway timeout to 6 seconds, so that it is longer than every downstream timeout.',
        rationale:
          'Clients leave after 2 seconds whatever the gateway does. The gateway would now hold connections for requests whose callers have gone, and all the downstream work would still be done.',
      },
      {
        id: 'gateway-retry',
        text: 'Have the gateway retry once on timeout, as the second attempt often succeeds once caches are warm.',
        rationale: 'The first attempt keeps running downstream after the timeout. A retry starts a second copy of the same work against a database that is already slow.',
      },
      {
        id: 'breaker',
        text: 'Add a circuit breaker in `quote-service` around its calls to `pricing-service`.',
        rationale:
          'The pricing call returns in 2.9 seconds, inside the 5-second timeout, so `quote-service` counts it as a success and the breaker has nothing to trip on. The risk call would still be made after the caller has left.',
      },
      {
        id: 'parallel',
        text: 'Call `pricing-service` and `risk-service` in parallel instead of one after the other.',
        rationale:
          'That shortens the request to about 2.9 seconds, still beyond what the client waits. The pricing work after 2,000 ms is still wasted, and the risk work is now always done.',
      },
    ],
    answer: 'deadline',
    explanation:
      'Read the trace against the 2-second mark.\n\n- The gateway gives up at 2,000 ms and returns 504.\n- `pricing-service` and its query keep running until about 2,900 ms.\n- At 2,930 ms `quote-service` **starts** a call to `risk-service` for a request that was abandoned 930 ms earlier.\n- `quote-service` finishes at 3,345 ms and writes a response to a connection nobody reads.\n\nThe timeout table shows why: timeouts **grow** towards the bottom of the chain (2 s, 5 s, 10 s). Each service is patient on behalf of a caller that has already left. About 40% of the time spent on this request is spent after the answer was sent, and under overload that wasted capacity is what prevents recovery.\n\n**Deadline propagation** fixes the cause. The edge sets an absolute deadline (now + 2 s) and every hop forwards it. Each service uses the *remaining* time as the timeout of its outgoing calls, checks the deadline before starting a new stage, and cancels what is in flight when it expires, including the database query through a statement timeout or cancellation. gRPC carries a deadline with every call for this purpose; over plain HTTP it is a header that services agree on.\n\nIndependently of propagation, static timeouts should never increase down the chain: a callee that is allowed more time than its caller will wait can only produce waste.',
    productionImplications:
      'Wasted work is the mechanism that turns slowness into a cascading failure: the system is saturated by requests whose results will be discarded, so fresh requests time out as well. Look for it in traces as child spans that outlive or start after the root span, and in metrics as a gap between requests completed by a service and responses delivered by the edge. Propagation needs cancellation that reaches the expensive resource: a server that notices the client has gone but lets the SQL statement run has saved nothing. Reserve a small margin at each hop so that a service has time to return an error rather than being cut off mid-response.',
    misconceptions: [
      {
        claim: 'When the caller times out, the work it requested stops.',
        correction: 'A timeout only stops the caller waiting. Unless cancellation is propagated and honoured, every downstream service carries on to completion.',
      },
      {
        claim: 'Generous downstream timeouts are the safe choice.',
        correction: 'A timeout longer than the caller\'s patience allows work that can never be used, and it holds threads and connections for longer during an incident.',
      },
      {
        claim: 'A circuit breaker deals with slow dependencies.',
        correction: 'A breaker counts failures and timeouts. Calls that are slow but complete within the timeout are successes to it.',
      },
    ],
    modelAnswer:
      'The trace shows the gateway giving up at two seconds while the pricing query runs on to about 2.9 seconds, and then the quote service starts a risk call nearly a second after the client has gone. The timeout table explains it: timeouts get longer down the chain, so every service keeps working for a caller that left. I would propagate a deadline from the edge. Each hop passes it on, uses the remaining time as its own timeout, checks it before starting the next stage and cancels in-flight work, including the SQL statement. Then the pricing query is cut at two seconds and the risk call never starts. Raising the gateway timeout or retrying only adds to the load, and a breaker would not open because these calls count as successes.',
    followUps: [
      {
        prompt: 'How do you choose per-hop timeouts when there is no deadline propagation yet?',
        difficulty: 'advanced',
        keyPoints: [
          'Start from the time the end user or client will wait and work downwards',
          'Each callee\'s timeout, including its retries, must fit inside its caller\'s timeout',
          'Base the values on measured latency percentiles of the callee, not on round numbers',
          'Include connection-acquisition and queueing time, which are often not covered by the read timeout',
        ],
      },
      {
        prompt: 'What makes cancellation hard to honour end to end, and where does it usually stop?',
        difficulty: 'expert',
        keyPoints: [
          'Blocking I/O and thread-per-request code do not observe a cancellation signal unless they check it or the socket is closed',
          'Work queued in an executor or a message queue has lost the link to the original request unless the deadline travels with it',
          'Database statements need a statement timeout or an explicit cancel; closing the client connection may not stop the query at once',
          'Non-idempotent operations cannot always be abandoned midway; check the deadline before starting them, not during',
        ],
      },
    ],
    prerequisites: ['Timeouts', 'Reading distributed traces'],
    versions: [],
    references: [
      { title: 'gRPC documentation: Deadlines', url: 'https://grpc.io/docs/guides/deadlines/', kind: 'official' },
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
        locator: 'Latency and Deadlines',
      },
      { title: 'AWS Builders\' Library: Timeouts, retries, and backoff with jitter', url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/', kind: 'article' },
    ],
    hints: ['Which spans are still running, or have not yet started, when the root span ends?', 'Compare each timeout in the table with that of its caller.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-resilience-004',
    tags: ['fail-open', 'fail-closed', 'graceful-degradation', 'dependency-failure', 'risk-judgement'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'Fail open or fail closed: four checks in a payment gateway',
    prompt:
      'You own the API gateway of Kestrel Pay. Four checks run on every payment request, and each depends on a separate service:\n\n1. access-token validation through the identity provider\'s introspection endpoint,\n2. per-merchant rate limiting, backed by Redis,\n3. a fraud score from a machine-learning service,\n4. an idempotency-key lookup in a key-value store.\n\nFor each check, decide what the gateway should do when the dependency is unavailable or too slow: **fail open** (let the request continue without the check) or **fail closed** (reject it). Justify each decision and say what you would build around it.',
    rubric: [
      { id: 'criterion', text: 'States a decision rule: compare the cost of wrongly allowing with the cost of wrongly rejecting, considering what the check protects and whether the harm is reversible', weight: 3, level: 'must' },
      { id: 'auth', text: 'Fails closed on authentication, and reduces how often that happens (local verification of signed tokens, short-lived caching of validated tokens)', weight: 3, level: 'must' },
      { id: 'rate-limit', text: 'Fails open on rate limiting, with a bounded fallback such as a local in-process limit, because the limiter protects capacity', weight: 2, level: 'must' },
      { id: 'idempotency', text: 'Fails closed on the idempotency lookup with a retryable error, because continuing risks a duplicate payment', weight: 3, level: 'must' },
      { id: 'fraud', text: 'Treats fraud scoring as a degradation, not a binary: fallback rules, lower amount limits, step-up or deferred review, decided with the risk owner', weight: 2, level: 'senior' },
      { id: 'bounded-open', text: 'Makes fail-open bounded and visible: strict timeouts, a metric and alert for requests that skipped a check, a limit on duration or volume', weight: 2, level: 'senior' },
      { id: 'error-semantics', text: 'Distinguishes "check unavailable" (503 with Retry-After) from "check failed" (401, 403, 429) so that clients react correctly', weight: 1, level: 'senior' },
      { id: 'attack', text: 'Recognises fail-open as an attack surface: an adversary can try to make the dependency fail in order to bypass the check', weight: 2, level: 'staff' },
      { id: 'static-stability', text: 'Reduces the dependency itself: cached last-known-good data, redundancy, isolation of the check\'s capacity', weight: 2, level: 'staff' },
      { id: 'governance', text: 'Makes each choice an explicit, reviewed policy and tests it with fault injection, since the default behaviour of error handling code is usually accidental', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Applies one policy to all four checks',
      'Fails open on authentication to preserve availability',
      'Fails open on the idempotency lookup for a payment',
      'Fails open without any limit, metric or alert',
      'Treats the fraud decision as purely technical',
    ],
    explanation:
      'There is no general answer; there is a general **question**: *which mistake is worse, and can it be undone?* Failing closed turns a dependency outage into an outage of your own service. Failing open turns it into a period in which the protection is missing. The decision depends on what the check protects.\n\n**1. Token validation: fail closed.** Letting unauthenticated requests move money is not recoverable. The work goes into failing less often: verify signed tokens locally with cached keys instead of calling the identity provider for every request, and cache positive introspection results for a short time, accepting slightly slower revocation.\n\n**2. Rate limiting: fail open, with a floor.** The limiter protects capacity and fairness. Rejecting all traffic because the counter store is down causes the very outage that the limiter exists to prevent. But unlimited is not acceptable either: fall back to an approximate per-instance limit, and rely on load shedding in the services behind.\n\n**3. Fraud score: degrade.** Neither extreme is right. Failing closed stops all revenue; failing open invites fraud for exactly as long as an attacker can keep the service slow. Use a fallback: static rules, a lower amount ceiling without a score, step-up authentication, or accept-and-review for low-risk merchants. The thresholds belong to the risk owner.\n\n**4. Idempotency lookup: fail closed, retryably.** Without the lookup the gateway cannot tell a retry from a new payment, and the cost of guessing is a double charge. Return 503 with `Retry-After`; the client can retry safely because the key is still attached.\n\n**Around every decision:** a tight timeout on the check so that slowness is treated as unavailability, a circuit breaker, a counter and alert for requests that passed without a check, and distinct status codes for "could not check" and "check failed".',
    productionImplications:
      'In most code bases the behaviour is decided by accident: an exception handler that logs and continues is fail-open, and an unhandled exception is fail-closed. Find out which you have by injecting the failure. Record the intended policy for each dependency with the name of the person who accepted the risk, and review it when the dependency or the threat changes. Fail-open paths need a budget, because an open-ended one becomes the normal path during a long incident and is the first thing an attacker will look for. For fail-closed paths, invest in static stability: the fewer live calls a check needs, the less often the question arises.',
    misconceptions: [
      {
        claim: 'Security checks always fail closed and everything else fails open.',
        correction:
          'It depends on the harm, not on the category. A rate limiter guarding a login endpoint is a security control; an idempotency lookup is not, yet failing open on it charges customers twice.',
      },
      {
        claim: 'Failing open is the availability-friendly choice.',
        correction: 'It preserves availability only when what follows can absorb unchecked traffic. Failing open on a limiter in front of a fragile backend moves the outage downstream.',
      },
      {
        claim: 'Fail-open and fail-closed are the only two options.',
        correction: 'Most good answers are in between: cached decisions, a stricter fallback rule, reduced limits, or accepting the request and reviewing it later.',
      },
    ],
    modelAnswer:
      'I decide each one by asking which mistake is worse and whether it can be undone.\n\nToken validation fails closed. Unauthenticated payments are not recoverable. I make that rare by verifying signed tokens locally with cached keys, so the identity provider is not on the request path, and by caching introspection results briefly where I need them.\n\nRate limiting fails open, but to a floor. The limiter protects capacity, and rejecting everything because Redis is down would be causing the outage myself. I fall back to an approximate local limit per gateway instance and make sure the services behind can shed load.\n\nThe fraud score is a degradation, not a switch. Without a score I apply fallback rules: a lower amount ceiling, step-up authentication for risky patterns, accept and review for trusted merchants. Those thresholds are the risk team\'s decision, not mine.\n\nThe idempotency lookup fails closed with a 503 and Retry-After. If I cannot tell a retry from a new payment I must not guess, and the client can retry safely with the same key.\n\nAround all of them: tight timeouts so that slow counts as down, circuit breakers, a metric and alert on every request that skipped a check, and a limit on how long we run degraded. And I would test each path with fault injection, because what the code does on an exception is often not what anyone decided.',
    followUps: [
      {
        prompt: 'Redis for the rate limiter is down for 20 minutes and the gateway fails open. What stops a traffic spike from overloading the payment services behind it?',
        difficulty: 'advanced',
        keyPoints: [
          'A local fallback limiter in each gateway instance, sized as the global limit divided by the number of instances, approximate but bounded',
          'Concurrency limits and load shedding in the payment services themselves, which must not depend on the gateway for protection',
          'Circuit breakers and bulkheads so that one merchant\'s spike does not consume shared capacity',
          'An alert on the degraded mode so that it is time-limited and somebody is watching',
        ],
        modelAnswer:
          'Failing open must not mean unlimited. Each gateway instance switches to a local token bucket, sized roughly as the global limit divided by the instance count. It is less precise, since a merchant can get more than its share if traffic is uneven, but it is bounded. Behind that, the payment services protect themselves with concurrency limits and load shedding. They should never rely on the gateway being the only line of defence. Per-merchant bulkheads keep one tenant\'s spike from starving the rest. And the degraded mode raises an alert, because twenty minutes of approximate limiting is acceptable, while two days of it would be a decision nobody made.',
      },
      {
        prompt: 'The security team argues that an attacker could deliberately overload the fraud service to force the degraded path. How does your design respond?',
        difficulty: 'expert',
        keyPoints: [
          'The degraded path must be stricter than the normal one, not more permissive: lower ceilings, step-up, deferred settlement',
          'Cap the volume and value processed in degraded mode per merchant and overall, and fail closed beyond that budget',
          'Isolate the fraud service\'s capacity and rate-limit its callers so that it is hard to saturate from outside',
          'Alert on entry into degraded mode and on unusual traffic that precedes it; treat it as a potential attack',
          'Review transactions accepted in degraded mode afterwards, with the ability to hold or reverse settlement',
        ],
        modelAnswer:
          'They are right that fail-open is an attack surface, so the degraded path has to be unattractive. First, it is stricter than normal: without a score, the amount ceiling drops, risky patterns need step-up authentication and settlement is delayed, so there is less to gain. Second, it has a budget: a cap on the value and number of payments accepted without a score, per merchant and in total. When the budget is spent, we fail closed. Third, I make the trigger harder to pull: the fraud service has isolated capacity, its callers are rate limited, and one merchant\'s traffic cannot saturate it. Finally, entering degraded mode pages someone and is treated as a possible attack, and everything accepted in that window is scored afterwards while settlement can still be held.',
      },
    ],
    prerequisites: ['Timeouts and circuit breakers', 'Idempotency keys', 'Rate limiting'],
    versions: [],
    references: [
      {
        title: 'AWS Builders\' Library: Static stability using Availability Zones',
        url: 'https://aws.amazon.com/builders-library/static-stability-using-availability-zones/',
        kind: 'article',
      },
      {
        title: 'AWS Builders\' Library: Using load shedding to avoid overload',
        url: 'https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/',
        kind: 'article',
      },
      {
        title: 'The Protection of Information in Computer Systems (Saltzer, Schroeder)',
        kind: 'paper',
        locator: 'Proceedings of the IEEE 63(9), 1975, design principle: fail-safe defaults',
      },
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
