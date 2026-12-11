# Part 7.0 experiment: CPU profile of a parsing workload with JFR

Date: 2026-12-11. Gap: `GAP-PERF-CPU-PROFILING`. Kind of evidence: **Executed**.

## Environment

| Item | Value |
| --- | --- |
| JDK | Eclipse Temurin `21.0.5+11-LTS` |
| OS | Windows 11, amd64, 6 logical processors |
| Workload | `docs/verification/part7/OrderReport.java`: 50,000 synthetic order lines, parsed and aggregated per customer, 150 rounds |
| Analysis | `docs/verification/part7/summarise.py` over `jfr print --json --stack-depth 64 --events jdk.ExecutionSample` |

## Commands

```
javac OrderReport.java
java -XX:StartFlightRecording=filename=slow.jfr,settings=profile -Xlog:gc:file=gc-slow.log OrderReport slow 150
java -XX:StartFlightRecording=filename=fixed.jfr,settings=profile -Xlog:gc:file=gc-fixed.log OrderReport fixed 150
jfr print --json --stack-depth 64 --events jdk.ExecutionSample slow.jfr > slow-samples.json
python summarise.py slow-samples.json
jfr view allocation-by-class slow.jfr
```

The `slow` variant compiles its regular expression on every call. The `fixed` variant uses a precompiled `static final Pattern`. Nothing else differs.

## Observed output

Program output:

```
mode=slow rounds=150 first=253ms median(second half)=59ms checksum=75000
mode=fixed rounds=150 first=89ms median(second half)=21ms checksum=75000
```

**Slow variant: 516 execution samples**, no stack marked truncated.

Inclusive ("total") samples:

| Method | Samples | Share |
| --- | --- | --- |
| `OrderReport.main` | 516 | 100% |
| `OrderReport.totals` | 516 | 100% |
| `OrderReport.parseSlow` | 427 | 82.8% |
| `Pattern.compile` | 342 | 66.3% |
| `Pattern.expr` | 237 | 45.9% |
| `Pattern.atom` | 121 | 23.4% |
| `HashMap.merge` | 85 | 16.5% |

Self samples:

| Method | Samples | Share |
| --- | --- | --- |
| `Pattern.atom` | 88 | 17.1% |
| `Pattern.compile`, both overloads | 63 | 12.2% |
| `HashMap.hash` | 51 | 9.9% |
| `OrderReport.totals` | 4 | 0.8% |
| `OrderReport.main`, `OrderReport.parseSlow` | 0 | 0% |

Allocation pressure (`jfr view allocation-by-class`):

| Type | Share |
| --- | --- |
| `int[]` | 44.89% |
| `byte[]` | 19.54% |
| `String` | 9.66% |
| `Pattern$Slice` | 6.53% |

GC: 43 pause lines in `gc-slow.log`. An independent re-run without JFR gave 59 (slow) and 14 (fixed): the count depends on heap sizing and on whether JFR runs. `-Xlog` rotates an older log to `.0`; only the current file is counted.

**Fixed variant: 174 execution samples.**

Inclusive samples:

| Method | Samples | Share |
| --- | --- | --- |
| `OrderReport.main` | 174 | 100% |
| `OrderReport.totals` | 173 | 99.4% |
| `OrderReport.parseFast` | 125 | 71.8% |
| `Matcher.matches` | 64 | 36.8% |
| `Pattern.matcher` | 56 | 32.2% |
| `HashMap.merge` | 38 | 21.8% |

`Pattern.compile` does not appear among the top entries. Allocation is led by `int[]` (22.22%) and `Matcher` (21.75%). GC: 15 pause lines in `gc-fixed.log`.

### Note from the independent review

`summarise.py` keys frames by class and method name without the descriptor. The 63 self samples of `Pattern.compile` therefore combine the public `Pattern.compile(String)` (38, 7.4%) and the private `Pattern.compile()` called from the constructor (25, 4.8%); `jfr view hot-methods` lists them separately. The content cites `Pattern.compile(String)` with 38 self samples. Its total of 342 is unaffected, because `compile(String)` is at the root of every compile stack.

### Correction made during the analysis

**The first summary used the default depth.** It was made with `jfr print --json` without `--stack-depth`. By default `jfr print` writes only the top five frames of each stack. Inclusive counts of methods deeper in the stack were therefore too low. For example, it gave `main` 131 samples and `Pattern.compile` 274 (53.1%).

**The corrected summary.** The tables above use `--stack-depth 64` on the same recordings. Self counts are identical in both, because the top frame is always present.

**Effect on the content.** The content cites the corrected figures. The conclusion did not change.

## Interpretation, with its limits

**What the profile shows.**
- Inclusive time points at the cause: `Pattern.compile` and its callees account for two thirds of all samples in the slow run.
- No single self-time entry is large. The top self method, `Pattern.atom` at 17%, is an internal of the compiler. Reading only the self column would not suggest "stop compiling the pattern".

**What changed after the fix.**
- With the pattern compiled once, the median steady round went from 59 ms to 21 ms.
- The GC pause lines went from 43 to 15.
- The remaining time is matching and `HashMap.merge`. `Matcher` allocation now leads the allocation profile, so reusing one `Matcher` is a possible next hypothesis; it was not tried.

**Limits.**
- **Sample counts.** JFR's default sampling interval under the `profile` settings gives only hundreds of samples for a run of this length. Shares are approximate.
- **Sampling scope.** `jdk.ExecutionSample` samples threads running Java code. Threads blocked or waiting are not sampled by it. `jdk.NativeMethodSample` covers threads in native code, including blocking native I/O; monitor and park waits are covered by the blocking events. JDK 21 takes at most five Java-thread samples per period.
- **Timings.** They come from one machine and one run each, with no attempt to control CPU frequency or background load. They show the direction and rough size of the effect, not a benchmark result.
- **Paths, not a flame graph.** The "paths" summary in `summarise.py` cuts stacks to four frames, so it is a text approximation of a flame graph.

## Sources consulted

| # | Source | Section | Version |
| --- | --- | --- | --- |
| S1 | JDK 21 `jfr` tool documentation (https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html) | `print`, `view` | 21 |
| S2 | `java` launcher documentation (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html) | `-XX:StartFlightRecording`, `-Xlog` | 21 |
| S3 | `java.util.regex.Pattern` API (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/regex/Pattern.html) | Class description: instances are immutable and safe for use by multiple concurrent threads | 21 |
