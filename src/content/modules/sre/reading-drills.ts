import { defineQuestions } from '@/content/define'

export default defineQuestions('sre', 'incident-recovery', [
  {
    id: 'sre-incidents-009',
    tags: ['diagnostics-reading', 'canary', 'rollback', 'slo', 'shared-resources', 'connection-pool'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A canary where the new version looks no worse than the old one',
    prompt:
      'The `orders-api` v2 release is promoted by weight with a 10-minute hold at each step. The SLO is 99.9% successful requests and p99 latency below 400 ms. Both versions use one shared database that accepts at most 100 connections in total. Total traffic is steady. The table below is the release dashboard at the end of each hold; the last row is the same weight, ten minutes later. You are asked whether to continue to 100%.\n\nWhat do you do?',
    exhibits: [
      {
        id: 'steps',
        kind: 'table',
        title: 'orders-api rollout, per step',
        columns: ['Step', 'v2 share', 'Total req/s', 'v1 5xx', 'v2 5xx', 'v1 p99 (ms)', 'v2 p99 (ms)', 'DB connections in use (max 100)'],
        rows: [
          [0, '0%', 820, '0.05%', 'n/a', 205, 'n/a', 41],
          [1, '5%', 820, '0.05%', '0.06%', 207, 214, 47],
          [2, '25%', 820, '0.05%', '0.07%', 208, 231, 69],
          [3, '50%', 820, '0.31%', '0.38%', 342, 388, 96],
          [4, '50% (hold + 10 min)', 822, '0.92%', '0.97%', 455, 512, 100],
        ],
        caption: 'DB connections in use is the total over all pods.',
      },
    ],
    options: [
      {
        id: 'roll-back',
        text: 'Roll back to 0% now. Connection use rises with the v2 share and has hit the limit, so both versions fail the SLO. Fix v2, then repeat the canary.',
        rationale:
          'Correct. Going to 100% could not work, and the fix is to reduce the connection use of v2. Connections in use grow by about 1.1 per point of v2 share (41, 47, 69, 96) and reach 100 at 50% after the hold; v1 and v2 both breach the SLO there (0.92% and 0.97% errors, p99 above 400 ms). At 100% v2 would need about 151 connections against a maximum of 100.',
      },
      {
        id: 'promote',
        text: 'Continue to 100%. At every step v2 is within 0.1 percentage points of v1 on errors and within 60 ms on p99, so v2 is no worse than the version already in production.',
        rationale:
          'The comparison against v1 is misleading here, because both versions run against the same database pool. At 50% the shared pool saturates and drags v1 down with v2. The absolute values already violate the SLO (0.92% against 0.1% allowed).',
      },
      {
        id: 'hold-warmup',
        text: 'Hold at 50% a little longer: the first minutes after a step are noisy, and caches and connection pools need time to warm up.',
        rationale:
          'Step 4 is that longer hold, and it is worse than step 3 on every column: 5xx up from 0.31%/0.38% to 0.92%/0.97%, p99 up by more than 100 ms, and the pool at its limit. There is no sign of settling.',
      },
      {
        id: 'blame-v1',
        text: 'The v1 pods are the ones degrading (their p99 went from 208 ms to 455 ms), so the problem is old code. Keep shifting traffic to v2 to get rid of it.',
        rationale:
          'v1 did not change. Its latency and errors rose because they share the connection pool with v2, whose share of traffic is what changed. Moving more traffic to v2 would make the shared resource worse, not better.',
      },
      {
        id: 'unrelated',
        text: 'Both versions degraded together at the same time, so the cause is outside the release, probably a database problem. Stay at 50% and investigate the database first.',
        rationale:
          'Total traffic is flat (820 req/s), and the rise in connection use tracks the v2 share at every step. Degradation that starts exactly when the weight crosses a threshold and follows a linear pattern in the weight is a property of the release, even though it shows up in v1 as well.',
      },
    ],
    answer: 'roll-back',
    explanation:
      'A canary compares the new version with the old one running at the same time. That comparison is only valid when the two versions are independent, and these are not: they share one database and its connections.\n\nRead the last column first. With constant traffic, connections in use go 41, 47, 69, 96 as the v2 share goes 0, 5, 25, 50 percent. The increments are about 1.2, 1.1 and 1.1 connections per share point (6 for 5 points, 28 for 25, 55 for 50), so the relation is nearly linear: v2 uses roughly 151 connections-worth of work for what v1 does with 41 (41 + 110 on the full 100% share). That is about 3.7 times the connection time per request, typical of an N+1 query pattern or a transaction held across a remote call. The pool of 100 is exhausted when the share reaches about 54%, which is exactly where the hold at 50% sits at 96 and then 100.\n\nOnce the pool is exhausted, requests queue for a connection: p99 and errors rise for every pod, v1 included (v1 5xx 0.05% to 0.92%, p99 205 ms to 455 ms). That is why v2 looks "only a little worse than v1" at steps 3 and 4: both are being hurt by the same bottleneck. In absolute terms the SLO is already violated: 0.92% errors against 0.1% allowed.\n\nThe decision is to roll back (an automated canary analysis would have stopped at step 3) and to fix v2\'s database access before trying again. Raising the pool maximum or promoting would turn a partial degradation into a total outage at 100%.',
    productionImplications:
      'Judge a canary against the SLO and against resource saturation signals, not only against the control group. Add shared-resource panels to the release dashboard (connections, queue depth, CPU of the database, thread pools) and gate promotion on them. Pick steps small enough that a shared resource shows a trend before it saturates: here the first two steps already predicted the limit. Keep rollback fast and rehearsed, since the cost of each extra minute at 50% is paid by users of both versions. After the rollback, reproduce the connection use of v2 under load before the next attempt.',
    misconceptions: [
      {
        claim: 'If the new version is not worse than the old one in the same time window, it is safe to promote.',
        correction:
          'The comparison assumes independence. With a shared database, pool or cache, both versions are hit by the same saturation, and the control group degrades along with the canary.',
      },
      {
        claim: 'Metrics that degrade for the old version too point to a cause outside the release.',
        correction:
          'Look at when it started and what changed. If the degradation follows the traffic weight of the new version, the release is the cause even in the old version\'s numbers.',
      },
    ],
    modelAnswer:
      'I would roll back. The column that matters is database connections: 41 at 0%, 47, 69, 96 and then 100, which is the maximum, with flat traffic. That is about 1.1 more connections per point of v2 share, so the pool saturates around 54%, and extrapolated to 100% v2 would need around 150 connections against 100. Once the pool is full, errors and latency rise for both versions, which is why v1 looks bad as well and v2 only slightly worse than v1. In absolute terms we are at 0.9% errors against a 0.1% budget and p99 above 400 ms. So I roll back to 0%, find why v2 holds connections 3.7 times longer, and repeat the canary, gating on pool saturation as well as on v1 versus v2.',
    followUps: [
      {
        prompt: 'What would an automated canary analysis need to compare so that it stops this rollout at step 3 without human judgement?',
        difficulty: 'advanced',
        keyPoints: [
          'Absolute SLO thresholds and burn rate, not only a relative comparison between v1 and v2',
          'Shared-resource saturation metrics, such as pool usage near the maximum, with a trend over the steps',
          'A minimum observation time per step, and a rule that a worsening trend at constant traffic aborts the rollout',
        ],
      },
      {
        prompt: 'The same table shows v2 at 25% with 69 connections. What is your estimate of the largest safe canary weight, and what margin do you keep?',
        difficulty: 'expert',
        keyPoints: [
          'Solve 41 + 110 × share ≤ a target below the limit: for 80% usage that is about 35%, for 100% about 54%',
          'Keep headroom for bursts and for other clients of the database, so a target of 70 to 80 connections is more defensible than 100',
          'Re-measure at each step rather than trusting the extrapolation, since queuing makes the curve nonlinear near saturation',
        ],
      },
    ],
    prerequisites: ['Canary release analysis', 'Error budgets and SLOs', 'Shared-resource saturation'],
    versions: [],
    references: [
      {
        title: 'Google SRE Workbook: Canarying Releases',
        url: 'https://sre.google/workbook/canarying-releases/',
        kind: 'book',
      },
      {
        title: 'Google SRE Book: Embracing Risk (error budgets)',
        url: 'https://sre.google/sre-book/embracing-risk/',
        kind: 'book',
      },
    ],
    hints: ['Look at the last column across the steps, not only at the v1 versus v2 columns.', 'What happens to a shared resource when the share of a heavier version grows?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
])
