public class DirectDefault {
    public static void main(String[] a) {
        System.out.printf("Runtime.maxMemory=%d MiB%n", Runtime.getRuntime().maxMemory() >> 20);
        System.out.printf("VM.maxDirectMemory=%d MiB%n", jdk.internal.misc.VM.maxDirectMemory() >> 20);
    }
}
