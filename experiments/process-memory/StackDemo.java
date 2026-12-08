public class StackDemo {
    static int depth;
    static void recurse() { depth++; recurse(); }
    public static void main(String[] a) {
        try { recurse(); } catch (StackOverflowError e) { System.out.println("StackOverflowError at depth " + depth + " (heap free: " + (Runtime.getRuntime().freeMemory() >> 20) + " MiB)"); }
        depth = 0;
        try { recurse(); } catch (StackOverflowError e) { System.out.println("caught and recovered; main continues; second run depth " + depth); }
    }
}
