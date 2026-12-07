import { defineLessons } from '../define'

const md = (...lines: string[]) => lines.join('\n')

/**
 * Java fundamentals (Part 4.1): from source to running code and class initialisation, primitives,
 * boxing and strings, and functional basics (pure functions, lambdas, side effects). Java 17 examples,
 * every program was run. Every practice step reuses an existing mapped item.
 */
export default defineLessons([
  {
    id: 'java-language-semantics',
    title: 'Java from source to behaviour: bytecode, initialisation, boxing, strings and lambdas',
    objectives: [
      { concept: 'java-compilation-and-class-loading', objective: 'jc-pipeline' },
      { concept: 'java-compilation-and-class-loading', objective: 'jc-initialization' },
      { concept: 'java-primitives-and-boxing', objective: 'jp-types' },
      { concept: 'java-primitives-and-boxing', objective: 'jp-boxing' },
      { concept: 'java-primitives-and-boxing', objective: 'jp-overloads' },
      { concept: 'java-primitives-and-boxing', objective: 'jp-memory' },
      { concept: 'java-strings', objective: 'str-immutable' },
      { concept: 'java-strings', objective: 'str-building' },
      { concept: 'functional-programming-basics', objective: 'fp-pure' },
      { concept: 'functional-programming-basics', objective: 'fp-higher-order' },
      { concept: 'functional-programming-basics', objective: 'fp-effects' },
    ],
    level: 2,
    prerequisites: ['variables-types-and-scope', 'values-references-and-parameter-passing'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['variables-types-and-scope', 'values-references-and-parameter-passing'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: the range of an int',
        items: [{ kind: 'question', id: 'java-lang-011' }],
      },
      {
        id: 'compile-and-run',
        type: 'explanation',
        title: 'From source to a running program',
        depths: {
          refresher: md(
            '- `javac` (in the **JDK**) compiles source to **bytecode** in `.class` files. Each file carries a **format version** (55 for Java 11, 61 for Java 17).',
            '- The `java` launcher starts a **JVM**, which loads, verifies and runs the classes: first **interpreted**, then hot methods are compiled to machine code by the **JIT**.',
            '- A JVM rejects a class file newer than it supports (`UnsupportedClassVersionError`). Compile with `--release N` to target an older runtime.',
            '- A class is **initialised** on first active use: superclass first, then static initialisers; then each `new` runs the superclass constructor and field initialisers before the subclass ones.',
          ),
          foundational: md(
            'A Java program passes through three stages. **`javac`** reads source and writes **bytecode**, an instruction set for a virtual machine, into one `.class` file per class. The files are portable across operating systems and CPUs, but each one starts with a **class file version** that identifies the Java release that produced it: 55 is Java SE 11, 61 is Java SE 17 (JVMS 4.1). The **JDK** is the development kit (compiler, `jar`, `javap`, diagnostic tools, plus a runtime); a runtime alone, the old "JRE", can run programs but not compile them.',
            '',
            'The **JVM** is the program that runs the bytecode. It loads classes on demand, checks them (verification), and executes them. At first the bytecode is interpreted; methods that run often are compiled to machine code by the **just-in-time (JIT) compiler**. A JVM that implements Java SE N accepts class file versions only up to its own, so a class file compiled by JDK 17 fails on a Java 11 runtime with `UnsupportedClassVersionError` before any code runs. `javac --release 11` produces version 55 files and restricts the API to Java 11, which is the correct way to target an older runtime.',
            '',
            'Loading a class is not the same as **initialising** it. A class is initialised the first time it is actively used: an instance is created, a static method is called, or a static field that is not a compile-time constant is read (JLS 12.4.1). Initialising a class initialises its superclass first, then runs its static initialisers once, in text order.',
            '',
            'Creating an object runs a fixed sequence: allocate with every field at its default value (0, `false`, `null`), then run the constructor chain from the top. In each class, the constructor first calls the superclass constructor, then runs that class field initialisers and instance initialiser blocks in text order, then the rest of the constructor body (JLS 12.5). Two consequences: the superclass constructor runs before the subclass fields are assigned, so an overridden method that it calls sees default values; and the static part runs once per class, not once per object.',
            '',
            'Common misconceptions. "Compiled once, runs anywhere" does not cover a newer class file on an older JVM. "Static blocks run when the program starts" is wrong: they run at first active use of their class. "The JIT makes Java as fast as it will be from the first request" is wrong: a fresh JVM runs interpreted and lightly compiled code first.',
          ),
          mechanism: md(
            '- The JIT in HotSpot is **tiered**: code starts in the interpreter, hot methods are compiled by the client compiler (C1) with profiling and, if they stay hot, by the server compiler (C2). That is why p99 latency is high in the first minutes of a fresh instance, and why short benchmarks without a harness mislead (see the jvm-runtime primer).',
            '- Reading a `static final` primitive or `String` initialised by a constant expression does **not** initialise its class: the compiler inlines the value (JLS 4.12.4, 12.4.1).',
            '- Class initialisation is done under a lock, once. A static initialiser that throws leaves the class unusable (`NoClassDefFoundError` on later use).',
          ),
        },
        simplifications: [
          'Class loaders, linking phases and the module system are left to the JVM runtime primer.',
          'The memory layout figures used later are typical HotSpot values, not language guarantees.',
        ],
      },
      {
        id: 'types-boxing-strings',
        type: 'explanation',
        title: 'Primitives, boxing, overloads and strings',
        depths: {
          refresher: md(
            '- **Primitive** variables (`int`, `long`, `double`, `boolean`, ...) hold the value, are never `null`, have a fixed range and **wrap on overflow**. **Reference** variables hold a reference or `null`.',
            '- Collections and generics need objects, so values are **boxed** (`Integer`, `Long`). `==` on wrappers compares identity; small values (-128 to 127) come from a cache; **unboxing a `null` throws `NullPointerException`**; an `Integer` never equals a `Long`.',
            '- Overload resolution tries widening before boxing and boxing before varargs, all from the **static** argument types.',
            '- A boxed value costs memory: a `Long` is a separate object, about 24 bytes plus a reference (typical HotSpot, compressed references), against 8 bytes in a `long[]`.',
            '- **`String` is immutable**: methods return new strings. Literals and constant expressions are pooled, so `==` compares identity and `equals` content. Build strings in a loop with `StringBuilder` or `String.join`.',
          ),
          foundational: md(
            'Java has eight **primitive types**: `byte`, `short`, `int`, `long`, `float`, `double`, `char` and `boolean`. A primitive variable holds the value itself, can never be `null`, has a fixed range (an `int` is 32-bit signed, -2,147,483,648 to 2,147,483,647) and silently **wraps** on overflow: `Integer.MAX_VALUE + 1` is `Integer.MIN_VALUE`. Everything else is a **reference type**: the variable holds a reference or `null`.',
            '',
            'Generics and collections work with objects only, so each primitive has a **wrapper class** (`int` to `Integer`, `long` to `Long`, ...) and the compiler converts automatically: **boxing** when a primitive is used as an object, **unboxing** the other way (JLS 5.1.7, 5.1.8). The convenience hides three traps:',
            '',
            '- `==` on two wrappers compares **references**. `Integer.valueOf` returns cached objects for -128 to 127, so `==` seems to work for small values and fails for larger ones (`1000 == 1000` boxed is false). Compare wrappers with `equals`, or unbox them.',
            '- **Unboxing a `null`** throws `NullPointerException`: `int n = map.get("sku")` fails when the key is absent.',
            '- Wrapper types are different classes, so `new HashMap<Long, String>().get(42)` looks for an `Integer` 42 and finds nothing, because `Integer.equals(Long)` is always false.',
            '',
            '**Overloads.** When a call matches several methods, the compiler picks one at compile time from the static argument types, in three phases: first without boxing or varargs (widening is allowed), then with boxing, then with varargs (JLS 15.12.2). So `describe(5)` with `describe(long)` and `describe(Integer)` chooses `long`: widening beats boxing.',
            '',
            '**Memory.** An `Integer` or `Long` in a list is a separate heap object. On a typical 64-bit HotSpot with compressed references (4 bytes) a `Long` needs a 12-byte header plus 8 bytes of value, rounded up to 24, plus the 4-byte reference in the list: 28 bytes per element against 8 in a `long[]`. A million boxed longs is about 28 MB against 8 MB. The layout is an implementation matter, not part of the language.',
            '',
            'A **`String`** object never changes (String API): `concat`, `toUpperCase` and `replace` return new strings, so ignoring the result does nothing. Identical *literals* and compile-time constant expressions such as `"led" + "ger"` are **interned** and share one object (JLS 3.10.5, 15.29); a string built at run time is a new object, and `intern()` returns the pooled one. Hence `==` on strings depends on how each was made, and `equals` is the only correct comparison. Immutability also makes repeated concatenation costly: `s = s + piece` in a loop copies the whole text each time, about n(n+1)/2 characters for n one-character pieces, where a `StringBuilder` appends in amortised constant time per character. `String.join`, `Collectors.joining` and `StringBuilder` avoid that repeated copying; `reduce` with `+` does not.',
            '',
            'Common misconceptions. "Java passes primitives by value and objects by reference" (everything is by value). "Autoboxing is free": it allocates, and in hot loops that shows. "Two equal strings are the same object": only when both are pooled.',
          ),
        },
        simplifications: [
          'Object layout figures are the typical HotSpot values given in the item that practises them; they are not guaranteed by the language.',
          'The compiler may turn a simple `+` concatenation into builder-like code; the cost described is for repeated concatenation in a loop.',
        ],
      },
      {
        id: 'functional-basics',
        type: 'explanation',
        title: 'Pure functions, lambdas and side effects',
        depths: {
          refresher: md(
            '- A **pure function** returns a result that depends only on its arguments and has no other effect. Hidden inputs (clock, randomness, static state) and effects (writes, logging, mutating an argument) make it impure.',
            '- Functions are values. A **lambda** or method reference is passed to a **higher-order function** (`map`, `filter`, `Comparator.comparing`) or returned from one.',
            '- A Java lambda can capture only **effectively final** locals (never reassigned).',
            '- Side effects in lazy or parallel pipelines run in unpredictable number and order: keep them at the edges.',
          ),
          foundational: md(
            'A **pure function** has two properties: the result depends only on the arguments, and nothing else happens. `feeMinor(long amount)` returning `amount / 100` is pure. A method that returns `++counter`, reads `Instant.now()`, logs a line or sorts its argument in place is not: each has a hidden input or an observable effect. Mutating a list that the function itself created and then returning it does not count, because nobody can observe it. Pure functions are easy to test (no set-up), safe to retry and to run in parallel, and can be cached.',
            '',
            'In a language where **functions are values**, behaviour can be passed around. A **functional interface** (`Function<T,R>`, `Predicate<T>`, `Supplier<T>`, `Comparator<T>`) has one abstract method, and a **lambda** (`x -> x + n`) or **method reference** (`String::toUpperCase`) supplies it. A **higher-order function** takes or returns functions: `stream.filter(s -> s.length() > 2).map(String::toUpperCase)` passes two lambdas, and a method `adder(int n)` that returns `x -> x + n` returns one.',
            '',
            'A lambda may use local variables of the enclosing method, but a Java lambda captures their **values**, so they must be **effectively final** (JLS 15.27.2): never reassigned after initialisation. Using a variable that is changed later is a compile error (`local variables referenced from a lambda expression must be final or effectively final`). That is also why a lambda cannot increment a local counter, and why the idiom for accumulating is a collector or an `AtomicInteger`, not a captured `int`. Python closures behave differently: they capture the **variable**, not the value, and see its latest value when called.',
            '',
            '**Side effects** inside a stream pipeline are risky. Streams are lazy: nothing runs until the terminal operation, short-circuiting operations may skip elements, and in a parallel stream elements are processed in several threads in no defined order. A `map` that increments a counter or writes to a list therefore gives results that depend on evaluation order and on how often the pipeline runs (the stream documentation asks for non-interfering, stateless behavioural parameters). The remedy is a **functional core, imperative shell**: compute with pure functions, and perform reads and writes at the edges, for example by passing the current time into a method instead of reading the clock inside it.',
            '',
            'Common misconceptions. "A method is impure if it mutates anything": mutation nobody can observe does not matter. "If it returns the same value it is pure": logging or writing makes it impure. "A lambda is just an anonymous class": `this` inside a lambda is the enclosing instance, and the capture rules differ.',
          ),
        },
        simplifications: [
          'Laziness, `flatMap` and collectors are covered in the stream concept. Currying and monads are not covered.',
        ],
      },
      {
        id: 'init-order-picture',
        type: 'diagram',
        title: 'The order of initialisation for two `new Child()` calls',
        purpose:
          'Notice that static blocks run once, in superclass-first order, while field initialisers and constructors run for each object; and that `Child.show` sees `w = 0` because it runs from the `Base` constructor, before the `Child` field initialiser.',
        exhibit: {
          id: 'init-order',
          kind: 'table',
          title: 'Output of the worked example (Java 17), in order',
          columns: ['Line', 'Printed', 'Why'],
          rows: [
            ['1', 'main start', 'The first statement of `main`; no `Base` or `Child` is initialised yet'],
            ['2', 'Base static', '`new Child()` initialises `Child`, which first initialises its superclass `Base`'],
            ['3', 'Child static', 'Then the static initialiser of `Child` runs'],
            ['4', 'Base field', 'The `Base` constructor starts: field initialisers run before its body'],
            ['5', 'Base()', 'The `Base` constructor body'],
            [
              '6',
              'Child.show w=0',
              '`Base()` calls `show()`; dispatch uses the actual class `Child`, whose field `w` is still 0',
            ],
            [
              '7',
              'Child field',
              'Back in `Child`: its field initialisers run after the superclass constructor returns',
            ],
            ['8', 'Child()', 'The `Child` constructor body'],
            ['9-14', 'second, then lines 4 to 8 again', 'The second `new Child()` does not repeat the static blocks'],
          ],
          caption: 'Verified by running the program under Java 17.0.15.',
        },
        alt: 'A table of the printed lines in order. main start, then Base static and Child static once, because the class is initialised superclass first. For each new Child, the lines Base field, Base(), Child.show w=0, Child field and Child() appear in that order. The show line prints w equal to 0 because the Base constructor calls the overridden show before the Child field initialiser runs. After the line second, the same five lines appear again and the static lines do not.',
      },
      {
        id: 'trace-initialisation',
        type: 'worked-example',
        title: 'Worked example: predicting the initialisation output',
        problem:
          'Base has a static block, a field initialiser `int v = field("Base field")` and a constructor that prints and then calls the overridable `show()`. Child extends Base, has its own static block and field initialiser `int w = field("Child field")`, a constructor that prints, and overrides `show()` to print `w`. Predict the lines printed by `main`, which prints "main start", runs `new Child()`, prints "second" and runs `new Child()` again.',
        assumptions: [
          'Java 17.',
          '`field(s)` prints `s` and returns 7.',
          'No other class uses Base or Child before main starts.',
        ],
        steps: [
          {
            text: 'List what is printed before the first object exists.',
            why: 'Classes are initialised on first active use, not at start-up, so only the first statement of `main` has run.',
            state: 'main start',
          },
          {
            text: 'Run the class initialisation for `new Child()`.',
            why: 'Initialising `Child` first initialises its superclass, then runs its own static block. Each static block runs once.',
            state: 'Base static, Child static',
          },
          {
            text: 'Run the object creation: `Base` field initialiser, `Base()`, which calls the overridden `show()`.',
            why: 'The superclass constructor runs first and is preceded by its field initialisers. Dispatch uses the actual class `Child`, whose field `w` still holds the default value 0.',
            state: 'Base field, Base(), Child.show w=0',
            learnerCompletes: true,
          },
          {
            text: 'Finish `Child`: field initialiser, then constructor body. Then repeat for the second object, without static blocks.',
            why: 'The subclass initialisers run after `super()` returns. The static blocks already ran and are not repeated.',
            state: 'Child field, Child(), second, then Base field, Base(), Child.show w=0, Child field, Child()',
          },
        ],
        result: 'The program prints 14 lines, shown in the diagram. Verified by running it under Java 17.',
        incorrectApproach: {
          approach:
            'Assuming the `Child` field `w` is already 7 when `Base()` calls `show()`, and that the static blocks run again for the second object.',
          whyItFails:
            'Field initialisers of a subclass run after the superclass constructor returns, so `w` is still 0, and static initialisers run once per class, at its first use.',
        },
        next: { kind: 'question', id: 'java-runtime-004' },
      },
      {
        id: 'trace-boxing',
        type: 'worked-example',
        title: 'Worked example: boxing traps in four lines',
        problem:
          'Predict the output of comparing two boxed `Integer` values of 1000 in three ways, then unboxing a missing map entry, then comparing two boxed values of 127.',
        assumptions: ['Java 17, default settings.', '`Integer a = 1000, b = 1000;` and `Integer c = 127, d = 127;`.'],
        steps: [
          {
            text: 'Evaluate `a == b`.',
            why: 'Boxing uses `Integer.valueOf`, which caches only -128 to 127 by default, so 1000 creates two separate objects, and `==` compares references.',
            state: '`false`',
          },
          {
            text: 'Evaluate `a.equals(b)` and `a <= b && a >= b`.',
            why: '`equals` compares the values. The relational operators unbox both operands, so they compare numbers.',
            state: '`true` and `true`',
          },
          {
            text: 'Evaluate `int n = stock.get("sku-1")` on an empty `Map<String, Integer>`.',
            why: '`get` returns `null`, and the assignment to an `int` unboxes it, which throws `NullPointerException`.',
            state: '`NullPointerException`',
            learnerCompletes: true,
          },
          {
            text: 'Evaluate `c == d` for 127.',
            why: '127 is inside the guaranteed cached range, so both wrappers are the same object: `==` gives `true` and hides the bug in the first line.',
            state: '`true`',
          },
        ],
        result: 'Output: false, true, true, NullPointerException, true. Verified by running the program under Java 17.',
        incorrectApproach: {
          approach:
            'Testing `==` on small values in a unit test, finding it true, and concluding that wrapper comparison with `==` is safe.',
          whyItFails:
            'The cache makes the test pass for -128 to 127 and fail for larger values, so the defect appears only with production data.',
        },
        next: { kind: 'question', id: 'java-lang-005' },
      },
      {
        id: 'guided-class-versions',
        type: 'guided',
        title: 'Guided practice: a newer class file on an older runtime',
        item: { kind: 'question', id: 'java-runtime-018' },
        support:
          'Separate three things: what `javac` writes into the class file, what the JVM checks when it loads a class, and what `--release` adds. Hints are available.',
      },
      {
        id: 'recall-boxing',
        type: 'recall',
        title: 'Recall: boxed numbers compared and used as map keys',
        item: { kind: 'question', id: 'java-lang-005' },
      },
      {
        id: 'apply-initialisation',
        type: 'application',
        title: 'Application: what a superclass constructor sees',
        item: { kind: 'question', id: 'java-runtime-004' },
      },
      {
        id: 'apply-overloads',
        type: 'application',
        title: 'Application: which overload the compiler chooses',
        item: { kind: 'question', id: 'java-lang-006' },
      },
      {
        id: 'apply-strings',
        type: 'application',
        title: 'Application: strings built in different ways',
        item: { kind: 'question', id: 'java-contracts-018' },
      },
      {
        id: 'apply-purity',
        type: 'application',
        title: 'Application: which methods are pure',
        item: { kind: 'question', id: 'collections-stream-008' },
      },
      {
        id: 'transfer-decorator',
        type: 'transfer',
        title: 'Transfer: a function that wraps a function, in Python',
        item: { kind: 'question', id: 'python-functions-002' },
        shift:
          'The higher-order function is a Python decorator that takes a function and returns a wrapper, instead of a Java lambda passed to a stream, and the wrapper captures the original function through a Python closure.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          '`javac` writes bytecode with a class file version; a JVM runs it by interpreting and then JIT-compiling, and rejects versions newer than it supports. Use `--release N` to target an older runtime.',
          'A class is initialised at first active use, superclass first, static blocks once. A new object runs the superclass constructor and field initialisers before the subclass ones, so an overridden method called from the superclass constructor sees default values.',
          'Primitives hold values, are never null and wrap on overflow; wrappers are objects: `==` compares identity, unboxing null throws, and an Integer is never equal to a Long.',
          'Overloads are chosen at compile time from static types: widening before boxing before varargs.',
          'A String is immutable, literals and constant expressions are pooled, `equals` is the comparison, and repeated concatenation in a loop needs a StringBuilder or join.',
          'Pure functions depend only on their arguments and have no effects; lambdas capture effectively final locals; side effects in lazy or parallel pipelines make results depend on order and keep effects at the edges.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-boxing',
        'apply-initialisation',
        'apply-overloads',
        'apply-strings',
        'apply-purity',
        'transfer-decorator',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations:
        'JVMS 4.1, JLS 12.4, 12.5, 5.1.7, 15.12.2 and 15.27.2, the javac man page and String API read; init order, boxing, lambda error and Clock programs run on JDK 17.0.15; -source versus --release run. Not verified: tiered JIT follows the reviewed primer; memory figures follow java-runtime-010 (not measured); concatenation cost is reasoned.',
      fingerprint: '3eb22b19e80891e7',
    },
  },
])
