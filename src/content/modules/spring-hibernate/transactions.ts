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
])
