import { code, defineQuestions } from '@/content/define'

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
        text: 'Propagate the request\'s deadline downstream so that each hop uses only the time that remains.',
        rationale:
          'Correct. Each hop stops once the deadline has passed. With a deadline at 2,000 ms the pricing query would be cancelled at that point instead of running to 2,880 ms, and `quote-service` would not start the risk call at 2,930 ms at all.',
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
        text: 'Add a circuit breaker in `quote-service` around its calls to `pricing-service`, so that it stops calling a slow dependency.',
        rationale:
          'The pricing call returns in 2.9 seconds, inside the 5-second timeout, so `quote-service` counts it as a success and the breaker has nothing to trip on. The risk call would still be made after the caller has left.',
      },
      {
        id: 'parallel',
        text: 'Call `pricing-service` and `risk-service` in parallel instead of one after the other, to cut the total latency.',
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
      'You own the API gateway of a payments company. Four checks run on every payment request, and each depends on a separate service:\n\n1. access-token validation through the identity provider\'s introspection endpoint,\n2. per-merchant rate limiting, backed by Redis,\n3. a fraud score from a machine-learning service,\n4. an idempotency-key lookup in a key-value store.\n\nFor each check, decide what the gateway should do when the dependency is unavailable or too slow: **fail open** (let the request continue without the check) or **fail closed** (reject it). Justify each decision and say what you would build around it.',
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
  {
    id: 'distsys-resilience-005',
    tags: ['retries', 'exponential-backoff', 'jitter', 'retryable-errors'],
    difficulty: 'foundational',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a retry helper with backoff',
    prompt:
      'Complete this helper so that it retries only transient failures, spreads the retries of many clients over time with delays that grow exponentially up to a cap, and reports the failure to the caller when the last attempt fails. The wrapped operations are idempotent.',
    template: {
      language: 'python',
      code: code`
        import random
        import time

        TRANSIENT = (ConnectionError, TimeoutError)


        def call_with_retry(op, max_attempts=5, base=0.1, cap=5.0):
            for attempt in range(max_attempts):
                try:
                    return op()
                except {{catch}}:
                    if attempt == max_attempts - 1:
                        {{last}}
                    time.sleep({{delay}})
      `,
    },
    blanks: [
      {
        id: 'catch',
        options: [
          {
            id: 'transient',
            text: '`TRANSIENT`',
            rationale: 'Correct. Only failures that may succeed on a second try are retried; everything else propagates at once.',
          },
          {
            id: 'exception',
            text: '`Exception`',
            rationale:
              'This also retries validation errors, authorisation failures and programming errors, which fail identically every time and only add load and latency.',
          },
          {
            id: 'base-exception',
            text: '`BaseException`',
            rationale:
              'This additionally swallows `KeyboardInterrupt` and `SystemExit`, so the process cannot be stopped cleanly while it is retrying.',
          },
        ],
        answer: 'transient',
      },
      {
        id: 'last',
        options: [
          {
            id: 'raise',
            text: '`raise`',
            rationale: 'Correct. A bare `raise` re-raises the current exception with its traceback, so the caller learns that the operation failed and why.',
          },
          {
            id: 'return-none',
            text: '`return None`',
            rationale: 'The caller cannot tell a failure from an operation that legitimately returns nothing, and the cause is lost.',
          },
          {
            id: 'continue',
            text: '`continue`',
            rationale: 'On the last attempt the loop then ends and the function falls through, returning `None`: the same silent failure.',
          },
        ],
        answer: 'raise',
      },
      {
        id: 'delay',
        options: [
          {
            id: 'full-jitter',
            text: '`random.uniform(0, min(cap, base * 2 ** attempt))`',
            rationale:
              'Correct. This is "full jitter": the upper bound grows exponentially and is capped, and the actual wait is random within it, so clients that failed together retry at different moments.',
          },
          {
            id: 'no-jitter',
            text: '`min(cap, base * 2 ** attempt)`',
            rationale: 'Exponential and capped, but deterministic. Clients that failed at the same moment retry at the same moments, in synchronized waves.',
          },
          {
            id: 'tiny-jitter',
            text: '`base * 2 ** attempt + random.uniform(0, 0.01)`',
            rationale:
              'Ten milliseconds of randomness barely separates the clients, and without a cap the delay keeps doubling, which matters once `max_attempts` is raised.',
          },
          {
            id: 'flat-random',
            text: '`random.uniform(0, cap)`',
            rationale:
              'Random, but not growing: the first retry may wait up to 5 seconds after a brief blip, and later retries back off no further while an outage persists.',
          },
        ],
        answer: 'full-jitter',
      },
    ],
    explanation:
      'A retry helper makes three decisions.\n\n**What to retry.** Retry failures that are likely to be transient: connection failures, timeouts, and in HTTP terms usually 502, 503 and 504, or 429 with `Retry-After`. Errors that will recur (a 400, a 403, a `ValueError` in your own code) should surface immediately. `ConnectionError` and `TimeoutError` are built-in exception classes in Python 3; `socket.timeout` is an alias of `TimeoutError` since Python 3.10.\n\n**How long to wait.** Exponential growth lets a short blip recover quickly while a longer outage gets progressively less traffic. The cap stops waits from growing absurdly. **Jitter** is what breaks correlation: without it, all clients that failed at the same moment retry at the same moments. With full jitter the wait is uniform between zero and the exponential bound. The attempts of many clients then spread across the window, which is what lets a recovering service come back.\n\n**What to do at the end.** Re-raise. Swallowing the error turns an outage into wrong results that nobody notices.\n\nOne precondition is stated in the prompt and must never be forgotten: retries are safe only for idempotent operations, or operations made idempotent with a key.',
    productionImplications:
      'Most production retry helpers come from a library (Tenacity in Python, Resilience4j or Spring Retry in Java); configure them with the same three decisions in mind. Bound the total time spent retrying by the caller\'s deadline, not only by an attempt count, and do not retry at several layers of the same call path, since attempts multiply. Count retries as a metric: a rising retry rate is often the first sign that a dependency is degrading.',
    misconceptions: [
      {
        claim: 'Exponential backoff alone prevents synchronized retry waves.',
        correction: 'Deterministic backoff keeps clients in step. Randomising the wait is what spreads them out.',
      },
      {
        claim: 'Retrying every exception is the safest choice.',
        correction: 'Permanent errors fail the same way on every attempt. Retrying them only delays the error and adds load.',
      },
    ],
    modelAnswer:
      'I catch only the transient errors, connection failures and timeouts, because retrying a validation error just repeats it. On the last attempt I re-raise so the caller sees the real failure. And the delay is full jitter: a random wait between zero and an exponentially growing bound, capped at five seconds. The exponential part reduces pressure while an outage lasts, the cap keeps waits reasonable, and the randomness keeps clients that failed together from retrying together. All of this assumes the operation is idempotent.',
    followUps: [
      {
        prompt: 'The server answers `429 Too Many Requests` with `Retry-After: 30`. How should the helper treat it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Treat it as retryable, but wait at least the time the server asks for',
          'If that wait exceeds the caller\'s remaining deadline, fail immediately instead of sleeping',
          'Add jitter on top so that all throttled clients do not return at the same second',
          'Count it separately from errors, since it signals overload rather than failure',
        ],
      },
      {
        prompt: 'Why is a per-client retry budget a useful addition to `max_attempts`?',
        difficulty: 'advanced',
        keyPoints: [
          'max_attempts bounds retries per call; a budget bounds retries as a share of all calls, for example 10%',
          'During a broad outage every call would otherwise retry up to max_attempts, multiplying load on the failing service',
          'With a budget most calls fail fast once the budget is spent, so extra load stays bounded',
          'Isolated transient failures still get retried while the budget is not exhausted',
        ],
      },
    ],
    prerequisites: ['Exceptions in Python', 'Idempotency'],
    versions: [{ tech: 'Python', range: '3.10+', note: '`socket.timeout` is an alias of the built-in `TimeoutError`.' }],
    references: [
      { title: 'AWS Architecture Blog: Exponential Backoff And Jitter', url: 'https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/', kind: 'article' },
      { title: 'AWS Builders\' Library: Timeouts, retries, and backoff with jitter', url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/', kind: 'article' },
      { title: 'Python documentation: Built-in Exceptions', url: 'https://docs.python.org/3/library/exceptions.html', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-resilience-006',
    tags: ['circuit-breaker', 'half-open', 'state-machine', 'failing-fast'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A circuit breaker that stops shedding load after its first cooldown',
    prompt:
      'This breaker opens after 5 consecutive failures, stays open for `openMillis` (30 seconds), then lets a single probe through. During a 20-minute outage of a dependency that fails fast with "connection refused", the breaker opens correctly. But from about 30 seconds into the outage onwards, the state gauge switches between `OPEN` and `HALF_OPEN` on almost every request, and the dependency receives a continuous stream of calls instead of one probe every 30 seconds.\n\nSelect the **one line** that causes this.',
    snippet: {
      language: 'java',
      code: code`
        public final class CircuitBreaker {
            enum State { CLOSED, OPEN, HALF_OPEN }

            private final int failureThreshold;
            private final long openMillis;
            private final LongSupplier clock;

            private State state = State.CLOSED;
            private int consecutiveFailures = 0;
            private long openedAt = 0;
            private boolean probeInFlight = false;

            public CircuitBreaker(int failureThreshold, long openMillis, LongSupplier clock) {
                this.failureThreshold = failureThreshold;
                this.openMillis = openMillis;
                this.clock = clock;
            }

            public synchronized boolean allowRequest() {
                if (state == State.OPEN && clock.getAsLong() - openedAt >= openMillis) {
                    state = State.HALF_OPEN;
                }
                if (state == State.HALF_OPEN) {
                    if (probeInFlight) return false;
                    probeInFlight = true;
                    return true;
                }
                return state == State.CLOSED;
            }

            public synchronized void onSuccess() {
                probeInFlight = false;
                consecutiveFailures = 0;
                if (state == State.HALF_OPEN) state = State.CLOSED;
            }

            public synchronized void onFailure() {
                probeInFlight = false;
                if (state == State.HALF_OPEN) {
                    state = State.OPEN;
                    return;
                }
                if (state == State.CLOSED && ++consecutiveFailures >= failureThreshold) {
                    open();
                }
            }

            private void open() {
                state = State.OPEN;
                openedAt = clock.getAsLong();
            }
        }
      `,
    },
    answer: [40],
    lineNotes: {
      '20': 'The cooldown check is right: it compares the time since the breaker opened with the open period. It misbehaves only because `openedAt` is stale.',
      '24': 'Correct. Only one probe at a time is admitted in half-open; concurrent requests are rejected while it is in flight.',
      '28': 'Correct: in the open state requests are rejected, and in the closed state they are admitted.',
      '34': 'Closing on a successful probe is right. A production breaker would also ignore late results from calls admitted before the last transition, but that does not cause this symptom.',
      '43': 'Counting only in the closed state is right; it stops late failures from calls admitted earlier from affecting an open breaker.',
    },
    explanation:
      'Follow the state machine through the outage.\n\n1. Five failures in the closed state call `open()`, which sets `OPEN` **and** records `openedAt`.\n2. Thirty seconds later `allowRequest()` sees that the open period has passed, switches to `HALF_OPEN` and admits one probe.\n3. The probe fails. Line 40 sets the state back to `OPEN` directly, **without recording a new `openedAt`**. The timestamp still refers to the original trip, 30 seconds ago.\n4. The next request finds `now - openedAt >= openMillis` already true, switches to `HALF_OPEN` at once and becomes another probe. It fails fast, line 40 reopens with the old timestamp again, and so on.\n\nSo after the first cooldown every request becomes a probe, one at a time, and the breaker stops doing its job: the failing dependency receives about as many calls as there are requests, callers pay for failed calls instead of being rejected instantly, and the gauge flips state on every call. A simulation with 100 requests per second over two minutes gives 9,001 calls to the dependency instead of 8 (5 to trip, then a probe every 30 seconds).\n\nThe fix is to reopen through the same path as the first trip: replace line 40 with `open();`, which restarts the open period. Many breakers also lengthen the open period after each failed probe (exponential backoff for probes).',
    productionImplications:
      'Breaker bugs hide because a breaker spends almost all its time closed, and its transitions are rarely tested with a clock under control. Inject the clock, as this class does, and test the full cycle: trip, cooldown, failed probe, second cooldown, successful probe. In production, export transitions as events and the time spent in each state; a breaker that changes state many times per second is broken or badly tuned. Prefer a well-tested library (Resilience4j in Java) over a hand-written one, and read how its half-open state counts permitted calls.',
    misconceptions: [
      {
        claim: 'Any breaker that has an open state protects the dependency during an outage.',
        correction: 'Only if the open period really elapses between probes. A breaker that reopens without restarting its timer admits a probe on nearly every request.',
      },
      {
        claim: 'Allowing one probe at a time is enough to protect a failing dependency.',
        correction: 'If probes follow each other with no pause, as here, a single probe slot still forwards a steady stream of calls.',
      },
    ],
    modelAnswer:
      'Line 40. When a half-open probe fails, the breaker goes back to open but does not record a new opened-at time, so the open period is measured from the original trip. The very next request sees that thirty seconds have long passed, switches to half-open and becomes another probe, which fails, and so on. Every request becomes a probe and the dependency gets a continuous stream. Reopening through open(), which resets the timestamp, fixes it, and I would add a test that drives the clock through a failed probe and a second cooldown.',
    followUps: [
      {
        prompt: 'How would you decide the open period, and why do some breakers increase it after each failed probe?',
        difficulty: 'advanced',
        keyPoints: [
          'Base it on how long the dependency typically takes to recover from the failures you see, such as a failover time',
          'Too short wastes probes and adds load during long outages; too long delays recovery after short ones',
          'Increasing the period after each failed probe (with a cap) adapts to long outages automatically',
          'Jitter on the period keeps many instances from probing at the same instant',
        ],
      },
      {
        prompt: 'Two hundred instances of the caller each have their own breaker. What does the dependency experience when they all reach half-open, and how do you soften it?',
        difficulty: 'expert',
        keyPoints: [
          'Each instance sends its own probe, so the dependency receives about 200 calls at once when the breakers tripped together',
          'If the probes succeed, 200 breakers close almost together and full traffic returns instantly to a just-recovered service',
          'Add jitter to the open period and ramp traffic gradually after closing (a limited number of calls in half-open, slow start)',
          'A shared view of dependency health, or load shedding on the dependency itself, protects against the synchronized return',
        ],
      },
    ],
    prerequisites: ['Circuit breaker pattern', 'State machines'],
    versions: [],
    references: [
      { title: 'Martin Fowler: CircuitBreaker', url: 'https://martinfowler.com/bliki/CircuitBreaker.html', kind: 'article' },
      { title: 'Resilience4j documentation: CircuitBreaker', url: 'https://resilience4j.readme.io/docs/circuitbreaker', kind: 'official' },
      { title: 'Release It!, second edition (Nygard)', kind: 'book', locator: 'Chapter 5, Stability Patterns: Circuit Breaker' },
    ],
    hints: ['What is the value of `openedAt` after a failed probe?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'distsys-resilience-007',
    tags: ['littles-law', 'thread-pools', 'timeouts', 'retries', 'cascading-failure'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Threads tied up by a dependency that stops answering',
    prompt:
      'A checkout service receives a steady **600 requests per second**. Each request makes one synchronous call to a tax service, which normally answers in 40 ms. The service uses one thread per request.\n\nThe tax service stops responding. Every call now waits for the **2-second** client timeout. After a timeout the client retries once, immediately, with the same timeout, and then fails the request. There is no circuit breaker and no bulkhead.\n\nAt steady state, how many request threads are blocked waiting on the tax service?',
    unit: 'threads',
    expected: 2400,
    fullWithinPct: 5,
    partialWithinFactor: 2,
    explanation:
      'Use **Little\'s law**: the average number of items in a system equals the arrival rate times the average time each item spends in it, `L = λ × W`.\n\n- Arrival rate λ: 600 requests per second.\n- Time each request spends blocked on the tax service: two attempts of 2 seconds each, so W = 4 seconds.\n- L = 600 × 4 = **2,400 threads**.\n\nCompare with normal operation: 600 × 0.04 s = **24 threads**. The same traffic needs a hundred times more threads once the dependency stops answering, because the time per request went from 40 ms to 4 s. The single retry doubled it.\n\nNo realistic thread pool has 2,400 threads to spare. A pool of, say, 200 threads fills in about a third of a second (200 / 600 per second), after which every request to the checkout service waits or is rejected, including requests that never touch the tax service. That is how a slow dependency becomes an outage of its caller.\n\nThe tax service, meanwhile, sees 1,200 call attempts per second (each request makes two), twice its normal load, just when it is failing.',
    productionImplications:
      'Little\'s law is the quickest way to size pools and to see what a timeout costs: concurrency equals throughput times latency, so when latency jumps to the timeout, required concurrency jumps with it. Defences follow directly: shorter timeouts on calls that can be degraded, a bulkhead (a separate small pool or concurrency limit per dependency) so one dependency can only take its share of threads, a circuit breaker so known-dead calls fail in microseconds, and no retries on a call path that is already saturated. Monitor in-flight requests per dependency; it rises before latency percentiles do.',
    misconceptions: [
      {
        claim: 'Thread-pool size depends on request rate, so the same traffic needs the same pool.',
        correction: 'It depends on rate times latency. The same 600 requests per second need 24 threads at 40 ms and 2,400 when each waits 4 seconds.',
      },
      {
        claim: 'A single immediate retry is a cheap safety net.',
        correction: 'When the dependency is down, it doubles the time each request holds a thread and doubles the calls sent to the failing service.',
      },
    ],
    modelAnswer:
      'About 2,400. By Little\'s law, concurrency is arrival rate times time in system. Each request now spends two timeouts of two seconds, four seconds, so 600 times 4 is 2,400 blocked threads, against 24 normally. No pool has that, so a 200-thread pool is exhausted in a third of a second and the whole checkout service stops, not only the tax path. The fixes come straight from the formula: cut W with a shorter timeout and a circuit breaker, cap the concurrency the dependency can take with a bulkhead, and drop the retry on this path.',
    followUps: [
      {
        prompt: 'You add a bulkhead limiting tax calls to 40 concurrent. What happens to checkout requests during the same outage?',
        difficulty: 'intermediate',
        keyPoints: [
          'At most 40 threads wait on the tax service; the rest of the pool keeps serving other work',
          'With 40 slots and 4 seconds each, only 10 requests per second get a slot; the other 590 are rejected by the bulkhead immediately',
          'Those rejections should map to a defined fallback (estimated tax, deferred calculation) or a fast error',
          'Normal traffic needs only about 24 concurrent slots, so 40 leaves headroom for latency spikes',
        ],
      },
      {
        prompt: 'How do you choose the timeout for the tax call in the first place?',
        difficulty: 'advanced',
        keyPoints: [
          'Start from the dependency\'s measured latency distribution, for example a little above its p99.9',
          'Fit it within the caller\'s own deadline, including any retries',
          'Consider what a timeout costs in threads (Little\'s law) against what a false timeout costs in failed requests',
          'Revisit it when the dependency\'s latency profile changes, and alert on timeout rates',
        ],
      },
    ],
    prerequisites: ['Thread pools', 'Timeouts and retries'],
    versions: [],
    references: [
      { title: 'A Proof for the Queuing Formula: L = λW (Little)', kind: 'paper', locator: 'Operations Research 9(3), 1961' },
      { title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures', url: 'https://sre.google/sre-book/addressing-cascading-failures/', kind: 'book' },
      { title: 'Release It!, second edition (Nygard)', kind: 'book', locator: 'Chapter 5, Stability Patterns: Timeouts; Bulkheads' },
    ],
    hints: ['How long does one request hold its thread now?', 'Little\'s law: concurrency equals arrival rate times time in system.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-resilience-008',
    tags: ['backpressure', 'load-shedding', 'bounded-queues', 'admission-control', 'overload'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Designing backpressure for an ingestion pipeline that falls over under load',
    prompt:
      'An ingestion service for device telemetry accepts batches over HTTP, puts them on an in-memory queue, and a pool of workers writes them to a PostgreSQL database. When the database slows down (for example during a vacuum of a large table), the queue grows, memory climbs, the service is killed for running out of memory, and every batch in the queue is lost. Devices then retry all at once when the service comes back.\n\nDesign the flow control for this pipeline end to end. Explain where pressure should be pushed back, what clients see, what is dropped or delayed and in which order, and how you know it is working.',
    rubric: [
      { id: 'bounded', text: 'Bounds every queue and buffer, and explains that an unbounded queue turns overload into memory exhaustion and unbounded latency', weight: 3, level: 'must' },
      { id: 'pushback', text: 'Propagates pressure to the edge: when the queue is full, the service rejects new batches quickly with 429 or 503 and `Retry-After`, instead of accepting them', weight: 3, level: 'must' },
      { id: 'client-behaviour', text: 'Specifies device behaviour: buffer locally, retry with exponential backoff and jitter, honour `Retry-After`, keep batches idempotent with an id', weight: 3, level: 'must' },
      { id: 'durability', text: 'Does not acknowledge data before it is durable: either write before acknowledging, or put a durable log (such as Kafka) between ingestion and the database', weight: 2, level: 'must' },
      { id: 'adaptive', text: 'Matches intake to real capacity: worker concurrency limited by database capacity, adaptive concurrency limits based on observed latency rather than fixed numbers', weight: 2, level: 'senior' },
      { id: 'priorities', text: 'Defines what is shed first: by criticality (alarms over routine metrics), by age (stale telemetry is worth less), and protects health checks', weight: 2, level: 'senior' },
      { id: 'observability', text: 'Monitors the right signals: queue age rather than only depth, rejection rate, end-to-end delay, database latency, and alerts on sustained shedding', weight: 2, level: 'senior' },
      { id: 'metastability', text: 'Addresses recovery: the retry surge after an outage, ramping intake back gradually, and avoiding a backlog that cannot be cleared', weight: 2, level: 'staff' },
      { id: 'degrade', text: 'Offers degradation choices with trade-offs: downsampling or aggregating at the edge, LIFO processing of fresh data under backlog, separate paths for bulk backfill', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Makes the in-memory queue larger or unbounded',
      'Acknowledges batches before they are durable and calls the data safe',
      'Adds autoscaling of the ingestion service as the whole answer, while the database is the bottleneck',
      'Has devices retry immediately or on a fixed interval',
      'Sheds load without telling clients, so they cannot react',
    ],
    explanation:
      '**The failure.** The pipeline accepts work faster than its slowest stage can finish it and stores the difference in an unbounded in-memory queue. Overload therefore becomes memory growth, then a crash that loses everything acknowledged but not yet written, then a synchronized retry storm. Each step makes the next one worse.\n\n**Principle: the slowest stage sets the pace, and the system must say so.**\n\n1. **Bound every buffer.** The queue has a fixed capacity sized for short hiccups (seconds, not minutes). When it is full, the service rejects instead of accepting.\n2. **Push back at the edge.** Rejection is fast and explicit: `503` or `429` with `Retry-After` (both statuses allow the header). A rejection costs far less than work that is accepted and then abandoned, and an accepted batch that is later dropped costs data. Rejection is cheap, not free, as the firmware follow-up shows.\n3. **Make clients cooperate.** Devices buffer locally within their own limits, retry with exponential backoff and jitter, honour `Retry-After`, and send batch ids so that a retried batch is deduplicated. This turns the device fleet into the large, distributed buffer that the service cannot be.\n4. **Do not acknowledge what is not durable.** Either acknowledge only after the database write, or put a durable log between ingestion and the database and acknowledge after the log write. The log absorbs database slowdowns for hours, but it must have its own capacity limit and lag monitoring, or it simply moves the unbounded queue to disk.\n5. **Pace the workers to the database.** Limit concurrent writes to what the database sustains; adaptive limits (increase while latency is healthy, cut when it rises) track capacity as it changes during a vacuum. More workers against a slow database only add contention.\n6. **Decide what to shed.** Classify traffic: alarms and state changes outrank routine samples; health checks are never shed. Under backlog, fresh telemetry is usually worth more than old, so processing newest first, or dropping data older than its usefulness, prevents a backlog that can never be cleared.\n7. **Recover deliberately.** After an outage, ramp admission up gradually and rely on client jitter, or the retry surge recreates the overload. This is the metastable pattern: the trigger (vacuum) is gone, but the retry load sustains the failure.\n\n**Observe.** Queue age (how old the oldest item is) says more than depth. Track rejection rate by class, end-to-end delay from device timestamp to database, database write latency, and alert on sustained shedding.',
    productionImplications:
      'Backpressure is a contract across teams: device firmware, the ingestion service and the database owners must agree on status codes, retry behaviour and priorities, and firmware is hard to change later, so get the client behaviour right first. Load-test the overload path explicitly by slowing the database, and verify that memory stays flat, rejections rise, no acknowledged data is lost, and the system returns to normal without intervention when the slowdown ends. Capacity planning should include the recovery surge, not just steady-state traffic.',
    misconceptions: [
      {
        claim: 'A bigger queue makes the system more resilient to load spikes.',
        correction:
          'A queue absorbs spikes shorter than its drain time. Under sustained overload it only adds latency and memory, and a large in-memory queue is a large amount of data lost on a crash.',
      },
      {
        claim: 'Rejecting requests is a failure; accepting everything is better service.',
        correction: 'A fast, explicit rejection lets the client keep the data and retry later. Accepting work that cannot be completed leads to timeouts, data loss and crashes.',
      },
      {
        claim: 'Autoscaling the service solves overload.',
        correction: 'Scaling the stage that is not the bottleneck increases pressure on the one that is. Here more ingestion instances would push the slow database harder.',
      },
    ],
    modelAnswer:
      'The root problem is that the pipeline accepts more than its slowest stage, the database, can absorb, and stores the difference in an unbounded in-memory queue, so overload becomes a crash with data loss and then a retry storm.\n\nI would make every buffer bounded, sized for seconds of hiccup. When it is full the service rejects new batches immediately with a 503 or 429 and Retry-After, so the device keeps the data. The devices buffer locally, retry with exponential backoff and jitter, honour Retry-After and send a batch id so a retry is deduplicated. That makes the fleet the big buffer instead of my heap.\n\nI only acknowledge data that is durable. If I need to ride out database slowdowns of minutes or hours, I put a durable log such as Kafka in front of the database and acknowledge after that write, with its own retention and lag alerts.\n\nThe workers are paced to the database with a concurrency limit, ideally adaptive based on write latency, because more workers against a slow database just add contention.\n\nUnder overload I shed in a defined order: routine samples before alarms, old data before fresh, and never the health checks. Under a long backlog I would process newest first, since stale telemetry is worth little.\n\nFor recovery I ramp admission back up gradually, because the retry surge can keep the system down after the vacuum ends. And I watch queue age rather than depth, rejection rate per class, end-to-end delay and database latency, and I test all this by deliberately slowing the database in a load test.',
    followUps: [
      {
        prompt: 'You put Kafka between ingestion and the database. During a six-hour database incident the consumer lag reaches 50 million batches. What do you do when the database is back?',
        difficulty: 'expert',
        keyPoints: [
          'Estimate drain time from spare capacity: consumption rate minus incoming rate; if it is small, the backlog takes many hours',
          'Raise write throughput temporarily: more consumers in the group (up to the partition count), larger batched inserts, deferred index maintenance where safe',
          'Prioritise fresh data: a separate consumer for new data while a lower-priority one backfills old data',
          'Decide with the data owners whether old routine telemetry can be aggregated or dropped',
          'Protect the database during catch-up with the same adaptive limits, or the backlog causes a second incident',
        ],
        modelAnswer:
          'First I work out whether the backlog can be cleared at all: the drain rate is what the consumers can write minus what keeps arriving, and if the database only has twenty percent headroom, fifty million batches take a long time. Then I split fresh from old. A consumer group handles new data from the current offset so dashboards and alarms are live again quickly, and a separate, throttled backfill consumer works through the backlog at lower priority. I would speed the backfill with larger batched inserts and more consumers, up to the partition count, staying within an adaptive limit on database latency so the catch-up does not cause the next incident. And I would ask the data owners whether six hours of routine samples need to be stored in full, or whether aggregating them would serve the purpose.',
      },
      {
        prompt: 'A firmware bug makes 10% of devices ignore `Retry-After` and retry every 100 ms. How does your design cope?',
        difficulty: 'expert',
        keyPoints: [
          'Rejections are cheap, but at this rate they can still consume the edge capacity meant for well-behaved devices',
          'Rate-limit per device identity at the edge, before parsing or authentication work where possible',
          'Escalate for misbehaving devices: longer Retry-After, temporary blocking, or a lower-priority pool',
          'Detect it with per-device and per-firmware-version metrics, and fix the firmware through a staged rollout',
        ],
        modelAnswer:
          'A cheap rejection is still not free, and a hundred-millisecond retry loop from a tenth of the fleet can eat the edge capacity that well-behaved devices need. So rate limiting has to be per device identity, as early in the request path as possible, ideally at the load balancer or gateway before the body is parsed. Devices that exceed it get progressively longer Retry-After values and eventually a temporary block, and I would serve them from a separate low-priority pool so they cannot crowd out others. I would spot this through metrics by device and firmware version, since the misbehaving version will stand out, and fix it with a staged firmware rollout. Meanwhile their data is delayed rather than lost, as long as their local buffers hold.',
      },
    ],
    prerequisites: ['Queues and thread pools', 'Retries with backoff', 'Load shedding'],
    versions: [],
    references: [
      {
        title: 'AWS Builders\' Library: Avoiding insurmountable queue backlogs',
        url: 'https://aws.amazon.com/builders-library/avoiding-insurmountable-queue-backlogs/',
        kind: 'article',
      },
      {
        title: 'AWS Builders\' Library: Using load shedding to avoid overload',
        url: 'https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/',
        kind: 'article',
      },
      { title: 'Site Reliability Engineering, chapter 21: Handling Overload', url: 'https://sre.google/sre-book/handling-overload/', kind: 'book', locator: 'Criticality; Client-Side Throttling' },
      { title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures', url: 'https://sre.google/sre-book/addressing-cascading-failures/', kind: 'book', locator: 'Queue Management; Load Shedding and Graceful Degradation; Retries' },
      {
        title: 'Metastable Failures in Distributed Systems (Bronson, Aghayev, Charapko, Zhu)',
        kind: 'paper',
        locator: 'Proceedings of HotOS 2021, Section 1 (definition) and Section 2.1 (Request Retries)',
      },
      { title: 'RFC 6585: Additional HTTP Status Codes', url: 'https://www.rfc-editor.org/rfc/rfc6585.html#section-4', kind: 'spec', locator: 'Section 4, 429 Too Many Requests' },
      { title: 'RFC 9110: HTTP Semantics', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#name-503-service-unavailable', kind: 'spec', locator: 'Section 15.6.4, 503 Service Unavailable' },
      { title: 'Netflix concurrency-limits', url: 'https://github.com/Netflix/concurrency-limits', kind: 'article', locator: 'Limit algorithms (Vegas, Gradient2)' },
    ],
    estimatedSeconds: 900,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['explanation', 'rubric', 'references', 'claims'], by: 'second-model', limitations: 'Status codes, Retry-After, backlog and LIFO advice, queue age and metastable retries were checked against RFCs, AWS Builders Library, SRE book and the HotOS paper. Design choices and priorities are judgement, read for balance.', fingerprint: '108ea8a30fb6606c' },
  },
  {
    id: 'distsys-resilience-009',
    tags: ['timeouts', 'connect-timeout', 'read-timeout', 'deadlines', 'connection-pool'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What each client timeout bounds, and why waiting forever is a defect',
    prompt:
      'A service calls a partner API through a pooled HTTP client. The client exposes a connect timeout, a read timeout, a pool-acquisition timeout and an overall request deadline.\n\nSelect **all** statements that are correct.',
    options: [
      {
        id: 'connect',
        text: 'A connect timeout limits only the time to establish the connection. It says nothing about how long the server may take to answer afterwards.',
        rationale:
          'Correct. It covers the phase before any request is sent. A server that accepts the connection and then never replies is outside its scope.',
      },
      {
        id: 'read-total',
        text: 'A read timeout of 5 seconds guarantees that every call finishes or fails within 5 seconds.',
        rationale:
          'Wrong. In many clients a read timeout limits the wait for the next piece of data, so a response that trickles in can take far longer in total. It is also applied per attempt, so retries add up. Only an overall deadline bounds the total.',
      },
      {
        id: 'acquire',
        text: "A pool-acquisition timeout limits how long a caller waits for a free connection from the client's own pool, before any network traffic for that call.",
        rationale:
          'Correct. When the pool is exhausted, callers queue for a connection. This timeout turns that queue into a fast error. HikariCP, for example, throws an exception when connectionTimeout passes without a connection becoming available.',
      },
      {
        id: 'accepts',
        text: 'A connect timeout also protects the caller from a server that accepts the connection and then never sends a response.',
        rationale:
          'Wrong. Once the TCP connection is established the connect timeout is finished. That stall is what a read timeout, or an overall deadline, has to catch.',
      },
      {
        id: 'deadline',
        text: 'An overall request deadline is the setting that bounds the total time of the call across all its phases, including waiting for a connection and any retries.',
        rationale:
          'Correct. Per-phase timeouts each bound one wait. The deadline expresses how long the caller is willing to spend in total, so per-attempt values can be derived from it.',
      },
      {
        id: 'unbounded',
        text: "A call with no timeout can wait indefinitely while holding a thread and a connection, so a slow dependency can exhaust the caller's own resources. That is a defect, not a neutral default.",
        rationale:
          'Correct. Each stuck call keeps its thread and connection. With enough of them the caller stops serving requests that never needed the slow dependency, and the failure spreads.',
      },
      {
        id: 'reliable',
        text: 'If the partner is reliable, leaving timeouts unset is acceptable, because a wait that long will be rare.',
        rationale:
          'Wrong. Reliability is a statistic, and the worst case is what the timeout is for. One bad afternoon with no bound is enough to tie up every worker thread.',
      },
    ],
    answer: ['connect', 'acquire', 'deadline', 'unbounded'],
    explanation:
      "A call to another service passes through phases, and each can hang for its own reason. Clients therefore expose one limit per phase.\n\n- **Connect timeout**: establishing the connection to an address that may be down or unreachable.\n- **Read timeout**: waiting for response data. Often an inactivity limit between reads rather than a limit on the whole response.\n- **Write timeout**: sending the request to a peer that is not reading.\n- **Pool-acquisition timeout**: waiting for a free connection from the client's own pool. This is a local wait, and it grows when downstream calls are slow.\n- **Overall deadline**: the total budget for the call.\n\nNo single per-phase value bounds the total, which is why a deadline exists. An unbounded wait is a defect because the resources it holds, a thread and a connection, are finite. Chapter 22 of the Google SRE book advises setting a deadline and warns that having none, or a very high one, keeps consuming server resources.",
    productionImplications:
      'Audit every outbound client for all four settings, because some clients default to infinite or very long values; check each library. Log which timeout fired: a connect timeout points at reachability, a read timeout at a slow server, an acquisition timeout at your own pool sizing. Alert on pool wait time, since it is the first sign that a dependency has slowed down.',
    misconceptions: [
      {
        claim: 'One timeout value on the HTTP client covers everything.',
        correction:
          'Connect, read, write and pool acquisition bound different waits and are often set separately. Only an overall deadline bounds the total.',
      },
      {
        claim: 'If the dependency is healthy, a missing timeout costs nothing.',
        correction:
          'The cost appears only when the dependency stops answering, and then it is large: threads and connections pile up until the caller is down too.',
      },
    ],
    modelAnswer:
      'I think of a call as phases: getting a connection from my own pool, connecting, sending, and waiting for the response. Each has its own timeout, and none of them bounds the total, so I also set an overall deadline. A connect timeout does not help if the server accepts and then stays silent, that is the read timeout or the deadline. Having no timeout is a defect, not a default, because every waiting call holds a thread and a connection. When the dependency slows down, those pile up and my service goes down with it.',
    followUps: [
      {
        prompt:
          'A dependency has a p99 of 300 ms and your caller has a 1 second budget. How would you choose the values?',
        difficulty: 'advanced',
        keyPoints: [
          'Start from the caller budget and derive per-attempt values from what remains',
          'Set the read timeout somewhat above the dependency p99 so normal slow calls pass but hangs fail',
          'Keep the connect and acquisition timeouts short, since they should almost never fire',
          'Account for retries inside the same deadline',
        ],
      },
    ],
    prerequisites: ['TCP connection establishment', 'Connection pools'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures (Deadlines and timeouts)',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
      {
        title: 'HikariCP README: connectionTimeout',
        url: 'https://github.com/brettwooldridge/HikariCP',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '88f58b2103a7fda6',
      limitations:
        'Checked against the HikariCP README and the SRE book chapter on cascading failures. Read and write timeout semantics vary by client and were not checked against a source. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'distsys-resilience-010',
    tags: ['retries', 'exponential-backoff', 'jitter', 'idempotency', 'transient-failure'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Choosing a sound retry policy for a client',
    prompt:
      '`checkout-service` calls `quotes.example.com` over HTTP. Occasionally a call fails with a connection timeout or a `503`. Sometimes it receives a `400` for a malformed request. It also creates orders with `POST /orders`, which has no idempotency key yet.\n\nWhich retry policy is sound?',
    options: [
      {
        id: 'sound',
        text: 'Retry connection timeouts and 503 up to 3 retries, with doubling, jittered delays. Do not retry 400. Retry `POST /orders` once it carries an idempotency key.',
        rationale:
          'Correct. Timeouts and 503 are likely transient. A 400 is permanent and will fail the same way every time. Doubling spreads the load over time, jitter keeps clients from retrying in step, the limit stops retries from running forever, and a retried POST is safe only when the server can recognise the duplicate.',
      },
      {
        id: 'all-errors',
        text: 'Retry every non-2xx response immediately, up to 10 attempts, so that even rare failures are absorbed without the user noticing.',
        rationale:
          'Wrong. A 400 or 404 is a permanent failure, and retrying it only repeats the same error. Immediate retries without any delay also add load at exactly the moment the server is struggling.',
      },
      {
        id: 'fixed-forever',
        text: 'Retry 503 with a fixed delay of 1 second until it succeeds, since the service will recover and the caller needs the answer.',
        rationale:
          'Wrong. With no retry limit, callers keep waiting and keep sending traffic during a long outage. A fixed delay also keeps all clients in step instead of backing off.',
      },
      {
        id: 'no-jitter',
        text: 'Retry transient failures with exponential backoff and no randomness, up to 3 attempts, so that delays are predictable and easy to test.',
        rationale:
          'Wrong. Clients that failed at the same moment compute the same delays and return together, producing synchronized bursts. Jitter exists to spread them out.',
      },
      {
        id: 'post-backoff',
        text: 'Retry `POST /orders` on timeout with exponential backoff and jitter, because backoff prevents it from overloading the service.',
        rationale:
          'Wrong. Backoff protects the server from load, not from duplicates. After a timeout the first request may have succeeded, so a retry without an idempotency key can create a second order.',
      },
    ],
    answer: 'sound',
    explanation:
      'A retry policy decides four things.\n\n1. **Which failures to retry.** Transient failures, such as a connection timeout or an overloaded server, may succeed on a later attempt. Permanent failures, such as a malformed request, will not, and retrying them wastes capacity.\n2. **How long to wait.** Exponential backoff increases the delay after each failure, giving the server time to recover.\n3. **Jitter.** A random component keeps clients that failed together from retrying together.\n4. **Limits.** A maximum number of attempts, within the overall deadline.\n\nA fifth condition is easy to forget: **the operation must be safe to repeat**. After a timeout the client cannot tell whether the request was lost or only the response was, so the operation may already have happened. Methods such as PUT and DELETE are defined as idempotent. POST is not, which is why a key that lets the server recognise a duplicate is needed. An idempotency key is common practice, not something RFC 9110 defines.',
    productionImplications:
      'Retries multiply load: three attempts at every one of several layers can turn one user request into dozens of calls to the bottom dependency. Put retries at one layer where possible, cap them with a budget, and record the attempt number in logs so that a storm is visible. Honour `Retry-After` when a server sends it.',
    misconceptions: [
      {
        claim: 'Exponential backoff alone is enough to retry safely.',
        correction:
          'Backoff protects the server from load. It does nothing about duplicates, which need idempotency, or about synchronization, which needs jitter.',
      },
      {
        claim: 'Any error is worth retrying a few times.',
        correction:
          'Permanent errors, such as a malformed request, fail every time. Retrying them delays the real error and adds load.',
      },
    ],
    modelAnswer:
      'First I decide which failures are transient, timeouts and 503 for example, and I do not retry permanent ones like a 400. Then exponential backoff with jitter, so that delays grow and clients do not retry in step, and a hard limit on attempts inside the overall deadline. And the operation has to be safe to repeat. After a timeout I cannot tell whether the order was created, so for the POST I would add an idempotency key before enabling retries at all.',
    followUps: [
      {
        prompt:
          'Three services in a chain each retry 3 times. What happens to the bottom service during an outage, and what do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'Attempts multiply across layers: up to 27 calls at the bottom for one top-level request',
          'Retry at one layer only, or use a retry budget per process',
          'Propagate the deadline so inner layers stop when the caller has given up',
        ],
      },
    ],
    prerequisites: ['HTTP status codes', 'Idempotent methods'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures (Retries)',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
      {
        title: 'RFC 9110: HTTP Semantics, Section 9.2.2 Idempotent Methods',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 9.2.2 (idempotent methods and automatic retry); Section 10.2.3 (Retry-After)',
      },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '71cf5233a469deac',
      limitations:
        'Checked against the SRE book chapter on cascading failures and RFC 9110 sections 9.2.2 and 10.2.3. Idempotency keys are common practice, not a cited standard. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'distsys-resilience-011',
    tags: ['thread-pool', 'thread-per-request', 'accept-queue', 'tomcat', 'rejection'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'A request that arrives when every worker is busy and the queue is full',
    prompt:
      'A thread-per-request application server has a bounded pool of 200 worker threads, all busy, and a bounded queue in front of it, also full.\n\nWhat happens to a new request that arrives?',
    options: [
      {
        id: 'refused',
        text: 'It gets neither a thread nor a queue slot. The connection is refused or left waiting until the client gives up, depending on the server and system.',
        rationale:
          'Correct. Both limits are fixed. For example, in Tomcat, once `maxConnections` is reached and the `acceptCount` queue is full, the documentation says the operating system may refuse additional connections or let them time out. The caller sees an error or a timeout.',
      },
      {
        id: 'new-thread',
        text: 'The pool starts a new thread for it, up to what the machine memory allows, so the request is served after a short delay.',
        rationale:
          'Wrong. The pool is bounded on purpose, because every thread costs memory and adds context switching. When the maximum is reached no more threads are created.',
      },
      {
        id: 'evict',
        text: 'It takes the place of the oldest queued request, which is dropped so that the newest request is served first by the next free worker.',
        rationale:
          'Wrong. A standard bounded queue does not evict its members to make room. Only a deliberately chosen policy for shedding load would drop queued work.',
      },
      {
        id: 'acceptor',
        text: 'The thread that accepts connections handles it directly on its own stack, so that no request is lost while the workers are busy.',
        rationale:
          'Wrong. This describes the generic model, not Tomcat: it is the behaviour of a caller-runs rejection policy of a Java thread pool, which has to be chosen explicitly and slows down accepting. It is not the default behaviour of a bounded pool with a bounded queue.',
      },
      {
        id: 'grow-queue',
        text: 'The queue grows past its bound, because a waiting request costs almost nothing and the workers will catch up later.',
        rationale:
          'Wrong. The bound is the purpose of the queue. An unbounded queue hides overload as rising latency and memory use until the server fails.',
      },
    ],
    answer: 'refused',
    explanation:
      'A thread-per-request server handles each request on one worker thread from a pool. The model has three parts.\n\n1. A **bounded pool** of workers, for example 200 threads.\n2. A **queue** in front of it, where requests wait for a free worker. Servers differ in where that wait happens. In Tomcat, the connector keeps accepting connections up to `maxConnections` (default 8192) even when all `maxThreads` (default 200) are busy, and they wait for a worker. Only after `maxConnections` is reached does the operating system queue, whose length is `acceptCount` (default 100), come into play.\n3. A **limit on both**, so that overload shows up as refusal or waiting for the caller instead of unlimited memory use in the server.\n\nWhen workers and the waiting capacity are all full, the server has nowhere to put the request. In Tomcat that means `maxConnections` reached and the `acceptCount` queue full; the Tomcat documentation says the operating system may then refuse further connections or let them time out. Which of refusal or timeout occurs depends on the server and the operating system. What does not happen is that the pool grows or that queued work is silently discarded.',
    productionImplications:
      'Saturation appears first as latency, because requests wait in the queue, and only later as errors. Alert on busy threads versus the maximum and on queue depth. If the cause is a slow dependency holding threads, a larger pool only moves the problem, so combine timeouts on outbound calls with load shedding.',
    misconceptions: [
      {
        claim: 'The pool will create more threads when it needs them.',
        correction:
          'A bounded pool stops at its maximum size. Requests beyond the workers and the queue are rejected or time out.',
      },
      {
        claim: 'A longer queue makes the server handle more load.',
        correction:
          'A queue only delays requests. Past a point the waiting requests time out at the caller, and the server does work nobody is waiting for.',
      },
    ],
    modelAnswer:
      'The server has a fixed number of worker threads and a bounded queue in front of them. When all workers are busy new requests wait in the queue, and when the queue is full too there is nowhere for the request to go. Depending on the server and the operating system the connection is refused or it just times out at the client. The pool does not grow and the queue does not stretch. That is deliberate, because it keeps overload visible instead of letting memory fill up.',
    followUps: [
      {
        prompt: 'Latency rises long before any request is refused. Why, and which two metrics show it first?',
        difficulty: 'intermediate',
        keyPoints: [
          'Requests wait in the queue for a free worker, which adds waiting time to every request (in Tomcat, connections beyond busy threads wait in the connector until maxConnections)',
          'Busy worker threads against the maximum shows saturation',
          'Queue depth or time spent waiting for a worker shows the delay directly',
        ],
      },
    ],
    prerequisites: ['Threads', 'Blocking I/O'],
    versions: [
      { tech: 'Apache Tomcat', range: '10.1', note: 'maxThreads defaults to 200; maxConnections defaults to 8192; acceptCount defaults to 100 and applies only once maxConnections is reached.' },
    ],
    references: [
      {
        title:
          'Apache Tomcat 10.1 Configuration Reference: The HTTP Connector (maxThreads, acceptCount, maxConnections)',
        url: 'https://tomcat.apache.org/tomcat-10.1-doc/config/http.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 60,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '43c4f53e81297ea3',
      limitations:
        'Checked against the Tomcat 10.1 HTTP connector documentation. The caller-runs distractor describes a generic thread pool. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
  {
    id: 'distsys-resilience-012',
    tags: ['partial-failure', 'timeouts', 'unknown-outcome', 'network-unreliability', 'idempotency'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'A transfer request that times out with no response',
    prompt:
      'A mobile backend calls a payments service with `POST /transfers` for 50.00. The client has a 3-second timeout, and after 3 seconds it gets no response and no error from the server.\n\nWhat can the caller conclude from this alone?',
    options: [
      {
        id: 'unknown',
        text: 'Nothing definite: the request may have been lost, still be running, or have finished with only its reply lost.',
        rationale:
          'Correct. A caller cannot tell a lost request, a slow server and a lost reply apart. That is why a timeout is not a failure report, and why a retry must be safe to repeat or the state must be checked first.',
      },
      {
        id: 'not-executed',
        text: 'The transfer was not executed, so the client can safely send it again without any other precaution.',
        rationale: 'The request may have been executed and only the response lost. Sending it again without an idempotency key could move the money twice.',
      },
      {
        id: 'server-crashed',
        text: 'The payments service has crashed, so the client should fail over to another instance at once.',
        rationale: 'A crash is one possible cause among several. A slow dependency, a congested network or a lost packet produces the same silence.',
      },
      {
        id: 'rolled-back',
        text: 'The server will notice the client has given up and roll the transfer back.',
        rationale: 'The server usually does not know that the client stopped waiting, and a committed transfer is not undone by a client timeout.',
      },
    ],
    answer: 'unknown',
    explanation:
      'Processes in a distributed system communicate only by messages over a network that can delay, drop, duplicate or reorder them, and any process can be slow or stopped. From one side, a missing reply is the same observation in all of these cases: the request was lost, the server is down, the server is slow, or the reply was lost. Parts of the system can fail while the rest keeps running (a partial failure), so the caller is left with an unknown outcome.\n\nThe design consequences are standard. Put a timeout on every call so that the caller does not wait forever. After a timeout, do not assume failure: make the operation idempotent (for example with an idempotency key) so that a retry is safe, or query the state of the operation before acting again.',
    productionImplications:
      'Duplicate charges, double shipments and lost orders in production usually trace back to treating a timeout as proof of failure. Payment and booking APIs therefore accept idempotency keys, and callers store the key before the first attempt so that every retry reuses it. Reconciliation jobs exist to find the operations whose outcome stayed unknown.',
    misconceptions: [
      {
        claim: 'If a call times out, the operation did not happen.',
        correction: 'The operation may have succeeded with the response lost. Only the server side knows, which is why you need idempotency or a status query.',
      },
      {
        claim: 'Timeouts tell you which component failed.',
        correction: 'A timeout says only that no answer arrived in time. The cause can be the network, the server, or the reply path.',
      },
    ],
    modelAnswer:
      'Nothing definite. The request may have been lost, may still be running, or may have finished with the response lost, and from the client these look the same. So I would not treat the timeout as a failed transfer. I would retry only with an idempotency key so a repeat cannot move the money twice, or look up the transfer status first.',
    followUps: [
      {
        prompt: 'What does the client need to store, and when, so a retry after a crash of the client itself is still safe?',
        difficulty: 'intermediate',
        keyPoints: [
          'Generate the idempotency key and persist it before sending the first request',
          'Reuse the same key for every retry of the same logical operation',
          'The server stores the key with the result for as long as retries can arrive',
        ],
      },
    ],
    prerequisites: ['Client and server', 'HTTP request and response'],
    versions: [],
    references: [
      { title: 'AWS Builders\' Library: Timeouts, retries, and backoff with jitter', url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 8, The Trouble with Distributed Systems: Unreliable Networks' },
      { title: 'Wikipedia: Fallacies of distributed computing', url: 'https://en.wikipedia.org/wiki/Fallacies_of_distributed_computing', kind: 'article' },
    ],
    hints: ['List every way the client could see exactly this silence.'],
    estimatedSeconds: 80,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'AWS Builders Library timeouts article fetched: a timeout does not mean side effects did not happen; APIs with side effects are not safe to retry without idempotency. The Wikipedia fallacies page and the Kleppmann chapter were not checked.',
      fingerprint: '188631efe44c7b9e',
    },
  },
  {
    id: 'distsys-resilience-013',
    tags: ['availability', 'serial-dependencies', 'downtime', 'slo', 'estimation'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Downtime of a checkout that needs three dependencies in a row',
    prompt:
      'Checkout calls `payments`, `inventory` and `tax` synchronously for every request. If any one call fails, checkout fails: there is no fallback and no retry. Each dependency is up **99.9%** of the time over a 30-day month (43,200 minutes), and their failures are independent. Assume that the checkout code itself never fails.\n\nHow many minutes in the 30 days is checkout unavailable, to the nearest minute?',
    unit: 'minutes',
    expected: 129.5,
    fullWithinPct: 2,
    partialWithinFactor: 2,
    explanation:
      'A request succeeds only if all three dependencies are up at the same time, so the availabilities multiply:\n\n`0.999 × 0.999 × 0.999 = 0.997003`\n\nThe downtime is the remainder: `43,200 × (1 − 0.997003) = 43,200 × 0.002997 ≈ 129.5 minutes`, that is about 2 hours 10 minutes per month. Each dependency alone would be down about 43.2 minutes, so three in series are down about three times as long, because for small failure rates the unavailabilities approximately add.\n\nThe lesson is that a chain of hard dependencies is less available than its weakest member. Redundancy works the other way: two independent replicas of a 99.9% service that can each serve every request give 1 − 0.001 × 0.001 = 99.9999%, provided failures are really independent (for example, in different failure domains).',
    productionImplications:
      'A 99.99% target for a service with ten synchronous hard dependencies at 99.9% is arithmetically out of reach: ten of them give about 99.0%. To meet the target you remove dependencies from the request path, make calls optional with fallbacks or caches, or add redundancy across independent failure domains. Correlated failures, such as a shared database or one region, make real availability lower than the independent calculation.',
    misconceptions: [
      {
        claim: 'A service that depends on three 99.9% services is also 99.9% available.',
        correction: 'It needs all three up at once, so it is about 99.7% available. Each hard dependency lowers the ceiling.',
      },
      {
        claim: 'Adding a replica of a service always multiplies its availability.',
        correction: 'Only if failures are independent and the replica can take over. A shared dependency or a shared failure domain removes the benefit.',
      },
    ],
    modelAnswer:
      'All three must be up for a request to succeed, so I multiply: 0.999 cubed is about 0.997, which is 99.7 percent. Of 43,200 minutes, 0.3 percent is about 129 minutes, over two hours, roughly three times the 43 minutes of one dependency. So hard dependencies in series lower availability, and to improve it I remove them from the request path or add independent redundancy.',
    followUps: [
      {
        prompt: 'Tax becomes optional: on failure checkout uses the last known rate. What is the new downtime?',
        difficulty: 'intermediate',
        keyPoints: [
          'Only payments and inventory remain hard dependencies: 0.999 squared is about 99.8%',
          'Downtime is about 86 minutes per month',
          'The fallback has its own cost, stale or wrong tax, that needs a decision',
        ],
      },
    ],
    prerequisites: ['Percentages and probability of independent events'],
    versions: [],
    references: [
      { title: 'Google SRE Book: Embracing Risk', url: 'https://sre.google/sre-book/embracing-risk/', kind: 'book', locator: 'Chapter 3' },
    ],
    hints: ['A request needs all three to be up at the same moment. What do you do with independent probabilities then?'],
    estimatedSeconds: 100,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      limitations: 'Arithmetic recomputed: 43200 x (1 - 0.999^3) = 129.47 minutes; ten dependencies give 0.99004. The series rule rests on independent probabilities; the cited SRE page does not discuss it, and independence is an assumption stated in the item.',
      fingerprint: 'aec50c370297b705',
    },
  },
  {
    id: 'distsys-resilience-014',
    tags: ['circuit-breaker', 'configuration', 'sliding-window', 'minimum-calls', 'low-traffic'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A circuit breaker that never opens at night',
    prompt:
      '`statement-service` calls a partner API through a Resilience4j circuit breaker configured as in the table. In the daytime it makes about 600 calls a minute to the partner; at night about 30.\n\nOne night the partner failed for 25 minutes. Every call returned `503` within 50 ms, and `503` is recorded as a failure. The breaker stayed `CLOSED` for the whole outage and every call went to the partner. A similar failure in the afternoon a week earlier opened the breaker about 30 seconds after it began.\n\nWhich change makes the breaker open during a night-time outage like this one?',
    exhibits: [
      {
        id: 'config',
        kind: 'table',
        title: 'Breaker configuration',
        columns: ['Setting', 'Value'],
        rows: [
          ['slidingWindowType', 'TIME_BASED'],
          ['slidingWindowSize', '60 (seconds)'],
          ['minimumNumberOfCalls', '100'],
          ['failureRateThreshold', '50 (%)'],
          ['waitDurationInOpenState', '60 s'],
        ],
      },
    ],
    options: [
      {
        id: 'minimum',
        text: 'Lower `minimumNumberOfCalls` to a value that night traffic reaches in one window, such as 10.',
        rationale:
          'Correct. The breaker calculates a failure rate only once the window holds at least `minimumNumberOfCalls` calls. A 60-second window at night holds about 30 calls, fewer than 100, so the rate is never calculated and the breaker cannot open, even with every call failing. With a minimum of 10 the rate is calculated at night too.',
      },
      {
        id: 'threshold',
        text: 'Lower `failureRateThreshold` from 50% to 20%, so that fewer failures are needed to open it, even at night.',
        rationale:
          'The failure rate during the outage was 100% of the new calls, far above either threshold. The threshold was never compared at all, because the window never held the minimum number of calls.',
      },
      {
        id: 'wait',
        text: 'Shorten `waitDurationInOpenState` from 60 s to 10 s, so that the breaker reacts sooner to a failing partner.',
        rationale:
          'This setting controls how long the breaker stays open before it lets probes through. It has no effect on a breaker that never opens.',
      },
      {
        id: 'slow',
        text: 'Set `slowCallDurationThreshold` to 2 s, so that slow calls also count against the partner as failures do.',
        rationale:
          'The calls failed in 50 ms, so none of them was slow. The slow-call rate is also calculated only once the minimum number of calls is reached, so it would not have helped either.',
      },
    ],
    answer: 'minimum',
    explanation:
      'A breaker judges a dependency by a rate, and a rate over very few calls is meaningless, so the breaker waits for `minimumNumberOfCalls` before it calculates one. With a time-based window that minimum must be reached **within one window**.\n\n- Daytime: 600 calls a minute fill a 60-second window with about 600 calls, above the minimum of 100. As failures replace successes in the window, the failure rate reaches 50% when half the window is failures, about 30 seconds into the outage, and the breaker opens.\n- Night: 30 calls a minute put about 30 calls in the window. That is below 100 at every moment, so the rate is never calculated, and the breaker stays closed whatever happens.\n\nThe settings were tuned for daytime traffic. Lowering the minimum to 10 lets the breaker judge the night traffic: in a night outage the window still holds the successes of the last minute, so the rate reaches 50% after about 30 seconds, as in the daytime. The cost is that a rate over about 30 calls is much noisier than one over 600: in the daytime about 300 failures in a minute are needed to reach 50%, at night only about 15, so a short burst of errors in a quiet minute is enough to open the breaker. A longer window, or a count-based window, are alternatives with their own trade-offs; no value suits every dependency and traffic pattern, so the settings are checked against the lowest traffic the service sees, not only the peak.',
    productionImplications:
      'Breaker settings are usually chosen once, under daytime load, and never checked at night, at weekends or after traffic moves elsewhere. Test the configuration against the lowest real traffic, export the breaker state and the number of calls in its window, and alert when a dependency fails while its breaker stays closed. For a dependency that is called rarely, a breaker may be the wrong tool: a short timeout and an error budget alert can be simpler.',
    misconceptions: [
      {
        claim: 'A breaker with a 50% failure threshold always opens when every call fails.',
        correction: 'Only once the window holds the minimum number of calls. Below it no rate is calculated, and the breaker stays closed.',
      },
      {
        claim: 'Breaker settings that work at peak traffic also work at low traffic.',
        correction: 'A time-based window holds fewer calls when traffic falls, so a minimum chosen for the peak may never be reached.',
      },
    ],
    modelAnswer:
      'The breaker only calculates a failure rate once its sixty-second window holds a hundred calls. At night there are about thirty calls a minute, so the window never holds a hundred and the rate is never calculated: the breaker cannot open however many calls fail. In the daytime there are six hundred calls in the window, so it worked then. I would lower the minimum to a number the night traffic reaches, say ten, and accept noisier decisions at low volume, or reconsider whether a breaker is the right tool for such a rarely called dependency.',
    followUps: [
      {
        prompt: 'With the minimum lowered to 10, what new risk appears at night, and how would you limit it?',
        difficulty: 'advanced',
        keyPoints: [
          'A rate over about 30 calls a minute is noisy: about 15 failures in the window (5 of 10 calls) reach 50% and open the breaker',
          'A longer window holds more calls at night but makes the breaker slower to react',
          'Count only failures that indicate the partner is unhealthy, not client errors',
          'Watch how often the breaker opens and check the openings against the partner\'s real availability',
        ],
      },
    ],
    prerequisites: ['Circuit breaker states', 'Failure rates over a sliding window'],
    versions: [],
    references: [
      {
        title: 'Resilience4j documentation: CircuitBreaker',
        url: 'https://resilience4j.readme.io/docs/circuitbreaker',
        kind: 'official',
        locator: 'Create and configure a CircuitBreaker: minimumNumberOfCalls, slidingWindowType',
      },
    ],
    hints: ['How many calls are in a 60-second window at night, and what does the breaker need before it calculates a rate?'],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-08',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'rubric', 'references', 'claims'],
      fingerprint: '8fb420816ba29120',
      limitations: 'Checked against the Resilience4j CircuitBreaker page (minimumNumberOfCalls, window types, wait and slow-call settings); window counts are arithmetic on stated traffic, not a run. No human expert review.',
    },
  },
])
