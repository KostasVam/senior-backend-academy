import java.lang.management.*;
import java.lang.ref.WeakReference;
import java.util.*;

/** Reachability, heap used vs committed vs OS working set. Run with -Xms64m -Xmx1g -XX:NativeMemoryTracking=summary. */
public class MemDemo {
    static final List<byte[]> LEAK = new ArrayList<>();   // static root: keeps objects alive
    static WeakReference<byte[]> probe;

    static void frameThatReturns() {
        List<byte[]> local = new ArrayList<>();           // referenced only from this frame
        for (int i = 0; i < 200; i++) local.add(new byte[1 << 20]);   // 200 MiB
        probe = new WeakReference<>(local.get(0));
    }
    static void leakToStatic() { for (int i = 0; i < 200; i++) LEAK.add(new byte[1 << 20]); }

    static long ws() throws Exception {
        long pid = ProcessHandle.current().pid();
        Process p = new ProcessBuilder("powershell", "-NoProfile", "-Command", "(Get-Process -Id " + pid + ").WorkingSet64").start();
        String o = new String(p.getInputStream().readAllBytes()).trim(); p.waitFor();
        return Long.parseLong(o);
    }
    static String nmt(String key) throws Exception {
        long pid = ProcessHandle.current().pid();
        Process p = new ProcessBuilder(System.getProperty("java.home") + "/bin/jcmd", "" + pid, "VM.native_memory", "summary").start();
        String o = new String(p.getInputStream().readAllBytes()); p.waitFor();
        for (String l : o.split("\n")) if (l.trim().startsWith(key)) return l.trim().replaceAll("\s+", " ");
        return "?";
    }
    static void row(String phase) throws Exception {
        MemoryUsage h = ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();
        System.out.printf("%-34s heap used=%4d MiB committed=%4d MiB | OS working set=%4d MiB | probe %s%n", phase,
            h.getUsed() >> 20, h.getCommitted() >> 20, ws() >> 20, probe == null ? "-" : (probe.get() == null ? "collected" : "alive"));
    }
    public static void main(String[] a) throws Exception {
        System.out.println(System.getProperty("java.vm.name") + " " + System.getProperty("java.runtime.version") + " " + ManagementFactory.getRuntimeMXBean().getInputArguments());
        row("0 start");
        frameThatReturns();
        row("1 after frame returned, no GC");
        System.gc();
        row("2 after System.gc() (unreachable)");
        leakToStatic();
        row("3 200 MiB held by static list");
        System.gc();
        row("4 after System.gc() (reachable)");
        System.out.println("   NMT: " + nmt("Java Heap") + " ; " + nmt("Total:"));
        LEAK.clear();
        System.gc();
        row("5 static list cleared + GC");
        System.out.println("   NMT: " + nmt("Java Heap") + " ; " + nmt("Total:"));
    }
}
