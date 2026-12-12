import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'thread-pool-saturation',
  title: 'Thread-pool saturation: queues, waits, rejection and recovery',
  area: 'backend',
  summary:
    'Feed tasks into a fixed pool of workers with a bounded or unbounded queue on a virtual clock. Watch busy workers, queue length, waits and rejections tick by tick, see how a burst is absorbed or shed, how long the pool takes to recover, and how waits grow as utilisation nears 100%.',
  objectives: [
    { concept: 'executors-thread-pools', objective: 'ex-saturation-starvation' },
    { concept: 'server-thread-pool', objective: 'pool-model' },
    { concept: 'server-thread-pool', objective: 'pool-saturation' },
    { concept: 'capacity-and-headroom', objective: 'ch-queueing' },
  ],
  level: 3,
  minutes: 12,
  prerequisites: ['thread', 'latency-throughput'],
  learn: [
    'What happens to each task of a burst when every worker is busy: start, queue or rejection.',
    'Why an unbounded queue rejects nothing yet turns overload into ever longer waits.',
    'Why a bounded queue with rejection keeps waits short and lets the pool recover sooner.',
    'Why recovery after a burst depends on spare capacity, not on total capacity.',
    'Why waits grow sharply, not in proportion, as utilisation approaches 100% with random arrivals.',
  ],
  assumptions: [
    'The queue is FIFO and every task takes the same fixed service time; the random scenarios draw arrivals from a seeded Poisson source, so each run is repeatable.',
    'Time is an integer clock. At each instant, finished tasks free their workers first, then queued tasks start, then new arrivals start, queue or are rejected.',
    'Workers are limited only by their number: there is no context-switch cost, and no CPU, database connection or downstream service is shared. In a real system, more threads help only until such a resource saturates; this model does not show that limit.',
    'The pool is fixed: like a ThreadPoolExecutor with equal core and maximum sizes, all threads started, and the abort (reject) policy.',
  ],
  simplifications: [
    'No threads above the core size. In ThreadPoolExecutor, once the core threads run, a new task is queued; an extra thread is created only when the queue is full, and the task is rejected only at the maximum size too. With an unbounded queue the pool never grows past its core size.',
    'Only rejection is modelled; caller-runs, discard and discard-oldest are not. Caller-runs would slow the producer, which would need a model of the caller.',
    'No timeouts or cancellation: a queued task waits however long it takes, even if its caller has given up.',
    'The clock is discrete, so the random scenarios approximate a continuous-time queue rather than reproduce a closed-form result.',
  ],
  versions:
    'Java behaviour as documented in the Java SE 21 API for ThreadPoolExecutor and Executors; the queueing figures come from this model, not from a JVM run.',
  scenarios: ['burst-bounded', 'burst-unbounded', 'recovery-unbounded', 'recovery-bounded', 'load-50', 'load-90'],
  predictions: [
    {
      id: 'burst-rejects',
      scenario: 'burst-bounded',
      beforeStep: 0,
      prompt:
        'The pool has 2 idle workers, a service time of 4 ticks and a queue of capacity 3, with the reject policy. 10 tasks arrive at t=0. How many are rejected?',
      options: [
        { id: '5', text: '5: 2 start, 3 fill the queue, the rest find no room.' },
        { id: '8', text: '8: only the 2 that start at once are accepted.' },
        { id: '0', text: '0: the queue holds them until a worker frees up.' },
      ],
      answer: '5',
      explanation:
        'A task is rejected only when no worker is free and the queue is full. 2 tasks take the idle workers, 3 more fit in the queue, and the remaining 5 are rejected straight away. The accepted tasks then wait 0, 0, 4, 4 and 8 ticks: the bound on the queue is also a bound on the wait.',
    },
    {
      id: 'unbounded-last-wait',
      scenario: 'burst-unbounded',
      beforeStep: 1,
      prompt:
        'The same burst of 10 tasks hit 2 workers with a service time of 4 ticks, but the queue is unbounded: 2 tasks are running and 8 are queued after t=0. How long does the last queued task wait before it starts?',
      options: [
        { id: '16', text: '16 ticks: two tasks leave the queue every 4 ticks.' },
        { id: '4', text: '4 ticks: one service time.' },
        { id: '32', text: '32 ticks: the 8 queued tasks run one after another.' },
      ],
      answer: '16',
      explanation:
        'Two workers start two queued tasks every 4 ticks, at t=4, 8, 12 and 16. The last pair starts at t=16, so the last task waits 16 ticks. Nothing is rejected: the overload has become latency, and the more tasks arrive, the longer the wait grows. Two workers drain the queue in pairs, so it takes half of 32 ticks.',
    },
    {
      id: 'recovery-time',
      scenario: 'recovery-unbounded',
      beforeStep: 2,
      prompt:
        'One task arrives every 4 ticks (half the capacity of 2 workers × 4 ticks). At t=12 a burst leaves 9 tasks queued, and the steady arrivals continue. When is the queue empty again?',
      options: [
        { id: 't30', text: 'About t=30: 2 workers finish 2 tasks per 4 ticks, so 9 tasks take 18 ticks.' },
        {
          id: 't48',
          text: 't=48: the steady arrivals use half the capacity, so the queue shrinks by 1 every 4 ticks.',
        },
        { id: 't16', text: 't=16: the queue empties once the burst has been served once.' },
      ],
      answer: 't48',
      explanation:
        'Only the spare capacity drains a backlog. Every 4 ticks the workers finish 2 tasks but 1 new task arrives, so the queue shrinks by 1: 9 tasks need 36 ticks, until t=48. The answer t=30 ignores the arrivals that continue during recovery. With a queue of 3 the same burst loses 6 tasks to rejection but the queue is empty by t=24.',
    },
    {
      id: 'utilisation-wait',
      scenario: 'load-90',
      beforeStep: 0,
      prompt:
        'At 50% utilisation, with random arrivals and the same pool, the mean wait was 1.67 ticks. This run raises the arrival rate to 90% utilisation. Roughly how does the mean wait compare?',
      options: [
        { id: 'double', text: 'Under 3 times: the load rose by 1.8 times, so the wait rises about as much.' },
        { id: 'between', text: 'Between 3 and 5 times.' },
        { id: 'ten-times', text: 'At least 5 times, around ten times as long.' },
      ],
      answer: 'ten-times',
      explanation:
        'For Poisson arrivals and exponential service times (M/M/1), the mean wait scales as ρ / (1 − ρ), not with ρ. This model has fixed service times, which roughly halves the waits (M/D/c, here with c = 2 workers) but keeps a similar ratio. At 50% spare capacity absorbs random clumps of arrivals quickly; at 90% a clump drains slowly and the next often arrives first. Here the mean wait is 17.5 ticks, about 10 times as long; an M/M/2 queue gives about 13 times. With perfectly regular arrivals there would be no wait at either rate: variability causes queueing.',
    },
  ],
  checks: ['concurrency-executors-002', 'distsys-resilience-011', 'sysdesign-scaling-007'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-hikari-pool-exhaustion',
      why: 'A connection pool is a bounded pool of workers with a queue of waiting threads. Use the burst and recovery runs to reason about why waits grow and how long the backlog takes to drain once the slow queries stop.',
    },
    {
      kind: 'incident',
      id: 'incident-retry-storm-cascade',
      why: 'Retries add arrivals exactly when the pool is saturated, which removes the spare capacity that recovery needs. Compare with the recovery runs: what happens to the drain rate if arrivals rise during recovery?',
    },
    {
      kind: 'incident',
      id: 'incident-thread-pool-starvation',
      why: 'The burst fills the queue as here, but each running task then waits for subtasks queued behind it in the same pool, so the backlog never drains. Contrast the recovery runs, where finished tasks free their workers.',
    },
  ],
  references: [
    {
      title:
        'Java SE 21 API: ThreadPoolExecutor, java.util.concurrent (Core and maximum pool sizes, Queuing, Rejected tasks)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html',
      kind: 'official',
    },
    {
      title: 'Java SE 21 API: Executors, java.util.concurrent (newFixedThreadPool uses an unbounded queue)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html',
      kind: 'official',
    },
    {
      title: 'Performance Modeling and Design of Computer Systems: Queueing Theory in Action (Harchol-Balter)',
      kind: 'book',
      locator: 'M/M/1 and M/M/k queues: mean waiting time as a function of utilisation',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: '09b18704bf45ec8c',
    limitations:
      "Reviewed earlier (2026-12-12); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
  },
})
