import { code, defineQuestions } from '@/content/define'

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
  {
    id: 'rabbitmq-routing-004',
    tags: ['exchange-to-exchange-bindings', 'bindings', 'topic-exchange', 'fanout-exchange'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'One queue reachable through two routing paths',
    prompt:
      'The topic exchange `events.x` has two bindings:\n\n- the queue `q.ops` is bound to it with the binding key `order.#`;\n- the fanout exchange `copy.x` is bound to it with `#`, and `q.ops` is also bound to `copy.x`.\n\nA publisher sends one message to `events.x` with routing key `order.created`.\n\nStatement: **`q.ops` receives the message twice, once through its direct binding and once through `copy.x`.**',
    answer: false,
    explanation:
      'The statement is false. When a message is published, RabbitMQ computes the **set** of destination queues by following every matching binding, including exchange-to-exchange bindings, and then enqueues the message once in each queue of that set. The RabbitMQ documentation on exchange-to-exchange bindings says that whatever the topology, each queue receives exactly one copy of the message, and that cycles are detected and eliminated during delivery.\n\nHere both paths match: `order.#` matches `order.created`, and `#` sends the message on to `copy.x`, which fans it out to `q.ops`. Both paths end in the same queue, so the queue appears once in the destination set and receives one copy.\n\nThe same rule covers simpler cases: a queue with two matching bindings on one exchange also receives a single copy. Duplicates in a queue come from publishers that publish twice, or from redelivery after a missing acknowledgement, not from overlapping routes.',
    productionImplications:
      'Overlapping routes are safe in terms of duplication, so a team can add a "tap" exchange for auditing or migration without making consumers see doubles. The catch is the opposite case: a consumer that needs two copies, for example two independent processing steps, must use two queues, because a second route to the same queue does nothing. When debugging duplicate messages, look at publisher retries (republish after a lost confirm) and consumer redeliveries first; overlapping bindings are not a cause.',
    misconceptions: [
      {
        claim: 'Every matching binding produces one copy of the message in the queue.',
        correction: 'Routing produces a set of queues. A queue reached through several bindings or exchange-to-exchange paths is in the set once and receives one copy.',
      },
      {
        claim: 'Exchange-to-exchange bindings that form a cycle make messages loop for ever.',
        correction: 'The broker detects cycles during routing and does not follow them again.',
      },
    ],
    modelAnswer:
      'False. Routing in RabbitMQ produces a set of destination queues: the broker follows every matching binding, including bindings from one exchange to another, collects the queues it reaches, and enqueues the message once per queue. q.ops is reached twice, through order.# and through the fanout, but it is still one queue in the set, so it gets one copy. If I really wanted two copies for two kinds of processing I would need two queues.',
    followUps: [
      {
        prompt: 'If overlapping bindings cannot cause duplicates, where do duplicate messages in a queue usually come from?',
        difficulty: 'intermediate',
        keyPoints: [
          'The publisher republishes after a confirm was lost or timed out, although the broker had the message',
          'The broker redelivers after a consumer died or its channel closed before the acknowledgement arrived',
          'Application-level retries that publish a new copy, for example a retry loop through dead-letter exchanges that is combined with an extra publish',
          'Consumers must therefore be idempotent regardless of topology',
        ],
      },
    ],
    prerequisites: ['Exchanges and bindings', 'Topic and fanout exchanges'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Exchange-to-exchange bindings are a RabbitMQ extension to AMQP 0-9-1.' }],
    references: [
      { title: 'RabbitMQ documentation: Exchange to Exchange Bindings', url: 'https://www.rabbitmq.com/docs/e2e', kind: 'official' },
      { title: 'RabbitMQ documentation: Exchanges', url: 'https://www.rabbitmq.com/docs/exchanges', kind: 'official' },
    ],
    estimatedSeconds: 50,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'rabbitmq-routing-005',
    tags: ['topic-exchange', 'alternate-exchange', 'bindings', 'unroutable-messages', 'topology-declaration'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Declaring an order-events topology with a catch-all for strays',
    prompt:
      'Order events are published to `orders.x` with routing keys of the form `order.<event>.<region>`, for example `order.created.eu` or `order.cancelled.us`. Other teams sometimes publish other events, such as `refund.created.eu`, to the same exchange by mistake.\n\nComplete the declarations (RabbitMQ Java client) so that:\n\n- `eu-fulfilment` receives every order event for region `eu`, and nothing else;\n- `order-audit` receives every order event, including keys that may gain extra words at the end later;\n- any message that matches **no** binding of `orders.x` ends up in `orders.unrouted` instead of being dropped.',
    template: {
      language: 'java',
      code: code`
        Map<String, Object> exchangeArgs = Map.of("{{ae-arg}}", "orders.unrouted.x");
        channel.exchangeDeclare("orders.x", "{{type}}", true, false, exchangeArgs);

        channel.exchangeDeclare("orders.unrouted.x", "fanout", true);
        channel.queueDeclare("orders.unrouted", true, false, false, Map.of("x-queue-type", "quorum"));
        channel.queueBind("orders.unrouted", "orders.unrouted.x", "");

        channel.queueDeclare("eu-fulfilment", true, false, false, Map.of("x-queue-type", "quorum"));
        channel.queueBind("eu-fulfilment", "orders.x", "{{eu-binding}}");

        channel.queueDeclare("order-audit", true, false, false, Map.of("x-queue-type", "quorum"));
        channel.queueBind("order-audit", "orders.x", "{{audit-binding}}");
      `,
    },
    blanks: [
      {
        id: 'ae-arg',
        options: [
          {
            id: 'alternate-exchange',
            text: '`alternate-exchange`',
            rationale: 'Correct. This exchange argument names the exchange that receives messages `orders.x` cannot route to any queue.',
          },
          {
            id: 'dlx',
            text: '`x-dead-letter-exchange`',
            rationale: 'This is a queue argument for messages that leave a queue after rejection, expiry or overflow. A message that matched no binding never entered a queue, so dead-lettering cannot apply.',
          },
          {
            id: 'mandatory',
            text: '`mandatory`',
            rationale: '`mandatory` is a flag on each publish, not an exchange argument. It makes the broker return unroutable messages to the publisher; it does not store them anywhere.',
          },
        ],
        answer: 'alternate-exchange',
      },
      {
        id: 'type',
        options: [
          { id: 'topic', text: '`topic`', rationale: 'Correct. Both subscriptions are patterns over dot-separated words, which only a topic exchange evaluates.' },
          { id: 'direct', text: '`direct`', rationale: 'A direct exchange compares the whole key for equality. `*` and `#` would be taken literally and nothing would match.' },
          { id: 'fanout', text: '`fanout`', rationale: 'A fanout exchange ignores routing keys and copies everything to every bound queue, so `eu-fulfilment` would receive refunds and US orders.' },
          { id: 'headers', text: '`headers`', rationale: 'A headers exchange ignores the routing key and matches message headers, which the publishers do not set for region or event.' },
        ],
        answer: 'topic',
      },
      {
        id: 'eu-binding',
        options: [
          { id: 'star-middle', text: '`order.*.eu`', rationale: 'Correct. `order`, then exactly one word for the event, then `eu`.' },
          { id: 'region-second', text: '`order.eu.*`', rationale: 'This expects the region in the second position. The key format puts the event there, so `order.created.eu` does not match.' },
          { id: 'two-words', text: '`*.eu`', rationale: 'This matches two-word keys only. Order keys have three words.' },
          { id: 'hash-eu', text: '`#.eu`', rationale: 'This matches order events for `eu`, but also `refund.created.eu` and any other key ending in `eu`, which breaks "nothing else".' },
        ],
        answer: 'star-middle',
      },
      {
        id: 'audit-binding',
        options: [
          { id: 'order-hash', text: '`order.#`', rationale: 'Correct. Every key that starts with `order` matches, however many words follow.' },
          { id: 'hash-only', text: '`#`', rationale: 'This also receives refunds. Worse, every message now matches at least one binding, so the alternate exchange is never used and `orders.unrouted` stays empty.' },
          { id: 'order-star-star', text: '`order.*.*`', rationale: 'This matches today\'s three-word keys, but stops matching as soon as a fourth word is appended.' },
          { id: 'order-star', text: '`order.*`', rationale: 'This matches two-word keys only, so no current order event matches.' },
        ],
        answer: 'order-hash',
      },
    ],
    explanation:
      'Three ideas are combined.\n\n**Topic matching.** Keys and binding keys are split into words at the dots. `*` matches exactly one word and `#` matches zero or more. `order.*.eu` therefore matches `order.created.eu` and `order.cancelled.eu` but not `refund.created.eu`. `order.#` matches every key that starts with `order`, including longer keys added later.\n\n**Alternate exchange.** When an exchange cannot route a message to any queue, it republishes the message to its alternate exchange, configured with the `alternate-exchange` argument (or a policy). A fanout exchange with one durable queue is the usual catch-all. A `refund.created.eu` message matches neither binding, so it lands in `orders.unrouted` for someone to inspect.\n\n**Bindings decide whether the alternate exchange ever fires.** The alternate exchange only receives messages that match nothing. A catch-all binding such as `#` on `order-audit` would make every message routable, and the stray refunds would silently pile up in the audit queue instead.',
    productionImplications:
      'Declare topology from code or definitions that are reviewed like schema changes, and include a catch-all for strays on shared exchanges. Alert on the depth of the unrouted queue: a non-zero value means some publisher uses a key format nobody consumes, which is often a deployment that changed keys. Prefer a policy for `alternate-exchange` when operations should be able to change it without redeploying, since queue and exchange arguments cannot be changed after declaration. Remember that a message routed through an alternate exchange counts as routed, so publishers using `mandatory` will not get a return for it.',
    misconceptions: [
      {
        claim: 'Unroutable messages go to the dead-letter exchange of the target queue.',
        correction: 'Dead-lettering applies to messages that were in a queue. Messages that match no binding are handled by an alternate exchange or returned when published with `mandatory`.',
      },
      {
        claim: 'Adding a `#` binding for auditing is harmless.',
        correction: 'It makes every message routable, so the alternate exchange is never used and strays are hidden in the audit queue.',
      },
    ],
    modelAnswer:
      'The exchange has to be a topic exchange because both subscriptions are patterns. For the EU queue I bind order dot star dot eu: the event is exactly one word in the middle and the region is last. For audit I bind order dot hash, which keeps working if words are appended. For strays I declare orders.x with the alternate-exchange argument pointing at a fanout exchange with a queue behind it, so anything that matches no binding is kept instead of dropped. I would not bind audit with a bare hash, because then nothing is ever unroutable and the alternate exchange becomes dead code.',
    followUps: [
      {
        prompt: 'Later, the team wants to change the alternate exchange of `orders.x`. Why is that harder with an exchange argument than with a policy?',
        difficulty: 'intermediate',
        keyPoints: [
          'Arguments are fixed at declaration; redeclaring with different arguments fails with a precondition error',
          'Changing them means deleting and recreating the exchange, which drops its bindings and briefly loses messages',
          'A policy can be applied, changed or removed at runtime without touching publishers',
          'Policies make topology an operations concern; arguments keep it in application code',
        ],
      },
      {
        prompt: 'A publisher starts sending keys such as `order.created.eu.priority`. Which queues receive them, and why does the catch-all not reveal the problem?',
        difficulty: 'advanced',
        keyPoints: [
          '`order.#` still matches, so order-audit receives them',
          '`order.*.eu` needs exactly three words, so eu-fulfilment silently stops receiving these orders',
          'Because the audit binding matches, the message is routable and never reaches the alternate exchange',
          'Treat the key format as a contract: append words only at the end and bind with a trailing `#` (for example `order.*.eu.#`) where extension must be tolerated, and test bindings against sample keys',
        ],
      },
    ],
    prerequisites: ['Topic exchange wildcards', 'Exchange declaration arguments'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Alternate exchanges can be set with the alternate-exchange argument or a policy.' }],
    references: [
      { title: 'RabbitMQ documentation: Alternate Exchanges', url: 'https://www.rabbitmq.com/docs/ae', kind: 'official' },
      { title: 'RabbitMQ documentation: Exchanges', url: 'https://www.rabbitmq.com/docs/exchanges', kind: 'official' },
      { title: 'RabbitMQ tutorial 5: Topics', url: 'https://www.rabbitmq.com/tutorials/tutorial-five-java', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'rabbitmq-routing-006',
    tags: ['exchange-to-exchange-bindings', 'alternate-exchange', 'mandatory-flag', 'topic-exchange'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Tracing two publishes through layered exchanges',
    prompt:
      'The topology in the table is in place. Two messages are published to `orders.x`:\n\n- **P1**: routing key `order.created.eu`, `mandatory` not set;\n- **P2**: routing key `refund.created.us`, `mandatory` set, and the publisher has a return listener.\n\nWhich statements are true? Select all that apply.',
    exhibits: [
      {
        id: 'topology',
        kind: 'table',
        title: 'Exchanges and bindings',
        columns: ['Source exchange', 'Type and arguments', 'Destination', 'Binding key'],
        rows: [
          ['orders.x', 'topic, alternate-exchange = orders.ae', 'queue billing', 'order.created.*'],
          ['orders.x', 'topic, alternate-exchange = orders.ae', 'queue billing', 'order.*.eu'],
          ['orders.x', 'topic, alternate-exchange = orders.ae', 'exchange analytics.x', 'order.#'],
          ['orders.x', 'topic, alternate-exchange = orders.ae', 'queue eu-ops', '*.*.eu'],
          ['analytics.x', 'fanout', 'queue analytics.raw', '(none)'],
          ['analytics.x', 'fanout', 'queue eu-ops', '(none)'],
          ['orders.ae', 'fanout', 'queue orders.unrouted', '(none)'],
        ],
      },
    ],
    options: [
      {
        id: 'billing-once',
        text: 'P1 is enqueued in `billing` once, although two of its bindings match.',
        rationale: 'True. Routing yields a set of queues; `billing` is in it once whatever the number of matching bindings.',
      },
      {
        id: 'eu-ops-twice',
        text: 'P1 is enqueued in `eu-ops` twice, through `*.*.eu` and through `analytics.x`.',
        rationale: 'False. Both paths lead to the same queue, and each queue in the destination set receives exactly one copy.',
      },
      {
        id: 'analytics-raw',
        text: 'P1 reaches `analytics.raw`, through the `order.#` binding to `analytics.x`.',
        rationale: 'True. `order.#` matches, so the message is routed on to the fanout `analytics.x`, which delivers to `analytics.raw`.',
      },
      {
        id: 'p1-unrouted',
        text: 'P1 is also copied to `orders.unrouted`, because `orders.x` has an alternate exchange.',
        rationale: 'False. The alternate exchange is used only when the message cannot be routed to any queue. P1 reached three queues.',
      },
      {
        id: 'p2-unrouted',
        text: 'P2 ends up in `orders.unrouted`, republished by `orders.x` to its alternate exchange `orders.ae`.',
        rationale: 'True. No binding of `orders.x` matches `refund.created.us`, so the exchange republishes the message to `orders.ae`, a fanout bound to `orders.unrouted`.',
      },
      {
        id: 'p2-returned',
        text: 'P2 is mandatory and matched no binding of `orders.x`, so the broker also returns it with `basic.return`.',
        rationale: 'False. A message routed through an alternate exchange counts as routed for the purpose of the mandatory flag, so no return is sent.',
      },
    ],
    answer: ['billing-once', 'analytics-raw', 'p2-unrouted'],
    explanation:
      'Route each message by following every matching binding, then collect the queues reached.\n\n**P1, `order.created.eu`.**\n\n- `order.created.*` matches and `order.*.eu` matches: `billing`, once.\n- `order.#` matches: the message goes to `analytics.x`, a fanout, which reaches `analytics.raw` and `eu-ops`.\n- `*.*.eu` matches: `eu-ops` again.\n\nThe destination set is {`billing`, `analytics.raw`, `eu-ops`}. RabbitMQ enqueues one copy in each, so overlapping routes never duplicate a message within a queue. The message was routable, so the alternate exchange plays no part.\n\n**P2, `refund.created.us`.** None of the four bindings matches (`order.created.*`, `order.*.eu` and `order.#` need `order` first; `*.*.eu` needs `eu` last). The exchange cannot route it, so it republishes it to its alternate exchange `orders.ae`, which fans it out to `orders.unrouted`.\n\nThe mandatory flag asks the broker to return messages that **could not be routed**. The documentation states that a message routed via an alternate exchange still counts as routed, so P2 is not returned, and the publisher receives a normal confirm if it uses confirms.',
    productionImplications:
      'Layered topologies are convenient (a domain exchange feeding team-owned exchanges) but make "where does this message go" a graph traversal; keep them shallow and documented, and test them with sample keys. Decide deliberately between `mandatory` and an alternate exchange for strays: with both configured, the alternate exchange wins and the publisher never hears about unroutable messages, so monitoring must watch the catch-all queue. Also check the management UI or the HTTP API for bindings that overlap in ways nobody intended, since overlap is silent.',
    misconceptions: [
      {
        claim: 'A queue reachable through two paths receives two copies.',
        correction: 'Routing produces a set of queues and each receives one copy.',
      },
      {
        claim: 'With `mandatory` set, a message that matches no binding is always returned.',
        correction: 'If the exchange has an alternate exchange, the message is routed there and counts as routed, so no return is issued.',
      },
    ],
    modelAnswer:
      'For P1 I follow every matching binding. order.created.star and order.star.eu both match, so billing gets it once. order.hash sends it to the analytics fanout, which reaches analytics.raw and eu-ops, and star.star.eu reaches eu-ops directly; eu-ops is still one destination, so one copy. It was routable, so the alternate exchange is not involved. For P2 nothing matches, because every binding needs order first or eu last, so it goes to the alternate exchange and into orders.unrouted. And it is not returned despite mandatory, because a message routed through an alternate exchange counts as routed. So the true ones are billing once, analytics.raw, and P2 in orders.unrouted.',
    followUps: [
      {
        prompt: 'The `orders.unrouted` queue is deleted by accident, but `orders.ae` still exists. What happens to P2 now, with and without `mandatory`?',
        difficulty: 'advanced',
        keyPoints: [
          'orders.ae cannot route the message to any queue either',
          'Without a further alternate exchange on orders.ae, the message is unroutable at the end of the chain',
          'With mandatory set, an unroutable message is returned to the publisher; without it, it is dropped after a positive confirm',
          'Monitoring should alert on the catch-all queue missing, not only on its depth',
        ],
      },
    ],
    prerequisites: ['Topic exchange wildcards', 'Exchange-to-exchange bindings', 'Alternate exchanges and the mandatory flag'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Exchange-to-exchange bindings and alternate exchanges are RabbitMQ extensions to AMQP 0-9-1.' }],
    references: [
      { title: 'RabbitMQ documentation: Alternate Exchanges', url: 'https://www.rabbitmq.com/docs/ae', kind: 'official' },
      { title: 'RabbitMQ documentation: Exchange to Exchange Bindings', url: 'https://www.rabbitmq.com/docs/e2e', kind: 'official' },
      { title: 'RabbitMQ documentation: Publishers (unroutable message handling)', url: 'https://www.rabbitmq.com/docs/publishers', kind: 'official' },
    ],
    hints: ['Collect the set of queues each message reaches before counting copies.', 'Does an alternate exchange make a message "routed"?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '154d035f92226cf7', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against RabbitMQ documentation: alternate exchanges and exchange-to-exchange bindings, with the exhibit topology.' },
  },
  {
    id: 'rabbitmq-routing-007',
    tags: ['fanout-exchange', 'exclusive-queues', 'broadcast', 'autoscaling', 'cache-invalidation'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Broadcasting invalidations to an autoscaled service',
    prompt:
      'A catalogue service runs between 4 and 30 instances, scaled automatically; instances are added and removed many times a day. Each instance keeps an in-process cache. When a product changes, a `product.changed` message is published, and **every running instance** must receive it to evict its local entry.\n\nWhich topology fits best?',
    options: [
      {
        id: 'exclusive-per-instance',
        text: 'A fanout exchange; each instance declares its own server-named, exclusive queue on startup and binds it to the exchange.',
        rationale:
          'Correct. Every bound queue receives a copy, so every instance gets every message. An exclusive queue belongs to the declaring connection and is deleted when that connection closes, so instances that scale in leave nothing behind.',
      },
      {
        id: 'shared-queue',
        text: 'One durable quorum queue that all instances consume from, so no message is lost while an instance restarts.',
        rationale:
          'The instances become competing consumers: each message goes to one of them, so the others keep the stale entry. Durability does not help with broadcast.',
      },
      {
        id: 'durable-per-instance',
        text: 'A fanout exchange with one durable queue per instance, named after the host, created at startup and kept across restarts.',
        rationale:
          'Broadcast works, but autoscaled instances get new names, so every scale-in leaves a durable queue that keeps receiving copies with no consumer. Queues accumulate and grow until someone deletes them.',
      },
      {
        id: 'direct-per-instance',
        text: 'A direct exchange; the publisher sends one copy per instance, using each instance id as the routing key.',
        rationale:
          'The publisher would need an up-to-date list of running instances, which is exactly the coupling a broker should remove. A fanout does the copying in the broker.',
      },
      {
        id: 'single-active',
        text: 'One queue with single active consumer enabled, so that exactly one instance at a time processes invalidations.',
        rationale: 'Only the active instance would see the messages. The requirement is that all instances see all of them.',
      },
    ],
    answer: 'exclusive-per-instance',
    explanation:
      'Broadcast in RabbitMQ means **one queue per receiver**: an exchange copies a message into every queue whose binding matches, and within a queue each message goes to one consumer. A shared queue therefore gives work distribution, not broadcast.\n\nThe remaining question is the lifecycle of the per-instance queues. The receivers here are ephemeral, so their queues should be too. A queue declared with an empty name gets a unique server-generated name; declared **exclusive**, it can only be used by the declaring connection and is deleted when that connection closes. An instance that is scaled in, or crashes, takes its queue with it. Durable named queues per instance are the right tool for long-lived subscribers, such as other services, not for pods that come and go.\n\nThe trade-off is that an instance misses messages published while it is disconnected. For a cache that is acceptable if the instance treats its local cache as empty, or invalid, whenever it starts or reconnects, and if local entries carry a short TTL as a backstop.',
    productionImplications:
      'The leaked-queue variant is a common slow incident: dozens of orphaned durable queues accumulate messages until disk or memory alarms block publishers across the broker. If per-instance queues must survive brief reconnects, use a queue TTL (`x-expires`) so unused queues are deleted after a while. Exclusive queues are classic queues on the node the connection is attached to, which is fine for disposable notifications. Monitor queue count and queues without consumers. For invalidations, couple the subscription with "clear local cache on reconnect", since a missed invalidation otherwise lives as long as the local TTL.',
    misconceptions: [
      {
        claim: 'Attaching several consumers to one queue sends every message to all of them.',
        correction: 'Consumers on one queue compete; each message goes to one consumer. Broadcast needs a queue per receiver.',
      },
      {
        claim: 'Every queue should be durable to be safe.',
        correction: 'Durability suits subscribers that outlive restarts. For ephemeral receivers, durable queues outlive their consumers and accumulate messages.',
      },
    ],
    modelAnswer:
      'Broadcast means a queue per receiver, so a fanout exchange with one queue per instance. Because the instances are autoscaled, I want those queues to live and die with the instance: each instance declares a server-named exclusive queue on startup and binds it, and the broker deletes it when the connection closes. A shared queue would make the instances compete, and durable per-instance queues would leak every time we scale in. The cost is that an instance misses invalidations while disconnected, so it clears its local cache on reconnect and keeps a short local TTL.',
    followUps: [
      {
        prompt: 'An instance loses its connection for 3 seconds during a network blip and reconnects. What has it missed, and how should the client code handle it?',
        difficulty: 'intermediate',
        keyPoints: [
          'The exclusive queue was deleted with the old connection, together with any messages in it',
          'Messages published during the gap were never copied for this instance',
          'On reconnect the client declares and binds a new queue, then clears or revalidates its local cache',
          'Automatic connection recovery in clients redeclares server-named queues, but cannot recover missed messages',
        ],
      },
      {
        prompt: 'When would you instead give each instance a named, durable queue with a queue TTL?',
        difficulty: 'advanced',
        keyPoints: [
          'When instances have stable identities (for example StatefulSet ordinals) and must not miss messages across short restarts',
          'x-expires deletes the queue after a period without consumers, bounding the leak',
          'Messages accumulate during the outage, so a length limit or message TTL may be needed',
          'For anything that must not be missed, broadcast notifications are the wrong tool; consumers should read from a durable source',
        ],
      },
    ],
    prerequisites: ['Fanout exchanges', 'Queue properties: durable, exclusive, auto-delete'],
    versions: [{ tech: 'RabbitMQ', range: '3.x and 4.x', note: 'Exclusive queues are classic queues tied to their declaring connection.' }],
    references: [
      { title: 'RabbitMQ documentation: Queues (exclusive queues, server-named queues)', url: 'https://www.rabbitmq.com/docs/queues', kind: 'official' },
      { title: 'RabbitMQ tutorial 3: Publish/Subscribe', url: 'https://www.rabbitmq.com/tutorials/tutorial-three-java', kind: 'official' },
      { title: 'RabbitMQ documentation: Time-To-Live and Expiration (queue TTL)', url: 'https://www.rabbitmq.com/docs/ttl', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
])
