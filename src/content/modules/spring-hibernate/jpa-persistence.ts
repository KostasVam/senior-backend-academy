import { code, defineQuestions } from '@/content/define'

export default defineQuestions('spring-hibernate', 'jpa-persistence', [
  {
    id: 'spring-jpa-001',
    tags: ['n-plus-one', 'batch-size', 'join-fetch', 'entity-graph', 'pagination'],
    difficulty: 'advanced',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Twenty-one statements for one page of orders',
    prompt:
      'An endpoint returns the 20 most recent orders with the SKUs of their lines. The `purchase_order` table holds 3 million rows. The SQL log for one request is shown below (Hibernate 6, PostgreSQL).\n\nWhich change reduces the number of statements to a constant **and** keeps the 20-row limit in the SQL sent to the database?',
    exhibits: [
      {
        id: 'mapping',
        kind: 'code',
        language: 'java',
        title: 'Mapping, repository and service',
        code: code`
          @Entity
          @Table(name = "purchase_order")
          public class PurchaseOrder {
              @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)
              private Long id;

              private Instant createdAt;

              @OneToMany(mappedBy = "order", fetch = FetchType.LAZY)
              private List<OrderLine> lines = new ArrayList<>();
          }

          public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long> {
              @Query("select o from PurchaseOrder o order by o.createdAt desc")
              List<PurchaseOrder> findRecent(Pageable page);
          }

          @Transactional(readOnly = true)
          public List<OrderSummary> recent() {
              return repository.findRecent(PageRequest.of(0, 20)).stream()
                      .map(o -> new OrderSummary(o.getId(),
                              o.getLines().stream().map(OrderLine::getSku).toList()))
                      .toList();
          }
        `,
      },
      {
        id: 'sql',
        kind: 'code',
        language: 'sql',
        title: 'SQL log for one request',
        code: code`
          select po1_0.id, po1_0.created_at
          from purchase_order po1_0
          order by po1_0.created_at desc
          fetch first ? rows only;

          select l1_0.order_id, l1_0.id, l1_0.quantity, l1_0.sku
          from order_line l1_0
          where l1_0.order_id = ?;

          -- the second statement appears 20 times, each with a different order_id
        `,
      },
    ],
    options: [
      {
        id: 'join-fetch',
        text: 'Change the query to `select o from PurchaseOrder o join fetch o.lines order by o.createdAt desc`.',
        rationale:
          'One statement, but the limit disappears from it. A join multiplies order rows by their lines, so a SQL row limit would cut orders in half. Hibernate therefore reads the **entire** joined result and paginates in memory, with warning HHH90003004. On 3 million orders that is an outage.',
      },
      {
        id: 'eager',
        text: 'Map the collection with `fetch = FetchType.EAGER`.',
        rationale:
          'For a JPQL query Hibernate still loads each order\'s collection with a separate select, only now immediately and for every query that returns orders, whether the lines are needed or not.',
      },
      {
        id: 'batch-size',
        text: 'Annotate `lines` with `@BatchSize(size = 20)`.',
        rationale:
          'Correct. The first query is unchanged and keeps its limit. When the first collection is touched, Hibernate initialises it together with the pending collections of up to 19 other orders in the persistence context, with one select by a set of order ids. Two statements in total.',
      },
      {
        id: 'entity-graph',
        text: 'Add `@EntityGraph(attributePaths = "lines")` to `findRecent`.',
        rationale:
          'An entity graph on a collection attribute is turned into a join fetch, so it has the same consequence as writing the join fetch by hand: pagination moves into memory.',
      },
    ],
    answer: 'batch-size',
    explanation:
      'The log shows the N+1 pattern: one query for the parents, then one query per parent when its lazy collection is first touched inside the loop.\n\nThere are three families of fixes, and pagination decides between them.\n\n- **Fetch in the same query** (`join fetch`, entity graph). One round trip, ideal for to-one associations and for unpaginated to-many reads. With a to-many association and a row limit it breaks: the SQL result has one row per *line*, so "first 20 rows" no longer means "first 20 orders". Hibernate refuses to produce wrong results and instead drops the limit from the SQL, fetches everything and cuts the list in memory.\n- **Fetch in a second query for many parents at once** (`@BatchSize`, or `hibernate.default_batch_fetch_size` globally). The paged query stays as it is; collections are then loaded for a batch of parent ids in one statement. The number of statements is `1 + ceil(N / batchSize)`, here 2.\n- **Do not load entities at all**: a projection query that returns exactly the columns needed, usually in two steps (page of ids, then details for those ids).\n\n`EAGER` is not a fetch strategy for queries. It only removes the choice: the association is always loaded, and for JPQL queries it is loaded by additional selects.',
    productionImplications:
      'N+1 is invisible with small test data and grows linearly with page size and with nesting depth; it usually appears as a latency regression after data growth or after a serializer starts touching one more association. In-memory pagination is worse because it is not linear in page size but in table size, and it shows only as a warning in the log. Set `hibernate.query.fail_on_pagination_over_collection_fetch=true` so that it fails in tests instead. Count statements in integration tests for the important read paths, and consider a global `default_batch_fetch_size` as a safety net, not as a substitute for deliberate fetch plans.',
    misconceptions: [
      {
        claim: 'A fetch join is always the right fix for N+1.',
        correction:
          'It is right for to-one associations and for unpaginated reads. Combined with a row limit on a to-many association, it silently moves pagination into application memory.',
      },
      {
        claim: 'Mapping the association as EAGER removes the extra queries.',
        correction:
          'It changes when they run, not whether they run, and applies to every query on the entity. For JPQL queries eager associations are loaded with additional selects.',
      },
    ],
    modelAnswer:
      'The log is a classic N plus one: one query for the page of orders and then one select per order when the lazy lines collection is touched. The instinctive fix is a join fetch or an entity graph, but this query is paginated and lines is a to-many association. A join multiplies the rows, so Hibernate cannot apply the limit in SQL; it loads the whole joined result and paginates in memory, which on three million orders is far worse than the N plus one. So I would keep the paged query as it is and put a batch size on the collection. Then the collections for all twenty orders are loaded by one extra statement. If the endpoint only needs a few columns, a two-step projection, ids first and then details for those ids, is even better.',
    followUps: [
      {
        prompt: 'The summary must also include each order\'s payments, a second `List` collection. What happens if you join fetch both collections, and what do you do instead?',
        difficulty: 'advanced',
        keyPoints: [
          'Two bag collections fetched in one query raise `MultipleBagFetchException`; with sets it runs but returns a Cartesian product of lines times payments per order',
          'Fetch at most one collection per query',
          'Load the page of orders, then each collection with its own query for those ids, or rely on batch fetching',
          'Changing `List` to `Set` to silence the exception hides the Cartesian product instead of removing it',
        ],
      },
      {
        prompt: 'How would you detect N+1 regressions automatically before they reach production?',
        difficulty: 'advanced',
        keyPoints: [
          'Integration tests that assert the number of statements for a use case, using Hibernate statistics or a DataSource proxy',
          'Realistic association cardinality in test data; one child per parent hides the problem',
          'Fail on in-memory pagination through the Hibernate setting',
          'In production, watch statements per request or per trace span rather than only latency',
        ],
      },
    ],
    prerequisites: ['Lazy loading', 'JPQL', 'SQL joins and row limits'],
    versions: [{ tech: 'Hibernate ORM', range: '6.x', note: 'Warning code HHH90003004; the code was HHH000104 in Hibernate 5.' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Fetching (batch fetching, fetch joins)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#fetching',
        kind: 'official',
      },
      {
        title: 'High-Performance Java Persistence (Vlad Mihalcea)',
        kind: 'book',
        locator: 'Chapter on fetching: N+1 query problem and paginating collection fetches',
      },
    ],
    hints: ['After a join with `order_line`, what does one row of the result represent?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-jpa-002',
    tags: ['jdbc-batching', 'identity', 'sequence', 'id-generation', 'bulk-insert'],
    difficulty: 'advanced',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Batching is configured, but no batches are executed',
    prompt:
      'A nightly job persists 1,000 ledger entries in one transaction. It takes 2.3 seconds, nearly all of it in network round trips to PostgreSQL. JDBC batching is switched on, yet the Hibernate session statistics show no batch.\n\nWhich change allows Hibernate to send these inserts in JDBC batches?',
    exhibits: [
      {
        id: 'ddl',
        kind: 'code',
        language: 'sql',
        title: 'Table',
        code: code`
          create table ledger_entry (
              id         bigint generated by default as identity primary key,
              account_id bigint         not null,
              amount     numeric(19, 4) not null,
              booked_at  timestamptz    not null
          );
        `,
      },
      {
        id: 'entity',
        kind: 'code',
        language: 'java',
        title: 'Entity and import method',
        code: code`
          @Entity
          @Table(name = "ledger_entry")
          public class LedgerEntry {
              @Id
              @GeneratedValue(strategy = GenerationType.IDENTITY)
              private Long id;
              // account, amount, bookedAt ...
          }

          @Transactional
          public void importEntries(List<LedgerEntry> entries) {     // 1,000 entries
              entries.forEach(entityManager::persist);
          }
        `,
      },
      {
        id: 'config',
        kind: 'code',
        language: 'properties',
        title: 'Configuration',
        code: code`
          spring.jpa.properties.hibernate.jdbc.batch_size=50
          spring.jpa.properties.hibernate.generate_statistics=true
        `,
      },
      {
        id: 'stats',
        kind: 'code',
        language: 'plaintext',
        title: 'Session metrics (excerpt)',
        code: code`
          Session Metrics {
              1489600 nanoseconds spent preparing 1000 JDBC statements;
              2331457200 nanoseconds spent executing 1000 JDBC statements;
              0 nanoseconds spent executing 0 JDBC batches;
              11213900 nanoseconds spent executing 1 flushes (flushing a total of 1000 entities and 0 collections);
          }
        `,
      },
    ],
    options: [
      {
        id: 'order-inserts',
        text: 'Set `hibernate.order_inserts=true`.',
        rationale:
          'Ordering groups inserts of the same entity type so that a batch is not broken by interleaved types. There is only one type here, and the inserts are not eligible for batching in the first place.',
      },
      {
        id: 'sequence',
        text: 'Switch the id to `GenerationType.SEQUENCE` with an allocation size of 50.',
        rationale:
          'Correct. With a sequence Hibernate knows each id before the insert, so it can defer all inserts to flush time and group them into batches of 50. With an allocation size of 50 it needs only one sequence call per 50 entities.',
      },
      {
        id: 'rewrite',
        text: 'Add `reWriteBatchedInserts=true` to the PostgreSQL JDBC URL.',
        rationale:
          'The driver can only rewrite batches that it receives. Hibernate is sending 1,000 single statements, so there is nothing to rewrite. It becomes a useful second step once batching works.',
      },
      {
        id: 'flush-clear',
        text: 'Call `flush()` and `clear()` on the `EntityManager` after every 50 entities.',
        rationale:
          'That bounds the size of the persistence context and is good practice for large imports, but it does not change how each insert is sent. With identity ids every insert has already been executed by the time `persist` returns.',
      },
      {
        id: 'bigger-batch',
        text: 'Raise `hibernate.jdbc.batch_size` to 1000 so that the whole import fits into one batch.',
        rationale:
          'The batch size is not the limit. The statistics show zero batches: batching is not being used for these inserts at any size.',
      },
    ],
    answer: 'sequence',
    explanation:
      'A managed entity must have an identifier, because the persistence context is a map keyed by entity type and id.\n\nWith `GenerationType.IDENTITY` the id is produced by the database **as a side effect of the insert**. Hibernate therefore has to execute the `INSERT` at the moment `persist` is called and read back the generated key. It cannot postpone the statement until flush, and so it cannot collect statements into a JDBC batch. The Hibernate documentation states it directly: insert batching is disabled transparently when an identity generator is used. That is what the metrics show: 1,000 statements, 0 batches.\n\nWith a **sequence** the id is obtained separately and in advance. Hibernate asks for a block of ids (`allocationSize`, matching the sequence\'s `INCREMENT BY`), assigns them in memory, queues the inserts and at flush sends them in batches of `hibernate.jdbc.batch_size`. For 1,000 rows and size 50 that is 20 sequence calls and 20 batch executions instead of 1,000 round trips.\n\nThe other options address real but different concerns: `order_inserts` for interleaved entity types, `flush`/`clear` for memory, and the driver\'s rewrite option for turning a batch into multi-row inserts.',
    productionImplications:
      'Check batching with the statistics, never by reading the SQL log, which prints one line per statement either way. Updates and deletes can still be batched with identity ids; the limitation concerns inserts. When moving to sequences, the sequence increment must equal the allocation size, otherwise id blocks overlap and inserts fail with duplicate keys. Gaps in ids are normal and must not carry business meaning. On MySQL, which has no sequences, the usual answers are client-generated ids such as UUIDs or bypassing the ORM for bulk loads. For very large imports, plain JDBC batches or `COPY` are faster than any ORM setting.',
    misconceptions: [
      {
        claim: 'Setting `hibernate.jdbc.batch_size` is enough to get batched inserts.',
        correction:
          'It enables batching where Hibernate is able to defer statements. Inserts of entities with identity-generated ids are executed one at a time regardless of the setting.',
      },
      {
        claim: 'Sequences cost an extra round trip per row, so identity columns are faster.',
        correction:
          'With an allocation size above 1, Hibernate fetches ids in blocks: one sequence call covers many entities, and the inserts themselves can then be batched.',
      },
    ],
    modelAnswer:
      'The statistics show a thousand statements and zero batches, and the entity uses identity generation, which is the cause. With identity the database produces the id during the insert, and Hibernate needs the id to manage the entity, so it must execute each insert immediately on persist and cannot queue them into a batch. Hibernate documents that it disables insert batching in that case. I would switch to a sequence with an allocation size of fifty, aligned with the sequence increment. Then ids are allocated in blocks up front, inserts are deferred to flush and sent in batches. After that I would add the driver option that rewrites batched inserts, and flush and clear periodically to keep the persistence context small.',
    followUps: [
      {
        prompt: 'What has to be true about the database sequence when the allocation size is 50, and what happens if it is not?',
        difficulty: 'advanced',
        keyPoints: [
          'The sequence must increment by the allocation size, so that each call reserves a block of 50 ids',
          'If the sequence increments by 1 while Hibernate assumes blocks of 50, different application instances hand out overlapping ids and inserts fail with duplicate keys',
          'Ids are no longer contiguous or strictly ordered by insertion time across instances',
          'Other writers to the table (scripts, other services) must use the same sequence',
        ],
      },
      {
        prompt: 'Batching now works, but an import of orders with their lines is still slow and the statistics show many small batches. What do you check?',
        difficulty: 'expert',
        keyPoints: [
          'Interleaved parent and child inserts end a batch at every type change: enable `hibernate.order_inserts` (and `order_updates`)',
          'Driver-level rewrite of batched inserts for PostgreSQL',
          'Persistence context growth: flush and clear in chunks, or use a stateless session',
          'Whether the import should bypass entities entirely: JDBC batch or `COPY`, then validate with constraints',
        ],
      },
    ],
    prerequisites: ['Persistence context', 'Primary key generation strategies', 'JDBC batch updates'],
    versions: [{ tech: 'Hibernate ORM', range: '5.x and 6.x' }, { tech: 'PostgreSQL', range: '10+', note: 'Identity columns; the driver option is reWriteBatchedInserts.' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Batching (JDBC batching and identity generators)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#batch',
        kind: 'official',
      },
      {
        title: 'High-Performance Java Persistence (Vlad Mihalcea)',
        kind: 'book',
        locator: 'Chapters on identifiers and on batching',
      },
    ],
    hints: ['At what moment does Hibernate learn the id of an entity whose key is an identity column?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-jpa-003',
    tags: ['open-in-view', 'lazy-initialization', 'dto-projection', 'fetch-plan', 'api-design'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Turning off open-in-view breaks half the endpoints',
    prompt:
      'Your team\'s Spring Boot 3 REST service logs a warning at start-up that `spring.jpa.open-in-view` is enabled by default. A colleague sets it to `false` to silence the warning. Several endpoints now fail with `LazyInitializationException` while the response is being serialised to JSON.\n\nHalf the team wants to switch the property back on. The other half proposes mapping the affected associations as `EAGER`. Explain what is happening, what each option costs, and what you would do.',
    rubric: [
      { id: 'mechanism', text: 'Explains the exception: lazy associations are proxies or collection wrappers tied to a persistence context; once it is closed at the end of the transaction they cannot be initialised', weight: 3, level: 'must' },
      { id: 'osiv', text: 'Explains open-in-view: an interceptor keeps one EntityManager open for the whole web request, so lazy loading still works in the controller and during serialisation', weight: 3, level: 'must' },
      { id: 'reject-eager', text: 'Rejects blanket EAGER: it applies to every query on the entity, cannot be undone per use case, and produces extra selects or wide joins', weight: 2, level: 'must' },
      { id: 'osiv-costs', text: 'Names the costs of open-in-view: queries triggered outside the service layer (hidden N+1), a connection held for the rest of the request, lazy loads outside any transaction', weight: 3, level: 'senior' },
      { id: 'fetch-plan', text: 'Proposes the real fix: each use case loads what it needs inside the transactional service (fetch join, entity graph, batch fetching or projection) and returns DTOs', weight: 3, level: 'senior' },
      { id: 'migration', text: 'Plans the change safely: tests that serialise real responses, statement counts, endpoint-by-endpoint fixes before or behind the property switch', weight: 2, level: 'senior' },
      { id: 'boundary', text: 'Identifies the design issue behind it: entities exposed as the API contract (coupling, cycles, accidental exposure of fields) and sets a team convention', weight: 2, level: 'staff' },
      { id: 'tradeoff', text: 'Treats it as a trade-off, acknowledging contexts where leaving it on is acceptable, and makes the choice explicit in configuration', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Proposes EAGER everywhere, or `hibernate.enable_lazy_load_no_trans`, as the solution',
      'Cannot say what open-in-view does beyond "it fixes lazy loading"',
      'Wraps controllers in `@Transactional` without discussing connection hold time',
      'Sees no problem in serialising entities directly as API responses',
    ],
    explanation:
      '**The exception.** A lazy association is represented by a proxy or a persistent collection that holds a reference to the session that loaded it. Initialising it means running a query through that session. With open-in-view off, the persistence context lives exactly as long as the transaction, so when the `@Transactional` service method returns an entity, its uninitialised associations are dead ends. Jackson then calls a getter and Hibernate throws.\n\n**Open-in-view.** Spring Boot registers `OpenEntityManagerInViewInterceptor` in web applications. It opens an `EntityManager` at the start of the request and closes it at the end. Service transactions use it, and after they commit it stays open, so lazy loading keeps working in the controller and during serialisation, outside any transaction.\n\n**What that costs.**\n\n- Queries are issued from places nobody reviews as data access: getters called by a serialiser. N+1 patterns appear there without any repository code changing.\n- With Spring\'s default connection handling, the session keeps its JDBC connection until it is closed. A request that does slow work after its transaction, such as calling another service or streaming a large response, holds a pool connection throughout.\n- Each late lazy load runs in auto-commit mode, so one response can mix data from different points in time.\n\n**Why EAGER is worse.** The fetch type in the mapping is global. Every query that returns the entity now loads the association, including the many that do not need it, and for queries it is loaded by additional selects. It can never be made lazy for one use case.\n\n**The fix.** Decide, per use case, what data the response needs, and load exactly that inside the transactional service method: a fetch join or entity graph for to-one and small to-many associations, batch fetching for paged lists, or a projection straight into a DTO. Return DTOs, not entities. Then the persistence context can close with the transaction and nothing downstream can trigger a query.\n\n**Getting there.** Do not flip the property and wait for bug reports. Add tests that perform real HTTP calls and serialise the response with the property off, fix endpoint by endpoint, and add statement-count assertions on the important ones. Then set the property explicitly, so the choice is visible.',
    productionImplications:
      'With open-in-view on, the service is exposed to a specific failure mode: under load, requests that have finished their database work still occupy connections while they wait on something else, and the pool runs dry although the database is idle. It also makes performance depend on the shape of the JSON: adding a field to a response can add a query per row. Whatever the team decides, set `spring.jpa.open-in-view` explicitly. New services should start with it off, because turning it off later means auditing every endpoint.',
    misconceptions: [
      {
        claim: '`LazyInitializationException` means the association should be eager.',
        correction:
          'It means this use case needed data that was not loaded while the persistence context was open. The fix is a fetch plan for that use case, not a global mapping change.',
      },
      {
        claim: 'Open-in-view keeps a transaction open for the whole request.',
        correction:
          'It keeps the EntityManager open. Transactions still begin and end at the service methods; lazy loads afterwards run outside a transaction, each in auto-commit mode.',
      },
    ],
    modelAnswer:
      'The exception comes from serialising entities after their persistence context has closed. A lazy association is a proxy bound to the session that loaded it; with open-in-view off, the session ends with the service transaction, so when Jackson touches the getter there is nothing left to load from. Open-in-view hides this by keeping the EntityManager open for the entire request.\n\nI would not turn it back on as the fix, and I would not go eager. Open-in-view means queries are fired by the serialiser, so we get N plus one problems nobody sees in code review, and the connection stays checked out for the rest of the request, which hurts when the request does anything slow after its database work. Eager is global: every query on that entity pays for the association forever.\n\nWhat I would do is make each endpoint load what it returns, inside the transactional service: a fetch join or entity graph where the association is small, batch fetching for paged lists, or a projection directly into a DTO, and return DTOs instead of entities. To get there safely I would add HTTP-level tests that serialise real responses with the property off, fix the failing endpoints one by one, and add statement-count checks on the important ones. If we need to restore service right now, turning the property back on temporarily is fine, as an explicit setting with a ticket to remove it.',
    followUps: [
      {
        prompt: 'A team-mate suggests annotating the controller methods with `@Transactional` instead. What changes, and is it a good idea?',
        difficulty: 'advanced',
        keyPoints: [
          'Serialisation of the response body still happens after the controller method returns, so the exception remains for `@ResponseBody` endpoints',
          'What does happen: the transaction and its connection are held for the whole controller method, including any remote calls',
          'It moves the transaction boundary into the web layer and couples it to HTTP handling',
          'Mapping to DTOs inside the service transaction solves the problem at the right layer',
        ],
        modelAnswer:
          'It mostly does not help. For a REST controller the body is written by the message converter after the controller method has returned, which is after the transaction would have ended, so Jackson still hits uninitialised proxies. What it does change is that the transaction now spans the whole controller method, so the connection is held during anything else the controller does. I would rather keep transactions in the service layer and have the service return DTOs that are fully populated before the transaction ends.',
      },
      {
        prompt: 'How do you make sure, across a codebase of 200 endpoints, that no endpoint depends on lazy loading outside its transaction, and that it stays that way?',
        difficulty: 'expert',
        keyPoints: [
          'Run the existing HTTP-level test suite with the property off; every failure is a dependency',
          'For untested endpoints, use production traces or statement logs to find queries issued after the service span ends',
          'Roll out by slice: disable per profile or per service, fix, then make it the default',
          'Guardrails: architecture tests that forbid entity types in controller signatures, statement-count assertions, in-memory pagination failing fast',
          'A written convention for new code and a review checklist item',
        ],
        modelAnswer:
          'I would look for evidence rather than read 200 controllers. First, run the HTTP-level tests with the property off: each failure points to an endpoint that relies on late loading. For endpoints without such tests I would use tracing in a production-like environment and look for SQL spans that start after the service span has finished, since those are lazy loads from the web layer. Then I would migrate in slices and switch the default once a slice is clean. To keep it that way I would add an architecture test that stops entity classes from appearing in controller return types, statement-count assertions on the busiest read endpoints, and a short written convention, so that it does not depend on reviewers remembering.',
      },
    ],
    prerequisites: ['Persistence context lifecycle', 'Lazy loading and proxies', 'Transaction boundaries'],
    versions: [
      { tech: 'Spring Boot', range: '2.x and 3.x', note: 'spring.jpa.open-in-view defaults to true in web applications and logs a warning unless set explicitly.' },
      { tech: 'Hibernate ORM', range: '6.x' },
    ],
    references: [
      {
        title: 'Spring Boot reference: SQL Databases (Open EntityManager in View)',
        url: 'https://docs.spring.io/spring-boot/reference/data/sql.html',
        kind: 'official',
      },
      {
        title: 'Hibernate ORM 6.6 User Guide: Fetching',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#fetching',
        kind: 'official',
      },
      {
        title: 'High-Performance Java Persistence (Vlad Mihalcea)',
        kind: 'book',
        locator: 'Chapter on fetching: the Open Session in View anti-pattern',
      },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-jpa-004',
    tags: ['optimistic-locking', 'pessimistic-locking', 'version', 'lost-update', 'long-conversation'],
    difficulty: 'expert',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Preventing a lost update across an edit form',
    prompt:
      'Back-office operators edit customer profiles in a web form. An operator loads a profile (request 1), spends up to several minutes editing, and submits it (request 2). Each request is its own database transaction. When two operators edit the same profile, the second submission silently overwrites the first one\'s changes.\n\nThe requirement: the second submission must be **rejected** so the operator can reload. Which approach meets it?',
    options: [
      {
        id: 'version-reload',
        text: 'Add a `@Version` field. On submit, load the entity by id, copy the submitted fields onto it and let the transaction commit.',
        rationale:
          'The version check then compares against the version read a few milliseconds earlier in the same request. It detects only two submissions whose transactions overlap, not that the form data was based on a state that is minutes old.',
      },
      {
        id: 'pessimistic',
        text: 'Load the profile with `LockModeType.PESSIMISTIC_WRITE` when the form is opened.',
        rationale:
          'A row lock lives only as long as its transaction, which ends with request 1. Keeping it for the editing time would mean holding a transaction and a connection open across user think time, and an abandoned browser tab would block the row.',
      },
      {
        id: 'version-roundtrip',
        text: 'Add a `@Version` field, send its value to the form, and on submit reject the update unless the submitted version equals the version currently stored.',
        rationale:
          'Correct. The version the operator saw travels with the edit, so the check spans the whole conversation. If someone else saved in between, the stored version has moved on and the submission is rejected.',
      },
      {
        id: 'serializable',
        text: 'Run the submit transaction at `SERIALIZABLE` isolation.',
        rationale:
          'Isolation levels govern transactions that run concurrently. The two submissions here can be minutes apart and each is a perfectly serializable single-row update; the conflict lies between a read in one transaction and a write in another, which the database cannot see.',
      },
      {
        id: 'dynamic-update',
        text: 'Annotate the entity with `@DynamicUpdate` so that each submission writes only the columns that operator changed.',
        rationale:
          'That reduces collateral overwrites when operators change different fields, but nothing is rejected, and two edits of the same field still end in a silent last-writer-wins.',
      },
    ],
    answer: 'version-roundtrip',
    explanation:
      'The lost update here spans **two transactions** separated by user think time. Anything that only works inside one database transaction (row locks, isolation levels) cannot protect it without keeping a transaction open while a human types.\n\nOptimistic locking is the standard answer, but `@Version` only helps if the comparison uses the version **the user actually saw**. Hibernate issues `UPDATE ... SET version = ? WHERE id = ? AND version = ?` with the version that the entity had when it was loaded into the current persistence context. If the submit handler loads the entity afresh and copies fields onto it, that version is the current one, and the check passes even though the data in the form was stale.\n\nTwo correct implementations:\n\n- Compare explicitly: load the entity and throw a conflict (HTTP 409 or 412) if the submitted version differs from the loaded one. Setting the version field on a managed entity does not work, because Hibernate ignores application changes to it and uses the loaded value.\n- Or merge a detached object that carries the submitted version; Hibernate then detects the stale version itself.\n\nIn an HTTP API the same idea is expressed with `ETag` and `If-Match`.\n\nPessimistic locking has its place for short, contended critical sections inside one transaction, such as decrementing stock or picking the next job, where retrying after an optimistic failure would be more expensive than waiting.',
    productionImplications:
      'Adding `@Version` and seeing no `OptimisticLockException` in production is not evidence that updates are safe; it may only mean the version never leaves the server. Test the conversation explicitly: load twice, save twice, expect the second save to fail. Decide what the user sees on a conflict (reload, diff, merge) because a bare 409 is a poor experience. For background jobs that update the same rows as users, expect optimistic failures and retry the whole unit of work with a fresh read, never by reusing the stale entity.',
    misconceptions: [
      {
        claim: 'Adding `@Version` to the entity is enough to prevent lost updates.',
        correction:
          'It prevents them between the read and the write of one persistence context. Across requests, the version must be carried by the client and compared on the way back.',
      },
      {
        claim: 'Pessimistic locking is the safer choice when correctness matters.',
        correction:
          'It is only as long-lived as its transaction. For conflicts that span user interactions it either does not apply or requires holding transactions open, which creates availability problems.',
      },
    ],
    modelAnswer:
      'The conflict spans two requests with minutes of think time between them, so it cannot be solved by anything scoped to a single database transaction. A pessimistic lock disappears when the first request ends, and serializable isolation only looks at overlapping transactions. So it is optimistic locking, with one important detail: the version the operator saw has to travel to the form and come back with the submission. If the handler just reloads the entity and copies the fields, Hibernate checks against the version it read a moment ago and the stale edit goes through. I would compare the submitted version with the stored one explicitly and return a conflict, or merge a detached entity carrying that version. In a REST API I would expose it as an ETag with If-Match.',
    followUps: [
      {
        prompt: 'When would you choose a pessimistic lock over optimistic locking?',
        difficulty: 'advanced',
        keyPoints: [
          'High contention on the same rows, where optimistic retries would waste most of the work',
          'Short critical sections within one transaction: stock decrement, balance check and debit, claiming a job',
          'When the read must block competing writers, for example to enforce an invariant across rows',
          'Always with a lock timeout and a consistent lock order; `SKIP LOCKED` for queue-like tables',
        ],
      },
      {
        prompt: 'A batch job updates 10,000 versioned entities while users edit some of them. How do you handle optimistic lock failures in the job?',
        difficulty: 'expert',
        keyPoints: [
          'Process in small transactions so that one conflict does not roll back thousands of rows',
          'After a failure the persistence context is unusable: start a new transaction and reload before retrying',
          'Retry the business operation from a fresh read with a bounded number of attempts, not the stale write',
          'Consider a targeted bulk update with a predicate instead of entity updates when the change does not depend on the current state',
          'Decide which side wins by business rule, and record skipped items for reprocessing',
        ],
      },
    ],
    prerequisites: ['Lost update anomaly', 'Persistence context', 'Row locks and isolation levels'],
    versions: [{ tech: 'Hibernate ORM', range: '5.x and 6.x' }, { tech: 'Jakarta Persistence', range: '2.x and 3.x' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Locking (optimistic and pessimistic)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#locking',
        kind: 'official',
      },
      {
        title: 'Spring Data JPA reference: Locking',
        url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html',
        kind: 'official',
      },
      {
        title: 'Java Persistence with Hibernate, second edition (Bauer, King, Gregory)',
        kind: 'book',
        locator: 'Chapter 11, Transactions and concurrency: optimistic concurrency control and conversations',
      },
    ],
    hints: [
      'How long does a database row lock live?',
      'Which version value does Hibernate put in the `WHERE` clause of the update?',
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-jpa-005',
    tags: ['dirty-checking', 'persistence-context', 'flush', 'managed-entity'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Changing a loaded entity without calling save',
    prompt:
      'Spring Boot 3, Spring Data JPA, Hibernate 6. `orders` is a `JpaRepository`. The method is called from another bean, and no transaction is active before the call. Nothing in the class or method sets `readOnly`.\n\n**Statement:** because `save()` is never called, the new status is not written to the database.',
    exhibits: [
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        code: code`
          @Service
          public class ShippingService {

              @Transactional
              public void markShipped(long orderId) {
                  PurchaseOrder order = orders.findById(orderId).orElseThrow();
                  order.setStatus(OrderStatus.SHIPPED);
              }
          }
        `,
      },
    ],
    answer: false,
    explanation:
      'Inside the transaction, `findById` returns a **managed** entity: the persistence context keeps it, together with a snapshot of the state it was loaded with.\n\nWhen the transaction commits, Hibernate flushes. During the flush it compares every managed entity with its snapshot (dirty checking). The status differs, so Hibernate issues `UPDATE purchase_order SET ... WHERE id = ?` and the commit makes it durable. No `save()` call is needed; for a managed entity `save()` would only be a no-op merge of the entity onto itself.\n\nThis is the unit-of-work pattern: you change objects, the ORM works out the SQL at flush time. It applies only while the entity is managed. The same setter call on a **detached** entity, for example one returned from a finished transaction, changes only the Java object.',
    productionImplications:
      'Dirty checking produces writes nobody wrote explicitly: a getter that normalises a field, a setter called during validation, or a mapping library writing back into an entity all turn into `UPDATE`s at commit. That is why read paths should run in read-only transactions or use projections, and why mapping code should never write into entities it only meant to read. Conversely, code reviewers sometimes "fix" missing `save()` calls; they are harmless but signal a misunderstanding worth discussing.',
    misconceptions: [
      {
        claim: 'With Spring Data JPA, nothing is written unless `save()` is called.',
        correction:
          'Changes to managed entities are written at flush automatically. `save()` matters for new entities and for detached ones, which it merges.',
      },
      {
        claim: 'Dirty checking happens when the setter is called.',
        correction:
          'Setters only change the Java object. Hibernate detects the change at flush, by comparing with the snapshot taken at load time.',
      },
    ],
    modelAnswer:
      'False. Inside the transaction the order is a managed entity, and Hibernate keeps a snapshot of its loaded state. At commit it flushes, compares each managed entity with its snapshot, finds the changed status and issues an update. Save is not needed for managed entities. The same setter on a detached entity, after the transaction has ended, would not be written.',
    followUps: [
      {
        prompt: 'Add `@Transactional(readOnly = true)` to the method. What happens to the status change, and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'Spring sets the Hibernate session to manual flush mode and loads entities as read-only',
          'No flush happens at commit, so the change is silently dropped',
          'With PostgreSQL the connection is also read-only, but no UPDATE is even sent',
          'There is no error, which is why such bugs survive tests that do not check committed state',
        ],
      },
    ],
    prerequisites: ['Persistence context', 'Declarative transactions'],
    versions: [{ tech: 'Hibernate ORM', range: '5.x to 7.x' }, { tech: 'Jakarta Persistence', range: '3.x' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Persistence Context (modifying managed state)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#pc',
        kind: 'official',
      },
      {
        title: 'Hibernate ORM 6.6 User Guide: Flushing',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#flushing',
        kind: 'official',
      },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-jpa-006',
    tags: ['entity-lifecycle', 'detached', 'managed', 'transient', 'removed'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'What a setter call does in each entity state',
    prompt:
      'Spring Boot 3 with Hibernate 6, open-in-view disabled. In each situation on the left, code calls `customer.setEmail("new@example.com")` on the object described, and the surrounding transaction (if any) later commits normally.\n\nMatch each situation to what happens to that change. One outcome on the right matches nothing.',
    left: [
      { id: 'managed', text: 'The object was returned by `customers.findById(...)` earlier in the same running transaction.' },
      { id: 'detached', text: 'The object was returned by a `@Transactional` service method and the controller calls the setter after that method has returned.' },
      { id: 'transient', text: 'The object was created with `new Customer(...)` and has not been passed to `persist` or `save`.' },
      { id: 'removed', text: '`entityManager.remove(customer)` was called on the object earlier in the same running transaction, and nothing has been flushed yet.' },
    ],
    right: [
      { id: 'flushed', text: 'Written by an `UPDATE` at the next flush, with no further call needed.' },
      { id: 'merge-needed', text: 'Not written unless the object is passed to `merge` (or `save`) in a persistence context.' },
      { id: 'nothing', text: 'Nothing is written: no row exists and no persistence context knows the object.' },
      { id: 'deleted', text: 'Irrelevant: the row is deleted at flush.' },
      { id: 'immediate', text: 'Written immediately by an `UPDATE` executed inside the setter.' },
    ],
    pairs: {
      managed: 'flushed',
      detached: 'merge-needed',
      transient: 'nothing',
      removed: 'deleted',
    },
    explanation:
      'Jakarta Persistence defines four states for an entity instance, and the state decides what a change to a field means:\n\n- **Managed** (persistent): the instance is in a persistence context, which holds a snapshot of its loaded state. Dirty checking at flush turns the change into an `UPDATE`.\n- **Detached**: the instance has an identity and a row, but the persistence context that loaded it is closed (here, at the end of the service transaction). Changes stay in Java memory. `merge` copies the detached state onto a managed instance, which is then flushed; Spring Data\'s `save` calls `merge` for entities that are not new.\n- **New** (transient): no identity in any persistence context and no row. `persist` makes it managed and schedules an `INSERT`.\n- **Removed**: scheduled for deletion. At flush Hibernate executes the `DELETE`; a field change is pointless.\n\nNo state makes a setter write immediately. Entities are plain objects; SQL is produced only at flush.',
    productionImplications:
      'Most "my change was not saved" bugs are detached-entity bugs: an entity kept in a session, a cache or a controller after its transaction ended. A common fix is to load the entity inside the transaction that changes it, by id, and apply the change there, rather than merging a large detached graph, which copies every field including ones the client never meant to change. Keep transactional boundaries in the service layer and pass ids and commands across them, not entities.',
    misconceptions: [
      {
        claim: 'An entity object stays connected to the database for as long as the application holds a reference to it.',
        correction:
          'It is managed only while its persistence context is open. After that it is detached, and changes to it are ignored until it is merged.',
      },
      {
        claim: '`merge` attaches the passed object to the persistence context.',
        correction:
          '`merge` copies its state onto a managed instance and returns that instance. The object passed in stays detached; further changes must go to the returned one.',
      },
    ],
    modelAnswer:
      'It depends on the entity state. A managed entity, loaded in the running transaction, is dirty-checked at flush, so the change becomes an update automatically. A detached entity, returned from a finished transaction, is just a Java object; the change is written only if it is merged into a persistence context, which Spring Data save does for existing entities. A new object that was never persisted has no row, so nothing happens. And a removed entity is deleted at flush, so the change does not matter. No state writes inside the setter itself.',
    followUps: [
      {
        prompt: 'A controller receives a full `Customer` JSON payload, maps it to a new `Customer` object with the existing id, and calls `save`. What SQL runs, and what can go wrong?',
        difficulty: 'intermediate',
        keyPoints: [
          'The entity is not new (it has an id), so `save` calls `merge`, which selects the current row and copies all fields over it',
          'Fields absent from the payload become null and overwrite stored values',
          'Without a version field, concurrent edits are lost silently',
          'Prefer loading the entity by id in the service and applying only the intended changes',
        ],
      },
    ],
    prerequisites: ['Persistence context', 'Transaction boundaries'],
    versions: [{ tech: 'Jakarta Persistence', range: '3.x' }, { tech: 'Hibernate ORM', range: '6.x and 7.x' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Persistence Context (entity states, detaching and merging)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#pc',
        kind: 'official',
      },
      {
        title: 'Jakarta Persistence 3.1 specification (entity instance life cycle)',
        url: 'https://jakarta.ee/specifications/persistence/3.1/jakarta-persistence-spec-3.1.html',
        kind: 'spec',
      },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-jpa-007',
    tags: ['spring-data-jpa', 'is-new', 'merge', 'assigned-id', 'persistable'],
    difficulty: 'intermediate',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'A select before every insert',
    prompt:
      'A service creates shipments with `shipments.save(new Shipment("carrier-a"))`, where `shipments` is a Spring Data `JpaRepository<Shipment, UUID>`. The SQL log shows a `SELECT` before every `INSERT`, doubling the round trips of a bulk import.\n\nWhat causes the `SELECT`?',
    exhibits: [
      {
        id: 'entity',
        kind: 'code',
        language: 'java',
        code: code`
          @Entity
          public class Shipment {
              @Id
              private UUID id = UUID.randomUUID();

              private String carrier;

              protected Shipment() { }

              public Shipment(String carrier) { this.carrier = carrier; }
          }
        `,
      },
      {
        id: 'sql',
        kind: 'code',
        language: 'sql',
        title: 'SQL log for one save',
        code: code`
          select s1_0.id, s1_0.carrier from shipment s1_0 where s1_0.id = ?;
          insert into shipment (carrier, id) values (?, ?);
        `,
      },
    ],
    options: [
      {
        id: 'merge',
        text: 'The preset id makes Spring Data call `merge` instead of `persist`, and `merge` looks the row up first.',
        rationale:
          'Correct. Without a version attribute, Spring Data decides "new" by a null id. A non-null id leads to `entityManager.merge`, which must look for the row; finding none, it inserts.',
      },
      {
        id: 'unique-check',
        text: 'Hibernate checks the primary key for uniqueness before inserting, because a random UUID could collide.',
        rationale:
          'Hibernate never pre-checks keys; uniqueness is enforced by the database\'s primary key constraint on insert. With a sequence-generated id the select would not appear.',
      },
      {
        id: 'dirty-snapshot',
        text: 'Dirty checking needs a database snapshot of every entity, so Hibernate loads one before the insert.',
        rationale:
          'Snapshots of managed entities are taken from the state Hibernate loaded or persisted itself. A `persist` of a new entity needs no read.',
      },
      {
        id: 'l2-miss',
        text: 'The select is a second-level cache miss: Hibernate looks the entity up in the cache and then in the database.',
        rationale:
          'The lookup is caused by `merge` needing the current state. A second-level cache could at most serve that lookup from memory; it is not the reason it happens, and nothing here enables caching.',
      },
    ],
    answer: 'merge',
    explanation:
      '`SimpleJpaRepository.save` has two paths:\n\n- if the entity is **new**, `entityManager.persist(entity)`: schedule an insert, no read;\n- otherwise `entityManager.merge(entity)`: load the current state by id (from the persistence context, or with a `SELECT`), copy the given state onto it, and insert only if nothing was found.\n\nHow does Spring Data decide "new"? By default, if the entity has a version attribute of a wrapper type, a `null` version means new. Otherwise a `null` id means new. Assigning `UUID.randomUUID()` in the field initialiser means the id is never null, so every save takes the merge path and pays a lookup.\n\nFixes:\n\n- implement `Persistable<UUID>` and return `isNew()` from a transient flag that is set to false in `@PostPersist` and `@PostLoad`;\n- add a `@Version Long version` field, whose `null` value marks new entities (and gives optimistic locking as a bonus);\n- or let Hibernate generate the UUID with `@GeneratedValue` (or `@UuidGenerator`), so the id is null until persist.\n\nNote also that `merge` returns a **different** instance; the object passed to `save` stays unmanaged, so callers must use the return value.',
    productionImplications:
      'The extra select doubles latency for inserts and defeats JDBC batching for bulk loads, because each merge interleaves a read. It also changes semantics: if a row with that id unexpectedly exists, `save` silently overwrites it instead of failing with a duplicate key. Teams adopting client-generated ids (UUIDv7, ULIDs) should decide on the `isNew` strategy up front and test with SQL statement counts.',
    misconceptions: [
      {
        claim: '`save` always performs an insert for an object created with `new`.',
        correction:
          'Spring Data decides by the entity\'s id or version, not by how the object was created. A preset id makes it look like an existing entity, and `save` merges.',
      },
      {
        claim: 'The object passed to `save` becomes managed.',
        correction:
          'Only on the `persist` path. On the `merge` path, the returned instance is managed and the argument stays detached.',
      },
    ],
    modelAnswer:
      'Spring Data save persists only entities it considers new, and without a version field it considers an entity new when its id is null. Here the UUID is assigned in the field initialiser, so the id is never null and every save goes through merge. Merge has to look for an existing row first, which is the select, and then inserts because it finds nothing. I would implement Persistable with an isNew flag cleared after persist and load, or add a nullable version field, or let Hibernate generate the UUID so the id is null until persist.',
    followUps: [
      {
        prompt: 'With the merge path still in place, a buggy client sends a shipment whose random id collides with an existing row. What happens, and how would the `Persistable` fix change it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Merge finds the existing row and overwrites it with the new state: silent data corruption',
          'With `Persistable.isNew()` true, `persist` is used and the database rejects the duplicate primary key',
          'Failing loudly on unexpected identity collisions is the safer behaviour for create operations',
          'Create and update should be distinct operations in the API and service layer',
        ],
      },
    ],
    prerequisites: ['Persistence context', 'Spring Data repositories'],
    versions: [
      { tech: 'Spring Data JPA', range: '3.x', note: 'Default isNew detection: version attribute of wrapper type if present, otherwise null id.' },
    ],
    references: [
      {
        title: 'Spring Data JPA reference: Persisting Entities (saving entities, entity state detection)',
        url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html',
        kind: 'official',
      },
      {
        title: 'Spring Data Commons Javadoc: Persistable',
        url: 'https://docs.spring.io/spring-data/commons/docs/current/api/org/springframework/data/domain/Persistable.html',
        kind: 'official',
      },
    ],
    hints: ['How does `SimpleJpaRepository.save` decide between `persist` and `merge`?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-jpa-008',
    tags: ['equals-hashcode', 'entity-identity', 'hash-set', 'generated-id'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Entities in a HashSet before and after they get an id',
    prompt:
      'The program reproduces, without a database, what happens to an entity whose `equals` and `hashCode` use a generated id: the id is `null` while the entity is new and gets a value when the entity is persisted.\n\nWhat does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          import java.util.HashSet;
          import java.util.Objects;
          import java.util.Set;

          public class EntitySetDemo {
              static class OrderLine {
                  Long id;                       // generated; set when the entity is persisted
                  final String sku;

                  OrderLine(String sku) { this.sku = sku; }

                  @Override
                  public boolean equals(Object o) {
                      if (this == o) return true;
                      if (!(o instanceof OrderLine other)) return false;
                      return Objects.equals(id, other.id);
                  }

                  @Override
                  public int hashCode() { return Objects.hashCode(id); }
              }

              public static void main(String[] args) {
                  Set<OrderLine> lines = new HashSet<>();
                  OrderLine a = new OrderLine("A-1");
                  OrderLine b = new OrderLine("B-2");
                  lines.add(a);
                  lines.add(b);
                  System.out.println(lines.size());

                  a.id = 101L;                   // what persisting does to the id field
                  b.id = 102L;
                  System.out.println(lines.contains(a));
                  System.out.println(lines.remove(a));
                  System.out.println(lines.size());
              }
          }
        `,
        expectedOutput: '1\nfalse\nfalse\n1',
      },
    ],
    options: [
      {
        id: 'one-false-false-one',
        text: '`1`, `false`, `false`, `1`',
        rationale:
          'Correct. Two new lines with null ids are equal, so the second `add` is rejected. After the id changes, the stored element sits in the bucket for hash 0 while lookups search the bucket for 101, so it can neither be found nor removed.',
      },
      {
        id: 'two-true-true-one',
        text: '`2`, `true`, `true`, `1`',
        rationale:
          'This is what identity-based equality (`Object.equals`) would print. Here `equals` compares ids, and two null ids compare equal through `Objects.equals`.',
      },
      {
        id: 'two-false-false-two',
        text: '`2`, `false`, `false`, `2`',
        rationale:
          'The lookup failures are right, but both lines are never in the set: `b` equals `a` while both ids are null, and `HashSet.add` keeps only the first.',
      },
      {
        id: 'one-true-true-zero',
        text: '`1`, `true`, `true`, `0`',
        rationale:
          'The size is right, but `HashSet` does not rehash elements when their hash code changes. The element was filed under the old hash code and is searched for under the new one.',
      },
    ],
    answer: 'one-false-false-one',
    explanation:
      'Two separate defects show up.\n\n**New entities are all equal.** Before persisting, every `OrderLine` has `id == null`, and `Objects.equals(null, null)` is true. The set therefore treats `b` as a duplicate of `a` and drops it. In a JPA mapping this happens when lines are added to a `Set` collection of a new parent before persisting: all but one silently disappear.\n\n**The hash code changes while the object is in the set.** A `HashSet` files each element in a bucket chosen from its hash code at insertion time. `a` was filed under `Objects.hashCode(null) == 0`. Assigning the id changes `hashCode()` to 101, so `contains` and `remove` look in a different bucket and fail. The element is now stuck in the set. Hibernate assigns the generated id during `persist` (sequence) or right after the insert (identity), which is exactly this situation.\n\nThe Hibernate documentation discusses the options. Robust choices are:\n\n- base `equals`/`hashCode` on a **natural or business key** that is immutable and set at construction;\n- or assign the identifier **in the constructor** (for example a UUID), so it never changes;\n- or, if only the generated id is available, use `id != null && id.equals(other.id)` in `equals` and a **constant** `hashCode` per class, which is correct though it degrades hash collections to linear scans within that class.',
    productionImplications:
      'These bugs appear as lost child rows, duplicate inserts after re-adding an element, or orphan removal deleting the wrong rows, and they depend on whether the parent was new or loaded, so tests with pre-existing data miss them. Lombok `@Data` or `@EqualsAndHashCode` on entities produces all-field equality, which has the same mutation problem and can also trigger lazy loading or infinite recursion over bidirectional associations. Make entity equality an explicit, reviewed decision.',
    misconceptions: [
      {
        claim: 'Using the database id for `equals` and `hashCode` is always correct for entities.',
        correction:
          'The id is null for new entities and changes on persist. Equality and hash code based on it break hash-based collections that contain new entities.',
      },
      {
        claim: 'A `HashSet` notices when an element\'s hash code changes.',
        correction:
          'Hash collections compute the bucket once, at insertion. Mutating fields used by `hashCode` makes the element unreachable.',
      },
    ],
    modelAnswer:
      'It prints 1, false, false, 1. With the id null, the two new lines are equal, because Objects.equals of two nulls is true, so the set keeps only the first. Then persisting assigns the id, which changes the hash code from zero to 101, but the set filed the element under zero, so contains and remove look in the wrong bucket and fail. For entities I base equality on an immutable business key, or assign a UUID in the constructor, or, with only a generated id, compare ids when non-null and use a constant hash code.',
    followUps: [
      {
        prompt: 'Why is a constant `hashCode` combined with a null-safe id comparison in `equals` considered correct, and what does it cost?',
        difficulty: 'advanced',
        keyPoints: [
          'The hash code never changes, so elements stay reachable across persist',
          'Two new entities are equal only if they are the same instance, because null ids are treated as not equal',
          'All instances of the class share one bucket, so hash lookups degrade to linear scans within a collection',
          'Acceptable for typical entity collections of modest size; large sets of the same entity type suffer',
        ],
      },
    ],
    prerequisites: ['equals and hashCode contract', 'HashSet internals', 'Identifier generation'],
    versions: [{ tech: 'Java', range: '17+', note: 'The snippet uses pattern matching for instanceof.' }, { tech: 'Hibernate ORM', range: '5.x to 7.x' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Implementing equals() and hashCode()',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#mapping-model-pojo-equalshashcode',
        kind: 'official',
      },
      {
        title: 'Java SE 17 API: Object.hashCode (general contract)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Object.html#hashCode()',
        kind: 'official',
      },
    ],
    hints: ['What does `Objects.equals(null, null)` return?', 'When does a `HashSet` compute the bucket for an element?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'spring-jpa-009',
    tags: ['second-level-cache', 'first-level-cache', 'query-cache', 'collection-cache'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What the Hibernate second-level cache does and does not cover',
    prompt:
      'A team enables Hibernate\'s second-level cache with a JCache provider in a Spring Boot 3 application (Hibernate 6), setting `hibernate.cache.use_second_level_cache=true` and a region factory. They do not change `jakarta.persistence.sharedCache.mode` and do not enable the query cache.\n\nWhich statements are correct? Select all that apply.',
    options: [
      {
        id: 'scopes',
        text: 'The first-level cache belongs to one persistence context; the second-level cache is shared by all sessions of the `EntityManagerFactory`.',
        rationale:
          'Correct. The persistence context is per unit of work. The second-level cache lives at the session factory level and is shared across sessions, threads and requests of that application instance.',
      },
      {
        id: 'selective',
        text: 'With the default shared cache mode, no entity is cached until it is marked, for example with `@Cacheable`.',
        rationale:
          'Correct. The default is `ENABLE_SELECTIVE`: entities are not cached unless explicitly marked. Turning on the provider alone caches nothing.',
      },
      {
        id: 'collections',
        text: 'Marking `Customer` cacheable also caches its `@OneToMany` collection of addresses, because collections are part of the entity\'s cache entry.',
        rationale:
          'Collections are cached separately and only if the collection property itself carries `@Cache`. Even then, a collection of entities is stored as the ids of its elements.',
      },
      {
        id: 'queries',
        text: 'Results of JPQL queries over cacheable entities are served from the cache as well, because the cache is consulted for each row a query returns.',
        rationale:
          'The query cache is disabled by default and, once enabled, applies only to queries explicitly marked cacheable. Entity caching serves lookups by id, such as `find`, and association loads.',
      },
      {
        id: 'find-no-sql',
        text: 'In a new transaction, `find` of a cached entity that is not in the persistence context can return it without SQL.',
        rationale:
          'Correct. `find` checks the persistence context first, then the second-level cache, and goes to the database only on a miss.',
      },
      {
        id: 'external',
        text: 'If another application updates a cached row directly in the database, Hibernate detects the change and refreshes the cached entry.',
        rationale:
          'Hibernate knows only about changes made through Hibernate in that application. External updates leave stale entries until they expire or are evicted.',
      },
    ],
    answer: ['scopes', 'selective', 'find-no-sql'],
    explanation:
      'Hibernate has two cache levels with very different scopes.\n\n- The **persistence context** (first-level cache) guarantees that within one `EntityManager` each row is represented by one instance. It is always on and lives as long as the unit of work.\n- The **second-level cache** is optional, shared by every session of the `EntityManagerFactory`, and stores entity state in a disassembled form, not the entity objects.\n\nWhat gets cached is opt-in at several levels:\n\n- **Entities**: with the default `ENABLE_SELECTIVE` mode, only entities marked `@Cacheable` (or Hibernate\'s `@Cache`).\n- **Collections**: only collections annotated with `@Cache`; a collection of entities is cached as element ids, so the elements should be cacheable too or each will be loaded separately.\n- **Query results**: only with the query cache enabled and the individual query marked cacheable.\n\nLookups by id go persistence context first, then second-level cache, then database.\n\nThe cache is kept consistent for writes made **through Hibernate** in that application instance. It knows nothing about writes by other applications, scripts or native updates performed elsewhere. With several instances, a local, per-instance cache provider leaves each instance with its own copy, so either use a clustered or invalidating provider or accept staleness bounded by expiry.',
    productionImplications:
      'The second-level cache fits read-mostly reference data (countries, product categories, configuration) far better than frequently updated business entities. Before enabling it, check who else writes to the tables, how many application instances run, and what staleness is acceptable. Monitor hit ratios with Hibernate statistics; a low hit ratio means you pay for cache maintenance without benefit. Cached collections need explicit eviction or invalidation when children are changed in ways Hibernate cannot see.',
    misconceptions: [
      {
        claim: 'Enabling the second-level cache makes all entity reads faster.',
        correction:
          'By default nothing is cached until entities are marked cacheable, and the cache serves lookups by id, not arbitrary queries.',
      },
      {
        claim: 'The second-level cache stays consistent with the database automatically.',
        correction:
          'It is updated or invalidated for changes made through Hibernate in the same application. Other writers produce stale data until expiry or explicit eviction.',
      },
    ],
    modelAnswer:
      'The first-level cache is the persistence context, one per EntityManager, and the second-level cache is shared by all sessions of the factory. Turning on the provider caches nothing by itself: with the default selective mode, only entities marked cacheable are cached. Collections need their own cache annotation and are stored as element ids, and query results need the query cache plus a per-query hint. A find in a new transaction can be served from the cache without SQL. And the cache only knows about writes made through Hibernate in this application, so other writers leave it stale, which is the main reason I keep it for read-mostly reference data.',
    followUps: [
      {
        prompt: 'The service runs as six instances behind a load balancer, each with a local in-memory second-level cache. What can users observe after an update, and what are your options?',
        difficulty: 'advanced',
        keyPoints: [
          'The instance that performed the update refreshes or invalidates its own entry; the other five keep the old state',
          'Users see old or new data depending on which instance serves them, until entries expire',
          'Options: a clustered or invalidation-capable provider, short expiry for entities that change, or caching only immutable or rarely changed data',
          'Read-write strategies with soft locks protect only within the same cache, not across independent local caches',
        ],
      },
    ],
    prerequisites: ['Persistence context', 'Caching consistency trade-offs'],
    versions: [
      { tech: 'Hibernate ORM', range: '6.x and 7.x', note: 'Default shared cache mode is ENABLE_SELECTIVE; the query cache is disabled by default.' },
    ],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Caching (second-level cache mappings, collection cache, query cache)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#caching',
        kind: 'official',
      },
      {
        title: 'Hibernate ORM 6.6 User Guide: Collection cache',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#caching-collection',
        kind: 'official',
      },
    ],
    estimatedSeconds: 140,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'e3e5ff34c3028132', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Hibernate ORM 6.6 Introduction, sections 7.6 to 7.11 (second-level cache) and the Jakarta Persistence SharedCacheMode Javadoc.' },
  },
  {
    id: 'spring-jpa-010',
    tags: ['flush-order', 'action-queue', 'unique-constraint', 'remove-and-insert'],
    difficulty: 'advanced',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Replacing a default address fails with a duplicate key',
    prompt:
      'A customer may have exactly one default address, enforced by a unique index. The method below replaces the current default address with a new one. It fails at commit with the error shown, although the old address is removed before the new one is persisted (Hibernate 6, PostgreSQL).\n\nWhat explains the failure?',
    exhibits: [
      {
        id: 'ddl',
        kind: 'code',
        language: 'sql',
        title: 'Index',
        code: code`
          create unique index one_default_address
              on address (customer_id) where is_default;
        `,
      },
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        title: 'Service method',
        code: code`
          @Transactional
          public void replaceDefaultAddress(long customerId, AddressForm form) {
              Address current = addresses.findDefaultByCustomerId(customerId);   // managed entity
              entityManager.remove(current);
              entityManager.persist(Address.newDefault(customerId, form));
          }
        `,
      },
      {
        id: 'log',
        kind: 'code',
        language: 'plaintext',
        title: 'SQL log and error',
        code: code`
          select a1_0.id, a1_0.customer_id, a1_0.is_default, ... from address a1_0 where a1_0.customer_id=? and a1_0.is_default
          select nextval('address_seq')
          insert into address (customer_id, is_default, ..., id) values (?, ?, ..., ?)
          ERROR: duplicate key value violates unique constraint "one_default_address"
        `,
      },
    ],
    options: [
      {
        id: 'insert-first',
        text: 'Hibernate executes queued inserts before queued deletes at flush, regardless of call order.',
        rationale:
          'Correct. The action queue runs inserts before updates and deletes. The `INSERT` of the new default reaches the database while the old default row still exists, and the unique index rejects it. The log shows the insert and no delete.',
      },
      {
        id: 'commit-check',
        text: 'PostgreSQL checks unique indexes only at commit, when both the old and the new row are briefly present.',
        rationale:
          'A non-deferrable unique index is checked when each row is inserted, not at commit. The error comes from the `INSERT` statement itself, and no `DELETE` was ever sent.',
      },
      {
        id: 'not-managed',
        text: '`remove` is ignored because an entity returned by a query is not managed, so the old row is never deleted.',
        rationale:
          'Entities returned by queries inside a transaction are managed. `remove` on them schedules a delete; it simply has not run yet when the insert fails.',
      },
      {
        id: 'cascade',
        text: '`persist` cascades to the removed entity through the customer association and re-schedules it as managed.',
        rationale:
          'Nothing in the method touches an association, and a persist cascade to a removed entity would not produce a duplicate default; the conflicting row is the old one that has not been deleted yet.',
      },
    ],
    answer: 'insert-first',
    explanation:
      'Calling `remove` and `persist` does not execute SQL; it queues actions. At flush, Hibernate\'s `ActionQueue` executes them **grouped by type in a fixed order**, documented in the user guide:\n\n1. orphan removals\n2. entity inserts\n3. entity updates\n4. collection operations (removals, updates, recreations)\n5. entity deletes\n\nThe order exists so that, for example, rows referenced by foreign keys exist before rows pointing at them are inserted, and so that statements of one type can be batched together. Its side effect is that "delete A, insert B with the same unique key" becomes "insert B, delete A", which a unique constraint rejects.\n\nFixes, in order of preference:\n\n- **Update instead of delete plus insert**: modify the existing default address, or flip the old row\'s `is_default` to false and insert the new one; if you flip, the update still runs after the insert, so you need one of the next options as well.\n- **Flush explicitly** after the remove (`entityManager.flush()`), which forces the `DELETE` before the `INSERT` is queued.\n- Make the constraint **deferrable** (`DEFERRABLE INITIALLY DEFERRED`, which PostgreSQL supports for unique constraints but not for partial unique indexes), so it is checked at commit.',
    productionImplications:
      'The same mechanism breaks "replace all children" code: clearing a collection and adding new children with the same natural keys inserts the new rows before deleting the old ones. Expect it wherever a unique business key is re-used within one transaction. An explicit `flush()` is a legitimate tool here, but comment why it is there, because it looks redundant to the next reader. Tests against an in-memory database without the same unique index will not catch this.',
    misconceptions: [
      {
        claim: 'Hibernate executes SQL statements in the order the entity operations were called.',
        correction:
          'Operations are queued and executed at flush grouped by type: inserts, then updates, then collection changes, then deletes.',
      },
      {
        claim: 'A `remove` immediately deletes the row.',
        correction:
          '`remove` marks the entity as removed. The `DELETE` is issued at flush, which with the default flush mode usually means at commit or before an overlapping query.',
      },
    ],
    modelAnswer:
      'Remove and persist only queue actions, and at flush Hibernate runs them grouped by type in a fixed order: inserts before updates and deletes. So the new default address is inserted while the old default row is still there, and the unique index rejects it; the log shows the insert and no delete at all. I would update the existing address instead of deleting and inserting, or, if I need the delete, call flush right after the remove so the delete is sent first, with a comment saying why.',
    followUps: [
      {
        prompt: 'An order\'s lines are replaced with `order.getLines().clear()` followed by adding new lines that reuse the same `(order_id, line_no)` unique key, with `orphanRemoval = true`. Does the same problem occur?',
        difficulty: 'advanced',
        keyPoints: [
          'Orphan removal actions are executed first in the documented order, so the old lines are deleted before the new ones are inserted',
          'Whether this works in practice depends on how Hibernate classifies the removal; test it against the real constraint',
          'If the children are instead removed with `remove` calls, the deletes run after the inserts and the constraint fails',
          'Updating existing lines in place avoids depending on flush order at all',
        ],
      },
    ],
    prerequisites: ['Persistence context and flushing', 'Unique constraints'],
    versions: [{ tech: 'Hibernate ORM', range: '5.x to 7.x', note: 'ActionQueue execution order as documented in the user guide.' }, { tech: 'PostgreSQL', range: '16 to 18' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Flush operation order',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#flushing-order',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 17 documentation: CREATE TABLE (DEFERRABLE constraints)',
        url: 'https://www.postgresql.org/docs/17/sql-createtable.html',
        kind: 'official',
      },
    ],
    hints: ['Is there a `DELETE` anywhere in the log?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-jpa-011',
    tags: ['optimistic-locking', 'version', 'retry', 'transaction-boundary'],
    difficulty: 'advanced',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Retrying a wallet debit after a concurrent update',
    prompt:
      'Concurrent debits of the same wallet must never lose an update. A conflict should be retried up to three times, each time against fresh data. `WalletTx` is a separate Spring bean whose `debit` method is `@Transactional`; it loads the wallet by id and subtracts the amount (Spring Boot 3, Spring Data JPA, Hibernate 6).\n\nComplete the code.',
    template: {
      language: 'java',
      code: code`
        @Entity
        public class Wallet {
            @Id
            private Long id;

            {{version}}
            private Long version;

            private BigDecimal balance;
        }

        @Service
        public class WalletCommands {
            private final WalletTx tx;

            public WalletCommands(WalletTx tx) { this.tx = tx; }

            {{boundary}}
            public void debitWithRetry(long walletId, BigDecimal amount) {
                for (int attempt = 1; ; attempt++) {
                    try {
                        tx.debit(walletId, amount);
                        return;
                    } catch ({{exception}} e) {
                        if (attempt == 3) throw e;
                    }
                }
            }
        }
      `,
    },
    blanks: [
      {
        id: 'version',
        options: [
          {
            id: 'version-annotation',
            text: '`@Version`',
            rationale:
              'Correct. Hibernate adds `AND version = ?` to each update and increments the value. If another transaction changed the row first, the update affects zero rows and Hibernate raises an optimistic lock failure.',
          },
          {
            id: 'generated',
            text: '`@GeneratedValue`',
            rationale: 'That annotation is for identifiers. On a plain field it does nothing useful, and no conflict would ever be detected.',
          },
          {
            id: 'column',
            text: '`@Column(name = "version", nullable = false)`',
            rationale: 'A column named "version" is just data. Without `@Version` Hibernate neither checks nor increments it.',
          },
        ],
        answer: 'version-annotation',
      },
      {
        id: 'boundary',
        options: [
          {
            id: 'none',
            text: '`// no transaction here`',
            rationale:
              'Correct. Each call to `tx.debit` crosses the `WalletTx` proxy and runs in its own transaction, which commits (and fails) before the call returns. The retry then starts a new transaction that reloads the wallet.',
          },
          {
            id: 'required',
            text: '`@Transactional`',
            rationale:
              'Then `debit` joins this outer transaction. The conflict is detected only when the outer transaction flushes at commit, after the loop has returned, so nothing is retried; and a failed attempt would leave the shared transaction marked rollback-only anyway.',
          },
          {
            id: 'requires-new',
            text: '`@Transactional(propagation = Propagation.REQUIRES_NEW)`',
            rationale:
              'This still makes `debitWithRetry` itself one transaction that `debit` joins, so the effect is the same as plain `@Transactional`: detection after the loop, no retry.',
          },
        ],
        answer: 'none',
      },
      {
        id: 'exception',
        options: [
          {
            id: 'olfe',
            text: '`OptimisticLockingFailureException`',
            rationale:
              'Correct. Spring\'s JPA transaction manager translates the persistence provider\'s optimistic lock failure into this `DataAccessException` subtype (concretely a subclass such as `ObjectOptimisticLockingFailureException`).',
          },
          {
            id: 'jpa-ole',
            text: '`jakarta.persistence.OptimisticLockException`',
            rationale:
              'This is what Hibernate raises internally, but the commit happens inside Spring\'s transaction infrastructure, which translates it. The caller of the proxy sees Spring\'s exception, so this catch block would never run.',
          },
          {
            id: 'integrity',
            text: '`DataIntegrityViolationException`',
            rationale: 'That signals a constraint violation such as a duplicate key or a null in a non-null column, not a concurrent modification.',
          },
        ],
        answer: 'olfe',
      },
    ],
    explanation:
      'Optimistic locking detects a conflict; it does not resolve it. Resolving means **repeating the whole unit of work** with fresh data, and that dictates where the pieces go.\n\n- **`@Version`** makes every update conditional: `UPDATE wallet SET balance = ?, version = ? WHERE id = ? AND version = ?`. If a concurrent transaction committed first, zero rows match and Hibernate throws.\n- **The retry loop must be outside the transaction.** The conflict surfaces at flush, normally at commit, which happens when `tx.debit` returns through its proxy. If `debitWithRetry` had its own transaction, `debit` would join it, and the flush and the exception would happen after the loop, where nothing catches them. Each attempt must also start with a new persistence context, otherwise it would reuse the stale `Wallet` instance.\n- **Catch Spring\'s exception.** Spring translates persistence exceptions at the transaction-manager boundary into its `DataAccessException` hierarchy. Optimistic lock failures arrive as `OptimisticLockingFailureException` subclasses.\n\nKeep the number of attempts small and consider a short randomized backoff, so that contending callers do not collide again immediately.',
    productionImplications:
      'Retrying is safe only if the unit of work has no side effects outside the database, or they are idempotent. Count optimistic lock failures and retries as metrics; a high rate on the same rows means optimistic locking is the wrong tool for that hot spot, and a pessimistic lock or a single conditional `UPDATE` would waste less work. Declarative alternatives (for example a retry annotation) must be ordered so that the retry advice wraps the transactional advice, which is the same rule as here.',
    misconceptions: [
      {
        claim: 'A retry loop inside the transactional method can recover from an optimistic lock failure.',
        correction:
          'The failure usually surfaces at commit, after the method body has finished, and the failed transaction cannot be reused. The retry must start a new transaction from outside.',
      },
      {
        claim: 'Callers of Spring-managed repositories and services receive JPA exceptions unchanged.',
        correction:
          'Spring translates them into its `DataAccessException` hierarchy, so code should catch Spring\'s types such as `OptimisticLockingFailureException`.',
      },
    ],
    modelAnswer:
      'The version field needs the Version annotation, so every update checks and bumps it. The coordinator must not be transactional: each call to debit has to cross the WalletTx proxy and commit on its own, because the conflict is detected at flush, which is at commit. If the coordinator had a transaction, debit would join it and the exception would surface after the loop. And I catch Spring\'s OptimisticLockingFailureException, because the transaction manager translates Hibernate\'s exception. Each retry then runs a new transaction that reloads the wallet.',
    followUps: [
      {
        prompt: 'Under heavy contention on a few popular wallets, most attempts fail even with three retries. What do you change?',
        difficulty: 'expert',
        keyPoints: [
          'Optimistic locking wastes work when conflicts are the common case',
          'A pessimistic lock (`SELECT ... FOR UPDATE`) serializes debits on the same wallet without retries, with a lock timeout',
          'A single conditional `UPDATE ... SET balance = balance - ? WHERE id = ? AND balance >= ?` avoids the read-modify-write entirely',
          'Or redesign the hot spot: append-only ledger entries with periodic balance aggregation',
        ],
        modelAnswer:
          'At that point conflicts are the normal case, and optimistic locking turns them into wasted work and latency. For a balance I would first try a single conditional update that subtracts only if the balance suffices and check the row count, which removes the race. If the logic is too complex for that, a pessimistic lock serializes debits on the same wallet, with a lock timeout. For really hot accounts I would reconsider the model: append debit entries to a ledger and derive the balance, so writers stop competing for one row.',
      },
    ],
    prerequisites: ['Optimistic locking', 'Declarative transactions', 'Spring exception translation'],
    versions: [{ tech: 'Spring Framework', range: '6.x and 7.x' }, { tech: 'Hibernate ORM', range: '6.x and 7.x' }],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Locking (optimistic locking with @Version)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#locking',
        kind: 'official',
      },
      {
        title: 'Spring Framework Javadoc: OptimisticLockingFailureException',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/dao/OptimisticLockingFailureException.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Consistent Exception Hierarchy (DAO support)',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/dao.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'spring-jpa-012',
    tags: ['batch-processing', 'persistence-context', 'memory', 'stateless-session', 'chunking'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'A nightly JPA job that slows down as it runs',
    prompt:
      'A nightly job recalculates fees for 2 million `Account` rows. It is one `@Transactional` method: a repository query streams all accounts, the code computes a fee for each, sets it on the entity, checks with a repository query on the log table whether a log row for the same account and period already exists, and calls `feeLog.save(...)` to write one log row per account. On production data the first 100,000 accounts take four minutes, the next 100,000 take eleven, and the job is killed with `OutOfMemoryError` after about 600,000. Stack (Spring Boot 3, Hibernate 6, PostgreSQL).\n\nExplain what is going on and how you would redesign the job.',
    rubric: [
      { id: 'pc-growth', text: 'Identifies that every loaded and saved entity stays in the persistence context until the transaction ends, so memory grows linearly with rows processed', weight: 3, level: 'must' },
      { id: 'dirty-check-cost', text: 'Explains the slowdown: each flush (including automatic flushes before queries) dirty-checks every managed entity, so work per flush grows with the context and total work becomes roughly quadratic', weight: 3, level: 'must' },
      { id: 'chunking', text: 'Proposes processing in chunks with a transaction per chunk (or flush and clear every N rows), and JDBC batching with sequence ids', weight: 3, level: 'must' },
      { id: 'restartability', text: 'Addresses failure and restart: one 2-million-row transaction loses everything on failure; chunks need a checkpoint or idempotent processing so a rerun can continue', weight: 2, level: 'senior' },
      { id: 'reading', text: 'Reads efficiently: keyset pagination by id per chunk, or a server-side cursor with a fetch size (which the PostgreSQL driver honours only with autocommit off)', weight: 2, level: 'senior' },
      { id: 'alternatives', text: 'Considers bypassing the persistence context: StatelessSession, JDBC batch updates, or a set-based SQL `UPDATE` when the fee is computable in SQL', weight: 2, level: 'senior' },
      { id: 'operational', text: 'Considers the database side: long transactions hold back vacuum and locks; chunk size, concurrency with daytime traffic, and progress metrics', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Proposes only increasing the heap',
      'Suggests one transaction per row without discussing commit overhead',
      'Is unaware that managed entities accumulate in the persistence context',
      'Ignores what happens when the job fails half-way',
    ],
    explanation:
      '**Memory.** A persistence context keeps every entity it has loaded or persisted, plus its last known database state for dirty checking, until it is cleared or closed. With one transaction for the whole job, 2 million accounts and 2 million log entries accumulate. Streaming the query result does not help: Hibernate\'s own guidance for scrolling over rows you update is to `flush()` and `clear()` regularly, because the loaded entities stay in the first-level cache.\n\n**Slowdown.** A flush compares every managed entity with its last known state to find changes, which Hibernate\'s documentation notes can be slow for a context with many entities. Hibernate flushes not only at commit but also automatically before a query whose tables overlap with pending changes; a query on an unrelated table does not trigger one. Here the per-account existence query on the log table overlaps with the pending log inserts, so it triggers a flush every time. Each flush costs time proportional to the context size, so total work grows roughly with the square of the rows processed, which is consistent with 4 then 11 minutes per 100,000. Garbage collection pressure from the growing heap adds to it. Without such a per-row query, the flushes would happen only at commit and the growth would come mostly from memory pressure.\n\n**Redesign.**\n\n- **Chunk the work**: for example 1,000 accounts per transaction, read with keyset pagination (`where id > :lastId order by id limit 1000`), driven by a non-transactional loop calling a transactional chunk method. The persistence context starts empty for each chunk.\n- Alternatively, within a transaction, `flush()` and `clear()` every N entities, with `hibernate.jdbc.batch_size` set to N and sequence-generated ids so inserts can be batched.\n- **Restartability**: record the last processed id, or make processing idempotent (for example a "fee calculated for period" marker), so a failure costs one chunk and the rerun continues.\n- **Lighter tools**: a `StatelessSession` has no persistence context and no dirty checking; JDBC batch updates or `COPY` are faster still; and if the fee can be expressed in SQL, a set-based `UPDATE` per range of ids does the job in a fraction of the time.\n- **If streaming one result set**: a server-side cursor in PostgreSQL requires autocommit off and a fetch size; otherwise the driver loads the whole result into memory.\n\n**Database side.** A multi-hour transaction holds row locks on everything it has updated and keeps vacuum from removing row versions that its snapshot could still need. Chunks keep both short-lived.',
    productionImplications:
      'Jobs that work in test and fail in production because of data volume are a classic; test batch jobs at production scale or extrapolate from timing at two sizes, since quadratic behaviour shows clearly. Expose progress (rows processed, current chunk, rate) as metrics, so a slowdown is visible long before the job is killed. Schedule chunk size and parallelism with daytime traffic in mind, because a fast job can still saturate the database or the connection pool.',
    misconceptions: [
      {
        claim: 'Streaming query results keeps memory constant in a JPA batch job.',
        correction:
          'Each streamed entity is still added to the persistence context. Memory stays bounded only if the context is cleared regularly or not used at all.',
      },
      {
        claim: 'One big transaction is the safest way to run a batch job.',
        correction:
          'It maximises lost work on failure, holds locks and blocks vacuum for hours, and makes the ORM slower as it goes. Chunked transactions with restart logic are safer.',
      },
    ],
    modelAnswer:
      'Everything the job loads or saves stays in one persistence context for the whole transaction, together with its last known state for dirty checking, so memory grows with every account until it runs out. It also slows down because each flush, including the automatic ones before queries, dirty-checks every managed entity, so the cost per flush grows with the context and total work grows roughly quadratically, which fits four minutes then eleven. In this job the automatic flushes come from the per-account existence query on the log table.\n\nI would split it into chunks, say a thousand accounts per transaction, read with keyset pagination by id and driven by a loop outside any transaction, so each chunk starts with an empty context. With sequence ids and a JDBC batch size the log inserts go out in batches. I would make it restartable by recording the last processed id or by making the fee calculation idempotent per period.\n\nIf the fee can be computed in SQL, a set-based update per id range is far faster than any entity-based approach, and a stateless session or plain JDBC batching sit in between. Finally, short transactions also matter for the database: a multi-hour transaction holds locks and keeps vacuum from cleaning up row versions it could still see.',
    followUps: [
      {
        prompt: 'You switch to chunks of 1,000 with keyset pagination. The job now fails at chunk 1,212 because one account has corrupt data. What should happen, and how do you design for it?',
        difficulty: 'expert',
        keyPoints: [
          'Committed chunks stay committed; the failing chunk rolls back',
          'Decide between stopping, skipping the bad record, or isolating it by retrying the chunk record by record',
          'Record skipped ids with the reason for later reprocessing and alert on the skip count',
          'The rerun must continue from the checkpoint without double-processing, which needs idempotency or a persisted cursor',
        ],
        modelAnswer:
          'The 1,211 committed chunks stay committed and only the failing chunk rolls back, which is the point of chunking. Then it is a policy decision: for fees I would not want one bad account to block two million, so I would retry the failed chunk one record at a time to isolate the bad account, skip it, store its id with the error, and alert if the skip count exceeds a threshold. The checkpoint, the last committed id, lets a rerun continue, and because fee calculation is marked per account and period, a record processed twice is detected rather than charged twice.',
      },
      {
        prompt: 'Product now wants the job to run every hour instead of nightly, while the online service is busy. What changes in your design?',
        difficulty: 'expert',
        keyPoints: [
          'Process only changed accounts (incremental, driven by a change marker or an outbox or CDC stream) instead of a full scan',
          'Throttle the job: limited concurrency, its own small connection pool, pauses between chunks',
          'Lock behaviour matters: short transactions, consistent ordering, `SKIP LOCKED` if online writes contend',
          'Overlapping runs must be prevented with a distributed lock or a scheduler guarantee',
        ],
        modelAnswer:
          'A full scan every hour is wasteful, so I would make it incremental: only accounts whose inputs changed since the last run, found through a change timestamp, an outbox or a change-data-capture stream. Because it now competes with online traffic, I would give it its own small connection pool, cap concurrency and keep chunks short so locks are held briefly, using skip locked if online requests update the same rows. And I need a guarantee that two runs never overlap, either from the scheduler or with a database-backed lock, plus metrics on lag so we see if a run takes longer than the interval.',
      },
    ],
    prerequisites: ['Persistence context and flushing', 'JDBC batching', 'Transaction boundaries'],
    versions: [
      { tech: 'Hibernate ORM', range: '6.x and 7.x' },
      { tech: 'PostgreSQL', range: '16 to 18', note: 'The JDBC driver uses a server-side cursor with a fetch size only when autocommit is off.' },
    ],
    references: [
      {
        title: 'Hibernate ORM 6.6 User Guide: Batching (session batching, StatelessSession)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#batch',
        kind: 'official',
        locator: 'Chapter 13, Batching: JDBC batching, Session batching, Session scroll, StatelessSession',
      },
      {
        title: 'Hibernate ORM 6.6 User Guide: Flushing and Persistence Context',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#flushing',
        kind: 'official',
        locator: 'Chapter 7, Flushing (AUTO flush on JPQL/HQL query); Chapter 6, Persistence Context',
      },
      {
        title: 'PostgreSQL JDBC driver documentation: Getting results based on a cursor',
        url: 'https://jdbc.postgresql.org/documentation/query/',
        kind: 'official',
        locator: 'Getting results based on a cursor',
      },
      {
        title: 'High-Performance Java Persistence (Vlad Mihalcea)',
        kind: 'book',
        locator: 'Chapters on batching and on the persistence context (flushing and dirty checking)',
      },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['explanation', 'rubric', 'references', 'claims', 'versions'],
      limitations: 'Checked against the Hibernate 6.6 guides and the PostgreSQL JDBC documentation. The quadratic slowdown is derived from the documented flush behaviour, not measured. Chunk sizes and restart design are judgement. Nothing was run.',
      fingerprint: '4f4f8a44a8470643',
    },
  },
  {
    id: 'spring-jpa-013',
    tags: ['merge', 'detached', 'persistence-context', 'entity-identity'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Editing an object after passing it to merge',
    prompt:
      'Plain Jakarta Persistence with Hibernate 7.4 and H2. The `Customer` with id 1 is stored with the name `Ana`. `Customer` has no `@Version` attribute, and no second-level cache is configured.\n\nAfter the code runs, what is the customer\'s name in the database, and which statements does the second `EntityManager` send?',
    exhibits: [
      {
        id: 'code',
        kind: 'code',
        language: 'java',
        code: code`
          EntityManager first = emf.createEntityManager();
          Customer detached = first.find(Customer.class, 1L);
          first.close();
          detached.setName("Ana Detached");

          EntityManager em = emf.createEntityManager();
          em.getTransaction().begin();
          Customer managed = em.merge(detached);
          detached.setName("Edited after merge");
          em.getTransaction().commit();
          em.close();
        `,
      },
    ],
    options: [
      {
        id: 'copy',
        text: '`Ana Detached`; a `SELECT` of customer 1 at `merge`, then one `UPDATE` at commit.',
        rationale:
          'Correct. `merge` loads the managed instance (a `SELECT`, since this context is empty), copies the detached state onto it and returns it. At commit, dirty checking finds the copied name and sends one `UPDATE`. The later setter changed only the detached object.',
      },
      {
        id: 'attached',
        text: '`Edited after merge`; a `SELECT` at `merge`, then one `UPDATE` at commit.',
        rationale:
          'This assumes `merge` attaches the object it receives. It does not: `managed == detached` is false, and `em.contains(detached)` stays false, so the last setter is never seen by the persistence context.',
      },
      {
        id: 'blind-update',
        text: '`Ana Detached`; one `UPDATE` at `merge`, with no `SELECT`.',
        rationale:
          'The name is right, but `merge` needs the current managed state to copy onto, so it loads the row first. The `UPDATE` is sent at the flush during commit, not inside `merge`.',
      },
      {
        id: 'ignored',
        text: '`Ana`; a `SELECT` at `merge` and no `UPDATE`, because changes made while detached are lost.',
        rationale:
          'Changes made while detached are exactly what `merge` carries over. Without `@Version` there is also no stale-state check; the detached state simply wins.',
      },
    ],
    answer: 'copy',
    explanation:
      'A persistence context keeps at most one managed instance per identity, and `merge` never makes its argument that instance. It finds or loads the managed instance with the same id, copies the state of the argument onto it, and returns the managed one. For a new argument it creates a new managed instance instead, and the argument still does not get an id.\n\nRecorded on Hibernate 7.4.15 with H2 (docs/verification/part7d/hibernate-persistence-context):\n\n- `merge(detached)` sent `select c1_0.id,c1_0.name from Customer c1_0 where c1_0.id=?`;\n- it returned another object: `contains(detached)` was false and `contains(returned)` was true;\n- the commit sent `update Customer set name=? where id=?`;\n- a fresh `EntityManager` then read `Ana Detached`.\n\nThe rule to keep: after `merge`, continue with the returned instance and drop the argument. Spring Data\'s `save` follows the same rule when it merges, which is why its return value matters.',
    productionImplications:
      'Code that keeps using the argument after `merge` loses every later change, silently. Merging a whole detached graph also copies every field, including ones the client never meant to send, and without `@Version` it overwrites concurrent changes. In services, prefer loading the entity by id inside the transaction and applying a command to it.',
    misconceptions: [
      {
        claim: '`merge` reattaches the detached object to the persistence context.',
        correction: 'It copies the object\'s state onto a managed instance and returns that instance. The argument stays detached.',
      },
      {
        claim: '`merge` sends an UPDATE immediately.',
        correction: 'It may send a SELECT to load the current state. The UPDATE comes from dirty checking at the next flush.',
      },
    ],
    modelAnswer:
      'The database ends up with Ana Detached. Merge looks up customer 1 in the new persistence context, which is empty, so it selects the row, copies the detached state onto that managed instance and returns it. The returned object is a different instance from the one I passed in, which stays detached, so the setter after merge changes nothing that Hibernate tracks. At commit, dirty checking sees the copied name and sends one update.',
    followUps: [
      {
        prompt: 'The same code passes a `new Customer("Bob")` with a null id to `merge`. What happens to the argument and to the database?',
        difficulty: 'intermediate',
        keyPoints: [
          'merge creates a new managed instance, copies the state into it and returns it',
          'The insert happens at flush; the returned instance gets the generated id',
          'The argument stays new: its id is still null, so code holding it would insert again on a later merge',
        ],
      },
    ],
    prerequisites: ['Entity states', 'Dirty checking'],
    versions: [{ tech: 'Hibernate ORM', range: '6.x to 7.x', note: 'Recorded on 7.4.15 with H2 2.5.252; the merge contract is defined by Jakarta Persistence.' }],
    references: [
      {
        title: 'Jakarta Persistence 3.2 specification, section 3.3.7.1 (merging detached entity state)',
        url: 'https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2',
        kind: 'spec',
      },
      {
        title: 'An Introduction to Hibernate 7, section 5.4 (operations on the persistence context)',
        url: 'https://docs.hibernate.org/orm/7.0/introduction/html_single/',
        kind: 'official',
      },
    ],
    hints: ['Which object does `em.contains(...)` report as managed after the `merge` call?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the Hibernate 7 user guide, the Spring Framework 7 transaction docs and PostgreSQL 17 docs; both Maven experiments (Hibernate 7.4, Spring Boot 4.2, H2) were re-run and matched the records. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '262563ccdde8b15b',
    },
  },
  {
    id: 'spring-jpa-014',
    tags: ['cascade', 'orphan-removal', 'lazy-loading', 'transient-reference'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What cascades with an order and what does not',
    prompt:
      'Hibernate 7.4 with the mapping shown (Jakarta Persistence, H2). Each statement describes one separate unit of work that ends with a commit unless it says otherwise.\n\nWhich statements are correct? Select all that apply.',
    exhibits: [
      {
        id: 'mapping',
        kind: 'code',
        language: 'java',
        code: code`
          @Entity
          public class PurchaseOrder {
              @Id @GeneratedValue Long id;

              @ManyToOne(fetch = FetchType.LAZY, optional = false)   // no cascade
              Customer customer;

              @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
              List<OrderLine> lines = new ArrayList<>();

              void addLine(String sku, int quantity) {
                  lines.add(new OrderLine(this, sku, quantity));   // sets OrderLine.order
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'persist-cascades',
        text: 'A new order with three lines added through `addLine`, passed once to `persist`, produces one `INSERT` into the order table and three into the line table.',
        rationale: 'Correct. `CascadeType.ALL` includes `PERSIST`, so persisting the order persists each line. The recorded run sent four inserts at commit.',
      },
      {
        id: 'orphan-delete',
        text: 'Loading an order and removing one line from `lines` deletes that line\'s row at flush.',
        rationale: 'Correct. `orphanRemoval = true` treats a line removed from the collection as an orphan and deletes it. The recorded run sent one `delete from OrderLine where id=?`.',
      },
      {
        id: 'cascade-all-enough',
        text: 'Without `orphanRemoval`, `CascadeType.ALL` alone would also delete a line removed from the collection.',
        rationale: 'Cascade `REMOVE` applies when the order itself is removed. Taking a line out of an inverse (`mappedBy`) collection changes no column, so without orphan removal nothing is deleted.',
      },
      {
        id: 'new-customer',
        text: 'A new order whose `customer` is a new `Customer` that was never persisted is saved together with that customer, because the order cascades to its lines.',
        rationale: 'Cascade is per association, and `customer` has none. The recorded run failed with `TransientPropertyValueException` (wrapped in `IllegalStateException`), thrown by `persist` itself on Hibernate 7.4.',
      },
      {
        id: 'reference',
        text: 'Using `em.getReference(Customer.class, id)` as the customer of a new order sends no `SELECT` for the customer.',
        rationale: 'Correct. `getReference` returns an uninitialised proxy; only its id is needed for the foreign key. The recorded run showed no customer `SELECT`.',
      },
      {
        id: 'lazy-after-close',
        text: 'Calling `lines.size()` on an order whose `EntityManager` has been closed loads the lines on a new connection.',
        rationale: 'A lazy collection can load only through its open persistence context. The recorded run threw `LazyInitializationException: ... (no session)`.',
      },
    ],
    answer: ['persist-cascades', 'orphan-delete', 'reference'],
    explanation:
      'Cascading is configured per association and per operation. Here the lines are part of the order: `CascadeType.ALL` makes `persist`, `merge` and `remove` of the order apply to them, and `orphanRemoval` deletes a line that leaves the collection. The customer has its own life cycle, so nothing cascades to it, and a new customer must be persisted first (or referenced by id with `getReference`).\n\nRecorded on Hibernate 7.4.15 with H2 (docs/verification/part7d/hibernate-persistence-context):\n\n- `persist(order with 3 lines)`: one insert into `purchase_order`, three into `OrderLine`;\n- `lines.remove(0)`, then commit: `delete from OrderLine where id=?`;\n- `getReference(Customer)`: no SQL, proxy not initialised;\n- order with an unsaved customer: `IllegalStateException` caused by `TransientPropertyValueException ... [PurchaseOrder.customer -> Customer]`, thrown by `persist`, and the transaction was marked rollback-only;\n- `lines.size()` after `close()`: `LazyInitializationException: Cannot lazily initialize collection of role ... (no session)`.\n\nThe specification only requires an `IllegalStateException` by the time of the flush; failing inside `persist` is Hibernate\'s choice here, for a non-optional association.',
    productionImplications:
      'Put `CascadeType.ALL` and orphan removal only on associations whose children cannot exist without the parent (order lines, not customers or products). Cascading `REMOVE` towards a shared entity deletes data other aggregates still use. Lazy-loading errors after the transaction usually mean the use case needs a fetch plan (a join fetch, an entity graph or a DTO projection), not open-in-view or `EAGER`.',
    misconceptions: [
      {
        claim: 'Cascade ALL deletes children that are removed from the collection.',
        correction: 'That is orphan removal, a separate setting. Cascade REMOVE applies when the parent is removed.',
      },
      {
        claim: 'A lazy association loads whenever it is accessed.',
        correction: 'Only while the persistence context that loaded the owner is open; afterwards Hibernate throws LazyInitializationException.',
      },
    ],
    modelAnswer:
      'Persisting the order cascades to its three lines, so I get four inserts, and removing a line from the collection deletes it because orphan removal is on. A reference from getReference is a proxy, so it needs no select. Two statements are wrong: cascade is per association, and the customer has none, so a new unsaved customer makes persist fail with a transient-reference error; and a lazy collection cannot load after its EntityManager is closed, it throws LazyInitializationException. Cascade ALL alone would not delete orphans either; that is what orphanRemoval adds.',
    followUps: [
      {
        prompt: 'A detached order arrives from a client with two of its three lines and is passed to `merge`. With this mapping, what happens to the missing line, and why might that be dangerous?',
        difficulty: 'advanced',
        keyPoints: [
          'merge cascades to lines (CascadeType.ALL includes MERGE), so the managed collection is replaced by the merged state',
          'The line missing from the detached collection becomes an orphan and is deleted at flush',
          'A client that sent a partial list deletes data it never meant to touch; apply explicit commands instead of merging graphs from clients',
        ],
      },
    ],
    prerequisites: ['Entity states', 'Lazy loading'],
    versions: [{ tech: 'Hibernate ORM', range: '7.4', note: 'Observed on 7.4.15: the transient non-optional reference fails inside persist().' }],
    references: [
      {
        title: 'An Introduction to Hibernate 7, sections 5.5 (cascading persistence operations) and 5.6 (proxies and lazy fetching)',
        url: 'https://docs.hibernate.org/orm/7.0/introduction/html_single/',
        kind: 'official',
      },
      {
        title: 'Jakarta Persistence 3.2 specification, section 3.3.4 (synchronization to the database)',
        url: 'https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2',
        kind: 'spec',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the Hibernate 7 user guide, the Spring Framework 7 transaction docs and PostgreSQL 17 docs; both Maven experiments (Hibernate 7.4, Spring Boot 4.2, H2) were re-run and matched the records. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'bd31f4b227c3f4fe',
    },
  },
])
