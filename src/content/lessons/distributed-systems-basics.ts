import { defineLessons } from '../define'

/**
 * Part 4.1 lesson for the premise of distributed systems (batch 8b): unreliable networks,
 * partial failure, synchronous and asynchronous communication, latency and throughput, and
 * availability. Arithmetic was computed in Python 3.11; every practice step reuses an
 * existing mapped item.
 */
export default defineLessons([
  {
    id: 'distributed-systems-basics',
    title: 'Distributed systems basics: failure, communication, latency and availability',
    objectives: [
      { concept: 'distributed-system-model', objective: 'dsm-premise' },
      { concept: 'distributed-system-model', objective: 'dsm-partial' },
      { concept: 'distributed-system-model', objective: 'dsm-degrade' },
      { concept: 'sync-async-communication', objective: 'sac-patterns' },
      { concept: 'sync-async-communication', objective: 'sac-async-contract' },
      { concept: 'sync-async-communication', objective: 'sac-queue-choice' },
      { concept: 'latency-throughput', objective: 'lt-define' },
      { concept: 'latency-throughput', objective: 'lt-littles' },
      { concept: 'latency-throughput', objective: 'lt-tail' },
      { concept: 'availability-redundancy', objective: 'av-target' },
      { concept: 'availability-redundancy', objective: 'av-budget' },
      { concept: 'availability-redundancy', objective: 'av-compose' },
    ],
    level: 2,
    prerequisites: ['timeouts', 'idempotency'],
    minutes: 65,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['timeouts', 'idempotency'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: a call that times out',
        items: [{ kind: 'question', id: 'distsys-resilience-012' }],
      },
      {
        id: 'failure-premise',
        type: 'explanation',
        title: 'Machines that talk over a network, and what can go wrong',
        depths: {
          refresher: [
            '- A distributed system is **processes on separate machines that cooperate only by messages**. Messages can be **lost, delayed, duplicated or reordered**, and any process can be slow or stopped.',
            '- **Partial failure**: some parts fail while others keep running. A caller cannot tell a lost request, a slow server and a lost reply apart, so the **outcome of a call can be unknown**.',
            '- Containment: **timeouts** (never wait forever), **retries with backoff and jitter** (only for safe operations), **circuit breakers**, **bulkheads**, **load shedding**. Make retries safe with **idempotency keys**.',
            '- For each dependency decide: **fail open** (continue without it), **fail closed** (refuse), or **degrade** (serve a reduced answer).',
          ].join('\n'),
          foundational: [
            "On one machine, a function call either returns or raises. Between machines there is a third outcome: **nothing comes back**. The request may have been lost on the way, the server may be down, busy or slow, or the server may have done the work and the reply was lost. From the caller's side all four look the same, which is why a timeout is not a report of failure; it says only that no answer arrived in time. After a timeout the outcome of a transfer, an order or a booking is **unknown**.",
            '',
            'This is the premise of distributed systems: networks are not reliable, delay is not zero, and there is no shared clock or shared memory to ask. The well-known "fallacies of distributed computing" list the comfortable assumptions that fail in production. The consequence is that you design for **partial failure**: a slow dependency, a replica that is down, an availability zone cut off from the others, while the rest of the system works.',
            '',
            'Each failure shape has a standard containment. A **timeout** bounds the wait. A **retry with exponential backoff and jitter** handles transient faults without a synchronised stampede, and is safe only for **idempotent** operations or with an **idempotency key**. A **circuit breaker** stops calling a dependency that keeps failing. A **bulkhead** limits the share of threads or connections one dependency can consume. **Load shedding** refuses excess work early so the rest finishes.',
            '',
            "Finally, decide what each dependency's failure means. A rate limiter that is down can **fail open** (let traffic through, risking overload) or **fail closed** (reject everything, risking an outage caused by the safety mechanism). A recommendations widget can **degrade**: show a default list. A payment check usually fails closed. The choice is a business decision with a written risk, not a default.",
            '',
            '**Common misconceptions.** (1) A timeout means the operation did not happen: it may have succeeded. (2) Retrying is always safe: only if the operation is idempotent, and retries at every layer multiply. (3) The error tells you which component failed: it tells you only that no answer came.',
          ].join('\n'),
        },
        simplifications: [
          'Byzantine failures (nodes that lie) are left out; the lesson assumes processes fail by stopping or by being slow.',
        ],
      },
      {
        id: 'sync-async',
        type: 'explanation',
        title: 'Synchronous and asynchronous communication',
        depths: {
          refresher: [
            "- **Synchronous** request-response: the caller waits. Both sides must be up, and the caller inherits the callee's latency and failures.",
            '- **Asynchronous**: the caller hands off work (a message on a queue, a `202 Accepted` with a status resource, a webhook) and continues. It decouples in time, at the price of extra states and more to get right.',
            '- Other patterns: **streaming** (a long-lived flow of messages), **webhooks** (the server calls you back), **polling** (you ask repeatedly).',
            '- A long-running operation over HTTP: `POST` returns `202` and a status URL, the client polls (or gets a callback), and an **idempotency key** makes the `POST` safe to repeat.',
            '- A **queue** (each message handled once by a competing consumer, acknowledged individually) and a **log** (a retained sequence many consumers can replay) suit different workloads.',
          ].join('\n'),
          foundational: [
            'In a **synchronous** call the caller sends a request and waits for the answer. It is simple to reason about, and the failure rules above apply directly: the caller needs the callee up *now*, waits as long as the callee takes, and is slowed or broken when the callee is. Chains of synchronous calls multiply these effects.',
            '',
            'In an **asynchronous** interaction the caller does not wait for the work. Three common shapes: a **message** is put on a broker and processed later by a consumer; an **HTTP operation** returns `202 Accepted` at once with a link to a status resource that the client polls or that calls back through a webhook; a **stream** carries an ongoing flow of events. The caller no longer needs the callee up at that moment, and spikes are absorbed by the queue. The price is new states (accepted, running, failed), a place to store the result, and the need to handle duplicates and ordering.',
            '',
            'A sound asynchronous HTTP contract has a few parts. The `POST` is made idempotent with an **idempotency key**, so a retry after a timeout returns the same operation. It returns `202` with a link to a status resource (commonly a `Location` header; RFC 9110 only says the response ought to describe the current status and point to a status monitor). The status resource reports states and, when finished, the result or an error. The client polls with a sensible interval, or provides a callback URL.',
            '',
            'For work handed through a broker, choose between a **queue** and a **log** by the workload. Independent jobs of varying duration that should be retried individually and processed by an autoscaling pool fit a queue with per-message acknowledgement. When several consumers need the same events, or need to replay history, a retained log fits better. The existing messaging lessons go deeper.',
            '',
            '**Common misconceptions.** (1) Asynchronous means faster: the work takes as long, you only stop waiting for it. (2) Asynchronous removes failure handling: it moves it to duplicates, ordering and status tracking. (3) A `202` means the work succeeded: it means it was accepted.',
          ].join('\n'),
        },
      },
      {
        id: 'latency-throughput-explained',
        type: 'explanation',
        title: 'Latency, throughput and queues',
        depths: {
          refresher: [
            '- **Latency**: time one request takes. **Throughput**: requests completed per unit of time. Extra workers raise throughput, not the time of a request that does not wait.',
            '- Latency is a **distribution**: report percentiles (p50, p99), not only the mean.',
            "- **Little's law**: concurrent requests in a system = arrival rate × mean time in the system.",
            '- Waiting time rises steeply as **utilisation** approaches 100%. **Fan-out** to many parallel calls makes the slowest one decide: with 20 calls each 2% slow, about 33% of requests see a slow call.',
            '- **Batching** trades a little latency for throughput.',
          ].join('\n'),
          foundational: [
            '**Latency** is how long one request takes from sending to response; **throughput** is how many requests the system completes per unit of time. A worker that needs 800 ms per request completes at most 1.25 requests per second; five workers complete up to 6.25, but a request that does not have to wait still takes 800 ms. Extra capacity helps when requests queue, not when the work itself is slow.',
            '',
            'Latency varies from request to request, so a single number hides the experience of the unlucky users. Collect a **distribution** (histograms) and report **percentiles**: p50 is the typical request, p99 the slowest one in a hundred. The Google SRE book recommends bucketed latency counts for this reason.',
            '',
            "**Little's law** links the quantities: the number of requests in the system equals the arrival rate times the mean time each spends in it. At 200 requests per second per instance and 50 ms per request there are 10 in flight; if a slow dependency raises the time to 400 ms the same arrival rate puts 80 in flight, which is how a slowdown turns into exhausted thread pools.",
            '',
            '**Queueing** explains why trouble comes suddenly. As utilisation approaches 100%, the queue and the waiting time grow without bound; a system packed at 50% mean utilisation still has bursts above 100%. **Tail latency** compounds under **fan-out**: if a page calls 20 services in parallel and waits for the slowest, and each is slow on 2% of calls, the share of pages with at least one slow call is 1 − 0.98^20 ≈ 33%.',
            '',
            '**Batching** groups many small operations into one: fewer, larger network and disk operations raise throughput, and each item waits for its batch to fill, which raises latency. Kafka producers expose this as a deliberate trade-off between a small extra delay and throughput.',
            '',
            '**Common misconceptions.** (1) Throughput and latency are one thing called performance: they move independently. (2) The mean latency is what users see: users feel the tail. (3) Adding servers lowers the latency of one request: only waiting time shrinks.',
          ].join('\n'),
        },
      },
      {
        id: 'availability-explained',
        type: 'explanation',
        title: 'Availability, nines and dependencies',
        depths: {
          refresher: [
            '- **Availability** = the share of time (or of requests) in which the service works. Stated as a target over a window: 99.9% over 30 days allows about 43 minutes of downtime; 99.99% allows about 4.3 minutes.',
            '- **Error budget** = 1 − target. A partial outage consumes budget in proportion to the failed share of traffic and its duration.',
            '- **Hard dependencies in series multiply**: three at 99.5% give about 98.5%. **Independent replicas in parallel** raise it: two at 99.9% give 99.9999%, if failures are independent.',
            '- A **failure domain** (a host, a rack, an availability zone, a region) is what fails together. Redundancy helps against failures inside the domain you spread over, not against ones that cross it (a bad deploy, a corrupted data set).',
          ].join('\n'),
          foundational: [
            '**Availability** is the share of time, or in practice the share of requests, during which a service does what it should. Google defines it for serving systems by the request success rate over a window. A target is written as a percentage and a window, and the **nines** convert to downtime: over a 30-day month of 43,200 minutes, 99.9% allows 43.2 minutes, and 99.99% allows 4.32 minutes. The SRE book gives 52.56 minutes per year for 99.99%.',
            '',
            "The complement of the target is the **error budget**. If the target is 99.95% of requests over 30 days, the budget is 0.05% of the month's requests. An incident where 30% of requests fail for 60 minutes uses a share of that budget proportional to the failed fraction times the minutes, compared with the budget in minutes. With a 99.9% target the budget is 43.2 minutes, and 0.3 × 60 = 18 equivalent minutes use about 42% of it.",
            '',
            'Dependencies decide the ceiling. If a request needs three services at once and each is up 99.5% of the time independently, it succeeds only when all are up: 0.995³ = 0.985075, so about 645 minutes of downtime per month, three times the 216 minutes of one. **Redundancy** works the other way: two independent replicas that can each serve every request fail together only when both are down, 0.001 × 0.001, so 99.9999%. The word *independent* carries the weight: replicas in one availability zone, behind one database or deployed by one pipeline share a failure domain, and a **failure domain** that fails takes its replicas with it. Multi-zone setups protect against the loss of a zone; they do not protect against a bad migration or deleted data, which are copied to every replica.',
            '',
            '**Common misconceptions.** (1) A service of three 99.5% parts is 99.5% available: it is about 98.5%. (2) A replica always doubles availability: only if failures are independent. (3) 100% is a good target: each extra nine costs more and eventually exceeds what users notice.',
          ].join('\n'),
        },
      },
      {
        id: 'availability-diagram',
        type: 'diagram',
        title: 'How dependencies change the ceiling',
        purpose:
          'Notice that every hard dependency in series lowers the ceiling, that making one optional lifts it back, and that the extra redundancy only helps for failures that are independent.',
        exhibit: {
          id: 'availability-ceiling',
          kind: 'table',
          title: 'Availability and monthly downtime for a request path, 30 days (43,200 minutes)',
          columns: ['Design', 'Computation', 'Availability', 'Downtime per month'],
          rows: [
            ['One dependency at 99.5%', '0.995', '99.5%', 'about 216 minutes'],
            [
              'Three hard dependencies at 99.5% in series',
              '0.995 × 0.995 × 0.995',
              'about 98.51%',
              'about 645 minutes',
            ],
            [
              'One of the three made optional, two hard dependencies',
              '0.995 × 0.995',
              'about 99.00%',
              'about 431 minutes',
            ],
            ['Ten hard dependencies at 99.9% in series', '0.999^10', 'about 99.0045%', 'about 430 minutes'],
            ['Two independent replicas of one 99.9% service', '1 − 0.001 × 0.001', '99.9999%', 'about 2.6 seconds'],
          ],
          caption: 'Independence of failures is assumed in every row.',
        },
        alt: 'A table with five designs. One dependency at 99.5 percent allows about 216 minutes of downtime per month. Three hard dependencies at 99.5 percent in series give about 98.51 percent and 645 minutes. Making one of them optional leaves two in series, 99.00 percent and 431 minutes. Ten dependencies at 99.9 percent in series give about 99.0 percent and 430 minutes. Two independent replicas of one service give 99.9999 percent and about 2.6 seconds. Failures are assumed independent.',
      },
      {
        id: 'worked-chain',
        type: 'worked-example',
        title: 'Worked example: can this chain reach 99.95%?',
        problem:
          'A product page calls `pricing`, `stock`, `reviews` and `recommendations` synchronously, and the page fails if any call fails. Each service is 99.9% available, failures are independent, and the product owner wants the page at 99.95% over 30 days. What availability does the design give, and what do you change?',
        assumptions: [
          'The month has 43,200 minutes.',
          'Failures are independent and the page code itself never fails.',
        ],
        steps: [
          {
            text: 'Multiply the four availabilities: 0.999^4 = 0.996006, about 99.60%.',
            why: 'All four must be up for a request to succeed, so the probabilities of being up multiply.',
            state: '99.60%, about 172.5 minutes of downtime per month',
          },
          {
            text: 'Compare with the target: 99.95% allows 21.6 minutes. The design is eight times over budget.',
            why: 'Converting both to minutes shows the size of the gap better than comparing percentages.',
            state: '172.5 versus 21.6 minutes',
          },
          {
            text: 'Decide which calls are hard dependencies. `reviews` and `recommendations` can be left out of the page or served from a cache, so make them optional with a timeout and a default.',
            why: 'A dependency that has a fallback no longer lowers the ceiling for requests, because its failure is absorbed. Choosing what must not fail is a product decision.',
            state: 'hard dependencies: pricing and stock',
          },
          {
            text: 'Recompute with two hard dependencies: 0.999^2 = 0.998001, about 99.80%, 86.4 minutes. Still above the target, so `pricing` and `stock` need redundancy across independent failure domains or a cache of the last known value, until the product of what remains reaches 99.95%.',
            why: 'Removing dependencies is the first lever, redundancy is the second, and the arithmetic says how far each gets you.',
            learnerCompletes: true,
          },
        ],
        result:
          'Four hard dependencies give about 99.60%, far from 99.95%. Making two of them optional gives about 99.80%, and the rest of the gap needs redundancy or caching for pricing and stock.',
        incorrectApproach: {
          approach:
            'Averaging the dependencies, or taking the weakest one, and concluding the page is 99.9% available.',
          whyItFails:
            'The page needs every dependency up at the same moment, so availabilities multiply. The weakest link is only the ceiling for one dependency, not for a chain, and the longer the chain the lower the result.',
        },
        next: { kind: 'question', id: 'distsys-resilience-013' },
      },
      {
        id: 'guided-interaction-patterns',
        type: 'guided',
        title: 'Guided practice: choosing an interaction pattern',
        item: { kind: 'question', id: 'networking-api-004' },
        support:
          'For each need ask whether the caller must have the answer now, whether the server initiates the contact, and whether a flow of messages continues over time. Hints are available.',
      },
      {
        id: 'recall-latency-throughput',
        type: 'recall',
        title: 'Recall: what adding workers changes',
        item: { kind: 'question', id: 'distsys-scaling-007' },
      },
      {
        id: 'apply-chain',
        type: 'application',
        title: 'Application: downtime of a chain of dependencies',
        item: { kind: 'question', id: 'distsys-resilience-013' },
      },
      {
        id: 'apply-failure-patterns',
        type: 'application',
        title: 'Application: matching failure dynamics to patterns',
        item: { kind: 'question', id: 'distsys-resilience-001' },
      },
      {
        id: 'apply-littles-law',
        type: 'application',
        title: 'Application: requests in progress during a slowdown',
        item: { kind: 'question', id: 'sysdesign-estimation-006' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A call that times out has an unknown outcome. Make operations idempotent so retries are safe, and decide per dependency to fail open, fail closed or degrade.',
          'Asynchronous communication removes waiting, not work: it adds states, duplicates and ordering. An async HTTP operation returns 202 with a status resource.',
          'Latency is the time of one request, throughput the number per unit of time. More workers raise throughput; queueing and the tail explain why latency jumps near full utilisation.',
          'Hard dependencies in series multiply availability; redundancy helps only across independent failure domains. Compute downtime in minutes before agreeing a target.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-latency-throughput', 'apply-chain', 'apply-failure-patterns', 'apply-littles-law'],
    },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Availability and Little law arithmetic recomputed (one table figure corrected to 431 minutes); SRE availability and monitoring pages and RFC 9110 202 fetched; AWS timeouts article read. Fallacies, fail open and closed and queue versus log rest on reviewed items or judgement.',
      fingerprint: '4d857d589d8c3aac',
    },
  },
])
