import { code, defineQuestions } from '@/content/define'

export default defineQuestions('architecture-ddd', 'design-principles', [
  {
    id: 'arch-principles-001',
    tags: ['composition-over-inheritance', 'fragile-base-class', 'inheritance', 'java-collections'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Counting insertions in a HashSet subclass',
    prompt:
      'A developer wants to know how many elements callers have tried to insert into a set, including duplicates, so they subclass `HashSet` and count in both `add` and `addAll`.\n\nWhat does the program print when run on Java 17 or Java 21?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        title: 'CountingSetDemo.java',
        code: code`
          import java.util.Collection;
          import java.util.HashSet;
          import java.util.List;

          public class CountingSetDemo {
              static class CountingSet<E> extends HashSet<E> {
                  private int attempts = 0;

                  @Override
                  public boolean add(E e) {
                      attempts++;
                      return super.add(e);
                  }

                  @Override
                  public boolean addAll(Collection<? extends E> c) {
                      attempts += c.size();
                      return super.addAll(c);
                  }

                  int attempts() {
                      return attempts;
                  }
              }

              public static void main(String[] args) {
                  CountingSet<String> tags = new CountingSet<>();
                  tags.add("urgent");
                  tags.addAll(List.of("billing", "urgent", "vip"));
                  System.out.println(tags.attempts() + " " + tags.size());
              }
          }
        `,
        expectedOutput: '7 3\n',
      },
    ],
    options: [
      {
        id: 'four-three',
        text: '`4 3`',
        rationale:
          'This is what the author intended: one attempt from `add` and three from `addAll`. It ignores that `HashSet` inherits `addAll` from `AbstractCollection`, which calls `add` once per element, and that call reaches the overridden `add`.',
      },
      {
        id: 'seven-three',
        text: '`7 3`',
        rationale:
          'Correct. `add("urgent")` counts 1. `addAll` adds 3, then `super.addAll` calls `this.add` for each of the three elements, counting 3 more. The set holds three distinct strings.',
      },
      {
        id: 'six-three',
        text: '`6 3`',
        rationale:
          'This assumes the duplicate `"urgent"` is skipped before `add` is called. The inherited `addAll` calls `add` for every element; `HashSet.add` returns `false` for the duplicate, but the counter has already been incremented.',
      },
      {
        id: 'four-four',
        text: '`4 4`',
        rationale:
          'A set does not keep duplicates, so `size()` is 3, and the attempt count also misses the self-call from the inherited `addAll`.',
      },
      {
        id: 'seven-four',
        text: '`7 4`',
        rationale:
          'The attempt count is right, but `size()` counts distinct elements: `urgent`, `billing` and `vip`.',
      },
    ],
    answer: 'seven-three',
    explanation:
      '`HashSet` does not define its own `addAll`. It inherits the one from `AbstractCollection`, whose documented implementation iterates over the argument and calls `add(e)` for each element. Because `add` is overridden, those calls are dispatched to `CountingSet.add`, so every element of the `addAll` argument is counted twice: once by `attempts += c.size()` and once by the self-call.\n\nStep by step: `add("urgent")` makes it 1. `addAll` of three elements adds 3 (now 4) and then calls `add` three times (now 7). The duplicate `"urgent"` is rejected by the set, but only after the counter ran. `size()` is 3.\n\nThis is the **fragile base class** problem. The subclass is correct only if it knows how the superclass uses its own overridable methods, which is an implementation detail that a superclass is free to change. Overriding only `add` would give the right answer today and the wrong one if a future `addAll` stopped delegating.\n\nThe robust design is **composition**: a class that implements `Set<E>`, holds a `Set<E>` and forwards to it, counting in its own `add` and `addAll`. The wrapped set\'s internal self-use no longer reaches the counting code, and the wrapper works for any `Set` implementation, not only `HashSet`.',
    productionImplications:
      'Subclassing concrete library or framework classes ties your code to their internals, and upgrades then break it without any compile error: counts drift, events fire twice, validation runs twice or not at all. The same failure appears with framework base classes that call their own hooks in an undocumented order. In code review, treat `extends` on a class you do not own as a design decision that needs a reason; prefer wrapping and delegating, or extension points the library documents for that purpose.',
    misconceptions: [
      {
        claim: 'Calling `super.addAll(c)` only runs the superclass code, so the subclass override of `add` is not involved.',
        correction:
          '`super.addAll` runs the inherited implementation, but any overridable method it calls on `this`, such as `add`, is still dispatched dynamically to the subclass override.',
      },
      {
        claim: 'Inheritance is the natural way to add behaviour to an existing class.',
        correction:
          'Inheritance shares the implementation and exposes the subclass to every internal decision of the superclass. Composition adds behaviour through the public interface only, which is stable by contract.',
      },
    ],
    modelAnswer:
      'It prints 7 3. The addAll override adds three, then super.addAll runs AbstractCollection\'s implementation, which calls add for each element, and that is our overridden add, so each element is counted again. The set only holds three distinct strings. The point is that the subclass depends on how HashSet uses its own methods, which is an implementation detail. I would replace the inheritance with a forwarding wrapper that implements Set and delegates to a contained set, so the count no longer depends on the internals of the class I am extending.',
    followUps: [
      {
        prompt: 'If you delete the `addAll` override, the output becomes correct. Why is that still not a good fix?',
        difficulty: 'intermediate',
        keyPoints: [
          'It relies on the inherited `addAll` continuing to call `add`, which is an implementation choice of the superclass',
          'A future JDK or a different `Set` implementation could add elements without calling `add`, silently breaking the count',
          'The subclass still inherits every other mutation path, such as `Collection.removeIf` or iterator removal, and has to reason about each one',
          'A forwarding wrapper depends only on the documented `Set` contract',
        ],
      },
      {
        prompt: 'When is inheritance from a class the right tool?',
        difficulty: 'advanced',
        keyPoints: [
          'When the subclass really is a subtype that honours the full contract of the superclass (substitutability)',
          'When the superclass is designed and documented for extension, including which methods it calls on itself',
          'Within one package or module where the same team owns both classes and changes them together',
          'Sealed hierarchies that model a closed set of variants are a different, legitimate use',
        ],
      },
    ],
    prerequisites: ['Method overriding and dynamic dispatch', 'Java collections'],
    versions: [
      {
        tech: 'Java',
        range: '17 and 21 (executed)',
        note: 'The result depends on HashSet inheriting AbstractCollection.addAll, an implementation choice a later JDK could change; that dependency is the point of the question.',
      },
    ],
    references: [
      { title: 'AbstractCollection (Java SE 21 API): addAll implementation note', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/AbstractCollection.html', kind: 'official' },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 18, Favor composition over inheritance' },
    ],
    hints: ['Which class actually implements `addAll` for a `HashSet`?', 'What does that implementation call for each element?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'arch-principles-002',
    tags: ['liskov-substitution', 'solid', 'contracts', 'python'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A blob store that broke the nightly backup',
    prompt:
      'A nightly backup job is written against the `BlobStore` abstraction and has run for months with `LocalDiskStore`. After the configuration was switched to `InlineDbStore`, the job started failing on some nights. Nothing else changed.\n\nSelect the **two lines** that make `InlineDbStore` unsafe to substitute for `BlobStore`.',
    snippet: {
      language: 'python',
      code: code`
        import hashlib
        import os
        from abc import ABC, abstractmethod


        class InvalidKeyError(Exception):
            pass


        class BlobStore(ABC):
            @abstractmethod
            def put(self, key: str, data: bytes) -> None:
                """Store data under key, replacing any existing value.

                Accepts any non-empty key and payloads of any size.
                Raises InvalidKeyError if key is empty.
                """


        class LocalDiskStore(BlobStore):
            def __init__(self, root: str) -> None:
                self._root = root

            def put(self, key: str, data: bytes) -> None:
                if not key:
                    raise InvalidKeyError(key)
                name = hashlib.sha256(key.encode()).hexdigest()
                with open(os.path.join(self._root, name), "wb") as f:
                    f.write(data)


        class InlineDbStore(BlobStore):
            MAX_INLINE = 64 * 1024

            def __init__(self, conn) -> None:
                self._conn = conn

            def put(self, key: str, data: bytes) -> None:
                if not key:
                    raise InvalidKeyError(key)
                if len(data) > self.MAX_INLINE:
                    raise ValueError("payload too large for inline storage")
                self._conn.execute(
                    "INSERT INTO blobs(key, data) VALUES (?, ?) "
                    "ON CONFLICT(key) DO UPDATE SET data = excluded.data",
                    (key, data),
                )
      `,
    },
    answer: [41, 42],
    lineNotes: {
      '16': 'The contract allows exactly this failure. Raising `InvalidKeyError` for an empty key is what every caller already handles.',
      '27': 'Hashing the key keeps any non-empty key usable as a file name, so this honours "accepts any non-empty key".',
      '28': 'Mode `"wb"` truncates an existing file, which implements "replacing any existing value".',
      '33': 'A constant on its own changes nothing. The violation is where it is used to refuse input that the contract accepts.',
      '39': 'Same check and same exception as the contract: substitutable.',
      '44': 'The upsert implements the replace semantics the contract requires.',
    },
    explanation:
      'The Liskov substitution principle says that code written against a type must keep working with any subtype. In terms of contracts: a subtype may not **strengthen preconditions** (demand more of the caller) or **weaken postconditions** (promise less).\n\nThe `BlobStore.put` contract accepts payloads of any size and names one failure, `InvalidKeyError` for an empty key. Lines 41 and 42 add a new precondition, payloads of at most 64 KiB, and a failure that callers have no reason to handle. The backup job is correct with respect to the abstraction it was written for, and it breaks only on nights when some blob is larger than the limit. That is the signature of an LSP violation: the bug appears in the caller, but the cause is the subtype.\n\nThe other lines honour the contract: the empty-key check matches it, `LocalDiskStore` accepts any key by hashing it, and both implementations replace existing values.\n\nFixes, in order of preference: make `InlineDbStore` meet the contract (store large payloads elsewhere and keep a pointer inline), or change the abstraction honestly, for example by declaring a maximum size on `BlobStore` that callers can query, and then update every caller. Leaving the abstraction as it is and documenting the limit only on the subclass keeps the trap in place.',
    productionImplications:
      'LSP violations show up as failures that depend on data, not on code paths: the nightly job that fails only when one customer uploads a large file, the cache implementation that returns `None` where the interface promised a value. Tests written against the abstraction catch them if the same contract test suite runs against every implementation, which is cheap to set up with a parametrised test fixture. When an implementation genuinely cannot meet the contract, the abstraction is wrong, and the fix is to change the interface and its callers deliberately rather than to add `isinstance` checks in callers.',
    misconceptions: [
      {
        claim: 'If a subclass implements every abstract method with the right signature, it satisfies the Liskov substitution principle.',
        correction:
          'Signatures are the syntactic part. LSP is about behaviour: accepted inputs, results, side effects and the exceptions callers must expect. A subclass with identical signatures can still break every caller.',
      },
      {
        claim: 'Raising a new exception in a subclass is fine as long as it is documented on the subclass.',
        correction:
          'Callers depend on the abstraction and never see the subclass documentation. A new failure mode for valid input strengthens the precondition and breaks substitutability.',
      },
    ],
    modelAnswer:
      'The contract on BlobStore says put accepts payloads of any size and only fails for an empty key. InlineDbStore adds a size limit on lines 41 and 42 and throws a ValueError that no caller expects. That is a strengthened precondition, so the subtype is not substitutable, and the backup job fails only on the nights when a blob is larger than 64 KiB. I would either make InlineDbStore meet the contract, for example by offloading large payloads and storing a reference, or change the abstraction openly so that callers can see the limit. And I would run one contract test suite against every implementation so this is caught before deployment.',
    followUps: [
      {
        prompt: 'How would you write tests that catch this class of problem for every current and future implementation?',
        difficulty: 'intermediate',
        keyPoints: [
          'One contract test suite written against the abstraction, parametrised over all implementations',
          'Cases taken from the documented contract: empty key, overwrite, large payloads, unusual characters in keys',
          'New implementations are added to the parameter list, so they cannot ship without passing the contract',
          'Property-based tests with generated sizes and keys are a natural fit',
        ],
      },
      {
        prompt: 'The database genuinely cannot hold large values inline. What are the honest design options?',
        difficulty: 'advanced',
        keyPoints: [
          'Keep the contract and implement it: store large payloads in object storage and keep a reference inline',
          'Change the abstraction: expose the limit, or split into two interfaces with different guarantees, and update callers',
          'Choose per use case: the backup job needs the unlimited contract, a small-config store may not',
          'Avoid caller-side type checks, which spread knowledge of the subclasses through the codebase',
        ],
      },
    ],
    prerequisites: ['Abstract base classes', 'Design by contract'],
    versions: [],
    references: [
      { title: 'Barbara Liskov and Jeannette Wing: A Behavioral Notion of Subtyping', kind: 'paper', locator: 'ACM TOPLAS 16(6), 1994, sections 1 to 3' },
      { title: 'Clean Architecture (Martin)', kind: 'book', locator: 'Chapter 9, LSP: The Liskov Substitution Principle' },
      { title: 'Python documentation: abc module', url: 'https://docs.python.org/3.11/library/abc.html', kind: 'official' },
    ],
    hints: ['Compare what the docstring promises with what each implementation accepts.'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-principles-003',
    tags: ['solid', 'single-responsibility', 'open-closed', 'interface-segregation', 'dependency-inversion'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Five code review findings and the principle behind each',
    prompt:
      'Match each code review finding with the design principle it most directly violates. Two principles are not used.',
    left: [
      {
        id: 'invoice-service',
        text: '`InvoiceService` formats PDFs, computes VAT and sends e-mails. Last sprint a change requested by the tax team broke the e-mail layout.',
      },
      {
        id: 'payment-switch',
        text: 'Each new payment provider means editing the same `switch` statement in `PaymentRouter`, and the last two additions each broke an existing provider.',
      },
      {
        id: 'read-only-repo',
        text: '`ReadOnlyAccountRepository` implements `AccountRepository` and throws `UnsupportedOperationException` from `save`, so callers now check the runtime type before saving.',
      },
      {
        id: 'fat-gateway',
        text: 'A reporting job depends on the 23-method `OrderGateway` interface, uses two of its methods, and has to be rebuilt and redeployed whenever any of the other 21 change.',
      },
      {
        id: 'redis-in-domain',
        text: 'The pricing rules in the domain package call `RedisTemplate` directly to cache exchange rates, so the rules cannot be unit-tested without a running Redis.',
      },
    ],
    right: [
      { id: 'srp', text: 'Single responsibility principle' },
      { id: 'ocp', text: 'Open/closed principle' },
      { id: 'lsp', text: 'Liskov substitution principle' },
      { id: 'isp', text: 'Interface segregation principle' },
      { id: 'dip', text: 'Dependency inversion principle' },
      { id: 'demeter', text: 'Law of Demeter' },
      { id: 'dry', text: 'Don\'t repeat yourself (DRY)' },
    ],
    pairs: {
      'invoice-service': 'srp',
      'payment-switch': 'ocp',
      'read-only-repo': 'lsp',
      'fat-gateway': 'isp',
      'redis-in-domain': 'dip',
    },
    explanation:
      '- **Single responsibility**: a module should have one reason to change, meaning one group of people whose requests change it. Tax rules, document layout and messaging serve different stakeholders; putting them in one class lets a tax change break the e-mail.\n- **Open/closed**: adding a variant should mean adding code, not editing code that already works. A central `switch` on provider type must be reopened for every provider. A `PaymentProvider` interface with one implementation per provider, selected by a registry, closes the router against that kind of change.\n- **Liskov substitution**: a subtype must honour the contract of its supertype. A repository whose `save` throws is not substitutable, and the runtime type checks in callers are the symptom. The usual repair is to split the interface into reading and writing parts, which is interface segregation applied as the fix.\n- **Interface segregation**: clients should not depend on methods they do not use. The reporting job is coupled to 21 methods that are irrelevant to it; a narrow interface for what it needs removes that coupling.\n- **Dependency inversion**: high-level policy should not depend on low-level details; both depend on abstractions owned by the policy. The pricing rules should depend on an exchange-rate port they define, implemented by a Redis-backed adapter.\n\nThe Law of Demeter (talk only to your immediate collaborators, not to `a.getB().getC()`) and DRY (one authoritative representation of each piece of knowledge) describe other problems.',
    productionImplications:
      'Principles are useful in reviews when the finding is tied to a cost the team actually pays: the incident where a tax change broke e-mails, the redeploy caused by an unrelated interface change, the test suite that needs Redis. Citing the principle alone tends to start an argument; citing the change history or the incident tends to end it. The same symptoms are measurable: files that change for unrelated tickets, interfaces whose clients use a small fraction of their methods, domain packages that import infrastructure libraries.',
    misconceptions: [
      {
        claim: 'The single responsibility principle means a class should do only one thing or have only one method.',
        correction:
          'It is about reasons to change: one actor or source of requirements per module. A class can have many methods that all serve the same responsibility.',
      },
      {
        claim: 'Dependency inversion is the same as dependency injection.',
        correction:
          'Injection is how a dependency is supplied at run time. Inversion is about which way source-code dependencies point: the policy owns the abstraction and the detail implements it.',
      },
    ],
    modelAnswer:
      'The invoice service has three reasons to change, tax, layout and messaging, so that is single responsibility. The switch that must be edited for every provider is open/closed: adding a provider should mean adding a class. A read-only repository that throws from save breaks Liskov, which is why callers started checking types; the usual fix is to split the interface. The reporting job depending on 21 methods it never calls is interface segregation. And pricing rules calling RedisTemplate directly is dependency inversion: the rules should own an exchange-rate port and Redis should sit behind an adapter.',
    followUps: [
      {
        prompt: 'For the payment router, when would you keep the `switch` instead of introducing an interface per provider?',
        difficulty: 'intermediate',
        keyPoints: [
          'When the set of variants is small, stable and owned by one team',
          'When the variants differ only in data, a table or configuration is simpler than polymorphism',
          'Sealed types with exhaustive switches give compile-time checks when a variant is added, which addresses the risk differently',
          'Open/closed matters most along the axis that actually changes often',
        ],
      },
    ],
    prerequisites: ['Object-oriented design basics'],
    versions: [],
    references: [
      { title: 'Clean Architecture (Martin)', kind: 'book', locator: 'Part III, Design Principles, chapters 7 to 11' },
      { title: 'Robert C. Martin: The Single Responsibility Principle', url: 'https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-principles-004',
    tags: ['dry', 'coupling', 'incidental-duplication', 'wrong-abstraction'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Two identical thirty-day checks in different modules',
    prompt:
      'In a modular monolith, the billing module marks an invoice as overdue when more than 30 days have passed since its due date. The collections module sends a first reminder when more than 30 days have passed since the due date. Both contain the same line: `return daysBetween(dueDate, today) > 30;`\n\nA developer proposes extracting it into a shared `isOverdue(dueDate, today)` helper in a common module, citing DRY.\n\nWhich statements are correct? Select all that apply.',
    options: [
      {
        id: 'knowledge',
        text: 'DRY concerns one authoritative representation of each piece of knowledge, so identical code for two different business rules is not a DRY violation.',
        rationale:
          'Correct. The original formulation of DRY is about knowledge, not text. Two rules owned by different parts of the business can look the same today and still be separate pieces of knowledge.',
      },
      {
        id: 'coupling',
        text: 'Sharing the helper couples the two rules: if collections moves its reminder to 21 days, the helper needs a parameter or billing may change by accident.',
        rationale:
          'Correct. A shared implementation creates a dependency between the modules. When the rules diverge, the usual reaction is to add parameters to the shared code, which is how a wrong abstraction grows.',
      },
      {
        id: 'same-reason',
        text: 'A useful test is whether the two checks must change together for the same reason, which the business can answer and a code comparison cannot.',
        rationale:
          'Correct. The question is whether both lines derive from one rule, for example one contractual payment term, or from two policies owned by different people. The diff cannot tell you that.',
      },
      {
        id: 'contract-term',
        text: 'If both 30-day figures come from one contractual payment term, a single shared definition of that term is the right design.',
        rationale:
          'Correct. Then it is one piece of knowledge, and two copies would drift. The shared definition belongs with whichever module owns the payment terms, exposed through its API.',
      },
      {
        id: 'rule-of-three',
        text: 'Once a third module adds the same check, the rule of three makes extraction the right call, whatever business rule each copy represents.',
        rationale:
          'Incorrect. The rule of three is a heuristic about when enough examples exist to see a real abstraction. Counting copies cannot turn three different rules into one.',
      },
      {
        id: 'free',
        text: 'A shared helper costs nothing while the rules agree, so extracting it now is free and any divergence can be handled when it happens.',
        rationale:
          'Incorrect. The cost starts immediately: a new cross-module dependency and a shared release unit. When divergence comes, it is rarely handled by copying back; the shared code usually accumulates flags instead.',
      },
    ],
    answer: ['knowledge', 'coupling', 'same-reason', 'contract-term'],
    explanation:
      'DRY, as introduced in *The Pragmatic Programmer*, states that every piece of knowledge must have a single, unambiguous, authoritative representation. It is not a rule against similar-looking code.\n\nHere the code is identical, but the two lines may encode different knowledge: when billing considers an invoice overdue (which might affect interest or credit status), and when collections chooses to start contacting a customer (a policy collections may tune on its own). If those are separate decisions, the duplication is **incidental**, and merging the code couples two modules that should evolve independently. When collections changes its timing, the shared helper either gains a parameter for one caller or changes behaviour for both.\n\nIf, on the other hand, both numbers derive from one fact, such as a contractual payment term, they are one piece of knowledge. Then the right move is a single definition owned by the module responsible for payment terms, not a generic helper in a common module.\n\nThe decision therefore depends on domain information, which is why the senior move is to ask whoever owns the rules rather than to apply DRY mechanically.',
    productionImplications:
      'Shared "common" or "utils" modules are one of the main ways boundaries in a modular monolith erode: every module depends on them, so every change to them is a change to everything. Before extracting shared code across module or service boundaries, check who owns the rule and how often each copy has changed in version history. Duplicating a small piece of logic across a boundary is often cheaper than coupling the release of two teams. Within one module, where the same team owns both copies, the balance shifts towards removing duplication.',
    misconceptions: [
      {
        claim: 'Any duplicated code is a DRY violation.',
        correction:
          'DRY concerns knowledge. Code that is identical by coincidence represents different knowledge and may legitimately be duplicated.',
      },
      {
        claim: 'Extracting shared code is always reversible at no cost.',
        correction:
          'Once several callers depend on the shared code and it has accumulated parameters, separating them again requires understanding every caller. "Duplication is far cheaper than the wrong abstraction" is a common summary of that experience.',
      },
    ],
    modelAnswer:
      'I would not extract it yet. DRY is about knowledge, not identical text, and these may be two different rules: when billing treats an invoice as overdue, and when collections decides to send a reminder. If collections moves to 21 days, a shared helper either changes billing by accident or grows a flag. So I would ask the business whether both come from one payment term. If they do, that term should have one definition, owned by the module responsible for payment terms. If they do not, the duplication is incidental and I keep both lines.',
    followUps: [
      {
        prompt: 'In a microservices setting, the same question arises for a shared library containing domain classes. What is different?',
        difficulty: 'advanced',
        keyPoints: [
          'A shared library forces coordinated upgrades and can bring back lockstep releases',
          'Domain classes in a shared library leak one context\'s model into others',
          'Libraries for genuinely generic, stable concerns (logging, tracing, money arithmetic) are acceptable',
          'Business rules that one service owns should be exposed through its API or events, not copied as code',
        ],
      },
    ],
    prerequisites: ['Coupling and cohesion', 'Modular monolith basics'],
    versions: [],
    references: [
      { title: 'The Pragmatic Programmer, 20th anniversary edition (Thomas, Hunt)', kind: 'book', locator: 'Topic 9, DRY: The Evils of Duplication' },
      { title: 'Sandi Metz: The Wrong Abstraction', url: 'https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction', kind: 'article' },
      { title: 'Martin Fowler: Beck Design Rules', url: 'https://martinfowler.com/bliki/BeckDesignRules.html', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: '1278f7598cd1cf4e', limitations: 'Options reworded to remove answer cues on 2026-12-07; wording changes only, no new factual claims were added.' },
  },
  {
    id: 'arch-principles-005',
    tags: ['composition-over-inheritance', 'decorator', 'cross-cutting-concerns', 'java'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Adding circuit breaking to a hierarchy of HTTP clients',
    prompt:
      'A service talks to nine downstream APIs through a hierarchy rooted at an abstract `HttpClientBase`. Over time it grew subclasses such as `RetryingClient`, `CachingClient`, `RetryingCachingClient` and `MeteredRetryingClient`, each overriding `send`.\n\nNow some downstreams also need circuit breaking, and each downstream needs its own combination of retry, caching, metrics and circuit breaking, sometimes in a different order (for example caching outside retry for one API, inside it for another).\n\nWhich design handles this best?',
    options: [
      {
        id: 'decorators',
        text: 'Define a `Client` interface and write retry, caching, metrics and circuit breaking as separate wrappers that each hold a `Client`, composed per downstream when the clients are configured.',
        rationale:
          'Correct. Each concern is written once, any combination and order is a matter of wiring, and adding a fifth concern means one new wrapper instead of a new set of subclasses.',
      },
      {
        id: 'flags',
        text: 'Merge the subclasses into one `ConfigurableClient` whose `send` method checks a boolean flag per concern, set from configuration for each downstream.',
        rationale:
          'All concerns end up interleaved in one method, the order between them is fixed in code, and every new concern edits the same class. Combinations become configuration, but the design is closed to new concerns and hard to test.',
      },
      {
        id: 'default-methods',
        text: 'Turn each concern into an interface with a default `send` method, so that a client class can implement any combination of `Retrying`, `Caching` and `Metered`.',
        rationale:
          'Interfaces cannot hold instance state such as a cache, breaker state or counters. When two interfaces provide a default `send`, the implementing class must override it and resolve the conflict by hand, so each combination still needs its own class.',
      },
      {
        id: 'deeper',
        text: 'Insert a `CircuitBreakingClient` level between `HttpClientBase` and the existing subclasses, so that every client inherits circuit breaking and can disable it by overriding a hook.',
        rationale:
          'This forces the new concern on every subclass and still cannot express different orders. The hierarchy keeps growing along every new axis.',
      },
      {
        id: 'template',
        text: 'Give `HttpClientBase` a template method with hooks such as `beforeSend`, `onFailure` and `afterReceive`, and have each subclass override the hooks it needs.',
        rationale:
          'The hooks remove some duplication, but each combination of behaviours still needs its own subclass, and a hook such as `onFailure` must serve retry and circuit breaking at once, which couples them.',
      },
    ],
    answer: 'decorators',
    explanation:
      'With inheritance, independent concerns multiply: four optional concerns give up to 16 combinations, more if order matters, and each combination is a class. That is the classic sign that the variation should be expressed by **composition**.\n\nThe decorator approach gives each concern one class that implements `Client` and wraps another `Client`:\n\n```java\nClient client = new Metered(\n    new CircuitBreaking(\n        new Retrying(\n            new HttpClientImpl(baseUrl), retryPolicy),\n        breakerConfig),\n    registry);\n```\n\nThe order of wrapping is the order of execution, so "cache outside retry" and "cache inside retry" are two wirings of the same classes. Each wrapper is testable alone with a fake inner client. Resilience libraries such as Resilience4j follow this model.\n\nWhy the alternatives fall short: flags centralise all concerns in one method with a fixed order; Java interfaces cannot carry instance state, and conflicting default methods must be resolved by an override in every implementing class; a deeper hierarchy or template hooks keep one class per combination.\n\nThe order is not cosmetic. A circuit breaker inside a retry counts each attempt; outside it, it counts each logical call. Retries outside a breaker keep calling while the breaker is open unless they recognise its exception.',
    productionImplications:
      'Composition makes the resilience setup of each downstream explicit and reviewable in one place, which matters during incidents: you can see whether a given API retries, with what budget, and whether the breaker sees individual attempts or whole calls. Misordered wrappers cause real outages, for example retries multiplying load on a failing dependency because they sit outside a breaker that only sees one call. Expose metrics per wrapper (retry attempts, breaker state transitions, cache hit rate) so the composed behaviour is observable.',
    misconceptions: [
      {
        claim: 'Default methods in Java interfaces give you mixins, so behaviour can be combined freely.',
        correction:
          'Default methods cannot hold instance state, and when two inherited defaults have the same signature the class must override the method itself. They suit small stateless conveniences, not stateful cross-cutting behaviour.',
      },
      {
        claim: 'The order of resilience wrappers does not matter as long as all of them are present.',
        correction:
          'Order defines semantics: what the breaker counts, whether cached responses bypass retries, whether timeouts apply per attempt or per call.',
      },
    ],
    modelAnswer:
      'I would replace the hierarchy with composition. A Client interface, a plain HTTP implementation, and one wrapper per concern: retry, caching, metrics, circuit breaker, each holding another Client. Each downstream gets its own composition at configuration time, and the order of wrapping is explicit, which matters, because a breaker inside a retry counts attempts and outside it counts calls. Flags would pile every concern into one method with a fixed order, default methods cannot hold the state a cache or breaker needs, and deeper inheritance just multiplies classes for every new combination.',
    followUps: [
      {
        prompt: 'For one downstream you wrap retry around a circuit breaker. What happens when the breaker opens, and how should the retry behave?',
        difficulty: 'advanced',
        keyPoints: [
          'Each retry attempt hits the open breaker and fails fast with a "call not permitted" error',
          'Retrying on that error wastes the retry budget and adds latency without reaching the downstream',
          'The retry policy should treat the breaker-open exception as non-retryable, or the breaker should sit outside the retry',
          'Retry budgets and jittered backoff still apply to genuine transient failures',
        ],
      },
    ],
    prerequisites: ['Decorator pattern', 'Retries and circuit breakers'],
    versions: [{ tech: 'Java', range: '8+', note: 'Default methods in interfaces exist since Java 8; interfaces still cannot declare instance fields.' }],
    references: [
      { title: 'Java Language Specification (SE 21): 9.4.1.3 Inheriting Methods with Override-Equivalent Signatures', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-9.html#jls-9.4.1.3', kind: 'spec' },
      { title: 'Design Patterns (Gamma, Helm, Johnson, Vlissides)', kind: 'book', locator: 'Chapter 4, Decorator' },
      { title: 'Effective Java, 3rd edition (Bloch)', kind: 'book', locator: 'Item 18, Favor composition over inheritance' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-principles-006',
    tags: ['dependency-inversion', 'abstraction-cost', 'yagni', 'code-review', 'spring'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Reviewing a service with an interface for every class',
    prompt:
      'You are reviewing a new Spring Boot service written by a capable mid-level engineer. Every class has an interface with exactly one implementation (`OrderService` and `OrderServiceImpl`, `PriceCalculator` and `PriceCalculatorImpl`, and so on), every layer boundary has a mapper, and there is a generic `BaseRepository<T, ID>` with its own abstract implementation. The author points to SOLID and the dependency inversion principle as the reason.\n\nYou think much of this is over-engineered. How do you decide when an abstraction earns its cost, and what feedback do you give?',
    rubric: [
      { id: 'dip-meaning', text: 'Explains that dependency inversion is about the direction of dependencies across boundaries (policy owns the abstraction, details implement it), not about an interface per class', weight: 3, level: 'must' },
      { id: 'criteria', text: 'Gives concrete criteria for an abstraction: it crosses a boundary to I/O or another team, the dependency is volatile, several implementations exist or are planned, or it is a needed test seam', weight: 3, level: 'must' },
      { id: 'cost', text: 'Names the costs of unneeded abstraction: indirection when navigating, more files per change, mappers that copy fields, and abstractions that fit the first implementation and resist the second', weight: 2, level: 'must' },
      { id: 'keep-some', text: 'Distinguishes which abstractions to keep (ports to databases and external APIs, module APIs) from those to remove (single-implementation internal services)', weight: 2, level: 'senior' },
      { id: 'tooling-facts', text: 'Corrects the tooling assumptions: Spring can proxy classes, Mockito can mock concrete classes, and extracting an interface later is a cheap refactoring inside one codebase', weight: 2, level: 'senior' },
      { id: 'reversibility', text: 'Contrasts internal code, where abstractions can be added when needed, with published interfaces between teams, where changing later is expensive', weight: 2, level: 'senior' },
      { id: 'feedback', text: 'Delivers feedback constructively: acknowledges the intent, explains with examples from this code, proposes a concrete change, and separates must-fix from preference', weight: 2, level: 'senior' },
      { id: 'team-standard', text: 'Turns the disagreement into a team convention (short guideline or decision record, examples, architecture tests) rather than repeated review debates', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Says interfaces are always good practice, or that they should never be used',
      'Equates dependency injection with dependency inversion',
      'Gives feedback that dismisses the author without explaining the trade-off',
      'Recommends removing the abstractions over the database or external APIs as well',
      'Treats the question as purely aesthetic, without naming costs or benefits',
    ],
    explanation:
      '**What dependency inversion actually asks.** High-level policy should not depend on low-level details; both should depend on abstractions, and the abstraction belongs to the policy side. The principle is about the direction of source-code dependencies across a boundary, for example between pricing rules and a database or a payment provider. It does not ask for an interface in front of every class. `OrderService` and `OrderServiceImpl` in the same package, owned by the same team and with one implementation, invert nothing.\n\n**When an abstraction pays.** Good reasons include:\n\n- It sits at a boundary to something volatile or slow: a database, a message broker, a third-party API. The core depends on a port, and adapters can change.\n- It is a published contract between modules or teams, where a stable interface lets each side change independently.\n- There are several implementations now, or a concrete plan for them.\n- It is a test seam you actually need, typically for I/O.\n\n**What it costs.** Every interface adds a hop when reading code, a file to change when the signature changes, and a name to invent. Mappers between identical shapes copy fields and introduce bugs. Generic base repositories tend to fit the first entity and fight the second. An abstraction designed before the second use case usually has the wrong shape for it.\n\n**Tooling facts that remove false reasons.** Spring Boot proxies classes by default (CGLIB), so `@Transactional` does not need an interface. Mockito can mock concrete classes. Inside one codebase, "extract interface" is an automated refactoring that takes minutes when a second implementation arrives. Across a team or service boundary, that is not true, which is exactly where interfaces should be designed with care.\n\n**Feedback.** Acknowledge the goal (testability, loose coupling), point to concrete places where an interface adds nothing, keep the ports to persistence and external systems, and propose removing the single-implementation internal interfaces. Separate blocking issues from preferences, and if the team keeps disagreeing, settle it once in a short guideline.',
    productionImplications:
      'Over-abstraction has a run-time cost only rarely; its cost is in change. A feature that touches an interface, an implementation, two mappers and a base class takes longer, reviews are larger, and new joiners navigate more indirection during incidents. Under-abstraction has the opposite cost: domain logic tangled with a vendor SDK that cannot be upgraded or tested in isolation. Teams that write down where abstractions are expected (ports at I/O boundaries, module APIs) and enforce that with architecture tests get consistency without debating it in every review.',
    misconceptions: [
      {
        claim: 'Spring needs interfaces to apply transactions and other proxies.',
        correction:
          'Spring Boot uses class-based (CGLIB) proxies by default, so a concrete class with `@Transactional` methods is proxied without an interface. Final classes and final methods are the limitation.',
      },
      {
        claim: 'You need an interface to mock a dependency in unit tests.',
        correction:
          'Mockito mocks concrete classes. More importantly, in-process collaborators are often better tested for real, with fakes reserved for I/O boundaries.',
      },
      {
        claim: 'Adding an interface early is cheap insurance.',
        correction:
          'It has a carrying cost on every change, and an interface designed for one implementation rarely fits the second. Inside one codebase, adding it when the second implementation appears is cheap and better informed.',
      },
    ],
    modelAnswer:
      'I would start by agreeing with the goal, loose coupling and testability, and then separate where it is achieved from where it is only ceremony. Dependency inversion is about the direction of dependencies across a boundary: the pricing rules should not depend on the database or the payment SDK, so they own a port and an adapter implements it. An interface in front of OrderServiceImpl, in the same package, with one implementation, inverts nothing; it just adds a hop.\n\nMy criteria for an abstraction are: does it sit at a boundary to I/O or another team, is the dependency volatile, are there several implementations, or is it a test seam I need. Repository ports and external API clients pass that test, so I keep them. Internal services with one implementation, mappers between identical shapes and a generic base repository mostly do not.\n\nI would also clear up two common reasons: Spring proxies classes by default, so transactions do not need interfaces, and Mockito can mock classes. Inside one codebase, extracting an interface later takes minutes, whereas between teams an interface is a contract and deserves design up front.\n\nIn the review I would mark the ports as fine, suggest removing the single-implementation interfaces with one or two concrete examples, and say which comments are preferences. If it keeps coming up, I would write a short team guideline so we stop arguing about it per pull request.',
    followUps: [
      {
        prompt: 'The author replies that the interfaces make it easy to swap implementations later. How do you respond?',
        difficulty: 'advanced',
        keyPoints: [
          'Ask which swap is realistic; for internal services there usually is none planned',
          'Inside one codebase, introducing an interface when the second implementation appears is a quick, tool-supported refactoring',
          'An interface designed now encodes assumptions of the first implementation and often has to change anyway',
          'Where a swap is realistic (vendor SDK, storage engine), the abstraction is justified and should be kept',
        ],
        modelAnswer:
          'I would ask which swap they have in mind. For a payment provider or a storage engine, that is realistic and I would keep the abstraction. For OrderServiceImpl there is no second implementation anyone can name. Inside one codebase, the IDE extracts an interface in a minute when the need is real, and by then we know what the second implementation requires, so the interface will have the right shape. An interface written today for a hypothetical second implementation usually encodes the first one and has to change anyway.',
      },
      {
        prompt: 'When is an interface with a single implementation clearly justified?',
        difficulty: 'advanced',
        keyPoints: [
          'A port owned by the domain or application core, implemented by an infrastructure adapter',
          'The public API of a module in a modular monolith, behind which internals can change',
          'A boundary to a volatile third-party SDK, to contain upgrades and allow fakes in tests',
          'An extension point that other teams are expected to implement',
        ],
        modelAnswer:
          'When it marks a boundary that matters more than the implementation count. A repository port in the core with one JPA adapter is justified, because it keeps the core independent of persistence. The public API of a module in a modular monolith is justified, because other modules should depend on it and not on the internals. A wrapper around a vendor SDK is justified, because upgrades and test fakes stay behind it. And an extension point other teams implement is a contract by definition. In all of those, the interface protects a direction of dependency; that is the test.',
      },
      {
        prompt: 'How would you turn this into a team convention instead of a recurring review debate?',
        difficulty: 'expert',
        keyPoints: [
          'Write a short guideline or decision record that says where abstractions are expected and where they are not, with examples from the codebase',
          'Back the structural part with architecture tests (for example, domain must not depend on infrastructure)',
          'Agree on a review convention that labels preference comments as non-blocking',
          'Revisit the guideline after a few months using concrete pain points',
        ],
        modelAnswer:
          'I would bring it to the team once, with two or three examples from our own code, and write down the outcome as a short guideline or decision record: ports at I/O boundaries and module APIs are expected, single-implementation interfaces for internal classes are not, mappers only where the shapes really differ. The structural rules, such as the domain not importing infrastructure, go into architecture tests so the build enforces them. For everything else we agree that review comments marked as preference do not block a merge. After a quarter we look at whether the guideline caused any pain and adjust it. That moves the discussion from personal taste to a team decision that new joiners can read.',
      },
    ],
    prerequisites: ['Dependency inversion principle', 'Spring dependency injection', 'Unit testing with test doubles'],
    versions: [
      { tech: 'Spring Boot', range: '2.0+ (including 3.x and 4.x)', note: 'AOP proxies are class-based (CGLIB) by default; spring.aop.proxy-target-class defaults to true.' },
    ],
    references: [
      { title: 'Spring Boot reference: Aspect-Oriented Programming (default CGLIB proxies)', url: 'https://docs.spring.io/spring-boot/reference/features/aop.html', kind: 'official' },
      { title: 'Spring Framework reference: Proxying Mechanisms', url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html', kind: 'official' },
      { title: 'Martin Fowler: Yagni', url: 'https://martinfowler.com/bliki/Yagni.html', kind: 'article' },
      { title: 'Clean Architecture (Martin)', kind: 'book', locator: 'Chapter 11, DIP: The Dependency Inversion Principle' },
      { title: 'Mockito documentation', url: 'https://javadoc.io/doc/org.mockito/mockito-core/latest/org/mockito/Mockito.html', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['explanation', 'rubric', 'references', 'claims', 'versions'], limitations: 'Spring CGLIB default, proxy limits and Mockito were checked against documentation; the Boot 2.0 default change was read only as a search summary of its migration guide. The review advice is judgement, and the Clean Architecture chapter locator was not checked.', fingerprint: '4fa88f5b13dcdc99' },
  },
  {
    id: 'arch-principles-007',
    tags: ['coupling', 'cohesion', 'modularity', 'information-hiding'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Naming the design problems in a utility class',
    prompt:
      "A class `ReportUtils` in a Java service renders PDF invoices, looks up tax rates, sends reminder e-mails and builds CSV exports. Its methods read the private-looking fields of `OrderEntity` directly through public getters for every column, so a column rename in `OrderEntity` breaks `ReportUtils` and four other classes.\n\nWhich description uses the terms coupling and cohesion correctly?",
    options: [
      {
        id: 'low-high',
        text: 'Low cohesion, because its parts change for unrelated reasons; tight coupling, because it depends on the internals of `OrderEntity`.',
        rationale:
          'Correct. Cohesion is the strength of association of the elements within a module, and this class mixes unrelated jobs. Coupling is the interdependence among modules, and a column rename rippling into five classes shows that other classes depend on the internals of `OrderEntity`.',
      },
      {
        id: 'high-high',
        text: 'High cohesion, because everything about reports lives in one place; tight coupling, because many classes call `ReportUtils`.',
        rationale:
          'Wrong. Rendering, tax lookup, e-mail and CSV are different responsibilities, so cohesion is low. The coupling named in the scenario is the dependence on `OrderEntity` internals, not the number of callers of `ReportUtils`.',
      },
      {
        id: 'low-low',
        text: 'Low cohesion, because the class is long; low coupling, because it has no subclasses and implements no interfaces.',
        rationale:
          'Wrong. Length is a symptom, not the definition: a long class can be cohesive. And the absence of inheritance says nothing about coupling, which is the interdependence among modules: here, the reads of `OrderEntity` internals.',
      },
      {
        id: 'high-low',
        text: 'High cohesion, because every method is static and stateless; low coupling, because the class stores no references to other objects.',
        rationale:
          'Wrong. Static methods can still serve unrelated purposes, and a class that reads another class\'s fields on every call is coupled to it whether or not it keeps a reference.',
      },
    ],
    answer: 'low-high',
    explanation:
      "**Cohesion** is \"a measure of the strength of association of the elements within a module\"; a module whose elements belong together tends to change for one kind of reason. **Coupling** is \"a measure of the interdependence among modules in a computer program\" (both definitions as quoted in the SWEBOK Guide, which says most design methods advocate loose coupling and maximal cohesion). Low coupling means a change in one module rarely forces a change in another, which is why these properties decide how many places a change touches.\n\n`ReportUtils` fails both. Four unrelated jobs mean it changes whenever any of them does (low cohesion). And because it uses `OrderEntity`'s internal columns instead of a narrow interface that hides them, a change in the entity spreads to every class that reads them (tight coupling, the absence of information hiding).",
    productionImplications:
      "Both properties show up as the cost of changes: shotgun surgery, merge conflicts in a catch-all class, and tests that need half the system. Split by reason to change, and let modules talk through small interfaces so that internals can change without a ripple.",
    misconceptions: [
      {
        claim: 'A module that many others depend on is highly coupled.',
        correction: 'Coupling is about what is known and shared, not about the count of callers. A small, stable interface used widely is fine; a wide dependency on internals is not.',
      },
      {
        claim: 'Long classes have low cohesion and short classes high cohesion.',
        correction: 'Cohesion is about whether the contents belong together, not about size.',
      },
    ],
    modelAnswer:
      "The class has low cohesion: PDF rendering, tax lookup, e-mail and CSV are unrelated reasons to change, so it changes whenever any of them does. And it is tightly coupled to OrderEntity, because it knows the entity's internal columns, so a rename ripples through five classes. I would split by responsibility and give OrderEntity's callers a small interface or view that hides the columns.",
    followUps: [
      {
        prompt: 'How would you reduce the coupling to `OrderEntity` without introducing an interface for every class?',
        difficulty: 'intermediate',
        keyPoints: [
          'Expose a narrow read model or a method that answers the question callers ask',
          'Keep the entity internal to its module, and let others depend on a small public API',
          'Add an interface only where it protects a direction of dependency',
        ],
      },
    ],
    prerequisites: ['Classes and interfaces'],
    versions: [],
    references: [
      { title: 'SWEBOK Guide V4.0a, Software Design KA, Software Design Principles (coupling, cohesion, encapsulation)', url: 'https://ieeecs-media.computer.org/media/education/swebok/swebok-v4.pdf', kind: 'spec', locator: 'Chapter 3, Software Design Principles' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['explanation', 'references', 'claims'], limitations: 'Coupling and cohesion definitions checked against SWEBOK V4.0a (fetched). Not verified: the misconception that many dependents does not by itself mean high coupling, and the information-hiding remedy, are design judgement beyond SWEBOK; the follow-up key points were not sourced.', fingerprint: 'df6276a3063f57f9' },
  },
  {
    id: 'arch-principles-008',
    tags: ['refactoring', 'behaviour-preservation', 'small-steps'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Which change counts as a refactoring',
    prompt:
      "A team agrees to \"refactor\" the invoicing module this sprint. Four developers propose the changes below.\n\nWhich one is a refactoring in the usual sense of the word?",
    options: [
      {
        id: 'extract',
        text: 'Splitting a 200-line method into named methods in small steps, running the existing tests after each step.',
        rationale:
          'Correct. A refactoring restructures code without changing its observable behaviour, in small steps that are each checked, so that it stays releasable and any mistake is easy to locate.',
      },
      {
        id: 'new-algorithm',
        text: 'Replacing the discount calculation with a simpler algorithm that gives a different cent in rare cases.',
        rationale:
          'Wrong. Output changes for some inputs, so this is a behaviour change, even if the code is cleaner. It needs its own tests and a decision about the new behaviour.',
      },
      {
        id: 'cache',
        text: 'Adding a cache in front of the slow tax-rate lookup so that repeated calls return quickly.',
        rationale:
          'Wrong. This is a performance change that adds a new behaviour (staleness, invalidation). Some performance work is structural, but a cache changes what callers can observe.',
      },
      {
        id: 'bundled',
        text: 'Tidying a method and fixing an off-by-one bug in it in the same commit, since the developer is there anyway.',
        rationale:
          'Wrong. Mixing a bug fix into a restructuring makes both harder to review and to revert, and the result is no longer behaviour-preserving. Do them as two changes.',
      },
    ],
    answer: 'extract',
    explanation:
      "Refactoring means changing the internal structure of code to make it easier to understand and change **without changing its observable behaviour**. Fowler defines the activity as applying a series of refactorings without changing observable behaviour; in practice each is a small transformation, such as extracting a method, renaming, moving a function or introducing a parameter object.\n\nTwo things make it safe: a net of automated tests (or at least a way to check behaviour is unchanged) and small steps, so that when a test fails the last step is the cause. Changes that alter behaviour, such as new algorithms, caches, features or bug fixes, are not refactorings, and mixing them in hides the risk. Refactoring also needs a reason: a smell such as a long method, duplicated knowledge or shotgun surgery that makes the next change harder.",
    productionImplications:
      "Keep refactoring commits separate from behaviour changes so that review is quick and a regression can be bisected. When there are no tests, the first step is to add characterization tests that pin current behaviour, then restructure.",
    misconceptions: [
      {
        claim: 'Refactoring means rewriting code that is hard to read.',
        correction: 'A rewrite replaces code; a refactoring transforms it in small checked steps while behaviour stays the same.',
      },
      {
        claim: 'It is efficient to fix bugs while refactoring.',
        correction: 'It blurs which change caused which effect. Fix the bug in a separate change, preferably with a test written first.',
      },
    ],
    modelAnswer:
      "A refactoring changes structure and leaves observable behaviour alone, in small steps with tests run in between. Splitting a long method into named methods is the textbook example. A new discount algorithm that rounds differently is a behaviour change, a cache adds new behaviour, and folding a bug fix into a tidy-up mixes two kinds of change, which makes both harder to review and to revert.",
    followUps: [
      {
        prompt: 'The module has no tests. How do you start refactoring it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Write characterization tests that pin what the code does today, including odd results',
          'Make the smallest safe change to create a seam, then restructure in small steps',
          'Keep every intermediate state releasable',
        ],
      },
    ],
    prerequisites: ['Automated unit tests'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Definition of Refactoring', url: 'https://martinfowler.com/bliki/DefinitionOfRefactoring.html', kind: 'article' },
      { title: 'Refactoring (Fowler), 2nd edition', kind: 'book', locator: 'Chapter 2, Principles in Refactoring: Defining Refactoring' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Fowler page confirms the definition (internal structure change, observable behaviour unchanged). Small steps, characterization tests and the book locator come from the book and were not opened. Treating a cache as not a refactoring is a defensible reading, not a quotation.', fingerprint: 'f790d98276853bce' },
  },
  {
    id: 'arch-principles-009',
    tags: ['code-review', 'pull-requests', 'change-size'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Responding to a very large pull request',
    prompt:
      "A colleague opens a pull request of about 2,400 changed lines. It renames a class in 60 files, upgrades a library, and adds a new refund feature, in one commit. The author asks you for a review before the end of the day because the feature is urgent.\n\nWhat is the most effective response?",
    options: [
      {
        id: 'split',
        text: 'Ask for it to be split into separate changes (the mechanical rename, the upgrade, the feature), and review the feature first.',
        rationale:
          'Correct. Review quality falls as the change grows, and a mechanical rename needs a different kind of check from new logic. Separate changes can be reviewed quickly, reverted independently and read in the history later.',
      },
      {
        id: 'skim',
        text: 'Skim it and approve if the build passes, since automated tests will catch whatever a reviewer misses.',
        rationale:
          'Wrong. Tests find the failures they were written for. Review catches missing cases, unclear intent, design problems and risks that no test covers, and a skim does not do that.',
      },
      {
        id: 'everything',
        text: 'Block off the afternoon and read every line in the order the tool shows the files, commenting on each issue you find.',
        rationale:
          'Wrong. Long reviews are tiring, and the rename noise hides the real logic in the feature, so important problems are likely to be missed.',
      },
      {
        id: 'feature-only',
        text: 'Review only the refund files and approve the rest on trust, because the rename and upgrade are mechanical.',
        rationale:
          'Wrong. A rename can break reflection, serialization or configuration, and a library upgrade can change behaviour, so those changes also need a check, which a separate small change makes easy.',
      },
    ],
    answer: 'split',
    explanation:
      "The purpose of a code review is to improve the change and share understanding before it ships: correctness, missing tests or cases, design fit, readability and risk. A reviewer can do that well only if the change is small and has a single purpose. Large mixed changes get shallow reviews because the reviewer's attention is spread thin and unrelated parts hide each other.\n\nPractical guidance: keep changes small and focused, separate mechanical changes (renames, formatting, upgrades) from logic changes, describe the intent in the description, and respond to review promptly. As a reviewer, say what must change before merge and what is only a suggestion, and explain why.",
    productionImplications:
      "Small changes reviewed within hours are the habit behind fast delivery: they merge sooner, conflict less and are easier to roll back. Teams set expectations for size and response time, and many automate formatting and static checks so that human review can focus on design and correctness.",
    misconceptions: [
      {
        claim: 'If tests pass, review is a formality.',
        correction: 'Review covers what tests cannot: intent, design, missing cases, readability and risky changes.',
      },
      {
        claim: 'A reviewer must read everything in one pass to be thorough.',
        correction: 'Thoroughness comes from a reviewable size, not from endurance. Ask for smaller changes.',
      },
    ],
    modelAnswer:
      "I would ask the author to split it: the rename, the library upgrade and the refund feature are three different kinds of change. The mechanical ones are quick to verify and easy to revert, and the feature gets a proper review without the noise. For the urgency, I would offer to review the feature part first, today. Passing tests do not replace this, because review is what catches missing cases and design problems.",
    followUps: [
      {
        prompt: 'How do you word a comment that must be fixed before merge, versus a preference?',
        difficulty: 'intermediate',
        keyPoints: [
          'State the issue about the code, not the person, and give the reason',
          'Label non-blocking suggestions as such',
          'Ask a question when you are not sure',
        ],
      },
    ],
    prerequisites: ['Pull requests'],
    versions: [],
    references: [
      { title: 'Software Engineering at Google (Winters, Manshreck, Wright)', kind: 'book', locator: 'Chapter 9, Code Review' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Small, single-purpose changes and prompt review checked against Software Engineering at Google chapter 9 web edition (about 200 lines, 24-hour expectation). The claim that renames break reflection or serialisation is general engineering knowledge, not sourced.', fingerprint: '9ca15565e3b6ef96' },
  },
])
