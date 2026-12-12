import java.io.InputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.List;

/**
 * Part 7B thread-dump evidence: threads blocked in socket reads. A local "partner" server
 * accepts connections and never answers. Two "inventory-client" threads connect and call
 * read() with no read timeout, the way a client without a socket timeout waits on a stalled
 * dependency. Exits by itself after 40 seconds.
 *
 *   java BlockingIo.java      (JDK 21)
 */
public class BlockingIo {
    static final List<Socket> accepted = new ArrayList<>();

    static void serveSilently(ServerSocket server) {
        try {
            while (true) {
                Socket s = server.accept();
                synchronized (accepted) {
                    accepted.add(s); // keep it open, never write
                }
            }
        } catch (Exception e) {
            System.out.println("server stopped: " + e);
        }
    }

    static void fetchStock(int port) {
        try (Socket socket = new Socket(InetAddress.getLoopbackAddress(), port)) {
            socket.getOutputStream().write("GET /stock/42\n".getBytes());
            InputStream in = socket.getInputStream();
            int b = in.read(); // no SO_TIMEOUT: waits as long as the partner stays silent
            System.out.println("read returned " + b);
        } catch (Exception e) {
            System.out.println("client failed: " + e);
        }
    }

    public static void main(String[] args) throws Exception {
        ServerSocket server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
        Thread partner = new Thread(() -> serveSilently(server), "silent-partner");
        partner.setDaemon(true);
        partner.start();
        for (int i = 1; i <= 2; i++) {
            Thread client = new Thread(() -> fetchStock(server.getLocalPort()), "inventory-client-" + i);
            client.setDaemon(true);
            client.start();
        }
        System.out.println("ready pid=" + ProcessHandle.current().pid());
        Thread.sleep(40_000);
        System.exit(0);
    }
}
