import { defineQuestions } from '@/content/define'

export default defineQuestions('system-design', 'requirements-estimation', [
  {
    id: 'sysdesign-estimation-001',
    tags: ['capacity-estimation', 'peak-traffic'],
    difficulty: 'foundational',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Peak requests per second from a daily volume',
    prompt:
      'A payments API receives **50 million requests per day**. Traffic is not flat: the busiest hour runs at about **3 times** the daily average rate.\n\nEstimate the request rate the system must be sized for at peak, in requests per second.',
    unit: 'requests/second',
    expected: 1736,
    fullWithinPct: 10,
    partialWithinFactor: 1.5,
    explanation:
      'A day has 86,400 seconds, which interviewers expect you to round to about 100,000 for mental arithmetic.\n\n- Average rate: 50,000,000 / 86,400 ≈ 579 requests/second (or about 500 with the rounded day).\n- Peak rate: 579 × 3 ≈ 1,736 requests/second.\n\nAnything between roughly 1,500 and 1,900 shows the right method. What matters is that you size for the peak, not the average, and that you say which multiplier you assumed and why.',
    productionImplications:
      'Capacity planned on the daily average fails every day at the busiest hour. Connection pools, partition counts, autoscaling thresholds and rate limits all have to be derived from peak load plus headroom, and the peak factor should come from real traffic data rather than a guess once the system is live.',
    misconceptions: [
      {
        claim: 'Dividing the daily volume by 86,400 gives the number to size for.',
        correction:
          'That is the average. Real traffic has daily and weekly cycles and bursts, so the design figure is the peak, usually 2 to 10 times the average depending on the product.',
      },
      {
        claim: 'Estimation answers need to be exact.',
        correction:
          'The goal is the right order of magnitude and a visible method. Rounding a day to 100,000 seconds is normal and expected.',
      },
    ],
    modelAnswer:
      'Fifty million a day over about eighty-six thousand seconds is a little under six hundred requests per second on average. Traffic is never flat, so with a peak factor of three I would size for roughly seventeen hundred per second, and I would add headroom on top of that, say design for twenty-five hundred, so one instance failing at peak does not push the rest over. I would also ask whether there are known burst events, such as salary days, because those can exceed the normal daily peak.',
    followUps: [
      {
        prompt: 'How many application instances do you need if one instance handles 200 requests per second at your latency target?',
        difficulty: 'foundational',
        keyPoints: [
          '1,736 / 200 ≈ 9 instances to carry the peak',
          'Add N+1 or N+2 so that a failed or draining instance does not cause overload',
          'Per-instance capacity must be measured at the latency target, not at saturation',
        ],
      },
      {
        prompt: 'The peak factor of 3 came from a guess. How would you replace it with evidence?',
        difficulty: 'intermediate',
        keyPoints: [
          'Use request-rate metrics at one-minute or finer resolution over several weeks',
          'Compare a high percentile of the per-minute rate with the mean',
          'Account for calendar effects such as month end and for retries during incidents',
        ],
      },
    ],
    prerequisites: ['Unit conversion', 'Average versus peak load'],
    versions: [],
    references: [
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
    ],
    hints: ['How many seconds are there in a day?', 'Compute the average rate first, then apply the peak factor.'],
    estimatedSeconds: 120,
    review: { status: 'verified', method: 'reasoning', on: '2026-12-06' },
  },
])
