# Hibernate persistence context and Spring propagation: recorded runs

Part 7D package P7D.5 bases two lessons and three questions on two local runs:

- lesson `jpa-persistence-context`;
- lesson `spring-transaction-propagation-and-partial-failure`;
- questions `spring-jpa-013`, `spring-jpa-014` and `spring-transactions-010`.

Both runs are small standalone Maven projects in this folder. Neither touches `projects/`. Their parent is `spring-boot-starter-parent` 4.2.0, the version the `rest-api` project uses, so the library versions match the project's. Each project's complete standard output is kept verbatim in `run-output.txt`.

Recorded on 2026-12-12, Windows 11, Temurin JDK 21.0.5 (`C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot`), Maven 3.9.10.

## 1. `hibernate-persistence-context/`

Plain Jakarta Persistence 3.2, bootstrapped with `PersistenceConfiguration`, on Hibernate ORM 7.4.15.Final and H2 2.5.252 in memory. Spring is not used. A `StatementInspector` prints every SQL statement at the moment Hibernate prepares it and counts statements by their first word. The sequence calls are counted as `SELECT`.

```
cd docs/verification/part7d/hibernate-persistence-context
JAVA_HOME="C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot" mvn -q compile exec:java
```

| Scenario | Observed |
| --- | --- |
| `persist(new Customer)` | `select next value for customer_seq` only; `contains` true and id 1; the `insert` came at `flush()`; nothing more at commit |
| `find` twice, then a JPQL query for the same id | 1 SELECT for both finds (`a == b`); the query ran its own SELECT and returned the same instance; another EntityManager returned a different object |
| setter on a managed entity, commit | SELECT, then `update Customer set name=? where id=?` with no save call; the same value set again gave no UPDATE |
| setter, JPQL count, rollback | the UPDATE was sent before the count (AUTO flush); count = 1; after rollback a new EntityManager read the old name; with `FlushModeType.COMMIT` there was no UPDATE and the count was 0 |
| `merge(detached)`, then a setter on the argument | SELECT at merge; the returned object was a different instance (`contains(detached)` false, `contains(returned)` true); 1 UPDATE at commit; database value `Ana Detached`, the later edit lost |
| `merge(new Customer("Bob"))` | the argument's id stayed null, the returned instance got id 2; sequence call plus 1 INSERT |
| `persist(order with 3 lines)`, cascade ALL | 4 sequence calls at persist; at commit 1 insert into `purchase_order` and 3 into `OrderLine`; `getReference(Customer)` sent no SQL |
| remove a line from a loaded order (`orphanRemoval`) | 2 SELECTs (order, lines), then `delete from OrderLine where id=?` |
| merge a detached order holding 2 of its 3 lines | 1 SELECT that joins order and lines, then 1 DELETE; 2 lines remained |
| order whose customer is a new, unsaved `Customer` (no cascade) | `persist()` itself threw `IllegalStateException` caused by `TransientPropertyValueException ... [PurchaseOrder.customer -> Customer]`; the transaction was marked rollback-only |
| lazy loading | `find(order)` sent 1 SELECT; customer was a `Customer$HibernateProxy`, not initialised; `lines.size()` and `customer.getName()` each sent a SELECT; after `close()`, `LazyInitializationException: Cannot lazily initialize collection of role '...PurchaseOrder.lines' with key '1' (no session)` |
| growth | persisting 2,000 customers left 2,000 entities in the context; one query loading all customers put 2,002 in it; `clear()` emptied it; a change made before `clear()` and never flushed was not written |

## 2. `spring-tx-propagation/`

Spring Boot 4.2.0 (Spring Framework 7.1.0, HikariCP 7.1.0) with `spring-boot-starter-jdbc`, `JdbcTransactionManager` and H2 in memory. The pool has 2 connections. `Outer` and `Inner` are separate beans, so calls between them pass through the transactional proxy. DEBUG logging of the transaction manager is on. Each scenario empties the table, runs once, and prints the committed rows.

```
cd docs/verification/part7d/spring-tx-propagation
JAVA_HOME="C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot" mvn -q spring-boot:run
```

| Scenario | Exception at the caller | Committed rows | Connections during the inner call |
| --- | --- | --- | --- |
| A. inner REQUIRED throws `IllegalStateException`, outer catches | `UnexpectedRollbackException: Transaction rolled back because it has been marked as rollback-only` | none | 1 |
| B. inner REQUIRED throws a checked exception, outer catches | none | outer, inner | 1 |
| C. inner REQUIRES_NEW throws, outer catches | none | outer | 2 |
| D. inner NESTED throws, outer catches | none ("Rolling back transaction to savepoint") | outer | 1 |
| E. inner REQUIRES_NEW succeeds, outer throws | `IllegalStateException` | inner only | 2 |
| F. inner NESTED succeeds, outer throws | `IllegalStateException` | none | 1 |
| G. outer calls its own REQUIRES_NEW method on `this`, which throws; outer catches | none; the method ran in transaction `Outer.selfInvocation`, and rollback-only stayed false | outer, self-invoked | 1 |
| H. REQUIRES_NEW inside REQUIRED, separate pool of 1, `connectionTimeout` 1000 ms | after 1,037 ms: `CannotCreateTransactionException: Could not open JDBC Connection for transaction`, caused by `SQLTransientConnectionException: one - Connection is not available, request timed out after 1032ms (total=1, active=1, idle=0, waiting=0)` | not applicable | 1 held, 1 requested |

## Documentation checked

- **Jakarta Persistence 3.2, sections 3.3.4 and 3.3.7.1.** Merge copies onto a managed instance. Flush throws `IllegalStateException` for a reference to a new entity without cascade `PERSIST`.
- **An Introduction to Hibernate 7.**
  - Section 5.1: three states, and contexts must not be shared.
  - Section 5.4: merge returns the persistent instance.
  - Section 5.5: orphan removal.
  - Sections 5.6 and 5.9: proxies, `LazyInitializationException`, and flush modes AUTO and COMMIT.
  - Section 6.3: auto-flush.
- **Spring Framework reference, Transaction Propagation.**
  - Rollback-only and `UnexpectedRollbackException`.
  - REQUIRES_NEW and the pool sizing advice ("exceeding the number of concurrent threads by at least 1").
  - NESTED uses JDBC savepoints only.
- **Spring Framework reference, Using @Transactional.** Self-invocation is not intercepted in proxy mode.
- **`JpaTransactionManager` Javadoc.** `nestedTransactionAllowed` defaults to false, because the savepoint does not roll back the EntityManager.

## Limitations

- **H2 only.** The Hibernate SQL text is H2's: PostgreSQL would differ in sequence syntax but not in which statements are sent. The Spring scenarios throw Java exceptions after successful writes, so they do not depend on the database. A failed SQL statement would: PostgreSQL aborts the whole transaction until a rollback to a savepoint, and H2 does not. On PostgreSQL, NESTED would still recover, but a REQUIRED participant with a `noRollbackFor` rule or with `globalRollbackOnParticipationFailure=false` would not. This was not run.
- **Not run: NESTED with `JpaTransactionManager`.** Its default refusal is taken from the Javadoc.
- **Not run: SUPPORTS, NOT_SUPPORTED, MANDATORY and NEVER.**
- **Not run: JDBC batching.** The scenarios run without `hibernate.jdbc.batch_size`, so 2,000 inserts were 2,000 statements.
- **Few runs.** The Spring experiment was run once; connection hash codes in its log change between runs. The Hibernate demo was run four times while it was written, and the statements of the scenarios kept in the final version did not change.
