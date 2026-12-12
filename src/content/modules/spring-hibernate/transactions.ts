import { code, defineQuestions } from '@/content/define'

export default defineQuestions('spring-hibernate', 'transactions', [
  {
    id: 'spring-transactions-001',
    tags: ['transactional', 'self-invocation', 'aop-proxy', 'propagation'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'REQUIRES_NEW on a method called from the same bean',
    prompt:
      'Assume default Spring Boot configuration (proxy-based AOP, no AspectJ weaving).\n\n**Statement:** when `settle()` is called from outside the bean, each call to `writeAudit()` runs in its own new transaction, so audit rows are committed even if `settle()` later rolls back.',
    exhibits: [
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        code: code`
          @Service
          public class SettlementService {

              @Transactional
              public void settle(Batch batch) {
                  for (Payment p : batch.payments()) {
                      writeAudit(p);
                      apply(p);          // may throw
                  }
              }

              @Transactional(propagation = Propagation.REQUIRES_NEW)
              public void writeAudit(Payment p) {
                  auditRepository.save(AuditEntry.of(p));
              }
          }
        `,
      },
    ],
    answer: false,
    explanation:
      'Spring applies `@Transactional` through a proxy that wraps the bean. The transaction interceptor runs only when a call **passes through the proxy**, which means a call from another bean.\n\n`settle()` calls `writeAudit()` on `this`, the target object, not on the proxy. The `REQUIRES_NEW` annotation is therefore never consulted. `writeAudit()` simply executes inside the transaction that `settle()` started, and when `apply()` throws a runtime exception the audit rows roll back together with everything else.\n\nTo get the intended behaviour, the call must cross a proxy boundary: move `writeAudit()` to a separate bean (the usual answer), or use `TransactionTemplate` with `PROPAGATION_REQUIRES_NEW` programmatically.',
    productionImplications:
      'This is a frequent cause of "the audit trail is empty for failed operations" and of batch jobs that roll back completely when a per-item `REQUIRES_NEW` was meant to isolate failures. It is invisible in happy-path tests. Verify transactional boundaries with an integration test that forces the failure and asserts what was committed. When `REQUIRES_NEW` does take effect, remember that it suspends the outer transaction and takes a second connection from the pool, so it can exhaust a small pool under load.',
    misconceptions: [
      {
        claim: 'Annotations on a method always apply when that method runs.',
        correction: 'With proxy-based AOP they apply only when the call enters through the Spring proxy.',
      },
      {
        claim: 'Making the method public is enough for `@Transactional` to work.',
        correction: 'Visibility is necessary for interception but not sufficient: a self-invocation still bypasses the proxy.',
      },
    ],
    modelAnswer:
      'False. Transactional is implemented by a proxy around the bean, and the interceptor only runs when a call comes in through that proxy. Here settle calls writeAudit on this, so the call never reaches the proxy and the requires-new setting is ignored. The audit write joins the outer transaction and rolls back with it. I would move the audit write into its own bean so the call crosses a proxy, or use a TransactionTemplate with requires-new. I would also keep in mind that requires-new holds a second connection while the outer transaction is suspended, which matters for pool sizing.',
    followUps: [
      {
        prompt: 'What are the ways to make the inner method really run in a new transaction, and which would you choose?',
        difficulty: 'intermediate',
        keyPoints: [
          'Extract the method into another Spring bean and inject it (clearest)',
          'Use TransactionTemplate with PROPAGATION_REQUIRES_NEW',
          'Self-injection or AopContext.currentProxy() work but hide the intent',
          'AspectJ weaving removes the proxy limitation at the cost of build or load-time complexity',
        ],
      },
      {
        prompt: 'Once REQUIRES_NEW does apply, what new failure modes does it introduce?',
        difficulty: 'advanced',
        keyPoints: [
          'Each nested new transaction needs its own connection while the outer one is suspended: pool exhaustion and self-deadlock with small pools',
          'The inner transaction cannot see uncommitted changes of the outer one',
          'Lock ordering between outer and inner transactions can deadlock on the same rows',
          'Audit rows may be committed for work that never happened unless the record says so',
        ],
      },
    ],
    prerequisites: ['Spring AOP proxies', 'Transaction propagation'],
    versions: [{ tech: 'Spring Framework', range: '5.x to 7.x', note: 'Applies to the default proxy mode.' }],
    references: [
      {
        title: 'Spring Framework reference: Understanding the Spring Framework’s Declarative Transaction Implementation',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Using @Transactional (method visibility and proxy mode)',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html',
        kind: 'official',
      },
    ],
    hints: ['Which object receives the call to `writeAudit(p)`: the proxy or the target?'],
    estimatedSeconds: 75,
    review: { status: 'verified', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'spring-transactions-002',
    tags: ['propagation', 'requires-new', 'nested', 'mandatory', 'savepoint'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing a propagation behaviour for a requirement',
    prompt:
      'Each requirement on the left is met by exactly one propagation setting of `@Transactional`. Match them. Assume every call crosses a Spring proxy. Two settings are not used.',
    left: [
      {
        id: 'audit',
        text: 'A security audit entry must stay committed even if the business transaction that triggered it rolls back afterwards.',
      },
      {
        id: 'bad-row',
        text: 'A JDBC import (`JdbcTemplate`, `DataSourceTransactionManager`) handles 500 rows in one transaction on one connection. When a row fails, only that row\'s writes are undone; the other rows still commit or roll back together.',
      },
      {
        id: 'guard',
        text: 'A ledger-posting method is only correct as part of a larger unit of work. Calling it without an active transaction is a programming error and must fail immediately.',
      },
      {
        id: 'outside',
        text: 'A method that renders a large PDF must run without a transaction. If the caller has one, it is set aside for the duration of the call and resumed afterwards, not rejected.',
      },
    ],
    right: [
      { id: 'requires-new', text: '`REQUIRES_NEW`' },
      { id: 'nested', text: '`NESTED`' },
      { id: 'mandatory', text: '`MANDATORY`' },
      { id: 'not-supported', text: '`NOT_SUPPORTED`' },
      { id: 'supports', text: '`SUPPORTS`' },
      { id: 'never', text: '`NEVER`' },
    ],
    pairs: {
      audit: 'requires-new',
      'bad-row': 'nested',
      guard: 'mandatory',
      outside: 'not-supported',
    },
    explanation:
      'Propagation answers one question: what should happen at this method boundary given whether a transaction already exists?\n\n- `REQUIRED` (the default): join the existing transaction, or start one.\n- `REQUIRES_NEW`: suspend the existing transaction and start an independent one on **another connection**. It commits or rolls back on its own, which is what the audit entry needs.\n- `NESTED`: stay in the same physical transaction and connection, but set a **savepoint**. A failure rolls back to the savepoint only; the outer transaction decides the fate of everything else. That is the per-row behaviour of the import.\n- `MANDATORY`: join the existing transaction; throw `IllegalTransactionStateException` if there is none.\n- `NOT_SUPPORTED`: run without a transaction, suspending an existing one.\n- `SUPPORTS`: join if one exists, otherwise run without. It expresses no requirement at all, so it matches nothing here.\n- `NEVER`: throw if a transaction exists. The PDF requirement asks for suspension, not rejection.\n\nTwo details are easy to get wrong. `NESTED` depends on savepoint support in the transaction manager: it works with `DataSourceTransactionManager`, while `JpaTransactionManager` does not allow nested transactions by default, because a savepoint rollback would leave the persistence context out of step with the database. And "suspended" does not mean "released": a suspended transaction keeps its connection and its locks until it is resumed and completed.',
    productionImplications:
      '`REQUIRES_NEW` needs two connections per thread while the inner transaction runs, so a pool of N connections can deadlock itself when N threads are all inside the outer transaction waiting for a second connection. The inner transaction also cannot see uncommitted changes of the outer one, and can block on rows the outer one has locked. `NOT_SUPPORTED` around slow work does not free the caller\'s connection; if the goal is to avoid holding a connection during the slow part, restructure the code so the transaction ends first. Prefer `MANDATORY` on low-level write methods of a ledger or outbox: it turns a missing transaction boundary into an immediate, obvious failure instead of silent partial commits.',
    misconceptions: [
      {
        claim: '`NESTED` and `REQUIRES_NEW` are two ways of getting an independent inner transaction.',
        correction:
          '`REQUIRES_NEW` is a separate physical transaction that stays committed whatever the outer one does. `NESTED` is a savepoint inside the outer transaction: if the outer one rolls back, the nested work is lost too.',
      },
      {
        claim: 'Suspending a transaction returns its connection to the pool.',
        correction:
          'The suspended transaction keeps its connection and locks. The code that runs meanwhile uses a second connection if it touches the database.',
      },
    ],
    modelAnswer:
      'I think about what should happen at the boundary. The audit entry has to survive the caller\'s rollback, so it needs its own physical transaction: requires-new, accepting a second connection. The import wants partial rollback inside one transaction, which is a savepoint, so nested, and I would point out that this works with the JDBC transaction manager but not with JPA by default. The ledger method must never run on its own, so mandatory, which fails fast when no transaction exists. And the PDF rendering should run outside a transaction but tolerate a caller that has one, which is not-supported; never would reject the call instead.',
    followUps: [
      {
        prompt: 'Why does `JpaTransactionManager` refuse `NESTED` by default, and what do you do when you need per-item rollback with JPA?',
        difficulty: 'advanced',
        keyPoints: [
          'A savepoint rollback undoes rows in the database but not the entities already in the persistence context, which would then be flushed again or be inconsistent',
          'Use `REQUIRES_NEW` per item from a non-transactional or outer coordinating method, accepting separate commits',
          'Or process items in separate transactions driven by a loop outside any transaction',
          'Validate before writing so that failures happen before the persistence context is modified',
        ],
      },
      {
        prompt: 'A service with a pool of 10 connections handles 10 concurrent requests, each of which calls a `REQUIRES_NEW` method from inside a transaction. What happens?',
        difficulty: 'advanced',
        keyPoints: [
          'Each request holds one connection for the outer transaction and waits for a second one',
          'All 10 connections are held by outer transactions, so no inner transaction can start: pool-level deadlock',
          'Requests fail only when the pool\'s connection timeout expires',
          'Mitigations: avoid nesting, size the pool for the maximum nesting depth times concurrency, or limit concurrency below the pool size',
        ],
      },
    ],
    prerequisites: ['Declarative transactions', 'Database savepoints', 'Connection pools'],
    versions: [{ tech: 'Spring Framework', range: '5.x to 7.x' }],
    references: [
      {
        title: 'Spring Framework reference: Transaction Propagation',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Using @Transactional',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-transactions-003',
    tags: ['unexpected-rollback', 'rollback-only', 'propagation', 'exception-handling'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'An order that is not saved although the failure was caught',
    prompt:
      'Recording a notification is best effort: an order must be saved even when the notification gateway is down. The code catches the failure, yet `POST /orders` returns an error and no order row exists afterwards.\n\nUsing the code and the log, what explains this?',
    exhibits: [
      {
        id: 'services',
        kind: 'code',
        language: 'java',
        title: 'Two beans',
        code: code`
          @Service
          public class OrderService {

              @Transactional
              public Order place(OrderRequest request) {
                  Order order = orders.save(Order.from(request));
                  try {
                      notifications.record(order);
                  } catch (RuntimeException e) {
                      log.warn("Notification failed for order {}, continuing", order.getId());
                  }
                  return order;
              }
          }

          @Service
          public class NotificationService {

              @Transactional
              public void record(Order order) {
                  outbox.save(Notification.orderPlaced(order));
                  gateway.announce(order);      // throws IllegalStateException when the gateway is down
              }
          }
        `,
      },
      {
        id: 'log',
        kind: 'code',
        language: 'plaintext',
        title: 'Application log (DEBUG for the transaction manager)',
        code: code`
          10:42:07.118 DEBUG JpaTransactionManager : Creating new transaction with name [com.example.shop.OrderService.place]: PROPAGATION_REQUIRED,ISOLATION_DEFAULT
          10:42:07.131 DEBUG JpaTransactionManager : Participating in existing transaction
          10:42:07.164 DEBUG JpaTransactionManager : Participating transaction failed - marking existing transaction as rollback-only
          10:42:07.165 WARN  OrderService          : Notification failed for order 8841, continuing
          10:42:07.166 DEBUG JpaTransactionManager : Global transaction is marked as rollback-only but transactional code requested commit
          10:42:07.166 DEBUG JpaTransactionManager : Initiating transaction rollback
          10:42:07.171 ERROR ApiExceptionHandler   : POST /orders failed
          org.springframework.transaction.UnexpectedRollbackException: Transaction rolled back because it has been marked as rollback-only
        `,
      },
    ],
    options: [
      {
        id: 'separate-tx',
        text: '`record()` ran in a transaction of its own, and when that one rolled back Spring cascaded the rollback to the transaction that had started it.',
        rationale:
          'With the default `REQUIRED` propagation there is no second transaction. The log says so: "Participating in existing transaction". Independent transactions do not cascade rollbacks either.',
      },
      {
        id: 'marked',
        text: 'The exception left `record()` through its proxy, which flagged the single shared transaction as rollback-only. The `catch` in `place()` cannot clear that flag.',
        rationale:
          'Correct. Each proxy applies the rollback rules at its own boundary. The inner interceptor saw a `RuntimeException`, and because it does not own the transaction it marked it rollback-only (10:42:07.164). When `place()` returned normally, the outer interceptor asked for a commit, found the mark, rolled back and threw `UnexpectedRollbackException`.',
      },
      {
        id: 'wrong-type',
        text: 'The gateway failure reached the `OrderService` proxy as an exception type that the `catch` block does not cover, which triggered that proxy\'s rollback rule.',
        rationale:
          'The WARN line shows the `catch` block ran, and `place()` returned normally: the log shows transactional code *requesting commit*. No exception reached the outer proxy from inside the method.',
      },
      {
        id: 'flush',
        text: 'The insert of the order failed when Hibernate flushed at commit time, and Spring reported that failed commit as an unexpected rollback.',
        rationale:
          'A failed flush surfaces as a persistence or data-access exception such as `DataIntegrityViolationException`. Here the transaction was marked at 10:42:07.164, before any commit was attempted.',
      },
    ],
    answer: 'marked',
    explanation:
      'With `REQUIRED`, both methods share **one physical transaction**, but each call still passes through its own transaction interceptor.\n\nWhen `gateway.announce` throws, the exception first crosses the boundary of `NotificationService.record()`. That interceptor applies the default rollback rule (roll back on unchecked exceptions). It did not start the transaction, so it cannot roll it back itself; instead it sets the **rollback-only** flag on the shared transaction and rethrows.\n\n`place()` then catches the exception. From the outer interceptor\'s point of view the method completed normally, so it asks the transaction manager to commit. The manager sees the flag, rolls back, and throws `UnexpectedRollbackException` so that the caller is not misled into believing a commit happened.\n\nA transaction that is marked rollback-only cannot be rescued. The fix is to stop the failure from marking it:\n\n- give the best-effort work its own transaction (`REQUIRES_NEW`), so its rollback concerns only itself;\n- or catch the failure **inside** `record()`, so no exception crosses a transactional boundary;\n- or declare `noRollbackFor` on `record()` for that exception type;\n- or, usually best, take the gateway call out of the transaction altogether and run it after commit (`@TransactionalEventListener` with `AFTER_COMMIT`, or an outbox).',
    productionImplications:
      'The symptom is confusing in production: the business log says "continuing", the client gets a 500, and the data is gone. Search for `UnexpectedRollbackException` and for the DEBUG line "Participating transaction failed". The deeper design issue is a remote call inside a database transaction: the transaction and its connection stay open for as long as the gateway takes, and the outcome of the order depends on an unrelated system. Decide explicitly which work is part of the atomic unit, and move everything else behind the commit.',
    misconceptions: [
      {
        claim: 'If I catch the exception, the transaction is not rolled back.',
        correction:
          'That is true only if the exception has not crossed another transactional proxy on its way to the `catch`. Once an inner `REQUIRED` boundary has seen it, the shared transaction is already marked rollback-only.',
      },
      {
        claim: '`UnexpectedRollbackException` indicates a problem in the database or the connection.',
        correction:
          'It is Spring telling the caller that a commit was requested on a transaction that application code had already condemned. The database did exactly what it was told.',
      },
    ],
    modelAnswer:
      'Both methods use required propagation, so there is one physical transaction but two proxies. The gateway exception leaves record through the notification service\'s proxy first. That interceptor sees a runtime exception, and since it joined the transaction and does not own it, it marks it rollback-only. The outer method then catches the exception and returns normally, so the outer interceptor tries to commit, finds the mark, rolls back and throws UnexpectedRollbackException. Catching came too late. I would move the gateway call out of the transaction, ideally after commit through an event listener or an outbox, or if it has to stay, run it in requires-new or handle the exception inside the inner method.',
    followUps: [
      {
        prompt: 'Suppose `gateway.announce` threw a checked `GatewayException` instead, declared on `record()` and caught in `place()`. What is committed?',
        difficulty: 'advanced',
        keyPoints: [
          'The default rollback rule covers `RuntimeException` and `Error` only, so the inner interceptor does not mark the transaction',
          'The outer method catches the exception and commits',
          'Everything written before the failure is committed, including the outbox row for a notification that was never sent',
          'Rollback behaviour should be an explicit decision: `rollbackFor`, or unchecked domain exceptions',
        ],
      },
      {
        prompt: 'Compare the four ways of keeping the order when the notification fails. Which would you choose here, and why?',
        difficulty: 'expert',
        keyPoints: [
          '`REQUIRES_NEW`: isolates the failure but needs a second connection and still holds the outer transaction open during the remote call',
          'Catching inside `record()` or `noRollbackFor`: keeps one transaction but commits partial inner work unless handled',
          'After-commit listener: no remote call inside the transaction, but the notification is lost if the process dies after commit',
          'Transactional outbox: the intent is committed atomically with the order and delivered at least once by a relay, at the cost of more moving parts and idempotent consumers',
        ],
      },
    ],
    prerequisites: ['Transaction propagation', 'Spring AOP proxies', 'Default rollback rules'],
    versions: [{ tech: 'Spring Framework', range: '5.x to 7.x', note: 'Log messages quoted from AbstractPlatformTransactionManager.' }],
    references: [
      {
        title: 'Spring Framework reference: Transaction Propagation (rollback-only marker and UnexpectedRollbackException)',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Rolling Back a Declarative Transaction',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html',
        kind: 'official',
      },
    ],
    hints: [
      'How many transactions does the log show being created?',
      'Which proxy does the exception pass through before it reaches the `catch` block?',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-transactions-004',
    tags: ['read-only', 'isolation', 'flush-mode', 'read-replica', 'transactional'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'What a read-only transaction does and does not do',
    prompt:
      'A colleague proposes adding `@Transactional(readOnly = true)` at class level to every query service, "for performance and for safety".\n\nThe stack is Spring Boot 3, Hibernate 6 and PostgreSQL. Explain what the flag does at each layer, what it does not guarantee, and how you would decide where to apply it.',
    rubric: [
      { id: 'hint-not-guard', text: 'States that readOnly is a hint passed down through the layers, not an access-control or safety mechanism', weight: 2, level: 'must' },
      { id: 'hibernate-flush', text: 'Explains the Hibernate effect: flush mode becomes manual, so changes to managed entities are not written at commit and are silently lost', weight: 3, level: 'must' },
      { id: 'jdbc-db', text: 'Explains the JDBC effect: `Connection.setReadOnly(true)`, whose meaning depends on driver and database; PostgreSQL runs a READ ONLY transaction that rejects writes', weight: 2, level: 'must' },
      { id: 'still-a-transaction', text: 'Notes that it is still a transaction that holds a connection for the whole method, so it should not wrap remote calls or slow processing', weight: 2, level: 'must' },
      { id: 'memory', text: 'Mentions that entities are loaded read-only, so Hibernate skips dirty checking and need not keep snapshot copies', weight: 2, level: 'senior' },
      { id: 'participation', text: 'Knows that the flag only takes effect where the transaction starts; a method that joins an existing transaction inherits its settings', weight: 2, level: 'senior' },
      { id: 'not-isolation', text: 'Separates readOnly from isolation: a consistent view across several queries needs a snapshot isolation level, not the flag', weight: 2, level: 'senior' },
      { id: 'routing', text: 'Explains replica routing on the read-only flag and its consequence: replication lag and read-your-writes', weight: 2, level: 'staff' },
      { id: 'decision', text: 'Gives a decision rule (multi-query reads of entities yes, single repository calls and long methods no) and proposes measuring instead of applying it everywhere', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Says readOnly prevents writes, without qualification',
      'Says a read-only transaction does not use a database connection or a transaction',
      'Confuses readOnly with an isolation level',
      'Recommends the annotation everywhere without considering connection hold time',
    ],
    explanation:
      'The flag travels through four layers, and each interprets it differently.\n\n**Spring.** The transaction definition is marked read-only and the fact is exposed to the rest of the infrastructure. Spring itself blocks nothing.\n\n**Hibernate (through Spring\'s JPA dialect).** The session\'s flush mode is set to `MANUAL`, so there is no automatic flush before queries or at commit. For a transaction-scoped persistence context, entities are also loaded as read-only: Hibernate does not dirty-check them and does not need the copy of the loaded state. That is the real performance benefit, and it grows with the number of entities loaded. The side effect: a setter call on a managed entity inside such a method is silently dropped.\n\n**JDBC.** Spring calls `Connection.setReadOnly(true)`. The specification calls this a hint. The PostgreSQL driver starts the transaction as `READ ONLY`, and the server then rejects `INSERT`, `UPDATE` and `DELETE`. Other databases and drivers do less or nothing.\n\n**Infrastructure.** A routing `DataSource` can send read-only transactions to a replica. Then every such read is subject to replication lag.\n\nWhat the flag is **not**:\n\n- Not an isolation level. In PostgreSQL at `READ COMMITTED`, each statement in a read-only transaction still sees a newer snapshot than the previous one. A report that must be consistent across queries needs `REPEATABLE READ`.\n- Not free. It opens a transaction and keeps a connection for the whole method.\n- Not effective when joining. A read-only method called inside a read-write transaction simply participates in it, and the reverse is also true: write code called inside a read-only transaction has its writes dropped or rejected.\n\nA sensible rule: use it on service methods that run several queries or load many entities for reading; do not add it around single repository calls, which Spring Data already runs in a read-only transaction; and never wrap remote calls or long computations in it.',
    productionImplications:
      'Typical incidents: an update that "works locally but not in production" because someone added the class-level annotation and a write method inherited it; a pool exhausted by read-only methods that call another service while holding a connection; stale reads after routing read-only transactions to a replica. A class-level `readOnly = true` with method-level `@Transactional` on writers is a common and reasonable convention, but it must be covered by integration tests that commit, because a rolled-back test cannot tell a dropped write from a real one.',
    misconceptions: [
      {
        claim: '`readOnly = true` makes it impossible to modify data in that method.',
        correction:
          'It is a hint. What happens to a write depends on the path: Hibernate may silently skip it, the database may reject it, or it may go through. Enforcement belongs in database privileges.',
      },
      {
        claim: 'A read-only transaction gives a consistent snapshot of the data.',
        correction:
          'Consistency across statements comes from the isolation level. Read-only says only that the transaction does not intend to write.',
      },
    ],
    modelAnswer:
      'Read-only is a hint that each layer interprets, so I would separate the layers. In Spring it marks the transaction definition. With Hibernate, Spring sets the flush mode to manual and loads entities as read-only, so there is no dirty checking and no snapshot copies; that is the genuine performance gain, and it also means a modification to a managed entity is silently not written. At JDBC level it calls setReadOnly on the connection, and what that does depends on the driver; with PostgreSQL the transaction is read-only on the server and writes are rejected.\n\nWhat it does not give me: it is not a security control, it is not an isolation level, and it is still a transaction that holds a connection for the whole method. It also only applies where the transaction begins; a method joining an existing transaction inherits that one\'s settings.\n\nSo I would not apply it blindly. It makes sense on service methods that run several queries or load many entities. It adds nothing around a single Spring Data call, and it is harmful around methods that call other services. And if we ever route read-only transactions to replicas, we take on replication lag, so flows that must read their own writes need to stay on the primary.',
    followUps: [
      {
        prompt: 'A method annotated `@Transactional(isolation = Isolation.SERIALIZABLE)` is called from a method that already runs in a transaction with default isolation. Which isolation level is in force?',
        difficulty: 'advanced',
        keyPoints: [
          'The outer transaction\'s level: isolation is set when a transaction begins, and the inner method only participates',
          'Local isolation, timeout and read-only settings are silently ignored on participation by default',
          '`validateExistingTransaction = true` on the transaction manager turns the mismatch into an exception',
          'If the level matters, the method must define the boundary itself, and serialization failures must be retried from outside the transaction',
        ],
        modelAnswer:
          'The outer one. Isolation is a property of the physical transaction and is fixed when it begins, so a method that joins an existing transaction silently inherits its settings; the same goes for timeout and the read-only flag. If I want the mismatch detected, I can switch on validateExistingTransaction on the transaction manager, which throws instead of ignoring it. If the method really needs serializable, it has to own the transaction boundary, and the caller has to be prepared to retry the whole transaction on a serialization failure, from outside the transactional method.',
      },
      {
        prompt: 'You decide to route read-only transactions to a PostgreSQL replica. How do you implement the routing, and what can go wrong?',
        difficulty: 'expert',
        keyPoints: [
          'The routing decision needs the read-only flag before a connection is fetched, so connection acquisition must be lazy (for example `LazyConnectionDataSourceProxy`, which supports a separate read-only DataSource from Spring Framework 6.1.2)',
          'Replication is asynchronous: a user can write and then not see the write',
          'Mitigations: keep read-after-write flows on the primary, pin a session to the primary for a short time after a write, or wait for the replica to reach a known log position',
          'Monitor replication lag and define behaviour when the replica is far behind or down',
          'Long queries on a replica can be cancelled by recovery conflicts',
        ],
        modelAnswer:
          'For the mechanics I need the decision to be made after Spring knows the transaction is read-only but before a physical connection is taken, so I would put a lazy connection proxy in front of the pools; recent Spring versions let that proxy hold a separate read-only data source, and older ones combine it with a routing data source. The risks are about consistency. Replication is asynchronous, so a user can save something and immediately read a replica that does not have it yet. I would keep flows that read their own writes on the primary, or pin the user to the primary for a short window after a write, or for strict cases wait until the replica has replayed a known log position. Operationally I would alert on replication lag, decide what happens when the replica falls behind or disappears, and remember that long reports on a replica can be cancelled by recovery conflicts.',
      },
    ],
    prerequisites: ['Declarative transactions', 'Persistence context and flushing', 'Isolation levels'],
    versions: [
      { tech: 'Spring Framework', range: '5.1+', note: 'Read-only transactions also set the Hibernate session to default read-only for transaction-scoped persistence contexts.' },
      { tech: 'PostgreSQL', range: '12 to 17', note: 'READ COMMITTED takes a new snapshot per statement.' },
    ],
    references: [
      {
        title: 'Spring Framework reference: Using @Transactional (settings)',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Transaction Propagation (participation ignores local isolation and read-only settings)',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html',
        kind: 'official',
      },
      {
        title: 'Spring Data JPA reference: Transactionality',
        url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 420,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'spring-transactions-005',
    tags: ['rollback-rules', 'checked-exceptions', 'transactional'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'A checked exception leaving a transactional method',
    prompt:
      'Spring Boot 3 with Spring Framework 6.1, default transaction configuration (no `rollbackOn` setting on `@EnableTransactionManagement`, no `rollbackFor` on the annotation). `LedgerUnavailableException` extends `Exception`. `invoices` is a Spring Data JPA repository and `ledger` is another bean.\n\n**Statement:** when `ledger.post(invoice)` throws `LedgerUnavailableException`, the invoice row is rolled back, because `issue()` did not complete normally.',
    exhibits: [
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        code: code`
          @Service
          public class InvoiceService {

              @Transactional
              public Invoice issue(IssueInvoice cmd) throws LedgerUnavailableException {
                  Invoice invoice = invoices.save(Invoice.from(cmd));
                  ledger.post(invoice);          // declares throws LedgerUnavailableException
                  return invoice;
              }
          }
        `,
      },
    ],
    answer: false,
    explanation:
      'By default Spring\'s transaction interceptor rolls back only for **unchecked** exceptions: `RuntimeException` and `Error` and their subclasses. A checked exception that propagates out of a `@Transactional` method leads to a **commit** of everything done so far, and the exception is then rethrown to the caller.\n\nHere the invoice insert is flushed and committed, and the caller receives `LedgerUnavailableException`. The result is an invoice with no ledger posting, which is usually exactly the inconsistency the transaction was meant to prevent.\n\nThe rule is inherited from EJB, where checked exceptions were meant to be business outcomes that do not invalidate the work. Ways to change it:\n\n- `@Transactional(rollbackFor = LedgerUnavailableException.class)` on the method, or `rollbackFor = Exception.class`;\n- since Spring Framework 6.2, `@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)` to roll back on any exception globally;\n- or model such failures as unchecked exceptions.',
    productionImplications:
      'This produces partial writes that look like a bug in the downstream system: rows committed although the operation "failed" and the client got an error. Code reviews should flag checked exceptions thrown from transactional methods without an explicit `rollbackFor`. On Spring Framework 6.2 and later, consider switching the global default to roll back on all exceptions, as its Javadoc recommends unless you rely on commit-on-checked-exception semantics. Integration tests for failure paths must check what was committed, not only which exception came out.',
    misconceptions: [
      {
        claim: 'Any exception that leaves a `@Transactional` method rolls the transaction back.',
        correction:
          'Only unchecked exceptions and errors do by default. Checked exceptions commit unless a rollback rule says otherwise.',
      },
      {
        claim: 'Wrapping the checked exception in a `RuntimeException` somewhere in the call stack makes no difference.',
        correction:
          'It does: the rule is evaluated on the exception that crosses the transactional proxy. An unchecked wrapper triggers the rollback.',
      },
    ],
    modelAnswer:
      'False. Spring\'s default rollback rule covers runtime exceptions and errors only. A checked exception like this one leaves the method, the interceptor commits what was done so far, and then rethrows. So the invoice is committed without its ledger posting. I would add rollbackFor for that exception, or on Spring 6.2 and later switch the global default to roll back on all exceptions, or make the exception unchecked.',
    followUps: [
      {
        prompt: 'You add `rollbackFor = Exception.class`. A teammate then catches `LedgerUnavailableException` inside `ledger.post`, which is itself `@Transactional` with default propagation, logs it and returns normally. What is committed now?',
        difficulty: 'intermediate',
        keyPoints: [
          'If the exception is caught inside `post` before it crosses any transactional proxy, nothing marks the transaction',
          'The invoice and whatever `post` wrote before failing are committed',
          'Rollback rules apply only to exceptions that cross a proxy boundary',
          'Swallowing exceptions inside transactional code needs an explicit decision about partial work',
        ],
      },
    ],
    prerequisites: ['Declarative transactions', 'Checked and unchecked exceptions'],
    versions: [
      { tech: 'Spring Framework', range: '5.x to 7.x', note: 'Default rule: roll back on RuntimeException and Error.' },
      { tech: 'Spring Framework', range: '6.2+', note: '@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS) changes the global default.' },
    ],
    references: [
      {
        title: 'Spring Framework reference: Rolling Back a Declarative Transaction',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework Javadoc: @EnableTransactionManagement (rollbackOn)',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/annotation/EnableTransactionManagement.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-transactions-006',
    tags: ['side-effects', 'transaction-boundary', 'after-commit', 'email'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Confirmation emails for orders that do not exist',
    prompt:
      'Support reports that some customers receive an order confirmation email, but no order exists in the database and the client received an error. `OutOfStockException` is unchecked. `mailer` sends the email synchronously through an SMTP relay.\n\nSelect the line that causes customers to receive emails for orders that were never stored.',
    snippet: {
      language: 'java',
      code: code`
        @Service
        public class OrderPlacement {

            @Transactional
            public OrderId place(PlaceOrder cmd) {
                Customer customer = customers.findById(cmd.customerId()).orElseThrow();
                Order order = orders.save(Order.create(customer, cmd.lines()));
                mailer.sendConfirmation(customer.email(), order.getId());
                inventory.reserve(order);            // throws OutOfStockException
                return order.getId();
            }
        }
      `,
    },
    answer: [8],
    lineNotes: {
      '4': 'The transaction boundary itself is right: saving the order and reserving stock should succeed or fail together.',
      '7': '`save` takes part in the transaction. When the transaction rolls back, the order row disappears with it, which is correct behaviour.',
      '9': 'Throwing when stock is missing is legitimate. It rolls back the order as intended; the problem is that something irreversible already happened.',
    },
    explanation:
      'A database transaction can undo database writes. It cannot undo an email.\n\nThe email is sent on line 8, **inside** the transaction and before its outcome is known. Two later events can still roll the order back:\n\n- `inventory.reserve` throws `OutOfStockException`, an unchecked exception, so the transaction rolls back;\n- even if everything in the method succeeds, the commit itself can fail, for example when the flush at commit violates a constraint or the connection drops.\n\nIn both cases the customer already has a confirmation for an order that does not exist.\n\nThe fix is to perform the side effect only after the commit:\n\n- publish an `OrderPlaced` event and handle it in a `@TransactionalEventListener` (default phase `AFTER_COMMIT`), or register a `TransactionSynchronization` with an `afterCommit` callback;\n- or, if the email must not be lost when the process dies right after the commit, write an outbox row in the same transaction and let a separate process send it.\n\nSending the email synchronously inside the transaction also keeps the transaction and its connection open for as long as the SMTP relay takes.',
    productionImplications:
      'Any irreversible side effect inside a transaction (emails, payment captures, messages to a broker without a transactional outbox, calls to partner APIs) produces these "ghost" effects at a rate equal to the rollback rate, which tends to spike exactly during incidents. Audit transactional methods for remote calls. Choose between after-commit hooks (simple, but at-most-once if the process crashes) and an outbox (at-least-once, needs idempotent consumers) based on whether losing the effect is acceptable.',
    misconceptions: [
      {
        claim: 'Everything done inside a `@Transactional` method is rolled back together on failure.',
        correction:
          'Only work done through transactional resources enlisted in that transaction, normally the database connection, is rolled back. Emails, HTTP calls and most messaging are not.',
      },
      {
        claim: 'Moving the email call to the last line of the method makes it safe.',
        correction:
          'It narrows the window but the commit happens after the method returns, and the commit can still fail. Only an after-commit hook or an outbox ties the email to a successful commit.',
      },
    ],
    modelAnswer:
      'The email on line 8 is sent inside the transaction, before we know whether it commits. The reservation can throw afterwards, which rolls back the order, and even the commit itself can fail, but the email cannot be recalled. I would move the email behind the commit: publish an event and handle it in a transactional event listener in the after-commit phase, or, if losing an email on a crash is not acceptable, write an outbox row in the same transaction and send it from a relay.',
    followUps: [
      {
        prompt: 'You move the email into an `AFTER_COMMIT` transactional event listener. What new failure mode do you accept, and when would you choose an outbox instead?',
        difficulty: 'advanced',
        keyPoints: [
          'If the process crashes or the SMTP call fails after the commit, the email is lost: at-most-once delivery',
          'Retrying inside the listener helps with transient failures but not with crashes',
          'An outbox row committed atomically with the order gives at-least-once delivery through a relay',
          'At-least-once requires deduplication or idempotent sending on the receiving side',
        ],
      },
    ],
    prerequisites: ['Declarative transactions', 'Default rollback rules'],
    versions: [{ tech: 'Spring Framework', range: '5.x to 7.x' }],
    references: [
      {
        title: 'Spring Framework reference: Transaction-bound Events',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework Javadoc: TransactionSynchronization (afterCommit)',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/support/TransactionSynchronization.html',
        kind: 'official',
      },
    ],
    hints: ['Which of these effects can a database rollback not undo?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'spring-transactions-007',
    tags: ['transactional-event-listener', 'after-commit', 'domain-events', 'propagation'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Behaviour of an after-commit event listener',
    prompt:
      'Spring Boot 3, `JpaTransactionManager`. `OrderService.place()` is `@Transactional` and publishes `OrderPlaced` through `ApplicationEventPublisher` after saving the order. The listener below has no `@Transactional` and no `@Async`.\n\nWhich statements are correct? Select all that apply.',
    exhibits: [
      {
        id: 'listener',
        kind: 'code',
        language: 'java',
        code: code`
          @Component
          public class OrderPlacedNotifier {

              @TransactionalEventListener
              public void on(OrderPlaced event) {
                  mailer.sendConfirmation(event.customerEmail(), event.orderId());
                  notificationLog.save(new NotificationLogEntry(event.orderId()));  // Spring Data repository
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'only-after-commit',
        text: 'If the transaction of `place()` rolls back, the listener does not run.',
        rationale:
          'Correct. The default phase is `AFTER_COMMIT`: the event is held until the transaction completes and delivered only if it committed.',
      },
      {
        id: 'no-tx-immediate',
        text: 'If `OrderPlaced` is published from code that runs without an active transaction, the listener runs immediately, like a plain `@EventListener`.',
        rationale:
          'Without a transaction the event is discarded and the listener is not invoked, unless `fallbackExecution = true` is set on the annotation.',
      },
      {
        id: 'log-not-committed',
        text: 'The `notificationLog.save(...)` call may not be committed, because the original transaction has already completed.',
        rationale:
          'Correct. The listener still runs within the resources of the transaction that has already committed. The Javadoc warns that data access code in an after-commit listener still participates in the original transaction, but changes will not be committed. Such writes need their own transaction, for example `@Transactional(propagation = REQUIRES_NEW)` on the listener.',
      },
      {
        id: 'throw-rolls-back',
        text: 'If `sendConfirmation` throws, the order is rolled back, because the listener still runs inside the transaction of `place()`.',
        rationale:
          'By the time the listener runs, the order has been committed. Nothing can roll it back; at most the exception affects what the caller of `place()` sees.',
      },
      {
        id: 'other-thread',
        text: 'The listener runs on a separate thread started after the commit, so `place()` returns to its caller without waiting for the email.',
        rationale:
          'Transactional event listeners run synchronously on the thread that completes the transaction. Asynchronous execution needs `@Async` (or an asynchronous multicaster).',
      },
      {
        id: 'crash-lost',
        text: 'If the process dies after the commit but before the listener has run, the email is never sent.',
        rationale:
          'Correct. The pending event lives only in memory, bound to the transaction on that thread. An after-commit listener gives at-most-once delivery; a transactional outbox is needed for at-least-once.',
      },
    ],
    answer: ['only-after-commit', 'log-not-committed', 'crash-lost'],
    explanation:
      '`@TransactionalEventListener` registers the event with the current transaction instead of delivering it immediately. When the transaction completes, the listener is invoked if the completion matches its phase: `AFTER_COMMIT` by default, or `BEFORE_COMMIT`, `AFTER_ROLLBACK`, `AFTER_COMPLETION`.\n\nConsequences worth knowing:\n\n- **No transaction, no delivery.** If the event is published outside a transaction, it is dropped unless `fallbackExecution = true`. A refactoring that removes a `@Transactional` silently disables the listener.\n- **Same thread, synchronous.** The listener runs on the thread that committed, before control returns from the transactional proxy to the caller of `place()`.\n- **Writes in the listener need their own transaction.** The original transaction has committed, but its resources can still be bound to the thread. A repository call joins that finished transaction and its changes are not committed. Annotate the listener with `@Transactional(propagation = Propagation.REQUIRES_NEW)`. Since Spring Framework 6.1, Spring rejects a plain `@Transactional` (default `REQUIRED`) on a transactional event listener method at start-up, precisely because it cannot work.\n- **In-memory only.** The pending event is not persisted. A crash between commit and delivery loses it, which makes this an at-most-once mechanism.',
    productionImplications:
      'After-commit listeners are a good fit for best-effort side effects: cache eviction, notifications where a rare loss is acceptable, metrics. For effects that must happen, use a transactional outbox. Watch for the "listener silently never runs" failure when an event is published outside a transaction, for example from a scheduled job or a test without a transaction; consider `fallbackExecution` deliberately, not as a reflex. Slow listeners delay the response of the request that published the event, because they run on its thread.',
    misconceptions: [
      {
        claim: 'An after-commit listener is a reliable way to trigger follow-up work.',
        correction:
          'Delivery depends on the process surviving until the listener runs. It is at-most-once; reliable follow-up needs the intent to be stored in the same transaction.',
      },
      {
        claim: 'Repository calls inside an after-commit listener start their own transaction automatically.',
        correction:
          'They join the transaction that is still bound to the thread, which has already committed, so their changes are not committed. Use `REQUIRES_NEW`.',
      },
    ],
    modelAnswer:
      'The listener runs only after a successful commit, so a rollback means no email. If the event is published without a transaction it is dropped unless fallback execution is enabled. It runs synchronously on the committing thread, not in the background. The repository save in the listener is a trap: it joins the transaction that is still bound to the thread but has already committed, so the change is not committed; the listener needs its own transaction with requires-new. An exception there cannot undo the order. And because the pending event is held only in memory, a crash after commit loses it, so for anything that must happen I would use an outbox instead.',
    followUps: [
      {
        prompt: 'You add `@Async` to the listener so that slow SMTP calls do not delay responses. What changes, and what do you need to check?',
        difficulty: 'advanced',
        keyPoints: [
          'The listener runs on an executor thread after the commit; the request no longer waits',
          'No transaction or thread-bound context (security context, MDC) is available on that thread unless propagated',
          'The executor\'s queue is another in-memory buffer: work is lost on shutdown or crash, and an unbounded queue hides overload',
          'Exceptions go to the async uncaught exception handler, so failures must be logged and monitored explicitly',
        ],
      },
    ],
    prerequisites: ['Declarative transactions', 'Application events', 'Transaction propagation'],
    versions: [
      { tech: 'Spring Framework', range: '6.1+', note: 'A @Transactional listener method must declare REQUIRES_NEW, or NOT_SUPPORTED to run without a transaction; plain REQUIRED is rejected at start-up.' },
    ],
    references: [
      {
        title: 'Spring Framework reference: Transaction-bound Events',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework Javadoc: @TransactionalEventListener',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/event/TransactionalEventListener.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework 6.1 Release Notes',
        url: 'https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-6.1-Release-Notes',
        kind: 'official',
      },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '95c73e7e8583f06c', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Spring Framework reference, transaction-bound events.' },
  },
  {
    id: 'spring-transactions-008',
    tags: ['commit-sequence', 'transaction-synchronization', 'flush', 'transactional-event-listener'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'What happens between a transactional method returning and the connection going back',
    prompt:
      'A `@Transactional` method (Spring Boot 3, `JpaTransactionManager`, HikariCP, open-in-view disabled) modifies a managed entity and publishes an event. One listener uses `@TransactionalEventListener(phase = BEFORE_COMMIT)`, another uses the default `AFTER_COMMIT` phase. No query runs after the entity is modified, so nothing has been flushed yet.\n\nPut the events in the order in which they happen once the method body returns normally.',
    items: [
      { id: 'return', text: 'The method body returns normally to the transaction interceptor, which asks the transaction manager to commit.' },
      { id: 'before-commit', text: 'The `BEFORE_COMMIT` listener runs.' },
      { id: 'flush', text: 'Hibernate flushes the persistence context and sends the `UPDATE` to the database.' },
      { id: 'commit', text: 'The database commits the transaction.' },
      { id: 'after-commit', text: 'The `AFTER_COMMIT` listener runs.' },
      { id: 'release', text: 'The `EntityManager` is closed and the JDBC connection is returned to the pool.' },
    ],
    order: ['return', 'before-commit', 'flush', 'commit', 'after-commit', 'release'],
    explanation:
      '`AbstractPlatformTransactionManager` drives the commit through a fixed sequence of callbacks:\n\n1. The interceptor sees a normal return and calls `commit`.\n2. **`beforeCommit`** synchronizations run, which is where `BEFORE_COMMIT` listeners are invoked. The transaction is still fully open, so the listener can read and write within it, and an exception thrown here rolls the transaction back.\n3. `beforeCompletion` callbacks run.\n4. **`doCommit`**: `JpaTransactionManager` commits the JPA `EntityTransaction`, and Hibernate flushes pending changes as part of that commit, then the JDBC connection commits.\n5. **After-commit and after-completion** callbacks run, which is where `AFTER_COMMIT` listeners are invoked. The data is durable, but the transaction\'s resources are still bound to the thread.\n6. **Cleanup**: resources are unbound, the transaction-scoped `EntityManager` is closed and the connection goes back to the pool.\n\nTwo practical consequences follow. A `BEFORE_COMMIT` listener is the right place for work that must be atomic with the transaction, such as writing an outbox row, because its changes are flushed by the commit that follows. And an `AFTER_COMMIT` listener still holds the connection while it runs, so a slow listener extends the connection hold time of every request.',
    productionImplications:
      'Slow after-commit work (HTTP calls, emails) keeps a pool connection checked out even though the data is already committed; under load this shows up as pool exhaustion with an idle database. Measure connection usage time, not only transaction time. Validation that must be able to veto the commit belongs in a before-commit hook or the method itself, never after the commit.',
    misconceptions: [
      {
        claim: 'The connection is returned to the pool as soon as the database commits.',
        correction:
          'After-commit and after-completion callbacks run before the transaction manager cleans up and releases the connection.',
      },
      {
        claim: 'A `BEFORE_COMMIT` listener runs after Hibernate has flushed, so it cannot add changes to the transaction.',
        correction:
          'With no earlier flush, `BEFORE_COMMIT` callbacks run before the commit-time flush, and changes they make in the same transaction are flushed and committed with it.',
      },
    ],
    modelAnswer:
      'The method returns and the interceptor asks the transaction manager to commit. First the before-commit synchronizations run, so the before-commit listener runs while the transaction is still open. Then the JPA transaction commits, and Hibernate flushes the pending update as part of that, followed by the database commit. Then the after-commit callbacks, including the after-commit listener. Only after that does cleanup close the EntityManager and give the connection back. So slow work in an after-commit listener still occupies a pool connection.',
    followUps: [
      {
        prompt: 'An exception is thrown in the `BEFORE_COMMIT` listener. In the `AFTER_COMMIT` listener instead? What does the caller see in each case, and what is in the database?',
        difficulty: 'advanced',
        keyPoints: [
          'Before commit: the exception propagates to the commit caller and the transaction rolls back; nothing is stored',
          'After commit: the data is already committed and cannot be rolled back',
          'Whether the caller sees an after-commit exception depends on the callback type: afterCommit exceptions propagate, afterCompletion exceptions are only logged',
          'Design after-commit work so that its failure is handled inside the listener and never confused with a failed business operation',
        ],
      },
    ],
    prerequisites: ['Declarative transactions', 'Persistence context and flushing', 'Connection pools'],
    versions: [{ tech: 'Spring Framework', range: '5.x to 7.x' }, { tech: 'Hibernate ORM', range: '6.x and 7.x' }],
    references: [
      {
        title: 'Spring Framework Javadoc: TransactionSynchronization',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/support/TransactionSynchronization.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Transaction-bound Events',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html',
        kind: 'official',
      },
      {
        title: 'Hibernate ORM 6.6 User Guide: Flushing (AUTO flush on commit)',
        url: 'https://docs.hibernate.org/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#flushing',
        kind: 'official',
      },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-transactions-009',
    tags: ['isolation', 'repeatable-read', 'serialization-failure', 'retry', 'postgresql'],
    difficulty: 'expert',
    format: 'concurrency-issue',
    interaction: 'single',
    title: 'Two concurrent withdrawals at REPEATABLE READ',
    prompt:
      'Spring Boot 3, Hibernate 6, PostgreSQL 17. `Account` has no `@Version` field. The balance of account 7 is 100. Two requests call `withdraw(7, 70)` at the same time; both transactions read the account before either of them has written anything. Transaction A reaches commit first.\n\nWhat happens to transaction B?',
    exhibits: [
      {
        id: 'service',
        kind: 'code',
        language: 'java',
        code: code`
          @Transactional(isolation = Isolation.REPEATABLE_READ)
          public void withdraw(long accountId, BigDecimal amount) {
              Account account = accounts.findById(accountId).orElseThrow();
              if (account.getBalance().compareTo(amount) < 0) {
                  throw new InsufficientFundsException(accountId);
              }
              account.setBalance(account.getBalance().subtract(amount));
          }   // UPDATE account SET balance = ? WHERE id = ? is flushed at commit
        `,
      },
    ],
    options: [
      {
        id: 'lost-update',
        text: 'B\'s `UPDATE` waits for A, then writes balance 30 and commits; one withdrawal is lost.',
        rationale:
          'That is what happens at PostgreSQL\'s default `READ COMMITTED`, where the waiting update proceeds against the newly committed row. At `REPEATABLE READ` PostgreSQL refuses to update a row that changed after B\'s snapshot was taken.',
      },
      {
        id: 'recheck',
        text: 'B\'s `UPDATE` waits for A, after which Hibernate re-reads the row and B fails the balance check with `InsufficientFundsException`.',
        rationale:
          'Neither Hibernate nor PostgreSQL re-runs application logic. The balance check already ran against B\'s snapshot; there is no automatic re-read.',
      },
      {
        id: 'serialization',
        text: 'B\'s `UPDATE` waits for A, then fails with a serialization error; the whole method must be retried in a new transaction.',
        rationale:
          'Correct. At `REPEATABLE READ`, an update to a row modified by a transaction that committed after B\'s snapshot raises "could not serialize access due to concurrent update" (SQLSTATE 40001). Only a retry of the entire transaction with a fresh snapshot can succeed or correctly fail the balance check.',
      },
      {
        id: 'deadlock',
        text: 'A and B deadlock on the account row, and PostgreSQL aborts one of them after `deadlock_timeout`.',
        rationale:
          'A deadlock needs a cycle of waits. B waits for A\'s row lock, but A waits for nothing from B and simply commits.',
      },
      {
        id: 'select-blocks',
        text: 'B blocks already in `findById` until A commits, because A has read the row at `REPEATABLE READ`.',
        rationale:
          'Plain `SELECT`s in PostgreSQL take no row locks and never block writers or readers. The prompt also says both reads happened before any write.',
      },
    ],
    answer: 'serialization',
    explanation:
      'Both transactions read balance 100 and decide that a withdrawal of 70 is allowed. The decision is made in Java, so the database only sees `UPDATE account SET balance = 30 WHERE id = 7` from each.\n\n- A flushes and commits first.\n- B\'s `UPDATE` finds the row locked by A and waits. When A commits, PostgreSQL checks whether the row B wants to update is still the version visible in B\'s snapshot. At `REPEATABLE READ` it is not, so B fails with `ERROR: could not serialize access due to concurrent update` (SQLSTATE 40001) and must roll back.\n\nAt `READ COMMITTED` the same code would let B overwrite the row with 30 and commit: a lost update, and money withdrawn twice.\n\nThe error is the database telling you to **retry the whole transaction**. That has consequences for Spring code:\n\n- The retry must wrap the `@Transactional` boundary from outside, so each attempt gets a new transaction, a new snapshot and a fresh persistence context. A retry loop inside `withdraw` cannot work: the transaction is already aborted.\n- Retry only on serialization failures and deadlocks, with a small bounded number of attempts and backoff.\n- On retry, B reads balance 30 and correctly throws `InsufficientFundsException`.\n\nAlternatives with different trade-offs: a `@Version` column (optimistic locking, which also detects the conflict at `READ COMMITTED`), `SELECT ... FOR UPDATE` via a pessimistic lock (B waits and then reads 30), or a single conditional statement `UPDATE ... SET balance = balance - ? WHERE id = ? AND balance >= ?`.',
    productionImplications:
      'Raising the isolation level without adding a retry turns silent data corruption into user-facing errors under contention, which is better but not finished. Make retry logic explicit and observable: count serialization failures as a metric, because a rising rate signals contention hot spots. Keep these transactions short; the longer they run, the more conflicts they cause. Never retry non-idempotent side effects that happened inside the failed attempt, which is another reason to keep remote calls out of transactions.',
    misconceptions: [
      {
        claim: 'At `REPEATABLE READ` concurrent updates simply queue up behind each other.',
        correction:
          'In PostgreSQL the second updater waits, and if the first commits, the second fails with a serialization error instead of proceeding.',
      },
      {
        claim: 'A retry annotation on the transactional method itself handles serialization failures.',
        correction:
          'It works only if the retry advice wraps the transactional advice, so that each attempt starts a new transaction. A retry inside the same transaction cannot recover an aborted transaction.',
      },
    ],
    modelAnswer:
      'B\'s update blocks on A\'s row lock, and when A commits, PostgreSQL sees that the row changed after B\'s snapshot. At repeatable read that is a serialization failure, SQLSTATE 40001, and B rolls back. That is the database preventing the lost update we would get at read committed, where B would have written 30 as well. The application has to retry the whole transaction, from outside the transactional boundary, so it gets a fresh snapshot; on the retry it reads 30 and throws insufficient funds. I would bound the retries and monitor the failure rate, or avoid the read-modify-write altogether with a conditional update or a version column.',
    followUps: [
      {
        prompt: 'Compare three fixes for this method: `REPEATABLE READ` with retry, a pessimistic `SELECT ... FOR UPDATE`, and a single conditional `UPDATE`. When would you choose each?',
        difficulty: 'expert',
        keyPoints: [
          'Retry at higher isolation: no blocking on reads, but wasted work and retries under contention',
          'Pessimistic lock: B waits and then sees the committed balance; simple semantics, but lock waits and deadlock risk if several rows are locked in different orders',
          'Conditional update: one statement, no read-modify-write race, check the affected row count; works at READ COMMITTED but only for logic expressible in SQL',
          'Choice depends on contention level, how complex the invariant is, and whether other rows are involved',
        ],
        modelAnswer:
          'For a single balance the conditional update is hard to beat: one statement that subtracts only if the balance suffices, and I check the affected row count; there is no race and it works at read committed. If the decision needs logic that cannot be expressed in SQL, I choose by contention. With low contention, repeatable read or a version column plus a bounded retry is cheap and never blocks readers. With high contention on the same rows, retries waste work, so a pessimistic lock is better: the second transaction waits and then sees the committed balance, as long as I lock rows in a consistent order and set a lock timeout.',
      },
    ],
    prerequisites: ['Isolation levels', 'MVCC snapshots', 'Declarative transactions'],
    versions: [
      { tech: 'PostgreSQL', range: '16 to 18', note: 'REPEATABLE READ raises a serialization failure on concurrent update of the same row.' },
      { tech: 'Spring Framework', range: '6.x and 7.x' },
    ],
    references: [
      {
        title: 'PostgreSQL 17 documentation: Transaction Isolation (Repeatable Read Isolation Level)',
        url: 'https://www.postgresql.org/docs/17/transaction-iso.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 17 documentation: Serialization Failure Handling',
        url: 'https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Using @Transactional (isolation attribute)',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html',
        kind: 'official',
      },
    ],
    hints: ['What does PostgreSQL do when a `REPEATABLE READ` transaction tries to update a row that another transaction changed and committed after the snapshot?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'spring-transactions-010',
    tags: ['propagation', 'partial-failure', 'rollback-only', 'outbox', 'connection-pool'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'Designing the transaction boundaries of a checkout',
    prompt:
      'A Spring Boot 4 service with Spring Data JPA (`JpaTransactionManager`) on PostgreSQL places orders. One call to `CheckoutService.placeOrder` must:\n\n1. insert the order and reserve stock, both or neither;\n2. record every attempt in an audit table, including attempts that fail;\n3. credit loyalty points, whose failure must not fail the order;\n4. send a confirmation email;\n5. publish an `OrderPlaced` event to Kafka.\n\nToday everything runs in one `@Transactional` method. The loyalty credit is a `@Transactional` method of another bean that writes a points row and calls the loyalty provider\'s HTTP API, called inside a `try/catch`; the audit write is a `REQUIRES_NEW` method of the same class; the email and the event are sent at the end of the method. In production you see `UnexpectedRollbackException` when the loyalty service fails, emails for orders that do not exist, and connection timeouts under load.\n\nDesign the boundaries: the propagation and rollback rules for each step, where the email and the event go, what happens when each step fails, and what this costs in connections.',
    rubric: [
      { id: 'core-boundary', text: 'Keeps the order and the stock reservation in one transaction that starts at the public service method, called through the proxy', weight: 2, level: 'must' },
      { id: 'rollback-only', text: 'Explains the UnexpectedRollbackException: the loyalty method joins the transaction (REQUIRED), its exception marks the whole transaction rollback-only, and catching it does not undo the mark', weight: 3, level: 'must' },
      { id: 'loyalty-fix', text: 'Isolates the loyalty credit correctly: a separate transaction after the order commits, or an asynchronous step driven by the event (NESTED is not available with JpaTransactionManager by default)', weight: 3, level: 'must' },
      { id: 'timeouts', text: 'Attributes today\'s connection timeouts to the SMTP, Kafka and loyalty HTTP calls made while the order transaction holds its connection; the self-invoked REQUIRES_NEW audit takes no second connection', weight: 3, level: 'must' },
      { id: 'side-effects', text: 'Moves the email and the event out of the transaction body: an after-commit listener at least, an outbox written in the order transaction where loss is unacceptable', weight: 3, level: 'must' },
      { id: 'audit-new', text: 'Writes the audit record in a REQUIRES_NEW transaction on another bean (or outside the order transaction), knowing it commits even when the order rolls back', weight: 2, level: 'senior' },
      { id: 'self-invocation', text: 'Spots that the audit method in the same class is self-invoked, so its REQUIRES_NEW is ignored and the audit row rolls back or commits with the order', weight: 2, level: 'senior' },
      { id: 'pool', text: 'Explains the cost of the fix: the audit on its own bean with REQUIRES_NEW suspends the order transaction but keeps its connection, so each request will need two; with the pool not larger than the concurrent threads, requests can wait on each other until timeout, unless the audit is written after the order transaction', weight: 2, level: 'senior' },
      { id: 'failure-matrix', text: 'Gives the outcome of each step\'s failure, and makes retried steps idempotent (loyalty credit keyed by order id, event consumers deduplicating)', weight: 2, level: 'staff' },
      { id: 'jpa-nested', text: 'Notes why NESTED and noRollbackFor are weak here: JpaTransactionManager disallows NESTED by default because a savepoint does not roll back the persistence context, and after a database error PostgreSQL has aborted the whole transaction (or JPA has marked it rollback-only)', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Says catching the exception of a REQUIRED method lets the outer transaction commit',
      'Publishes to Kafka inside the transaction and assumes it is rolled back with the database',
      'Uses REQUIRES_NEW for every step without considering connections or the independent commit',
      'Expects a REQUIRES_NEW or NESTED method called on this to start its own transaction',
      'Blames the self-invoked REQUIRES_NEW audit for today\'s timeouts, although it takes no second connection',
    ],
    explanation:
      '**The core.** Order and stock reservation share an invariant, so they share one transaction: `REQUIRED` on the public `placeOrder`, entered through the proxy.\n\n**Loyalty credit.** Today it joins the order transaction. When it throws, its transaction interceptor marks the shared transaction rollback-only; `placeOrder` catches the exception and returns, Spring tries to commit, rolls back instead and throws `UnexpectedRollbackException`. The order is lost although the code "handled" the failure. `NESTED` is not the answer here: `JpaTransactionManager` refuses it by default, because rolling back to a savepoint does not roll back the persistence context. Credit loyalty after the order commits instead, either in its own transaction from an after-commit listener or from a consumer of `OrderPlaced`, keyed by order id so a retry cannot credit twice.\n\n**Audit of every attempt.** It must survive the rollback of the order, so it needs its own transaction: `REQUIRES_NEW` on another bean, or a write after the order transaction ends. In the same class it is self-invoked, so the annotation is ignored and the audit row shares the order\'s fate. A `REQUIRES_NEW` row also commits when the outer transaction later rolls back, which is right for an audit and wrong for business data.\n\n**Email and event.** Sent inside the method, they leave before the commit, which can still fail: emails for orders that do not exist. An `@TransactionalEventListener(phase = AFTER_COMMIT)` sends only after the commit, but the send is lost if the process dies between commit and send. For the event, an outbox row written in the order transaction and relayed afterwards gives at-least-once delivery; consumers then deduplicate. The email can usually be driven by the same event.\n\n**Connections today.** The self-invoked audit takes no second connection; it runs in the order transaction. The timeouts come from what the transaction holds its connection across: the loyalty provider\'s HTTP call, the SMTP send and the Kafka send all run before the commit, so each slow or failing remote call keeps a pooled connection busy, and under load the pool runs dry. Moving those calls after the commit fixes most of it.\n\n**Connections after the fix.** A `REQUIRES_NEW` audit on its own bean suspends the order transaction but does not release its connection; the audit transaction takes a second one. With a pool of size N and N concurrent checkouts, every request holds one connection and waits for another until the pool times out. Spring\'s documentation asks for a pool larger than the number of concurrent threads by at least one when using `REQUIRES_NEW`; writing the audit after the order transaction avoids the second connection altogether.\n\n**Failure of each step.** Order or stock fails: everything rolls back, the audit row stays, no event. Loyalty fails: the order commits, the credit is retried. Email or broker unavailable: the order is committed, the outbox relay retries later.\n\nVerified behaviour (Spring Boot 4.2.0, Spring Framework 7.1.0, H2; docs/verification/part7d/spring-tx-propagation): a caught `REQUIRED` failure ended in `UnexpectedRollbackException` with no rows; `REQUIRES_NEW` and `NESTED` failures left the outer row committed; a successful `REQUIRES_NEW` row survived the outer rollback while a `NESTED` one did not; a self-invoked `REQUIRES_NEW` ran in the outer transaction; `REQUIRES_NEW` with a pool of one failed after 1,037 ms with `CannotCreateTransactionException` caused by `SQLTransientConnectionException`.',
    productionImplications:
      'These designs fail quietly: orders lost behind a caught exception, audits that vanish with the rollback, emails for orders that do not exist, and pool exhaustion that looks like database slowness. Integration tests that commit against a real database, plus a pool sized from the propagation in use, catch most of it before production.',
    misconceptions: [
      {
        claim: 'Catching the exception of an inner @Transactional method saves the outer transaction.',
        correction: 'With REQUIRED the inner method shares the physical transaction; its failure marks it rollback-only and the commit becomes a rollback with UnexpectedRollbackException.',
      },
      {
        claim: 'REQUIRES_NEW is free: the outer transaction is paused.',
        correction: 'The outer transaction keeps its connection while the inner one takes another, so each call needs two connections at once.',
      },
    ],
    modelAnswer:
      'I would start from the invariant: the order and the stock reservation must succeed or fail together, so they form one REQUIRED transaction at the public service method. Everything else is designed around that commit.\n\nThe UnexpectedRollbackException comes from the loyalty call. It joins the order transaction, its failure marks the transaction rollback-only, and catching the exception does not clear the mark, so Spring rolls back at commit and tells us. I would take loyalty out of the order transaction: credit it after commit, from the OrderPlaced event, keyed by order id so retries are safe. NESTED is not an option with the JPA transaction manager by default, and the loyalty HTTP call should not hold the order transaction open anyway.\n\nThe timeouts are not caused by the audit: it is self-invoked, so its REQUIRES_NEW is ignored and it uses the order\'s connection. They come from the loyalty HTTP call, the email and the Kafka send, all made while the order transaction holds its connection. The audit row must survive a failed order, so it does need its own transaction: REQUIRES_NEW on a separate bean. That fix costs a second connection per request while the first is held, so either the pool must be larger than the number of request threads, or I write the audit after the order transaction ends.\n\nThe email and the event must not leave before the commit. I would write an outbox row in the order transaction and let a relay publish OrderPlaced; the email and the loyalty credit consume it. Then an order failure leaves only the audit, a loyalty or email failure is retried without touching the order, and a broker outage only delays the event.',
    followUps: [
      {
        prompt: 'The team proposes `@Transactional(noRollbackFor = LoyaltyException.class)` on the loyalty method instead of your redesign. Does it fix the lost orders, and what does it leave unsolved?',
        difficulty: 'expert',
        keyPoints: [
          'The rule applies where the exception passes through a transactional method, so the participating method no longer marks the transaction rollback-only for that exception and the order commits',
          'Any partial writes the loyalty method made before failing are committed with the order',
          'Other exceptions from the loyalty call still mark the transaction rollback-only',
          'The loyalty service still runs inside the order transaction: its latency and locks extend the order transaction, and a retry is still needed',
          'If the failure was a database error, PostgreSQL has already aborted the transaction (and a JPA PersistenceException marks it rollback-only), so the commit still rolls back whatever the rule says',
        ],
        modelAnswer:
          'It stops this exception from marking the shared transaction rollback-only, so the order would commit. But the loyalty method has run inside the order transaction, so whatever it wrote before failing commits as well, which may be half a credit. Any other exception type still causes the same UnexpectedRollbackException, and if the failure was a SQL error, PostgreSQL has already aborted the transaction, or JPA has marked it rollback-only, so the order is lost anyway. And the loyalty call still sits inside the order transaction, holding its connection and locks for as long as loyalty takes. So it treats the symptom; separating the steps fixes the design.',
      },
      {
        prompt: 'Why can the after-commit listener lose the event while the outbox cannot, and what does the outbox cost in return?',
        difficulty: 'expert',
        keyPoints: [
          'The listener runs after the commit in the same process; a crash or broker error between commit and send loses the event, and there is no record to retry from',
          'The outbox row commits atomically with the order, so the event exists whenever the order exists',
          'Costs: a relay (polling or change data capture), delivery at least once so consumers must deduplicate, extra latency and a table to clean up',
          'Ordering per aggregate must be preserved by the relay, for example by publishing in outbox order with the order id as key',
        ],
        modelAnswer:
          'The listener runs after the commit, in memory. If the process dies or the broker rejects the send at that moment, the order exists and the event never will, and nothing records that it is missing. The outbox writes the event as a row in the same transaction as the order, so the two exist together, and a relay publishes it later and retries until the broker accepts it. The price is a relay to run, events delivered at least once so consumers must deduplicate, some latency, and a table to clean up; ordering per order also has to be kept by keying and publishing in outbox order.',
      },
    ],
    prerequisites: ['Declarative transactions and proxies', 'Propagation behaviours', 'Transactional outbox'],
    versions: [
      { tech: 'Spring Framework', range: '6.x to 7.x', note: 'Recorded on 7.1.0 (Spring Boot 4.2.0) with JdbcTransactionManager and HikariCP 7.1.0.' },
    ],
    references: [
      {
        title: 'Spring Framework reference: Transaction Propagation',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Using @Transactional (proxy mode and self-invocation)',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework Javadoc: JpaTransactionManager (nested transactions)',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/orm/jpa/JpaTransactionManager.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the Hibernate 7 user guide, the Spring Framework 7 transaction docs and PostgreSQL 17 docs; both Maven experiments (Hibernate 7.4, Spring Boot 4.2, H2) were re-run and matched the records. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'f03736645bdc8232',
    },
  },
])
