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
])
