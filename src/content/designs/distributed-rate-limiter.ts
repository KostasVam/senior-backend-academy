import { defineDesign } from '@/content/define'

export default defineDesign({
  id: 'design-rate-limiter',
  title: 'Distributed rate limiter',
  summary:
    'Enforce per-client request limits consistently across a fleet of gateway instances, and decide what happens when the limiter itself is unhealthy.',
  difficulty: 'intermediate',
  tags: ['rate-limiting', 'redis', 'api-gateway', 'fail-open', 'token-bucket'],
  relatedModules: ['redis-caching', 'distributed-systems', 'networking-api'],
  estimatedMinutes: 45,

  sections: {
    problem: {
      brief:
        'A public API platform serves several product teams. Clients authenticate with API keys. A few clients, through bugs or abuse, send bursts large enough to degrade the service for everyone.\n\nDesign a rate limiter that every API request passes through. It must apply limits that are configured per client and per endpoint group, and it must do so consistently although requests are spread over many gateway instances.',
      prompts: [],
      reference:
        'The interesting parts of this problem are not the counting algorithm. They are: where enforcement runs, how instances share state, how accurate the limit needs to be, and what the system does when the shared state is slow or unavailable.',
      rubric: [],
    },
    functional: {
      brief: 'List the functional requirements you would confirm with the interviewer before designing.',
      prompts: ['What must the limiter do?', 'What does a rejected client see?', 'How are limits defined and changed?'],
      reference:
        '- Limit requests by a configurable key: API key, user, IP address, or a combination with an endpoint group.\n- Support several rules per request (for example per key per second and per key per day).\n- Reject over-limit requests with **HTTP 429** and tell the client when to retry (`Retry-After`, and `RateLimit-*` headers).\n- Rules are changed at runtime by operators without redeploying, and take effect within about a minute.\n- Allow bursts up to a configured size, not only a flat rate.\n- Provide per-client visibility: current usage, rejections.\n\nOut of scope unless asked: billing-grade metering, DDoS protection at the network layer, per-request cost weighting.',
      rubric: [
        { id: 'keys', text: 'Identifies what a limit is keyed on, and that several rules can apply to one request', weight: 2, level: 'must' },
        { id: 'response', text: 'Specifies the rejection contract: 429 with retry information', weight: 2, level: 'must' },
        { id: 'dynamic', text: 'Covers runtime rule changes and how fast they must apply', weight: 1, level: 'senior' },
        { id: 'scope', text: 'States what is out of scope (billing, network-layer DDoS)', weight: 1, level: 'senior' },
      ],
    },
    nonFunctional: {
      brief: 'State the non-functional requirements, with numbers where you can.',
      prompts: ['How much latency may the limiter add?', 'How accurate must enforcement be?', 'What availability does it need relative to the API?'],
      reference:
        '- **Latency:** the check is on the hot path of every request. Budget about 1 to 2 ms at p99.\n- **Availability:** the limiter must not be less available than the API it protects. Its failure must not become a full outage.\n- **Accuracy:** approximate is acceptable. Allowing a few percent over the limit during races or failover is fine; systematically blocking legitimate clients is not. (If the limit protects money or a hard quota, this changes.)\n- **Scalability:** horizontal, with no coordination between gateway instances on the request path beyond one call to the shared store.\n- **Fairness and isolation:** one client\'s traffic must not consume another client\'s allowance.',
      rubric: [
        { id: 'latency', text: 'Gives a latency budget and recognises the limiter is on every request path', weight: 2, level: 'must' },
        { id: 'accuracy', text: 'Makes the accuracy requirement explicit and ties it to the purpose of the limit', weight: 2, level: 'must' },
        { id: 'availability', text: 'Requires that limiter failure does not take the API down', weight: 2, level: 'senior' },
      ],
    },
    workload: {
      brief:
        'Assume: 20,000 requests per second at peak across the platform, about 1 million distinct limit keys active in any minute, two rules evaluated per request, and 30 gateway instances.',
      prompts: ['Is this read-heavy or write-heavy for the counter store?', 'How skewed is the key distribution likely to be?'],
      reference:
        'Every request **writes** (it consumes allowance), so the counter store sees a write-heavy, tiny-payload workload: 40,000 small atomic operations per second at peak. Keys are heavily skewed: a handful of large clients generate a large share of traffic, which creates hot keys. Entries are short-lived, so TTLs keep memory bounded.',
      rubric: [
        { id: 'write-heavy', text: 'Recognises that each check mutates state, so the store is write-heavy', weight: 2, level: 'must' },
        { id: 'skew', text: 'Anticipates hot keys from large clients', weight: 1, level: 'senior' },
      ],
    },
    capacity: {
      brief: 'Estimate the load on the shared counter store. Work through the steps below.',
      prompts: ['Which of these numbers drives the choice of store, and which is irrelevant?'],
      reference:
        'The store needs to sustain tens of thousands of atomic operations per second with sub-millisecond latency, but only on the order of a hundred megabytes of data. That profile, high operation rate, tiny data and TTLs, is what makes an in-memory store the natural fit. Throughput and latency drive the design; storage volume does not.',
      rubric: [
        { id: 'method', text: 'Derived the operation rate from requests × rules, at peak', weight: 2, level: 'must' },
        { id: 'conclusion', text: 'Drew a design conclusion from the numbers (in-memory store, memory is not the constraint)', weight: 2, level: 'senior' },
      ],
    },
    api: {
      brief: 'Define the contracts: what a client sees, and the internal interface the gateway calls for each request.',
      prompts: ['What does the rejection response contain?', 'What is the signature of the internal check?', 'How are rules represented?'],
      reference:
        '**Client-facing**\n\n```\nHTTP/1.1 429 Too Many Requests\nRetry-After: 2\nRateLimit-Limit: 100\nRateLimit-Remaining: 0\nRateLimit-Reset: 2\n```\n\nSuccessful responses carry the same `RateLimit-*` headers so well-behaved clients can pace themselves.\n\n**Internal check** (library call or RPC):\n\n```\ncheck(descriptors: [{key: "apikey:abc", rule: "per-second"}, ...], cost: 1)\n  -> { allowed: bool, remaining: int, retryAfterMs: int }\n```\n\nAll rules for a request are evaluated in **one** round trip.\n\n**Rule definition**\n\n```\n{ "id": "default-per-key", "match": {"endpointGroup": "*"},\n  "key": ["apiKey"], "algorithm": "token-bucket",\n  "rate": 100, "per": "second", "burst": 200 }\n```',
      rubric: [
        { id: 'status', text: 'Uses 429 and gives the client retry timing', weight: 2, level: 'must' },
        { id: 'single-call', text: 'Evaluates all applicable rules in a single call to the store', weight: 2, level: 'senior' },
        { id: 'headers', text: 'Exposes remaining allowance on successful responses', weight: 1, level: 'senior' },
      ],
    },
    dataModel: {
      brief: 'Decide what state is stored per limit key, and choose the counting algorithm.',
      prompts: ['Which algorithm, and what are its alternatives?', 'What exactly is stored per key, and when does it expire?'],
      reference:
        '**Token bucket**, stored as two fields per key: `tokens` (remaining) and `ts` (last refill time). On each request an atomic script computes the refill since `ts`, caps it at the burst size, and takes one token if available. The key has a TTL of about twice the time needed to refill completely, so idle keys vanish.\n\nAlternatives and why they were not chosen as the default:\n\n- **Fixed window counter** (`INCR` plus `EXPIRE`): simplest and cheapest, but allows up to twice the limit across a window boundary.\n- **Sliding window log** (sorted set of timestamps): exact, but memory grows with the request rate.\n- **Sliding window counter** (weighted current and previous window): a good approximation with two counters; a reasonable choice when bursts are not wanted.\n\nRules live in a relational table and are cached in memory on each gateway instance.',
      rubric: [
        { id: 'algorithm', text: 'Chooses an algorithm and explains its burst behaviour', weight: 2, level: 'must' },
        { id: 'alternatives', text: 'Compares at least two alternatives with their accuracy and memory trade-offs', weight: 2, level: 'senior' },
        { id: 'atomic', text: 'Requires the read-modify-write to be atomic in the store', weight: 3, level: 'must' },
        { id: 'ttl', text: 'Bounds memory with expiry of idle keys', weight: 1, level: 'senior' },
      ],
    },
    architecture: {
      brief:
        'Draw the architecture in the editor: where enforcement runs, where counters live, how rules reach the enforcement point, and what observes it.',
      prompts: ['Where is the limit enforced, and why there?', 'How do gateway instances share state?'],
      reference:
        'Enforcement runs **in the API gateway**, as a filter, before any backend work is done. Each gateway instance holds the rules in memory (refreshed from a rules service) and makes one call per request to a shared Redis deployment, where a Lua script applies the token bucket atomically. The backend services never see rejected requests.\n\nNo gateway instance talks to another. Consistency across the fleet comes entirely from the shared store, which is what makes the gateway tier stateless and horizontally scalable.',
      rubric: [
        { id: 'edge', text: 'Enforces at the edge so rejected requests cost the backends nothing', weight: 2, level: 'must' },
        { id: 'shared-state', text: 'Uses shared state so the limit holds across instances', weight: 3, level: 'must' },
        { id: 'rules-path', text: 'Keeps rule lookup off the per-request network path (local cache)', weight: 2, level: 'senior' },
      ],
    },
    technology: {
      brief: 'Choose concrete technologies and justify each choice against an alternative.',
      prompts: ['Why this counter store?', 'How is atomicity achieved?'],
      reference:
        '- **Redis** for counters: single-threaded command execution gives atomic scripts, sub-millisecond operations, native TTLs. A Lua script (or a Redis Function) performs refill-and-take in one step. `INCR` followed by a separate `EXPIRE` is not atomic and can leave a key without a TTL.\n- **Redis Cluster** when one node is not enough: keys hash to slots, so each bucket lives on one shard. Scripts must touch keys in a single slot, so the rules for one client use a hash tag such as `{apikey:abc}`.\n- **PostgreSQL** for rules: tiny, relational, changes need an audit trail.\n- Alternatives: a dedicated rate-limit service (the Envoy model) instead of an in-gateway library; a cloud API gateway\'s built-in throttling when its granularity is sufficient.',
      rubric: [
        { id: 'justify', text: 'Justifies the store by the workload (operation rate, latency, TTL), not by familiarity', weight: 2, level: 'must' },
        { id: 'script', text: 'Explains how atomicity is achieved (script or equivalent), and what goes wrong without it', weight: 2, level: 'senior' },
        { id: 'cluster-keys', text: 'Addresses multi-key operations under Redis Cluster (hash tags)', weight: 1, level: 'staff' },
      ],
    },
    scaling: {
      brief: 'Explain how the design scales, and where it stops scaling.',
      prompts: ['What is the first bottleneck?', 'How do you handle one very hot key?'],
      reference:
        'Gateways scale horizontally without limit, since they hold no shared state. The counter store is the bottleneck. Scale it by sharding (Redis Cluster): throughput grows with the number of shards as long as keys are spread evenly.\n\nA **hot key** cannot be split by sharding, because one bucket lives on one shard. Options: give very large clients a local pre-allocation (each gateway instance leases a batch of tokens and spends it locally, returning to Redis only for the next batch), which trades accuracy for a large reduction in operations.\n\nPipelining and connection pooling keep the per-request overhead to one round trip.',
      rubric: [
        { id: 'bottleneck', text: 'Identifies the shared store as the scaling bottleneck', weight: 2, level: 'must' },
        { id: 'sharding', text: 'Scales the store by sharding on the limit key', weight: 2, level: 'senior' },
        { id: 'hot-key', text: 'Addresses hot keys with local token leasing or a similar technique, and names its accuracy cost', weight: 2, level: 'staff' },
      ],
    },
    consistency: {
      brief: 'State the consistency and availability choices explicitly.',
      prompts: ['Strong or approximate counting?', 'When the store is unreachable: allow or deny?'],
      reference:
        'Counting is **approximately consistent by design**. Redis replication is asynchronous, so a failover can lose the last moments of counter updates and briefly allow more than the limit. For protecting capacity that is acceptable.\n\nWhen the store is unreachable the limiter must choose:\n\n- **Fail open** (allow): keeps the API available, removes protection for the duration. Appropriate when the limit protects against noisy neighbours.\n- **Fail closed** (deny): preserves the limit, turns a limiter outage into an API outage. Appropriate when the limit enforces a hard quota, a security control (login attempts) or a cost ceiling.\n\nA middle path is to **degrade to local limits**: each gateway instance enforces `limit / instanceCount` in memory until the store returns. The choice should be configurable per rule.',
      rubric: [
        { id: 'approximate', text: 'States that enforcement is approximate and why that is acceptable here', weight: 2, level: 'must' },
        { id: 'fail-mode', text: 'Chooses fail-open or fail-closed deliberately and ties the choice to what the limit protects', weight: 3, level: 'must' },
        { id: 'degraded', text: 'Offers a degraded mode such as local per-instance limits', weight: 2, level: 'staff' },
      ],
    },
    failure: {
      brief: 'Walk through the failure modes and what the system does in each.',
      prompts: ['Redis is slow rather than down: what happens?', 'A gateway instance has stale rules: what happens?'],
      reference:
        '- **Store slow:** the dangerous case. Without a tight timeout (a few milliseconds) every request waits and the limiter becomes the outage. Use a short timeout, a circuit breaker, and then the configured fail mode.\n- **Store node fails:** the replica is promoted; counters written since the last replication are lost, so limits are briefly lenient.\n- **Rules service down:** gateways keep using their cached rules. Start-up with no cache needs a safe default.\n- **Clock differences between gateways:** take the time from Redis inside the script, not from the caller.\n- **Client retries after 429:** rejected requests must stay cheap; do not let them consume backend resources.',
      rubric: [
        { id: 'slow-store', text: 'Treats a slow store as worse than a dead one and bounds it with a timeout and breaker', weight: 3, level: 'must' },
        { id: 'failover', text: 'Describes what a store failover does to counter accuracy', weight: 2, level: 'senior' },
        { id: 'clock', text: 'Avoids depending on gateway clocks for refill arithmetic', weight: 1, level: 'staff' },
      ],
    },
    security: {
      brief: 'Consider how the limiter can be abused or bypassed.',
      prompts: ['How might a client evade the limit?', 'How can the limiter itself be attacked?'],
      reference:
        '- **Key spoofing:** limits keyed on a client-supplied header are meaningless. Key on the authenticated identity; for anonymous traffic use the client IP as seen by the trusted proxy, not a raw `X-Forwarded-For` value.\n- **Key-space exhaustion:** an attacker sending random keys creates millions of entries. Validate keys before counting and rely on TTLs.\n- **Information leakage:** rate-limit headers reveal limits; that is usually acceptable, but do not reveal other clients\' usage.\n- **Rule changes are privileged:** audit them, since raising a limit can be used to enable abuse.\n- Protect the store: no public exposure, authentication and TLS between gateway and Redis.',
      rubric: [
        { id: 'identity', text: 'Keys limits on authenticated or proxy-verified identity, not on client-controlled input', weight: 2, level: 'must' },
        { id: 'cardinality', text: 'Considers unbounded key cardinality as an attack on the store', weight: 2, level: 'senior' },
        { id: 'admin', text: 'Treats rule administration as a privileged, audited operation', weight: 1, level: 'senior' },
      ],
    },
    monitoring: {
      brief: 'Say what you would measure and alert on.',
      prompts: ['Which signals show that the limiter is hurting legitimate traffic?', 'Which show that it is not protecting anything?'],
      reference:
        '- Allowed and rejected request rates, by rule and by client (top-N), to spot a misconfigured rule blocking a legitimate client.\n- Limiter check latency (p50, p99) and error or timeout rate against the store.\n- **Fail-open activations:** a counter and an alert, because fail-open means protection is off.\n- Redis: operations per second, memory, evictions (should be zero), replication lag, slow log.\n- Rule version in use per gateway instance, to detect stale configuration.',
      rubric: [
        { id: 'rejections', text: 'Tracks rejections per rule and client to catch false positives', weight: 2, level: 'must' },
        { id: 'fail-open-alert', text: 'Alerts when the limiter is failing open or timing out', weight: 2, level: 'senior' },
        { id: 'store-health', text: 'Monitors store latency, memory and evictions', weight: 1, level: 'senior' },
      ],
    },
    cost: {
      brief: 'Discuss cost and operational trade-offs of your design against a simpler and a more elaborate alternative.',
      prompts: ['What does the shared store cost you operationally?', 'When would you not build this at all?'],
      reference:
        'The shared store adds a network round trip to every request and a new critical dependency to operate. For a small fleet, **per-instance local limits** (limit divided by instance count) need no infrastructure at all and are often good enough. For most products a **managed gateway\'s built-in throttling** is cheaper than building and operating a limiter. The custom, shared-store design earns its cost when limits must be accurate across many instances, configurable per client, and observable per client.',
      rubric: [
        { id: 'simpler', text: 'Names a simpler alternative and when it would be sufficient', weight: 2, level: 'must' },
        { id: 'ops', text: 'Accounts for the operational cost of a new critical dependency', weight: 2, level: 'senior' },
      ],
    },
  },

  capacity: {
    givens: [
      { label: 'Peak request rate', value: '20,000 requests/second' },
      { label: 'Rules evaluated per request', value: '2 (each is one bucket operation)' },
      { label: 'Live bucket entries at any time', value: '1,000,000' },
      { label: 'Memory per bucket entry', value: '120 bytes including Redis overhead' },
      { label: 'Network payload per bucket operation', value: '300 bytes, request plus reply' },
    ],
    steps: [
      {
        id: 'ops',
        prompt: 'How many bucket operations per second does the counter store execute at peak?',
        unit: 'operations/second',
        expected: 40000,
        fullWithinPct: 5,
        partialWithinFactor: 2,
        worked: '20,000 requests/second × 2 rules = **40,000 operations/second**. (Evaluating both rules in one script call halves the round trips, not the bucket updates.)',
      },
      {
        id: 'memory',
        prompt: 'How much memory do the live bucket entries need?',
        unit: 'MB',
        expected: 120,
        fullWithinPct: 10,
        partialWithinFactor: 2,
        worked: '1,000,000 entries × 120 bytes = 120,000,000 bytes ≈ **120 MB**. Memory is not a constraint; a single small node holds it many times over.',
      },
      {
        id: 'bandwidth',
        prompt: 'How much network throughput does this traffic generate between the gateways and the store?',
        unit: 'Mbit/s',
        expected: 96,
        fullWithinPct: 15,
        partialWithinFactor: 2,
        worked: '40,000 operations/second × 300 bytes = 12,000,000 bytes/second = 12 MB/s × 8 ≈ **96 Mbit/s**. Comfortably within a 10 Gbit/s link, but worth knowing before placing the store in another availability zone.',
      },
    ],
  },

  variants: [
    {
      id: 'gateway-redis',
      title: 'In-gateway enforcement with shared Redis',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'API clients', pos: [0, 160] },
          { id: 'lb', kind: 'load-balancer', label: 'Load balancer', pos: [200, 160] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway + limiter filter', instances: 30, pos: [420, 160] },
          { id: 'redis', kind: 'redis', label: 'Redis Cluster (token buckets)', instances: 3, pos: [680, 40] },
          { id: 'redis-replica', kind: 'replica', label: 'Redis replicas', pos: [920, 40] },
          { id: 'backend', kind: 'service', label: 'Backend services', instances: 10, pos: [680, 160] },
          { id: 'rules-svc', kind: 'service', label: 'Rules service', instances: 2, pos: [680, 290] },
          { id: 'rules-db', kind: 'sql-db', label: 'Rules DB (PostgreSQL)', pos: [920, 290] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [420, 330] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'lb', kind: 'sync', label: 'HTTPS' },
          { id: 'e2', from: 'lb', to: 'gw', kind: 'sync' },
          { id: 'e3', from: 'gw', to: 'redis', kind: 'cache', label: 'Lua token bucket, 1 round trip' },
          { id: 'e4', from: 'redis', to: 'redis-replica', kind: 'replication', label: 'async' },
          { id: 'e5', from: 'gw', to: 'backend', kind: 'sync', label: 'allowed requests only' },
          { id: 'e6', from: 'gw', to: 'rules-svc', kind: 'sync', label: 'poll rules, cache locally' },
          { id: 'e7', from: 'rules-svc', to: 'rules-db', kind: 'sync' },
          { id: 'e8', from: 'mon', to: 'gw', kind: 'observes' },
          { id: 'e9', from: 'mon', to: 'redis', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'The default for a platform that already runs its own gateway tier and needs per-client limits that hold across all instances.',
      tradeoffs:
        'One extra network round trip per request and a new critical dependency. Accuracy is approximate during Redis failover. Limiter logic is coupled to the gateway\'s release cycle.',
    },
    {
      id: 'limiter-service',
      title: 'Dedicated rate-limit service',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'API clients', pos: [0, 160] },
          { id: 'gw', kind: 'api-gateway', label: 'API gateway / service mesh proxies', instances: 30, pos: [240, 160] },
          { id: 'rl', kind: 'service', label: 'Rate-limit service (gRPC)', instances: 6, pos: [500, 40] },
          { id: 'redis', kind: 'redis', label: 'Redis', instances: 3, pos: [760, 40] },
          { id: 'backend', kind: 'service', label: 'Backend services', instances: 10, pos: [500, 280] },
          { id: 'mon', kind: 'monitoring', label: 'Metrics and alerts', pos: [240, 320] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
          { id: 'e2', from: 'gw', to: 'rl', kind: 'sync', label: 'ShouldRateLimit()' },
          { id: 'e3', from: 'rl', to: 'redis', kind: 'cache' },
          { id: 'e4', from: 'gw', to: 'backend', kind: 'sync' },
          { id: 'e5', from: 'mon', to: 'rl', kind: 'observes' },
        ],
      },
      whenToPrefer:
        'Several enforcement points in different technologies (edge gateway, mesh sidecars, internal services) must share one implementation and one set of rules.',
      tradeoffs:
        'Two network hops per check instead of one, and one more service to scale and keep available. In return, rules and algorithm changes ship independently of the gateways.',
    },
    {
      id: 'local-leases',
      title: 'Local buckets with leased tokens',
      graph: {
        nodes: [
          { id: 'client', kind: 'client', label: 'API clients', pos: [0, 160] },
          { id: 'lb', kind: 'load-balancer', label: 'Load balancer', pos: [200, 160] },
          { id: 'gw', kind: 'api-gateway', label: 'Gateway with in-memory buckets', instances: 30, pos: [440, 160] },
          { id: 'redis', kind: 'redis', label: 'Redis (token leases)', instances: 3, pos: [700, 40] },
          { id: 'backend', kind: 'service', label: 'Backend services', instances: 10, pos: [700, 260] },
        ],
        edges: [
          { id: 'e1', from: 'client', to: 'lb', kind: 'sync' },
          { id: 'e2', from: 'lb', to: 'gw', kind: 'sync' },
          { id: 'e3', from: 'gw', to: 'redis', kind: 'cache', label: 'lease N tokens, asynchronously' },
          { id: 'e4', from: 'gw', to: 'backend', kind: 'sync' },
        ],
      },
      whenToPrefer:
        'Very high request rates or very hot keys, where a store round trip per request is too expensive, and limits protect capacity rather than a hard quota.',
      tradeoffs:
        'Requests are decided locally with no network call, and a store outage is survivable for the length of a lease. The limit can be exceeded by up to the outstanding leases, and unused leased tokens are wasted on idle instances.',
    },
  ],

  checks: [
    {
      id: 'shared-store',
      title: 'A shared store holds the counters',
      check: { t: 'count', sel: { kind: ['redis', 'nosql-db'] }, min: 1 },
      severity: 'required',
      rationale: 'With counters only in each instance\'s memory, a client can spend its full limit on every instance.',
    },
    {
      id: 'enforcement-connected',
      title: 'The enforcement point is connected to the counter store',
      check: { t: 'edge', from: { kind: ['api-gateway', 'service'] }, to: { kind: ['redis', 'nosql-db'] } },
      severity: 'required',
      rationale: 'Something on the request path has to read and update the shared counters.',
    },
    {
      id: 'edge-enforcement',
      title: 'Backend services are reached only through a gateway',
      check: { t: 'all-paths-through', from: { kind: 'client' }, to: { kind: 'service' }, through: { kind: 'api-gateway' } },
      severity: 'required',
      rationale: 'A path from clients to a service that bypasses the enforcement point is unlimited.',
    },
    {
      id: 'no-direct-store',
      title: 'Clients do not connect to the counter store directly',
      check: { t: 'no-edge', from: { kind: 'client' }, to: { kind: ['redis', 'nosql-db', 'sql-db'] } },
      severity: 'anti-pattern',
      rationale: 'The store is internal state. Exposing it lets clients read or reset their own counters.',
    },
    {
      id: 'gateway-redundant',
      title: 'The enforcement tier has more than one instance',
      check: { t: 'redundant', sel: { kind: 'api-gateway' } },
      severity: 'recommended',
      rationale: 'The limiter sits on every request path, so a single instance is a single point of failure for the whole API.',
    },
    {
      id: 'store-redundant',
      title: 'The counter store is replicated or clustered',
      check: { t: 'redundant', sel: { kind: ['redis', 'nosql-db'] } },
      severity: 'recommended',
      rationale: 'A single store node makes every limiter decision depend on one machine.',
    },
    {
      id: 'observed',
      title: 'Monitoring is part of the design',
      check: { t: 'count', sel: { kind: 'monitoring' }, min: 1 },
      severity: 'recommended',
      rationale: 'Without rejection and fail-open metrics, nobody notices a rule that blocks a legitimate client or a limiter that has stopped limiting.',
    },
  ],

  injections: [
    {
      id: 'redis-down',
      kind: 'redis-unavailable',
      narrative:
        'The Redis deployment that holds the counters becomes unreachable from all gateway instances. Connection attempts hang until they time out.',
      ask: 'What do clients experience in your design right now? Change the design, or explain why it already copes, and say which limits you would let fail open and which closed.',
      reference:
        'Without a tight timeout, every request waits on Redis and the whole API slows or stops: the limiter has become the outage. The design needs:\n\n1. A **timeout of a few milliseconds** on the store call and a **circuit breaker**, so the failure is detected once and not paid for on every request.\n2. A configured **fail mode per rule**: fail open for noisy-neighbour limits; fail closed, or better a strict local fallback, for security-sensitive limits such as login attempts.\n3. Preferably a **degraded local mode**: each instance enforces its share of the limit in memory until the store returns.\n4. An **alert** on fail-open activation, because protection is off.',
      rubric: [
        { id: 'timeout', text: 'Bounds the store call with a short timeout and a circuit breaker', weight: 3, level: 'must' },
        { id: 'per-rule', text: 'Chooses fail-open or fail-closed per rule according to what it protects', weight: 2, level: 'senior' },
        { id: 'local', text: 'Falls back to local per-instance limits', weight: 2, level: 'staff' },
        { id: 'alert', text: 'Makes the degraded state visible to operators', weight: 1, level: 'senior' },
      ],
      wrongTurns: [
        { text: 'Retry the Redis call a few times before deciding', why: 'Retries multiply latency on the hot path and add load to a store that is already failing.' },
        { text: 'Fail closed for everything to be safe', why: 'That converts a limiter outage into a complete API outage, which is usually far worse than a period without limits.' },
      ],
    },
    {
      id: 'ten-x',
      kind: 'traffic-10x',
      narrative: 'A marketing event multiplies traffic tenfold to 200,000 requests per second. A quarter of it comes from one large partner using a single API key.',
      ask: 'Which component saturates first? Adapt the design, and deal specifically with the partner\'s key.',
      reference:
        'The gateway tier scales out. The counter store now receives 400,000 bucket operations per second, beyond what a few shards handle comfortably, and 100,000 of those hit **one key**, which sharding cannot spread.\n\n- Add shards for the general load.\n- For the hot key, switch to **token leasing**: each gateway instance takes a batch of tokens and decides locally, cutting store operations for that key by orders of magnitude at a small cost in accuracy.\n- Evaluate both rules in one script call and use pipelining to keep round trips minimal.\n- Check that rejecting is cheap: at this volume even the 429 path needs to avoid extra work.',
      rubric: [
        { id: 'store-first', text: 'Identifies the counter store, not the gateways, as the first bottleneck', weight: 2, level: 'must' },
        { id: 'hot-key', text: 'Recognises that a single hot key is not helped by sharding', weight: 3, level: 'senior' },
        { id: 'leasing', text: 'Proposes local leasing or batching and states the accuracy trade-off', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Add more Redis shards and nothing else', why: 'The partner\'s bucket lives on one shard. More shards do not divide the load of a single key.' },
        { text: 'Raise the partner\'s limit so fewer requests are rejected', why: 'Every request still performs a bucket operation whether it is allowed or rejected, so store load is unchanged.' },
      ],
    },
    {
      id: 'partition',
      kind: 'network-partition',
      narrative:
        'A network partition isolates one availability zone. A third of the gateway instances can still receive client traffic but cannot reach the Redis primary, which is in another zone.',
      ask: 'Describe the behaviour on each side of the partition and whether a client can now exceed its limit.',
      reference:
        'Gateways on the majority side continue normally. Gateways on the isolated side see the store as unavailable and apply their fail mode. If they fail open, clients routed there are unlimited; if they use local fallback, each instance enforces its share and the global limit is exceeded only moderately.\n\nIf the isolated zone contains a Redis replica that gets promoted while the old primary is still serving the other side, there are briefly **two primaries** and counts diverge. For rate limiting this is tolerable; say so explicitly, and contrast it with a use case such as distributed locking where it would not be.\n\nOperationally, the load balancer should stop routing to gateways that cannot reach their dependencies, which a readiness check that includes store reachability would achieve, with care not to drain the whole fleet when the store itself is down.',
      rubric: [
        { id: 'both-sides', text: 'Describes behaviour on both sides of the partition', weight: 2, level: 'must' },
        { id: 'over-limit', text: 'States whether and by how much the limit can be exceeded', weight: 2, level: 'senior' },
        { id: 'split-brain', text: 'Considers divergent counters after a promotion and judges it acceptable for this use case', weight: 2, level: 'staff' },
      ],
      wrongTurns: [
        { text: 'Make the gateways refuse traffic whenever Redis is unreachable', why: 'Reasonable for one zone, catastrophic when the store itself is down, because every instance then leaves the load balancer at once.' },
      ],
    },
  ],

  followUps: [
    {
      prompt: 'How would the design change if the limit were a billing quota, for example exactly 1,000,000 calls per month?',
      difficulty: 'advanced',
      keyPoints: [
        'Approximate counting is no longer acceptable; the counter becomes a system of record',
        'Use a durable store with synchronous replication, or meter asynchronously from the request log and enforce with a small tolerance',
        'Separate "protect capacity" (fast, approximate) from "meter usage" (durable, exact)',
        'Fail-open is now a revenue decision, not only a technical one',
      ],
    },
    {
      prompt: 'Why not use the gateway\'s clock for token refill, and what do you use instead?',
      difficulty: 'expert',
      keyPoints: [
        'Clocks differ between instances, so two gateways compute different refills for the same bucket',
        'A gateway with a clock ahead grants extra tokens; one behind withholds them',
        'Take the time inside the Redis script (TIME) so a single clock governs each bucket',
        'Be aware of script replication semantics for non-deterministic commands in older Redis versions',
      ],
    },
  ],
  references: [
    { title: 'Redis documentation: Rate limiting patterns', url: 'https://redis.io/glossary/rate-limiting/', kind: 'official' },
    { title: 'IETF draft: RateLimit header fields for HTTP', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/', kind: 'spec' },
    { title: 'RFC 6585: Additional HTTP Status Codes (429 Too Many Requests)', url: 'https://www.rfc-editor.org/rfc/rfc6585', kind: 'spec' },
    { title: 'Envoy documentation: Global rate limiting', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_features/global_rate_limiting', kind: 'official' },
  ],
  review: { status: 'verified', method: 'docs', on: '2026-12-06' },
})
