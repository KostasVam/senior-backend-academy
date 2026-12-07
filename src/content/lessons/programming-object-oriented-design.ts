import { defineLessons } from '../define'

const md = (...lines: string[]) => lines.join('\n')

/**
 * Programming fundamentals, second lesson (Part 4.1): encapsulation and abstraction, inheritance,
 * polymorphism and composition, interfaces and contracts, dependency injection and inversion. Java 17
 * examples (every program was run). Every practice step reuses an existing mapped item.
 */
export default defineLessons([
  {
    id: 'programming-object-oriented-design',
    title: 'Object-oriented fundamentals: encapsulation, polymorphism, contracts, dependencies',
    objectives: [
      { concept: 'encapsulation-and-abstraction', objective: 'ea-access' },
      { concept: 'encapsulation-and-abstraction', objective: 'ea-invariants' },
      { concept: 'encapsulation-and-abstraction', objective: 'ea-abstraction' },
      { concept: 'inheritance-polymorphism-composition', objective: 'ipc-dispatch' },
      { concept: 'inheritance-polymorphism-composition', objective: 'ipc-inheritance' },
      { concept: 'inheritance-polymorphism-composition', objective: 'ipc-composition' },
      { concept: 'interfaces-and-contracts', objective: 'ic-interface' },
      { concept: 'interfaces-and-contracts', objective: 'ic-contract' },
      { concept: 'interfaces-and-contracts', objective: 'ic-substitution' },
      { concept: 'dependency-injection-and-inversion', objective: 'di-injection' },
      { concept: 'dependency-injection-and-inversion', objective: 'di-container' },
      { concept: 'dependency-injection-and-inversion', objective: 'di-inversion' },
    ],
    level: 2,
    prerequisites: ['values-references-and-parameter-passing'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['values-references-and-parameter-passing'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: interface or abstract class',
        items: [{ kind: 'question', id: 'java-contracts-017' }],
      },
      {
        id: 'encapsulation',
        type: 'explanation',
        title: 'Encapsulation and abstraction',
        depths: {
          refresher: md(
            '- **Encapsulation**: a class alone controls every way its state changes, so its **invariants** (rules that always hold) cannot be broken from outside.',
            '- Java access levels: `private` (the class body, any instance), package-private (no modifier, same package), `protected` (same package plus subclasses, and outside the package only through the subclass type), `public`.',
            '- A `private` field is not enough: returning or storing a mutable object leaks the state.',
            '- **Abstraction**: callers depend on *what* a component does, not *how*. It costs indirection and has to earn it.',
          ),
          foundational: md(
            'A class is more than its fields. It makes promises, the **invariants**: a purchase order total never exceeds its credit limit, a balance is never negative, a list is always sorted. If other code can change the fields freely, nobody can keep those promises. **Encapsulation** (also called information hiding) is the discipline that only the class changes its state, and only through methods that check the rules.',
            '',
            'The language gives access levels to enforce it (JLS 6.6). `private` limits a member to the class body, **per class and not per instance**, so a method can read the private field of another instance of the same class. Package-private (no modifier) limits it to the package. `protected` adds subclasses: inside another package a subclass may use the member only through a reference of its own type (or a subtype), not through a plain superclass reference. `public` is everyone. A good default is the narrowest level that works, because every public or protected member is a promise that other code will rely on.',
            '',
            'Access levels do not close every door. A `private final List<OrderLine> lines` with a public method `lines()` that returns the list hands callers the real list, and `order.lines().add(...)` bypasses every check. The same happens in the other direction when a constructor stores a mutable argument. The fixes are a defensive copy, an unmodifiable view or an immutable type, and a method such as `addLine` that enforces the rule.',
            '',
            '**Abstraction** is the other half. Code that uses `Rates` (an interface with `rateFor(currency)`) does not know whether rates come from a table, a service or a test stub. That freedom is valuable when there are, or soon will be, several implementations or when you must substitute one in a test. It is a cost when it only adds a second name for one class: an interface for every class, each with one implementation, makes the code harder to navigate and gives nothing back. Judge an abstraction by the change it makes cheaper.',
            '',
            'Common misconceptions. "Private means private to the object" is wrong: it is private to the class. "A private field makes a class encapsulated" is wrong when a getter returns the mutable internals. "More abstraction is always better design" is wrong when nothing varies.',
          ),
        },
        simplifications: [
          'Modules (Java 9) add a further limit on public types and are not covered. Nested classes and inheritance rules for package-private are mentioned only briefly.',
        ],
      },
      {
        id: 'polymorphism',
        type: 'explanation',
        title: 'Inheritance, polymorphism and composition',
        depths: {
          refresher: md(
            '- **Inheritance**: a subclass reuses a superclass and may **override** its instance methods.',
            '- **Polymorphism**: a call through a supertype runs the override of the **actual** object (dynamic dispatch). Fields, static methods and the choice among **overloads** use the **declared** types.',
            '- A method with a different parameter type **overloads**; it does not override. `@Override` makes the compiler check.',
            '- Inheritance couples a subclass to the superclass implementation (the *fragile base class*). **Composition** (hold a collaborator, delegate to it) usually adds behaviour more safely.',
          ),
          foundational: md(
            'A subclass inherits the members of its superclass and can **override** instance methods to change what they do. Because every `Circle` is a `Shape`, code written against `Shape` accepts any subclass, and `shape.describe()` runs the version of the object actual class. That is **dynamic dispatch**, and it is the practical meaning of **polymorphism**: new behaviour arrives as a new subclass, without editing the code that calls it, which replaces the `switch` on a type code.',
            '',
            'Dispatch applies only to instance methods, and in two steps (JLS 15.12). At **compile time** the compiler looks in the declared type of the receiver and picks the method signature from the **static** types of the arguments. At **run time** the JVM then runs the override of that signature found in the actual class. Everything else uses declared types: a field named like a superclass field *hides* it and is read through the declared type, and a static method is chosen from the declared type. A method in a subclass with a different parameter type, such as `equals(Money)` next to `equals(Object)`, is an **overload**, an unrelated method that collections never call. `@Override` turns that mistake into a compile error.',
            '',
            'Inheritance is the strongest coupling in the language. A subclass depends on what the superclass methods *do internally*: which public method calls which. If `HashSet.addAll` calls `add` for each element and a subclass counts in both, every element is counted twice, and a later release can change that detail. Inherit only for a true is-a relationship that keeps the superclass contract, and prefer a class that is designed for extension or is final.',
            '',
            '**Composition** holds a collaborator and **delegates** to it. A `CountingSet` that has a `Set` and forwards `add` and `addAll` cannot be broken by the set internal call pattern. Composition behind an interface also composes: wrappers for retry, caching and metrics can be stacked in any order and per client, where a hierarchy would need one subclass per combination.',
            '',
            'Common misconceptions. "The object decides which overload runs" is wrong: the compiler does. "Fields are overridden like methods" is wrong: they are hidden. "Inheritance is the way to reuse code" is wrong more often than not: delegation reuses it without the coupling.',
          ),
          mechanism: md(
            '- During construction the dispatch uses the actual class even in the superclass constructor: an overridden method called there runs before the subclass fields are initialised and sees their default values (`java-runtime-004`).',
            '- A virtual call with a single implementation seen at run time can be inlined by the JIT; one with many implementations cannot.',
            '- A default method resolves conflicts by three rules: a class method beats any interface default, a more specific interface beats a less specific one, and otherwise the class must override and may pick one with `Interface.super.method()`.',
          ),
        },
        simplifications: [
          'Generic subtype relations, covariance of return types and abstract class construction order are only touched on.',
        ],
      },
      {
        id: 'contracts',
        type: 'explanation',
        title: 'Interfaces, abstract classes and contracts',
        depths: {
          refresher: md(
            '- An **interface** is a contract separate from its implementations. A class implements many interfaces but extends one class.',
            '- An **abstract class** can hold instance state and constructors; an interface has only constants and, since Java 8, `default`, `static` (and, since 9, `private`) methods with bodies.',
            '- Adding a `default` method does not force existing implementers to change; adding an abstract method does.',
            '- A contract is more than the signature: **preconditions**, **postconditions** and **invariants**. A subtype must **honour** it (Liskov substitution).',
          ),
          foundational: md(
            'An **interface** says what a type can do without saying how, and a class may promise several contracts at once. An **abstract class** is a partial implementation: it may carry instance fields and constructors that its subclasses build on, but a class can extend only one. A good rule is to publish the contract as an interface and add an abstract base class only when implementations really share state or a sequence of steps. Callers depend on the interface.',
            '',
            'Interfaces can evolve. Since Java 8 they may contain `default` methods (and `static` ones; `private` since 9), so a library can add a method without breaking every implementer. They still cannot hold instance state, and their methods are implicitly `public`.',
            '',
            'The signature is only part of a contract. The documentation of `Comparable.compareTo` promises that `sgn(x.compareTo(y)) == -sgn(y.compareTo(x))` and that the order is transitive; `Object.equals` promises reflexivity, symmetry, transitivity, consistency and `false` for `null`. Such promises are **preconditions** (what a caller must ensure), **postconditions** (what the method guarantees) and **invariants** (what always holds). A class that implements `Comparable` has to keep them even though the compiler does not check them: a `Money` compared by currency and then by amount, and a matching `equals` and `hashCode`, behave correctly in `TreeMap` and `HashMap` alike.',
            '',
            'The **Liskov substitution principle** says that code written against the supertype must keep working with any subtype. A subtype may accept more and promise more, never the reverse. A `ReadOnlyRepository` whose `save` throws `UnsupportedOperationException` expects callers to know its type, which breaks the contract; a subclass that adds a field to `equals` breaks symmetry (`a.equals(b)` true while `b.equals(a)` false) and so breaks every collection that relies on it.',
            '',
            'Common misconceptions. "Interfaces cannot contain code" has been wrong since Java 8. "Abstract classes have no constructor" is wrong: they have, and it initialises their own fields. "If it compiles, it implements the contract" is wrong for everything the signature does not say.',
          ),
        },
        simplifications: [
          'Sealed interfaces and generic bounds are not covered; equals and hashCode are treated in a separate concept.',
        ],
      },
      {
        id: 'dependencies',
        type: 'explanation',
        title: 'Dependency injection and dependency inversion',
        depths: {
          refresher: md(
            '- **Dependency injection**: a class receives its collaborators, usually through its **constructor**, instead of creating them or fetching them from a global.',
            '- It makes the dependency visible and substitutable, so a test passes a stub or a fixed clock.',
            '- A DI **container** (Spring) injects by type; when several beans match it narrows by qualifier, then `@Primary`, then name, and fails at start-up if still ambiguous.',
            '- **Dependency inversion**: high-level policy owns the abstraction and low-level details implement it, so **source dependencies point inward**. A **service locator** hides dependencies and is the opposite of injection.',
          ),
          foundational: md(
            'A class that calls `RateProvider.getInstance()` inside a method has a hidden dependency on a global. To test it you need that global to work, and tests that need different rates cannot run in parallel. **Dependency injection** moves the decision outside: the class declares what it needs, usually as a constructor parameter of an *interface* type, and whoever builds it passes the real thing in production and a stub or a fixed `Clock` in a test. The dependency is now visible in the signature and one shared production instance is still possible.',
            '',
            'Frameworks automate the wiring. A DI **container** such as Spring scans the declared beans and injects each constructor parameter by type. If several beans have the type, it narrows the candidates in steps: qualifiers first (`@Qualifier("legacyGateway")`), then a single `@Primary` among the rest, then it tries to match the parameter or field name to a bean name (which needs parameter names at run time), and if no single winner remains the application fails at start-up with `NoUniqueBeanDefinitionException`. Adding a second bean of a widely used type is therefore a change to every unqualified injection point.',
            '',
            'Injection answers *who creates* a dependency. **Dependency inversion** answers *who owns the abstraction*. In a layered design the business policy should not import the persistence code. Instead the domain defines the interface it needs (a repository **port**) and the infrastructure layer implements it (an **adapter**), so source-code dependencies point from details to policy. In a ports-and-adapters (hexagonal) service, an application service that imports a JPA repository interface and entity from the infrastructure package violates that direction, and the fix is a port in the application or domain package implemented by the JPA adapter.',
            '',
            'A **service locator** (`applicationContext.getBean(name)` called from business code) also decouples from the concrete class, but every user of a service now depends on the locator and the dependency is hidden inside the method body: to see what a class needs you must search its code for locator calls, instead of reading the constructor (Fowler). A locator can be given stubs in a test, so the difference is mainly visibility and coupling to the locator. Prefer injecting a small collaborator, for example a factory or a map of strategies keyed by tenant, so the needs stay visible.',
            '',
            'Common misconceptions. "Dependency injection needs a framework" is wrong: passing a parameter is injection. "An interface for every class is dependency inversion" is wrong: inversion is about ownership and direction, and an interface with one implementation and no reason to vary is cost without benefit.',
          ),
          production: md(
            '- **Prefer constructor injection**: dependencies are required, immutable and visible, and a class cannot be built half-wired.',
            '- **Inject the clock, the random source and ID generators** to make time-dependent code deterministic (`java.time.Clock`).',
            '- **Mark the default bean explicitly and use custom qualifier annotations** rather than string names, which break silently on a rename.',
            '- **Check the dependency direction in the build** with an architecture test, because convention alone erodes.',
          ),
        },
        simplifications: [
          'Build-tool dependency management (versions, transitive dependencies, conflict resolution) is not covered by this lesson.',
        ],
      },
      {
        id: 'dispatch-table',
        type: 'diagram',
        title: 'What is decided at compile time and what at run time',
        purpose:
          'Notice that only the first row depends on the object. The other three are fixed by declared types, which is why `s.name`, `s.kind()` and the overload picked for `show` do not follow the actual class.',
        exhibit: {
          id: 'dispatch-rows',
          kind: 'table',
          title: 'For Shape s = new Circle(), with Circle extending Shape',
          columns: ['Expression', 'Decided by', 'Result in the worked example'],
          rows: [
            ['`s.describe()` (overridden instance method)', 'The actual class, at run time', '`Circle`'],
            ['`s.name` (field declared in both classes)', 'The declared type `Shape`, at compile time', '`shape`'],
            ['`s.kind()` (static method in both)', 'The declared type `Shape`, at compile time', '`S`'],
            [
              '`s.show(new Circle())` (overload `show(Circle)` exists only in `Circle`)',
              'Signature from declared types (only `show(Shape)` visible), then the override at run time',
              '`Circle.show(Shape)`',
            ],
          ],
          caption: 'Outputs verified by running the program on Java 17.',
        },
        alt: 'A table of four expressions on a variable of declared type Shape that refers to a Circle. The overridden instance method describe runs the Circle version because the actual class decides. The field name and the static method kind come from the declared type Shape. The call show with a Circle argument selects the signature show of Shape from the declared types, because Shape has no show of Circle, and the Circle override of that signature then runs.',
      },
      {
        id: 'trace-dispatch',
        type: 'worked-example',
        title: 'Worked example: which method, field and overload',
        problem:
          'Given `class Shape` with a field `name`, an instance method `describe`, a static `kind` and `show(Shape)`, and `class Circle extends Shape` that redeclares `name` and `kind`, overrides `describe` and `show(Shape)` and adds the overload `show(Circle)`, what do `s.describe()`, `s.name`, `s.kind()` and `s.show(new Circle())` return for `Shape s = new Circle()`?',
        assumptions: ['Java 17.', 'The names are those in the diagram.'],
        steps: [
          {
            text: 'Resolve `s.describe()`.',
            why: 'It is an overridden instance method, so after the compiler picks the signature the JVM runs the version of the actual class.',
            state: '`Circle`.',
          },
          {
            text: 'Resolve `s.name` and `s.kind()`.',
            why: 'Fields and static methods are not dispatched. They are looked up in the declared type, `Shape`.',
            state: '`shape` and `S`.',
          },
          {
            text: 'Resolve `s.show(new Circle())` in two steps.',
            why: 'The compiler looks in `Shape` only, finds one candidate `show(Shape)` and fixes that signature. At run time the actual class `Circle` overrides exactly that signature.',
            state: '`Circle.show(Shape)`, not `Circle.show(Circle)`.',
            learnerCompletes: true,
          },
        ],
        result: 'The four lines are Circle, shape, S and Circle.show(Shape). Verified by running it on Java 17.',
        incorrectApproach: {
          approach:
            'Letting the actual object decide everything and answering Circle, circle, C and Circle.show(Circle).',
          whyItFails:
            'Only the choice among overriding instance methods uses the actual class. The field, the static method and the overload are fixed by the declared types at compile time.',
        },
        next: { kind: 'question', id: 'java-contracts-016' },
      },
      {
        id: 'trace-injection',
        type: 'worked-example',
        title: 'Worked example: injecting a clock to test expiry',
        problem:
          'A `SessionPolicy.expired(issuedAt, ttl)` method compares the issue time plus a time to live with the current time. It should be testable for "not yet expired" and "expired" without waiting an hour.',
        assumptions: ['Java 17.', '`java.time.Clock` is the abstraction for "what time is it".'],
        steps: [
          {
            text: 'Replace `Instant.now()` in the method by a `Clock` field set through the constructor.',
            why: 'The dependency on the system clock becomes visible in the signature, and it can be substituted.',
            code: {
              language: 'java',
              code: 'class SessionPolicy {\n    private final Clock clock;\n    SessionPolicy(Clock clock) { this.clock = clock; }\n\n    boolean expired(Instant issuedAt, Duration ttl) {\n        return clock.instant().isAfter(issuedAt.plus(ttl));\n    }\n}',
            },
          },
          {
            text: 'In production wire `Clock.systemUTC()`; in a test pass `Clock.fixed(...)`.',
            why: 'The same class runs with the real or a fixed time, with no change to its code.',
            state:
              'Issued 10:00:00, ttl one hour. Fixed clock 10:30:00 gives `false`; fixed clock 11:00:01 gives `true`.',
            learnerCompletes: true,
          },
        ],
        result:
          'The two tests need no sleeping and cannot be flaky. Output verified by running the class under Java 17.',
        incorrectApproach: {
          approach: 'Keeping `Instant.now()` inside the method and sleeping or mocking a static call in the test.',
          whyItFails:
            'The test depends on real time or on global state, so it is slow or fragile. A hidden dependency cannot be replaced by the caller; a parameter can.',
        },
        next: { kind: 'question', id: 'patterns-creational-002' },
      },
      {
        id: 'guided-dispatch',
        type: 'guided',
        title: 'Guided practice: dispatch, hiding and overloads',
        item: { kind: 'question', id: 'java-contracts-016' },
        support:
          'Use the diagram as a checklist: for each of the four expressions ask whether the actual class or the declared type decides. Hints are available.',
      },
      {
        id: 'recall-access',
        type: 'recall',
        title: 'Recall: who may reach a private, package-private or protected member',
        item: { kind: 'question', id: 'java-contracts-015' },
      },
      {
        id: 'apply-leak',
        type: 'application',
        title: 'Application: an invariant broken from outside',
        item: { kind: 'question', id: 'arch-tactical-001' },
      },
      {
        id: 'apply-fragile-base',
        type: 'application',
        title: 'Application: a subclass that counts twice',
        item: { kind: 'question', id: 'arch-principles-001' },
      },
      {
        id: 'apply-substitution',
        type: 'application',
        title: 'Application: a subtype that broke the contract',
        item: { kind: 'question', id: 'arch-principles-002' },
      },
      {
        id: 'recall-container',
        type: 'recall',
        title: 'Recall: which bean a container injects',
        item: { kind: 'question', id: 'spring-container-004' },
      },
      {
        id: 'transfer-strategy',
        type: 'transfer',
        title: 'Transfer: replacing a type switch with strategies',
        item: { kind: 'question', id: 'patterns-behavioral-001' },
        shift:
          'The problem is a switch on an account type that is repeated in several places, and the polymorphic objects are Spring beans injected as a list, instead of the shapes and clocks used here.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Encapsulation means only the class changes its state, so its invariants hold. `private` is per class, `protected` outside the package only through the subclass type, and returning or storing a mutable object leaks state.',
          'An abstraction earns its cost when implementations or substitutes really vary; an interface for every class does not.',
          'A call through a supertype runs the override of the actual object; fields, statics and the choice among overloads follow declared types. A method with another parameter type overloads and does not override.',
          'Inheritance couples a subclass to the superclass implementation; composition and delegation behind an interface adds behaviour without that coupling and without a subclass per combination.',
          'An interface is a contract, and the contract is more than the signature. A subtype must honour it: it may accept more and promise more, never less.',
          'Inject collaborators through the constructor, inject clocks and other hidden inputs, and let the domain own the abstraction that infrastructure implements so dependencies point inward.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-access',
        'apply-leak',
        'apply-fragile-base',
        'apply-substitution',
        'recall-container',
        'transfer-strategy',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'executed'],
      limitations:
        'JLS 6.6, 8.4.8, 9.4.3 and 15.12 read; dispatch and Clock.fixed programs run on JDK 17.0.15; Fowler, Martin DIP and the Spring qualifier page read. Not verified: HashSet.addAll counting rests on reviewed arch-principles-001; hexagonal claims follow reviewed items; implementing equals is not walked through. Practice items keep their own review.',
      fingerprint: '30ceddfc62b0bc25',
    },
  },
])
