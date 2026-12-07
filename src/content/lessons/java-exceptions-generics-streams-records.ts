import { defineLessons } from '../define'

const md = (...lines: string[]) => lines.join('\n')

/**
 * Java at work (Part 4.1 follow-up): exceptions and failure policy, generics, streams and Optional,
 * records and immutability. Java 17. Every program and every printed output below was run with
 * `java File.java` (JDK 17.0.15). Sources read: JLS 17 sections 4.5, 4.5.1, 4.6, 4.7, 4.10.2, 8.1.1.2, 8.1.6,
 * 8.10, 9.1.1.4, 10.5, 11.1.1, 11.2, 14.20.1 to 14.20.3; JVMS 17 section 4.7.9; Java SE 17 API pages of
 * Throwable, AutoCloseable, Optional, Collectors, java.util.stream (package summary), Field and Record.
 * Every practice step reuses an existing item mapped to one of the four concepts.
 */
export default defineLessons([
  {
    id: 'java-exceptions-generics-streams-records',
    title: 'Java at work: failure policy, generics, streams and Optional, records and immutability',
    objectives: [
      { concept: 'java-exceptions', objective: 'jx-flow' },
      { concept: 'java-exceptions', objective: 'jx-translate' },
      { concept: 'java-exceptions', objective: 'jx-policy' },
      { concept: 'java-generics', objective: 'jg-erasure' },
      { concept: 'java-generics', objective: 'jg-wildcards' },
      { concept: 'java-streams', objective: 'js-pipeline' },
      { concept: 'java-streams', objective: 'js-collect' },
      { concept: 'java-streams', objective: 'js-optional' },
      { concept: 'java-streams', objective: 'js-parallel' },
      { concept: 'java-records-and-immutability', objective: 'jr-records' },
      { concept: 'java-records-and-immutability', objective: 'jr-immutable' },
      { concept: 'java-records-and-immutability', objective: 'jr-modelling' },
    ],
    level: 3,
    prerequisites: [
      'functions-and-control-flow',
      'interfaces-and-contracts',
      'functional-programming-basics',
      'values-references-and-parameter-passing',
    ],
    minutes: 105,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: [
          'functions-and-control-flow',
          'interfaces-and-contracts',
          'functional-programming-basics',
          'values-references-and-parameter-passing',
        ],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: Optional defaults and record equality',
        items: [
          { kind: 'question', id: 'collections-stream-004' },
          { kind: 'question', id: 'java-contracts-005' },
        ],
      },

      // ---------------------------------------------------------------- exceptions
      {
        id: 'exceptions-explained',
        type: 'explanation',
        title: 'Exceptions: what runs, what propagates, and where each failure is handled',
        depths: {
          refresher: md(
            '- **Checked** exceptions (`Exception` subclasses other than `RuntimeException`) must be caught or declared; **unchecked** ones (`RuntimeException`, `Error`) need not be (JLS 11.1.1, 11.2).',
            '- `finally` runs on every path out of the `try`. A `return` or `throw` inside `finally` **replaces** whatever was in flight (JLS 14.20.2).',
            '- try-with-resources closes resources in **reverse** order, **before** any `catch` or `finally` of the same statement runs. An exception from `close` is **suppressed** onto the one already in flight, or becomes the exception if there was none (JLS 14.20.3).',
            '- **Translate** at layer boundaries and keep the original as the **cause**. **Log once**, where the failure is finally handled. Never swallow, never log and rethrow.',
            '- **Policy**: classify each failure (expected outcome, invalid input, transient or permanent infrastructure failure, programming error) and let the class decide the exception type, the HTTP status, the retry and the log level.',
          ),
          foundational: md(
            '**Definition.** An exception is an instance of `Throwable` thrown to abandon the current computation and hand control to the nearest handler. `Throwable` has two subclasses: `Error` (conditions programs are not expected to recover from, such as `OutOfMemoryError`) and `Exception`. Under `Exception`, `RuntimeException` and its subclasses plus the `Error` classes are **unchecked**; every other exception class is **checked** (JLS 11.1.1). The compiler requires that a checked exception which a method can throw is either caught or named in its `throws` clause, and that clause is part of the method contract (JLS 11.2). Unchecked exceptions are exempt because the specification judges that declaring them would add noise without helping correctness.',
            '',
            '**Why it matters.** In a service, every layer can fail, and the same failure can be turned into a wrong status code, a lost root cause, or five log lines for one incident. The rules for what runs and what propagates decide whether resources are released and which exception the caller sees; the translation rules decide whether the on-call engineer can find the real cause.',
            '',
            '**What runs and what propagates.**',
            '',
            '- `try`/`catch`: if the body throws `V` and a `catch` clause accepts it, the leftmost such clause runs; otherwise `V` keeps propagating (JLS 14.20.1).',
            '- `finally` runs when the body completes normally, abruptly, or after a `catch`. If the `finally` block itself completes abruptly (a `return` or a `throw`), that reason wins and the earlier reason, including a thrown exception, is discarded (JLS 14.20.2). A `return` that was already evaluated is not re-evaluated: `return x;` saves the value, and a later `x = 2;` in `finally` does not change it, but for a reference the saved value is the reference, so later mutation of the object shows.',
            '- try-with-resources initialises resources left to right and closes them in the reverse order, and only those that were initialised to non-null. All of that happens **before** the `catch` and `finally` clauses of the same statement. An exception from closing one resource does not stop the others from closing; it is attached to the exception already in flight with `addSuppressed` (read it with `getSuppressed()`), or, if nothing was in flight, it is the exception that propagates (JLS 14.20.3; Throwable API). The first exception is the **primary** one, which is why try-with-resources replaced hand-written `finally { r.close(); }`, where a failing `close` replaces the real error.',
            '',
            '**Translate, keep the cause.** A repository that lets `SQLException` escape ties every caller to JDBC. A repository that replaces it with `new RepositoryException("load failed")` hides what happened. The Throwable API describes the remedy as chained exceptions: throw an exception that fits the layer and pass the original as the **cause** (`new X(message, cause)`), so the stack trace prints a `Caused by:` section. Two further rules: do not **swallow** an exception (an empty `catch`) and do not **log and rethrow**, because every layer that does so adds another log line for the same failure and the incident then shows five errors instead of one.',
            '',
            '**Policy.** Error handling in a service is a design, not a habit. Classify each failure first, because each class needs different handling:',
            '',
            '- an **expected outcome** (account not found, insufficient funds) is part of the domain: a specific exception or result type, mapped to a 404 or 409-style response, counted as a metric, not logged as an error;',
            '- **invalid input** is rejected at the boundary, usually unchecked, mapped to a 400 with a structured body;',
            '- an **infrastructure failure** is translated into the service exception type with the cause chained, and is either **transient** (timeout, connection reset: may be retried if the operation is idempotent) or **permanent** (misconfiguration, constraint violation: never retried);',
            '- a **programming error** (`NullPointerException`, broken invariant) fails fast, is logged with its stack trace, and pages someone; it is not retried and not wrapped into a business error.',
            '',
            'Then decide where each step happens. Translate where a lower-level type would otherwise leak across a layer boundary. Retry in one place (the service or a client wrapper), only for the retryable class. Log and map to a status in one place, the boundary (a global exception handler). Checked or unchecked is a judgement: the JLS says that it is typical to define most new exception classes as checked, to benefit from compile-time checking (JLS 11.1.1), while many services make infrastructure and invalid-input failures unchecked because the caller cannot recover usefully and checked exceptions do not pass through lambdas and the standard functional interfaces. A common compromise is a checked exception, or a result type, for expected business outcomes that the caller must handle, and unchecked exceptions for the rest.',
            '',
            '**Common misconceptions.** "`finally` cannot change the result": a `return` in it can, and it can erase an exception. "try-with-resources closes after `catch`": it closes before. "Wrapping hides the original": not when the cause is passed. "Catch `Exception` once at the top and be done": that treats a 404, a timeout and a bug alike. "Log it and rethrow, to be safe": that is double logging.',
          ),
          mechanism: md(
            '- JLS 14.20.3.1 defines try-with-resources by translation: a local variable for the resource, a `#primaryExc`, a `catch (Throwable t)` that records and rethrows, and a `finally` that closes the resource, calling `#primaryExc.addSuppressed(...)` if closing fails while an exception is in flight. With several resources the translation nests, which is what gives the reverse order.',
            '- `Throwable` can be created in a form that disables suppression (the four-argument protected constructor); `addSuppressed` then does nothing.',
            '- `AutoCloseable.close()` is declared `throws Exception`; the API note advises implementations to release the resource and mark it closed before throwing, and to declare a narrower exception or none.',
            '- The JLS does not mandate a stack trace in every exception, because an exception can be created at one point and thrown at a later one (JLS 14.20.2, note after the example); do not build logic on the trace.',
          ),
          production: md(
            '- Write the policy down as a table: failure class, exception type, HTTP status, log level, retry rule, alert. The table below is a starting point and the thresholds in it are judgement, not specification.',
            '- Put the single log statement in the exception handler, include a correlation id, and log the full chain (`Caused by:` included). Business rejections count in metrics and do not page; infrastructure failures alert by rate.',
            '- Retry only idempotent operations, with a bounded number of attempts and a backoff (see the retries concept), and let a permanent failure surface at once. A payment charge retried without an idempotency key can charge twice.',
          ),
        },
        simplifications: [
          'Exception analysis for lambdas, generic throws clauses (`<X extends Throwable> ... throws X`) and `InterruptedException` handling are not covered.',
          'The classification of failures and the checked-versus-unchecked advice are engineering judgement, not language rules; the JLS rules (kinds, finally, try-with-resources) are stated as such.',
        ],
      },
      {
        id: 'failure-policy-table',
        type: 'diagram',
        title: 'A failure policy: one row per class of failure',
        purpose:
          'Notice that the class of failure, not the layer where it is noticed, decides the exception type, the response, the retry and whether anyone is paged; and that only one place logs.',
        exhibit: {
          id: 'failure-policy',
          kind: 'table',
          title: 'Failure classes and their handling in a payment service (policy sketch)',
          columns: ['Failure class', 'Example', 'Exception type', 'Response', 'Retry', 'Logged and alerted'],
          rows: [
            [
              'Expected outcome',
              'Account not found, limit exceeded',
              'Specific domain exception (or a result type)',
              '404 or 409 with a code',
              'No',
              'Metric only, no error log, no page',
            ],
            [
              'Invalid input',
              'Blank id, negative amount',
              'Unchecked, for example IllegalArgumentException subtype',
              '400 with a structured body',
              'No',
              'Debug or metric',
            ],
            [
              'Transient infrastructure',
              'Connection reset, timeout',
              'Unchecked service exception with the cause, flagged retryable',
              '503',
              'Yes, bounded, only if the operation is idempotent',
              'Once at the boundary, alert on rate',
            ],
            [
              'Permanent infrastructure',
              'Bad credentials, constraint violation',
              'Unchecked service exception with the cause',
              '500 or 503',
              'No',
              'Once at the boundary, alert at once',
            ],
            [
              'Programming error',
              'NullPointerException, broken invariant',
              'Not translated',
              '500',
              'No',
              'Once, with the stack trace, page',
            ],
          ],
          caption: 'Only the boundary handler logs. Lower layers translate and propagate.',
        },
        alt: 'A table with five rows, one per class of failure, and six columns: the failure class, an example, the exception type, the response, whether to retry and what to log. Expected outcomes such as account not found use a specific domain exception, give a 404 or 409 response, are never retried and only count in a metric. Invalid input gives a 400 with a structured body and is not retried. Transient infrastructure failures such as a connection reset become an unchecked service exception with the cause and a retryable flag, give a 503, are retried a bounded number of times only if the operation is idempotent, and are logged once at the boundary with an alert on rate. Permanent infrastructure failures are not retried and alert at once. Programming errors are not translated, give a 500, are logged once with the stack trace and page someone.',
      },
      {
        id: 'trace-policy',
        type: 'worked-example',
        title: 'Worked example: translate, retry and log in the right layers',
        problem:
          'A repository method `load(id)` calls a database that fails with `SQLException` (SQL state 08006, connection failure) for id 42. Id 7 does not exist. A blank id is invalid. Arrange the layers so that: the repository translates and keeps the cause; the service retries only retryable failures; only the boundary logs and chooses the status. Predict the four statuses and the number of log lines for the ids 1, 7, blank and 42.',
        assumptions: [
          'Java 17; the service retries at most 3 times.',
          'Id 1 succeeds, id 7 is an expected outcome (`AccountNotFoundException`, checked), a blank id is invalid input (`InvalidRequestException`, unchecked), id 42 fails with a transient `SQLException`.',
          '`StorageUnavailableException` (unchecked) carries a `retryable` flag and the original exception as its cause.',
        ],
        steps: [
          {
            text: 'In the repository, catch `SQLException` and throw `new StorageUnavailableException("load 42 failed", retryable, e)`, with `retryable` true for SQL state 08006. Do not log.',
            why: 'The caller must not depend on JDBC types, and the cause must survive for the one log line that will be written. The retry decision is made from the failure class, so the flag travels with the exception.',
            code: {
              language: 'java',
              code: md(
                'static String load(String id) throws AccountNotFoundException {',
                '    try {',
                '        return query(id);',
                '    } catch (SQLException e) {',
                '        boolean transientFault = "08006".equals(e.getSQLState());',
                '        throw new StorageUnavailableException("load " + id + " failed", transientFault, e);',
                '    }',
                '}',
              ),
            },
          },
          {
            text: 'In the service, reject a blank id, then loop: call `load`, and on `StorageUnavailableException` retry only if `retryable` is true and fewer than 3 attempts were made; otherwise rethrow the same exception.',
            why: 'Retrying is only safe for transient failures. Expected outcomes and invalid input must pass through at once, and rethrowing the same object keeps the cause chain and does not log.',
            learnerCompletes: true,
            code: {
              language: 'java',
              code: md(
                'if (id.isBlank()) throw new InvalidRequestException("id must not be blank");',
                'for (int attempt = 1; ; attempt++) {',
                '    try {',
                '        return load(id);',
                '    } catch (StorageUnavailableException e) {',
                '        if (!e.retryable || attempt == 3) throw e;',
                '    }',
                '}',
              ),
            },
          },
          {
            text: 'At the boundary, catch each class separately: `AccountNotFoundException` gives 404 and `InvalidRequestException` gives 400, both without an error log; `StorageUnavailableException` writes one log line with its message and cause and gives 503.',
            why: 'This is the single place that decides the response and writes the log, so one failure produces one log line, and an expected outcome does not look like an incident.',
            state: 'id 1 gives 200; id 7 gives 404; blank gives 400; id 42 gives 503 after three attempts.',
          },
          {
            text: 'Count the log lines: only id 42 reached the boundary as an infrastructure failure.',
            why: 'It confirms that the layers below did not log, so the number of lines equals the number of incidents.',
            state:
              'The log holds one line: `ERROR load 42 failed <- caused by java.sql.SQLException: connection reset`.',
          },
        ],
        result:
          'Statuses 200, 404, 400, 503 for ids 1, 7, blank, 42, and exactly one log line, which names the SQL exception as its cause. Verified by running the program under Java 17.0.15.',
        incorrectApproach: {
          approach:
            'In each layer, catch the exception, log it, and rethrow a new exception with only a message: the repository logs the `SQLException` and throws `new RepositoryException("Could not load 42")`, the service logs and rethrows, the controller logs again.',
          whyItFails:
            'Run on the same failure it writes three log lines (repo, service, controller) for one incident, and `e.getCause()` is `null` at the top: the log shows "Could not load 42" and nothing says that the connection was reset. The cause was dropped by the constructor call and the information was spread over lines that no one can correlate.',
        },
        next: { kind: 'question', id: 'java-contracts-006' },
      },
      {
        id: 'guided-translation',
        type: 'guided',
        title: 'Guided practice: find the line that loses the cause',
        item: { kind: 'question', id: 'java-contracts-006' },
        support:
          'Look at what the exception constructor receives. The log statement above it mentions only the message. Ask: when the global handler prints the stack trace of the exception that arrives, what is attached to it? Hints are available.',
      },

      // ---------------------------------------------------------------- generics
      {
        id: 'generics-explained',
        type: 'explanation',
        title: 'Generics: what the compiler guarantees, what erasure removes, and wildcards',
        depths: {
          refresher: md(
            '- Generics give **compile-time** type safety: a `List<Payment>` rejects a `String` and needs no cast on reads.',
            '- The compiler then **erases** type arguments (JLS 4.6): `List<String>` and `List<Integer>` are the same class at run time. So no `new T()`, no `new T[n]`, no `instanceof List<String>`, and an unchecked cast fails only later, at the read.',
            '- **Declarations keep their generic types**: the compiler writes a `Signature` attribute for generic classes, fields, methods and record components, and reflection (`Field.getGenericType()`) returns it. Objects carry nothing.',
            '- Generic types are **invariant** (`List<String>` is not a `List<Object>`); **arrays are covariant** and checked at run time (`ArrayStoreException`).',
            '- **PECS**: a parameter that only produces `T` is `? extends T`; one that only consumes `T` is `? super T`.',
          ),
          foundational: md(
            '**Definition.** A generic class or method has type parameters; a parameterized type such as `List<Payment>` names one parameterization (JLS 4.5). The compiler checks every use against the type arguments, so a `String` cannot go into a `List<Payment>` and reading it needs no cast.',
            '',
            '**Why it matters.** Without generics the container holds `Object` and the cast, and its failure, are at the use site. With generics the mistake is a compile error at the line that makes it. But the guarantee is a compile-time one, and knowing exactly where it stops explains the restrictions you meet daily and the way frameworks such as Jackson or Spring discover types.',
            '',
            '**Erasure.** After type checking, the compiler maps every parameterized type to its raw class and every type variable to its leftmost bound (JLS 4.6). `new ArrayList<String>()` and `new ArrayList<Integer>()` create objects of the same class, and the object records no type argument. Three restrictions follow. A type argument cannot be instantiated: `new T()` does not compile. A type that is not **reifiable** (available at run time: JLS 4.7) cannot be tested: `o instanceof List<String>` is rejected, while `o instanceof List<?>` is fine, because `List<?>` is reifiable. And an array of a non-reifiable element type cannot be created (`new T[3]`, "generic array creation"), because the array needs the element type for its own store check (JLS 10.5). If an **unchecked** cast or a raw type lets a wrong object into a `List<String>` (heap pollution), nothing fails there: the `ClassCastException` appears later, at a read, far from the cause.',
            '',
            '**What reflection can still see.** Erasure removes type arguments from the executed bytecode and from objects, but not from declarations. For every class, interface, constructor, method, field or record component whose declaration uses type variables or parameterized types, the compiler must emit a **`Signature` attribute** (JVMS 4.7.9.1), and the reflection API reads it. For a field declared `private List<Payment> payments;`, `getType()` returns `interface java.util.List`, but `getGenericType()` returns `java.util.List<Gen$Payment>`, and `getActualTypeArguments()[0]` is `Payment` (Field API). That is how a JSON mapper knows what to build for a `List<Payment>` field. It is also why `mapper.readValue(json, List.class)` loses the element type, and why libraries offer a "type token": an anonymous subclass such as `new TypeReference<List<Payment>>() {}` has its generic superclass recorded in a declaration.',
            '',
            '**Wildcards, invariance, PECS.** `List<String>` is not a subtype of `List<Object>`: if it were, a `List<Object>` view could be used to add an `Integer` to a list of strings (JLS 4.10.2 gives the subtype rules for parameterized types, 4.5.1 the wildcards). Arrays took the other road: `String[]` is a subtype of `Object[]` (JLS 4.10.3), so the store `objs[0] = 1` compiles and fails at run time with `ArrayStoreException` (JLS 10.5). Wildcards recover flexibility safely. `Collection<? extends E>` means "a collection of E or of some subtype": you can **read** elements as `E`, but you cannot add to it (the compiler rejects `add`). `Collection<? super E>` means "a collection of E or some supertype": you can **add** an `E`, and reading gives only `Object`. The rule of thumb is **producer extends, consumer super** (PECS; a convention, not in the JLS), and the example in JLS 4.5.1 is the `Collection<? extends E>` parameter of `addAll`. So `copy(Collection<? extends T> src, Collection<? super T> dst)` accepts a `List<CardPayment>` as source and a `List<Object>` as destination, and `sort(Comparator<? super T> order)` lets a `Comparator<Object>` sort a `List<Payment>`. Prefer a wildcard to a generic method when the type parameter appears only once in the signature (the JLS notes this too).',
            '',
            '**Common misconceptions.** "Erasure means there is no generic information at run time": declarations keep it. "A `List<Integer>` is a `List<Number>`": it is not, and `List<? extends Number>` is the type for it. "`? extends` lets me add numbers": it forbids adding. "A raw type is just older syntax": it switches off the checks.',
          ),
          mechanism: md(
            '- `javac` inserts casts where a generic result is used, which is where a polluted list fails. Bridge methods preserve overriding after erasure.',
            '- JVMS 4.7.9: a `Signature` attribute may sit on a class, field, method or record component. The Oracle JVM implementation does not check its well-formedness during class loading or linking; the reflection methods that expose it (`getGenericType`, `getGenericSuperclass`, `toGenericString`) check it (JVMS 4.7.9).',
            '- Tools that strip attributes (some shrinkers and obfuscators) break frameworks that read generic signatures; keep them for such classes.',
          ),
        },
        simplifications: [
          'Type inference, capture conversion, bounded type parameters (`T extends Comparable<T>`) and bridge methods are not covered.',
          'PECS is a mnemonic from practice; the formal rules are the subtyping and containment rules of JLS 4.5.1 and 4.10.2.',
        ],
      },
      {
        id: 'generics-at-runtime-table',
        type: 'diagram',
        title: 'What exists at compile time and at run time for a List<Payment>',
        purpose:
          'Notice that the type argument is present in the declaration and in compile-time checks, and absent from the object and the executed cast-free code; this is why reflection on a field works and reflection on an instance does not.',
        exhibit: {
          id: 'generics-runtime',
          kind: 'table',
          title: 'Where the type argument Payment can be found (Java 17, results of running a demo program)',
          columns: ['Place', 'What you can ask', 'Result'],
          rows: [
            [
              'Compiler',
              'add(new Object()) on a List<Payment>',
              'Compile error: the argument is checked against Payment',
            ],
            ['Field declaration', 'field.getType()', 'interface java.util.List (erased)'],
            [
              'Field declaration',
              'field.getGenericType()',
              'java.util.List<Gen$Payment> (from the Signature attribute)',
            ],
            ['Method declaration', 'method.getGenericReturnType()', 'java.util.List<Gen$Payment>'],
            [
              'Object',
              'new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass()',
              'true: one class, no record of the argument',
            ],
            [
              'Raw access to a polluted list',
              'String s = names.get(0) after an Integer was added',
              'ClassCastException at the read, not at the add',
            ],
          ],
          caption:
            'Each result was produced by running a small program under Java 17.0.15 (the compile error row by javac).',
        },
        alt: 'A table with three columns, place, what you can ask and result. The compiler rejects adding an Object to a List of Payment. A field declaration answers getType with the erased interface java.util.List but answers getGenericType with java.util.List of Payment, read from the Signature attribute. A method declaration reports the generic return type List of Payment. Two objects created as ArrayList of String and ArrayList of Integer have the same class and carry no record of the type argument. A list into which an Integer was inserted through a raw reference fails with a ClassCastException when it is read as a String, not when the Integer was added.',
      },
      {
        id: 'trace-generics',
        type: 'worked-example',
        title: 'Worked example: writing the wildcards for a copy and a sort',
        problem:
          'Write the signatures `copy(src, dst)`, which copies every element of `src` into `dst`, and `sortBy(list, order)`, which sorts a `List<T>` using a comparator. The client code must compile with `Payment` as the element type: `src` is a `List<Payment>`, `dst` is a `List<Object>`, and the comparator is a `Comparator<Object>`.',
        assumptions: [
          'Java 17.',
          '`copy` only reads `src` and only writes `dst`; `sortBy` only passes elements to the comparator.',
        ],
        steps: [
          {
            text: 'Decide which parameter produces elements and which consumes them: `src` produces, `dst` consumes, the comparator consumes (it receives elements).',
            why: 'The role of each parameter, not its type, tells the wildcard: PECS asks only whether the method reads from it or writes into it.',
          },
          {
            text: 'Give the producer `? extends T` and the consumers `? super T`: `static <T> void copy(Collection<? extends T> src, Collection<? super T> dst)` and `static <T> void sortBy(List<T> list, Comparator<? super T> order)`.',
            why: 'A `Collection<? extends T>` can be read as `T`, so any collection of a subtype is acceptable; a `Collection<? super T>` can receive a `T`, so any collection of a supertype is acceptable.',
            learnerCompletes: true,
            code: {
              language: 'java',
              code: md(
                'static <T> void copy(Collection<? extends T> src, Collection<? super T> dst) { dst.addAll(src); }',
                'static <T> void sortBy(List<T> list, Comparator<? super T> order) { list.sort(order); }',
              ),
            },
          },
          {
            text: 'Check the client: `copy(List<Payment>, List<Object>)` infers `T = Payment`; `sortBy(List<Payment>, Comparator<Object>)` also infers `T = Payment`.',
            why: 'Both calls need a subtype relation (`Payment` to `Object`) between the type argument and the actual argument, which is exactly what the two wildcards allow.',
            state: 'Both calls compile. The program prints the copied list and the sorted list.',
          },
        ],
        result:
          'The two signatures above accept every call in the client. Run under Java 17, `copy` produced `[Payment[amountMinor=5], Payment[amountMinor=3]]` and `sortBy` with a comparator declared for a supertype of `Payment` (`Comparator<Record>`, here, which is also accepted) produced `[Payment[amountMinor=3], Payment[amountMinor=5]]`.',
        incorrectApproach: {
          approach:
            'Declare `copy(Collection<T> src, Collection<T> dst)` and `sortBy(List<T> list, Comparator<T> order)` with exact types, because generics are "type safe".',
          whyItFails:
            'Generics are invariant, so a `List<Payment>` is not a `Collection<Object>` and a `Comparator<Object>` is not a `Comparator<Payment>`. `copy(src, dst)` with `T = Payment` rejects `dst`, and with `T = Object` rejects `src`. The exact signature is safe but useless for the client; the wildcards are equally safe and accept it.',
        },
        next: { kind: 'question', id: 'java-lang-002' },
      },

      // ---------------------------------------------------------------- streams
      {
        id: 'streams-explained',
        type: 'explanation',
        title: 'Streams: lazy pipelines, collecting, Optional and parallelism',
        depths: {
          refresher: md(
            '- A stream is a **lazy pipeline**: source, intermediate operations (`filter`, `map`, `sorted`, `limit`), and **one terminal operation** (`collect`, `count`, `forEach`, `findFirst`) that triggers a single pass. A stream cannot be reused after it.',
            '- Elements flow one at a time through consecutive stateless stages; a stateful stage (`sorted`, `distinct`) must see all its input first; **short-circuiting** (`limit`, `findFirst`, `anyMatch`) can stop the work early.',
            '- **Aggregate** with `collect` (`groupingBy`, `toMap`, `joining`). `reduce` is for immutable combining (sums); for a mutable container or a string it is wrong or quadratic.',
            '- `Optional` is a return type for "maybe no result". **`orElse(x)` evaluates `x` always**, because it is an ordinary argument; `orElseGet(supplier)` calls the supplier only when empty.',
            '- A **parallel** stream helps for large, CPU-bound work on a splittable source with stateless, non-interfering operations. Blocking calls and side effects into shared state are the hazards.',
          ),
          foundational: md(
            '**Definition.** A stream (`java.util.stream`) describes a computation over a sequence: a **source** (a collection, `Stream.of`, `IntStream.range`), zero or more **intermediate** operations, and exactly one **terminal** operation. Nothing is computed while the pipeline is built; the terminal operation starts a single traversal, after which the stream is consumed (stream package summary).',
            '',
            '**Why it matters.** Laziness changes what code runs and when, so a lambda with a side effect in `map` or `peek` runs a number of times that depends on the rest of the pipeline. Collecting and Optional are the everyday tools of a service that maps lists of rows to responses; getting `orElse`, `reduce` or `parallel()` wrong costs latency, load or correctness without a compile error.',
            '',
            '**Order of work and short-circuiting.** Each element travels through the stateless stages one after another before the next element is taken, so with `filter` then `map` the log reads `F:pear M:pear F:fig F:plum M:plum`, not all filters first. A **stateful** operation such as `sorted` must receive every element before it can emit any, and a **short-circuiting** operation such as `limit(2)` stops pulling once it has enough: when `Stream.of("pear", "fig", "plum", "kiwi")` was filtered to length 4, mapped to upper case and cut with `limit(2)`, collecting stopped the source after `plum`, so `kiwi` was never examined (run under Java 17.0.15). A terminal operation is **eager**: it completes the traversal before it returns. And a stream is single-use: a second terminal operation throws `IllegalStateException` ("stream has already been operated upon or closed").',
            '',
            '**Collecting.** `reduce` is an **immutable** reduction: each step combines two values into a new value, as for a sum. A **mutable reduction** accumulates into a container, and that is what `collect` is for: a supplier makes a container, an accumulator adds an element, a combiner merges two containers (stream package summary). Two misuses follow. `reduce(new ArrayList<>(), ...)` (or a `StringBuilder` as identity) mutates one shared container and breaks the contract that the identity is an identity for the combiner; it only seems to work sequentially. And `reduce("", (a, b) -> a + b)` is correct but quadratic: step i copies the whole result so far, which for 10,000 strings of 10 characters is 10 x (1 + 2 + ... + 10,000) = 500,050,000 characters copied to build a string of 100,000 (the package summary says the run time is O(n^2) in the number of characters). `Collectors.joining(delimiter, prefix, suffix)` builds the same string with a builder in one pass, in encounter order (Collectors API), so use `joining` (or `String.join`) for strings. The other everyday collectors: `groupingBy(classifier, mapFactory, downstream)` makes a map of groups and reduces each group with a downstream collector (`counting`, `summingLong`, `toSet`); `toMap(key, value, merge, mapFactory)` needs a merge function when keys can repeat, otherwise a duplicate key throws, and the factory chooses the map type, for example `TreeMap::new` for sorted keys.',
            '',
            '**Optional.** `Optional<T>` is meant as a **return type** where "no result" is a normal answer and `null` would be error-prone; a variable of type `Optional` should never itself be `null` (Optional API note). To supply a default there are two methods with different timing. `orElse(T other)` takes a **value**: the expression `loadDefault()` in `opt.orElse(loadDefault())` is an ordinary argument, so Java evaluates it before `orElse` is called, whether or not the Optional is empty. `orElseGet(Supplier)` takes a supplier and calls it only if the Optional is empty. In a test run (Java 17.0.15), with a rate present, `orElse(loadDefault())` still called `loadDefault` (`loads=1`), `orElseGet(Str::loadDefault)` did not (`loads` stayed 1), and with an empty Optional `orElseGet` called it (`loads=2`). When the default is a constant, `orElse` is fine; when it costs a query, a remote call or an allocation, or has an effect, use `orElseGet`.',
            '',
            '**Parallel.** `parallelStream()` splits the source, processes the parts on the common fork-join pool and combines the results. It pays off when the work is **CPU-bound**, the data is **large** enough to cover the splitting cost, the source **splits cheaply** (arrays, `ArrayList`, ranges; not a linked list or a lazily generated stream) and the operations are **stateless** and associative. It hurts when the work **blocks** (a 40 ms remote call per element ties up the few threads of the shared pool for the whole JVM) and it is wrong when the operations have **side effects on shared state**: `parallel().forEach(list::add)` into an `ArrayList` races. In 20 test runs of that code with 100,000 elements on a 6-core machine, most runs ended with the wrong size and some threw an exception (the counts differ from run to run, so do not rely on a particular number); `collect(Collectors.toList())` gives each part its own container and merges them, so it has no such hazard and keeps encounter order. `forEach` on a parallel stream does not respect encounter order; `forEachOrdered` does, at the cost of parallelism.',
            '',
            '**Common misconceptions.** "Streams are faster than loops": they are a different style, and each has overheads. "Each stage finishes before the next one starts": elements flow one by one through stateless stages. "`orElse` is lazy": its argument is not. "`reduce` and `collect` are interchangeable": one combines immutably, the other accumulates into a container. "`.parallel()` is a free speed-up": it needs the conditions above.',
          ),
          mechanism: md(
            '- A pipeline is fused: filter, map and the terminal operation run in one pass over the data with minimal intermediate state, unless a stateful operation forces buffering (package summary, laziness).',
            '- `reduce(identity, accumulator, combiner)`: the identity must satisfy `combiner.apply(identity, u)` equals `u`, and the combiner must be associative and compatible with the accumulator, or a parallel run gives a different answer from a sequential one.',
            '- `unordered()` can make `limit` and `distinct` cheaper in a parallel pipeline, because encounter order no longer has to be preserved.',
            '- Behavioural parameters must be non-interfering (do not modify the source during the traversal) and, in most cases, stateless.',
          ),
          production: md(
            '- Use a stream to describe a transformation; keep I/O and effects at the ends. A `peek` or `map` that logs or counts is a debugging aid, not logic.',
            '- Do not add `.parallel()` to a request handler that calls a remote service per element: the shared pool is sized to the CPU count, so one slow dependency starves every other parallel stream and default-executor task in the process, and per-request fan-out multiplies the load on the dependency. Use a batch endpoint, or bounded concurrency on a dedicated executor with timeouts. Measure before and after.',
            '- Prefer `Collectors.joining` to `reduce` for strings, `groupingBy` with a downstream collector to a hand-built map, and an `orElseGet` to an `orElse` with a method call.',
          ),
        },
        simplifications: [
          '`flatMap`, primitive streams and custom collectors are mentioned only where needed. The conditions under which a parallel stream pays off are rules of thumb; the decision needs measurement.',
          'The quadratic cost of `reduce` with `+` counts copied characters, as the package summary does; the compiler and JIT can change constants but not the growth.',
        ],
      },
      {
        id: 'trace-reduce-and-optional',
        type: 'worked-example',
        title: 'Worked example: build a report line and a rate, without paying twice',
        problem:
          'A handler formats 10,000 order ids (10 characters each) into one string, and resolves a currency rate that is present in a map for "EUR" and absent for "SEK", with a default loader `loadDefault()` that stands for a database call. Choose the code and predict the number of default loads and the characters copied.',
        assumptions: [
          'Java 17.',
          '`loadDefault()` increments a counter and returns "0.00".',
          'The rate lookups are `Optional.ofNullable(rates.get(code))` for "EUR" (present), then "EUR" again, then "SEK".',
        ],
        steps: [
          {
            text: 'For the string, use `ids.stream().collect(Collectors.joining(","))` (or `String.join`), not `reduce("", (a, b) -> a + b)`.',
            why: '`reduce` combines immutably and creates a new `String` at every step, copying everything so far: 10 x (10,000 x 10,001 / 2) = 500,050,000 characters for a 100,000-character result. `joining` appends into one builder.',
            state:
              'The `reduce` version, instrumented, copied 500050000 characters; `joining` produced the same 100000 characters.',
          },
          {
            text: 'For the first lookup, write `rate.orElse(loadDefault())` and count the loads.',
            why: 'The argument `loadDefault()` is evaluated before `orElse` runs, whether or not a value is present. The rate for EUR is present, yet the loader runs.',
            state: 'loads = 1, value 0.25',
          },
          {
            text: 'For the second and third lookups, write `rate.orElseGet(Str::loadDefault)` and count the loads again.',
            why: 'The supplier is called only if the Optional is empty. EUR is present, so it is not called; SEK is absent, so it is.',
            state: 'loads = 1 after the EUR lookup (value 0.25), loads = 2 after the SEK lookup (value 0.00).',
            learnerCompletes: true,
          },
        ],
        result:
          'Two loads in total, of which the first was wasted, and 500,050,000 characters copied by the reduction against one pass for `joining`. Verified by running the program under Java 17.0.15.',
        incorrectApproach: {
          approach:
            'Treat `orElse(loadDefault())` as "load the default only when needed", and reduce strings with `+` because it reads like a sum.',
          whyItFails:
            '`orElse` takes a value, so the loader runs on every call, including the calls with a present rate, which on a real database means one extra query per request. The reduction is correct for ten ids and quadratic for ten thousand, so the test with a few ids passes and production latency grows with the square of the size.',
        },
        next: { kind: 'question', id: 'collections-stream-003' },
      },

      // ---------------------------------------------------------------- records
      {
        id: 'records-explained',
        type: 'explanation',
        title: 'Records, immutable classes, and modelling a closed set of outcomes',
        depths: {
          refresher: md(
            '- A **record** is an implicitly `final` carrier: private final component fields, public accessors, and `equals`, `hashCode`, `toString` derived from all components (JLS 8.10.3). It cannot declare instance fields or extend a class.',
            '- It is **shallowly immutable**: the references are final, the objects they point to are not. An array or a mutable list component can still change, and array components compare by identity.',
            '- A **compact constructor** validates or normalises the parameters; the fields are assigned afterwards from the (possibly reassigned) parameters (JLS 8.10.4.2). Copy mutable inputs there (`List.copyOf`).',
            '- A truly **immutable class** is final (or has no overridable behaviour), has final fields, does not leak `this`, and copies mutable inputs and outputs (**defensive copies**).',
            '- A closed set of outcomes is a **sealed interface of records**: the compiler knows every variant, so handling code can be checked for exhaustiveness. A **type code** with nullable fields allows invalid states and silent extensions.',
          ),
          foundational: md(
            '**Definition.** A record declaration `record Money(long minor, String currency) {}` declares a `final` class whose state is its record components. For each component the compiler declares a `private final` field and a `public` accessor method of the same name, a canonical constructor, and `equals`, `hashCode` and `toString` that are derived from every component (JLS 8.10.1, 8.10.3; Record API). Records cannot have other instance fields and cannot extend a class (their superclass is `Record`). The Record API calls them "a shallowly immutable, transparent carrier for a fixed set of values".',
            '',
            '**Why it matters.** Value-like data (money, identifiers, request and response bodies, query results) needs equality by content and no setters. A record gives that in one line. The danger is to believe "record" means "deeply immutable", which it does not, and to model a business concept with a type code and nullable fields, where the compiler cannot help.',
            '',
            '**What a record generates, and what it leaves out.**',
            '',
            '- **Component-based equality.** The generated `equals` is true when the other object is of the same record class and each component is equal: reference components by their own `equals` (with null handling), primitives as by the wrapper `compare` (JLS 8.10.3). So a `Digest(String algorithm, byte[] value)` is **not** equal to another `Digest` with an equal-looking array: arrays do not override `equals`, so `byte[]` compares by identity. The generated `hashCode` has the same problem. A `List<Long>` component compares by content, but is mutable.',
            '- **Shallow immutability.** The component fields are final, so a record never changes *which* objects it holds. A mutable object behind a component can still change: in a test run (Java 17.0.15), a `Digest` built from `x` reported `9` after the caller did `x[0] = 9`, and a `Batch` holding the caller list showed `[1, 2, 3]` after the caller added `3`, and grew again by `weak.amounts().add(4L)` through the accessor.',
            '- **Compact constructor.** To validate or normalise, declare the compact form `Money { if (minor < 0) throw ...; currency = currency.toUpperCase(); }`. Its parameters are implicit, the body must not assign the component fields, and when the body completes the fields are assigned from the parameters (JLS 8.10.4.2). The same place is where you copy a mutable input: `amounts = List.copyOf(amounts);` gave a record that kept `[1, 2]` while the caller list grew, and rejected `add` with `UnsupportedOperationException`. Defensive copying of a mutable component on the way **out** needs an explicit accessor (the Record API names validation, defensive copies and normalisation as the reasons to declare constructors or accessors).',
            '- The invariant for any record: `new R(r.c1(), ...)` must equal `r`; an accessor that clips or changes the value breaks it (JLS 8.10.3 example).',
            '',
            '**An immutable class by hand.** The recipe has four parts: the class is `final` (or all its behaviour cannot be overridden) so that no subclass adds mutable state; all fields are `final`; `this` does not escape during construction (no registering with a listener or a static list from the constructor); and every mutable object is **copied on the way in and on the way out**, or replaced by an immutable one. Find the holes by looking at each field: where did the reference come from, and who else holds it? In a test run (Java 17.0.15), a `Window` that stored the caller `Date` and `List` reported `3000 [a, b]` after the caller changed both and a client called `setTime(3000)` on the returned date; the fixed `SafeWindow` (copy the `Date` to a `long`, `List.copyOf`, return a new `Date`) reported `1000 [a]`. Unmodifiable **views** (`Collections.unmodifiableList`) are not copies: changes made through the original list still show through.',
            '',
            '**Modelling a closed set of outcomes.** Suppose a payment returns approved (with an authorisation code), declined (with a reason), pending (with a challenge id) or failed (with a retryable flag). With a **type code** (an `int` or an enum plus nullable fields), nothing stops `APPROVED` with no code, every consumer repeats a `switch` with a `default`, and a new code falls into that default silently: in a test run, code 3 printed "unknown". With a **sealed interface of records** (`sealed interface Outcome permits Approved, Declined, Pending`; each a record with exactly its own data), the data of each variant exists only for that variant, the compiler knows the full set (a `sealed` type lists its permitted direct subclasses, and a record is implicitly final: JLS 8.1.1.2, 8.1.6, 9.1.1.4) and the validation lives in each record. Handling code can then be written without a `default`, so that adding a variant is a compile error in every place that must handle it. In Java 17 you can write that with `instanceof` patterns (final since 16), but the **exhaustiveness check of a pattern `switch` is a preview feature in 17** (it needs `--enable-preview`) and final only in Java 21; with `--enable-preview`, adding `Failed` produced "the switch expression does not cover all possible input values", whereas the `instanceof` chain with a final `throw new AssertionError()` compiled and failed at run time when `Failed` arrived. The trade-off to name: methods on the variants (polymorphism) make **adding a variant** easy and **adding an operation** hard, because every class changes; sealed types with switches make **adding an operation** easy, because it is one new function, and **adding a variant** a checked change at every switch. Polymorphism is still the better fit for behaviour that belongs to the variant itself, or for hierarchies that others extend; a sealed hierarchy fits a closed set of data shapes that several layers interpret differently (API response, ledger posting, notification, metric).',
            '',
            '**Common misconceptions.** "A record is immutable": shallowly. "Records compare by value, so arrays are fine": arrays compare by identity. "`final` on a field freezes the object": it freezes the reference. "`Collections.unmodifiableList` copies": it wraps. "An enum with nullable fields models variants with data": it allows invalid combinations.',
          ),
          mechanism: md(
            '- A compact constructor is a constructor whose parameter list is the record header; after its body the compiler emits the field assignments in component order (JLS 8.10.4.2).',
            '- The implicit `equals`, `hashCode` and `toString` are determined from the component fields directly, not by calling the accessors (JLS 8.10.3 note).',
            '- A sealed class or interface has a closed list of permitted direct subtypes; without a `permits` clause they are the ones declared in the same compilation unit (JLS 8.1.6). Each permitted subtype must be `final`, `sealed` or `non-sealed` (records are implicitly final).',
          ),
          production: md(
            '- Use records for DTOs, events and value objects; copy collections in the compact constructor; avoid arrays as components, or wrap them. Do not use a record as a JPA entity (it needs mutable fields and a default constructor).',
            '- A sealed result type is a good return type for an operation with several expected outcomes: it replaces nullable fields, error codes and exceptions-for-control-flow. For a published library, adding a permitted subtype is a breaking change for its consumers, which is the point of closing the set.',
            '- Serialisation of a sealed hierarchy needs a type discriminator in the wire format; the sealed types do not provide one.',
          ),
        },
        simplifications: [
          'Nested record patterns, `Serializable` records and the memory layout of records are not covered. The JLS defines what a record is, not the "immutable class recipe" or the comparison of modelling styles; those are engineering practice.',
          'Exhaustive pattern `switch` over sealed types is described as in Java 17 (preview) and Java 21 (final); no feature after Java 21 is assumed.',
        ],
      },
      {
        id: 'trace-holes',
        type: 'worked-example',
        title: 'Worked example: find the holes in a class that claims to be immutable',
        problem:
          'A `Window` class stores a `Date start` and a `List<String> labels` in final fields, has no setters, and its Javadoc says "immutable, safe to share between threads". Find what can change what it reports after construction, and fix it.',
        assumptions: [
          'Java 17; the constructor is `Window(Date start, List<String> labels) { this.start = start; this.labels = labels; }`.',
          'The accessors return the fields directly. The caller keeps its own references to the arguments.',
        ],
        steps: [
          {
            text: 'For each field, ask who else holds the reference that came in: the caller holds the `Date` and the `List` it passed.',
            why: '`final` fixes which object the field refers to, not what that object contains; a reference kept by the caller is a way to mutate it.',
            state: 'Hole 1: caller changes the `Date` after construction. Hole 2: caller adds to its `ArrayList`.',
          },
          {
            text: 'For each accessor, ask who receives the reference: the accessors return the stored `Date` and `List` themselves.',
            why: 'A client can then mutate the internals through the returned reference.',
            state:
              'Hole 3: `window.start().setTime(3000)` changes the stored date; `window.labels().add(...)` changes the list.',
            learnerCompletes: true,
          },
          {
            text: 'Fix: keep the date as a `long` and return a new `Date`; store `List.copyOf(labels)`, which copies and is unmodifiable; keep the class `final`.',
            why: 'Copying in cuts the link to the caller, copying out (or returning an immutable object) cuts the link to the client, and `final` stops a subclass from adding mutable state or overriding the accessors.',
            code: {
              language: 'java',
              code: md(
                'static final class SafeWindow {',
                '    private final long startMillis;',
                '    private final List<String> labels;',
                '    SafeWindow(Date start, List<String> labels) {',
                '        this.startMillis = start.getTime();',
                '        this.labels = List.copyOf(labels);',
                '    }',
                '    Date start() { return new Date(startMillis); }',
                '    List<String> labels() { return labels; }',
                '}',
              ),
            },
          },
        ],
        result:
          'After the caller set the date to 2000, added "b" to its list and a client called `setTime(3000)` on the returned date, `Window` reported `3000 [a, b]` and `SafeWindow` reported `1000 [a]`. Verified by running the program under Java 17.0.15.',
        incorrectApproach: {
          approach:
            'Wrap the incoming list with `Collections.unmodifiableList(labels)` and call the class immutable, because clients can no longer call `add` on the accessor result.',
          whyItFails:
            'An unmodifiable view is not a copy. The caller still holds the original `ArrayList`, and every change to it shows through the view, so the object keeps changing after construction and a reader on another thread can see it change. Only `List.copyOf` (or an explicit copy) cuts the link.',
        },
        next: { kind: 'question', id: 'java-contracts-002' },
      },

      // ---------------------------------------------------------------- checkpoints
      {
        id: 'recall-flow',
        type: 'recall',
        title: 'Recall: values and exceptions leaving a try with finally',
        item: { kind: 'question', id: 'java-contracts-004' },
      },
      {
        id: 'apply-close',
        type: 'application',
        title: 'Application: exceptions from the body and from close()',
        item: { kind: 'question', id: 'java-contracts-003' },
      },
      {
        id: 'apply-policy',
        type: 'application',
        title: 'Application: an error-handling policy for a payment service',
        item: { kind: 'question', id: 'java-contracts-009' },
      },
      {
        id: 'recall-erasure',
        type: 'recall',
        title: 'Recall: what reflection can say about a generic field',
        item: { kind: 'question', id: 'java-lang-007' },
      },
      {
        id: 'apply-wildcards',
        type: 'application',
        title: 'Application: wildcards for a container API',
        item: { kind: 'question', id: 'java-lang-002' },
      },
      {
        id: 'recall-pipeline',
        type: 'recall',
        title: 'Recall: the order of work in a pipeline with sorted and limit',
        item: { kind: 'question', id: 'collections-stream-001' },
      },
      {
        id: 'apply-collect',
        type: 'application',
        title: 'Application: three aggregations over payments',
        item: { kind: 'question', id: 'collections-aggregation-003' },
      },
      {
        id: 'apply-reduce-cost',
        type: 'application',
        title: 'Application: the cost of joining strings with reduce',
        item: { kind: 'question', id: 'collections-stream-003' },
      },
      {
        id: 'apply-parallel-facts',
        type: 'application',
        title: 'Application: ordering and side effects in parallel streams',
        item: { kind: 'question', id: 'collections-stream-006' },
      },
      {
        id: 'apply-parallel-review',
        type: 'application',
        title: 'Application: reviewing a parallel() added to a request handler',
        item: { kind: 'question', id: 'collections-stream-002' },
      },
      {
        id: 'apply-immutable',
        type: 'application',
        title: 'Application: the holes in an "immutable" class',
        item: { kind: 'question', id: 'java-contracts-002' },
      },
      {
        id: 'apply-modelling',
        type: 'application',
        title: 'Application: modelling a closed set of payment outcomes',
        item: { kind: 'question', id: 'java-lang-009' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A `finally` runs on every path and a `return` or `throw` in it replaces what was in flight; try-with-resources closes in reverse order before `catch` and `finally`, and attaches a failing `close` as a suppressed exception to the primary one (JLS 14.20.2, 14.20.3).',
          'Translate at layer boundaries and keep the cause; never swallow; log once where the failure is handled. Classify failures (expected outcome, invalid input, transient or permanent infrastructure, programming error) and let the class decide the exception type, status, retry and alert.',
          'Generics are a compile-time guarantee: erasure removes type arguments from objects and executed code, so no `new T()`, no `instanceof List<String>`, and a polluted list fails later at a read. Declarations keep generic signatures, which reflection reads.',
          'Generic types are invariant and arrays covariant. Write producers as `? extends T` and consumers as `? super T`.',
          'A stream is a lazy single-use pipeline: elements flow one by one, stateful stages buffer, `limit` stops early. Aggregate with `collect`; `reduce` is for immutable values and is quadratic for strings, so use `joining`.',
          '`orElse(x)` always evaluates `x`; `orElseGet` only when empty. Parallel streams suit large CPU-bound stateless work; blocking calls and shared-state side effects are the hazards.',
          'A record is a shallowly immutable carrier with component-based `equals` (identity for arrays); copy mutable inputs in the compact constructor. A truly immutable class copies in and out and is final.',
          'Model a closed set of outcomes as a sealed interface of records: no invalid combinations, and exhaustive handling that makes a new variant a checked change (pattern switch exhaustiveness is final in Java 21, preview in 17).',
        ],
      },
    ],
    completion: {
      attempt: [
        'quick-check',
        'recall-flow',
        'apply-close',
        'apply-policy',
        'recall-erasure',
        'apply-wildcards',
        'recall-pipeline',
        'apply-collect',
        'apply-reduce-cost',
        'apply-parallel-facts',
        'apply-parallel-review',
        'apply-immutable',
        'apply-modelling',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'executed', 'output'],
      limitations:
        'Programs re-run on Java 17.0.15; JLS 11.1.1, 4.5.1, 8.10.3, 14.20.2 and JVMS 4.7.9 re-read. Not verified: failure classes, PECS, checked advice, JPA, shrinker and common-pool remarks (judgement or practice); parallel counts vary per run. No transfer item exists, so no transfer checkpoint.',
      fingerprint: 'dd15916a5cd1bda1',
    },
  },
])
