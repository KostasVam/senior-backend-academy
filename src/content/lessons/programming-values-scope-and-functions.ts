import { defineLessons } from '../define'

const md = (...lines: string[]) => lines.join('\n')

/**
 * Programming fundamentals, first lesson (Part 4.1): types, scope and lifetime; values, references and
 * parameter passing; control flow and functions. Examples are Java 17 (every program was run) with
 * Python for contrast. Every practice step reuses an existing mapped item.
 */
export default defineLessons([
  {
    id: 'programming-values-scope-and-functions',
    title: 'Types, scope, references and functions: what a program does with its variables',
    objectives: [
      { concept: 'variables-types-and-scope', objective: 'vts-types' },
      { concept: 'variables-types-and-scope', objective: 'vts-scope' },
      { concept: 'values-references-and-parameter-passing', objective: 'vrp-model' },
      { concept: 'values-references-and-parameter-passing', objective: 'vrp-effects' },
      { concept: 'functions-and-control-flow', objective: 'fcf-control' },
      { concept: 'functions-and-control-flow', objective: 'fcf-functions' },
    ],
    level: 2,
    prerequisites: [],
    minutes: 55,
    segments: [
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: a return inside finally',
        items: [{ kind: 'question', id: 'python-functions-004' }],
      },
      {
        id: 'types-and-scope',
        type: 'explanation',
        title: 'Types, scope and lifetime',
        depths: {
          refresher: md(
            '- A **type** fixes which values a variable may hold and which operations are allowed on them.',
            '- **Static typing** (Java) checks this from declarations before the program runs. **Dynamic typing** (Python) checks it when an operation executes, and type hints are not enforced by the interpreter.',
            '- **Scope** is where a name refers to a declaration. A declaration in an inner scope **shadows** an outer one with the same name.',
            '- **Lifetime** is how long a variable or object exists. A local variable ends with its scope; an object lives while something can still reach it.',
          ),
          foundational: md(
            'Every value has a type: `int` is a 32-bit signed integer, `String` is a sequence of characters, `Account` is whatever the class declares. The type decides which values are legal (a Java `int` literal that does not fit in 32 bits, such as `3_000_000_000`, is rejected) and which operations are allowed (you cannot call `length()` on an `int`).',
            '',
            'Languages differ in *when* they check. In a **statically typed** language such as Java the compiler knows the declared type of every variable and expression, and rejects a program that misuses them before it runs. In a **dynamically typed** language such as Python, values carry types and the check happens when the operation executes, so a type error surfaces only on the path that reaches it. Python type hints (`def charge(amount: Decimal)`) are read by static checkers and other tools, but the interpreter does not enforce them.',
            '',
            'Static typing is not a guarantee of correctness. The compiler decides from *declared* types, so `Object o = "abc"; o.length()` does not compile even though `o` holds a string, and `Integer.MAX_VALUE + 1` is computed in `int` and wraps silently, even if the result is assigned to a `long`.',
            '',
            '**Scope** answers "which declaration does this name mean here?". In Java a local variable is visible from its declaration to the end of its block, a parameter in the whole method, a field in the whole class. When an inner declaration has the same name as an outer one it **shadows** it, and an unqualified name always means the innermost declaration. `this.total` and `Scopes.count` reach the hidden field and static explicitly.',
            '',
            '**Lifetime** is a different question: "how long does this variable or object exist?". A local variable exists from its declaration until its block ends. An object created with `new` lives as long as some reference can reach it, which may be far longer than the method that created it. A lambda that captures a variable keeps what that variable refers to alive for as long as the lambda is reachable.',
            '',
            'Common misconceptions. Braces do not copy variables declared outside them: an assignment inside a block to an outer variable persists. A local with the same name as a field replaces nothing: it only hides the name. And a static type is not a promise about run-time values: a cast can still fail.',
          ),
          mechanism: md(
            '- Java captures **values** of local variables in a lambda or inner class, which is why they must be *effectively final* (never reassigned). Python closures capture **variables**: a lambda created in a loop sees the variable as it is when the lambda is *called*, which is the late-binding surprise of `python-functions-001`.',
            '- In Java, member access and overload selection use the **declared** type at compile time; only the choice among overriding methods happens at run time with the object actual class (a later lesson).',
            '- Shadowing of a parameter by a local variable is a compile error in Java (the same name cannot be redeclared in the same method scope), but a local may shadow a *field*. Python has no block scope: only functions, classes and modules create scopes, so a variable assigned inside an `if` or `for` is visible after it.',
          ),
        },
        simplifications: [
          'Generic types, inference with var and Python scoping with global and nonlocal are not covered here.',
          'The lifetime of an object is described by reachability; the details of garbage collection are left to the JVM lessons.',
        ],
      },
      {
        id: 'values-and-references',
        type: 'explanation',
        title: 'Values, references and parameter passing',
        depths: {
          refresher: md(
            '- A variable holds either a **value** (a Java `int`) or a **reference** to an object (a Java `String` or `Account`).',
            '- Assignment and argument passing **copy what the variable holds**. For an object that is the reference, so the copy aliases the same object.',
            '- Java is **always pass by value**. A callee that *mutates* the shared object is seen by the caller; a callee that *reassigns* its parameter is not.',
            '- Python binds the parameter name to the same object the caller passed: the same observable behaviour, described as binding a name rather than copying a reference.',
          ),
          foundational: md(
            'A variable is a named place. What is in the place depends on the type. For the eight Java primitive types (`int`, `long`, `boolean`, ...) the place holds the number itself. For every other type it holds a **reference**: a way to reach an object that lives elsewhere. `Account acc = new Account("Ann")` creates the object and stores a reference to it in `acc`.',
            '',
            'Assignment copies the content of the place. `int b = a;` gives `b` its own copy of the number. `Account other = acc;` copies the reference, so `other` and `acc` are two names for **one** object: they are **aliases**. A change made through either is seen through both.',
            '',
            'Calling a method initialises the parameter variables with the argument values (JLS 8.4.1). That is **pass by value**, and it is the only mode Java has. Two things follow, and they are the whole story:',
            '',
            '- the method can **mutate** an object it received, because its copy of the reference reaches the same object. The caller sees the change;',
            '- the method can **reassign** its parameter, but that only redirects the method own copy. The caller variable still points where it did.',
            '',
            'Primitives and strings behave like "values" for a different reason each: an `int` parameter is a copy of the number, and a `String` has no method that changes it (its methods return new strings). A method that wants to give a result back returns it.',
            '',
            'Python reaches the same behaviour through a different description: names are bound to objects, and a call binds each parameter name to the object the caller passed. Mutating the object is visible, rebinding the name is not, and the shared default list of `def f(x, items=[])` is created once when `def` runs.',
            '',
            'Aliasing is useful (no copying) and dangerous (spooky action at a distance). A copy of a container made with `dict.copy()`, `list(x)` or `new ArrayList<>(x)` is **shallow**: the outer container is new, but its elements are the same objects, so changing an element is seen through both copies; only a deep copy duplicates the whole structure. The defences are to copy defensively when a method stores or returns something mutable, to prefer immutable types, and to return results instead of changing arguments.',
            '',
            'Common misconceptions. "Java passes objects by reference" is wrong: if it did, a `swap(a, b)` method would work. "Strings are passed differently" is wrong: they are references like any other, they simply cannot be modified.',
          ),
        },
        simplifications: [
          'Python is described by name binding, not by pass by value; the observable behaviour for the cases in this lesson is the same as in Java.',
        ],
      },
      {
        id: 'control-and-functions',
        type: 'explanation',
        title: 'Control flow and functions',
        depths: {
          refresher: md(
            '- **Control flow** is the order statements run in: sequence, branches, loops and jumps (`break`, `continue`, `return`, labelled exits), plus exceptions and finally blocks.',
            '- `&&` and `||` **short-circuit**: the right operand is evaluated only if needed. `&` and `|` on booleans always evaluate both.',
            '- A colon-style `switch` **falls through** to the next case until `break`; the arrow form does not.',
            '- A function signature is a **contract**: parameters, result and, if you are careful, side effects. Overloads are chosen **at compile time** from the static argument types.',
          ),
          foundational: md(
            'A program is a sequence of statements, and control flow changes that sequence. A branch (`if`, `switch`) chooses between paths; a loop repeats; `break` leaves the innermost loop or switch (or the labelled one), `continue` skips to the next iteration, `return` leaves the function. Exceptions and `finally` are a second, hidden layer: a `finally` block runs on every path out of its `try`, and a `return` inside it replaces whatever was in flight, even an exception.',
            '',
            'Boolean operators have control flow too. In `a && b` the operand `b` is evaluated only if `a` is true, and in `a || b` only if `a` is false. That is what makes `x != null && x.isEmpty()` safe. The single-character `&` and `|` evaluate both operands. If the right operand has a side effect (a counter, a log line, a call that can throw), it happens only conditionally with `&&`.',
            '',
            'The old `case x:` switch does not stop at the end of a case: execution continues into the next case until `break`. Forgetting one is a classic defect. The arrow form (`case 2 ->`) never falls through.',
            '',
            'A **function** (a *method* when it belongs to a class) packages a computation. Its signature says what goes in and what comes out; **parameters** are the names in the declaration and **arguments** the values at the call. The signature does not say what else the function does: writes to files, changes to an object it received, logging. Those are **side effects** and belong in the documented contract. When possible, return a result instead of changing an argument.',
            '',
            'Two details about parameters. **Default arguments** (Python) are evaluated once, when the function is defined, so a default `[]` is shared between calls. **Overloads** (Java) are different methods with the same name; the compiler picks one from the *static* types of the arguments, preferring a match without boxing or varargs, so `describe(5)` can call `describe(long)` rather than `describe(Integer)`.',
            '',
            'Common misconceptions. "`&` and `&&` are the same for booleans" is wrong when the right side has a side effect. "A switch executes only the matching case" is wrong for colon-style cases. "The runtime type picks the overload" is wrong: the compiler does.',
          ),
          production: md(
            '- **Do not put side effects in the right operand of `&&`, `||` or `?:`.** They run conditionally, so metrics and state changes appear and vanish with the data.',
            '- **Prefer the arrow-form switch** and compile with `-Xlint:fallthrough` when you still have colon-style cases.',
            '- **Extract nested loops with a labelled exit into a method** that returns: it is easier to read and test.',
            '- **Return a value rather than filling an argument.** A method that mutates its parameters is hard to reason about and hard to retry.',
          ),
        },
        simplifications: [
          'Enhanced for loops, streams and recursion are covered elsewhere; exceptions are covered in the Java exceptions concept.',
        ],
      },
      {
        id: 'what-a-call-leaves',
        type: 'diagram',
        title: 'What a caller sees after each kind of change',
        purpose:
          'Notice that only one row, mutation through a shared reference, reaches the caller. Every other change happens to a private copy: the number, the reference or the new string.',
        exhibit: {
          id: 'effects-table',
          kind: 'table',
          title: 'Java call effects for the PassBy program (worked example)',
          columns: ['Statement in the callee', 'What it changes', 'Visible to the caller?'],
          rows: [
            [
              '`a.owner = "Bob"`',
              'a field of the shared Account object',
              'Yes: caller and callee reach the same object',
            ],
            [
              '`a = new Account("Carol")`',
              'the callee own copy of the reference',
              'No: the caller variable still points to the old object',
            ],
            ['`n++` on an `int` parameter', 'the callee own copy of the number', 'No'],
            [
              '`s = s.toUpperCase()`',
              'binds a new String to the callee own variable',
              'No: the original String was never modified',
            ],
          ],
          caption: 'Java passes a copy of each argument value. For an object the value is a reference.',
        },
        alt: 'A table of four statements inside a Java method and what each changes. Setting a field on the shared Account changes the one object that caller and callee both reach, so the caller sees it. Reassigning the reference parameter, incrementing an int parameter and assigning an uppercase string to the string parameter each change only a private copy, so the caller sees nothing.',
      },
      {
        id: 'trace-pass-by-value',
        type: 'worked-example',
        title: 'Worked example: what does the caller see?',
        problem:
          'A method receives an `Account`, renames its owner, then replaces the parameter with a new account and renames that one. Another method increments an `int`. What do the caller variables hold afterwards?',
        assumptions: [
          'Java 17.',
          '`Account` has one mutable field `owner`.',
          'The caller starts with `acc = new Account("Ann")` and `int n = 1`.',
        ],
        steps: [
          {
            text: 'Write down what is copied at the call `rename(acc)`.',
            why: 'Pass by value copies the content of the argument variable. For `acc` that content is a reference, so the parameter `a` starts as a second name for the same object.',
            state: '`acc` and `a` both reach object #1 (owner "Ann").',
          },
          {
            text: 'Execute `a.owner = "Bob"`.',
            why: 'The assignment follows the reference and changes a field of object #1. Both names reach it.',
            state: 'Object #1: owner "Bob". `acc` and `a` still reach object #1.',
            code: {
              language: 'java',
              code: 'static void rename(Account a) {\n    a.owner = "Bob";\n    a = new Account("Carol");\n    a.owner = "Dave";\n}',
            },
          },
          {
            text: 'Execute `a = new Account("Carol")`, then `a.owner = "Dave"`.',
            why: 'The assignment changes the content of the parameter variable only, so `a` now reaches a new object #2. The caller variable is a separate place and is untouched; the change of owner goes to object #2.',
            state:
              '`acc` -> object #1 (owner "Bob"). `a` -> object #2 (owner "Dave"), unreachable after the method returns.',
            learnerCompletes: true,
          },
          {
            text: 'Run `bump(n)` where `bump` does `n++`.',
            why: 'The parameter holds a copy of the number 1. Incrementing the copy leaves the caller `n` at 1.',
            state: 'Caller: `n` = 1.',
          },
        ],
        result: 'After the calls, `acc.owner` is "Bob" and `n` is 1. Verified by running the program under Java 17.',
        incorrectApproach: {
          approach: 'Reasoning that objects are passed by reference, so the final owner is "Dave".',
          whyItFails:
            'If Java passed by reference, assigning to `a` would rebind the caller variable. It does not: `a` is a copy of the reference. Only the first assignment, which goes through the reference, reaches the caller.',
        },
        next: { kind: 'question', id: 'java-contracts-013' },
      },
      {
        id: 'trace-control-flow',
        type: 'worked-example',
        title: 'Worked example: counting evaluations and falling through',
        problem:
          'Predict the number of calls to `check`, the content of the `StringBuilder` and the final value of `i` in the program below.',
        assumptions: ['Java 17.', '`check(r)` increments a static counter and returns `r`.'],
        steps: [
          {
            text: 'Count calls in `check(false) && check(true)`, `check(true) || check(false)` and `check(false) & check(true)`.',
            why: 'Short-circuit operators skip the right operand when the left decides the result; the single `&` does not skip.',
            state: 'First: 1 call. Second: 1 call. Third: 2 calls. Total: 4.',
            code: {
              language: 'java',
              code: 'boolean a = check(false) && check(true);\nboolean b = check(true) || check(false);\nboolean c = check(false) & check(true);',
            },
          },
          {
            text: 'Run `switch (2)` over `case 1: A; case 2: B; case 3: C; break; default: D`.',
            why: 'Execution enters at `case 2` and continues through the following statements until the `break`.',
            state: 'The builder contains "BC".',
          },
          {
            text: 'Follow `break outer` for `i = 2` in the nested loops.',
            why: 'A labelled `break` leaves the labelled outer loop at once, so the update `i++` does not run again.',
            state: '`i` stays 2.',
            learnerCompletes: true,
          },
        ],
        result: 'The program prints 4, BC and 2 (verified by running it under Java 17).',
        incorrectApproach: {
          approach:
            'Treating `&` like `&&` (three calls) and assuming a switch runs only the matching case (output "B").',
          whyItFails:
            'On booleans `&` always evaluates both operands, and a colon-style switch continues into the next case until `break`, so both counts are wrong.',
        },
        next: { kind: 'question', id: 'java-contracts-014' },
      },
      {
        id: 'guided-scope',
        type: 'guided',
        title: 'Guided practice: which variable does each name mean',
        item: { kind: 'question', id: 'java-contracts-011' },
        support:
          'Write down, line by line, which declaration each name refers to: the parameter, the field, the static, the local and the block variable. Remember that braces end the scope of what is declared inside them only. Hints are available.',
      },
      {
        id: 'recall-types',
        type: 'recall',
        title: 'Recall: what the compiler decides from declared types',
        item: { kind: 'question', id: 'java-contracts-012' },
      },
      {
        id: 'apply-pass-by-value',
        type: 'application',
        title: 'Application: what a caller sees after the calls',
        item: { kind: 'question', id: 'java-contracts-013' },
      },
      {
        id: 'apply-control-flow',
        type: 'application',
        title: 'Application: short-circuit, fall-through and labelled break',
        item: { kind: 'question', id: 'java-contracts-014' },
      },
      {
        id: 'recall-defaults',
        type: 'recall',
        title: 'Recall: when a default argument is evaluated',
        item: { kind: 'question', id: 'python-object-001' },
      },
      {
        id: 'transfer-python',
        type: 'transfer',
        title: 'Transfer: the same question in Python',
        item: { kind: 'question', id: 'python-object-005' },
        shift:
          'The language is Python, which describes a call as binding names to the caller objects rather than copying references, but rebinding a parameter and mutating a shared object again have different visibility.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A type fixes the legal values and operations. Java checks declared types before running; Python checks when an operation executes, and hints are not enforced by the interpreter.',
          'Scope is where a name is visible and shadowing hides outer names; lifetime is how long the variable or object exists, and a captured variable keeps its object alive.',
          'Assignment and argument passing copy what a variable holds. Java passes everything by value; for an object that value is a reference, so mutation is visible to the caller and reassignment is not.',
          '`&&` and `||` skip the right operand; `&` does not. A colon-style switch falls through until `break`; a labelled `break` leaves the labelled loop.',
          'Overloads are chosen at compile time from static argument types; a function is best understood by its signature and its side effects, and results should be returned rather than written into arguments.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-types', 'apply-pass-by-value', 'apply-control-flow', 'recall-defaults', 'transfer-python'],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'executed'],
      limitations:
        'JLS 6.3, 6.4, 8.4.1, 14.11, 15.12.2 and 15.23 and the Python FAQ read; worked-example programs run on JDK 17.0.15 (pass by value, flow, redeclared parameter error, describe(5) picks long). Not verified: the Python type-hint statement; production bullets are judgement. Practice items keep their own review.',
      fingerprint: '30371062051de3cc',
    },
  },
])
