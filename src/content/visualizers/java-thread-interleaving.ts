import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'java-thread-interleaving',
  title: 'Java thread interleaving: lost increments, monitors, CAS and deadlock',
  area: 'backend',
  summary:
    'Step two Java threads one small step at a time over shared fields. See how count++ loses an update, how synchronized and compareAndSet prevent it, why check-then-act constructs twice, and how two monitors in opposite order deadlock for good.',
  objectives: [
    { concept: 'shared-mutable-state', objective: 'shared-state-race-recognition' },
    { concept: 'synchronization', objective: 'sync-critical-sections' },
    { concept: 'deadlock', objective: 'dl-conditions' },
    { concept: 'deadlock', objective: 'dl-diagnose' },
    { concept: 'thread', objective: 'thread-dump-states' },
  ],
  level: 3,
  minutes: 12,
  prerequisites: ['thread'],
  learn: [
    'Why count++ is a read, an add and a write, and which interleavings lose an increment.',
    'How a monitor (synchronized) makes other threads that use the same monitor BLOCKED until it is released.',
    'How a compareAndSet loop refuses a write based on a stale read and retries instead of locking.',
    'Why check-then-act needs the check and the act under one lock.',
    'Why two monitors taken in opposite order deadlock, and that the JVM does not break a monitor deadlock, although tools can detect one.',
  ],
  assumptions: [
    'Two platform threads share the fields shown; the scheduler may switch between them after any step.',
    'Each scenario shows one possible interleaving; the sandbox lets you choose others.',
  ],
  simplifications: [
    'Execution is sequentially consistent: every write is visible to the other thread at once and in program order. The Java Memory Model permits more outcomes for code without a happens-before relation, such as stale reads and reordering, so a run that looks correct here does not make racy code correct.',
    'The steps are a hand-written breakdown of each line, close to the bytecode; the JIT compiler may combine, reorder or remove them in ways that are legal under the memory model.',
    'Java does not guarantee that monitor entry is fair, and the model does not choose for you: after a release, the next step decides which thread enters.',
    'Object construction is one step; partially constructed objects, which unsafe publication can expose, are not shown.',
    'volatile, final fields, wait, notify, ReentrantLock, tryLock, thread start and join, and timeouts are not modelled.',
  ],
  versions:
    'Outcomes checked on OpenJDK 17.0.15: lost plain increments, exact synchronized and CAS counts, double construction without a lock, and a monitor deadlock still unresolved after 3 s.',
  scenarios: [
    'lost-increment',
    'synchronized-increment',
    'cas-retry',
    'lazy-init-race',
    'lazy-init-synchronized',
    'monitor-deadlock',
    'monitor-same-order',
  ],
  predictions: [
    {
      id: 'lost-count',
      scenario: 'lost-increment',
      beforeStep: 5,
      prompt:
        'A and B both read count = 0. A has written 1. B has computed 1 in its register and now writes it. What is count afterwards?',
      options: [
        { id: '1', text: '1' },
        { id: '2', text: '2' },
      ],
      answer: '1',
      explanation:
        'B computed its value from the 0 it read before A wrote, so it writes 1 over A’s 1. Two increments ran and one was lost; the answer 2 would need B to read A’s write, which it did not. Under load this happens often enough to see: in one test run, two threads doing five million increments each ended at 9,998,207 instead of 10,000,000.',
    },
    {
      id: 'blocked-or-not',
      scenario: 'synchronized-increment',
      beforeStep: 2,
      prompt:
        'A is inside synchronized (lock) and has read count. B now tries to enter synchronized (lock). What happens to B?',
      options: [
        { id: 'blocked', text: 'B becomes BLOCKED until A leaves the monitor.' },
        { id: 'runs', text: 'B enters too, because A is only reading.' },
      ],
      answer: 'blocked',
      explanation:
        'Only one thread at a time holds a monitor, whatever it does inside. B stays BLOCKED, and a thread dump would show it waiting to lock the monitor A owns. A monitor is exclusive, not a read-write lock: it does not matter that A has only read so far.',
    },
    {
      id: 'cas-outcome',
      scenario: 'cas-retry',
      beforeStep: 4,
      prompt: 'B read count = 0, but A has since changed it to 1. B now calls compareAndSet(0, 1). What happens?',
      options: [
        { id: 'succeeds', text: 'It succeeds and count becomes 1 again.' },
        { id: 'fails', text: 'It fails, writes nothing, and B loops to read again.' },
      ],
      answer: 'fails',
      explanation:
        'compareAndSet writes only if the field still holds the expected value, as one indivisible step. B’s read is stale, so the write is refused and the loop retries with the current value. Succeeding would be a lost update: count would become 1 again and A’s increment would vanish. The compare is what makes it safe, not the write itself.',
    },
    {
      id: 'helpers-made',
      scenario: 'lazy-init-race',
      beforeStep: 5,
      prompt:
        'Both threads saw instance == null. A has constructed Helper #1. How many Helpers exist after B’s next step?',
      options: [
        { id: '1', text: 'One: B sees A’s Helper and reuses it.' },
        { id: '2', text: 'Two: B already decided to construct.' },
      ],
      answer: '2',
      explanation:
        'B checked before A assigned the field, and does not check again, so it cannot see A’s Helper: its null is stale. The check and the act must be one atomic unit, for example under one monitor, or replaced by a holder class or an enum singleton.',
    },
    {
      id: 'deadlock-outcome',
      scenario: 'monitor-deadlock',
      beforeStep: 3,
      prompt:
        'A holds accountA and is BLOCKED on accountB, which B holds. B now tries to enter accountA. What happens next?',
      options: [
        { id: 'resolved', text: 'The JVM detects the cycle and throws an exception in one thread.' },
        { id: 'stuck', text: 'Both threads stay BLOCKED for good.' },
      ],
      answer: 'stuck',
      explanation:
        'Unlike a database, which aborts a victim, the JVM does not throw an exception or interrupt a thread to break a monitor deadlock, and a BLOCKED thread waits without a timeout. Tools can report it (a thread dump prints "Found one Java-level deadlock", and ThreadMXBean.findDeadlockedThreads returns the threads), and the threads stay stuck unless something outside them intervenes, usually a restart. Prevent it with a global lock order.',
    },
  ],
  checks: ['concurrency-jmm-002', 'concurrency-locks-005', 'concurrency-locks-001'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-hikari-pool-exhaustion',
      why: 'Read the thread-dump summary as you read thread states here: group the threads by state and top frame and ask what each group holds and what it waits for. These waiters are parked, not BLOCKED on a monitor as in the simulation, so also compare the counts with the pool metrics.',
    },
  ],
  references: [
    {
      title: 'The Java Language Specification, Java SE 21: 17.4 Memory Model',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.4',
      kind: 'spec',
    },
    {
      title: 'The Java Tutorials: Thread Interference',
      url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/interfere.html',
      kind: 'official',
    },
    {
      title: 'The Java Tutorials: Deadlock',
      url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/deadlock.html',
      kind: 'official',
    },
    {
      title: 'AtomicInteger (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/AtomicInteger.html',
      kind: 'official',
    },
    {
      title: 'ThreadMXBean (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html',
      kind: 'official',
    },
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation'],
    fingerprint: 'c5810316076c6b9e',
    limitations:
      "2026-12-08: the transfer applications and the added sync-critical-sections objective were revised and checked by a separate model review; no human review. 2026-12-07: checked against JLS SE 21 chapter 17, the Java Tutorials, javadocs and a recorded OpenJDK 17.0.15 experiment; memory-model outcomes beyond the sequentially consistent model were not tested.",
  },
})
