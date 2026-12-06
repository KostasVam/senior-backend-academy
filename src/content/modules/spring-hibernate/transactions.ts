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
    versions: [{ tech: 'Spring Framework', range: '5.x and 6.x', note: 'Applies to the default proxy mode.' }],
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
])
