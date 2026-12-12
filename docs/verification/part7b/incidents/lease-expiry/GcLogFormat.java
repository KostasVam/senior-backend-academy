import java.util.*;
public class GcLogFormat {
  public static void main(String[] a) {
    List<byte[]> live = new ArrayList<>();
    Random r = new Random(1);
    for (int i = 0; i < 400_000; i++) {
      byte[] b = new byte[2048];
      if (live.size() < 108_000) live.add(b); else live.set(r.nextInt(live.size()), b);
    }
    System.out.println("live=" + live.size());
  }
}
