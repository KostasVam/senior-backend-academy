import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'performance-latency-attribution',
    title: 'Latency attribution: reading a trace waterfall along the critical path',
    objectives: [{ concept: 'performance-investigation', objective: 'pi-attribution' }],
    level: 3,
    prerequisites: ['latency-throughput', 'db-connection-pool'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['latency-throughput', 'db-connection-pool'],
      },
      {
        id: 'reading-a-waterfall',
        type: 'explanation',
        title: 'What a waterfall shows, and what it leaves out',
        depths: {
          refresher: [
            '- A **span** records one operation with a start time, an end time and its parent; a **waterfall** draws the spans of one trace on a shared time axis.',
            '- End-to-end latency is the **critical path**: the chain of work nothing else overlaps. Spans that run in parallel overlap, so the **sum of spans** is work, not latency.',
            '- A parallel stage lasts as long as its slowest member; speeding up any other member saves nothing.',
            '- **Gaps** are time no span covers: queueing before a handler starts, uninstrumented code, network.',
            '- **Waits look like work.** A span around connection acquisition or a client call includes time spent waiting for a pool, a lock or a queue.',
            '- **Outside the trace**: DNS, TCP and TLS on the client happen before the first server span. Use client timings such as `curl -w`.',
            '- **Sampling**: head sampling keeps traces at random, so slow ones are rare; tail sampling can keep slow and failed traces.',
          ].join('\n'),
          foundational: [
            'A trace is the record of one request as it crosses services. Each **span** records one operation, such as an incoming HTTP request, a database query or a call to another service, with its start and end times and the span that caused it (its parent). A **waterfall** view draws the spans on one time axis, each child below its parent, so you can see what ran when.',
            '',
            '**Critical path, not sum.** The question "where did the time go?" is answered by the **critical path**: the sequence of operations that determined when the request finished. If a service calls pricing, inventory and loyalty in parallel and waits for all three, the stage lasts as long as the slowest of them. Adding up the three durations overstates the time, sometimes by a lot, and suggests speeding up calls that are not on the path at all. The sum of spans is still useful, but as a measure of work and capacity, not of latency.',
            '',
            '**Gaps carry information.** Time inside a parent that no child covers is either the parent\'s own work or something nobody instrumented. Time **before** a server span starts, while its caller is already waiting, is usually queueing: in an accept queue, for a worker thread, or in a proxy, because a server span typically starts only when the instrumented framework begins handling the request.',
            '',
            '**Waiting looks like work.** A span around a database call that includes getting a connection from the pool shows pool wait and query time as one number. If connection acquisition has its own span, a long acquire next to a short query is the signature of a saturated pool: the request was slow because other requests held the connections, and the fix is in capacity or hold time, not in the query.',
            '',
            '**What the trace cannot see.** A browser or mobile client resolves the name, opens a TCP connection and negotiates TLS before the first byte reaches any server. Client-side timings such as `curl -w` give these phases: `time_namelookup`, `time_connect`, `time_appconnect` and `time_starttransfer` are each measured from the start, so the phases are their differences.',
            '',
            '**What sampling hides.** Most systems keep only a sample of traces. Head sampling decides at the start of a trace, before anyone knows it will be slow, so slow traces are kept at the same small rate as fast ones. Tail sampling decides after the trace is complete and can keep the slow and failed ones, at the cost of a stateful collector. One trace is one sample; confirm a pattern with histograms of the same spans over many requests.',
          ].join('\n'),
        },
        simplifications: [
          'Asynchronous work that outlives its parent, such as messages consumed later, is not covered; its spans are linked rather than nested.',
          'Clock skew between hosts, which can shift child spans slightly relative to their parents, is ignored.',
        ],
      },
      {
        id: 'checkout-trace',
        type: 'diagram',
        title: 'One checkout request, span by span',
        purpose:
          'Find the spans that run at the same time, and the time that no span of checkout-service covers. Compare the sum of the child spans (1,005 ms) with the time the request took (850 ms).',
        exhibit: {
          id: 'checkout-spans',
          kind: 'table',
          title: 'Trace of one POST /checkout request (fictional; ms from the start of the gateway span)',
          columns: ['Span', 'Service', 'Parent', 'Start', 'Duration', 'End'],
          rows: [
            ['A  POST /checkout (client)', 'gateway', '-', 0, 850, 850],
            ['B  POST /checkout (server)', 'checkout-service', 'A', 120, 722, 842],
            ['C  auth.verify', 'checkout-service', 'B', 124, 40, 164],
            ['D  pricing.quote', 'checkout-service', 'B', 166, 210, 376],
            ['E  inventory.reserve', 'checkout-service', 'B', 166, 95, 261],
            ['F  loyalty.points', 'checkout-service', 'B', 166, 340, 506],
            ['G  connection acquire (pool)', 'checkout-service', 'B', 508, 290, 798],
            ['H  INSERT orders', 'checkout-service', 'B', 798, 24, 822],
            ['I  send order-placed event', 'checkout-service', 'B', 824, 6, 830],
          ],
          caption:
            'D, E and F run in parallel. G is an internal span the team added around getting a database connection. Arithmetic checked in docs/verification/part7d/exhibit_checks.py.',
        },
        alt: 'A table of nine spans of one checkout request, with start, duration and end in milliseconds. A, the gateway client span, runs from 0 to 850. B, the checkout-service server span, runs from 120 to 842. Its children are C auth.verify 124 to 164, three parallel calls starting at 166 (D pricing.quote ending at 376, E inventory.reserve ending at 261 and F loyalty.points ending at 506), G connection acquire from 508 to 798, H INSERT orders 798 to 822, and I send order-placed event 824 to 830.',
      },
      {
        id: 'attribute-checkout',
        type: 'worked-example',
        title: 'Worked example: where 850 milliseconds went',
        problem:
          'The checkout request in the table took 850 ms against a target of 300 ms. The team wants to speed up pricing, the second-longest call. Attribute the time and decide what is worth changing.',
        assumptions: [
          'The trace is fictional but typical of what the team sees in slow checkouts; one trace is treated as a hypothesis to confirm on many.',
          'Clocks are synchronised well enough that gaps of a few milliseconds are network or framework overhead.',
        ],
        steps: [
          {
            text: 'Look at the edges first. The gateway waited 120 ms before checkout-service started handling the request (0 to 120), and 8 ms after it finished (842 to 850).',
            why: 'Time before the server span starts is outside the service\'s own view. 120 ms is too long for a network hop inside a data centre; it suggests a queue in front of the handler, such as a full worker pool or accept backlog, or the gateway waiting for or opening an upstream connection (TCP or TLS).',
          },
          {
            text: 'Walk the critical path inside B: auth (40), then the parallel stage, which ends when loyalty ends (340, at 506), then connection acquire (290), the insert (24) and the event (6). Gaps between them add up to 22 ms.',
            why: 'Only operations on this chain moved the finish time. pricing (210) and inventory (95) finished while loyalty was still running.',
            state: 'Critical path: 120 queue + 4 + 40 + 2 + 340 + 2 + 290 + 24 + 2 + 6 + 12 + 8 = 850 ms. Sum of child spans of B: 40 + 210 + 95 + 340 + 290 + 24 + 6 = 1,005 ms, more than the 722 ms B lasted.',
          },
          {
            text: 'Attribute the time to causes rather than to spans.',
            why: 'The fix depends on the cause: waiting for capacity is solved differently from slow code.',
            learnerCompletes: true,
            state: 'About 34 percent (290 ms) is waiting for a database connection for a 24 ms query: a saturated pool, caused by other requests holding connections. 40 percent (340 ms) is the loyalty call. 14 percent (120 ms) is queueing before the handler. The database work itself is under 3 percent.',
          },
          {
            text: 'Evaluate the proposal: making pricing faster saves nothing, because pricing is not on the critical path. Making loyalty faster saves at most 130 ms (down to pricing\'s 210 ms). The pool wait and the queue are bigger and are both capacity problems.',
            why: 'Estimating the gain of a change from the critical path before building it prevents work that cannot pay off.',
          },
          {
            text: 'Choose the next measurements: pool metrics (active against maximum, pending requests, acquire time) and connection hold times; for the 120 ms, the server\'s worker-pool queue depth and the gateway\'s upstream connection metrics; histograms of these spans over many slow requests.',
            why: 'The trace shows where one request waited, not why the pool and the queue were full. Pool and queue metrics test that hypothesis across all requests.',
          },
        ],
        result:
          'Of 850 ms, about 410 ms (pool wait and queueing) is waiting for capacity and 340 ms is the slowest of three parallel calls. Speeding up pricing would change nothing; the pool and the loyalty call are the candidates, to be confirmed on many traces.',
        incorrectApproach: {
          approach: 'Rank the spans by duration and work down the list: loyalty, then the connection acquire, then pricing.',
          whyItFails:
            'Duration alone ignores overlap. Pricing is third on the list but contributes nothing to the finish time, and ranking spans hides the 120 ms of queueing that has no span at all.',
        },
      },
      {
        id: 'apply-critical-path',
        type: 'application',
        title: 'Application: the effect of a faster parallel call',
        item: { kind: 'question', id: 'sre-observability-011' },
      },
      {
        id: 'transfer-statements',
        type: 'transfer',
        title: 'Transfer: a slow request with most of its time outside the services',
        item: { kind: 'question', id: 'sre-observability-010' },
        shift:
          'The trace now covers only part of the latency: the rest is client-side DNS and TLS and a wait inside a proxy, so curl timings have to be combined with the waterfall.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'End-to-end latency is the critical path; the sum of spans measures work, not waiting.',
          'A parallel stage lasts as long as its slowest member, so a fix to any other member saves nothing.',
          'Gaps before a server span and between spans are queueing, uninstrumented work or network: attribute them too.',
          'A long acquire next to a short query means the request waited for a connection that other requests held.',
          'Client DNS, TCP and TLS time is outside every server trace; take it from client-side timings.',
          'One trace is a hypothesis: confirm with histograms over many requests, and sample so that slow traces are kept.',
        ],
      },
    ],
    completion: { attempt: ['apply-critical-path', 'transfer-statements'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'An independent model checked the trace arithmetic by re-running exhibit_checks.py, and the claims against the OpenTelemetry and curl write-out documentation; findings applied and re-reviewed. The trace is constructed, not captured from a real system. No human expert review.',
      fingerprint: '4d89ef2b3d6b015b',
    },
  },
])
