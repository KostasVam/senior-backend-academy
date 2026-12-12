import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;

public class NativeHog {
    public static void main(String[] args) throws Exception {
        Runtime rt = Runtime.getRuntime();
        System.out.printf("maxHeap=%d MiB%n", rt.maxMemory() / (1 << 20));
        List<Object> keep = new ArrayList<>();
        String mode = args.length > 0 ? args[0] : "direct";
        for (int i = 1; ; i++) {
            if (mode.equals("heap")) keep.add(new byte[16 << 20]);
            else keep.add(ByteBuffer.allocateDirect(16 << 20));
            if (i % 4 == 0) System.out.printf("%s allocated %d MiB%n", mode, i * 16);
            System.out.flush();
            Thread.sleep(20);
        }
    }
}
