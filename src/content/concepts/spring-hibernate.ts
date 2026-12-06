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
])
