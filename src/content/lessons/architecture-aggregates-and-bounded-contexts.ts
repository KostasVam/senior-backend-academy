import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'architecture-aggregates-and-bounded-contexts',
    title: 'Aggregates and bounded contexts: where rules and models live',
    objectives: [
      { concept: 'aggregate', objective: 'agg-building-blocks' },
      { concept: 'aggregate', objective: 'agg-invariants' },
      { concept: 'aggregate', objective: 'agg-boundary' },
      { concept: 'bounded-context', objective: 'bc-language' },
      { concept: 'bounded-context', objective: 'bc-context-map' },
    ],
    level: 3,
    prerequisites: ['encapsulation-and-abstraction', 'modularity-coupling-cohesion'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['encapsulation-and-abstraction', 'modularity-coupling-cohesion'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [
          { kind: 'question', id: 'arch-tactical-004' },
          { kind: 'question', id: 'arch-boundaries-011' },
        ],
      },
      {
        id: 'building-blocks',
        type: 'explanation',
        title: 'Entities, value objects and aggregates',
        depths: {
          refresher: [
            '- An **entity** keeps its identity while its attributes change; two entities are the same if their identities are equal.',
            '- A **value object** has no identity, is immutable and is compared by its values: money, a date range, an order line.',
            '- An **aggregate** is a cluster of objects changed as one unit. Outside code reaches it only through its **root**, which enforces the **invariants**: the rules that must hold after every change.',
            '- Keep aggregates small, change one aggregate per transaction, and refer to other aggregates by identity.',
            '- A **bounded context** is the scope within which one model and its language are consistent; the same word can mean different things in two contexts.',
          ].join('\n'),
          foundational: [
            'Business rules are easy to state and hard to keep. "An order’s total never exceeds the customer’s limit" is one sentence, but in an ordinary codebase it is checked in a controller, re-checked in a batch job, and forgotten in the handler that another team wrote last month. Domain-driven design (DDD) gives that rule a home.',
            '',
            '**Entities and value objects.** An order is an entity: it is the same order after a line is added. An order line can be a value object: "3 of SKU A at 12.50" is fully described by its values, and changing the quantity means replacing the line, not editing it. Making value objects immutable removes a whole category of bugs: nobody can change a line that someone else is holding.',
            '',
            '**Aggregates.** The order and its lines form an **aggregate**. The order is the **root**; the lines are inside. The rule about the total is an **invariant** of the aggregate, and the root is the only object allowed to change the lines, so it can check the rule every time. Martin Fowler summarises the idea: outside objects hold references only to the root, and transactions should not cross aggregate boundaries.',
            '',
            'Three habits make the root a real guard and not a decoration:',
            '',
            '- **No mutable internals leave the root.** A getter that returns the internal list is a write path in disguise. Return an immutable copy, or a read-only view, of immutable elements.',
            '- **Derived values are derived.** A stored total that callers can set, or that has to be updated by hand, will eventually disagree with the lines. Compute it.',
            '- **A refused command changes nothing.** Check the rule on the proposed state and switch to it only if it holds, so a failed call leaves no half-applied change.',
            '',
            '**Bounded contexts.** In a large business, "order" or "policy" means different things to different groups. Sales talks about an order being negotiated; the warehouse talks about an order being picked; finance talks about an order being invoiced. Forcing one `Order` class to serve all three produces a model that fits none, and teams that break each other’s rules. A **bounded context** draws a line around the part of the system where one model and one **ubiquitous language** apply. Inside it, words have one meaning. Across contexts, explicit translation connects the models.',
            '',
            '**Common misconceptions.** "Every related object belongs in the aggregate": relationship is not the test; a shared invariant is. "A bounded context is a microservice": a context is a model boundary, and several contexts can live in one deployable application. "Value objects are just small classes": their defining traits are immutability and equality by value.',
          ].join('\n'),
          mechanism: [
            '**Why one aggregate per transaction.** An aggregate is the unit of consistency, so it is also the natural unit of locking. With optimistic locking, each root carries a version; two concurrent changes to the same order conflict and one retries, while changes to different orders never meet. If one transaction changes several aggregates, their locks are held together, contention grows with the number of aggregates touched, and a later split into separate services or databases becomes hard. Vaughn Vernon’s aggregate-design essays turn this into rules of thumb: model true invariants in consistency boundaries, design small aggregates, reference other aggregates by identity, and use eventual consistency outside the boundary.',
            '',
            '**Drawing the boundary from invariants.** Ask of each rule: must it hold at the end of every transaction, or may it be repaired a moment later? "Lines never exceed the order limit" must hold at every commit and involves only the order, so it lives in the order aggregate. "Do not oversell stock" involves a stock item, not the order; it lives in a stock aggregate, and the order is confirmed only after a reservation there succeeds. The rules stay strict; what becomes eventual is the order’s status. Rules that span aggregates are coordinated by domain events or an explicit process, with visible intermediate states and compensation when a step fails.',
            '',
            '**Context mapping.** Where contexts meet, a **context map** names the relationship, using the vocabulary of Evans’ book:',
            '',
            '- **customer-supplier**: the downstream team’s needs shape the upstream team’s plans;',
            '- **conformist**: the downstream team adopts the upstream model as it is;',
            '- **shared kernel**: a small model owned jointly, changed only together;',
            '- **open host service** with a **published language**: the upstream offers a stable protocol for many consumers;',
            '- **anti-corruption layer**: the downstream translates the upstream model into its own, so foreign terms and quirks do not leak in;',
            '- **separate ways**: no integration at all, when it costs more than it brings.',
            '',
            'Fowler notes that the dominant factor in drawing these lines is usually human culture: where the language changes, the model should change too.',
          ].join('\n'),
          production: [
            'The failure modes of getting this wrong are recognisable in production. Oversized aggregates show up as optimistic-lock retry storms, long transactions and deadlocks between unrelated users. Anemic models, where entities are bags of setters, show up as invariant violations that nobody can reproduce, because the guilty write path is some caller in another module. Missing context boundaries show up as one class with a hundred fields and three teams that must coordinate every release.',
            '',
            'Practical checks for a code review:',
            '',
            '- Can any caller change an aggregate’s internals without going through the root? Look for getters returning internal collections, public setters and mutable value objects.',
            '- Does one transaction change more than one aggregate? If so, is that a deliberate, documented trade-off?',
            '- Does a domain class import another context’s model directly, or is there a translation at the boundary?',
            '',
            'The aggregate guards its rule within a process; the database guards it across processes. Keep the version column on the root, and remember that a guard in Java or Python does not help if another service writes the same table directly.',
          ].join('\n'),
        },
        simplifications: [
          'Domain services, repositories and factories are only mentioned; the tactical-ddd primer covers them.',
          'Subdomain classification (core, supporting, generic) is left to the boundaries primer.',
          'Event sourcing, where an aggregate is rebuilt from its events, is not covered.',
        ],
      },
      {
        id: 'rule-placement',
        type: 'diagram',
        title: 'Where each rule of an ordering system lives',
        purpose:
          'Read the second column first. Rules that must hold at every commit live inside exactly one aggregate. Rules that involve two aggregates are coordinated between them, and only the status in between is eventual.',
        exhibit: {
          id: 'rules',
          kind: 'table',
          title: 'Rules of a wholesale ordering system and their owners',
          columns: ['Rule', 'Must hold at every commit?', 'Owner', 'Mechanism'],
          rows: [
            ['An order line has a positive quantity', 'yes', 'OrderLine value object', 'validated when the line is created; lines are immutable'],
            ['The order total never exceeds the order limit', 'yes', 'Order aggregate', 'every change goes through the root, which checks the proposed state'],
            ['Available stock never drops below zero', 'yes', 'StockItem aggregate', 'reserve(orderId, quantity) checks and records in one transaction'],
            ['An order is confirmed only with stock reserved', 'no: confirmed a moment later', 'process across Order and StockItem', 'stock-reserved event, outbox, idempotent handler; rejected on failure'],
            ['"Customer" in invoicing means the billing account', 'not a consistency rule', 'Invoicing context', 'translation from the sales context’s customer at the boundary'],
          ],
          caption: 'An illustrative domain. Another business might accept backorders, which would change the third row.',
        },
        alt: 'A table of five rules. Positive line quantity is enforced by the immutable order line. The order total limit is enforced by the order aggregate root. Non-negative stock is enforced by the stock item aggregate. Confirming an order only with reserved stock is coordinated across the two aggregates by an event and becomes true a moment later. The meaning of customer in invoicing is not a consistency rule but a model choice of the invoicing context, translated at the boundary.',
      },
      {
        id: 'worked-boundary',
        type: 'worked-example',
        title: 'Worked example: closing the write paths of an order',
        problem:
          'A team’s `Order` class exposes `getLines()` returning its internal list and a `setTotal()` used by a handler that adds an express-delivery surcharge. Production shows orders whose total exceeds the limit. Redesign the class so that the rule "the total never exceeds the limit" cannot be broken by any caller.',
        assumptions: [
          'Lines are kept in memory as a list inside the order.',
          'Each request loads its own instance; a version column on the order prevents concurrent lost updates.',
        ],
        steps: [
          {
            text: 'List every way the lines or the total can change from outside: `addLine`, the list returned by `getLines()`, `setTotal()`, and any mutable field of a line.',
            why: 'An invariant is only as strong as the weakest write path. The bug is usually in a path nobody thought of as a write.',
          },
          {
            text: 'Make the line a value object: immutable, validated on creation, compared by value. Return lines as an immutable copy.',
            why: 'With immutable elements in an immutable container, the returned value cannot be used to change the order.',
            learnerCompletes: true,
          },
          {
            text: 'Delete `setTotal()` and compute the total from the lines. Move the surcharge into the aggregate as a command, for example `addSurcharge(amount)`, that checks the rule like any other change.',
            why: 'A stored, settable total is a second source of truth. A surcharge raises the total, so it is exactly the kind of change the rule must check, and it belongs to the root that owns the rule.',
          },
          {
            text: 'In every command, build the proposed lines, check the limit on them, and replace the current lines only if the check passes; otherwise throw.',
            why: 'A refused command must leave the order exactly as it was, or a caller that catches the exception continues with a half-changed order.',
            state: 'Write paths left: addLine, changeQuantity, removeLine, addSurcharge, each checking the proposed state.',
          },
        ],
        result:
          'Every change to the order now passes through four methods on the root, each of which checks the rule on the proposed state. The total cannot disagree with the lines because it is computed, and the lines cannot be changed from outside because they are immutable values in an immutable container.',
        incorrectApproach: {
          approach: 'Add a validation step to the surcharge handler and keep the setter, since that handler is the only caller that broke the rule.',
          whyItFails:
            'It fixes today’s caller and leaves the write path open for the next one. The rule moves back into callers, which is exactly what the aggregate exists to prevent.',
        },
      },
      {
        id: 'guided-seats',
        type: 'guided',
        title: 'Guided practice: a seat limit in Java',
        item: { kind: 'question', id: 'arch-tactical-006' },
        support:
          'Look for the three write paths from the worked example: the guard on the command, the view of the collection that the root returns, and what makes two subscriptions the same subscription.',
      },
      {
        id: 'apply-invariants',
        type: 'application',
        title: 'Application: implement the order aggregate',
        item: { kind: 'exercise', id: 'exercise-py-order-aggregate' },
      },
      {
        id: 'recall-contexts',
        type: 'recall',
        title: 'Recall: one class, three meanings',
        item: { kind: 'question', id: 'arch-boundaries-002' },
      },
      {
        id: 'apply-context-map',
        type: 'application',
        title: 'Application: naming context relationships',
        item: { kind: 'question', id: 'arch-boundaries-003' },
      },
      {
        id: 'transfer-bookings',
        type: 'transfer',
        title: 'Transfer: a rule over time slots',
        item: { kind: 'question', id: 'arch-tactical-007' },
        shift:
          'Here the invariant is not about the children of one parent object but about bookings that overlap in time, so the boundary has to be found in the rule itself rather than in the object graph.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Entities are compared by identity; value objects are immutable and compared by value.',
          'An aggregate root is the only way to change the aggregate, and it checks the invariants on every change.',
          'Expose no mutable internals, derive totals, and leave the aggregate unchanged when a command is refused.',
          'Draw aggregate boundaries around rules that must hold at every commit; reference other aggregates by identity and coordinate across them with events.',
          'A bounded context is the scope of one model and its language; context maps name how contexts relate, and an anti-corruption layer keeps foreign models out.',
        ],
      },
    ],
    completion: { attempt: ['apply-invariants', 'recall-contexts', 'apply-context-map', 'transfer-bookings'] },
    resources: [
      { kind: 'primer', id: 'architecture-ddd/tactical-ddd' },
      { kind: 'primer', id: 'architecture-ddd/boundaries' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Fowler (BoundedContext, DDD_Aggregate), the SRE book chapters 27 and 32, Terraform and AWS provider docs, AWS RDS and SQS docs and Supabase docs, and the repository sync docs; findings applied and re-reviewed twice. No human expert review.',
      fingerprint: '17cefc88dbce8695',
    },
  },
])
