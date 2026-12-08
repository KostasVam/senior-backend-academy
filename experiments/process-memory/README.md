# Process memory on a real JVM

Versions: OpenJDK 64-Bit Server VM Temurin 17.0.15+6, Windows 11 (10.0.22000). Not Linux: the "OS working set" is `WorkingSet64` from PowerShell `Get-Process` (pages currently resident in RAM), not Linux RSS. Windows also keeps a separate "committed" (private bytes) figure that has no counterpart in the visualizer.

Commands (from this directory, JDK 17 on PATH):
```
javac MemDemo.java StackDemo.java
java -Xms64m -Xmx1g -XX:+UseG1GC       -XX:NativeMemoryTracking=summary MemDemo   # also SerialGC, ParallelGC
java -Xss256k -Xmx1g -Xint StackDemo                                                # also 512k, 1m
```
Output: `output.txt`, `stack-output.txt`. `MemDemo` allocates 200 x 1 MiB arrays in a method that returns (only a frame local refers to them), then in a static list (a leak), reading heap used/committed from `MemoryMXBean`, the working set from PowerShell and a `WeakReference` as a reachability probe.

| Visualizer claim | Result |
|---|---|
| Object stays in memory after its frame is popped until the collector runs | Matched: after `frameThatReturns()` the probe was `alive` and heap used was 200-400 MiB; after `System.gc()` the probe was `collected`, used fell to 1-2 MiB. |
| A reference keeps an object alive (escape / static root) | Matched: with a 200 MiB static list `System.gc()` left used unchanged (about 200 MiB; G1 shows 401 because 1 MiB arrays are humongous objects occupying 2 MiB of regions). Static fields are a root the visualizer does not model. |
| Freed objects do not by themselves shrink resident memory | Depends on the collector. SerialGC: matched exactly (committed 241 MiB and working set 268 MiB unchanged after GC freed everything). ParallelGC: partial shrink (committed 211 to 119 MiB). G1 (JDK 17 default): after a full GC committed went 669 to 64 MiB and working set 266 to 74 MiB, so resident memory did drop. The entry already says real JVMs differ; its explanation now quotes these numbers. |
| Fixed stack overflows after bounded depth regardless of free heap | Matched: depth 2422 / 5421 / 11373 for -Xss256k / 512k / 1m with ~510 MiB heap free; the error is catchable and main continues. Frame size is about 90 bytes here, not the visualizer's 1 KiB (teaching scale). |

Limits: one machine, one JDK; no Linux RSS, no container cgroup accounting, no JIT liveness test (a compiled method may let an object die before its frame is popped), no jcmd `GC.heap_info` capture (MemoryMXBean used instead); the NMT "Java Heap" line was not parsed by the script (only totals are shown).
