import { defineConcepts } from '@/content/define'

export default defineConcepts('spring-hibernate', [
  {
    id: 'concept-spring-self-invocation',
    subtopic: 'transactions',
    front: 'Why is `@Transactional` ignored when a method is called from another method of the same bean?',
    back: 'Spring applies it through a proxy. A call on `this` goes straight to the target object and never passes the transaction interceptor. Fix: move the method to another bean, or use `TransactionTemplate`.',
    tags: ['transactional', 'aop-proxy'],
  },
  {
    id: 'concept-spring-rollback-rules',
    subtopic: 'transactions',
    front: 'Which exceptions roll back a Spring `@Transactional` method by default?',
    back: 'Unchecked exceptions (`RuntimeException` and `Error`). Checked exceptions commit unless `rollbackFor` says otherwise. An exception that is caught inside the method never reaches the interceptor, so nothing rolls back.',
    tags: ['transactional', 'rollback'],
  },
  {
    id: 'concept-spring-autoconfig-backoff',
    subtopic: 'container-proxies',
    front: 'How does a Spring Boot starter give you a working bean, and why does defining your own bean of that type replace it?',
    back: 'A starter only brings dependencies. Auto-configuration classes on the classpath (listed in `META-INF/spring/...AutoConfiguration.imports`) declare beans guarded by conditions such as `@ConditionalOnClass` and `@ConditionalOnMissingBean`. They are evaluated after your own configuration, so if you defined the bean, the condition fails and the default backs off. Run with `--debug` to see the condition report.',
    tags: ['auto-configuration', 'starters', 'conditional-beans'],
  },
  {
    id: 'concept-spring-dirty-checking',
    subtopic: 'jpa-persistence',
    front: 'Why is a changed entity written to the database without any call to `save()`?',
    back: 'A managed entity belongs to a persistence context, which remembers the state it was loaded with. At flush time Hibernate compares current state with that snapshot and issues an `UPDATE` for every difference. This works only for managed entities inside an active transaction; a detached object is just a Java object.',
    tags: ['dirty-checking', 'persistence-context', 'entity-lifecycle'],
  },
  {
    id: 'concept-spring-flush-vs-commit',
    subtopic: 'jpa-persistence',
    front: 'What is the difference between flush and commit in JPA?',
    back: 'Flush sends the pending SQL to the database inside the current transaction: other transactions do not see it yet, and it can still be rolled back. Commit ends the transaction and makes the changes durable and visible. Hibernate flushes automatically before commit and before queries that could be affected, which is why a constraint violation can surface at a query or at the end of the method, far from the line that caused it.',
    tags: ['flush', 'commit', 'persistence-context'],
  },
  {
    id: 'concept-spring-filter-interceptor-aop',
    subtopic: 'web-cloud',
    front: 'Servlet `Filter`, `HandlerInterceptor` or AOP advice: what does each one know?',
    back: 'A filter sees the raw request and response for everything the container serves and can wrap or replace them. An interceptor runs inside `DispatcherServlet` and also knows which handler method was chosen. AOP advice wraps a bean method and knows its arguments and return value, but nothing about HTTP. Pick the outermost layer that has the information you need.',
    tags: ['servlet-filter', 'handler-interceptor', 'aop'],
  },
])
