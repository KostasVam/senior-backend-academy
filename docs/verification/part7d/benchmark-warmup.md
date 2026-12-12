# Benchmark warm-up experiment (Part 7D, P7D.1)

Source: [`WarmupBench.java`](WarmupBench.java), next to this file. Used by the lesson
`performance-investigation-method` (diagram `warmup-table` and worked example `fake-improvement`).

## Question

Does a naive single-run timing comparison suggest a speed-up that disappears once warm-up,
repetition and order are controlled?

## Program

- Workload: sum the digits-parsed values of 200,000 random numeric strings (seed 42) held in an `ArrayList<String>`.
- Variant **A** calls `xs.size()` in the loop condition. Variant **B** is the "optimised" rewrite that hoists
  `size()` into a local. Variant **C** is a byte-for-byte copy of A, used as an A/A control (noise floor).
- Every result is added to a checksum that is printed, so the JIT cannot remove the work as dead code.
- `naive AB` / `naive BA`: a fresh JVM times the two variants once each, in the given order.
- `steady`: 200 warm-up rounds of all three variants (discarded), then 60 measured rounds with the order
  rotated every round; nearest-rank percentiles, mean and sample standard deviation per variant.
  All three variants share one JVM, so they share compiled code and profiles.
- `solo A|B|C`: one variant alone in a fresh JVM, 200 warm-up rounds, then 60 measured rounds. Added
  after review finding F3, to measure the variation between JVM launches with one JVM per variant.

## Environment

- Intel Core i5-8600K @ 3.60 GHz, 6 cores, 6 logical processors; 32 GB RAM.
- Windows 11 Pro 10.0.22000, power plan "Balanced"; an ordinary desktop with other programs open (not isolated).
- `openjdk version "21.0.5" 2024-10-15 LTS`, Temurin-21.0.5+11, 64-Bit Server VM, mixed mode, sharing.
- Ergonomic defaults: G1 (`UseG1GC = true`), `MaxHeapSize = 8577351680`, `CICompilerCount = 3`. No JVM flags except `-Xint` where stated.
- Run on 2026-12-12.

## Commands

```bash
J="/c/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot/bin"
"$J/javac" -d out WarmupBench.java
for i in 1 2 3 4 5; do "$J/java" -cp out WarmupBench naive AB; done
for i in 1 2 3 4 5; do "$J/java" -cp out WarmupBench naive BA; done
for i in 1 2 3 4 5; do "$J/java" -cp out WarmupBench steady; done
for o in AB BA AB BA; do "$J/java" -Xint -cp out WarmupBench naive $o; done
# added after review (same machine, same day): one variant per JVM, interleaved
for i in 1 2 3 4 5; do for v in A B C; do "$J/java" -cp out WarmupBench solo $v; done; done
```

## Observed output (copied verbatim)

```
naive AB: A=9.249 ms B=5.964 ms A/B=1.55 checksum=200160151668
naive AB: A=9.113 ms B=5.983 ms A/B=1.52 checksum=200160151668
naive AB: A=9.852 ms B=5.902 ms A/B=1.67 checksum=200160151668
naive AB: A=9.575 ms B=7.106 ms A/B=1.35 checksum=200160151668
naive AB: A=9.111 ms B=5.953 ms A/B=1.53 checksum=200160151668
naive BA: A=7.114 ms B=8.086 ms A/B=0.88 checksum=200160151668
naive BA: A=7.488 ms B=8.277 ms A/B=0.90 checksum=200160151668
naive BA: A=7.160 ms B=8.088 ms A/B=0.89 checksum=200160151668
naive BA: A=7.066 ms B=8.027 ms A/B=0.88 checksum=200160151668
naive BA: A=7.194 ms B=8.166 ms A/B=0.88 checksum=200160151668
steady: warm-up 200 rounds per variant, then 60 measured rounds, order rotating
A: n=60 min=2.436 p10=2.465 median=2.511 p90=2.723 max=3.307 mean=2.565 sd=0.151 (ms)
B: n=60 min=2.291 p10=2.335 median=2.382 p90=2.559 max=4.974 mean=2.483 sd=0.378 (ms)
C (copy of A): n=60 min=2.403 p10=2.470 median=2.513 p90=2.793 max=3.758 mean=2.597 sd=0.233 (ms)
median A/B=1.054 median A/C=0.999 checksum=78062459150520
steady: warm-up 200 rounds per variant, then 60 measured rounds, order rotating
A: n=60 min=2.319 p10=2.388 median=2.446 p90=2.530 max=2.958 mean=2.465 sd=0.108 (ms)
B: n=60 min=2.234 p10=2.281 median=2.314 p90=2.392 max=2.696 mean=2.334 sd=0.076 (ms)
C (copy of A): n=60 min=2.346 p10=2.386 median=2.459 p90=2.542 max=3.073 mean=2.475 sd=0.110 (ms)
median A/B=1.057 median A/C=0.995 checksum=78062459150520
steady: warm-up 200 rounds per variant, then 60 measured rounds, order rotating
A: n=60 min=2.450 p10=2.455 median=2.478 p90=2.730 max=3.148 mean=2.546 sd=0.159 (ms)
B: n=60 min=2.323 p10=2.329 median=2.347 p90=2.466 max=5.077 mean=2.425 sd=0.357 (ms)
C (copy of A): n=60 min=2.464 p10=2.466 median=2.484 p90=2.663 max=4.879 mean=2.583 sd=0.341 (ms)
median A/B=1.056 median A/C=0.998 checksum=78062459150520
steady: warm-up 200 rounds per variant, then 60 measured rounds, order rotating
A: n=60 min=2.373 p10=2.383 median=2.457 p90=2.565 max=3.709 mean=2.488 sd=0.174 (ms)
B: n=60 min=2.278 p10=2.285 median=2.335 p90=2.450 max=12.431 mean=2.525 sd=1.303 (ms)
C (copy of A): n=60 min=2.385 p10=2.391 median=2.467 p90=2.571 max=12.379 mean=2.682 sd=1.321 (ms)
median A/B=1.052 median A/C=0.996 checksum=78062459150520
steady: warm-up 200 rounds per variant, then 60 measured rounds, order rotating
A: n=60 min=2.372 p10=2.381 median=2.433 p90=2.536 max=2.752 mean=2.445 sd=0.069 (ms)
B: n=60 min=2.273 p10=2.278 median=2.301 p90=2.387 max=3.050 mean=2.337 sd=0.118 (ms)
C (copy of A): n=60 min=2.380 p10=2.388 median=2.445 p90=2.523 max=2.626 mean=2.445 sd=0.052 (ms)
median A/B=1.057 median A/C=0.995 checksum=78062459150520
```

With the JIT disabled (`-Xint`):

```
naive AB: A=197.952 ms B=189.121 ms A/B=1.05 checksum=200160151668
naive BA: A=193.959 ms B=209.968 ms A/B=0.92 checksum=200160151668
naive AB: A=188.116 ms B=183.197 ms A/B=1.03 checksum=200160151668
naive BA: A=179.702 ms B=171.937 ms A/B=1.05 checksum=200160151668
```

One variant per JVM (`solo`, five launches per variant, interleaved A, B, C; the header and checksum
lines of each run are omitted, the summary lines are verbatim, in run order):

```
A: n=60 min=2.472 p10=2.480 median=2.543 p90=2.742 max=3.064 mean=2.588 sd=0.127 (ms)
B: n=60 min=2.323 p10=2.332 median=2.356 p90=2.484 max=4.695 mean=2.453 sd=0.338 (ms)
C: n=60 min=2.389 p10=2.448 median=2.464 p90=2.532 max=2.644 mean=2.477 sd=0.041 (ms)
A: n=60 min=2.359 p10=2.381 median=2.432 p90=2.523 max=2.692 mean=2.445 sd=0.070 (ms)
B: n=60 min=2.303 p10=2.324 median=2.361 p90=2.416 max=2.475 mean=2.367 sd=0.041 (ms)
C: n=60 min=2.444 p10=2.457 median=2.499 p90=2.678 max=3.806 mean=2.557 sd=0.193 (ms)
A: n=60 min=2.329 p10=2.373 median=2.430 p90=2.596 max=2.947 mean=2.470 sd=0.125 (ms)
B: n=60 min=2.254 p10=2.272 median=2.332 p90=2.599 max=3.010 mean=2.390 sd=0.139 (ms)
C: n=60 min=2.315 p10=2.346 median=2.394 p90=2.483 max=2.694 mean=2.404 sd=0.062 (ms)
A: n=60 min=2.316 p10=2.334 median=2.371 p90=2.440 max=2.535 mean=2.375 sd=0.043 (ms)
B: n=60 min=2.233 p10=2.246 median=2.277 p90=2.336 max=2.398 mean=2.283 sd=0.036 (ms)
C: n=60 min=2.333 p10=2.345 median=2.377 p90=2.443 max=2.675 mean=2.392 sd=0.061 (ms)
A: n=60 min=2.329 p10=2.340 median=2.375 p90=2.466 max=2.595 mean=2.389 sd=0.050 (ms)
B: n=60 min=2.218 p10=2.253 median=2.282 p90=2.371 max=2.655 mean=2.299 sd=0.069 (ms)
C: n=60 min=2.384 p10=2.425 median=2.453 p90=2.556 max=2.808 mean=2.478 sd=0.072 (ms)
```

Summary of the `solo` medians (computed from the lines above): A 2.371 to 2.543 ms, B 2.277 to 2.361 ms,
C 2.377 to 2.499 ms. Mean of the ten A and C medians 2.434 ms, mean of the five B medians 2.322 ms:
ratio 1.048, B about 4.6 percent faster; Welch t about 4.4. The slowest B launch (2.361) is faster than
the fastest A or C launch (2.371). Identical code (A and C) varies by up to 7.3 percent between launches.

### Independent re-run by the reviewer (not run by the author)

The P7D.1 reviewer re-ran the program on JDK 21.0.5 on what appears to be the same machine, from a
scratchpad copy, and reported (numbers as reported by the reviewer, raw output not reproduced here):

- naive AB, 3 runs: A/B 1.55, 1.57, 1.55;
- naive BA, 3 runs: A/B 0.87, 0.86, 0.85;
- steady, 3 runs: median A/B 1.039, 1.050, 1.040; A/C 0.992 to 0.997;
- a one-variant-per-JVM mode of the reviewer's own (200 warm-up, 60 measured rounds), 4 JVMs per variant:
  medians A 2.370 to 2.492 ms, C 2.359 to 2.477 ms, B 2.279 to 2.379 ms; pooled A and C 2.418 against
  B 2.325, B about 4 percent faster, t about 3.

An earlier run of the first version of the program (A and B only, before the A/A control was added)
gave the same pattern: naive AB 1.46 to 1.58, naive BA 0.24 to 0.96 (one BA run had B = 29.850 ms),
steady median A/B 1.045, 1.054 and 1.049.

## What was observed

1. **Naive, A first:** B looks 1.35 to 1.67 times faster (5 of 5 JVMs).
2. **Naive, B first:** the sign flips: A looks faster, A/B 0.88 to 0.90 (5 of 5 JVMs). The variant that runs
   second benefits from the class loading, interpretation and JIT compilation already done for the first
   (they share `digits`, `ArrayList.get` and `String.charAt`).
3. **Steady state:** every variant takes about 2.3 to 2.5 ms per call, roughly a quarter to two fifths of the
   naive single-call times (5.9 to 9.9 ms), which were mostly measuring warm-up.
4. **The effect does not vanish completely.** After warm-up, B's median is 4.9 to 5.4 percent lower than A's
   in 5 of 5 shared JVMs (median A/B 1.052 to 1.057); with one variant per JVM B is about 4.6 percent
   faster (ratio 1.048); the reviewer's re-run gave 1.039 to 1.050 (shared) and about 4 percent (separate).
   So the hoisted loop *is* slightly faster in this JVM on this machine, by about 4 to 5 percent, not the
   35 to 67 percent the naive comparison suggested, and the naive comparison's sign depended on order.
   **Noise floor:** the A/A control stays within 0.5 percent (A/C 0.995 to 0.999) only *within one JVM*.
   Between JVM launches identical code varied by up to 7.3 percent (solo A and C medians), so the claim
   rests on B being faster in every launch, not on a 0.5 percent floor.
   Why B is faster was **not investigated** (no generated-code inspection);
   it may be a compiled-code difference or a code-layout effect, and should not be generalised.
5. **Means are fragile.** In the fourth steady JVM one round of B and one of C took about 12.4 ms (an
   outlier, cause unknown: GC or OS scheduling), which raised their means and standard deviations but left
   the medians unchanged.
6. **Interpreter only:** with `-Xint` there is no consistent order effect (A/B 0.92 to 1.05 in four JVMs),
   which is consistent with the order effect coming from JIT warm-up. Only four runs; not a rigorous test.

## Limitations

- One machine, one JDK, an unisolated desktop; numbers show direction and size, not a portable result.
- The harness is hand-written, not JMH. It controls warm-up, dead code (checksum), order and separate JVM
  launches; in the `steady` mode the variants share one JVM (profiles and compiled code are not isolated
  per variant), which only the `solo` mode isolates. It does not control CPU frequency scaling, and `System.nanoTime` around a 2.4 ms call has
  negligible resolution error but includes any GC or scheduling pause in that call.
- The only statistical test is a Welch t on the solo medians (t about 4.4, 5 B against 10 A and C launches);
  the evidence is that B was faster in every launch, in both modes and in the reviewer's re-run.
- The reviewer's numbers are as reported by the reviewer; their raw output is not part of this record.
