import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-notification-platform',
  title: 'Multi-channel notification platform',
  summary:
    'Deliver push, SMS and e-mail for many product teams through external providers, keep urgent messages fast while campaigns queue, and honour user preferences without sending duplicates.',
  difficulty: 'intermediate',
  tags: ['notifications', 'priority-lanes', 'provider-failover', 'deduplication', 'rate-limiting', 'at-least-once'],
  relatedModules: ['kafka', 'distributed-systems', 'redis-caching', 'rabbitmq'],
  estimatedMinutes: 50,

  sections: {
    problem: {
      brief:
        'A company with dozens of product teams sends push notifications, SMS and e-mail: one-time passwords, order updates, security alerts, newsletters and marketing campaigns. Every team has integrated providers on its own. Users receive duplicates, opt-outs are honoured in some places and not in others, and a large campaign once delayed login codes by half an hour.\n\nDesign a shared notification platform that all teams call. It delivers about 200 million notifications per day on three channels through external providers.',
      prompts: [],
      reference:
        'Calling a provider API is the easy part. The decisions that matter are: how urgent messages stay fast while bulk traffic waits behind slow, rate-limited providers; where it is decided whether, on which channel and when a user may be contacted; how the platform survives a degraded provider without sending twice; and an honest statement of the guarantee, which is at-least-once to the provider and best effort to the device.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm with the interviewer before designing.',
      prompts: [
        'What does a product team submit, and what does the platform decide on its behalf?',
        'Which rules can stop or postpone a notification?',
        'What do teams learn about the outcome?',
      ],
      reference:
        '- A team submits a notification: recipient (user id), **template id and variables**, a **category** (security, transactional, marketing), a priority, an expiry time and an idempotency key. Campaigns address a whole audience.\n- The platform resolves the user\'s **destinations** (device tokens, phone number, e-mail address), applies **preferences** (opt-in per category and channel), **quiet hours** in the user\'s time zone and **frequency caps**, and picks the channels.\n- It renders versioned, localised **templates**.\n- It delivers through providers with retries and **failover**, per channel.\n- A notification submitted twice with the same key is sent once.\n- A notification that has passed its **expiry** is dropped, not delivered late.\n- Teams can query status and receive events: sent, delivered, bounced, failed, suppressed with a reason. Bounces and unsubscribes flow back into the user\'s data.\n\nOut of scope unless asked: an in-app inbox, audience segmentation, campaign authoring.',
      rubric: [
        { id: 'submit', text: 'Defines what a team submits: recipient, template, category, priority, idempotency key', weight: 2, level: 'must' },
        { id: 'rules', text: 'Lists the rules applied per user: preferences, quiet hours, frequency caps', weight: 2, level: 'must' },
        { id: 'expiry', text: 'Gives notifications an expiry and drops stale ones', weight: 2, level: 'senior' },
        { id: 'feedback', text: 'Covers status reporting and the feedback loop from bounces and unsubscribes', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements. Different classes of notification need different numbers.',
      prompts: [
        'How fast must a one-time password, an order update and a newsletter each leave the platform?',
        'What does "accepted" promise?',
        'Which duplicates and which losses are tolerable?',
      ],
      reference:
        '- **Latency by class**, measured from acceptance to hand-off at the provider: critical (one-time passwords, security alerts) within 1 to 2 seconds at p99; transactional within about 30 seconds; marketing within its campaign window, at a paced rate. What happens after the provider is outside the platform\'s control.\n- **Durable acceptance:** a 202 means the notification will be processed even if any single node fails afterwards.\n- **Delivery semantics:** at-least-once to the provider. Duplicates reaching a user must be rare. An accepted critical message is never dropped silently; a dropped message always has a recorded reason.\n- **Isolation:** between priority classes, and between teams within a class.\n- **Compliance:** marketing opt-outs are always honoured, and there is a record of what was sent to whom.\n- **Scale:** 200 million per day, campaigns of tens of millions.\n- **Cost:** each SMS costs money, so volume control is a requirement, not a nicety.',
      rubric: [
        { id: 'classes', text: 'Sets different latency objectives per class and says where the measurement ends', weight: 3, level: 'must' },
        { id: 'accept', text: 'Defines acceptance as durable', weight: 2, level: 'must' },
        { id: 'semantics', text: 'States at-least-once delivery and the tolerance for duplicates and drops', weight: 2, level: 'senior' },
        { id: 'isolation', text: 'Requires isolation between priority classes and between teams', weight: 2, level: 'senior' },
      ],
    },
    workload: {
      brief:
        'Assume: 200 million notifications per day, of which 70% are push, 25% e-mail and 5% SMS. A marketing campaign can address 20 million users by push and should go out within 30 minutes. One push worker sustains 500 sends per second. The SMS provider contract allows 400 messages per second.',
      prompts: [
        'What does the traffic look like over time?',
        'What limits throughput: the platform or something else?',
        'Which data is read for every single notification?',
      ],
      reference:
        'Two very different streams share the platform: a small, steady flow of urgent messages, and large bursts of bulk traffic. The average is about 2,300 per second, and a single campaign adds about 11,000 per second on top for half an hour.\n\nThroughput is bounded by the **providers**, not by the platform\'s own compute. Their rate limits and latency are fixed from the platform\'s point of view.\n\nEach request **fans out**: one notification becomes one message per channel and per device.\n\nEvery notification needs the user\'s preferences and destinations, so user data is read-heavy and worth caching. The delivery log is write-heavy and append-only.',
      rubric: [
        { id: 'two-streams', text: 'Separates steady urgent traffic from bursty bulk traffic', weight: 2, level: 'must' },
        { id: 'provider-bound', text: 'Recognises external provider limits as the real throughput constraint', weight: 3, level: 'must' },
        { id: 'fanout', text: 'Notes fan-out per channel and device, and the per-notification reads of user data', weight: 1, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Estimate rates, worker counts, how long a campaign occupies a provider, and storage. Work through the steps below.',
      prompts: ['Which number shows that priorities cannot share one queue?'],
      reference:
        'The platform\'s own throughput is cheap: about two dozen workers carry a 20-million-user campaign. The provider limits are what bite. A million SMS at 400 per second occupy the provider for about 42 minutes, and a one-time password placed in the same queue would wait behind all of them. That single number is the case for **separate lanes with reserved provider capacity**.\n\nOne day of idempotency keys fits in memory. The delivery log, at several terabytes for 90 days, is the large dataset and wants a store with cheap appends and expiry.',
      rubric: [
        { id: 'rates', text: 'Computed average and campaign rates and the workers a campaign needs', weight: 2, level: 'must' },
        { id: 'drain', text: 'Computed how long a campaign occupies a rate-limited provider', weight: 2, level: 'must' },
        { id: 'lanes', text: 'Concluded that urgent traffic needs its own lane and provider budget', weight: 3, level: 'senior' },
      ],
    },
    api: {
      brief: 'Define the API product teams call, the response to a submission, and how outcomes are reported back.',
      prompts: [
        'What does the platform answer to a submission, and what does that answer mean?',
        'How is a retried submission recognised?',
        'How is "not sent because the user opted out" reported?',
      ],
      reference:
        '```\nPOST /v1/notifications\nIdempotency-Key: order-8812-shipped\n{ "recipient": { "userId": "u-123" },\n  "template": "order-shipped", "variables": { "orderNo": "8812" },\n  "category": "transactional", "priority": "normal",\n  "channels": ["push", "email"],\n  "expiresAt": "2027-01-10T12:00:00Z" }\n-> 202 Accepted { "notificationId": "n-77f0" }\n   422 unknown template or missing variable      429 tenant quota exceeded\n\nPOST /v1/campaigns   { "template": ..., "audience": ..., "sendWindow": ..., "ratePerSecond": ... }\nGET  /v1/notifications/{id}            per-channel status\nPOST /v1/providers/{name}/events       signed provider callbacks\n```\n\n- **202, not 200:** acceptance is durable, delivery comes later. The outcome is reported through status queries and events.\n- The **notification id is derived from tenant and idempotency key**, so a retried submission yields the same id and every later stage can deduplicate on it.\n- Teams send a **template id and variables**, not finished text. The platform controls wording, localisation and escaping.\n- **Suppressed** (opted out, capped, expired) is a normal outcome with a reason, not an error.\n- Validation happens before acceptance, so that a 202 is not followed by a failure the caller could have been told about.',
      rubric: [
        { id: 'async', text: 'Answers with an asynchronous acceptance and reports outcomes separately', weight: 2, level: 'must' },
        { id: 'idempotency', text: 'Accepts an idempotency key and makes the notification id stable across retries', weight: 3, level: 'must' },
        { id: 'template', text: 'Takes template id and variables instead of raw content', weight: 2, level: 'senior' },
        { id: 'suppressed', text: 'Reports suppression as an outcome with a reason', weight: 1, level: 'senior' },
      ],
    },
    dataModel: {
      brief: 'Design the data the platform keeps: user contact data and preferences, templates, and the state that makes a send happen once.',
      prompts: [
        'What is stored per user, and how consistent must it be?',
        'Which record makes sending idempotent, and what is its key?',
        'What are messages on the queue keyed by?',
      ],
      reference:
        '- **Preferences:** per user, opt-in per category and channel, quiet hours with an IANA time zone, locale. Relational and strongly consistent, read through a cache.\n- **Destinations:** device tokens (per device, with platform and last-seen time), phone numbers and e-mail addresses, each with a state: verified, bounced, complained, unregistered.\n- **Templates:** `(id, version, locale, channel)` to body. Versions are immutable.\n- **Notification:** id, tenant, user, category, priority, template version, created and expiry time.\n- **Delivery attempt:** key `(notification_id, channel, destination)`, state (pending, sending, sent, delivered, failed, suppressed), provider, provider message id, attempt count. **This is the record that makes a send idempotent:** a worker moves it from pending to sending with a conditional write before it calls the provider, and to sent afterwards.\n- **Counters** in Redis: provider rate limits, tenant quotas, per-user frequency caps, and a short-lived index of idempotency keys for quick replay answers.\n\nNotifications and attempts are append-heavy and expire, so they sit in a partitioned store with TTL. Queue messages are **keyed by user id**: that keeps one user\'s notifications in order and spreads load evenly.',
      rubric: [
        { id: 'user-data', text: 'Models preferences and destinations, including destination health', weight: 2, level: 'must' },
        { id: 'attempt', text: 'Has a per-destination delivery record whose state transition guards the provider call', weight: 3, level: 'must' },
        { id: 'templates', text: 'Versions templates immutably', weight: 1, level: 'senior' },
        { id: 'key', text: 'Chooses the message key deliberately (per-user ordering, even spread)', weight: 1, level: 'senior' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: how a notification is accepted, where the per-user decisions are made, how messages reach the providers, and how priorities are kept apart.',
      prompts: [
        'Which stages does a notification pass through?',
        'How do you make sure marketing volume cannot delay a one-time password?',
        'Where do deferred and retried messages wait?',
      ],
      reference:
        '1. **API:** authenticates the team, validates template and variables, checks the tenant quota, publishes to the intake topic **of the notification\'s priority** and answers 202 once the brokers have acknowledged.\n2. **Orchestrator:** loads preferences and destinations, decides to suppress, defer or send, picks channels, renders the template, and emits one message per channel and destination.\n3. **Channel workers** (push, SMS, e-mail): check expiry, claim the delivery attempt, take a token from the provider\'s rate limiter, call the provider with a timeout, record the result, then commit.\n4. **Providers:** at least two for SMS and for e-mail, chosen by a router that knows their health.\n5. **Feedback:** provider callbacks (delivered, bounced, token unregistered) update status and destination health and are forwarded to teams.\n\n**Priority lanes:** critical, normal and bulk each have their own topics, consumer groups and worker pools at every stage, and the critical lane has a **reserved share of each provider\'s rate limit**. A backlog in bulk is then invisible to critical traffic.\n\n**Deferred messages** (quiet hours, retry delays) are written to a schedule store with a release time and re-enter the pipeline when due. Consumers never sleep on a message.',
      rubric: [
        { id: 'stages', text: 'Separates acceptance, per-user decisions and provider delivery into stages with a durable buffer between them', weight: 2, level: 'must' },
        { id: 'lanes', text: 'Isolates priorities end to end: queues, consumers and provider budget', weight: 3, level: 'must' },
        { id: 'deferred', text: 'Parks deferred and delayed messages in a schedule store, not in a blocked consumer', weight: 2, level: 'senior' },
        { id: 'feedback', text: 'Feeds provider callbacks back into status and destination health', weight: 1, level: 'senior' },
      ],
    },
    technology: {
      brief: 'Choose the queueing technology, the stores and the provider integration. Justify each against an alternative.',
      prompts: [
        'Why this broker, and what does it not give you?',
        'Which store for user data, and which for the delivery log?',
        'What do the push services tell you that you must act on?',
      ],
      reference:
        '- **Kafka** for intake and channel topics: durable acceptance (`acks=all` with `min.insync.replicas=2`), room for a campaign backlog, replay after a bug, parallelism through partitions. What it does not provide: priorities within a topic (so one topic per lane), delayed delivery (so a schedule store or retry topics), and per-message acknowledgement (so a stuck message stalls its partition unless it is moved to a retry or dead-letter topic).\n- **RabbitMQ** is the main alternative: per-message acknowledgement and retries through TTL and dead-lettering come built in. It suits moderate volume. Lanes are still better as separate queues with separate consumers.\n- **PostgreSQL** for preferences, destinations and templates: relational, consistent, and small compared with the log.\n- **A wide-column or key-value store** (Cassandra, DynamoDB) for notifications and delivery attempts: append-heavy, hundreds of millions of rows per day, TTL, lookups by notification id. Claiming an attempt needs a conditional write.\n- **Redis** for token buckets, frequency caps and caches.\n- **Providers:** APNs and FCM for push, both over HTTP/2 APIs, and two providers each for SMS and e-mail. Push services report dead tokens (APNs answers 410, FCM answers `UNREGISTERED`), and those tokens must be removed.',
      rubric: [
        { id: 'broker', text: 'Justifies the broker and names what it lacks (priorities, delay, per-message acknowledgement)', weight: 2, level: 'must' },
        { id: 'alt', text: 'Compares with an alternative broker and says when it would fit better', weight: 2, level: 'senior' },
        { id: 'stores', text: 'Uses different stores for consistent user data and for the append-heavy log', weight: 2, level: 'senior' },
        { id: 'token-hygiene', text: 'Acts on provider feedback such as unregistered tokens and bounces', weight: 1, level: 'senior' },
      ],
    },
    scaling: {
      brief: 'Explain how each stage scales, what the real limit is, and how a very large campaign is handled.',
      prompts: [
        'What caps the parallelism of a channel worker pool?',
        'What do you do when the provider is the bottleneck?',
        'How does a 20-million-user campaign enter the system?',
      ],
      reference:
        '- **API, orchestrator and workers** are stateless and scale out. Worker pools scale on the age of the oldest message in their lane.\n- **Partitions** cap the parallelism of a consumer group, so topics are provisioned for peak, not for average.\n- **Providers are the real limit.** More workers do not help beyond a provider\'s rate limit. Capacity comes from larger contracts, additional providers and pacing.\n- **Campaigns** are expanded by a dedicated component that reads the audience in pages and publishes into the bulk lane at the campaign\'s configured rate. A campaign can be paused or cancelled, and pacing also protects the product\'s own backend from the wave of users who tap the notification.\n- **User data** is read for every notification. Cache hot users, batch lookups for campaigns, and use read replicas for the long tail a campaign touches.\n- **Fairness within a lane:** per-tenant quotas, so that one team\'s order updates are not starved by another team in the same class.',
      rubric: [
        { id: 'partitions', text: 'Knows that partition count bounds consumer parallelism', weight: 2, level: 'must' },
        { id: 'provider-limit', text: 'Treats provider limits as the ceiling and scales by contracts, providers and pacing', weight: 2, level: 'must' },
        { id: 'campaign', text: 'Paces campaign fan-out and can pause it', weight: 2, level: 'senior' },
        { id: 'downstream', text: 'Notes that a campaign creates load on other systems when users respond', weight: 1, level: 'staff' },
      ],
    },
    consistency: {
      brief: 'State the delivery guarantee precisely, and how stale a preference may be when a message is sent.',
      prompts: [
        'Where can a duplicate arise, and what stops it?',
        'When are preferences evaluated: at acceptance or at sending?',
        'What does "delivered" mean on each channel?',
      ],
      reference:
        '- **Pipeline:** at-least-once. Producers wait for acknowledgement by the in-sync replicas, and consumers commit offsets after processing, so a crash causes reprocessing, not loss.\n- **Sending once:** reprocessing is made harmless by the delivery attempt record. A worker that finds the attempt already `sent` skips it. The one window that remains is a crash between the provider accepting the message and the worker recording it; what to do then depends on the category.\n- **Preferences are evaluated at send time**, not at acceptance, because a message can wait in a queue or a quiet-hours deferral. The cache has a short TTL and is invalidated on change, and marketing messages are checked again by the channel worker. State the bound, for example "an opt-out is effective within one minute".\n- **Ordering:** per user within a lane, by partition key. Retries and different channels can reorder, which is acceptable.\n- **Status is eventually consistent and partly unknowable.** "Sent" means the provider accepted the message. Delivery receipts for SMS are unreliable, and push services do not guarantee delivery to a device.\n- **Frequency caps** are approximate counters.',
      rubric: [
        { id: 'at-least-once', text: 'Describes the pipeline as at-least-once and why (commit after processing)', weight: 2, level: 'must' },
        { id: 'send-once', text: 'Explains what prevents duplicate sends on reprocessing and where the remaining window is', weight: 3, level: 'must' },
        { id: 'pref-time', text: 'Evaluates preferences at send time and bounds staleness', weight: 2, level: 'senior' },
        { id: 'delivered', text: 'Is honest about what "sent" and "delivered" mean per channel', weight: 1, level: 'senior' },
      ],
    },
    failure: {
      brief: 'Walk through the failure modes: providers, workers, the broker and the supporting stores.',
      prompts: [
        'A provider is slow or throttling: what does a worker do?',
        'One message can never be processed: what happens to the ones behind it?',
        'The rate-limit store is unavailable: do you send faster, slower or not at all?',
      ],
      reference:
        '- **Provider down or slow:** timeouts sized to the lane\'s objective, a circuit breaker per provider, failover to the secondary. A timeout is an unknown outcome, so failover can duplicate.\n- **Provider throttles:** honour its retry hint and reduce the local rate. Apply back-pressure by pausing consumption, not by buffering in memory.\n- **Worker crash during a send:** the message is redelivered and the attempt record decides whether to send again.\n- **Poison message** (for example a variable the template cannot render): a few retries, then a dead-letter topic and a failed status, so the partition moves on.\n- **Broker unavailable:** the API cannot accept and answers 503. Callers retry with the same key. Do not accept into memory.\n- **Rate-limit store unavailable:** fall back to a conservative local limit per worker. Exceeding a provider contract gets the account throttled or blocked, so the safe direction is slower.\n- **Preference store unavailable:** critical categories proceed from cached destinations; marketing waits.\n- **Dead destinations:** remove unregistered tokens, suppress addresses after a hard bounce. Sending to them repeatedly damages sender reputation.\n- **Expired messages** are dropped with a reason.',
      rubric: [
        { id: 'provider', text: 'Handles slow and failing providers with timeouts, breaker and failover, and knows failover can duplicate', weight: 3, level: 'must' },
        { id: 'poison', text: 'Keeps a poison message from blocking a partition (bounded retries, dead-letter)', weight: 2, level: 'must' },
        { id: 'backpressure', text: 'Applies back-pressure by pausing consumption when a provider throttles', weight: 2, level: 'senior' },
        { id: 'fail-direction', text: 'Chooses the fail direction of each supporting store by category and by provider contract', weight: 2, level: 'staff' },
      ],
    },
    security: {
      brief: 'Consider abuse by internal callers and by outsiders, and the personal data the platform handles.',
      prompts: [
        'How could a team misuse the platform, deliberately or not?',
        'How can an outsider make the platform spend money?',
        'What sensitive data passes through, and where must it not end up?',
      ],
      reference:
        '- **Category governance:** the category decides whether opt-outs and quiet hours apply. A team that labels marketing as "security" bypasses both. Which team may use which category and template is an authorisation rule, and critical templates are reviewed.\n- **No raw content:** teams send variables into approved templates, and variables are escaped per channel. Otherwise the platform is a way to send phishing from the company\'s own sender.\n- **SMS pumping:** attackers trigger one-time passwords to numbers they earn money from. Limit sends per number, per prefix and per country, allow-list destination countries, and watch for requested codes that are never verified.\n- **Personal data:** phone numbers, addresses and message bodies. Keep bodies out of logs, never store one-time passwords in the delivery log, encrypt at rest and keep retention short.\n- **Provider callbacks** arrive on a public endpoint: verify their signatures.\n- **E-mail:** SPF, DKIM and DMARC alignment, and one-click unsubscribe headers on marketing mail.\n- **Provider credentials** live in a secret manager and are rotated.',
      rubric: [
        { id: 'category', text: 'Treats the category label as a privilege that must be authorised', weight: 2, level: 'senior' },
        { id: 'content', text: 'Prevents arbitrary content and escapes variables', weight: 2, level: 'must' },
        { id: 'pumping', text: 'Considers SMS fraud and limits per number or destination', weight: 2, level: 'senior' },
        { id: 'pii', text: 'Keeps message bodies and one-time passwords out of logs and long-lived stores', weight: 2, level: 'must' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on. Consider that a provider can accept messages and still not deliver them.',
      prompts: [
        'What is the indicator for each priority lane?',
        'How do you notice that a provider accepts messages but users do not receive them?',
        'Which numbers tell a product team why its notification did not arrive?',
      ],
      reference:
        '- **Per lane and channel:** time from acceptance to provider hand-off (p50, p99) against the lane\'s objective, and consumer lag expressed as the **age of the oldest message**, not a count.\n- **Per provider:** latency, error and throttle rates, breaker state, share of traffic, and cost, especially SMS by country.\n- **The funnel:** accepted, suppressed by reason, sent, delivered, bounced, failed. A team asking "why did my user get nothing?" is answered from here.\n- **End-to-end business signal:** the share of requested one-time passwords that are verified. It is the best detector of a provider that accepts and silently drops, because every technical metric looks healthy in that case.\n- **Synthetic sends** to test devices and numbers through each provider and route.\n- Dead-letter depth, expired drops, attempts found in `sending` after a crash, replayed idempotency keys.\n- Rate of unregistered tokens, bounce and complaint rates, which drive sender reputation.',
      rubric: [
        { id: 'lane-sli', text: 'Measures hand-off latency and lag as time, per lane', weight: 2, level: 'must' },
        { id: 'provider', text: 'Monitors each provider separately, including throttling and cost', weight: 2, level: 'must' },
        { id: 'end-to-end', text: 'Uses an end-to-end signal (verified codes, synthetic sends) to catch silent non-delivery', weight: 2, level: 'senior' },
        { id: 'funnel', text: 'Exposes a per-reason outcome funnel that teams can use', weight: 1, level: 'senior' },
      ],
    },
    cost: {
      brief: 'Discuss where the money goes, and whether a shared platform is justified compared with simpler options.',
      prompts: [
        'Which channel dominates cost, and how do you contain it?',
        'What does a second provider cost beyond its message price?',
        'When would a library and one provider be enough?',
      ],
      reference:
        '**SMS dominates.** It is charged per message and the price varies widely by country. Prefer push where the user has the app, use SMS as a fallback, cap volumes per team, and treat fraud control as cost control. E-mail is cheap per message, but its real currency is sender reputation.\n\n**A second provider** costs more than its tariff: minimum commitments, sender registrations per country, and the discipline of sending a few percent of traffic through it at all times so that the route is known to work when it is needed.\n\n**Infrastructure** is modest in comparison: a broker, some dozens of workers, and the delivery log, whose retention should be decided deliberately.\n\n**Simpler:** a shared library, one provider per channel and one queue is enough for a single team. A managed notification service removes the provider integration altogether. The shared platform pays off through governance, not throughput: one place for preferences, caps, audit and provider contracts across many teams.',
      rubric: [
        { id: 'sms', text: 'Identifies SMS as the cost driver and proposes controls', weight: 2, level: 'must' },
        { id: 'second-provider', text: 'Accounts for the ongoing cost of keeping a second provider usable', weight: 2, level: 'senior' },
        { id: 'justify', text: 'Says when a simpler setup is enough and what justifies the platform', weight: 2, level: 'must' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Notifications per day', value: '200,000,000 (70% push, 25% e-mail, 5% SMS)' },
      { label: 'Push campaign', value: '20,000,000 users, to be sent within 30 minutes' },
      { label: 'Throughput of one push worker', value: '500 sends/second' },
      { label: 'SMS provider contract', value: '400 messages/second' },
      { label: 'SMS campaign', value: '1,000,000 messages' },
      { label: 'Idempotency key entry', value: '100 bytes, kept 24 hours' },
      { label: 'Delivery log', value: '400 bytes per notification, kept 90 days' },
    ],
    steps: [
      {
        id: 'average',
        prompt: 'What is the average notification rate over a day?',
        unit: 'notifications/second',
        expected: 2315,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '200,000,000 ÷ 86,400 seconds = **2,315 notifications/second**.',
      },
      {
        id: 'campaign-rate',
        prompt: 'What send rate does the push campaign need?',
        unit: 'sends/second',
        expected: 11111,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '20,000,000 ÷ (30 × 60 s) = 20,000,000 ÷ 1,800 = **11,111 sends/second**, almost five times the daily average, from one campaign.',
      },
      {
        id: 'push-workers',
        prompt: 'How many push workers does the campaign need?',
        unit: 'workers',
        expected: 23,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '11,111 ÷ 500 = 22.2, so **23 workers**. The bulk push topic needs at least that many partitions, because a partition is read by one consumer of a group.',
      },
      {
        id: 'sms-drain',
        prompt: 'How long does the SMS campaign occupy the provider at its contract rate?',
        unit: 'minutes',
        expected: 41.7,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '1,000,000 ÷ 400 per second = 2,500 seconds = **41.7 minutes**. A one-time password queued behind the campaign would wait up to that long, far beyond the lifetime of the code. Urgent SMS needs its own lane and a reserved part of the 400 per second.',
      },
      {
        id: 'dedupe',
        prompt: 'How much memory does one day of idempotency keys need?',
        unit: 'GB',
        expected: 20,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '200,000,000 × 100 bytes = 20,000,000,000 bytes = **20 GB**. It fits in a small Redis cluster.',
      },
      {
        id: 'log',
        prompt: 'How much storage does the delivery log need for 90 days?',
        unit: 'TB',
        expected: 7.2,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '200,000,000 × 400 bytes = 80 GB per day. × 90 days = 7,200 GB = **7.2 TB** before replication. This is the large dataset, so its retention and its store deserve a deliberate choice.',
      },
    ],
  },

  variants: [
    {
      id: 'kafka-lanes',
      title: 'Kafka pipeline with priority lanes and per-channel workers',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Product team services', pos: [0, 240] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway (auth, tenant quotas)', instances: 2, pos: [220, 240] },
          { id: 'api', kind: 'service', label: 'Notification API', instances: 4, pos: [440, 240] },
          { id: 'keys', kind: 'redis', label: 'Redis: idempotency keys, quotas', instances: 3, pos: [440, 120] },
          { id: 'intake', kind: 'kafka', label: 'Intake topics, one per priority', instances: 3, pos: [660, 240] },
          { id: 'orch', kind: 'worker', label: 'Orchestrator: preferences, quiet hours, templates', instances: 8, pos: [880, 240] },
          { id: 'userdb', kind: 'sql-db', label: 'Preferences, destinations, templates', pos: [880, 360] },
          { id: 'limits', kind: 'redis', label: 'Redis: provider rate limits, frequency caps', instances: 3, pos: [1100, 120] },
          { id: 'channels', kind: 'kafka', label: 'Channel topics per priority (same cluster)', instances: 3, pos: [1100, 240] },
          { id: 'workers', kind: 'worker', label: 'Channel workers, one pool per lane', instances: 30, pos: [1320, 240] },
          { id: 'log', kind: 'nosql-db', label: 'Delivery log and attempt state', instances: 6, pos: [1320, 360] },
          { id: 'push', kind: 'external', label: 'Push services (APNs, FCM)', pos: [1540, 120] },
          { id: 'sms', kind: 'external', label: 'SMS providers A and B', pos: [1540, 240] },
          { id: 'email', kind: 'external', label: 'E-mail providers A and B', pos: [1540, 360] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [1100, 360] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync', label: 'POST /v1/notifications' },
          { id: 'e2', from: 'gw', to: 'api', kind: 'sync' },
          { id: 'e3', from: 'api', to: 'keys', kind: 'cache', label: 'replay lookup, quota' },
          { id: 'e4', from: 'api', to: 'intake', kind: 'async-publish', label: 'acks=all, then 202' },
          { id: 'e5', from: 'intake', to: 'orch', kind: 'consume', label: 'consumer group per lane' },
          { id: 'e6', from: 'orch', to: 'userdb', kind: 'sync', label: 'cached lookups' },
          { id: 'e7', from: 'orch', to: 'limits', kind: 'cache', label: 'frequency caps' },
          { id: 'e8', from: 'orch', to: 'channels', kind: 'async-publish', label: 'per channel and destination' },
          { id: 'e9', from: 'channels', to: 'workers', kind: 'consume' },
          { id: 'e10', from: 'workers', to: 'limits', kind: 'cache', label: 'provider tokens' },
          { id: 'e11', from: 'workers', to: 'log', kind: 'sync', label: 'claim attempt, record result' },
          { id: 'e12', from: 'workers', to: 'push', kind: 'sync' },
          { id: 'e13', from: 'workers', to: 'sms', kind: 'sync', label: 'failover A to B' },
          { id: 'e14', from: 'workers', to: 'email', kind: 'sync' },
          { id: 'e15', from: 'mon', to: 'channels', kind: 'observes' },
          { id: 'e16', from: 'mon', to: 'workers', kind: 'observes' },
          { id: 'e17', from: 'mon', to: 'orch', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Many teams, volumes in the hundreds of millions per day and campaigns of millions: the log absorbs backlogs, lanes isolate priorities, and a bad release can be repaired by replaying.',
      tradeoffs:
        'Kafka has no priorities, delays or per-message acknowledgement, so lanes, a schedule store and dead-letter topics have to be built around it. Two queueing stages add latency of some tens of milliseconds and more moving parts. Partition counts must be planned for peak.',
    },
    {
      id: 'rabbit-queues',
      title: 'RabbitMQ work queues per channel and priority',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Product team services', pos: [0, 120] },
          { id: 'api', kind: 'service', label: 'Notification API (decides and renders)', instances: 4, pos: [220, 120] },
          { id: 'mq', kind: 'rabbitmq', label: 'Queues per channel and priority; retry by TTL and dead-lettering', instances: 3, pos: [440, 120] },
          { id: 'db', kind: 'sql-db', label: 'Preferences, templates, delivery state', pos: [440, 240] },
          { id: 'workers', kind: 'worker', label: 'Channel workers (acknowledge per message)', instances: 20, pos: [660, 120] },
          { id: 'limits', kind: 'redis', label: 'Redis: rate limits', pos: [660, 240] },
          { id: 'push', kind: 'external', label: 'Push services', pos: [880, 0] },
          { id: 'sms', kind: 'external', label: 'SMS providers', pos: [880, 120] },
          { id: 'email', kind: 'external', label: 'E-mail providers', pos: [880, 240] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'api', kind: 'sync' },
          { id: 'e2', from: 'api', to: 'db', kind: 'sync' },
          { id: 'e3', from: 'api', to: 'mq', kind: 'async-publish', label: 'publisher confirms' },
          { id: 'e4', from: 'mq', to: 'workers', kind: 'consume' },
          { id: 'e5', from: 'workers', to: 'db', kind: 'sync', label: 'attempt state' },
          { id: 'e6', from: 'workers', to: 'limits', kind: 'cache' },
          { id: 'e7', from: 'workers', to: 'push', kind: 'sync' },
          { id: 'e8', from: 'workers', to: 'sms', kind: 'sync' },
          { id: 'e9', from: 'workers', to: 'email', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'Moderate volume, up to a few thousand messages per second, and a team that already runs RabbitMQ. Per-message acknowledgement and broker-side retry delays remove the need for retry topics and offset bookkeeping.',
      tradeoffs:
        'An acknowledged message is gone, so there is no replay after a consumer bug. Very deep queues, such as an unpaced campaign of tens of millions, strain the broker more than a log does. With decisions made in the API, preferences are evaluated at acceptance and must be re-checked by workers for anything that waits.',
    },
    {
      id: 'sync-critical-path',
      title: 'Synchronous path for one-time passwords, queued pipeline for the rest',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'Product team services', pos: [0, 240] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway', instances: 2, pos: [220, 240] },
          { id: 'critical', kind: 'service', label: 'Critical-send service (synchronous, provider failover)', instances: 6, pos: [440, 120] },
          { id: 'api', kind: 'service', label: 'Notification API (asynchronous)', instances: 4, pos: [440, 360] },
          { id: 'limits', kind: 'redis', label: 'Redis: limits per number and provider', instances: 3, pos: [660, 240] },
          { id: 'log', kind: 'kafka', label: 'Normal and bulk topics', instances: 3, pos: [660, 360] },
          { id: 'workers', kind: 'worker', label: 'Orchestrator and channel workers', instances: 30, pos: [880, 360] },
          { id: 'state', kind: 'nosql-db', label: 'Preferences and delivery state', instances: 3, pos: [880, 480] },
          { id: 'sms', kind: 'external', label: 'SMS providers A and B', pos: [1100, 120] },
          { id: 'other', kind: 'external', label: 'Push and e-mail providers', pos: [1100, 360] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'critical', kind: 'sync', label: 'one-time passwords' },
          { id: 'e3', from: 'gw', to: 'api', kind: 'sync', label: 'everything else' },
          { id: 'e4', from: 'critical', to: 'limits', kind: 'cache' },
          { id: 'e5', from: 'critical', to: 'sms', kind: 'sync', label: 'A, then B on timeout' },
          { id: 'e6', from: 'api', to: 'log', kind: 'async-publish' },
          { id: 'e7', from: 'log', to: 'workers', kind: 'consume' },
          { id: 'e8', from: 'workers', to: 'limits', kind: 'cache' },
          { id: 'e9', from: 'workers', to: 'state', kind: 'sync' },
          { id: 'e10', from: 'workers', to: 'sms', kind: 'sync' },
          { id: 'e11', from: 'workers', to: 'other', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'Login and payment codes dominate the urgent traffic, and callers want to know at once whether a provider accepted the message so that they can offer the user another channel.',
      tradeoffs:
        'The synchronous path ties the caller\'s latency and availability to the providers, so it needs strict timeouts and its own reserved provider capacity. Two code paths must apply the same limits, fraud checks and audit. A caller that times out does not know whether the SMS was sent.',
    },
  ],

  checks: [
    {
      id: 'buffer',
      title: 'Accepting a notification is decoupled from sending it',
      check: { t: 'count', sel: { kind: ['kafka', 'rabbitmq'] }, min: 1 },
      severity: 'required',
      rationale: 'Providers are slow, rate-limited and sometimes unavailable. Without a durable buffer their latency becomes the caller\'s latency, and a campaign has nowhere to wait.',
    },
    {
      id: 'consumers',
      title: 'Workers or services are attached to the queue',
      check: { t: 'edge', from: { kind: ['kafka', 'rabbitmq'] }, to: { kind: ['worker', 'service'] } },
      severity: 'required',
      rationale: 'Something has to publish into the buffer and something has to drain it towards the providers.',
    },
    {
      id: 'providers',
      title: 'External providers are called by the platform',
      check: { t: 'edge', from: { kind: ['worker', 'service'] }, to: { kind: 'external' } },
      severity: 'required',
      rationale: 'Push, SMS and e-mail leave through third parties. The design must show where they are called, because that is where timeouts, failover and rate limits apply.',
    },
    {
      id: 'state-store',
      title: 'Preferences and delivery state are stored durably',
      check: { t: 'count', sel: { kind: ['sql-db', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale: 'Opt-outs are a legal obligation and delivery state is what prevents a second send after a crash. Neither can live only in a cache or in the queue.',
    },
    {
      id: 'no-direct-store',
      title: 'Product teams do not access the platform\'s stores directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['sql-db', 'nosql-db', 'redis', 'replica', 'shard'] } },
      severity: 'anti-pattern',
      rationale: 'A team that reads preferences or writes delivery state on its own is back to implementing the rules itself, differently.',
    },
    {
      id: 'two-providers',
      title: 'There is more than one external provider',
      check: { t: 'count', sel: { kind: 'external' }, min: 2 },
      severity: 'recommended',
      rationale: 'Failover needs somewhere to fail over to. A single node that stands for several providers is fine; the diagram cannot tell.',
    },
    {
      id: 'workers-redundant',
      title: 'Delivery workers run as several instances',
      check: { t: 'redundant', sel: { kind: 'worker' } },
      severity: 'recommended',
      rationale: 'One worker is a single point of failure and cannot give priority classes separate pools.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'Lag per lane and provider health are the only way to notice that urgent messages are late or that a provider accepts and drops.',
    },
  ],

  injections: [
    {
      id: 'bulk-push-lag',
      kind: 'kafka-consumer-lag',
      narrative:
        'A team starts a campaign to 30 million users. Lag on the bulk push topic climbs to 18 million messages and has stopped falling. The consumer group rebalances every few minutes. Each worker fetches 500 records per poll and sends them one after another, the push service has begun to throttle, and a batch now sometimes takes more than five minutes. An operator doubled the number of workers, with no effect. The topic has 24 partitions.',
      ask: 'Why is the lag not shrinking, and why did more workers not help? What do you change, and how do you make sure that this lag can never delay a password-reset push?',
      reference:
        '**The rebalance loop.** A consumer that does not call `poll()` within `max.poll.interval.ms` (5 minutes by default) is considered failed and removed from the group. Its partitions move to another consumer, which receives the uncommitted batch again and is just as slow. Work is repeated, users may be notified twice, and the lag does not fall.\n\n**More workers** cannot help: a partition is read by one consumer of a group, so 24 partitions mean at most 24 active workers. The others idle, and each one joining triggered another rebalance.\n\n**Changes:**\n\n- Keep the poll loop fast. Fetch fewer records (`max.poll.records`), hand them to a bounded pool of concurrent senders, `pause()` the partitions while that window is full or the provider throttles, keep polling, and commit only offsets whose sends are complete. Throttling then slows consumption without ejecting the consumer.\n- Put a client-side rate limiter in front of the push service, instead of running into its throttle and backing off.\n- Cooperative rebalancing, or the newer consumer group protocol that became generally available in Kafka 4.0, makes rebalances less disruptive. It does not cure a slow poll loop.\n- Provision more partitions before the next campaign.\n\n**The password reset** travels in the critical lane: its own topic, consumer group and workers, and a reserved share of the push rate limit. Bulk lag can then last for hours without touching it. Measure lag as the age of the oldest message per lane, and let bulk messages expire with their campaign window.',
      rubric: [
        { id: 'rebalance', text: 'Explains the rebalance loop caused by exceeding the poll interval, and its effect', weight: 3, level: 'must' },
        { id: 'partitions', text: 'Explains why consumers beyond the partition count add nothing', weight: 2, level: 'must' },
        { id: 'decouple', text: 'Decouples sending from the poll loop: pause and resume, bounded in-flight work, commit of completed offsets', weight: 2, level: 'senior' },
        { id: 'lane', text: 'Shows that critical traffic is isolated by topic, consumers and provider budget', weight: 3, level: 'must' },
        { id: 'lag-time', text: 'Measures lag as time and expires stale bulk messages', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Raise max.poll.interval.ms to an hour', why: 'The ejections stop, but a consumer that is really stuck now keeps its partitions for an hour before anyone notices, and the loop still sends serially.' },
        { text: 'Add more workers again', why: 'With 24 partitions every worker beyond the 24th is idle, and each new member causes another rebalance.' },
        { text: 'Reset the group offset to the end of the topic to clear the lag', why: 'It silently discards millions of notifications with no record of which ones. If dropping is right, do it through expiry, with a reason per message.' },
      ],
    },
    {
      id: 'sms-provider-degraded',
      kind: 'slow-downstream',
      narrative:
        'SMS provider A is not down, but its API latency has risen from 200 ms to 8 seconds at p99 and about 15% of requests time out. A normally carries all SMS traffic. Provider B is contracted for 150 messages per second. One-time passwords and a running marketing campaign share the same SMS workers.',
      ask: 'What happens to one-time passwords right now? Describe how the platform should react, what you do with requests that timed out, and what you do with the marketing campaign.',
      reference:
        '**Right now** every call holds a worker for up to 8 seconds, so throughput per worker collapses. Because both kinds of message share the workers, one-time passwords wait behind slow marketing sends and arrive after the code has expired. A slow provider is worse than a dead one: nothing fails fast.\n\n**Reaction:**\n\n- **Timeouts from the lane\'s objective**, about 2 seconds for critical, and a **circuit breaker per provider** that looks at latency as well as errors. When it opens, traffic is routed to B.\n- **B cannot take everything.** At 150 per second it carries the critical lane; the marketing campaign is **paused** and stays in its topic. The secondary contract has to be sized for at least the critical peak.\n- **Bulkheads:** separate pools per provider and per lane, so that calls stuck on A cannot occupy the threads that talk to B.\n\n**Timed-out requests** have an unknown outcome: A may have accepted them. For a one-time password, send again through B and send the *same* code: a duplicate is harmless and a missing code blocks a login. For marketing, do not resend blindly. Mark the attempt unknown and settle it later from delivery receipts.\n\n**Recovery:** probe A with a little traffic and ramp up gradually. Before the campaign resumes, check quiet hours and the campaign window again: an evening promotion must not go out at three in the morning.\n\n**Preparation:** sender registrations differ per provider and country, so the failover route has to exist and carry a little traffic all the time.',
      rubric: [
        { id: 'shared-workers', text: 'Explains how a slow provider exhausts shared workers and delays one-time passwords', weight: 2, level: 'must' },
        { id: 'breaker', text: 'Uses timeouts derived from the lane objective, a per-provider breaker and failover', weight: 3, level: 'must' },
        { id: 'prioritise', text: 'Gives the secondary\'s limited capacity to critical traffic and pauses bulk', weight: 3, level: 'senior' },
        { id: 'unknown', text: 'Treats timeouts as unknown outcomes and sets the duplicate policy by category', weight: 2, level: 'senior' },
        { id: 'resume', text: 'Re-checks quiet hours and expiry on resume, and keeps the secondary route warm', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Fail all SMS traffic over to provider B', why: 'B is contracted for 150 per second. The campaign floods it, B throttles, and one-time passwords are stuck again, now on both providers.' },
        { text: 'Retry timed-out requests on provider A', why: 'Each retry holds a worker for up to 8 more seconds and adds load to a degraded provider, and requests that A did accept are sent twice.' },
        { text: 'Raise the timeout so fewer requests fail', why: 'It converts errors into latency. Workers do even less, and the codes expire before they arrive.' },
      ],
    },
    {
      id: 'everyone-sends',
      kind: 'traffic-10x',
      narrative:
        'A major public event makes almost every product team send at once, and two teams start campaigns to the entire user base of 100 million. Submitted volume rises tenfold to about 23,000 notifications per second, with peaks far above that. Provider limits have not changed.',
      ask: 'What saturates first, and what does the platform do with traffic it cannot deliver in time? Say how one-time passwords stay unaffected and what the campaigns should look like.',
      reference:
        'The platform\'s own tiers cope: the API, the orchestrators and the workers scale out, and Kafka buffers. Two things do not scale with them. **Provider limits** are fixed: 400 SMS per second, throttling push services, and receiving mail domains that penalise sudden volume. And **user-data lookups**: a campaign to everyone touches the long tail of users who are not cached, so reads on the preference store rise at least as much as the traffic.\n\nMore is being accepted than can be delivered in time. That is overload, and the design has to decide what waits:\n\n- **Admission control:** per-tenant quotas at the API. Bulk traffic beyond the quota is rejected with 429 or accepted on a paced schedule. Critical traffic is not subject to bulk quotas but has its own limits, which also catch mislabelled traffic.\n- **Lanes:** the critical lane keeps its reserved workers and its reserved provider rate.\n- **Campaign pacing:** 100 million users in 30 minutes would be about 55,600 sends per second. Even if providers allowed it, every notification brings users into the product, so the campaign would overload the company\'s own backend. Send over hours, in waves by time zone, with a pause switch.\n- **Expiry and caps:** bulk messages past their window are dropped with a reason, and frequency caps remove the fifth marketing push of the day.\n- **Fairness:** quotas within a lane, so that one team\'s campaign cannot starve another team\'s order updates.',
      rubric: [
        { id: 'constraint', text: 'Identifies provider limits and user-data lookups, not the platform\'s compute, as the constraint', weight: 2, level: 'must' },
        { id: 'admission', text: 'Applies admission control per tenant and class instead of queueing without bound', weight: 2, level: 'must' },
        { id: 'critical', text: 'Keeps the critical lane isolated with reserved capacity', weight: 3, level: 'must' },
        { id: 'pacing', text: 'Paces campaigns and notes the load they induce on other systems', weight: 2, level: 'staff' },
        { id: 'expire', text: 'Expires or caps bulk messages instead of delivering them late', weight: 2, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Autoscale workers until the lag disappears', why: 'Workers are not the limit. More of them only hit provider throttles harder and put e-mail reputation at risk.' },
        { text: 'Accept everything and let Kafka buffer it', why: 'A queue that fills faster than it drains turns overload into lateness. A "sale ends tonight" push delivered tomorrow is worse than none.' },
        { text: 'Skip preference and cap checks temporarily to speed up the orchestrator', why: 'It sends marketing to users who opted out, at the moment of highest volume. That is a compliance failure, not a performance optimisation.' },
      ],
    },
    {
      id: 'sent-not-committed',
      kind: 'processed-not-committed',
      narrative:
        'An SMS worker takes a batch of 200 messages from its partition. It has sent 120 of them to the provider, which accepted each one, when the process is killed for running out of memory. No offsets of the batch were committed. After the rebalance another worker receives the same 200 messages.',
      ask: 'Which users receive a second SMS in your design? Describe the mechanism that limits duplicates, where its remaining gap is, and how you treat that gap for a one-time password and for a marketing message.',
      reference:
        'With no protection, 120 users get the message twice, and each copy is paid for. Kafka behaved as promised: offsets are committed after processing, so a crash causes redelivery. Committing *before* sending would make it at-most-once, and the same crash would silently lose the 80 unsent messages. Kafka transactions do not help either: they make consuming and producing within Kafka atomic, not a call to an SMS provider.\n\n**The mechanism** is the delivery attempt record, keyed by notification, channel and destination, in the durable store:\n\n1. Before the provider call, a conditional write moves it from pending to `sending`.\n2. After the provider accepts, it moves to `sent` with the provider\'s message id.\n\nThe replacement worker checks the record first. Messages already `sent` are skipped, which covers nearly all of the 120.\n\n**The gap** is a message whose record says `sending`: the first worker died between the provider\'s answer and step 2, or just before the call. The outcome is unknown. This is one message per crashed worker thread instead of 120, but it cannot be closed from the platform\'s side.\n\n**Treatment by category:** a one-time password is sent again, because a duplicate is harmless and a missing code blocks a login. A marketing message is not: it is marked unknown and settled from the delivery receipt. Where a provider accepts a client reference or idempotency key, pass the attempt id and the provider closes the gap.',
      rubric: [
        { id: 'semantics', text: 'Explains the duplicates as a consequence of committing after processing, and rejects committing before as silent loss', weight: 3, level: 'must' },
        { id: 'attempt-state', text: 'Checks and updates per-message send state around the provider call', weight: 3, level: 'must' },
        { id: 'gap', text: 'Identifies the remaining unknown-outcome window', weight: 2, level: 'senior' },
        { id: 'by-category', text: 'Resolves the unknown case differently per category, with reasons', weight: 2, level: 'senior' },
        { id: 'provider-key', text: 'Uses a provider-side idempotency reference where available, and knows that Kafka transactions do not cover external calls', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Commit the offsets before calling the provider', why: 'That is at-most-once. A crash then loses messages without a trace, including one-time passwords.' },
        { text: 'Enable Kafka exactly-once semantics on the workers', why: 'Transactions cover reads from and writes to Kafka. An HTTP call to a provider is outside the transaction and is repeated on redelivery.' },
        { text: 'Remember recently sent ids in the worker\'s memory', why: 'The replacement worker is a different process. It has no memory of what the dead one sent.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'A user opts out of marketing at 10:00. At 10:02 they receive a marketing push that had been accepted at 09:55. How can this happen, and how do you bound it?',
      difficulty: 'advanced',
      keyPoints: [
        'Preferences were evaluated when the orchestrator processed the message, which then waited in a channel topic, a retry or a quiet-hours deferral; or the preference cache was stale',
        'Re-check suppression in the channel worker immediately before sending, at least for non-critical categories, and again when a deferred message is released',
        'Invalidate the preference cache on change and keep a short TTL as a backstop',
        'State the resulting bound explicitly (for example one minute); a message already handed to a provider cannot be recalled',
      ],
    },
    {
      prompt: 'Quiet hours forbid marketing between 22:00 and 08:00 local time. A campaign for a global audience is submitted at 21:50 UTC. How do deferred messages work at this scale?',
      difficulty: 'expert',
      keyPoints: [
        'Quiet hours are evaluated in each user\'s own time zone, which must be stored or inferred per user',
        'Deferred messages go to a schedule store keyed by release time; they do not wait in a consumer or block a partition',
        'Releasing everything at 08:00 local creates a burst per time zone: spread releases with jitter and pace them by provider limits',
        'At release, re-check preferences, expiry and frequency caps; a campaign that expires during the quiet window is dropped with a reason',
        'Better still, schedule the campaign in time-zone waves so that few messages need individual deferral',
      ],
    },
    {
      prompt: "Teams currently call email and push providers directly from their services. How do you move them onto the platform without lost or duplicated messages?",
      difficulty: 'advanced',
      keyPoints: [
        "Offer the platform API behind a client library and migrate one message type at a time, starting with low-risk types",
        "Consent, preferences, consent evidence and suppression lists move to the platform first; old paths read opt-outs from the platform (or stay synchronised both ways) until retired, so an opt-out recorded anywhere stops both paths",
        "During the switch only one path sends each message type: a flag decides per type, evaluated once per business event and recorded with it so retries stay on the path that started, and the team's idempotency key is passed to the platform",
        "Compare delivery and bounce rates per type before and after, and keep the old path available until the new one has handled a full campaign cycle",
      ],
    },
  ],
  references: [
    { title: 'Apache Kafka documentation: Consumer configs (max.poll.interval.ms, max.poll.records)', url: 'https://kafka.apache.org/documentation/#consumerconfigs', kind: 'official' },
    { title: 'Firebase Cloud Messaging documentation', url: 'https://firebase.google.com/docs/cloud-messaging', kind: 'official' },
    { title: 'Apple Developer documentation: User Notifications', url: 'https://developer.apple.com/documentation/usernotifications', kind: 'official' },
    { title: 'RFC 8058: Signaling One-Click Functionality for List Email Headers', url: 'https://www.rfc-editor.org/rfc/rfc8058', kind: 'spec' },
    { title: 'Michael T. Nygard, Release It! (2nd edition)', kind: 'book', locator: 'Chapter 5, "Stability Patterns" (timeouts, circuit breaker, bulkheads)' },
    { title: 'Alex Xu, System Design Interview: An Insider\'s Guide', kind: 'book', locator: 'Chapter 10, "Design a Notification System"' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
