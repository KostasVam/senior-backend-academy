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
])
