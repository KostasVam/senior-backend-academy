# Capacity and queueing: verification record (P7D.1b)

Gap: `GAP-PERF-CAPACITY-COST`. Script: [`capacity_queueing.py`](capacity_queueing.py), Python 3.11.2, standard library only, run on 2026-12-12.

```
python docs/verification/part7d/capacity_queueing.py
```

## What it checks

- **Lesson `performance-capacity-and-headroom`**: the M/M/4 table (segment `utilisation-table`) and the worked example `worked-cut-instances`.
- **`sysdesign-estimation-014`**: the key, the trap answer and the follow-ups.
- **`sysdesign-estimation-015`**: every number in the rubric, the explanation and the follow-ups.
- **`sysdesign-estimation-016`** (Part 4): the request mix of 95% lookups at 5 ms and 5% searches at 200 ms on 8 workers with Poisson arrivals.
  - Its mean is 14.75 ms and its coefficient of variation 2.88; the (1 + CV²)/2 factor is 4.65.
  - It compares the exact M/M/8 figures with a seeded simulation of the mix at 50% and 80% utilisation.
  - It reports the p99 of the lookups alone.

## Model and its assumptions

The model is stated in the lesson as a modelling assumption, not as a property of real services:

- Each instance is an M/M/4 queue: Poisson arrivals, exponential service times with mean 10 ms, 4 workers sharing one queue, first come first served, unlimited queue.
- Part 1 uses closed forms:
  - Erlang C for the probability of waiting;
  - the mean wait C / (cμ − λ);
  - the response-time tail P(T > t) = (1 − C)e^(−μt) + C · P(Exp(cμ − λ) + Exp(μ) > t), whose quantile is found by bisection.
- Part 2 is an independent seeded discrete-event simulation of the same FCFS multi-server queue: seed 7, 2,000,000 arrivals, with the first half discarded as warm-up. It then changes service-time variability at the same mean:
  - deterministic service (CV 0);
  - balanced-means two-phase hyperexponential service (CV 2).
- The Allen–Cunneen approximation, Wq ≈ Wq(M/M/c) · (1 + Cs²) / 2 for Poisson arrivals, is printed for comparison.

## Output (verbatim)

```
Part 1: exact M/M/4 per instance, mean service 10 ms, peak 2,400 req/s
  10 instances:  240.0 req/s each, utilisation 0.600, P(wait) 0.287, mean 11.8 ms, p99 49.8 ms, in system L 2.83
   9 instances:  266.7 req/s each, utilisation 0.667, P(wait) 0.378, mean 12.8 ms, p99 52.7 ms, in system L 3.42
   8 instances:  300.0 req/s each, utilisation 0.750, P(wait) 0.509, mean 15.1 ms, p99 60.1 ms, in system L 4.53
   7 instances:  342.9 req/s each, utilisation 0.857, P(wait) 0.703, mean 22.3 ms, p99 89.1 ms, in system L 7.65
   6 instances:  400.0 req/s each, utilisation 1.000: unstable (queue grows without bound)

Part 2: seeded simulation of one instance (2,000,000 requests, seed 7, second half measured)
  10 instances, exponential (CV 1)      : mean 11.8 ms, p99 50.0 ms
  10 instances, deterministic (CV 0)    : mean 11.0 ms, p99 20.0 ms
  10 instances, hyperexponential (CV 2) : mean 13.7 ms, p99 116.0 ms
  10 instances, approx. mean for Cs^2=0: 10.9 ms
  10 instances, approx. mean for Cs^2=4: 14.5 ms
   7 instances, exponential (CV 1)      : mean 22.3 ms, p99 87.4 ms
   7 instances, deterministic (CV 0)    : mean 16.2 ms, p99 45.2 ms
   7 instances, hyperexponential (CV 2) : mean 38.8 ms, p99 210.4 ms
   7 instances, approx. mean for Cs^2=0: 16.2 ms
   7 instances, approx. mean for Cs^2=4: 40.8 ms

Part 3: question arithmetic
  014 fleet cost per hour 7.20; requests per hour 3,600,000; cost per million 2.0000
  014 trap (peak rate used): 0.6667 per million
  014 follow-up monthly fleet cost 5256; requests per month 2.628 billion
  015 next-year peak 7560 req/s
  015 scale out: usable 225.0/inst, survivors needed 34 (33.60), fleet 51
  015 optimise 30% CPU: capacity 428.6, usable 321.4, survivors 24 (23.52), fleet 36
  015 instance-month 292; avoided 15 instances = 4380/month; break-even 40,000 / 4380 = 9.1 months
  015 N+1 fleet 35; zone sizes 12,12,11; after losing a 12-instance zone 23 left: 328.7 req/s each vs tested 300
  015 cost difference scale-out vs N+1: 4672/month
  015 normal-operation utilisation: scale-out 0.494, N+1 0.720
  015 if only 15% CPU saved: capacity 352.9, usable 264.7, survivors 29 (28.56), fleet 45; avoided 6 = 1752/month; break-even 22.8 months
  015 today's 36 instances carry 5400 req/s within the zone rule
  014 tenant share with 15% of requests at 3x cost: 0.3462
  014 night scale-down average 18 instances: 1.50 per million

Part 4: request mix (95% at 5 ms, 5% at 200 ms) on 8 workers, Poisson arrivals
  mean service 14.8 ms, CV 2.88, CV^2 8.30, Kingman/Allen-Cunneen factor (1+CV^2)/2 = 4.65
  M/M/1 shape: S/(1-rho) at 50% = 2.0 S, at 80% = 5.0 S; rho/(1-rho) 1.0 -> 4.0
  fleet at 80% target vs 50%: 0.625 of the instances (37.5% fewer)
  rho 0.5: 271 req/s; M/M/8 exact mean wait 0.2 ms, p99 response 68.2 ms; Allen-Cunneen mean wait 1.0 ms
    simulated exponential, same mean  : mean response 15.0 ms, p99 68.3 ms
    simulated 95/5 mix                : mean response 15.4 ms, p99 200.0 ms
  rho 0.8: 434 req/s; M/M/8 exact mean wait 4.2 ms, p99 response 76.0 ms; Allen-Cunneen mean wait 19.6 ms
    simulated exponential, same mean  : mean response 19.0 ms, p99 75.8 ms
    simulated 95/5 mix                : mean response 32.6 ms, p99 240.5 ms
  rho 0.5: 95/5 mix simulated mean wait 0.7 ms, p99 of the 5 ms lookups 25.7 ms
  rho 0.8: 95/5 mix simulated mean wait 17.9 ms, p99 of the 5 ms lookups 173.8 ms
  if each kind were exponential: CV 4.20, CV^2 17.60, factor 9.30 (the item states constant times per kind)
```

## Agreement

- **Formula and simulation agree** for the exponential case:
  - means within 0.1 ms;
  - p99 within 0.2 ms at 60% utilisation and 1.7 ms (2%) at 85.7%.

  The 85.7% case converges slowly because successive response times are strongly correlated. The lesson quotes both figures.
- **Little's law** (L = λW) was computed from the model's own mean, so it is a consistency check, not an independent one.
- **The Allen–Cunneen approximation:**
  - it matches the simulated deterministic case (16.2 ms);
  - it overestimates the CV 2 case by about 5% (40.8 ms against 38.8 ms), as expected of an approximation.

- **Part 4, the mix on 8 workers:**
  - The simulated mean wait is 0.7 ms at 50% and 17.9 ms at 80%. Allen–Cunneen predicts 1.0 ms and 19.6 ms, the right size but higher.
  - The lookup p99 rises from 25.7 ms to 173.8 ms.
  - With exponential service of the same mean, the overall p99 moves only from 68.3 ms to 75.8 ms. The overall p99 of the mix (200.0 and 240.5 ms) is dominated by the searches themselves, which is why the item's SLO is on lookups.

## Review corrections (independent reviewer, 2026-12-12)

- **F1, 014:** the factor of three between 2.00 and 0.67 is now attributed to the peak-to-average ratio; the zone reserve is in both figures.
- **F2, 015:** the zone overhead is now Z / (Z − 1), not N / (N − 1).
- **F4, concept:**
  - sysdesign-estimation-006, a Little's law item, is remapped from ch-queueing to ch-headroom (thread and connection limits). The ch-headroom objective now names those limits.
  - The new open item sysdesign-estimation-016 assesses ch-queueing and is used in the lesson.
- **F7, lesson:** the variability sentence now refers to c_a² + c_s², not to "the variability".
- **F8, lesson:** the M/M/c step now describes the wait as the probability of waiting times S / (c(1 − ρ)), not as ρ / (1 − ρ).

## Re-review corrections (2026-12-12)

- **N1, 016:** the prompt now says that each kind of request takes a nearly constant time, which is the case Part 4 simulates (CV 2.88). The rubric line accepts a higher CV if each kind also varies; with exponential times per kind the script gives CV 4.20, CV² 17.60.
- **N2, 016:** the assumptions rubric line and the explanation now state that CPU utilisation is read as worker utilisation, because the requests are CPU-bound.
- **N3, 016:**
  - The explanation now says two-moment approximations are rough for bimodal mixes (Gupta, Harchol-Balter, Dai and Zwart 2009, as cited on the Wikipedia M/G/k page, which is added as a reference).
  - It adds that Allen–Cunneen overestimates the simulated wait at 50% by about 40% (1.0 against 0.7 ms).
- **N5, sysdesign-estimation-003:** a follow-up now writes Z / (Z − 1) for Z zones, and the item is set back to draft.

## Sources checked (fetched 2026-12-12)

- **Google SRE book, chapter 1, Introduction.** Capacity planning needs:
  - an organic demand forecast beyond the acquisition lead time;
  - inorganic demand;
  - regular load testing that maps raw capacity to service capacity.

  The same chapter says utilisation and the provisioning strategy are a very big lever on cost.
- **Google SRE book, chapter 18, Software Engineering in SRE.** N + 2 redundancy appears as an intent level in capacity planning.
- **Google SRE book, chapter 21, Handling Overload.** Measure capacity in resources (for example CPU) rather than queries per second; per-customer limits may sum to more than capacity.
- **Wikipedia, Little's law.** L = λW for a stationary system, independent of the arrival and service distributions and of service order. It does not necessarily apply over finite intervals.
- **Wikipedia, M/M/1 queue.** The assumptions as listed. The mean response time is 1/(μ − λ). The FCFS response time is exponential with rate μ − λ, so p99 = ln(100) / (μ − λ) ≈ 4.6 × the mean.
- **Wikipedia, M/M/c queue.** The Erlang C formula. The FCFS response time is a mixture of an immediate exponential service and an Erlang-distributed wait.
- **Wikipedia, Kingman's formula.** It is an approximation for G/G/1, E[Wq] ≈ (ρ/(1 − ρ)) · ((c_a² + c_s²)/2) · τ, and is described as most accurate near saturation.

## Not verified

- The Allen–Cunneen approximation was not checked against a fetched source. It is a standard textbook approximation, and its use here is confirmed only by the simulation above.
- The Harchol-Balter chapter locators were not re-read.
- All prices (0.30 and 0.40 per instance-hour, 20,000 per engineer-month) are invented planning assumptions and are labelled as such in the items. No vendor price is claimed.
- No real service was load-tested. The M/M/4 numbers describe the model only, and the lesson says so.
