import { defineLessons } from '../define'

/**
 * Circuit breakers and cascading failures, taught together because a breaker is one of the
 * tools that stops a cascade, and a cascade is the reason a breaker is needed.
 * Every practice step reuses an existing, mapped item. All services and numbers in the
 * explanations and worked examples are fictional.
 */
export default defineLessons([
  {
    id: 'resilience-circuit-breakers-and-cascading-failure',
    title: 'Circuit breakers and cascading failures',
    objectives: [
      { concept: 'circuit-breakers', objective: 'cb-states' },
      { concept: 'circuit-breakers', objective: 'cb-config' },
      { concept: 'circuit-breakers', objective: 'cb-composition' },
      { concept: 'circuit-breakers', objective: 'cb-scope' },
      { concept: 'cascading-failure', objective: 'cf-resources' },
      { concept: 'cascading-failure', objective: 'cf-amplification' },
      { concept: 'cascading-failure', objective: 'cf-load-control' },
      { concept: 'cascading-failure', objective: 'cf-recovery' },
    ],
    level: 3,
    prerequisites: ['timeouts', 'retries-backoff', 'server-thread-pool', 'latency-throughput'],
    minutes: 55,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['timeouts', 'retries-backoff', 'server-thread-pool', 'latency-throughput'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: failure dynamics and retry multiplication',
        items: [
          { kind: 'question', id: 'distsys-resilience-001' },
          { kind: 'question', id: 'distsys-resilience-002' },
        ],
      },
      {
        id: 'breaker-explained',
        type: 'explanation',
        title: 'What a circuit breaker does, and how to set it up',
        depths: {
          refresher: [
            '- A **circuit breaker** wraps calls to **one dependency** and records their outcomes.',
            '- **Closed**: calls go through and are counted. **Open**: calls are rejected at once, without contacting the dependency. **Half-open**: a few trial calls go through; success closes the breaker, failure opens it again.',
            '- It opens when the **failure rate** (and, in some libraries, the **slow-call rate**) in a sliding window reaches a threshold, once a **minimum number of calls** has been seen.',
            '- It only sees what the call reports. Without a **timeout**, a call that never returns is never counted, so the breaker stays closed while threads pile up.',
            '- There are **no universal thresholds**. Window size, thresholds and wait time depend on traffic volume and on how the dependency fails.',
            '- It is not a retry, a rate limiter, a bulkhead or a timeout: it stops calling something that is already known to be failing.',
          ].join('\n'),
          foundational: [
            'When a dependency stops answering, a caller that keeps calling it pays twice. Each call waits for its timeout, holding a thread or a connection, and each call adds load to a service that is already in trouble. A **circuit breaker** removes both costs once the failure is established.',
            '',
            'The breaker sits between the caller and **one dependency** and behaves like a small state machine:',
            '',
            '- **Closed.** Normal operation. Calls pass through and each outcome (success, failure, or slow) is recorded.',
            '- **Open.** The recorded outcomes crossed a threshold. Calls are rejected immediately with a specific error, so the caller can fail fast, use a fallback, or degrade. The dependency receives no traffic and gets room to recover.',
            '- **Half-open.** After a waiting period the breaker lets a **small number of trial calls** through. These are the recovery probes. If they succeed, the breaker closes. If they fail, it opens again and waits again.',
            '',
            'What counts as "failed" is a decision, not a fact. Timeouts, connection errors and server errors (5xx) usually count. A `404` for an unknown product, or a `400` for a bad request, describes the caller’s input, not the dependency’s health, and counting it can open the breaker on a healthy service.',
            '',
            'The breaker decides on **rates over a window**, not on a single failure, because one failed call proves little. It needs a **minimum number of calls** before it judges, or two failed calls out of two would read as a 100% failure rate.',
            '',
            'Two pitfalls follow from the design:',
            '',
            '- **A breaker needs timeouts.** A call that hangs forever is never recorded as a failure, so the breaker stays closed while threads pile up. A timeout turns "slow" into "failed", which the breaker can count.',
            '- **A breaker is not a retry.** A retry repeats one call that may have failed transiently. A breaker stops all calls to a dependency that is failing persistently. They are used together, and each changes what the other sees.',
            '',
            'There are no universal numbers. A window of 100 calls fills in a second at 100 calls per second and in about 100 seconds at 1 call per second. Choose values from the traffic of the call site and from how the dependency actually fails.',
          ].join('\n'),
          mechanism: [
            'The moving parts, in the vocabulary of Resilience4j (its CircuitBreaker documentation lists these defaults; other libraries use different names and defaults):',
            '',
            '1. **Sliding window.** `COUNT_BASED` keeps the last *N* calls; `TIME_BASED` keeps the calls of the last *N* seconds. Default window size: 100. Count-based windows suit steady traffic. At low or uneven traffic a count-based window can hold calls from many minutes ago, and a time-based one can hold very few calls, which is why the minimum matters.',
            '2. **Minimum number of calls** (default 100) before any rate is evaluated. A window larger than the traffic it sees, or a minimum equal to the window, delays opening; a very small minimum makes the breaker flap on noise.',
            '3. **Failure-rate threshold** (default 50%): the breaker opens when the share of failed calls is **at or above** it. A separate **slow-call rate threshold** (default 100%, which effectively disables it) and **slow-call duration threshold** (default 60 s) let it open on calls that succeed but take too long. Slow calls are a separate signal, not failures.',
            '4. **Open state.** Calls fail at once with `CallNotPermittedException`. After the **wait duration** (default 60 s) the breaker moves to half-open. By default that transition happens when the next call arrives, not on a timer; a setting makes a background thread do it.',
            '5. **Half-open state.** A configured number of calls (default 10) is permitted; further calls are rejected until the permitted ones complete. Then the same thresholds are applied to those probes: if the failure or slow-call rate is at or above its threshold the breaker opens again, otherwise it closes.',
            '',
            '**Order of decoration.** A call can be wrapped by a timeout, a retry, a breaker and a bulkhead, and the nesting changes what each sees:',
            '',
            '- A **timeout inside** the breaker converts a hung call into a failure the breaker can count. A timeout outside it abandons the call without telling the breaker, which records an outcome only when the call itself ends, if it ever does.',
            '- A **breaker inside the retry** records every attempt, so three attempts per request fill the window three times faster than request counts suggest. A **breaker outside the retry** records one outcome per logical request, after retries are used up.',
            '- Once the breaker is open, a retry outside it will keep retrying a rejection that costs nothing and cannot succeed. Configure the retry so that the "call not permitted" error is not retried.',
            '- A **bulkhead** limits how many calls are in flight at once. It protects the caller’s threads from slowness that the breaker has not yet counted.',
            '',
            'Check the actual nesting and defaults of the library and version you use; this is configuration, not a law.',
          ].join('\n'),
          production: [
            '- **One breaker per dependency, and often per operation.** A breaker shared by two dependencies mixes their outcomes: a failing dependency and a healthy one can together keep the failure rate at the threshold and shut out the healthy one.',
            '- **Do not count client errors.** `4xx` responses describe the request. Count timeouts, connection failures and `5xx`, and decide about `429` and `503` explicitly (they signal overload, so they often should count).',
            '- **Size the window from traffic.** Work out how long the window takes to fill at the call site’s normal and quiet rates. A window of 100 at 2 calls per second takes 50 seconds to fill; at night it may never reach the minimum, so the breaker never opens.',
            '- **Account for retries in the count.** With three attempts per request and the breaker inside the retry, a window of 20 represents about seven requests.',
            '- **A breaker needs a timeout and usually a bulkhead.** Until it opens, callers still wait. The timeout bounds each wait and the bulkhead bounds how many callers can be waiting.',
            '- **Decide the open behaviour.** A fast error, a cached or default value, or a degraded response are product decisions. Rejecting a payment is not the same as skipping a recommendation widget.',
            '- **Operate it.** Expose the state as a metric, log every transition and alert when a breaker opens. An open breaker during an incident is a diagnostic signal, and operators should be able to read it, and in some systems force it open or closed.',
            '- **The trade-off.** A breaker that opens too late protects nothing; one that opens too easily turns a blip into an outage of a feature. It also makes recovery slower to notice: the dependency may be healthy while the breaker waits out its open period.',
            '- **Beyond request-response.** A consumer of a queue can use the same idea: when its downstream is failing, stop taking messages and leave them in the queue until a probe succeeds.',
          ].join('\n'),
        },
        simplifications: [
          'Only the defaults of Resilience4j’s CircuitBreaker documentation are quoted. Other libraries and older versions have different names, defaults and half-open rules.',
          'Backoff delays between retry attempts are ignored when counting calls.',
          'Bulkheads, rate limiters and fallbacks are described only by their effect on the breaker, not in detail.',
        ],
      },
      {
        id: 'breaker-states-diagram',
        type: 'diagram',
        title: 'The three states and what moves a breaker between them',
        purpose:
          'Notice that each state has exactly one question that decides the next move: closed asks whether the failure rate in the window has reached the threshold, open asks whether the wait is over, and half-open asks whether the few probes succeeded. Only closed and half-open ever contact the dependency, and half-open does so with a handful of calls.',
        exhibit: {
          id: 'breaker-state-table',
          kind: 'table',
          title: 'Circuit breaker states (count-based window, Resilience4j vocabulary)',
          columns: ['State', 'What happens to a call', 'What is recorded', 'Moves on when'],
          rows: [
            [
              'Closed',
              'Goes to the dependency',
              'Each outcome enters the sliding window',
              'Failure rate (or slow-call rate) is at or above its threshold, and at least the minimum number of calls is in the window: go to Open',
            ],
            [
              'Open',
              'Rejected at once, dependency not contacted',
              'Nothing about the dependency',
              'The wait duration has passed and a call arrives: go to Half-open',
            ],
            [
              'Half-open',
              'A configured number of probes go through; others are rejected',
              'Outcomes of the probes only',
              'Probes below the thresholds: go to Closed. Probes at or above a threshold: go back to Open',
            ],
          ],
          caption:
            'The thresholds and counts are settings, not constants. Resilience4j’s documented defaults are a 100-call window, 50% failure rate, 60 s open wait and 10 probes.',
        },
        alt: 'A table with three rows for the three states of a circuit breaker. Closed: calls go to the dependency and each outcome is recorded in a sliding window; when the failure rate or slow-call rate reaches its threshold with at least the minimum number of calls, it moves to open. Open: calls are rejected at once and the dependency is not contacted; after the wait duration, when a call arrives, it moves to half-open. Half-open: a limited number of probe calls go through and the rest are rejected; if the probes are below the thresholds the breaker closes, otherwise it opens again.',
      },
      {
        id: 'worked-breaker-trace',
        type: 'worked-example',
        title: 'Worked example: when a breaker opens, and what it saves',
        problem:
          'A `checkout` service calls a fictional `rate-service` for every request, at 50 requests per second. The call has a 2-second timeout, and the caller retries up to 3 attempts in total with no delay. A breaker sits inside the retry, so every attempt is recorded. The breaker has a count-based window of 20 calls, a minimum of 10 calls, a failure-rate threshold of 50%, a 30-second open wait and 3 half-open probes. The window is full of successful calls when `rate-service` starts to fail every call. Find when the breaker opens and how many calls it keeps away from the dependency.',
        assumptions: [
          'Outcomes are counted in the order the attempts are made, as if one request ran at a time. In reality about 100 requests (50 per second for 2 seconds) are in flight during the first timeout, so the 10th failure is recorded later and more calls reach the dependency before the breaker opens. The counts below are the idealised case.',
          'Failures are timeouts, which count as failures, and every attempt fails until the dependency recovers.',
          'The breaker opens when the failure rate is at or above the threshold.',
          'After the breaker opens, the retry does not retry the "call not permitted" rejection.',
          'The window starts with 20 successful calls, so the minimum of 10 calls is already met.',
        ],
        steps: [
          {
            text: 'Each failed attempt replaces the oldest recorded success. After *n* failed attempts the window holds *n* failures out of 20, a failure rate of *n* / 20. The breaker opens at the first *n* where *n* / 20 ≥ 50%, so *n* = 10.',
            why: 'The breaker judges a rate over the window, not a single call, so the trigger point is a count of failures that depends on the window size and the threshold.',
            state: 'failures needed: 10 of 20',
          },
          {
            text: 'Count attempts per request. Request 1 makes 3 failed attempts (3 / 20 = 15%), request 2 brings it to 6 (30%), request 3 to 9 (45%). The first attempt of request 4 is the 10th failure: 10 / 20 = 50%, so the breaker opens.',
            why: 'The breaker is inside the retry, so it counts attempts, not requests. A window of 20 corresponds to about 7 requests (20 / 3 ≈ 6.7), which is why the breaker reacts after only 3 requests and a bit.',
            state: 'after request 3: 9 failures (45%) · first attempt of request 4: 10 failures (50%) → OPEN',
          },
          {
            text: 'Request 4’s second and third attempts, and every call for the next 30 seconds, are rejected immediately. At 50 requests per second, 30 s × 50 = 1,500 requests are rejected without contacting `rate-service`.',
            why: 'This is what the breaker buys: the dependency receives no traffic, and the caller learns of the failure in microseconds instead of after a timeout.',
            state: 'open for 30 s · 1,500 requests rejected, 0 calls to rate-service',
          },
          {
            text: 'Work out what the same 30 seconds would cost without the breaker. Each request would wait 3 attempts × 2 s = 6 s for the timeouts. By Little’s law the number of threads blocked is arrival rate × time in system = 50 × 6 = 300.',
            why: 'The comparison shows the second benefit: threads. 300 blocked threads is more than a typical request pool has, so without the breaker the failure would spread to the caller’s other endpoints.',
            state: 'without breaker: 300 threads blocked · with breaker: about 0',
            learnerCompletes: true,
          },
          {
            text: 'After 30 seconds the next call arrives and the breaker becomes half-open. Three probes go through and the other calls are still rejected. The dependency is still down, so all 3 probes fail: 3 / 3 = 100% ≥ 50%, and the breaker opens again for another 30 seconds.',
            why: 'Half-open limits the cost of asking "is it back?" to a few calls. If it admitted all traffic, a dependency that is still down would be hit by the full load again at every check.',
            state: 'half-open: 3 probes, 3 failures → OPEN again · cost of one check: 3 calls',
          },
          {
            text: 'When `rate-service` recovers, the next set of 3 probes succeeds: 0 / 3 = 0% < 50%, and the breaker closes. Traffic flows again.',
            why: 'Recovery is detected by real calls, not by a timer alone, so the breaker closes only on evidence.',
            state: 'half-open: 3 probes, 0 failures → CLOSED',
          },
        ],
        result:
          'The breaker opens at the 10th failed attempt, during request 4. For 30 seconds it prevents 1,500 requests from contacting the dependency and avoids about 300 blocked threads, and each recovery check costs 3 calls instead of the full traffic. The numbers (window, minimum, threshold, wait) are only an example: other traffic and other dependencies need other values.',
        incorrectApproach: {
          approach:
            'Use a single breaker for two dependencies, `rate-service` and a healthy `stock-service`, with the same settings, and with traffic split evenly between them.',
          whyItFails:
            'If `rate-service` fails every call and `stock-service` none, the window settles at 10 failures and 10 successes: 10 / 20 = 50%, which is at the threshold, so the breaker opens and rejects the healthy `stock-service` as well. One breaker per dependency keeps a failure from spreading to calls that would have succeeded.',
        },
      },
      {
        id: 'guided-breaker-states',
        type: 'guided',
        title: 'Guided practice: a breaker that never rests',
        item: { kind: 'question', id: 'distsys-resilience-006' },
        support:
          'Trace the state variable through one cooldown. Ask what happens to the flag that limits the half-open state to a single probe at each place where the state changes, and compare with the three-state table above. Hints are available if you are stuck.',
      },
      {
        id: 'cascade-explained',
        type: 'explanation',
        title: 'How one slow dependency takes down its callers',
        depths: {
          refresher: [
            '- A **cascading failure** grows by **positive feedback**: a failure raises the load or resource use of other components, which makes them fail, which feeds back.',
            '- Resources run out first: **threads**, **connections**, **memory**. By **Little’s law**, concurrency = arrival rate × time in system. When a dependency goes from 20 ms to 2 s, the concurrency needed is multiplied by 100 at the same traffic.',
            '- Queues in front of exhausted resources add **latency** and memory and do not add capacity.',
            '- **Retries multiply across tiers**: three tiers with three attempts each can send up to 27 calls for one user request.',
            '- Work for callers that have given up keeps being done (**wasted work**), so the overload outlasts its trigger.',
            '- Defences: **timeouts and deadlines**, **bounded queues**, **load shedding**, **backpressure**, **bulkheads**, **retry budgets**, **breakers**.',
            '- Recovery is its own problem: **thundering herds**, **cold caches** and **metastable states**. Adding retries, or capacity upstream of the bottleneck, can make the incident worse.',
          ].join('\n'),
          foundational: [
            'A cascade starts with one component slowing down or failing and spreads because the components around it react in ways that **increase** the load or the resource use. The loop is the essence: the more it fails, the more it is asked to do.',
            '',
            '**Resource exhaustion.** A server with a thread-per-request pool holds one thread for the whole time a request is in progress. **Little’s law** says that the average number of requests in progress equals the arrival rate times the average time each takes. At 200 requests per second and 20 ms, only 4 requests are in progress. If the time rises to 2 seconds, 400 are in progress, and a pool of 50 threads cannot hold them. The same applies to database connections and to memory used by each in-flight request.',
            '',
            '**Queues.** Requests that cannot get a thread wait in a queue. A queue does not add capacity; it turns "more arrivals than service" into waiting time and memory. If it is unbounded, waiting time grows without limit and eventually exceeds what clients will wait, so the server does work for requests that nobody is waiting for any more.',
            '',
            '**Retries.** A client that sees a failure or a timeout tries again, which adds load to the component that is already struggling. When each of several tiers retries, the attempts **multiply**: three tiers with three attempts each can produce 3 × 3 × 3 = 27 calls to the bottom component for one user request.',
            '',
            '**Feedback loops.** Failures cause retries, retries cause overload, overload causes failures. Other loops: health checks that fail on a slow server and remove it, which moves its load to the others; restarts that leave a server with cold caches and empty connection pools just when it must serve full traffic.',
            '',
            '**Breaking the loop.** The defences each cut a different link:',
            '',
            '- **Timeouts and propagated deadlines** bound how long resources are held and stop work for callers who have left.',
            '- **Bounded queues and load shedding** reject excess work early and cheaply, so the work that is accepted finishes in time.',
            '- **Backpressure** tells upstream components to slow down, instead of letting buffers fill.',
            '- **Bulkheads** give each dependency its own limit, so one slow dependency cannot take every thread.',
            '- **Retry budgets and retrying at one tier only** limit the multiplication.',
            '- **Circuit breakers** stop calls to a dependency that is known to be failing.',
            '',
            '**Why more can be worse.** Adding retries adds load to a saturated component. Adding capacity in front of the bottleneck (more threads, more instances of the caller) lets more load reach it. Capacity helps only where the bottleneck is.',
          ].join('\n'),
          mechanism: [
            '**Little’s law, used both ways.** L = λ × W, where L is the average number of requests in the system, λ the arrival rate and W the time each spends in it. Used for sizing: concurrency needed = rate × latency. Used for diagnosis: a pool of *T* threads can finish at most *T* / W requests per second, and when λ exceeds that, the surplus (λ − *T* / W) accumulates in the queue every second.',
            '',
            '**Queue growth and wait.** With a surplus *s* requests per second, an unbounded queue holds *s* × *t* requests after *t* seconds. A newly arriving request waits (queue length) / (service rate) seconds, so waiting time also grows linearly. Once it exceeds the client timeout, every accepted request is already abandoned when it reaches the front. The server is busy and its **goodput** (useful completed work) falls to zero, although throughput looks full.',
            '',
            '**Retry arithmetic.** If a tier makes *a* attempts in total (the first included) and every attempt fails, it multiplies the calls from below by *a*. For tiers with attempts *a*₁, *a*₂, … the worst case is the product. A **retry budget** (for example, retries are allowed up to 10% of the calls in a window) bounds the extra load of each tier to a factor of about 1.1, so three tiers give about 1.1³ ≈ 1.33.',
            '',
            '**Wasted work.** When a caller times out, the callee keeps working unless cancellation or a deadline reaches it. With timeouts that grow towards the bottom of a call chain, each tier is patient on behalf of a caller that has left.',
            '',
            '**Admission control.** A server decides at the door. A bounded queue and a concurrency limit reject the request that cannot be served in time, quickly and with a signal (`503`, `429` and often a retry delay) that clients can obey. Shedding by criticality or age keeps the useful work. Under FIFO a backlog is served oldest first, which are the requests most likely to be abandoned; some systems switch to serving the newest first (LIFO) or drop requests that have waited too long.',
            '',
            '**Metastable states.** A system can enter a state in which a sustaining effect (retries, cache misses, backlog) keeps it overloaded after the trigger has gone. Example: a dependency that can serve 1,500 calls per second faces 5,400 because of retries; when its slowness ends, the load is still 5,400. It leaves that state only if the load is cut below capacity, by shedding or by turning retries off, not by waiting.',
            '',
            '**Recovery surges.** After an outage, all clients that were waiting reconnect or retry together (a **thundering herd**), and a restarted server has cold caches and cold connection pools, so its first requests are slow and expensive. Recovery therefore needs ramping: admit traffic in steps and watch for the loop re-forming.',
          ].join('\n'),
          production: [
            '- **Compute the multiplier.** For each critical call path, write down timeouts and attempt counts at every tier and multiply them. Teams set retries independently, so nobody sees the product.',
            '- **Retry at one tier, with a budget.** Keep retries where they are most useful, add a retry budget and jittered backoff, and make overloaded servers say "do not retry" in a way clients honour.',
            '- **Set timeouts that shrink down the chain** or propagate a deadline, and make sure cancellation reaches the expensive resource, such as the database statement.',
            '- **Bound every queue and every pool**, and give each dependency its own bulkhead. Monitor in-flight requests per dependency: it can rise before latency percentiles do.',
            '- **Shed early and cheaply**, by criticality and age, and protect health checks and the traffic you cannot lose. Shed at the edge when the bottleneck is deep, so the overload does not travel inward.',
            '- **Do not let health checks and autoscaling make it worse.** A liveness probe that fails on slowness restarts servers into cold caches; autoscaling in front of a fixed bottleneck sends more load to it.',
            '- **Plan recovery explicitly.** Cut the offered load below capacity first (shed at the edge or switch retries off in all tiers), ramp traffic back in steps, keep caches warm or protect the source from the miss surge, and verify recovery with the attempt rate and goodput, not only with the absence of alerts.',
            '- **Test the overload path.** Slow a dependency in staging and check that memory stays flat, rejections rise, and the system returns to normal without intervention.',
            '- **Common misconceptions.** "A bigger queue makes the system more resilient" (it adds latency, and under sustained overload only delays the failure). "More instances fix it" (not if the bottleneck is behind them). "Retries make calls reliable" (they do so only while the dependency has spare capacity).',
          ].join('\n'),
        },
        simplifications: [
          'The model of a pool is a fixed number of threads, each serving one request at a time, and every request taking the same time. Real latency varies, and virtual threads change what runs out first.',
          'Little’s law is applied to averages in steady state; during the transition the numbers are approximations.',
          'Metastable failure is described by one example, not by the full classification found in the research literature.',
        ],
      },
      {
        id: 'cascade-queue-diagram',
        type: 'diagram',
        title: 'How a queue grows when a dependency slows to 2 seconds',
        purpose:
          'Notice that the queue grows in a straight line, at the surplus of 175 requests per second, from the moment the dependency slows. A newly arriving request has to wait longer than the 5-second client timeout from the first second on, so almost all work after that point is done for callers who have already given up.',
        exhibit: {
          id: 'queue-growth',
          kind: 'series',
          title: 'Requests waiting for a thread: 200 arrivals per second, 50 threads, 2 s per call',
          xLabel: 'seconds since the dependency slowed from 20 ms to 2 s',
          unit: 'requests waiting',
          measure: 'gauge',
          description:
            'Model values, not measurements: arrival rate 200 per second, 50 threads each taking 2 seconds per request (25 requests per second finish), so 175 per second accumulate in an unbounded queue.',
          series: [
            {
              name: 'Requests waiting',
              points: [
                [0, 0],
                [2, 350],
                [4, 700],
                [6, 1050],
                [8, 1400],
                [10, 1750],
              ],
            },
          ],
          markers: [
            { x: 0, label: 'dependency slows to 2 s', kind: 'event' },
            { x: 0.71, label: 'queue wait passes the 5 s client timeout', kind: 'event' },
          ],
        },
        alt: 'A line chart of requests waiting for a thread against seconds since a dependency slowed from 20 milliseconds to 2 seconds. The line rises in a straight line from 0 at second 0 to 350 at second 2, 700 at second 4, 1,050 at second 6, 1,400 at second 8 and 1,750 at second 10, a growth of 175 requests per second. One marker at second 0 shows the dependency slowing. A second marker at about 0.71 seconds shows the point where a new request would wait longer than the 5-second client timeout, because the wait equals the queue length divided by 25 requests finished per second.',
      },
      {
        id: 'worked-cascade-numbers',
        type: 'worked-example',
        title: 'Worked example: from a 2-second dependency to a sustained overload',
        problem:
          'A fictional `quote-service` receives 200 requests per second, each needing one call to a `pricing-service`. It has one pool of 50 request threads and an unbounded queue in front of it. `pricing-service` normally answers in 20 ms; then it slows to 2 seconds. Clients wait 5 seconds. Work out the thread demand, what happens to the queue, how retries across three tiers change the load on `pricing-service`, and why adding threads does not fix it.',
        assumptions: [
          'One thread serves one request at a time and is blocked for the whole call to `pricing-service`.',
          'The only time a request spends in `quote-service` is the call, so service time is 20 ms normally and 2 s during the slowdown.',
          '`pricing-service` can serve at most 1,500 calls per second at 20 ms; calls above that make it slow down.',
          'Three tiers (client, gateway, `quote-service`) each make up to 3 attempts in total, and every attempt fails.',
        ],
        steps: [
          {
            text: 'Normal concurrency by Little’s law: λ × W = 200 × 0.02 s = 4 requests in progress.',
            why: 'A baseline shows how far the system is from its limit. 4 busy threads of 50 means the pool is comfortable.',
            state: 'normal: 4 of 50 threads busy',
          },
          {
            text: 'Concurrency with the 2-second dependency: 200 × 2 s = 400 requests in progress.',
            why: 'The same traffic needs 100 times more concurrency, because time in the system went from 20 ms to 2 s.',
            state: 'demand: 400 · available: 50 threads',
          },
          {
            text: 'Capacity of the pool: 50 threads / 2 s = 25 requests finished per second. Surplus: 200 − 25 = 175 per second accumulate in the queue.',
            why: 'The surplus decides how fast the queue grows, which decides how soon clients give up.',
            state: 'completed: 25/s · queued: +175/s',
          },
          {
            text: 'After 10 seconds the queue holds 175 × 10 = 1,750 requests. A new request waits 1,750 / 25 = 70 s. The wait already exceeds the 5-second timeout once 175 × t / 25 = 5, that is at t = 5 / 7 ≈ 0.71 s.',
            why: 'From then on every request that reaches a thread was abandoned by its client while waiting, so the pool works at full speed on results nobody will read.',
            state: 't = 0.71 s: wait = 5 s · t = 10 s: queue 1,750, wait 70 s',
            learnerCompletes: true,
          },
          {
            text: 'Add retries. With 3 attempts at each of 3 tiers, one user request can cause 3 × 3 × 3 = 27 calls. At 200 user requests per second, that is up to 27 × 200 = 5,400 calls per second to `pricing-service`, against its capacity of 1,500.',
            why: 'The retries are the feedback: the slower `pricing-service` is, the more calls it receives, which keeps it slow even if the original cause is gone.',
            state: 'offered: up to 5,400 calls/s · capacity: 1,500 calls/s · overload factor 3.6',
          },
          {
            text: 'Check the effect of a retry budget of 10% at each tier: 1.1 × 1.1 × 1.1 = 1.331 calls per user request, so 1.331 × 200 ≈ 266 calls per second, well below 1,500.',
            why: 'A budget bounds the multiplier, so the system can return to normal once the trigger is gone.',
            state: 'with budgets: about 266 calls/s',
          },
        ],
        result:
          'The slowdown multiplies the thread demand by 100 (4 to 400), so the 50-thread pool completes only 25 requests per second and the queue grows by 175 per second, exceeding the client timeout within a second. Retries can send up to 5,400 calls per second to a service that handles 1,500, so the overload can persist after the 2-second slowdown has passed. Retry budgets reduce that to about 266 calls per second.',
        incorrectApproach: {
          approach:
            'Double the thread pool to 100 threads, or add instances of `quote-service`, to absorb the slowdown.',
          whyItFails:
            'With 100 threads the pool completes 100 / 2 = 50 requests per second, still far below the 200 arriving, so the queue still grows (by 150 per second). Only about 400 threads would keep up, and then 400 calls would be in flight to `pricing-service` at once and, with retries, up to 5,400 calls per second could reach it, the real bottleneck. Capacity added in front of the bottleneck lets more load reach it. The fixes are timeouts that bound the wait, a bulkhead and a bounded queue that reject early, a breaker, and retry budgets.',
        },
      },
      {
        id: 'recall-aspect-order',
        type: 'recall',
        title: 'Recall: what the breaker records when a retry wraps it',
        item: { kind: 'question', id: 'spring-web-003' },
      },
      {
        id: 'apply-threads',
        type: 'application',
        title: 'Application: threads held by a dependency that stops answering',
        item: { kind: 'question', id: 'distsys-resilience-007' },
      },
      {
        id: 'apply-trace',
        type: 'application',
        title: 'Application: reading a trace for wasted work',
        item: { kind: 'question', id: 'distsys-resilience-003' },
      },
      {
        id: 'transfer-consumer',
        type: 'transfer',
        title: 'Transfer: a breaker for a message consumer',
        item: { kind: 'question', id: 'rabbitmq-reliability-007' },
        shift:
          'The calls are no longer synchronous requests: a queue consumer applies the breaker idea by stopping consumption while its downstream is down, and the backlog waits in the broker instead of in threads.',
      },
      {
        id: 'transfer-ingestion',
        type: 'transfer',
        title: 'Transfer: backpressure in an ingestion pipeline',
        item: { kind: 'question', id: 'distsys-resilience-008' },
        shift:
          'The overload now builds in an in-memory queue between an HTTP intake and a database, the clients are devices that retry on their own schedule, and data must not be lost, so shedding and backpressure have to be designed with durability and client behaviour.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A circuit breaker has three states: closed counts outcomes, open rejects at once, half-open lets a few probes through. Use one per dependency.',
          'Breaker settings (window type and size, minimum calls, thresholds, open wait, probes) have no universal values; derive them from traffic and from how the dependency fails.',
          'A breaker only sees what the call reports: it needs a timeout to see calls that hang, and with a retry around it each attempt can count as a call.',
          'Do not count client errors such as 400 or 404 as failures.',
          'Concurrency equals rate times latency (Little’s law): a slower dependency demands more threads at the same traffic, and a queue only converts the surplus into waiting.',
          'Retries across tiers multiply (three tiers of three attempts can mean 27 calls); budgets, one retrying tier, deadlines and breakers bound the multiplier.',
          'Break a cascade by cutting the offered load below capacity (shedding, backpressure, bulkheads), then ramp back in steps; more retries or capacity ahead of the bottleneck can make it worse.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-aspect-order', 'apply-threads', 'apply-trace', 'transfer-consumer', 'transfer-ingestion'],
    },
    resources: [
      { kind: 'primer', id: 'distributed-systems/resilience' },
      { kind: 'incident', id: 'incident-retry-storm-cascade' },
      { kind: 'incident', id: 'incident-redis-cache-stampede' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-08',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '8aa15748e3e3f506',
      limitations:
        'Second-model docs review; no human expert review. Worked-example numbers recomputed by hand; the breaker trace is an idealised sequential count and was not simulated.',
    },
  },
])
