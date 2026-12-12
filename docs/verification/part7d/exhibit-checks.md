# Exhibit arithmetic checks (Part 7D, P7D.1)

Script: [`exhibit_checks.py`](exhibit_checks.py). Run with `python docs/verification/part7d/exhibit_checks.py` (Python 3.11.2, standard library only) on 2026-12-12.

It checks the fictional numbers used in:

- `java-runtime-019`: means, sample standard deviations, Welch standard error, t and a rough 95% interval
  (t critical value 2.306 for df 8 from a t table, used for df 7.8; scipy was not available, so the interval is approximate);
- lesson `performance-investigation-method`, worked example `bottleneck-shift`: Little's law and database CPU;
- lesson `performance-latency-attribution`: span ends, sum of child spans, critical path and shares;
- `sre-observability-011`: the search trace before and after caching the index call;
- `sre-observability-010`: curl phases from cumulative timings and the server-side span arithmetic.

A rough power estimate for `java-runtime-019` (pooled SD 2.03 us, difference 2.2 us, two-sided 5%, 80% power):
2 x (1.96 + 0.84)^2 x 2.03^2 / 2.2^2 = 13.4, so about 14 forks per build.

## Output

```
main: n=5 mean=43.82 sd=2.18 min=41.8 max=47.1 range=5.3 cv=5.0%
pr: n=5 mean=46.02 sd=1.87 min=43.4 max=48.3 range=4.9 cv=4.1%
main again (A/A): n=5 mean=44.44 sd=1.81 min=42.6 max=46.7 range=4.1 cv=4.1%
pr vs main: diff=2.20 us (5.0%)
A/A vs main: diff=0.62 us (1.4%)
Welch: se=1.29 t=1.71 df=7.8
95% CI of the difference (t=2.306, df~8): -0.76 .. 5.16 us
forks of pr slower than slowest main fork: 1
forks of pr faster than mean of main: 1

A gateway client: start=0 dur=850 end=850
B checkout server: start=120 dur=722 end=842
C auth.verify: start=124 dur=40 end=164
D pricing.quote: start=166 dur=210 end=376
E inventory.reserve: start=166 dur=95 end=261
F loyalty.points: start=166 dur=340 end=506
G connection acquire: start=508 dur=290 end=798
H INSERT orders: start=798 dur=24 end=822
I send order-placed: start=824 dur=6 end=830
sum of child spans of B: 1005
critical-path child spans: 700 ; B duration: 722 ; B time outside children: 22
before B starts (queueing): 120
after B ends: 8
  queueing: 120 ms = 14.1% of 850
  loyalty: 340 ms = 40.0% of 850
  pool wait: 290 ms = 34.1% of 850
  INSERT: 24 ms = 2.8% of 850
loyalty cut to 0 -> parallel group becomes pricing 210, saving 130

search trace total before: 620 after caching index.query: 540 saving: 80

DNS 312 ms
TCP connect 22 ms
TLS 68 ms
pretransfer 1 ms
wait for first byte 548 ms
body 7 ms
ingress-proxy server: start=0 dur=541 end=541
proxy upstream request: start=170 dur=369 end=539
statements-service server: start=176 dur=358 end=534
SELECT statements: start=182 dur=41 end=223
accounts.get: start=225 dur=88 end=313
fx-rates.get: start=225 dur=64 end=289
render statement: start=315 dur=215 end=530
service span 358 critical children 344 uninstrumented in service 14
proxy before upstream request 170 ; network+proxy overhead in TTFB 7

before: pool=10 rate=400/s hold=25 ms busy=10.0 (100% of pool) db cpu=2.40 cores (60.0% of 4)
after: pool=20 rate=610/s hold=31 ms busy=18.9 (95% of pool) db cpu=3.66 cores (91.5% of 4)
db cpu ceiling at 100%: 667 req/s
```
