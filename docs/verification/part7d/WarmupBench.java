import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Random;

/**
 * A "fake improvement" that comes from timing without warm-up.
 *
 * Variant A loops with xs.size() in the loop condition. Variant B is the "optimised" rewrite
 * that hoists size() into a local. Variant C is a byte-for-byte copy of A: comparing A with C
 * measures the noise floor (an A/A test), because any difference between them is not caused
 * by the code.
 *
 * Modes:
 *   naive AB      time A once, then B once, in a fresh JVM (the tempting measurement)
 *   naive BA      the same, in the opposite order
 *   steady        warm all three up, then time many rounds in rotating order and report the distribution
 *   solo A|B|C    one variant alone in a fresh JVM: warm up, then time many rounds (one JVM per variant)
 *
 * Usage: javac -d out WarmupBench.java && java -cp out WarmupBench <mode> [AB|BA|A|B|C]
 * Every result is added to a checksum that is printed, so the work cannot be removed as dead code.
 */
public class WarmupBench {
    static final int N = 200_000;

    static List<String> input(long seed) {
        Random r = new Random(seed);
        List<String> xs = new ArrayList<>(N);
        for (int i = 0; i < N; i++) xs.add(Integer.toString(r.nextInt(1_000_000)));
        return xs;
    }

    static long digits(String s) {
        long v = 0;
        for (int i = 0; i < s.length(); i++) v = v * 10 + (s.charAt(i) - '0');
        return v;
    }

    /** Baseline: size() is called on every iteration. */
    static long sumA(List<String> xs) {
        long sum = 0;
        for (int i = 0; i < xs.size(); i++) sum += digits(xs.get(i));
        return sum;
    }

    /** "Optimised": size() hoisted out of the loop. */
    static long sumB(List<String> xs) {
        long sum = 0;
        int n = xs.size();
        for (int i = 0; i < n; i++) sum += digits(xs.get(i));
        return sum;
    }

    /** Control: an exact copy of sumA. */
    static long sumC(List<String> xs) {
        long sum = 0;
        for (int i = 0; i < xs.size(); i++) sum += digits(xs.get(i));
        return sum;
    }

    static long run(int variant, List<String> xs) {
        switch (variant) {
            case 0: return sumA(xs);
            case 1: return sumB(xs);
            default: return sumC(xs);
        }
    }

    static long time(int variant, List<String> xs, long[] sink) {
        long t0 = System.nanoTime();
        long r = run(variant, xs);
        long t1 = System.nanoTime();
        sink[0] += r;
        return t1 - t0;
    }

    static double ms(long nanos) {
        return nanos / 1_000_000.0;
    }

    /** Nearest-rank percentile of a sorted array. */
    static double pct(double[] sorted, double p) {
        int rank = (int) Math.ceil(p / 100.0 * sorted.length);
        return sorted[Math.max(0, rank - 1)];
    }

    static String summary(String name, double[] v) {
        double[] s = v.clone();
        Arrays.sort(s);
        double mean = Arrays.stream(s).average().orElse(0);
        double var = Arrays.stream(s).map(x -> (x - mean) * (x - mean)).sum() / (s.length - 1);
        return String.format(Locale.ROOT, "%s: n=%d min=%.3f p10=%.3f median=%.3f p90=%.3f max=%.3f mean=%.3f sd=%.3f (ms)",
            name, s.length, s[0], pct(s, 10), pct(s, 50), pct(s, 90), s[s.length - 1], mean, Math.sqrt(var));
    }

    static double median(double[] v) {
        double[] s = v.clone();
        Arrays.sort(s);
        return pct(s, 50);
    }

    public static void main(String[] args) {
        String mode = args.length > 0 ? args[0] : "naive";
        List<String> xs = input(42);
        long[] sink = {0};

        if (mode.equals("naive")) {
            boolean aFirst = !(args.length > 1 && args[1].equals("BA"));
            long first = time(aFirst ? 0 : 1, xs, sink);
            long second = time(aFirst ? 1 : 0, xs, sink);
            double a = ms(aFirst ? first : second);
            double b = ms(aFirst ? second : first);
            System.out.printf(Locale.ROOT, "naive %s: A=%.3f ms B=%.3f ms A/B=%.2f checksum=%d%n",
                aFirst ? "AB" : "BA", a, b, a / b, sink[0]);
            return;
        }

        int warmup = 200, rounds = 60;
        if (mode.equals("solo")) {
            // one variant per JVM: no other variant shares this JVM's compiled code or profiles
            int v = "ABC".indexOf(args[1]);
            for (int i = 0; i < warmup; i++) time(v, xs, sink);
            double[] t = new double[rounds];
            for (int i = 0; i < rounds; i++) t[i] = ms(time(v, xs, sink));
            System.out.println("solo " + args[1] + ": warm-up " + warmup + " rounds, then " + rounds + " measured rounds");
            System.out.println(summary(args[1], t));
            System.out.printf(Locale.ROOT, "checksum=%d%n", sink[0]);
            return;
        }
        for (int i = 0; i < warmup; i++)
            for (int v = 0; v < 3; v++) time(v, xs, sink);
        double[][] t = new double[3][rounds];
        for (int i = 0; i < rounds; i++)
            // rotate the order so no variant always runs in the same position
            for (int k = 0; k < 3; k++) {
                int v = (i + k) % 3;
                t[v][i] = ms(time(v, xs, sink));
            }
        System.out.println("steady: warm-up " + warmup + " rounds per variant, then " + rounds + " measured rounds, order rotating");
        System.out.println(summary("A", t[0]));
        System.out.println(summary("B", t[1]));
        System.out.println(summary("C (copy of A)", t[2]));
        System.out.printf(Locale.ROOT, "median A/B=%.3f median A/C=%.3f checksum=%d%n",
            median(t[0]) / median(t[1]), median(t[0]) / median(t[2]), sink[0]);
    }
}
