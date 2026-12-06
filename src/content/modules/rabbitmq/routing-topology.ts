import { defineQuestions } from '@/content/define'

export default defineQuestions('rabbitmq', 'routing-topology', [
  {
    id: 'rabbitmq-routing-001',
    tags: ['exchange-types', 'direct-exchange', 'topic-exchange', 'fanout-exchange', 'headers-exchange', 'default-exchange'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Picking an exchange for a routing requirement',
    prompt:
      'Each requirement on the left is met most simply by one kind of exchange on the right. Match them. One entry on the right is not used.',
    left: [
      {
        id: 'broadcast',
        text: 'Every `order.placed` event must reach the billing, shipping and analytics queues, and any queue bound later, without the publisher knowing who listens. The routing key plays no part.',
      },
      {
        id: 'exact',
        text: 'Export workers for PDF, CSV and XLSX each have a queue. A job published with routing key `pdf` must reach only the queue bound with exactly `pdf`.',
      },
      {
        id: 'pattern',
        text: 'One queue wants everything about EU shipments (`shipment.eu.delayed`, `shipment.eu.lost`). Another wants delayed shipments from any region (`shipment.us.delayed`, `shipment.eu.delayed`).',
      },
      {
        id: 'attributes',
        text: 'Routing depends on two message attributes that are not in the routing key, `tenant=acme` and `priority=high`. A queue should receive a message only when both match.',
      },
      {
        id: 'by-queue-name',
        text: 'A script publishes with an empty exchange name and routing key `invoice.render`, and expects the message in the queue named `invoice.render`, although nobody created a binding for it.',
      },
    ],
    right: [
      { id: 'fanout', text: 'Fanout exchange' },
      { id: 'direct', text: 'Direct exchange' },
      { id: 'topic', text: 'Topic exchange' },
      { id: 'headers', text: 'Headers exchange with `x-match=all`' },
      { id: 'default', text: 'The default exchange' },
      { id: 'dead-letter', text: 'Dead-letter exchange' },
    ],
    pairs: {
      broadcast: 'fanout',
      exact: 'direct',
      pattern: 'topic',
      attributes: 'headers',
      'by-queue-name': 'default',
    },
    explanation:
      'A publisher never sends to a queue. It sends to an **exchange** with a routing key, and the exchange type decides how bindings are evaluated.\n\n- **Fanout** copies every message to every bound queue and ignores the routing key. Adding a consumer group is just binding another queue.\n- **Direct** delivers to the queues whose binding key **equals** the routing key. Several queues may be bound with the same key; each gets a copy.\n- **Topic** treats keys as dot-separated words and matches binding patterns with `*` (exactly one word) and `#` (zero or more words): `shipment.eu.*` and `shipment.*.delayed` express the two subscriptions.\n- **Headers** ignores the routing key and matches on message headers. `x-match=all` requires every listed header to match, `x-match=any` at least one.\n- The **default exchange** is a pre-declared direct exchange with an empty name. Every queue is bound to it automatically with its own name as binding key, which is what makes "publish to a queue by name" appear to work.\n\nA dead-letter exchange is not a type. It is an ordinary exchange that a queue is configured to republish rejected or expired messages to.',
    productionImplications:
      'Prefer the simplest type that expresses the requirement: fanout and direct routing are cheap and obvious, topic routing costs a little more per message and invites key formats that drift, and headers exchanges are the least used and least understood. Decide the routing key structure for a topic exchange early and document it, because bindings in many services will depend on the position of each word. Avoid publishing through the default exchange from application code: it couples the publisher to a queue name and removes the option of adding a second subscriber without changing the publisher.',
    misconceptions: [
      {
        claim: 'Publishing with an empty exchange name sends the message straight to a queue.',
        correction: 'It goes through the default exchange, a direct exchange to which every queue is bound by its name.',
      },
      {
        claim: 'A direct exchange delivers each message to one queue.',
        correction: 'It delivers a copy to every queue whose binding key equals the routing key. One consumer per message is a property of a queue with competing consumers, not of the exchange.',
      },
    ],
    modelAnswer:
      'Publishers send to an exchange and the exchange type decides the routing. If everyone bound should get a copy and the key is irrelevant, that is fanout. If a queue should get messages whose key equals its binding key, direct. If subscriptions are patterns over a dotted key, like everything for one region or one event type across regions, topic, with star for one word and hash for zero or more. If routing depends on message headers and not the key, a headers exchange with x-match all or any. And publishing with an empty exchange name is the default exchange, a built-in direct exchange where every queue is bound under its own name.',
    followUps: [
      {
        prompt: 'When would you bind one exchange to another instead of binding queues directly?',
        difficulty: 'intermediate',
        keyPoints: [
          'To layer routing: for example a fanout for all events feeding a topic exchange per consumer domain',
          'To let a consuming team own its own exchange and bindings without changing the publisher',
          'To tap traffic for auditing by binding an extra exchange',
          'Routing cost and complexity grow, so keep the graph shallow',
        ],
      },
      {
        prompt: 'Several services publish to one topic exchange. How do you keep the routing key scheme from breaking consumers over time?',
        difficulty: 'advanced',
        keyPoints: [
          'Fix the meaning and position of each word (for example domain.entity.event.region) and treat it as a versioned contract',
          'Only append new words at the end; consumers that must tolerate extension bind with a trailing #',
          'Detect unroutable messages with the mandatory flag or an alternate exchange',
          'Manage exchanges and bindings declaratively and review changes like schema changes',
        ],
      },
    ],
    prerequisites: ['Exchanges, queues and bindings'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'AMQP 0-9-1 exchange types; unchanged across versions.' }],
    references: [
      { title: 'RabbitMQ documentation: Exchanges', url: 'https://www.rabbitmq.com/docs/exchanges', kind: 'official' },
      { title: 'RabbitMQ tutorials: AMQP 0-9-1 Model Explained', url: 'https://www.rabbitmq.com/tutorials/amqp-concepts', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'rabbitmq-routing-002',
    tags: ['topic-exchange', 'routing-key', 'wildcards', 'bindings'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Which bindings match a four-word routing key',
    prompt:
      'Six queues are bound to the topic exchange `payments.events`, each with the single binding key shown. A message is published with routing key\n\n`payments.eu.card.failed`\n\nWhich queues receive it? Select all that apply.',
    options: [
      {
        id: 'star-middle',
        text: '`q.alerts`, bound with `payments.*.failed`',
        rationale:
          'No. `*` stands for exactly one word. Between `payments` and `failed` the key has two words, `eu` and `card`.',
      },
      {
        id: 'hash-tail',
        text: '`q.audit`, bound with `payments.#`',
        rationale: 'Yes. `#` matches zero or more words, here `eu.card.failed`.',
      },
      {
        id: 'three-words',
        text: '`q.eu`, bound with `*.eu.*`',
        rationale:
          'No. This pattern matches keys of exactly three words. The routing key has four.',
      },
      {
        id: 'hash-head',
        text: '`q.failures`, bound with `#.failed`',
        rationale: 'Yes. `#` may appear at the start and absorbs `payments.eu.card`.',
      },
      {
        id: 'hash-zero',
        text: '`q.card-failures`, bound with `payments.eu.card.failed.#`',
        rationale:
          'Yes. `#` also matches zero words, so the pattern matches the four-word key itself as well as longer keys that start with it.',
      },
      {
        id: 'star-tail',
        text: '`q.eu-payments`, bound with `payments.eu.*`',
        rationale:
          'No. The trailing `*` covers one word, so this matches `payments.eu.card` but not a key with a fourth word.',
      },
    ],
    answer: ['hash-tail', 'hash-head', 'hash-zero'],
    explanation:
      'A topic exchange splits routing keys and binding keys into words at the dots and compares them word by word.\n\n- `*` matches **exactly one** word.\n- `#` matches **zero or more** words.\n- Everything else must be equal.\n\nApplied to `payments.eu.card.failed` (four words):\n\n- `payments.*.failed` needs three words: no.\n- `payments.#`: `#` takes `eu.card.failed`: yes.\n- `*.eu.*` needs three words: no.\n- `#.failed`: `#` takes `payments.eu.card`: yes.\n- `payments.eu.card.failed.#`: `#` takes nothing: yes.\n- `payments.eu.*` needs three words: no.\n\nTwo details follow from the rules. A binding of just `#` receives everything, which makes a topic exchange behave like a fanout for that queue. A binding without wildcards behaves like a direct binding. If a queue has several bindings that match the same message, it still receives the message once.',
    productionImplications:
      'The usual production mistake is using `*` where `#` was meant, or the reverse, and discovering it when a publisher adds a word to the key: bindings with `*` in a fixed position silently stop matching. Because unmatched messages are dropped by default, that failure is quiet. Publish with the mandatory flag or configure an alternate exchange so unroutable messages are visible, and test bindings against real example keys in CI. Keep key formats stable and extend them only at the end.',
    misconceptions: [
      {
        claim: '`*` matches any number of words.',
        correction: 'It matches exactly one word. `#` is the wildcard for zero or more.',
      },
      {
        claim: '`#` needs at least one word to match.',
        correction: 'It matches zero words too: `audit.#` matches the key `audit`.',
      },
      {
        claim: 'A queue with two matching bindings on one exchange receives the message twice.',
        correction: 'The exchange routes a message to each matching queue once, however many of its bindings match.',
      },
    ],
    modelAnswer:
      'Topic matching is word by word on the dots. Star is exactly one word, hash is zero or more. The key has four words. Payments dot star dot failed only covers three, so no. Payments dot hash matches. Star dot eu dot star is three words, no. Hash dot failed matches, because hash can lead and swallow the first three. The full key followed by dot hash also matches, since hash can be empty. And payments dot eu dot star stops at three words, so no. So audit, failures and card-failures get it.',
    followUps: [
      {
        prompt: 'The publisher starts appending a card scheme, producing keys like `payments.eu.card.failed.visa`. Which of the six bindings change their result?',
        difficulty: 'intermediate',
        keyPoints: [
          'payments.# still matches',
          '#.failed no longer matches, because the last word is now the scheme',
          'payments.eu.card.failed.# still matches',
          'The three star-based bindings still do not match',
          'Lesson: appending words is only safe for consumers that bound with a trailing #',
        ],
      },
      {
        prompt: 'How does a topic exchange compare with a direct exchange in cost, and when does that matter?',
        difficulty: 'advanced',
        keyPoints: [
          'Direct routing is a lookup by exact key; topic routing matches the key against a structure of binding patterns',
          'Topic routing cost grows with the number and shape of bindings, especially many bindings with wildcards',
          'It matters at very high publish rates or with tens of thousands of bindings',
          'Using a topic exchange with only literal keys is fine but gives up nothing a direct exchange would not do more cheaply',
        ],
      },
    ],
    prerequisites: ['Exchanges and bindings', 'Routing keys'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Topic exchange matching rules are part of AMQP 0-9-1 and unchanged.' }],
    references: [
      { title: 'RabbitMQ tutorial 5: Topics', url: 'https://www.rabbitmq.com/tutorials/tutorial-five-java', kind: 'official' },
      { title: 'RabbitMQ documentation: Exchanges (Topic)', url: 'https://www.rabbitmq.com/docs/exchanges', kind: 'official' },
    ],
    hints: ['Count the words in the routing key first.', 'One wildcard can match nothing at all.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'rabbitmq-routing-003',
    tags: ['unroutable-messages', 'mandatory-flag', 'alternate-exchange', 'publisher-confirms'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Confirmed publishes and an empty queue',
    prompt:
      'A billing service publishes to the topic exchange `billing.events` with routing key `invoice.created`. It uses publisher confirms and waits for each one; the `mandatory` flag is not set and the exchange has no alternate exchange.\n\nDuring a refactoring, the only binding was changed from `invoice.*` to `invoices.*`. Since then the publisher reports every message as confirmed, its publish and confirm rates are normal and it has seen no negative acknowledgements. The consumer queue stays empty.\n\nWhat happened to the messages?',
    options: [
      {
        id: 'confirmed-and-dropped',
        text: 'The broker confirmed them and then discarded them, because a message that matches no binding is still confirmed.',
        rationale:
          'Correct. A confirm means the broker has taken responsibility for the message, and for an unroutable, non-mandatory message with no alternate exchange that responsibility is to discard it. The publisher receives `basic.ack` either way.',
      },
      {
        id: 'held-by-exchange',
        text: 'The exchange is holding them. They will be delivered to the queue once a matching binding is created again.',
        rationale:
          'Exchanges do not store messages. Routing happens once, at publish time, against the bindings that exist at that moment.',
      },
      {
        id: 'dead-lettered',
        text: 'They were dead-lettered. They can be recovered from the dead-letter exchange that is configured for `billing.events`.',
        rationale:
          'Dead-lettering is a queue feature: it applies to messages that were in a queue and were rejected, expired or pushed out. A message that never reached a queue cannot be dead-lettered. The exchange-level counterpart is the alternate exchange, which is not configured here.',
      },
      {
        id: 'nack-swallowed',
        text: 'The broker answered each publish with a negative acknowledgement, which the client library converted into a successful confirm.',
        rationale:
          '`basic.nack` to a publisher signals an internal broker failure to handle the message. An unroutable message is not such a failure and is acknowledged positively.',
      },
    ],
    answer: 'confirmed-and-dropped',
    explanation:
      'Publisher confirms and routability are separate concerns.\n\nA **confirm** tells the publisher that the broker has dealt with the message. For a message routed to durable queues that means it has been persisted (and, for quorum queues, replicated to a majority). For a message that routes to **no queue**, the broker confirms as soon as the exchange has determined that there is no destination. The message is then discarded, unless one of two mechanisms is in place:\n\n- The **mandatory flag** on the publish. An unroutable mandatory message is sent back to the publisher with `basic.return` (which arrives before the `basic.ack`), and the publisher must have a return handler to notice.\n- An **alternate exchange** on the exchange. Unroutable messages are republished to it, typically a fanout exchange with a catch-all queue. With an alternate exchange the message counts as routed, so no return is issued.\n\nIn the scenario neither is configured. `invoice.created` does not match `invoices.*`, so every message was confirmed and dropped. Nothing in the publisher metrics can show that.',
    productionImplications:
      'Bindings usually live in a different repository or service from the publisher, so a broken binding is a silent data-loss path for any publisher that relies on confirms alone. For messages that matter, combine confirms with either `mandatory=true` and a return handler that alerts and stores the message, or an alternate exchange with a monitored queue; the alternate exchange is preferable when the publisher cannot do anything useful with a return. The broker also exposes a counter of unroutable messages that were dropped or returned, which deserves an alert at any value above zero. Deploy topology changes so that the new binding exists before the old one is removed.',
    misconceptions: [
      {
        claim: 'A publisher confirm means the message is in a queue.',
        correction: 'It means the broker has handled the message. If no binding matched, handling it meant discarding it.',
      },
      {
        claim: 'Unroutable messages go to the dead-letter exchange.',
        correction: 'Dead-lettering applies to messages leaving a queue. Unroutable messages are covered by the mandatory flag or an alternate exchange.',
      },
      {
        claim: 'Setting `mandatory` makes the broker reject the publish.',
        correction: 'The broker returns the message with `basic.return` and still sends a positive confirm. Without a return handler the publisher notices nothing.',
      },
    ],
    modelAnswer:
      'They were confirmed and thrown away. A confirm only says the broker took responsibility for the message. If the exchange finds no matching binding, the broker confirms it right away and, since mandatory is off and there is no alternate exchange, drops it. The binding now says invoices dot star and the key is invoice dot created, so nothing matches. To make this visible I would either publish with the mandatory flag and handle returns, or put an alternate exchange with a monitored catch-all queue on the exchange, and alert on the unroutable message counter. And I would change bindings add-first, remove-later.',
    followUps: [
      {
        prompt: 'When would you choose the mandatory flag and when an alternate exchange?',
        difficulty: 'advanced',
        keyPoints: [
          'Mandatory puts the decision in the publisher: it needs a return handler and something sensible to do, such as fail the request or store the message',
          'An alternate exchange is configured on the broker, covers every publisher of that exchange and keeps the messages for inspection or replay',
          'With an alternate exchange configured, mandatory messages are considered routed and are not returned',
          'The default exchange cannot have an alternate exchange',
        ],
      },
      {
        prompt: 'The binding is correct again, but the queue has a length limit and is full. Does the publisher find out, and how?',
        difficulty: 'expert',
        keyPoints: [
          'With the default overflow behaviour (drop-head) the oldest messages are dropped or dead-lettered and the publisher is still confirmed',
          'With overflow set to reject-publish the broker sends basic.nack for the new message, which the publisher sees through confirms',
          'Neither case produces basic.return, because the message was routable',
          'So confirms plus mandatory still need the right overflow policy to surface a full queue',
        ],
      },
    ],
    prerequisites: ['Exchanges and bindings', 'Publisher confirms'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Behaviour of confirms for unroutable messages is unchanged across these versions.' }],
    references: [
      { title: 'RabbitMQ documentation: Consumer Acknowledgements and Publisher Confirms', url: 'https://www.rabbitmq.com/docs/confirms', kind: 'official' },
      { title: 'RabbitMQ documentation: Publishers (unroutable message handling)', url: 'https://www.rabbitmq.com/docs/publishers', kind: 'official' },
      { title: 'RabbitMQ documentation: Alternate Exchanges', url: 'https://www.rabbitmq.com/docs/ae', kind: 'official' },
    ],
    hints: ['Does the routing key match the new binding key?', 'What exactly does the broker promise when it confirms a publish?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
