import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A bounded synthetic workload for the CPU profiling lesson. It parses order lines and
 * aggregates totals per customer. The parsing compiles its regular expression on every call,
 * which is the deliberate hot spot. Run with "fixed" as the first argument to use a precompiled
 * pattern instead. Synthetic data only; runs for a fixed number of rounds.
 */
public final class OrderReport {
  private static final Pattern LINE = Pattern.compile("order=(\\d+);customer=(c\\d+);amount=(\\d+)\\.(\\d{2})");

  record Order(long id, String customer, long cents) {}

  static Order parseSlow(String line) {
    Matcher m = Pattern.compile("order=(\\d+);customer=(c\\d+);amount=(\\d+)\\.(\\d{2})").matcher(line);
    if (!m.matches()) throw new IllegalArgumentException(line);
    return new Order(Long.parseLong(m.group(1)), m.group(2), Long.parseLong(m.group(3)) * 100 + Long.parseLong(m.group(4)));
  }

  static Order parseFast(String line) {
    Matcher m = LINE.matcher(line);
    if (!m.matches()) throw new IllegalArgumentException(line);
    return new Order(Long.parseLong(m.group(1)), m.group(2), Long.parseLong(m.group(3)) * 100 + Long.parseLong(m.group(4)));
  }

  static Map<String, Long> totals(List<String> lines, boolean fixed) {
    Map<String, Long> out = new HashMap<>();
    for (String line : lines) {
      Order o = fixed ? parseFast(line) : parseSlow(line);
      out.merge(o.customer(), o.cents(), Long::sum);
    }
    return out;
  }

  public static void main(String[] args) {
    boolean fixed = args.length > 0 && args[0].equals("fixed");
    int rounds = args.length > 1 ? Integer.parseInt(args[1]) : 40;
    Random random = new Random(42);
    List<String> lines = new ArrayList<>();
    for (int i = 0; i < 50_000; i++) {
      lines.add("order=" + i + ";customer=c" + random.nextInt(500) + ";amount=" + random.nextInt(1000) + "." + String.format("%02d", random.nextInt(100)));
    }
    long checksum = 0;
    long[] times = new long[rounds];
    for (int r = 0; r < rounds; r++) {
      long t0 = System.nanoTime();
      checksum += totals(lines, fixed).size();
      times[r] = System.nanoTime() - t0;
    }
    List<Long> steady = new ArrayList<>();
    for (int r = rounds / 2; r < rounds; r++) steady.add(times[r] / 1_000_000);
    steady.sort(Long::compare);
    System.out.printf("mode=%s rounds=%d first=%dms median(second half)=%dms checksum=%d%n",
        fixed ? "fixed" : "slow", rounds, times[0] / 1_000_000, steady.get(steady.size() / 2), checksum);
  }
}
