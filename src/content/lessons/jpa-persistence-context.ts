import { code, defineLessons } from '../define'

/**
 * The JPA persistence context, taught from the SQL Hibernate really sends. Every statement
 * quoted below was recorded with Hibernate ORM 7.4.15 and H2 2.5.252 on JDK 21
 * (docs/verification/part7d/hibernate-persistence-context/run-output.txt).
 */
export default defineLessons([
  {
    id: 'jpa-persistence-context',
    title: 'The persistence context: what Hibernate writes, and when',
    objectives: [
      { concept: 'persistence-context', objective: 'pc-states-identity' },
      { concept: 'persistence-context', objective: 'pc-flush-and-dirty-checking' },
      { concept: 'persistence-context', objective: 'pc-merge-and-cascade' },
      { concept: 'persistence-context', objective: 'pc-lazy-and-growth' },
    ],
    level: 2,
    prerequisites: ['transaction-acid'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['transaction-acid'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: a setter call in four situations',
        items: [{ kind: 'question', id: 'spring-jpa-006' }],
      },
      {
        id: 'states-and-flush',
        type: 'explanation',
        title: 'Entity states, identity, dirty checking and flush',
        depths: {
          refresher: [
            '- A **persistence context** is the set of managed entities one `EntityManager` (one Hibernate `Session`) tracks. In Spring it usually lives as long as the transaction (for the whole web request when open-in-view is on, which is Spring Boot\'s default for web applications).',
            '- **States:** new (never persisted), managed (in a context), detached (was managed, context closed or cleared), removed (scheduled for deletion).',
            '- **Identity:** one context holds at most one instance per id. `find` twice returns the same object.',
            '- **Dirty checking:** at flush, Hibernate compares each managed entity with the snapshot taken when it was loaded and sends one `UPDATE` per changed entity (setting every column unless the entity uses `@DynamicUpdate`). No `save()` is needed.',
            '- **Flush is not commit:** a flush sends SQL inside the transaction; a rollback still undoes it. With flush mode `AUTO`, Hibernate flushes before a query whose result the pending changes could affect.',
          ].join('\n'),
          foundational: [
            'An entity is a plain Java object. What makes a change reach the database is not the object but the persistence context that tracks it.',
            '',
            'When you `find` an entity, Hibernate puts it in the context and keeps a copy of the loaded state (the snapshot). When you call a setter, nothing happens yet. At **flush** (by default at commit, before certain queries, or when you call `flush()`), Hibernate walks every managed entity, compares it with its snapshot and generates the `INSERT`, `UPDATE` and `DELETE` statements needed. This is the unit-of-work pattern: you change objects, the ORM works out the SQL.',
            '',
            'An object is in one of four states:',
            '',
            '- **New:** created with `new`, unknown to any context. Nothing it does reaches the database. `persist` makes it managed.',
            '- **Managed:** in an open context. Its changes are written at flush.',
            '- **Detached:** it has an id and a row, but its context is closed or was cleared. Its changes stay in memory unless it is merged.',
            '- **Removed:** `remove` was called; the row is deleted at flush.',
            '',
            'One context holds **one instance per id**. Two `find` calls for the same id return the same object, and a JPQL query that returns that row hands back the instance already in the context. A different `EntityManager` returns a different object.',
            '',
            'Flushing and committing are different steps. A flush sends SQL on the transaction\'s connection; the commit makes it durable. A rollback after a flush undoes what the flush sent.',
          ].join('\n'),
          mechanism: [
            '**Persist and identifiers.** `persist` makes the object managed at once. With a sequence-generated id, Hibernate only fetches the next value; the `INSERT` waits for the flush. With an identity column it must insert immediately to learn the id, which also prevents JDBC insert batching.',
            '',
            '**Snapshots.** For each entity loaded read-write, the context stores the loaded column values. At flush it compares field by field. Setting a field to the value it already has produces no `UPDATE`. The cost of a flush therefore grows with the number of managed entities, not with the number you changed.',
            '',
            '**Automatic flush.** In flush mode `AUTO` (the default), before running a JPQL or HQL query Hibernate checks whether pending changes touch the tables the query reads, and flushes them if so; the query then sees your own changes. In mode `COMMIT` it does not, and the query can return data that contradicts the objects you hold. Native SQL queries follow separate rules, because Hibernate cannot tell which tables they read.',
            '',
            '**Flush order.** Within one flush Hibernate orders statements by kind (orphan removals, inserts, updates, collection changes, then entity deletes), not by the order of your calls. Calling `remove()` on a row and then `persist()` on its replacement with the same unique value can therefore fail on the constraint, because the insert runs before the delete; an explicit `flush()` between the two fixes it. Replacing a child through `orphanRemoval` does not hit this, because orphan removals run first.',
          ].join('\n'),
          production: [
            '- **Unexpected updates** come from dirty checking: a getter that normalises a field, a mapper that writes back into an entity, a setter in validation. Read paths should use read-only transactions or projections.',
            '- **"My change was not saved"** is usually a detached entity: a setter called after the transaction ended, in a controller or a cache.',
            '- **Tests that roll back** may never flush, so constraint violations and flush-order bugs pass. Flush explicitly in such tests, or commit.',
            '- **Statement counts** are the cheapest guard: assert the number of statements a use case sends in an integration test, so a lazy-loading regression fails the build.',
          ].join('\n'),
        },
        simplifications: [
          'The second-level cache, which is shared across contexts, is left out; spring-jpa-009 covers it.',
          'Extended (conversation-scoped) persistence contexts are not discussed.',
        ],
      },
      {
        id: 'recorded-trace',
        type: 'worked-example',
        title: 'Worked example: reading the SQL of four small units of work',
        problem:
          'Predict the SQL that each unit of work sends, then compare with the recorded output. The `Customer` entity has a sequence-generated id (allocation size 1) and a `name`; customer 1 exists.',
        assumptions: [
          'Plain Jakarta Persistence with Hibernate ORM 7.4.15 and H2; every SQL statement is printed when Hibernate prepares it.',
          'Each unit of work uses a new EntityManager and one transaction; flush mode AUTO unless stated.',
        ],
        steps: [
          {
            text: '`persist(new Customer("Ana"))`, then `flush()`, then commit.',
            why: 'Shows that persist makes the object managed without inserting: only the sequence is called until the flush.',
            state: 'Recorded: `select next value for customer_seq` at persist (contains=true, id=1); `insert into Customer (name,id) values (?,?)` at flush; nothing more at commit.',
            code: {
              language: 'java',
              code: code`
                Customer ana = new Customer("Ana");
                em.persist(ana);     // select next value for customer_seq
                em.flush();          // insert into Customer (name,id) values (?,?)
                em.getTransaction().commit();
              `,
            },
          },
          {
            text: '`find(Customer.class, 1L)` twice, then a JPQL query for id 1.',
            why: 'Identity: the context returns the instance it already has. `find` checks the context first; a query always runs SQL but maps the row onto the existing instance.',
            state: 'Recorded: one SELECT for the two finds (a == b is true); one SELECT for the query, which returned the same instance (c == a is true). A second EntityManager returned a different object.',
          },
          {
            text: 'Load customer 1, call `setName("Ana Smith")`, commit. Then repeat with the same value.',
            why: 'Dirty checking compares with the snapshot at flush; there is no save call, and an unchanged value produces nothing.',
            state: 'Recorded: SELECT, then `update Customer set name=? where id=?` at commit. With the same value: SELECT only, no UPDATE.',
            learnerCompletes: true,
          },
          {
            text: 'Load customer 1, `setName("Temporary")`, run `select count(c) from Customer c where c.name = \'Temporary\'`, then roll back.',
            why: 'Separates flush from commit: the automatic flush sends the UPDATE so the query sees it, and the rollback undoes it.',
            state: 'Recorded: SELECT; then `update Customer ...` immediately before the count; count = 1; after rollback a new EntityManager read the old name. With `FlushModeType.COMMIT` the UPDATE was not sent and the count was 0.',
            learnerCompletes: true,
          },
        ],
        result:
          'Persist schedules, flush writes, commit makes durable, and a rollback undoes even flushed SQL. Within one context there is one object per id, and changes to managed objects are found by comparison at flush, not by calls.',
        incorrectApproach: {
          approach: 'Reading the UPDATE in the log during step 4 as proof that the change was committed.',
          whyItFails: 'The automatic flush runs inside the open transaction. The log shows SQL sent, not SQL committed; the rollback that follows removes it, as the fresh read shows.',
        },
      },
      {
        id: 'guided-dirty-checking',
        type: 'guided',
        title: 'Guided practice: a change without save()',
        item: { kind: 'question', id: 'spring-jpa-005' },
        support: 'Decide first whether the entity is managed when the setter runs, then when the flush happens. Step 3 of the worked example is the same situation.',
      },
      {
        id: 'merge-cascade-lazy',
        type: 'explanation',
        title: 'Merge, cascade, lazy loading and a context that keeps growing',
        depths: {
          refresher: [
            '- **merge** copies a detached (or new) object onto a managed instance and **returns that instance**. The argument stays detached; keep using the return value.',
            '- **Cascade** is per association and per operation: `CascadeType.ALL` on order lines means persist, merge and remove of the order apply to its lines. Nothing cascades where nothing is declared.',
            '- **orphanRemoval** deletes a child that is removed from the parent\'s collection. Cascade `REMOVE` alone does not.',
            '- **Lazy** associations are proxies or collection wrappers that load on first access, and only while their context is open; afterwards: `LazyInitializationException`.',
            '- A context keeps every entity it loads until `clear()` or `close()`. Long batch jobs must flush and clear in chunks.',
          ].join('\n'),
          foundational: [
            '**Merge.** A detached object cannot become managed again by itself, because the new context may already hold an instance with that id, and a context allows only one. So `merge` works by copy: it finds the managed instance with the same id (loading it with a `SELECT` if needed), copies the detached state onto it and returns it. For a new object it creates a new managed instance. In the recorded run, `merge(detached)` returned another object; `contains(detached)` stayed false; a setter called on the argument after `merge` never reached the database.',
            '',
            '**Cascade.** An operation on one entity does not spread to related entities unless the association says so. An order\'s lines belong to the order, so `@OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)` makes one `persist(order)` insert the order and its three lines (four inserts in the recorded run), and removing a line from the list delete its row. The order\'s customer has its own life cycle and no cascade: a new, unsaved customer on a new order is an error, which Hibernate 7.4 raised inside `persist` as `TransientPropertyValueException` (wrapped in `IllegalStateException`). Use `getReference` to point at an existing customer by id without loading it.',
            '',
            '**Lazy loading.** `find(order)` loaded only the order row; the customer was an uninitialised proxy and the lines an uninitialised collection. Calling `lines.size()` sent a second `SELECT`, `customer.getName()` a third. After the `EntityManager` closed, `lines.size()` on a freshly loaded order threw `LazyInitializationException: Cannot lazily initialize collection of role ... (no session)`.',
            '',
            '**Growth.** In the recorded run, persisting 2,000 customers left 2,000 entities in the context, and one query that loaded every customer put all 2,002 in it. `clear()` detached them all; a change made before `clear()` and never flushed was discarded.',
          ].join('\n'),
          mechanism: [
            '**Merge of a graph.** With cascade `MERGE` (included in `ALL`), merging a detached order merges its lines too, and the managed collection is made to match the detached one. A line missing from the detached collection is then an orphan, and `orphanRemoval` deletes it; with cascade `MERGE` alone the row would stay. In the recorded run a detached order holding two of its three lines was merged: Hibernate loaded the order with its lines in one join, deleted the missing line as an orphan, and the database kept two lines. With cascade `MERGE` and `orphanRemoval`, merging graphs that came from a client can therefore delete data the client merely omitted.',
            '',
            '**What the specification requires.** Jakarta Persistence says a flush must throw `IllegalStateException` when a managed entity references a new entity through an association without cascade `PERSIST`. Hibernate may fail earlier; for a non-optional association it failed in `persist` and marked the transaction rollback-only.',
            '',
            '**Proxies.** A lazy to-one is a generated subclass (the run printed `Customer$HibernateProxy`); its id is available without a query. Equality and `getClass()` comparisons on proxies are a classic source of bugs, which is one reason entity `equals` should compare ids with `instanceof`, not `getClass()`.',
            '',
            '**Why growth hurts.** Every managed entity costs its object plus its snapshot, and every flush compares all of them. A loop that loads and changes rows in one context slows down as it goes, and can run out of memory. Process in chunks: flush, then `clear()`, every few hundred rows, or use a read-only query, a projection or a `StatelessSession` for bulk work.',
          ].join('\n'),
          production: [
            '- Put cascade and orphan removal only on children that cannot exist without the parent. Cascading towards shared entities (customers, products) deletes or overwrites data other aggregates use.',
            '- In services, load by id inside the transaction and apply a command, rather than merging detached graphs from clients.',
            '- Fix `LazyInitializationException` with a fetch plan for the use case (join fetch, entity graph, DTO projection), not with `EAGER` or open-in-view.',
            '- In batch jobs, size the chunk, flush and clear per chunk, and watch heap and flush time; spring-jpa-012 walks through a job that slows down as it runs.',
          ].join('\n'),
        },
        simplifications: [
          'Bytecode-enhanced lazy loading of basic attributes is not covered.',
          'Optimistic locking, which would make a stale merge fail, is covered by spring-jpa-004 and spring-jpa-011.',
        ],
      },
      {
        id: 'apply-merge',
        type: 'application',
        title: 'Apply: editing an object after merge',
        item: { kind: 'question', id: 'spring-jpa-013' },
      },
      {
        id: 'apply-cascade',
        type: 'application',
        title: 'Apply: what cascades with an order',
        item: { kind: 'question', id: 'spring-jpa-014' },
      },
      {
        id: 'recall-growth',
        type: 'recall',
        title: 'Recall: a batch job that slows down',
        item: { kind: 'question', id: 'spring-jpa-012' },
      },
      {
        id: 'summary',
        type: 'summary',
        title: 'Summary',
        points: [
          'An entity is new, managed, detached or removed; only managed entities have their changes written, at flush.',
          'One persistence context holds one instance per id; find and queries return that instance.',
          'Flush sends SQL inside the transaction; commit makes it durable; a rollback undoes flushed SQL too. AUTO flushes before affected queries.',
          'merge copies onto a managed instance and returns it; the argument stays detached.',
          'Cascade is declared per association; orphanRemoval deletes children removed from the collection.',
          'Lazy associations load only while their context is open, and a context keeps every loaded entity until clear() or close().',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'apply-merge', 'apply-cascade'] },
    resources: [
      { kind: 'primer', id: 'spring-hibernate/jpa-persistence' },
      { kind: 'incident', id: 'incident-hibernate-n-plus-one' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Hibernate 7 user guide, the Spring Framework 7 transaction docs and PostgreSQL 17 docs; both Maven experiments (Hibernate 7.4, Spring Boot 4.2, H2) were re-run and matched the records. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'd28cf76c5c83a493',
    },
  },
])
