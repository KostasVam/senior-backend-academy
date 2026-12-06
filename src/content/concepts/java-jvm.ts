import { defineConcepts } from '@/content/define'

export default defineConcepts('java-jvm', [
  {
    id: 'concept-java-type-erasure',
    subtopic: 'language-types',
    front: 'What does type erasure remove, and what can you therefore not write in generic code?',
    back: 'The compiler checks generic types and then erases them: at run time `List<String>` and `List<Integer>` are the same class, and the compiler inserts casts where values are read. So `new T()`, `new T[n]`, `T.class`, `x instanceof List<String>` and two overloads that differ only in type arguments are impossible. Pass a `Class<T>` token or a factory when the type is needed at run time.',
    tags: ['generics', 'type-erasure'],
  },
  {
    id: 'concept-java-finally-return',
    subtopic: 'object-contracts',
    front: 'What happens when a `finally` block executes `return` while an exception is propagating?',
    back: 'The exception is discarded and the method returns normally, with no trace of the failure. A `return` in `finally` also replaces any value returned from the `try` block. Never `return` or `throw` from `finally`; use it only for cleanup.',
    tags: ['exceptions', 'finally'],
  },
  {
    id: 'concept-java-equals-getclass-instanceof',
    subtopic: 'object-contracts',
    front: 'In `equals`, what is the trade-off between comparing with `getClass()` and with `instanceof`?',
    back: '`getClass()` treats a subclass instance as never equal, which keeps `equals` symmetric but breaks for proxies and harmless subclasses (for example Hibernate proxies). `instanceof` accepts subclasses, which stays symmetric only if subclasses do not add state to equality. Making the class `final` or `equals` final removes the dilemma.',
    tags: ['equals', 'inheritance'],
  },
  {
    id: 'concept-java-parent-delegation',
    subtopic: 'jvm-runtime',
    front: 'What is the parent-delegation model of class loading, and what makes two classes "the same" at run time?',
    back: 'A class loader first asks its parent to load a class and defines it itself only if the parent cannot. This keeps core classes unique and stops applications from replacing them. A run-time class is identified by its fully qualified name **and** its defining loader, so the same class file defined by two loaders yields two incompatible types.',
    tags: ['class-loading', 'class-identity'],
  },
  {
    id: 'concept-java-safepoint',
    subtopic: 'jvm-runtime',
    front: 'What is a safepoint, and why can "time to safepoint" hurt latency?',
    back: 'A safepoint is a point where a thread\'s state is fully known to the JVM, so that it can be stopped for operations such as GC pauses, deoptimisation or thread dumps. A stop-the-world operation begins only when **every** Java thread has reached one, so a single thread that is slow to arrive, for example in a long loop without a safepoint poll, delays all the others. `-Xlog:safepoint` shows the time spent reaching and inside safepoints.',
    tags: ['safepoint', 'stop-the-world'],
  },
  {
    id: 'concept-java-generational-hypothesis',
    subtopic: 'gc-diagnostics',
    front: 'What is the weak generational hypothesis, and why does it make young collections cheap?',
    back: 'Most objects die young. A copying young collection touches only the **surviving** objects and reclaims everything else in bulk, so its cost follows the amount of live data, not the amount of garbage. Allocation-heavy code is therefore cheap as long as objects die quickly; the expensive pattern is medium-lived objects that survive long enough to be promoted.',
    tags: ['garbage-collection', 'generations'],
  },
])
