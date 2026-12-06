import { defineConcepts } from '@/content/define'

export default defineConcepts('rabbitmq', [
  {
    id: 'concept-rabbitmq-confirm-unroutable',
    subtopic: 'routing-topology',
    front: 'A publisher gets a positive confirm, yet the message is in no queue. How?',
    back: 'A confirm means the broker has handled the message. If no binding matches, the broker confirms and discards it. To see unroutable messages, publish with `mandatory=true` and handle `basic.return`, or configure an alternate exchange on the exchange.',
    tags: ['publisher-confirms', 'unroutable-messages'],
  },
  {
    id: 'concept-rabbitmq-prefetch-window',
    subtopic: 'reliability',
    front: 'What does `basic.qos(20)` limit, and what happens to deliveries that are never settled?',
    back: 'It limits a consumer to 20 unacknowledged deliveries. A delivery that is neither acked nor rejected keeps its slot until the channel closes (or, where it applies, the 30-minute delivery acknowledgement timeout fires). Leak 20 of them and the broker sends nothing more, while the consumer still looks connected.',
    tags: ['prefetch', 'consumer-acknowledgements'],
  },
  {
    id: 'concept-rabbitmq-ttl-head-of-queue',
    subtopic: 'reliability',
    front: 'Why does per-message TTL in a single wait queue not give exponential backoff?',
    back: 'A message expires, and is dead-lettered, only when it reaches the head of its queue. A 5-second message behind a 5-minute one waits five minutes. Use one wait queue per delay, each with a queue-level TTL and a dead-letter exchange pointing back to the work exchange.',
    tags: ['message-ttl', 'dead-letter-exchange', 'delayed-retry'],
  },
  {
    id: 'concept-rabbitmq-queue-versus-log',
    subtopic: 'messaging-models',
    front: 'What is the core difference between consuming from a queue and consuming from a log?',
    back: 'A queue tracks every message and deletes it when it is acknowledged: per-message acks and retries, but no replay and no history for a queue bound later. A log (Kafka topic, RabbitMQ stream) retains records by policy and each reader keeps an offset: replay and many independent readers, but progress is one position per partition.',
    tags: ['queue-vs-log', 'replay'],
  },
])
