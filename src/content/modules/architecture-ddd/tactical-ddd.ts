import { code, defineQuestions } from '@/content/define'

export default defineQuestions('architecture-ddd', 'tactical-ddd', [
  {
    id: 'arch-tactical-001',
    tags: ['aggregate', 'aggregate-root', 'invariants', 'encapsulation'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A purchase order that ended up above its credit limit',
    prompt:
      '`PurchaseOrder` is an aggregate root. Its invariant is that the total of its lines never exceeds the credit limit. `OrderLine` and `Money` are immutable. Every request loads its own instance in its own transaction, and a version column prevents concurrent updates of the same order.\n\nIn production an order was found with a total above its limit. It was last modified by a handler, written by another team, that adds an express-delivery surcharge. Nobody used reflection or direct SQL.\n\nSelect the **one line** of the aggregate that makes this possible.',
    snippet: {
      language: 'java',
      code: code`
        public class PurchaseOrder {
            private final PurchaseOrderId id;
            private final Money creditLimit;
            private final List<OrderLine> lines = new ArrayList<>();

            public PurchaseOrder(PurchaseOrderId id, Money creditLimit) {
                this.id = id;
                this.creditLimit = creditLimit;
            }

            public void addLine(ProductId product, int quantity, Money unitPrice) {
                OrderLine line = new OrderLine(product, quantity, unitPrice);
                if (total().plus(line.amount()).isGreaterThan(creditLimit)) {
                    throw new CreditLimitExceededException(id);
                }
                lines.add(line);
            }

            public List<OrderLine> lines() {
                return lines;
            }

            public Money total() {
                return lines.stream().map(OrderLine::amount).reduce(Money.ZERO, Money::plus);
            }
        }
      `,
    },
    answer: [20],
    lineNotes: {
      '4': '`final` fixes the reference, not the contents. The list is rightly private; the problem is where the same list object is handed out.',
      '13': 'The check is correct: it compares the total including the new line with the limit before anything is added.',
      '16': 'This is the only place where a line should ever be added, and it runs after the check.',
      '19': 'Exposing the lines for reading is legitimate. What matters is whether the caller receives the live internal list or a read-only view, and that is decided on the next line.',
      '24': 'Recomputing the total from the lines is slower than caching it but always correct.',
    },
    explanation:
      'Line 20 returns the aggregate\'s **internal, mutable list**. Any caller can write `order.lines().add(new OrderLine(...))`, which changes the state of the aggregate without passing through `addLine`, so the credit-limit check never runs. The surcharge handler did exactly that.\n\nAn aggregate is a consistency boundary: the root is the only object outside code may hold and the only way to change anything inside. That rule is not a style preference. It is what makes it possible to state "this invariant holds after every public method" by reading one class. As soon as internals leak in a mutable form, the invariant depends on the discipline of every caller in the codebase.\n\nThe fix is to return a read-only view or copy, for example `return List.copyOf(lines);` or `Collections.unmodifiableList(lines)`, and to give the handler an intention-revealing method on the root such as `addSurcharge(Money)` that applies the same check.',
    productionImplications:
      'Leaks like this are found late, usually by reconciliation or by a customer, because every individual code path looks reasonable in review. Defences that scale: return unmodifiable collections and immutable value objects from aggregates, give child entities package-private mutators, do not create repositories for child entities, and map JPA collections with field access so that no public setter is needed. An architecture test (for example with ArchUnit) can forbid public methods on aggregates that return mutable collection types. Also check the surrounding paths: bulk `UPDATE` statements and batch jobs that write the child table directly bypass the root in the same way.',
    misconceptions: [
      {
        claim: 'A `private final` collection field cannot be modified from outside the class.',
        correction:
          '`private` restricts access to the field and `final` prevents reassignment. Neither prevents mutation of the list object once a reference to it has been returned.',
      },
      {
        claim: 'Aggregate rules are enforced by convention: developers should just know to call `addLine`.',
        correction:
          'An invariant that relies on every caller behaving is not enforced. The point of the aggregate root is that the compiler and the class design make the wrong call impossible or at least obvious.',
      },
    ],
    modelAnswer:
      'The getter on line 20 hands out the live internal list, so a caller can add a line directly and skip the credit-limit check in addLine. That breaks the basic aggregate rule: all changes go through the root, because the root is where the invariant is checked. I would return an unmodifiable copy or view, and give the surcharge use case its own method on the order, something like addSurcharge, which runs the same check. I would also look for the same leak elsewhere: child repositories, setters that JPA does not really need, and bulk updates against the lines table, because each of them is another way around the root.',
    followUps: [
      {
        prompt:
          'The lines are mapped with JPA as a `@OneToMany` collection and Hibernate needs to read and populate it. How do you keep the aggregate closed?',
        difficulty: 'advanced',
        keyPoints: [
          'Use field access, so Hibernate populates the field directly and no public setter or mutable getter is required',
          'Expose an unmodifiable view and intention-revealing methods on the root',
          'Cascade persistence from the root with orphan removal instead of a separate repository for lines',
          'Keep the JPA-required no-argument constructor protected or package-private',
        ],
      },
      {
        prompt:
          'The credit limit belongs to the customer and can be lowered by an account manager while orders are open. Is a `creditLimit` field inside the order still a sound design?',
        difficulty: 'expert',
        keyPoints: [
          'The field is then a snapshot taken when the order was created; whether a snapshot or the current limit applies is a business decision',
          'A rule spanning order and customer credit cannot be an invariant of the order aggregate alone',
          'Options: reserve credit against a separate credit-line aggregate and confirm the order only after the reservation, or react to a limit-changed event and flag affected orders',
          'Either option accepts a short period of inconsistency and needs an explicit state for it',
        ],
      },
    ],
    prerequisites: ['Aggregates and aggregate roots', 'Java collections and references'],
    versions: [{ tech: 'Java', range: '10+', note: 'List.copyOf was added in Java 10; Collections.unmodifiableList works on older versions.' }],
    references: [
      { title: 'Martin Fowler: DDD Aggregate', url: 'https://martinfowler.com/bliki/DDD_Aggregate.html', kind: 'article' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 6, Aggregates' },
      { title: 'List (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html', kind: 'official' },
    ],
    hints: ['Which members give code outside the class a way to change the lines?', 'What exactly does the caller of `lines()` receive?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-tactical-002',
    tags: ['value-object', 'entity', 'domain-service', 'application-service', 'domain-event', 'repository'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Where each rule of a parcel-delivery model belongs',
    prompt:
      'A team is modelling parcel delivery with tactical DDD. Match each rule or responsibility with the place where it belongs. Two places are not used.',
    left: [
      {
        id: 'weight-rule',
        text: 'A declared parcel weight is never negative and always carries a unit. This must hold wherever a weight appears in the model.',
      },
      {
        id: 'delivered-rule',
        text: 'A shipment may be marked as delivered only if it has been dispatched, and the delivery time must be recorded with the change.',
      },
      {
        id: 'pricing-rule',
        text: 'The price of a shipment is computed from the shipment, the customer\'s contract and the current tariff table. None of the three is the natural owner of the calculation.',
      },
      {
        id: 'booking-flow',
        text: 'Handling a booking request means checking the caller\'s permission, starting a transaction, loading the shipment, invoking its behaviour and saving it.',
      },
      {
        id: 'invoice-trigger',
        text: 'Once a shipment is delivered, invoicing should begin, but `Shipment` must not know that invoicing exists.',
      },
      {
        id: 'depot-query',
        text: 'Domain code needs "all shipments awaiting dispatch at a given depot" without knowing how shipments are stored.',
      },
    ],
    right: [
      { id: 'value-object', text: 'Constructor of an immutable value object' },
      { id: 'aggregate-method', text: 'Method on the aggregate root entity' },
      { id: 'domain-service', text: 'Stateless domain service' },
      { id: 'app-service', text: 'Application service (use-case handler)' },
      { id: 'domain-event', text: 'Domain event raised by the aggregate' },
      { id: 'repository', text: 'Repository interface owned by the domain' },
      { id: 'controller', text: 'REST controller' },
      { id: 'db-trigger', text: 'Database trigger' },
    ],
    pairs: {
      'weight-rule': 'value-object',
      'delivered-rule': 'aggregate-method',
      'pricing-rule': 'domain-service',
      'booking-flow': 'app-service',
      'invoice-trigger': 'domain-event',
      'depot-query': 'repository',
    },
    explanation:
      '- **Weight** has no identity; only its value matters. A `Weight` value object validates itself in its constructor, so an invalid weight cannot exist anywhere, and no caller has to remember the check.\n- **Marking as delivered** is a state transition of one thing with identity and a lifecycle. The guard belongs in `shipment.markDelivered(at)`, next to the state it protects.\n- **Pricing** is domain logic that spans several objects and belongs to none of them. That is the definition of a domain service: stateless, named in the ubiquitous language, operating on domain types.\n- **Permission check, transaction, load, invoke, save** is orchestration of a use case. It contains no business rule, which is exactly what an application service should look like.\n- **Starting invoicing after delivery** is a reaction by another part of the model. `Shipment` records the fact as a `ShipmentDelivered` event and whoever is interested subscribes, so the dependency points from invoicing to shipping and not back.\n- **Finding shipments by a domain criterion** is the job of a repository: an interface in domain terms, implemented in infrastructure, returning whole aggregates.\n\nA REST controller translates HTTP into a call to an application service and a database trigger hides rules outside the model; neither is where these rules belong.',
    productionImplications:
      'Misplacing rules has predictable costs. Rules in application services or controllers are duplicated by the second entry point (a batch job, a message consumer) and drift apart. Rules in triggers are invisible to tests of the model and surprise the next migration. Domain services that absorb everything leave entities as bags of getters and setters, and the invariants unprotected. A quick review heuristic: an application service that contains an `if` about business state, or a domain object that imports a transaction or HTTP type, is a rule in the wrong place.',
    misconceptions: [
      {
        claim: 'Domain services and application services are the same thing at different layers.',
        correction:
          'A domain service holds business logic that does not fit one entity or value object. An application service holds no business logic: it coordinates a use case, including transactions and security.',
      },
      {
        claim: 'Value objects are just DTOs with validation.',
        correction:
          'A DTO carries data across a boundary and has no behaviour. A value object is part of the model: immutable, compared by value, and the home of the rules about that value, such as arithmetic on money.',
      },
    ],
    modelAnswer:
      'I place each rule by asking what it is about. A rule about a value with no identity, like weight, goes into the value object\'s constructor so an invalid one cannot exist. A rule about the lifecycle of one thing, like delivered only after dispatched, is a method on that aggregate root. Logic that needs several aggregates and belongs to none, like pricing, is a stateless domain service. Permission, transaction, load and save are orchestration, so that is the application service, which should have no business conditions in it. A reaction somewhere else in the model, like invoicing after delivery, is a domain event, so shipping does not depend on invoicing. And queries in domain terms go through a repository interface that the domain owns.',
    followUps: [
      {
        prompt: 'How do you recognise that domain services have turned the model anemic?',
        difficulty: 'intermediate',
        keyPoints: [
          'Entities expose only getters and setters; every rule lives in a "service" or "manager" class',
          'The same state check is repeated in several services',
          'Invariants can be broken by any caller that forgets to go through the right service',
          'Remedy: move behaviour next to the data it guards and keep services for logic that truly spans objects',
        ],
      },
      {
        prompt:
          'The tariff table is owned by another bounded context. Should the pricing domain service call that context\'s API itself?',
        difficulty: 'advanced',
        keyPoints: [
          'The domain service must not depend on transport or client libraries',
          'Either the application service fetches the tariff and passes it in, keeping the domain service a pure function',
          'Or the domain declares an interface in its own terms and an adapter (with translation) implements it',
          'Passing values in is easier to test and makes latency and failure handling visible at the orchestration level',
        ],
      },
    ],
    prerequisites: ['Layered architecture basics', 'Immutability'],
    versions: [],
    references: [
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 5, A Model Expressed in Software' },
      { title: 'Implementing Domain-Driven Design (Vernon)', kind: 'book', locator: 'Chapters 5 to 8 and 14: Entities, Value Objects, Services, Domain Events, Application' },
      { title: 'Martin Fowler: Evans Classification', url: 'https://martinfowler.com/bliki/EvansClassification.html', kind: 'article' },
      { title: 'Martin Fowler: Anemic Domain Model', url: 'https://martinfowler.com/bliki/AnemicDomainModel.html', kind: 'article' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-tactical-003',
    tags: ['aggregate-design', 'transaction-boundaries', 'eventual-consistency', 'domain-events', 'optimistic-locking'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Redrawing an oversized Customer aggregate',
    prompt:
      'A wholesale ordering system models `Customer` as one aggregate. It contains the customer\'s credit line and the list of all the customer\'s orders, each with its lines. Placing an order loads the customer, appends the order, reduces the available credit and, in the same database transaction, decrements `StockItem.available` for every ordered product.\n\nAs volume grew, three problems appeared: loading a large customer takes seconds; two clerks working on different orders of the same customer get optimistic-locking failures; and popular products cause lock waits and occasional deadlocks between unrelated customers.\n\nHow would you redraw the aggregate boundaries, and how do you keep the two business rules (no overselling, no exceeding the credit limit) enforced afterwards?',
    rubric: [
      { id: 'invariant-driven', text: 'Derives boundaries from the invariants that must hold at every commit, not from "has-a" relationships in the object graph', weight: 3, level: 'must' },
      { id: 'split', text: 'Proposes smaller aggregates (order with its lines, credit line, stock item) that refer to each other by identity', weight: 3, level: 'must' },
      { id: 'one-per-transaction', text: 'Explains the one-aggregate-per-transaction guideline in terms of lock scope, contention and failure coupling', weight: 2, level: 'must' },
      { id: 'cross-aggregate', text: 'Coordinates across aggregates with events or an explicit process, and names the intermediate states and the compensation when a step fails', weight: 3, level: 'must' },
      { id: 'rule-ownership', text: 'Shows that each rule stays strictly consistent inside one aggregate: stock reservation inside the stock item, credit reservation inside the credit line', weight: 2, level: 'senior' },
      { id: 'business-input', text: 'Asks the business what must be immediately consistent and what may be corrected afterwards (backorder, manual review)', weight: 2, level: 'senior' },
      { id: 'reliable-events', text: 'Makes event delivery reliable (outbox or equivalent) and handlers idempotent', weight: 2, level: 'senior' },
      { id: 'pragmatism', text: 'States when updating two aggregates in one local transaction is an acceptable deviation and what it costs', weight: 2, level: 'staff' },
      { id: 'explicit-reservation', text: 'Models the reservation as an explicit concept with an expiry instead of a hidden decrement', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Makes the aggregate larger so that "everything is consistent"',
      'Proposes a distributed transaction across the aggregates as the default answer',
      'Says "use eventual consistency" without intermediate states, failure handling or reliable delivery',
      'Keeps object references between aggregates and relies on lazy loading',
      'Raises the isolation level or adds pessimistic locks on the customer as the fix',
    ],
    explanation:
      'The current design uses the aggregate as a navigation structure. An aggregate is something narrower: the set of objects that must be consistent **together at the end of every transaction**. Seen that way, there are three independent consistency boundaries.\n\n- **Order** (with its lines): its own rules are internal, such as valid quantities and status transitions.\n- **CreditLine**: the rule "reserved plus used never exceeds the limit" is about this object only. `creditLine.reserve(orderId, amount)` either succeeds or throws, atomically.\n- **StockItem**: "available never drops below zero" is about one product. `stockItem.reserve(orderId, quantity)` is the same shape.\n\nThey refer to each other by id. Each has its own version for optimistic locking, so two clerks on different orders no longer collide and a hot product only contends with reservations of that product.\n\nPlacing an order then becomes a short process instead of one big transaction: create the order as `PENDING`, reserve stock, reserve credit, confirm. Each step is one transaction on one aggregate, triggered by the previous step\'s event. If a reservation fails, the earlier ones are released and the order becomes `REJECTED`. Both business rules are still strictly enforced, because each is checked inside the aggregate that owns it. What became eventual is the order\'s status, not the rule.\n\nThis requires three things the old design did not: reliable event delivery (write the event in the same transaction as the state change, for example with an outbox), idempotent handlers, and visible intermediate states.\n\nThe guideline is a default, not a law. Updating two small aggregates in one local transaction can be a reasonable choice when contention is low and both live in the same database. The cost is that the two are now coupled in locking and deployment, and separating them later is harder.',
    productionImplications:
      'Oversized aggregates show up as optimistic-lock retry storms, long transactions, deadlock graphs involving unrelated users and memory pressure from loading object graphs. After the split, the things to operate are different: a backlog metric for unprocessed events, the age of the oldest `PENDING` order, the number of reservations released by timeout, and a reconciliation job that compares reservations with orders. Reservations need an expiry, otherwise a crashed process leaves stock locked forever. Expect the user interface to change as well: "your order is being confirmed" is a product decision that must be made with the business, not discovered by them.',
    misconceptions: [
      {
        claim: 'If two objects are related, they belong in the same aggregate.',
        correction:
          'Relationship is not the criterion. Objects belong together only if a rule requires them to change atomically. Everything else is referenced by identity.',
      },
      {
        claim: 'Splitting the aggregate means the credit limit can be temporarily exceeded.',
        correction:
          'Not if the limit is checked inside the credit-line aggregate when the reservation is made. The limit is never exceeded; the order simply is not confirmed until the reservation exists.',
      },
      {
        claim: 'One aggregate per transaction is a hard rule of DDD.',
        correction:
          'It is a design guideline that keeps lock scope small and boundaries honest. Breaking it knowingly inside one database can be pragmatic; breaking it by accident is how the contention in this scenario arose.',
      },
    ],
    modelAnswer:
      'The Customer aggregate is being used as an object graph, not as a consistency boundary. I would ask which rules must hold atomically, and I find three separate ones: an order and its lines; the credit line, where reserved plus used must not exceed the limit; and each stock item, where available must not go negative. So I split into Order, CreditLine and StockItem, referencing each other by id, each with its own version.\n\nPlacing an order becomes a small process. I create the order as pending, then reserve stock and reserve credit, each in its own transaction on its own aggregate, and confirm the order when both reservations exist. If one fails I release the other and reject the order. Both rules stay strict, because each check happens inside the aggregate that owns the number. What is eventual is only the order status.\n\nTo make that safe I publish events through an outbox so a state change and its event cannot be separated, I make handlers idempotent, and I give reservations an expiry. Before building it I would confirm with the business that a pending state of a second or two is acceptable. And I would say openly that if contention were low, two aggregates in one local transaction would be a legitimate shortcut; here the contention is the problem, so it is not.',
    followUps: [
      {
        prompt: 'What is the difference between a domain event and an integration event in this design, and why keep them apart?',
        difficulty: 'advanced',
        keyPoints: [
          'A domain event is a fact inside one bounded context, expressed in its model, free to change with the model',
          'An integration event is a published contract for other contexts: versioned, stable, containing only what consumers may rely on',
          'Mapping from one to the other happens at the boundary, so internal refactoring does not break consumers',
          'Delivery differs too: in-process dispatch within the transaction versus durable asynchronous delivery after commit',
        ],
        modelAnswer:
          'A domain event is internal: OrderPlaced inside the ordering model, shaped by that model, and I can rename or restructure it whenever the model changes. An integration event is a public contract for other contexts, for example an order-confirmed message on a topic. It is versioned, carries only the fields I am willing to support, and changes under compatibility rules. I keep a translation step between them, typically where the outbox record is written. If I publish domain events directly, every consumer becomes coupled to my internal model and I lose the freedom to refactor it.',
      },
      {
        prompt:
          'The business states that the credit limit must never be exceeded, not even for a second. Does that force the order and the credit line back into one aggregate?',
        difficulty: 'advanced',
        keyPoints: [
          'No: the rule is about the credit line only, and it is enforced atomically by the reservation on that aggregate',
          'The order is confirmed only after the reservation succeeded',
          'Concurrent reservations are serialised by optimistic locking on the credit line, with retry',
          'What the business must accept is a pending order state, not a violated limit',
        ],
        modelAnswer:
          'No. The limit is a property of the credit line, so I enforce it there: reserve checks limit minus used minus reserved inside one transaction, protected by the version on the credit line. Two concurrent reservations cannot both succeed past the limit, because the second one fails the version check and is retried against the new numbers. The order only becomes confirmed after a reservation exists. So the limit is never exceeded, even briefly. What I ask the business to accept is that an order can be pending for a moment, which is a different thing.',
      },
      {
        prompt:
          'The stock reservation succeeded and then the credit reservation is refused. Walk through what happens, including a crash between the two steps.',
        difficulty: 'expert',
        keyPoints: [
          'The refusal is recorded as an event; a handler releases the stock reservation and the order moves to rejected',
          'Each step is a local transaction that also records its outgoing event, so a crash cannot lose the event',
          'Events are delivered at least once, so release and reject must be idempotent, keyed by order id',
          'A reservation expiry and a reconciliation job cover the case where the process never continues',
          'The order of reservations can be chosen so the step most likely to fail runs first',
        ],
        modelAnswer:
          'The credit line refuses the reservation and records a credit-refused event for that order in the same transaction. A handler reacts by releasing the stock reservation for that order id and marking the order rejected. Each of these is one transaction on one aggregate. If the process crashes after the stock reservation but before anything else, the stock-reserved event is still in the outbox, so it is delivered after restart and the flow continues. Because delivery is at least once, release and reject are idempotent: releasing a reservation that is already released is a no-op. As a backstop, reservations expire, and a reconciliation job looks for reservations whose order is not pending any more. I would also order the steps so the cheaper or more failure-prone check runs first, which reduces how often I need to compensate.',
      },
    ],
    prerequisites: ['Aggregates and invariants', 'Optimistic locking', 'Transactional outbox'],
    versions: [],
    references: [
      { title: 'Vaughn Vernon: Effective Aggregate Design, parts I to III', url: 'https://www.dddcommunity.org/library/vernon_2011/', kind: 'article' },
      { title: 'Implementing Domain-Driven Design (Vernon)', kind: 'book', locator: 'Chapter 10, Aggregates' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 6, Aggregates' },
      { title: 'Microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'arch-tactical-004',
    tags: ['value-object', 'entity', 'equality', 'python', 'dataclasses'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Equality of a money value and of two customer objects',
    prompt: 'What does this Python 3.11 program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'equality.py',
        code: code`
          from dataclasses import dataclass
          from decimal import Decimal


          @dataclass(frozen=True)
          class Money:
              amount: Decimal
              currency: str


          class Customer:
              def __init__(self, customer_id: str, name: str) -> None:
                  self.customer_id = customer_id
                  self.name = name


          a = Money(Decimal("10.0"), "EUR")
          b = Money(Decimal("10.00"), "EUR")
          c = Customer("c-42", "Ada")
          d = Customer("c-42", "Ada")

          print(a == b, len({a, b}), c == d)
        `,
        expectedOutput: 'True 1 False\n',
      },
    ],
    options: [
      {
        id: 'true-1-false',
        text: '`True 1 False`',
        rationale:
          'Correct. The dataclass compares fields, and `Decimal("10.0") == Decimal("10.00")` is numerically true; equal decimals hash equally, so the set has one element. `Customer` has no `__eq__`, so it falls back to object identity.',
      },
      {
        id: 'false-2-false',
        text: '`False 2 False`',
        rationale:
          'This assumes the decimals compare by their textual form. `Decimal` equality is numeric; the different exponent affects `str()` but not `==` or `hash()`.',
      },
      {
        id: 'true-2-false',
        text: '`True 2 False`',
        rationale:
          'With `frozen=True` and the default `eq=True`, the dataclass generates `__hash__` from the fields, consistent with `__eq__`. Equal objects therefore collapse into one set element.',
      },
      {
        id: 'true-1-true',
        text: '`True 1 True`',
        rationale:
          'Only the dataclass gets a generated `__eq__`. A plain class inherits `object.__eq__`, which compares identity, and `c` and `d` are two different objects.',
      },
      {
        id: 'error',
        text: 'A `TypeError`, because a dataclass instance is unhashable',
        rationale:
          'That happens for a dataclass with `eq=True` and `frozen=False`, where `__hash__` is set to `None`. Freezing it makes the generated hash available.',
      },
    ],
    answer: 'true-1-false',
    explanation:
      '`@dataclass(frozen=True)` generates `__eq__`, which compares the fields as a tuple, and, because the instance is frozen and `eq` is true, also a `__hash__` derived from the same fields. `Decimal` compares numerically, so `Decimal("10.0") == Decimal("10.00")` is `True`, and numerically equal decimals have equal hashes. `a == b` is `True` and `{a, b}` has one element.\n\n`Customer` defines no `__eq__`, so it inherits identity comparison from `object`. Two objects describing the same customer, `c-42`, compare unequal.\n\nThe DDD reading:\n\n- A **value object** is defined by its attributes, is immutable, and compares by value. A frozen dataclass is a good fit. Note the subtlety, though: `10.0` and `10.00` are equal here but print differently. If scale matters for money in your domain, normalise it in `__post_init__` (for example with `quantize` to the currency\'s minor unit) so that equal values also look equal.\n- An **entity** has an identity that persists while its attributes change. Comparing by Python object identity is wrong for entities, because the same customer is often loaded twice (two requests, two sessions). Comparing by all attributes is also wrong, because a renamed customer is still the same customer. Entities should compare by their domain identifier, here `customer_id`.',
    productionImplications:
      'Equality bugs in domain objects surface as duplicates in sets and dictionaries, cache misses, and failed "has this changed" checks. Entities compared by object identity behave differently depending on whether two code paths happened to load the same instance, which with ORMs depends on session scope. Value objects that are mutable or that hash inconsistently with equality corrupt sets and dictionary keys silently. Decide equality explicitly for every domain type and cover it with a test.',
    misconceptions: [
      {
        claim: 'Two `Decimal` values with different numbers of decimal places are not equal.',
        correction:
          '`Decimal` equality and hashing are numeric. The exponent is preserved for display and arithmetic context, which is why money types often normalise scale explicitly.',
      },
      {
        claim: 'Entities should compare equal when all their fields are equal.',
        correction:
          'Entities compare by identity, meaning their domain identifier. Field-by-field equality is the definition of a value object.',
      },
    ],
    modelAnswer:
      'It prints True 1 False. The frozen dataclass gets generated eq and hash over its fields, and Decimal compares numerically, so 10.0 and 10.00 are equal and the set has one element. Customer has no eq, so it uses object identity and the two instances differ even though they describe the same customer. That is the value object versus entity distinction: Money compares by value, but Customer should compare by its customer id, not by object identity and not by all fields. I would also normalise the money scale if 10.0 and 10.00 must look the same.',
    followUps: [
      {
        prompt: 'How would you implement equality for `Customer` as an entity, and what pitfalls do ORMs add?',
        difficulty: 'intermediate',
        keyPoints: [
          'Compare by the domain identifier only, and hash by it as well',
          'If the identifier is assigned by the database on insert, equality before and after persisting differs; prefer identifiers assigned at creation',
          'ORM proxies or subclasses can make type checks in `__eq__` fail; compare against the entity type carefully',
          'Never use mutable attributes in the hash of an object stored in sets or dict keys',
        ],
      },
    ],
    prerequisites: ['Python dataclasses', 'Entities and value objects'],
    versions: [],
    references: [
      { title: 'Python documentation: dataclasses (eq, frozen and __hash__)', url: 'https://docs.python.org/3.11/library/dataclasses.html', kind: 'official' },
      { title: 'Python documentation: decimal', url: 'https://docs.python.org/3.11/library/decimal.html', kind: 'official' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 5, Entities and Value Objects' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'arch-tactical-005',
    tags: ['domain-events', 'dual-write', 'transactional-outbox', 'consistency'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Publishing a domain event before the commit',
    prompt:
      'An application service changes an aggregate, saves it, and publishes the aggregate\'s domain event to a message broker. The team considers two orderings: commit the database transaction and then publish, or publish and then commit.\n\nStatement: **publishing the event before committing the database transaction makes the two outcomes consistent, so that either both the state change and the event happen or neither does.**',
    answer: false,
    explanation:
      'The statement is false. Neither ordering makes a database commit and a broker publish atomic, because they are two separate systems with no shared transaction. Changing the order only changes which inconsistency you get:\n\n- **Commit, then publish**: if the process crashes or the broker is unreachable after the commit, the state change is stored and the event is lost.\n- **Publish, then commit**: if the commit fails (constraint violation, deadlock, optimistic-lock conflict, crash), consumers have already received an event about a change that never happened. They may ship goods, send e-mails or update their own state based on a fiction. This is usually worse, because the false event cannot be withdrawn.\n\nThe standard remedy is the **transactional outbox**: store the event in an outbox table in the same database transaction as the state change, and let a separate relay or change-data-capture process publish it after commit. The event is then published at least once if and only if the change committed, and consumers must be idempotent because of the "at least once".',
    productionImplications:
      'Dual writes fail rarely, which is why they survive testing and cause data drift in production: a few orders a week whose downstream state never updated, or phantom events after rollbacks. Symptoms are found by reconciliation, not by error logs. Use an outbox (or log-based change data capture) for any event that other systems act on, monitor the age of the oldest unpublished outbox row, and make consumers idempotent with a stable event id.',
    misconceptions: [
      {
        claim: 'Publishing to the broker inside a `@Transactional` method makes the publish part of the database transaction.',
        correction:
          'The database transaction manager does not control the broker. The publish happens immediately (or on its own transaction), independently of whether the database commit later succeeds.',
      },
      {
        claim: 'Retrying the publish after commit is enough to make it reliable.',
        correction:
          'Retries cover transient broker errors but not a crash between commit and publish, because the pending event exists only in memory.',
      },
    ],
    modelAnswer:
      'False. Swapping the order just changes the failure. If I publish first and the commit then fails, consumers act on an event for a change that never happened, which is usually worse than losing an event. The database and the broker have no shared transaction, so the fix is a transactional outbox: write the event into an outbox table in the same transaction as the change, and have a relay or change data capture publish it afterwards. That gives at-least-once publication exactly when the change committed, so consumers have to be idempotent.',
    followUps: [
      {
        prompt: 'Kafka supports transactions. Does that solve this problem for a service writing to PostgreSQL and Kafka?',
        difficulty: 'advanced',
        keyPoints: [
          'Kafka transactions make writes to several Kafka partitions and consumer offsets atomic, within Kafka only',
          'They do not include an external database in the same atomic commit',
          'A database plus Kafka still needs an outbox, change data capture, or an idempotent design that tolerates the gap',
          'Chaining a database transaction and a Kafka transaction still leaves a window between the two commits',
        ],
      },
    ],
    prerequisites: ['Database transactions', 'Message brokers'],
    versions: [],
    references: [
      { title: 'Microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
      { title: 'Microservices.io: Domain event', url: 'https://microservices.io/patterns/data/domain-event.html', kind: 'article' },
      { title: 'Implementing Domain-Driven Design (Vernon)', kind: 'book', locator: 'Chapter 8, Domain Events' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-tactical-006',
    tags: ['aggregate', 'aggregate-root', 'reference-by-identity', 'entity-equality', 'java'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a subscription aggregate with a seat limit',
    prompt:
      '`Subscription` is an aggregate root in a SaaS billing context. Its invariant is that the number of assigned seats never exceeds `maxSeats`. `Customer` is a separate aggregate. `Seat` and `SubscriptionId` are immutable.\n\nFill in each blank so that the class protects its invariant, follows the aggregate rules, and implements entity equality correctly.',
    template: {
      language: 'java',
      code: code`
        public final class Subscription {
            private final SubscriptionId id;
            private final {{customer-ref}} customer;
            private final int maxSeats;
            private final List<Seat> seats = new ArrayList<>();
            private final List<Object> events = new ArrayList<>();

            public void assignSeat(UserId user) {
                if ({{guard}}) {
                    throw new SeatLimitReachedException(id);
                }
                seats.add(new Seat(user));
                events.add(new SeatAssigned(id, user));
            }

            public List<Seat> seats() {
                return {{view}};
            }

            @Override
            public boolean equals(Object o) {
                return o instanceof Subscription other && {{equality}};
            }

            // constructor and hashCode() (based on id) omitted
        }
      `,
    },
    blanks: [
      {
        id: 'customer-ref',
        options: [
          { id: 'customer-id', text: '`CustomerId`', rationale: 'Correct. Another aggregate is referenced by its identity, so loading or saving a subscription never loads, locks or modifies the customer.' },
          { id: 'customer', text: '`Customer`', rationale: 'An object reference to another aggregate pulls it into this aggregate\'s object graph, invites changes to both in one transaction, and blurs the consistency boundary.' },
          { id: 'customer-entity', text: '`CustomerEntity`', rationale: 'This couples the domain model to a persistence class and still references the other aggregate by object instead of by identity.' },
          { id: 'optional-customer', text: '`Optional<Customer>`', rationale: 'Wrapping the reference in `Optional` changes nothing about the boundary problem, and `Optional` is not intended as a field type.' },
        ],
        answer: 'customer-id',
      },
      {
        id: 'guard',
        options: [
          { id: 'ge', text: '`seats.size() >= maxSeats`', rationale: 'Correct. If the subscription is already full, adding one more would exceed the limit, so the method refuses before changing anything.' },
          { id: 'gt', text: '`seats.size() > maxSeats`', rationale: 'This lets a full subscription accept one more seat: with `maxSeats` seats assigned, the condition is false and the count becomes `maxSeats + 1`.' },
          { id: 'plus-one', text: '`seats.size() + 1 >= maxSeats`', rationale: 'This refuses the last allowed seat: with `maxSeats - 1` seats assigned, adding one would reach the limit exactly, which is allowed.' },
          { id: 'empty', text: '`seats.isEmpty()`', rationale: 'This refuses the first seat and accepts all others, which is unrelated to the invariant.' },
        ],
        answer: 'ge',
      },
      {
        id: 'view',
        options: [
          { id: 'copy-of', text: '`List.copyOf(seats)`', rationale: 'Correct. Callers get an unmodifiable snapshot, so the only way to add a seat is `assignSeat`, where the limit is checked.' },
          { id: 'raw', text: '`seats`', rationale: 'Returning the internal list lets any caller add seats directly and bypass the guard.' },
          { id: 'sublist', text: '`seats.subList(0, seats.size())`', rationale: '`subList` returns a view backed by the internal list; adding to it adds to the aggregate\'s list.' },
          { id: 'synchronized', text: '`Collections.synchronizedList(seats)`', rationale: 'The wrapper is thread-safe but fully modifiable and backed by the internal list, so it leaks mutation just like the raw list.' },
        ],
        answer: 'copy-of',
      },
      {
        id: 'equality',
        options: [
          { id: 'by-id', text: '`id.equals(other.id)`', rationale: 'Correct. An entity is the same entity as long as its identity is the same, whatever its current attributes.' },
          { id: 'by-seats', text: '`seats.equals(other.seats)`', rationale: 'Two different subscriptions with the same seats would be equal, and one subscription would stop being equal to itself after a seat is assigned.' },
          { id: 'same-ref', text: '`this == other`', rationale: 'Two instances loaded separately for the same subscription would be unequal, which breaks sets and comparisons across sessions.' },
          { id: 'by-attrs', text: '`maxSeats == other.maxSeats && customer.equals(other.customer)`', rationale: 'Attribute equality is value-object semantics; two subscriptions of the same customer with the same plan are still different subscriptions.' },
        ],
        answer: 'by-id',
      },
    ],
    explanation:
      'Each blank tests one aggregate rule.\n\n- **Reference other aggregates by identity.** Holding a `CustomerId` instead of a `Customer` keeps the boundary explicit: a transaction on the subscription cannot change the customer by accident, the customer is not loaded with every subscription, and the two can later live in different stores or services.\n- **Check the invariant before the change.** With `n` seats assigned, adding one gives `n + 1`, which must not exceed `maxSeats`. So refuse when `n + 1 > maxSeats`, that is `n >= maxSeats`. Off-by-one guards are a common way invariants fail.\n- **Never hand out mutable internals.** `List.copyOf` returns an unmodifiable copy. The raw list, a `subList` view and a synchronized wrapper all let callers mutate the aggregate\'s state without passing through `assignSeat`.\n- **Entities compare by identity.** `id.equals(other.id)`, with `hashCode` based on `id` as well. Comparing by attributes treats the entity like a value object; comparing by reference breaks as soon as the same subscription is loaded twice.\n\nThe event recorded in `assignSeat` lets other parts of the system react, for example billing prorating the new seat, without the aggregate knowing about them.',
    productionImplications:
      'Aggregate rules are usually broken by code written months later by someone else: a batch job that adds seats through the collection getter, a service that loads the customer through the subscription and modifies both. Making the wrong thing impossible in the class design is cheaper than catching it in review. Off-by-one errors in limits are a typical source of revenue leakage in SaaS billing; cover the boundary values (`maxSeats - 1`, `maxSeats`) with tests. Concurrent `assignSeat` calls on the same subscription must still be serialised, typically with an optimistic version on the aggregate.',
    misconceptions: [
      {
        claim: 'Returning a copy of an internal collection is enough; whether it is modifiable does not matter.',
        correction:
          'A modifiable copy is safe for the aggregate but misleading for callers, whose changes silently go nowhere. An unmodifiable copy fails fast and makes the intended API, `assignSeat`, obvious.',
      },
      {
        claim: 'Holding an object reference to a related aggregate is fine as long as you do not modify it.',
        correction:
          'The reference itself makes modification easy, drags the other aggregate into loading and locking, and hides the dependency. Identity references keep the boundary visible.',
      },
    ],
    modelAnswer:
      'The customer is another aggregate, so I hold a CustomerId. The guard must refuse when the subscription is already full, so seats.size() greater than or equal to maxSeats. The getter returns List.copyOf so nobody can add a seat without going through assignSeat, where the check is. And equality is by id, because an entity stays the same entity whatever its attributes are; comparing seats or attributes is value-object thinking, and reference equality breaks when the same subscription is loaded twice.',
    followUps: [
      {
        prompt: 'Two administrators assign the last free seat at the same moment, each in their own transaction. What prevents the limit from being exceeded?',
        difficulty: 'advanced',
        keyPoints: [
          'Both load the subscription with the same version and both pass the in-memory guard',
          'An optimistic version on the aggregate root makes the second commit fail, because the version changed',
          'The seat rows are children, so the root\'s version must be incremented on every change, including when only the collection changes',
          'The failed request is retried against the fresh state and then hits the guard',
        ],
      },
    ],
    prerequisites: ['Aggregates and invariants', 'Java collections'],
    versions: [
      { tech: 'Java', range: '16+', note: 'Pattern matching for instanceof (o instanceof Subscription other) is standard from Java 16; List.copyOf from Java 10.' },
    ],
    references: [
      { title: 'Vaughn Vernon: Effective Aggregate Design, part II', url: 'https://www.dddcommunity.org/library/vernon_2011/', kind: 'article' },
      { title: 'List (Java SE 21 API): copyOf and subList', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html', kind: 'official' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 6, Aggregates' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-tactical-007',
    tags: ['aggregate-design', 'invariants', 'concurrency', 'optimistic-locking', 'booking'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Aggregate design for meeting-room bookings',
    prompt:
      'A workplace app books meeting rooms. The rule: **two confirmed bookings of the same room must never overlap in time**. Bookings never span midnight. There are about 300 rooms and each room has up to 20 bookings a day; the app keeps bookings for two years. The service uses PostgreSQL at READ COMMITTED and optimistic locking with a version column on aggregate roots.\n\nWhich aggregate design enforces the rule under concurrent requests while limiting loading and contention to what the rule needs?',
    options: [
      {
        id: 'room-day',
        text: 'A `RoomDaySchedule` aggregate per room and date that holds that day\'s bookings, checks overlaps in its `book` method, and is protected by its version.',
        rationale:
          'Correct. The rule only ever relates bookings of one room on one day, so that set is the consistency boundary. Two concurrent bookings for the same room and day conflict on the version; bookings for other rooms or days do not contend at all. (The schedule needs a unique key on room and date, or must be created up front, so that two first bookings of a day also collide.)',
      },
      {
        id: 'booking-check',
        text: 'A `Booking` aggregate per booking, with the application service querying for overlapping bookings of that room before inserting the new one.',
        rationale:
          'Check-then-insert races: two transactions can both see no overlap and both insert. Each insert creates a new row, so no version conflict occurs.',
      },
      {
        id: 'room-all',
        text: 'A `Room` aggregate that holds all of the room\'s bookings, past and future, and checks overlaps in its `book` method.',
        rationale:
          'This enforces the rule, but it loads up to two years of bookings for every change and makes bookings for different days of the same room conflict with each other.',
      },
      {
        id: 'event-cancel',
        text: 'A `Booking` aggregate per booking, plus a handler of `BookingConfirmed` events that cancels the later of two overlapping bookings.',
        rationale:
          'The overlapping bookings are both confirmed until the handler runs, which the rule forbids, and users are told their booking succeeded before it is taken away.',
      },
      {
        id: 'for-update',
        text: 'A `Booking` aggregate per booking, with the overlap query run as `SELECT ... FOR UPDATE` on that room\'s bookings for the day before the insert.',
        rationale:
          '`FOR UPDATE` locks only rows that exist. If the room has no bookings yet that day, or the overlapping booking is being inserted concurrently, there is nothing to lock and both inserts succeed.',
      },
    ],
    answer: 'room-day',
    explanation:
      'An aggregate must contain every object that a true invariant relates, because only then can one transaction on one aggregate check and enforce it. "No overlap" relates bookings to each other, so a single `Booking` cannot enforce it alone. The question is how large the containing aggregate must be.\n\nThe rule only compares bookings of the same room, and since bookings never cross midnight, only bookings of the same room on the same day. `RoomDaySchedule(roomId, date)` is therefore exactly the scope of the invariant: about 20 bookings, loaded in one read. Its version serialises concurrent changes to that schedule. The second of two concurrent requests fails on the version check, reloads, and is either accepted (no overlap) or refused.\n\n`Room` with all bookings also enforces the rule, but loads two years of data and makes a booking for next Tuesday conflict with one for next Friday. The per-booking designs cannot enforce it at READ COMMITTED: a check-then-insert sees no conflicting row in both transactions, and `FOR UPDATE` cannot lock rows that do not exist yet. Cleaning up afterwards with an event handler gives up the rule.\n\nOutside the domain model, PostgreSQL can also enforce non-overlap declaratively with an exclusion constraint on a range column, which is a good safety net even with the aggregate in place.',
    productionImplications:
      'Sizing aggregates to the invariant determines both correctness and throughput. Too small and the rule races; too large and unrelated users collide, causing optimistic-lock retries that grow with load. With per-day schedules, monitor version conflicts per aggregate to find hot spots (a popular room at 9:00 on Monday). A `RoomDaySchedule` row may need to be created on first booking of the day, which itself must be race-safe, for example with a unique key on room and date and insert-on-conflict. A database exclusion constraint is cheap insurance against code paths that bypass the aggregate.',
    misconceptions: [
      {
        claim: 'Optimistic locking prevents any concurrent conflict in the data it protects.',
        correction:
          'A version column detects concurrent updates to the same row. Two inserts of new rows never conflict on a version, so invariants across rows need a shared aggregate root, a constraint, or a lock on something both transactions touch.',
      },
      {
        claim: 'If a rule involves several objects, the aggregate should include everything related to them.',
        correction:
          'Include exactly what the invariant relates. Here that is one room\'s bookings for one day, not the room\'s whole history.',
      },
    ],
    modelAnswer:
      'The invariant relates bookings to each other, so a single booking cannot enforce it, but it only ever relates bookings of one room on one day, because nothing crosses midnight. So I would make a RoomDaySchedule aggregate per room and date, with a book method that checks overlaps and a version for optimistic locking. Two concurrent requests for the same room and day conflict on the version, and everything else runs in parallel. A Room aggregate with all bookings would be correct but would load years of data and serialise unrelated days, and per-booking designs race at READ COMMITTED because there is no existing row to conflict on. I would add a PostgreSQL exclusion constraint as a safety net.',
    followUps: [
      {
        prompt: 'The business now allows bookings that cross midnight. How does the design change?',
        difficulty: 'advanced',
        keyPoints: [
          'A booking can now conflict with bookings on two dates, so one per-day aggregate no longer contains the whole invariant',
          'Options: a booking spanning two days updates both day schedules in one transaction, in a fixed order to avoid deadlocks',
          'Or choose a different time bucket (per week) if cross-day bookings are frequent',
          'Or rely on a database exclusion constraint on a time range as the enforcing mechanism, with the aggregate handling the rest',
        ],
      },
    ],
    prerequisites: ['Aggregates and invariants', 'Optimistic locking', 'Transaction isolation levels'],
    versions: [{ tech: 'PostgreSQL', range: '16 to 18', note: 'Exclusion constraints on range types need the btree_gist extension when combined with equality on a scalar column such as room_id.' }],
    references: [
      { title: 'Vaughn Vernon: Effective Aggregate Design, part I', url: 'https://www.dddcommunity.org/library/vernon_2011/', kind: 'article' },
      { title: 'PostgreSQL 17 documentation: Exclusion Constraints', url: 'https://www.postgresql.org/docs/17/ddl-constraints.html#DDL-CONSTRAINTS-EXCLUSION', kind: 'official' },
      { title: 'Implementing Domain-Driven Design (Vernon)', kind: 'book', locator: 'Chapter 10, Aggregates' },
    ],
    hints: ['Which bookings does one booking ever have to be compared with?', 'What does a version column protect against, and what does it not see?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'arch-tactical-008',
    tags: ['domain-events', 'spring-data', 'transactional-event-listener', 'spring-modulith', 'outbox'],
    difficulty: 'expert',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Domain events from a Spring Data aggregate to another module',
    prompt:
      'In a Spring Boot modular monolith, `Order` extends Spring Data\'s `AbstractAggregateRoot<Order>`, and `order.confirm()` calls `registerEvent(new OrderConfirmed(id, customerId))`. The exhibit shows the application service and a listener in the loyalty module. `accounts` is a Spring Data JPA repository; no other transaction configuration exists.\n\nWhich statements are correct? Select all that apply.',
    exhibits: [
      {
        id: 'code',
        kind: 'code',
        language: 'java',
        title: 'Application service and listener',
        code: code`
          @Service
          class ConfirmOrder {
              private final OrderRepository orders;

              @Transactional
              public void confirm(OrderId id) {
                  Order order = orders.findById(id).orElseThrow();
                  order.confirm();
                  // no orders.save(order): the change is flushed by dirty checking
              }
          }

          @Component
          class LoyaltyPoints {
              private final LoyaltyAccountRepository accounts;

              @TransactionalEventListener
              void on(OrderConfirmed event) {
                  LoyaltyAccount account = accounts.findByCustomerId(event.customerId());
                  account.addPoints(10);
                  accounts.save(account);
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'no-save',
        text: 'As written, `OrderConfirmed` is never published: Spring Data publishes registered events only from repository `save` and `delete` calls.',
        rationale:
          'Correct. Publication is tied to `save`, `saveAll`, `delete`, `deleteAll`, `deleteAllInBatch` and `deleteInBatch`. Dirty checking persists the state change but never touches the event list.',
      },
      {
        id: 'after-commit',
        text: 'Once `orders.save(order)` is added, the listener runs after the confirming transaction commits, because `AFTER_COMMIT` is the default phase.',
        rationale:
          'Correct. `AFTER_COMMIT` is the default phase of `@TransactionalEventListener`, so the listener is bound to the commit and is skipped if the transaction rolls back.',
      },
      {
        id: 'lost-writes',
        text: 'Inside the listener, `accounts.save(account)` joins the transaction that has already committed, so the points are not committed unless the listener uses `REQUIRES_NEW`.',
        rationale:
          'Correct. In the after-commit callback the transactional resources may still be bound; data access joins the finished transaction and no further commit follows. Spring\'s documentation advises `PROPAGATION_REQUIRES_NEW` for transactional work at that point.',
      },
      {
        id: 'rollback',
        text: 'If the listener throws an exception, the order confirmation is rolled back together with the loyalty change, because both run in the transaction that `confirm` opened.',
        rationale:
          'Incorrect. The confirmation has already committed when an `AFTER_COMMIT` listener runs, so an exception cannot undo it. Spring\'s `TransactionSynchronization.afterCommit` documentation says a `RuntimeException` there is propagated to the caller, which can make a successful confirmation look failed.',
      },
      {
        id: 'crash',
        text: 'If the process stops after the commit and before the listener finishes, the points are lost unless the event was also stored durably, as in Spring Modulith\'s event publication registry.',
        rationale:
          'Correct. The event exists only in memory. Spring Modulith\'s registry writes a publication entry in the original business transaction and marks it complete when the listener succeeds, so incomplete publications can be retried.',
      },
      {
        id: 'async',
        text: 'Adding `@Async` to the listener makes delivery durable, because the event is queued on the executor before the confirming transaction commits.',
        rationale:
          'Incorrect. A transactional listener is still invoked after commit, and `@Async` hands it to an in-memory executor queue. A crash loses queued tasks just the same.',
      },
    ],
    answer: ['no-save', 'after-commit', 'lost-writes', 'crash'],
    explanation:
      'Four mechanisms interact here.\n\n**Publication is tied to repository calls.** `AbstractAggregateRoot` exposes its registered events through `@DomainEvents`. Spring Data publishes them when the aggregate is passed to `save`, `saveAll`, `delete`, `deleteAll`, `deleteAllInBatch` or `deleteInBatch`, then clears them via `@AfterDomainEventPublication`. A change persisted only by JPA dirty checking publishes nothing. Calling `orders.save(order)` on a managed entity is a no-op for persistence but necessary for the events.\n\n**Default phase.** `@TransactionalEventListener` runs in `AFTER_COMMIT` unless configured otherwise. If no transaction is active when the event is published, the listener is not invoked at all unless `fallbackExecution = true`.\n\n**Writes after commit.** Spring\'s `TransactionSynchronization.afterCommit` documentation warns that the transaction has committed but its resources may still be active, so data access there still participates in the original transaction and nothing commits it. The listener\'s repository call, which uses the default `REQUIRED` propagation, joins that finished transaction. The fix is to run the listener in its own transaction, `@Transactional(propagation = Propagation.REQUIRES_NEW)`. Spring Modulith\'s `@ApplicationModuleListener` bundles exactly that with `@Async` and `@TransactionalEventListener`.\n\n**Durability.** An application event is an in-memory method call. Between commit and the end of the listener, a crash or deployment loses it. `@Async` does not change that. Spring Modulith\'s event publication registry writes a log entry per listener in the original transaction and marks it complete on success, which is an outbox for in-process listeners. Republishing incomplete entries on restart is opt-in through `spring.modulith.events.republish-outstanding-events-on-restart`.',
    productionImplications:
      'Each of these failures is silent. Missing `save` calls mean events are published on some code paths (where `save` happens to be called) and not others. Listener writes joining a finished transaction disappear without an error. Exceptions in after-commit listeners report failure to a user whose action succeeded. Crashes lose events that nobody notices until a customer asks where their points are. In production, use a durable mechanism (event publication registry, outbox) for cross-module side effects, run listeners in their own transactions, make them idempotent because retries will deliver twice, and alert on incomplete publications older than a threshold.',
    misconceptions: [
      {
        claim: 'Spring Data publishes an aggregate\'s domain events whenever the entity is flushed.',
        correction:
          'Publication happens only in the listed repository methods, which receive the aggregate instance. Flushes from dirty checking do not publish events.',
      },
      {
        claim: 'An `AFTER_COMMIT` listener can simply call repositories, and its changes are committed as usual.',
        correction:
          'Without a new transaction, its data access joins the already committed transaction and is never committed. Use `REQUIRES_NEW` for transactional work in after-commit listeners.',
      },
      {
        claim: '`@TransactionalEventListener` guarantees that the listener eventually runs.',
        correction:
          'It guarantees only that it runs after a successful commit in the same process. Durable delivery needs the event to be stored in the same transaction, for example by an event publication registry or an outbox.',
      },
    ],
    modelAnswer:
      'There are four traps here. First, nothing is published at all, because Spring Data only publishes events registered on an aggregate when you call save or delete with it; dirty checking does not count. Second, once save is added, the listener runs after commit, which is the default phase. Third, the listener\'s repository call joins the transaction that has already committed, so the points are never written unless the listener runs in REQUIRES_NEW. Fourth, the event is in memory, so a crash after commit loses it. An exception in the listener does not roll back the order, and @Async does not make anything durable. For cross-module side effects I would use Spring Modulith\'s application module listener with the event publication registry, or an outbox, and make the listener idempotent.',
    followUps: [
      {
        prompt: 'With the event publication registry and republication on restart enabled, what must the loyalty listener do to be safe?',
        difficulty: 'expert',
        keyPoints: [
          'Be idempotent: a listener that committed but crashed before its publication was marked complete is invoked again',
          'Use a stable key such as the order id to detect that points were already granted',
          'Keep the listener transaction short and independent of the original one',
          'Monitor and resubmit failed or stale publications, which are not retried automatically by default',
        ],
        modelAnswer:
          'It has to be idempotent. The registry marks a publication complete after the listener succeeds, so if the process dies between the listener\'s commit and that update, the event is delivered again after restart. I would record the order id together with the points, for example a unique constraint on a points-granted table, so a second delivery is a no-op. The listener runs in its own transaction, and I would watch for publications that stay incomplete, because stale or failed publications are only marked and resubmitted if that is configured or done explicitly.',
      },
    ],
    prerequisites: ['Spring transaction management', 'Domain events', 'Transactional outbox'],
    versions: [
      { tech: 'Spring Boot', range: '3.x and 4.x', note: 'Spring Framework 6.x and 7.x, Spring Data 3.x and 4.x.' },
      { tech: 'Spring Modulith', range: '1.x and 2.x', note: 'Event publication registry; republication on restart is opt-in.' },
    ],
    references: [
      { title: 'Spring Data Commons reference: Publishing Events from Aggregate Roots', url: 'https://docs.spring.io/spring-data/commons/reference/repositories/core-domain-events.html', kind: 'official' },
      { title: 'Spring Framework reference: Transaction-bound Events', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html', kind: 'official' },
      { title: 'TransactionSynchronization.afterCommit (Spring Framework API)', url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/support/TransactionSynchronization.html', kind: 'official' },
      { title: 'Spring Modulith reference: Working with Application Events', url: 'https://docs.spring.io/spring-modulith/reference/events.html', kind: 'official' },
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '33521a230267bee2', limitations: 'Options reworded to remove answer cues on 2026-12-07; new distractors checked against Spring Framework TransactionSynchronization.afterCommit Javadoc.' },
  },
])
