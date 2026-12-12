import { code, defineLessons } from '../define'

/**
 * REQUIRED, REQUIRES_NEW and NESTED compared under partial failure. Every outcome quoted below
 * was recorded with Spring Boot 4.2.0 (Spring Framework 7.1.0, HikariCP 7.1.0), H2 and JDK 21
 * (docs/verification/part7d/spring-tx-propagation/run-output.txt).
 */
export default defineLessons([
  {
    id: 'spring-transaction-propagation-and-partial-failure',
    title: 'Propagation under partial failure: REQUIRED, REQUIRES_NEW and NESTED',
    objectives: [
      { concept: 'spring-transaction-boundaries', objective: 'sptx-predict-behaviour' },
      { concept: 'spring-transaction-boundaries', objective: 'sptx-diagnose-boundaries' },
      { concept: 'spring-transaction-boundaries', objective: 'sptx-events-and-brokers' },
    ],
    level: 3,
    prerequisites: ['transaction-acid'],
    minutes: 55,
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
        title: 'Quick check: REQUIRES_NEW from the same bean',
        items: [{ kind: 'question', id: 'spring-transactions-001' }],
      },
      {
        id: 'three-modes',
        type: 'explanation',
        title: 'One physical transaction, a second one, or a savepoint',
        depths: {
          refresher: [
            '- **REQUIRED** (default): join the current transaction, or start one. Inner and outer share one physical transaction; an inner failure marks it **rollback-only**, and the outer commit then rolls back and throws `UnexpectedRollbackException`.',
            '- **REQUIRES_NEW**: suspend the current transaction and start an independent one on **another connection**. It commits or rolls back on its own, even if the outer one later rolls back.',
            '- **NESTED**: one physical transaction with a **savepoint**. An inner failure rolls back to the savepoint; an outer failure rolls back everything, including the inner work. JDBC transaction managers only.',
            '- Propagation applies only to calls that pass **through the proxy**. A call on `this` ignores the annotation.',
            '- `REQUIRES_NEW` holds two connections per call: size the pool above the number of concurrent threads, or avoid it.',
          ].join('\n'),
          foundational: [
            'Spring separates **logical** transaction scopes (one per `@Transactional` method that is entered) from **physical** transactions (one per database connection in a transaction). Propagation decides how the two map.',
            '',
            '**REQUIRED** maps every scope to the same physical transaction. That is what you want for one business operation split across beans. The catch is failure: when an inner `REQUIRED` method throws an exception that its rollback rules cover, the interceptor around it cannot roll back a transaction it did not start, so it marks the shared transaction rollback-only. If the outer method catches the exception and returns normally, Spring is asked to commit a transaction that must roll back; it rolls back and throws `UnexpectedRollbackException`, so the caller is never told that something committed when it did not. A checked exception, by default, marks nothing: both writes commit.',
            '',
            '**REQUIRES_NEW** maps the inner scope to a new physical transaction. The outer transaction is suspended, but its connection stays bound to it, and the inner transaction takes a second connection from the pool. The inner transaction commits or rolls back independently: its failure leaves the outer transaction untouched, and its success survives an outer rollback.',
            '',
            '**NESTED** keeps one physical transaction and sets a savepoint when the inner scope starts. An inner failure rolls back to the savepoint and the outer transaction carries on; an inner success just releases the savepoint, so a later outer rollback removes the inner work too.',
          ].join('\n'),
          mechanism: [
            '**Rollback-only is a flag on the physical transaction.** The participating scope sets it; catching the exception does not clear it. `AbstractPlatformTransactionManager` checks the flag at commit and throws `UnexpectedRollbackException` when the outer scope did not ask for the rollback itself (unless `globalRollbackOnParticipationFailure` is turned off, which lets the outer code decide, at its own risk).',
            '',
            '**REQUIRES_NEW suspends, it does not release.** The suspended transaction\'s resources are unbound from the thread and rebound after the inner transaction completes. The connection is not returned to the pool meanwhile. With a pool of N and N concurrent requests that each hold an outer transaction and ask for an inner one, every request waits for a connection that only another waiting request can free: the requests fail when the pool\'s connection timeout expires. Spring\'s documentation asks for a pool larger than the number of concurrent threads by at least one.',
            '',
            '**NESTED needs savepoints.** `DataSourceTransactionManager` (and `JdbcTransactionManager`) implement it with JDBC savepoints. `JpaTransactionManager` supports savepoints only for JDBC code and disallows nested transactions by default, because rolling back to a savepoint does not roll back the `EntityManager`: managed entities would keep state the database no longer has. JTA managers usually do not support it at all.',
            '',
            '**PostgreSQL aborts on error; H2 does not.** The recorded runs throw Java exceptions after successful writes on H2, which keeps a transaction usable after a failed statement. On PostgreSQL, a failed SQL statement aborts the whole transaction: every later statement fails until the transaction ends or rolls back to a savepoint. `NESTED` survives such an error, because Spring rolls back to its savepoint. A `REQUIRED` participant does not, even with `globalRollbackOnParticipationFailure` turned off or a `noRollbackFor` rule: the database has already given up on the transaction.',
            '',
            '**Self-invocation.** In the default proxy mode, the transaction interceptor lives in a proxy around the bean. `this.method()` calls the target directly, so its `@Transactional` attributes are never read: no new transaction, no savepoint, and no rollback-only marking when it throws. Move the method to another bean, or use AspectJ weaving.',
          ].join('\n'),
          production: [
            '- **Audit and failure records** are the classic legitimate `REQUIRES_NEW`: they must survive the rollback of the work they describe. Put the method on its own bean and count the second connection in the pool size.',
            '- **"Optional" steps inside a business transaction** (loyalty points, notifications) should not be `REQUIRED` participants: their failure dooms the whole transaction. Run them after commit, from an event, or behind a savepoint on JDBC.',
            '- **Side effects** (email, messages, HTTP calls) do not roll back. Send them after commit at least, or write them to an outbox in the same transaction when they must not be lost.',
            '- **Diagnose** with the transaction manager\'s DEBUG log: "Participating in existing transaction", "Suspending current transaction", "Creating nested transaction" and "Global transaction is marked as rollback-only" tell you which mode ran.',
          ].join('\n'),
        },
        simplifications: [
          'SUPPORTS, NOT_SUPPORTED, MANDATORY and NEVER are left out; spring-transactions-002 contrasts them.',
          'Reactive transactions and JTA are not covered.',
        ],
      },
      {
        id: 'comparison',
        type: 'diagram',
        title: 'The three modes side by side',
        purpose: 'Compare the columns, not the rows: the modes differ in what survives an inner failure, what survives an outer failure, and how many connections a call holds.',
        exhibit: {
          id: 'propagation-comparison',
          kind: 'table',
          title: 'Outcomes recorded with Spring Framework 7.1.0 and H2 (outer writes one row, inner writes one row); cells marked "not run" follow from the definition',
          columns: ['Inner propagation', 'Inner throws, outer catches', 'Inner succeeds, outer throws', 'Connections held during the inner call'],
          rows: [
            ['REQUIRED, unchecked exception', 'UnexpectedRollbackException at commit; no rows', 'Both rows rolled back (not run)', '1'],
            ['REQUIRED, checked exception', 'Outer commits; both rows, including the failed inner write', 'Both rows rolled back (not run)', '1'],
            ['REQUIRES_NEW', 'Outer commits; outer row only', 'Inner row committed, outer rolled back', '2'],
            ['NESTED (JDBC)', 'Rolled back to savepoint; outer row only', 'Both rows rolled back', '1'],
            ['REQUIRES_NEW called on this', 'No new transaction: both rows committed, the "failed" inner write included', 'Both rows rolled back (not run)', '1'],
          ],
          caption: 'The last row is not a propagation mode: it is what happens when the proxy is bypassed.',
        },
        alt: 'A table comparing inner propagation modes. REQUIRED with an unchecked exception that the outer method catches ends with UnexpectedRollbackException and no rows; if the inner call succeeds and the outer throws, both rows roll back (not run; it follows from the shared transaction); one connection. REQUIRED with a checked exception: the outer commits both rows; an outer failure would roll back both (not run). REQUIRES_NEW: an inner failure leaves the outer row committed; an inner success survives the outer rollback; two connections are held. NESTED on JDBC: an inner failure rolls back to the savepoint and the outer row commits; an outer failure rolls back both; one connection. A REQUIRES_NEW method called on this starts no transaction, so both rows commit even though the inner method threw.',
      },
      {
        id: 'recorded-experiment',
        type: 'worked-example',
        title: 'Worked example: predicting each run from the transaction manager log',
        problem:
          'An `Outer` bean writes a row, calls an `Inner` bean that writes a row and may throw, and catches what it throws. For each propagation of the inner method, predict the exception the caller sees and the rows that are committed. Then check against the recorded run.',
        assumptions: [
          'Spring Boot 4.2.0 with JdbcTransactionManager, HikariCP and an in-memory H2 database; Inner is a separate bean, so calls pass through its proxy.',
          'Outer methods are @Transactional with the default REQUIRED propagation.',
        ],
        steps: [
          {
            text: 'Inner is `REQUIRED` and throws `IllegalStateException`; Outer catches it.',
            why: 'Shows rollback-only marking: the inner scope cannot roll back alone, so it poisons the shared transaction.',
            state: 'Log: "Participating in existing transaction", "Participating transaction failed - marking existing transaction as rollback-only", then at commit "Global transaction is marked as rollback-only but transactional code requested commit". Caller: `UnexpectedRollbackException: Transaction rolled back because it has been marked as rollback-only`. Rows: none.',
            code: {
              language: 'java',
              code: code`
                @Transactional
                public void catchRequired() {
                    write("outer");
                    try {
                        inner.requiredThenFail("inner REQUIRED");   // @Transactional(REQUIRED)
                    } catch (RuntimeException e) {
                        // rollback-only is already set; catching does not clear it
                    }
                }
              `,
            },
          },
          {
            text: 'Inner is `REQUIRES_NEW` and throws; Outer catches it.',
            why: 'The inner transaction is independent, so only it rolls back; the log shows a second connection.',
            state: 'Log: "Suspending current transaction, creating new transaction", "Acquired Connection [... conn1 ...]", inner wrote with 2 active connections, inner rollback, "Resuming suspended transaction", outer commit. Caller: normal return. Rows: [outer].',
            learnerCompletes: true,
          },
          {
            text: 'Inner is `NESTED` and throws; Outer catches it.',
            why: 'Same visible result as REQUIRES_NEW, but on one connection and one physical transaction.',
            state: 'Log: "Creating nested transaction", inner wrote with 1 active connection, "Rolling back transaction to savepoint", outer commit. Rows: [outer].',
            learnerCompletes: true,
          },
          {
            text: 'Inner succeeds, then Outer throws: once with `REQUIRES_NEW`, once with `NESTED`.',
            why: 'This is where the two differ: an independent commit survives the outer failure; a savepoint does not.',
            state: 'REQUIRES_NEW: inner committed on conn1, outer rolled back; rows: [inner REQUIRES_NEW, succeeded]. NESTED: "Releasing transaction savepoint", then outer rollback; rows: [].',
          },
          {
            text: 'Outer calls its own `REQUIRES_NEW` method on `this`, which throws; Outer catches it. Then: Inner `REQUIRES_NEW` with a pool of one connection.',
            why: 'The first shows the proxy bypass; the second shows the second connection becoming a wait.',
            state: 'Self-invocation: no transaction log for the inner method, which ran in "Outer.selfInvocation" with 1 connection; rows: [outer, self-invoked REQUIRES_NEW]. Pool of one, connectionTimeout 1000 ms: after 1,037 ms `CannotCreateTransactionException: Could not open JDBC Connection for transaction`, caused by `SQLTransientConnectionException: one - Connection is not available, request timed out after 1032ms (total=1, active=1, idle=0, waiting=0)`.',
          },
        ],
        result:
          'Choose by what must survive what. REQUIRED when the steps are one invariant; REQUIRES_NEW when the inner work must outlive an outer failure and you can afford the second connection; NESTED when an inner step may fail and be retried or skipped inside one JDBC transaction. Whatever the mode, it only applies through the proxy.',
        incorrectApproach: {
          approach: 'Wrapping the inner call in try/catch to make an optional step "not fail the order" while the step stays REQUIRED.',
          whyItFails: 'The inner interceptor has already marked the shared transaction rollback-only before the exception reaches the catch block. The outer commit becomes a rollback and an UnexpectedRollbackException, as step 1 shows.',
        },
      },
      {
        id: 'guided-caught-failure',
        type: 'guided',
        title: 'Guided practice: an order that is not saved',
        item: { kind: 'question', id: 'spring-transactions-003' },
        support: 'Find the propagation of the method that throws, then ask whether it can roll back on its own. Step 1 of the worked example is the same mechanism.',
      },
      {
        id: 'design',
        type: 'application',
        title: 'Apply: design the boundaries of a checkout',
        item: { kind: 'question', id: 'spring-transactions-010' },
      },
      {
        id: 'summary',
        type: 'summary',
        title: 'Summary',
        points: [
          'REQUIRED shares one physical transaction; an inner failure marks it rollback-only and a caught exception ends in UnexpectedRollbackException.',
          'REQUIRES_NEW commits or rolls back independently, survives an outer rollback, and holds a second connection while the first stays bound.',
          'NESTED uses a savepoint on one connection: inner failures roll back alone, outer failures roll back everything; JDBC transaction managers only, not cleanly with JPA.',
          'Calls on this bypass the proxy, so propagation, rollback rules and rollback-only marking do not apply.',
          'Size the pool above the concurrent threads when REQUIRES_NEW is used, or move the independent work outside the outer transaction.',
          'Side effects belong after the commit or in an outbox written in the same transaction.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'design'] },
    resources: [
      { kind: 'primer', id: 'spring-hibernate/transactions' },
      { kind: 'primer', id: 'spring-hibernate/container-proxies' },
      { kind: 'incident', id: 'incident-hikari-pool-exhaustion' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Hibernate 7 user guide, the Spring Framework 7 transaction docs and PostgreSQL 17 docs; both Maven experiments (Hibernate 7.4, Spring Boot 4.2, H2) were re-run and matched the records. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'f6bf3e43ff187e8f',
    },
  },
])
