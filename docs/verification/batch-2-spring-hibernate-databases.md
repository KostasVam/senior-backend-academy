# Batch 2: Spring, Hibernate and Databases

Date: 2026-12-07. Items: 8 primers, 5 open questions. Reviewer: second-model (documentation read by a model; no code was run, because none of these items contains a runnable snippet).

Version note: the PostgreSQL pages were the "current" documentation (the pages read were the PostgreSQL 19 documentation, plus the 11, 12 and 14 release notes). The Spring pages were Spring Framework 7.1 and Spring Boot 4.2 documentation; claims that hold for earlier versions are stated with the version in the content. Hibernate pages are the 6.6 guides (GitHub `6.6` branch asciidoc for chapters that the HTML page cut off).

## Sources

| # | Source | Section | Version |
|---|---|---|---|
| S1 | PostgreSQL docs, Index Types (https://www.postgresql.org/docs/current/indexes-types.html) | 11.2 | current |
| S2 | PostgreSQL docs, Multicolumn Indexes (.../indexes-multicolumn.html) | 11.3 | current |
| S3 | PostgreSQL docs, Index-Only Scans and Covering Indexes (.../indexes-index-only-scans.html) | 11.9 | current |
| S4 | PostgreSQL docs, Partial Indexes (.../indexes-partial.html) | 11.8, caution about one partial index per category | current |
| S5 | PostgreSQL docs, Using EXPLAIN (.../using-explain.html) | 14.1.1 to 14.1.3 (ANALYZE, BUFFERS, loops, join methods) | current |
| S6 | PostgreSQL docs, Indexes on Expressions (.../indexes-expressional.html) | 11.7 | current |
| S7 | PostgreSQL docs, BRIN Indexes (.../brin.html) | Introduction | current |
| S8 | PostgreSQL docs, LIMIT and OFFSET (.../queries-limit.html) | 7.6 | current |
| S9 | PostgreSQL docs, Operator Optimization Information (.../xoper-optimization.html) | HASHES, MERGES | current |
| S10 | PostgreSQL docs, Operator Type Resolution (.../typeconv-oper.html) | 10.2 | current |
| S11 | PostgreSQL docs, Planner Statistics (.../planner-stats.html) and pg_statistic (.../catalog-pg-statistic.html), CREATE STATISTICS (.../sql-createstatistics.html), PostgreSQL 14 release notes | 14.2; pg_statistic description; E.26.3.1.4 | current, 14 |
| S12 | PostgreSQL docs, Window Function Calls (.../sql-expressions.html) and Window Functions (.../functions-window.html) | 4.2.8; 9.22 | current |
| S13 | PostgreSQL docs, WITH Queries (.../queries-with.html) and PostgreSQL 12 release notes | 7.8.3; E.23.3.1.3 | 12, current |
| S14 | PostgreSQL docs, Comparison Functions (.../functions-comparison.html), Subquery Expressions (.../functions-subquery.html), Aggregate Functions (.../functions-aggregate.html), Constraints (.../ddl-constraints.html), Materialized Views (.../rules-materializedviews.html) | 9.2; 9.24.4; 9.21; 5.5; 41.3 | current |
| S15 | PostgreSQL docs, Routine Vacuuming (.../routine-vacuuming.html) | 24.1.2 to 24.1.6 | current |
| S16 | PostgreSQL docs, Reliability and the WAL (.../wal-intro.html), WAL Configuration (.../wal-configuration.html), Asynchronous Commit (.../wal-async-commit.html) | 28.1; 28.5; 28.4 | current |
| S17 | PostgreSQL docs, Log-Shipping Standby Servers (.../warm-standby.html), pg_replication_slots (.../view-pg-replication-slots.html) | 26.2.5, 26.2.6, 26.2.8; xmin column | current |
| S18 | PostgreSQL docs, Table Partitioning (.../ddl-partitioning.html), Connections and Authentication (.../runtime-config-connection.html), Establishing a Connection (.../connect-estab.html), Monitoring Statistics (.../monitoring-stats.html) | 5.12; 19.3; 51.2; 27.2 | current |
| S19 | PgBouncer, Features (https://www.pgbouncer.org/features.html) | Pooling modes; SQL feature map for pooling modes | current page |
| S20 | PostgreSQL docs, CREATE INDEX (.../sql-createindex.html) | CONCURRENTLY | current |
| S21 | PostgreSQL docs, ALTER TABLE (.../sql-altertable.html), PostgreSQL 11 release notes | ADD COLUMN, ALTER COLUMN TYPE, ADD CONSTRAINT, VALIDATE CONSTRAINT, Notes; E.23.3.3 | current, 11 |
| S22 | PostgreSQL docs, Explicit Locking (.../explicit-locking.html); PostgreSQL source `src/backend/storage/lmgr/README` (raw.githubusercontent.com/postgres/postgres/master/...) | 13.3; Deadlock Detection Algorithm (wait queue order) | current, master |
| S23 | PostgreSQL docs, Client Connection Defaults (.../runtime-config-client.html) | lock_timeout; idle_in_transaction_session_timeout | current |
| S24 | Flyway documentation (documentation.red-gate.com/fd): Versioned Migrations, Repeatable Migrations, Flyway schema history table, Validate, Execute In Transaction setting, PostgreSQL database page (transactional lock) | pages named | current |
| S25 | PostgreSQL docs, JSON Types (.../datatype-json.html), JSON Functions (.../functions-json.html), TOAST (.../storage-toast.html) | 8.14.2, 8.14.4; 9.16; 66.2 | current |
| S26 | Oracle Database 19c JSON Developer's Guide: JSON in Oracle Database; Indexes for JSON Data (docs.oracle.com/en/database/oracle/oracle-database/19/adjsn/); Oracle 21c JSON Developer's Guide overview (.../21/adjsn/overview-of-storage-and-management-of-JSON-data.html, found by search, not opened) | Storing JSON data; Function-based index for json_value; JSON search index; JSON data type | 19c, 21c |
| S27 | PostgreSQL docs, Transaction Isolation (.../transaction-iso.html), MVCC Introduction (.../mvcc-intro.html), SELECT locking clause (.../sql-select.html), Error Codes (.../errcodes-appendix.html), INSERT (.../sql-insert.html), PL/pgSQL transaction management (.../plpgsql-transactions.html), dblink (.../dblink.html), PostgreSQL wiki, Transactional DDL in PostgreSQL: A Competitive Analysis | 13.1, 13.2.1 to 13.2.3; Locking Clause; Appendix A; ON CONFLICT; 41.8 | current |
| S28 | PostgreSQL source `src/include/storage/proc.h` and `src/backend/tcop/postgres.c` (master) | `PGPROC_MAX_CACHED_SUBXIDS`; lock timeout and aborted-transaction error codes | master |
| S29 | Oracle Database 19c Concepts: Transactions; Data Concurrency and Consistency (docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/); Database Development Guide, Serializable Transactions and Referential Integrity (.../19/adfns/sql-processing-for-application-developers.html); SQL Language Reference, Nulls and SELECT (FOR UPDATE) (.../19/sqlrf/); error help pages ORA-30006 and ORA-01555 | Statement-level atomicity; DDL implicit commit; autonomous transactions; serializable and ORA-08177; 8.6.3; Nulls; for_update_clause | 19c |
| S30 | pgJDBC documentation, Connection parameters (https://jdbc.postgresql.org/documentation/use/) and Getting results based on a cursor (.../query/) | autosave; cursor conditions | current |
| S31 | Spring Framework reference: Proxying Mechanisms; Understanding AOP Proxies (core/aop/proxying.html) | JDK vs CGLIB; limitations; self-invocation | 7.1 |
| S32 | Spring Framework reference: Bean lifecycle callbacks (core/beans/factory-nature.html), Bean scopes (factory-scopes.html), Dependencies (factory-collaborators.html), Container extension points (factory-extension.html) | Init and destroy order; singleton and scoped proxies; circular dependencies; BeanPostProcessor | 7.1 |
| S33 | Spring Boot reference: Creating Your Own Auto-configuration; Auto-configuration; Aop; Actuator endpoints; Configuration metadata format; Externalized Configuration (docs.spring.io/spring-boot/) | named sections | 4.2 |
| S34 | Spring Boot 2.6 Release Notes (github.com/spring-projects/spring-boot/wiki) | Circular References Prohibited by Default | 2.6 |
| S35 | Spring Framework reference and Javadoc: Using @Transactional, Rolling Back, Transaction Propagation, Declarative transactions explained, Transaction-bound events, `Transactional` and `Propagation` Javadoc, `TransactionSynchronizationManager`, cache annotations, scheduling (@Async) | named sections | 7.1 |
| S36 | Spring Framework source `HibernateJpaDialect.prepareFlushMode` (github.com/spring-projects/spring-framework, main) | read-only branch sets `FlushMode.MANUAL` | main |
| S37 | Hibernate ORM 6.6 guides: Introduction to Hibernate; User Guide chapters on Persistence Context, Flushing, Fetching, Batching (asciidoc on the 6.6 branch); Query Language guide | named chapters | 6.6 |
| S38 | Jakarta Persistence API source `OneToOne`, `ManyToOne`, `OptimisticLockException`, `LockModeType`, `Version` (github.com/jakartaee/persistence) | fetch defaults; locking | master |
| S39 | Spring Boot reference, SQL Databases (data/sql.html); Spring `OpenEntityManagerInViewInterceptor` Javadoc | Open EntityManager in View; connection pool selection | 4.2, 7.1 |
| S40 | HikariCP README and wiki About Pool Sizing | maximumPoolSize, connectionTimeout; pool size formula | current |
| S41 | Spring Framework reference: WebFlux Overview, MVC Interceptors, `HandlerInterceptor` Javadoc; Spring Security reference: Architecture, Authentication architecture, Method Security; Spring Boot task execution (virtual threads); Spring Cloud Gateway introduction; Kubernetes Service concept page | named sections | 7.1, Security 7.x, Gateway 5.1 |
| S42 | Resilience4j documentation: Getting started, CircuitBreaker, Retry (resilience4j.readme.io) | modules; states; defaults | current |
| S43 | Spring Security reference: OAuth 2.0 Resource Server JWT; Multitenancy (docs.spring.io/spring-security/); Spring Boot OAuth2 page; Spring Security `NimbusJwtDecoder` source (main); Nimbus enhanced JWK retrieval page (connect2id.com) | named sections | 7.x, Boot 4.2 |
| S44 | Microsoft Learn, Database normalization description (learn.microsoft.com) | First, second, third normal form | not versioned |

## Items

### primer:databases/indexing-plans
- Claims checked:
  - B-tree supports `<`, `<=`, `=`, `>=`, `>`, sorted retrieval and anchored `LIKE 'foo%'`; hash is equality only; GIN, GiST, BRIN exist — Documented, S1 — confirmed (prefix matching narrowed to anchored patterns).
  - Composite index use — Documented, S2 — corrected. The old text said an index on `(a, b, c)` "serves predicates on `a`, on `a, b`, and on `a, b, c`" and that a range "stops the use of later columns for seeking". It now says equality on leading columns plus a condition on the next column limits the scanned portion and later conditions are checked inside the index, with a note that newer releases can sometimes skip scan.
  - Partial and covering indexes, visibility map in index-only scans — Documented, S3, S4 — confirmed; added that the visibility map limits the benefit.
  - Expression index defeats plain index when the column is wrapped; low selectivity favours a sequential scan — Documented, S4, S6 — confirmed.
  - Implicit cast pitfall — Documented, S10 — corrected. The old text said comparing a numeric column to a string silently disables the index. In PostgreSQL the untyped literal is converted to the column type and the column is not cast. The pitfall now names an explicit cast or function on the column and states the literal rule.
  - EXPLAIN versus EXPLAIN ANALYZE, BUFFERS, loops, estimated versus actual rows, correlated columns — Documented, S5, S11 — confirmed; added the "execute the query" warning, per-loop averages, and `CREATE STATISTICS`.
  - Hash and merge joins need equality — Documented, S9 — added to the text.
  - BRIN for very large tables with correlated values — Documented, S7 — confirmed.
  - OFFSET reads and discards rows — Documented, S8 — confirmed (wording: "still computes").
- Judgement and guidance reviewed: advice on index proliferation and the senior answer in `interviewAngle`, read for balance.
- Code: none.
- Changes: as listed above; key points shortened to respect the 420 character limit.
- Not verified: none beyond the judgement items.
- Review record: reviewed, docs, checks explanation, claims, versions. Limitation: skip scan is mentioned without a release number.

### primer:databases/sql-modeling
- Claims checked:
  - Window function default frame and tied rows sharing a running total — Documented, S12 §4.2.8 — confirmed; wording now says the frame runs to the last peer.
  - `ROW_NUMBER`, `RANK` gaps, `DENSE_RANK` — Documented, S12 §9.22 — confirmed.
  - Non-recursive side-effect-free CTE referenced once is inlined from PostgreSQL 12; `MATERIALIZED` and `NOT MATERIALIZED` — Documented, S13 — confirmed; added `NOT MATERIALIZED`.
  - `x = NULL` and `NOT IN` with NULL, `COUNT(col)` skips NULL — Documented, S14 — confirmed; `x = NULL` now stated as yielding null.
  - Constraints protect every code path — Documented, S14 — confirmed.
  - Materialized view as a denormalization mechanism — Documented, S14 — confirmed.
  - Normal forms — Judgement (textbook definitions), S44 — reworded. The old 2NF line ("depends on the whole key") was imprecise; it now says no non-key column depends on only part of a composite key, and notes the formal definitions use candidate keys.
- Judgement and guidance reviewed: when to denormalize and who owns consistency, read for balance.
- Code: none.
- Changes: 1NF, 2NF, 3NF wording; null and CTE wording.
- Not verified: normal-form definitions against the original papers (informal textbook statements only).
- Review record: reviewed, docs; limitation recorded.

### primer:databases/internals-operations
- Claims checked:
  - WAL written before data pages; flush at commit; recovery from the latest checkpoint redo point — Documented, S16 — confirmed; added the checkpoint redo point.
  - `synchronous_commit = off` risk window — Documented, S16 — corrected from "a small window" to "a short window (a few times `wal_writer_delay`)", with no corruption risk.
  - VACUUM reclaims dead tuples, autovacuum thresholds, visibility map, freezing — Documented, S15 — confirmed.
  - Long transactions, idle-in-transaction sessions and replication slots hold back cleanup — Documented, S15, S17 (`pg_replication_slots.xmin`), S23 — confirmed; "abandoned slot" reworded to "stale slot" and the WAL retention effect added.
  - Streaming replication asynchronous by default, hot standby read-only, synchronous replication cost — Documented, S17 — confirmed.
  - Partitioning in one database by range, list, hash; pruning; cheap drop — Documented, S18 — confirmed.
  - One backend process per connection — Documented, S18 (connect-estab) — confirmed.
  - PgBouncer transaction pooling limits — Documented, S19 — corrected. The old text said prepared statements and advisory locks break "in some configurations". The page lists `SET`, `LISTEN`, SQL `PREPARE` and session advisory locks as unsupported, and protocol-level prepared statements as supported when `max_prepared_statements` is set.
  - Monitoring views exist — Documented, S18 — `pg_stat_activity` and `pg_stat_user_tables` confirmed; column names `n_dead_tup` and `last_autovacuum` were not read on the page (the item does not name them).
- Judgement and guidance reviewed: scaling order, sharding as a last resort, and the staff-level angle, read for balance.
- Code: none.
- Not verified: backup, point-in-time recovery and failover are only named in `interviewAngle` and were not checked.
- Review record: reviewed, docs; limitation recorded.

### primer:databases/migrations
- Claims checked:
  - Flyway versioned migrations run once in version order, history table, checksum validation, repeatable `R__` rerun on checksum change — Documented, S24 — confirmed. The default table name `flyway_schema_history` appears on the Versioned Migrations page (the history-table page did not name it).
  - Fix forward after editing an applied migration — Documented, S24 (Validate, error on checksum mismatch; repair exists for intentional changes) — confirmed.
  - `ADD COLUMN` with a constant default does not rewrite from PostgreSQL 11 — Documented, S21 — corrected to "non-volatile default"; volatile defaults, type changes rewrite the table and indexes under `ACCESS EXCLUSIVE`.
  - Lock queue — Documented, S22 (lmgr README: conflicting requests are granted in arrival order) — confirmed; text now says so. The PostgreSQL user manual does not state it.
  - `CREATE INDEX CONCURRENTLY` does not block writes, cannot run in a transaction block, leaves an invalid index on failure — Documented, S20 — confirmed. Flyway needs `executeInTransaction=false` for it, and its transactional lock can interfere — S24 (read via a search summary plus two Redgate pages) — added.
  - `NOT VALID` then `VALIDATE CONSTRAINT` — Documented, S21 — corrected: validation takes a weaker lock (`SHARE UPDATE EXCLUSIVE`); the old text implied the scan was avoided entirely.
  - `lock_timeout` — Documented, S23 — confirmed.
  - Rename "is never one step" — corrected to "rarely safe as one step during a rolling deploy" (a rename is a metadata-only change; the risk is the old application version).
- Judgement and guidance reviewed: expand and contract, batched backfills, rollback strategy: engineering judgement, read for balance.
- Code: none.
- Review record: reviewed, docs; limitation recorded.

### primer:spring-hibernate/container-proxies
- Claims checked:
  - Constructor injection for mandatory dependencies; circular dependency raises `BeanCurrentlyInCreationException` — Documented, S32 — confirmed. Boot 2.6 prohibits circular references by default — S34 — added.
  - Lifecycle order — Documented, S32 — corrected to the documented order (`@PostConstruct`, `afterPropertiesSet`, custom init; destroy likewise); the singleton is per container, not per class loader.
  - Scoped dependency in a singleton resolved once; fixes — Documented, S32 — confirmed; "`Provider`" replaced by `ObjectFactory` (the documented alternative).
  - Auto-configuration conditions, back-off, `--debug`, Actuator `conditions` endpoint, starter is an empty jar — Documented, S33 — confirmed; the starter line clarified (the code is in the autoconfigure module).
  - JDK versus CGLIB, `final` and `private` limits, Boot default CGLIB — Documented, S31, S33 (Aop page: "Boot configures CGLIB by default; `spring.aop.proxy-target-class=false` for JDK") — confirmed; text now says the core framework chooses JDK proxies when an interface exists.
  - Self-invocation bypasses advice; `@Async`, `@Cacheable`, `@Transactional` are proxy-based — Documented, S31, S35 — confirmed.
  - Proxies are created by a `BeanPostProcessor` after initialization — Documented, S32 (callbacks run on the raw bean, proxy applied afterwards; AOP infrastructure implemented as post-processors) — confirmed.
- Judgement and guidance reviewed: avoid `@Lazy` to hide cycles; testing slices, read for balance.
- Code: none.
- Review record: reviewed, docs; limitation recorded.

### primer:spring-hibernate/transactions
- Claims checked:
  - Proxy-based, external calls only, method visibility — Documented, S35 — corrected. The old text said "`public` methods by default". Since Spring Framework 6.0, class-based proxies also support `protected` and package-visible methods; interface-based proxies need `public` interface methods.
  - Rollback on `RuntimeException` and `Error`, commit on checked exceptions, `rollbackFor`; catching inside the method hides the exception — Documented, S35 — confirmed; added the 6.2 global `rollbackOn` option.
  - Propagation constants — Documented, S35 (Javadoc) — confirmed. `NESTED` — corrected: JDBC savepoints, supported out of the box only by `DataSourceTransactionManager`.
  - Inner `REQUIRED` marks rollback-only, `UnexpectedRollbackException` — Documented, S35 (Transaction Propagation) — confirmed.
  - `isolation`, `timeout`, `readOnly` apply only to newly started transactions — Documented, S35 (Javadoc, settings table) — confirmed; `validateExistingTransaction` mentioned.
  - `readOnly` is a hint; "allow routing to a replica" — corrected. Documented, S35 and S36: the Hibernate integration sets `FlushMode.MANUAL` and propagates the flag to the JDBC connection; a manager may ignore it. The replica-routing claim was not found in the documentation and was removed.
  - `@TransactionalEventListener` default phase `AFTER_COMMIT`, skipped without a transaction unless `fallbackExecution` — Documented, S35 — added.
  - `REQUIRES_NEW` can exhaust the pool — Documented, S35 — confirmed.
  - Thread-bound transactions — Documented, S35 — confirmed.
- Code: none.
- Changes: pitfall wording "Wrapping a checked exception scenario" replaced with a clear sentence.
- Review record: reviewed, docs; limitation recorded.

### primer:spring-hibernate/jpa-persistence
- Claims checked:
  - Entity states, dirty checking at flush, first-level cache — Documented, S37 (Persistence Context chapter; default dirty checking compares with the last known database state) — confirmed.
  - Flush before affected queries and at commit — Documented, S37 (Flushing: AUTO) — confirmed.
  - Second-level cache is optional, needs a provider and opt-in per entity — Documented, S37 (Introduction 7.6, 7.7) — confirmed.
  - `LazyInitializationException`, proxies — Documented, S37 (Introduction 5.6) — confirmed.
  - `@ManyToOne` and `@OneToOne` default to `EAGER` — Documented, S38 (`fetch() default FetchType.EAGER` in both) — confirmed.
  - N+1 fixes: fetch join, entity graph, `@BatchSize`, projection — Documented, S37 — confirmed.
  - Collection fetch with a limit paginates in memory — Documented, S37 (Query Language guide, Limits and offsets) — reworded to say the limit is applied in memory after loading all matching rows.
  - Fetch-joining several collections multiplies rows — Judgement (SQL join semantics), not quoted from Hibernate — reworded.
  - `@Version`, `OptimisticLockException`, `PESSIMISTIC_WRITE` — Documented, S37, S38 — confirmed.
  - `hibernate.jdbc.batch_size`; identity disables insert batching — Documented, S37 (Batching: Session batching) — confirmed.
  - Open Session in View — Documented, S39 — reworded: Spring Boot enables it by default; lazy loads then run after the service transactions completed.
  - Bulk HQL update and delete are not reflected in the persistence context — Documented, S37 (Query Language guide) — confirmed.
  - `equals` and `hashCode` on generated ids — Documented, S37 (Domain model: implementing equals and hashCode) — confirmed.
- Code: none.
- Review record: reviewed, docs; limitation recorded.

### primer:spring-hibernate/web-cloud
- Claims checked:
  - MVC thread-per-request versus WebFlux small thread pool, blocking APIs — Documented, S41 (WebFlux overview) — confirmed; the reference recommends MVC for JPA and JDBC.
  - Filters versus interceptors — Documented, S41 (`HandlerInterceptor` Javadoc) — reworded: filters can replace request and response; interceptors are handler-aware and configured in the Spring context.
  - `FilterChainProxy` selects the first matching `SecurityFilterChain`; filter order; `SecurityContext` thread-local — Documented, S41 — confirmed.
  - Method security through Spring AOP proxies, shares the self-invocation limit — Documented, S41, S31 — confirmed (the self-invocation limit is derived from the AOP page, not stated on the method security page).
  - HikariCP pool sizing, `maximumPoolSize` 10, `connectionTimeout` 30 seconds, `SQLException` on timeout — Documented, S40 — added the defaults and the sizing formula.
  - Spring Cloud Gateway routes, filters, rate limiting; discovery locator; Kubernetes Services provide discovery — Documented, S41 — confirmed.
  - Resilience4j modules, circuit breaker states, retry — Documented, S42 — confirmed; "cache" module added to the list.
  - Three layers of three attempts give 27 calls — arithmetic (3 x 3 x 3), and the default `maxAttempts` is 3 (S42).
  - Virtual threads with MVC — Documented, S41 (Boot task execution page: `spring.threads.virtual.enabled`, Java 21+) — confirmed for the interview angle.
- Judgement and guidance reviewed: sizing consistency across queues, avoiding retries at every layer, stack choice by workload.
- Code: none.
- Review record: reviewed, docs; limitation recorded.

### databases-sql-008
- Claims checked:
  - jsonb GIN index supports containment, key-existence and jsonpath operators; `jsonb_path_ops` is smaller but has no key-existence operators — Documented, S25 §8.14.4 — confirmed; the extra caveat added.
  - GIN does not serve range filters — Documented, S25 (the supported operator list contains no range operators) — confirmed by absence; stated with the operator list.
  - Expression B-tree index, partial per category — Documented, S4, S6 — corrected. The item recommended a partial index "often per category" for 300 categories; S4 cautions that many non-overlapping partial indexes, one per category, are a bad substitute for a composite index or partitioning. The recommendation now leads with `(category_id, expression)` and keeps a partial index only for one very large category. Rubric, explanation, model answer and follow-up were updated.
  - Statistics for index expressions — Documented, S11 (`pg_statistic` stores statistics for index expressions) — confirmed. Weak statistics inside JSON — corrected: the claim now says statistics are kept per column and per index expression, not per key, and that `CREATE STATISTICS` supports expressions from PostgreSQL 14 (S11).
  - Update of a jsonb value rewrites the document including TOAST — Documented, S25 (TOAST: unchanged TOASTed values are preserved on update; changed ones are stored again) — corrected to say it applies when the document changes.
  - `jsonb_set` and key removal, `->>` returns text — Documented, S25 — confirmed.
  - Oracle 19c: JSON in `VARCHAR2`, `CLOB`, `BLOB` with `IS JSON`; `JSON_VALUE` function-based index with `RETURNING`; JSON search index; dot notation — Documented, S26 — confirmed.
  - Native JSON type from 21c — Documented, S26 (21c overview, found by search and not opened in full) — confirmed from the search summary; reference added.
- Judgement and guidance reviewed: EAV, wide table, JSON, hybrid and search-engine trade-offs; follow-up questions read for balance.
- Code: none (SQL fragments are illustrative and were not run).
- Not verified: the chapter locator of Karwin, SQL Antipatterns (book not available).
- Review record: reviewed, docs, checks explanation, rubric, references, claims, versions.

### databases-tx-008
- Claims checked:
  - Oracle rolls back only the failed statement — Documented, S29 (Concepts: Transactions, statement-level atomicity) — confirmed.
  - PostgreSQL aborts the transaction; later statements fail with `25P02` — Documented, S27 (Appendix A condition `in_failed_sql_transaction`) and S28 (message text) — confirmed.
  - Savepoints, pgJDBC `autosave` — Documented, S27, S30 — confirmed.
  - Oracle `SERIALIZABLE` — Documented, S29 — corrected. The item said it "is snapshot isolation" without support. The 19c documents describe a transaction-level snapshot, `ORA-08177` on a conflicting change, and (Development Guide 8.6.3) that data read can still be overwritten by another transaction, so write-skew style anomalies are possible. The text now says that. It also no longer claims Oracle offers only two levels.
  - PostgreSQL `REPEATABLE READ` and `SERIALIZABLE` (SSI, `40001`, retry the whole transaction, including `COMMIT`) — Documented, S27 §13.2 — confirmed.
  - `FOR UPDATE WAIT n` exists in Oracle, not in PostgreSQL; `NOWAIT` and `SKIP LOCKED` in both — Documented, S27, S29 — confirmed.
  - `lock_timeout` produces `55P03` — Documented, S28 (`ERRCODE_LOCK_NOT_AVAILABLE` for "canceling statement due to lock timeout") and S27 (code table) — confirmed. `ORA-30006` and `ORA-00054` map to Oracle WAIT and NOWAIT timeouts — Documented, S29 (error help for ORA-30006; ORA-00054 from a search summary).
  - Oracle commits implicitly around DDL; PostgreSQL DDL is transactional — Documented, S29, S27 (wiki page) — confirmed. Flyway and `CREATE INDEX CONCURRENTLY` — Documented, S24 — added `executeInTransaction=false`.
  - Oracle empty string is NULL — Documented, S29 (SQL Language Reference, Nulls) — confirmed; Oracle warns it may change.
  - ORA-01555 and undo; PostgreSQL xmin horizon and `idle_in_transaction_session_timeout` — Documented, S29 (error help), S23, S15 — confirmed; wording "in every table" replaced with the precise effect.
  - Autonomous transactions exist in PL/SQL; none in PL/pgSQL; `dblink` as a workaround — Documented, S29, S27 (PL/pgSQL transaction management page does not describe any; `dblink` opens a separate connection) — confirmed by absence; recorded as a limitation.
  - `INSERT ... ON CONFLICT DO NOTHING` skipped rows are not counted — Documented, S27 (INSERT command tag) — confirmed.
  - Subtransaction cache of 64 ids per backend — Documented, S28 (`PGPROC_MAX_CACHED_SUBXIDS 64`, overflow forces `pg_subtrans` lookups) — confirmed from the source.
- Judgement and guidance reviewed: de-risking plan, test strategy, outbox alternative.
- Code: none.
- Review record: reviewed, docs, checks explanation, rubric, references, claims, versions.

### spring-container-009
- Claims checked:
  - `@AutoConfiguration`, `AutoConfiguration.imports`, not component scanned, loaded after user configuration — Documented, S33 — confirmed.
  - `@ConditionalOnMissingBean`, `@ConditionalOnClass`, `@ConditionalOnProperty` and `matchIfMissing` — Documented, S33 — confirmed; the explanation now notes Boot's advice to use the bean conditions only in auto-configuration classes.
  - `before` and `after` ordering — Documented, S33 — confirmed.
  - Typed `@ConfigurationProperties` record with defaults, metadata generation, deprecation metadata — Documented, S33 (Externalized Configuration; metadata format) — confirmed; deprecation metadata and its reference added.
  - `ApplicationContextRunner`, `FilteredClassLoader` for missing-class tests — Documented, S33 — confirmed.
  - Starter structure (autoconfigure module plus empty starter), Boot BOM dependency advice — Documented, S33 — confirmed for structure; BOM advice is judgement.
  - Condition evaluation report — Documented, S33 — confirmed.
- Judgement and guidance reviewed: governance, versioning, adoption, release process.
- Code: none.
- Review record: reviewed, docs, checks explanation, rubric, references, claims, versions.

### spring-jpa-012
- Claims checked:
  - Persistence context keeps loaded and persisted entities with their last known state; flush and clear to control size — Documented, S37 (Persistence Context; Batching: Batch inserts, Session scroll) — confirmed. "Streaming does not help" — Documented, S37 (Session scroll advises flush and clear regularly when updating scrolled rows) — reworded to cite that guidance.
  - Flush dirty-checks every managed entity, which is slow for large contexts — Documented, S37 (Bytecode enhancement: default dirty checking compares every entity) — confirmed.
  - Automatic flush before queries that overlap pending changes; not for unrelated tables — Documented, S37 (Flushing, AUTO flush on JPQL/HQL query) — corrected. The scenario had no per-row query on a table with pending changes, so the quadratic slowdown was not explained. The prompt now includes a per-account existence query on the log table (which overlaps the pending log inserts), and the explanation says that without such a query the flushes happen only at commit.
  - `hibernate.jdbc.batch_size`; identity generators disable insert batching — Documented, S37 — confirmed.
  - `StatelessSession` has no first-level cache; operations execute immediately — Documented, S37 — confirmed.
  - PostgreSQL cursor needs autocommit off and a non-zero fetch size — Documented, S30 — confirmed.
  - Long transaction holds locks and holds back vacuum — Documented, S23, S15 — reworded to "row versions its snapshot could still need" instead of "across the database".
  - Quadratic growth and the 4 then 11 minute figures — derived from the documented flush behaviour, not measured; wording now "consistent with".
- Judgement and guidance reviewed: chunk size, keyset pagination, restart design, hourly incremental design.
- Code: none.
- Review record: reviewed, docs, checks explanation, rubric, references, claims, versions.

### spring-web-008 (left draft in the batch; reviewed at closure, see below)
- Claims checked:
  - Default validation: signature with the provider's keys, `iss`, `exp`, `nbf`, 60 second clock skew — Documented, S43 — confirmed. Only `RS256` is trusted by default — Documented, S43 — added.
  - Lazy discovery with `issuer-uri` — Documented, S43 (Startup expectations) — confirmed.
  - Audience not validated by default; `spring.security.oauth2.resourceserver.jwt.audiences` — Documented, S43, S33 (Boot OAuth2 page) — confirmed.
  - Authorities from `scope` or `scp` with `SCOPE_` — Documented, S43 — confirmed.
  - JWK set cached for five minutes — Documented, S43 — confirmed.
  - Explicit allow-list with `JwtIssuerAuthenticationManagerResolver.fromTrustedIssuers`, per-issuer lazy provider creation — Documented, S43 (Multitenancy) — confirmed.
  - Outage behaviour — corrected. The old text said that tokens signed with cached keys keep validating if the provider is unreachable. The Spring decoder source (S43) builds the Nimbus key source with caching on and no outage tolerance, and the Nimbus page says outage tolerance is opt-in. Cached keys therefore serve only until the five-minute cache expires. The text now says so. This conclusion is an inference from source and library documentation; it was not run.
- Not verified (reason the item stays draft):
  - That the resolver reads the `iss` claim only to select a manager and rejects an unknown issuer before any key is fetched (the Multitenancy page does not say so).
  - That the decoder refreshes the JWK set when a token names an unknown key id (the Spring and Nimbus pages read do not describe it). The first follow-up depends on this.
  - Per-issuer `JwtAuthenticationConverter` as the recommended design (the Multitenancy page does not cover converters).
  - RFC 8725 and RFC 8693 (token exchange) were not opened.
- Review record: unchanged, `draft`.

## Unverified

- `spring-web-008`: the four points listed above. Resolving them needs the `JwtIssuerAuthenticationManagerResolver` and Nimbus `JWKSource` source code or a test run against a stub provider.
- `databases-sql-008`: the Karwin locator (a book, not available).
- Primers: `sql-modeling` normal-form definitions were checked only against an informal article.
- Search-summary sources: the Oracle 21c native JSON type page, ORA-00054, and the Flyway `.conf` per-script option were confirmed from search summaries of official pages and not opened in full; the Flyway PostgreSQL page and Execute In Transaction pages were opened.

## Coordinator check

The coordinating reviewer fetched the Spring Framework reference again ("Using
`@Transactional`", "Method visibility and `@Transactional` in proxy mode"). The page
confirms the correction to the transactions primer:
- Since 6.0, `protected` and package-visible methods are transactional on class-based
  proxies by default.
- Interface-based proxies require `public` methods declared in the interface.

The other corrections were accepted on the evidence recorded above. `spring-web-008`
stays `draft`, because its claims about JWK refresh and outages rest on reading source
code, not on documentation or a test.

## Closure check: spring-web-008 (2026-12-07)

The coordinating reviewer settled the item's unverified claims with an integration test. The test runs against a stub identity provider, with dependency versions declared explicitly: Spring Security 6.5.11 and 7.2.0, as managed by Spring Boot 3.5.16 and 4.2.0. The code, commands and full results are in [evidence/spring-web-008/](evidence/spring-web-008/README.md).

All results below were Executed and identical on both versions:
- **Unknown issuer:** rejected with "Invalid issuer" before any request to either provider.
- **Trusted `iss` with a forged signature:** rejected with "Invalid signature" after discovery. So `iss` only selects the manager.
- **Lazy discovery:** no requests before the first token, and one JWK set fetch for five tokens.
- **Unknown `kid` after rotation:** triggers a refresh, and the token is accepted.
- **Provider down:**
  - a token with a cached key is accepted, and one with a new key is rejected;
  - a token with a cached key is accepted at 240 s and rejected from 300 s, which is the five-minute cache.
- **Per-issuer converters:** two different role-claim layouts map to the same authority.

RFC 8725 (sections 3.1, 3.8 and 3.9) and RFC 8693 (Abstract, section 1) were read, and both were added as references with locators.

The explanation and model answer needed no change. The version note now names the tested releases.

Review record: `reviewed`, `method: 'docs'`, `by: 'second-model'`, with fingerprint. The executed evidence is recorded here and in the limitation, because the item itself contains no code. Transition advice is judgement.
