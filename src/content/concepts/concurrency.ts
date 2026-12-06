import { defineConcepts } from '@/content/define'

export default defineConcepts('concurrency', [
  {
    id: 'concept-concurrency-happens-before',
    subtopic: 'memory-model',
    front: 'What does "A happens-before B" mean in the Java Memory Model?',
    back: 'B is guaranteed to see the effects of A. It is a visibility guarantee, not a statement about clock time. Edges come from program order within a thread, unlock then lock of the same monitor, a volatile write then a read of that field, `start()`, `join()`, and the `java.util.concurrent` handoffs. A write and a read in different threads with no such chain between them form a data race.',
    tags: ['happens-before', 'java-memory-model'],
  },
  {
    id: 'concept-concurrency-reentrantlock-vs-synchronized',
    subtopic: 'locks-atomics',
    front: 'When is `ReentrantLock` worth choosing over `synchronized`?',
    back: 'When you need something `synchronized` cannot do: `tryLock` with or without a timeout, interruptible acquisition, a fairness policy, several `Condition` queues, or locking and unlocking in different methods. Otherwise prefer `synchronized`: it releases automatically, while a `ReentrantLock` must be unlocked in a `finally` block.',
    tags: ['reentrant-lock', 'synchronized'],
  },
  {
    id: 'concept-concurrency-deadlock-livelock-starvation',
    subtopic: 'locks-atomics',
    front: 'Deadlock, livelock, starvation: what distinguishes them?',
    back: '**Deadlock:** threads wait for each other in a cycle and none runs. **Livelock:** threads keep running and reacting to each other (retrying, backing off) but none makes progress. **Starvation:** the system progresses, but one thread never gets the lock or CPU time it needs, for example under an unfair lock with a steady stream of competitors.',
    tags: ['deadlock', 'livelock', 'starvation'],
  },
  {
    id: 'concept-concurrency-rejection-policies',
    subtopic: 'executors-async',
    front: 'What are the four built-in rejection policies of `ThreadPoolExecutor`?',
    back: '`AbortPolicy` (default): throw `RejectedExecutionException`. `CallerRunsPolicy`: the submitting thread runs the task itself, which slows the submitter down. `DiscardPolicy`: drop the task silently. `DiscardOldestPolicy`: drop the task at the head of the queue and retry the new one. A policy is consulted only when the queue is full and the pool is at its maximum, or after shutdown.',
    tags: ['thread-pool-executor', 'rejection-policy'],
  },
  {
    id: 'concept-concurrency-interruption',
    subtopic: 'executors-async',
    front: 'How does `ExecutorService.shutdownNow()` stop tasks that are already running?',
    back: 'It cannot force them. It interrupts the worker threads and returns the tasks that never started. Interruption is cooperative: blocking methods throw `InterruptedException`, and other code must check `Thread.currentThread().isInterrupted()`. A task that swallows the exception or ignores the flag keeps running. If you catch `InterruptedException` and cannot rethrow it, restore the flag with `Thread.currentThread().interrupt()`.',
    tags: ['interruption', 'shutdown'],
  },
  {
    id: 'concept-concurrency-latch-barrier-semaphore',
    subtopic: 'coordination-virtual-threads',
    front: '`CountDownLatch`, `CyclicBarrier`, `Semaphore`: which one for which job?',
    back: '**CountDownLatch:** one-shot gate; threads wait until a count reaches zero, and it cannot be reset (wait for N start-up tasks). **CyclicBarrier:** a fixed group of threads wait for each other at a common point, and it is reusable round after round. **Semaphore:** a pool of permits limiting how many threads use a resource at once; permits have no owner, so any thread may release one.',
    tags: ['count-down-latch', 'cyclic-barrier', 'semaphore'],
  },
])
