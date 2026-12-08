// TCP proxy 19092 -> 9092 that swallows the response to the first Produce request after /tmp/dropped is removed (api key 0): the broker
// writes the record, the producer never hears back. Frames: 4-byte length + payload; request payload starts with the api key.
import java.io.*;
import java.net.*;
import java.util.concurrent.*;

public class DropProxy {

  public static void main(String[] a) throws Exception {
    ServerSocket ss = new ServerSocket(19092);
    while (true) {
      Socket c = ss.accept();
      Socket b = new Socket("127.0.0.1", 9092);
      BlockingQueue<Integer> keys = new LinkedBlockingQueue<>();
      new Thread(() -> pipe(c, b, keys, true)).start();
      new Thread(() -> pipe(b, c, keys, false)).start();
    }
  }
  static void pipe(Socket from, Socket to, BlockingQueue<Integer> keys, boolean request) {
    try {
      DataInputStream in = new DataInputStream(from.getInputStream());
      OutputStream out = to.getOutputStream();
      while (true) {
        int len = in.readInt();
        byte[] f = new byte[len];
        in.readFully(f);
        if (request) keys.add(((f[0] & 0xff) << 8) | (f[1] & 0xff));
        else {
          int key = keys.take();
          if (key == 0 && !new File("/tmp/dropped").exists()) { new File("/tmp/dropped").createNewFile(); System.out.println("PROXY: dropped the response to the first Produce request"); continue; }
        }
        out.write(new byte[] {(byte) (len >> 24), (byte) (len >> 16), (byte) (len >> 8), (byte) len});
        out.write(f);
        out.flush();
      }
    } catch (Exception e) { try { from.close(); to.close(); } catch (Exception x) {} }
  }
}
